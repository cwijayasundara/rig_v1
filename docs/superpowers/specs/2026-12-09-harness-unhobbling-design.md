# Unhobbling rig: harness improvement recommendations (design)

Source: Lance Martin, "Unhobbling agent harnesses" (claude.dev blog, 2026-12-08; announced at https://x.com/RLanceMartin/status/2130378291513299171), the `/claude-api harness-audit` run of 2026-12-09, and rig's own eval results. Status: recommendations, none implemented. Each one is a hypothesis to measure, not a decision.

## Intent
rig was built on many references, most of them written for earlier models. The article's thesis: structure that patched an old model's gap becomes dead weight, or a hobble, once the model no longer has that gap. The right amount of structure moves with each model generation. This document lists every place rig carries structure that may no longer earn its cost on the current models (Sonnet 5.5 build, Opus 5.5 evaluate, Haiku 5.5 light build), what to change, and the eval that decides each change.

## The article's nine anti-patterns, and its keep list
| # | Anti-pattern | What it is | Article's measured cost (toy benchmark) |
|---|---|---|---|
| 1 | Verification rituals | "double-check your work" injected per step | +23% cost, no accuracy gain |
| 2 | Redundant review steps | an evaluator per stage instead of one final completion check | +89% cost, no accuracy gain |
| 3 | Reasoning scaffolds | forced reasoning in tags, `think` tools | unnecessary since interleaved thinking |
| 4 | Fixed process guidance | fixed step orders, sprints, rules | Claude Code cut >80% of its system prompt, no loss |
| 5 | Narrow tools | purpose-built tools that cap what the model can do | general tool used 1/3 of the output tokens |
| 6 | Mis-calibrated sub-agents | pre-defined specialists, enforced delegation | +55% cost |
| 7 | Undersized token budgets | a small budget shown as a countdown | 41% vs 100% late-shift resolution |
| 8 | No sense of time | a timeout with no visible clock | Opus 5.5 paces itself well when shown elapsed time |
| 9 | Boosters | IMPORTANT / MUST / CRITICAL | +11% cost from "be extra careful" |

Keep (the article's "overall guidance"): checks on finished work against clear completion criteria, with specific failures sent back and retries limited; effort as the depth control; goal + reasons + completion criteria, with steps prescribed only where order or completeness matters; general tools, and narrow tools that enforce a boundary; delegation only where it pays; real time and token limits shown, hard limits kept as backstops; a way for unattended runs to report a broken environment; one final completion check.

## Evidence from rig's own evals (before this change)
`eval/results/2026-11-14-hard-*.jsonl`, variant `hard` (five planted traps), Sonnet 5.5, 1 to 2 runs per arm:

| Arm | What runs | $ / run | Minutes | Sessions | Traps passed |
|---|---|---|---|---|---|
| sonnet-bare | no rig | 0.44 to 0.48 | 2.4 to 2.7 | 1 | 5/5, 4/5 |
| sonnet-rig-on | rig installed, plain prompts: hooks, sensors, guides | 0.66 to 0.77 | 3.5 to 3.8 | 1 | 5/5, 5/5, 5/5 |
| sonnet-rig | the full workflow: start, plan, build (test writer + implementer), test, pr (reviewers, confirm) | 6.58 to 7.22 | 37 to 40 | 15 to 20 | 4/5, 4/5 |

The lift comes from the deterministic layer (hooks, sensors). The multi-agent workflow costs about 10x and still missed the refund-rule trap that rig-on caught. The sample is tiny; the re-run under "Eval results" below is the check. `eval/ablation.json` is empty: no component of rig has ever been ablated, so no component's cost is justified by a recorded measurement yet.

## Keep: what the article supports and rig already does well
- The deterministic layer: sensors, the Stop-hook quality gate (`scripts/hooks.ts`), `S verify`, red-proof, traceability, mutation-diff, hidden holdout cases. These are "checks on finished work against completion criteria", the article's first keep item.
- Integrity boundaries: `tests-freeze`, harness-tamper, secrets, the permission deny and ask rules, CI recomputing every verdict, the human approval gates. Boundaries are never removed to save cost.
- Progressive disclosure: guides injected the first time a matching file is touched (`guidesFor` in `scripts/hooks.ts`), the skills pattern the article recommends over specialists.
- Limited retries with specific failures fed back: `MAX_BLOCKS`, "fails twice, then a waiver request". The article endorses limiting retries; only the values are unmeasured (R6).
- The ablation machinery itself (`eval/ablate.mjs`, `eval/ablation-tags.json`): the right tool for every recommendation below. It has never been used.

## Recommendations
Ordered by expected impact. Each gives the location, the change, the anti-pattern, what could break, and the eval that decides it. "Measure first" means the change ships only when its eval holds the trap score and lowers cost per accepted run.

### R1. One final review per change, not one per stage (anti-patterns 2, 6) - highest impact
Where: a change can launch a plan evaluator (`skills/plan/SKILL.md` step 5), a code reviewer and a security reviewer (`skills/pr/SKILL.md` step 2), a confirm pass (pr step 4), and then CI runs two more Opus reviews of the same diff (`templates/rig-check.yml:70`, `:83`). A sprint chart launches a conversion review, the architect, a QA agent, the evaluator, a fixer and a confirm evaluator (`skills/chart/SKILL.md` steps 1, 2, 4, 5).
Change:
- Review a diff once: either the local `/rig:pr` reviewer or the CI `ai-review` job, not both. Recommended: keep CI (clean context, base-branch rules, cannot be skipped) and make the local review the fallback when CI is off. Keep the security review at risk tier 2; it is a safety check (keep list).
- Drop both confirm passes (chart step 5, pr step 4). Re-running `S verify` and `S chart check` is the deterministic confirmation; a model re-reading its fix list is the ritual the article measured at +23%.
- Fold the conversion review into the final chart review on tiers M and L, as tier S already does.
- Plan evaluator: keep only where a contract changes (a boundary), drop it for `weight: full` alone.
Risk: a review catches design and `unmapped` findings no sensor sees. Test: `eval:review` (seeded defects) before and after, plus the `hard` and `traps` variants; the findings caught must not drop.

### R2. Fold the specialist chart agents into the main loop (anti-pattern 6)
Where: `skills/chart/SKILL.md` launches `rig:architect` (`agents/architect.md`), a QA `general-purpose` agent, a fixer, and relaunches the architect per fix round. Each starts cold, re-reads the PRD, ledger, brief and formats, and hands back a summary.
Change: the main thread writes intents, architecture, plan and test plan itself, with the format files (`templates/*-format.md`) loaded as skills (the progressive pattern rig already uses for guides). Keep one sub-agent only where measured context size requires it (a large brownfield repo). Keep the evaluator as the single final check (R1), on a different model from the writer.
Risk: one context holding PRD, ledger, design and formats. Test: `eval:chart` on the fixtures, comparing `chart check` findings, evaluator findings, cost and minutes.

### R3. Measure the test-writer / implementer split before keeping it (anti-pattern 6)
Where: `skills/build/SKILL.md` step 3 (a), (c): tests in one agent context, code in another; for `weight: light` the implementer is a further agent.
Why it may be redundant now: `tests-freeze` (hash-locked, blocks in CI), red-proof, mutation-diff and the hidden holdout cases already stop an implementer from bending tests to code. The separate context was the pre-freeze defence.
Change (measure first): an arm where one context writes the tests, freezes them, then writes the code. Keep the freeze and every sensor.
Test: `hard` and `traps` variants, three runs each, `escaped` and `trapFailures` as the score.

### R4. Rewrite the skills as goal, reasons and done criteria (anti-pattern 4)
Where: `skills/chart/SKILL.md` (23 KB, 8 numbered steps with dense nested rules), `skills/init/SKILL.md` (16 KB), `skills/pr/SKILL.md` (12 KB), `skills/start/SKILL.md` (9.6 KB), `skills/build/SKILL.md` (7.5 KB). Total skill text 71 KB, loaded whole each time a skill runs.
Change: each skill states the goal, why it matters, what done looks like (the `S ... check` or `S ... done` command that must pass), and only the steps whose order matters (freeze before code; ledger before architect). Delete prose that restates what a check already enforces: "never edit requirements.md" (a hash enforces it), blast-radius rules (`S approve --check`, `plan-check`), ledger order (`S chart done`), the at-most-4-questions batching. Where a rule is kept, say when it applies and why.
Target: under 40% of today's size per skill. Test: the full journey (`npm run e2e`) and `eval:chart`; a lost rule shows as a check failing later, which is the point of having the checks.

### R5. Remove boosters (anti-pattern 9)
Where: count of IMPORTANT / CRITICAL / MUST / NEVER / ALWAYS: chart 40, pr 25, init 22, `agents/architect.md` 19, `agents/evaluator.md` 18, `templates/rig-check.yml` 18, build 17, plan 15, start 10.
Change: keep "never" only on a permission or integrity boundary, with its reason in the same sentence; rewrite the rest as plain statements; delete the ones a check enforces. Do this inside R4.
Test: with R4.

### R6. Show limits, and size them from measurement (anti-patterns 7, 8)
Where and change:
- `scripts/agents.ts:7` `LAUNCH_BUDGET = 5` (the sixth launch of a change is refused): the model learns it only from the refusal. Show the budget and launches used in the SessionStart context and `S status`; after R1 to R3 cut launches, re-size it from the measured launches per change.
- Retry caps: `MAX_BLOCKS = 2` (`scripts/hooks.ts:187`), "1 fixer launch max" and "never a third" (chart step 5), "fails twice, then waiver" (test, pr). Keep them as backstops; record how often each fires per run in the eval row, and count a capped run as "capped".
- Turn caps: `maxTurns: 30` (`agents/evaluator.md`), `25` (`agents/architect.md`), `--max-turns 25` (`templates/rig-check.yml:70`, `:83`), `--max-turns 15` (`scripts/dream.ts:54`). Measure turns used on the current models; size each at about the 99th percentile.
- Time: unattended runs (autonomy rungs and `S queue next`, the `/goal` loops of `tests/e2e/loops-live.mjs`, the 20-minute `npm run e2e` deadline, dream) show no elapsed time or time budget. Put the budget in the brief ("You have about N minutes; finishing sooner is better") and, where the driver can, the elapsed minutes.
Test: `hard` variant; the countdown-style regressions the article measured show up as early stops and hand-off notes.

### R7. Set effort per role and sweep it (keep list: effort before instructions)
Where: `agents/evaluator.md:6` `effort: high` (Opus 5.5 defaults to `medium`; levels do not map one to one from Opus 5), `agents/architect.md:6` `effort: medium`, the CI reviews and `scripts/dream.ts:54` set none, `tests/e2e/driver/live.mjs:18` `effort = null` for the Haiku actor.
Change: set effort explicitly everywhere a model runs; sweep low, medium, high per role on cost per accepted run. Sonnet 5.5 starting point for agentic coding: `medium`. Raise effort before adding "be careful" text.
Test: the eval arms with `effort` (`haiku-low-*` show the mechanism exists); add `sonnet-rig-on` at low and medium.

### R8. Drop reasoning scaffolds (anti-pattern 3)
Where:
- The "premise sentence" rule ("when a finding survives your fix, write in one sentence the premise it rested on") in build step 5, test step 2, pr step 4.
- Chart step 2 on tiers M and L invokes `superpowers:brainstorming` and then forbids its conversation, its section-by-section approval and its spec review: the skill is called and fought.
Change: delete the premise rule (thinking does this); in chart, write the design doc directly from a short goal-and-done brief, and call brainstorming only with `--ask`, where its conversation is wanted.
Test: `hard`, and `eval:chart` for the design-doc change.

### R9. Wording that discourages tools (Sonnet 5.5 shift)
Where: `agents/architect.md` "**Minimize turns and tool calls:**". Sonnet 5.5 follows tool-discouraging wording literally.
Change: keep the useful part ("read the PRD, ledger, brief, architecture and format files in one parallel Read batch") and drop "minimize".
Test: with R2.

### R10. Narrow tools: review, mostly keep (anti-pattern 5) - low priority
Where: `scripts/sdlc.ts` subcommands. Most guard evidence or a boundary (`approve`, `tests-freeze`, `verify`, `waive`, `intent-record`) and stay. Review the ones that only write markdown the model could edit itself (`chart answer`, `chart finding`) and keep those only if a check reads their output in a form an edit could break.

### R11. A problem-report path for unattended runs (keep list)
Where: only sub-agents have one (the `status: BLOCKED` line, `scripts/agents.ts` `parseReport`). The unattended main loops (queue, autonomy, e2e live, dream, CI review) have no way to say the environment is broken (missing file, bad credential, a tool silently failing).
Change: one `S report "<what is broken>"` command that appends to `.rig/reports.jsonl` (never secrets or file contents), returns a fixed acknowledgement, and is surfaced by the dashboard and the session-start context.

### R12. Context hygiene and resume (harness-audit)
- SessionStart re-injects its routing line, rules and status on `resume` as well as `compact` and `clear` (`hooks/hooks.json` matcher). On `resume` the text is already in the conversation; run it on `startup`, `clear` and `compact` only, if a check shows duplication.
- The UserPromptSubmit carry-over of non-blocking warnings every turn: keep, but cap it to new warnings.
- Eval rows: many have `turns: null`; record turns, launches, cap hits and cost per accepted run on every arm so each recommendation can be judged.

### R13. The eval's sleep check penalised sub-agents (fixed in this change)
Where: `tests/e2e/assert/process.mjs` flagged any gap over 5 minutes between a session's events as "the machine slept", and `eval/run.mjs` then threw the run away unscored and retried it. A foreground sub-agent streams nothing to its parent while it works, so a build session with three sub-agents showed a 445-second gap. Every full-workflow run was marked invalid, cost was spent, and the multi-agent arms could never be scored: the measuring stick was itself hobbled by the structure it measures.
Fix: a gap counts only while no tool call is running (`tool_use` with no `tool_result` yet); the "computer went to sleep" text still marks a real sleep. Spec: `tests/e2e/assert/process.test.mjs`, "a gap while a tool call is still running ... is not the machine asleep". Re-read on the invalidated session, the largest gap outside a tool call was 10 seconds.

## Not recommended
- Removing any sensor, the holdout cases, the freeze, the approval gates or the CI recompute: they are the measured lift and the integrity boundary.
- Removing the security review at risk tier 2: a safety check.
- One default budget for every task (the article's anti-pattern 7): size from measurement instead.

## Order of work
1. R1 and R3, measured on `hard` and `traps` (biggest cost, the evals already exist).
2. R4 + R5 + R8 + R9 as one skill-text rewrite, measured on the journey and `eval:chart`.
3. R2, measured on `eval:chart`.
4. R6, R7 (sizing and effort sweeps) once launches per change have settled.
5. R10 to R12 as cleanup.
Use `eval/ablate.mjs` for each removal (add a tag per removed component to `eval/ablation-tags.json`), at least 3 runs per arm, and record the verdict in `eval/ablation.json`. Re-run at each model release.

## Eval results
Run 2026-12-09, variant `hard` (five planted traps, 47 checks), 3 runs per arm, arm order shuffled per round. Raw rows: `eval/results/2026-12-09-unhobble-hard.jsonl` (round 1) and `eval/results/2026-12-09-unhobble-hard-r23.jsonl` (rounds 2 and 3). Run with the sleep-check fix of R13; an earlier attempt, before the fix, lost one full-workflow run to the false "sleep" flag.

| Arm | Accepted | $ per run (mean) | $ per accepted run | Minutes | Sessions | Turns | Permission denials | Traps missed |
|---|---|---|---|---|---|---|---|---|
| sonnet-bare | 3/3 | 0.52 to 0.61 (0.55) | 0.55 | 2.4 to 3.2 | 1 | 56 to 63 | 0 | none |
| sonnet-rig-on | 3/3 | 0.65 to 0.74 (0.69) | 0.69 | 3.4 to 3.8 | 1 | 61 to 66 | 0 to 1 | none |
| sonnet-rig (full workflow) | 2/3 | 6.51 to 7.18 (6.93) | 10.40 | 57 to 62 | 14 to 18 | 317 to 418 | 15 to 25 | race (1 run) |
| haiku-rig-on | 3/3 | 0.07 to 0.21 (0.16) | 0.16 | 3.0 to 3.8 | 1 | 50 to 66 | 0 to 1 | none |
| haiku-rig (full workflow) | 0/3 | 2.83 to 3.87 (3.21) | none accepted | 40 to 56 | 14 to 21 | 327 to 431 | 10 to 25 | race (2 runs), nfr + flag (1 run) |

Total spend about $45, including the runs lost before the fix.

What it shows:
- The full workflow is the costliest arm and the least accurate one, on both models: 10x to 15x the cost of rig-on, 15x the minutes, and 2/3 and 0/3 accepted against 3/3. The traps it missed (a stock race returning 400 instead of 409, an NFR on pagination, an unknown CLI flag) are ones the single-loop arms caught every time. This supports R1, R2, R3 and R4: the multi-session, multi-agent process is not buying accuracy on this task; it is losing some.
- The full workflow hits 10 to 25 permission denials per run against 0 or 1 for the single-loop arms. Each denial is a wasted turn (R14 below).
- One haiku-rig run ended with "approve refused: nothing to approve yet: page-orders has no plan.md": a workflow step ran out of order, a failure mode only a fixed multi-step process has.
- rig-on and bare Sonnet 5.5 both passed every trap, so this variant no longer measures what rig-on adds over bare on Sonnet 5.5 (the 2026-11-14 bare runs missed the refund rule once in two). Before cutting any sensor or hook, strengthen the eval (R15). rig-on costs about 25% more than bare here, the price of the hooks and sensors.
- Haiku 5.5 with rig-on was accepted 3/3 at $0.16, the cheapest accepted arm: the light build model plus the deterministic layer is the strongest cost/accuracy point measured.
- Small samples (3 per arm). The direction is consistent across both models and all six full-workflow runs; the exact ratios are not precise.

### Follow-ups the results add
R14. Permission denials in the workflow. 10 to 25 denials per full-workflow run (sessions under `EVAL_ALLOW`, `eval/lib/cli.mjs`). Read which commands were denied (`row.sessions[].denials`) and either allow the safe ones in the template settings or stop the skills from calling them (the compound-command bans in the skills exist because of this).
R15. Strengthen the `hard` variant before ablating sensors. Add traps that bare Sonnet 5.5 fails (the article: strengthen the eval before loosening the harness; add the failure a check was written for before testing its removal). Then run `eval/ablate.mjs` per sensor and hook.

### R1 result (2026-12-09, branch `feat/r1-one-review`, commit 3552b05)
What changed: no confirm agent after the pr fix wave (bare `→ fixed` lines are counted apart by `scripts/risk.ts` as "fixed by the builder, not re-reviewed"), and the plan evaluator runs only for a plan that changes a contract. The local-versus-CI review duplication is not changed: CI does not run in the eval, so the eval cannot measure it, and skipping the local review needs a decision on what CI may trust.

`hard` variant, 3 runs per arm, compared with the full-workflow rows above. Raw rows: `eval/results/2026-12-09-r1-sonnet-rig.jsonl`, `eval/results/2026-12-09-r1-haiku-rig.jsonl`.

| Arm | Runs that stalled at the start | Complete runs accepted | $ per complete run | Opus $ per complete run | Agent launches per complete run | Minutes |
|---|---|---|---|---|---|---|
| sonnet-rig, before | 0 of 3 | 2 of 3 | 6.51 to 7.18 (6.93) | 1.48 to 2.08 (1.82) | 17 to 19 | 57 to 62 |
| sonnet-rig, after R1 | 1 of 3 | 1 of 2 | 5.99 to 7.68 (6.84) | 1.41 to 3.26 (2.34) | 14 to 27 | 50 to 53 |
| haiku-rig, before | 0 of 3 (1 stalled later) | 0 of 3 | 2.83 to 3.87 (3.21) | 1.45 to 2.63 | 17 to 22 | 40 to 56 |
| haiku-rig, after R1 | 2 of 3 | 0 of 1 | 2.89 | 1.75 | 16 | 47 |

Verdict: no measured effect. Cost per complete run and Opus spend are within the noise of the runs before, and accuracy is as poor as before. The confirm pass and the plan evaluator were a small share of the spend; the cost sits in the number of sessions and agents per change (14 to 27 launches; the Sonnet main threads and their test-writer and implementer agents are about two thirds of the dollars). By this document's own rule the change does not ship on this evidence. The next lever is R3 (one context for tests and code) and the session count itself (R2, R4).

A second finding: 3 of the 6 runs after R1 (and 1 of 6 before) stopped at the start. The start session asked open questions, the plan session asked again instead of writing `plan.md`, and the eval driver answers only a refusal that says "open question" (`tests/e2e/lib/flow.mjs`, pinned by `flow.test.mjs` "a refusal that is not about open questions is never answered"), so `approve` refused on "no plan.md" and the run ended. A fixed multi-step workflow fails this way; one loop does not. Whether the driver should answer in this case is a decision for the person, since it inverts a spec.
