# Maturity ladder per stage (slice 2 of the AI-native SDLC path)

Date: 2026-12-19. Size: a small change (one new script with its spec, two human-only skills, small wiring).
Source: "The path to an AI-native SDLC: where and how to start", Step 2 (maturity per stage: Crawl = people prompt, Walk = people approve, Run = people set limits and policies). Builds on slice 1 (`2026-12-19-targets-stages-pilot-design.md`).

## Intent and why
rig has one global autonomy rung. The article says the right question is per stage: where is each stage today, what does the next level look like, and which stage should move first (the bottleneck). Without it, `report --stages` names the slow stage but nothing says what to do about it.

## Goals
- G1 `.rig/maturity.json` records a person's level (crawl, walk, run) for each of the six stages (plan, design, build, test, deploy, maintain), with who, when and why. Person-only to write, like the autonomy rung.
- G2 `sdlc maturity [show]` prints each stage's level, and for the next level up, the article's one-line description of what changes. A stage with no level says "not set", never a guessed level.
- G3 `maturity show` marks the bottleneck stage from `report --stages` (plan and design to plan and design; build, test and review to build, test, deploy) and prints that stage's next step first.
- G4 `sdlc status --journey` gains one line, `maturity: plan crawl, design walk, ...`, and its JSON an additive `maturity` field; both only when the file exists.
- G5 Fix a slice 1 gap: add human-only skills `/rig:targets` and `/rig:maturity` (copy `skills/autonomy/SKILL.md`), because `cmdTargets`'s refusal message already names `/rig:targets`, which does not exist.

## Non-goals
- No automatic level, no proposal from signals (rung, sensors, steward): the mapping from signals to levels would be a guess. A later change can add `proposeLevel` the way `autonomy.ts` proposes a rung.
- No enforcement: a level gates nothing, it informs. The autonomy rung stays the only thing that gates unattended work.
- No change to `report --stages` output.

## Anti-goals
A model setting a level; a level presented as measured when a person typed it; the stage text drifting from the article without a source line.

## Constraints
- scripts/sdlc.ts is at its 500-line cap: register `maturity` on the existing `report`/`targets` line and re-export through `stages.ts`-style import, adding no lines.
- Skills change, so `npm run validate` also runs. `npm run test:changed` only; no e2e or eval; no review agents.

## Approaches considered
1. **Person-set file plus a table of the article's per-stage next steps in code (picked).** Honest (a level is a decision), cheap, deterministic, testable.
2. Derive levels from rig's own signals (autonomy rung, sensors, risk.enforce, steward, hooks). Looks smarter, but each stage-to-signal mapping is arguable and a wrong level misleads; better as a later proposal on top of approach 1.
3. A docs table only. No code, but nothing records where a team is or links the ladder to the bottleneck.

## Design (my calls)
- New `scripts/maturity.ts` (pure and small): `STAGES`, `LEVELS`, `NEXT: Record<Stage, Record<'crawl'|'walk', string>>` (the article's Walk and Run descriptions, one line each, attributed in a comment), `readMaturity(root)`, `setLevel(root, stage, level, why, by)`, `maturityText(m, bottleneckStage?)`, `cmdMaturity(args)`.
- `maturity set <stage> <crawl|walk|run> --why "<text>"` person-only (`SDLC_HUMAN=1`, `ownerOrFail`), appends to `history`. Moving a stage down is allowed (a regression is information).
- Malformed file reads as absent with a note, as in `readTargets`.
- Bottleneck link: `maturity show` calls slice 1's `stageWaits`/`bottleneck` over `stageRows`; if nothing is measurable it simply omits the focus line.

## Left to the builder
Exact wording of the six NEXT lines (from the article's table, shortened); output layout; spec fixtures.

## Acceptance (specs that fail without the change)
- `set` refuses without `SDLC_HUMAN=1`, rejects an unknown stage or level, and records stage, level, by, at, why and a history row.
- `show` with no file says no level is set and what to run; each set stage prints its next-level line; `run` prints "top of the ladder".
- With a measurable bottleneck, `show` puts the mapped stage(s) first and labels them.
- `status --journey` shows the maturity line only when the file exists; JSON has the additive field.
- `skills/targets` and `skills/maturity` exist, are human-only like `skills/autonomy`, and `npm run validate` passes.
