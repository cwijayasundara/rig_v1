---
name: build
description: Build a planned change test-first - one failing test per behaviour, then the code - on its own branch.
argument-hint: '[<slug>]'
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts *), Bash(git checkout*), Bash(git status*), Bash(git diff*), Read, Grep, Glob, Write, Edit, Agent, Skill
---
# Build a change

`S` means `node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts`.

1. Run `S status --json`; the change (`$0` or the active one) must be at `build`; at `approve`, stop: a person approves first.
2. If HEAD is the trunk, run `git checkout -b sdlc/<slug>`. A missing dependency: add it to the project's manifest; never install it globally.
3. Read `.rig/changes/<slug>/requirements.md` when it exists (never edit it; a test asserts each row's numbers and limits as written) and run `S models <slug>` for this change's models. Tests first, code second, both in this context: the freeze, red-proof, mutation-diff and the hidden holdout cases keep the tests honest, not a separate agent.
   - (a) Tests. For each behaviour write the test that names its B-number and each acceptance criterion it proves (the id in the test name or title; `pr` refuses an intent whose AC no test names). A case whose Data column names a file loads it from `.rig/product/sprints/sprint-<N>/testplan/data/`, unchanged, never a copy. Rejection tests assert the exact message. Write them from spec.md and plan.md's interfaces before reading the bodies of source files the plan changes, and see each fail with `S run --expect-fail -- "<test command>"`. A `[sensor: <ids>]` behaviour gets no test. Run (via `S run --`) the lint, types and duplication `cmd` of `.rig/sensors.json` on the test files and fix what they report.
   - When `intent-map.md` exists (frozen at approval; never edit it), also write the formal checker its `## Formal command` names, frozen with the tests (`tests-freeze` takes its path even outside the test paths, so give it its own directory), and the empirical tests, each scenario runnable with `S run`.
   - (b) Run `S tests-freeze <slug>`: it hashes the test files and their support files and commits them (`test(<slug>): freeze tests from the test writer`) so the hand-off commit holds the tests alone; it refuses to freeze nothing when spec.md has B-numbered behaviours. From then on a change to a frozen file blocks locally and in CI.
   - (c) Code, only after `S tests-freeze`: write until `S run -- "<test command>"` passes, never editing a frozen test. A wrong test is fixed as in (a) with the reason, then `S tests-freeze <slug> --why "<reason>"`; a file leaves the set only with `--drop <file>`; each re-freeze and drop is listed for the reviewer and the PR needs a person. A `mutation-diff` failure: tighten the tests against the survivor list, then `S tests-freeze <slug> --why "<reason>"`. When the code passes and `intent-map.md` exists: run each scenario with `S intent-record <slug> <E-id> -- "<test command>"` (never write its `status`, `command` or `commit`), and plant each clause's bug in a scratch copy, never the branch, listing it in the checker's JSON line. A surviving planted bug is fixed (tighten the clause, which needs a re-approval) or, when the mutant is not a bug, ruled on by a person; give them `! SDLC_HUMAN=1 S intent-adjudicate <slug> <mutant-id> non-bug --clause <C-id> --by <name> -- "<reason>"` with `S` spelled out; never write `adjudications.json` yourself.
   When `intent.md` has a `from-diff:` line the code already exists: each test is seen to pass with `S run -- "<test command>"`, no `--expect-fail` step; red-proof in `/rig:test` runs the new tests on the base, where they must fail. A test passing there proves nothing: rewrite the test, never the base.
   Touch only the files plan.md lists; for another, add it under `## Files` with the reason under `## Decisions`, then `S plan-check <slug> --commit`. A change to approved scope, contracts or acceptance criteria goes to the chart: stop, keep the branch, open a draft (item 8) naming it.
   A listed test pinning behaviour this change alters is updated to the new expectation (an assertion is never removed or loosened); run the whole suite before `/rig:test`.
   When plan.md has `## Phases`, finish and verify one phase before the next and tick it (`- [x]`); a resumed build starts at the first unticked phase.
4. For an operation that can raise, check each step after the commit point: it must not report failure once the change is in place.
5. The hooks run the sensors after each edit and each turn: fix what they report, and never weaken a test, sensor or contract file.
6. Only when the plan's independent groups of files are too large for one context, run one foreground `general-purpose` agent on the `build` model per group after the freeze, with a brief of at most 60 lines (behaviours, files, test command) ending `End your answer with one line: status: DONE, status: DONE_WITH_CONCERNS <the concern>, or status: BLOCKED <why>.`
7. Hidden acceptance cases run in `/rig:test`; a failure names a case id and its requirement: fix the code against it.
8. An agent that ends `status: BLOCKED`, or a launch denied for the launch budget, gives `S pr <slug> --draft "<why>" --message "<type(scope): summary>"` and no retry.
9. Tests use the stand-in the architecture's `## Integrations` row names; a test needing a live service is marked and skips without credentials.
10. With every behaviour passing, call the Skill tool: skill `rig:test`, args `<slug>`, in this turn.
