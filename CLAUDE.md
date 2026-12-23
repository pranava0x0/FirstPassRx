# CLAUDE.md — Universal Development Principles

> Base file for every project in this folder. Project files extend it and win on conflict (they're the local source of truth).
>
> Companion files: [AGENTS.md](AGENTS.md) is the *how* for agents; [DESIGN.md](DESIGN.md) is the *look*.

---

## North star: ship small things that work end-to-end

One rule drives the rest: **build the smallest version that works, then add only what the next real user need demands.** (Karpathy: "make it work, then make it good." levels.io: "ship it ugly, ship it now.") A working ugly thing teaches more in a day than a plan teaches in a month.

- **No half-finished work.** A feature ships end-to-end or stays a branch — never merged 80% done with a TODO.
- **No speculative abstraction.** Three similar lines beat a premature helper. Build the helper the second time you need it.
- **No future-proofing without a present user.** Every config knob, plugin point, and flag is dead weight until someone uses it.

---

## Agent Workflow: Explore → Plan → Code → Verify

Never blindly write code.

1. **Explore.** Find relevant files and understand existing patterns before touching anything.
2. **Plan.** Assess blast radius. For significant changes, present 2–3 approaches with pros/cons and get approval before coding.
3. **Code.** Implement following the rules below.
4. **Verify.** Run tests, use the feature, fix all failures before declaring done.

**Read before edit** — always, even if you read the file earlier this session. **Ask for options first** on non-trivial tasks; the first plausible plan is rarely the best. **Close the loop yourself** — build so the agent can compile, lint, test, and verify its own output. (Karpathy: "agentic coding works when the eval is the loop.")

---

## Communication style

- **Concise.** No filler, apologies, moralizing, or generic advice.
- **Show your work** only when it changes the answer.
- **Fail loud.** No catch-all handlers that swallow errors. Raise or log.
- **State results, not effort.** "Tests pass," not "I worked hard to get tests to pass."

---

## Architecture principles

- **No over-engineering.** Only changes directly requested or clearly necessary.
- **Boring tech wins.** Vanilla JS, SQLite, static HTML, system fonts, plain Python beat the framework-of-the-month. Every dependency is a future bug, migration, and advisory. (levels.io: "boring tech is the secret.")
- **Single source of truth.** Constants, configs, shared types derive from one place. If a value is duplicated, test that the copies match.
- **Modular layers.** Data fetching, processing, storage, presentation — distinct modules.
- **Idempotent operations.** Re-running is safe (`INSERT OR IGNORE`, cache checks, dedup by key) — but that protects re-runs, not concurrent writers. Never run two instances of the same stage on overlapping inputs; both writing one output dir corrupt each other.
- **Precompute derived values at ingest, not per call.** Compute a hot-loop value (e.g. a per-record search string) once at write time and store it. No per-call fallback that re-derives it — that silently defeats the optimization; prefer "no key → no match" so a missed index fails loud.
- **Static when possible.** Baked data over runtime backends. A `docs/` folder on GitHub Pages beats a server to babysit.
- **Cost-optimized.** Free tiers; cheapest resource that meets the requirement.
- **CLI-first.** Build CLI entry points before UI so agents can self-validate output.
- **Minimize page weight and request count.** Content sites stay lightweight — fewest requests, smallest payload.
- **Tree-shake and code-split.** Lazy-load what a page needs; don't bundle every controller everywhere.
- **Benchmark against best-in-class.** If the simplest site in the org is orders of magnitude lighter, review the build.
- **Document subsystems.** A `docs/` folder noting non-obvious subsystems, decisions, and correct CLI invocations. One line prevents repeated mistakes.
- **A doc comment stating an invariant doesn't enforce it — grep every consumer against the sibling field it's supposed to gate.** A type's field comment said "the UI must NOT claim X without confirming Y," but the UI's most prominent element still rendered a bare fallback (`tier ?? 'covered'`) whenever the tier was unset, ignoring a sibling `preferredRestriction` field entirely — 58 records across the dataset silently violated an invariant that was already written down, in the same file, next to the field. Stating a rule in a comment is not the same as a consumer respecting it; when adding an invariant like this, grep for every read site of the "default" field and confirm each one actually checks the sibling that's supposed to override it.

---

## Error resilience

- **Never let one item crash the pipeline.** Wrap per-record processing; log and continue.
- **Log aggressively** — every request, parse, API call, cache hit/miss, filter decision.
- **Cache everything fetchable** so re-runs are fast and cheap.
- **Validate everything.** Invalid external responses → log and skip, never crash.
- **Track errors visibly** in `issues.md` or an errors array — failures must surface.
- **Checkpoint long jobs incrementally.** Save per unit, commit per N units / per partition, and log every failure to an append-only `ingest_log.jsonl` with a `retryable` flag. End the run with a one-line status report (`✓ N done · ✗ M failed (reason) · → resume at X`). A job that only reports success hides the items that silently fail every re-run.
- **Resume/backfill merges with on-disk output.** A `--missing-only` run must merge new records with existing *before* writing, or a capped partial run drops everything done earlier. Keep a progress manifest (per partition: `last_run`, `count`, `next_target`) so a new session resumes without re-deriving progress. Distinguish a closeable gap from a permanent source-side dead-end — don't re-run enrichment for data upstream will never give; mark it a known structural gap.
- **Verify files are really on disk before debugging a "code" bug.** Cloud-sync (iCloud / Dropbox / OneDrive) can leave dataless placeholders that read empty / NUL while the inode reports the right size — and `git status` calls them *clean* because it trusts its stat-cache and never reads the bytes. The symptoms masquerade as code bugs (`ERR_INVALID_PACKAGE_CONFIG`, every route 500s, multi-minute boots, `page 2.tsx` conflict-copies). Fix: delete the file *then* `git checkout` (a plain checkout no-ops on a "clean" placeholder); better, move the repo out of the synced folder.
- **Key file-backed caches on a signature, not a TTL.** For a cache fronting a local file, key on `(mtime_ns, size)` instead of a fixed `ttl=`; it busts the instant the file changes and serves indefinitely otherwise. A time-based TTL either serves stale data or churns needlessly.
- **A web-fetch tool's own "I can't read this" message isn't proof the source is unreadable — check what it already saved.** An AI-summarization fetch step can choke on a PDF ("corrupted or encoded... binary data") even on a small, well-formed file (confirmed on 135KB/313KB PDFs, not just huge ones); the tool result still names the local path where it saved the raw bytes before giving up on summarizing them. Read that path directly (native PDF support) before concluding the source needs a different fetch method or is unreachable.
- **Before concluding a referenced local checkpoint is gone, check the primary/canonical environment, not just the current isolated one.** A gitignored checkpoint directory referenced by a resumable-session ledger looked missing in a fresh git worktree (isolated environments don't share gitignored files) — but the gather that produced it had run directly against the main checkout, not a worktree, and all the files were still sitting there untouched. `git worktree list` plus a look in each listed path's equivalent directory costs nothing and can turn an assumed "re-do the expensive work" into a free recovery.

---

## Security & credential handling

- **Never commit secrets.** Read credentials from env vars only; halt with a clear error if missing; never log them.
- Always `.gitignore`: `.env`, `.env.local`, `credentials.json`, `secrets/`, `node_modules/`, `__pycache__/`, `dist/`, `*.pyc`.
- Before committing: `git diff --cached | grep -iE "apikey|password|token|secret"`.
- **Respect privacy choices.** Don't proxy tracking SDKs through your own domain to dodge blockers.
- **Check the security advisory index before risky supply-chain actions — targeted, not on every command.** Supply-chain attacks hit popular packages within hours of a maintainer phish. Fetch the advisory index at `https://pranava0x0.github.io/vibe-coding-security/llms-ctx.txt` (~12 KB) and surface any match **before** these specific actions: (1) starting / scaffolding a new project, (2) any `npm install` / `pip install` / `uv add` / dependency add or upgrade, (3) adding a third-party CDN asset or a GitHub Action, (4) running a fetched install script (`curl … | sh`). Do **not** re-fetch it for routine edits, reads, or running already-installed code — that's noise that burns tokens. Cache the result in `security.md` with the sweep date; reuse it within a session and refresh only if > 7 days old or one of the trigger actions recurs after the cached window.

### Supply-chain hardening

- **Pin exact versions, never floating ranges.** `==` (Python) + lockfile installs (`npm ci`, not `npm install`) — a `>=`/`^` range auto-pulls whatever the registry serves next, the exact window a bad release lands in. Better still, hash-lock (`pip-compile --generate-hashes` + `--require-hashes`, `uv lock`, lockfile integrity hashes) to reject same-version re-publishes.
- **Subresource Integrity on every CDN asset.** `sha384` `integrity` on each `<link>`/`<script>`/import-map entry so a swapped file fails closed. Regenerate with `curl -sL <url> | openssl dgst -sha384 -binary | openssl base64 -A`; verify twice (a partial download yields a wrong hash that blanks the page). Self-host when feasible.
- **Pin CI actions to a full commit SHA + least privilege.** Every `uses:` pinned to a 40-char SHA (not a moving `@v3` tag) with a `# vX.Y.Z` comment, plus a minimal `permissions:` block per workflow. Re-pin with `gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`.
- **Neutralize formula injection in exports.** Prefix CSV/TSV/spreadsheet cells starting with `= + - @`, tab, or CR with a `'`, or `=HYPERLINK(...)` runs when opened in Excel/Sheets.
- **No machine-local paths in committed data.** Store paths repo-relative; `/Users/<name>/...` leaks identity and layout into public history.
- **Every security fix ships with a regression test** — these regressions are invisible until exploited.

---

## Testing & validation

- **Write tests alongside code.** Every new module or bug fix includes them.
- **Regression-test every bug fix.** The bug is the test case; without one the fix rots.
- **Validate output against schemas before writing to disk** (Pydantic `extra="forbid"`, or zod).
- **Cover edges:** empty `[] / {} / ""`, null for every optional field, boundary values, combined filters.
- **Count-floor regression test.** For append-only datasets, assert total/item counts never drop versus the previous commit. Reintroduced caps and accidental deletions pass schema validation but fail a count floor.
- **Seed one example per enum value.** When the UI renders a legend/chips off an enum, test the dataset ships ≥ 1 record per value — so no legend slot renders empty and deleting the last example fails loudly.
- **Query text safely when elements contain nested markup.** Avoid calling `getByText` with a full sentence regex if it is split by `<b>` or `<strong>` tags. Instead, grab the closest wrapper element (e.g. `.closest('li')`) and assert using `.toHaveTextContent(regex)` which aggregates the text of all child nodes.
- **Run the full suite before committing.**
- **Never ship test files to production.** CI excludes tests, fixtures, debug artifacts.
- **Tests are the eval suite** — the loop that tells you what works. Invest in it.

---

## Git discipline

- **Commit often** at natural checkpoints — small and focused: per module/feature, per bug fix (with its regression test), per doc update.
- **Messages explain *what* and *why*** — "fix off-by-one in pagination when filter is empty," not "fix bug."
- **Never commit large binaries, downloaded data, or keys.**
- **Don't amend pushed commits**, and don't `--no-verify` — fix the hook's underlying issue.
- **`git fetch` and integrate onto the latest remote before pushing to a shared branch.** Parallel agent / IDE / Codex sessions advance `main` mid-task; a stale base is rejected non-fast-forward. Check `git rev-list --left-right --count origin/main...HEAD`; if diverged with overlapping edits, re-apply onto the new structure rather than force-pushing (a force-push destroys the parallel work). At session start, `git branch -a` + `git log --all --oneline | head` to spot another tool mid-flight before assuming a clean starting point. Only clear a stale `.git/refs/.../*.lock` after confirming no `git` process is running.
- **Don't gate a commit on a piped filter.** `pytest … | grep passed && git commit` silently skips the commit when grep matches nothing (it exits non-zero). Run the tests, read the summary, then commit as a separate step.
- **No agent co-authors and no machine fingerprints.** No `Co-Authored-By:` for any AI tool, no "🤖 Generated with…" footers, no generic-assistant PR prose. Commits are owned by the human who ships them; write messages in their plain voice. Enforce with `git config --local claude.coauthor false` (set globally once to cover all repos).
- **Set commit identity deliberately.** Author with the account's noreply address — `git config --global user.email "<id>+<username>@users.noreply.github.com"` — and set `user.name "<username>"` too, or git falls back to the OS full name and leaks it. The human runs this; agents don't touch git config.

---

## Data handling

- **Append-only.** Append rather than overwrite; dedup by unique key.
- **Source attribution.** Every record carries its origin (source URL, connector, capture date) so any value traces back.
- **Defensive optional fields.** Null-check before rendering or processing.
- **Null renders as an explicit placeholder** ("N/A", "—") — never a blank element.
- **Empty ≠ broken.** A legitimately empty result (clean audit, no matches) is valid — render an explicit "none" state. An *extraction failure* is a bug — log it and track coverage in `issues.md`. A silent `0` conflating the two reads as "covered everything" when it didn't.
- **Generated output commits with its source.** Seed + baked JSON, or rules + derived `llms.txt`, move together (a bisect must never land on an inconsistent state); assert the match with a test.
- **Capture dates over "current" framing.** Record `captured_at` and surface "as of YYYY-MM-DD"; record `archived_via` when a value came from a secondary/archived source.
- **Don't re-stamp `captured_at` on a re-parse.** A run that regenerates output from unchanged cached bytes preserves the original capture date — load prior dates before processing and only re-stamp genuinely reissued (byte-different) sources. Stamping everything to today churns the audit trail and misrepresents provenance.
- **Keep bounded values, don't drop them.** A bare `\d+%` regex silently discards real rows like `>99%` / `<1%`; parse `[<>~]?(\d+)%`, keep the number, and carry the bound as metadata. Dropping unparseable-but-real values is a silent coverage gap, not a clean filter.
- **Preserve raw values when cleaning.** Normalizing a name/date/location/category? Keep the original in a parallel `*_raw` field — cleaning is lossy, and raw is the only way to debug a bad transform or re-derive under new rules.
- **Cap by content, not count.** Trimming an append-only collection to a fixed count silently drops the oldest valid records. Bound by a content predicate (date window), store everything, limit *display* in the UI (top-N + "show all"). Log a threshold warning; never let the data layer enforce the cap.
- **Quality/confidence is its own field.** Keep geocoding confidence, match certainty, modeled-vs-observed separate from the value — a high-severity record with a low-confidence location differs from a clean one, and conflating them hides the gap.
- **Separate facts, estimates, and judgments** into distinct labeled lanes. A tool may have a view but mustn't manufacture certainty — show the data and mechanism behind a recommendation, never a black-box score.
- **Publication date ≠ capture date.** Store the source's own publish date separately from `captured_at`; show publish when present, else capture. Don't fabricate a date for an undated source — leave it null.
- **Absence of a judgment is meaningful.** An empty curator field (status, verdict) means "not yet assessed," not a default. Don't auto-fill or add a catch-all "unknown" — leave it off so the record reads as it did before the field existed.
- **Contested → show both sides.** When a third party documents a shortfall the subject disputes, tag it "contested" and surface both sources — don't pick a winner. Reserve the strongest adverse status for ≥ 2 independent sources or a citable regulator/court finding.
- **Rates need denominators.** Raw counts mislead across groups of different size. Rank by a rate against an exposure measure (volume, population, length); label any raw-count ranking a triage heuristic, not a verdict.
- **Don't re-identify anonymized data.** Combined records can re-identify individuals. Aggregate small counts before surfacing; don't publish a precise individual narrative unless already public and necessary.
- **AI-synthesized values are provisional.** LLM aggregations from secondary round-ups aren't citation-grade. Audit each against a primary source, stamp `verified_at` + a per-row source; don't ship them as fact.
- **A 200 + a real file is not proof the source backs the claim.** A guessed identifier (docket / order / case number) can resolve to a real but *unrelated* document. Verify the *content* matches (page-1 caption: entity, date, identifier) — not just that the URL loads. Prefer self-proving artifacts (a downloaded PDF with `page_count > 0`) over a metadata-only "verified" flag; the un-fetched escape hatch is the fabrication vector.
- **Survey the real distribution before hardcoding an allowlist.** An exact-match allowlist drops the long tail (casing/prefix variants). Check the actual value distribution first, and filter on a stable underlying type, not the human-entered label, when one exists.
- **Enforce a source-host allowlist in code.** When data must come from authoritative origins, make the loader *raise* on any off-origin URL (e.g. non-`.gov`) — don't trust reviewer vigilance. Test it over every committed seed.
- **Archive the source bytes, not just the URL.** Save the fetched document to a local store and commit a provenance *manifest* (url, `fetched_at`, `sha256`, http status, content-type, size, method) — keep the binaries out of git, the manifest in. Key the manifest on `sha256` so a re-fetch bumps `last_verified` on unchanged bytes and flags a changed hash as drift. A frozen copy lets you re-extract after the live site moves (a policy PDF that 404s a plain fetcher archived fine under a browser User-Agent).
- **Make every shown claim traceable by a re-runnable check.** A validator that walks each line item (preferred pick, alternative, reject, tier) to a cited, resolvable source — and, in a `--live` mode, re-fetches each source — catches the #1 rot in a cited dataset: the source *website* drifts (URL moves, 404s, goes JS-only) even when the underlying *material* is stable. Reachability is dep-free and the highest-value signal; PDF content-tracing needs a parser, so flag PDFs rather than silently skipping them.
- **Link to live external values; don't bake volatile numbers.** Cash drug prices (GoodRx, Cost Plus Drugs) change daily — deep-link to the live lookup instead of freezing a dollar figure that's wrong by next week. Same instinct as separating facts from estimates: show the *mechanism* (a link to the current price), not a stale snapshot dressed as fact.

---

## Issue tracking (`issues.md`)

A living audit trail in the project root.

- Each bug: date, area, description, root cause (**code bug** vs. **test bug**), status (Open / Fixed).
- On resolution: the fix + the commit. Check whether a regression test is needed.

## Backlog (`backlog.md`)

- Add ideas immediately — don't lose them. Each: description + priority (low / medium / high).
- Reprioritize periodically; demote stale "high" items rather than let them rot.

---

## Python standards *(when the project uses Python)*

- Type hints on all functions. `pathlib.Path` for paths. `logging`, not `print`, for runtime output.
- All constants in one config module. Pydantic for validation. Python 3.9+ unless specified.
- Pin dependencies with `==` (see Supply-chain hardening for hash-locking).

---

## Frontend standards *(when the project has a web frontend; full system in [DESIGN.md](DESIGN.md))*

- Functional components + hooks only. TypeScript strict, no `any`.
- Colors, enums, constants in a dedicated file — never inline.
- Data transforms in hooks/utils, not components.
- Loading, error, and empty states on every view. Visible focus indicators on every interactive element.
- **Mobile-first**; test at 375px before declaring done. **Touch targets ≥ 44px.**
- **Deduplicate image assets;** `<picture>` + `srcset` for AVIF/WebP/PNG. Never serve uncompressed PNGs for content. **Descriptive `alt`** on every content image.
- **Only load libraries used on the page.** No backend-only deps in read-only frontends.
- **Responsive CSS, not duplicate DOM trees.**
- **Budget the DOM.** Synchronously rendering thousands of nodes freezes the main thread (38k rows → ~265k nodes). Keep working sets in memory, render only a visible window (pagination + IntersectionObserver sentinel), hydrate in chunks across idle ticks, regression-test the node count. A sentinel can fire repeatedly before layout settles — gate the append on a real scroll-distance check, not `isIntersecting` alone.
- **Lossy visuals keep the value in `aria-label`.** A glyph standing in for a number (checkmark for a count) carries the exact figure in `aria-label` so screen readers and tests still get it. Guard with a test.
- **The `[hidden]` trap.** A `display: ...` rule overrides the `hidden` attribute. Always ship a `[hidden] { display: none }` rule alongside it.
- **The ellipsis trap.** `overflow: hidden` + `text-overflow: ellipsis` silently no-op on a `display: inline` element (a bare `<span>`) — set `block`/`inline-block`/`flex`/`grid` on anything you expect to ellipsis, plus `min-width: 0` on a flex/grid parent so the column can shrink below intrinsic width.

---

## Performance, reliability & bandwidth — measure, don't guess

Ship targets, then track them against real users; Google ranks on p75 *field* data, not lab averages.

- **Core Web Vitals at p75, segmented by page/device/percentile.** The `web-vitals` library reports LCP/INP/CLS for free; beacon batched on `visibilitychange`, sample at high traffic. Synthetic (Lighthouse CI) catches regressions pre-merge, RUM catches what real devices see — run both.
- **Budget page weight + request count, fail CI on regression.** A `size-limit`/bundlesize check per route so a heavy dep fails loud, not silent. Benchmark against the lightest site in the portfolio.
- **Track bandwidth over time** — a 3× jump in transfer size / request count is a regression to investigate. (The reducing levers — AVIF/WebP, tree-shake, code-split — live in Frontend standards; this is about *watching the number*.)
- **Track error rate + uptime.** Beacon client errors (`window.onerror` or the analytics tool) — a spike after a deploy is the roll-back signal. Backends also track request error rate + p95 latency.
- **Put before/after weight + CWV in any hot-path PR.** A number beats "feels fast."

### Website analytics — privacy-first, not GA4

For a content/static site, default to a **cookieless, privacy-first** tool (no consent banner, <2 ms script):

- **Skip GA4 by default** — ~2.5 MB + ~17 ms, cookies/fingerprinting, GDPR-non-compliant in parts of the EU, and consent fatigue drops 40–60% of EU traffic from the data. Use it only when you need its ad-attribution/funnels and accept the weight + banner.
- **Decision rule:** on Cloudflare → **Cloudflare Web Analytics** (free, barebones, samples). Want portability/self-host → **Plausible** (~1 KB, EU-hosted; Umami/Fathom equivalent). On Vercel and staying → **Vercel Web Analytics** (zero-config but lock-in — never the reason to stay). Need deep attribution → GA4. Never proxy a tracker through your own domain to dodge blockers (Security → privacy).

---

## Network ethics & rate limiting *(when fetching from external sources)*

- ≥ 1.5–2s between requests to one host. Informative `User-Agent`. 429 → exponential backoff from 10s.
- Cache all fetched content to disk; re-runs never re-download.
- Persistent block after retries → log to `issues.md` and skip, never crash.
- **Start small** — validate against a handful of pages before a full run.

---

## AI / API cost optimization *(when the project uses LLM APIs)*

- Cheapest model that meets quality (Haiku before Opus). Keyword pre-filter before expensive calls. Truncate/excerpt input.
- Cache responses by content hash; never re-classify identical content.
- Log cost per layer; print a run summary. `--dry-run` and `--fetch-only` work without an API key.

---

## Working with AI agents (meta-principles)

- **Research is triggered by a specific gap, not by default.** Resolution ladder for any coding question: grep the repo → read the relevant file → one targeted web fetch → ask the user. Don't run multi-source research sweeps for tasks answerable from the codebase. A full web-research pass costs 20–50K tokens; most code tasks cost under 5K. Fetching more than 2–3 URLs for a single coding task is a signal to stop and ask instead.
- **A faster/cheaper agent run usually *failed*.** A deep-research or workflow fan-out that finishes quicker and cheaper than expected has often died mid-way and returned nothing — confirm the result object is non-empty before trusting the metric. And reserve fan-outs for genuinely open-ended questions: one deep-research pass is tens of subagents and millions of tokens. If you can enumerate the sub-questions yourself, do the work inline (grep → read → one fetch).
- **Context is RAM, not memory.** (Karpathy: LLMs are "fuzzy CPUs.") Fill it with what the task needs — no more. Watch for context poisoning (compounding early errors), distraction (noise burying signal), and clash (contradictory instructions).
- **Early expensive operations compound.** Every tool result is re-fed on every later turn, so a costly turn-2 mistake multiplies all session. Keep early turns cheap, defer heavy work, `/clear` rather than carry bloat. Suppress verbose output by default (pipe to `tail`; read full only on failure) — a re-run re-injects the whole thing.
- **Inline before subagent.** A subagent costs ~25–40K tokens of orchestration; an inline `WebSearch` ~5–10K, a `grep` near-free. Spawn only for synthesis, adversarial verification, or 10+-file exploration; do routine "find X" / "understand this module" inline. In a fan-out the verify phase is the cost sink (~80% of subagents, cache tokens dominate) — lower the verify-claim cap, one vote per well-sourced fact.
- **Start fresh on topic switches.** `/clear` between unrelated problems; break complex tasks into small committed steps.
- **AI has no taste.** Review output for: excess try/catch, needless abstractions, bloat instead of refactoring, generic naming (`data`, `result`, `utils2`), comments that restate code, gratuitous emoji or marketing tone. The fix is one thing: **match the surrounding code's idiom** so a diff doesn't announce a different author.
- **AI-sounding prose is a tell too.** Scrutinize shipped words — UI copy, empty states, READMEs, generated narrative — as hard as code. Cut the LLM register (*delve, leverage, robust, seamless,* "it's worth noting"), marketing vapor, rule-of-three padding, hollow summaries. Lead with the specific; short declaratives; read it aloud. Full list in [DESIGN.md § 11.1](DESIGN.md). On drafting: if a paragraph fights back, source more — don't draft more; the struggle means you don't understand the topic yet. Confident first draft, light edit, shelve a weak one rather than sand it down.
- **The four agent failure modes** (Karpathy), each already a rule here: (1) unverified assumptions → surface tradeoffs, ask first; (2) abstraction hypertrophy → minimum code; (3) collateral changes → touch only what the task needs, log adjacent cleanup in `backlog.md`; (4) no success criteria → define "done" and loop until verified.
- **AI is a tool, not a substitute for discipline.** Apply the fundamentals — perf audits, bundle analysis, review — to generated code. High LOC means nothing if it's bloated.
- **Vibe coding for throwaway; engineer the rest.** The moment a user depends on it, you owe it *agentic engineering* (vibe coding raises the floor; this raises the ceiling). Litmus test: **can you defend the output** under review? If not, you're still vibe coding.
- **Intent specification is the new coding.** The unit shifts from typing lines to delegating macro-actions; the scarce skill is judgment — what to delegate, how to specify, how to review fast. Write non-trivial logic as a prose spec first (trigger, inputs, mechanism, success criteria). **LLMs automate what you can verify** — build the feedback loop first.
- **Make instructions agent-legible.** Setup/deploy/run steps as copy-pasteable markdown blocks, not brittle scripts. Document the APIs, CLIs, and logs an agent can sense and drive — the more it can sense and drive, the more it closes the loop unattended.
- **Closed-loop validation** is the biggest force multiplier: when the agent can answer "did it work?" itself, every iteration is fast.
- **Keep this file current.** Append concise notes when something surprises you (a failed pattern, a correct invocation, a quirk). This is scar tissue — grow it, don't rewrite it.
- **Write big plans to files.** Spec large tasks to a `docs/` markdown file and review before executing.
- **Sweep for orphaned wrapper shells after long-running commands.** A background polling wrapper (`until ps -p $(pgrep -f "...")...; do sleep N; done`) can outlive its process: once the PID exits, `pgrep` returns empty and the `until` loop never resolves, sleeping forever. Run `pgrep -fl "<project-path>"` before declaring done and `kill` stragglers. Fixes: prefer a Monitor tool over inline polling, or invert to `while pgrep -f "..."; do sleep N; done` so the loop exits when the process disappears.

---

## Influences

- **Andrej Karpathy** — "make it work, then make it good"; LLM-as-fuzzy-CPU; eval-as-the-loop ("LLMs automate what you can verify"); context over prompt engineering; the closed-loop bar for trustworthy agents; the 2026 shift from vibe coding to *agentic engineering* (intent spec + task decomposition) and the four failure modes (unverified assumptions, abstraction hypertrophy, collateral changes, missing success criteria).
- **Pieter Levels (levels.io)** — ship fast and ugly; boring tech beats shiny; solo-friendly defaults (vanilla, SQLite, single-file, cheap hosting); profit before scale; don't add a dependency you can't maintain alone; talk to users daily.

When in doubt: **ship the smallest version that works, then iterate on what real users do, not what you imagine they'll do.**

---

## FirstPassRx — project-specific scar tissue

Append-only. These are quirks specific to this repo's data sources and tooling, not universal rules.

- **GoodRx and Cost Plus Drugs both 403 a plain `fetch()`/WebFetch call, but a real browser session
  (Chrome extension navigate + get_page_text) gets through cleanly.** Bot-protection is keyed on
  TLS/browser fingerprint, not URL shape. For any future cash-price work, drive the real browser
  tool, not WebFetch — WebFetch will look like a dead end that isn't actually dead.
  Counter-intuitively, a plain server-side Node `fetch()` (used in `scripts/validate-prices.mjs`)
  *does* get through to Cost Plus Drugs (though still 403s on GoodRx) — different rate-limit tier
  than the WebFetch tool's IP/UA, so the live-validator script still works even though ad hoc
  WebFetch calls don't.
- **GoodRx's bare drug-name slug page (`/albuterol`, `/activella`, `/divigel`, `/climara`, ...)
  defaults to whichever strength/form the page picks first — often NOT the one a specific formulary
  cell needs.** Don't take the first price you see as truth for a specific dose. The page's own
  "Edit" control exposes every real strength/form/quantity combo as a `<select>`; picking the right
  one and hitting "Confirm prescription" rewrites the URL with `?label_override=&form=&dosage=&quantity=`
  params that deep-link straight to that exact combo — reuse that URL as both the citation link and
  the price source so the link and the number always match. See `goodRxParams` in `src/lib/cash.ts`.
- **A brand-name price is not a substitute for a missing generic price.** When GoodRx has no page at
  the exact generic strength/form a cell describes but does have the *brand* at that strength, don't
  attach the brand price — brand can be 3-10x the generic and would badly overstate real cost. Leave
  it link-only and log the gap in `issues.md` (see the Climara 0.05mg case).
  - **Cost Plus Drugs product pages sometimes fail to hydrate on the first `get_page_text` read**
  (shows only "Skip to Main Content" — a client-side price-calc race, not a real 404/error). A second
  read on the same tab after a beat resolves it. Don't treat this as "no price available" without a
  retry.
- **State Medicaid MCO rosters churn — verify the current list before building a payer set, don't
  trust memory/training data.** Molina exited Virginia Medicaid mid-2025; a plan named "VA Premier"
  doesn't exist. One `WebSearch` for "<state> Medicaid managed care organizations <year>" before
  scaffolding a new guide's payer list is cheap insurance against citing a defunct or wrong plan.
  Same instinct applies to commercial-plan rebrands (Amerigroup → Wellpoint happened in 6 specific
  states, not nationwide — check the state list, don't assume a rebrand is universal).
- **This session's browser-preview tool (`preview_screenshot`) intermittently returns a blank or
  corrupted frame after a `scrollIntoView`/`scrollBy` + reload sequence, on an otherwise-healthy
  page.** Confirmed via `document.body.innerText` / computed-style reads returning correct content
  every time the screenshot was blank. Treat `preview_eval` DOM/style reads as the authoritative
  verification signal; retry `preview_screenshot` at most once or two before trusting the DOM read
  over it — don't burn turns re-screenshotting a real bug that isn't there.
- **Never fan a Workflow out past 2 concurrent agents without asking first.** Two data-gathering
  Workflow scripts in one session (one `pipeline(10 payers) → parallel(4 classes)` = ~55 agents, one
  ~30 agents) both hit "Server is temporarily limiting requests" on ~85% of agents — the fan-out
  width overwhelmed the API regardless of the formal per-workflow concurrency cap. The user's
  correction was blunt and specific: never more than 2 at a time without asking, even under a
  standing "don't stop to ask, just decide" instruction from the same session. Recovery worked
  because each agent had been told to checkpoint its own JSON to
  `data-gathering/<stamp>/<payer>[-<class>].json` before returning (per the `formulary-data` skill) —
  reading those files off disk recovered the ~15% that did succeed instead of needing to re-run
  anything. For any future multi-payer/multi-class gather, do it in small batches (≤2 concurrent)
  and confirm scale with the user before launching, not after something breaks.
- **Check `src/data/state-index.json` before spawning a payer-metadata discovery phase for any
  state.** It already holds pre-vetted formulary URLs, PBMs, and market-segment info for several
  states (populated by an earlier `state-formulary-index` run) — the VA/NY workflow above launched
  a full payer-metadata-gather phase without checking this first, burning agents to re-discover
  data that was already sitting in the repo. Grep it first; only spawn discovery for states/payers
  actually missing from it.
- **`data-gathering/<stamp>/` checkpoints do not survive between sessions — they're gitignored and
  live only in that session's worktree.** A later session picking up "resume from the checkpoint"
  language in `backlog.md`/`issues.md` found the entire `data-gathering/va-diabetes-2026-07-01/`
  and `data-gathering/ny-ace-2026-07-01/` directories simply gone (the worktree that wrote them had
  been cleaned up). The checkpoint-then-return pattern only protects against *that session's*
  connection drop, not against the directory outliving the session. Don't treat an unmerged
  checkpoint as durable state referenced from committed docs across sessions — either merge it into
  `formulary.json` promptly, or note in the backlog that the checkpoint may need re-gathering from
  scratch next time, not "resume from disk." **Before concluding a referenced checkpoint is gone,
  check the main checkout's `data-gathering/` directory, not just the current worktree's.** A
  2026-08-05 session started in a fresh worktree, found `data-gathering/pa-all-topics-2026-07-25/`
  missing there, and initially assumed it needed a full re-gather — but the original 2026-07-25
  gather had run directly against `/Users/pranava/Projects/FirstPassRx` (the main checkout, not a
  worktree), so all 68 checkpoint files were still sitting there untouched. `git worktree list` +
  `ls <main-checkout>/data-gathering/` costs nothing and can turn a "re-gather from scratch" task
  back into a free recovery.
- **`validate()`'s count-floor (every payer × active class must have a cell) means a guide can't be
  committed with partial payer coverage.** Adding a new multi-payer guide (e.g. VA diabetes: 8
  payers × 4 classes) can't be merged into `src/data/formulary.json` piecemeal as each payer's
  research finishes — a guide with 3 of 8 payers filled in fails `npm test` immediately, because
  every existing payer must cover every non-`comingSoon` class. Gather the full grid in a scratch
  location (agent checkpoints, or a Workflow's returned results) first, and only write the guide
  into `formulary.json` once every payer × class cell is present; if the gather run comes up short,
  leave `formulary.json` untouched and report the gap rather than half-merging.
- **Enforce the hard 2-concurrent-agent cap *inside* a Workflow script by chunking, not by trusting
  the workflow's own concurrency cap.** `parallel()`/`pipeline()` run up to `min(16, cores-2)`
  agents at once by default — well above this project's hard limit. To actually get ≤2 concurrent,
  loop over the item list in chunks of 2 and `await parallel(chunk...)` per chunk (a plain `for`
  loop with a sliced array), rather than calling `parallel()`/`pipeline()` once over the full list.
- **GoodRx's exact-dosage query params can be guessed directly from the pattern — no need to click
  through the page's "Edit" UI every time.** The format is
  `label_override=<slug>&form=<tablet|capsule|...>&dosage=<N>mg&quantity=<count>`; navigating
  straight to a guessed URL (e.g. `?label_override=lisinopril&form=tablet&dosage=10mg&quantity=30`)
  landed on the exact strength/quantity page on the first try for 4/4 ACE inhibitors this session.
  Cheaper than the click-through-Edit-and-Confirm flow documented earlier for the HRT patches (that
  flow still exists as a fallback if a direct param guess doesn't resolve to the right page).
- **Cost Plus Drugs product slugs aren't always `<genericname>-<strength>-<form>` — verify with the
  site's own search before assuming a 404 means "not carried."** `benazepril-10mg-tablet` 404'd,
  but the real product exists at `benazeprilhcl-10mg-tablet` (search suffixes the salt form, "hcl").
  `enalapril-10mg-tablet` similarly 404'd; the real slug was `enalaprilmaleate-10mg-tablet`. Fix:
  hit `costplusdrugs.com/medications/?query=<genericname>` first, read the real product link off
  the results table, and only fall back to a "not carried" conclusion if the search itself comes up
  empty. Also reconfirms the known hydration race (CLAUDE.md above): the price-calculator box can
  render empty on the first `get_page_text` read even on a URL that resolves fine — reload once
  before concluding a product isn't priced.
- **`src/data/formulary.json` remains canonical; the app loads generated guide chunks.** Run
  `npm run data:split` after editing the canonical file and commit `src/data/generated/index.json`
  plus `src/data/generated/guides/*.json` with it. `npm test` checks that the chunks are current;
  `npm run dev` and `npm run build` regenerate them. This keeps one auditable source while stopping
  each new state/prescription guide from inflating the initial browser bundle.
- **Never use a bare `===` as an echo separator in Bash commands — zsh equals-expansion kills the
  whole compound command.** Any word starting with `=` makes zsh try to resolve the rest as a
  command path (`(eval): == not found`, exit 1), so `grep … ; echo ===; grep …` silently drops
  everything after the first grep. Quote it (`echo "==="`). Bit a workflow agent and the main
  session on the same day (2026-07-02).
- **A plain `WebFetch` on a large government PDL PDF can return only binary/metadata with no
  readable page text, even though the PDF itself is real and fetchable** — same "looks dead but
  isn't" category as the GoodRx/Cost Plus bot-protection note above, just a different cause (PDF
  parsing, not bot detection). The NYRx PDL (85 pages) needed the PDF-reading tool to extract real
  text; a naive fetch alone would have wrongly concluded the source was unreadable. For any future
  large-PDF formulary source, try a dedicated PDF tool before downgrading verification to
  `partial`/`example` on the assumption the document is unreachable.
  **Confirmed 2026-07-20 this isn't a "large PDF" problem specifically:** two small eMedNY PDFs
  (135KB/7pp, 313KB/20pp — `FormularyFileInfo.pdf`, the NYRx Preferred Drug Quick List) hit the
  identical WebFetch "corrupted/binary data" false-negative. No separate PDF tool was even needed —
  WebFetch's own tool result names the local path it already saved the raw bytes to; plain `Read` on
  that path pulled full text both times. Check the saved path before reaching for a dedicated PDF
  tool or concluding the source is dead.
- **A brand-new state (no `state-index.json` entry, no existing guide) needs its Medicaid
  administrator/PDL identity discovered from scratch via live search — never assume the agency name
  from training data.** Illinois HFS's PDL and pharmacy-benefit structure (administered directly, no
  contracted PBM) was confirmed by search + a live fetch of the actual `illinois.gov` PDL PDF before
  citing anything, per the existing state-Medicaid-roster-churn rule above. Same instinct, now
  proven for a state with zero prior footprint in this repo, not just a payer-roster refresh.
- **The Workflow tool's `args` global can arrive as a JSON-encoded string in this harness, not the
  parsed object its own docs describe.** A first `formulary-gather` invocation threw
  `undefined is not an object (evaluating 'cells.length')` immediately, even though `args` was
  passed as a real JSON object (not a string) in the tool call. A minimal diagnostic script
  (`log(typeof args)`) confirmed `args` was literally the string `'{"hello": "world", ...}'`. Fix:
  every workflow script should defensively do
  `const parsedArgs = typeof args === 'string' ? JSON.parse(args) : args` before destructuring —
  baked into `.claude/workflows/formulary-gather.js`. Also: a brand-new hand-authored script only
  works reliably invoked via `script` (inline) the first time; a cold `scriptPath` call to a file
  that was never run via `script` hit the same bug immediately — resubmit inline once, then switch
  to `scriptPath` for later runs/edits.
- **`fm.formularynavigator.com` and `uhcprovider.com` join the "looks blocked but isn't" list** (see
  the GoodRx/Cost Plus Drugs note above): both block Claude's `WebFetch` (a domain safe-browsing
  check), but a plain `curl` with a browser User-Agent gets the real PDF every time. For any payer
  formulary hosted on FormularyNavigator or a big-carrier provider domain, try a direct `curl`
  fetch before concluding the source is unreachable.
- **A `git diff` on `formulary.json` after a Python `json.dump` re-serialize can look enormous
  (thousands of lines) even when only a couple of guides actually changed.** Adding 8 records to
  `ny-ace`/`ny-nsaids` produced a 4500-line default-algorithm diff touching `va-diabetes`/
  `il-nsaids` too — but `git diff --diff-algorithm=histogram` on the same change showed the true
  edit (~1300 insertions, 4 deletions), and a Python equality check confirmed every untouched
  guide's parsed content was byte-for-byte identical. Myers diff gets confused by JSON's repetitive
  `},`/`{`/`],` structural tokens once line positions shift from an insertion earlier in the file.
  Use `--diff-algorithm=histogram` (or compare parsed JSON directly) before assuming a huge diff
  means unintended reformatting.
- **`.claude/workflows/formulary-gather.js` is the reusable gather script for any future (state,
  topic) expansion** — parameterized by `{stamp, state, today, payerTasks}` where each payerTask
  carries one payer plus its full list of assigned classes (one agent per payer, one fetch,
  every assigned class covered from it — never one agent per (payer, class) cell, which
  re-fetches the same source N times; see `docs/agent-runs.md` cost lever #1 and the 2026-07-06
  row for the confirmed incident this shape fixes). Chunks agent calls to the hard ≤2-concurrent
  cap itself, so it's safe to invoke directly without re-deriving the chunking logic. `npm run
  validate-coverage` reports the full national (state × topic) grid plus a payer-roster cross-check against
  `state-index.json` — run it before scoping any new gather batch instead of hand-counting gaps.
- **Run `npm run archive-sources` after every gather-and-merge cycle, not just when convenient.**
  `scripts/archive-sources.mjs` already exists (committed 2026-07-06) and does exactly what a future
  session needs: fetches every cited reference URL with a browser UA, saves raw bytes to `sources/`
  (gitignored — keeps binaries out of git), and commits a `sources/manifest.json` provenance entry
  (url, sha256, http status, content-type, size, first_archived/last_verified) keyed for drift
  detection. It was forgotten for 3 consecutive multi-topic merges (MD, VA, MA shipped 2026-07-07
  with zero new archive entries) before a user reminder caught the gap — running it afterward
  backfilled 52 → 196 entries in one pass. Make it the last step of every merge, right alongside
  `npm run data:split` and the test suite, not an optional afterthought. The raw bytes only persist
  for the current worktree's lifetime (same durability caveat as `data-gathering/<stamp>/`
  checkpoints — see the entry above) but the committed manifest survives regardless, so even a
  future session that lost the cached bytes knows exactly which URL/hash to re-fetch instead of
  re-discovering the source from scratch.
- **The multi-topic merge (checkpoint JSON → new/expanded guides in `formulary.json`) has a stable
  shape across every state gathered so far (NY, MD, VA, MA, IL) — recreate it, don't reinvent it.**
  A generic `merge_state(state_code, region, today, ckpt_dir, payer_order, payer_meta_by_id,
  topics, glossary_source_guide)` Python function folds per-payer/per-class checkpoint JSON into
  one-or-more new guide objects: `topics` is a dict of `guide_id -> {label, topicId, topic,
  unitNoun, classIds, classes_source_guide, include_coming_soon}`, reusing an existing guide's
  class taxonomy (`ma-inhalers` for inhaler classes, `ny-ace` for ace-inhibitor, `va-diabetes` for
  diabetes classes, `md-menopause` for menopause-HT classes) rather than re-authoring class
  metadata per state. Always emit a minimal 2-term glossary (PA, step therapy) rather than copying
  a source guide's full glossary — sourceIds are guide-scoped, so a copied glossary breaks
  `validate()`'s cross-guide resolution. *Expanding* an existing guide (adding new payers to
  `il-nsaids` rather than creating a brand-new guide) needs one extra manual step beyond
  `merge_state()`: append the new payers/records/references directly to the existing guide object
  (reusing `build_record()`), since `merge_state()` only ever appends brand-new guides to
  `d["guides"]`. This script lives in the session's scratchpad, not committed to the repo — a
  future session needs to recreate the same shape (or hand-merge) rather than expecting to find it
  on disk.
- **A large government PDL PDF (100+ pages) is cheaper to mine by targeted keyword search + page
  reads than by reading the whole document.** IL HFS's 150-page PDL was covered for all 14 needed
  drug classes by searching for each class's section heading and reading only those pages (SABA/
  ICS/ICS-LABA/LAMA on pages 9-13, ACE inhibitors on 44-45, diabetes classes on 23-28, HRT classes
  split across 74/139/150) rather than reading page 1 through 150 in order. Applies to any
  100+ page formulary/PDL source once you know the class names to search for.
- **A PDF table-extraction artifact can fabricate a drug form that doesn't exist in reality — sanity-
  check extracted entries against real drug knowledge, don't just transcribe the table.** The IL
  Medicaid gather's GLP-1 extraction produced `"OZEMPIC TABS PREFERRED_WITH_PA"` — Ozempic
  (semaglutide) has no FDA-approved tablet form; the real oral semaglutide product is Rybelsus, a
  separate line in the same PDF. This is almost certainly a multi-row/multi-NDC table collapsing
  during extraction, not a real formulary entry. The research agent caught it by flagging the
  anomaly explicitly in its `verificationNote` rather than silently transcribing it as fact, and
  used Rybelsus as the authoritative oral-semaglutide preferred pick instead — the right instinct
  when a PDF extraction produces something that contradicts known drug facts (a molecule/dosage-
  form pairing that doesn't exist) is to flag it and cross-check, not trust the raw extracted text.
  A second, similar case the same gather caught: `SPIRIVA RESPIMAT 2.5 MCG/ACT` appeared twice in
  one extracted table with conflicting Preferred/Non-Preferred status on the same line item, almost
  certainly a pack-size/NDC collision in the source table — flagged in the record's
  `verificationNote` rather than arbitrarily picking one status, so a human reviewer knows to
  verify at the point of prescribing rather than trusting a silently-resolved guess.
- **A payer's own PDL wording style — not the state — determines whether a "non-preferred" hit is a
  genuine PA barrier (reword) or a real cost-tier-only item (reclassify to `alternatives`).** Every
  Medicaid MCO's binary Preferred/Non-Preferred PDL seen across NY/MD/VA/MA/IL gathers is the
  reword case (being "non-preferred" **is** the PA trigger under these payers' own process). The
  IL gather was the first to also hit the inverse for real: `bcbs-illinois-commercial`, an actual
  multi-tier **commercial** Marketplace plan (not Medicaid), had "Tier 3/4, non-preferred" items
  with no PA/step criteria stated anywhere in the source — these are genuinely just costlier-but-
  covered and belong in `alternatives`, not `paRequired`. Check the payer's *document structure*
  (binary PDL vs. real tiered cost-sharing) each time, not an assumption carried over from the
  last payer in the same batch.
- **Cash-link resolution is keyed on the drug NAME, not strength/form — and the UI (`ResultCard`/
  `PrescribeOptions`) looks it up by `agent.inn` ALONE, not `inn + brand`.** Two consequences bit
  the 2026-07-09 cash-price sweep: (1) a matcher must hit the *inn* string, not just the brand — the
  existing micronized-progesterone rule matched only `/micronized progesterone|prometrium/` and so
  the bare inn "progesterone" (the actual progestogen-cell value) fell through to a link-only
  fallback until the matcher was broadened to `/progesterone|prometrium/`; (2) two forms sharing one
  inn can't be told apart — both ipratropium cells carry inn "ipratropium bromide" (one HFA aerosol
  ~$234, one nebulizer solution ~$34), so a single rule serves both and must pick one representative
  price (chose the generic nebulizer, noted the HFA caveat in the rule comment). When measuring the
  cash-price gap, measure it *per cell on the preferred agent* (the 177-cell number that actually
  matters to a user), not `KNOWN_UNPRICED_GAP`, which counts every covered name including the
  alternatives long tail and reads far scarier than the headline-recommendation gap.
- **A bare generic-name cash matcher silently mis-prices multi-ingredient COMBO drugs — always
  exclude combos with a negative lookahead.** `/\bmetformin\b/` matched ~50 covered combo names
  (Synjardy, Xigduo XR, Trijardy, Janumet/sitagliptin-metformin, glipizide/pioglitazone/saxagliptin-
  metformin) and priced them all as cheap plain metformin ($29.63) — badly wrong for $300-600 brand
  combos, and worse than the prior link-only state because it shows a confidently-wrong number. A
  code-review pass (regex-shadowing angle) caught it. Fix: `/^(?!.*\b(?:dapagliflozin|empagliflozin|
  sitagliptin|glipizide|pioglitazone|synjardy|xigduo|...)\b).*\bmetformin\b/i` so combos fall
  through to the SGLT2 rules (a reasonable proxy — the SGLT2 is the costly component) or the no-price
  fallback. Same trap applies to any single-agent matcher whose drug appears in fixed-dose combos.
- **The mirror-image of the above: adding a new combo rule at the array's tail doesn't fix
  anything if an existing single-agent rule for its component molecule still sits earlier.**
  `CASH_LINK_RULES` is matched with `.find()` (first match wins), so appending new `xigduo`/
  `synjardy` combo rules after the pre-existing `dapagliflozin`/`empagliflozin` single-agent rules
  left them fully dead — `"XIGDUO XR"` still resolved to plain dapagliflozin. A code-review pass
  caught it the same day it shipped. When adding ANY new rule whose match string is a superset or
  variant of an existing rule's, grep every existing rule for the new rule's component molecule
  names first, and insert the new rule *above* any rule it could collide with — appending to the
  end is only safe when nothing upstream could also match the new pattern.
- **GoodRx exact-dosage deep links still work by guessing params, but two 2026 quirks:** (1) the
  Ozempic page has migrated to the new *oral* semaglutide tablet as its default and gates the
  injectable pen behind a client-side "Switch" control that `?form=pen` no longer overrides — capture
  the pen via the manufacturer cash price the page surfaces (NovoCare "$199", vs ~$950 standard),
  same as Jardiance ($249) and Lantus ($35) surface manufacturer/copay-program prices rather than a
  plain coupon; (2) for injectable brands (Trulicity/Lantus/Humalog/Victoza/Tresiba) the **bare slug**
  (`goodrx.com/trulicity`) lands on GoodRx's own sensible 1-carton/1-vial default and is more reliable
  than fighting the quantity param (a `quantity=4` was interpreted as 4 cartons = 4 months). The
  headline number to record is the "Standard GoodRx price" (CVS-anchored at the session ZIP), matching
  the existing inhaler rules' convention.
- **Cost Plus product slugs are inconsistent — some carry a salt + brand suffix, some don't — so
  discover the real slug from the search page's DOM instead of guessing.** `metformin-500mg-tablet`,
  `naproxen-500mg-tablet`, `meloxicam-15mg-tablet` resolve on the plain `<generic>-<strength>-<form>`
  pattern, but `dapagliflozin-10mg-tablet` 404s and the real slug is
  `dapagliflozin-propanediol-10mg-tablet-farxiga` (salt + brand suffix). Fastest discovery:
  `navigate` to `costplusdrugs.com/medications/?query=<generic>`, then
  `javascript_tool` → `[...document.querySelectorAll('a[href*="/medications/"]')].map(a=>a.href)` to
  read the real product hrefs (the search rows aren't exposed in the accessibility tree, so
  `read_page` won't surface them). Ibuprofen (any Rx strength) is genuinely not carried — a real
  "not carried" outcome, GoodRx-only by design.
- **A BOGL (`boglActive:true`) requires the generic to be AB-substitutable for the EXACT preferred
  product/device — not just "a generic of the same molecule exists somewhere."** The 2026-07-11 VA
  sweep flipped the four `va-inhalers` `lama` cells to BOGL because a generic tiotropium exists — but
  the preferred agent is **Spiriva Respimat** (a soft-mist inhaler with NO AB-rated generic), while the
  only generic tiotropium is a **HandiHaler dry-powder capsule**: a different, non-interchangeable
  device a pharmacist can never substitute at the counter, so DAW accomplishes nothing. Code review
  (device-nuance angle) caught it; reverted all four to `genericAvailable:false, boglActive:false`.
  Contrast the *clean* same-device BOGLs that stuck the same day: Symbicort MDI→generic
  budesonide-formoterol (Breyna, same MDI), Advair Diskus→Wixela (same DPI), Spiriva **HandiHaler**
  capsule→generic tiotropium capsule (same capsule) — all AB-rated to the exact preferred product.
  Rule: before setting `boglActive`, confirm the generic shares the preferred agent's **dosage form +
  delivery device**, not merely its INN. Soft-mist (Respimat), Ellipta/Breo, and other proprietary
  devices usually have *no* generic even when the molecule does — leave those `genericAvailable:false`.
- **For a Medicaid MCO cell, verify against the MCO's OWN FormularyNavigator `FBO/<n>/<Payer>.json`
  NDC export, not a mirror of the statewide PDL.** VA's Cardinal Care MCOs follow the statewide DMAS
  PDL, so an earlier gather filled the Aetna Better Health cells by copying FFS data and marking them
  `partial`. Fetching Aetna's own export (`fm.formularynavigator.com/FBO/111/Aetna_Better_Health_of_Virginia.json`,
  27 MB, 102,529 NDCs, per-NDC `drug_tier`/`prior_authorization`/`step_therapy` flags; curl+browser-UA,
  the host 403s a plain fetch) both upgraded 9 cells `partial`→`verified` AND surfaced a real BOGL the
  mirror had encoded wrong. The FBO JSON is the authoritative payer-branded source; the per-NDC
  `drug_tier` label even names the statewide tier ("State PDL Non-Preferred"), so one MCO's export also
  reveals what the shared PDL does for every sibling MCO. Blob is byte-identical across payers pointing
  at the same FBO number, so committing it costs ~nothing (git dedups by sha).
- **A spawn_task chip's background session lands its own worktree/branch — fold it into the active
  PR with `git cherry-pick`, don't open a second PR.** A UI bug flagged mid-session (the `roleOf()`
  false-"Generic"-badge bug above) was spun off as a background task; it landed 2 commits on
  `jam/quizzical-mahavira-84cc82` in its own worktree, sharing the same base commit as the active
  session's branch. `git merge-base` confirmed the shared base, so `git cherry-pick <sha1> <sha2>`
  applied both cleanly with zero conflicts — cheaper and cleaner than merging or opening a rival PR.
  After tests passed (307/307, +2 for the new regression test) and the branch was pushed, removed
  the now-redundant worktree (`git worktree remove`) and deleted the local branch (`git branch -D`).
  Also: `.claude/launch.json`'s dev-server preview should set `"autoPort": true` on every
  configuration — a fixed port hard-fails when a concurrent session's dev server already holds it,
  which is common when multiple worktrees/spawn_task sessions run against this repo at once.
- **A new topic's gather can't blindly reuse a prior topic's payer roster metadata (`formularyUrl`/
  `formularyId`) — verify each payer's document is actually shared across topics before copying.**
  When scaffolding `ma-osteoporosis` from `ma-ssris`'s 5-payer roster (2026-07-21), 4 of 5 MA payers
  publish one PDF covering every drug class (safe to reuse `formularyUrl` verbatim), but MassHealth's
  MHDL splits every drug class into its own numbered table (`pubtheradetail.do?id=23` = respiratory
  agents, `id=49` = osteoporosis) — the gather agent caught the mismatch itself via WebSearch and
  cited the right table, but the *payer object's* UI-facing `formularyUrl`/`formularyId` still needed
  a manual post-merge fix since the merge script had copied it from the SSRI guide unchanged. Fix
  applied to the reusable merge script: sync `payer.formularyUrl` to whatever the checkpoint's own
  `primarySource.url` actually says, every time, rather than trusting the source guide's copy.
- **A `formulary-gather.js` invocation can hit the session usage limit before any agent starts** (not
  a per-agent rate-limit) — the whole chunk fails instantly with `You've hit your session limit ·
  resets <time> (America/New_York)`, zero checkpoint files written. Same lever as the rate-limit
  case (docs/agent-runs.md #10): check current time against the stated reset before retrying: if
  the reset has already passed, an immediate retry with byte-identical `args` succeeds (confirmed
  2026-07-21, `ma-osteoporosis` — failed at a "resets 4:30am" message when the actual time was
  already 7:31am, retried immediately and got all 5 payers clean).
- **A plain `WebFetch` on a large government PDF can dump the ENTIRE document into context as
  inline content, not a summary — a new, worse variant of the existing "looks dead but isn't"
  pattern.** Confirming the Medi-Cal Rx Contract Drugs List (242 pages) was live and current for
  the CA new-state-discovery pass (2026-07-22) cost an enormous, unplanned amount of context: the
  tool result came back as the full extracted PDF text spread across dozens of `<document>` blocks
  in the very next turn, not the "processed by a small fast model" summary the tool's own
  description promises. This differs from the earlier-documented failure mode (WebFetch claiming
  "corrupted/binary data" on a readable PDF) — here the fetch *worked* but skipped summarization
  entirely and attached the raw document. For any future large-PDF confirmation (verifying a PDL is
  live/current, checking an effective date), prefer a narrower probe: `curl` + `grep` for a specific
  keyword/date, or a page-range-limited read, rather than a blanket `WebFetch` on a URL suspected to
  serve a large PDF — there's no way to know in advance whether WebFetch will summarize or dump.
- **GoodRx's bare-slug default product resolution is non-deterministic session-to-session, not a
  one-time bug — always pin explicit dosage/form/quantity params for a drug with more than one real
  strength on the market, even after a session sees the bare slug "work."** `goodrx.com/zoledronic-
  acid` landed on the WRONG 4mg oncology-dose product on 2026-08-02, then on the CORRECT 5mg/100mL
  osteoporosis dose on 2026-08-09 — same slug, same drug, different session, different default.
  Confirms the params-pinning fix already used elsewhere in `cash.ts` (e.g. the alendronate/
  raloxifene rules) is load-bearing, not just defensive style — don't skip it because "the bare slug
  looked fine this time."
- **GoodRx's "Physician-administered" page tag (vs. "Specialty Drug") reliably signals there is NO
  retail/pharmacy cash price to capture at all — check this before concluding a molecule is merely
  bot-blocked.** Confirmed 2026-08-09: romosozumab/Evenity and pamidronate both load a normal GoodRx
  page with drug info, but neither has a "Choose pharmacy"/"Standard GoodRx price" panel — the page
  itself states the drug is physician-administered (buy-and-bill only), so a self-pay retail price
  structurally doesn't exist. Zoledronic acid/Reclast, by contrast, is also professionally
  administered but IS tagged "Specialty Drug" and DOES get a real pharmacy dispensing price. Don't
  keep retrying a "Physician-administered"-tagged drug in future sessions hoping for a price — the
  tag itself is the answer, not a temporary block.
- **`scripts/validate-prices.mjs`'s "covered drug names" set is narrower than it looks — mirror its
  exact computation before hand-predicting a `KNOWN_UNPRICED_GAP` number, don't reimplement from
  memory.** It only counts `preferredAgent.inn`, `preferredAgent.brand`, and `alternatives[].drug`
  for non-`comingSoon` classes — it deliberately excludes `paRequired[].drug` entirely. An ad-hoc
  script that also counted `paRequired` names (2026-08-09) produced 156 "unmatched" names against
  the real script's 21 for the identical rule set — a 7x overcount that would have led to shipping
  the wrong ceiling value. When you need this number before running the real script (e.g. to decide
  whether a new rule is worth adding), copy the covered-set-building loop verbatim rather than
  guessing which record fields count.
- **AcroForm field NAMES in real-world government/payer fillable PDFs lie — fill by widget
  position, verify by render, never by name alone.** (Universal lesson, mirrored from
  coding-best-practices/CLAUDE.md, 2026-08-25.) MassHealth's own Inhaled Respiratory Agents PA
  form has "No" checkboxes named `Yes Please list the dates/duration…`, its Member ID field named
  `Date of birth` and its DOB field named `MI`, and all three outcome checkboxes (Adverse/
  Inadequate/Other) named `Adverse reaction_N`; the MA standard form shares one field name
  (`undefined_5`) between two different questions, so setting it answers both. Reliable loop:
  dump widget page+`/Rect` per field with pypdf (resolve `/Parent` for names; read `/AP` `/N`
  keys for the real radio export states — irregular: `/0`…`/5`, `/On` beside `/`, `/True1`/
  `/False1`, `/Sometimes_7`), map name→meaning by position against the page text, fill, then
  render the filled page and LOOK at it. The position-verified field maps for the MA pilot live
  in `docs/pa-drafting/templates/`; the PDF_Tools `fill_pdf` MCP also misreports every radio
  option as "Yes" — set radios via pypdf (`/V` on the group + `/AS` on the matching kid) instead.
- **The PDF_Tools MCP is sandboxed to ~/Documents, ~/Downloads, ~/Desktop — repo/worktree paths
  are refused.** Pattern that works: a `~/Downloads/firstpassrx-pa-workbench/` scratch dir, copy
  PDFs in, operate, copy outputs back into the repo. Its `fetch_pdf_from_url` runs on the user's
  machine and is a NEW fetch tier for the "looks blocked but isn't" family: mass.gov 403s
  WebFetch AND serves an HTML interstitial to curl-with-browser-UA, but `fetch_pdf_from_url`
  gets the real PDF — and so does a plain **Node fetch** with a browser UA
  (`scripts/validate-pa-forms.mjs --live` gets 200 + correct bytes from mass.gov). Fetch-tier
  rankings are per-host (GoodRx: Node fetch fails, browser works; mass.gov: curl fails, Node
  fetch works) — try the next tier before declaring a source dead, and record which tier worked.
- **A state PDL's direct-PDF URL is not a stable permalink — it can rot well inside the 90-day
  freshness window, even while the underlying content is unchanged.** Maryland DHS renamed its
  Medicaid PDL PDF 3 times in 8 weeks (`PDL-1-1-2026-update-3-26-2026.pdf` →
  `PDL-7.1.2026-Final-v5.pdf` → `PDL-updated-8-6-2026.pdf`), 404ing every previously-cited direct
  link across 7 shipped guides while the document's actual class-level content (menopause-HT
  absence, SGLT2/SSRI/bone-resorption rows) stayed byte-for-byte the same per `grep` re-check. The
  routine 90-day elapsed-time freshness check never catches this — it only measures the guide's age,
  not whether the cited URL still resolves. `npm run archive-sources`/`trace:live` are the actual
  detectors for this; a direct spot-`curl` (or WebFetch) on a handful of cited PDF URLs per state,
  independent of the elapsed-time heuristic, is worth doing periodically. Fix is link-only (update
  `references[].url`/`accessed`/`payer.formularyUrl`) — don't re-verify or re-stamp the guide's
  drug-level data unless the re-fetched document's content actually differs.
- **MassHealth publishes one numbered fillable PA form per drug class on the MHDL — the index is
  scrapeable and the forms revise on a months-scale cadence.** Index:
  `mhdl.pharmacy.services.conduent.com/MHDL/pubpa.do?category=Prior+Authorization+Forms+for+Pharmacy+Services`
  (plain curl+browser-UA works); each entry links `pubdownloadpa.do?id=N` with DOC and PDF ids
  paired (PDF usually N+1). The full 77-form registry (class → ids + effective dates) is
  archived at `docs/pa-drafting/masshealth-pa-form-registry-2026-08-24.json`; the
  inhaled-respiratory form went Rev. 01/26 → 07/01/26 inside six months, so any template built
  on a form needs `npm run validate-pa-forms:live` (sha256 drift check) in the refresh ritual.
  Note the plan-routing table printed on every MassHealth PA form's page 1 is itself the
  authoritative per-MCO submission-channel source (faxes, portals) — no separate hunt needed.
- **`txvendordrug.com` (Texas Medicaid's Vendor Drug Program) joins the "looks blocked but isn't"
  list, but at the whole-domain level, and it needed the real browser tool specifically — neither
  plain `curl` nor WebFetch got through.** Confirmed 2026-08-28 scaffolding Texas as a new state:
  every page and every direct PDF on the domain (including the guessed-URL July 2026 PDL,
  `2026-0724-preferred-drug-list.pdf`) 403'd both a browser-UA `curl` and `WebFetch`, but the
  in-app Browser tool's real session read the page text and PDF cleanly. The current PDL isn't
  linked as a direct `.pdf` href from the "Preferred Drugs" page at all — the visible "July 24,
  2026, PDL" link goes to a news announcement page with no PDF link on it either; the real file
  lives at a guessable `sites/default/files/docs/YYYY-MMDD-preferred-drug-list.pdf` pattern
  (confirmed against the one known-good Jan-2026 link already present in search results) and had
  to be found by pattern-matching, not by following a link. Texas Medicaid's PDL is otherwise the
  same single-statewide-PDL shape as NY/PA/AL/CA — every Medicaid/CHIP MCO is contractually
  required to follow it, so no separate MCO rostering is needed.
- **2026-10-21: the user raised the cap for Haiku search/extract agents to 4 concurrent** ("for
  the search, you can do them in batches of four"), with Sonnet for cross-checks and Opus
  coordinating. The ≤2 rule above still applies to anything else, and drop back to 2 on the
  first "temporarily limiting requests" error. The daily 5 PM run follows
  `docs/daily-burndown.md`, which encodes this.
- **The in-page UAT harness (`scripts/uat-interactions.js`) loads via Vite's `?raw` import and
  runs each task in a same-origin iframe sized to the device.** Clear `localStorage` before each
  task: the app now remembers the last plan, so a stale pick silently skews "cold start" counts.
  Measure a tall target by its first ~160px, not its bottom edge, or an opened panel reads as
  extra swipes.
- **Cash prices are looked up by INN alone, so two products sharing an INN share a price.** On
  2026-10-21 every Wegovy cell showed Ozempic's $199 and every Saxenda cell Victoza's $154
  (semaglutide/liraglutide). Weight-loss records now carry "(weight management)" in the INN and the
  weight-product rules sit at the TOP of `CASH_LINK_RULES`. Same trap for any dosage form sharing a
  molecule: narrow each priced rule to the exact captured form (Codex flagged methylphenidate
  capsules/LA/patches, lisdexamfetamine chewables, phentermine capsules, Climara Pro, Evamist in one
  day). Before adding a priced rule, list every covered name it would match.
- **State-first gathers (2026-10-21): one Haiku agent per payer document, all classes in one read,
  then ONE Sonnet pass per state that edits the checkpoint files in place.** ~16–19K tokens per cell
  vs 120K+ for single-class gathers, and the Sonnet pass caught a real error in every state (a
  shifted-fields MD Medicaid file, Evekeo picked as "preferred", absence read as exclusion on lists
  that don't claim completeness). Reuse a checkpoint for a payer on the same document (national UHC
  PDL across states, Medicaid MCOs on a statewide PDL, a national PDP) but copy it only AFTER the
  Sonnet pass. Shared brief + taxonomy live in `data-gathering/new4/`; merge with
  `scripts/merge-gather.mjs`.
- **A script that filters a list it will write back must filter a copy.** `merge-gather.mjs
  --exclude-payers` first ran `source.payers = source.payers.filter(...)` on the source guide, which
  silently deleted Cigna from `md-ssris` and shipped a broken commit. `npm test` caught it only
  because `validate()` checks every record's payer exists — and `npx vitest` summary showed 162
  tests instead of ~1000; read the total, not just "passed".
- **Correction (2026-10-21): "Ozempic tablets" (oral semaglutide 1.5 / 4 / 9 mg) is a real 2026
  product.** The earlier note in this file (IL gather) called an "OZEMPIC TABS" PDL line a table
  artifact because Ozempic had no tablet at the time; by October 2026 it appears in the DC PDL,
  Florida Blue, Molina IL and IL HFS lists, and GoodRx's Ozempic page defaults to the tablet (see the
  GoodRx note above). Treat it as a diabetes GLP-1 (never as weight-loss coverage). Re-check
  "doesn't exist" drug-fact rules against current sources before telling agents to reject a line.
- **Deterministic audit loop (2026-10-22): extract → audit → agents review only flagged checks →
  apply.** `python3 scripts/source_rows.py <url>` caches a cited formulary and extracts rows
  (tier/PA/ST/QL by column; MassHealth HTML entity-safe); `node scripts/audit-cells.mjs --state=XX`
  checks every preferred agent, PA item and alternative against those rows; reviewers write a fixes
  file for `node scripts/apply-cell-fixes.mjs` (exact names, audit note, validated write). The first
  MA run passed 1,832 of 2,020 checks and flagged 153 — reviewing 153 rows with the source text in
  hand is far cheaper than re-gathering 305 cells. See docs/data-audit.md.
- **Never strip HTML with a regex that treats "<" as a tag start.** The first MassHealth parse
  dropped everything after a bare "<", so "PA - < 6 years" read as plain PA for every adult on
  duloxetine, trazodone, alprazolam and gabapentin. Use html.parser/html.unescape on raw bytes.
- **Copy-ready sigs come from one reviewed label table, not from gather agents.** Agents wrote
  "standard label dosing" that was often a single fixed dose (10 mg zolpidem for women, 900 mg/day
  gabapentin with no titration, Risperdal Consta without the 3-week oral overlap, aripiprazole 5 mg
  for schizophrenia). `node scripts/apply-label-sigs.mjs --state=XX --topics=...` applies
  scripts/data/label-sigs.json (first match wins; optional strength regex; unmatched listed).
  Name a pick precisely ("...extended-release (XL)") — a bare or "XL/SR-type" name matched the
  wrong formulation's row twice in one review.
- **GoodRx: the in-app browser was blocked after one read on 2026-10-22; the user's Chrome session
  read 28 pages cleanly.** Extract only the price with javascript_tool
  (`/STANDARD GOODRX PRICE\s*\$\s*([\d,.]+)/`) and print `location.pathname` to catch redirects —
  `metoprolol-tartrate` silently redirected to the ER page. Output containing `location.search` is
  blocked by the tool's privacy filter. Each adalimumab biosimilar has its own GoodRx page.
- **Archived HTML can carry live third-party tokens.** Box-hosted IL criteria pages embedded a
  preview read token, a request token and signed avatar URLs; scripts/redact-secrets.mjs now masks
  those shapes and a test scans every committed archive.
- **`npm test` was vitest-only, which strips types, so PRs #22 and #23 merged green while the Pages
  deploy failed at `tsc -b` and the live site froze at PR #21 for a day.** `npm test` now runs
  `tsc -b --noEmit` first. If the site looks stale, check `gh run list` for a red "Deploy to
  GitHub Pages" before suspecting caching.
- **The agent-cap hook reads `.claude/agent-cap` relative to the shell's working directory.** A
  `cd data-gathering/<stamp>` in a Bash call silently dropped the cap to the default 2 for the next
  Agent launch. Keep the shell at the repo root (use paths, not `cd`) during a gather.
- **Gather agents file a class's "alternatives only" drug as the pick, and a Sonnet check can miss
  it (2026-10-27).** Two of three CA payers picked buspirone for the benzodiazepine class, whose
  description lists buspirone only as an alternative; the Medi-Cal Sonnet check passed it. Put "the
  pick must belong to its class (taxonomy says which drugs are alternatives only)" in every gather
  and check prompt, and print every merged pick (inn | strength) for one Opus pass before commit.
- **A class missing from a Medicaid PDL is not an uncovered class.** TX Medicaid's PDL "holds a
  subset of the formulary"; a Haiku agent set `noCoveredAgent` on thiazides because no single agent
  was on the PDL. Non-PDL classes are covered on the state formulary: pick the standard generic,
  mark partial, say "not a PDL class".
- **Name the form in the pick's INN when the strength reveals it** ("Tacrolimus ointment",
  "Bupropion HCl XL", "Aripiprazole (long-acting injectable, monthly)"). Cash lookups key on the
  INN alone, so a bare "Aripiprazole" on an LAI cell showed 30 oral tablets' price (review, PR #25).
- **Label-sig rules: same strength can mean different labels.** Clindamycin/BPO 1%/5% is once daily
  as Duac and twice daily as BenzaClin; a sig rule can't tell them apart, so the sig names both.
  Run a Sonnet fact-check with web search over every new sig rule — on 2026-10-27 it found 3 wrong
  sigs and 7 regexes that would hand one product another's directions (Triumeq, Tenoretic, Lyrica
  CR, Aveed, Aplenzin, Otezla XR).
- **Cost Plus Drugs has a public price-list API — never scrape its pages for prices again.**
  `https://api.costplusdrugs.com/pricelist/cpd` returns the whole catalog (~2,400 products, 4 MB,
  plain `fetch`/`curl` works; the website itself is behind a Cloudflare challenge) with slug,
  strength, form, stock and `price_per_unit`. The page's cash price = `price_per_unit × units +
  cash_dispensing_fee` (shipping excluded); units are in the entry's own billing unit (`ea`, `g`,
  `mL` — an inhaler billed per gram is `pack_size` units). `npm run costplus` audits every rule's
  path (DEAD/DRIFT/out of stock) and lists preferred picks Cost Plus sells at the same strength,
  form and release; `-- --write` regenerates `src/data/costplus-prices.json`, which the app prices
  from. First run (2026-11-02): Eliquis delisted, 6 stored prices off by >15%, 239 cells gained a
  link. The catalog also proves a strength exists, which `scripts/check-dose-strength.mjs` uses to
  fix picks whose strength can't deliver the sig's starting dose.
- **Name matching against a vendor catalog needs both directions.** "atenolol ⊂ atenolol-
  chlorthalidone" and "clindamycin ⊂ clindamycin-benzoyl peroxide" pass a one-way word check; require
  every catalog molecule word to be in the pick too, and don't treat salt words that distinguish
  molecules (furoate vs propionate) as noise.
- **PA criteria: extract a national document once, then copy.** Humana's Part D criteria (one
  extraction from the GA guides) filled 240 items across 6 states with `apply-pa-criteria
  --all-states`; UHC's national commercial PDL needed re-keying instead, because each state gives
  UHC its own payer id (`uhc-ga`, `uhc-nc`, `ny-uhc-commercial`, ...). `build-pa-targets.mjs
  --summary` ranks payers by drugs still missing criteria — start with the multi-state ones.
  Coverage of published criteria varies a lot by state: OH/NC/PA Medicaid print criteria for
  nearly every class, TX/NY only for PDL classes with clinical edits, IL HFS for 2 of 11 newer
  classes. An agent's "0 sets" for a class usually means the state publishes none, not a miss.
- **From a worktree session, a PreToolUse hook blocks Write/Edit into the main checkout's
  `data-gathering/` (2026-11-03).** `docs/daily-burndown.md` says checkpoints live in the main
  checkout, but a worktree session can't write there with the file tools (Bash `mv` still works).
  Keep the gather dir in the worktree (`data-gathering/` is gitignored there too), point agents at
  the worktree path, and copy the dir to the main checkout before the worktree is removed.
- **A deterministic audit that SKIPs everything reports nothing, and the ledger still says "verified"
  (2026-11-22).** `audit-cells.mjs` printed `SKIPPED 519 · OK 0` for every common-drug state for two
  weeks because `source_rows.py` only knew the MassHealth-era layouts. Read the OK/SKIPPED split, not
  the exit code. The generic `pdlcols`/`tiered` layouts now cover most PDLs and tiered lists; a state
  with more SKIPPED than OK checks needs a layout before its cells count as audited.
- **PDL column headers are centred, not left-aligned (TX, NC).** Assigning a cell to the column whose
  label starts at or before it put every TX/NC non-preferred drug in the preferred column (67 false
  flags in NC). A column starts halfway between its label and the previous one.
- **`source_rows.py` reads the archived edition first** (`sources/manifest.json` `saved_path`), so an
  audit checks a record against the document it cites. `--live` compares against today's edition; a
  different sha256 means the source was reissued (KY Medicaid PDL, found 2026-11-22).
- **A label-sig regex with a literal space misses the parenthesised INN form.** `nitrofurantoin mono`
  never matched "Nitrofurantoin (monohydrate/macrocrystals capsule)", so those cells kept the agent's
  "5 days (label)". Use `\W+` between words in `label-sigs.json` rows, and re-run
  `apply-label-sigs --dry-run` to see unmatched picks after any rule edit.
- **"VA" is the State of Virginia here, never the U.S. Department of Veterans Affairs (user, 2026-11-22).**
  Spell "Virginia" out in labels, payer names and UI copy (a test enforces it for guides and payers).
  The Veterans Affairs National Formulary is a separate federal payer FirstPassRx does not cover; cite
  VA/DoD guidelines only as "U.S. Department of Veterans Affairs" evidence.
- **"By medication" groups a product by `productKey` (src/lib/medicationEntries.mjs), not exact wording
  (2026-11-22).** Dovato had ~30 spellings and the picker showed only Texas. The key is the product's
  words plus form/device tokens (~po, ~inj, ~td, ~vag, ~mdi, ~dpi, ~neb, ~er, ~dr); dosing notes in the
  " · strength" part never enter it, single letters stay (Humulin N ≠ R), and only HCl/sulfate are
  stripped (diclofenac sodium ≠ potassium). Merges the data justifies (bare brand, no-form spelling when
  the product has one form everywhere, branded salt spelling) live in the generated
  `medication-aliases.json`. A first cut that dropped the strength part merged Ozempic tablets with the
  pen and estradiol patch with the vaginal insert; `scripts/check-medication-catalog.mjs` (in npm test)
  now fails on any product × state without a plan card or any entry that mixes two forms.
- **Reading a downloaded PDF here: PyMuPDF, not the Read tool.** The Read tool's page renderer needs
  poppler (`pdftoppm`), which this machine doesn't have, and `pdftotext`/`qpdf` are missing too.
  PyMuPDF (`fitz`), pdfplumber and pypdf live in the user site-packages, which `python3 -I` (required
  for untrusted downloads) drops: run `python3 -I` and `sys.path.append(<~/Library/Python/*/lib/python/site-packages>)`
  before `import fitz`. Grep every page for the drug names first, then print only those pages
  (Aetna's 252-page Advanced Control guide → pp.36-38 for HIV, legend on p.21).
- **The per-medication map counts a plan as one payer in one state.** A national PDP or UHC list
  that appears in 10 states is 10 plans; say so next to any "N of M plans" figure (the view does).
- **Archive reference IDs are guide-scoped.** Reused IDs can point at different URL editions;
  `guideSourceTargets()` preserves them with URL suffixes. Parse `--only=URL` by slicing the
  option prefix: splitting on every `=` truncates query parameters and can refresh the wrong edition.
- **Priority lists replay from pinned inputs.** `npm run priorities:fetch` is an explicit network
  refresh; ordinary checks are offline. Use `extract --check` for a raw-source replay and review
  source reissues before updating pins. Cash gaps are exact names in `scripts/data/cash-gaps.json`,
  not a numeric ceiling to raise when adding guides. See `docs/test-maintenance.md` for update rules.
- **A row floor only bounds the count from below, so a reader that reads a table twice passes it
  (2026-11-29).** The Ohio UPDL reader gave 2,148 rows, 621 of them repeats with section headings
  filed as drugs, because two tables on one page were each read to the page end. The real count
  is 1,453 and the old floor (1,719) sat above it. `source-registry.mjs` now also fails
  `DUPLICATE_ROWS` (over 10% repeats of page + raw text) and `HEADING_ROWS`. When you set a floor,
  count distinct rows and check that a table stops at the next heading.
- **A fixed y cut above a page footer drops the last ruled row.** Texas's reader stopped at y=690
  and lost seven products whose row ended just above the footer (Anoro Ellipta, Cardizem,
  mycophenolic acid). Take the cut from the footer's own position on that page.
- **A check that tested nothing has to say so.** `sources:check-cached` printed "0 need work" on
  any checkout without the gitignored row cache, and `sources:replay` re-validated cached rows
  without re-extracting. The replay now passes `--refresh`, the cached check prints `NOT CHECKED:
  N of M documents` and `--require-rows` makes that an error. `audit-cells --strict` fails when
  more checks were skipped than read. Read the counts in the last line, not the exit code.
- **`npm run check:push` is the gate before a push; `npm run hooks:install` wires it to
  `git push` for every worktree.** It refuses a branch behind its remote, a dirty tree, tool
  attribution in commit messages, credentials or `/Users/...` paths in added lines, a reader or
  floor change without a clean row check, a failing `npm test`, and a test run under 5,700 tests.
  Pass `--base=origin/<branch>` when the branch you push to is not your upstream. It cannot run
  the browser: UAT stays a separate step (`uat.md`, `npm run uat:check`).
- **The `tier` field sometimes holds a finding, not a tier** ("Not on the PDL; ...", "Not listed
  ...", UHC's "E (may be excluded...)"). Anything that reads `tier` to decide what to tell a
  doctor must go through `coverageUnconfirmed()` in `src/lib/paRequest.ts`; the result card and
  the across-states view share it, and tests pin both. A "not listed, but considered preferred"
  tier is covered and must not match.
- **`verificationNote` is the audit trail, not reader copy, but its review entries often hold
  the correction.** Deleting every `[Sonnet check ...]`/`[Audit ...]` entry left UHC Kentucky's
  famotidine card saying "the pick is the suspension rather than the tablet" above a tablet pick.
  `readerNote()` (`src/lib/readerNote.ts`) keeps what an entry says ("Reviewed 2026-11-06: ...")
  and drops how the review ran: script paths, checkpoint names, `[Sig set ...]`. A model name is
  reworded ("Sonnet check" → "review"), never cut with its sentence: the sentence usually holds a
  caveat too. A dataset-wide test fails if a model name or raw tag reaches the page or a note
  empties out. Add a new tag shape there when a script starts writing one.
- **The push check caught what a clean `npm test` had just missed, and the review caught the
  check.** Three app tests timed out at 5 s only when another process was busy (now 20 s). The
  machine-path rule matched "/home/" inside a formulary URL; the hook tested HEAD whatever commit
  was being pushed. A gate needs its own review and a run under load before it is trusted.
- **A git hook passes `GIT_DIR` to everything it runs, and a test that builds its own repository
  will then write to the real one.** The first push through the new hook ran
  `inventory-cli.test.mjs`, whose `git init` and `git config user.name` landed in this
  repository's shared config: `core.bare = true` (every worktree stopped working) and a fixture
  committer identity. Restored by hand the same hour; no commit was made in between.
  `check-push.mjs` now clears the repository variables, and the test passes a cleaned
  environment to its own git calls. Any test that runs git in a temp directory must do the same.
  Try a hook with a real `git push`; running its script by hand does not have the hook's
  environment. If git says "must be run in a work tree", read `.git/config` first.
- **A barrier printed for named strengths belongs to those strengths (UAT-002).** The product key
  ignores strength, so "Compare plans" on metformin 500/850/1000 mg showed UHC's 625/750 mg
  exclusion. `productFindings()` now leaves a barrier off when the plan lists the asked strengths
  freely, and the reverse. It changed 234 of 43,411 lookups; none went empty. When a PA item is
  strength-specific, put the strengths in its `drug` text so this rule can see them.
- **`validate()` rejects a `paRequired` reason containing "non-preferred" or "higher tier".** Say
  what the plan requires ("needs prior authorization under the PDL, p.3") and cite the page.
- **Across states: a partly verified pick the plan lists counts as covered; the star needs every
  cell verified.** `partial` usually means the list omits a strength or form, not that coverage
  is in doubt. Only `example` records and `coverageUnconfirmed()` tiers are "unknown".
- **vitest swallows `console.log`.** For a one-off survey inside the test runner, write to a
  file in the scratchpad and delete the throwaway test before committing.
- **PR review method that worked (PR #38, two rounds).** Opus agents for clinical cell review
  against the archived source pages, at most two at once and each given named states; Sonnet for
  the scripts and tests diff; UI and every claimed finding checked inline before acting. About
  220K tokens per agent. Two agents stopped at a usage limit and resumed from their transcripts
  with nothing lost, because each wrote findings as it went. Keep a state file in the scratchpad
  so a context reset costs minutes, not the review.
- **PA worksheets live in sessionStorage, prescriber details in localStorage (2026-12-14).**
  A draft holds clinical text about a patient, so it ends with the tab; the prescriber's name,
  NPI, phone and fax are the clinician's own and persist. Patient name, DOB and member ID are
  never fields: the letter keeps them as brackets. Tests must clear sessionStorage and call
  `resetPrescriberCache()` in `beforeEach`, or one test's draft leaks into the next.
- **The agent-cap hook counts agents running at the same time, not agents per session.** When
  it blocks a launch, wait for one to finish; the session total is not capped.
- **A cash rule's regex needs a word boundary when its molecule is the tail of another name
  (2026-12-14).** `/albuterol/` matched "levalbuterol", so the levalbuterol rule below it never
  ran and every levalbuterol cell showed albuterol prices; oral albuterol and Airsupra fell to the
  HFA-inhaler rule too. Write `\balbuterol`, and put the longer name's rule first.
- **New state, start to finish (2026-12-22): `scaffold-state-gather.mjs` → 5 Haiku batches → 2 Sonnet
  reviews → `land-state.mjs`.** Add the state's PDL to `scripts/data/gather/state-sources.json`,
  download it, scaffold, launch one Haiku agent per batch (old8, new4pc, A, B, common6) with a
  one-line prompt pointing at the generated BRIEF.md, then two Sonnet reviews (old8+new4pc;
  A+B+common6) pointing at CHECK.md plus the gatherers' flagged points. Measured: a batch is 3-5 min
  and 170-230K tokens, a review 4-5 min and 190-250K, `npm test` 25 s. A state lands in about 30
  agent-minutes, so the limit is how fast sources are found, not the agents.
- **The landing found four things a clean checkpoint validation did not (Indiana).** (1) `validate()`
  rejects `boglActive` without `preferredAgent.genericAvailable` (land-state now sets it). (2) A
  "verified" note that says "a human should confirm" fails a dataset test: open questions go in the
  agent's report, or the cell is partial. (3) H. pylori kits (Voquezna Triple/Dual Pak) filed as
  acid-reflux alternatives fail a test. (4) Picks spelled differently from the sig table keep the
  gatherer's sig; `align-gather-picks.mjs` renames the known ones. If a later step fails after the
  merge, re-run with `--derived-only` (a second merge is a no-op: guide ids are never overwritten).
- **A code agent editing a build step breaks `npm test` for everyone in the same worktree until it
  finishes.** The priorities agent had `build-priorities.mjs` reading a file it had not generated
  yet, so pretest failed for 20 minutes while Indiana waited to be committed. Run code agents with
  `isolation: "worktree"` (symlink `node_modules`, no install) and cherry-pick their commits; keep
  data gathers, which only write under `data-gathering/`, in the main worktree.
- **The generic `pdlcols` reader misreads Minnesota's PDL and still reports 1,439 rows.** It files
  the preferred column as the section heading and every drug as non-preferred, so the audit said
  "record says no PA; source row has PA" for most preferred picks. An audit whose mismatches are
  nearly all on preferred picks is a reader fault: open three rows before trusting it.
- **Kentucky is the export source for the two national payers, and its prose names Kentucky.**
  `scaffold-state-gather.mjs` exports with `--allow-state-text` and rewrites "Kentucky"/"KY" in the
  prose fields; it refuses CT, NJ and NY, where UHC's "E" code means something else.
- **A committed brief template must not carry a home-directory path.** The PyMuPDF one-liner had the
  literal site-packages path and the push check rejected it; use `os.path.expanduser('~/Library/...')`.
- **State PA law lives in `src/data/pa-state-rules.json`, built from `scripts/data/pa-law/*.json`.**
  `npm run pa-rules:check` runs in pretest; `npm run pa-rules:live` re-opens every cited statute and
  looks for the recorded quote (PDFs through PyMuPDF). Only entries with a citation, URL and quote
  count as verified; the builder downgrades the rest. Legislature sites that block scripts (CA, NY:
  403; CT, IL: TLS chain) report BLOCKED, which is not a failed quote.
- **Reusing a national payer in every new state skews anything that counts spellings (2026-12-22).**
  Each new state copies the UnitedHealthcare and Humana picks, so "most widely listed spelling"
  renamed the across-states entry for Dovato twice in one night and broke five tests each time.
  `split-formulary.mjs` now counts a spelling once per plan document (the payer's formulary URL) and
  prefers a spelling without a strength tail. Any count over records should ask whether it means
  records or documents.
- **A form word in one state's pick splits a brand in two.** Louisiana wrote "…tenofovir alafenamide
  tablet [Biktarvy]"; every other state left "tablet" out, so the bare-brand alias vanished and
  `?med=biktarvy` matched nothing. `brandAliases` now treats spellings that differ only by a missing
  form word as one product. If a MedicationMap test times out looking for a star, check the alias
  table before blaming load.
- **Changing `scripts/source_rows.py` marks every cached document STALE_EXTRACTOR, and pretest
  fails.** Run `npm run sources:replay` (about four minutes for 209 documents) after merging a
  reader change, then `npm test`.
- **"Not a PDL class; covered on the state formulary" is for old generics only.** A brand with no
  generic that a PDL leaves out (vonoprazan, Prolia), weight-loss drugs, and BPH tadalafil printed
  only as a pulmonary-hypertension product are "Not listed on PDL; coverage is not confirmed".
  `align-gather-picks.mjs` applies this when a state lands.
- **A gather agent that sees `git status` change will report it as its own accident.** Two agents
  warned that tracked files had changed while the coordinator was landing another state. Tell
  agents in the prompt that another process is merging, and check the diff touches only the
  landing state's guides before committing (compare parsed guides against HEAD).
- **A PDL that prints no PA rule needs one official sentence, and the sentence may not say PA.**
  Alaska's page asks for "a prescriber's documentation of medical necessity" for an off-list drug;
  Montana's rule is in the administrative code, not the PDL; Arkansas's is in a pharmacy policy the
  PDL links. Quote it in the checkpoint `notes` and in the commit; without one the cells stay partial.
- **Catalog audit (2026-12-22): `node scripts/audit-medication-map.mjs` lists splits, merges, prose keys and
  odd names in "By medication"; it is a survey, so read the buckets, not an exit code.** A review of the
  first version found it had merged topical into oral/nasal products, IR into ER (Adderall, Ambien, Seroquel,
  Detrol), Brisdelle into paroxetine and naproxen sodium into naproxen, because the key dropped the words
  "ir", "immediate", "topical", "external" and every salt. Rules now: those words stay in the key; only
  HCl and sulfate are left out of a key (as on main); no other salt is, because venlafaxine besylate is not
  venlafaxine HCl and desvenlafaxine fumarate is not the succinate product. A molecule whose salt is optional
  everywhere is named in `SAME_PRODUCT_SALTS` (amlodipine besylate, and 28 one-salt drugs added later that day; a test fails if a second salt of any appears), never a rule over salts; a bare spelling joins the product's only `~` form, and that
  is all. `scripts/check-medication-catalog.mjs` reads route and release from each label's own words (not
  from the key, so a key rule cannot hide a merge) and fails on two routes or two releases in one entry;
  `catalogMerges.test.ts` pins named pairs. Compare a key change against the previous catalog before
  trusting it: old key → new keys must never split, and a new key must not join two molecules. Tablet and
  capsule are one `~po` bucket, so an entry's name is chosen from the labels naming the majority dose form.
  A restriction or tier opening "Not listed anywhere...", "Medical benefit...", "Carved out..." is
  unconfirmed, not preferred; one that also says "PA required"/"requires prior authorization" stays PA
  (`coverageUnconfirmed`, `statesPaRequired`), and a pick whose tier is "Not covered" is not covered
  (`coverageDenied`). An entry named with a strength filters the view to that strength, so a pick's
  "name · strength" label names its entry by the part before " · ". State top-drug links
  (`state-top-drugs.json`) are computed by split-formulary (`topDrugEntry`, not per render): the entry the most
  plans in that state list, only when at most 10% of the plans listing the molecule list it under another entry
  (atorvastatin and "atorvastatin calcium" compete as one molecule) and its name has no strength; metformin
  tablet and ER split the plans, so no link.
- **An `alternatives` note can state a barrier, and nothing stopped the UI from counting it as covered (2026-12-22).**
  About 1,150 of 31,519 alternatives say "Tier 2, PA required", "clinical criteria apply", "ST" or "trial and
  failure"; Across states counted each as covered with no PA. `alternativeBarrier(note)` in `src/lib/paRequest.ts`
  is the one reader (pa, step, nonformulary or none): the map status, the lookup finding, the plan's-pick line and By
  state all ask it. A note that says "no PA" outright wins, unless an age follows ("no PA under 21"). When a
  matcher is loosened or tightened, dump every distinct note it flags and every PA-worded note it does not, and
  read both lists: the first version had 150 false positives from "no PA, step or QL printed".
- **"Not preferred: PA required" was read as a negated clause, so 11 Medicaid picks showed as no barrier.**
  `affirmativeRestriction` drops "no/not/without ... PA" clauses; "not preferred/on/listed/printed" describes the
  listing and no longer negates, and a colon ends the clause. Old rule, harmless until a view summed it into
  "Same pick on every plan". A new view that aggregates an old status turns its rare misreads into headlines:
  review the aggregate lines against the records, not only the new code.
- **A pick behind a barrier beside a clean alternative usually means a class-wide rule the alternative's note
  does not repeat** (Texas Medicaid statins: duplicate-therapy PA on every statin, stated on the pick). By state
  says a product "clears every plan" only when every plan's own pick is clear, and "every plan" only when the
  topic's guide holds all of the state's plans (49 of 910 guides hold fewer); otherwise it gives the number read.
- **Tab build method that worked (2026-12-22):** a question list per user type first (`docs/pharmacy-questions.md`),
  then one agent per disjoint file set in its own worktree (Opus for the new lane and for product keys, Sonnet for
  additions), cherry-picked onto one branch, then two read-only Sonnet reviews: one running the new functions over
  the whole dataset and reading the output, one on UI, URL state and tests. The data-run review found both P1s;
  reading the diff would not have. About 250K tokens per build round, 260-360K per review.

- **A label clean-up is a data edit: replay the derived files.** After any `formulary.json` change run
  `data:split`, `build:seo`, `priorities:build`, `state-top-drugs.mjs --top=50` and
  `validate-prices.mjs --update-gaps`, or `npm test` fails on a stale file. Relabel drugs through
  `scripts/rename-drug-labels.mjs` and its tables in `scripts/data/`, not by hand.
- **`audit-cells --no-extract` on a fresh checkout SKIPs uncached documents.** Run it without the
  flag for a state you have not extracted yet, and read the SKIPPED count.
- **A PDL code whose key says "PA / criteria apply" does not settle PA either way.** Nebraska's CL:
  record PA where the criteria ask for a trial or form, otherwise say no separate PA is recorded,
  quote the key, and leave the cell partial.
- **A PDF's text layer can hold text the page does not show (2026-12-22).** The MaineCare PDL keeps
  old step-order numbers as white text in an empty column; the reader turned them into "step order
  8" on 94 record strings. When a column reads fuller than it looks, check span colour against the
  drawing behind it and render the page. Row audits cannot catch this: they read the same layer.
- **A Highmark search row's PA and quantity limit are icons, not text (2026-12-22).** The notes
  cell is empty on a restricted row, and reading it that way dropped Vesicare LS's PA. Run
  `extract_highmark_html` and read `flags`.
- **A formulary printing a generic does not mean it is sold.** Lists carry rivaroxaban 20 mg and
  apixaban lines though pharmacies buy neither; `genericAvailable` then told the card "a generic is
  fine". Check CMS's NADAC file for the exact strength before setting it
  (`docs/generic-switch-audit.md`).
- **`merge-gather.mjs` labels a guide from the state code**; Virginia is now spelled out there.
  A new label path needs the same.
- **"PA for some patients" has many wordings (2026-12-22).** "no PA at 6+ (PA under age 6)", "PA only
  for ages under 6", "(PA for more than two)", "no PA unless previously treated". A matcher change
  in `paRequest.ts` needs the before/after dump of every distinct alternative note (about 9,200), and
  both lists read: the changed ones and the age notes that still read as full or no PA.
- **A ruled drug list reads with PyMuPDF's `page.find_tables()`** (Arizona AHCCCS: 1,488 rows, 30
  lines of reader). Try it before writing an x-position reader. After editing `source_rows.py`, run
  `sources:build`, then `sources:replay`, then `sources:build` again.
- **The canonical dataset is `src/data/formulary/`, one file per state (2026-12-22).** This replaces
  "`src/data/formulary.json` remains canonical" above: that file is now assembled and gitignored. After
  `git pull` or a branch switch run `npm run formulary:assemble`; after a hand edit run
  `npm run formulary:save`. See `docs/formulary-files.md`.
- **A scoped change no longer needs the whole loop (2026-12-22).** `npm run test:changed` scopes a
  state-file edit to that state; editing one reader in `source_rows.py` now replays only its own
  documents (this replaces the older "marks every cached document" note; shared helpers, dispatch or a
  PyMuPDF upgrade still stale everything); `check:push` reuses a pass on the same clean tree for 30
  minutes. `npm test` and the push gate are as strict as before.
- **Splitting a generated file from its parts needs a three-way check.** "Save" from a stale copy
  reverted pulled state files with exit 0, and an untracked new state file passed every local check.
  `formularyState()` now returns current / stale / edited / conflict; anything that writes refuses the
  last two it cannot resolve, and a script that only reads imports `fresh-formulary.mjs` first.
- **`land-state.mjs --dry-run` does not combine the batch files (2026-12-23),** so it reports every
  cell missing. Run `combine.py <payer>` first, or skip the dry run.
- **A second PA mention in a note undoes a condition (2026-12-23).** `alternativeConditional` needs every
  PA-bearing clause to carry the condition, so "PA required unless X. Listed as needing PA (p. 62)." read
  as plain PA. A trailing "(Optimal Dose PA)" after "PA only above 1/day" read as a barrier the same way.
  Word the source note without "PA" and test the exact string. "IR"/"immediate" now leaves the product
  key when a tablet or capsule is named and no ER/DR is beside it (this narrows the catalog-audit entry
  above).
- **"until <date>" in a reader field goes wrong overnight.** `node scripts/expire-dated-notes.mjs --write`
  runs daily in the burndown; write such clauses as their own "; ..." segment so it can drop them.
- **A generic's reference brand is part of the product when the molecule has two (2026-12-23).**
  "(generic Adderall XR)" had taken Mydayis, and generic Duac had taken BenzaClin, Acanya and Onexton,
  so plans read covered for products needing PA. The catalog key change that passed its own audit still
  held 8 wrong joins: after any key change, compute with the status functions which entries give one
  plan both a covered row and a PA row from different old keys, and read every line.
- **Several agents can edit one state file at once; merge by record, not by line (2026-12-23).**
  Four worktree agents changed `VA.json` in one batch. When the cherry-pick conflicted, a
  three-way merge over parsed JSON (records by payer and class, listed drugs by name) left only
  two rewordings of the same route to choose between. `JSON.stringify(x, null, 2)` plus a newline
  round-trips the state files exactly.

