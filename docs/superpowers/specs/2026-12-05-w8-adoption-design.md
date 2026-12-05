# W8 adoption: a teammate's quickstart and a reference repo

Status: approved 2026-12-05. Wave W8 of `docs/proposals/2026-11-14-implementation-order.md`, trimmed by the maintainer.

## Intent
rig is meant for a large software organisation. W5 found no escapes, so the next step is adoption. The first adopter is a **teammate**
putting rig on a repo their team owns, by choice. Done when one teammate installs rig on their own repo from the quickstart, with no
help (the order doc's exit test, run by a person).

## Goals
- A one-page quickstart for a teammate's first hour on an existing repo.
- A reference repo a teammate can clone to see every rig artefact of a real brownfield change, before trying rig on their own code.

## Non-goals (the maintainer's decisions)
- **No floor-only package.** The full harness stays the only install. The floor already runs on all work and the change steps are opt-in.
- **No public marketplace submission.** An org installs from its own fork at project scope; the repo is already its own marketplace.
- No change to `/rig:init` defaults or to any harness behaviour.

## Anti-goals
- A quickstart that duplicates the README and drifts from it: it links to the README for anything past the first hour.
- A reference repo edited by hand: when the harness changes, it is regenerated.

## Approaches (reference repo)
- **A. Generate it from the Python journey (picked).** `tests/e2e/python-journey.mjs` already builds a uv app with rig from recorded
  artefacts, with no model cost: sprint 0 greenfield, then one brownfield change (`remove-item`) from start to merge, with the real git
  hooks. Free and repeatable. The "PR" is the recorded PR body and merge commit, since that run has no remote.
- B. A live run on a realistic repo: a real GitHub PR, but paid and stale after the next harness change.
- C. A folder in this repo: easy to keep, but cannot be cloned and tried as a repo.

## Design
1. **`docs/QUICKSTART.md`**, about one page:
   - Prerequisites: Node 22.18+, git, Claude Code; `gh` for PRs.
   - Install at project scope from the org's fork, with both commands; warn never to omit `--scope project`.
   - `/rig:init` on the existing repo (brownfield), then commit `.rig/`, `.claude/`, `CLAUDE.md` and `README.md`.
   - Make `rig-check` a required check, and add the CI review secret.
   - The first change: `/rig:start "<request>"`, then `/rig:pr`.
   - Point to the reference repo and to the README's user guide.
   - The README's Install section links to it in one line.
2. **A reference export on the Python journey:** `node tests/e2e/python-journey.mjs --reference DIR`. It runs the journey as today, then
   writes a clean copy of the built repo to `DIR` with its git history, ready to push. The copy:
   - has no sandbox paths in tracked files;
   - has a short `REFERENCE.md` saying what the repo is, which rig version made it, how to regenerate it, and where the brownfield
     change's artefacts are (`.rig/changes/remove-item/`).
   - The export logic sits in a small module with a sibling unit test (no uv or network), so `test:changed` covers it.
3. **Order doc:** W8's row and Results record the trimmed scope and the two decisions above.

## Left to the builder
The module's name and place under `tests/e2e/lib/`, how sandbox paths are found and rewritten, and the quickstart's wording.

## Left to the maintainer
- Where the reference repo is pushed (your GitHub or the org's), and pushing it.
- Running the exit test with a teammate.
