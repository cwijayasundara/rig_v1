# Targets, stage waits and the pilot verdict (slice 1 of the AI-native SDLC path)

Date: 2026-12-19. Size: a small change (one new script with its spec, thin wiring in `report.ts` and `sdlc.ts`).
Source: "The path to an AI-native SDLC: where and how to start" (Claude.com, 2026-12-17), Steps 1 to 3.

## Intent and why
The article's core loop is: agree one speed number and one quality number, find the stage where work waits longest, fix it, then compare to the baseline. rig reports many measures but never picks a pair, never saves a baseline, never names the longest wait, and the pilot decision (the 30-day speed-vs-reverts grid) exists only as prose. This slice adds exactly those three things, from git and change records alone: free, deterministic, no model.

## Goals
- G1 A person records the targets and a baseline: speed = median hours from a change's first commit to its merge; quality = revert rate (reverted merges / merged changes, the article's definition). Stored in `.rig/targets.json`.
- G2 `sdlc report --stages` prints a per-stage wait table and names the one stage with the longest median wait.
- G3 `sdlc report --pilot [--days 30]` compares the window to the baseline and prints one of the article's four verdicts: expand / add tests for missed bugs / recheck the bottleneck / back to shadow mode.

## Non-goals
- No tracker, Jira, incident or deployment-log reader. Stages git cannot see (request to requirements, merged to live, detected to fixed) print "unavailable: <what holds it>", never a guess.
- No per-stage Crawl/Walk/Run levels (slice 2), no telemetry export, no change to the autonomy rung, no change to tiers.
- No new model call and no network without `--github` (the GitHub stages reuse the existing `humanTime` and `ciTime`).

## Anti-goals
- A guessed number presented as measured. A model setting its own targets or baseline. A PR count presented as a result (report.ts already refuses this).

## Constraints
- Targets and baseline are a person's decision: write them only through a command a model cannot run, the way `autonomy.ts` keeps the rung human-only (the builder follows that pattern).
- Rules from CLAUDE.md and memory: unit specs that fail without the change, `npm run test:changed` only, no review agents, no e2e or eval runs.
- Must work on repos with few merges: under 5 measured changes the verdict says "too few changes to judge" instead of a branch.

## Approaches considered
1. **New pure module `scripts/stages.ts` plus thin wiring (picked).** Stage timing, bottleneck pick and the verdict are pure functions over rows already built by `report.ts` (`changeHistory`, `approval.json`, first-commit date). Specs call them directly with fixtures. Trade-off: one more file.
2. Grow `report.ts` (242 lines) in place. Fewer files, but the report file already mixes five concerns and these functions are easier to spec alone.
3. A skill that asks Claude to compute it from `gh` output. No code, but not deterministic or testable, and it spends model money on arithmetic.

## Design (the how I decided, as my calls)
Stages measured from git and records (medians, hours, with n):
| Stage | From | To | Source |
|---|---|---|---|
| Plan and design | first commit on the change record | person approval (`approval.json` `at`) | git + record (already in `hoursToApproval`) |
| Build, test and review | approval | merge commit date | `changeHistory` |
| Review wait (`--github`) | PR opened | first human review | existing `humanTime.waitHours` |
| CI (`--github`) | run start | run end | existing `ciTime` |
| Request to requirements, merged to live, detected to fixed | | | unavailable (tracker, deploy logs, incident tracker) |
The bottleneck is the measured stage with the largest median; the owner is read from `targets.json` (`owner` per stage, optional) and shown as "no owner set" otherwise.

`.rig/targets.json`: `{ owner?, speed: {metric: 'hoursFirstCommitToMerge', target: number}, quality: {metric: 'revertRate', ceiling: number}, baseline: {at, since, n, speedMedian, revertRate, stages} }`.
Commands: `sdlc targets set --speed <hours> --revert-rate <pct> [--owner <name>]` (person only), `sdlc targets baseline [--since <date>]` (person only; snapshots the current numbers), `sdlc targets show`.
Verdict (pure `pilotVerdict(baseline, window, targets)`): fast = window speed median at or below the speed target; clean = window revert rate not above the baseline's (and under the ceiling).
- fast and clean: expand to more teams. fast, not clean: add tests for the missed bugs. Not fast, clean: recheck the bottleneck. Not fast, not clean: back to shadow mode.

## Left to the builder
Exact flag names and output wording (keep the style of `reportText`); where the person-only guard lives (copy `autonomy.ts`); JSON output for `--stages`/`--pilot`; spec fixtures (build on `report.spec.ts`).

## Acceptance (specs that fail without the change)
- `stageWaits` returns the right medians for a fixture; the longest is named; an unmeasurable stage is listed as unavailable, never zero.
- `pilotVerdict` returns each of the four verdicts on four fixtures, and "too few changes" under 5.
- `targets set|baseline` is refused when run by a model (same test shape as the autonomy rung's).
- Existing `sdlc report` output is unchanged without the new flags.
