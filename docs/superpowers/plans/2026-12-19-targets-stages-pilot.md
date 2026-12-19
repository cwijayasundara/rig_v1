# Targets, stage waits and pilot verdict Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (CLAUDE.md: inline, no review agents). Steps use checkbox syntax.

**Goal:** `sdlc targets`, `sdlc report --stages` and `sdlc report --pilot`: a saved speed/quality baseline, the longest-wait stage, and the article's four-way pilot verdict.

**Architecture:** New pure module `scripts/stages.ts` (stage timing, bottleneck pick, verdict, targets file read/write, `cmdTargets`); `report.ts` gains two flags that call it; `sdlc.ts` registers `targets`. Human-only writes copy `autonomy.ts` (`SDLC_HUMAN=1`, `ownerOrFail`).

**Tech Stack:** TypeScript run by node (strip types), `node:test`, zero dependencies.

**Spec:** docs/superpowers/specs/2026-12-19-targets-stages-pilot-design.md

## Global Constraints
- Zero dependencies; no model call; network only with `--github` (reuse `humanTime`, `ciTime`).
- `sdlc report` output is byte-identical without `--stages`/`--pilot`.
- Unmeasurable stages print `unavailable: <what holds it>`, never 0.
- Verification: `npm run typecheck` and `npm run test:changed` only (no `npm test`, e2e or eval).

## Review Focus
- Fewer than 5 changes in the window: verdict `too-few`, never a branch.
- No `targets.json` or no baseline: `--pilot` says what to run (`targets set`, `targets baseline`), exit 0.
- A change with no `approval.json` or approval before first commit: skipped from that stage, not negative hours.
- Empty history (no merges): `--stages` prints all stages unavailable and no bottleneck.
- Malformed `targets.json`: read as absent, with a note.

---

### Task 1: stages.ts pure core and its spec

**Files:**
- Create: `scripts/stages.ts`, `scripts/stages.spec.ts`

**Interfaces:**
- Produces: `type StageRow = { slug: string; first: string | null; approvedAt: string | null; mergedAt: string }` (ISO strings);
  `type StageWait = { stage: string; median: number | null; of: number; unavailable?: string }`;
  `stageWaits(rows: StageRow[]): StageWait[]` (stages `plan and design` = first to approvedAt, `build, test and review` = approvedAt to mergedAt, then three unavailable stages: `request to requirements`, `merged to live`, `detected to fixed`);
  `bottleneck(waits: StageWait[]): StageWait | null` (largest non-null median; null when none);
  `speedMedian(rows: StageRow[]): { median: number; of: number } | null` (first to mergedAt, hours);
  `type Targets = { owner?: string; stageOwners?: Record<string, string>; speed: { target: number }; quality: { ceiling: number }; baseline?: { at: string; since: string | null; n: number; speedMedian: number; revertRate: number } }`;
  `type Window = { n: number; speedMedian: number; revertRate: number }`;
  `type Verdict = 'expand' | 'add-tests' | 'recheck-bottleneck' | 'back-to-shadow' | 'too-few'`;
  `pilotVerdict(t: Targets, w: Window, minN = 5): { verdict: Verdict; why: string }`.

- [ ] **Step 1: Write the failing spec** `scripts/stages.spec.ts` with tests: `stageWaits medians from a fixture and skips rows with a missing or earlier-than-first approval`; `stageWaits lists three stages as unavailable with a reason, never zero`; `bottleneck names the largest median and is null when nothing is measured`; `pilotVerdict returns each of the four verdicts` (fast = w.speedMedian <= t.speed.target; clean = w.revertRate <= baseline.revertRate && w.revertRate <= t.quality.ceiling; fast+clean expand, fast only add-tests, clean only recheck-bottleneck, neither back-to-shadow); `pilotVerdict says too-few under 5 changes`.
- [ ] **Step 2:** Run `node --test scripts/stages.spec.ts`; expected FAIL (module missing).
- [ ] **Step 3:** Implement the functions above in `scripts/stages.ts`; medians via the same definition as `report.ts` (export `median` from report.ts or copy the 1-line helper into stages.ts and note why).
- [ ] **Step 4:** Run the spec; expected PASS.

### Task 2: targets file, `sdlc targets`, git-backed rows

**Files:**
- Modify: `scripts/stages.ts` (add), `scripts/sdlc.ts` (import + register `targets: cmdTargets` beside `report`, line ~472), `scripts/stages.spec.ts`

**Interfaces:**
- Consumes: Task 1 types; `changeHistory(root)` from `./reverts.ts`; `ownerOrFail`, `skillRef`, `writeAtomic`, `readJson`, `out`, `fail`, `gitIn` from `./core.ts`.
- Produces: `stageRows(root: string, since: string | null): StageRow[]` (first = first commit touching `.rig/changes/<slug>`, approvedAt = `approval.json` `at`, mergedAt = `git log -1 --format=%cI <merge sha>`); `windowOf(root: string, days: number, now?: number): Window` (merges in the last `days` days; revertRate = reverted / n); `readTargets(root: string): { targets: Targets | null; malformed: boolean }`; `cmdTargets(args: Args): void` with `set --speed <hours> --revert-rate <pct> [--owner <name>]`, `baseline [--since <date>]` (both refuse without `SDLC_HUMAN=1`; baseline refuses before `set`; both record `ownerOrFail`), and `show [--json]` (read-only).

- [ ] **Step 1: Failing tests** (reuse the `ship()` fixture shape from `report.spec.ts`): `targets set and baseline refuse without SDLC_HUMAN=1`; `baseline before set fails with a message naming targets set`; `set then baseline writes .rig/targets.json with speedMedian and revertRate of the fixture`; `show prints the targets and exits 0 with no file`; `a malformed targets.json reads as absent`.
- [ ] **Step 2:** Run; expected FAIL.
- [ ] **Step 3:** Implement; stored `quality.ceiling` is a fraction (pct / 100); file written with `writeAtomic`.
- [ ] **Step 4:** Run the spec; expected PASS.

### Task 3: report flags

**Files:**
- Modify: `scripts/report.ts` (`cmdReport`, ~line 197), `scripts/report.spec.ts`

**Interfaces:**
- Consumes: `stageRows`, `stageWaits`, `bottleneck`, `windowOf`, `readTargets`, `pilotVerdict`.
- Produces: `report --stages [--since <d>] [--github] [--json]` prints one line per stage (`<stage>  median <h>h of <n>` or `unavailable: <holder>`), the `--github` review-wait and CI rows when readable, then `bottleneck: <stage> (<h>h median), owner: <name or "no owner set">`; `report --pilot [--days 30] [--json]` prints window numbers, baseline numbers and `verdict: <verdict> (<why>)`, or the two commands to run when targets or baseline are absent. With either flag only these sections print; without them output is unchanged.

- [ ] **Step 1: Failing tests** in `report.spec.ts`: `--stages names the longest wait and lists unavailable stages`; `--pilot without targets names targets set and baseline, exit 0`; `--pilot prints the verdict line`; `report without flags is unchanged` (existing assertions stay green).
- [ ] **Step 2:** Run `node --test scripts/report.spec.ts`; expected the new tests FAIL.
- [ ] **Step 3:** Wire the flags into `cmdReport` before the existing output; no change to `buildReport`.
- [ ] **Step 4:** Run `npm run typecheck` (no errors) then `npm run test:changed`; quote the output.
- [ ] **Step 5:** Docs: one row each in README's command list (`targets`, `report --stages|--pilot`) and a CHANGELOG line. Commit only if the person asks.
