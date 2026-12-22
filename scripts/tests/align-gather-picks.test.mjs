import assert from 'node:assert/strict';
import test from 'node:test';
import { alignPicks } from '../align-gather-picks.mjs';

const rec = (classId, agent, over = {}) => ({ payerId: 'zz-medicaid', classId, tier: 'Preferred', preferredAgent: { inn: 'X', strength: '', ...agent }, paRequired: [], ...over });
const run = (...records) => {
  const data = { guides: [{ id: 'zz-test', records }] };
  const changed = alignPicks(data, 'ZZ');
  return { records: data.guides[0].records, changed };
};

test('a strength read from the PDL is left alone; only an off-list standard generic is aligned', () => {
  const { records, changed } = run(
    rec('h2ra', { inn: 'Famotidine tablet', strength: '40 mg' }),
    rec('h2ra', { inn: 'Famotidine tablet', strength: '40 mg' }, { tier: 'Not a PDL class; covered on the state Medicaid formulary' }),
  );
  assert.equal(records[0].preferredAgent.strength, '40 mg');
  assert.equal(records[1].preferredAgent.strength, '20 mg');
  assert.equal(changed.length, 1);
});

test('an extended-release amphetamine pick is never renamed immediate-release', () => {
  const ir = 'Amphetamine/dextroamphetamine (mixed amphetamine salts, immediate-release tablet)';
  const { records } = run(
    rec('stimulant-amph', { inn: 'Dextroamphetamine/amphetamine salts', brand: 'Adderall XR', strength: '10 mg capsule' }),
    rec('stimulant-amph', { inn: 'Mixed amphetamine salts', strength: '10 mg capsule' }),
    rec('stimulant-amph', { inn: 'Mixed amphetamine salts ER', strength: '10 mg' }),
    rec('stimulant-amph', { inn: 'Mixed amphetamine salts', strength: '10 mg tablet' }),
  );
  assert.deepEqual(records.slice(0, 3).map((r) => r.preferredAgent.inn), ['Dextroamphetamine/amphetamine salts', 'Mixed amphetamine salts', 'Mixed amphetamine salts ER']);
  assert.equal(records[3].preferredAgent.inn, ir);
});

test('removing a pick from its own PA list keeps the barrier on the pick', () => {
  const item = { drug: 'Zolpidem tablet', reason: 'Needs prior authorization after 15 doses a month (PDL p. 4)', outcome: 'pa' };
  const { records } = run(
    rec('z-drug', { inn: 'Zolpidem tablet', strength: '5 mg' }, { paRequired: [item, { drug: 'Eszopiclone', reason: 'r', outcome: 'pa' }] }),
    rec('z-drug', { inn: 'Zolpidem tablet', strength: '5 mg' }, { paRequired: [item], preferredRestriction: 'Quantity limit' }),
  );
  assert.equal(records[0].preferredRestriction, item.reason);
  assert.deepEqual(records[0].paRequired.map((p) => p.drug), ['Eszopiclone']);
  assert.equal(records[1].preferredRestriction, 'Quantity limit');
  assert.equal(records[1].paRequired.length, 0);
});

test('only the named state Medicaid records are touched', () => {
  const data = { guides: [{ id: 'zz-test', records: [rec('h2ra', { inn: 'Famotidine', strength: '40 mg' }, { payerId: 'uhc-zz', tier: 'Not a PDL class' })] }, { id: 'yy-test', records: [rec('h2ra', { inn: 'Famotidine', strength: '40 mg' }, { payerId: 'yy-medicaid', tier: 'Not a PDL class' })] }] };
  assert.deepEqual(alignPicks(data, 'ZZ'), []);
});
