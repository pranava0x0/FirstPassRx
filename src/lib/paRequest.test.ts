import { describe, it, expect } from 'vitest'
import type { ClassMeta, Formulary, FormularyRecord, PaItem, PayerMeta } from '../types/formulary'
import { alternativeBarrier, alternativeRequest, alternativeConditional, alternativeNeedsReview, classWideRule, preferredNeedsPa, preferredPaItem, conditionalPaItem, preferredOutcome, buildPaRequest, buildFaxCover, buildPeerToPeer, emptyPaRequest, EMPTY_PRESCRIBER, paChecklist, paWarnings, preferredAlternatives, submissionLine, withKind, type StepOutcome } from './paRequest'
import { ICD10_BY_CLASS, ICD10_RELEASE, icd10For } from './icd10'
import data from '../data/formulary.json'
import rulesFile from '../data/pa-state-rules.json'
import { paRules, type PaStateRulesFile } from './paRules'

const record: FormularyRecord = {
  payerId: 'p',
  classId: 'sglt2',
  preferredAgent: { inn: 'empagliflozin', brand: 'Jardiance', genericAvailable: false },
  alternatives: [
    { drug: 'Farxiga', note: 'Preferred · no PA', sourceIds: ['x'] },
    { drug: 'jardiance', note: 'preferred', sourceIds: ['x'] },
    { drug: 'Steglatro', note: 'preferred', sourceIds: ['x'] },
    { drug: 'Invokana', note: 'Tier 3', sourceIds: ['x'] },
    { drug: 'Inpefa', note: 'Non-preferred, covered', sourceIds: ['x'] },
    { drug: 'Brenzavvy', sourceIds: ['x'] },
  ],
  boglActive: false,
  boglNote: null,
  paRequired: [],
  stepTherapy: 'Metformin trial first.',
  verification: 'verified',
  verificationNote: 'test',
  sourceIds: ['x'],
  coverageSourceIds: ['x'],
  restrictionSourceIds: ['x'],
  lastReviewed: '2026-10-21',
} as unknown as FormularyRecord

const item: PaItem = { drug: 'Steglatro', sourceIds: ['x'], outcome: 'step', reason: 'Step therapy required' }
const payer = (segment: PayerMeta['marketSegment']): PayerMeta => ({
  id: 'p',
  name: 'Plan',
  shortName: 'Plan',
  productName: 'Plan PDL',
  marketSegment: segment,
  formularyId: 'PDL-1',
  formularyUrl: 'https://example.com',
  sourceIds: ['x'],
})
const drugClass = { id: 'sglt2', name: 'SGLT2 inhibitor' } as ClassMeta

describe('preferredAlternatives', () => {
  it('lists the plan preferred agents once each, never the blocked drug itself', () => {
    expect(preferredAlternatives(record, item)).toEqual(['Jardiance', 'Farxiga'])
  })

  // Codex review on PR 19: alternatives also hold higher-tier / non-preferred covered drugs.
  it('never promotes a tiered, non-preferred, or unlabeled alternative to "plan preferred"', () => {
    const names = preferredAlternatives(record, item)
    expect(names).not.toContain('Invokana')
    expect(names).not.toContain('Inpefa')
    expect(names).not.toContain('Brenzavvy')
  })
})

describe('preferredAlternatives behind PA', () => {
  it('lists a preferred drug that needs PA, not one whose reason only names a preferred drug', () => {
    const r = { ...record, paRequired: [
      { drug: 'Behind PA', outcome: 'pa', reason: 'Preferred, but PA required', sourceIds: ['x'] },
      { drug: 'After a trial', outcome: 'step', reason: 'Trial of a preferred agent required', sourceIds: ['x'] },
      { drug: 'Off list', outcome: 'pa', reason: 'Not preferred: PA required', sourceIds: ['x'] },
    ] } as FormularyRecord
    const names = preferredAlternatives(r, item)
    expect(names).toContain('Behind PA')
    expect(names).not.toContain('After a trial')
    expect(names).not.toContain('Off list')
  })

  it('takes planPreferred over the wording, and never infers it from a mentioned prerequisite', () => {
    const r = { ...record, paRequired: [
      { drug: 'Marked', outcome: 'pa', reason: 'PA required; daily injection', planPreferred: true, sourceIds: ['x'] },
      { drug: 'Mentions one', outcome: 'step', reason: 'SP; AL; tried and failed one preferred TNF inhibitor first', sourceIds: ['x'] },
    ] } as FormularyRecord
    const names = preferredAlternatives(r, item)
    expect(names).toContain('Marked')
    expect(names).not.toContain('Mentions one')
  })
})

describe('Vermont Medicaid, a TNF inhibitor that is not preferred', () => {
  const vermont = (data as unknown as Formulary).guides.find((g) => g.id === 'vt-immunology')!.records
    .find((r) => r.payerId === 'vt-medicaid' && r.classId === 'tnf-inhibitor')!
  const cimzia = vermont.paRequired.find((p) => p.drug.startsWith('Cimzia'))!

  it('offers the pick and the six preferred agents the record names for the trial list', () => {
    const names = preferredAlternatives(vermont, cimzia).join(' | ')
    for (const name of ['Cyltezo', 'Humira (adalimumab)', 'Adalimumab-fkjp', 'Simlandi', 'Enbrel', 'Avsola', 'Inflectra'])
      expect(names).toContain(name)
    expect(names).not.toContain('Simponi')
    expect(emptyPaRequest(vermont, cimzia).steps.map((s) => s.drug)).toHaveLength(4)
  })
})

describe('Delaware Medicaid, CGRP antibodies under the two-agent footnote', () => {
  it('asks for review on every one listed beside the pick', () => {
    const record = (data as unknown as Formulary).guides.find((g) => g.id === 'de-migraine')!.records
      .find((r) => r.payerId === 'de-medicaid' && r.classId === 'cgrp-preventive')!
    const alternatives = record.alternatives ?? []
    expect(alternatives.map((a) => a.drug).join(' ')).toContain('EMGALITY')
    for (const alt of alternatives) expect(alternativeRequest(record, alt), alt.drug).toBeDefined()
    const emgality = alternatives.find((a) => a.drug.includes('EMGALITY'))!
    expect(alternativeRequest(record, emgality)).toMatchObject({ scope: 'own', item: { outcome: 'pa' } })
  })
})

describe('preferredAlternatives on a no-covered-option record', () => {
  // Codex review, PR 22: the reference drug was listed as a plan-preferred prerequisite.
  it('omits the reference-only agent', () => {
    const r = { ...record, noCoveredAgent: true, preferredRestriction: 'none listed' } as FormularyRecord
    expect(preferredAlternatives(r, item)).not.toContain('Jardiance')
  })
})

describe('paChecklist', () => {
  it('starts with nothing done and fills in as the reviewer items are answered', () => {
    const input = emptyPaRequest(record, item)
    expect(paChecklist(input).filter((c) => c.done)).toHaveLength(0)
    const filled = {
      ...input,
      diagnosis: 'E11.65 type 2 diabetes with hyperglycemia',
      regimen: '15 mg tablet daily',
      quantity: '30',
      daysSupply: '30',
      steps: input.steps.map((s) => ({ ...s, outcome: 'adverse' as const, dates: 'Jan–Mar 2026', detail: '10 mg daily; genital mycotic infections' })),
      rationale: 'A1c 9.1% on metformin; recurrent infections on both preferred SGLT2s.',
    }
    expect(paChecklist(filled).filter((c) => !c.done).map((c) => c.id)).toEqual(['criteria'])
  })

  it('does not count a free-text diagnosis without an ICD-10 code', () => {
    const input = { ...emptyPaRequest(record, item), diagnosis: 'diabetes' }
    expect(paChecklist(input).find((c) => c.id === 'diagnosis')?.done).toBe(false)
  })

  it('requires dates/detail for a tried alternative, and one plan drug actually addressed', () => {
    const base = emptyPaRequest(record, item)
    const tried = { ...base, steps: base.steps.map((s) => ({ ...s, outcome: 'inadequate' as const, detail: '' })) }
    expect(paChecklist(tried).find((c) => c.id === 'steps')?.done).toBe(false)
    const noDates = { ...base, steps: base.steps.map((s) => ({ ...s, outcome: 'inadequate' as const, detail: '25 mg; no change' })) }
    expect(paChecklist(noDates).find((c) => c.id === 'steps')?.done).toBe(false)
    // One complete answer is enough; the rest may stay blank rather than claim trials.
    const one = { ...base, steps: base.steps.map((s, i) => (i === 0 ? { ...s, outcome: 'adverse' as const, dates: '2025', detail: 'GMI' } : s)) }
    expect(paChecklist(one).find((c) => c.id === 'steps')?.done).toBe(true)
    // Every row "not tried" leaves the letter's history as a [bracket], so the item stays open.
    const notTried = { ...base, steps: base.steps.map((s) => ({ ...s, outcome: 'not-tried' as const })) }
    expect(paChecklist(notTried).find((c) => c.id === 'steps')?.done).toBe(false)
  })
})

describe('buildPaRequest', () => {
  it('puts the request and diagnosis before the history and rationale (reviewer order)', () => {
    const input = { ...emptyPaRequest(record, item), steps: [{ drug: 'Jardiance', outcome: 'inadequate' as const, dates: '2025', detail: '25 mg daily; A1c 8.4% to 8.3%' }] }
    const letter = buildPaRequest(record, item, payer('commercial-employer'), drugClass, input)
    const order = ['RE: Step-therapy exception request', 'Diagnosis:', 'Requested:', 'I am requesting', 'Treatment history:', 'Why Steglatro:', 'Please approve'].map((h) => letter.indexOf(h))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(letter).toMatch(/I am requesting a step-therapy exception for Steglatro/)
    expect(letter).toMatch(/- Jardiance \(2025\): tried, inadequate response\. 25 mg daily; A1c 8\.4% to 8\.3%/)
    expect(letter).toMatch(/In short: Jardiance was tried without adequate response\./)
  })

  it('leaves unanswered and "not tried" rows out of the letter instead of printing blanks', () => {
    const empty = buildPaRequest(record, item, payer('commercial-employer'), drugClass, emptyPaRequest(record, item))
    expect(empty).toMatch(/Treatment history: \[For each of the plan's preferred drugs/)
    expect(empty).not.toMatch(/\[tried\? outcome\]/)
    const input = {
      ...emptyPaRequest(record, item),
      steps: [
        { drug: 'Jardiance', outcome: 'not-tried' as const, dates: '', detail: 'ignored' },
        { drug: 'Farxiga', outcome: 'contraindicated' as const, dates: '', detail: 'recurrent genital mycotic infections on dapagliflozin class' },
      ],
    }
    const letter = buildPaRequest(record, item, payer('commercial-employer'), drugClass, input)
    expect(letter).not.toMatch(/Jardiance/)
    expect(letter).toMatch(/- Farxiga: contraindicated\. recurrent/)
  })

  it('fills typed answers and flags expedited review, with its reason, at the top', () => {
    const input = {
      ...emptyPaRequest(record, item),
      expedited: true,
      expeditedReason: 'Out of medication since 12/10',
      diagnosis: 'E11.65 Type 2 diabetes mellitus with hyperglycemia',
    }
    const letter = buildPaRequest(record, item, payer('commercial-employer'), drugClass, input)
    expect(letter.startsWith('EXPEDITED REVIEW REQUESTED')).toBe(true)
    expect(letter).toMatch(/Diagnosis: E11\.65/)
    expect(letter).toMatch(/for my patient with type 2 diabetes mellitus with hyperglycemia \(E11\.65\)/)
    expect(letter).toMatch(/could seriously jeopardize .* Out of medication since 12\/10/)
  })

  it('uses saved prescriber details and the date in the header and signature', () => {
    const prescriber = { name: 'Dr. Test Only', credentials: 'MD', npi: '1234567890', practice: 'Test Clinic', phone: '555-0100', fax: '555-0101', p2p: 'weekdays 12–1' }
    const letter = buildPaRequest(record, item, payer('commercial-employer'), drugClass, emptyPaRequest(record, item), {}, prescriber, 'December 14, 2026')
    expect(letter).toMatch(/^From: Dr\. Test Only, MD · NPI 1234567890 · Test Clinic · Phone 555-0100 · Fax 555-0101$/m)
    expect(letter).toMatch(/call me at 555-0100 \(weekdays 12–1\)/)
    expect(letter).toMatch(/Dr\. Test Only, MD · NPI 1234567890 · December 14, 2026$/)
    expect(letter).not.toMatch(/\[NPI\]/)
  })

  it('names the Part D exception standard only when the rows establish grounds', () => {
    const p = payer('medicare-part-d')
    expect(buildPaRequest(record, item, p, drugClass, emptyPaRequest(record, item))).not.toMatch(/423\.578/)
    const input = { ...emptyPaRequest(record, item), steps: [{ drug: 'Jardiance', outcome: 'adverse' as const, dates: '2025', detail: 'GMI x2' }] }
    const letter = buildPaRequest(record, item, p, drugClass, input)
    expect(letter).toMatch(/^RE: Coverage determination: Step-therapy exception request: Steglatro/m)
    expect(letter).toMatch(/Part D exception standard \(42 CFR 423\.578\(b\)\)/)
  })

  it('claims no legal standard until every plan drug is answered with a reason it cannot be used', () => {
    const p = payer('medicare-part-d')
    const base = emptyPaRequest(record, item)
    const row = (drug: string, outcome: StepOutcome, custom = false) => ({ drug, outcome, dates: '2025', detail: 'A1c 9.0% after 3 months', custom })
    const two = { ...base, steps: [row('Farxiga', 'inadequate'), row('Jardiance', '')] }
    expect(buildPaRequest(record, item, p, drugClass, two)).not.toMatch(/423\.578/)
    const notAppropriate = { ...base, steps: [row('Farxiga', 'inadequate'), row('Jardiance', 'not-appropriate')] }
    expect(buildPaRequest(record, item, p, drugClass, notAppropriate)).not.toMatch(/423\.578/)
    const onlyCustom = { ...base, steps: [row('Jardiance', ''), row('Metformin', 'inadequate', true)] }
    expect(buildPaRequest(record, item, p, drugClass, onlyCustom)).not.toMatch(/423\.578/)
    const both = { ...base, steps: [row('Farxiga', 'inadequate'), row('Jardiance', 'adverse')] }
    expect(buildPaRequest(record, item, p, drugClass, both)).toMatch(/423\.578\(b\)/)
  })

  it('says the plan drugs are addressed only when the letter addresses one', () => {
    const base = emptyPaRequest(record, item)
    const notTried = { ...base, steps: base.steps.map((s) => ({ ...s, outcome: 'not-tried' as const })) }
    expect(buildPaRequest(record, item, payer('commercial-employer'), drugClass, notTried)).not.toMatch(/addressed below/)
    expect(paChecklist(notTried).find((c) => c.id === 'steps')?.done).toBe(false)
    const unnamed = {
      ...base,
      steps: [
        { drug: 'Jardiance', outcome: 'adverse' as const, dates: '2025', detail: 'rash' },
        { drug: '', outcome: 'inadequate' as const, dates: '2024', detail: 'no change', custom: true },
      ],
    }
    expect(paChecklist(unnamed).find((c) => c.id === 'steps')?.done).toBe(false)
    const named = { ...unnamed, steps: [unnamed.steps[0]!, { ...unnamed.steps[1]!, drug: 'Metformin' }] }
    expect(paChecklist(named).find((c) => c.id === 'steps')?.done).toBe(true)
    expect(buildPaRequest(record, item, payer('commercial-employer'), drugClass, named)).toMatch(/addressed below/)
  })

  it('keeps history open when an added treatment has no drug name, even with no plan rows', () => {
    const noPlan = { ...emptyPaRequest(record, item), steps: [], rationale: 'A1c 9.1% (11/2026) despite metformin 1000 mg BID since 2024.' }
    const unnamed = { ...noPlan, steps: [{ drug: '', outcome: 'inadequate' as const, dates: '2025', detail: 'no change', custom: true }] }
    expect(paChecklist(unnamed).find((c) => c.id === 'steps')?.done).toBe(false)
    expect(paChecklist({ ...unnamed, steps: [{ ...unnamed.steps[0]!, drug: 'Metformin' }] }).find((c) => c.id === 'steps')?.done).toBe(true)
    expect(paChecklist(noPlan).find((c) => c.id === 'steps')?.done).toBe(true)
  })

  it('does not double "days" or lowercase an eponym', () => {
    const input = { ...emptyPaRequest(record, item), daysSupply: '30 days', diagnosis: "K50.90 Crohn's disease" }
    const letter = buildPaRequest(record, item, payer('commercial-employer'), drugClass, input)
    expect(letter).toMatch(/per 30 days ·/)
    expect(letter).toMatch(/with Crohn's disease \(K50\.90\)/)
  })

  it('cites a verified state step-therapy law only for commercial step requests', () => {
    const input = { ...emptyPaRequest(record, item), steps: [{ drug: 'Jardiance', outcome: 'adverse' as const, dates: '2025', detail: 'GMI x2' }] }
    const cite = (segment: PayerMeta['marketSegment'], state: string) =>
      buildPaRequest(record, item, payer(segment), drugClass, input, {}, undefined, '[Date]', paRules(rulesFile as unknown as PaStateRulesFile, state, segment))
    expect(cite('commercial-employer', 'NY')).toMatch(/If this plan is subject to N\.Y\. Insurance Law § 4903/)
    expect(cite('medicaid-mco', 'NY')).not.toMatch(/4903/)
    expect(cite('commercial-employer', 'AL')).not.toMatch(/subject to/)
    // Montana only bars repeating a step: cited because a trial is recorded, dropped without one.
    expect(cite('commercial-employer', 'MT')).toMatch(/may not require this patient to repeat a step already tried/)
    const none = { ...input, steps: [] }
    expect(buildPaRequest(record, item, payer('commercial-employer'), drugClass, none, {}, undefined, '[Date]', paRules(rulesFile as unknown as PaStateRulesFile, 'MT', 'commercial-employer'))).not.toMatch(/subject to/)
  })
})

describe('paWarnings', () => {
  it('flags a rationale without numbers and vague "needs this drug" wording', () => {
    const base = emptyPaRequest(record, item)
    expect(paWarnings({ ...base, rationale: 'Patient needs this drug.' })).toHaveLength(2)
    expect(paWarnings({ ...base, rationale: 'A1c 9.1% (11/2026) on metformin 1000 mg BID.' })).toEqual([])
  })
  it('warns that "stable" alone does not support a renewal', () => {
    expect(paWarnings({ ...emptyPaRequest(record, item), kind: 'renewal', response: 'Patient is stable.' }).join(' ')).toMatch(/Stable/)
  })
})

describe('request kinds', () => {
  it('a renewal answers the plan renewal clauses and asks for response, not trials', () => {
    const phased = { ...item, criteria: ['Initial diagnosis documented', 'Renewal: positive response'], criteriaMode: 'any' as const, criteriaSourceIds: ['x'] }
    const renewal = withKind(emptyPaRequest(record, phased), phased, 'renewal')
    expect(renewal.criteria.map((c) => c.text)).toEqual(['Renewal: positive response'])
    expect(paChecklist(renewal).find((c) => c.id === 'steps')?.label).toMatch(/Response on this drug/)
    const letter = buildPaRequest(record, phased, payer('commercial-employer'), drugClass, { ...renewal, response: 'Started 01/2026; A1c 9.1% (01/2026) to 7.2% (11/2026)' })
    expect(letter).toMatch(/I am requesting renewal of the authorization for Steglatro/)
    expect(letter).toMatch(/Response since starting: Started 01\/2026/)
    expect(withKind(renewal, phased, 'initial').criteria.map((c) => c.text)).toEqual(['Initial diagnosis documented'])
  })
  it('a continuation argues stability and the risk of switching', () => {
    const input = { ...emptyPaRequest(record, item), kind: 'continuation' as const, response: 'Started 03/2026; A1c 8.9% to 7.0% (11/2026)' }
    const letter = buildPaRequest(record, item, payer('commercial-employer'), drugClass, input)
    expect(letter).toMatch(/continuation of current therapy/)
    expect(letter).toMatch(/Switching a drug that is working/)
  })
  it('a continuation with no response entered claims neither stability nor a documented response', () => {
    const letter = buildPaRequest(record, item, payer('commercial-employer'), drugClass, { ...emptyPaRequest(record, item), kind: 'continuation' })
    expect(letter).not.toMatch(/stable on|documented response|documented below/)
    expect(letter).toMatch(/Current therapy and response: \[start date/)
  })
  it('keeps every kind\'s answers through a round trip of kind switches', () => {
    const phased = { ...item, criteria: ['Initial diagnosis documented', 'Renewal: positive response'], criteriaMode: 'any' as const, criteriaSourceIds: ['x'] }
    let input = withKind(emptyPaRequest(record, phased), phased, 'renewal')
    input = { ...input, criteria: [{ text: 'Renewal: positive response', status: 'met', evidence: 'A1c 7.0%' }] }
    for (const k of ['initial', 'continuation', 'renewal'] as const) input = withKind(input, phased, k)
    expect(input.criteria).toEqual([{ text: 'Renewal: positive response', status: 'met', evidence: 'A1c 7.0%' }])
  })
})

describe('fax cover and peer-to-peer', () => {
  it('fax cover names the plan fax and carries a confidentiality line', () => {
    const p = { ...payer('medicaid-ffs'), paSubmission: { fax: '877-208-7428', sourceIds: ['x'] } }
    const cover = buildFaxCover(p, item, EMPTY_PRESCRIBER, 'December 14, 2026', 'initial', '3')
    expect(cover).toMatch(/Fax: 877-208-7428/)
    expect(cover).toMatch(/Pages \(including cover\): 3/)
    expect(cover).toMatch(/CONFIDENTIAL/)
  })
  it('talking points carry the ask, the criterion in question and dated facts', () => {
    const input = { ...emptyPaRequest(record, item), findings: 'A1c 9.1% (11/2026)', denial: { date: '', reference: '', reason: 'Step therapy not met', newInfo: '' } }
    const card = buildPeerToPeer(item, payer('commercial-employer'), input)
    expect(card).toMatch(/Criterion in question: "Step therapy not met"/)
    expect(card).toMatch(/1\. A1c 9\.1% \(11\/2026\)/)
    expect(card).toMatch(/What specific documentation/)
  })
})

const criteriaItem: PaItem = {
  ...item,
  criteria: ['New to plan in last 90 days and on the drug', 'Asthma AND failed both preferred ICS'],
  criteriaMode: 'any',
  criteriaSourceIds: ['x'],
}

describe('plan criteria crosswalk', () => {
  it('retains every current labeled renewal clause as a reference rather than an initial answer', () => {
    let checked = 0
    for (const guide of (data as unknown as Formulary).guides) for (const row of guide.records) {
      const items = [...row.paRequired, { ...item, criteria: row.preferredCriteria }]
      for (const sourceItem of items) {
        const renewal = sourceItem.criteria?.filter(text => /^(?:Renewal|Reauthorization)\b/i.test(text)) ?? []
        if (!renewal.length) continue
        checked++
        const input = emptyPaRequest(row, sourceItem)
        for (const text of renewal) {
          expect(input.criteria.map(c => c.text)).not.toContain(text)
          // An initial letter leaves renewal clauses out; a renewal answers them.
          expect(buildPaRequest(row, sourceItem, payer('commercial-employer'), drugClass, input)).not.toContain(text)
          expect(withKind(input, sourceItem, 'renewal').criteria.map(c => c.text)).toContain(text)
        }
      }
    }
    expect(checked).toBeGreaterThan(0)
  })

  it('keeps explicitly labeled renewal clauses out of initial ALL and ANY readiness', () => {
    const phased = { ...criteriaItem, criteria: ['Initial diagnosis documented', 'Renewal: positive response', 'Reauthorization requires monitoring'] }
    const input = emptyPaRequest(record, phased)
    expect(input.criteria.map(c => c.text)).toEqual(['Initial diagnosis documented'])
    const evidenced = { ...input, criteria: input.criteria.map(c => ({ ...c, status: 'met' as const, evidence: 'TEST ONLY dated evidence' })) }
    for (const mode of ['all', 'any'] as const) {
      expect(paChecklist(input, mode).find(c => c.id === 'criteria')?.done).toBe(false)
      expect(paChecklist(evidenced, mode).find(c => c.id === 'criteria')?.done).toBe(true)
    }
    const letter = buildPaRequest(record, phased, payer('commercial-employer'), drugClass, evidenced)
    expect(letter).toMatch(/^RE: Step-therapy exception request:/m)
    expect(letter).not.toMatch(/Renewal: positive response/)
    const renewalOnly = emptyPaRequest(record, { ...phased, criteria: ['Renewal only: documented response'] })
    expect(renewalOnly.criteria).toEqual([])
    expect(paChecklist(renewalOnly).find(c => c.id === 'criteria')?.done).toBe(false)
    expect(emptyPaRequest(record, { ...phased, criteria: ['History of renewal denial documented'] }).criteria).toHaveLength(1)
  })

  it('keeps unknown policy criteria unresolved even after generic fields are filled', () => {
    const unknown = paChecklist(emptyPaRequest(record, item)).find((c) => c.id === 'criteria')
    expect(unknown?.done).toBe(false)
    expect(unknown?.label).toMatch(/confirm.*plan.*criteria/i)
    expect(paChecklist(emptyPaRequest(record, criteriaItem)).some((c) => c.id === 'criteria')).toBe(true)
    const letter = buildPaRequest(record, item, payer('commercial-employer'), drugClass, emptyPaRequest(record, item))
    expect(letter).toMatch(/Plan criteria: \[Confirm this plan's approval criteria/)
    expect(letter).toMatch(/Send to: \[Confirm/)
  })

  it('"any" needs one criterion met WITH evidence; "all" needs every one', () => {
    const base = emptyPaRequest(record, criteriaItem)
    const oneNoEvidence = { ...base, criteria: base.criteria.map((c, i) => (i === 1 ? { ...c, status: 'met' as const } : c)) }
    expect(paChecklist(oneNoEvidence, 'any').find((c) => c.id === 'criteria')?.done).toBe(false)
    const one = { ...base, criteria: base.criteria.map((c, i) => (i === 1 ? { ...c, status: 'met' as const, evidence: 'QVAR 2025, Arnuity 2026' } : c)) }
    expect(paChecklist(one, 'any').find((c) => c.id === 'criteria')?.done).toBe(true)
    expect(paChecklist(one, 'all').find((c) => c.id === 'criteria')?.done).toBe(false)
  })

  it('prints only the met path for an ANY policy, with its evidence, before the history', () => {
    const base = emptyPaRequest(record, criteriaItem)
    const empty = buildPaRequest(record, criteriaItem, payer('commercial-employer'), drugClass, base)
    expect(empty).toMatch(/Plan criteria: \[Document at least one of the plan's approval paths/)
    expect(empty).not.toMatch(/\[met \/ not met\]/)
    const input = { ...base, criteria: base.criteria.map((c, i) => (i === 1 ? { ...c, status: 'met' as const, evidence: 'QVAR 2025, Arnuity 2026' } : { ...c, status: 'not-met' as const })) }
    const letter = buildPaRequest(record, criteriaItem, payer('commercial-employer'), drugClass, input)
    expect(letter).toMatch(/Plan criteria met \(the plan requires one\):\n1\. Asthma AND failed both preferred ICS: met\. QVAR 2025, Arnuity 2026/)
    expect(letter).not.toMatch(/New to plan/)
    expect(letter.indexOf('Plan criteria met')).toBeLessThan(letter.indexOf('Treatment history'))
  })
})

describe('submission channel', () => {
  it('names every published channel and goes in the letter header', () => {
    const p = { ...payer('medicaid-ffs'), paSubmission: { fax: '877-208-7428', phone: '800-745-7318', portal: 'example.org', sourceIds: ['x'] } }
    expect(submissionLine(p)).toBe('fax 877-208-7428 · portal example.org · phone 800-745-7318')
    expect(buildPaRequest(record, item, p, drugClass, emptyPaRequest(record, item))).toMatch(/^Send to: fax 877-208-7428/m)
  })
  it('keeps the source URLs for routing and criteria in the letter', () => {
    const p = { ...payer('medicaid-ffs'), paSubmission: { fax: '877-208-7428', sourceIds: ['x'] } }
    const letter = buildPaRequest(record, criteriaItem, p, drugClass, emptyPaRequest(record, criteriaItem), {
      submission: ['https://example.org/form.pdf'],
      criteria: ['https://example.org/policy.pdf'],
    })
    expect(letter).toMatch(/^Send to: fax 877-208-7428$/m)
    expect(letter).toMatch(/^Submission route: https:\/\/example\.org\/form\.pdf$/m)
    expect(letter).toMatch(/^Plan criteria: https:\/\/example\.org\/policy\.pdf$/m)
  })
  it('keeps an explicit routing placeholder when no published channel is known', () => {
    expect(buildPaRequest(record, item, payer('medicaid-ffs'), drugClass, emptyPaRequest(record, item))).toMatch(/Send to: \[Confirm the plan intake channel and required form\]/)
  })
})

describe('ICD-10 suggestions', () => {
  it('has suggestions for every active drug class in the dataset', () => {
    const missing = new Set<string>()
    for (const g of (data as { guides: { classes: { id: string; comingSoon?: boolean }[] }[] }).guides)
      for (const c of g.classes) if (!c.comingSoon && icd10For(c.id).length === 0) missing.add(c.id)
    expect([...missing]).toEqual([])
  })
  it('lists only well-formed, complete-looking codes', () => {
    for (const opts of Object.values(ICD10_BY_CLASS))
      for (const o of opts) expect(o.code).toMatch(/^[A-Z]\d[0-9A-Z](\.[0-9A-Z]{1,4})?$/)
    // N18.3 is a non-billable category since FY2021 (Sonnet review); stage-specific codes only.
    expect(Object.values(ICD10_BY_CLASS).flat().some((o) => o.code === 'N18.3')).toBe(false)
    // E78.01 is a non-billable header in FY2027 (split into E78.010/.011/.019).
    expect(Object.values(ICD10_BY_CLASS).flat().some((o) => o.code === 'E78.01')).toBe(false)
  })
  it('suggests only diagnoses the requested drug is labeled for (Codex review, PR 23)', () => {
    const codes = (cls: string, drug: string) => icd10For(cls, drug).map((o) => o.code)
    expect(codes('antipsychotic-oral', 'Paliperidone ER (Invega)')).not.toContain('F33.1')
    expect(codes('antipsychotic-oral', 'Clozapine tablet (generic)')).toEqual(['F20.9'])
    expect(codes('il17-il23', 'Ixekizumab (Taltz)')).not.toContain('K50.90')
    expect(codes('il17-il23', 'Ustekinumab-kfce')).toContain('K50.90')
    expect(codes('jak-inhibitor', 'Tofacitinib')).not.toContain('L40.0')
    expect(codes('antipsychotic-lai', 'Aristada (aripiprazole lauroxil)')).toEqual(['F20.9'])
    expect(codes('antipsychotic-lai', 'Perseris (risperidone)')).toEqual(['F20.9'])
    expect(codes('tnf-inhibitor', 'Enbrel (etanercept)')).not.toContain('K50.90')
    expect(codes('tnf-inhibitor', 'Adalimumab-adaz')).toContain('K51.90')
    expect(codes('tnf-inhibitor', 'Simponi Aria (golimumab IV)')).not.toContain('K51.90')
  })
  it('every JAK, IL-17/23 and TNF drug in the MA guides has its own diagnosis list', async () => {
    const { default: raw } = await import('../data/formulary.json')
    const unmapped = new Set<string>()
    for (const g of (raw as unknown as { guides: { id: string; records: FormularyRecord[] }[] }).guides)
      for (const r of g.records) {
        if (!['jak-inhibitor', 'il17-il23', 'tnf-inhibitor'].includes(r.classId)) continue
        for (const n of [r.preferredAgent.inn, ...r.paRequired.map((x) => x.drug), ...(r.alternatives ?? []).map((x) => x.drug)])
          if (icd10For(r.classId, n) === ICD10_BY_CLASS[r.classId]) unmapped.add(n)
      }
    expect([...unmapped]).toEqual([])
  })
  // Long titles as printed in icd10cm_order_2027.txt (billable flag 1).
  it('offers clopidogrel the disease codes, then old MI, past TIA or stroke and coronary stent', () => {
    expect(icd10For('clopidogrel', 'Clopidogrel 75 mg tablet').map((o) => [o.code, o.label])).toEqual([
      ['I25.10', 'Atherosclerotic heart disease of native coronary artery without angina pectoris'],
      ['I73.9', 'Peripheral vascular disease, unspecified'],
      ['I25.2', 'Old myocardial infarction'],
      ['Z86.73', 'Personal history of transient ischemic attack (TIA), and cerebral infarction without residual deficits'],
      ['Z95.5', 'Presence of coronary angioplasty implant and graft'],
    ])
  })
  it('records which official release the list was checked against', () => {
    expect(ICD10_RELEASE.version).toMatch(/FY20\d\d/)
    expect(ICD10_RELEASE.source).toMatch(/^https:\/\/www\.cms\.gov\//)
  })
})

// Codex review, PR 22: a quantity limit or "no PA" note must not trigger a PA request.
describe('preferredNeedsPa', () => {
  const r = (preferredRestriction: string | undefined, extra = {}) => ({ ...record, preferredRestriction, ...extra }) as FormularyRecord
  it.each([
    ['PA required (Table 13)', true],
    ['Step therapy: metformin first', true],
    ['Not on the CDL: TAR required', true],
    ['Quantity limit 60 per 30 days; no PA', false],
    ['No PA, no quantity limit stated.', false],
    ['Age 6-18 only', false],
    ['PA required for members age 25 and older; no PA under 25', true],
    ['Quantity limit (QL) applies; no PA or step therapy required for the plain naproxen tablet.', false],
    ['Clinical criteria apply to all drugs in this class (PDL red note, page 19).', true],
    ['Covered with clinical criteria (DUR table, page 75): BMI of 40 kg/m2 or greater', true],
    ['QL (quantity limit)', false],
    ['No Clinical Criteria icon', false],
    ['No PA (same rule for the generic and brand); a single no-PA line item', false],
    ['Medical benefit only (not retail pharmacy) — managed outside the PDL PA/ST/QL columns.', false],
    ['The PA/ST/QL columns are blank; prior authorization is required under a separate policy.', true],
    ['No PA flag printed (PA per state convention, not confirmed by this document).', false],
    ['PA required (a quantity limit is unconfirmed by this document).', true],
    ['Listed (PA required; clinical criteria unconfirmed).', true],
    ['No PA flag printed (unconfirmed PA convention); prior authorization required under a separately cited policy.', true],
    [undefined, false],
  ])('%s -> %s', (note, want) => expect(preferredNeedsPa(r(note))).toBe(want))
  it('dataset: Aetna Illinois non-preferred picks need a request (PDL p.2)', () => {
    const find = (g: string, c: string) =>
      (data as unknown as { guides: { id: string; records: FormularyRecord[] }[] }).guides
        .find((x) => x.id === g)!.records.find((x) => x.payerId === 'aetna-better-health-il' && x.classId === c)!
    expect(preferredNeedsPa(find('il-sleep-anxiety', 'dora'))).toBe(true)
    expect(preferredNeedsPa(find('il-testosterone', 'testosterone'))).toBe(true)
  })

  it('dataset: picks whose note says the drug itself has no PA are flagged false', async () => {
    const { default: raw } = await import('../data/formulary.json')
    const find = (g: string, p: string, c: string) =>
      (raw as unknown as { guides: { id: string; records: FormularyRecord[] }[] }).guides
        .find((x) => x.id === g)!.records.find((x) => x.payerId === p && x.classId === c)!
    // Codex review, PR 22: QL-only teriparatide and a step policy for other lines of business.
    expect(preferredNeedsPa(find('md-osteoporosis', 'kpmidatlantic', 'anabolic'))).toBe(false)
    expect(preferredNeedsPa(find('ny-osteoporosis', 'ny-excellus-bcbs', 'rankl-inhibitor'))).toBe(false)
    expect(preferredNeedsPa(find('ma-osteoporosis', 'masshealth', 'serm'))).toBe(false)
    expect(preferredNeedsPa(find('md-osteoporosis', 'carefirst', 'rankl-inhibitor'))).toBe(false)
    expect(preferredNeedsPa(find('dc-osteoporosis', 'carefirst', 'rankl-inhibitor'))).toBe(false)
  })
  it('follows an explicit preferredPaRequired over the restriction text', () => {
    const brandOnly = 'The brand-name product carries "#" (brand requires PA); the generic tablet is covered without PA.'
    expect(preferredNeedsPa(r(brandOnly))).toBe(true)
    expect(preferredNeedsPa(r(brandOnly, { preferredPaRequired: false }))).toBe(false)
    expect(preferredNeedsPa(r('QL only', { preferredPaRequired: true }))).toBe(true)
  })
  it('is false for a no-covered-option record', () => {
    expect(preferredNeedsPa(r('PA required', { noCoveredAgent: true }))).toBe(false)
  })
  it('offers a request for a pick that needs approval for some patients only', () => {
    const some = r('PA required for members 65 years and older', { preferredPaRequired: false, preferredPaConditional: true })
    expect(preferredNeedsPa(some)).toBe(false)
    expect(preferredPaItem(some)).toBeUndefined()
    expect(conditionalPaItem(some)?.reason).toBe('PA required for members 65 years and older')
    expect(conditionalPaItem(r('QL only', { preferredPaRequired: false }))).toBeUndefined()
    expect(conditionalPaItem(r('x', { preferredPaConditional: true, noCoveredAgent: true }))).toBeUndefined()
  })
})

describe('alternativeNeedsReview', () => {
  it.each([
    'Tier 2, PA required, quantity limit -- covered alternative GLP-1',
    'Tier 2, step therapy, quantity limit -- covered combination product',
    'Preferred; starred (*): clinical criteria may apply (printed p. 7)',
    'Preferred with PA: diagnosis-based criteria and quantity limit',
    'PA only under 6 years',
    'Tier 2 ST; QL',
    'Marked "E" with QL -- listed in class but PA-eligible',
    'PREFERRED (PDL p. 149); PA not required age 10 and under (key p. 1)',
    'class criteria (type 2 diabetes and a metformin trial) apply',
    // "no PA" beside a requirement of its own for some patients
    'Preferred, no PA; dosing limits apply (p. 22, note 2); PA if used with clopidogrel (Plavix) (DDI, p. 22)',
    'Tier 1 ($); PA only for members 12 and younger; no PA printed for older members (p. 18)',
    'Preferred, MC, no PA (PDL p. 20). Legend E (p. 1) may require PA for high-utilization members because a preferred generic is printed in this category.',
    // the marker sits on the listed suspension, ODT or injection itself (Montana, Idaho)
    'Preferred; alternative dosage form requires PA (p. 19)',
    'Preferred; alternative dosage forms require PA (@, p. 13)',
    'Preferred after trial of or intolerance to Lantus',
    'Preferred; same edit: after 2 adequate trials of at least two preferred triptans (PDL p. 33, footnote 1)',
    'Preferred with footnote: for age 18 and older after a documented side effect, allergy, treatment failure or contraindication to Symbicort and Dulera',
    'requires a failed trial of one preferred injectable CGRP',
    'trial and failure of a preferred TNF blocker',
    'only after a 30-day trial and failure',
    'PA only for members 21 and older; no PA under 21',
    'PA only for members 26 years of age and older; no PA printed for younger members',
    'Tier 3 non-formulary (not covered on closed formularies); no PA',
  ])('needs review: %s', (note) => expect(alternativeNeedsReview(note)).toBe(true))
  it.each([
    undefined,
    '',
    'Tier 1 generic',
    'Tier 2, listed alternative, QL 30 per 30 days',
    'Tier 4 on p.8, no PA, step or QL printed',
    'Tier 1; no PA, step, or quantity-limit flag',
    'Preferred, no PA; quantity limit (PDL p. 5; PA criteria p. 152)',
    "No PA; '#' means the brand needs PA when the generic exists",
    'preferred brand, no PA; generic dapagliflozin is separately PA-required',
    'Preferred; PA not required (p.4)',
    'Tier 3, QL; still covered, no explicit step-therapy code -- higher cost-share',
    'Tier 1, no PA/ST',
    'Tablets preferred; capsules are listed under Requires PA',
    'Listed as Generic; no quantity limit, prior authorization, or step therapy shown',
    'Tier 2; no tier, PA or ST flag printed',
    'Preferred; quantity limit only (PDL p. 10; PA criteria p. 23)',
    'Covered (PDF p. 7); no step printed for these forms',
    // the PA belongs to another form or to the brand, or is only a quantity limit
    'Preferred, no PA for tablets; naproxen suspension carries a PA for age 12 and older (AR edit, p.15)',
    "No PA; '#' means the brand needs PA when the generic exists",
    'Preferred, no PA (PDF page 12). Plan prefers brand Concerta over generic methylphenidate ER (osm), which is Non-Preferred PA (page 12).',
    'Covered without PA up to 2 units/day; PA above (MHDL p. 64)',
    'Tier 1 (PDF p.51); $0 copay only via exception process for primary prevention',
    'Preferred, no PA (SeniorCare not covered) (P, p. 6)',
    'Not preferred (PDL p. 24); no PA printed. The 50 mg row is non-formulary (PDL p. 25)',
  ])('does not: %s', (note) => expect(alternativeNeedsReview(note)).toBe(false))
})

describe('alternativeBarrier', () => {
  it('reads every wording of "PA for some patients only" the same way', () => {
    for (const note of [
      'PA only for ages under 6 years (PDL p. 9)',
      'Listed; no PA for the first two short-acting opioids in 30 days (PA for more than two) (PDL p. 3)',
      'Preferred; no PA unless previously treated with a direct-acting antiviral (PDL p. 19)',
      'Covered brand; QL, PA only if age <18',
      'Preferred, AR (age restriction; PA for specified ages) (PDL p.1)',
      'Preferred brand; PA for high-use members under PDL item E (p. 1, p. 15)',
      'P; PA for patients under 10 years; QLL (page 35). The PA*** dose footnote is printed on the 25/50 mg row',
      'Preferred, MC/DEL; DDI: PA if used with Plavix (PDL p. 25)',
    ]) expect(alternativeConditional(note), note).toBe(true)
    for (const note of ['Preferred brand; brand-preferred PA for high-use members under item E (p. 1); RA notes 1, 2, 7 (p. 32)', 'Tier 2, PA required, QL', 'Preferred; clinical criteria apply: age 3 months+, trial of one preferred agent', 'Preferred; the same atypical indication PA applies, plus PA for members under 5 years'])
      expect(alternativeConditional(note), note).toBe(false)
    expect(alternativeBarrier('PA only above 80 mg/day')).toBeUndefined()
    expect(alternativeBarrier('Same TNF-blocker trial criteria as Pyzchiva')).toBe('step')
  })
  it('keeps the condition a "no PA" note puts in parentheses (Arizona age and hypnotic limits)', () => {
    expect(alternativeBarrier('Preferred; no PA at age 6 and older from a psychiatric prescriber (PA under age 6) (PDL p. 15)')).toBe('pa')
    expect(alternativeBarrier('Preferred; no PA for a single hypnotic (PA for more than one hypnotic, or under age 6) (PDL p. 29)')).toBe('pa')
    expect(alternativeBarrier('Preferred, no PA (PDL p. 15)')).toBeUndefined()
  })
  it('reads a required failure written as a criterion (Colorado Medicaid Rexulti, AD biologics)', () => {
    expect(alternativeBarrier('Preferred; criteria apply: may be approved after failure of one preferred agent (p. 38-39, *)')).toBe('step')
    expect(alternativeBarrier('Preferred; eligibility criteria apply: age 3 months+, trial of one preferred agent or TCS')).toBe('step')
    expect(alternativeBarrier('Preferred; AutoPA diagnosis criteria apply (p. 56)')).toBeUndefined()
  })
  it('does not read the drug a step starts with as one that needs a step', () => {
    expect(alternativeBarrier('Covered OTC product, preferred (step product for members over 25)')).toBeUndefined()
    expect(alternativeBarrier('Step Therapy list — covered as an allowed first-step brand option, though generic metformin is preferred for cost')).toBeUndefined()
  })
  it('names the kind of barrier', () => {
    expect(alternativeBarrier('Tier 2, PA required, QL')).toBe('pa')
    expect(alternativeBarrier('Tier 2 ST; QL')).toBe('step')
    expect(alternativeBarrier('trial and failure of a preferred TNF blocker')).toBe('step')
    expect(alternativeBarrier('Tier 3 non-formulary (not covered on closed formularies); no PA')).toBe('nonformulary')
    expect(alternativeBarrier('Tier 3 / Non-Formulary Drug; no PA flag on listing')).toBe('nonformulary')
    expect(alternativeBarrier('Tier 1 generic')).toBeUndefined()
    // a negated step clause does not hide the PA beside it
    expect(alternativeBarrier('Co-preferred biosimilar; same PA criteria, no step barrier between the two')).toBe('pa')
  })
})

describe('"Not preferred: PA required" on a pick', () => {
  it.each([
    'Not preferred: prior authorization required (printed p. 46)',
    'Not preferred on NYRx PDL: PA required',
    'Not preferred on the Statewide PDL: PA required',
  ])('needs PA: %s', (note) => expect(preferredNeedsPa({ ...record, preferredRestriction: note })).toBe(true))
  it.each(['Preferred, no PA required', 'Covered without prior authorization; QL 30 per 30 days', 'Not subject to PA'])(
    'does not: %s',
    (note) => expect(preferredNeedsPa({ ...record, preferredRestriction: note })).toBe(false),
  )
})

describe('classWideRule', () => {
  const pick = (preferredRestriction: string) => ({ ...record, preferredRestriction })
  it.each([
    "Clinical PA 'Duplicate Therapy' applies to all drugs in the statin class (page 58), so preferred status does not waive it.",
    'Clinical criteria apply to this entire therapeutic class (PDL note, page 19)',
    'PA required, QL 1 pen/28 days; the same PA burden applies to every GLP-1/dual-agonist agent on this formulary',
    'PA required (PDF page 311). Every acute gepant and ditan on this plan needs PA.',
    'Prior authorization required; there is no PA-free option in this class',
  ])('reaches the whole class: %s', (text) => expect(classWideRule(pick(text))).toBe(text))
  it.each([
    'PA required; quantity limit 2 pens every 28 days.',
    'PA required: prior_authorization flag true on all Repatha rows in the export',
    // one molecule's products, not the class: calcitonin sits in the same class with no barrier
    'PA required (p. 86-87). All denosumab products carry the same restriction.',
    'PA required for all new prescriptions in patients under the supported age for that product',
  ])('is the pick\'s own: %s', (text) => expect(classWideRule(pick(text))).toBeUndefined())
  it('says nothing when the pick has no barrier', () =>
    expect(classWideRule(pick('Preferred, no PA required for all strengths'))).toBeUndefined())
})

describe('alternativeRequest', () => {
  const alt = (note: string) => ({ drug: 'Other', note, sourceIds: ['a'] })
  const open = { ...record, preferredRestriction: undefined }
  const classWide = { ...record, preferredRestriction: 'PA required. Clinical criteria apply to all drugs in this class.' }
  it('reads the listing\'s own note first', () =>
    expect(alternativeRequest(classWide, alt('Tier 3, PA required'))).toEqual({
      scope: 'own',
      item: { drug: 'Other', outcome: 'pa', reason: 'Tier 3, PA required', sourceIds: ['a'] },
    }))
  it('reaches a clean listing with the class rule, citing the rule\'s source', () =>
    expect(alternativeRequest(classWide, alt('Preferred'))).toMatchObject({ scope: 'class', item: { outcome: 'pa', sourceIds: ['x'] } }))
  it('does not override a note that says no PA with the class rule', () => {
    for (const note of ['Preferred, no PA (p. 4)', 'Preferred; PA not required (p.4)'])
      expect(alternativeRequest(classWide, alt(note)), note).toBeUndefined()
  })
  it('keeps the class rule where "no PA" holds for some patients only', () => {
    for (const note of ['Preferred, no PA for members under 18', 'Preferred, no PA unless the dose is high'])
      expect(alternativeRequest(classWide, alt(note))?.scope, note).toBe('class')
  })
  it('reads a rule that names the class by its drugs (Delaware Medicaid, under 18 and under 6)', () => {
    for (const rule of [
      'PA required for all antipsychotics in patients under 18 years of age (PDL p. 18)',
      'DMAP requires prior authorization for all antidepressants for patients under six years of age (PDL p. 17)',
    ]) {
      const conditional = { ...record, preferredRestriction: rule, preferredPaRequired: false, preferredPaConditional: true }
      expect(alternativeRequest(conditional, alt('Preferred, no PA'))?.scope, rule).toBe('some')
    }
  })
  it('reads a conditional class rule as PA for some, "no PA" note or not', () => {
    const conditional = { ...classWide, preferredPaRequired: false, preferredPaConditional: true }
    expect(alternativeRequest(conditional, alt('Preferred, no PA'))?.scope).toBe('some')
  })
  it('marks a requirement only some patients meet', () =>
    expect(alternativeRequest(open, alt('Preferred, no PA at 18 and older (PA under 18)'))?.scope).toBe('some'))
  it('asks for nothing on a listing with no requirement', () =>
    expect(alternativeRequest(open, alt('Preferred, no PA'))).toBeUndefined())
})

describe('preferredOutcome', () => {
  const r = (preferredRestriction: string) => ({ ...record, preferredRestriction }) as FormularyRecord
  it.each([
    ['PA required (Table 13)', 'pa'],
    ['Step therapy: metformin first', 'step'],
    ['Non-formulary: exception required', 'nonformulary'],
    ['Not on the CDL: TAR required', 'nonformulary'],
    ['Step therapy and PA required', 'pa'],
    ["Coded Non-Preferred on this PDL — prior authorization is required per the plan's Non-Formulary Medications PA Guideline; no agent in this class is granted clean Preferred status.", 'pa'],
    ['Non-formulary: PA required under the Non-Formulary Medications PA Guideline', 'nonformulary'],
  ])('%s -> %s', (note, want) => expect(preferredOutcome(r(note))).toBe(want))
})

it('does not let a negative icon description swallow a later explicit PA requirement', () => {
  const note = "Coded Non-Preferred on this PDL (only an 'Included NDCs' restriction icon, no Clinical Criteria icon) — prior authorization is required per the plan's Non-Formulary Medications PA Guideline; no agent in this class is granted clean Preferred status."
  expect(preferredNeedsPa({ ...record, preferredRestriction: note })).toBe(true)
  expect(preferredNeedsPa({ ...record, preferredRestriction: 'No criteria icon — prior authorization required.' })).toBe(true)
})

// ---- Audit 2026-12-22: a restriction or tier saying the pharmacy list does not carry the pick ----
import { coverageUnconfirmed, statesPaRequired } from './paRequest'

describe('coverageUnconfirmed: lists that say they do not carry the pick', () => {
  const rec = (tier: string | undefined, preferredRestriction: string | undefined) => ({ ...record, tier, preferredRestriction }) as FormularyRecord
  it.each([
    [undefined, 'Not listed anywhere on the outpatient pharmacy PDL -- this agent is an in-office/infusion-center administered drug'],
    [undefined, 'Not present anywhere on this pharmacy drug list, so no PA/ST/tier flag applies'],
    [undefined, 'Billed as a physician-administered medical claim, not through the retail pharmacy benefit'],
    [undefined, 'Covered under the medical benefit only (not the retail pharmacy benefit)'],
    [undefined, 'Not on the retail pharmacy formulary — administered and billed under the medical benefit'],
    ['Medical benefit (buy-and-bill) — not listed on the pharmacy PDL; covered subject to PA criteria', undefined],
    ["Carved out to FFS (CF '#' p.50); MPPL coverage not in cached documents", undefined],
    ['Common Formulary: carved out to fee-for-service (#)', undefined],
    ['Not recorded in either document for BPH', undefined],
    ['Not PDL-managed (class not listed on NYRx PDL)', undefined],
  ])('unconfirmed: %s | %s', (tier, restriction) => expect(coverageUnconfirmed(rec(tier, restriction))).toBe(true))
  it.each([
    ['Not preferred; PA required (printed p. 63)', 'Not preferred: prior authorization required under Arkansas Medicaid policy'],
    ['Not tiered on MHDL. Generic ezetimibe has no PA flag', undefined],
    ['Not on PDL (considered Preferred per PDL p.1)', undefined],
    ['Not stated on PDL (no tier column; PA flag only)', undefined],
    ['Not listed in any PDP/CDRP/DUR/BLTG program section — covered without PA restriction', undefined],
    ['Tier 1', 'Quantity limit 30 per 30 days'],
  ])('still a plain answer: %s | %s', (tier, restriction) => expect(coverageUnconfirmed(rec(tier, restriction))).toBe(false))
})

it('no record whose tier or restriction opens with "not listed/found/carried" or "medical benefit" reads as confirmed (all 30 jurisdictions)', () => {
  const opens = /^(?:not (?:listed|present|found|itemized|carried|billed)\b|medical benefit\b|carved out\b)/i
  const missed: string[] = []
  for (const g of (data as unknown as Formulary).guides)
    for (const r of g.records) {
      if (r.noCoveredAgent || r.verification === 'example') continue
      const text = [r.tier, r.preferredRestriction].filter((t): t is string => !!t && opens.test(t) && !/considered preferred|covered without/i.test(t))
      // a note that states a PA requirement (medical-benefit PA under a named policy) is a PA, not an unknown
      if (text.length && !coverageUnconfirmed(r) && !statesPaRequired(r)) missed.push(`${g.id}/${r.payerId}/${r.classId}: ${text[0]!.slice(0, 60)}`)
    }
  expect(missed).toEqual([])
})

it('records that state a PA, exception or coverage fact keep their status; only a bare "not carried" note is unconfirmed (named cases)', () => {
  const rec = (g: string, p: string, c: string) => {
    const r = (data as unknown as Formulary).guides.find((x) => x.id === g)?.records.find((x) => x.payerId === p && x.classId === c)
    expect(r, `${g}/${p}/${c}`).toBeTruthy()
    return r!
  }
  // stated requirement: medical necessity, formulary exception, "would require PA as non-formulary", exception process
  const stated: [string, string, string][] = [
    ['pa-osteoporosis', 'highmark-bcbs', 'iv-bisphosphonate'],
    ['il-osteoporosis', 'countycare', 'iv-bisphosphonate'],
    ['il-osteoporosis', 'countycare', 'rankl-inhibitor'],
    ['il-osteoporosis', 'countycare', 'anabolic'],
    ['il-osteoporosis', 'countycare', 'serm'],
    ['ca-osteoporosis', 'medi-cal-rx', 'rankl-inhibitor'],
    ['ca-osteoporosis', 'medi-cal-rx', 'anabolic'],
    ['ca-menopause', 'kaiser-permanente-ca', 'combo'],
    ['il-osteoporosis', 'molina-il', 'iv-bisphosphonate'],
    ['ny-osteoporosis', 'ny-anthem-bcbs', 'iv-bisphosphonate'],
  ]
  for (const [g, p, c] of stated) expect(coverageUnconfirmed(rec(g, p, c)), `${g}/${p}/${c}`).toBe(false)
  // stated coverage: preferred without PA, or every covered drug stays available
  for (const [g, p, c] of [['va-osteoporosis', 'sentara-commercial', 'rankl-inhibitor'], ['ny-antidepressants', 'ny-medicaid', 'bupropion'], ['ny-hypertension', 'ny-medicaid', 'thiazide']] as const)
    expect(coverageUnconfirmed(rec(g, p, c)), `${g}/${p}/${c}`).toBe(false)
  // names the benefit but states no requirement
  for (const [g, p, c] of [['md-osteoporosis', 'carefirst', 'iv-bisphosphonate'], ['ma-osteoporosis', 'harvardpilgrim', 'iv-bisphosphonate'], ['ga-osteoporosis', 'uhc-ga', 'iv-bisphosphonate']] as const)
    expect(coverageUnconfirmed(rec(g, p, c)), `${g}/${p}/${c}`).toBe(true)
})

it('reads a pick off the PDL as covered when the record says so, and Illinois Non-Preferred PCSK9 rows as PA', () => {
  const rec = (g: string, p: string, c: string) =>
    (data as unknown as Formulary).guides.find((x) => x.id === g)!.records.find((x) => x.payerId === p && x.classId === c)!
  const off = (tier: string) => ({ ...record, tier, preferredRestriction: undefined, preferredPaRequired: undefined }) as FormularyRecord
  for (const tier of ['Not a PDL class; covered on the Connecticut Medicaid formulary (no PDL status)', 'Not a PDL class (HIV/AIDS drugs exempt from PA)'])
    expect(coverageUnconfirmed(off(tier)), tier).toBe(false)
  for (const tier of ['Not a PDL class', 'Not a PDL class; coverage not confirmed', 'Not a PDL class; PA required, coverage for weight loss not confirmed'])
    expect(coverageUnconfirmed(off(tier)), tier).toBe(true)
  const pcsk9 = rec('il-lipids', 'aetna-better-health-il', 'pcsk9')
  expect(preferredPaItem(pcsk9)).toBeTruthy()
  for (const a of pcsk9.alternatives ?? []) expect(alternativeBarrier(a.note), a.drug).toBe('pa')
})

// "By medication" labels any pick that has a preferredRestriction "Plan restriction", so the sentence saying
// the class is covered belongs in the tier and the verification note.
it('keeps coverage statements out of preferredRestriction on Virginia fee-for-service off-PDL picks', () => {
  const intentional = ['va-sleep-anxiety/va-medicaid-ffs/benzodiazepine']
  const offPdl = (data as unknown as Formulary).guides.flatMap((g) =>
    g.stateCode === 'VA'
      ? g.records
          .filter((r) => r.payerId === 'va-medicaid-ffs' && r.tier?.startsWith('Not a Virginia PDL class'))
          .map((r) => ({ key: `${g.id}/${r.payerId}/${r.classId}`, restriction: r.preferredRestriction }))
      : [])
  expect(offPdl.length).toBeGreaterThan(intentional.length)
  expect(offPdl.filter((r) => r.restriction).map((r) => r.key)).toEqual(intentional)
})

describe('an age or diagnosis approval is never "no PA"', () => {
  const records = (data as unknown as Formulary).guides.flatMap((g) => g.records.map((record) => ({ at: `${g.id}/${record.payerId}/${record.classId}`, record })))

  it('marks a pick that needs approval for some patients', () => {
    const missed = records.filter(({ record }) =>
      /PA only (for )?(members |patients )?(under|age)|PA (is )?required (only )?(for|under)[^.;]{0,30}(under|younger than) (age )?\d|under age \d|PA applies only|\(AutoPA\)|No PA when the diagnosis|with no Alzheimer's diagnosis need/i.test(`${record.tier ?? ''} ${record.preferredRestriction ?? ''}`) &&
      !record.noCoveredAgent && !record.preferredPaConditional && !preferredNeedsPa(record))
    expect(missed.map((r) => r.at)).toEqual([])
  })

  it('reads the same condition on an alternative', () => {
    const missed = records.flatMap(({ at, record }) =>
      (record.alternatives ?? [])
        .filter((a) => /no PA (if|when (the|AutoPA)|for adults 18)|\(AutoPA criteria\)|No PA for members \d|diagnosis criterion/i.test(a.note ?? '') && !alternativeBarrier(a.note))
        .map((a) => `${at}: ${a.note}`))
    expect(missed).toEqual([])
  })
})

describe('a step that can be met without a request', () => {
  it('is recorded as a step, not as prior authorization', () => {
    const onlyIfUnmet = /PA (?:applies|required) if (?:the )?step is not met/i
    const wrong = (data as unknown as { guides: { id: string; records: FormularyRecord[] }[] }).guides.flatMap((g) =>
      g.records.flatMap((r) =>
        r.paRequired.filter((p) => onlyIfUnmet.test(p.reason) && p.outcome !== 'step').map((p) => `${g.id}/${r.payerId}/${r.classId}: ${p.drug}`),
      ),
    )
    expect(wrong).toEqual([])
  })
})

describe('a preferred product', () => {
  it('has no criterion that says a preferred product must be ruled out first', () => {
    const wrong = (data as unknown as { guides: { id: string; records: FormularyRecord[] }[] }).guides.flatMap((g) =>
      g.records.flatMap((r) => {
        const entries = [{ drug: 'pick', criteria: r.preferredCriteria }, ...r.paRequired.filter((p) => p.planPreferred)]
        return entries.filter((e) => e.criteria?.some((c) => /unable to take a preferred/i.test(c))).map((e) => `${g.id}/${r.payerId}/${r.classId}: ${e.drug}`)
      }),
    )
    expect(wrong).toEqual([])
  })
})

describe('preferredAlternatives leaves out what a note does not make preferred', () => {
  const tresiba = () => {
    const record = (data as unknown as Formulary).guides
      .find((g) => g.id === 'il-diabetes')!.records.find((r) => r.payerId === 'il-medicaid' && r.classId === 'insulin')!
    return preferredAlternatives(record, record.paRequired.find((p) => p.drug.startsWith('Tresiba'))!)
  }

  it('a Tresiba appeal on Illinois Medicaid names the U-500 KwikPen and not the unconfirmed vial', () => {
    expect(tresiba()).toContain('Humulin R U-500 KwikPen')
    expect(tresiba()).not.toContain('Humulin R U-500 vial')
  })

  it.each([
    'Covered without PA (no preferred designation printed)',
    'Listed; no PA or preferred status printed (PDL p. 33)',
    'No requirements. The state list does not rank it preferred (PDL p.48).',
    'Tier 4, QL, no PA; higher tier than the preferred generic',
    'Brand; no PA when written as such, because the equivalent generic is preferred',
  ])('"%s"', (note) => {
    const record = { preferredAgent: { inn: 'A' }, alternatives: [{ drug: 'B', note, sourceIds: [] }], paRequired: [] }
    expect(preferredAlternatives(record as unknown as FormularyRecord, { drug: 'C' } as PaItem)).toEqual(['A'])
  })
})
