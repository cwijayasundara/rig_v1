// Targets, stage waits and the pilot verdict (design 2026-12-19-targets-stages-pilot-design.md; the AI-native SDLC article's Steps 1-3).
// One speed number and one quality number are agreed by a person and a baseline is saved; `report --stages` names the stage where work waits
// longest; `report --pilot` compares a window to the baseline and gives the article's four-way verdict. Git and change records only:
// a stage git cannot see is listed as unavailable, never guessed. Zero dependencies.
import fs from 'node:fs'
import path from 'node:path'
import { readJson, out, fail, ownerOrFail, skillRef, writeAtomic, gitIn, type Args } from './core.ts'
import { changeHistory, type ChangeRow } from './reverts.ts'

export type StageRow = { slug: string; first: string | null; approvedAt: string | null; mergedAt: string } // ISO times
export type StageWait = { stage: string; median: number | null; of: number; unavailable?: string } // median in hours
export type Targets = {
  owner?: string; stageOwners?: Record<string, string>
  speed: { target: number } // hours, first commit to merge
  quality: { ceiling: number } // revert rate as a fraction
  baseline?: { at: string; since: string | null; n: number; speedMedian: number; revertRate: number }
}
export type Window = { n: number; speedMedian: number | null; revertRate: number }
export type Verdict = 'expand' | 'add-tests' | 'recheck-bottleneck' | 'back-to-shadow' | 'too-few'

// The same definition report.ts uses (it keeps its copy private, and importing it here would be circular).
const median = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[Math.floor((s.length - 1) / 2)] ?? 0) + ((s.length % 2 === 0 ? (s[s.length / 2] ?? 0) - (s[s.length / 2 - 1] ?? 0) : 0) / 2) : 0 }
const round = (n: number): number => Math.round(n * 10) / 10
const hours = (from: string | null, to: string | null): number | null => {
  const d = (Date.parse(to ?? '') - Date.parse(from ?? '')) / 3_600_000
  return Number.isFinite(d) && d >= 0 ? d : null // a missing date or a negative span is skipped, not counted
}
const wait = (stage: string, xs: (number | null)[]): StageWait => { const v = xs.filter((x): x is number => x !== null); return { stage, median: v.length ? round(median(v)) : null, of: v.length } }

export const UNAVAILABLE: [string, string][] = [['request to requirements', 'the tracker holds it'], ['merged to live', 'the deployment logs hold it'], ['detected to fixed', 'the incident tracker holds it']]

export function stageWaits(rows: StageRow[]): StageWait[] {
  const sane = (r: StageRow): boolean => r.first === null || r.approvedAt === null || hours(r.first, r.approvedAt) !== null // an approval dated before the first commit is bad data: the row is left out of both stages
  return [wait('plan and design', rows.map(r => (sane(r) ? hours(r.first, r.approvedAt) : null))), wait('build, test and review', rows.map(r => (sane(r) ? hours(r.approvedAt, r.mergedAt) : null))),
    ...UNAVAILABLE.map(([stage, holder]): StageWait => ({ stage, median: null, of: 0, unavailable: holder }))]
}
export const bottleneck = (waits: StageWait[]): StageWait | null => waits.filter(w => w.median !== null).sort((a, b) => b.median! - a.median!)[0] ?? null
export function speedMedian(rows: StageRow[]): { median: number; of: number } | null {
  const w = wait('', rows.map(r => hours(r.first, r.mergedAt)))
  return w.median === null ? null : { median: w.median, of: w.of }
}

export function pilotVerdict(t: Targets, w: Window, minN = 5): { verdict: Verdict; why: string } {
  if (w.n < minN) return { verdict: 'too-few', why: `${w.n} change(s) in the window; at least ${minN} are needed to judge` }
  if (w.speedMedian === null) return { verdict: 'too-few', why: 'no change in the window has both a first commit and a merge to time' }
  const fast = w.speedMedian <= t.speed.target
  const clean = w.revertRate <= Math.min(t.baseline?.revertRate ?? t.quality.ceiling, t.quality.ceiling)
  const speed = `median ${w.speedMedian}h against a ${t.speed.target}h target`, rev = `revert rate ${Math.round(w.revertRate * 100)}% against a baseline of ${t.baseline ? Math.round(t.baseline.revertRate * 100) + '%' : 'none'} and a ceiling of ${Math.round(t.quality.ceiling * 100)}%`
  if (fast && clean) return { verdict: 'expand', why: `${speed}; ${rev}: add more teams` }
  if (fast) return { verdict: 'add-tests', why: `${speed}; ${rev}: add tests for the bugs that got through` }
  if (clean) return { verdict: 'recheck-bottleneck', why: `${speed}; ${rev}: it is slower than the target, so recheck which stage waits longest` }
  return { verdict: 'back-to-shadow', why: `${speed}; ${rev}: go back to shadow mode (observe-only review) until reverts fall` }
}

const TARGETS = (root: string): string => path.join(root, '.rig', 'targets.json')
export function readTargets(root: string): { targets: Targets | null; malformed: boolean } {
  const raw = readJson<unknown>(TARGETS(root), undefined)
  if (raw === undefined) return { targets: null, malformed: fileExists(root) }
  const t = raw as Partial<Targets> | null
  const ok = !!t && typeof t.speed?.target === 'number' && t.speed.target > 0 && typeof t.quality?.ceiling === 'number' && t.quality.ceiling >= 0 && t.quality.ceiling <= 1
  return ok ? { targets: t as Targets, malformed: false } : { targets: null, malformed: true }
}
const fileExists = (root: string): boolean => fs.existsSync(TARGETS(root)) // readJson's fallback hides whether the file was there

const toRow = (root: string, m: ChangeRow): StageRow => ({
  slug: m.slug,
  first: gitIn(root, ['log', '--reverse', '--format=%cI', '--', `.rig/changes/${m.slug}`])?.split('\n')[0] || null,
  approvedAt: readJson<{ at?: string } | null>(path.join(root, '.rig', 'changes', m.slug, 'approval.json'), null)?.at ?? null,
  mergedAt: gitIn(root, ['log', '-1', '--format=%cI', m.sha]) ?? '',
})
export const stageRows = (root: string, since: string | null): StageRow[] => changeHistory(root).filter(m => !since || m.date >= since).map(m => toRow(root, m))

function summary(root: string, merges: ChangeRow[]): Window {
  const sp = speedMedian(merges.map(m => toRow(root, m)))
  return { n: merges.length, speedMedian: sp?.median ?? null, revertRate: merges.length ? Math.round((merges.filter(m => m.reverted).length / merges.length) * 1000) / 1000 : 0 }
}
export function windowOf(root: string, days: number, now = Date.now()): Window {
  const cutoff = new Date(now - days * 86_400_000).toISOString().slice(0, 10)
  return summary(root, changeHistory(root).filter(m => m.date >= cutoff))
}

const num = (v: string | true | undefined): number => (typeof v === 'string' ? Number(v) : NaN)
function targetsText(t: Targets | null, malformed: boolean): string {
  if (!t) return (malformed ? '.rig/targets.json is malformed and read as absent. ' : 'no targets yet. ') + `A person runs: targets set --speed <hours> --revert-rate <pct> [--owner <name>], then targets baseline`
  const b = t.baseline
  return [`speed target ${t.speed.target}h (first commit to merge); revert-rate ceiling ${Math.round(t.quality.ceiling * 100)}%${t.owner ? `; owner ${t.owner}` : ''}`,
    b ? `baseline ${b.at.slice(0, 10)}: ${b.n} change(s), median ${b.speedMedian}h, revert rate ${Math.round(b.revertRate * 100)}%` : 'no baseline yet. A person runs: targets baseline'].join('\n')
}

export function cmdTargets(args: Args, root = process.env.CLAUDE_PROJECT_DIR || process.cwd()): void {
  const sub = args.pos[0] ?? 'show'
  if (sub === 'show') { const { targets, malformed } = readTargets(root); return out(args.opt.json ? JSON.stringify({ targets, malformed }) : targetsText(targets, malformed)) }
  if (sub !== 'set' && sub !== 'baseline') fail('usage: targets [show [--json] | set --speed <hours> --revert-rate <pct> [--owner <name>] | baseline [--since <date>]]')
  if (process.env.SDLC_HUMAN !== '1') fail(`the targets and their baseline are human-only: the person runs ${skillRef('targets')} ${sub} ...`, 3)
  const by = ownerOrFail(args, 'targets')
  const cur = readTargets(root).targets
  if (sub === 'set') {
    const speed = num(args.opt.speed), pct = num(args.opt['revert-rate'])
    if (!(speed > 0) || !(pct >= 0 && pct <= 100)) fail('usage: targets set --speed <hours, above 0> --revert-rate <pct, 0-100> [--owner <name>]')
    const next: Targets = { ...cur, owner: typeof args.opt.owner === 'string' ? args.opt.owner : (cur?.owner ?? by), speed: { target: speed }, quality: { ceiling: pct / 100 } }
    writeAtomic(TARGETS(root), JSON.stringify(next, null, 2) + '\n')
    return out(`targets set by ${by}: speed ${speed}h, revert-rate ceiling ${pct}%. Next: a person runs targets baseline`)
  }
  if (!cur) fail('no targets to baseline against: a person runs targets set --speed <hours> --revert-rate <pct> first')
  const since = typeof args.opt.since === 'string' ? args.opt.since : null
  const w = summary(root, changeHistory(root).filter(m => !since || m.date >= since))
  if (w.speedMedian === null) fail('no merged change with both a first commit and a merge to time: nothing to baseline yet')
  writeAtomic(TARGETS(root), JSON.stringify({ ...cur, baseline: { at: new Date().toISOString(), since, n: w.n, speedMedian: w.speedMedian, revertRate: w.revertRate } }, null, 2) + '\n')
  out(`baseline saved by ${by}: ${w.n} change(s), median ${w.speedMedian}h, revert rate ${Math.round(w.revertRate * 100)}%`)
}
