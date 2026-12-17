# Requirement lookup and language server hint: implementation plan

> **For agentic workers:** this repo's CLAUDE.md applies: implement inline (superpowers:executing-plans), no review stage. Steps use checkbox syntax.

**Goal:** stop a sprint being credited with another sprint's tests, show every plan the earlier requirements behind its files, and name the stack's language server plugin at init.

**Architecture:** one git read maps each change to the files its commits touched; `actrace.ts` uses it to judge which sprint a test belongs to, and a new `earlier.ts` inverts it for the files a plan touches. The language server is data in the stack packs, printed by `init --stack`.

**Tech stack:** TypeScript on Node, `node:test`, git.

**Spec:** `docs/superpowers/specs/2026-12-17-requirement-lookup-and-lsp-design.md`

## Global constraints

- Harness at most 15,400 lines (15,282 now); `scripts/sdlc.ts` stays at 500 lines; scripts at most 13,000 (12,787 now).
- Core scripts name no language tool: install commands live in `templates/stacks/`.
- The lookup and the hint never block and never change an exit code.
- Run only `npm run test:changed`; never `npm test`, e2e or an eval.

## Review focus

- A test committed on its own, with no change record: still counts (Task 1).
- A sprint 2 change that adds its test to sprint 1's test file: counts for sprint 2 at ship (Task 1).
- A plan that names a directory, not a file: its existing files are looked up (Task 2).
- A file an earlier change touched that was renamed: said, not dropped (Task 2).
- The server program is on the PATH: no install text (Task 3).

### Task 1: a test counts for its own sprint

**Files:** modify `scripts/actrace.ts`, `scripts/charttrace.ts`, `scripts/chart.ts` (export `allIntents`), `scripts/check.ts:196`, `scripts/pr.ts:109`; test `scripts/charttrace.spec.ts`, `scripts/actrace.spec.ts`.

**Produces:**
- `changeFiles(): Map<string, Set<string>>`: change slug to the files its commits touched, without `.rig/` and `.claude/`
- `testsOfSprint(paths: Paths): (id: string, sprint: number, own?: string[]) => string[]`
- `untestedAcs(slug: string, paths: Paths, own: string[]): string[]`

- [x] Spec: two sprints cite AC-1.1, only sprint 1 has a test; `chart trace 2` exits 1 with `merged, but no test names it`, `chart trace 1` is MET; a test no change owns then makes sprint 2 MET. See it fail.
- [x] Spec: `untestedAcs` finding at `check --at ship` for sprint 2's change when only sprint 1's test names the id; gone when the branch edits that test file. See it fail.
- [x] Implement; `codeOf` in `charttrace.ts` is replaced by `changeFiles`. Specs pass.

### Task 2: earlier requirements behind a plan's files

**Files:** create `scripts/earlier.ts`, `scripts/earlier.spec.ts`; modify `scripts/dependents.ts` (`cmdDependents` moves to `earlier.ts`), `scripts/sdlc.ts:194` and its imports, `skills/plan/SKILL.md`, `README.md`, `CHANGELOG.md`.

**Consumes:** `changeFiles`, `testsOfSprint`. **Produces:** `earlierLines(slug: string): string[]`, `cmdDependents(args: Args): void` (`--json` prints `{ touched, gone, rows }`).

- [x] Spec: `approve --check` prints `- src/notes.ts: sprint 1 notes (AC-1.1, DR-1); tests: tests/notes.test.ts`; the change's own intent is absent; a new file or a repo with no merged chart prints nothing.
- [x] Spec: a directory in the plan is expanded; a renamed file gives `1 file an earlier change touched has since moved or gone`; 21 rows print 20 and `1 more`; `--json` holds every row with its quote. See them fail.
- [x] Implement, add the plan skill sentence, document it. Specs pass.

### Task 3: the language server hint

**Files:** modify `scripts/stackpacks.ts`, `scripts/stackinit.ts`, all eight `templates/stacks/*.json`, `skills/init/SKILL.md`, `skills/plan/SKILL.md`, `README.md`; test `scripts/stackpacks.spec.ts`.

**Produces:** `StackPack.lsp: { plugin: string; bin: string; install: string } | null`; `lspNote(lsp: StackPack['lsp'], onPath: (bin: string) => boolean): string`.

- [x] Spec: every shipped pack has the three fields; a malformed `lsp` is a pack error; the note names the plugin, adds the install text only when the program is missing; `init --stack` prints it and exits 0. See it fail.
- [x] Implement. Specs pass.

### Task 4: verify

- [x] `npm run test:changed` passes; quote its output. Name `npm run e2e:scripted` as the run a person starts.
