import { describe, expect, it } from 'vitest'
import aliases from '../data/generated/medication-aliases.json'
import catalog from '../data/generated/medications.json'
import formulary from '../data/formulary.json'
import type { FormularyRecord } from '../types/formulary'
import { SAME_PRODUCT_SALTS, medicationEntries, productKey } from './medicationEntries.mjs'
import { resolveMed } from './medicationMap'

// Real labels from the shipped plans, run through the shipped alias table: a key rule that joins two
// products fails here by name, not only in the dataset-wide check (scripts/check-medication-catalog.mjs).
const key = (label: string) => productKey(label, aliases)
const catalogKeys = new Set(Object.keys(catalog).map(key))
const apart = (a: string, b: string) => {
  expect(catalogKeys.has(key(a)), `no catalog entry for "${a}"`).toBe(true)
  expect(catalogKeys.has(key(b)), `no catalog entry for "${b}"`).toBe(true)
  expect(key(a), `"${a}" and "${b}" are one product`).not.toBe(key(b))
}
const together = (a: string, b: string) => expect(key(a), `"${a}" and "${b}" are two products`).toBe(key(b))

describe('brands no pick names', () => {
  it('still join their two spellings', () => {
    together('Lipitor (brand)', 'Lipitor (atorvastatin, brand)')
    together('Imitrex (brand)', 'Imitrex tablet')
    together('Pulmicort', 'Pulmicort (budesonide)')
  })
})

describe('products the catalog keeps apart', () => {
  it('topical stays apart from oral, nasal and aerosol products', () => {
    apart('Hydrocortisone (topical)', 'Hydrocortisone (tablet)')
    apart('Mometasone topical', 'mometasone nasal')
    apart('Mometasone', 'mometasone nasal')
    together('Natesto', 'Natesto nasal')
    apart('Tazarotene (topical)', 'Tazarotene aerosol 0.1%')
    apart('diclofenac sodium external gel 1%', 'Diclofenac sodium tablet (Generic)')
  })
  it('a besylate or fumarate salt is its own product unless named as the same (venlafaxine, desvenlafaxine)', () => {
    apart('Venlafaxine besylate ER tablet', 'Venlafaxine ER tablet (AG; generic)')
    apart('Venlafaxine besylate ER', 'Venlafaxine ER tablets (non-besylate)')
    apart('desvenlafaxine fumarate ER', 'Desvenlafaxine ER (gen Pristiq)')
    apart('desvenlafaxine fumarate ER', 'Desvenlafaxine succinate ER')
  })
  it('immediate release stays apart from extended release', () => {
    apart('Adderall IR tablets (brand)', 'Adderall XR (brand)')
    apart('Adderall (brand mixed amphetamine salts IR)', 'Adderall XR (brand mixed amphetamine salts ER)')
    apart('Ambien (zolpidem IR) tablets', 'Ambien CR (zolpidem brand)')
    apart('Quetiapine IR tablet (generic)', 'Quetiapine ER (generic)')
    apart('Tolterodine tartrate tablet', 'Tolterodine tartrate ER capsule')
    apart('trospium IR', 'Trospium (IR and ER)')
    apart('COREG (carvedilol) immediate-release', 'COREG CR (carvedilol ER)')
    apart('Carvedilol (immediate-release)', 'Carvedilol ER (generic for COREG CR)')
  })
  it('a salt that names another product stays in the key', () => {
    apart('Paroxetine mesylate 7.5mg capsules (Brisdelle)', 'Pexeva (paroxetine mesylate)')
    apart('Paroxetine (Brisdelle)', 'Pexeva (paroxetine mesylate)')
    apart('Norethindrone acetate (generic)', 'norethindrone 5 mg tablet')
    apart('Metoprolol tartrate', 'Metoprolol succinate ER tablet')
    apart('diclofenac potassium oral tablet 50 mg', 'Diclofenac sodium tablet (generic for Voltaren)')
    apart('naproxen sodium oral tablet (275 mg, 550 mg)', 'naproxen · 500 mg oral tablet')
    expect(key('Potassium chloride (oral ER capsule)')).toContain('chloride')
    expect(key('Potassium chloride (oral ER capsule)')).toContain('potassium')
  })
  it('a combination stays apart from its single drug', () => {
    apart('SITAGLIPTIN BASE-METFORMIN HCL', 'Metformin tablet')
    apart('Losartan potassium-hydrochlorothiazide', 'Losartan potassium')
    apart('Amlodipine/atorvastatin (generic)', 'Atorvastatin')
    apart('Amlodipine/atorvastatin (generic)', 'Amlodipine tablet')
  })
})

describe('a strength note about other listed forms does not name the pick', () => {
  it('a tablet pick whose note says a suspension or an ER tablet is "also" listed is the plain tablet', () => {
    const eliquis = 'Eliquis (apixaban) · 5 mg'
    together('Eliquis (apixaban) · 5 mg tablet (standard twice-daily AFib/VTE treatment dose; also covered at 2.5 mg tab, and 0.5 mg/1.5 mg/2 mg oral-suspension packs)', eliquis)
    together('Eliquis (apixaban) · 5 mg tablet (2.5 mg tablet for dose-reduced patients; ELIQUIS SPRINKLE oral-suspension packet also covered)', eliquis)
    together('metformin hcl · oral tablet 500 mg (also 850/1000 mg immediate release; 500/750 mg extended release 24hr)', 'Metformin tablet')
    together('Ozempic (Semaglutide) · 2 mg/3 mL, 4 mg/3 mL, 8 mg/3 mL pen (Ozempic tablets 1.5/4/9 mg also listed)', 'Ozempic (Semaglutide (Ozempic pen))')
    apart('Eliquis (apixaban) tablet suspension', eliquis)
    apart('Alendronate sodium solution', 'alendronate sodium · 70 mg tablet (also available as oral solution)')
  })
  it('a note keeps its form when nothing else in the label names one', () => {
    expect(key('Fluticasone propionate-salmeterol · 250/50 mcg per inhalation (DPI, generic line also lists 100/50 and 500/50)')).toContain('~dpi')
    expect(key('Budesonide · 0.5 mg (nebulizer, also listed)')).toContain('~neb')
  })
})

describe('one product stays one entry', () => {
  it('IR spellings that differ by a form word are not split in two', () => {
    together('Morphine sulfate IR tablets (15, 30 mg)', 'Morphine IR')
    together('norethindrone acetate tab 5 mg', 'Norethindrone acetate (generic)')
    together('Amlodipine besylate tablet', 'Amlodipine tablet')
  })
  it('a drug sold as one salt is one entry with or without the salt named', () => {
    for (const [a, b] of [
      ['Atorvastatin calcium · 20 mg tablet', 'Atorvastatin'],
      ['Rosuvastatin calcium', 'Rosuvastatin'],
      ['Losartan potassium', 'Losartan'],
      ['Levothyroxine sodium tablet · 50 mcg', 'Levothyroxine tablet · 50 mcg'],
      ['Pantoprazole sodium', 'Pantoprazole (generic)'],
      ['Citalopram HBr 20 mg tablet', 'Citalopram (tablet)'],
      ['Quetiapine fumarate ER tablet', 'Quetiapine extended-release tablet'],
      ['Zolpidem tartrate ER', 'Zolpidem ER'],
      ['Mometasone furoate', 'Mometasone'],
      ['Mometasone furoate topical', 'Mometasone topical'],
      ['Crestor (rosuvastatin calcium)', 'Crestor (rosuvastatin, brand)'],
    ] as const)
      together(a, b)
  })
  it('"combo", "brand" and the salt of a brand are descriptions, not products', () => {
    together('FARXIGA (dapagliflozin propanediol, brand)', 'Farxiga (dapagliflozin)')
    together('Dapagliflozin propanediol (Farxiga)', 'Farxiga (dapagliflozin)')
    together('SYNJARDY (empagliflozin-metformin combo)', 'Synjardy (empagliflozin/metformin)')
    together('XIGDUO XR (dapagliflozin-metformin combo, brand)', 'Xigduo XR (dapagliflozin/metformin)')
    together('Entadfi (finasteride/tadalafil combination)', 'Entadfi (finasteride/tadalafil)')
    // still apart: the generic from its brand, IR from XR, one drug from the combination
    apart('DAPAGLIFLOZIN PROPANEDIOL (generic Farxiga)', 'Farxiga (dapagliflozin)')
    apart('dapagliflozin (generic Farxiga)', 'FARXIGA (dapagliflozin propanediol, brand)')
    apart('dapagliflozin/metformin (generic Xigduo XR)', 'Xigduo XR (dapagliflozin/metformin)')
    apart('dapagliflozin free base-metformin hcl tab er 24hr (generic Xigduo XR)', 'dapagliflozin/metformin (generic Xigduo XR)')
    apart('SYNJARDY (empagliflozin-metformin combo)', 'SYNJARDY XR (empagliflozin-metformin extended release)')
    apart('Lotensin HCT (brand benazepril/HCTZ combo)', 'LOTENSIN (benazepril brand)')
  })
  it('no drug on the one-salt list shows a second salt in the labels', () => {
    const SALT = /^(?:sodium|potassium|calcium|magnesium|zinc|strontium|hydrobromide|hbr|hcl|hydrochloride|maleate|succinate|tartrate|bitartrate|mesylate|besylate|camsylate|tosylate|fumarate|phosphate|acetate|citrate|bromide|chloride|nitrate|sulfate|bisulfate|oxalate|benzoate|dimesylate|propanediol|formate|furoate|propionate|free|base)$/
    // Katerzia is amlodipine benzoate; it keeps the word, so it never joins the besylate tablets
    const known = new Set(['amlodipine benzoate'])
    const second = new Set<string>()
    for (const g of formulary.guides) for (const r of g.records as unknown as FormularyRecord[]) for (const { label } of medicationEntries(r)) {
      const ws = label.toLowerCase().split(/[^a-z]+/).filter(Boolean)
      ws.forEach((w, i) => {
        const next = ws[i + 1]
        if (!next || !(w in SAME_PRODUCT_SALTS) || !SALT.test(next)) return
        if (!SAME_PRODUCT_SALTS[w]!.includes(next) && !known.has(`${w} ${next}`)) second.add(`${w} ${next}`)
      })
    }
    expect([...second]).toEqual([])
  })
})

// 2026-12-23: generic tofacitinib sat under five entries, so "?med=Tofacitinib" reached one plan of 128 and
// Wisconsin and New Mexico Medicaid read "Not listed" though their pick is the 5 mg tablet.
describe('a generic picked under several spellings is one entry', () => {
  const names = Object.keys(catalog)
  const resolved = (query: string) => key(resolveMed(names, query) ?? '')

  it('tofacitinib tablets: citrate, "immediate-release" and a strength in the name change nothing', () => {
    for (const label of [
      'Tofacitinib citrate · 5 mg tablet',
      'Tofacitinib (citrate) · 5 mg tablet',
      'Tofacitinib 5 mg tablet · 5 mg',
      'Tofacitinib immediate-release (generic for Xeljanz) · 5 mg tablet (standard RA dose; not printed on PDL)',
    ])
      together(label, 'Tofacitinib · 5 mg tablet')
  })
  it('brand Xeljanz, the XR tablet and the oral solution stay their own products', () => {
    apart('Tofacitinib · 5 mg tablet', 'Xeljanz (Tofacitinib) · 5 mg tablet')
    apart('Tofacitinib · 5 mg tablet', 'Tofacitinib ER (generic Xeljanz XR)')
    apart('Tofacitinib · 5 mg tablet', 'Tofacitinib Oral Solution')
    together('Xeljanz (Tofacitinib citrate) · 5 mg tablet', 'Xeljanz (Tofacitinib) · 5 mg tablet')
  })
  it('a bare name opens the plain tablet, the brand name the brand tablet', () => {
    expect(resolved('Tofacitinib')).toBe('tofacitinib ~po')
    expect(resolved('Xeljanz')).toBe('tofacitinib xeljanz ~po')
  })
  it('the other New Mexico and Connecticut Medicaid picks that were split', () => {
    together('Metformin HCl tablet, immediate-release · 500 mg tablet', 'Metformin tablet')
    together('Sumatriptan succinate tablet', 'Sumatriptan tablet · 50 mg')
    together('Advair Diskus (Fluticasone propionate/salmeterol Diskus (Advair Diskus)) · 100/50 mcg per inhalation', 'ADVAIR DISKUS (fluticasone-salmeterol)')
    together('Progesterone capsule · 100 mg', 'Progesterone (micronized) capsule · 100 mg capsule')
    together('Cyclobenzaprine tablet · 5 mg', 'Cyclobenzaprine (immediate-release)')
    together('Liothyronine (T3) tablet · 25 mcg', 'Liothyronine sodium tablet · 25 mcg')
    together('Estradiol transdermal system · 0.05 mg/24 hours', 'Estradiol transdermal patch · 0.05 mg/24 hours patch')
    together('Bupropion HCl XL · 150 mg', 'Bupropion HCl XL (extended-release) tablet · 150 mg')
    together('Tiotropium (Gen-Spiriva)', 'tiotropium')
  })
  it('dropping "immediate" never reaches the extended-release tablet, and "authorized" keeps a brand apart', () => {
    apart('Metformin HCl tablet, immediate-release · 500 mg tablet', 'Metformin ER tablet (generic for Fortamet)')
    apart('Ventolin HFA (brand albuterol)', 'Albuterol sulfate HFA inhaler')
    apart('Sofosbuvir-velpatasvir', 'Epclusa (sofosbuvir-velpatasvir)')
  })
})

// Review of 2026-12-23: joins that showed a plan as covering a product it puts behind PA.
describe('a second product stays out of the entry plans cover freely', () => {
  it('a 360 mg verapamil capsule (extended release) is not the immediate-release tablet', () => {
    apart('Verapamil ER 360 mg capsule (generic)', 'Verapamil IR tablet (generic)')
    apart('verapamil ER 360 capsule', 'verapamil HCl IR tablet')
  })
  it('diltiazem LA is not the diltiazem ER capsule', () => {
    apart('diltiazem LA', 'diltiazem ER capsule')
    apart('Diltiazem 24-hour extended-release capsule (LA, generic)', 'Diltiazem 12-hour and 24-hour extended-release (generic)')
    together('diltiazem LA', 'Diltiazem LA 120-420 mg tablet')
  })
  it('a generic keeps its reference brand where the molecule has two', () => {
    const duac = 'Clindamycin phosphate/benzoyl peroxide gel 1.2%-5% (gen Duac)'
    apart(duac, 'Clindamycin/benzoyl peroxide gel 1%-5% (gen BenzaClin)')
    apart(duac, 'Clindamycin/benzoyl peroxide gel pump (gen Onexton)')
    apart(duac, 'Clindamycin/benzoyl peroxide gel pump 1.2%-2.5% (gen Acanya)')
    apart('Amphetamine salt combination ER (generic Adderall XR)', 'Amphetamine salt combination ER (generic Mydayis) capsule')
    apart('Metformin ER (Gen-Glucophage)', 'Metformin ER (Gen-Glumetza ER)')
    apart('Testosterone pump (Gen-Axiron and Fortesta)', 'Testosterone gel pump (Gen-Androgel)')
    together(duac, 'Clindamycin / benzoyl peroxide gel (generic Duac) · 1.2%/5%')
  })
  it('generic AirDuo is another device from generic Advair, and Advair HFA from Diskus', () => {
    const diskus = 'fluticasone-salmeterol · 250 mcg-50 mcg/dose diskus'
    apart(diskus, 'Fluticasone/salmeterol (Gen-Airduo Respiclick)')
    apart(diskus, 'fluticasone/salmeterol (generic for AIRDUO RESPICLICK)')
    apart('Fluticasone propionate / salmeterol · 100 mcg / 50 mcg per inhalation (dry powder inhaler)', 'Fluticasone propionate / salmeterol 55/14 mcg dry powder (generic AirDuo RespiClick)')
    apart(diskus, 'Fluticasone-salmeterol HFA (generic)')
  })
  it('a generic line is not the brand it names', () => {
    apart('Advair Diskus (fluticasone/salmeterol)', 'Fluticasone/salmeterol (generic Advair Diskus)')
    apart('Advair HFA (fluticasone propionate/salmeterol, brand)', 'Fluticasone/salmeterol HFA (generic Advair HFA)')
    apart('Breo Ellipta (fluticasone furoate/vilanterol)', 'Fluticasone/vilanterol (generic Breo)')
  })
  it('the Brisdelle generic is not the paroxetine tablet', () => {
    apart('paroxetine mesylate 7.5 mg capsules (generic Brisdelle)', 'Paroxetine IR tablets')
  })
  it('the generic of one albuterol brand is not the albuterol pick', () => {
    apart('Albuterol HFA (Gen-Proventil & Ventolin)', 'Albuterol HFA inhaler · 90 mcg/actuation')
    apart('Albuterol HFA (Gen-Proventil & Ventolin)', 'Ventolin HFA (brand albuterol)')
  })
  it('zolpidem and oxycodone capsules are not the tablets', () => {
    apart('Zolpidem capsules', 'Zolpidem tartrate (immediate-release tablet) · 5 mg')
    apart('oxycodone capsule (generic for OXYIR)', 'Oxycodone (immediate-release tablet) · 5 mg')
  })
})

describe('New Mexico Medicaid rows are found under the name a prescriber asks for', () => {
  const names = Object.keys(catalog)
  const nm = (query: string) => {
    const entry = key(resolveMed(names, query) ?? '')
    const guides = formulary.guides as unknown as { stateCode: string; records: FormularyRecord[] }[]
    return guides.filter((g) => g.stateCode === 'NM').flatMap((g) => g.records)
      .filter((r) => r.payerId === 'nm-medicaid').flatMap((r) => medicationEntries(r).map((e) => e.label))
      .filter((l) => key(l) === entry)
  }
  for (const [query, label] of [
    ['dapagliflozin', 'Dapagliflozin tablet 5, 10 mg, generic and authorized generic'],
    ['fluticasone/salmeterol', 'Fluticasone/salmeterol (Advair) authorized generic 100/50, 250/50, 500/50 mcg'],
    ['SPIRIVA HANDIHALER', 'Spiriva HandiHaler (Tiotropium bromide (HandiHaler capsule, 18 mcg)) · 18 mcg capsule'],
    ['Dificid (tablet)', 'Dificid tablet (fidaxomicin, brand) 200 mg'],
  ] as const)
    it(query, () => expect(nm(query)).toContain(label))
})

describe('a bare brand still opens its entry after the named aliases', () => {
  for (const [query, entry] of [['Spiriva', 'spiriva ~dpi'], ['Dificid', 'dificid ~po']] as const)
    it(query, () => expect(key(resolveMed(Object.keys(catalog), query) ?? '')).toBe(entry))
})

describe('a bare name opens the plain tablet when the drug has no other route', () => {
  it('metformin has no entry of its own for listings without a form', () => {
    expect(key(resolveMed(Object.keys(catalog), 'Metformin') ?? '')).toBe('metformin ~po')
    expect(catalogKeys.has('metformin')).toBe(false)
  })
})
