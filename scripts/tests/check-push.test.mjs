import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addedLines, contentProblems, messageProblems, needsRowCheck, pushedBranch } from '../check-push.mjs'

test('a tool attribution trailer or footer fails the push', () => {
  const commit = (message) => [{ sha: 'abcdef1234', message }]
  const tool = ['Clau', 'de'].join('')
  assert.equal(messageProblems(commit(`Fix the reader\n\nCo-Authored-By: ${tool} <x@example.com>`)).length, 1)
  assert.equal(messageProblems(commit(`Fix the reader\n\nGenerated with [${tool} Code](https://example.com)`)).length, 1)
  assert.deepEqual(messageProblems(commit('Fix the reader\n\nCo-authored-by: A Colleague <a@example.com>')), [])
  assert.deepEqual(messageProblems(commit('Record which model each review used')), [])
})

test('added lines are scanned for credentials and machine paths, removed lines are not', () => {
  const key = ['ghp', 'a'.repeat(36)].join('_')
  const home = ['', 'Users', 'someone', 'Projects'].join('/')
  const diff = [
    'diff --git a/a.js b/a.js', '--- a/a.js', '+++ b/a.js', '@@ -1 +1,2 @@',
    `-const old = "${key}"`, `+const next = "${key}"`, `+const dir = "${home}/x"`, '+const tokens = 12',
    'diff --git a/gone.js b/gone.js', '--- a/gone.js', '+++ /dev/null', `-const k = "${key}"`,
  ].join('\n')
  const problems = contentProblems(addedLines(diff))
  assert.deepEqual(problems.map((p) => p.split(':')[0]), ['a.js', 'a.js'])
  assert.match(problems[0], /GitHub token/)
  assert.match(problems[1], /machine-local path/)
})

test('a reader, floor or manifest change asks for the row check; a UI change does not', () => {
  assert.equal(needsRowCheck(['docs/x.md', 'scripts/source_rows.py']), true)
  assert.equal(needsRowCheck(['sources/manifest.json']), true)
  assert.equal(needsRowCheck(['src/components/ResultCard.tsx', 'src/data/formulary.json']), false)
})

test('the hook reads the branch being pushed and ignores deletes and tags', () => {
  const zero = '0'.repeat(40)
  assert.equal(pushedBranch(`refs/heads/work ${'a'.repeat(40)} refs/heads/burndown/rolling ${'b'.repeat(40)}\n`), 'burndown/rolling')
  assert.equal(pushedBranch(`(delete) ${zero} refs/heads/old ${'b'.repeat(40)}\n`), null)
  assert.equal(pushedBranch(`refs/tags/v1 ${'a'.repeat(40)} refs/tags/v1 ${zero}\n`), null)
})
