// Shared offline validator input. Match the live covered names, excluding illustrative
// cells, placeholder picks and future classes. Barrier products are not priced as alternatives.
export function coveredCashNames(guides) {
  const names = new Set()
  for (const guide of guides) {
    const active = new Set(guide.classes.filter((c) => !c.comingSoon).map((c) => c.id))
    for (const record of guide.records) {
      if (!active.has(record.classId) || record.verification === 'example') continue
      if (!record.noCoveredAgent) {
        names.add(record.preferredAgent.inn)
        if (record.preferredAgent.brand) names.add(record.preferredAgent.brand)
      }
      for (const alt of record.alternatives ?? []) names.add(alt.drug)
    }
  }
  return [...names].sort()
}

export function cashGapChanges(current, known) {
  const now = new Set(current)
  const prior = new Set(known)
  return {
    added: [...now].filter((name) => !prior.has(name)).sort(),
    resolved: [...prior].filter((name) => !now.has(name)).sort(),
  }
}
