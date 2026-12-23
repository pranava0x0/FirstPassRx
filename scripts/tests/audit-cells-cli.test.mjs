import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// Fixture rows claim to come from the generic reader, stamped with its real signature.
const script = fileURLToPath(new URL('../source_rows.py', import.meta.url))
const reader = 'extract_generic_pdf'
const readerSignature = JSON.parse(spawnSync('python3', [script, '--signatures'], { encoding: 'utf8' }).stdout)[reader]

test('audit CLI rejects partial, wrong-state and malformed scope before extraction or output', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-scope-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs']) {
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    }
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'nc-real', stateCode: 'NC', references: [], records: [
        { payerId: 'payer', classId: 'class', verification: 'partial', tier: 'Unknown', preferredAgent: { inn: 'Example drug' } },
      ] },
      { id: 'ma-real', stateCode: 'MA', references: [], records: [] },
    ] }))
    const run = args => spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--out=output', ...args], { cwd: root, encoding: 'utf8' })
    for (const args of [
      ['--state=NC', '--guides=nc-real,nc-typo'],
      ['--state=NC', '--guides=ma-real'],
      ['--state=NC', '--guides=nc-real,'],
    ]) {
      const result = run(args)
      assert.equal(result.status, 2, result.stderr)
      assert.match(result.stderr, /Invalid requested guides/)
    }
    for (const args of [['--guide=nc-real'], ['--guides='], ['--guides'], ['--strict=false'], ['--state=NC', '--state=MA']]) {
      const result = run(args)
      assert.notEqual(result.status, 0)
      assert.match(result.stderr, /Unknown argument|nonempty value|does not take a value|Repeated argument/)
    }
    assert.equal(existsSync(join(root, 'output')), false)
    assert.equal(existsSync(join(root, 'data-gathering')), false)
    const valid = run(['--state=NC', '--guides=nc-real', '--no-extract'])
    assert.equal(valid.status, 0, valid.stderr)
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).guides, ['nc-real'])
    // Nothing in this fixture can be read, so a strict run must not pass on zero mismatches.
    const strict = run(['--state=NC', '--guides=nc-real', '--no-extract', '--strict'])
    assert.equal(strict.status, 1, strict.stdout)
    assert.match(strict.stderr, /checks skipped against 0 read/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('nonformulary status and opaque source notes cannot validate clean coverage', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-icons-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    mkdirSync(join(root, 'data-gathering/rows'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const url = 'https://example.com/class.html'
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'pa-example', stateCode: 'PA', references: [{ id: 'pdl', url }], records: [
        { payerId: 'p', classId: 'clopidogrel', verification: 'verified', tier: 'Tier 3',
          preferredAgent: { inn: 'clopidogrel' }, coverageSourceIds: ['pdl'], restrictionSourceIds: ['pdl'], paRequired: [],
          alternatives: [{ drug: 'atorvastatin', note: 'Tier 3; no PA', sourceIds: ['pdl'] }] },
      ] },
    ] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [url]: { sha256: 'fixture' } }))
    writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify([{ url, sha256: 'fixture', minRows: 1 }]))
    for (const [extra, status] of [[{ formularyStatus: 'nonformulary' }, 'AMBIGUOUS'],
      [{ requiresPolicyReview: true }, 'AMBIGUOUS'], [{ formularyStatus: 'formulary' }, 'OK']]) {
      writeFileSync(join(root, 'data-gathering/rows/fixture.json'), JSON.stringify({ sha256: 'fixture', reader, script_signature: readerSignature, layout: 'highmark-results-html',
        rows: [{ drug: 'clopidogrel tablet 75 mg', genericReference: 'atorvastatin', tier: '3', flags: [], raw: 'fixture row', ...extra }] }))
      const run = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=PA', '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
      assert.equal(run.status, 0, run.stderr)
      const checks = JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells[0].checks
      assert.equal(checks[0].status, status, JSON.stringify(checks[0]))
      assert.equal(checks[1].status, 'NOT_FOUND', 'a reference ingredient must not establish its own coverage')
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('nonformulary claims verify their designation, absence and PA assertions independently', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-nf-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    mkdirSync(join(root, 'data-gathering/rows'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const url = 'https://example.com/class.html'
    const claims = [
      ['atorvastatin', 'Tier 3 non-formulary; prior authorization icon shown', 'FLAG_MISMATCH'],
      ['rosuvastatin', 'Tier 3 non-formulary', 'OK'],
      ['simvastatin', 'Not listed on PDL', 'FLAG_MISMATCH'],
      ['pravastatin', 'Nonformulary', 'NOT_FOUND'],
      ['lovastatin', 'Nonformulary', 'FLAG_MISMATCH'],
      ['pitavastatin', 'Nonformulary', 'AMBIGUOUS'],
      ['Examplebrand (rosuvastatin)', 'Nonformulary', 'AMBIGUOUS'],
      ['fluvastatin tablet 20 mg', 'Tier 3 non-formulary', 'AMBIGUOUS'],
    ]
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'pa-example', stateCode: 'PA', references: [{ id: 'pdl', url }], records: [
        { payerId: 'p', classId: 'clopidogrel', verification: 'verified', preferredAgent: { inn: 'clopidogrel' },
          tier: 'Tier 3 /Non-Formulary Drug', preferredRestriction: 'Non-formulary; an exception request may be submitted; no PA icon',
          coverageSourceIds: ['pdl'], restrictionSourceIds: ['pdl'],
          paRequired: claims.map(([drug, reason]) => ({ drug, reason, outcome: 'nonformulary', sourceIds: ['pdl'] })) },
      ] },
    ] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [url]: { sha256: 'fixture' } }))
    writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify([{ url, sha256: 'fixture', minRows: 1 }]))
    const products = ['clopidogrel', 'atorvastatin', 'rosuvastatin', 'simvastatin', 'lovastatin', 'pitavastatin', 'fluvastatin']
    writeFileSync(join(root, 'data-gathering/rows/fixture.json'), JSON.stringify({ sha256: 'fixture', reader, script_signature: readerSignature, layout: 'highmark-results-html',
      rows: products.map(drug => ({ drug: `${drug} tablet 10 mg`, tier: '3', flags: [], raw: drug,
        ...(drug === 'pitavastatin' ? {} : { formularyStatus: drug === 'lovastatin' ? 'formulary' : 'nonformulary' }) })) }))
    const run = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=PA', '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const allChecks = JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells[0].checks
    assert.equal(allChecks[0].claim, 'nonformulary')
    assert.equal(allChecks[0].status, 'OK', 'an exception route must not become a PA flag claim')
    const checks = allChecks.slice(1)
    assert.deepEqual(checks.map(c => c.status), claims.map(c => c[2]), JSON.stringify(checks))
    const data = JSON.parse(readFileSync(join(root, 'src/data/formulary.json'), 'utf8'))
    const record = data.guides[0].records[0]
    record.paRequired = record.paRequired.filter(item => item.drug.startsWith('fluvastatin'))
    const strict = () => {
      writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify(data))
      return spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=PA', '--no-extract', '--strict', '--out=output'], { cwd: root, encoding: 'utf8' })
    }
    assert.equal(strict().status, 1, 'strict audit must fail when only another strength agrees')
    record.paRequired[0].drug = 'fluvastatin tablet 10 mg'
    assert.equal(strict().status, 0, 'the exact nonformulary strength remains verifiable')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('acceptances require the same reviewed claim, parsed facts and source edition', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-review-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    mkdirSync(join(root, 'data-gathering/rows'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const url = 'https://example.com/pdl.pdf'
    const record = { payerId: 'p', classId: 'clopidogrel', verification: 'verified', tier: 'Tier 1',
      preferredAgent: { inn: 'clopidogrel' }, coverageSourceIds: ['pdl'], restrictionSourceIds: ['pdl'], paRequired: [] }
    const writeClaim = () => writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'pa-example', stateCode: 'PA', references: [{ id: 'pdl', url }], records: [record] },
    ] }))
    const row = { drug: 'clopidogrel tablet 75 mg', tier: '3', flags: [], raw: 'unchanged raw source text' }
    const writeSource = (edition = 'fixture') => {
      writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [url]: { sha256: edition } }))
      writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify([{ url, sha256: edition, minRows: 1 }]))
      writeFileSync(join(root, `data-gathering/rows/${edition}.json`), JSON.stringify({ sha256: edition, reader, script_signature: readerSignature, layout: 'fixture', rows: [row] }))
    }
    const ledger = join(root, 'scripts/data/audit-accepted.json')
    writeFileSync(ledger, JSON.stringify([{ guide: 'pa-example', payer: 'p', class: 'clopidogrel', kind: 'preferred',
      drug: 'clopidogrel', status: 'FLAG_MISMATCH', raw: row.raw, reason: 'Historical review', reviewed: '2026-11-01' }]))
    writeClaim(); writeSource()
    const run = (...extra) => {
      const result = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=PA', '--no-extract', '--out=output', ...extra], { cwd: root, encoding: 'utf8' })
      assert.equal(result.status, 0, result.stderr)
      return JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells[0].checks[0]
    }
    assert.equal(run().status, 'FLAG_MISMATCH', 'legacy review cannot silently authorize a current claim')
    run('--accept-remaining') // Review only the synthetic fixture in this disposable directory.
    const accepted = JSON.parse(readFileSync(ledger, 'utf8')).at(-1)
    assert.match(accepted.claimFingerprint, /^[a-f0-9]{64}$/)
    assert.match(accepted.sourceFingerprint, /^[a-f0-9]{64}$/)
    assert.equal(run().status, 'ACCEPTED')
    record.tier = 'Tier 2'; writeClaim()
    assert.equal(run().status, 'FLAG_MISMATCH', 'changed claim still has the same verdict, but was not reviewed')
    record.tier = 'Tier 1'; writeClaim()
    assert.equal(run().status, 'ACCEPTED')
    row.flags.push('QL'); writeSource()
    assert.equal(run().status, 'FLAG_MISMATCH', 'changed decoded flags must invalidate review even with identical raw text')
    row.flags = []; writeSource('reissued')
    assert.equal(run().status, 'FLAG_MISMATCH', 'a different source edition must be reviewed')
    assert.equal(JSON.parse(readFileSync(ledger, 'utf8'))[0].reason, 'Historical review')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cell audits cannot use stale, unpinned, failed or collapsed source caches', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-cache-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    mkdirSync(join(root, 'data-gathering/rows'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const url = 'https://example.com/pdl.pdf'
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'pa-example', stateCode: 'PA', references: [{ id: 'pdl', url }], records: [
        { payerId: 'p', classId: 'clopidogrel', verification: 'verified', tier: 'Tier 1',
          preferredAgent: { inn: 'clopidogrel' }, coverageSourceIds: ['pdl'], restrictionSourceIds: ['pdl'], paRequired: [] },
      ] },
    ] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [url]: { sha256: 'fixture' } }))
    const fresh = { sha256: 'fixture', reader, script_signature: readerSignature, layout: 'tiered',
      rows: [{ drug: 'clopidogrel tablet 75 mg', tier: '1', flags: [], raw: 'source row' }], stats: {} }
    const write = (data = fresh, pins = [{ url, sha256: 'fixture', minRows: 1 }]) => {
      writeFileSync(join(root, 'data-gathering/rows/fixture.json'), JSON.stringify(data))
      writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify(pins))
    }
    const run = () => {
      const result = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=PA', '--no-extract', '--strict', '--out=output'], { cwd: root, encoding: 'utf8' })
      return { result, report: JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')) }
    }
    write()
    assert.equal(run().result.status, 0)
    for (const [patch, pinPatch, problem] of [
      [{ script_signature: 'old' }, {}, 'STALE_EXTRACTOR'],
      [{ sha256: 'old' }, {}, 'EXTRACTION_EDITION_DRIFT'],
      [{}, { sha256: 'reissued' }, 'INDEX_EDITION_DRIFT'],
      [{}, { minRows: 2 }, 'TOO_FEW_ROWS'],
      [{ layout: 'none' }, {}, 'NO_LAYOUT'],
      [{ stats: { failed_pages: [1] } }, {}, 'FAILED_PAGES'],
    ]) {
      write({ ...fresh, ...patch }, [{ url, sha256: 'fixture', minRows: 1, ...pinPatch }])
      const { result, report } = run()
      assert.equal(result.status, 1, problem)
      assert.equal(report.cells[0].checks[0].status, 'SKIPPED', problem)
      assert.ok(report.sourceIssues[url].includes(problem), JSON.stringify(report))
      assert.match(report.cells[0].checks[0].reason, new RegExp(problem))
    }
    write(fresh, [])
    assert.ok(run().report.sourceIssues[url].includes('UNPINNED_SOURCE'))
    write(fresh, [{ url, sha256: null, minRows: 1 }])
    assert.ok(run().report.sourceIssues[url].includes('UNPINNED_SOURCE'))
    write()
    assert.equal(run().result.status, 0, 'restoring valid evidence restores a real pass')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Ohio BvG preference does not contradict generic PA or establish missing generic coverage', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-bvg-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    mkdirSync(join(root, 'data-gathering/rows'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const url = 'https://example.com/ohio.pdf'
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'oh-example', stateCode: 'OH', references: [{ id: 'pdl', url }], records: [
        { payerId: 'oh-medicaid', classId: 'icslaba', verification: 'verified',
          preferredAgent: { inn: 'budesonide/formoterol', brand: 'Symbicort' },
          alternatives: [{ drug: 'Tresiba U-100 (insulin degludec)', note: 'Preferred; step therapy required', sourceIds: ['pdl'] }],
          coverageSourceIds: ['pdl'], restrictionSourceIds: ['pdl'], paRequired: [
            { drug: 'budesonide/formoterol', outcome: 'pa', reason: 'PA required', sourceIds: ['pdl'] },
          ] },
      ] },
    ] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [url]: { sha256: 'fixture' } }))
    writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify([{ url, sha256: 'fixture', minRows: 1 }]))
    const brand = { drug: 'Symbicort (budesonide/formoterol) BvG', status: 'Preferred', flags: [], page: 1 }
    const generic = { drug: 'budesonide/formoterol', status: 'Non-preferred', flags: ['PA'], page: 1 }
    for (const rows of [[brand, generic], [brand]]) {
      writeFileSync(join(root, 'data-gathering/rows/fixture.json'), JSON.stringify({ sha256: 'fixture', reader, script_signature: readerSignature, layout: 'ohio-updl-mupdf', rows: [...rows,
        { drug: 'Tresiba U-100 (insulin degludec) BvG ST', status: 'Preferred', flags: ['ST'], page: 1, raw: 'U-100 step' },
        { drug: 'Tresiba U-200 (insulin degludec) BvG', status: 'Non-preferred', flags: ['PA'], page: 1, raw: 'U-200 PA' },
      ] }))
      const run = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=OH', '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
      assert.equal(run.status, 0, run.stderr)
      const checks = JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells[0].checks
      assert.equal(checks[0].status, 'OK', JSON.stringify(checks[0]))
      assert.equal(checks[1].status, rows.length === 2 ? 'OK' : 'NOT_FOUND', JSON.stringify(checks[1]))
      assert.equal(checks[2].status, 'OK', JSON.stringify(checks[2]))
      assert.deepEqual(checks[2].matched.map(m => m.raw), ['U-100 step'])
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('route and solid preferences cannot substitute another formulation or hide unknown forms', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-forms-'))
  try {
    for (const dir of ['scripts/data', 'src/data', 'data-gathering/rows']) mkdirSync(join(root, dir), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const url = 'https://example.com/pdl.pdf'
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'ma-example', stateCode: 'MA', references: [{ id: 'pdl', url }], records: [
        { payerId: 'p', classId: 'vaginal', verification: 'verified', preferredAgent: { inn: 'clopidogrel' },
          coverageSourceIds: ['pdl'], alternatives: [
            { drug: 'rosuvastatin', note: 'No PA', sourceIds: ['pdl'] },
            { drug: 'potassium chloride (oral powder packet 20 mEq)', note: 'No PA', sourceIds: ['pdl'] },
            { drug: 'levothyroxine oral solution', note: 'No PA', sourceIds: ['pdl'] },
          ],
          paRequired: [
            { drug: 'estradiol vaginal insert', reason: 'Not listed', outcome: 'nonformulary', sourceIds: ['pdl'] },
            { drug: 'Tirosint-SOL (levothyroxine oral solution)', reason: 'PA required', outcome: 'pa', sourceIds: ['pdl'] },
          ] },
      ] },
    ] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [url]: { sha256: 'fixture' } }))
    writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify([{ url, sha256: 'fixture', minRows: 1 }]))
    const products = [
      ['clopidogrel', []], ['estradiol vaginal cream', []],
      ['rosuvastatin', []], ['rosuvastatin capsule', ['PA']], ['rosuvastatin solution', ['PA']],
      ['potassium chloride 40 mEq powder packet', ['PA']],
      ['levothyroxine', []],
    ]
    writeFileSync(join(root, 'data-gathering/rows/fixture.json'), JSON.stringify({ sha256: 'fixture', reader, script_signature: readerSignature,
      layout: 'fixture', rows: products.map(([drug, flags]) => ({ drug, flags, tier: '1', raw: drug })) }))
    const run = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=MA', '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const checks = JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells[0].checks
    const insert = checks.find(c => c.drug === 'estradiol vaginal insert')
    assert.equal(insert.status, 'OK', JSON.stringify(insert))
    assert.equal(insert.matched.length, 0, 'cream cannot contradict the absence of an insert')
    const statin = checks.find(c => c.drug === 'rosuvastatin')
    assert.equal(statin.status, 'AMBIGUOUS', JSON.stringify(statin))
    assert.deepEqual(statin.matched.map(r => r.raw).sort(), ['rosuvastatin', 'rosuvastatin capsule'])
    assert.equal(checks.find(c => c.drug.startsWith('potassium')).status, 'AMBIGUOUS', 'a different mEq strength is not exact evidence')
    for (const drug of ['levothyroxine oral solution', 'Tirosint-SOL (levothyroxine oral solution)'])
      assert.equal(checks.find(c => c.drug === drug).status, 'AMBIGUOUS', 'an unnamed source form cannot validate or contradict a solution claim')
    const file = join(root, 'data-gathering/rows/fixture.json')
    const explicit = JSON.parse(readFileSync(file, 'utf8'))
    explicit.rows.find(r => r.drug === 'levothyroxine').drug = 'levothyroxine oral solution'
    explicit.rows.push({ drug: 'Tirosint-SOL', flags: ['PA'], tier: '1', raw: 'exact named solution' })
    writeFileSync(file, JSON.stringify(explicit))
    const confirmed = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=MA', '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
    assert.equal(confirmed.status, 0, confirmed.stderr)
    const exact = JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells[0].checks
    for (const drug of ['levothyroxine oral solution', 'Tirosint-SOL (levothyroxine oral solution)'])
      assert.equal(exact.find(c => c.drug === drug).status, 'OK', 'explicit form/product evidence remains verifiable')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('UHC commercial tier E backs a PA claim only in CT, NJ and NY', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-uhc-e-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    mkdirSync(join(root, 'data-gathering/rows'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const uhc = 'https://example.com/uhc.pdf'
    const other = 'https://example.com/other.pdf'
    const record = (url) => ({ payerId: 'p', classId: 'c', verification: 'verified', preferredAgent: { inn: 'lisinopril' },
      coverageSourceIds: ['pdl'], restrictionSourceIds: ['pdl'],
      paRequired: [
        { drug: 'atorvastatin', reason: 'tier E: PA in this state', outcome: 'pa', sourceIds: ['pdl'] },
        { drug: 'rosuvastatin', reason: 'tier E, step therapy', outcome: 'step', sourceIds: ['pdl'] },
        { drug: 'simvastatin', reason: 'tier 3, PA', outcome: 'pa', sourceIds: ['pdl'] },
        { drug: 'pravastatin (brand), QL', reason: 'tier E, QL', outcome: 'pa', sourceIds: ['pdl'] },
      ] })
    const guide = (id, stateCode, url) => ({ id, stateCode, references: [{ id: 'pdl', url }], records: [record(url)] })
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      guide('ny-x', 'NY', uhc), guide('ky-x', 'KY', uhc), guide('ny-y', 'NY', other),
    ] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [uhc]: { sha256: 'uhc' }, [other]: { sha256: 'other' } }))
    writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify([{ url: uhc, sha256: 'uhc', minRows: 1 }, { url: other, sha256: 'other', minRows: 1 }]))
    const rows = [['lisinopril', '1'], ['atorvastatin', 'E'], ['rosuvastatin', 'E'], ['simvastatin', '3'], ['pravastatin', 'E']]
      .map(([drug, tier]) => ({ drug: `${drug} tablet 10 mg`, tier, flags: ['QL'], raw: drug }))
    writeFileSync(join(root, 'data-gathering/rows/uhc.json'), JSON.stringify({ sha256: 'uhc', reader, script_signature: readerSignature, layout: 'uhc-commercial-mupdf', rows }))
    writeFileSync(join(root, 'data-gathering/rows/other.json'), JSON.stringify({ sha256: 'other', reader, script_signature: readerSignature, layout: 'uhc-md-pdp-mupdf', rows }))
    const statuses = {}
    for (const state of ['NY', 'KY']) {
      const run = spawnSync(process.execPath, ['scripts/audit-cells.mjs', `--state=${state}`, '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
      assert.equal(run.status, 0, run.stderr)
      for (const cell of JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells)
        statuses[cell.guide] = cell.checks.filter(c => c.kind === 'paRequired').map(c => c.status)
    }
    assert.deepEqual(statuses['ny-x'], ['OK', 'FLAG_MISMATCH', 'FLAG_MISMATCH', 'OK'], 'E backs PA, not step; tier 3 backs neither; a trailing ", QL" is a flag, not a drug')
    assert.deepEqual(statuses['ky-x'], ['FLAG_MISMATCH', 'FLAG_MISMATCH', 'FLAG_MISMATCH', 'FLAG_MISMATCH'], 'outside CT/NJ/NY, E is not PA')
    assert.deepEqual(statuses['ny-y'], ['FLAG_MISMATCH', 'FLAG_MISMATCH', 'FLAG_MISMATCH', 'FLAG_MISMATCH'], 'the rule belongs to the UHC commercial key only')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('an implied PA proves nothing either way; a high-strength-only PA is conditional', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-implied-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    mkdirSync(join(root, 'data-gathering/rows'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    // The rows the real ruled-list reader writes (Aetna Better Health of Illinois, then Aetna ACP).
    const produced = spawnSync('python3', ['-c', `import json, sys
sys.path.insert(0, sys.argv[1])
import source_rows as P
rows = []
table = [['Prescription Drug Name', 'Drug Tier', 'Notes'], ['clopidogrel', 'Non \u2013 Preferred', 'QL (1 per day)'],
         ['prasugrel', 'Non \u2013 Preferred', '']]
P.parse_ruled_list_table(table, P.ABHIL_PROFILE, '', rows, 1)
acp = [table[0], ['tramadol hcl er oral tablet extended release 24 hour 200 mg', 'PG', 'N8 (High Strength Requires Prior Auth)'],
       ['fentanyl transdermal patch 72 hour 100 mcg/hr', 'PG', 'N8 (High Strength Requires Prior Auth)']]
P.parse_ruled_list_table(acp, P.AETNA_ACP_PROFILE, '', rows, 2)
print(json.dumps(rows))`, join(root, 'scripts')], { encoding: 'utf8' })
    assert.equal(produced.status, 0, produced.stderr)
    const url = 'https://example.com/abhil.pdf'
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'il-example', stateCode: 'IL', references: [{ id: 'pdl', url }], records: [
        { payerId: 'p', classId: 'clopidogrel', verification: 'verified',
          preferredAgent: { inn: 'clopidogrel' }, coverageSourceIds: ['pdl'], restrictionSourceIds: ['pdl'],
          alternatives: [{ drug: 'fentanyl transdermal patch 100 mcg/hr', note: 'PG; no PA', sourceIds: ['pdl'] }],
          paRequired: [{ drug: 'prasugrel', reason: 'PA required', outcome: 'pa', sourceIds: ['pdl'] },
            { drug: 'tramadol hcl er tablet 200 mg', reason: 'PA required', outcome: 'pa', sourceIds: ['pdl'] }] },
      ] },
    ] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [url]: { sha256: 'fixture' } }))
    writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify([{ url, sha256: 'fixture', minRows: 1 }]))
    writeFileSync(join(root, 'data-gathering/rows/fixture.json'), JSON.stringify({ sha256: 'fixture', reader, script_signature: readerSignature,
      layout: 'aetna-better-health-il-mupdf', rows: JSON.parse(produced.stdout) }))
    const run = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=IL', '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const checks = JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells[0].checks
    const by = name => checks.find(c => c.drug.startsWith(name))
    for (const name of ['clopidogrel', 'prasugrel']) {
      assert.equal(by(name).status, 'AMBIGUOUS', JSON.stringify(checks))
      assert.match(by(name).reason, /only implied by non-preferred status/)
    }
    assert.equal(by('tramadol').status, 'OK', JSON.stringify(checks))
    assert.equal(by('fentanyl').status, 'AMBIGUOUS', 'a printed high-strength PA cannot support "no PA"')
    assert.match(by('fentanyl').reason, /high strength only/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a strengths column narrows rows that share a drug name', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-strengths-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    mkdirSync(join(root, 'data-gathering/rows'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const url = 'https://example.com/pdl.pdf'
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'nm-example', stateCode: 'NM', references: [{ id: 'pdl', url }], records: [
        { payerId: 'p', classId: 'opioid', verification: 'verified', tier: 'Preferred',
          preferredAgent: { inn: 'fentanyl 25 mcg/hr' }, coverageSourceIds: ['pdl'], restrictionSourceIds: ['pdl'] },
      ] },
    ] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [url]: { sha256: 'fixture' } }))
    writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify([{ url, sha256: 'fixture', minRows: 1 }]))
    writeFileSync(join(root, 'data-gathering/rows/fixture.json'), JSON.stringify({ sha256: 'fixture', reader, script_signature: readerSignature, layout: 'newmexico-pdl-mupdf', rows: [
      { drug: 'fentanyl (transdermal)', strengths: '12 mcg/hr patch; 25 mcg/hr patch', flags: [], notes: 'Preferred', raw: 'preferred row' },
      { drug: 'fentanyl (transdermal)', strengths: '37.5 mcg/hr patch', flags: ['PA'], notes: 'Non-preferred (requires prior authorization)', raw: 'non-preferred row' },
    ] }))
    const run = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=NM', '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const check = JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells[0].checks[0]
    assert.equal(check.status, 'OK', JSON.stringify(check))
    assert.deepEqual(check.matched.map((row) => row.raw), ['preferred row'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Connecticut rows answer dose limits and bold-brand generics, not unprinted drugs', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-connecticut-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    mkdirSync(join(root, 'data-gathering/rows'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const url = 'https://example.com/pdl.pdf'
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'ct-example', stateCode: 'CT', references: [{ id: 'pdl', url }], records: [
        { payerId: 'p', classId: 'triptan', verification: 'verified', tier: 'Preferred',
          preferredAgent: { inn: 'Lisinopril tablet' }, preferredRestriction: 'PA only above 1/day of 10 mg (Optimal Dose List).',
          paRequired: [
            { drug: 'Eletriptan tablet (generic of Relpax)', outcome: 'step', reason: 'Not preferred: step therapy PA applies' },
            { drug: 'Frovatriptan', outcome: 'step', reason: 'Not preferred: step therapy PA applies' },
          ],
          alternatives: [{ drug: 'Lisinopril tablet', note: 'PA required' },
            { drug: 'Eletriptan tablet (generic of Relpax) / Frovatriptan', note: 'Not preferred: step therapy PA applies' }],
          coverageSourceIds: ['pdl'], restrictionSourceIds: ['pdl'] },
      ] },
    ] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [url]: { sha256: 'fixture' } }))
    writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify([{ url, sha256: 'fixture', minRows: 1 }]))
    writeFileSync(join(root, 'data-gathering/rows/fixture.json'), JSON.stringify({ sha256: 'fixture', reader, script_signature: readerSignature, layout: 'connecticut-pdl-mupdf', rows: [
      { drug: 'LISINOPRIL TABLET (ORAL)', flags: [], notes: 'Preferred', raw: 'lisinopril row' },
      { drug: 'RELPAX TABLET (ORAL)', flags: [], notes: 'Preferred', raw: 'relpax row', genericNonPreferred: true },
    ] }))
    const run = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=CT', '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const checks = JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells[0].checks
    assert.deepEqual(checks.map((c) => c.status), ['OK', 'OK', 'NOT_FOUND', 'FLAG_MISMATCH', 'AMBIGUOUS'], JSON.stringify(checks))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('class-wide criteria and a State PDL non-preferred tier are read into PA claims', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-class-'))
  try {
    mkdirSync(join(root, 'scripts/data'), { recursive: true })
    mkdirSync(join(root, 'src/data'), { recursive: true })
    mkdirSync(join(root, 'data-gathering/rows'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs', 'source_rows.py', 'source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs'])
      copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    const url = 'https://example.com/list.json'
    writeFileSync(join(root, 'src/data/formulary.json'), JSON.stringify({ guides: [
      { id: 'va-example', stateCode: 'VA', references: [{ id: 'pdl', url }], records: [
        { payerId: 'p', classId: 'ace', verification: 'verified', tier: 'Preferred',
          preferredAgent: { inn: 'Lisinopril Rx tablet' }, preferredRestriction: 'PA applies under age 6',
          paRequired: [{ drug: 'Captopril tablet', outcome: 'pa', reason: 'PA required' }],
          alternatives: [{ drug: 'Moexipril tablet', note: 'covered, no PA' }],
          coverageSourceIds: ['pdl'], restrictionSourceIds: ['pdl'] },
      ] },
    ] }))
    writeFileSync(join(root, 'data-gathering/rows/index.json'), JSON.stringify({ [url]: { sha256: 'fixture' } }))
    writeFileSync(join(root, 'scripts/data/source-registry.json'), JSON.stringify([{ url, sha256: 'fixture', minRows: 1 }]))
    const tier = 'State PDL Non-Preferred'
    writeFileSync(join(root, 'data-gathering/rows/fixture.json'), JSON.stringify({ sha256: 'fixture', reader, script_signature: readerSignature, layout: 'formularynavigator-json', rows: [
      { drug: 'lisinopril tablet', flags: [], notes: 'Preferred', tier: 'Preferred', raw: 'lisinopril', classCriteria: true },
      { drug: 'captopril tablet', flags: [], notes: '', tier, raw: 'captopril' },
      { drug: 'moexipril tablet', flags: [], notes: '', tier, raw: 'moexipril' },
    ] }))
    const run = spawnSync(process.execPath, ['scripts/audit-cells.mjs', '--state=VA', '--no-extract', '--out=output'], { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const checks = JSON.parse(readFileSync(join(root, 'output/report.json'), 'utf8')).cells[0].checks
    assert.deepEqual(checks.map((c) => c.status), ['AMBIGUOUS', 'OK', 'FLAG_MISMATCH'], JSON.stringify(checks))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
