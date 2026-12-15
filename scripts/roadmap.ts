// The programme roadmap (spec 2026-12-15-roadmap-design): a BRD of any size is planned across sprints and units before any
// sprint is charted, so no requirement is dropped by the agent. Every BRD sentence, bullet and table row is quoted in
// roadmap.md as a planned requirement (unit and sprint), a deferral a named person decided, a requirement owned outside the
// programme, or context. A person approves it; a slice is one unit's requirements for one sprint, charted as a PRD.
import fs from 'node:fs'
import path from 'node:path'
import { sha, read, exists, out, fail, now, writeAtomic, readJson, ownerOrFail, skillRef, type Args } from './core.ts'
import { roadmapDir } from './product.ts'
import { normalise, prdBlocks, unquoted, AGENT_NAME, uncomment, type ChartFinding } from './chartcheck.ts'

export type RoadmapRow = { id: string; line: number; quote: string; kind: 'planned' | 'deferred' | 'external' | 'context'; unit: string; sprint: number | null; depends: string[]; when: string; by: string; owner: string; reason: string; at: number }
export type Roadmap = { units: Map<string, { where: string; scope: string }>; rows: RoadmapRow[]; bad: { at: number; text: string }[] }

const ROW = /^\s*[-*]\s+(R-\d+|context)\s+source\.md:(\d+)\s+"(.*?)"(?=\s+(?:unit=|deferred:|external:|[—–-]))\s+(.*)$/
const UNIT = /^\s*[-*]\s+([a-z0-9][\w.-]*)\s*:\s*(.+?)\s+[—–-]+\s+(.+)$/
const SLICE_REPORT = 40 // rows in one unit's sprint above which a person is told the slice may be too big to chart in one sitting

export function parseRoadmap(text: string): Roadmap {
  const r: Roadmap = { units: new Map(), rows: [], bad: [] }
  let h2 = ''
  uncomment(text.replace(/\r\n/g, '\n')).split('\n').forEach((l, i) => {
    const h = /^##\s+(.*)$/.exec(l)
    if (h) { h2 = h[1]!.trim().toLowerCase(); return }
    if (!/^\s*[-*]\s+\S/.test(l)) return
    if (h2 === 'units') { const u = UNIT.exec(l); if (u) r.units.set(u[1]!, { where: u[2]!, scope: u[3]! }); else r.bad.push({ at: i + 1, text: l.trim() }); return }
    const m = ROW.exec(l)
    if (!m) { r.bad.push({ at: i + 1, text: l.trim() }); return }
    const tail = m[4]!
    const row: RoadmapRow = { id: m[1]!, line: Number(m[2]), quote: m[3]!, kind: 'planned', unit: '', sprint: null, depends: [], when: '', by: '', owner: '', reason: '', at: i + 1 }
    const d = /^deferred:\s*(.*?)(?:,\s*decided by\s+(.*?))?(?:\s+[—–-]+\s+(.*))?$/.exec(tail)
    if (d) Object.assign(row, { kind: 'deferred', when: d[1] ?? '', by: d[2] ?? '', reason: d[3] ?? '' })
    else if (/^external:/.test(tail)) Object.assign(row, { kind: 'external', owner: tail.slice(9).trim() })
    else if (row.id === 'context') Object.assign(row, { kind: 'context', reason: tail.replace(/^[—–-]+\s*/, '') })
    else Object.assign(row, { unit: /\bunit=(\S+)/.exec(tail)?.[1] ?? '', sprint: /\bsprint=(\d+)/.exec(tail)?.[1] ? Number(/\bsprint=(\d+)/.exec(tail)![1]) : null, depends: (/\bdepends=(\S+)/.exec(tail)?.[1] ?? '').split(',').filter(Boolean) })
    r.rows.push(row)
  })
  return r
}

const LINE_SLACK = 2
export function roadmapProblems(i: { source: string; roadmap: string }): ChartFinding[] {
  const found: ChartFinding[] = []
  const add = (rule: string, where: string, message: string, severity: 'block' | 'report' = 'block'): number => found.push({ rule, severity, where, message })
  const map = parseRoadmap(i.roadmap)
  for (const b of map.bad) add('roadmap-line', `roadmap.md:${b.at}`, `does not read as a unit or a row (\`- R-<n> source.md:<line> "<quote>" unit=<unit> sprint=<N>\`, \`deferred: <when>, decided by <who> — <why>\`, \`external: <owner>\` or \`context ... — <why>\`): ${b.text}`)
  const blocks = prdBlocks(i.source, { allSections: true })
  for (const r of map.rows) {
    const q = normalise(r.quote)
    const near = blocks.filter(u => u.text.includes(q))
    if (!q || !near.length) add('roadmap-misquote', r.id, `${r.id} quotes "${r.quote}", which is not in source.md word for word`)
    else if (!near.some(u => r.line >= u.line - LINE_SLACK && r.line <= u.end + LINE_SLACK)) add('roadmap-misquote', r.id, `${r.id} says source.md:${r.line}, but the quote is at line ${near.map(u => u.line).join(', ')}`)
  }
  const quotes = map.rows.map(r => normalise(r.quote))
  for (const u of blocks) for (const piece of unquoted(u.text, quotes)) add('roadmap-unquoted', `source.md:${u.line}`, `source.md:${u.line} says "${piece}", which no roadmap row quotes`)
  const ids = new Set<string>()
  for (const r of map.rows) {
    if (r.id !== 'context') { if (ids.has(r.id)) add('roadmap-duplicate', r.id, `${r.id} is used by two rows`); ids.add(r.id) }
    if (r.kind === 'planned') {
      if (!r.unit || r.sprint === null) add('roadmap-unassigned', r.id, `${r.id} needs unit=<unit> and sprint=<N>`)
      else if (!map.units.has(r.unit)) add('roadmap-unit-unknown', r.id, `${r.id} names the unit "${r.unit}", which the Units section does not list`)
    }
    if (r.kind === 'deferred' && (!r.when || !r.by || AGENT_NAME.test(r.by) || !r.reason)) add('roadmap-deferred-unnamed', r.id, `${r.id} is deferred: it needs "deferred: <when>, decided by <a person> — <reason>"; the agent never decides one`)
    if (r.kind === 'external' && !r.owner) add('roadmap-external-unowned', r.id, `${r.id} is external: name who owns it ("external: <owner>")`)
  }
  const byId = new Map(map.rows.map(r => [r.id, r]))
  const perSlice = new Map<string, number>()
  for (const r of map.rows) {
    if (r.kind !== 'planned' || !r.unit || r.sprint === null) continue
    perSlice.set(`${r.unit} sprint ${r.sprint}`, (perSlice.get(`${r.unit} sprint ${r.sprint}`) ?? 0) + 1)
    for (const d of r.depends) {
      const dep = byId.get(d)
      if (!dep) add('roadmap-depends-unknown', r.id, `${r.id} depends on ${d}, which is not a row`)
      else if (dep.kind === 'planned' && dep.sprint !== null && dep.sprint > r.sprint) add('roadmap-depends-later', r.id, `${r.id} (sprint ${r.sprint}) depends on ${d}, planned for the later sprint ${dep.sprint}`, 'report')
    }
  }
  for (const [k, n] of perSlice) if (n > SLICE_REPORT) add('roadmap-slice-large', k, `${k} has ${n} requirements: consider splitting it across sprints so one chart is reviewable in one sitting`, 'report')
  return found
}

// A slice: one unit's planned rows for one sprint, verbatim, plus what other units or other owners hold, so a chart invents none of it.
export function sliceText(map: Roadmap, unit: string, sprint: number, stamp: string): string {
  const mine = map.rows.filter(r => r.kind === 'planned' && r.unit === unit && r.sprint === sprint)
  const elsewhere = map.rows.filter(r => (r.kind === 'planned' && !(r.unit === unit && r.sprint === sprint)) || r.kind === 'external')
  return [`# ${unit}, roadmap sprint ${sprint}`, '', `Generated from the approved roadmap (${stamp}); do not edit. Every line below is a BRD requirement quoted word for word, with its roadmap id.`, '',
    '## Requirements', '', ...mine.map(r => `- ${r.id} (source.md:${r.line}): ${r.quote}`), '',
    '## Owned elsewhere (not built here)', '', ...(elsewhere.length ? elsewhere.map(r => (r.kind === 'external' ? `- ${r.id}: external, owned by ${r.owner}` : `- ${r.id}: unit ${r.unit}, sprint ${r.sprint}`)) : ['none']), ''].join('\n')
}

export type RoadmapState = 'missing' | 'unapproved' | 'stale' | 'approved'
const stamp = (dir: string): string => sha(`${read(path.join(dir, 'roadmap.md'))}\0${read(path.join(dir, 'source.md'))}`)
export function roadmapState(dir: string = roadmapDir): RoadmapState {
  if (!exists(path.join(dir, 'roadmap.md'))) return 'missing'
  const a = readJson<{ sha?: string }>(path.join(dir, 'approval.json'), {})
  return !a.sha ? 'unapproved' : a.sha === stamp(dir) ? 'approved' : 'stale'
}
const blocks = (dir: string): ChartFinding[] => roadmapProblems({ source: read(path.join(dir, 'source.md')), roadmap: read(path.join(dir, 'roadmap.md')) })
const show = (fs: ChartFinding[]): string => fs.map(f => `${f.severity === 'block' ? 'BLOCK' : 'report'} ${f.rule} ${f.where}: ${f.message}`).join('\n')

export function approveRoadmap(args: Args, dir: string = roadmapDir): void {
  if (!exists(path.join(dir, 'roadmap.md'))) fail(`there is no roadmap: run ${skillRef('chart')} <BRD path> --roadmap first`)
  const hard = blocks(dir).filter(f => f.severity === 'block')
  if (hard.length) fail(`roadmap.md cannot be approved yet:\n${show(hard)}`)
  const by = ownerOrFail(args, 'approvals')
  writeAtomic(path.join(dir, 'approval.json'), JSON.stringify({ sha: stamp(dir), by, at: now() }, null, 2) + '\n')
  out(`approved the roadmap by ${by}: roadmap.md and source.md. Next: sdlc.ts roadmap slice <unit> <N>, then ${skillRef('chart')} <N> <slice path> in the unit's repo`)
}

export function cmdRoadmap(args: Args, dir: string = roadmapDir): void {
  const [sub, a, b] = args.pos
  if (sub === 'init' && a) {
    if (!exists(a)) fail(`no BRD at ${a}`)
    const dest = path.join(dir, 'source.md')
    if (exists(dest) && read(dest) !== read(a)) fail('a roadmap already exists for a different BRD; re-planning is not supported yet: move .rig/product/roadmap away to start a new one')
    fs.mkdirSync(dir, { recursive: true })
    if (!exists(dest)) fs.writeFileSync(dest, read(a))
    return out(`BRD copied unchanged to ${path.relative(process.cwd(), dest)}; write roadmap.md beside it, then run sdlc.ts roadmap check`)
  }
  if (sub === 'check') {
    if (!exists(path.join(dir, 'roadmap.md'))) fail('no roadmap.md: write it first')
    const found = blocks(dir)
    if (args.opt.json) return out(JSON.stringify(found, null, 2))
    const hard = found.filter(f => f.severity === 'block').length
    return hard ? fail(`${show(found)}\n${hard} blocking finding(s)`) : out(`${show(found)}${found.length ? '\n' : ''}ok: the roadmap has no blocking finding; state ${roadmapState(dir)}`)
  }
  if (sub === 'status') return out(roadmapState(dir))
  if (sub === 'slice' && a && b && /^\d{1,4}$/.test(b)) {
    const state = roadmapState(dir)
    if (state !== 'approved') fail(`the roadmap is ${state}: a person approves it with ${skillRef('approve')} roadmap before a slice is written`)
    const map = parseRoadmap(read(path.join(dir, 'roadmap.md')))
    if (!map.units.has(a)) fail(`no unit "${a}": units are ${[...map.units.keys()].join(', ') || 'none'}`)
    if (!map.rows.some(r => r.kind === 'planned' && r.unit === a && r.sprint === Number(b))) fail(`unit ${a} has no requirement in sprint ${b}`)
    const file = path.join(dir, 'slices', `${a}-sprint-${b}.md`)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, sliceText(map, a, Number(b), stamp(dir)))
    return out(`wrote ${path.relative(process.cwd(), file)}; in ${map.units.get(a)!.where} run ${skillRef('chart')} ${b} <that file>`)
  }
  fail('usage: roadmap (init <brd path> | check [--json] | status | slice <unit> <N>)')
}
