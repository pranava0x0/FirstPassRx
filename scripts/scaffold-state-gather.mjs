// Scaffold a gather directory for a NEW state: every topic (31 topics, 80 classes, 5 batches),
// one Medicaid document set read by agents, plus the national UnitedHealthcare commercial PDL and
// Humana Premier Rx PDP records exported from Kentucky (same documents in every state).
//
//   node scripts/scaffold-state-gather.mjs --state=IN --src=<dir with the downloaded documents> [--date=YYYY-MM-DD] [--no-national] [--dir=<out>]
//
// Inputs (committed, so a later session does not depend on a gitignored checkpoint dir):
//   scripts/data/gather/state-sources.json   per state: region, Medicaid payer metadata, documents + reader notes
//   scripts/data/gather/taxonomy*.json       the 80 classes in five batches
//   scripts/data/gather/{BRIEF,CHECK}.template.md
// Output: data-gathering/<st>-all-<date>/ with BRIEF.md, CHECK.md, taxonomy files, <st>-payers.json,
// src/ (copies of the documents), combine.py, and the exported national payer checkpoints.
// Next steps are printed at the end (agent tasks, then scripts/land-state.mjs).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GATHER = path.join(ROOT, 'scripts/data/gather');
export const BATCHES = ['old8', 'new4pc', 'A', 'B', 'common6'];
const NATIONAL_SOURCE_STATE = 'ky';

function arg(name, fallback = null) {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  return hit.includes('=') ? hit.slice(name.length + 3) : true;
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function fill(template, vars) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in vars)) throw new Error(`template variable ${k} has no value`);
    return vars[k];
  });
}

export function sourceSection(cfg, st) {
  const lines = [];
  const m = cfg.medicaid;
  lines.push(`payerId \`${m.id}\` — ${m.name}. ${cfg.medicaidNote}`);
  for (const doc of cfg.documents) {
    lines.push(`- DIR/src/${doc.file} (${doc.pages} pp). ${doc.notes}`);
  }
  lines.push('- references to use exactly (add only these):');
  for (const doc of cfg.documents) {
    const { file: _f, pages: _p, notes: _n, refId, ...ref } = doc;
    lines.push(`  ${JSON.stringify({ id: refId, ...ref })}`);
  }
  lines.push('');
  lines.push(
    `The national payers (uhc-${st}, humana-premier-rx-pdp) are already exported into DIR from checked records; do not gather them.`,
  );
  return lines.join('\n');
}

// The Kentucky records explain UnitedHealthcare's "E" code by saying Kentucky is not one of the
// three carve-out states (CT, NJ, NY). That reasoning holds for every state except those three, so
// the prose is retargeted; ids, source ids and URLs are left alone.
const UHC_E_CARVE_OUT = new Set(['CT', 'NJ', 'NY']);
const PROSE_KEYS = new Set(['verificationNote', 'reason', 'note', 'preferredRestriction', 'tier', 'boglNote', 'stepTherapy']);
export function retargetStateProse(file, state, region) {
  if (UHC_E_CARVE_OUT.has(state)) {
    throw new Error(`${state} is a UnitedHealthcare "E" carve-out state: remap E items to PA by hand (docs/daily-burndown.md) instead of exporting Kentucky's records`);
  }
  const data = readJson(file);
  let changed = 0;
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string' && PROSE_KEYS.has(k)) {
        const next = v.replace(/Kentucky/g, region).replace(/\bKY\b/g, state);
        if (next !== v) { node[k] = next; changed += 1; }
      } else walk(v);
    }
  };
  walk(data.records);
  if (JSON.stringify(data.records).includes('Kentucky')) throw new Error(`${file}: source-state prose survived retargeting`);
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  console.log(`  retargeted ${changed} prose field(s) to ${region}`);
}

function main() {
  const state = String(arg('state') || '').toUpperCase();
  const src = arg('src');
  const date = arg('date') || new Date().toISOString().slice(0, 10);
  const national = !arg('no-national');
  if (!/^[A-Z]{2}$/.test(state) || !src || src === true) {
    console.error('usage: node scripts/scaffold-state-gather.mjs --state=XX --src=<dir> [--date=YYYY-MM-DD] [--no-national]');
    process.exit(2);
  }
  const sources = readJson(path.join(GATHER, 'state-sources.json'));
  const cfg = sources[state];
  if (!cfg) throw new Error(`no entry for ${state} in scripts/data/gather/state-sources.json`);
  const st = state.toLowerCase();
  // --dir: scaffold somewhere else (tests); the default is the gitignored gather folder.
  const dir = arg('dir') ? path.resolve(arg('dir')) : path.join(ROOT, 'data-gathering', `${st}-all-${date}`);
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });

  for (const doc of cfg.documents) {
    const from = path.join(path.resolve(src), doc.file);
    if (!fs.existsSync(from)) throw new Error(`missing document ${from}`);
    fs.copyFileSync(from, path.join(dir, 'src', doc.file));
  }
  for (const f of ['taxonomy.json', ...BATCHES.map((b) => `taxonomy-${b}.json`)]) {
    fs.copyFileSync(path.join(GATHER, f), path.join(dir, f));
  }

  const vars = { REGION: cfg.region, TODAY: date, ROOT, DIR: dir, SOURCES: sourceSection(cfg, st) };
  fs.writeFileSync(path.join(dir, 'BRIEF.md'), fill(fs.readFileSync(path.join(GATHER, 'BRIEF.template.md'), 'utf8'), vars));
  fs.writeFileSync(path.join(dir, 'CHECK.md'), fill(fs.readFileSync(path.join(GATHER, 'CHECK.template.md'), 'utf8'), vars));

  // Payer roster: the state's Medicaid entry, then the national payers copied from Kentucky's guide.
  const ky = readJson(path.join(ROOT, `src/data/generated/guides/${NATIONAL_SOURCE_STATE}-inhalers.json`));
  const kyGuide = ky.guide || ky;
  const payers = [{ marketSegment: 'medicaid-ffs', sourceIds: [], ...cfg.medicaid }];
  const index = readJson(path.join(ROOT, 'src/data/generated/index.json'));
  const kyGuideIds = (index.guides || index).filter((g) => g.id.startsWith(`${NATIONAL_SOURCE_STATE}-`)).map((g) => g.id);
  if (national) {
    for (const [fromId, toId] of [[`uhc-${NATIONAL_SOURCE_STATE}`, `uhc-${st}`], ['humana-premier-rx-pdp', 'humana-premier-rx-pdp']]) {
      const p = kyGuide.payers.find((x) => x.id === fromId);
      if (!p) throw new Error(`payer ${fromId} not found in ${NATIONAL_SOURCE_STATE}-inhalers`);
      payers.push({ ...p, id: toId });
      const args = [
        path.join(ROOT, 'scripts/export-payer-checkpoint.mjs'),
        `--payer=${fromId}`,
        `--as=${toId}`,
        `--guides=${kyGuideIds.join(',')}`,
        `--out=${path.join(dir, `${toId}.json`)}`,
        `--note=${fromId.startsWith('uhc') ? 'same national UnitedHealthcare commercial PDL' : 'same national Humana Premier Rx PDP formulary'}`,
      ];
      args.push('--allow-state-text');
      process.stdout.write(execFileSync('node', args, { cwd: ROOT, encoding: 'utf8' }));
      retargetStateProse(path.join(dir, `${toId}.json`), state, cfg.region);
    }
  }
  fs.writeFileSync(path.join(dir, `${st}-payers.json`), JSON.stringify({ region: cfg.region, payers }, null, 2) + '\n');

  fs.writeFileSync(
    path.join(dir, 'combine.py'),
    `# Combine <payer>-{${BATCHES.join(',')}}.json into <payer>.json for merge-gather.
import json, sys, pathlib
d = pathlib.Path(__file__).parent
want = sorted(c['id'] for v in json.load(open(d / 'taxonomy.json'))['topics'].values() for c in v['classes'])
for payer in sys.argv[1:]:
    parts = [json.load(open(d / f'{payer}-{x}.json')) for x in ${JSON.stringify(BATCHES)}]
    refs = {r['id']: r for p in parts for r in p['references']}
    out = {'payerId': payer, 'references': list(refs.values()), 'records': [r for p in parts for r in p['records']]}
    ids = sorted(r['classId'] for r in out['records'])
    assert ids == want, (payer, len(ids), set(want) ^ set(ids))
    json.dump(out, open(d / f'{payer}.json', 'w'), indent=2)
    print(payer, len(out['records']), 'records,', len(refs), 'refs')
`,
  );

  const rel = path.relative(ROOT, dir);
  console.log(`\nScaffolded ${rel}`);
  console.log('Gather: one fast agent per batch, e.g. prompt:');
  for (const b of BATCHES) console.log(`  Read ${rel}/BRIEF.md and follow it. payerId=${cfg.medicaid.id} batch=${b}`);
  console.log(`Check: read ${rel}/CHECK.md; two reviewers (old8+new4pc, A+B+common6).`);
  console.log(`Land:  node scripts/land-state.mjs --state=${state} --dir=${rel}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
