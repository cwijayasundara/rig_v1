# Intent Map Custody Implementation Plan

**Goal:** a passing formal verdict is hard to weaken from inside the build, and says how strong it is.
**Spec:** `docs/superpowers/specs/2026-11-29-intent-map-custody-design.md`
**Execution:** inline, no commits, no review unless asked (CLAUDE.md). Verify with `npm run test:changed`.

## Tasks
- [x] 1. Failing specs: `scripts/intentcustody.spec.ts` (real CLI, temp git repo) and the label cases in `scripts/intentmap.spec.ts`.
- [x] 2. Map lock: `mapLockFindings(slug, base)` in `plancheck.ts`, called from `check.ts` shipVerdicts when `gates.plan` is false and the plan is not approved.
  Sensor `intent-map-edited`: in SENSOR_NAMES (waivable by a person) and UNREQUESTABLE. `planChangesAfterBuild` lists the map.
- [x] 3. Freeze: `formalFrozen(slug, paths)` in `testfreeze.ts` (checker, named data files, own directory); frozen files are not "code before the hand-off".
- [x] 4. `intent-adjudicate` needs `SDLC_HUMAN=1` (exit 3).
- [x] 5. Evidence labels in `intentmap.ts` receipt; unknown method is `formal-failed`; `intentmapio.ts` receipt passes them.
- [x] 6. Build skill text, CHANGELOG, design doc testing section.

## Review Focus
- A change with no map is untouched by every new rule.
- A checker at the repo root or beside source freezes no code under test.
- An existing checker with no `evidence` key still passes.
- A person-approved map is not blocked by the lock.
- `__pycache__` in the checker directory is not frozen.
