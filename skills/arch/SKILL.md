---
name: arch
description: Declare the layers of this codebase (which directory may import which) so the layering sensor and the stack's own analyser enforce them. Proposes a `rig-layers` block in architecture.md for a person to approve. Use when a repo has no enforced layers, when a design review finds an import crossing a boundary, or when the person says "stop X importing Y".
argument-hint: '[propose | check]'
effort: medium
allowed-tools: Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts arch propose), Bash(node --disable-warning=ExperimentalWarning ${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.ts arch gen), Read, Grep, Glob, Edit, AskUserQuestion
---
# Layers: $ARGUMENTS

Layers are the dependency direction the team intends. Nothing is enforced until a person approves the block, and you cannot approve it.

1. **Facts.** `sdlc.ts arch propose` lists the source directories and every import already between them as a draft `rig-layers` block that allows all observed imports: it records what the code does, not what it should.
2. **Judge each edge.** For every `allow A -> B` decide with the person whether it is intended: read `.rig/product/architecture.md` and the code, and ask the edges you cannot judge in one `AskUserQuestion` batch. Remove the mistakes; add `forbid <layer> -> <package>` for a framework a layer must not touch and `example <layer> <path>` pointing at one file that shows the right way.
3. **Write** it under `## Layers` in `.rig/product/architecture.md` in a fenced block tagged `rig-layers`: `layer <name> <glob>`, `allow A -> B, C`, `forbid A -> x, y`, `example <layer> <path>`. A layer with no `allow` line may import no other layer; a layer name's last literal directory is its token (at least 3 characters, unique).
4. **Validate.** `sdlc.ts arch gen` until no `[layers]` line is printed and it lists the derived rules.
5. **Hand over.** The person reviews the block and runs `/rig:approve arch`: approval writes the analyser config under `.rig/gen/` and baselines today's violations, so only new ones block. Editing the block later never loosens an approved rule; it starts a new proposal.

With `check`, run `sdlc.ts arch gen` and report the state: not configured, proposed, approved, or the block differs from the approval.

End with: `Next: review and approve the layers (you), then /rig:start for the next change`.
