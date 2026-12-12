# Unhobbling, round 2: one loop per change

Date: 2026-12-12. Follows `docs/superpowers/specs/2026-12-09-harness-unhobbling-design.md` (R1 to R15) and the 2026-12-12 audit (`docs/feedback/2026-12-12-codebase-recommendations.md`). Source: Lance Martin, "Unhobbling agent harnesses" (claude.dev blog, 2026-12-08). Status: P2 (partly) and P3 done on `feat/unhobble-r2`; the rest are proposals, each decided by the eval named.

## Finding
The measured lift is in the deterministic layer; the cost and the misses are in the multi-session workflow. `hard` variant, 3 runs per arm (2026-12-09):

| Arm | Accepted | $ per accepted run | Minutes | Sessions / agent launches |
|---|---|---|---|---|
| bare Sonnet 5.5 | 3/3 | 0.55 | ~3 | 1 |
| rig-on (hooks, sensors, guides; plain prompts) | 3/3 | 0.69 | ~3.5 | 1 |
| rig full workflow, Sonnet | 2/3 | 10.40 | ~60 | 14 to 20 / 14 to 27 |
| rig full workflow, Haiku | 0/3 | none accepted | ~50 | 14 to 21 |

R1 (one review per change) had no measured effect: reviews were a small share of the spend. The cost is the number of sessions and agents per change, and the fixed start, plan, build, test, pr sequence adds a failure only it can have (3 of 6 R1 runs stalled at the start-to-plan hand-off).

Of R1 to R15: R1 (except the local-versus-CI review), R5 (no IMPORTANT / MUST / CRITICAL left in any skill or agent) and R13 are done. R2, R3, R4, R6, R7, R8, R9, R11, R12, R14 and R15 are open.

## Permission denials (R14), from the eval traces
`trace[].denied` in the 2026-12-09 rows (21 rows) holds 192 denied commands:

| Kind | Count |
|---|---|
| compound commands (`;`, `&&`, `\|`, `echo $?`) | 107 |
| `cd` | 22 |
| a path outside the repo (`/tmp`, scratchpad) | 18 |
| `gh` (`gh pr list`) | 10 |
| `sdlc.ts run` / test commands called directly | 9 |
| heredoc writes (`cat > file <<EOF`) | 8 |
| `for` loops, `awk`, `python3 -c`, other | 18 |

The prose rule ("run each command as its own Bash call", SessionStart context and 8 skills) does not stop the model from writing compound commands; the denial does, one wasted turn each. The rule is a ceiling that does not work as a rule.

## Proposals, by priority

### P1. One loop per change (replaces R3, most of R4)
Collapse `/rig:start`, `plan`, `build`, `test`, `pr` into one session. Goal: the intent. Done: `S pr` passes, which already refuses without B-numbered behaviours, a clean `plan-check`, tests frozen before code, a fresh passing `verify.json` and the holdout cases. Prescribe order only where it matters (freeze before code; plan committed before code), both already enforced. Drop the separate test-writer and implementer agents (`skills/build/SKILL.md` step 3): `tests-freeze`, red-proof, mutation-diff and the holdout cases are the defence against bending tests to code. Launch an agent only where context size needs it.
Decided by: a `sonnet-rig-loop` arm on `hard` and `traps`, 3 runs; ships at accepted >= rig-on and cost <= about 2x rig-on.
Built on `feat/p1-one-loop`, not merged until the eval decides: `skills/build` step 3 writes the tests, freezes them and writes the code in one context (no test-writer, implementer or fallback agent; step 6 agents only when the file groups outgrow one context). Finding while building it: the shipped skills already chain start, plan, build, test and pr in one turn when `gates.plan` is false, the default; every rig-start eval arm forced `gates.plan: true` (`eval/setup.mjs`), which is what split each change into start, plan, answer and build sessions. The new `sonnet-rig-loop` and `haiku-rig-loop` arms run the shipped default, one `/rig:start` session per change with at most 2 continuations (`runLoop`, `tests/e2e/lib/flow.mjs`), on `hard` and `ui` only (the other variants edit contracts on the change branch). `traps` needs that resolved before it can carry a loop arm.

### P2. Make the eval able to see harm (R15, audit section 3)
- Done here: `eval/gate.mjs` compares `minAcceptedRate` as an exact fraction (`"2/3"`; `0.67` rejected 2 of 3), filters rows by variant, counts a row read twice once, and leaves out runs the runner marked `infra` (it checked a `failed` field the runner never writes, so a slept run counted as a miss). `eval/baseline.json` uses `"2/3"`.
- Open: traps that bare Sonnet 5.5 fails (it now passes every `hard` trap, so a cut cannot show harm); confirming them needs a paid run. Open questions visible to the driver before a missing `plan.md` hides them. Paired comparisons (same task, model, budget).

### P3. No reasoning scaffold (R8) - done here
The Stop gate still lists the blocks a fix did not clear (specific failures fed back), but no longer asks for "the premise in one sentence" (`scripts/hooks.ts`, `stillFailing`). The same rule is gone from `skills/build`, `skills/test` and `skills/pr`; a waiver request's reason now says why the check still fails.

### P4. Let the permission layer, not prose, bound the shell (R14) - done on feat/unhobble-r3
Done: read-only Bash allow rules in both settings templates and the eval allow-list; the one-command-per-call rule removed from the session context, 7 skills, the evaluator, the QA format and the eval prompts; only the write rule stays, with its reason (the per-edit checks see only Edit and Write).
Allow the safe compound and read-only forms in the eval allow-list (`eval/lib/cli.mjs`) and the template settings, or show why each stays denied; then delete the "own Bash call" rule from the SessionStart context (`scripts/hooks.ts` `hookSessionStart`) and the skills. Decided by: denials per run and $ per accepted run on `hard`.

### P5. Skill text as goal, reasons and done (R4) - first pass done on feat/unhobble-r3
First pass (rules in `2026-12-12-skill-rewrite-rules.md`): skills, agents and format files 134 KB -> 121 KB. The 40% target was not reached: about 600 spec assertions pin skill wording, and the pass kept every pinned rule. Pass 2 sorted the pinned assertions (boundary kept, behaviour re-pointed, prose removed) and cut again: 121 KB -> 104 KB (78% of the start). The rest is boundary text and parsed formats; a further cut means changing what scripts parse, not prose.
Skills and agents are 135 KB (chart 23 KB, init 16 KB, pr 12 KB); absolute words remain (chart 67 "never / only / do not", pr 37); `pr` step 4 is one 2,000-character paragraph. Keep only order that matters and boundaries with their reason; delete rules a check enforces. Target under 40% of today's size. Decided by: `npm run e2e` and `eval:chart`.

### P6. Stop calling brainstorming and then overriding it - done on feat/unhobble-r3
start and chart call `superpowers:brainstorming` only with `--ask`.
Chart step 2 and start step 2 call `superpowers:brainstorming` and then forbid its conversation, sections and spec review. Write the design from a short goal-and-done brief; call brainstorming only with `--ask`. Decided by: `eval:chart`.

### P7. Fold the chart specialists into the main loop (R2, R9) - done on feat/unhobble-r3
The chart session writes intents, architecture, ADRs and the test plan itself (`templates/architect-guide.md`); `agents/architect.md`, the fixer and the QA agent are gone; `rig:evaluator` stays as the one review on its own model.
Architect, QA agent, fixer and re-architect become the main thread, with the format files loaded as skills; one final evaluator on a different model stays. Drop "Minimize turns and tool calls" from `agents/architect.md`. Decided by: `eval:chart`.

### P8. Show the real limits (R6) - launch budget done on feat/unhobble-r3
Done: the session context shows `Agent launches: N of 5`. Left: elapsed time in unattended briefs, maxTurns sized from measured use.
Show `LAUNCH_BUDGET` (`scripts/agents.ts`) and launches used in the session-start context and `S status`, re-sized after P1. Put elapsed time and the time budget in unattended briefs (autonomy and queue, `loops-live`, dream). Size `maxTurns` from measured use.

### P9. Cleanups - mostly done on feat/unhobble-r3
Done: `S problem "<what>"` (R11; shown at the next session start), `--effort medium` for dream and `--effort high` for both CI reviews (R7). Left: SessionStart on resume (no duplication measured), the local-or-CI review decision (the person's).
Explicit effort for the CI reviews and `scripts/dream.ts` (R7); `S report` for unattended runs (R11); SessionStart on `resume` only if duplication shows (R12); choose the local review or CI `ai-review` (needs the person's decision on what CI may trust).

## Keep
Every sensor, the holdout cases, the freeze, the approval gates, CI recompute, the tier-2 security review, the retry caps as backstops.

## Order
1. P2 (rest) and P3, P9: code and spec changes, `npm run test:changed`.
2. P1 as one change, then its eval.
3. P4 to P7 as one skill-text rewrite, then the journey and `eval:chart`.
4. P8 once launches per change settle.
