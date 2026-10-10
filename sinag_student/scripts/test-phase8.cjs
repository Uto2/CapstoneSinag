const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/homeLearning.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const output = { exports: {} };
vm.runInNewContext(compiled, { module: output, exports: output.exports });
const { homeLearning } = output.exports;
const moduleRow = { id: 'one', title: 'Unit', skill_name: 'Addition', is_locked: false, is_complete: false, total_items: 2, completed_items: 1 };
assert.equal(homeLearning([moduleRow], 'ready').module.id, 'one');
assert.match(homeLearning([moduleRow], 'ready').detail, /In Progress.*1\/2/);
assert.equal(homeLearning([{ ...moduleRow, is_complete: true, completed_items: 2 }], 'ready').module, null);
assert.equal(homeLearning([{ ...moduleRow, is_complete: true }], 'ready').title, 'All caught up!');
for (const changes of [{ is_locked: true }, { availability: { available: false } }, { total_items: 0 }]) {
  assert.equal(homeLearning([{ ...moduleRow, ...changes }], 'ready').module, null);
  assert.equal(homeLearning([{ ...moduleRow, ...changes }], 'ready').title, 'No module available yet');
}
assert.equal(homeLearning([], 'ready').title, 'No modules assigned yet');
assert.equal(homeLearning(undefined, 'loading').title, 'Loading your modules...');
assert.equal(homeLearning(undefined, 'error').title, 'Modules unavailable');
assert.equal(homeLearning([moduleRow], 'error').module, null, 'Old data cannot become a continuation after failure');
assert.equal(homeLearning([{ ...moduleRow, is_locked: true }, { ...moduleRow, id: 'two' }], 'ready').module.id, 'two');
console.log('Phase 8 client checks passed: completed, locked, empty, loading and failed Home continuation states.');
