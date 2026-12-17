# Vendor practice: how coding-agent makers handle navigation and consistency in large codebases (as of 2026-12-16)

Method note: pages were opened with WebFetch, which returns a model-condensed extraction; quotes below are as returned by that extraction, not read byte for byte. Search snippets are marked unverified. Vendor numbers are vendor-reported.

## Anthropic: why agentic search, large-codebase guidance, CLAUDE.md layering, LSP, harness posts

### Takeaway
Anthropic's stance is agentic (grep/glob/read) search, no pre-built index, and in its large-codebase docs it adds language-server "code intelligence" plus layered CLAUDE.md and per-directory skills to scope context. It does not recommend a code graph or index anywhere I found; its answer to drift is hooks and checks, not memory files.

### Cited Findings
- Context engineering post (2025-09-29): Claude Code uses just-in-time retrieval with "lightweight identifiers (file paths, stored queries, web links, etc.)", "effectively bypassing the issues of stale indexing and complex syntax trees." The post concedes runtime exploration "is slower than retrieving pre-computed data" and describes a hybrid (CLAUDE.md loaded up front, glob/grep just-in-time). It frames context as "a finite resource with diminishing marginal returns" and names compaction, note-taking and sub-agents (return "a condensed, distilled summary") for long horizons. — [Effective context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Boris Cherny (Claude Code creator), X post, search-result title text only (X page returned HTTP 402, so UNVERIFIED beyond the snippet; the search summary dated it Feb 2026): "Early versions of Claude Code used RAG + a local vector db, but we found pretty quickly that agentic search generally works better. It is also simpler and doesn't have the same issues around security, privacy, staleness, and reliability." This is the clearest first-hand statement of a changed mind. — [X post](https://x.com/bcherny/status/2017824286489383315)
- Large-codebase docs (undated page): defaults for small projects "can fill the context window with instructions and file reads unrelated to the task, costing tokens and degrading Claude's performance." Levers listed: per-directory CLAUDE.md, claudeMdExcludes, Read deny rules for generated/vendored code, a code intelligence plugin, worktree.sparsePaths, --add-dir, per-directory skills, and an internal plugin marketplace "when layering stops scaling". — [Large codebases](https://code.claude.com/docs/en/large-codebases)
- Same page on LSP: code intelligence plugins "connect Claude to a language server so it can jump to definitions, find references, and surface type errors directly instead of scanning the tree"; the official marketplace has plugins for TypeScript, Python, Go, Rust and others; each developer needs the language server binary locally (e.g. `/plugin install typescript-lsp@claude-plugins-official`). — [Large codebases](https://code.claude.com/docs/en/large-codebases)
- Same page on layering: Claude loads CLAUDE.md "from your working directory and its parent directories at launch, then loads each subdirectory's file on demand"; root holds repo-wide rules, each subdirectory adds its own, committed so "each directory's owner typically maintains its file". Skills can live under a subdirectory's `.claude/skills/` and "load on demand when Claude determines it's relevant". — [Large codebases](https://code.claude.com/docs/en/large-codebases)
- Memory docs: CLAUDE.md and auto memory "aren't enforced configuration. To block an action regardless of what Claude decides, use a PreToolUse hook"; auto memory loads up to the first 200 lines or 25KB of MEMORY.md; Claude can read AGENTS.md in place of CLAUDE.md. — [Memory](https://code.claude.com/docs/en/memory)
- Best practices docs: setup is for what Claude "can't see"; tagline "give it a check to run, and enforce the rules that can't have exceptions"; instructions are split into non-deterministic (prompt, CLAUDE.md, skill) and deterministic (hooks, permissions). Exploration can run in a subagent so reads stay out of the main conversation. — [Best practices](https://code.claude.com/docs/en/best-practices)
- Long-running harness post (2025-11-26): sessions start "with no memory of what came before", "compaction isn't sufficient"; fix is an initializer agent plus a coding agent making "incremental progress in every session", a JSON feature list ("less likely to inappropriately change or overwrite JSON files compared to Markdown"), git commits to "revert bad code changes", "clean state" meaning "appropriate for merging to a main branch", and "It is unacceptable to remove or edit tests". It says it is "unclear whether a single, general-purpose coding agent performs best across contexts". — [Effective harnesses](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- How Claude Code works: loop of gather context, act, verify; Claude Code is "the layer around the model that provides the tools and manages the context", i.e. the harness. — [How it works](https://code.claude.com/docs/en/how-claude-code-works)

### Inferences
- Anthropic scales navigation by narrowing (scoping, layering, LSP) not by indexing; LSP is the only structural-index-like element it endorses, and it is live (language server), not a stored graph.
- The harness post's JSON feature list plus tests is the closest Anthropic gets to "docs as system of record".

### Gaps
- Did not find an official Anthropic statement (blog/doc) on code graphs or knowledge graphs; absence only established from the pages opened, not a full-site search.
- Cherny quote not opened directly; subagent and skills docs not fetched individually.

## OpenAI: Codex search/indexing, Harness engineering, AGENTS.md limits

### Takeaway
OpenAI's published guidance is about repository structure for agents, not an index: a short AGENTS.md as table of contents, a docs/ system of record, enforced invariants, and recurring cleanup of drift. Codex's own search is, per secondary sources only, ripgrep with no semantic index.

### Cited Findings
- Harness engineering (2026-02-11, Ryan Lopopolo): repo of "on the order of a million lines of code"; "give Codex a map, not a 1,000-page instruction manual"; a giant instruction file "crowds out the task, the code, and the relevant docs" and "rots instantly"; AGENTS.md (roughly 100 lines) is treated "as the table of contents"; "a structured docs/ directory treated as the system of record"; "anything it can't access in-context while running effectively doesn't exist". — [Harness engineering](https://openai.com/index/harness-engineering/)
- Same post on enforcement: "By enforcing invariants, not micromanaging implementations, we let agents ship fast without undermining the foundation"; "Agents are most effective in environments with strict boundaries and predictable structure"; constraints allow "speed without decay or architectural drift". — [Harness engineering](https://openai.com/index/harness-engineering/)
- Same post on drift: "Over time, this inevitably leads to drift"; technical debt "is like a high-interest loan"; recurring cleanup "functions like garbage collection". Single Codex runs "upwards of six hours"; agents loop "until all agent reviewers are satisfied". The extraction found no statement on code search or indexing in the post. — [Harness engineering](https://openai.com/index/harness-engineering/)
- Codex AGENTS.md docs (undated, page moved to learn.chatgpt.com): Codex walks from the Git root to the working directory, "concatenates files from the root down", closer files override, "at most one file per directory", and it "stops adding files once the combined size reaches the limit defined by project_doc_max_bytes (32 KiB by default)"; advice to "split large files across nested directories". — [Codex AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md) (from the 308 redirect of developers.openai.com/codex/guides/agents-md)
- Secondary and UNVERIFIED: Codex CLI searches with ripgrep, has no built-in semantic index, and OpenAI closed an indexing feature request as "not currently on our roadmap" (search-summary of a blog; GitHub issue not opened). — [search lead](https://codex.danielvaughan.com/2026/07/01/code-isnt-memory-structural-codebase-index-coding-agent-codex-cli-mcp-localization-multi-file/)

### Inferences
- AGENTS.md and CLAUDE.md converge on the same shape: short, layered by directory, with a hard size cap in Codex (32 KiB) and a soft one in Claude (200 lines/25KB for MEMORY.md).

### Gaps
- No primary OpenAI source on Codex search internals; the roadmap quote needs the GitHub issue.
- Harness post details (lint rules, doc-gardening agent specifics) not extracted beyond the quotes above.

## Cursor: semantic search then removal of the index

### Takeaway
Cursor reversed itself within eight months: in Nov 2025 it said semantic search was "currently necessary"; by July 2026 staff said embeddings indexing was being turned down in favor of grep (Instant Grep). This is the strongest "changed their minds" case.

### Cited Findings
- Cursor blog (2025-11-06): "Semantic search is currently necessary to achieve the best results, especially in large codebases"; semantic search lifts accuracy, "2.6% on large codebases with 1,000 files or more" (vendor-reported); the agent "makes heavy use of grep as well as semantic search, and the combination of these two leads to the best outcomes"; embedding model trained on agent sessions. — [Improving agent with semantic search](https://cursor.com/blog/semsearch)
- Cursor forum, staff posts (vendor statements, forum thread): 2026-07-21 "the older dedicated semantic search path was rapidly no longer helping in a meaningful way" and "Cursor no longer needs to build a semantic index of your codebase"; 2026-07-22 "Semantic/embeddings indexing is being turned down in favor of grep-based retrieval" and "current models handle this well with grep"; 2026-07-28 the Instant Grep index lives in `.git/cursor/`, is git-commit anchored, "about half the size of the source it indexes", non-git projects fall back to ripgrep; 2026-07-31 "no embeddings involved anywhere". No benchmarks were given in the thread. — [Forum thread](https://forum.cursor.com/t/what-do-you-think-about-cursor-removing-the-codebase-indexing-settings/165899)
- User-reported issues after the change (forum, anecdotal): .cursorignore negations ignored (Aug 2026), no way to exclude archived folders from search (Sep 2026), runaway rg process (Sep 2026); one user saw no degradation on large refactors (Nov 2026). — same thread
- Hacker News comment (UNVERIFIED, AI-generated summary in comment, not Cursor): Cursor said in Jan 2026 it still saw a "~12.5% accuracy gain from semantic indexing". — [HN](https://news.ycombinator.com/item?id=49487825)
- cursor.com/changelog (entries Oct 16 to Dec 7, 2026) has no indexing entry; the old docs URL redirects to a generic docs root, so no official doc or blog on the removal was found.

### Inferences
- The Nov 2025 post and Jul 2026 statements are both Cursor's own words; the likely cause (stronger models) is Cursor's stated reason, not measured in public.

### Gaps
- No official blog post explaining the removal; a HN thread mentions a SpaceX acquisition of Cursor, which I did not verify and did not rely on.

## Others: Cognition/Windsurf, Google, GitHub Copilot, Augment, Sourcegraph/Amp, Uber/Meta

### Takeaway
Vendors split: Cognition trains fast agentic search, Augment sells a semantic index/context engine as a product (vendor-reported savings), Copilot keeps a repo index, Google documents only hierarchical instruction files. I found no primary Uber or Meta material.

### Cited Findings
- Cognition SWE-grep (2025-10-16): embedding search "can be inaccurate, especially for complex queries that require to jump across the codebase multiple times"; plain agentic search is accurate but slow; they trained RL models for it. Vendor-reported: SWE-grep-mini over 2,800 tokens/s, SWE-grep over 650 tokens/s on Cerebras, about 20x and 4.5x faster than Haiku 4.5 at 140 tokens/s; 4 turns versus 10-20; authors say the comparison is an informal demo. — [SWE-grep](https://cognition.com/blog/swe-grep)
- Augment Context Engine (vendor page, undated): "semantically indexes and maps your code, understanding relationships between hundreds of thousands of files"; also indexes docs, style conventions, recent changes, commit history. Vendor-reported with Opus 4.7: about 33% lower spend than Claude Code on Terminal Bench 2.0 at roughly the same pass rate, about 32% fewer tokens on SWE-Bench Pro, about 41% lower spend on private repos. Not independently verified. — [Augment](https://www.augmentcode.com/context-engine)
- GitHub Copilot docs on repository indexing: only the opened snippet, "Copilot will not use your indexed repository for model training"; nothing on spaces or dates extracted. — [Copilot indexing](https://docs.github.com/en/copilot/concepts/context/repository-indexing). GitHub changelog (Aug 2025, from a search result, not opened): Copilot coding agent reads AGENTS.md, plus copilot-instructions.md, CLAUDE.md, GEMINI.md. — [changelog](https://blog.github.com/changelog/2025-08-28-copilot-coding-agent-now-supports-agents-md-custom-instructions/) (UNVERIFIED snippet)
- Gemini CLI docs (updated 2026-06-18): "The CLI uses a hierarchical system to source context" via GEMINI.md (global, workspace and parents, just-in-time on tool access); no code-search or index statement on that page. — [Gemini CLI GEMINI.md](https://geminicli.com/docs/cli/gemini-md/)
- Amp (Sourcegraph): manual page had no search or index detail; third-party search summaries say Amp was spun out in Dec 2025 and uses a Librarian subagent over Sourcegraph code intelligence (UNVERIFIED). — [Amp manual](https://ampcode.com/manual)
- Third-party research lead (UNVERIFIED, not opened): code graph MCP tools are often skipped by agents; one cited paper reports a graph answering at 83% quality versus 92% for file reading with about 10x fewer tokens. — search results via [Qodo hub](https://hub.qodo.ai/post/what-is-a-context-engine/)

### Inferences
- The only vendors whose own pages argue for an index are those selling one (Augment, Qodo); the model-lab vendors (Anthropic, OpenAI per secondary, Cursor now) have moved to grep plus structure.

### Gaps
- Not opened: Copilot spaces, Jules, Antigravity, Devin DeepWiki docs, Sourcegraph's own blog, Amp's librarian docs. No Uber or Meta primary source found (one search, no hits).

## Agreement and disagreement on keeping an agent-built codebase coherent

### Takeaway
Anthropic and OpenAI agree on short layered instruction files, deterministic enforcement over prose, tests and checks the agent can run, and persistent state outside the context window. They differ on whether retrieval needs an index, and on how to handle drift.

### Cited Findings
- Agree, short map not manual: OpenAI "a map, not a 1,000-page instruction manual" ([OpenAI](https://openai.com/index/harness-engineering/)); Anthropic per-directory CLAUDE.md to avoid a root file that covers every subsystem ([Anthropic](https://code.claude.com/docs/en/large-codebases)); Codex 32 KiB cap ([Codex](https://learn.chatgpt.com/docs/agent-configuration/agents-md)).
- Agree, enforce rather than ask: OpenAI "enforcing invariants, not micromanaging implementations"; Anthropic "use a PreToolUse hook" because CLAUDE.md "aren't enforced configuration" ([Anthropic](https://code.claude.com/docs/en/memory)).
- Agree, verification and clean state: Anthropic "clean state ... appropriate for merging to a main branch" and no test deletion ([harness post](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)); OpenAI agent reviewer loops ([OpenAI](https://openai.com/index/harness-engineering/)).
- Disagree, index or not: Cursor Nov 2025 "currently necessary" ([Cursor](https://cursor.com/blog/semsearch)) versus Cursor Jul 2026 grep only ([forum](https://forum.cursor.com/t/what-do-you-think-about-cursor-removing-the-codebase-indexing-settings/165899)); Augment sells the index ([Augment](https://www.augmentcode.com/context-engine)); Cognition trains fast search instead ([Cognition](https://cognition.com/blog/swe-grep)).
- Disagree, drift handling: OpenAI describes recurring garbage-collection of drift in the repo; Anthropic's pages opened describe none (only hooks and the harness post's clean-state rule).

### Inferences
- Nobody opened here says a code graph is needed for coherence; coherence guidance is about rules, tests and docs, and navigation is a separate, still contested question.

### Gaps
- No vendor benchmark isolates a code graph versus grep on multi-change consistency; Cursor's 2.6% and Augment's savings are vendor-reported and not comparable.
