import { defaultRegistry } from './registry.ts'
// The PR body (proposal 2026-10-25 A1): why in one sentence, the behaviours, blast radius, door, evidence, and the outline the pr skill wrote.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prBody, evidenceLinks } from './prbody.ts'
import type { RunRow } from './runs.ts'

const intent = '---\nslug: demo\n---\n# Demo\n\n## Intent\n\nUsers cannot export a report. They need a CSV so finance can reconcile. Done is a download button.\n\n## Open questions\nnone\n'
const spec = '# Spec\n\n## Behaviours\n- B1: export downloads a CSV\n- B2: empty report exports a header row\n\n## Blast radius\n- src/export/\n- test/export.test.ts\n\n## Open questions\nnone\n'
const plan = '# Plan\n\n## Files\n- src/export/csv.ts\n\n## Contracts\nnone\n'
const risk = { tier: 0 as const, reasons: [] }
const verify = { at: '2026-10-25T10:00:00Z', tree: 'abc', base: 'main', pass: true, blocks: ['tests', 'lint'] }

test('the body opens with one-sentence Why taken from the intent', () => {
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk })
  assert.match(b, /## Why the change\n\nUsers cannot export a report\.\n/)
  assert.doesNotMatch(b, /finance/)
})

test('the body lists behaviours and the blast radius from the spec', () => {
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk })
  assert.match(b, /- B1: export downloads a CSV\n- B2: empty report exports a header row/)
  assert.match(b, /## Blast radius\n\n- src\/export\/\n- test\/export\.test\.ts/)
})

test('the door is two-way without contracts and one-way when the plan edits one', () => {
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: '', risk }), /Door: two-way/)
  const withContract = plan.replace('none', '- .rig/contracts/api.yaml')
  assert.match(prBody({ intent, spec, plan: withContract, verify, outline: '', review: '', risk }), /Door: one-way \(contracts: \.rig\/contracts\/api\.yaml\)/)
})

test('the evidence quotes verify.json, and a missing verify says so', () => {
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: '', risk }), /## Evidence\n\nverify: pass on tree abc \(tests, lint\)/)
  assert.match(prBody({ intent, spec, plan, verify: null, outline: '', review: '', risk }), /verify: none/)
})

test('the outline the skill wrote is appended, and absent sections stay out', () => {
  const b = prBody({ intent, spec, plan, verify, outline: '## Change outline\n\n```diff\n+ src/export/csv.ts\n```\n', review: '', risk })
  assert.match(b, /## Change outline\n\n```diff/)
  assert.doesNotMatch(prBody({ intent, spec, plan, verify, outline: '', review: '', risk }), /Change outline/)
})

test('an intent with no text still gives a body', () => {
  const b = prBody({ intent: '', spec: '', plan: '', verify: null, outline: '', review: '', risk })
  assert.match(b, /## Why the change\n\nnone recorded/)
})

const review = 'verdict: changes-needed\n## Findings\n- [severity: high] [category: tests] a.ts:1: p → f → fixed (confirmed)\n- [severity: medium] [category: data] b.ts:2: q → g → reopened: still drops rows\n## Dismissed\n- c.ts:3 r → dismissed: spec B2 says so\n## Unverifiable\n- the CSV opens in Excel → settle by: a journey\n'

test('Risk shows the tier and its reasons, and a tier 0 says so', () => {
  const b = prBody({ intent, spec, plan, verify, outline: '', review, risk: { tier: 1, reasons: ['one-way door', '1 finding still open'] } })
  assert.match(b, /## Risk\n\nTier 1\n\n- one-way door\n- 1 finding still open\n/)
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: '', risk }), /## Risk\n\nTier 0: none of the signals\n/)
})

test('How to revert depends on the door', () => {
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: '', risk }), /## How to revert\n\nRevert the change: `git revert <sha>` for a plain commit on the trunk, or `git revert -m 1 <merge sha>` for a merge commit\./)
  assert.match(prBody({ intent, spec, plan: plan.replace('none', '- api.yaml'), verify, outline: '', review: '', risk }), /## How to revert\n\nReverting the code does not undo the contract change to api\.yaml/)
})

test('What the checks would miss quotes the Unverifiable list, and says so when there is none', () => {
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review, risk }), /## What the checks would miss\n\n- the CSV opens in Excel → settle by: a journey/)
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: 'verdict: pass\n', risk }), /## What the checks would miss\n\nnothing the reviewer named/)
})

test('no review.md is never read as a clean one', () => {
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: '', risk }), /## What the checks would miss\n\nno review\.md/)
})

test('amendments recorded after approval are listed under their own heading, and "none" adds nothing', () => {
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk, amendments: '## Amendments\n- A1 (B2): an empty report also exports a BOM.\n' })
  assert.match(b, /## Amendments after approval\n\n- A1 \(B2\): an empty report also exports a BOM\./)
  assert.doesNotMatch(prBody({ intent, spec, plan, verify, outline: '', review: '', risk, amendments: '## Amendments\nnone\n' }), /Amendments/)
})

// shop_app cart-storage 2026-10-27: the spec listed five files one per line without bullets and the body said "none recorded"; the revert text always said -m 1.
test('the blast radius reads path lines without bullets, and the revert text fits a plain commit as well as a merge', () => {
  const plain = spec.replace('- src/export/\n- test/export.test.ts', 'src/export/csv.ts\ntest/export.test.ts')
  assert.match(prBody({ intent, spec: plain, plan, verify, outline: '', review: '', risk }), /## Blast radius\n\n- src\/export\/csv\.ts\n- test\/export\.test\.ts/)
  assert.doesNotMatch(prBody({ intent, spec: plain, plan, verify, outline: '', review: '', risk }), /none recorded/)
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk })
  assert.match(b, /`git revert <sha>`/)
  assert.match(b, /`git revert -m 1 <merge sha>`/)
})

// Verification evidence item 2: the Evidence section shows what the recorded runs show, not what anyone claims.
const run = (o: Partial<RunRow>): RunRow => ({ at: 't', cmd: 'pytest -q', exit: 0, ms: 1, tail: '', source: 'ship', ...o })
const evidence = (runs: RunRow[], tests?: string): string => { const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk, runs, tests }); return b.slice(b.indexOf('## Evidence')).split('\n## Check before')[0]! }

test('evidence quotes the failure lines of the red run on the base, and flags a red that is only a missing import or symbol', () => {
  const assertion = evidence([run({ cwd: '/tmp/rig-red-1', tail: '..\n' }), run({ cwd: '/tmp/rig-red-1', exit: 1, expectFail: true, tail: 'collected 3 items\nFAILED tests/test_export.py::test_b1_downloads - AssertionError: no csv\n1 failed, 2 passed' })])
  assert.match(assertion, /Red proof: the change's tests ran on the base code and failed \(exit 1, `pytest -q`\):\n\n```\nFAILED tests\/test_export.py::test_b1_downloads - AssertionError: no csv\n1 failed, 2 passed\n```/)
  assert.doesNotMatch(assertion, /Weak red/)
  const weak = (tail: string): boolean => /Weak red/.test(evidence([run({ cwd: '/tmp/r', exit: 1, expectFail: true, tail })]))
  assert.ok(weak("E   ModuleNotFoundError: No module named 'cart.errors'\n!!! Interrupted: 1 error during collection !!!"), 'pytest')
  assert.ok(weak("✖ test/cart.test.mjs (54ms)\nSyntaxError: The requested module '../src/cart.js' does not provide an export named 'clear'\nnot ok 1"), 'node --test: a file that fails to load prints ✖ too')
  assert.ok(weak('FAIL test/cart.test.ts\nError: Failed to load url ../src/cart (resolved id: ../src/cart). Does the file exist?'), 'vitest')
  assert.ok(weak("src/cart.test.ts(1,10): error TS2305: Module '\"./cart\"' has no exported member 'clear'."), 'tsc')
  assert.ok(weak('./cart_test.go:9:2: undefined: Clear\nFAIL\tshop/cart [build failed]'), 'go')
  assert.ok(weak("error CS0103: The name 'Clear' does not exist in the current context"), 'dotnet')
  assert.ok(weak('error[E0425]: cannot find function `clear` in this scope\nerror: could not compile `cart`'), 'rust')
  assert.ok(!weak('✖ clear empties the cart (2ms)\n  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:\n  3 !== 0'), 'node assertion')
  assert.ok(!weak("--- FAIL: TestClear (0.00s)\n    cart_test.go:12: got 3, want 0\nFAIL"), 'go assertion')
  assert.match(evidence([]), /Red proof: no run of the new tests on the base code is recorded\./)
})

test('a red run that passed on the base (red-proof waived) is never reported as failing, and a refactor shows its green proof', () => {
  const waived = evidence([run({ cwd: '/tmp/r', exit: 0, expectFail: true, tail: '3 passed' })])
  assert.match(waived, /Red proof: none\. The new tests passed on the base code \(`pytest -q`\), and verify passed only because red-proof was waived\./)
  assert.doesNotMatch(waived, /and failed/)
  assert.match(evidence([run({ sensor: 'red-proof', cwd: '/tmp/r', tail: 'ok' }), run({ sensor: 'red-proof', cwd: '/tmp/r', tail: '5 passed' })]), /Green proof \(refactor\): the change's tests ran on the base code and passed, `pytest -q`\./)
})

test('evidence lists the latest head-tree run of each check by sensor id, never a base-tree run or an older run', () => {
  const e = evidence([run({ sensor: 'unit', exit: 1, tail: '1 failed' }), run({ sensor: 'red-proof', cwd: '/tmp/r', tail: 'base ok' }), run({ sensor: 'unit', tail: '\x1b[32m12 passed\x1b[0m\n' }), run({ sensor: 'sast', cmd: 'semgrep scan', exit: 1, tail: 'finding: sql injection in @scope/pkg' })])
  assert.match(e, /Checks on the head tree \(the latest verify's run of each\):\n\n- unit: pass, `12 passed`\n- sast: fail \(exit 1\), `finding: sql injection in @scope\/pkg`/)
  assert.doesNotMatch(e, /base ok|1 failed/)
})

test('a check that exited 0 after saying it did not run here is "not run here", never "pass"', () => {
  const e = evidence([run({ sensor: 'layers', tail: 'layers: not enforced here (no approved layers config)' }), run({ sensor: 'sast', tail: 'sast: Semgrep does not run here (missing or broken), so CI scans this change' }), run({ sensor: 'lint', tail: 'All checks passed! Nothing to run here is skipped' })])
  assert.match(e, /- layers: not run here, /)
  assert.match(e, /- sast: not run here, /)
  assert.match(e, /- lint: pass, /)
})

test("only the latest verify's runs count: a check it did not re-run is not shown from an earlier verify", () => {
  const b = prBody({ intent, spec, plan, verify: { ...verify, from: '2026-10-29T10:00:00.000Z' }, outline: '', review: '', risk, runs: [run({ at: '2026-10-28T09:00:00.000Z', sensor: 'lint', exit: 1, tail: 'old lint failure' }), run({ at: '2026-10-29T10:00:01.000Z', sensor: 'unit', tail: '12 passed' })] })
  assert.match(b, /- unit: pass/)
  assert.doesNotMatch(b, /old lint failure/)
})

test("a test's output can never close the evidence fence", () => {
  const e = evidence([run({ cwd: '/tmp/r', exit: 1, expectFail: true, tail: 'diff:\n```\n## Not code anymore' })])
  assert.match(e, /````\ndiff:\n```\n## Not code anymore\n````/)
})

test('evidence names each behaviour no test of the change names, by the traceability rule', () => {
  assert.match(evidence([], 'def test_b1_downloads_csv(): """B1"""'), /No test this change adds or edits names B2: check those behaviours by hand\./)
  assert.match(evidence([], '# B1 csv\ntest("B2 empty report", ...)'), /Every behaviour \(B1, B2\) is named by a test this change adds or edits\./)
  assert.match(evidence([], 'b1 = Basket(); b2 = Basket(); color = "#b1ff00"; B12'), /names B1, B2/, 'lowercase names and B12 are not B1')
  assert.doesNotMatch(evidence([]), /behaviour/, 'no test text given: no claim either way')
})

test('a review.md that records no agent review says so, instead of "nothing the reviewer named"', () => {
  const skipped = 'reviewer: none\nverdict: pass\n## Findings\n\n## One thing\nNot reviewed by an agent: tier 0.\n'
  const b = prBody({ intent, spec, plan, verify, outline: '', review: skipped, risk })
  assert.match(b, /## What the checks would miss\n\nNo agent reviewed this change \(tier 0\)/)
  assert.doesNotMatch(b, /nothing the reviewer named/)
})

test('claims suggestions and the Repro count appear in Evidence; without claims the body is unchanged', () => {
  const review = 'verdict: changes-needed\n## Findings\n- [severity: high] [category: tests] src/a.ts:1: p. Repro: node --test t.js → f\n- [severity: medium] [category: tests] src/b.ts:2: q → f\n'
  const claims = [{ rule: 'C2' as const, claim: 'x', status: 'suggest' as const, detail: 'src/a.ts unchanged' }, { rule: 'C1' as const, claim: 'y', status: 'ok' as const, detail: 'fine' }]
  const plain = prBody({ intent, spec, plan, verify, outline: '', review, risk })
  const b = prBody({ intent, spec, plan, verify, outline: '', review, risk, claims })
  assert.match(b, /Claims: 2 finding\(s\), 1 with a Repro\./)
  assert.match(b, /- C2: src\/a\.ts unchanged/)
  assert.doesNotMatch(b, /C1: fine/)
  assert.doesNotMatch(plain, /Claims:/)
})

test('a body with claims but no findings and no suggestions adds nothing', () => {
  const b = prBody({ intent, spec, plan, verify, outline: '', review: 'reviewer: none\nverdict: pass\n', risk, claims: [] })
  assert.doesNotMatch(b, /Claims:/)
})

// Step 1 leftover (2026-11-03): the reviewer sees which behaviours rest on a value nobody at the client said.
test('the evidence names behaviours that cite a proposed ledger row or carry the marker, and says nothing when none do', () => {
  const spec2 = spec.replace('- B1: export downloads a CSV\n- B2: empty report exports a header row', '- B1 (FR-1): export downloads a CSV\n- B2 (FR-1, AC-1.2): at most 500 rows\n- B3: header is bold (proposed at chart)')
  const requirements = '# Requirements: demo\n\n- AC-1.1 [rule] prd.md:5 "WHEN a THE SYSTEM SHALL b"\n- AC-1.2 [rule, proposed] prd.md:6 "WHEN c THE SYSTEM SHALL cap at 500"\n'
  const note = (spec3: string, req?: string): string => prBody({ intent, spec: spec3, plan, verify, outline: '', review: '', risk, ...(req === undefined ? {} : { requirements: req }) })
  assert.match(note(spec2, requirements), /Rests on values nobody at the client said: B2 \(cites AC-1\.2\), B3 \(marked\)\. Ask the owner/)
  assert.doesNotMatch(note(spec2, requirements.replace(', proposed', '')), /B2 \(cites/)
  assert.match(note(spec2.replace('(proposed at chart)', '(proposed at start)'), requirements), /B3 \(marked\)/, 'an answer the agent took at start, with no person asked, is listed for the PR reviewer')
  const free = spec + '\n## Decisions\n- refunds of a cancelled order return 409 (proposed at start)\n- a person chose this\n'
  const b = note(free, undefined)
  assert.match(b, /answered at start, with no person asked[^\n]*\n- refunds of a cancelled order return 409 \(proposed at start\)/, 'a free-text change with no requirements still lists its start answers')
  assert.doesNotMatch(b, /a person chose this/)
  assert.doesNotMatch(note(spec), /Rests on/)
  assert.doesNotMatch(note(spec, requirements), /Rests on/)
})

test('a legacy alias never matches inside a longer id', () => {
  const requirements = '# Requirements: demo\n\n- FR-1.1 (AC-1.1) [rule, proposed] prd.md:5 "WHEN a THE SYSTEM SHALL b"\n'
  const body = prBody({ intent, spec: spec.replace('- B1: export downloads a CSV\n- B2: empty report exports a header row', '- B1 (AC-1.1): a\n- B4 (AC-1.12): b'), plan, verify, outline: '', review: '', risk, requirements })
  assert.match(body, /Rests on values nobody at the client said: B1 \(cites AC-1\.1\)\. Ask/)
})

test('an intent-map receipt becomes its own section, and no receipt leaves the body unchanged', () => {
  const receipt = '- R1 formal: C2 holds, C3 holds\n- T1 empirical: E1 evidence @ 8b8b70f (evidence, not proof)'
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk, intentMap: receipt })
  assert.match(b, /## Intent map\n\n- R1 formal: C2 holds, C3 holds\n- T1 empirical: E1 evidence @ 8b8b70f \(evidence, not proof\)\n/)
  assert.ok(b.indexOf('## Evidence') < b.indexOf('## Intent map'))
  assert.equal(prBody({ intent, spec, plan, verify, outline: '', review: '', risk, intentMap: '' }), prBody({ intent, spec, plan, verify, outline: '', review: '', risk }))
  assert.doesNotMatch(prBody({ intent, spec, plan, verify, outline: '', review: '', risk }), /Intent map/)
})

test('the PR body says when the tests were frozen and each re-freeze\'s why, or that they were not frozen', () => {
  const row = (commit: string, why: string) => ({ at: '2026-11-12T10:00:00Z', commit, files: [], why })
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk, freeze: [row('abcdef1234567', 'hand-off'), row('1234567abcdef', 'B2 asserted the wrong value')] })
  assert.match(b, /Tests frozen at abcdef1 by the test writer\nre-frozen: B2 asserted the wrong value/)
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: '', risk, freeze: [] }), /Tests not frozen \(no test-writer hand-off\)/)
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: '', risk }), /Tests not frozen \(no test-writer hand-off\)/)
})

test('the PR body cleans a re-freeze why and lists dropped tests', () => {
  const row = (why: string, dropped?: string[]) => ({ at: 'x', commit: 'abcdef1234567', files: [], why, ...(dropped ? { dropped } : {}) })
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk, freeze: [row('hand-off'), row('a `bad`\n## Evidence <b>', ['tests/b.test.js'])] })
  assert.match(b, /re-frozen: a 'bad' ## Evidence _b_ \(dropped: tests\/b\.test\.js\)/)
  assert.doesNotMatch(b, /`bad`/)
})

test('the Evidence section reports the hidden acceptance cases from verify.json', () => {
  assert.match(prBody({ intent, spec, plan, verify: { ...verify, holdout: { passed: 3, total: 4 } }, outline: '', review: '', risk }), /Holdout: 3\/4 hidden acceptance cases pass/)
  assert.doesNotMatch(prBody({ intent, spec, plan, verify, outline: '', review: '', risk }), /Holdout:/)
})

test('the evidence says the mutation score on changed lines when the mutation-diff sensor ran, and says nothing otherwise', () => {
  const tail = 'src/a.ts:4 EqualityOperator\nmutation: 7/8 killed on changed lines (score 0.88, min 0.8)'
  assert.match(evidence([run({ sensor: 'mutation-diff', cmd: 'x', tail })]), /^Mutation: 7\/8 on changed lines \(score 0\.88\)$/m)
  assert.doesNotMatch(evidence([run({ sensor: 'unit', tail: '12 passed' })]), /Mutation:/)
  assert.match(evidence([run({ sensor: 'mutation-diff', tail: 'mutation: no mutants on changed lines' })]), /^Mutation: no mutants on changed lines$/m)
  assert.doesNotMatch(evidence([]), /Mutation:/)
})

test('the body ends its review section with exactly three check questions Q1-Q3, the same every time', () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => ({ n: i + 1, text: i === 0 ? 'export function exportCsv() {' : '  x' }))
  const changes = [{ file: 'src/export/csv.ts', status: 'M' as const, added: lines(5), removed: [] }]
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk, changes })
  assert.match(b, /## Check before approving\n\n[^\n]*approving review[^\n]*\n\nQ1: What breaks if `exportCsv` in src\/export\/csv\.ts returns early\?\nQ2: Which behaviour \(B1, B2\) does src\/export\/csv\.ts serve\?\nQ3: Which test fails if src\/export\/csv\.ts lines 1-5 are reverted\?/)
  assert.match(b, /a sample of merged changes is audited/); assert.doesNotMatch(b, /the audit checks they are right|seed/i)
  assert.equal(b.match(/^Q\d:/gm)?.length, 3)
  assert.equal(prBody({ intent, spec, plan, verify, outline: '', review: '', risk, changes }), b)
})

// N5/N6 (proposal 2026-11-14): agent reports and cost in the PR body; a BLOCKED agent or --draft makes it a draft.
const row = (o: Partial<import('./agents.ts').AgentRow> = {}): import('./agents.ts').AgentRow => ({ id: 't1', agent: 'rig:builder', model: 'haiku', at: '2026-11-14T00:00:00Z', status: 'DONE', note: '', tokens: 1200, toolUses: 7, ms: 90000, ...o })

test('a DONE_WITH_CONCERNS agent lists its note under what the checks would miss, and ## Agents shows its cost', () => {
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '# Review\nverdict: pass\n', risk, agents: [row({ status: 'DONE_WITH_CONCERNS', note: 'no test for empty input' }), row({ id: 't2', status: null, tokens: null })] })
  assert.match(b, /## What the checks would miss\n\n- rig:builder \(haiku\): no test for empty input/)
  assert.match(b, /## Agents\n\n- rig:builder on haiku: DONE_WITH_CONCERNS, 1200 tokens, 7 tool uses, 1\.5 min\n- rig:builder on haiku: no report, \? tokens, 7 tool uses, 1\.5 min/)
  assert.match(b, /Total: 2 launches, 1200 tokens, 3\.0 min \(some unknown\)/)
})

test('DONE_WITH_CONCERNS lines show under what the checks would miss with no review.md and with reviewer: none too', () => {
  const agents = [row({ status: 'DONE_WITH_CONCERNS', note: 'no test for empty input' })]
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: '', risk, agents }), /## What the checks would miss\n\nno review\.md\n- rig:builder \(haiku\): no test for empty input/)
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: 'reviewer: none\n', risk, agents }), /## What the checks would miss\n\nNo agent reviewed[^\n]*\n- rig:builder \(haiku\): no test for empty input/)
})

test('a BLOCKED agent or a draft reason starts the body with the draft banner', () => {
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: '', risk, agents: [row({ status: 'BLOCKED', note: 'no API key' })] }), /^> Draft: blocked\. no API key\n/)
  assert.match(prBody({ intent, spec, plan, verify, outline: '', review: '', risk, draft: 'budget spent' }), /^> Draft: blocked\. budget spent\n/)
})

test('no agents means no ## Agents section and no banner', () => {
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk })
  assert.doesNotMatch(b, /## Agents|Draft: blocked/)
})

test('plan amendments after build are listed under their own heading, and none says none', () => {
  const base = { intent, spec, plan, verify, outline: '', review: '', risk }
  assert.match(prBody({ ...base, planChanges: ['- abc1234 plan(demo): spec and plan'] }), /## Plan changes after build\n\n- abc1234 plan\(demo\): spec and plan/)
  assert.match(prBody({ ...base, planChanges: [] }), /## Plan changes after build\n\nnone/)
  assert.doesNotMatch(prBody(base), /Plan changes after build/)
})

test('a re-freeze that dropped no test is a re-freeze, not a weakened test', () => {
  const frozen = [{ commit: 'abcdef1234', why: 'hand-off' }, { commit: 'bcdef12345', why: 'import order fixed by ruff' }] as never
  const b = prBody({ intent, spec, plan, verify, outline: '', review: 'reviewer: none\n', risk, chart: 'chart-1 approved at 0123456789ab', freeze: frozen })
  assert.match(b, /- re-frozen: import order fixed by ruff/)
  assert.doesNotMatch(b, /weakened test/)
})

test('Review first leads the body: revision, worst consequence, independent evidence, uncertainty, and flags for weakened tests, waivers and amendments', () => {
  const frozen = [{ commit: 'abcdef1234', why: 'initial' }, { commit: 'bcdef12345', why: 'assertion was wrong', dropped: ['t/old.test.ts'] }] as never
  const b = prBody({ intent, spec, plan, verify: { ...verify, holdout: { passed: 2, total: 3 } }, outline: '', review: 'reviewer: none\n', risk: { tier: 2, reasons: ['edits a payment path', 'second reason'] }, chart: 'chart-1 approved at 0123456789ab', waivers: ['sast src/a.ts'], planChanges: ['- abc1234 plan(demo): spec and plan'], freeze: frozen })
  assert.ok(b.indexOf('## Review first') < b.indexOf('## Why the change'))
  assert.match(b, /Approved intent: chart-1 approved at 0123456789ab/)
  assert.match(b, /Highest consequence: tier 2, edits a payment path; door: two-way/)
  assert.doesNotMatch(b.split('## Why the change')[0]!, /second reason/)
  assert.match(b, /Independent evidence: 2\/3 hidden acceptance cases pass; verify pass/)
  assert.match(b, /Remaining uncertainty: 1 item\(s\), first: No agent reviewed this change/)
  assert.match(b, /weakened test: re-frozen, assertion was wrong \(dropped: t\/old\.test\.ts\)/)
  assert.match(b, /waiver: sast src\/a\.ts/)
  assert.match(b, /plan amendment abc1234 plan\(demo\): spec and plan/)
})

test('Review first says so when there is no chart, no hidden case and nothing to flag; it is absent when no chart line is given', () => {
  const base = { intent, spec, plan, verify, outline: '', review: '', risk }
  const b = prBody({ ...base, chart: 'none: not charted' })
  assert.match(b, /Approved intent: none: not charted/)
  assert.match(b, /Independent evidence: no hidden acceptance case ran/)
  assert.match(b, /Flags: none/)
  assert.doesNotMatch(prBody(base), /## Review first/)
})

test('Review first lists files to read in order: a small source edit and a contract ahead of a larger lockfile and snapshot', () => {
  const d = (file: string, n: number, status: 'A' | 'M' | 'R' = 'M') => ({ file, status, added: Array.from({ length: n }, (_, k) => ({ n: k + 1, text: 'x' })), removed: [] })
  const changes = [d('package-lock.json', 900), d('src/pay.ts', 4), d('src/pay.test.ts', 30), d('docs/a.md', 2), d('src/old.ts', 50, 'R'), d('__snapshots__/a.snap', 70), d('api/schema.json', 3)]
  const b = prBody({ intent, spec, plan: plan.replace(/## Contracts[\s\S]*?(?=\n## |$)/, '') + '\n## Contracts\n- api/schema.json\n', verify, outline: '', review: '', risk, chart: 'chart-1 approved at 0123456789ab', changes })
  const line = /Read in this order: (.*)/.exec(b)![1]!.split('; ').map(x => x.split(' ')[0])
  assert.deepEqual(line, ['api/schema.json', 'src/pay.ts', 'src/pay.test.ts', 'docs/a.md', 'package-lock.json', '__snapshots__/a.snap', 'src/old.ts'].map(x => x))
})

test('evidence links point at the branch runs, the base chart and hidden cases, and the frozen tests; no GitHub origin gives none', () => {
  const l = evidenceLinks('git@github.com:acme/shop.git\n', { base: 'main', branch: 'sdlc/x y', sprint: 3, frozen: 'abc1234' })
  assert.deepEqual(l, ['[CI runs for this branch](https://github.com/acme/shop/actions?query=branch%3Asdlc%2Fx%20y)', '[approved chart at main](https://github.com/acme/shop/tree/main/.rig/product/sprints/sprint-3)', '[hidden cases at main](https://github.com/acme/shop/tree/main/.rig/product/sprints/sprint-3/testplan)', '[tests frozen](https://github.com/acme/shop/commit/abc1234)'])
  assert.deepEqual(evidenceLinks('https://gitlab.com/a/b.git', { base: 'main', branch: 'b', sprint: null }).length, 0)
  assert.equal(evidenceLinks('https://github.com/a/b', { base: 'main', branch: 'b', sprint: null }).length, 1)
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk, chart: 'chart-3 approved at 0123456789ab', links: l })
  assert.match(b.split('## Why the change')[0]!, /Links: \[CI runs for this branch\].* · \[tests frozen\]/)
})

test('Review first shows the differential, lists an unapproved difference first under Flags, and says not applicable without one; the trace is linked', () => {
  const base = { intent, spec, plan, verify, outline: '', review: '', risk, chart: 'chart-1 approved at 0123456789ab' }
  const b = prBody({ ...base, differential: { line: '4 step(s) run, 1 difference(s), 0 approved, 1 unapproved', unapproved: ['D-total checkout total'] } })
  assert.match(b, /Differential: 4 step\(s\) run, 1 difference\(s\), 0 approved, 1 unapproved/)
  assert.match(b, /Flags: \n {2}- unapproved difference: D-total checkout total/)
  assert.match(prBody(base), /Differential: not applicable/)
  assert.ok(evidenceLinks('https://github.com/a/b', { base: 'main', branch: 'sdlc/x', sprint: null, slug: 'x', trace: true }).some(l => /journey trace\]\(https:\/\/github\.com\/a\/b\/tree\/sdlc%2Fx\/\.rig\/changes\/x\/evidence\/journeys\)/.test(l)))
})

test('Dependents section: files that import the change and are not in the spec\'s blast radius are listed with via, flagged, and an unread language is named', () => {
  const deps = { all: [{ file: 'src/export/a.ts', via: 'src/export/csv.ts' }, { file: 'src/billing/charge.ts', via: 'src/export/csv.ts' }], unsupported: ['svc/pay.go'], limited: false }
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk, chart: 'chart-1 approved at 0123456789ab', dependents: deps })
  const sec = /## Dependents \(computed\)\n\n([\s\S]*?)\n\n## Risk/.exec(b)![1]!
  assert.match(sec, /2 file\(s\) outside the diff import the changed code/)
  assert.match(sec, /Not in the spec's blast radius \(1\):\n- src\/billing\/charge\.ts \(via src\/export\/csv\.ts\)/)
  assert.doesNotMatch(sec, /- src\/export\/a\.ts/)
  assert.match(sec, /Not analysed .*: svc\/pay\.go/)
  assert.match(b, /1 dependent\(s\) outside the spec's blast radius \(see Dependents\)/)
  assert.doesNotMatch(prBody({ intent, spec, plan, verify, outline: '', review: '', risk }), /## Dependents/)
})

test('Interrogation: counts under Review first, each reproduced finding is a flag, and a tier 2 change with none recorded is flagged', () => {
  const base = { intent, spec, plan, verify, outline: '', review: '', chart: 'chart-1 approved at 0123456789ab' }
  const b = prBody({ ...base, risk, interrogate: { line: '3 found, 1 reproduced, 2 dismissed', reproduced: ['I-2 total drops tax (breaks B1): node check.js'] } })
  assert.match(b, /Interrogation: 3 found, 1 reproduced, 2 dismissed/)
  assert.match(b, /Flags: \n {2}- reproduced finding I-2 total drops tax \(breaks B1\): node check\.js/)
  const two = prBody({ ...base, risk: { tier: 2, reasons: ['edits a payment path'] } })
  assert.match(two, /Interrogation: not run/); assert.match(two, /tier 2 change: no interrogation recorded/)
  assert.doesNotMatch(prBody({ ...base, risk }), /Interrogation:/)
})

test('Dependents section: an existing test that imports the change is the regression set, never a dependent outside the blast radius', () => {
  const deps = { all: [{ file: 'tests/test_add_item.py', via: 'src/cart/main.py' }, { file: 'src/billing/charge.ts', via: 'src/export/csv.ts' }], unsupported: [], limited: false }
  const paths = { ...defaultRegistry().paths, tests: ['**/test_*.py'] }
  const b = prBody({ intent, spec, plan, verify, outline: '', review: '', risk, chart: 'chart-1 approved at 0123456789ab', dependents: deps, paths })
  const sec = /## Dependents \(computed\)\n\n([\s\S]*?)\n\n## Risk/.exec(b)![1]!
  assert.match(sec, /Existing tests that import the changed code, the regression set \(1\):\n- tests\/test_add_item\.py \(via src\/cart\/main\.py\)/)
  assert.match(sec, /Not in the spec's blast radius \(1\):\n- src\/billing\/charge\.ts/)
  assert.match(b, /1 dependent\(s\) outside the spec's blast radius/)
  const only = prBody({ intent, spec, plan, verify, outline: '', review: '', risk, dependents: { ...deps, all: deps.all.slice(0, 1) }, paths })
  assert.doesNotMatch(only, /outside the spec's blast radius|Not in the spec's blast radius/)
})
