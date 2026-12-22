import { meta } from './formulary'
import { PAYER_TYPE_LABEL, STATUS_LABEL, type MedMap } from './medicationMap'

// data_version and captured lead every row, so a row cut out of the file still says where it came from.
const HEADER = [
  'data_version', 'captured', 'medication', 'state', 'plan', 'payer_type', 'product_name', 'status', 'listed_as',
  'tier', 'restriction', 'verification', 'reviewed', 'source_urls',
]

/** RFC 4180 quoting. A cell a spreadsheet would read as a formula gets a leading apostrophe. */
export function csvCell(value: string): string {
  // Leading spaces too: a spreadsheet trims them and then runs the formula.
  const safe = /^\s*[=+\-@]|^[\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** One row per plan cell of the map, CRLF line ends, behind a byte-order mark so Excel reads it as UTF-8. */
export function medMapCsv(map: MedMap, version: string = meta.version): string {
  const rows = map.states.flatMap((state) =>
    state.plans.flatMap((plan) =>
      plan.cells.map((cell) => [
        version,
        cell.capturedAt,
        map.label,
        state.stateCode,
        plan.payer.name,
        PAYER_TYPE_LABEL[plan.type],
        plan.payer.productName ?? '',
        STATUS_LABEL[cell.status],
        cell.labels.join('; '),
        cell.tier ?? '',
        cell.restriction ?? '',
        cell.verification ?? '',
        cell.lastReviewed ?? '',
        cell.sources.map((s) => s.url).join(' '),
      ]),
    ),
  )
  return '\uFEFF' + [HEADER, ...rows].map((r) => r.map(csvCell).join(',') + '\r\n').join('')
}

export function medMapCsvName(map: MedMap, version: string = meta.version): string {
  const slug = map.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `firstpassrx-${slug}-${version}.csv`
}
