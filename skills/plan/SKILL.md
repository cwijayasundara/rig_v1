---
name: plan
description: Plan an active change - write plan.md (files, interfaces, tests per behaviour, contracts, verification).
argument-hint: '[<slug>]'
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts *), Read, Grep, Glob, Write, Edit, Agent, Skill
---
# Plan a change

`S` means `node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts`.

1. Run `S status --json` and take `$0` or the active change. It needs `spec.md`; otherwise run `/rig:start` first.
2. Write `.rig/changes/<slug>/plan.md`. Read `requirements.md` when it exists (never edit it). For a charted intent, read its `### <slug>` section of `implementation-plan.md` in the sprint folder first: keep its files, interfaces and tasks unless `spec.md` changed what they rest on, and say in `## Decisions` what you changed and why. Run `S weight <slug>`. `light`: do not invoke `superpowers:writing-plans`; write plan.md yourself in at most 30 lines, without `## Phases`. `full`: invoke `superpowers:writing-plans` on spec.md (when `S superpowers` prints a `WARNING`, show it in one line and write it yourself with `## Phases`), writing only `.rig/changes/<slug>/plan.md` in at most 60 lines, interfaces and acceptance tests and no code bodies, and skip the skill's execution-method question. Sections:
   - `## Files`: the files you expect to touch, all inside the spec's `## Blast radius`. Grep every test directory, also those only a separate script runs, for each name or shape this change alters and list every existing test whose expectation it makes wrong, with the new expectation under `## Tests` (updating such a test is part of the change; deleting or weakening an assertion is not).
   - `## Interfaces`: signatures and data shapes. For a charted intent, cite its `## Design` rows and give a test for each `### Failure behaviour` line.
   - `## Phases` (only with more than one group of files): `- [ ] Phase N: <title>`, each a thin end-to-end step verifiable alone (views in `${CLAUDE_PLUGIN_ROOT}/templates/show-me.md`).
   - `## Tests`: one line per behaviour: B-number, test file, level; none for a `[sensor: <ids>]` one.
   - `## Contracts`: contract files this change adds or edits, or `none`.
   - `## Verification`, `## Decisions`, `## Open questions` (`none`).
   - `intent-map.md` (opt in: the person asked, or a said claim a few tests cannot pin, such as "only when"): write `.rig/changes/<slug>/intent-map.md` with `## Said` (`- S1:` the person's words), `## Decisions` (every formal row names one: `both-ways`, or `one-way-because: <why>`), `## Map` (`- R1: said S1. decision D1. kind formal. clauses C2, C3.`), `## Formal` (`### C2 only-when` / `### C3 always`), `## Empirical` (`### E1` with given/when/then and `status: planned`), `## Formal command` (the checker that prints the JSON verdict), optional `## Property command`, `## Trusted` (`- <name>: <contract>. pin: <command>` per call a clause leans on), `## Not promised`. Then replace spec.md `## Behaviours` with `S intent-project <slug>` output; never hand-edit it.
3. Run `S queue --check <slug>`: it lists files this plan names that another in-flight plan already holds. On a conflict, stop and tell the person. Then run `S approve <slug> --check` and fix plan.md until it prints `ok`.
4. A change that adds or edits a contract file (`contracts.files` in `.rig/sensors.json`) makes that edit now, because approval freezes those files.
5. Launch `rig:evaluator` once in change plan mode ("review the plan for change <slug>"; no model override) only when `intent.md` has no `source:` and `## Contracts` lists a contract; otherwise write no `plan-review.md`. It reviews spec.md and plan.md against the intent and requirements.md and writes `.rig/changes/<slug>/plan-review.md`; fix its findings once, then run `S approve <slug> --check`.
6. Run `S approve <slug> --check` and show the person each `WARNING weakened` line: fix it or say why it stands. Then `S status --json`. Status `build` (the default): do not stop; run `S plan-check <slug> --commit` and fix every block (a scope change goes back to the chart); never rewrite the branch history (rebase, amend, force-push) after the plan commit; then call the Skill tool: skill `rig:build`, args `<slug>`, in this turn. Status `approve` (`gates.plan: true`): never approve yourself; end with `Next: /rig:approve <slug> (a person), then /rig:build <slug>`.
