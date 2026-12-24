#!/usr/bin/env node
// Downloads one state's ACA Marketplace (QHP) machine-readable formularies into
// data-gathering/qhp/<ST>/ (gitignored). It asks the server for each file's ETag or date first and
// downloads only what is new or changed. Changes no record. Issuers per state: scripts/data/qhp/states.json.
//
//   node scripts/fetch-qhp.mjs --state=TN --check   report only; exit 0 nothing to fetch, 3 something is
//   node scripts/fetch-qhp.mjs --state=TN           fetch what changed
//   --force                                         fetch every file again
//   --max-mb=600                                    refuse a file larger than this
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { decodeJson, fileVerdict, needsDownload, readDrugs } from './qhp-lib.mjs'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const UA = 'Mozilla/5.0 (compatible; data-fetch/1.0)'
const DELAY_MS = 1600

const flag = (n) => process.argv.includes(`--${n}`)
const arg = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3)

const lastRequest = new Map()
/** One request at a time per host, spaced out. Only hosts listed for the issuer are contacted. */
async function request(url, hosts, init = {}) {
  const { protocol, host } = new URL(url)
  if (!/^https?:$/.test(protocol) || !hosts.includes(host)) throw new Error(`${url}: host is not in scripts/data/qhp/states.json`)
  const wait = (lastRequest.get(host) ?? 0) + DELAY_MS - Date.now()
  if (wait > 0) await sleep(wait)
  lastRequest.set(host, Date.now())
  // A compressed HEAD reports the length of the gzip stream (20 bytes for an empty one), so ask for none.
  const headers = { 'User-Agent': UA, ...(init.method === 'HEAD' && { 'Accept-Encoding': 'identity' }) }
  return fetch(url, { ...init, headers, signal: AbortSignal.timeout(init.timeout ?? 60_000) })
}

async function head(url, hosts) {
  // Some hosts refuse HEAD by redirecting to a login page (fm.formularynavigator.com), so do not follow.
  const res = await request(url, hosts, { method: 'HEAD', redirect: 'manual' })
  if (res.status === 404 || res.status === 410) throw new Error(`${url} -> HTTP ${res.status}`)
  if (res.status !== 200) return { etag: null, lastModified: null, length: null }
  return { etag: res.headers.get('etag'), lastModified: res.headers.get('last-modified'), length: res.headers.get('content-length') }
}

/** Streams to <file>.part, checks it parses, then renames. A bad response never replaces a good copy. */
async function download(url, hosts, file, maxBytes) {
  const res = await request(url, hosts, { timeout: 900_000 })
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`)
  if (!hosts.includes(new URL(res.url).host)) throw new Error(`${url} redirected to ${res.url}, a host not listed for this issuer`)
  const part = `${file}.part`
  const out = createWriteStream(part)
  const sha = createHash('sha256')
  let bytes = 0
  try {
    for await (const chunk of res.body) {
      bytes += chunk.length
      if (bytes > maxBytes) throw new Error(`${url} is larger than ${maxBytes} bytes; raise --max-mb to fetch it`)
      sha.update(chunk)
      if (!out.write(chunk)) await once(out, 'drain')
    }
    out.end()
    await once(out, 'finish')
    await readDrugs(createReadStream(part))
  } catch (error) {
    out.destroy()
    rmSync(part, { force: true })
    throw new Error(`${url}: ${error.message}`, { cause: error })
  }
  renameSync(part, file)
  return { bytes, sha256: sha.digest('hex') }
}

async function main() {
  const config = JSON.parse(readFileSync(new URL('./data/qhp/states.json', import.meta.url), 'utf8'))
  const state = arg('state').toUpperCase()
  const issuers = config.states[state]
  if (!issuers) throw new Error(`--state must be one of ${Object.keys(config.states).join(', ')}`)
  const maxBytes = Number(arg('max-mb') || 600) * 1e6
  const dir = `${ROOT}data-gathering/qhp/${state}`
  const statePath = `${dir}/state.json`
  const saved = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : { files: {} }
  const save = () => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(`${statePath}.part`, JSON.stringify(saved, null, 2) + '\n')
    renameSync(`${statePath}.part`, statePath)
  }

  // CMS republishing its issuer list is when an index URL may have moved.
  const list = await head(config.indexList.url, ['data.healthcare.gov'])
  if (saved.indexList && list.etag !== saved.indexList.etag)
    console.log(`NOTE: CMS republished the issuer index list (${list.lastModified}). Re-check the index URLs in states.json.`)

  // Only the drug files are needed: each entry carries its plan id, and the id carries the state.
  const wanted = []
  for (const { indexUrl, hosts } of issuers) {
    const res = await request(indexUrl, hosts)
    if (!res.ok) throw new Error(`${indexUrl} -> HTTP ${res.status}`)
    const index = decodeJson(new Uint8Array(await res.arrayBuffer()))
    if (!Array.isArray(index.formulary_urls) || !index.formulary_urls.length) throw new Error(`${indexUrl}: no formulary_urls`)
    for (const url of index.formulary_urls) wanted.push({ url, hosts, indexUrl })
  }

  const pending = []
  for (const file of wanted) {
    const previous = saved.files[file.url]
    // A dead formulary URL throws here, before anything is downloaded.
    const now = await head(file.url, file.hosts)
    const onDisk = previous && existsSync(`${dir}/${previous.file}`) ? previous : undefined
    const verdict = flag('force') ? 'new' : fileVerdict(onDisk, now)
    console.log(`${verdict.padEnd(12)} ${now.length ?? '?'} bytes  ${file.url}`)
    if (needsDownload(verdict)) pending.push({ ...file, now })
  }

  if (flag('check')) {
    console.log(pending.length ? `${pending.length} of ${wanted.length} files to fetch.` : `Nothing to fetch (${wanted.length} files).`)
    process.exitCode = pending.length ? 3 : 0
    return
  }

  mkdirSync(dir, { recursive: true })
  saved.indexList = list
  for (const { url, hosts, indexUrl, now } of pending) {
    // The file name is ours: nothing the issuer sends becomes part of a path.
    const file = `drugs-${createHash('sha256').update(url).digest('hex').slice(0, 12)}.json`
    const got = await download(url, hosts, `${dir}/${file}`, maxBytes)
    saved.files[url] = { indexUrl, file, ...now, ...got, fetchedAt: new Date().toISOString() }
    save() // after each file, so an interrupted run resumes
    console.log(`fetched      ${got.bytes} bytes  ${url}`)
  }
  // Files an issuer no longer lists stay on disk but leave the state file, so the report ignores them.
  for (const url of Object.keys(saved.files)) if (!wanted.some((w) => w.url === url)) delete saved.files[url]
  saved.checkedAt = new Date().toISOString()
  save()
  console.log(pending.length ? `Fetched ${pending.length} files into data-gathering/qhp/${state}.` : `Unchanged: nothing downloaded (${wanted.length} files).`)
}

await main()
