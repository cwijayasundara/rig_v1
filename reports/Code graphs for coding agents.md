# Skip the graph, enforce the trace

**Adopt no graph database now. Compute a file-to-requirement trace and an impact check from git and the code, and run the tests those two name.** Keep navigation on grep plus language-server lookups. The evidence shows three separate problems. Finding code is well served by grep, and no source I read shows a code graph making an agent both cheaper and as accurate on realistic tasks. Knowing what a change may break has one small, weak positive result. Knowing why code exists, meaning the requirement trace, has no measurement either way, and it is the part your harness already half-owns. Breakage across sprints is real in benchmarks: in SWE-CI, most of 20 models keep earlier behaviour intact in under 25% of tasks, and only two Claude Opus models exceed 50% ([SWE-CI](https://arxiv.org/abs/2603.03823)). But no study shows a graph reducing it. Your harness anticipates breakage and has seen none, so the cheapest design that can be measured is the right one.

## Three problems with three different evidence bases

**Find code (navigation).** Anthropic's Claude Code retrieves just-in-time with glob and grep, "effectively bypassing the issues of stale indexing and complex syntax trees", and concedes this is slower than precomputed retrieval ([Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)). Its large-codebase guidance adds live language-server plugins and per-directory CLAUDE.md files, not an index ([docs](https://code.claude.com/docs/en/large-codebases)). Cursor shipped a semantic index in November 2025, reporting +2.6% code retention on codebases of 1,000+ files ([Cursor](https://cursor.com/blog/semsearch)). By July 2026 its staff said embeddings indexing was being turned down for a grep index ([forum](https://forum.cursor.com/t/what-do-you-think-about-cursor-removing-the-codebase-indexing-settings/165899)). The independent tests lean the same way. A graph MCP server cut tokens about 10x but lowered answer quality from 0.92 to 0.83 against a grep explorer, in a paper by the tool's own authors ([arXiv 2603.27277](https://arxiv.org/abs/2603.27277)). An independent benchmark of 252 runs found the graph never won on tokens. On one repo with Sonnet 5, accuracy was 22/24 in every arm and grep was cheaper on 11 of 12 questions (p = 0.034) ([dev.to](https://dev.to/nefayran/a-code-graph-did-not-make-my-coding-agent-cheaperaimcpbenchmarkclaude-3cm0)). The one graph win was Haiku on structural questions in the largest repo, 12/12 against 8/12. Two lessons for a harness: with default deferred tool loading, headless Haiku never called the graph in six pilot runs, so mounting a graph is not using it. With duplicate function names, graph arms traced the wrong function in 5 of 6 runs. Nothing above 25,000 graph nodes was tested, so no one knows where savings start. A semantic-search preprint scored 65.2% against 46.2% for a grep-subagent design ([arXiv 2608.01507](https://arxiv.org/abs/2608.01507)). Its grep arm was a subagent hand-off design, not a single Claude Code style loop, so it does not settle grep versus index.

**Know what a change may break (impact and regression).** The only measured effect is TDAD, which gave an agent a code-to-test map. On 100 instances with a 30B quantised model, test-level regressions fell from 6.08% to 1.82%. But the share of tasks with any regression did not fall (30.2% vanilla, 33.3% with the map), patch generation fell from 86% to 74%, and resolution from 31% to 29% ([TDAD](https://arxiv.org/html/2603.17973)). In counts, 26 tasks regressed without the map and 25 with it. Two tasks where the plain agent broke every test (322 and 80) account for about 390 of the 407 fewer failures, by my arithmetic from the paper's tables; on one of those two the map arm produced no patch at all. There were no significance tests, and a 25-instance second phase had no regressions in either arm. Read it as weak, suggestive evidence. The same study found that telling the agent to do TDD, without saying which tests matter, made regressions worse (9.94%). The mechanism worth testing is telling the agent which tests to run. Nothing was measured for architecture-boundary rules or mutation checks.

**Know why code exists (requirement trace).** No study measures requirement-to-code traceability on agent regressions. OpenAI's harness guidance is the nearest practice: a roughly 100-line AGENTS.md as a table of contents, a structured docs/ directory as the system of record, and invariants enforced mechanically ([OpenAI](https://openai.com/index/harness-engineering/)). Anthropic says to enforce rules that cannot have exceptions with hooks, because CLAUDE.md is not enforced configuration ([memory docs](https://code.claude.com/docs/en/memory)). A context-file study found overview-style files did not raise success and raised cost about 20% ([arXiv 2602.11988](https://arxiv.org/abs/2602.11988)). So a map written for the agent to read is weak; a map the harness computes and checks is the defensible form.

## Tools and databases, compared

Most agent-facing graph tools are young tree-sitter projects. Their name resolution is heuristic, and the one quantified miss is macro-heavy C (0.58 against 1.00). Dynamic dispatch and reflection are not represented. Licences matter more than features.

| Option | What it is | Licence / cost | Verdict for us |
|---|---|---|---|
| Sourcegraph (Enterprise) | Precise navigation, MCP server, Deep Search | Proprietary; from $16K/yr ([pricing](https://sourcegraph.com/pricing)) | No: priced for teams, adds a service |
| SCIP indexers (scip-typescript, scip-python) | Compiler-grade definitions and references, files you can load yourself | Apache-2.0 / Pyright-derived ([SCIP](https://github.com/scip-code/scip)) | Best symbol-level source if file-level proves too coarse |
| Zoekt | Trigram text search | Apache-2.0 | Unneeded; ripgrep suffices |
| Glean, Kythe | Platform-scale code facts | BSD-style, Apache-2.0 | No: needs a platform team, no agent server found |
| CodeQL | Query engine | CLI forbids private non-open-source code without GitHub Advanced Security ([licence](https://raw.githubusercontent.com/github/codeql-cli-binaries/main/LICENSE.md)) | No |
| Joern | Code property graph | Apache-2.0 | No: security-oriented, far heavier graphs |
| codebase-memory-mcp | Tree-sitter graph, HTTP and event edges, 17 tools | MIT ([repo](https://github.com/DeusData/codebase-memory-mcp)) | Trial candidate only |
| GitNexus | Graph plus UI | PolyForm Noncommercial | No |
| Serena | LSP symbol tools, no stored graph | App GPL-3.0 | Check GPL first |
| Aider repo map | Ranked file map in about 1k tokens | Apache-2.0 | Reference design |

| Store | Licence | Note |
|---|---|---|
| SQLite, DuckDB | public domain / MIT | Right size: symbol graphs are about 0.15 to 0.2 nodes per line of code by my arithmetic from vendor figures (Django 49K nodes), so 1M lines is roughly 200K nodes |
| LadybugDB | MIT | Fork of archived Kuzu; young |
| Neo4j | GPL-3.0 | Worth it only for shared, deep multi-hop service |
| Memgraph | BSL / enterprise | Same |
| FalkorDB | SSPL or AGPL | Same |

For deterministic impact today, mature permissive tools exist: Nx or Turborepo affected, dependency-cruiser, grimp and pytest-testmon. I did not check their exact semantics.

## What the harness should do

Your current state is close to the right shape. `chart trace` links requirements of one sprint to tests and code files at file level. `dependents.ts` gives two-hop import impact, but it misses path aliases and any link through HTTP, events or tables. Three additions, in order, each a small script (the harness is capped at 15,400 lines and runs no service):

1. **Add the reverse lookup**, file to earlier requirements and tests, across every sprint. At plan approval, for each file touched, print the requirements and tests behind it. This is the missing "code to PRD" direction. Compute it on demand by inverting `chart trace`, which already reads the change-to-file link from git; a stored copy would only be something else to go stale. It is file level, so shared files will be noisy.
2. **Make the import search honest.** Resolve path aliases and workspace packages, and print every import it could not resolve.
3. **Use both lists as the regression set.** Name the earlier requirements' tests and the affected tests in the plan and show that they ran. The harness already tells the agent to run the whole suite, and its `test-tamper` check already blocks deleted test files and a net loss of assertions, in line with Anthropic's rule that it is "unacceptable to remove or edit tests" ([post](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)). What is left is an edited expectation that keeps the assertion count: show the person which earlier requirement that test proves.

After those three, link services through their contract files, so that an API change names its consumers.

Do not adopt a graph database, a graph MCP server, or a stored architecture document the agent must read. Keep CLAUDE.md short and layered, and let the agent grep.

## The trigger and the experiment

Your own plan already sets both tests. Build the fuller map only if changes escape the checks because their blast radius was missed; keep it only if its computed radius covers at least 95% of the files that had to change, and drop it below 80%. No such escape has been seen, but a repo too large to read whole was never tested. The experiment: replay 20 to 30 historical changes on the largest real repo you have, record the files and tests each actually touched, and score the current import-based blast radius for recall. Run a second arm with SCIP data or codebase-memory-mcp loaded, forcing the tool into the prompt so the deferral failure cannot hide the result. Files that changed together are not the same as behaviour that broke, so also seed 10 or so changes that break an earlier requirement in another module and count how many each arm catches. Count tasks with any regression, not just regressed tests, as TDAD shows the two diverge. If the import arm already clears 95%, stop. If imports fall short and a graph arm reaches 95%, a SQLite store fed by SCIP is the next step.

## Conclusion

The field's separation of concerns is the useful finding: navigation is converging on grep plus live language servers, while coherence over many sprints is handled by enforced tests and rules, not by a map the model consults. A graph is easiest to justify for cross-service questions grep handles poorly, and even there only one tool claims HTTP and event edges, and none was independently verified. Stale or incomplete graphs that look complete are an unmeasured risk. Evidence gaps to state plainly: no controlled study of graph versus grep on frontier models over long sessions, no study of traceability or architecture rules on regressions, no data above about 50,000 nodes, and no primary OpenAI source on Codex search internals. Everything above is therefore a bet on the cheapest design that can be measured, not a proven result.
