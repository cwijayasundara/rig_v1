# Industry software factories: practices beyond Uber's approach

Research date 2026-11-29. "Claim" = what the source reports (almost all are first-party and self-reported unless noted). Page contents were read through a summarising fetch tool, so verify short quotes against the page before quoting them in a final report.

## What baseline does Uber's post itself set?

### Takeaway
The Uber post is mainly about cost, context and model efficiency. It names revert rate and verification with visual validation, but says nothing about merge gating, rollback, iteration caps, hidden tests, scope judging or sandbox isolation.

### Cited Findings
- Published 2026-08-27. Claims over 70% of PRs attributed to agents, over 3,600 skills, more than 30K skill executions a day — [Source](https://www.uber.com/us/en/blog/efficient-software-factory/)
- Has: cost decomposition and cost-per-session/request tracking, cheaper default model for subagents, Medium default effort, compaction at 400k, cache TTL tuning, tool search / CLI resolution instead of raw MCP, code-mode, spend alerts at 50/80/100%, session anti-pattern detection (16 patterns), single MCP gateway (1,000+ servers), AI Context Graph (24M nodes, 80M edges), uReview on all PRs, model benchmarks on real PRs, auto-generated skill updates from collected traces, managed agents (review, self-healing CI, E2E PRs with visual validation, on-call triage) — [Source](https://www.uber.com/us/en/blog/efficient-software-factory/)
- Not mentioned in this post: merge gating or auto-approval rules, rollback handling, CI retry caps, hidden/holdout tests, an LLM judge for scope, sandbox network isolation, shadow rollout, how skills are evaluated. Revert rate is named as a quality signal — [Source](https://www.uber.com/us/en/blog/efficient-software-factory/)

### Inferences
- Every "beyond Uber" label below means "beyond what this one post describes". Uber may do these things and describe them elsewhere (other Uber posts were not in this scope).

### Gaps
- Did not check Uber's uReview, skill-optimization or other posts.

## How do others verify agent output before it reaches a human?

### Takeaway
The strongest transferable pattern is layered verification that the generating agent cannot see or edit: deterministic verifiers gating PR creation, then a separate judge or evaluator, and at the far end holdout scenarios run against fake dependencies. Beyond Uber's post.

### Cited Findings
- Spotify (claim): verifiers are chosen by repo contents (e.g. pom.xml), exposed as an MCP tool so the agent does not know the build system, return only relevant errors by regex, and all run in a stop hook; if one fails no PR is opened — [Source](https://engineering.atspotify.com/2025/12/feedback-loops-background-coding-agents-part-3)
- Spotify (claim): an LLM judge then compares diff with the original prompt for out-of-scope work (refactors, disabled flaky tests); it vetoes about a quarter of sessions and the agent course-corrects in about half of those. They had no evals for the judge — [Source](https://engineering.atspotify.com/2025/12/feedback-loops-background-coding-agents-part-3)
- Spotify (claim): limits of 10 turns per session and 3 session retries; git push and origin changes not exposed; bash on a strict allowlist — [Source](https://engineering.atspotify.com/2025/11/context-engineering-background-coding-agents-part-2)
- Spotify ranks "passes CI but functionally wrong" as the most serious failure — [Source](https://engineering.atspotify.com/2025/12/feedback-loops-background-coding-agents-part-3)
- Stripe (claim): blueprints interleave deterministic nodes (lint, push) with agent nodes (implement, fix CI); local lint on push under 5s; at most two CI rounds, then the branch goes back to the human — [Part 1](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents), [Part 2](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2)
- StrongDM (claim): end-to-end scenarios stored outside the codebase like a holdout set, judged by an LLM; score is "satisfaction" (fraction of trajectories that likely satisfy the user) instead of pass/fail, because agents can game tests (e.g. "return true") — [Source](https://factory.strongdm.ai/)
- StrongDM (claim): "Digital Twin Universe" behavioural clones of Okta, Jira, Slack, Google Docs/Drive/Sheets, built from API contracts and checked against the live service until no differences are found; thousands of scenarios per hour — [Source](https://factory.strongdm.ai/techniques/dtu). No defect or outcome numbers published on the pages read.
- Anthropic (claim): a separate skeptical evaluator drives the live app with Playwright, with hard per-criterion thresholds and a pre-agreed "sprint contract" of done criteria; evaluator needed several rounds of tuning from its logs — [Source](https://www.anthropic.com/engineering/harness-design-long-running-apps)
- Anthropic (claim): measured cost of that harness: solo run 20 min/$9 vs full harness 6 h/$200; a later simplified run 3 h 50 min/$124.70. The author removed components one at a time, dropped sprints, and uses the evaluator only when the task is beyond what the model does reliably alone — [Source](https://www.anthropic.com/engineering/harness-design-long-running-apps)
- Anthropic (claim): for long runs, an initializer writes a JSON feature list whose only agent-editable field is pass status, plus a progress file and git history; each session first smoke-tests the app — [Source](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents). No success rates reported.
- Meta JiT tests (claim): tests generated per diff at review time, meant to fail on the change and pass on the parent, validated with mutation; 4x bug detection over baseline-generated tests across 22,000+ tests; of 41 issues surfaced, 8 confirmed real defects — [InfoQ, secondary](https://www.infoq.com/news/2026/04/meta-jit-testing-ai-detection/)
- Meta ACH (claim): mutation-guided test generation over 10,795 Kotlin classes; engineers accepted 73% of tests — [paper; figures taken from search summary](https://arxiv.org/pdf/2501.12862)
- OpenAI (claim): agents drive the app via Chrome DevTools, each worktree gets its own app instance and observability stack, and performance targets are checked against logs/metrics/traces — [Source](https://openai.com/index/harness-engineering/)
- OpenAI Ads team (claim): critical changes run in sandboxes against a copy of production traffic (three sandbox types including shadow-tagged telemetry); 30–40 candidate changes are bundled and run together for a day or two before human review because isolated passes can regress in combination; the 50 slowest tests are reviewed weekly because agents over-write tests — [InfoQ talk report](https://www.infoq.com/news/2026/11/qcon-sf-openai-lessons/)

### Inferences
- Cheapest to adopt, in order: verifier-gated PR creation and iteration caps; scope judge; read-only/holdout acceptance tests; per-diff "catching" tests; digital twins (most expensive).
- Uber has visual validation and a review agent; none of holdout scenarios, scope judge or combined-candidate soak appears in its post.

### Gaps
- No controlled comparison of any of these mechanisms against no mechanism, other than Anthropic's anecdotal solo-vs-harness run.
- StrongDM publishes no defect, incident or cost-per-feature data on the pages read.

## How do others decide what merges without a human?

### Takeaway
This is the largest gap in the Uber post: Meta, PyTorch, OpenAI, Cloudflare, Spotify and (as of 2026-11-23) Anthropic describe risk-tiered approval with explicit exclusions, shadow mode, delay windows and override or revocation controls.

### Cited Findings
- Meta RADAR (claim): gates in sequence = source classification, eligibility rules, ML Diff Risk Score, LLM review (confidence at least 8/10, only safe categories), deterministic validation. Risk percentile thresholds differ by source: allowlisted runbooks P50, other bots P20, human diffs P5 — [Source](https://arxiv.org/html/2605.30208v1), [InfoQ](https://www.infoq.com/news/2026/11/uber-agent-spend-steady/)
- Meta (claim): 535,290 diffs reviewed, 331,720 landed; revert rate about 1/3 and production-incident rate about 1/50 of non-RADAR diffs; median review wall time 35% lower. The paper calls these observational, not causal (selection of low-risk diffs confounds them) — [Source](https://arxiv.org/html/2605.30208v1)
- Meta (claim): approved bot diffs wait a configurable delay (shown as 24 h) in which a human can reject; runbooks need a 60-day clean record; daily caps per runbook 10–2,000; automation pauses after incidents; open-source, SOX-scoped and extra-review code never eligible — [Source](https://arxiv.org/html/2605.30208v1), [Source](https://www.infoq.com/news/2026/11/uber-agent-spend-steady/)
- PyTorch GreenLight (reported 2026-11-27): approvals only for authors named in merge rules, others reviewed in shadow mode; a reverted PR is dropped from every auto path permanently — [Source](https://www.infoq.com/news/2026/11/uber-agent-spend-steady/)
- OpenAI Ads (claim): target about 90% auto-approval; reviewer thresholds are backtested weekly against the last 300–400 PRs, including blocks and missed breakages — [Source](https://www.infoq.com/news/2026/11/qcon-sf-openai-lessons/)
- OpenAI harness team (claim): minimal blocking gates, agent-to-agent review, flaky tests handled by follow-up runs, agents often merge own PRs; about 1,500 PRs in five months, 3.5 per engineer per day — [Source](https://openai.com/index/harness-engineering/)
- Cloudflare (claim): 3 risk tiers by size and security sensitivity; severity rubric maps to approve / approve with comments / revoke approval / block; a "break glass" comment overrides, used 288 times (0.6% of MRs); 131,246 runs in 30 days, median 3m39s and $0.98, mean $1.19, 85.7% cache hit — [Source](https://blog.cloudflare.com/ai-code-review)
- Anthropic Claude Ship (announced 2026-11-23; Code Review GA, PR Steward and Claude Approvals beta): approval policy in natural language in a repo file; recommended observe-only first; branch protections and required checks still apply; PR Steward does not approve/merge and comments after each push on what changed and how to roll back. No accuracy data published — [TechCrunch](https://techcrunch.com/2026/11/23/anthropic-launches-claude-ship-letting-ai-agents-review-fix-and-approve-code-changes/), [The Register](https://www.theregister.com/ai-and-ml/2026/11/24/claude-ship-puts-ai-at-the-helm-of-pull-request-approvals/5311883)
- Spotify (claim): over 2.5M automated maintenance PRs merged by Fleet Management, most auto-merged after safety checks — [InfoQ](https://infoq.com/news/2026/10/spotify-ai-quality-controls)
- Counter-positions: Stripe keeps human review on all 1,300+ weekly minion PRs — [Source](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2); Ramp opens PRs with the user's token so a user cannot approve their own agent's change — [Source](https://builders.ramp.com/post/why-we-built-our-background-agent); StrongDM forbids human review entirely — [Source](https://factory.strongdm.ai/)

### Inferences
- Transferable recipe: eligibility exclusions, then risk score, then reviewer confidence bar, observe-only period, delay window, kill switch/revocation on revert, per-class volume caps, weekly backtest.
- Ramp's own-token rule is a cheap separation-of-duties control worth recommending.

### Gaps
- No incident data for OpenAI, Cloudflare or Claude Ship auto-approval. Block's auto-merge behaviour is only described by secondary sources.

## What happens after merge, and what is the evidence on risk?

### Takeaway
Post-merge controls (revocation, rollback capacity, rollout timing, agent-generated monitoring, durability metrics) are thinly described everywhere, but there is evidence they matter. Mostly beyond Uber's post, which only names revert rate and MTTR.

### Cited Findings
- Spotify (claim, 2026-10): monthly merged changes rose from about 8,100 to 17,000 year over year; change volume "had outpaced some verification controls" (the incident review found no material direct contribution from AI-authored code); an automated dependency upgrade passed checks and failed in production; responses are more rollback capacity, stronger pre-rollout safeguards and scheduling automated changes in the owning team's working hours — [InfoQ](https://infoq.com/news/2026/10/spotify-ai-quality-controls)
- Study of 182 open-source repos (preprint, July 2026): agentic lines were bug-fix-touched more (4.0% vs 2.7% at 180 days; hazard ratio about 1.46–1.49, the two figures differ between summaries); more high-severity Semgrep findings (1.51x); each 10-point rise in unreviewed-merge rate associated with about 6% more agentic maintenance burden (high heterogeneity, R² about 6%); yet agentic lines survived longer (75.8% vs 65.6%) — [Source](https://arxiv.org/html/2607.09902)
- A September 2026 paper reportedly found differences mostly between agent vendors rather than agent vs human — [preprint, from search summary only](https://arxiv.org/pdf/2609.17598)
- Ramp (claim): generated over a thousand monitors for Ramp Sheets (one per 75 lines), added an agent triage step to remove noise, no code merged without engineer review, hand-written monitors kept — [Ramp Labs, from search summary](https://x.com/RampLabs/article/2036165188899012655)
- Meta (claim): pause controls for automation tied to safety incidents — [Source](https://arxiv.org/html/2605.30208v1); no detailed rollback procedure in the paper.

### Inferences
- A factory should measure outcomes per autonomy class (revert, incident, corrective-fix touch at 30/180 days), not only per PR cost; this follows from Meta's and the study's metrics.

### Gaps
- No source read describes fully automated rollback of agent-merged changes.

## How do others manage context, environments, intake and learning?

### Takeaway
Beyond Uber: path-scoped rules and a short map-style AGENTS.md with linted docs, scheduled cleanup agents, lint messages as instructions, regression suites that grow from every correction, disposable prewarmed isolated environments with no production access, and public-by-default sessions.

### Cited Findings
- Stripe (claim): prewarmed devboxes in 10s with no production data, services or arbitrary egress, so agents run without permission prompts — [Source](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2); rules scoped to subdirectories/globs; small default subset of nearly 500 MCP tools; destructive actions blocked by a control framework; likely links hydrated deterministically before the run — [Source](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2), [Source](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents)
- Ramp (claim): repo images rebuilt every 30 minutes, snapshots, warm start while the user types, edits blocked until sync finishes; full dev stack and observability/flag integrations; about 30% of merged PRs at time of writing — [Source](https://builders.ramp.com/post/why-we-built-our-background-agent). A later vendor profile says 75% — [Linear, from search summary](https://linear.app/customers/ramp)
- OpenAI (claim): ~100-line AGENTS.md as a map to a docs system of record; CI checks that docs are current and cross-linked; doc-gardening agent; custom lints and structural tests enforce layered architecture with remediation text in errors; recurring "golden principles" cleanup agents replaced about 20% of the week spent cleaning — [Source](https://openai.com/index/harness-engineering/)
- Meta (claim): expert corrections become knowledge PRs, checked by a deterministic knowledge linter, blind replay of the failing scenario, a fresh-context adversarial reviewer and expert approval; each failing scenario joins the regression suite; tokens per turn down about 80%; "zero regressions" (small, internal, no benchmark sizes given) — [Source](https://engineering.fb.com/2026/09/02/ml-applications/organizational-second-brain-ai-learns-from-experts/)
- Meta (claim): 50+ agents wrote 59 context files for a data pipeline; preliminary ~40% fewer tool calls — [secondary write-up, from search summary](https://dev.to/danielwe/meta-needed-50-ai-agents-to-map-their-tribal-knowledge-the-most-durable-piece-of-their-stack-is-li7)
- Shopify River (claim): public Slack channels only, so sessions are searchable and teach others; harness outside the sandbox; durable append-only session log; transcripts mined back into skills and prompts; 30 days: 59,918 sessions, 3,536 merged co-authored PRs, one in eight merged PRs — [Source](https://shopify.engineering/under-the-river); merge rate reportedly rose from 36% to 77% in two months — [Willison / Lütke essay, from search summary](https://simonwillison.net/2026/May/11/learning-on-the-shop-floor/)
- Shopify (claim): merge queues became load-bearing and CI had to scale by an order of magnitude — [Source](https://shopify.engineering/under-the-river)
- Spotify (claim): repos lacking build-time tests broke the verify loop, so owners tested 240 migration PRs by hand; one pipeline family was excluded for lack of standardisation — [Source](https://engineering.atspotify.com/2026/4/background-coding-agents-dataset-migrations-honk-part-4)
- StrongDM (claim): pyramid summaries (expandable multi-level compression), filesystem as memory, "gene transfusion" from exemplar code — [Source](https://factory.strongdm.ai/techniques)
- OpenAI Ads (claim): about ten minutes of agent-led requirements interview before a spec; staged adoption one PR, then feature, then project; rotating "AI champion" turned 26 pain points into agent workflows in a year — [Source](https://www.infoq.com/news/2026/11/qcon-sf-openai-lessons/)
- Coinbase (vendor claim): 75% of PRs created by agents, PRs per engineer up 55%, idea-to-production from 20 days to under 2; requirement docs double as evaluation criteria — [Cursor case study](https://cursor.com/blog/coinbase)
- Block BuilderBot (reported): about 1,500 merged PRs a week, ~15% of production code changes — [secondary press](https://crypto.news/block-says-builderbot-handles-15-of-production-code-changes/)
- Google (reported CEO remarks): 75% of new code AI-generated and engineer-reviewed — [secondary press](https://www.digitaltoday.co.kr/en/view/50390/google-says-ai-writes-75-percent-of-new-code-engineers-now-review)

### Inferences
- Environment readiness and test coverage are preconditions: Spotify's Part 4 suggests the factory should score repo readiness before dispatching agents.
- Strongest candidate recommendations to add to Uber (my ranking): (1) risk-tiered merge policy with shadow mode, delay, revocation and backtesting; (2) verifiers plus scope judge as a PR-creation gate with iteration caps; (3) holdout/immutable acceptance tests and per-diff catching tests; (4) corrections turned into permanent regression evals gating skill/context changes; (5) post-merge outcome metrics and rollback capacity; (6) scheduled entropy-cleanup agents and architecture lints; (7) repo-readiness scoring; (8) hard sandbox egress/production isolation.
- Caveat on all adoption figures: "PRs by agents" is defined differently per company and is not comparable.

### Gaps
- No primary Block, Coinbase or Google engineering write-up was retrieved (Block pages 404 / index only; Google coverage is press only).
- Reward-hacking mitigations (read-only tests, hidden holdouts) were seen only in search summaries and unread preprints; no confirmed production incident of agents deleting tests was found — e.g. [related research, not read in full](https://joinhandshake.com/research/ai/deepswe-reward-hacking/)
- Cursor's multi-agent "self-driving codebase" posts, Sourcegraph, GitHub and Amazon were not researched.
