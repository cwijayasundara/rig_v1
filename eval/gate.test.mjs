import test from 'node:test'
import assert from 'node:assert/strict'
import { gate, fraction } from './gate.mjs'

const rows = (arm, flags, usd = 0.5) => flags.map((accepted, i) => ({ arm, run: i + 1, accepted, usd }))
const BASE = { links: { 'haiku-rig': { minRuns: 3, minAcceptedRate: 0.6, maxUsdPerAccepted: 1.0 }, 'haiku-bare': { minRuns: 3, minAcceptedRate: 0.6 } } }

test('an arm at or above its baseline passes, and the gate says what each arm did', () => {
  const r = gate([...rows('haiku-rig', [true, true, false]), ...rows('haiku-bare', [true, true, true], 0.03)], BASE, 'links')
  assert.equal(r.pass, true)
  assert.match(r.lines.join('\n'), /haiku-rig: 2\/3 accepted, \$0\.75 per accepted/)
})

test('a drop below the baseline, a cost blow-up, too few runs and a missing arm each fail', () => {
  assert.match(gate(rows('haiku-rig', [true, false, false]).concat(rows('haiku-bare', [true, true, true])), BASE, 'links').failures.join(), /haiku-rig: accepted 1\/3, below the baseline 60%/)
  assert.match(gate(rows('haiku-rig', [true, true, true], 2).concat(rows('haiku-bare', [true, true, true])), BASE, 'links').failures.join(), /\$2\.00 per accepted, over the baseline \$1\.00/)
  assert.match(gate(rows('haiku-rig', [true, true]).concat(rows('haiku-bare', [true, true, true])), BASE, 'links').failures.join(), /2 run\(s\), the baseline needs 3; this proves nothing/)
  assert.match(gate(rows('haiku-bare', [true, true, true]), BASE, 'links').failures.join(), /haiku-rig: has a baseline but no results in this run/)
  assert.match(gate(rows('haiku-rig', [false, false, false]).concat(rows('haiku-bare', [true, true, true])), BASE, 'links').failures.join(), /nothing accepted/)
})

test('an arm with no baseline is listed as not enforced and never counts as a pass of its own', () => {
  const r = gate(rows('opus-bare', [true, true, true]), {}, 'links')
  assert.deepEqual(r.unenforced, ['opus-bare'])
  assert.equal(r.pass, true, 'nothing to fail against')
  assert.deepEqual(r.failures, [])
})

test('failed runs are left out, not counted as misses', () => {
  const r = gate([...rows('haiku-bare', [true, true, true]), { arm: 'haiku-bare', run: 4, failed: true }], { links: { 'haiku-bare': { minRuns: 3, minAcceptedRate: 1 } } }, 'links')
  assert.equal(r.pass, true)
})

// The runner marks a run the machine slept through `infra` (eval/run.mjs) and never `failed`: the gate counted those as misses.
test('a run the runner marked infra is not scored, and the gate says how many it left out', () => {
  const r = gate([...rows('haiku-bare', [true, true, true]), { arm: 'haiku-bare', run: 4, accepted: false, infra: 'sleep', usd: 3 }], { links: { 'haiku-bare': { minRuns: 3, minAcceptedRate: 1, maxUsdPerAccepted: 0.6 } } }, 'links')
  assert.equal(r.pass, true, r.failures.join())
  assert.match(r.lines[0], /haiku-bare: 3\/3 accepted, \$0\.50 per accepted, 1 invalid run\(s\) not scored/)
})

test('2 of 3 accepted meets a "2/3" baseline exactly, and 1 of 3 does not', () => {
  const base = { links: { 'haiku-rig': { minRuns: 3, minAcceptedRate: '2/3' } } }
  assert.deepEqual(gate(rows('haiku-rig', [true, true, false]), base, 'links').failures, [])
  assert.match(gate(rows('haiku-rig', [true, false, false]), base, 'links').failures.join(), /accepted 1\/3, below the baseline 2\/3/)
  assert.deepEqual(fraction('2/3'), [2, 3])
  assert.throws(() => fraction('two thirds'), /not a number or a fraction/)
})

test('rows of another variant are ignored, and a row read twice counts once', () => {
  const base = { hard: { 'sonnet-rig': { minRuns: 3, minAcceptedRate: '2/3' } } }
  const hard = rows('sonnet-rig', [true, true, false]).map(r => ({ ...r, variant: 'hard', at: `t${r.run}` }))
  const other = rows('sonnet-rig', [false, false, false]).map(r => ({ ...r, variant: 'links', run: r.run + 10 }))
  const r = gate([...hard, ...other, hard[2]], base, 'hard')
  assert.deepEqual(r.failures, [])
  assert.match(r.lines[0], /sonnet-rig: 2\/3 accepted/)
})

// The nightly runs `--variant hard --arms sonnet-bare,sonnet-rig-on` against the committed baseline: if either arm loses its entry the gate
// goes back to "not enforced" and says nothing is wrong.
test('the committed baseline enforces both arms the nightly eval runs, and the recorded hard runs pass it', async () => {
  const fs = await import('node:fs')
  const baseline = JSON.parse(fs.readFileSync(new URL('./baseline.json', import.meta.url), 'utf8'))
  const nightly = fs.readFileSync(new URL('../.github/workflows/eval.yml', import.meta.url), 'utf8')
  const arms = /--arms (\S+)/.exec(nightly)?.[1]?.split(',') ?? []
  assert.deepEqual(arms.sort(), ['sonnet-bare', 'sonnet-rig-on'])
  for (const a of arms) assert.ok(baseline.hard?.[a]?.minRuns >= 3 && fraction(baseline.hard[a].minAcceptedRate)[0] > 0, `${a} has no enforced baseline`)
  const read = f => fs.readFileSync(new URL(`./results/${f}`, import.meta.url), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  const recorded = ['2026-12-09-unhobble-hard.jsonl', '2026-12-09-unhobble-hard-r23.jsonl'].flatMap(read).filter(r => arms.includes(r.arm))
  const r = gate(recorded, baseline, 'hard')
  assert.deepEqual([r.unenforced, r.failures], [[], []])
})
