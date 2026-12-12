# Skill rewrite rules (P5-P7 of the unhobbling round 2)

Source: docs/proposals/2026-12-12-unhobbling-round-2.md (P5, P6, P7) and the article's anti-patterns: verification rituals,
reasoning scaffolds, fixed process where judgment works, narrow tools, prose rules a check already enforces, absolutes and boosters.

## What a rewritten skill or agent file says
- The goal of the step and what done looks like (the files it leaves, the command whose pass ends it).
- Order only where order matters, with the reason in a clause ("tests before code: the freeze proves they were red").
- Boundaries, each with its reason: human approval gates, the test freeze, holdout cases, waivers, plan-check, contracts,
  secrets, never editing approval or evidence files, never --no-verify. These stay; their wording may be shortened.
- Exact commands, flags, file paths and section names a script parses (e.g. `## Open questions`, `(proposed at start)`,
  `reviewer: none`, `status: DONE`), unchanged: scripts and hooks read them.

## What goes
- A rule a script, hook or sensor already enforces and reports with a fix line (say "S <cmd> checks this" at most).
- Repeated rules (said in another skill or in the session context), worked examples of formats the format file already holds.
- "never / only / do not / exactly / ALWAYS" where no boundary needs it; turn-count or tool-call minimising ("minimize turns").
- Telling the model how to think or which tools to read with. Step-by-step scripts for what judgment does well.
- History notes ("the 2026-10-25 run did X") inside skill text: they belong in specs and commit messages.

## Size
Target each rewritten file at 40-60% of its current bytes. A file whose pinned behaviour needs more may stay larger; say why.

## Specs
Specs under scripts/*.spec.ts (and eval/*.test.mjs, tests/e2e/**/*.test.mjs) pin skill text. For each failing assertion:
- it pins a boundary, a command, a parsed section name or a behaviour → keep the text it needs (reworded if the regex allows)
  or update the regex to the new wording of the same rule;
- it pins only prose that this rewrite removes on purpose → rewrite the assertion to check the new text, or to check the
  rule is gone (assert.doesNotMatch), and add a one-line comment "P5 2026-12-12: <why>".
Never delete a test that guards a boundary. Run the spec files you touched: node --disable-warning=ExperimentalWarning --test <files>.

## Pass 2: the specs that pin wording (approved by the person 2026-12-12)
The first pass kept every pinned phrase, so the skills shrank only 10%. In pass 2, sort each assertion that reads a skill,
agent or format file into one of three kinds, then cut the file toward 40-60% of its pass-1 size.

1. **Boundary pin, keep** (reword the regex only if the rule's new wording needs it). The text states one of:
   a human gate (approve, waive, SDLC_HUMAN, AskUserQuestion options, answers files); the test freeze, red proof, holdout
   cases, mutation diff; never editing approval, evidence, ledger or generated files; never --no-verify, never weakening a
   test, sensor or contract; plan-check and blast radius; secrets; the review tiers, one review, the security pass; the launch
   budget and draft-PR fallback; an exact S command, flag, path, section name, marker or status line a script, hook or
   CI parses.
2. **Behaviour pin, rewrite.** The assertion stands for a behaviour that a script already checks (a spec of that script
   exists or can be added cheaply). Point the assertion at the script's behaviour, or delete it when the script's own spec
   already covers it, and cut the prose.
3. **Prose pin, remove.** Advice, explanations, worked examples, history ("the 2026-10-25 run"), ordering of sentences,
   tool-usage advice, turn minimising, repeated rules. Replace the assertion with nothing (delete the test, or the one
   assert line) when its only purpose was to keep the prose; when it records a real failure the skill must still avoid,
   keep one short sentence in the skill and a loose regex on its key words.

For each test you delete or rewrite, leave a one-line comment in the spec file: `// P5 pass 2: <kind>, <why>`.
Report the count of assertions per kind for your files.
