import { describe, expect, it } from 'vitest'
import { CASH_LINK_RULES, brandCash, pickCash, cashNote, costPlusUrl, goodRxUrl, hasCashLinkRule, goodRxPrice, costPlusPrice, pricesCapturedAt, priceSuppressedByForm, strengthMismatch } from './cash'
import { requiredBrand } from './requiredBrand'
import { coveredCashNames, cashGapChanges } from './cashCoverage.mjs'
import knownCashGaps from '../../scripts/data/cash-gaps.json'
import costPlusSnapshot from '../data/costplus-prices.json'
import rawData from '../data/formulary.json'
import type { Formulary } from '../types/formulary'

const guides = (rawData as Formulary).guides

describe('cash price links', () => {
  it.each([
    ['Albuterol sulfate HFA', 'https://www.goodrx.com/albuterol'],
    ['Budesonide/formoterol', 'https://www.goodrx.com/budesonide-formoterol'],
    ['Advair Diskus (fluticasone/salmeterol)', 'https://www.goodrx.com/fluticasone-salmeterol'],
    ['Tiotropium', 'https://www.goodrx.com/tiotropium'],
    ['Estradiol transdermal patch (weekly)', 'https://www.goodrx.com/estradiol?label_override=estradiol&form=carton&dosage=4-once-weekly-patches-of-0.05mg-day&quantity=1'],
    ['Progesterone, micronized (oral)', 'https://www.goodrx.com/progesterone'],
    ['Lisinopril', 'https://www.goodrx.com/lisinopril?label_override=lisinopril&form=tablet&dosage=10mg&quantity=30'],
    ['Benazepril', 'https://www.goodrx.com/benazepril?label_override=benazepril&form=tablet&dosage=10mg&quantity=30'],
    ['Enalapril', 'https://www.goodrx.com/enalapril?label_override=enalapril&form=tablet&dosage=10mg&quantity=30'],
    ['Ramipril', 'https://www.goodrx.com/ramipril?label_override=ramipril&form=capsule&dosage=10mg&quantity=30'],
  ])('links %s to its canonical GoodRx page', (name, expected) => {
    expect(goodRxUrl(name)).toBe(expected)
  })

  it.each([
    ['Albuterol sulfate HFA', 'albuterol-90mcg-inhaler18g'],
    ['Budesonide/formoterol', 'budesonide-formoterol-fumarate'],
    ['Estradiol vaginal cream', 'estradiol-0_01-tubeofcream42_5g'],
    ['Estradiol transdermal patch (weekly)', 'carton-of-weekly-patches'],
    ['Progesterone (micronized)', 'progesterone-100mg-capsule'],
    ['Lisinopril', 'lisinopril-10mg-tablet'],
    ['Benazepril', 'benazeprilhcl-10mg-tablet'],
    ['Enalapril', 'enalaprilmaleate-10mg-tablet'],
    ['Ramipril', 'ramipril-10mg-capsule'],
  ])('links %s to its matching Cost Plus product page', (name, expectedPath) => {
    const url = costPlusUrl(name)
    expect(url).toContain(expectedPath)
    expect(url).not.toBe('https://www.costplusdrugs.com/medications/')
  })

  it('does not offer Cost Plus when no matching product is known', () => {
    expect(costPlusUrl('Dulera (mometasone/formoterol)')).toBeNull()
  })

  it.each([
    'Qbrelis (lisinopril oral solution)',
    'Epaned (enalapril oral solution, brand)',
  ])('does not attach a tablet/capsule price to the oral-solution form of %s', (name) => {
    expect(hasCashLinkRule(name)).toBe(false)
  })

  // Regression tests for two embedded-substring bugs caught by a full-formulary audit on
  // 2026-07-16: a short bare alternation token (no word boundary) matched as a substring inside
  // an unrelated brand/generic name, silently routing it to the wrong rule instead of its own
  // (correctly priced) rule.
  it('does not route Angeliq (contains "gel" mid-word) to the estradiol-gel rule', () => {
    // "Angeliq" contains the literal substring "gel" (an-GEL-iq); a bare (non-word-bounded) "gel"
    // alternation in the estradiol-gel rule matched it and mispriced it as Divigel.
    expect(goodRxUrl('estradiol / drospirenone (generic of Angeliq)')).toContain('angeliq')
    expect(goodRxPrice('estradiol / drospirenone (generic of Angeliq)')).toBeNull()
  })

  it.each([
    'conjugated estrogens (Premarin)',
    'PREMARIN (conjugated estrogens)',
    'Prempro (conjugated estrogens/medroxyprogesterone)',
  ])('does not route %s (contains "ogen" inside "estrogen") to the estropipate rule', (name) => {
    // Bare "ogen" (meant to catch the brand name Ogen) matched the substring "ogen" embedded in
    // every "estrogen"/"estrogens" mention, shadowing the real Premarin/Prempro/Premphase/Duavee
    // prices for any string not already caught by a more specific rule earlier in the array.
    expect(goodRxUrl(name)).not.toContain('estropipate')
  })

  // Regression tests for two rule-shadowing bugs (a broader/earlier rule intercepting a
  // narrower/later one; .find() returns first match) caught by code review on 2026-07-16.
  it('does not route Arnuity Ellipta (fluticasone furoate) to the bare fluticasone-propionate rule', () => {
    // The bare "fluticasone" rule (broadened 2026-07-16 to catch DISKUS/nasal-only phrasings) sat
    // before the Arnuity rule in the array, so "ARNUITY ELLIPTA (fluticasone furoate)" resolved to
    // fluticasone propionate HFA pricing instead of its own (unpriced, link-only) Arnuity rule.
    expect(goodRxUrl('ARNUITY ELLIPTA (fluticasone furoate)')).toContain('arnuity')
    expect(costPlusUrl('ARNUITY ELLIPTA (fluticasone furoate)')).toBeNull()
  })

  it.each([
    ['XIGDUO XR (dapagliflozin-metformin)', 'xigduo'],
    ['SYNJARDY (empagliflozin-metformin)', 'synjardy'],
  ])('routes %s to its own combo rule, not the single-agent SGLT2 rule', (name, expectedSlug) => {
    // The single-agent dapagliflozin/empagliflozin rules sat before the Xigduo/Synjardy combo
    // rules in the array, so a combo name matched (and was priced/linked as) the single agent --
    // e.g. Xigduo XR resolving to plain dapagliflozin at $8.35 instead of the $19.77 combo price.
    expect(goodRxUrl(name)).toContain(expectedSlug)
  })

  // Regression tests for 2 more rule-shadowing bugs, caught 2026-08-05 by a full-formulary sweep
  // (not the CA/PA merges' original bugs, but found in passing while verifying today's other
  // regex broadenings didn't shadow anything).
  it.each(['ESTRING (estradiol vaginal ring 2 mg)', 'IMVEXXY (estradiol vaginal insert)', 'Femring (higher-systemic-dose estradiol vaginal ring)'])(
    'does not route %s to the Vagifem/vaginal-tablet rule',
    (name) => {
      // Broadening the vaginal-tablet rule to catch a bare "Estradiol vaginal" (no "tablet"/
      // "insert" word) also caught Estring/Femring/Imvexxy ring/insert product names, which
      // contain "estradiol vaginal" as a substring too -- they'd have gotten the tablet rule's
      // $90.88 GoodRx price instead of their own correct (link-only or differently-priced) rules.
      expect(goodRxUrl(name)).not.toContain('vagifem')
    },
  )

  it.each(['Norethindrone ac-eth estradiol oral tablet 0.5-2.5 mg-mcg or 1-5 mg-mcg', 'norethindrone-eth estradiol oral tablet'])(
    'routes %s to the norethindrone/ethinyl-estradiol combo rule, not plain oral estradiol',
    (name) => {
      // Sources abbreviate "ethinyl" to "eth"/"ac-eth"; neither abbreviation contains the literal
      // phrase "ethinyl estradiol" the combo rule required, so both fell through to the plain
      // oral-estradiol rule and were priced as single-agent estradiol ($34.18) instead of the
      // combo's real price ($61.49).
      expect(goodRxPrice(name)?.price).toBe(61.49)
    },
  )

  it.each([
    'risedronate delayed-release (dr/ec) 35mg',
    'Atelvia (brand risedronate DR)',
    'ATELVIA (brand delayed-release risedronate, tbec 35mg)',
  ])('prices %s as the Atelvia delayed-release product, not the bare 5mg-daily rule', (name) => {
    // Caught by Codex review 2026-08-05: the bare risedronate rule's own comment said Atelvia
    // "should not be folded into" the 5mg-daily rule, but every DR/Atelvia name also contains the
    // word "risedronate" and matched the bare rule first anyway -- $31.54/30-tablet-5mg instead of
    // the DR product's real $101.53/4-tablet-35mg price.
    expect(costPlusPrice(name)?.price).toBe(101.53)
  })

  it('still prices plain risedronate/Actonel mentions at the 5mg-daily rate', () => {
    expect(costPlusPrice('risedronate (Actonel) tablets')?.price).toBe(31.54)
  })

  it('prices the correct osteoporosis-dose zoledronic acid/Reclast, not the oncology dose', () => {
    expect(goodRxPrice('zoledronic acid')?.price).toBe(81.49)
    expect(goodRxPrice('Reclast (brand zoledronic acid)')?.price).toBe(81.49)
    // The 4mg/5mL oncology-dosing formulation (Paget's disease/malignancy) is a real, distinct,
    // unpriced product -- pricing it at the 5mg/100mL osteoporosis rate would be a dosage mismatch.
    expect(goodRxPrice('Zoledronic acid 4 mg')).toBeNull()
    expect(goodRxPrice('zoledronic acid intravenous solution 4 mg/5 mL (Zometa-equivalent)')).toBeNull()
  })

  it('prices abaloparatide/Tymlos without colliding with the teriparatide/Forteo rule', () => {
    expect(goodRxPrice('abaloparatide (Tymlos)')?.price).toBe(3030)
    expect(goodRxPrice('teriparatide (Forteo)')).toBeNull()
    expect(costPlusPrice('teriparatide (Forteo)')?.price).toBe(775.15)
  })
})

/** Every drug name a live cell can render: the preferred agent + its covered alternatives,
 * across active (non-comingSoon) classes only -- what a user can actually see today. */
function coveredDrugNames(): string[] {
  return coveredCashNames(guides)
}

describe('potassium chloride prices only the captured 20 mEq tablet', () => {
  it('withholds the price from a 10 mEq product named in the drug text', () => {
    const name = 'Potassium chloride ER tablet 10 mEq'
    expect(costPlusPrice(name, name)).toBeNull()
    expect(costPlusPrice('Potassium chloride extended-release tablet', '20 mEq')?.quantity).toMatch(/20mEq/)
  })
})

describe('cash price coverage across the live formulary', () => {
  it('reports the exact new or resolved cash-rule gaps, even when the total is unchanged', () => {
    const unmatched = coveredDrugNames().filter((name) => !hasCashLinkRule(name))
    expect(cashGapChanges(unmatched, knownCashGaps)).toEqual({ added: [], resolved: [] })
    expect(knownCashGaps).toEqual([...new Set(knownCashGaps)].sort())
  })

  it('every explicit cash-link rule carries a captured-at date', () => {
    const matched = coveredDrugNames().filter((name) => hasCashLinkRule(name))
    for (const name of matched) {
      expect(pricesCapturedAt(name), `${name} has a rule but no pricesCapturedAt`).not.toBeNull()
    }
  })

  it('every explicit cash-link rule has a price snapshot, except known unavailable cases', () => {
    // Weekly-patch family (rule: estradiol.*(weekly|patch|transdermal)|climara): GoodRx's generic
    // page defaults to a different dose than the 0.05mg Climara product cited, and Cost Plus Drugs
    // had 0.05mg out of stock at capture time -- link-only by design, not a bug. Covers the brand
    // (Climara/Menostar/Alora) and generic "estradiol transdermal/patch" phrasings that fall to
    // this rule. Alora added 2026-07-07 (VA gather) -- same brand family, no separate price rule.
    // meclofenamate/salsalate/quinapril: confirmed not carried by Cost Plus (search returns only
    // an unrelated fuzzy match); GoodRx pending -- a real "Press & Hold" bot-check blocked
    // repeated attempts in the 2026-07-16 session after one successful lookup. Bare "ketoprofen"
    // (not ER): Cost Plus only carries the 200mg extended-release capsule, not the
    // immediate-release 50/75mg one; GoodRx pending for the same reason.
    const KNOWN_PRICE_UNAVAILABLE = [
      // Brand Singulair: link only, so it never shows the generic price.
      /singulair/i,
      // 2026-12-23: link-only glaucoma, finerenone and Exelon rules. Bimatoprost with no
      // concentration named has no single price.
      /^\s*(lumigan|vyzulta|travatan|exelon)\b/i,
      /latanoprostene|kerendia|finerenone/i,
      /^(?!.*0\.0[13] ?%).*\bbimatoprost\b/i,
      /climara/i,
      // 2026-12-14: Airsupra (albuterol/budesonide) is brand-only; no cash price captured yet.
      /airsupra/i,
      // 2026-10-22 MA next-11 topics: specialty brands and injectables with no plain cash price, and
      // tofacitinib, whose Cost Plus price could not be re-verified.
      /tofacitinib|xeljanz/i,
      /sofosbuvir|epclusa|bictegravir|biktarvy|dupilumab|dupixent|ixekizumab|taltz/i,
      /upadacitinib|rinvoq|suvorexant|belsomra|paliperidone|invega|risperdal consta|microsphere|glecaprevir|mavyret/i,
      /adalimumab|humira|hadlima|hyrimoz|cyltezo|yusimry|simlandi|amjevita|ustekinumab|stelara|wezlana|selarsdi|pyzchiva|otulfi|imuldosa|yesintek|steqeyma|starjemza|hulio/i,
      // 2026-10-21 new topics: brand weight-loss GLP-1s and CGRP/PCSK9 injectables show only
      // manufacturer savings offers on GoodRx, not a cash price.
      /wegovy|zepbound|saxenda|foundayo|weight management/i,
      /qulipta|atogepant|praluent|alirocumab/i,
      /nurtec|rimegepant|repatha|evolocumab|aimovig|erenumab|ajovy|fremanezumab|emgality|galcanezumab/i,
      /menostar/i,
      /levonorgestrel/i,
      /combipatch/i,
      /norethindrone.*(transdermal|patch)/i,
      /evamist/i,
      /alora/i,
      /estradiol transdermal(?! system)/i,
      /estradiol patch/i,
      /meclofenamate/i,
      /salsalate/i,
      /ketoprofen/i,
      /quinapril/i,
      /accupril/i,
      /striverdi/i,
      /olodaterol/i,
      /trelegy/i,
      /epinephrine/i,
      /bevespi/i,
      /metaproterenol/i,
      /seebri/i,
      /duaklir/i,
      /serevent/i,
      /breztri/i,
      /mounjaro/i,
      /tirzepatide/i,
      /invokana/i,
      /canagliflozin/i,
      /novolog/i,
      /insulin aspart/i,
      /merilog/i,
      /humulin/i,
      /novolin/i,
      /fiasp/i,
      /levemir/i,
      /detemir/i,
      /soliqua/i,
      /lixisenatide/i,
      /alogliptin/i,
      /saxagliptin/i,
      /synjardy/i,
      /trijardy/i,
      /glyxambi/i,
      /evamist/i,
      /depo-estradiol/i,
      /crinone/i,
      /femring/i,
      /endometrin/i,
      /intrarosa/i,
      /prasterone/i,
      /osphena/i,
      /ospemifene/i,
      /menest/i,
      /estratest/i,
      /\beemt\b/i,
      /covaryx/i,
      /esterified estrogens/i,
      /estrogens-methyltestosterone/i,
      /angeliq/i,
      /drospirenone/i,
      /bijuva/i,
      /prefest/i,
      /norgestimate/i,
      /estring/i,
      /estradiol valerate/i,
      /estropipate/i,
      /progesterone.*(intramuscular|injection|\boil\b)/i,
      /progesterone.*(suppositor|insert)/i,
      // Premarin's regex broadened 2026-07-16 to catch "estrogens conjugated" (reversed word
      // order) -- this now also matches Premarin Vaginal cream and other conjugated-estrogens
      // phrasings that were never priced (only the 0.3mg oral tablet is captured above).
      /premarin/i,
      /conjugated estrogen/i,
      /estrogens?,? conjugated/i,
      // 2026-08-11: VoSpire ER / oral extended-release albuterol tablet (Cost Plus doesn't carry
      // it, GoodRx blocked before a price could be captured) and Apidra/glulisine (Cost Plus
      // doesn't carry any insulin, GoodRx blocked) -- both link-only rules added this session,
      // see cash.ts.
      /vospire/i,
      /albuterol.*\bER\b/i,
      /apidra/i,
      /glulisine/i,
      // 2026-12-23: constipation topic. Cost Plus's price list carries no linaclotide, plecanatide,
      // PEG 3350 or brand Amitiza; link only.
      /linaclotide|linzess|plecanatide|trulance|^\s*amitiza|polyethylene glycol 3350 powder/i,
      // 2026-12-23: opioid-induced constipation. Cost Plus lists none of the three; no GoodRx price
      // captured yet (backlog).
      /naloxegol|movantik|naldemedine|symproic|methylnaltrexone|relistor/i,
    ]
    const matched = coveredDrugNames().filter((name) => hasCashLinkRule(name))
    const missingPrice = matched.filter((name) => !goodRxPrice(name) && !costPlusPrice(name))
    // Out of stock in today's Cost Plus snapshot (scripts/costplus.mjs) -> no price, link kept.
    const outOfStock = (name: string) => {
      const path = costPlusUrl(name)?.split('/medications/')[1]?.replace(/\/$/, '').toLowerCase()
      return path !== undefined && (costPlusSnapshot.paths as Record<string, { inStock?: boolean }>)[path]?.inStock === false
    }
    const unexpected = missingPrice.filter(
      (name) => !priceSuppressedByForm(name) && !outOfStock(name) && !KNOWN_PRICE_UNAVAILABLE.some((re) => re.test(name)),
    )
    expect(unexpected).toEqual([])
  })
})

// Codex review, PR 20: combo and low-dose patches must not inherit the plain 0.05 mg price.
describe('distinct estradiol patch products stay unpriced', () => {
  it.each([
    'CLIMARA PRO',
    'CLIMARA PRO (estradiol-levonorgestrel patch)',
    'CombiPatch (estradiol/norethindrone acetate transdermal)',
    'Menostar (estradiol 0.014 mg/day)',
    'CLIMARA (brand)',
    'EVAMIST (estradiol transdermal spray)',
    'TWIRLA (contraceptive patch, ethinyl estradiol/levonorgestrel)',
  ])(
    '%s has no borrowed price',
    (name) => {
      expect(goodRxPrice(name)).toBeNull()
      expect(costPlusPrice(name)).toBeNull()
    },
  )
  it('a contraceptive levonorgestrel patch never links to Climara Pro', () => {
    expect(goodRxUrl('TWIRLA (contraceptive patch, ethinyl estradiol/levonorgestrel)')).not.toMatch(/climara-pro/)
  })
  it('plain weekly patch keeps its captured price', () => {
    expect(goodRxPrice('Estradiol transdermal patch (weekly)')?.price).toBe(51.66)
  })
})

// Weight-loss GLP-1s share an INN with diabetes products; a Wegovy cell once showed Ozempic's $199
// and a Saxenda cell Victoza's $154 (found 2026-10-21). They must never borrow those prices.
describe('weight-loss GLP-1s never borrow a diabetes product price', () => {
  it.each(['Semaglutide (weight management)', 'semaglutide (Wegovy)', 'Wegovy', 'Liraglutide 3 mg (weight management)', 'Saxenda', 'Zepbound (tirzepatide)', 'Tirzepatide (weight management)'])(
    '%s',
    (name) => {
      expect(goodRxPrice(name)).toBeNull()
      expect(goodRxUrl(name)).not.toMatch(/ozempic|victoza|mounjaro/)
    },
  )
  it('diabetes semaglutide keeps its Ozempic price', () => {
    expect(goodRxPrice('Semaglutide (Ozempic)')).not.toBeNull()
  })
  // 2026-12-07: generic Saxenda is its own Cost Plus product (5 pens); never the Victoza pens.
  it.each(['Liraglutide (weight management)', 'Saxenda'])('%s links the weight-management liraglutide product', (name) => {
    expect(costPlusUrl(name)).toMatch(/liraglutide--weight-management/)
    expect(costPlusPrice(name)?.quantity).toMatch(/5 pens/)
  })
  it('diabetes liraglutide keeps the Victoza pens', () => {
    expect(costPlusUrl('Liraglutide (Victoza)')).toMatch(/liraglutide-18-mg_3ml-solution-pen-injector-9/)
  })
})

// Codex review, PR 22: methylphenidate rules priced other dosage forms with tablet quotes.
describe('methylphenidate prices only the captured forms', () => {
  it.each(['Methylphenidate ER (generic Ritalin LA)', 'Methylphenidate ER capsule', 'Onyda XR (methylphenidate ER suspension)', 'Methylphenidate transdermal patch (Daytrana)', 'Methylphenidate oral solution', 'Methylphenidate chewable tablet', 'Ritalin LA', 'Dexmethylphenidate ER', 'Methylphenidate ER (diffusion) tablet 27, 36, 54 mg', 'Methylphenidate ER tablet 10 mg and 20 mg (generic)', 'Methylphenidate HCl Cap,Er Sprinkle,Biphasic 40-60 (10 mg, 15 mg)', 'Methylphenidate ER'])(
    '%s has no borrowed price',
    (name) => expect(goodRxPrice(name)).toBeNull(),
  )
  it('mixed amphetamine salts IR phrasings share the captured price', () => {
    expect(goodRxPrice('Amphetamine salt combination (immediate-release)')?.price).toBe(32.31)
    expect(goodRxPrice('Adderall XR (amphetamine salt combination ER)')).toBeNull()
  })
  it('phentermine capsules never borrow the tablet price', () => {
    expect(goodRxPrice('Phentermine HCl oral capsule')).toBeNull()
    expect(goodRxPrice('Phentermine HCl')?.price).toBe(21.52)
  })
  it('lisdexamfetamine chewables never borrow the capsule price', () => {
    expect(goodRxPrice('Lisdexamfetamine chewable tablet (generic Vyvanse chewable)')).toBeNull()
    expect(goodRxPrice('Lisdexamfetamine dimesylate')?.price).toBe(67.78)
  })
  it('prices osmotic ER tablets and plain IR tablets', () => {
    expect(goodRxPrice('Methylphenidate hydrochloride extended-release (osmotic)')?.price).toBe(39.49)
    expect(goodRxPrice('Methylphenidate ER (osmotic tablet)')?.price).toBe(39.49)
    expect(goodRxPrice('Methylphenidate ER 24 hr tablet 18 mg, 27 mg')?.price).toBe(39.49)
    expect(goodRxPrice('Methylphenidate ER-OROS (generic Concerta)')?.price).toBe(39.49)
    expect(goodRxPrice('Methylphenidate hydrochloride')?.price).toBe(25.78)
  })
})

// Codex review, PR 22: more dosage forms that must not borrow a tablet price.
describe('form-specific prices for the new topics', () => {
  it.each([
    'Sumatriptan Succinate Subcutaneous Cartridge',
    'Sumatriptan succinate subcutaneous solution',
    'Amphetamine-dextroamphetamine CP24 capsule, 5/10/15/20/25/30 mg',
    'Phendimetrazine Tartrate Capsule, Extended Release (105 mg)',
    'Atorvastatin oral suspension (Atorvaliq)',
    'Amphetamine sulfate ER oral suspension (Adzenys ER)',
  ])('%s has no borrowed price', (name) => expect(goodRxPrice(name)).toBeNull())
  it('the captured tablet forms keep their prices', () => {
    expect(goodRxPrice('Sumatriptan succinate')?.price).toBe(29.85)
    expect(goodRxPrice('Phendimetrazine tartrate')?.price).toBe(32.51)
    expect(goodRxPrice('Atorvastatin calcium')?.price).toBe(15.24)
  })
})

// Dataset-wide guard (2026-10-21, after Codex flagged ~10 form mismatches one by one): a priced
// match must not cross dosage forms. If the captured quantity is for tablets, a covered name that
// says capsule/solution/patch/etc. is a different product and must not borrow the price.
describe('no covered name borrows a price captured for a different dosage form', () => {
  const FORMS: [RegExp, RegExp][] = [
    [/\b(tablets?|tabs?)\b/i, /\b(capsules?|cp24|solution|suspension|patch|transdermal|injection|subcutaneous|cartridge|pen|syringe|spray|nasal|chewable|ODT|orally disintegrating|gel|cream)\b/i],
    [/\b(capsules?|caps?)\b/i, /\b(tablets?|solution|suspension|patch|injection|chewable|ODT)\b/i],
  ]
  const ALL_GUIDES = true
  it('holds for every covered drug name', () => {
    const offenders: string[] = []
    for (const g of (rawData as unknown as Formulary).guides) {
      if (!ALL_GUIDES && !['adhd', 'lipids', 'weight', 'migraine'].includes(g.topicId)) continue
      for (const r of g.records) {
        const names = [r.preferredAgent.inn, ...(r.alternatives ?? []).map((a) => a.drug)]
        for (const n of names) {
          const q = goodRxPrice(n)?.quantity
          if (!q) continue
          for (const [captured, other] of FORMS) {
            if (captured.test(q) && other.test(n) && !captured.test(n)) offenders.push(`${n} -> ${q}`)
          }
        }
      }
    }
    expect([...new Set(offenders)]).toEqual([])
  })
})

// Codex review, PR 22: a suppressed cross-form price must not keep the other form's deep links.
describe('form-conflicting names drop the captured product links', () => {
  it.each([
    ['metformin ER (generic Glucophage XR)', undefined],
    ['metformin hydrochloride extended-release tablet 500 mg', undefined],
    ['Glucophage XR', undefined],
    ['metformin', '500 mg ER tablet'],
    ['metformin', '500 mg sustained-release (SR) tablet'],
  ])('%s %s cannot borrow an immediate-release capture', (name, strength) => {
    expect(priceSuppressedByForm(name, strength)).toBe(true)
    expect(goodRxPrice(name, strength)).toBeNull()
    expect(costPlusPrice(name, strength)).toBeNull()
    expect(goodRxUrl(name, strength)).not.toContain('?')
    expect(costPlusUrl(name, strength)).toBeNull()
  })

  it('retains immediate-release metformin and independently captured ER combination prices', () => {
    expect(goodRxPrice('metformin', '500 mg immediate-release tablet')?.price).toBe(29.63)
    expect(costPlusPrice('metformin', '500 mg immediate-release tablet')).not.toBeNull()
    expect(costPlusPrice('Xigduo XR (dapagliflozin-metformin)')).not.toBeNull()
    expect(costPlusUrl('Xigduo XR (dapagliflozin-metformin)')).toContain('extended-release')
  })

  it('Premarin vaginal cream gets no tablet params and no Cost Plus tablet link', () => {
    const name = 'Premarin vaginal cream'
    expect(priceSuppressedByForm(name)).toBe(true)
    expect(goodRxUrl(name)).not.toContain('?')
    expect(costPlusUrl(name)).toBeNull()
  })
})

// Found adding the MA dermatology and pain guides (2026-10-22): molecule-only rules borrowed prices.
describe('topical mometasone and hydrocodone-ibuprofen do not borrow other products\' prices', () => {
  it.each(['Mometasone furoate 0.1% cream', 'Mometasone furoate external', 'Hydrocodone and ibuprofen tablets'])(
    '%s has no borrowed price',
    (name) => expect(goodRxPrice(name)).toBeNull(),
  )
  it('the Asmanex inhaler and plain ibuprofen keep theirs', () => {
    expect(goodRxPrice('Asmanex HFA (mometasone furoate)')).not.toBeNull()
    expect(goodRxPrice('Ibuprofen 600 mg tablet')).not.toBeNull()
  })
})

// 2026-10-22: the new single-agent HCTZ rule sits at the top of the list; ACE/HCTZ combinations
// must keep falling through to their ACE-inhibitor rules.
describe('HCTZ rule leaves ACE combinations alone', () => {
  it.each(['benazepril-hydrochlorothiazide', 'Enalapril (and enalapril HCTZ) tablets', 'quinapril-hydrochlorothiazide'])(
    '%s does not resolve to the HCTZ product',
    (name) => expect(goodRxUrl(name)).not.toContain('/hydrochlorothiazide'),
  )
})

// Codex review, PR 23: each adalimumab biosimilar links to its own GoodRx page, not Humira's.
describe('adalimumab biosimilars keep their own cash links', () => {
  it.each([['Adalimumab-adaz', 'hyrimoz'], ['Adalimumab-bwwd', 'hadlima'], ['Adalimumab-ryvk', 'simlandi'], ['Humira', 'humira']])(
    '%s -> %s',
    (name, slug) => expect(goodRxUrl(name)).toBe(`https://www.goodrx.com/${slug}`),
  )
})

describe('ustekinumab biosimilars keep their own cash links', () => {
  it.each([['Ustekinumab-kfce', 'yesintek'], ['Ustekinumab-ttwe', 'pyzchiva'], ['Stelara', 'stelara']])(
    '%s -> %s',
    (name, slug) => expect(goodRxUrl(name)).toBe(`https://www.goodrx.com/${slug}`),
  )
})

// Code review, PR 23: molecule-substring matches priced the wrong product.
describe('new-topic rules do not capture neighbouring products', () => {
  it('metoprolol tartrate is not priced as succinate ER', () => {
    expect(goodRxUrl('Metoprolol tartrate 25, 50 mg tablet')).toContain('/metoprolol?')
    expect(goodRxUrl('Metoprolol succinate ER 50 mg')).toContain('/metoprolol-succinate-er')
    // Brand-first names do not take the generic quote (code review round 2).
    expect(goodRxPrice('Toprol XL (metoprolol succinate)')).toBeNull()
    expect(goodRxPrice('Myrbetriq (mirabegron)')).toBeNull()
    expect(goodRxPrice('Hydrocodone-acetaminophen 7.5/325 and 10/325 mg')).toBeNull()
    expect(goodRxUrl('amlodipine-benazepril')).not.toContain('/benazepril')
  })
  it.each(['Desvenlafaxine ER (generic)', 'Pristiq (desvenlafaxine)', 'Levamlodipine 2.5, 5 mg tablets', 'Benzhydrocodone/acetaminophen (Apadaz)', 'Seroquel, Zyprexa, Risperdal (brands)'])(
    '%s has no borrowed price',
    (name) => expect(goodRxPrice(name)).toBeNull(),
  )
})

describe('Cost Plus price-list snapshot', () => {
  it('has an entry for every rule with a Cost Plus path (run `npm run costplus -- --write`)', () => {
    const paths = costPlusSnapshot.paths as Record<string, unknown>
    const missing = CASH_LINK_RULES.filter((r) => r.costPlusPath && !(r.costPlusPath.toLowerCase() in paths)).map((r) => r.costPlusPath)
    expect(missing).toEqual([])
  })

  it('prices from the snapshot and dates it separately from GoodRx', () => {
    const p = costPlusPrice('Sumatriptan succinate')
    expect(p?.capturedAt).toBe(costPlusSnapshot.fetchedAt)
    expect(p?.quantity).toBe('9 tablets, 50mg')
    expect(pricesCapturedAt('Sumatriptan succinate')).toBe('2026-10-21')
  })

  it('does not price combinations from a single-agent Cost Plus rule', () => {
    expect(costPlusUrl('Atenolol/chlorthalidone')).toBeNull()
    expect(costPlusUrl('Clindamycin/benzoyl peroxide 1%/5% gel')).not.toContain('clindamycinphosphate-0_01-gel')
    expect(costPlusUrl('Oxybutynin chloride ER 10 mg')).not.toContain('oxybutyninchloride-5mg-tablet')
  })
})

describe('strength-aware cash lookups', () => {
  it('prices a pick at its own strength from the Cost Plus variants', () => {
    const p = costPlusPrice('Duloxetine', '60 mg delayed-release capsule')
    expect(p?.quantity).toBe('30 capsules, 60mg')
    expect(costPlusUrl('Duloxetine', '60 mg delayed-release capsule')).toContain('60mg-capsule')
  })

  it('never shows a GoodRx price captured at another strength, and re-pins the link', () => {
    expect(goodRxPrice('Duloxetine', '60 mg delayed-release capsule')).toBeNull()
    expect(goodRxUrl('Duloxetine', '60 mg delayed-release capsule')).toContain('dosage=60mg')
    expect(goodRxUrl('Gabapentin', '600 mg tablet')).toContain('form=tablet')
  })

  it('leaves lists, combinations and missing strengths alone', () => {
    expect(goodRxPrice('Duloxetine', '20 / 30 / 60 mg capsule')).toEqual(goodRxPrice('Duloxetine'))
    expect(goodRxPrice('Duloxetine')).not.toBeNull()
    expect(costPlusPrice('Budesonide-formoterol', '160/4.5 mcg')).toEqual(costPlusPrice('Budesonide-formoterol'))
  })
  it('never prices a combination pick at another pair (PR 28 review)', () => {
    expect(goodRxPrice('Estradiol / norethindrone acetate (oral combination tablet)', '2 mg / 1 mg tablet')).toBeNull()
    expect(costPlusPrice('Estradiol / norethindrone acetate (oral combination tablet)', '2 mg / 1 mg tablet')).toBeNull()
    expect(goodRxPrice('Fluticasone propionate-salmeterol (HFA inhaler)', '115 mcg / 21 mcg per actuation')).toBeNull()
    expect(costPlusPrice('Fluticasone propionate-salmeterol (HFA inhaler)', '115 mcg / 21 mcg per actuation')).toBeNull()
    expect(goodRxPrice('Estradiol / norethindrone acetate', '0.5 mg/0.1 mg')).not.toBeNull()
  })
})

describe('GoodRx prices at other strengths', () => {
  it('prices and links a pick at a captured variant strength', () => {
    expect(goodRxPrice('Atorvastatin calcium', '10 mg tablet')?.price).toBe(14.69)
    expect(goodRxUrl('Atorvastatin calcium', '10 mg tablet')).toBe(
      'https://www.goodrx.com/atorvastatin?label_override=atorvastatin&form=tablet&dosage=10mg&quantity=30',
    )
    expect(goodRxUrl('Fluticasone propionate', '44 mcg/actuation HFA inhaler')).toContain('fluticasone-propionate-hfa?')
  })
  it('keeps the rule price at its own strength and none at an uncaptured one', () => {
    expect(goodRxPrice('Atorvastatin calcium', '40 mg tablet')?.price).toBe(15.24)
    expect(goodRxPrice('Atorvastatin calcium', '20 mg tablet')).toBeNull()
  })
})

describe('albuterol-family products never take the HFA inhaler price', () => {
  // Codex, PR #47: "albuterol sulfate oral syrup/tablet" showed $41.45 / $46.38 for an HFA inhaler.
  it('prices oral albuterol as the tablet or syrup', () => {
    expect(costPlusPrice('albuterol sulfate oral syrup/tablet')?.quantity).toBe('30 tablets, 2mg')
    expect(costPlusPrice('albuterol sulfate oral syrup 2mg/5ml')?.quantity).toBe('120 mL oral syrup, 2mg/5mL')
    expect(costPlusUrl('albuterol sulfate oral tablet')).toContain('albuterol-sulfate-2mg-tablet')
    expect(goodRxPrice('albuterol sulfate oral syrup')).toBeNull()
    expect(costPlusPrice('Albuterol sulfate HFA')?.quantity).toBe('1 HFA inhaler, 90mcg')
  })
  it('prices levalbuterol as levalbuterol, by form, and leaves Airsupra unpriced', () => {
    expect(costPlusPrice('Levalbuterol HFA')?.quantity).toBe('1 inhaler, 45mcg, 15g')
    expect(costPlusPrice('Levalbuterol HCl nebulizer solution')?.quantity).toBe('box of 30 vials, 0.63mg/3mL')
    expect(costPlusPrice('AIRSUPRA (albuterol/budesonide)')).toBeNull()
    expect(goodRxPrice('AIRSUPRA (albuterol/budesonide)')).toBeNull()
  })
})

describe('combination and pack-size variants', () => {
  it('prices a combination pick at its own pair, written in either order', () => {
    expect(goodRxPrice('Estradiol / norethindrone acetate', '1 mg / 0.5 mg tablet')?.price).toBe(56.53)
    expect(costPlusPrice('Estradiol / norethindrone acetate', '1 mg/0.5 mg tablet')?.quantity).toBe('28 tablets, 1mg/0.5mg')
    expect(goodRxPrice('Ethinyl estradiol / norethindrone', '2.5 mcg/0.5 mg tablet')?.price).toBe(75.02)
    expect(costPlusUrl('Ethinyl estradiol / norethindrone', '2.5 mcg/0.5 mg tablet')).toContain('0_5mg-2_5mcg')
    expect(goodRxPrice('fluticasone propionate-salmeterol', '100/50 mcg/inhalation powder (Diskus)')?.price).toBe(55.98)
  })
  it('reads a pair written with a dash (code review)', () => {
    expect(goodRxPrice('estradiol-norethindrone acetate', '1 mg-0.5 mg tablet')?.price).toBe(56.53)
    expect(goodRxPrice('fluticasone-salmeterol', '100mcg-50mcg/dose dry powder inhaler')?.price).toBe(55.98)
    expect(goodRxPrice('fluticasone-salmeterol', '115-21 mcg/actuation HFA inhalation aerosol')).toBeNull()
    expect(costPlusPrice('fluticasone-salmeterol', '115-21 mcg/actuation HFA inhalation aerosol')).toBeNull()
  })
  it('prices a twice-weekly patch as twice-weekly (code review)', () => {
    expect(goodRxPrice('Estradiol transdermal patch (twice-weekly)', '0.05 mg/day, twice-weekly patch')?.quantity).toMatch(/twice-weekly/)
  })
  it('routes ethinyl estradiol/norethindrone to the femhrt rule, not Activella', () => {
    expect(goodRxUrl('Ethinyl estradiol / norethindrone acetate', '1 mg / 5 mcg tablet')).toContain('/jinteli')
  })
  it('never prices or pins a pair it has no variant for', () => {
    expect(goodRxPrice('fluticasone propionate-salmeterol', '500/50 mcg/inhalation powder')).toBeNull()
    expect(goodRxUrl('Estradiol / norethindrone acetate', '2 mg / 1 mg tablet')).toBe('https://www.goodrx.com/activella')
    expect(costPlusUrl('fluticasone propionate-salmeterol', '500/50 mcg/inhalation powder')).toBeNull()
  })
  it('a single-strength key never matches a pair, and a pair key never matches one strength', () => {
    expect(costPlusPrice('Estradiol / norethindrone acetate', '1 mg tablet')).not.toBeNull() // no pair named: rule price
    expect(goodRxPrice('Oxybutynin chloride ER', '5 mg extended-release tablet')?.quantity).toBe('30 tablets, 5mg ER')
  })
  it('prices Cost Plus pack-size variants at their own count', () => {
    expect(costPlusPrice('budesonide', '0.25 mg/2 mL inhalation suspension')?.price).toBe(29.72)
    expect(costPlusPrice('fluticasone propionate', '44 mcg/actuation HFA inhaler')?.price).toBe(145.29)
  })
})

describe('strength matching edge cases (code review round 2)', () => {
  it('drops rate and concentration denominators before comparing', () => {
    expect(goodRxPrice('estradiol', '0.05 mg/24 hr (transdermal patch)')).toBeNull()
    expect(costPlusPrice('Budesonide', '180 mcg/actuation')).toBeNull()
  })
  it('keeps a price whose strength is in the pick list, and links no other strength', () => {
    expect(goodRxPrice('Estradiol', '0.5 / 1 / 2 mg tablet')).not.toBeNull()
    expect(costPlusUrl('Gabapentin', '600 mg tablet')).toBeNull()
  })
  it('treats an ODT named only in the strength as another product', () => {
    expect(goodRxPrice('Olanzapine', '5 mg orally disintegrating tablet')).toBeNull()
    expect(goodRxUrl('Olanzapine', '5 mg orally disintegrating tablet')).toBe('https://www.goodrx.com/olanzapine')
  })
})


describe('common-drug topic rules (2026-11-06)', () => {
  it('prices the generic picks but not the branded products sharing the molecule', () => {
    for (const n of ['Famotidine (tablet)', 'Doxycycline hyclate (capsule)', 'Tamsulosin (capsule)', 'Furosemide (tablet)'])
      expect(goodRxPrice(n), n).not.toBeNull()
    for (const n of ['PEPCID (famotidine) tablet', 'MONDOXYNE NL (doxycycline hyclate, brand)', 'Flomax (tamsulosin)', 'Lasix (furosemide)', 'Furoscix (furosemide) on-body infusor'])
      expect(hasCashLinkRule(n), n).toBe(false)
  })
})

describe('delayed-release products keep their own price (Codex, 2026-11-06)', () => {
  it('routes only risedronate DR to Atelvia', () => {
    expect(goodRxUrl('Atelvia (risedronate delayed-release)')).toMatch(/atelvia/i)
    for (const n of ['Omeprazole (delayed-release capsule)', 'Pantoprazole sodium (delayed-release tablet)', 'Duloxetine HCl delayed-release', 'Naproxen DR (delayed-release tablet)', 'Fluoxetine delayed-release capsule 90 mg'])
      expect(goodRxUrl(n), n).not.toMatch(/atelvia/i)
  })
  it('prices the PPI picks as PPIs and leaves DR naproxen and weekly fluoxetine unpriced', () => {
    expect(goodRxPrice('Omeprazole (delayed-release capsule)')?.quantity).toBe('30 capsules, 20mg')
    expect(goodRxPrice('Pantoprazole sodium (delayed-release tablet)')?.quantity).toBe('30 tablets, 40mg')
    expect(goodRxPrice('Naproxen DR (delayed-release tablet)')).toBeNull()
    expect(goodRxPrice('Fluoxetine delayed-release capsule 90 mg')).toBeNull()
  })
})

describe('Dovato cash rule', () => {
  const dovato = [
    'Dovato (dolutegravir/lamivudine) 50/300 mg tablet',
    'Dolutegravir-lamivudine (Dovato)',
    'Dolutegravir sodium/lamivudine (Dovato)',
    'Dolutegravir and lamivudine (Dovato)',
    'DOVATO (dolutegravir-lamivudine) 50-300 mg',
  ]
  it.each(dovato)('prices %s at the captured GoodRx standard price', (name) => {
    expect(goodRxPrice(name)).toEqual({ price: 3223, quantity: '30 tablets, 50/300mg' })
    expect(goodRxUrl(name)).toBe('https://www.goodrx.com/dovato')
    expect(pricesCapturedAt(name)).toBe('2026-11-22')
    expect(costPlusUrl(name)).toBeNull()
    expect(cashNote(name)).toMatch(/\$2,897 \(Weis\) to \$3,597 \(Costco\)/)
  })
  it('keeps the price at the pick strength', () => {
    expect(goodRxPrice('Dolutegravir-lamivudine', '50 mg/300 mg tablet')?.price).toBe(3223)
  })
  it.each([
    'Dolutegravir-abacavir-lamivudine (Triumeq)',
    'Abacavir/dolutegravir/lamivudine (Triumeq) 600/50/300 mg',
    'TRIUMEQ (dolutegravir/abacavir/lamivudine) tablet',
    'Dolutegravir-rilpivirine (Juluca)',
    'Darunavir-cobicistat-FTC-TAF (Symtuza), rilpivirine-FTC-TAF (Odefsey), dolutegravir-rilpivirine (Juluca)',
  ])('never prices sibling dolutegravir product %s as Dovato', (name) => {
    expect(goodRxPrice(name)?.price).not.toBe(3223)
  })
})


describe('alternative labels retain captured products and reject other strengths/devices', () => {
  it.each(['Vagifem (estradiol vaginal insert)', 'Yuvafem 10 mcg', 'Jinteli 1-5 mg-mcg', 'Ventolin HFA 108 mcg/act'])('restores the captured GoodRx price for %s', name => {
    expect(goodRxPrice(name, name)).not.toBeNull()
  })
  it('retains the exact vaginal cream Cost Plus capture', () => {
    const name = 'estradiol vaginal cream 0.01%'
    expect(costPlusPrice(name, name)).not.toBeNull()
    expect(costPlusUrl(name, name)).toContain('estradiol-0_01-')
  })
  it.each(['tacrolimus 0.03% ointment', 'tretinoin 0.05% cream', 'tretinoin 0.1% cream'])('does not borrow a captured concentration for %s', name => {
    expect(goodRxPrice(name, name)).toBeNull()
    // A captured Cost Plus variant may be used, but the old concentration must never be shown.
    const point = costPlusPrice(name, name)
    if (point) expect(point.quantity).toContain(name.match(/\d+(?:\.\d+)?%/)![0])
  })
  it('keeps prices for the captured concentrations', () => {
    expect(costPlusPrice('tacrolimus 0.1% ointment', 'tacrolimus 0.1% ointment')).not.toBeNull()
    expect(costPlusPrice('tretinoin 0.025% cream', 'tretinoin 0.025% cream')).not.toBeNull()
  })
  it('withholds HFA price and product link from dry powder devices', () => {
    for (const name of ['ProAir RespiClick', 'ProAir Digihaler']) {
      expect(goodRxPrice(name, name)).toBeNull()
      expect(costPlusPrice(name, name)).toBeNull()
      expect(costPlusUrl(name, name)).toBeNull()
      expect(goodRxUrl(name, name)).not.toContain('?')
    }
    expect(goodRxPrice('Olanzapine', '5 mg orally disintegrating tablet')).toBeNull()
  })
  it('selects dabigatran single-strength variants rather than borrowing the 75 mg quote', () => {
    for (const strength of ['110', '150']) {
      const name = `dabigatran etexilate ${strength} mg capsules`
      expect(costPlusPrice(name, name)?.quantity).toContain(`${strength}mg`)
      expect(costPlusUrl(name, name)).not.toContain('75mg')
    }
    expect(costPlusPrice('dabigatran etexilate', '220 mg capsule')).toBeNull()
    expect(costPlusUrl('dabigatran etexilate', '220 mg capsule')).toBeNull()
  })
  it('ignores explanatory price notes in single-strength comparisons', () => {
    const point = { price: 1, quantity: '30 tablets, 5mg (10mg/20mg priced the same)' }
    expect(strengthMismatch(point, '5 mg tablet')).toBeNull()
    expect(strengthMismatch(point, '10 mg tablet')).toBe('10mg')
  })
  it('does not price once-daily clindamycin gel at the twice-daily gel capture', () => {
    for (const name of ['Clindamycin phosphate 1% gel (once-daily)', 'Clindamycin phosphate gel (Clindagel)', 'Clindamycin phosphate once-daily gel']) {
      expect(costPlusPrice(name, name)).toBeNull()
      expect(costPlusUrl(name, name)).toBeNull()
    }
    expect(costPlusPrice('Clindamycin phosphate 1% gel (twice-daily)', '1% gel')?.quantity).toContain('1% gel')
  })
  it('reads a slash list of three strengths as a list, not a combination (PR #45 review)', () => {
    // MGB's "Buspirone 5/10/15 mg" alternative showed the 7.5 mg Cost Plus price and link.
    expect(strengthMismatch({ price: 1, quantity: '30 tablets, 7.5mg' }, 'Buspirone 5/10/15 mg')).toBe(true)
    expect(costPlusPrice('Buspirone 5/10/15 mg', 'Buspirone 5/10/15 mg')).toBeNull()
    expect(costPlusUrl('Buspirone 5/10/15 mg', 'Buspirone 5/10/15 mg')).toBeNull()
    expect(strengthMismatch({ price: 1, quantity: '30 tablets, 10mg' }, 'Buspirone 5/10/15 mg')).toBeNull()
  })
  it('retains genuine captured combination strengths written in parentheses', () => {
    const point = { price: 1, quantity: '28 tablets (1mg/0.5mg)' }
    expect(strengthMismatch(point, '1 mg/0.5 mg tablet')).toBeNull()
    expect(strengthMismatch(point, '2 mg/1 mg tablet')).toBe('1/2')
  })
  it('does not read a note in the captured quantity as a combination strength', () => {
    const name = 'dabigatran etexilate (generic Pradaxa) 75 mg / 110 mg / 150 mg capsules'
    expect(costPlusPrice(name, name)?.quantity).toContain('75mg')
    expect(costPlusUrl(name, name)).toContain('dabigatran-etexilate-mesylate-75mg')
  })
})

// 2026-12-22: gout, leukotriene, glaucoma, MRA and dementia rules (Cost Plus only).
describe('gout, leukotriene, glaucoma, MRA and dementia cash rules', () => {
  it.each([
    ['Allopurinol tablet', '100 mg', '30 tablets, 100mg'],
    ['Allopurinol tablet', '300 mg', '30 tablets, 300mg'],
    ['Latanoprost ophthalmic solution', '0.005%', '2.5 mL, 0.005% eye drops'],
    ['Montelukast tablet', '10 mg', '30 tablets, 10mg'],
    ['Spironolactone tablet', '25 mg', '30 tablets, 25mg'],
    ['Donepezil tablet', '5 mg', '30 tablets, 5mg'],
    ['Donepezil tablet', '10 mg', '30 tablets, 10mg'],
    ['Galantamine extended-release capsule', '8 mg', '30 capsules, 8mg ER'],
  ])('prices the preferred pick %s %s', (name, strength, quantity) => {
    expect(costPlusPrice(name, strength)?.quantity).toBe(quantity)
    expect(costPlusUrl(name, strength)).not.toBeNull()
  })

  it.each([
    ['Montelukast sodium chewable tablet 4 mg', 'chewable'],
    ['Montelukast oral granules in packet', 'granule'],
    ['Donepezil HCl ODT (oral tablet dispersible)', 'disintegrating'],
    ['Spironolactone oral suspension 25 mg/5 ml', 'suspension'],
    ['Galantamine oral solution 4 mg/mL', 'solution'],
    ['Rivastigmine transdermal patch', 'patches'],
    ['Rivastigmine tartrate capsule', 'capsules'],
    ['Galantamine HBr tablet 12 mg', 'tablets, 12mg'],
  ])('%s is priced as its own form', (name, word) => {
    expect(costPlusPrice(name, name)?.quantity).toContain(word)
  })

  it.each([
    'Allopurinol 200 mg tablet',
    'Xalatan (latanoprost)',
    'Latanoprost emulsion (Xelpros)',
    'Latanoprostene bunod solution (Vyzulta)',
    'Bimatoprost ophthalmic solution',
    'Zolymbus (bimatoprost, preservative free) 0.01%',
    'Galantamine (dosage form not printed)',
    'Galantamine tablet and oral solution',
    'Rivastigmine capsules and patches generic',
    'Memantine-donepezil ER capsule',
    'Donepezil transdermal patch (Adlarity)',
    'CaroSpir (spironolactone) suspension',
  ])('%s gets no price', (name) => {
    expect(costPlusPrice(name, name)).toBeNull()
    expect(goodRxPrice(name, name)).toBeNull()
  })
})

describe('a listing that names several glaucoma drugs', () => {
  it('shows no single product price', () => {
    expect(costPlusPrice('travoprost (generic), tafluprost, ZIOPTAN (tafluprost), ZOLYMBUS (bimatoprost)')).toBeNull()
    expect(costPlusPrice('Tafluprost 0.0015% ophthalmic solution')).not.toBeNull()
  })
})

describe('brand Singulair', () => {
  it('is not priced as generic montelukast', () => {
    for (const name of ['Singulair tablet', 'SINGULAIR oral tablet', 'Singulair (montelukast, brand)'])
      expect(costPlusPrice(name), name).toBeNull()
    expect(costPlusPrice('Montelukast sodium tablet 10 mg')).toEqual(expect.objectContaining({ quantity: '30 tablets, 10mg' }))
  })
})

describe('variants and exclusions in the 2026-12-22 rules', () => {
  const rule = (path: string) => CASH_LINK_RULES.find((r) => r.costPlusPath === path)!

  it('prices spironolactone-HCTZ as the combination, which the plain rule excludes', () => {
    for (const name of ['Spironolactone-HCTZ tablet', 'Spironolactone/hydrochlorothiazide tablet']) {
      expect(costPlusPrice(name, '25/25 mg')?.quantity, name).toBe('30 tablets, 25mg/25mg')
      expect(goodRxUrl(name), name).toBe('https://www.goodrx.com/spironolactone-hctz')
      expect(rule('spironolactone-25mg-tablet').matches.test(name), name).toBe(false)
    }
    expect(costPlusPrice('Spironolactone/hydrochlorothiazide tablet', '50/50 mg')).toBeNull()
  })

  it.each([
    ['Eplerenone tablet', '25 mg', '30 tablets, 25mg'],
    ['Eplerenone tablet', '50 mg', '30 tablets, 50mg'],
    ['Febuxostat tablet', '40 mg', '30 tablets, 40mg'],
    ['Febuxostat tablet', '80 mg', '30 tablets, 80mg'],
    ['Zafirlukast tablet', '10 mg', '60 tablets, 10mg'],
    ['Zafirlukast tablet', '20 mg', '60 tablets, 20mg'],
    ['Zileuton ER tablet', '600 mg', '120 tablets, 600mg ER'],
    ['Travoprost ophthalmic solution', '0.004%', '2.5 mL, 0.004% eye drops (BAK free)'],
    ['Tafluprost ophthalmic solution', '0.0015%', '30 doses, 0.0015% single-use containers'],
    ['Donepezil tablet', '23 mg', '30 tablets, 23mg'],
    ['Bimatoprost 0.01% ophthalmic solution', '0.01%', '2.5 mL, 0.01% eye drops'],
    ['Bimatoprost 0.03% ophthalmic solution', '0.03%', '2.5 mL, 0.03% eye drops'],
  ])('prices %s %s', (name, strength, quantity) => {
    expect(costPlusPrice(name, strength)?.quantity).toBe(quantity)
    expect(costPlusUrl(name, strength)).not.toBeNull()
  })

  it('does not price immediate-release zileuton as the ER tablet', () => {
    expect(costPlusPrice('Zileuton tablet', '600 mg')).toBeNull()
    expect(rule('zileuton-er-600mg-tablet-extended-release-zyflo-cr').matches.test('Zileuton tablet 600 mg')).toBe(false)
  })

  it.each([
    'Allopurinol/lesinurad tablet',
    'Netarsudil and latanoprost ophthalmic solution',
    'Bimatoprost/timolol ophthalmic solution 0.01%',
    'Travoprost/timolol ophthalmic solution',
    'Tafluprost/timolol ophthalmic solution',
    'Donepezil/memantine capsule',
  ])('%s gets no single-agent price', (name) => {
    expect(costPlusPrice(name, name)).toBeNull()
    expect(goodRxPrice(name, name)).toBeNull()
  })
})

describe('link-only glaucoma, finerenone and Exelon rules', () => {
  it.each([
    ['LUMIGAN (bimatoprost 0.01%) ophthalmic', 'lumigan'],
    ['Bimatoprost ophthalmic', 'bimatoprost'],
    ['Vyzulta (latanoprostene bunod) ophthalmic solution', 'vyzulta'],
    ['Travatan Z (travoprost)', 'travatan-z'],
    ['finerenone (Kerendia)', 'kerendia'],
    ['Exelon patch (rivastigmine)', 'exelon'],
  ])('%s links to /%s with no price', (name, slug) => {
    expect(goodRxUrl(name, name)).toBe(`https://www.goodrx.com/${slug}`)
    expect(costPlusUrl(name, name)).toBeNull()
    expect(goodRxPrice(name, name)).toBeNull()
    expect(costPlusPrice(name, name)).toBeNull()
  })
})

describe('a brand-over-generic pick never shows its generic price', () => {
  it('links Vivelle-Dot to the brand with no price (it showed the generic estradiol patch)', () => {
    const inn = 'Estradiol transdermal patch (twice-weekly)'
    const strength = '0.05 mg/day (twice-weekly patch)'
    expect(goodRxPrice(inn, strength)?.price).toBeGreaterThan(0)
    expect(pickCash({ boglActive: true, preferredAgent: { inn, brand: 'Vivelle-Dot', strength } })).toEqual({
      goodRxHref: 'https://www.goodrx.com/vivelle-dot', goodRx: null, costPlusHref: null, costPlus: null, capturedAt: null,
    })
  })

  it('keeps the generic price when the plan does not require the brand', () => {
    const cash = pickCash({ boglActive: false, preferredAgent: { inn: 'Dapagliflozin', brand: 'Farxiga', strength: '10 mg' } })
    expect(cash.goodRx).toEqual(goodRxPrice('Dapagliflozin', '10 mg'))
  })

  it.each(['Lantus', 'Prolia'])('shows the price captured for the %s brand itself', (brand) => {
    expect(brandCash(brand).goodRx?.price).toBeGreaterThan(0)
  })

  it.each([
    ['Concerta', 'concerta'], ['Vyvanse', 'vyvanse'], ['Symbicort', 'symbicort'], ['Spiriva (HandiHaler / Respimat)', 'spiriva'],
    ['VENTOLIN HFA', 'ventolin'], ['ADVAIR DISKUS / ADVAIR HFA', 'advair'], ['Xeljanz', 'xeljanz'], ['Climara', 'climara'],
  ])('links %s to the brand page', (brand, slug) => {
    const cash = brandCash(brand)
    expect(cash.goodRxHref).toBe(`https://www.goodrx.com/${slug}`)
    expect([cash.goodRx, cash.costPlus, cash.costPlusHref]).toEqual([null, null, null])
  })

  it('holds for every brand-over-generic pick in the dataset', () => {
    // The only brands whose own price has been captured. Adding one means reading the vendor page.
    const brandPriced = /\b(lantus|prolia)\b/i
    const wrong: string[] = []
    let checked = 0
    for (const guide of guides) for (const record of guide.records) {
      const brand = requiredBrand(record)
      if (!record.boglActive) continue
      if (!brand) {
        expect(record.preferredAgent.brand).toMatch(/^generic\b/i)
        continue
      }
      checked++
      const cash = pickCash(record)
      const page = new URL(cash.goodRxHref).pathname.slice(1).split('-')[0]!
      if (cash.costPlus || cash.costPlusHref || (cash.goodRx && !brandPriced.test(brand)) || !brand.toLowerCase().includes(page))
        wrong.push(`${guide.id}:${record.payerId}:${brand} -> ${cash.goodRxHref}`)
    }
    expect(checked).toBeGreaterThan(150)
    expect(wrong).toEqual([])
  })
})

// A cash price is looked up by name, so a packet pick has to say "packet" to show the packet price.
describe('polyethylene glycol packets', () => {
  it('shows the packet price for a packet pick and the bottle price for powder', () => {
    const pick = (inn: string) => pickCash({ boglActive: false, preferredAgent: { inn, strength: '17 g' } }).goodRx?.quantity
    expect(pick('Polyethylene glycol 3350 powder packet')).toBe('14 packets, 17g')
    expect(pick('Polyethylene glycol 3350 powder')).toBe('1 bottle, 255g powder')
  })
})
