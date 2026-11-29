import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('cached gate distinguishes unavailable rows, real regressions and the full legacy gate', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-source-gate-'))
  const write = (path, value) => writeFileSync(join(root, path), JSON.stringify(value))
  const run = (...args) => spawnSync(process.execPath, ['scripts/source-registry.mjs', ...args], { cwd: root, encoding: 'utf8' })
  const hash = value => createHash('sha256').update(value).digest('hex')
  const url = 'https://example.gov/reviewed'
  const legacy = 'https://example.gov/legacy'
  const bytes = Buffer.from('pinned source fixture')
  const sha256 = hash(bytes)
  const cache = `data-gathering/rows/${sha256}.json`
  try {
    for (const path of ['scripts/data', 'src/data', 'sources', 'data-gathering/rows']) mkdirSync(join(root, path), { recursive: true })
    for (const file of ['source-registry.mjs', 'source-hosts.mjs', 'redact-secrets.mjs']) copyFileSync(new URL(`../${file}`, import.meta.url), join(root, 'scripts', file))
    writeFileSync(join(root, 'scripts/source_rows.py'), 'fixture extractor')
    writeFileSync(join(root, 'sources/reviewed.pdf'), bytes)
    write('sources/manifest.json', { entries: { reviewed: { ok: true, url, saved_path: 'sources/reviewed.pdf', sha256, bytes: bytes.length } } })
    write('scripts/data/source-row-floors.json', { [url]: 2 })
    write('src/data/formulary.json', { guides: [{ stateCode: 'MD', references: [{ id: 'reviewed', url }, { id: 'legacy', url: legacy }],
      records: [{ payerId: 'p', sourceIds: ['reviewed', 'legacy'], coverageSourceIds: ['reviewed', 'legacy'] }] }] })
    assert.equal(run('--build').status, 0)
    const missing = run('--cached-regressions', '--report=report.json')
    assert.equal(missing.status, 0)
    assert.match(missing.stdout, /0 pass.*1 UNVALIDATED/)
    const report = JSON.parse(readFileSync(join(root, 'report.json')))
    assert.equal(report.unvalidated, 1)
    assert.equal(report.results[0].cacheValidated, false)
    assert.equal(report.results[0].unvalidatedReason, 'MISSING_EXTRACTION')

    const rows = { sha256, script_signature: hash('fixture extractor').slice(0, 12), layout: 'tiered', rows: [{}, {}], stats: {} }
    write(cache, rows)
    assert.equal(run('--cached-regressions').status, 0)
    write(cache, { ...rows, rows: [{}] })
    const collapsed = run('--cached-regressions')
    assert.notEqual(collapsed.status, 0)
    assert.match(collapsed.stdout, /TOO_FEW_ROWS/)
    write(cache, { ...rows, script_signature: 'stale' })
    const stale = run('--cached-regressions')
    assert.notEqual(stale.status, 0)
    assert.match(stale.stdout, /STALE_EXTRACTOR/)
    for (const [changed, problem] of [
      [null, 'MISSING_EXTRACTION'],
      [{ ...rows, sha256: 'another-edition' }, 'EXTRACTION_EDITION_DRIFT'],
      [{ ...rows, stats: { failed_pages: [7] } }, 'FAILED_PAGES'],
    ]) {
      write(cache, changed)
      const invalid = run('--cached-regressions')
      assert.notEqual(invalid.status, 0)
      assert.ok(invalid.stdout.includes(problem))
    }

    writeFileSync(join(root, cache), '{')
    assert.notEqual(run('--cached-regressions').status, 0)
    rmSync(join(root, cache))
    writeFileSync(join(root, 'sources/reviewed.pdf'), 'changed bytes')
    assert.notEqual(run('--cached-regressions').status, 0)
    writeFileSync(join(root, 'sources/reviewed.pdf'), bytes)
    write(cache, rows)
    const full = run()
    assert.notEqual(full.status, 0)
    assert.match(full.stdout, /MISSING_ARCHIVE/)
    assert.notEqual(run('--cached-regressions', '--check-registry').status, 0)
    assert.notEqual(run('--cached-regressions', '--only=legacy').status, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
