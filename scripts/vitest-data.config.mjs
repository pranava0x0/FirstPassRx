// The config `npm run test:changed` gives vitest. Same tests and settings as `npm test`; only the way
// src/data JSON is loaded differs. Vite turns a JSON import into a JavaScript literal, which for the
// 55 MB formulary.json took about 8 s in every test file that reads it. JSON.parse takes under 1 s.
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, mergeConfig } from 'vite'
import base from '../vite.config.ts'

const data = resolve(fileURLToPath(new URL('../src/data/', import.meta.url))) + sep
const PREFIX = '\0parsed-json:'
// The suffix keeps Vite's own JSON plugin off the module.
const SUFFIX = '.js'

export const parsedJson = {
  name: 'parsed-json',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!source.endsWith('.json')) return
    const found = await this.resolve(source, importer, { ...options, skipSelf: true })
    if (found?.id.startsWith(data)) return PREFIX + found.id + SUFFIX
  },
  load(id) {
    if (!id.startsWith(PREFIX)) return
    const file = JSON.stringify(id.slice(PREFIX.length, -SUFFIX.length))
    return `import { readFileSync } from 'node:fs'\nexport default JSON.parse(readFileSync(${file}, 'utf8'))`
  },
}

export default mergeConfig(base, defineConfig({ plugins: [parsedJson] }))
