// Exercise the production TS modules with isolated storage/session/network mocks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src/lib');
const storage = new Map();
const secure = new Map();
const loaded = new Map();
let requestHandler, responseHandler, errorHandler;
let transport = async () => ({ data: {}, status: 200 });
const client = {
  interceptors: {
    request: { use(fn) { requestHandler = fn; } },
    response: { use(ok, fail) { responseHandler = ok; errorHandler = fail; } },
  },
  async request(config) {
    config = await requestHandler({ ...config, headers: { ...config.headers } });
    try { return await responseHandler({ ...(await transport(config)), config }); }
    catch (error) { error.config ??= config; return errorHandler(error); }
  },
};
const mocks = {
  'react-native': { Platform: { OS: 'ios' } },
  '@react-native-async-storage/async-storage': {
    getItem: async key => storage.get(key) ?? null,
    setItem: async (key, value) => { storage.set(key, value); },
  },
  'expo-secure-store': {
    getItemAsync: async key => secure.get(key) ?? null,
    setItemAsync: async (key, value) => secure.set(key, value),
    deleteItemAsync: async key => secure.delete(key),
  },
  'expo-constants': {},
  'jwt-decode': { jwtDecode: token => JSON.parse(token) },
  axios: { create: () => client, isAxiosError: () => false },
};
function load(name) {
  const filename = path.resolve(root, name + '.ts');
  if (loaded.has(filename)) return loaded.get(filename).exports;
  const mod = { exports: {} }; loaded.set(filename, mod);
  const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const localRequire = id => mocks[id] ?? (id.startsWith('.') ? load(path.relative(root, path.resolve(path.dirname(filename), id))) : require(id));
  new Function('require', 'module', 'exports', source)(localRequire, mod, mod.exports);
  return mod.exports;
}
const scope = load('sessionScope');
const queue = load('offlineSync');
const api = load('api');
const result = load('submissionResult').submissionResult;
const availability = load('availability');
assert.deepEqual(availability.feedbackAction('assessment', false, 'SECRET ANSWER'), {
  advance: true, message: 'Your response has been recorded. Review the answers after submitting the assessment.',
});
assert.equal(availability.feedbackAction('practice', false, '2').advance, false);
assert.doesNotMatch(availability.feedbackAction('practice', false, '2').message, /expected answer is 2/);
assert.match(availability.feedbackAction('practice', false, '2').message, /ask for a hint/);
assert.equal(availability.feedbackAction('assessment', true).advance, true);
assert.equal(availability.availabilityMessage({ available: false, detail: 'Term locked.', next_action: 'Ask your teacher.' }), 'Term locked. Ask your teacher.');
assert.equal(availability.apiErrorMessage({ response: { data: { detail: 'Not released.', next_action: 'Return tomorrow.' } } }, 'Fallback'), 'Not released. Return tomorrow.');
function signIn(user) {
  scope.setSessionOwner(user);
  secure.set('access_token', JSON.stringify({ user_id: user, exp: Date.now() / 1000 + 3600 }));
}
const pending = user => JSON.parse(storage.get(`@sinag:${user}:offline_queue`) ?? '[]');
async function run() {
  const events = load('submissionEvent');
  const issued = ['one-event', 'another-event'];
  const event = events.newSubmissionEvent(issued, new Date('2026-10-03T00:00:00Z'));
  assert.equal(event.event_id, 'one-event');
  assert.equal(event.occurred_at, '2026-10-03T00:00:00.000Z');
  assert.equal(events.newSubmissionEvent(issued).event_id, 'another-event');
  assert.throws(() => events.newSubmissionEvent(issued), 'No fabricated ID when pool is empty');
  const timing = load('questTiming');
  const deadline = timing.localQuestDeadline('2026-10-03T00:15:00Z', '2026-10-03T00:10:00Z', 1000);
  assert.equal(timing.remainingSeconds(deadline, 1000), 300, 'Resume uses server remaining time, not a fresh 15 minutes');
  assert.equal(timing.remainingSeconds(deadline, 121000), 180, 'Background elapsed time is included');
  assert.equal(timing.remainingSeconds(deadline, 999999), 0);
  assert.throws(() => timing.localQuestDeadline('invalid', 'invalid', 1000));
  assert.equal(result({ offline: true }), 'pending');
  assert.equal(result({ is_correct: true }), 'correct');
  assert.equal(result({ is_correct: false }), 'incorrect');
  assert.throws(() => result({}));
  signIn('A');
  transport = async () => { throw new Error('Network unavailable'); };
  const response = await client.request({ method: 'post', url: '/bkt/interaction/', data: { step_id: 'one', answer: '2', attempt_id: 'run-one' } });
  assert.equal(result(response.data), 'pending');
  assert.equal(pending('A').length, 1);
  assert.equal(pending('A')[0].data.attempt_id, 'run-one', 'Offline answers retain their original run');
  const oldEpoch = scope.sessionScope().epoch;
  await api.clearStoredSession();
  signIn('B');
  let sent = 0;
  transport = async () => { sent++; return { data: {} }; };
  await queue.syncQueue(client, 'A');
  await queue.syncQueue(client, 'B');
  assert.equal(sent, 0, 'Another account must not replay A');
  await assert.rejects(queue.queueRequest('A', oldEpoch, 'post', '/bkt/interaction/', {}));
  await assert.rejects(client.request({ method: 'post', url: '/bkt/interaction/', _sessionOwner: 'A', _sessionEpoch: oldEpoch }));
  storage.set('@api_cache_/items/one/', JSON.stringify({ private: 'legacy' }));
  storage.set(scope.cacheKey('A', '/items/one/'), JSON.stringify({ private: 'A' }));
  transport = async () => { throw new Error('Network unavailable'); };
  await assert.rejects(client.request({ method: 'get', url: '/items/one/' }), 'No B cache exists');
  storage.set(scope.cacheKey('B', '/items/one/'), JSON.stringify({ private: 'B' }));
  assert.equal((await client.request({ method: 'get', url: '/items/one/' })).data.private, 'B');
  transport = async () => { const error = new Error('Denied'); error.response = { status: 403 }; throw error; };
  await assert.rejects(client.request({ method: 'post', url: '/bkt/interaction/', data: {} }));
  assert.equal(pending('B').length, 0, 'A server denial must not be queued as offline');
  signIn('A');
  let first = true;
  transport = async config => {
    sent++;
    assert.equal(JSON.parse(config.headers.Authorization.slice(7)).user_id, 'A');
    if (first) { first = false; await queue.queueRequest('A', scope.sessionScope().epoch, 'post', '/bkt/interaction/', { answer: 'new' }); }
    return { data: {} };
  };
  await Promise.all([queue.syncQueue(client, 'A'), queue.syncQueue(client, 'A')]);
  assert.equal(pending('A').length, 1, 'Sync must preserve concurrent new work');
  transport = async () => { const error = new Error('Denied'); error.response = { status: 403 }; throw error; };
  await queue.syncQueue(client, 'A');
  assert.equal(pending('A').length, 1, 'Failed replay remains available for reconciliation');
  storage.delete('@sinag:A:offline_queue');
  const envelope = { ...event, attempt_id: 'attempt-A', step_id: 'step-A', answer: '2' };
  await queue.queueRequest('A', scope.sessionScope().epoch, 'post', '/bkt/interaction/', envelope);
  assert.equal((await queue.queuedAnswer('attempt-A', 'step-A')).event_id, event.event_id, 'Reopening reuses original event');
  signIn('B');
  assert.equal(await queue.queuedAnswer('attempt-A', 'step-A'), null, 'Pending answers belong to the active account');
  signIn('A');
  transport = async () => ({ data: {} });
  await queue.syncQueue(client, 'A');
  assert.equal(pending('A').length, 1, 'Missing grade cannot acknowledge an event');
  transport = async config => {
    assert.deepEqual(config.data, envelope, 'Replay preserves original event and occurrence time');
    return { data: { event_id: config.data.event_id, is_correct: true } };
  };
  await queue.syncQueue(client, 'A');
  assert.equal(pending('A').length, 0);
  await queue.queueRequest('A', scope.sessionScope().epoch, 'post', '/bkt/interaction/', envelope);
  await queue.queueRequest('A', scope.sessionScope().epoch, 'post', '/bkt/interaction/', { ...envelope, event_id: 'accepted-event', step_id: 'step-B' });
  transport = async config => {
    if (config.data.event_id === event.event_id) {
      const error = new Error('Rejected'); error.response = { status: 400 }; throw error;
    }
    return { data: { event_id: config.data.event_id, is_correct: false } };
  };
  await queue.syncQueue(client, 'A');
  assert.equal(pending('A').length, 1, 'Rejected entry does not block later valid events');
  assert.equal((await queue.queuedAnswer('attempt-A', 'step-A'))._queueErrorStatus, 400, 'Rejected is distinguishable from pending');
  transport = async () => { signIn('B'); return { data: { secret: 'A' } }; };
  await assert.rejects(client.request({ method: 'get', url: '/items/late/' }));
  assert.equal(storage.has(scope.cacheKey('B', '/items/late/')), false);
  console.log('Phase 0, 2 and 3 client checks passed: grading, pending/errors, account isolation, stable events, replay confirmation, rejection retention, resume, lock reasons and assessment/practice feedback.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
