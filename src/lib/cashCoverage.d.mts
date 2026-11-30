import type { Guide } from '../types/formulary'
export function coveredCashNames(guides: Guide[]): string[]
export function cashGapChanges(current: string[], known: string[]): { added: string[]; resolved: string[] }
