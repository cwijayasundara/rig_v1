// The ai-review gate (independent review a14b676, finding 2): CI judges each review's text here, not with grep, so a malformed,
// truncated or contradictory answer is unavailable evidence, never a pass. The workflow runs the base branch's copy (.rig/bin).
import fs from 'node:fs'
import { out, optString, type Args } from './core.ts'

export type ReviewFinding = { severity: 'critical' | 'high' | 'medium'; where: string; text: string }
export type ReviewReport = { verdict: 'pass' | 'changes-needed' | null; off: boolean; findings: ReviewFinding[]; errors: string[] }

// The shape both CI prompts ask for: '- [severity: critical|high|medium] path:line: problem → fix'.
const FINDING = /^- \[severity: (critical|high|medium)\] (\S+?:\d+(?:[-–]\d+)?):? (\S.*)$/
const SECTIONS = ['Findings', 'Pre-existing']
const cut = (s: string): string => s.trim().slice(0, 80)

export function parseReviewReport(text: string): ReviewReport {
  const r: ReviewReport = { verdict: null, off: false, findings: [], errors: [] }
  const lines = text.replace(/\r/g, '').split('\n'), at = lines.findIndex(l => /^verdict:/.test(l))
  if (at < 0) return { ...r, errors: ['no verdict line'] }
  const v = /^verdict: (pass|changes-needed)(?: \((rig is off\b.*)\))?\s*$/.exec(lines[at] ?? '')
  if (!v) return { ...r, errors: [`unknown verdict: ${cut(lines[at] ?? '')}`] }
  r.verdict = v[1] as 'pass' | 'changes-needed'; r.off = Boolean(v[2])
  const rest = lines.slice(at + 1)
  if (r.off) return rest.some(l => l.trim()) ? { ...r, errors: ['an off-switch pass carries nothing else'] } : r
  let section = ''
  for (const line of rest) {
    if (/^verdict:/.test(line)) { r.errors.push('a second verdict line'); continue }
    const h = /^(#{1,6})\s+(.*?)\s*$/.exec(line)
    if (h) { section = h[2] ?? ''; if (h[1] !== '##' || !SECTIONS.includes(section)) r.errors.push(`unexpected heading: ${cut(line)}`); continue }
    const m = section === 'Findings' ? FINDING.exec(line.trim()) : null
    if (m) { r.findings.push({ severity: m[1] as ReviewFinding['severity'], where: m[2] ?? '', text: m[3] ?? '' }); continue }
    if (section === 'Findings' && /^\s*[-*\d]/.test(line)) r.errors.push(`malformed finding: ${cut(line)}`)
    // A critical or high item anywhere but a well-formed finding or ## Pre-existing cannot be judged, so it is never passed.
    else if (section !== 'Pre-existing' && /severity:\s*(critical|high)\b/i.test(line)) r.errors.push(`a critical or high item outside the findings list: ${cut(line)}`)
  }
  if (r.verdict === 'pass' && r.findings.length) r.errors.push('verdict pass with items under ## Findings')
  if (r.verdict === 'changes-needed' && !r.findings.length) r.errors.push('verdict changes-needed with nothing under ## Findings')
  return r
}

export const reviewDecision = (r: ReviewReport): 'pass' | 'block' | 'invalid' =>
  r.errors.length ? 'invalid' : r.findings.some(f => f.severity !== 'medium') ? 'block' : 'pass'

// review-gate <file> [--label <name>] [--evidence] [--observe]: exit 0 on a pass; with --evidence, 0 on any valid review that was not the off switch; with --observe a block or an unusable review is a warning and exits 0 (shadow mode).
export function cmdReviewGate(args: Args): void {
  const file = args.pos[0] ?? '', label = optString(args, 'label') ?? 'review', tag = args.opt.observe ? '::warning::observe-only, not blocking: ' : '::error::'
  let text = ''
  try { text = fs.readFileSync(file, 'utf8') } catch { /* missing: no verdict line */ }
  const r = parseReviewReport(text), d = reviewDecision(r)
  if (args.opt.evidence) { process.exitCode = d !== 'invalid' && !r.off ? 0 : 1; return }
  if (d === 'pass') return out(`the ${label} passed${r.off ? ' (rig is off)' : `: ${r.findings.length} medium finding(s) for the person`}`)
  process.exitCode = args.opt.observe ? 0 : 1
  if (d === 'block') return out(`${tag}the ${label} reported critical or high findings: ${r.findings.filter(f => f.severity !== 'medium').map(f => f.where).join(', ')}`)
  out(`${tag}the ${label} is not a usable review: ${r.errors.join('; ')}${r.errors[0] === 'no verdict line' ? ' (did claude run? check CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY)' : ''}`)
}
