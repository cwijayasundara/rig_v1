// The ai-review gate judges each review's text in code (independent review a14b676, finding 2): a malformed, truncated or
// contradictory answer is unavailable evidence, never a pass; a well-formed medium-only or pre-existing-only answer passes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseReviewReport, reviewDecision } from './reviewgate.ts'
import { sdlc } from './testkit.ts'

const decide = (text: string): string => reviewDecision(parseReviewReport(text))
const H = '- [severity: high] src/a.ts:12: the lock is never released → release it in finally'
const M = '- [severity: medium] src/a.ts:3: vague name → rename'

test('a well-formed review passes unless ## Findings has a critical or high item', () => {
  assert.equal(decide('verdict: pass\n'), 'pass', 'a bare pass')
  assert.equal(decide('verdict: pass\n## Findings\n## Pre-existing\n'), 'pass', 'empty sections')
  assert.equal(decide(`verdict: changes-needed\n## Findings\n${M}\n## Pre-existing\n`), 'pass', 'a medium finding is for the person')
  assert.equal(decide(`verdict: pass\n## Findings\n## Pre-existing\n- [severity: high] old.ts:1: x → y\n`), 'pass', 'pre-existing never fails it')
  assert.equal(decide(`Here is my review.\n\nverdict: changes-needed\n## Findings\n${H}\n`), 'block', 'a high finding blocks')
  assert.equal(decide(`verdict: changes-needed\n## Findings\n- [severity: critical] a.py:1-4: injection → bind it\n`), 'block')
})

test('review-gate --observe warns and exits 0 on a block or an unusable review; without it both fail', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-obs-')), f = path.join(dir, 'r.md')
  for (const text of [`verdict: changes-needed\n## Findings\n${H}\n`, 'the model ran out of turns']) {
    fs.writeFileSync(f, text)
    assert.equal(sdlc(dir, ['review-gate', f]).code, 1)
    const r = sdlc(dir, ['review-gate', f, '--observe'])
    assert.equal(r.code, 0, r.stdout)
    assert.match(r.stdout, /::warning::observe-only, not blocking: the review/)
    assert.doesNotMatch(r.stdout, /::error::/)
  }
})

test('an answer that is not a usable review never passes', () => {
  const invalid: [string, string][] = [
    ['', 'empty'],
    ['the model ran out of turns', 'no verdict line'],
    ['verdict: unknown\n', 'unknown verdict'],
    ['verdict: approved\n## Findings\n', 'unknown verdict word'],
    [`verdict: changes-needed\n## Issues\n${H}\n`, 'a high finding under an unexpected heading'],
    ['verdict: changes-needed\n## Findings\n', 'changes-needed with nothing to change'],
    [`verdict: pass\n## Findings\n${M}\n`, 'pass with an open finding'],
    ['verdict: changes-needed\n## Findings\n- [severity: hi', 'truncated finding'],
    ['verdict: changes-needed\n## Findings\n- [severity: low] a.ts:1: x → y\n', 'a severity outside the scale'],
    ['verdict: changes-needed\n## Findings\n- [severity: high] somewhere: x → y\n', 'a finding with no path:line'],
    [`verdict: pass\n## Findings\n## Pre-existing\n\nAlso, severity: high: the auth check is gone\n`.replace('## Pre-existing\n\n', ''), 'a high item outside the list'],
    ['verdict: pass\nverdict: changes-needed\n', 'two verdicts'],
  ]
  for (const [text, why] of invalid) assert.equal(decide(text), 'invalid', why)
})

test('the off-switch pass gates as a pass but is never reusable evidence', () => {
  const off = 'verdict: pass (rig is off: .rig/off.json is on main, or this PR adds only it and a code owner approves)\n'
  assert.equal(decide(off), 'pass')
  assert.equal(parseReviewReport(off).off, true)
  assert.equal(decide(off + `## Findings\n${H}\n`), 'invalid', 'an off pass carries nothing else')
})

test('review-gate exits 0 only on a pass, and --evidence only on a valid review that is not the off switch', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rgate-')), f = (name: string, text: string): string => { const p = path.join(dir, name); fs.writeFileSync(p, text); return p }
  const run = (...a: string[]) => sdlc(dir, ['review-gate', ...a])
  assert.equal(run(f('ok.md', `verdict: changes-needed\n## Findings\n${M}\n`), '--label', 'AI review').code, 0)
  const high = run(f('high.md', `verdict: changes-needed\n## Findings\n${H}\n`), '--label', 'AI review')
  assert.equal(high.code, 1); assert.match(high.stdout, /::error::the AI review reported critical or high findings/)
  const bad = run(f('bad.md', 'verdict: unknown\n'), '--label', 'security review')
  assert.equal(bad.code, 1); assert.match(bad.stdout, /::error::the security review is not a usable review: unknown verdict/)
  const none = run(path.join(dir, 'missing.md'), '--label', 'AI review')
  assert.equal(none.code, 1); assert.match(none.stdout, /no verdict line \(did claude run\? check CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY\)/)
  assert.equal(run(path.join(dir, 'high.md'), '--evidence').code, 0, 'a failed but valid review is evidence for the next push')
  assert.equal(run(f('off.md', 'verdict: pass (rig is off: x)\n'), '--evidence').code, 1, 'an off pass reviewed nothing')
  assert.equal(run(path.join(dir, 'bad.md'), '--evidence').code, 1)
})
