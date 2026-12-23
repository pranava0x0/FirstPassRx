import type { FormularyRecord, PreferredAgent } from '../types/formulary'
export function preferredLabel(agent: PreferredAgent): string
export function medicationEntries(record: FormularyRecord): (
  { label: string; kind: 'pick' } | { label: string; kind: 'alternative' | 'barrier'; index: number }
)[]
export const KEEP_FORM: ReadonlySet<string>
export function productKey(label: string, aliases?: Record<string, string>): string
export const SAME_PRODUCT_SALTS: Readonly<Record<string, readonly string[]>>
export function rawProductKey(label: string): string
export function brandAliases(records: FormularyRecord[], labels?: Iterable<string>): Record<string, string>
export function keyForm(key: string): string
export function plansByKey(guides: readonly { stateCode: string; records: readonly any[] }[], aliases?: Record<string, string>): Map<string, Map<string, Set<string>>>
export function topDrugEntry(plans: Map<string, Map<string, Set<string>>>, aliases: Record<string, string> | undefined, drug: string, stateCode: string, nameOf: (key: string) => string | undefined): string | undefined
