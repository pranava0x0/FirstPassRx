// CLAUDE.md and AGENTS.md are read on every request and by every agent.
// Lessons belong in docs/lessons/, so this fails when the two files grow.
import { statSync } from 'node:fs'

const LIMIT = 20 * 1024
const files = ['CLAUDE.md', 'AGENTS.md']
const sizes = files.map((f) => [f, statSync(new URL(`../${f}`, import.meta.url)).size])
const total = sizes.reduce((n, [, s]) => n + s, 0)
const detail = sizes.map(([f, s]) => `${f} ${s}`).join(', ')
if (total > LIMIT) {
  console.error(`instruction budget: ${total} bytes (${detail}) is over ${LIMIT}. Move lessons to docs/lessons/<topic>.md.`)
  process.exit(1)
}
console.log(`instruction budget: ${total} of ${LIMIT} bytes (${detail})`)
