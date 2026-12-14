// Known red per test (independent review a14b676, finding 3): a sensor red before the change used to warn whatever else broke.
// With a `failed` pattern its baseline records each failing test as `<sensor>:<test id>`, and a run is judged against that list.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { failingTests, judgeKnownRed, knownTests } from './knownred.ts'
import { parseRegistry, updateKnownRed } from './registry.ts'
import { makeRepo, sdlc, hook, write, registry, gitIn } from './testkit.ts'

const PAT = '^FAILED (\\S+)'
const unit = { id: 'unit', cmd: 'x', cadence: 'turn' as const, blocks: true, guide: 'Run the tests.', enabled: true, failed: PAT }
const judge = (known: string[], text: string) => judgeKnownRed(unit, known, text, 1)

test('failing test ids come from the pattern\'s first group, once each; same name in two files stays two tests', () => {
  assert.deepEqual(failingTests('FAILED a/t.py::test_x - boom\nFAILED b/t.py::test_x\nFAILED a/t.py::test_x\nok', PAT), ['a/t.py::test_x', 'b/t.py::test_x'])
  assert.deepEqual(failingTests('FAILED a', ''), [], 'no pattern, no ids')
})

test('the transition matrix: same failures warn, a new or different failure blocks, an unrecognised failure blocks', () => {
  const A = 'FAILED t.py::a\n', B = 'FAILED t.py::b\n'
  const same = judge(['t.py::a'], A)
  assert.equal(same.severity, 'warn'); assert.equal(same.knownRed, undefined, 'classified debt is not pushed back to the model at Stop')
  assert.match(same.message, /still red on 1 known failing test\(s\), none new/)
  const added = judge(['t.py::a'], A + B)
  assert.equal(added.severity, 'block'); assert.match(added.message, /new failing test\(s\): t\.py::b/)
  assert.equal(judge(['t.py::a'], B).severity, 'block', 'A fixed but B broken still blocks')
  const crash = judge(['t.py::a'], 'Traceback: ImportError')
  assert.equal(crash.severity, 'block'); assert.match(crash.message, /no failing test was recognised/)
  assert.equal(judge(['b/t.py::test_x'], 'FAILED a/t.py::test_x').severity, 'block', 'a same-named test in another file is new')
  assert.equal(judgeKnownRed({ ...unit, failed: undefined }, ['t.py::a'], A, 1).severity, 'block', 'recorded tests but no pattern: cannot be judged')
})

test('knownRed entries name a sensor and optionally one of its tests; the sensor passing clears all of them', () => {
  const sensors = [{ id: 'unit', cmd: 'x', cadence: 'turn', blocks: true, guide: 'g', failed: PAT }]
  assert.deepEqual(parseRegistry(JSON.stringify({ sensors, knownRed: ['unit:a.py::t'] })).errors, [])
  assert.match(parseRegistry(JSON.stringify({ sensors, knownRed: ['nope:a.py::t'] })).errors.join(), /knownRed: "nope:a\.py::t" is not a command sensor/)
  assert.match(parseRegistry(JSON.stringify({ sensors: [{ ...sensors[0], failed: '(' }] })).errors.join(), /failed must be a regular expression with a capture group/)
  assert.match(parseRegistry(JSON.stringify({ sensors: [{ ...sensors[0], failed: 'FAILED' }] })).errors.join(), /failed must be a regular expression with a capture group/)
  assert.deepEqual(knownTests(parseRegistry(JSON.stringify({ sensors, knownRed: ['unit', 'unit:a.py::t', 'lint'] })).registry, 'unit'), ['a.py::t'])
  assert.deepEqual(JSON.parse(updateKnownRed(JSON.stringify({ knownRed: ['unit:a', 'unit:b', 'lint', 'unit-x:c'] }), [], ['unit'])).knownRed, ['lint', 'unit-x:c'])
})

test('the python pack names each pytest failure by its node id, collection errors included', () => {
  const unitOf = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'templates/stacks/python.json'), 'utf8')).sensors.find((s: { id: string }) => s.id === 'unit')
  assert.deepEqual(failingTests('FAILED tests/test_a.py::test_x[1-2] - assert 1 == 2\nERROR tests/test_b.py - ImportError\n1 failed, 3 passed', unitOf.failed), ['tests/test_a.py::test_x[1-2]', 'tests/test_b.py'])
})

test('baseline records each failing test, and the gate then blocks a new one and clears them all once green', () => {
  const repo = makeRepo(); sdlc(repo, ['init'])
  const say = (lines: string[], code: number): string => `node -e "for (const l of process.argv.slice(1)) console.log(l); process.exit(${code})" ${lines.map(l => `'${l}'`).join(' ')}`
  const cfg = (cmd: string, knownRed: string[] = []): void => write(repo, '.rig/sensors.json', registry({ knownRed, extra: { sensors: [{ ...unit, cmd }] } }))
  cfg(say(['FAILED t.py::a', 'FAILED u.py::a'], 1))
  const b = sdlc(repo, ['baseline'])
  assert.match(b.stdout, /^unit: fail \(exit 1\) → knownRed by test \(2\)/m)
  const red = JSON.parse(fs.readFileSync(path.join(repo, '.rig/sensors.json'), 'utf8')).knownRed
  assert.deepEqual(red, ['unit:t.py::a', 'unit:u.py::a'])
  write(repo, 'src/app.js', 'export const a = 1\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'base')
  const turn = (cmd: string) => { cfg(cmd, red); hook(repo, 'prompt-submit', {}); write(repo, 'src/app.js', `export const a = ${Math.random()}\n`); return sdlc(repo, ['check', '--at', 'stop']) }
  assert.equal(turn(say(['FAILED t.py::a', 'FAILED u.py::a'], 1)).code, 0, 'the same failures only warn')
  const worse = turn(say(['FAILED t.py::a', 'FAILED u.py::a', 'FAILED v.py::b'], 1))
  assert.notEqual(worse.code, 0); assert.match(worse.stdout, /new failing test\(s\): v\.py::b/)
  turn(say(['all passed'], 0))
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(repo, '.rig/sensors.json'), 'utf8')).knownRed, [], 'green clears every unit entry')
})
