import { describe, it, expect } from 'vitest'
import type { ClassMeta, FormularyRecord, PaItem, PayerMeta } from '../types/formulary'
import rulesJson from '../data/pa-state-rules.json'
import { HAS_DURATION } from './paRulesCopy'
import { clockFor, letterLawLines, paRules, sameStateRules, stateProgramLaw, stepLawFor, stepLawSentence, type PaStateRulesFile } from './paRules'
import { buildPaRequest, emptyPaRequest } from './paRequest'
import { buildPrescriberAppeal } from './appealLetter'

const real = rulesJson as unknown as PaStateRulesFile
const SEGMENTS: PayerMeta['marketSegment'][] = ['medicaid-ffs', 'medicaid-mco', 'commercial-exchange', 'commercial-employer', 'medicare-part-d']

const step = (over: Record<string, unknown> = {}) => ({
  hasLaw: true,
  citation: 'Test Code § 1',
  url: 'https://law.example.gov/1',
  appliesTo: 'Insurers and HMOs',
  exceptionGrounds: ['required drug contraindicated', 'patient stable on current drug'],
  standardDeadline: '72 hours',
  urgentDeadline: '24 hours (exigent circumstances)',
  deemedApproved: true,
  quote: 'shall grant within 72 hours',
  verified: true,
  ...over,
})
const pa = (over: Record<string, unknown> = {}) => ({
  standardDeadline: '2 business days',
  urgentDeadline: '24 hours',
  citation: 'Test Code § 2',
  url: 'https://law.example.gov/2',
  verified: true,
  ...over,
})
const file = (stepTherapy: object, paDecision: object): PaStateRulesFile => ({
  meta: real.meta,
  states: { ZZ: { code: 'ZZ', name: 'Testland', stepTherapy, paDecision } as PaStateRulesFile['states'][string] },
})

describe('paRules decision clock', () => {
  it('gives every Medicaid plan the federal 24-hour rule, whatever the state says', () => {
    for (const seg of ['medicaid-ffs', 'medicaid-mco'] as const) {
      const r = paRules(file(step(), pa()), 'ZZ', seg)
      expect(r.clock?.source).toBe('medicaid')
      expect(r.clock?.standardDeadline).toBe('24 hours')
      expect(r.clock?.citation).toBe('42 U.S.C. § 1396r-8(d)(5)')
      expect(r.stepLaw).toBeUndefined()
    }
  })

  it('gives Part D the federal 72/24-hour rule and no state law', () => {
    const r = paRules(file(step(), pa()), 'ZZ', 'medicare-part-d')
    expect(r.clock).toMatchObject({ source: 'partD', standardDeadline: '72 hours', urgentDeadline: '24 hours' })
    expect(r.stepLaw).toBeUndefined()
  })

  it('uses a verified state clock for exchange plans, with the Marketplace exception rule beside it', () => {
    expect(paRules(file(step(), pa()), 'ZZ', 'commercial-exchange').clock).toMatchObject({ source: 'state', citation: 'Test Code § 2', erisaCaveat: false })
    const none = paRules(file(step(), pa({ verified: false })), 'ZZ', 'commercial-exchange')
    expect(none.clock).toBeUndefined()
    expect(none.exceptionClock).toMatchObject({ source: 'marketplace', citation: '45 CFR § 156.122(c)' })
  })

  it('uses a verified state clock for employer plans with the ERISA caveat, else nothing', () => {
    expect(paRules(file(step(), pa()), 'ZZ', 'commercial-employer').clock).toMatchObject({ source: 'state', label: 'Testland law', erisaCaveat: true })
    expect(paRules(file(step(), pa({ verified: false })), 'ZZ', 'commercial-employer').clock).toBeUndefined()
    expect(paRules(file(step(), pa()), 'XX', 'commercial-employer').clock).toBeUndefined()
  })

  it('treats deadline text that records an absence as no clock', () => {
    const none = pa({ standardDeadline: 'No drug-specific PA decision clock found in Ch. 1369' })
    expect(paRules(file(step(), none), 'ZZ', 'commercial-employer').clock).toBeUndefined()
    const unread = pa({ urgentDeadline: 'expedited reviews addressed in 58-50-61(e); figure not read' })
    expect(paRules(file(step(), unread), 'ZZ', 'commercial-employer').clock?.urgentDeadline).toBeUndefined()
    // "no later than" is a clock, not an absence.
    expect(paRules(file(step(), pa({ standardDeadline: 'no later than two business days' })), 'ZZ', 'commercial-employer').clock?.standardDeadline).toBe('no later than two business days')
  })

  it('returns nothing for an unknown segment', () => {
    expect(paRules(file(step(), pa()), 'ZZ', 'tricare')).toEqual({})
  })
})

describe('paRules step-therapy law', () => {
  it('returns a verified law for commercial plans only', () => {
    const law = paRules(file(step(), pa()), 'ZZ', 'commercial-employer').stepLaw
    expect(law).toMatchObject({ citation: 'Test Code § 1', ban: false, standardDeadline: '72 hours', deemedApproved: true, erisaCaveat: true })
    expect(law?.grounds).toEqual(['required drug contraindicated', 'patient stable on current drug'])
    expect(paRules(file(step(), pa()), 'ZZ', 'commercial-exchange').stepLaw?.erisaCaveat).toBe(false)
  })

  it('ignores an unverified entry and a state with no law', () => {
    expect(paRules(file(step({ verified: false }), pa()), 'ZZ', 'commercial-employer').stepLaw).toBeUndefined()
    expect(paRules(file(step({ hasLaw: false }), pa()), 'ZZ', 'commercial-employer').stepLaw).toBeUndefined()
    expect(paRules(file(step({ hasLaw: null }), pa()), 'ZZ', 'commercial-employer').stepLaw).toBeUndefined()
  })

  it('never says deemed approved unless the entry does', () => {
    for (const deemedApproved of [false, null, undefined]) {
      expect(paRules(file(step({ deemedApproved }), pa()), 'ZZ', 'commercial-employer').stepLaw?.deemedApproved).toBe(false)
    }
  })

  it('keeps a group-only law off exchange plans', () => {
    const group = step({ groupOnly: true })
    expect(paRules(file(group, pa()), 'ZZ', 'commercial-exchange').stepLaw).toBeUndefined()
    expect(paRules(file(group, pa()), 'ZZ', 'commercial-employer').stepLaw).toBeDefined()
    // The word "group" in the scope text is not the flag (Louisiana's "Office of Group Benefits").
    const both = step({ appliesTo: 'plans including the Office of Group Benefits and group plans' })
    expect(paRules(file(both, pa()), 'ZZ', 'commercial-exchange').stepLaw).toBeDefined()
    for (const code of ['LA', 'MS']) expect(paRules(real, code, 'commercial-exchange').stepLaw, code).toBeDefined()
    for (const code of ['AR', 'NM']) {
      expect(paRules(real, code, 'commercial-exchange').stepLaw, code).toBeUndefined()
      expect(paRules(real, code, 'commercial-employer').stepLaw, code).toBeDefined()
    }
    // A scope text that says group and never individual must carry the flag or be read again.
    for (const [code, st] of Object.entries(real.states)) {
      const s = st.stepTherapy as { verified?: boolean; hasLaw?: boolean; appliesTo?: string | null; groupOnly?: boolean | null }
      if (s?.verified && s.hasLaw && /\bgroup (?:health )?(?:benefit |insurance )?(?:plans?|policies)\b/i.test(s.appliesTo ?? '') && !/individual/i.test(s.appliesTo ?? '') && !['MS'].includes(code)) {
        expect(s.groupOnly, code).toBe(true)
      }
    }
  })

  it('reads a ban as a ban: the statute quoted, no grounds or deadline', () => {
    const ban = step({ exceptionGrounds: ['NOT AN EXCEPTION STATUTE: step therapy requirements are prohibited outright', 'other'], quote: 'No plan shall impose step therapy requirements.' })
    const law = paRules(file(ban, pa()), 'ZZ', 'commercial-employer').stepLaw!
    expect(law).toMatchObject({ ban: true, grounds: [], standardDeadline: undefined, deemedApproved: false })
    expect(stepLawSentence(law, false)).toBe('If this plan is subject to Test Code § 1, it may not require step therapy ("No plan shall impose step therapy requirements"). Please review this request without a step requirement.')
  })

  it('is shown for step barriers only', () => {
    const r = paRules(file(step(), pa()), 'ZZ', 'commercial-employer')
    expect(stepLawFor(r, { outcome: 'step' } as PaItem)).toBeDefined()
    expect(stepLawFor(r, { outcome: 'pa' } as PaItem)).toBeUndefined()
    expect(stepLawFor(null, { outcome: 'step' } as PaItem)).toBeUndefined()
  })
})

describe('paRules: review findings on PR #49', () => {
  it('reads "not more than" as a clock (Iowa), like "no later than"', () => {
    const r = paRules(real, 'IA', 'commercial-employer')
    expect(r.clock).toMatchObject({ source: 'state', standardDeadline: expect.stringMatching(/^Not more than 5 calendar days/) })
    expect(r.clock?.urgentDeadline).toMatch(/^Not more than 72 hours/)
    expect(paRules(real, 'IA', 'commercial-exchange').clock?.source).toBe('state')
    expect(paRules(file(step(), pa({ standardDeadline: 'Not read' })), 'ZZ', 'commercial-employer').clock).toBeUndefined()
  })

  it('leaves out a law before its effective date and names the renewal condition after it (Alaska)', () => {
    for (const seg of ['commercial-employer', 'commercial-exchange'] as const) {
      const before = paRules(real, 'AK', seg, '2026-12-31')
      expect(before.stepLaw).toBeUndefined()
      expect(before.clock?.source === 'state').toBe(false)
      const after = paRules(real, 'AK', seg, '2027-01-01')
      expect(after.stepLaw?.condition).toBe('Applies to plans issued or renewed on or after 2027-01-01.')
      expect(after.clock).toMatchObject({ source: 'state', condition: 'Applies to plans issued or renewed on or after 2027-01-01.' })
    }
    const item = { outcome: 'step' } as PaItem
    expect(letterLawLines(paRules(real, 'AK', 'commercial-employer', '2026-12-31'), item, false, 'request')).toEqual([])
  })

  it('gates every entry that carries an effective date', () => {
    const f = file(step({ effectiveFrom: '2030-01-01' }), pa({ effectiveFrom: '2030-01-01' }))
    expect(paRules(f, 'ZZ', 'commercial-employer', '2029-12-31')).toEqual({ clock: undefined, stepLaw: undefined })
    expect(paRules(f, 'ZZ', 'commercial-employer', '2030-01-01').clock).toBeDefined()
  })

  it('exchange plans: the federal exception clock for a not-covered drug, the state clock for anything else', () => {
    const none = paRules(file(step(), pa({ verified: false })), 'ZZ', 'commercial-exchange')
    expect(none.clock).toBeUndefined()
    expect(none.exceptionClock).toMatchObject({ source: 'marketplace', exceptionOnly: true })
    expect(clockFor(none, { outcome: 'nonformulary' } as PaItem)?.citation).toBe('45 CFR § 156.122(c)')
    expect(clockFor(none, { outcome: 'pa' } as PaItem)).toBeUndefined()
    expect(clockFor(none, { outcome: 'step' } as PaItem)).toBeUndefined()
    const state = paRules(file(step(), pa()), 'ZZ', 'commercial-exchange')
    expect(clockFor(state, { outcome: 'pa' } as PaItem)?.source).toBe('state')
    // Ohio's 10-day PA deadline does not displace the 72-hour federal rule for a not-covered drug.
    const oh = paRules(real, 'OH', 'commercial-exchange')
    expect(clockFor(oh, { outcome: 'pa' } as PaItem)?.standardDeadline).toMatch(/10 calendar days/)
    expect(clockFor(oh, { outcome: 'nonformulary' } as PaItem)).toMatchObject({ source: 'marketplace', standardDeadline: '72 hours' })
    // Employer plans have no federal exception clock.
    const emp = paRules(real, 'OH', 'commercial-employer')
    expect(emp.exceptionClock).toBeUndefined()
    expect(clockFor(emp, { outcome: 'nonformulary' } as PaItem)?.source).toBe('state')
    expect(clockFor(paRules(real, 'VA', 'medicaid-mco'), { outcome: 'pa' } as PaItem)?.source).toBe('medicaid')
  })

  it('a general review deadline that does not name drugs says so (North Carolina)', () => {
    const general = ['NC', 'NV', 'NY', 'RI', 'SD']
    for (const code of general) {
      expect(paRules(real, code, 'commercial-employer').clock?.condition, code).toMatch(/general prior authorization deadline; the statute does not name prescription drugs/)
    }
    expect(paRules(real, 'IL', 'commercial-employer').clock?.condition).toBeUndefined()
    // Their statutes' definitions include drugs, so no doubt is shown; Kentucky's missed deadline grants.
    for (const code of ['GA', 'KY', 'LA', 'MO', 'WV']) {
      expect(paRules(real, code, 'commercial-employer').clock?.condition ?? '', code).not.toMatch(/does not name prescription drugs/)
    }
    expect(paRules(real, 'KY', 'commercial-employer').clock?.deemedGranted).toBe(true)
    expect(paRules(real, 'KY', 'commercial-employer').clock?.condition).toMatch(/beyond the insurer's control/)
    // The research note and the flag agree: no verified entry admits doubt about drugs without the flag.
    for (const [code, st] of Object.entries(real.states)) {
      const p = st.paDecision as { verified?: boolean; appliesTo?: string | null; drugScope?: string | null }
      if (p?.verified && /does not mention drugs|not confirmed|not separately|does not single out drugs|no (?:separate )?drug-specific (?:PA )?clock (?:found|was)/i.test(p.appliesTo ?? '')) {
        expect(p.drugScope, code).toBe('general')
      }
    }
  })

  it('a law for one disease, or one that only bars repeating a step, is not shown as an exception process', () => {
    for (const code of ['ND', 'MT', 'WY']) {
      const r = paRules(real, code, 'commercial-employer')
      expect(stepLawFor(r, { outcome: 'step' } as PaItem), code).toBeUndefined()
      expect(letterLawLines(r, { outcome: 'step' } as PaItem, false, 'request'), code).toEqual([])
    }
    expect(paRules(real, 'ND', 'commercial-employer').stepLaw).toBeUndefined()
    // Montana and Wyoming only bar repeating a step: shown once the worksheet records a trial.
    for (const code of ['MT', 'WY']) {
      const r = paRules(real, code, 'commercial-employer')
      const law = stepLawFor(r, { outcome: 'step' } as PaItem, true)
      expect(law, code).toMatchObject({ noRepeat: true, grounds: [], deemedApproved: false })
      expect(law?.quote, code).toMatch(/repeat a step therapy protocol/)
      expect(stepLawFor(r, { outcome: 'pa' } as PaItem, true), code).toBeUndefined()
    }
    for (const [code, st] of Object.entries(real.states)) {
      const law = paRules(real, code, 'commercial-employer', '2030-01-01').stepLaw
      if (!law || law.ban || law.noRepeat) continue
      expect(`${law.citation} ${law.grounds.join(' ')}`, code).not.toMatch(/metastatic cancer only|not an exception process|not a full exception/i)
      expect((st.stepTherapy as { appliesTo?: string }).appliesTo ?? '', code).not.toMatch(/not a full exception process|covers only/i)
    }
  })

  it('cites a no-repeat rule in the letter only once a trial is recorded', () => {
    for (const code of ['MT', 'WY']) {
      const r = paRules(real, code, 'commercial-employer')
      for (const letter of ['request', 'appeal'] as const) {
        const lines = letterLawLines(r, { outcome: 'step' } as PaItem, false, letter, true)
        expect(lines, code).toHaveLength(1)
        expect(lines[0], code).toMatch(/may not require this patient to repeat a step already tried/)
      }
    }
  })

  it('names the plans a law leaves out (New Mexico small group)', () => {
    expect(paRules(real, 'NM', 'commercial-employer').stepLaw?.condition).toBe('Applies to group plans other than small group.')
  })

  it('shows a deadline only when the text states a length of time', () => {
    expect(paRules(real, 'FL', 'commercial-employer').stepLaw?.standardDeadline).toBeUndefined()
    expect(paRules(real, 'ME', 'commercial-employer').clock?.urgentDeadline).toBeUndefined()
    expect(paRules(real, 'NV', 'commercial-employer').clock?.urgentDeadline).toBeUndefined()
    expect(paRules(real, 'WI', 'commercial-employer').stepLaw?.urgentDeadline).toMatch(/end of the next business day/)
    expect(paRules(real, 'AK', 'commercial-employer', '2027-01-01').stepLaw?.standardDeadline).toMatch(/^72 hours/)
    for (const code of Object.keys(real.states)) {
      const r = paRules(real, code, 'commercial-employer', '2030-01-01')
      for (const t of [r.clock?.standardDeadline, r.clock?.urgentDeadline, r.stepLaw?.standardDeadline, r.stepLaw?.urgentDeadline]) {
        if (t) expect(t, code).toMatch(HAS_DURATION)
        if (t) expect(t, code).not.toMatch(/^['"(]|handled under|set by specific|where applicable|not read/i)
      }
    }
  })

  it('says when the Part D exception clock starts', () => {
    expect(paRules(real, 'NY', 'medicare-part-d').clock?.startsNote).toMatch(/starts when the plan receives the prescriber’s supporting statement/)
  })

  it('Massachusetts: the standard-form rule with its deemed-granted protection, not the general review rule', () => {
    const c = paRules(real, 'MA', 'commercial-employer').clock
    expect(c).toMatchObject({ source: 'state', citation: 'M.G.L. c. 176O, § 25(b)', deemedGranted: true })
    expect(c?.standardDeadline).toMatch(/2 business days after the plan receives a completed request on the Massachusetts standard prior authorization form/)
    expect(c?.urgentDeadline).toBeUndefined()
  })

  it('Maryland: no admission deadlines shown as an urgent drug deadline', () => {
    const c = paRules(real, 'MD', 'commercial-employer').clock
    expect(c?.source).toBe('state')
    expect(c?.urgentDeadline).toBeUndefined()
  })

  it('never shows an urgent deadline that is about admissions, stays or visits', () => {
    for (const [code] of Object.entries(real.states)) {
      const u = paRules(real, code, 'commercial-employer', '2030-01-01').clock?.urgentDeadline ?? ''
      expect(u, code).not.toMatch(/inpatient|admission|extended[- ]stay|additional[- ]visit|concurrent review/i)
    }
  })
})

describe('letterLawLines', () => {
  const r = (seg: PayerMeta['marketSegment'], s = step()) => paRules(file(s, pa()), 'ZZ', seg)
  const stepItem = { outcome: 'step' } as PaItem
  const paItem = { outcome: 'pa' } as PaItem

  it('asks for a decision within the statute’s own deadline, conditional on plan type', () => {
    expect(letterLawLines(r('commercial-employer'), stepItem, false, 'request')).toEqual([
      'If this plan is subject to Test Code § 1, please decide this step-therapy exception within the time that law sets (72 hours).',
    ])
    expect(letterLawLines(r('commercial-employer'), stepItem, true, 'appeal')[0]).toMatch(/\(24 hours \(exigent circumstances\); standard: 72 hours\)/)
    expect(letterLawLines(r('commercial-employer', step({ standardDeadline: null })), stepItem, false, 'request')[0]).not.toMatch(/within/)
  })

  it('cites the Medicaid 24-hour rule in a Medicaid request, not in an appeal', () => {
    expect(letterLawLines(r('medicaid-mco'), stepItem, false, 'request')).toEqual([
      'Federal Medicaid law requires a response to a prior authorization request within 24 hours (42 U.S.C. § 1396r-8(d)(5)).',
    ])
    expect(letterLawLines(r('medicaid-mco'), paItem, false, 'appeal')).toEqual([])
  })

  it('adds nothing when no rule applies', () => {
    expect(letterLawLines(r('commercial-employer'), paItem, false, 'request')).toEqual([])
    expect(letterLawLines(r('medicare-part-d'), stepItem, false, 'request')).toEqual([])
    expect(letterLawLines(null, stepItem, false, 'request')).toEqual([])
  })
})

describe('pa-state-rules.json, every state and segment', () => {
  const record = {
    payerId: 'p', classId: 'sglt2',
    preferredAgent: { inn: 'empagliflozin', brand: 'Jardiance', genericAvailable: false },
    alternatives: [], paRequired: [], boglActive: false, boglNote: null, verification: 'verified', verificationNote: '', sourceIds: ['x'], lastReviewed: '2026-12-22',
  } as unknown as FormularyRecord
  const drugClass = { id: 'sglt2', name: 'SGLT2 inhibitor' } as ClassMeta
  const payer = (marketSegment: PayerMeta['marketSegment']): PayerMeta =>
    ({ id: 'p', name: 'Plan', shortName: 'Plan', productName: 'Plan PDL', marketSegment, formularyId: 'PDL-1', formularyUrl: 'https://example.com', sourceIds: ['x'] }) as PayerMeta

  it('shows only verified state entries, and their own deadline text', () => {
    for (const [code, st] of Object.entries(real.states)) {
      for (const seg of SEGMENTS) {
        const r = paRules(real, code, seg)
        if (r.clock?.source === 'state') {
          expect(st.paDecision.verified, `${code} paDecision`).toBe(true)
          expect(r.clock.citation).toBe(st.paDecision.citation)
          expect(st.paDecision.standardDeadline).toBe(r.clock.standardDeadline)
        }
        if (r.stepLaw) {
          expect(st.stepTherapy.verified, `${code} stepTherapy`).toBe(true)
          expect(st.stepTherapy.hasLaw).toBe(true)
          expect(r.stepLaw.citation).toBe(st.stepTherapy.citation)
          if (r.stepLaw.standardDeadline) expect(r.stepLaw.standardDeadline).toBe(st.stepTherapy.standardDeadline)
          if (r.stepLaw.deemedApproved) expect(st.stepTherapy.deemedApproved).toBe(true)
        }
      }
    }
  })

  it('never puts an unverified citation in a request or appeal letter', () => {
    const item: PaItem = { drug: 'Steglatro', sourceIds: ['x'], outcome: 'step', reason: 'Step therapy required' }
    for (const [code, st] of Object.entries(real.states)) {
      const verified = new Set([st.stepTherapy.verified && st.stepTherapy.citation, st.paDecision.verified && st.paDecision.citation].filter(Boolean))
      const unverified = [
        !st.stepTherapy.verified && st.stepTherapy.citation,
        !st.paDecision.verified && st.paDecision.citation,
      ].filter((c): c is string => typeof c === 'string' && !verified.has(c))
      for (const seg of SEGMENTS) {
        const rules = paRules(real, code, seg)
        const input = emptyPaRequest(record, item)
        const letters = [
          buildPaRequest(record, item, payer(seg), drugClass, input, {}, undefined, '[Date]', rules),
          buildPrescriberAppeal(item, payer(seg), input, undefined, '[Date]', rules),
        ]
        for (const text of letters) for (const c of unverified) expect(text, `${code} ${seg}`).not.toContain(c)
      }
    }
  })

  it('cites a verified state law in a commercial step letter and nothing new where there is none', () => {
    const item: PaItem = { drug: 'Steglatro', sourceIds: ['x'], outcome: 'step', reason: 'Step therapy required' }
    const input = emptyPaRequest(record, item)
    const letter = (code: string, seg: PayerMeta['marketSegment']) =>
      buildPaRequest(record, item, payer(seg), drugClass, input, {}, undefined, '[Date]', paRules(real, code, seg))
    expect(letter('VA', 'commercial-employer')).toMatch(/If this plan is subject to Va\. Code § 38\.2-3407\.9:05, please decide this step-therapy exception within the time that law sets \(72 hours of receipt/)
    // Alabama has no verified step-therapy law: the letter reads as it did before this feature.
    expect(letter('AL', 'commercial-employer')).toBe(buildPaRequest(record, item, payer('commercial-employer'), drugClass, input))
    expect(letter('AL', 'medicaid-ffs')).toMatch(/within 24 hours \(42 U\.S\.C\. § 1396r-8\(d\)\(5\)\)/)
  })
})

describe('stateProgramLaw', () => {
  it('says who every verified gold-card law applies to', () => {
    const laws = Object.keys(real.states).flatMap((code) => {
      const { goldCard } = stateProgramLaw(real, code)
      return goldCard?.hasLaw ? [{ code, appliesTo: goldCard.appliesTo }] : []
    })
    expect(laws.length).toBeGreaterThanOrEqual(10)
    expect(laws.filter((l) => !l.appliesTo).map((l) => l.code)).toEqual([])
  })
  const withPrograms = (goldCard: object, uniformPaForm: object = {}) => {
    const f = file(step(), pa())
    Object.assign(f.states.ZZ!, { goldCard, uniformPaForm })
    return f
  }
  const gold = (over: object = {}) => ({ hasLaw: true, citation: 'Test Code § 3', url: 'https://law.example.gov/3', threshold: '90% (percentage not legible in the text)', coversDrugs: false, verified: true, ...over })
  const form = (over: object = {}) => ({ hasLaw: true, citation: 'Test Code § 4', formName: 'Form 1', formUrl: null, verified: true, ...over })

  it('reads verified entries, without the researcher’s asides', () => {
    const r = stateProgramLaw(withPrograms(gold(), form()), 'ZZ', '2026-12-22')
    expect(r.goldCard).toMatchObject({ hasLaw: true, citation: 'Test Code § 3', threshold: '90%', coversDrugs: false, notUntil: undefined })
    expect(r.uniformForm).toMatchObject({ citation: 'Test Code § 4', formName: 'Form 1', formUrl: undefined })
  })
  it('says nothing for an unverified, uncited or missing entry, and never infers "no law"', () => {
    expect(stateProgramLaw(withPrograms(gold({ verified: false }), form({ verified: false })), 'ZZ')).toEqual({})
    expect(stateProgramLaw(withPrograms(gold({ citation: null }), form({ citation: null })), 'ZZ')).toEqual({})
    expect(stateProgramLaw(file(step(), pa()), 'ZZ')).toEqual({})
    expect(stateProgramLaw(real, 'XX')).toEqual({})
  })
  it('reports a cited, verified absence, and an unknown drug scope as unknown', () => {
    expect(stateProgramLaw(withPrograms(gold({ hasLaw: false, coversDrugs: undefined })), 'ZZ').goldCard).toMatchObject({ hasLaw: false, coversDrugs: null })
  })
  it('drops only the aside from a citation, keeping the rest of its parenthetical', () => {
    const at = (citation: string) => stateProgramLaw(withPrograms(gold({ citation })), 'ZZ', '2026-12-22').goldCard
    expect(at('Test Code § 3 (eff. 2028-01-01; 2026 Acts ch. 1 referenced in search results)')).toMatchObject({ citation: 'Test Code § 3 (eff. 2028-01-01)', notUntil: '2028-01-01' })
    expect(at('Test Code § 3 (page not opened)')?.citation).toBe('Test Code § 3')
    expect(at('Test Code § 3(b) (Act 5 of 2025)')?.citation).toBe('Test Code § 3(b) (Act 5 of 2025)')
  })
  it('flags a law that is not in force yet', () => {
    const f = withPrograms(gold({ citation: 'Test Code § 3 (eff. 2028-01-01)' }))
    expect(stateProgramLaw(f, 'ZZ', '2026-12-22').goldCard?.notUntil).toBe('2028-01-01')
    expect(stateProgramLaw(f, 'ZZ', '2028-01-01').goldCard?.notUntil).toBeUndefined()
    expect(stateProgramLaw(real, 'KY', '2026-12-22').goldCard?.notUntil).toBe('2028-01-01')
  })
  it('gives every verified entry in the real file a citation, and no research note', () => {
    const all = Object.keys(real.states).map((c) => stateProgramLaw(real, c, '2026-12-22'))
    expect(all.filter((r) => r.goldCard).length).toBe(10)
    expect(all.filter((r) => r.uniformForm).length).toBe(6)
    for (const r of all) {
      const { url: _g, ...gold } = r.goldCard ?? {}
      const { url: _f, formUrl: _u, ...form } = r.uniformForm ?? {}
      for (const text of [...Object.values(gold), ...Object.values(form)].filter((v): v is string => typeof v === 'string'))
        expect(text).not.toMatch(/search results|not (?:legible|opened|read|checked)|to me|\bI |could not/i)
    }
  })
})

describe('sameStateRules', () => {
  it('ignores only the employer-plan caveat', () => {
    const both = (f: PaStateRulesFile) => sameStateRules(paRules(f, 'ZZ', 'commercial-exchange'), paRules(f, 'ZZ', 'commercial-employer'))
    expect(both(file(step(), pa()))).toBe(true)
    expect(both(file(step({ groupOnly: true }), pa()))).toBe(false)
  })
})
