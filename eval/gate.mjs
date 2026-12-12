// The regression gate (harness readiness 3.2): compare an eval run's results with a committed baseline and fail when an arm got worse.
// node eval/gate.mjs <results.jsonl...> [--baseline eval/baseline.json] [--variant links]
// baseline.json: { "<variant>": { "<arm>": { "minRuns": 3, "minAcceptedRate": "2/3", "maxUsdPerAccepted": 1.0 } } }. An arm with no baseline is
// listed as not enforced, never silently passed: a gate that checks nothing must say so (the same rule as an inert sensor).
// minAcceptedRate is a fraction ("2/3") or a number; a fraction compares exactly, so 2 of 3 meets "2/3" (0.67 would reject it).
import fs from 'node:fs'
import path from 'node:path'
import { readJsonl } from './lib/cli.mjs'

// [numerator, denominator] of a rate written "2/3" or as a number.
export function fraction(v) {
  if (typeof v === 'number') return [v, 1]
  const m = /^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/.exec(String(v))
  if (!m || Number(m[2]) === 0) throw new Error(`minAcceptedRate ${JSON.stringify(v)} is not a number or a fraction like "2/3"`)
  return [Number(m[1]), Number(m[2])]
}

export function gate(rows, baseline, variant = 'default') {
  const want = baseline?.[variant] ?? {}
  // Only this variant's rows (a row with no variant field predates it and is kept), each row once (a file passed twice).
  const seen = new Set()
  const mine = rows.filter(r => (r.variant ?? variant) === variant).filter(r => { const k = `${r.arm}|${r.run}|${r.at}`; if (seen.has(k)) return false; seen.add(k); return true })
  const arms = [...new Set(mine.map(r => r.arm))]
  const lines = [], failures = [], unenforced = []
  for (const arm of arms) {
    // An infrastructure failure (the runner's `infra`, e.g. the machine slept) measured the machine, not the arm: left out and said so.
    const invalid = mine.filter(r => r.arm === arm && (r.infra || r.failed)).length
    const rs = mine.filter(r => r.arm === arm && !r.infra && !r.failed)
    const b = want[arm]
    const accepted = rs.filter(r => r.accepted).length
    const usdPer = accepted ? rs.reduce((n, r) => n + (r.usd ?? 0), 0) / accepted : null
    lines.push(`${arm}: ${accepted}/${rs.length} accepted${usdPer === null ? '' : `, $${usdPer.toFixed(2)} per accepted`}${invalid ? `, ${invalid} invalid run(s) not scored` : ''}`)
    if (!b) { unenforced.push(arm); continue }
    if (rs.length < (b.minRuns ?? 1)) { failures.push(`${arm}: ${rs.length} run(s), the baseline needs ${b.minRuns}; this proves nothing`); continue }
    if (b.minAcceptedRate !== undefined) {
      const [num, den] = fraction(b.minAcceptedRate)
      if (accepted * den < num * rs.length) failures.push(`${arm}: accepted ${accepted}/${rs.length}, below the baseline ${typeof b.minAcceptedRate === 'number' ? `${Math.round(b.minAcceptedRate * 100)}%` : b.minAcceptedRate}`)
    }
    if (b.maxUsdPerAccepted !== undefined && (usdPer === null || usdPer > b.maxUsdPerAccepted)) failures.push(`${arm}: ${usdPer === null ? 'nothing accepted' : `$${usdPer.toFixed(2)} per accepted`}, over the baseline $${b.maxUsdPerAccepted.toFixed(2)}`)
  }
  for (const arm of Object.keys(want)) if (!arms.includes(arm)) failures.push(`${arm}: has a baseline but no results in this run`)
  return { lines, failures, unenforced, pass: !failures.length }
}

if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2)
  const opt = n => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null }
  const skip = new Set(['--baseline', opt('baseline'), '--variant', opt('variant')])
  const files = args.filter(a => !skip.has(a))
  const baselineFile = path.resolve(opt('baseline') ?? path.join(import.meta.dirname, 'baseline.json'))
  const baseline = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : {}
  const rows = files.flatMap(f => readJsonl(f))
  const r = gate(rows, baseline, opt('variant') ?? 'default')
  console.log([...r.lines, ...(r.unenforced.length ? [`not enforced (no baseline): ${r.unenforced.join(', ')}`] : []), ...r.failures.map(f => `REGRESSION ${f}`), r.pass ? 'gate: pass' : 'gate: FAIL'].join('\n'))
  process.exitCode = r.pass ? 0 : 1
}
