// Interrogate (pilot §3): findings are kept only when their command fails on a clean checkout of the committed code and names what it breaks.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { judge } from './interrogate.ts'
import { makeRepo, sdlc, write, gitIn } from './testkit.ts'

test('judge keeps a failing command that shows the failure and cites what it breaks, and dismisses the rest with a reason', () => {
  const fails = { exit: 1, tail: 'AssertionError: total was 8' }, ids = ['B1', 'C2']
  assert.deepEqual(judge({ breaks: 'B1' }, fails, ids), { status: 'reproduced' })
  assert.deepEqual(judge({ breaks: 'B1', match: 'total was \\d+' }, fails, ids), { status: 'reproduced' })
  assert.match(judge({ breaks: 'B1', match: 'nope' }, fails, ids).why!, /does not show the stated failure/)
  assert.match(judge({ breaks: 'B1' }, { exit: 0, tail: '' }, ids).why!, /passes on a clean checkout/)
  assert.match(judge({ breaks: ' ' }, fails, ids).why!, /cites no behaviour/)
  assert.match(judge({ breaks: 'B1' }, { exit: 124, tail: '' }, ids).why!, /timed out/)
  assert.match(judge({ breaks: 'B1', match: '(' }, fails, ids).why!, /not a valid pattern/)
})

test('judge keeps only a finding that cites a behaviour or clause of this change, by its exact id', () => {
  const fails = { exit: 1, tail: 'AssertionError: total was 8' }, ids = ['B1', 'C2']
  assert.deepEqual(judge({ breaks: 'C2' }, fails, ids), { status: 'reproduced' })
  assert.deepEqual(judge({ breaks: 'B1 (totals)' }, fails, ids), { status: 'reproduced' })
  for (const breaks of ['B7', 'B10', 'the login intent', 'AC-3'])
    assert.match(judge({ breaks }, fails, ids).why!, /cites no behaviour or clause of this change/, breaks)
})

test('judge dismisses a reproduction that only fails to load: a missing module or symbol is not a broken behaviour', () => {
  const ids = ['B1']
  assert.match(judge({ breaks: 'B1' }, { exit: 1, tail: "Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/r/gone.js'" }, ids).why!, /fails to load/)
  assert.match(judge({ breaks: 'B1' }, { exit: 2, tail: "E   ModuleNotFoundError: No module named 'cart'\n!!! Interrupted: 1 error during collection !!!" }, ids).why!, /fails to load/)
  assert.deepEqual(judge({ breaks: 'B1' }, { exit: 1, tail: "Cannot find module 'x'\nAssertionError: total was 8" }, ids), { status: 'reproduced' })
})

let repo: string
const rec = (...extra: string[]) => sdlc(repo, ['interrogate', 'record', 'demo', '--adversary', 'opus', '--title', 'add subtracts instead', '--breaks', 'B1', ...extra, '--', 'node', 'check.js'])
beforeEach(() => {
  repo = makeRepo()
  write(repo, 'src.js', 'exports.add = (a, b) => a - b\n')
  write(repo, 'check.js', "if (require('./src.js').add(1, 2) !== 3) { console.error('add(1,2) was wrong'); process.exit(1) }\n")
  fs.mkdirSync(path.join(repo, '.rig/changes/demo'), { recursive: true })
  write(repo, '.rig/changes/demo/spec.md', '# Spec\n\n## Behaviours\n- B1 add adds two numbers\n')
  gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'the change')
})

test('record refuses a command that passes, and records one that fails with its id; verify reproduces it on a clean checkout', () => {
  write(repo, 'ok.js', 'process.exit(0)\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'ok')
  const passed = sdlc(repo, ['interrogate', 'record', 'demo', '--adversary', 'opus', '--title', 'nothing wrong here', '--breaks', 'B1', '--', 'node', 'ok.js'])
  assert.equal(passed.code, 1); assert.match(passed.stderr, /nothing is proven/)
  const r = rec()
  assert.equal(r.code, 0, r.stderr); assert.match(r.stdout, /recorded I-1/)
  assert.match(rec().stdout, /already recorded/)
  const v = sdlc(repo, ['interrogate', 'verify', 'demo'])
  assert.equal(v.code, 1, v.stdout + v.stderr)
  assert.match(v.stdout, /1 found, 1 reproduced, 0 dismissed/); assert.match(v.stdout, /I-1 reproduced: add subtracts instead \[opus; breaks B1\]/)
  const res = JSON.parse(fs.readFileSync(path.join(repo, '.rig/changes/demo/evidence/interrogate.json'), 'utf8'))
  assert.equal(res.reproduced, 1); assert.match(res.rows[0].tail, /add\(1,2\) was wrong/)
})

test('after the code is fixed and committed, the same finding is dismissed: it no longer fails on the clean checkout', () => {
  rec()
  write(repo, 'src.js', 'exports.add = (a, b) => a + b\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'fix')
  const v = sdlc(repo, ['interrogate', 'verify', 'demo'])
  assert.equal(v.code, 0, v.stdout + v.stderr)
  assert.match(v.stdout, /0 reproduced, 1 dismissed/); assert.match(v.stdout, /passes on a clean checkout/)
})

test('verify refuses while committed code and the working tree differ: the rerun must be of the code that ships', () => {
  rec()
  write(repo, 'src.js', 'exports.add = (a, b) => a + b\n')
  const v = sdlc(repo, ['interrogate', 'verify', 'demo'])
  assert.equal(v.code, 1); assert.match(v.stderr, /commit first/)
})

test('record needs the adversary, a title and what it breaks', () => {
  const r = sdlc(repo, ['interrogate', 'record', 'demo', '--title', 'x', '--', 'node', 'check.js'])
  assert.equal(r.code, 1); assert.match(r.stderr, /usage: interrogate record/)
})

test('record refuses a finding whose breaks names no behaviour or clause of the change', () => {
  const r = sdlc(repo, ['interrogate', 'record', 'demo', '--adversary', 'opus', '--title', 'add subtracts instead', '--breaks', 'B9', '--', 'node', 'check.js'])
  assert.equal(r.code, 1); assert.match(r.stderr, /B1/)
})
