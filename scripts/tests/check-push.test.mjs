import assert from 'node:assert/strict'
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  MIN_TESTS, RECORD, REUSE_MS, addedLines, contentProblems, isFullRun, messageProblems, needsRowCheck, pushedRefs,
  readNote, recordPass, reusable, treeState, untrackedStateFiles, withoutRepoEnv,
} from '../check-push.mjs'
import { saveFormulary } from '../formulary-files.mjs'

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
  // "/home/" inside a URL path is not a home directory (a real registry URL tripped this).
  const url = { file: 'r.json', line: '"url": "https://provider.example.com/ProviderHome/portal/home/pharmacy/formularies/x.pdf"' }
  assert.deepEqual(contentProblems([url]), [])
  assert.equal(contentProblems([{ file: 'r.md', line: `see file://${home}/notes.md` }]).length, 1)
})

test('a reader, floor or manifest change asks for the row check; a UI change does not', () => {
  assert.equal(needsRowCheck(['docs/x.md', 'scripts/source_rows.py']), true)
  assert.equal(needsRowCheck(['sources/manifest.json']), true)
  assert.equal(needsRowCheck(['src/components/ResultCard.tsx', 'src/data/formulary.json']), false)
})

test('the hook reads every branch being pushed and ignores deletes and tags', () => {
  const zero = '0'.repeat(40)
  const a = 'a'.repeat(40)
  assert.deepEqual(pushedRefs(`refs/heads/work ${a} refs/heads/burndown/rolling ${'b'.repeat(40)}\nrefs/heads/x ${'c'.repeat(40)} refs/heads/x ${zero}\n`),
    [{ branch: 'burndown/rolling', sha: a }, { branch: 'x', sha: 'c'.repeat(40) }])
  assert.deepEqual(pushedRefs(`(delete) ${zero} refs/heads/old ${'b'.repeat(40)}\n`), [])
  assert.deepEqual(pushedRefs(`refs/tags/v1 ${a} refs/tags/v1 ${zero}\n`), [])
})

test('the repository variables a hook inherits do not reach the tests it runs', () => {
  assert.deepEqual(withoutRepoEnv({ GIT_DIR: '/x/.git', GIT_INDEX_FILE: 'index', GIT_SSH_COMMAND: 'ssh', PATH: '/bin' }), { GIT_SSH_COMMAND: 'ssh', PATH: '/bin' })
})

// A committed repository with an assembled dataset and an install record, as a worktree has.
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-reuse-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const env = withoutRepoEnv(process.env)
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe', env })
  const write = (path, text) => writeFileSync(join(root, path), text)
  for (const dir of ['src/data', 'node_modules', 'data-gathering/rows']) mkdirSync(join(root, dir), { recursive: true })
  write('.gitignore', 'node_modules/\ndata-gathering/\nsrc/data/formulary.json\nsrc/data/.formulary.stamp\n*.local\n')
  write('node_modules/.package-lock.json', '{}')
  write('src/a.js', 'export const a = 1\n')
  saveFormulary({ meta: {}, guides: [{ id: 'md-a', stateCode: 'MD' }] }, root)
  git('init', '-q')
  git('config', 'user.name', 'Reuse fixture')
  git('config', 'user.email', 'fixture@example.invalid')
  git('add', '.')
  git('commit', '-qm', 'Fixture')
  return { root, git, write }
}
// Stamps a run that started after the files were written, as pretest does.
const stampFor = (root) => ({ state: treeState(root), startedAt: Date.now() + 1000, at: Date.now() })

test('a pass is reused only for the same clean tree, soon after', (t) => {
  const { root, git, write } = fixture(t)
  assert.equal(recordPass(root, stampFor(root), MIN_TESTS), true)
  const record = readNote(root, RECORD)
  const at = (ms) => reusable(record, treeState(root), record.at + ms)
  assert.deepEqual(at(1000), { total: MIN_TESTS, age: 1000 })
  assert.equal(at(REUSE_MS), null)
  assert.equal(at(-1), null)
  assert.equal(reusable(null, treeState(root), record.at), null)
  write('src/a.js', 'export const a = 2\n')
  assert.equal(treeState(root), null) // uncommitted edit
  git('commit', '-qam', 'Change')
  assert.equal(at(1000), null) // another tree
})

test('files git does not track, and inputs outside the tree, force a rerun', (t) => {
  const { root, write } = fixture(t)
  assert.equal(recordPass(root, stampFor(root), MIN_TESTS), true)
  const record = readNote(root, RECORD)
  const kept = () => reusable(record, treeState(root), record.at)
  assert.ok(kept())
  for (const stray of ['src/new.js', '.env.local']) {
    write(stray, 'x')
    assert.equal(treeState(root), null, stray)
    rmSync(join(root, stray))
  }
  write('data-gathering/rows/index.json', '{}')
  assert.equal(kept(), null)
  rmSync(join(root, 'data-gathering/rows/index.json'))
  assert.ok(kept())
  write('node_modules/.package-lock.json', '{"changed":true}')
  assert.equal(kept(), null)
  write('node_modules/.package-lock.json', '{}')
  write('src/data/formulary.json', '{}') // no longer what the state files assemble
  assert.equal(treeState(root), null)
})

test('nothing is recorded without pretest, for a short suite, or when the tree moved during the run', (t) => {
  const { root, git, write } = fixture(t)
  assert.equal(recordPass(root, null, MIN_TESTS), false)
  assert.equal(recordPass(root, stampFor(root), MIN_TESTS - 1), false)
  assert.equal(recordPass(root, { ...stampFor(root), at: 0 }, MIN_TESTS), false) // a stale stamp
  const before = stampFor(root)
  write('src/a.js', 'export const a = 2\n')
  git('commit', '-qam', 'Change')
  assert.equal(recordPass(root, before, MIN_TESTS), false)
  // Edited and put back while the tests ran: same tree, newer file.
  const stamp = stampFor(root)
  utimesSync(join(root, 'src/a.js'), new Date(stamp.startedAt + 1000), new Date(stamp.startedAt + 1000))
  assert.equal(recordPass(root, stamp, MIN_TESTS), false)
  assert.equal(readNote(root, RECORD), null)
})

test('only reporter options leave a run complete', () => {
  assert.equal(isFullRun([]), true)
  assert.equal(isFullRun(['--reporter=dot', '--reporter=json', '--outputFile.json=/tmp/x.json']), true)
  for (const args of [['src/lib/cash.test.ts'], ['-t', 'name'], ['--changed'], ['--shard=1/2']]) assert.equal(isFullRun(args), false, args.join(' '))
})

test('a state file left untracked is named', () => {
  const root = mkdtempSync(join(tmpdir(), 'firstpassrx-untracked-'))
  try {
    execFileSync('git', ['init', '-q'], { cwd: root, env: withoutRepoEnv(process.env) })
    mkdirSync(join(root, 'src/data/formulary'), { recursive: true })
    writeFileSync(join(root, 'src/data/formulary/ZZ.json'), '{}')
    assert.deepEqual(untrackedStateFiles(root), ['src/data/formulary/ZZ.json'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

