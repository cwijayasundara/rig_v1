// .claude/hooks/on-stop.sh: the Stop hook that runs test:changed after a turn that changed files.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeRepo } from './testkit.ts'

const HOOK = path.resolve(import.meta.dirname, '..', '.claude/hooks/on-stop.sh')
const posix = { skip: process.platform === 'win32' }
const run = (repo: string, check: string, env: Record<string, string> = {}) =>
  spawnSync('bash', [HOOK], { cwd: repo, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: repo, STOP_CHECK_CMD: check, STOP_GATE: '', ...env } })
const dirty = (repo: string, n: string) => fs.writeFileSync(path.join(repo, 'a.txt'), n)

test('a clean tree stops without running the check', posix, () => {
  const repo = makeRepo()
  assert.equal(run(repo, 'echo ran > ran.txt').status, 0)
  assert.equal(fs.existsSync(path.join(repo, 'ran.txt')), false)
})

test('a failing check sends Claude back with its output on stderr (exit 2)', posix, () => {
  const repo = makeRepo(); dirty(repo, '1')
  const r = run(repo, 'echo spec x failed; exit 1')
  assert.equal(r.status, 2)
  assert.match(r.stderr, /spec x failed/)
  assert.match(r.stdout, /Checks failed/)
})

test('a passing check is remembered for the same changes, and re-run for new ones', posix, () => {
  const repo = makeRepo(); dirty(repo, '1')
  const count = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'stop-')), 'count.txt') // outside the repo: the check's own output must not change the tree
  assert.equal(run(repo, `echo x >> ${count}`).status, 0)
  assert.equal(run(repo, `echo x >> ${count}`).status, 0)
  assert.equal(fs.readFileSync(count, 'utf8'), 'x\n', 'the second stop did not re-run it')
  dirty(repo, '2')
  run(repo, `echo x >> ${count}`)
  assert.equal(fs.readFileSync(count, 'utf8'), 'x\nx\n')
})

test('after three failed tries the fourth lets Claude stop and says so', posix, () => {
  const repo = makeRepo(); dirty(repo, '1')
  for (let i = 0; i < 3; i++) assert.equal(run(repo, 'exit 1').status, 2)
  const r = run(repo, 'exit 1')
  assert.equal(r.status, 0)
  assert.match(r.stdout, /still failing after three tries/)
})

test('STOP_GATE=off skips the check', posix, () => {
  const repo = makeRepo(); dirty(repo, '1')
  assert.equal(run(repo, 'exit 1', { STOP_GATE: 'off' }).status, 0)
})
