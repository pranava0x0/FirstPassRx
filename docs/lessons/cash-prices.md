# Cash prices: GoodRx and Cost Plus

Lessons from past work on FirstPassRx, moved here from CLAUDE.md on 2026-12-23. Append new ones at the end: one dated bullet each. Delete a bullet when a later one replaces it.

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
- **GoodRx's exact-dosage query params can be guessed directly from the pattern — no need to click
  through the page's "Edit" UI every time.** The format is
  `label_override=<slug>&form=<tablet|capsule|...>&dosage=<N>mg&quantity=<count>`; navigating
  straight to a guessed URL (e.g. `?label_override=lisinopril&form=tablet&dosage=10mg&quantity=30`)
  landed on the exact strength/quantity page on the first try for 4/4 ACE inhibitors this session.
  Cheaper than the click-through-Edit-and-Confirm flow documented earlier for the HRT patches (that
  flow still exists as a fallback if a direct param guess doesn't resolve to the right page).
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
- **Cash prices are looked up by INN alone, so two products sharing an INN share a price.** On
  2026-10-21 every Wegovy cell showed Ozempic's $199 and every Saxenda cell Victoza's $154
  (semaglutide/liraglutide). Weight-loss records now carry "(weight management)" in the INN and the
  weight-product rules sit at the TOP of `CASH_LINK_RULES`. Same trap for any dosage form sharing a
  molecule: narrow each priced rule to the exact captured form (Codex flagged methylphenidate
  capsules/LA/patches, lisdexamfetamine chewables, phentermine capsules, Climara Pro, Evamist in one
  day). Before adding a priced rule, list every covered name it would match.
- **GoodRx: the in-app browser was blocked after one read on 2026-10-22; the user's Chrome session
  read 28 pages cleanly.** Extract only the price with javascript_tool
  (`/STANDARD GOODRX PRICE\s*\$\s*([\d,.]+)/`) and print `location.pathname` to catch redirects —
  `metoprolol-tartrate` silently redirected to the ER page. Output containing `location.search` is
  blocked by the tool's privacy filter. Each adalimumab biosimilar has its own GoodRx page.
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
- **A cash rule's regex needs a word boundary when its molecule is the tail of another name
  (2026-12-14).** `/albuterol/` matched "levalbuterol", so the levalbuterol rule below it never
  ran and every levalbuterol cell showed albuterol prices; oral albuterol and Airsupra fell to the
  HFA-inhaler rule too. Write `\balbuterol`, and put the longer name's rule first.
- **Read one GoodRx page per tool call (2026-12-23).** The in-app browser was blocked again after one page, and a single batch of ten navigations in the Chrome session timed out and left the extension disconnected; a batch of five had worked.
