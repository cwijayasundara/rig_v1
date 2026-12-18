// A live run of `/rig-chart sprint 0: docs/prd/shopping-cart-app-prd.md` stopped because the PRD was a free-form draft,
// not .rig/product/sprints/sprint-0/prd.md. init already tells the person to copy such a PRD; chart must do it, not stop.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const read = (p: string): string => fs.readFileSync(path.resolve(import.meta.dirname, '..', p), 'utf8')
// The skill's conditional branches (roadmap mode, tier L parts) live in templates/ so a vendored copy gets them too (vendor copies only SKILL.md and templates/).
const skill = ['skills/chart/SKILL.md', 'templates/chart-roadmap.md', 'templates/chart-parts.md'].map(read).join('\n')

test('chart skill: roadmap mode and tier L parts are read on demand from templates/, so the always-loaded skill stays small', () => {
  const main = read('skills/chart/SKILL.md')
  assert.match(main, /\*\*Roadmap mode\*\* \(only when the person typed `--roadmap`, never your choice[^\n]*\$\{CLAUDE_PLUGIN_ROOT\}\/templates\/chart-roadmap\.md/)
  assert.match(main, /On \*\*tier L\*\* read `\$\{CLAUDE_PLUGIN_ROOT\}\/templates\/chart-parts\.md`/)
  assert.doesNotMatch(main, /\(a\) `S roadmap init/)
  assert.ok(main.length < 20000, 'the always-loaded chart skill stays under 20 KB')
})

test('chart skill: a draft PRD path is converted to the sprint PRD, not a reason to stop', () => {
  assert.match(skill, /\*\*Take it as given\.\*\*[^\n]*\.rig\/product\/sprints\/sprint-<N>\/prd\.md/)
  assert.match(skill, /FR-n/)
  assert.match(skill, /never invent/i)
})

test('chart skill: the draft is converted only when a path is given, and a missing PRD with no path still stops', () => {
  assert.match(skill, /no path[^\n]*stop/i)
})

// The 2026-11-23 denials (14 compound commands in one chart) are now met by the template's read-only allow rules (P4, 2026-12-12), not prose.
test('the QA format and the evaluator set no one-plain-command rule; the template allows the read-only forms they use', () => {
  assert.doesNotMatch(fs.readFileSync(path.resolve(import.meta.dirname, '../templates/testplan-format.md'), 'utf8'), /plain command/)
  assert.doesNotMatch(fs.readFileSync(path.resolve(import.meta.dirname, '../agents/evaluator.md'), 'utf8'), /plain command/)
  const allow: string[] = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../templates/settings.json'), 'utf8')).permissions.allow
  for (const r of ['Bash(git diff *)', 'Bash(git log *)', 'Bash(cat *)', 'Bash(rg *)']) assert.ok(allow.includes(r), r)
  for (const r of ['Bash(node *)', 'Bash(npm *)', 'Bash(git *)', 'Bash(rm *)']) assert.ok(!allow.includes(r), `${r} runs arbitrary code or writes`)
})

test('chart skill: a reopened finding gets one more fix and confirm, so a clean PRD does not end at a waiver (rig_v1_test 2026-11-23: 2 of 9 reopened)', () => {
  assert.match(skill, /A `reopened` finding gets one more fix and confirm, briefed with its reason; never a third: `\/rig:approve chart-<N>` refuses while a finding is not confirmed/)
})

// rig_v1_test 2026-11-23: one chart stopped the person three times (which sprint, two design choices, one edge case) before the
// one review they expected, /rig:approve chart-N. Questions are now opt-in.
test('chart skill: asks nothing unless --ask; each question is answered as "you decide" and shown at the one gate', () => {
  assert.match(skill, /argument-hint: '[^']*\[--ask\]/)
  const rule = skill.split('\n').find(l => l.startsWith('**No questions unless `--ask`.**')) ?? ''
  assert.match(rule, /Without `--ask`, never call `AskUserQuestion` or `superpowers:brainstorming`/)
  assert.match(rule, /every question below as "you decide" \(your recommendation, `\(proposed at chart\)`\)/)
  assert.match(rule, /PRD's `sprint:` beat a number given[^\n]*commit init's output as the base[^\n]*stop only when no PRD is found/)
  assert.ok(skill.indexOf(rule) < skill.indexOf('1. **Which sprint, which PRD.**'), 'the rule comes before step 1')
})

// rig_v1_test 2026-11-23, sprint 0 of a 3-endpoint API: the review's 8 findings and the bookkeeping after them took longer than the first pass.
const tpl = (f: string): string => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8')
test('testplan format: a case about how a value is written keeps raw request bodies (8.0 was stored as 8)', () => {
  assert.match(tpl('templates/testplan-format.md'), /depends on how a value is written[^\n]*`8\.0` against `8`[^\n]*raw string in its data file[^\n]*parsed JSON cannot hold the spelling/)
  assert.match(tpl('agents/evaluator.md'), /data that cannot hold the spelling its case tests/)
})
test('architect: a read path with every write, a test file per intent, citations follow a move, none with a reason', () => {
  const a = tpl('templates/architect-guide.md')
  assert.match(a, /\*\*A read path with every write\.\*\*[^\n]*owns that read path[^\n]*or depends on the intent that does, never an intent built later/)
  assert.match(a, /\*\*A test file per intent\.\*\*[^\n]*`tests\/test_<slug>\.py`[^\n]*a shared file forces both into one lane/)
  assert.match(a, /\*\*Citations follow a move\.\*\*[^\n]*search the other intents, `implementation-plan\.md`[^\n]*correct every citation/)
  assert.match(a, /writes `none: <reason>` under `### Failure behaviour`/)
  assert.match(tpl('templates/intent-format.md'), /write `none: <reason>`/)
})
test('evaluator: a design answer kept out of prd.md and an unlisted proposed value are not findings (findings 7 and 8 were both)', () => {
  assert.match(tpl('agents/evaluator.md'), /Not a finding: a design answer[^\n]*not in `prd\.md`, where it never goes[^\n]*`prd proposed` lists them at the gate/)
})
test('chart skill: findings and answers are recorded by commands, never by rewriting the files by hand', () => {
  assert.match(skill, /run `S chart finding <N> <numbers> fixed` for what the round fixed/)
  assert.match(skill, /`S chart answer <N> <slug\|architecture> <Qn> "<answer>" \[--proposed\]`/)
  assert.match(skill, /<who>: `S whoami`/)
  assert.match(tpl('templates/intent-format.md'), /moves to `## Resolved`[^\n]*`sdlc\.ts chart answer <N> <slug> Q1 "<answer>"`/)
  assert.match(skill, /at most 3 FRs and 20 client rule rows, no NFR but quality or correctness/)
})

test('chart skill: argument-hint accepts any PRD path', () => {
  assert.match(skill, /argument-hint: '\[sprint number \| [^']*PRD path/)
})

// A live run of `/rig-chart 1 docs/prd/shopping-cart-app-prd.md` stopped: the argument had no `sprint N:` prefix, so the
// PRD was judged to be in the wrong format. The person's PRD is accepted in any format, from any path; chart only asks
// for what it lacks (technology, NFRs).
test('chart skill: a number and a path in any order is accepted, with no format gate', () => {
  assert.match(skill, /any format/i)
  assert.match(skill, /`<N> <path>`|<N> <path>/)
  assert.doesNotMatch(skill, /written by the product owner and BA from/i)
})

test('chart skill: asks the person for the technology and the NFRs the PRD lacks, and records the answers', () => {
  assert.match(skill, /AskUserQuestion/)
  assert.match(skill, /technology/i)
  assert.match(skill, /NFR/)
  assert.match(skill, /never invent/i)
})

// The first live run of `/rig-chart 1` found four PRD gaps only after the architect ran, kept the answers out of the PRD, ended at
// "Next: /rig:testplan" and had no independent review (design 2026-10-18-chart-one-turn-and-reviewer).
test('chart skill: runs gap pass, chart files, QA and review before one commit', () => {
  for (const w of ['confirmed at chart', 'proposed at chart', 'prd proposed', 'chart-review.md', 'rig:evaluator']) assert.ok(skill.includes(w), w)
  assert.ok(skill.indexOf('chart-review.md') < skill.lastIndexOf('git commit'), 'the commit comes after the review')
  assert.equal(skill.match(/git commit/g)?.length, 3, 'the allowed-tools grant, the base commit of init output and the one chart commit')
})

test('chart skill: the gap pass is one batched question set that skips when there are no gaps', () => {
  assert.match(skill, /one `AskUserQuestion`[^\n]*(?:batch|at most 4)/i)
  assert.match(skill, /no gaps[^\n]*skip|skip[^\n]*no gaps/i)
})

test('chart skill: ends at the approve gate and does not hand the person a second command', () => {
  assert.doesNotMatch(skill, /Next: `?\/rig:testplan/)
  assert.match(skill, /\/rig:approve chart-<N>/)
})

// A live run of `/rig:chart 1` in shop_app committed the chart on `rig/chart-1` in a repo with no commits: init's output was
// never committed, so there was no `main` for approve, the PR or CI to diff against.
test('chart skill: commits init output as the base after asking, instead of stopping, before any work', () => {
  assert.match(skill, /allowed-tools:[^\n]*Bash\(git rev-parse\*\)/)
  const step1 = skill.slice(skill.indexOf('1. **Which sprint'), skill.indexOf('2. **Architect'))
  assert.match(step1, /git rev-parse --verify HEAD[^\n]*fails/i)
  assert.match(step1, /git status --porcelain[^\n]*\.rig\/sensors\.json/)
  assert.match(step1, /AskUserQuestion[^\n]*Commit init/)
  assert.match(step1, /git commit -m "chore: rig init scaffold"/)
  assert.ok(skill.indexOf('git rev-parse --verify HEAD') < skill.indexOf('**Take it as given.**'), 'checked before the PRD is copied')
})

// P5 2026-12-12: the chart session writes everything itself; the one agent, rig:evaluator, takes no model override and no sonnet agent is launched.
test('chart skill: launches only rig:evaluator, with no model override, and names no model id', () => {
  assert.match(skill, /rig:evaluator[^\n]*no model override/)
  assert.doesNotMatch(skill, /general-purpose|rig:architect|model `?sonnet`?/)
  assert.doesNotMatch(skill, /claude-(?:opus|sonnet|haiku)-\d/)
})

test('chart step 2 invokes superpowers:brainstorming by name before the chart files and fixes the design doc path and ## Intents shape', () => {
  const body = skill.slice(skill.indexOf('\n---\n', 4))
  assert.match(body, /superpowers:brainstorming/)
  assert.ok(body.indexOf('superpowers:brainstorming') < body.indexOf('**Chart files.**'))
  assert.match(body, /docs\/superpowers\/specs\/<date>-sprint-<N>-design\.md/)
  assert.match(body, /- <slug>: <one-line scope> \(<PRD ids>\)/)
  assert.doesNotMatch(body, /What's the moment you find yourself wishing/, 'the skill names the brainstorm, it does not restate it')
})

// A live run of `/rig-chart 1 @docs/prd/sprint-1-cart-add-remove.md` stopped mid-chart: step 2 said "let the skill run
// its conversation", so the brainstorm asked one question and ended the turn. The chart approval is the one review.
// P5 2026-12-12: brainstorming is called only with --ask (its conversation is then the questions); without it the design is written from a short goal-and-done brief.
test('chart step 2 calls superpowers:brainstorming only with --ask and otherwise writes the design from a short brief', () => {
  const step2 = skill.slice(skill.indexOf('2. **Design.**'), skill.indexOf('**Chart files.**'))
  assert.doesNotMatch(step2, /run its conversation|never present the design in sections|never ask the person to review the written spec/i)
  assert.match(step2, /Without `--ask`, write it here from a short brief: the goal[^\n]*done/)
  assert.match(step2, /With `--ask`[^\n]*`superpowers:brainstorming`/)
  assert.doesNotMatch((step2.split('With `--ask`')[0] ?? '').replace(/\(no `superpowers:brainstorming`[^)]*\)/, ''), /superpowers:brainstorming/, 'only --ask calls it')
  assert.match(step2, /one `AskUserQuestion` batch of at most 4/)
})

test('the architect guide names the design doc and the design: frontmatter line', () => {
  const architect = fs.readFileSync(path.resolve(import.meta.dirname, '../templates/architect-guide.md'), 'utf8')
  assert.match(architect, /design: <repo-relative path>/)
  assert.match(architect, /one intent per line of the design doc's `## Intents`/)
  assert.match(fs.readFileSync(path.resolve(import.meta.dirname, '../templates/architecture-format.md'), 'utf8'), /design: <path or none>/)
})

// The chart reviewer got the design doc as a source but the QA agent did not, so a case could be judged against reasoning its writer never saw.
test('the QA brief names the design doc, in the chart skill and in the testplan skill', () => {
  const between = (text: string, from: string, to: string): string => {
    const a = text.indexOf(from), b = text.indexOf(to)
    assert.ok(a >= 0 && b > a, `${from} comes before ${to}`)
    return text.slice(a, b)
  }
  const chartQa = between(skill, '4. **QA.**', '5. **Review.**')
  assert.match(chartQa, /the design doc named by `design:` in `architecture\.md`/)
  const testplan = fs.readFileSync(path.resolve(import.meta.dirname, '../skills/testplan/SKILL.md'), 'utf8')
  const tpQa = between(testplan, '2. **QA.**', '3. **Check.**')
  assert.match(tpQa, /`<date>-sprint-<N>-design\.md` in the directory of the `design:` path/)
  assert.match(tpQa, /names only the newest sprint's doc/)
  assert.match(tpQa, /`none`, an unset line or a `<\.\.\.>` placeholder means there is none/)
})

test('the architect writes ## Access when the PRD has roles, and QA writes an allowed and a refused case per interface', () => {
  const text = (f: string): string => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8')
  assert.match(skill, /fill `## Access` in `architecture.md`/)
  assert.match(skill, /one allowed and one refused case per interface[^\n]*`<action>: allowed <interface>`/)
  assert.match(text('skills/testplan/SKILL.md'), /one allowed and one refused case per interface[^\n]*`<action>: allowed <interface>`/)
  assert.match(text('templates/architecture-format.md'), /^## Access$/m)
  assert.match(text('templates/architecture-format.md'), /\| Action \| Allowed \| Interfaces \| Intent \|/)
  assert.match(text('templates/testplan-format.md'), /\| Expected \| Access \|/)
})

// A live sprint-1 chart fixed layering by replacing "checked by review" with an `ast` test in the architecture, intents and ADR,
// but the design doc the architect drew from still said "by review". The fix round must keep that doc in step.
test('chart skill: the fix round updates the design doc lines a fix contradicts', () => {
  assert.match(skill, /fix[^\n]*also edits those lines of the design doc/i) // P5 pass 2: loosened to the rule, the wording after it was prose
})

// A live sprint-1 chart wrote import-check cases as "imports only argparse, os, sys, pathlib" and "imports only cart.errors",
// which a builder's `typing`, `dataclasses` or `from __future__` import would fail; and its fix round put TC-68..71 before TC-51.
test('testplan format: import checks forbid modules instead of listing "only", and rows stay in ID order', () => {
  const t = fs.readFileSync(path.resolve(import.meta.dirname, '../templates/testplan-format.md'), 'utf8')
  assert.match(t, /never "imports only X"/)
  assert.match(t, /`typing`, `dataclasses`/)
  assert.match(t, /Rows stay in ID order[^\n]*next free ID/)
})

// 2026-10-25 shop_app chart: after a fix round that fixed all five findings, chart-review.md still said `changes-needed`, and a
// finding the reviewer gave to QA alone left the architect's intent line contradicting the fixed case.
test('chart skill: the fix round marks findings fixed and rewrites the verdict, and routes a finding by the files it cites', () => {
  assert.match(skill, /run `S chart finding <N> <numbers> fixed` for what the round fixed/)
  assert.match(skill, /Record each answer: `S chart finding <N> <numbers> confirmed` or `reopened "<why>"` \(it sets `verdict:`\)/)
  assert.doesNotMatch(skill, /goes to both|relaunch only the generator/) // P5 2026-12-12: no generators: the session fixes every finding
})

const text = (f: string): string => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8')

// 2026-10-26 owner: a sprint implementation plan to allocate intents to engineers, and ASCII twins of the architecture's mermaid diagrams.
test('chart has the architect write implementation-plan.md and ends by naming both sprint plan files', () => {
  const skill = text('skills/chart/SKILL.md'), architect = text('templates/architect-guide.md')
  assert.match(skill, /implementation-plan-format\.md/)
  assert.match(skill, /architect-guide\.md/) // P5 2026-12-12: the chart session owns every file; no generator owner is named
  assert.match(skill, /`\.rig\/product\/sprints\/sprint-<N>\/plan\.md` \(build order\) and `\.rig\/product\/sprints\/sprint-<N>\/implementation-plan\.md` \(tasks and lanes\)/)
  assert.match(architect, /one lane per engineer the PRD's `engineers:` gives/)
  assert.match(architect, /Leave `owner:` in the intents empty/)
  assert.match(architect, /mermaid architecture diagram and its ASCII twin/)
  assert.match(text('templates/architecture-format.md'), /ASCII diagram in a ```text block/)
  assert.match(text('agents/evaluator.md'), /`implementation-plan\.md`/)
})

test('/rig:plan starts from the intent section of the sprint implementation plan', () => {
  assert.match(text('skills/plan/SKILL.md'), /`### <slug>` section of `implementation-plan\.md`[^.]*first/)
})

// 2026-10-26 PRD fidelity (docs/feedback/feedback_1.html): "starting at 1, never reused" became "an integer id" and three id bugs shipped.
const fidelity = (f: string): string => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8')
test('chart step 1 keeps the original as source.md, converts a PRD not in format, and generates the ledger', () => {
  const step1 = skill.slice(skill.indexOf('1. **Which sprint'), skill.indexOf('2. **Design.**'))
  assert.match(step1, /source\.md[^\n]*never edit/i)
  assert.match(step1, /`S prd check <N>/)
  assert.match(step1, /templates\/prd-format\.md/)
  assert.match(step1, /\*\*Convert\.\*\*[^\n]*conversion\.md/)
  assert.match(step1, /word for word/)
  assert.match(step1, /cells joined by " \| "/)
  assert.match(step1, /\(out of scope: <when>, decided by <who> — <reason>\)/)
  assert.match(step1, /`S prd map <N>/)
  assert.match(step1, /check the conversion for sprint <N>[^\n]*conversion-review\.md/)
  assert.match(step1, /\*\*One gate, at the end\.\*\*[^\n]*no PRD approval[^\n]*`\/rig:approve chart-<N>` covers `prd\.md`, `source\.md` and `conversion\.md`/)
  assert.match(step1, /`--convert-only`[^\n]*\/rig:chart <N>` again[^\n]*nothing is approved/)
  assert.doesNotMatch(skill, /approve prd-/)
  assert.match(step1, /re-run[^\n]*never rewrite `prd\.md` or `source\.md`/i)
  assert.match(step1, /\*\*Requirements ledger\.\*\*[^\n]*`S prd ledger <N>`[^\n]*never write or edit it yourself/)
})

test('the conversion reviewer: a conversion mode that reports weakened, invented and ledger, and reads the original', () => {
  const evaluator = fidelity('agents/evaluator.md')
  assert.match(evaluator, /## Conversion mode[\s\S]*\*\*weakened\*\*[\s\S]*\*\*invented\*\*[\s\S]*\*\*ledger\*\*/)
  assert.match(evaluator, /## Conversion mode[\s\S]*source\.<ext>/)
})

test('init points the person to the PRD template', () => {
  assert.match(fidelity('skills/init/SKILL.md'), /templates\/prd-format\.md/)
})

test('the architect cites ledger ids and keeps every constraint of the rows it cites', () => {
  const architect = fidelity('templates/architect-guide.md')
  assert.match(architect, /requirements\.md/)
  assert.match(architect, /\(FR-4, AC-4\.1\)/)
  assert.match(architect, /\(FR-4, DR-2\)/)
  assert.match(architect, /never\b[^\n]*only\b[^\n]*unique/)
  assert.match(skill.slice(skill.indexOf('**Chart files.**'), skill.indexOf('3. **Check.**')), /requirements\.md/)
  assert.match(fidelity('templates/intent-format.md'), /\(FR-4, AC-4\.1\)/)
})

test('QA cites ledger ids in the Requirement column and gives every rule and answer row a case', () => {
  assert.match(skill.slice(skill.indexOf('4. **QA.**'), skill.indexOf('5. **Review.**')), /every `rule` and `answer` row of `requirements\.md`/)
  assert.match(fidelity('templates/testplan-format.md'), /Requirement: one or more FR\/NFR ids and the requirements\.md ids/)
})

test('chart step 5 confirms the fixes once, and only a confirmed fix or a person\'s waiver closes a finding', () => {
  const step5 = skill.slice(skill.indexOf('5. **Review.**'), skill.indexOf('6. **Plan view.**'))
  assert.match(step5, /confirm the fixes for sprint <N>/)
  assert.match(step5, /`S chart finding <N> <numbers> confirmed`/)
  assert.match(step5, /`reopened "<why>"`/)
  assert.match(step5, /waive chart-<N> <finding number> <reason>/)
  assert.match(skill.slice(skill.indexOf('8. ')), /waive chart-<N>/)
})

test('the chart reviewer reads the ledger, reports weakened rules and ledger misuse, and has a confirm mode', () => {
  const evaluator = fidelity('agents/evaluator.md')
  assert.match(evaluator, /requirements\.md/)
  // P5 pass 2: prose pin removed, the worked 'starting at 1' example is gone; the weakened rule and its constraint words stay
  assert.match(evaluator, /\*\*weakened:\*\*[^\n]*drops or loosens one of its constraints/)
  assert.match(evaluator, /\*\*ledger:\*\*/)
  assert.match(evaluator, /## Confirm mode[\s\S]*confirmed[\s\S]*reopened: <why>/)
  assert.match(evaluator, /one of the nine above/)
})

test('start, plan and build read the change requirements.md and never edit it', () => {
  for (const f of ['skills/start/SKILL.md', 'skills/plan/SKILL.md', 'skills/build/SKILL.md']) assert.match(fidelity(f), /requirements\.md[^\n]*never edit/, f)
})

test('chart step 1 on a re-run of a converted sprint checks prd status first, never reviews the conversion twice, and never stops for a PRD approval', () => {
  const step1 = skill.slice(skill.indexOf('1. **Which sprint'), skill.indexOf('2. **Design.**'))
  assert.match(step1, /re-run[^\n]*`S prd status <N>` first[^\n]*`converted: ready`[^\n]*ledger[^\n]*otherwise[^\n]*`S prd check <N>`[^\n]*`S prd map <N>`[^\n]*go on/i)
  assert.match(step1, /gap pass and the conversion review run on the first pass only/i)
})

// A tester asked for a suggested PRD directory, sprint by sprint (2026-10-26): chart finds docs/prd/sprint-<N>/prd.md first,
// then the older flat docs/prd/sprint-<N>.md, and keeps the files beside a folder PRD (mockups, samples) with source.md.
test('chart skill: looks for docs/prd/sprint-<N>/prd.md before docs/prd/sprint-<N>.md, and copies the folder\'s other files', () => {
  const step = skill.split('\n').find(l => l.startsWith('1. **Which sprint, which PRD.**')) ?? ''
  const folder = step.indexOf('docs/prd/sprint-<N>/prd.md'), flat = step.indexOf('docs/prd/sprint-<N>.md')
  assert.ok(folder > 0 && flat > folder, 'folder form first, flat form as the fallback')
  assert.match(skill, /other files in (that|the PRD's) folder[^\n]*attachments\//i)
})

// shop_app 2026-10-27: tests/test_ac_coverage.py sat in all three intents' scope.
test('the architect gives each repo file to one intent unless one depends on the other', () => {
  assert.match(skill, /a repo file goes in the `scope:` of one intent only, unless one of the two depends on the other/)
  assert.match(fs.readFileSync(path.resolve(import.meta.dirname, '../templates/architect-guide.md'), 'utf8'), /A repo file goes in the `scope:` of one intent only/)
  assert.match(fs.readFileSync(path.resolve(import.meta.dirname, '../skills/approve/SKILL.md'), 'utf8'), /chart-N, which covers a converted PRD too/)
})

// shop_app chart 2026-10-28 (session f1ce0ac2): ~26 minutes of work took 2 h 36 min because the person was asked four times,
// two of them after the architect (11 and 22 minutes in), and the run sat 2 h 10 min on the third. The fixes below move every
// question the chart can foresee into one sitting at the start, and the rest into one batch after the architect.
const step1 = skill.slice(skill.indexOf('1. **Which sprint'), skill.indexOf('2. **Design.**'))
const archStep = skill.slice(skill.indexOf('**Chart files.**'), skill.indexOf('4. **QA.**'))

test('chart conversion: conversion.md maps what the checker counts, never a fenced block or a table header', () => {
  assert.doesNotMatch(step1, /one line per sentence, bullet, table row and fenced block/)
  assert.match(step1, /fenced block and a table header are not mapped/)
})

test('chart gap pass: an absolute target is the number 0 and is never a question', () => {
  assert.match(step1, /"never"[^\n]*is the number 0[^\n]*not a gap/)
})

test('chart gap pass: reads the existing tests and code the PRD names, and asks when a PRD rule contradicts one', () => {
  assert.match(step1, /existing tests/)
  assert.match(step1, /contradicts an existing test/)
})

test('chart gap pass: the design questions are asked in the same sitting, right after the gap batch', () => {
  assert.match(step1, /right after that batch[^\n]*design questions/)
  assert.match(step1, /design answers go into the design doc[^\n]*never into `prd\.md`/)
  assert.match(skill.slice(skill.indexOf('2. **Design.**'), skill.indexOf('**Chart files.**')), /already answered in the gap pass/)
})

test('chart architect: chart check runs before asking, and its questions and every concern go in one batch', () => {
  const ask = archStep.indexOf('in one `AskUserQuestion` batch')
  assert.ok(ask > 0 && archStep.indexOf('S chart check <N> --json') < ask, 'check first, then one batch')
  assert.match(archStep, /`concern` and `open-question` finding/)
})

// P5 2026-12-12: the format files and `S chart check` are the rules; no "never read .rig/bin" line is needed once the session reads the formats itself.
test('the chart files step points at the formats and the guide, not at the harness source', () => {
  assert.doesNotMatch(archStep, /\.rig\/bin\//)
  assert.match(archStep, /architect-guide\.md[^\n]*intent-format\.md/)
})

// The same run: chart-review finding 3 suggested "no comparisons on the arguments" for cli.py, the confirm pass accepted it,
// and TC-59 now forbids the `args.command` branch AC-5.8 needs.
test('the confirm pass reopens a fix that bans a construct another behaviour needs', () => {
  const ev = fs.readFileSync(path.resolve(import.meta.dirname, '../agents/evaluator.md'), 'utf8')
  const confirm = ev.slice(ev.indexOf('## Confirm mode'))
  assert.match(confirm, /contradicts no other behaviour of the intent/)
  assert.match(confirm, /bans named imports and calls, never a construct/)
})

// 2026-11-03 colleague feedback 3: the chart asks whether the client wrote enough, in the gap-pass batch, never as a new wave.
test('chart: without --ask an absent coverage topic is proposed with the assumption, never left open to block the approval', () => {
  assert.match(text('skills/chart/SKILL.md'), /without `--ask`, every absent topic is `proposed — <your assumption>`, never `open`: the approval shows it/)
  assert.match(text('templates/prd-topics.md'), /`- <id> proposed — <assumption>`/)
})

test('chart step 1 writes coverage.md from source.md, asks at most the first 4 open topics in the existing batch, and blocks on open rows', () => {
  for (const w of ['coverage.md', 'templates/prd-topics.md', 'S prd coverage <N>', 'S prd gaps <N>', 'client-gaps.md', '`source.md` only', 'first 4', 'never a second one', 'block `/rig:approve chart-<N>`', 'Never invent a value for an absent topic', 'never the `coverage-*` ones', 'on a re-run with no `coverage.md`']) assert.ok(skill.includes(w), w)
  // P5 pass 2: prose, S prd proposed prints the proposed lines, so the summary wording is not pinned
  assert.match(fs.readFileSync(path.resolve(import.meta.dirname, '../agents/evaluator.md'), 'utf8'), /\*\*missed-topic\*\*/)
})

// 2026-11-21 chart evaluation: a 3-FR PRD took 14 minutes because the chart ran the full ceremony; each change below is pinned to the text that carries it.
const architect = text('templates/architect-guide.md'), evaluator = text('agents/evaluator.md'), testplan = text('skills/testplan/SKILL.md')

test('chart skill: sizes the chart from the ledger before the design, and a person can raise the tier but not lower it', () => {
  assert.match(skill, /argument-hint:[^\n]*--tier M\|L/)
  assert.match(skill, /`S chart size <N>`[^\n]*never lower it/)
  assert.ok(skill.indexOf('S prd ledger <N>') < skill.indexOf('S chart size <N>') && skill.indexOf('S chart size <N>') < skill.indexOf('2. **Design.**'))
})

test('chart step 3: open questions are answered or marked proposed, and the chart never ends with a blocking check', () => {
  const step3 = skill.split('\n').find(l => l.startsWith('3. **Check.**')) ?? ''
  assert.match(step3, /Answer every `open-question` finding[^\n]*`\(proposed at chart\)`[^\n]*`## Open questions` to `none`/)
  assert.match(step3, /The chart is not done while `S chart check <N> --json` or `--cases` has a `block` finding/)
  assert.match(step3, /Never skip steps 4 to 8 with one open\./)
})

test('chart step 8 runs chart done before the summary', () => {
  assert.match(skill, /8\. Run `S chart done <N>` first[^\n]*Then run `S chart summary <N>`/)
})

test('tier S: no design spec, design: none, one intent, an 80-line architecture, ADRs only for one-way doors', () => {
  assert.match(skill, /\*\*Tier S: skip this step\*\*[^\n]*no `superpowers:brainstorming`, no design doc/)
  assert.match(archStep, /Tier S: `design: none`, one intent per FR[^\n]*each with `depends:` taken from the PRD's `Depends on:` lines[^\n]*never one lump, `architecture\.md` at most 80 lines/)
  assert.match(archStep, /an ADR only for a one-way door/)
  assert.match(archStep, /`## Decisions` row `\(proposed at chart\)`/)
  assert.match(architect, /On tier S[^\n]*`design: none`/)
  assert.match(architect, /tier S: at most 80[^\n]*an ADR only for a one-way door/)
})

test('no walking-skeleton intent without a requirement: the first slice carries it, or init\'s scaffold stands', () => {
  assert.doesNotMatch(skill, /always includes a `walking-skeleton` intent/)
  assert.match(archStep, /no `walking-skeleton` intent without a requirement[^\n]*first tasks[^\n]*cites the FR of the thinnest end-to-end slice[^\n]*write none/)
})

test('the architect writes the contract and example files a boundary intent names', () => {
  assert.match(architect, /Write only under `\.rig\/product\/` and `docs\/contracts\/`/)
  assert.match(architect, /one example per status code at most/)
  assert.match(archStep, /which you write in the same pass under `docs\/contracts\/`/)
  assert.match(architect, /Never edit source code/)
})

test('prd.md is frozen once the ledger is written; a headless gap is a proposed criterion or an edge-case behaviour, never a PRD line added after the architect', () => {
  assert.match(step1, /\*\*prd\.md is frozen at the ledger\*\*: write every gap answer before `S prd ledger`[^\n]*never after the chart files are written/) // P5 2026-12-12: no architect launch any more
  assert.match(step1, /Headless[^\n]*`\(proposed at chart\)` criterion under its FR[^\n]*never an AC or `## Open questions` line/)
  assert.doesNotMatch(step1, /"You decide" is left for the architect's ADR/)
  assert.match(step1, /On tier S[^\n]*no separate review[^\n]*reports `weakened` and `invented`[^\n]*before the chart files are written/) // P5 2026-12-12: no architect launch
  assert.match(evaluator, /On tier S[^\n]*`source\.md` and `conversion\.md`[^\n]*`weakened` and `invented`/)
})

test('holdout files only for Level holdout rows; a DR row an AC case asserts is cited there; every row carries an FR id', () => {
  const qa = skill.slice(skill.indexOf('4. **QA.**'), skill.indexOf('5. **Review.**'))
  assert.doesNotMatch(qa, /one black-box holdout test per case/)
  assert.match(qa, /holdout test[^\n]*only for a case at Level `holdout`[^\n]*one happy path per FR and one case per error status/)
  assert.match(qa, /a DR row an AC's case already asserts goes in that case's Requirement column[^\n]*FR or NFR id beside any DR or AC id/)
  assert.match(testplan, /only for a case at Level `holdout`/)
  assert.match(testplan, /FR or NFR id beside any DR or AC id/)
  assert.match(text('templates/testplan-format.md'), /every row names an FR or NFR id beside any DR or AC id/)
})

test('tier S: medium findings are deferred, the session fixes, confirm only for a critical', () => {
  const step5 = skill.slice(skill.indexOf('5. **Review.**'), skill.indexOf('6. **Plan view.**'))
  assert.match(step5, /Tier S: the reviewer lists only `critical` and `high` under `## Findings` and `medium` under `## Deferred`/)
  assert.match(step5, /fix the findings yourself in one fix round/) // P5 2026-12-12: no fixer agent
  assert.doesNotMatch(step5, /fixer|general-purpose/)
  assert.match(step5, /confirm launch runs only when that round fixed a `critical`/)
  assert.match(evaluator, /list only `critical` and `high` under `## Findings` and put each `medium` under `## Deferred`/)
  assert.match(evaluator, /On tier S the caller runs it only when a round fixed a `critical`/)
})

test('conversion.md ids are comma-separated, and one chart precheck call replaces the read-only checks', () => {
  assert.match(step1, /ids comma-separated: `- AC-1\.1, DR-1 source\.md:35 "\.\.\."`/)
  assert.match(step1, /\*\*Check the conversion\.\*\* For a converted PRD, run `S chart precheck <N>`/)
  assert.doesNotMatch(step1, /run `S prd check <N> --json` and `S prd map <N> --json`/)
})

test('chart skill: the gap pass marks what the PRD itself calls proposed, before the ledger freezes prd.md (rig_v1_test 2026-11-23: approval stopped at a finding only a person could fix)', () => {
  const gap = fs.readFileSync(path.resolve(import.meta.dirname, '../skills/chart/SKILL.md'), 'utf8').split('\n').find(l => l.includes('**Gap pass'))!
  assert.match(gap, /`## Decisions` bullet the PRD itself calls proposed or unconfirmed: mark it and each AC, DR or NFR stating its value `\(proposed at chart\)` before the ledger; `S prd ledger` lists any left\.[^\n]*\*\*prd\.md is frozen at the ledger\*\*/)
})

test('chart skill: a review finding that only asks for a marker on a prd.md line is fixed by the chart, not handed to a person (rig_v1_test 2026-11-23: /rig:approve chart-0 refused)', () => {
  const sk = fs.readFileSync(path.resolve(import.meta.dirname, '../skills/chart/SKILL.md'), 'utf8')
  const review = sk.split('\n').find(l => l.startsWith('5. **Review.**'))!
  assert.match(review, /only asks for a marker on a `prd\.md` line is yours[^\n]*never a person's: add `\(proposed at chart\)` to that line, changing no other word, rerun `S prd ledger <N>`, and it counts as fixed/)
  assert.match(sk, /Never edit the PRD to make a finding go away, here or in step 5 \(step 5's marker rule aside\)/)
  assert.match(sk, /only a person's answer or a missing marker \(step 5\) changes prd\.md/)
})

// A live run charted "the first slice this repo can build alone" of a 180-requirement BRD and deferred every other rule as out of scope on its own authority (2026-12-15).
// 2026-12-16: a BRD meant as one sprint was planned as nine, because the skill let the agent call it "too big to review as one chart".
test('chart skill: the agent never defers a rule or splits a document; any size is one sprint worked in parts; roadmap mode only when asked', () => {
  assert.match(skill, /Never defer a rule yourself/)
  assert.match(skill, /deferral-unbacked/)
  assert.match(skill, /The document given is the sprint, whole, whatever its size\*\*: never split it into sprints/)
  assert.match(skill, /\*\*Roadmap mode\*\* \(only when the person typed `--roadmap`, never your choice/)
  assert.doesNotMatch(skill, /too big|in one sitting/, 'no wording lets the agent judge a size')
  assert.match(skill, /there is no size limit/)
  assert.match(skill, /you never decide a deferral/)
  assert.match(skill, /the number of sprints is the one the person or the document gives/)
  assert.ok(!fs.existsSync(path.resolve(import.meta.dirname, '../skills/roadmap')), 'roadmap is a mode of chart, not a skill')
})

test('tier L: parts are committed and resumed, reviewed one launch each, then the seams; the evaluator knows both briefs', () => {
  assert.match(skill, /A part is a batch of your work, never an intent/) // 2026-12-16 eval: 180 rules became four intents, part-1-rules to part-4-rules, of up to 54 behaviours
  assert.match(skill, /A rerun keeps what exists and continues at the first unfinished part/)
  assert.match(skill, /never shorten, merge or drop a requirement to finish sooner/)
  assert.match(skill, /\*\*Tier L:\*\* one launch per part[^\n]*"review the seams of sprint <N>"/)
  assert.match(evaluator, /## Part mode\n[^\n]*"part <k>: <ids>"[^\n]*"review the seams of sprint N"/)
})
