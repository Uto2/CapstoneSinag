const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
function load(name, os, window) {
  const source = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../src/lib', name + '.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const nativeValues = new Map();
  const native = { getItemAsync: async key => nativeValues.get(key) ?? null,
    setItemAsync: async (key, value) => { nativeValues.set(key, value); },
    deleteItemAsync: async key => { nativeValues.delete(key); } };
  const module = { exports: {} };
  vm.runInNewContext(source, { module, exports: module.exports, URL, window,
    require: id => id === 'react-native' ? { Platform: { OS: os } } : native });
  return { ...module.exports, nativeValues };
}
const storage = () => { const values = new Map(); return { values, getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }; };
async function run() {
  const window = { sessionStorage: storage(), localStorage: storage() };
  const web = load('authStorage', 'web', window);
  await web.setItemAsync('access_token', 'test-token');
  await web.setItemAsync('refresh_token', 'test-refresh');
  assert.equal(await load('authStorage', 'web', window).getItemAsync('access_token'), 'test-token', 'A refresh preserves this tab session');
  assert.equal(window.localStorage.values.size, 0, 'Tokens are not a persistent remembered login');
  assert.equal(await load('authStorage', 'web', { sessionStorage: storage(), localStorage: window.localStorage }).getItemAsync('access_token'), null, 'Another tab has its own session');
  await web.setItemAsync('remembered_identifier', 'test-public-id');
  assert.equal(window.localStorage.values.size, 1);
  assert.equal(web.nativeValues.size, 0, 'Web never calls native secure store');
  await web.deleteItemAsync('access_token'); await web.deleteItemAsync('refresh_token');
  assert.equal(await web.getItemAsync('access_token'), null);
  const native = load('authStorage', 'ios');
  await native.setItemAsync('access_token', 'native-test');
  assert.equal(native.nativeValues.get('access_token'), 'native-test');
  await native.deleteItemAsync('access_token'); assert.equal(native.nativeValues.size, 0);
  const server = load('authStorage', 'web');
  assert.equal(await server.getItemAsync('access_token'), null);
  await assert.rejects(server.setItemAsync('access_token', 'test'), /unavailable/);
  const url = load('apiBaseUrl').apiBaseUrl;
  assert.equal(url(undefined, undefined, 'http://localhost:8081'), 'http://localhost:8000/api/v1');
  assert.equal(url(undefined, '192.168.1.9:8081'), 'http://192.168.1.9:8000/api/v1');
  assert.equal(url(undefined, undefined, 'http://[::1]:8081'), 'http://[::1]:8000/api/v1');
  assert.equal(url(' https://example.test/api/v1/ ', '192.168.1.9:8081'), 'https://example.test/api/v1');
  assert.equal(url(), 'http://10.0.2.2:8000/api/v1');
  console.log('Teacher auth storage checks passed: web tab sessions, logout, remembered identifier, native secure storage, SSR and API routing.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
