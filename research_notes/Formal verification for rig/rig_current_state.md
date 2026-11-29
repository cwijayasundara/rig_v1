# Formal verification for rig: how the harness verifies agent-built code today

## Scope and method

Local read-only research of `the repository root` (branch main, HEAD ced19ce). No tests, e2e, evals or web fetches were run; the only file written is this note. Every citation is a file:line in the working tree. Paths are relative to the repo root; links go to the absolute file.

The Anthropic post (anthropic.com/research/formal-verification) was **not** read. The assignment was local-only, so nothing below compares rig with that post; the report writer must not attribute any claim to it.

**Headline for the report writer.** The request assumes rig verifies only with unit/integration tests and sensors. The repo already has more than that, but the extra layers are opt-in or advisory:

1. Mutation adequacy on each change's added lines, blocking at CI, on all eight stack packs (not on the python pack by default: see Q1 Gaps).
2. An opt-in **intent map** per change (`.rig/changes/<slug>/intent-map.md`) with a `## Formal command` slot (a checker that prints a JSON verdict and planted bugs per clause), an optional `## Property command` slot (hypothesis / fast-check style, labelled "sampled, not exhaustive"), and a `## Trusted` section of pinned dependencies. Built and merged 2026-11-07 per docs/HISTORY.md:626.
3. Black-box holdout cases hidden from the builder, and a "proof per behaviour" rule that needs a holdout case or journey step per behaviour.
4. No stack pack installs or runs a property-testing, model-checking or proof tool. No invariant feature. No Verus, Dafny, Lean, TLA+, Alloy, Kani or CrossHair execution path, only a CrossHair command-name recogniser in tests.

Constraints that limit any new kind are in Q5. The clearest one: the project decides by deterministic scripts and a person approves; models only advise.

## Q1. What are "sensors", where are they defined, who runs them?

### Takeaway
A sensor is one entry in `.rig/sensors.json` `sensors[]`: either a shell command with a cadence (`edit, turn, commit, ci, nightly`), a `blocks` flag and a one-sentence `guide`, or a named built-in. Stack packs in `templates/stacks/` supply the commands. One runner serves the Stop hook, git hooks, `verify`, the ship gate and CI, with cadence chosen per point.

### Cited Findings
- Cadence set and the sensor type: [scripts/registry.ts:7](../../scripts/registry.ts#L7) (cadences), [scripts/registry.ts:17](../../scripts/registry.ts#L17) (`RegistrySensor`: id, cmd, builtin, cadence, blocks, guide, timeoutMs, enabled, options, ratchet).
- Allowed keys: [scripts/registry.ts:40](../../scripts/registry.ts#L40) (`SENSOR_KEYS`), [scripts/registry.ts:41](../../scripts/registry.ts#L41) (`TOP_KEYS`: stack, gates, humanApproval, risk, contracts, holdout, mutation, proof, models, paths, sensors, policy, knownRed).
- Validation: kebab-case id, non-empty `cmd` for command sensors, reserved ids for harness findings, unknown keys rejected: [scripts/registry.ts:70-107](../../scripts/registry.ts#L70-L107); reserved list [scripts/registry.ts:14](../../scripts/registry.ts#L14).
- `secrets` and `harness-tamper` can never be disabled or made non-blocking: [scripts/registry.ts:15](../../scripts/registry.ts#L15), [scripts/registry.ts:92-93](../../scripts/registry.ts#L92-L93).
- Built-in sensor ids: [scripts/registry.ts:10](../../scripts/registry.ts#L10) (secrets, test-tamper, suppression, harness-tamper, size, layering, rules, red-proof, traceability, model-role); their default cadence and blocking flags: [scripts/registry.ts:26-37](../../scripts/registry.ts#L26-L37).
- Top-level registry type, including `proof: 'warn' | 'block'`, `mutation.minScore`, `holdout`, `contracts`: [scripts/registry.ts:23](../../scripts/registry.ts#L23); defaults [scripts/registry.ts:52-68](../../scripts/registry.ts#L52-L68) (proof defaults to `warn` at [scripts/registry.ts:61](../../scripts/registry.ts#L61), minScore 0.8 at [scripts/registry.ts:60](../../scripts/registry.ts#L60)).
- The registry is language-free by design: [scripts/registry.ts:1-2](../../scripts/registry.ts#L1-L2) ("Tool commands live in templates/stacks/").
- Eight stack packs: `templates/stacks/{node,python,rust,go,dotnet,java-maven,java-gradle,angular}.json`. Detection by marker files: [scripts/stackpacks.ts:63-66](../../scripts/stackpacks.ts#L63-L66). Node marker [templates/stacks/node.json:3](../../templates/stacks/node.json#L3) (`package.json`), Python [templates/stacks/python.json:3](../../templates/stacks/python.json#L3), Rust [templates/stacks/rust.json:3](../../templates/stacks/rust.json#L3) (`Cargo.toml`).
- Node pack sensors: lint (eslint, edit) [templates/stacks/node.json:8](../../templates/stacks/node.json#L8); types (tsc, turn) [templates/stacks/node.json:9](../../templates/stacks/node.json#L9); unit (`npm test`, turn) [templates/stacks/node.json:10](../../templates/stacks/node.json#L10); layers (dependency-cruiser, commit) [templates/stacks/node.json:11](../../templates/stacks/node.json#L11); duplication (jscpd, commit, ratchet down) [templates/stacks/node.json:12](../../templates/stacks/node.json#L12); sast (Semgrep, commit) [templates/stacks/node.json:13](../../templates/stacks/node.json#L13); coverage c8 line 80, ci, non-blocking [templates/stacks/node.json:14](../../templates/stacks/node.json#L14); audit [templates/stacks/node.json:15](../../templates/stacks/node.json#L15); mutation-diff (Stryker on changed lines, ci, blocking, 600 000 ms) [templates/stacks/node.json:16](../../templates/stacks/node.json#L16); nightly whole-repo mutation [templates/stacks/node.json:17](../../templates/stacks/node.json#L17). Node's holdout runner: `node --test {file}` [templates/stacks/node.json:4](../../templates/stacks/node.json#L4).
- Python pack: `mutation-diff` at [templates/stacks/python.json:15](../../templates/stacks/python.json#L15) is shipped with `"enabled": false`; a fit rule turns it on for uv projects at [templates/stacks/python.json:24](../../templates/stacks/python.json#L24); a fit rule asks for mutmut at [templates/stacks/python.json:20](../../templates/stacks/python.json#L20). Holdout runner [templates/stacks/python.json:4](../../templates/stacks/python.json#L4) (`uv run pytest`).
- Rust pack: `cargo check`, clippy, test on turn [templates/stacks/rust.json:8-10](../../templates/stacks/rust.json#L8-L10); cargo-mutants on changed lines [templates/stacks/rust.json:15](../../templates/stacks/rust.json#L15). Go, dotnet, java-maven, java-gradle and angular each define a `mutation-diff` on line 15 (angular on line 16): [templates/stacks/go.json:15](../../templates/stacks/go.json#L15), [templates/stacks/dotnet.json:15](../../templates/stacks/dotnet.json#L15), [templates/stacks/java-maven.json:15](../../templates/stacks/java-maven.json#L15), [templates/stacks/java-gradle.json:15](../../templates/stacks/java-gradle.json#L15), [templates/stacks/angular.json:16](../../templates/stacks/angular.json#L16).
- Layer rules by stack: [templates/layers/node.json](../../templates/layers/node.json), [templates/layers/python.json](../../templates/layers/python.json).
- The sensor runner: `runSensors` runs the command sensors due at one cadence, in order, inside one time budget, with per-sensor timeouts and ratchets: [scripts/check.ts:109-146](../../scripts/check.ts#L109-L146). `runChecks` assembles built-ins, contracts and command sensors: [scripts/check.ts:244-266](../../scripts/check.ts#L244-L266). The cadence per point: [scripts/check.ts:262](../../scripts/check.ts#L262) (edit to edit; fast to turn; commit to commit; otherwise ci). CLI entry: [scripts/check.ts:418-421](../../scripts/check.ts#L418-L421) (`check --at stop|commit|ship|ci`).
- Time budgets: [scripts/core.ts:48](../../scripts/core.ts#L48) (edit 60 s, stop 60 s, commit 600 s, ship 1 800 s, ci 1 800 s).
- Who runs what:
  - Stop and per-edit hooks: [hooks/hooks.json:18-28](../../hooks/hooks.json#L18-L28) (`hook stop`, 90 s), [hooks/hooks.json:41-51](../../hooks/hooks.json#L41-L51) (`post-edit` on Write|Edit|MultiEdit, 75 s). The hooks file says no hook runs on Bash: [hooks/hooks.json:2](../../hooks/hooks.json#L2).
  - Git hooks: `check --at commit` and `--at push`, per [DESIGN.md:100](../../DESIGN.md#L100); implementation [scripts/githooks.ts:1-177](../../scripts/githooks.ts#L1-L177).
  - `sdlc verify` (the change's own judge): [scripts/verify.ts:13-27](../../scripts/verify.ts#L13-L27) runs `runChecks` at point ship with `commands: 'full'`, then writes `verify.json` ([scripts/verify.ts:24](../../scripts/verify.ts#L24)).
  - `/rig:pr` refuses without a current, passing `verify.json`: [scripts/pr.ts:96](../../scripts/pr.ts#L96).
  - CI: [templates/rig-check.yml:147-152](../../templates/rig-check.yml#L147-L152) (`check --at ci --base ... --config-from ...`) and [templates/rig-check.yml:153-161](../../templates/rig-check.yml#L153-L161) (holdout). The checker and config are loaded from the base branch: [templates/rig-check.yml:120-132](../../templates/rig-check.yml#L120-L132).
  - rig's own repo CI runs the spec files and the scripted journey, not the sensors of a consumer: [.github/workflows/ci.yml:21-22](../../.github/workflows/ci.yml#L21-L22), [.github/workflows/ci.yml:52](../../.github/workflows/ci.yml#L52).

### Inferences
- A new verification kind that is a command with a verdict in its exit code (or a report parsed by `mutscore`-style code) needs no core change; it goes into a stack pack. Only a kind that needs new diff logic needs core code (see Q6).
- Each stack pack is a separate hand-maintained list of commands, so every new tool multiplies by eight packs.

### Gaps
- I did not read the full body of go, java, dotnet, angular packs beyond the mutation-diff line.
- Not traced: how `fit` rules merge `enabled` flags (python.json:15 disables a sensor that the fit rule at :24 later enables). The "all eight stacks" claim in CHANGELOG.md:48 is consistent with the grep, but the enablement path was not followed.

## Q2. How are specs, intents and acceptance criteria written, and linked to tests?

### Takeaway
The chain is PRD requirement ids (FR/AC/DR/NFR) -> intent (`## Behaviours` with B-numbers citing those ids) -> change `spec.md` (copied from the intent) -> tests that name each B-number (and AC ids). The link is checked by script (traceability, proof per behaviour, a lexical weakening check). A behaviour that only restates a blocking sensor can cite `[sensor: ...]` instead of a test. An opt-in intent-map adds per-clause formal and empirical rows.

### Cited Findings
- Intent template: frontmatter (`sprint, prd, depends, estimate_days, kind, owner, status, scope, touches`) [templates/intent-format.md:1-10](../../templates/intent-format.md#L1-L10); `## Interfaces` names contract and example files for boundary intents [templates/intent-format.md:33-35](../../templates/intent-format.md#L33-L35); `## Behaviours` format `- B1 (FR-3): ...`, an AC id may follow, and a `[sensor: <ids>]` suffix replaces a test [templates/intent-format.md:37-39](../../templates/intent-format.md#L37-L39); `## Failure behaviour` [templates/intent-format.md:41-43](../../templates/intent-format.md#L41-L43); `## Tests required` [templates/intent-format.md:45-47](../../templates/intent-format.md#L45-L47).
- Intent-to-change copy: `new` writes the change's `spec.md` `## Behaviours` from the intent's behaviours: [scripts/sdlc.ts:122](../../scripts/sdlc.ts#L122).
- Test naming rule: the test writer names each B-number and AC (`test_ac_1_2_...` or `AC-1.2`); `pr` refuses an intent that cites an AC no test names: [skills/build/SKILL.md:14](../../skills/build/SKILL.md#L14), [CHANGELOG.md:99](../../CHANGELOG.md#L99) (implementation `scripts/actrace.ts`).
- Traceability sensor (built-in, commit cadence, blocking): each behaviour needs a test that names it, unless a sensor cites it: [scripts/check.ts:216-221](../../scripts/check.ts#L216-L221); `[sensor: ...]` parsing [scripts/sensorcite.ts:1-6](../../scripts/sensorcite.ts#L1-L6); the rule's own default [scripts/registry.ts:35](../../scripts/registry.ts#L35).
- Proof per behaviour: `unproved()` requires each behaviour not traced by a sensor to be named by a holdout case or by an approved journey step written `<slug>#B<n>`: [scripts/proof.ts:31-44](../../scripts/proof.ts#L31-L44); finding severity from `registry.proof` (default warn): [scripts/proof.ts:46-49](../../scripts/proof.ts#L46-L49); run at ship and CI: [scripts/check.ts:257](../../scripts/check.ts#L257).
- Weakening check (lexical, warn only): compares the strong words (never, always, at most, at least, exactly, every, unique) and numbers of each cited requirement row with the behaviour text: [scripts/weaken.ts:1-4](../../scripts/weaken.ts#L1-L4), [scripts/weaken.ts:8-18](../../scripts/weaken.ts#L8-L18), [scripts/weaken.ts:31-45](../../scripts/weaken.ts#L31-L45). Surfaced by `approve --check` and `/rig:plan`: [scripts/weaken.ts:3](../../scripts/weaken.ts#L3).
- Hidden holdout cases: one black-box file per test-plan case, in `sprints/sprint-<N>/holdout/`, written at chart time and hidden from the builder: [scripts/holdout.ts:1-2](../../scripts/holdout.ts#L1-L2); the hook `holdout-guard` denies Read, Grep, Glob, Edit and Write on them: [hooks/hooks.json:94-100](../../hooks/hooks.json#L94-L100); the denial text: [scripts/holdout.ts:16](../../scripts/holdout.ts#L16); they run in `verify` ([scripts/verify.ts:21-23](../../scripts/verify.ts#L21-L23)) and in CI ([templates/rig-check.yml:153-161](../../templates/rig-check.yml#L153-L161)); the builder is told a failure names only a case id: [skills/test/SKILL.md:16](../../skills/test/SKILL.md#L16).
- Opt-in intent map: the plan skill writes `intent-map.md` with `## Said`, `## Decisions`, `## Map`, `## Formal`, `## Empirical`, `## Formal command`, optional `## Property command`, `## Trusted`, `## Not promised`: [skills/plan/SKILL.md:21](../../skills/plan/SKILL.md#L21). Opt-in: only when the person asks or a claim "a few tests cannot pin". Approval freezes the map with `freeze.json` (scenario hashes): [skills/approve/SKILL.md:18](../../skills/approve/SKILL.md#L18), [scripts/lifecycle.ts:20-21](../../scripts/lifecycle.ts#L20-L21), [scripts/lifecycle.ts:110](../../scripts/lifecycle.ts#L110); the plan approval refuses a map that has rule findings: [scripts/lifecycle.ts:80-84](../../scripts/lifecycle.ts#L80-L84).
- Map rule ids (21): [scripts/intentmap.ts:5](../../scripts/intentmap.ts#L5).
- The spec's `## Behaviours` is generated from the map and never hand-edited: [scripts/intentmap.ts:287-294](../../scripts/intentmap.ts#L287-L294), [skills/plan/SKILL.md:21](../../skills/plan/SKILL.md#L21).

### Inferences
- Behaviour-to-test linkage is by text (B-number in the test name, AC in the title), so a test can name a behaviour and still not prove it. The mutation score (Q3, Q4) and the holdout cases are the semantic checks.
- The intent map is the only place where a clause is linked to a formal verdict. A new formal kind would attach there (per clause, `C<n>`) rather than at the B-number level.

### Gaps
- The weakening check is lexical by its own description ([scripts/weaken.ts:3-4](../../scripts/weaken.ts#L3-L4)), so paraphrase defeats it.
- `docs/superpowers/specs/2026-11-07-intent-map-design.md` (cited by [scripts/lifecycle.ts:20](../../scripts/lifecycle.ts#L20) and [docs/HISTORY.md:621](../../docs/HISTORY.md#L621)) is not in the tree. Its content is available only as the summary in [docs/HISTORY.md:621-627](../../docs/HISTORY.md#L621-L627).

## Q3. Evaluator, unit and integration tests, and anti-cheating

### Takeaway
`rig:evaluator` (Opus, `agents/evaluator.md`) is advisory and reads charts, change plans and test plans. It does not review code diffs. Test integrity is enforced by deterministic checks: tamper patterns, frozen test hashes, red-proof on the base, mutation score on changed lines, hidden holdout cases, and a CI judge that uses the base branch's checker. The one semantic check that can catch a weak test is the mutation score.

### Cited Findings
- Evaluator: Opus, read-only tools, `maxTurns: 30` ([agents/evaluator.md:4-7](../../agents/evaluator.md#L4-L7)); "advises, never edits" ([agents/evaluator.md:10](../../agents/evaluator.md#L10)); a finding is kept only at 80% confidence or more ([agents/evaluator.md:13](../../agents/evaluator.md#L13)); the diff is out of its scope: "A change's diff is reviewed by the /rig:pr reviewer and security pass, not here" ([agents/evaluator.md:3](../../agents/evaluator.md#L3)). Nine finding categories: scope, coverage, duplication, concerns, answers, sequence, cases, weakened, ledger ([agents/evaluator.md:14-22](../../agents/evaluator.md#L14-L22)).
- Test-tamper patterns (added lines in test files): skip/only/todo, x-prefixed, f-prefixed, pytest and unittest skip, JUnit @Disabled, Go t.Skip, retry-until-pass (jest.retryTimes, @flaky, `retries: N`), RSpec pending: [scripts/sensors.ts:9-19](../../scripts/sensors.ts#L9-L19).
- Test-tamper checks: test file deleted ([scripts/sensors.ts:101](../../scripts/sensors.ts#L101)); assertion count dropped across the test diff ([scripts/sensors.ts:110-114](../../scripts/sensors.ts#L110-L114)); lowered thresholds in config ([scripts/sensors.ts:64-78](../../scripts/sensors.ts#L64-L78)); mutation-tool config edited ([scripts/sensors.ts:80-86](../../scripts/sensors.ts#L80-L86)); rewritten snapshot is a warning ([scripts/sensors.ts:117](../../scripts/sensors.ts#L117)). Entry point: [scripts/sensors.ts:92](../../scripts/sensors.ts#L92).
- Frozen tests: the test writer's hand-off hashes go in an append-only `tests.freeze.jsonl` ([scripts/testfreeze.ts:1-2](../../scripts/testfreeze.ts#L1-L2), row type [scripts/testfreeze.ts:14](../../scripts/testfreeze.ts#L14)); a frozen file that changes is a test-tamper block ([scripts/testfreeze.ts:76](../../scripts/testfreeze.ts#L76)); the formal checker named by `## Formal command` is frozen too, even outside the test paths ([scripts/testfreeze.ts:33-36](../../scripts/testfreeze.ts#L33-L36)); the build sequence is [skills/build/SKILL.md:14-16](../../skills/build/SKILL.md#L14-L16); CHANGELOG entry [CHANGELOG.md:50](../../CHANGELOG.md#L50).
- Harness protection: `harness-tamper` blocks edits to `sensors.json`, `rules.json` and frozen contract files ([scripts/registry.ts:30](../../scripts/registry.ts#L30)); a Bash-made harness edit is detected ([scripts/sensors.ts:260](../../scripts/sensors.ts#L260)); a contract frozen by approval that changed is a block ([scripts/contracts.ts:64](../../scripts/contracts.ts#L64)); at CI, plan-gate, plan-check, draft and contracts are never waivable, and harness-tamper on harness files is never waivable ([scripts/check.ts:165-166](../../scripts/check.ts#L165-L166)); CI ignores a PR's own waivers ([scripts/check.ts:159](../../scripts/check.ts#L159)).
- Agent-requested waivers exist for most sensors: [skills/test/SKILL.md:18](../../skills/test/SKILL.md#L18) lets the builder request a waiver (including a holdout waiver) and continue to PR, while plan-gate, harness-tamper, contracts and secrets are excluded: [scripts/core.ts:295](../../scripts/core.ts#L295) (`UNREQUESTABLE`).
- Red-proof: a feature's or bugfix's new tests must fail on the base; a refactor's must pass there: [scripts/check.ts:181-207](../../scripts/check.ts#L181-L207), mode choice [scripts/check.ts:225](../../scripts/check.ts#L225), run at ship [skills/test/SKILL.md:15](../../skills/test/SKILL.md#L15).
- Mutation scoring: `mutscore` counts `Ignored` as survived ([scripts/mutscore.ts:11-12](../../scripts/mutscore.ts#L11-L12)) and refuses a report whose baseline did not pass ([scripts/mutscore.ts:16-19](../../scripts/mutscore.ts#L16-L19)).
- Testing rules: red first, behaviour not implementation, never weaken a test to get green, fake only at the boundary, flaky is a bug not a rerun, "coverage counts lines run, not behaviours proven": [guides/testing.md:9-15](../../guides/testing.md#L9-L15), [guides/testing.md:20](../../guides/testing.md#L20), [guides/testing.md:32](../../guides/testing.md#L32).
- Coverage is non-blocking in the node pack: [templates/stacks/node.json:14](../../templates/stacks/node.json#L14).
- Agent write-protection: `deny` rules for evidence files and `ask` rules for `sensors.json`, `rules.json`, `.claude/settings.json`, CODEOWNERS etc.: [templates/settings.json:43-47](../../templates/settings.json#L43-L47) (ask), [templates/settings.json:62-66](../../templates/settings.json#L62-L66) (deny, e.g. `.env`); CHANGELOG summary [CHANGELOG.md:174](../../CHANGELOG.md#L174).

### Inferences
- Anti-cheat is mostly lexical plus hash-based: it detects a skip or a deleted assertion, not a test that asserts the wrong thing. The mutation score is the only check of test strength, and its ceiling is the quality of the planted mutants.
- The evaluator is not on the code path; it is a cost-limited Opus step for artifacts (charts, plans, test plans).

### Gaps
- Not checked: whether `eval/` results measure escapes of tests that pass but prove nothing (a lift study exists only as docs; see Q4).

## Q4. Existing property-based, mutation, invariant, contract and formal support (grep results)

### Takeaway
Four kinds exist in code: (a) mutation adequacy on changed lines, blocking at CI, on all eight stacks (python only when the uv branch is enabled, see Q1); (b) contract validation (OpenAPI/JSON examples) run at ship and CI; (c) an opt-in intent map with a `## Formal command` slot that must print a JSON verdict and planted bugs per clause, plus an optional `## Property command` slot run once at ship; (d) holdout and journey checks. Property-based testing is guidance only (guides/testing.md) with no installed tool. Invariants are not a feature. No formal prover or model checker is wired in.

### Cited Findings
- Mutation: the changed-line scorer `sdlc mutscore`, with parsers for Stryker, Stryker-net, PIT, cargo-mutants, mutmut and go-mutesting: [scripts/mutscore.ts:1-2](../../scripts/mutscore.ts#L1-L2), [scripts/mutscore.ts:7](../../scripts/mutscore.ts#L7). Score on changed lines; below `mutation.minScore` it exits 1: [CHANGELOG.md:48](../../CHANGELOG.md#L48); README [README.md:99](../../README.md#L99).
- Changed-line placeholders for command sensors: `{changed}` and `{changed-lines}`, passed from the branch diff: [CHANGELOG.md:97](../../CHANGELOG.md#L97); the change's file and line list is built at [scripts/check.ts:263](../../scripts/check.ts#L263).
- Property tier: `## Property command` (one line, a hypothesis or fast-check suite over the pure core). Run once at ship; exit 0 passes with the label `(evidence, sampled, not exhaustive)`; a non-zero exit is `property-failed`: [scripts/intentmap.ts:254-261](../../scripts/intentmap.ts#L254-L261), label constant [scripts/intentmap.ts:255](../../scripts/intentmap.ts#L255), rule id [scripts/intentmap.ts:5](../../scripts/intentmap.ts#L5); the plan skill describes it: [skills/plan/SKILL.md:21](../../skills/plan/SKILL.md#L21).
- Property guidance: "State a law, then try to break it" (round trip, invariant, idempotency, equivalence) for parsers, serialisers, migrations, retries and optimised paths; "a seeded loop of a few hundred cases when none is installed": [guides/testing.md:21](../../guides/testing.md#L21). No stack pack, layer file or template installs hypothesis, fast-check, proptest or similar (grep of `templates/` for these names: no matches).
- Formal command contract: the checker's last stdout line must be JSON `{"clauses": {...}, "mutants": [...]}`; non-zero exit or bad JSON fails closed as `formal-failed`: [scripts/intentmap.ts:232-233](../../scripts/intentmap.ts#L232-L233), [scripts/intentmap.ts:277-284](../../scripts/intentmap.ts#L277-L284).
- Per-clause adequacy: every formal clause needs at least one planted bug (`unmutated`), and a planted bug that still holds makes the clause `vacuous` unless a person adjudicates it as a non-bug: [scripts/intentmap.ts:161-175](../../scripts/intentmap.ts#L161-L175); adjudication keyed by mutant id and clause: [scripts/intentmap.ts:19-25](../../scripts/intentmap.ts#L19-L25).
- Ship re-runs the formal command once and judges its verdicts: [scripts/intentmap.ts:278-279](../../scripts/intentmap.ts#L278-L279); the ship wrapper and its timeout (at least 10 min): [scripts/intentmapio.ts:53-67](../../scripts/intentmapio.ts#L53-L67), [scripts/intentmapio.ts:64](../../scripts/intentmapio.ts#L64); called from the change's ship verdicts: [scripts/check.ts:223](../../scripts/check.ts#L223) (`shipVerdicts`, called from [scripts/check.ts:258](../../scripts/check.ts#L258)).
- Binding check: the checker must reach a changed source file, else `formal-targets-diff`: [scripts/intentmap.ts:249-252](../../scripts/intentmap.ts#L249-L252); target resolution (interpreter scripts, imports up to three levels, Python and JS/TS only, plus a CrossHair command form): [scripts/intenttargets.ts:1-6](../../scripts/intenttargets.ts#L1-L6), [scripts/intenttargets.ts:35-37](../../scripts/intenttargets.ts#L35-L37), [scripts/intenttargets.ts:88-93](../../scripts/intenttargets.ts#L88-L93), [scripts/intenttargets.spec.ts:26](../../scripts/intenttargets.spec.ts#L26).
- Trusted boundary: each `name()` a formal clause leans on must be a `## Trusted` entry with a `pin:` command, or an empirical scenario subject; the pin is not run by the map check: [scripts/intentmap.ts:102-112](../../scripts/intentmap.ts#L102-L112).
- Ledger: a scenario that says `pass` must have a matching ledger line (same run id, command, commit, exit 0): [scripts/intentmap.ts:238-247](../../scripts/intentmap.ts#L238-L247).
- Receipt wording: "evidence, not proof" in the PR's `## Intent map` section: [scripts/prbody.spec.ts:187](../../scripts/prbody.spec.ts#L187), plan entry [docs/HISTORY.md:473](../../docs/HISTORY.md#L473).
- Worked example (the oracle's fixture): a finite login model enumerates an 84-world grid ([eval/fixtures/intent-map/login/model.py:1-7](../../eval/fixtures/intent-map/login/model.py#L1-L7), [eval/fixtures/intent-map/login/model.py:44-58](../../eval/fixtures/intent-map/login/model.py#L44-L58); grid size per [docs/HISTORY.md:625](../../docs/HISTORY.md#L625)); five planted bugs in [eval/fixtures/intent-map/login/mutants.json:2-6](../../eval/fixtures/intent-map/login/mutants.json#L2-L6); the oracle says the finite grid is enumerated and "a later property that is not finite uses the formal command" ([eval/intent-map.mjs:1-3](../../eval/intent-map.mjs#L1-L3)).
- Contracts: `contracts.ts` validates then runs contract commands; examples under a contract's `examples/` must match status: [scripts/contracts.ts:1-2](../../scripts/contracts.ts#L1-L2); rule text [guides/contracts.md:16](../../guides/contracts.md#L16); `contracts-check` in the command list [README.md:288](../../README.md#L288).
- Naming collision: `scripts/proof.ts` is "proof per behaviour" (a traceability rule), not a formal proof: [scripts/proof.ts:1](../../scripts/proof.ts#L1).
- Invariants: the word appears only in documentation headings and CHANGELOG prose ("Contracts/invariants", [docs/HISTORY.md:111](../../docs/HISTORY.md#L111)), not as a feature.
- Formal tools considered and rejected: PDD Kit "no public installer, Verus/Rust only", CrossHair "as dependency (opt-in via formal command)": [docs/HISTORY.md:624](../../docs/HISTORY.md#L624); "Verus-only PDD trial" and the 2026 literature on guarantees breaking under refactors: [docs/HISTORY.md:630-631](../../docs/HISTORY.md#L630-L631); TLA+ listed among rejected options in the earlier decision at [docs/HISTORY.md:86](../../docs/HISTORY.md#L86).
- Prior internal research on the same topic: `research_notes/AI native SDLC with coding agents/verification_and_trust.md` (dated 2026-11-07). It gives a verification ladder (tests, property tests, mutation, then machine-checked proofs) [research_notes/AI native SDLC with coding agents/verification_and_trust.md:5-13](../../research_notes/AI native SDLC with coding agents/verification_and_trust.md#L5-L13), describes PDD Kit as Verus-only [research_notes/AI native SDLC with coding agents/verification_and_trust.md:23-34](../../research_notes/AI native SDLC with coding agents/verification_and_trust.md#L23-L34), and says its "honest weak point is the spec" [research_notes/AI native SDLC with coding agents/verification_and_trust.md:43-44](../../research_notes/AI native SDLC with coding agents/verification_and_trust.md#L43-L44). Those claims are its own sources and were not re-verified here.
- Lift evidence: the intent map's live lift arm (hidden checks, e.g. "refuse everyone", "email loses") was not built: [docs/HISTORY.md:627](../../docs/HISTORY.md#L627); "the lift arm decides whether the map earns its cost": [docs/HISTORY.md:635](../../docs/HISTORY.md#L635). rig as a whole shows no measured lift over a bare model: [README.md:175](../../README.md#L175).

### Inferences
- The formal tier is a contract for an external checker, not a bundled tool. Any model checker or prover works if a wrapper prints the JSON verdict and names the source it checks.
- Property tests are not enforced. Adding a sensor that runs hypothesis or fast-check would also need a stack-pack entry per language.

### Gaps
- The Python `intent-map` oracle and its `formal.py` path were not run (no execution allowed), so the 84-world and mutant results are as documented, not observed here.
- Journeys (`scripts/journey.ts`, `scripts/app.ts`, `templates/verify/lib.mjs`) are a separate approved-driver verification kind used by proof and CI; not read in depth.
- `docs/proposals/2026-10-08-why-slow-and-the-fix.md` and `docs/superpowers/specs/2026-11-07-intent-map-design.md` are cited but absent from the tree.

## Q5. Cost and time constraints a new verification step must respect

### Takeaway
The binding constraints are written in CLAUDE.md and docs/GOAL.md. New code must cite a reason from a short list; deterministic checks cost zero tokens and run at fixed cadences; a change's own review budget is at most 3 subagent launches and 30 minutes; developers run only the changed unit specs. The stated metric is escaped defects per dollar, and no formal or property tier has been measured.

### Cited Findings
- Origin of the rules: one week of building this repo cost $1k and 3 hours per change: [CLAUDE.md:5](../../CLAUDE.md#L5) (cites `docs/proposals/2026-10-08-why-slow-and-the-fix.md`, which is not in the tree).
- Coordinator model and context: keep under 100k; never Opus as coordinator: [CLAUDE.md:13](../../CLAUDE.md#L13), [CLAUDE.md:20](../../CLAUDE.md#L20).
- No review by default; review only when asked and only of changed lines: [CLAUDE.md:23-28](../../CLAUDE.md#L23-L28). Budget per Spec-2-sized change: at most 3 subagent launches, under 30 minutes: [CLAUDE.md:28](../../CLAUDE.md#L28).
- Briefs at most 60 lines: [CLAUDE.md:32](../../CLAUDE.md#L32).
- Only changed unit specs run; `npm run test:changed`: [CLAUDE.md:37-39](../../CLAUDE.md#L37-L39). Never start `npm test`, e2e or evals; name the one a change needs in one line and stop: [CLAUDE.md:41](../../CLAUDE.md#L41), [CLAUDE.md:46](../../CLAUDE.md#L46) (`npm run e2e` is a 20-minute live run; the test-duration claims are in that paragraph).
- Native first; new code needs a reason from a fixed list; "Models advise, scripts decide. No hook calls a model.": [docs/GOAL.md:35-43](../../docs/GOAL.md#L35-L43).
- Measure, then keep or cut; the metric is escaped defects per dollar with rig on: [docs/GOAL.md:44-45](../../docs/GOAL.md#L44-L45), [docs/GOAL.md:13-16](../../docs/GOAL.md#L13-L16).
- Cadence follows model grade: sensors run continuously for cheaper models and as a final gate for stronger ones; the Claude claim is a hypothesis: [docs/GOAL.md:46-48](../../docs/GOAL.md#L46-L48).
- Bounded context and cost: Sonnet main thread and generators, Haiku reads, Opus for charts, one review per change: [docs/GOAL.md:49-50](../../docs/GOAL.md#L49-L50).
- Zero-token deterministic checks: [DESIGN.md:28](../../DESIGN.md#L28). Opus advisor turned off to save cost: [DESIGN.md:79](../../DESIGN.md#L79); the earlier Prism build cost about $525-554: [DESIGN.md:7](../../DESIGN.md#L7).
- Measured costs of rig against bare models on one task: rig with Haiku $0.087 and 8.2 min; bare Haiku $0.032 and 2.4 min; bare Sonnet $0.212 and 0.9 min: [README.md:57](../../README.md#L57), [README.md:61](../../README.md#L61), [README.md:175](../../README.md#L175).
- The 2026-11-14 implementation-order proposal records that the full workflow arm (rig-start) cost 7 to 10 times more and took 7 to 12 times longer than rig-on, and that rig-on caught every trap at 1/7 to 1/10 of the cost: [docs/proposals/2026-11-14-implementation-order.md:27](../../docs/proposals/2026-11-14-implementation-order.md#L27), [docs/proposals/2026-11-14-implementation-order.md:54-57](../../docs/proposals/2026-11-14-implementation-order.md#L54-L57); GOAL.md records the same decision: [docs/GOAL.md:10-12](../../docs/GOAL.md#L10-L12).
- Sensor time budgets: [scripts/core.ts:48](../../scripts/core.ts#L48); hook timeouts [hooks/hooks.json:24](../../hooks/hooks.json#L24), [hooks/hooks.json:48](../../hooks/hooks.json#L48); mutation-diff timeout 600 000 ms [templates/stacks/node.json:16](../../templates/stacks/node.json#L16); intent-map ship command at least 600 000 ms [scripts/intentmapio.ts:64](../../scripts/intentmapio.ts#L64).
- Opus is used for the evaluator and for review only when asked: [agents/evaluator.md:5](../../agents/evaluator.md#L5), [CLAUDE.md:23-28](../../CLAUDE.md#L23-L28).

### Inferences
- A formal or property step that runs at ship or CI, with no model call, fits the GOAL rules and the time budget only if it stays under about 10 minutes and adds no approval path. The current formal and property slots already meet that shape.
- Any new step that needs a model (an LLM reviewer of formal output, or an Opus pass per change) breaks the one-review-per-change rule unless the person asks for it.
- The project has no measured benefit for the intent map, so any new tier should ship behind an eval arm first (GOAL rule 4).

### Gaps
- No measured cost or time figures exist for the intent map or mutation-diff on real repos in the tree; `eval/results/` was not searched for them.

## Q6. Extension points for a new verification kind

### Takeaway
Four places take a new kind without new core logic, in increasing cost: (1) a command sensor in a stack pack; (2) a `## Formal command` or `## Property command` line in a change's intent map (already the designed slot for an external checker); (3) a new built-in (registry id, defaults, sensor logic, and check wiring); (4) a new top-level registry section (parser, TOP_KEYS, reserved ids, its own gate). Any of them must keep the freeze, the base-branch CI judge and the ship recompute.

### Extension point table

| Kind of addition | Where it plugs in (file:line) | What it needs | Fit with current rules |
|---|---|---|---|
| Command sensor (lint-style, a checker run per file or per change) | [templates/stacks/node.json:8-17](../../templates/stacks/node.json#L8-L17) pattern; registry parse [scripts/registry.ts:70-107](../../scripts/registry.ts#L70-L107) | A stack-pack entry with cmd, cadence, blocks, guide; placeholder `{changed}`/`{changed-lines}` if per change (CHANGELOG [CHANGELOG.md:97](../../CHANGELOG.md#L97)) | Zero tokens; the easiest route; one entry per pack |
| Formal checker for a change | `## Formal command` read at [scripts/intentmap.ts:90](../../scripts/intentmap.ts#L90); ship run [scripts/intentmap.ts:278](../../scripts/intentmap.ts#L278); target check [scripts/intentmap.ts:249-252](../../scripts/intentmap.ts#L249-L252) | Last stdout line JSON `{clauses, mutants}`; one planted bug per clause; command must reach a changed source file (Python and JS/TS imports resolved, others need a named file: [scripts/intenttargets.ts:35-37](../../scripts/intenttargets.ts#L35-L37)) | Already a slot; a Dafny, Verus, Lean or TLA+ wrapper prints the JSON; not yet a proof of anything, only what the checker covers |
| Property run | `## Property command` at [scripts/intentmap.ts:91](../../scripts/intentmap.ts#L91), run at [scripts/intentmap.ts:259](../../scripts/intentmap.ts#L259) | One command, exit 0 passes, labelled sampled | Already a slot; needs a package and seed policy (guides/testing.md:21) |
| Frozen checker | [scripts/testfreeze.ts:33-36](../../scripts/testfreeze.ts#L33-L36) | Nothing new; the checker's first script file is hashed | Keeps the judge out of the implementer's hands |
| New built-in sensor | ids [scripts/registry.ts:10](../../scripts/registry.ts#L10), defaults [scripts/registry.ts:26-37](../../scripts/registry.ts#L26-L37), logic in [scripts/sensors.ts](../../scripts/sensors.ts) or [scripts/check.ts](../../scripts/check.ts) (`builtinsApplied` at [scripts/check.ts:267](../../scripts/check.ts#L267)) | Diff logic, tests, reserved id ([scripts/registry.ts:14](../../scripts/registry.ts#L14)) | Deterministic; needs spec tests |
| New top-level registry section (like `mutation` or `holdout`) | `Registry` type [scripts/registry.ts:23](../../scripts/registry.ts#L23); TOP_KEYS [scripts/registry.ts:41](../../scripts/registry.ts#L41); defaults [scripts/registry.ts:52-68](../../scripts/registry.ts#L52-L68) | Parser, default, validation, and a gate call site | Heaviest; the registry is the trust anchor, so a change to it is harness-tamper territory |
| New mutation tool | `TOOL` regex and parser [scripts/mutscore.ts:7](../../scripts/mutscore.ts#L7), [scripts/mutscore.ts:14-25](../../scripts/mutscore.ts#L14-L25) | A report parser that returns killed and survived per line | Light; stack pack entry as above |
| New approval-time or plan-time check | the intent-map plan check called from approval, [scripts/lifecycle.ts:80-84](../../scripts/lifecycle.ts#L80-L84) | A call from the approve path | Human-gate adjacent; keep it deterministic |
| Gate at ship or CI | `shipVerdicts` [scripts/check.ts:223](../../scripts/check.ts#L223); verify [scripts/verify.ts:20](../../scripts/verify.ts#L20); CI [templates/rig-check.yml:147-152](../../templates/rig-check.yml#L147-L152) | A finding with a severity; a fix line | Non-waivable at CI only for the listed sensors ([scripts/check.ts:165-166](../../scripts/check.ts#L165-L166)) |
| Model-based reviewer of formal output | `agents/evaluator.md` categories [agents/evaluator.md:14-22](../../agents/evaluator.md#L14-L22) | A new category or mode | Opus cost; only when asked (CLAUDE.md:23-28) |

### Cited Findings
- Command sensors run inside the same runner at their cadence, so a formal or property command with `cadence: ci` runs at verify and CI: [scripts/check.ts:262](../../scripts/check.ts#L262), [scripts/check.ts:264](../../scripts/check.ts#L264).
- Intent-map findings become block findings with a fix line: [scripts/intentmapio.ts:66](../../scripts/intentmapio.ts#L66), fix text table [scripts/intentmapio.ts:70-76](../../scripts/intentmapio.ts#L70-L76).
- Human-only steps: approval and waiver are person-only: [skills/approve/SKILL.md:5](../../skills/approve/SKILL.md#L5), [scripts/core.ts:295](../../scripts/core.ts#L295).

### Inferences
- Lowest-risk route for a formal tier: a per-change checker in the `## Formal command` slot, frozen by tests-freeze, with the JSON contract as the only interface. It needs no core change, but only for Python and JS/TS imports is the target check automatic. For other languages, the command must name its source file.
- Highest-value gap to close first: the intent-map is opt-in and not described in README.md (README mentions it only in the command list at [README.md:288](../../README.md#L288)). Any claim that rig verifies formally has to say this.
- Any new tier needs an eval arm that measures escapes per dollar (GOAL rule 4), since the existing map has none.

### Gaps
- No spec or test in the repo exercises a non-Python, non-JS formal checker end to end; the claim that such a checker is accepted by the target check is an inference from [scripts/intenttargets.ts:35-37](../../scripts/intenttargets.ts#L35-L37) and was not run.
- The shape of a Dafny, Verus or Lean verdict line was not tested against the JSON contract.

## Doc drift and inconsistencies found

- CLAUDE.md:5 and docs/GOAL.md:50 cite `docs/proposals/2026-10-08-why-slow-and-the-fix.md`; the file is not in the tree (`git ls-files docs/proposals` lists only 2026-11-14).
- The intent-map design spec and the incorporations spec (2026-11-07 and 2026-11-08) are cited by code ([scripts/lifecycle.ts:20](../../scripts/lifecycle.ts#L20), [scripts/intenttargets.ts:1](../../scripts/intenttargets.ts#L1)) and by the history ([docs/HISTORY.md:621-634](../../docs/HISTORY.md#L621-L634)), but neither file is in the tree.
- docs/HISTORY.md:627 lists "formal checker not hashed" as open on 2026-11-07; code now freezes the checker ([scripts/testfreeze.ts:33-36](../../scripts/testfreeze.ts#L33-L36), [CHANGELOG.md:50](../../CHANGELOG.md#L50)). Resolved in code, the history was not updated.
- The python pack's `mutation-diff` is `"enabled": false` at [templates/stacks/python.json:15](../../templates/stacks/python.json#L15), while CHANGELOG.md:48 and README.md:99 say every stack has a blocking mutation-diff. The enablement path (fit rule) was not traced (see Q1 Gaps).
- CLAUDE.md's "rig:evaluator" name is `agents/evaluator.md`: consistent, no issue found.
- Name collision: `proof.ts` (proof per behaviour) versus formal proof in any new work: [scripts/proof.ts:1](../../scripts/proof.ts#L1).

## What was not checked (for the report writer)

- No commands run: no tests, e2e, evals or `npm run typecheck`, per CLAUDE.md:41.
- Not read in full: scripts/sdlc.ts command table beyond the intent and tests commands (sdlc.ts:481-482), scripts/githooks.ts, scripts/journey.ts, scripts/app.ts, the rig-check workflow top half (templates/rig-check.yml:1-100), eval/results/ outcomes for the intent map.
- The Anthropic post was not read (local-only assignment).
