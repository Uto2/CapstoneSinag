import assert from 'node:assert/strict';
import { healthFailure, serviceStatus, metric } from '../src/healthState.mjs';

assert.equal(healthFailure({ response: { status: 403 } }), 'restricted');
for (const error of [new Error('Disconnected'), { response: { status: 500 } }, { response: { status: 401 } }]) {
  assert.equal(healthFailure(error), 'error');
}
assert.equal(serviceStatus(null, 'bkt').status, 'unavailable');
assert.equal(serviceStatus({ status: 'healthy' }, 'bkt').status, 'unavailable', 'Legacy aggregate status cannot prove BKT health');
assert.equal(serviceStatus({ gemini_avg_latency_ms: 0 }, 'gemini').status, 'unavailable');
assert.equal(serviceStatus({ services: { bkt: { status: 'unexpected' } } }, 'bkt').status, 'unavailable');
assert.equal(serviceStatus({ services: { database: { status: 'online', detail: 'Query succeeded' } } }, 'database').status, 'online');
assert.equal(serviceStatus({ services: { gemini: { status: 'offline' } } }, 'gemini').status, 'offline');
for (const value of [undefined, null, NaN, Infinity, -1]) assert.equal(metric(value), 'Unavailable');
assert.equal(metric(0), '0', 'A measured zero is valid');
assert.equal(metric(120, ' ms'), '120 ms');
console.log('Health UI checks passed: forbidden/error states, verified service states, missing metrics and measured zero.');
