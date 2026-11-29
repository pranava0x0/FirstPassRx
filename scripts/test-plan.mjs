// Associations are about behavior dependencies, not the filenames mentioned inside tests.
// Unknown executable inputs fall back to the full suite. This is a fast-loop aid, not a ship gate.
export function testPlan(paths) {
  const tests = new Set()
  const checks = new Set()
  let full = false
  let typecheck = false
  for (const path of paths) {
    if (path.startsWith('sources/')) { tests.add('src/lib/redactSecrets.test.ts'); continue }
    if (/^docs\/(?:priority-lists\.(?:json|md)|state-top-drugs\.md)$/.test(path)) {
      checks.add('priorities:check')
      if (path === 'docs/state-top-drugs.md') checks.add('top-drugs:check')
      continue
    }
    if (/^uat\/.*\.json$/.test(path)) { checks.add('test:scripts'); continue }
    if (/^(?:docs\/|uat\/)|\.(?:md|pdf|png|jpg|svg)$/.test(path)) continue
    if (/^(?:package(?:-lock)?\.json|.*config\.[^/]+|\.github\/|src\/(?:data\/|types\/|App\.|main\.|test\/))/.test(path)) { full = true; continue }
    if (/^scripts\//.test(path)) {
      checks.add('test:scripts')
      if (/inventory/.test(path)) checks.add('check:inventory')
      if (/priorit|state-top-drugs/.test(path)) checks.add('priorities:check')
      if (/build-seo/.test(path)) checks.add('build:seo:check')
      if (/source-registry|source-row-floors/.test(path)) { checks.add('sources:check-registry'); checks.add('sources:check-cached') }
      if (/label-|dose-lib|check-dose/.test(path)) {
        tests.add('src/lib/dose-lib.test.ts'); tests.add('src/lib/sig.test.ts'); tests.add('src/lib/formulary.test.ts')
      }
      if (/costplus/.test(path)) { tests.add('src/lib/costplus-lib.test.ts'); tests.add('src/lib/cash.test.ts') }
      // Pure audit normalization is covered by script fixtures; the CLI stays conservative.
      if (/^scripts\/audit-(?:names|row-facts)\.mjs$/.test(path)) continue
      // Other data-mutating/extracting scripts have no complete association yet.
      if (!/priorit|state-top-drugs|test-plan|test-changed|inventory|tests\/|build-seo|label-|dose-lib|check-dose|costplus|source-registry|source-row-floors|check-uat|uat-interactions/.test(path)) full = true
      continue
    }
    if (/^public\/(?:robots\.txt|sitemap\.xml|llms\.txt)$/.test(path)) { checks.add('build:seo:check'); continue }
    if (path === 'src/index.css' || path === 'src/styles.test.ts') { tests.add('src/styles.test.ts'); continue }
    if (/^src\/.*\.test\.tsx?$/.test(path)) { tests.add(path); typecheck = true; continue }
    if (/^src\/(?:lib|components)\//.test(path)) {
      typecheck = true
      const name = path.split('/').at(-1).replace(/\.(?:tsx?|mjs|d\.mts)$/, '')
      const related = {
        cash: ['src/lib/cash.test.ts', 'src/components/ResultCard.test.tsx', 'src/components/PrescribeOptions.test.tsx', 'src/components/MedicationMap.test.tsx'],
        cashCoverage: ['src/lib/cash.test.ts'],
        sig: ['src/lib/sig.test.ts', 'src/components/ResultCard.test.tsx'],
        clipboard: ['src/lib/clipboard.test.ts', 'src/components/ResultCard.test.tsx'],
        medicationEntries: ['src/lib/medicationLookup.test.ts', 'src/lib/medicationMap.test.ts', 'src/components/MedicationLookup.test.tsx', 'src/components/MedicationMap.test.tsx', 'src/components/ResultCard.test.tsx'],
        medicationLookup: ['src/lib/medicationLookup.test.ts', 'src/components/MedicationLookup.test.tsx'],
        medicationMap: ['src/lib/medicationMap.test.ts', 'src/components/MedicationMap.test.tsx'],
        PrescribeOptions: ['src/components/PrescribeOptions.test.tsx', 'src/components/ResultCard.test.tsx'],
        CashPriceBoxes: ['src/components/PrescribeOptions.test.tsx', 'src/components/ResultCard.test.tsx'],
        ResultCard: ['src/components/ResultCard.test.tsx'],
      }
      const dependents = related[name]
      if (!dependents) full = true
      else for (const test of dependents) tests.add(test)
      if (name === 'medicationEntries') {
        checks.add('check:medications'); checks.add('priorities:check'); checks.add('test:scripts')
      }
      if (name === 'cashCoverage') checks.add('test:scripts')
      continue
    }
    full = true
  }
  return { full, typecheck, tests: [...tests].sort(), checks: [...checks].sort() }
}
