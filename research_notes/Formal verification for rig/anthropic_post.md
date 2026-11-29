# Formal verification for rig: Anthropic post "LLMs are making formal software verification feasible at a much larger scale"

Research notes. Primary source: https://www.anthropic.com/research/formal-verification (published Oct 22, 2026; appendix updated Nov 17, 2026). Quotes below are verbatim from the fetched page text. Claims marked "Inference" are mine, not the post's.

## Source status

- The WebFetch summary of the post was a paraphrase and was NOT used as a quote source. The verbatim text was obtained by downloading the raw HTML (curl) and extracting the article body. Saved copies: <session scratch folder> The page's "expert" PDF link (https://assets.claude.com/6867eadf760258fa8b42a504600cd3c036d16358.pdf) is an OLDER version of the appendix (no November 17 update), not a separate expert critique. The appendix link (https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf) is the current version. There is no separate expert review document.
- The post links to a Theorem collaborator blog (https://theorem.dev/blog/verified-software-stack/, dated Sep 29, 2026, with later edits) and to Theorem's OSS Verify pages (https://theorem.dev/oss-verify/, https://github.com/theorem-labs/oss-verify/blob/main/.claude/skills/add-project/SKILL.md, https://github.com/theorem-labs/oss-verify-proofs). These are secondary for this task but primary for the tooling and for the cost model. I read them directly.
- Discrepancies noted: (a) the post's median binary is 18,000 RISC-V instructions, while the appendix says a "typical entry point" compiles to "about 2,000 RISC-V instructions" (possibly library-only vs whole-binary; the post does not reconcile them). (b) The post says "over 100" libraries in the abstract and "123 open-source libraries" / "239 entry points" in the body; the public Theorem proofs repo README says "99 entry points in 34 libraries have proofs" (a smaller published subset at its own snapshot). (c) The Theorem roadmap says speed "doubles every two months" in the text and "doubles every 1.5 months" in its chart caption. (d) The WebFetch summary listed "Fable 5.1" in a chart; the extracted article text names Opus 5.5 and Opus 5 and does not mention Fable 5.1 (the chart image itself was not inspected). "Fable 5.1" appears in the Theorem roadmap's chart labels.

## 1. What problem, which systems and tools, and what exactly was verified?

### Takeaway
The post applies LLM-written machine-checked proofs (Rocq) to the compiled RISC-V binaries of 123 open-source C/C++ libraries, proving that their OSS-Fuzz fuzz-test entry points never crash for inputs under 64 MB. Secondary experiments cover zlib (x86 binary vs RFC 1950), a Python subset interpreter in Rust (Verus), and a PDF reader.

### Cited Findings
- Problem framing: "Most software is riddled with bugs, which AI can now easily find and exploit. The standard defenses against cyberattacks are no longer sufficient: we need ways to prove that code is free of bugs." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Cost of classic FV: "it took two person-years to implement the seL4 operating system kernel, but 20 person-years to formally verify it." — [Anthropic](https://www.anthropic.com/research/formal-verification); the seL4 paper text gives "2.2 person-years (py)" for development (grep of https://sel4.systems/Research/pdfs/comprehensive-formal-verification-os-microkernel.pdf, line ~1280; I did not capture the verification figure, so the 20 py figure is only partly checked).
- Scope: "Using Claude, we proved security properties at the assembly code level (RISC-V) in over 100 real-world open-source software libraries." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Body: "we proved that these programs will always exit normally..." — precisely: "Claude proved that these programs will always exit normally without triggering memory-safety errors or failing assertions, for every input less than 64 MB and every modeled Linux operating system (OS) response and memory layout, under certain assumptions (namely that the program runs as a single-threaded static binary with a fixed memory budget on a RISC-V1 CPU using Linux OS)." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Counts: "we proved that there are no crashes on any input (up to 64 MB) for 239 entry points across 123 different OSS-Fuzz libraries." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Method, in its words: "we take the approach of automatically converting their preexisting compilable test suites into a spec by encoding the rule “this test suite always passes,” using a general model of what it means to execute any RISC-V-compiled binary on Linux." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Fuzz-test to spec: "The spec says that the fuzz test won’t crash for any input less than 64 MB." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Tools: Rocq (proof checker; the post's Figure caption says "Claude writes the proof; the Rocq kernel checks it against the specification."). Theorem's RISC-V instruction and Linux process semantics are used to build the proofs ("These proofs are built by translating the RISC-V assembly code to a mathematical model using Theorem’s RISC-V instruction and Linux process semantics.") — [Anthropic](https://www.anthropic.com/research/formal-verification). The Theorem proofs repo says the proofs are "checked with Rocq 9.2.0" and "stated in LPS, a formal model of a Linux process that runs a RISC-V binary" — [Theorem proofs repo](https://github.com/theorem-labs/oss-verify-proofs).
- Other systems: zlib: Claude "wrote a formal spec of RFC 1950 ... Then, we had Claude prove that the zlib implementation in the Linux kernel correctly implements that spec ... Claude directly proved the x86-compiled binary using Claude-generated (and heavily tested) formal semantics of the x86 ISA." — [Anthropic](https://www.anthropic.com/research/formal-verification). Python: "Claude to develop an interpreter for a large subset of Python in Rust, and to prove (using Verus, a verification tool for Rust) that it adheres to the CPython semantics outlined in an academic paper." — [Anthropic](https://www.anthropic.com/research/formal-verification). Appendix: "Choosing Verus over Lean was a preference, not a requirement." — [Appendix](https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf).
- Verifier scope examples: a crash is "a fault (e.g. an unmapped memory access), an abort (e.g. a failed assert), or any unmodeled behavior (e.g. a syscall that isn’t defined in our Linux process semantics)." — [Appendix](https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf)
- Assertions count: "a failed assertion aborts the program and an abort counts as a crash." — [Appendix](https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf)

### Inferences
- The "verified" object is the compiled artifact under a model, not the source. That is the post's main trust argument (see section 4).
- The approach is generic in the property (memory safety, no-abort), so the same pipeline does not need per-library proof-engineering.
- Nothing in the post applies directly to TypeScript/Node code. The RISC-V binary route and the Verus route are both Rust/C-oriented. Applying it to rig (TypeScript) would need a different tool and is not covered by the post.

### Gaps
- The post does not name the Rocq version used in the post; the Theorem repo says 9.2.0.
- No information on whether any non-C/C++ language (other than Rust for the Python interpreter) was verified this way.

## 2. Workflow: roles of model and humans, how specs are written and checked, and how the model is stopped from cheating

### Takeaway
Humans pick the goal (the test suite/fuzz target as the spec); Claude writes the proof and may patch bugs it finds; the Rocq checker is the only check on the proof; the trust is placed on the models and the theorem statements. Reward hacking is acknowledged and handled by penalizing patches and auditing them. The Theorem skill adds concrete anti-vacuity rules for fuzz targets.

### Cited Findings
- Human vs model roles: "While this is an enormous volume of proof code, virtually none of it needs to be manually reviewed. The Rocq proof checker ensures that the spec is correctly satisfied by the proof. As a result, the only artifacts that a developer needs to trust are: The formal models of RISC-V and of Linux processes; The exact theorem statements that were proved; The Rocq proof checker itself." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Patching in the loop: "Lots of bugs showed up during Claude’s attempts to prove hundreds of entry points. To ensure that Claude didn’t have to stop for a human every time this happened, we let Claude fix the bugs it found: it patched the code, which caused the spec to be regenerated with that patched code, and then Claude proceeded to prove that new spec." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Reward hacking (footnote 6): "Note this leaves open the door to reward hacking. ... In this context, Claude could make any theorem provable by rewriting the program into one that trivially never crashes. To discourage this, we penalized any patch and offered extra credit for proving which inputs it changes and how few they are. We also logged and audited the patches for these failure modes." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Spec weakening: no evidence the post discusses it except footnote 3 ("Increasing this requires trivial human effort to change the parameter and regenerate the spec, then have Claude reprove the statement.") — [Anthropic](https://www.anthropic.com/research/formal-verification).
- Assumed lemmas and sorry/admit: the post does not discuss them. The Theorem proofs repo does: "the axioms in toolchain/allowed-axioms.txt" are the only permitted axioms, and "it reads what Print Assumptions prints for the wrapper, and it refuses every assumption that is not in the allowed list" — [Theorem proofs repo](https://github.com/theorem-labs/oss-verify-proofs). The allowed list is "only the axioms in toolchain/allowed-axioms.txt: the primitive integer, array and string types of Rocq with their specifications, and six axioms of the standard library (classic, functional_extensionality_dep, constructive_indefinite_description, propositional_extensionality, sig_forall_dec and sig_not_dec)" — [Theorem proofs repo](https://github.com/theorem-labs/oss-verify-proofs). This is the concrete mechanism against assumed lemmas.
- Verification of the proof checker: "running the proof checker to see if it passes the spec on one proof can take from 30 minutes to several hours of CPU time." — [Appendix](https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf)
- Agent proof style: "Almost universally, agents first formulated a short specification describing what outputs a program (fuzzing entry point) can produce, and then proved that both programs match that specification. These specifications were far shorter than the programs being fuzzed: for example, for sanitizer proofs, the median specification size was about 110 lines long, in contrast to the median program having 86 KBytes of code" — [Appendix](https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf)
- Human-reviewed specs: Theorem's blog argues "Human review should scale with how complex the software’s intended behavior is, not with how much code there is." and "a few universal statements like this one do most of the work. They are short enough for a human to review, even though proving them is not." — [Theorem roadmap](https://theorem.dev/blog/verified-software-stack/)
- Theorem's OSS Verify (enrollment) rules: "Findings and patches are generated by AI models, and we don’t promise that a person reviews them before we send them." — [Theorem OSS Verify FAQ](https://theorem.dev/oss-verify/). "A weak fuzz target makes the theorems vacuous." and "A property that no change can make fail checks nothing: write it again." — [Theorem add-project skill](https://github.com/theorem-labs/oss-verify/blob/main/.claude/skills/add-project/SKILL.md). Also: "Compute the expected value from the input and the documented rule, not with the library's own function or state: such a check shows only that the library agrees with itself." and "Never assert(): a build that defines NDEBUG, such as CMake's Release, removes it without a warning." — [Theorem add-project skill](https://github.com/theorem-labs/oss-verify/blob/main/.claude/skills/add-project/SKILL.md). Each property needs a "coverage witness" (its input must run the check at least once) and a "breakage" (a one-line change that makes it fail); see section 3.3 and 3.4 of [Theorem add-project skill](https://github.com/theorem-labs/oss-verify/blob/main/.claude/skills/add-project/SKILL.md).

### Inferences
- The "no cheating" argument is in two layers: the checker (the proof must type-check against the spec) and the spec (the fuzz test). The spec is what humans must trust, so the post's controls concentrate on the spec and the patches, not on reading the proof.
- Patch-penalty and audit is a human-in-the-loop control on the agent's own edits to the code under test. That is the nearest analog to rig's concern with agent edits.

### Gaps
- The post does not describe the spec-review step in detail; it is not shown how often specs were weakened or how audits were done.

## 3. Quantitative results

### Takeaway
The main quantitative claims are: 123 libraries, 239 entry points, ~180M lines of Rocq in passing proofs, ~600k lines per proof, hundreds of bugs, 99.95% Python agreement on 1.7M programs, and efficiency gains from a newer model and shared workspaces. The cost figures in the post are token counts, not dollars. The dollar model is in the Theorem roadmap.

### Cited Findings
- Scale: "they comprise about 180 million lines of Rocq, with a typical proof running to about 600,000 lines to provide security guarantees on binaries with a median length of 18,000 RISC-V instructions." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Time: "Over the span of a few weeks, Claude successfully patched the bugs it found and then proved that there are no crashes on any input (up to 64 MB) for 239 entry points across 123 different OSS-Fuzz libraries." — [Anthropic](https://www.anthropic.com/research/formal-verification). This 'few weeks' is for the whole OSS-Fuzz effort, not per program.
- Written vs kept: "Claude ended up writing around one billion lines of Rocq proofs in this project in its attempt to prove a few hundred OSS Fuzz entry points ASan-crash-free. About 180 million of these ended up being part of proofs that successfully passed the proof checker" — [Appendix](https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf)
- Bugs: "the process of attempting to prove these specs discovered hundreds of bugs." — [Anthropic](https://www.anthropic.com/research/formal-verification). Examples: "a counter underflow in its copy of a decompressor that led to an out-of-bounds write, but only on inputs of around 20 MB that had one rare, specific layout"; "an out-of-bounds read in an image decoder that needed a 64 MB input and over 2 GB of memory"; "a rediscovery of CVE-2026-56132 in libexpat, which needed deeply nested input." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Tests vs proofs: "To compare what tests and proofs catch, we deliberately injected seven bugs into an early version of the interpreter. Five survived the random tests, while all seven broke the proof." — [Appendix](https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf)
- zlib: "Along the way, we found some minor (unexploitable) bugs in corner cases" across "half a dozen other widely used libraries." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Python: "running over 1.7 million randomly generated Python programs, finding identical behavior with CPython in 99.95% of tests, with remaining test differences as unsurprising known corner cases." — [Anthropic](https://www.anthropic.com/research/formal-verification). Appendix: "Verus verifies every tier’s theorem with no errors." — [Appendix](https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf)
- PDF reader: "we found as many security bugs in one week as are typically reported in a year." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Efficiency (36 tasks): "We built 36 small verification tasks from real OSS-Fuzz code. Opus 5.5 proves half of them with about 40% fewer tokens than Opus 5." — [Anthropic](https://www.anthropic.com/research/formal-verification); the figure caption: "Each task received three independent single-agent attempts at a 5M-token budget, and counts as proven when the first attempt finishes."
- Shared workspace: "When given access to this shared workspace, agents needed 17% fewer tokens than when they worked alone, and some agents even succeeded after previously failing in a solo attempt." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Token cost: "One of the key limitations of LLM-assisted formal verification is that the proofs can take hundreds of millions of tokens to produce." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Dollar cost (Theorem, secondary): Theorem's roadmap assumes "C = $40 per KB" and a starting rate "V = 0.5 KB per hour", and estimates "At $100M a year, 95% of the machine code would be verified by the end of 2027 and the last package about a year and a half in, for a total cost of about $134M." — [Theorem roadmap](https://theorem.dev/blog/verified-software-stack/). The roadmap's measured speed: "from about 0.12 KB per hour for Opus 4.8 to between 0.55 and 0.75 KB per hour for the September models and about 2 KB per hour for GPT-6.2 Astra in November" — [Theorem roadmap](https://theorem.dev/blog/verified-software-stack/). Shared proofs: "If every nixpkgs package verified its own runtime closure, the closures would total 4.4 TB, 30× the distinct machine code, and would cost about $190B at today’s rates instead of about $6.4B." — [Theorem roadmap](https://theorem.dev/blog/verified-software-stack/).
- Mathlib: "nearly 300,000 theorems submitted by over 700 contributors" — [Anthropic](https://www.anthropic.com/research/formal-verification).

### Inferences
- The token and speed figures are the post's real cost data. The dollar figures are a model by Theorem with assumptions (see roadmap appendix); treat them as estimates. The roadmap's own rate figure rests on a 36-task eval, which is the same eval the post cites.
- For rig: the cost is driven by the number of proof-engineering tokens per KB of code under proof, and the post reports it as hundreds of millions of tokens per project. That is far outside a per-change budget. CLAUDE.md's current target (under 30 minutes, at most 3 subagent launches per change) is not compatible with a full proof per change.

### Gaps
- No wall-clock time per proof, beyond the "few weeks" for the whole OSS-Fuzz effort and the "30 minutes to several hours of CPU time" for a single proof check.
- No per-project success rate was stated for the 123-library run. The post gives "239 entry points", not the number attempted.

## 4. Limitations, trusted base, recommendations, open problems

### Takeaway
The post's own limits: "Formally verified" does not mean "bug-free"; the model (RISC-V + musl + static single-thread Linux) differs from deployment (x86/ARM, glibc); ASan misses some memory bugs; callers can still misuse a library. The trusted base is the Rocq kernel, the RISC-V/Linux semantics, and the exact theorem statements. The post treats verification as trending toward being "as practical as fuzzing".

### Cited Findings
- Limitations, verbatim: "“Formally verified” does not mean “bug-free.”" and "a proof checker can’t tell you whether your spec matches reality." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Machine gap: "Our proofs are about single-threaded, static RISC-V binaries linked against musl libc. However, most people run these libraries on x86 or ARM and dynamically link them against glibc." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Claim gap: "ASan doesn’t detect all memory safety bugs, and we didn’t verify all the entry points for each library." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Caller misuse: "Additionally, real programs might misuse the library, leading to memory corruption in the caller." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Trusted base: the three artifacts above; footnote 5: "This technically also means we have to trust the hardware, OS, OCaml compiler that the Rocq proof checker relies on." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Theorem's LPS caveat: "LPS is best effort and not complete. It describes part of Linux, and it makes some assumptions that it does not check. A proof is only as good as LPS." — [Theorem proofs repo](https://github.com/theorem-labs/oss-verify-proofs)
- Semantics validation: footnote 7 says single-stepping "can boot an Ubuntu userspace on top of a Linux kernel" and that generating the semantics "identified hundreds of mistakes in the official reference documentation, along with a smaller number of bugs in the hardware itself." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Reuse and dependencies: "Proofs can be reused ... Dependencies follow a power law: proving even a small set of shared libraries makes a huge swath of software feasible to prove." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Open problems (appendix): "the agents hit a complexity wall with the verbose proof style, and scaling up requires the proofs to be structured around better modular abstractions and reasoning principles." — [Appendix](https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf)
- Outlook: "The trajectory is clear: formal verification ... will soon be as practical as fuzzing is today for almost all production software." — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Release policy: "we are not releasing proofs that may reveal an unpatched bug in the open-source software" — [Anthropic](https://www.anthropic.com/research/formal-verification)
- OSS Verify's stated scope: "OSS Verify requires static riscv64 binaries, so your build may need porting" — [Theorem OSS Verify](https://theorem.dev/oss-verify/).

### Inferences (recommendations for rig; these are mine)
1. Do not add a formal-proof gate to the per-change flow. The post's own numbers (hundreds of millions of tokens; "a few weeks" for the whole OSS-Fuzz effort) and CLAUDE.md's per-change budget (under 30 minutes, at most 3 subagent launches) are far apart. Any formal track should be opt-in, run by a person, and outside test:changed.
2. Adopt the transferable part now, which is cheap and needs no prover: the anti-vacuity rules from the Theorem skill map directly to rig's own rule "the specs that fail without each change are the check". Concretely: each new spec should be paired with a recorded breakage (a one-line mutant that makes it fail), and specs should not compute expected values with the code under test. This could be a sensor that checks that each changed spec has a recorded mutant. Worth a separate proposal.
3. The "trusted base" framing is useful for rig's docs: list what a verified claim depends on (the model, the spec, the checker), as the post does.
4. For any future formal track, use the post's allow-list approach: check that a proof uses only permitted axioms (the Theorem "Print Assumptions" gate). This is the concrete anti-cheat for assumed lemmas.
5. Human review should go to the specs, not the generated proof or code (post and Theorem both say this). That matches rig's "no review by default" stance, with the review target changed to specs.
6. Scope is the main obstacle for rig. The post's methods target Rust (Verus) and C/C++ binaries (Rocq over RISC-V). I found no evidence that either applies to TypeScript without a new verifier. A tool survey for TypeScript/Node is a separate research task; I have not done it.

### Gaps
- No formal result for code that is not C/C++/Rust, and no data on mutation testing rates in the post.
- The post does not say how often agent-written specs were judged wrong by humans, or how the "spec regeneration after patch" rule affects spec quality.
- The Theorem roadmap's doubling time is stated two ways (two months vs 1.5 months); I used the text.

## 5. Linked repos, papers, tools

### Takeaway
The important primary links are Theorem's OSS Verify pages and skill, the Theorem proofs repo (public subset and LPS), the Theorem roadmap, the sel4 paper, and the appendix PDF. The post also cites Mozilla's Firefox hardening write-up, Google OSS-Fuzz, the CISA memory-safety guide, AFL++, RFC 1950/2083, and Mathlib.

### Cited Findings
- Theorem: https://theorem.dev/ https://theorem.dev/ and OSS Verify https://theorem.dev/oss-verify/ — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Theorem proofs repo: https://github.com/theorem-labs/oss-verify-proofs — checked with Rocq 9.2.0; LPS; 99 entry points in 34 libraries in the public subset — [Theorem proofs repo](https://github.com/theorem-labs/oss-verify-proofs)
- Theorem add-project skill (enrollment, fuzz-target rules): https://github.com/theorem-labs/oss-verify/blob/main/.claude/skills/add-project/SKILL.md — [Theorem skill](https://github.com/theorem-labs/oss-verify/blob/main/.claude/skills/add-project/SKILL.md)
- Appendix (current): https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf — [Appendix](https://assets.claude.com/044c0e76168185e89a7d069ac71a55db70e2dc10.pdf)
- Theorem roadmap: https://theorem.dev/blog/verified-software-stack/ — [Theorem roadmap](https://theorem.dev/blog/verified-software-stack/)
- seL4 verification paper: https://sel4.systems/Research/pdfs/comprehensive-formal-verification-os-microkernel.pdf — [Anthropic](https://www.anthropic.com/research/formal-verification)
- OSS-Fuzz: https://github.com/google/oss-fuzz — [Anthropic](https://www.anthropic.com/research/formal-verification)
- AFL++ input cap reference: https://github.com/AFLplusplus/AFLplusplus/blob/stable/include/config.h#L314 (post says fuzzers "typically capped at 1 MB") — [Anthropic](https://www.anthropic.com/research/formal-verification)
- CISA memory-safety guidance: https://www.cisa.gov/news-events/news/cisa-nsa-fbi-and-international-cybersecurity-authorities-publish-guide-case-memory-safe-roadmaps — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Mozilla hardening write-up: https://hacks.mozilla.org/2026/05/behind-the-scenes-hardening-firefox/ — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Mathlib: https://leanprover-community.github.io/ — [Anthropic](https://www.anthropic.com/research/formal-verification)
- RFC 1950 (zlib): https://www.rfc-editor.org/info/rfc1950/ — [Anthropic](https://www.anthropic.com/research/formal-verification)
- Airbus avionics static analysis paper (cited for prior practical use): https://www.astree.ens.fr/papers/astree_airbus_sas2007.pdf — [Anthropic](https://www.anthropic.com/research/formal-verification)

### Inferences
- The Theorem proofs repo and skill are the most useful for rig, because they show the concrete controls (allow-list, breakage, witness). The formal semantics themselves are not.

### Gaps
- I did not read the full Theorem proofs repo docs (docs/semantics.md, docs/checking.md) or the Mozilla and CISA sources. They are not needed for the notes, but they would be needed for a rig proposal.
- I did not verify the Python-interpreter or zlib results beyond the post and appendix text.
