# Slice 3: slow-test flag, change trailer, revert-spike proposal, workshop checklist

Date: 2026-12-19. Size: a small change (four small, independent edits; about 120 lines plus specs). Builds on slices 1 and 2.
Source: "The path to an AI-native SDLC: where and how to start": the one-command-tests prerequisite (over about 2 minutes, find a faster subset), the "source of truth" note (link each record to its commit), Step 3's "pause if reverts rise", and the Step 3 workshop prep list.

## Intent and why
These close the article's remaining cheap gaps, each with the same shape: a deterministic check from files and git, nothing blocked, a person decides. Not one of them touches what gets merged.

## Goals
- G1 **Slow-test flag.** `init`'s baseline run already times each sensor. The `unit` sensor over 120 s prints a note: "tests take N s; over about 2 minutes, find a faster subset for the area you change". A note, never a failure.
- G2 **Change trailer.** The commit-msg hook that writes `Rig-Verified:` also writes `Rig-Change: <slug>` when a change is active and its record exists, so a commit links to its change record. No active change: no trailer. `--no-verify` commits get nothing, as with the verified trailer.
- G3 **Revert-spike proposal.** `autonomy`'s proposal (it only reads; the person decides) gains: at rung above 0, when at least 5 recent merges exist and more than `risk.maxRevertRate` (0.1) of the last `risk.window` (20) merges were reverted or fixed forward, propose one rung down: "reverts rose: X of Y". Down wins over up, as now.
- G4 **Workshop checklist.** `sdlc workshop [<sprint N>]` prints the article's first-team prep list, each item marked `[x]` (checked from files), `[ ]` (checkable, not met) or `[?]` (only a person can confirm), with what to do. Always exits 0.

## Non-goals
- No automatic rung change (the rung stays person-set); no new gate; no model call or network; no new skill.
- The workshop command does not block or "fail" a team for a missing item (a rig that blocks on shape is a rig people leave).

## Anti-goals
A hook that fails a commit because of the trailer; a flag that fails `init`; a guessed check marked `[x]`.

## Constraints
- `scripts/sdlc.ts` is at its 500-line cap: register `workshop` on an existing line, add no lines.
- Rules from CLAUDE.md and memory: specs that fail without each edit; `npm run test:changed` only; no e2e or eval; no review agents.

## Approaches considered
1. **Four small edits, each in the module that owns the behaviour (picked).** `initbaseline.ts`, `gate.ts`, `autonomy.ts`, and a new `workshop.ts`. Each is testable alone.
2. Fold all four into one new "adoption" module. Fewer touch points, but the trailer and rung belong with the hook and the rung code, and the module would be a grab bag.
3. Only G4 now; leave G1 to G3. Smallest, but G1 to G3 are each a handful of lines and the article names them.

## Design (my calls)
- G1 threshold 120 000 ms exported as `SLOW_TEST_MS`; pure `slowNote(id: string, ms: number): string | null`.
- G2 trailer key `Rig-Change` (matches `Rig-Verified`; `Fixes-change` stays as is); written by the same `git interpret-trailers` call in `gate.ts`.
- G3 reads `changeHistory(root)` (revert and fix-forward are already computed there), counts reverted or `fixedBy` merges, and returns `{ to: rung - 1, why }` ahead of the finding-based reasons.
- G4 items: (1) a product owner is present for the sprint: `[?]`; (2) at least 10 acceptance cases with an expected result: counted from the sprint's `testplan/cases.md` with `parseCases` (`[x]` at 10 or more, else `[ ]` with the count); (3) real, masked example data: `[x]` when the sprint's `testplan/data/` has files, else `[ ]`; (4) policies in the repo each with a named owner: scans `.claude/skills/policy-*/SKILL.md` for an `owner:` that is not the `<...>` placeholder (`[ ]` with none found: it is optional for a team without policies, so none found prints `[?]`); (5) CI and a way to deploy: `[x]` when `.github/workflows/rig-check.yml` exists, else `[ ]`; `[?]` for the deploy path; (6) SSO and connector approvals for tools: `[?]`; (7) check the list together two days before: `[?]`. Default sprint: the latest known one.

## Left to the builder
Exact wording; output layout; fixture setup in the specs (reuse `maturity.spec.ts`'s merge fixture for G3).

## Acceptance (specs that fail without the change)
- G1: `slowNote('unit', 121000)` names the seconds; 119 000 and a non-`unit` id return null; the init baseline output carries the note for a slow fake `unit` sensor.
- G2: a commit with an active change gets `Rig-Change: <slug>`; one with none gets no such trailer; `--no-verify` gets neither trailer.
- G3: 6 of 10 merges reverted at rung 2 proposes rung 1 with "reverts rose"; 1 of 10 does not; under 5 merges does not; rung 0 does not.
- G4: `workshop` on an empty repo prints `[?]` and `[ ]` rows and exits 0; 10 cases flips item 2 to `[x]`; a policy with a placeholder owner stays `[ ]`, a named owner is `[x]`.
