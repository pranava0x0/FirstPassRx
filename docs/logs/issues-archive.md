# Issues archive

Fixed entries dated before 2026-11-23, moved unchanged from [issues.md](../../issues.md).
Relative paths in the entries are written from the repository root.

## Fixed

- **2026-11-22 · audit (scripts/source_rows.py) · the deterministic audit checked nothing outside MA.**
  The extractor only knew four MassHealth-era layouts, so 391 of 432 cached sources gave 0 rows and every
  check for the 15 common-drug states (Nov 8-21) was SKIPPED while the ledger reported cells as verified.
  It also re-fetched live documents instead of the archived edition the records cite. Root cause: **code
  bug** (no generic layout, network before archive). Fixed: `pdlcols` and `tiered` generic layouts
  (column spans from header midpoints, because TX/NC PDL headers are centred), archived bytes first
  (`--live` for the current edition), `scripts/audit-states.sh`. The queue item now runs the audit
  before the Sonnet check.
- **2026-11-22 · data (common-drug topics) · review fixes from PR #33.** 333 absence-inferred
  "nonformulary" items removed from Humana PDP copies in 9 states (the Humana guide says to ask whether
  an unlisted drug is covered; NY/CA/VA/IL already followed this); 33 cells whose note admitted an
  assumed form or asked a human to confirm moved verified → partial (new test); Voquezna 10 mg picks
  moved to 20 mg (the healing dose); ranitidine items annotated as withdrawn (FDA, April 2020); VA
  Wellcare tagged as reused from IL. Label sigs: the Macrobid rule's regex missed "nitrofurantoin
  (monohydrate…" so 2 cells kept "5 days (label)"; a Macrodantin (macrocrystals, four times daily) row
  was missing; the amoxicillin capsule sig offered the 875 mg tablet dose. Root cause: **code bug** in
  the sig table and **data bug** in reused records.

- **2026-11-11 · PA worksheet lost entries on hide/reopen.** Answers now stay in tab memory for the same guide, plan, class and request. Clear worksheet or reload to discard. Verified on mobile and desktop.

- **2026-10-22 · build (deploy) · the live site stopped updating after PR #21.** The Deploy to
  GitHub Pages runs for PR #22 and PR #23 failed at Build: `tsc -b` found 49 type errors
  (`noUncheckedIndexedAccess` on `AUTOIMMUNE[n]`/`PSYCHOSIS` destructuring in `src/lib/icd10.ts`,
  an optional `preferredRestriction` passed as `PaItem.reason` in `ResultCard.tsx`, and a Node-only
  test with no `@types/node`). Root cause: **test bug** — `npm test` ran vitest only, which strips
  types, so both PRs merged green. Fixed: named ICD-10 constants, a PA/step fallback reason, the
  node test excluded from the app tsconfig, and `npm test` now runs `tsc -b --noEmit` first.

- **2026-07-08 · code (scripts/archive-sources.mjs) · two real bugs caught by PR review on the
  redaction feature, both fixed same-day.** (1) **Fixed-length redaction could corrupt binary
  files**: the original `redactSecrets()` replaced a matched secret with the literal string
  `[REDACTED]`, a different byte length than what it removed — harmless for the HTML files seen so
  far, but a real corruption risk the moment a match ever landed inside a PDF's byte-offset-
  dependent structure (xref table, stream `/Length`). Root cause: **code bug** — didn't consider
  that the redaction function is applied uniformly to every fetched buffer regardless of format,
  not just the HTML files where the first incident happened. Fixed by masking every match
  character-for-character (`'*'.repeat(match.length)`), so no replacement ever changes a file's
  byte length. (2) **18 manifest entries claimed `ok: true` with a `saved_path` that was never
  actually committed** — orphaned by an old id scheme (`stateSourceId()` used to slice/truncate the
  URL string directly; it was rewritten at some point to a proper sha256-based hash, silently
  orphaning every entry keyed under the old scheme, since the archiver only ever adds/updates
  entries for ids in the *current* target set, never removes ones that fell out of it). Root
  cause: **process gap** — the archiver had no step that reconciled `manifest.entries` against the
  actual current target set, so a scheme change (or any reference dropping out of
  `formulary.json`/`state-index.json`) accumulates permanent dead weight. Fixed by pruning any
  manifest entry whose id isn't in the current target set before archiving, plus a new end-of-run
  integrity check that verifies every `ok` entry has a matching file with matching bytes/sha256 and
  fails loud (non-zero exit) if not — see the PR review + CLAUDE.md's FirstPassRx scar-tissue
  section for the underlying reasoning.

- **2026-07-07 · security (sources/ archive) · a live third-party API key reached a local commit

- **2026-07-07 · security (sources/ archive) · a live third-party API key reached a local commit
  before push, caught by GitHub push protection — root cause analysis.**

  **What happened:** After switching `scripts/archive-sources.mjs`'s output from gitignored to
  committed (per user request, to make the archive durable across worktree cleanup), a bulk `git
  add sources/ && git commit` staged 214 archived third-party pages verbatim. One of them
  (`sources/il-hfs-pdl-process.html`, Illinois HFS's own PDL-process page) contained a live Mapbox
  API key embedded in a `<map-details api-key="...">` widget. `git push` was rejected by GitHub's
  secret-scanning push protection (`GH013`) before anything reached the remote — the secret never
  became publicly visible.

  **Root cause:** I ran a bulk-commit of raw, unmodified third-party HTML/PDF content without first
  scanning file *contents* for embedded credentials — despite CLAUDE.md's own standing instruction
  ("Before committing: `git diff --cached | grep -iE \"apikey|password|token|secret\"`") already
  covering exactly this check. Two things let it slip past attention: (1) the mental model was
  "these are formulary documents" (drug/coverage data), not "these are arbitrary third-party web
  pages that can embed anything a map widget, translation script, or analytics tag needs" — the
  content-type reasoning didn't generalize past what I was looking *for* (drug data) to what else
  might be *in* the file; (2) 214 files were staged in one `git add sources/`, past the point where
  a human would eyeball a diff before committing. The existing repo convention (grep before
  commit) is a manual step that depends on someone remembering to run it on exactly this kind of
  bulk, non-authored content — it did not fire.

  **Verification after the fact:** searched full git history (`git rev-list --all` + `git grep`)
  and confirmed the secret existed in exactly one local commit, which was never pushed (the reject
  happened first). Redacted the file, amended that commit (safe — never left this machine), then
  ran `git reflog expire --expire=now --all && git gc --prune=now` to purge the now-dangling
  original commit/blob from the local object store entirely, so the secret doesn't linger even
  unreachable-but-present in `.git/`.

  **Structural fix (not just a note to remember next time):** built automatic secret detection
  directly into `scripts/archive-sources.mjs` itself — every fetched byte is scanned against a
  pattern list (Mapbox/Google/AWS/Slack tokens, PEM private keys, generic `key: "..."` assignments)
  and redacted *before* the bytes ever touch disk, with the redaction recorded in the manifest
  entry for auditability. Re-running the archiver with this in place immediately found **3 more**
  previously-uncaught instances beyond the one that tripped GitHub's scanner: a Weglot
  translation-widget key (same Illinois HFS page) and an Akamai Boomerang RUM analytics key shared
  across 3 unrelated payer pages — confirming this is a systemic property of scraping third-party
  web pages, not a one-off, and that a one-time manual grep would have kept missing instances a
  broader, automated, and *permanent* scan catches by construction. See `scripts/archive-sources.mjs`
  for the pattern list and redaction logic.

- **2026-07-07 · test (App.test.tsx) · a guide-switch test hung for 15+ seconds instead of failing
  fast, tracing to a real (but user-unreachable) UI race.** Adding MD's first second guide
  (`md-inhalers`) meant a state click could itself trigger an intermediate guide load (MD already
  had a guide for the *current* topic) before the topic click landed. `Controls.tsx` correctly
  disables every state/topic tab while `loadingGuideId !== null`, specifically to prevent a state
  and topic switch from racing each other — but the test's `switchGuide` helper clicked the topic
  tab immediately after the state tab, landing on a still-disabled button, which silently no-ops.
  Root cause: **test bug** — a scripted click sequence is far faster than any real user, who
  physically cannot click a disabled button (a lazy-loaded JSON chunk resolves in a few ms).
  Diagnosed by temporarily logging every `switchGuide` call + its `loadGuideView` resolution
  (removed after); confirmed by the actual DOM show a legitimate "could not load" panel from an
  *unrelated*, real data bug (see the `cigna/icslaba` entry below) found along the way — don't
  assume "flaky" means "just add a timeout" without checking the DOM for what's actually rendered.
  Fixed the test helper to wait for the topic tab to be enabled before clicking it, matching what a
  real user's click would do. All 214 tests now run in ~2.5s (was hanging to a 15s+ timeout).
- **2026-07-07 · data (md-inhalers) · one more `paRequired`-vs-`alternatives` misclassification
  (`cigna`/`icslaba` TRELEGY ELLIPTA) escaped the first fix pass because the same drug appears
  twice — once under LAMA, once under ICS/LABA (it's a triple-therapy product spanning both
  classes).** The LAMA instance was fixed; the ICS/LABA instance was missed in the same pass.
  Root cause: **process gap**, not a code bug — `validate()` caught it immediately once the guide
  was actually loaded through the app (not just via the schema test, which only validates the
  *first* guide with an error before `Array.map` throws and skips the rest — see the coverage note
  in backlog.md). Fixed; also fixed the same rewording/BOGL patterns recurring in `md-ace`,
  `md-diabetes`, and `md-nsaids`, which the schema test's short-circuit had never actually reached.

- **2026-07-06 · data (3 new NY guides: ny-inhalers, ny-menopause, ny-diabetes) · a cluster of
  ~18 research-agent misclassifications caught by `validate()` across 5 payers.** Two distinct,
  now-recurring failure modes, both already seen once each in earlier sessions but this time at
  volume (NYRx alone tripped it across all 4 inhaler classes + insulin + sglt2 + glp1):
  (1) **Genuine PA barriers mislabeled by wording, not by fact.** NYRx's PDL is a real binary
  preferred/non-preferred system where "non-preferred" **is** the PA trigger — these are true
  barriers, just phrased with the literal word `validate()`'s cost-tier regex flags. Fixed by
  rewording (not reclassifying) every instance to "not on NYRx's preferred list."
  (2) **BOGL flagged on the wrong drug, or where no real generic exists to be "over."** Several
  records set `boglActive: true` with a `boglNote` describing a *different* alternative drug's
  brand-preference, not the actually-chosen `preferredAgent` (which had `brand: null` — a hard
  schema violation). Others set it for a class where the boglNote itself said "no generic exists
  in this class at all" — that's a brand-only market, not BOGL (which requires an *available*
  generic being passed over). One record (`ny-medicaid`/LAMA) had a real bug baked into the
  chosen `preferredAgent`: it picked bare generic tiotropium as "preferred," while the record's
  *own* `paRequired` list correctly showed generic tiotropium needs PA (NYRx's BLTG program
  prefers the brand Spiriva HandiHaler) — a genuine self-contradiction, fixed by making the brand
  the preferred agent. Root cause: **process gap**, not a code bug — `validate()` caught every
  instance; none shipped unnoticed. Given the volume, `docs/logs/agent-runs.md`'s per-run note flags
  this as a candidate for adding worked examples to the gather prompt if it recurs a third time
  at this scale.

- **2026-07-06 · process · a full session of tooling work produced zero new (state, topic) grid
  cells.** User asked directly "what did you do this session for new data? I don't see any" after
  a session that built the reusable `formulary-gather` workflow, the coverage validator, and
  expanded 2 *existing* NY guides' payer depth — none of which changed the national grid count
  (still 6/255, same as session start, confirmed by `npm run validate-coverage`). Root cause:
  **scope drift** — the actual ask ("prescription data present for all states") requires new
  (state, topic) guides, but every completed task had been payer-depth or cash-price work on
  guides that already existed. Fixed by actually creating one: `va-ace` (8 payers, reusing
  `va-diabetes`'s roster, all `verified`) — first new grid cell of the session, 6/255 → 7/255.
  Two research-agent misclassifications caught by `validate()` and fixed in the same pass: Aetna
  Better Health VA's cost-tier-only items (no PA/step per the agent's own NDC-level data) were
  wrongly tagged `nonformulary` — moved to `alternatives`; Anthem HealthKeepers Plus's and UHC
  Community Plan's *real* PA barriers had reason text that happened to contain the word
  "non-preferred," tripping the same regex for a different reason — reworded rather than
  reclassified, since these are genuine barriers, not cost-tier placements.
- **2026-07-06 · data (cash prices) · closed the ma-inhalers cash-link gap (13 of 232 unpriced
  names).** User flagged "lots of GoodRx and Cost+ drugs info missing" after browsing the app.
  Researched all 8 remaining ma-inhalers drugs via a real browser session (Dulera, Incruse
  Ellipta, Arnuity Ellipta, Yupelri, Tudorza Pressair, Asmanex Twisthaler, Alvesco, QVAR
  RediHaler): real GoodRx coupon prices for all 8, but **zero** Cost Plus Drugs matches — searched
  each generic name (mometasone, umeclidinium, fluticasone furoate, revefenacin, aclidinium,
  ciclesonide, beclomethasone) and Cost Plus only carries topical/nasal/combo forms of a couple of
  these components, not the actual inhaler devices. Root cause: **coverage gap**, not a code bug.
  `KNOWN_UNPRICED_GAP` lowered 232 → 219. Remaining, still open: md-menopause (59), ny-nsaids (66),
  va-diabetes (76, currently **zero** priced drugs), il-nsaids (12), ny-ace (10). See backlog.md.
- **2026-07-06 · data (ny-ace, ny-nsaids payer expansion) · 2 research agents misclassified a
  covered-but-higher-tier drug as a coverage barrier.** Gathering the 4 new NY payers (Excellus
  BCBS, UnitedHealthcare, Anthem BCBS NY, Excellus Medicare) via the new `formulary-gather`
  Workflow, 2 of 8 cells put a drug in `paRequired` with a reason mentioning "higher tier" or
  "non-preferred" — exactly the pattern `validate()` already guards against (a cost-sharing
  difference is not a barrier; see the IL NSAIDs case below from 2026-07-05). `ny-excellus-bcbs`/
  `ace-inhibitor` flagged Trandolapril as `step` for being Tier 3 with no actual PA/ST code; moved
  to `alternatives`. `ny-anthem-bcbs`/`nsaid-oral` flagged TOLECTIN (tolmetin) as `pa` based on the
  agent's own admission that its tier wasn't cleanly read (page-boundary extraction issue) — rather
  than guess, the line item was dropped from the record entirely (neither claimed covered nor
  PA-required) with the `verificationNote` updated to say so honestly. Root cause: **process gap**,
  not a code bug — `validate()`'s regex check caught both immediately; `npm test` never needed to
  be bypassed. Confirms the schema-validation gate is doing its job on freshly-gathered data, same
  as it did for the codex-bot-caught IL NSAIDs case.
- **2026-07-06 · infra (Workflow tool) · the `args` global arrives as a JSON-encoded string in this
  harness, not the parsed object the tool's own docs describe.** A first `formulary-gather` run
  threw `undefined is not an object (evaluating 'cells.length')` immediately, even though `args` was
  passed as a real JSON object in the tool call (not a string) per the documented convention. A
  minimal diagnostic script (`log(typeof args)` / `JSON.stringify(args)`) confirmed `args` itself
  was the literal string `'{"hello": "world", ...}'`. Root cause: **environment/tooling quirk**, not
  a project code bug — worked around by having the script itself do
  `const parsedArgs = typeof args === 'string' ? JSON.parse(args) : args` before destructuring,
  which is now baked into `.claude/workflows/formulary-gather.js` so future invocations don't hit
  this. Also confirmed: `scriptPath` mode only works cleanly once a script has been registered via
  an inline `script` call first — a cold `scriptPath` call to a file that was only ever written by
  hand (never run via `script`) hit the same `args` bug immediately, so any newly hand-authored
  workflow script needs its first invocation to pass `script` inline, not `scriptPath`.
- **2026-07-01 · data (cash prices) · NY ACE inhibitor guide's 4 drugs had no cash-link rule.**
  `Lisinopril`, `Benazepril`, `Enalapril`, `Ramipril` — the preferred agent + all 3 covered
  alternatives in the `ny-ace` guide — fell to the generic fallback-slug guesser (link only, no
  verified price), since ACE inhibitors were a new drug class `cash.ts` had no rules for. Root
  cause: **coverage gap**, not a code bug. Fixed: added 4 `CASH_LINK_RULE`s with real GoodRx
  (exact-dosage `goodRxParams` deep link, 10mg/30-count) and Cost Plus Drugs prices captured via a
  real browser session; `KNOWN_UNPRICED_GAP` dropped 76 → 72 accordingly. `validate-prices.mjs`'s
  existing ceiling check already re-verifies this on every future data refresh (any class, not just
  ACE) — it fails loud if a new covered drug is added without a matching cash-link rule.
- **2026-06-29 · UI (cash-price links) · wrong vendor destinations.** GoodRx links used clinical
  display labels as URL slugs, and every Cost+ link opened the unfiltered medication directory.
  Root cause: **code bug** — vendor URL formats were treated as interchangeable. Cash links now
  normalize to canonical GoodRx pages, use current Cost Plus product paths for matching products,
  and omit Cost+ when no match is known. Covered by `src/lib/cash.test.ts` and app link assertions.
- **2026-07-01 · UI (PA appeal letter) · stale letter text after switching payer/class.**
  `AppealAction`'s letter was built once via a `useState` lazy initializer and never rebuilt when
  the surrounding record/payer/drugClass changed for a same-named barrier drug at the same list
  position (React reuses the component instance). Root cause: **code bug** — missing the
  `useEffect` resync pattern `RxSig` already used for the identical problem. Found independently by
  3 review passes plus the `chatgpt-codex-connector` PR bot, which supplied a real reproduction
  case already in the data ("estropipate oral tablet" under MD menopause's Priority Partners vs
  Medicare Part D). Fixed with the same resync pattern; regression test in `App.test.tsx`.
- **2026-07-01 · data (PA appeal letter) · step-therapy text could describe a different drug.**
  `record.stepTherapy` is a class-level blurb that can cover multiple distinct barrier drugs (e.g.
  MassHealth LAMA's combined Tudorza/Yupelri note); it was attached to every barrier drug's letter
  regardless of relevance. Root cause: **code bug** — no outcome check before including it. Fixed:
  only shown for a `step` outcome, framed as class-wide rather than specific to the one drug.
- **2026-07-01 · docs · formulary-map.md not regenerated for the new NY guide.** `build-map.mjs`
  hardcoded only `ma-inhalers`/`md-menopause` in its state-name lookup, so adding `ny-ace` would
  have rendered an ugly `ny-ace (ny-ace)` in-app header alongside a stale "New York — index only"
  duplicate section. Root cause: **code bug** — found by the codex PR bot. Fixed: the lookup and
  the index-only section now both key off the same guide list, and the map was regenerated.

## Listed under "Open (earlier)", marked fixed or closed

- **2026-08-03 · test (scripts/trace-sources.mjs) · live drift pass reports 6 "dead" + 5 "drifted"
  sources that are all real, live, unchanged pages — 100% false positives from three specific
  hosts.** Ran `npm run trace:live` as part of a scheduled refresh; it flagged
  `mhdl.pharmacy.services.conduent.com/MHDL/pubtheradetail.do?id=11,18,23`, `.../pubpa.do?...`, and
  `.../pubdruglist.do?index=P...` (4 DEAD-by-timeout + 1 DRIFT), `massgeneralbrighamhealthplan.org/
  providers/pharmacy-guidelines/commercial` (1 DEAD-by-fetch-failure), and two
  `client.formularynavigator.com/Search.aspx?...` search-results URLs (2 DRIFT, 9/9 and 1/5 claim
  terms "not found"). Verified all 7 of these (the 2 remaining DRIFT hits, `bcbsma-std-removals` and
  `carefirst-exchange-2026`, are PDFs and were only reachability-checked, not content-diffed) by
  loading each in a real logged-in Chrome session (`claude-in-chrome` MCP, per user request) — every
  single one rendered its real, correct, unchanged content (MassHealth Table 11/18/23 PA criteria,
  the MHDL A-Z drug list including the exact HRT drug names the trace claims went missing, both
  FormularyNavigator search-results tables with all expected SSRI/PTH-analog rows present, and the
  MGB pharmacy-guidelines landing page). Root cause: **test/tooling bug**, not data drift —
  `mhdl.pharmacy.services.conduent.com` and `massgeneralbrighamhealthplan.org` reject or time out
  the script's plain Node `fetch()` (same "looks dead but isn't" bot/host-gating pattern already
  documented in CLAUDE.md for GoodRx/Cost Plus/`fm.formularynavigator.com`/`uhcprovider.com` — this
  extends the pattern to 3 more hosts), and `client.formularynavigator.com/Search.aspx` renders its
  results table client-side via JS, so a plain fetch only ever sees the empty shell and every claim
  term looks "not found" regardless of whether the page actually changed. This makes the live drift
  report's dead/drift counts unreliable specifically for these 3 hosts — a real drift there would be
  silently indistinguishable from this noise. _Fixed 2026-10-21: `scripts/source-hosts.mjs` lists
  browser-only hosts (fetch failure → BROWSER-ONLY, not DEAD) and JS-rendered hosts (content trace
  skipped); `trace-sources.mjs` uses it; regression test `src/lib/source-hosts.test.ts`._
- **2026-07-01 · process (data gathering) · VA diabetes re-gather (chunked ≤2 concurrent) hit
  transient connection failures, not rate-limiting.** Resuming the `va-diabetes-gather` Workflow
  (run `wf_20cee55f-82a`) to pick up the remaining 7 of 8 payers failed all 7 with
  `FailedToOpenSocket`/`ConnectionRefused` errors — a different failure mode than the earlier
  85%-rate-limited 55-agent fan-out (see below), and not something the ≤2-concurrent cap was meant
  to fix. Root cause: **infra/connectivity**, not a code or scale bug. 1 of 8 payers (VA Medicaid
  FFS) completed successfully before the failures and is checkpointed at
  `data-gathering/va-diabetes-2026-07-01/va-medicaid-ffs.json` (verified, all 4 classes). _Fixed:
  `va-diabetes` shipped with all 8 payers (32 verified cells)._
- **2026-07-01 · process (data gathering) · `data-gathering/` checkpoints referenced in
  backlog.md no longer existed on disk at the start of this session.** Both
  `data-gathering/va-diabetes-2026-07-01/` and `data-gathering/ny-ace-2026-07-01/`, which
  backlog.md described as holding per-payer research ready to "resume from disk," were absent —
  the directory is gitignored and apparently didn't survive past the session/worktree that wrote
  it. Root cause: **process gap**, not a code bug — the checkpoint-then-return pattern protects
  against a dropped connection mid-run, but nothing protects an unmerged checkpoint from a
  worktree cleanup between sessions. Recovery: re-ran the VA diabetes gather this session, which
  re-populated `data-gathering/va-diabetes-2026-07-01/` with 1 fresh, real payer checkpoint
  (`va-medicaid-ffs.json` — see the entry above); that directory is no longer empty as of this
  writing. `data-gathering/ny-ace-2026-07-01/` was **not** re-gathered this session and remains
  empty/absent. _Fixed: `ny-ace` shipped with 5 payers (all verified)._

- **2026-06-28 · data (MA inhalers) · dead source citation.** `npm run trace:live` flags the MGB
  Fluticasone HFA PA Policy URL (`mgb-flut-hfa-pa`, cited by `mgb/ics`) as **HTTP 404** — the policy
  PDF moved on the MGB site. Root cause: **source drift** (the website changed), not a code bug.
  Fix: re-locate the current policy on the MGB pharmacy-policy index and update `meta.references`
  for `mgb-flut-hfa-pa`. Out of this session's MD scope; logged for the MA pass. _Fixed: the cited
  URL (`FluticasoneHFA_ComExch_Rx_09.01.2025.pdf`) returns 200 + a 175 KB PDF as of 2026-10-21._
- **2026-06-28 · data (MA inhalers) · slow/JS-only sources.** `trace:live` also flags MassHealth
  PA-37 (timeout on the Conduent host) and the BCBS-MA / MassHealth-Table-23 / MGB-policy-index
  pages as content "drift" — they are JS-rendered portals, so the static HTML lacks the drug names.
  Not broken, but un-traceable by static fetch; verify manually or via the source PDF. _Fixed
  2026-10-21 by the host policy in `scripts/source-hosts.mjs` (see the 2026-08-03 entry)._
- **2026-06-28 · CSS · dead rules after the result-card reflow.** The reflow (lead-with-table +
  appendix) orphaned several CSS rules now matched by nothing: `.cost-note*`, `.reject__intro`,
  `.coverage-panels` grid, `.coverage-panel--covered`, `.detail-stack` / `.detail-block` (RxSig moved
  into `.appendix__block`). Root cause: **refactor leftover** (not a runtime bug — harmless, just dead
  code). Fix: prune in a CSS-cleanup pass; low priority. _Fixed 2026-10-21: removed 45 rules for 32
  unused classes (−283 lines); dynamic `is-*`/`rx-tag--*` and the parked Search component's kept._
- **2026-07-01 · data (cash prices) · closed 3 of 4 within-rule price gaps flagged by user review.**
  Rules 1 (albuterol nebulizer), 10 (Activella 0.5mg/0.1mg), and 14 (Divigel 1mg gel) were missing a
  GoodRx price because the vendor's default page shows a different strength; GoodRx exposes the exact
  strength via a `dosage=` query param reachable through the page's own "Edit" control, so all three
  now have a real GoodRx price + a `goodRxParams`-qualified deep link that matches it (see `cash.ts`).
  The 4th (rule 16, Climara 0.05mg weekly patch) stays unpriced on purpose: the only GoodRx page at
  that exact strength is the **brand** product ($75.07), while this rule's cells describe the
  *generic* — showing the brand price there would overstate what a generic fill actually costs, so
  it's left link-only. Root cause: **research gap**, not a code bug. _Fixed (4/4) 2026-10-21: GoodRx
  now lists the generic once-weekly 0.05mg patch ($51.66, exact-dose deep link), pricing 17
  preferred-agent cells. The only preferred-agent cells still unpriced are 3 generic rivaroxaban
  20mg cells: both vendors still sell generic rivaroxaban only at 2.5mg (rechecked 2026-10-21),
  a structural gap, not a research one._
- **2026-07-01 · process (data gathering) · 55-agent + 30-agent Workflow fan-outs hit heavy API
  rate-limiting.** Building the VA diabetes and NY ACE inhibitor guides, two Workflow scripts each
  fanned out one agent per (payer × class) — 55 agents for VA (10 payers × 4 classes + verify), 30
  for NY (10 payers × 1 class + verify). ~85% of the class-gather/verify agents failed with "Server
  is temporarily limiting requests" (not a usage-limit error — a transient concurrency overload).
  Root cause: **process/scale bug**, not a code bug — the fan-out width (up to ~16 concurrent
  agents queued from a much larger total) exceeded what the API could sustain. The user corrected
  this directly mid-session: never run more than 2 concurrent agents without asking first (see
  `CLAUDE.md` scar-tissue section, and the `feedback-agent-concurrency-cap` memory). Recovered by
  reading the on-disk checkpoints (`data-gathering/<stamp>/*.json`, written by each agent before
  returning per the `formulary-data` skill's design) instead of re-running — this is exactly the
  resilience the checkpoint-then-return pattern was built for. Result: shipped the one payer (NY
  Medicaid/NYRx) that had complete, dual-sourced data; held back VA and the other 5 NY payers
  rather than fabricate or force incomplete cells past schema validation. _Fixed: the VA and NY
  guides later shipped complete via chunked gathers._
- **2026-07-02 · process (data gathering) · VA diabetes gather: 2 of 8 payer agents died on the
  session usage limit; finished inline.** A fresh chunked Workflow (≤2 concurrent, 8 agents, one
  per payer) completed 6 payers cleanly; the final chunk (Sentara Commercial, Wellcare Value
  Script) failed with "You've hit your session limit" before either agent started, so no
  checkpoint existed for them. Root cause: **usage-limit exhaustion**, not rate-limiting and not a
  code bug. Recovered by gathering both inline in the main session (curl + pypdf off the plans'
  own formulary PDFs — no agents needed), writing the same checkpoint shape to
  `data-gathering/va-diabetes-2026-07-01/`, and merging all 8. Lesson: for a 1-payer-sized gap,
  inline gathering is cheaper and immune to the subagent usage limit. _Fixed (guide shipped)._
- **2026-07-02 · tooling (zsh) · `echo ===` separator aborts a compound Bash command.** In zsh, any
  word starting with `=` triggers equals-expansion (`=cmd` → path lookup), so a bare `===`/`====`
  separator fails the whole command with `== not found` (exit 1) even though everything before it
  succeeded. Bit a workflow agent's "Extract Sentara formulary text" step and then the main session
  in the same day. Root cause: **shell quirk**, not a code bug. Fix: quote it (`echo "==="`). _Fixed
  (noted in CLAUDE.md scar tissue)._
- **2026-07-02 · data (MD menopause) · DAW6 list citation rotted.** `validate-links` caught
  `health.maryland.gov/.../DAW6 List effective 3-26-2026.pdf` returning 404 — MDH reissued the
  list at `/mmcp/pap/docs/daw6-7-1-2026.pdf` (eff. 7/1/2026). Re-fetched the new PDF and
  re-verified the load-bearing claim (still no estrogen/progestogen named on the list) before
  swapping the URL/effectiveDate/accessed on `md-daw6-2026`. Root cause: **source website drift**,
  not a code bug — exactly what the link validator exists to catch. _Fixed._
- **2026-07-02 · review (PR #5) · persona reviews found 3 blocking issues in the shipped VA data;
  all fixed same-day.** (1) **Code/UI**: non-BOGL cells rendered "likely to cover X without prior
  authorization" even when the preferred agent itself was PA-gated (all 8 VA GLP-1 cells) — added
  `preferredRestriction` to `FormularyRecord`, ResultCard now shows the restriction instead, and a
  regression test asserts every va-diabetes glp1 cell carries it. (2) **Data**: 4 GLP-1 cells
  dual-listed drugs in both `alternatives` and `paRequired` (including their own preferred agent) —
  stripped; guard test added. (3) **Data**: aetna-better-health/glp1 claimed "no service
  authorization" for Trulicity, contradicting the governing statewide PDL — corrected + cross-cited.
  Also fixed: FFS closed-class `nonformulary`→`pa`, sentara-commercial insulin flagged BOGL (all
  glargine biosimilars non-formulary), 4 BOGL flags that described a sibling drug, metformin
  titration sigs, insulin sig individualization, tirzepatide GIP/GLP-1 labeling, biosimilar-not-
  generic wording, Xultophy discontinued annotation, DMAS PDL ref mislabeled as Anthem's, PDF
  WinAnsi sanitization, download error state, and the 44px touch-target on the tips summary.
  Root causes: **UI copy assumed an unrestricted preferred agent** (schema couldn't express the
  exception) and **gather agents modeled class-wide PA two different ways**. _Fixed (commit on PR #5)._
- **2026-07-10 · data (ma-inhalers) · first-built guide carried soft cells; upgraded 12 to verified
  + fixed a missed BOGL.** A full correctness/citation sweep flagged `ma-inhalers` (built before the
  reusable gather workflow existed) as the weakest guide: 6 verified / 10 partial / 4 example. The
  three commercial payer PDFs (Tufts Value Direct, Harvard Pilgrim Select — both on Optum
  contenthub — and MGB on FormularyNavigator) and the MassHealth MHDL Table 23 all fetched cleanly
  via `curl`/direct GET (the "looks blocked but isn't" pattern), so the inferred cells were verified
  against the real formularies. Corrections found while verifying: (a) Tufts/HPHC **SABA** preferred
  was branded "ProAir HFA" — real preferred is generic albuterol sulfate HFA (Tier 1); (b) Tufts
  **ICS** inferred fluticasone propionate HFA, which is actually **Tier 3 + step therapy** — real
  low-tier ICS is beclomethasone HFA (Tier 2); (c) HPHC **ICS** inferred mometasone/Asmanex, also
  **Tier 3 + step therapy** — corrected to a Tier-2 unrestricted ICS; (d) Tufts/HPHC **ICS/LABA**
  inferred Symbicort/Breo (Tier 2) — real preferred is generic fluticasone-salmeterol DPI (**Tier
  1**). Also fixed a **missed BOGL**: MassHealth's `icslaba` (Symbicort) is marked "BP" (Brand
  Preferred over generic equivalents) on MHDL Table 23 — `boglActive` was `false`; flipped to `true`
  with a `boglNote`, matching the SABA/Ventolin cell. Added `tier` strings to 16 cells (the trace
  "no insurance tier/cost" warning dropped from 20/20 → 4/20). Result: **16 verified / 4 example**;
  the 4 remaining `example` cells are BlueCross MA (Standard Control / CVS Caremark), whose source is
  an interactive lookup that 403s WebFetch/curl and whose "Focused" PDF extracts as a fragmented
  index — left honestly labeled "verify on the BCBSMA Medication Look-up" rather than fabricate
  tiers. Root cause: **pre-workflow guide had inferred preferred agents**; verifying against the live
  sources both upgraded depth and corrected several picks. _Fixed (this commit)._
- **2026-07-11 (cont.) · cross-guide `icslaba` BOGL sweep resolved; `lama` Spiriva cells confirmed
  NOT blanket BOGLs.** Followed up the scoped remainder above by reading each payer's own source:
  - **CountyCare (IL) `icslaba`** — Advair Diskus/HFA are Preferred; generic fluticasone-salmeterol
    (Wixela) is absent from the 117-page Q1-2026 formulary → real BOGL, fixed.
  - **Excellus Medicare (NY) `icslaba`** — Symbicort is Tier 3/QL; generic budesonide-formoterol
    (Breyna) is absent from the 108-page 5-tier PDF → real BOGL, fixed.
  - **anthem-healthkeepers-plus (VA) `vaginal`** — generic estradiol vaginal tablet IS Preferred on
    the statewide PDL → `genericAvailable` false→true, *not* a BOGL.
  That closes every clean AB-rated-generic `icslaba`/vaginal case (Symbicort→Breyna, Advair→Wixela,
  Vagifem→generic estradiol vaginal). **The remaining `lama` Spiriva Respimat candidates
  (`ma`/`md` masshealth, bcbsma, harvardpilgrim, cigna, medicare-partd, kpmidatlantic; va
  sentara-commercial) are deliberately left as `genericAvailable:false`:** Spiriva Respimat is a
  soft-mist device with no AB-rated generic, and where a source was read (CountyCare) the generic
  tiotropium *capsule* is itself covered — so these are device-distinct alternatives, not a
  brand-over-generic steer. Only a source explicitly preferring brand Spiriva HandiHaler *capsule*
  over the non-covered generic tiotropium capsule would qualify; none seen. Diabetes/insulin
  `genericAvailable:false` cells (GLP-1, SGLT2, insulin) remain true negatives. _Sweep closed._
- **2026-07-16 · data (coverage gap) · BCBS MA (`bcbsma`) 15/15 cells across all 5 MA guides upgraded
  partial/example → verified; the payer's `pbm: "CVS Caremark"` field and its actual source document
  had been mismatched.** The 2026-07-16 UAT found bcbsma's `ma-inhalers` cells cited its own
  medication-lookup page (blocked, hence `example`), while `ma-ace`/`ma-diabetes`/`ma-menopause`/
  `ma-nsaids` cited a `BCBSMA Commercial Formulary Guide` labeled "for members with the **Blue Cross
  Blue Shield of Massachusetts Formulary**" — a *different* formulary family from the one the payer
  object's own `pbm: "CVS Caremark"` field points to (BCBS MA runs 3 parallel commercial formularies:
  Medicare Advantage, **Standard Control with Advanced Control Specialty Formulary — CVS Caremark
  administered**, and the Blue-Cross-managed one). `provider.bluecrossma.com`'s medication-lookup page
  loads fine in a real browser session (matches the GoodRx/Cost Plus "looks blocked, isn't" pattern in
  CLAUDE.md) and links to `bluecrossma.org/medication/standard-control-formulary`, which lists direct
  PDF links; those PDFs are NOT bot-protected — plain `curl` with a browser UA fetched all 3
  (Comprehensive Covered Medication List, 172pp; Comprehensive Drug Removal List, 36pp; Quarterly
  Updates, 3pp; all effective July 2026) in one pass. `pypdf` extracted clean per-drug tier tables
  (`Drug Name | Tier | Requirements/Limits` columns) — no OCR/fragmentation issue this time. Standardized
  all 15 bcbsma cells onto this one authoritative source, which **resolved every open ambiguity that
  had kept them at `partial`**: (1) `ace-inhibitor` — Accupril/Altace/Lotensin/Vasotec/Zestril/Prinivil
  brands are Tier 3 *covered*, not on the removal list — moved from `paRequired`(nonformulary) to
  `alternatives`, the same "commercial multi-tier, no PA = alternatives not paRequired" pattern
  documented for IL BCBS commercial in the 2026-07-07 entries above; (2) `sglt2` — generic
  dapagliflozin is Tier 1 with **no PA/step-therapy flag at all**, contradicting the prior inferred
  "Farxiga preferred, step therapy" finding — preferred agent changed from brand Farxiga (step-gated)
  to generic dapagliflozin (clean Tier 1), a materially better first-pass recommendation; (3) `insulin`
  — the removal list explicitly names Humalog+Apidra as removed (Fiasp+Novolog are the listed
  replacements) and Basaglar as removed (insulin glargine-yfgn, i.e. the Semglee/Rezvoglar biosimilar
  under its FDA nonproprietary name, is the listed replacement) — the prior cell had this exactly
  backwards (Humalog as a covered alternative, Fiasp and the glargine biosimilar as nonformulary);
  (4) `lama` — resolves the open item from the 2026-07-11 sweep above: BCBS MA's Standard Control
  formulary explicitly prices Spiriva **HandiHaler** (capsule) at Tier 1 with no generic tiotropium of
  any device listed, while Spiriva **Respimat** sits at Tier 2 — the "explicit HandiHaler-over-Respimat
  preference" that entry said would be needed to change anything now exists for this one payer;
  preferred agent switched from Respimat to HandiHaler, `genericAvailable` stays `false` (still no
  generic tiotropium listed for either device); (5) several menopause-HT alternatives were misclassified
  in both directions — Estrace and Imvexxy were wrongly `paRequired`(nonformulary) (Estrace is Tier 3
  covered; Imvexxy is the removal list's own named replacement for removed Estring/Yuvafem/Premarin
  Cream) while Climara/Vivelle-Dot/Minivelle were wrongly in `alternatives` (all three are on the
  removal list). Also fixed a live bug the new Jardiance alternative entry would have tripped:
  `PrescribeOptions.tsx`'s `roleOf()` badge picker naive-substring-matches "generic" in the drug/note
  text, so "no generic exists" phrasing (already present in several older records across MD/VA/IL
  guides — not touched here) renders a false "Generic" badge; reworded this record's text to avoid it
  and spun off a background task to fix `roleOf()` itself rather than working around it record-by-record.
  Also corrected the payer's `productName`/`formularyUrl`/`formularyId` (previously "confirm product",
  now names the exact formulary + effective date) and added 3 new guide-scoped references
  (`bcbsma-std-covered-2026-07`, `bcbsma-std-removals-2026-07`, `bcbsma-std-updates-2026-07`) across
  all 5 MA guides, replacing the old `bcbsma-medlookup`/`bcbsma-*-source-2026-07-07` citations for
  these cells. `ma-inhalers`/`ma-ace`/`ma-diabetes`/`ma-nsaids` guides are now `dataStatus: verified`
  (every cell in the guide, not just bcbsma's); `ma-menopause` stays `mixed` (MGB's 1 `vaginal` cell
  is still `partial`, unrelated payer). `npm test`/`typecheck`/`validate-coverage`/`trace`/
  `validate-prices` all pass; per-cell cash-price gap stays 0/510. _Fixed (this commit)._
- **2026-07-16 (cont. 4) · `roleOf()` false-"Generic"-badge bug fixed; consolidated via cherry-pick
  from a parallel spawn_task session.** The bug flagged above (bare `.includes('generic')` substring
  match false-badging "no generic exists" text) was fixed in a separate background session spun off
  earlier: `roleOf()` now uses `/(?<!\bno )generic/` (negative lookbehind) instead of a bare
  substring check, shipped with a new `PrescribeOptions.test.tsx` (regression coverage for both the
  bug case and the true-positive case). That session also independently fixed an unrelated dev-
  server annoyance — `.claude/launch.json`'s preview config hard-failed when port 5173 was already
  bound by another concurrent session in the same worktree setup; added `"autoPort": true` so the
  preview tool reassigns a free port instead of blocking. Both commits were on a separate branch/
  worktree (`jam/quizzical-mahavira-84cc82`) sharing the same base commit as this session's branch;
  cherry-picked both cleanly (no conflicts) into `jam/uat-data-gaps-backlog-fb1d83`, then removed
  the now-redundant worktree and deleted the branch. `npm test` 307/307 (up from 305 — the new
  regression test). _Fixed._
- **2026-07-16 (cont. 5) · code review (single-pass, per user request to keep agent count low)
  caught 2 real rule-shadowing bugs in this session's own cash.ts additions.** `CASH_LINK_RULES`
  is matched with `.find()` — first match wins — so a broader/earlier rule silently shadows a
  narrower/later one for the same class of reason as the gel/ogen embedded-substring bugs above,
  just via rule *order* instead of an unbounded token: (1) the bare `fluticasone` rule (broadened
  this session, line ~233) sat before the Arnuity Ellipta rule (`fluticasone furoate`, no
  vilanterol), so `"ARNUITY ELLIPTA (fluticasone furoate)"` resolved to fluticasone-propionate HFA
  pricing ($185.03) instead of its own unpriced link-only Arnuity rule — moved the Arnuity block
  above the bare-fluticasone rule (same fix shape as the existing Breo-before-bare-fluticasone
  ordering already in the file); (2) the new Xigduo/Synjardy combo rules (added this session) sat
  *after* the pre-existing single-agent `dapagliflozin`/`empagliflozin` rules, so
  `"XIGDUO XR (dapagliflozin-metformin)"` resolved to plain dapagliflozin ($8.35) instead of the
  $19.77 combo price, and Synjardy/Trijardy/Glyxambi similarly fell through to Jardiance — moved
  both combo rules above the single-agent SGLT2 rules. Added 3 new regression tests
  (`cash.test.ts`) naming both bugs by example string, matching this project's existing pattern.
  **Lesson: `hasCashLinkRule`'s coverage check (`KNOWN_UNPRICED_GAP`) only proves *some* rule
  matched, not the *correct* one — a combo/brand-variant name silently resolving to the wrong,
  earlier rule passes that gate cleanly.** Any future addition of a combo or brand-specific rule
  must be checked against every existing single-agent rule for its component molecules, and placed
  above them in the array, not just added at the array's tail. `npm test` 310/310, `typecheck` and
  `validate-prices` clean. _Fixed._

- **2026-08-05 · `ResultCard.tsx`'s "In plan" hero badge silently said "covered" for drugs with a
  real coverage restriction — code bug, fixed.** The badge rendered `record.tier ?? 'covered'`,
  ignoring `preferredRestriction` entirely. `preferredRestriction`'s own doc comment in
  `src/types/formulary.ts` already states the UI "must NOT claim the plan covers this drug without
  prior authorization — even the first-pass pick needs sign-off," but the most prominent element on
  the page did exactly that whenever a source didn't state a formal tier (58 records across the
  dataset have `preferredRestriction` set with `tier: null`). Caught during live-browser
  verification of the CA osteoporosis merge (`kaiser-permanente-ca`/`rankl-inhibitor`: denosumab/
  Prolia has zero line items anywhere on Kaiser's own pharmacy formulary — `preferredRestriction`
  said so, the badge said "covered"). Fixed: the badge now reads "restricted — see coverage detail"
  when `tier` is null but `preferredRestriction` is set. Regression test added
  (`ResultCard.test.tsx`, new file) covering all 3 cases: tier stated, no tier + restriction, no
  tier + no restriction. `npm test` 561/561. _Fixed._

- **2026-08-05 (code review pass) · adversarial review of this PR's own diff caught 2 real
  regex-shadowing mispricing bugs — one self-introduced, one pre-existing — via a full-formulary
  sweep against the real `cash.ts` functions (not hand-copied regex).** (1) Self-introduced: the
  vaginal-estradiol broadening (this same session, closing CA's cash-price gap) used a lookahead
  scoped only to text *after* "vaginal" to exclude cream mentions — but Estring/Femring/Imvexxy
  brand names sit *before* "vaginal" in their strings ("IMVEXXY (estradiol vaginal insert)"), so
  the lookahead never saw them and they got the Vagifem-tablet rule's $90.88 price instead of
  their own (correct) rules. Fixed by anchoring the exclusion at the start of the whole string via
  `^(?!.*...)` so it scans everywhere. (2) Pre-existing, unrelated to this session's other edits:
  sources abbreviate "ethinyl" to "eth"/"ac-eth" ("norethindrone-eth estradiol", "Norethindrone
  ac-eth estradiol oral tablet") — neither contains the literal phrase "ethinyl estradiol" the
  norethindrone/estradiol combo rule required, so both fell through to the plain oral-estradiol
  rule and were priced as single-agent estradiol ($34.18) instead of the combo's real price
  ($61.49). Both confirmed via a temporary sweep test (not committed) that ran the actual
  `hasCashLinkRule`/`goodRxPrice`/`costPlusPrice` functions against every covered name touching
  estradiol/norethindrone/risedronate/ibandronate, not just hand-picked examples — this is exactly
  the class of bug `hasCashLinkRule`'s coverage check (`KNOWN_UNPRICED_GAP`) cannot catch, since it
  only proves *some* rule matched, not the *correct* one (documented lesson from 2026-07-16).
  2 new regression tests added (`cash.test.ts`), `npm test` 566/566. _Fixed._

- **2026-08-05 (code review, Codex bot) · a bare `\brisedronate\b` regex priced the Atelvia
  delayed-release variant as the plain 5mg-daily product — real bug, fixed same day it shipped.**
  Codex's automated review of PR #16 caught it directly: the rule's own comment said Atelvia
  "should not be folded into" the 5mg-daily rule (a distinct $101.53/4-tablet product, already
  researched and priced the same session), but the regex did exactly that — every covered name
  mentioning "delayed-release"/"Atelvia"/"DR"/"TBEC" also contains the word "risedronate" and
  matched the bare rule first (`.find()` returns first match). Fixed by adding a dedicated
  Atelvia/delayed-release rule (`/atelvia|delayed.release|\bdr\/ec\b|\btbec\b/i`) positioned
  before the bare rule, using the real Cost Plus price already captured. 3 new regression tests.
  `npm test` 570/570. _Fixed._

- **2026-08-11 (scheduled run) · a bare `/albuterol|.../i` regex priced oral extended-release
  albuterol tablets (VoSpire ER) as if they were the $41.45 HFA metered-dose inhaler — real bug,
  found while investigating the cash-price gap, fixed same day.** Root cause: **code bug** — same
  shadowing-order class as the Atelvia/Reclast/Respimat traps already documented above; the
  covered-name string `"albuterol sulfate ER tablet (generic)"` (PA's `ibx-commercial-inhalers`
  guide, `alternatives[]` — a live-priced row, not a `paRequired` row the UI skips pricing for)
  contains "albuterol" and matched the bare inhaler rule first. An oral tablet and an HFA inhaler
  are different products/routes; pricing the tablet as the inhaler would have shown a real user a
  confidently wrong number. Fixed by adding a dedicated `/vospire|albuterol.*\bER\b/i` rule
  positioned before the bare rule (`src/lib/cash.ts`); shipped link-only (no confirmed price —
  Cost Plus doesn't carry it, GoodRx blocked before a price could be captured this session).
  Also closed 4 other cash-price gap items same session: real GoodRx prices for "Insulin Regular,
  Human (rDNA origin)" (Novolin R, $60.90/vial, broadened the existing link-only `novolin` rule)
  and fenoprofen ($86.32/30 capsules, Cost Plus confirmed not carrying it via live search), plus 2
  correctness-only fixes reusing already-captured prices — a bare `Admelog (rapid-acting)` name
  variant (no literal "lispro" in the string) now matches the existing Humalog/lispro rule, and a
  new link-only `apidra|glulisine` rule for Apidra (a distinct insulin, previously unmatched).
  `KNOWN_UNPRICED_GAP` 21→15. `npm test` 572/572, `typecheck`, `validate-prices` (15/15 matching
  new ceiling) all green; verified live in the dev-server browser (PA → Inhalers → Independence
  Blue Cross renders the VoSpire ER alternative link-only, no price; CA → Diabetes → Insulin
  renders "Insulin Regular, Human" with the new $60.90 GoodRx price). _Fixed._

- **2026-10-21 · sources · Anthem Select lists reissued (NY, VA, CA).** The archive run flagged
  sha256 drift on `fm.formularynavigator.com/FBO/143/2026_Select_{3_Tier_NY_ABS,4_Tier_VA,4_Tier_CA}_IND.pdf`
  (plus 59 HTML pages, which change on every fetch and are noise, and the DC PDL, re-read today
  for the DC guides). The Anthem guides in those states were gathered from the earlier bytes;
  re-check the cited classes against the new files. Root cause: source reissue, not a code bug.
  _Fixed 2026-10-21:_ all 99 Anthem NY/VA/CA records re-checked against the 10/1/2026 files; 7
  real changes applied (Mounjaro now listed with PA in NY and VA, sumatriptan auto-injector gained
  step therapy in NY/VA/CA, Breztri Tier 3 -> 2), plus one older VA mis-tier fixed.
