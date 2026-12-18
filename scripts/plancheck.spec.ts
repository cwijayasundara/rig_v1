// plan-check (W2 G1): the deterministic stand-in for the plan approval when gates.plan is false.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { makeRepo, sdlc, write, gitIn, registry } from './testkit.ts'
const WIN = process.platform === 'win32'

let repo: string
const INTENT = '.rig/product/sprints/sprint-1/intents/demo.md'
const SPEC = '# Spec\n\n## Behaviours\n- B1: the change works (FR-1)\n\n## Open questions\nnone\n'
const PLAN = '# Plan\n\n## Files\n- src/a.js\n\n## Open questions\nnone\n'
const setup = (o: { plan?: boolean; requireChart?: boolean; intent?: string | null; spec?: string; plan_?: string } = {}) => {
  write(repo, '.rig/sensors.json', registry({ contracts: { files: ['.rig/contracts/**'] }, extra: { gates: { plan: o.plan ?? false, requireChart: o.requireChart ?? false } } }))
  write(repo, '.rig/contracts/api.yaml', 'openapi: 3.1.0\n')
  if (o.intent !== null) write(repo, INTENT, o.intent ?? '---\nscope: [src]\nprd: [FR-1]\n---\n# Demo\n\n## Behaviours\n- B1 (FR-1): the change works\n')
  gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'cfg')
  sdlc(repo, ['new', 'demo'])
  write(repo, '.rig/changes/demo/spec.md', o.spec ?? SPEC)
  write(repo, '.rig/changes/demo/plan.md', o.plan_ ?? PLAN)
}
const planCheck = (...a: string[]) => sdlc(repo, ['plan-check', 'demo', ...a])
const branched = () => { const r = planCheck('--commit'); assert.equal(r.code, 0, r.stdout + r.stderr); return r }
beforeEach(() => { repo = makeRepo(); sdlc(repo, ['init']); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'rig') })

test('contract file edited on the branch blocks', () => {
  setup(); branched()
  write(repo, '.rig/contracts/api.yaml', 'openapi: 3.1.0\npaths: {}\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'edit')
  const r = planCheck()
  assert.equal(r.code, 1)
  assert.match(r.stdout, /contract \.rig\/contracts\/api\.yaml changed on a change branch: a contract change goes back to the chart/)
})

test('contract file deleted blocks', () => {
  setup(); branched()
  gitIn(repo, 'rm', '-q', '.rig/contracts/api.yaml'); gitIn(repo, 'commit', '-qm', 'rm')
  assert.match(planCheck().stdout, /contract \.rig\/contracts\/api\.yaml changed/)
})

test('contract file renamed blocks, naming both paths', () => {
  setup({}); branched()
  gitIn(repo, 'mv', '.rig/contracts/api.yaml', 'docs-api.yaml'); gitIn(repo, 'commit', '-qm', 'mv')
  assert.match(planCheck().stdout, /contract \.rig\/contracts\/api\.yaml changed/)
})

test('a contract edit in the working tree blocks locally', () => {
  setup(); branched()
  write(repo, '.rig/contracts/api.yaml', 'changed\n')
  assert.match(planCheck().stdout, /contract \.rig\/contracts\/api\.yaml changed/)
})

test('plan file outside scope blocks with "scope change"', () => {
  setup({ plan_: '# Plan\n\n## Files\n- lib/other.js\n\n## Open questions\nnone\n' })
  const r = planCheck()
  assert.equal(r.code, 1)
  assert.match(r.stdout, /scope change: lib\/other\.js is outside intent demo; it goes back to the chart/)
})

// The scope sensor already treats these as not product code; plan-check must agree, or pr refuses a plan that lists its lockfile (python journey, 2026-11-29).
test('a root manifest or lockfile in the plan is no scope change; a nested one still is', () => {
  setup({ plan_: '# Plan\n\n## Files\n- src/a.js\n- uv.lock\n- package.json\n\n## Open questions\nnone\n' })
  assert.doesNotMatch(planCheck().stdout, /scope change/)
  write(repo, '.rig/changes/demo/plan.md', '# Plan\n\n## Files\n- lib/data.json\n\n## Open questions\nnone\n')
  assert.match(planCheck().stdout, /scope change: lib\/data\.json/)
})

test('spec cites FR-9 that the intent does not: blocks', () => {
  setup({ spec: SPEC.replace('(FR-1)', '(FR-1, FR-9)') })
  const r = planCheck()
  assert.equal(r.code, 1)
  assert.match(r.stdout, /scope change: FR-9 is outside intent demo/)
  assert.doesNotMatch(r.stdout, /scope change: FR-1 /)
})

test('uncharted change: one warn, contracts still checked', () => {
  setup({ intent: null }); branched()
  const ok = planCheck()
  assert.equal(ok.code, 0, ok.stdout)
  assert.equal(ok.stdout.match(/not charted: scope and ledger checks skipped/g)?.length, 1)
  write(repo, '.rig/contracts/api.yaml', 'changed\n')
  const bad = planCheck()
  assert.equal(bad.code, 1)
  assert.match(bad.stdout, /not charted/)
  assert.match(bad.stdout, /contract \.rig\/contracts\/api\.yaml changed/)
})

test('source commit before the plan commit blocks, naming the sha', () => {
  setup(); gitIn(repo, 'checkout', '-q', '-b', 'sdlc/demo')
  write(repo, 'src/a.js', 'export const a = 1\n'); gitIn(repo, 'add', 'src'); gitIn(repo, 'commit', '-qm', 'code')
  const sha = gitIn(repo, 'rev-parse', '--short=7', 'HEAD')
  const r = planCheck()
  assert.equal(r.code, 1)
  assert.ok(r.stdout.includes(`source committed before the plan (commit ${sha}): run S plan-check demo --commit before building`), r.stdout)
})

test('--commit then a source commit passes', () => {
  setup()
  const r = branched()
  assert.match(r.stdout, /^[0-9a-f]{7}$/m)
  assert.equal(gitIn(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), 'sdlc/demo')
  assert.equal(gitIn(repo, 'log', '-1', '--format=%s'), 'plan(demo): spec and plan')
  write(repo, 'src/a.js', 'export const a = 1\n'); gitIn(repo, 'add', 'src'); gitIn(repo, 'commit', '-qm', 'code')
  const after = planCheck()
  assert.equal(after.code, 0, after.stdout)
})

const changesAfter = () => spawnSync('node', ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', `const m = await import(${JSON.stringify(pathToFileURL(path.resolve(import.meta.dirname, 'plancheck.ts')).href)}); console.log(JSON.stringify(m.planChangesAfterBuild('demo', 'main')))`], { cwd: repo, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: repo } })
test('a later plan.md edit is listed by planChangesAfterBuild', () => {
  setup(); branched()
  assert.deepEqual(JSON.parse(changesAfter().stdout), [])
  write(repo, 'src/a.js', 'export const a = 1\n'); gitIn(repo, 'add', 'src'); gitIn(repo, 'commit', '-qm', 'code')
  write(repo, '.rig/changes/demo/plan.md', PLAN.replace('- src/a.js', '- src/a.js\n- src/b.js'))
  branched()
  const sha = gitIn(repo, 'rev-parse', '--short=7', 'HEAD')
  assert.deepEqual(JSON.parse(changesAfter().stdout), [`- ${sha} plan(demo): spec and plan`])
})

test('open question in spec blocks via approvalRefusal', () => {
  setup({ spec: SPEC.replace('none', 'which database?') })
  const r = planCheck()
  assert.equal(r.code, 1)
  assert.match(r.stdout, /resolve the open question/)
})

const ciCheck = () => sdlc(repo, ['check', '--at', 'ci', '--base', 'main', '--slug', 'demo'])
const badBranch = () => {
  setup(); gitIn(repo, 'checkout', '-q', '-b', 'sdlc/demo')
  write(repo, 'src/a.js', 'export const a = 1\n'); gitIn(repo, 'add', 'src'); gitIn(repo, 'commit', '-qm', 'code')
  write(repo, '.rig/changes/demo/spec.md', SPEC); gitIn(repo, 'add', '-f', '.rig/changes/demo'); gitIn(repo, 'commit', '-qm', 'plan')
}

test('no merge-base at CI blocks', async () => {
  setup(); branched()
  const { planCheck: pc } = await import('./plancheck.ts')
  const found = pc('demo', { base: null, ci: true })
  assert.ok(found.some(f => f.severity === 'block' && /no merge-base: fetch with fetch-depth: 0/.test(f.message)))
  assert.ok(pc('demo', { base: null, ci: false }).every(f => f.severity !== 'block' || !/merge-base/.test(f.message)))
})

test('S pr refuses on a plan-check block when gates.plan is false', () => {
  setup(); gitIn(repo, 'checkout', '-q', '-b', 'sdlc/demo')
  write(repo, 'src/a.js', 'export const a = 1\n'); gitIn(repo, 'add', 'src'); gitIn(repo, 'commit', '-qm', 'code')
  const r = sdlc(repo, ['pr', 'demo', '--message', 'feat: demo'])
  assert.notEqual(r.code, 0)
  assert.match(r.stderr, /plan-check blocks demo/)
  assert.match(r.stderr, /source committed before the plan/)
})

test('check --at ci with gates.plan false reports plan-check', () => {
  badBranch()
  const r = ciCheck()
  assert.equal(r.code, 1)
  assert.match(r.stdout, /\[plan-check\]/)
  assert.match(r.stdout, /source committed before the plan/)
})

test('gates.plan true: planCheck is not run by pr or ci', () => {
  setup({ plan: true }); gitIn(repo, 'checkout', '-q', '-b', 'sdlc/demo')
  write(repo, 'src/a.js', 'export const a = 1\n'); gitIn(repo, 'add', 'src'); gitIn(repo, 'commit', '-qm', 'code')
  const r = sdlc(repo, ['pr', 'demo', '--message', 'feat: demo'])
  assert.match(r.stderr, /plan is not approved/)
  assert.doesNotMatch(r.stderr, /plan-check/)
  assert.doesNotMatch(ciCheck().stdout, /plan-check/)
})

// ---- review fixes (order check, inputs from the base, untracked PRs) ----
import fs from 'node:fs'
import os from 'node:os'
const ciWith = (env: Record<string, string> = {}, ...extra: string[]) => sdlc(repo, ['check', '--at', 'ci', '--base', 'main', ...extra], { env })
const prEnv = (timeline: string | null): Record<string, string> => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-gh-')), ev = path.join(bin, 'event.json')
  fs.writeFileSync(path.join(bin, 'gh'), timeline === null ? '#!/bin/sh\nexit 1\n' : `#!/bin/sh\necho '${timeline}'\n`, { mode: 0o755 })
  fs.writeFileSync(ev, JSON.stringify({ repository: { full_name: 'o/r' }, pull_request: { number: 5, user: { login: 'dev' }, head: { sha: 'abc' } } }))
  return { RIG_GH: path.join(bin, 'gh'), GITHUB_EVENT_PATH: ev, GITHUB_EVENT_NAME: 'pull_request' }
}
const goodBranch = () => { setup(); branched(); write(repo, 'src/a.js', 'export const a = 1\n'); gitIn(repo, 'add', 'src'); gitIn(repo, 'commit', '-qm', 'code') }

test('source added by a merge commit before the plan commit blocks', () => {
  setup(); gitIn(repo, 'checkout', '-q', '-b', 'side'); write(repo, '.rig/notes.md', 'x\n'); gitIn(repo, 'add', '.rig/notes.md'); gitIn(repo, 'commit', '-qm', 'side')
  gitIn(repo, 'checkout', '-q', '-b', 'sdlc/demo', 'main')
  gitIn(repo, 'merge', '--no-ff', '--no-commit', 'side'); write(repo, 'src/evil.js', 'export {}\n'); gitIn(repo, 'add', 'src'); gitIn(repo, 'commit', '-qm', 'merge')
  write(repo, '.rig/changes/demo/spec.md', SPEC); gitIn(repo, 'add', '-f', '.rig/changes/demo'); gitIn(repo, 'commit', '-qm', 'plan')
  assert.match(planCheck().stdout, /source committed before the plan/)
})

test('plan and source in one commit blocks', () => {
  setup(); gitIn(repo, 'checkout', '-q', '-b', 'sdlc/demo')
  write(repo, 'src/a.js', 'export const a = 1\n'); gitIn(repo, 'add', '-f', 'src', '.rig/changes/demo'); gitIn(repo, 'commit', '-qm', 'both')
  assert.match(planCheck().stdout, /source committed before the plan/)
})

test('the merge queue run skips the order check', () => {
  badBranch()
  assert.match(ciWith({}, '--slug', 'demo').stdout, /source committed before the plan/)
  assert.doesNotMatch(ciWith({ GITHUB_EVENT_NAME: 'merge_group' }, '--slug', 'demo').stdout, /source committed before the plan/)
})

test('CI blocks a force-pushed PR branch, and an unreadable timeline', { skip: WIN && 'the test fakes gh or claude with a POSIX script, and Windows cannot run an extensionless executable; the product calls the real gh.exe and claude' }, () => {
  goodBranch()
  assert.match(ciWith(prEnv('[[{"event":"head_ref_force_pushed"}]]'), '--slug', 'demo').stdout, /the branch was force-pushed: plan-before-code cannot be vouched for; push the plan commit and later commits without rewriting/)
  assert.match(ciWith(prEnv(null), '--slug', 'demo').stdout, /\[plan-check\]\n[^\n]*timeline/)
  assert.doesNotMatch(ciWith(prEnv('[[{"event":"commented"}]]'), '--slug', 'demo').stdout, /force-pushed|timeline/)
})

test('the plan skill forbids rewriting history after the plan commit', () => {
  assert.match(fs.readFileSync(path.resolve(import.meta.dirname, '../skills/plan/SKILL.md'), 'utf8'), /never rewrite the branch history \(rebase, amend, force-push\) after the plan commit/)
})

test('a contract renamed into a contract glob blocks, naming the new path', () => {
  setup(); branched()
  gitIn(repo, 'mv', 'README.md', '.rig/contracts/readme.md'); gitIn(repo, 'commit', '-qm', 'mv-in')
  assert.match(planCheck().stdout, /contract \.rig\/contracts\/readme\.md changed/)
})

test('a head sensors.json dropping the contract glob still blocks at CI', () => {
  setup(); branched()
  write(repo, '.rig/contracts/api.yaml', 'changed\n'); write(repo, '.rig/sensors.json', registry({ extra: { gates: { plan: false } } }))
  gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'drop glob')
  assert.match(ciWith({}, '--slug', 'demo').stdout, /contract \.rig\/contracts\/api\.yaml changed/)
})

test('an untracked new contract file blocks locally', () => {
  setup(); branched(); write(repo, '.rig/contracts/new.yaml', 'x: 1\n')
  assert.match(planCheck().stdout, /contract \.rig\/contracts\/new\.yaml changed/)
})

test('CI: a head intent the base does not have blocks, and so does a head intent that widens the base one', () => {
  setup({ intent: null }); branched()
  write(repo, INTENT, '---\nscope: [src, lib]\n---\n# Demo\n\nFR-1 FR-9\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'intent')
  assert.match(ciWith({}, '--slug', 'demo').stdout, /intent demo is not on the trunk: chart it first/)
})

test('CI: a change intent naming a sprint with no base intent blocks', () => {
  setup({ intent: null }); write(repo, '.rig/changes/demo/intent.md', '---\nslug: demo\nsprint: 1\n---\n# demo\n'); branched()
  assert.match(ciWith({}, '--slug', 'demo').stdout, /intent demo is not on the trunk: chart it first/)
})

test('CI: a PR widening the scope and ledger of the charted intent still blocks', () => {
  setup({ plan_: '# Plan\n\n## Files\n- lib/other.js\n\n## Open questions\nnone\n', spec: SPEC.replace('(FR-1)', '(FR-1, FR-9)') }); gitIn(repo, 'checkout', '-q', '-b', 'sdlc/demo')
  write(repo, INTENT, '---\nscope: [src, lib]\n---\n# Demo\n\nFR-1 FR-9\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'add', '-f', '.rig/changes/demo'); gitIn(repo, 'commit', '-qm', 'plan')
  const o = ciWith({}, '--slug', 'demo').stdout
  assert.match(o, /scope change: lib\/other\.js is outside intent demo/); assert.match(o, /scope change: FR-9 is outside intent demo/)
})

test('CI: source changed with no change record blocks under gates.requireChart; without it the PR is left to its reviewer', () => {
  write(repo, '.rig/sensors.json', registry({ extra: { gates: { plan: false, requireChart: true } } })); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'cfg')
  gitIn(repo, 'checkout', '-q', '-b', 'feature'); write(repo, 'src/x.js', 'export {}\n'); gitIn(repo, 'add', 'src'); gitIn(repo, 'commit', '-qm', 'code')
  assert.match(ciWith().stdout, /\[plan-check\]\n[^\n]*source changed with no change record: a change needs \.rig\/changes\/<slug>\/ and a plan commit \(S plan-check <slug> --commit\)/)
  gitIn(repo, 'checkout', '-q', 'main'); gitIn(repo, 'checkout', '-q', '-b', 'docs'); write(repo, '.rig/notes.md', 'x\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'rig only')
  assert.doesNotMatch(ciWith().stdout, /source changed with no change record/)
  gitIn(repo, 'checkout', '-q', 'main'); write(repo, '.rig/sensors.json', registry({ extra: { gates: { plan: false } } })); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'no requireChart')
  gitIn(repo, 'checkout', '-q', '-b', 'explored'); write(repo, 'src/y.js', 'export {}\n'); gitIn(repo, 'add', 'src'); gitIn(repo, 'commit', '-qm', 'code')
  assert.doesNotMatch(ciWith().stdout, /source changed with no change record/, 'the default (plan gate off, no requireChart) leaves explored work to the PR reviewer')
})

const seal = () => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const { writeChartApproval } = await import(${JSON.stringify(pathToFileURL(path.resolve(import.meta.dirname, 'chart.ts')).href)}); writeChartApproval(1, 'Reviewer')`], { cwd: repo, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: repo } })
  assert.equal(r.status, 0, r.stderr)
  gitIn(repo, 'add', '.rig/product')
  gitIn(repo, 'commit', '-qm', 'seal chart')
}
const pilotCi = () => ciWith({}, '--config-from', 'main', '--slug', 'demo')
const commitPlanManually = () => {
  gitIn(repo, 'add', '-f', '.rig/changes/demo')
  gitIn(repo, 'commit', '-qm', 'plan')
}

test('pilot: local planning and base-controlled CI block uncharted work', () => {
  setup({ requireChart: true, intent: null })
  assert.match(planCheck('--commit').stdout, /intent demo is not on the trunk/)
  gitIn(repo, 'checkout', '-qb', 'sdlc/demo')
  commitPlanManually()
  write(repo, '.rig/sensors.json', registry({ extra: { gates: { plan: true } } }))
  write(repo, 'src/a.js', 'export const a = 1\n')
  gitIn(repo, 'add', '-A')
  gitIn(repo, 'commit', '-qm', 'uncharted code')
  assert.match(pilotCi().stdout, /intent demo is not on the trunk/)
  assert.match(sdlc(repo, ['pr', 'demo', '--message', 'feat: uncharted']).stderr, /plan is not approved|plan-check blocks demo/)
})

test('pilot: a landed intent needs a seal and CI rejects changed chart files on the base', () => {
  setup({ requireChart: true })
  assert.match(planCheck('--commit').stdout, /chart-1 approval on main is missing/)
  seal()
  branched()
  gitIn(repo, 'checkout', '-q', 'main')
  write(repo, '.rig/product/sprints/sprint-1/testplan/cases.md', 'A new case after approval\n')
  gitIn(repo, 'add', '.rig/product')
  gitIn(repo, 'commit', '-qm', 'unsealed chart change')
  gitIn(repo, 'checkout', '-q', 'sdlc/demo')
  assert.match(pilotCi().stdout, /chart-1 approval on main is stale \(changed: .*cases.md\)/)
})

test('pilot: sealed plan passes and an actual path omitted from it blocks', () => {
  setup({ requireChart: true })
  seal()
  branched()
  write(repo, 'src/a.js', 'export const a = 1\n')
  gitIn(repo, 'add', 'src')
  gitIn(repo, 'commit', '-qm', 'code')
  assert.doesNotMatch(pilotCi().stdout, /\[plan-check\]/)
  write(repo, 'lib/unplanned.js', 'export const b = 2\n')
  gitIn(repo, 'add', 'lib')
  gitIn(repo, 'commit', '-qm', 'unplanned code')
  assert.match(pilotCi().stdout, /\[plan-check\][\s\S]*lib\/unplanned.js is outside the scope/)
})

test('pilot: implementation cannot change acceptance by resealing its own chart', () => {
  setup({ requireChart: true })
  seal()
  branched()
  write(repo, '.rig/product/sprints/sprint-1/testplan/cases.md', 'Different acceptance on the implementation branch\n')
  seal()
  assert.match(pilotCi().stdout, /the implementation changes chart-1 or its approval/)
})

test('pilot: merging a newly approved base does not change the revision the original plan started from', () => {
  setup({ requireChart: true })
  seal()
  branched()
  gitIn(repo, 'checkout', '-q', 'main')
  write(repo, INTENT, '---\nscope: [src]\nprd: [FR-1]\n---\n# Demo\n\n## Behaviours\n- B1 (FR-1): changed outcome\n')
  seal()
  gitIn(repo, 'checkout', '-q', 'sdlc/demo')
  gitIn(repo, 'merge', '--no-edit', 'main')
  assert.match(pilotCi().stdout, /the plan did not start from the current approval of chart-1/)
})

test('pilot: an in-scope plan amendment commits and reaches CI with no block, and is listed for the PR', () => {
  setup({ requireChart: true })
  seal()
  branched()
  write(repo, 'src/a.js', 'export const a = 1\n')
  gitIn(repo, 'add', 'src')
  gitIn(repo, 'commit', '-qm', 'code')
  write(repo, '.rig/changes/demo/plan.md', PLAN.replace('- src/a.js', '- src/a.js\n- src/b.js'))
  const amend = planCheck('--commit')
  assert.equal(amend.code, 0, amend.stdout + amend.stderr)
  const sha = gitIn(repo, 'rev-parse', '--short=7', 'HEAD')
  write(repo, 'src/b.js', 'export const b = 2\n')
  gitIn(repo, 'add', 'src')
  gitIn(repo, 'commit', '-qm', 'more code')
  assert.doesNotMatch(pilotCi().stdout, /\[plan-check\]/)
  assert.deepEqual(JSON.parse(changesAfter().stdout), [`- ${sha} plan(demo): spec and plan`])
})

test('pilot: an amendment outside the approved scope blocks the commit and leaves the branch where it was', () => {
  setup({ requireChart: true })
  seal()
  branched()
  write(repo, 'src/a.js', 'export const a = 1\n')
  gitIn(repo, 'add', 'src')
  gitIn(repo, 'commit', '-qm', 'code')
  const head = gitIn(repo, 'rev-parse', 'HEAD')
  write(repo, '.rig/changes/demo/plan.md', PLAN.replace('- src/a.js', '- src/a.js\n- lib/x.js'))
  const r = planCheck('--commit')
  assert.equal(r.code, 1)
  assert.match(r.stdout, /scope change: lib\/x\.js is outside intent demo; it goes back to the chart/)
  assert.equal(gitIn(repo, 'rev-parse', 'HEAD'), head)
})
