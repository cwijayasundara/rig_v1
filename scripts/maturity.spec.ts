// The maturity ladder: a person-set level per stage, the next step, and the bottleneck first (design 2026-12-19-maturity-ladder-design.md).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, write, gitIn, sdlc } from './testkit.ts'
import { STAGES, NEXT, readMaturity, maturityText } from './maturity.ts'

const human = { env: { SDLC_HUMAN: '1' } }
const file = (repo: string): string => path.join(repo, '.rig', 'maturity.json')
const set = (repo: string, stage: string, level: string, why = 'w') => sdlc(repo, ['maturity', 'set', stage, level, '--why', why], human)

// Two merged changes whose build wait (8h, 18h) is longer than their plan wait (2h each), so the bottleneck is build, test and review.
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
  ship('alpha', '2026-10-01', '2026-10-01T18:00:00Z'); ship('beta', '2026-10-02', '2026-10-03T04:00:00Z')
  return repo
}

test('set refuses without SDLC_HUMAN=1 and leaves no file', () => {
  const repo = makeRepo()
  const r = sdlc(repo, ['maturity', 'set', 'plan', 'walk', '--why', 'x'])
  assert.notEqual(r.code, 0); assert.match(r.stderr, /human-only/)
  assert.equal(fs.existsSync(file(repo)), false)
})

test('set rejects an unknown stage or level and a missing --why, leaving the file untouched', () => {
  const repo = makeRepo()
  for (const a of [['plan', 'sprint'], ['planning', 'walk']]) assert.notEqual(set(repo, ...(a as [string, string])).code, 0)
  assert.notEqual(sdlc(repo, ['maturity', 'set', 'plan', 'walk'], human).code, 0)
  assert.equal(fs.existsSync(file(repo)), false)
})

test('set records level, by, at, why and a history row, and a move down is allowed', () => {
  const repo = makeRepo()
  assert.equal(set(repo, 'build', 'walk', 'auto mode from spec.md').code, 0)
  assert.equal(set(repo, 'build', 'crawl', 'reverts rose').code, 0)
  const { maturity } = readMaturity(repo)
  assert.equal(maturity!.stages.build!.level, 'crawl'); assert.equal(maturity!.stages.build!.why, 'reverts rose')
  assert.ok(maturity!.stages.build!.by && maturity!.stages.build!.at)
  assert.deepEqual(maturity!.history.map(h => [h.stage, h.level]), [['build', 'walk'], ['build', 'crawl']])
})

test('show with no file says no level is set, names the command, and exits 0', () => {
  const r = sdlc(makeRepo(), ['maturity'])
  assert.equal(r.code, 0)
  for (const s of STAGES) assert.match(r.stdout, new RegExp(`${s}\\s+not set`))
  assert.match(r.stdout, /maturity set <stage> <crawl\|walk\|run> --why/)
})

test('show prints the next-level line, and top of the ladder for run', () => {
  const repo = makeRepo()
  set(repo, 'plan', 'crawl'); set(repo, 'design', 'walk'); set(repo, 'test', 'run')
  const out = sdlc(repo, ['maturity', 'show']).stdout
  assert.ok(out.includes(NEXT.plan.walk)); assert.ok(out.includes(NEXT.design.run))
  assert.match(out, /test\s+run\s+top of the ladder/)
})

test('show puts the bottleneck stages first and labels them; an empty repo has no focus line', () => {
  const repo = repoWithMerges()
  set(repo, 'plan', 'walk')
  const lines = sdlc(repo, ['maturity']).stdout.split('\n')
  const rows = lines.filter(l => /^  (plan|design|build|test|deploy|maintain)\s/.test(l)).map(l => l.trim().split(/\s+/)[0])
  assert.deepEqual(rows.slice(0, 3), ['build', 'test', 'deploy'])
  assert.match(lines.join('\n'), /focus: .*build, test and review/)
  assert.match(lines.find(l => /^  build/.test(l))!, /bottleneck/)
  assert.doesNotMatch(sdlc(makeRepo(), ['maturity']).stdout, /focus:/)
})

test('a malformed file reads as absent with a note', () => {
  const repo = makeRepo()
  write(repo, '.rig/maturity.json', '{nope')
  assert.deepEqual(readMaturity(repo), { maturity: null, malformed: true })
  assert.match(sdlc(repo, ['maturity']).stdout, /malformed/)
  assert.match(maturityText(null, [], undefined, true), /malformed/)
})

test('status --journey carries a maturity line only when the file exists', () => {
  const repo = makeRepo()
  assert.equal(sdlc(repo, ['init']).code, 0)
  assert.equal(JSON.parse(sdlc(repo, ['status', '--journey', '--json']).stdout).maturity, null)
  assert.doesNotMatch(sdlc(repo, ['status', '--journey']).stdout, /maturity:/)
  set(repo, 'plan', 'walk'); set(repo, 'build', 'crawl')
  assert.equal(JSON.parse(sdlc(repo, ['status', '--journey', '--json']).stdout).maturity, 'plan walk, build crawl')
  assert.match(sdlc(repo, ['status', '--journey']).stdout, /maturity: plan walk, build crawl/)
})

test('the targets and maturity skills exist and are human-only like autonomy', () => {
  for (const name of ['targets', 'maturity']) {
    const text = fs.readFileSync(path.join(import.meta.dirname, '..', 'skills', name, 'SKILL.md'), 'utf8')
    assert.match(text, new RegExp(`^name: ${name}$`, 'm')); assert.match(text, /^disable-model-invocation: true$/m)
    assert.match(text, new RegExp(`SDLC_HUMAN=1 node .*sdlc\\.ts" ${name} `))
  }
})
