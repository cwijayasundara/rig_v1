// Parity from the person's document to the merged code (2026-12-16): a 180-requirement BRD must stay one sprint with nothing lost on the way.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo, sdlc, write, gitIn } from './testkit.ts'
import { chartParts } from './chart.ts'

const SP = '.rig/product/sprints/sprint-1'
const intent = (b: string): string => `---\nsprint: 1\nprd: [FR-1]\ndepends: []\nestimate_days: 1\nkind: internal\n---\n# i\n\n## Behaviours\n${b}\n\n## Open questions\nnone\n`
const CASES = (rows: string[]): string => `# cases\n\n| ID | Requirement | Intent | Behaviour | Level | Data | Expected |\n|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`
function chart(): string {
  const repo = makeRepo(); sdlc(repo, ['init'])
  write(repo, `${SP}/source.md`, 'A note holds at most 80 characters.\n\nIds are never reused.\n\nWe use a spreadsheet today.\n')
  write(repo, `${SP}/prd.md`, '# PRD\n\n## Functional requirements\n\n### FR-1: Notes\n\nNeed: notes\nPriority: must\n\n- AC-1.1: WHEN a note is over 80 characters THE SYSTEM SHALL refuse it\n\n## Data rules\n\n- DR-1: Ids are never reused.\n')
  write(repo, `${SP}/conversion.md`, '- AC-1.1 source.md:1 "A note holds at most 80 characters."\n- DR-1 source.md:3 "Ids are never reused."\n- context source.md:5 "We use a spreadsheet today." — background\n')
  write(repo, `${SP}/requirements.md`, '- AC-1.1 [rule] prd.md:10 "WHEN a note is over 80 characters THE SYSTEM SHALL refuse it"\n- DR-1 [rule] prd.md:14 "Ids are never reused."\n')
  write(repo, `${SP}/intents/notes.md`, intent('- B1 (FR-1, AC-1.1): refuses a note over 80 characters\n- B2 (FR-1, DR-1): never reuses an id'))
  write(repo, `${SP}/testplan/cases.md`, CASES(['| TC-1 | FR-1, AC-1.1, DR-1 | notes | B1 | unit | 81 chars | refused |']))
  return repo
}
const trace = (repo: string, ...a: string[]) => sdlc(repo, ['chart', 'trace', '1', ...a])
const ship = (repo: string): void => { write(repo, 'src/notes.ts', 'export const max = 80\n'); write(repo, '.rig/changes/notes/pr.md', '---\nstate: open\n---\nnotes\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'feat: notes') }

test('chart trace names the first missing link of each requirement and is NOT MET until the code is merged with a test', () => {
  const repo = chart(), before = trace(repo)
  assert.equal(before.code, 1)
  assert.match(before.stdout, /✗ AC-1\.1 \(source\.md:1\) → notes#B1 → TC-1 → - → -: not merged: notes/)
  assert.match(before.stdout.trim(), /chart-1 parity: NOT MET \(0 of 2 requirements/)
  ship(repo)
  assert.match(trace(repo).stdout, /AC-1\.1 [^\n]*src\/notes\.ts: merged, but no test names it/)
  write(repo, 'tests/notes.test.ts', "test('AC-1.1 refuses 81 characters', () => {})\n")
  const after = trace(repo, '--all')
  assert.equal(after.code, 0, after.stdout + after.stderr)
  assert.match(after.stdout, /✓ DR-1 \(source\.md:3\) → notes#B2 → TC-1 → tests\/notes\.test\.ts → src\/notes\.ts/, 'a data rule is proved through the criterion of its case')
  assert.match(after.stdout, /context, not as a rule: 1\n  source\.md:5 "We use a spreadsheet today\." — background/)
  assert.match(after.stdout.trim(), /chart-1 parity: MET \(2 of 2/)
})

test('chart trace: a source line nothing maps, and a rule no behaviour cites, are named as lost', () => {
  const repo = chart()
  write(repo, `${SP}/conversion.md`, '- AC-1.1 source.md:1 "A note holds at most 80 characters."\n- context source.md:5 "We use a spreadsheet today." — background\n')
  write(repo, `${SP}/intents/notes.md`, intent('- B1 (FR-1, AC-1.1): refuses a note over 80 characters'))
  const r = trace(repo)
  assert.match(r.stdout, /lost in conversion: source\.md:3 says "Ids are never reused"/)
  assert.match(r.stdout, /✗ DR-1[^\n]*no behaviour cites it/)
  assert.match(r.stdout, /1 source line\(s\) lost\)$/m)
})

test('chart size: tier L is one chart worked in parts that hold every requirement once, at any size', () => {
  const ledger = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `AC-${Math.floor(i / 6) + 1}.${(i % 6) + 1}`, kind: 'rule' }))
  for (const n of [61, 180, 5000]) {
    const parts = chartParts([...ledger(n), { id: 'DR-1', kind: 'rule' }, { id: 'NFR-1.1', kind: 'rule' }, { id: 'G-1', kind: 'context' }]), ids = parts.flatMap(p => p.ids)
    assert.equal(parts.reduce((s, p) => s + p.rows, 0), n + 2)
    assert.ok(parts.every(p => p.rows <= 40), 'no part grows with the PRD')
    assert.equal(new Set(ids).size, ids.length); assert.ok(ids.includes('NFR-1') && ids.includes('DR-1') && !ids.includes('G-1'))
  }
  assert.deepEqual(chartParts(Array.from({ length: 55 }, (_, i) => ({ id: `AC-1.${i + 1}`, kind: 'rule' }))), [{ ids: ['FR-1'], rows: 55 }], 'an FR is never split')
  const repo = makeRepo(); sdlc(repo, ['init'])
  write(repo, `${SP}/prd.md`, '# PRD\n'); write(repo, `${SP}/requirements.md`, ledger(180).map(r => `- ${r.id} [rule] prd.md:1 "${r.id}"`).join('\n') + '\n')
  assert.match(sdlc(repo, ['chart', 'size', '1']).stdout, /^tier L[^\n]*\none chart, whole, worked in parts:\n  part 1 \(36 rows\): FR-1 FR-2 FR-3 FR-4 FR-5 FR-6\n/)
})
