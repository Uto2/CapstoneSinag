const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/masteryPresentation.ts'), 'utf8');
const output = { exports: {} };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  { module: output, exports: output.exports });
const present = output.exports.masteryPresentation;
assert.equal(present(null, 'not_assessed').label, 'Not assessed');
assert.equal(present(0, 'learning').label, '0%');
assert.equal(present(.76, 'learning').percent, 80);
assert.equal(present(.88, 'learning').percent, 93);
assert.equal(present(.9499, 'learning').percent, 99);
assert.equal(present(.96, 'mastered').mastered, true);
assert.equal(present(.96, 'mastered').label, '100% — Mastered');
for (const probability of [.95, .99, 1]) {
  const pending = present(probability, 'learning');
  assert.equal(pending.mastered, false, 'Probability alone cannot bypass backend evidence requirements');
  assert.equal(pending.strengthLabel, 'Strong');
  assert.equal(pending.strengthPipCount, 3);
}
assert.equal(present(.94, 'mastered').mastered, false);
for (const value of [null, undefined, NaN, Infinity, -1, 2, '0.95']) {
  assert.equal(present(value, 'mastered').mastered, false);
  assert.equal(present(value, 'mastered').percent, null);
}
assert.equal(present(0).label, 'Mastery unavailable', 'Old cached zero is ambiguous');
assert.equal(present(.95).mastered, false, 'A legacy completion-derived estimate is not evidence');
console.log('Adaptive mastery presentation passed: unassessed, zero, legacy cache and invalid values.');
