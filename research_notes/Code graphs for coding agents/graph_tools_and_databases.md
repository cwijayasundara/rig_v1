# Code graph tools and graph databases for coding agents (state as of 2026-12-16)

Method note: GitHub repository metadata (archived flag, last push, SPDX licence, stars, latest release) was read on 2026-12-16 with `gh api repos/<owner>/<repo>`; each such line cites the repo URL. "Push" is `pushed_at`, so it includes non-code commits. Star counts are as GitHub reports them; several agent-tool repos show 30k-160k stars within months, which is unusual and is not evidence of quality. Nothing was installed or run. Items marked UNVERIFIED were only seen in a search snippet or could not be opened.

## 1. Sourcegraph: SCIP, scip-typescript, scip-python, Zoekt, MCP server, Deep Search, open vs enterprise, pricing

### Takeaway
Sourcegraph the product is proprietary: the main repo went private in 2024 and the public snapshot is archived. The open pieces are the SCIP protocol, the per-language SCIP indexers (mostly Apache-2.0, actively maintained), Zoekt and src-cli. Precise navigation, the MCP server and Deep Search are Enterprise-plan features; the pricing page says "starts at $16K" as a minimum annual contract. The SCIP indexers are usable without Sourcegraph.

### Cited Findings
- Main repo `sourcegraph/sourcegraph-public-snapshot` is archived, last push 2024-09-02, licence NOASSERTION — [repo](https://github.com/sourcegraph/sourcegraph-public-snapshot)
- Secondary sources say most code moved from Apache-2.0 to a "Sourcegraph Enterprise" licence in June 2023 and the main repo went private Aug-Sep 2024; dates differ between sources, so treat as UNVERIFIED beyond the archived-repo fact — [DevClass 2024-08-21 (snippet only)](https://www.devclass.com/development/2024/08/21/sourcegraph-makes-core-repository-private-co-founder-complains-open-source-means-extra-work-and-risk/1623688), [Wikipedia](https://en.wikipedia.org/wiki/Sourcegraph)
- SCIP: "a language-agnostic protocol for indexing source code", powering go-to-definition, find-references, find-implementations; Protobuf schema, Go and Rust bindings, `scip` CLI; Apache-2.0; repo now in the `scip-code` org; last push 2026-12-15; 934 stars. The page did not name the governance model — [scip-code/scip](https://github.com/scip-code/scip)
- scip-typescript: Apache-2.0, last push 2026-12-15, 125 stars — [repo](https://github.com/sourcegraph/scip-typescript). That it builds on the TypeScript compiler is from my background knowledge, not the fetched text (UNVERIFIED).
- scip-python: last push 2026-12-16, 109 stars; licence file is MIT text headed "Pyright" (it is a Pyright fork; SPDX shows NOASSERTION) — [repo](https://github.com/sourcegraph/scip-python)
- Sourcegraph docs list indexers: Go scip-go; TS/JS/Svelte scip-typescript; C/C++/CUDA scip-clang; Java/Kotlin scip-java; Rust scip-rust or rust-analyzer; Python scip-pyrefly or scip-python; Ruby scip-ruby; C#/VB scip-dotnet. Each upload covers one project at one revision; indexing can run locally, in CI, or via Sourcegraph auto-indexing executors. Docs do not describe true incremental indexing (Sourcegraph can reuse an index from a nearby commit and translate positions). "Precise Code Navigation is supported on Enterprise plans." — [Sourcegraph docs](https://sourcegraph.com/docs/code-search/code-navigation/precise_code_navigation)
- Zoekt: Apache-2.0, "Fast trigram based code search", last push 2026-12-15, 2147 stars — [repo](https://github.com/sourcegraph/zoekt)
- src-cli: Apache-2.0, last push 2026-12-16 — [repo](https://github.com/sourcegraph/src-cli)
- MCP server: "Supported on Enterprise plans." Endpoints `/.api/mcp`, `/.api/mcp/deepsearch`, `/.api/mcp/abc` (Agentic Batch Changes, beta). Tools include `keyword_search`, `nls_search`, `go_to_definition`, `find_references`, `read_file`, `commit_search`, `diff_search`, `compare_revisions`, `code_finder` (metered), `deepsearch*`. Auth via OAuth 2.0 or access tokens — [MCP docs](https://sourcegraph.com/docs/api/mcp)
- Deep Search: agentic natural-language code search returning Markdown with sources; docs say supported on "Enterprise Starter and Enterprise"; not supported for BYOK — [Deep Search docs](https://sourcegraph.com/docs/deep-search). The pricing page lists only one plan, so the Enterprise Starter mention may be stale.
- Pricing page, fetched 2026-12-16: one plan, Enterprise, "Minimum annual contract" starting at $16K, scales with team size, contact sales; includes Deep Search (credit-based, pooled across the org), full MCP server, API, CLI, Batch Changes; single-tenant cloud with self-hosting also listed; free trial on request — [pricing](https://sourcegraph.com/pricing)
- Cody Free/Pro ended mid-2025 (new signups stopped 2025-06-25, access ended 2025-07-23); Amp spun out as a separate company Dec 2025. Third-party aggregators only, UNVERIFIED — [lead](https://hu-qian.com/tools/sourcegraph-cody/). `sourcegraph/cody-public-snapshot` is archived (last push 2025-08-01, Apache-2.0) — [repo](https://github.com/sourcegraph/cody-public-snapshot)

### Inferences
- Without Enterprise, Sourcegraph reduces to: SCIP indexers (open) feeding your own store, plus Zoekt for text search. You lose the cross-repo navigation UI, MCP server and Deep Search.
- SCIP gives symbol-level definitions and references (type-checker grade where the indexer is compiler-based). It does not model HTTP, event or DB-table links between services; those need other extractors.

### Gaps
- Sourcegraph's own announcements of the licence change and the Cody sunset were not opened. Enterprise Starter status is unresolved. No public per-seat price beyond "from $16K/yr". Whether scip-python's Pyright base gives full type-aware resolution was not verified.

## 2. Platform-grade indexers: Glean, Kythe, CodeQL, Joern, stack-graphs, LSP

### Takeaway
Glean and Kythe are open versions of Meta's and Google's code-fact systems: powerful and multi-language, but built for platform teams, with no agent-facing server found. CodeQL's CLI licence forbids use on private non-open-source code unless you hold GitHub Advanced Security. Joern is a free code-property-graph engine aimed at security analysis. GitHub stack-graphs is archived.

### Cited Findings
- Glean: "a system for working with facts about source code"; RocksDB-based store of immutable facts defined by schemas; queries in Angle, a Datalog-like language that currently supports only non-recursive queries; Thrift server; a Glean-based LSP server is powered via Glass. Docs fetched do not name languages, incremental indexing or licence — [Glean intro](https://glean.software/docs/introduction)
- `facebookincubator/Glean`: not archived, last push 2026-12-16, 1461 stars; LICENSE is a BSD-style text (SPDX NOASSERTION) — [repo](https://github.com/facebookincubator/Glean)
- Kythe: Apache-2.0, last push 2026-12-16, 2176 stars — [repo](https://github.com/kythe/kythe). The docs index page gave no language list or status — [kythe.io/docs](https://kythe.io/docs/)
- CodeQL queries and libraries repo: MIT, last push 2026-12-16, 10.5k stars — [github/codeql](https://github.com/github/codeql). CLI binaries licence: analysis only on an "Open Source Codebase" (OSI-approved licence); prohibited "in connection with any codebase that is not an Open Source Codebase", with the example "code in a private repo in GitHub"; exception if you have a paid GitHub Advanced Security licence; academic research allowed; commercial use not otherwise granted — [CodeQL CLI LICENSE.md](https://raw.githubusercontent.com/github/codeql-cli-binaries/main/LICENSE.md)
- Joern: Apache-2.0, last push 2026-12-16, 3.7k stars — [repo](https://github.com/joernio/joern). Frontend maturity per docs: C/C++ and Java "Very High"; JavaScript and Python "High"; Kotlin, PHP, Go, Swift "Medium"; TypeScript not listed separately (JS frontend uses GraalVM); Scala-based query language; custom in-memory graph DB — [Joern docs](https://docs.joern.io/)
- stack-graphs: archived, last push 2025-09-09, dual Apache-2.0/MIT; README: "no longer supported or updated by GitHub... we recommend you fork it" — [repo](https://github.com/github/stack-graphs). So: yes, archived.
- Code property graph scale: 2014 paper reports the Linux kernel gives 52M nodes and 87M edges (kernel 3.10-rc1, about 1.3M LOC per the snippet; 110 min import) — snippet only: [paper PDF](https://mlsec.tu-berlin.de/docs/2014-ieeesp.pdf). A 2024 paper reports a Joern CPG with over 52k nodes and 472k edges for a project of just over 10k LOC (snippet only) — [arXiv 2406.08098](https://arxiv.org/pdf/2406.08098)
- LSP servers were not researched as a standalone item. Serena wraps LSP servers (its MIT "SolidLSP" component); codebase-memory-mcp advertises "Hybrid LSP" type resolution.

### Inferences
- CodeQL is unsuitable for a private commercial codebase unless the company already pays for GitHub Advanced Security.
- Glean and Kythe fit only with a platform team; neither is agent-ready out of the box (no MCP server found).
- Full CPGs are far heavier than symbol-level graphs: millions of nodes per 100k LOC versus tens of thousands.

### Gaps
- Glean and Kythe language coverage and incremental behaviour not verified; Glean's full licence text not read; the cost of running tsserver or pyright per repo as an indexer not researched.

## 3. Agent-facing graph tools

### Takeaway
There is a fast-growing, young field of local tree-sitter graph tools exposed via MCP or CLI. Most are MIT and very active, but unproven on cross-repo accuracy. Licences need care: GitNexus is PolyForm Noncommercial, Serena's app is GPL-3.0, GitLab Orbit is a paid GitLab feature. Aider's repo map is the minimal, mature variant.

### Cited Findings (repo metadata read 2026-12-16)
- codebase-memory-mcp (DeusData): pure C, tree-sitter with vendored grammars for 165 languages, Hybrid LSP type resolution, local graph queried with Cypher; MIT; push 2026-12-15; v0.13.0 on 2026-12-09; 17 MCP tools. Cross-service linking per README: HTTP route to call-site matching with confidence scoring; gRPC, GraphQL, tRPC; pub-sub channel detection (EMITS / LISTENS_ON); a "Cross-repo intelligence" section (not read in detail); Docker/infra to source tracing. Vendor-reported: Linux kernel full index 3 min (28M LOC, 75K files, 4.81M nodes, 7.72M edges) and Django about 6s (49K nodes, 196K edges) on Apple M3 Pro; own language benchmark (2026-03-01, v0.3.0) rates Python, TypeScript, JavaScript "Good" (75-89%) — [repo](https://github.com/DeusData/codebase-memory-mcp)
- Its paper (arXiv 2603.27277, submitted 2026-03-28, by the project's authors, abstract only read): 66 languages at paper time, 31 repos, answer quality 83% vs 92% for a file-exploration agent, about 10x fewer tokens, 2.1x fewer tool calls — [arXiv](https://arxiv.org/abs/2603.27277)
- CodeGraphContext: MIT; push 2026-12-11; tree-sitter extraction (with SCIP for Python per README); pluggable graph DB: FalkorDB Lite default on Linux/macOS with Python 3.12+, KuzuDB, LadybugDB, Relate, server backends; file watcher (`cgc watch`). README warns dynamic calls can be unresolved and "dead code" is only a candidate — [repo](https://github.com/CodeGraphContext/CodeGraphContext)
- GitNexus: PolyForm Noncommercial 1.0.0 (README and LICENSE), so not usable commercially; push 2026-12-16; v1.6.12 on 2026-09-12; MCP, CLI and web UI; Node 22.18+; `analyze` also installs agent skills, registers Claude Code hooks and writes AGENTS.md / CLAUDE.md — [repo](https://github.com/abhigyanpatwari/GitNexus)
- CodeGraph (colbymchenry): MIT; push 2026-12-13; v1.6.7 on 2026-11-30; Rust kernel; auto-sync watcher; languages include TypeScript, JavaScript, Python, Go, Rust, Java; "100% local". Storage engine not confirmed — [repo](https://github.com/colbymchenry/codegraph)
- code-review-graph: MIT; push 2026-12-16; local graph over MCP/CLI aimed at review context; PyPI package; benchmarks vendor-reported and not read — [repo](https://github.com/tirth8205/code-review-graph)
- Graphify (now `Graphify-Labs/graphify`): Apache-2.0; push 2026-12-13; v0.9.130; tree-sitter AST, edges tagged EXTRACTED or INFERRED, Leiden communities, about 40 languages; LLM used only for docs and media; claims "0.497 recall@10" (vendor-reported, unverified) — [repo](https://github.com/Graphify-Labs/graphify)
- Serena: SolidLSP MIT, app GPL-3.0-or-later, combined distribution GPL; push 2026-12-14; v2.1.0 on 2026-10-19; symbol-level retrieval and edit via language servers over MCP; queries live, no stored graph — [repo](https://github.com/oraios/serena)
- GitLab Orbit (GitLab Knowledge Graph): graph of code plus MRs, pipelines, work items, vulnerabilities; README says it needs GitLab Premium or Ultimate with Orbit purchased; licence badge "GitLab EE"; repo `gitlabhq/orbit-knowledge-graph` push 2026-12-16, SPDX NOASSERTION; `glab orbit setup` — [repo](https://github.com/gitlabhq/orbit-knowledge-graph). GA press release dated 2026-10-29 (search lead, not opened) — [press release](https://about.gitlab.com/press/releases/2026-10-29-gitlab-announces-orbit-general-availability/). Search summary says the earlier KG used Kuzu and moved to a ClickHouse-based engine after the Kuzu archive (UNVERIFIED) — [GitLab epic](https://gitlab.com/groups/gitlab-org/-/epics/20822)
- Aider repo map: files as nodes, edges between dependent files, graph-ranked, default 1k-token budget (`--map-tokens`); Apache-2.0; last push 2026-05-22, the least recently active of the group — [docs](https://aider.chat/docs/repomap.html), [repo](https://github.com/Aider-AI/aider)

### Inferences
- Tree-sitter tools resolve names heuristically; they cannot match a type checker on overloads, re-exports and dynamic dispatch. The paper's 83% vs 92% quality gap is consistent with that.
- Only codebase-memory-mcp is shown here to link HTTP and event edges; no verified evidence for the others, and none of them was shown to link DB tables.
- Commercial use: avoid GitNexus; check GPL obligations before embedding Serena; MIT or Apache tools are fine.

### Gaps
- Did not read CodeGraph, code-review-graph, Graphify or CodeGraphContext benchmark sections; no independent (non-vendor) accuracy comparison found; GitLab Orbit docs and pricing not opened.

## 4. Graph databases

### Takeaway
Symbol-level code graphs are small (tens of thousands to a few million nodes), so SQLite or DuckDB with recursive CTEs covers most agent queries. A dedicated graph DB is justified for deep multi-hop Cypher over many repos, graph algorithms, or a shared multi-user service. Licences differ sharply: Neo4j GPL-3.0, Memgraph BSL/enterprise, FalkorDB SSPL or AGPL, Kuzu archived, LadybugDB MIT fork.

### Cited Findings
- Neo4j: repo GPL-3.0, last push 2026-12-10, 17.6k stars — [repo](https://github.com/neo4j/neo4j). Community Edition is single-instance without clustering; Enterprise has no public list price (third-party summaries, UNVERIFIED) — [lead](https://flur.ee/blog/neo4j-limitations)
- Memgraph: LICENSE says source is "variously licensed under the Business Source License 1.1 (BSL), the Memgraph Enterprise License (MEL)"; last push 2026-12-16; in-memory, Cypher-compatible, C++ — [repo](https://github.com/memgraph/memgraph). The edition feature split was not verified (docs page returned 404).
- FalkorDB: dual SSPL-1.0 or AGPL-3.0-only; last push 2026-12-16; GraphBLAS sparse-matrix engine — [repo](https://github.com/FalkorDB/FalkorDB)
- Kuzu: archived, last push 2025-10-10, MIT, last release v0.11.3; README: "We are archiving the KuzuDB project"; prior releases remain usable — [repo](https://github.com/kuzudb/kuzu)
- LadybugDB: embedded columnar graph DB, "formerly known as Kuzu", MIT, Cypher, ACID, full-text and vector index, last push 2026-12-16, latest release v0.23.1 (2026-11-29), 2017 stars — [repo](https://github.com/LadybugDB/ladybug)
- DuckDB: MIT, last push 2026-12-15 — [repo](https://github.com/duckdb/duckdb). The property-graph extension repo path I tried returned 404, so its status is unverified.
- Scale data points (vendor-reported, symbol-level): Django 49K nodes / 196K edges; Linux kernel 28M LOC gives 4.81M nodes / 7.72M edges — [README](https://github.com/DeusData/codebase-memory-mcp). Full CPGs are heavier: see section 2.

### Inferences
- Order-of-magnitude sizing from the two vendor points (my arithmetic, not reported): roughly 0.15-0.2 nodes per LOC and 1.5-4 edges per node at symbol level. A 1M-LOC multi-repo estate would be about 150K-200K nodes and a few hundred thousand to about a million edges, well within SQLite.
- Dedicated graph DB is justified for deep path queries with many concurrent readers or graph algorithms at scale; not for per-repo local indexes.
- Embedding-friendly licences: SQLite, DuckDB, LadybugDB (MIT). Neo4j (GPL), FalkorDB (SSPL/AGPL) and Memgraph (BSL) carry copyleft or production-use terms to read first.
- LadybugDB is a young fork with a fast release cadence; the Kuzu archive is the cautionary tale for embedded graph DBs.

### Gaps
- Postgres recursive-CTE performance on code graphs not researched; Neo4j and Memgraph edition limits and prices not verified from primary pages; no primary data on a DuckDB graph extension.

## 5. Native dependency and impact tools

### Takeaway
For "what is affected by this change" in TS/JS and Python, existing build-graph and import-graph tools are mature, permissively licensed and need no graph DB. They give file or package level impact, not symbol level.

### Cited Findings (repo metadata read 2026-12-16)
- Nx: MIT, push 2026-12-16, 29.5k stars — [repo](https://github.com/nrwl/nx)
- Turborepo: MIT, push 2026-12-16, 31.5k stars — [repo](https://github.com/vercel/turborepo)
- dependency-cruiser: MIT, push 2026-12-15, 7.5k stars; JS/TS/CoffeeScript — [repo](https://github.com/sverweij/dependency-cruiser)
- madge: MIT, last push 2026-01-21 (about 11 months old), 10.2k stars — [repo](https://github.com/pahen/madge)
- grimp (now `python-grimp/grimp`): BSD-2-Clause, push 2026-12-11 — [repo](https://github.com/python-grimp/grimp); import-linter (now `import-linter/import-linter`): BSD-2-Clause, push 2026-12-15 — [repo](https://github.com/import-linter/import-linter). The old `seddonym/` URLs returned 404.
- pytest-testmon: MIT, push 2026-12-11, "Selects tests affected by changed files" — [repo](https://github.com/tarpas/pytest-testmon)
- Bazel: Apache-2.0, push 2026-12-16 — [repo](https://github.com/bazelbuild/bazel); Pants: Apache-2.0, push 2026-12-16 — [repo](https://github.com/pantsbuild/pants)
- TypeScript compiler API: not separately researched.

### Inferences
- A cheap deterministic first layer: Nx or Turborepo affected, dependency-cruiser for TS, grimp for Python, pytest-testmon for test selection.

### Gaps
- Nx/Turborepo affected semantics, Python support in Nx, and Pants/Bazel graph export not checked.

## 6. How Anthropic and OpenAI deal with it, and best practice

### Takeaway
Both vendors' coding agents mainly search with grep/glob/ripgrep at runtime rather than a persistent code graph. Anthropic's engineering post frames this as just-in-time retrieval that avoids stale indexes. Graph tools plug in as optional MCP servers. Cursor is the counterexample with an embeddings index and Merkle-tree sync.

### Cited Findings
- Anthropic: Claude Code uses a hybrid, mostly just-in-time model: lightweight references (paths, queries), `glob`, `grep`, `head`, `tail`, with CLAUDE.md pre-loaded; this "avoids the issues of stale indexing and complex syntax trees"; runtime exploration is slower than precomputed retrieval — [Anthropic, effective context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Claude Code's creator is reported (secondary sources; post dated 2026-02-01) to say early versions used RAG with a local vector DB but agentic search generally works better. UNVERIFIED, not opened — [vadim.blog](https://vadim.blog/claude-code-no-indexing/)
- Claude Code supports MCP servers (HTTP, stdio) at local, project and user scope, with tool search on by default — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- OpenAI Codex CLI: search is ripgrep-based and no persistent index; semantic indexing is an open feature request (issue 5181). Snippet only, UNVERIFIED — [issue](https://github.com/openai/codex/issues/5181)
- Cursor: Merkle tree of SHA-256 file hashes for change detection; changed files chunked and embedded asynchronously with chunk-content caching; index reuse across teammates via simhash — [Cursor blog](https://cursor.com/blog/secure-codebase-indexing)
- Aider: graph-ranked repo map in a small token budget — [docs](https://aider.chat/docs/repomap.html)
- Graph-tool evidence is mixed: the one paper found (by the tool's authors) shows about 10x fewer tokens and 2.1x fewer tool calls but lower answer quality (83% vs 92%) — [arXiv 2603.27277](https://arxiv.org/abs/2603.27277)

### Inferences
- Practical stack the evidence supports: (1) grep/ripgrep as the base; (2) a compiler-grade symbol layer (LSP via Serena, or SCIP) for definitions and references; (3) a thin graph layer for impact and cross-service questions, exposed over MCP; (4) freshness from git diffs or file watchers rather than trusting a stored index; (5) measure on your own tasks, since published savings are vendor-reported.
- A graph is most defensible for questions grep handles poorly: callers across repos, what breaks if a route changes, which tests cover a symbol.

### Gaps
- No primary OpenAI statement on code indexing found; no independent benchmark of graph MCP tools versus grep on private multi-repo code; Anthropic's position on third-party graph MCP servers not found.

## Layer map (for the report writer)
- Indexers (extract facts): scip-typescript, scip-python and other SCIP indexers, Glean indexers, Kythe indexers, CodeQL extractors, Joern frontends, tree-sitter (inside most agent tools), TypeScript compiler API, grimp, dependency-cruiser, Nx project graph.
- Storage and query engines: Glean (RocksDB + Angle), Joern in-memory CPG, CodeQL databases, Neo4j, Memgraph, FalkorDB, LadybugDB, SQLite/Postgres/DuckDB, Zoekt (text index).
- Agent-facing servers: Sourcegraph MCP, codebase-memory-mcp, CodeGraphContext, GitNexus, CodeGraph, code-review-graph, Graphify, Serena, GitLab Orbit (`glab orbit`); Aider repo map is in-process, not MCP.
