import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (name) => JSON.parse(readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8'))

/** Lockfile entries `npm ci` cannot check against a hash, or that come from somewhere other than the npm registry. */
function unverifiable(lock) {
  return Object.entries(lock.packages)
    .filter(([key, entry]) => key && !entry.link)
    .filter(([, entry]) => !/^sha512-/.test(entry.integrity ?? '') || !(entry.resolved ?? '').startsWith('https://registry.npmjs.org/'))
    .map(([key]) => key)
}

/** Dependencies written as a range; a range lets a fresh install pick a version nobody reviewed. */
function ranged(pkg) {
  return ['dependencies', 'devDependencies', 'overrides']
    .flatMap((field) => Object.entries(pkg[field] ?? {}))
    .filter(([, version]) => !/^\d+\.\d+\.\d+$/.test(version))
    .map(([name]) => name)
}

// Regression 2026-12-26: 156 of 248 entries had no `resolved` and no `integrity`, so `npm ci` installed them unchecked.
test('every lockfile entry has a registry URL and a sha512 hash', () => {
  const lock = read('package-lock.json')
  const entries = Object.keys(lock.packages).filter(Boolean)
  console.log(`lockfile integrity: examined ${entries.length} entries`)
  assert.ok(entries.length > 100, 'the lockfile lists the installed packages')
  assert.deepEqual(unverifiable(lock), [])
})

test('the check flags an entry with no hash and one from another host', () => {
  const lock = {
    packages: {
      '': { name: 'root' },
      'node_modules/ok': { version: '1.0.0', resolved: 'https://registry.npmjs.org/ok/-/ok-1.0.0.tgz', integrity: 'sha512-abc' },
      'node_modules/no-hash': { version: '1.0.0', resolved: 'https://registry.npmjs.org/no-hash/-/no-hash-1.0.0.tgz' },
      'node_modules/bare': { version: '1.0.0' },
      'node_modules/elsewhere': { version: '1.0.0', resolved: 'https://example.com/elsewhere-1.0.0.tgz', integrity: 'sha512-abc' },
    },
  }
  assert.deepEqual(unverifiable(lock), ['node_modules/no-hash', 'node_modules/bare', 'node_modules/elsewhere'])
})

test('every dependency and override is an exact version', () => {
  const pkg = read('package.json')
  assert.ok(Object.keys(pkg.devDependencies).length > 5)
  assert.deepEqual(ranged(pkg), [])
  assert.deepEqual(ranged({ dependencies: { a: '^1.2.3', b: '1.2.3' }, overrides: { c: 'latest' } }), ['a', 'c'])
})
