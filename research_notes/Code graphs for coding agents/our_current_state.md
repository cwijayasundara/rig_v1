# Our harness today (read from the code on 2026-12-16)

- The harness turns a PRD into a sprint of intents, builds each intent as a change, and gates it with checks and human approvals. Runs on Claude Code. Repos: mostly TypeScript/JavaScript and Python. The person is ANTICIPATING breakage across many sprints; none has been observed.
- PRD to code exists: `chart trace <N>` links each requirement of ONE sprint to behaviours, cases, tests and code files. Code files come from `git log` on the change's record folder, because record and code are committed together (scripts/charttrace.ts). File level, not symbol level.
- Code to PRD is missing: no command says which earlier requirements and tests sit behind a file about to change.
- Code to code exists: scripts/dependents.ts, a regex import search, reverse importers within 2 hops, JS/TS and Python, at most 5,000 source files, one repo. Non-relative JS imports (path aliases such as @/lib/x, workspace packages) return null and are not reported. It sees no links through HTTP, events or shared tables. Printed at plan approval and in the PR body.
- Explanation exists: a wiki of cited, hash-checked pages; stale pages warn only. Not shown to beat native search (a 2026-10-17 eval: 6/6 both ways, 37-file fixture, Haiku).
- A fuller map (`sdlc map`: a graph file, an impact check, affected tests) was planned as W6 and skipped, because evals showed 0 escaped traps. A repo too big to read whole was never tested. Its own exit rule: computed blast radius covers at least 95% of the files that must change; kill below 80%.
- Constraints: harness capped at 15,400 lines; thin and native first; measure then keep or cut; scripts decide and models advise; no service to run.
