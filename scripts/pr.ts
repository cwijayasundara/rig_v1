// `pr` (behavioural harness spec 2026-10-16 §8): a change whose plan a person approved and whose verify.json is fresh for
// this tree is committed on sdlc/<slug>, pushed, and gets a PR, or stays local-only without a remote.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, CHANGES, MODEL_STATE, WAIVERS, UNREQUESTABLE, waiverLive, readJson, exists, isTrunk, trunkName, read, readJsonl, out, fail, git, checkSlug, optString, ensureGitignore, dirtyFiles, isHarnessPath, skillRef, defaultBase, writeAtomic, type Args, type Waiver} from './core.ts'
import { frozenFindings, frozenFor } from './contracts.ts'
import { loadConfig } from './check.ts'
import { localPlanCheck, planChangesAfterBuild } from './plancheck.ts'; import { unproved } from './proof.ts'
import { gh as ghRun, section, isTest } from './model.ts'
import type { RunRow } from './runs.ts'
import { treeStamp } from './stamp.ts'
import { activeSlug, setActive, approvalState, verifyFresh, isShipped, changeDir } from './lifecycle.ts'
import { prBody, evidenceLinks } from './prbody.ts'; import { repoDependents } from './dependents.ts'; import { resultPath, type Result } from './interrogate.ts'; import { listApps, appState } from './app.ts'; import { appDiff, report, approvedAt, replacesOf } from './appdiff.ts'
import { agentRows } from './agents.ts'
import { launchModel } from './modelstate.ts'
import { intentReceipt } from './intentmapio.ts'
import { claimRows, type ClaimRow } from './claims.ts'
import { riskOf, ships } from './risk.ts'
import { parseAccess } from './chartcheck.ts'
import { branchDiff } from './diffs.ts'
import { archPath } from './product.ts'
import { intentOf, intentsOf, writePlan, readyAfter, chartState } from './chart.ts'; import { sprintOf } from './holdout.ts'
import { untestedAcs } from './actrace.ts'
import { routeReview, recordAdditions } from './carry.ts'
import { readFreeze } from './testfreeze.ts'
import { setDraft, draftLine, draftSecrets } from './draft.ts'
import { wikiSync } from './wiki.ts'
import { FIXES_TRAILER } from './reverts.ts'

const ghLast = (text: string): string => text.trim().split('\n').at(-1) ?? ''
const URL_RE = /^https?:\/\//

function openPr(slug: string, branch: string, title: string, draft: boolean): string | null {
  const body = path.join(CHANGES, slug, 'pr-body.md')
  const gh = (argv: string[]): string => ghRun(argv, ROOT)
  try { gh(['pr', 'create', ...(draft ? ['--draft'] : []), '--title', title, '--body-file', body]) } catch (e) {
    const x = e as { stdout?: unknown; stderr?: unknown }
    // The PR already exists (a rerun, or opened by hand): report its url.
    if (!/already exists/i.test(`${String(x.stdout ?? '')}${String(x.stderr ?? '')}`)) return null
  }
  try { const url = ghLast(gh(['pr', 'view', branch, '--json', 'url', '-q', '.url'])); return URL_RE.test(url) ? url : null } catch { return null }
}

// The files a change's commit carries: its own folder, source outside .rig/, and the harness files a change may touch.
// Another change's folder never rides along, so its own gate cannot fail this PR. A sprint chart approval does, so CI sees it.
const changeFiles = (slug: string, wrote: string[]): string[] => dirtyFiles().filter(f => ships(slug)(f) || wrote.includes(f))


// The differential for a change whose intent says `replaces: <app>` (design 2026-11-21); nothing when it does not, or the driver is not approved.
function differentialOf(slug: string, base: string): { line: string; unapproved: string[] } | undefined {
  const name = replacesOf(read(path.join(CHANGES, slug, 'intent.md'))), app = name ? listApps().find(a => a.name === name) : undefined
  if (!app || appState(app) !== 'current') return undefined
  let r: ReturnType<typeof appDiff>
  try { r = appDiff(app, base) } catch (e) { return { line: `not run: ${(e as Error).message}`, unapproved: [] } } // a failure here never stops a ship
  if (!r.ok) return { line: `not run: ${r.error}`, unapproved: [] }
  const rep = report(r.diffs, approvedAt(base, app.name), r.executed, r.unstable)
  return { line: rep.lines[0]!.replace(/^differential: /, ''), unapproved: rep.unapproved.map(d => `${d.id} ${d.step}`) }
}

// The interrogation (design: adversaries prove findings by running them), as the PR states it; nothing when none was recorded.
function interrogation(slug: string): { line: string; reproduced: string[] } | undefined {
  const r = readJson<Result | null>(resultPath(slug), null)
  if (!r) return undefined
  if (r.tree !== treeStamp()) return { line: 'stale: the code changed after it ran', reproduced: [] }
  return { line: `${r.found} found, ${r.reproduced} reproduced, ${r.dismissed} dismissed`, reproduced: r.rows.filter(x => x.status === 'reproduced').map(x => `${x.id} ${x.title} (breaks ${x.breaks}): ${x.cmd}`) }
}

// The approved chart revision this change was built from, or that it has none.
function chartLine(slug: string): string {
  const n = sprintOf(slug), c = n === null ? null : chartState(n)
  return n === null || !c ? 'none: not charted' : `chart-${n} ${c.state}${c.digest ? ` at ${c.digest.slice(0, 12)}` : ''}`
}

export function cmdPr(args: Args): void {
  const given = args.pos[0]
  const slug = given ? checkSlug(given) : activeSlug()
  const typed = optString(args, 'message')
  if (!slug || !typed) fail('usage: pr [<slug>] --message "<type(scope): summary>" [--fixes <shipped change it fixes forward>]')
  // --fixes: this change fixes a bug a shipped change brought in; the trailer makes that merge a fix-forward for the report, the breaker and learn reverts
  const fixes = optString(args, 'fixes')
  if (args.opt.fixes !== undefined && !fixes) fail('--fixes needs the slug of the shipped change this one fixes')
  if (fixes && fixes === slug) fail('--fixes names another change: a change does not fix itself forward')
  const message = fixes ? `${typed.trimEnd()}\n\n${FIXES_TRAILER}: ${checkSlug(fixes)}` : typed
  if (!exists(path.join(CHANGES, slug))) fail(`no such change: ${slug}`)
  const followUp = exists(path.join(CHANGES, slug, 'pr.md'))
  const branch = `sdlc/${slug}`
  const head = git(['rev-parse', '--abbrev-ref', 'HEAD']) ?? ''
  if (head !== branch) {
    if (followUp) fail(`not pushing: ${slug} already has a PR on ${branch}; check it out first (HEAD is ${head})`)
    if (!isTrunk(head)) fail(`not shipping: HEAD is ${head}; a change ships from the trunk or from ${branch}, never on top of another branch`)
  }
  const gates = loadConfig().registry.gates
  // A draft PR (D2: the launch budget's way out, or an agent BLOCKED) opens without a fresh verify or AC-named tests; every other refusal stays.
  // Only an explicit --draft skips them: a BLOCKED agent row alone makes `S pr` fail, unless a passing verify.json is newer than the row.
  const draft = args.opt.draft !== undefined, reason = optString(args, 'draft') || 'no reason given'
  const verified = readJson<{ at?: string; pass?: boolean } | null>(path.join(CHANGES, slug, 'verify.json'), null)
  const blocked = agentRows(slug).find(a => a.status === 'BLOCKED' && !(verified?.pass && verified.at && a.at < verified.at))
  if (blocked && !draft) fail(`not shipping: ${blocked.agent} reported BLOCKED: ${blocked.note}. Open a draft with S pr ${slug} --draft "<why>" --message ..., or fix it and verify`)
  if (gates.plan && approvalState(slug) !== 'approved') fail(`not shipping: ${slug}'s plan is not approved (a person runs ${skillRef('approve')} ${slug})`)
  const planBlocks = gates.plan ? [] : localPlanCheck(slug).filter(f => f.severity === 'block')
  if (planBlocks.length) fail(`not shipping: plan-check blocks ${slug}:\n${planBlocks.map(f => `  - ${f.message}`).join('\n')}`)
  if (!draft && !verifyFresh(slug, treeStamp())) fail(`not shipping: verify.json is missing, failing or from another tree; run ${skillRef('test')} ${slug}`)
  // Contract files can sit under .rig/, which the tree stamp leaves out: judge the freeze here, with the person's waivers.
  const waived = readJsonl<Waiver>(WAIVERS).filter(w => w.slug === slug && w.sensor === 'harness-tamper' && waiverLive(w) && !(w.requested && UNREQUESTABLE.includes(w.sensor)))
  const frozen = frozenFindings([slug], Object.keys(frozenFor(slug)), f => read(path.join(ROOT, f))).filter(f => !waived.some(w => w.file === '*' || w.file === f.file))
  if (frozen.length) fail(`not shipping: ${frozen.map(f => f.message).join('; ')}. Revert it, or a person re-approves or waives it`)
  // A review fix wave that changed behaviour amends the spec, but spec.md is hashed into the approval: the amendment goes in amendments.md (or "none").
  if (/^\s*[-*] .*→ fixed\b/m.test(section(read(path.join(CHANGES, slug, 'review.md')), 'Findings')) && !exists(path.join(CHANGES, slug, 'amendments.md'))) fail(`not shipping: review.md has fixed findings but ${slug} has no amendments.md; write it: one "- A<n> (B<n>): what now behaves differently, and why" line per fix that changed documented behaviour, or "none" under ## Amendments`)
  const missing = draft ? [] : untestedAcs(slug, loadConfig().registry.paths, branchDiff(defaultBase() ?? 'HEAD'))
  if (missing.length) fail(`not shipping: no test names these acceptance criteria (name each test after its AC, e.g. test_ac_1_2_..., or put the id in the test title):\n${missing.map(m => `  ${m}`).join('\n')}`)
  // Whatever the user staged outside this change would ride into the commit: refuse before any side effect.
  const strangers = (git(['diff', '--cached', '--name-only']) ?? '').split('\n').map(f => f.trim()).filter(f => f && !ships(slug)(f))
  if (strangers.length) fail(`not shipping: staged file(s) outside ${slug}: ${strangers.join(', ')}; unstage them (git restore --staged <file>) or commit them on their own`)
  const wasActive = activeSlug()
  if (head !== branch) {
    if (git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]) !== null) fail(`not shipping: branch ${branch} already exists; check it out first`)
    if (git(['checkout', '-b', branch]) === null) fail(`could not create branch ${branch}`)
  }
  const remote = git(['remote', 'get-url', 'origin']) !== null
  const title = (message.split('\n')[0] ?? slug).slice(0, 200)
  if (!followUp) {
    fs.writeFileSync(path.join(CHANGES, slug, 'pr.md'), `---\nstate: ${remote ? 'open' : 'local-only'}\nbranch: ${branch}\n${draft ? draftLine(reason) : ''}---\n${title}\n`)
    ensureGitignore()
    const c = (name: string): string => read(path.join(CHANGES, slug, name))
    let verify: (Parameters<typeof prBody>[0]['verify'] & { base?: string }) | null = null
    try { verify = JSON.parse(c('verify.json')) } catch { /* no verify.json: the body says so */ }
    const diff = branchDiff(verify?.base ?? defaultBase() ?? 'HEAD'), { registry } = loadConfig()
    const tests = diff.filter(d => d.status !== 'D' && !d.binary && isTest(d.file, registry.paths)).map(d => read(path.join(ROOT, d.file))).join('\n')
    // Suggestions only: a failure here must never stop a ship.
    let claims: ClaimRow[] | undefined
    try { claims = claimRows(slug); writeAtomic(path.join(CHANGES, slug, 'claims.json'), JSON.stringify(claims, null, 2) + '\n') } catch { claims = undefined }
    fs.writeFileSync(path.join(CHANGES, slug, 'pr-body.md'), prBody({ interrogate: interrogation(slug), dependents: repoDependents(diff.flatMap(d => (d.from ? [d.file, d.from] : [d.file]))), chart: chartLine(slug), links: evidenceLinks(git(['remote', 'get-url', 'origin']), { base: verify?.base ?? defaultBase() ?? 'main', branch: git(['rev-parse', '--abbrev-ref', 'HEAD']) ?? '', sprint: sprintOf(slug), frozen: readFreeze(slug)[0]?.commit, slug, trace: exists(path.join(CHANGES, slug, 'evidence', 'journeys')) }), differential: differentialOf(slug, verify?.base ?? defaultBase() ?? 'main'), waivers: readJsonl<Waiver>(WAIVERS).filter(w => w.slug === slug && waiverLive(w)).map(w => `${w.sensor} ${w.file}`), paths: registry.paths, proof: unproved(slug), agents: agentRows(slug).map(a => ({ ...a, model: a.model ?? launchModel(MODEL_STATE, a.id) })), draft: draft ? reason : undefined, claims, planChanges: gates.plan ? undefined : planChangesAfterBuild(slug, verify?.base ?? defaultBase() ?? 'HEAD'), requirements: c('requirements.md'), intent: c('intent.md'), spec: c('spec.md'), plan: c('plan.md'), verify, outline: c('pr-outline.md'), review: c('review.md'), amendments: c('amendments.md'), runs: readJsonl<RunRow>(path.join(CHANGES, slug, 'evidence', 'runs.jsonl')), tests, intentMap: intentReceipt(slug), freeze: readFreeze(slug), changes: diff, risk: riskOf(diff.filter(d => ships(slug)(d.file)), [slug], registry, parseAccess(read(archPath)), false) }))
  }
  // A follow-up without --draft ends the draft (it ran the normal refusals above); with --draft it records the reason again.
  const prMd = path.join(CHANGES, slug, 'pr.md'), prMdBefore = followUp ? read(prMd) : ''
  if (followUp) setDraft(slug, draft ? reason : null)
  // The merge ships this change: write the sprint plan as it will read then, so nothing regenerates dirty afterwards.
  // Another change of the sprint in flight would find the plan changed under it, so the plan waits for the last one.
  // A change whose PR is open (a local pr.md) counts as shipped too, so the last PR of a sprint still writes the plan.
  const sprint = intentOf(slug)?.sprint, others = typeof sprint === 'number' ? intentsOf(sprint).filter(i => i.slug !== slug && exists(changeDir(i.slug)) && !isShipped(i.slug)) : []
  const prOpen = others.filter(i => exists(path.join(changeDir(i.slug), 'pr.md'))).map(i => i.slug), busy = others.length > prOpen.length
  const wrote = typeof sprint === 'number' && !busy ? [writePlan(sprint, [slug, ...prOpen])] : []
  // Review items and additions are written into the carried files, the backlog and the intent before the commit; the PR carries just those.
  wrote.push(...routeReview(slug).files, ...recordAdditions(slug).files)
  // When the last intent of a sprint ships, flip "(sprint N, planned)" to "(sprint N, built)" in architecture.md so the living doc stays current.
  if (typeof sprint === 'number' && !busy && !draft) {
    const archRel = '.rig/product/architecture.md', archAbs = path.join(ROOT, archRel)
    if (exists(archAbs)) {
      const before = read(archAbs), after = before.replaceAll(`(sprint ${sprint}, planned)`, `(sprint ${sprint}, built)`)
      if (after !== before) { fs.writeFileSync(archAbs, after); wrote.push(archRel) }
    }
  }
  // The code wiki ships with the change. Synced here, not by a step of the pr skill a run can skip (2026-11-23 rig_v1_test: four changes
  // shipped by `S pr` alone and the repo had no wiki). Warn-only; `--no-wiki` or RIG_WIKI=off skips it (the specs, a run with no model).
  if (args.opt['no-wiki'] === undefined && process.env.RIG_WIKI !== 'off') out(wikiSync(ROOT, optString(args, 'wiki-usd') ?? '1'))
  const files = changeFiles(slug, wrote)
  const left = dirtyFiles().filter(isHarnessPath)
  if (left.length) out(`pr ${slug}: left out ${left.length} vendored harness file(s) (${left.slice(0, 3).join(', ')}${left.length > 3 ? ', ...' : ''}); they look like an uncommitted ${skillRef('upgrade')}: commit them on their own branch`)
  if (!files.length) return out(followUp ? `${slug} already has a PR (.rig/changes/${slug}/pr.md); nothing new to commit` : 'not shipping: nothing to commit')
  // A first run that fails before the PR is open must leave no pr.md (and no commit), or a rerun reads it as a follow-up and never opens the PR.
  const undo = (committed: boolean): void => { if (followUp) return; if (committed) git(['reset', '-q', 'HEAD~1']); fs.rmSync(path.join(CHANGES, slug, 'pr.md'), { force: true }); fs.rmSync(path.join(CHANGES, slug, 'pr-body.md'), { force: true }) }
  const leaked = draft ? draftSecrets(files) : null
  if (leaked) { if (followUp) fs.writeFileSync(prMd, prMdBefore); undo(false); fail(`not shipping a draft: secrets in ${leaked}`) }
  if (git(['add', '--', ...files]) === null) { undo(false); fail('git add failed') }
  // verify judged this tree with waivers applied: the git hooks would only run the same checks again.
  if (git(['commit', '-q', '--no-verify', '-m', message, '--', ...files]) === null) { undo(false); fail('git commit failed') }
  // The review's fix wave re-activates the change so the hooks guard it; its follow-up ends it. Another active change stays.
  if (!followUp || activeSlug() === slug) setActive(null)
  const aRows = agentRows(slug)
  if (aRows.length) {
    const toks = aRows.reduce((n, r) => n + (r.tokens ?? 0), 0), mins = Math.round(aRows.reduce((n, r) => n + (r.ms ?? 0), 0) / 6000) / 10
    out(`metrics ${slug}: ${aRows.length} agent launch(es), ${toks} tokens, ${mins} min (run 'sdlc.ts report' for the full scorecard)`)
  }
  const next = readyAfter(slug)
  if (!remote) return out(`pr ${slug}: committed on ${branch}${followUp ? ' (follow-up)' : ''}; no origin remote, local only. Next: merge ${branch} into ${trunkName()}${next[0] ? `, then ${next[0]}` : ''}`)
  const retry = `gh pr create --title ${JSON.stringify(title)} --body-file .rig/changes/${slug}/pr-body.md`
  if (git(['push', '--no-verify', '-u', 'origin', branch]) === null) { undo(true); setActive(wasActive); fail(`git push failed; ${followUp ? `the follow-up is committed on ${branch}: push it` : 'nothing was kept: fix the remote and rerun pr'}`) }
  if (followUp) return out(`pr ${slug}: follow-up pushed to ${branch}`)
  const url = openPr(slug, branch, title, draft)
  if (!url) fail(`pushed ${branch} but gh pr create printed no PR url: run ${retry}`)
  out(`pr ${slug}: ${url}${draft ? ' (draft)' : ''}`)
  // What a person needs before typing /steward (a draft is blocked, so there is nothing to watch yet).
  if (!draft) out([`watch: \`/steward ${url}\` ends if this checkout leaves the branch: start the next change in another clone or worktree`,
    'watch: switch to auto mode first, or it stops at every prompt',
    'watch: run it only where you trust everyone who can merge; with auto-merge on, a watch fix can merge the PR'].join('\n'))
}
