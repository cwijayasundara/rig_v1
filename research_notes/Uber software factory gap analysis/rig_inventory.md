# rig inventory against the Uber software factory post

Date: 2026-11-29. Scope: local read of the rig repo (HEAD `main`), plus one fetch of the Uber post. No repo file was edited except this note.

Source key:
- **[Uber]** https://www.uber.com/us/en/blog/efficient-software-factory/ . Read through the WebFetch tool, which returned a model-written summary, not the page text. Its numbers and headings are the summary's; I did not check quotes against the page. Treat every Uber figure below as "reported by the summary of the post". Uber's own text is thin on verification, human gates, autonomy and repo scale (the summary says so explicitly).
- **[file:line]** a file in this repo. Section names are used where a line number was not pinned.
- **[git]** a file that existed in git history but not in the working tree. Read with `git show <commit>^:<path>`.
- **[inference]** my reading, not a source's claim.

Status legend: PRESENT (built and wired into the default path), PARTIAL (built for a narrower case, or only as a manual or opt-in step), PLANNED (written down, not built), ABSENT (no evidence in the tree).

## Key Question 1: For each axis, is it present, partial, planned or absent?

### Axis 1. Stages of delivery
**Status: PRESENT for the inner and outer loops. ABSENT for deploy, observe and on-call stages.**

Takeaway: rig has a full chain from charted intent to PR with a human gate at each stage, but it stops at the PR. Its only run-side piece is a production-gate hook template.

Cited findings:
- The stage chain is chart, start, plan, approve, build, test, pr, rig-check, then a production gate. Skills live under `skills/` (start, plan, build, test, pr, chart, testplan, wiki, learn, rule, init, upgrade, app, arch, approve, waive, autonomy). [README.md "The path" and "The big picture"]; [DESIGN.md §4 "The change lifecycle"]
- The run-side piece is `templates/production-gate.sh`, a managed hook that blocks a Bash command naming `deploy` and the production environment unless `RELEASE_APPROVAL` is set. The gate is a text match. [SECURITY.md:11]
- Uber describes agent categories as code generation, validation, deployment, observation and maintenance, but only in the alt text of a figure. The summary gives no stage list. [Uber, "Four Layers of Agent Usage"]
- Uber says managed agents handle code review, self-healing CI failures, E2E PRs with visual validation, on-call alert triage, bug debugging and code maintenance, with human review or escalation. [Uber, "Introduction and Headline Numbers"]

Inferences:
- rig has the equivalent of Uber's code-review and maintenance agents in some form (`/rig:pr` reviewers; a nightly Maintain workflow, `templates/rig-maintain.yml`, which is OFF until a repo variable is set). It has no alert-triage, self-healing CI or observe stage. The e2e `alert.mjs` is a journey-run notifier, not an on-call agent [tests/e2e/journey/alert.mjs:1].

Gaps:
- Uber's stage list is not in the summary, so I cannot say whether its "deployment" or "observation" agents are gate-driven.

### Axis 2. Agents and model routing
**Status: PRESENT as static pins. ABSENT as dynamic routing.**

Takeaway: each agent and skill pins a model in its frontmatter, and the launch record captures the model used. Nothing routes a call to a model by cost or task at run time.

Cited findings:
- Model pins: `agents/architect.md:5` (sonnet), `agents/evaluator.md:5` (opus, effort high at line 6), `skills/learn/SKILL.md:4` (sonnet), `skills/init/SKILL.md:5`, `skills/upgrade/SKILL.md:5` (sonnet).
- The role table is in CLAUDE.md, which pins Haiku for reads, Sonnet for writes and Opus for review. The table is a document for the coordinator; I found no code that enforces it. [CLAUDE.md "Models, pinned by role"]
- Per-launch model recording: `scripts/agents.ts:8` (AgentRow has `model`), `scripts/modelstate.ts:12` (a launched agent's role and its model).
- Cadence by model family: `scripts/registry.ts:39` (`DEFAULT_POLICY` sets haiku, sonnet, opus to continuous), DESIGN.md §2 principle 7.
- Eval-driven choice of the rig-on model: Sonnet was chosen after a Haiku rig-on run accepted 1 of 3 on `hard` [docs/proposals/2026-11-14-implementation-order.md, "Results"; CHANGELOG.md "0.11.0"].
- Uber: "the subagent model default is described as the most impactful lever", the primary model decomposes and evaluates, subagents get a cheaper model; "dynamic model routing" is in "What's next" [Uber, "Model Selection and Evals", "What's Next"].

Inferences:
- rig matches Uber's subagent-cheaper-model pattern by convention. It does not measure cost per model across a fleet, and it has no dynamic routing. Uber's "Pareto-optimal model per agent" is close to rig's eval arms (`eval/arms.mjs`), but rig runs the arms by hand or nightly on a small task set.

Gaps:
- No measurement of which model the Opus review actually catches defects on, beyond the review eval (`eval/results/2026-10-29-review.md`, not read in full).

### Axis 3. Cost and token budgets, and telemetry
**Status: PARTIAL. Count-based launch budget and live dollar display exist. Spend tiers and cost-per-merge are absent.**

Takeaway: rig caps the number of agent launches per change and shows live dollars in the status band. It reports tokens, not dollars, in its merge report, and it has explicitly declined spend ledgers and tiers.

Cited findings:
- Launch budget: `scripts/agents.ts:7` `LAUNCH_BUDGET = 5`; `scripts/agents.ts:49-51` refuses the next launch and tells the agent to open a draft PR. Mandatory passes (security review, confirm) are recorded but not counted, `scripts/agents.ts:27`. The file header says the hook refuses the sixth launch [scripts/agents.ts:2].
- Live spend: `hooks/dashboard.tsx:8` (atom with `usd`, `contextTokens`, `contextWindow`), `:73`, `:81` (status line shows session dollars), `:150` (per-turn delta). Updated every 2 s, no process call [hooks/dashboard.tsx:68].
- Merge report: `scripts/report.ts:165` prints "agent cost: N launches, N tokens, N min over N changes". There is no dollar figure. [scripts/report.ts:165]
- Per-agent record: `scripts/agents.ts:8` (tokens, toolUses, ms per agent; null when absent).
- Context reading: `scripts/modelstate.ts:81-84` sums input, cache-read and cache-creation tokens from the last assistant message.
- Explicit decline: "Not adopted: spend ledgers/tiers/budgets" [docs/HISTORY.md:355].
- Per-run dollar caps in CI and dream are absent: the review calls use `--max-turns 25` [templates/rig-check.yml:70,83] and dream uses `--max-turns 15` [scripts/dream.ts:54]. I grepped for `--max-budget` across scripts, skills, agents, templates and hooks and found none. The one dollar cap is `sdlc pr --wiki-usd` (default $1) [CHANGELOG.md "Unreleased"/0.11.x, wiki sync].
- Eval dollar caps: `.github/workflows/eval.yml` runs with `--cap-run 4 --cap-total 15`, and `eval/baseline.json` gates `maxUsdPerAccepted` (0.1 for haiku-bare, 1.5 for haiku-rig).
- Uber: cost per session, cost per 1,000 requests, tokens per request, prompt-cache hit rate, model economics, driver decomposition, live status-line counter, spend tiers with 50/80/100% nudges, and a session analysis dashboard with 16 anti-patterns [Uber, "How Uber Measures", "Visibility, Spend Controls, and Feedback"].
- The reported Uber outcome: cost per 1,000 requests down about 34% from peak and cost per session down 52% from June peak, with the model held constant [Uber, "Reported Outcomes"].

Inferences:
- The closest rig equivalents are: the launch budget (a count, not a spend ceiling); the live USD counter (matches Uber's status line); and the eval `$ per accepted task` (matches Uber's "cost per unit of value", but only for the eval). rig has no cost-per-merged-PR metric and no cache-hit-rate metric.
- The "no spend tiers" decision (HISTORY.md:355) conflicts with the `--max-budget-usd` recommendation in the scaling report [reports/Scaling an agentic software factory.md, paragraph on the platform tier]. rig has not adopted the second.

Gaps:
- The archived cost proposal says the cost issue came from the harness's neighbours, not rig's own hooks [git: 98c05e2^:docs/proposals/2026-10-08-why-slow-and-the-fix.md §1, §2.6]. So a cost counter alone would not have caught the largest cost source the proposal measured.

### Axis 4. Context management and caching
**Status: PARTIAL. Bounded briefs and per-agent limits exist. There is no cache-TTL policy and the compaction window is 200k, against Uber's 400k.**

Cited findings:
- Bounded context is called "the biggest lever" [DESIGN.md §1, closing sentence]; briefs at most 60 lines [CLAUDE.md "Briefs, not transcripts"].
- Guides injected on first touch of a matching path [DESIGN.md §3 "guides/"].
- Compaction window: `templates/settings.json:7` `"autoCompactWindow": 200000`.
- Reasoning effort: set in agent and skill frontmatter (`agents/evaluator.md:6` high; `agents/architect.md:6` medium; `skills/learn/SKILL.md:5` and others medium). No session-level effort default was found in `templates/settings.json`.
- Turn caps: `agents/evaluator.md:7` `maxTurns: 30`; `agents/architect.md:7` `maxTurns: 25`.
- Prompt cache TTL: no setting or code for cache TTL found (grep for `ttl`, `1h` and `cache` over scripts, templates and hooks).
- Measured cost of context: DESIGN.md §1 table: 57% of spend was cache reads of long contexts; 50% of spend was on turns above 150k context; cache rebuilds after idle $49. [DESIGN.md §1]
- Archived proposal: the system prompt was 56.7k tokens before any work, from skill listing (36 KB), deferred tool listing (36 KB), agent listing (17 KB) [git: 98c05e2^:docs/proposals/2026-10-08-why-slow-and-the-fix.md §2.3]. This is a user-scope plugin issue, outside rig's files.
- Context graph analogue: the cited, hash-checked code wiki `.rig/wiki/` (README, "ALONGSIDE"); a 2-hop import graph in `scripts/dependents.ts` (planned-and-built, per the 2026-11-19 plan [docs/superpowers/plans/2026-11-19-two-gate-consumer-pilot.md:49]); `sdlc map` is planned as W6 and deferred [docs/proposals/2026-11-14-implementation-order.md, "Waves from here"].
- Uber: compaction at 400K tokens; reasoning effort default Medium; prompt cache 1-hour TTL for interactive sessions (5-minute for subagents); "AI Context Graph" of 24M nodes and 80M edges; graph-grounded query 38 s and correct vs 20 min 9 s and wrong [Uber, "Context and Token Management", "Requests per Turn and Context Engineering"].

Inferences:
- rig's own evidence (DESIGN §1) says cache reads dominate cost, which is the same finding Uber reports. rig has no lever for it beyond bounding the context. The 200k compaction window is half Uber's 400k, so the two are not directly comparable: rig's choice is smaller contexts and more launches, Uber's is larger contexts with a cap.

Gaps:
- No measurement in this repo of cache-hit rate per run; the only cache numbers are the Prism build (DESIGN §1), a different project.

### Axis 5. Tool and MCP handling
**Status: ABSENT as a rig feature. PARTIAL as tool scoping and managed MCP allowlisting.**

Cited findings:
- Tool scoping by frontmatter and allowed-tools: `agents/architect.md:4` `tools: Read, Grep, Glob, LSP, Write, Edit`; skills set `allowed-tools` (e.g. `skills/learn/SKILL.md:6`, `skills/start/SKILL.md:5`). DESIGN.md §3: "plugin agents ignore hooks, mcpServers and permissionMode, so an agent's limits are its tools: list".
- MCP allowlist: `templates/managed-settings.json:50` `"allowManagedMcpServersOnly": true`; `scripts/managed.spec.ts:58` asserts it.
- Hook on tool use: `hooks/hooks.json` PreToolUse matcher `Read|Grep|Glob|Edit|Write|MultiEdit` runs `holdout-guard`, which hides hidden acceptance tests from the builder.
- No MCP servers are shipped (grep for `mcp__` and `mcpServers` finds only mentions in docs and reports).
- Uber: all MCP traffic through one gateway for more than 1,000 servers; a CLI projection of tools to keep schemas out of context; tool search; code-mode batching; loading all tool schemas cost about 50k to 70k tokens per session [Uber, "Tool and MCP Handling"].
- Archived proposal: the deferred tool listing alone was about 36 KB, and an MCP server's instructions another 6.6 KB, on every call [git: 98c05e2^:docs/proposals/2026-10-08-why-slow-and-the-fix.md §2.3]. This is the same problem Uber describes, and the cause sits in the user's plugins, not in rig.

Inferences:
- rig does not own the MCP problem. Its only lever is the managed allowlist and per-skill tool lists. The Uber patterns (CLI projection, code-mode batching) have no counterpart in the tree.

Gaps:
- No measurement of token cost per MCP tool in any rig eval.

### Axis 6. Verification (tests, sensors, hooks, evaluator, formal)
**Status: PRESENT. This is rig's strongest axis.**

Cited findings:
- Built-in sensors with cadence and blocking flags: `scripts/registry.ts:27-36` (secrets, test-tamper, suppression, harness-tamper, size, layering, rules, red-proof, traceability, model-role).
- Cadence by model grade: DESIGN.md §2 principle 7; `scripts/registry.ts:256-266` (cadence and "final" mode).
- Mutation on changed lines, all eight stacks, blocking: CHANGELOG.md "0.11.0" (`sdlc mutscore`, `mutation.minScore` default 0.8).
- Hidden acceptance tests: CHANGELOG.md "0.11.0" (holdout, `holdout-guard` denies Read/Grep/Glob/Edit/Write/Bash on holdout paths while a change is at build).
- Frozen tests and test-tamper: CHANGELOG.md "0.11.0" (`tests-freeze`, `tests.freeze.jsonl`).
- CI re-judges a PR with the base branch's checker: DESIGN.md §2 principle 5.
- Evaluator and reviewers: `agents/evaluator.md` (Opus, reviews charts); `/rig:pr` runs a clean-context Opus reviewer and an Opus security agent (GOAL.md "Native first" table; `skills/pr/SKILL.md` tools include Agent).
- Plan check: CHANGELOG.md "0.11.0" (`sdlc plan-check` replaces the per-change approval when `gates.plan` is false).
- Formal tier: an intent map with `## Formal command` and `## Property command` slots (scripts/testfreeze.ts:33; `scripts/intentmap.ts`; `scripts/proof.ts`). The report says this tier "trusts whatever verdict the checker prints", the clauses and command are not locked under default settings, and a Python mutation sensor "appears to ship switched off" [reports/Formal verification for rig.md, section "Rig already has the slot, but the slot trusts the checker"]. The same report recommends not adding a proof gate.
- Eval of the review step itself: `eval/review.mjs`; the commit "eval(review): ... five of six seeded bugs caught in every run by both models" [git log].

Inferences:
- Uber's post gives almost no verification detail (the summary says so). rig's verification is therefore far more detailed than what Uber discloses. That is a statement about disclosure, not about Uber's practice.

Gaps:
- The formal report's claim about the Python mutation sensor is a reading of source at commit ced19ce, and it was not run [reports/Formal verification for rig.md, preamble]. Treat it as unverified.

### Axis 7. Evals
**Status: PRESENT, with a small task set and gated costs.**

Cited findings:
- Eval runner and variants: `eval/run.mjs`, `eval/variants/` (hard, brownfield, knex, contract, traps, review, journey, intent-map, learn). 35 result files in `eval/results/` (from `ls`).
- Nightly paired eval with a regression gate: `.github/workflows/eval.yml` (cron 05:17 UTC; live job runs only on main; capped at $15).
- Baseline gate: `eval/baseline.json` (links arm: minAcceptedRate 0.67, maxUsdPerAccepted 0.1 / 1.5). `eval/journey-baseline.json` is `{}`.
- Measured outcomes: rig-on vs rig-start, Sonnet, 3 runs each: rig-on $0.73 and 3.7 min per run on `hard` with 0 of 15 traps escaped; rig-start $4.89 and 26.9 min with 2 of 10 escaped [docs/proposals/2026-11-14-implementation-order.md, "Results"].
- Early rig-vs-plain study: rig + Haiku $0.087 and 8.2 min per task vs plain Haiku $0.032 and 2.4 min, all passing hidden acceptance [README.md "Is it worth using?"; citing eval/results/2026-10-31-*.jsonl].
- Uber: uReview benchmark on real PRs with known bugs, graded easy/medium/hard, scoring precision, recall, F1 and cost per review; and an SWE benchmark from thousands of real PRs across large monorepos [Uber, "Model Selection and Evals"].

Inferences:
- rig's eval is the closest analogue to Uber's uReview, but at a much smaller scale (a few seeded tasks and bugs versus thousands of real PRs). The README itself says the lift on a model that fails bare is "not yet shown".

Gaps:
- No cost-per-merged-PR or F1 over real PR history in rig.

### Axis 8. Learning and feedback loops
**Status: PARTIAL. Human-approved lesson mining and a daily dream PR exist. Neither reads session traces or costs.**

Cited findings:
- `/rig:learn`: mines recurring findings in 2+ changes, waivers and the person's repeated corrections; proposes edits to `.rig/lessons.md` for a person to apply; never edits lessons or rules itself [skills/learn/SKILL.md:3, step 1]. `learn mine --transcripts` reads the person's typed turns into a local, uncommitted `.rig/learn/corrections.json` [skills/learn/SKILL.md step 1].
- Daily dream: `scripts/dream.ts:1-2` (async dreaming: mines review findings and unresolved blocks; proposes edits to `.rig/guides/`, `.rig/rules.json` or CLAUDE.md; opens a PR). Signal sources are `review.md` files and `unresolved.json` only (`scripts/dream.ts:9-27`). The scheduled workflow is `templates/rig-dream.yml` (cron 02:00 UTC).
- Rule promotion is human-only: `/rig:rule` (`skills/rule/SKILL.md`).
- Open design question: "Should learn also tune sensors.json thresholds, or stay advisory?" [ROADMAP.md, first bullet].
- Uber: session analytics moving from batch to continuous trace monitoring; work on "automatically recording friction points from skill executions and generating skill updates from traces" [Uber, "Learning and Feedback Loops"].

Inferences:
- rig's dream pass is comparable to Uber's planned "generate skill updates from traces", but rig's input is review text and unresolved blocks, not session traces or per-session cost. A cost-aware dream would need the `evidence/agents.jsonl` records, which exist (Axis 3) but are not read by dream.
- `scripts/actrace.ts` is an AC-to-test link check, not a trace analyser. It should not be read as a session analytics feature.

Gaps:
- No evidence in the repo of anti-pattern detection over sessions (Uber's 16 anti-patterns).

### Axis 9. Autonomy and loops (goals)
**Status: PARTIAL. Graded autonomy rungs and a queue exist. Full autonomous runs are gated.**

Cited findings:
- Rungs 0 to 3: `scripts/autonomy.ts:1-2` (rung 1 stops at approve; rung 2 also opens PRs; rung 3 lets a tier-0 PR by a trusted author merge with no person, and "is never proposed"). Rung 3 is refused while `humanApproval.everyTier` is on (`scripts/autonomy.ts:97`).
- Setting a rung is human-only: `scripts/autonomy.ts:90` requires `SDLC_HUMAN=1`; `skills/autonomy/SKILL.md:6` restricts the tool to that command.
- Queue of the one intent the model may start next: `scripts/queue.ts:87` (comment), `scripts/queue.ts:1` (`sdlc queue`, one view across git worktrees for many instances).
- Stop-hook loop cap: DESIGN.md §2 principle 6 ("Stop blocks are capped; past a cap the finding goes to unresolved.json"); hooks.json Stop timeout 90 s.
- Nightly maintain (OFF by default) and nightly dream: `templates/rig-maintain.yml` header; `templates/rig-dream.yml`.
- /goal is named as native and not rebuilt [docs/GOAL.md, "Native first"]. `scripts/autoloop.spec.ts` tests the inner loop's skill chain; I found no `autoloop.ts` in scripts/.
- Uber: a growing share of sessions are started by managed agents (not humans), with human review or escalation [Uber, "Introduction and Headline Numbers"].

Inferences:
- rig's autonomy is designed to stop at the PR. Uber's managed agents start from alerts, CI failures and bugs, which rig has no trigger for (see Axis 1). The rung model is a plausible starting point for Uber-style triggers, but rig has no trigger side.

Gaps:
- No measurement in the repo of how many changes ran at rung 2 or 3.

### Axis 10. Human gates
**Status: PRESENT, deliberately strong.**

Cited findings:
- Person-only approvals and waivers: DESIGN.md §2 principle 3; `skills/approve`, `skills/waive` are `disable-model-invocation` with `SDLC_HUMAN=1`; `approval.json` is hashed and goes stale on spec or plan change [DESIGN.md §4].
- One chart approval with a generated page: README "The big picture" (`chart summary`, `approve chart-N`).
- Comprehension check Q1 to Q3 on the PR body and seeded-defect audits: CHANGELOG.md "0.11.0".
- Hard final gate: `humanApproval.everyTier`, `risk.hardCap`, branch protection template (CHANGELOG.md "0.11.0", "Hard final gate").
- Two-gate proposals, deferred: G2 (chart as a PR), G3 (plan review veto), G4 [docs/proposals/2026-11-14-implementation-order.md, "Deferred"].

Inferences:
- The gate set is more formal than Uber's disclosed model (Uber says reviews and escalations, the summary gives no mechanism). rig's cost is the human attention it asks for; its own human-load instrumentation (`scripts/humanload.ts`, `sdlc report`) measures it.

### Axis 11. Metrics reported
**Status: PARTIAL. Governance metrics are present. Cost and model-economics metrics are not.**

Cited findings:
- `sdlc report` (`scripts/report.ts:154-169`): merged changes, lines per merge, first-pass runs, reverted of merged, by tier, hours to approval, waivers per change, repeat mistakes, agent launches, tokens and minutes, review health per approver, human time from GitHub, human load (person turns, questions, approvals, attention minutes).
- Not reported: dollars, cost per merged change, cost per user, cache-hit rate, model cost share. The Uber metric set is in "How Uber Measures".

Inferences:
- Adding dollars to `report.ts:165` would need the cost per launch, which `agents.ts` does not record (it records tokens, not cost). A cost-per-merge metric needs a per-call price table or the harness's own cost field (the dashboard reads `$.session.usage()`, `hooks/dashboard.tsx:81`).

### Axis 12. Multi-repo or fleet scale
**Status: PARTIAL within one repo (monorepo scopes, multi-worktree queue). ABSENT across repos.**

Cited findings:
- Monorepo scopes: CHANGELOG.md "0.6.0" ("Scale: monorepos, large repos"): `sensors.json` `scopes`, `scopeLimit`, `ci.scope`, dependents by declared `deps` edges only (no import parsing).
- Multi-worktree queue: `scripts/queue.ts:1-2`.
- Readiness for a client rollout: `scripts/readyclient.ts:1` (platform controls that make the gates binding).
- Fleet and MDM rollout, OTel dashboards and org-platform items are declared outside rig's scope [docs/HISTORY.md:355].
- The scaling report recommends a platform team, a marketplace pinned by commit SHA, and OTel telemetry with per-skill attribution, and it says none is built [reports/Scaling an agentic software factory.md, paragraphs 36-42].
- Uber: "hundreds of millions of code lines and thousands of tables" and a 24M-node context graph across 30+ internal systems [Uber, "Scale Across Repos"; "Requests per Turn"].

Inferences:
- rig's scale story is monorepo-within-one-repo. Uber's is an organisation-wide graph across systems; rig has nothing comparable.

### Axis 13. Planned but not built
**Status: PLANNED, with a list.**

Cited findings:
- Implementation order, deferred by design: G2, G3, G4; N2, N4, R1, R2; U1 to U3; prod Phase 4 (parallel intents, HTML gate pages, verifier pass, breaker on every tier); W6 `sdlc map` (graph, impact sensor) gated on W5 escapes; W7 sensors `complexity`, `dead-code`, `api-diff`, `adr-conformance`; W8 adoption (quickstart, marketplace submission) [docs/proposals/2026-11-14-implementation-order.md, "Deferred" and "Waves from here"].
- Open items: "Should learn also tune sensors.json thresholds" and "Is the wiki one artifact for humans and agents" [ROADMAP.md].
- Archived proposals (in git history; removed from the tree at 98c05e2, 8b74aea and f806bc8, originals at 81aa700 per 98c05e2's message): 2026-10-06 efficiency and scale, 2026-10-08 why slow and the fix, 2026-10-21 harness readiness, 2026-10-26 rig upgrade, 2026-10-27 one door right sized and risk-tiered review, 2026-10-29 verification evidence, 2026-10-30 pstack and hillclimb, 2026-11-14 path to production, two human gates, inner loop from poteto mode, frontend design [git: 98c05e2^ ls-tree of docs/proposals/].
- The 2026-11-14 path-to-production doc is referenced by the order doc. It was added in 9f3db5c and removed in f806bc8 ("archive 37 completed plans/specs"). Readable with `git show 9f3db5c:docs/proposals/2026-11-14-path-to-production-and-adoption.md`. I did not read it in this pass.
- Uber's "what's next" items (dynamic model routing, Pareto model per agent, extending context graph to autonomous agents, real-time session guidance, automated skill improvement) map to rig items above. [Uber, "What's Next"]

## Key Question 2: What known problems do docs/proposals record (cost, time)?

### Takeaway
The problems are recorded in three places: the archived 2026-10-08 cost audit (the largest numbers), the archived 2026-10-06 efficiency study (duplicate runs), and the 2026-11-14 eval results (per-run cost and time). The newest measurements show rig-on costs far less than rig-start, but still about 3x plain Haiku on small tasks.

### Cited Findings

Cost, from the archived 2026-10-08 cost audit [git: 98c05e2^:docs/proposals/2026-10-08-why-slow-and-the-fix.md]:
- Recorded spend $878 over 7 days in 31 main sessions, plus $119 in 688 background security-review sessions; 68% ($679 of $997) on Opus [§1].
- One build session: $30.75 over 2h51m, 304 main-thread calls, mean 249k context per call, 75M cache-read tokens [§1].
- The security-guidance plugin's Opus review ran on every Stop and SubagentStop, with a second Opus "refute" pass [§2.1]. This is outside rig's files, and rig's own hooks were found not to be the cause [§1, §2.6].
- A 57k token system prompt before any work [§2.3].

Cost, from the archived prior audit of the Prism build, quoted in DESIGN.md §1 [DESIGN.md §1 table]:
- $525 to $554 for 785M tokens; 57% of spend was cache reads of long contexts; 50% on turns above 150k context; Opus subagent $2.83 vs Sonnet subagent $0.36 per run; security-guidance $79 (14%); cache rebuilds after idle $49; 42 of 117 human prompts were "continue / yes"; wall time 23.7 h active of 79.5 h span.

Duplicated work, from the archived 2026-10-06 efficiency study [git: 8b74aeab^:docs/proposals/2026-10-06-efficiency-and-scale.md §3]:
- The declared test command ran 6 to 8 times per change on near-identical trees; the quality counts ran 3 times; two full worktrees of the same base SHA; model review 2 to 4 times per L-size change, against DESIGN's "one inferential review per change".
- The same study measured time: 33 runs, 166 h, 42% productive, 13% avoidable rework, 44% "open but not measured" [§2].
- The study says it is superseded by a "do it once" design (draft 2, `docs/superpowers/specs/2026-10-06-do-it-once-and-scale-design.md`), which is not in the tree (removed in 8b74aea).

Cost and time, from the 2026-11-14 eval results [docs/proposals/2026-11-14-implementation-order.md, "Results"]:
- rig-on vs rig-start, Sonnet, 3 runs each: `hard` rig-on $0.73, 3.7 min per run; rig-start $4.89, 26.9 min. `brownfield` rig-on $0.30, 2.1 min; rig-start $2.87, 24.4 min.
- W0 (bare) exit gate failed: bare caught all five traps; the plan therefore moved to rig-on.

Cost vs plain Claude, from README "Is it worth using?" (2026-10-31):
- rig + Haiku $0.087 and 8.2 min per task vs plain Haiku $0.032 and 2.4 min, all passing hidden acceptance; rig + Haiku about 3x the cost and about 3x the time of plain Haiku. Plain Sonnet $0.212 and 0.9 min.

Formal tier and review, from reports/Formal verification for rig.md:
- The formal tier trusts the checker's printed verdict; under default settings, the formal clauses and command are not locked against the implementing agent [§"Rig already has the slot, but the slot trusts the checker"].

Current known problems still listed as rules:
- CLAUDE.md keeps the coordinator under 100k context and asks for `/compact` before it passes that. [CLAUDE.md "Models, pinned by role"]. The problem the archived audit measured (250k average) is the reason for the rule.

### Inferences
- The cost problem rig most often records is the coordinator's context size and the number of reviewers per change, not a missing dollar counter. The fix list in the archived proposals is mostly settings and dedup, which rig does not enforce in code.
- The rig-on result shows the workflow cost, not the bare cost, is the problem rig has measured most: rig-start is about 7x to 10x the cost of rig-on in the 2026-11-14 results (\$4.89 / \$0.73 on hard; \$2.87 / \$0.30 on brownfield).

### Gaps
- The archived 2026-10-08 and 2026-10-06 proposals are in git history only. I read them with `git show`. Their numbers come from the Prism build and from the user's machine, not from a rig eval.
- The "do it once" draft 2 spec and the 2026-11-14 path-to-production doc are not in the tree; I could not verify their status.

## Candidate gaps against Uber (for the report writer)

These are inferences from Axes 1 to 12. Each is a place where Uber reports a practice and rig has no matching code.
1. Cost per merged PR and cost per session as first-class report fields (rig: tokens only, `scripts/report.ts:165`).
2. Prompt-cache TTL and hit rate (rig: none, Axis 4).
3. Reasoning-effort default for sessions (rig: frontmatter only, Axis 4).
4. Compaction cap: rig 200k vs Uber 400k (Axis 4). A measured comparison on rig's eval set would be needed to choose.
5. Tool projection (CLI or code-mode) for MCP; rig ships no MCP and has only an allowlist (Axis 5).
6. Trigger side for managed agents: alerts, failed CI, bug reports. rig's rungs and dream/maintain start from repo files only (Axis 9).
7. Session trace analytics with named anti-patterns and financial impact. rig's dream reads review text, not traces (Axis 8).
8. Dynamic model routing or per-agent Pareto model selection. rig pins models in frontmatter and runs arms by hand (Axis 2).
9. Spend tiers with notification thresholds. Explicitly declined in HISTORY.md:355; the scaling report recommends `--max-budget-usd` on every run, which rig does not do.
10. An organisation-wide context graph. rig's wiki is per-repo and its map is deferred (W6).

Where rig is ahead of what Uber discloses: sensors with cadence per model grade, frozen tests, holdout hidden tests, mutation on changed lines, person-only approvals and an eval that prices each accepted task. Uber's summary does not describe any of these; this is a statement about disclosure, not evidence Uber lacks them.

## Gaps in this research
- The Uber source is one fetch, summarised by a model. I did not verify its numbers against the page text. A second read of the page would be needed before quoting any figure in a report.
- I did not run any eval, e2e or test (per CLAUDE.md, a person runs them). All rig numbers are from the repo's own result files or documents.
- I did not read every eval result file, every skill, or every script. Axis claims rest on the grep and read passes listed above.
- The formal-verification report's findings about the Python mutation sensor and the checker trust were not reproduced.
- No web search was done beyond the Uber fetch. The task brief said no web was needed.
