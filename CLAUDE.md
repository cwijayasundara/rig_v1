# Working on rig (this repo)

rig is **not** enabled on its own repo: there is no `.rig/` here, so `/rig:*` skills, `sdlc.ts check` and change records are
never run against this tree. superpowers routes the work. One week of building this repo cost $1k and 3 hours per change
(`docs/HISTORY.md`), so these rules keep each change small and cheap.

## Models, by role

Set `model` on every `Agent` launch. The session model (Sonnet, set in `.claude/settings.json`) is the coordinator and is never switched mid-session; Opus is never the coordinator.

| Role | Model | Notes |
|---|---|---|
| Reads: code search, docs lookup, Explore | `haiku` | read-only |
| Writes: implementer, test writer | `sonnet` | one fresh context per independent group of tasks |
| Review of a change's diff, or design of a tier L change | `opus` | only when the person asks (the person may name another model for one task) |
| Chart reviewer (`rig:evaluator`, chart mode) | `opus` | one per chart, after the generators |

Launch agents in the foreground and let the tool result return: `SendMessage` used to hand a result back re-fires every Stop hook.

## No review by default

Plain Claude Code plus superpowers: implement the plan inline (`superpowers:executing-plans`) or with at most one Sonnet implementer
per independent group of files, run `npm run test:changed`, and stop. The specs that fail without each change are the check.
Review only when the person asks, and then only the changed lines (`git diff main...HEAD`, with the hunks' own functions), following `REVIEW.md`.
Target per Spec-2-sized change: at most 3 subagent launches, under 30 minutes.

## Briefs, not transcripts

A subagent brief is at most 60 lines: file paths, exact line ranges to edit (`scripts/check.ts:285-300`), the interface, the acceptance test, the verification command. Never paste the plan or the conversation.

## Verification

Run only the unit specs of the changed code: `npm run test:changed` (the coordinator, once per change) or the spec files you touched.
Docs-only changes run nothing. A Stop hook (`.claude/hooks/on-stop.sh`) runs `test:changed` after a turn that changed files and sends you back on a failure, three tries at most; `STOP_GATE=off` skips it during the red phase of spec-first work. Quote the output of what you ran; never report a pass you did not see, and never imply `npm test`, e2e or an eval passed when only `test:changed` ran.

A person starts `npm test`, every e2e (`e2e*`, `test:e2e:*`) and every eval (`eval*`), because they cost money or hours (`e2e` is live, 20 minutes;
`test:e2e:live` up to $40 and two hours; both also need a person's judgment of the result) and `.claude/settings.json` asks before them.
When a change likely needs one (a hook, skill or journey change, an eval variant), say which, in one line, and stop.
`test:e2e:python` is the exception for a harness change: no model cost, about 3 minutes, needs uv and network; run it when the person says so (`.claude/skills/verify`).
Violations the live journey logs are triaged in `tests/e2e/journey/triage.json`, not fixed by the journey.

## Plugin scope

Register the plugin with `--scope project` only: user scope would load an in-development harness into every repo.

## Fix the harness, not what it generated

When rig produces wrong output in a target repo (`shop-app` or any test repo), find and fix the cause here (skill text, script, template),
add a spec that fails without the fix, then regenerate the target by re-running rig there. Hand-edited generated files hide the bug, and `--no-verify` hides it from the hooks.
