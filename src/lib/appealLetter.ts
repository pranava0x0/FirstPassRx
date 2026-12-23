import type { ClassMeta, FormularyRecord, PaItem, PayerMeta } from '../types/formulary'
import {
  EMPTY_PRESCRIBER,
  clinicalBody,
  contactLine,
  diagnosisPhrase,
  fill,
  hasPriorTrial,
  letterHeader,
  patientLines,
  preferredAlternatives,
  withBlank,
  type PaRequestInput,
  type Prescriber,
} from './paRequest'
import { letterLawLines, type PaRules } from './paRules'

const BARRIER_LABEL: Record<PaItem['outcome'], string> = {
  pa: 'prior authorization',
  step: 'step therapy',
  nonformulary: 'non-formulary status',
}

function nextAppealStep(payer: PayerMeta): string {
  if (payer.marketSegment === 'medicare-part-d') {
    return 'If this redetermination is denied, I intend to request reconsideration by the Medicare Part D Independent Review Entity. Please include the required filing instructions and deadline in the decision notice.'
  }
  if (payer.marketSegment === 'medicaid-ffs' || payer.marketSegment === 'medicaid-mco') {
    return 'If this appeal is denied, I intend to request the applicable state Medicaid fair-hearing review. Please include the required filing instructions and deadline in the decision notice.'
  }
  return 'If this internal appeal is denied, I intend to request an independent external review. Please include the required filing instructions and deadline in the decision notice.'
}

/**
 * A pre-filled PA appeal letter for one blocked drug, built from data already on the cell
 * (reject reason, step-therapy text, the plan's own preferred alternatives, payer/PBM) plus
 * placeholders the patient/prescriber fill in (member ID, denial reference, codes, clinical
 * history) — the app holds no patient data.
 *
 * Structure follows published patient-advocacy and regulator templates and checklists:
 * Patient Advocate Foundation's "Sample Appeal Letter for Pre-Authorization Denial"
 * (patientadvocate.org), the Washington OIC appeals guide (insurance.wa.gov), and the
 * ACA internal-appeal / external-review framework (healthcare.gov). Beyond the original
 * template this adds: expedited-appeal language, the tried-and-failed alternatives list
 * (pre-filled with this plan's own preferred agents), denial-code and ICD-10 placeholders,
 * a pointer at the plan's own coverage criteria, decision-timeframe language, and the
 * external-review reservation. The patient's letter stays separate from — but references —
 * the prescriber's attached Letter of Medical Necessity.
 *
 * Deadlines vary by plan type (ACA commercial vs. Medicaid vs. Medicare Part D), so the
 * letter carries placeholders and points at the denial letter rather than baking one number.
 */
export function buildAppealLetter(
  record: FormularyRecord,
  item: PaItem,
  payer: PayerMeta,
  drugClass: ClassMeta,
  /** The shared worksheet, when filled: diagnosis, denial details and urgency carry over. */
  input?: PaRequestInput,
): string {
  void drugClass
  const barrierLabel = BARRIER_LABEL[item.outcome]
  const condition = input ? diagnosisPhrase(input.diagnosis) : ''
  // Quoted, then followed by our own period: drop the notice's closing period so it isn't doubled.
  const denialReason = input?.denial.reason.trim().replace(/[.\s]+$/, '')
  const lines = [
    '[Date]',
    '',
    payer.name,
    'Appeals and Grievances Department',
    '[Appeals address — from your denial letter or member handbook]',
    '',
    `RE: Internal appeal — coverage denial of ${item.drug}`,
    '[Patient Name]',
    '[Member ID]',
    input?.denial.reference.trim() || '[Reference # on Denial Letter]',
    '[Patient Date of Birth]',
    'Denial code(s): [code(s) listed on the denial letter, if any]',
    `Diagnosis: ${input?.diagnosis.trim() || '[ICD-10 code and name, from your prescriber]'}`,
    '',
    `To Whom It May Concern at ${payer.name}:`,
    '',
    `My name is [Patient Name] and I am a member of ${payer.name}${payer.pbm ? ` (pharmacy benefits administered by ${payer.pbm})` : ''}. ` +
      `I am writing to appeal the ${barrierLabel} denial of coverage for ${item.drug}, prescribed for my ${condition || '[condition]'}. ` +
      `I received a denial letter dated ${input?.denial.date.trim() || '[date]'} stating: ${denialReason ? `"${denialReason}"` : '[the denial reason, copied exactly from the letter]'}. ` +
      `Please treat this letter as a formal ${appealLevel(payer)} of that decision.`,
    '',
    ...(input?.expedited
      ? [
          'I request an EXPEDITED appeal. My prescriber has determined that waiting for the standard ' +
            'review timeframe could seriously jeopardize my health, and a supporting statement is enclosed.',
          '',
        ]
      : []),
  ]
  // record.stepTherapy is a class-wide note (it can describe more than one drug's requirement --
  // e.g. one blurb covering both Tudorza's and Yupelri's distinct step rules), so it's only safe
  // to surface for a "step" outcome, and framed as class-wide rather than asserted as this drug's.
  if (item.outcome === 'step' && record.stepTherapy) {
    lines.push(`Step therapy on file with the plan for this drug class: ${record.stepTherapy}`, '')
  }
  // The tried-and-failed list is the strongest medical-necessity argument. Pre-fill it with the
  // plan's own preferred alternatives for this class so the reviewer sees their formulary's
  // agents addressed one by one; the patient/prescriber fills in dates and outcomes.
  // Only drugs the plan itself marks preferred; `alternatives` also holds higher-tier and
  // non-preferred covered drugs, which the letter must not call "preferred".
  const altNames = preferredAlternatives(record, item)
  lines.push(
    "The plan's preferred alternatives for this drug class, and why each was not effective or " +
      'not clinically appropriate for me (dates and outcomes below; clinical detail is in the ' +
      'enclosed Letter of Medical Necessity). [Delete any listed drug that is not the same kind ' +
      'of medication as the one denied — e.g. keep only basal insulins when appealing a basal ' +
      'insulin denial:]',
    ...(altNames.length > 0
      ? altNames.map(
          (name, i) =>
            `${i + 1}. ${name} — [dates tried and outcome, or reason it is not clinically appropriate]`,
        )
      : ['1. [Formulary alternative — dates tried and outcome, or reason it is not clinically appropriate]']),
    '',
    'I am currently under the care of [Prescriber Name] at [Practice/Facility Name]. ' +
      'My prescriber has attached a Letter of Medical Necessity explaining why this medication ' +
      'is clinically appropriate for me — including any prior treatments tried, why they were not ' +
      'suitable, and any diagnosis or clinical history supporting this request. Please refer to ' +
      'that letter for the full clinical rationale.',
    '',
    "Please review this appeal against the plan's own written coverage criteria for this " +
      `medication: [medical policy / criteria name and number, if listed on the denial letter]` +
      `${payer.paPolicyUrl ? ` (plan PA policy: ${payer.paPolicyUrl})` : ''}. ` +
      'If the denial relied on any criterion outside that policy, please identify it in your response.',
    '',
    'Please issue a written decision within the timeframe my plan is required to meet for ' +
      'pre-service appeals [see your denial letter for the deadline that applies to this plan; ' +
      '72 hours if expedited]. ' +
      nextAppealStep(payer),
    '',
    `Please contact me at [Patient Phone] or my prescriber at [Prescriber Phone] if you need any ` +
      'additional information to complete this review. Thank you for your time and attention to this matter.',
    '',
    'Respectfully,',
    '[Patient Name]',
    '[Patient Address]',
    '',
    'Enclosures:',
    '1. Denial letter from plan',
    "2. Prescriber's Letter of Medical Necessity",
    '3. Relevant medical records (including records of the alternatives tried)',
  )
  if (payer.paPolicyUrl) {
    lines.push(`4. Plan PA policy: ${payer.paPolicyUrl}`)
  }
  lines.push('', 'CC: [Prescriber Name]')
  return lines.join('\n')
}

/** The level of review a prescriber asks for after a denial, in each program's own term. */
export function appealLevel(payer: PayerMeta): string {
  if (payer.marketSegment === 'medicare-part-d') return 'redetermination'
  if (payer.marketSegment === 'medicaid-ffs' || payer.marketSegment === 'medicaid-mco') return 'appeal'
  return 'internal appeal'
}

/** Filing window to state in the UI; the denial notice's own deadline governs. */
export function appealWindow(payer: PayerMeta): string {
  if (payer.marketSegment === 'medicare-part-d') {
    return 'Part D: request a redetermination within 65 days of the denial notice. The plan decides in 7 days (72 hours expedited). A prescriber can file it for the patient (42 CFR 423.580–423.590).'
  }
  if (payer.marketSegment === 'medicaid-ffs' || payer.marketSegment === 'medicaid-mco') {
    return 'Medicaid: the deadline and form are on the denial notice. A managed care plan’s internal appeal comes before a state fair hearing.'
  }
  return 'Commercial: the denial notice states the deadline (often 180 days for ACA plans). Offer a peer-to-peer call first: some plans close that option once new records are submitted.'
}

/**
 * Prescriber-written appeal after a denial, built from the same worksheet as the PA request:
 * it quotes the plan's stated reason, then answers it with the criteria, history and findings
 * already entered. Written fresh rather than resending the original letter, per payer and
 * manufacturer appeal guides (research trail: docs/research/pa-drafting/letter-quality-2026-12.md).
 */
export function buildPrescriberAppeal(
  item: PaItem,
  payer: PayerMeta,
  input: PaRequestInput,
  prescriber: Prescriber = EMPTY_PRESCRIBER,
  date = '[Date]',
  /** Verified state law for this plan (paRules.ts); null while loading. */
  rules: PaRules | null = null,
): string {
  const level = appealLevel(payer)
  const dx = diagnosisPhrase(input.diagnosis)
  const denialDate = fill(input.denial.date, '[denial date]')
  const reason = input.denial.reason.trim()
  const lines = [
    ...(input.expedited ? [`EXPEDITED ${level.toUpperCase()} REQUESTED`, ''] : []),
    ...letterHeader(payer, prescriber, date, '[Appeals fax or address from the denial notice]', payer.marketSegment === 'medicare-part-d' ? 'Part D redeterminations' : 'pharmacy appeals'),
    '',
    `RE: Request for ${level}: denial of ${item.drug}`,
    `Denial dated ${denialDate} · Reference ${fill(input.denial.reference, '[reference number on the notice]')}`,
    ...patientLines(input),
    '',
    `I am requesting ${/^[aeiou]/i.test(level) ? 'an' : 'a'} ${level} of the ${denialDate} decision denying ${item.drug} for my patient${dx ? ` with ${dx}` : ''}. I am the prescriber and am filing on the patient’s behalf.`,
    '',
    `The plan's stated reason: ${reason ? `"${reason}"` : '[Copy the denial reason exactly as the notice words it]'}`,
    '',
    'Response to that reason, point by point:',
    '',
    ...clinicalBody(item, payer, input),
    ...withBlank(letterLawLines(rules, item, input.expedited, 'appeal', hasPriorTrial(input.steps))),
  ]
  if (input.denial.newInfo.trim()) {
    lines.push(`New since the original request: ${input.denial.newInfo.trim()}`, '')
  }
  lines.push(
    `Please reverse the denial and approve ${item.drug} for ${fill(input.duration, '[duration]')}. ` +
      'If the denial is upheld, please send the clinical criteria applied and the reviewing clinician’s specialty, ' +
      'and include the instructions and deadline for the next level of review. ' +
      contactLine(prescriber),
    '',
    `Enclosures: the denial notice; chart notes and results supporting the points above${input.denial.newInfo.trim() ? '; the new information listed' : ''}`,
    '',
    'I attest that the information above is accurate and supported by the medical record.',
    '',
    'Signature: ______________________________',
    `${[prescriber.name.trim(), prescriber.credentials.trim()].filter(Boolean).join(', ') || '[Prescriber name, credentials]'} · NPI ${fill(prescriber.npi, '[NPI]')} · ${date}`,
  )
  if (payer.paPolicyUrl) lines.push('', `Plan PA policy: ${payer.paPolicyUrl}`)
  return lines.join('\n')
}
