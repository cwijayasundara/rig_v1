# Evaluation: "Uber measures cost; add proof of quality"

Independent check of `reports/Uber software factory gap analysis.md` against the repo at 71538cf and the live pages, 2026-11-29.
Nothing was implemented; no test or eval was run. Read-only commands only (`grep`, `git log`, `gh run list/view`, `node eval/ablate.mjs --list`, web fetches).

## Verdict in short

The report's repo claims are accurate: every headline claim I checked is confirmed at file:line. Its external numbers hold, with a few
figures that exist only in the Uber post's images and cannot be confirmed from text. Its weaknesses are in what it did not look at and in ranking:

1. **It missed that the nightly gate is not running at all.** `gh run list --workflow eval.yml`: every scheduled run fails in 3 s with
   "The job was not started because your account is locked due to a billing issue". Last success 2026-10-31; 28 failures in the last 60 runs;
   `ci.yml` fails the same way on every push to main (three merges today). Repointing a gate that does not start changes nothing. This outranks the report's rank 1.
2. Rank 3 (repair dream) is over-ranked and probably the wrong fix: the template is installed by nothing and, as written, cannot open a PR in CI.
3. Ranks 6 and 7 conflict with rig's own stated scope / native-first rule; rank 5's headline lever (subagent model) is not measurable with the current runner and is near zero in rig-on.
4. Rank 2 says "finish" W5; both variants are already implemented and only need a paid run.

## 1. Repo claims, file:line

| Claim | Verdict | Evidence |
|---|---|---|
| Nightly runs `haiku-bare,haiku-rig` on `links` | CONFIRMED | `.github/workflows/eval.yml:43,46` |
| `haiku-rig` is a rig-start arm (no `on`) | CONFIRMED | `eval/arms.mjs:5` (no `on`), `:18-20` (on arms), `eval/run.mjs:65` (`mode: arm.on ? 'on' : 'start'`) |
| Baseline covers only those two arms | CONFIRMED | `eval/baseline.json:2-5`; `eval/gate.mjs:20` lists any other arm as "not enforced" |
| rig-on is the shipped default, rig-start frozen, default model Sonnet | CONFIRMED | `docs/GOAL.md:10-12`. So the nightly mismatches on mode **and** model (Haiku), and still runs a bare arm that `GOAL.md:16` says no wave depends on. `GOAL.md:78-79` still documents the links arms as the design: stale by decision, not an accident |
| Ablation hard-wired to the same base arm | CONFIRMED | `eval/ablate.mjs:35` (`ARMS.find(a => a.id === 'haiku-rig')`); `--model` changes the model, never the mode (`:36`) |
| `eval/ablation.json` empty | CONFIRMED | file is `[]`, untouched since ffbb74e; `node eval/ablate.mjs --list` prints "untested" for every ablatable component |
| Nightly gate is a working regression gate for anything | WRONG (unstated assumption) | Not started since the billing lock; last green 2026-10-31 |
| Dream: daily, no opt-in variable | CONFIRMED | `templates/rig-dream.yml:2-5`, no `if: vars.*`; contrast `templates/rig-maintain.yml:25` |
| Dream: no concurrency group, no open-PR check | CONFIRMED | `rig-dream.yml` whole file (27 lines); contrast `rig-maintain.yml:20,42`; `scripts/dream.ts:59-66` never lists PRs. Breaks `GOAL.md:106-114` (five questions, a source files an item once) |
| Seven-day window is by mtime, reset by a fresh checkout | CONFIRMED | `scripts/dream.ts:11,17` (`statSync(rev).mtimeMs < cutoff`); `review.md` is committed (not in `GITIGNORED`, `scripts/core.ts:248-250`), so every review is admitted on every run |
| `unresolved.json` gitignored, so absent in CI | CONFIRMED | `scripts/core.ts:249`, `.gitignore:8`; `dream.ts:22-23` |
| No git identity; commit result ignored | CONFIRMED | `rig-dream.yml` has no `git config` (contrast `rig-maintain.yml:68-69`); `dream.ts:63` discards the result of `git()` which returns null on failure (`core.ts:80-88`) |
| Vendoring does not install the dream workflow | CONFIRMED | `scripts/vendor.ts:360` lists rig-check, rig-maintain, rig-approved, REVIEW.md only; `CHANGELOG.md:5` says "a repo that copied the template" |
| Dream edits CLAUDE.md and rules with no replay | CONFIRMED | `dream.ts:38,54-62`; `learn` requires a replay (`scripts/learn.ts:53-54`) |
| Spend ledgers, tiers, budgets, caps declined | CONFIRMED | `docs/GOAL.md:135` |
| "No new gate until an eval shows rig-on letting a defect through" | CONFIRMED | `docs/GOAL.md:11-12` |
| Rung 3 unattended tier-0 merge vs "auto-approval" non-goal | CONFIRMED tension | `scripts/autonomy.ts:1-2`, `SECURITY.md:9` vs `GOAL.md:136` |
| Two Stop blocks, five launches | CONFIRMED | `scripts/hooks.ts:187`, `scripts/agents.ts:7,50` |
| Main and default subagent both Sonnet; 200K compaction | CONFIRMED | `templates/settings.json:6,7,87` |
| `CLAUDE_CODE_SUBAGENT_MODEL` does not override an agent's own `model` or the launch parameter | CONFIRMED | Live docs order: launch parameter, frontmatter, env var, main model. `experimental.cacheTtl` also confirmed (v2.1.248+) |
| Init pins Explore to Haiku | CONFIRMED | `skills/init/SKILL.md:27` |
| `sdlc report`: launches, tokens, minutes; reverts by tier; no dollars | CONFIRMED | `scripts/report.ts:20-21,29,91-93,110,165` |
| Cost per accepted task in evals only | CONFIRMED | `eval/gate.mjs:18,23` |
| Sandbox/egress only in managed template | CONFIRMED | `templates/managed-settings.json:32-36`; none in `templates/settings.json` |
| `unmapped` review category; Opus CI reviews | CONFIRMED | `templates/review-brief.md:10,12,22`; `templates/rig-check.yml:70,83` |
| rig-on 6/6, $0.73 / $0.30 vs $4.89 / $2.87 | CONFIRMED | `docs/proposals/2026-11-14-implementation-order.md:113-116`; rows in `eval/results/2026-11-14-{hard,brownfield}-rig.jsonl` |
| "about 3x plain Haiku" | CONFIRMED | `README.md:61` |
| No result file after 14 November | CONFIRMED | newest in `eval/results/` is 2026-11-14 |
| W5 must be "finished" | PARTLY | `eval/variants/knex.mjs` and `ui.mjs` both exist (ui: 6a3f0f2, 2026-11-17). `implementation-order.md:45` ("U0 not implemented") is stale and the report inherited it. W5 needs a paid run, not a build |
| OTel dashboards previously ruled out of scope | CONFIRMED | `docs/HISTORY.md:355` |

Extra defects the report did not state:

- **Dream cannot open a PR in CI as written.** With no identity the commit at `dream.ts:63` fails silently; `:64` then pushes a branch identical to the base;
  `gh pr create` (`:66`) fails with no commits and prints "open PR manually". So the real failure mode is a daily Sonnet call (up to 15 turns over every committed review)
  plus one stray `rig/dream-<date>` branch a day, not duplicate PRs. The report's success measure "no duplicate PRs" tests a failure that cannot occur yet.
- The eval runner pins subagents to the arm's model (`eval/run.mjs:62-64`), so the shipped `CLAUDE_CODE_SUBAGENT_MODEL` is never what an eval measures.
  All six rig-on rows on 2026-11-14 show Sonnet-only spend. A "subagent model" ablation needs a runner change first, and the lever is near zero for the measured default.
- Eval rows record `inputTokens`, `outputTokens`, `usd`, `models`, but no cache-read/cache-write split and no turn count (row keys in the 11-14 files; no `cache` field in `eval/run.mjs`).
  rig-on on `hard` used 1.2-1.6M input tokens for about $0.70, so cost is dominated by cached re-reads, yet nothing in the row lets a compaction or cache-TTL ablation be interpreted.
- Stale docs that will mislead the next reader: `implementation-order.md:45`, `HISTORY.md:355` ("baseline.json still empty"), `GOAL.md:78-79`.

## 2. External numbers and quotes (live pages, fetched 2026-11-29)

| Claim | Verdict | Note |
|---|---|---|
| Uber: >70% of PRs attributed to agents; attribution undefined | CONFIRMED | "More than 70% of pull requests are attributed to local or cloud agents"; no definition on the page |
| Uber: -34% per 1,000 requests, -52% per session from June peak, model held constant | CONFIRMED | "down almost 34% from its peak ... down 52% from its June peak"; Figure 2 caption "model held constant" |
| Six-term cost equation | CONFIRMED (figure only) | Appears in Figure 4 / alt text, not body text |
| Subagent default "most impactful"; Medium effort; 400K compaction; 1-hour cache; alerts 50/80/100% | CONFIRMED | All quoted on the page. The post names no subagent model |
| Spend "stabilised", not reduced | CONFIRMED | "has relatively stabilized since April" |
| Revert rate / MTTR named, no values | CONFIRMED | One table bullet: "Quality signal (revert rate, F1, MTTR)". "Time-to-recovery" is the report's expansion |
| Four layers with Minion, Fawkes etc. | UNVERIFIABLE FROM TEXT | "Four layers" is in the text; the names "Minion" and "Fawkes" appear nowhere in the page text, captions or alt text. They come from Figure 3's image (and the talk). Label as figure-read |
| uReview F1 0.50 vs 0.483 | UNVERIFIABLE FROM TEXT | No F1 value is printed anywhere; Figure 5 is a scatter plot. The numbers are read off a chart. The conclusion (no case count, likely noise) stands and is if anything stronger; the report should say "read from the figure" |
| 20-fold spend growth | The report labels it an estimate; keep it out of any summary |
| $1,500 cap "from June", "seen only through search summaries" | PARTLY | TechCrunch (2 June 2026) is fetchable and says "a monthly $1,500 cap per employee and per agentic coding tool", citing Bloomberg, "recently instituted"; no start date. The August post says nudges "to avoid imposing strict caps": an unexplained conflict the report should state in the body |
| COO: link from "token use" to shipped features not established | PARTLY | Gizmodo, 26 May 2026: the link "is not there yet", about AI-tool productivity and shipped features; the article does not say tokens |
| Review wait 3 h (2024) to 9 h (2026); humans approve; auto-approval future; corrective signal | CONFIRMED | ai.engineer talk page; note it is a summary of a talk, not a transcript |
| Compression: -38.4% tokens, billed cost up; cost per successful task | CONFIRMED | arXiv 2607.12161: billed cost +6.8% |
| TurnCost: 600 trajectories; delegation raised cost in half the settings | CONFIRMED | arXiv 2610.15093. It is a re-scoring model with a predicted boundary, not a field A/B; "half" is of a small set of settings |
| METR: about 24 points | CONFIRMED | 24.2 points (SE 2.7), 296 PRs, 4 maintainers, 3 repos. "Small study" is fair |
| Meta RADAR: reverts about 1/3, incidents about 1/50, observational | CONFIRMED | Fractions garbled in the HTML rendering but read as stated; "not a causal estimate" |
| 182 repos; 4.0% vs 2.7% at 180 days; survive longer | PARTLY | Numbers confirmed. "Survived longer" is raw (75.8% vs 65.6%); adjusted hazard ratio 1.11, CI 0.85-1.45, not significant |
| Spotify judge vetoes about a quarter; no evals | CONFIRMED | Both quoted |
| Four LLM judges barely above chance | CONFIRMED, thin | Fleiss kappa 0.0696 on 36 items from 18 trajectories. Too small to carry "Strong" evidence in the Uber table row 5 |
| Context files: no general gain, +20% cost | CONFIRMED | arXiv 2602.11988 abstract |
| Anthropic PR approval launch: "no accuracy data published" | PARTLY | TechCrunch 23 Nov 2026 is silent on accuracy; the claim is an absence in one article, not a finding |
| Uber skills post: scripts, bounded returns, per-skill cost, ablation, friction reports | CONFIRMED | -32%, -46%, 87% blind wins, thousands of "papercut" reports |

Not checked: SpecBench, RRSI, Stripe, the uReview and security posts, the factory talk.

## 3. The recommendations

### rig table

| Report rank | Assessment |
|---|---|
| 1 Repoint gate and ablation at sonnet-rig-on | Right direction, wrong first step. (a) The gate does not run (billing lock). (b) At n=3 with `minAcceptedRate 0.67`, a fall from 3/3 to 2/3 passes; on tasks rig-on already saturates the acceptance gate has almost no power, so in practice it would be a cost gate. The report's own success test (remove a guard, gate goes red) is the right check and should be a precondition, not a measure. (c) A nightly paid run is not needed for a harness that changes a few times a week; on-demand per release fits "a person starts paid runs" |
| 2 Finish W5 | Correct priority, mis-described: run the two existing variants. This is the item `GOAL.md:11` makes every other feature decision wait on, so it should rank above everything except getting CI back |
| 3 Repair dream and gate its proposals | Over-ranked and over-engineered. Zero installed exposure, cannot open a PR, and it duplicates `/rig:learn` while skipping its replay and "a person applies every change". Under GOAL rule 4 the thin answer is cut it or reduce it to a trigger for `learn mine`, not add opt-in, concurrency, PR checks, replay and caps to a second learning loop. The context-file study cited supports capping, and equally supports cutting |
| 4 Post-merge durability in `sdlc report` | Unsupported for rig's scale. Reverts by tier already exist (`report.ts:91-93`). "Later fix on the same lines" is an SZZ-style heuristic the report admits can mislead; on repos with tens of merges it yields noise. No eval escape asks for it. Demote |
| 5 Ablate subagent model, effort, compaction | Half valid. Subagent model: not measurable (`run.mjs:64`) and irrelevant to rig-on's Sonnet-only spend. Effort and compaction: plausible, but uninterpretable until rows record cache and turn data |
| 6 Document telemetry export | Conflicts with `HISTORY.md:355` (the report says so itself). Drop from the ranked list; it is a question for the owner, not a recommendation |
| 7 CI-failure fix run | Conflicts with native first (`GOAL.md:35-37`). rig already hands the PR to the native steward (`scripts/vendor.ts:358`), and the vendor's PR steward now does exactly this (TechCrunch, 23 Nov). Evidence cited is "vendor reports". Drop |

The "leave alone" table is sound. One correction: it presents `--max-budget-usd` as a reopened non-goal, but a per-run flag on the three unattended `claude -p` calls
(`rig-check.yml:70,83`, `dream.ts:54`) is a native setting, which `GOAL.md:135` explicitly leaves to settings. It is not a ledger. That is a cheap omission, not a scope breach.

### Uber table

Rows 1, 2 and 5 are supported. Row 3 (checks the builder cannot read) is ranked third on evidence the report itself calls "no outcome data"; it reads like rig's design projected onto Uber. Row 7 rests on one preprint. Row 5 is labelled "Strong" on a 36-item study. Row 2 is "High effort" and Uber already has it as a stated direction, so the addition is the shadow-mode backtest, not the policy.

### Missing

- CI and nightly are dead (above).
- Cache-read share and turns per accepted run in eval rows: the one piece of Uber's cost equation that is cheap, eval-only and not a ledger. `DESIGN.md:11` says 57% of this repo's spend was cache reads of long contexts.
- Agent-filed friction reports ("papercuts") from the Uber skills post are named as portable in the report and then never recommended. For rig they fit the existing intent inbox (`.rig/intent/`, `GOAL.md:118` triage) at near zero code. Worth one line as a candidate, behind the eval work.
- The mismatch is on model as well as mode; the report says only mode.

## My ranking

### rig, top 5

| # | Do | Cheapest experiment that would falsify it |
|---|---|---|
| 1 | Clear the GitHub billing lock so `ci.yml` and `eval.yml` start; until then treat every "CI checks this" claim as unverified | `gh run list --workflow ci.yml -L 1` after the next push. If it is green without any action, I am wrong (transient). $0 |
| 2 | Run W5 as it stands: `sonnet-rig-on` on `knex` and `ui`, 3 runs each (about $10, person-started) | If no trap escapes on both variants, the claim "rig-on needs harder evals before any feature" is spent: by `implementation-order.md:64` rig-on is production ready and ranks 3-5 below lose most of their value |
| 3 | Repoint gate and ablation at `sonnet-rig-on` on `hard` + `brownfield`, run on demand per release, and first prove the gate can fail | One canary: disable one guard that the 11-14 runs relied on (the refund-rule path) and run 3 times (about $3). If the gate stays green, a gate at n=3 on these tasks is decoration and should be replaced by the W5 variants or a cost-only gate |
| 4 | Add cache-read, cache-write and turn counts to eval rows; then, and only then, ablate effort and compaction window | $0 first: recompute the cache-read share from the stored `trace` of the six rig-on rows. If cached reads are under about a third of cost, compaction and TTL ablations cannot pay and should be dropped |
| 5 | Cut the dream workflow or fold it into `learn` (one loop, with replay and a person applying), instead of repairing it | `sdlc dream --dry` in a fresh clone of a target repo whose reviews are older than seven days ($0). If it reports no findings, the mtime defect is not real and my case weakens. Also ask whether any repo has copied the template; if one has and wants it, repair beats cut |

Add `--max-budget-usd` to the unattended `claude -p` calls as a rider on whichever of these touches those lines; it does not need a rank.

### Uber, top 3

| # | Do | Cheapest experiment that would falsify it |
|---|---|---|
| 1 | Ship each cost default with a paired quality result, starting with the cheaper subagent default, the lever Uber calls most impactful | A two-week randomised holdback: 5% of engineers keep the stronger subagent. Compare revert rate and cost per merged PR. Non-inferior quality at lower cost per merged PR falsifies the concern and costs Uber only the holdback's extra spend |
| 2 | Publish the uReview benchmark's case count and intervals; calibrate with seeded defects | Bootstrap intervals on the existing benchmark, no new data. If 0.50 vs 0.483 separate, the "within noise" objection is wrong; if they overlap, "improved F1" becomes "no worse at a fifth of the cost", which is still a good result |
| 3 | Attack the 3 h to 9 h review wait with a risk-tiered merge policy run first in shadow mode | Backtest last quarter: among PRs the policy would have auto-approved, compare revert and incident rates with the human-reviewed rest. If the eligible set is under about 10% of PRs or its revert rate is not lower, the policy does not relieve the queue safely and should not ship |

## What would change this evaluation

- If the billing lock is days old and intentional (cost control), rank 1 becomes "say so in GOAL.md and stop calling the eval nightly".
- Figure-read values (Minion, Fawkes, F1 0.50 / 0.483) may be exactly right; I could not see the images. They need a "from the figure" label, not removal.
- I did not run `dream`, the gate or any eval; the dream PR failure chain is from reading `dream.ts:61-67` and the standard behaviour of `git commit` without an identity on a hosted runner.
