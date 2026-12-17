# Review instructions (rig's own repo)

Failure here means a hook, skill, template or sensor that silently weakens a guard (a check that passes when it should block, a rule that stops applying, a protected file that becomes writable), or a harness change that makes a generated repo wrong. That is always Important.

- A claim about behavior needs a file and a line as evidence.
- If a bug is part of a pattern, say so, so every case gets fixed.
- A changed script needs a spec that fails without the change; a missing one is Important.
- When a hook, skill or journey changes, say which e2e a person should run (see CLAUDE.md); do not run it.
- Review the changed lines and the functions around them, not the codebase.
- Skip lockfiles, generated files, and anything `npm run test:changed` already checks (typecheck, size, neutrality).
- Style and naming are a Nit. Report five of those at most.
