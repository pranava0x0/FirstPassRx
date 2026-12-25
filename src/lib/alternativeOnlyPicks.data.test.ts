// A class description that names a drug as an alternative only is telling the gather not to pick it.
// Buspirone was the benzodiazepine pick on six Medicaid plans until this test existed.
import { describe, expect, it } from 'vitest'
import data from '../data/formulary.json'
import type { Formulary } from '../types/formulary'

// Typed, because the type TypeScript infers from the JSON itself stops resolving as states are added.
const formulary = data as unknown as Formulary

/** Per class: the words the description uses (checked against it), and what the pick must not be. */
const ALTERNATIVE_ONLY: Record<string, { named: string[]; pick: RegExp }> = {
  benzodiazepine: { named: ['buspirone', 'hydroxyzine'], pick: /buspirone|buspar|hydroxyzine|vistaril|atarax/i },
  'z-drug': { named: ['ramelteon', 'doxepin'], pick: /ramelteon|rozerem|doxepin|silenor/i },
  'oral-corticosteroid': { named: ['Hemady', 'Deflazacort', 'vamorolone'], pick: /hemady|deflazacort|emflaza|vamorolone|agamree/i },
  'abx-cdiff': { named: ['Metronidazole'], pick: /metronidazole/i },
  'loop-diuretic': { named: ['Furoscix', 'Lasix ONYU'], pick: /furoscix|onyu|subcutaneous/i },
  'bph-5ari': { named: ['dutasteride/tamsulosin', 'finasteride/tadalafil'], pick: /jalyn|entadfi|tamsulosin|tadalafil/i },
  'aldosterone-antagonist': { named: ['Finerenone'], pick: /finerenone|kerendia/i },
  'jak-inhibitor': { named: ['apremilast'], pick: /apremilast|otezla/i },
  arb: { named: ['HCTZ', 'amlodipine'], pick: /hctz|hydrochlorothiazide|amlodipine/i },
  'thyroid-t3-ndt': { named: ['Levothyroxine'], pick: /levothyrox|synthroid|levoxyl|unithroid/i },
  'cholinesterase-inhibitor': { named: ['Memantine'], pick: /memantine|namenda/i },
}

/** Descriptions with the same words that describe the class itself, so no drug is ruled out. */
const DESCRIBES_THE_CLASS: Record<string, string> = {
  'rankl-inhibitor': 'denosumab, the class itself, is the alternative to bisphosphonates',
}

/** Reviewed picks that stand, keyed "guideId/payerId/classId", each with its reason. */
const REVIEWED: Record<string, string> = {}

const WORDING = /\balternatives?\b|never (?:the|this class's|a) pick|not the pick/i

const classes = formulary.guides.flatMap((g) => g.classes)
const offends = (classId: string, pick: string) => ALTERNATIVE_ONLY[classId]?.pick.test(pick) ?? false
const offenders = formulary.guides.flatMap((g) =>
  g.records
    .filter((r) => offends(r.classId, `${r.preferredAgent.inn} ${r.preferredAgent.brand ?? ''}`))
    .map((r) => ({ key: `${g.id}/${r.payerId}/${r.classId}`, pick: r.preferredAgent.inn })),
)

describe('no pick is a drug its class names as an alternative only', () => {
  it('flags such a pick', () => {
    expect(offends('benzodiazepine', 'Buspirone HCl ')).toBe(true)
    expect(offends('benzodiazepine', 'Alprazolam ')).toBe(false)
    expect(Object.keys(ALTERNATIVE_ONLY).filter((id) => !classes.some((c) => c.id === id))).toEqual([])
  })

  it('holds across every plan', () => {
    expect(offenders.filter((o) => !REVIEWED[o.key]).map((o) => `${o.key}: ${o.pick}`)).toEqual([])
    expect(Object.keys(REVIEWED).filter((key) => !offenders.some((o) => o.key === key))).toEqual([])
  })

  it('has a rule for every description that uses that wording, naming what the description names', () => {
    const unruled = classes.filter((c) => WORDING.test(c.description) && !ALTERNATIVE_ONLY[c.id] && !DESCRIBES_THE_CLASS[c.id])
    expect([...new Set(unruled.map((c) => c.id))]).toEqual([])
    const stale = classes.flatMap((c) =>
      (ALTERNATIVE_ONLY[c.id]?.named ?? []).filter((n) => !c.description.toLowerCase().includes(n.toLowerCase())).map((n) => `${c.id}: ${n}`),
    )
    expect([...new Set(stale)]).toEqual([])
  })
})
