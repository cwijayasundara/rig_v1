// `chart trace <N>`: parity between the person's document and the merged code. One chain per requirement: its source.md line, the
// behaviours that cite it, the cases and the test files that name it, and the code files of the intents that built it. The first
// missing link is the gap, so a requirement lost anywhere between the BRD and the trunk is named, whatever the size of the list.
import path from 'node:path'
import { read, exists, out, git } from './core.ts'
import { loadConfig } from './check.ts'
import { intentsOf } from './chart.ts'
import { isShipped } from './lifecycle.ts'
import { testsNaming } from './actrace.ts'
import { parseCases, parseLedger } from './chartcheck.ts'
import { parseMap, conversionProblems } from './prdformat.ts'
import { prdPath, sourcePath, conversionPath, ledgerPath, testplanDir } from './product.ts'

export type TraceRow = { id: string; source: number[]; quote: string; behaviours: string[]; cases: string[]; tests: string[]; code: string[]; gap: string | null }
export type Trace = { rows: TraceRow[]; lost: string[]; context: { line: number; quote: string; reason: string }[]; deferred: string[] }

// The files the commits of a change touched: its record and its code are committed together, so the link needs no upkeep by hand.
const codeOf = (slug: string): string[] => [...new Set((git(['log', '--full-diff', '--name-only', '--format=', '--', `.rig/changes/${slug}`]) ?? '').split('\n').filter(f => f && !/^\.(rig|claude)\//.test(f)))].sort()

export function traceOf(n: number): Trace {
  const intents = intentsOf(n), cases = parseCases(read(path.join(testplanDir(n), 'cases.md'))), ledger = exists(ledgerPath(n)) ? parseLedger(read(ledgerPath(n))) : []
  const converted = exists(sourcePath(n)) && exists(conversionPath(n)), map = converted ? parseMap(read(conversionPath(n))) : []
  const naming = testsNaming(loadConfig().registry.paths)
  const shipped = new Map(intents.map(i => [i.slug, isShipped(i.slug)])), code = new Map(intents.map(i => [i.slug, shipped.get(i.slug) ? codeOf(i.slug) : []]))
  const rows = ledger.filter(r => r.kind === 'rule' || r.kind === 'answer').map((r): TraceRow => {
    const ids = [r.id, ...(r.alias ? [r.alias] : [])], has = (x: { reqs: string[]; rules: string[] }): boolean => ids.some(id => x.rules.includes(id) || x.reqs.includes(id))
    const mine = intents.filter(i => i.behaviours.some(has)), proving = cases.filter(has), inCases = proving.map(c => c.id)
    // A data rule or NFR is often proved by an acceptance criterion's case, or by a sensor its behaviour cites, not by a test of its own name.
    const direct = ids.flatMap(naming), viaCase = /^AC-/.test(r.id) || direct.length ? [] : proving.flatMap(c => c.rules.filter(id => /^AC-/.test(id))).flatMap(naming)
    const sensors = mine.flatMap(i => i.behaviours.filter(has)).flatMap(b => /\[sensor:\s*([^\]]+)\]/.exec(b.text)?.[1] ?? []).map(s => `sensor:${s.trim()}`)
    const tests = [...new Set([...direct, ...viaCase, ...sensors])]
    const waiting = mine.filter(i => !shipped.get(i.slug)).map(i => i.slug)
    const gap = !mine.length ? 'no behaviour cites it' : !inCases.length ? 'no test case' : waiting.length ? `not merged: ${waiting.join(', ')}`
      : !tests.length ? 'merged, but no test names it or an acceptance criterion of its case' : null
    return { id: r.id, source: map.filter(m => ids.some(id => m.ids.includes(id))).map(m => m.line), quote: r.quote, behaviours: mine.flatMap(i => i.behaviours.filter(has).map(b => `${i.slug}#${b.id}`)), cases: inCases, tests, code: [...new Set(mine.flatMap(i => code.get(i.slug) ?? []))].filter(f => !tests.includes(f)), gap }
  })
  return {
    rows, deferred: ledger.filter(r => r.kind === 'out-of-scope').map(r => `${r.id} (${r.when}, decided by ${r.by})`),
    lost: converted ? conversionProblems({ source: read(sourcePath(n)), prd: read(prdPath(n)), map: read(conversionPath(n)) }).filter(f => f.rule === 'map-unquoted').map(f => f.message) : [],
    context: map.filter(m => m.context).map(({ line, quote, reason }) => ({ line, quote, reason })),
  }
}

const some = (xs: string[], k = 4): string => (xs.length ? xs.slice(0, k).join(' ') + (xs.length > k ? ` +${xs.length - k}` : '') : '-')
export function chartTrace(n: number, opt: Record<string, string | true>): void {
  const t = traceOf(n), open = t.rows.filter(r => r.gap), met = t.rows.length > 0 && !open.length && !t.lost.length
  if (!met) process.exitCode = 1
  if (opt.json) return out(JSON.stringify({ ...t, met }, null, 2))
  const line = (r: TraceRow): string => `  ${r.gap ? '✗' : '✓'} ${r.id}${r.source.length ? ` (source.md:${r.source.join(',')})` : ''} → ${some(r.behaviours)} → ${some(r.cases)} → ${some(r.tests)} → ${some(r.code)}${r.gap ? `: ${r.gap}` : ''}`
  out([
    `requirement → behaviour → case → test → code${opt.all ? '' : ' (open ones only; --all for every row, --json for the quotes)'}`,
    ...t.lost.map(l => `  ✗ lost in conversion: ${l}`), ...(opt.all ? t.rows : open).map(line),
    `deferred by a person: ${t.deferred.length}${t.deferred.length ? `: ${t.deferred.join('; ')}` : ''}`,
    `source lines read as context, not as a rule: ${t.context.length}${opt.all ? t.context.map(c => `\n  source.md:${c.line} "${c.quote}" — ${c.reason}`).join('') : ''}`,
    `chart-${n} parity: ${met ? 'MET' : 'NOT MET'} (${t.rows.length - open.length} of ${t.rows.length} requirements merged with a test or sensor behind them${t.lost.length ? `, ${t.lost.length} source line(s) lost` : ''})`,
  ].join('\n'))
}
