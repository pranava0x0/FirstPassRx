import { describe, it, expect } from 'vitest'
import rawData from '../data/formulary.json'
import generatedIndex from '../data/generated/index.json'
import type { Formulary } from '../types/formulary'
import { buildGuideView, meta } from './formulary'

const guides = (rawData as Formulary).guides.map(buildGuideView)
const getGuideView = (id: string) => {
  const guide = guides.find((g) => g.id === id)
  if (!guide) throw new Error(`Required fixture guide is missing: ${id}`)
  return guide
}

describe('covered alternatives preserve route and indication', () => {
  it('does not duplicate the same exact product as both an alternative and a plan barrier', () => {
    for (const g of guides) for (const r of g.records) {
      const barriers = new Set(r.paRequired.map(item => item.drug))
      for (const alternative of r.alternatives ?? []) {
        expect(barriers.has(alternative.drug), `${g.id}/${r.payerId}/${r.classId}: ${alternative.drug}`).toBe(false)
      }
    }
  })
  it('lists products rather than absence placeholders as alternatives', () => {
    for (const g of guides) for (const r of g.records) for (const a of r.alternatives ?? []) {
      expect(a.drug, `${g.id}/${r.payerId}/${r.classId}`).not.toMatch(/^\s*\(?(?:none\b|n\/?a\b|not (?:listed|covered)\b|no (?:covered|preferred|alternatives?)\b|unknown\b|tbd\b)/i)
    }
  })
  it('keeps potassium replacement and clopidogrel maintenance products in their defined scope', () => {
    for (const g of guides) for (const r of g.records) {
      const names = [r.preferredAgent.inn, ...(r.alternatives ?? []).map((a) => a.drug)]
      if (r.classId === 'potassium-chloride') for (const name of names) {
        expect(name, `${g.id}/${r.payerId}`).toMatch(/potassium chloride|klor.con|k.tab/i)
        expect(name, `${g.id}/${r.payerId}`).not.toMatch(/intravenous|\bIV\b|inject|citrate|bicarbonate/i)
      }
      if (r.classId === 'clopidogrel') {
        expect(r.preferredAgent.strength, `${g.id}/${r.payerId}`).toMatch(/^75\s*mg\b/)
        for (const name of names) expect(name, `${g.id}/${r.payerId}`).not.toMatch(/300\s*mg|prasugrel|ticagrelor|aspirin/i)
      }
    }
  })
  it('keeps contradictory solution coverage out of actionable choices', () => {
    const r = getGuideView('dc-antibiotics').getRecord('dc-medicaid', 'abx-cdiff')
    if (!r) throw new Error('Required fixture missing: dc-antibiotics/dc-medicaid/abx-cdiff')
    expect(r.alternatives?.some(a => /vancomycin.*solution/i.test(a.drug))).toBe(false)
    expect(r.paRequired.some(a => /^vancomycin oral solution$/i.test(a.drug))).toBe(false)
    expect(r.paRequired.some(a => /^Firvanq/.test(a.drug))).toBe(true)
    expect(r.verificationNote).toMatch(/Oral-solution coverage is unconfirmed/)
  })

  it('retains strength-specific minocycline findings with the criteria conflict visible', () => {
    const r = getGuideView('ma-antibiotics').getRecord('masshealth', 'abx-tetracycline')
    if (!r) throw new Error('Required fixture missing: ma-antibiotics/masshealth/abx-tetracycline')
    expect(r.alternatives?.find(a => /minocycline extended-release/i.test(a.drug))?.drug).toMatch(/105 mg and 135 mg/)
    expect(r.paRequired.find(a => /^Minocycline extended-release/.test(a.drug))?.reason).toMatch(/inconsistently/)
  })

  it('does not label the BCBSMA nitrofurantoin suspension as macrocrystals', () => {
    const r = getGuideView('ma-antibiotics').getRecord('bcbsma', 'abx-uti')
    if (!r) throw new Error('Required fixture missing: ma-antibiotics/bcbsma/abx-uti')
    const suspension = r.alternatives?.find(a => /nitrofurantoin.*suspension/i.test(a.drug))
    expect(suspension?.drug).toMatch(/25 mg\/5 mL/)
    expect(suspension?.drug).not.toMatch(/macrocrystal/i)
    expect(r.alternatives?.some(a => /macrocrystals.*capsule/i.test(a.drug))).toBe(true)
  })

  it('excludes periodontal-dose doxycycline and unsupported oral bumetanide solution', () => {
    for (const g of guides) for (const r of g.records) {
      for (const a of r.alternatives ?? []) {
        if (r.classId === 'abx-tetracycline') expect(a.drug, `${g.id}/${r.payerId}`).not.toMatch(/doxycycline.*(?:\b20\s*mg\b|\b20\s*[,/])/i)
        expect(a.drug, `${g.id}/${r.payerId}`).not.toMatch(/bumetanide(?:(?!furosemide|torsemide).)*oral solution/i)
      }
    }
  })

  it('does not offer topical erythromycin or Medpura cream in oral classes', () => {
    for (const g of guides) for (const r of g.records) {
      const covered = [r.preferredAgent.inn, ...(r.alternatives ?? []).map((a) => a.drug)]
      for (const name of covered) {
        if (r.classId === 'abx-macrolide') expect(name, `${g.id}/${r.payerId}`).not.toMatch(/erythromycin.*\b2\s*%/i)
        if (r.classId === 'oral-corticosteroid') expect(name, `${g.id}/${r.payerId}`).not.toMatch(/medpura\s+hydrocortisone/i)
      }
    }
  })

  it('keeps ED-only and PAH tadalafil products out of BPH alternatives', () => {
    for (const g of guides) for (const r of g.records.filter((r) => r.classId === 'bph-pde5')) {
      for (const a of r.alternatives ?? []) {
        expect(a.drug, `${g.id}/${r.payerId}`).not.toMatch(/\badcirca\b|\bPAH\b|tadalafil.*\b(?:10|20)\s*(?:mg|[,/])/i)
      }
    }
  })

  it('keeps H. pylori antibiotic kits out of acid-suppression alternatives', () => {
    const kit = /amoxicillin|clarithromycin|metronidazole|rifabutin|bismuth|helidac|pylera|talicia/i
    for (const g of guides) for (const r of g.records.filter((r) => ['ppi', 'h2ra', 'pcab'].includes(r.classId))) {
      for (const a of r.alternatives ?? []) expect(a.drug, `${g.id}/${r.payerId}/${r.classId}`).not.toMatch(kit)
    }
  })

  it('does not offer prazosin for BPH or an oral bumetanide solution', () => {
    for (const g of guides) for (const r of g.records) {
      const covered = [r.preferredAgent.inn, ...(r.alternatives ?? []).map((a) => a.drug)]
      for (const name of covered) {
        if (r.classId === 'bph-alpha') expect(name, `${g.id}/${r.payerId}`).not.toMatch(/\bprazosin\b/i)
        if (r.classId === 'loop-diuretic') expect(name, `${g.id}/${r.payerId}`).not.toMatch(/bumetanide[^;]*solution/i)
      }
    }
  })

  it('does not offer PA-flagged deflazacort as a covered BCBSMA steroid alternative', () => {
    // North Carolina Medicaid legitimately prefers brand Emflaza and puts the generics on PA, so
    // this is the one cell where the same generic rows sat on both sides.
    const r = getGuideView('ma-oral-steroids').getRecord('bcbsma', 'oral-corticosteroid')
    expect(r).toBeDefined()
    for (const a of r?.alternatives ?? []) expect(a.drug).not.toMatch(/deflazacort/i)
  })
})

describe('a pick the plan document does not list is not shown as covered', () => {
  // ResultCard falls back to "covered" when tier and preferredRestriction are both empty, and
  // the across-states view counts a pick with no restriction as preferred with no PA.
  it('gives the unlisted BCBS Alabama vonoprazan pick a tier and a restriction', () => {
    const r = getGuideView('al-acid-reflux').getRecord('bcbs-al-commercial', 'pcab')
    expect(r?.tier).toBeTruthy()
    expect(r?.preferredRestriction).toMatch(/coverage not confirmed/i)
  })

  it('says coverage is not confirmed where Tufts, Harvard Pilgrim and DC Medicaid do not list the pick', () => {
    const cells: [string, string, string][] = [
      ['ma-acid-reflux', 'tufts', 'ppi'], ['ma-acid-reflux', 'tufts', 'h2ra'],
      ['ma-acid-reflux', 'harvardpilgrim', 'ppi'], ['ma-acid-reflux', 'harvardpilgrim', 'h2ra'],
      ['dc-bph', 'dc-medicaid', 'bph-pde5'],
    ]
    for (const [guideId, payerId, classId] of cells) {
      expect(getGuideView(guideId).getRecord(payerId, classId)?.preferredRestriction, `${guideId}/${payerId}/${classId}`).toMatch(/coverage not confirmed/i)
    }
  })

  it('reads one Kaiser Mid-Atlantic formulary the same way in DC and Maryland', () => {
    for (const classId of getGuideView('dc-acid-reflux').activeClasses.map((c) => c.id)) {
      const dc = getGuideView('dc-acid-reflux').getRecord('kpmidatlantic', classId)
      const md = getGuideView('md-acid-reflux').getRecord('kpmidatlantic', classId)
      if (dc && md) expect(Boolean(dc.noCoveredAgent), classId).toBe(Boolean(md.noCoveredAgent))
    }
  })
})

describe('potassium and clopidogrel cells follow their plan documents', () => {
  it('lists brand Plavix as a PA item where a Medicaid PDL puts it in the non-preferred column', () => {
    for (const [guideId, payerId] of [['ky-antiplatelets', 'ky-medicaid'], ['tx-antiplatelets', 'tx-medicaid']] as const) {
      const r = getGuideView(guideId).getRecord(payerId, 'clopidogrel')
      const plavix = r?.paRequired.find((p) => /plavix/i.test(p.drug))
      expect(plavix?.outcome, `${guideId}/${payerId}`).toBe('pa')
      expect(r?.verificationNote, `${guideId}/${payerId}`).not.toMatch(/No PA criterion is inferred/)
    }
  })

  it('names the Florida Blue tier the way the guide legend does', () => {
    for (const [guideId, classId] of [['fl-potassium', 'potassium-chloride'], ['fl-antiplatelets', 'clopidogrel']] as const) {
      expect(getGuideView(guideId).getRecord('florida-blue', classId)?.tier, guideId).toBe('Tier 3 (Low-Cost Generic)')
    }
  })

  it('does not deny the Klor-Con rows the Mass General Brigham formulary prints', () => {
    const note = getGuideView('ma-potassium').getRecord('mgb', 'potassium-chloride')?.verificationNote
    expect(note).toMatch(/Klor-Con brand tablets .* Tier 2 rows on PDF p\.50/)
    expect(note).not.toMatch(/does not establish brand coverage/)
  })
})

// Records that list one product as both covered and a barrier, found 2026-11-22 (most are
// per-strength or per-indication splits that need the source re-read). Fix and delete; never add.
const KNOWN_COVERED_AND_BARRIER = new Set([
  'va-weight|sentara-commercial|aom-oral|Phentermine (weight management)',
  'md-lipids|kpmidatlantic|pcsk9|Evolocumab (Repatha)',
  'md-migraine|kpmidatlantic|gepant-acute|Rimegepant (Nurtec ODT)',
  'dc-lipids|kpmidatlantic|pcsk9|Evolocumab (Repatha)',
  'dc-weight|dc-medicaid|aom-oral|Phentermine (weight management)',
  'dc-migraine|kpmidatlantic|gepant-acute|Rimegepant (Nurtec ODT)',
  'mi-weight|bcbsm|aom-oral|Phentermine (weight management)',
])

describe('KNOWN_COVERED_AND_BARRIER', () => {
  it('lists only overlaps that still exist (delete an entry once it is fixed)', () => {
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    for (const key of KNOWN_COVERED_AND_BARRIER) {
      const [gid, pid, cid, drug] = key.split('|')
      const r = guides.find((g) => g.id === gid)?.records.find((x) => x.payerId === pid && x.classId === cid)
      const covered = new Set([norm(r?.preferredAgent?.inn ?? ''), ...(r?.alternatives ?? []).map((a) => norm(a.drug))])
      const still = (r?.paRequired ?? []).some((p) => p.drug === drug) && covered.has(norm(drug ?? ''))
      expect(still, key).toBe(true)
    }
  })
})

// "VA" reads as the U.S. Department of Veterans Affairs, a federal payer we don't cover. Virginia
// guides spell the state out (user, 2026-11-22).
describe('Virginia is never a bare "VA"', () => {
  it('spells Virginia out in guide labels, payer names and source titles', () => {
    for (const g of guides.filter((x) => x.stateCode === 'VA')) {
      expect(g.label, g.id).not.toMatch(/^VA\b/)
      for (const ref of g.references) expect(ref.label, `${g.id} ${ref.id}`).not.toMatch(/^VA\b/)
      for (const p of g.payers) {
        expect(p.shortName, `${g.id} ${p.id}`).not.toMatch(/^VA\b/)
        expect(p.name, `${g.id} ${p.id}`).not.toMatch(/^VA\b/)
      }
    }
  })
})

describe('guides + global meta', () => {
  it('indexes every canonical guide once, preserving the canonical order', () => {
    const ids = guides.map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(generatedIndex.guides.map((g) => g.id)).toEqual(ids)
  })

  it('defaults to a guide that exists', () => {
    expect(guides.some((g) => g.id === meta.defaultGuideId)).toBe(true)
    expect(meta.title).toBeTruthy()
    expect(meta.version).toBeTruthy()
  })

  it('gives every guide the copy the masthead/labels need', () => {
    for (const g of guides) {
      for (const field of ['label', 'stateCode', 'region', 'topicId', 'topic', 'classNoun', 'unitNoun'] as const) {
        expect(g[field], `${g.id} ${field}`).toBeTruthy()
      }
      expect(['sample', 'mixed', 'verified']).toContain(g.dataStatus)
      expect(g.references.length, `${g.id} references`).toBeGreaterThan(0)
      expect(g.capturedAt, `${g.id} capturedAt`).toBeTruthy()
    }
  })
})

// Universal invariants — must hold for every cell in every guide.
describe.each(guides.map((g) => [g.id, g] as const))('guide invariants: %s', (_id, guide) => {
  it('covers every payer × active class (count floor)', () => {
    const active = guide.activeClasses
    expect(guide.records.length).toBeGreaterThanOrEqual(guide.payers.length * active.length)
    for (const p of guide.payers) {
      for (const c of active) {
        expect(guide.getRecord(p.id, c.id), `missing ${guide.id} ${p.id}/${c.id}`).toBeDefined()
      }
    }
  })

  it('never references a coming-soon class', () => {
    const comingSoon = new Set(guide.allClasses.filter((c) => c.comingSoon).map((c) => c.id))
    for (const r of guide.records) {
      expect(comingSoon.has(r.classId), `${guide.id} ${r.payerId}/${r.classId}`).toBe(false)
    }
  })

  it('every BOGL cell names a brand and explains itself', () => {
    for (const r of guide.records.filter((r) => r.boglActive)) {
      expect(r.preferredAgent.brand, `${r.payerId}/${r.classId} brand`).toBeTruthy()
      expect(r.boglNote, `${r.payerId}/${r.classId} note`).toBeTruthy()
    }
  })

  it('every preferred agent has the fields the sig + plain-language layers need', () => {
    for (const r of guide.records) {
      const a = r.preferredAgent
      const at = `${guide.id} ${r.payerId}/${r.classId}`
      expect(a.inn, `${at} inn`).toBeTruthy()
      expect(a.strength, `${at} strength`).toBeTruthy()
      expect(a.sigShort, `${at} sigShort`).toBeTruthy()
      expect(a.plainSig, `${at} plainSig`).toBeTruthy()
    }
  })

  it('every PA item carries a drug and a reason', () => {
    for (const r of guide.records) {
      for (const pa of r.paRequired) {
        expect(pa.drug, `${r.payerId}/${r.classId} pa.drug`).toBeTruthy()
        expect(pa.reason, `${r.payerId}/${r.classId} pa.reason`).toBeTruthy()
        expect(['pa', 'step', 'nonformulary']).toContain(pa.outcome)
        expect(pa.reason).not.toMatch(/higher tier|non-preferred/i)
        expect(guide.resolveSources(pa.sourceIds)).toHaveLength(pa.sourceIds.length)
      }
    }
  })

  it('identifies exact products and claim-specific source lanes', () => {
    for (const p of guide.payers) {
      expect(p.productName, `${p.id} productName`).toBeTruthy()
      expect(p.marketSegment, `${p.id} marketSegment`).toBeTruthy()
      expect(p.formularyId, `${p.id} formularyId`).toBeTruthy()
    }
    for (const r of guide.records) {
      expect(r.coverageSourceIds.length).toBeGreaterThan(0)
      expect(r.restrictionSourceIds.length).toBeGreaterThan(0)
      expect(guide.resolveSources(r.coverageSourceIds)).toHaveLength(r.coverageSourceIds.length)
      expect(guide.resolveSources(r.restrictionSourceIds)).toHaveLength(r.restrictionSourceIds.length)
      for (const alt of r.alternatives || []) {
        expect(alt.sourceIds.length).toBeGreaterThan(0)
        expect(guide.resolveSources(alt.sourceIds)).toHaveLength(alt.sourceIds.length)
      }
    }
  })

  it('every cell cites at least one source, and every sourceId resolves within the guide', () => {
    for (const r of guide.records) {
      const at = `${guide.id} ${r.payerId}/${r.classId}`
      expect(r.sourceIds.length, `${at} sourceIds`).toBeGreaterThan(0)
      const resolved = guide.resolveSources(r.sourceIds)
      expect(resolved.length, `${at} unresolved sourceId`).toBe(r.sourceIds.length)
      for (const s of resolved) {
        expect(s.url.startsWith('http'), `${at} ${s.id} url`).toBe(true)
      }
    }
  })

  it('every cell declares a verification state with a note', () => {
    const allowed = new Set(['verified', 'partial', 'example'])
    for (const r of guide.records) {
      expect(allowed.has(r.verification), `${guide.id} ${r.payerId}/${r.classId}`).toBe(true)
      expect(r.verificationNote, `${r.payerId}/${r.classId} note`).toBeTruthy()
    }
  })

  // Review 2026-11-22: 33 cells said "verified" while their own note admitted an assumed form or
  // asked a human to confirm. Such a cell is partial.
  it('no verified cell admits an assumption in its note', () => {
    const admits = /human should confirm|criteria are not verified here|\b(?:tablet|capsule|form) (?:is )?assumed\b|is assumed as/i
    for (const r of guide.records) {
      if (r.verification !== 'verified') continue
      expect(admits.test(r.verificationNote ?? ''), `${guide.id} ${r.payerId}/${r.classId}`).toBe(false)
    }
  })

  // Review 2026-11-22: per-strength source rows were flattened, so one record listed a product both
  // as covered and as a barrier. KNOWN_COVERED_AND_BARRIER may only shrink.
  it('no drug is both covered and a barrier in one record', () => {
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    for (const r of guide.records) {
      const covered = new Set([norm(r.preferredAgent?.inn ?? ''), ...(r.alternatives ?? []).map((a) => norm(a.drug))])
      for (const p of r.paRequired ?? []) {
        const key = `${guide.id}|${r.payerId}|${r.classId}|${p.drug}`
        if (KNOWN_COVERED_AND_BARRIER.has(key)) continue
        expect(covered.has(norm(p.drug)), key).toBe(false)
      }
    }
  })
})

describe('MA inhaler guide specifics', () => {
  const ma = getGuideView('ma-inhalers')

  it('ships the five required MA payers', () => {
    expect(ma.payers.map((p) => p.id)).toEqual([
      'masshealth',
      'bcbsma',
      'tufts',
      'harvardpilgrim',
      'mgb',
    ])
  })

  it('ships the four MVP classes plus a coming-soon biologics tab', () => {
    expect(ma.activeClasses.map((c) => c.id)).toEqual(['saba', 'ics', 'icslaba', 'lama'])
    expect(ma.allClasses.find((c) => c.id === 'biologics')?.comingSoon).toBe(true)
  })

  it('keeps the verified MassHealth Ventolin BOGL finding', () => {
    const cell = ma.getRecord('masshealth', 'saba')
    expect(cell?.boglActive).toBe(true)
    expect(cell?.preferredAgent.brand).toBe('Ventolin HFA')
    expect(cell?.verification).toBe('verified')
  })

  it('finds a preferred agent by brand and ranks preferred before rejects', () => {
    const hits = ma.searchFormulary('symbicort')
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every((h) => h.drug.toLowerCase().includes('symbicort'))).toBe(true)
    expect(hits[0]?.kind).toBe('preferred')
  })

  it('finds a drug that appears on a reject list', () => {
    const hits = ma.searchFormulary('levalbuterol')
    expect(hits.some((h) => h.kind === 'reject')).toBe(true)
  })

  it('returns nothing for queries under 2 chars', () => {
    expect(ma.searchFormulary('')).toEqual([])
    expect(ma.searchFormulary('a')).toEqual([])
  })

  it('has a glossary looked up by substring', () => {
    expect(ma.lookupGlossary('BOGL')?.definition).toMatch(/brand/i)
    expect(ma.lookupGlossary('step therapy')).toBeDefined()
  })
})

describe('MD menopause guide specifics', () => {
  const md = getGuideView('md-menopause')

  it('ships the Maryland payer roster and the menopause hormone classes', () => {
    expect(md.payers.map((p) => p.id)).toEqual([
      'mdmedicaid',
      'carefirst',
      'kpmidatlantic',
      'priority-partners',
      'uhc-md',
      'cigna',
      'aetna',
      'medicare-partd',
    ])
    expect(md.activeClasses.map((c) => c.id)).toEqual([
      'est-td',
      'est-oral',
      'progestogen',
      'vaginal',
      'combo',
    ])
  })

  it('oral combo class: generic estradiol/norethindrone first-pass across the carriers', () => {
    const combo = md.records.filter((r) => r.classId === 'combo')
    expect(combo.length).toBe(md.payers.length) // every carrier covered
    expect(md.getRecord('carefirst', 'combo')?.preferredAgent.inn).toMatch(/norethindrone/i)
    // Brand single-pill combos may be true barriers or covered higher-cost alternatives.
    const allCoverageItems = combo.flatMap((r) => [
      ...r.paRequired.map((p) => p.drug.toLowerCase()),
      ...(r.alternatives || []).map((a) => a.drug.toLowerCase()),
    ])
    expect(allCoverageItems.some((d) => /bijuva|angeliq|prempro|activella/.test(d))).toBe(true)
  })

  it('oral estrogen is generic estradiol first-pass, with Premarin/conjugated as the brand tail', () => {
    const cell = md.getRecord('carefirst', 'est-oral')
    expect(cell?.preferredAgent.inn).toMatch(/estradiol/i)
    // CareFirst's age-70+ High Risk Medication PA reaches oral estradiol too.
    expect(cell?.paRequired.some((p) => /age 70/i.test(p.drug) && /PA/i.test(p.reason))).toBe(true)
    // Every plan covers the oral class (count floor across 8 payers).
    expect(md.records.filter((r) => r.classId === 'est-oral').length).toBe(md.payers.length)
  })

  it('contrasts plans on micronized progesterone: clean on Priority Partners, PA on Kaiser', () => {
    // Same drug, opposite first-pass logic — the whole point of a per-plan tool.
    const pp = md.getRecord('priority-partners', 'progestogen')
    expect(pp?.preferredAgent.inn).toMatch(/progesterone/i)
    expect(pp?.paRequired.length).toBe(0)
    const kp = md.getRecord('kpmidatlantic', 'progestogen')
    expect(kp?.paRequired.some((p) => /micronized progesterone/i.test(p.drug))).toBe(true)
  })

  it('first-pass transdermal pick is generic estradiol, searchable by name', () => {
    const cell = md.getRecord('mdmedicaid', 'est-td')
    expect(cell?.preferredAgent.inn).toMatch(/estradiol/i)
    const hits = md.searchFormulary('estradiol')
    expect(hits.length).toBeGreaterThan(0)
  })

  it('is sourced data — verified/partial cells, no leftover example scaffold', () => {
    expect(md.dataStatus).toBe('mixed')
    for (const r of md.records) {
      expect(['verified', 'partial'], `${r.payerId}/${r.classId}`).toContain(r.verification)
    }
    // CareFirst + Kaiser were read off real formulary PDFs.
    expect(md.getRecord('carefirst', 'est-td')?.verification).toBe('verified')
    expect(md.getRecord('kpmidatlantic', 'progestogen')?.verification).toBe('verified')
  })

  it('captures the Kaiser quirk: medroxyprogesterone is first-pass because micronized progesterone needs PA', () => {
    const cell = md.getRecord('kpmidatlantic', 'progestogen')
    expect(cell?.preferredAgent.inn).toMatch(/medroxyprogesterone/i)
    expect(cell?.paRequired.some((p) => /micronized progesterone/i.test(p.drug))).toBe(true)
  })

  it('cites Maryland government + payer sources that resolve', () => {
    const cell = md.getRecord('mdmedicaid', 'est-td')
    const srcs = md.resolveSources(cell!.sourceIds)
    expect(srcs.length).toBe(cell!.sourceIds.length)
    expect(srcs.some((s) => s.url.includes('health.maryland.gov'))).toBe(true)
  })

  it('carries menopause-specific glossary terms', () => {
    expect(md.lookupGlossary('GSM')).toBeDefined()
    expect(md.lookupGlossary('MHT')?.definition).toMatch(/estrogen/i)
  })
})

describe('VA diabetes guide specifics', () => {
  const va = getGuideView('va-diabetes')

  it('ships all 8 Virginia payers x 4 diabetes classes, every cell verified', () => {
    expect(va.payers).toHaveLength(8)
    expect(va.activeClasses.map((c) => c.id)).toEqual(['metformin-oral', 'glp1', 'sglt2', 'insulin'])
    expect(va.records).toHaveLength(32)
    expect(va.records.every((r) => r.verification === 'verified')).toBe(true)
  })

  it('never claims a clean first-pass GLP-1 — every glp1 cell carries a preferredRestriction (no VA payer covers a GLP-1 without PA)', () => {
    for (const r of va.records.filter((r) => r.classId === 'glp1')) {
      expect(r.preferredRestriction, `${r.payerId}/glp1`).toBeTruthy()
    }
  })

  it('no cell lists the same drug as both a covered alternative and a coverage barrier', () => {
    for (const r of va.records) {
      const alts = new Set((r.alternatives ?? []).map((a) => a.drug))
      for (const p of r.paRequired) {
        expect(alts.has(p.drug), `${r.payerId}/${r.classId}: ${p.drug}`).toBe(false)
      }
      expect(
        (r.alternatives ?? []).some((a) => a.drug === r.preferredAgent.inn || a.drug === r.preferredAgent.brand),
        `${r.payerId}/${r.classId}: preferred agent dual-listed`,
      ).toBe(false)
    }
  })

  it('only sets BOGL when the preferred agent itself has a generic or biosimilar counterpart', () => {
    for (const r of va.records.filter((record) => record.boglActive)) {
      expect(r.preferredAgent.genericAvailable, `${r.payerId}/${r.classId}`).toBe(true)
    }
  })
})

describe('noCoveredAgent', () => {
  const view = () => structuredClone((rawData as unknown as Formulary).guides.find((g) => g.id === 'ma-weight')!)
  it('ships flagged cells with a reason, never as BOGL', () => {
    const flagged = view().records.filter((r) => r.noCoveredAgent)
    expect(flagged.length).toBeGreaterThan(0)
    for (const r of flagged) {
      expect(r.preferredRestriction?.trim()).toBeTruthy()
      expect(r.boglActive).toBe(false)
    }
  })
  it('never indexes the reference drug as a preferred search result', () => {
    const g = buildGuideView(view())
    const flagged = g.records.filter((r) => r.noCoveredAgent)
    for (const r of flagged) {
      const hits = g.searchFormulary(r.preferredAgent.inn.split(' ')[0]!, 200)
      expect(hits.some((h) => h.kind === 'preferred' && h.payerId === r.payerId && h.classId === r.classId)).toBe(false)
    }
  })
  it('rejects a flagged cell with no reason', () => {
    const g = view()
    const r = g.records.find((x) => x.noCoveredAgent)!
    r.preferredRestriction = ''
    expect(() => buildGuideView(g)).toThrow(/noCoveredAgent needs a preferredRestriction/)
  })
})

describe('PA criteria and submission validation', () => {
  const base = () => structuredClone((rawData as unknown as Formulary).guides.find((g) => g.id === 'ma-inhalers')!)

  it('ships MA inhaler submission channels and MGB criteria that validate', () => {
    const g = base()
    expect(g.payers.find((p) => p.id === 'masshealth')?.paSubmission?.fax).toBe('877-208-7428')
    const mgbIcs = g.records.find((r) => r.payerId === 'mgb' && r.classId === 'ics')!
    expect(mgbIcs.paRequired[0]!.criteria?.length).toBe(3)
    expect(() => buildGuideView(g)).not.toThrow()
  })

  // PR 60 review: five Virginia estrogen picks set the flag on the agent only, so the prescription named the generic.
  it('rejects a brand-over-generic flag set on the agent but not on the record', () => {
    const g = base()
    const r = g.records.find((x) => !x.boglActive)!
    r.preferredAgent.boglActive = true
    expect(() => buildGuideView(g)).toThrow(/preferredAgent.boglActive is true but the record's boglActive is not/)
  })

  it('rejects a submission channel with no source', () => {
    const g = base()
    g.payers[0]!.paSubmission = { fax: '555-0100', sourceIds: [] }
    expect(() => buildGuideView(g)).toThrow(/paSubmission has no sourceIds/)
  })

  it('rejects plan criteria with no criteria source', () => {
    const g = base()
    const r = g.records.find((x) => x.paRequired.length > 0)!
    r.paRequired[0] = { ...r.paRequired[0]!, criteria: ['Something'], criteriaSourceIds: [] }
    expect(() => buildGuideView(g)).toThrow(/criteria have no criteriaSourceIds/)
  })

  // Codex review, PR 54: a re-cited record kept its old coverage link, so the card pointed at
  // documents that did not show the row.
  it('rejects a coverage source the record was not read from', () => {
    const g = base()
    g.records[0]!.coverageSourceIds = [g.references.find((x) => !g.records[0]!.sourceIds.includes(x.id))!.id]
    expect(() => buildGuideView(g)).toThrow(/is not in sourceIds/)
  })

  // Codex review, PR 21: a missing/misspelled mode silently became "any".
  it('rejects plan criteria without an exact criteriaMode', () => {
    for (const mode of [undefined, 'ANY', 'some']) {
      const g = base()
      const r = g.records.find((x) => x.paRequired.length > 0)!
      r.paRequired[0] = { ...r.paRequired[0]!, criteria: ['Something'], criteriaMode: mode as 'any', criteriaSourceIds: [g.references[0]!.id] }
      expect(() => buildGuideView(g)).toThrow(/criteriaMode "any" or "all"/)
    }
  })
})

// The 'Send to' note is shown to prescribers; research commentary leaked into it once (2026-10-21).
describe('paSubmission notes read as routing guidance', () => {
  it('contain no research/process commentary', () => {
    const bad = (rawData as unknown as Formulary).guides.flatMap((g) =>
      g.payers
        .map((p) => p.paSubmission?.note ?? '')
        .filter((n) => /cited (page|flyer|document)|so none is listed|evidence|the page (lists|does not)|not listed\./i.test(n)),
    )
    expect([...new Set(bad)]).toEqual([])
  })
})

// scripts/apply-label-strengths.mjs filled the rest from the label starting dose; these name no
// single form ("patch/gel/spray", "cream or tablet") and stay as the plan printed them.
const PICKS_WITHOUT_STRENGTH = 34
describe('preferred-pick strengths', () => {
  it('only picks whose form the list leaves open lack a numeric strength', () => {
    let missing = 0
    for (const g of (rawData as unknown as Formulary).guides) {
      const active = new Set(g.classes.filter((c) => !c.comingSoon).map((c) => c.id))
      for (const r of g.records) {
        if (r.noCoveredAgent || !active.has(r.classId) || !r.preferredAgent?.inn) continue
        if (!/\d/.test(r.preferredAgent.strength ?? '')) missing++
      }
    }
    expect(missing).toBeLessThanOrEqual(PICKS_WITHOUT_STRENGTH)
  })
})
