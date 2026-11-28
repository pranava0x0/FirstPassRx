// A previous Git revision is the baseline, so adding a guide never edits an expected-ID array.
export function inventoryLosses(before, after) {
  const losses = []
  const current = new Map(after.guides.map((g) => [g.id, g]))
  for (const old of before.guides) {
    const next = current.get(old.id)
    if (!next) { losses.push(`guide ${old.id}`); continue }
    for (const field of ['payers', 'classes']) {
      const ids = new Set(next[field].map((x) => x.id))
      for (const item of old[field]) if (!ids.has(item.id)) losses.push(`${old.id}/${field}/${item.id}`)
    }
    const cells = new Set(next.records.map((r) => `${r.payerId}/${r.classId}`))
    for (const r of old.records) if (!cells.has(`${r.payerId}/${r.classId}`)) losses.push(`${old.id}/records/${r.payerId}/${r.classId}`)
  }
  return losses
}
