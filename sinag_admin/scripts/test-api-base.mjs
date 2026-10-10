import assert from 'node:assert/strict';
import { adminApiBaseUrl } from '../src/apiBaseUrl.mjs';
assert.equal(adminApiBaseUrl(undefined, true), 'http://127.0.0.1:8000');
assert.equal(adminApiBaseUrl(undefined, false), '', 'Production uses same origin unless configured');
assert.equal(adminApiBaseUrl(' https://api.example.test/ ', false), 'https://api.example.test');
assert.equal(adminApiBaseUrl('http://192.168.1.20:8000', true), 'http://192.168.1.20:8000');
for (const endpoint of ['http://api.example.test', 'https://api.example.test/api/v1', 'https://user:password@api.example.test', 'https://api.example.test/?key=x', 'https://api.example.test/#x', 'file:///tmp']) {
  assert.throws(() => adminApiBaseUrl(endpoint, false));
}
console.log('Admin API configuration checks passed: development, HTTPS production, same origin and invalid endpoint rejection.');
