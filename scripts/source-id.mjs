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
