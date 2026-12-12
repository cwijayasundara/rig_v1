---
name: test
description: Verify a built change - every commit and ci sensor, the contracts and the change's own checks - and record verify.json.
argument-hint: '[<slug>]'
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts *), Read, Grep, Glob, Write, Edit, Skill
---
# Verify a change

`S` means `node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts`.

1. Run `S verify <slug>`. It runs every commit and ci sensor, the contract commands, traceability (each B-number in spec.md is named by a test), red-proof (a feature's or bugfix's new tests fail on the base, a refactor's pass on it) and the hidden acceptance cases of the sprint (`S holdout <slug>`: `holdout: <passed>/<total> passed` and failing case ids; fix the code against the case's requirement in `cases.md`, don't look for the test file). It writes `verify.json` for this tree.
2. On failure, fix the code, never a test, sensor or contract, and verify again. A `mutation-diff` failure lists survivors as `file:line mutator`: strengthen the tests against them (`/rig:build` step a), then `S tests-freeze <slug> --why "<reason>"`; a frozen test is only tightened. If it fails twice, request a waiver with S waive --request <sensor> <file> <reason>, the reason saying why the check still fails, and continue to /rig:pr: the PR's approval grants it. A holdout case too (`S waive --request holdout * <reason>`). For plan-gate, harness-tamper, contracts and secrets there is no request: stop and show the finding to the person, who runs `/rig:waive`.
   A test for a test-plan case whose Data column names a file loads it from the sprint's `testplan/data/`, unchanged, never a copy; a test that inlines the data is a failure to fix.
3. Only when `$ARGUMENTS` has `--interrogate`: commit, launch two foreground agents on `evaluate` and `security` (`S models <slug>`, 40-line brief) to break the change with `S interrogate record <slug> --adversary <model> --title "<finding>" --breaks <id> -- <cmd>`, run `S interrogate verify <slug>`, fix and re-verify.
4. On pass, call the Skill tool: skill `rig:pr`, args `<slug>`, in this turn.
