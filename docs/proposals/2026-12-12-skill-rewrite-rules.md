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
