// The programme roadmap (spec 2026-12-15-roadmap-design): a BRD is planned across sprints and units, and only a named person defers a rule.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { parseRoadmap, roadmapProblems, sliceText } from './roadmap.ts'
import { ledgerProblems } from './chartcheck.ts'

const SOURCE = '# BRD\n\n- Users sign in with a password.\n- Every audit entry keeps the actor.\n- Reports export to CSV.\n- The mobile app is built by the vendor.\n'
const UNITS = '## Units\n\n- auth: repo auth-service — sign in\n- audit: folder services/audit in the main repo — audit trail\n\n## Rows\n\n'
const ROWS = [
  '- R-1 source.md:3 "Users sign in with a password." unit=auth sprint=0',
  '- R-2 source.md:4 "Every audit entry keeps the actor." unit=audit sprint=1 depends=R-1',
  '- R-3 source.md:5 "Reports export to CSV." deferred: sprint 4, decided by Dana — reporting comes last',
  '- R-4 source.md:6 "The mobile app is built by the vendor." external: Acme mobile team',
].join('\n')
const ROADMAP = UNITS + ROWS + '\n'
const rules = (roadmap: string, source = SOURCE): string[] => roadmapProblems({ source, roadmap }).filter(f => f.severity === 'block').map(f => f.rule).sort()
const tmp = (): string => fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-'))

test('a roadmap that accounts for every BRD line has no blocking finding', () => {
  assert.deepEqual(rules(ROADMAP), [])
  const m = parseRoadmap(ROADMAP)
  assert.deepEqual([...m.units.keys()], ['auth', 'audit'])
  assert.deepEqual(m.rows.map(r => [r.id, r.kind]), [['R-1', 'planned'], ['R-2', 'planned'], ['R-3', 'deferred'], ['R-4', 'external']])
})

test('a BRD line no row quotes is roadmap-unquoted, so nothing is dropped silently', () => {
  assert.deepEqual(rules(ROADMAP.replace(/- R-3 .*\n/, '')), ['roadmap-unquoted'])
})

test('a row that misquotes the BRD, or points at the wrong line, is roadmap-misquote', () => {
  assert.deepEqual(rules(ROADMAP.replace('Reports export to CSV.', 'Reports export to PDF.')).includes('roadmap-misquote'), true)
  assert.deepEqual(rules(ROADMAP.replace('source.md:3', 'source.md:30')).includes('roadmap-misquote'), true)
})

test('a requirement with no unit or no sprint is roadmap-unassigned; an unlisted unit is roadmap-unit-unknown', () => {
  assert.deepEqual(rules(ROADMAP.replace(' unit=auth sprint=0', ' unit=auth')), ['roadmap-unassigned'])
  assert.deepEqual(rules(ROADMAP.replace('unit=auth', 'unit=billing')), ['roadmap-unit-unknown'])
})

test('a deferral needs a named person: none, or the agent, is roadmap-deferred-unnamed', () => {
  assert.deepEqual(rules(ROADMAP.replace(', decided by Dana', '')), ['roadmap-deferred-unnamed'])
  assert.deepEqual(rules(ROADMAP.replace('decided by Dana', 'decided by the agent')), ['roadmap-deferred-unnamed'])
  assert.deepEqual(rules(ROADMAP.replace('external: Acme mobile team', 'external:')), ['roadmap-external-unowned'])
})

test('a slice too large and a dependency on a later sprint are reports, never blocks: there is no upper limit', () => {
  const later = ROADMAP.replace('unit=auth sprint=0', 'unit=auth sprint=3')
  const found = roadmapProblems({ source: SOURCE, roadmap: later })
  assert.deepEqual(found.filter(f => f.severity === 'block'), [])
  assert.deepEqual(found.map(f => f.rule), ['roadmap-depends-later'])
  const many = Array.from({ length: 50 }, (_, i) => `- every rule ${i} is kept.`).join('\n')
  const rows = Array.from({ length: 50 }, (_, i) => `- R-${i + 1} source.md:${i + 3} "every rule ${i} is kept." unit=auth sprint=0`).join('\n')
  const big = roadmapProblems({ source: `# BRD\n\n${many}\n`, roadmap: `## Units\n\n- auth: repo a — x\n\n## Rows\n\n${rows}\n` })
  assert.deepEqual(big.map(f => [f.rule, f.severity]), [['roadmap-slice-large', 'report']])
})

// fail() exits the process, so the refusals run the real command in a throwaway project.
const SDLC_TS = path.resolve(import.meta.dirname, 'sdlc.ts')
const project = (roadmap = ROADMAP): string => { const p = tmp(); const d = path.join(p, '.rig/product/roadmap'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'source.md'), SOURCE); fs.writeFileSync(path.join(d, 'roadmap.md'), roadmap); return p }
const sdlc = (p: string, args: string[], human = false): { code: number | null; text: string } => {
  const r = spawnSync('node', ['--disable-warning=ExperimentalWarning', SDLC_TS, ...args], { cwd: p, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: p, ...(human ? { SDLC_HUMAN: '1' } : {}) } })
  return { code: r.status, text: r.stdout + r.stderr }
}

test('the approval goes stale on any edit, and a slice is refused before approval', () => {
  const p = project()
  const refused = sdlc(p, ['roadmap', 'slice', 'auth', '0'])
  assert.notEqual(refused.code, 0)
  assert.match(refused.text, /unapproved/)
  assert.equal(sdlc(p, ['approve', 'roadmap', '--by', 'Dana']).code === 0, false) // not a person: SDLC_HUMAN is unset
  const ok = sdlc(p, ['approve', 'roadmap', '--by', 'Dana'], true)
  assert.equal(ok.code, 0, ok.text)
  assert.equal(sdlc(p, ['roadmap', 'status']).text.trim(), 'approved')
  const slice = sdlc(p, ['roadmap', 'slice', 'auth', '0'])
  assert.equal(slice.code, 0, slice.text)
  assert.match(fs.readFileSync(path.join(p, '.rig/product/roadmap/slices/auth-sprint-0.md'), 'utf8'), /R-1 \(source\.md:3\): Users sign in/)
  fs.appendFileSync(path.join(p, '.rig/product/roadmap/roadmap.md'), '\n')
  assert.equal(sdlc(p, ['roadmap', 'status']).text.trim(), 'stale')
  assert.notEqual(sdlc(p, ['roadmap', 'slice', 'auth', '0']).code, 0)
})

test('a roadmap with a blocking finding cannot be approved', () => {
  const p = project(ROADMAP.replace(/- R-3 .*\n/, ''))
  const r = sdlc(p, ['approve', 'roadmap', '--by', 'Dana'], true)
  assert.notEqual(r.code, 0)
  assert.match(r.text, /roadmap-unquoted/)
  assert.equal(sdlc(p, ['roadmap', 'status']).text.trim(), 'unapproved')
})

test('a slice holds one unit\'s sprint verbatim, with its roadmap ids, and names what is owned elsewhere', () => {
  const t = sliceText(parseRoadmap(ROADMAP), 'audit', 1, 'abc')
  assert.match(t, /- R-2 \(source\.md:4\): Every audit entry keeps the actor\./)
  assert.doesNotMatch(t, /R-1 \(source/)
  assert.match(t, /R-1: unit auth, sprint 0/)
  assert.match(t, /R-4: external, owned by Acme mobile team/)
})

test('chart: a deferral the agent decided is deferral-unbacked; a named person is not', () => {
  const ledger = (by: string): string => `# Requirements\n\n- FR-1.1 [out-of-scope: sprint 2, decided by ${by}] prd.md:5 "Users export reports." — later\n`
  const prd = '---\nsprint: 1\nengineers: 1\n---\n# PRD\n\n### FR-1: x\n\n- AC-1.1: Users export reports.\n'
  const f = (by: string): string[] => ledgerProblems({ prd, ledger: ledger(by), intents: [], cases: null, required: false }).map(x => x.rule)
  assert.ok(f('the agent').includes('deferral-unbacked'))
  assert.ok(!f('Dana').includes('deferral-unbacked'))
})
