#!/usr/bin/env node
// Cash-price coverage + link validator for src/lib/cash.ts.
//
// Every GoodRx/Cost Plus price shown in the app is a snapshot (docs/lessons/cash-prices.md: capture dates, don't
// bake volatile numbers as live fact) tied to an explicit CASH_LINK_RULE. This script checks that
// two ways:
//
//   default (static, offline, CI-safe): every covered drug across active (non-comingSoon) classes
//     either resolves to an explicit rule or is accounted for in the exact known-gap ledger
//     (see src/lib/cash.test.ts); every rule with a price has a pricesCapturedAt date. Exits
//     non-zero on a real regression (a priced rule losing its date, or a malformed price).
//
//   --live (network, drift detector): re-fetch each rule's GoodRx/Cost Plus URL. Both vendors
//     bot-block plain fetches (403), so BLOCKED is expected and does not fail the run — the
//     signal that matters is DEAD (404/other), which means the URL slug/path itself is wrong.
//     Add --strict to make DEAD fail the run.
//
// Usage:  node scripts/validate-prices.mjs [--live] [--strict] [--timeout=15000]
// Explicit baseline update: --update-gaps (offline); review names before committing.

import './fresh-formulary.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { coveredCashNames, cashGapChanges } from '../src/lib/cashCoverage.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const DATA = join(HERE, '..', 'src', 'data', 'formulary.json')
const CASH_LIB = join(HERE, '..', 'src', 'lib', 'cash.ts')
const GAPS = join(HERE, 'data', 'cash-gaps.json')

const args = process.argv.slice(2)
const LIVE = args.includes('--live')
const STRICT = args.includes('--strict')
if (args.includes('--update-gaps') && LIVE) throw new Error('Update the gap ledger offline, separately from live checks')
const TIMEOUT = Number((args.find((a) => a.startsWith('--timeout=')) || '').split('=')[1]) || 15000
const UA = 'FirstPassRx-price-validator/1.0 (+https://github.com/pranava0x0/FirstPassRx)'

const c = {
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
}

// cash.ts is TypeScript; importing it directly relies on Node's built-in type-stripping, which is
// on by default only from Node 22.18.0/23.6.0+ (needs --experimental-strip-types on 22.12-22.17,
// and isn't available at all below that). This script (unlike `build`/`test`) isn't run in CI, but
// fail with a clear message rather than a cryptic syntax error if run on an older local Node.
let cashLib
try {
  cashLib = await import(CASH_LIB)
} catch (e) {
  console.error(c.red(`\nFailed to import ${CASH_LIB}: ${e.message}`))
  console.error(
    c.dim(
      '  This script imports a .ts file directly, which needs Node >=22.18.0 (or >=22.12 with\n' +
        '  the --experimental-strip-types flag). Run `node --version` to check yours.\n',
    ),
  )
  process.exit(1)
}
const { goodRxUrl, costPlusUrl, goodRxPrice, costPlusPrice, pricesCapturedAt, hasCashLinkRule } =
  cashLib

const formulary = JSON.parse(readFileSync(DATA, 'utf8'))
const problems = []

// ---- static: every covered drug traces to a rule (or the known gap), every price is dated ----
console.log(c.bold('\n── Static price coverage ──'))

const covered = new Set(coveredCashNames(formulary.guides))

const unmatched = [...covered].filter((name) => !hasCashLinkRule(name))
console.log(`  ${covered.size} covered drug names · ${covered.size - unmatched.length} have an explicit cash-link rule`)
if (args.includes('--update-gaps')) {
  writeFileSync(GAPS, JSON.stringify(unmatched, null, 2) + '\n')
  console.log(`  Updated ${unmatched.length} exact gap names; review the ledger diff before committing.`)
} else {
  const known = JSON.parse(readFileSync(GAPS, 'utf8'))
  if (!Array.isArray(known) || known.some((name) => typeof name !== 'string') || JSON.stringify(known) !== JSON.stringify([...new Set(known)].sort())) throw new Error('Malformed cash-gap ledger')
  const changes = cashGapChanges(unmatched, known)
  for (const name of changes.added) problems.push(`New cash-rule gap: ${name}`)
  for (const name of changes.resolved) problems.push(`Remove resolved cash-rule gap from ledger: ${name}`)
  console.log(c.dim(`  ${unmatched.length} exact known-gap names; ${changes.added.length} new, ${changes.resolved.length} resolved`))
}

const matched = [...covered].filter((name) => hasCashLinkRule(name))
const rules = new Map() // url -> { name, hasPrice }
for (const name of matched) {
  const gr = goodRxPrice(name)
  const cp = costPlusPrice(name)
  const at = pricesCapturedAt(name)
  if ((gr || cp) && !at) problems.push(`${name}: has a price but no pricesCapturedAt`)
  if (gr && (typeof gr.price !== 'number' || gr.price <= 0)) problems.push(`${name}: malformed goodRxPrice`)
  if (cp && (typeof cp.price !== 'number' || cp.price <= 0)) problems.push(`${name}: malformed costPlusPrice`)

  const grUrl = goodRxUrl(name)
  if (!rules.has(grUrl)) rules.set(grUrl, { vendor: 'GoodRx', names: [] })
  rules.get(grUrl).names.push(name)

  const cpUrl = costPlusUrl(name)
  if (cpUrl) {
    if (!rules.has(cpUrl)) rules.set(cpUrl, { vendor: 'Cost Plus', names: [] })
    rules.get(cpUrl).names.push(name)
  }
}
console.log(c.dim(`  ${rules.size} distinct vendor URLs across ${matched.length} priced/linked drugs`))

// ---- live: re-fetch each vendor URL, classify OK / BLOCKED / DEAD ----
async function fetchUrl(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT)
  try {
    const res = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { 'User-Agent': UA } })
    return { status: res.status, ok: res.ok }
  } catch (e) {
    return { status: 0, ok: false, error: e.name === 'AbortError' ? 'timeout' : e.message }
  } finally {
    clearTimeout(timer)
  }
}

async function mapLimit(items, limit, fn) {
  const out = []
  let i = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++
      out[idx] = await fn(items[idx])
    }
  })
  await Promise.all(workers)
  return out
}

if (LIVE) {
  console.log(c.bold('\n── Live vendor link trace ──'))
  const urls = [...rules.keys()]
  let dead = 0
  let blocked = 0
  const results = await mapLimit(urls, 4, async (url) => ({ url, ...(await fetchUrl(url)) }))

  for (const r of results.sort((a, b) => a.url.localeCompare(b.url))) {
    const info = rules.get(r.url)
    let label
    if (r.error) {
      label = c.red(`DEAD (${r.error})`)
      dead++
      if (STRICT) problems.push(`live: ${r.url} unreachable (${r.error})`)
    } else if (r.status === 403 || r.status === 401) {
      label = c.yellow(`BLOCKED (${r.status} bot-protection)`)
      blocked++
    } else if (!r.ok) {
      label = c.red(`DEAD (HTTP ${r.status})`)
      dead++
      if (STRICT) problems.push(`live: ${r.url} HTTP ${r.status}`)
    } else {
      label = c.green(`OK (HTTP ${r.status})`)
    }
    console.log(`  ${label}  ${c.dim(`${info.vendor} · ${info.names.length} drug(s)`)}`)
    console.log(c.dim(`     ${r.url}`))
  }
  console.log(c.dim(`\n  ${urls.length} URLs · ${dead} dead · ${blocked} blocked (expected bot-protection)`))
}

// ---- report ----
console.log(c.bold('\n── Summary ──'))
if (problems.length) {
  console.log(c.red(`  ${problems.length} failure(s):`))
  for (const p of problems) console.log(`    ${c.red('✗')} ${p}`)
  console.log(c.red('\n  FAIL\n'))
  process.exit(1)
}
console.log(c.green('  ✓ Price coverage and rule data are consistent.'))
if (!LIVE) console.log(c.dim('  Run `npm run validate-prices:live` to re-fetch vendor URLs and detect dead links.'))
console.log('')
