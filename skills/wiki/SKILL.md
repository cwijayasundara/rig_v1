---
name: wiki
description: Build and refresh the code wiki - cited, hash-checked pages for engineers, kept in .rig/wiki. Stale pages are a warning, never a gate.
argument-hint: 'init | build [--page <title>] | status | verify | refresh'
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts wiki *), Read, Glob, Grep
---
# Code wiki

`S` means `node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts`. Quote what it prints.

- **init.** `S wiki init` proposes `.rig/wiki.json` (pages, purposes, source paths; at most 30 pages) and stops: a person edits it.
- **build.** `S wiki build --max-usd <N>` prints an estimate, then writes `.rig/wiki/<page>.md`, `index.md` and `state.json`; each body line is one sentence ending in a citation like `[src/a.ts#f]`, which a script validates and a clean-context reviewer checks. `--page <title>` builds one page.
- **status.** `S wiki status` lists pages whose cited code changed or was removed. Stale is a warning, never a gate.
- **refresh.** `S wiki refresh --max-usd <N>` rebuilds only the stale pages (`S pr` syncs them itself).
- **verify.** `S wiki verify` re-checks every page; `--no-review` runs the free script checks only.

Never edit a generated page by hand: a wrong page is a generator problem. Fix the cause in the rig repo (this skill, `wikigen.ts`), add a spec that fails without the fix, then rebuild.

End with the page count, any page not written and why, the cost, and `Next:` the command the person should run.
