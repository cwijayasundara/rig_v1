---
name: maturity
description: Human only. Show each stage's Crawl/Walk/Run level, its next step and the bottleneck stage first, or set one with `set <stage> <crawl|walk|run> --why "<text>"`. The model cannot run this.
argument-hint: [set <plan|design|build|test|deploy|maintain> <crawl|walk|run> --why "<text>"]
disable-model-invocation: true
allowed-tools: Bash(SDLC_HUMAN=1 node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts" maturity *)
---
!`SDLC_HUMAN=1 node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts" maturity $ARGUMENTS 2>&1 || true`

Tell the person the result above in one line. Do nothing else.
