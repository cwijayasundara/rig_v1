// Core neutrality (spec 2026-10-16 §10.1): tool and command names live in templates/stacks/, never in core scripts.
// The three pattern tables in sensors.ts match language idioms in a diff (data, not invocations) and are left out.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const DIR = import.meta.dirname
const DENY = /\b(?:mvn|cargo|dotnet|npm|npx|pip|gradle|eslint|tsc|pytest|jest|vitest|go test)\b/
const PATTERN_TABLES = /export const (?:TAMPER_PATTERNS|SUPPRESSIONS)[\s\S]*?\n\]\n|const CONFIG_FILE = .*\n/g

test('no core script names a language tool or command', () => {
  const hits: string[] = []
  for (const f of fs.readdirSync(DIR).filter(n => n.endsWith('.ts') && !n.endsWith('.spec.ts') && n !== 'testkit.ts')) {
    const text = fs.readFileSync(path.join(DIR, f), 'utf8').replace(PATTERN_TABLES, '')
    text.split('\n').forEach((line, i) => { if (DENY.test(line) && !line.includes('// package-script runner')) hits.push(`${f}:${i + 1}: ${line.trim()}`) })
  }
  assert.deepEqual(hits, [])
})

test('the size cap counts non-spec scripts and holds', () => {
  const total = fs.readdirSync(DIR).filter(n => n.endsWith('.ts') && !n.endsWith('.spec.ts') && n !== 'testkit.ts')
    .reduce((n, f) => n + fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\n$/, '').split('\n').length, 0)
  assert.ok(total <= SCRIPTS_CAP, `scripts are ${total} lines (cap ${SCRIPTS_CAP})`)
})
const SCRIPTS_CAP = 15000 // raised to 15000 on the owner's say-so 2026-12-19 (targets, stage waits and the pilot verdict, scripts/stages.ts; scripts were 13047); raised to 13000 on the owner's say-so 2026-11-23 (holdout route check, sensor-cited behaviours, chart run audit fixes); raised to 12000 on the owner's say-so 2026-11-14 (raise the harness to 15000 lines; W1 onward of the 2026-11-14 proposals); raised to 10500 by the maintainer on 2026-11-12 for the three-gates work C4-C6 (mutation score fixes, approval summary, review audits); raised to 10000 on the owner's say-so 2026-11-08 (waves 2 and 3 of the intent map incorporations, inside the 12000 harness cap); raised to 9500 on the owner's say-so 2026-11-08 (raise the harness to 12000 lines; intent map wave 1 made scripts 9024); raised to 9000 on the owner's say-so 2026-11-01 (scripts were 8333 lines); measured 2026-10-30: 8184 lines with `report --github` (human approvals, comments and wait per merged PR, the code-review article's guardrail; nothing native computes it), cap raised on the owner's say-so; before that, 8130, measured 2026-10-29: `chart next`, the superpowers check, the settled-intent line (intentSettled) and the review fixes to them, 8123 lines; before that Windows commands in Git bash and the app's process tree reaped with taskkill (runs.ts SHELL, app.ts reap). History: `git log -L26,26:scripts/neutrality.spec.ts`
