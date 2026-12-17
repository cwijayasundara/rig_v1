# Requirement lookup and language server hint (design)

Date: 2026-12-17. Status: approved 2026-12-17. Size: a small change (one bug fix, one lookup, one printed line).
Background: `reports/Code graphs for coding agents.md`.

## Intent and why

rig builds large products over many sprints. The person expects later changes to break rules from earlier sprints; none has been seen yet. rig can follow a requirement to its code (`chart trace <N>`), but not a file back to its requirements, so an agent in sprint 7 is not told that a file carries a rule from sprint 2. Separately, agents find callers with text search, because nothing tells a person that Claude Code can use a language server.

## What is true today

- `chart trace <N>` covers one sprint. Its code files come from git: a change's record and its code are committed together (`scripts/charttrace.ts`, `codeOf`).
- **Bug, reproduced 2026-12-17.** Requirement ids restart in every sprint's PRD, but the test search (`testsNaming`) reads every test file. With AC-1.1 in two sprints and a test only for sprint 1, `chart trace 2` printed `✓ AC-1.1 → billing#B1 → TC-1 → tests/notes.test.ts` and `parity: MET`. Sprint 2 had no test.
- `approve <slug> --check` already prints the files and tests that import the planned files, and every plan runs it.
- No skill, script or template sets up a language server. `agents/evaluator.md` lists the `LSP` tool, which stays inactive without a plugin.
- Room left: the harness is 15,282 of 15,400 lines, and `scripts/sdlc.ts` is at its 500-line limit.

## Goals

1. `chart trace` never credits a requirement with another sprint's test.
2. Every plan shows the earlier requirements, and their tests, behind the existing files it will touch.
3. A person running `/rig:init` is told which language server plugin fits the stack, and whether its program is installed.

## Non-goals

- A stored graph, ledger, database or MCP server.
- Resolving import aliases in `dependents.ts`, and links between services. Both come next, as their own changes.
- Rules from changes with no charted intent (a free-text bugfix): they have no PRD row to show.
- Installing a plugin or a server for the person.
- A new blocking check. The lookup informs; the existing test checks still block.

## Anti-goals

- Output so long that the agent skips it.
- A silent gap: what the lookup cannot see, it says.

## Approaches

1. **Compute on demand from git** (chosen): nothing to go stale, and it reuses `chart trace`. File level, so shared files are noisy.
2. Store a ledger of requirement, files and tests: faster to read, but one more file to keep true.
3. A symbol-level index (SCIP or a graph tool): more precise, but a new dependency with no evidence yet that it prevents regressions.

For the language server: **a hint at init** (chosen), over turning the plugin on in the settings template. Each machine needs the server program, and cloud sessions do not start language servers.

## Design

**A. Fix the id clash.** When an id is used by one sprint only, any test naming it counts, as now. When several sprints use it, a test file that a change of another of those sprints committed, and no change of this sprint did, does not count. A test file no change owns still counts, so a test committed on its own never turns into a false gap. A test file committed by both sprints counts for both; that limit is stated in the code. (Amended while planning: the first wording also refused tests no change owns.)

**B. The lookup.** For the files in plan.md `## Files` (the spec's blast radius when there is no plan yet) that already exist, find the merged intents of every sprint whose commits touched them, leaving out the current change. `approve <slug> --check` and `dependents <slug>` print, after the importers:

```
earlier requirements: 2 of the 3 existing files this change touches carry rules from earlier intents. Keep them true.
- src/notes.ts: sprint 1 notes (AC-1.1, DR-1); tests: tests/notes.test.ts
- src/routes.ts: sprint 1 notes (AC-1.4); tests: none names it
- src/routes.ts: sprint 3 billing (AC-2.1, AC-2.2); tests: tests/billing.test.ts
The wording is in each sprint's requirements.md. 1 file an earlier change touched has since moved or gone, so its rules are not listed here.
```

- One row per file and intent. After 20 rows it prints the number left out; `dependents <slug> --json` gives all of them with the quotes.
- A greenfield change, or a repo with no merged chart, prints nothing.
- `skills/plan/SKILL.md` gains one sentence: read those rows, keep each rule true, and name under `## Tests` any of those tests whose expectation this change alters, with the requirement it proves.

**C. The language server hint.** Each stack pack gains `"lsp": { "plugin", "bin", "install" }`. `init --stack` prints one line with its other notes: the plugin to install and, when `bin` is not on the PATH, how to install it. It never fails. `skills/init/SKILL.md` copies the line into its closing table. The plan skill gains: before changing a shared function, find its references with the `LSP` tool when it is available, else Grep.

| Packs | Plugin | Program |
|---|---|---|
| node, angular | `typescript-lsp` | `typescript-language-server` |
| python | `pyright-lsp` | `pyright-langserver` |
| go | `gopls-lsp` | `gopls` |
| java-maven, java-gradle | `jdtls-lsp` | `jdtls` |
| dotnet | `csharp-lsp` | `csharp-ls` |
| rust | `rust-analyzer-lsp` | `rust-analyzer` |

## Specs that must fail without the change

- Two sprints share AC-1.1 and only sprint 1 has a test: `chart trace 2` is `NOT MET`.
- An id used in one sprint is still met by a test that a later change added.
- `approve --check` names the earlier sprint's requirement and test for a touched file, and leaves out the change's own.
- A moved file is counted in the last line; a greenfield change prints nothing; row 21 is counted, not printed.
- `init --stack` prints the hint with the program missing and with it present, and exits 0 both times.
- Every shipped pack has a complete `lsp` entry.

## Left to the builder

- Function names, and which script holds the lookup. `sdlc.ts` must not grow by a line.
- `untestedAcs` in `scripts/actrace.ts` uses the same test search at ship and in CI: fix it the same way, counting the files the branch changes as this sprint's own, and add a spec.
- The install text per language, taken from each plugin's README.

## Calls I made (check these)

- The lookup is a notice, not a gate.
- It lists rules for the files a change edits, not for the files that import them.
- Repos already set up do not get the language server line, because `init --stack` runs once. One README line covers them.
- About 60 lines of harness code, inside the caps. (Built: 77 lines, 15,359 of 15,400.)

## After the build

`npm run test:changed` only. The plan and init skills change, so a person should run `npm run e2e:scripted`, then `npm run e2e` when convenient.
