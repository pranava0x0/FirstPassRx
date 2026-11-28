import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

test('SEO output stays valid on another day without changing any source data', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const script = new URL('../build-seo.mjs', import.meta.url).href
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', `
    const RealDate = Date;
    globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : ['2099-01-01T00:00:00Z'])) } };
    process.argv.push('--check');
    await import(${JSON.stringify(script)});
  `], { cwd: root, encoding: 'utf8' })
  assert.match(output, /SEO files match/)
})
