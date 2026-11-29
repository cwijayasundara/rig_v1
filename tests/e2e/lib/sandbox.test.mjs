import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createSandbox } from './sandbox.mjs'

test('the sandbox TMPDIR is inside the repo and never shows in git status', () => {
  const sb = createSandbox({ name: 't', out: fs.mkdtempSync(path.join(os.tmpdir(), 'rig-sb-')) })
  assert.ok(sb.env.TMPDIR.startsWith(sb.dir + path.sep), sb.env.TMPDIR)
  fs.writeFileSync(path.join(sb.env.TMPDIR, 'scratch.txt'), 'x')
  assert.equal(sb.git('status', '--porcelain'), '')
})

// `git bisect run` and git hooks export GIT_DIR; it must not send the sandbox's git commands into the repository it points at.
test('the sandbox ignores an inherited GIT_DIR, so it never writes into the outer repository', () => {
  const cp = process.getBuiltinModule('node:child_process')
  const decoy = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-decoy-'))
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
  cp.execFileSync('git', ['init', '-q', decoy], { env: clean })
  const before = fs.readFileSync(path.join(decoy, '.git/config'), 'utf8')
  const code = "const { createSandbox } = await import(process.argv[1]); const sb = createSandbox({ name: 't', out: process.argv[2] }); console.log(sb.git('rev-parse', '--absolute-git-dir'))"
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-sb-'))
  const r = cp.spawnSync('node', ['--input-type=module', '-e', code, path.join(import.meta.dirname, 'sandbox.mjs'), out],
    { encoding: 'utf8', env: { ...clean, GIT_DIR: path.join(decoy, '.git'), GIT_WORK_TREE: decoy } })
  assert.equal(fs.readFileSync(path.join(decoy, '.git/config'), 'utf8'), before, 'the outer config is untouched')
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.stdout.trim().split('\n').at(-1), fs.realpathSync(path.join(out, 't/repo/.git')))
})

// The sandbox reads the environment when it is imported, so the outer session's variables are set in a child before the import.
test('the sandbox drops the runner\'s own Claude Code session env, so an inner claude never sees the outer session', () => {
  const code = "const { createSandbox } = await import(process.argv[1]); const sb = createSandbox({ name: 't', out: process.argv[2] }); console.log(JSON.stringify(Object.keys(sb.env).filter(k => k === 'CLAUDECODE' || k.startsWith('CLAUDE_CODE_'))))"
  const r = process.getBuiltinModule('node:child_process').spawnSync('node', ['--input-type=module', '-e', code, path.join(import.meta.dirname, 'sandbox.mjs'), fs.mkdtempSync(path.join(os.tmpdir(), 'rig-sb-'))],
    { encoding: 'utf8', env: { ...process.env, CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 'outer', CLAUDE_CODE_ENTRYPOINT: 'cli', CLAUDE_CODE_OAUTH_TOKEN: 'kept' } })
  assert.deepEqual(JSON.parse(r.stdout.trim().split('\n').at(-1)), ['CLAUDE_CODE_OAUTH_TOKEN'], r.stderr)
})
