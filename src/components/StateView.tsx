import { useEffect, useMemo, useState } from 'react'
import { guideOptions, loadGuideView, stateOptions, topicOptions, type GuideView } from '../lib/formulary'
import { PAYER_TYPE_LABEL } from '../lib/medicationMap'
import { loadPaStateRules, sameStateRules, usePaRules, useStateProgramLaw, type PaRules } from '../lib/paRules'
import { ERISA_CAVEAT } from '../lib/paRulesCopy'
import {
  PICK_STATUS_LABEL,
  PICK_STATUS_MARK,
  classViews,
  count,
  someNeedSignOff,
  missingPlans,
  planRows,
  summaryLine,
  topDrugRows,
  type ClassView,
  type PickStatus,
  type PlanRow,
  type TopDrugRow,
} from '../lib/stateView'
import type { PayerMeta } from '../types/formulary'
import { STATUS_GLYPH, useTopDrugs } from './MedicationMap'
import { PaLawNotes } from './PaLawNotes'

type Segment = PayerMeta['marketSegment']

function readParam(name: string): string {
  if (typeof window === 'undefined') return ''
  return new URLSearchParams(window.location.search).get(name) ?? ''
}

function writeParams(st: string, topic: string) {
  const url = new URL(window.location.href)
  url.searchParams.set('view', 'state')
  if (st) url.searchParams.set('st', st)
  else url.searchParams.delete('st')
  if (st && topic) url.searchParams.set('topic', topic)
  else url.searchParams.delete('topic')
  if (url.toString() !== window.location.href) window.history.replaceState({}, '', url.toString())
}

function PickStatusWord({ status }: { status: PickStatus }) {
  const mark = PICK_STATUS_MARK[status]
  return (
    <span className={`med-status med-status--${mark}`}>
      <span aria-hidden="true">{STATUS_GLYPH[mark]}</span> {PICK_STATUS_LABEL[status]}
    </span>
  )
}

function PlanList({ rows, region }: { rows: PlanRow[]; region: string }) {
  return (
    <section className="state-block" aria-labelledby="state-plans-h">
      <h3 id="state-plans-h" tabIndex={-1}>Plans in our data ({rows.length})</h3>
      <p className="med-note">
        These are the {region} plans we have read, not every plan sold there. Each count is over the drug classes we hold for that plan. “No
        barrier” means the plan’s own pick needs no PA or step therapy; a quantity limit may apply. “Sign-off for some patients” means only some patients need one, such as those outside an age range. “No agent listed” means the plan’s list names no drug in that class,
        which is not a confirmed exclusion.
      </p>
      <ul className="med-plans">
        {rows.map((r) => (
          <li key={r.payer.id} className="med-plan">
            <p className="med-plan__name">
              <strong>{r.payer.name}</strong> · {PAYER_TYPE_LABEL[r.type]}
            </p>
            <p className="med-note">
              {r.payer.productName}
              {r.payer.pbm && ` · PBM: ${r.payer.pbm}`}
            </p>
            <p>
              <span className="med-status med-status--preferred">
                <span aria-hidden="true">{STATUS_GLYPH.preferred}</span> No barrier
              </span>{' '}
              on the pick in {r.clear} of {count(r.classes, 'class', 'classes')}
            </p>
            {r.conditional > 0 && (
              <p>
                <PickStatusWord status="conditional" /> on the pick in {r.conditional} of {r.classes}
              </p>
            )}
            {r.barrier > 0 && (
              <p>
                <span className="med-status med-status--pa">
                  <span aria-hidden="true">{STATUS_GLYPH.pa}</span> {r.notCovered > 0 ? 'PA, step or not covered' : 'PA or step'}
                </span>{' '}
                on the pick in {r.barrier} of {r.classes}
              </p>
            )}
            {r.noAgent > 0 && (
              <p>
                <PickStatusWord status="noAgent" /> in {r.noAgent}
              </p>
            )}
            {r.unconfirmed > 0 && (
              <p>
                <PickStatusWord status="unconfirmed" /> in {r.unconfirmed}
              </p>
            )}
            <p className="med-sources">
              {r.documents[0] ? (
                <a href={r.documents[0].url} target="_blank" rel="noopener noreferrer">
                  Formulary document<span className="sr-only"> for {r.payer.name}</span> ↗
                </a>
              ) : (
                <span className="med-note">No document on file.</span>
              )}
              <span className="med-note state-captured">Read {r.capturedAt}</span>
            </p>
            {r.documents.length > 1 && (
              <details className="med-labels">
                <summary>{count(r.documents.length - 1, 'more document')} from this plan</summary>
                <ul>
                  {r.documents.slice(1).map((d) => (
                    <li key={d.url} className="med-sources">
                      <a href={d.url} target="_blank" rel="noopener noreferrer">
                        {d.formularyId} ↗
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

const GROUNDS_HINT = 'Exception grounds the law lists:'

/** The decision deadline and step-therapy law for one plan type, or a plain line where we hold none. */
function Rules({ rules, region, commercial }: { rules: PaRules; region: string; commercial: boolean }) {
  return (
    <>
      <PaLawNotes rules={rules} clock={rules.clock} stepLaw={rules.stepLaw} commercial={false} groundsHint={GROUNDS_HINT} />
      {!rules.clock && <p className="med-note">We hold no verified {region} decision deadline for prior authorization on these plans.</p>}
      {commercial && !rules.stepLaw && <p className="med-note">We hold no verified {region} step-therapy law for these plans.</p>}
    </>
  )
}

function LawGroup({ label, segment, stateCode, region }: { label: string; segment: Segment; stateCode: string; region: string }) {
  const rules = usePaRules(stateCode, segment)
  if (!rules) return null
  return (
    <div className="state-law">
      <h4>{label}</h4>
      <Rules rules={rules} region={region} commercial={false} />
    </div>
  )
}

/** Exchange and employer plans: the state rules once when both share them, then what differs. */
function CommercialLaw({ exchange, employer, stateCode, region }: { exchange: boolean; employer: boolean; stateCode: string; region: string }) {
  const ex = usePaRules(stateCode, 'commercial-exchange')
  const em = usePaRules(stateCode, 'commercial-employer')
  if (!ex || !em) return null
  const exception = ex.exceptionClock && <PaLawNotes rules={ex} clock={ex.exceptionClock} commercial={false} />
  if (exchange && employer && sameStateRules(ex, em))
    return (
      <div className="state-law">
        <h4>Commercial plans (state-regulated)</h4>
        <Rules rules={ex} region={region} commercial />
        <h5>Exchange plans also</h5>
        {exception}
        {(em.clock || em.stepLaw) && (
          <>
            <h5>Employer plans</h5>
            <p className="pa-law__hint">{ERISA_CAVEAT}</p>
          </>
        )}
      </div>
    )
  return (
    <>
      {exchange && (
        <div className="state-law">
          <h4>Commercial, exchange plans</h4>
          <Rules rules={ex} region={region} commercial />
          {exception}
        </div>
      )}
      {employer && (
        <div className="state-law">
          <h4>Commercial, employer plans</h4>
          <Rules rules={em} region={region} commercial />
        </div>
      )}
    </>
  )
}

function LawCite({ citation, url }: { citation: string; url?: string }) {
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {citation} ↗
    </a>
  ) : (
    <>{citation}</>
  )
}

const sentence = (text: string) => text.replace(/[.\s]*$/, '.')

/** Gold-card law and standard PA form, verified entries only; nothing for a state that has neither. */
function ProgramLaw({ stateCode, region }: { stateCode: string; region: string }) {
  const law = useStateProgramLaw(stateCode)
  const gold = law?.goldCard
  const form = law?.uniformForm
  if (!gold && !form) return null
  return (
    <div className="state-law">
      <h4>{gold && form ? 'Gold card and standard form' : gold ? 'Gold card' : 'Standard form'}</h4>
      {gold &&
        (gold.hasLaw ? (
          <p data-testid="gold-card">
            <b>Gold-card law:</b> <LawCite citation={gold.citation} url={gold.url} />.
            {gold.notUntil && ` Not in force until ${gold.notUntil}.`}
            {gold.coversDrugs === true
              ? ' Covers prescription drugs.'
              : gold.coversDrugs === false
                ? ' Does not cover prescription drugs.'
                : ' We have not confirmed whether it covers prescription drugs.'}
            {gold.threshold && ` Terms: ${sentence(gold.threshold)}`}
            {gold.appliesTo && ` Applies to: ${sentence(gold.appliesTo)}`}
          </p>
        ) : (
          <p data-testid="gold-card">
            No gold-card law in {region}: <LawCite citation={gold.citation} url={gold.url} />.
          </p>
        ))}
      {form && (
        <p data-testid="uniform-form">
          <b>Standard PA form:</b>{' '}
          {form.formName &&
            (form.formUrl ? (
              <a href={form.formUrl} target="_blank" rel="noopener noreferrer">
                {form.formName} ↗
              </a>
            ) : (
              form.formName
            ))}
          {form.formName && '. '}
          Required by <LawCite citation={form.citation} url={form.url} />.{form.appliesTo && ` Applies to: ${sentence(form.appliesTo)}`}
        </p>
      )}
      <p className="med-note">State insurance law does not bind self-funded employer plans or Medicare. Check the citation for the plans it reaches.</p>
    </div>
  )
}

function StateLaw({ rows, stateCode, region }: { rows: PlanRow[]; stateCode: string; region: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    setStatus('loading')
    loadPaStateRules().then(
      () => live && setStatus('ready'),
      () => live && setStatus('failed'),
    )
    return () => {
      live = false
    }
  }, [attempt])
  const present = new Set(rows.map((r) => r.payer.marketSegment))
  return (
    <section className="state-block" aria-labelledby="state-law-h">
      <h3 id="state-law-h" tabIndex={-1}>Prior authorization law</h3>
      {status === 'failed' ? (
        <p role="alert">
          The law file could not load. <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </p>
      ) : status === 'loading' ? (
        <p role="status">Loading law…</p>
      ) : (
        <>
          {/* Fee-for-service and managed Medicaid share one clock. */}
          {(present.has('medicaid-ffs') || present.has('medicaid-mco')) && <LawGroup label="Medicaid" segment="medicaid-ffs" stateCode={stateCode} region={region} />}
          <CommercialLaw exchange={present.has('commercial-exchange')} employer={present.has('commercial-employer')} stateCode={stateCode} region={region} />
          {present.has('medicare-part-d') && <LawGroup label="Medicare Part D" segment="medicare-part-d" stateCode={stateCode} region={region} />}
          <ProgramLaw stateCode={stateCode} region={region} />
        </>
      )}
    </section>
  )
}

function ClassBlock({ view, complete }: { view: ClassView; complete: boolean }) {
  const id = `state-class-${view.classId}`
  return (
    <section className="med-card" aria-labelledby={id}>
      <h4 id={id}>{view.name}</h4>
      <p className="med-note">{view.plainName}</p>
      <p className="state-summary">{summaryLine(view.summary, view.plans.length, complete)}</p>
      <ul className="med-plans">
        {view.plans.map((p) => (
          <li key={p.payer.id} className="med-plan state-row-item">
            <details className="state-row">
              <summary>
                <span className="state-row__main">
                  <strong>{p.payer.name}</strong>
                  <span>{p.pick ?? 'No pick named'}</span>
                </span>
                <PickStatusWord status={p.status} />
              </summary>
              <p className="med-note">
                {PAYER_TYPE_LABEL[p.type]}
                {p.strength && ` · ${p.strength}`} · Tier: {p.tier ?? '—'}
              </p>
              {p.status !== 'clear' && p.restriction && <p className="med-note">{p.restriction}</p>}
              <p className="med-sources">
                <a href={`?${new URLSearchParams({ guide: view.guideId, plan: p.payer.id, class: view.classId })}`}>
                  Open in By plan<span className="sr-only">: {p.payer.name}, {view.name}</span>
                </a>
              </p>
            </details>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Preferences({ guide, rows, topics, onTopic }: { guide: GuideView; rows: PlanRow[]; topics: { id: string; label: string }[]; onTopic: (id: string) => void }) {
  const views = useMemo(() => classViews(guide), [guide])
  const missing = missingPlans(guide, rows)
  return (
    <section className="state-block" aria-labelledby="state-prefers-h">
      <h3 id="state-prefers-h" tabIndex={-1}>What each plan prefers</h3>
      <label>
        Condition
        <select value={guide.topicId} onChange={(e) => onTopic(e.target.value)}>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      {missing.length > 0 && <p data-testid="plans-not-read">We have not read {missing.join('; ')} for this condition.</p>}
      <p className="med-note">
        A brand and its generic are different products of one drug. Strengths can differ by plan.
      </p>
      {views.map((v) => (
        <ClassBlock key={v.classId} view={v} complete={missing.length === 0} />
      ))}
    </section>
  )
}

const SECTIONS = [
  { id: 'state-plans-h', label: 'Plans' },
  { id: 'state-prefers-h', label: 'What each plan prefers' },
  { id: 'state-law-h', label: 'PA law' },
  { id: 'state-top-h', label: 'Top drugs' },
]

/** Moves focus as well as the view, and leaves the URL to the lane's own params. */
function JumpLinks() {
  return (
    <nav className="state-jump" aria-label="On this page">
      {SECTIONS.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          onClick={(e) => {
            e.preventDefault()
            const heading = document.getElementById(s.id)
            heading?.focus({ preventScroll: true })
            heading?.scrollIntoView?.({ block: 'start' })
          }}
        >
          {s.label}
        </a>
      ))}
    </nav>
  )
}

function TopDrugs({ guides, stateCode, region, onOpenDrug }: { guides: GuideView[]; stateCode: string; region: string; onOpenDrug: (entry: string, stateCode: string) => void }) {
  const { top, failed, retry } = useTopDrugs()
  const listed = top?.states[stateCode]
  const rows = useMemo(() => topDrugRows(listed ?? [], guides), [listed, guides])
  return (
    <section className="state-block" aria-labelledby="state-top-h">
      <h3 id="state-top-h" tabIndex={-1}>Most-claimed Part D drugs in {region}</h3>
      {failed ? (
        <p role="alert">
          The top-drug list could not load. <button type="button" onClick={retry}>Retry</button>
        </p>
      ) : !top ? (
        <p role="status">Loading top drugs…</p>
      ) : !listed?.length ? (
        <p>No top-drug data for {region}.</p>
      ) : !rows.length ? (
        <p>None of {region}’s top drugs matches one product in our list.</p>
      ) : (
        <TopDrugList rows={rows} year={top.year} stateCode={stateCode} onOpenDrug={onOpenDrug} />
      )}
    </section>
  )
}

function TopDrugList({ rows, year, stateCode, onOpenDrug }: { rows: TopDrugRow[]; year: number; stateCode: string; onOpenDrug: (entry: string, stateCode: string) => void }) {
  return (
    <>
      <ul className="med-state-list state-top">
        {rows.map((r) => (
          <li key={r.drug}>
            <button type="button" onClick={() => onOpenDrug(r.entry, stateCode)}>
              <span>{r.drug}</span>
              <span className="med-state-list__count">
                No barrier on {r.clear} of {count(r.plans, 'plan')}
                {someNeedSignOff(r.conditional)}
                {r.unconfirmed > 0 && ` · not listed or unconfirmed on ${r.unconfirmed}`} · {r.claims.toLocaleString('en-US')} claims
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="med-note">
        Medicare Part D claims, {year} (CMS). Plan counts cover every plan type in our data. Each drug opens in Across states. A drug that
        doesn’t match one product in our list is left out.
      </p>
    </>
  )
}

/** One state: the plans we hold, the PA law that binds them, what each prefers, and its most-claimed drugs. */
export function StateView({ onOpenDrug }: { onOpenDrug: (entry: string, stateCode: string) => void }) {
  const [asked] = useState(() => readParam('st').toUpperCase())
  const [stateCode, setStateCode] = useState(() => (stateOptions.some((s) => s.code === asked) ? asked : ''))
  const [topicId, setTopicId] = useState(() => readParam('topic'))
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<{ code: string; guides?: GuideView[]; failed?: boolean }>({ code: '' })

  const summaries = useMemo(() => guideOptions.filter((g) => g.stateCode === stateCode), [stateCode])
  const topics = useMemo(() => topicOptions.filter((t) => summaries.some((g) => g.topicId === t.id)), [summaries])
  const topic = topics.some((t) => t.id === topicId) ? topicId : ''
  const region = stateOptions.find((s) => s.code === stateCode)?.region ?? stateCode

  useEffect(() => {
    if (!stateCode) return
    let live = true
    setLoaded({ code: stateCode })
    Promise.all(summaries.map((g) => loadGuideView(g.id))).then(
      (guides) => live && setLoaded({ code: stateCode, guides }),
      (e: unknown) => {
        console.error(e)
        if (live) setLoaded({ code: stateCode, failed: true })
      },
    )
    return () => {
      live = false
    }
  }, [stateCode, summaries, attempt])

  useEffect(() => writeParams(stateCode, topic), [stateCode, topic])

  const current = loaded.code === stateCode ? loaded : null
  const guides = current?.guides
  const rows = useMemo(() => (guides ? planRows(guides) : []), [guides])
  const guide = guides?.find((g) => g.topicId === (topic || topics[0]?.id))

  return (
    <section className="med-workspace state-view" aria-label="One state">
      <h2>One state, every plan we hold</h2>
      <label>
        State
        <select value={stateCode} onChange={(e) => setStateCode(e.target.value)}>
          <option value="">Choose a state</option>
          {stateOptions.map((s) => (
            <option key={s.code} value={s.code}>
              {s.region}
            </option>
          ))}
        </select>
      </label>
      {!stateCode ? (
        <p className="med-note" role="status">
          {asked && !stateOptions.some((s) => s.code === asked)
            ? `We hold no plans for “${asked}”. Choose a state from the list.`
            : 'Choose a state to see its plans, its prior authorization law and what each plan prefers.'}
        </p>
      ) : current?.failed ? (
        <p role="alert">
          Some {region} guides could not load. <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </p>
      ) : !guides ? (
        <p role="status">Loading {count(summaries.length, 'guide')}…</p>
      ) : (
        <>
          <JumpLinks />
          <PlanList rows={rows} region={region} />
          {guide ? <Preferences guide={guide} rows={rows} topics={topics} onTopic={setTopicId} /> : <p className="med-note">No condition on file for {region}.</p>}
          <StateLaw rows={rows} stateCode={stateCode} region={region} />
          <TopDrugs guides={guides} stateCode={stateCode} region={region} onOpenDrug={onOpenDrug} />
        </>
      )}
    </section>
  )
}
