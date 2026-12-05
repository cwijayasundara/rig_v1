# rig quickstart: your first hour on a team repo

This page covers putting rig on a repo your team already owns and shipping one change through it. For everything after that first
hour, read the [README](../README.md): the [user guide](../README.md#user-guide) and [team rollout](../README.md#team-rollout).

## See it first (optional, 10 minutes)

Clone the **reference repo**: a small uv Python app that rig built end to end, ending with one brownfield change (`remove-item`). It
shows every file rig leaves behind. Read its `REFERENCE.md`, then look at `.rig/changes/remove-item/` and `git log --merges`. Your
rig maintainer generates it with `node tests/e2e/python-journey.mjs --reference DIR` and tells you where it lives.

## 1. Prerequisites

- Node 22.18 or later, `git`, and Claude Code 2.1.251 or later.
- The GitHub CLI `gh`, signed in, for `/rig:pr`.
- Push access to the repo, and an admin who can change its branch protection and secrets (for step 4).

## 2. Install the plugin for this repo only

Run this from the repo's root. Use your org's fork of rig in place of `<org>/rig_v1`:

```bash
claude plugin marketplace add <org>/rig_v1 --scope project
claude plugin install rig@rig --scope project
```

Never leave out `--scope project`. Without it, both commands install at user scope, and rig then runs in every repo you open.

## 3. Initialise and commit

Start `claude` in the repo and run `/rig:init`. On an existing repo it:

- maps the stack;
- finds your real build, test and lint commands;
- proposes `.rig/sensors.json`;
- records any checks that already fail as known debt, so rig never blocks on them;
- writes a short `CLAUDE.md`, or proposes a diff to the one you have.

Accept or adjust each proposal. Then commit on a branch and merge it the way your team usually does:

```bash
git add .rig/ .claude/ CLAUDE.md README.md
git commit -m "chore: set up rig"
```

From then on, a teammate who clones the repo gets the harness without installing anything. Someone who never opens Claude Code runs
`node .rig/bin/sdlc.ts hooks install` once to get the git hooks.

## 4. Make CI enforce it

- Make `rig-check` a required check on the main branch. `/rig:init` offers to do this. Otherwise run
  `node .rig/bin/sdlc.ts init --protect --dry` to see the command.
- Add `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`) or `ANTHROPIC_API_KEY` as a repo secret, for the AI review in CI.
- Read [SECURITY.md](../SECURITY.md). The hooks guide the agent; the real boundary is CI plus branch protection.

## 5. Your first change

Pick something small: a bug fix or a one-screen feature.

```text
/rig:start "fix: <what is wrong, in one line>"
```

rig asks for what it needs, writes the spec and plan, and waits for your approval. It then builds test first and checks the work.

```text
/rig:pr
```

This opens the PR. Its body shows what the change proves, its risk tier, and three questions for your reviewer. A teammate reviews and
merges it as usual.

## When something blocks

Every block names the sensor that fired and why. Fix the cause, or run `/rig:waive <sensor>` with a reason for a reviewer to see. Never
use `git commit --no-verify`: CI runs the same checks.
