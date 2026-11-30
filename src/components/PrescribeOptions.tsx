import { useEffect, useRef, useState } from 'react'
import type { ClassMeta, FormularyRecord, PaItem, PayerMeta, Reference } from '../types/formulary'
import { useGuide } from '../lib/formulary'
import { goodRxUrl, costPlusUrl, goodRxPrice, costPlusPrice, pricesCapturedAt } from '../lib/cash'
import { buildAppealLetter } from '../lib/appealLetter'
import { downloadLetterPdf } from '../lib/letterPdf'
import { useCopyToClipboard } from '../lib/clipboard'
import { SourceLink } from './SourceLink'
import { CashPriceBoxes } from './CashPriceBoxes'
import { AppealTips } from './AppealTips'
import { PaRequest } from './PaRequest'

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
    role: roleOf(`${alt.drug} ${alt.note ?? ''}`),
    cost: alt.note ?? 'covered',
    cashName: alt.drug,
    type: 'alternative',
    sourceIds: alt.sourceIds,
  }))

  const barriers: Row[] = (record.paRequired ?? []).map((rej) => ({
    drug: rej.drug,
    role: rej.outcome === 'pa' ? 'PA Required' : rej.outcome === 'step' ? 'Step Therapy' : 'Nonformulary',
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
          // Alternatives carry their strength/form in the product label. Apply the same
          // mismatch checks as the preferred pick before showing an amount or pinned link.
          const costPlusHref = costPlusUrl(row.cashName, row.cashName)
          const goodRxPoint = row.type === 'alternative' ? goodRxPrice(row.cashName, row.cashName) : null
          const costPlusPoint = row.type === 'alternative' ? costPlusPrice(row.cashName, row.cashName) : null
          const capturedAt = pricesCapturedAt(row.cashName)
          return (
            <div key={row.drug} className={`rx-option-card is-${row.type}`}>
            <div className="rx-option-card__header">
              <h5 className="rx-option-card__name">{row.drug}</h5>
              <span className={`rx-tag rx-tag--${row.type}`}>{row.role}</span>
            </div>
            <p className="rx-option-card__cost">
              <strong>Coverage:</strong> {cleanNote(row.cost)}
            </p>
            {row.type === 'alternative' ? (
              <CashPriceBoxes
                goodRxHref={goodRxUrl(row.cashName, row.cashName)}
                goodRx={goodRxPoint}
                costPlusHref={costPlusHref}
                costPlus={costPlusPoint}
                capturedAt={capturedAt}
              />
            ) : (
              <div className="rx-option-card__footer">
                <span className="rx-option-card__label">Details:</span>
                <span className="rx-option-card__links">
                  {guide.resolveSources(row.sourceIds).map((src) => (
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
            )}
            {onCompare && <button className="desk-action" onClick={()=>onCompare(row.drug)}>Compare plans</button>}
            {row.type === 'barrier' && row.paItem && drugClass ? (
              <AppealAction
                record={record}
                item={row.paItem}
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

/** Toggle that reveals a pre-filled, editable, copyable PA appeal letter for one blocked drug. */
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
  const canRequestPa = item.outcome !== 'nonformulary'
  const initial = buildAppealLetter(record, item, payer, drugClass)
  const [mode, setMode] = useState<'request' | 'appeal' | null>(null)
  const open = mode === 'appeal'
  const [value, setValue] = useState(initial)
  const [pdfError, setPdfError] = useState(false)
  const { copied, copy, reset } = useCopyToClipboard()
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

  // Rebuild the letter whenever the underlying cell changes (payer/class switch can reuse this
  // component instance for a same-named barrier drug — see RxSig's identical fix for the same issue).
  useEffect(() => {
    setValue(initial)
    setPdfError(false)
    reset()
  }, [initial])

  return (
    <div className="appeal" ref={rootRef}>
      {!canRequestPa && <p className="appeal-panel__note">
        Confirm the exact product and benefit with the plan. A routine PA does not establish coverage
        for an excluded or unlisted product; ask whether a coverage exception is available.
      </p>}
      <div className="appeal__buttons">
        {canRequestPa && <button
          type="button"
          className="appeal-btn appeal-btn--primary pa-open-btn"
          aria-expanded={mode === 'request'}
          onClick={() => setMode((m) => (m === 'request' ? null : 'request'))}
        >
          {mode === 'request' ? 'Hide PA request' : 'Request PA'}
          <span className="appeal-btn__who">prescriber</span>
        </button>}
        <button
          type="button"
          className="appeal-btn"
          aria-expanded={open}
          onClick={() => setMode((m) => (m === 'appeal' ? null : 'appeal'))}
        >
          {open ? 'Hide appeal letter' : 'Draft appeal letter'}
          <span className="appeal-btn__who">after a denial</span>
        </button>
      </div>
      {canRequestPa && mode === 'request' ? (
        <PaRequest key={`${record.payerId}-${record.classId}-${item.drug}`} record={record} item={item} payer={payer} drugClass={drugClass} />
      ) : null}
      {open ? (
        <div className="appeal-panel">
          <p className="appeal-panel__note">
            Pre-filled from this cell's coverage data — including this plan's own preferred
            alternatives to address one by one. [Bracketed] fields are blank on purpose; fill
            those in (and delete the expedited paragraph if it doesn't apply) before sending.
          </p>
          <textarea
            className="appeal-panel__field"
            rows={14}
            value={value}
            spellCheck={false}
            onChange={(e) => setValue(e.target.value)}
            aria-label={`Editable PA appeal letter for ${item.drug}`}
          />
          <div className="appeal-panel__actions">
            <button
              type="button"
              className={`copy-btn${copied ? ' copy-btn--done' : ''}`}
              onClick={() => copy(value)}
              aria-label={`Copy appeal letter for ${item.drug}`}
            >
              <span aria-hidden="true">{copied ? '✓ Copied' : 'Copy letter'}</span>
              <span className="sr-only" aria-live="polite">
                {copied ? 'Copied to clipboard' : ''}
              </span>
            </button>
            <button
              type="button"
              className="copy-btn"
              onClick={() => {
                setPdfError(false)
                downloadLetterPdf(value, `Appeal letter — ${item.drug}`).catch(() => setPdfError(true))
              }}
              aria-label={`Download appeal letter for ${item.drug} as PDF`}
            >
              Download PDF
            </button>
          </div>
          {pdfError ? (
            <p className="appeal-panel__error" role="alert">
              PDF download failed — check your connection and try again, or use Copy letter instead.
            </p>
          ) : null}
          <AppealTips />
        </div>
      ) : null}
    </div>
  )
}
