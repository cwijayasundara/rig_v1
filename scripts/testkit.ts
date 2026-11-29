// Test helpers shared by the spec files. Never vendored into projects.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync, execFileSync } from 'node:child_process'
import { parse } from 'yaml'

export const SCRIPT = path.resolve(import.meta.dirname, 'sdlc.ts')

// Specs run from a git hook or `git bisect run` inherit these, which send git into the outer repository, whatever its cwd.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_NAMESPACE', 'GIT_PREFIX']) delete process.env[k]

export function gitIn(repo: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
}

export function makeRepo(): string {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-test-'))
  gitIn(repo, 'init', '-q', '-b', 'main')
  gitIn(repo, 'config', 'user.email', 't@example.com')
  gitIn(repo, 'config', 'user.name', 'Tester')
  write(repo, 'README.md', 'hi\n')
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'init')
  return repo
}

export function write(repo: string, rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true })
  fs.writeFileSync(path.join(repo, rel), text)
}

// The runner marks its children as nested test runs; a consumer repo's own `node --test` must really run.
// The runner's own GitHub Actions context must not leak into the tests (a real GITHUB_EVENT_PATH changes what `check --at ci` does).
const { NODE_TEST_CONTEXT: _nested, GITHUB_EVENT_PATH: _event, GITHUB_STEP_SUMMARY: _summary, ...CLEAN_ENV } = process.env

export function sdlc(repo: string, args: string[], { input, env = {} }: { input?: string; env?: Record<string, string> } = {}) {
  const r = spawnSync('node', ['--disable-warning=ExperimentalWarning', SCRIPT, ...args], {
    cwd: repo, input, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, // RIG_WIKI off: `pr` would otherwise start the real claude to sync the wiki; a spec that wants the sync sets RIG_WIKI and a fake RIG_CLAUDE.
    env: { ...CLEAN_ENV, CLAUDE_PROJECT_DIR: repo, SDLC_HUMAN: '', RIG_WIKI: 'off', ...env },
  })
  return { code: r.status, stdout: r.stdout, stderr: r.stderr }
}

export const hook = (repo: string, name: string, payload: unknown) => sdlc(repo, ['hook', name], { input: JSON.stringify(payload) })

// A chart is approved by one decision: record "Approve chart-N" as the AskUserQuestion hook does, then approve.
export function approveChart(repo: string, args: string[], opts: { input?: string; env?: Record<string, string> } = {}) {
  const asked = sdlc(repo, [...args, '--ask'], opts), sha = /page sha ([0-9a-f]{64})/.exec(asked.stderr)?.[1]
  if (sha) {
    const n = /chart-(\d+)/.exec(args.join(' '))?.[1], q = `[page sha ${sha.slice(0, 12)}] Approve chart-${n}?`
    hook(repo, 'asked', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: q }] }, tool_response: { answers: { [q]: `Approve chart-${n}` } } })
  }
  return sdlc(repo, args, opts)
}

// A change with intent, a spec (B1), a plan and a person's approval: the state /rig:build starts from.
export function approvedChange(repo: string, slug: string, type = 'feature'): void {
  sdlc(repo, ['new', slug, '--type', type])
  write(repo, `.rig/changes/${slug}/spec.md`, '# Spec\n\n## Behaviours\n- B1: the change works\n\n## Open questions\nnone\n')
  write(repo, `.rig/changes/${slug}/plan.md`, '# Plan\n\n## Files\n- src/\n\n## Open questions\nnone\n')
  sdlc(repo, ['approve', slug], { env: { SDLC_HUMAN: '1' } })
}

export function verified(repo: string, slug: string): void {
  sdlc(repo, ['verify', slug])
}

// A registry-shaped sensors.json for fixtures: command maps per cadence, plus the few built-in options specs set.
export function registry(v: { turn?: Record<string, string>; commit?: Record<string, string>; ci?: Record<string, string>; advisory?: string[]; knownRed?: string[]; contracts?: object; size?: object; layers?: unknown[]; paths?: object; extra?: { sensors?: object[] } & Record<string, unknown> } = {}): string {
  const cmds = (cadence: string, m: Record<string, string> = {}) => Object.entries(m).map(([id, cmd]) => ({ id, cmd, cadence, blocks: !(v.advisory ?? []).includes(id), count: 'exit', guide: `${id} passes.` }))
  const builtins = [...(v.size ? [{ id: 'size', builtin: true, blocks: true, options: v.size }] : []), ...(v.layers ? [{ id: 'layering', builtin: true, options: { layers: v.layers } }] : [])]
  const { sensors: more = [], ...rest } = v.extra ?? {}
  return JSON.stringify({ sensors: [...cmds('turn', v.turn), ...cmds('commit', v.commit), ...cmds('ci', v.ci), ...builtins, ...more], knownRed: v.knownRed ?? [], ...(v.contracts ? { contracts: v.contracts } : {}), ...(v.paths ? { paths: v.paths } : {}), ...rest })
}

// Specs written before step 4c describe sensors as fast/full command maps; this writes the registry they mean
// (fast → turn, full → commit, limits → size options, behavioral → contracts, globs → paths). Test support only.
export function fromOld(v: Record<string, unknown>): string {
  const o = v as { fast?: Record<string, string>; full?: Record<string, string>; knownRed?: string[]; limits?: object; layers?: unknown[]; behavioral?: object; tests?: string[]; ignore?: string[]; fixtures?: string[]; testSupport?: string[]; policy?: object; stack?: string }
  const commit = Object.fromEntries(Object.entries(o.full ?? {}).filter(([id, cmd]) => o.fast?.[id] !== cmd).map(([id, cmd]) => [o.fast?.[id] ? `${id}-full` : id, cmd]))
  const paths = Object.fromEntries((['tests', 'ignore', 'fixtures', 'testSupport'] as const).filter(k => o[k]).map(k => [k, o[k]]))
  return registry({ turn: o.fast, commit, knownRed: (o.knownRed ?? []).map(k => k.replace(/^(?:fast|full)\./, '')), size: o.limits, layers: o.layers, contracts: o.behavioral, paths: Object.keys(paths).length ? paths : undefined, extra: { ...(o.policy ? { policy: o.policy } : {}), ...(o.stack ? { stack: o.stack } : {}) } })
}

// ---------- GitHub Actions least-privilege audit (used by workflows.spec.ts and evalworkflow.spec.ts) ----------
const UNTRUSTED_TRIGGERS = ['pull_request_target', 'issue_comment', 'issues', 'discussion', 'discussion_comment', 'pull_request_review', 'pull_request_review_comment', 'workflow_run', 'repository_dispatch', 'check_run', 'check_suite', 'gollum', 'label', 'fork', 'watch']
// Expressions that carry text an outsider writes: event payloads (any access form), branch names and tag names. Numbers and SHAs are safe.
const SAFE_EVENT = /^github\.event\.(pull_request|issue)\.number$|^github\.event\.pull_request\.(head|base)\.sha$|^github\.sha$/
const EXPR = /\$\{\{([^}]*)\}\}/g
const UNTRUSTED_EXPR = /\bgithub\s*(\.|\[\s*['"])(event\b|head_ref|ref_name|ref\b)|toJSON\(\s*github\s*\)/
const SECRET_EXPR = /\bsecrets\b/
const untrusted = (text: string): boolean => [...text.matchAll(EXPR)].some(m => UNTRUSTED_EXPR.test(m[1] ?? "") && !SAFE_EVENT.test((m[1] ?? "").trim()))
const secretIn = (text: string): boolean => [...text.matchAll(EXPR)].some(m => SECRET_EXPR.test(m[1] ?? ""))

export type Step = { name?: string; uses?: string; run?: string; env?: Record<string, unknown>; with?: Record<string, unknown> }
type Job = { permissions?: unknown; env?: Record<string, unknown>; steps?: Step[]; uses?: string; secrets?: unknown }
export type Workflow = { on?: unknown; permissions?: unknown; env?: Record<string, unknown>; jobs?: Record<string, Job> }

const hasWrite = (p: unknown): boolean => p === 'write-all' || (typeof p === 'object' && p !== null && Object.values(p).some(v => v === 'write'))
export const hasSecret = (env?: Record<string, unknown>): boolean => Object.values(env ?? {}).some(v => secretIn(String(v)))

// `strict` is for templates a team copies: their checkouts must also drop the token, since the checker's own steps run PR code.
// A bare workflow_dispatch carries no text and needs write access; one that declares inputs carries caller-written text.
export function workflowFindings(text: string, strict = false): string[] {
  const w = parse(text) as Workflow | null
  if (!w || typeof w !== 'object' || !w.jobs) return ['not a workflow: no jobs']
  const found: string[] = []
  const on = w.on ?? (w as Record<string, unknown>)['true'] // YAML 1.1 reads a bare `on` as true
  const triggers = typeof on === 'string' ? [on] : Array.isArray(on) ? on.map(String) : Object.keys((on as object) ?? {})
  for (const t of triggers.filter(t => UNTRUSTED_TRIGGERS.includes(t))) found.push(`trigger ${t} runs with outsider-written text and a privileged token`)
  if (typeof on === 'object' && on !== null && !Array.isArray(on) && (on as Record<string, unknown>).workflow_dispatch && ((on as Record<string, { inputs?: unknown }>).workflow_dispatch?.inputs)) found.push('trigger workflow_dispatch declares inputs: caller-written text')
  if (w.permissions === undefined && !Object.values(w.jobs).every(j => j.permissions !== undefined)) found.push('no top-level permissions: the token defaults to the repository setting')
  if (hasWrite(w.permissions)) found.push('top-level permissions grant write')
  if (hasSecret(w.env)) found.push('a secret is set in workflow env, reachable by every step')
  for (const [id, job] of Object.entries(w.jobs ?? {})) {
    if (hasWrite(job.permissions)) found.push(`job ${id} grants write`)
    if (hasSecret(job.env)) found.push(`job ${id} sets a secret in job env, reachable by every step`)
    if (job.secrets !== undefined) found.push(`job ${id} passes secrets to a called workflow`)
    for (const s of job.steps ?? []) {
      const at = `job ${id}, step ${s.name ?? s.uses ?? s.run?.slice(0, 30)}`
      const inline = [s.run ?? '', ...Object.values(s.with ?? {}).map(String)].join('\n')
      if (untrusted(inline)) found.push(`${at}: outsider-written text interpolated into a script or action input; pass it through env`)
      if (secretIn(s.run ?? '') || (s.uses?.startsWith('actions/github-script') && secretIn(inline))) found.push(`${at}: a secret is interpolated into a script; pass it through the step env`)
      if (strict && s.uses?.startsWith('actions/checkout') && s.with?.['persist-credentials'] !== false) found.push(`${at}: checkout keeps the token in .git/config`)
    }
  }
  return found
}


// An architecture.md that passes the chart's architecture rules for a PRD with no NFR, for fixtures that need a chart to approve.
export const ARCH_OK = (sprint = 0, front = ''): string =>
  `${front ? `---\n${front}\n---\n` : ''}# Architecture\n\n## Technology stack\n\n| Concern | Choice | Version | Source |\n|---|---|---|---|\n| Language | Python | 3.12 | PRD |\n| Framework | none (standard library) | | PRD |\n\n` +
  '## Architecture diagram\n\n```mermaid\nflowchart LR\n  cli --> core\n```\n\n```text\ncli\n -> core\n```\n\n## Code structure\n\n```\nsrc/app/\n  cli.py   # entry\n  core.py  # rules\ntests/\n```\n\n' +
  `## Key flows\n\n\`\`\`mermaid\nsequenceDiagram\n  cli->>core: run\n\`\`\`\n\n\`\`\`text\n1. cli\n   --run--> core\n\`\`\`\n\n## Sprint history\n\n| Sprint | Adds | Intents | ADRs |\n|---|---|---|---|\n| ${sprint} | all | all | none |\n\n## Concerns\nnone\n\n## Open questions\nnone\n`
// An implementation-plan.md that passes the chart's plan rules for intents whose only behaviour is B1: one lane per intent.
export const IMPL_OK = (slugs: string[]): string =>
  `# Plan\n\n## Allocation\n\n| Lane | Intents | Days | Suits | Why |\n|---|---|---|---|---|\n${slugs.map((s, i) => `| ${i + 1} | ${s} | 1 | any | - |`).join('\n')}\n\n## Intents\n\n${slugs.map(s => `### ${s}\n\n- [ ] B1: failing test, then the code\n`).join('\n')}`
