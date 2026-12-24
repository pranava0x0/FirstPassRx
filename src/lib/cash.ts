import { requiredBrand } from './requiredBrand.ts'
import costPlusSnapshot from '../data/costplus-prices.json' with { type: 'json' }

// Vendor URLs must use canonical medication names, not the clinical labels shown in the UI.

/** Historical cash-gap count log. Since 2026-11-28, scripts/data/cash-gaps.json tracks exact
 * names; tests and validate-prices reject new identities even when the total stays flat.
 * Raised 72 → 148 on 2026-07-02 when the VA
 * diabetes guide shipped (8 payers × 4 classes) with no cash-link rules yet -- adding rules for
 * the diabetes drugs (metformin, GLP-1s, SGLT2s, insulins) is a logged backlog item. Raised
 * 148 → 161 on 2026-07-05 when the ny-nsaids and il-nsaids guides shipped (1 payer × 1 class
 * each) with no cash-link rules yet -- oral NSAIDs are mostly cheap OTC-adjacent generics, but
 * adding real GoodRx/Cost Plus rules for naproxen/ibuprofen/meloxicam/celecoxib/diclofenac is a
 * logged backlog item. Raised 161 → 168 the same day when a PR review (codex bot) caught the
 * il-nsaids cell misclassifying several preferred drugs (Etodolac, Flurbiprofen, Ketoprofen) as
 * PA-required -- correcting the cell against the source PDL surfaced additional real preferred
 * drug names (Indomethacin, Ketorolac, Nabumetone, Sulindac) that also have no cash-link rule.
 * Raised 168 → 232 on 2026-07-06 when the ny-ace and ny-nsaids guides gained 4 new payers each
 * (Excellus BCBS, UnitedHealthcare, Anthem BCBS NY, Excellus Medicare) -- each payer's own
 * formulary names its own long tail of ACE-inhibitor/NSAID brand and generic-form variants
 * (ALTACE, VASOTEC, ZESTRIL, LOTENSIN family; CELEBREX, ANAPROX DS, NAPROSYN, RELAFEN, FELDENE,
 * DAYPRO, EC-NAPROSYN, diclofenac submicronized, etc.) that the existing 20-drug cash.ts ruleset
 * has no entry for. Adding real GoodRx/Cost Plus rules for these is a logged backlog item.
 * Lowered 232 → 219 on 2026-07-06 (same day): added real GoodRx rules for all 8 remaining
 * ma-inhalers drugs (Dulera, Incruse Ellipta, Arnuity Ellipta, Yupelri, Tudorza Pressair, Asmanex
 * Twisthaler, Alvesco, QVAR RediHaler), captured via a real browser session. None of the 8 had a
 * Cost Plus Drugs match (searched each generic name -- Cost Plus doesn't carry any of these
 * specialty inhalers/devices, only the combo or topical/nasal forms of a couple of their
 * components), so those rules are GoodRx-only by design, not an oversight. md-menopause (59),
 * ny-nsaids (66), va-diabetes (76, currently zero priced), and il-nsaids (12) remain open --
 * logged in issues.md/backlog.md.
 * Raised 219 → 235 on 2026-07-06 (same day) when the new `va-ace` guide shipped (8 payers, 1
 * class, reusing VA's existing payer roster) -- the non-preferred/non-formulary ACE inhibitors
 * (captopril, fosinopril, moexipril, perindopril, quinapril, trandolapril, plus their brand and
 * combo-product name variants) have no cash-link rule yet. Adding them would also help the
 * existing `ny-ace` guide, which has the same gap for the same drugs -- logged as one combined
 * backlog item rather than two.
 * Raised 235 → 401 on 2026-07-06 (same day) when 3 brand-new NY guides shipped (`ny-inhalers`,
 * `ny-menopause`, `ny-diabetes`; 5 payers each, 13 classes total) -- each payer's own formulary
 * names its own long tail of inhaler/HT/diabetes brand and generic-form variants with no
 * cash-link rule yet (this mirrors the exact same "new guide surfaces a new drug-name long tail"
 * pattern as every prior raise above, just at 3x the guides in one merge). Adding real GoodRx/
 * Cost Plus rules for these is a logged backlog item alongside the existing md-menopause (59),
 * ny-nsaids (66), va-diabetes (76, still zero priced), and il-nsaids (12) gaps.
 * Raised 401 → 681 on 2026-07-07 when 4 brand-new MD guides shipped (`md-inhalers`, `md-ace`,
 * `md-diabetes`, `md-nsaids`; 8 payers each). Most of the increase (~150 names) came from a
 * `validate()`-driven fix, not new coverage: several cost-tier-only items were reclassified from
 * `paRequired` to `alternatives` (see issues.md) -- `coveredDrugNames()` only counts
 * `preferredAgent`/`alternatives`, never `paRequired`, so correctly reclassifying a drug as
 * "still covered, just pricier" makes it newly count toward this gap. That's the honest, expected
 * outcome of the fix, not a regression to paper over.
 * Raised 681 → 684 on 2026-07-07 (same day) when 3 brand-new VA guides shipped (`va-inhalers`,
 * `va-menopause`, `va-nsaids`; 8 payers each, reusing VA's known roster). Only 3 new names this
 * time (not ~150 like MD) because VA reuses the same inhaler/menopause/NSAID drug-name universe
 * already priced or logged as a gap for MA/NY/MD -- the marginal new names are payer-specific
 * brand variants (e.g. DUAVEE moved to alternatives, a few uhc-community brand-tier duplicates).
 * Raised 684 → 808 on 2026-07-07 (same day) when 4 brand-new MA guides shipped (`ma-ace`,
 * `ma-diabetes`, `ma-menopause`, `ma-nsaids`; 5 payers each). Unlike the VA raise above, this is a
 * large jump (+124) because it's MA's *first* diabetes and full menopause-HT coverage -- each of
 * MassHealth/BCBSMA/Tufts/Harvard Pilgrim/MGB names its own long tail of insulin/GLP-1/SGLT2 and
 * estrogen-product brand variants the existing ruleset has no entry for, the same "new drug-class
 * long tail" pattern as the original NY/MD raises above, not a `validate()`-fix artifact this time
 * (only ~16 items were reclassified `paRequired` -> `alternatives` here, most of the increase is
 * genuinely new covered-drug names).
 * Raised 808 → 1088 on 2026-07-07 (same day) when 4 brand-new IL guides shipped (`il-inhalers`,
 * `il-ace`, `il-diabetes`, `il-menopause`; 8 payers each) plus `il-nsaids` expanded from 1 payer
 * to 8. This is IL's first depth beyond a single FFS payer for every topic, so 5 brand-new
 * Medicaid MCOs (Aetna Better Health of Illinois, Blue Cross Community Health Plans, CountyCare,
 * Meridian, Molina) each name their own long tail of inhaler/ACE/diabetes/HRT/NSAID brand and
 * generic-form variants the existing ruleset has no entry for -- the same "new payer roster
 * surfaces a new drug-name long tail" pattern as every prior raise above, now at IL's full
 * 8-payer depth in one merge.
 * Lowered 1088 → 633 on 2026-07-09: added real GoodRx/Cost Plus rules for every diabetes
 * (metformin, dapagliflozin, empagliflozin, insulin glargine/lispro/degludec, dulaglutide,
 * liraglutide, semaglutide oral + injectable) and NSAID (naproxen, ibuprofen, meloxicam) preferred
 * agent -- the 177-cell preferred-agent gap the validation run surfaced, which also swept up ~278
 * of these same drugs' alternative-list names across all 5 states. Prices captured off a real
 * browser session (see the rule block below). Remaining 633 is the long tail of brand/generic-form
 * variants in alternatives lists (HRT products, ACE/inhaler brand variants) -- a logged backlog
 * item, not a preferred-agent gap.
 * Lowered 633 → 537 on 2026-07-09 (same session): priced the last 7 non-diabetes/NSAID
 * preferred-agent stragglers (vaginal estradiol, ipratropium, oral conjugated estrogens), so
 * EVERY one of the 510 state×class preferred-agent cells now carries a captured price. The
 * remaining long tail is purely alternatives-list HRT/ACE/inhaler brand & generic-form variants
 * -- logged in backlog.md, not a headline-recommendation gap.
 * Lowered 537 → 509 on 2026-07-09 (same session): broadened the existing micronized-progesterone
 * rule's matcher to catch the bare "progesterone" inn (3 progestogen cells the UI resolves by inn
 * alone showed link-only), which also swept up progesterone brand variants in alternatives. Every
 * preferred-agent cell now prices by inn-only lookup -- the exact path ResultCard/PrescribeOptions
 * use.
 * Raised 509 → 541 on 2026-07-09 (code-review fix, same session): the metformin rule was catching
 * ~32 multi-ingredient combo names (Synjardy/Xigduo/Trijardy/glipizide-metformin/...) and pricing
 * them as cheap plain metformin ($29.63) -- badly wrong for $300-600 brand combos. Added a combo
 * negative-lookahead so those fall through to the SGLT2 rules (reasonable proxy) or the no-price
 * fallback instead. Every combo dropped here was an *alternatives*-list name, never a preferred
 * agent, so all 510 preferred-agent cells still price. Correctness raise (we stopped mispricing),
 * not a coverage regression -- same category as the MD paRequired→alternatives raises above.
 * Raised 541 → 575 on 2026-07-09 (Codex PR review, same session): same combo/form-mismatch class
 * caught in two more matchers -- (1) the broadened progesterone rule was pricing non-oral forms
 * (Crinone vaginal gel, vaginal suppository, Endometrin insert, injection oil) and the Bijuva
 * estradiol/progesterone combo as the 100mg oral capsule; (2) the glargine rule matched the Soliqua
 * glargine-lixisenatide fixed-dose combo and priced it as Lantus $35. Both now excluded via negative
 * lookahead so they fall through instead of showing a confident wrong price. Again all
 * preferred-agent cells still price; the raise is dropped alternatives-list mispricings.
 * Lowered 575 → 362 on 2026-07-16: added rules for the ~19 "second-tier" oral NSAID molecules
 * (celecoxib, diclofenac potassium/sodium-ER/topical/misoprostol-combo, etodolac, flurbiprofen,
 * indomethacin, ketoprofen/ketoprofen-ER, ketorolac, meclofenamate, mefenamic acid, nabumetone,
 * oxaprozin, piroxicam, sulindac, diflunisal, tolmetin, salsalate, aspirin) that had zero
 * cash-link rule at all -- referenced under ~200 different verbatim phrasings across the 5 NSAID
 * guides (one per source PDF's own wording for the same drug), the same "new guide surfaces a new
 * long tail" pattern as every raise above, just discovered via a user UAT screenshot instead of a
 * new-guide merge. Cost Plus prices are real (captured 2026-07-16); GoodRx prices are mostly
 * still missing -- GoodRx served a real "Press & Hold" bot-check CAPTCHA to this session after one
 * successful lookup, a harder block than the usual plain-fetch 403 this project has seen before.
 * Revisit to fill in GoodRx once accessible; meclofenamate/salsalate/immediate-release-ketoprofen
 * are confirmed not carried by Cost Plus (not a research gap).
 * Lowered 362 → 76 the same day, continuing the same UAT sweep across ACE inhibitors (captopril,
 * fosinopril, moexipril, perindopril, quinapril, trandolapril, fosinopril-HCTZ, trandolapril-
 * verapamil, sacubitril/valsartan), inhalers (Anoro, Perforomist, terbutaline, montelukast,
 * mometasone/Nasonex, flunisolide, Breyna, bare "fluticasone" phrasings; Striverdi/Bevespi/Seebri/
 * Duaklir/Trelegy/Breztri/Serevent/metaproterenol/epinephrine confirmed not carried), diabetes
 * (exenatide, glipizide/glyburide/glimepiride/pioglitazone + their metformin/glimepiride combos,
 * sitagliptin + Janumet, Xigduo XR, the entire insulin-brand family confirmed not carried by Cost
 * Plus -- NovoLog/Humulin/Novolin/Fiasp/Levemir/Lyumjev/Soliqua/Merilog, matching this file's
 * existing "Cost Plus doesn't carry insulins" finding -- plus Mounjaro/tirzepatide, Invokana/
 * canagliflozin, Synjardy/Trijardy/Glyxambi, alogliptin-metformin, saxagliptin-metformin all
 * confirmed not carried), and menopause-HT (Prempro, Premphase, Duavee, megestrol). Also fixed 3
 * regex precedence bugs that silently required a generic name to co-occur with a brand name
 * (bare "DIVIGEL"/"ESTROGEL"/"ELESTRIN", "ALORA", "MENOSTAR" without "estradiol" alongside them
 * fell through), a bare "IBU" abbreviation, and a bare "Glucophage" brand mention. The remaining
 * 76 were entirely menopause-HT and almost entirely confirmed not carried by Cost Plus (Femring,
 * Bijuva, Crinone, Depo-Estradiol, Osphena, Endometrin, injectable/vaginal progesterone, estradiol
 * valerate IM).
 * Lowered 76 → 0 the same day: confirmed by direct search that every remaining name (Evamist,
 * Depo-Estradiol, Crinone, Femring, Endometrin, injectable/vaginal progesterone, Intrarosa,
 * Osphena, Menest/Estratest/EEMT/Covaryx, Angeliq, Bijuva, Prefest, Estring, estradiol valerate
 * IM, estropipate) is genuinely not carried by Cost Plus -- gave each its own explicit rule
 * (GoodRx slug set, no price yet) instead of leaving them to the fallback slug guesser. Also
 * closed real gaps found along the way: Abigale/Gallifrey/Zafemy are branded generics of the same
 * estradiol/norethindrone acetate combo as Activella (added to that existing rule, same real
 * price); "norethindrone 5 mg tablet" is the acetate-salt strength without the word "acetate" in
 * the source phrasing (broadened the existing norethindrone-acetate rule); Premarin's rule only
 * matched "conjugated estrogen" in that literal word order, so "estrogens conjugated" (reversed --
 * used by several sources) fell through entirely, AND Cost Plus does carry Premarin (the old
 * rule's "doesn't carry it" comment was wrong for the 0.3mg tablet, only correct for the 0.625mg
 * strength the existing GoodRx rule cited).
 * **Every covered drug name in the live formulary now has an explicit cash-link rule** (0
 * unmatched, down from 575 this morning). Not every rule has a captured price yet: GoodRx is
 * still pending for ~380+ molecules priced only via Cost Plus this session (a real, harder
 * "Press & Hold" bot-check blocked repeated attempts, see the note above) -- fill those in a
 * future session once GoodRx access is reliable again, not by guessing. ~314 names are
 * confirmed-not-carried-by-either-vendor link-only by design (brand insulins, brand GLP-1s, most
 * of the menopause-HT long tail) and won't get a price without a 3rd vendor.
 * 2026-07-18: +33 for the new `ny-ssris` guide (sertraline/citalopram/escitalopram/fluoxetine/
 * paroxetine/fluvoxamine name variants across 5 payers) -- a scheduled/headless run has no human
 * to clear GoodRx's "Press & Hold" bot-check, so no cash-link rules were added this session (see
 * backlog.md). All 33 are cheap, long-generic SSRIs a future browser session should price
 * quickly, same pattern as the diabetes/NSAID gap closure.
 * 2026-07-21: +27 for `ma-ssris` (60 total) -- same 6 SSRI molecules, more free-text alternative-
 * name variants per payer. The SSRI expansion to MD/VA/IL will add more variants of these same
 * molecules; deferred to one consolidated cash-link-rule pass (backlog.md) rather than guessing
 * mid-expansion, since the same 6 molecule names recur across every state.
 * 2026-07-21 (cont.): +42 for `md-ssris` (102 total), same reason.
 * 2026-07-21 (cont.): +35 for `va-ssris` (137 total), same reason.
 * 2026-07-21 (cont.): +57 for `il-ssris` (194 total), same reason. SSRI expansion (ny/ma/md/va/il)
 * now complete; a future browser session should add ~6 broad regex cash-link rules (one per
 * molecule: sertraline/citalopram/escitalopram/fluoxetine/paroxetine/fluvoxamine) to collapse
 * most of this 194 in one pass, same as the metformin/lisinopril-family rules already do for
 * their molecules -- see backlog.md.
 * 2026-07-21 (cont.): +33 for `ny-osteoporosis` (227 total) -- first osteoporosis guide, new
 * generics (alendronate/risedronate/ibandronate/zoledronic acid/denosumab/teriparatide/
 * abaloparatide/romosozumab/raloxifene) and their brand/biosimilar variants, same headless-run
 * GoodRx bot-block as every other scheduled gather. Deferred to the same future consolidated
 * cash-link-rule pass as the SSRI gap above.
 * 2026-07-21 (cont.): +30 for `ma-osteoporosis` (257 total), same reason -- more free-text
 * alternative-name variants of the same osteoporosis molecules across MassHealth/BCBSMA/Tufts/
 * Harvard Pilgrim/MGB.
 * 2026-07-21 (cont.): +35 for `md-osteoporosis` (292 total), same reason -- 8 payers' worth of
 * denosumab-biosimilar and teriparatide/abaloparatide/romosozumab name variants.
 * 2026-07-21 (cont.): +35 for `va-osteoporosis` (327 total), same reason -- 8 more payers'
 * worth of biosimilar/brand name variants (Bildyos, Bilprevda, Jubbonti, Stoboclo, Conexxence,
 * Enoby, Bosaya, Ospomyv).
 * 2026-07-22: +12 for `il-osteoporosis` (339 total) -- 8th and final osteoporosis-guide payer
 * roster (il-medicaid/aetna-better-health-il/bcbs-community-il/countycare/meridian/molina-il/
 * bcbs-illinois-commercial/wellcare-value-script), same headless-run GoodRx bot-block. Completes
 * osteoporosis's 5-state footprint (matching SSRIs). Deferred to the same future consolidated
 * cash-link-rule pass as the SSRI gap above.
 * 2026-07-23: +12 for `al-ssris` (351 total) -- first new-state guide (Alabama), 3 payers
 * (al-medicaid/bcbs-al-commercial/bcbs-al-medicare), headless run so GoodRx/Cost Plus stayed
 * bot-blocked same as every prior scheduled-run gather.
 * 2026-07-25: +10 for AL's remaining 6 topics (al-inhalers/al-menopause/al-ace/al-diabetes/
 * al-nsaids/al-osteoporosis, 361 total) -- same 3-payer AL roster, same headless-run GoodRx/Cost
 * Plus block. Osteoporosis's bisphosphonate/denosumab/teriparatide brand-name variants account for
 * the jump; the other 5 AL topics' drug names mostly matched existing molecule-family regex rules.
 * 2026-07-26: +16 for `pa-ssris` (377 total) -- first Pennsylvania guide (proof guide for the
 * PA new-state expansion), 3 payers (pa-medicaid/ibx-commercial/highmark-bcbs), headless run so
 * GoodRx/Cost Plus stayed bot-blocked same as every prior scheduled-run gather.
 * Lowered 377 → 155 on 2026-07-29: a real browser session was available this scheduled run (rare
 * for a headless/scheduled invocation -- GoodRx wasn't bot-blocked at the start of the session).
 * Added the 6 broad SSRI molecule rules flagged as future work in the 2026-07-21 note above
 * (sertraline/citalopram/escitalopram/fluoxetine/paroxetine/fluvoxamine), which collapsed every
 * SSRI name variant across all 7 shipped SSRI guides (NY/MA/MD/VA/IL/AL/PA) in one pass -- the
 * same molecule-family-regex leverage the metformin/lisinopril rules already have. GoodRx served
 * a "Press & Hold" bot-check partway through (paroxetine/fluvoxamine came back Cost-Plus-only);
 * osteoporosis's molecule families (bisphosphonates/denosumab/teriparatide/raloxifene, flagged in
 * the same 2026-07-21 note) remain unpriced -- a good target for the next session with browser
 * access.
 * Lowered 155 → 129 on 2026-07-30: another real browser session was available. Added alendronate
 * (oral-bisphosphonate) and raloxifene (serm) -- the two osteoporosis preferred-agent molecules
 * Cost Plus actually carries (checked its bone-health category directly: no listing for zoledronic
 * acid/Reclast, denosumab/Prolia, teriparatide/Forteo, or abaloparatide/Tymlos -- specialty
 * infusions/injectables, not stocked). GoodRx then hit a session-wide "Access to this page has been
 * denied" block (not per-page, like the intermittent "Press & Hold" check -- every subsequent
 * lookup failed) before those 4 specialty-injectable molecules could even attempt a GoodRx-only
 * capture -- logged to backlog.md as the remaining osteoporosis cash-price gap.
 * Lowered 129 → 90 on 2026-08-02: another real browser session was available, no vendor block at
 * the start. Added denosumab/Prolia (rankl-inhibitor) -- GoodRx's bare `prolia` slug landed on the
 * exact right product by default (1 syringe, 60 mg/mL, osteoporosis strength), unlike Reclast (see
 * next). GoodRx then hit the same session-wide "Access to this page has been denied" block as
 * 2026-07-30, this time after only 2 lookups: (1) Prolia (captured, correct strength) and (2)
 * zoledronic acid/Reclast, which the bare slug defaulted to the WRONG product (4mg/5mL Zometa
 * oncology-dosing vial, not the 5mg/100mL Reclast once-yearly osteoporosis infusion -- different
 * drug/price in practice) -- that wrong-strength price was discarded, not shipped. Teriparatide/
 * Forteo and abaloparatide/Tymlos were never reached before the block. Remaining gap: zoledronic
 * acid/Reclast (needs the Edit-flow or a correct dosage param, not the bare slug -- see
 * backlog.md), teriparatide/Forteo, abaloparatide/Tymlos.
 * Lowered 90 → 78 on 2026-08-04: GoodRx was session-wide blocked from the first lookup (no grace
 * period at all this time), but a routine re-check of Cost Plus Drugs' catalog (last checked
 * 2026-07-30) found it had added teriparatide/Forteo/Bonsity since then -- a real catalog change,
 * not a missed search. Cost-Plus-only rule added (see below), same shape as the paroxetine/
 * fluvoxamine SSRI rules. Remaining gap: zoledronic acid/Reclast, abaloparatide/Tymlos -- neither
 * is Cost-Plus-carried (re-confirmed 2026-08-04) and GoodRx access is still needed for both.
 * Raised 78 → 90 on 2026-08-05: merging PA's remaining 20 classes (inhalers/ace/diabetes/
 * menopause/nsaids/osteoporosis) introduced 3 osteoporosis molecule families never seen in any
 * prior guide's alternatives lists -- risedronate (Actonel/Atelvia), ibandronate (Boniva), and
 * pamidronate (IV) -- none had an explicit cash-link rule yet (only alendronate/zoledronic
 * acid/denosumab/teriparatide/raloxifene do). Also added a handful of one-off new names:
 * abaloparatide/Tymlos and romosozumab/Evenity (already-known gaps, now also appearing as PA
 * alternatives), VoSpire ER, Apidra/Admelog (rapid-acting insulin brand variants), and a plain
 * "Norethindrone Tablet (generic)" phrasing. Headless run, no browser access -- logged the
 * molecule-family targets to backlog.md rather than guessing prices.
 * Lowered 90 → 29 on 2026-08-05 (same day, later): fixed the "Norethindrone Tablet (generic)"
 * gap by narrowly broadening the existing norethindrone-acetate rule (this app has no
 * contraception class, so a bare "norethindrone tablet" here is always the endometrial-protection
 * acetate dose). Added real Cost Plus prices for risedronate/Actonel (30 tablets, 5mg daily-dose,
 * $31.54) and ibandronate/Boniva (dose-pack of 3, 150mg once-monthly, $8.51) -- both collapse
 * across every osteoporosis guide shipped so far, not just PA. GoodRx was session-wide "Access to
 * this page has been denied" blocked from the first lookup (5th consecutive session with this
 * exact block), so both are Cost-Plus-only this pass. The ibandronate rule excludes any name
 * mentioning iv/injection/injectable/syringe/vial -- several covered names explicitly describe IV
 * ibandronate (a real, distinct, unpriced product Cost Plus does not carry), and pricing those as
 * the cheap oral tablet would have been a route-of-administration mispricing bug, same category as
 * the Reclast/Zometa and Respimat/HandiHaler traps already documented in docs/lessons/cash-prices.md. Remaining gap,
 * all confirmed not-Cost-Plus-carried this session, GoodRx-blocked: zoledronic acid/Reclast,
 * pamidronate (IV only), abaloparatide/Tymlos, romosozumab/Evenity, etidronate disodium, VoSpire
 * ER, Apidra/Admelog (rapid-acting insulin brands), and IV-route ibandronate mentions (intentional
 * exclusion, see above).
 * 29 → 33 on 2026-08-05 (same day, later, after ca-* guides merged): closed 2 pre-existing gaps
 * that CA happened to newly exercise (a bare "Estradiol vaginal"/"estradiol (vaginal)" phrasing
 * with no "tablet"/"insert" word -- broadened the existing Yuvafem/vaginal-insert rule; a plain
 * "estradiol N mg ... tablets" phrasing lacking the word "oral" -- broadened the existing oral
 * rule). Two genuinely new, confirmed-not-Cost-Plus-carried gaps: fenoprofen (Nalfon, an NSAID)
 * and plain regular human insulin (Humulin R/Novolin R-equivalent) -- both searched directly,
 * neither returned a real product. Net: 35 raw CA-introduced unmatched names → 33 after the two
 * regex fixes.
 * 2026-08-09 (scheduled run): GoodRx access recovered mid-session after 7 consecutive sessions of
 * a hard block (started blocked, cleared after a couple of retries, then re-blocked again later in
 * the session -- confirmed intermittent, not a clean recovery). Captured 2 of the 3 remaining
 * osteoporosis specialty-injectable prices: zoledronic acid/Reclast ($81.49, correct 5mg/100mL
 * osteoporosis dose this time, not the wrong 4mg oncology dose GoodRx defaulted to on 2026-08-02 --
 * pinned with explicit params so a future session's default can't drift back) and abaloparatide/
 * Tymlos ($3,030, correct FDA-labeled 80mcg/dose pen strength). Romosozumab/Evenity and pamidronate
 * confirmed to have NO real GoodRx retail price at all (both "Physician-administered" tagged pages
 * with no pharmacy-price panel) -- not a research gap, a structural fact about how these
 * buy-and-bill-only infusions are actually dispensed; no rule added for either rather than fabricate
 * a number. Etidronate disodium never reached before GoodRx re-blocked.
 * Raised 15 → 20 on 2026-08-21 when the new `al-doac` guide shipped (3 payers, DOAC
 * anticoagulants, the cardiothoracic-prescriptions expansion's proof guide). Apixaban/Eliquis
 * and dabigatran/Pradaxa generic both got real prices (see the rules above); rivaroxaban was
 * deliberately left unpriced -- its generic is sold only at the 2.5mg antiplatelet dose on both
 * GoodRx and Cost Plus, not the 15/20mg therapeutic dose this guide's cells describe, the same
 * dose-mismatch trap already documented for Reclast/Zometa and Respimat/HandiHaler. Edoxaban/
 * Savaysa (confirmed non-formulary on all 3 AL payers) rounds out the remaining gap.
 * Raised 20 → 28 on 2026-09-07 when `ny-doac` shipped (the first DOAC scale-out state past the
 * `al-doac` proof guide). Warfarin now has a real rule (live-verified: GoodRx $29.34/CVS-anchored,
 * Cost Plus $6.62, both 30ct/10mg) closing 3 name variants ("warfarin", "warfarin sodium oral",
 * "jantoven"). The remaining 8 are all rivaroxaban/Xarelto name variants this guide's alternatives
 * introduce ("Xarelto (rivaroxaban) tablet", "XARELTO (brand rivaroxaban)", bare "rivaroxaban",
 * etc.) -- same deliberate structural gap as al-doac's rivaroxaban above (generic only sold at the
 * 2.5mg antiplatelet dose, not the 15/20mg therapeutic dose these cells describe); adding a rule
 * for brand Xarelto at the correct dose remains open (GoodRx blocked partway through the al-doac
 * session and wasn't rechecked here) -- see backlog.md.
 * Raised 28 → 33 on 2026-09-10 when `pa-doac` shipped (2nd DOAC scale-out state, reusing PA's
 * existing 3-payer roster from `pa-ace`/etc.). Apixaban, dabigatran, and warfarin all matched
 * existing rules with zero new gap. The 5 new unmatched names are all more rivaroxaban/Xarelto
 * and edoxaban/Savaysa name-string variants -- PA Medicaid's PDL has an unusual dose-split
 * pattern (brand Xarelto preferred at standard 10/15/20mg AF/VTE strengths, generic rivaroxaban
 * preferred only at the 2.5mg antiplatelet dose) that produces several new distinct strings, but
 * it's the exact same already-documented structural gap as al-doac/ny-doac (rivaroxaban's generic
 * still isn't sold at the therapeutic dose on GoodRx/Cost Plus) -- no new dead end.
 * Raised 33 → 34 on 2026-09-10 when `ca-doac` shipped (3rd DOAC scale-out state). Notably, Anthem
 * BCBS California's own formulary tier places generic rivaroxaban 20mg (the standard AF/VTE
 * therapeutic dose, not the 2.5mg antiplatelet dose) as its PREFERRED agent -- the first payer in
 * the dataset where rivaroxaban is the top pick rather than just a restricted alternative, adding
 * one new bare "rivaroxaban" name string to the gap. This raises the priority of the existing
 * rivaroxaban-dose-mismatch backlog item: if a future browser session finds a 15/20mg generic
 * rivaroxaban product on GoodRx/Cost Plus, it would now price a PREFERRED-agent cell, not just an
 * alternative. Kaiser Permanente CA prefers generic dabigatran (already priced); Medi-Cal Rx's
 * apixaban pick matched the existing rule -- both added zero new gap.
 * Raised 34 → 40 on 2026-09-17 when `ma-doac` shipped (4th DOAC scale-out state, MA). All 6 new
 * unmatched names are more rivaroxaban/Xarelto name-string variants (MassHealth's Table 58 and
 * BCBS MA's own July-2026 formulary both list several distinct rivaroxaban/Xarelto SKUs -- starter
 * pack, oral suspension, 2.5mg tablet, standard tablets) -- the exact same already-documented
 * structural gap as al-doac/ny-doac/pa-doac/ca-doac (generic rivaroxaban still isn't sold at the
 * 15/20mg therapeutic dose on GoodRx/Cost Plus), not a new dead end. Apixaban/Eliquis and
 * dabigatran/warfarin all matched the existing broad DOAC cash-link rules with zero new gap.
 * Raised 40 → 48 on 2026-09-21 when `md-doac` shipped (5th DOAC scale-out state, MD, 8 payers).
 * All 8 new unmatched names are again more rivaroxaban/Xarelto name-string variants -- the same
 * already-documented dose-mismatch structural gap. Kaiser Permanente Mid-Atlantic is notable as
 * the first payer where apixaban/Eliquis isn't covered at all (confirmed absent from its 47-page
 * formulary), so its preferred agent is bare "rivaroxaban" -- a string already in the gap since
 * ca-doac, adding zero new names. Apixaban/Eliquis, dabigatran/Pradaxa, and warfarin/Jantoven
 * across the other 7 MD payers all matched the existing broad DOAC cash-link rules.
 * Raised 48 → 54 on 2026-09-24 when `va-doac` shipped (6th DOAC scale-out state, VA, 8 payers).
 * All 6 new unmatched names are more rivaroxaban/Xarelto name-string variants (starter pack, oral
 * suspension, 2.5mg generic, standard-strength tablets across the Cardinal Care MCOs' PDLs) -- the
 * same already-documented dose-mismatch structural gap. Apixaban/Eliquis, dabigatran/Pradaxa and
 * warfarin/Jantoven matched the existing broad DOAC cash-link rules with zero new gap.
 * Raised 54 → 60 on 2026-09-24 when `il-doac` shipped (7th and last DOAC scale-out state, IL, 8
 * payers). 4 of the 6 new names are more rivaroxaban/Xarelto variants (same dose-mismatch gap);
 * the other 2 are new: CountyCare and BCBSIL list injectable enoxaparin/fondaparinux as
 * alternatives (VTE/bridging, not oral DOACs). No price captured -- headless run, no browser;
 * logged to backlog.md. Apixaban/Eliquis, dabigatran/Pradaxa and warfarin matched existing rules.
 * Raised 60 → 233 on 2026-10-21 when four NEW topics shipped for MA (`ma-adhd`, `ma-lipids`,
 * `ma-weight`, `ma-migraine`, 5 payers each): every stimulant, statin, PCSK9, weight-loss, triptan,
 * gepant and CGRP name is new to this file, so none has a cash-link rule yet. Declared here rather
 * than hidden; capturing prices for each guide's preferred agents (browser session) is queued in
 * docs/daily-burndown.md. Lower this as rules land.
 * Raised 233 → 397 the same day when the same four topics shipped for NY (`ny-adhd`, `ny-lipids`,
 * `ny-weight`, `ny-migraine`, 5 payers): each payer's own long tail of stimulant, statin, PCSK9,
 * triptan, gepant and CGRP name variants. Same declared gap, same queued fix.
 * Lowered 397 → 267 the same day: real-browser prices for atomoxetine, guanfacine ER, phentermine,
 * ezetimibe, atorvastatin, sumatriptan, methylphenidate ER/IR, lisdexamfetamine, mixed amphetamine
 * salts IR and Ubrelvy, plus link-only rules for the brand GLP-1 weight products and CGRP/PCSK9
 * injectables (GoodRx shows only copay-card offers for those). Also fixed: weight-loss
 * semaglutide/liraglutide cells were borrowing Ozempic's/Victoza's price via the shared INN.
 * Raised 267 → 293 the same day after Codex review: the methylphenidate ER/IR rules were narrowed
 * to the exact captured forms (osmotic ER tablet, plain IR tablet), so 26 other forms (capsules,
 * LA/CD/SR, suspensions, chewables, patches, branded ER products) are now honestly unpriced instead
 * of showing a tablet quote.
 * Raised 293 → 388 the same day when the four topics shipped for PA and CA (3 payers each): more
 * payer-specific long-tail names (branded ER stimulants, statin/ezetimibe combos, PCSK9/CGRP
 * variants, Medi-Cal labeler-restricted entries). Declared; price capture stays queued.
 * Raised 388 → 441 when the four topics shipped for AL (3 payers). Same declared long tail.
 * Raised 441 → 524 when the four topics shipped for MD (8 payers). Same declared long tail.
 * Raised 524 → 534 after Codex review: the lisdexamfetamine price now applies to capsules only, so
 * chewable-tablet entries are honestly unpriced.
 * Raised 534 → 645 when the four topics shipped for VA (8 payers). Same declared long tail.
 * Raised 645 → 760 when the four topics shipped for IL (8 payers). Same declared long tail.
 * 760 → 763 after Codex review: phentermine capsules no longer borrow the tablet price (+), and the
 * MD new-topic guides dropped Cigna (only its not-yet-effective 2027 list is posted) (−).
 * 763 → 721: Texas gained its 7 original topics (inhalers … DOACs) for 3 payers (+), offset by
 * new prices for amphetamine sulfate, dextroamphetamine, phendimetrazine and orlistat, and
 * link-only Qulipta/Praluent rules (−).
 * 721 → 771: the four new topics shipped for TX (3 payers).
 * 771 → 778: Codex review narrowed sumatriptan, mixed-salts IR, phendimetrazine, atorvastatin and
 * amphetamine sulfate rules to their captured tablet forms; other forms are honestly unpriced.
 * 778 → 780: atomoxetine oral solution no longer matches the capsule rule. (The new form-conflict
 * guard in priceFor() suppresses ~80 more cross-form prices but keeps their links, so it doesn't
 * change this count.)
 * 780 → 802: District of Columbia added (12 guides; DC Medicaid and AmeriHealth Caritas DC are new
 * documents, CareFirst and Kaiser Mid-Atlantic reuse the MD records).
 * 1573 → 1925: New York's 11 newer topics (5 payers × 28 classes; the alternatives long tail of
 * antipsychotics, antidepressants, biologics, HIV and blood-pressure drugs is mostly unpriced).
 * 1925 → 2141: California's 11 newer topics (3 payers × 28 classes). NY/CA pick names now carry
 * their form ("Tacrolimus ointment", "Bupropion HCl XL") so they reach the existing priced rules.
 * 2141 → 2422: Texas's 11 newer topics (3 payers × 28 classes; Humana PDP is a national list).
 * 2422 → 2556: Florida's 11 newer topics (4 payers × 28 classes; UHC and Humana reused).
 * 2556 → 2804: Pennsylvania's 11 newer topics (3 payers × 28 classes; Highmark lists run long).
 * 2804 → 3385: Illinois's 11 newer topics (8 payers × 28 classes; five Medicaid MCO lists).
 * 3385 → 3515: Ohio's 11 newer topics (4 payers × 28 classes; UHC and Humana reused).
 * 3515 → 3618: Georgia's 11 newer topics (5 payers × 28 classes; UHC and Humana reused).
 * 3618 → 3489: 8 Cost Plus-only rules from the vendor's price-list API (scripts/costplus.mjs).
 * 3489 → 3664: North Carolina's 11 newer topics (4 payers × 28 classes; UHC and Humana reused).
 * 3664 → 3610: Cost Plus rules for oral generic olanzapine and pravastatin (brand Zyprexa stays unpriced); 43 topical picks named with their form.
 * 3610 → 3743: Michigan's 11 newer topics (4 payers × 28 classes; UHC and Humana reused).
 * 3743 → 3831: Virginia's 11 newer topics (8 payers × 28 classes; MCOs copy the DMAS PDL records).
 * 3831 → 3937: Washington's 11 newer topics (4 payers × 28 classes; UHC and Humana reused).
 * 3937 → 4085: Tennessee's 11 newer topics (4 payers × 28 classes; UHC and Humana reused).
 * 4085 → 4303: Maryland's 11 newer topics (7 payers × 28 classes; UHC reused, Priority Partners copies the PDL).
 * 4303 → 4443: Alabama's 11 newer topics (3 payers × 28 classes).
 * 4443 → 4504: DC's 11 newer topics (4 payers × 28 classes; CareFirst and Kaiser reuse the MD records).
 * 4504 → 4549 (2026-11-03): Kentucky, all 23 topics (4 payers × 61 classes; UHC and Humana reused).
 * 4549 → 4780 (2026-11-06): Kentucky's 6 common-drug topics (4 payers × 17 classes). Every pick is
 *   priced; the 231 new names are alternatives and brand-only products.
 * 4780 → 4826 (2026-11-07): the Atelvia rule matched any "delayed-release" text, so DR naproxen,
 *   fluoxetine 90 mg weekly, diclofenac, PPIs and DR antibiotics showed Atelvia's price; those names
 *   are now honestly unpriced (Codex review, PR #32).
 * 6620 → 6593 (2026-11-22): Dovato's GoodRx price (and catalog growth since the last tightening).
 * 6593 → 6718 (2026-11-23): Alabama's six common-drug guides merged with main's Aetna Virginia data.
 */

/** A snapshot cash price. Not live — see pricesCapturedAt. Deep-link (goodRxUrl/costPlusUrl) stays
 * the primary, current source; this is "as of" context only (docs/lessons/cash-prices.md: capture dates, don't bake
 * volatile numbers as fact). */
export interface PricePoint {
  price: number
  /** What the price is for, e.g. "1 inhaler", "30 tablets" — vendors quote different pack sizes. */
  quantity: string
  /** ISO date this price was read, when it differs from the rule's pricesCapturedAt (Cost Plus
   * prices come from the vendor's price-list API snapshot, refreshed by scripts/costplus.mjs). */
  capturedAt?: string
}

// Cost Plus Drugs' own price list, keyed by lower-case product path: each rule's price at its own
// quantity label, stock, and paths the vendor no longer lists. Regenerate with
// `node scripts/costplus.mjs --write`.
type CostPlusSnapshotEntry = {
  price?: number | null
  inStock?: boolean
  delisted?: boolean
  /** The same product at other strengths, priced for the same count, keyed like "60mg". */
  variants?: Record<string, { path: string; price: number | null; quantity?: string }>
}
const COST_PLUS: { fetchedAt: string; paths: Record<string, CostPlusSnapshotEntry> } = costPlusSnapshot

export interface CashLinkRule {
  matches: RegExp
  goodRxSlug: string
  /** The brand whose OWN product this rule prices or links to. Set only when the captured price is
   * the brand's (or the rule is a link-only brand page); every other price here is a generic's. A
   * brand-over-generic pick reads cash from such a rule or shows a brand link with no price. */
  brand?: RegExp
  /** Captured product form when the quantity label omits it. */
  capturedForm?: 'vaginal' | 'sublingual' | 'odt' | 'chewable'
  /** Equivalent labeled mass spellings, scoped to this captured product. */
  strengthAliases?: Record<string, string>
  /** Query string (no leading ?) that pins the GoodRx page to this rule's exact dosage, when the
   * plain slug page defaults to a different strength/form. Keeps the link and goodRxPrice consistent. */
  goodRxParams?: string
  costPlusPath?: string
  /** Standard (no-membership) GoodRx coupon price. Omitted when the vendor's page defaults to a
   * different strength/form than this rule and no exact-match page could be found. */
  goodRxPrice?: PricePoint
  /** Cost Plus Drugs "price with us". Omitted when out of stock or unavailable at capture time. */
  costPlusPrice?: PricePoint
  /** GoodRx prices at other strengths, keyed like "10mg", each with its own pinned page path
   * (slug + query). A pick at one of these strengths gets that price and link, not the rule's.
   * Combination keys name the pair ("1mg/0.5mg"). */
  goodRxVariants?: Record<string, PricePoint & { path: string }>
  /** Cost Plus products at other strengths that scripts/costplus.mjs can't pair up on its own
   * (combinations, other pack sizes). Keyed like goodRxVariants; the quantity label must name a
   * count the catalog entry bills by ("60 doses", "60 mL"). costplus.mjs prices each one. */
  costPlusVariants?: Record<string, { path: string; quantity: string }>
  /** ISO date both prices above were read directly off the vendor page (real browser session,
   * not a secondary aggregator). */
  pricesCapturedAt?: string
  /** One line of context read off the same vendor page at the same time (pharmacy range, retail
   * price, generic/Cost Plus availability). */
  cashNote?: string
}

export const CASH_LINK_RULES: readonly CashLinkRule[] = [
  // ---- MA next-11 topics (added 2026-10-22): Cost Plus via browser; GoodRx blocked after one
  // read, then re-captured through Chrome (2026-10-22). Each rule is narrowed to the captured form. ----
  {
    // Immediate-release tablets only (Seroquel XR / quetiapine ER are priced differently).
    matches: /^(?!\s*seroquel)(?!.*\bbrand\b)(?!.*(\b(ER|XR|extended)\b|zyprexa|risperdal|abilify)).*(quetiapine)/i,
    goodRxSlug: 'quetiapine',
    goodRxParams: 'label_override=quetiapine&form=tablet&dosage=25mg&quantity=30',
    goodRxPrice: { price: 29.02, quantity: '30 tablets, 25mg' },
    costPlusPath: 'QuetiapineFumarate-25mg-Tablet',
    costPlusPrice: { price: 5.34, quantity: '30 tablets, 25mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*abilify)(?!.*\bbrand\b)(?!.*(maintena|asimtufii|aristada|lauroxil|inject|solution|odt|disintegrat|mycite|seroquel|zyprexa|risperdal)).*(aripiprazole)/i,
    goodRxSlug: 'aripiprazole',
    goodRxParams: 'label_override=aripiprazole&form=tablet&dosage=5mg&quantity=30',
    goodRxPrice: { price: 17.26, quantity: '30 tablets, 5mg' },
    goodRxVariants: { '10mg': { price: 30.36, quantity: '30 tablets, 10mg', path: 'aripiprazole?label_override=aripiprazole&form=tablet&dosage=10mg&quantity=30', capturedAt: '2026-11-04' } },
    costPlusPath: 'aripiprazole-5mg-tablet',
    costPlusPrice: { price: 6.93, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*risperdal)(?!.*\bbrand\b)(?!.*(consta|microsphere|perseris|uzedy|rykindo|inject|intramuscular|subcutaneous|vial|long-acting|solution|odt|disintegrat|extended|seroquel|zyprexa|abilify)).*(risperidone)/i,
    goodRxSlug: 'risperidone',
    goodRxParams: 'label_override=risperidone&form=tablet&dosage=1mg&quantity=60',
    goodRxPrice: { price: 29.9, quantity: '60 tablets, 1mg' },
    costPlusPath: 'Risperidone-1mg-Tablet',
    costPlusPrice: { price: 6.52, quantity: '60 tablets, 1mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*cymbalta)(?!.*\bbrand\b)(?!.*drizalma).*(duloxetine)/i,
    goodRxSlug: 'duloxetine',
    goodRxParams: 'label_override=duloxetine&form=capsule&dosage=30mg&quantity=30',
    goodRxPrice: { price: 30.36, quantity: '30 capsules, 30mg' },
    costPlusPath: 'duloxetinedelayedreleasedr-30mg-capsule',
    costPlusPrice: { price: 5.9, quantity: '30 capsules, 30mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    // ER capsules only; venlafaxine ER tablets are a different, costlier product.
    matches: /^(?!\s*effexor)(?!.*\bbrand\b)(?!.*(tablet|desvenlafaxine|pristiq)).*(\bvenlafaxine.*(\bER\b|extended|\bXR\b))/i,
    goodRxSlug: 'venlafaxine-er',
    goodRxParams: 'label_override=venlafaxine-er&form=capsule&dosage=75mg&quantity=30',
    goodRxPrice: { price: 29.81, quantity: '30 capsules, 75mg ER' },
        costPlusPath: 'venlafaxineextendedreleaseer-75mg-capsule',
    costPlusPrice: { price: 6.0, quantity: '30 capsules, 75mg ER' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*wellbutrin)(?!.*\bbrand\b)(?!.*(forfivo|aplenzin|450)).*(bupropion.*\bXL\b|bupropion.*extended-release \(XL)/i,
    goodRxSlug: 'bupropion-xl',
    goodRxParams: 'label_override=bupropion-xl&form=tablet&dosage=150mg&quantity=30',
    goodRxPrice: { price: 29.81, quantity: '30 tablets, 150mg XL' },
    costPlusPath: 'bupropionxl-150mg-tablet',
    costPlusPrice: { price: 6.0, quantity: '30 tablets, 150mg XL' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*wellbutrin)(?!.*\bbrand\b).*bupropion.*\bSR\b/i,
    goodRxSlug: 'bupropion-sr',
    goodRxParams: 'label_override=bupropion-sr&form=tablet&dosage=150mg&quantity=60',
    goodRxPrice: { price: 31.02, quantity: '60 tablets, 150mg SR' },
    costPlusPath: 'BupropionHCLSustainedReleaseSR-150mg-Tablet',
    costPlusPrice: { price: 6.86, quantity: '60 tablets, 150mg SR' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*remeron)(?!.*\bbrand\b)(?!.*(odt|disintegrat|soltab)).*(mirtazapine)/i,
    goodRxSlug: 'mirtazapine',
    goodRxParams: 'label_override=mirtazapine&form=tablet&dosage=15mg&quantity=30',
    goodRxPrice: { price: 27.06, quantity: '30 tablets, 15mg' },
    costPlusPath: 'mirtazapine-15mg-tablet',
    costPlusPrice: { price: 5.8, quantity: '30 tablets, 15mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*desyrel)(?!.*\bbrand\b).*trazodone/i,
    goodRxSlug: 'trazodone',
    goodRxParams: 'label_override=trazodone&form=tablet&dosage=50mg&quantity=30',
    goodRxPrice: { price: 13.91, quantity: '30 tablets, 50mg' },
    costPlusPath: 'trazodone-50mg-tablet',
    costPlusPrice: { price: 5.45, quantity: '30 tablets, 50mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    // Cream only (ointment, dental paste, injection and nasal forms differ).
    matches: /^(?!\s*kenalog)(?!.*\bbrand\b).*triamcinolone.*cream/i,
    goodRxSlug: 'triamcinolone',
    goodRxParams: 'label_override=triamcinolone&form=tube-of-cream&dosage=30g-of-0.1&quantity=1',
    goodRxPrice: { price: 29.45, quantity: '1 tube, 30g of 0.1% cream' },
        costPlusPath: 'triamcinolone-acetonide-0_1-tube-of-cream-30g',
    costPlusPrice: { price: 6.72, quantity: '30 g tube, 0.1% cream' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*protopic)(?!.*\bbrand\b)(?!.*(capsule|oral|envarsus|astagraf|granule)).*(tacrolimus.*(ointment|topical))/i,
    goodRxSlug: 'tacrolimus',
    costPlusPath: 'tacrolimus-0_1-ointment-30g',
    costPlusPrice: { price: 23.06, quantity: '30 g tube, 0.1% ointment' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /clindamycin.*benzoyl|benzoyl.*clindamycin/i,
    goodRxSlug: 'clindamycin-benzoyl-peroxide',
    costPlusPath: 'clindamycin-phosphate-benzoyl-peroxide-1_2-5-gel',
    costPlusPrice: { price: 14.41, quantity: '45 g, 1.2%/5% gel', capturedAt: '2026-12-07' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*flexeril)(?!.*\bbrand\b)(?!.*(\bER\b|amrix|extended)).*cyclobenzaprine/i,
    goodRxSlug: 'cyclobenzaprine',
    goodRxParams: 'label_override=cyclobenzaprine&form=tablet&dosage=5mg&quantity=30',
    goodRxPrice: { price: 10.18, quantity: '30 tablets, 5mg' },
    costPlusPath: 'cyclobenzaprine-5mg-tablet',
    costPlusPrice: { price: 5.34, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*lioresal)(?!.*\bbrand\b)(?!.*(intrathecal|inject|solution|suspension|ozobax|fleqsuvy|lyvispah|granule)).*baclofen/i,
    goodRxSlug: 'baclofen',
    goodRxParams: 'label_override=baclofen&form=tablet&dosage=5mg&quantity=90',
    goodRxPrice: { price: 31.16, quantity: '90 tablets, 5mg' },
    costPlusPath: 'baclofen-5mg-tablet',
    costPlusPrice: { price: 5.79, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*ditropan)(?!.*\bbrand\b)(?!.*(patch|gel|transdermal)).*(oxybutynin.*(\bER\b|extended))/i,
    goodRxSlug: 'oxybutynin-er',
    goodRxParams: 'label_override=oxybutynin-er&form=tablet&dosage=10mg&quantity=30',
    goodRxPrice: { price: 29.81, quantity: '30 tablets, 10mg ER' },
    goodRxVariants: { '5mg': { price: 29.81, quantity: '30 tablets, 5mg ER', path: 'oxybutynin-er?label_override=oxybutynin-er&form=tablet&dosage=5mg&quantity=30', capturedAt: '2026-11-04' } },
    costPlusPath: 'oxybutyninextendedreleaseer-10mg-tablet',
    costPlusPrice: { price: 6.14, quantity: '30 tablets, 10mg ER' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*vesicare)(?!.*\bbrand\b)(?!.*(suspension|vesicare ls)).*(solifenacin)/i,
    goodRxSlug: 'solifenacin',
    goodRxParams: 'label_override=solifenacin&form=tablet&dosage=5mg&quantity=30',
    goodRxPrice: { price: 29.86, quantity: '30 tablets, 5mg' },
    costPlusPath: 'solifenacinsuccinate-5mg-tablet',
    costPlusPrice: { price: 6.07, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*myrbetriq)(?!.*\bbrand\b)(?!.*(granule|suspension)).*(mirabegron)/i,
    goodRxSlug: 'mirabegron',
    goodRxParams: 'label_override=mirabegron&form=tablet&dosage=25mg&quantity=30',
    goodRxPrice: { price: 121.1, quantity: '30 tablets, 25mg ER' },
    costPlusPath: 'mirabegron-er-25-mg-tablet-extended-release-24-hour',
    costPlusPrice: { price: 189, quantity: '30 tablets, 25mg ER', capturedAt: '2026-11-30' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*cozaar)(?!.*\bbrand\b)(?!.*(hydrochlorothiazide|hctz)).*(losartan)/i,
    goodRxSlug: 'losartan',
    goodRxParams: 'label_override=losartan&form=tablet&dosage=50mg&quantity=30',
    goodRxPrice: { price: 14.36, quantity: '30 tablets, 50mg' },
    costPlusPath: 'losartan-50mg-tablet',
    costPlusPrice: { price: 5.52, quantity: '30 tablets, 50mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    // Single-agent amlodipine only; the many amlodipine combination pills are different products.
    matches: /^(?!\s*norvasc)(?!.*\bbrand\b)(?!.*(benazepril|valsartan|olmesartan|telmisartan|atorvastatin|perindopril|celecoxib|lotrel|exforge|azor|twynsta|caduet|norliqva|katerzia|suspension|solution|levamlodipine|conjupri)).*(\bamlodipine)/i,
    goodRxSlug: 'amlodipine',
    goodRxParams: 'label_override=amlodipine&form=tablet&dosage=5mg&quantity=30',
    goodRxPrice: { price: 14.31, quantity: '30 tablets, 5mg' },
        costPlusPath: 'amlodipine-5mg-tablet',
    costPlusPrice: { price: 5.21, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*toprol)(?!.*\bbrand\b)(?!.*(hydrochlorothiazide|hctz)).*(metoprolol succinate|\btoprol)/i,
    goodRxSlug: 'metoprolol-succinate-er',
    goodRxParams: 'label_override=metoprolol-succinate-er&form=tablet&dosage=50mg&quantity=30',
    goodRxPrice: { price: 29.45, quantity: '30 tablets, 50mg ER' },
    goodRxVariants: { '25mg': { price: 14.39, quantity: '30 tablets, 25mg ER', path: 'metoprolol-er?label_override=metoprolol-succinate-er&form=tablet&dosage=25mg&quantity=30', capturedAt: '2026-11-04' } },
    costPlusPath: 'metoprololextendedreleaseer-50mg-tablet',
    costPlusPrice: { price: 5.52, quantity: '30 tablets, 50mg ER' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*lopressor)(?!.*\bbrand\b)(?!.*(hydrochlorothiazide|hctz|inject)).*(metoprolol tartrate)/i,
    goodRxSlug: 'metoprolol',
    goodRxParams: 'label_override=metoprolol-tartrate&form=tablet&dosage=25mg&quantity=60',
    goodRxPrice: { price: 29.43, quantity: '60 tablets, 25mg' },
    goodRxVariants: { '50mg': { price: 29.43, quantity: '60 tablets, 50mg', path: 'metoprolol?label_override=metoprolol-tartrate&form=tablet&dosage=50mg&quantity=60', capturedAt: '2026-11-04' } },
    costPlusPath: 'metoprolol-tartrate-25mg-tablet',
    costPlusPrice: { price: 5.56, quantity: '60 tablets, 25mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    // Single-agent HCTZ only; combinations are listed with their other component.
    matches: /^(?!\s*microzide)(?!.*\bbrand\b)(?!.*(lisinopril|losartan|valsartan|triamterene|olmesartan|irbesartan|telmisartan|candesartan|metoprolol|bisoprolol|spironolactone|amiloride|benazepril|enalapril|quinapril|fosinopril|captopril|moexipril|lisinopril|lotensin|vaseretic|accuretic|zestoretic|uniretic)).*\b(hydrochlorothiazide|HCTZ)\b/i,
    goodRxSlug: 'hydrochlorothiazide',
    goodRxParams: 'label_override=hydrochlorothiazide&form=tablet&dosage=25mg&quantity=30',
    goodRxPrice: { price: 23.42, quantity: '30 tablets, 25mg' },
        costPlusPath: 'hydrochlorothiazide-25mg-tablet',
    costPlusPrice: { price: 5.24, quantity: '30 tablets, 25mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*truvada)(?!.*\bbrand\b)(?!.*(efavirenz|rilpivirine|elvitegravir|doravirine|alafenamide|bictegravir)).*(emtricitabine.*tenofovir disoproxil)/i,
    goodRxSlug: 'emtricitabine-tenofovir',
    goodRxParams: 'label_override=emtricitabine-tenofovir&form=tablet&dosage=200mg-300mg&quantity=30',
    goodRxPrice: { price: 42.29, quantity: '30 tablets, 200/300mg' },
    costPlusPath: 'emtricitabine-tenofovir-df-200mg-300mg-bottle-of-tablets',
    costPlusPrice: { price: 13.99, quantity: '30 tablets, 200/300mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*atripla)(?!.*\bbrand\b).*efavirenz.*emtricitabine/i,
    goodRxSlug: 'efavirenz-emtricitabine-tenofovir',
    goodRxParams: 'label_override=efavirenz-emtricitabine-tenofovir&form=tablet&dosage=600mg-200mg-300mg&quantity=30',
    goodRxPrice: { price: 42.29, quantity: '30 tablets, 600/200/300mg' },
    costPlusPath: 'efavirenz-emtricitab-tenofo-df-600-200-300mg-bottle-of-tablets-30-atripla',
    costPlusPrice: { price: 16.4, quantity: '30 tablets, 600/200/300mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    // Generic tofacitinib 5mg, priced from Cost Plus's own price list (scripts/costplus.mjs).
    matches: /^(?!.*(\bXR\b|extended|solution)).*(tofacitinib|xeljanz)/i,
    goodRxSlug: 'xeljanz',
    costPlusPath: 'tofacitinib-citrate-5mg-bottle-of-60-tablets-60',
    costPlusPrice: { price: 25.08, quantity: '60 tablets, 5mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*ambien)(?!.*\bbrand\b)(?!.*(\bER\b|\bCR\b|extended|\bSL\b|sublingual|edluar)).*(zolpidem)/i,
    goodRxSlug: 'zolpidem',
    goodRxParams: 'label_override=zolpidem&form=tablet&dosage=5mg&quantity=30',
    goodRxPrice: { price: 29.45, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*xanax)(?!.*\bbrand\b)(?!.*(\bER\b|\bXR\b|extended|odt|disintegrat)).*(alprazolam)/i,
    goodRxSlug: 'alprazolam',
    goodRxParams: 'label_override=alprazolam&form=tablet&dosage=0.5mg&quantity=60',
    goodRxPrice: { price: 19.17, quantity: '60 tablets, 0.5mg' },
    goodRxVariants: { '0.25mg': { price: 29.9, quantity: '60 tablets, 0.25mg', path: 'alprazolam?label_override=alprazolam&form=tablet&dosage=0.25mg&quantity=60', capturedAt: '2026-11-04' } },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*ativan)(?!.*\bbrand\b)(?!.*(inject|solution|\bER\b|extended|loreev)).*(lorazepam)/i,
    goodRxSlug: 'lorazepam',
    goodRxParams: 'label_override=lorazepam&form=tablet&dosage=0.5mg&quantity=60',
    goodRxPrice: { price: 27.5, quantity: '60 tablets, 0.5mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*norco)(?!.*\bbrand\b)(?!.*(ibuprofen|homatropine|chlorphen|guaifenesin|benzhydrocodone|apadaz|\bER\b|extended|2\.5|7\.5|10\s?\/|10 ?mg)).*(\bhydrocodone.*acetaminophen)/i,
    goodRxSlug: 'hydrocodone-acetaminophen',
    goodRxParams: 'label_override=hydrocodone-acetaminophen&form=tablet&dosage=5mg-325mg&quantity=20',
    goodRxPrice: { price: 12.53, quantity: '20 tablets, 5mg/325mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*ultram)(?!.*\bbrand\b)(?!.*(acetaminophen|\bER\b|extended|celecoxib)).*(tramadol)/i,
    goodRxSlug: 'tramadol',
    goodRxParams: 'label_override=tramadol&form=tablet&dosage=50mg&quantity=20',
    goodRxPrice: { price: 24.02, quantity: '20 tablets, 50mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*neurontin)(?!.*\bbrand\b)(?!.*(enacarbil|horizant|gralise|solution)).*(gabapentin)/i,
    goodRxSlug: 'gabapentin',
    goodRxParams: 'label_override=gabapentin&form=capsule&dosage=300mg&quantity=90',
    goodRxPrice: { price: 25.21, quantity: '90 capsules, 300mg' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /^(?!\s*depo-testosterone)(?!.*\bbrand\b).*testosterone cypionate/i,
    goodRxSlug: 'testosterone-cypionate',
    goodRxParams: 'label_override=testosterone-cypionate&form=vial&dosage=10ml-of-200mg-ml&quantity=1',
    goodRxPrice: { price: 62.73, quantity: '1 vial, 10ml of 200mg/ml' },
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /sofosbuvir.*velpatasvir(?!.*voxilaprevir)|epclusa/i,
    goodRxSlug: 'epclusa',
    brand: /\bepclusa\b/i,
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /bictegravir|biktarvy/i,
    goodRxSlug: 'biktarvy',
    pricesCapturedAt: '2026-10-22',
  },
  {
    // Dovato only: Triumeq (abacavir) and Juluca (rilpivirine) also contain dolutegravir, and
    // Triumeq names "dolutegravir…lamivudine" too. GoodRx standard price, CVS-anchored, read in
    // the user's Chrome 2026-11-22 (range $2,897 to $3,597 across pharmacies). Cost Plus does not
    // carry Dovato.
    matches: /^(?!.*\b(abacavir|triumeq|rilpivirine|juluca)\b).*(dovato|dolutegravir\W+(sodium\W+)?(and\W+)?lamivudine)/i,
    goodRxSlug: 'dovato',
    goodRxPrice: { price: 3223, quantity: '30 tablets, 50/300mg' },
    pricesCapturedAt: '2026-11-22',
    cashNote: 'GoodRx pharmacies ranged $2,897 (Weis) to $3,597 (Costco); retail about $4,181. No generic; Cost Plus Drugs does not carry it.',
  },
  {
    matches: /dupilumab|dupixent/i,
    goodRxSlug: 'dupixent',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /ixekizumab|taltz/i,
    goodRxSlug: 'taltz',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /upadacitinib|rinvoq/i,
    goodRxSlug: 'rinvoq',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /suvorexant|belsomra/i,
    goodRxSlug: 'belsomra',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /paliperidone palmitate|invega sustenna/i,
    goodRxSlug: 'invega-sustenna',
    pricesCapturedAt: '2026-10-22',
  },
  {
    // Uzedy, Perseris and Rykindo are other products: this rule is Risperdal Consta's price.
    matches: /^(?!.*(uzedy|perseris|rykindo)).*(risperidone.*(microsphere|extended-release injectable)|risperdal consta)/i,
    goodRxSlug: 'risperdal-consta',
    brand: /\brisperdal consta\b/i,
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /glecaprevir|mavyret/i,
    goodRxSlug: 'mavyret',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /adalimumab-adaz|hyrimoz/i,
    goodRxSlug: 'hyrimoz',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /adalimumab-bwwd|hadlima/i,
    goodRxSlug: 'hadlima',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /adalimumab-fkjp|hulio/i,
    goodRxSlug: 'hulio',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /adalimumab-aacf|idacio/i,
    goodRxSlug: 'idacio',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /adalimumab-ryvk|simlandi/i,
    goodRxSlug: 'simlandi',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /adalimumab-adbm|cyltezo/i,
    goodRxSlug: 'cyltezo',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /adalimumab-aaty|yuflyma/i,
    goodRxSlug: 'yuflyma',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /adalimumab-atto|amjevita/i,
    goodRxSlug: 'amjevita',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /adalimumab-aqvh|yusimry/i,
    goodRxSlug: 'yusimry',
    pricesCapturedAt: '2026-10-22',
  },
  {
    // Each adalimumab biosimilar has its own GoodRx page (checked 2026-10-22); only Humira itself
    // links to Humira. A bare "adalimumab" with no suffix falls through to the generic slug.
    matches: /humira/i,
    goodRxSlug: 'humira',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /ustekinumab-auub|wezlana/i,
    goodRxSlug: 'wezlana',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /ustekinumab-aekn|selarsdi/i,
    goodRxSlug: 'selarsdi',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /ustekinumab-ttwe|pyzchiva/i,
    goodRxSlug: 'pyzchiva',
    brand: /\bpyzchiva\b/i,
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /ustekinumab-aauz|otulfi/i,
    goodRxSlug: 'otulfi',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /ustekinumab-srlf|imuldosa/i,
    goodRxSlug: 'imuldosa',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /ustekinumab-kfce|yesintek/i,
    goodRxSlug: 'yesintek',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /ustekinumab-stba|steqeyma/i,
    goodRxSlug: 'steqeyma',
    pricesCapturedAt: '2026-10-22',
  },
  {
    matches: /ustekinumab-hmny|starjemza/i,
    goodRxSlug: 'starjemza',
    pricesCapturedAt: '2026-10-22',
  },
  {
    // Each ustekinumab biosimilar has its own GoodRx page (checked 2026-10-22); only Stelara links here.
    matches: /stelara/i,
    goodRxSlug: 'stelara',
    pricesCapturedAt: '2026-10-22',
  },
  // ---- ADHD / cholesterol / weight / migraine topics (added 2026-10-21, real browser session) ----
  // Weight-loss GLP-1s share an INN with the diabetes products priced further down (semaglutide =
  // Ozempic AND Wegovy; liraglutide = Victoza AND Saxenda; tirzepatide = Mounjaro AND Zepbound). The
  // UI looks prices up by INN, so these must come FIRST or a Wegovy cell shows Ozempic's price.
  // Weight-loss records carry "(weight management)" in the INN for exactly this reason. Link-only:
  // GoodRx shows manufacturer savings offers for these brands, not a plain cash price.
  { matches: /wegovy|semaglutide.*weight/i, goodRxSlug: 'wegovy', pricesCapturedAt: '2026-10-21' },
  { matches: /zepbound|tirzepatide.*weight/i, goodRxSlug: 'zepbound', pricesCapturedAt: '2026-10-21' },
  {
    // Generic Saxenda (liraglutide 3 mg weight management) is on Cost Plus as its own product, not
    // the Victoza pens below (added 2026-12-07). GoodRx still shows only savings offers.
    matches: /saxenda|liraglutide.*weight/i,
    goodRxSlug: 'saxenda',
    costPlusPath: 'liraglutide--weight-management-18mg_3ml-solution-pen-injector-3',
    costPlusPrice: { price: 562.63, quantity: '1 box (5 pens), 18mg/3mL' },
    pricesCapturedAt: '2026-12-07',
  },
  { matches: /foundayo|orforglipron/i, goodRxSlug: 'foundayo', pricesCapturedAt: '2026-10-21' },
  {
    matches: /^(?!.*(solution|suspension)).*(atomoxetine|strattera)/i,
    goodRxSlug: 'atomoxetine',
    goodRxParams: 'label_override=atomoxetine&form=capsule&dosage=40mg&quantity=30',
    goodRxPrice: { price: 33.76, quantity: '30 capsules, 40mg' },
    costPlusPath: 'atomoxetinehcl-40mg-capsule',
    costPlusPrice: { price: 10.87, quantity: '30 capsules, 40mg' },
    pricesCapturedAt: '2026-10-21',
  },
  {
    matches: /guanfacine.*(extended|\bER\b|24)|intuniv/i,
    goodRxSlug: 'guanfacine-er',
    goodRxParams: 'label_override=guanfacine-er&form=tablet&dosage=1mg&quantity=30',
    goodRxPrice: { price: 19.45, quantity: '30 tablets, 1mg ER' },
    costPlusPath: 'guanfacinehcler-1mg-tablet',
    costPlusPrice: { price: 6.77, quantity: '30 tablets, 1mg ER' },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Not the phentermine/topiramate combo (Qsymia), a different product.
    // Tablets only; capsules (15/30/37.5 mg) are priced differently (Codex review, PR 22).
    matches: /^(?!.*(topiramate|qsymia|capsule)).*(phentermine|adipex|lomaira)/i,
    goodRxSlug: 'phentermine',
    goodRxParams: 'label_override=phentermine&form=tablet&dosage=37.5mg&quantity=30',
    goodRxPrice: { price: 21.52, quantity: '30 tablets, 37.5mg' },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Single-agent ezetimibe only; combos (Vytorin, Nexlizet, Roszet) are different products.
    matches: /^(?!.*(simvastatin|vytorin|bempedoic|nexlizet|rosuvastatin|roszet|atorvastatin)).*(ezetimibe|zetia)/i,
    goodRxSlug: 'ezetimibe',
    goodRxParams: 'label_override=ezetimibe&form=tablet&dosage=10mg&quantity=30',
    costPlusPath: 'ezetimibe-10mg-tablet',
    goodRxPrice: { price: 16.0, quantity: '30 tablets, 10mg' },
    costPlusPrice: { price: 6.38, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Single-agent atorvastatin only; Caduet (amlodipine/atorvastatin) is a different product.
    matches: /^(?!.*(amlodipine|caduet|ezetimibe|suspension|atorvaliq)).*(atorvastatin|lipitor)/i,
    goodRxSlug: 'atorvastatin',
    goodRxParams: 'label_override=atorvastatin&form=tablet&dosage=40mg&quantity=30',
    costPlusPath: 'atorvastatin-40mg-tablet',
    goodRxPrice: { price: 15.24, quantity: '30 tablets, 40mg' },
    goodRxVariants: { '10mg': { price: 14.69, quantity: '30 tablets, 10mg', path: 'atorvastatin?label_override=atorvastatin&form=tablet&dosage=10mg&quantity=30', capturedAt: '2026-11-04' } },
    costPlusPrice: { price: 5.67, quantity: '30 tablets, 40mg' },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Oral tablets only; nasal, injectable, and sumatriptan/naproxen (Treximet) differ in price.
    matches: /^(?!.*(naproxen|treximet|nasal|spray|inject|auto|statdose|zembrace|tosymra|onzetra|solution|cartridge|\bpen\b|subcutaneous|\bkit\b|syringe)).*sumatriptan/i,
    goodRxSlug: 'sumatriptan',
    goodRxParams: 'label_override=sumatriptan&form=tablet&dosage=50mg&quantity=9',
    goodRxPrice: { price: 29.85, quantity: '9 tablets, 50mg' },
    costPlusPath: 'sumatriptansuccinate-50mg-tablet',
    costPlusPrice: { price: 6.59, quantity: '9 tablets, 50mg' },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Extended-release methylphenidate (Concerta-type, 18mg); not dexmethylphenidate (Focalin).
    // Only the captured product: osmotic ER tablets (Concerta and its generic), so a name must say
    // Concerta, osmotic/OSM/OROS, or 24-hour at Concerta strengths. Plain "ER", the 10/20 mg
    // diffusion tablets, capsules, sprinkles, LA/CD/SR, liquids, chewables and patches differ
    // (Codex review, PR 22).
    matches: /^(?!.*(dexmethyl|capsule|\bcap\b|sprinkle|diffus|\bLA\b|\bCD\b|\bSR\b|suspension|solution|chew|patch|transdermal|daytrana|onyda|quilli|cotempla|aptensio|jornay|adhansia|relexxii|metadate|ritalin)).*(concerta|methylphenidate.*(osmotic|\bOSM\b|OROS|24[- ]?h(ou)?r?\b.*\b(18|27|36|54)\b))/i,
    goodRxSlug: 'methylphenidate-er',
    goodRxParams: 'label_override=methylphenidate-er&form=tablet&dosage=18mg&quantity=30',
    goodRxPrice: { price: 39.49, quantity: '30 tablets, 18mg ER' },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Immediate-release methylphenidate; must stay below the ER rule above.
    // Only plain immediate-release tablets; every other methylphenidate form stays unpriced.
    matches: /^(?!.*(dexmethyl|extended|\bER\b|\bXR\b|\bLA\b|\bCD\b|\bSR\b|osmotic|\bOSM\b|\b24|capsule|suspension|solution|chew|patch|transdermal|daytrana|concerta|metadate|methylin|quilli|cotempla|aptensio|jornay|relexxii|onyda|azstarys|adhansia)).*(methylphenidate|ritalin)/i,
    goodRxSlug: 'methylphenidate',
    goodRxParams: 'label_override=methylphenidate&form=tablet&dosage=10mg&quantity=60',
    goodRxPrice: { price: 25.78, quantity: '60 tablets, 10mg' },
    goodRxVariants: { '5mg': { price: 29.32, quantity: '60 tablets, 5mg', path: 'methylphenidate?label_override=methylphenidate&form=tablet&dosage=5mg&quantity=60', capturedAt: '2026-11-04' } },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Capsules only; the chewable tablet is a separately priced form (Codex review, PR 22).
    matches: /^(?!.*chew).*(lisdexamfetamine|vyvanse)/i,
    goodRxSlug: 'lisdexamfetamine',
    goodRxParams: 'label_override=lisdexamfetamine&form=capsule&dosage=30mg&quantity=30',
    goodRxPrice: { price: 67.78, quantity: '30 capsules, 30mg' },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Immediate-release mixed amphetamine salts; Adderall XR / Mydayis are different products.
    matches: /^(?!.*(\bXR\b|extended|mydayis|\bER\b|capsule|\bCP24\b|\b24\b|24-hour)).*(amphetamine.?dextroamphetamine|dextroamphetamine.?amphetamine|mixed amphetamine|amphetamine salt|adderall)/i,
    goodRxSlug: 'amphetamine-dextroamphetamine',
    goodRxParams: 'label_override=amphetamine-dextroamphetamine&form=tablet&dosage=10mg&quantity=60',
    goodRxPrice: { price: 32.31, quantity: '60 tablets, 10mg IR' },
    goodRxVariants: { '5mg': { price: 30.28, quantity: '60 tablets, 5mg IR', path: 'amphetamine-salt-combo?label_override=amphetamine-dextroamphetamine&form=tablet&dosage=5mg&quantity=60', capturedAt: '2026-11-04' } },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Single-agent amphetamine sulfate IR tablets (Evekeo); not mixed salts (matched above) or ODT/ER.
    matches: /^(?!.*(dextro|lisdex|mixed|aspartate|\bODT\b|\bXR\b|\bER\b|extended|capsule|suspension|adzenys|dyanavel)).*(amphetamine sulfate|evekeo)/i,
    goodRxSlug: 'amphetamine-sulfate',
    goodRxParams: 'label_override=amphetamine-sulfate&form=tablet&dosage=10mg&quantity=60',
    goodRxPrice: { price: 53.18, quantity: '60 tablets, 10mg' },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Single-agent dextroamphetamine IR tablets; not combos, capsules (Spansule), patch, or solution.
    matches: /^(?!.*(amphetamine[- ]?dextro|dextroamphetamine[- ]?amph|mixed|lisdex|capsule|spansule|\bER\b|extended|patch|xelstrym|solution|procentra)).*(dextroamphetamine|zenzedi)/i,
    goodRxSlug: 'dextroamphetamine',
    goodRxParams: 'label_override=dextroamphetamine&form=tablet&dosage=10mg&quantity=60',
    goodRxPrice: { price: 43.23, quantity: '60 tablets, 10mg' },
    goodRxVariants: { '5mg': { price: 38.35, quantity: '60 tablets, 5mg', path: 'dextroamphetamine?label_override=dextroamphetamine&form=tablet&dosage=5mg&quantity=60', capturedAt: '2026-11-04' } },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // 35 mg IR tablets only; the 105 mg extended-release capsule is a different product.
    matches: /^(?!.*(capsule|extended|\bER\b|105)).*(phendimetrazine|bontril)/i,
    goodRxSlug: 'phendimetrazine',
    goodRxParams: 'label_override=phendimetrazine&form=tablet&dosage=35mg&quantity=90',
    goodRxPrice: { price: 32.51, quantity: '90 tablets, 35mg' },
    pricesCapturedAt: '2026-10-21',
  },
  {
    // Prescription orlistat 120 mg (Xenical); OTC alli 60 mg is a different product.
    matches: /^(?!.*(alli\b|60 ?mg)).*(orlistat|xenical)/i,
    goodRxSlug: 'xenical',
    goodRxPrice: { price: 664.88, quantity: '90 capsules, 120mg' },
    pricesCapturedAt: '2026-10-21',
  },
  { matches: /atogepant|qulipta/i, goodRxSlug: 'qulipta', pricesCapturedAt: '2026-10-21' },
  { matches: /alirocumab|praluent/i, goodRxSlug: 'praluent', pricesCapturedAt: '2026-10-21' },
  {
    // Brand only (no generic exists); GoodRx standard cash price.
    matches: /ubrogepant|ubrelvy/i,
    goodRxSlug: 'ubrelvy',
    goodRxParams: 'label_override=ubrelvy&form=tablet&dosage=50mg&quantity=16',
    goodRxPrice: { price: 1818, quantity: '16 tablets, 50mg' },
    pricesCapturedAt: '2026-10-21',
  },
  // Brand injectables / ODT: GoodRx shows only manufacturer copay-card offers ("as low as $25"),
  // not a cash price, so link-only rather than a misleading number.
  { matches: /rimegepant|nurtec/i, goodRxSlug: 'nurtec', pricesCapturedAt: '2026-10-21' },
  { matches: /evolocumab|repatha/i, goodRxSlug: 'repatha', pricesCapturedAt: '2026-10-21' },
  { matches: /erenumab|aimovig/i, goodRxSlug: 'aimovig', pricesCapturedAt: '2026-10-21' },
  { matches: /fremanezumab|ajovy/i, goodRxSlug: 'ajovy', pricesCapturedAt: '2026-10-21' },
  { matches: /galcanezumab|emgality/i, goodRxSlug: 'emgality', pricesCapturedAt: '2026-10-21' },
  {
    // Airsupra is albuterol plus budesonide in one inhaler: brand-only, no generic, so neither
    // the plain albuterol nor the budesonide price applies. Link-only (KNOWN_PRICE_UNAVAILABLE).
    matches: /airsupra/i,
    goodRxSlug: 'airsupra',
    pricesCapturedAt: '2026-12-14',
  },
  {
    // Levalbuterol rules sit above every albuterol rule: "levalbuterol" contains "albuterol", and
    // before 2026-12-14 the albuterol rules caught it first and showed albuterol prices.
    // Nebulizer vials (Cost Plus price-list API: 30 x 0.63mg/3mL vials, $0.11641/mL x 90 mL + $5).
    matches: /levalbuterol(?!.*\b(?:tartrate|hfa|aerosol|inhaler)\b).*\b(?:nebul\w*|hcl|solution|vials?)\b/i,
    goodRxSlug: 'levalbuterol',
    costPlusPath: 'levalbuterol-hcl-0_63mg-3ml-pack-of-solution-vials-90-xopenex',
    costPlusPrice: { price: 15.48, quantity: 'box of 30 vials, 0.63mg/3mL' },
    pricesCapturedAt: '2026-12-14',
  },
  {
    matches: /levalbuterol|xopenex/i,
    goodRxSlug: 'levalbuterol',
    costPlusPath: 'levalbuterol-tartrate-45mcg_act-aerosol-inhaler-15',
    goodRxPrice: { price: 64.02, quantity: '1 inhaler, 45mcg, 15g' },
    costPlusPrice: { price: 54.78, quantity: '1 inhaler, 45mcg, 15g' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    matches: /\balbuterol sulfate solution|\balbuterol.*nebul/i,
    goodRxSlug: 'albuterol',
    goodRxParams: 'label_override=albuterol&form=vial&dosage=3ml-of-0.63mg-3ml&quantity=25',
    costPlusPath: 'albuterol-sulfate-0_63mg-3ml-nebulization-solution-3-accuneb',
    goodRxPrice: { price: 34.43, quantity: '25 vials, 0.63mg/3mL' },
    costPlusPrice: { price: 14.64, quantity: 'box of 25 vials, 0.63mg/3mL' },
    pricesCapturedAt: '2026-07-01',
  },
  {
    // VoSpire ER / oral extended-release albuterol tablet -- a genuinely different product
    // (oral tablet, not an HFA inhaler) from the bare albuterol rule below. Placed first so it
    // doesn't fall through to the inhaler price, same mispricing-trap shape as the Atelvia/
    // Reclast/Respimat fixes documented in issues.md. Cost Plus doesn't carry it (confirmed
    // 2026-08-11 search); GoodRx blocked before a price could be captured this session --
    // link-only for now, see KNOWN_PRICE_UNAVAILABLE in cash.test.ts.
    matches: /vospire|\balbuterol.*\bER\b/i,
    goodRxSlug: 'albuterol',
    goodRxParams: 'label_override=vospire-er&form=tablet-extended-release',
    pricesCapturedAt: '2026-08-11',
  },
  {
    // Oral albuterol must never fall through to the HFA-inhaler rule below (Codex, PR #47:
    // "albuterol sulfate oral syrup/tablet" showed the $41 inhaler price). Syrup-only names get
    // the syrup; tablet and mixed tablet/syrup names get the 2 mg tablet. Cost Plus prices from
    // its price-list API (price_per_unit x units + $5 dispensing fee, shipping excluded).
    // GoodRx: the syrup has no verified deep link, so the bare page (choose the form there).
    matches: /\balbuterol(?!.*\btab)(?!.*\binhal).*\bsyrup\b/i,
    goodRxSlug: 'albuterol',
    costPlusPath: 'albuterol-sulfate-2mg_5ml-syrup',
    costPlusPrice: { price: 8.31, quantity: '120 mL oral syrup, 2mg/5mL' },
    pricesCapturedAt: '2026-12-14',
  },
  {
    matches: /\balbuterol(?!.*\binhal).*\b(?:oral|tablets?|syrup)\b/i,
    goodRxSlug: 'albuterol',
    goodRxParams: 'label_override=albuterol&form=tablet&dosage=2mg&quantity=30',
    costPlusPath: 'albuterol-sulfate-2mg-tablet-proventil',
    costPlusPrice: { price: 9.46, quantity: '30 tablets, 2mg' },
    pricesCapturedAt: '2026-12-14',
  },
  {
    matches: /\balbuterol|proair|ventolin|proventil/i,
    goodRxSlug: 'albuterol',
    // Ventolin label: 108 mcg sulfate is equivalent to 90 mcg albuterol base.
    strengthAliases: { '108mcg': '90mcg' },
    costPlusPath: 'albuterol-90mcg-inhaler18g',
    goodRxPrice: { price: 41.45, quantity: '1 HFA inhaler, 90mcg' },
    costPlusPrice: { price: 46.38, quantity: '1 HFA inhaler, 90mcg' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    matches: /budesonide.*formoterol|symbicort|breyna/i,
    goodRxSlug: 'budesonide-formoterol',
    costPlusPath: 'budesonide-formoterol-fumarate-160-4_5mcg-act-aerosol-inhaler-10_2-symbicort',
    goodRxPrice: { price: 97.09, quantity: '1 inhaler, 160/4.5mcg, 120 doses' },
    costPlusPrice: { price: 117.46, quantity: '1 inhaler, 160/4.5mcg', capturedAt: '2026-11-30' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    matches: /budesonide|pulmicort/i,
    goodRxSlug: 'budesonide',
    costPlusPath: 'budesonide-0_5mg_2ml-inhalation-suspension-60ml',
    goodRxPrice: { price: 48.30, quantity: '30 ampules, 0.5mg/2mL' },
    goodRxVariants: { '0.25mg': { price: 55.85, quantity: '30 ampules, 0.25mg/2mL', path: 'budesonide?label_override=budesonide&form=ampule-of-inhalation-suspension&dosage=0.25mg-2ml&quantity=30', capturedAt: '2026-11-04' } },
    costPlusVariants: { '0.25mg': { path: 'budesonide-0_25mg_2ml-suspension', quantity: '60 mL (30 x 2mL vials), 0.25mg/2mL' } },
    costPlusPrice: { price: 25.06, quantity: '0.5mg/2mL' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    matches: /fluticasone.*salmeterol|advair|wixela|airduo/i,
    goodRxSlug: 'fluticasone-salmeterol',
    costPlusPath: 'Fluticasone-Salmeterol-250mcg50mcg-Tablet',
    goodRxPrice: { price: 65.46, quantity: '1 diskus inhaler, 250/50mcg' },
    costPlusPrice: { price: 47.55, quantity: '250/50mcg, 60 doses' },
    goodRxVariants: { '100mcg/50mcg': { price: 55.98, quantity: '1 diskus inhaler, 100/50mcg', path: 'fluticasone-salmeterol?label_override=fluticasone-salmeterol&form=diskus-inhaler&dosage=100mcg-50mcg&quantity=1', capturedAt: '2026-11-04' } },
    costPlusVariants: { '100mcg/50mcg': { path: 'fluticasone-salmeterol-100mcg-50mcg-aerosol-powder-60-doses', quantity: '60 doses, 100/50mcg' } },
    pricesCapturedAt: '2026-06-30',
  },
  {
    matches: /fluticasone furoate.*vilanterol|breo/i,
    goodRxSlug: 'breo-ellipta',
    costPlusPath: 'fluticasone-furoate-vilanterol-100-25-mcg_act-aerosol-powder-breath-activated-60',
    goodRxPrice: { price: 228.01, quantity: '1 inhaler, 100/25mcg, 60 blisters' },
    costPlusPrice: { price: 287.04, quantity: '100/25mcg, 60 blisters' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    // No Cost Plus match: searched "fluticasone furoate" -- only the furoate/vilanterol (Breo)
    // combo and fluticasone propionate forms are carried, not standalone furoate (Arnuity Ellipta).
    // Must sit after the Breo rule above (a real Breo match also contains "fluticasone furoate")
    // but before the bare "fluticasone" rule below, which would otherwise catch "fluticasone
    // furoate" (Arnuity) itself since it has no furoate-specific exclusion.
    matches: /arnuity|fluticasone furoate/i,
    goodRxSlug: 'arnuity-ellipta',
    goodRxPrice: { price: 137.1, quantity: '1 inhaler, 100mcg, 30 blisters' },
    pricesCapturedAt: '2026-07-06',
  },
  {
    // Broadened 2026-07-16 to catch bare "fluticasone"/"fluticasone DISKUS"/"nasal steroid form
    // only" phrasings -- safe because the salmeterol/furoate-vilanterol/furoate-alone rules above
    // this one in the array already intercept those more specific cases first.
    matches: /fluticasone|flovent/i,
    goodRxSlug: 'fluticasone',
    costPlusPath: 'fluticasone-propionate-hfa-110-mcg_act-inhaler-12',
    goodRxPrice: { price: 181.48, quantity: '1 HFA inhaler, 110mcg' },
    goodRxVariants: { '44mcg': { price: 143.23, quantity: '1 HFA inhaler, 44mcg', path: 'fluticasone-propionate-hfa?form=hfa-inhaler&dosage=44mcg&quantity=1', capturedAt: '2026-11-04' } },
    costPlusVariants: { '44mcg': { path: 'fluticasone-propionate-hfa-44-mcg_act-inhaler-10_6', quantity: '1 HFA inhaler, 44mcg, 10.6g' } },
    costPlusPrice: { price: 185.03, quantity: '1 HFA inhaler, 110mcg, 12g' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    matches: /tiotropium|spiriva/i,
    goodRxSlug: 'tiotropium',
    costPlusPath: 'tiotropium-bromide-inhalation-powder-18mcg-30-capsules',
    goodRxPrice: { price: 76.57, quantity: '30 capsules, 18mcg' },
    costPlusPrice: { price: 411.28, quantity: '30 capsules, 18mcg' },
    pricesCapturedAt: '2026-06-30',
  },
  // ---- Remaining inhaler/respiratory alternatives (added 2026-07-16) ----
  // Same user UAT sweep as the NSAID/ACE blocks above. Cost Plus prices are real, captured
  // 2026-07-16; GoodRx omitted (pending -- see the NSAID block's note on the session-wide
  // "Press & Hold" bot-check).
  {
    matches: /umeclidinium.*vilanterol|anoro/i,
    goodRxSlug: 'anoro-ellipta',
    costPlusPath: 'umeclidinium-vilanterol-62_5-25-mcg_act-aerosol-powder-breath-activated-60',
    costPlusPrice: { price: 346.55, quantity: '62.5/25mcg, 60 doses' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Nebulizer solution, not the inhaled powder/aerosol forms above.
    matches: /formoterol(?!.*budesonide).*(?:solution|perforomist)|perforomist/i,
    goodRxSlug: 'formoterol',
    costPlusPath: 'formoterol-fumarate-20mcg-2ml-carton-of-solution-vials-2-perforomist',
    costPlusPrice: { price: 99.64, quantity: '20mcg/2mL, 2 vials' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /terbutaline/i,
    goodRxSlug: 'terbutaline',
    costPlusPath: 'terbutaline-sulfate-2_5mg-tablet-brethine',
    costPlusPrice: { price: 22.60, quantity: '2.5mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // 10 mg tablet; the chewables and granules have their own rules.
    matches: /^(?!\s*singulair)(?!.*(\bbrand\b|chew|granule|packet|\bpack\b)).*\bmontelukast\b/i,
    goodRxSlug: 'montelukast',
    costPlusPath: 'montelukast-10mg-tablet',
    costPlusPrice: { price: 5.71, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // Brand Singulair is not the generic's price: link only.
    matches: /singulair/i,
    goodRxSlug: 'singulair',
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /mometasone.*nasal|nasonex/i,
    goodRxSlug: 'mometasone',
    costPlusPath: 'mometasonefuroate-50mcg-suspension',
    costPlusPrice: { price: 23.47, quantity: '50mcg suspension' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /flunisolide|nasalide/i,
    goodRxSlug: 'flunisolide',
    costPlusPath: 'flunisolide-25mcg-act-0_025-nasal-spray-25-nasalide',
    costPlusPrice: { price: 57.98, quantity: '0.025% nasal spray, 25mL' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Not carried by Cost Plus (search returns no exact match); GoodRx pending.
    matches: /striverdi|olodaterol/i,
    goodRxSlug: 'striverdi-respimat',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Not carried by Cost Plus (search returns only unrelated oral/injectable glycopyrrolate,
    // not the inhaled device forms); GoodRx pending.
    matches: /seebri|bevespi|duaklir/i,
    goodRxSlug: 'bevespi-aerosphere',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Not carried by Cost Plus (search returns no exact match); GoodRx pending.
    matches: /trelegy/i,
    goodRxSlug: 'trelegy-ellipta',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Not carried by Cost Plus (search returns no exact match); GoodRx pending.
    matches: /breztri/i,
    goodRxSlug: 'breztri-aerosphere',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Serevent Diskus is salmeterol alone; Cost Plus only carries fluticasone-salmeterol combos
    // (confirmed by search), not the LABA-only product. GoodRx pending.
    matches: /serevent/i,
    goodRxSlug: 'serevent',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Not carried by Cost Plus (search returns only an unrelated fuzzy match -- a diabetes combo
    // product); GoodRx pending.
    matches: /metaproterenol/i,
    goodRxSlug: 'metaproterenol',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Auto-injector devices aren't carried by Cost Plus at all (search returns zero results);
    // GoodRx pending.
    matches: /epinephrine/i,
    goodRxSlug: 'epinephrine',
    pricesCapturedAt: '2026-07-16',
  },
  // Distinct patch products that the broad estradiol-patch and Activella rules below would
  // otherwise swallow and misprice: Climara Pro (estradiol + levonorgestrel), CombiPatch
  // (estradiol + norethindrone, transdermal, not the Activella tablet), and Menostar (0.014 mg,
  // not 0.05 mg). Link-only until their own prices are captured (Codex review, PR 20).
  {
    // Estradiol + levonorgestrel only; ethinyl estradiol/levonorgestrel is a contraceptive (Twirla).
    matches: /climara pro|(?<!ethinyl )estradiol.*levonorgestrel/i,
    goodRxSlug: 'climara-pro',
    pricesCapturedAt: '2026-10-21',
  },
  {
    matches: /combipatch|estradiol.*norethindrone.*(transdermal|patch)/i,
    goodRxSlug: 'combipatch',
    pricesCapturedAt: '2026-10-21',
  },
  {
    matches: /menostar/i,
    goodRxSlug: 'menostar',
    pricesCapturedAt: '2026-10-21',
  },
  {
    // "abigale|gallifrey|zafemy" added 2026-07-16: branded-generic manufacturer names for the same
    // estradiol/norethindrone acetate 0.5/0.1mg or 1/0.5mg combo as Activella -- Cost Plus doesn't
    // carry these specific brand names, but they're chemically identical, same strengths.
    // "(?<!ethinyl )": "Ethinyl estradiol / norethindrone" is femhrt, priced by the next rule.
    matches: /(?<!ethinyl )estradiol.*norethindrone|activella|mimvey|amabelz|abigale|gallifrey|zafemy/i,
    goodRxSlug: 'activella',
    goodRxParams: 'label_override=estradiol-norethindrone&form=package&dosage=28-tablets-of-0.5mg-0.1mg&quantity=3',
    costPlusPath: 'estradiolnorethrindroneacetate-0_5mg0_1mg-blisterpack28pack',
    goodRxPrice: { price: 57.30, quantity: '28 tablets (3 packages), 0.5mg/0.1mg' },
    costPlusPrice: { price: 17.32, quantity: '28 tablets, 0.5mg/0.1mg', capturedAt: '2026-11-30' },
    goodRxVariants: { '1mg/0.5mg': { price: 56.53, quantity: '28 tablets (3 packages), 1mg/0.5mg', path: 'activella?label_override=estradiol-norethindrone&form=package&dosage=28-tablets-of-1mg-0.5mg&quantity=3', capturedAt: '2026-11-04' } },
    costPlusVariants: { '1mg/0.5mg': { path: 'estradiolnorethrindroneacetate-1mg0_5mg-blisterpack28pack', quantity: '28 tablets, 1mg/0.5mg' } },
    pricesCapturedAt: '2026-07-01',
  },
  {
    // "norethindrone[-\s]?(?:ac[-\s]?)?eth\b" added 2026-08-05 -- found via a full-formulary sweep
    // this session (not the original bug being fixed, but caught in passing): several sources
    // abbreviate "ethinyl" to "eth" or "ac-eth" ("norethindrone-eth estradiol", "Norethindrone
    // ac-eth estradiol oral tablet") -- none contain the literal phrase "ethinyl estradiol" this
    // rule otherwise requires, so they fell through to the plain oral-estradiol rule below and got
    // priced as single-agent estradiol ($34.18/$6.77) instead of this combo product's real price
    // -- a mispricing bug that predates this session's other edits.
    matches:
      /ethinyl estradiol.*norethindrone|norethindrone.*ethinyl estradiol|jinteli|fyavolv|femhrt|norethindrone[-\s]?(?:ac[-\s]?)?eth\b/i,
    goodRxSlug: 'jinteli',
    costPlusPath: 'norethindrone-acetate-ethinyl-estradiol-1mg-5mcg-pack-of-tablets-90-fyavolv',
    goodRxPrice: { price: 61.49, quantity: '28 tablets, 1mg/5mcg' },
    costPlusPrice: { price: 30.63, quantity: '90 tablets, 1mg/5mcg' },
    goodRxVariants: { '0.5mg/2.5mcg': { price: 75.02, quantity: '84 tablets (3 packages of 28), 0.5mg/2.5mcg', path: 'fyavolv?label_override=fyavolv&form=package&dosage=28-tablets-of-0.5mg-2.5mcg&quantity=3', capturedAt: '2026-11-04' } },
    costPlusVariants: { '0.5mg/2.5mcg': { path: 'norethindrone-acetate-ethinyl-estradiol-0_5mg-2_5mcg-pack-of-tablets-90-fyavolv', quantity: '90 tablets, 0.5mg/2.5mcg' } },
    pricesCapturedAt: '2026-06-30',
  },
  {
    // Broadened 2026-08-05: several sources describe this product without the word "tablet"/
    // "insert" right after "vaginal" -- a bare "Estradiol vaginal" (pre-existing, several NY
    // guides) or CA's "estradiol (vaginal)" INN-field phrasing. First draft of this broadening
    // (word-boundary + a lookahead scoped only to text AFTER "vaginal") shadowed Estring/Femring/
    // Imvexxy -- e.g. "IMVEXXY (estradiol vaginal insert)" has the brand name BEFORE "vaginal", so
    // a lookahead anchored at the match point never saw it, and the string wrongly got this rule's
    // Vagifem-tablet price instead of falling through to Estring/Femring/Imvexxy's own (correct,
    // separate) rules further down. Fixed by anchoring the exclusion at the START of the whole
    // string via `^(?!.*...)` so it scans everywhere, not just after the "vaginal" match point.
    matches:
      /^(?!.*\b(?:cream|ring|imvexxy|estring|femring)\b).*estradiol vaginal\b|estradiol \(vaginal\)|vagifem|yuvafem/i,
    goodRxSlug: 'vagifem',
    capturedForm: 'vaginal',
    costPlusPath: 'estradiol-10mcg-vaginaltablet8pack',
    goodRxPrice: { price: 90.88, quantity: '24 inserts, 10mcg' },
    costPlusPrice: { price: 87.42, quantity: '30 count, 10mcg' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    matches: /estradiol vaginal cream|estrace cream/i,
    goodRxSlug: 'estradiol',
    capturedForm: 'vaginal',
    costPlusPath: 'estradiol-0_01-tubeofcream42_5g',
    costPlusPrice: { price: 14.19, quantity: '42.5g tube, 0.01%' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    // Fixed 2026-07-16: the old `estradiol.*(gel|divigel|...)` required the literal word
    // "estradiol" to appear before the brand name, so a bare "DIVIGEL"/"ESTROGEL"/"ELESTRIN"
    // mention (common in alternatives lists that don't repeat the generic name) fell through.
    // "\bgel\b" (word boundary) added the same day after UI verification caught a real
    // mispricing: "Angeliq" contains the literal substring "gel" (an-GEL-iq), so an alternative
    // combining "estradiol" and "Angeliq" in one string (e.g. "estradiol / drospirenone (generic
    // of Angeliq)") wrongly matched this rule and displayed the Divigel gel price instead of
    // Angeliq's real (not-carried) status.
    matches: /(estradiol.*\bgel\b)|divigel|estrogel|elestrin/i,
    goodRxSlug: 'divigel',
    goodRxParams: 'label_override=estradiol&form=carton&dosage=30-packets-of-1mg-gel&quantity=1',
    costPlusPath: 'estradiol-1mg-g-gel-packet-divigel',
    goodRxPrice: { price: 42.11, quantity: '30 packets, 1mg gel' },
    costPlusPrice: { price: 26.85, quantity: '30 packets, 1mg/gm' },
    pricesCapturedAt: '2026-07-01',
  },
  {
    matches: /estradiol.*twice.weekly|dotti|lyllana|vivelle|minivelle|alora/i,
    goodRxSlug: 'estradiol',
    costPlusPath: 'estradiol-(twice-weekly)-0_05-mg_24hr-patch-8-lyllana',
    goodRxPrice: { price: 54.82, quantity: '8 twice-weekly patches, 0.05mg/day' },
    costPlusPrice: { price: 47.83, quantity: '8 patches, 0.05mg/24hr', capturedAt: '2026-12-07' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    // GoodRx now lists the GENERIC once-weekly 0.05mg patch (it had only brand Climara at this
    // strength on 2026-06-30, which is why this rule was link-only). Exact-dose deep link read
    // 2026-10-21 in a real browser: "4 once-weekly patches of 0.05mg/day (1 carton)", standard
    // GoodRx price $51.66. Cost Plus lists the same generic at $35.12/4 but was "Temporarily Out of
    // Stock" that day, so per this file's convention its price is omitted. Cells whose inn says only
    // "transdermal patch" (frequency in the strength text) land here; a month of twice-weekly
    // patches prices about the same ($54.82 above).
    // Generic estradiol patches only. Brand Climara, Evamist spray, gels/emulsions, and
    // contraceptive ethinyl-estradiol patches are different products (Codex review, PR 20) and
    // fall to the link-only rules right below.
    matches: /^(?!\s*climara\b)(?!.*\b(?:brand|spray|evamist|gel|emulsion|ethinyl|contraceptive|twirla|xulane)\b).*estradiol.*(?:weekly|patch|transdermal)/i,
    goodRxSlug: 'estradiol',
    goodRxParams: 'label_override=estradiol&form=carton&dosage=4-once-weekly-patches-of-0.05mg-day&quantity=1',
    costPlusPath: 'estradiol-0_05mg-carton-of-weekly-patches-4-climara',
    goodRxPrice: { price: 51.66, quantity: '4 once-weekly patches, 0.05mg/day (1 carton)' },
    goodRxVariants: { '0.025mg': { price: 49.41, quantity: '4 once-weekly patches, 0.025mg/day (1 carton)', path: 'estradiol?label_override=estradiol&form=carton&dosage=4-once-weekly-patches-of-0.025mg-day&quantity=1', capturedAt: '2026-11-04' } },
    pricesCapturedAt: '2026-10-21',
  },
  {
    matches: /climara/i,
    goodRxSlug: 'climara',
    brand: /\bclimara\b/i,
    pricesCapturedAt: '2026-10-21',
  },
  {
    matches: /evamist|estradiol.*spray/i,
    goodRxSlug: 'evamist',
    pricesCapturedAt: '2026-10-21',
  },
  {
    // "estradiol.*mg.*tablet" added 2026-08-05 -- CA's "estradiol 0.5 mg / 2 mg / 10 mcg tablets"
    // phrasing lacks the word "oral" but is clearly an oral tablet strength listing (0.5mg/2mg are
    // oral doses; 10mcg is likely a co-listed vaginal strength, but the dominant, representative
    // form here is oral). Safe this late in the rule order -- every vaginal/patch/gel/transdermal/
    // combo rule above already claims anything route-specific first.
    matches: /estradiol oral|estrace|^estradiol$|estradiol.*\bmg\b.*tablet/i,
    goodRxSlug: 'estradiol',
    costPlusPath: 'estradiol-1mg-tablet',
    goodRxPrice: { price: 34.18, quantity: '90 tablets, 1mg' },
    costPlusPrice: { price: 6.77, quantity: '30 tablets, 1mg' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    matches: /medroxyprogesterone|provera/i,
    goodRxSlug: 'medroxyprogesterone',
    costPlusPath: 'medroxyprogesteroneacetate-10mg-tablet',
    goodRxPrice: { price: 29.39, quantity: '10 tablets, 10mg' },
    costPlusPrice: { price: 7.64, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-06-30',
  },
  // ---- Remaining menopause-HT alternatives (added 2026-07-16) ----
  // Same user UAT sweep as the blocks above. Cost Plus prices are real, captured 2026-07-16;
  // GoodRx omitted (pending -- see the NSAID block's note on the session-wide bot-check). Most of
  // the menopause-HT long tail (Femring, Bijuva, Crinone, Depo-Estradiol/estradiol cypionate,
  // Osphena, Endometrin, injectable estradiol valerate, plain vaginal progesterone insert) is
  // confirmed genuinely not carried by Cost Plus -- searched each by name, only unrelated fuzzy
  // matches or zero results came back. Left without a rule at all rather than a no-price rule,
  // consistent with how those forms were already deliberately excluded from the progesterone
  // rule above.
  {
    matches: /prempro/i,
    goodRxSlug: 'prempro',
    costPlusPath: 'prempro-0_3-1_5mg-28-tablets',
    costPlusPrice: { price: 224.26, quantity: '28 tablets, 0.3/1.5mg' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /premphase/i,
    goodRxSlug: 'premphase',
    costPlusPath: 'premphase-0_625-5mg-28-tablets',
    costPlusPrice: { price: 212.89, quantity: '28 tablets, 0.625/5mg' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /duavee/i,
    goodRxSlug: 'duavee',
    costPlusPath: 'duavee-0_45-20mg-30-tablets',
    costPlusPrice: { price: 184.62, quantity: '30 tablets, 0.45/20mg' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /megestrol/i,
    goodRxSlug: 'megestrol',
    costPlusPath: 'megestrol-acetate-20mg-tablet-megace',
    costPlusPrice: { price: 9.21, quantity: '20mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  // Confirmed not carried by Cost Plus (searched each by name 2026-07-16 -- only unrelated fuzzy
  // matches or zero results). GoodRx-slug-only for now so these at least link to the right vendor
  // page instead of falling to the generic fallback-slug guesser; GoodRx price pending (see the
  // NSAID block's note on the session-wide bot-check).
  {
    matches: /evamist/i,
    goodRxSlug: 'evamist',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /depo-estradiol|estradiol cypionate/i,
    goodRxSlug: 'depo-estradiol',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /crinone/i,
    goodRxSlug: 'crinone',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /femring/i,
    goodRxSlug: 'femring',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /endometrin/i,
    goodRxSlug: 'endometrin',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Bare "progesterone" + intramuscular/injection/oil phrasing -- the injectable oil form,
    // distinct from the oral capsule and vaginal forms already priced/excluded above.
    matches: /progesterone.*(intramuscular|injection|\boil\b)/i,
    goodRxSlug: 'progesterone',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Bare "progesterone" + vaginal suppository/insert phrasing not already caught by the
    // Crinone/Endometrin brand rules above.
    matches: /progesterone.*(suppositor|vaginal insert|insert)/i,
    goodRxSlug: 'progesterone',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /intrarosa|prasterone/i,
    goodRxSlug: 'intrarosa',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /osphena|ospemifene/i,
    goodRxSlug: 'osphena',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /menest|estratest|\beemt\b|covaryx|esterified estrogens|estrogens-methyltestosterone/i,
    goodRxSlug: 'menest',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /angeliq|drospirenone/i,
    goodRxSlug: 'angeliq',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /bijuva/i,
    goodRxSlug: 'bijuva',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /prefest|norgestimate/i,
    goodRxSlug: 'prefest',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /estring/i,
    goodRxSlug: 'estring',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /estradiol valerate/i,
    goodRxSlug: 'estradiol-valerate',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // "\bogen\b" (word boundary), not bare "ogen" -- the bare form matched the substring "ogen"
    // embedded inside "estrogen"/"estrogens" everywhere (an Angeliq/"gel"-class bug caught by a
    // full-formulary embedded-substring audit), silently shadowing the correctly-priced
    // Prempro/Premphase/Duavee/Premarin rules for any string mentioning "estrogens" that wasn't
    // already caught by a more specific rule earlier in the array.
    matches: /estropipate|\bogen\b/i,
    goodRxSlug: 'estropipate',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Bare "progesterone" (the progestogen-cell inn) means ORAL micronized progesterone here.
    // Broadened 2026-07-09 to catch the bare inn, then narrowed same-day (code review) to exclude
    // non-oral forms (Crinone gel, vaginal suppository, Endometrin insert, injection oil) and combos
    // (Bijuva estradiol/progesterone) that would otherwise be mispriced as the 100mg oral capsule.
    // medroxyprogesterone has its own rule earlier, so first-match-wins keeps it unaffected.
    matches: /^(?!.*(vaginal|suppositor|\bgel\b|\binsert\b|crinone|endometrin|prochieve|intramuscular|injection|\boil\b|estradiol|bijuva)).*(progesterone|prometrium)/i,
    goodRxSlug: 'progesterone',
    costPlusPath: 'progesterone-100mg-capsule',
    goodRxPrice: { price: 31.54, quantity: '30 capsules, 100mg' },
    costPlusPrice: { price: 9.45, quantity: '30 capsules, 100mg' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    // "norethindrone.*5\s?mg" added 2026-07-16 -- a formulary source can name this drug
    // "norethindrone 5 mg tablet" without the word "acetate" even though 5mg is specifically the
    // acetate-salt strength (the plain/non-acetate form is 0.35mg, Ortho Micronor, a different
    // contraceptive-dose product). "norethindrone tablet \(generic\)" added 2026-08-05 -- PA
    // Medicaid's PDL lists a bare "Norethindrone Tablet" alongside "Gallifrey Tablet (norethindrone
    // acetate, brand)" in its PROGESTATIONAL AGENTS section (no strength stated); this app has no
    // contraception class, so every real occurrence of standalone norethindrone here is the
    // endometrial-protection acetate-salt dose, not the 0.35mg contraceptive product -- if a future
    // source names the 0.35mg product this bare, re-narrow this alternation.
    matches: /norethindrone acetate|norethindrone.*5\s?mg|norethindrone tablet \(generic\)/i,
    goodRxSlug: 'norethindrone',
    costPlusPath: 'norethindroneacetate-5mg-tablet',
    goodRxPrice: { price: 33.50, quantity: '30 tablets, 5mg' },
    costPlusPrice: { price: 8.48, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-06-30',
  },
  {
    matches: /^(?!.*oral solution).*(?:lisinopril|zestril|prinivil)/i,
    goodRxSlug: 'lisinopril',
    goodRxParams: 'label_override=lisinopril&form=tablet&dosage=10mg&quantity=30',
    costPlusPath: 'lisinopril-10mg-tablet',
    goodRxPrice: { price: 14.56, quantity: '30 tablets, 10mg' },
    costPlusPrice: { price: 5.39, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-07-01',
  },
  {
    matches: /^(?!.*(oral solution|amlodipine|lotrel)).*(?:benazepril|lotensin)/i,
    goodRxSlug: 'benazepril',
    goodRxParams: 'label_override=benazepril&form=tablet&dosage=10mg&quantity=30',
    costPlusPath: 'benazeprilhcl-10mg-tablet',
    goodRxPrice: { price: 30.00, quantity: '30 tablets, 10mg' },
    costPlusPrice: { price: 5.79, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-07-01',
  },
  {
    matches: /^(?!.*oral solution).*(?:enalapril|vasotec)/i,
    goodRxSlug: 'enalapril',
    goodRxParams: 'label_override=enalapril&form=tablet&dosage=10mg&quantity=30',
    costPlusPath: 'enalaprilmaleate-10mg-tablet',
    goodRxPrice: { price: 27.65, quantity: '30 tablets, 10mg' },
    costPlusPrice: { price: 5.69, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-07-01',
  },
  {
    matches: /^(?!.*oral solution).*(?:ramipril|altace)/i,
    goodRxSlug: 'ramipril',
    goodRxParams: 'label_override=ramipril&form=capsule&dosage=10mg&quantity=30',
    costPlusPath: 'ramipril-10mg-capsule',
    goodRxPrice: { price: 28.00, quantity: '30 capsules, 10mg' },
    costPlusPrice: { price: 6.04, quantity: '30 capsules, 10mg' },
    pricesCapturedAt: '2026-07-01',
  },
  // ---- Remaining ACE inhibitors + ACE-adjacent alternatives (added 2026-07-16) ----
  // Same "user UAT sweep, alternatives list" pass as the NSAID block above -- captopril,
  // fosinopril, moexipril, perindopril, quinapril, trandolapril were flagged as a gap back on
  // 2026-07-06 (see the KNOWN_UNPRICED_GAP history comment) but never actually priced. Cost Plus
  // prices are real, captured 2026-07-16; GoodRx omitted (pending -- see the NSAID block's note on
  // the "Press & Hold" bot-check blocking this session, not a confirmed-unavailable case).
  {
    // Combo -- must precede the plain fosinopril rule below.
    matches: /fosinopril.*hydrochlorothiazide|fosinopril.*hctz|monopril hct/i,
    goodRxSlug: 'fosinopril-hydrochlorothiazide',
    costPlusPath: 'fosinopril-sodium-hctz-10-12_5mg-tablet-monopril-hct',
    costPlusPrice: { price: 9.83, quantity: '10-12.5mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /fosinopril/i,
    goodRxSlug: 'fosinopril',
    costPlusPath: 'fosinopril-sodium-10mg-tablet-monopril',
    costPlusPrice: { price: 8.66, quantity: '10mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /captopril|capoten/i,
    goodRxSlug: 'captopril',
    costPlusPath: 'captopril-100mg-tablet-capoten',
    costPlusPrice: { price: 9.55, quantity: '100mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /moexipril|univasc/i,
    goodRxSlug: 'moexipril',
    costPlusPath: 'moexipril-hcl-15mg-tablet-univasc',
    costPlusPrice: { price: 37.29, quantity: '15mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /perindopril|aceon/i,
    goodRxSlug: 'perindopril',
    costPlusPath: 'perindopril-erbumine-2mg-tablet-aceon',
    costPlusPrice: { price: 22.39, quantity: '2mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Combo (verapamil ER) -- must precede the plain trandolapril rule below.
    matches: /trandolapril.*verapamil|tarka/i,
    goodRxSlug: 'trandolapril-verapamil',
    costPlusPath: 'trandolapril-verapamil-hcl-er-1-240mg-tablet-extended-release-tarka',
    costPlusPrice: { price: 157.52, quantity: '1-240mg extended-release tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /trandolapril|mavik/i,
    goodRxSlug: 'trandolapril',
    costPlusPath: 'trandolapril-1mg-tablet-mavik',
    costPlusPrice: { price: 6.97, quantity: '1mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Not carried by Cost Plus (search returns only an unrelated fuzzy match); GoodRx pending.
    matches: /quinapril|accupril/i,
    goodRxSlug: 'quinapril',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // ARNI, not a true ACE inhibitor, but appears as a covered alternative in some ACE guides.
    matches: /sacubitril|entresto/i,
    goodRxSlug: 'sacubitril-valsartan',
    costPlusPath: 'sacubitril-valsartan-24-26mg-tablet',
    costPlusPrice: { price: 9.04, quantity: '24-26mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // No Cost Plus match: not carried (searched "mometasone", "mometasone formoterol" -- only
    // topical/nasal mometasone forms exist there, no inhaler).
    matches: /dulera|mometasone.*formoterol/i,
    goodRxSlug: 'dulera',
    goodRxPrice: { price: 199.0, quantity: '1 inhaler, 200mcg/5mcg, 120 doses' },
    pricesCapturedAt: '2026-07-06',
  },
  {
    // No Cost Plus match: searched "umeclidinium" -- only the umeclidinium/vilanterol (Anoro)
    // combo is carried, not standalone umeclidinium (Incruse Ellipta).
    matches: /incruse|umeclidinium/i,
    goodRxSlug: 'incruse-ellipta',
    goodRxPrice: { price: 211.22, quantity: '1 inhaler, 62.5mcg, 30 blisters' },
    pricesCapturedAt: '2026-07-06',
  },
  {
    // No Cost Plus match: searched "revefenacin" -- no medications found.
    matches: /yupelri|revefenacin/i,
    goodRxSlug: 'yupelri',
    goodRxPrice: { price: 1654, quantity: '1 carton, 175mcg/3mL, 30 vials' },
    pricesCapturedAt: '2026-07-06',
  },
  {
    // No Cost Plus match: searched "aclidinium" -- no real aclidinium product (only an unrelated
    // umeclidinium/vilanterol fuzzy hit).
    matches: /tudorza/i,
    goodRxSlug: 'tudorza-pressair',
    goodRxPrice: { price: 322.15, quantity: '1 inhaler, 400mcg, 60 doses' },
    pricesCapturedAt: '2026-07-06',
  },
  {
    // No Cost Plus match: searched "mometasone" -- only topical/nasal forms carried, not the
    // Twisthaler. Doesn't collide with the Dulera rule above (that one requires "...formoterol").
    // Inhaler only: topical mometasone (cream/ointment/lotion/solution, "0.1%", "external") is a
    // different product and must not take the inhaler price (found adding MA dermatology, 2026-10-22).
    matches: /^(?!.*(cream|ointment|lotion|topical|external|0\.1 ?%|solution|nasal)).*(asmanex|mometasone furoate)/i,
    goodRxSlug: 'asmanex',
    goodRxPrice: { price: 143.06, quantity: '1 inhaler, 220mcg, 60 doses' },
    pricesCapturedAt: '2026-07-06',
  },
  {
    // No Cost Plus match: searched "ciclesonide" -- no medications found.
    matches: /alvesco|ciclesonide/i,
    goodRxSlug: 'alvesco',
    goodRxPrice: { price: 176.38, quantity: '1 inhaler, 160mcg' },
    pricesCapturedAt: '2026-07-06',
  },
  {
    // No Cost Plus match: searched "beclomethasone" -- only unrelated topical steroid fuzzy hits.
    matches: /qvar|beclomethasone/i,
    goodRxSlug: 'qvar',
    goodRxPrice: { price: 324.95, quantity: '1 redihaler, 80mcg, 10.6g' },
    pricesCapturedAt: '2026-07-06',
  },

  // ---- Diabetes + NSAID preferred agents (added 2026-07-09) ----
  // Every diabetes (metformin/GLP-1/SGLT2/insulin) and NSAID preferred agent across all 5 states
  // shipped link-only (no captured price) -- the 177-cell preferred-agent gap the 2026-07-09
  // validation run surfaced. Prices read off a real browser session (both vendors bot-block plain
  // fetch), ZIP 20009, on the capture date. GoodRx figure is the "Standard GoodRx price" unless a
  // manufacturer cash program is what the page surfaces (Jardiance/Lantus/Ozempic), matching the
  // existing inhaler rules' convention. Cost Plus omitted where the catalog genuinely doesn't carry
  // the drug (brand GLP-1s, brand SGLT2s, all insulins, OTC-strength ibuprofen) -- confirmed by
  // search, a documented outcome, not a research gap.
  {
    // Standalone metformin only. The negative lookahead excludes multi-ingredient combos
    // (Synjardy/Xigduo/Trijardy/Janumet/glipizide-metformin/pioglitazone-metformin/...) so they are
    // NOT priced as cheap plain metformin -- those fall through to the SGLT2 rules below (a
    // reasonable proxy, the SGLT2 is the costly component) or, for DPP4/SU/TZD combos, to the
    // no-price fallback (their pre-2026-07-09 behavior). Without this, ~50 covered combo names
    // showed $29.63, badly understating $300-600 brand combos.
    // "glucophage" added 2026-07-16 as a bare-brand-name alternative -- the bare brand mention
    // (no "metformin" substring at all) fell through this rule entirely before.
    matches: /^(?!.*\b(?:dapagliflozin|empagliflozin|canagliflozin|ertugliflozin|sitagliptin|saxagliptin|linagliptin|alogliptin|glipizide|glyburide|glimepiride|pioglitazone|rosiglitazone|repaglinide|nateglinide|synjardy|xigduo|trijardy|glyxambi|janumet|jentadueto|kazano|oseni|metaglip|glucovance|actoplus|kombiglyze|prandimet|invokamet|segluromet|qternmet|steglujan|soliqua)\b).*\bmetformin\b|^glucophage/i,
    goodRxSlug: 'metformin',
    goodRxParams: 'label_override=metformin&form=tablet&dosage=500mg&quantity=60',
    costPlusPath: 'metformin-500mg-tablet',
    goodRxPrice: { price: 29.63, quantity: '60 tablets, 500mg' },
    costPlusPrice: { price: 5.31, quantity: '30 tablets, 500mg' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    // Plain naproxen tablets only: delayed-release (EC-Naprosyn), ER and naproxen/esomeprazole
    // (Vimovo) price differently.
    matches: /^(?!.*(delayed|\bdr\b|\bec\b|ec-|esomeprazole|vimovo|extended|\ber\b|naprelan|sumatriptan|treximet)).*(naproxen|naprosyn|anaprox)/i,
    goodRxSlug: 'naproxen',
    goodRxParams: 'label_override=naproxen&form=tablet&dosage=500mg&quantity=60',
    costPlusPath: 'naproxen-500mg-tablet',
    goodRxPrice: { price: 30.71, quantity: '60 tablets, 500mg' },
    costPlusPrice: { price: 6.38, quantity: '30 tablets, 500mg' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    // No Cost Plus match: ibuprofen 600mg and 800mg both 404 -- Cost Plus doesn't carry the
    // OTC-adjacent Rx strengths. GoodRx-only by design. "\bibu\b" added 2026-07-16 to catch
    // formularies that abbreviate the generic-brand name as bare "IBU".
    // Plain ibuprofen only: hydrocodone/ibuprofen and ibuprofen/famotidine (Duexis) are different
    // products (found adding MA pain, 2026-10-22).
    matches: /^(?!.*(hydrocodone|famotidine|duexis|oxycodone)).*(ibuprofen|\bibu\b)/i,
    goodRxSlug: 'ibuprofen',
    goodRxParams: 'label_override=ibuprofen&form=tablet&dosage=600mg&quantity=30',
    goodRxPrice: { price: 29.65, quantity: '30 tablets, 600mg' },
    costPlusPath: 'ibuprofen-600mg-tablet',
    costPlusPrice: { price: 5.81, quantity: '30 tablets, 600mg' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    matches: /meloxicam|mobic/i,
    goodRxSlug: 'meloxicam',
    goodRxParams: 'label_override=meloxicam&form=tablet&dosage=15mg&quantity=30',
    costPlusPath: 'meloxicam-15mg-tablet',
    goodRxPrice: { price: 19.61, quantity: '30 tablets, 15mg' },
    goodRxVariants: { '7.5mg': { price: 26.27, quantity: '30 tablets, 7.5mg', path: 'meloxicam?label_override=meloxicam&form=tablet&dosage=7.5mg&quantity=30', capturedAt: '2026-11-04' } },
    costPlusPrice: { price: 5.38, quantity: '30 tablets, 15mg' },
    pricesCapturedAt: '2026-07-09',
  },
  // ---- Remaining oral NSAID alternatives (added 2026-07-16) ----
  // The 2026-07-16 UAT found ~19 real NSAID molecules (celecoxib + the "second-tier" oral NSAIDs)
  // with zero cash-link rule at all, referenced under ~200 different verbatim phrasings across the
  // 5 NSAID guides' alternatives lists (one per source PDF's own wording). Cost Plus prices below
  // are real, captured 2026-07-16 off a real browser session. GoodRx prices are OMITTED, not
  // confirmed-unavailable -- GoodRx's bot-check (a real "Press & Hold" CAPTCHA, not the usual
  // plain-fetch 403) blocked this session's attempts after one successful lookup (celecoxib:
  // $21.41, 30x200mg, standard price). Revisit to fill these in; do not treat the omission as
  // "Cost Plus only by design" the way the ibuprofen rule above is.
  {
    // Combo product -- must precede the plain diclofenac rule below (its name always contains
    // "diclofenac").
    matches: /diclofenac.*misoprostol|arthrotec/i,
    goodRxSlug: 'arthrotec',
    costPlusPath: 'diclofenac-misoprostol-50-0_2mg-tablet-delayed-release-arthrotec',
    costPlusPrice: { price: 16.83, quantity: '50-0.2mg tablets, delayed release' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Topical/gel forms (Voltaren Gel, Pennsaid) are a distinct product from the oral tablet --
    // must precede the plain diclofenac rule below.
    matches: /diclofenac.*(gel|topical|patch|solution)|voltaren gel|pennsaid/i,
    goodRxSlug: 'diclofenac',
    costPlusPath: 'diclofenac-sodium-0_10-solution-dropper-5-voltaren',
    costPlusPrice: { price: 9.02, quantity: '5mL dropper, 0.10% solution' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Diclofenac potassium (immediate-release, Cataflam/Zipsor/Lofena family) -- must precede the
    // plain diclofenac rule below since "potassium" is more specific.
    matches: /diclofenac potassium/i,
    goodRxSlug: 'diclofenac-potassium',
    costPlusPath: 'diclofenacpotassium-50mg-tablet',
    costPlusPrice: { price: 7.14, quantity: '30 tablets, 50mg' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Catch-all diclofenac (sodium DR/ER/unspecified salt) -- must stay after the three diclofenac
    // rules above so combo/topical/potassium forms don't fall through to this ER sodium price.
    // GoodRx price is the bare-slug default (75mg delayed-release, 60 tablets) -- a different
    // strength/form than the 100mg ER Cost Plus price, kept anyway per this file's existing
    // tolerance for representative same-molecule pricing across strengths.
    matches: /diclofenac/i,
    goodRxSlug: 'diclofenac-sodium',
    costPlusPath: 'diclofenacsodiumer-100mg-tablet',
    goodRxPrice: { price: 20.43, quantity: '60 tablets, 75mg delayed-release' },
    costPlusPrice: { price: 20.25, quantity: '100mg extended-release tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /celecoxib|celebrex/i,
    goodRxSlug: 'celecoxib',
    goodRxParams: 'label_override=celecoxib&form=capsule&dosage=200mg&quantity=30',
    costPlusPath: 'celecoxib-100mg-capsule',
    goodRxPrice: { price: 21.41, quantity: '30 capsules, 200mg' },
    costPlusPrice: { price: 5.83, quantity: '30 capsules, 100mg' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /etodolac|lodine/i,
    goodRxSlug: 'etodolac',
    costPlusPath: 'etodolac-200mg-capsule',
    costPlusPrice: { price: 10.14, quantity: '200mg capsule' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Confirmed 2026-08-11: Cost Plus doesn't carry fenoprofen at all (search returns no results).
    matches: /fenoprofen|nalfon/i,
    goodRxSlug: 'fenoprofen',
    goodRxPrice: { price: 86.32, quantity: '30 capsules, 400mg' },
    pricesCapturedAt: '2026-08-11',
  },
  {
    matches: /flurbiprofen|ansaid|lurbiro/i,
    goodRxSlug: 'flurbiprofen',
    costPlusPath: 'flurbiprofen-100mg-tablet-ansaid',
    costPlusPrice: { price: 14.80, quantity: '100mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Immediate-release only -- Cost Plus's indomethacin ER (75mg) is a separate, unpriced product.
    matches: /indomethacin|indocin/i,
    goodRxSlug: 'indomethacin',
    costPlusPath: 'indomethacin-25mg-capsule',
    costPlusPrice: { price: 7.79, quantity: '25mg capsule' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Extended-release only -- must precede the plain ketoprofen rule below. Cost Plus doesn't
    // carry the immediate-release 50/75mg capsule at all (confirmed by search), only this ER form,
    // which is priced much higher -- do not let the bare "ketoprofen" rule below inherit this price.
    matches: /ketoprofen.*(er|extended)/i,
    goodRxSlug: 'ketoprofen',
    costPlusPath: 'ketoprofen-200-mg-capsule-extended-release-24-hour',
    costPlusPrice: { price: 170.98, quantity: '200mg extended-release capsule' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Immediate-release: Cost Plus doesn't carry it (confirmed by search) -- GoodRx-link-only for
    // now (see the block comment above; this is a tool-outage gap, not a confirmed unavailability).
    matches: /ketoprofen/i,
    goodRxSlug: 'ketoprofen',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /ketorolac|toradol/i,
    goodRxSlug: 'ketorolac',
    costPlusPath: 'KetorolacTromethamine-10mg-Tablet',
    costPlusPrice: { price: 6.72, quantity: '10mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /nabumetone|relafen/i,
    goodRxSlug: 'nabumetone',
    costPlusPath: 'nabumetone-500mg-tablet',
    costPlusPrice: { price: 7.14, quantity: '500mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /oxaprozin|daypro|coxanto/i,
    goodRxSlug: 'oxaprozin',
    costPlusPath: 'oxaprozin-600mg-tablet-daypro',
    costPlusPrice: { price: 12.07, quantity: '600mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /piroxicam|feldene/i,
    goodRxSlug: 'piroxicam',
    costPlusPath: 'piroxicam-10mg-capsule-feldene',
    costPlusPrice: { price: 7.76, quantity: '10mg capsule' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /sulindac|clinoril/i,
    goodRxSlug: 'sulindac',
    costPlusPath: 'sulindac-150mg-tablet-clinoril',
    costPlusPrice: { price: 9.97, quantity: '150mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /mefenamic acid|ponstel/i,
    goodRxSlug: 'mefenamic-acid',
    costPlusPath: 'mefenamic-acid-250mg-capsule-ponstel',
    costPlusPrice: { price: 21.56, quantity: '250mg capsule' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /diflunisal|dolobid/i,
    goodRxSlug: 'diflunisal',
    costPlusPath: 'diflunisal-500mg-tablet-dolobid',
    costPlusPrice: { price: 27.94, quantity: '500mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /tolmetin|tolectin/i,
    goodRxSlug: 'tolmetin',
    costPlusPath: 'tolmetin-sodium-400mg-capsule-tolectin-ds',
    costPlusPrice: { price: 114.19, quantity: '400mg capsule' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Not carried by Cost Plus (confirmed by search -- returns only an unrelated fuzzy match).
    // GoodRx-link-only for now; see the block comment above.
    matches: /meclofenamate|meclomen/i,
    goodRxSlug: 'meclofenamate',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Not carried by Cost Plus (confirmed by search -- returns only an unrelated fuzzy match).
    // GoodRx-link-only for now; see the block comment above.
    matches: /salsalate/i,
    goodRxSlug: 'salsalate',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /\baspirin\b/i,
    goodRxSlug: 'aspirin',
    costPlusPath: 'aspirin-low-dose-81mg-tablet-delayed-release-aspirin-low-dose',
    costPlusPrice: { price: 5.21, quantity: '81mg delayed-release tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Combo rules must sit ABOVE the single-agent dapagliflozin/empagliflozin rules below --
    // "XIGDUO XR (dapagliflozin-metformin)" also matches /dapagliflozin|farxiga/i, so the single-
    // agent rule would otherwise shadow this one (first match wins; see the metformin negative-
    // lookahead rule above for the same class of bug this ordering avoids).
    // Dapagliflozin-metformin combo (Xigduo XR). Synjardy/Synjardy XR (empagliflozin-metformin),
    // Trijardy XR (empagliflozin-linagliptin-metformin), and Glyxambi (empagliflozin-linagliptin)
    // are not carried -- no generic empagliflozin exists yet (matches the existing brand-only
    // Jardiance rule), so none of its combos are genericized either. GoodRx pending for those.
    matches: /xigduo/i,
    goodRxSlug: 'xigduo-xr',
    costPlusPath: 'dapagliflozin-metformin-hcl-er-5-500mg-extended-release-tablet',
    costPlusPrice: { price: 19.77, quantity: '5-500mg extended-release tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /synjardy|trijardy|glyxambi/i,
    goodRxSlug: 'synjardy',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Cost Plus slug carries the salt + brand suffix (dapagliflozin-propanediol-...-farxiga), not
    // the plain generic-name pattern -- see docs/lessons/cash-prices.md's Cost Plus slug scar tissue.
    matches: /dapagliflozin|farxiga/i,
    goodRxSlug: 'dapagliflozin',
    goodRxParams: 'label_override=dapagliflozin&form=tablet&dosage=10mg&quantity=30',
    costPlusPath: 'dapagliflozin-propanediol-10mg-tablet-farxiga',
    goodRxPrice: { price: 20.15, quantity: '30 tablets, 10mg' },
    costPlusPrice: { price: 8.35, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    // Brand only (no generic empagliflozin in the US at capture time); Cost Plus doesn't carry it.
    // GoodRx surfaces the manufacturer cash price ($249) vs. $759.99 retail.
    matches: /empagliflozin|jardiance/i,
    goodRxSlug: 'jardiance',
    goodRxParams: 'label_override=jardiance&form=tablet&dosage=10mg&quantity=30',
    goodRxPrice: { price: 249.0, quantity: '30 tablets, 10mg (manufacturer cash price)' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    // Covers brand Lantus, biosimilar/interchangeable glargine (Basaglar, Semglee, glargine-yfgn,
    // "GLARGIN YFGN") and Toujeo (glargine U-300, same molecule + $35 program). Cost Plus doesn't
    // carry insulins. $35 is the Sanofi Insulins $35/30-day cap surfaced via GoodRx, which the
    // biosimilars match or beat. Negative lookahead excludes the Soliqua glargine-lixisenatide
    // fixed-dose combo (a GLP-1/insulin combo ~$600+, a different product) per code review.
    matches: /^(?!.*(lixisenatide|soliqua)).*(insulin glargine|glargin|lantus|basaglar|semglee|toujeo)/i,
    goodRxSlug: 'lantus',
    brand: /\blantus\b/i,
    goodRxPrice: { price: 35.0, quantity: '30-day supply, 100 units/mL (Sanofi $35 program / GoodRx)' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    // "admelog" added 2026-08-11 -- Admelog is insulin lispro (Humalog's follow-on/biosimilar);
    // most covered-name variants already spell out "insulin lispro" and matched here already, but
    // a bare "Admelog (rapid-acting)" phrasing (no "lispro" in the string) fell through to no
    // rule at all. Same Humalog price used as the molecule proxy, consistent with every other
    // Admelog variant already priced this way in this file.
    matches: /insulin lispro|humalog|lispro|lyumjev|admelog/i,
    goodRxSlug: 'humalog',
    goodRxPrice: { price: 51.24, quantity: '1 vial, 10mL, 100 units/mL' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    // Apidra (insulin glulisine) -- a distinct rapid-acting insulin, not lispro or aspart. Cost
    // Plus doesn't carry any insulin (see note below); GoodRx blocked before a price could be
    // captured this session -- link-only for now.
    matches: /insulin glulisine|glulisine|apidra/i,
    goodRxSlug: 'apidra',
    pricesCapturedAt: '2026-08-11',
  },
  {
    matches: /insulin degludec|degludec|tresiba/i,
    goodRxSlug: 'tresiba',
    goodRxPrice: { price: 141.54, quantity: '1 vial, 10mL, 100 units/mL' },
    pricesCapturedAt: '2026-07-09',
  },
  // Cost Plus doesn't carry any brand insulin (confirmed by direct search 2026-07-16 for insulin
  // aspart and Humulin specifically; the finding matches this file's existing "Cost Plus doesn't
  // carry insulins" note on the Lantus/Humalog/Tresiba rules above, so the remaining brand
  // families below aren't re-verified individually). GoodRx pending for all -- see the NSAID
  // block's note on the session-wide bot-check.
  {
    matches: /insulin aspart|novolog|novorapid|merilog/i,
    goodRxSlug: 'novolog',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /humulin/i,
    goodRxSlug: 'humulin',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Broadened 2026-08-11 to also catch "Insulin Regular, Human (rDNA origin)" phrasing (Medi-Cal
    // Rx's CDL wording for the same drug Novolin R brands) -- real GoodRx standard price captured
    // this session (novolin-r slug resolved cleanly, no bot-check).
    matches: /novolin|insulin regular,? human/i,
    goodRxSlug: 'novolin-r',
    goodRxPrice: { price: 60.9, quantity: '1 vial, 10mL, 100 units/mL' },
    pricesCapturedAt: '2026-08-11',
  },
  {
    matches: /fiasp/i,
    goodRxSlug: 'fiasp',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /insulin detemir|levemir|detemir/i,
    goodRxSlug: 'levemir',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /soliqua|lixisenatide/i,
    goodRxSlug: 'soliqua',
    pricesCapturedAt: '2026-07-16',
  },
  // ---- Remaining diabetes alternatives (added 2026-07-16) ----
  // Same user UAT sweep as the blocks above. Cost Plus prices are real, captured 2026-07-16;
  // GoodRx omitted (pending -- see the NSAID block's note on the session-wide bot-check).
  // Confirmed by search: Cost Plus does not carry ANY brand insulin (matches the existing
  // "Cost Plus doesn't carry insulins" note on the Lantus/Humalog/Tresiba rules above) --
  // NovoLog/insulin aspart, the Humulin family, the Novolin family, Fiasp, Levemir, Lyumjev,
  // Soliqua, and Merilog all confirmed not carried by direct search. Left without a rule at all
  // (GoodRx-pending) rather than a no-price rule, matching the existing insulin rules' convention.
  {
    // Cost Plus doesn't carry brand GLP-1/GIP agents (matches the existing Ozempic/Trulicity
    // pattern above).
    matches: /tirzepatide|mounjaro|zepbound/i,
    goodRxSlug: 'mounjaro',
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /exenatide|byetta|bydureon/i,
    goodRxSlug: 'exenatide',
    costPlusPath: 'exenatide-5mcg_0_02ml-solution-pen-injector-1_2',
    costPlusPrice: { price: 625.65, quantity: '1.2mL pen-injector, 5mcg/0.02mL' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Cost Plus doesn't carry canagliflozin (search returns only an unrelated fuzzy match to
    // dapagliflozin/Farxiga); GoodRx pending.
    matches: /canagliflozin|invokana/i,
    goodRxSlug: 'canagliflozin',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Combo -- must precede the bare glipizide rule below.
    matches: /glipizide.*metformin|metaglip/i,
    goodRxSlug: 'glipizide-metformin',
    costPlusPath: 'glipizide-metformin-hcl-2_5-250mg-tablet-metaglip',
    costPlusPrice: { price: 9.28, quantity: '2.5-250mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /glipizide.*(xl|extended.release)|glucotrol xl/i,
    goodRxSlug: 'glipizide-er',
    costPlusPath: 'glipizide-extended-release-10mg-tablet',
    costPlusPrice: { price: 7.35, quantity: '10mg extended-release tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /glipizide|glucotrol/i,
    goodRxSlug: 'glipizide',
    costPlusPath: 'glipizide-10mg-tablet',
    costPlusPrice: { price: 5.79, quantity: '10mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Combo -- must precede the bare glyburide rule below.
    matches: /glyburide.*metformin|glucovance/i,
    goodRxSlug: 'glyburide-metformin',
    costPlusPath: 'glyburide-metformin-5mg-500mg-tablet',
    costPlusPrice: { price: 11.00, quantity: '5-500mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /glyburide.*micronized|glynase/i,
    goodRxSlug: 'glyburide-micronized',
    costPlusPath: 'glyburide-micronized-3mg-tablet-glynase',
    costPlusPrice: { price: 7.62, quantity: '3mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /glyburide/i,
    goodRxSlug: 'glyburide',
    costPlusPath: 'glyburide-1_25mg-tablet',
    costPlusPrice: { price: 5.79, quantity: '1.25mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /glimepiride|amaryl/i,
    goodRxSlug: 'glimepiride',
    costPlusPath: 'glimepiride-1mg-tablet',
    costPlusPrice: { price: 5.34, quantity: '1mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Combo (glimepiride) -- must precede the pioglitazone-metformin and bare pioglitazone rules
    // below.
    matches: /pioglitazone.*glimepiride|duetact/i,
    goodRxSlug: 'pioglitazone-glimepiride',
    costPlusPath: 'pioglitazone-hcl-glimepiride-30-2mg-tablet-duetact',
    costPlusPrice: { price: 294.77, quantity: '30-2mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Combo (metformin) -- must precede the bare pioglitazone rule below.
    matches: /pioglitazone.*metformin|actoplus/i,
    goodRxSlug: 'pioglitazone-metformin',
    costPlusPath: 'pioglitazone-metformin-15mg-500mg-tablet',
    costPlusPrice: { price: 7.69, quantity: '15-500mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /pioglitazone|actos/i,
    goodRxSlug: 'pioglitazone',
    costPlusPath: 'pioglitazone-15mg-tablet',
    costPlusPrice: { price: 5.97, quantity: '15mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Combo -- must precede a bare sitagliptin rule if one is ever added.
    matches: /sitagliptin.*metformin|janumet/i,
    goodRxSlug: 'sitagliptin-metformin',
    costPlusPath: 'sitagliptin-phosphate-metformin-hcl-50-500mg-tablet',
    costPlusPrice: { price: 73.66, quantity: '50-500mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    matches: /sitagliptin|januvia/i,
    goodRxSlug: 'sitagliptin',
    costPlusPath: 'sitagliptin-phosphate-25mg-tablet',
    costPlusPrice: { price: 64.68, quantity: '25mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Not carried by Cost Plus (search returns zero/unrelated results); GoodRx pending.
    matches: /alogliptin/i,
    goodRxSlug: 'alogliptin-metformin',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Not carried by Cost Plus (search returns only unrelated sitagliptin fuzzy matches); GoodRx
    // pending.
    matches: /saxagliptin/i,
    goodRxSlug: 'saxagliptin-metformin',
    pricesCapturedAt: '2026-07-16',
  },
  {
    // Brand only; Cost Plus doesn't carry it. Standard GoodRx price, 1-carton (1-month) supply.
    matches: /dulaglutide|trulicity/i,
    goodRxSlug: 'trulicity',
    goodRxPrice: { price: 1052, quantity: '1 carton (4 pens), 0.75mg/0.5mL' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    matches: /liraglutide|victoza/i,
    goodRxSlug: 'victoza',
    goodRxPrice: { price: 154.2, quantity: '1 carton (3 pens), 18mg/3mL' },
    costPlusPath: 'liraglutide-18-mg_3ml-solution-pen-injector-9',
    costPlusPrice: { price: 129.2, quantity: '1 carton (3 pens), 18mg/3mL' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    // Oral semaglutide -- MUST precede the injectable Ozempic rule below so oral cells don't route
    // to the pen. Cost Plus doesn't carry it.
    matches: /rybelsus|semaglutide.*oral|oral.*semaglutide/i,
    goodRxSlug: 'rybelsus',
    goodRxPrice: { price: 1065, quantity: '30 tablets, 3mg' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    // Injectable semaglutide. GoodRx migrated its Ozempic page to the new oral tablet and gates the
    // pen behind a form switch; $199 is the NovoCare 1-month pen cash price the page surfaces (vs.
    // ~$950 standard). Cost Plus doesn't carry it.
    matches: /semaglutide|ozempic/i,
    goodRxSlug: 'ozempic',
    goodRxPrice: { price: 199, quantity: '1 pen, 1-month supply (NovoCare cash price via GoodRx)' },
    pricesCapturedAt: '2026-07-09',
  },

  // ---- Non-diabetes/NSAID straggler preferred agents (added 2026-07-09) ----
  // The last 7 preferred-agent cells with no captured price after the diabetes/NSAID sweep above:
  // vaginal estradiol (4), ipratropium (2), oral conjugated estrogens (1). Same real browser
  // session, same capture date.
  {
    // Vaginal estradiol insert/tablet/cream (generic Vagifem/Yuvafem/Estrace Vaginal). Placed after
    // the transdermal/patch estradiol rules above so it only catches the vaginal phrasing.
    matches: /estradiol vaginal|vaginal.*estradiol|vagifem|yuvafem|imvexxy/i,
    goodRxSlug: 'estradiol',
    goodRxParams: 'form=insert&label_override=estradiol',
    goodRxPrice: { price: 159.35, quantity: '24 inserts, 10mcg (generic Vagifem/Yuvafem)' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    // Both ipratropium cells resolve by the bare name "ipratropium bromide" (coveredDrugNames keys
    // off inn/brand, not strength) so one rule serves both. Priced as the generic nebulizer solution
    // (0.02%, 25 vials, $33.96) -- the common multisource form. The brand Atrovent HFA aerosol
    // (17mcg inhaler) runs ~$233.92 standard; the name-based rule can't distinguish the two forms
    // (the logged "strength/form as a first-class field" limitation).
    matches: /ipratropium|atrovent/i,
    goodRxSlug: 'ipratropium',
    goodRxParams: 'form=vial&dosage=0.02%25&label_override=ipratropium-bromide',
    goodRxPrice: { price: 33.96, quantity: '25 vials, 0.02% (2.5mL nebulizer solution)' },
    pricesCapturedAt: '2026-07-09',
  },
  {
    // Brand only (no generic conjugated estrogens). Word order fixed 2026-07-16: some formulary
    // sources write "estrogens conjugated" (reversed), which the original "conjugated estrogen"
    // literal-order match silently missed. Cost Plus DOES carry Premarin (corrects the prior
    // "doesn't carry it" note -- that was true for the 0.625mg strength cited by the old GoodRx
    // rule, but the 0.3mg product is real and priced).
    matches: /conjugated estrogen|estrogens? conjugated|premarin/i,
    goodRxSlug: 'premarin',
    goodRxParams: 'form=tablet&dosage=0.625mg&quantity=30&label_override=premarin',
    costPlusPath: 'premarin-0_3mg-tablet',
    goodRxPrice: { price: 99.0, quantity: '30 tablets, 0.625mg (GoodRx coupon)' },
    costPlusPrice: { price: 192.85, quantity: '0.3mg tablet' },
    pricesCapturedAt: '2026-07-16',
  },

  // ---- SSRIs (added 2026-07-29) ----
  // Closes the KNOWN_UNPRICED_GAP opened 2026-07-18 when ny-ssris shipped with zero cash-link
  // rules (headless run, GoodRx bot-blocked). A real browser session was available this run;
  // captured GoodRx + Cost Plus for all 6 SSRI molecules, which prices every ssri-oral cell
  // across all 7 shipped SSRI guides (NY/MA/MD/VA/IL/AL/PA) at once -- one drug-name universe
  // shared by every state's guide. Escitalopram's word boundary correctly excludes it from the
  // citalopram rule below (no \b between "es" and "citalopram").
  {
    matches: /\bsertraline\b|\bzoloft\b/i,
    goodRxSlug: 'sertraline',
    costPlusPath: 'sertraline-50mg-tablet',
    goodRxPrice: { price: 22.45, quantity: '30 tablets, 50mg' },
    costPlusPrice: { price: 5.69, quantity: '30 tablets, 50mg' },
    pricesCapturedAt: '2026-07-29',
  },
  {
    matches: /\bcitalopram\b|\bcelexa\b/i,
    goodRxSlug: 'citalopram',
    costPlusPath: 'CitalopramHydrobromide-10mg-Tablet',
    goodRxPrice: { price: 29.23, quantity: '30 tablets, 20mg' },
    costPlusPrice: { price: 5.45, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-07-29',
  },
  {
    matches: /\bescitalopram\b|\blexapro\b/i,
    goodRxSlug: 'escitalopram',
    costPlusPath: 'EscitalopramOxalate-10mg-Tablet',
    goodRxPrice: { price: 29.45, quantity: '30 tablets, 10mg' },
    costPlusPrice: { price: 6.24, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-07-29',
  },
  {
    // Daily capsules only: the 90 mg delayed-release weekly capsule is another product.
    matches: /^(?!.*(delayed|\bdr\b|weekly|\b90 ?mg)).*(\bfluoxetine\b|\bprozac\b)/i,
    goodRxSlug: 'fluoxetine',
    costPlusPath: 'fluoxetine-10mg-capsule',
    goodRxPrice: { price: 26.43, quantity: '30 capsules, 20mg' },
    costPlusPrice: { price: 5.38, quantity: '30 capsules, 10mg' },
    pricesCapturedAt: '2026-07-29',
  },
  {
    // GoodRx served a "Press & Hold" bot-check for this molecule this session (same intermittent
    // block documented elsewhere in this file) -- Cost Plus only, not a research gap.
    matches: /\bparoxetine\b|\bpaxil\b/i,
    goodRxSlug: 'paroxetine',
    costPlusPath: 'paroxetine-10mg-tablet',
    costPlusPrice: { price: 5.66, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-07-29',
  },
  {
    // Same GoodRx bot-check as paroxetine above. Cost Plus's lowest listed strength for this
    // molecule is 100mg (25mg/50mg also sold, not captured this pass).
    matches: /\bfluvoxamine\b|\bluvox\b/i,
    goodRxSlug: 'fluvoxamine',
    costPlusPath: 'fluvoxaminemaleate-100mg-tablet',
    costPlusPrice: { price: 8.55, quantity: '30 tablets, 100mg' },
    pricesCapturedAt: '2026-07-29',
  },

  // ---- Osteoporosis oral agents (added 2026-07-30) ----
  // Prices the oral-bisphosphonate and serm preferred-agent cells across all 5 osteoporosis guides
  // (NY/MA/MD/VA/IL). The other 3 classes' preferred agents (zoledronic acid/Reclast infusion,
  // denosumab/Prolia, teriparatide/Forteo, abaloparatide/Tymlos) are specialty injectables/infusions
  // with no Cost Plus listing (checked -- Cost Plus's bone-health category carries only alendronate
  // and raloxifene) and GoodRx bot-blocked this session (global "Access to this page has been
  // denied" after ~2 successful lookups, not a per-page block) before they could be captured --
  // logged to backlog.md as the remaining osteoporosis cash-price gap for a future browser session.
  {
    matches: /\balendronate\b|\bfosamax\b/i,
    goodRxSlug: 'alendronate',
    goodRxParams: 'dosage=70mg&form=tablet&quantity=4&label_override=alendronate',
    costPlusPath: 'alendronate-70mg-tablet4pack',
    goodRxPrice: { price: 29.3, quantity: '4 tablets, 70mg (once-weekly dosing)' },
    costPlusPrice: { price: 5.53, quantity: '4 tablets, 70mg (once-weekly dosing)' },
    pricesCapturedAt: '2026-07-30',
  },
  {
    matches: /\braloxifene\b|\bevista\b/i,
    goodRxSlug: 'raloxifene',
    goodRxParams: 'dosage=60mg&form=tablet&quantity=30&label_override=raloxifene',
    costPlusPath: 'raloxifenehcl-60mg-tablet',
    goodRxPrice: { price: 31.86, quantity: '30 tablets, 60mg' },
    costPlusPrice: { price: 8.42, quantity: '30 tablets, 60mg' },
    pricesCapturedAt: '2026-07-30',
  },
  {
    // Prolia + every denosumab biosimilar (Jubbonti/Wyost/Stoboclo/Osenvelt/Conexxence/Bomyntra/
    // Bildyos/Bosaya/Enoby/Ospomyv/Osvyrti/Xbryk/Jubereq/Ponlimsi/Xtrenbo/Bilprevda) share one
    // 60 mg/mL osteoporosis-strength price -- the bare `goodrx.com/prolia` slug landed on the exact
    // right product (1 syringe, 60 mg/mL) by default, no params needed. Excludes Xgeva: same
    // molecule but a different 120 mg/1.7 mL oncology-dosing product at a different price point, not
    // the osteoporosis rankl-inhibitor cell. No Cost Plus listing (checked its bone-health category
    // 2026-07-30 -- doesn't carry any of the 3 specialty injectables/infusions in this class).
    matches:
      /^(?!.*\bxgeva\b).*(?:\bdenosumab\b|\bprolia\b|\bjubbonti\b|\bwyost\b|\bstoboclo\b|\bosenvelt\b|\bconexxence\b|\bbomyntra\b|\bbildyos\b|\bbosaya\b|\benoby\b|\bospomyv\b|\bosvyrti\b|\bxbryk\b|\bjubereq\b|\bponlimsi\b|\bxtrenbo\b|\bbilprevda\b)/i,
    goodRxSlug: 'prolia',
    brand: /\bprolia\b/i,
    goodRxPrice: { price: 1832.87, quantity: '1 syringe, 60mg/mL (osteoporosis dose; standard GoodRx price)' },
    pricesCapturedAt: '2026-08-02',
  },
  {
    // Teriparatide/Forteo/Bonsity (anabolic) -- Cost Plus's catalog picked this molecule up
    // sometime between 2026-07-30 (confirmed absent) and 2026-08-04 (confirmed present), same
    // 560 mcg/2.24 mL pen strength every formulary cell in this class prescribes. Covers the
    // generic ("teriparatide"), originator brand (Forteo), and the Pfizer authorized-generic-style
    // brand (Bonsity) name variants seen across the shipped osteoporosis guides. GoodRx was
    // session-wide "Access to this page has been denied" blocked from the first lookup this
    // session (harder than 2026-08-02's 2-lookup grace period), so no GoodRx price this pass --
    // Cost-Plus-only, same pattern as the paroxetine/fluvoxamine SSRI rules. Abaloparatide/Tymlos
    // (a related but distinct anabolic) still has no Cost Plus listing -- checked separately.
    matches: /\bteriparatide\b|\bforteo\b|\bbonsity\b/i,
    goodRxSlug: 'teriparatide',
    costPlusPath: 'teriparatide-560-mcg_2_24ml-solution-pen-injector-2_24',
    costPlusPrice: { price: 775.15, quantity: '1 pen-injector, 560 mcg/2.24 mL' },
    pricesCapturedAt: '2026-08-04',
  },
  {
    // Atelvia/delayed-release risedronate -- a genuinely different product (35mg once-weekly
    // delayed-release tablet) with its own real Cost Plus price, captured the same session as the
    // bare risedronate rule below. Caught by Codex review 2026-08-05: the original bare
    // `\brisedronate\b` rule's own comment said Atelvia "should not be folded into" the 5mg-daily
    // rule, but the regex did exactly that -- every covered name mentioning "delayed-release" or
    // "Atelvia" also contains the word "risedronate" and matched the bare rule first, showing the
    // $31.54/30-tablet-5mg price for a 4-tablet/35mg-DR product. Placed before the bare rule so
    // Atelvia/DR names route here instead. Multi-strength alternatives that mention
    // "delayed-release" alongside other strengths (e.g. "risedronate sodium (35 mg weekly, 5 mg
    // daily, 150 mg monthly, delayed-release 35 mg)") are inherently ambiguous about which single
    // strength to represent -- treated as DR since that's the most specific term present.
    // Risedronate only: a bare "delayed-release" match also caught DR naproxen, fluoxetine, diclofenac
    // and every PPI (Codex, 2026-11-06).
    matches: /atelvia|risedronate.*(delayed.release|\bdr\/ec\b|\btbec\b)|(delayed.release|\bdr\/ec\b|\btbec\b).*risedronate/i,
    goodRxSlug: 'atelvia',
    costPlusPath: 'risedronate-sodium-35mg-tablet-atelvia',
    costPlusPrice: { price: 101.53, quantity: '4 tablets, 35mg delayed-release (once-weekly dosing)' },
    pricesCapturedAt: '2026-08-05',
  },
  {
    // Risedronate/Actonel oral-bisphosphonate -- Cost Plus carries the daily-dose 5mg strength
    // (30 tablets) as the representative price, same convention as alendronate/raloxifene above.
    // GoodRx session-wide blocked ("Access to this page has been denied" from the first lookup),
    // Cost-Plus-only this pass. The Atelvia/delayed-release rule above claims that variant first.
    matches: /\brisedronate\b|\bactonel\b/i,
    goodRxSlug: 'risedronate',
    costPlusPath: 'risedronate-sodium-5mg-tablet-actonel',
    costPlusPrice: { price: 31.54, quantity: '30 tablets, 5mg (daily-dosing strength)' },
    pricesCapturedAt: '2026-08-05',
  },
  {
    // Ibandronate/Boniva oral-bisphosphonate -- Cost Plus's only listing is the once-monthly 150mg
    // dose-pack-of-3 (a 3-month supply, oral tablet). GoodRx session-wide blocked, Cost-Plus-only
    // this pass. Route-of-administration exclusion: several covered names explicitly describe IV/
    // injectable ibandronate ("ibandronate IV (injectable)", "Ibandronate Syringe, Ibandronate
    // Vial", "ibandronate sodium (oral and IV, generic Boniva)") -- Cost Plus does not carry that
    // formulation (confirmed 2026-08-05, only the oral dose-pack appears), so pricing those as the
    // cheap oral tablet would misrepresent a different, unpriced product. Excludes any name
    // mentioning iv/injection/injectable/syringe/vial; those fall through to the unpriced gap
    // instead. Same route-mismatch caution as the Reclast/Zometa and Respimat/HandiHaler traps
    // documented in docs/lessons/cash-prices.md.
    matches: /^(?!.*\b(?:iv|injection|injectable|syringe|vial)\b).*(?:\bibandronate\b|\bboniva\b)/i,
    goodRxSlug: 'ibandronate',
    costPlusPath: 'ibandronate-sodium-150mg-tablet-dose-pack-3-boniva',
    costPlusPrice: { price: 8.51, quantity: '1 dose pack of 3 tablets, 150mg (3-month supply)' },
    pricesCapturedAt: '2026-08-05',
  },
  {
    // Zoledronic acid/Reclast (iv-bisphosphonate) -- GoodRx access recovered this session after 7
    // consecutive sessions of a hard block. The bare `goodrx.com/zoledronic-acid` slug resolved to
    // the correct osteoporosis-strength product this time ("Zoledronic Acid 100mL of 5mg/100mL, 1
    // bottle of infusion") -- explicit params pin that exact strength/quantity down regardless, so
    // a future session's default doesn't drift back to the WRONG oncology-dose product (4mg/5mL
    // Zometa-equivalent) the way the bare slug did on 2026-08-02. Excludes any covered name that
    // explicitly states the 4mg oncology/Paget's/malignancy dose or names Zometa -- those are a
    // real, distinct, unpriced product (see the "Zoledronic acid 4 mg" MassHealth alternative,
    // billed as MB/hospital-administered for Paget's/malignancy, not this osteoporosis price). No
    // Cost Plus listing (checked its bone-health category repeatedly since 2026-07-30, unchanged).
    matches: /^(?!.*\b(?:zometa|4\s*mg|oncology|malignan)\b).*(?:\bzoledronic acid\b|\breclast\b)/i,
    goodRxSlug: 'zoledronic-acid',
    goodRxParams: 'dosage=5mg%2F100ml&form=solution&quantity=1&label_override=zoledronic-acid',
    goodRxPrice: { price: 81.49, quantity: '1 bottle, 5mg/100mL IV infusion (once-yearly osteoporosis dose)' },
    pricesCapturedAt: '2026-08-09',
  },
  {
    // Abaloparatide/Tymlos (anabolic) -- same GoodRx-access recovery as zoledronic acid above. The
    // bare `goodrx.com/abaloparatide` slug landed directly on the Tymlos page at its correct FDA-
    // labeled strength (80 mcg/dose pen, 1.56 mL), no wrong-product risk observed. No Cost Plus
    // listing (checked its bone-health category repeatedly since 2026-07-30, unchanged).
    matches: /\babaloparatide\b|\btymlos\b/i,
    goodRxSlug: 'abaloparatide',
    goodRxPrice: { price: 3030, quantity: '1 pen, 1.56mL of 80mcg/dose (standard GoodRx price)' },
    pricesCapturedAt: '2026-08-09',
  },
  {
    // Apixaban/Eliquis (DOAC) -- brand-only, no generic on the market as of this capture (the
    // al-doac proof guide's gather confirmed this across all 3 AL payers). Both prices are for
    // the correct 5mg/60ct standard AFib/VTE treatment dose -- unlike rivaroxaban below, Cost
    // Plus's Eliquis listing has both 2.5mg and 5mg strengths, so no dose-mismatch trap here.
    // Cost Plus price is a manufacturer-subsidized (Bristol Myers Squibb) direct-to-patient rate.
    matches: /\bapixaban\b|\beliquis\b/i,
    goodRxSlug: 'eliquis',
    goodRxParams: 'label_override=apixaban&form=tablet&dosage=5mg&quantity=60',
    // Cost Plus dropped Eliquis from its price list by 2026-11-02 (scripts/costplus.mjs: DEAD), so
    // the Cost Plus link and its $345 manufacturer-subsidized price were removed.
    goodRxPrice: { price: 347.76, quantity: '60 tablets, 5mg (standard GoodRx price)' },
    pricesCapturedAt: '2026-08-21',
  },
  {
    // Dabigatran/Pradaxa generic (DOAC) -- true AB-rated generic available at all 3 therapeutic
    // strengths (75/110/150mg), unlike rivaroxaban's generic below which is only sold at the
    // low antiplatelet dose. Cost Plus's price calculator shows one flat price across all 3
    // strengths. GoodRx re-blocked ("Access to this page has been denied") before a price could
    // be captured this session -- Cost-Plus-only for now.
    matches: /\bdabigatran\b|\bpradaxa\b/i,
    goodRxSlug: 'pradaxa',
    costPlusPath: 'dabigatran-etexilate-mesylate-75mg-bottle-of-capsules-60-pradaxa',
    costPlusPrice: { price: 19.28, quantity: '60 capsules, 75mg (generic for Pradaxa)' },
    pricesCapturedAt: '2026-08-21',
  },
  {
    // Warfarin (generic for Coumadin) -- the old-line comparator/alternative in the DOAC class,
    // surfaced first by the ny-doac guide (2026-09-07); no dose-mismatch trap, a true AB-rated
    // generic at the standard 10mg anticoagulation dose on both sources.
    matches: /\bwarfarin\b|\bjantoven\b/i,
    goodRxSlug: 'warfarin',
    goodRxParams: 'label_override=warfarin&form=tablet&dosage=10mg&quantity=30',
    costPlusPath: 'warfarin-10mg-tablet',
    goodRxPrice: { price: 29.34, quantity: '30 tablets, 10mg (standard GoodRx price)' },
    costPlusPrice: { price: 6.62, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-09-07',
  },
  // ---- Cost Plus-only rules (added 2026-11-02 from scripts/costplus.mjs, which reads Cost Plus's
  // own price list). Each is a preferred pick with no prior rule; GoodRx prices were read the same
  // day in a real Chrome session at the pinned dosage (the clindamycin gel and tretinoin cream
  // pages were not checked, so those keep a link without a GoodRx price). Each regex is narrowed to the listed product's
  // form and excludes the combos/forms a priced molecule shares (docs/lessons/cash-prices.md, combo-drug trap). ----
  {
    matches: /^(?!.*(\bER\b|\bXL\b|extended|ditropan xl|\bgel\b|gelnique|patch|oxytrol|syrup|solution)).*oxybutynin/i,
    goodRxSlug: 'oxybutynin',
    goodRxParams: 'label_override=oxybutynin&form=tablet&dosage=5mg&quantity=30',
    goodRxPrice: { price: 29.43, quantity: '30 tablets, 5mg' },
    costPlusPath: 'oxybutyninchloride-5mg-tablet',
    costPlusPrice: { price: 5.98, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-11-02',
  },
  {
    matches: /^(?!.*(capsule|solution)).*(tizanidine|zanaflex)/i,
    goodRxSlug: 'tizanidine',
    goodRxParams: 'label_override=tizanidine&form=tablet&dosage=4mg&quantity=30',
    goodRxPrice: { price: 29.19, quantity: '30 tablets, 4mg' },
    costPlusPath: 'tizanidine-4mg-tablet',
    costPlusPrice: { price: 5.62, quantity: '30 tablets, 4mg' },
    pricesCapturedAt: '2026-11-02',
  },
  {
    // Clindamycin 1% gel alone: not the clindamycin/benzoyl peroxide or /tretinoin combos, and not
    // the oral capsules, lotion, foam, solution or pledgets. The capture is the twice-daily
    // Cleocin-T-type gel; once-daily (Clindagel-type) gel is not AB-substitutable, so it stays a gap.
    matches: /^(?!.*(benzoyl|peroxide|tretinoin|adapalene|ziana|veltin|onexton|benzaclin|duac|acanya|neuac|cabtreo|capsule|oral|lotion|foam|solution|pledget|swab|vaginal|cleocin|clindagel|once[- ]daily(?! or twice))).*clindamycin.*\bgel\b/i,
    goodRxSlug: 'clindamycin-phosphate',
    costPlusPath: 'clindamycinphosphate-0_01-gel',
    costPlusPrice: { price: 10.67, quantity: '60 g, 1% gel' },
    pricesCapturedAt: '2026-11-02',
  },
  {
    // Tazarotene 0.1% cream only (not the gel, foam, lotion or the halobetasol combo).
    matches: /^(?!.*(gel|foam|lotion|arazlo|duobrii|halobetasol)).*tazarotene.*cream/i,
    goodRxSlug: 'tazarotene',
    costPlusPath: 'tazarotene-0_10-tube-of-cream-30-tazorac',
    costPlusPrice: { price: 37.38, quantity: '30 g, 0.1% cream' },
    pricesCapturedAt: '2026-11-02',
  },
  {
    // Tretinoin cream alone (not gel, microsphere, or the clindamycin/BPO combos).
    matches: /^(?!.*(clindamycin|benzoyl|ziana|veltin|twyneo|cabtreo|\bgel\b|micro|lotion|oral|capsule|altreno|arazlo)).*tretinoin.*cream/i,
    goodRxSlug: 'tretinoin',
    costPlusPath: 'tretinoin-0_025-cream-20g',
    costPlusPrice: { price: 14.17, quantity: '20 g, 0.025% cream' },
    pricesCapturedAt: '2026-11-02',
  },
  // Clindamycin 1% topical solution alone (added 2026-12-05): not the combos, gel, lotion, foam,
  // pledgets, oral/vaginal/injectable forms or brand-led Cleocin names.
  {
    matches: /^(?!\s*cleocin)(?!.*(benzoyl|peroxide|tretinoin|adapalene|ziana|veltin|onexton|benzaclin|duac|acanya|neuac|cabtreo|capsule|oral|\bgel\b|lotion|foam|pledget|swab|vaginal|inject|\bbrand\b)).*clindamycin.*\bsolution\b/i,
    goodRxSlug: 'clindamycin-phosphate',
    costPlusPath: 'clindamycin-phosphate-1-bottle-of-solution-30-cleocin-t',
    costPlusPrice: { price: 9.07, quantity: '30 mL, 1% solution' },
    pricesCapturedAt: '2026-12-05',
  },
  // Hydrocortisone 2.5% cream alone (added 2026-12-05). The name must say cream, so oral Cortef
  // and a bare INN never match; other esters (butyrate, valerate, acetate), combos, 1%/0.5% and
  // brand-led names stay gaps.
  {
    matches: /^(?!\s*(hytone|cortef))(?!.*(butyrate|valerate|acetate|probutate|pramoxine|iodoquinol|neomycin|polymyxin|bacitracin|ciprofloxacin|clioquinol|lidocaine|urea|aloe|\b1%|\b0\.5%|ointment|lotion|gel\b|tablet|oral|rectal|enema|suppos|\bbrand\b)).*\bhydrocortisone\b.*\bcream\b/i,
    goodRxSlug: 'hydrocortisone',
    costPlusPath: 'hydrocortisone-2_5percent-tube-of-cream-30',
    costPlusPrice: { price: 7.79, quantity: '30 g tube, 2.5% cream' },
    pricesCapturedAt: '2026-12-05',
  },
  {
    matches: /^(?!.*(chlorthalidone|tenoretic|solution)).*(atenolol|tenormin)/i,
    goodRxSlug: 'atenolol',
    goodRxParams: 'label_override=atenolol&form=tablet&dosage=50mg&quantity=30',
    goodRxPrice: { price: 29.22, quantity: '30 tablets, 50mg' },
    costPlusPath: 'atenolol-50mg-tablet',
    costPlusPrice: { price: 5.36, quantity: '30 tablets, 50mg' },
    pricesCapturedAt: '2026-11-02',
  },
  // Cost Plus price-list API only (no GoodRx read this run): the GoodRx link is the bare slug.
  // Clopidogrel has no fixed-dose combination on the US market.
  {
    // Extended-release tablets only: capsules, packets and liquids are other products at other prices.
    matches: /\bpotassium chloride\b(?!.*\b(solution|packet|capsule|liquid|effervescent)\b).*\btablet\b/i,
    goodRxSlug: 'potassium-chloride',
    costPlusPath: 'potassiumchlorideextendedreleaseer-20meq-tablet',
    costPlusPrice: { price: 7.76, quantity: '30 tablets, 20mEq' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /\bclopidogrel\b|\bplavix\b/i,
    goodRxSlug: 'clopidogrel',
    costPlusPath: 'clopidogrel-75mg-tablet',
    costPlusPrice: { price: 5.86, quantity: '30 tablets, 75mg' },
    pricesCapturedAt: '2026-12-02',
  },
  // Generic tablets only: the Buspar brand line stays an unpriced gap.
  {
    matches: /^(?!.*\b(buspar|brand)\b).*\bbuspirone\b/i,
    goodRxSlug: 'buspirone',
    costPlusPath: 'buspironehcl-7_5mg-tablet',
    costPlusPrice: { price: 7.42, quantity: '30 tablets, 7.5mg' },
    pricesCapturedAt: '2026-12-02',
  },
  // Rx delayed-release capsules only. ODT, suspension, OTC 24HR, brand Prevacid and the
  // Prevpac/Talicia combinations stay gaps; dexlansoprazole never matches \blansoprazole\b.
  {
    matches: /^(?!\s*prevacid)(?!.*(all forms|disintegrat|\bODT\b|solutab|suspension|dispersible|tablet|\bOTC\b|24\s?HR|amoxicillin|clarithromycin|prevpac|\bbrand\b)).*\blansoprazole\b/i,
    goodRxSlug: 'lansoprazole',
    costPlusPath: 'lansoprazoledr-30mg-capsule',
    costPlusPrice: { price: 6.9, quantity: '30 capsules, 30mg' },
    pricesCapturedAt: '2026-12-03',
  },
  // Immediate-release tablets only. Every ER/XR/besylate/capsule name, and any name that
  // mixes IR with ER, stays with the ER capsule rule or the gap list.
  {
    matches: /^(?!.*(desvenlafaxine|pristiq|effexor|\bER\b|\bXR\b|extended|besylate|112\.5|\bcaps?(ule)?s?\b|\bbrand\b)).*\bvenlafaxine\b.*\b(tablets?|tabs?|IR|immediate)\b/i,
    goodRxSlug: 'venlafaxine',
    costPlusPath: 'venlafaxine-37_5mg-tablet',
    costPlusPrice: { price: 5.91, quantity: '30 tablets, 37.5mg' },
    pricesCapturedAt: '2026-12-03',
  },
  // Generic nizatidine capsules (150 mg; 300 mg is a strength variant). Brand-led Axid names stay gaps.
  {
    matches: /^(?!\s*axid)(?!.*(solution|liquid|\bbrand\b)).*\bnizatidine\b.*\bcaps?(ule)?s?\b/i,
    goodRxSlug: 'nizatidine',
    costPlusPath: 'nizatidine-150mg-capsule-axid',
    costPlusPrice: { price: 27.08, quantity: '30 capsules, 150mg' },
    pricesCapturedAt: '2026-12-04',
  },
  // Generic pimecrolimus 1% cream, its only form. Brand-led Elidel names stay gaps.
  {
    matches: /^(?!\s*elidel)(?!.*\bbrand\b).*\bpimecrolimus\b/i,
    goodRxSlug: 'pimecrolimus',
    costPlusPath: 'pimecrolimus-1-tube-of-cream-30-elidel',
    costPlusPrice: { price: 65.09, quantity: '30 g tube, 1%' },
    pricesCapturedAt: '2026-12-04',
  },
  // Clobetasol 0.05% cream alone. Multi-form names, emollient base, 0.025% (Impoyz) and
  // brand-led Temovate names stay gaps; a bare INN can't say its form, so it never matches.
  {
    matches: /^(?!\s*temovate)(?!.*(emollient|ointment|\boint\b|\bgel\b|lotion|foam|solution|\bsoln\b|shampoo|spray|0\.025|impoyz|\bbrand\b)).*\bclobetasol\b.*\bcream\b/i,
    goodRxSlug: 'clobetasol',
    costPlusPath: 'clobetasol-propionate-0_05-tube-of-cream-30g',
    costPlusPrice: { price: 7.14, quantity: '30 g tube, 0.05%' },
    pricesCapturedAt: '2026-12-04',
  },
  // Clobetasol 0.05% ointment alone (same exclusions, other way round).
  {
    matches: /^(?!\s*temovate)(?!.*(emollient|cream|\bgel\b|lotion|foam|solution|\bsoln\b|shampoo|spray|0\.025|impoyz|\bbrand\b)).*\bclobetasol\b.*\b(ointment|oint)\b/i,
    goodRxSlug: 'clobetasol',
    costPlusPath: 'clobetasol-propionate-0_05-tube-of-ointment-30g',
    costPlusPrice: { price: 6.78, quantity: '30 g tube, 0.05%' },
    pricesCapturedAt: '2026-12-04',
  },
  {
    matches: /^(?!.*(atenolol|tenoretic|azilsartan|edarbyclor|clonidine|metoprolol|lopressor|olmesartan|candesartan)).*(chlorthalidone|thalitone)/i,
    goodRxSlug: 'chlorthalidone',
    goodRxParams: 'label_override=chlorthalidone&form=tablet&dosage=25mg&quantity=30',
    goodRxPrice: { price: 29.45, quantity: '30 tablets, 25mg' },
    costPlusPath: 'chlorthalidone-25mg-tablet',
    costPlusPrice: { price: 5.85, quantity: '30 tablets, 25mg' },
    pricesCapturedAt: '2026-11-02',
  },
  {
    matches: /^(?!.*(solution)).*(vilazodone|viibryd)/i,
    goodRxSlug: 'vilazodone',
    goodRxParams: 'label_override=vilazodone&form=tablet&dosage=10mg&quantity=30',
    goodRxPrice: { price: 37.8, quantity: '30 tablets, 10mg' },
    costPlusPath: 'vilazodone-hcl-10mg-tablet',
    costPlusPrice: { price: 12.96, quantity: '30 tablets, 10mg' },
    pricesCapturedAt: '2026-11-02',
  },
  {
    matches: /^(?!.*(\bER\b|\bXR\b|extended|capsule)).*(trospium|sanctura)/i,
    goodRxSlug: 'trospium',
    goodRxParams: 'label_override=trospium&form=tablet&dosage=20mg&quantity=60',
    goodRxPrice: { price: 30.04, quantity: '60 tablets, 20mg' },
    costPlusPath: 'trospium-chloride-20mg-tablet-sanctura',
    costPlusPrice: { price: 14.03, quantity: '60 tablets, 20mg' },
    pricesCapturedAt: '2026-11-02',
  },
  {
    // Oral tablets only: not the ODT (Zydis), the long-acting injection, or the fluoxetine and
    // samidorphan combinations.
    matches: /^(?!.*(odt|disintegrat|zydis|inject|relprevv|pamoate|fluoxetine|symbyax|samidorphan|lybalvi|intramuscular|\bbrand\b)).*olanzapine/i,
    goodRxSlug: 'olanzapine',
    goodRxParams: 'label_override=olanzapine&form=tablet&dosage=5mg&quantity=30',
    goodRxPrice: { price: 29.45, quantity: '30 tablets, 5mg' },
    costPlusPath: 'olanzapine-5mg-tablet',
    costPlusPrice: { price: 6.21, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-11-02',
  },
  {
    matches: /^(?!.*(aspirin|ezetimibe|fenofibrate|niacin)).*(pravastatin|pravachol)/i,
    goodRxSlug: 'pravastatin',
    goodRxParams: 'label_override=pravastatin&form=tablet&dosage=40mg&quantity=30',
    goodRxPrice: { price: 16.37, quantity: '30 tablets, 40mg' },
    costPlusPath: 'pravastatin-40mg-tablet',
    costPlusPrice: { price: 6.3, quantity: '30 tablets, 40mg' },
    pricesCapturedAt: '2026-11-02',
  },
  // ---- Common-drug topics (added 2026-11-06): GoodRx via the user's Chrome, Cost Plus from its
  // price-list API. Each rule is narrowed to the captured form. ----
  {
    matches: /^(?!.*(ibuprofen|duexis|pepcid|\bbrand\b|calcium|suspension|solution|inject|\b40\b)).*famotidine/i,
    goodRxSlug: 'famotidine',
    goodRxParams: 'label_override=famotidine&form=tablet&dosage=20mg&quantity=60',
    goodRxPrice: { price: 17.03, quantity: '60 tablets, 20mg' },
    costPlusPath: 'famotidine-20mg-tablet',
    costPlusPrice: { price: 5.63, quantity: '60 tablets, 20mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // Generic tablets only: brand tablets, Tirosint capsules and the oral solutions price differently.
    matches: /^(?!.*(capsule|solution|tirosint|thyquidity|ermeza|synthroid|levoxyl|levo-t|unithroid|euthyrox|\bbrand\b)).*levothyroxine/i,
    goodRxSlug: 'levothyroxine',
    goodRxParams: 'label_override=levothyroxine&form=tablet&dosage=50mcg&quantity=30',
    goodRxPrice: { price: 30.84, quantity: '30 tablets, 50mcg' },
    costPlusPath: 'levothyroxine-50mcg-tablet',
    costPlusPrice: { price: 5.91, quantity: '30 tablets, 50mcg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    matches: /^(?!.*(cytomel|liomny|\bbrand\b|armour|levothyroxine|solution|\b5 mcg|\b50 mcg)).*liothyronine/i,
    goodRxSlug: 'liothyronine',
    goodRxParams: 'label_override=liothyronine&form=tablet&dosage=25mcg&quantity=30',
    goodRxPrice: { price: 32.78, quantity: '30 tablets, 25mcg' },
    costPlusPath: 'liothyronine-sodium-25mcg-tablet',
    costPlusPrice: { price: 8.98, quantity: '30 tablets, 25mcg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // Plain tablets; Rayos (delayed-release), solutions and dose packs are other products.
    matches: /^(?!.*(rayos|deltasone|\bbrand\b|delayed|solution|intensol|pack|methylpred|prednisolone)).*\bprednisone\b/i,
    goodRxSlug: 'prednisone',
    goodRxParams: 'label_override=prednisone&form=tablet&dosage=10mg&quantity=21',
    goodRxPrice: { price: 29.18, quantity: '21 tablets, 10mg' },
    costPlusPath: 'prednisone-10mg-tablet',
    costPlusPrice: { price: 5.51, quantity: '21 tablets, 10mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // Capsules only; amoxicillin-clavulanate, chewables, suspension and H. pylori kits are other products.
    matches: /^(?!.*(clav|augmentin|amoxil|\bbrand\b|chew|suspension|tablet|omeprazole|lansoprazole|vonoprazan|talicia|rifabutin|\bER\b|extended)).*amoxicillin/i,
    goodRxSlug: 'amoxicillin',
    goodRxParams: 'label_override=amoxicillin&form=capsule&dosage=500mg&quantity=30',
    goodRxPrice: { price: 29.79, quantity: '30 capsules, 500mg' },
    costPlusPath: 'amoxicillin-500mg-capsule-amoxil',
    costPlusPrice: { price: 6.73, quantity: '30 capsules, 500mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    matches: /^(?!.*(tablet|suspension|keflex|\bbrand\b|\b250\b|\b750\b)).*cephalexin/i,
    goodRxSlug: 'cephalexin',
    goodRxParams: 'label_override=cephalexin&form=capsule&dosage=500mg&quantity=28',
    goodRxPrice: { price: 27.49, quantity: '28 capsules, 500mg' },
    costPlusPath: 'cephalexin-500mg-capsule',
    costPlusPrice: { price: 7.5, quantity: '28 capsules, 500mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    matches: /^(?!.*(suspension|zithromax|\bbrand\b|packet|\bER\b|extended|ophthalmic|azasite|\b500\b|\b600\b)).*azithromycin/i,
    goodRxSlug: 'azithromycin',
    goodRxParams: 'label_override=azithromycin&form=tablet&dosage=250mg&quantity=6',
    goodRxPrice: { price: 29.35, quantity: '6 tablets, 250mg' },
    costPlusPath: 'azithromycin-250mg-pack-of-6-tablets-6',
    costPlusPrice: { price: 5.84, quantity: '6 tablets, 250mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // Hyclate and monohydrate are priced separately; branded and delayed-release doxycycline are other products.
    matches: /^(?!.*(doryx|acticlate|targadox|lymepak|mondoxyne|\bbrand\b|delayed|\bDR\b|monohydrate|tablet|periostat|vibramycin|\b20\b|\b40\b|\b50\b)).*doxycycline hyclate/i,
    goodRxSlug: 'doxycycline-hyclate',
    goodRxParams: 'label_override=doxycycline-hyclate&form=capsule&dosage=100mg&quantity=20',
    goodRxPrice: { price: 29.77, quantity: '20 capsules, 100mg' },
    costPlusPath: 'doxycyclinehyclate-100mg-capsule',
    costPlusPrice: { price: 7.26, quantity: '20 capsules, 100mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    matches: /^(?!.*(adoxa|monodox|mondoxyne|avidoxy|oracea|\bbrand\b|tablet|suspension|\b50\b|\b75\b|\b150\b)).*doxycycline monohydrate/i,
    goodRxSlug: 'doxycycline-monohydrate',
    goodRxParams: 'label_override=doxycycline-monohydrate&form=capsule&dosage=100mg&quantity=20',
    goodRxPrice: { price: 31.09, quantity: '20 capsules, 100mg' },
    costPlusPath: 'doxycyclinemonohydrate-100mg-capsule',
    costPlusPrice: { price: 7.74, quantity: '20 capsules, 100mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    matches: /^(?!.*(\bER\b|extended|ophthalmic|otic|suspension|drops|dexamethasone|hydrocortisone|\bcipro\b|\bbrand\b|\b250\b|\b750\b|inject|dextrose|infusion)).*ciprofloxacin/i,
    goodRxSlug: 'ciprofloxacin',
    goodRxParams: 'label_override=ciprofloxacin&form=tablet&dosage=500mg&quantity=14',
    goodRxPrice: { price: 15.49, quantity: '14 tablets, 500mg' },
    costPlusPath: 'ciprofloxacin-500mg-tablet',
    costPlusPrice: { price: 6.25, quantity: '14 tablets, 500mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // Macrobid-type monohydrate/macrocrystals capsules; Macrodantin and the suspension are other products. GoodRx files the generic under its Macrobid page.
    matches: /^(?!.*(suspension|furadantin|macrodantin|\bbrand\b)).*(nitrofurantoin mono|macrobid)/i,
    goodRxSlug: 'macrobid',
    goodRxParams: 'label_override=nitrofurantoin-monohydrate-macrocrystals&form=capsule&dosage=100mg&quantity=10',
    goodRxPrice: { price: 29.83, quantity: '10 capsules, 100mg' },
    costPlusPath: 'nitrofurantoin-mono_macro-100mg-capsule',
    costPlusPrice: { price: 6.38, quantity: '10 capsules, 100mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // Double-strength tablets.
    matches: /^(?!.*(suspension|\bSS\b|single|\b400\b|bactrim|\bbrand\b)).*(sulfamethoxazole|smx-tmp)/i,
    goodRxSlug: 'sulfamethoxazole-trimethoprim',
    goodRxParams: 'label_override=sulfamethoxazole-trimethoprim&form=tablet&dosage=800mg-160mg&quantity=6',
    goodRxPrice: { price: 28.8, quantity: '6 tablets, 800mg/160mg' },
    costPlusPath: 'sulfamethoxazoletrimethoprim-800mg160mg-tablet',
    costPlusPrice: { price: 5.23, quantity: '6 tablets, 800mg/160mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // Oral capsules; the solution, Firvanq kit and IV vancomycin are other products.
    matches: /^(?!.*(solution|firvanq|inject|\bIV\b|vancocin|\bbrand\b|kit|\b250\b)).*vancomycin/i,
    goodRxSlug: 'vancomycin',
    goodRxParams: 'label_override=vancomycin&form=capsule&dosage=125mg&quantity=40',
    goodRxPrice: { price: 46.85, quantity: '40 capsules, 125mg' },
    costPlusPath: 'vancomycin-125mg-capsule',
    costPlusPrice: { price: 28, quantity: '40 capsules, 125mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    matches: /^(?!.*(dutasteride|jalyn|flomax|\bbrand\b)).*tamsulosin/i,
    goodRxSlug: 'tamsulosin',
    goodRxParams: 'label_override=tamsulosin&form=capsule&dosage=0.4mg&quantity=30',
    goodRxPrice: { price: 14.77, quantity: '30 capsules, 0.4mg' },
    costPlusPath: 'tamsulosin-0_4mg-capsule',
    costPlusPrice: { price: 6.01, quantity: '30 capsules, 0.4mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    matches: /^(?!.*(tamsulosin|jalyn|avodart|\bbrand\b)).*dutasteride/i,
    goodRxSlug: 'dutasteride',
    goodRxParams: 'label_override=dutasteride&form=capsule&dosage=0.5mg&quantity=30',
    goodRxPrice: { price: 18.45, quantity: '30 capsules, 0.5mg' },
    costPlusPath: 'dutasteride-0_5mg-capsule-avodart',
    costPlusPrice: { price: 7.46, quantity: '30 capsules, 0.5mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // 5 mg (BPH) only; finasteride 1 mg (hair loss) is another product.
    matches: /^(?!.*(tadalafil|entadfi|proscar|propecia|\bbrand\b|\b1 ?mg)).*finasteride/i,
    goodRxSlug: 'finasteride',
    goodRxParams: 'label_override=finasteride&form=tablet&dosage=5mg&quantity=30',
    goodRxPrice: { price: 29.81, quantity: '30 tablets, 5mg' },
    costPlusPath: 'finasteride-5mg-tablet',
    costPlusPrice: { price: 6.16, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // Generic tadalafil; GoodRx files it under its Cialis page.
    matches: /^(?!.*(finasteride|entadfi|cialis|\bbrand\b|adcirca|alyq|tadliq|suspension|\b10\b|\b20\b|\b40\b)).*tadalafil/i,
    goodRxSlug: 'cialis',
    goodRxParams: 'label_override=tadalafil&form=tablet&dosage=5mg&quantity=30',
    goodRxPrice: { price: 19.44, quantity: '30 tablets, 5mg' },
    costPlusPath: 'tadalafil-5mg-tablet',
    costPlusPrice: { price: 5.98, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // Tablets; Furoscix, Lasix ONYU and the oral solution are other products.
    matches: /^(?!.*(furoscix|lasix|onyu|\bbrand\b|solution|inject|subcutaneous|\b40\b|\b80\b)).*furosemide/i,
    goodRxSlug: 'furosemide',
    goodRxParams: 'label_override=furosemide&form=tablet&dosage=20mg&quantity=30',
    goodRxPrice: { price: 29.22, quantity: '30 tablets, 20mg' },
    costPlusPath: 'furosemide-20mg-tablet',
    costPlusPrice: { price: 5.58, quantity: '30 tablets, 20mg' },
    pricesCapturedAt: '2026-11-06',
  },
  {
    // Generic delayed-release capsules; esomeprazole, omeprazole/bicarbonate, OTC magnesium
    // tablets and H. pylori kits are other products.
    matches: /^(?!.*(esomeprazole|sodium bicarbonate|zegerid|konvomep|prilosec|magnesium|pak|talicia|amoxicillin|clarithro|naproxen|\bbrand\b|suspension|\b40\b|\b10\b)).*\bomeprazole\b/i,
    goodRxSlug: 'omeprazole',
    goodRxParams: 'label_override=omeprazole&form=capsule-delayed-release&dosage=20mg&quantity=30',
    goodRxPrice: { price: 14.91, quantity: '30 capsules, 20mg' },
    costPlusPath: 'omeprazoledelayedreleasedr-20mg-capsule',
    costPlusPrice: { price: 5.93, quantity: '30 capsules, 20mg' },
    pricesCapturedAt: '2026-11-07',
  },
  {
    matches: /^(?!.*(protonix|\bbrand\b|packet|granule|suspension|inject|\bIV\b|\b20\b)).*pantoprazole/i,
    goodRxSlug: 'pantoprazole',
    goodRxParams: 'label_override=pantoprazole&form=tablet-delayed-release&dosage=40mg&quantity=30',
    goodRxPrice: { price: 29.45, quantity: '30 tablets, 40mg' },
    costPlusPath: 'pantoprazoledelayedreleasedr-40mg-tablet',
    costPlusPrice: { price: 6.36, quantity: '30 tablets, 40mg' },
    pricesCapturedAt: '2026-11-07',
  },
  {
    // Brand only; H. pylori paks are other products. GoodRx shows the same $198.90 at every
    // pharmacy (the manufacturer's cash price, not a coupon). Not sold by Cost Plus.
    matches: /^(?!.*(pak|amoxicillin|clarithromycin)).*(vonoprazan|voquezna)/i,
    goodRxSlug: 'voquezna',
    goodRxParams: 'label_override=voquezna&form=tablet&dosage=20mg&quantity=30',
    goodRxPrice: { price: 198.9, quantity: '30 tablets, 20mg' },
    pricesCapturedAt: '2026-11-06',
  },
  // ---- Gout, leukotriene, glaucoma, MRA and dementia topics (2026-12-22): prices from the Cost Plus
  // price list. GoodRx blocks scripts, so these carry a GoodRx link and no GoodRx price. ----
  {
    // Tablets; lesinurad and injectable allopurinol are other products.
    matches: /^(?!\s*(zyloprim|aloprim))(?!.*(\bbrand\b|lesinurad|duzallo|colchicine|inject|suspension|solution)).*\ballopurinol\b/i,
    goodRxSlug: 'allopurinol',
    goodRxParams: 'label_override=allopurinol&form=tablet&dosage=100mg&quantity=30',
    costPlusPath: 'allopurinol-100mg-tablet',
    costPlusPrice: { price: 5.59, quantity: '30 tablets, 100mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*uloric)(?!.*\bbrand\b).*\bfebuxostat\b/i,
    goodRxSlug: 'febuxostat',
    goodRxParams: 'label_override=febuxostat&form=tablet&dosage=40mg&quantity=30',
    costPlusPath: 'febuxostat-40mg-tablet',
    costPlusPrice: { price: 8.14, quantity: '30 tablets, 40mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // Chewables and granules are separate products from the 10 mg tablet.
    matches: /^(?!\s*singulair)(?!.*(\bbrand\b|granule|packet)).*montelukast.*chew/i,
    goodRxSlug: 'montelukast',
    capturedForm: 'chewable',
    costPlusVariants: { '5mg': { path: 'montelukast-5mg-chewabletablet', quantity: '30 chewable tablets, 5mg' } },
    costPlusPath: 'montelukast-4mg-chewabletablet',
    costPlusPrice: { price: 6.73, quantity: '30 chewable tablets, 4mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*singulair)(?!.*(\bbrand\b|chew)).*montelukast.*(granule|packet|\bpack\b)/i,
    goodRxSlug: 'montelukast',
    costPlusPath: 'montelukastsodium-4mg-packet',
    costPlusPrice: { price: 14.17, quantity: '30 doses, 4mg granule packets' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*accolate)(?!.*\bbrand\b).*\bzafirlukast\b/i,
    goodRxSlug: 'zafirlukast',
    goodRxParams: 'label_override=zafirlukast&form=tablet&dosage=20mg&quantity=60',
    costPlusPath: 'zafirlukast-20mg-tablet-accolate',
    costPlusPrice: { price: 21.73, quantity: '60 tablets, 20mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // Generic extended-release tablet only.
    matches: /^(?!\s*zyflo)(?!.*\bbrand\b).*\bzileuton\b.*(\bER\b|extended|\bSR\b|tb12)/i,
    goodRxSlug: 'zileuton',
    costPlusPath: 'zileuton-er-600mg-tablet-extended-release-zyflo-cr',
    costPlusPrice: { price: 220.69, quantity: '120 tablets, 600mg ER' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // Plain latanoprost 0.005% drops; netarsudil/timolol combinations, latanoprostene, the emulsion
    // and preservative-free droperettes are other products.
    matches: /^(?!\s*(xalatan|xelpros|iyuzeh|rocklatan|vyzulta))(?!.*(\bbrand\b|netarsudil|timolol|emulsion|droperette|preservative|\bPF\b|iyuzeh|xelpros)).*\blatanoprost\b/i,
    goodRxSlug: 'latanoprost',
    costPlusPath: 'latanoprost-0_01-solution-dropper-2_5-xalatan',
    costPlusPrice: { price: 7.07, quantity: '2.5 mL, 0.005% eye drops' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // Bimatoprost only when the concentration is named: 0.01% and 0.03% are different products.
    matches: /^(?!\s*(lumigan|latisse))(?!.*(\bbrand\b|latisse|eyelash|implant|durysta|timolol|zolymbus|\bgel\b|preservative|0\.03)).*\bbimatoprost\b.*\b0\.01 ?%/i,
    goodRxSlug: 'bimatoprost',
    costPlusPath: 'bimatoprost-0_01percent-bottle-of-ophthalmic-solution--2_5',
    costPlusPrice: { price: 60.99, quantity: '2.5 mL, 0.01% eye drops' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*(lumigan|latisse))(?!.*(\bbrand\b|latisse|eyelash|implant|durysta|timolol|zolymbus|\bgel\b|preservative|0\.01)).*\bbimatoprost\b.*\b0\.03 ?%/i,
    goodRxSlug: 'bimatoprost',
    costPlusPath: 'bimatoprost-0_03-solution-dropper-2_5-lumigan',
    costPlusPrice: { price: 15.06, quantity: '2.5 mL, 0.03% eye drops' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // The generic Cost Plus carries is the BAK-free solution.
    matches: /^(?!\s*travatan)(?!.*(\bbrand\b|sandoz|timolol|implant|tafluprost|bimatoprost|latanoprost)).*\btravoprost\b/i,
    goodRxSlug: 'travoprost',
    costPlusPath: 'travoprost-(bak-free)-0_004percent-bottle-of-ophthalmic-solution-or-eye-dropper-2_5',
    costPlusPrice: { price: 12.49, quantity: '2.5 mL, 0.004% eye drops (BAK free)' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*zioptan)(?!.*(\bbrand\b|travoprost|bimatoprost|latanoprost|timolol)).*\btafluprost\b/i,
    goodRxSlug: 'tafluprost',
    costPlusPath: 'tafluprost-pf-0_0015-carton-of-solution-containers-10-zioptan',
    costPlusPrice: { price: 43.15, quantity: '30 doses, 0.0015% single-use containers' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // Single-agent tablets; the HCTZ combination and the suspension are below.
    matches: /^(?!\s*(aldactone|carospir))(?!.*(\bbrand\b|hydrochlorothiazide|hctz|aldactazide|carospir|suspension|\bsusp\b|solution|liquid)).*\bspironolactone\b/i,
    goodRxSlug: 'spironolactone',
    goodRxParams: 'label_override=spironolactone&form=tablet&dosage=25mg&quantity=30',
    costPlusPath: 'spironolactone-25mg-tablet',
    costPlusPrice: { price: 5.9, quantity: '30 tablets, 25mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*aldactazide)(?!.*(\bbrand\b|suspension)).*\bspironolactone\b.*(hydrochlorothiazide|hctz)/i,
    goodRxSlug: 'spironolactone-hctz',
    costPlusPath: 'spironolactone-hctz-25mg-25mg-tablet',
    costPlusPrice: { price: 15.4, quantity: '30 tablets, 25mg/25mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*carospir)(?!.*(\bbrand\b|hydrochlorothiazide|hctz)).*\bspironolactone\b.*(suspension|\bsusp\b)/i,
    goodRxSlug: 'spironolactone',
    costPlusPath: 'spironolactone-25mg-5ml-bottle-of-suspension-118-carospir',
    costPlusPrice: { price: 171.75, quantity: '118 mL, 25mg/5mL suspension' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*inspra)(?!.*\bbrand\b).*\beplerenone\b/i,
    goodRxSlug: 'eplerenone',
    goodRxParams: 'label_override=eplerenone&form=tablet&dosage=25mg&quantity=30',
    costPlusPath: 'eplerenone-25mg-tablet',
    costPlusPrice: { price: 9.83, quantity: '30 tablets, 25mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // Plain tablets; ODT, the Adlarity patch and memantine combinations are other products.
    matches: /^(?!\s*(aricept|adlarity|namzaric))(?!.*(\bbrand\b|memantine|namzaric|patch|transdermal|adlarity|\bodt\b|disintegrat|dispersible|tbdp|solution)).*\bdonepezil\b/i,
    goodRxSlug: 'donepezil',
    goodRxParams: 'label_override=donepezil&form=tablet&dosage=5mg&quantity=30',
    costPlusPath: 'donepezil-5mg-tablet',
    costPlusPrice: { price: 5.62, quantity: '30 tablets, 5mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*aricept)(?!.*(\bbrand\b|memantine|tablets or|patch)).*\bdonepezil\b.*(\bodt\b|disintegrat|dispersible|tbdp)/i,
    goodRxSlug: 'donepezil',
    capturedForm: 'odt',
    costPlusPath: 'donepezil-hcl-5mg-tablet-disintegrating-aricept-odt',
    costPlusPrice: { price: 14.21, quantity: '30 orally disintegrating tablets, 5mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // Galantamine: ER capsules, IR tablets and the oral solution each have their own price; a name
    // that lists more than one form, or none, stays unpriced.
    matches: /^(?!\s*razadyne)(?!.*(\bbrand\b|solution|tablet|\btabs?\b|\bIR\b)).*\bgalantamine\b.*(\bER\b|extended|ext rel|capsule|cp24)/i,
    goodRxSlug: 'galantamine',
    costPlusPath: 'galantamine-hydrobromide-er-8mg-capsule-extended-release-razadyne-er',
    costPlusPrice: { price: 20.46, quantity: '30 capsules, 8mg ER' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*razadyne)(?!.*(\bbrand\b|\bER\b|extended|ext rel|capsule|\bcap\b|solution)).*\bgalantamine\b.*(\btablets?\b|\btabs?\b|\bIR\b)/i,
    goodRxSlug: 'galantamine',
    goodRxParams: 'label_override=galantamine&form=tablet&dosage=4mg&quantity=60',
    costPlusPath: 'galantamine-hydrobromide-4mg-tablet-razadyne',
    costPlusPrice: { price: 10.24, quantity: '60 tablets, 4mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*razadyne)(?!.*(\bbrand\b|tablet|\btabs?\b|capsule|\bIR\b|\bER\b|rivastigmine)).*\bgalantamine\b.*(solution|\bsoln\b)/i,
    goodRxSlug: 'galantamine',
    costPlusPath: 'galantamine-hydrobromide-4mg-ml-bottle-of-solution-100-reminyl',
    costPlusPrice: { price: 387.95, quantity: '100 mL, 4mg/mL solution' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // Rivastigmine: patch and capsule are priced apart; a bare or mixed name stays unpriced.
    matches: /^(?!\s*exelon)(?!.*(\bbrand\b|capsule|\bcaps?\b|solution|tartrate)).*\brivastigmine\b.*(patch|transdermal)/i,
    goodRxSlug: 'rivastigmine',
    costPlusPath: 'rivastigmine-4_6mg-patch-exelon',
    costPlusPrice: { price: 32.43, quantity: '30 patches, 4.6mg/24 hr' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    matches: /^(?!\s*exelon)(?!.*(\bbrand\b|patch|transdermal|\btd\b|solution)).*\brivastigmine\b.*(capsule|\bcap\b|tartrate)/i,
    goodRxSlug: 'rivastigmine',
    goodRxParams: 'label_override=rivastigmine&form=capsule&dosage=1.5mg&quantity=60',
    costPlusPath: 'rivastigmine-tartrate-1_5mg-capsule',
    costPlusPrice: { price: 9.75, quantity: '60 capsules, 1.5mg' },
    pricesCapturedAt: '2026-12-22',
  },
  {
    // Link only, from here down: no price captured. These stop the fallback slug guesser building
    // pages such as /bimatoprost-ophthalmic. Keep them after the priced rules above.
    matches: /^\s*lumigan\b(?!.*(timolol|zolymbus))/i,
    goodRxSlug: 'lumigan',
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /^(?!\s*latisse)(?!.*(latisse|eyelash|implant|durysta|timolol|zolymbus|\bgel\b)).*\bbimatoprost\b/i,
    goodRxSlug: 'bimatoprost',
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /^(?!.*timolol).*(\bvyzulta\b|\blatanoprostene\b)/i,
    goodRxSlug: 'vyzulta',
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /^\s*travatan\b/i,
    goodRxSlug: 'travatan-z',
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /^.*\b(kerendia|finerenone)\b/i,
    goodRxSlug: 'kerendia',
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /^\s*exelon\b/i,
    goodRxSlug: 'exelon',
    pricesCapturedAt: '2026-12-23',
  },
  // ---- Constipation and IBS-C (2026-12-23): Cost Plus price list, and GoodRx pages read the same day.
  // Cost Plus lists no linaclotide or PEG 3350. Ibsrela is a specialty drug with no GoodRx price. ----
  {
    matches: /^(?!\s*amitiza)(?!.*\bbrand\b).*\blubiprostone\b/i,
    goodRxSlug: 'lubiprostone',
    goodRxParams: 'label_override=lubiprostone&form=capsule&dosage=24mcg&quantity=60',
    goodRxPrice: { price: 42.05, quantity: '60 capsules, 24mcg' },
    costPlusPath: 'lubiprostone-24mcg-capsule-amitiza',
    costPlusPrice: { price: 16.73, quantity: '60 capsules, 24mcg' },
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /^(?!\s*motegrity)(?!.*\bbrand\b).*\bprucalopride\b/i,
    goodRxSlug: 'prucalopride',
    goodRxParams: 'label_override=prucalopride&form=tablet&dosage=2mg&quantity=30',
    goodRxPrice: { price: 39.49, quantity: '30 tablets, 2mg' },
    costPlusPath: 'prucalopride-succinate-2mg-bottle-of-30-tablets-30',
    costPlusPrice: { price: 12.25, quantity: '30 tablets, 2mg' },
    pricesCapturedAt: '2026-12-23',
  },
  {
    // Packets and Kristalose crystals are other products.
    matches: /^(?!.*(packet|kristalose)).*\blactulose\b/i,
    goodRxSlug: 'lactulose',
    goodRxPrice: { price: 33.4, quantity: '473 mL, 10g/15mL solution' },
    costPlusPath: 'lactulose-10g-15ml-bottle-of-solution-473-duphalac',
    costPlusPrice: { price: 14.01, quantity: '473 mL, 10g/15mL solution' },
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /\bkristalose\b|\blactulose\b.*packet/i,
    goodRxSlug: 'kristalose',
    brand: /\bkristalose\b/i,
    // GoodRx counts cartons: quantity=1 is 30 packets.
    goodRxParams: 'label_override=kristalose&form=carton&dosage=20g&quantity=1',
    goodRxPrice: { price: 185.3, quantity: '1 carton of 30 packets, 20g' },
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /^(?!.*(electrolyte|sulf|bicarb|\bkcl\b)).*polyethylene glycol 3350.*packet/i,
    goodRxSlug: 'polyethylene-glycol-3350',
    goodRxPrice: { price: 46.73, quantity: '14 packets, 17g' },
    pricesCapturedAt: '2026-12-23',
  },
  {
    // PEG 3350 laxative only; the electrolyte bowel preps are other products.
    matches: /^(?!.*(electrolyte|sulf|bicarb|\bkcl\b)).*polyethylene glycol 3350/i,
    goodRxSlug: 'polyethylene-glycol-3350',
    goodRxParams: 'label_override=polyethylene-glycol-3350&form=bottle-of-powder',
    goodRxPrice: { price: 27.3, quantity: '1 bottle, 255g powder' },
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /\b(linzess|linaclotide)\b/i,
    goodRxSlug: 'linzess',
    brand: /\blinzess\b/i,
    goodRxParams: 'label_override=linzess&form=capsule&dosage=145mcg&quantity=30',
    goodRxPrice: { price: 320.21, quantity: '30 capsules, 145mcg' },
    pricesCapturedAt: '2026-12-23',
  },
  // Opioid-induced constipation (GoodRx pages read 2026-12-23). Cost Plus lists none of the three.
  {
    matches: /\b(movantik|naloxegol)\b/i,
    goodRxSlug: 'movantik',
    brand: /\bmovantik\b/i,
    goodRxParams: 'label_override=movantik&form=tablet&dosage=25mg&quantity=30',
    goodRxPrice: { price: 475.68, quantity: '30 tablets, 25mg' },
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /\b(symproic|naldemedine)\b/i,
    goodRxSlug: 'symproic',
    brand: /\bsymproic\b/i,
    goodRxParams: 'label_override=symproic&form=tablet&dosage=0.2mg&quantity=30',
    goodRxPrice: { price: 526.82, quantity: '30 tablets, 0.2mg' },
    pricesCapturedAt: '2026-12-23',
  },
  // Relistor is sold as a syringe and as tablets; a name with neither gets the link alone.
  {
    matches: /\b(relistor|methylnaltrexone)\b.*(injection|syringe|subcutaneous|vial)/i,
    goodRxSlug: 'relistor',
    brand: /\brelistor\b/i,
    goodRxParams: 'label_override=relistor&form=syringe&dosage=12mg&quantity=1',
    goodRxPrice: { price: 252.15, quantity: '1 syringe, 12mg/0.6mL' },
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /\b(relistor|methylnaltrexone)\b.*tablet/i,
    goodRxSlug: 'relistor',
    brand: /\brelistor\b/i,
    goodRxParams: 'label_override=relistor&form=tablet&dosage=150mg&quantity=90',
    goodRxPrice: { price: 3321, quantity: '90 tablets, 150mg' },
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /\b(relistor|methylnaltrexone)\b/i,
    goodRxSlug: 'relistor',
    brand: /\brelistor\b/i,
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /\b(trulance|plecanatide)\b/i,
    goodRxSlug: 'trulance',
    brand: /\btrulance\b/i,
    // GoodRx counts Trulance in dose packs: quantity=1 is 30 tablets, quantity=30 is 30 packs.
    goodRxParams: 'label_override=trulance&form=tablet&dosage=3mg&quantity=1',
    goodRxPrice: { price: 638.63, quantity: '1 dose pack of 30 tablets, 3mg' },
    pricesCapturedAt: '2026-12-23',
  },
  { matches: /^(?!.*xphozah).*\b(ibsrela|tenapanor)\b/i, goodRxSlug: 'ibsrela', pricesCapturedAt: '2026-12-23' },
  {
    matches: /\bamitiza\b/i,
    goodRxSlug: 'amitiza',
    brand: /\bamitiza\b/i,
    goodRxParams: 'label_override=amitiza&form=capsule&dosage=24mcg&quantity=60',
    goodRxPrice: { price: 422.83, quantity: '60 capsules, 24mcg' },
    pricesCapturedAt: '2026-12-23',
  },
  {
    matches: /\bmotegrity\b/i,
    goodRxSlug: 'motegrity',
    brand: /\bmotegrity\b/i,
    goodRxParams: 'label_override=motegrity&form=tablet&dosage=2mg&quantity=30',
    goodRxPrice: { price: 573.08, quantity: '30 tablets, 2mg' },
    pricesCapturedAt: '2026-12-23',
  },
]
// Rivaroxaban (generic) was deliberately NOT priced this session (al-doac gather, 2026-08-21):
// its generic is stocked on both GoodRx and Cost Plus only at the LOW 2.5mg antiplatelet dose,
// not the 15/20mg therapeutic anticoagulation dose the guide's preferred/alternative cells
// actually describe -- same dose-mismatch trap class as the Reclast/Zometa and Respimat/
// HandiHaler bugs already fixed in this file. Brand Xarelto at the correct 10/15/20mg doses was
// not checked (GoodRx blocked partway through the session). Edoxaban/Savaysa is confirmed
// non-formulary on all 3 AL payers gathered so far, so pricing it is moot for this guide, but it
// may still need a rule if a future state's guide covers it. See backlog.md.
// Romosozumab/Evenity and pamidronate were checked this same session (2026-08-09) but deliberately
// left with NO cash-link rule: both GoodRx pages are tagged "Physician-administered" with no
// "Choose pharmacy"/retail price panel at all (unlike zoledronic acid above, which still gets a
// specialty-pharmacy dispensing price despite also being professionally administered) -- there is
// no real self-pay retail price to show for a true buy-and-bill-only infusion, so a fabricated
// number would misrepresent how these drugs are actually obtained. Etidronate disodium was not
// reached before GoodRx re-blocked ("Access to this page has been denied") partway through this
// session. See backlog.md for the current state of all three.

function fallbackSlug(name: string): string {
  return name.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

function cashLinkRule(name: string): CashLinkRule | undefined {
  return CASH_LINK_RULES.find((rule) => rule.matches.test(name))
}

// When the rule's captured product is a different dosage form (see formConflict below), its deep
// links point at that other product too: GoodRx drops the form/strength params and lands on the
// drug's own page (which has a form picker), and the product-specific Cost Plus link is withheld.
export function goodRxUrl(name: string, strength?: string): string {
  const rule = cashLinkRule(name)
  const variant = priceSuppressedByForm(name, strength) ? undefined : goodRxVariant(rule, name, strength)
  if (variant) return `https://www.goodrx.com/${variant.path}`
  const base = `https://www.goodrx.com/${rule?.goodRxSlug ?? fallbackSlug(name)}`
  if (!rule?.goodRxParams || priceSuppressedByForm(name, strength)) return base
  // A pick at another strength: point the pinned link at the pick's own dosage, or drop the pin
  // when the pick names no single strength we can pin to.
  const captured = rule.goodRxPrice ?? rule.costPlusPrice
  const want = captured ? strengthMismatch(captured, strength, rule) : null
  if (!want) return `${base}?${rule.goodRxParams}`
  if (want === true || want.includes('/') || want.endsWith('%')) return base
  // ...and its own oral form when the strength says so (gabapentin 600 mg is a tablet, not a
  // capsule); special tablets (ODT, chewable, vaginal, sublingual) are other products: no re-pin.
  const text = strength ?? ''
  if (/disintegrat|\bodt\b|chew|vaginal|sublingual/i.test(text)) return base
  const form = /\btablet/i.test(text) ? 'tablet' : /\bcapsule/i.test(text) ? 'capsule' : null
  const params = rule.goodRxParams.replace(/dosage=[^&]*/, `dosage=${want}`)
  return `${base}?${form ? params.replace(/form=(tablet|capsule)\b/, `form=${form}`) : params}`
}

export function costPlusUrl(name: string, strength?: string): string | null {
  const rule = cashLinkRule(name)
  const path = rule?.costPlusPath
  if (!path || priceSuppressedByForm(name, strength) || COST_PLUS.paths[path.toLowerCase()]?.delisted) return null
  const want = rule.costPlusPrice ? strengthMismatch(rule.costPlusPrice, strength, rule) : null
  if (!want) return `https://www.costplusdrugs.com/medications/${path}/`
  // Cost Plus pages are per strength: link the pick's own strength, or none rather than another's.
  const variant = typeof want === 'string' ? variantFor(path, want) : undefined
  return variant ? `https://www.costplusdrugs.com/medications/${variant.path}/` : null
}

// Prices are captured for one strength; a pick naming a different strength must not show it
// (gabapentin 600 mg tablets were showing the 300 mg capsule price). Rate and concentration
// denominators ("0.05 mg/24 hr", "180 mcg/actuation", "0.5mg/2mL") are dropped first; what remains
// is every amount the text names. Combination strengths ("160/4.5 mcg", "5-325 mg") are skipped.
function amountsIn(text: string | undefined): string[] | null {
  if (!text) return []
  const t = text.replace(/\s*\/\s*(\d+(\.\d+)?\s*)?(m?l|hr|hrs|hours?|24\s*h(ou)?rs?|day|d|actuation|act|dose|spray|puff|inh)\b/gi, '')
  if (/(mg|mcg)\s*\/\s*\d|\d\s*\/\s*\d+(\.\d+)?\s*(mg|mcg)|\d\s*-\s*\d+(\.\d+)?\s*(mg|mcg)/i.test(t)) return null
  // A list shares its trailing unit: "0.5 / 1 / 2 mg", "25, 50 or 100 mg".
  return [...t.matchAll(/((?:\d+(?:\.\d+)?\s*(?:,|\/|or|and)\s*)*)(\d+(?:\.\d+)?)\s*(mg|mcg)\b/gi)].flatMap((m) =>
    [...(m[1]?.match(/\d+(?:\.\d+)?/g) ?? []), m[2] ?? ''].map((n) => `${Number(n)}${(m[3] ?? '').toLowerCase()}`),
  )
}

const toMg = (key: string) => Number.parseFloat(key) / (key.endsWith('mcg') ? 1000 : 1)

// "250/50mcg", "1 mg / 0.5 mg", "1 mg-0.5 mg", "115 mcg / 21 mcg per actuation" -> ["0.05/0.25"]: both amounts
// in mg, smaller first, so "2.5 mcg/0.5 mg" and "0.5mg/2.5mcg" are the same pair. A unit written
// once at the end applies to both numbers. Rate denominators (/24 hr, /actuation) are stripped
// first, as in amountsIn.
function comboPairs(text: string | undefined): string[] {
  if (!text) return []
  const t = text.replace(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*(mg|mcg)\s*-\s*(mg|mcg)\b/gi, '$1$3/$2$4').replace(/\s*\/\s*(\d+(\.\d+)?\s*)?(m?l|hr|hrs|hours?|24\s*h(ou)?rs?|day|d|actuation|act|dose|spray|puff|inh)\b/gi, '')
  // A list shares its trailing unit: "100-50, 250-50, or 500-50 mcg", "5-325/7.5-325 mg". A pair
  // with no unit after it anywhere (e.g. "days 1-28" at the end) is not a strength.
  return [...t.matchAll(/(\d+(?:\.\d+)?)\s*(mg|mcg)?\s*[/-]\s*(\d+(?:\.\d+)?)\s*(mg|mcg)?\b/gi)].flatMap((m) => {
    const u2 = (m[4] ?? t.slice((m.index ?? 0) + m[0].length).match(/\b(mg|mcg)\b/i)?.[1] ?? '').toLowerCase()
    if (!u2) return []
    const u1 = (m[2] ?? u2).toLowerCase()
    const pair = [toMg(`${Number(m[1])}${u1}`), toMg(`${Number(m[3])}${u2}`)].sort((a, b) => a - b)
    return [pair.join('/')]
  })
}

function quantityWithoutPriceNotes(quantity: string): string {
  return quantity.replace(/\([^)]*\b(?:priced?|costs?)\b[^)]*\)/gi, '')
}

/** The pick's own strength (e.g. "60mg", or a pair like "0.5/1") when it differs from the captured
 * one; true when the pick names only other strengths but no single one to switch to; null when
 * consistent or unknown. */
export function strengthMismatch(point: PricePoint, strength: string | undefined, rule?: CashLinkRule): string | true | null {
  // A special tablet named only in the strength ("5 mg orally disintegrating tablet") is another
  // product than a plain-tablet capture.
  const special = /disintegrat|\bodt\b|chewable|vaginal|sublingual/i
  if (special.test(strength ?? '') && !special.test(point.quantity) &&
      !(rule?.capturedForm && special.test(rule.capturedForm) && new RegExp(rule.capturedForm, 'i').test(strength ?? ''))) return true
  const percent = (text: string | undefined) => [...(text ?? '').matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map(m => `${Number(m[1])}%`)
  const capturedQuantity = quantityWithoutPriceNotes(point.quantity)
  const havePercent = percent(capturedQuantity)
  const wantPercent = percent(strength)
  if (wantPercent.length && havePercent.length === 1) {
    if (wantPercent.includes(havePercent[0]!)) return null
    return wantPercent.length === 1 ? wantPercent[0]! : true
  }
  // Potassium is dosed in mEq: a 10 mEq product must not borrow the 20 mEq capture.
  const mEq = (text: string | undefined) => [...(text ?? '').matchAll(/(\d+(?:\.\d+)?)\s*mEq\b/gi)].map(m => `${Number(m[1])}mEq`)
  const haveMEq = mEq(quantityWithoutPriceNotes(point.quantity))
  const wantMEq = mEq(strength)
  if (haveMEq.length === 1 && wantMEq.length) {
    if (wantMEq.includes(haveMEq[0]!)) return null
    return wantMEq.length === 1 ? wantMEq[0]! : true
  }
  // A combination capture ("250/50mcg") only prices a pick naming the same pair; an Advair HFA
  // 115/21 or an estradiol/norethindrone 1/0.5 pick borrowed the 250/50 and 0.5/0.1 prices (PR 28).
  // Ignore pricing commentary, while retaining real captured strengths in parentheses.
  const havePair = comboPairs(capturedQuantity)
  if (havePair.length === 1) {
    const wantPairs = comboPairs(strength)
    if (!wantPairs.length) return null
    if (wantPairs.includes(havePair[0] ?? '')) return null
    return wantPairs.length === 1 ? (wantPairs[0] ?? true) : true
  }
  const have = amountsIn(capturedQuantity)
  // A slash list of three or more amounts ("5/10/15 mg") is a list of strengths, which amountsIn
  // reads as a combination. Against a single captured amount it prices only a list that names it.
  const slashList = strength?.match(/\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?){2,}\s*(mg|mcg)\b/i)
  if (have?.length === 1 && amountsIn(strength) === null && slashList) {
    const listed = (slashList[0].match(/\d+(?:\.\d+)?/g) ?? []).map(n => toMg(`${Number(n)}${slashList[1]!.toLowerCase()}`))
    return listed.some(mg => Math.abs(mg - toMg(have[0] ?? '')) < 1e-9) ? null : true
  }
  const want = amountsIn(strength)?.map(amount => rule?.strengthAliases?.[amount] ?? amount)
  if (!have || !want || have.length !== 1 || !want.length) return null
  const captured = toMg(have[0] ?? '')
  if (want.some((w) => Math.abs(toMg(w) - captured) < 1e-9)) return null
  return want.length === 1 ? (want[0] ?? null) : true
}

// A variant key names one strength ("10mg") or a pair ("1mg/0.5mg"); a pair only matches a pair.
function sameStrength(key: string, want: string): boolean {
  if (want.endsWith('%')) return key === want
  if (want.includes('/')) return comboPairs(key)[0] === want
  return !key.includes('/') && Math.abs(toMg(key) - toMg(want)) < 1e-9
}

function variantFor(path: string, want: string) {
  const variants = COST_PLUS.paths[path.toLowerCase()]?.variants ?? {}
  return Object.entries(variants).find(([k]) => sameStrength(k, want))?.[1]
}

/** Snapshot GoodRx price for this drug, or null if no exact strength/form match was captured. */
// Rules match by molecule name, but a price is captured for ONE dosage form. A covered name that
// says it is a different form (oral solution vs tablets, vaginal cream vs tablets, Respimat vs
// HandiHaler capsules, injection vs tablets) is a different product and must not show that price;
// it keeps the link. Found 2026-10-21 by a dataset-wide test after ~80 names borrowed a tablet or
// capsule quote. A name that also mentions the captured form (e.g. "10/20 mg tab, oral solution")
// is not treated as a conflict.
const TABLET = /\b(tablets?|tabs?)\b/i
const CAPSULE = /\b(capsules?|caps?)\b/i
const NOT_ORAL_SOLID =
  /\b(solution|soln|recon|reconstituted|for oral suspension|suspension|concentrate|elixir|syrup|liquid|patch|transdermal|injection|injectable|intramuscular|subcutaneous|cartridge|pen|syringe|vial|spray|nasal|cream|gel|ointment|ring|respimat|aerosol|chewable|odt|orally disintegrating|cp24)\b/i

function formConflict(name: string, point: PricePoint, strength?: string): boolean {
  const q = point.quantity
  // The metformin capture is an IR tablet. ER/XR/SR in either the product name or
  // preferred strength must not borrow that amount or its product-specific link.
  const extendedRelease = /\b(?:er|xr|sr)\b|extended[ -]release/i
  if (/\bmetformin\b|\bglucophage\b/i.test(name) && extendedRelease.test(`${name} ${strength ?? ''}`) && !extendedRelease.test(q)) return true
  if (/respiclick|digihaler/i.test(name) && /\bHFA\b/i.test(q)) return true
  // A chewable or ODT capture is that product: "Donepezil ODT" need not also say "tablet".
  if (/chewable/i.test(q) && /\bchew/i.test(name)) return false
  if (/disintegrating/i.test(q) && /\bodt\b|disintegrat|dispersible|tbdp/i.test(name)) return false
  if (TABLET.test(q)) return !TABLET.test(name) && (NOT_ORAL_SOLID.test(name) || CAPSULE.test(name))
  if (CAPSULE.test(q)) return !CAPSULE.test(name) && (NOT_ORAL_SOLID.test(name) || TABLET.test(name))
  return false
}

/** True when a rule matches this name and has a price, but for a different dosage form. */
export function priceSuppressedByForm(name: string, strength?: string): boolean {
  const r = cashLinkRule(name)
  return [r?.goodRxPrice, r?.costPlusPrice].some((p) => p !== undefined && formConflict(name, p, strength))
}

function priceFor(name: string, point: PricePoint | undefined, strength?: string): PricePoint | null {
  return point && !formConflict(name, point, strength) ? point : null
}

// The captured GoodRx price at the pick's own strength, when the pick names another strength.
function goodRxVariant(rule: CashLinkRule | undefined, name: string, strength: string | undefined) {
  const point = priceFor(name, rule?.goodRxPrice, strength)
  const want = point ? strengthMismatch(point, strength, rule) : null
  if (typeof want !== 'string') return undefined
  return Object.entries(rule?.goodRxVariants ?? {}).find(([k]) => sameStrength(k, want))?.[1]
}

export function goodRxPrice(name: string, strength?: string): PricePoint | null {
  const rule = cashLinkRule(name)
  const point = priceFor(name, rule?.goodRxPrice, strength)
  if (!point || strengthMismatch(point, strength, rule) === null) return point
  const variant = goodRxVariant(rule, name, strength)
  return variant ? { price: variant.price, quantity: variant.quantity, capturedAt: variant.capturedAt } : null
}

/** Snapshot Cost Plus Drugs price for this drug, or null if unavailable/out of stock at capture time. */
// The snapshot wins over the hand-captured price: it is newer and computed the same way the
// product page does. Out of stock or delisted -> no price (the link stays unless delisted). A
// pick at another strength gets that strength's price when Cost Plus sells it, else none.
export function costPlusPrice(name: string, strength?: string): PricePoint | null {
  const rule = cashLinkRule(name)
  const point = priceFor(name, rule?.costPlusPrice, strength)
  const snap = rule?.costPlusPath ? COST_PLUS.paths[rule.costPlusPath.toLowerCase()] : undefined
  const want = point ? strengthMismatch(point, strength, rule) : null
  if (point && want) {
    const variant = typeof want === 'string' && rule?.costPlusPath ? variantFor(rule.costPlusPath, want) : undefined
    if (typeof variant?.price !== 'number') return null
    if (variant.quantity) return { price: variant.price, quantity: variant.quantity, capturedAt: COST_PLUS.fetchedAt }
    const have = amountsIn(quantityWithoutPriceNotes(point.quantity))?.[0] ?? ''
    const quantity = point.quantity.replace(new RegExp(`\\b${have.replace(/(mg|mcg)$/, '').replace('.', '\\.')}\\s*${have.replace(/^[\d.]+/, '')}\\b`, 'i'), String(want))
    return { price: variant.price, quantity, capturedAt: COST_PLUS.fetchedAt }
  }
  if (!point || !snap) return point
  if (snap.delisted || snap.inStock === false) return null
  return typeof snap.price === 'number' ? { ...point, price: snap.price, capturedAt: COST_PLUS.fetchedAt } : point
}

/** ISO date the prices above were captured, or null if this drug has no explicit cash-link rule. */
export function pricesCapturedAt(name: string): string | null {
  return cashLinkRule(name)?.pricesCapturedAt ?? null
}

/** Context captured with the price (pharmacy range, retail price), or null. */
export function cashNote(name: string): string | null {
  return cashLinkRule(name)?.cashNote ?? null
}

/** Whether this drug resolves to an explicit rule, vs. the generic fallback-slug guesser. */
export function hasCashLinkRule(name: string): boolean {
  return cashLinkRule(name) !== undefined
}

/** What a preferred pick shows for cash: the two vendor links and whatever prices belong to them. */
export interface PickCash {
  goodRxHref: string
  goodRx: PricePoint | null
  costPlusHref: string | null
  costPlus: PricePoint | null
  capturedAt: string | null
}

// GoodRx pages sit at the brand's own name: the first of several listed, without device words.
function brandSlug(brand: string): string {
  const first = brand.split(/[/(]/)[0] ?? brand
  return fallbackSlug(first.replace(/\b(diskus|hfa|handihaler|respimat|solostar)\b/gi, ''))
}

/** Cash for a product that must be bought as this brand: a price captured for the brand itself, or
 * a link to the brand with no price. Never a generic's price, page or Cost Plus product. */
export function brandCash(brand: string, strength?: string): PickCash {
  if (cashLinkRule(brand)?.brand?.test(brand)) return nameCash(brand, strength)
  return { goodRxHref: `https://www.goodrx.com/${brandSlug(brand)}`, goodRx: null, costPlusHref: null, costPlus: null, capturedAt: null }
}

function nameCash(name: string, strength?: string): PickCash {
  return {
    goodRxHref: goodRxUrl(name, strength),
    goodRx: goodRxPrice(name, strength),
    costPlusHref: costPlusUrl(name, strength),
    costPlus: costPlusPrice(name, strength),
    capturedAt: pricesCapturedAt(name),
  }
}

/** Cash for a record's preferred pick. */
export function pickCash(record: {
  boglActive: boolean
  preferredAgent: { inn: string; brand?: string | null; strength?: string }
}): PickCash {
  const { inn, strength } = record.preferredAgent
  const brand = requiredBrand(record)
  return brand ? brandCash(brand, strength) : nameCash(inn, strength)
}
