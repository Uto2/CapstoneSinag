const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const storage = new Map([['sinag_admin_token', 'test-access'], ['sinag_admin_refresh_token', 'session-one']]);
let request, success, failure;
const api = { interceptors: {
  request: { use: fn => { request = fn; } }, response: { use: (ok, bad) => { success = ok; failure = bad; } }
}};
const axios = { create: () => api };
const text = fs.readFileSync(path.resolve(__dirname, '../src/api.js'), 'utf8')
  .replace(/^import .*;\r?\n/gm, '').replace(/export default api;/, '').replace(/export /g, '');
vm.runInNewContext(text.replace(/import\.meta\.env\.VITE_API_URL/g, 'undefined').replace(/import\.meta\.env\.DEV/g, 'true'), { axios, adminApiBaseUrl: () => 'http://127.0.0.1:8000', jwtDecode: () => ({ exp: Date.now()/1000 + 3600 }), Date,
  localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
  window: { location: { replace: () => { throw new Error('Unexpected navigation'); } } } });
async function main() {
  const config = await request({ url: '/api/v1/admin/analytics/mastery/', headers: {} });
  assert.equal(success({ config, data: {students: []} }).data.students.length, 0);
  storage.set('sinag_admin_refresh_token', 'session-two');
  assert.throws(() => success({ config, data: {students: ['private old data']} }), /Session changed/);
  await assert.rejects(() => failure({ config, response: { status: 401 } }), /Session changed/);
  await assert.rejects(() => request(config), /Session changed/);
  const fresh = await request({ url: '/api/v1/admin/stats/', headers: {} });
  assert.equal(fresh._sessionRefresh, 'session-two');
  console.log('Phase 7 admin checks passed: late responses and retries cannot cross accounts.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
