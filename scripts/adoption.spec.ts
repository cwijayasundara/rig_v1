// Slice 3 (design 2026-12-19-adoption-extras-design.md): the slow-test note, the Rig-Change trailer, the revert-spike rung proposal, the workshop checklist.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo, write, gitIn, sdlc } from './testkit.ts'
import { slowNote, SLOW_TEST_MS } from './initbaseline.ts'
import { proposeRung } from './autonomy.ts'

test('slowNote names the seconds past 120 s, only for the unit sensor', () => {
  assert.equal(SLOW_TEST_MS, 120_000)
  assert.match(slowNote('unit', 121_000)!, /unit: the tests took 121 s.*faster subset/)
  assert.equal(slowNote('unit', 119_000), null)
  assert.equal(slowNote('lint', 500_000), null)
})

// ---- the Rig-Change trailer ----
// The git hooks these specs run use CLAUDE_PROJECT_DIR when it is set, and the Stop hook sets it to the real repo (see commitgate.spec.ts).
delete process.env.CLAUDE_PROJECT_DIR
const trailer = (repo: string, key: string): string => gitIn(repo, 'log', '-1', `--format=%(trailers:key=${key},valueonly)`)
function hooked(): string {
  const repo = makeRepo()
  sdlc(repo, ['vendor']); sdlc(repo, ['hooks', 'install'])
  gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'harness')
  return repo
}
test('a commit with an active change gets Rig-Change: <slug>; one with none does not; --no-verify gets neither trailer', () => {
  const repo = hooked()
  write(repo, 'src/a.js', 'export const a = 1\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'no change active')
  assert.equal(trailer(repo, 'Rig-Change'), ''); assert.equal(trailer(repo, 'Rig-Verified'), 'pass')
  assert.equal(sdlc(repo, ['new', 'add-widget', '--type', 'feature']).code, 0)
  write(repo, 'src/b.js', 'export const b = 1\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'with change')
  assert.equal(trailer(repo, 'Rig-Change'), 'add-widget')
  write(repo, 'src/c.js', 'export const c = 1\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'skipped', '--no-verify')
  assert.equal(trailer(repo, 'Rig-Change'), ''); assert.equal(trailer(repo, 'Rig-Verified'), '')
})

// ---- the revert-spike proposal ----
// `merges` changes merged one by one; the first `reverted` of them are reverted by a later commit.
function mergesWithReverts(merges: number, reverted: number, rung: number): string {
  const repo = makeRepo()
  const shas: string[] = []
  for (let i = 0; i < merges; i++) {
    const slug = `c${i}`
    gitIn(repo, 'checkout', '-qb', slug); write(repo, `.rig/changes/${slug}/pr.md`, '# PR\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', `ship ${slug}`)
    gitIn(repo, 'checkout', '-q', 'main'); gitIn(repo, 'merge', '--no-ff', '-qm', `merge ${slug}`, slug); shas.push(gitIn(repo, 'rev-parse', 'HEAD'))
  }
  for (const sha of shas.slice(0, reverted)) gitIn(repo, 'revert', '-m', '1', '--no-edit', sha)
  write(repo, '.rig/autonomy.json', JSON.stringify({ rung, since: 'x', deferred: [], history: [] }))
  return repo
}
test('proposeRung: reverts rose proposes one rung down, once more than 10% of the recent merges went bad', () => {
  const p = proposeRung(mergesWithReverts(10, 6, 2))
  assert.equal(p?.to, 1); assert.match(p!.why, /reverts rose: 6 of 10/)
})
test('proposeRung: one revert in ten, fewer than five merges and rung 0 propose no drop for reverts', () => {
  assert.doesNotMatch(proposeRung(mergesWithReverts(10, 1, 2))?.why ?? '', /reverts rose/)
  assert.doesNotMatch(proposeRung(mergesWithReverts(4, 4, 2))?.why ?? '', /reverts rose/)
  assert.equal(proposeRung(mergesWithReverts(10, 6, 0)), null)
})

// ---- the workshop checklist ----
const cases = (n: number): string => '| ID | Requirement | Intent | Behaviour | Level | Data | Expected | Access |\n|---|---|---|---|---|---|---|---|\n' + Array.from({ length: n }, (_, i) => `| TC-${i + 1} | FR-1 | widget | B1 | unit | - | returns ${i} | - |`).join('\n') + '\n'
test('workshop on an empty repo prints person-only and unmet rows and exits 0', () => {
  const r = sdlc(makeRepo(), ['workshop'])
  assert.equal(r.code, 0); assert.match(r.stdout, /\[\?\] .*product owner/); assert.match(r.stdout, /\[ \] .*CI/)
  assert.match(r.stdout, /\[ \] .*10 or more cases/)
})
test('workshop counts the sprint\'s cases and data, and reads policy owners and CI from files', () => {
  const repo = makeRepo()
  write(repo, '.rig/product/sprints/sprint-1/testplan/cases.md', cases(9))
  assert.match(sdlc(repo, ['workshop']).stdout, /\[ \] .*10 or more cases.*9 found/)
  write(repo, '.rig/product/sprints/sprint-1/testplan/cases.md', cases(10))
  write(repo, '.rig/product/sprints/sprint-1/testplan/data/cart.json', '{}')
  write(repo, '.claude/skills/policy-security/SKILL.md', '---\nname: policy-security\nowner: <the team or person who owns this policy>\n---\n')
  write(repo, '.github/workflows/rig-check.yml', 'name: rig\n')
  let out = sdlc(repo, ['workshop']).stdout
  assert.match(out, /\[x\] .*10 or more cases/); assert.match(out, /\[x\] .*example data/); assert.match(out, /\[ \] .*policies.*policy-security/); assert.match(out, /\[x\] .*CI/)
  write(repo, '.claude/skills/policy-security/SKILL.md', '---\nname: policy-security\nowner: Dana Lee\n---\n')
  out = sdlc(repo, ['workshop', '1']).stdout
  assert.match(out, /\[x\] .*policies/)
})
