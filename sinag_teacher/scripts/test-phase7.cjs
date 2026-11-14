const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const storage = new Map([['teacher_access_token', 'test-access'], ['teacher_refresh_token', 'session-one']]);
let request, success, failure;
const api = { interceptors: { request: { use: fn => { request = fn; } }, response: { use: (ok, bad) => { success = ok; failure = bad; } } } };
const axios = { create: () => api, post: async () => { throw new Error('Old request must not refresh or log out a new account'); } };
const secure = { getItemAsync: async key => storage.get(key) ?? null, setItemAsync: async (key, value) => storage.set(key, value), deleteItemAsync: async key => storage.delete(key) };
const source = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../src/lib/api.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const moduleValue = { exports: {} };
vm.runInNewContext(source, { exports: moduleValue.exports, module: moduleValue, process: { env: {} }, window: {},
  require: id => id === 'react-native' ? { Platform: { OS: 'android' } } : id === 'axios' ? { __esModule: true, default: axios } : id === 'expo-constants' ? { __esModule: true, default: { expoConfig: {} } } : id === './authStorage' ? secure : id === './serverReads' ? { teacherReads: { clear() {}, invalidate() {} }, setTeacherReadOwner() {} } : { apiBaseUrl: () => 'http://example.test/api/v1' } });
async function main() {
  const config = await request({ url: '/classes/one/analytics/', headers: {} });
  assert.equal((await success({ config, data: { students: [] } })).data.students.length, 0);
  storage.set('teacher_refresh_token', 'session-two');
  await assert.rejects(() => success({ config, data: { students: ['private old data'] } }), /Session changed/);
  await assert.rejects(() => failure({ config, response: { status: 401 } }), /Session changed/);
  await assert.rejects(() => request(config), /Session changed/);
  assert.equal(storage.get('teacher_refresh_token'), 'session-two');
  const fresh = await request({ url: '/classes/two/analytics/', headers: {} });
  assert.equal(fresh._sessionRefresh, 'session-two');
  axios.isAxiosError = e => !!e.response;
  const offline = new Error('Network unavailable');
  axios.post = async () => { throw offline; };
  await assert.rejects(() => failure({config: fresh, response: {status: 401}}), e => e === offline);
  assert.equal(storage.get('teacher_refresh_token'), 'session-two');
  const denied = Object.assign(new Error('Refresh expired'), {response: {status: 401}});
  axios.post = async () => { throw denied; };
  const afterReconnect = await request({url: '/auth/profile/', headers: {}});
  await assert.rejects(() => failure({config: afterReconnect, response: {status: 401}}), e => e === denied);
  assert.equal(storage.has('teacher_refresh_token'), false);
  console.log('Phase 7 teacher API checks passed: late responses and retries cannot cross accounts.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
