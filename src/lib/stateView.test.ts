import { describe, expect, it } from 'vitest'
import { runnerEnv, selectStates } from '../test/testStates'
import tnHiv from '../data/generated/guides/tn-hiv.json'
import catalog from '../data/generated/medications.json'
import topFile from '../data/generated/state-top-drugs.json'
import type { FormularyRecord, Guide, PayerMeta } from '../types/formulary'
import { buildGuideView, findGuideId, guideOptions, loadGuideView, stateOptions, type GuideView } from './formulary'
import { buildMedMap } from './medicationMap'
import { classViews, missingPlans, pickStatus, planRows, productsClearingEveryPlan, scopesFor, summaryLine, someNeedSignOff, topDrugRows } from './stateView'

const base = tnHiv as unknown as Guide
const src = [base.references[0]!.id]

const payer = (id: string, over: Partial<PayerMeta> = {}): PayerMeta => ({
  id,
  name: id.toUpperCase(),
  shortName: id,
  productName: `${id} product`,
  marketSegment: 'medicaid-ffs',
  formularyId: `${id}-list`,
  formularyUrl: `https://example.gov/${id}.pdf`,
  sourceIds: src,
  ...over,
})

const record = (payerId: string, inn: string, over: Partial<FormularyRecord> = {}): FormularyRecord => ({
  payerId,
  classId: 'c1',
  preferredAgent: { inn, brand: null, genericAvailable: true, strength: '10 mg', sig: 's', sigShort: 's', plainSig: 's' },
  boglActive: false,
  boglNote: null,
  paRequired: [],
  stepTherapy: null,
  verification: 'verified',
  verificationNote: 'n',
  sourceIds: src,
  coverageSourceIds: src,
  restrictionSourceIds: src,
  lastReviewed: '2026-12-01',
  ...over,
})

function guide(records: FormularyRecord[], over: Partial<Guide> = {}, payers = [...new Set(records.map((r) => r.payerId))].map((id) => payer(id))): GuideView {
  const classes = [...new Set(records.map((r) => r.classId))].map((id) => ({ ...base.classes[0]!, id, name: id, comingSoon: false, sourceIds: src }))
  return buildGuideView({ ...base, glossary: [], capturedAt: '2026-12-01', payers, classes, records, ...over })
}
const summary = (g: GuideView) => classViews(g)[0]!.summary
const alt = (drug: string, note?: string) => ({ drug, note, sourceIds: src })
const barrier = (drug: string) => ({ drug, outcome: 'pa' as const, reason: 'PA required', sourceIds: src })

describe('pickStatus', () => {
  const status = (over: Partial<FormularyRecord>) => {
    const g = guide([record('a', 'lisinopril', over)])
    return pickStatus(g, g.getRecord('a', 'c1'))
  }
  it('reads each kind of record', () => {
    expect(status({})).toBe('clear')
    expect(status({ preferredRestriction: 'Quantity limit 30 per 30 days' })).toBe('clear')
    expect(status({ preferredRestriction: 'PA required' })).toBe('pa')
    expect(status({ tier: 'Not on PDL' })).toBe('unconfirmed')
    expect(status({ tier: 'Not covered' })).toBe('notCovered')
    expect(status({ noCoveredAgent: true, preferredRestriction: 'Class excluded' })).toBe('noAgent')
    expect(status({ verification: 'example' })).toBe('unknown')
    // an illustrative record proves nothing, not even that the class is excluded
    expect(status({ verification: 'example', noCoveredAgent: true, preferredRestriction: 'x' })).toBe('unknown')
    expect(pickStatus(guide([record('a', 'lisinopril')]), undefined)).toBe('unknown')
  })
  it('lets an explicit PA outrank a tier that does not confirm the listing', () => {
    expect(status({ tier: 'Not on PDL', preferredRestriction: 'Covered through step therapy', preferredPaRequired: true })).toBe('pa')
  })
  it('keeps the pick’s own PA when the same product is also listed as an alternative', () => {
    expect(status({ preferredRestriction: 'PA required', alternatives: [alt('lisinopril 10 mg')] })).toBe('pa')
  })
})

describe('planRows', () => {
  it('makes a payer in several guides one row, with summed classes, newest date and every document', () => {
    const older = guide([record('a', 'lisinopril'), record('b', 'lisinopril')], { id: 'g1', capturedAt: '2026-10-01' })
    const newer = guide([record('a', 'x', { preferredRestriction: 'PA required' }), record('a', 'y', { classId: 'c2', tier: 'Not on PDL' })], { id: 'g2', capturedAt: '2026-12-05' }, [
      payer('a', { formularyUrl: 'https://example.gov/new.pdf', pbm: 'Prime' }),
    ])
    const rows = planRows([older, newer])
    expect(rows.map((r) => r.payer.id)).toEqual(['a', 'b'])
    expect(rows[0]).toMatchObject({ capturedAt: '2026-12-05', classes: 3, clear: 1, barrier: 1, notCovered: 0, noAgent: 0, unconfirmed: 1 })
    expect(rows[0]!.payer.pbm).toBe('Prime')
    expect(rows[0]!.documents.map((d) => d.url)).toEqual(['https://example.gov/new.pdf', 'https://example.gov/a.pdf'])
    expect(rows[1]!.capturedAt).toBe('2026-10-01')
  })
  it('keeps no agent listed out of the PA count, and counts not covered in it', () => {
    const g = guide([record('a', 'x', { noCoveredAgent: true, preferredRestriction: 'Excluded' }), record('a', 'y', { classId: 'c2', verification: 'example' }), record('a', 'z', { classId: 'c3', tier: 'Not covered' })])
    expect(planRows([g])[0]).toMatchObject({ classes: 3, clear: 0, barrier: 1, notCovered: 1, noAgent: 1, unconfirmed: 1 })
  })
  it('sorts by payer type, then name, and takes no guides', () => {
    const ps = [payer('d', { marketSegment: 'medicare-part-d' }), payer('c', { marketSegment: 'commercial-exchange' }), payer('b'), payer('a')]
    const g = guide(ps.map((p) => record(p.id, 'x')), {}, ps)
    expect(planRows([g]).map((r) => r.payer.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(planRows([])).toEqual([])
  })
})

describe('classViews', () => {
  it('plans agree: one product under different strengths is the same pick', () => {
    const g = guide([record('a', 'Lisinopril'), record('b', 'lisinopril', { preferredAgent: { ...record('b', 'lisinopril').preferredAgent, strength: '20 mg' } })])
    expect(summary(g)).toMatchObject({ kind: 'same', product: 'Lisinopril', picks: 1, clears: [] })
  })
  it('agrees on the pick but one plan has a barrier: never "same"', () => {
    const g = guide([record('a', 'lisinopril', { alternatives: [alt('ramipril')] }), record('b', 'lisinopril', { preferredRestriction: 'PA required', alternatives: [alt('ramipril')] })])
    // A pick behind a barrier beside a clean-looking alternative usually means a class-wide rule
    // (Texas Medicaid statins), so nothing is said to clear every plan.
    expect(summary(g)).toMatchObject({ kind: 'sameBarrier', clearPlans: 1, clears: [] })
  })
  it('plans differ, and a product that is only an alternative on one plan clears both', () => {
    const g = guide([record('a', 'lisinopril'), record('b', 'ramipril', { alternatives: [alt('lisinopril oral solution'), alt('benazepril')] })])
    expect(summary(g)).toMatchObject({ kind: 'differ', picks: 2, noPick: 0, clears: [] }) // a solution is another product
    const h = guide([record('a', 'lisinopril'), record('b', 'ramipril', { alternatives: [alt('lisinopril 5 mg tablet')] })])
    expect(summary(h)).toMatchObject({ kind: 'differ', picks: 2, clears: ['lisinopril'] })
  })
  it('one molecule under two products is not "plans differ"', () => {
    const brand = (inn: string, b: string) => ({ preferredAgent: { ...record('a', inn).preferredAgent, brand: b } })
    const g = guide([record('a', 'Evolocumab', brand('Evolocumab', 'Repatha')), record('b', 'Evolocumab', { ...brand('Evolocumab', 'Repatha SureClick'), preferredRestriction: 'PA required' })])
    expect(summary(g)).toMatchObject({ kind: 'sameDrug', molecule: 'evolocumab', picks: 2, molecules: 1, clearPlans: 1 })
    const h = guide([record('a', 'lisinopril'), record('b', 'ramipril'), record('c', 'Lisinopril oral solution')])
    expect(summary(h)).toMatchObject({ kind: 'differ', picks: 3, molecules: 2 })
  })
  it('a plan with no pick is not a different drug; no picks at all is none', () => {
    const none = { noCoveredAgent: true, preferredRestriction: 'Excluded' }
    const g = guide([record('a', 'x', { alternatives: [alt('y')] }), record('b', 'x', none)])
    expect(summary(g)).toMatchObject({ kind: 'someNone', molecule: 'x', picks: 1, noPick: 1, clears: [] })
    expect(classViews(g)[0]!.plans[1]).toMatchObject({ status: 'noAgent', pick: null, key: null })
    expect(summary(guide([record('a', 'x', none), record('b', 'x', none)])).kind).toBe('none')
  })
})

describe('productsClearingEveryPlan', () => {
  const clears = (...records: FormularyRecord[]) => productsClearingEveryPlan(guide(records), 'c1')
  const a = record('a', 'x', { alternatives: [alt('y')] })
  it('needs a real record from every plan', () => {
    expect(clears(a, record('b', 'y'))).toEqual(['y'])
    expect(clears(a, record('b', 'y'), record('c', 'y', { verification: 'example' }))).toEqual([])
  })
  it('drops a product whose pick, strength or note carries a barrier on one plan', () => {
    expect(clears(a, record('b', 'y', { preferredRestriction: 'PA required' }))).toEqual([])
    expect(clears(a, record('b', 'y', { tier: 'Not on PDL' }))).toEqual([])
    expect(clears(a, record('b', 'y', { paRequired: [barrier('y 80 mg')] }))).toEqual([])
    expect(clears(a, record('b', 'z', { alternatives: [alt('y', 'Preferred, PA required')] }))).toEqual([])
    expect(clears(a, record('b', 'z', { alternatives: [alt('y', 'covered status unconfirmed')] }))).toEqual([])
    expect(clears(a, record('b', 'z', { alternatives: [alt('y', 'Tier 1, no PA or step therapy')] }))).toEqual(['y'])
  })
})

describe('topDrugRows', () => {
  it('drops a name with no catalog entry and a product no guide lists', () => {
    const g = guide([record('a', 'lisinopril'), record('b', 'lisinopril', { preferredRestriction: 'PA required' }), record('c', 'ramipril')])
    expect(topDrugRows([['Lisinopril', 9, 'lisinopril'], ['Zzz', 5, null], ['Other', 4, 'other']], [g])).toEqual([
      { drug: 'Lisinopril', claims: 9, entry: 'lisinopril', clear: 1, conditional: 0, unconfirmed: 1, plans: 3 },
    ])
    expect(scopesFor('', [g])).toEqual([])
  })
})

describe('summaryLine', () => {
  const s = { product: 'X', molecule: 'x', molecules: 1, picks: 1, noPick: 0, clearPlans: 3, conditionalPlans: 0, clears: [] as string[] }
  it('words each summary when the guide holds all of the state’s plans', () => {
    expect(summaryLine({ ...s, kind: 'same' }, 3, true)).toBe('Same pick on every plan: X.')
    expect(summaryLine({ ...s, kind: 'sameBarrier', clearPlans: 2, clears: ['Y'] }, 3, true)).toBe('Every plan picks X, with no barrier on 2 of 3. Clears every plan without PA: Y.')
    expect(summaryLine({ ...s, kind: 'sameDrug', product: null, picks: 2 }, 3, true)).toBe('Every plan picks x; the product or the wording differs (2 listings). No barrier on 3 of 3.')
    expect(summaryLine({ ...s, kind: 'someNone', product: null, noPick: 1, clearPlans: 2 }, 3, true)).toBe('Every plan that names a pick names x. 1 plan names none. No barrier on 2 of 3.')
    expect(summaryLine({ ...s, kind: 'differ', product: null, molecule: null, molecules: 2, picks: 3, noPick: 1 }, 5, true)).toBe('Plans differ: 2 distinct drugs. 1 plan names none.')
    expect(summaryLine({ ...s, kind: 'none', product: null, picks: 0 }, 3, true)).toBe('No plan names a pick in this class.')
  })
  it('names the plans it read, never "every plan", when the state has more', () => {
    const line = (over: object, n = 3) => summaryLine({ ...s, kind: 'same', ...over } as Parameters<typeof summaryLine>[0], n, false)
    expect(line({})).toBe('Same pick on all 3 plans we have read for this condition: X.')
    expect(line({}, 1)).toBe('Same pick on the one plan we have read for this condition: X.')
    expect(line({ kind: 'sameBarrier', clearPlans: 2 })).toBe('All 3 plans we have read for this condition pick X, with no barrier on 2 of 3.')
    expect(line({ kind: 'sameDrug', picks: 2, clears: ['Y'] })).toBe('All 3 plans we have read for this condition pick x; the product or the wording differs (2 listings). No barrier on 3 of 3. Clears all 3 plans we have read for this condition without PA: Y.')
    expect(line({ kind: 'someNone', noPick: 1, clearPlans: 2 })).toBe('Of the 3 plans we have read for this condition: each that names a pick names x. 1 plan names none. No barrier on 2 of 3.')
    expect(line({ kind: 'differ', molecules: 2, picks: 2 })).toBe('Of the 3 plans we have read for this condition: picks differ, 2 distinct drugs.')
    expect(line({ kind: 'none', picks: 0 })).toBe('Of the 3 plans we have read for this condition: none names a pick in this class.')
  })
})

describe('selectStates', () => {
  const all = ['CO', 'MA', 'MD']
  it('builds every state without a filter, and always under npm test', () => {
    expect(selectStates(all, {})).toEqual(all)
    expect(selectStates(all, { TEST_STATES: '' })).toEqual(all)
    expect(selectStates(all, { TEST_STATES: 'CO', npm_lifecycle_event: 'test' })).toEqual(all)
  })
  it('narrows to the named states and fails on one it does not know', () => {
    expect(selectStates(all, { TEST_STATES: 'md, co' })).toEqual(['CO', 'MD'])
    for (const TEST_STATES of ['ZZ', 'CO,ZZ', ','])
      expect(() => selectStates(all, { TEST_STATES }), TEST_STATES).toThrow(/TEST_STATES/)
  })
})

const builtStates = selectStates(stateOptions.map((s) => s.code))
const allStates = builtStates.length === stateOptions.length

it(`builds every state from the real data without an unsafe line${allStates ? '' : ` [TEST_STATES: ${builtStates.join(',')}]`}`, { timeout: 120_000 }, async () => {
  const top = topFile.states as unknown as Record<string, [string, number, string | null][]>
  expect(stateOptions.length).toBeGreaterThanOrEqual(30)
  let subsets = 0
  let built = 0
  for (const code of builtStates) {
    built++
    const guides = await Promise.all(guideOptions.filter((g) => g.stateCode === code).map((g) => loadGuideView(g.id)))
    const rows = planRows(guides)
    expect(rows.length, code).toBeGreaterThan(0)
    expect(new Set(rows.map((r) => r.payer.id)).size).toBe(rows.length)
    for (const r of rows) {
      expect(r.payer.name, code).toBeTruthy()
      expect(r.documents[0]?.url, `${code} ${r.payer.id}`).toMatch(/^https?:\/\//)
      expect(r.clear + r.conditional + r.barrier + r.noAgent + r.unconfirmed).toBe(r.classes)
    }
    const statePlans = rows.map((r) => r.payer.id).sort()
    for (const g of guides) {
      const complete = missingPlans(g, rows).length === 0
      if (!complete) subsets++
      expect(complete, g.id).toBe(JSON.stringify(g.payers.map((p) => p.id).sort()) === JSON.stringify(statePlans))
      for (const v of classViews(g)) {
        const at = `${v.guideId}/${v.classId}`
        const line = summaryLine(v.summary, v.plans.length, complete)
        if (/every plan/i.test(line)) expect(g.payers.map((p) => p.id).sort(), `${at}: ${line}`).toEqual(statePlans)
        if (!complete) expect(line, at).toMatch(/we have read for this condition/)
        expect(v.plans.length, at).toBe(g.payers.length)
        if (v.summary.kind === 'same') expect(v.plans.every((p) => p.status === 'clear'), at).toBe(true)
        for (const p of v.plans) if (p.pick) expect(p.molecule, `${at} ${p.pick}`).toBeTruthy()
        if (v.summary.kind === 'differ') expect(v.summary.molecules, at).toBeGreaterThan(1)
        if (v.summary.clears.length) expect(v.plans.every((p) => p.status !== 'unknown' && p.status !== 'noAgent'), at).toBe(true)
      }
    }
    // The same counts Across states shows, which starts from the catalog's scopes rather than this state's records.
    for (const r of topDrugRows(top[code] ?? [], guides)) {
      const scopes = new Set(
        (catalog as Record<string, string[]>)[r.entry]!.flatMap((s) => {
          const [gid, cid] = s.split('/')
          const here = findGuideId(code, guideOptions.find((g) => g.id === gid)!.topicId)
          return here ? [`${here}/${cid}`] : []
        }),
      )
      const map = buildMedMap(r.entry, [...scopes], guides)
      expect([r.clear, r.plans], `${code} ${r.entry}`).toEqual([map.totals.preferred + map.totals.alternative + map.totals.conditional, map.plans])
    }
  }
  // guides that hold fewer plans than their state do exist, so the rule above was exercised
  // one state may hold every plan in each of its guides
  if (allStates) expect(subsets).toBeGreaterThan(0)
  expect(built).toBe(runnerEnv.TEST_STATES ? builtStates.length : stateOptions.length)
})

describe('a pick that needs sign-off for some patients only', () => {
  const byState = async (code: string) => Promise.all(guideOptions.filter((g) => g.stateCode === code).map((g) => loadGuideView(g.id)))

  it('gets its own status, keeps the other listings and is named beside the count', () => {
    const g = guide([
      record('a', 'omeprazole', { preferredRestriction: 'Age 1 and older. Covered only from age 1; the label starts at age 1 month.', preferredPaConditional: true, preferredPaRequired: false, alternatives: [alt('pantoprazole', 'Preferred, no PA')] }),
      record('b', 'omeprazole', { alternatives: [alt('pantoprazole', 'Preferred, no PA')] }),
      record('c', 'omeprazole', { preferredRestriction: 'PA required', alternatives: [] }),
    ])
    const [view] = classViews(g)
    expect(view!.plans.map((p) => p.status)).toEqual(['conditional', 'clear', 'pa'])
    expect(view!.summary).toMatchObject({ kind: 'sameBarrier', clearPlans: 2, conditionalPlans: 1 })
    expect(summaryLine(view!.summary, 3, true)).toBe('Every plan picks omeprazole, with no barrier on 2 of 3, sign-off for some patients on 1.')
    expect(planRows([g]).map((r) => [r.clear, r.conditional, r.barrier])).toEqual([[0, 1, 0], [1, 0, 0], [0, 0, 1]])
    const two = guide(g.records.filter((r) => r.payerId !== 'c'))
    expect(productsClearingEveryPlan(two, 'c1')).toEqual(['pantoprazole'])
    // A PA condition may be the class's own rule, so it still holds the other listings back.
    const classRule = 'PA required for members under 18 (all agents)'
    const held = guide([record('a', 'zolpidem', { preferredRestriction: classRule, preferredPaConditional: true, preferredPaRequired: false, alternatives: [alt('ramelteon', 'Preferred, no PA')] })])
    expect(pickStatus(held, held.getRecord('a', 'c1'))).toBe('conditional')
    expect(productsClearingEveryPlan(held, 'c1')).toEqual([])
  })

  it('counts the Florida omeprazole line as no barrier and says the condition', async () => {
    const [row] = topDrugRows([['Omeprazole', 1, 'Omeprazole (delayed-release capsule)']], await byState('FL'))
    expect(row!.clear).toBe(row!.plans)
    expect(row!.conditional).toBe(1)
    expect(someNeedSignOff(row!.conditional)).toBe(', sign-off for some patients on 1')
  })
})
