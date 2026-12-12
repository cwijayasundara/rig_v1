---
name: wiki
description: Build and refresh the code wiki - cited, hash-checked pages for engineers, kept in .rig/wiki. Stale pages are a warning, never a gate.
argument-hint: 'init | build [--page <title>] | status | verify | refresh'
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts wiki *), Read, Glob, Grep
---
# Code wiki

`S` means `node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts`. Quote what it prints.

- **init.** `S wiki init` asks Sonnet to propose `.rig/wiki.json` (pages, purposes, the paths each page is built from) and stops; a person edits it (at most 30 pages, unique titles).
- **build.** `S wiki build --max-usd <N>` prints an estimate, then writes `.rig/wiki/<page>.md`, `index.md` and `state.json`. Every body line is one sentence ending in a citation such as `[src/a.ts#f]`; a script validates this and a clean-context reviewer drops claims the cited code does not support. `--page <title>` builds one page.
- **status.** `S wiki status` lists pages whose cited code changed, was removed or is declared twice. It writes nothing and exits 0: stale is a warning.
- **refresh.** `S wiki refresh --max-usd <N>` rebuilds only the stale pages. Every shipped change is synced by `S pr` itself (`S wiki sync`: no `wiki.json` yet means plan and build, otherwise refresh; warn-only).
- **verify.** `S wiki verify` re-checks every page (citations, then the reviewer); `--no-review` runs the free script checks only.

Never edit a generated page by hand: a wrong page is a generator problem. Fix the cause in the rig repo (this skill, `wikigen.ts`), add a spec that fails without the fix, then rebuild the page.

End with the page count, any page not written and why, the cost, and `Next:` the command the person should run.
