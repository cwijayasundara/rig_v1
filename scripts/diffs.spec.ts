// Diff readers fail loudly: a git failure is never read as "no changes".
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeRepo, gitIn, write, sdlc } from './testkit.ts'

const inRepo = async <T>(repo: string, fn: () => T | Promise<T>): Promise<T> => {
  const prev = process.env.CLAUDE_PROJECT_DIR
  process.env.CLAUDE_PROJECT_DIR = repo
  try { return await fn() } finally { if (prev === undefined) delete process.env.CLAUDE_PROJECT_DIR; else process.env.CLAUDE_PROJECT_DIR = prev }
}
// core.ts reads ROOT once at import: run the readers in a child with the repo as the project dir.
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
const SCRIPTS = import.meta.dirname
const run = (repo: string, code: string): { code: number | null; stdout: string; stderr: string } => {
  const r = spawnSync('node', ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', code], { cwd: repo, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: repo } })
  return { code: r.status, stdout: r.stdout, stderr: r.stderr }
}
const diffs = (call: string): string => `import * as d from ${JSON.stringify(pathToFileURL(path.join(SCRIPTS, 'diffs.ts')).href)}; try { console.log(JSON.stringify(${call})) } catch (e) { console.log('THROW ' + e.message) }`
void inRepo

test('branchDiff of a bad ref throws and names the cause; a clean HEAD gives []', () => {
  const repo = makeRepo()
  const bad = run(repo, diffs("d.branchDiff('no-such-ref')"))
  assert.match(bad.stdout, /^THROW git diff .*no-such-ref: .*(unknown revision|bad revision|ambiguous)/m)
  assert.equal(run(repo, diffs("d.branchDiff('HEAD')")).stdout.trim(), '[]')
})

test('rangeDiff with a bad ref throws', () => {
  const repo = makeRepo()
  assert.match(run(repo, diffs("d.rangeDiff('no-such-ref', 'HEAD')")).stdout, /^THROW git diff .*no-such-ref/m)
})

test('outside a git repo the readers throw instead of returning []', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-nogit-'))
  try {
    const r = run(dir, diffs('d.stagedDiff()'))
    assert.match(r.stdout, /^THROW git diff .*--cached: /m)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('the strict runner reports an oversized output and a bad ref', async () => {
  const { gitStrictIn } = await import('./core.ts')
  const repo = makeRepo()
  assert.throws(() => gitStrictIn(repo, ['cat-file', '-p', 'HEAD'], true, 10), /cat-file -p HEAD: output larger than 256 MB/)
  assert.throws(() => gitStrictIn(repo, ['rev-parse', '--verify', 'nope^{commit}']), /rev-parse.*nope/)
  assert.equal(gitStrictIn(repo, ['status', '--porcelain']), '')
})

test('check --at ci with a base whose diff cannot be read fails with the reason, not "0 changes"', () => {
  const repo = makeRepo()
  write(repo, '.rig/sensors.json', '{}')
  const baseTree = gitIn(repo, 'rev-parse', 'HEAD^{tree}')
  write(repo, 'src/a.js', 'x\n')
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'next')
  gitIn(repo, 'branch', 'base', 'HEAD~1')
  // The base commit stays, its tree goes: merge-base still resolves, the diff cannot be produced.
  const objs = gitIn(repo, 'rev-parse', '--git-dir')
  const loose = path.join(repo, objs, 'objects', baseTree.slice(0, 2), baseTree.slice(2))
  if (fs.existsSync(loose)) fs.rmSync(loose, { force: true })
  const r = sdlc(repo, ['check', '--at', 'ci', '--base', 'base'])
  assert.notEqual(r.code, 0)
  assert.doesNotMatch(r.stdout + r.stderr, /\bpass\b|0 changes/)
  assert.match(r.stderr, /git diff/)
  assert.doesNotMatch(r.stderr, /\n\s+at /)
})
