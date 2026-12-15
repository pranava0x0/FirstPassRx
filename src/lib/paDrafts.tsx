import {
  createContext,
  useContext,
  useState,
  type ReactNode,
  type SetStateAction,
  type Dispatch,
} from 'react'
import type { FormularyRecord, PaItem, PayerMeta } from '../types/formulary'
import type { PaRequestInput } from './paRequest'

type Drafts = Map<string, PaRequestInput>
const Context = createContext<[Drafts, Dispatch<SetStateAction<Drafts>>] | null>(null)

/** Session storage: a reload keeps the worksheet, closing the tab drops it. Never localStorage. */
export const DRAFTS_KEY = 'fprx:pa-drafts'

function loadDrafts(): Drafts {
  try {
    const raw = window.sessionStorage.getItem(DRAFTS_KEY)
    if (!raw) return new Map()
    return new Map(JSON.parse(raw) as [string, PaRequestInput][])
  } catch {
    return new Map()
  }
}

function saveDrafts(drafts: Drafts) {
  try {
    if (drafts.size === 0) window.sessionStorage.removeItem(DRAFTS_KEY)
    else window.sessionStorage.setItem(DRAFTS_KEY, JSON.stringify([...drafts]))
  } catch {
    // Storage blocked: the draft lives in memory for this page only.
  }
}

/** One key per blocked drug on one plan; the request and the prescriber appeal share it. */
export function paDraftKey(guideId: string, record: FormularyRecord, payer: PayerMeta, item: PaItem): string {
  return JSON.stringify([guideId, record.classId, payer.id, item.drug, item.reason])
}

/** Fill fields a draft saved by an older version lacks, so a reload never crashes the form. */
function normalize(stored: PaRequestInput, empty: PaRequestInput): PaRequestInput {
  return {
    ...empty,
    ...stored,
    denial: { ...empty.denial, ...(stored.denial ?? {}) },
    steps: (stored.steps ?? empty.steps).map((s) => ({ ...s, dates: s.dates ?? '', detail: s.detail ?? '' })),
  }
}

export function PaDraftProvider({ children }: { children: ReactNode }) {
  const value = useState<Drafts>(loadDrafts)
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function usePaDraft(key: string, empty: () => PaRequestInput) {
  const shared = useContext(Context)
  const [local, setLocal] = useState(empty)
  if (!shared) return [local, setLocal, () => setLocal(empty())] as const
  const [drafts, update] = shared
  const current = () => {
    const stored = drafts.get(key)
    return stored ? normalize(stored, empty()) : empty()
  }
  const set = (action: SetStateAction<PaRequestInput>) =>
    update((prev) => {
      const next = new Map(prev)
      const stored = prev.get(key)
      const base = stored ? normalize(stored, empty()) : empty()
      next.set(key, typeof action === 'function' ? action(base) : action)
      saveDrafts(next)
      return next
    })
  const clear = () =>
    update((prev) => {
      const next = new Map(prev)
      next.delete(key)
      saveDrafts(next)
      return next
    })
  return [current(), set, clear] as const
}
