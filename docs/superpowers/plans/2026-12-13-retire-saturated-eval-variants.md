# Retire the saturated eval variants Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `eval/run.mjs --variant` offers only the variants that still discriminate (`hard`, `brownfield`, `ui`, plus the unnamed default B1–B6 shop the dry pipeline uses), `traps` is deleted, and the nightly paired gate runs on `hard`.

**Architecture:** `hard` and `ui` start from the B1–B14 shop that `links`, `rules`, `pricing` and `contract` build (`eval/setup.mjs:hardBase`), and `hard` is scored with their acceptances as a regression bundle (`eval/score.mjs:83-133`). So those four modules stay as the **base layer** (brief chain, dry overlays, acceptance checks, `stateOf`/`load` helpers) and lose only what makes them runnable: their phases, stage fixtures, bare prompts and `--variant` entries. `traps` is used by nothing `hard` needs, so it goes entirely.

**Tech Stack:** Node 22.18 ESM, `node:test`, GitHub Actions.

**Spec:** the cut rule, README.md:574 ("a part is cut when native covers it or its eval shows no lift after two passes"); saturation evidence README.md:175 and 587 (bare Haiku/Sonnet pass `links`, `pricing`, `contract`), `docs/proposals/2026-11-14-implementation-order.md` W0 row (`traps`: bare caught 5 of 5).

## Global Constraints

- Never run `npm test`, `e2e*`, `test:e2e:*` or any `eval*` script; the person runs them. Verify with `npm run test:changed` (it runs the sibling `eval/*.test.mjs` of each changed eval file).
- `eval/results/*.jsonl` and `*.md` stay: they are the evidence the README cites, including the retired variants' rows.
- No new files except this plan; no behaviour change for `hard`, `brownfield`, `ui` or the default variant (a dry `hard` run still scores 47/47).

## Review Focus

1. **`hard` scoring drifts.** Renaming the internal `variant = 'traps'` alias in `score.mjs` must keep every check of a `hard` row: `links`, `rules` (b8/b9), `pricing` (b10–b12), `contract` (b13/b14/files), five traps; `of` stays 47. Pinned by the `hard.test.mjs:91` dry test plus the assertion added in Task 2.
2. **A retired name still accepted.** `--variant links` (or `rules`, `delta`, `pricing`, `contract`, `traps`) must exit 2 with the usage line, not silently run the default B1–B6 shop. Pinned in Task 2.
3. **Gate silently unenforced.** If `eval.yml` arms and `baseline.json` keys disagree, `gate.mjs` reports "not enforced" and exits 0. Pinned in Task 3 by the updated `gate.test.mjs:60` test.
4. **`ui` loses its base.** `ui` = `hardBase` + `hardOverlay`; anything removed from the base modules that `hardBase` calls breaks `ui.test.mjs:44`. Run `eval/ui.test.mjs` in Tasks 1 and 2.
5. **Orphaned fixtures.** A stage dir deleted while a non-phase path still reads it (`contract/stages/s13` vs `contractChecks`). Each deletion in Task 2 is preceded by an `rg` for the dir name.

---

### Task 1: Delete the `traps` variant

**Files:**
- Delete: `eval/variants/traps.mjs`, `eval/variants/traps/` (28 files, ~1,611 lines with the module)
- Modify: `eval/setup.mjs:12` (import), `:31` (`BARE_PROMPT_TRAPS`), `:34` (`BRIEFS.traps`), `seedBase` and `dryBare` traps branches; `eval/run.mjs:17,22,36,45,131`; `eval/score.mjs:117-129` (the traps-module import: only `hard.mjs` remains)
- Test: `eval/run.test.mjs`, `eval/score.test.mjs`, `eval/hard.test.mjs` (drop or retarget tests that import `./variants/traps.mjs`, e.g. `run.test.mjs:241`)

**Interfaces:** Produces: `score.mjs` trap scoring reads only `./variants/hard.mjs` (`checks`, `TRAP_TEST`).

- [ ] **Step 1:** `rg -n "traps" eval tests scripts -g '!eval/results/**'` and list every hit; each is removed or retargeted to `hard` below.
- [ ] **Step 2:** Delete the module and dir; remove the traps branches and imports listed above. In `score.mjs`, replace `await import(hard ? './variants/hard.mjs' : './variants/traps.mjs')` with a static import of `hard.mjs`'s `checks` and `TRAP_TEST`.
- [ ] **Step 3:** Remove the tests that exercise `traps` only; a test that used `traps` to cover shared runner behaviour is retargeted to `hard`.
- [ ] **Step 4:** `npm run test:changed`. Expected: exit 0; `hard.test.mjs` "a dry hard run is accepted with full marks" passes.
- [ ] **Step 5:** Commit `chore(eval): delete the traps variant (bare caught 5 of 5, W0)`.

### Task 2: `links`, `rules`, `delta`, `pricing`, `contract` become the base layer, not variants

**Files:**
- Modify: `eval/run.mjs:1` (usage comment), `:16-21` (imports), `:36` (`PHASES`), `:44` (`taskOf`: drop `delta`), `:45` (`barePrompt`), `:131` (allowlist)
- Modify: `eval/setup.mjs:23-29` (drop `BARE_PROMPT_LINKS`/`RULES`/`DELTA`/`PRICING`/`CONTRACT`), `:31-33` (`BRIEFS`: `hard`, `ui` only), `seedBase`/`setupBare`/`setupRig`/`dryBare` branches for the five names
- Modify: `eval/score.mjs:86-133`: replace the `if (hard) variant = 'traps'` alias and the `includes(variant)` lists with one `const base14 = variant === 'hard'` that turns on the links, rules, pricing and contract checks and the trap checks
- Modify: `eval/variants/{links,rules,pricing,contract}.mjs`: delete `PHASE*` exports and the `STAGE`/`S8_TEST` constants that only phases read; keep `briefFor`, `dryOverlay`, `linksHttp`, the rules/pricing acceptance CLIs, `contractChecks`, `SEED`, `stateOf`, `load`, `throwsWith`
- Delete (after an `rg` shows only phase code reads them): `eval/variants/rules/s8/`, `eval/variants/pricing/stages/`, `eval/variants/contract/stages/`
- Modify: `tests/e2e/acceptance/shop.mjs:3,22` only if the `rules` argument is no longer passed (`score.mjs:91` passes it for `hard`, so it most likely stays)
- Test: `eval/run.test.mjs`, `eval/score.test.mjs:129` (the rules-variant test is removed; `hard.test.mjs` covers the bundle), `eval/brief.test.mjs:88,129` (keep: the brief chain still feeds `hard`)

**Interfaces:** Consumes Task 1's static `hard.mjs` import. Produces: `run.mjs` accepts `--variant hard|brownfield|ui` or none.

- [ ] **Step 1: Write the failing tests** in `eval/run.test.mjs`:
  - `retired variants are refused`: for each of `links rules delta pricing contract traps`, spawn `node eval/run.mjs --dry --runs 1 --variant <v>`; assert exit 2 and stderr matches `/--variant must be: hard, brownfield or ui/`.
  - In `eval/hard.test.mjs` "a dry hard run…": also assert `row.of === 47` and that `row.links`, `row.rules`, `row.pricing`, `row.contract` are present.
- [ ] **Step 2:** `node --test eval/run.test.mjs`. Expected: FAIL on the new test (the old allowlist still accepts `links`).
- [ ] **Step 3:** Make the edits listed under Files. The allowlist message is exactly `--variant must be: hard, brownfield or ui`.
- [ ] **Step 4:** `npm run test:changed`. Expected: exit 0, including `ui.test.mjs` and `hard.test.mjs`.
- [ ] **Step 5:** Commit `chore(eval): links, rules, pricing and contract are the hard base, no longer runnable variants`.

### Task 3: The nightly paired gate runs on `hard`

**Files:**
- Modify: `.github/workflows/eval.yml:43` → `node eval/run.mjs --variant hard --arms sonnet-bare,sonnet-rig-on --runs 3 --cap-run 4 --cap-total 15 --results "$RUNNER_TEMP/paired.jsonl"`; `:46` → `--variant hard`
- Modify: `eval/baseline.json`: replace the `links` key with
  `"hard": { "sonnet-bare": { "minRuns": 3, "minAcceptedRate": "2/3", "maxUsdPerAccepted": 1.0 }, "sonnet-rig-on": { "minRuns": 3, "minAcceptedRate": "2/3", "maxUsdPerAccepted": 1.5 } }`
  (recorded: sonnet-bare 3/3 at ~$0.55, sonnet-rig-on 3/3 at ~$0.70, 2026-12-09)
- Modify: `eval/gate.mjs:2` usage comment (`--variant hard`); `eval/ablate.mjs:3` usage comment (drop `--variant links`)
- Test: `eval/gate.test.mjs:58-70`, `scripts/evalworkflow.spec.ts:44`

- [ ] **Step 1:** Update the tests first: `gate.test.mjs:60` asserts arms `['sonnet-bare', 'sonnet-rig-on']`, reads `baseline.hard`, and gates the rows of `results/2026-12-09-unhobble-hard.jsonl` plus `results/2026-12-09-unhobble-hard-r23.jsonl` (3 runs per arm together) with `unenforced` and `failures` both `[]`; `evalworkflow.spec.ts:44` matches `/paired\.jsonl" --variant hard/`.
- [ ] **Step 2:** `node --test eval/gate.test.mjs` and `node --disable-warning=ExperimentalWarning --test scripts/evalworkflow.spec.ts`. Expected: FAIL.
- [ ] **Step 3:** Edit `eval.yml`, `baseline.json` and the two usage comments.
- [ ] **Step 4:** `npm run test:changed`. Expected: exit 0.
- [ ] **Step 5:** Commit `ci(eval): the nightly paired gate runs sonnet-bare against sonnet-rig-on on hard`.

### Task 4: Docs

**Files:**
- Modify: `README.md:574-598` (the Verification eval section): the runnable variants are `hard`, `brownfield`, `ui`; one sentence that `links`/`rules`/`pricing`/`contract`/`traps` were retired on 2026-12-13 because bare passed them, their results kept in `eval/results/`; the `--variant rules` example commands become `--variant hard --arms sonnet-bare,sonnet-rig-on`. Keep README.md:175 (it reports results, still true).
- Modify: `docs/proposals/2026-11-14-implementation-order.md` Decisions log: one dated entry.
- Modify: `CHANGELOG.md`: one line under the unreleased section.

- [ ] **Step 1:** Edit the three files.
- [ ] **Step 2:** `npm run test:changed` (docs only: runs nothing, exits 0). `rg -n -- "--variant (links|rules|delta|pricing|contract|traps)" README.md docs/GOAL.md eval` returns nothing.
- [ ] **Step 3:** Commit `docs(eval): the runnable variants are hard, brownfield and ui`.

## For the person, after the branch

- `npm run eval:dry` and `node eval/run.mjs --dry --runs 1 --variant hard --arms sonnet-bare,sonnet-rig-on --out "$(mktemp -d)"` ($0).
- The nightly job's cost rises from Haiku on `links` to Sonnet on `hard`: about $3.75 a night (6 runs, ~$0.55–0.70 each), about $110 a month, under the existing $15 cap. If that is too much, change `schedule` to weekly in `eval.yml`; that is your call, not part of this plan.
