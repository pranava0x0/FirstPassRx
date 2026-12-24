import { describe, expect, it } from 'vitest'
import catalog from '../data/generated/medications.json'
import tnHiv from '../data/generated/guides/tn-hiv.json'
import formulary from '../data/formulary.json'
import aliases from '../data/generated/medication-aliases.json'
import topFile from '../data/generated/state-top-drugs.json'
import type { Guide } from '../types/formulary'
import { plansByKey, preferredLabel, productKey, topDrugEntry as topEntry } from './medicationEntries.mjs'
import { productFindings } from './medicationLookup'
import { statesPaRequired } from './paRequest'
import { requiredBrand } from './requiredBrand'
import { buildGuideView, guideOptions, loadGuideView } from './formulary'
import { OUTCOME_ORDER, buildMedMap, cashScope, cellFor, planPick, guidesToLoad, outcomeOf, outcomeTable, payerType, resolveMed, stateOutcomes, statesWithOutcome } from './medicationMap'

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
  it('a pick only some patients need approval for is not shown as PA-free, and keeps its request', () => {
    const g = tnWith((r) => { r.verification = 'verified'; r.preferredRestriction = 'PA required for members 65 years and older'; r.preferredPaRequired = false; r.preferredPaConditional = true })
    expect(uhc(g).status).toBe('conditional')
    expect(uhc(g).cells[0]!.item?.reason).toBe('PA required for members 65 years and older')
    expect(outcomeOf(uhc(g).status)).toBe('pa')
    const map = buildMedMap(PICK, ['tn-hiv-test/hiv-art'], [g])
    expect(map.conditionalPicks).toBeGreaterThan(0)
  })
  it('a class-wide rule for some patients reaches the listed alternatives, and none reads as clear of it', () => {
    const rule = 'PA required for members under 18 (all agents)'
    const g = tnWith((r) => {
      r.preferredRestriction = rule; r.preferredPaRequired = false; r.preferredPaConditional = true
      r.paRequired = []
      r.alternatives = [{ drug: 'Zaleplon capsule', note: 'Preferred; no PA', sourceIds: r.coverageSourceIds }]
    })
    const plan = uhc(g, 'Zaleplon capsule')
    expect(plan.status).toBe('conditional')
    expect(plan.cells[0]!.item?.reason).toBe(rule)
    expect(planPick(g.getRecord('uhc-tn', 'hiv-art')!, 'Some other drug')!.alternatives).toEqual([])
  })
  it('an alternative needing PA only for some patients reads that way, with its own note', () => {
    const note = 'Preferred; no PA at age 18 and older (PA under age 18)'
    const g = tnWith((r) => {
      r.paRequired = []
      r.alternatives = [{ drug: 'Zaleplon capsule', note, sourceIds: r.coverageSourceIds }]
    })
    const plan = uhc(g, 'Zaleplon capsule')
    expect(plan.status).toBe('conditional')
    expect(plan.cells[0]).toMatchObject({ tier: null, restriction: note, item: expect.objectContaining({ reason: note }) })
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
  it('a pick tiered "Not on PDL" whose restriction states PA is a PA, not an unknown', () => {
    for (const tier of ['Not on PDL', 'Not listed on PDL', 'Not on the retail PDL']) {
      const g = tnWith((r) => { r.tier = tier; r.preferredRestriction = 'PA required' })
      expect(statesPaRequired(g.getRecord('uhc-tn', 'hiv-art')!), tier).toBe(true)
      expect(uhc(g).status, tier).toBe('pa')
    }
  })
  it('an alternative whose own note states PA or step is a barrier, with the note as the reason', () => {
    const alt = (note: string) =>
      uhc(tnWith((r) => { biktarvyPick(r); r.alternatives = [{ drug: DOVATO, note, sourceIds: r.coverageSourceIds }] }), DOVATO)
    const pa = alt('Tier 2, PA required, quantity limit -- covered alternative')
    expect(pa.status).toBe('pa')
    expect(pa.cells[0]).toMatchObject({ restriction: 'Tier 2, PA required, quantity limit -- covered alternative', item: { outcome: 'pa', drug: DOVATO } })
    expect(alt('Tier 2 ST; QL').status).toBe('pa')
    expect(alt('Preferred; clinical criteria apply (p. 23)').status).toBe('pa')
    // A note that says this listing needs no PA stays a clean alternative, whatever else it mentions.
    expect(alt('Tier 4 on p.8, no PA, step or QL printed').status).toBe('alternative')
    expect(alt('Preferred (no PA); only the tablet form; the capsule requires PA.').status).toBe('alternative')
    expect(alt('Tier 3, QL; still covered, no explicit step-therapy code').status).toBe('alternative')
  })
  it('a rule the plan prints for the whole class reaches a listed alternative and leaves none to offer', () => {
    const RULE = "Clinical PA 'Duplicate Therapy' applies to all drugs in this class (page 58), so preferred status does not waive it."
    const g = tnWith((r) => {
      biktarvyPick(r)
      r.preferredRestriction = RULE
      r.alternatives = [{ drug: DOVATO, note: 'Preferred generic (page 58)', sourceIds: r.coverageSourceIds }]
    })
    const cell = uhc(g, DOVATO)
    expect(cell.status).toBe('pa')
    expect(cell.cells[0]!.restriction).toBe(`Preferred generic (page 58) · Class rule: ${RULE}`)
    const record = g.getRecord('uhc-tn', cell.cells[0]!.classId)!
    const pick = planPick(record, 'Some other drug')!
    expect(pick.alternatives).toEqual([])
    expect('reason' in pick && pick.reason).toMatch(/every drug in the class/)
  })
  it('a listing whose own note says no PA is not held by the class rule, on the map or in the plan line', () => {
    const g = tnWith((r) => {
      biktarvyPick(r)
      r.preferredRestriction = 'PA required. Clinical criteria apply to all drugs in this class.'
      r.paRequired = []
      r.alternatives = [{ drug: DOVATO, note: 'Preferred, no PA', sourceIds: r.coverageSourceIds }]
    })
    expect(uhc(g, DOVATO).status).toBe('alternative')
    const pick = planPick(g.getRecord('uhc-tn', 'hiv-art')!, 'Some other drug')!
    expect(pick.alternatives).toEqual([DOVATO])
    expect('reason' in pick && pick.reason).not.toMatch(/every drug in the class/)
  })
  it('the Texas Medicaid statin record offers no alternative as barrier-free', () => {
    const tx = (formulary as { guides: Guide[] }).guides.find((x) => x.id === 'tx-lipids')!
    const record = tx.records.find((r) => r.payerId === 'tx-medicaid' && r.classId === 'statin')!
    expect(record.alternatives!.length).toBeGreaterThan(0)
    expect(planPick(record, 'Crestor (rosuvastatin)')!.alternatives).toEqual([])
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
    const brand = 'Reclast (zoledronic acid)'
    expect(names).toContain(brand)
    expect(cell(await mapFor(brand), 'GA', 'uhc-ga')?.status).toBe('unknown')
    // CareFirst Maryland: "Covered under the medical benefit only (not the retail pharmacy benefit)"
    const generic = 'zoledronic acid'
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
  const nameOf = (names: Record<string, string>) => (k: string) => names[k]
  // a tiny plan index: key -> state -> payer ids
  const plans = (spec: Record<string, string[]>) =>
    new Map(Object.entries(spec).map(([k, payers]) => [k, new Map([['VA', new Set(payers)]])]))
  const key = (n: string) => productKey(n, {})
  it('links the entry most plans in the state list, when few plans list the molecule elsewhere', () => {
    const p = plans({ [key('Foo tablet')]: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'], [key('Foo ER tablet')]: ['a'] })
    expect(topEntry(p, {}, 'Foo', 'VA', nameOf({ [key('Foo tablet')]: 'Foo tablet' }))).toBe('Foo tablet')
  })
  it('gives nothing when plans listing the molecule under another entry exceed 10%, or the name carries a strength', () => {
    const wide = plans({ [key('Foo tablet')]: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], [key('Foo ER tablet')]: ['i', 'j'] })
    expect(topEntry(wide, {}, 'Foo', 'VA', (k) => k)).toBeUndefined()
    const strength = plans({ [key('Foo tablet')]: ['a', 'b'] })
    expect(topEntry(strength, {}, 'Foo', 'VA', () => 'Foo 25 mg tablet')).toBeUndefined()
    expect(topEntry(strength, {}, 'Foo', 'TX', () => 'Foo tablet')).toBeUndefined()
    expect(topEntry(strength, {}, 'Zzzzzmab', 'VA', () => 'x')).toBeUndefined()
  })
  type TopFile = { states: Record<string, [string, number, string | null][]> }
  const top = topFile as unknown as TopFile
  const cat = catalog as Record<string, string[]>
  const index = plansByKey((formulary as unknown as { guides: Parameters<typeof plansByKey>[0] }).guides, aliases)
  const byName = Object.fromEntries(Object.keys(cat).map((n) => [n, productKey(n, aliases)]))
  const MOLECULE_SALTS = new Set(['sodium', 'potassium', 'besylate', 'fumarate', 'calcium', 'hcl'])
  const molecule = (k: string) => k.split(' ').filter((w) => !w.startsWith('~') && !MOLECULE_SALTS.has(w)).join(' ')
  it('every shipped link is strength-free, listed in that state, and shows at most 10% "Not listed" for plans that list the molecule', () => {
    let links = 0
    for (const [st, rows] of Object.entries(top.states))
      for (const [drug, , entry] of rows) {
        if (!entry) continue
        links++
        expect(entry).not.toMatch(/\d+(?:\.\d+)?\s*(?:mcg|mg|ml|g|meq|%|units?)(?![a-z])/i)
        const own = index.get(byName[entry]!)?.get(st)
        expect(own?.size, `${st} ${drug} -> ${entry}`).toBeGreaterThan(0)
        const base = molecule(productKey(drug, aliases))
        const all = new Set<string>()
        for (const [k, states] of index) if (molecule(k) === base) for (const p of states.get(st) ?? []) all.add(p)
        const missing = [...all].filter((p) => !own!.has(p)).length
        expect(missing / all.size, `${st} ${drug} -> ${entry}: ${missing} of ${all.size} plans list it elsewhere`).toBeLessThanOrEqual(0.1)
      }
    expect(links).toBeGreaterThan(150)
  }, 60_000)
  it('atorvastatin in Florida opens the entry the plans list, not the narrow "calcium" one', () => {
    expect(top.states.FL!.find((r) => r[0] === 'Atorvastatin Calcium')?.[2]).toBe('Atorvastatin')
  })
  it('covers exactly the states that have guides, ten drugs each', () => {
    const covered = [...new Set(guideOptions.map((g) => g.stateCode))].sort()
    expect(Object.keys(top.states).sort()).toEqual(covered)
    for (const rows of Object.values(top.states)) expect(rows).toHaveLength(10)
  })
  it('a link opens a state where plans list the product, not a wall of "Not listed" (amlodipine, losartan, lisinopril)', async () => {
    for (const [st, drug] of [['TX', 'Amlodipine Besylate'], ['CA', 'Losartan Potassium'], ['VA', 'Lisinopril']] as const) {
      const entry = top.states[st]!.find((r) => r[0] === drug)?.[2]
      expect(entry, `${st} ${drug}`).toBeTruthy()
      const state = (await mapFor(entry!)).states.find((x) => x.stateCode === st)!
      const listed = state.plans.filter((p) => p.status !== 'notListed').length
      expect(listed, `${st} ${entry}: ${listed} of ${state.plans.length} plans list it`).toBeGreaterThan(state.plans.length / 2)
    }
  }, 60_000)
})

describe('requiredBrand on a cell', () => {
  // The cash block reads this, so a brand-over-generic pick never shows a generic price there either.
  it('is set for every brand-over-generic pick in the dataset when asked by its own label', () => {
    const missed: string[] = []
    for (const g of (formulary as unknown as { guides: Guide[] }).guides) {
      const view = buildGuideView(g)
      for (const r of g.records) {
        const brand = requiredBrand(r)
        if (!brand || r.verification === 'example') continue
        const cell = cellFor(view, r, r.classId, preferredLabel(r.preferredAgent))
        if (cell.requiredBrand !== brand) missed.push(`${g.id}:${r.payerId}:${brand}`)
      }
    }
    expect(missed).toEqual([])
  }, 60_000)
})

describe('requiredBrand from an alternative', () => {
  it('is set when the listed alternative says the plan takes the brand over its generic', () => {
    const view = buildGuideView((formulary as unknown as { guides: Guide[] }).guides.find((g) => g.id === 'md-diabetes')!)
    const record = view.getRecord('mdmedicaid', 'sglt2')!
    const brandOnly = { ...record, boglActive: false, alternatives: [{ drug: 'Farxiga (dapagliflozin)', note: 'Preferred, BvG (brand over generic dapagliflozin)', sourceIds: [] }] }
    expect(cellFor(view, brandOnly, 'sglt2', 'Farxiga (dapagliflozin)').requiredBrand).toBe('Farxiga')
    const plain = { ...brandOnly, alternatives: [{ drug: 'Farxiga (dapagliflozin)', note: 'Preferred, no PA', sourceIds: [] }] }
    expect(cellFor(view, plain, 'sglt2', 'Farxiga (dapagliflozin)').requiredBrand).toBeUndefined()
  })
})

describe('cashScope', () => {
  const brandPlan = { name: 'A', listed: ['Farxiga (dapagliflozin)'], brand: 'Farxiga' }
  const open = { name: 'B', listed: ['dapagliflozin'] }
  it('prices the listings when no plan requires the brand', () => {
    expect(cashScope([open, { name: 'C', listed: ['dapagliflozin'] }])).toEqual({ labels: ['dapagliflozin'] })
  })
  it('keeps the generic for the plans that do not require the brand, and names those that do', () => {
    expect(cashScope([brandPlan, open])).toEqual({ labels: ['dapagliflozin'], brand: 'Farxiga', brandPlans: ['A'] })
  })
  it('shows the brand alone when every plan listing the product requires it', () => {
    expect(cashScope([brandPlan, { name: 'C', listed: [] }])).toEqual({ labels: [], brand: 'Farxiga' })
  })
})

describe('planPick routes', () => {
  const view = buildGuideView((formulary as unknown as { guides: Guide[] }).guides.find((g) => g.id === 'va-hiv')!)
  const base = view.getRecord('uhc-va', 'hiv-art') ?? (formulary as unknown as { guides: Guide[] }).guides.find((g) => g.id === 'va-hiv')!.records[0]!
  const offered = (asked: string, ...alternatives: string[]) =>
    planPick(
      { ...base, preferredAgent: { ...base.preferredAgent, inn: 'Unrelated', brand: null, strength: '' }, preferredPaRequired: true, alternatives: alternatives.map((drug) => ({ drug, note: 'preferred, no PA', sourceIds: [] })) },
      asked,
    )!.alternatives
  const inhalers = ['Albuterol HFA inhaler', 'Advair Diskus inhalation powder', 'Ipratropium inhalation solution', 'Albuterol syrup']

  it.each([
    ['fluticasone-salmeterol inhalation aerosol powder breath activated', 'Advair Diskus inhalation powder'],
    ['tiotropium bromide inhalation capsule', 'Advair Diskus inhalation powder'],
    ['albuterol sulfate inhalation nebulization solution', 'Ipratropium inhalation solution'],
    ['metaproterenol syrup 10 mg/5 mL', 'Albuterol syrup'],
  ])('offers %s only its own route', (asked, only) => {
    expect(offered(asked, ...inhalers)).toEqual([only])
  })
  it('still reads a breath-activated aerosol as a metered-dose inhaler', () => {
    expect(offered('beclomethasone inhalation aerosol, breath activated', ...inhalers)).toEqual(['Albuterol HFA inhaler'])
  })
})

describe('a listed alternative whose own note says coverage is not confirmed', () => {
  const read = (note: string) => {
    const g = tnWith((r) => { r.alternatives = [{ drug: 'Bumetanide', note, sourceIds: r.coverageSourceIds }]; r.paRequired = [] })
    const record = g.getRecord('uhc-tn', 'hiv-art')!
    return {
      status: cellFor(g, record, 'hiv-art', 'Bumetanide').status,
      offered: planPick(record, 'Some other drug')!.alternatives,
    }
  }

  it('is unknown, and is not offered as a barrier-free alternative', () => {
    expect(read('Tier 3, marked MB (medical benefit); coverage not confirmed')).toEqual({ status: 'unknown', offered: [] })
  })

  it('stays covered when the note states how the plan covers it', () => {
    expect(read('Carved out to fee-for-service Medicaid; no PA printed')).toEqual({ status: 'alternative', offered: ['Bumetanide'] })
  })
})

describe('the Kaiser Mid-Atlantic bumetanide listing, marked medical benefit', () => {
  it.each(['dc-loop-diuretics', 'md-loop-diuretics'])('is unknown in %s, not a covered alternative', (id) => {
    const g = buildGuideView((formulary as unknown as { guides: Guide[] }).guides.find((x) => x.id === id)!)
    const record = g.getRecord('kpmidatlantic', 'loop-diuretic')!
    expect(cellFor(g, record, record.classId, 'Bumetanide').status).toBe('unknown')
  })
})

describe('forms of one product the plan treats differently (Illinois Medicaid)', () => {
  const read = (guideId: string, classId: string, drug: string) => {
    const g = buildGuideView((formulary as unknown as { guides: Guide[] }).guides.find((x) => x.id === guideId)!)
    const record = g.getRecord('il-medicaid', classId)!
    return { map: cellFor(g, record, classId, drug).status, rows: productFindings(record, drug).map((f) => f.matched) }
  }

  it('answers "Insulin Glargine-yfgn vial" with its PA row and the pen with its own', () => {
    expect(read('il-diabetes', 'insulin', 'Insulin Glargine-yfgn vial')).toEqual({ map: 'pa', rows: ['Insulin Glargine-yfgn vial'] })
    expect(read('il-diabetes', 'insulin', 'Insulin Glargine-yfgn pen')).toEqual({ map: 'alternative', rows: ['Insulin Glargine-yfgn pen'] })
    expect(read('il-diabetes', 'insulin', 'Insulin glargine-yfgn').rows).toHaveLength(2)
  })

  it.each([
    ['il-diabetes', 'insulin', 'Humulin R U-500 vial', 'unknown'],
    ['il-diabetes', 'insulin', 'Humulin R U-500 KwikPen', 'alternative'],
    ['il-oral-steroids', 'oral-corticosteroid', 'Dexamethasone 6-day dose pack', 'alternative'],
    ['il-oral-steroids', 'oral-corticosteroid', 'Dexamethasone 10-day dose pack', 'unknown'],
    ['il-inhalers', 'icslaba', 'AirDuo RespiClick 55/14 (fluticasone/salmeterol)', 'alternative'],
    ['il-inhalers', 'icslaba', 'AirDuo RespiClick 113/14 (fluticasone/salmeterol)', 'unknown'],
    ['il-inhalers', 'icslaba', 'AirDuo RespiClick 232/14 (fluticasone/salmeterol)', 'unknown'],
    ['il-antibiotics', 'abx-cdiff', 'Metronidazole capsule 375 mg', 'pa'],
    ['il-antibiotics', 'abx-cdiff', 'Metronidazole capsule', 'pa'],
    ['il-antibiotics', 'abx-cdiff', 'Metronidazole tablet 125 mg', 'pa'],
    ['il-antibiotics', 'abx-cdiff', 'Metronidazole tablet 500 mg', 'alternative'],
    ['il-pain', 'muscle-relaxant', 'Tizanidine HCl capsules', 'pa'],
  ])('%s %s: %s reads %s', (guideId, classId, drug, status) => {
    expect(read(guideId, classId, drug).map).toBe(status)
  })
})
