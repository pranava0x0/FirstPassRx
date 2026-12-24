import { useEffect, useState } from 'react'

/** A cited document, labelled by the payer or label it is. */
export interface GuidanceSource {
  url: string
  label: string
}

/** What payer reviewers commonly look for in one drug class, plus a fictional sample. */
export interface ClassGuidance {
  evidence: string[]
  renewal: string
  sampleRationale: string
  sampleTrial: string
  sources: GuidanceSource[]
}

type GuidanceFile = { meta: { captured_at: string; note: string }; classes: Record<string, ClassGuidance> }

let loaded: GuidanceFile | null = null
let pending: Promise<GuidanceFile> | null = null

/** Loaded on first use so the main bundle does not carry it. */
export function loadGuidance(): Promise<GuidanceFile> {
  pending ??= import('../data/pa-guidance.json').then(
    (m) => {
      loaded = (m.default ?? m) as GuidanceFile
      return loaded
    },
    (err: unknown) => {
      // Forget the failure so the next worksheet retries, and say why it failed.
      pending = null
      console.error('PA class guidance failed to load', err)
      throw err
    },
  )
  return pending
}

export function usePaGuidance(classId: string): { guidance: ClassGuidance | null; capturedAt: string } {
  const [file, setFile] = useState<GuidanceFile | null>(loaded)
  useEffect(() => {
    if (file) return
    let live = true
    // loadGuidance logs the failure and resets itself; the panel just stays without guidance.
    loadGuidance().then((f) => live && setFile(f), () => undefined)
    return () => {
      live = false
    }
  }, [file])
  return { guidance: file?.classes[classId] ?? null, capturedAt: file?.meta.captured_at ?? '' }
}
