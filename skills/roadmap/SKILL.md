---
name: roadmap
description: Plan a large BRD across sprints and units before charting - every requirement gets a unit and a sprint, or a named person defers it. For the architect.
argument-hint: '<BRD path> [--ask]'
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts *), Read, Grep, Glob, Write, Edit, AskUserQuestion
---
# Roadmap a BRD

`S` means `node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts`. Use this when a BRD or PRD is too big for one reviewable chart (a programme, many services). There is no size limit: you plan the whole BRD, you never cut it down. **No questions unless `--ask`**: answer each one as "you decide", mark the choice `(proposed at roadmap)`.

1. **Copy it.** `S roadmap init <BRD path>` copies the BRD unchanged to `.rig/product/roadmap/source.md` (a PDF or Word file is converted to Markdown first). It is never edited after that. A different BRD in the same repo is refused: re-planning is not supported yet.
2. **Units.** Read all of `source.md`. Propose the units (services or modules) and where each lives: `- <unit>: <repo name, or folder in this repo> — <one-line scope>` under `## Units` in `.rig/product/roadmap/roadmap.md`.
3. **Rows.** Under `## Rows`, one line for every sentence, bullet and table body row of `source.md` (a table row quoted as its cells joined by " | "; headings, fenced blocks and table headers are not rows), quoted word for word:
   - `- R-<n> source.md:<line> "<quote>" unit=<unit> sprint=<N> [depends=R-<m>,...]` a requirement to build; order sprints so a unit's `depends` come first, sprint 0 holds the walking skeleton and what everything else needs.
   - `- R-<n> source.md:<line> "<quote>" deferred: <when>, decided by <a person> — <reason>` only when a person told you so in this run or the BRD names who. You never decide a deferral: with no such person the rule gets a unit and a sprint.
   - `- R-<n> source.md:<line> "<quote>" external: <owner outside this programme>`
   - `- context source.md:<line> "<quote>" — <why it is not a rule>`
   Never invent a requirement, a number or an answer.
4. **Check.** `S roadmap check` and fix every BLOCK in one round; read the reports (a slice too large to review in one sitting, a dependency on a later sprint) and split or reorder where it helps.
5. **Hand over.** Say how many requirements went to each unit and sprint, and end with: a person reads `roadmap.md` beside `source.md`, then runs `/rig:approve roadmap`. After that, `S roadmap slice <unit> <N>` writes one unit's sprint as a file; in that unit's repo run `/rig:chart <N> <that file>`. Nothing is built or approved by this skill.
