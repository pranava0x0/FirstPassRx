import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// apply-label-sigs builds these regexes only when a gather lands; test:changed selects this for a table edit.
test('every label-sig row is a rule apply-label-sigs can read', () => {
  const rows = JSON.parse(readFileSync(new URL('../data/label-sigs.json', import.meta.url), 'utf8'))
  assert.ok(rows.length > 0)
  for (const row of rows) {
    assert.ok(row.length === 4 || row.length === 5, JSON.stringify(row))
    for (const cell of row) assert.ok(typeof cell === 'string' && cell.trim(), JSON.stringify(row))
    assert.doesNotThrow(() => [row[0], row[4] ?? ''].map((source) => new RegExp(source, 'i')), row[0])
  }
})
