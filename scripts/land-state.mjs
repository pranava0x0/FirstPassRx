// Land a gathered state: combine batch checkpoints, merge whole guides, apply reviewed label sigs,
// regenerate every derived file, record new unpriced names, then report audit and dose findings.
//
//   node scripts/land-state.mjs --state=IN --dir=data-gathering/in-all-2026-12-22 [--dry-run] [--derived-only] [--skip-audit]
//
// Expects the directory scaffold-state-gather.mjs wrote, with every <payer>-<batch>.json present for
// the Medicaid payer (the national payers are exported whole). Stops at the first failing step and
// leaves the tree as that step left it; merge-gather never writes a partial guide. Does not run
// `npm test` or commit: read the printed report first (new cash-gap names, unmatched sigs, audit
// counts), then test and commit.
import './fresh-formulary.mjs'
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function arg(name) {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return null;
  return hit.includes('=') ? hit.slice(name.length + 3) : true;
}

function run(label, cmd, args, { allowFail = false, tail = 6 } = {}) {
  const res = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const out = `${res.stdout || ''}${res.stderr || ''}`.trimEnd().split('\n');
  console.log(`\n== ${label}`);
  console.log(out.slice(-tail).join('\n'));
  if (res.status !== 0 && !allowFail) {
    console.error(`\n✗ ${label} failed (exit ${res.status}); stopping.`);
    process.exit(1);
  }
  return out;
}

/** A combined <payer>.json is stale when it is missing or older than one of its batch files. */
export function staleCheckpoint(dir, id) {
  const whole = path.join(dir, `${id}.json`);
  if (!fs.existsSync(whole)) return true;
  const built = fs.statSync(whole).mtimeMs;
  return fs.readdirSync(dir).some((f) => f.startsWith(`${id}-`) && f.endsWith('.json') && fs.statSync(path.join(dir, f)).mtimeMs > built);
}

/** A brand-over-generic record implies a generic exists: validate() rejects boglActive without it. */
export function markBoglGenerics(records) {
  const fixed = records.filter((r) => r.boglActive && r.preferredAgent && r.preferredAgent.genericAvailable !== true);
  for (const r of fixed) r.preferredAgent.genericAvailable = true;
  return fixed;
}

function main() {
  const state = String(arg('state') || '').toUpperCase();
  const dirArg = arg('dir');
  if (!/^[A-Z]{2}$/.test(state) || !dirArg || dirArg === true) {
    console.error('usage: node scripts/land-state.mjs --state=XX --dir=data-gathering/<xx>-all-<date> [--dry-run] [--derived-only] [--skip-audit]');
    process.exit(2);
  }
  const st = state.toLowerCase();
  const dir = path.resolve(ROOT, dirArg);
  const dry = Boolean(arg('dry-run'));
  // --derived-only: the merge already landed (a later step failed); redo steps 4-6 only.
  const derivedOnly = Boolean(arg('derived-only'));
  const payersFile = path.join(dir, `${st}-payers.json`);
  const roster = JSON.parse(fs.readFileSync(payersFile, 'utf8'));
  const taxonomy = JSON.parse(fs.readFileSync(path.join(dir, 'taxonomy.json'), 'utf8'));
  const topicIds = Object.keys(taxonomy.topics);

  let merged = 0;
  if (!derivedOnly) {
    // 1. Combine the gathered payer(s): any payer without a whole <payer>.json but with batch files,
    // and any whole file older than a batch file (a batch fixed after a failed merge).
    const toCombine = dry ? [] : roster.payers.map((p) => p.id).filter((id) => staleCheckpoint(dir, id));
    if (toCombine.length) run(`combine ${toCombine.join(', ')}`, 'python3', [path.join(dir, 'combine.py'), ...toCombine]);

    // 1b. A brand-over-generic record implies a generic exists: validate() rejects boglActive without it.
    for (const id of roster.payers.map((x) => x.id)) {
      const file = path.join(dir, `${id}.json`);
      if (!fs.existsSync(file)) continue;
      const ck = JSON.parse(fs.readFileSync(file, 'utf8'));
      const fixed = markBoglGenerics(ck.records ?? []);
      if (fixed.length && !dry) {
        fs.writeFileSync(file, `${JSON.stringify(ck, null, 2)}\n`);
        console.log(`  set genericAvailable on ${fixed.length} brand-over-generic record(s) in ${id}: ${fixed.map((r) => r.classId).join(', ')}`);
      }
    }

    // 2. Merge whole guides (count floor: every payer x class, or the topic is skipped).
    const mergeArgs = ['scripts/merge-gather.mjs', `--dir=${path.relative(ROOT, dir)}`, `--state=${state}`, `--payers-file=${path.relative(ROOT, payersFile)}`];
    if (dry) mergeArgs.push('--dry-run');
    const mergeOut = run('merge-gather', 'node', mergeArgs, { tail: 40 });
    merged = mergeOut.filter((l) => l.startsWith('merge ')).length;
    const skipped = mergeOut.filter((l) => /skip/i.test(l));
    if (dry) {
      console.log(`\n(dry run) ${merged} guides would merge; ${skipped.length} skipped line(s).`);
      process.exit(0);
    }
    // Guides already in the dataset are never overwritten, so a re-run merges only what is missing.
    const present = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/formulary.json'), 'utf8')).guides.map((g) => g.id));
    const absent = topicIds.filter((t) => !present.has(`${state.toLowerCase()}-${taxonomy.topics[t].slug ?? t}`));
    if (absent.length) {
      console.error(`\n✗ ${absent.length} of ${topicIds.length} topics did not merge (${absent.join(', ')}): a payer is missing records. Fix the checkpoints and re-run (existing guide ids are never overwritten).`);
      process.exit(1);
    }

    // 3. Reviewed label sigs (deterministic; unmatched picks keep the gatherer's sig and are listed).
    run('align picks to the sig table', 'node', ['scripts/align-gather-picks.mjs', `--state=${state}`], { tail: 8 });
    run('apply-label-sigs', 'node', ['scripts/apply-label-sigs.mjs', `--state=${state}`, `--topics=${topicIds.join(',')}`], { tail: 12 });
  }

  // 4. Derived files, in pretest order.
  run('data:split', 'node', ['scripts/split-formulary.mjs']);
  run('build:seo', 'node', ['scripts/build-seo.mjs']);
  run('medication catalog', 'node', ['scripts/check-medication-catalog.mjs']);
  // --skip-priorities: for a run while the priorities pipeline itself is being changed; rebuild before npm test.
  if (!arg('skip-priorities')) {
    run('priorities:build', 'node', ['scripts/build-priorities.mjs']);
    run('top-drugs', 'node', ['scripts/state-top-drugs.mjs', '--top=50']);
  }
  run('sources:build', 'node', ['scripts/source-registry.mjs', '--build']);

  // 5. Cash-gap ledger: list the names this state adds, then record them (exact names, reviewed in the diff).
  const gapsFile = path.join(ROOT, 'scripts/data/cash-gaps.json');
  const before = new Set(JSON.parse(fs.readFileSync(gapsFile, 'utf8')));
  run('cash gaps (update ledger)', 'node', ['scripts/validate-prices.mjs', '--update-gaps'], { tail: 3 });
  const after = JSON.parse(fs.readFileSync(gapsFile, 'utf8'));
  const added = after.filter((n) => !before.has(n));
  console.log(`\n== new unpriced names from ${state}: ${added.length}`);
  console.log(added.slice(0, 40).map((n) => `  + ${n}`).join('\n'));
  if (added.length > 40) console.log(`  ... and ${added.length - 40} more (git diff scripts/data/cash-gaps.json)`);

  // 6. Review lists (never gates): strengths that cannot deliver the starting dose, and the row audit.
  run('check-dose-strength', 'node', ['scripts/check-dose-strength.mjs', `--state=${state}`], { allowFail: true, tail: 14 });
  if (!arg('skip-audit')) {
    const auditDir = path.join(dir, 'audit');
    fs.mkdirSync(auditDir, { recursive: true });
    run('audit-cells', 'node', ['scripts/audit-cells.mjs', `--state=${state}`, `--out=${path.relative(ROOT, auditDir)}`], { allowFail: true, tail: 12 });
  }

  const head = execFileSync('git', ['status', '--short'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter((l) => l && !l.includes('generated/guides/')).length;
  console.log(`\n✓ ${state}: ${derivedOnly ? 'derived files rebuilt' : `${merged} guides merged`} · ${added.length} new unpriced names · ${head} changed files outside guide chunks · → npm test, npm run archive-sources -- --only=${st}-medicaid, then commit`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
