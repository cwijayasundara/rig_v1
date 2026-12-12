// Skill-text pickups (proposal 2026-10-25 A2-A4): the rules live in the skills, so a spec pins that they stay there.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const text = (rel: string): string => fs.readFileSync(path.join(root, rel), 'utf8')

test('plan asks for end-to-end phases as a checkbox list, and points at the show-me views', () => {
  const plan = text('skills/plan/SKILL.md')
  assert.match(plan, /## Phases/)
  assert.match(plan, /- \[ \] Phase N/)
  assert.match(plan, /thin end-to-end step/)
  assert.match(plan, /templates\/show-me\.md/)
})

test('plan runs approve --check before handing the plan over', () => {
  assert.match(text('skills/plan/SKILL.md'), /approve <slug> --check/)
})

test('pr ends a local-only PR with the Next line and starts no further intent', () => {
  assert.match(text('skills/pr/SKILL.md'), /local-only.*Next: merge/s)
})

test('build ticks phases and resumes at the first unticked one', () => {
  assert.match(text('skills/build/SKILL.md'), /first unticked phase/)
})

test('the pr outline and the plan share one show-me template that has the diff, tree and call-tree views', () => {
  assert.match(text('skills/pr/SKILL.md'), /templates\/show-me\.md/)
  const t = text('templates/show-me.md')
  for (const w of ['`diff`', 'file tree', 'call tree']) assert.ok(t.includes(w), w)
})

test('start keeps open questions a person\'s, orders documents by recency and asks about the design system for UI', () => {
  const start = text('skills/start/SKILL.md')
  assert.match(start, /only a person closes an open question[^\n]*except under `asks: none`/)
  // asks: none (no plan gate): an open question is answered by the agent and listed in the PR, never a stop (2026-12-12 eval).
  assert.match(start, /For any change, an open question nobody is there to answer is not a stop: record your recommended answer under `## Decisions`[^\n]*`\(proposed at start\)`/)
  assert.match(start, /Stop only while `## Open questions` has an item a person must answer \(never under `asks: none`\)/)
  assert.match(start, /the latest wins/)
  assert.match(start, /design system/)
})

test('start reports the weight; plan writes light plans itself in 30 lines', () => {
  const start = text('skills/start/SKILL.md'), plan = text('skills/plan/SKILL.md')
  assert.match(start, /S weight <slug>/)
  assert.match(start, /--full/)
  assert.match(plan, /S weight <slug>/)
  assert.match(plan, /`light`: do not invoke `superpowers:writing-plans`[^]*at most 30 lines/)
  assert.match(plan, /`full`: invoke `superpowers:writing-plans`/)
})

test('start captures work with --from-diff and grills from the code; build skips the local red step and leaves it to red-proof', () => {
  const start = text('skills/start/SKILL.md'), build = text('skills/build/SKILL.md')
  assert.match(start, /S new <slug> --from-diff/)
  assert.match(start, /ask whether the person wants it, and record only confirmed behaviours/)
  assert.match(build, /`from-diff:` line[^]*no `--expect-fail` step[^]*red-proof[^]*must fail/)
  assert.match(build, /rewrite the test, never the base/)
})

test('start asks its foreseen questions in one batch and settles carried items', () => {
  const start = text('skills/start/SKILL.md')
  assert.doesNotMatch(start, /ask one question at a time/)
  assert.match(start, /one `AskUserQuestion` batch/)
  assert.match(start, /carried\/<slug>\.md/)
})

test('pr tells the builder to tag a review item for the intent that owns it, inside the blast radius it is fixed', () => {
  const t = text('skills/pr/SKILL.md')
  assert.match(t, /→ carry: <slug>/)
  assert.match(t, /cites a file `plan\.md` lists/)
})

test('build and the review brief look at raises after the commit point', () => {
  assert.match(text('skills/build/SKILL.md'), /after the commit point/)
  assert.match(text('templates/review-brief.md'), /after the commit point/)
})

test('chart reads the backlog at its gap pass', () => {
  assert.match(text('skills/chart/SKILL.md'), /\.rig\/product\/backlog\.md/)
})

// Person's rule 2026-10-28: every Sonnet output in rig is evaluated by Opus.
test('no skill evaluates with sonnet', () => {
  const files = [...fs.readdirSync(path.join(root, 'skills')).map(d => `skills/${d}/SKILL.md`), ...fs.readdirSync(path.join(root, 'templates')).filter(f => /brief|\.yml$/.test(f)).map(f => `templates/${f}`)].filter(f => fs.existsSync(path.join(root, f)))
  assert.ok(files.length > 10)
  for (const f of files) for (const sentence of text(f).split(/(?<=[.:;])\s+|\n/)) {
    if (/review|confirm|evaluat/i.test(sentence)) assert.doesNotMatch(sentence, /model: sonnet|model `sonnet`/, `${f}: ${sentence.slice(0, 120)}`)
  }
})

test('testplan and plan hand their output to the Opus evaluator once', () => {
  assert.match(text('skills/testplan/SKILL.md'), /rig:evaluator|rig-evaluator/)
  const plan = text('skills/plan/SKILL.md')
  assert.match(plan, /rig:evaluator|rig-evaluator/)
  assert.match(plan, /spec\.md and plan\.md/)
})

test('the evaluator has change plan and test plan modes, and the skills name the mode and the output file', () => {
  const ev = text('agents/evaluator.md')
  assert.match(ev, /## Change plan mode/)
  assert.match(ev, /plan-review\.md/)
  assert.match(ev, /## Test plan mode/)
  assert.match(ev, /testplan-review\.md/)
  assert.doesNotMatch(ev, /security-review/)
  assert.match(text('skills/plan/SKILL.md'), /change plan mode[^\n]*plan-review\.md/)
  assert.match(text('skills/testplan/SKILL.md'), /test plan mode[^\n]*testplan-review\.md/)
})

test('CI reviews run on opus, and a re-chart keeps the generated sections', () => {
  assert.doesNotMatch(text('templates/rig-check.yml'), /--model sonnet/)
  assert.match(text('skills/chart/SKILL.md'), /Added during the change[^\n]*carried\/[^\n]*verbatim/)
  assert.match(text('templates/architect-guide.md'), /Added during the change[^\n]*carried\/[^\n]*verbatim/)
})

test('the pr skill fixes only Deferred items in the wave, never Unverifiable', () => {
  assert.match(text('skills/pr/SKILL.md'), /Each Deferred item \(never an Unverifiable one\) that cites a file `plan\.md` lists/)
})

test('Opus reviews are gated on risk: plan evaluates only a plan that changes a contract (a full weight alone is reviewed once, at the PR); pr reviews by tier (0 none, 1 code review, 2 both)', () => {
  const plan = text('skills/plan/SKILL.md'), pr = text('skills/pr/SKILL.md')
  assert.match(plan, /Launch `rig:evaluator` once[^\n]*only when[^\n]*`## Contracts` lists a contract/)
  assert.doesNotMatch(plan, /Launch `rig:evaluator` once[^\n]*said `full`/)
  assert.match(plan, /otherwise[^\n]*S approve <slug> --check/)
  assert.match(pr, /S risk <slug> --pre-review --json/)
  assert.match(pr, /tier 0: no agent review[^\n]*reviewer: none/i)
  assert.match(pr, /tier 1: the code review only/i)
  assert.match(pr, /tier 2: both reviews/i)
})

test('intent map: plan writes the map and projects Behaviours, build records results by script and plants mutants off-branch, approve names what it hashes', () => {
  const plan = text('skills/plan/SKILL.md'), build = text('skills/build/SKILL.md'), approve = text('skills/approve/SKILL.md')
  assert.match(plan, /intent-map\.md/)
  assert.match(plan, /intent-project/)
  assert.match(plan, /planned/)
  assert.match(build, /intent-record/)
  assert.match(build, /scratch copy/)
  assert.match(approve, /intent-map\.md/)
  assert.match(approve, /freeze\.json/)
})

// Unhobbling P1 (docs/proposals/2026-12-12-unhobbling-round-2.md): one context writes the tests, freezes them, then writes the code; the
// freeze, red-proof, mutation-diff and holdout cases keep the tests honest, not a separate test-writer or implementer agent.
test('build writes and freezes the tests, then the code, in one context with no test-writer or implementer agent', () => {
  const build = text('skills/build/SKILL.md')
  assert.match(build, /both in this context/)
  assert.doesNotMatch(build, /Test writer: launch|the main thread does not write the code|implementer on the `fallback` model/)
  assert.match(build, /before reading the bodies of source files the plan changes[^\n]*--expect-fail/)
  assert.match(build, /Run `S tests-freeze <slug>`: it hashes[^\n]*and commits them/)
  assert.match(build, /formal checker[^\n]*frozen[^\n]*## Formal command/)
  assert.ok(build.indexOf('(b) Run `S tests-freeze') < build.indexOf('(c) Code, only after `S tests-freeze`'), 'the code comes after the freeze')
  assert.ok(build.indexOf('(c) Code') < build.indexOf('S intent-record <slug> <E-id>'), 'intent-record, mutants and adjudication are in (c)')
  assert.match(build, /enforced once committed/)
  assert.match(build, /never editing a frozen test[^\n]*`S tests-freeze <slug> --why/)
  assert.match(build, /at most 60 lines/)
})

test('build, pr and test carry the model pair, status line, draft-PR and waiver-request text', () => {
  const build = text('skills/build/SKILL.md'), pr = text('skills/pr/SKILL.md'), test_ = text('skills/test/SKILL.md')
  const status = 'End your answer with one line: status: DONE, status: DONE_WITH_CONCERNS <the concern>, or status: BLOCKED <why>.'
  assert.match(build, /run `S models <slug>`/)
  assert.match(build, /Only when the plan's independent groups of files are too large for one context/)
  assert.match(build, /S pr <slug> --draft "<why>" --message/)
  assert.match(pr, /S pr <slug> --draft "<why>" --message/)
  for (const f of ['skills/build/SKILL.md', 'skills/pr/SKILL.md', 'templates/review-brief.md']) assert.ok(text(f).includes(status), f)
  assert.match(test_, /request a waiver with S waive --request <sensor> <file> <reason>[^\n]*the PR's approval grants it/)
  assert.doesNotMatch(test_, /stop and show it to the person with that sentence/)
  assert.match(test_, /plan-gate, harness-tamper, contracts and secrets there is no request: stop and show the finding to the person, who runs `\/rig:waive`/)
  for (const f of ['templates/readme-rig.md', 'templates/readme-rig-core.md']) assert.match(text(f), /S waive --request[\s\S]*rig-approved\.yml/, f)
})

// The 2026-11-14 eval: every rig-start run found test/integration/refund-policy.test.js, called its rule out of scope and shipped past it.
test("start keeps an existing test's rule: a contradiction is an open question answered by the test, never out of scope", () => {
  const start = text('skills/start/SKILL.md')
  assert.match(start, /An existing test states a rule too: Grep every test directory/)
  assert.match(start, /recommended answer keeps the test's rule/)
  assert.match(start, /never put an existing test's rule under `## Out of scope` or leave its test to fail/)
  assert.match(text('skills/plan/SKILL.md'), /Grep every test directory, also those only a separate script runs/)
})

test('init leaves every test script no sensor runs to the baseline, which registers it', () => {
  assert.match(text('skills/init/SKILL.md'), /registers each test script no sensor runs as a command sensor itself \(cadence `turn` when the script passes fast, `ci` otherwise/)
})

// The 2026-11-14 brownfield dry run: commander's typed `eslint .` failed on all of the vendored .rig/bin/*.ts (167 errors).
test('init writes the rig-on routing line as CLAUDE.md first line', () => {
  assert.ok(text('skills/init/SKILL.md').includes('rig is on in this repo: work from the request as usual, and its checks and guides run on every turn; /rig:start is the full workflow (spec, plan, approval), used only when the person asks for it. Use superpowers skills only when an sdlc skill names one.'))
})

test("init keeps rig's own files out of a repo-wide linter, formatter or type checker", () => {
  assert.match(text('skills/init/SKILL.md'), /add `\.rig\/` and `\.claude\/` to its ignore list/)
})

test('build skill: a dependency the tests need goes into the project manifest, never a global tool install (2026-11-22 rig_v1_test)', () => {
  assert.match(text('skills/build/SKILL.md'), /add it to the project's manifest[^\n]*never install it globally/)
})
