---
name: targets
description: Human only. Show the speed and quality targets and their baseline, or set them with `set --speed <hours> --revert-rate <pct>`, then record the baseline with `baseline`. The model cannot run this.
argument-hint: [set --speed <hours> --revert-rate <pct> [--owner <name>] | baseline [--since <date>]]
disable-model-invocation: true
allowed-tools: Bash(SDLC_HUMAN=1 node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts" targets *)
---
!`SDLC_HUMAN=1 node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts" targets $ARGUMENTS 2>&1 || true`

Tell the person the result above in one line. Do nothing else.
