import { useEffect, useMemo, useState } from 'react'
import { guideOptions, loadGuideView, stateOptions, topicOptions, type GuideView } from '../lib/formulary'
import { PAYER_TYPE_LABEL } from '../lib/medicationMap'
import { loadPaStateRules, usePaRules } from '../lib/paRules'
import {
  PICK_STATUS_LABEL,
  PICK_STATUS_MARK,
  classViews,
  planRows,
  topDrugRows,
  type ClassSummary,
  type ClassView,
  type PickStatus,
  type PlanRow,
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

const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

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
      <h3 id="state-plans-h">Plans in our data ({rows.length})</h3>
      <p className="med-note">
        These are the {region} plans we have read, not every plan sold there. Each count is over the drug classes we hold for that plan. “No
        barrier” means the plan’s own pick needs no PA or step therapy; a quantity limit may apply.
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
            <p>
              <span className="med-status med-status--pa">
                <span aria-hidden="true">{STATUS_GLYPH.pa}</span> PA, step or no covered agent
              </span>{' '}
              in {r.barrier} of {r.classes}
              {r.unconfirmed > 0 && <span className="med-note"> · unconfirmed in {r.unconfirmed}</span>}
            </p>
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

/** Plan types that get their own rules. Fee-for-service and managed Medicaid share one clock. */
const LAW_GROUPS: readonly { label: string; segments: readonly Segment[] }[] = [
  { label: 'Medicaid', segments: ['medicaid-ffs', 'medicaid-mco'] },
  { label: 'Commercial, exchange plans', segments: ['commercial-exchange'] },
  { label: 'Commercial, employer plans', segments: ['commercial-employer'] },
  { label: 'Medicare Part D', segments: ['medicare-part-d'] },
]

function LawGroup({ label, segment, stateCode, region }: { label: string; segment: Segment; stateCode: string; region: string }) {
  const rules = usePaRules(stateCode, segment)
  if (!rules) return null
  const { clock, stepLaw, exceptionClock } = rules
  const hint = 'Exception grounds the law lists:'
  return (
    <div className="state-law">
      <h4>{label}</h4>
      <PaLawNotes rules={rules} clock={clock} stepLaw={stepLaw} commercial={false} groundsHint={hint} />
      {exceptionClock && <PaLawNotes rules={rules} clock={exceptionClock} commercial={false} />}
      {!clock && (
        <p className="med-note">
          We hold no verified {region} decision deadline for prior authorization on these plans.
        </p>
      )}
      {segment.startsWith('commercial') && !stepLaw && <p className="med-note">We hold no verified {region} step-therapy law for these plans.</p>}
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
      <h3 id="state-law-h">Prior authorization law</h3>
      {status === 'failed' ? (
        <p role="alert">
          The law file could not load. <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </p>
      ) : status === 'loading' ? (
        <p role="status">Loading law…</p>
      ) : (
        LAW_GROUPS.flatMap((g) => {
          const segment = g.segments.find((s) => present.has(s))
          return segment ? [<LawGroup key={g.label} label={g.label} segment={segment} stateCode={stateCode} region={region} />] : []
        })
      )}
    </section>
  )
}

/** Whether the plans agree, and which products get past all of them. */
export function summaryLine(s: ClassSummary, plans: number): string {
  if (s.kind === 'same') return `Same pick on every plan: ${s.product}.`
  const lead =
    s.kind === 'none'
      ? 'No plan names a pick in this class.'
      : s.kind === 'sameBarrier'
        ? `Every plan picks ${s.product}, with no barrier on ${s.clearPlans} of ${plans}.`
        : `Plans differ: ${count(s.picks, 'distinct pick')}${s.noPick ? `; ${count(s.noPick, 'plan')} ${s.noPick === 1 ? 'names' : 'name'} none` : ''}.`
  return s.clears.length ? `${lead} Clears every plan without PA: ${s.clears.join('; ')}.` : lead
}

function ClassBlock({ view }: { view: ClassView }) {
  const id = `state-class-${view.classId}`
  return (
    <section className="med-card" aria-labelledby={id}>
      <h4 id={id}>{view.name}</h4>
      <p className="med-note">{view.plainName}</p>
      <p className="state-summary">{summaryLine(view.summary, view.plans.length)}</p>
      <ul className="med-plans">
        {view.plans.map((p) => (
          <li key={p.payer.id} className="med-plan">
            <p>
              <strong>{p.payer.name}</strong> · {PAYER_TYPE_LABEL[p.type]}
            </p>
            <p>
              {p.pick ? (
                <>
                  {p.pick}
                  {p.strength && <span className="med-note"> · {p.strength}</span>}
                </>
              ) : (
                'No pick named'
              )}
            </p>
            <p>
              <PickStatusWord status={p.status} />
              <span className="med-note"> · Tier: {p.tier ?? '—'}</span>
            </p>
            {p.status !== 'clear' && p.restriction && <p className="med-note">{p.restriction}</p>}
            <p className="med-sources">
              <a href={`?${new URLSearchParams({ guide: view.guideId, plan: p.payer.id, class: view.classId })}`}>
                Open in By plan<span className="sr-only">: {p.payer.name}, {view.name}</span>
              </a>
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Preferences({ guide, topics, onTopic }: { guide: GuideView; topics: { id: string; label: string }[]; onTopic: (id: string) => void }) {
  const views = useMemo(() => classViews(guide), [guide])
  return (
    <section className="state-block" aria-labelledby="state-prefers-h">
      <h3 id="state-prefers-h">What each plan prefers</h3>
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
      <p className="med-note">
        Picks are compared by product name and form. A brand and its generic count as two, and so can one drug that two plans describe in different
        words. Strengths can differ by plan.
      </p>
      {views.map((v) => (
        <ClassBlock key={v.classId} view={v} />
      ))}
    </section>
  )
}

function TopDrugs({ guides, stateCode, region, onOpenDrug }: { guides: GuideView[]; stateCode: string; region: string; onOpenDrug: (entry: string, stateCode: string) => void }) {
  const top = useTopDrugs()
  const rows = useMemo(() => (top ? topDrugRows(top.states[stateCode] ?? [], guides) : []), [top, stateCode, guides])
  if (!top || !rows.length) return null
  return (
    <section className="state-block" aria-labelledby="state-top-h">
      <h3 id="state-top-h">Most-claimed Part D drugs in {region}</h3>
      <ul className="med-state-list state-top">
        {rows.map((r) => (
          <li key={r.drug}>
            <button type="button" onClick={() => onOpenDrug(r.entry, stateCode)}>
              <span>{r.drug}</span>
              <span className="med-state-list__count">
                No barrier on {r.clear} of {count(r.plans, 'plan')}
                {r.unconfirmed > 0 && ` · not listed or unconfirmed on ${r.unconfirmed}`} · {r.claims.toLocaleString('en-US')} claims
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="med-note">
        Medicare Part D claims, {top.year} (CMS). Plan counts cover every plan type in our data. Each drug opens in Across states. A drug that
        doesn’t match one product in our list is left out.
      </p>
    </section>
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
          <PlanList rows={rows} region={region} />
          <StateLaw rows={rows} stateCode={stateCode} region={region} />
          {guide ? <Preferences guide={guide} topics={topics} onTopic={setTopicId} /> : <p className="med-note">No condition on file for {region}.</p>}
          <TopDrugs guides={guides} stateCode={stateCode} region={region} onOpenDrug={onOpenDrug} />
        </>
      )}
    </section>
  )
}
