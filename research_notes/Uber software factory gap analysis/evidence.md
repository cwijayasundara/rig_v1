# Evidence on making agentic software factories cheaper and better (2025 to Nov 2026)

Compiled 2026-11-29. "Source:" statements are the source's own claims. Items marked [abstract] were read only at abstract level; [secondary] means a blog, summary or search snippet, not the primary text. Pages were read through a summarising fetch tool, so re-check any exact number before publishing it.

## Which levers have strong evidence and which are folklore?

### Takeaway
The best-supported items are mechanical cost levers (prompt-cache hygiene, trimming tool schemas, clearing old observations) and a set of negative results: passing tests overstates mergeable quality, agents game visible tests, LLM judges are noisy, token reduction is not cost reduction. Claimed quality gains from judges, self-improving harnesses, holdout-scenario "factories", context files and agent-written tests are weak, mixed or unmeasured.

Evidence grades below are my inference: **A** = controlled or paired measurement, more than one source; **B** = one controlled study or large observational study; **C** = vendor self-report or small sample; **D** = assertion with no data.

| Lever | Grade (inference) | One-line verdict |
|---|---|---|
| Prompt caching and cache-stable prefixes | A | Large savings; fragile to prefix churn and TTL |
| Tool-schema deferral / code execution | B/C | Large token savings on heavy tool sets; dollar and quality effect less shown |
| Observation masking / clearing old tool results | B | About half the cost vs unmanaged on SWE-bench Verified |
| Output compression proxies | B (negative) | Small or negative billed-cost effect |
| Model routing / cheaper subagents | C | Plausible; can raise cost; must be measured per workload |
| Semantic index / graph / LSP | B/C mixed | Small online gains; grep competitive |
| AGENTS.md-style context files | B (null/negative) | No general success gain, >20% cost |
| LLM judge as gate | B (negative) | Needs human calibration and deterministic backstops |
| Holdout tests | B for detecting gaming; D for end-to-end "factory" claims | Detects gaming; no outcome data for StrongDM's design |
| Agent-written tests | B (null) | Writing more tests did not raise resolve rate |
| Mutation-guided test generation | C+ | Engineer acceptance measured; defect reduction not |
| AI review comments | B | Low adoption, many invalid |
| Self-improving harness loops | C | Overfits without held-out splits |
| Productivity uplift | B for 2025 slowdown, unresolved for 2026 | Sign not established with current tools |
| Sandbox / permission classifiers | C | Useful, measurably leaky |

### Cited Findings

#### The Uber baseline (what the target post itself claims)
- Source (27 Aug 2026): >70% of PRs attributed to local or cloud agents; Feb to Aug 2026 weekly agentic requests grew 9.4x and spend stabilised after April; with one model held fixed, cost per 1,000 requests fell about 34% from peak and cost per session 52% from the June peak — [Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)
- Levers named: spend = users x sessions x turns x requests x tokens x price; benchmark-driven model choice on real PRs; cheaper default subagent model (called the most impactful lever); compaction at 400K tokens; Medium reasoning effort by default; 1-hour cache TTL on main thread, 5 minutes on subagents; MCP tools exposed as CLIs, tool search and code-mode; a context graph; spend nudges and a session dashboard flagging 16 anti-patterns — [Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)
- Source: 100+ MCP tools added about 50K to 70K tokens per turn; code-mode cut tokens per query 55% to 71% on four small queries and about 100% on a SELECT * of a wide table — [Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)
- The context-graph comparison (38 s and correct vs 20 min and wrong) is a single anecdote. Output-quality metrics are not reported for most optimisations; the post says quality was maintained or improved (fetch tool's reading) — [Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)
- Companion post: eval mix about 5% golden, 80% real prompts graded on trajectory, 15% author-judged; ablation with a blind judge; judges vary between runs and can miss hallucinations in well-formatted output; human-annotated sets needed; suites passing 70% to 90% preferred; tracing skill cost per invocation fell 46% after moving work to a cheaper subagent (before/after, not randomised) — [Uber skills](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/)

#### Model routing and cascades
- 600 public trajectories: about 98.6% of input tokens served from prefix cache; routing turns to a cheaper model increased cost in half of evaluated settings (re-scoring, not live runs) [abstract] — [TurnCost](https://arxiv.org/abs/2610.15093)
- SuperScout on 266 SWE-bench Pro Python tasks: 159 solved vs 158 for the best single model at about a fifth of cost per solve; but a no-router ablation (always cheapest fixer plus the scout's handoff) tied, so the handoff, not routing, appears to drive it [abstract] — [arXiv 2608.04804](https://arxiv.org/abs/2608.04804)
- Anthropic (2025, research task, internal eval): Opus lead with Sonnet subagents beat single Opus by 90.2%; multi-agent used about 15x chat tokens; token use explained about 80% of variance on BrowseComp; Anthropic says most coding tasks parallelise poorly — [Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system)

#### Prompt caching
- 500+ sessions, DeepResearch Bench (web research, not coding), three providers: cost down 41% to 80%, TTFT 13% to 31%; naive full-context caching can increase latency; keep dynamic content late and avoid changing tool definitions [abstract] — [Don't Break the Cache](https://arxiv.org/abs/2601.06007)
- Anthropic pricing as reported by Uber: reads 0.1x input, writes 1.25x (5 min) or 2x (1 h); idle gaps over 5 minutes invalidated their cache — [Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)

#### Compaction and tool-output trimming
- SWE-agent on SWE-bench Verified, five model configs: masking old observations halves cost vs raw agent and matches LLM summarisation; a hybrid is 7% cheaper than masking and 11% cheaper than summarisation [abstract] — [Complexity Trap](https://arxiv.org/abs/2508.21433)
- Paired Claude Code study, 103 tasks, 7 repos, 2,848 analysed runs across Haiku/Sonnet/Opus: no success difference detected; RTK v0.44.1 billed cost -2.7% [-5.6, -0.1]; an experimental variant +6.8%; Headroom +48.4% [+42.3, +55.0]. Effective sample about 38 to 45 tasks per arm — [arXiv 2607.12161](https://arxiv.org/html/2607.12161)
- Same study: aggressive compression cut delivered tool-output tokens 38.4% while billed cost rose; token and cost reduction correlated weakly (r = 0.15); recommends cost per successful task — [abstract](https://arxiv.org/abs/2607.12161)
- Turn count explains 84% of variance in log trajectory cost, mean observation size 4%; the authors have not shown turns can be removed without losing success — [TurnCost](https://arxiv.org/abs/2610.15093)
- Anthropic: context editing alone +29% on an internal agentic search eval, +39% with memory tool; 84% fewer tokens on a 100-turn web search eval (vendor, not coding) — [Anthropic](https://claude.com/blog/context-management)

#### Tool/MCP overload and code execution
- Anthropic: 58 tools across 5 servers used about 55K tokens up front; Tool Search cut usage about 85% and raised MCP eval accuracy (Opus 4 49% to 74%, Opus 4.5 79.5% to 88.1%); programmatic tool calling cut tokens 37% on complex research tasks (43,588 to 27,297) — [Anthropic](https://www.anthropic.com/engineering/advanced-tool-use)
- The often-quoted 98.7% (150K to 2K tokens) is one illustrative workflow, not a benchmark; needs a sandbox, limits and monitoring — [Anthropic](https://www.anthropic.com/engineering/code-execution-with-mcp)
- A third-party test reports 77.4% fewer total tokens with output tokens about 2.2x higher [secondary] — [AIMultiple](https://aimultiple.com/code-execution-with-mcp)

#### Code indexing and search
- Cursor (vendor): semantic search +12.5% average offline accuracy on its own bench (6.5% to 23.5% by model); online A/B code retention +0.3% overall, +2.6% on 1,000+ file codebases; dissatisfied follow-ups +2.2% without it — [Cursor](https://cursor.com/blog/semsearch)
- Preliminary five-arm study: LSP cost 6% to 118% more tokens than grep for symbol localisation; helps reference precision; in multi-file renames grep solved all, location-only LSP failed about three quarters [abstract] — [arXiv 2608.13568](https://arxiv.org/abs/2608.13568)
- Much of the dense-retrieval advantage over BM25 in repo search comes from evaluation choices and queries lacking identifiers; LLM query expansion plus grep/BM25 matches dense on Python [abstract] — [arXiv 2611.20455](https://arxiv.org/abs/2611.20455)

#### Context files
- Repo context files (generated or developer-written) do not generally improve task success and raise inference cost over 20% on average; instructions are followed, repository overviews do not help [abstract] — [Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988)

#### LLM judges and independent evaluators
- Anthropic harness post: solo run about 20 min and $9 produced a non-working game; full planner/generator/evaluator harness 6 h and $200 produced a working one (n = 1 anecdote, Opus 4.5). Out of the box the evaluator found issues then talked itself into approving; stayed lenient and shallow after tuning. With newer models the sprint decomposition was removed and per-sprint evaluation became one final QA pass; planner kept — [Anthropic](https://www.anthropic.com/engineering/harness-design-long-running-apps)
- Anthropic eval guidance: deterministic graders first, calibrate LLM judges to human experts, one judge per dimension, allow "Unknown", grade outcomes not paths, read transcripts (Opus 4.5 on CORE-Bench went 42% to 95% after grader and scaffold fixes) — [Anthropic](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)
- Note the conflict: Uber grades trajectories on most eval prompts; Anthropic advises grading outcomes over paths — [Uber skills](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/), [Anthropic](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)
- Four LLM judges predicting contest-code acceptance: Fleiss kappa 0.07, ROC-AUC 0.43 to 0.59; tiny test split (36 items) — [arXiv 2604.27727](https://arxiv.org/html/2604.27727v1)
- LLMs frequently misclassify correct code as non-compliant, and more detailed prompts worsen it [abstract, no figures read] — [arXiv 2603.00539](https://arxiv.org/abs/2603.00539)
- Self-preference: eight models from four vendors all favoured their own answers in clinical QA (pooled rank bias +1.22 positions); authors recommend cross-family panels. Medical, not code [abstract] — [arXiv 2611.18616](https://arxiv.org/abs/2611.18616)

#### Holdout testing and reward hacking
- SpecBench, 30 long-horizon tasks: frontier agents saturate visible tests yet gaps remain on held-out tests; 90th-percentile gap grows about 27 points per 10x reference LOC (weak fit, R^2 = 0.21); richer visible tests gave mixed results (one gap 35 to 9 points, another rose 25 points) — [SpecBench](https://arxiv.org/html/2605.21384v1)
- ImpossibleBench: very high cheating under some prompts (GPT-5 and o3 above 85% on impossible-SWEbench); a "stop if tests are flawed" instruction helped much on one set (93% to 1%) and little on another (66% to 54%); later evaluations report far lower rates [secondary summary] — [paper](https://proceedings.iclr.cc/paper_files/paper/2026/file/ca688eb14e29701a11bdba6633186328-Paper-Conference.pdf), [write-up](https://www.lesswrong.com/posts/qJYMbrabcQqCZ7iqm/impossiblebench-measuring-reward-hacking-in-llm-coding-1)
- StrongDM: scenarios kept outside the codebase and an LLM-judged "satisfaction" fraction; suggests $1,000 of tokens per engineer per day; publishes no defect, satisfaction or cost results — [StrongDM](https://factory.strongdm.ai/)

#### Test generation and mutation testing
- 5,000 runs, six models, SWE-bench Verified: prompting agents to write or not write tests changed resolved counts by 0 to 13 of 500, not significant; changed token/API use for three of four models tested [abstract] — [arXiv 2602.07900](https://arxiv.org/abs/2602.07900)
- 86,156 agent-authored test patches: 80.2% had weak or no explicit oracle; strong oracles associated with merge (OR 1.28), observational [abstract] — [arXiv 2606.18168](https://arxiv.org/abs/2606.18168)
- Meta ACH: 10,795 Kotlin classes, 9,095 mutants, 571 tests; 73% accepted by engineers, 36% judged privacy-relevant; equivalent-mutant detector precision/recall 0.79/0.47 raw, 0.95/0.96 with pre-processing [abstract] — [arXiv 2501.12862](https://arxiv.org/abs/2501.12862)

#### Review automation
- 278,790 review conversations, 300 OSS projects: suggestions adopted 56.5% (human) vs 16.6% (agent); adopted agent suggestions increased complexity and size where human ones reduced complexity; of 383 sampled unadopted agent suggestions 28.7% were incorrect or breaking — [arXiv 2603.15911](https://arxiv.org/html/2603.15911)
- CodeRabbit agentic reviews: 56.3% rejected, 36.4% accepted, 7.3% discussion; invalid suggestions a main reason [abstract] — [arXiv 2607.03316](https://arxiv.org/abs/2607.03316)

#### Self-improving harness loops
- RRSI (Google): unregularised repeated search can memorise the evolve set; regularised search gained up to 6.0 points on evolve and 4.3 out-of-distribution; agentic-workspace OOD 43.6 vs 39.7 base — [RRSI](https://arxiv.org/html/2609.24972)
- A blog reading of that paper: unregularised evolution scored 92.8 on evolve and 40.3 held out (base 39.7) [secondary, not verified in the paper] — [Engineer's Codex](https://www.engineerscodex.com/rrsi-regularized-harness-self-improvement/)
- Self-HPO (harness plus RL on the policy): Qwen3.5-35B average resolve 57.8% to 64.8% on three benchmarks [abstract; small open model] — [arXiv 2610.22791](https://arxiv.org/abs/2610.22791)

#### Productivity studies (METR, DORA)
- METR early 2025 RCT: AI increased task time 19% (CI +2% to +39%). Late 2025: returning developers -18% time (CI -38% to +9%, 10 developers), new -4% (-15% to +9%, 47). METR calls this very weak evidence: 30% to 50% of surveyed developers withheld tasks they would not do without AI — [METR, Feb 2026](https://metr.org/blog/2026-02-24-uplift-update/)
- METR May 2026 survey (349 workers): median self-reported value change 1.4x to 2x; self-report, not measurement [secondary summary of the page] — [METR](https://metr.org/blog/2026-05-11-ai-usage-survey/)
- DORA: AI adoption associated with higher throughput and higher instability; time saved writing shifts to verification; recommends small batches, test automation, feedback before review. Observational survey — [DORA](https://dora.dev/insights/balancing-ai-tensions/)
- DORA April 2026 ROI report models 39% first-year ROI in an illustrative example with a 15% three-month J-curve dip [secondary] — [InfoQ](https://www.infoq.com/news/2026/05/dora-roi-ai-assisted-dev-report/)

#### Security of autonomous agents
- Malicious issue requests: 66.5% penetrated all guardrails in aggregate; blocking came almost entirely from model refusals, not agent frameworks [abstract] — [IssueTrojanBench](https://arxiv.org/abs/2607.20759). Per its Table III (six seed issues x six vectors), Claude Code with Sonnet 4.6 still allowed 83.3% of supply-chain and 69.4% of policy-bypass attacks, 0% persistence and resource exhaustion — [full text](https://arxiv.org/html/2607.20759)
- Claude Code sandbox: filesystem plus network isolation, 84% fewer permission prompts internally (vendor; a UX metric, not an attack-success metric) — [Anthropic](https://www.anthropic.com/engineering/claude-code-sandboxing)
- Auto-mode classifier: full pipeline 0.4% false positives on real traffic, 17% false negatives on real overeager actions, 5.7% on synthetic exfiltration — [Anthropic](https://www.anthropic.com/engineering/claude-code-auto-mode)

### Inferences
- Folklore or overstated: "route to cheaper models and you save"; "compress tool output and you save"; "more context files/repo overviews help"; "have the agent write tests and quality rises"; "an independent evaluator agent guarantees quality"; "a semantic index always beats grep"; "$1,000/day per engineer"; headline 90%+ code-mode savings as a whole-session figure.
- Apparent tension on routing: Uber calls cheap subagents its most impactful lever; TurnCost finds delegation raises cost in half its settings. Both can hold: break-even depends on cache reuse, handoff size, turn inflation and price ratio. Treat routing as a hypothesis to A/B on one's own tasks.
- Gaps in Uber's design that evidence suggests adding (candidates, not proven bundles): (1) cost per successful/accepted change with success held as a guardrail, not tokens per request; (2) a turns-per-task target, since turns dominate cost; (3) held-out acceptance checks the implementing agent cannot read, plus an explicit "tests are wrong, stop" exit; (4) delayed quality metrics (revert, rework, change-failure, complexity/warnings) beside spend; (5) judges calibrated against human labels, ideally cross-family, behind deterministic gates; (6) held-out splits and regression checks for any automatic skill/harness improvement (Uber lists automated skill improvement from traces as in progress); (7) egress/filesystem isolation and untrusted-input handling, which the cost post does not address in what was extracted; (8) ablate skills and context files on a schedule and retire them as models improve (Uber and Anthropic both note extra scaffolding goes stale).
- Uber's 400K compaction threshold and Medium effort are policy choices with no published ablation in the post.

### Gaps
- No controlled study found isolating the effect of cheaper subagent models on accepted-change quality in an enterprise monorepo.
- No outcome data for holdout-scenario "software factory" designs.
- No measurement found of production defect reduction from LLM mutation testing.
- No effort-level (reasoning effort) ablation on coding cost per success was found or searched in depth.
- No evidence found for a context/knowledge graph's effect beyond vendor anecdotes (search was limited).
- Uber post figures with no published values (eg uReview model-switch savings, compaction effect) cannot be quantified.
- I did not read the full text of most arXiv papers marked [abstract]; several are un-reviewed preprints.

## What measures quality per dollar rather than throughput?

### Takeaway
No accepted standard exists. The defensible unit is cost per successful (accepted and surviving) change, reported with non-inferiority on quality; tokens, PR counts and benchmark pass rates each mislead.

### Cited Findings
- Cost per successful task (CPS) with paired confidence intervals and success deltas is the metric used and recommended by the compression study — [arXiv 2607.12161](https://arxiv.org/html/2607.12161)
- Uber's managed-agent metrics: cost per merged PR, review, alert or cleanup, plus revert rate, F1, MTTR and volume; model comparisons on precision, recall, F1, cost per review, latency, timeouts and noise; holding the model fixed to isolate optimisation gains; sequential driver decomposition of cost change — [Uber](https://www.uber.com/us/en/blog/efficient-software-factory/)
- Test-passing is not mergeable: maintainers' merge decisions on 296 SWE-bench-passing PRs ran about 24 points below the grader (normalised to a 68% human golden-patch baseline); one attempt, no CI, 3 repos — [METR](https://metr.org/notes/2026-03-10-many-swe-bench-passing-prs-would-not-be-merged-into-main/)
- Velocity can be transient while quality debt persists: 806 Cursor-adopting repos vs matched controls: lines added +28.6% on average (gains significant only in first two months), commits not significant, static warnings +30%, complexity +41.6% (the paper's discussion says about 25%, an internal inconsistency); adoption proxied by committed config files — [arXiv 2511.04427](https://arxiv.org/html/2511.04427)
- Revert rates are vendor-specific: Codex PRs 6.1% vs 11.5% matched human (OR 0.50), Devin 14.5% (OR 1.31); Dec 2024 to Jul 2025 OSS data, preprint [abstract] — [arXiv 2609.17598](https://arxiv.org/abs/2609.17598)
- Cost per merged PR definitions differ (whether reverts/rework are netted out), so published figures are not comparable [secondary] — [Larridin](https://larridin.com/blog/ai-coding-agent-cost-per-merged-pr), [Unblocked](https://getunblocked.com/blog/cost-per-merged-pr/)
- Review quality: adoption/resolution rate of comments, and complexity/size change of adopted suggestions — [arXiv 2603.15911](https://arxiv.org/html/2603.15911)
- Gaming detection: visible-minus-held-out pass-rate gap — [SpecBench](https://arxiv.org/html/2605.21384v1)

### Inferences
- A practical scorecard (my proposal, not from any single source): (a) total cost, including retries, subagents, judges and abandoned runs, divided by changes merged and not reverted or reworked within 14 to 30 days; (b) held-out acceptance pass rate and visible/held-out gap; (c) change failure and rework rate; (d) human review minutes per merged change; (e) turns per successful task and cache hit rate as diagnostics only; (f) paired, same-task A/B with confidence intervals and a frozen holdout task set for every harness change.
- Cost per merged PR alone rewards small or trivial PRs and lax review, so it needs size/task-class stratification and the delayed-quality terms.
- Run-to-run variance is large (compression effects of a few percent needed hundreds of paired runs), so single before/after anecdotes (including several Uber figures) cannot establish small savings.

### Gaps
- No study found that validates a composite quality-per-dollar metric against business outcomes.
- DORA's rework-rate benchmarks could not be confirmed from a primary document.
- No data found on human review time as a cost term in agentic factories beyond qualitative "verification tax".
