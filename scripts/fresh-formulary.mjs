// Import first in a script that reads src/data/formulary.json: after a pull or branch switch the file is
// stale until assembled, and reading it then answers from the old data without saying so. This assembles
// it, and throws when it holds unsaved edits or conflicts with the state files.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assemble, PARTS } from './formulary-files.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
// A test fixture that writes its own formulary.json has no state files.
if (existsSync(join(root, PARTS, 'meta.json'))) assemble(root)
