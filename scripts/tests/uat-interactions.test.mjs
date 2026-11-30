import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../uat-interactions.js', import.meta.url), 'utf8')

test('UAT frames use a fixed baseline, preserve storage and clean up failed tasks', async () => {
  const storage = new Map([['fprx:last-pick', 'original'], ['unrelated', 'keep']])
  const frames = []
  const window = {}
  const document = {
    baseURI: 'http://localhost:5187/FirstPassRx/?med=other',
    createElement: () => {
      const frame = { style: {}, removed: false, remove() { this.removed = true } }
      frame.contentWindow = { eval() {
        storage.set('fprx:last-pick', 'changed by app')
        frame.contentWindow.runUatTask = async id => {
          if (id === 'pa_draft') throw new Error('fixture task failure')
          return { total: 0 }
        }
      } }
      frames.push(frame)
      return frame
    },
    body: { appendChild: frame => frame.onload() },
  }
  runInNewContext(source, { window, document, URL, setTimeout, clearTimeout,
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } })
  const result = await window.runUatAll({ mobile: [375, 812] }, source)
  assert.equal(frames.length, 6)
  assert.ok(frames.every(frame => frame.removed))
  assert.ok(frames.every(frame => frame.src === 'http://localhost:5187/FirstPassRx/?guide=ma-inhalers&plan=masshealth&class=saba'))
  assert.match(result.mobile.pa_draft.error, /fixture task failure/)
  assert.equal(result.mobile.cash_price.total, 0, 'a failed task must not prevent later tasks')
  assert.equal(storage.get('fprx:last-pick'), 'original')
  assert.equal(storage.get('unrelated'), 'keep')
})

test('hidden targets and an absent second class fail instead of yielding a UAT pass', async () => {
  const window = { innerHeight: 812 }
  let now = 0
  const hidden = { isConnected: true, getClientRects: () => [{}], parentElement: null }
  runInNewContext(source, {
    window, Date: { now: () => (now += 1000) },
    setTimeout: callback => { callback(); return 1 },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '0' }),
    document: { querySelector: selector => selector === '[aria-busy=true]' ? null : hidden, querySelectorAll: () => [] },
  })
  assert.match((await window.runUatTask('default_preferred')).error, /timeout/)
  assert.match((await window.runUatTask('second_class')).error, /timeout/)
})

test('iframe load errors produce bounded failures and remove every frame', async () => {
  const frames = []
  const window = {}
  runInNewContext(source, { window, URL, setTimeout, clearTimeout,
    localStorage: { getItem: () => null, removeItem: () => {}, setItem: () => assert.fail('unexpected preference write') },
    document: {
      baseURI: 'http://localhost/FirstPassRx/',
      createElement: () => { const f = { style: {}, remove() { this.removed = true } }; frames.push(f); return f },
      body: { appendChild: frame => frame.onerror() },
    },
  })
  const result = await window.runUatAll({ mobile: [375, 812] }, source)
  assert.ok(frames.every(frame => frame.removed))
  assert.ok(Object.values(result.mobile).every(task => /iframe load failed/.test(task.error)))
})
