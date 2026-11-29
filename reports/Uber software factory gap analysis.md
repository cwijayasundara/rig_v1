# Uber measures cost; add proof of quality

Uber's "software factory" is a shared agent platform with a disciplined cost programme, and the August 2026 post describing it is mostly about spend: a six-term cost equation, a lever for each term, and dashboards that show engineers what they burn ([Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)). Its weak point is the other side of the ledger: it names revert rate and time-to-recovery as quality signals and publishes neither, so nobody outside Uber can tell whether cheaper sessions produce equal software ([Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)). The most valuable addition to Uber's design is therefore a quality guardrail on every cost change, followed by checks the builder cannot see, an explicit merge policy and post-merge follow-through. rig already has much of that verification machinery, so copying Uber's cost apparatus would add little. rig's most urgent problem, found while checking these gaps, is that **its nightly regression gate and its ablation tool both exercise the frozen `rig-start` mode, not the `rig-on` default it ships**. This report recommends only; nothing was changed or run.

## Evaluator's verdict (Fable 5.2): read this first

An independent check confirmed the repo claims below but changed the ranking. Where this section and the rest of the report disagree, this section wins. Full detail: [evaluation.md](<../research_notes/Uber software factory gap analysis/evaluation.md>).

- **Missed finding:** the nightly eval and CI on main are not starting at all ("account is locked due to a billing issue").
- **Dream** as written cannot open a pull request in CI (no git identity, so the commit fails). Cut it or fold it into `/rig:learn` rather than repair it.
- **W5** variants already exist; it needs a paid run, not a build.
- The "Minion"/"Fawkes" names and the uReview F1 values come from figure images, not the post's text.

| Rank for rig | Do | Cheapest way to prove it wrong |
|---|---|---|
| 1 | Clear the billing lock so CI and eval run | A green run on the next push with no action taken ($0) |
| 2 | Run W5: `sonnet-rig-on` on `knex` and `ui` (about $10) | No trap escapes: later items lose most of their value |
| 3 | Point the gate and ablation at `sonnet-rig-on` | Remove one guard, run 3 times (about $3): gate stays green |
| 4 | Record cache and turn counts in eval rows, then ablate effort and compaction | Cache-read share from stored traces is under about a third of cost ($0) |
| 5 | Cut dream or fold it into `learn` | `sdlc dream --dry` on a fresh clone with old reviews finds nothing ($0) |

For Uber, in order: (1) a paired quality result for each cost default, starting with the cheaper subagent; (2) case counts and intervals for the uReview comparison, with seeded-defect calibration; (3) a risk-tiered merge policy in shadow mode.

## Uber built a platform of agents, not a pipeline

The post sorts usage into four layers, from raw sessions through skill-based sessions and a general hosted agent up to specialised agents for coding (Minion), review (uReview), experiments, alert triage and maintenance (Fawkes). Control over cost and model choice rises with each layer. Spend is decomposed as users × sessions × turns × requests × tokens × price, and the effort goes into the last four terms: a cheaper default model for subagents (called the most impactful setting), Medium reasoning effort, compaction at 400K tokens, a one-hour prompt cache on main threads, tool schemas moved behind a CLI and tool search, a context graph, live cost in the status line and alerts at 50, 80 and 100% of expected spend ([Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)). Other Uber material supplies the plumbing: a model gateway, an MCP gateway, prewarmed cloud dev environments and a skills marketplace ([factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers); [skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)). I found no source describing a shared state machine, artifact chain or stage gate that links the agents into one flow.

The reported results are first-party. **Over 70% of pull requests are attributed to agents** (attribution is undefined), and with the model held constant, cost per 1,000 requests fell about 34% from peak and cost per session 52% from its June peak ([Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)). Both are peak-to-latest figures, which flatters the change and cannot separate it from a shifting workload mix. Spend is described as stabilised, not reduced. An estimate from pixel measurements of the post's unlabelled chart suggests spend grew about 20-fold from February to August while requests grew 9.4-fold; this assumes a zero baseline on the cost axis and is not a fact Uber states ([Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)). Separately, press reports describe a $1,500 monthly per-tool cap from June, seen here only through search summaries ([TechCrunch](https://techcrunch.com/2026/06/02/uber-caps-employee-ai-spending-after-blowing-through-budget-in-four-months/)).

Much of this rests on assets few teams have, including monorepos and build tooling that took years ([factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)). The portable parts are smaller: replace model turns with scripts, bound what a worker returns, attribute cost per skill, ablate skills, and have agents file friction reports ([skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).

## Seven additions would close Uber's quality gaps

Absence from public sources does not prove absence inside Uber. Within what is published, the gaps are consistent. No change-failure rate, escaped defects, rework, or agent-versus-human comparison appears. The model comparison for uReview separates F1 scores of 0.50 and 0.483 with no case count or interval, so only its cost gap is convincing ([Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)). Time to first human review rose from **3 hours in 2024 to 9 hours in 2026**, and humans still approved code at the time of that talk, with auto-approval presented as future direction ([uReview talk](https://ai.engineer/talks/EL123UNokkI-building-ureview-ubers-multi-agent-code-review)). The talk also warns that the corrective signal disappears as humans leave the loop. Uber's COO said in May that the link from token use to shipped features was not yet established ([Gizmodo](https://gizmodo.com/ai-investment-is-harder-to-justify-as-productivity-returns-lag-uber-coo-says-2000763514)).

The steelman is fair: this is an efficiency post, uReview already grades comments with a second model and tracks whether they are addressed ([uReview](https://www.uber.com/us/en/blog/ureview/)), and a separate security post covers runtime policy and admits residual risk ([security post](https://www.uber.com/us/en/blog/securing-ai-agents/)). The additions below target what remains.

| Rank | Add to Uber's design | Expected value | Evidence | Effort | Success measure |
|---|---|---|---|---|---|
| 1 | Cost per accepted change that survives 14–30 days, with quality held non-inferior in paired tests | Very high: makes every other saving trustworthy | Moderate to strong | Medium | Each cost default ships with a paired result and interval |
| 2 | Risk-tiered merge policy: exclusions, risk score, shadow mode, delay, revocation, weekly backtest | High: attacks the review queue safely | Moderate, observational | High | Review wait falls; revert and incident rates per tier do not rise |
| 3 | Intent-linked acceptance checks the builder cannot edit or read, with a "the test is wrong, stop" exit | High | Moderate for detecting gaming; no outcome data | Medium | Visible-minus-held-out pass gap |
| 4 | Post-merge follow-through: corrective-fix rate by autonomy class, rollback capacity, timed rollout | High | Moderate | Medium to high | Corrective fixes at 30 and 180 days |
| 5 | Calibrate judges with human labels and seeded defects; keep deterministic gates in front | Medium to high | Strong that uncalibrated judges are noisy | Low to medium | Seeded-defect catch rate; agreement with humans |
| 6 | Held-out regression sets for automated skill updates, and scheduled retirement of skills and context | Medium | Moderate | Low to medium | No held-out regression; skills removed as well as added |
| 7 | Track turns per successful task, and escalate from cheap to strong model on failure | Medium | One preprint plus inference | Low | Turns and retries per accepted change |

The first row matters because token savings and bill savings diverge. In a paired Claude Code study, aggressive compression cut delivered tool-output tokens 38.4% while billed cost rose, and the authors recommend cost per successful task ([study](https://arxiv.org/abs/2607.12161)). Cheap delegation is similarly unsettled: a re-scoring of 600 trajectories found routing to a cheaper model raised cost in half the settings tested ([TurnCost](https://arxiv.org/abs/2610.15093)). That does not refute Uber's result on its own workload, but it calls for a published A/B. Passing tests is also a poor proxy, since maintainers' merge rate for benchmark-passing patches ran about 24 points below the grader in a small study ([METR](https://metr.org/notes/2026-03-10-many-swe-bench-passing-prs-would-not-be-merged-into-main/)).

For merging, Meta runs staged eligibility rules, a risk score, an LLM review and deterministic validation. It reports reverts at about a third and production incidents at about a fiftieth of other diffs, and calls the comparison observational because it selects low-risk changes ([RADAR paper](https://arxiv.org/html/2605.30208v1)). On hidden checks, frontier agents saturate visible tests while gaps remain on held-out ones ([SpecBench](https://arxiv.org/html/2605.21384v1)). Spotify adds a judge comparing the diff with the request, which it says vetoes about a quarter of sessions, though it had no evals for that judge ([Spotify](https://engineering.atspotify.com/2025/12/feedback-loops-background-coding-agents-part-3)). For follow-through, a preprint on 182 repositories found agentic lines bug-fixed more often (4.0% against 2.7% at 180 days) although they also survived longer ([study](https://arxiv.org/html/2607.09902)). Judges need calibration because four LLM judges agreed barely above chance on a small code test set ([study](https://arxiv.org/html/2604.27727v1)), and self-improvement loops need held-out splits because unregularised search can memorise its training tasks ([RRSI](https://arxiv.org/html/2609.24972)).

## rig already covers much of what the post omits

These comparisons are against the repository, read at commit 71538cf. They compare what rig implements with what Uber discloses, which is not the same as what Uber does. One scope caveat matters: sensors, git hooks and CI run on all work, while frozen tests, holdout cases and the launch budget belong to the opt-in change workflow, which is frozen ([GOAL.md](../docs/GOAL.md)).

| Capability | State in rig | Where |
|---|---|---|
| Hidden and frozen acceptance tests, mutation on changed lines | Present (change workflow) | [CHANGELOG.md](../CHANGELOG.md) 0.11.0, [holdout.ts](../scripts/holdout.ts) |
| Scope judging | Present: deterministic path scope, plus an `unmapped` review category for behaviour no document asked for | [scope.ts](../scripts/scope.ts), [review-brief.md](../templates/review-brief.md) |
| Clean-context code and security review in CI | Present, Opus | [rig-check.yml](../templates/rig-check.yml) |
| Risk tiers, unattended tier-0 merge, revert breaker | Present, off by default (rung 3) | [SECURITY.md](../SECURITY.md), [autonomy.ts](../scripts/autonomy.ts) |
| Reviewer calibration | Present: human-run seeded-defect audits and per-approver catch rate | [SECURITY.md](../SECURITY.md), [audit.ts](../scripts/audit.ts) |
| Reverts turned into review eval cases | Present, a person confirms each | [reviewcases.ts](../scripts/reviewcases.ts) |
| Retry and launch caps | Present: two Stop blocks, five agent launches per change | [hooks.ts](../scripts/hooks.ts), [agents.ts](../scripts/agents.ts) |
| Sandbox and egress allowlist | Present in the managed template only, not the project settings | [managed-settings.json](../templates/managed-settings.json) |
| Live session cost and context | Present | [dashboard.tsx](../hooks/dashboard.tsx) |
| Cost per accepted task | Present in evals only | [gate.mjs](../eval/gate.mjs) |
| Cost per merged change, cache-hit rate, OpenTelemetry setup | Absent; `sdlc report` gives launches, tokens and minutes | [report.ts](../scripts/report.ts) |
| Post-merge quality beyond reverts | Absent from the report | [report.ts](../scripts/report.ts) |
| Triggers from CI failures or alerts | Absent; a CI-failure fix run is listed as a candidate | [GOAL.md](../docs/GOAL.md) |
| Cheaper default subagent | Not matched: project settings set both main and default subagent model to Sonnet | [settings.json](../templates/settings.json) |
| Organisation-wide context graph, MCP gateway, dynamic routing | Absent; a per-repo cited wiki exists and `sdlc map` is deferred | [implementation order](../docs/proposals/2026-11-14-implementation-order.md) |

On the subagent row, the environment variable does not override an agent's own `model` field or the launch parameter, so rig's Opus evaluator stays on Opus ([Claude Code docs](https://code.claude.com/docs/en/sub-agents)). The init skill also pins its Explore agents to Haiku.

rig's own numbers are encouraging and thin. With Sonnet, `rig-on` was accepted 6 of 6 times with no trap escapes, at $0.73 a run on the `hard` task and $0.30 on `brownfield`, against $4.89 and $2.87 for `rig-start` ([results](../docs/proposals/2026-11-14-implementation-order.md)). That is three runs per cell on two tasks. An earlier comparison found rig with Haiku about three times the cost of plain Haiku with both passing ([README](../README.md)). The planned harder eval (W5) is the exit from this saturation, and I found no result file dated after 14 November.

## rig should repair its measurement before adding features

Two project rules bound every recommendation. No new gate, review or stage is added until an eval shows `rig-on` letting through a defect the workflow catches. "Spend ledgers, tiers, story points, budgets and caps" are explicit non-goals, left to `/cost`, `/context` and settings ([GOAL.md](../docs/GOAL.md)). The ranking respects both.

| Rank | Recommendation | Expected value | Evidence | Effort | Success measure |
|---|---|---|---|---|---|
| 1 | Point the regression gate and ablation at `sonnet-rig-on` | Very high | Direct code reading | Small | Baselines exist for the default; a deliberately removed guard turns the gate red |
| 2 | Finish the harder eval (W5); score cost per accepted task with escapes as the guardrail | Very high | rig's own saturated results | Medium; paid runs | At least two traps escape, or the planned second variant confirms none do |
| 3 | Repair the dream loop before anyone enables it, and gate its proposals | High | Code reading, not run; external studies | Small to medium | No duplicate PRs; every proposal carries a replay or eval result |
| 4 | Add post-merge durability to `sdlc report` from git history | Medium to high | Moderate | Small to medium | Share of merged changes later fixed or reverted within 30 days, by tier |
| 5 | Run ablations on subagent model, effort and compaction window | Medium | Mixed externally | Small code; paid runs | Same acceptance at lower cost over repeated paired runs |
| 6 | Document native telemetry export for teams that want field cost | Low to medium; needs your decision | Moderate | Small | One pilot reports cost per merged change with no new rig code |
| 7 | One capped CI-failure fix run, after ranks 1–3 | Medium, unproven | Vendor reports | Medium | Share of fixes a person merges unchanged |

**Rank 1 is the clearest defect.** The nightly workflow runs `haiku-bare` and `haiku-rig` on the `links` variant ([eval.yml](../.github/workflows/eval.yml)). `haiku-rig` carries no `on` flag, which makes it a `rig-start` arm ([arms.mjs](../eval/arms.mjs)), and the committed baseline covers only those two arms ([baseline.json](../eval/baseline.json)). The ablation tool is hard-wired to the same base arm ([ablate.mjs](../eval/ablate.mjs)), and its history file is empty ([ablation.json](../eval/ablation.json)). A regression in the product default can therefore pass nightly, and the "measure, then keep or cut" rule has no recorded verdict. At the recorded prices, three runs each of `hard` and `brownfield` cost about $3, though a nightly schedule of that is a spending choice for you.

**Rank 3 comes from reading [dream.ts](../scripts/dream.ts) and [rig-dream.yml](../templates/rig-dream.yml); none of it was executed.** The workflow runs daily with no opt-in variable, no concurrency group and no check for an open dream PR, unlike the Maintain workflow and contrary to rig's own rules for unattended runs. It dates review findings by file modification time, which a fresh CI checkout resets, so the seven-day window should admit every committed review. Its other input, `unresolved.json`, is gitignored. It sets no git identity and ignores the commit's result. The vendoring step I checked does not install this workflow, which limits exposure. Its proposals can edit `CLAUDE.md` and rules without a replay, although rig has `learn replay` for rules. One study found repository context files did not generally raise success and added over 20% to inference cost ([study](https://arxiv.org/abs/2602.11988)), a good reason to cap what dream adds.

Rank 4 extends revert counting, which already exists, to later fixes on the same lines. It needs no model call, though "later fix" needs a definition a script can apply, and one that overcounts routine follow-ups would mislead. Rank 5 should treat Uber's settings as hypotheses. Subagent frontmatter also offers an experimental cache TTL field in current Claude Code ([docs](https://code.claude.com/docs/en/sub-agents)); I did not verify the existing default or whether it applies to plugin agents. Rank 6 stays within "native first" by shipping settings guidance, not a ledger, but org telemetry dashboards were previously ruled outside rig's scope ([HISTORY.md](../docs/HISTORY.md)). Rank 7 must answer rig's five unattended-run questions; Stripe's comparable limit is two CI rounds before a person takes over ([Stripe](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2)).

### What rig should leave alone

| Do not adopt | Reason |
|---|---|
| Spend tiers, budget nudges, a spend ledger | Declined in [GOAL.md](../docs/GOAL.md). The scaling report in this repo suggests per-run `--max-budget-usd`; reopening that is your call, not an oversight to fix |
| 400K compaction window | rig's measured cost problem was long contexts, and it sets 200K ([DESIGN.md](../DESIGN.md), [settings.json](../templates/settings.json)) |
| Context graph, MCP gateway, skills marketplace infrastructure | Built for Uber's scale; rig ships no MCP server. Revisit `sdlc map` only if W5 escapes are blast-radius misses |
| Dynamic model routing | Listed by Uber as future work; external evidence on savings is mixed |
| A second LLM scope judge or more review passes | The `unmapped` category and one review per change already cover this |
| Wider auto-merge | Rung 3 exists; leave it off until audits and durability data support it. Its existence also sits awkwardly with the "auto-approval" non-goal, which deserves a sentence of clarification |
| Session anti-pattern dashboard, output-compression proxies | New code with no escape it would catch; compression showed little or negative billed savings ([study](https://arxiv.org/abs/2607.12161)) |

If your team already uses Anthropic's newly announced pull request approval features, compare them with rung 3 before extending rig's own path, since "native first" applies. No accuracy data had been published at announcement ([TechCrunch](https://techcrunch.com/2026/11/23/anthropic-launches-claude-ship-letting-ai-agents-review-fix-and-approve-code-changes/)).

## Conclusion

Uber and rig have opposite blind spots. Uber can see what each session costs and has not shown what the output is worth. rig has built an unusual amount of machinery to judge output, but its standing measurements watch a mode it no longer recommends, on tasks its default already passes. For both, the next gain comes from joining the two numbers: cost and surviving quality, on the same changes, for the configuration actually in use.

The open uncertainty is large. No source read here isolates the effect of cheaper subagents on accepted-change quality, no holdout-based "factory" design has published outcome data, and several external studies are preprints read through summaries or abstracts, so check exact figures before quoting them elsewhere. rig's findings come from reading code; no test or eval was run. A paid run of the repointed gate (`node eval/run.mjs` with the `sonnet-rig-on` arm on `hard` and `brownfield`) is the first check, and it is yours to start.
