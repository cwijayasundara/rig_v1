// The harness obeys its own limits (v0.4 spec §12): scripts ≤ 500 lines, mod files ≤ 300, skills and guides ≤ 60.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const count = (f: string): number => fs.readFileSync(f, 'utf8').replace(/\n$/, '').split('\n').length
const filesIn = (dir: string, keep: (name: string) => boolean): string[] =>
  fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir)).filter(keep).map(n => path.join(ROOT, dir, n)) : []

const LIMITS: [string, string[], number][] = [
  ['script', filesIn('scripts', n => n.endsWith('.ts') && !n.endsWith('.spec.ts') && n !== 'testkit.ts'), 500],
  ['mod file', filesIn('hooks', n => /\.tsx?$/.test(n)), 300],
  ['skill', filesIn('skills', () => true).map(d => path.join(d, 'SKILL.md')).filter(fs.existsSync), 60],
  ['guide', filesIn('guides', n => n.endsWith('.md')), 60],
]

for (const [kind, files, max] of LIMITS) {
  test(`every ${kind} is at most ${max} lines`, () => {
    const over = files.filter(f => count(f) > max).map(f => `${path.relative(ROOT, f)} (${count(f)})`)
    assert.deepEqual(over, [], `${kind}s over ${max} lines`)
  })
}

const isFile = (f: string): boolean => fs.statSync(f).isFile()
const CAPPED = [
  ...filesIn('scripts', n => n.endsWith('.ts') && !n.endsWith('.spec.ts') && n !== 'testkit.ts'),
  ...filesIn('hooks', () => true),
  ...filesIn('skills', () => true).map(d => path.join(d, 'SKILL.md')).filter(fs.existsSync),
  ...filesIn('agents', n => n.endsWith('.md')),
  ...filesIn('guides', n => n.endsWith('.md')),
  ...filesIn('templates', () => true),
  ...filesIn('workflows', n => n.endsWith('.js')),
  ...filesIn('.github/workflows', () => true),
  ...filesIn('.claude-plugin', n => n.endsWith('.json')),
  path.join(ROOT, 'package.json'),
].filter(isFile)

// Cap raised from 6000 to 7000 by the maintainer on 2026-10-21 for Phase 1 (arch made 6 230), then to 8000 the same day for 1.2, 1.3, 1.4 and 1.6; raised to 8100 by the maintainer on 2026-10-25 for the generated PR body (prbody.ts); raised to 10000 by the maintainer on 2026-10-26 for the sprint implementation plan; raised to 11000 by the maintainer on 2026-10-29 for the sprint-1 run fixes (carry.ts, Opus evaluation of every Sonnet output); raised to 11300 by the maintainer on 2026-11-07 for the intent map (intentmap.ts, intentmapio.ts); raised to 12000 by the maintainer on 2026-11-08 for the intent map incorporations (adjudication, ledger-backed results, per-clause mutants); raised to 12600 by the maintainer on 2026-11-12 for the three-gates work C2-C4 (frozen tests, hidden acceptance cases, mutation score); raised to 15000 by the maintainer on 2026-11-12 for the three-gates work C4-C6 (mutation score fixes, approval summary, review audits); raised to 15000 by the maintainer on 2026-11-14 for the 2026-11-14 proposals (W1 onward); raised to 15400 by the maintainer on 2026-12-13 for the independent-review fixes (implementation-plan-a14b676 items 1, 4 and 5); raised to 16000 by the maintainer on 2026-12-18 for the per-stage report (CI time and rerun stats in report.ts); raise it again only by asking.
test('the harness is at most 16000 lines (tests and docs excluded)', () => {
  const total = CAPPED.reduce((n, f) => n + count(f), 0)
  assert.ok(total <= 16000, `harness is ${total} lines`)
})

// Line counts alone let code pack long lines and skills pack long paragraphs, and skill bytes are what a session pays on every load.
// These ceilings are today's maxima (2026-11-14, rounded up): they stop growth, they do not yet shrink anything. Lower them as files are split; raise them only by asking.
const bytes = (f: string): number => fs.statSync(f).size
const longest = (f: string): number => Math.max(...fs.readFileSync(f, 'utf8').split('\n').map(l => l.length))
const SCRIPTS = LIMITS[0]![1]
const SKILLS = LIMITS[2]![1]

test('every script is at most 45000 bytes and has no line over 1600 characters', () => {
  const over = SCRIPTS.filter(f => bytes(f) > 45000 || longest(f) > 1600).map(f => `${path.relative(ROOT, f)} (${bytes(f)} bytes, longest line ${longest(f)})`)
  assert.deepEqual(over, [], 'scripts over the byte or line-length cap')
})

// Skill cap raised from 22000 to 23000 bytes, and the total from 103000 to 104000, by the maintainer on 2026-11-23 for the chart's marker self-heal rule.
test('every skill is at most 23000 bytes with no line over 3800 characters, and the skills total at most 104000 bytes', () => {
  const over = SKILLS.filter(f => bytes(f) > 23000 || longest(f) > 3800).map(f => `${path.relative(ROOT, f)} (${bytes(f)} bytes, longest line ${longest(f)})`)
  assert.deepEqual(over, [], 'skills over the byte or line-length cap')
  const total = SKILLS.reduce((n, f) => n + bytes(f), 0)
  assert.ok(total <= 104000, `skills total ${total} bytes`)
})
