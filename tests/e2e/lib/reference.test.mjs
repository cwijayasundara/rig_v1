import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { exportReference, referenceReadme } from './reference.mjs'

const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
const ID = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' }
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env: { ...clean, ...ID } }).trim()
const home = os.homedir()

// A finished sandbox: one commit with a text file naming local paths and a binary file that also holds one.
function sandbox() {
  const src = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rig-ref-src-')))
  git(src, 'init', '-q', '-b', 'main')
  fs.writeFileSync(path.join(src, 'a.txt'), `cache at ${home}/.cache and repo at ${src}/x`)
  const bin = Buffer.from([0, 1, 2, ...Buffer.from(src)])
  fs.writeFileSync(path.join(src, 'b.bin'), bin)
  git(src, 'add', '-A')
  git(src, 'commit', '-q', '-m', 'first')
  const to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rig-ref-to-')), 'ref')
  return { src, to, bin }
}
const readme = referenceReadme({ version: '0.11.1', sha: 'abc1234', change: 'remove-item' })
const exported = () => { const s = sandbox(); return { ...s, r: exportReference({ from: s.src, to: s.to, replace: [[s.src, '<repo>'], [home, '~']], readme }) } }

test('the export keeps the history and adds one commit', () => {
  const { src, to } = exported()
  assert.equal(Number(git(to, 'rev-list', '--count', 'HEAD')), Number(git(src, 'rev-list', '--count', 'HEAD')) + 1)
})

test('no local path is left in a tracked text file', () => {
  const { to, r } = exported()
  assert.equal(fs.readFileSync(path.join(to, 'a.txt'), 'utf8'), 'cache at ~/.cache and repo at <repo>/x')
  assert.deepEqual(r.rewritten, ['a.txt'])
})

test('a binary file is left byte for byte', () => {
  const { to, bin } = exported()
  assert.deepEqual(fs.readFileSync(path.join(to, 'b.bin')), bin)
})

test('the export has no origin', () => {
  const { to } = exported()
  assert.equal(git(to, 'remote'), '')
})

test('REFERENCE.md names the version and the change\'s artefacts', () => {
  const { to } = exported()
  const md = fs.readFileSync(path.join(to, 'REFERENCE.md'), 'utf8')
  for (const want of ['0.11.1', 'abc1234', '.rig/changes/remove-item/', '--reference', 'hooks install']) assert.ok(md.includes(want), want)
})

test('a non-empty target is refused', () => {
  const { src, to } = sandbox()
  fs.mkdirSync(to)
  fs.writeFileSync(path.join(to, 'keep.txt'), 'mine')
  assert.throws(() => exportReference({ from: src, to, replace: [], readme }), /is not empty/)
  assert.deepEqual(fs.readdirSync(to), ['keep.txt'])
})
