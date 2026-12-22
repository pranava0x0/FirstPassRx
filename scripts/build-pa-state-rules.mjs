// Build src/data/pa-state-rules.json: each jurisdiction's prior-authorization rules for
// prescription drugs under state-regulated (fully insured) plans, plus the federal clocks that
// apply to Medicaid, Marketplace and Medicare Part D plans.
//
//   node scripts/build-pa-state-rules.mjs            write the file
//   node scripts/build-pa-state-rules.mjs --check    fail if the committed file is stale or invalid
//   node scripts/build-pa-state-rules.mjs --live     re-open every verified URL and look for its quote
//
// Input: scripts/data/pa-law/*.json, the research files (one per group of jurisdictions), kept as
// written so a later pass can see what was read and where. A fact is shown to prescribers only when
// its entry is `verified` (the researcher read the statute or regulation on a primary source and
// recorded a verbatim quote). Everything else is kept for the next research pass, never displayed.
// State insurance law does not bind self-funded employer plans, Medicare or (usually) Medicaid:
// consumers of this file must say so wherever they cite a state rule.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IN_DIR = path.join(ROOT, 'scripts/data/pa-law');
const OUT = path.join(ROOT, 'src/data/pa-state-rules.json');

export const JURISDICTIONS = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS',
  'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC',
  'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
];

// Federal clocks. Each is the rule's own wording, checked by --live against the cited page.
export const FEDERAL = {
  medicaid: {
    label: 'Medicaid (fee-for-service and managed care)',
    standardDeadline: '24 hours',
    emergencySupply: 'at least a 72-hour supply in an emergency',
    citation: '42 U.S.C. § 1396r-8(d)(5)',
    url: 'https://www.law.cornell.edu/uscode/text/42/1396r-8',
    quote: 'provides response by telephone or other telecommunication device within 24 hours of a request for prior authorization',
  },
  marketplace: {
    label: 'Marketplace (ACA individual and small-group) plans: formulary exception requests',
    standardDeadline: '72 hours',
    urgentDeadline: '24 hours',
    // § 156.122(c) covers requests for "drugs not otherwise covered by the health plan", not every PA.
    exceptionOnly: true,
    citation: '45 CFR § 156.122(c)',
    url: 'https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-B/part-156/subpart-B/section-156.122',
    quote: 'no later than 72 hours following receipt of the request',
  },
  partD: {
    label: 'Medicare Part D coverage determinations',
    standardDeadline: '72 hours',
    urgentDeadline: '24 hours',
    // § 423.568(b): "no later than 72 hours after receipt of the physician's or other prescriber's supporting statement".
    startsNote: 'For an exception request, the clock starts when the plan receives the prescriber’s supporting statement.',
    citation: '42 CFR §§ 423.568(b), 423.572(a)',
    url: 'https://www.ecfr.gov/current/title-42/chapter-IV/subchapter-B/part-423/subpart-M/section-423.568',
    quote: 'no later than 72 hours after receipt of the request',
  },
};

const SECTION_KEYS = ['stepTherapy', 'paDecision', 'goldCard', 'uniformPaForm', 'epa'];

function clean(value) {
  if (typeof value === 'string') return value.replace(/\s+/g, ' ').trim() || null;
  if (Array.isArray(value)) return value.map(clean).filter((v) => v !== null);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = clean(v);
    return out;
  }
  return value ?? null;
}

// Two mechanical repairs, both visible in the output: a plain-http link to a host that serves the
// same page over https is upgraded, and an entry marked verified without the evidence the rule
// needs (a URL, a citation, a quote for a deadline) is downgraded with the reason recorded.
const HTTPS_HOSTS = new Set(['www.leg.state.fl.us', 'www.flrules.org']);
export function normalize(j) {
  for (const key of SECTION_KEYS) {
    const s = j[key];
    if (!s || typeof s !== 'object') continue;
    for (const f of ['url', 'formUrl']) {
      if (typeof s[f] === 'string' && s[f].startsWith('http://') && HTTPS_HOSTS.has(new URL(s[f]).host)) s[f] = s[f].replace(/^http:/, 'https:');
    }
    if (s.verified === true) {
      const lacks = [];
      if (!s.citation) lacks.push('citation');
      if (!s.url && !s.formUrl) lacks.push('url');
      if ((key === 'stepTherapy' || key === 'paDecision') && s.hasLaw !== false && !s.quote) lacks.push('quote');
      if (lacks.length) { s.verified = false; s.downgraded = `marked verified without ${lacks.join(', ')}`; }
    }
  }
  return j;
}

export function validateJurisdiction(j) {
  const errors = [];
  const at = (msg) => errors.push(`${j.code}: ${msg}`);
  for (const key of SECTION_KEYS) {
    const s = j[key];
    if (!s || typeof s !== 'object') { at(`${key} missing`); continue; }
    const urls = [s.url, s.formUrl].filter(Boolean);
    for (const u of urls) if (!/^https:\/\//.test(u)) at(`${key} url is not https: ${u}`);
    if (s.verified === true) {
      if (!s.citation) at(`${key} is verified but has no citation`);
      if (!urls.length) at(`${key} is verified but has no url`);
      if ((key === 'stepTherapy' || key === 'paDecision') && s.hasLaw !== false && !s.quote) at(`${key} is verified but has no quote`);
    }
    if (s.hasLaw === true && !s.citation && key !== 'epa') at(`${key} hasLaw without a citation`);
    if (typeof s.quote === 'string' && s.quote.split(/\s+/).length > 45) at(`${key} quote is longer than 45 words`);
  }
  if (!j.regulator?.name) at('regulator name missing');
  return errors;
}

export function build() {
  const files = fs.readdirSync(IN_DIR).filter((f) => f.endsWith('.json')).sort();
  const states = {};
  const captured = [];
  for (const f of files) {
    const group = JSON.parse(fs.readFileSync(path.join(IN_DIR, f), 'utf8'));
    captured.push(group.capturedAt);
    for (const raw of group.jurisdictions) {
      const j = normalize(clean(raw));
      if (states[j.code]) throw new Error(`${j.code} appears in more than one research file`);
      states[j.code] = j;
    }
  }
  const missing = JURISDICTIONS.filter((c) => !states[c]);
  const extra = Object.keys(states).filter((c) => !JURISDICTIONS.includes(c));
  const errors = Object.values(states).flatMap(validateJurisdiction);
  if (extra.length) errors.push(`unknown jurisdiction codes: ${extra.join(', ')}`);
  const ordered = Object.fromEntries(JURISDICTIONS.filter((c) => states[c]).map((c) => [c, states[c]]));
  return {
    data: {
      meta: {
        capturedAt: captured.sort().at(-1) ?? null,
        note: 'State rules bind state-regulated (fully insured) plans only, not self-funded employer plans or Medicare. Show a fact only when its entry is verified.',
        federal: FEDERAL,
      },
      states: ordered,
    },
    missing,
    errors,
  };
}

function summary(data) {
  const all = Object.values(data.states);
  const n = (f) => all.filter(f).length;
  return [
    `${all.length} jurisdictions`,
    `step-therapy law verified ${n((j) => j.stepTherapy?.hasLaw === true && j.stepTherapy.verified === true)}`,
    `no step-therapy law ${n((j) => j.stepTherapy?.hasLaw === false)}`,
    `PA deadline verified ${n((j) => j.paDecision?.verified === true && j.paDecision.standardDeadline)}`,
    `uniform form ${n((j) => j.uniformPaForm?.hasLaw === true)}`,
    `gold card ${n((j) => j.goldCard?.hasLaw === true)}`,
  ].join(' · ');
}

const norm = (s) => s.toLowerCase().replace(/&[a-z#0-9]+;/g, ' ').replace(/<[^>]*>/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

// Statutes and session laws are often PDFs. The bytes are untrusted downloads: each goes in its own
// cache folder and is read by an isolated Python (PyMuPDF from the user site-packages).
function pdfText(bytes) {
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  const dir = path.join(ROOT, 'data-gathering/pa-law-cache', sha.slice(0, 16));
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'doc.pdf');
  fs.writeFileSync(file, bytes);
  const py = "import sys,glob; sys.path.append(glob.glob(sys.argv[2]+'/Library/Python/*/lib/python/site-packages')[0]); import fitz; print(' '.join(p.get_text() for p in fitz.open(sys.argv[1])))";
  const res = spawnSync('python3', ['-I', '-c', py, file, os.homedir()], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (res.status !== 0) throw new Error('pdf-unreadable');
  return res.stdout;
}

async function live(data) {
  const targets = [];
  for (const [k, f] of Object.entries(data.meta.federal)) targets.push({ id: `federal.${k}`, url: f.url, quote: f.quote });
  for (const j of Object.values(data.states)) {
    for (const key of ['stepTherapy', 'paDecision']) {
      const s = j[key];
      if (s?.verified === true && s.url && s.quote) targets.push({ id: `${j.code}.${key}`, url: s.url, quote: s.quote });
    }
  }
  const counts = { ok: 0, blocked: 0, missing: 0 };
  const lastHit = new Map();
  for (const t of targets) {
    const host = new URL(t.url).host;
    const wait = 1800 - (Date.now() - (lastHit.get(host) ?? 0));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastHit.set(host, Date.now());
    let verdict = 'blocked';
    let detail = '';
    try {
      const res = await fetch(t.url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36' },
        signal: AbortSignal.timeout(30000),
      });
      const type = res.headers.get('content-type') ?? '';
      if (!res.ok) detail = `HTTP ${res.status}`;
      else if (!/html|text|json|xml|pdf/i.test(type)) detail = `not text (${type}); read it by hand`;
      else {
        const page = norm(/pdf/i.test(type) ? pdfText(Buffer.from(await res.arrayBuffer())) : await res.text());
        // The first eight words are enough to place the sentence; statutes get re-wrapped and renumbered.
        const probe = norm(t.quote).split(' ').slice(0, 8).join(' ');
        verdict = page.includes(probe) ? 'ok' : 'missing';
        if (verdict === 'missing') detail = 'page loads but the quote is not on it (client-rendered page, or the text changed)';
      }
    } catch (e) {
      detail = String(e.cause?.code ?? e.name ?? e);
    }
    counts[verdict] += 1;
    if (verdict !== 'ok') console.log(`${verdict.toUpperCase().padEnd(8)} ${t.id.padEnd(22)} ${detail} ${t.url}`);
  }
  console.log(`✓ ${counts.ok} quotes found · ✗ ${counts.missing} not on the page (review) · ${counts.blocked} blocked or unreadable (not evidence either way)`);
}

async function main() {
  const { data, missing, errors } = build();
  const text = JSON.stringify(data, null, 2) + '\n';
  for (const e of errors) console.error(`✗ ${e}`);
  if (missing.length) console.error(`✗ no research yet for: ${missing.join(', ')}`);
  if (process.argv.includes('--live')) return live(data);
  if (process.argv.includes('--check')) {
    const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (current !== text) { console.error('✗ src/data/pa-state-rules.json is stale: run node scripts/build-pa-state-rules.mjs'); process.exit(1); }
    if (errors.length || missing.length) process.exit(1);
    console.log(`✓ pa-state-rules current: ${summary(data)}`);
    return;
  }
  if (errors.length) process.exit(1);
  fs.writeFileSync(OUT, text);
  console.log(`Wrote src/data/pa-state-rules.json: ${summary(data)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
