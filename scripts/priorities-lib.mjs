import { medicationEntries } from '../src/lib/medicationEntries.mjs'

export const normalize = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const aliases = (s) => normalize(s).replace(/\bhctz\b/g, 'hydrochlorothiazide').replace(/\bapap\b/g, 'acetaminophen')
  .replace(/\bclav\b/g, 'clavulanate').replace(/\bumeclidin\b/g, 'umeclidinium').replace(/\bvilanter\b/g, 'vilanterol')
const segments = (s) => String(s).replace(/\s+with\s+/gi, '/').split(/[;/]|-(?=[A-Z])/).map((s) => aliases(s).replace(/^potassium clavulanate/, 'clavulanate'))
const root = (s) => {
  // CMS combination labels can have standalone counterions or numeric diluents after a slash.
  // They must not become "additional ingredients" in unrelated dose/salt text.
  if (!/^[a-z]/.test(s) || /^(?:hcl|hbr|hydrochloride|hydrobromide|potassium|sodium|calcium|magnesium|sulfate|maleate|fumarate|phosphate|citrate)$/.test(s)) return ''
  if (/^(insulin|potassium|sodium|calcium|magnesium|ferrous|conjugated)\b/.test(s)) return s.split(' ').slice(0, 2).join(' ')
  if (/^metoprolol (succinate|tartrate)\b/.test(s)) return s.split(' ').slice(0, 2).join(' ')
  return s.split(' ')[0]
}
const contains = (text, word) => ` ${text} `.includes(` ${word} `)

// Ingredient-level mention only: no promise about formulation, benefit coverage or preferred status.
// Every ingredient must be in ONE product label, with no additional known ingredient. This prevents
// separate lisinopril and HCTZ cells from "covering" the fixed combination, in either word order.
export function mentionMatcher(genericNames) {
  const vocabulary = [...new Set(genericNames.flatMap((n) => segments(n).map(root)).filter(Boolean))]
  const byFirst = new Map()
  for (const ingredient of vocabulary) {
    const first = ingredient.split(' ')[0]
    if (!byFirst.has(first)) byFirst.set(first, [])
    byFirst.get(first).push(ingredient)
  }
  const cache = new Map()
  const ingredients = (label) => {
    if (cache.has(label)) return cache.get(label)
    const text = aliases(label)
    const candidates = new Set(text.split(' ').flatMap((word) => byFirst.get(word) ?? []))
    const found = [...candidates].filter((r) => contains(text, r))
    cache.set(label, found)
    return found
  }
  return (generic, labels) => {
    const wanted = [...new Set(segments(generic).map(root))].sort()
    if (!wanted.length || wanted.some((r) => !r)) return false
    return labels.some((label) => {
      const found = ingredients(label)
      return wanted.every((r) => found.includes(r)) && found.every((r) =>
        wanted.some((w) => r === w || r.startsWith(`${w} `) || w.startsWith(`${r} `)))
    })
  }
}

// One key per ingredient set, so the same drug from Part D, Medicaid and PA-burden lists merges
// into one gap row ("Amlodipine Besylate" and "Amlodipine" both become "amlodipine").
export const ingredientKey = (name) => [...new Set(segments(name).map(root).filter(Boolean))].sort().join('+')

export function stateMentions(guides) {
  const states = new Map()
  for (const g of guides) {
    if (!states.has(g.stateCode)) states.set(g.stateCode, [])
    for (const r of g.records) states.get(g.stateCode).push(...medicationEntries(r).map((e) => e.label))
  }
  return states
}

export const GAP_TOP = 25
const SIGNALS = ['partD', 'medicaid', 'paBurden']

// A drug is a priority gap in a state with guides when it ranks in that state's top 25 by Part D
// claims OR Medicaid prescriptions, OR in the WA PA-burden top 25, and no guide in the state mentions
// it. Each signal keeps its own rank column; there is no blended score.
export function priorityGaps({ partD = [], medicaid = [], paBurden = [] }, isMentioned) {
  const rows = new Map()
  for (const [signal, list] of Object.entries({ partD, medicaid, paBurden })) {
    for (const r of list.slice(0, GAP_TOP)) {
      const key = ingredientKey(r.drug)
      if (!key) continue
      if (!rows.has(key)) rows.set(key, { drug: r.drug, key, partDRank: null, medicaidRank: null, paBurdenRank: null, names: new Set() })
      const row = rows.get(key)
      row.names.add(r.drug)
      const field = `${signal}Rank`
      if (row[field] === null || r.rank < row[field]) row[field] = r.rank
    }
  }
  const last = (v) => v ?? Infinity
  return [...rows.values()].filter((r) => ![...r.names].some((n) => isMentioned(n)))
    .map(({ names, ...r }) => r)
    .sort((a, b) => last(a.partDRank) - last(b.partDRank) || last(a.medicaidRank) - last(b.medicaidRank) ||
      last(a.paBurdenRank) - last(b.paBurdenRank) || a.drug.localeCompare(b.drug))
}

// Topics whose guides (in any state) mention a drug. A drug no topic mentions needs a new topic.
export function topicsFor(drug, topicLabels, mentioned) {
  return [...topicLabels].filter(([, labels]) => mentioned(drug, labels)).map(([topic]) => topic).sort()
}

function topicMentions(guides) {
  const topics = new Map()
  for (const g of guides) {
    if (!topics.has(g.topicId)) topics.set(g.topicId, [])
    for (const r of g.records) topics.get(g.topicId).push(...medicationEntries(r).map((e) => e.label))
  }
  return topics
}

// Topics ranked by how many jurisdictions list one of their drugs as a gap; per-signal counts kept apart.
export function buildNext(states, topicLabels, mentioned) {
  const topics = new Map()
  const topicCache = new Map()
  for (const [st, s] of Object.entries(states)) {
    for (const gap of s.gapCandidates ?? []) {
      if (!topicCache.has(gap.key)) {
        const found = topicsFor(gap.drug, topicLabels, mentioned)
        topicCache.set(gap.key, found.length ? found : [`new topic: ${gap.drug}`])
      }
      for (const topic of topicCache.get(gap.key)) {
        if (!topics.has(topic)) topics.set(topic, { topic, jurisdictions: new Set(), withGuides: new Set(), withoutGuides: new Set(),
          partD: new Set(), medicaid: new Set(), paBurden: new Set(), drugs: new Map() })
        const t = topics.get(topic)
        t.jurisdictions.add(st)
        ;(s.hasGuides ? t.withGuides : t.withoutGuides).add(st)
        for (const signal of SIGNALS) if (gap[`${signal}Rank`] !== null) t[signal].add(st)
        if (!t.drugs.has(gap.key)) t.drugs.set(gap.key, { drug: gap.drug, states: new Set() })
        t.drugs.get(gap.key).states.add(st)
      }
    }
  }
  return [...topics.values()].map((t) => ({
    topic: t.topic, isNewTopic: t.topic.startsWith('new topic: '), jurisdictions: t.jurisdictions.size,
    withGuides: [...t.withGuides].sort(), withoutGuides: t.withoutGuides.size,
    bySignal: Object.fromEntries(SIGNALS.map((s) => [s, t[s].size])),
    drugs: [...t.drugs.values()].map(({ drug, states }) => ({ drug, jurisdictions: states.size }))
      .sort((a, b) => b.jurisdictions - a.jurisdictions || a.drug.localeCompare(b.drug)).slice(0, 8),
  })).sort((a, b) => b.jurisdictions - a.jurisdictions || b.withGuides.length - a.withGuides.length || a.topic.localeCompare(b.topic))
}

export function buildPriorityReport(aggregate, formulary, signals = null) {
  const states = stateMentions(formulary.guides)
  const allNames = [...(aggregate.cms.genericNames ?? []), ...aggregate.meps.prescriptions.map((r) => r.drug), ...aggregate.cms.national.map((r) => r.drug),
    ...Object.values(aggregate.cms.states).flat().map((r) => r.drug),
    ...(signals ? [...Object.values(signals.medicaid.states).flatMap((s) => [...s.byPrescriptions, ...s.bySpend].map((r) => r.drug)),
      ...signals.paBurden.byRequests.map((r) => r.drug)] : [])]
  const mentioned = mentionMatcher(allNames)
  const gaps = new Map()
  const perState = Object.fromEntries(Object.entries(aggregate.cms.states).map(([state, entries]) => {
    const labels = states.get(state) ?? []
    const rows = entries.map((r) => ({ ...r, mentioned: mentioned(r.drug, labels) }))
    if (states.has(state)) for (const r of rows.filter((r) => !r.mentioned)) {
      if (!gaps.has(r.drug)) gaps.set(r.drug, { drug: r.drug, states: [], claims: 0 })
      const gap = gaps.get(r.drug)
      gap.states.push(state)
      gap.claims += r.claims
    }
    return [state, { hasGuides: states.has(state), rows }]
  }))
  const national = aggregate.meps.prescriptions.slice(0, 10).map((r) => ({ ...r,
    missingInCoveredStates: [...states].filter(([, labels]) => !mentioned(r.drug, labels)).map(([st]) => st).sort(),
  }))
  const report = { dataYear: aggregate.dataYear, sourceHashes: aggregate.sourceHashes,
    national, conditions: aggregate.meps.conditions.slice(0, 10),
    substitutions: aggregate.cms.substitutionCandidates.slice(0, 10), states: perState,
    gaps: [...gaps.values()].sort((a, b) => b.states.length - a.states.length || b.claims - a.claims || a.drug.localeCompare(b.drug)),
    noSourceJurisdictions: ['AS'].filter((st) => !aggregate.cms.states[st]) }
  if (signals) addSignals(report, aggregate, signals, states, topicMentions(formulary.guides), mentioned)
  return report
}

function addSignals(report, aggregate, signals, states, topicLabels, mentioned) {
  const pa = signals.paBurden.byRequests
  const flag = (labels, hasGuides) => (r) => hasGuides ? { ...r, mentioned: mentioned(r.drug, labels) } : r
  for (const st of Object.keys(signals.medicaid.states)) {
    if (!report.states[st]) throw new Error(`Medicaid signal for ${st} has no Part D jurisdiction`)
  }
  // The added signals cover the 50 states and DC; territories keep their Part D rows only.
  for (const [st, s] of Object.entries(report.states)) {
    const labels = states.get(st) ?? []
    const medicaid = signals.medicaid.states[st]
    if (!medicaid) continue
    const { byPrescriptions, bySpend, ...counts } = medicaid
    s.medicaidTop = { byPrescriptions: byPrescriptions.slice(0, GAP_TOP).map(flag(labels, s.hasGuides)),
      bySpend: bySpend.slice(0, GAP_TOP).map(flag(labels, s.hasGuides)), ...counts }
    s.conditions = signals.conditions.states[st] ?? []
    // A state with no guides lacks every ranked drug; it is reported once as "no guides yet".
    const candidates = priorityGaps({ partD: aggregate.cms.states[st], medicaid: byPrescriptions, paBurden: pa },
      s.hasGuides ? (drug) => mentioned(drug, labels) : () => false)
    s.priorityGapsStatus = s.hasGuides ? 'checked' : 'no guides yet'
    s.priorityGaps = s.hasGuides ? candidates : []
    Object.defineProperty(s, 'gapCandidates', { value: candidates, enumerable: false })
  }
  const covered = [...states.keys()].sort()
  report.signals = {
    medicaid: { year: signals.medicaid.year, topUnmappedProducts: signals.medicaid.topUnmappedProducts.slice(0, 10) },
    spending: signals.spending,
    paBurden: { ...signals.paBurden, byRequests: signals.paBurden.byRequests.map((r) => ({ ...r,
      notMentionedInStatesWithGuides: covered.filter((st) => !mentioned(r.drug, states.get(st))) })) },
    conditions: signals.conditions.conditions,
    curated: signals.curated ?? [],
  }
  report.buildNext = buildNext(report.states, topicLabels, mentioned)
}

const fmt = (n) => n.toLocaleString('en-US')
export function renderPriorities(report, sources, signalSources = {}) {
  const capture = [...new Set(Object.values(sources).map((s) => s.capturedAt))].sort().join(', ')
  return [
    '# Prescribing priorities — 2024 source data', '',
    `Source capture: ${capture}. Generated by \`npm run priorities:build\`; validate with \`npm run priorities:check\`. [Methods and limitations](../research/prescribing-priorities.md).`, '',
    '## National top 10 prescriptions', '',
    '[AHRQ MEPS HC-254A](https://meps.ahrq.gov/data_stats/download_data_files_detail.jsp?cboPufNumber=HC-254A), civilian noninstitutionalized US population, all ages. Weighted estimates of purchased/obtained prescription events, including refills; not unique patients or prescribing orders. Supply and unknown-name events excluded. No confidence intervals; adjacent ranks are not necessarily statistically different. Ingredient mentions do not establish exact-form or payer coverage.', '',
    '| Rank | Multum generic | Estimated prescriptions | Sample events | Missing mentions in states with guides |', '|---|---|---:|---:|---|',
    ...report.national.map((r) => `| ${r.rank} | ${r.drug} | ${fmt(r.estimate)} | ${fmt(r.sampleEvents)} | ${r.missingInCoveredStates.join(', ') || 'None'} |`), '',
    '## Top 10 treated condition categories and observed linked prescriptions', '',
    '[AHRQ MEPS HC-255](https://meps.ahrq.gov/data_stats/download_data_files_detail.jsp?cboPufNumber=HC-255), weighted unique persons per three-character ICD-10 category with any associated treatment event in 2024. Categories overlap; this is not a ranking of all disease prevalence. [HC-254I links](https://meps.ahrq.gov/data_stats/download_data_files_detail.jsp?cboPufNumber=HC-254I) identify actual prescription associations, deduplicated within category/event. These are observed uses, not indications or treatment recommendations. Names are preserved from the source; a miscellaneous therapeutic-class name does not identify a specific ingredient.', '',
    '| Rank | Source condition category | Estimated treated people | Sample people | Top 3 linked generic names (estimated prescription events) |', '|---|---|---:|---:|---|',
    ...report.conditions.map((r) => `| ${r.rank} | ${r.code}: ${r.label} | ${fmt(r.estimate)} | ${fmt(r.samplePeople)} | ${r.prescriptions.slice(0, 3).map((p) => `${p.drug} (${fmt(p.estimate)})`).join('; ')} |`), '',
    '## Top 10 FDA generic-approval research candidates', '',
    '[CMS Part D Geography and Drug](https://data.cms.gov/provider-summary-by-type-of-service/medicare-part-d-prescribers/medicare-part-d-prescribers-by-geography-and-drug), national source-brand claims in 2024, ranked within brands with an eligible match in the captured [FDA Orange Book](https://www.fda.gov/drugs/drug-approvals-and-databases/orange-book-data-files). Each evidence pair has an RX-listed NDA and ANDA with identical ingredients, form/route and strength plus at least one shared A-rated TE code. Volume applies to the whole source-brand group; it is NOT the count of substitutable claims for the example strength. The snapshot retains every matching form/strength example. Approval/listing does not establish launch, supply, savings or member coverage.', '',
    'This is an approval-research queue. Market availability remains unverified for every entry.', '',
    'Review the exact product/NDC, state law, indication, dose, release/device, current availability and member plan, including brand-over-generic preferences. Other-molecule or other-brand therapeutic switches are excluded from this automatic list and require separate clinician review.', '',
    '| Rank | Source brand | Part D claims | Example matching ingredient / form;route / strength | FDA pair (NDA → ANDA) / TE | Market availability |', '|---|---|---:|---|---|---|',
    ...report.substitutions.map((r) => { const p = r.products[0]; return `| ${r.rank} | ${r.brand} | ${fmt(r.claims)} | ${p.ingredient} / ${p.formRoute} / ${p.strength} | ${p.brandApplication}/${p.brandProduct} → ${p.genericApplication}/${p.genericProduct} / ${p.teCodes.join(', ')} | Unverified |` }), '',
    '## Existing-state top-50 ingredient gaps', '',
    'Sorted by number of covered jurisdictions missing a mention, then claims in those jurisdictions. Missing mentions are research tasks, never nonformulary findings.', '',
    '| Generic | States missing a mention | Part D claims in those states |', '|---|---|---:|',
    ...report.gaps.map((r) => `| ${r.drug} | ${r.states.join(', ')} | ${fmt(r.claims)} |`), '',
    '## Top 10 per state and available territory', '',
    'CMS 2024 Medicare Part D claims, generic names aggregated across brand rows. Medicare-only, not all-age state prescribing. “Mentioned” includes preferred, alternative and barrier listings, excludes illustrative cells and placeholder no-covered-agent picks. States without guides are identified explicitly. Full top 50 and machine-readable evidence are in [priority-lists.json](priority-lists.json). American Samoa has no State rows in this source.', '',
    ...Object.entries(report.states).map(([st, s]) => `- **${st}**${s.hasGuides ? '' : ' (no guides)'}: ${s.rows.slice(0, 10).map((r) => `${r.drug} (${fmt(r.claims)}${s.hasGuides && r.mentioned ? '; mentioned' : ''})`).join('; ')}.`), '',
    ...(report.signals ? renderSignals(report, signalSources) : []),
  ].join('\n')
}

const rank = (v) => v ?? 'N/A'
const signed = (v) => v === null ? 'N/A' : `${v > 0 ? '+' : ''}${v.toFixed(1)}`
function renderSignals(report, signalSources) {
  const { medicaid, spending, paBurden, conditions, curated } = report.signals
  const capture = [...new Set(Object.values(signalSources).map((s) => s.capturedAt))].sort().join(', ')
  const states = Object.entries(report.states).filter(([, s]) => s.priorityGapsStatus)
  const withGuides = states.filter(([, s]) => s.hasGuides)
  const year = (k) => `claims${spending[k].year}`
  const prior = (k) => `claims${spending[k].year - 1}`
  const spendTable = (k, label) => [
    `### ${label}: top 10 by total spending, ${spending[k].year}`, '',
    '| Rank | Generic | Total spending | Claims |', '|---|---|---:|---:|',
    ...spending[k].bySpend.slice(0, 10).map((r) => `| ${r.rank} | ${r.drug} | $${fmt(r.spending)} | ${fmt(r[year(k)])} |`), '',
    `### ${label}: top 10 by claim growth, ${spending[k].year - 1} to ${spending[k].year}`, '',
    `Generic names with at least ${fmt(spending[k].growthFloorPriorYearClaims)} claims in ${spending[k].year - 1}.`, '',
    `| Rank | Generic | Claims ${spending[k].year - 1} | Claims ${spending[k].year} | Growth |`, '|---|---|---:|---:|---:|',
    ...spending[k].byClaimGrowth.slice(0, 10).map((r) => `| ${r.rank} | ${r.drug} | ${fmt(r[prior(k)])} | ${fmt(r[year(k)])} | ${signed(r.growthPercent)}% |`), '',
  ]
  return [
    '## More demand signals', '',
    `Signal source capture: ${capture}. Each signal stays in its own column. No blended score is computed. Sources, years and limits are in [prescribing-priorities.md](../research/prescribing-priorities.md).`, '',
    '| Signal | Data year | Scope |', '|---|---|---|',
    `| Medicare Part D claims by state | ${report.dataYear} | Medicare Part D enrollees; under-counts children and working-age adults |`,
    `| Medicaid State Drug Utilization Data | ${medicaid.year} | Medicaid fee-for-service and managed care, before rebates; suppressed cells (under 11 prescriptions) excluded, never imputed |`,
    `| CMS Medicare Part D and Medicaid Spending by Drug | ${spending.partD.year} | National only, before rebates |`,
    `| WA OIC prior authorization data | ${paBurden.year} | Washington State fully insured commercial carriers only; not national |`,
    `| CDC BRFSS age-adjusted adult prevalence | ${[...new Set(Object.values(conditions).flatMap((c) => [c.previousYear, c.latestYear]))].sort().join(', ')} | Adults 18 and older, by state |`, '',
    '## What to build next', '',
    `Topics ranked by how many jurisdictions list one of their drugs as a priority gap. A gap is a drug in the state's top ${GAP_TOP} by Part D claims or Medicaid prescriptions, or in the WA PA-burden top ${GAP_TOP}, that no guide in the state mentions. In a jurisdiction with no guides every ranked drug counts. A drug that no existing topic mentions is listed as a new topic. Signal columns count jurisdictions where that signal put a drug of the topic on the gap list.`, '',
    `| Rank | Topic | Jurisdictions | With guides (of ${withGuides.length}) | Without guides | Part D | Medicaid | WA PA burden | Top gap drugs (jurisdictions) |`,
    '|---|---|---:|---:|---:|---:|---:|---:|---|',
    ...report.buildNext.slice(0, 30).map((t, i) => `| ${i + 1} | ${t.topic} | ${t.jurisdictions} | ${t.withGuides.length} | ${t.withoutGuides} | ${t.bySignal.partD} | ${t.bySignal.medicaid} | ${t.bySignal.paBurden} | ${t.drugs.slice(0, 4).map((d) => `${d.drug} (${d.jurisdictions})`).join('; ')} |`), '',
    '## National spending (CMS, before rebates)', '',
    '[Medicare Part D Spending by Drug](https://data.cms.gov/summary-statistics-on-use-and-payments/medicare-medicaid-spending-by-drug/medicare-part-d-spending-by-drug) and [Medicaid Spending by Drug](https://data.cms.gov/summary-statistics-on-use-and-payments/medicare-medicaid-spending-by-drug/medicaid-spending-by-drug), manufacturer "Overall" rows summed by generic name. Claim growth is the "trending sales" signal. Spending is gross; rebates are not public.', '',
    ...spendTable('partD', 'Medicare Part D'), ...spendTable('medicaid', 'Medicaid'),
    `## Prior-authorization burden: Washington fully insured carriers, plan year ${paBurden.year}`, '',
    `[WA OIC dataset fysr-7kwx](https://data.wa.gov/Health/Health-Plan-Prior-Authorization-Data/fysr-7kwx). ${paBurden.scope}. Each carrier reports only its own most-requested codes, so totals are floors. Approvals are estimated from each carrier's reported approval rate. Denial-rate ranks need at least ${fmt(paBurden.denialRateFloorRequests)} requests.`, '',
    '| Rank | Generic | Requests | Denial rate | Carriers | States with guides not mentioning it |', '|---|---|---:|---:|---:|---|',
    ...paBurden.byRequests.map((r) => `| ${r.rank} | ${r.drug} | ${fmt(r.requests)} | ${r.denialRatePercent.toFixed(1)}% | ${r.carriers} | ${r.notMentionedInStatesWithGuides.join(', ') || 'None'} |`), '',
    '### Highest denial rates', '',
    '| Rank | Generic | Requests | Denial rate |', '|---|---|---:|---:|',
    ...paBurden.byDenialRate.slice(0, 10).map((r) => `| ${r.rank} | ${r.drug} | ${fmt(r.requests)} | ${r.denialRatePercent.toFixed(1)}% |`), '',
    '## Press and industry figures', '',
    'Hand-curated from cited press and industry reports. Not official statistics. Not used in the gap rule.', '',
    '| Signal | Year | Rank | Product (generic) | Value | Quality | Source |', '|---|---|---|---|---|---|---|',
    ...curated.map((r) => `| ${r.signal} | ${r.year} | ${r.rank ?? 'not ranked'} | ${r.product} (${r.drug}) | ${r.value} | ${r.quality} | [${new URL(r.url).hostname}](${r.url}) |`), '',
    '## Condition prevalence by state', '',
    '[CDC BRFSS age-adjusted prevalence](https://data.cdc.gov/Behavioral-Risk-Factors/Behavioral-Risk-Factor-Surveillance-System-BRFSS-A/d2rk-yvas), adults. The national median is the median of the 50 states and DC. Change is between the two newest survey years for that question; blood pressure and cholesterol are asked in odd years only. Self-reported diagnosis, not clinical prevalence.', '',
    '| Condition | Newest year | National median | Previous year | Previous median | Guide topics |', '|---|---|---:|---|---:|---|',
    ...Object.entries(conditions).map(([c, m]) => `| ${c} | ${m.latestYear} | ${m.nationalMedian.toFixed(1)}% | ${m.previousYear} | ${m.previousNationalMedian.toFixed(1)}% | ${m.topics.join(', ') || 'none yet'} |`), '',
    '## Per-jurisdiction signals and priority gaps', '',
    `Medicaid top 5 by prescriptions and by amount reimbursed (${medicaid.year}); the three conditions furthest above the national median, with change since the previous survey; and the priority gaps. Gap columns give each signal's rank (N/A = not in that signal's top ${GAP_TOP}). Rows are ordered by Part D rank, then Medicaid rank, then PA-burden rank. A missing mention is a research task, never a nonformulary finding. Top 25 lists are in [priority-lists.json](priority-lists.json).`, '',
    ...states.flatMap(([st, s]) => [
      `### ${st}${s.hasGuides ? '' : ' (no guides yet)'}`, '',
      `- Medicaid by prescriptions: ${s.medicaidTop ? s.medicaidTop.byPrescriptions.slice(0, 5).map((r) => `${r.drug} (${fmt(r.prescriptions)})`).join('; ') : 'N/A'}.`,
      `- Medicaid by amount reimbursed: ${s.medicaidTop ? s.medicaidTop.bySpend.slice(0, 5).map((r) => `${r.drug} ($${fmt(r.amountReimbursed)})`).join('; ') : 'N/A'}.`,
      s.conditions.length && s.conditions.every((c) => c.prevalence === null)
        ? `- Conditions: no ${s.conditions[0].latestYear} BRFSS estimates for this state; earlier values are in priority-lists.json.`
        : `- Conditions above the national median: ${s.conditions.filter((c) => c.vsNationalMedian > 0).slice(0, 3).map((c) => `${c.condition} ${c.prevalence.toFixed(1)}% (${signed(c.vsNationalMedian)} vs median; ${signed(c.change)} since ${c.previousYear})`).join('; ') || 'none'}.`,
      ...(s.hasGuides ? s.priorityGaps.length ? ['', '| Gap drug | Part D rank | Medicaid Rx rank | WA PA rank |', '|---|---:|---:|---:|',
        ...s.priorityGaps.map((g) => `| ${g.drug} | ${rank(g.partDRank)} | ${rank(g.medicaidRank)} | ${rank(g.paBurdenRank)} |`)]
        : ['- Priority gaps: none.'] : ['- Priority gaps: no guides yet.']),
      '',
    ]),
  ]
}
