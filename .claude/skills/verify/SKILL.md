---
name: verify
description: Check a change to rig itself by really running it: the changed unit specs, the plugin validator, and (when asked) the no-model-cost Python journey. Use before calling a harness change done.
---

Run from the repo root. Never start `npm test`, `npm run e2e*`, `eval*` or `test:e2e:live`: a person runs those; say which one the change needs.

1. `npm run test:changed`. Quote its output. A docs-only change runs nothing, which is the pass.
2. If `hooks/`, `skills/`, `agents/` or `.claude-plugin/` changed: `npm run validate`.
3. Only when the person asks, or the change touches init, chart, intent or git-hook behavior: `npm run test:e2e:python`
   (replays one recorded Python project with the real tools and no model cost; about 3 minutes; needs uv and network;
   its sandbox is the ignored `tests/e2e/out/`). Do not use `git bisect run` on sandbox tests: GIT_DIR leaks and rewrites the real .git/config.
4. Try one thing that should fail (revert the fix in your head or on a scratch copy, and name the spec that would go red).
5. Report: what ran, what passed, what you did not run and why, and which person-run test the change likely needs.
