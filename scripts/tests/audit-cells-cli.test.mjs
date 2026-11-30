import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

test('audit CLI rejects partial, wrong-state and malformed scope before extraction or output', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-audit-scope-'))
  try {
    mkdirSync(join(root, 'scripts'))
    mkdirSync(join(root, 'src/data'), { recursive: true })
    for (const name of ['audit-cells.mjs', 'audit-names.mjs', 'audit-row-facts.mjs']) {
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
