// Async daily dreaming (RSI): mines recent review findings and unresolved blocks, proposes minimal harness
// improvements (.rig/guides/, .rig/rules.json, CLAUDE.md), and optionally opens a PR for human review.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT, SDLC, exists, read, out, fail, git, optString, type Args } from './core.ts'

export type DreamSignal = { source: string; lines: string[] }

export function collectSignals(root: string, days = 7): DreamSignal[] {
  const cutoff = Date.now() - days * 86_400_000
  const signals: DreamSignal[] = []
  const changesDir = path.join(root, '.rig', 'changes')
  if (fs.existsSync(changesDir)) {
    for (const slug of fs.readdirSync(changesDir).sort()) {
      const rev = path.join(changesDir, slug, 'review.md')
      if (!fs.existsSync(rev) || fs.statSync(rev).mtimeMs < cutoff) continue
      const lines = read(rev).split('\n').filter(l => /^- \[severity:/.test(l.trim()))
      if (lines.length) signals.push({ source: `.rig/changes/${slug}/review.md`, lines })
    }
  }
  const unresolved = path.join(root, '.rig', 'unresolved.json')
  if (fs.existsSync(unresolved) && fs.statSync(unresolved).mtimeMs >= cutoff) {
    try {
      const data = JSON.parse(read(unresolved)) as { findings?: { sensor?: string; file?: string; message?: string }[] }
      const lines = (data.findings ?? []).map(f => `- [${f.sensor ?? 'sensor'}] ${f.file ?? ''}: ${f.message ?? ''}`)
      if (lines.length) signals.push({ source: '.rig/unresolved.json', lines })
    } catch { /* ignore malformed unresolved.json */ }
  }
  return signals
}

export function buildDreamPrompt(signals: DreamSignal[], days: number): string {
  const body = signals.map(s => `### ${s.source}\n${s.lines.join('\n')}`).join('\n\n')
  return [
    `You are running rig's daily dreaming (RSI) pass over the last ${days} day(s) of review findings and unresolved blocks.`,
    'Look for recurring failure patterns (2+ occurrences or high-severity gaps).',
    'Propose minimal, high-leverage harness improvements only in .rig/guides/*.md, .rig/rules.json, or CLAUDE.md.',
    'Do not edit application source code or tests. If no recurring pattern warrants a change, edit nothing.',
    '',
    '## Signals',
    body,
  ].join('\n')
}

export function cmdDream(args: Args): void {
  if (!exists(SDLC)) fail('rig is not initialised in this repo')
  const days = Math.max(1, Number.parseInt(optString(args, 'days') ?? '7', 10) || 7)
  const signals = collectSignals(ROOT, days)
  if (!signals.length) return out(`dream: no recent findings in the last ${days} day(s); nothing to propose ($0)`)
  const prompt = buildDreamPrompt(signals, days)
  if (args.opt.dry) return out(`dream (dry): ${signals.length} source(s), ${signals.reduce((n, s) => n + s.lines.length, 0)} finding(s)\n${prompt}`)
  const model = optString(args, 'model') ?? 'sonnet'
  const r = spawnSync('claude', ['-p', '--model', model, '--effort', 'medium', '--max-turns', '15', '--allowedTools', 'Read,Grep,Glob,Edit,Write', prompt], { cwd: ROOT, encoding: 'utf8' })
  if (r.status !== 0) fail(`dream: claude failed (exit ${r.status ?? 1}): ${(r.stderr || r.stdout || '').trim().slice(0, 300)}`)
  const changed = (git(['status', '--porcelain', '--', '.rig/guides', '.rig/rules.json', 'CLAUDE.md']) ?? '').trim()
  if (!changed) return out('dream: no harness changes proposed')
  if (!args.opt.pr) return out(`dream: proposed harness updates (review locally):\n${changed}`)
  const date = new Date().toISOString().slice(0, 10)
  const branch = `rig/dream-${date}`
  git(['checkout', '-B', branch])
  git(['add', '.rig/guides', '.rig/rules.json', 'CLAUDE.md'])
  git(['commit', '-m', `chore(rig): daily dream improvements (${date})`])
  const push = git(['push', '-u', 'origin', branch])
  if (push === null) return out(`dream: committed on ${branch} (no remote to push)`)
  const pr = spawnSync('gh', ['pr', 'create', '--title', `chore(rig): daily dream improvements (${date})`, '--body', `Automated daily dreaming (RSI) pass over ${signals.length} finding source(s) from the last ${days} day(s).`], { cwd: ROOT, encoding: 'utf8' })
  out(pr.status === 0 ? `dream: opened PR ${pr.stdout.trim()}` : `dream: pushed ${branch}; open PR manually (${(pr.stderr || '').trim()})`)
}
