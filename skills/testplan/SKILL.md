---
name: testplan
description: Write a sprint's test plan, test cases and test data from its PRD and intents, each case traced to a requirement. For the QA lead.
argument-hint: '<sprint number>'
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts *), Bash(git checkout*), Bash(git add*), Bash(git commit*), Bash(git status*), Bash(git diff*), Read, Grep, Glob, Write, Edit, Agent
---
# Test plan for a sprint

`/rig:chart <N>` writes the test plan as its step 4; use this alone to redo it after the PRD or an intent changed. `S` means `node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts`. Goal: `testplan/plan.md`, `cases.md` and `data/` in which every requirement has a case that could fail.
1. **Which sprint.** `N` is `$ARGUMENTS`. Run `S chart check <N>`; it needs the PRD and the intents from `/rig:chart <N>`; without them, stop and say so.
2. **QA.** Write the plan in this thread from the PRD, every `.rig/product/sprints/sprint-<N>/intents/*.md`, `.rig/product/architecture.md`, the sprint's design doc (the `<date>-sprint-<N>-design.md` in the directory of the `design:` path in `architecture.md`; `design:` names only the newest sprint's doc; `none`, an unset line or a `<...>` placeholder means there is none) and `${CLAUDE_PLUGIN_ROOT}/templates/testplan-format.md` (it holds the columns and the holdout file naming):
   - every requirement gets a case citing its requirement ids, an intent slug and one of its B-numbers; a contract-level case for a `kind: boundary` intent uses that intent's example files;
   - for every `## Access` row of this sprint's intents: one allowed and one refused case per interface (refused only, for `nobody`), the Access column filled as `<action>: allowed <interface>` or `<action>: refused <interface>`;
   - a DR row an AC's case already asserts goes in that case's Requirement column, and every row carries an FR or NFR id beside any DR or AC id;
   - a black-box holdout test in `.rig/product/sprints/sprint-<N>/holdout/` only for a case at Level `holdout`, through the public interface only, calling only its case's intent and that intent's depends;
   - test data is synthetic.
3. **Check.** `S chart check <N> --cases --json`, one fix round, then check again. Launch `rig:evaluator` in test plan mode ("review the test plan for sprint <N>"), write its reply to `.rig/product/sprints/sprint-<N>/testplan-review.md` and fix its findings once.
4. **Commit** on branch `rig/chart-<N>` (`git checkout rig/chart-<N>`, or `git checkout -b` when it does not exist): `git add .rig/product`, `git commit -m "docs: test plan for sprint <N>"`.
5. End with the case count per level, any finding still blocking, and `Next: review the branch, then a person runs /rig:approve chart-<N>`.
