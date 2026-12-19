# rig: an AI-native SDLC harness for Claude Code

```
              ██████╗ ██╗ ██████╗
              ██╔══██╗██║██╔════╝
              ██████╔╝██║██║  ███╗
              ██╔══██╗██║██║   ██║
              ██║  ██║██║╚██████╔╝
              ╚═╝  ╚═╝╚═╝ ╚═════╝

        plan ─────► build ─────► run
          ▲                       │
          └─────── intent ◄───────┘

    an AI-native SDLC harness for Claude Code
```

rig makes Claude Code work like a careful engineer and adds as little code of its own as it can ([docs/GOAL.md](docs/GOAL.md)). It is a **behavioural harness**. Work starts from a stated intent with numbered, testable behaviours. A person approves a sprint's chart and reviews each PR; a per-change plan approval is optional (`gates.plan`), and contracts never change on a change branch. Deterministic sensors check every edit, turn, commit and PR. Every decision is a file committed to the repo, and every approval is a person's. rig follows [the AI-native SDLC playbook](https://claude.com/blog/the-ai-native-sdlc-playbook) and uses what Claude Code already provides (plan mode, subagents, `/code-review`, `/security-review`, worktrees) wherever it can. [DESIGN.md](DESIGN.md) gives the evidence and reasoning behind each choice.

## The path

Where you are decides the next command. Everything after `/rig:init` is a file in the repo, so a new session, or a colleague a week later, picks up from `sdlc.ts status`.

| You are | Run | Then |
|---|---|---|
| In a repo with no `.rig/` | `/rig:init` (an empty repo: `/rig:init greenfield "<stack and goal>"`) | `/rig:start "<task>"` |
| Starting one change | `/rig:start "<task>"`, or `/rig:start <intent file>` for a charted intent | `/rig:plan` |
| Holding a plan | nothing: it carries on (with `gates.plan: true`, review `spec.md` and `plan.md`, then **you** run `/rig:approve <slug>`) | `/rig:build` (it continues into `/rig:test` and `/rig:pr`) |
| Charting a BRD or PRD of any size as one sprint | `/rig:chart <N> @<path>` | a large one is worked and reviewed in parts (`sdlc.ts chart size <N>` lists them); rerun the same command to continue; `sdlc.ts chart trace <N>` shows each requirement's behaviour, case, test and code |
| Planning a programme across several sprints and services (only when you ask for it) | `/rig:chart <BRD> --roadmap`, then **you** run `/rig:approve roadmap` | `sdlc.ts roadmap slice <unit> <N>` writes a unit's sprint for `/rig:chart` |
| Planning a sprint from a PRD | `/rig:chart <N>`, then **you** run `/rig:approve chart-<N>` | `sdlc.ts ready` lists the intents to start |
| Setting up the guards | `/rig:arch`, then **you** run `/rig:approve arch`; `/rig:app`, then **you** run `/rig:approve app <name>` | `/rig:start` |
| Blocked by a sensor you disagree with | **you** run `/rig:waive <sensor> <file|*> <reason>` | continue |
| Back after a break | `node .rig/bin/sdlc.ts status` | it names the next command |

Install is [below](#install); the step-by-step guides are under [User guide](#user-guide).

### Words you will see

| Word | Meaning |
|---|---|
| **intent** | What a change is for: `intent.md`, with numbered behaviours B1, B2…, each one testable. |
| **chart** | A sprint's PRD turned into intents, architecture, ADRs and a test plan, approved once by a person. |
| **sprint** | One PRD and the intents charted from it, `sprints/sprint-<N>/`. Small work needs none. |
| **ledger** | The generated list of every PRD requirement and where it went (an intent, a test case or out of scope), so none is silently dropped. |
| **sensor** | A check rig runs for you: a command (lint, tests, mutation) or a built-in (layering, size, test-tamper), each with a cadence. |
| **floor** | The quality floor: the sensors, secret and test-tamper checks, git hooks and CI `rig-check` that run on all work, planned or not. |
| **knownRed** | A check that already failed when rig joined the repo. It warns instead of blocking, so old debt is never blamed on new work. |
| **tier** | The risk of a PR, printed by `rig-check`: 0 is routine, 1 is a one-way door, a missing review, an unresolved finding or a large diff, 2 touches an always-human path (harness files, workflows). |
| **rung** | The autonomy setting (0 to 3, `/rig:autonomy`): how far a session goes before it waits for a person. |
| **approval / waiver** | A person's recorded decision, with hashes of what it covered. A model cannot make either. |

## Is it worth using?

Measured on 2026-10-31 (`eval/results/2026-10-31-*.jsonl`), on small tasks that plain Claude Code already passes:

| | rig + Haiku | plain Haiku | plain Sonnet |
|---|---|---|---|
| Cost per task | $0.087 | $0.032 | $0.212 |
| Wall time | 8.2 min | 2.4 min | 0.9 min |
| Passed the hidden acceptance | 3/3 | 3/3 | 3/3 |

So on a task plain Claude can do, rig gives **no better code and no speed**. It costs about 3x plain Haiku and takes about 3x as long (9x plain Sonnet). Across the three tasks built to be hard, plain Haiku, low-effort Haiku and plain Sonnet failed 1 of 27 runs, and that one run left out a contract example.

What the extra cost buys is a trail and a set of gates, not a better first draft:

- the intent and its numbered behaviours in writing, and a plan committed and checked before any code, with the contracts held still (a person approves it too with `gates.plan: true`);
- a test that failed first, and checks that stop a failing test being "fixed" by editing the test;
- verify evidence, the risk tier and what the checks would miss in the PR body, for the reviewer;
- a local review (Opus) before the PR opens only where the change is risky (none at tier 0), so a small change is not reviewed twice for nothing; CI's `ai-review` still reviews every PR from the repository once, because rig-check is the trust boundary.

Use rig when changes need that trail: several people review each other's work, contracts or protected paths are touched, or a team needs to see why a change was made. For a solo, small, fast change, plain Claude Code is faster and cheaper. Not yet shown: a lift on a model that fails the task bare, or on work that drifts across sessions.

## The big picture

Work moves through an optional outer loop (a sprint) and an inner loop (one change), on top of a code wiki and a learning loop. Greenfield and brownfield are not separate modes: they are only where you enter.

```
┌─ CHART · per sprint, optional ─────────────────────────────────────────────────────┐
│ PRD ─► /rig:chart <N> ─► {{ /rig:approve chart-<N> }} ─► ready                      │
│        intents (≤ 2 engineer-days each), architecture, ADRs, test plan, all traced │
└────────────────────────────────────────────────────────────────────────────────────┘
                                         │ one intent at a time (or any ad-hoc task)
                                         ▼
┌─ BUILD · per change ───────────────────────────────────────────────────────────────┐
│ /rig:start ─► /rig:plan ─► plan-check ─► /rig:build ─► /rig:test ─► /rig:pr        │
│ (one advisory review) ─► CI rig-check ─► {{ a person reviews the PR }} ─► merge    │
└────────────────────────────────────────────────────────────────────────────────────┘
                                         │
                                         ▼
┌─ RUN ──────────────────────────────────────────────────────────────────────────────┐
│ production gate (managed hook) ─► deploy                                           │
└────────────────────────────────────────────────────────────────────────────────────┘

 ALONGSIDE: /rig:wiki (a cited, hash-checked code map) · /rig:learn and /rig:rule
            (repeated mistakes become lessons and rules, each one applied by a person)
 GOVERNANCE: human gates, sensors, git hooks and CI, the same in every loop
```

- **Chart** turns a sprint's PRD into the work that feeds Build. The architect runs `/rig:chart <N>` and gets intents (each at most two engineer-days, with a brief), an updated `architecture.md` and ADRs. The same run writes the test plan, the cases and the data; `/rig:testplan <N>` redoes them after a PRD or intent change. Every intent, behaviour and case traces to a PRD requirement, which `sdlc.ts chart check <N>` checks with no model call. A person approves the whole set once with `/rig:approve chart-<N>`, from the one generated page `approval.md` (`sdlc.ts chart summary <N>`): they make one decision, approve or not approved; a no records nothing, they correct the chart and approve again. `sdlc.ts ready` then lists the intents whose dependencies have shipped.
- **Mutation score on changed lines.** Every stack has a blocking `mutation-diff` sensor at CI: its mutation tool runs on the change's files and `sdlc mutscore` fails the change when fewer than `mutation.minScore` (default 0.8) of the mutants on the lines it added are killed; survivors go back to the test writer.
- **Hidden acceptance cases.** QA writes black-box holdout tests per test-plan case at chart time; the builder never sees them (a hook hides them), `/rig:test` and CI run them against the change, and a failure names only a case id.
- **The design conversation.** `/rig:start` runs the superpowers brainstorm (`superpowers:brainstorming`) as a conversation with a person; `/rig:chart` asks nothing by default: it takes its own recommended answer to every gap, design and edge-case question, marks each `(proposed at chart)` and lists them at the chart approval, which is its one review (`--ask` brings the questions back, in batches of at most 4); the sprint design doc is a chart file named by `architecture.md`'s `design:` line and is frozen by the chart approval. A person acts twice: the chart approval for a sprint, and the PR for each change. Between a charted intent and its PR nothing waits for a person: `/rig:start` asks nothing (an answer it takes itself is marked `(proposed at start)` and listed in the PR), `plan-check` stands in for the plan approval (the plan inside the intent, contracts unchanged, the plan committed before the code), and a check that still fails is a waiver request the PR approval grants. `"gates": {"plan": true}` in `.rig/sensors.json` brings back the per-change approval (`/rig:approve <slug>`), which refuses a plan outside `spec.md`'s blast radius. `sdlc queue next` names the next ready intent, and the autonomy rung (`/rig:autonomy`) sets how far the session goes alone: rung 0, a person starts each intent; rung 1, the session opens the next intent's brainstorm; rung 2, unattended after approve, with the merge still manual; rung 3 (only a person sets it), also a tier-0 PR by an author in `humanApproval.trusted` passes `rig-check` with no person while `risk.enforce` is on and the revert breaker holds.
- **Build** takes one change at a time from `/rig:start` to a merged PR. It runs from the intent to the PR without a person; the PR review is the human gate. `/rig:pr` refuses without a clean `plan-check` (or, with `gates.plan: true`, the person's approval) and a fresh, passing `verify.json`.
- **Run** deploys behind a production gate, which the platform team installs as a managed hook.

## Is the lifecycle fixed?

No. rig has two layers. The quality floor (guides, sensors, secret and test-tamper checks, git hooks, the CI `rig-check`) is fixed and runs on all work, including exploratory "vibe" coding with no change open: the per-edit check and the end-of-turn gate need no active change. The lifecycle above follows Anthropic's AI-native SDLC playbook, which calls itself "a starting point to tailor", and you opt into it per piece of work. Every change, explored or planned, reaches the base branch by a feature branch and a PR; a PR with no change record is marked tier 1 at CI.

`/rig:start` is a grill (one question at a time, each answer challenged), then `sdlc.ts weight` plans the change light by default (a plan of at most 30 lines, no `superpowers:writing-plans`); it is full only for tier-2 paths (always-human globs, workflows, protected files, an `## Access` action) or when you ask: `/rig:start --full`. When you have explored first, `/rig:start --from-diff` turns the work so far (the branch's commits and uncommitted files, against the base it started from) into a change: the grill asks which of the things the code does you want, the captured files start the blast radius, and red-proof runs the new tests on the base, without the captured code, where they must fail. Design: `docs/proposals/2026-10-27-one-door-right-sized.md`.

## Greenfield and brownfield

```
 time ─────────────────────────────────────────────────────────────────────────────────►
 empty repo   /rig:init greenfield "<stack and goal>" ─► walking skeleton ─► first change
                                        │
                      code now exists: from here on everything is brownfield
 existing     /rig:init (scouts, sensors, baseline, wiki proposal) ─► /rig:start
 repo
```

- **Only an empty repo is greenfield.** `/rig:init greenfield` scaffolds a skeleton that builds and passes one test.
- **After the first merge, the repo is brownfield.**
- **An existing repo joins at `/rig:init`.** Init learns the stack and the real commands. The baseline records the checks that already fail (`knownRed`), so rig never blames that debt on new work. Init also proposes a code wiki.
- **Small work never needs a sprint.** A bugfix, chore or one-off feature goes straight to `/rig:start`. Its type (feature, bugfix, refactor or chore) is recorded in `intent.md` and decides how its new tests are proved against the base.
- **Either kind of repo can chart a sprint.** On a repo with code but no `architecture.md`, the architect reads the code before it charts.

The step-by-step guides are under [User guide](#user-guide).

## Who does what

| Role | In rig | Their gate |
|---|---|---|
| Product owner / BA | Writes `.rig/product/brief.md` and `.rig/product/sprints/sprint-<N>/prd.md` | Reviews the chart branch |
| Architect | `/rig:chart <N>` | `/rig:approve chart-<N>` (a person, after review) |
| QA lead | Reviews the test plan that `/rig:chart` writes; `/rig:testplan <N>` redoes it | Reviews the chart branch |
| Engineer | `/rig:start`, `/rig:plan`, `/rig:build`, `/rig:test`, `/rig:pr` | `/rig:approve <slug>` for each change with `gates.plan: true`; `/rig:waive` |
| Reviewer / code owner | Reviews PRs | Approves any PR that adds or edits an `approval.json`, or adds waiver rows |
| Platform team | Managed settings, CI required checks, CODEOWNERS, the production gate | Owns the harness itself (`/rig:rule`, `/rig:learn` proposals) |

`/rig:autonomy set <0|1|2|3>` and `queue defer` are person-only gates too.

`sdlc targets set --speed <hours> --revert-rate <pct>` then `targets baseline` (both person-only) record one speed number (median hours from a change's first commit to its merge) and one quality number (revert rate) with a saved baseline. `sdlc report --stages` prints how long work waits at each stage git can see and names the longest wait as the bottleneck (stages git cannot see print `unavailable`); `sdlc report --pilot [--days 30]` compares the window to the baseline and prints the article's verdict: expand, add tests, recheck the bottleneck, or back to shadow mode (`too-few` under 5 changes). `sdlc maturity` keeps a person-set Crawl / Walk / Run level for each of plan, design, build, test, deploy and maintain, prints what the next level up changes, and lists the stage where work waits longest first; `status --journey` shows the levels. A level is a person's decision, never guessed, and gates nothing. `sdlc workshop` prints the article's first-team prep list, marked from files where files can say (10 or more cases, example data, policy owners, CI) and left to a person otherwise; it never blocks. A commit made with a change active carries a `Rig-Change: <slug>` trailer beside `Rig-Verified:`; `init`'s baseline notes a `unit` sensor slower than 120 s; and `autonomy`'s proposal drops a rung when more than `risk.maxRevertRate` of the last `risk.window` merges were reverted or fixed forward (a proposal, the person moves the rung). From the AI-native SDLC article's Steps 1 to 3; designs `docs/superpowers/specs/2026-12-19-targets-stages-pilot-design.md` and `docs/superpowers/specs/2026-12-19-maturity-ladder-design.md` and `docs/superpowers/specs/2026-12-19-adoption-extras-design.md`.

A model never approves. Every gate is a command the person types (`SDLC_HUMAN` is set only from the person's own prompt). CI treats an `approval.json` that a PR adds or edits as a human row, which needs GitHub approval from someone other than the PR's author. A lead who works alone on a large refactor can opt in to the lead override instead: list their login under `humanApproval.selfApprovers` in `.rig/sensors.json`, label the PR `rig-lead-override`, and CI waits for the lead's click on the `rig-lead-override` GitHub Environment after its AI review passes (see SECURITY.md). That AI review (code and security, briefed from the base branch) runs on every PR from the repository, not only overrides, and fails on a critical or high finding; a fork PR skips it and needs a person. `rig-check` also prints each PR's risk tier and why (`sdlc.ts risk` shows it locally, and the PR body carries it): tier 2 for an always-human path (harness files, `.github/workflows/**`, `risk.alwaysHuman` globs) or an `## Access` action, tier 1 for a one-way door, a missing change record or review, an open, dismissed or unverifiable finding, or a diff over `risk.maxLines` (400), else tier 0. With `risk.enforce: true` in `.rig/sensors.json`, `rig-check` requires one approval from someone else on every PR; tier 2 only recommends a second reviewer. At autonomy rung 3, a tier-0 PR by a trusted author needs no person, unless the breaker has tripped: more than `risk.maxRevertRate` (0.1) of the last `risk.window` (20) tier-0 merges on the base were reverted (a `This reverts commit` message, or a merged PR labelled `revert`). `rig-check` also runs in the merge queue (`merge_group`), where it re-runs the sensors and never re-checks approvals.  With `risk.enforce` or `humanApproval.everyTier` on, the approving review must also answer the three questions in the PR body's `## Check before approving` (`Q1:`, `Q2:`, `Q3:` lines, 10+ characters each); `sdlc.ts audit seed|reveal <pr>` (human-only; seed right after the PR opens, before its first review) holds the PR with the `rig-hold` label and seeds a defect, then reveals it, to measure whether reviews catch it, and `sdlc report --github` tabulates review health per approver. `sdlc report` shows merges, reverts and fix-forwards (a later commit with a `Fixes-change: <slug>` trailer, which `sdlc pr --fixes <slug>` writes) per tier, and how well the tiers' flags match those outcomes: of the merges at least `--settle-days` (14) old, how many tier 1-2 merges never went bad (false positives) and how many bad ones were tier 0 (missed). `/rig:init` sets this up: in full mode it asks whether to make `rig-check` and `ai-review` required checks (`sdlc.ts init --protect`, which only adds to existing branch protection and names a missing Claude secret) and whether to turn on `risk.enforce` (`sdlc.ts init --enforce`); `--quick` and `--defaults` print those commands (`init --protect --dry`) instead of touching GitHub. `humanApproval.everyTier: true` removes the tier-0 exception (rung 3 becomes inert and `/rig:autonomy set 3` refuses), so no PR merges without a person; `risk.hardCap: true` makes a diff over `risk.maxLines` a block at ship and CI (an approved plan no longer softens it; only a `size` waiver lifts it); `sdlc.ts init --protect --create` creates the trunk's branch protection when it has none (required checks, one approving review, code owner review, admins included). Turning any of these off is a weakening. Init never sets rung 3, and `/rig:autonomy set 3` refuses until `risk.enforce` is on and `humanApproval.trusted` names someone. `/rig:learn` runs `learn reverts` each time; `/rig:upgrade` flags a `rig-check.yml` older than the template and writes `rig-check.yml.rig-new` beside it. `sdlc learn reverts` turns each reverted change into a candidate review case under `.rig/learn/review-cases/`; once a person who knows the code confirms where the bug was (`defect.file`, `defect.pattern`, `confirmed: true`), `sdlc learn review-eval --max-usd <n>` scores the PR reviewer against the confirmed cases and logs the score per brief and model in `.rig/learn/review-eval.jsonl`, so a change to the review brief or model is kept only when the score holds or rises.

## Where everything lives

| Path | Holds | Written by |
|---|---|---|
| `.rig/changes/<slug>/` | One change: `intent.md`, `spec.md`, `plan.md`, `approval.json`, `evidence/runs.jsonl`, `verify.json`, `pr.md`, `review.md` | `/rig:start` through `/rig:pr` |
| `.rig/product/` | `brief.md`, `architecture.md` and `adr/` (the whole product), and per sprint `sprints/sprint-<N>/` with `prd.md`, `intents/<slug>.md`, `testplan/`, `chart-review.md` and `approval.json` | people (brief, PRD), `/rig:chart`, `/rig:testplan` |
| `approval.json` (per change and per chart), `.rig/waivers.jsonl` | Every human decision, with the hashes of the files it covered | `/rig:approve`, `/rig:waive` (people only) |
| `.rig/sensors.json`, `.rig/rules.json`, `.rig/guides/` | The sensor registry (commands and built-ins, cadences, guides, contracts, gates, policy, `knownRed`) and regex rules | `/rig:init`, then reviewed edits |
| `.rig/autonomy.json` | The autonomy rung (0, 1, 2 or 3), deferred intents and the history of changes | a person, via `/rig:autonomy` |
| `.rig/targets.json`, `.rig/maturity.json` | The speed and quality targets with their baseline; the Crawl / Walk / Run level per stage | a person, via `/rig:targets`, `/rig:maturity` |
| `docs/superpowers/specs/<date>-sprint-<N>-design.md` (named by `design:` in `architecture.md`) | The sprint design doc, frozen by the chart approval | `/rig:chart`, from the brainstorm |
| `.rig/wiki.json`, `.rig/wiki/` | The code wiki: page list, generated pages, hash state | `/rig:wiki` |
| `.rig/lessons.md`, `.rig/learn/` | Active one-line lessons (at most 30); mined candidates and proposals | a person, from `/rig:learn` proposals |
| `.rig/bin/`, `.claude/` | The vendored harness, so the repo needs no plugin | `/rig:init` (`init --full`, i.e. `vendor --standalone`) |

All of it is committed: the repo is the record. CI (`rig-check`) re-judges it with the base branch's own checker. Machine-local state (`.gate`, `.baseline`, `unresolved.json`, `gates.jsonl`) is gitignored in `.rig/.gitignore`.

## Status

As of 2026-11-14. The current release is **v0.11.0** (tag `v0.11.0`, fixes on `release/0.11`); 0.10.x fixes go on `release/0.10`, 0.9.x on `release/0.9`, 0.8.x on `release/0.8`, and 0.7.0 was never tagged. Work after it is on `main` under *Unreleased* in [CHANGELOG.md](CHANGELOG.md). Operations (switching rig off, outages, upgrades, support) are in [docs/runbook.md](docs/runbook.md). The measured progress against the goal is in [docs/GOAL.md](docs/GOAL.md).

| Area | State | Evidence |
|---|---|---|
| Inner loop: start, plan, approve, build, test, PR; human gates; frozen contracts | Done | DESIGN.md §4; e2e S2, S3 |
| Sensor registry with per-model policy (continuous or final) | Done | e2e S5; `npm run eval` |
| Outer loop: PRD to traced intents, architecture, ADRs, test plan; one approval per sprint | Done (b07c0dc) | e2e S6; `npm run eval:chart` |
| Code wiki | Built; not yet shown to beat native Read/Grep | `npm run eval:wiki` |
| Learning loop (`/rig:learn`) | Built; first live pass promising (0/3 repeats with the loop against 3/3 without), one of the two passes needed | `npm run eval:learn` |
| Run loop: production gate | Shipped as a managed-only hook | e2e S4, SECURITY.md |
| Git hooks: `pre-commit`, `pre-push`, wired at session start | Covered by tests that drive real `git`. There is no bypass guard: CI plus branch protection is the boundary | DESIGN §9, [SECURITY.md](SECURITY.md) |
| Harness readiness plan (docs/proposals/2026-10-21-harness-readiness-consolidated.md): inert-sensor self-test, CI least-privilege spec, `sdlc arch`, promotion ladder, scope check, golden slices, journeys, clean-context review, Maintain, CI evals, ablation, `rig readiness`, waiver owner and age | Built and merged; every item has specs | `npm test`; evals under `eval/results/` |
| Whether rig beats a bare model | **Not shown, and on the tasks tried it does not.** Since the Opus reviews were gated by risk tier (84d3e65), rig-Haiku adding B8 and B9 to a built shop (`delta`, n=3 per arm) costs $0.087 and takes 8.2 min; bare Haiku $0.032 and 2.4 min; bare Sonnet $0.212 and 0.9 min. All four arms passed every run. Two harder tasks were built to find one a bare model fails: `pricing` (bare Haiku 4/4, bare Sonnet 4/4) and `contract` (bare Haiku 4/4, low-effort bare Haiku 5/5, bare Sonnet 3/4; the one miss was a contract example left out). So no lift is measured, and rig is slower and dearer than bare Haiku. A lift could show on a model that fails bare, on work that drifts across sessions, or on requirements the brief does not state; none is built yet | `eval/results/2026-10-31-*.jsonl`, `eval/variants/` |
| Windows | Supported through Git for Windows bash. CI runs `windows-latest` and is green (efecbc9) | SECURITY.md |

**Quality gates on `main`:** `npm test` (the spec files, the e2e unit tests and the scripted e2e phases; run it for the current count), `npm run typecheck` and `claude plugin validate`.

## How the harness is put together

rig is a **thin control layer** around Claude Code. It owns what Claude Code does not provide: the artifact chain from intent to a merged change, human gates, the sensor registry, traceability from PRD to test, and the CI judge. It borrows everything else. The table in [docs/GOAL.md](docs/GOAL.md) lists, for each need, what is native and what rig owns.

### Core design principles

These are the principles, and [DESIGN.md](DESIGN.md) §2 gives the reason for each:

- Native features first.
- State lives in files.
- People approve; a model never approves its own work.
- Scripts decide; models only advise.
- Local checks equal CI.
- Loops are bounded.
- Cadence follows the model's grade.
- Every step ends with the next command.

### The layers

```
 ┌────────────────────────────────────────────────────────────────────────┐
 │ YOU            /rig:start  /rig:approve  /rig:waive                    │  intent, approval
 ├────────────────────────────────────────────────────────────────────────┤
 │ SKILLS (19)    start plan build test pr · chart testplan · wiki learn  │  the stages: prompts
 │                rule init upgrade app arch autonomy                     │
 │                approve waive targets maturity (human only)             │
 ├────────────────────────────────────────────────────────────────────────┤
 │ AGENTS (2)     architect (Sonnet, charts a sprint)                     │  small fresh contexts
 │                evaluator (Opus, reviews each sprint chart)             │
 ├────────────────────────────────────────────────────────────────────────┤
 │ HOOKS          session-start · prompt-submit · post-edit · stop        │  guardrails: run in
 │                + model recording (agent launch/done, /model switch)    │  -p and CI, zero tokens
 │                + git: pre-commit · pre-push (any editor or agent)      │
 ├────────────────────────────────────────────────────────────────────────┤
 │ SCRIPTS        sdlc.ts → check · sensors · verify · chart · wiki ·     │  the deterministic brain
 │                learn · pr …                                            │
 ├────────────────────────────────────────────────────────────────────────┤
 │ EVIDENCE       .rig/changes/<slug>/  .rig/product/  approvals, waivers │  committed; read by
 │                                                                        │  CI (`rig-check`)
 └────────────────────────────────────────────────────────────────────────┘
```

Dependencies point downward and evidence flows upward. Skills never decide anything the scripts can compute. The scripts are plain Node TypeScript with no build step and no runtime dependencies.

### Command graph: the lifecycle of one change

`{{ }}` marks a **human gate**; everything else is a command.

```
 /rig:init                       once per repo (greenfield scaffold, or brownfield scouts + baseline)
     │
     ▼
 /rig:start "task"               write intent.md and spec.md (## Behaviours B1, B2…)
     │  or /rig:start .rig/product/sprints/sprint-<N>/intents/<slug>.md   (a charted intent: its behaviours carry over)
     ▼
 /rig:plan                       write plan.md (files, interfaces, a test per behaviour, contracts)
     │
     ▼
 {{ /rig:approve <slug> }}       approval.json: hashes of spec.md, plan.md and the contract files
     │
     ▼
 /rig:build                      on sdlc/<slug>: one failing test per behaviour, then the code
     │
     ▼
 /rig:test                       sdlc.ts verify → verify.json: every commit and ci sensor,
     │                           contracts, traceability, red-proof
     ▼
 /rig:pr                         a clean-context Opus reviewer + an Opus security agent on the delta, fix, then commit on sdlc/<slug>,
     │                           push, open the PR (or stay local-only); review.md rides in the PR
     ▼
 CI: rig-check  (base branch's checker)  ─►  merge

 Human-only, off the main path:
   {{ /rig:waive <sensor> <file|*> <reason> }}  when a sensor finding should not block
   {{ someone other than the author approves }}  when a PR adds or edits an approval.json
```

`/rig:build` continues into `/rig:test`, and `/rig:test` into `/rig:pr`, in the same turn when each one passes.

A change's status comes from which of its files exist: spec, plan, approve, build, pr, review, shipped. The active change is recorded in `.rig/state/active`. `approval.json` goes stale when `spec.md`, `plan.md` or a frozen contract file changes. The plan gate is off by default (a change never has status approve, and `plan-check` runs at `pr` and in CI); with `"gates": {"plan": true}` in `.rig/sensors.json` it is on, and verify and CI report a non-waivable `plan-gate` block until a person approves. A PR with source changes and no change record blocks at CI only under `gates.requireChart`. When no change is active, only the sensors run.

### Command atlas

**Drive the work** (the model runs these)

| Command | Use it when | Cost |
|---|---|---|
| `/rig:init [--quick \| --defaults] [greenfield "<stack and goal>"]` | First time in a repo. Writes CLAUDE.md, `.rig/`, the README block, and vendors the harness. | tokens, once |
| `/rig:start "<task>" \| <slug> \| .rig/product/sprints/sprint-<N>/intents/<slug>.md` | Any new task, a charted intent, or resuming a change. Writes `intent.md` and `spec.md`. | tokens |
| `/rig:plan` | Writing `plan.md` for a specced change. | tokens |
| `/rig:build` | Approved spec and plan: the tests are written and seen to fail, frozen by hash, then the code is built until they pass, all in one context. | tokens |
| `/rig:test` | After the build: run `verify` and record `verify.json`. | mostly zero-token |
| `/rig:pr` | Ship: a clean-context Opus reviewer agent (diff and intent only) and an Opus security agent on the delta, builder triage, fixes, then one commit, push and PR. | tokens |
| `/rig:chart <N> [--ask]` | Architect: the sprint's PRD becomes intents, architecture and ADRs on branch `rig/chart-<N>`. It asks nothing: each open choice takes the recommended answer, marked `(proposed at chart)` and listed for `/rig:approve chart-<N>`. `--ask` puts the questions to you instead. | tokens |
| `/rig:testplan <N>` | QA lead: redo the sprint's test plan after a PRD or intent change. Chart already writes it. | tokens |
| `/rig:wiki init \| build \| status \| refresh \| verify` | Build and keep the code wiki current. `status` is free and only warns. | tokens, bounded by `--max-usd` |
| `/rig:upgrade [--force]` | Run from the newer plugin (not vendored into standalone repos): shows the plan, asks about files you changed, applies on `chore/rig-upgrade-<version>` and stops for review. Nothing is pushed. | tokens, small |
| `/rig:learn [--max-usd <N>]` | At sprint close: mine recurring review findings and waivers into proposed lessons and rule promotions. | tokens |
| `/rig:rule "<what recurs>"` | The agent made the same mistake twice: promote it to a regex rule, or to one line of CLAUDE.md's `## Things Claude gets wrong`, which you add. | tokens |

**Decide: human only** (the model cannot invoke these and cannot set `SDLC_HUMAN`)

| Command | Authorises |
|---|---|
| `/rig:approve <slug>` | `spec.md`, `plan.md` and the contract files, as written. Goes stale if any of them changes afterwards. |
| `/rig:approve chart-<N>` | A sprint's PRD, intents, architecture, ADRs, test plan and the contract files its intents name, as written. Refused while a blocking finding stands; goes stale when any of them changes. |
| `/rig:waive <sensor> <file\|*> <reason>` | One sensor finding on the active change. |

**The script underneath** (`node .rig/bin/sdlc.ts <cmd>`): `stamp`, `init`, `new`, `activate`, `status`, `approve`, `chart next|check|report|plan <N>`, `chart trace <N> [--all] [--json]` (parity: every requirement from its BRD line to the merged code and test; exits 1 with `NOT MET` while one link is missing; a test of another sprint that reuses the id does not count), `dependents <slug> [--json]` (what imports the files a plan touches, and the earlier requirements and tests behind them, also printed by `approve <slug> --check`; computed from git at file level, a notice and never a gate), `chart goal <N> [--print [--prd <path>]]` (every output of the chart with a last line `chart-<N> goal: MET` or `NOT MET`; `--print` gives the `/goal` line), `chart finding <N> <numbers> fixed|confirmed|reopened` (marks review findings and sets the verdict), `chart answer <N> <intent|architecture> <Qn> "<answer>" [--proposed]` (moves an open question to `## Resolved`), `whoami` (the name rig records), `dependents <slug>` (the existing tests and files that import the spec's blast radius), `prd check|map|ledger|status|proposed|coverage|gaps <N>`, `roadmap init <brd>|check|status|slice <unit> <N>` (plans a large BRD across sprints and units; `approve roadmap` is the person's), `ready`, `start-brief`, `superpowers`, `pr`, `carry <slug>`, `plan-check <slug> [--commit] [--json]` (deterministic plan checks when `gates.plan` is false), `contracts-check` (each example under a contracts `examples/` dir matches its contract's status), `run`, `verify`, `holdout <slug> [--ci]`, `audit seed|reveal <pr>`, `mutscore --tool <t> --report <file> [--lines <ranges>]`, `review-gate <file> [--label <name>] [--evidence]` (the ai-review job's gate, run from the base branch: a malformed or contradictory review never passes), `hook <event>`, `diff`, `baseline`, `check`, `check-file`, `sync`, `vendor`, `upgrade [--json|--diff <file>]`, `hooks`, `trailer <msg-file>` (the commit-msg hook: stamps `Rig-Verified: pass|observed-N-would-block|replay|none`; set `interrogate record|verify <slug>`, `risk.gate` to `observe` on the trunk to log what the commit gate would block instead of blocking it), `checklist [--base <ref>] [--json]` (the reliability checks, `rules.json` entries with a `check`, that this diff triggers), `waive`, `sensors`, `wiki`, `learn mine|replay|check|proposal|status|verify|prune [--window N]|reverts|review-eval --max-usd <n>`, `problem "<what is broken>"` (an unattended run records a broken environment in `.rig/problems.jsonl`; the next session start shows it), `report [--since <date>] [--github [--limit N]] [--max-questions N] [--settle-days N] [--stages] [--pilot [--days N]]`, `targets [show|set --speed <hours> --revert-rate <pct>|baseline]` (set and baseline are person-only), `maturity [show|set <stage> <crawl|walk|run> --why "<text>"]` (set is person-only), `workshop [<sprint>]` (the first-team prep list; read-only, always exits 0) (also human load per shipped change: turns, questions, approvals and waivers, attention minutes, from `evidence/human.jsonl`, which the hooks write with counts only), `arch`, `queue`, `app`, `slice`, `maintain`, `dream [--days N] [--pr]` (mine recent review findings and unresolved blocks and propose harness improvements, for a person to review), `readiness [--client [--managed <file>]]`, `off --why "<reason>"` and `on` (switch rig off or on for the repo once merged to the trunk: [docs/runbook.md](docs/runbook.md)), `autonomy`, `risk [<slug>] [--base <ref>] [--json]`, `weight [<slug>] [--json]` (light or full planning, from the blast radius), `models [<slug>] [--after-diff] [--json]` (the build, evaluate and security model for the change's weight), `route-check <type> "<request>" [--no-route] [--json]` (quick or full start path for a free-text request), `intent-record <slug> <E-id> -- "<cmd>"` (run an intent-map scenario and record its result), `intent-adjudicate <slug> <mutant-id> non-bug|clause-vacuous --clause <C-id> --by <name> -- "<reason>"` (a person rules on a surviving planted bug), `intent-recheck [--cap N] [--json]` (re-run the frozen checks of shipped intent maps; drift becomes a proposed intent, once), `intent-project <slug>` (print the Behaviours the map generates), `tests-freeze <slug> [--why "<reason>"]` (hash the test writer's tests into the append-only `tests.freeze.jsonl`; a later change to a frozen test blocks), `claims <slug>|stamp <slug>` (advisory: where review.md or plan.md disagree with the tree), `new <slug> ... [--full] [--from-diff]`. Skills and CI call these, and so can you.

### Sensors, policy and guides

Computational sensors run at zero tokens and only one inferential review runs per change. `sdlc.ts check` is the single entry point, so a local check and CI give the same verdict.

- **Language server** (optional): `init --stack` names the Claude Code plugin for the stack, e.g. `/plugin install typescript-lsp@claude-plugins-official` or `pyright-lsp`, and the server program it needs on each machine. A repo set up earlier installs it the same way. Skills fall back to Grep without it.
- **Config** is `.rig/sensors.json`, a registry, which `init --stack` writes from the detected stack pack (`templates/stacks/`: node, python, go, rust, java-maven, java-gradle, dotnet, angular). Its keys:
  - `sensors`: each one has a `cmd` or a `builtin`, a `cadence` (edit, turn, commit, ci or nightly), `blocks`, `count`, one `guide` sentence and an optional `timeoutMs`.
  - `paths`, `contracts`, `gates`, `models` (build, evaluate, design) and `policy`.
  - `knownRed`: the sensor ids that were already failing at the baseline.

  `.rig/rules.json` holds the regex rules.
- **Built-in sensors:** test-tamper, suppression, layering, size, secrets, rules, harness-tamper, traceability and red-proof. Each registry command sensor (`unit`, `lint`, …) also reports under its own id, and `/rig:waive <id>` waives any one of them.
- **Policy: cadence follows the model's grade.** `policy` maps a model family to `continuous` or `final`. The defaults are Haiku and Sonnet `continuous`, Opus `final`. Under `continuous`, every turn sensor runs at Stop. Under `final`, only the always-on built-ins run in session, and the rest wait for commit. Commit and CI always run everything. Moving a family to `final` counts as weakening the harness, so CI flags it.
- **Contracts** (`contracts.files`, `validate`, `run`) are frozen when the plan is approved. `verify` runs `validate` (the examples against the specs) before `run`.
- **Stop cap:** the Stop hook blocks a turn at most 2 times. After that, the findings go to `.rig/unresolved.json` and CI refuses them, so a loop cannot wedge a session. A finding that is already red on the base is treated as known-red rather than blamed on the change.
- **Guides** (contracts, engineering, testing) are copied to `.rig/guides/`, and `sync` writes the guides block into CLAUDE.md. A guide is injected the first time the session touches a matching path.

### What fires when

| Moment | Hook | What happens, at zero tokens |
|---|---|---|
| Session opens | `session-start` | Injects the active change, its next command, the policy for this model and the guides that apply. Wires the git hooks unless opted out. |
| You submit a prompt | `prompt-submit` | Snapshots the tree as the turn baseline, so Stop judges exactly this turn's diff, and records `/rig:approve <target>` from the person's own prompt (a bare `/rig:approve` is left to the skill's question). |
| After an edit | `post-edit` | Rejects secrets and plans containing code, runs the file's sensors against the turn baseline, and injects a matching guide once per session. |
| An agent launches or finishes, or `/model` switches | `agent-launch`, `agent-done`, `model-switch` | Records which model did what, which also selects the policy. |
| A turn ends | `stop` | Runs the sensors on the turn's diff. Blocks at most 2 times, then records `unresolved.json`. |
| You commit | git pre-commit | Runs the built-in sensors and every edit-, turn- and commit-cadence sensor on the staged diff. Warnings print with their fix text; blocks refuse the commit. During a merge or rebase, the command sensors are skipped. |
| You push | git pre-push | Runs every sensor up to the ci cadence on the branch's commits, against their merge-base with the trunk (as CI does). |
| A PR opens | CI `rig-check` | The base branch's checker re-judges the PR and runs the human-approval check on any `approval.json` it adds or edits. |

**Safety.** No hook runs on Bash. `permissions` deny rules and CI protect the evidence files, and CI recomputes every verdict with the base branch's checker. A shell script can still write a file locally, so CI plus branch protection is the real boundary.

### Code wiki and learning loop

- **Wiki.** `/rig:wiki init` proposes `.rig/wiki.json` (at most 30 pages) for a person to edit. `/rig:wiki build --max-usd <N>` writes pages in which every line is one sentence ending in a citation such as `[src/a.ts#f]`. A script validates the citations, and a clean-context reviewer drops claims the cited code does not support. `status` lists pages whose cited code changed, and only warns. `refresh` rebuilds only the stale pages. Never edit a page by hand. Every shipped change keeps it current: `sdlc.ts pr` syncs the wiki before it commits (at most $1, `--wiki-usd <N>`; `--no-wiki` skips it), so a greenfield repo gets its wiki with the first change, and a later change rebuilds the pages whose code changed or whose folder gained a file.
- **Learning.** `sdlc.ts learn mine` finds review findings and waivers that recur in at least 2 changes. `/rig:learn` proposes delta edits to `.rig/lessons.md` (ADD, MERGE, RETIRE, PROMOTE, LAYER) in `.rig/learn/proposal.md`. A rule is proposed only after `learn replay` shows it fires on the changes that earned it and on no others. A person applies the proposal in a PR. Add `@.rig/lessons.md` to CLAUDE.md so the lessons load each session.

## Install

New to rig on a team repo? Start with the one-page [quickstart](docs/QUICKSTART.md).

The harness lives in each repo it runs on, so a repo never depends on the plugin and you install nothing globally. You need the plugin only to initialise a repo and to upgrade it, and you load it per project.

**Requirements:** Node 22.18 or later, `git`, a POSIX shell (Git for Windows bash on Windows), and Claude Code 2.1.251 or later. macOS, Linux and Windows are supported; CI runs all three. `/rig:pr` and the CI approval check use the GitHub CLI `gh`, which is optional otherwise.

1. **Load the plugin for this project only.** Start Claude Code from the project root with the plugin directory:

   ```bash
   cd /path/to/your/project
   claude --plugin-dir /abs/path/to/rig_v1
   ```

   That session is all `/rig:init` needs. After init, the harness lives in the project's own `.claude/` and `.rig/`, so later sessions need no flag. If you want the plugin itself on every session in this project (for central upgrades), install it at project scope:

   ```bash
   claude plugin marketplace add cwijayasundara/rig_v1 --scope project
   claude plugin install rig@rig --scope project
   ```

   Never run either command without `--scope project`: their default is user scope, which enables rig in every repo.
2. **Initialise** with `/rig:init` (see the user guide below for greenfield and brownfield). It writes a compact CLAUDE.md, `.rig/` and a rig block in `README.md`, and copies the harness into the repo with `init --full`:
   - the commands to `.claude/commands/rig/`, typed as `/rig:<name>` (see **Command names** below);
   - agents to `.claude/agents/rig-*`;
   - hooks and [`templates/settings.json`](templates/settings.json) merged into `.claude/settings.json` (Sonnet main thread, Opus advisor off, Sonnet general subagents (`CLAUDE_CODE_SUBAGENT_MODEL`), subagents kept in the foreground, `ENABLE_STOP_REVIEW=0`);
   - scripts to `.rig/bin`;
   - house rules for a `/steward` watch to `.claude/skills/steward/SKILL.md` (yours to edit; never overwritten).

   It also wires the git hooks. On your yes, and only when the repo has a remote, it adds `.github/workflows/rig-check.yml` and `REVIEW.md`.
3. **Commit** `README.md`, `.rig/`, `.claude/` and `CLAUDE.md`. Anyone who clones the repo, and any cloud session, then runs the harness with no install. A teammate who never opens Claude Code runs `node .rig/bin/sdlc.ts hooks install` once. To opt out of the git hooks, run `hooks uninstall`, which sets `rig.githooks = off`.

**Init modes.** By default init asks its questions. `--quick` takes every recommended answer, and adds the CI workflows when `origin` exists. `--defaults` takes the same answers, skips the workflows, and is meant for unattended runs. Init warns when the session's main model is Opus, because Sonnet does init at a fraction of the cost.

**Upgrade** by re-running `node <plugin>/scripts/sdlc.ts vendor --standalone` from a newer plugin and committing. `.rig/bin/VERSION` records the version. Re-running `/rig:init` replaces only the README block between the `<!-- rig:begin -->` and `<!-- rig:end -->` markers.

**With and without the plugin.** A standalone repo has everything that decides what may happen: skills, agents, hooks, sensors, gates and the CI check. When the plugin is also loaded, its hooks step aside in a standalone repo, so no hook runs twice. In a standalone repo, `init --full` allows the project's own `node .rig/bin/sdlc.ts …` calls, so subagents can run the recorder without a prompt.

**Command names: always `/rig:<name>`.** Every rig command is typed the same way in every install: `/rig:init`, `/rig:chart`, `/rig:start` and so on.

| Where the command comes from | Where it lives | You type |
|---|---|---|
| The plugin (`claude --plugin-dir …`, or the plugin enabled at project scope) | the plugin's `skills/chart/SKILL.md` | `/rig:chart` |
| The repo's own copy (`/rig:init`, i.e. `init --full`, the default) | `.claude/commands/rig/chart.md` | `/rig:chart` |

Why the copy is under `.claude/commands/rig/`: Claude Code names a project skill by its folder, so a copy in `.claude/skills/rig-chart/` could only be typed with a hyphen, whatever its `name:` line said. A command file in a `rig/` folder is named `rig:chart`, the same as the plugin's (checked on Claude Code 2.1.330, along with the Skill tool, `allowed-tools`, `model` and `disable-model-invocation`). Repos set up before this change kept their commands in `.claude/skills/rig-*/`; re-running `node <plugin>/scripts/sdlc.ts vendor --standalone` moves them, keeps any file you edited, and rewrites the hyphen spelling in the CLAUDE.md routing line and the README block.

When the plugin is loaded in a repo that also has its own copy, each command is still listed once and the repo's copy is the one that runs; its hooks run too, and the plugin's step aside. Only the agent is listed under two names (`rig:evaluator` from the plugin, `rig-evaluator` from the repo), and rig says so once per session. To keep one copy, start `claude` without `--plugin-dir`, or run `node <plugin>/scripts/sdlc.ts init --plugin` to remove the repo's copy of the commands and agents (a file you edited is kept and named).

## User guide

Path A (greenfield) and path B (brownfield) differ only in the first hour; after that the work is the same. Path A can also start from a sprint PRD, which is path C applied to an empty repo. Paths C and D add the sprint loop and the learning loop to either one.

### Before any path

1. Keep a checkout of this repo where you can reach it, or use its GitHub `owner/repo`.
2. From the project root, run `claude --plugin-dir /abs/path/to/rig_v1`. If the repo has no commits, make a first commit, because ship and CI need a base.

### Path A: greenfield, one change at a time

An empty repo has two ways in. You can start from the first feature (steps 1 to 5 below), or start from a **sprint-wise PRD**, which activates the outer loop ([chart](#path-c-a-sprint-from-a-prd-greenfield-or-brownfield)). Either way the change itself runs the same lifecycle, and you can mix them: the PRD for the planned work, plain `/rig:start` for a one-off fix.

#### Start from a sprint PRD

See [path C](#path-c-a-sprint-from-a-prd-greenfield-or-brownfield): init the empty repo with the stack and goal, then chart sprint 0.

#### Start from the first feature (no PRD)

```
 empty repo ──► /rig:init greenfield "<stack and goal>"
                 │  walking skeleton + one passing test, lint, CLAUDE.md, README.md, sensors
                 ▼
          commit README.md .rig/ .claude/ CLAUDE.md
                 ▼
          /rig:start "first feature" ─► /rig:plan ─► {{ /rig:approve <slug> }} ─► /rig:build ─► test ─► pr
```

1. **Init with the goal:** `/rig:init greenfield "a REST API in Node with Postgres"`. Init asks up to three questions (stack, deployment target, test framework), each with a recommended default. It scaffolds the smallest skeleton that builds, with one smoke test and `test`, `test-fast` and `lint` commands. Then it writes `CLAUDE.md`, a new `README.md`, `.rig/sensors.json` from the stack pack, and the baseline.
2. **Optional:** write `.rig/product/brief.md` from [`templates/brief.md`](templates/brief.md) (context, non-goals, architecture, constraints). `/rig:start` reads the brief and keeps each change inside its non-goals.
3. **Commit** `README.md`, `.rig/`, `.claude/` and `CLAUDE.md`.
4. **First change:** run `/rig:start "add user signup"`, then `/rig:plan`. Read `spec.md` and `plan.md` in `.rig/changes/<slug>/`, then type `/rig:approve <slug>` yourself.
5. **Build:** run `/rig:build`. It works test-first on `sdlc/<slug>` and continues through `/rig:test` and `/rig:pr`. Review the PR and `review.md` (the native review's findings), then merge.

### Path B: brownfield, one change at a time

```
 existing repo ──► /rig:init
                    │  3 Haiku scouts: stack and module map · real commands · conventions and gotchas
                    │  CLAUDE.md (≤ 120 lines; an existing one gets a proposed diff)
                    │  sensors from the stack pack, adjusted to the real commands
                    │  baseline: already-failing sensors → knownRed
                    │  README.md rig block (in place) · wiki.json proposal
                    ▼
             commit ─► (optional) /rig:wiki build --max-usd <N>
                    ▼
             /rig:start "fix: X" ─► plan ─► {{ approve }} ─► build ─► test ─► pr
```

1. **Init:** run `/rig:init`. Three parallel scouts map the stack and find the real build, test and lint commands and the repo's conventions. Init runs the fast test command once to make sure it works. It writes a `CLAUDE.md` of at most 120 lines; an existing CLAUDE.md gets a proposed diff, never an overwrite.
2. **Accept the sensors.** Init shows `.rig/sensors.json` with each command adjusted to what the scouts found, and writes it when you say yes. A command that cannot run (a missing tool) is left out and named, with how to enable it. Declare `contracts.files` if the repo has OpenAPI, AsyncAPI or other frozen specs.
3. **Accept the baseline.** Sensors that already fail go into `knownRed`, so rig never blocks on debt it did not create. Init reports the counts.
4. **README and wiki.** Init writes the rig block into the existing `README.md` between markers and leaves the rest of the file untouched. It proposes `.rig/wiki.json` and stops there. Edit the page list, then run `/rig:wiki build --max-usd <N>` if you want the code map.
5. **Commit** `README.md`, `.rig/`, `.claude/` and `CLAUDE.md`.
6. **Pick the first change by type.** A bug is `/rig:start "fix: ..."`, which starts with a failing test. A cleanup is a refactor, whose tests must pass on the base before and after. A one-liner is a chore.

### Path C: a sprint from a PRD (greenfield or brownfield)

```
 /rig:init (A or B first) ─► write brief.md + sprints/sprint-<N>/prd.md
     ▼
 /rig:chart <N>                            on branch rig/chart-<N>
     ▼
 architect, QA lead and product owner review the branch ─► {{ /rig:approve chart-<N> }} ─► merge
     ▼
 node .rig/bin/sdlc.ts ready  ─►  /rig:start .rig/product/sprints/sprint-<N>/intents/<slug>.md  (per engineer, in parallel)
```

1. **Init first.** `/rig:chart` stops if `.rig/sensors.json` is missing. For an empty repo, init greenfield with the stack and goal from the PRD.
2. **Write the inputs.** The product owner and BA write `.rig/product/brief.md` and `.rig/product/sprints/sprint-<N>/prd.md` from [`templates/prd-format.md`](templates/prd-format.md), giving each requirement an FR or NFR id.
3. **Chart.** The architect runs `/rig:chart <N>`, or runs it as a goal so Claude Code keeps going until every output exists. Only a person can set a goal, so rig prints the line to paste: `node .rig/bin/sdlc.ts chart goal <N> --print --prd docs/prd/sprint-<N>/prd.md` gives one `/goal …` line that runs the chart skill and is met only when `sdlc.ts chart goal <N>` ends with `chart-<N> goal: MET` in the conversation. That command lists each output with ✓ or ✗: the PRD, the requirements ledger, the coverage list, the intents, the architecture and ADRs, the design doc, the implementation plan, the build order, the test plan, the test cases, the test data, the holdout tests, no blocking check finding and every review finding confirmed, the approval page, and all of it committed on `rig/chart-<N>`. The goal never approves: `/rig:approve chart-<N>` stays yours. Either way, it runs to the end without a question (add `--ask` to be asked); what it decided for you is listed under "Proposed by the agent" in its summary and in `approval.md`, and a topic the PRD never covers stays `open` and blocks the approval until you answer it. The `architect` agent (Sonnet) writes the intents, each at most 2 engineer-days with `depends:` and a `prd:` list, plus `architecture.md` and the ADRs. Then `chart check <N>` runs with one fix round, and the result is committed on `rig/chart-<N>`.
4. **Test plan.** Chart also writes the plan, the cases and the data, each case traced to a requirement. After a PRD or intent change, the QA lead runs `/rig:testplan <N>` to redo it.
5. **Approve once.** After review, a person runs `/rig:approve chart-<N>`. The approval is refused while a blocking finding stands, and goes stale on any edit. Merge the branch.
6. **Build the intents.** `node .rig/bin/sdlc.ts ready` lists the intents whose dependencies have shipped. Each engineer runs `/rig:start .rig/product/sprints/sprint-<N>/intents/<slug>.md` in their own checkout. The intent's behaviours carry into `spec.md` with the same B-numbers, and from there the change follows path A or B.
7. **Close the sprint.** Run `node .rig/bin/sdlc.ts chart trace <N>`: it must end `parity: MET`, every requirement merged with a test or sensor behind it; read the `--all` list of source lines taken as context. Then run `/rig:wiki refresh --max-usd <N>` and `/rig:learn`, then apply the learn proposal in a PR.

### Path D: keep the harness learning

When a review finding or a waiver recurs, run `/rig:learn` (or `/rig:rule "<what recurs>"` for a single rule). Both only propose: a person applies every lesson and rule, and `sdlc.ts learn check` must then pass.

### Trusting the output

What lets you read evidence instead of every diff:

- **The commit gate has three modes.** Enforce is the default. `risk.gate: "observe"` in `.rig/sensors.json` (read from the trunk, so a branch cannot loosen it) logs what the gate would have blocked to `.rig/gates.jsonl` and lets the commit through, so you can review false positives before anyone is blocked; a broken config still blocks. `sdlc.ts off` switches it off.
- **Every commit says how it was verified.** The `commit-msg` hook adds `Rig-Verified: pass`, `observed-N-would-block` or `replay`, or `none` when no verdict matches the staged tree. A commit made with `--no-verify` carries no trailer, so `git log --grep` or a missing trailer finds the unverified ones. Re-run `hooks install` in a repo that installed the hooks before this existed.
- **Reliability checks fire from the diff.** A rule in `.rig/rules.json` with a `check` (and `paths`, and a `why` naming the incident) is listed by `sdlc.ts checklist` when the diff triggers it; `/rig:pr` hands the list to the code reviewer. `sdlc.ts learn prune` lists rules and checks that fired on none of the last N shipped changes, for a person to retire.
- **Flaky tests are fixed, not rerun.** The test-tamper sensor blocks `retryTimes`, `@flaky` and `retries: N`; `guides/testing.md` also asks for property tests on parsers and migrations and a differential test against the old code for a rewrite.
- **The review eval scores each stage.** `npm run eval` reports recall raw (named anywhere), final (under Findings) and verified (a Repro that fails), so a bug found and then lost shows.
- **Unattended runs with `/goal`.** Claude Code's `/goal` judges its condition only from what the transcript shows, so name an end state rig prints. For a sprint chart rig writes the line for you (`sdlc.ts chart goal <N> --print`, Path C step 3). For one change: `/goal node .rig/bin/sdlc.ts verify <slug> exits 0 and prints `verify.json: pass`, or stop after 20 turns`. `/goal` is a Stop hook like rig's own; both run each turn, and rig's Stop gate still stops after two failed rounds and writes `unresolved.json` for a person.

### Parallel work

Separate changes run side by side, each in its own checkout or worktree on its own `sdlc/<slug>` branch. That is how a team builds a sprint's ready intents in parallel.

## Team rollout

1. Onboard as above and commit; teammates need nothing else. Make `rig-check` a required check. Add CODEOWNERS entries for `.rig/**` and the workflows. Add `CLAUDE_CODE_OAUTH_TOKEN` (`claude setup-token`) or `ANTHROPIC_API_KEY` for CI review.
2. Read [SECURITY.md](SECURITY.md) before rollout. The hooks are guardrails; the boundary is CI plus branch protection, code-owner review and managed settings. A PR that adds or edits an `approval.json`, or adds waiver rows, fails `rig-check` until someone other than its author approves the head commit, or a listed self-approver passes the lead override (AI review plus an Environment approval).
3. For the platform team, `templates/managed-settings.json` and `templates/production-gate.sh` hold the playbook's managed settings and the production gate as a managed-only hook.

**The Opus advisor is off.** In the v0.3 trials, an Opus advisor on the main thread was the largest single cost, about a third of each run. The settings template turns it off with `"env": { "CLAUDE_CODE_DISABLE_ADVISOR_TOOL": "true" }`. Remove that line to opt back in. The template also sets `ENABLE_STOP_REVIEW=0`, so the security-guidance plugin does not run an Opus review on every Stop. The rule is one review per change, at `/rig:pr`.

## Cloud sessions

Long builds belong in a Claude Code cloud session (claude.ai/code or `claude --cloud`), which keeps running while your laptop sleeps. A standalone repo runs there as it is: `claude --cloud "/rig:build — continue through /rig:pr"`. The result comes back as a pushed branch or PR, and `--teleport` brings the session back to your machine. Approve the spec and plan locally and push before starting the cloud build, because `/rig:approve` has not been tried in a cloud session.

## What is in the box

| Part | Role |
|---|---|
| `skills/` (19) | The stages, run by the main thread (Sonnet). Only `/rig:init` and `/rig:learn` pin a model (Sonnet), because a model switch re-reads the whole conversation uncached. |
| `templates/architect-guide.md` | What the chart session follows when it writes a sprint's intents, architecture and ADRs itself (no architect agent since 2026-12-12). |
| `agents/evaluator.md` | Opus. Reviews each sprint chart in `/rig:chart`; a change's diff goes to the clean-context reviewer in `/rig:pr`. |
| `hooks/hooks.json` | Session start, prompt submit, post-edit and Stop guardrails, plus model recording. None runs on Bash, and all of them hold in `-p`. |
| `scripts/*.ts` | Zero-dependency Node with no build step. The main files: `sdlc` (the CLI), `core` (paths, change state, approvals), `model` (the pure diff, config and glob model), `registry` (sensors.json and policy), `sensors` (the pure sensors), `check` (one entry point for Stop, git hooks and CI), `hooks`, `verify`, `pr`, `chart` / `chartcheck`, `wiki` / `wikicite`, `learn*`, `vendor`, `githooks`. |
| `guides/` | Short per-area guides (contracts, engineering, testing). |
| `templates/` | Stack packs, `settings.json`, `rig-check.yml`, `REVIEW.md`, the brief, PRD, intent, architecture and test-plan formats, `readme-rig.md`, and the managed settings and production gate. |
| `eval/` | The eval runner: paired arms, hidden acceptance, dollars per accepted task. |

## Develop

Work on rig itself is routed by superpowers, not by rig; see [CLAUDE.md](CLAUDE.md).

```bash
npm run typecheck                            # scripts only (what CI runs)
npm test                                     # spec files, e2e unit tests, scripted e2e
npm run test:e2e:python                      # on demand: the end-to-end test of the harness (below); not part of npm test
claude plugin validate .claude-plugin/plugin.json
```

### End-to-end test of the harness (on demand)

`npm run test:e2e:python` (`tests/e2e/python-journey.mjs`) is the end-to-end test of the harness. Run it when you need it, for example after a change to a script, a stack pack, a hook or a template, and before a release. It is not part of `npm test` or CI: it needs `uv` and the network, and takes about 3 minutes. It costs no model usage.

It replays one recorded Python project (a FastAPI shopping cart) through every deterministic step of a person's run, with the real tools (ruff, mypy, pytest, mutmut), the repo's own git hooks and no remote:

- **Init:** a uv scaffold, `init --stack` (every sensor through `uv run`), a baseline with no known-red sensor, the hooks, the init commit.
- **Greenfield:** chart sprint 0, the approval (which merges `rig/chart-0` into `main`), then `add-item`, `get-item` and `list-items`, each from start through approve, failing tests, `tests-freeze`, code, verify (sensors, mutation score, hidden cases), pr and merge.
- **Brownfield:** chart sprint 1 (remove an item) on the built app, the approval, then `remove-item` through the same steps.

The artefacts a model would write (charts, specs, plans, tests, code) are fixtures in `tests/e2e/fixtures/python-journey/`, taken from a live run; the person's approvals are played by the script. So it proves the scripts, packs, hooks and gates work together on a real repo, and it does not exercise the skill text: a live model following the skills is `npm run e2e`.

```bash
npm run test:e2e:python              # prints PASS or FAIL per step and exits non-zero on a failure
npm run test:e2e:python -- --keep    # keep the sandbox after a pass (a failing run always keeps it and prints its path)
npm run test:e2e:python -- --out DIR # run in an empty directory of your choice
```

Its sandbox is a git repository of its own under `tests/e2e/out/python-journey/`, which is ignored.

### Live test of both loops (on demand, costs money)

`npm run test:e2e:live` (`tests/e2e/loops-live.mjs`) runs rig with the real model the way a person does, on the same Python project and the same two PRDs as the test above (`tests/e2e/fixtures/python-journey/scaffold/docs/prd/`):

| Field | Starts from | Outer loop (live) | Inner loop (live) |
|---|---|---|---|
| greenfield | an initialised uv scaffold | the sprint 0 PRD is charted | one intent is built from `/rig:start` to a PR |
| brownfield | the recorded app with sprint 0 built | the sprint 1 PRD is charted on that code | one intent is built from `/rig:start` to a PR |

The outer loop runs as a Claude Code `/goal` with the line `sdlc.ts chart goal <N> --print` gives; a stand-in then approves the chart; the inner loop uses the same driver as `npm run e2e`. It asserts what real runs tripped on: `chart goal <N>` is MET, the person was asked nothing, only `/rig:<name>` is named, at most 6 subagent launches and 8 review findings per chart, a chart changes no source file and stops unapproved on `rig/chart-<N>`, and the built change is in review, verifies and passes the whole suite.

```bash
npm run test:e2e:live                                         # both fields, both loops: up to $40 and about two hours
npm run test:e2e:live -- --fields greenfield --loops outer    # one chart: up to $8, about 20 minutes
npm run test:e2e:live -- --loops inner                        # builds from the recorded charts instead of live ones
```

Caps: `--cap-outer` (8) and `--cap-inner` (12) dollars per field; budgets: `--max-launches`, `--max-findings`, `--minutes-outer`. Repos, session transcripts and `summary.json` stay under `tests/e2e/out/loops-live/`. It also runs from the `eval` workflow's manual trigger (job `loops`). Needs uv, network and a signed-in `claude`.

### End-to-end acceptance test

`tests/e2e/` is the one integration test. It scaffolds a throwaway repo, installs the harness into it, and plays the person who approves. Its phases:

- **S0 install:** registry, vendored harness, git hooks, guides block.
- **S1 product brief.**
- **S2 greenfield change.**
- **S3 follow-on change,** with a stale-approval check and the contract stage.
- **S4 local deploy gate.**
- **S5 policy:** the same change under the continuous and the final policy.
- **S6 sprint chart:** charts a sprint, approves it and starts an intent.

S2 and S3 also pass a hidden HTTP acceptance test that imports no source.

The **journey e2e** (`npm run e2e`) replaces the manual check. In a throwaway Python repo it runs `/rig:init --quick`, `/rig:chart 1` on a greenfield PRD (Library Desk), approves, builds every intent, then charts, approves and builds a brownfield sprint 2 on that code. After each stage a Sonnet inspector reads the repository against a rubric (`tests/e2e/journey/rubrics/`) and a reviewer agent stands in for the person who approves. Open violations are written to `violations.md` in the run's output folder, rung and notified, and make the exit code non-zero; nothing is fixed automatically. Record your decision per violation id in `tests/e2e/journey/triage.json` (`fix`, `accept`, `wontfix`); an accepted or wontfix violation is still listed but no longer alerts, halts the run or fails it. `npm run eval:journey` runs it N times per arm and scores the verdicts.


```bash
npm run e2e              # live, under 20 minutes: builds one intent greenfield and one brownfield, each from a recorded approved-chart snapshot (Haiku acts, Sonnet inspects); costs money
npm run e2e:record       # NOT a test: the one-time, hour-plus run that records those snapshots (init, both charts, every build). Re-run only when rig's chart format changes
npm run e2e:scripted     # the same runner replaying recorded snapshots and verdicts, plus the scripted-only Node shop regression: $0; runs in npm test and CI
npm run test:e2e:unit    # the route runner, contract tool, stack probe, live driver accounting, eval tests
npm run test:e2e:stacks  # one tiny repo per stack pack; skips a missing toolchain
node tests/e2e/run.mjs --driver live --from J4 --out <kept out dir>   # resume the journey at a stage
```

### Evaluation

Each part of rig has an eval arm in `eval/`, and a part is cut when native covers it or its eval shows no lift after two passes. The metric is dollars per accepted task. Live evals cost money and a person runs them by hand; the one exception is the capped nightly paired gate on `main`. The dry runs replay fixtures at $0.

```bash
npm run eval:dry                                       # the main pipeline from fixtures: $0; runs in CI
npm run eval -- --arms all --runs 10 --cap-total 300   # rig arms against bare Haiku, Sonnet and Opus
npm run eval:chart                                     # chart quality against an answer key
npm run eval:wiki                                      # wiki accuracy and staleness against native Read/Grep
npm run eval:learn                                     # learning loop on against off
node eval/report.mjs eval/results/<date>.jsonl --out eval/results/<date>.md
```

#### Variants

`--variant` takes `hard` (B15–B19 on a built B1–B14 shop, five traps only running the code finds), `brownfield` (four tasks on a pinned upstream repo) or `ui` (an endpoint and a screen, two browser-checked traps); no flag runs the B1–B6 shop the dry pipeline replays. `links`, `rules`, `delta`, `pricing`, `contract` and `traps` were retired on 2026-12-13 because bare models passed them, so they could not show a lift; their results stay in `eval/results/`, and the first four live on as the base `hard` and `ui` start from and are scored against (47 checks a run).

```bash
# $0, safe to run any time: replays fixtures, a perfect run must score 47/47
node eval/run.mjs --dry --runs 1 --variant hard --arms sonnet-bare,sonnet-rig-on --out "$(mktemp -d)"

# LIVE, costs money (about $0.55 to $0.70 a run); the nightly gate (.github/workflows/eval.yml) runs exactly this against eval/baseline.json
node eval/run.mjs --variant hard --arms sonnet-bare,sonnet-rig-on --runs 3 --cap-run 4 --cap-total 15
```
