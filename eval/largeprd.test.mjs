import test from 'node:test'
import assert from 'node:assert/strict'
import { largePrd } from './lib/largeprd.mjs'
import { scoreChart } from './chart.mjs'

const ideal = key => {
  const criteria = key.rules.map((r, i) => ({ id: `AC-${Math.floor(i / 6) + 1}.${(i % 6) + 1}`, text: r.quote }))
  const intents = key.requirements.map((fr, f) => ({ slug: fr.toLowerCase(), prd: [fr], estimateDays: 1, kind: 'internal', failures: [], design: 1, behaviours: criteria.slice(f * 6, f * 6 + 6).map((c, b) => ({ id: `B${b + 1}`, reqs: [fr], rules: [c.id], text: c.text })) }))
  return { intents, conversion: { criteria, map: key.rules.map((r, i) => ({ ids: [criteria[i].id], quote: r.quote })) } }
}

test('the large BRD has the number of rules asked for, each in the text once with a number of its own', () => {
  for (const n of [1, 180, 1000]) {
    const k = largePrd(n)
    assert.equal(k.rules.length, n)
    assert.equal(new Set(k.rules.map(r => r.mustKeep[0])).size, n)
    for (const r of k.rules) assert.equal(k.text.split(r.quote).length, 2, r.quote)
  }
})

test('a faithful chart of 180 rules scores 1; a rule dropped in conversion, uncited, or loosened in its behaviour is named in lost', () => {
  const key = largePrd(180), score = f => { const c = ideal(key); f?.(c); return scoreChart(key, [], c.intents, [], c.conversion) }
  const ok = score()
  assert.deepEqual([ok.recall, ok.rulesQuoted, ok.rulesCited, ok.constraintsKept, ok.constraintsInIntents, ok.lost], [1, 1, 1, 1, 1, []])
  assert.deepEqual(score(c => { c.conversion.map.splice(100, 1) }).lost, [key.rules[100].quote])
  assert.deepEqual(score(c => { c.intents[3].behaviours.splice(2, 1) }).lost, [key.rules[20].quote])
  const loose = score(c => { c.intents[0].behaviours[0].text = 'notes have a length limit' })
  assert.deepEqual([loose.lost, loose.constraintsKept, loose.constraintsInIntents], [[key.rules[0].quote], 1, 179 / 180])
})
