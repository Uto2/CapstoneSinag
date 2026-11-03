// Checks draft fixture integrity and independent arithmetic, not a future engine.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const vectors = require('../../adaptive/bkt_vectors.json');
assert.ok(vectors.cases.length >= 40);
assert.equal(new Set(vectors.cases.map(x => x.id)).size, vectors.cases.length);
const counts = {};
for (const c of vectors.cases) {
  counts[c.category] = (counts[c.category] || 0) + 1;
  assert.ok(c.plan_section && c.status && c.input && c.expected);
  const i = c.input, e = c.expected;
  if (c.category === 'bkt_update') {
    const likelihoodKnown = i.correct ? 1-i.p_s : i.p_s;
    const likelihoodUnknown = i.correct ? i.p_g : 1-i.p_g;
    const posterior = i.prior*likelihoodKnown/(i.prior*likelihoodKnown+(1-i.prior)*likelihoodUnknown);
    assert.ok(Math.abs(e.p_l-(posterior+(1-posterior)*i.p_t)) <= e.absolute_tolerance);
  }
  if(c.category === 'mcq_floor') assert.ok(Math.abs(e.p_g_effective-Math.max(i.p_g_tier,Math.min(.5,1/i.distinct_nonblank_options)))<=e.absolute_tolerance);
  if(c.category === 'selection_seed') assert.equal(e.sha256_hex,crypto.createHash('sha256').update(i.attempt_id+String(i.served_count)).digest('hex'));
}
for(const category of ['bkt_update','mcq_floor','hint_policy','fast_track','demotion','promotion','selection_seed']) assert.ok(counts[category]);
console.log(JSON.stringify({cases:vectors.cases.length,counts,unresolved:vectors.cases.filter(c=>c.status==='needs_decision').map(c=>c.id),scope:'Fixture integrity, arithmetic and seed digests only; NOT Python/TS engine parity.'},null,2));
