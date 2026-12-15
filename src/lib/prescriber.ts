import { useSyncExternalStore } from 'react'
import { EMPTY_PRESCRIBER, type Prescriber } from './paRequest'

/**
 * The prescriber's own letterhead details (name, NPI, phone, fax), kept in this browser so they
 * are not retyped on every request. Prescriber details only: patient data never goes here.
 */
export const PRESCRIBER_KEY = 'fprx:prescriber'

const listeners = new Set<() => void>()
let cache: Prescriber | null = null

function read(): Prescriber {
  if (cache) return cache
  let stored: Partial<Prescriber> = {}
  try {
    stored = JSON.parse(window.localStorage.getItem(PRESCRIBER_KEY) ?? '{}') as Partial<Prescriber>
  } catch {
    stored = {}
  }
  const clean = Object.fromEntries(
    Object.keys(EMPTY_PRESCRIBER).map((k) => [k, typeof stored[k as keyof Prescriber] === 'string' ? stored[k as keyof Prescriber] : '']),
  ) as unknown as Prescriber
  cache = clean
  return clean
}

export function savePrescriber(next: Prescriber): void {
  cache = next
  const empty = Object.values(next).every((v) => v.trim() === '')
  try {
    if (empty) window.localStorage.removeItem(PRESCRIBER_KEY)
    else window.localStorage.setItem(PRESCRIBER_KEY, JSON.stringify(next))
  } catch {
    // Storage blocked (private mode): keep the details for this page only.
  }
  listeners.forEach((l) => l())
}

// Another tab saved new details: drop the cached copy so this tab shows them and never writes
// its stale copy back.
function onStorage(e: StorageEvent) {
  if (e.key !== PRESCRIBER_KEY && e.key !== null) return
  cache = null
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  if (listeners.size === 0) window.addEventListener('storage', onStorage)
  listeners.add(l)
  return () => {
    listeners.delete(l)
    if (listeners.size === 0) window.removeEventListener('storage', onStorage)
  }
}

/** Test hook: forget the in-memory copy so the next read comes from storage. */
export function resetPrescriberCache(): void {
  cache = null
}

export function usePrescriber(): [Prescriber, (patch: Partial<Prescriber>) => void] {
  const value = useSyncExternalStore(subscribe, read, () => EMPTY_PRESCRIBER)
  return [value, (patch) => savePrescriber({ ...read(), ...patch })]
}
