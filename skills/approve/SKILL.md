---
name: approve
description: Human only. Approve a change (its spec.md, plan.md and contract files), a sprint chart (chart-N, which covers a converted PRD too), the programme roadmap (roadmap), the dependency layers (arch) or an app's journeys (app <name>). The model cannot run this.
argument-hint: <slug | chart-N | roadmap | arch | app <name>>
disable-model-invocation: true
allowed-tools: Bash(SDLC_HUMAN=1 node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts" approve *), AskUserQuestion, Skill
---
!`SDLC_HUMAN=1 node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts" approve '$ARGUMENTS' --ask 2>&1 || true`

If the result above starts with `ASK`, no argument was given: name the target in one `AskUserQuestion`.
- `ASK change <slug>`: options "Approve and build" (first), "Only approve", "Cancel".
- `ASK chart-<N>`: options "Approve chart-<N>" (first), "Cancel". Say what the approval covers, in reading order: for a converted PRD, `prd.md` beside `source.md` and `conversion-review.md`; then `requirements.md`, the intents, the test plan and `chart-review.md`.
- `ASK none ...`: say so in one line and stop.

**A chart (`chart-<N>`)** is approved from one generated page with one decision. The command above regenerates `.rig/product/sprints/sprint-<N>/approval.md`, prints its `page sha` and never approves (after a bare `/rig:approve` and an `ASK chart-<N>` yes, run it with `chart-<N> --ask` for the sha). Show the person that path (the bundle is the evidence; its `## Look at first` list is reading, not questions), then ask ONE `AskUserQuestion`: `[page sha <first 12 characters>] Approve chart-<N>?` with exactly two options, `Approve chart-<N>` and `Not approved: I will fix it`. Only the person decides: never answer for them and never write an answers file (a hook records the choice and denies you that file). Only the `Approve chart-<N>` option approves: run `SDLC_HUMAN=1 node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts" approve chart-<N>` as its own Bash call and tell the person the result in one line. Otherwise say nothing was recorded: they correct the chart (or `/rig:waive` a finding) and approve again. Editing `approval.md` or what it is built from makes an approval stale.

For a change, run `SDLC_HUMAN=1 node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts" approve <slug>` as its own Bash call and tell the person its result in one line. After "Approve and build" succeeds, invoke `/rig:build <slug>` with the Skill tool; on Cancel do nothing. A change with an `intent-map.md` approves it and its `freeze.json` (the scenario hashes) with spec.md and plan.md; a refusal names the rule id (`unmapped-said`, `both-ways`, `behaviours-drift`), and a later edit of either file makes the approval stale.

`roadmap` approves `.rig/product/roadmap/roadmap.md` with `source.md` (the plan of a large BRD across sprints and units; it refuses while the check has a blocking finding, and any later edit makes it stale): run it as above, tell the person the result in one line and stop.

`arch` approves the layers block proposed in `architecture.md`, and `app <name>` approves that app's journeys after one more driver run: run it as above, tell the person the result in one line and stop.
