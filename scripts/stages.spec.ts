// Stage waits, the bottleneck pick, the pilot verdict and the person-only targets file (design 2026-12-19-targets-stages-pilot-design.md).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, write, gitIn, sdlc } from './testkit.ts'
import { stageWaits, bottleneck, speedMedian, pilotVerdict, readTargets, stageRows, windowOf, type StageRow, type Targets } from './stages.ts'

const h = (n: number): string => new Date(Date.parse('2026-10-01T00:00:00Z') + n * 3_600_000).toISOString()
const row = (slug: string, first: number | null, approved: number | null, merged: number): StageRow => ({ slug, first: first === null ? null : h(first), approvedAt: approved === null ? null : h(approved), mergedAt: h(merged) })
const human = { env: { SDLC_HUMAN: '1' } }
const base = { at: 'x', since: null, n: 10, speedMedian: 20, revertRate: 0.1 }
const targets = (over: Partial<Targets> = {}): Targets => ({ speed: { target: 15 }, quality: { ceiling: 0.2 }, baseline: base, ...over })

test('stageWaits gives medians and skips rows with a missing or earlier-than-first approval', () => {
  const w = stageWaits([row('a', 0, 2, 10), row('b', 0, 4, 10), row('c', 0, null, 10), row('d', 5, 1, 10)])
  const plan = w.find(s => s.stage === 'plan and design')!, build = w.find(s => s.stage === 'build, test and review')!
  assert.deepEqual([plan.median, plan.of], [3, 2]) // a: 2h, b: 4h; c has no approval, d approved before its first commit
  assert.deepEqual([build.median, build.of], [7, 2]) // a: 8h, b: 6h; d's bad approval date leaves it out of both stages
})

test('stageWaits lists the stages git cannot see as unavailable with a reason, never zero', () => {
  const un = stageWaits([row('a', 0, 2, 10)]).filter(s => s.unavailable)
  assert.deepEqual(un.map(s => s.stage), ['request to requirements', 'merged to live', 'detected to fixed'])
  for (const s of un) { assert.equal(s.median, null); assert.match(s.unavailable!, /hold/) }
  assert.ok(stageWaits([]).every(s => s.median === null))
})

test('bottleneck names the largest median and is null when nothing is measured', () => {
  assert.equal(bottleneck(stageWaits([row('a', 0, 2, 20)]))!.stage, 'build, test and review')
  assert.equal(bottleneck(stageWaits([])), null)
})

test('speedMedian is first commit to merge in hours', () => {
  assert.deepEqual(speedMedian([row('a', 0, 2, 10), row('b', 0, 2, 20), row('c', null, 2, 30)]), { median: 15, of: 2 })
  assert.equal(speedMedian([]), null)
})

test('pilotVerdict returns each of the four verdicts', () => {
  const w = (speedMedian: number, revertRate: number) => ({ n: 8, speedMedian, revertRate })
  assert.equal(pilotVerdict(targets(), w(15, 0.1)).verdict, 'expand')
  assert.equal(pilotVerdict(targets(), w(15, 0.2)).verdict, 'add-tests')
  assert.equal(pilotVerdict(targets(), w(16, 0.1)).verdict, 'recheck-bottleneck')
  assert.equal(pilotVerdict(targets(), w(16, 0.3)).verdict, 'back-to-shadow')
})

test('pilotVerdict says too-few under 5 changes, and when the window has no speed to judge', () => {
  assert.equal(pilotVerdict(targets(), { n: 4, speedMedian: 1, revertRate: 0 }).verdict, 'too-few')
  assert.equal(pilotVerdict(targets(), { n: 9, speedMedian: null, revertRate: 0 }).verdict, 'too-few')
})

// A repo with two merged changes, one first commit 10h before its merge, the other 20h.
function repoWithMerges(): string {
  const repo = makeRepo()
  const at = (iso: string): void => { process.env.GIT_AUTHOR_DATE = iso; process.env.GIT_COMMITTER_DATE = iso }
  const ship = (slug: string, day: string, mergeAt: string): void => {
    gitIn(repo, 'checkout', '-qb', slug); at(`${day}T08:00:00Z`)
    write(repo, `.rig/changes/${slug}/spec.md`, '# Spec\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', `spec ${slug}`)
    write(repo, `.rig/changes/${slug}/approval.json`, JSON.stringify({ by: 'p', at: `${day}T10:00:00Z` }))
    write(repo, `.rig/changes/${slug}/pr.md`, '# PR\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', `ship ${slug}`)
    gitIn(repo, 'checkout', '-q', 'main'); at(mergeAt); gitIn(repo, 'merge', '--no-ff', '-qm', `merge ${slug}`, slug)
  }
  ship('alpha', '2026-10-01', '2026-10-01T18:00:00Z'); ship('beta', '2026-10-02', '2026-10-03T04:00:00Z') // beta merges 20h after its first commit
  return repo
}

test('stageRows and windowOf read first commit, approval and merge from git', () => {
  const repo = repoWithMerges()
  const rows = stageRows(repo, null)
  assert.deepEqual(rows.map(r => r.slug).sort(), ['alpha', 'beta'])
  assert.deepEqual(speedMedian(rows), { median: 15, of: 2 })
  const w = windowOf(repo, 365, Date.parse('2026-12-01T00:00:00Z'))
  assert.deepEqual(w, { n: 2, speedMedian: 15, revertRate: 0 })
  assert.equal(windowOf(repo, 1, Date.parse('2026-12-01T00:00:00Z')).n, 0)
})

test('targets set and baseline refuse without SDLC_HUMAN=1', () => {
  const repo = repoWithMerges()
  for (const a of [['targets', 'set', '--speed', '15', '--revert-rate', '10'], ['targets', 'baseline']]) {
    const r = sdlc(repo, a); assert.notEqual(r.code, 0); assert.match(r.stderr, /human-only/)
  }
  assert.equal(fs.existsSync(path.join(repo, '.rig', 'targets.json')), false)
})

test('baseline before set fails and names targets set', () => {
  const r = sdlc(repoWithMerges(), ['targets', 'baseline'], human)
  assert.notEqual(r.code, 0); assert.match(r.stderr, /targets set/)
})

test('set then baseline writes targets.json with the fixture numbers; show prints them', () => {
  const repo = repoWithMerges()
  assert.equal(sdlc(repo, ['targets', 'set', '--speed', '15', '--revert-rate', '10', '--owner', 'Dana'], human).code, 0)
  assert.equal(sdlc(repo, ['targets', 'baseline'], human).code, 0)
  const t = JSON.parse(fs.readFileSync(path.join(repo, '.rig', 'targets.json'), 'utf8')) as Targets
  assert.equal(t.owner, 'Dana'); assert.equal(t.speed.target, 15); assert.equal(t.quality.ceiling, 0.1)
  assert.deepEqual([t.baseline!.n, t.baseline!.speedMedian, t.baseline!.revertRate], [2, 15, 0])
  const show = sdlc(repo, ['targets', 'show']); assert.equal(show.code, 0); assert.match(show.stdout, /speed target 15/)
})

test('set refuses a non-positive speed and a revert rate outside 0-100', () => {
  const repo = repoWithMerges()
  assert.notEqual(sdlc(repo, ['targets', 'set', '--speed', '0', '--revert-rate', '10'], human).code, 0)
  assert.notEqual(sdlc(repo, ['targets', 'set', '--speed', '5', '--revert-rate', '150'], human).code, 0)
})

test('show with no file exits 0 and says what to run; a malformed file reads as absent', () => {
  const repo = repoWithMerges()
  const none = sdlc(repo, ['targets', 'show']); assert.equal(none.code, 0); assert.match(none.stdout, /targets set/)
  write(repo, '.rig/targets.json', '{not json')
  assert.deepEqual(readTargets(repo), { targets: null, malformed: true })
  assert.equal(sdlc(repo, ['targets', 'show']).code, 0)
})
