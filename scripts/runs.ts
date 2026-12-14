// Captured evidence: every verdict reads exit codes recorded here, never what the model says happened.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { maskSecrets } from './model.ts'
import { ROOT, CHANGES, now } from './core.ts'

export type RunRow = { at: string; cmd: string; sensor?: string; cwd?: string; exit: number; ms: number; tail: string; expectFail?: true; timedOut?: true; source?: 'gate' | 'ship'; tree?: string; id?: string; commit?: string; scenario?: string }

const TAIL_LINES = 30
const TIMED_OUT = 124

// spawnSync's own timeout kills only the shell, then waits for any grandchild still holding stdout
// (a test command spawning worker processes). This wrapper runs the command in its own process group and kills
// the whole group on timeout (taskkill /T on Windows), so a hang can never outlive the budget.
const WRAPPER = `
const cp = require('node:child_process')
const [cmd, ms, sh] = process.argv.slice(1)
const win = process.platform === 'win32'
const child = cp.spawn(cmd, { shell: sh || true, detached: !win, stdio: ['ignore', 'inherit', 'inherit'] })
const kill = () => { try { win ? cp.spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']) : process.kill(-child.pid, 'SIGKILL') } catch {} }
const timer = setTimeout(() => { kill(); process.exit(${TIMED_OUT}) }, Number(ms))
child.on('exit', code => { clearTimeout(timer); process.exit(code ?? 1) })
child.on('error', () => process.exit(127))
`

// Evidence is committed with the change: the repo root and the home directory become stable names (shop_app 2026-10-27: runs.jsonl held /Users/... paths).
export function portable(text: string, root = ROOT, home = os.homedir()): string {
  const esc = (d: string): string => d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // A trailing separator would sit before the lookahead; either slash spelling matches (compilers and git print / on Windows). A path ending a sentence still swaps.
  const swap = (t: string, dir: string, name: string): string => {
    const d = dir.replace(/[\\/]+$/, '')
    return d.length > 1 ? t.replace(new RegExp(`${esc(d).replace(/\\\\|\//g, '[\\\\/]')}(?![\\w-]|\\.\\w)`, 'gi'), name) : t
  }
  return swap(swap(text, root, '<repo>'), home, '~')
}

const TAIL_CHARS = 4000
// A progress spinner rewrites one line with "\r": only what follows the last "\r" of a line is on screen. The cap keeps the END, so the last line (a ratchet reads it) survives.
export function tailOf(text: string): string {
  const t = text.split('\n').map(l => l.slice(l.lastIndexOf('\r') + 1)).slice(-TAIL_LINES).join('\n')
  return t.length > TAIL_CHARS ? t.slice(-TAIL_CHARS) : t
}

// One verification's deadline (verify.ts; independent review a14b676, finding 7): past it no command starts, and each gets at most what is left.
let deadline: number | null = null
export const setDeadline = (at: number | null): void => { deadline = at }
export const deadlineLeft = (): number | null => (deadline === null ? null : deadline - Date.now())

export function runCommand(cmd: string, opts: { cwd?: string; timeoutMs?: number; env?: Record<string, string>; unsetEnv?: RegExp; text?: (full: string) => void } = {}): RunRow {
  const started = Date.now()
  const left = deadlineLeft()
  if (left !== null && left <= 0) return { at: now(), cmd: maskSecrets(cmd), exit: TIMED_OUT, ms: 0, tail: 'not started: the verification deadline had passed', timedOut: true }
  const timeoutMs = Math.min(opts.timeoutMs ?? 600_000, left ?? Infinity)
  // A declared `node --test` must really run even when sdlc itself runs inside a node test process.
  const env: Record<string, string | undefined> = { ...process.env, RIG_SDLC: path.join(import.meta.dirname, 'sdlc.ts'), ...(opts.env ?? {}) }
  if (opts.unsetEnv) for (const k of Object.keys(env)) if (opts.unsetEnv.test(k)) delete env[k]
  delete env.NODE_TEST_CONTEXT
  // The PR's own test commands run here at CI; the review-lookup token is for sdlc itself, not for them.
  delete env.GH_TOKEN
  delete env.GITHUB_TOKEN
  const r = spawnSync(process.execPath, ['-e', WRAPPER, cmd, String(timeoutMs), SHELL], { cwd: opts.cwd ?? ROOT, env, encoding: 'utf8', timeout: timeoutMs + 5_000, maxBuffer: 64 * 1024 * 1024 })
  // stderr first: a ratchet reads the last line, so the number on stdout must come last.
  const text = `${r.stderr ?? ''}${r.stdout ?? ''}`.replace(/\r\n/g, '\n').trimEnd()
  opts.text?.(text) // the whole output, for a caller that reads more than the tail (knownred.ts); never recorded
  const ms = Date.now() - started
  const timedOut = (r.status === TIMED_OUT && ms >= timeoutMs) || (r.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT'
  const row: RunRow = { at: now(), cmd: maskSecrets(cmd), exit: r.status ?? TIMED_OUT, ms, tail: tailOf(portable(maskSecrets(text))) }
  if (opts.cwd && opts.cwd !== ROOT) row.cwd = portable(opts.cwd)
  if (timedOut) row.timedOut = true
  return row
}

// Commands are sh (every stack pack's are): on Windows they run in Git for Windows' bash, never cmd.exe. RIG_SHELL overrides.
const GIT_BASH = path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Git', 'bin', 'bash.exe')
export const SHELL = process.platform !== 'win32' ? '' : process.env.RIG_SHELL || (fs.existsSync(GIT_BASH) ? GIT_BASH : 'bash')

const runsFile = (slug: string): string => path.join(CHANGES, slug, 'evidence', 'runs.jsonl')

// Appends the row and returns its id, `r<n>` with n one past the highest id of the change's ledger; the id is stored on the line.
export function recordRun(slug: string, row: RunRow): string {
  // Once pr.md is committed, post-PR checks must not dirty evidence/runs.jsonl and block git checkout/merge.
  if (fs.existsSync(path.join(CHANGES, slug, 'pr.md'))) return 'r0'
  fs.mkdirSync(path.dirname(runsFile(slug)), { recursive: true })
  // One past the highest id on the ledger (not the line count), so a removed line never makes an id repeat.
  const lines = fs.existsSync(runsFile(slug)) ? fs.readFileSync(runsFile(slug), 'utf8').split('\n').filter(Boolean) : []
  const top = Math.max(0, ...lines.map(l => Number(/"id":"r(\d+)"/.exec(l)?.[1] ?? 0)))
  const id = `r${top + 1}`
  fs.appendFileSync(runsFile(slug), JSON.stringify({ ...row, id }) + '\n')
  return id
}

export const normCmd = (cmd: string): string => cmd.trim().replace(/\s+/g, ' ')

