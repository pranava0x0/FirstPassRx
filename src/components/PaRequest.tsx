import { paDraftKey, usePaDraft } from '../lib/paDrafts'
import { useMemo, useState, useId, useRef } from 'react'
import type { ClassMeta, FormularyRecord, PaItem, PayerMeta } from '../types/formulary'
import { useGuide } from '../lib/formulary'
import {
  REQUEST_KIND_HINT,
  REQUEST_KIND_LABEL,
  buildFaxCover,
  buildPaRequest,
  emptyPaRequest,
  isTrial,
  paChecklist,
  paWarnings,
  partitionPaCriteria,
  requestTitle,
  submissionLine,
  withKind,
  type CriterionStatus,
  type PaRequestInput,
  type RequestKind,
  type StepEntry,
  type StepOutcome,
} from '../lib/paRequest'
import { ICD10_RELEASE, icd10For } from '../lib/icd10'
import { PAGE_COUNT } from '../lib/letterPdf'
import { usePrescriber } from '../lib/prescriber'
import { usePaGuidance } from '../lib/paGuidance'
import { LetterOutput } from './LetterOutput'
import { PaLawNotes } from './PaLawNotes'
import { clockFor, stepLawFor, usePaRules } from '../lib/paRules'
import { PrescriberFields } from './PrescriberFields'

/** One tap each; a native select needs two on a phone. The letter keeps the long wording. */
const CRITERION_CHOICES: [Exclude<CriterionStatus, ''>, string][] = [
  ['met', 'Met'],
  ['not-met', 'Not met'],
]
const STEP_CHIP_LABEL: Record<Exclude<StepOutcome, ''>, string> = {
  inadequate: 'Inadequate response',
  adverse: 'Side effects',
  contraindicated: 'Contraindicated',
  'not-appropriate': 'Not appropriate',
  'not-tried': 'Not tried',
}
const KINDS = Object.keys(REQUEST_KIND_LABEL) as RequestKind[]

export const todayLabel = () =>
  new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

/**
 * Prescriber-side PA request builder: a short structured form whose answers fill a letter of
 * medical necessity in the order a reviewer scores it. Prescriber details persist on this
 * device; the worksheet lives in this tab's session only and is never sent anywhere.
 */
export function PaRequest({
  record,
  item,
  payer,
  drugClass,
}: {
  record: FormularyRecord
  item: PaItem
  payer: PayerMeta
  drugClass: ClassMeta
}) {
  const root = useRef<HTMLDivElement>(null)
  const { id: guideId, stateCode, resolveSources } = useGuide()
  const submissionSources = resolveSources(payer.paSubmission?.sourceIds ?? [])
  const criteriaSources = resolveSources(item.criteriaSourceIds ?? [])
  const renewalNotes = partitionPaCriteria(item.criteria).renewal
  const draftKey = paDraftKey(guideId, record, payer, item)
  const [input, setInput, clear] = usePaDraft(draftKey, () => emptyPaRequest(record, item))
  const [prescriber] = usePrescriber()
  const rules = usePaRules(stateCode, payer.marketSegment)
  const { guidance } = usePaGuidance(record.classId)
  const [confirmClear, setConfirmClear] = useState(false)
  const checklist = paChecklist(input, item.criteriaMode ?? 'any')
  const routingKnown = submissionLine(payer) !== '' && submissionSources.length > 0
  if (!routingKnown) checklist.push({ id: 'routing', label: 'Confirm the plan intake channel and required form', done: false })
  const warnings = paWarnings(input)
  const icdOptions = icd10For(record.classId, item.drug)
  // Unique per PA item: suggestions differ by drug, and several PaRequests render per record.
  const listId = `icd10-${useId()}`.replace(/\W+/g, '-')
  const doneCount = checklist.filter((c) => c.done).length
  const date = todayLabel()
  const letter = useMemo(
    () =>
      buildPaRequest(
        record, item, payer, drugClass, input,
        { submission: submissionSources.map((x) => x.url), criteria: criteriaSources.map((x) => x.url) },
        prescriber, date, rules,
      ),
    [record, item, payer, drugClass, input, submissionSources, criteriaSources, prescriber, date, rules],
  )
  const faxCover = payer.paSubmission?.fax ? buildFaxCover(payer, item, prescriber, date, input.kind, PAGE_COUNT) : undefined
  const missing = checklist.filter((c) => !c.done)
  const set = (patch: Partial<PaRequestInput>) => setInput((cur) => ({ ...cur, ...patch }))
  const setCriterion = (i: number, patch: { status?: CriterionStatus; evidence?: string }) =>
    setInput((cur) => ({ ...cur, criteria: cur.criteria.map((c, j) => (j === i ? { ...c, ...patch } : c)) }))
  const setStep = (i: number, patch: Partial<StepEntry>) =>
    setInput((cur) => ({ ...cur, steps: cur.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) }))
  const addStep = () =>
    setInput((cur) => ({ ...cur, steps: [...cur.steps, { drug: '', outcome: '', dates: '', detail: '', custom: true }] }))
  const removeStep = (i: number) => setInput((cur) => ({ ...cur, steps: cur.steps.filter((_, j) => j !== i) }))

  const reviewMissing = (id: string) => {
    let field = id
    if (id === 'request') {
      field = (['regimen', 'quantity', 'daysSupply'] as const).find((key) => !input[key].trim()) ?? 'regimen'
    } else if (id === 'criteria') {
      if (!input.criteria.length) field = 'criteria-policy'
      else {
        let index = input.criteria.findIndex((c) => c.status === 'met' && !c.evidence.trim())
        if (index < 0) index = input.criteria.findIndex((c) => (item.criteriaMode === 'all' ? c.status !== 'met' : c.status === ''))
        if (index < 0) index = 0
        field = `criterion-${index}-${input.criteria[index]!.status === 'met' ? 'evidence' : 'status'}`
      }
    } else if (id === 'steps') {
      if (input.kind !== 'initial') field = 'response'
      else {
        const index = input.steps.findIndex(
          (s) => !s.outcome || (isTrial(s.outcome) && (!s.dates.trim() || !s.detail.trim())) || (!isTrial(s.outcome) && s.outcome !== 'not-tried' && !s.detail.trim()),
        )
        const s = input.steps[index]
        // Every row answered but none argues a plan drug (all "not tried", or an added row
        // without a name): send them to that row, never to an unrelated field.
        const unnamed = input.steps.findIndex((r) => r.custom && r.outcome && !r.drug.trim())
        const firstPlan = input.steps.findIndex((r) => !r.custom)
        field =
          index >= 0
            ? `step-${index}-${!s!.outcome ? 'status' : isTrial(s!.outcome) && !s!.dates.trim() ? 'dates' : 'detail'}`
            : unnamed >= 0
              ? `step-${unnamed}-drug`
              : firstPlan >= 0
                ? `step-${firstPlan}-status`
                : 'rationale'
      }
    }
    const container = root.current?.querySelector<HTMLElement>(`[data-pa-field="${field}"]`)
    const target = container?.querySelector<HTMLElement>('input:checked') ?? container?.querySelector<HTMLElement>('input, textarea') ?? container
    target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: 'center', behavior: 'auto' })
  }

  const stepsLegend =
    input.kind === 'initial'
      ? input.steps.some((s) => !s.custom)
        ? 'The plan prefers these. Answer the ones that apply.'
        : 'Drugs already tried'
      : 'Drugs tried before this one (optional)'

  return (
    <div className="pa-builder" ref={root}>
      <header className="pa-builder__head">
        <p className="pa-builder__title">
          {requestTitle(item, payer, input.kind)}: {item.drug} <span className="pa-builder__for">for {payer.shortName}</span>
        </p>
      </header>

      <fieldset className="pa-kind">
        <legend className="pa-section">Patient’s situation</legend>
        <div className="pa-chips pa-chips--wrap" role="radiogroup" aria-label="Request type">
          {KINDS.map((kind) => (
            <label key={kind} className={`pa-chip${input.kind === kind ? ' is-on' : ''}`}>
              <input
                type="radio"
                name={`${listId}-kind`}
                value={kind}
                checked={input.kind === kind}
                onChange={() => setInput((cur) => withKind(cur, item, kind))}
              />
              {REQUEST_KIND_LABEL[kind]}
            </label>
          ))}
        </div>
        <p className="pa-field__hint">{REQUEST_KIND_HINT[input.kind]}</p>
      </fieldset>

      {payer.paSubmission && routingKnown ? (
        <div className="pa-builder__send">
          <p className="pa-builder__send-label">Send to</p>
          <p className="pa-builder__send-line">
            {submissionLine(payer)
              .split(' · ')
              .map((part, i) => (
                <span key={part}>
                  {i > 0 ? ' · ' : null}
                  <span className="pa-builder__channel">{part}</span>
                </span>
              ))}
          </p>
          {payer.paSubmission.note ? <p className="pa-builder__send-note">{payer.paSubmission.note}</p> : null}
          <SourceLine sources={submissionSources} />
        </div>
      ) : (
        <p className="pa-builder__send-note" data-pa-field="routing" tabIndex={-1}>
          Intake channel and required form are not verified here. Confirm them with the plan before sending.
        </p>
      )}
      <PaLawNotes
        rules={rules}
        clock={clockFor(rules, item)}
        stepLaw={stepLawFor(rules, item, input.steps.some((s) => isTrial(s.outcome) && s.drug.trim() !== ''))}
        commercial={payer.marketSegment === 'commercial-exchange' || payer.marketSegment === 'commercial-employer'}
      />

      <div className="pa-builder__check">
        <p className="pa-builder__score" aria-live="polite">
          <b>
            {doneCount} of {checklist.length}
          </b>{' '}
          things a reviewer checks first
        </p>
        <div className="pa-meter" aria-hidden="true">
          {checklist.map((c) => (
            <span key={c.id} className={c.done ? 'is-done' : undefined} />
          ))}
        </div>
        <ul>
          {checklist.map((c) => (
            <li key={c.id} className={c.done ? 'is-done' : undefined}>
              {c.done ? (
                <>
                  <span aria-hidden="true">✓</span> {c.label}
                  <span className="sr-only"> (done)</span>
                </>
              ) : (
                <button type="button" className="pa-builder__review" onClick={() => reviewMissing(c.id)}>
                  <span className="sr-only">Review: </span>
                  <span aria-hidden="true">○</span>
                  <span>
                    {c.label}
                    <span className="sr-only"> (missing)</span>
                  </span>
                </button>
              )}
            </li>
          ))}
        </ul>
        {warnings.length ? (
          <ul className="pa-warnings" aria-label="Before you send">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <p className="pa-section">Diagnosis and prescription</p>
      <div className="pa-builder__grid">
        <label className="pa-field pa-field--wide">
          <span>Diagnosis (ICD-10)</span>
          <input
            data-pa-field="diagnosis"
            value={input.diagnosis}
            onChange={(e) => set({ diagnosis: e.target.value })}
            placeholder={icdOptions[0] ? `e.g. ${icdOptions[0].code} ${icdOptions[0].label}` : 'ICD-10 code and description'}
            autoComplete="off"
            list={icdOptions.length ? listId : undefined}
          />
          {icdOptions.length ? (
            <datalist id={listId}>
              {icdOptions.map((o) => (
                <option key={o.code} value={`${o.code} ${o.label}`} />
              ))}
            </datalist>
          ) : null}
        </label>
        {icdOptions.length ? (
          <p className="pa-field__hint pa-field--wide">
            Suggestions: {ICD10_RELEASE.version} ·{' '}
            <a href={ICD10_RELEASE.source} target="_blank" rel="noopener noreferrer">
              CMS code file &#8599;
            </a>
          </p>
        ) : null}
        <label className="pa-field pa-field--wide">
          <span>Strength, form, directions</span>
          <input
            data-pa-field="regimen"
            value={input.regimen}
            onChange={(e) => set({ regimen: e.target.value })}
            placeholder={`${item.drug}, dose, how often`}
            autoComplete="off"
          />
        </label>
        <label className="pa-field">
          <span>Quantity</span>
          <input data-pa-field="quantity" value={input.quantity} onChange={(e) => set({ quantity: e.target.value })} inputMode="text" autoComplete="off" placeholder="e.g. 4 pens" />
        </label>
        <label className="pa-field">
          <span>Days supply</span>
          <input data-pa-field="daysSupply" value={input.daysSupply} onChange={(e) => set({ daysSupply: e.target.value })} inputMode="numeric" autoComplete="off" placeholder="e.g. 28" />
        </label>
        <label className="pa-field pa-field--wide">
          <span>Approval length to ask for</span>
          <input value={input.duration} onChange={(e) => set({ duration: e.target.value })} autoComplete="off" placeholder="e.g. 12 months" />
        </label>
      </div>

      {input.criteria.length > 0 ? (
        <fieldset className="pa-steps pa-criteria">
          <legend className="pa-section">
            {input.kind === 'renewal' && renewalNotes.length
              ? "The plan's renewal criteria"
              : item.criteriaMode === 'all'
                ? 'Document ALL of these plan criteria'
                : 'Document at least ONE of these plan paths'}
          </legend>
          <SourceLine sources={criteriaSources} />
          {input.criteria.map((c, i) => (
            <div key={c.text} className="pa-step">
              <p className="pa-step__drug pa-criteria__text" id={`${listId}-crit-${i}`}>{c.text}</p>
              <div
                className="pa-chips"
                role="radiogroup"
                aria-label={`Criterion ${i + 1}: met or not`}
                aria-describedby={`${listId}-crit-${i}`}
                data-pa-field={`criterion-${i}-status`}
              >
                {CRITERION_CHOICES.map(([value, label]) => (
                  <label key={value} className={`pa-chip${c.status === value ? ' is-on' : ''}`}>
                    <input
                      type="radio"
                      name={`${listId}-criterion-${i}`}
                      value={value}
                      checked={c.status === value}
                      onChange={() => setCriterion(i, { status: value })}
                      // Tapping the chosen chip again clears a mis-tap (the old select had a blank option).
                      onClick={() => c.status === value && setCriterion(i, { status: '' })}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {c.status === 'met' ? (
                <input
                  aria-label={`Chart evidence for criterion ${i + 1}`}
                  data-pa-field={`criterion-${i}-evidence`}
                  value={c.evidence}
                  onChange={(e) => setCriterion(i, { evidence: e.target.value })}
                  placeholder="Where the chart shows it: dates, values"
                  autoComplete="off"
                />
              ) : null}
            </div>
          ))}
        </fieldset>
      ) : (
        <p className="pa-builder__send-note" data-pa-field="criteria-policy" tabIndex={-1}>
          Approval criteria are not transcribed here. Check the current policy for this drug, indication and request type.
        </p>
      )}
      {renewalNotes.length && input.kind !== 'renewal' ? (
        <div className="pa-builder__send-note">
          <p>Renewal criteria (choose “Renewal” above to answer them)</p>
          <ul>
            {renewalNotes.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          <SourceLine sources={criteriaSources} />
        </div>
      ) : null}

      {input.kind !== 'initial' ? (
        <label className="pa-field pa-field--wide">
          <span>{input.kind === 'renewal' ? 'Response since starting' : 'How the patient is doing on it'}</span>
          <textarea
            rows={3}
            data-pa-field="response"
            value={input.response}
            onChange={(e) => set({ response: e.target.value })}
            placeholder={`Started ${item.drug} on (date). Baseline value (date) → current value (date). Adherence, last visit.`}
          />
        </label>
      ) : null}

      <fieldset className="pa-steps">
        <legend className="pa-section">{stepsLegend}</legend>
        {input.steps.map((s, i) => (
          <StepRow key={s.custom ? `custom-${i}` : s.drug} step={s} index={i} name={`${listId}-step-${i}`} onChange={(patch) => setStep(i, patch)} onRemove={s.custom ? () => removeStep(i) : undefined} />
        ))}
        <button type="button" className="desk-action pa-add" onClick={addStep}>
          + Add another drug tried
        </button>
      </fieldset>

      <p className="pa-section">Medical necessity</p>
      <label className="pa-field pa-field--wide">
        <span>Clinical findings with dates</span>
        <input
          data-pa-field="findings"
          value={input.findings}
          onChange={(e) => set({ findings: e.target.value })}
          placeholder="Labs, scores or measurements, each with its date"
          autoComplete="off"
        />
      </label>
      <label className="pa-field pa-field--wide">
        <span>Why this drug for this patient</span>
        <textarea
          rows={4}
          data-pa-field="rationale"
          value={input.rationale}
          onChange={(e) => set({ rationale: e.target.value })}
          placeholder="Severity, relevant history, why the alternatives won't work, guideline or label support"
        />
      </label>
      {guidance ? (
        <details className="pa-guide">
          <summary>What reviewers usually look for: {drugClass.name}</summary>
          <ul>
            {guidance.evidence.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          {input.kind === 'renewal' && guidance.renewal ? <p><b>Renewal:</b> {guidance.renewal}</p> : null}
          <p className="pa-guide__sample-label">Sample wording (fictional patient, do not copy the numbers):</p>
          <blockquote className="pa-guide__sample">
            {guidance.sampleRationale}
            {guidance.sampleTrial ? <><br />Prior drug: {guidance.sampleTrial}</> : null}
          </blockquote>
          <p className="pa-field__hint">
            Thresholds vary by plan; the plan’s own criteria above govern.
            {!guidance.sources.length ? ' Class-level summary of common payer requirements; no single plan policy is cited.' : null}
            {guidance.sources.length ? (
              <>
                {' '}Based on:{' '}
                {guidance.sources.slice(0, 2).map((url, i) => (
                  <span key={url}>
                    {i > 0 ? ' · ' : null}
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {hostOf(url)} &#8599;
                    </a>
                  </span>
                ))}
              </>
            ) : null}
          </p>
        </details>
      ) : null}

      <label className="pa-toggle">
        <input type="checkbox" checked={input.expedited} onChange={(e) => set({ expedited: e.target.checked })} />
        <span>Expedited: waiting could seriously harm the patient’s health</span>
      </label>
      {input.expedited ? (
        <label className="pa-field pa-field--wide">
          <span>Why waiting would put the patient at risk</span>
          <input
            data-pa-field="expedited"
            value={input.expeditedReason}
            onChange={(e) => set({ expeditedReason: e.target.value })}
            placeholder="e.g. out of medication since 12/10; ED visit 12/8 for exacerbation"
            autoComplete="off"
          />
        </label>
      ) : null}

      <PrescriberFields />

      <LetterOutput
        key={draftKey}
        text={letter}
        drug={item.drug}
        kind="PA request"
        incomplete={missing.length > 0}
        faxCover={faxCover}
        edit={input.edits?.request ?? null}
        onEdit={(e) => setInput((cur) => ({ ...cur, edits: { ...cur.edits, request: e ?? undefined } }))}
      />
      {missing.length ? (
        <p className="pa-builder__gaps">
          {missing.length === 1 ? `1 gap left: ${missing[0]!.label.toLowerCase()}.` : `${missing.length} gaps left (see the checklist above).`} Gaps show in the letter as [brackets]; fill them here or in the text before sending.
        </p>
      ) : null}

      <p className="pa-builder__privacy">
        Patient name, date of birth and member ID stay as [brackets]: add them in your EHR or on the printout. The worksheet stays in this tab until you clear it or close the tab. Nothing is sent.
      </p>
      {confirmClear ? (
        <p className="pa-builder__confirm">
          Clear every answer in this worksheet?{' '}
          <button type="button" className="desk-action" onClick={() => { clear(); setConfirmClear(false) }}>
            Yes, clear
          </button>{' '}
          <button type="button" className="desk-action" onClick={() => setConfirmClear(false)}>
            Keep
          </button>
        </p>
      ) : (
        <button type="button" className="desk-action" onClick={() => setConfirmClear(true)}>
          Clear worksheet
        </button>
      )}
    </div>
  )
}

function StepRow({
  step: s,
  index: i,
  name,
  onChange,
  onRemove,
}: {
  step: StepEntry
  index: number
  name: string
  onChange: (patch: Partial<StepEntry>) => void
  onRemove?: () => void
}) {
  const drug = s.drug || `drug ${i + 1}`
  return (
    <div className="pa-step">
      {s.custom ? (
        <div className="pa-step__custom">
          <input
            aria-label={`Drug tried ${i + 1}`}
            data-pa-field={`step-${i}-drug`}
            value={s.drug}
            onChange={(e) => onChange({ drug: e.target.value })}
            placeholder="Drug name, e.g. metformin ER"
            autoComplete="off"
          />
          {onRemove ? (
            <button type="button" className="link-btn" onClick={onRemove} aria-label={`Remove ${drug}`}>
              Remove
            </button>
          ) : null}
        </div>
      ) : (
        <p className="pa-step__drug">{s.drug}</p>
      )}
      <div className="pa-chips pa-chips--wrap" role="radiogroup" aria-label={`Outcome for ${drug}`} data-pa-field={`step-${i}-status`}>
        {(Object.keys(STEP_CHIP_LABEL) as Exclude<StepOutcome, ''>[])
          .filter((v) => !(s.custom && v === 'not-tried'))
          .map((value) => (
            <label key={value} className={`pa-chip${s.outcome === value ? ' is-on' : ''}`}>
              <input
                type="radio"
                name={name}
                value={value}
                checked={s.outcome === value}
                onChange={() => onChange({ outcome: value })}
                onClick={() => s.outcome === value && onChange({ outcome: '' })}
              />
              {STEP_CHIP_LABEL[value]}
            </label>
          ))}
      </div>
      {isTrial(s.outcome) ? (
        <div className="pa-step__detail">
          <input
            aria-label={`When ${drug} was taken`}
            data-pa-field={`step-${i}-dates`}
            value={s.dates}
            onChange={(e) => onChange({ dates: e.target.value })}
            placeholder="When: e.g. Mar–Jun 2026"
            autoComplete="off"
          />
          <input
            aria-label={`Dose and what happened with ${drug}`}
            data-pa-field={`step-${i}-detail`}
            value={s.detail}
            onChange={(e) => onChange({ detail: e.target.value })}
            placeholder={s.outcome === 'adverse' ? 'Dose; reaction and when it started' : 'Dose; result, e.g. A1c 8.9% → 8.7%'}
            autoComplete="off"
          />
        </div>
      ) : s.outcome === 'contraindicated' || s.outcome === 'not-appropriate' ? (
        <input
          aria-label={`Why ${drug} can't be used`}
          data-pa-field={`step-${i}-detail`}
          value={s.detail}
          onChange={(e) => onChange({ detail: e.target.value })}
          placeholder="Allergy and reaction, interacting drug, condition, or label warning"
          autoComplete="off"
        />
      ) : null}
    </div>
  )
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return 'source'
  }
}

/** Compact "Source: <label> ↗" line so routing numbers and criteria trace to the plan's document. */
export function SourceLine({ sources }: { sources: { id: string; url: string; label: string }[] }) {
  if (sources.length === 0) return null
  return (
    <p className="pa-builder__source">
      Source:{' '}
      {sources.map((src, i) => (
        <span key={src.id}>
          {i > 0 ? ' · ' : null}
          <a href={src.url} target="_blank" rel="noopener noreferrer">
            {src.label} &#8599;
          </a>
        </span>
      ))}
    </p>
  )
}
