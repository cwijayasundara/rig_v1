# Uber's "efficient software factory": architecture, evidence, and gaps

Research date: 2026-11-29. Primary source: "Running a Software Factory Efficiently at Uber Scale", Uday Kiran Medisetty, dated August 27, 2026 ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)). "Source claim" below means Uber says so; none of it is independently audited. Figures in the post were read directly from its images. The talk pages on ai.engineer are third-party-hosted write-ups of the talks, not Uber text. Port's page and search-only items are secondary.

## What exactly is built and how do the pieces connect?

### Takeaway
The headline post is mainly a cost-optimization post, not a pipeline design: a four-layer usage model, a six-term cost equation, per-term levers and spend visibility, on top of platform pieces (model gateway, MCP gateway, cloud devpods, skills marketplace, context graph, specialized agents) described in other posts and talks.

### Cited Findings

**Four layers (Figure 3).** The higher the layer, the more control over cost, quality and model choice ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- Specialized agents ("agent-driven + HITL", Uber cloud): Minion (intent to PR, cost/merged PR), uReview (PR to review, cost/review), Agentic XP (experiment to readout), Conan AI (alert to AI root-cause analysis, cost/alert), Fawkes (cron to maintenance, cost/cleanup). Stage columns: Code Gen, Validate, Deploy, Observe, Maintain ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/), Figure 3).
- General agent: Cortana, hosted, runs any skill (cost/query). Sessions with skills: local, "more than 3,600 golden skills" (cost/session). Raw sessions: Claude Code, Codex, OpenCode, user supplies context; "no task boundary" ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/), Figure 3).
- Managed agents handle code review, self-healing CI, end-to-end PRs with visual validation, on-call triage, bug debugging and maintenance "with human reviews/escalations" ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).

**Cost equation.** Spend = users x sessions/user x turns/session x requests/turn x tokens/request x price/token. First two terms are adoption (wanted); the middle three get most optimization effort ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).

**Platform components**
- Model Gateway: one OpenAI/Anthropic-compatible endpoint; SPIRE identity, anonymizer (20+ PII types), AI guard with 5 safety/policy models, middleware under 100 ms (percentile unstated), per-request attribution to project/user/team, caching, audit logs and traces reused for benchmarking; 800+ internal projects, 100M+ model requests/day; routes to frontier and open-source models ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).
- MCP Gateway: registry (control plane) plus proxy (data plane); AutoCrawler turns IDL-defined APIs into tools, registered disabled until the owning team enables them; description changes need owner approval and can be rolled back; tool-level authorization and PII redaction; 800+ servers, 5,000+ tools ([MCP Gateway post](https://www.uber.com/us/en/blog/designing-mcp-gateway/)). The efficiency post says "more than 1,000 MCP servers" ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)) and the talk "more than 1,000 MCP tools" ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)); the counts disagree.
- Tool access patterns: OmniMCP (discover_server, discover_tools, get_tool_schema, invoke_tool), Response Projection (model names the fields to keep, gateway trims), Code Mode through the `aifx` CLI (`mcp list|search|call`, output to files); Code Mode is the default for coding agents ([MCP Gateway post](https://www.uber.com/us/en/blog/designing-mcp-gateway/)).
- `aifx`: wrapper for all agent harnesses (install, auth, config, skills, MCP, cost visibility); six config layers from company defaults to local override ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/); [Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- DevPods: pre-provisioned Kubernetes "balloon" pods with repo snapshots and search indexes; "mega DevPod" holds all repositories ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).
- Skills marketplace: git repository, three tiers (Domain: one peer approval plus CI; Core: team-maintained, platform reviews every change; Always-on: about 100); three-stage loading (about 100 tokens of name/description always, body under 500 lines on use, scripts on demand) ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- AI Context Graph: 24M nodes, 80M edges, 86 node and 117 edge types, 30+ source systems (services, teams, incidents, PRs, design docs, deployments, datasets, query history), natural-language queries ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)). The talk says 150 node/edge types and 40M entries ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).
- Minion: cloud background agent, interactive or autonomous, takes a design from Cortana, works in a DevPod, stops at a draft PR before CI ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).

**End-to-end flow (talk demo, a proposal and not a completed rollout).** Idea in Slack, Cortana researches with the context graph, requirements/design/mockups/A-B plan, hand-off to Minion, inner-loop validation (static analysis fix, simulator screenshot compared with Figma, backend in staging), draft PR, CI with self-healing, outer review, then scheduled maintenance such as feature-flag cleanup ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)). The talk says components are at different maturity levels (as summarised on the same page).

**Model choice and routing**
- Four-step selection per managed agent (post says four, lists three): benchmark from the agent's real work; harness that serves any model; move to the Pareto optimum and keep moving. Pareto = cost per completed task, output quality, model reliability ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- An internal "Uber SWE Benchmark" over thousands of real PRs runs frontier and open-weight models by task type ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- Interactive: two levers, initial session model and subagent model. Subagents default to a weaker, cheaper model with manual override; primary model decomposes and evaluates. Called the most impactful setting ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- Dynamic model routing is listed as future work ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)). uReview already routes deterministically by team ownership to review type, model and generator, and varies effort by risk and complexity ([uReview talk](https://ai.engineer/talks/EL123UNokkI-building-ureview-ubers-multi-agent-code-review)).
- Skills may dispatch a worker subagent whose model the caller picks (small for lookups, strongest for correlation) ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- AutoCover biases model choice by task criticality and has multi-level fallbacks, quotas, and priority for interactive sessions ([AutoCover paper](https://homes.cs.washington.edu/~rjust/publ/auto_cover_icse_2026.pdf)).

**Context management and cost controls**
- Auto-compaction at 400K tokens even on 1M-window models; reasoning effort defaults to Medium ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- Cache TTL: 1 hour for interactive main threads, 5 minutes for subagents. Illustrative arithmetic: read 0.1x, writes 1.25x/2x; main-thread example 3.95x vs 2.40x (39% cheaper with 1h); 90-second subagent 1.65x vs 2.40x ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/), Figure 6).
- Tool schemas: 100+ installed tools added about 50K-70K tokens to every turn; removed by CLI projection and tool search ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- 25+ pre-built code-mode skills ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)). `.mcp.json` files are blocked in skills and plugins ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- Skill cost levers: code instead of LLM, cheaper-model worker with bounded summary, run a script at skill load, move polling out of the main session (notification turns were about a third of spend in the 20 highest-spend sessions) ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- Per-skill cost per invocation = difference between session-cost snapshots before and after the call ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- Status-line live cost (session, per harness, pooled budget, effort, context fill against 400k); one shared spend tier across interactive harnesses, separate tiers for managed agents; Slack alerts at 50/80/100% of expected spend; manager sign-off to raise a tier; cost-check skill; session dashboard flagging 16 anti-patterns (e.g. Opus where Sonnet would do, 40KB tool payloads persisting, cache expiry on resume, 100k-token startup prompts) ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/), Figures 11-12).
- Externally reported: a $1,500 per employee per month cap per agentic coding tool from June 2026, exceedable with permission ([Bloomberg](https://www.bloomberg.com/news/articles/2026-06-02/uber-caps-usage-of-ai-tools-like-claude-code-to-cut-costs); [TechCrunch](https://techcrunch.com/2026/06/02/uber-caps-employee-ai-spending-after-blowing-through-budget-in-four-months/); seen through search summaries only, not fetched). The August post instead says it uses nudges "to avoid imposing strict caps" ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).

**Verification**
- uReview (2025 design): filter eligible files; three assistants (Standard, Best Practices, AppSec); second-model confidence grading with per-assistant/language/category thresholds; semantic dedup; suppression of low-value categories; median 4 minutes in CI ([uReview post](https://www.uber.com/us/en/blog/ureview/)). Best 2025 pairing: Claude 4 Sonnet generator, o4-mini-high grader ([uReview post](https://www.uber.com/us/en/blog/ureview/)).
- uReview (2026): serves GitHub, Phabricator and the agent loop; multiple generators including third-party ones; single-file and multi-file reviewers, AI linters, team-owned custom agents; mandatory security/compliance checks run centrally ([uReview talk](https://ai.engineer/talks/EL123UNokkI-building-ureview-ubers-multi-agent-code-review)).
- Review is split: small fast model in the inner loop, stronger model plus review skill in the outer loop; the Minion PR carries a table of checks performed, with screenshots ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).
- AutoCover: LangGraph sub-graphs for preparation, generation, execution, validation/repair; CLI, headless and IDE modes; quality gates, flakiness defenses, coverage and mutation checks ([AutoCover paper](https://homes.cs.washington.edu/~rjust/publ/auto_cover_icse_2026.pdf)).

**Evals and learning loops**
- uReview: automatic "addressed" check by re-running the reviewer 5 times on the final commit; a human-labelled benchmark for precision/recall/F1; negative-feedback files become benchmark cases ([uReview post](https://www.uber.com/us/en/blog/ureview/)). Later adds reply sentiment and agent trajectories ([uReview talk](https://ai.engineer/talks/EL123UNokkI-building-ureview-ubers-multi-agent-code-review)).
- Skills: linter; spec-first authoring compiled to SKILL.md and test prompts; eval suite guidance 5% golden with tool mocks, 80% real prompts graded on trajectory, 15% author-judged; run in Minion, AES sandbox and devpods; blind-judge with/without ablation; usage telemetry via OpenTelemetry hooks with no prompt text or file contents; 12 measures per skill ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- "Papercut" loop: agents file structured friction reports; grouped, triaged, root-caused, fixed, evaluated, approved, measured for regression; a person acts at two steps; thousands filed in three months, hundreds fixed ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)). The August post listed this as future work ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)); the November post reports it running.
- Fawkes: rejected or heavily commented PRs improve the skill and join the eval set ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)). Roughly monthly, incident reviews are mined for new maintenance skills ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).

**Security (separate post, Nov 6 2026)**
- Registry with identity, owner, persona, permitted intents, constraints, risk tier; Argus static analysis; MCP/tool supply-chain checks; runtime policy decision by small local models (AI Guard) enforced by hooks; prompt provenance and evidence chaining; shadow mode, replay, red teaming ([Security post](https://www.uber.com/us/en/blog/securing-ai-agents/)).
- Uber states these controls "reduced risk and raised the cost of exploitation, but did not eliminate it"; effectiveness against new prompt injection was less predictable; the most effective mitigation was restricting agents to explicit intents and constraints ([Security post](https://www.uber.com/us/en/blog/securing-ai-agents/)).

**Human gates**
- Humans still approved code at the time of the uReview talk; auto-approve/land for some share of changes was presented as near-future direction ([uReview talk](https://ai.engineer/talks/EL123UNokkI-building-ureview-ubers-multi-agent-code-review)).
- Managed agents run "with human reviews/escalations" ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)); owners must enable MCP tools ([MCP Gateway post](https://www.uber.com/us/en/blog/designing-mcp-gateway/)); manager sign-off for spend tiers ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)); peer or platform review for skills ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- Maintenance runs are scheduled through a managed loop that also limits how many diffs engineers face on Monday ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).
- "The factory still needs people to decide whether that feature should be built"; experiment capacity and CI capacity are new bottlenecks ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).

### Inferences
- The "factory" is a platform plus a portfolio of separate agents, not one orchestrated spec-to-production pipeline. No source describes a shared state machine, artifact chain or stage gates linking Minion, uReview, Fawkes and Conan.
- Much of the architecture depends on pre-existing investment (monorepos, Bazel, DevPods, service mesh, IDL registry); the talk itself says six years of monorepo/Bazel work came first ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).
- Patterns that transfer to small teams: cheap-model subagents, script-instead-of-model-turn, bounded worker summaries, TTL by gap length, per-skill cost attribution, ablation of skills, agent-filed papercuts, outcome-denominated cost.

### Gaps
- No description of task intake, planning artifacts, retries/stop conditions, concurrency, merge/deploy gates, or rollback.
- Compaction content (what survives), subagent hand-off contracts and memory across sessions are not described.
- Which models are the defaults is not named; Figure 5 anonymises them (A, B, C).
- Pragmatic Engineer deep-dive is paywalled before the Minion section ([Pragmatic Engineer](https://newsletter.pragmaticengineer.com/p/how-uber-uses-ai-for-development)). Uber's own AutoCover blog URL returned HTTP 406; the peer-reviewed paper was used instead. The Minion and agent-identity posts were not fetched.

## What numbers are reported and how well supported are they?

### Takeaway
Adoption and unit-cost numbers are first-party, mostly without denominators, baselines or absolute values; the benchmark evidence has no sample sizes or intervals; the headline "70% of PRs" has no definition. Quality of output is essentially unmeasured in public.

### Cited Findings

**Efficiency post (all source claims, [Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/))**
| Claim | Support given |
|---|---|
| 70%+ of PRs "attributed to local or cloud agents" | No definition of attribution |
| 3,600+ skills, 30K+ executions/day | Count only |
| Weekly active users 7x, agentic requests 9.4x, Feb to Aug 2026 | Unlabelled y-axes (Figure 1) |
| Total AI spend "relatively stabilized since April" | Curve only, no dollars |
| Cost per 1,000 requests down almost 34% from peak; cost per session down 52% from June peak; model held constant | Peak-to-latest; model not named; session data starts end of May |
| uReview: switching models improved F1 and cut cost | Figure 5: 10 configurations; production "Frontier C" $0.47, F1 0.50; Frontier A $2.42, 0.483; Open-weight A $0.28, 0.48; Open-weight C $0.06, 0.31; Frontier B on two harnesses $2.22 vs $0.94 at similar F1 |
| Code mode saves 55-71% on small/medium queries, about 100% on a wide SELECT * (1,431,594 to 900 tokens); over 90% on bulk | 5 queries, one session |
| Context graph: 38 s and correct vs 20 min 9 s and wrong | One question (Figure 10): 4 vs 5 tool calls, 0 vs 3 errors, 0 vs 2 subagents, graded 30/30 vs 19/30 |
| Schema overhead 50K-70K tokens with 100+ tools | Stated measurement |
| Session dashboard: $4,162 spend, 433 sessions, 95% cache hit, $1,098 miss cost, $1,214 potential savings | One user's screenshot (Figure 12) |
| "improving/maintaining output quality" (conclusion) | No quality series shown |

**Internal inconsistencies seen in the post (observations from [Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/))**
- Text says the model-held-constant comparison ran "February to July"; Figure 2's axis runs March to August (cost/session from May 25).
- Figure 2 shows cost per 1,000 requests reaching its low around late June and then rising through August.
- Text says the uReview benchmark is PRs "with known bugs"; Figure 5's y-axis reads "F1 vs. human reviewers".
- Figure 10's title reads "same model, same cost" while the text presents grounding as the biggest lever on search overhead; the table is named by "over 50 analysts" in text and 53 users in the figure.

**Other first-party numbers**
- uReview (Aug 2025): 90%+ of about 65,000 weekly diffs; 75%+ of rated comments useful; 65%+ addressed (vs 51% for human comments in an internal audit); about 1,500 hours/week saved, derived from an assumed 10 minutes of second-reviewer time per commit over 10,000+ commits ([uReview post](https://www.uber.com/us/en/blog/ureview/)).
- uReview (2026 talk): about 25,000 comments/week; 67% addressed, about 75% for high severity; about 10% of comments get any feedback; 4% of PRs get negative feedback; 60% lower cost and about 70% better quality/accuracy than a naive implementation, with metric and window undefined; time to first human review rose from 3 h (2024) to 9 h (2026) ([uReview talk](https://ai.engineer/talks/EL123UNokkI-building-ureview-ubers-multi-agent-code-review)).
- Factory talk: 70%+ PRs "involve" agents; lines of code per engineer doubled YoY; 250+ automated migrations, 9M lines; over 40% fleetwide savings with no stated denominator or baseline; Cortana 20,000+ sessions/day; 2,500 skills and 20,000+ daily executions ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).
- Skills (Nov 2026): 5,000+ skills (5,300+ in figure), 1M+ invocations in a month; warehouse-query skill ablation: without it 13% more tool calls, 6x tool errors, 31% slower, with-skill answer won 87% of blind comparisons; tracing skill cost/invocation -46% via worker model (a deployment skill showed no drop); load-time script took a search skill from 4 to 3 turns, -32% cost; before/after comparisons, not controlled ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- AutoCover: about 11% of new reviewed-and-added tests; viable-test success about 20% Java, 40% Go, 80% Python; about 44% of viable IDE tests explicitly accepted; expert review on 9 subjects with 2 reviewers (about two thirds landable); survey n=29 with 6 inactive users ([AutoCover paper](https://homes.cs.washington.edu/~rjust/publ/auto_cover_icse_2026.pdf)).
- Earlier external: 84% of devs agentic users, 65-72% of IDE code AI-generated, 11% of PRs opened by agents, AI costs up 6x since 2024 (March 2026) ([Pragmatic Engineer](https://newsletter.pragmaticengineer.com/p/how-uber-uses-ai-for-development)). Port puts Minion at about 15% of production PRs in October 2026, secondary ([Port](https://software-factories.port.io/companies/uber)).
- COO Andrew Macdonald (May 2026) said the link from token use to shipped user features "is not there yet" ([Gizmodo](https://gizmodo.com/ai-investment-is-harder-to-justify-as-productivity-returns-lag-uber-coo-says-2000763514)).

### Inferences
- **Stable spend is not lower spend.** Pixel measurement of Figure 1 (the users and requests panels reproduce 7.0x and 9.4x with a zero baseline) suggests the cost series rose roughly 20x from early February to mid-August, i.e. about 2x more cost per request than in February. This assumes the unlabelled cost axis also starts at zero; treat it as an estimate, not a fact ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- Likewise Figure 2 implies cost per 1,000 requests fell about 47% at its trough and gave back part of it by August ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- The 34%/52% figures are peak-to-latest, which maximises the apparent gain, and cannot be separated from workload-mix change.
- The uReview model result is weak evidence for a quality gain: 0.50 vs 0.483 F1 with no case count, repeats or intervals is likely within noise. The cost gap is the robust part. Absolute F1 of about 0.5 means substantial misses and/or false comments.
- Frontier B costing $2.22 vs $0.94 on two harnesses suggests harness choice can matter as much as model choice ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- "70% of PRs involve agents" and "11% / about 15% opened by Minion" measure different things; neither is a quality or autonomy measure.
- "Addressed" is judged by the reviewer not re-raising the issue, so it is partly self-measured and does not prove the comment was right ([uReview post](https://www.uber.com/us/en/blog/ureview/)).

### Gaps
- No absolute spend, headcount, cost per merged PR, cost per review in production over time, or share of spend by layer.
- No attribution of the savings to individual levers; no A/B tests (skill A/B testing is still future work, [Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- No benchmark sizes, composition, variance, refresh policy or contamination controls.

## What is silent or weak (outcome quality, defects, security, learning loop, evals)?

### Takeaway
Cost is measured finely; whether the software is better or worse is not published. The post names revert rate and MTTR as tracked quality signals but reports neither.

### Cited Findings
- Managed-agent scorecard lists revert rate, F1, MTTR and outcome-denominated cost; no values for revert rate, MTTR or cost per merged PR appear ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- The efficiency post says nothing about security, prompt injection, permissions or sandboxing beyond "centralized authentication and policy enforcement" at the MCP gateway ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)); security is covered separately ([Security post](https://www.uber.com/us/en/blog/securing-ai-agents/)).
- The security post gives no false-block/false-allow, latency or incident numbers ([Security post](https://www.uber.com/us/en/blog/securing-ai-agents/)).
- Verification of generated code (tests, review, CI, visual checks) is absent from the efficiency post apart from uReview as a model-selection example ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)).
- Skills trajectory eval "doesn't look at the outcome"; 70-90% pass rates are considered useful; LLM judges need human-annotated sets; open problem is evaluating rare, high-stakes, hard-to-judge workflows ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).
- uReview sees code only, not past PRs, flags, schemas or docs, so it is weak on design correctness (2025) ([uReview post](https://www.uber.com/us/en/blog/ureview/)).
- A model does not reliably signal when its review is wrong; agent-facing review raises the accuracy bar because bad comments cause change-and-reverse loops; as humans leave the loop the corrective feedback signal disappears and no replacement is specified ([uReview talk](https://ai.engineer/talks/EL123UNokkI-building-ureview-ubers-multi-agent-code-review)).
- AutoCover authors state coverage is not effectiveness and note possible target-selection bias ([AutoCover paper](https://homes.cs.washington.edu/~rjust/publ/auto_cover_icse_2026.pdf), as quoted in [Port](https://software-factories.port.io/companies/uber)); user complaints: style mismatch, bloat, slowness, ignored project guidelines ([AutoCover paper](https://homes.cs.washington.edu/~rjust/publ/auto_cover_icse_2026.pdf)).
- Factory talk: volume metrics "do not by themselves establish software quality"; the checks table "does not guarantee correctness" (page write-up) ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)).
- Port lists as missing: definition of agent-authored, whether an agent PR can merge without human approval, any agent-caused incident or rollback, churn ([Port](https://software-factories.port.io/companies/uber), secondary).
- Next steps named by Uber: more managed agents with outcome metrics and benchmarks first; dynamic routing; deeper graph integration; real-time efficiency guidance; automated skill updates from traces ([Efficiency post](https://www.uber.com/us/en/blog/efficient-software-factory/)); skill A/B tests, per-model skill compilation, trace indexing, task router ([Skills post](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)).

### Inferences
Missing or thin, by theme:
- **Outcome quality and defects:** no change-failure rate, escaped defects, revert rate, rework/churn, incident attribution, or comparison of agent vs human PRs. Doubled LOC per engineer is a volume proxy and could be a maintenance liability.
- **Human review capacity:** review time tripled ([uReview talk](https://ai.engineer/talks/EL123UNokkI-building-ureview-ubers-multi-agent-code-review)) while agent PR share rose; the sources do not show it recovering, nor audit whether human approval is meaningful at this volume. Causation is not established.
- **Intent and specification:** apart from skill specs and security intents, nothing describes acceptance criteria, requirement traceability or how an agent's PR is checked against what was asked. Visual-vs-Figma and staging checks are the only behavioural examples ([Factory talk](https://ai.engineer/talks/17-YSUHo6Lk-agentic-sdlc-at-uber-building-blocks-ubers)). No mention of formal or property-based verification, or of independent test authorship (tests written by the same agent that wrote the code can confirm its own mistakes).
- **Evaluator independence:** judge models, their calibration against humans, and judge/generator model separation are not reported for the efficiency work; uReview does use a separate grader model ([uReview post](https://www.uber.com/us/en/blog/ureview/)).
- **Cheap-default risk:** Medium effort, weaker subagents and 400K compaction are justified by cost; no quality regression measurement per default is published, and no escalation rule from cheap to strong model on failure.
- **Context graph:** no freshness, correctness, access-control or poisoning discussion; one anecdote as evidence.
- **Learning loop:** exists for skills, uReview and Fawkes, but no published measure that it improves outcomes over time; agent self-reports can miss silent failures (the agent does not know it was wrong).
- **ROI:** cost per feature or business outcome is not reported, consistent with the COO's May remark ([Gizmodo](https://gizmodo.com/ai-investment-is-harder-to-justify-as-productivity-returns-lag-uber-coo-says-2000763514)); the post is partly a response to the April budget overrun, which the post itself does not mention.
- **Reproducibility:** vendor-neutral claims aside, nothing is open-sourced or specified enough to replicate (no schema, benchmark, anti-pattern list beyond 4 of 16).

### Gaps
- No independent audit or external replication was found.
- No data on agent failure/abandonment rate, retries, or human takeover rate for Minion.
- Whether any agent-authored change merges without human approval today is not stated in any source read (the latest statement found is that humans still approved, [uReview talk](https://ai.engineer/talks/EL123UNokkI-building-ureview-ubers-multi-agent-code-review)).
