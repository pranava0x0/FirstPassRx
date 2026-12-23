#!/usr/bin/env node
// Rename a newly merged state's Medicaid picks to the spelling and strength the reviewed label-sig
// table (scripts/data/label-sigs.json) keys on, so apply-label-sigs replaces the gatherer's sig.
//
//   node scripts/align-gather-picks.mjs --state=IN [--dry-run]
//
// Only touches <st>-medicaid records. Strength changes apply only to classes the PDL does not
// print ("Not a PDL class"), where the pick is our standard generic and not a document reading.
import { assemble, saveFormulary } from './formulary-files.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Align one state's Medicaid picks in place; returns one line per change. */
export function alignPicks(data, state) {
  const st = state.toLowerCase();
  const changed = [];
  for (const g of data.guides.filter((x) => x.id.startsWith(`${st}-`))) {
    for (const r of g.records.filter((x) => x.payerId === `${st}-medicaid` && !x.noCoveredAgent)) {
      const a = r.preferredAgent;
      const s = a.strength ?? '';
      const notPdl = /not a pdl class/i.test(r.tier ?? '');
      const before = `${a.inn} | ${s}`;
      if (/^clopidogrel\b/i.test(a.inn) && !/tablet/i.test(a.inn) && /^75\b/.test(s)) a.inn = 'Clopidogrel tablet';
      else if (/^risperidone \(long-acting inject/i.test(a.inn) && /^25\b/.test(s)) Object.assign(a, { inn: 'Risperidone (long-acting injection)', strength: '25 mg/2 mL' });
      else if (r.classId === 'oral-corticosteroid' && /^prednisone/i.test(a.inn) && notPdl && !/^10\b/.test(s)) a.strength = '10 mg';
      else if (r.classId === 'abx-penicillin' && /^amoxicillin( tablet| capsule)?$/i.test(a.inn) && notPdl && !/^500\b/.test(s)) Object.assign(a, { inn: 'Amoxicillin capsule', strength: '500 mg' });
      // Weight-loss drugs are a class Medicaid may exclude (42 U.S.C. 1396r-8(d)(2)), so a PDL that
      // does not print them proves nothing about coverage: same convention as the earlier states.
      if (/^aom-/.test(r.classId) && /^not a pdl class|coverage not stated/i.test(r.tier ?? '')) {
        r.tier = 'Not listed on PDL';
        r.noCoveredAgent = true;
        r.verification = 'partial';
        r.preferredRestriction = 'No weight-loss product in this class appears on this PDL. Federal law lets a state Medicaid program exclude weight-loss drugs (42 U.S.C. § 1396r-8(d)(2)), so coverage is not confirmed; check the state Medicaid formulary.';
        changed.push(`${g.id}/${r.classId}: unlisted weight-loss class marked coverage not confirmed`);
        continue;
      }
      if (r.classId === 'h2ra' && notPdl && /^famotidine\b/i.test(a.inn) && !/suspension|injection/i.test(a.inn) && !/^20\b/.test(a.strength ?? '')) a.strength = '20 mg';
      if (r.classId === 'stimulant-amph' && /amphetamine.*salt/i.test(a.inn) && !/immediate-release/i.test(a.inn) && !/\b(ER|XR|extended|capsule)\b/i.test(`${a.inn} ${a.brand ?? ''} ${a.strength ?? ''}`)) a.inn = 'Amphetamine/dextroamphetamine (mixed amphetamine salts, immediate-release tablet)';
      // A pick with a barrier carries it in preferredRestriction; listing the pick again as a PA item
      // fails the "no drug is both covered and a barrier" test.
      const sameName = (x) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const kept = (r.paRequired ?? []).filter((p) => sameName(p.drug) !== sameName(a.inn));
      if (kept.length !== (r.paRequired ?? []).length) {
        // Keep the barrier: if the pick carries no restriction of its own, the item's reason becomes it.
        const own = (r.paRequired ?? []).find((p) => sameName(p.drug) === sameName(a.inn));
        if (!r.preferredRestriction && own?.reason) r.preferredRestriction = own.reason;
        r.paRequired = kept;
        changed.push(`${g.id}/${r.classId}: pick removed from its own PA list`);
      }
      // "Not a PDL class; covered on the state formulary" is the convention for old generics a PDL
      // leaves out. A brand with no generic that the PDL does not print is not known to be covered.
      // HIV antiretrovirals stay: states keep them off the PDL and cover them.
      if (/^not a pdl class/i.test(r.tier ?? '') && a.genericAvailable === false && !/^hiv-/.test(r.classId)) {
        r.tier = 'Not listed on PDL';
        r.verification = 'partial';
        r.preferredRestriction = 'Not listed in this document; coverage is not confirmed. Confirm with the plan before prescribing.';
        changed.push(`${g.id}/${r.classId}: brand-only pick not on the PDL marked coverage not confirmed`);
      }
      // Tadalafil printed only as a pulmonary-hypertension product says nothing about the 5 mg BPH use,
      // which many Medicaid programs restrict.
      if (r.classId === 'bph-pde5' && /^not a pdl class/i.test(r.tier ?? '')) {
        r.tier = 'Not listed on PDL';
        r.verification = 'partial';
        r.preferredRestriction = 'Not listed for BPH in this document; coverage is not confirmed. Confirm with the plan before prescribing.';
        changed.push(`${g.id}/${r.classId}: BPH tadalafil not on the PDL marked coverage not confirmed`);
      }
      const after = `${a.inn} | ${a.strength ?? ''}`;
      if (after !== before) changed.push(`${g.id}/${r.classId}: ${before} -> ${after}`);
    }
  }
  return changed;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
  const state = arg('state');
  if (!state) {
    console.error('usage: node scripts/align-gather-picks.mjs --state=XX [--dry-run]');
    process.exit(2);
  }
  const dry = process.argv.includes('--dry-run');
  const file = fileURLToPath(new URL('../src/data/formulary.json', import.meta.url));
  assemble(fileURLToPath(new URL('../', import.meta.url)));
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const changed = alignPicks(data, state);
  console.log(`aligned ${changed.length} pick(s)`);
  for (const c of changed) console.log(`  ~ ${c}`);
  if (!dry && changed.length) saveFormulary(data, fileURLToPath(new URL('../', import.meta.url)));
}
