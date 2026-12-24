import { createHash } from 'node:crypto'

/** Source selectors can be full URLs whose query strings contain additional equals signs. */
export function sourceOption(args, name) {
  const prefix = `--${name}=`
  return args.find((arg) => arg.startsWith(prefix))?.slice(prefix.length) ?? ''
}

/** Stable, collision-resistant id for state-index sources that lack their own source id. */
export function stateSourceId(stateCode, url) {
  const digest = createHash('sha256').update(url).digest('hex').slice(0, 16)
  return `state-${stateCode.toLowerCase()}-${digest}`
}

/** Reference IDs are guide-scoped. Preserve the historical ID for its first URL, but
 * keep another guide's different URL under a stable suffix instead of silently dropping it. */
export function guideSourceTargets(guides) {
  const targets = new Map()
  for (const guide of guides) for (const ref of guide.references) {
    const prior = targets.get(ref.id)
    const id = prior && prior.url !== ref.url
      ? `${ref.id}-${createHash('sha256').update(ref.url).digest('hex').slice(0, 16)}`
      : ref.id
    if (targets.has(id) && targets.get(id).url !== ref.url) throw new Error(`Archive source ID collision: ${id}`)
    if (!targets.has(id)) targets.set(id, { id, label: ref.label, url: ref.url })
  }
  return targets
}

/** PA class guidance cites documents that no formulary record does. Archive them too, or a full
 * run would prune their manifest entries. A URL already covered by another target keeps that id. */
export function addGuidanceTargets(targets, classes) {
  const urls = new Set([...targets.values()].map((t) => t.url))
  for (const [classId, { sources }] of Object.entries(classes)) for (const { url } of sources) {
    if (urls.has(url)) continue
    urls.add(url)
    const id = `pa-guidance-${createHash('sha256').update(url).digest('hex').slice(0, 16)}`
    targets.set(id, { id, label: `PA guidance: ${classId}`, url })
  }
  return targets
}
