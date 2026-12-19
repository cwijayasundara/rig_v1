import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo, write, gitIn, sdlc } from './testkit.ts'
import { buildReport, reportText, humanTime, ciTime, tierFit } from './report.ts'

let repo: string
const at = (iso: string): void => { process.env.GIT_AUTHOR_DATE = iso; process.env.GIT_COMMITTER_DATE = iso }
const commit = (msg: string): void => { gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', msg) }
const REVIEW = '# Review\n- [category: missing-validation] input not checked\n'

// One change on a branch, merged with a merge commit: `codeLines` of source, runs as given, approved `hours` after the first commit.
function ship(slug: string, day: string, codeLines: number, runs: object[], hours: number, review = ''): string {
  gitIn(repo, 'checkout', '-qb', slug)
  at(`${day}T08:00:00Z`)
  write(repo, `.rig/changes/${slug}/spec.md`, '# Spec\n')
  commit(`spec ${slug}`)
  at(`${day}T12:00:00Z`)
  write(repo, `src/${slug}.js`, Array.from({ length: codeLines }, (_, i) => `export const v${i} = ${i}`).join('\n') + '\n')
  write(repo, `.rig/changes/${slug}/approval.json`, JSON.stringify({ by: 'p', at: new Date(Date.parse(`${day}T08:00:00Z`) + hours * 3_600_000).toISOString() }))
  write(repo, `.rig/changes/${slug}/evidence/runs.jsonl`, runs.map(r => JSON.stringify(r)).join('\n') + '\n')
  write(repo, `.rig/changes/${slug}/review.md`, review)
  write(repo, `.rig/changes/${slug}/pr.md`, '# PR\n')
  commit(`ship ${slug}`)
  gitIn(repo, 'checkout', '-q', 'main')
  at(`${day}T18:00:00Z`)
  gitIn(repo, 'merge', '--no-ff', '-qm', `merge ${slug}`, slug)
  return gitIn(repo, 'rev-parse', 'HEAD')
}
const pass = { cmd: 'npm test', exit: 0 }

beforeEach(() => {
  repo = makeRepo()
  ship('alpha', '2026-10-01', 10, [pass, { cmd: 'red', exit: 1, expectFail: true }], 2, REVIEW)
  ship('beta', '2026-10-02', 30, [{ cmd: 'npm test', exit: 1 }, pass], 4, REVIEW)
  write(repo, '.rig/waivers.jsonl', JSON.stringify({ slug: 'beta', sensor: 'size', file: 'src/beta.js', reason: 'generated', by: 'p', at: '2026-10-02T00:00:00Z' }) + '\n')
  commit('waive')
  const gamma = ship('gamma', '2026-10-03', 20, [pass], 6)
  at('2026-10-04T09:00:00Z')
  gitIn(repo, 'revert', '-m', '1', '--no-edit', gamma)
})

test('report: size, first-pass, reverts, time to approval, waivers and repeat mistakes come from git and the change records', () => {
  const r = buildReport(repo)
  assert.deepEqual([r.merged, r.shipped], [3, 2], 'gamma was reverted, so its records left the tree')
  assert.deepEqual(r.prLines, { median: 20, max: 30 })
  assert.deepEqual(r.firstPass, { measured: 2, clean: 1 }, 'beta failed before it passed; alpha only failed an expected red run')
  assert.equal(r.reverted, 1)
  assert.equal(r.fixedForward, 0)
  assert.deepEqual(r.tiers, { '0': { merged: 0, reverted: 0, fixedForward: 0 }, '1': { merged: 0, reverted: 0, fixedForward: 0 }, '2': { merged: 0, reverted: 0, fixedForward: 0 }, unknown: { merged: 3, reverted: 1, fixedForward: 0 } }, 'bodies with no Risk section count as unknown, never as tier 0')
  assert.deepEqual(r.hoursToApproval, { median: 3, of: 2 })
  assert.equal(r.waiversPerChange, 0.5)
  assert.deepEqual(r.repeat, { classes: 1, changes: 2 })
})

test('report: --since drops earlier changes, and what git cannot know is named, not guessed', () => {
  const r = buildReport(repo, '2026-10-02')
  assert.deepEqual([r.merged, r.shipped], [2, 1])
  assert.equal(r.since, '2026-10-02')
  const text = reportText(r)
  assert.match(text, /not available here: CI first-pass rate .*review time/)
  assert.doesNotMatch(text, /PR count|prs merged/i)
})

test('sdlc report prints the text, and --json the same numbers', () => {
  const json = JSON.parse(sdlc(repo, ['report', '--json']).stdout)
  assert.equal(json.merged, 3)
  assert.match(sdlc(repo, ['report']).stdout, /rig report: 3 merged change\(s\), 2 with records[\s\S]*reverted\s+1 of 3[\s\S]*fixed forward\s+0 of 3[\s\S]*by tier \(merged\/reverted\/fixed forward\)\s+0: 0\/0\/0, 1: 0\/0\/0, 2: 0\/0\/0, unknown: 3\/1\/0/)
})

test('report: a repo with no shipped changes reports zeros, not errors', () => {
  const empty = makeRepo()
  assert.deepEqual([buildReport(empty).merged, buildReport(empty).prLines, buildReport(empty).hoursToApproval], [0, null, null])
})

test('report: one commit that ships two changes counts both, and a timed-out expected failure is not clean', () => {
  at('2026-10-05T09:00:00Z')
  for (const slug of ['delta', 'echo']) write(repo, `.rig/changes/${slug}/pr.md`, '# PR\n')
  write(repo, '.rig/changes/echo/evidence/runs.jsonl', JSON.stringify({ cmd: 'red', exit: 124, expectFail: true, timedOut: true }) + '\n')
  commit('squash two changes')
  const r = buildReport(repo)
  assert.equal(r.merged, 5)
  assert.deepEqual(r.firstPass, { measured: 3, clean: 1 })
})

// A fake GitHub: the endpoint (without the query string) to its rows. Three merged PRs, one open, one by a bot-reviewed author.
const pull = (number: number, merged: string | null, created: string, login = 'ann'): object => ({ number, merged_at: merged, created_at: created, user: { login, type: 'User' } })
const person = (login: string): object => ({ login, type: 'User' })
const bot = { login: 'claude[bot]', type: 'Bot' }
const fakeGithub = (table: Record<string, object[]>) => (endpoint: string): object[] => table[endpoint.replace(/^repos\/\{owner\}\/\{repo\}\//, '').replace(/\?.*$/, '')] ?? []

test('report --github: approvals count distinct humans by latest state, bots and the author never count, wait runs to the first human review', () => {
  const t = humanTime(fakeGithub({
    pulls: [pull(1, '2026-10-02T10:00:00Z', '2026-10-02T08:00:00Z'), pull(2, '2026-10-03T10:00:00Z', '2026-10-03T08:00:00Z'), pull(3, '2026-10-04T10:00:00Z', '2026-10-04T08:00:00Z'), pull(4, null, '2026-10-04T08:00:00Z')],
    'pulls/1/reviews': [{ user: person('bo'), state: 'CHANGES_REQUESTED', submitted_at: '2026-10-02T09:00:00Z', body: 'fix' }, { user: person('bo'), state: 'APPROVED', submitted_at: '2026-10-02T09:30:00Z', body: '' }, { user: bot, state: 'APPROVED', submitted_at: '2026-10-02T08:05:00Z', body: 'ok' }, { user: person('ann'), state: 'APPROVED', submitted_at: '2026-10-02T09:40:00Z' }],
    'pulls/1/comments': [{ user: person('bo') }, { user: bot }, { user: person('ann') }],
    'issues/1/comments': [{ user: person('cy') }],
    'pulls/2/reviews': [{ user: person('bo'), state: 'APPROVED', submitted_at: '2026-10-03T14:00:00Z', body: '' }, { user: person('bo'), state: 'COMMENTED', submitted_at: '2026-10-03T14:05:00Z', body: 'nit' }],
  }), null)
  assert.ok(!('unavailable' in t))
  const h = t as Exclude<typeof t, { unavailable: string }>
  assert.equal(h.prs, 3, 'the open PR is not read')
  assert.deepEqual(h.approvals, { median: 1, p95: 1 }, 'PR 1: bo approved after asking for changes (1); the bot and the author are not counted; PR 3 has none (0)')
  assert.deepEqual(h.comments, { median: 1, p95: 3 }, 'PR 1: bo inline, cy talk, bo review body "fix" (3); PR 2: the nit (1); PR 3: 0')
  assert.deepEqual(h.waitHours, { median: 3.5, p95: 6, of: 2 }, 'PR 1 waited 1h, PR 2 waited 6h, so the median is their mean; the human review is the first non-author one')
  assert.equal(h.unreviewed, 1)
})

test('report --github: --since and the limit trim the window; an unreadable GitHub is named, not guessed', () => {
  const pulls = [pull(5, '2026-10-05T10:00:00Z', '2026-10-05T08:00:00Z'), pull(6, '2026-09-01T10:00:00Z', '2026-09-01T08:00:00Z')]
  assert.equal((humanTime(fakeGithub({ pulls }), '2026-10-01') as { prs: number }).prs, 1)
  assert.equal((humanTime(fakeGithub({ pulls }), null, 1) as { prs: number }).prs, 1)
  const stale = [pull(7, '2026-10-01T10:00:00Z', '2026-10-01T08:00:00Z'), pull(8, '2026-10-09T10:00:00Z', '2026-10-09T08:00:00Z')] // listed by update: the older merge comes first
  const seen: string[] = []
  humanTime(e => { seen.push(e); return e.startsWith('repos/{owner}/{repo}/pulls?') ? stale : [] }, null, 1)
  assert.ok(seen.some(e => e.includes('/pulls/8/')) && !seen.some(e => e.includes('/pulls/7/')), 'the limit keeps the most recently merged, not the most recently updated')
  const t = humanTime(() => { throw new Error('gh: not logged in\nextra') }, null)
  assert.deepEqual(Object.keys(t), ['unavailable'])
  assert.match((t as { unavailable: string }).unavailable, /not logged in.*gh installed/)
})

test('report --github: CI time is the run duration, re-run and failure share of the pull_request runs; an unreadable GitHub is named', () => {
  const run = (start: string, end: string, extra = {}) => ({ run_started_at: `2026-10-02T${start}:00Z`, updated_at: `2026-10-02T${end}:00Z`, run_attempt: 1, conclusion: 'success', ...extra })
  const c = ciTime(fakeGithub({ 'actions/runs': [{ workflow_runs: [run('10:00', '10:04'), run('10:00', '10:10', { run_attempt: 2 }), run('11:00', '11:02', { conclusion: 'failure' }), run('12:00', '12:08')] }] }), null)
  assert.deepEqual(c, { runs: 4, minutes: { median: 6, p95: 10 }, rerunPct: 25, failedPct: 25 })
  assert.equal((ciTime(fakeGithub({ 'actions/runs': [{ workflow_runs: [run('10:00', '10:04'), run('10:00', '10:10')] }] }), null, 1) as { runs: number }).runs, 1)
  assert.match(reportText({ ...buildReport(repo), ci: c }), /CI \(GitHub\), 4 pull_request run\(s\): minutes median 6, p95 10; re-run 25%, failed 25%/)
  assert.deepEqual(Object.keys(ciTime(() => { throw new Error('gh: not logged in') }, null)), ['unavailable'])
})

test('report --github through the CLI: the default report stays git-only, --github adds the block, a missing gh says so', () => {
  assert.doesNotMatch(sdlc(repo, ['report']).stdout, /human time/)
  const r = sdlc(repo, ['report', '--github'], { env: { RIG_GH: '/nonexistent/gh' } })
  assert.equal(r.code, 0)
  assert.match(r.stdout, /human time \(GitHub\)\s+unavailable/)
  assert.match(r.stdout, /not available here: CI first-pass rate .*review time/, 'review time stays unavailable when GitHub could not be read')
})

test('report: agent cost sums the shipped changes\' agents.jsonl', () => {
  write(repo, '.rig/changes/alpha/evidence/agents.jsonl', [{ kind: 'launch', id: 'a', agent: 'x', model: 'haiku', at: 'now' }, { kind: 'done', id: 'a', status: 'DONE', note: '', tokens: 1200, toolUses: 3, ms: 120000 }, { kind: 'launch', id: 'b', agent: 'x', model: null, at: 'now' }].map(r => JSON.stringify(r)).join('\n') + '\n')
  commit('agents')
  const r = buildReport(repo)
  assert.deepEqual(r.agents, { launches: 2, tokens: 1200, minutes: 2, changes: 1 })
  assert.match(reportText(r), /agent cost +2 launches, 1200 tokens, 2 min over 1 change\(s\)/)
})

// R11 (2026-12-09 unhobbling design): an unattended run can say the environment is broken; the next session start shows it.
test('problem records one line, refuses an empty one, and the next session start shows it', () => {
  const r = sdlc(repo, ['problem', 'npm', 'test', 'cannot', 'start:', 'node_modules', 'missing'])
  assert.equal(r.code, 0, r.stderr)
  assert.match(r.stdout, /recorded in \.rig\/problems\.jsonl/)
  assert.notEqual(sdlc(repo, ['problem']).code, 0)
  const ctx = JSON.parse(sdlc(repo, ['hook', 'session-start'], { input: JSON.stringify({ session_id: 's1' }) }).stdout).hookSpecificOutput.additionalContext
  assert.match(ctx, /rig problem reported \d{4}-\d{2}-\d{2}: npm test cannot start: node_modules missing/)
  assert.match(ctx, /sdlc\.ts problem "<what>"/)
})

test('report: a merge a later commit names in a Fixes-change trailer counts as fixed forward, in its tier', () => {
  const dir = makeRepo()
  const g = (...a: string[]): string => gitIn(dir, ...a)
  write(dir, '.rig/changes/cart/pr.md', 'pr\n'); write(dir, '.rig/changes/cart/pr-body.md', '## Risk\n\nTier 0: none of the signals\n')
  g('add', '-A'); g('commit', '-qm', 'ship cart')
  g('commit', '-q', '--allow-empty', '-m', 'fix: cart rounding\n\nFixes-change: cart')
  const r = buildReport(dir)
  assert.equal(r.fixedForward, 1); assert.deepEqual(r.tiers['0'], { merged: 1, reverted: 0, fixedForward: 1 })
  assert.match(reportText(r), /fixed forward\s+1 of 1/)
})

test('tierFit: flagged merges that never went bad are false positives, bad tier-0 merges are misses, and young or unknown-tier merges are left out', () => {
  const now = Date.parse('2026-12-13T00:00:00Z')
  const m = (date: string, tier: 0 | 1 | 2 | null, reverted = false, fixedBy: string[] = []) => ({ date, tier, reverted, fixedBy })
  const merges = [m('2026-11-01', 1), m('2026-11-01', 2), m('2026-11-01', 1, true), m('2026-11-01', 0, false, ['f']), m('2026-11-01', 0), m('2026-11-01', null, true), m('2026-12-10', 1)]
  assert.deepEqual(tierFit(merges, 14, now), { settleDays: 14, settled: 5, flagged: 3, flaggedBad: 1, flaggedClean: 2, bad: 2, badMissed: 1 })
  assert.equal(tierFit(merges, 60, now).settled, 0, 'nothing has settled')
})

test('report prints the tier fit, and n/a when no merge has settled', () => {
  const dir = makeRepo()
  at('2026-11-01T12:00:00Z')
  write(dir, '.rig/changes/a/pr.md', 'pr\n'); write(dir, '.rig/changes/a/pr-body.md', '## Risk\n\nTier 1\n'); gitIn(dir, 'add', '-A'); gitIn(dir, 'commit', '-qm', 'ship a')
  write(dir, '.rig/changes/b/pr.md', 'pr\n'); write(dir, '.rig/changes/b/pr-body.md', '## Risk\n\nTier 0: none of the signals\n'); gitIn(dir, 'add', '-A'); gitIn(dir, 'commit', '-qm', 'ship b')
  gitIn(dir, 'commit', '-q', '--allow-empty', '-m', 'fix: b\n\nFixes-change: b')
  const later = buildReport(dir, null, 3, 14, Date.parse('2026-12-13T00:00:00Z'))
  assert.deepEqual(later.tierFit, { settleDays: 14, settled: 2, flagged: 1, flaggedBad: 0, flaggedClean: 1, bad: 1, badMissed: 1 })
  assert.match(reportText(later), /tier flags vs outcomes\s+2 merge\(s\) 14\+ days old: 1 flagged \(tier 1-2\), 1 of them never reverted or fixed forward \(false positives 100%\)\n\s+1 reverted or fixed forward, 1 of them at tier 0 \(missed 100%\)/)
  assert.match(reportText(buildReport(dir, null, 3, 14, Date.parse('2026-11-05T00:00:00Z'))), /tier flags vs outcomes\s+n\/a: no merge with a known tier is 14\+ days old/)
})

test('report --stages names the longest wait and lists the stages git cannot see as unavailable', () => {
  const r = sdlc(repo, ['report', '--stages'])
  assert.equal(r.code, 0)
  assert.match(r.stdout, /plan and design\s+median 3h of 2 change\(s\)/)
  assert.match(r.stdout, /build, test and review\s+median 7h of 2 change\(s\)/)
  assert.match(r.stdout, /merged to live\s+unavailable: the deployment logs hold it/)
  assert.match(r.stdout, /bottleneck: build, test and review \(7h median\), owner: no owner set/)
  assert.doesNotMatch(r.stdout, /rig report/, 'only the stage section prints')
})

test('report --stages on a repo with no merges names no bottleneck', () => {
  const r = sdlc(makeRepo(), ['report', '--stages'])
  assert.equal(r.code, 0); assert.match(r.stdout, /bottleneck: none measurable yet/)
})

test('report --pilot without targets says what to run; with a baseline it prints a verdict line', () => {
  const none = sdlc(repo, ['report', '--pilot']); assert.equal(none.code, 0); assert.match(none.stdout, /pilot: no targets yet.*targets set/)
  const human = { env: { SDLC_HUMAN: '1' } }
  assert.equal(sdlc(repo, ['targets', 'set', '--speed', '8', '--revert-rate', '50'], human).code, 0)
  assert.match(sdlc(repo, ['report', '--pilot']).stdout, /pilot: no baseline yet/)
  assert.equal(sdlc(repo, ['targets', 'baseline'], human).code, 0)
  const r = sdlc(repo, ['report', '--pilot', '--days', '3650'])
  assert.match(r.stdout, /3 merged change\(s\)[\s\S]*baseline: 3 change\(s\)[\s\S]*verdict: too-few \(3 change\(s\) in the window; at least 5/)
  assert.equal(JSON.parse(sdlc(repo, ['report', '--pilot', '--days', '3650', '--json']).stdout).pilot.verdict.verdict, 'too-few')
})
