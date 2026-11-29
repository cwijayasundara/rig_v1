# Intent map: lock it and label it

Status: approved 2026-11-29, built. Source: `reports/Formal verification for rig.md`, option A.

## Intent
A passing formal verdict should be hard to weaken from inside the build, and should say how strong it is.
No new verification tools, dependencies or skills.

## Approaches
1. **Git-based lock inside the existing checks (picked).** Compare against what was committed before the first source commit. No new state.
2. A hash file written at plan time. One more evidence file to protect.
3. Require `gates.plan` for any change with a map. Smallest, but adds a person's approval to the default flow.

For the whole piece of work, the user picked option A over measuring first (B) or adding tools (C).

## Changes
1. **Map lock (`gates.plan` false).** Ship and CI block (`intent-map-edited`) when `intent-map.md` differs from its version in the last
   commit before the first source commit, or first appears after it. Uncommitted edits count. The PR's later-plan-changes list includes the map.
   Way out: a person's waiver.
2. **Checker freeze.** `tests-freeze` hashes the checker, the data files the command names, and, when the checker sits in a directory
   of its own (not the repo root, no source file the plan lists), every tracked file there. The code under test is never frozen.
3. **Adjudication is a person's.** `intent-adjudicate` refuses without `SDLC_HUMAN=1` and prints the `!` command for the person,
   as other human-only commands do. Same strength as approve, no stronger.
4. **Evidence labels.** The verdict JSON may add `"evidence": {"C2": {"method": "...", "bound": "..."}}`, with method one of
   `proof`, `exhaustive`, `bounded`, `sampled`, `examples`. The receipt prints it (`C2 holds (sampled: 500 cases)`).
   A missing label prints `unstated` and does not block, so existing checkers keep working. An unknown method fails closed.

## Non-goals
- Rig applying planted bugs itself: verdicts and mutant results still come from the checker's own output. This stays the largest gap.
- Prover or property-tool recipes, a proof gate, the with/without eval.

## Constraints
- Deterministic checks only. Skill text is 339 bytes under its 104000 cap, so skill edits must not grow the total past it.
- Installed repos get this on upgrade or re-vendor.

## Testing
- Each change: a spec that fails first, as cheating attempts against the real CLI in a temp repo with a stub checker
  (`scripts/intentmap.integration.spec.ts` and siblings). No model cost; runs under `npm run test:changed`.
- End to end: `scripts/intentcustody.spec.ts` runs plan commit, `tests-freeze`, code commit and `verify` with the real CLI and git, then each
  cheating attempt. Changed while building: the Python journey was dropped as the vehicle, because a map requires the spec's behaviours to be
  generated from it, which would mean rewriting the journey's recorded fixtures.
- Not covered: whether a live model writes good clauses. Only an eval (option B) answers that.

## Left to the builder
Function placement, message wording, fixture contents.
