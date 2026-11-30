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
    assert.match(missing.stdout, /NOT CHECKED: 1 of 1 documents/)
    assert.notEqual(run('--cached-regressions', '--require-rows').status, 0) // a push gate cannot pass on nothing
    const report = JSON.parse(readFileSync(join(root, 'report.json')))
    assert.equal(report.unvalidated, 1)
    assert.equal(report.results[0].cacheValidated, false)
    assert.equal(report.results[0].unvalidatedReason, 'MISSING_EXTRACTION')

    const rows = { sha256, script_signature: hash('fixture extractor').slice(0, 12), layout: 'tiered', rows: [{}, {}], stats: {} }
    write(cache, rows)
    assert.equal(run('--cached-regressions').status, 0)
    assert.equal(run('--cached-regressions', '--require-rows').status, 0)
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
    const pins = readFileSync(join(root, 'scripts/data/source-registry.json'), 'utf8')
    for (const flag of ['--live', '--build', '--archive-only', '--check-registry', '--cached-regressions'])
      assert.notEqual(run('--replay-reviewed', flag).status, 0)
    assert.notEqual(run('--replay-reviewed', '--only=legacy').status, 0)
    writeFileSync(join(root, 'scripts/source_rows.py'), 'raise SystemExit(7)\n')
    assert.notEqual(run('--replay-reviewed').status, 0)
    rmSync(join(root, cache))
    writeFileSync(join(root, 'scripts/source_rows.py'), 'pass\n')
    assert.notEqual(run('--replay-reviewed').status, 0) // success without output is a failure
    writeFileSync(join(root, 'scripts/source_rows.py'), `import hashlib, json, pathlib, sys
pathlib.Path('replay-called').touch()
registry = json.loads(pathlib.Path('scripts/data/source-registry.json').read_text())
signature = hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest()[:12]
assert '--refresh' in sys.argv, 'a replay must re-extract, not reuse cached rows'
for url in [a for a in sys.argv[1:] if not a.startswith('--')]:
    entry = next(r for r in registry if r['url'] == url)
    output = dict(sha256=entry['sha256'], script_signature=signature, layout='fixture', rows=[{}, {}], stats={})
    pathlib.Path('data-gathering/rows/' + entry['sha256'] + '.json').write_text(json.dumps(output))
`)
    writeFileSync(join(root, 'sources/reviewed.pdf'), 'drift')
    assert.notEqual(run('--replay-reviewed').status, 0)
    assert.throws(() => readFileSync(join(root, 'replay-called')))
    writeFileSync(join(root, 'sources/reviewed.pdf'), bytes)
    assert.equal(run('--replay-reviewed').status, 0)
    const replayed = readFileSync(join(root, cache), 'utf8')
    assert.equal(run('--replay-reviewed').status, 0)
    assert.equal(readFileSync(join(root, cache), 'utf8'), replayed)
    assert.equal(readFileSync(join(root, 'scripts/data/source-registry.json'), 'utf8'), pins)
    const extractor = readFileSync(join(root, 'scripts/source_rows.py'), 'utf8')
    writeFileSync(join(root, 'scripts/source_rows.py'), extractor + "\npathlib.Path(__file__).write_text('pass')\n")
    const changedDuringReplay = run('--replay-reviewed')
    assert.notEqual(changedDuringReplay.status, 0)
    assert.match(changedDuringReplay.stderr, /Extractor changed during replay/)
    // An explicitly reviewed singleton must be checked; a default legacy floor of one
    // must remain outside this command until its source has actually been reviewed.
    write('scripts/data/source-row-floors.json', { [url]: 1 })
    assert.equal(run('--build').status, 0)
    const signature = hash(readFileSync(join(root, 'scripts/source_rows.py'))).slice(0, 12)
    write(cache, { sha256, script_signature: signature, layout: 'fixture', rows: [{ drug: 'one reviewed row' }], stats: {} })
    const singleton = run('--cached-regressions', '--require-rows')
    assert.equal(singleton.status, 0, singleton.stderr)
    assert.match(singleton.stdout, /1 documents: 1 pass.*1 other row-requiring/)
    assert.notEqual(run('--cached-regressions', '--only=legacy').status, 0)
    write(cache, { sha256, script_signature: signature, layout: 'fixture', rows: [], stats: {} })
    assert.notEqual(run('--cached-regressions', '--require-rows').status, 0, 'a collapsed reviewed singleton is a regression')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
