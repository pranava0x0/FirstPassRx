import { Suspense, lazy, useEffect, useRef, useState, type ComponentType } from 'react'
import type { ClassId, PayerId } from './types/formulary'
import {
  GuideProvider,
  defaultGuideId,
  findGuideId,
  firstTopicFor,
  getDefaultGuideView,
  guideOptions,
  loadGuideView,
  meta,
  stateOptions,
  topicOptions,
  type GuideView,
} from './lib/formulary'
import { Disclaimer } from './components/Disclaimer'
import { Controls } from './components/Controls'
import { ResultCard } from './components/ResultCard'
import type { CompareStart } from './components/MedicationLookup'
import { PaDraftProvider } from './lib/paDrafts'

// Loaded when its lane opens. A chunk that cannot load (offline, or replaced by a deploy) must not blank the app.
function lazyLane<P extends object>(name: string, load: () => Promise<ComponentType<P>>) {
  return lazy(() =>
    load().then(
      (component) => ({ default: component }),
      (e: unknown) => {
        console.error(e)
        const Failed: ComponentType<P> = () => (
          <p role="alert">
            {name} could not load. <button className="desk-action" onClick={() => window.location.reload()}>Reload the page</button>
          </p>
        )
        return { default: Failed }
      },
    ),
  )
}
const StateView = lazyLane('By state', () => import('./components/StateView').then((m) => m.StateView))
const MedicationLookup = lazyLane('By medication', () => import('./components/MedicationLookup').then((m) => m.MedicationLookup))
const PlanComparison = lazyLane('The comparison', () => import('./components/MedicationLookup').then((m) => m.PlanComparison))
const MedicationMap = lazyLane('Across states', () => import('./components/MedicationMap').then((m) => m.MedicationMap))
const loading = <p role="status">Loading…</p>

const PANEL_ID = 'result-panel'
const LAST_PICK_KEY = 'fprx:last-pick'

interface Pick {
  guideId: string
  payerId?: string
  classId?: string
}

// Browser storage can be missing or throw (private mode, blocked site data) — a lost
// "remember my plan" must never break the page.
function readLastPick(): Pick | null {
  try {
    const raw = window.localStorage.getItem(LAST_PICK_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Pick>
    return typeof parsed.guideId === 'string' ? (parsed as Pick) : null
  } catch {
    return null
  }
}

/** A guide with the picked plan and class, or its first of each where the pick names none it has. */
function selectionFor(guide: GuideView, pick?: Pick) {
  return {
    guide,
    payerId: (guide.payers.find((p) => p.id === pick?.payerId) ?? guide.payers[0]!).id as PayerId,
    classId: (guide.activeClasses.find((c) => c.id === pick?.classId) ?? guide.activeClasses[0]!).id as ClassId,
  }
}

function writeLastPick(pick: Pick): void {
  try {
    window.localStorage.setItem(LAST_PICK_KEY, JSON.stringify(pick))
  } catch {
    // Storage unavailable: the URL still carries the pick.
  }
}
type Lane = 'plan' | 'drug' | 'state' | 'map'
// The URL params each lane owns; opening a lane clears the others'.
const LANE_PARAMS: Record<Lane, readonly string[]> = {
  plan: ['guide', 'plan', 'class'],
  drug: ['guide', 'plan', 'class'],
  state: ['view', 'st', 'topic'],
  map: ['med', 'state'],
}
function initialLane(): Lane {
  if (typeof window === 'undefined') return 'plan'
  const params = new URLSearchParams(window.location.search)
  return params.get('view') === 'state' ? 'state' : params.has('med') ? 'map' : 'plan'
}

const tabId = (c: ClassId) => `tab-${c}`

export default function App() {
  return <PaDraftProvider><CoverageDesk /></PaDraftProvider>
}

function CoverageDesk() {
  // ?med= deep-links the per-medication map, ?view=state the state view.
  const [lane,setLaneState] = useState<Lane>(initialLane)
  // `params` seed the lane being opened, which reads them from the URL as it mounts.
  // `push` adds a history entry, so Back returns to the lane being left.
  function setLane(next: Lane, params: Record<string, string> = {}, push = false) {
    const url = new URL(window.location.href)
    for (const k of Object.values(LANE_PARAMS).flat()) if (!LANE_PARAMS[next].includes(k)) url.searchParams.delete(k)
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
    if (push) {
      // The entry being left may be the page's first, whose state is null; mark it so Back is recognised.
      window.history.replaceState({}, '')
      window.history.pushState({}, '', url.toString())
    } else if (url.toString() !== window.location.href) window.history.replaceState({}, '', url.toString())
    setLaneState(next)
  }
  // Back and Forward re-open the lane the URL names and what it was showing. The state and map views are
  // remounted (popped), since both read the URL as they mount; By plan's pick is put back from it
  // (restorePlanPick). By medication has no URL of its own to leave.
  const [popped, setPopped] = useState(0)
  const onPop = useRef<(e: PopStateEvent) => void>(() => {})
  onPop.current = (e) => {
    if (e.state === null) return // a skip link or other #fragment, not a lane
    const next = initialLane()
    setLaneState((current) => (next === 'plan' && current === 'drug' ? current : next))
    if (next === 'plan') restorePlanPick()
    else setComparison(null)
    setPopped((n) => n + 1)
  }
  useEffect(() => {
    const listener = (e: PopStateEvent) => onPop.current(e)
    window.addEventListener('popstate', listener)
    return () => window.removeEventListener('popstate', listener)
  }, [])
  const [visitedLookup,setVisitedLookup] = useState(false)
  const [comparison,setComparison] = useState<CompareStart|null>(null)
  const compareTrigger = useRef<HTMLElement | null>(null)
  function openComparison(start: CompareStart) {
    compareTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setComparison(start)
  }
  function closeComparison() {
    setComparison(null)
    requestAnimationFrame(() => compareTrigger.current?.focus())
  }
  // Where a returning prescriber left off: the URL wins (a shared link), then the last pick on
  // this device (most prescribers repeat the same one or two plans all day), then the default.
  function getInitialPick(): Pick {
    if (typeof window === 'undefined') return { guideId: defaultGuideId }
    const params = new URLSearchParams(window.location.search)
    const gId = params.get('guide')
    if (gId && guideOptions.some((g) => g.id === gId)) {
      return { guideId: gId, payerId: params.get('plan') ?? undefined, classId: params.get('class') ?? undefined }
    }
    const saved = readLastPick()
    if (saved && guideOptions.some((g) => g.id === saved.guideId)) return saved
    return { guideId: defaultGuideId }
  }

  // Read once: effects can run twice (StrictMode) and the URL sync below rewrites the URL, so a
  // second read would see our own write instead of the link the user opened.
  const [initialPick] = useState(getInitialPick)
  const [selection, setSelection] = useState(() => {
    const guide = getDefaultGuideView()
    return selectionFor(guide, initialPick.guideId === guide.id ? initialPick : undefined)
  })
  const { guide, payerId, classId } = selection
  const [loadingGuideId, setLoadingGuideId] = useState<string | null>(null)
  const [guideLoadError, setGuideLoadError] = useState(false)
  const guideRequest = useRef(0)
  useEffect(() => () => {
    // A completed import must not write history/storage after this app has unmounted.
    guideRequest.current += 1
  }, [])

  // State and prescription type are picked independently of which guide is actually
  // loaded — most (state, topic) pairs don't have a guide yet (see backlog.md). Seeded from
  // the same default guide as `selection` above (not a URL-targeted guide) so the tabs and
  // the rendered content always describe the same guide on first paint; switchGuide moves
  // them together once a non-default guide actually finishes loading, instead of the tabs
  // jumping ahead of content that hasn't arrived yet.
  const defaultSummary = guideOptions.find((g) => g.id === defaultGuideId) ?? guideOptions[0]!
  const [stateCode, setStateCode] = useState(defaultSummary.stateCode)
  const [topicId, setTopicId] = useState(defaultSummary.topicId)
  const activeGuideId = findGuideId(stateCode, topicId)

  // False until a linked/remembered guide has finished loading, so the URL/storage sync below
  // can't overwrite a shared link with the default guide during that first fetch.
  const hydrated = useRef(initialPick.guideId === defaultGuideId)

  useEffect(() => {
    if (initialPick.guideId !== defaultGuideId) void switchGuide(initialPick.guideId, false, initialPick)
  }, [])

  // Keep the plan + class in the URL (shareable, survives reload) and remember the pick on
  // this device. Only once the loaded guide matches the picker, so a half-switched state
  // never gets written.
  useEffect(() => {
    // The medication map (?med=, ?state=) and the state view (?view=, ?st=, ?topic=) own the URL
    // while open; the plan pick is still remembered on this device.
    if (!hydrated.current || activeGuideId === undefined || activeGuideId !== guide.id) return
    if (lane === 'map' || lane === 'state') {
      writeLastPick({ guideId: guide.id, payerId, classId })
      return
    }
    const url = new URL(window.location.href)
    url.searchParams.set('guide', guide.id)
    url.searchParams.set('plan', payerId)
    url.searchParams.set('class', classId)
    if (url.toString() !== window.location.href) window.history.replaceState({}, '', url.toString())
    writeLastPick({ guideId: guide.id, payerId, classId })
  }, [guide.id, payerId, classId, activeGuideId, lane])

  // Changing state keeps the condition when that state has it; otherwise jump to the state's
  // first available condition instead of landing on an empty "not covered" page.
  function onState(code: string) {
    setStateCode(code)
    if (!findGuideId(code, topicId)) {
      const fallback = firstTopicFor(code)
      if (fallback) setTopicId(fallback)
    }
  }

  useEffect(() => {
    if (!activeGuideId) {
      setGuideLoadError(false)
      setLoadingGuideId(null)
      // Clear a stale ?guide= param so a reload lands on the default guide instead of
      // silently reverting to whatever unrelated guide it used to name. This doesn't
      // reproduce the exact gap selection itself (state/topic aren't persisted in the
      // URL at all yet — see backlog.md), only prevents the wrong-guide revert.
      if (new URLSearchParams(window.location.search).has('guide')) {
        const url = new URL(window.location.href)
        url.searchParams.delete('guide')
        url.searchParams.delete('plan')
        url.searchParams.delete('class')
        window.history.replaceState({}, '', url.toString())
      }
      return
    }
    // Initial URL hydration owns its pending request until its guide replaces the defaults.
    if (!hydrated.current && activeGuideId === defaultGuideId) return
    void switchGuide(activeGuideId)
  }, [activeGuideId])

  // Switching guide swaps the whole dataset (payers + classes differ), so reset the
  // selection to the new guide's defaults rather than carry a now-invalid payer/class.
  async function switchGuide(id: string, updateUrl = true, pick?: Pick): Promise<void> {
    if (id === guide.id) {
      ++guideRequest.current
      setLoadingGuideId(null)
      setGuideLoadError(false)
      return
    }
    // A request with its own pick (a popped history entry) replaces a pending one, which would push.
    if (loadingGuideId === id && !pick) return
    const request = ++guideRequest.current
    setLoadingGuideId(id)
    setGuideLoadError(false)
    try {
      const nextGuide = await loadGuideView(id)
      if (request !== guideRequest.current) return
      setSelection(selectionFor(nextGuide, pick))
      // Move the tabs together with the content, never ahead of it (a no-op when this came
      // from the user picking these exact tabs; keeps them in sync on the initial URL load).
      setStateCode(nextGuide.stateCode)
      setTopicId(nextGuide.topicId)

      if (updateUrl) {
        const url = new URL(window.location.href)
        url.searchParams.set('guide', id)
        url.searchParams.delete('plan')
        url.searchParams.delete('class')
        // The entry being left may be the page's first, whose state is null; mark it so Back is recognised.
        window.history.replaceState({}, '')
        window.history.pushState({}, '', url.toString())
      }
    } catch {
      if (request === guideRequest.current) setGuideLoadError(true)
    } finally {
      if (request === guideRequest.current) {
        hydrated.current = true
        setLoadingGuideId(null)
      }
    }
  }

  // Puts back the guide, plan and class a popped URL names, adding no history entry. An entry with no
  // ?guide= (another lane's) keeps what is loaded.
  function restorePlanPick() {
    const params = new URLSearchParams(window.location.search)
    const summary = guideOptions.find((g) => g.id === params.get('guide'))
    if (!summary) return
    const pick: Pick = { guideId: summary.id, payerId: params.get('plan') ?? undefined, classId: params.get('class') ?? undefined }
    // The tabs move first: until the guide arrives the lane reads as loading, and the URL sync leaves
    // the popped entry alone.
    setStateCode(summary.stateCode)
    setTopicId(summary.topicId)
    if (summary.id !== guide.id) {
      void switchGuide(summary.id, false, pick)
      return
    }
    void switchGuide(summary.id) // already loaded: this only cancels a pending load
    hydrated.current = true
    setSelection((current) => selectionFor(current.guide, pick))
  }

  const payer = guide.getPayer(payerId)
  const drugClass = guide.getClass(classId)
  const record = guide.getRecord(payerId, classId)
  // The loaded guide can briefly lag the current state/topic pick while a chunk fetches (or
  // fail to catch up at all, on error) — gate on the two actually matching so stale
  // Controls/ResultCard content never renders under tabs that have already moved on.
  const guideReady = activeGuideId !== undefined && activeGuideId === guide.id

  return (
    <GuideProvider value={guide}>
      <a className="skip-link" href={lane==='map' && !comparison ? '#map-panel' : lane==='state' && !comparison ? '#state-panel' : comparison || lane==='drug' ? '#med-panel' : `#${PANEL_ID}`}>
        Skip to result
      </a>

      <div className="shell">
        <header className="masthead" role="banner">
          <div className="masthead__row">
            <h1 className="masthead__mark">
              <img src={import.meta.env.BASE_URL + 'fprx.svg'} alt="" /> <i>FirstPass</i><span className="rx">Rx</span>
            </h1>
          </div>
        </header>

        <main role="main">
          <nav className="lookup-nav" aria-label="Lookup method">
            <button aria-pressed={lane==='plan'} onClick={()=>{setLane('plan');setComparison(null)}}>By plan</button>
            <button aria-pressed={lane==='drug'} onClick={()=>{setVisitedLookup(true);setLane('drug');setComparison(null)}}>By medication</button>
            <button aria-pressed={lane==='state'} onClick={()=>{setLane('state',{view:'state'});setComparison(null)}}>By state</button>
            <button aria-pressed={lane==='map'} onClick={()=>{setLane('map');setComparison(null)}}>Across states</button>
          </nav>
          <div hidden={lane!=='plan' || !!comparison}>
          <Controls
            payerId={payerId}
            classId={classId}
            onPayer={(nextPayerId) =>
              setSelection((current) => ({ ...current, payerId: nextPayerId }))
            }
            onClass={(nextClassId) =>
              setSelection((current) => ({ ...current, classId: nextClassId }))
            }
            panelId={PANEL_ID}
            tabId={tabId}
            stateOptions={stateOptions}
            topicOptions={topicOptions}
            stateCode={stateCode}
            topicId={topicId}
            onState={onState}
            onTopic={setTopicId}
            loadingGuideId={loadingGuideId}
            guideLoadError={guideLoadError}
            hasGuide={guideReady}
          />

          <hr className="section-divider" />

          {!activeGuideId ? (
            <section id={PANEL_ID} className="result" aria-live="polite">
              <div className="doc">
                <div className="highlights">
                  <p className="agent__plain">
                    No formulary guide covers this state and prescription type yet.
                    Pick a different combination above.
                  </p>
                </div>
              </div>
            </section>
          ) : !guideReady ? (
            <section id={PANEL_ID} className="result" aria-live="polite" aria-busy={loadingGuideId !== null}>
              <div className="doc">
                <div className="highlights">
                  <p className="agent__plain">
                    {guideLoadError
                      ? 'This guide could not load. Check your connection and try again.'
                      : 'Loading this state and prescription type…'}
                  </p>
                </div>
              </div>
            </section>
          ) : record && payer && drugClass ? (
            <ResultCard
              record={record}
              payer={payer}
              panelId={PANEL_ID}
              labelId={tabId(classId)}
              onCompare={drug=>openComparison({drug,guideId:guide.id,classId,payerId})}
            />
          ) : (
            <section id={PANEL_ID} className="result" aria-live="polite">
              <div className="doc">
                <div className="highlights">
                  <p className="agent__plain">
                    No record exists for this plan and class yet. Add one in{' '}
                    <code>src/data/formulary/</code>.
                  </p>
                </div>
              </div>
            </section>
          )}
          </div>
          <div id="med-panel" tabIndex={-1} hidden={lane!=='drug' && !comparison}>
            {visitedLookup && <div hidden={lane!=='drug' || !!comparison}><Suspense fallback={loading}><MedicationLookup compare={openComparison}/></Suspense></div>}
            {comparison && <Suspense fallback={loading}><PlanComparison start={comparison} back={closeComparison}/></Suspense>}
          </div>
          {lane==='state' && !comparison && <div id="state-panel" tabIndex={-1}><Suspense fallback={loading}><StateView key={popped} onOpenDrug={(med,state)=>setLane('map',{med,state},true)}/></Suspense></div>}
          {lane==='map' && !comparison && <div id="map-panel" tabIndex={-1}><Suspense fallback={loading}><MedicationMap key={popped}/></Suspense></div>}
        </main>

        <section className="disclaimer-group">
          <Disclaimer />
        </section>

        <footer className="footer" role="contentinfo">
          <p>
            <strong>FirstPassRx</strong> is reference only. Data v{meta.version}{lane === 'plan' && !comparison && guideReady ? ', captured ' + guide.capturedAt : ''}; confirm before prescribing.
          </p>
          <p>
            Open source ·{' '}
            <a
              href="https://github.com/pranava0x0/FirstPassRx"
              target="_blank"
              rel="noopener noreferrer"
            >
              github.com/pranava0x0/FirstPassRx
            </a>{' '}
            ·{' '}
            <a
              href="https://github.com/pranava0x0/FirstPassRx/tree/main/src/data/formulary"
              target="_blank"
              rel="noopener noreferrer"
            >
              correct a cell &rarr;
            </a>
          </p>
          <p>
            Built by{' '}
            <a href="https://www.pranavaraparla.com" target="_blank" rel="noopener noreferrer">
              Pranava Raparla
            </a>
          </p>
        </footer>
      </div>
    </GuideProvider>
  )
}
