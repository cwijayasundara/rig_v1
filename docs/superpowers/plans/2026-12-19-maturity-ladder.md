# Maturity ladder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (CLAUDE.md: inline, no review agents).

**Goal:** `sdlc maturity [show|set]`, a per-stage Crawl/Walk/Run level a person sets, shown with the next step and the slice-1 bottleneck first; one line in `status --journey`; human-only `/rig:targets` and `/rig:maturity` skills.

**Architecture:** new `scripts/maturity.ts` (data, file I/O, text, `cmdMaturity`); `journey.ts` gains an additive `maturity: string | null`; `sdlc.ts` registers `maturity` on the existing `targets` line (file is at its 500-line cap).

**Spec:** docs/superpowers/specs/2026-12-19-maturity-ladder-design.md

## Global Constraints
- Zero dependencies; no model call; no network. `sdlc.ts` gains no lines.
- Verification: `npm run typecheck`, `npm run test:changed`, `npm run validate` (skills change). No `npm test`, e2e or eval.

## Review Focus
- No `maturity.json`: every stage "not set", exit 0; malformed file reads as absent with a note.
- Unknown stage or level on `set`: refused, file untouched.
- No measurable bottleneck (empty repo): `show` omits the focus line.
- `status --journey` output and JSON unchanged when the file is absent, apart from `maturity: null`.

### Task 1: maturity.ts and its spec
**Files:** Create `scripts/maturity.ts`, `scripts/maturity.spec.ts`; Modify `scripts/sdlc.ts` (register), `scripts/journey.ts` (field and text line).
**Interfaces:** `STAGES`, `LEVELS`, `type Stage`, `type Level`; `NEXT: Record<Stage, { walk: string; run: string }>`; `readMaturity(root): { maturity: Maturity | null; malformed: boolean }`; `maturityLine(root): string | null`; `maturityText(m: Maturity | null, focus: Stage[], why?: string): string`; `cmdMaturity(args, root?)`.
- [ ] Failing spec: set refuses without `SDLC_HUMAN=1`; rejects unknown stage/level; records level, by, at, why and a history row (also on a move down); show with no file; show prints the next-level line (walk to run, crawl to walk) and "top of the ladder" for run; show puts the bottleneck's stages first; malformed file; journey line only when the file exists and `maturity: null` otherwise.
- [ ] Run it, expect FAIL; implement; run, expect PASS.

### Task 2: skills
**Files:** Create `skills/targets/SKILL.md`, `skills/maturity/SKILL.md` (copy `skills/autonomy/SKILL.md`, human-only, `allowed-tools` for that command), assertions in `maturity.spec.ts`.
- [ ] Run `npm run typecheck`, `npm run test:changed`, `npm run validate`; fix what the existing skill-list specs and README tables require; README and CHANGELOG lines.
