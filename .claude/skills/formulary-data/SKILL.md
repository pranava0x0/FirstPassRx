---
name: formulary-data
description: Gather or update FirstPassRx formulary data (preferred agents, BOGL, PA/step rules, citations) for a given location (state), payer/insurance, and drug class/type. Use when adding a new payer or state, refreshing a quarter's formulary, verifying `partial`/`example` cells, or adding a drug class (e.g. biologics). Pulls from reputable sources (gov / insurer / PBM / FDA / guideline) with citations, checkpoints every source to disk so a connection drop never loses work, and validates against the formulary schema before merging.
---

# Gathering & updating formulary data

The data lives in `src/data/formulary.json`, shaped by `src/types/formulary.ts` and validated by
`validate()` in `src/lib/formulary.ts`. This skill produces sourced cells with honest verification
states, **without losing work when an agent or connection drops mid-run.**

## Start here (current practice, 2026-12)

The procedure further down was written for the first guides. The dataset now has 31 topics per
state, and the cheap path is scripted. Pick the row that matches the job:

| Job | Do this |
|---|---|
| **A new state, every topic** | Add the state to `scripts/data/gather/state-sources.json` (Medicaid payer metadata, the downloaded document, reader notes), then `node scripts/scaffold-state-gather.mjs --state=XX --src=<dir with the PDF>`. It writes the gather directory (brief, check brief, the 80 classes in five batches, payer roster) and exports the national UnitedHealthcare and Humana PDP records. Run one fast agent per batch (5), two reviewers (old8+new4pc, A+B+common6), then `node scripts/land-state.mjs --state=XX --dir=<dir>`, `npm test`, `npm run archive-sources -- --only=<xx>-medicaid`, commit. |
| **A new topic in covered states** | Copy the newest `data-gathering/<st>-common6-*` folder pattern: one agent per payer document, every class of the topic in one read, one reviewer per payer, `merge-gather.mjs --payers-from=<existing guide>`. Read from `sources/` before the network. |
| **Checking existing cells** | `node scripts/audit-cells.mjs --state=XX`, review only the flagged checks, `apply-cell-fixes.mjs` (docs/runbooks/data-audit.md). |
| **PA approval criteria** | `build-pa-targets.mjs --summary` → extract → adjudicate → `apply-pa-criteria.mjs` (docs/daily-burndown.md item 2). |
| **State PA law (deadlines, step-therapy exceptions)** | Edit `scripts/data/pa-law/*.json`, `npm run pa-rules:build`, `npm run pa-rules:live` (re-opens every cited page and looks for the recorded quote). |
| **What to cover next** | `npm run priorities:build` and docs/generated/priority-lists.md (per-state demand signals and gaps). |

Rules that changed since the procedure below was written:

- **One agent per payer document per batch of classes, never one per cell.** A batch is 12 to 22
  classes; a fast model returns it in about five minutes. Write the brief to a file and launch each
  agent with a one-line prompt that names the brief, the payer and the batch.
- **Models:** fast model for reading a document, mid model for the review pass and for legal or
  web research, the strongest model only for code and for coordination. At most four agents at once.
- **Only one process writes `src/data/formulary.json`.** Agents write checkpoint files; the
  coordinator merges. Never let two merges overlap.
- **Extract before you read.** Try `python3 scripts/source_rows.py <pdf>` first. If the generic
  layouts read the document, agents review rows instead of pages, and the audit works from day one.
- **A fact shown to a prescriber needs a check a script can re-run** (the row audit for coverage,
  the quote trace for statutes). Research with no re-runnable check stays in `docs/research/`.

### New-state loop, as run on 2026-12-22 (nine states in one night)

Per state: five fast-model batches (old8, new4pc, A, B, common6), two mid-model reviews (old8+new4pc;
A+B+common6), then `node scripts/land-state.mjs --state=XX --dir=data-gathering/xx-all-<date>`.
Keep four agents busy by overlapping two states: start the next state's first batches while the
current state's reviews run. About 25 agent-minutes and 2M tokens per state.

1. **Settle the state's PA rule before the second batch.** Ask the first gatherer to report, with
   the page, what the document says about not-preferred drugs, each code or colour, and unlisted
   drugs. Paste that into every later prompt. When the PDL has no sentence, the first review looks
   for one official page or rule and quotes it (Arkansas: pharmacy policy; Montana: ARM 37.86.1102;
   Alaska: the PDL page asks for "documentation of medical necessity", which is not a PA). No
   sentence found means those records stay partial.
2. **Give each review the gatherers' flagged points as a numbered list.** Reviews that got a list
   corrected real errors in every state (a code read off a neighbouring row, a nebulizer picked for
   adults, two drugs filed in the wrong column).
3. **Coverage wording for things a PDL does not print** (`scripts/align-gather-picks.mjs` enforces
   these on landing):
   - an old generic class: "Not a PDL class; covered on the <state> Medicaid formulary", partial;
   - a brand with no generic (vonoprazan, denosumab): "Not listed on PDL", coverage not confirmed;
   - weight-loss classes: "Not listed on PDL", `noCoveredAgent`, partial (a state may exclude them);
   - tadalafil printed only for pulmonary hypertension: BPH coverage not confirmed.
4. **After the merge, before `npm test`:** `npx vitest run` and fix what it names. The repeat
   offenders are a pick listed in its own PA list (now removed automatically), combination
   products, H. pylori kits, doxycycline 20 mg and prasugrel/ticagrelor in single-agent classes,
   and "a human should confirm" inside a verified note. Then re-run with `--derived-only`.
5. **Add a row reader for the state's layout** (`scripts/source_rows.py`), re-extract with
   `npm run sources:replay` (a reader change makes every cached document STALE_EXTRACTOR until you
   do), and run `node scripts/audit-cells.mjs --state=XX`. Read the Medicaid payer's
   FLAG_MISMATCH and verified-but-NOT_FOUND picks; most are name-matching artifacts, and a mid-model
   pass over the flags file settles the rest (`apply-cell-fixes.mjs`).
6. `node scripts/archive-sources.mjs --only=xx-medicaid-pdl`, `node scripts/source-registry.mjs
   --build`, `npm test`, commit, `npm run check:push -- --base=origin/<branch>`, push.

## Schema: guides, not a flat file

The file is `{ meta, guides[] }`. Global `meta` holds only `title`, `disclaimer`, `version`,
`defaultGuideId`. **Each guide is one region × therapeutic area and self-contained** — it owns its
`payers[]`, `classes[]`, `references[]`, `glossary[]`, `records[]`, plus its display copy
(`region`, `topic`, `classNoun`, `unitNoun`, `tagline`) and its own `dataStatus` / `lastUpdated` /
`capturedAt`. `sourceIds` resolve **within the guide** (references are per-guide; shared clinical
terms like PA / BOGL / step-therapy are duplicated into each guide's glossary). So everywhere below
that says `meta.payers` / `meta.classes` / `meta.references` / `meta.dataStatus`, read it as
**`guides[<the target guide>]`** instead. First confirm which guide id you're updating (e.g.
`ma-inhalers`, `md-menopause`) — or scaffold a new guide entry before gathering.

## Inputs (always confirm before starting)

- **Guide** — which `guides[].id` this run updates (a region × therapeutic area), or a new guide to
  create.
- **Location** — the US state. Determines the Medicaid plan (e.g. MA → MassHealth, MD → Maryland
  Medicaid) and which commercial payers/PBMs are in scope.
- **Payer(s) / insurance** — one or more plans. Each maps to a `guides[].payers[]` entry with its
  `formularyUrl`, `paPolicyUrl`, and `pbm`.
- **Drug class / type** — one of the guide's `classes[]` ids (inhalers: `saba`, `ics`, `icslaba`,
  `lama`, `biologics`; MD menopause: `est-td`, `progestogen`, `vaginal`, `combo`) or a new class to
  add. Record the indication.

## Reputable-source allowlist (enforce; never invent a URL)

Cite only origins you actually fetched and that returned real, on-topic content:

- **Gov:** `*.gov` — `mass.gov`, `health.maryland.gov` (Maryland Medicaid PDL), `cms.gov`,
  `fda.gov` (Orange Book / Purple Book / first-generic lists), `nih.gov`, `ncbi.nlm.nih.gov`,
  `nhlbi.nih.gov`, `dailymed.nlm.nih.gov` (FDA labels).
- **Guideline:** asthma/COPD — `ginasthma.org`, GOLD report; menopause HT — `acog.org`,
  `menopause.org` (The Menopause Society / NAMS position statements).
- **Payer:** the plan's own domain or its formulary host (e.g. `optumrx.com` content hub,
  `formularynavigator.com`, the Conduent MHDL host for MassHealth, `carefirst.com`,
  `healthy.kaiserpermanente.org`).
- **PBM:** `caremark.com`, `express-scripts.com`, `optum.com`.

A 200 + a real PDF is **not** proof — confirm the document's effective date and that the drug-class
section actually backs the claim (page-1 caption: publisher, plan, effective date). Prefer a
downloaded PDF with real page text over a metadata-only "verified" flag.

## Procedure — checkpoint every source to disk

(Older shape, kept for single-class updates.) Run gathering with **one agent per payer document**, and make each agent **Write its
result to a checkpoint file as its final step, before returning.** This is the resilience fix: if a
later agent or the connection dies, every completed source is already on disk.

1. **Scope inline** (cheap): list the target payers × classes; create `data-gathering/<stamp>/`.
2. **Gather (fan-out).** Each research agent (agentType `general-purpose`, has WebSearch/WebFetch +
   Write):
   - searches → fetches the reputable source → extracts **every line item the page will render**:
     the preferred agent, BOGL/brand flag, the alternatives (also-covered) list, the reject list +
     reasons, step text, and — read off the formulary's own tier table — the **insurance cost of the
     preferred agent** as a `tier` statement (e.g. "Tier 1 · preferred generic", "Standard generic
     benefit · flat Medicaid copay", "varies by Part D plan"; a tier level, **not** a dollar copay —
     copay depends on the member's plan). Capture the page caption (publisher, plan, effective date)
     and the citation URLs. Reason tags stay SHORT (`PA required` / `Step therapy` / `Non-formulary`
     / `Non-preferred` / `Higher tier`) — detail goes in `verificationNote`.
   - **Writes `data-gathering/<stamp>/<payer>-<class>.json` (its findings + sources) BEFORE
     returning**, then returns the same object. (Checkpoint-then-return — never only return.)
3. **Verify (fan-out).** For each payer's primary URL, a second agent re-fetches and confirms it
   resolves + correct publisher + effective date. Write `…/<payer>-verify.json`.
4. **Merge inline.** Read the checkpoint files (not just the workflow return value — they survive a
   dropped run), map each into a `FormularyRecord` with the right `verification` state, and merge
   into the target guide's `records[]` + `references[]` inside `src/data/formulary.json`.

### Resilience rules

- **Read checkpoints, not just the return value.** On any failure (`connection closed`,
  `API Error`, partial workflow), re-read `data-gathering/<stamp>/*.json` — completed sources are
  intact. Resume the Workflow with `resumeFromRunId` to re-run only what's missing.
- **Never overwrite the whole file from a partial run.** Merge new/changed cells into the existing
  `formulary.json`; a capped run must not drop cells gathered earlier.
- One agent died last time (`research:biologics`, connection closed) and its output was lost because
  it only returned — checkpointing prevents the recurrence.

## Verification states (be honest)

- `verified` — preferred agent + key restriction read directly off the cited document.
- `partial` — correct current formulary cited, exact value inferred (confirm in the doc).
- `example` — illustrative; right formulary family, value unconfirmed (e.g. the PDF blocked the
  fetcher). The UI must surface this (verify stamp + `verificationNote`); never present as fact.

## Finish

- Set the **guide's** `dataStatus` (`verified` only when every cell in that guide is), its
  `capturedAt` / `lastUpdated`, and bump global `meta.version`.
- Run `npm run typecheck && npm test` — the suite enforces that every cell cites a resolvable source,
  PA/alt items are well-formed, and the verified MassHealth Ventolin BOGL finding stays intact.
- Run `npm run trace` (static provenance gate — every line item resolves to a cited source) and
  `npm run trace:live` (re-fetches each source to catch website drift: moved/404 URLs, JS-only
  pages). Source **websites** move over time even when the **material** is stable, so re-run
  `trace:live` each quarter; a `DEAD`/`404` means the citation rotted — re-locate the doc and update
  `meta.references`. Log dead/blocked sources in `issues.md` so the next run doesn't re-confirm them.
- Update `data-sources.md` with the new sources and per-payer status; log any walled/403 sources so
  the next run doesn't re-confirm a dead end.
