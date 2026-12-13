# Is rig a thin Claude Code harness?

**Decision: keep the evidence engine; simplify the default workflow before a broad rollout.** Rig adds real value where Claude cannot independently certify its own work: approved scope, frozen tests, comparison with base code, independent acceptance cases, and merge policy. It is not currently thin end to end. A small change can avoid local review agents yet still pay for two high-effort reviews in CI. More importantly, several green signals are weaker than their names suggest. Fix those before increasing autonomy.

## Basis and limits

Independent static review of `a14b676`. I inventoried the repository and traced selected paths across skills, agents, hooks, TypeScript, generated stack and workflow templates, and evaluation infrastructure. I did not use previous reviews, history narratives, benchmark results or feedback as evidence. No code changes, test runs, live model calls, or CI experiments. This is a cross-system review, not a line-by-line audit of every pack, plugin version or generated application. Counts and control flow are observations; latency, savings, defect rates and net productivity remain unmeasured. Installed team plugins, branch rules, and actual consumer configuration are unknown.

Benchmarks for the design: Anthropic's [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook), [Claude Code best practices](https://code.claude.com/docs/en/best-practices), [skills](https://code.claude.com/docs/en/skills), [Code Review](https://code.claude.com/docs/en/code-review) and [GitHub PR checkout semantics](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request). Native availability depends on plan and organization settings. The playbook is a set of choices, not a requirement to add a separate agent or document per stage.

## Findings in priority order

### 1. High — incremental CI review walks the wrong history

`templates/rig-check.yml:33–36,57–83,120–129`. The review checkout uses the default pull-request merge ref. On synchronize, the search starts at `HEAD^` and excludes `origin/$BASE`. For the usual GitHub synthetic merge, that first parent **is the base**, not the previous PR head. With base A and PR commits B → C, the merge has parents A and C; walking A excluding A cannot find B's saved review. The artifact is keyed by PR head. Thus the intended token optimization normally falls back to full review. Cancellation of stale runs helps but does not fix this.

**Change:** use an explicit PR-head SHA for review history and range, keeping merge-result testing separate. Bind reuse to a trusted completed review, compatible base, prompts and policy. Fall back to full review on ambiguity. **Test:** construct a two-parent merge with a prior artifact at B; assert only B..C is reviewed, and that rebases, a changed policy or missing evidence force full review. Count full/delta runs and bytes read.

### 2. High — a malformed AI report can pass the required review

`templates/rig-check.yml:102–104,117–119,130–139`. The gate requires a line starting `verdict: ` and looks for exact critical/high markers inside a specific Markdown section. `verdict: changes-needed` followed by `## Issues` and a high finding satisfies the first check and evades the second. Even `verdict: unknown` alone satisfies the format check. This is distinct from the intentional policy allowing medium findings. Artifact reuse also tests for a prefix, not a valid report.

**Change:** validate structured output with enumerated verdicts, severity, location and scope; derive the blocking decision in code. Render Markdown from that result. An invalid report is unavailable evidence, not approval. **Test:** malformed, truncated, contradictory, medium-only, pre-existing-only and high-severity fixtures through both fresh and reused paths. Keep deterministic checks independent of model availability.

### 3. High — known-red suppression can hide new regressions

`scripts/check.ts:111–149`, `scripts/hooks.ts:290–309`. A sensor on `knownRed` that fails without timing out is downgraded to a warning, keyed by sensor ID. If unit test A was broken before the change and B breaks now, the same suite is still red. The once-per-session Stop nudge costs a model continuation but does not distinguish A from A+B. Other gates may catch B; this one cannot.

**Change:** compare normalized failing test IDs or diagnostic fingerprints against a trusted baseline. Block new failures, unknown runner failures and missing results; quarantine only named failures with owner and expiry. Keep automatic clearing. **Test:** A→A warns, A→A+B and A→B block, A→green clears, runner crash blocks. Remove the forced continuation for unchanged unrelated debt once this works.

### 4. High — traceability is not per-requirement proof

`scripts/check.ts:173–201`, `scripts/actrace.ts:16–end`, `scripts/pr.ts:93–110`, `scripts/redproof.ts:11–40`. Behaviour matching reads the **whole contents** of changed test files across the diff. The AC naming check is more selective but `untestedAcs` is called by local PR creation, not the shared CI checker. Red proof establishes a clean base then checks the aggregate command with changed tests; one failure can establish red for multiple behaviours. Feature load failures can count; bugfixes have a load-error guard. Missing proof command warns. A refactor with no changed tests returns without running characterization proof. These are different strengths of evidence, not equivalent guarantees.

Example: B1 is genuinely tested; B2 occurs in an old comment in the same edited file. A test titled with the second AC can assert only setup. B1 supplies red, both names appear, and head is green. An independent holdout or mutant might catch the omission, but naming and red proof alone will not.

**Change:** put AC checks in the common ship/CI path, scope mappings to the intent and test case, and report `named`, `executed`, `distinguishes base`, `independently verified` separately. Parse one structured runner report rather than launching one suite per requirement. For critical changed behaviours require a discriminating assertion or independent case; allow explicit alternative evidence for sensor-only requirements and unchanged refactor tests. **Test:** two intents reusing B1, stale comments, skipped cases, unrelated red, missing runner, and a PR created outside the skill. Require no extra model call.

### 5. High — the suggested holdout waiver does not unblock verification

`skills/test/SKILL.md:11–13` directs the agent to request a holdout waiver and continue after repeated failure. `scripts/verify.ts:21–25` appends holdout failures directly to blocks after the regular finding pipeline. `scripts/pr.ts:102` requires fresh passing verification outside drafts. `scripts/holdout.ts:157–176` computes CI success separately from ordinary waivers; `templates/rig-check.yml:197–205` invokes it independently. A request is not a passing verification. The agent can spend more turns trying to follow incompatible instructions.

**Change:** preserve the independent gate. Route unresolved holdouts to a draft with case ID, requirement, owner and reason; do not recommend a normal waiver. Give the skill a machine-readable next action shared with PR checks. **Test:** two failed attempts → draft, no ordinary PR, no repeated automatic retries; corrected implementation → fresh verification → ready.

### 6. High cost exposure — review policy is implemented twice

`skills/pr/SKILL.md:12–15,23` routes local review to zero, one or two agents by tier. `templates/rig-check.yml:27–40,85–119` separately invokes **two sequential Opus high-effort sessions, up to 25 turns each**, on eligible same-repository non-draft PRs, subject to reuse/off switches. On a fresh path this means 2/3/4 local-plus-CI review invocations for tiers 0/1/2 before any additional native review product. These are ceilings on planned calls per path, not observed usage or a dollar estimate. A trusted final review has a different purpose from local coaching; identical scope twice is hard to justify.

**Change:** choose one authoritative review provider per repository. Default local review to on-demand. Keep deterministic CI at every tier. Use base-derived risk to choose review depth; retain independent security review for sensitive interfaces, permissions, data and deployment changes. If using managed Claude Code Review or a review plugin, adapt its evidence rather than also running the equivalent custom jobs. Check that severity, head binding, fork handling and required status semantics actually match. Do not silently remove the `ai-review` signal consumed by tier-zero approval logic (`scripts/check.ts:335–359`). Shadow the proposed routing first and compare unique true positives per review dollar.

### 7. Medium — verification budgets are not end-to-end deadlines

`scripts/check.ts:111–149,214–239` decrements time within a serial sensor loop, but each slug's ship verdict, contracts, sensors and journeys receive separate allowances. Non-Stop contracts get at least 600,000 ms of allowance. `scripts/redproof.ts` can run both clean-base and overlaid tests. `templates/stacks/node.json:8–18` specifies turn typecheck and `npm test`, CI coverage wrapping `npm test` again, plus mutation. `skills/build/SKILL.md` asks for a whole suite before `rig:test`, which runs full verification. Actual repetition depends on stack adaptation, cadence, changed files and cache hits.

**Change:** measure per-command elapsed time and duplicate executions by tree and inputs. Use a shared deadline with explicit incomplete status, reserve time for mandatory checks, reuse one head test report for coverage where equivalent, and avoid the pre-verify whole-suite instruction when verification immediately does the same work. Keep clean-base, head and trusted CI distinct. Use targeted tests on turns only with reliable dependency selection and a full fallback. Do not parallelize commands sharing reports, databases or ports. **Test:** two slugs and slow fake commands must respect the declared total or report exactly what remains unverified.

### 8. Medium — some engineering sensors report success without enforcement

`templates/stacks/node.json:10–17`: strict typing is opt-in; the layers command prints a success-path message without an approved configuration; duplication maps a missing/unreadable report to zero; coverage checks aggregate lines and is advisory, as is audit. Zero duplication from unreadable evidence can even set an unrealistic ratchet. These observations concern the Node template, not all eight stack templates. A numerical ratchet also permits a new violation when an unrelated old one disappears.

**Change:** distinguish passed, failed, not configured, not applicable, tool error and waived. Never ratchet on missing output. At onboarding show the effective sensor matrix after adaptation and require explicit acceptance of missing mandatory capabilities. Prefer new boundary violations and changed-code branch coverage to global averages. **Test:** corrupt report, absent layer config, equal-count violation swap, zero collected tests and meaningful surviving mutant. Verify each supported pack with the same capability contract, not identical shell commands.

## What belongs in rig versus Claude Code

| Playbook stage | Delegate or reuse | Keep in rig; trim the rest |
|---|---|---|
| Plan | Native plan mode for exploration; Superpowers brainstorming when ambiguity warrants it | One durable intent, constraints, open decisions and owner. `skills/start` already skips settled questions. Do not force a second interview. |
| Design | Native context and code intelligence; one planning workflow | `skills/chart` and `skills/plan` should share one authoritative set of contracts, scope and ACs. Generate summaries and references rather than asking the model to restate approved content. Retain chart review for multi-intent dependencies. |
| Build | Claude editing, permissions, tool execution, worktrees and subagents; one TDD workflow | Keep `tests-freeze`, scope guards, bounded retries and short handoffs. `skills/build` sensibly uses one context by default. Avoid layering another plugin's execution/review loop over it. |
| Test | Project-native test, type, lint, contract, mutation and security tools | Own selection, provenance, comparisons, failure summaries and freshness. A hook is a delivery mechanism, not duplicate functionality by itself. |
| Deploy | GitHub rulesets, CODEOWNERS, environments, CI and one review provider | Bind approved intent and evidence to the reviewed revision. Treat merge checks separately from rollout, smoke, rollback and production health. Integrate existing deployment systems rather than writing another deploy agent. |
| Maintain | Scheduled CI, existing incident and observability tools, Claude memory for personal preferences | Keep versioned lessons only when linked to a reproducible failure or team decision. `templates/rig-dream.yml` and `rig-maintain.yml` schedule work; measure adoption and retire low-yield scans. Keep wiki, learning and dashboards optional. |

`scripts/superpowers.ts:19–35` detects plugin availability; `skills/start/SKILL.md:21–27` conditionally delegates. This is partial integration, not evidence that every plugin runs twice. The strongest demonstrated duplication is review, then repeated test execution. Native plan mode does not replace auditable cross-session approval, and model memory does not replace a versioned policy. Conversely, writing another plan solely to satisfy a file format adds no independent assurance.

## Proposed default and quality bar

The repository contains 17 skill entry points and one evaluator; `wc -w skills/*/SKILL.md agents/*` returned **12,676 words**, including 2,680 for chart. Non-spec TypeScript under `scripts/` totaled **12,610 lines** by `find`/`wc`, including support code. These are maintenance indicators, **not** session tokens: skills load on demand. Optimize the frequently traversed path first. Preserve `scripts/hooks.ts:260–348` diff/tree reuse, capped repair attempts, and project/plugin hook deduplication. Measure cold hook startup before introducing a persistent service.

- **Small, reversible change:** one intent with observable outcomes, a concise file plan, targeted failing example, implementation, one verification summary, normal protected PR. No mandatory chart or generic second model review unless policy requires it. Preserve existing approval rules until an explicit team decision changes them.
- **Normal feature:** add negative/boundary cases, integration contracts and independent acceptance evidence. Freeze test inputs, track re-freezes and verify against base. Reuse approved chart facts by reference.
- **High impact:** require independent domain approval, explicit invariants, adverse inputs, migration/rollback evidence, security review and relevant end-to-end tests. Keep unknown risk on the stricter path. Keep human control of exceptions.

For clean code, use tools for dependency direction, type safety, duplication, complexity hotspots and forbidden suppressions. Use one focused reviewer for cohesion, unstable abstractions, error handling, transactional boundaries and whether the simplest design satisfies the requirement. Do not turn SOLID into a class-count or file-size target. For a retryable write, for example, test duplicate delivery, failure before commit, timeout after commit and recovery; assert one persisted effect and the documented caller outcome. A line-coverage threshold cannot establish those properties. For performance requirements specify workload, environment and latency/error budget in the intent, then attach a reproducible test. Report untested assumptions rather than claiming complete correctness.

## How to decide if it is worth the cost

Use the existing paired-run infrastructure (`eval/run.mjs:41–44,96–103,129`, `eval/ablation.mjs`, `.github/workflows/eval.yml`) rather than building another evaluator. The runner already records model spend, token categories, turns and elapsed time. Join that data to CI review cost, command timings, human interventions and merged outcomes; do not assume local session totals include hosted reviews.

1. Compare **native Claude Code + existing team plugins and CI**, **current rig**, and **thin rig** on identical starting SHAs, toolchains, models, effort and acceptance cases. Keep independent scoring outside all arms. Include small fixes, ambiguous features, refactors, integration changes and a known-red brownfield project. Randomize order, repeat and separate cold/warm caches.
2. Record cost per independently accepted change including failures, retries, chart cost amortized over delivered intents, CI minutes, reviewer minutes, p50/p95 time to green, hook overhead, cache hit rate, waived/unknown evidence and unique actionable findings by reviewer. Track escaped defects, reverts and maintenance churn after merge. Report sample size and paired uncertainty, not just averages of successful runs.
3. Seed defects corresponding to findings 1–8. Require no false green on mandatory fixtures. Pilot reduced review in shadow mode; do not promote if critical misses increase or evidence is incomplete. A suggested business target, not a measured result: at least 20% lower median cost per accepted change with no worse p95 lead time or acceptance quality. If results are noisy, keep the safer policy and collect more data.

**Sequence:** fix review history and report validation; close known-red, AC and holdout inconsistencies; instrument the full path; then remove redundant review and test work one step at a time. Only after that decide whether to split optional product-planning and maintenance features into separate packages. The team should be able to answer “what independently demonstrated this requirement?” from one PR summary without reading the agent transcript.
