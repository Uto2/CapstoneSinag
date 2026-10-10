// Execute production offline modules against durable mock storage, then reload
// their module state to model process restart. No real login/provider credentials.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const root = path.resolve(__dirname, '../src/lib');
const storage = new Map(), secure = new Map(); let modules = new Map(), diskFailure = false;
let requestHook, responseHook, errorHook, calls = 0;
let transport = async () => { throw new Error('Network down'); };
let refreshTransport = async () => { throw new Error('Refresh offline'); };
const client = config => client.request(config);
client.interceptors = { request: { use: fn => { requestHook = fn; } }, response: { use: (ok, bad) => { responseHook = ok; errorHook = bad; } } };
client.request = async config => {
  config = { ...config, headers: { ...config.headers } };
  try { config = await requestHook(config); return await responseHook({ ...(await transport(config)), config }); }
  catch (error) { error.config ??= config; return errorHook(error); }
};
client.post = (url, data, config = {}) => client.request({ ...config, method: 'post', url, data });
client.get = (url, config = {}) => client.request({ ...config, method: 'get', url });
const mocks = {
  '@react-native-async-storage/async-storage': { getItem: async key => storage.get(key) ?? null,
    setItem: async (key, value) => { if (diskFailure) throw new Error('Device storage full'); storage.set(key, value); } },
  'expo-secure-store': { getItemAsync: async key => secure.get(key) ?? null,
    setItemAsync: async (key, value) => secure.set(key, value), deleteItemAsync: async key => secure.delete(key) },
  'react-native': { Platform: { OS: 'ios' } }, 'expo-constants': {},
  'jwt-decode': { jwtDecode: token => JSON.parse(token) },
  axios: { create: () => client, isAxiosError: error => !!error.response, post: (...args) => refreshTransport(...args) },
};
function load(name) {
  const filename = path.resolve(root, name + '.ts');
  if (modules.has(filename)) return modules.get(filename).exports;
  const module = { exports: {} }; modules.set(filename, module);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 } }).outputText;
  const localRequire = id => mocks[id] ?? (id.startsWith('.') ? load(path.relative(root, path.resolve(path.dirname(filename), id))) : require(id));
  new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
  return module.exports;
}
let scope, learning, queue, api;
function restart(owner = 'A') {
  modules = new Map(); scope = load('sessionScope'); scope.setSessionOwner(owner);
  learning = load('offlineLearning'); queue = load('offlineSync'); api = load('api').default;
  secure.set('access_token', JSON.stringify({ user_id: owner, exp: Date.now() / 1000 + 3600 }));
  secure.set('refresh_token', `synthetic-${owner}`);
}
const context = { questId: 'quest', completionItemId: 'item', assignmentId: 'assignment' };
const detail = { id: 'quest', name: 'Downloaded addition', content_version: 'version', problems: [
  { id: 'p1', text: '1+1', diagram_type: 'svg', diagram_data: '<svg xmlns="http://www.w3.org/2000/svg"><rect width="2" height="2" /></svg>', steps: [{ id: 'step-1', instruction: 'Add', step_order: 1 }] },
  { id: 'p2', text: '2+2', steps: [{ id: 'step-2', instruction: 'Add', step_order: 1 }] },
] };
let issued = 0, mode = 'practice';
const fakeRun = () => ({ attempt_id: 'run', content_version: 'version', class_id: 'class', assignment_id: 'assignment',
  started_at: new Date().toISOString(), mode, state: 'in_progress', server_now: new Date().toISOString(),
  expires_at: mode === 'practice' ? null : new Date(Date.now() + 900000).toISOString(), submitted_step_ids: [],
  hints: [], event_ids: Array.from({ length: 64 }, () => `issued-${++issued}`) });
const connected = { get: async () => ({ data: structuredClone(detail) }), post: async () => ({ data: fakeRun() }) };
const disconnected = { get: async () => { throw new Error('Offline'); }, post: async () => { throw new Error('Offline'); } };
const outbox = () => JSON.parse(storage.get('@sinag:A:offline_queue') || '[]');
const tick = () => new Promise(resolve => setImmediate(resolve));
async function run() {
  restart();
  const prepared = await learning.prepareQuestDownload(connected, context);
  assert.equal(prepared.run.local_deadline, null);
  assert.match(prepared.quest.problems[0].diagram_data, /<rect/);
  const event1 = await learning.reserveQuestEvent(context, [], 'version');
  restart();
  const restored = await learning.loadQuestRun(disconnected, context);
  assert.equal(restored.offline, true); assert.equal(restored.run.attempt_id, 'run');
  const event2 = await learning.reserveQuestEvent(context, [], 'version');
  assert.notEqual(event1.event_id, event2.event_id, 'Restart cannot reuse a reserved ID');
  const payload1 = { ...event1, attempt_id: 'run', step_id: 'step-1', completion_item_id: 'item', answer: '2' };
  transport = async () => { calls++; assert.equal(outbox().length, 1, 'Outbox is durable before transport'); throw new Error('Connection lost'); };
  assert.equal((await queue.submitSavedAnswer(api, payload1)).data.offline, true);
  assert.equal(outbox()[0].data.content_version, 'version');
  assert.equal((await queue.submitSavedAnswer(api, payload1)).data.offline, true);
  assert.equal(outbox().length, 1, 'Ambiguous retries retain one stable event');
  restart('B');
  assert.deepEqual(await learning.learningDownloads(), []);
  assert.equal((await queue.savedSubmissions()).entries.length, 0);
  let sent = 0; await queue.syncQueue({ request: async () => { sent++; } }, 'A'); assert.equal(sent, 0);
  restart();
  let expiry = new Error('Token expired'); expiry.response = { status: 401 };
  await queue.syncQueue({ request: async () => { throw expiry; } }, 'A');
  assert.equal(outbox()[0].errorStatus, undefined, '401 pauses authentication, not permanent rejection');
  secure.set('access_token', JSON.stringify({ user_id: 'A', exp: 1 }));
  const payload2 = { ...event2, attempt_id: 'run', step_id: 'step-2', answer: '4' };
  const callsBeforeLaterAnswer = calls;
  assert.equal((await queue.submitSavedAnswer(api, payload2)).data.offline, true, 'Expired token refresh failure retains the answer');
  assert.equal(outbox().length, 2);
  assert.equal(calls, callsBeforeLaterAnswer, 'New direct answers cannot overtake the saved backlog');
  restart();
  let status = 503; transport = async () => { const error = new Error('Transient'); error.response = { status }; throw error; };
  await queue.syncQueue(api, 'A'); assert.equal(outbox().length, 2); assert.equal(outbox()[0].errorStatus, undefined);
  status = 429; await queue.syncQueue(api, 'A'); assert.equal(outbox()[0].errorStatus, undefined);
  status = 408; await queue.syncQueue(api, 'A'); assert.equal(outbox()[0].errorStatus, undefined);
  const before = outbox().map(row => row.data.event_id), ordered = [];
  transport = async config => { ordered.push(config.data.event_id); return { data: { event_id: config.data.event_id, is_correct: true, completion: { quest_complete: config.data.step_id === 'step-2' } } }; };
  await Promise.all([queue.syncQueue(api, 'A'), queue.syncQueue(api, 'A')]);
  assert.deepEqual(ordered, before, 'One worker replays persisted order'); assert.equal(outbox().length, 0);
  restart();
  const after = await learning.loadQuestRun(disconnected, context);
  assert.deepEqual(after.run.submitted_step_ids, ['step-1', 'step-2']); assert.equal(after.run.state, 'finalized');
  await queue.syncQueue(api, 'A'); assert.equal(ordered.length, 2, 'Repeated sync does not resubmit confirmed work');
  await learning.prepareQuestDownload(connected, context);
  const event3 = await learning.reserveQuestEvent(context, [], 'version');
  const payload3 = { ...payload1, ...event3 };
  const rejected = new Error('Withdrawn'); rejected.response = { status: 403 };
  transport = async () => { throw rejected; };
  await assert.rejects(queue.submitSavedAnswer(api, payload3));
  assert.equal((await queue.savedSubmissions()).entries[0].status, 'needs_attention');
  const rejectedCalls = calls; transport = async () => { calls++; throw rejected; };
  await queue.syncQueue(api, 'A'); assert.equal(calls, rejectedCalls, 'Permanent failures are not repeatedly retried');
  await assert.rejects(learning.loadQuestRun({ get: async () => { throw rejected; } }, context));
  await assert.rejects(learning.loadQuestRun(disconnected, context), /Access or content changed/);
  assert.equal(outbox().length, 1, 'Revocation keeps saved work');
  await learning.prepareQuestDownload(connected, context);
  await queue.retrySavedSubmission(outbox()[0].id);
  transport = async config => ({ data: { event_id: config.data.event_id, is_correct: false } });
  await queue.syncQueue(api, 'A'); assert.equal(outbox().length, 0);
  assert.deepEqual((await learning.savedQuest(context)).run.submitted_step_ids, [], 'Incorrect practice remains available for a graded retry');
  const event4 = await learning.reserveQuestEvent(context, [], 'version');
  transport = async () => ({ data: { event_id: 'wrong-event', is_correct: true } });
  assert.equal((await queue.submitSavedAnswer(api, { ...payload1, ...event4 })).data.offline, true);
  assert.equal(outbox().length, 1, 'Mismatched confirmation is never acknowledged');
  await learning.removeDownload(prepared.key); assert.equal(outbox().length, 1, 'Removing download retains pending work');
  await queue.discardSavedSubmission(outbox()[0].id); assert.equal(outbox().length, 0);
  await learning.prepareQuestDownload(connected, context);
  const gradingError = new Error('Invalid grading rule'); gradingError.response = { status: 500, data: { code: 'invalid_answer_pattern' } };
  transport = async () => { throw gradingError; };
  await assert.rejects(queue.submitSavedAnswer(api, { ...payload1, event_id: 'grading-error' }));
  assert.equal((await queue.savedSubmissions()).entries[0].status, 'needs_attention', 'Grading errors are distinct from pending connectivity');
  await queue.discardSavedSubmission(outbox()[0].id);
  diskFailure = true; const initialCalls = calls;
  await assert.rejects(queue.submitSavedAnswer(api, { ...payload1, event_id: 'cannot-save' }), /storage full/);
  assert.equal(calls, initialCalls, 'Storage failure sends no unsaved answer'); diskFailure = false;
  mode = 'assessment'; await learning.prepareQuestDownload(connected, context);
  const originalDeadline = (await learning.savedQuest(context)).run.local_deadline;
  restart(); const timed = await learning.loadQuestRun(disconnected, context);
  assert.equal(new Date(timed.run.expires_at).getTime(), originalDeadline, 'Offline restart keeps original deadline');
  const stored = JSON.parse(storage.get('@sinag:A:learning_downloads:v1')); stored[0].validUntil = 0;
  storage.set('@sinag:A:learning_downloads:v1', JSON.stringify(stored));
  await assert.rejects(learning.savedQuest(context), /seven days/);
  mode = 'practice'; await learning.prepareQuestDownload(connected, context);
  await assert.rejects(learning.loadQuestRun({ get: connected.get, post: async () => ({ data: { ...fakeRun(), content_version: 'changed' } }) }, context), /version/);
  await learning.prepareQuestDownload(connected, context);
  const originalFetch = global.fetch, originalReader = global.FileReader;
  global.fetch = async (_url, config) => {
    assert.equal(config.credentials, 'omit'); assert.equal(config.headers, undefined);
    return new Response(new Blob(['synthetic-image-bytes'], { type: 'image/png' }), { status: 200, headers: { 'content-type': 'image/png' } });
  };
  global.FileReader = class { readAsDataURL(blob) { blob.arrayBuffer().then(bytes => { this.result = 'data:'+blob.type+';base64,'+Buffer.from(bytes).toString('base64'); this.onload(); }).catch(() => this.onerror()); } };
  const externalMedia = structuredClone(detail); externalMedia.problems[0].diagram_type = 'image_url'; externalMedia.problems[0].diagram_data = 'https://example.test/diagram.png';
  await learning.prepareQuestDownload({ get: async () => ({ data: externalMedia }), post: connected.post }, context);
  restart(); assert.match((await learning.loadQuestRun(disconnected, context)).data.problems[0].diagram_data, /^data:image\/png;base64,/);
  global.fetch = originalFetch; global.FileReader = originalReader;
  await learning.prepareQuestDownload(connected, context);
  const mediaError = { ...structuredClone(detail), problems: [{ ...detail.problems[0], diagram_data: '<svg><image href="https://example.test/required.png" /></svg>' }] };
  await assert.rejects(learning.prepareQuestDownload({ get: async () => ({ data: mediaError }), post: connected.post }, context), /external resources/);
  assert.equal((await learning.learningDownloads()).length, 1, 'Failed media download does not replace a complete download');
  const oversized = { ...structuredClone(detail), name: 'x'.repeat(600000) };
  await assert.rejects(learning.prepareQuestDownload({ get: async () => ({ data: oversized }), post: connected.post }, context), /too large/);
  diskFailure = true;
  await assert.rejects(learning.loadQuestRun(connected, context), /storage full/, 'A storage error cannot silently fall back to an older run');
  diskFailure = false;
  const lessonApi = { get: async () => ({ data: { id: 'lesson', title: 'Reading', type: 'note', content: { text: '# Add groups' } } }) };
  await learning.prepareLessonDownload(lessonApi, 'lesson'); restart();
  await assert.rejects(learning.prepareLessonDownload({ get: async () => ({ data: { id: 'bad', type: 'note', content: { text: '![Required][diagram]\n[diagram]: https://example.test/image.png' } } }) }, 'bad'), /unsupported image references/);
  assert.equal((await learning.loadLesson(disconnected, 'lesson')).data.content.text, '# Add groups');
  const otherContext = { ...context, questId: 'another' };
  await learning.prepareQuestDownload(connected, otherContext);
  await assert.rejects(learning.prepareQuestDownload(connected, { ...context, questId: 'fourth' }), /three downloads/);
  let release; const slow = { get: () => new Promise(resolve => { release = resolve; }), post: connected.post };
  const pendingDownload = learning.prepareQuestDownload(slow, context); await tick();
  scope.setSessionOwner('B'); release({ data: structuredClone(detail) }); await assert.rejects(pendingDownload, /Session changed/);
  assert.deepEqual(await learning.learningDownloads(), []);
  restart();
  restart('storage-limit');
  const largeDetail = { ...structuredClone(detail), name: 'x'.repeat(170000) };
  const largeApi = { get: async () => ({ data: largeDetail }), post: connected.post };
  await learning.prepareQuestDownload(largeApi, context);
  await learning.prepareQuestDownload(largeApi, { ...context, questId: 'second' });
  await assert.rejects(learning.prepareQuestDownload(largeApi, { ...context, questId: 'third' }), /storage is full/);
  assert.equal((await learning.learningDownloads()).length, 2, 'Whole-key limits preserve existing downloads');
  restart();
  let syncCalls = 0, unblock;
  await assert.rejects(queue.submitSavedAnswer(api, { ...payload1, event_id: 'oversized-answer', answer: 'x'.repeat(260000) }), /Saved-answer storage is full/);
  assert.equal(outbox().length, 0);
  const legacyRows = Array.from({ length: 501 }, (_, i) => ({ id: `legacy-${i}`, ownerId: 'A', method: 'post', url: '/bkt/interaction/', timestamp: Date.now(), data: { ...payload1, event_id: `legacy-${i}` } }));
  storage.set('@sinag:A:offline_queue', JSON.stringify(legacyRows));
  let legacyCalls = 0;
  await queue.syncQueue({ request: async config => { if (++legacyCalls > 1) throw new Error('Interrupted drain'); return { data: { event_id: config.data.event_id, is_correct: true } }; } }, 'A');
  assert.equal(outbox().length, 500, 'Legacy oversized work can still drain');
  storage.set('@sinag:A:offline_queue', '[]');
  let emptySignals = 0; const stopEmptySignal = load('offlineSignals').subscribeOfflineChanges(() => { emptySignals++; });
  const emptyWorker = queue.syncQueue(api, 'A');
  assert.equal((await queue.savedSubmissions()).syncing, false, 'Empty background passes cannot leave Sync now disabled');
  await emptyWorker; stopEmptySignal();
  assert.equal(emptySignals, 0, 'An empty outbox must not repeatedly refresh finalized reports');
  const scheduler = load('syncScheduler').createSyncScheduler('A', () => { syncCalls++; return new Promise(resolve => { unblock = resolve; }); });
  const pass = scheduler.trigger(true); await scheduler.trigger(true); assert.equal(syncCalls, 1);
  unblock(); await pass; await scheduler.trigger(); assert.equal(syncCalls, 1, 'Periodic trigger respects retry spacing');
  scope.setSessionOwner('B'); await scheduler.trigger(true); assert.equal(syncCalls, 1, 'Scheduler stops for old session'); scheduler.stop();
  console.log('Phase 5 client checks passed: durable downloads/media limits, restart, event reservation, write-ahead outbox, ordered replay, token expiry, 4xx/5xx handling, account isolation, revoked/changed content, deadlines, storage failure, retry/discard and scheduler.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
