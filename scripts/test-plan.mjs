// Associations are about behavior dependencies, not the filenames mentioned inside tests.
// Unknown executable inputs fall back to the full suite. This is a fast-loop aid, not a ship gate.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
// The two tests that build every state. They honor TEST_STATES (src/test/testStates.ts).
const PER_STATE_TESTS = ['src/lib/classPeers.data.test.ts', 'src/lib/stateView.test.ts']
const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\bimportActual\b[^(\n]*\(\s*)['"](\.[^'"]+)['"]/g

/** Every test file under src/ that reaches a matching file through its imports, direct or not. */
export function testsImporting(matches, root = ROOT) {
  const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const path = `${dir}/${e.name}`
    if (!e.isDirectory()) return [path]
    return e.name === 'generated' || e.name === 'formulary' ? [] : walk(path)
  })
  const resolve = (from, spec) => {
    const base = posix.join(dirname(from), spec)
    return ['', '.ts', '.tsx', '.mjs'].map((ext) => base + ext)
      .find((p) => matches(p) || (existsSync(join(root, p)) && statSync(join(root, p)).isFile()))
  }
  const cache = new Map()
  const imports = (file) => {
    if (!cache.has(file))
      cache.set(file, /\.(?:tsx?|mjs)$/.test(file)
        ? [...readFileSync(join(root, file), 'utf8').matchAll(IMPORT)].map((m) => resolve(file, m[1])).filter(Boolean)
        : [])
    return cache.get(file)
  }
  const reaches = (file, seen) => matches(file) || (!seen.has(file) && !!seen.add(file) && imports(file).some((dep) => reaches(dep, seen)))
  return walk('src').filter((f) => /\.test\.tsx?$/.test(f) && reaches(f, new Set())).sort()
}

const readsFormulary = (file) => file === 'src/data/formulary.json' || file.startsWith('src/data/generated/')

export function testPlan(paths, { root = ROOT } = {}) {
  const tests = new Set()
  const checks = new Set()
  const nodeChecks = new Set()
  const states = new Set()
  let full = false
  let typecheck = false
  // A code change that selects a per-state test needs every state, whatever data changed beside it.
  let everyState = false
  const select = (test) => { tests.add(test); if (PER_STATE_TESTS.includes(test)) everyState = true }
  const splitCheck = () => { checks.add('formulary:assemble'); nodeChecks.add('scripts/split-formulary.mjs --check') }
  /** Selects the importers of a file; none found means the association is unknown. */
  const consumers = (target) => {
    const found = testsImporting((f) => f === target, root)
    if (!found.length) full = true
    else { checks.add('formulary:assemble'); typecheck = true }
    found.forEach(select)
  }
  for (const path of paths) {
    // A worktree's linked node_modules is untracked: `node_modules/` in .gitignore matches only a directory.
    if (path === 'node_modules') continue
    const state = /^src\/data\/formulary\/([A-Z]{2})\.json$/.exec(path)?.[1]
    if (state) {
      // A removed state file is an inventory change, not a scoped edit.
      if (!existsSync(join(root, path))) { full = true; continue }
      states.add(state)
      splitCheck()
      for (const name of ['check:inventory', 'check:medications', 'priorities:check', 'top-drugs:check', 'build:seo:check', 'sources:check-registry']) checks.add(name)
      testsImporting(readsFormulary, root).forEach((test) => tests.add(test))
      continue
    }
    if (path.startsWith('src/data/generated/')) { splitCheck(); continue }
    if (path === 'src/data/pa-guidance.json' || path === 'src/lib/paRequest.ts') { consumers(path); continue }
    if (path === 'src/lib/cash.ts') { consumers(path); checks.add('validate-prices'); continue }
    if (path === 'scripts/data/cash-gaps.json') { checks.add('formulary:assemble'); select('src/lib/cash.test.ts'); continue }
    // Read by test:scripts (label-sigs) or by nothing until someone applies it (a reviewed-fixes record).
    if (/^scripts\/data\/(?:label-sigs|review-fixes-[\w-]+)\.json$/.test(path)) { checks.add('test:scripts'); continue }
    if (path.startsWith('sources/')) {
      tests.add('src/lib/redactSecrets.test.ts')
      nodeChecks.add('--test scripts/tests/source-store.test.mjs')
      continue
    }
    if (/^docs\/generated\/(?:priority-lists\.(?:json|md)|state-top-drugs\.md)$/.test(path)) {
      checks.add('priorities:check')
      if (path === 'docs/generated/state-top-drugs.md') checks.add('top-drugs:check')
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
        select('src/lib/dose-lib.test.ts'); select('src/lib/sig.test.ts'); select('src/lib/formulary.test.ts')
      }
      if (/costplus/.test(path)) { select('src/lib/costplus-lib.test.ts'); select('src/lib/cash.test.ts') }
      // Pure audit normalization is covered by script fixtures; the CLI stays conservative.
      if (/^scripts\/audit-(?:names|row-facts)\.mjs$/.test(path)) continue
      // Other data-mutating/extracting scripts have no complete association yet.
      if (!/priorit|state-top-drugs|test-plan|test-changed|inventory|tests\/|build-seo|label-|dose-lib|check-dose|costplus|source-registry|source-row-floors|check-uat|uat-interactions/.test(path)) full = true
      continue
    }
    if (/^public\/(?:robots\.txt|sitemap\.xml|llms\.txt)$/.test(path)) { checks.add('build:seo:check'); continue }
    if (path === 'src/index.css' || path === 'src/styles.test.ts') { tests.add('src/styles.test.ts'); continue }
    if (/^src\/.*\.test\.tsx?$/.test(path)) { select(path); typecheck = true; continue }
    if (/^src\/(?:lib|components)\//.test(path)) {
      typecheck = true
      const name = path.split('/').at(-1).replace(/\.(?:tsx?|mjs|d\.mts)$/, '')
      const related = {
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
      else dependents.forEach(select)
      if (name === 'medicationEntries') {
        checks.add('check:medications'); checks.add('priorities:check'); checks.add('test:scripts')
      }
      if (name === 'cashCoverage') checks.add('test:scripts')
      continue
    }
    full = true
  }
  // formulary.json is rebuilt first: every later check and test reads it.
  const ordered = [...checks].sort((a, b) => (b === 'formulary:assemble') - (a === 'formulary:assemble') || a.localeCompare(b))
  return { full, typecheck, tests: [...tests].sort(), checks: ordered, nodeChecks: [...nodeChecks], states: everyState ? [] : [...states].sort() }
}

export const DATA_CONFIG = 'scripts/vitest-data.config.mjs'

/**
 * What a plan runs. `checks` only read the repository, so after the first (which assembles
 * formulary.json) they run together; `runs` follow in order. A full plan is `npm test`, unchanged.
 */
export function planCommands(plan) {
  if (plan.full) return { checks: [], runs: [['npm', 'test']] }
  return {
    checks: [
      ...plan.checks.map((name) => ['npm', 'run', name]),
      ...plan.nodeChecks.map((line) => ['node', ...line.split(' ')]),
    ],
    runs: [
      ...(plan.typecheck ? [['npm', 'run', 'typecheck']] : []),
      ...(plan.tests.length ? [['npx', '--no-install', 'vitest', 'run', '--config', DATA_CONFIG, ...plan.tests]] : []),
    ],
  }
}
