const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.resolve(__dirname, '../../sinag_shared/insightContract.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const moduleOutput = { exports: {} };
vm.runInNewContext(compiled, { module: moduleOutput, exports: moduleOutput.exports });
const { accuracyText, probabilityText, comparisonText, InsightRequests } = moduleOutput.exports;

async function main() {
  assert.equal(accuracyText({ correct: 0, denominator: 0, value: null }), 'No evidence');
  assert.equal(accuracyText({ correct: 0, denominator: 2, value: 0 }), '0/2 (0%)');
  assert.equal(probabilityText(null), 'Not assessed'); assert.equal(probabilityText(0), '0.0%');
  assert.equal(comparisonText({ comparison_status: 'pending', independent_accuracy_change: null }), 'Follow-up pending');
  assert.equal(comparisonText({ comparison_status: 'insufficient_independent_evidence', independent_accuracy_change: null }), 'Insufficient independent evidence');
  assert.match(comparisonText({ comparison_status: 'recorded', independent_accuracy_change: 0,
    baseline_independent: {correct: 1, denominator: 2, value: .5}, followup_independent: {correct: 1, denominator: 2, value: .5} }), /0.0 percentage points; mastery is separate/);
  const guard = new InsightRequests(); guard.setScope('teacher-a:class-a:7D');
  let resolveOld, resolveCurrent, accepted = [], failures = [];
  const old = guard.load(() => new Promise(resolve => { resolveOld = resolve; }), value => accepted.push(value), error => failures.push(error));
  const exportIsCurrent = guard.capture();
  guard.setScope('teacher-b:class-b:7D'); guard.setScope('teacher-a:class-a:7D');
  assert.equal(exportIsCurrent(), false, 'Account ABA invalidates pending export');
  const current = guard.load(() => new Promise(resolve => { resolveCurrent = resolve; }), value => accepted.push(value), error => failures.push(error));
  resolveOld('old account data'); resolveCurrent('current data'); await Promise.all([old, current]);
  assert.deepEqual(accepted, ['current data']); assert.deepEqual(failures, []);
  let rejectOld;
  const obsolete = guard.load(() => new Promise((_, reject) => { rejectOld = reject; }), value => accepted.push(value), error => failures.push(error));
  guard.setScope('teacher-a:class-a:30D'); rejectOld(new Error('late failure')); await obsolete;
  assert.equal(failures.length, 0, 'Obsolete date failures do not replace current state');
  let resolveUnmount;
  const unmounted = guard.load(() => new Promise(resolve => { resolveUnmount = resolve; }), value => accepted.push(value), error => failures.push(error));
  guard.invalidate(); resolveUnmount('after unmount'); await unmounted;
  assert.deepEqual(accepted, ['current data']);
  await guard.load(() => Promise.reject(new Error('offline')), value => accepted.push(value), error => failures.push(error.message));
  assert.deepEqual(failures, ['offline']);
  for (const file of ['../../sinag_student/src/app/teacher/class/[classId].tsx', '../../sinag_teacher/src/app/class/[classId].tsx']) {
    assert.match(fs.readFileSync(path.resolve(__dirname, file), 'utf8'), /sinag_shared\/Teacher(Insights|ClassWorkspace)/);
  }
  console.log('Phase 7 client checks passed: shared contract, missing/zero evidence, comparison limits, account/date races, export isolation and unmount/failure states.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
