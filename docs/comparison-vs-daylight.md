# rig vs Daylight (eigen_work_v2.0)

*As of 2026-11-28. rig at `4a0eaae` (post-0.11.1, unreleased neon work included); Daylight at `8c81ac4` (v0.1.0).*
*An older HTML version of this comparison lives in the Daylight repo at `docs/daylight-vs-rig-comparison.html`; that one is stale on Daylight's stacks and commands. This is the current one.*

## TL;DR

Both are thin, plugin-based TypeScript harnesses for Claude Code that follow the [Anthropic AI-Native SDLC playbook](https://claude.com/blog/the-ai-native-sdlc-playbook): an outer design loop and an inner TDD loop, a generator/evaluator model split, and deterministic sensors that a model cannot overrule. They are siblings built on the same skeleton — but they optimise for opposite poles:

- **Daylight** is an **autonomous factory**: PRD in → reviewed, tested, Docker-deployed code out, with **0 or 2 human touchpoints**. Headless-first (`daylight run prd.md --agents`), orchestrated by a CLI, optimised for throughput per human minute.
- **rig** is a **governance harness**: it makes interactive Claude Code sessions disciplined and auditable for **teams**. Every approval and waiver is person-only; the trust boundary is CI plus branch protection, not hooks. Optimised for traceability and escaped defects per dollar.

## Shared DNA

| Mechanism | rig | Daylight |
|---|---|---|
| Spec artifacts | `intent.md`, `spec.md` (behaviours B1, B2…), `architecture.md`, ADRs | `intent.md`, `spec.md` (tagged ACs), `architecture.md`, ADRs |
| Generator/evaluator split | Sonnet builders; Opus chart evaluator, PR reviewer, security agent | Sonnet 5.5 generator; Opus 5.5 evaluator + run judge |
| Red-first TDD | red-proof: new tests must fail on the base tree | red-at-base: tests checked out onto the base tree |
| Deterministic sensors | test-tamper, layering, size, secrets, suppression, traceability | tests, typecheck, lint, complexity, duplication, secrets, layers |
| Git worktrees | yes | yes (per task, parallel scheduler) |
| Native reuse | `/code-review`, `/security-review`, subagents, hooks, plan mode | same |
| Code wiki | `.rig/wiki/`, citation-validated, hash-checked, synced at PR | `docs/wiki/`, ingest-generated, updated per run |
| Self-improvement | `/rig:learn` + daily dream (`scripts/dream.ts`, 2026-11-28) | `reflect` + scheduled dream (cron PR, allowlisted) |
| Risk tiers | 0/1/2, drives review and merge policy | low/medium/high, drives gate policy |
| Guard hooks | post-edit secret/plan rejection, holdout-guard | PreToolUse blocks: credentials, default-branch push, deploys, rubric edits |
| Config from base branch | CI re-judges a PR with the base branch's own checker | gate and sensor config read from the base branch (ADR-005/017) |

## Where they genuinely differ

| Dimension | rig | Daylight |
|---|---|---|
| **Operating model** | Interactive session skills (`/rig:*`, 17 commands). The full change workflow is opt-in above an always-on floor ("rig-on" is the default once installed; `/rig:start` is frozen as opt-in). | Headless CLI orchestrator (`daylight run/goal/ship`) driving `claude -p` subagents; Code Mode aware (REPL batching audited). One-command flow: `/daylight:ship`. |
| **Human gates** | Person-only by design (`SDLC_HUMAN`; a model can never approve). Waivers, hash-staleness, Q1–Q3 comprehension checks, seeded-defect audits, review-health metrics. | Configurable: 0 gates (agent approver with rubric) or 2 gates (design + PR); tier policy decides; loud escalation files seed `--resume`. |
| **Test integrity** | Mutation-diff scoring on changed lines (8 tools across stacks), hidden holdout tests (hooks hide them from the builder), frozen tests (separate test writer, append-only hash ledger, tamper blocks everywhere). | Red-at-base plus a traceability matrix: every AC-n must map to a passing, red-at-base test; an unmapped AC fails the check. |
| **Delivery** | Production-gate managed hook template; rig does not orchestrate deploy itself. | Pre-merge Docker compose up + health wait + smoke inside the inner loop; post-merge deploy + monitor, where a health regression becomes a new triage item. |
| **Audit trail** | Evidence files committed to the repo; CI recomputes every verdict. Trust comes from git plus CI, no crypto chain. | SHA-256 hash-chained JSONL ledger of every tool call, token count and verdict, anchored by a `.head` file, rendered to an offline HTML report. |
| **Stacks** | 8 packs: node, python, go, rust, java-maven, java-gradle, dotnet, angular. Windows, macOS, Linux CI. | 3: TypeScript, Python 3.14 (uv + pytest), Rust (cargo). |
| **Brownfield** | `knownRed` baseline (old debt never blamed on new work); `/rig:start --from-diff` wraps exploratory coding into a governed change. | `ingest` phase: conventions scan, starter wiki, sensor config proposal. |
| **State & distribution** | Vendored standalone (`vendor --standalone`) commits the harness into the target repo, so cloud sessions work; or plugin-only (zero-vendor, 2026-11-28). | Plugin + CLI; runtime state gitignored in `.daylight/`; the definition (rubrics, rules, skills) is versioned code. |
| **Harness size** | ~12.8k TS LOC across 95 scripts, plus 136 spec files, e2e journeys and an eval suite. Heavyweight. | ~2.4k LOC across 47 src files, 38 test files (~276 cases). Deliberately minimal; every source file carries a `Reuses:` header, enforced by `daylight ledger --check`. |
| **Evidence of value** | Extensive eval/ablation suite with an honest negative result: on easy tasks rig costs ~3× bare Haiku for no lift; the claimed value is the trail and gates, not better code. | Fixture-driven `replay`/`benchmark` comparing cost vs quality across configs; live demos and one real-model test (AC-87). No bare-baseline ablation published. |
| **Learning loop** | Mines recurring findings and waivers into proposed lessons/rules a person applies; `learn review-eval` scores the PR reviewer against confirmed reverted-bug cases. | `reflect` categorises failures from audit logs; scheduled `dream` opens allowlisted PRs against the harness repo itself. |

## Convergence

Both repos have been borrowing from each other since Daylight's HTML comparison was written:

- rig gained **daily dreaming** (async RSI: mines review findings and unresolved blocks into proposed guide, rule and CLAUDE.md edits, optional PR, `templates/rig-dream.yml`), **vibe-mode-like continuous checks** (sensors and pre-edit guides fire with no active change), and a **zero-vendor plugin-only mode**.
- Daylight gained the **interactive brainstorm → one-command `ship`** flow, two more stacks (Python, Rust), and vibe mode (`/daylight:mode`).

Still unique to each side: rig's mutation-diff, hidden holdouts, frozen tests, revert breaker, review-health auditing and 8-stack support; Daylight's hash-chained audit with HTML report, Docker delivery proof, parallel worktree scheduler and headless resume.

## When to use which

- **Daylight**: a solo developer shipping greenfield TS/Python/Rust services on a schedule or alert-driven, in 0-gate mode, with the audit ledger as the safety net.
- **rig**: a team sharing a polyglot (especially brownfield or enterprise) repo where someone else reviews your PRs; its gates, holdouts and CI boundary are built for that, and its evals show the trail is the product, not speed.
- **Together**: they are not mutually exclusive. The natural composition is Daylight as the unattended (rung-3-like) batch engine under rig's CI governance — the convergence both repos are drifting toward.
