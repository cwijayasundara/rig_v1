// pr (spec 2026-10-16 §8): refuses without an approved plan and a fresh verify.json; commits on sdlc/<slug>.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { makeRepo, sdlc, write, gitIn, approvedChange, verified, ARCH_OK, IMPL_OK, approveChart } from './testkit.ts'
const WIN = process.platform === 'win32'

let repo: string
beforeEach(() => { repo = makeRepo(); sdlc(repo, ['init']); write(repo, '.rig/sensors.json', JSON.stringify({ gates: { plan: true }, sensors: [] })) })
const pr = () => sdlc(repo, ['pr', 'demo', '--message', 'feat: demo'])

test('pr refuses a change whose plan is not approved', () => {
  sdlc(repo, ['new', 'demo'])
  assert.match(pr().stderr, /plan is not approved/)
})

test('pr refuses without a fresh passing verify.json, and after the tree changes', () => {
  approvedChange(repo, 'demo')
  write(repo, 'test/a.test.js', '// B1\n')
  assert.match(pr().stderr, /verify\.json is missing/)
  verified(repo, 'demo')
  write(repo, 'src/late.js', 'export const late = 1\n')
  assert.match(pr().stderr, /from another tree/)
})

test('with no remote, pr commits on sdlc/<slug>, writes pr.md as local-only and clears the active change', () => {
  approvedChange(repo, 'demo')
  write(repo, 'test/a.test.js', '// B1\n')
  verified(repo, 'demo')
  const r = pr()
  assert.equal(r.code, 0, r.stderr)
  assert.equal(gitIn(repo, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), 'sdlc/demo')
  assert.match(fs.readFileSync(path.join(repo, '.rig/changes/demo/pr.md'), 'utf8'), /state: local-only/)
  assert.equal(gitIn(repo, 'status', '--porcelain').trim(), '')
  assert.match(sdlc(repo, ['status']).stdout, /demo\s+feature\s+review/)
})

test('a second pr with nothing new to commit names the existing pr.md', () => {
  approvedChange(repo, 'demo')
  write(repo, 'test/a.test.js', '// B1\n')
  verified(repo, 'demo')
  pr()
  assert.match(pr().stdout, /already has a PR/)
})

// Final review fixes.
const shipReady = () => { approvedChange(repo, 'demo'); write(repo, 'test/a.test.js', '// B1\n'); verified(repo, 'demo') }

test('pr refuses when a frozen contract under .rig changed after verify', () => {
  write(repo, '.rig/sensors.json', JSON.stringify({ gates: { plan: true }, sensors: [], contracts: { files: ['.rig/contracts/**'] } }))
  write(repo, '.rig/contracts/api.yaml', 'openapi: 3.1.0\n')
  gitIn(repo, 'add', '.'); gitIn(repo, 'commit', '-qm', 'cfg')
  shipReady()
  write(repo, '.rig/contracts/api.yaml', 'openapi: 3.1.0\npaths: {}\n')
  const r = pr()
  assert.notEqual(r.code, 0)
  assert.match(r.stderr, /frozen/)
})

test('pr commits only this change\'s folder: another change in progress stays out', () => {
  sdlc(repo, ['new', 'other'])
  shipReady()
  assert.equal(pr().code, 0)
  assert.match(gitIn(repo, 'status', '--porcelain'), /\.rig\/changes\/other\//)
  assert.doesNotMatch(gitIn(repo, 'show', '--name-only', '--format=', 'HEAD'), /\.rig\/changes\/other\//)
})

test('pr carries a sprint chart approval that is not yet committed, so CI sees the person\'s approval', () => {
  write(repo, '.rig/product/sprints/sprint-0/approval.json', '{"by":"a person"}\n')
  shipReady()
  assert.equal(pr().code, 0)
  assert.match(gitIn(repo, 'show', '--name-only', '--format=', 'HEAD'), /\.rig\/product\/sprints\/sprint-0\/approval\.json/)
})

test('a follow-up pr after the review commits review.md, with no other change', () => {
  shipReady()
  pr()
  write(repo, '.rig/changes/demo/review.md', '# Review: demo\n\nverdict: approve\n')
  const r = sdlc(repo, ['pr', 'demo', '--message', 'docs(review): demo'])
  assert.equal(r.code, 0, r.stderr)
  assert.match(gitIn(repo, 'show', '--name-only', '--format=', 'HEAD'), /\.rig\/changes\/demo\/review\.md/)
  assert.equal(gitIn(repo, 'status', '--porcelain').trim(), '')
})

test('the review fixes run with the change active again, and the follow-up pr clears it; another active change stays', () => {
  shipReady()
  pr()
  sdlc(repo, ['activate', 'demo'])
  write(repo, '.rig/changes/demo/review.md', '# Review: demo\n')
  const active = (): unknown => JSON.parse(sdlc(repo, ['status', '--json']).stdout).active
  assert.equal(active(), 'demo')
  assert.equal(sdlc(repo, ['pr', 'demo', '--message', 'docs(review): demo']).code, 0)
  assert.equal(active(), null)
  sdlc(repo, ['new', 'other'])
  write(repo, '.rig/changes/demo/review.md', '# Review: demo\n\nedited\n')
  assert.equal(sdlc(repo, ['pr', 'demo', '--message', 'docs(review): demo']).code, 0)
  assert.equal(active(), 'other')
})

test('pr refuses to branch off another feature branch', () => {
  gitIn(repo, 'checkout', '-qb', 'sdlc/older')
  shipReady()
  const r = pr()
  assert.notEqual(r.code, 0)
  assert.match(r.stderr, /HEAD is sdlc\/older/)
})

test('a second pr after a fix and a fresh verify commits the follow-up on the same branch', () => {
  approvedChange(repo, 'demo', 'chore') // a chore: no red-proof once the branch has a base to diff against
  write(repo, 'test/a.test.js', '// B1\n')
  verified(repo, 'demo')
  pr()
  write(repo, 'src/fix.js', 'export const fix = 1\n')
  verified(repo, 'demo')
  const r = sdlc(repo, ['pr', 'demo', '--message', 'fix: review findings'])
  assert.equal(r.code, 0, r.stderr)
  assert.match(gitIn(repo, 'log', '-1', '--format=%s'), /fix: review findings/)
  assert.equal(gitIn(repo, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), 'sdlc/demo')
})

test('a failed push on the first pr leaves no pr.md or commit, so a rerun still opens the PR', () => {
  approvedChange(repo, 'demo')
  write(repo, 'test/a.test.js', '// B1\n')
  verified(repo, 'demo')
  gitIn(repo, 'remote', 'add', 'origin', path.join(repo, 'no-such-remote.git'))
  assert.match(pr().stderr, /git push failed/)
  assert.equal(fs.existsSync(path.join(repo, '.rig/changes/demo/pr.md')), false)
  assert.equal(gitIn(repo, 'log', '--format=%s', '-1'), 'init')
  const bare = fs.mkdtempSync(path.join(repo, '..', 'rig-bare-'))
  gitIn(bare, 'init', '-q', '--bare')
  gitIn(repo, 'remote', 'set-url', 'origin', bare)
  assert.match(pr().stderr, /pushed sdlc\/demo but gh pr create|gh pr create/)
})

test('pr refuses a file staged outside the change, before any side effect', () => {
  sdlc(repo, ['new', 'other'])
  shipReady()
  const stray = '.rig/changes/other/intent.md'
  gitIn(repo, 'add', '-f', stray)
  const head = gitIn(repo, 'rev-parse', 'HEAD')
  const r = pr()
  assert.notEqual(r.code, 0)
  assert.match(r.stderr, /not shipping: staged file\(s\) outside demo: \.rig\/changes\/other\/intent\.md; unstage them/)
  assert.equal(gitIn(repo, 'rev-parse', 'HEAD'), head)
  assert.equal(gitIn(repo, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), 'main')
  assert.equal(gitIn(repo, 'branch', '--list', 'sdlc/demo').trim(), '')
  assert.equal(gitIn(repo, 'diff', '--cached', '--name-only').trim(), stray)
})

test('the commit holds exactly the change\'s files, and a staged file the change ships is fine', () => {
  shipReady()
  gitIn(repo, 'add', 'test/a.test.js')
  assert.equal(pr().code, 0)
  const shipped = gitIn(repo, 'show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean)
  assert.ok(shipped.includes('test/a.test.js'))
  assert.ok(shipped.every(f => f === 'test/a.test.js' || f.startsWith('.rig/')), shipped.join(', '))
  assert.ok(!shipped.some(f => f.startsWith('.rig/changes/') && !f.startsWith('.rig/changes/demo/')))
})

test('a deleted tracked file of the change ships as a deletion', () => {
  write(repo, 'src/old.js', 'export const o = 1\n'); gitIn(repo, 'add', '.'); gitIn(repo, 'commit', '-qm', 'old')
  approvedChange(repo, 'demo'); write(repo, 'test/a.test.js', '// B1\n'); fs.rmSync(path.join(repo, 'src/old.js')); verified(repo, 'demo')
  const r = pr()
  assert.equal(r.code, 0, r.stderr)
  assert.match(gitIn(repo, 'show', '--name-status', '--format=', 'HEAD'), /^D\s+src\/old\.js$/m)
})

test('a failed push leaves the change active as it was and nothing staged', () => {
  shipReady()
  sdlc(repo, ['activate', 'demo'])
  const active = (): unknown => JSON.parse(sdlc(repo, ['status', '--json']).stdout).active
  assert.equal(active(), 'demo')
  gitIn(repo, 'remote', 'add', 'origin', path.join(repo, 'no-such-remote.git'))
  assert.match(pr().stderr, /git push failed/)
  assert.equal(active(), 'demo')
  assert.equal(gitIn(repo, 'diff', '--cached', '--name-only').trim(), '')
})

test('the Agents list names the model state resolved for a launch whose record has none, and "unknown model" otherwise', () => {
  shipReady()
  const row = (id: string): string => JSON.stringify({ kind: 'launch', id, agent: 'rig-evaluator', model: null, at: 't' }) + '\n'
  write(repo, '.rig/changes/demo/evidence/agents.jsonl', row('known') + row('lost'))
  write(repo, '.rig/state/model.json', JSON.stringify({ sessions: {}, launches: [{ session: 's', id: 'known', agent: 'rig-evaluator', requested: null, resolved: 'claude-opus-5-5', at: 't' }] }))
  assert.equal(pr().code, 0)
  const body = fs.readFileSync(path.join(repo, '.rig/changes/demo/pr-body.md'), 'utf8')
  assert.match(body, /- rig-evaluator on claude-opus-5-5: no report/)
  assert.match(body, /- rig-evaluator on unknown model: no report/)
})

test('the PR body is built from the change files, kept apart from the pr.md state file, and ships in the commit', () => {
  shipReady()
  write(repo, '.rig/changes/demo/pr-outline.md', '## Change outline\n\nsrc only\n')
  assert.equal(pr().code, 0)
  const body = fs.readFileSync(path.join(repo, '.rig/changes/demo/pr-body.md'), 'utf8')
  assert.match(body, /## Why the change/)
  assert.match(body, /- B1: the change works/)
  assert.match(body, /## Change outline\n\nsrc only/)
  assert.match(body, /## Risk\n\nTier [0-2]\n\n[\s\S]*- no review\.md: the change was not reviewed/, 'S pr computes the tier from the files it ships since the verified base')
  assert.doesNotMatch(body, /always-human path: \.rig\/(?!sensors\.json|guides\/)/, 'local-only .rig/ files are not in the PR, so they never set its tier')
  assert.doesNotMatch(body, /^state:/m)
  assert.match(gitIn(repo, 'show', '--name-only', '--format=', 'HEAD'), /\.rig\/changes\/demo\/pr-body\.md/)
})

// shop_app 2026-10-27: an uncommitted /rig:upgrade rode into a feature commit.
test('pr leaves a dirty vendored harness file out of the commit and names it', () => {
  write(repo, '.claude/skills/rig-x/SKILL.md', 'upgraded\n')
  shipReady()
  const r = pr()
  assert.equal(r.code, 0, r.stderr)
  assert.match(r.stdout, /left out 1 vendored harness file.*uncommitted \/rig:upgrade/)
  assert.doesNotMatch(gitIn(repo, 'show', '--name-only', '--format=', 'HEAD'), /\.claude\/skills/)
  assert.match(gitIn(repo, 'status', '--porcelain', '-uall'), /\.claude\/skills\/rig-x/)
})

// shop_app 2026-10-27: the AC -> test table was kept by hand and drifted.
test('pr refuses when an intent AC has no test naming it, and ships once one does', () => {
  write(repo, '.rig/product/sprints/sprint-1/intents/demo.md', '---\nslug: demo\nsprint: 1\n---\n# Demo\n\n## Behaviours\n- B1 (FR-1, AC-1.2): the change works\n\n## Open questions\nnone\n')
  shipReady()
  const r = pr()
  assert.notEqual(r.code, 0)
  // verify's traceability blocks the untested AC and writes a failing verify.json, so pr stops at the stale verify; pr's own AC check names it when verify is fresh.
  assert.match(r.stderr, /not shipping: .*(acceptance criteria[\s\S]*B1 AC-1\.2|verify\.json is missing, failing)/)
  assert.match(sdlc(repo, ['verify', 'demo']).stdout, /B1 AC-1\.2: no test names this acceptance criterion/)
  // Review 2026-10-27: a longer id never stands in for a shorter one.
  write(repo, 'test/ac.test.js', "test('test_ac_1_20_works', () => {}); test('AC-1.21', () => {})\n")
  assert.match(sdlc(repo, ['verify', 'demo']).stdout, /B1 AC-1\.2/, 'ac_1_20 and AC-1.21 are not tests of AC-1.2')
  write(repo, 'test/ac.test.js', "test('test_ac_1_2_works', () => {})\n")
  verified(repo, 'demo')
  const ok = pr()
  assert.equal(ok.code, 0, ok.stderr)
})

// shop_app cart-storage 2026-10-27: a security fix changed what load catches, and spec.md B7 and the PR body never said so.
// amendments.md sits beside the hashed spec.md and plan.md, so recording one keeps the approval valid.
test('pr refuses a review fix wave with no amendments.md, and ships once it records the amendment or says none', () => {
  shipReady()
  write(repo, '.rig/changes/demo/review.md', 'verdict: pass\n## Findings\n- [severity: high] [category: correctness] src/a.js:1: load raises on a deep file. Fails when: nesting is 100000 deep. → fix → fixed (confirmed)\n')
  verified(repo, 'demo')
  assert.match(pr().stderr, /amendments\.md/)
  write(repo, '.rig/changes/demo/amendments.md', '## Amendments\n- A1 (B1): load also rejects a file nested too deeply, as a StorageError. Found by the security review after approval.\n')
  const r = pr()
  assert.equal(r.code, 0, r.stderr)
  assert.match(fs.readFileSync(path.join(repo, '.rig/changes/demo/pr-body.md'), 'utf8'), /## Amendments after approval\n\n- A1 \(B1\): load also rejects/)
})

test('pr needs no amendments.md when the review fixed nothing', () => {
  shipReady()
  write(repo, '.rig/changes/demo/review.md', 'verdict: pass\n## Findings\n\n## Deferred\n- none\n')
  verified(repo, 'demo')
  assert.equal(pr().code, 0)
})

// shop_app cart-storage 2026-10-27: pr-body.md embeds pr-outline.md, so shipping both stored the text twice; the regenerated sprint plan stayed dirty after the merge.
test('pr ships pr-body.md but not the pr-outline.md it embeds, and leaves an unrelated dirty plan.md alone', () => {
  shipReady()
  write(repo, '.rig/changes/demo/pr-outline.md', '## Special things to note\n- one\n')
  write(repo, '.rig/product/sprints/sprint-1/plan.md', '# plan\n')
  verified(repo, 'demo')
  const r = pr()
  assert.equal(r.code, 0, r.stderr)
  const shipped = gitIn(repo, 'show', '--name-only', '--format=', 'HEAD').split('\n')
  assert.ok(shipped.includes('.rig/changes/demo/pr-body.md'))
  assert.ok(!shipped.includes('.rig/changes/demo/pr-outline.md'))
  assert.ok(!shipped.includes('.rig/product/sprints/sprint-1/plan.md'))
  assert.match(fs.readFileSync(path.join(repo, '.rig/changes/demo/pr-body.md'), 'utf8'), /Special things to note/)
})

// shop_app sprint 1 2026-10-28: pr-outline.md stayed untracked after the PR, and the sprint plan read stale until the merge regenerated it.
const SP = '.rig/product/sprints/sprint-1'
const HUMAN = { env: { SDLC_HUMAN: '1' } }
const sprintShip = (): void => {
  const intent = (depends: string): string => `---\nsprint: 1\nprd: [FR-1]\ndepends: ${depends}\nestimate_days: 1\nkind: internal\n---\n# i\n\n## Interfaces\nnone\n\n## Behaviours\n- B1 (FR-1): works\n\n## Open questions\nnone\n`
  write(repo, `${SP}/prd.md`, '---\nsprint: 1\nengineers: 1\n---\n# Sprint 1\n\n### FR-1: thing\n\n## Open questions\nnone\n')
  write(repo, `${SP}/intents/alpha.md`, intent('[]'))
  write(repo, `${SP}/intents/beta.md`, intent('[alpha]'))
  write(repo, '.rig/product/architecture.md', ARCH_OK(1))
  write(repo, `${SP}/implementation-plan.md`, IMPL_OK(['alpha', 'beta']))
  write(repo, `${SP}/chart-review.md`, 'verdict: pass\n## Findings\n## Deferred\n')
  write(repo, `${SP}/testplan/cases.md`, '| ID | Req | Intent | B | Level | Data | Expected |\n| TC-1 | FR-1 | alpha | B1 | unit | - | ok |\n| TC-2 | FR-1 | beta | B1 | unit | - | ok |\n')
  const ok = approveChart(repo, ['approve', 'chart-1', '--by', 'Pat'], HUMAN)
  assert.equal(ok.code, 0, ok.stderr)
  gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'chart')
  const created = sdlc(repo, ['new', 'alpha', '--source', `${SP}/intents/alpha.md`])
  assert.equal(created.code, 0, created.stderr)
  write(repo, '.rig/changes/alpha/spec.md', '# Spec\n\n## Behaviours\n- B1: the change works\n\n## Open questions\nnone\n')
  write(repo, '.rig/changes/alpha/plan.md', '# Plan\n\n## Files\n- src/\n\n## Open questions\nnone\n')
  const planned = sdlc(repo, ['approve', 'alpha'], HUMAN)
  assert.equal(planned.code, 0, planned.stderr)
  write(repo, 'test/a.test.js', '// B1\n')
  write(repo, '.rig/changes/alpha/pr-outline.md', '## Change outline\n\nsrc only\n')
  verified(repo, 'alpha')
}
const prA = () => sdlc(repo, ['pr', 'alpha', '--message', 'feat: alpha'])

test('pr leaves no uncommitted file and ships the sprint plan as it will read after the merge', () => {
  sprintShip()
  const r = prA()
  assert.equal(r.code, 0, r.stderr)
  assert.equal(gitIn(repo, 'status', '--porcelain'), '')
  const plan = gitIn(repo, 'show', `HEAD:${SP}/plan.md`)
  assert.match(plan, /alpha[^\n]*done/)
  assert.match(plan, /beta[^\n]*ready/)
  gitIn(repo, 'checkout', '-q', 'main')
  gitIn(repo, 'merge', '-q', 'sdlc/alpha')
  assert.equal(sdlc(repo, ['chart', 'plan', '1']).code, 0)
  assert.equal(gitIn(repo, 'status', '--porcelain'), '')
})

test('a local-only pr names the merge and the next ready intent, and starts nothing', () => {
  sprintShip()
  const r = prA()
  assert.match(r.stdout, /Next: merge sdlc\/alpha into main, then \/rig[:-]start beta\b/)
  assert.ok(!fs.existsSync(path.join(repo, '.rig/changes/beta')))
})

// D2: --draft (or a BLOCKED agent) opens a draft PR past a stale verify.json and AC-less tests; every other refusal stays.
function fakeGh(): { env: Record<string, string>; log: string } {
  const dir = fs.mkdtempSync(path.join(repo, '..', 'rig-gh-')), log = path.join(dir, 'calls.log'), bin = path.join(dir, 'gh')
  fs.writeFileSync(bin, `#!/bin/sh\necho "$@" >> '${log}'\n[ "$1 $2" = "pr view" ] && echo https://example.com/pr/1\nexit 0\n`, { mode: 0o755 })
  const bare = fs.mkdtempSync(path.join(repo, '..', 'rig-bare-')); gitIn(bare, 'init', '-q', '--bare'); gitIn(repo, 'remote', 'add', 'origin', bare)
  return { env: { RIG_GH: bin }, log }
}

test('pr --draft with a stale verify.json runs gh pr create --draft; without it the refusal stands', { skip: WIN && 'the test fakes gh or claude with a POSIX script, and Windows cannot run an extensionless executable; the product calls the real gh.exe and claude' }, () => {
  approvedChange(repo, 'demo')
  write(repo, 'test/a.test.js', '// B1\n')
  const { env, log } = fakeGh()
  assert.match(pr().stderr, /verify\.json is missing, failing or from another tree/)
  const r = sdlc(repo, ['pr', 'demo', '--draft', 'budget spent', '--message', 'feat: demo'], { env })
  assert.equal(r.code, 0, r.stderr)
  assert.match(r.stdout, /\(draft\)\s*$/)
  assert.match(fs.readFileSync(log, 'utf8'), /pr create --draft/)
  assert.match(fs.readFileSync(path.join(repo, '.rig/changes/demo/pr-body.md'), 'utf8'), /^> Draft: blocked\. budget spent/)
})

test('pr with a PR prints what a /steward watch needs: auto mode, its own checkout, trust and auto-merge; a draft prints none', { skip: WIN && 'the test fakes gh or claude with a POSIX script, and Windows cannot run an extensionless executable; the product calls the real gh.exe and claude' }, () => {
  approvedChange(repo, 'demo')
  write(repo, 'test/a.test.js', '// B1\n')
  verified(repo, 'demo')
  const { env } = fakeGh()
  const r = sdlc(repo, ['pr', 'demo', '--no-wiki', '--message', 'feat: demo'], { env })
  assert.equal(r.code, 0, r.stderr)
  const watch = r.stdout.split('\n').filter(l => l.startsWith('watch: ')).join('\n')
  assert.match(watch, /\/steward https:\/\/example\.com\/pr\/1/)
  assert.match(watch, /auto mode/)
  assert.match(watch, /another clone or worktree/)
  assert.match(watch, /everyone who can merge/)
  assert.match(watch, /auto-merge/)
  const d = sdlc(repo, ['pr', 'demo', '--draft', 'x', '--no-wiki', '--message', 'feat: demo'], { env })
  assert.doesNotMatch(d.stdout, /^watch: /m)
})

const blockedRow = (at: string): string => [{ kind: 'launch', id: 'a', agent: 'x', model: 'haiku', at }, { kind: 'done', id: 'a', status: 'BLOCKED', note: 'no API key', tokens: null, toolUses: null, ms: null }].map(r => JSON.stringify(r)).join('\n') + '\n'

test('a BLOCKED agent row makes pr fail until --draft; --draft still keeps the plan-approval refusal', { skip: WIN && 'the test fakes gh or claude with a POSIX script, and Windows cannot run an extensionless executable; the product calls the real gh.exe and claude' }, () => {
  sdlc(repo, ['new', 'demo'])
  assert.match(sdlc(repo, ['pr', 'demo', '--draft', '--message', 'feat: demo']).stderr, /plan is not approved/)
  repo = makeRepo(); sdlc(repo, ['init']); write(repo, '.rig/sensors.json', JSON.stringify({ gates: { plan: true }, sensors: [] }))
  approvedChange(repo, 'demo')
  write(repo, 'test/a.test.js', '// B1\n')
  write(repo, '.rig/changes/demo/evidence/agents.jsonl', blockedRow('n'))
  const { env, log } = fakeGh()
  const refused = sdlc(repo, ['pr', 'demo', '--message', 'feat: demo'], { env })
  assert.notEqual(refused.code, 0)
  assert.match(refused.stderr, /x reported BLOCKED: no API key\. Open a draft with S pr demo --draft "<why>" --message \.\.\., or fix it and verify/)
  const r = sdlc(repo, ['pr', 'demo', '--draft', 'no key', '--message', 'feat: demo'], { env })
  assert.equal(r.code, 0, r.stderr); assert.match(r.stdout, /\(draft\)\s*$/)
  assert.match(fs.readFileSync(log, 'utf8'), /pr create --draft/)
  assert.match(fs.readFileSync(path.join(repo, '.rig/changes/demo/pr-body.md'), 'utf8'), /^> Draft: blocked\. no API key/)
  assert.match(fs.readFileSync(path.join(repo, '.rig/changes/demo/pr.md'), 'utf8'), /^draft: no key$/m)
})

test('a BLOCKED row older than the latest passing verify is ignored', () => {
  shipReady()
  write(repo, '.rig/changes/demo/evidence/agents.jsonl', blockedRow('2020-01-01T00:00:00Z'))
  const r = pr()
  assert.equal(r.code, 0, r.stderr)
})

test('a draft scans what it commits for secrets and commits nothing on a hit; a follow-up without --draft drops the draft line', { skip: WIN && 'the test fakes gh or claude with a POSIX script, and Windows cannot run an extensionless executable; the product calls the real gh.exe and claude' }, () => {
  approvedChange(repo, 'demo')
  write(repo, 'test/a.test.js', '// B1\n')
  write(repo, 'src/leak.js', 'export const k = "AKIAIOSFODNN7EXAMPLE"\n')
  const { env } = fakeGh(), head = gitIn(repo, 'rev-parse', 'HEAD')
  const bad = sdlc(repo, ['pr', 'demo', '--draft', 'wip', '--message', 'feat: demo'], { env })
  assert.notEqual(bad.code, 0)
  assert.match(bad.stderr, /not shipping a draft: secrets in src\/leak\.js/)
  assert.equal(gitIn(repo, 'rev-parse', 'HEAD'), head)
  assert.equal(fs.existsSync(path.join(repo, '.rig/changes/demo/pr.md')), false)
  fs.rmSync(path.join(repo, 'src/leak.js'))
  assert.equal(sdlc(repo, ['pr', 'demo', '--draft', 'wip', '--message', 'feat: demo'], { env }).code, 0)
  assert.match(fs.readFileSync(path.join(repo, '.rig/changes/demo/pr.md'), 'utf8'), /^draft: wip$/m)
  verified(repo, 'demo')
  const done = sdlc(repo, ['pr', 'demo', '--message', 'feat: demo'], { env })
  assert.equal(done.code, 0, done.stderr)
  assert.doesNotMatch(fs.readFileSync(path.join(repo, '.rig/changes/demo/pr.md'), 'utf8'), /^draft:/m)
})

test('a requested harness-tamper waiver row does not clear the frozen-contract refusal', () => {
  write(repo, '.rig/sensors.json', JSON.stringify({ gates: { plan: true }, sensors: [], contracts: { files: ['.rig/contracts/**'] } }))
  write(repo, '.rig/contracts/api.yaml', 'openapi: 3.1.0\n')
  gitIn(repo, 'add', '.'); gitIn(repo, 'commit', '-qm', 'cfg')
  shipReady()
  write(repo, '.rig/contracts/api.yaml', 'openapi: 3.1.0\npaths: {}\n')
  const row = { slug: 'demo', sensor: 'harness-tamper', file: '*', reason: 'x', at: new Date().toISOString(), expires: new Date(Date.now() + 86_400_000).toISOString() }
  write(repo, '.rig/waivers.jsonl', JSON.stringify({ ...row, by: 'agent (request)', requested: true }) + '\n')
  assert.match(pr().stderr, /frozen/)
  write(repo, '.rig/waivers.jsonl', JSON.stringify({ ...row, by: 'a person' }) + '\n')
  assert.doesNotMatch(pr().stderr, /frozen/)
})

// rig_v1_test 2026-11-23: four changes shipped by `S pr` alone and the repo had no wiki, because only a step of the pr skill synced it.
// A stand-in for `claude -p`: answers the wiki planner, writer and reviewer from the prompt on stdin.
function fakeClaude(): string {
  const bin = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rig-claude-')), 'claude')
  fs.writeFileSync(bin, `#!/usr/bin/env node
const p = require('node:fs').readFileSync(0, 'utf8')
const result = p.startsWith('Propose a wiki plan') ? JSON.stringify({ pages: [{ title: 'Core', purpose: 'The core.', paths: ['src/'] }] })
  : p.startsWith('For each numbered claim') ? JSON.stringify([...p.matchAll(/^(\\d+): /gm)].map(m => ({ line: Number(m[1]), verdict: 'supported' })))
  : '# Core\\n\\n> The core.\\n\\n- Returns one. [src/a.js#f]\\n'
console.log(JSON.stringify({ result, total_cost_usd: 0.01 }))
`, { mode: 0o755 })
  return bin
}
function readyWithSource(): void {
  approvedChange(repo, 'demo')
  write(repo, 'src/a.js', 'export function f() {\n  return 1\n}\n')
  write(repo, 'test/a.test.js', '// B1\n')
  verified(repo, 'demo')
}
const prWith = (env: Record<string, string>, extra: string[] = []) => sdlc(repo, ['pr', 'demo', '--message', 'feat: demo', ...extra], { env: { RIG_WIKI: '', ...env } })

test('pr builds the code wiki itself and the commit carries it', { skip: WIN && 'the test fakes gh or claude with a POSIX script, and Windows cannot run an extensionless executable; the product calls the real gh.exe and claude' }, () => {
  readyWithSource()
  const r = prWith({ RIG_CLAUDE: fakeClaude() })
  assert.equal(r.code, 0, r.stderr)
  assert.match(r.stdout, /Core: written/)
  const shipped = gitIn(repo, 'show', '--name-only', '--format=', 'HEAD')
  assert.match(shipped, /^\.rig\/wiki\.json$/m)
  assert.match(shipped, /^\.rig\/wiki\/core\.md$/m)
  assert.match(shipped, /^\.rig\/wiki\/index\.md$/m)
  assert.equal(gitIn(repo, 'status', '--porcelain').trim(), '')
})

test('pr still ships when the wiki cannot be built, and says so', () => {
  readyWithSource()
  const r = prWith({ RIG_CLAUDE: path.join(repo, 'no-such-claude') })
  assert.equal(r.code, 0, r.stderr)
  assert.match(r.stdout, /warning: the wiki was not synced/)
  assert.match(r.stdout, /committed on sdlc\/demo/)
})

test('pr --no-wiki ships without touching the wiki', () => {
  readyWithSource()
  const r = prWith({ RIG_CLAUDE: fakeClaude() }, ['--no-wiki'])
  assert.equal(r.code, 0, r.stderr)
  assert.ok(!fs.existsSync(path.join(repo, '.rig/wiki.json')))
})

test('pr --fixes adds a Fixes-change trailer naming a shipped change, and refuses itself, a missing change or no value', () => {
  approvedChange(repo, 'demo')
  write(repo, 'test/a.test.js', '// B1\n')
  verified(repo, 'demo')
  write(repo, '.rig/changes/cart/pr.md', 'pr\n')
  assert.match(sdlc(repo, ['pr', 'demo', '--message', 'fix: demo', '--fixes', 'demo']).stderr, /does not fix itself/)
  assert.match(sdlc(repo, ['pr', 'demo', '--message', 'fix: demo', '--fixes', 'nosuch']).stderr, /no change named nosuch/)
  const r = sdlc(repo, ['pr', 'demo', '--message', 'fix: demo', '--fixes', 'cart'])
  assert.equal(r.code, 0, r.stderr)
  assert.equal(gitIn(repo, 'log', '-1', '--format=%s').trim(), 'fix: demo')
  assert.match(gitIn(repo, 'log', '-1', '--format=%B'), /\n\nFixes-change: cart\s*$/)
})
