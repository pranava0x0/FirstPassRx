import { describe, expect, it } from 'vitest'
import catalog from '../data/generated/medications.json'
import tnHiv from '../data/generated/guides/tn-hiv.json'
import type { Guide } from '../types/formulary'
import { buildGuideView, guideOptions, loadGuideView } from './formulary'
import { OUTCOME_ORDER, buildMedMap, guidesToLoad, outcomeOf, outcomeTable, payerType, resolveMed, stateOutcomes, statesWithOutcome, topDrugEntry } from './medicationMap'

const names = Object.keys(catalog)

const DOVATO = 'Dovato (dolutegravir-lamivudine)'
async function mapFor(label: string) {
  const scopes = (catalog as Record<string, string[]>)[label]!
  const guides = await Promise.all(guidesToLoad(scopes, guideOptions).map(loadGuideView))
  return buildMedMap(label, scopes, guides)
}

describe('resolveMed', () => {
  it('keeps an exact catalog entry', () => {
    expect(resolveMed(names, DOVATO)).toBe(DOVATO)
  })
  it('resolves another spelling of the same product, or a bare brand', () => {
    expect(resolveMed(names, 'DOVATO (dolutegravir/lamivudine)')).toBe(DOVATO)
    expect(resolveMed(names, 'dovato')).toBe(DOVATO)
    expect(resolveMed(names, 'Dovato')).toBe(DOVATO)
  })
  it('never guesses: unknown, too short or regex-ish text resolves to nothing', () => {
    expect(resolveMed(names, '')).toBeUndefined()
    expect(resolveMed(names, 'do')).toBeUndefined()
    expect(resolveMed(names, 'dov(')).toBeUndefined()
    expect(resolveMed(names, 'not a drug at all')).toBeUndefined()
  })
})

describe('payerType', () => {
  it('groups market segments', () => {
    expect(payerType('medicaid-mco')).toBe('medicaid')
    expect(payerType('medicaid-ffs')).toBe('medicaid')
    expect(payerType('medicare-part-d')).toBe('medicare')
    expect(payerType('commercial-exchange')).toBe('commercial')
  })
})

describe('Dovato across states', () => {
  it('covers every HIV guide and keeps the counts consistent', async () => {
    const map = await mapFor(DOVATO)
    const hivStates = new Set(guideOptions.filter((g) => g.topicId === 'hiv').map((g) => g.stateCode))
    expect(new Set(map.states.map((s) => s.stateCode))).toEqual(hivStates)
    const sum = Object.values(map.totals).reduce((a, b) => a + b, 0)
    expect(sum).toBe(map.plans)
    expect(map.states.reduce((n, s) => n + s.plans.length, 0)).toBe(map.plans)
    const typed = Object.values(map.byType).reduce((n, t) => n + t.plans, 0)
    expect(typed).toBe(map.plans)
  })

  it('reads Virginia plans off their own records, with sources and dates', async () => {
    const map = await mapFor(DOVATO)
    const va = map.states.find((s) => s.stateCode === 'VA')!
    expect(va.region).toBe('Virginia')
    expect(va.plans.length).toBeGreaterThanOrEqual(8)
    // Acceptance (2026-11-22): Dovato is a covered alternative with no PA on every Virginia plan;
    // Biktarvy is the pick, so the state is not "preferred everywhere" and gets no confetti.
    expect(va.counts.notListed).toBe(0)
    expect(va.counts.pa + va.counts.nonformulary).toBe(0)
    expect(va.allPreferred).toBe(false)
    const ffs = va.plans.find((p) => p.payer.id === 'va-medicaid-ffs')!
    expect(ffs).toMatchObject({ status: 'alternative', type: 'medicaid' })
    // The Aetna PPO question: Advanced Control Plan lists Dovato as PB, QL 30/30, no PA (p.37).
    const aetna = va.plans.find((p) => p.payer.id === 'aetna-commercial')!
    expect(aetna).toMatchObject({ status: 'alternative', type: 'commercial' })
    expect(aetna.cells[0]!.tier).toMatch(/PB \(preferred brand\), QL 30 tablets\/30 days, no PA \(p\.37\)/)
    expect(aetna.cells[0]!.sources.map((s) => s.id)).toContain('aetna-acp-2026')
    for (const plan of va.plans) {
      for (const cell of plan.cells) {
        expect(cell.capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        if (cell.status !== 'unknown') expect(cell.sources.length).toBeGreaterThan(0)
        if (cell.status === 'notListed') expect(cell.labels).toEqual([])
      }
    }
  })
})

// One TN HIV guide with each uhc-tn hiv-art shape swapped in, so every status path is exercised
// on a record that passes validate().
type Rec = Guide['records'][number]
// Make Biktarvy the pick so a Dovato barrier is the only Dovato listing on the record.
const biktarvyPick = (r: Rec) => {
  r.preferredAgent = { ...r.preferredAgent, inn: 'Bictegravir-emtricitabine-tenofovir alafenamide', brand: 'Biktarvy' }
  r.alternatives = []
}
function tnWith(patch: (r: Rec) => void) {
  const guide = structuredClone(tnHiv) as Guide
  guide.id = 'tn-hiv-test'
  const record = guide.records.find((r) => r.payerId === 'uhc-tn' && r.classId === 'hiv-art')!
  record.verification = 'verified' // explicit behavior fixture; live capture status can change
  patch(record)
  return buildGuideView(guide)
}
const PICK = 'Dovato (Dolutegravir-lamivudine) · 50 mg/300 mg tablet'
const uhc = (g: ReturnType<typeof tnWith>, label = PICK) =>
  buildMedMap(label, ['tn-hiv-test/hiv-art'], [g]).states[0]!.plans.find((p) => p.payer.id === 'uhc-tn')!

describe('status of one plan', () => {
  it('preferred pick with only a quantity limit is preferred, with tier and restriction', () => {
    const plan = uhc(tnWith(() => {}))
    expect(plan.status).toBe('preferred')
    expect(plan.cells[0]).toMatchObject({ tier: 'Tier 2', restriction: expect.stringMatching(/QL/), verification: expect.any(String) })
  })
  it('a pick that needs PA is pa, not preferred', () => {
    expect(uhc(tnWith((r) => { r.preferredRestriction = 'PA required (p.4)' })).status).toBe('pa')
  })
  it('a pick the document does not confirm is unknown, not preferred', () => {
    const g = tnWith((r) => { r.preferredRestriction = 'Not listed in this document; coverage is not confirmed. Confirm with the plan before prescribing.' })
    expect(uhc(g).status).toBe('unknown')
  })
  it('a partly verified pick the plan lists counts as preferred but never earns an all-preferred star', () => {
    const g = tnWith((r) => { r.verification = 'partial'; r.tier = 'Preferred generic - no PA required'; r.preferredRestriction = undefined })
    const plan = uhc(g)
    expect(plan.status).toBe('preferred')
    expect(plan.cells[0]!.verification).toBe('partial')
    expect(plan.cells[0]!.sources.length).toBeGreaterThan(0)
    const state = buildMedMap(PICK, ['tn-hiv-test/hiv-art'], [g]).states[0]!
    expect(state.allPreferred).toBe(false)
  })
  it('a pick whose tier says the list does not carry it stays unknown at any verification level', () => {
    for (const verification of ['partial', 'verified'] as const)
      for (const tier of ['Not on PDL', 'Not printed for the tablet (the packet is Tier 2)', 'E (may be excluded from coverage)', 'Not listed in guide']) {
        const g = tnWith((r) => { r.verification = verification; r.tier = tier; r.preferredRestriction = undefined })
        expect(uhc(g).status, `${verification} ${tier}`).toBe('unknown')
      }
    // The tier is missing, not the product.
    const stated = tnWith((r) => { r.verification = 'partial'; r.tier = 'Not stated on PDL (no tier column; PA flag only)'; r.preferredRestriction = undefined })
    expect(uhc(stated).status).toBe('preferred')
  })
  it('explicit non-PDL or unconfirmed tiers do not become preferred even if metadata says verified', () => {
    for (const tier of ['Not a PDL class', 'Coverage unconfirmed — outside this PDL reference tool']) {
      const g = tnWith((r) => { r.verification = 'verified'; r.tier = tier; r.preferredRestriction = undefined })
      expect(uhc(g).status).toBe('unknown')
    }
  })
  it('a pick whose own tier says "Not covered" is a not-covered cell, not a preferred one (BCBS Michigan Voquezna)', () => {
    const g = tnWith((r) => { r.verification = 'verified'; r.tier = 'Not covered'; r.preferredRestriction = "the pick is not covered under this plan"; r.preferredPaRequired = false })
    expect(uhc(g).status).toBe('nonformulary')
    expect(outcomeOf(uhc(g).status)).toBe('no')
  })
  it('a denied pick carries a formulary-exception item, so the state exception clock can show', () => {
    const g = tnWith((r) => { r.verification = 'verified'; r.tier = 'Not covered'; r.preferredRestriction = 'the pick is not covered under this plan' })
    expect(uhc(g).cells[0]!.item?.outcome).toBe('nonformulary')
  })
  it('a "not on the PDL grid" tier with step-therapy criteria stays a barrier (NY Medicaid Forteo)', () => {
    const g = tnWith((r) => { r.verification = 'verified'; r.tier = 'Not on the binary Preferred/Non-Preferred PDP grid; governed by the DUR Step Therapy program'; r.preferredRestriction = 'Class-wide step therapy: requires a documented trial of an oral bisphosphonate'; r.preferredPaRequired = undefined })
    expect(uhc(g).status).toBe('pa')
    expect(uhc(g).cells[0]!.item).not.toBeNull()
  })
  it('a medical-benefit note that also states a PA requirement is PA, not unconfirmed (Molina IL zoledronic acid)', () => {
    const g = tnWith((r) => { r.verification = 'verified'; r.tier = 'Medical benefit'; r.preferredRestriction = 'Medical benefit drug; PA required for all indications'; r.preferredPaRequired = true })
    expect(uhc(g).status).toBe('pa')
    const noPa = tnWith((r) => { r.verification = 'verified'; r.tier = 'Medical benefit'; r.preferredRestriction = 'Medical benefit drug'; r.preferredPaRequired = false })
    expect(uhc(noPa).status).toBe('unknown')
  })
  it('partial pick verification does not erase a separate explicit alternative or barrier', () => {
    const g = tnWith((r) => {
      biktarvyPick(r)
      r.verification = 'partial'
      r.alternatives = [{ drug: DOVATO, note: 'Tier 2, listed alternative', sourceIds: r.coverageSourceIds }]
    })
    expect(uhc(g, DOVATO).status).toBe('alternative')
    expect(uhc(tnWith((r) => { r.verification = 'partial'; r.preferredRestriction = 'PA required' })).status).toBe('pa')
  })
  it('an illustrative record is unknown', () => {
    expect(uhc(tnWith((r) => { r.verification = 'example' })).status).toBe('unknown')
  })
  it('a nonformulary barrier is nonformulary; a PA barrier is pa with its reason', () => {
    const g = tnWith((r) => {
      biktarvyPick(r)
      r.paRequired = [
        { drug: DOVATO, outcome: 'nonformulary', reason: 'Non-formulary', sourceIds: r.restrictionSourceIds },
      ]
    })
    expect(uhc(g, DOVATO).status).toBe('nonformulary')
    const h = tnWith((r) => {
      biktarvyPick(r)
      r.paRequired = [{ drug: DOVATO, outcome: 'step', reason: 'Step: Biktarvy first', sourceIds: r.restrictionSourceIds }]
    })
    expect(uhc(h, DOVATO)).toMatchObject({ status: 'pa', cells: [{ restriction: 'Step: Biktarvy first' }] })
  })
  it('a record that never names the drug is notListed, never nonformulary', () => {
    expect(uhc(tnWith(() => {}), 'Nothing by this name').status).toBe('notListed')
  })
  it('a state is allPreferred only when every plan is preferred', () => {
    const g = tnWith(() => {})
    const others = g.records.filter((r) => r.classId === 'hiv-art' && r.payerId !== 'uhc-tn')
    others.forEach((r) => { r.preferredAgent = { ...g.getRecord('uhc-tn', 'hiv-art')!.preferredAgent }; r.preferredRestriction = undefined; r.verification = 'verified' })
    const state = buildMedMap(PICK, ['tn-hiv-test/hiv-art'], [g]).states[0]!
    expect(state.allPreferred).toBe(true)
    expect(buildMedMap(PICK, ['tn-hiv-test/hiv-art'], [tnWith(() => {})]).states[0]!.allPreferred).toBe(false)
  })
})

describe('a plan whose list does not carry the pick', () => {
  const cell = (map: Awaited<ReturnType<typeof mapFor>>, state: string, payer: string) =>
    map.states.find((s) => s.stateCode === state)?.plans.find((p) => p.payer.id === payer)
  it('reads as unknown, not preferred or PA (zoledronic acid billed under the medical benefit)', async () => {
    // UHC Georgia: "Not listed anywhere on the outpatient pharmacy PDL -- in-office/infusion-center administered"
    const brand = 'Reclast (brand zoledronic acid)'
    expect(names).toContain(brand)
    expect(cell(await mapFor(brand), 'GA', 'uhc-ga')?.status).toBe('unknown')
    // CareFirst Maryland: "Covered under the medical benefit only (not the retail pharmacy benefit)"
    const generic = 'Zoledronic acid infusion'
    expect(names).toContain(generic)
    expect(cell(await mapFor(generic), 'MD', 'carefirst')?.status).toBe('unknown')
  })
})

describe('outcome summary', () => {
  it('folds six statuses into four outcomes', () => {
    expect(['preferred', 'alternative', 'pa', 'nonformulary', 'notListed', 'unknown'].map((s) => outcomeOf(s as never))).toEqual(['clear', 'clear', 'pa', 'no', 'unconfirmed', 'unconfirmed'])
  })
  it('counts every plan once per payer type, and the rows add up to the map', async () => {
    const map = await mapFor(DOVATO)
    const rows = outcomeTable(map)
    const all = rows.find((r) => r.type === 'all')!
    expect(all.plans).toBe(map.plans)
    expect(Object.values(all.counts).reduce((a, b) => a + b, 0)).toBe(map.plans)
    const typed = rows.filter((r) => r.type !== 'all')
    expect(typed.reduce((n, r) => n + r.plans, 0)).toBe(map.plans)
    for (const o of OUTCOME_ORDER) expect(typed.reduce((n, r) => n + r.counts[o], 0)).toBe(all.counts[o])
    expect(all.counts.clear).toBe(map.totals.preferred + map.totals.alternative)
    expect(all.counts.unconfirmed).toBe(map.totals.notListed + map.totals.unknown)
  })
  it('filters states by outcome, and null keeps every state', async () => {
    const map = await mapFor(DOVATO)
    expect(statesWithOutcome(map, null)).toHaveLength(map.states.length)
    for (const o of OUTCOME_ORDER) {
      const shown = statesWithOutcome(map, o)
      expect(shown.every((s) => stateOutcomes(s)[o] > 0)).toBe(true)
      expect(map.states.filter((s) => !shown.includes(s)).every((s) => stateOutcomes(s)[o] === 0)).toBe(true)
    }
  })
})

describe('topDrugEntry (state top-drug entry point)', () => {
  const cat = catalog as Record<string, string[]>
  it('links a common generic to the product plans in that state list most widely', () => {
    expect(topDrugEntry(cat, 'Lisinopril', 'VA')).toMatch(/^lisinopril/i)
    expect(topDrugEntry(cat, 'Amlodipine Besylate', 'TX')).toMatch(/^amlodipine/i)
    expect(topDrugEntry(cat, 'Losartan Potassium', 'CA')).toMatch(/^losartan/i)
  })
  it('gives nothing for a drug that fits two forms about equally, an unknown name, or a state with no listing', () => {
    const scopes = (n: number) => Array.from({ length: n }, (_, i) => `va-c${i}/x`)
    expect(topDrugEntry({ 'Foo tablet': scopes(30), 'Foo ER tablet': scopes(29) }, 'Foo', 'VA')).toBeUndefined()
    expect(topDrugEntry({ 'Foo tablet': scopes(30), 'Foo ER tablet': scopes(10) }, 'Foo', 'VA')).toBe('Foo tablet')
    expect(topDrugEntry(cat, 'Zzzzzmab', 'VA')).toBeUndefined()
    expect(topDrugEntry({ 'Lisinopril tablet': ['tx-hypertension/ace'] }, 'Lisinopril', 'VA')).toBeUndefined()
  })
  it('never links an entry whose name carries a strength: the view would show only plans listing that strength', () => {
    const scopes = Array.from({ length: 30 }, (_, i) => `va-c${i}/x`)
    expect(topDrugEntry({ 'Losartan potassium 25 mg tablet': scopes }, 'Losartan Potassium', 'VA')).toBeUndefined()
    expect(topDrugEntry({ 'Losartan potassium tablet': scopes }, 'Losartan Potassium', 'VA')).toBe('Losartan potassium tablet')
  })
  type TopFile = { states: Record<string, [string, number, string | null][]> }
  it('every shipped link opens a strength-free product that some plan in that state lists', async () => {
    const top = (await import('../data/generated/state-top-drugs.json')).default as unknown as TopFile
    let links = 0
    for (const [st, rows] of Object.entries(top.states))
      for (const [drug, , entry] of rows) {
        // the precomputed link is the one the shared rule gives now
        expect(entry, `${st} ${drug}`).toBe(topDrugEntry(cat, drug, st) ?? null)
        if (!entry) continue
        links++
        expect(cat[entry]!.some((s) => s.startsWith(`${st.toLowerCase()}-`))).toBe(true)
        expect(entry).not.toMatch(/\d+(?:\.\d+)?\s*(?:mcg|mg|ml|g|meq|%|units?)(?![a-z])/i)
      }
    expect(links).toBeGreaterThan(200)
  }, 60_000)
  it('a link opens a state where the plans list the product, not a wall of "Not listed" (amlodipine, losartan)', async () => {
    const top = (await import('../data/generated/state-top-drugs.json')).default as unknown as TopFile
    for (const [st, drug] of [['TX', 'Amlodipine Besylate'], ['CA', 'Losartan Potassium'], ['VA', 'Lisinopril']] as const) {
      const entry = top.states[st]!.find((r) => r[0] === drug)?.[2]
      expect(entry, `${st} ${drug}`).toBeTruthy()
      const state = (await mapFor(entry!)).states.find((x) => x.stateCode === st)!
      const listed = state.plans.filter((p) => p.status !== 'notListed').length
      expect(listed, `${st} ${entry}: ${listed} of ${state.plans.length} plans list it`).toBeGreaterThan(state.plans.length / 2)
    }
  }, 60_000)
  it('covers exactly the states that have guides, ten drugs each', async () => {
    const top = (await import('../data/generated/state-top-drugs.json')).default as unknown as { states: Record<string, unknown[]> }
    const covered = [...new Set(guideOptions.map((g) => g.stateCode))].sort()
    expect(Object.keys(top.states).sort()).toEqual(covered)
    for (const rows of Object.values(top.states)) expect(rows).toHaveLength(10)
  })
})
