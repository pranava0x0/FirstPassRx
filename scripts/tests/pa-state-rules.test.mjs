import assert from 'node:assert/strict';
import test from 'node:test';
import { build, FEDERAL, JURISDICTIONS, normalize, validateJurisdiction } from '../build-pa-state-rules.mjs';

const section = (over = {}) => ({ hasLaw: true, citation: 'X § 1', url: 'https://example.gov/x', quote: 'within 72 hours', verified: true, ...over });
const jurisdiction = (over = {}) => ({
  code: 'ZZ', name: 'Test',
  stepTherapy: section(), paDecision: section(), goldCard: section({ quote: null }),
  uniformPaForm: section({ quote: null }), epa: section({ quote: null }),
  regulator: { name: 'Dept' }, ...over,
});

test('a verified deadline without a quote is downgraded, not shown', () => {
  const j = normalize(jurisdiction({ paDecision: section({ quote: null }) }));
  assert.equal(j.paDecision.verified, false);
  assert.match(j.paDecision.downgraded, /quote/);
  assert.equal(j.stepTherapy.verified, true);
});

test('a verified "no law" finding needs no quote', () => {
  const j = normalize(jurisdiction({ stepTherapy: section({ hasLaw: false, quote: null }) }));
  assert.equal(j.stepTherapy.verified, true);
});

test('plain-http links fail unless the host is a known https upgrade', () => {
  const bad = jurisdiction({ epa: section({ url: 'http://example.gov/x' }) });
  assert.ok(validateJurisdiction(normalize(bad)).some((e) => /not https/.test(e)));
  const fl = normalize(jurisdiction({ epa: section({ url: 'http://www.leg.state.fl.us/statutes/x' }) }));
  assert.equal(fl.epa.url, 'https://www.leg.state.fl.us/statutes/x');
  assert.deepEqual(validateJurisdiction(fl), []);
});

test('a law without a citation fails', () => {
  const j = normalize(jurisdiction({ goldCard: section({ citation: null, verified: false }) }));
  assert.ok(validateJurisdiction(j).some((e) => /hasLaw without a citation/.test(e)));
});

test('the committed research covers every jurisdiction once and validates', () => {
  const { data, missing, errors } = build();
  assert.deepEqual(missing, []);
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.keys(data.states), JURISDICTIONS);
  for (const f of Object.values(FEDERAL)) assert.ok(f.citation && f.url.startsWith('https://') && f.quote);
});

test('every displayed deadline carries its own citation and quote', () => {
  const { data } = build();
  for (const j of Object.values(data.states)) {
    for (const key of ['stepTherapy', 'paDecision']) {
      const s = j[key];
      if (s.verified !== true || s.hasLaw === false) continue;
      assert.ok(s.citation && s.url && s.quote, `${j.code}.${key}`);
    }
  }
});
