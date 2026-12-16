# Roadmap: planning a large BRD across sprints and units (design)

Date: 2026-12-15. Status: approved; amended after build: the roadmap procedure is a mode of `/rig:chart` (`--roadmap`, step 0 of its skill), not a separate `/rig:roadmap` skill, with the same commands, files and gates. Size: a project (new skill, new script, a guard in an existing skill). Amended 2026-12-16: the chart never chooses roadmap mode itself; a document of any size is one sprint unless the person types `--roadmap`.

## Intent and why

A test with a large microservices BRD (about 180 requirements) made `/rig:chart` decide on its own that the BRD "won't fit in one sprint". It charted a slice "this repo can build alone" and deferred every other rule as an `out-of-scope` line. Nothing in rig told it to do that and nothing checked it. A requirement was dropped by the agent where a person should have decided.

rig is meant for large programmes, so the answer is not a cap. rig must plan a whole BRD across sprints and units (services or modules), keep every requirement traceable from its BRD line to a sprint and a unit, and let only a named person defer one.

## Goals

- A new step, `/rig:roadmap <BRD path>`, turns a BRD of any size into an approved `roadmap.md`.
- Every BRD sentence, bullet and table row is accounted for: a requirement with a unit and a sprint, a deferral by a named person, a requirement owned outside this programme, or context.
- A roadmap is approved by a person and goes stale on any edit, like `approve chart-N`.
- `sdlc.ts roadmap slice <unit> <sprint>` writes one sprint's requirements for one unit as a file that `/rig:chart` takes as its PRD, from any path. No new cross-repo plumbing.
- `/rig:chart` can no longer defer a requirement on the agent's own authority, with no limit on PRD size.

## Non-goals (v1)

- Re-planning when the BRD changes. A changed BRD means a new roadmap run.
- Live status across repos. Status is a column a person or a script updates in the home repo.
- A registry of repos, or any rig state shared between repos.
- Any upper limit on the number of requirements.

## Anti-goals

- A cap that makes big programmes fail or split by hand.
- The agent choosing silently what to build now and what to drop.
- Editing generated files (roadmap rows quote the BRD word for word; slices are generated, never edited).

## Constraints

- This repo's CLAUDE.md applies: fix the harness; every behaviour has a spec that fails without it; only `npm run test:changed`; the harness size caps (5,000 lines overall, 3,450 for scripts only) hold, so the script must be small and reuse the ledger code in `scripts/prdformat.ts`.
- Chart's approval, ledger and gates stay per sprint, unchanged.
- A skill change needs a human-run eval or e2e: say which, in one line, and stop.

## Approaches considered

1. **Guard only**: `/rig:chart` refuses a PRD that is too big. Cheap, but the split stays manual with no traceability.
2. **Roadmap file in one home repo, slices that travel** (chosen): the roadmap holds every requirement with its unit and sprint; slices are plain PRDs charted in the unit's own repo.
3. **Full programme layer**: option 2 plus a repo registry, rolled-up cross-repo status and re-planning. Several projects, and it needs shared state rig doesn't have.

Chosen by the user: option 2, re-planning left out of v1.

## Design

**Where it lives.** In the repo where the architect runs `/rig:roadmap` (the home repo): `.rig/product/roadmap/source.md` (the BRD, copied unchanged and never edited), `roadmap.md` and `approval` data kept the way chart approvals are. Units may be a repo or a folder in a repo; the roadmap says which.

**roadmap.md.** A `## Units` section: one line per unit, `- <unit>: <repo or path> — <one-line scope>`. Then one row per BRD sentence, bullet or table row, quoted word for word, in one of these forms:
- `- R-12 source.md:140 "<quote>" unit=<unit> sprint=<N>` (planned)
- `- R-13 source.md:141 "<quote>" deferred: <when>, decided by <person> — <reason>`
- `- R-14 source.md:142 "<quote>" external: <owner outside this programme>`
- `- context source.md:10 "<quote>" — <why it is not a rule>`
A planned row may carry `depends=R-9` when it needs another unit's work first.

**Check (`sdlc.ts roadmap check`, deterministic, blocks approval).** Rules: `roadmap-unquoted` (BRD text no row quotes), `roadmap-misquote`, `roadmap-unassigned` (a rule row with no unit or no sprint), `roadmap-unit-unknown`, `roadmap-deferred-unnamed` (no `decided by` person), `roadmap-external-unowned`. The row format and the quote check reuse the ledger's.

**Reports (not blocks).** Rows per (unit, sprint), so a person sees a slice too large to chart in one sitting; a `depends` pointing at a later sprint than the row's own.

**Approval.** `/rig:approve roadmap`, human only, stale on any edit of `roadmap.md` or `source.md`.

**Slice (`sdlc.ts roadmap slice <unit> <sprint>`).** Refuses until the roadmap is approved. Writes `.rig/product/roadmap/slices/<unit>-sprint-<N>.md`: the verbatim quotes of that slice's planned rows with their R- ids, followed by a context list of rows owned by other units or marked external, so the chart does not invent them. Generated, never edited. A person copies it to the unit's repo and runs `/rig:chart <N> <path>`; chart's existing convert step turns it into rig's PRD format and keeps the R- ids in its ledger so a chart row traces to the BRD line.

**Skill (`skills/roadmap/SKILL.md`).** The architect reads the whole BRD, proposes units and the sprint assignment (each choice marked `(proposed at roadmap)`), writes `roadmap.md`, runs the check, fixes findings in one round, and ends with the approval command. With no `--ask` it asks nothing, as chart does.

**Chart guard.** `/rig:chart` must not write an `out-of-scope` row whose `decided by` is the agent. A deferral needs a named person: a roadmap row, or the person's answer in the same run. A new blocking chart-check rule, `deferral-unbacked`, reports an `out-of-scope` row with no such backing. The chart skill, when a PRD looks too big to review in one sitting, stops and recommends `/rig:roadmap` instead of slicing. No requirement count is read anywhere.

## Left to the builder

- Exact command names, file names and row syntax, as long as they reuse the ledger parser where they can.
- How `deferral-unbacked` tells a person from the agent (the roadmap's approval record, `S whoami`, or the answer log).
- The wording of the skill and the reports.
- Spec names and fixtures. The specs that must fail without the change: an unquoted BRD line, an unassigned row, an unnamed deferral, a slice before approval, a stale approval, and a chart deferral decided by the agent.

## Calls I made (check these)

- The architect proposes the sprint assignment and a person approves it.
- A slice is a verbatim excerpt that chart converts, not a finished PRD.
- Slice size and `depends` order are reports, not blocks, to honour "no upper limits".
- No `git commit` of this document yet.
