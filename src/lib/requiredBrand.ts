/** The brand a brand-over-generic pick must be filled as, else undefined. Its generic needs
 * authorization, so the generic's price is not what this pick costs. A "brand" field that itself
 * says "generic ..." names the generic. Kept apart from cash.ts so the status code can ask without
 * loading the price rules (scripts/test-plan.mjs follows imports). */
export function requiredBrand(record: { boglActive: boolean; preferredAgent: { brand?: string | null } }): string | undefined {
  const brand = record.boglActive ? record.preferredAgent.brand : undefined
  return brand && !/^generic\b/i.test(brand) ? brand : undefined
}
