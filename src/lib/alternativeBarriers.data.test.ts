// A drug that needs PA, step therapy or a trial belongs in paRequired, where the app offers the request. An
// alternative may keep such a note only when the requirement is conditional, or when its wording has been read
// and listed in alternativeBarriers.reviewed.txt with the reason it stays.
import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import aliases from '../data/generated/medication-aliases.json'
import type { Formulary, PaItem } from '../types/formulary'
import reviewedText from './alternativeBarriers.reviewed.txt?raw'
import { productKey } from './medicationEntries.mjs'
import { alternativeBarrier, alternativeConditional } from './paRequest'
import { wordingKey } from './wordingKey'

const unconditional = (note: string): boolean => alternativeBarrier(note) !== undefined && !alternativeConditional(note)

const listings = (data as unknown as Formulary).guides.flatMap((guide) =>
  guide.records.flatMap((record) =>
    (record.alternatives ?? []).map((alt) => ({ at: `${guide.id}/${record.payerId}/${record.classId} ${alt.drug}`, note: alt.note ?? '' })),
  ),
)
const reviewed = reviewedText.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))

describe('no alternative carries an unconditional barrier', () => {
  const found = listings.filter((l) => unconditional(l.note))

  it('reads the dataset', () => {
    expect(listings.length).toBeGreaterThan(30000)
  })

  it('every alternative with a requirement is conditional or on the reviewed list', () => {
    const listed = new Set(reviewed)
    expect(found.filter((l) => !listed.has(wordingKey(l.note))).map((l) => `${l.at}: ${l.note}`)).toEqual([])
  })

  it('every reviewed wording still matches an alternative, and is listed once', () => {
    const present = new Set(found.map((l) => wordingKey(l.note)))
    expect(reviewed.filter((l) => !present.has(l))).toEqual([])
    expect(reviewed.filter((l, i) => reviewed.indexOf(l) !== i)).toEqual([])
  })

  it('tells a requirement for everyone from one for some patients or none', () => {
    expect(unconditional('Tier 2, PA required')).toBe(true)
    expect(unconditional('Preferred; PA only for members under 6')).toBe(false)
    expect(unconditional('Tier 1, QL only')).toBe(false)
  })
})

// One product behind one rule is one card: its strengths are listed in that card's drug text.
describe('no record blocks the same product twice under one rule', () => {
  // Read by hand: each holds a brand and its generic, or two products their labels do not tell apart.
  const APART = [
    'pa-antidepressants/pa-medicaid/snri',
    'nm-hiv/nm-medicaid/hiv-art',
    'id-adhd/id-medicaid/stimulant-mph',
    'tx-inhalers/tx-medicaid/icslaba',
    'nm-osteoporosis/nm-medicaid/anabolic',
    'ne-inhalers/ne-medicaid/icslaba',
    'mt-menopause/mt-medicaid/vaginal',
    // immediate and extended release
    'mt-sleep-anxiety/mt-medicaid/z-drug',
    'me-oab/me-medicaid/oab-antimuscarinic',
    // a tablet strength beside a capsule: in one label the strength would drop the capsule from a capsule request
    'il-antibiotics/il-medicaid/abx-cdiff',
    // the same, the other way round: the 100 mg capsule would drop out of a capsule request
    'ut-antidepressants/ut-medicaid/snri',
    // and here the 75 mg capsule beside the 50, 75 and 150 mg tablets
    'de-antibiotics/de-medicaid/abx-tetracycline',
    // forms or strengths with their own cash price, which one merged card could not show
    'ak-pain/ak-medicaid/muscle-relaxant',
    'ar-antidepressants/ar-medicaid/snri',
    'il-adhd/il-medicaid/stimulant-mph',
    'me-dementia/me-medicaid/cholinesterase-inhibitor',
    'mt-adhd/mt-medicaid/stimulant-mph',
    'mt-pain/mt-medicaid/muscle-relaxant',
    'ne-adhd/ne-medicaid/stimulant-mph',
    'nm-pain/nm-medicaid/muscle-relaxant',
    'tn-antidepressants/tn-medicaid/snri',
    'tn-antidepressants/tn-medicaid/antidepressant-other',
    // a strength named for only some: a joined card would read as that strength alone and drop the rule for the rest
    'oh-adhd/oh-medicaid/stimulant-mph',
    'ga-migraine/caresource-ga/cgrp-preventive',
    'tn-lipids/tn-medicaid/ezetimibe',
    'tn-pain/tn-medicaid/gabapentinoid',
    'ga-antibiotics/ga-medicaid/abx-cephalosporin',
    'la-adhd/la-medicaid/stimulant-mph',
    'la-hypertension/la-medicaid/ccb',
    'id-antibiotics/id-medicaid/abx-cdiff',
    'mt-antibiotics/mt-medicaid/abx-cdiff',
    'wv-adhd/wv-medicaid/stimulant-mph',
    'wv-antibiotics/wv-medicaid/abx-tetracycline',
    'wv-antibiotics/wv-medicaid/abx-cdiff',
    'ne-hypertension/ne-medicaid/ccb',
    'dc-dementia/dc-medicaid/cholinesterase-inhibitor',
    // Nevada PDL pp.73, 67-68, 25: two devices with their own labels; a brand and its generic; two release designs
    'nv-inhalers/nv-medicaid/icslaba',
    'nv-antidepressants/nv-medicaid/snri',
    'nv-hypertension/nv-medicaid/beta-blocker',
  ]
  // The same rule cited on another page is still the same rule.
  const rule = (reason: string) => reason.toLowerCase().replace(/\b(?:pp?\.|pages?)\s*\d+(?:\s*[-,]\s*\d+)*/g, ' ').replace(/[^a-z0-9%]+/g, ' ').trim()
  // Different criteria are different rules. A card with none, beside one that has them, is a copy that lost them.
  const duplicated = (items: PaItem[]) => {
    const sets = items.map((i) => (i.criteria ? JSON.stringify([i.criteria, i.criteriaMode]) : ''))
    return items.length > 1 && (sets.includes('') || new Set(sets).size < sets.length)
  }
  let read = 0
  const twice = (data as unknown as Formulary).guides.flatMap((guide) =>
    guide.records.flatMap((record) => {
      const seen = new Map<string, PaItem[]>()
      for (const item of record.paRequired) {
        read++
        const key = JSON.stringify([productKey(item.drug, aliases), item.outcome, rule(item.reason)])
        seen.set(key, [...(seen.get(key) ?? []), item])
      }
      const at = `${guide.id}/${record.payerId}/${record.classId}`
      return [...seen.values()].filter(duplicated).map((items) => ({ at, drugs: items.map((i) => i.drug) }))
    }),
  )

  it('reads the dataset', () => {
    expect(read).toBeGreaterThan(30000)
  })

  it('has no such pair outside the records kept apart', () => {
    expect(twice.filter((t) => !APART.includes(t.at))).toEqual([])
  })

  it('still needs every record kept apart', () => {
    expect(APART.filter((at) => !twice.some((t) => t.at === at))).toEqual([])
  })

  it('tells a copy from a different rule', () => {
    const item = (criteria?: string[]): PaItem => ({ drug: 'x', outcome: 'pa', reason: 'PA', sourceIds: [], criteria })
    expect(duplicated([item(['a']), item()])).toBe(true)
    expect(duplicated([item(), item()])).toBe(true)
    expect(duplicated([item(['a']), item(['b'])])).toBe(false)
  })

  // Merged cards keep the criteria that one of their copies carried.
  it.each([
    ['mi-immunology/mi-medicaid/jak-inhibitor', /Sotyktu/, 4],
    ['mi-immunology/mi-medicaid/jak-inhibitor', /Xeljanz/, 3],
    ['mi-dermatology/mi-medicaid/ad-biologic', /Nemluvio/, 4],
    ['mi-dermatology/mi-medicaid/ad-biologic', /Cibinqo/, 3],
    ['tx-adhd/tx-medicaid/stimulant-amph', /Adzenys/i, 5],
  ])('%s holds one %s card with its criteria', (at, drug, criteria) => {
    const [guideId, payerId, classId] = at.split('/')
    const record = (data as unknown as Formulary).guides.find((g) => g.id === guideId)!.records.find((r) => r.payerId === payerId && r.classId === classId)!
    expect(record.paRequired.filter((i) => drug.test(i.drug)).map((i) => i.criteria?.length)).toEqual([criteria])
  })
})

// A drug name says which product. The plan's status for it goes in the reason or planPreferred: words left in the
// name read as status on screen and split the product's catalog entry. QL suffixes are not covered here.
describe('no PA item name states the plan status', () => {
  const STATUS = /\b(?:(?:non-?)?preferred|with (?:a )?PA|PA (?:required|printed|also|for|applies)|medically necessary|prior auth\w*|step therapy|T\/F|Tier:? (?:\d|E\b)|marked E|is (?:listed|covered)|are listed|not listed|covered|auto-approval|footnote|E and PA)\b/i
  // Read by hand: the words say which products the card holds, or are all that keeps it apart from a covered row.
  const KEPT = [
    'liraglutide (Victoza) and other non-preferred GLP-1 injectables',
    'Jubbonti (denosumab-bbdz biosimilar) and any other non-preferred FDA-approved denosumab product',
    'Metformin Hydrochloride tablets (unspecified/other strengths outside the named 500/750/850/1000mg preferred set)',
    'Tofacitinib tablet and ER 11 mg from labelers not listed as preferred',
    'benzoyl peroxide (excluding preferred products)',
    'clindamycin (excluding preferred products)',
    'Clindamycin gel (generic for Clindagel), a separate product from the preferred clindamycin gel',
    'ProAir HFA/Ventolin HFA generics (albuterol HFA other than the preferred generic Proventil HFA)',
    'STEQEYMA (ustekinumab-stba) vial, non-preferred line',
    // the same plan's covered vial or tablet has the name these would otherwise take
    'Testosterone cypionate injection (listed as Tier E)',
    'Diazepam (PA for over 65)',
    'Chlordiazepoxide (PA for over 65)',
  ]
  const names = (data as unknown as Formulary).guides.flatMap((g) => g.records.flatMap((r) => r.paRequired.map((i) => i.drug)))
  const found = names.filter((n) => STATUS.test(n))

  it('reads the dataset', () => {
    expect(names.length).toBeGreaterThan(30000)
  })

  it('has no status words outside the names read and kept', () => {
    expect(found.filter((n) => !KEPT.includes(n))).toEqual([])
  })

  it('still needs every kept name', () => {
    expect(KEPT.filter((n) => !found.includes(n))).toEqual([])
  })

  it('tells a status from a product name', () => {
    expect(STATUS.test('Testosterone 1.62% gel pump (preferred agent with PA)')).toBe(true)
    expect(STATUS.test('Testosterone 1.62% gel pump (generic)')).toBe(false)
  })
})
