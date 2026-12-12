---
name: upgrade
description: Bring a repo's installed rig up to this plugin's version without starting over. Shows the plan, asks about files you changed, applies on a chore branch and stops for review.
argument-hint: '[--force]'
model: sonnet
effort: medium
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts *), Bash(git status*), Bash(git diff*), Bash(git log*), Read, AskUserQuestion
---
# Upgrade this repo's rig

`S` means `node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts`.
1. Run `S upgrade --json` (`--force` only when the person passed it: it allows a downgrade); it changes nothing. Summarise in plain words: `from` and `to`, the counts (replace, keep, add, delete), the migrations that will run and the proposed sensors. Name any `held` sensors: their tool is not installed by the team's CI workflow yet, so they are offered after the person merges the workflow template's install step (`rig-check.yml.rig-new`) and upgrades again. When `standalone` is false only the migrations and sensors apply.
2. Conflicts are the `files` entries whose value is `"conflict"` (the person changed them and the new version does too); with none, go to step 4. Ask ONE `AskUserQuestion` batch with one question per conflicting file (4 per call; group more by directory). Choices: keep mine, take new, show diff, write .rig-new (keeps their file and writes the new one beside it as `<file>.rig-new`). On show diff, run `S upgrade --diff <file>`, show it and ask again for that file.
3. Ask which proposed sensors to add: one `AskUserQuestion` with `multiSelect`, one option per sensor id naming its command. Skip it when none were proposed.
4. Apply: `S upgrade --apply --decide '<json>' [--add-sensors id,id]`, where `<json>` maps each conflicting file to `mine`, `new` or `later` (write .rig-new is `later`). It creates `chore/rig-upgrade-<to>`, vendors, runs the migrations, sync and baseline, commits what it wrote in one commit `chore: rig upgrade <from> → <to>` (not the `.rig-new` files or anything chosen `later`) and stops. The person merges that branch.
5. Report: the branch, what changed, the `.rig-new` files to merge by hand (including `.github/workflows/rig-check.yml.rig-new` when the plan's `workflow` is `differs`: the CI workflow is the team's file, so upgrade never overwrites it) and any baseline result. End with `Next: review and merge the branch; nothing was pushed`.

Never edit `.rig/sensors.json` or the manifest by hand (the command owns both), push, or commit yourself. If apply refuses (a dirty tree, the branch exists), stop and quote the refusal.
