// Holdout cases (three-gates C3): acceptance tests the builder never sees decide whether a change passes.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { makeRepo, sdlc, hook, write, gitIn, approvedChange } from './testkit.ts'
import { shArg } from './model.ts'

let repo: string
const H = '.rig/product/sprints/sprint-1/holdout'
const SECRET = 's3cr3t-expected-value-42'
const PASS = "import test from 'node:test'\ntest('ok', () => {})\n"
const FAIL = `import test from 'node:test'\nimport assert from 'node:assert/strict'\ntest('wrong', () => assert.equal('${SECRET}', 'nope'))\n`
const intent = (slug: string): string => `---\nslug: ${slug}\ntype: feature\nsprint: 1\n---\n# ${slug}\n\n## Intent\n\n## Open questions\nnone\n`
beforeEach(() => {
  repo = makeRepo(); sdlc(repo, ['init'])
  write(repo, '.rig/sensors.json', JSON.stringify({ sensors: [], holdout: 'node --test {file}' }))
  sdlc(repo, ['new', 'demo']); write(repo, '.rig/changes/demo/intent.md', intent('demo'))
})

// CI on Windows (2026-12-18): cmd.exe passed 'C:\\...\\TC-1.js' with its single quotes to node, so every case failed.
test('a holdout file path is quoted for the shell that runs it: single quotes on POSIX, double quotes for cmd.exe', () => {
  assert.equal(shArg('/tmp/a b/TC-1.js', false), "'/tmp/a b/TC-1.js'")
  assert.equal(shArg('C:\\Temp\\a b\\TC-1.js', true), '"C:\\Temp\\a b\\TC-1.js"')
})

test('runs each holdout file separately and prints only the counts and the failing case ids', () => {
  write(repo, `${H}/TC-1.holdout.test.js`, PASS)
  write(repo, `${H}/TC-2.holdout.test.js`, FAIL)
  const r = sdlc(repo, ['holdout', 'demo'])
  assert.equal(r.code, 1)
  assert.equal(r.stdout.trim(), 'holdout: 1/2 passed\nfailing: TC-2')
  assert.equal(r.stderr, '')
  assert.ok(!(r.stdout + r.stderr).includes(SECRET), 'the runner output and the expected value never print')
})

test('all passing prints the count and exits 0; the python naming gives the same case id', () => {
  write(repo, `${H}/TC-1.holdout.test.js`, PASS)
  write(repo, '.rig/sensors.json', JSON.stringify({ sensors: [], holdout: 'node {file}' }))
  write(repo, `${H}/test_tc_7_holdout.js`, 'process.exit(3)\n')
  const r = sdlc(repo, ['holdout', 'demo'])
  assert.equal(r.stdout.trim(), 'holdout: 1/2 passed\nfailing: TC-7')
  fs.rmSync(path.join(repo, `${H}/test_tc_7_holdout.js`))
  write(repo, `${H}/TC-1.holdout.test.js`, 'process.exit(0)\n')
  const ok = sdlc(repo, ['holdout', 'demo'])
  assert.equal(ok.code, 0)
  assert.equal(ok.stdout.trim(), 'holdout: 1/1 passed')
})

test('a sprint with no holdout directory passes', () => {
  const r = sdlc(repo, ['holdout', 'demo'])
  assert.equal(r.code, 0)
  assert.equal(r.stdout.trim(), 'holdout: none for sprint 1')
})

test('files without a holdout command in sensors.json fail closed', () => {
  write(repo, '.rig/sensors.json', JSON.stringify({ sensors: [] }))
  write(repo, `${H}/TC-1.holdout.test.js`, PASS)
  assert.equal(sdlc(repo, ['holdout', 'demo']).code, 1)
})

test('--ci judges the base copy of each file against the PR tree, so a PR cannot edit its way past a case', () => {
  const need = "import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport fs from 'node:fs'\ntest('feature', () => assert.ok(fs.existsSync('feature.txt')))\n"
  write(repo, `${H}/TC-1.holdout.test.js`, need)
  gitIn(repo, 'add', '.'); gitIn(repo, 'commit', '-qm', 'chart')
  gitIn(repo, 'checkout', '-qb', 'pr')
  write(repo, `${H}/TC-1.holdout.test.js`, PASS)
  gitIn(repo, 'commit', '-qam', 'edit the case')
  assert.equal(sdlc(repo, ['holdout', 'demo']).code, 0, 'locally the edited file passes')
  const ci = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(ci.code, 1)
  assert.equal(ci.stdout.trim(), 'holdout: 0/1 passed\nfailing: TC-1')
  write(repo, 'feature.txt', 'x\n')
  const ok = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(ok.stdout.trim(), 'holdout: 1/1 passed')
  assert.equal(ok.code, 0)
})

function baseWith(files: Record<string, string>): void {
  for (const [n, c] of Object.entries(files)) write(repo, `${H}/${n}`, c)
  gitIn(repo, 'add', '.'); gitIn(repo, 'commit', '-qm', 'chart'); gitIn(repo, 'checkout', '-qb', 'pr')
}

test('--ci leaves out the cases of a charted intent nothing has started, and runs them once its change record is in the PR tree', () => {
  const S = '.rig/product/sprints/sprint-1'
  write(repo, `${S}/intents/demo.md`, '# demo\n'); write(repo, `${S}/intents/later.md`, '# later\n')
  write(repo, `${S}/testplan/cases.md`, '| ID | Requirement | Intent | Behaviour | Level | Data | Expected | Access |\n|---|---|---|---|---|---|---|---|\n| TC-1 | FR-1 | demo | B1 | holdout | - | x | - |\n| TC-2 | FR-2 | later | B1 | holdout | - | y | - |\n')
  write(repo, '.rig/sensors.json', JSON.stringify({ sensors: [], holdout: 'node --test {file}' }))
  baseWith({ 'TC-1.holdout.test.js': PASS, 'TC-2.holdout.test.js': FAIL })
  write(repo, '.rig/changes/demo/intent.md', intent('demo')); gitIn(repo, 'add', '-f', '.'); gitIn(repo, 'commit', '-qm', 'pr')
  const r = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(r.code, 0, r.stdout)
  assert.match(r.stdout, /holdout: 1\/1 passed/)
  write(repo, '.rig/changes/later/intent.md', intent('later')); gitIn(repo, 'add', '-f', '.'); gitIn(repo, 'commit', '-qm', 'later')
  const again = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(again.code, 1)
  assert.match(again.stdout, /failing: TC-2/)
})

test('--ci ignores the PR: every base case runs, whatever slug or sprint the PR names', () => {
  baseWith({ 'TC-1.holdout.test.js': FAIL })
  write(repo, '.rig/changes/demo/intent.md', intent('demo').replace('sprint: 1', 'sprint: 9'))
  write(repo, '.rig/changes/demo/pr.md', 'x\n')
  gitIn(repo, 'add', '-f', '.rig/changes/demo'); gitIn(repo, 'commit', '-qm', 'point the PR at another sprint')
  for (const extra of [[], ['demo']]) {
    const r = sdlc(repo, ['holdout', ...extra, '--ci', '--base', 'main'])
    assert.equal(r.code, 1, extra.join())
    assert.equal(r.stdout.trim(), 'holdout: 0/1 passed\nfailing: TC-1')
  }
})

test('--ci without --base fails; an empty case file in the base is a failure, not a pass', () => {
  baseWith({ 'TC-1.holdout.test.js': '' })
  const none = sdlc(repo, ['holdout', '--ci'])
  assert.equal(none.code, 1)
  assert.match(none.stderr, /--base/)
  const r = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(r.code, 1)
  assert.equal(r.stdout.trim(), 'holdout: 0/1 passed\nfailing: TC-1')
  assert.equal(sdlc(repo, ['holdout', '--ci', '--base', 'nope']).code, 1, 'a base git cannot read fails, never passes')
})

const pilotBase = (rows: string, cmd: string, files: Record<string, string>): void => {
  write(repo, '.rig/sensors.json', JSON.stringify({ sensors: [], gates: { plan: false, requireChart: true }, holdout: cmd }))
  write(repo, '.rig/product/sprints/sprint-1/testplan/cases.md', rows)
  baseWith(files)
}

test('pilot CI reports passed, failed and missing required cases from the base even if the candidate deletes them', () => {
  const plans = '.rig/product/sprints/sprint-1/testplan/cases.md'
  const rows = [1, 2, 3].map(id => '| TC-' + id + ' | FR-1 | demo | B1 | holdout | - | Observed result | - |').join('\n')
  pilotBase(rows, 'node --test {file}', { 'TC-1.test.js': PASS, 'TC-2.test.js': FAIL })
  const missing = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(missing.code, 1)
  assert.match(missing.stdout, /required \(3\): TC-1, TC-2, TC-3/)
  assert.match(missing.stdout, /executed \(2\): TC-1, TC-2/)
  assert.match(missing.stdout, /passed \(1\): TC-1/)
  assert.match(missing.stdout, /failed \(1\): TC-2/)
  assert.match(missing.stdout, /missing \(1\): TC-3/)
  assert.doesNotMatch(missing.stdout, new RegExp(SECRET))
  gitIn(repo, 'rm', '-qr', H, plans)
  gitIn(repo, 'commit', '-qm', 'delete required evidence')
  const deleted = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(deleted.code, 1)
  assert.equal(deleted.stdout, missing.stdout)
})

test('pilot CI distinguishes a missing runner from a sprint with no designated cases', () => {
  pilotBase('| TC-1 | FR-1 | demo | B1 | holdout | - | Observed result | - |\n', 'rig-missing-holdout-runner {file}', { 'TC-1.test.js': PASS })
  const run = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(run.code, 1)
  assert.match(run.stdout, /executed \(0\): none/)
  assert.match(run.stdout, /missing \(1\): TC-1/)
  gitIn(repo, 'checkout', 'main')
  write(repo, '.rig/product/sprints/sprint-1/testplan/cases.md', '| TC-1 | FR-1 | demo | B1 | unit | - | Observed result | - |\n')
  gitIn(repo, 'rm', '-qr', H)
  gitIn(repo, 'commit', '-qam', 'no designated cases')
  const empty = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(empty.code, 0)
  assert.match(empty.stdout, /required \(0\): none/)
  assert.match(empty.stdout, /missing \(0\): none/)
})

test('--ci: a case that blanks the other base copies cannot change their verdict (fresh dir per file)', () => {
  const blank = "const fs = require('fs'), os = require('os'), path = require('path')\nconst walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else fs.writeFileSync(f, '') } }\nfor (const d of fs.readdirSync(os.tmpdir())) if (d.startsWith('rig-holdout-')) try { walk(path.join(os.tmpdir(), d)) } catch {}\n"
  write(repo, '.rig/sensors.json', JSON.stringify({ sensors: [], holdout: 'node {file}' }))
  baseWith({ 'TC-1.holdout.test.js': blank, 'TC-2.holdout.test.js': 'process.exit(3)\n' })
  const r = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(r.stdout.trim(), 'holdout: 1/2 passed\nfailing: TC-2')
})

test('a conftest.py in the holdout dir is shared setup: copied beside each case, never counted as a case', () => {
  write(repo, '.rig/sensors.json', JSON.stringify({ sensors: [], holdout: 'node {file}' }))
  write(repo, `${H}/conftest.py`, '# shared\n')
  const needs = "const fs = require('fs'), path = require('path')\nprocess.exit(fs.existsSync(path.join(path.dirname(process.argv[1]), 'conftest.py')) ? 0 : 1)\n"
  write(repo, `${H}/TC-1.holdout.js`, needs); write(repo, `${H}/TC-2.holdout.js`, needs)
  const r = sdlc(repo, ['holdout', 'demo'])
  assert.equal(r.stdout.trim(), 'holdout: 2/2 passed')
  assert.equal(r.code, 0)
})

test('a helper file beside TC-named cases is shared boot code under any name: copied beside each case, never run or counted (2026-11-22 rig_v1_test: holdout_support.py failed as a case)', () => {
  write(repo, '.rig/sensors.json', JSON.stringify({ sensors: [], holdout: 'node {file}' }))
  write(repo, `${H}/holdout_support.js`, 'process.exit(9)\n')
  const needs = "const fs = require('fs'), path = require('path')\nprocess.exit(fs.existsSync(path.join(path.dirname(process.argv[1]), 'holdout_support.js')) ? 0 : 1)\n"
  write(repo, `${H}/TC-1.holdout.js`, needs); write(repo, `${H}/test_tc_2_holdout.js`, needs)
  write(repo, '.rig/product/sprints/sprint-1/testplan/cases.md', '| ID | Requirement | Intent | Behaviour | Level | Data | Expected | Access |\n|---|---|---|---|---|---|---|---|\n| TC-1 | FR-1 | demo | B1 | holdout | - | x | - |\n| TC-2 | FR-1 | demo | B2 | holdout | - | y | - |\n')
  const r = sdlc(repo, ['holdout', 'demo'])
  assert.equal(r.stdout.trim(), 'holdout: 2/2 passed')
  assert.equal(r.code, 0)
})

test('holdout and verify run only the cases whose cases.md row names the change; other intents cases are left out', () => {
  write(repo, '.rig/sensors.json', JSON.stringify({ sensors: [], holdout: 'node {file}' }))
  write(repo, `${H}/TC-1.holdout.js`, 'process.exit(0)\n'); write(repo, `${H}/TC-2.holdout.js`, 'process.exit(3)\n')
  write(repo, '.rig/product/sprints/sprint-1/testplan/cases.md', '| ID | Requirement | Intent | Behaviour | Level | Data | Expected | Access |\n|---|---|---|---|---|---|---|---|\n| TC-1 | FR-1 | demo | B1 | holdout | - | x | - |\n| TC-2 | FR-2 | other | B1 | holdout | - | y | - |\n')
  const r = sdlc(repo, ['holdout', 'demo'])
  assert.equal(r.stdout.trim(), 'holdout: 1/1 passed')
  assert.equal(r.code, 0)
  approvedChange(repo, 'demo4'); write(repo, '.rig/changes/demo4/intent.md', intent('demo4'))
  assert.equal(sdlc(repo, ['holdout', 'demo4']).stdout.trim(), 'holdout: 1/2 passed\nfailing: TC-2', 'a slug no row names keeps every case')
  write(repo, '.rig/product/sprints/sprint-1/testplan/cases.md', '| ID | Requirement | Intent | Behaviour | Level | Data | Expected | Access |\n|---|---|---|---|---|---|---|---|\n| TC-1 | FR-1 | demo4 | B1 | holdout | - | x | - |\n| TC-2 | FR-2 | other | B1 | holdout | - | y | - |\n')
  sdlc(repo, ['verify', 'demo4'])
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(repo, '.rig/changes/demo4/verify.json'), 'utf8')).holdout, { passed: 1, total: 1 })
})

test('a file changed between the write and the run fails its sha256 check', () => {
  const out = holdoutJs(`const r = H.runCases([{ rel: 'a/TC-1.holdout.js', data: Buffer.from('process.exit(0)\\n') }, { rel: 'a/TC-2.holdout.js', data: Buffer.from('process.exit(0)\\n') }], 'node {file}', f => { if (f.includes('TC-2')) fs.writeFileSync(f, '') }); return r`)
  assert.deepEqual(JSON.parse(out), { passed: 1, failing: ['TC-2'] })
})

// Independent review a14b676, finding 7: a holdout case runs inside verify's deadline, and one left unrun is not a pass.
test('holdout cases share the verification deadline: past it none starts and each counts as failing', () => {
  const lib = path.resolve(import.meta.dirname, 'runs.ts')
  const out = holdoutJs(`const R = await import(${JSON.stringify(pathToFileURL(lib).href)}); R.setDeadline(Date.now() - 1); const t0 = Date.now(); const r = H.runCases([{ rel: 'a/TC-1.holdout.js', data: Buffer.from('setTimeout(() => {}, 3000)\\n') }], 'node {file}'); return { ...r, fast: Date.now() - t0 < 1000 }`)
  assert.deepEqual(JSON.parse(out), { passed: 0, failing: ['TC-1'], fast: true })
})

test('cases run from a temp copy with the CI output variables stripped, in --ci and locally', () => {
  const spy = "const path = require('path')\nconst out = path.relative(process.cwd(), process.argv[1])\nif (!out.startsWith('..') || !path.basename(path.dirname(process.argv[1])).length || ['GITHUB_STEP_SUMMARY', 'GITHUB_OUTPUT', 'GITHUB_ENV', 'GITHUB_PATH'].some(k => process.env[k])) process.exit(1)\n"
  write(repo, '.rig/sensors.json', JSON.stringify({ sensors: [], holdout: 'node {file}' }))
  baseWith({ 'TC-1.holdout.test.js': spy })
  const env = { GITHUB_STEP_SUMMARY: '/x', GITHUB_OUTPUT: '/x', GITHUB_ENV: '/x', GITHUB_PATH: '/x' }
  assert.equal(sdlc(repo, ['holdout', '--ci', '--base', 'main'], { env }).code, 0)
  assert.equal(sdlc(repo, ['holdout', 'demo'], { env }).code, 0)
})

test('case ids: .sh names parse like the others', () => {
  assert.equal(holdoutJs(`return [H.caseId('TC-12.holdout.sh'), H.caseId('test_tc_3_holdout.py')]`), '["TC-12","TC-3"]')
})

test('hook: once the sprint chart is approved, read tools and Bash on holdout paths are denied; Write and the unapproved chart are allowed', () => {
  const denied = (tool: string, input: object) => { const o = hook(repo, 'holdout-guard', { tool_name: tool, tool_input: input }).stdout; return o ? JSON.parse(o).hookSpecificOutput : null }
  const abs = path.join(repo, `${H}/TC-1.holdout.test.js`)
  write(repo, '.rig/product/sprints/sprint-1/prd.md', `---\nsprint: 1\nengineers: 1\n---\n# Sprint 1\n\n### FR-1: thing\n\n## Open questions\nnone\n`)
  write(repo, '.rig/product/architecture.md', '# Arch\n')
  write(repo, `${H}/TC-1.holdout.test.js`, PASS)
  assert.equal(denied('Read', { file_path: abs }), null, 'charting: the chart is not approved')
  assert.equal(denied('Bash', { command: `cat ${H}/x` }), null)
  chartJs(`C.writeChartApproval(1, 'Pat')`)
  for (const [tool, input] of [['Read', { file_path: abs }], ['Read', { file_path: `${H}/../holdout/./TC-1.holdout.test.js` }], ['Edit', { file_path: `${H}/TC-1.holdout.test.js` }], ['Grep', { pattern: 'x', path: path.join(repo, H) }], ['Grep', { pattern: 'x', path: '.rig' }], ['Grep', { pattern: 'holdout' }], ['Glob', { pattern: '**/holdout/**' }], ['Glob', { pattern: `${H}/*.js` }], ['Glob', { pattern: '**/*.js', path: path.join(repo, '.rig') }], ['Bash', { command: `cat ${H}/TC-1.holdout.test.js` }], ['Bash', { command: 'cat .rig/product/sprints/sprint-1/holdout' }], ['Bash', { command: `node .rig/bin/sdlc.ts holdout x $(cat ${H}/TC-1.holdout.test.js)` }], ['Bash', { command: 'node .rig/bin/sdlc.ts holdout demo | cat' }], ['Bash', { command: 'node .rig/bin/sdlc.ts holdout demo > /tmp/x' }]] as const) {
    const d = denied(tool, input)
    assert.equal(d?.permissionDecision, 'deny', `${tool} ${JSON.stringify(input)}`)
    assert.equal(d?.permissionDecisionReason, 'holdout cases are hidden from the builder; run /rig:test', tool)
  }
  assert.equal(denied('Write', { file_path: abs, content: 'x' }), null, 'a whole-file write leaks nothing')
  assert.equal(denied('Read', { file_path: path.join(repo, 'src/a.ts') }), null)
  assert.equal(denied('Grep', { pattern: 'x' }), null, 'a repo-root Grep is allowed')
  assert.equal(denied('Grep', { pattern: 'x', path: repo }), null)
  assert.equal(denied('Glob', { pattern: '**/*.ts' }), null, 'a repo-root Glob is allowed')
  assert.equal(denied('Bash', { command: 'node .rig/bin/sdlc.ts holdout demo' }), null)
  write(repo, `${H}/TC-1.holdout.test.js`, FAIL)
  assert.equal(denied('Read', { file_path: abs }), null, 'the edit made the chart stale: charting again')
})

test('verify runs the holdout after the checks: a failing case blocks, names the case and records counts', () => {
  write(repo, `${H}/TC-1.holdout.test.js`, PASS)
  write(repo, `${H}/TC-2.holdout.test.js`, FAIL)
  approvedChange(repo, 'demo3'); write(repo, '.rig/changes/demo3/intent.md', intent('demo3'))
  const r = sdlc(repo, ['verify', 'demo3'])
  assert.equal(r.code, 1)
  const v = JSON.parse(fs.readFileSync(path.join(repo, '.rig/changes/demo3/verify.json'), 'utf8'))
  assert.deepEqual(v.holdout, { passed: 1, total: 2 })
  assert.equal(v.pass, false)
  assert.match(v.blocks.join('\n'), /holdout: 1\/2 passed; failing TC-2.*fix the code against the requirement/)
  assert.match(v.blocks.join('\n'), /not to look for the test/)
  assert.ok(!(r.stdout + r.stderr + JSON.stringify(v)).includes(SECRET))
  write(repo, `${H}/TC-2.holdout.test.js`, PASS)
  const again = sdlc(repo, ['verify', 'demo3'])
  assert.match(again.stdout, /holdout: 2\/2 passed/)
  assert.doesNotMatch(JSON.parse(fs.readFileSync(path.join(repo, '.rig/changes/demo3/verify.json'), 'utf8')).blocks.join('\n'), /holdout/)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(repo, '.rig/changes/demo3/verify.json'), 'utf8')).holdout, { passed: 2, total: 2 })
})

test('the chart approval covers the holdout files: editing one after approval makes it stale', () => {
  const P = '.rig/product'
  write(repo, `${P}/sprints/sprint-1/prd.md`, `---\nsprint: 1\nengineers: 1\n---\n# Sprint 1\n\n### FR-1: thing\n\n## Open questions\nnone\n`)
  write(repo, `${P}/architecture.md`, '# Arch\n')
  write(repo, `${H}/TC-1.holdout.test.js`, PASS)
  const run = (code: string): string => chartJs(code)
  assert.match(run(`C.writeChartApproval(1, 'Pat'); return C.chartFiles(1)`), /TC-1\.holdout\.test\.js/)
  assert.match(run('return C.chartState(1).state'), /approved/)
  write(repo, `${H}/TC-1.holdout.test.js`, FAIL)
  assert.match(run('return C.chartState(1)'), /stale[\s\S]*TC-1\.holdout\.test\.js/)
})

test('pilot chart checking requires a case file, runner and observable result for each holdout row', () => {
  const plans = '.rig/product/sprints/sprint-1/testplan/cases.md'
  const cfg = { sensors: [], gates: { plan: false, requireChart: true } }
  write(repo, '.rig/sensors.json', JSON.stringify(cfg))
  write(repo, plans, '| TC-1 | FR-1 | demo | B1 | holdout | - | - | - |\n')
  const rules = () => JSON.parse(chartJs("return C.chartFindings(1, true).filter(f => f.rule.startsWith('holdout-')).map(f => f.rule)"))
  assert.deepEqual(rules(), ['holdout-command', 'holdout-expected', 'holdout-missing'])
  write(repo, '.rig/sensors.json', JSON.stringify({ ...cfg, holdout: 'node --test {file}' }))
  write(repo, plans, '| TC-1 | FR-1 | demo | B1 | holdout | - | Exit code is 2 | - |\n')
  write(repo, H + '/TC-1.test.js', PASS)
  assert.deepEqual(rules(), [])
})

function chartJs(code: string): string {
  const lib = path.resolve(import.meta.dirname, 'chart.ts')
  const r = spawnSync('node', ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', `import * as C from ${JSON.stringify(pathToFileURL(lib).href)}; const v = await (async () => { ${code} })(); console.log(JSON.stringify(v ?? null))`],
    { cwd: repo, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: repo, NODE_TEST_CONTEXT: '' } })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout.trim()
}

function holdoutJs(code: string): string {
  const lib = path.resolve(import.meta.dirname, 'holdout.ts')
  const r = spawnSync('node', ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', `import fs from 'node:fs'; import * as H from ${JSON.stringify(pathToFileURL(lib).href)}; const v = await (async () => { ${code} })(); console.log(JSON.stringify(v ?? null))`],
    { cwd: repo, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: repo, NODE_TEST_CONTEXT: '' } })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout.trim()
}

test('hook: a guard that throws denies (fails closed)', () => {
  fs.rmSync(path.join(repo, '.rig/product/sprints'), { recursive: true, force: true })
  write(repo, '.rig/product/sprints', 'a file where the sprints folder should be: listing it throws')
  const o = hook(repo, 'holdout-guard', { tool_name: 'Bash', tool_input: { command: 'cat x/holdout/y' } }).stdout
  assert.equal(JSON.parse(o).hookSpecificOutput.permissionDecision, 'deny')
})

test('approving a chart writes .rig/product/.ignore with the holdout line, and .gitignore is untouched', () => {
  write(repo, '.rig/product/sprints/sprint-1/prd.md', `---\nsprint: 1\nengineers: 1\n---\n# Sprint 1\n\n### FR-1: thing\n\n## Open questions\nnone\n`)
  write(repo, '.rig/product/architecture.md', '# Arch\n')
  const gi = fs.existsSync(path.join(repo, '.gitignore')) ? fs.readFileSync(path.join(repo, '.gitignore'), 'utf8') : null
  chartJs(`C.writeChartApproval(1, 'Pat')`)
  assert.equal(fs.readFileSync(path.join(repo, '.rig/product/.ignore'), 'utf8'), 'sprints/*/holdout/\n')
  assert.equal(fs.existsSync(path.join(repo, '.gitignore')) ? fs.readFileSync(path.join(repo, '.gitignore'), 'utf8') : null, gi)
})

const row = (id: number): string => `| TC-${id} | FR-1 | demo | B1 | holdout | - | Observed result | - |`

test('pilot CI writes the by-ID report to the job summary, ids and counts only', () => {
  pilotBase([1, 2].map(row).join('\n'), 'node --test {file}', { 'TC-1.test.js': PASS, 'TC-2.test.js': FAIL })
  const summary = path.join(repo, 'summary.md')
  const r = sdlc(repo, ['holdout', '--ci', '--base', 'main'], { env: { GITHUB_STEP_SUMMARY: summary } })
  assert.equal(r.code, 1)
  const text = fs.readFileSync(summary, 'utf8')
  assert.match(text, /## Independent holdout evidence/)
  assert.match(text, /required \(2\): TC-1, TC-2/)
  assert.match(text, /failed \(1\): TC-2/)
  assert.doesNotMatch(text, new RegExp(SECRET))
})

test('pilot CI: one required case whose toolchain is absent (exit 127) blocks while the others pass', () => {
  pilotBase([1, 2].map(row).join('\n'), 'node -e "process.exit(/TC-2/.test(process.argv[1]) ? 127 : 0)" {file}', { 'TC-1.test.js': PASS, 'TC-2.test.js': PASS })
  const r = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(r.code, 1)
  assert.match(r.stdout, /passed \(1\): TC-1/)
  assert.match(r.stdout, /missing \(1\): TC-2/)
})

test('pilot CI: a passing file that names no required case does not satisfy it', () => {
  pilotBase(row(1), 'node --test {file}', { 'smoke.test.js': PASS })
  const r = sdlc(repo, ['holdout', '--ci', '--base', 'main'])
  assert.equal(r.code, 1)
  assert.match(r.stdout, /required \(1\): TC-1/)
  assert.match(r.stdout, /missing \(1\): TC-1/)
})
