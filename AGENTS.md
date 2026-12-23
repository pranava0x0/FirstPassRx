<!-- cbp:base-start -->
# AGENTS.md: Universal Development Principles

> Base rules for any project that seeds from this repo. Project files extend them and win on conflict (they're the local source of truth).
>
> **This file is loaded into every session, so everything in it is paid on every cold start.** Codex reads it directly and stops adding instruction files once their combined size reaches `project_doc_max_bytes`, 32 KiB by default and configurable ([Codex docs](https://learn.chatgpt.com/docs/agent-configuration/agents-md)); a project's nested AGENTS.md files share that budget. Claude Code reads AGENTS.md directly only when no CLAUDE.md exists, so this repo keeps a `CLAUDE.md` that imports it with `@AGENTS.md` ([Claude Code docs](https://code.claude.com/docs/en/memory#agents-md)). The ~20 KB budget below is this repo's own, stricter than either client. Keep it to rules that fire on most sessions. Detail lives in the companion files below — load one when its trigger fires, not by default.

## Companion files — load when the trigger fires

| File | Load it before… |
|---|---|
| [DELEGATION.md](.cbp/DELEGATION.md) | delegating, spawning agents, fanning out research, or judging session/token cost |
| [DESIGN.md](.cbp/DESIGN.md) | building or restyling any UI |
| [WRITING.md](.cbp/WRITING.md) | writing shipped copy, READMEs, PR text, decks or commit messages |
| [TESTING.md](.cbp/TESTING.md) | writing tests, claiming a fix is done, or trusting a green suite |
| [DATA.md](.cbp/DATA.md) | writing an ingest/parse/refresh step, touching a dataset, or fetching from an external source |
| [SECURITY.md](.cbp/SECURITY.md) | adding a dependency, handling a secret, or publishing anything |
| [PERFORMANCE.md](.cbp/PERFORMANCE.md) | a UAT pass, a payload or layout change, a refresh, fetch or LLM pipeline, or any claim about speed, responsiveness, CPU, memory or graphics use |
| [GIT.md](.cbp/GIT.md) | any commit, push, branch, merge, PR, or history cleanup |
| [LEDGER.md](.cbp/LEDGER.md) | you want the original context behind a rule (dated archive, never loaded by default) |

In a project seeded with `seed.sh --cbp`, the companions live in `.cbp/`, and only the ones already used are there. When a trigger fires for one that is missing, run `.cbp/seed.sh --fetch NAME.md`, then read it.

A rule that fires on 1% of sessions does not belong in the 100% file. When you learn something new, put it in the companion file whose trigger matches, and only promote it here if nearly every session needs it.

## Defaults the user keeps retyping

These are the repo owner's working preferences, not universal practice; a project overrides any of them in its own rules. A sweep of every session and PR from May to October 2026 (2,003 typed messages, 773 PRs; 2026-10-20) ranked corrections by how many separate days the user typed them. Each of these already had a rule in a companion file, and the user retyped it anyway, because a companion file loads only when its trigger fires. So the one-line versions live here. **When a correction recurs on five or more days, add its line here.**

- **Agents:** web search first, then one or two Sonnet agents at most. No fan-out. Every agent starts at ~110K tokens, so a Haiku agent is not a cheap one; under five lookups, search in the main loop. (31 days, 22 projects; [DELEGATION.md](.cbp/DELEGATION.md))
- **Slop:** run `.cbp/tools/slop_writing.py` on every text surface you wrote (comments, READMEs, skills, specs, PR text, decks) and `.cbp/tools/slop_design.py` on UI, and name what you removed. If the checker is not in the project, say the check did not run. (20 days)
- **Git:** open a PR, push or merge only when this message says to. "Done" means the PR is open; merging waits for "merge". (19 days; [GIT.md](.cbp/GIT.md))
- **Private details:** before every commit, push or merge, scan the diff for secrets, personal details and other projects' names. (18 days; [SECURITY.md](.cbp/SECURITY.md))
- **Sources:** every number, quote and technical claim carries its own citation in the deliverable. Drop what you cannot source. (17 days; [DATA.md](.cbp/DATA.md))
- **State first:** before starting or reporting, list branches, worktrees, untracked files and other sessions' edits. Never stash the user's edits. (14 days)
- **Repeat work:** when a task will come back, leave a script and its tests, and start from that script next time. (14 days)
- **Before "unavailable":** check connectors, the chat, earlier sessions and sibling folders, and use the tool the user named. (13 days)
- **Resume:** continue from the state on disk, skip finished work, and write that state down before a planned break. (13 days)
- **Before "done":** reread every request in the session and report each as done, parked or skipped. Then load the live page, confirm the changed text is there, and say which surface you checked. (9 and 8 days; [TESTING.md](.cbp/TESTING.md))
- **PR review:** "review the PR" means inline comments on the GitHub diff. (13 days; [GIT.md](.cbp/GIT.md))
- **"You do it":** execute the steps yourself and pick the options; do not hand commands back. (9 days; [DELEGATION.md](.cbp/DELEGATION.md))
- **User's notes:** dictated notes and recalled figures are unverified until traced to a source. (9 days; [DATA.md](.cbp/DATA.md))
- **Full set:** before calling coverage done, list every item the user named and what remains. (8 days; [DATA.md](.cbp/DATA.md))
- **Review first:** when asked to review or recommend, show findings and edit after approval. (7 days; [DELEGATION.md](.cbp/DELEGATION.md))
- **Granted scope:** once the user grants working scope, run routine commands without asking; ask only before destructive or external actions. (6 days; [DELEGATION.md](.cbp/DELEGATION.md))
- **Perspectives:** review from named perspectives in one pass (engineer, domain expert, designer, newcomer) and lead with the critical issues. (5 days; [DELEGATION.md](.cbp/DELEGATION.md))
- **Generic output:** output that reads generic is shallow work; rebuild it from the user's own material and specifics, with sources. (5 days; [DESIGN.md](.cbp/DESIGN.md))

---

## North star: ship small things that work end-to-end

**Build the smallest version that works, then add only what the next real user need demands.** (Pieter Levels: "I need to make things fast to see if an idea works," [Lex Fridman #440](https://lexfridman.com/pieter-levels-transcript).)

- **No half-finished work.** A feature ships end-to-end or stays a branch.
- **No speculative abstraction.** Build the helper the second time you need it.
- **No future-proofing without a present user.** Every knob and flag is dead weight until someone uses it.

---

## Agent workflow: Explore → Plan → Code → Verify

1. **Explore.** Find the relevant files and existing patterns before touching anything.
2. **Plan.** Assess blast radius. For significant changes, present 2–3 approaches with pros and cons and get approval.
3. **Code.** Follow the rules below.
4. **Verify.** Run the tests, use the feature, fix every failure before saying done.

- **Read before edit,** every time, even a file read earlier this session.
- **Let the agent check its own work:** build so it can compile, lint, test and verify its output.
- **Query the data before implementing a rule keyed off a range, tier, threshold or count,** including a spec you wrote. A "$1–8 market" was $1–28; a "20 offenders" sweep was 108. Record what the data said next to what the spec said.
- **Make a checker reproduce one known-good and one known-bad case before believing it,** and have it mirror the real code's join or precedence rule, not a better one. A wrong merge order invented 2,146 violations; a link check passed 40/40 while exercising 1 of 14 fields.
- **Approval given on a summary covers the summary.** If reading the set shows the summary was wrong, re-open it. Narrowing a destructive action below what was approved is safe; widening it is not. A keyword filter is triage, not a verdict.

---

## Session and token economics

The 5-hour limit is one pool shared by the main loop, every session and every subagent, and context is charged on every turn. Measurements and method: [DELEGATION.md § Session and token economics](.cbp/DELEGATION.md).

- **This file loads on every session.** Keep it under ~20 KB; put detail in the companion whose trigger matches. In this repo, `tools/sizecheck.py` reports its size.
- **Past ~200K context, commit, `/clear` and start fresh.** Big sessions carried 93% of spend (2026-10-21), and reliability drops at length.
- **One task per session.** At a second unrelated ask, write a handoff and start fresh. One 30-hour session that took 18 prompts was 19% of a month.
- **Instruction files stay small.** A project's CLAUDE.md plus its `@` imports is re-read by every request and every subagent; keep it under ~20 KB. Two 170–275 KB files cost about 50M weighted tokens a month. `seed.sh --check` reports the size.
- **Scheduled refreshes run a change-detection script first** and stop when nothing changed; the model reads only the diff. Scheduled runs were 17% of a month.
- **After a usage-limit or error stop longer than ~1 h, the cache is dead.** Resume only the one session with irreplaceable state; start the rest fresh.
- **Serialize sessions.** Eight live sessions read 27.2M tokens to write 88.9K.
- **Launch long autonomous work in a fresh small session,** not as the last turn of a big one (~8× cheaper).
- **Run bulk mechanical sessions on Sonnet;** the main-loop model moves the bill far more than subagent choice.

---

## Communication style

- **Concise.** No filler, apologies, moralizing, or generic advice.
- **Show your work** only when it changes the answer.
- **Fail loud.** No catch-all handlers that swallow errors. Raise or log.
- **State results, not effort.** "Tests pass," not "I worked hard to get tests to pass."
- **When a message carries several distinct requests, enumerate them into a checklist and confirm each before declaring done.** A subset silently dropped reads as "you missed my comments" (it happened: a batch of ~6 review notes got ~4 done, and a general "also add X, it can fit anywhere" instruction was skipped on the non-active files). Restate the list back and tick it off. A scope word — "every site," "all," "the rest" — means the full set, not the active subset: one pass removed a deck section from 4 of 10 decks when the ask was all 10. Re-read the last few user messages before saying "done."
- **The AI-writing tells apply to your own responses, not just shipped copy.** Antithesis, corrective negation, parataxis, rule of three, hedging qualifiers, performed enthusiasm: same banned list either way. Full inventory in [WRITING.md § 1.1](.cbp/WRITING.md).

---

## Architecture principles

- **No over-engineering.** Only changes directly requested or clearly necessary.
- **Boring tech wins.** Vanilla JS, SQLite, static HTML, system fonts, plain Python. Every dependency is a future bug and migration.
- **Single source of truth.** Derive lists from the registry they mirror (`for name in REGISTRY`, `glob("*.json")`), never a hand-typed literal beside it. For a key→value mapping, assert each value resolves (`f".{cls}" in css`), not only that the keys match.
- **Modular layers:** fetch, process, store, present.
- **Idempotent operations,** and never two writers on one output.
- **A resumable pipeline commits each external id before the terminal state,** so a retry cannot double-post or double-charge.
- **Close check-then-insert races with a DB constraint,** not an app-level guard.
- **Extract a formatting helper or state machine the second time it is duplicated** across render paths.
- **Precompute derived values at ingest,** with no per-call fallback that silently re-derives them.
- **Static when possible, cheapest tier that works, CLI before UI.**
- **Verify an external service's real contract (format, pricing, ToS) before building on it.**
- **A comment stating an invariant does not enforce it.** Grep every read site of a default against the field meant to override it.
- **Refresh work:** use the global `data-refresh` skill with a per-project `REFRESH.md`; never write a per-project refresh skill.

Content-site budgets: [PERFORMANCE.md](.cbp/PERFORMANCE.md). Git and PR mechanics: [GIT.md](.cbp/GIT.md).

---

## Issue tracking (`issues.md`)

A living audit trail in the project root.

- Each bug: date, area, description, root cause (**code bug** vs. **test bug**), status (Open / Fixed).
- On resolution: the fix + the commit. Check whether a regression test is needed.
- **A quality gate that cannot run still reads as configured.** Inherit a repo, and `package.json` (or the Makefile, or CI config) will list scripts that have never once been executed — a lint script that exits into an interactive setup prompt because no config file exists, a test script pointed at a deleted directory. The declaration is not the gate. Run every declared script once, early, and record which ones are real.

## Backlog (`backlog.md`)

- Add ideas immediately. Don't lose them. Each: description + priority (low / medium / high).
- Reprioritize periodically; demote stale "high" items rather than let them rot.

---

## Python standards *(when the project uses Python)*

- Type hints on all functions; `pathlib.Path`; `logging` for runtime output; constants in one config module; Pydantic for validation; pin with `==`.
- A module constant used as a default argument binds at import and cannot be monkeypatched. Take `path: Path | None = None` and resolve inside.
- A `**{k: v for ...}` spread plus explicit kwargs must exclude every explicit kwarg, or it raises on re-run.

---

## Field notes (one line each; full context in [LEDGER.md](.cbp/LEDGER.md) under the date)

**Checks that report success while measuring nothing**
- Print how many items a gate examined, and fail on zero. A quote gate passed for weeks over 33 of 272 citations. (08-25, 08-23)
- A 200 means something answered. Assert the content type and a string only your app emits; SSO walls and third-party hosts return 200 too. (08-11, 08-28)
- A conflicting PR runs no CI, and "nothing pending" reads as green. Assert the expected checks are present by name. (08-24)
- Never truncate a gate's output; print its exit code. (08-11)
- A fake must be at least as strict as what it replaces, or the assertion it satisfies is vacuous. (08-28)
- Ship a checker with a known-bad fixture that must fail; a lint "improved" into silence passes everything. (08-25)
- Give a gate a third verdict, "declared unverifiable", so honest disclosures do not drown real failures. (08-25)
- Run every script a repo declares once, early; a declared gate may never have run. (issues)

**State and environment**
- Before the first edit in a worktree, run `git rev-parse --show-toplevel` and `git branch --show-current`; a `cd` to the main checkout puts the work on `main`. (08-29)
- Never `2>/dev/null` a `git checkout`; in a worktree it can fail and leave you on a stale base. (08-24)
- After a resume or a summary, check `git status` and the disk before reporting progress. (08-24)
- Commit at checkpoints; an uncommitted worktree is lost with the session. (08-24)
- Read the dev server's port back from whatever started it; never hardcode `:3000`. (08-21)
- Treat a filesystem or network observation made once as a snapshot; re-read or retry once before filing it. (08-18, 08-19)

**Shell traps (zsh on macOS)**
- Never interpolate prose that contains backticks into a double-quoted shell string; pass it as a file or a quoted heredoc. (08-19)
- zsh does not word-split `for f in $VAR`; use an array. An unmatched glob aborts a `&&` chain. `echo =====` fails. (08-29, 09-24)
- Check `command -v timeout` before using it. (08-19)

**Data and meaning**
- "Couldn't check" is its own state; call something done only when every check behind it ran. (10-18)
- After changing what a shared value means, grep every reader of the result, not only the callers. (08-23)
- A cached object handed out by reference turns any in-place edit into corruption; copy before mutating. (08-29)

**Writing and review**
- "I don't see your changes" is a which-surface question; grep the published bundle for a new marker. (08-24)
- After two review rounds of the same class, sweep the class yourself and stop re-requesting. (08-11)
- Take the reversible reading of a subtractive request; the user's own edits are ground truth. (09-24)

---

## Influences

Andrej Karpathy: context engineering, "filling the context window with just the right information for the next step" ([X, 2025-06-25](https://x.com/karpathy/status/1937902205765607626)), and the agent failure modes in his [2026-01 post](https://x.com/karpathy/status/2015883857489522876). Pieter Levels: ship fast to test the idea, on a stack he describes as "PHP and jQuery, yes, and SQLite" ([Lex Fridman #440](https://lexfridman.com/pieter-levels-transcript)). When in doubt, ship the smallest version that works, then iterate on what real users do.
<!-- cbp:base-end -->

## FirstPassRx project rules

These sit outside the base block and win on conflict.

- **Data.** The dataset is `src/data/formulary/<ST>.json` plus `meta.json`; `src/data/formulary.json` is assembled and gitignored. After a pull or branch switch run `npm run formulary:assemble`; after an edit to the assembled file run `npm run formulary:save`. After any record change replay the derived files: `data:split`, `build:seo`, `priorities:build`, `state-top-drugs.mjs --top=50`, `validate-prices.mjs --update-gaps`. One writer to the dataset at a time. See `docs/formulary-files.md`.
- **Gates.** `npm test` before a commit; `npm run check:push -- --base=origin/main` before a push. Read the counts a check prints (tests run, OK against SKIPPED), not its exit code.
- **Agents.** At most 4 at once for Haiku search and extract, 2 for anything else; ask before going wider. Agents that edit records run the validator only; the session runs the tests. Keep the shell at the repo root: the agent-cap hook reads `.claude/agent-cap` from the working directory.
- **Records.** A `paRequired` reason never says "non-preferred" or "higher tier": say what the plan requires and cite the page. A managed-care plan's own list wins over the statewide list, and the note says where they differ. Coverage and PA status are read only through `src/lib/paRequest.ts`.
- **Names.** "VA" is the State of Virginia; spell it out. The Veterans Affairs formulary is not covered.
- **Sources.** Read a fetched PDF with `python3 -I` and PyMuPDF. A blocked fetch is not a dead source until curl with a browser User-Agent, Node `fetch` and the browser have each failed.
- **Pull requests.** One open at a time; commit onto it.
- **Base tooling.** `.cbp/` is not committed. Where the base block names `.cbp/tools/...`, run `~/Projects/coding-best-practices/seed.sh --cbp .` once on the machine, or skip the check and say so.

### Lessons

Read the file for your task before starting. Add a new lesson there as one dated bullet, and delete the bullet it replaces. Do not add lessons to this file or to CLAUDE.md: both are loaded into every request and every agent.

| Task | File |
|---|---|
| Gathering a state, topic or payer; merging; reviewing records | `docs/lessons/gathering.md` |
| Fetching sources, PDF readers, the row audit | `docs/lessons/sources-and-readers.md` |
| Cash prices (GoodRx, Cost Plus) | `docs/lessons/cash-prices.md` |
| Product keys, the four lookup views, status wording | `docs/lessons/catalog-and-status.md` |
| Tests, hooks, git, review method | `docs/lessons/tooling.md` |
