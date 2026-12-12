---
name: start
description: Start or continue a change - write intent.md and spec.md with numbered behaviours. Use for any new request, a charted intent file, or /rig:start <slug> to continue one.
argument-hint: '"<request>" [--full] [--no-route] [--ask] | --from-diff ["<what it is for>"] | <slug> | .rig/product/sprints/sprint-<N>/intents/<slug>.md'
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts *), Read, Grep, Glob, Write, Edit, Agent, AskUserQuestion, Skill
---
# Start a change

!`node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts start-brief 2>&1 || true`

Show a `WARNING` line of the brief in one line. If `$ARGUMENTS` is empty, show the brief's ready intents as a numbered list and stop.

`S` means `node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts`.
1. **Which change.** If `$ARGUMENTS` names an existing `.rig/changes/<slug>/`, run `S activate <slug>` and continue at the first missing file below. Otherwise pick a kebab-case slug of at most five words and a type (`feature`, `bugfix`, `refactor`, `chore`). Strip `--full` and `--ask`; `--full` goes on `S new`.
   - Free text: `S new <slug> --type <type> --title "<one line>"`.
   - `--from-diff` (work already done): strip it, run `S new <slug> --from-diff --type <type> --title "<one line>"`, read each captured file before step 2; `spec.md` starts with them as its blast radius.
   - A charted intent (a bare `<slug>` with no change: Glob `.rig/product/sprints/*/intents/<slug>.md`): `S new <slug> --source <file> --title "<its heading>"`; if it refuses, print the reason and stop. Keep its behaviours in `spec.md` (same B-numbers), add only ones citing a requirement from its `prd:` list.
   - When `S new` reports `requirements.md`, read it (the PRD's own words; never edit it; no behaviour may contradict it).

   **Route.** Only for free text (not a slug, a charted intent, `--from-diff` or `--full`): strip `--no-route`, run `S route-check <type> '<request>'` as its own Bash call (single quotes, each `'` inside the request written `'\''`; append `--no-route` after the request when given), and say in one line: `Routed as <type>, path <quick|full> (<first reason>). Say "full" to take the full conversation.` If they say full before `/rig:approve`, run it again with `--no-route`, discard the seeded `spec.md` behaviours and run step 2 in full.
2. **Questions and spec.** A charted intent was questioned at chart: read the `settled:` line `S new` or `S activate` printed. `settled: yes`: ask nothing, go to step 3. `settled: no (<reasons>)`: ask only those reasons. No `settled:` line (free text, `--from-diff`): when the route said `route: quick` (a free-text `bugfix` or `refactor`), skip the `superpowers:brainstorming` call and the `AskUserQuestion` batch, seed `spec.md` from the request, and ask only if `## Open questions` would hold an item (a person answers it, never a default you record, except under `asks: none`). A `refactor` writes each behaviour as `unchanged: <what>`. When `.rig/wiki/index.md` exists, read the pages that name the files in play as recon: trust a page only through its `[path#symbol]` citations, and run `S wiki status` first, treating a stale page as a hint to read the cited code, never as fact.
   - Only with `--ask` (and the brief has no superpowers `WARNING`): invoke `superpowers:brainstorming` on the intent, opening with the design doc named by `design:` in `.rig/product/architecture.md` and `brief.md`. The design doc is frozen: a point that needs it changed goes under `## Open questions`. With `.rig/wiki/index.md`, run `S wiki status`; a stale page is a hint, never as fact.
   - Otherwise write spec.md yourself. With a person there and `asks:` not `none`, ask at most one `AskUserQuestion` batch of at most 4 (including each `C<n>` in `.rig/product/sprints/sprint-<N>/carried/<slug>.md`), then write.
   - A `--from-diff` change: for each thing the code does, ask whether the person wants it, and record only confirmed behaviours; unwanted code goes under `## Out of scope`.
   - Each carried `C<n>` ends in spec.md as a behaviour or under `## Out of scope` with the person's reason; only a person closes an open question (recommend an answer, never record one as decided), except under `asks: none`.

   **`asks: none`** (printed by `S new` and `S activate` when no person approves plans: the PR is the one human review) overrides step 2 for a charted intent: no `AskUserQuestion` or `superpowers:brainstorming`; decide each `settled: no` reason yourself, in spec.md, ending `(proposed at start)`; the PR lists them. For any change, an open question nobody is there to answer is not a stop: record your recommended answer under `## Decisions`, the line ending `(proposed at start)`, set `## Open questions` to `none` and carry on.
3. **intent.md and spec.md.** Fill `## Intent` of intent.md in at most 15 lines. Then write `spec.md`:
   - `## Behaviours`: one line per observable behaviour, `B1`, `B2`, … (a charted intent's numbers kept). Each gets a test that names its number, except one that only says a sensor stays clean: cite `[sensor: <ids>]`; a chore may write `none`.
   - For a change with no charted intent, walk `${CLAUDE_PLUGIN_ROOT}/templates/edge-cases.md`: write each applicable item's default as a behaviour unless the request, `brief.md`, a PRD or an ADR says otherwise; a default that needs a mechanism none of them names goes under `## Open questions`. A rule the request or `requirements.md` states keeps its words (never, always, at most, every number). An existing test states a rule too: Grep every test directory for what this change touches; each rule found is a behaviour in the test's words. When the request contradicts one, that is an open question whose recommended answer keeps the test's rule (never put an existing test's rule under `## Out of scope` or leave its test to fail).
   - `## Blast radius`: the files and directories this change may touch, one per line.
   - `## Out of scope`, and `## Open questions` (`none` once answered, or its default under `## Decisions`).
4. Run `S weight <slug>` and say the weight and its reasons in one line (`full` adds `weight: full` to the `intent.md` frontmatter). Then call the Skill tool: skill `rig:plan`, args `<slug>`, in this turn. Stop only while `## Open questions` has an item a person must answer (never under `asks: none`): list it and end with `Next: answer the open questions, then /rig:plan <slug>`.
