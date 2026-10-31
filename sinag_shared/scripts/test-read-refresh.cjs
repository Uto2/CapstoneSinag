const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ts = require('../../sinag_student/node_modules/typescript');
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../useReadRefresh.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
let focus, listener, removed = 0;
const appState = { currentState: 'active', addEventListener(event, callback) {
  assert.equal(event, 'change'); listener = callback; return { remove() { removed++; } };
} };
const moduleValue = { exports: {} };
vm.runInNewContext(source, { module: moduleValue, exports: moduleValue.exports,
  require: name => name === 'react' ? { useCallback: callback => callback }
    : name === 'expo-router' ? { useFocusEffect: callback => { focus = callback; } } : { AppState: appState },
});
let runs = 0, canceled = 0;
moduleValue.exports.useReadRefresh(() => { runs++; return () => { canceled++; }; });
const blur = focus();
assert.equal(runs, 1);
listener('background'); assert.equal(canceled, 1, 'Backgrounding invalidates outstanding screen callbacks immediately');
listener('inactive'); assert.equal(canceled, 1);
listener('active'); assert.equal(runs, 2, 'Returning to the foreground refreshes once');
listener('active'); assert.equal(runs, 2, 'Duplicate active notifications do not restart requests');
blur(); assert.equal(canceled, 2); assert.equal(removed, 1);
appState.currentState = 'background';
moduleValue.exports.useReadRefresh(() => { runs++; return () => { canceled++; }; });
const closeHidden = focus(); assert.equal(runs, 2, 'A focused route does not fetch while the app is backgrounded');
listener('active'); assert.equal(runs, 3); closeHidden(); assert.equal(canceled, 3);
console.log('Screen lifecycle checks passed: blur/background cancellation, foreground refresh and duplicate-event suppression.');
