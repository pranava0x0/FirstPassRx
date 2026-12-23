import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { FIRST, checks, runChecks } from '../pretest.mjs'

const { scripts } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

test('the runner still runs every check that pretest ran one after another', () => {
  assert.equal(scripts.pretest, 'node scripts/pretest.mjs')
  assert.equal(scripts.test, 'node scripts/check-push.mjs --test')
  assert.deepEqual(FIRST.commands, [['node', 'scripts/formulary-files.mjs']])
  const listed = checks().flatMap((c) => c.commands.map((command) => command.join(' ')))
  for (const file of readdirSync(new URL('../', import.meta.url)).filter((f) => f.endsWith('.mjs'))) {
    assert.ok(listed.includes(`node --check scripts/${file}`), file)
  }
  for (const command of [
    'node scripts/check-inventory.mjs',
    'node scripts/split-formulary.mjs --check',
    'node scripts/build-seo.mjs --check',
    'node scripts/check-medication-catalog.mjs',
    'node scripts/build-pa-state-rules.mjs --check',
    scripts['priorities:check'],
    'node scripts/state-top-drugs.mjs --top=50 --check',
    scripts['sources:check-registry'],
    scripts['sources:check-cached'],
  ]) assert.ok(listed.includes(command), command)
  // test:scripts is split in two; whatever it runs, the runner runs.
  const files = readdirSync(new URL('./', import.meta.url)).filter((f) => f.endsWith('.test.mjs')).map((f) => `scripts/tests/${f}`)
  for (const part of scripts['test:scripts'].split(' && ')) {
    const expected = part.replace('scripts/tests/*.test.mjs', files.join(' ')).replaceAll("'", '')
    assert.ok(listed.includes(expected), part)
  }
})

const check = (name, code) => ({ name, commands: [['node', '-e', code]] })
const run = async (first, rest) => {
  const lines = []
  const failed = await runChecks(first, rest, { log: (line) => lines.push(line) })
  return { failed, text: lines.join('\n') }
}

test('one failing check fails the run and shows its whole output; the others still report', async () => {
  const { failed, text } = await run(check('first', ''), [
    check('bad', 'console.log("line one"); console.error("line two"); process.exit(3)'),
    check('good', 'console.log("quiet"); console.log("NOT CHECKED: 2 of 3 documents")'),
    { name: 'empty', commands: [] },
  ])
  assert.deepEqual(failed, ['bad', 'empty'])
  assert.match(text, /ok {4}good \(\d+\.\d s\)/)
  assert.match(text, /line one/)
  assert.match(text, /line two/)
  assert.match(text, /NOT CHECKED: 2 of 3 documents/)
  assert.doesNotMatch(text, /^quiet$/m)
})

test('nothing else runs when the assembly step fails', async () => {
  const { failed, text } = await run(check('first', 'process.exit(1)'), [check('later', '')])
  assert.deepEqual(failed, ['first'])
  assert.doesNotMatch(text, /later/)
})
