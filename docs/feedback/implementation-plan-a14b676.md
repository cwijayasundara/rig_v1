# Implementation plan: a thinner Claude Code harness

**Status:** proposed, not implemented. **Baseline:** `a14b676`. **Source:** [Independent harness review](independent-harness-review-a14b676.md). Finding numbers below refer to that review. Paths and line numbers are starting points at the baseline, not instructions to edit generated consumer files.

## Adjustments after checking against the harness (2026-12-13)

The findings were checked against the code at `a14b676`; all eight hold. These adjustments override the items below where they conflict.

- **Size budget first.** `scripts/size.spec.ts` caps the harness at 15,000 lines and it stands at 14,952; `scripts/sdlc.ts` is at its 500-line limit and `scripts/check.ts` at 490. Every item states its line delta. Items that add code (1, 4–7, 9) need a cap raise from the maintainer or offsetting deletions before they start; new logic goes in new modules, not `check.ts` or `sdlc.ts`.
- **Item 1, smaller.** Make the gate a TypeScript subcommand of the vendored `.rig/bin/sdlc.ts`, loaded from the base branch the way the `rig-check` job already does, instead of a new validator artifact. Specs call it directly rather than executing shell lifted from YAML. Consider `claude -p --output-format json` over parsing Markdown. **Done** on `fix/holdout-draft-review-head` as `sdlc.ts review-gate` (`scripts/reviewgate.ts`), with the base-loading step in `ai-review`; the JSON output switch is not done.
- **Item 2, smaller.** The walk failed for two reasons on the merge ref: `HEAD^` is the base tip, and `git rev-list --merges "$c..HEAD"` always finds HEAD itself. Checking out `pull_request.head.sha` in `ai-review` fixes both (rig-check still tests the merge result). Provenance digests, policy compatibility and carried-forward findings wait for a measured need; the prompt already carries prior findings. **Done** on `fix/holdout-draft-review-head`.
- **Item 3 first.** Cheapest real fix: `skills/test/SKILL.md` no longer requests a holdout waiver; a holdout case still failing after the second fix opens a draft (`S pr --draft`, already covered by `scripts/pr.spec.ts`) and stops. **Done** on the same branch. The compact failure category in `verify.ts` is deferred: the block line already names the failing case ids.
- **Item 5, first cut done** on `fix/holdout-draft-review-head`: a sensor's optional `failed` pattern (stack-pack data; the Python pack has pytest's) lets `baseline` record `knownRed` entries per test as `<sensor>:<test id>`; a red run then warns only when every failing test was listed, and blocks on a new one or on a failure with no recognisable test id. Green clears all of a sensor's entries. Classified debt no longer triggers the Stop nudge; whole-sensor entries keep the old behaviour. Deferred: owner/expiry on entries, clearing individual fixed tests, patterns for the other seven packs, and the migration preview for existing whole-sensor entries.
- **Item 4, first cut done** on `fix/holdout-draft-review-head`: the gate reads the packs' existing `NOT_RUN_HERE` texts (until now only the PR body did), so a sensor that checked nothing warns instead of passing, never ratchets and never clears known red. Every pack's duplication command prints the real percentage, a not-run text when jscpd wrote no report, and fails on a corrupt report. Deferred: the effective-sensor matrix at onboarding, changed-code coverage, strict types by default and the equal-count violation swap.
- **Item 6, first cut done** on `fix/criterion-mapping`: a behaviour counts as named only by test lines the branch adds, outside a skipped test (an old comment in an edited file no longer counts), and the acceptance-criterion check `pr` ran now also runs at ship and CI through the same `untestedAcs`. Deferred: a resolver keyed by intent and test identity, charted criteria read from the trusted chart, and refusing prose comments as names (the fix text still allows a comment).
- **Item 9a done** on `fix/verify-deadline`: `verify` sets one deadline that `runCommand` (sensors, contracts, red proof) and the holdout cases share; past it no command starts, each gets at most what is left, and anything left unrun reports timed out or missing and blocks. Not covered: `check --at ci` and the standalone CI steps keep their own budgets.
- **Item 7, narrower.** Per-case runner evidence starts with JUnit XML on the Node stack only, after items 4 and 6 land. No per-stack adapters until a second stack needs it.
- **Item 8, no new study.** The native arm already exists (`sonnet-bare` vs `sonnet-rig-on` in `eval/arms.mjs` and the nightly paired gate in `.github/workflows/eval.yml`). Add one `thin` arm when item 11 exists, and name the wave of `docs/proposals/2026-11-14-implementation-order.md` it serves. No pre-registered three-arm study or fake-session accounting fixtures.
- **Owners.** The owner column is a role hint only; this repo has one maintainer.

**Order:** 3 → 2 (small) → 1 → 5 → 4, with the cap decision before 1; then 6, then 9a. Items 7, 8, 10 and 11 wait until those land and are measured.

## Outcome and constraints

A reviewer should be able to see which requirements were tested, which checks actually ran, and what remains unverified without reading a Claude transcript. A routine change should not pay twice for the same review or test result. Preserve independent CI, test freezing, branch protection, approved scope, and human exception authority. Do not replace them with agent instructions.

**Ship correctness fixes first.** Do not make reduced review, test selection or a new approval policy a prerequisite for those fixes. No new service, agent, mandatory artifact for developers to write, or dependency on another plugin. Prefer extending existing records and adapters. Keep the old execution path available during performance pilots, not the old false-pass behavior.

| Order | Deliverable | Finding | Depends on | Suggested owner |
|---|---|---|---|---|
| 1 | Validate fresh and stored review evidence | 2 | — | CI maintainer |
| 2 | Select the correct PR history and reuse evidence safely | 1 | 1 | CI maintainer |
| 3 | Route unresolved holdouts to drafts | 5 | — | Workflow maintainer |
| 4 | Distinguish real sensor results from missing evidence | 8 | — | Stack maintainer |
| 5 | Quarantine individual baseline failures | 3 | 4 | Sensor maintainer |
| 6 | Enforce scoped criterion mapping in ship and CI | 4 | — | Verification maintainer |
| 7 | Connect criteria to actual runner outcomes | 4 | 4, 6 | Verification maintainer |
| 8 | Measure cost and duplicate work | 6, 7 | Start baseline collection before changes; integrate after 1–2 | Evaluation maintainer |
| 9 | Bound verification and remove redundant work | 7 | 4, 8 | Runtime maintainer |
| 10 | Pilot one authoritative review path | 6 | 1–8 | CI maintainer + team lead |
| 11 | Simplify the default user journey | Cross-cutting | 3, 6–10 | Workflow maintainer |

Each numbered item is a reviewable change or small series. Start 1, 3 and 4 independently. Coordinate edits to `scripts/check.ts` across 4–7 and 9. A single developer can follow the table in order, taking the baseline snapshot from 8 first. Tasks marked **pilot** require a person to approve the policy and run the comparison before changing defaults.

## Milestone A — reliable review and recovery

### 1. Fail closed on invalid review output

- [ ] **First failing spec:** extend `scripts/workflows.spec.ts:72–88,122–end` to execute the gate with fake reviewer outputs, not only match YAML strings. Include `verdict: unknown`, truncated output, contradictory verdict/findings, wrong severity, missing location, and a high finding under an unexpected heading.
- [ ] Replace Markdown parsing in `templates/rig-check.yml:85–139` with a small, versioned validator supplied from the trusted base. Require review kind, valid verdict and typed findings with scope, severity, location and explanation. Generate Markdown from validated data. The workflow, not the model, attaches repository, PR, base and head SHAs, review policy/brief digest and review kind.
- [ ] Separate **valid evidence** from **passing evidence**. A well-formed medium-only report can pass under current policy; a new high/critical blocks; a pre-existing item is displayed separately. Missing, inconsistent or unusable evidence never passes. Apply identical validation to cached results. Treat the existing authorized off path explicitly, never as reusable review evidence.
- [ ] Stage the base-side validator before enabling the calling workflow. Cover installation and upgrades in `scripts/vendor.spec.ts` and existing off behavior in `scripts/off.spec.ts`. Never execute a PR-provided validator with reviewer credentials.

**Done:** both review kinds pass the fixture matrix; invalid fresh output fails the job, invalid cached output triggers a fresh review. Existing job names and least-privilege checks remain intact.

### 2. Fix incremental review and cache identity

- [ ] In `scripts/workflows.spec.ts:149–end`, build a real temporary Git graph: A on base, B then C on the PR, synthetic merge M with parents A and C. Check out M, provide a validated B artifact via fake `gh`, and assert that both reviewers receive exactly B..C. Assert the full range when no artifact exists.
- [ ] In `templates/rig-check.yml:33–83,95–129`, use the event PR head for history traversal **and** diff endpoints. Ensure review file reads correspond to the same revision. Leave `rig-check` testing the merge result. Use the event base SHA for policy and compatibility, not just the moving branch name.
- [ ] Require matching trusted workflow provenance, PR, compatible base and policy, successful review and valid ancestry. A label-only event may reuse the exact matching head; a synchronize event may use a compatible ancestor. Carry forward unresolved findings. Rebase, merge-in, policy change, canceled run, old format, or unverifiable metadata → full review. Preserve draft, fork, off and merge-queue behavior.
- [ ] Emit `full`, `delta`, or `same-head`, the reason and changed byte count without logging source. Add a regression for a stale same-head check after policy changes.

**Done:** a normal second push does not re-review B; no fallback can silently skip review. Rollback is full review with validation still enabled.

### 3. Make holdout failure recoverable without weakening it

- [ ] Add a failing flow in `scripts/verify.spec.ts`, `scripts/holdout.spec.ts`, `scripts/pr.spec.ts` and `scripts/skilltext.spec.ts`: failed verification, one repair, same failing case, explicit draft, corrected implementation, fresh passing verification, then normal PR eligibility.
- [ ] In `scripts/verify.ts:19–26`, expose a compact failure category and case IDs using the existing verification record. Distinguish a failed assertion from unavailable infrastructure. Do not expose hidden inputs. Keep `scripts/holdout.ts:149–176` independent of ordinary waivers.
- [ ] Update `skills/test/SKILL.md:11–13` to stop retrying after the second failed verification, give the case/requirement and owner or requested human decision, and use the existing `--draft` path in `scripts/pr.ts:93–110,134–163`. Remove the holdout waiver instruction. If another gate disallows a draft, report that blocker and stop. No automatic approval or ready transition.

**Done:** no ordinary waiver or stale verification makes a holdout failure shippable. Draft secret checks still apply. The agent has one concrete next action, not a retry loop.

## Milestone B — evidence that reflects actual behavior

### 4. Make sensor status truthful

- [ ] Start with `templates/stacks/node.json:8–18`. Exercise the actual template commands with stub tools in `scripts/stackpacks.spec.ts` and adaptation cases in `scripts/stackadapt.spec.ts`. Missing, corrupt or nonnumeric duplication output must not become zero; a valid zero must remain zero. Check missing layer configuration and a runner reporting no tests.
- [ ] Extend existing sensor results in `scripts/check.ts:95–149`, `scripts/runs.ts:46–60` and the status output in `scripts/sdlc.ts:397–424`. Distinguish passed, failed, tool error, not configured, not applicable and waived. Treat timeout as incomplete evidence. Never update ratchets from unavailable results. Preserve command exit semantics for existing custom sensors.
- [ ] Show effective capabilities after stack adaptation. A required applicable check with no usable result blocks; an optional missing check is visible, not green. Do not silently turn every optional tool into a required dependency. Cover absent configuration, unknown applicability and explicit exceptions.
- [ ] Apply the capability fixtures across `templates/stacks/*.json`. Fix analogous false-success cases in separate pack changes where found. Do not claim all stacks support identical evidence. For strict types and architecture, prefer new-diagnostic comparisons where the tool exposes stable identities.

**Done:** a PR can distinguish zero violations from zero evidence. Onboarding lists gaps and the concrete setup action; invalid reports cannot improve a baseline.

### 5. Replace suite-wide known-red exceptions

- [ ] Write the transition matrix in `scripts/initbaseline.spec.ts`, `scripts/registryhooks.spec.ts` and `scripts/check.spec.ts`: A→A warns; A→A+B, A→B, timeout, crash, expired exception and missing report block for required sensors; A→green clears. Include two tests with identical names in different files.
- [ ] Extend `scripts/initbaseline.ts:19–45` and `scripts/registry.ts:222–237,323–357` with optional scoped records: sensor, stable test/diagnostic identity, owner, expiry and baseline provenance. Normalize only volatile paths and locations; do not fingerprint arbitrary log tails. Use a complete runner report. Keep trusted base data authoritative in CI; additions or broader exceptions require independent approval.
- [ ] In `scripts/check.ts:111–149`, compare observed failures against that set. A clean **complete** run may clear debt; a filtered run cannot clear unseen failures. Remove the forced Stop continuation in `scripts/hooks.ts:290–309` only for unchanged, classified debt. Keep a visible summary.
- [ ] Provide a migration preview for existing ID-only `knownRed` entries. Rebaseline on a trusted clean revision, never on the candidate PR. For opaque runners, show the missing adapter and require remediation or an explicit time-limited exception. Do not fabricate per-test precision. Stage migration before turning on enforcement for existing consumers.

**Done:** a new failure cannot disappear in an already-red suite. Legacy installations get an actionable upgrade path and no silent expansion of permissions.

### 6. Use one criterion-mapping rule at every delivery boundary

- [ ] Add tests to `scripts/actrace.spec.ts`, `scripts/check.spec.ts` and `scripts/pr.spec.ts` for reused B1 across slugs, unrelated old comments, disabled tests, case/underscore naming, missing test globs, an existing explicitly linked characterization test, and a PR opened outside the skill.
- [ ] Replace the repo-wide text join in `scripts/actrace.ts:26–end` and unscoped corpus in `scripts/check.ts:173–201` with a shared resolver keyed by intent, behaviour, AC and test identity. Build the index once per diff. Prefer changed test declarations and explicit approved mappings; unrelated matches and prose do not count. Resolve charted criteria from the trusted chart when available. Preserve approved sensor-only evidence via `scripts/sensorcite.ts`.
- [ ] Call the same rule from ship/CI and `scripts/pr.ts:109–110`. Keep draft creation possible, but CI must still prevent a draft or an unproven normal change from merging. Distinguish a legitimately absent criterion from a configured criterion with no way to verify it.

**Done:** local and CI decisions agree for the same inputs. A criterion is at most **named** until execution evidence exists.

### 7. Prove execution without one suite per criterion

- [ ] Add structured runner fixtures for pass, runtime skip, zero collected, duplicate title, unrelated failure on base, missing module, stale report and partial execution. Start with a supported Node runner; keep other runners explicitly classified until their adapters exist.
- [ ] Extend `scripts/redproof.ts:11–40`, `scripts/verify.ts:19–26` and `scripts/prbody.ts` to join head and base reports by stable case ID. Bind results to source/test revision, runner and configuration. Preserve clean-base sanity. Keep aggregate red as suite-level evidence, not proof for every AC. Report a load failure separately from an assertion distinguishing the base.
- [ ] Show **named / executed / distinguishes base / independent case** per criterion in a compact generated PR summary. Reuse existing report and evidence storage. For refactors accept approved characterization passing on both revisions. For critical changed behavior require a distinguishing assertion or approved independent case; enable enforcement only after onboarding confirms capability.
- [ ] Validate with a two-criterion fixture: B1 fails correctly on base, B2 only asserts setup. B2 must not inherit B1's proof. Add a retryable-write example checking one persisted effect after timeout and retry, not merely the response text.

**Done:** unsupported evidence is visible; a skipped test is not executed evidence. Test invocation count for a fixed suite does not grow with criterion count.

## Milestone C — reduce measured cost without reducing assurance

### 8. Establish a baseline and a fair comparison

- [ ] Before behavior changes, record the baseline SHA, toolchain, configured plugins, models, effort, risk policy and fixture set. A person may collect a baseline later from this pinned revision. Do not use the working tree as a moving control.
- [ ] Extend existing data from `eval/run.mjs:41–44,96–103,129`, `eval/ablation.mjs`, sensor run records and workflow summaries. Join by change, revision and attempt. Record review mode, calls, available billed usage, input/output/cache tokens, command time, cache hits, retries, CI minutes and human intervention. Missing usage is **unknown**, not zero. Avoid storing prompts, source or hidden test data.
- [ ] Use fake-session unit fixtures for missing usage, canceled reviews, retry accounting and duplicate events. Charge failed attempts to the cohort; amortize chart cost over delivered intents. Keep dollars, CI minutes and human time separate unless unit prices are explicit.
- [ ] Pre-register three arms: native Claude Code + normal team plugins/CI, current rig, proposed thin rig. Match task, base SHA, effort, environment and independent scoring. Randomize order, repeat, separate cold/warm caches, and include small fixes, ambiguous features, refactors, integration work and known-red repositories. Record sample size and paired uncertainty.

**Done:** the team can attribute cost per independently accepted change and p50/p95 lead time to actual stages. Missing hosted-review costs prevent a definitive savings claim.

### 9. Bound runtime, then remove redundant commands

- [ ] **9a — deadline.** Add fake-clock tests in `scripts/check.spec.ts`, `scripts/runs.spec.ts` and `scripts/verify.spec.ts` for two slugs, validate+run contracts, base overlay, journeys and holdout. Create one monotonic deadline per verification invocation using `scripts/core.ts:48` defaults or validated override. Pass the remaining allowance through `scripts/check.ts:214–239`, `scripts/redproof.ts`, `scripts/contracts.ts:76–82`, `scripts/journey.ts`, `scripts/verify.ts` and `scripts/holdout.ts`. Account for process cleanup in `scripts/runs.ts:46–60`. No new command starts after expiry. Mandatory unfinished work blocks with an explicit reason. Separately bound standalone CI steps; do not claim one process deadline covers the entire workflow.
- [ ] **9b — duplicate work.** Use measurements from 8. Remove the extra full-suite instruction from `skills/build/SKILL.md` only when the next verification guarantees equivalent execution. For compatible Node stacks, use a single instrumented head run for unit and coverage, preserving blocking unit failures and advisory coverage thresholds. Otherwise keep both. Compare command counts and pass/fail outcomes with stub runners.
- [ ] Reuse only when tree, dependencies, command, environment, toolchain, config and scope match. Never substitute a local result for independent CI or head results for base. Preserve existing Stop caching and freshness checks. Defer test selection and parallelism until measured benefits justify their additional failure modes.

**Done:** timeout cannot produce a pass. Equal-input fixtures show fewer duplicate executions; changed-input fixtures rerun. Roll back deduplication separately from deadline enforcement.

### 10. Pilot one authoritative review provider

- [ ] In `scripts/risk.ts`, `scripts/check.ts:335–359`, `skills/pr/SKILL.md:12–23` and `templates/rig-check.yml`, define one base-controlled decision for required review kinds. Unknown risk takes the stricter route. First log the proposed decision in shadow mode while retaining current reviews. Measure unique confirmed findings per reviewer and cost, not just total comments.
- [ ] **First pilot:** make overlapping local coaching opt-in while retaining authoritative CI. Ensure the local PR path does not require fabricated `reviewer: none` passes. Test tier 0/1/2, elevated paths, unknown risk, unavailable provider, fork, draft, merge queue, authorized off and lead override. Do not reduce security coverage for sensitive changes.
- [ ] **Second pilot, only with approval:** select either managed review or custom CI where evidence semantics match. Keep `ai-review` and `rig-check` required contexts stable. Test `scripts/protect.ts`, `scripts/readiness.ts`, `scripts/readyclient.ts` and tier-zero approval logic. An omitted or skipped review must never count as an independent passing review for autonomous approval. If the native provider cannot meet the contract, keep custom CI rather than running both by default.

**Done:** one authority per review kind, no self-certified passes, no weakening of human approval. Revert to validated full CI and prior local routing on critical misses or incomplete evidence.

### 11. Simplify the default journey after the gates work

- [ ] Trim repeated planning and execution instructions in `skills/start`, `skills/chart`, `skills/plan`, `skills/build`, `skills/test` and `skills/pr`. Reference approved decisions rather than rewriting them. Delegate exploration to native plan mode and optional brainstorming to the existing plugin integration. Keep a functional path when the plugin is absent.
- [ ] Route reversible changes through a short intent, observable outcomes, scope, failing example, implementation, verification summary and protected PR **where existing policy permits**. Retain a chart for cross-intent dependencies and independent domain/security review for high-impact work. Do not introduce an additional routing agent.
- [ ] Update the corresponding skill specs and generated onboarding guidance. Keep wiki, learning and recurring scans optional. Do not split packages or add a long-running hook service without measured need.

**Done:** representative small, normal and high-impact fixtures select the intended route, preserve all mandatory gates and require no duplicate interview or manually recopied evidence.

## Verification, rollout and decision gates

1. **Per change:** write the focused regression spec first, observe the expected failure, implement the smallest fix, then run `npm run test:changed` once. Record the actual output. Use only affected unit specs during iteration. No full suite, e2e or eval runs by the coding agent. No rig change records in this repository.
2. **Consumer rollout:** ship trusted checker/validator support before switching dependent templates. Test a fresh install and an upgrade from the pinned version, including custom sensors, legacy `knownRed` and no review cache. Regenerate through rig in a disposable consumer; never hand-edit generated files. Preserve explicit local customizations or stop with a migration diff. Canary one low-risk repository, then one brownfield repository before team rollout.
3. **Person-run checks:** after workflow/skill/hook changes, a person runs `npm run e2e:scripted` and, for stack/consumer changes, `npm run test:e2e:python`. Validate the synthetic merge and required-status behavior on a disposable GitHub PR. A person authorizes paid `npm run eval` comparisons and any live journeys separately, with a spend cap. These are planned checks, not reported passes.
4. **Correctness release gate:** all seeded false-green cases block or explicitly report insufficient evidence as required; no protected merge can use invalid review data, failed holdouts or stale verification. Ship these fixes independently of savings.
5. **Efficiency promotion gate:** proposed target is at least **20% lower median cost per accepted change versus current rig**, with failed attempts included, no worse p95 lead time, no new critical misses, no decrease in independent acceptance and no increase in human intervention. Show the native arm alongside both rig arms. If uncertainty or missing data prevents a conclusion, keep the existing stricter route and collect more evidence.
6. **After rollout:** compare reverts, escaped defects, exception counts and review burden over a team-agreed observation window. On a regression, disable only the affected optimization, restore full checks and preserve the new evidence validation. Record the failing example as a permanent regression fixture.

**First implementation task:** start with the malformed-verdict fixture in `scripts/workflows.spec.ts`. It is deterministic, requires no model spend and establishes the evidence contract needed before fixing review reuse.
