import { useEffect, useId, useRef, useState } from 'react'
import type { ClassMeta, FormularyRecord, PaItem, PayerMeta, Reference } from '../types/formulary'
import { useGuide } from '../lib/formulary'
import { brandCash, goodRxUrl, costPlusUrl, goodRxPrice, costPlusPrice, pricesCapturedAt, type PickCash } from '../lib/cash'
import { alternativeRequiredBrand } from '../lib/requiredBrand'
import { appealWindow, buildAppealLetter, buildPrescriberAppeal } from '../lib/appealLetter'
import { useCopyToClipboard } from '../lib/clipboard'
import { paDraftKey, usePaDraft } from '../lib/paDrafts'
import { alternativeRequest, alternativeUnconfirmed, buildPeerToPeer, emptyPaRequest, type AlternativeRequest, type PaRequestInput } from '../lib/paRequest'
import { usePrescriber } from '../lib/prescriber'
import { usePaRules } from '../lib/paRules'
import { LetterOutput } from './LetterOutput'
import { SourceLink } from './SourceLink'
import { CashPriceBoxes } from './CashPriceBoxes'
import { AppealTips } from './AppealTips'
import { PaRequest, todayLabel } from './PaRequest'

/** Tag an option by what it is, read from the drug text / coverage note. */
function roleOf(text: string): string {
  const t = text.toLowerCase()
  if (t.includes('biosimilar')) return 'Biosimilar'
  // "no generic exists"/"no generic combo exists" etc. are the ABSENCE of a generic, not a match.
  if (/(?<!\bno )generic/.test(t)) return 'Generic'
  if (t.includes('combo') || t.includes('combination')) return 'Combination'
  return 'Alternative'
}

interface Row {
  drug: string
  role: string
  cost: string
  cashName: string
  type: 'alternative' | 'barrier'
  sourceIds: string[]
  paItem?: PaItem
  /** Set on an alternative that needs sign-off. */
  request?: AlternativeRequest
}

const OUTCOME_WORDS = { pa: 'PA required', step: 'Step therapy', nonformulary: 'Nonformulary' } as const
/** The badge for an alternative that may need sign-off. A requirement that binds everyone is moved to the
 * blocked drugs, so an 'own' note here was read and left open (one strength, a "may apply", a plan design). */
function requestTag({ scope, item }: AlternativeRequest): string {
  if (scope === 'some') return 'PA for some'
  if (scope === 'class') return 'Class PA rule'
  return item.outcome === 'nonformulary' ? OUTCOME_WORDS.nonformulary : 'Plan review'
}

/**
 * Renders all other options besides the first-pass recommendation.
 * Shows covered alternatives and coverage barriers in a stack of styled cards.
 */
function cleanNote(note: string): string {
  return note
    .replace(/\bno PDL PA\b/gi, 'no prior authorization required')
    .replace(/\bno PA\b/gi, 'no prior authorization required')
}

export function PrescribeOptions({
  record,
  source,
  payer,
  openFirstRequest = 0,
  onCompare,
}: {
  record: FormularyRecord
  source?: Reference
  payer: PayerMeta
  onCompare?: (drug: string) => void
  /** Bumped by the header's "Request PA" button: opens the first blocked drug's request. */
  openFirstRequest?: number
}) {
  const guide = useGuide()
  const drugClass = guide.getClass(record.classId)

  const alternates: Row[] = (record.alternatives ?? []).map((alt) => ({
    drug: alt.drug,
    // A note saying the plan takes the brand names the generic too; the badge follows the brand.
    role: alternativeUnconfirmed(alt.note) ? 'Coverage unconfirmed'
      : alternativeRequiredBrand(alt.drug, alt.note) ? 'Brand' : roleOf(`${alt.drug} ${alt.note ?? ''}`),
    cost: alt.note ?? 'covered',
    cashName: alt.drug,
    type: 'alternative',
    sourceIds: alt.sourceIds,
    request: alternativeRequest(record, alt),
  }))

  const barriers: Row[] = (record.paRequired ?? []).map((rej) => ({
    drug: rej.drug,
    role: OUTCOME_WORDS[rej.outcome],
    cost: rej.reason,
    cashName: rej.drug,
    type: 'barrier',
    sourceIds: rej.sourceIds,
    paItem: rej,
  }))

  const rows = [...alternates, ...barriers]
  const firstBarrier = rows.findIndex((r) => r.type === 'barrier' && r.paItem?.outcome !== 'nonformulary')

  if (rows.length === 0) {
    return null
  }

  return (
    <section id="rx-options" className="rx-options-stack" aria-label="Prescribing options">
      <div className="rx-options-stack__header">
        <h4 className="rx-options-stack__title">
          Alternatives
          {source ? (
            <>
              {' · '}
              <SourceLink source={source} />
            </>
          ) : null}
        </h4>
      </div>
      
      <div className="rx-cards-list">
        {rows.map((row, i) => {
          // Listings carry their strength/form in the product label. Apply the same mismatch checks as
          // the preferred pick before showing an amount or pinned link. One the plan takes as the brand
          // shows the brand's own price or link, never the generic's. A drug behind PA or step gets the
          // boxes only when a price was captured for it; a nonformulary one gets none.
          const listed = row.paItem?.outcome !== 'nonformulary'
          const brand = listed ? alternativeRequiredBrand(row.drug, row.cost) : undefined
          const found: PickCash | null = !listed ? null : brand ? brandCash(brand, row.cashName) : {
            goodRxHref: goodRxUrl(row.cashName, row.cashName),
            goodRx: goodRxPrice(row.cashName, row.cashName),
            costPlusHref: costPlusUrl(row.cashName, row.cashName),
            costPlus: costPlusPrice(row.cashName, row.cashName),
            capturedAt: pricesCapturedAt(row.cashName),
          }
          const cash = row.type === 'alternative' || found?.goodRx || found?.costPlus ? found : null
          // What a request would be for: the blocked drug, or an alternative that needs sign-off.
          const item = row.paItem ?? row.request?.item
          return (
            <div key={row.drug} className={`rx-option-card is-${row.type}`}>
            <div className="rx-option-card__header">
              <h5 className="rx-option-card__name">{row.drug}</h5>
              <span className={`rx-tag rx-tag--${row.type}`}>{row.role}</span>
              {row.request && <span className="rx-tag rx-tag--barrier">{requestTag(row.request)}</span>}
            </div>
            <p className="rx-option-card__cost">
              <strong>Coverage:</strong> {cleanNote(row.cost)}
              {row.request && row.request.item.reason !== row.cost ? ' The plan prints a rule for the whole class (see the plan note above).' : ''}
            </p>
            {cash ? <CashPriceBoxes {...cash} /> : null}
            {/* A blocked drug keeps its citation beside any price. */}
            {item ? (
              <div className="rx-option-card__footer">
                <span className="rx-option-card__label">Details:</span>
                <span className="rx-option-card__links">
                  {guide.resolveSources(item.sourceIds).map((src) => (
                    <a
                      key={src.id}
                      className="panel-cite"
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={src.label}
                    >
                      source &#8599;
                    </a>
                  ))}
                </span>
              </div>
            ) : null}
            {onCompare && <button className="desk-action" onClick={()=>onCompare(row.drug)}>Compare plans</button>}
            {item && drugClass ? (
              <AppealAction
                record={record}
                item={item}
                payer={payer}
                drugClass={drugClass}
                openSignal={i === firstBarrier ? openFirstRequest : 0}
              />
            ) : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** Whether a request (rather than only an appeal) makes sense for this barrier on this plan. */
export function canRequest(item: PaItem, payer: PayerMeta): boolean {
  if (item.outcome !== 'nonformulary') return true
  // A formulary exception is a right on Part D (42 CFR 423.578) and on ACA individual and
  // small-group plans (45 CFR 156.122(c)); employer and Medicaid listings stay appeal-only here.
  return payer.marketSegment === 'medicare-part-d' || payer.marketSegment === 'commercial-exchange'
}

/** The PA request and the appeal for one blocked drug. Both read the same worksheet. */
export function AppealAction({
  record,
  item,
  payer,
  drugClass,
  openSignal = 0,
}: {
  record: FormularyRecord
  item: PaItem
  payer: PayerMeta
  drugClass: ClassMeta
  /** A new non-zero value opens the PA request and scrolls it into view. */
  openSignal?: number
}) {
  const canRequestPa = canRequest(item, payer)
  const [mode, setMode] = useState<'request' | 'appeal' | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollOnOpen = useRef(false)

  useEffect(() => {
    if (!openSignal || !canRequestPa) return
    scrollOnOpen.current = true
    setMode('request')
  }, [openSignal, canRequestPa])

  // After the request renders, jump to its card. Instant on purpose: smooth scrolling and
  // requestAnimationFrame are both skipped in some embedded webviews and background frames.
  useEffect(() => {
    if (mode !== 'request' || !scrollOnOpen.current) return
    scrollOnOpen.current = false
    ;(rootRef.current?.closest('.rx-option-card') ?? rootRef.current)?.scrollIntoView?.({ block: 'start' })
  }, [mode, openSignal])

  return (
    <div className="appeal" ref={rootRef}>
      {item.outcome === 'nonformulary' && <p className="appeal-panel__note">
        Confirm the exact product and benefit with the plan. A routine PA does not establish coverage
        for an excluded or unlisted product{canRequestPa ? '. A formulary exception is the route on this plan, but benefit exclusions (for example weight-loss drugs on many plans) cannot be overridden by one.' : '; ask whether a coverage exception is available.'}
      </p>}
      <div className="appeal__buttons">
        {canRequestPa && <button
          type="button"
          className="appeal-btn appeal-btn--primary pa-open-btn"
          aria-expanded={mode === 'request'}
          onClick={() => setMode((m) => (m === 'request' ? null : 'request'))}
        >
          {mode === 'request' ? 'Hide PA request' : item.outcome === 'nonformulary' ? 'Request exception' : 'Request PA'}
          <span className="appeal-btn__who">prescriber</span>
        </button>}
        <button
          type="button"
          className="appeal-btn"
          aria-expanded={mode === 'appeal'}
          onClick={() => setMode((m) => (m === 'appeal' ? null : 'appeal'))}
        >
          {mode === 'appeal' ? 'Hide appeal letter' : 'Draft appeal letter'}
          <span className="appeal-btn__who">after a denial</span>
        </button>
      </div>
      {canRequestPa && mode === 'request' ? (
        <PaRequest key={`${record.payerId}-${record.classId}-${item.drug}`} record={record} item={item} payer={payer} drugClass={drugClass} />
      ) : null}
      {mode === 'appeal' ? (
        <AppealPanel record={record} item={item} payer={payer} drugClass={drugClass} onOpenRequest={canRequestPa ? () => setMode('request') : undefined} />
      ) : null}
    </div>
  )
}

function AppealPanel({
  record,
  item,
  payer,
  drugClass,
  onOpenRequest,
}: {
  record: FormularyRecord
  item: PaItem
  payer: PayerMeta
  drugClass: ClassMeta
  onOpenRequest?: () => void
}) {
  const { id: guideId, stateCode } = useGuide()
  const draftKey = paDraftKey(guideId, record, payer, item)
  const [input, setInput] = usePaDraft(draftKey, () => emptyPaRequest(record, item))
  const [prescriber] = usePrescriber()
  const rules = usePaRules(stateCode, payer.marketSegment)
  const [voice, setVoice] = useState<'prescriber' | 'patient'>('prescriber')
  const voiceGroup = useId()
  const p2p = useCopyToClipboard()
  const date = todayLabel()
  const setDenial = (patch: Partial<PaRequestInput['denial']>) => setInput((cur) => ({ ...cur, denial: { ...cur.denial, ...patch } }))
  const worksheetEmpty = !input.diagnosis.trim() && !input.rationale.trim() && input.steps.every((s) => !s.outcome)
  const letter =
    voice === 'prescriber'
      ? buildPrescriberAppeal(item, payer, input, prescriber, date, rules)
      : buildAppealLetter(record, item, payer, drugClass, input)
  const talking = buildPeerToPeer(item, payer, input)
  // Patient identifiers stay as brackets on purpose; the gaps that matter are the plan's reason and the diagnosis.
  const incomplete = !input.denial.reason.trim() || !input.diagnosis.trim()
  return (
    <div className="appeal-panel pa-builder">
      <div className="pa-chips" role="radiogroup" aria-label="Who the appeal is from">
        {(['prescriber', 'patient'] as const).map((v) => (
          <label key={v} className={`pa-chip${voice === v ? ' is-on' : ''}`}>
            <input type="radio" name={voiceGroup} checked={voice === v} onChange={() => setVoice(v)} />
            {v === 'prescriber' ? 'From the prescriber' : 'From the patient'}
          </label>
        ))}
      </div>
      <p className="appeal-panel__note">{appealWindow(payer)}</p>
      {worksheetEmpty ? (
        <p className="appeal-panel__note">
          The appeal reuses the PA worksheet: diagnosis, drugs tried, findings and rationale.{' '}
          {onOpenRequest ? (
            <button type="button" className="link-btn" onClick={onOpenRequest}>
              Fill the worksheet first
            </button>
          ) : null}
        </p>
      ) : null}
      <div className="pa-builder__grid">
        <label className="pa-field">
          <span>Denial date</span>
          <input value={input.denial.date} onChange={(e) => setDenial({ date: e.target.value })} placeholder="e.g. 12/09/2026" autoComplete="off" />
        </label>
        <label className="pa-field">
          <span>Reference number</span>
          <input value={input.denial.reference} onChange={(e) => setDenial({ reference: e.target.value })} placeholder="On the notice" autoComplete="off" />
        </label>
        <label className="pa-field pa-field--wide">
          <span>Denial reason, exactly as the notice words it</span>
          <textarea rows={2} value={input.denial.reason} onChange={(e) => setDenial({ reason: e.target.value })} placeholder="Paste from the denial notice" />
        </label>
        {voice === 'prescriber' ? (
          <label className="pa-field pa-field--wide">
            <span>New since the first request (optional)</span>
            <input value={input.denial.newInfo} onChange={(e) => setDenial({ newInfo: e.target.value })} placeholder="New labs, fill history, a new adverse event" autoComplete="off" />
          </label>
        ) : null}
      </div>
      {/* Edits live in the worksheet, per voice: kept across hide/show, dropped on another plan. */}
      <LetterOutput
        key={`${draftKey}:${voice}`}
        text={letter}
        drug={item.drug}
        kind="appeal letter"
        incomplete={incomplete}
        edit={input.edits?.[`appeal-${voice}`] ?? null}
        onEdit={(e) => setInput((cur) => ({ ...cur, edits: { ...cur.edits, [`appeal-${voice}`]: e ?? undefined } }))}
      />
      <details className="pa-guide">
        <summary>Peer-to-peer talking points</summary>
        <pre className="pa-builder__letter">{talking}</pre>
        <button type="button" className={`copy-btn${p2p.copied ? ' copy-btn--done' : ''}`} onClick={() => p2p.copy(talking)}>
          {p2p.copied ? '✓ Copied' : 'Copy talking points'}
        </button>
      </details>
      <AppealTips />
    </div>
  )
}
