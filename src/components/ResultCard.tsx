import { preferredLabel } from '../lib/medicationEntries.mjs'
import { useState } from 'react'
import type { FormularyRecord, PayerMeta } from '../types/formulary'
import { useGuide } from '../lib/formulary'
import { pickCash } from '../lib/cash'
import { BoglBanner } from './BoglBanner'
import { AppealAction, PrescribeOptions } from './PrescribeOptions'
import { conditionalPaItem, coverageDenied, coverageUnconfirmed, preferredNeedsPa, preferredPaItem } from '../lib/paRequest'
import { Citations } from './Citations'
import { GlossaryTerm } from './GlossaryTerm'
import { CashPriceBoxes } from './CashPriceBoxes'


interface Props {
  record: FormularyRecord
  payer: PayerMeta
  onCompare?: (label: string) => void
  panelId: string
  labelId: string
}

function readableGenericName(name: string): string {
  return name.replace(/\s+HFA\b/g, ' inhaler')
}

// Tier wording such as "service authorization required" or "PA required".
const TIER_SAYS_SIGN_OFF = /authorization|\bPA\b|step therapy/i

export function ResultCard({ record, payer, panelId, labelId, onCompare }: Props) {
  const { resolveSources, capturedAt, unitNoun, getClass } = useGuide()
  const drugClass = getClass(record.classId)
  const agent = record.preferredAgent
  const sources = resolveSources(record.sourceIds)
  const coverageSources = resolveSources(record.coverageSourceIds)
  const primarySource = coverageSources[0]
  const preferredRequest = preferredPaItem(record) ?? conditionalPaItem(record)
  const displayName = agent.brand ?? agent.inn
  // The pick's strength picks the matching price and link (a 60 mg pick never shows a 30 mg price),
  // and a brand-over-generic pick never shows its generic's.
  const cash = pickCash(record)
  const blocked = (record.paRequired ?? []).map((r) => r.drug)
  const firstRequest = record.paRequired.find((item) => item.outcome !== 'nonformulary')
  // "Request PA" in the header opens the first blocked drug's request in place. Scoped to this
  // record so switching plan or class never auto-opens a request on the next one.
  const [paOpen, setPaOpen] = useState<{ record: FormularyRecord; n: number } | null>(null)
  if (paOpen && paOpen.record !== record) setPaOpen(null)
  const paSignal = paOpen?.record === record ? paOpen.n : 0

  // Clean lowercase generic name without salt/device suffixes, for the BOGL "write brand, not
  // generic X" copy (e.g. "Albuterol sulfate HFA" -> "albuterol").
  const genericBase = agent.inn
    .replace(/\s+(sulfate|propionate|furoate|inhalation|HFA)\b/gi, '')
    .toLowerCase()

  return (
    <section
      id={panelId}
      className="result"
      role="tabpanel"
      aria-labelledby={labelId}
      aria-live="polite"
      tabIndex={-1}
    >
      <div className="doc">
        {/* The answer — minimal. */}
        <div className="highlights">
          <h2 className="recommendation-label">
            {record.noCoveredAgent ? (record.sourceCompleteness ? '4. Coverage not confirmed' : '4. Coverage') : coverageDenied(record) ? '4. Not covered on this plan' : coverageUnconfirmed(record) ? '4. Coverage not confirmed' : '4. Preferred option'}
          </h2>
          {/* Verification describes coverage evidence only; it is not clinical guidance. */}
          <p className={`result__provenance is-${record.verification}`}>
            <span aria-hidden="true">{record.verification === 'verified' ? '✓' : '⚠'}</span>{' '}
            {record.verification === 'verified' && (
              <>
                Verified against the official{' '}
                {primarySource ? (
                  <a href={primarySource.url} target="_blank" rel="noopener noreferrer">
                    {primarySource.label}
                  </a>
                ) : (
                  'plan formulary'
                )}
                {primarySource?.effectiveDate ? ` (effective ${primarySource.effectiveDate})` : ''}
              </>
            )}
            {record.verification === 'partial' && (
              <>
                Partially verified; confirm in the official{' '}
                {primarySource ? (
                  <a href={primarySource.url} target="_blank" rel="noopener noreferrer">
                    {primarySource.label}
                  </a>
                ) : (
                  'plan formulary'
                )}
                {primarySource?.effectiveDate ? ` (effective ${primarySource.effectiveDate})` : ''}
              </>
            )}
            {record.verification === 'example' && (
              <>Unconfirmed example data; verify details with the plan before prescribing</>
            )}
          </p>
        </div>

        {record.sourceCompleteness && <p role="note">{record.sourceCompleteness.reason}</p>}
        {record.noCoveredAgent ? (
          <div className="recommendation-hero recommendation-hero--none">
            <h3 className="recommendation-hero__name">{record.sourceCompleteness ? 'Collected list is incomplete' : 'No covered option verified for this class'}</h3>
            <p className="recommendation-hero__generic">{record.preferredRestriction}</p>
          </div>
        ) : (
        <div className="recommendation-hero">
          <h3 className="recommendation-hero__name">{displayName}</h3>
          {agent.brand && !agent.inn.toLowerCase().startsWith(agent.brand.toLowerCase()) ? (
            <p className="recommendation-hero__generic">Also called: {readableGenericName(agent.inn)}</p>
          ) : null}
          <div className="recommendation-hero__meta">
            <span className="recommendation-hero__cost">
              In plan:{' '}
              <b>
                {record.tier ?? (record.preferredRestriction ? 'restricted — see coverage detail' : 'covered')}
              </b>
            </span>
          </div>
          {conditionalPaItem(record) && (
            <p className="pa-summary">
              <b>PA for some patients:</b> {record.preferredRestriction}
            </p>
          )}
          {/* Say why the pick needs a request, unless the tier beside "In plan" already does. */}
          {record.preferredRestriction && preferredNeedsPa(record)
            && !TIER_SAYS_SIGN_OFF.test(record.tier ?? '') && (
            <p className="pa-summary pa-summary--clamp">
              <b>Needs plan sign-off:</b> {record.preferredRestriction}
            </p>
          )}
          {/* A rule with no request still binds the claim (an ICD-10 code, a quantity or age limit). */}
          {record.preferredRestriction && !record.preferredPaConditional && !preferredNeedsPa(record)
            && !coverageDenied(record) && !coverageUnconfirmed(record) && (
            <p className="pa-summary pa-summary--clamp">
              <b>Plan note:</b> {record.preferredRestriction}
            </p>
          )}
          {blocked.length > 0 ? (
            <p className="pa-summary">
              <b>Coverage barriers:</b> {blocked.slice(0, 3).join(', ')}
              {blocked.length > 3 ? ` +${blocked.length - 3} more` : ''}{' '}
              {firstRequest && <button
                type="button"
                className="pa-summary__open"
                aria-label={`Start a PA request for ${firstRequest.drug}`}
                onClick={() => setPaOpen((cur) => ({ record, n: (cur?.record === record ? cur.n : 0) + 1 }))}
              >
                Start PA request <span aria-hidden="true">↓</span>
              </button>}
            </p>
          ) : null}
          <CashPriceBoxes {...cash} />
          {onCompare && <button className="desk-action" onClick={()=>onCompare(preferredLabel(agent))}>Compare plans</button>}
          {/* Even the first-pass pick needs plan sign-off here: offer the PA request on it too. */}
          {preferredRequest && drugClass ? (
            <AppealAction
              record={record}
              payer={payer}
              drugClass={drugClass}
              item={preferredRequest}
            />
          ) : null}
        </div>
        )}

        {/* Q1 + Q2: what to prescribe + alternatives, with cost in plan vs cash. */}
        <PrescribeOptions onCompare={onCompare} record={record} source={primarySource} payer={payer} openFirstRequest={paSignal} />

        {/* Load-bearing prescriber warning — stays visible when the plan forces the brand. */}
        {record.boglActive && record.boglNote ? (
          <BoglBanner
            brand={agent.brand ?? displayName}
            payerName={payer.shortName}
            genericBase={genericBase}
            unitNoun={unitNoun}
          />
        ) : null}

        {/* Policy detail and provenance. Clinical selection and dosing stay outside this tool. */}
        <details className="appendix">
          <summary>Coverage detail &amp; full sources</summary>
          <div className="appendix__body">
            <div className="patient-summary" aria-label="What to do next">
              <h4>What to do next</h4>
              <ol>
                <li>
                  <b>Patient:</b> ask the pharmacy to confirm this exact benefit product before the
                  prescription is sent.
                </li>
                {record.noCoveredAgent && record.sourceCompleteness ? (
                  <li><b>Doctor:</b> This collected list cannot establish whether unlisted drugs are covered. Confirm the original plan document.</li>
                ) : record.noCoveredAgent ? (
                  <li>
                    <b>Doctor:</b> no drug in this class is covered on this plan's list: it is either
                    listed as excluded or not listed at all; the note above says which. Confirm
                    with the plan before requesting a formulary exception or using a cash price.
                  </li>
                ) : coverageDenied(record) ? (
                  <li>
                    <b>Doctor:</b> this plan does not cover <strong>{displayName}</strong>.{' '}
                    {record.preferredRestriction ?? 'Ask the plan about a formulary exception before prescribing.'}
                  </li>
                ) : coverageUnconfirmed(record) ? (
                  <li>
                    <b>Doctor:</b> this plan's drug list does not confirm coverage for{' '}
                    <strong>{displayName}</strong>.{' '}
                    {record.preferredRestriction ?? 'Check with the plan before prescribing.'}
                  </li>
                ) : record.boglActive ? (
                  <li>
                    <b>Doctor:</b> write <strong>{displayName}</strong> on the prescription, not
                    generic {genericBase} (the generic may cost more or need approval).
                  </li>
                ) : record.preferredRestriction && preferredNeedsPa(record) ? (
                  <li>
                    <b>Doctor:</b> even this first-pass pick needs plan sign-off here:{' '}
                    {record.preferredRestriction}
                  </li>
                ) : record.preferredPaConditional && record.preferredRestriction ? (
                  <li>
                    <b>Doctor:</b> <strong>{displayName}</strong> needs approval for some patients on
                    this plan, not all: {record.preferredRestriction}
                  </li>
                ) : record.preferredRestriction ? (
                  <li>
                    <b>Doctor:</b> this plan is likely to cover <strong>{displayName}</strong> without
                    approval. Plan note: {record.preferredRestriction}
                  </li>
                ) : (
                  <li>
                    <b>Doctor:</b> this plan is likely to cover <strong>{displayName}</strong> without
                    prior authorization
                    {agent.genericAvailable ? '; a generic is fine.' : '.'}
                  </li>
                )}
              </ol>
            </div>

            <div className="appendix__block">
              <h4>
                <GlossaryTerm match="Step therapy">Step therapy</GlossaryTerm>
              </h4>
              {record.noCoveredAgent ? (
                <p className="step__body step__body--none">
                  {record.sourceCompleteness ? 'Requirements for unlisted drugs are not verified from this incomplete collection.' : "Not applicable: no drug in this class is covered on this plan's list."}
                </p>
              ) : coverageDenied(record) ? (
                <p className="step__body step__body--none">Not applicable: this plan does not cover the drug.</p>
              ) : record.stepTherapy ? (
                <p className="step__body">{record.stepTherapy}</p>
              ) : (
                <p className="step__body step__body--none">None required for the preferred agent.</p>
              )}
            </div>

            <div className="appendix__block">
              <Citations
                sources={sources}
                capturedAt={capturedAt}
                verificationNote={record.verificationNote}
              />
            </div>
          </div>
        </details>
      </div>
    </section>
  )
}
