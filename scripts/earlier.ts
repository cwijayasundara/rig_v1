// Earlier requirements behind a plan's files (design 2026-12-17): `chart trace` read backwards. A change in sprint 7 is told that a file it will
// edit carries a rule from sprint 2, and which tests prove it. Computed from git and the charts each time, so nothing is stored or goes stale.
// File level: a shared file lists every intent that touched it. A notice for the plan's author, never a gate.
import path from 'node:path'
import { CHANGES, read, exists, fail, git, checkSlug, out, type Args } from './core.ts'
import { planFiles, blastRadius } from './model.ts'
import { loadConfig } from './check.ts'
import { allIntents } from './chart.ts'
import { parseLedger } from './chartcheck.ts'
import { ledgerPath } from './product.ts'
import { isShipped } from './lifecycle.ts'
import { changeFiles, testsOfSprint } from './actrace.ts'
import { dependentsLines, outsideRadius } from './dependents.ts'

type Row = { file: string; sprint: number; intent: string; rules: { id: string; quote: string }[]; tests: string[] }
type Earlier = { touched: number; gone: number; rows: Row[] }
const MAX_ROWS = 20, MAX_IDS = 8

function earlierRules(slug: string): Earlier {
  const listed = planFiles(read(path.join(CHANGES, slug, 'plan.md'))), names = listed.length ? listed : blastRadius(read(path.join(CHANGES, slug, 'spec.md'))) ?? []
  const tracked = (git(['-c', 'core.quotePath=false', 'ls-files']) ?? '').split('\n').filter(f => f && !/^\.(rig|claude)\//.test(f)), onDisk = new Set(tracked)
  const touched = names.length ? tracked.filter(f => !outsideRadius([{ file: f, via: f }], names).length) : []
  const before = touched.length ? allIntents().filter(i => i.slug !== slug && isShipped(i.slug)) : []
  if (!before.length) return { touched: touched.length, gone: 0, rows: [] }
  const files = changeFiles(), naming = testsOfSprint(loadConfig().registry.paths)
  const rows = before.flatMap((i): Row[] => {
    const mine = touched.filter(f => files.get(i.slug)?.has(f))
    if (!mine.length) return []
    const ledger = exists(ledgerPath(i.sprint)) ? parseLedger(read(ledgerPath(i.sprint))) : []
    const cited = [...new Set(i.behaviours.flatMap(b => (b.rules.length ? b.rules : b.reqs)))]
    const rules = cited.map(id => ({ id, quote: ledger.find(r => r.id === id || r.alias === id)?.quote ?? '' })), tests = [...new Set(cited.flatMap(id => naming(id, i.sprint)))]
    return mine.map(file => ({ file, sprint: i.sprint, intent: i.slug, rules, tests }))
  })
  const gone = new Set(before.flatMap(i => [...(files.get(i.slug) ?? [])]).filter(f => !onDisk.has(f)))
  return { touched: touched.length, gone: gone.size, rows: rows.sort((a, b) => (a.file === b.file ? a.sprint - b.sprint : a.file < b.file ? -1 : 1)) }
}

const some = (xs: string[]): string => xs.slice(0, MAX_IDS).join(', ') + (xs.length > MAX_IDS ? ` +${xs.length - MAX_IDS}` : '')
export function earlierLines(slug: string): string[] {
  const { touched, gone, rows } = earlierRules(slug)
  const moved = gone ? [`${gone} file(s) an earlier change touched have since moved or gone: the rules they carried are not listed here.`] : []
  if (!rows.length) return moved
  return [
    `earlier requirements: ${new Set(rows.map(r => r.file)).size} of the ${touched} existing file(s) this change touches carry rules from earlier intents. Keep them true; the wording is in each sprint's requirements.md.`,
    ...rows.slice(0, MAX_ROWS).map(r => `- ${r.file}: sprint ${r.sprint} ${r.intent} (${some(r.rules.map(x => x.id))}); tests: ${r.tests.length ? some(r.tests) : 'none names them'}`),
    ...(rows.length > MAX_ROWS ? [`${rows.length - MAX_ROWS} more row(s): dependents ${slug} --json`] : []), ...moved]
}

export function cmdDependents(args: Args): void {
  const slug = args.pos[0] ? checkSlug(args.pos[0]) : ''
  if (!slug || !exists(path.join(CHANGES, slug))) return fail('usage: dependents <slug> [--json]')
  if (args.opt.json) return out(JSON.stringify(earlierRules(slug), null, 2))
  const lines = dependentsLines(slug)
  out([...(lines.length ? lines : [`dependents: no file of ${slug}'s blast radius exists yet, so nothing imports it`]), ...earlierLines(slug)].join('\n'))
}
