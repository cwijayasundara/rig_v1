# Verifying agent-written code: what rig has, and where formal methods fit next

Date: 2026-12-05. Builds on [Formal verification for rig](Formal%20verification%20for%20rig.md) (2026-11-29). Its P0 and P1 items were built
(`feat/intent-map-custody`). This report does not repeat that report. It adds three things: a full inventory of the verification techniques, the
lessons from four sources that report did not use, and a new ranked list. Nothing here was run. Findings about rig come from reading the source
on `docs/rig-factory-diagram` (413f778). Every claim was then checked adversarially by a separate Fable 5.2 pass against the code and the sources,
and the corrections are folded in (§6).

**Bottom line.** Rig already checks code at several levels. One of them, the intent map, is a formal tier modelled on PDD Kit. The weak point is no
longer the strength of the checkers. It is that rig still believes several oracles' own reports:

- the intent-map checker reports its own planted-bug results and evidence labels;
- red-proof passes if any one new test fails on base, for any reason;
- interrogate keeps any non-zero exit.

The highest-value step toward formal verification is for rig to produce that evidence itself: rig plants the bugs, using the mutation tool rather
than the agent; red must come from a failed assertion; and the adversary's findings must cite a real behaviour. A proof gate for TypeScript and Python
application code is still not practical.

## 1. What rig verifies today, grouped by what each check trusts

A *sensor* is an entry in the target repo's `.rig/sensors.json` (schema in `scripts/registry.ts:7-68`). There are two kinds:

- **Command sensors:** the exit code is the verdict, and a `ratchet` reads the last number printed.
- **Built-ins:** pure functions over the diff (`scripts/sensors.ts`).

Each sensor has a `cadence`: `edit` (PostToolUse on Write, Edit and MultiEdit), `turn` (Stop hook, capped at 2 blocks, `scripts/hooks.ts:187`),
`commit` or `push` (git hooks), or `ci` (which `sdlc verify` and the `rig-check` workflow use; CI reads the checker and its config from the base
branch). `blocks: false` or `knownRed` turns a block into a warning. The stack packs (`templates/stacks/*.json`) add lint (eslint, ruff,
golangci-lint, `clippy -D warnings`, checkstyle), types, unit, layers (depcruise, import-linter, go-arch-lint, cargo deny), a jscpd ratchet,
diff-scoped Semgrep, audit, `mutation-diff` (ci, blocking, now on in all packs including Python) and `mutation` (nightly, advisory).

The useful way to read the stack is by what each check takes as ground truth.

| Oracle the check trusts | Techniques (core file) | Blocks? | Weakest point |
|---|---|---|---|
| **Text of the diff** | test-tamper: skip/only, deleted tests, assertion-count drop, lowered thresholds, mutation-config edits (`sensors.ts:9-120`); suppressions without a reason; secrets; layering by import line; regex rules; size; harness-tamper | yes | Regex: a weakened expected value with the same assertion count passes |
| **Agent-written tests, held still** | test writer separate from the implementer; `tests-freeze` hashes (`testfreeze.ts`); red-proof on base (`check.ts:180-208`), with a "Weak red" notice in the PR body when base failed only on an import or collection error (`prbody.ts:44-59`); ran-nothing guard (`unit` only); traceability (`check.ts:218`, `sensors.ts:281`); `proof`: each behaviour named by a holdout case or approved journey step (`proof.ts`, default warn) | yes (proof: warn) | Red-proof passes when *any* new test fails on base, and the weak-red notice is advisory; traceability and proof are satisfied by a B-number written anywhere, even in a comment |
| **Agent-written tests, measured** | `mutation-diff` on changed lines, min score taken from the base (`mutscore.ts`) | yes (ci) | Changed lines only; the nightly full run never executes (§3) |
| **Hidden tests from a different agent** | holdout cases written at chart time, hidden by a PreToolUse guard, run from the base branch in CI (`holdout.ts`) | yes | Written by a model; the guard's matcher has no Bash (`hooks/hooks.json:95`) |
| **Base revision's behaviour** | differential run of the approved journey driver, base vs head (`appdiff.ts:111-125`) | yes | Only for intents that declare `replaces:`; sees only what the driver observes |
| **Real app, run by a person-approved driver** | journeys (`app.ts`, `templates/verify/lib.mjs`) | yes | The driver writes its own `ok: true` (`lib.mjs:65`, `app.ts:86`) |
| **Contract files** | examples vs OpenAPI status codes, then the project's run command (`contracts.ts:34-42`) | yes | Status codes only unless the project adds schema validation |
| **Clauses plus a frozen checker** | intent map: clauses one-way or both-ways, `formal-failed`, `vacuous` and `unmutated` from planted bugs, `formal-targets-diff`, `## Trusted` pins, evidence labels, an optional blocking `## Property command` (`property-failed`), map lock, checker freeze, weekly `intent-recheck` (`intentmap.ts`, `intentmapio.ts`) | yes (opt-in per change) | **The checker reports its own planted-bug results and its own evidence labels** (`intentmap.ts:172-176, 277-290`); the custody design calls this "the largest gap" |
| **Model judgment** | `/rig:pr` reviewer and security agents; CI `ai-review` (blocks on critical or high findings); evaluator agent (advisory); `interrogate` (opt-in: model findings kept only if the command fails on a clean HEAD checkout) | CI review: yes | Interrogate keeps any non-zero exit; `breaks` is only checked for being non-empty (`interrogate.ts:19-25`) |
| **A person** | approve, waive, autonomy, approved architecture layers, approved journeys, adjudication of surviving bugs (`SDLC_HUMAN=1`) | yes | An environment variable; CI and branch protection are the real boundary (DESIGN.md §8) |

No hook fires on Bash (`scripts/hooks.ts:2`). An edit made through the shell skips the edit-cadence sensors and the holdout guard until Stop,
commit or CI.

Only the intent map is formal in any sense, and only when the change opts in. Its reference checker (`eval/fixtures/intent-map/login/model.py:156`)
enumerates every input in a small fixed set and checks each clause against all of them. That is small-scope exhaustive model checking: sound within
the fixed set and silent beyond it. Property tests are either guidance (`guides/testing.md:21`, rule 13) or the intent map's opt-in property
command. No stack pack ships a property-testing library, a symbolic executor, a model checker, a prover, or an analysis that follows null values or
resources across function calls.

## 2. What the four sources add

**Anthropic, "Finding logic bugs without general-purpose bug oracles" (2 Dec 2026, after the last report).** The benchmark had 21 logic bugs from
SQLite, zstd, brotli and image-png. Counts are out of 21, invariant given / not given, for Claude Mythos 5:

| Method | Found |
|---|---|
| Fuzzing with LLM-written assertions | 1 / 0 |
| LLM-driven symbolic execution | 13 / 0 |
| Agentic review | 20 / 11 |
| Informal correctness proof, each claim the agent could not discharge turned into a concrete input | 21 / 8 |

With the invariant given, testing it is "not challenging"; forming it is the bottleneck. **Lesson for rig:** the intent map's `## Said` and
`## Decisions` put rig in the *informed* setting, because a person supplies the invariant. Here, plain agentic review and the proof method differ by
one bug in 21. So the gain is in agent reasoning against the stated invariants, not in symbolic tooling. Proof-guided briefing is not yet a measured
improvement over rig's existing reviewers. The post's benchmark oracle was the bug's own patch (known-good). Rig has no such reference for a new
feature; its base tree is a reference only for refactors and regressions.

**Anthropic, property-based testing across PyPI (Jan 2026).** An agent proposes properties from type hints, docstrings and call sites, writes
Hypothesis tests, then reflects on whether a failure is a real bug and whether a pass is trivial. In a sample of 50 reports, 56% were valid. Among
the reports a rubric scored highest, 86% were valid. One anecdote: a property wrapped in `try/except` passed until reflection removed the wrapper.
**Lesson:** a property is only evidence if it can fail. Rig's `mutation-diff` already measures that for properties in the unit suite.

**GitHub Next / MSR, PDD Kit (Nov 2026).** The intent map is already modelled on it: decisions resolved before coding, one bug planted for each
clause, a trusted boundary, and the PR as a receipt. The practice rig has not adopted is that **the verifier rejects each planted bug, not the
agent's own report**. (The page was only partly readable; the planted-bug detail comes from its later sections.)

**Meta, "Moving Fast with Software Verification" (Infer, Calcagno et al.).** Meta deployed formal verification without anyone writing specs:

- **Implicit spec:** no null dereference, no resource leak.
- **Compositional analysis:** pre/post summaries per procedure, so only changed functions and their callers are re-analysed.
- **Fast feedback:** a comment on each diff within about 10 minutes; a full nightly run (over 4 hours) refreshes the cache.
- **Bug hashing:** the same bug is recognised across diffs.

The paper's lesson is social as much as technical. Precision and speed earn developers' trust. Soundness is "with respect to a model" and does not
mean no bugs are missed. Start with the bug classes your crash data says matter. **Lesson:** rig has the slot for this pattern (a sensor that reports
only what the diff introduced, plus a nightly full run) and fills neither half. Its nightly cadence has no runner.

## 3. Weaknesses confirmed in the code

1. **Planted-bug results and evidence labels are self-reported.** `shipCore` parses `clauses`, `mutants` and `evidence` from the checker's last
   stdout line (`intentmap.ts:277-290`). `unmutated` and `vacuous` are judged on those rows alone (`172-176`). No code applies a patch. A checker
   that prints made-up rows passes.
2. **Red-proof works at suite level.** `proofOnBase` runs the unit command once with all new tests overlaid and blocks only on exit 0
   (`check.ts:203`). With five behaviours, one test that fails on base is enough. When that failure is only an import or collection error, the PR
   body says "Weak red" (`prbody.ts:55-57`), but nothing blocks.
3. **Traceability and proof are word matches.** A B-number in any changed test file, even in a comment, satisfies `missingBehaviours`
   (`sensors.ts:281`), and the fix text says so. `proof.ts` does the same for holdout cases and journey steps.
4. **Interrogate keeps any failure.** A finding is dismissed only for an empty `breaks`, a timeout, exit 0 on a clean HEAD checkout, or a failed
   optional regex. A reproduction that fails on a broken fixture counts as `reproduced`.
5. **Nightly sensors never run.** `check --at` accepts only `stop|commit|ship|ci` (`check.ts:421`), and nightly sensors run only at `nightly`
   (`registry.ts:259`). `rig-maintain.yml` runs `maintain` and `intent-recheck`, no sensors. This was already recorded (`docs/HISTORY.md:261`,
   "nightly cadence has no runner"). Every nightly sensor is `blocks: false`, so the loss is advisory: no whole-repo mutation score, ever.

## 4. Recommendations, ranked

All are deterministic and live inside rig's existing checks unless marked. Sizes are estimates.

| # | Change | Fixes | Size |
|---|---|---|---|
| F1 | **Rig plants the bugs, with the mutation tool.** After the code commit, at ship and CI, rig takes the changed lines the formal command reaches (`formal-targets-diff` already finds them). It asks the stack's mutation tool for mutants on those lines (`mutation-diff` already runs it), applies each in a scratch copy of the working tree, and reruns the formal command. Each formal clause must reject at least one mutant on its lines. A mutant that crashes the checker or times out counts as not rejected, never as "clause false". The checker's own `mutants` field is ignored for verdicts. | 1 (the half that is planted bugs) | M |
| F2 | **Tighten interrogate's judge.** `breaks` must name an existing B or C id from spec.md or the map. A reproduction whose output matches `prbody.ts`'s `COLLECTION` with no `ASSERTION` is dismissed as "fails to load, not a behaviour". Leave the base-tree rule out, because an incomplete bugfix fails on both base and head and is exactly what interrogate should catch. | 4 | S |
| F3 | **Properties that can fail** (previous P3; built 2026-12-05: guide rule 13, `suppress_health_check` needs a reason, opt-in `types-strict` ratchet in the node and python packs). Testing guide rule 13: each property names an input that exercises it, a one-line change that breaks it, and an expected value from the documented rule, never from the code. Add Hypothesis `suppress_health_check` and `@settings(...)` health-check overrides to the reason-required suppressions (`sensors.ts:40`). Fold in a down ratchet on strictness errors (`tsc` strict flags, `mypy --strict`) where a repo opts in. | PBT failure modes | S |
| F4 | **Red must be an assertion, for bugfixes.** Make the existing weak-red check blocking when `type: bugfix`: the code under test exists on base, so the new test's base failure must show an assertion, not only a load error. Not for features: a new feature's tests import symbols that do not exist on base yet, so a load error there is the expected red, and blocking it would stop nearly every feature. Do not select tests by name: B-ids may sit in comments, `pytest -k B1` also matches `B10`, and a filter that matches nothing exits 0 on `node --test` and `go test`. | 2 (partly), 3 (partly) | M |
| F5 | **Measure it** (previous P2, still not built). An eval arm with and without F1-F4 on tasks seeded with "only when" and "never" claims, scored by hidden checks: escaped defects and dollars. A person runs it. | keep-or-cut rule (`docs/GOAL.md`) | eval |
| F6 | **A runner for nightly.** Its own workflow, not `rig-maintain` (15-minute timeout, no dependency install, a write token). Install, `check --at nightly` with no diff, a long timeout, read-only token; results go to maintain proposals. This buys a whole-repo mutation score, and later the full half of an Infer-style analyser. | 5 | M |

Order: F1 → F2 → F3 → F4 → F5 → F6.

**Open design question for F1:** which mutants count for a clause. Taking them from the mutation tool on the clause's target lines stops the agent
from choosing easy ones. A mutant on a line that no clause covers says nothing, so it is reported and does not block. Settle this, and what happens
when trunk code moves under `intent-recheck`, in the design before building.

**Not recommended now.**
- *A proof gate, or bundling Verus, Dafny or Lean*: still no verifier for existing TypeScript or Python source.
- *LLM-written fuzz assertions or LLM-driven symbolic execution*: 0 of 21 bugs found without the invariant in the December post.
- *Proof-guided interrogation by default at risk tier 2*: it adds two agent launches per change against the recorded cap (`docs/HISTORY.md:388`).
  The informed gain over plain review is one bug in 21. Try it only as an F5 arm.
- *Infer-style analysers in the stack packs (Infer, NilAway)*: only on request from a stack's users, after F6 gives them a nightly half.
- *CrossHair or Quint* stay as checker recipes behind `## Formal command`, labelled `bounded`, not as dependencies.

Revisit proofs if a target repo has a small Rust core (Verus, Kani) or C/C++ fuzz targets (Theorem's OSS Verify), or if F5 shows that clause
checks catch defects that F3 and F4 miss.

## 5. Sources

- Anthropic, Finding logic bugs without general-purpose bug oracles: https://www.anthropic.com/research/finding-logic-bugs
- Anthropic, Property-based testing across the Python ecosystem: https://www.anthropic.com/research/property-based-testing
- Anthropic, LLMs are making formal software verification feasible at a much larger scale: https://www.anthropic.com/research/formal-verification
- GitHub Next, PDD Kit: https://githubnext.com/projects/pdd-kit/
- Calcagno et al., Moving Fast with Software Verification (Facebook): https://research.facebook.com/file/892640211665108/publication00124_download0001.pdf
- Previous report and notes: `reports/Formal verification for rig.md`, `research_notes/Formal verification for rig/`

## 6. Validation (Fable 5.2)

An adversarial Fable 5.2 pass checked each claim against the code and the sources.

**Confirmed:**
- self-reported planted bugs;
- suite-level red-proof;
- word-match traceability;
- interrogate's judge;
- nightly never running;
- the holdout guard having no Bash in its matcher;
- the journey driver writing its own `ok: true`;
- status-code-only contracts;
- Python `mutation-diff` now enabled;
- every source figure.

**Corrected from the first draft:**
- two line numbers;
- the existing weak-red notice;
- the intent map's property command;
- "types and Semgrep are the only static checks" (lint, `go vet`, layers and jscpd exist too);
- the claim that the agent found 20 of 21 (that was agentic review; the proof method found 21);
- the base-tree oracle claim;
- the `fit`/`drop` claim.

**Reworked recommendations:**
- **Rig plants the bugs:** mutants now come from the tool, not agent patches, which would be written by the party under check.
- **Per-test red by name filter:** dropped as unsound.
- **Proof-guided interrogation by default:** moved to an eval arm.
- **Nightly runner:** resized to M with its own workflow.
- **Infer-style analysers:** deferred.
- **Missed items added:** the `proof` sensor, the absence of any hook on Bash, and self-declared evidence labels.
