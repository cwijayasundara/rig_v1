// The maturity ladder (design 2026-12-19-maturity-ladder-design.md; Step 2 of "The path to an AI-native SDLC"): where each stage is today,
// Crawl (people prompt), Walk (people approve) or Run (people set limits and policies), and what the next level looks like. A person
// sets a level; rig never guesses one. `show` puts the stage where work waits longest (slice 1's `report --stages`) first. Zero dependencies.
import fs from 'node:fs'
import path from 'node:path'
import { readJson, out, fail, ownerOrFail, skillRef, writeAtomic, type Args } from './core.ts'
import { stageRows, stageWaits, bottleneck } from './stages.ts'

export const STAGES = ['plan', 'design', 'build', 'test', 'deploy', 'maintain'] as const
export const LEVELS = ['crawl', 'walk', 'run'] as const
export type Stage = (typeof STAGES)[number]
export type Level = (typeof LEVELS)[number]
type Row = { stage: Stage; level: Level; by: string; at: string; why: string }
export type Maturity = { stages: Partial<Record<Stage, Omit<Row, 'stage'>>>; history: Row[] }

// What the next level is, one line each, from the article's per-stage progression: `walk` is what crawl moves to, `run` what walk moves to.
export const NEXT: Record<Stage, { walk: string; run: string }> = {
  plan: { walk: 'a person asks Claude to draft intent.md with a governed skill; the product owner accepts or closes it', run: 'the product org defines what an intent looks like and ships it as a plugin; Claude drafts intent.md as business context arrives and it merges as the source of truth' },
  design: { walk: 'Claude writes one spec.md from the accepted intent, applying the policies security, compliance and privacy keep', run: 'plan more in PRs and prototypes than in design docs; internal users try prototypes; a launch Claude rates low risk may approve its own security review' },
  build: { walk: 'Claude builds from spec.md in auto mode with shared skills, hooks and a well-kept CLAUDE.md', run: 'several sessions at once, each in its own environment within set limits, with a clear definition of done' },
  test: { walk: 'CLAUDE.md tells Claude to run build, tests and lint before calling work done; engineers step in only when it is stuck', run: 'verification loops before a PR opens (/code-review, /verify), and evals on real tasks show whether a setup change helps or hurts' },
  deploy: { walk: 'Claude reviews every PR with REVIEW.md, /ship opens PRs and handles comments and failed checks, a code owner approves each PR, and a hook blocks deploy commands until a release manager approves', run: 'test impact analysis picks the tests per PR, PR steward handles feedback and failed CI, and approval rules decide who approves and when Claude may' },
  maintain: { walk: 'when a metric leaves its range, a script starts Claude read-only to investigate and write an intent.md; the owner decides to fix, schedule or dismiss', run: 'for serious problems Claude opens a PR or starts a pre-approved runbook, and each fixed incident and vulnerability type gets an eval' },
}
// The slice 1 stage names that map onto ladder stages.
const FOCUS: Record<string, Stage[]> = { 'plan and design': ['plan', 'design'], 'build, test and review': ['build', 'test', 'deploy'] }

const FILE = (root: string): string => path.join(root, '.rig', 'maturity.json')
const ROOT_DIR = (): string => process.env.CLAUDE_PROJECT_DIR || process.cwd()

export function readMaturity(root: string): { maturity: Maturity | null; malformed: boolean } {
  const raw = readJson<unknown>(FILE(root), undefined)
  if (raw === undefined) return { maturity: null, malformed: fs.existsSync(FILE(root)) } // readJson's fallback hides a file it could not parse
  const m = raw as Partial<Maturity> | null
  const ok = !!m && typeof m.stages === 'object' && m.stages !== null && Array.isArray(m.history) && Object.entries(m.stages).every(([s, v]) => (STAGES as readonly string[]).includes(s) && (LEVELS as readonly string[]).includes((v as { level?: string })?.level ?? ''))
  return ok ? { maturity: m as Maturity, malformed: false } : { maturity: null, malformed: true }
}

// "plan walk, build crawl": the set stages in ladder order; null when none is set.
export function maturityLine(root: string): string | null {
  const { maturity } = readMaturity(root)
  const set = STAGES.filter(s => maturity?.stages[s]).map(s => `${s} ${maturity!.stages[s]!.level}`)
  return set.length ? set.join(', ') : null
}

export function maturityText(m: Maturity | null, focus: Stage[], focusWhy?: string, malformed = false): string {
  const order = [...STAGES.filter(s => focus.includes(s)), ...STAGES.filter(s => !focus.includes(s))]
  const rows = order.map(s => {
    const cur = m?.stages[s], tag = focus.includes(s) ? '  <- bottleneck' : ''
    if (!cur) return `  ${s.padEnd(9)} not set${tag}`
    const up = cur.level === 'crawl' ? 'walk' : cur.level === 'walk' ? 'run' : null
    return `  ${s.padEnd(9)} ${cur.level.padEnd(5)} ${up ? `next, ${up}: ${NEXT[s][up]}` : 'top of the ladder'}${tag}`
  })
  return [
    ...(malformed ? ['.rig/maturity.json is malformed and read as absent; a person re-sets the levels.'] : []),
    'maturity (a person sets each level: crawl = people prompt, walk = people approve, run = people set limits and policies):',
    ...rows, ...(focusWhy ? [`focus: ${focusWhy}`] : []),
    `a person runs: maturity set <stage> <crawl|walk|run> --why "<text>"`,
  ].join('\n')
}

export function cmdMaturity(args: Args, root = ROOT_DIR()): void {
  const sub = args.pos[0] ?? 'show'
  if (sub === 'show') {
    const { maturity, malformed } = readMaturity(root)
    const top = bottleneck(stageWaits(stageRows(root, null))), focus = top ? (FOCUS[top.stage] ?? []) : []
    return out(args.opt.json ? JSON.stringify({ maturity, malformed, focus }) : maturityText(maturity, focus, top && focus.length ? `the longest wait is "${top.stage}" (${top.median}h median); ${focus.join(', ')} first` : undefined, malformed))
  }
  if (sub !== 'set') fail('usage: maturity [show [--json] | set <stage> <crawl|walk|run> --why "<text>"]')
  if (process.env.SDLC_HUMAN !== '1') fail(`the maturity levels are human-only: the person runs ${skillRef('maturity')} set <stage> <crawl|walk|run> --why "<text>"`, 3)
  const stage = args.pos[1] as Stage, level = args.pos[2] as Level, why = typeof args.opt.why === 'string' ? args.opt.why.trim() : ''
  if (!STAGES.includes(stage) || !LEVELS.includes(level) || !why) fail(`usage: maturity set <${STAGES.join('|')}> <crawl|walk|run> --why "<text>"`)
  const by = ownerOrFail(args, 'maturity levels')
  const cur = readMaturity(root).maturity ?? { stages: {}, history: [] }
  const row = { by, at: new Date().toISOString(), why, level }
  writeAtomic(FILE(root), JSON.stringify({ stages: { ...cur.stages, [stage]: row }, history: [...cur.history, { stage, ...row }] }, null, 2) + '\n')
  out(`${stage} is now ${level} (set by ${by}): ${why}`)
}
