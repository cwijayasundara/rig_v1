// docs/QUICKSTART.md: a teammate's first hour on a repo their team owns (W8). It installs at project scope only, and the README links it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('every plugin install line in the quickstart is at project scope', () => {
  const lines = read('docs/QUICKSTART.md').split('\n').filter(l => /claude plugin (marketplace add|install)/.test(l))
  assert.ok(lines.length > 0)
  for (const l of lines) assert.match(l, /--scope project/, l)
})

test('the quickstart covers the first hour', () => {
  const q = read('docs/QUICKSTART.md')
  for (const want of ['/rig:init', 'rig-check', '/rig:start', '/rig:pr', 'CLAUDE_CODE_OAUTH_TOKEN', '--reference']) assert.ok(q.includes(want), want)
})

test('the README Install section links the quickstart', () => {
  const r = read('README.md')
  const start = r.indexOf('## Install')
  const install = r.slice(start, r.indexOf('\n## ', start + 1))
  assert.ok(install.includes('docs/QUICKSTART.md'))
})
