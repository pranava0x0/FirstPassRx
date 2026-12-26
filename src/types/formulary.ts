// Single source of truth for the formulary data shape.
// src/data/formulary.json is validated against these types at load time
// (src/lib/formulary.ts) so a malformed PR fails loud, not silent.

// Ids are guide-scoped now — each guide declares its own payers and classes — so these are
// open strings validated at load (src/lib/formulary.ts) rather than a fixed union. The aliases
// stay for readability at call sites that pass a payer/class id around.
export type ClassId = string

export type PayerId = string

export type SourceType = 'gov' | 'payer' | 'pbm' | 'manufacturer' | 'guideline' | 'reference'

/**
 * How well a cell is backed by its cited source:
 *  - verified: the preferred agent + key restriction were read directly off the cited document.
 *  - partial:  the cited formulary is the correct, current source, but the exact value is inferred.
 *  - example:  illustrative; the source is the right formulary family but the value is unconfirmed.
 */
export type Verification = 'verified' | 'partial' | 'example'

/** A citable source. Every claim in the app points at one or more of these. */
export interface Reference {
  id: string
  label: string
  publisher: string
  type: SourceType
  url: string
  /** The document's own effective/revision date, if shown. */
  effectiveDate?: string
  /** When we captured it (ISO date). Distinct from effectiveDate (AGENTS.md). */
  accessed: string
}

/** A plain-language definition for a clinical term, shown on a dotted-underline tap. */
export interface GlossaryTerm {
  term: string
  short: string
  definition: string
  sourceIds?: string[]
}

export interface PayerMeta {
  id: PayerId
  name: string
  shortName: string
  /** Plain-language note a patient recognizes ("a.k.a. …"). */
  aka?: string
  /** Pharmacy benefit manager, when known (drives where PA actually routes). */
  pbm?: string
  /** Exact benefit product represented by this formulary (not merely the carrier). */
  productName: string
  /** Market segment whose benefit design this product uses. */
  marketSegment: 'medicaid-ffs' | 'medicaid-mco' | 'commercial-exchange' | 'commercial-employer' | 'medicare-part-d'
  /** Stable formulary/document identifier shown by the publisher. */
  formularyId: string
  formularyUrl: string
  paPolicyUrl?: string
  /** Where a pharmacy PA request for this plan goes. Only channels read off the plan's own form,
   *  policy, or provider page; each needs sourceIds. Omit rather than guess. */
  paSubmission?: PaSubmission
  sourceIds: string[]
}

export interface PaSubmission {
  fax?: string
  phone?: string
  /** Plan PA portal host/URL. */
  portal?: string
  /** Electronic PA network(s) the plan accepts, e.g. "CoverMyMeds (OptumRx)". */
  epa?: string
  /** One line of routing context, e.g. which MCOs use a different intake. */
  note?: string
  sourceIds: string[]
}

export interface ClassMeta {
  id: ClassId
  /** Clinical label, e.g. "ICS/LABA (Combo)". */
  name: string
  /** Compact label for the selector. */
  shortName: string
  /** Plain-language label a patient understands, e.g. "Daily combo controller". */
  plainName: string
  /** Clinical one-liner. */
  description: string
  /** Patient-language one-liner. */
  plainDescription: string
  /** What it treats, e.g. "Asthma & COPD" or "COPD only". */
  indication?: string
  comingSoon?: boolean
  sourceIds: string[]
}

export interface PreferredAgent {
  /** Generic / chemical name, e.g. "Budesonide/formoterol". */
  inn: string
  /** Brand name, or null if prescribed generically. Required when boglActive is true. */
  brand: string | null
  genericAvailable: boolean
  /** Strength string, e.g. "160/4.5 mcg". */
  strength: string
  /** Clinical directions for display, e.g. "2 puffs twice daily". */
  sig: string
  /** Shorthand directions for EHR paste, e.g. "2 puffs BID". */
  sigShort: string
  /** Plain-language reading a patient understands, e.g. "two puffs, morning and night". */
  plainSig: string
  /** Set by some gathers. The app reads only the record's `boglActive`, so validate() requires that too. */
  boglActive?: boolean
}

/** A drug that won't ship clean for this payer/class, with the reason it rejects. */
export interface PaItem {
  drug: string
  sourceIds: string[]
  /** The plan's own approval criteria for THIS drug, each a plain statement a prescriber can
   *  answer ("Asthma diagnosis AND tried both Arnuity Ellipta and QVAR RediHaler"). From the
   *  plan's PA policy; needs criteriaSourceIds. Omit when the policy hasn't been read. */
  criteria?: string[]
  /** Whether meeting ANY one criterion suffices ("any") or ALL are required ("all"). */
  criteriaMode?: 'any' | 'all'
  criteriaSourceIds?: string[]
  /** A true coverage barrier; covered higher-tier/non-preferred choices belong in alternatives. */
  outcome: 'pa' | 'step' | 'nonformulary'
  /** The plan's list prints this drug as preferred, but the reason does not open by saying so.
   *  preferredAlternatives() lists it with the plan's preferred agents. Omit otherwise. */
  planPreferred?: true
  /** Short human-readable reason, e.g. "PA required" or "Non-formulary". */
  reason: string
}

/** Another in-class agent that IS covered (besides the first-pass pick) — the rest of the ladder. */
export interface AltItem {
  drug: string
  sourceIds: string[]
  /** Why it's still fine to prescribe, e.g. "preferred · no PA", "Tier 2", "generic". */
  note?: string
  /** The name a plan's criteria use for this drug ("insulin lispro"). A request whose criteria name it lists this
   *  as a trial row, though the plan's list does not call it preferred. */
  trialDrug?: string
}

export interface FormularyRecord {
  /** Collection scope is unverified; positive source-backed listings remain distinct from missing rows. */
  sourceCompleteness?: { status: 'unverified'; reason: string; sourceIds: string[] }

  payerId: PayerId
  classId: ClassId
  preferredAgent: PreferredAgent
  /**
   * Restriction the PREFERRED agent itself carries (e.g. "PA required — plan's T2D clinical
   * criteria" or "Step therapy: metformin first"). When set, the UI must NOT claim the plan
   * covers this drug without prior authorization — even the first-pass pick needs sign-off.
   * Omit when the preferred agent ships clean.
   */
  preferredRestriction?: string
  /** The plan's own approval criteria for the preferred agent when it carries a restriction (same
   *  rules as PaItem.criteria: answerable statements, an exact mode, and a source). */
  preferredCriteria?: string[]
  preferredCriteriaMode?: 'any' | 'all'
  preferredCriteriaSourceIds?: string[]
  /**
   * Explicit answer to "does the preferred agent ITSELF need plan sign-off?", set when the
   * restriction text also describes another product (e.g. "the brand requires PA; the generic is
   * covered without PA", or "PA unless dispensed under the brand's labeler" on a brand pick).
   * Overrides the keyword scan of preferredRestriction in preferredNeedsPa().
   */
  preferredPaRequired?: boolean
  /**
   * The pick needs sign-off for some patients only (an age group, an indication, later refills, an
   * interaction). preferredNeedsPa() stays false; the card says so and offers the request. A dose
   * or quantity ceiling alone is not this. preferredRestriction states the condition.
   */
  preferredPaConditional?: boolean
  /**
   * True when NO drug in this class appears on the plan's list: either a documented exclusion
   * (e.g. weight-loss drugs) or a class the list doesn't manage (some Medicaid PDLs). preferredAgent
   * is then only the class's reference drug; the UI must not recommend it, and must not claim
   * coverage either way. preferredRestriction (required) says which case it is, quoting the source.
   */
  noCoveredAgent?: boolean
  boglActive: boolean
  boglNote: string | null
  /** Other covered agents in this class (the middle of the coverage ladder). Optional. */
  alternatives?: AltItem[]
  paRequired: PaItem[]
  stepTherapy: string | null
  /**
   * The insurance cost of the preferred agent, as a formulary tier/copay-level statement
   * (not a dollar amount — actual copay depends on the member's plan/deductible). e.g.
   * "Tier 1 · preferred generic (lowest copay)", "Standard generic benefit · flat Medicaid copay".
   * Optional: omit when the source doesn't state a tier (the UI shows "depends on your plan").
   */
  tier?: string
  verification: Verification
  /** One line on what is and isn't confirmed for this cell. */
  verificationNote: string
  sourceIds: string[]
  /** Sources supporting preferred agent, alternatives, and tier. */
  coverageSourceIds: string[]
  /** Sources supporting PA, step-therapy, non-formulary, and BOGL claims. */
  restrictionSourceIds: string[]
  lastReviewed: string
}

/** Global app meta — shared across every guide. */
export interface AppMeta {
  title: string
  disclaimer: string
  version: string
  /** Which guide loads first (must match a guides[].id). */
  defaultGuideId: string
}

/**
 * One self-contained guide = a region × therapeutic area, with its own payers, classes,
 * data, sources, and the copy that makes the masthead/labels read right for that domain.
 * The top-level toggle swaps between guides.
 */
export interface Guide {
  id: string
  /** Short label for the top-level toggle, e.g. "MA · Inhalers". */
  label: string
  /** Stable state key for the state selector, e.g. "MA". Distinct from the region display string. */
  stateCode: string
  /** Region/jurisdiction, e.g. "Massachusetts". */
  region: string
  /** Stable topic key for the prescription-type selector, e.g. "inhalers". */
  topicId: string
  /** Short display label for the prescription-type selector, e.g. "Inhalers". */
  topic: string
  /** Legend for the class selector, e.g. "Inhaler type" / "Hormone type". */
  classNoun: string
  /** Singular noun for a product in this guide, e.g. "inhaler" / "medication". Used in patient copy. */
  unitNoun: string
  /** Masthead one-liner, e.g. "Pick a plan and inhaler class. Start with the green answer." */
  tagline: string
  dataStatus: 'sample' | 'mixed' | 'verified'
  lastUpdated: string
  /** When the dataset was captured against its sources. */
  capturedAt: string
  payers: PayerMeta[]
  classes: ClassMeta[]
  references: Reference[]
  glossary: GlossaryTerm[]
  records: FormularyRecord[]
}

export interface Formulary {
  meta: AppMeta
  guides: Guide[]
}
