# Codebase review and recommendations

Audit baseline: `feat/r1-one-review` at `4b4fc14`. Scope: CLI, lifecycle and approvals, hooks, CI templates, installation and upgrades, tests, and evals.

**Recommendation:** Restore the test baseline, then fix what a passing check guarantees before simplifying the workflow further. Keep the deterministic sensors and base-branch policy: they are strengths worth preserving. A pass should identify the commit, files, and evidence actually checked.

## 1. Restore the test baseline

- Make `DreamSignal` and `citable` private if neither is intended as an interface. Both are currently used only in their defining files, and the [unused-export check](../../scripts/exports.spec.ts#L20) fails on them.
- Add a weakness tag for `sensor:types-strict` to the [ablation inventory](../../eval/ablation-tags.json). Its absence accounts for both observed [ablation test failures](../../eval/ablation.test.mjs#L13).
- Rework the [scripted walking-skeleton fixture](../../tests/e2e/phases/s2-greenfield.mjs#L11) so the OpenAPI document and examples land in the approved chart or base setup. Keep the [contract gate](../../scripts/plancheck.ts#L88) intact and retain a negative test for contract edits on implementation branches.

## 2. Make shipping and CI results trustworthy

| Priority | Finding | Recommendation |
|---|---|---|
| High | `pr` stages a selected set of files, but commits the entire index. Unrelated staged files can be shipped outside the draft secret scan's input. [PR implementation](../../scripts/pr.ts#L146) | Refuse unrelated staged entries or use an isolated index. Scan the exact candidate commit. Test that a failed push preserves the user's index and active change. |
| High | A passing AI review of an earlier PR head can be reused for a changed head, and that success can itself be reused. [Workflow](../../templates/rig-check.yml#L41) · [Existing test](../../scripts/workflows.spec.ts#L120) | Reuse a review only for the same PR and identical reviewed inputs, including the base. Re-review changed diffs; allow reuse on label-only events when the inputs are unchanged. |
| High | Git errors are suppressed and a failed diff can become an empty diff, making unavailable evidence look like no changes. [Git wrapper](../../scripts/core.ts#L79) · [Diff readers](../../scripts/diffs.ts#L68) | Distinguish empty output from failure. Fail explicitly at CI and ship time when the diff cannot be inspected. Test command failures and oversized output. |
| High | Human-only intent adjudications can clear a formal finding, but are absent from CI's independent-approval list. External branch protection can compensate; the check does not always enforce it. [Formal findings](../../scripts/intentmap.ts#L165) · [CI approval rows](../../scripts/check.ts#L253) | Require independent review for adjudication deltas regardless of risk-tier settings. Validate the record and bind the decision to the exact clause and mutant it covers. |
| Medium | Local verification can remain fresh when its base, waiver ledger, or expiry changes. The waiver-ledger case was confirmed locally; CI still recomputes its checks. [Tree stamp](../../scripts/stamp.ts#L12) · [Freshness check](../../scripts/lifecycle.ts#L119) | Fingerprint the base and relevant gate inputs, and expire the receipt when an applied waiver expires. Keep ignoring unrelated evidence churn. |
| Medium | A cross-platform upgrade can treat slash and backslash spellings of the same Windows template path as two files and schedule one for deletion. [Manifest generation](../../scripts/vendor.ts#L119) · [Upgrade application](../../scripts/upgrade.ts#L163) | Normalize manifest keys on read and write, including legacy keys. Test a Windows upgrade using a manifest created on Unix. |
| Medium | The Go unit sensor can reject successful multi-package output when one package says `[no test files]`. The mixed-output case was confirmed locally. [Zero-test detection](../../scripts/sensors.ts#L23) | Aggregate package results, preferably from structured runner output. Cover mixed and entirely empty suites. |

## 3. Repair the eval before using it to decide R1

The saved `hard` attempts show Sonnet acceptance moving from 2/3 to 1/3 and cost per accepted attempt from $10.40 to $13.88. Haiku stayed at 0/3. These are small historical comparisons, not paired runs, so they do not establish that R1 caused a regression or delivered an improvement. Do not use them alone to justify shipping the simplification. See the [R1 write-up](../superpowers/specs/2026-12-09-harness-unhobbling-design.md#L153).

1. Expose unresolved questions to the live driver before a missing `plan.md` can mask them. Allow scripted answers only for explicit fixture-authorized questions; preserve the human approval gate. See [the change driver](../../tests/e2e/lib/flow.mjs#L5) and [approval refusal](../../scripts/lifecycle.ts#L64).
2. Make the regression gate filter by variant, deduplicate attempts, and handle infrastructure failures explicitly. Encode the acceptance threshold as an exact fraction or count: the current `.67` threshold rejects 2/3 while printing “67%, below the baseline 67%.” See [the gate](../../eval/gate.mjs#L9) and [baseline](../../eval/baseline.json).
3. Separate unbuilt or unjudged work from genuinely escape-free runs. The current [report](../../eval/report.mjs#L24) can label incomplete work escape-free.
4. Run a paired comparison with the same task, model, and budget. Add a targeted fixture that measures whether the removed confirmation pass catches defects left after a fix, and report completion, cost per accepted attempt, and residual defects separately.

## Verification recorded during the audit

| Command | Result |
|---|---|
| `npm run typecheck`; `git diff --check HEAD` | Passed, exit 0. |
| `npm test` | Exit 1. Core: 2,053 passed, 1 failed. The unused-export check flagged `DreamSignal` and `citable`. |
| `npm run test:e2e:unit` | Exit 1. 372 passed, 2 failed, 2 skipped. Both failures came from the missing `sensor:types-strict` tag. |
| `npm run e2e:scripted` | Exit 1. The walking-skeleton fixture was blocked for changing contracts on an implementation branch. |
| `npm run test:e2e:parallel` | Passed, exit 0; 17/17 checks. |
| `npm run test:mod`; `npm run validate` | Both exited 0. Dashboard: 13/13 tests passed. Validation reported 22 dashboard fixture TypeScript warnings. |

No paid model evals or live GitHub workflows were run. Suggested delivery order: one small PR for the test repairs, one for shipping and CI integrity, then a separate eval change before any new paid comparison.
