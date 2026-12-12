---
name: rule
description: Turn a convention the agent keeps breaking into a mechanical rule in .rig/rules.json, or into one line of CLAUDE.md when no pattern can catch it (promote prose to a sensor). Use when a review shows a recurring finding category, or the person says "this keeps happening".
argument-hint: '"<what keeps recurring>"'
effort: medium
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts *), Read, Grep, Glob, AskUserQuestion
---
# Promote a lesson: $ARGUMENTS

A lesson is earned by a real, recurring finding. It becomes a regular expression over **added lines** that blocks or warns, with a `why`; or, when no pattern can catch it, one line of CLAUDE.md read at every session start.

1. **Evidence.** Find the same mistake in at least two different changes (at least two real occurrences): the same finding in two changes' review.md, or `git log -p` hits in two commits. With fewer than two, stop: the rule is not earned yet.
2. **Draft.** If the mistake shows in added lines, draft one entry:
   `{ "id": "<kebab>", "pattern": "<regex>", "paths": ["<globs>"], "message": "<what to do instead>", "why": "<the incident or finding>", "action": "block" | "warn" }`
   The pattern matches the bad lines and not the good ones (show three of each); `warn` unless the mistake is costly; narrow `paths`. A reviewer check is `{ "id", "check", "paths": [globs], "pattern"?, "why" }`: no `action`, no replay; `S checklist` lists it on a triggering diff.
   If it cannot be stated as a regular expression (a design habit, a wrong assumption), draft one line for CLAUDE.md's `## Things Claude gets wrong`: what to do, at most 25 words, ending `(seen: <slug>, <slug>)`, and skip step 3.
3. **Check.** `sdlc.ts learn replay <rule.json> --earned <slug>,<slug>` must fire on both changes and no other shipped one; then `node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts check --at ship --json` on a branch with a known occurrence must fire exactly there.
4. **Hand over.** `.rig/rules.json` is a harness file and CLAUDE.md is a protected harness file too: show the person the entry or line and ask them to add it (under `## Things Claude gets wrong`, adding the heading if missing), through PR review.

End with: `Next: add the rule or the CLAUDE.md line (you), then /rig:start for the next change`.
