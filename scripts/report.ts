// `sdlc report`: how the harness is doing, from git and the change records alone (harness readiness 0.3). Deterministic and free:
// no network, no model, no money. It never reports a PR count as a result, only as the denominator. What git cannot tell it
// (CI outcomes, review time, findings fixed without a person) is listed as unavailable instead of being guessed.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, SDLC, SENSORS_JSON, read, ageDays, out, fail, readJson, readJsonl, gitIn, type Args } from './core.ts'
import { mineCandidates, shippedChanges } from './learnmine.ts'
import type { RunRow } from './runs.ts'
import { changeHistory } from './reverts.ts'
import { gh, isHuman } from './model.ts'
import { summarise, type HumanRow } from './humanload.ts'
import { reviewHealth, healthText, readAudits, type Health } from './audit.ts'
import { parseRegistry } from './registry.ts'
import { agentRows } from './agents.ts'
import { stageRows, stageWaits, bottleneck, windowOf, readTargets, pilotVerdict, type StageWait } from './stages.ts'
export { cmdTargets } from './stages.ts' // registered in sdlc.ts beside report (that file is at its 500-line cap)

type Report = {
  merged: number; shipped: number; since: string | null // merged: every change whose pr.md a merge added; shipped: those whose records are still in the tree (a revert removes them)
  prLines: { median: number; max: number } | null // lines changed outside .rig/ by the commit on the first-parent line that added each change's pr.md (a rebase merge counts only that commit)
  firstPass: { measured: number; clean: number } // changes whose recorded runs (runs.jsonl) all passed, expected failures aside
  reverted: number // merged changes a later commit says it reverts
  fixedForward: number // merged changes a later commit names in a `Fixes-change:` trailer
  tiers: Record<'0' | '1' | '2' | 'unknown', { merged: number; reverted: number; fixedForward: number }>
  tierFit: TierFit // how well the tiers' flags match outcomes, over settled merges only // the tier each merge shipped at (its committed pr-body.md); unknown: no Risk section
  hoursToApproval: { median: number; of: number } | null // first commit on the change to its person approval; of: the changes with both dates (a squash can hide the first commit)
  waiversPerChange: number
  waiverRows: { unowned: number; oldestDays: number | null } // Infinity: a row with no readable date; every waiver on record: rows with no owner, and the age of the oldest
  repeat: { classes: number; changes: number } // finding and waiver classes seen in 2+ changes, and the changes carrying one
  unavailable: string[]
  humanTime?: HumanTime | { unavailable: string } // only with --github: GitHub holds it, git does not
  ci?: CiTime | { unavailable: string } // only with --github: the pull_request workflow runs, where a change waits on CI
  reviewHealth?: Health[] | { unavailable: string } // only with --github: per approver over the last risk.window PRs
  agents: { launches: number; tokens: number; minutes: number; changes: number } // summed over the shipped changes' evidence/agents.jsonl (N6)
  humanLoad: HumanLoad | null // from each shipped change's evidence/human.jsonl (the hooks write counts only); null: none has one
}
type Stat = { median: number; p95: number }
// Flagged: tier 1 or 2 (a person must read it). Bad: reverted or fixed forward. A merge younger than settleDays is left out: it has had no time to go bad.
// Unknown tiers are left out. flaggedClean / flagged is the false-positive rate (the Claude apps team's multi-factor tree failed on it); badMissed is tier 0 gone bad.
type TierFit = { settleDays: number; settled: number; flagged: number; flaggedBad: number; flaggedClean: number; bad: number; badMissed: number }

export function tierFit(merges: { date: string; tier: 0 | 1 | 2 | null; reverted: boolean; fixedBy: string[] }[], settleDays: number, now = Date.now()): TierFit {
  const settled = merges.filter(m => m.tier !== null && Date.parse(m.date) <= now - settleDays * 86_400_000)
  const bad = (m: (typeof merges)[number]): boolean => m.reverted || m.fixedBy.length > 0
  const flagged = settled.filter(m => m.tier! > 0), flaggedBad = flagged.filter(bad).length
  return { settleDays, settled: settled.length, flagged: flagged.length, flaggedBad, flaggedClean: flagged.length - flaggedBad, bad: settled.filter(bad).length, badMissed: settled.filter(m => m.tier === 0 && bad(m)).length }
}
type HumanLoad = { measured: number; of: number; prompts: Stat; questions: Stat; approvals: Stat; attentionMin: Stat; overCeiling: number; maxQuestions: number }

// Human time per merged PR (the Claude Code code-review article's measures), from GitHub. Bots and the PR's author never count: an agent's
// approval is not a human's, and an author commenting on their own PR is not review.
type HumanTime = {
  prs: number // merged PRs read (the most recent `limit` in the window)
  approvals: { median: number; p95: number } // distinct humans whose latest review of the PR is an approval
  comments: { median: number; p95: number } // review comments, review bodies and conversation comments by humans other than the author
  waitHours: { median: number; p95: number; of: number } | null // PR opened to the first human review; of: the PRs that had one
  unreviewed: number // merged with no human review at all
}

// Where a PR waits on CI (the AI-native SDLC article's Deploy-CI stage): minutes from a run's start to its end, the share re-run, the share failed. Queue time is not in the run record.
type CiTime = { runs: number; minutes: { median: number; p95: number }; rerunPct: number; failedPct: number }
type GhRun = { run_started_at?: string; updated_at?: string; run_attempt?: number; conclusion?: string | null }

type GhUser = { login?: string; type?: string } | null
type GhPull = { number: number; merged_at: string | null; created_at: string; user: GhUser }
type GhReview = { user: GhUser; state: string; submitted_at?: string; body?: string | null }
type GhComment = { user: GhUser }
type GhFetch = (endpoint: string) => unknown[]

const pctile = (xs: number[], p: number): number => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[Math.max(0, Math.ceil(p * s.length) - 1)] ?? 0) : 0 }
const stat = (xs: number[]): { median: number; p95: number } => ({ median: median(xs), p95: pctile(xs, 0.95) })

// `gh api --paginate --slurp` answers a list of pages; the pages are joined.
const ghFetch = (root: string): GhFetch => endpoint => (JSON.parse(gh(['api', '--paginate', '--slurp', endpoint], root)) as unknown[][]).flat()

export function humanTime(fetch: GhFetch, since: string | null, limit = 50): HumanTime | { unavailable: string } {
  try {
    const pulls = (fetch('repos/{owner}/{repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100') as GhPull[])
      .filter(p => p.merged_at && (!since || p.merged_at.slice(0, 10) >= since)).sort((a, b) => Date.parse(b.merged_at!) - Date.parse(a.merged_at!)).slice(0, limit) // the list is by last update, not merge
    const approvals: number[] = [], comments: number[] = [], waits: number[] = []
    for (const pr of pulls) {
      const author = pr.user?.login
      const reviews = (fetch(`repos/{owner}/{repo}/pulls/${pr.number}/reviews?per_page=100`) as GhReview[]).filter(r => isHuman(r.user) && r.user.login !== author)
      const latest = new Map<string, string>()
      for (const r of reviews) if (r.state !== 'COMMENTED') latest.set(r.user!.login!, r.state) // a plain comment does not replace an approval or a change request
      approvals.push([...latest.values()].filter(s => s === 'APPROVED').length)
      const inline = (fetch(`repos/{owner}/{repo}/pulls/${pr.number}/comments?per_page=100`) as GhComment[]).filter(c => isHuman(c.user) && c.user.login !== author).length
      const talk = (fetch(`repos/{owner}/{repo}/issues/${pr.number}/comments?per_page=100`) as GhComment[]).filter(c => isHuman(c.user) && c.user.login !== author).length
      comments.push(inline + talk + reviews.filter(r => r.body?.trim()).length)
      const first = reviews.map(r => Date.parse(r.submitted_at ?? '')).filter(Number.isFinite).sort((a, b) => a - b)[0]
      if (first !== undefined && first >= Date.parse(pr.created_at)) waits.push((first - Date.parse(pr.created_at)) / 3_600_000)
    }
    const round = (o: { median: number; p95: number }): { median: number; p95: number } => ({ median: Math.round(o.median * 10) / 10, p95: Math.round(o.p95 * 10) / 10 })
    return { prs: pulls.length, approvals: stat(approvals), comments: stat(comments), waitHours: waits.length ? { ...round(stat(waits)), of: waits.length } : null, unreviewed: pulls.length - waits.length }
  } catch (e) {
    return { unavailable: `GitHub was not readable (${(e as Error).message.split('\n')[0]?.slice(0, 120)}); is gh installed and logged in?` }
  }
}

export function ciTime(fetch: GhFetch, since: string | null, limit = 200): CiTime | { unavailable: string } {
  try {
    const runs = (fetch(`repos/{owner}/{repo}/actions/runs?event=pull_request&status=completed&per_page=100${since ? `&created=>=${since}` : ''}`) as { workflow_runs?: GhRun[] }[]).flatMap(p => p.workflow_runs ?? []).slice(0, limit)
    const mins = runs.map(r => (Date.parse(r.updated_at ?? '') - Date.parse(r.run_started_at ?? '')) / 60_000).filter(m => Number.isFinite(m) && m >= 0)
    const pct = (n: number): number => (runs.length ? Math.round((n / runs.length) * 100) : 0)
    return { runs: runs.length, minutes: { median: Math.round(median(mins) * 10) / 10, p95: Math.round(pctile(mins, 0.95) * 10) / 10 }, rerunPct: pct(runs.filter(r => (r.run_attempt ?? 1) > 1).length), failedPct: pct(runs.filter(r => r.conclusion === 'failure').length) }
  } catch (e) { return { unavailable: `GitHub was not readable (${(e as Error).message.split('\n')[0]?.slice(0, 120)})` } }
}

const median = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[Math.floor((s.length - 1) / 2)] ?? 0) + ((s.length % 2 === 0 ? (s[s.length / 2] ?? 0) - (s[s.length / 2 - 1] ?? 0) : 0) / 2) : 0 }
const lines = (root: string, sha: string): number | null => {
  const stat = gitIn(root, ['diff', '--numstat', `${sha}^1`, sha, '--', '.', ':!.rig'])
  return stat === null ? null : stat.split('\n').filter(Boolean).reduce((n, l) => n + l.split('\t').slice(0, 2).reduce((a, b) => a + (Number(b) || 0), 0), 0)
}

export function buildReport(root: string, since: string | null = null, maxQuestions = 3, settleDays = 14, now = Date.now()): Report {
  const merges = changeHistory(root).filter(m => !since || m.date >= since)
  const seen = new Set(merges.map(m => m.slug))
  const size = merges.map(m => lines(root, m.sha)).filter((n): n is number => n !== null)
  const reverted = merges.filter(m => m.reverted).length
  const fixedForward = merges.filter(m => m.fixedBy.length).length
  const zero = (): Report['tiers']['0'] => ({ merged: 0, reverted: 0, fixedForward: 0 })
  const tiers: Report['tiers'] = { '0': zero(), '1': zero(), '2': zero(), unknown: zero() }
  for (const m of merges) { const t = tiers[m.tier === null ? 'unknown' : String(m.tier) as '0']; t.merged++; if (m.reverted) t.reverted++; if (m.fixedBy.length) t.fixedForward++ }
  const shipped = shippedChanges(root).filter(c => !since || seen.has(c.slug))
  const hours: number[] = []
  let measured = 0, clean = 0
  for (const { slug } of shipped) {
    const dir = path.join(root, '.rig', 'changes', slug)
    const runs = readJsonl<RunRow>(path.join(dir, 'evidence', 'runs.jsonl'))
    if (runs.length) { measured++; if (runs.every(r => (r.exit === 0 || r.expectFail) && !r.timedOut)) clean++ }
    const first = gitIn(root, ['log', '--reverse', '--format=%cI', '--', `.rig/changes/${slug}`])?.split('\n')[0]
    const approved = readJson<{ at?: string } | null>(path.join(dir, 'approval.json'), null)?.at ?? '' // no approval record: ''
    if (first && approved && Date.parse(approved) >= Date.parse(first)) hours.push((Date.parse(approved) - Date.parse(first)) / 3_600_000)
  }
  const slugs = new Set(shipped.map(c => c.slug))
  const all = readJsonl<{ slug: string; by?: string; at?: string }>(path.join(root, '.rig', 'waivers.jsonl'))
  const waivers = all.filter(w => slugs.has(w.slug)).length
  const ages = all.map(w => ageDays(w.at ?? ''))
  const rows = shipped.map(c => agentRows(c.slug, root)).filter(r => r.length)
  const agents = { launches: rows.flat().length, tokens: rows.flat().reduce((t, r) => t + (r.tokens ?? 0), 0), minutes: Math.round(rows.flat().reduce((t, r) => t + (r.ms ?? 0), 0) / 6000) / 10, changes: rows.length }
  const humanLoad = humanLoadOf(root, shipped.map(c => c.slug), all, maxQuestions)
  const classes = mineCandidates(root).map(c => ({ ...c, changes: c.changes.filter(s => slugs.has(s)) })).filter(c => c.changes.length >= 2)
  return {
    merged: merges.length, shipped: shipped.length, since,
    prLines: size.length ? { median: median(size), max: Math.max(...size) } : null,
    firstPass: { measured, clean }, reverted, fixedForward, tiers, tierFit: tierFit(merges, settleDays, now),
    hoursToApproval: hours.length ? { median: Math.round(median(hours) * 10) / 10, of: hours.length } : null,
    waiversPerChange: shipped.length ? Math.round((waivers / shipped.length) * 100) / 100 : 0,
    waiverRows: { unowned: all.filter(w => !w.by || w.by === 'unknown').length, oldestDays: ages.length ? Math.max(...ages) : null },
    repeat: { classes: classes.length, changes: new Set(classes.flatMap(c => c.changes)).size },
    unavailable: ['CI first-pass rate (the CI provider holds it)', 'review time and findings fixed without a person (not recorded anywhere in the repo)', ...(humanLoad ? [] : ['human load (no shipped change has evidence/human.jsonl yet)'])],
    agents, humanLoad,
  }
}

// Per shipped change: the person's turns, the questions asked, approvals (approval.json) plus waiver rows, and attention minutes.
function humanLoadOf(root: string, slugs: string[], waivers: { slug: string }[], maxQuestions: number): HumanLoad | null {
  const loads = slugs.flatMap(slug => {
    const dir = path.join(root, '.rig', 'changes', slug)
    const file = path.join(dir, 'evidence', 'human.jsonl')
    const rows = fs.existsSync(file) ? readJsonl<HumanRow>(file) : []
    if (!rows.some(r => r.kind === 'prompt' || r.kind === 'stop')) return [] // absent, or written by an older copy that records only questions
    const approvals = (fs.existsSync(path.join(dir, 'approval.json')) ? 1 : 0) + waivers.filter(w => w.slug === slug).length
    return [{ ...summarise(rows), approvals }]
  })
  if (!loads.length) return null
  const of = (k: 'prompts' | 'questions' | 'approvals' | 'attentionMin'): Stat => stat(loads.map(l => l[k]))
  return { measured: loads.length, of: slugs.length, prompts: of('prompts'), questions: of('questions'), approvals: of('approvals'), attentionMin: of('attentionMin'), overCeiling: loads.filter(l => l.questions > maxQuestions).length, maxQuestions }
}

function humanLoadText(h: HumanLoad): string[] {
  const two = (o: Stat): string => `median ${o.median}, p95 ${o.p95}`
  return [`  human load (${h.measured} of ${h.of} shipped changes measured; attention = gaps between turns, each capped at 10 min):`, `    person turns             ${two(h.prompts)}`,
    `    questions asked          ${two(h.questions)}; over the ${h.maxQuestions}-question ceiling: ${h.overCeiling}`, `    approvals and waivers    ${two(h.approvals)}`, `    attention minutes        ${two(h.attentionMin)}`]
}

function humanTimeText(h: NonNullable<Report['humanTime']>): string[] {
  if ('unavailable' in h) return [`  human time (GitHub)        unavailable: ${h.unavailable}`]
  const two = (o: { median: number; p95: number }): string => `median ${o.median}, p95 ${o.p95}`
  return [`  human time (GitHub), ${h.prs} merged PR(s):`, `    approvals per PR         ${two(h.approvals)}`, `    human comments per PR    ${two(h.comments)}`,
    `    hours waiting on a person  ${h.waitHours ? `${two(h.waitHours)} (${h.waitHours.of} PR(s)); ${h.unreviewed} merged with no human review` : `n/a; ${h.unreviewed} merged with no human review`}`]
}

function ciText(c: NonNullable<Report['ci']>): string[] {
  return 'unavailable' in c ? [`  CI (GitHub)                unavailable: ${c.unavailable}`] : [`  CI (GitHub), ${c.runs} pull_request run(s): minutes median ${c.minutes.median}, p95 ${c.minutes.p95}; re-run ${c.rerunPct}%, failed ${c.failedPct}%`]
}

// The flags against outcomes, in two lines: how many flagged merges were fine (false positives) and how many bad ones tier 0 let through.
function tierFitText(f: TierFit, pct: (a: number, b: number) => string): string[] {
  if (!f.settled) return [`  tier flags vs outcomes     n/a: no merge with a known tier is ${f.settleDays}+ days old`]
  return [`  tier flags vs outcomes     ${f.settled} merge(s) ${f.settleDays}+ days old: ${f.flagged} flagged (tier 1-2), ${f.flaggedClean} of them never reverted or fixed forward (false positives ${pct(f.flaggedClean, f.flagged)})`,
    `                             ${f.bad} reverted or fixed forward, ${f.badMissed} of them at tier 0 (missed ${pct(f.badMissed, f.bad)})`]
}

export function reportText(r: Report): string {
  const pct = (a: number, b: number): string => (b ? `${Math.round((a / b) * 100)}%` : 'n/a')
  return [
    `rig report${r.since ? ` since ${r.since}` : ''}: ${r.merged} merged change(s), ${r.shipped} with records in the tree`,
    `  lines changed per merge    ${r.prLines ? `median ${r.prLines.median}, max ${r.prLines.max}` : 'n/a'}`,
    `  first-pass runs            ${pct(r.firstPass.clean, r.firstPass.measured)} (${r.firstPass.clean} of ${r.firstPass.measured} changes with recorded runs)`,
    `  reverted                   ${r.reverted} of ${r.merged}`,
    `  fixed forward              ${r.fixedForward} of ${r.merged} (Fixes-change: trailers)`,
    `  by tier (merged/reverted/fixed forward)  ${(['0', '1', '2', 'unknown'] as const).map(k => `${k}: ${r.tiers[k].merged}/${r.tiers[k].reverted}/${r.tiers[k].fixedForward}`).join(', ')}`,
    ...tierFitText(r.tierFit, pct),
    `  hours, first commit to approval  ${r.hoursToApproval ? `median ${r.hoursToApproval.median} (${r.hoursToApproval.of} change(s))` : 'n/a'}`,
    `  waivers per change         ${r.waiversPerChange} (${r.waiverRows.unowned} with no owner; oldest ${r.waiverRows.oldestDays === null ? 'n/a' : (Number.isFinite(r.waiverRows.oldestDays) ? `${r.waiverRows.oldestDays} day(s)` : 'age unknown')})`,
    `  repeat mistakes            ${r.repeat.classes} class(es) across ${r.repeat.changes} of ${r.shipped} change(s)`,
    `  agent cost                 ${r.agents.launches} launches, ${r.agents.tokens} tokens, ${r.agents.minutes} min over ${r.agents.changes} change(s)`,
    ...(r.humanLoad ? humanLoadText(r.humanLoad) : []),
    ...(r.humanTime ? humanTimeText(r.humanTime) : []),
    ...(r.ci ? ciText(r.ci) : []),
    ...(r.reviewHealth ? ['  review health (per approver, last risk.window merged PRs):', 'unavailable' in r.reviewHealth ? `    unavailable: ${r.reviewHealth.unavailable}` : r.reviewHealth.length ? healthText(r.reviewHealth) : '    no reviewed PRs'] : []),
    `not available here: ${r.unavailable.join('; ')}`,
  ].join('\n')
}

// `report --stages` and `report --pilot` (design 2026-12-19-targets-stages-pilot-design.md): only these sections print, so plain `report` is unchanged.
function cmdStagesPilot(args: Args, since: string | null): void {
  const lines: string[] = [], json: Record<string, unknown> = {}
  if (args.opt.stages) {
    const waits = stageWaits(stageRows(ROOT, since))
    if (args.opt.github) {
      const h = humanTime(ghFetch(ROOT), since), c = ciTime(ghFetch(ROOT), since)
      const hw = 'unavailable' in h ? null : h.waitHours, cm = 'unavailable' in c ? null : c.minutes.median
      waits.splice(2, 0, hw ? { stage: 'review wait (GitHub)', median: hw.median, of: hw.of } : { stage: 'review wait (GitHub)', median: null, of: 0, unavailable: 'GitHub was not readable' },
        cm !== null ? { stage: 'CI (GitHub)', median: Math.round((cm / 60) * 10) / 10, of: (c as { runs: number }).runs } : { stage: 'CI (GitHub)', median: null, of: 0, unavailable: 'GitHub was not readable' })
    }
    const top = bottleneck(waits), { targets } = readTargets(ROOT)
    const owner = top ? (targets?.stageOwners?.[top.stage] ?? targets?.owner ?? 'no owner set') : null
    json.stages = { waits, bottleneck: top, owner }
    lines.push('stages (median hours waiting):', ...waits.map((w: StageWait) => `  ${w.stage.padEnd(26)} ${w.median === null ? `unavailable: ${w.unavailable}` : `median ${w.median}h of ${w.of} change(s)`}`),
      top ? `bottleneck: ${top.stage} (${top.median}h median), owner: ${owner}` : 'bottleneck: none measurable yet (no merged change with dates to time)')
  }
  if (args.opt.pilot) {
    const days = Math.max(1, Math.floor(Number(typeof args.opt.days === 'string' ? args.opt.days : 30)) || 30)
    const { targets, malformed } = readTargets(ROOT)
    const w = windowOf(ROOT, days)
    json.pilot = { days, window: w, targets, malformed }
    if (!targets?.baseline) lines.push(`pilot: no ${targets ? 'baseline' : 'targets'} yet${malformed ? ' (.rig/targets.json is malformed)' : ''}. A person runs: targets set --speed <hours> --revert-rate <pct>, then targets baseline`)
    else {
      const v = pilotVerdict(targets, w)
      json.pilot = { ...(json.pilot as object), verdict: v }
      lines.push(`pilot, last ${days} day(s): ${w.n} merged change(s), median ${w.speedMedian ?? 'n/a'}h, revert rate ${Math.round(w.revertRate * 100)}%`, `baseline: ${targets.baseline.n} change(s), median ${targets.baseline.speedMedian}h, revert rate ${Math.round(targets.baseline.revertRate * 100)}%`, `verdict: ${v.verdict} (${v.why})`)
    }
  }
  out(args.opt.json ? JSON.stringify(json) : lines.join('\n'))
}

export function cmdReport(args: Args): void {
  const since = typeof args.opt.since === 'string' ? args.opt.since : null
  if (args.opt.stages || args.opt.pilot) return cmdStagesPilot(args, since)
  const maxQ = Number(typeof args.opt['max-questions'] === 'string' ? args.opt['max-questions'] : 3)
  const settle = Number(typeof args.opt['settle-days'] === 'string' ? args.opt['settle-days'] : 14)
  const r = buildReport(ROOT, since, Number.isFinite(maxQ) && maxQ >= 0 ? maxQ : 3, Number.isFinite(settle) && settle >= 0 ? settle : 14)
  if (args.opt.github) {
    r.humanTime = humanTime(ghFetch(ROOT), since, Math.max(1, Math.floor(Number(typeof args.opt.limit === 'string' ? args.opt.limit : 50)) || 50))
    r.ci = ciTime(ghFetch(ROOT), since)
    if (!('unavailable' in r.ci)) r.unavailable = r.unavailable.map(u => u.replace('CI first-pass rate (the CI provider holds it)', 'CI first-pass rate per change (CI minutes and re-runs are above)'))
    try { r.reviewHealth = reviewHealth(ghFetch(ROOT), since, parseRegistry(read(path.join(ROOT, SENSORS_JSON))).registry.risk.window, readAudits()) } catch (e) { r.reviewHealth = { unavailable: (e as Error).message.split('\n')[0]?.slice(0, 120) ?? 'GitHub was not readable' } }
    if (!('unavailable' in r.humanTime)) r.unavailable = r.unavailable.map(u => u.startsWith('review time') ? 'findings fixed without a person (not recorded anywhere in the repo)' : u)
  }
  out(args.opt.json ? JSON.stringify(r) : reportText(r))
}

// `sdlc problem "<what is broken>"` (R11 of the 2026-12-09 unhobbling design): an unattended run's way to say the environment is
// broken (a missing tool, a failing credential, a check that cannot start) instead of looping on it or working around it. It keeps
// the agent's sentence only, never a file's contents, and the next session start shows it to whoever is there.
const PROBLEMS = path.join(SDLC, 'problems.jsonl')
type Problem = { at: string; what: string }
export function cmdProblem(args: Args): void {
  const what = args.pos.join(' ').replace(/\s+/g, ' ').trim()
  if (!what) fail('usage: problem "<what is broken in the environment>"')
  fs.appendFileSync(PROBLEMS, JSON.stringify({ at: new Date().toISOString(), what: what.slice(0, 300) }) + '\n')
  out('recorded in .rig/problems.jsonl; the next session start shows it. Carry on with the work that does not need what is broken, or stop and say what is blocked.')
}
// The problems of the last `days` days, newest first, at most `max`.
export const recentProblems = (days = 7, max = 3): Problem[] => readJsonl<Problem>(PROBLEMS).filter(p => ageDays(p.at) <= days).reverse().slice(0, max)
