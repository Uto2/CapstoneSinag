// Execute the production report projection and refresh hook with deterministic
// storage, network and focus controls. No real credentials or provider requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src/lib');
const storage = new Map(), loaded = new Map();
let scope, focus, poll, cursor = 0, calls = 0;
const slots = [];
let transport = async () => ({ data: sample() });
const mocks = {
  '@react-native-async-storage/async-storage': {
    getItem: async key => storage.get(key) ?? null,
    setItem: async (key, value) => { storage.set(key, value); },
  },
  './api': { get: async (url, config) => {
    assert.equal(url, '/quests/quest/results/'); assert.equal(config.params.attempt_id, 'run');
    calls++; return transport();
  } },
  '../context/AuthContext': { useAuth: () => ({ user: scope.sessionScope().owner ? { user_id: scope.sessionScope().owner } : null }) },
  'expo-router': { useFocusEffect: fn => { focus = fn; } },
  react: {
    useCallback: fn => fn,
    useState: initial => { const index = cursor++; if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }]; },
    useRef: initial => { const index = cursor++; if (!(index in slots)) slots[index] = { current: initial }; return slots[index]; },
  },
};
function load(name) {
  const filename = path.resolve(root, name + '.ts');
  if (loaded.has(filename)) return loaded.get(filename).exports;
  const mod = { exports: {} }; loaded.set(filename, mod);
  const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const localRequire = id => mocks[id] ?? (id.startsWith('.') ? load(path.relative(root, path.resolve(path.dirname(filename), id))) : require(id));
  new Function('require', 'module', 'exports', 'setInterval', 'clearInterval', source)(localRequire, mod, mod.exports,
    fn => { poll = fn; return 1; }, () => { poll = null; });
  return mod.exports;
}
function sample(extra = {}) {
  return { report_version: 'attempt-report-v1', attempt_id: 'run', quest_id: 'quest',
    confirmed_event_ids: [], skills: [], rewards: { earned_xp: 0 }, state: 'in_progress', ...extra };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
async function run() {
  scope = load('sessionScope');
  const queue = load('offlineSync'), reports = load('attemptReport');
  const hook = load('useAttemptReport').useAttemptReport;
  const render = () => { cursor = 0; return hook('quest', 'run'); };
  assert.equal(reports.formatAccuracy({ correct: 0, denominator: 0, value: null }), 'Not available');
  assert.equal(reports.formatAccuracy({ correct: 0, denominator: 2, value: 0 }), '0% (0/2)');
  assert.equal(reports.formatAccuracy({ correct: 1, denominator: 2, value: .5 }), '50% (1/2)');
  assert.throws(() => reports.validateAttemptReport(sample({ attempt_id: 'foreign' }), 'quest', 'run'));
  assert.throws(() => reports.validateAttemptReport(sample({ quest_id: 'foreign' }), 'quest', 'run'));
  assert.throws(() => reports.validateAttemptReport({}, 'quest', 'run'));
  scope.setSessionOwner('A');
  const event = { attempt_id: 'run', step_id: 'one', event_id: 'first', answer: 'private answer' };
  await queue.queueRequest('A', scope.sessionScope().epoch, 'post', '/bkt/interaction/', event);
  await queue.queueRequest('A', scope.sessionScope().epoch, 'post', '/bkt/interaction/', event);
  await queue.queueRequest('A', scope.sessionScope().epoch, 'post', '/bkt/interaction/', { ...event, event_id: 'other-run', attempt_id: 'other' });
  const projection = await queue.queuedAttemptEvents('run');
  assert.equal(projection.length, 2);
  assert.equal(JSON.stringify(projection).includes('private answer'), false);
  assert.equal(reports.pendingReportEvents(projection).pending.length, 1, 'Duplicate events do not inflate pending counts');
  assert.equal(reports.pendingReportEvents(projection, ['first']).pending.length, 0, 'Acknowledged events are not double counted while queue removal finishes');
  scope.setSessionOwner('B');
  assert.deepEqual(await queue.queuedAttemptEvents('run'), [], 'Another account cannot see A queue');
  scope.setSessionOwner('A');
  await queue.syncQueue({ request: async () => { const error = new Error('Rejected'); error.response = { status: 403 }; throw error; } }, 'A');
  const failed = reports.pendingReportEvents(await queue.queuedAttemptEvents('run'));
  assert.equal(failed.pending.length, 0); assert.equal(failed.needsAttention.length, 1);
  // Focus invokes the same refresh used by the screens.
  render(); let blur = focus(); await tick();
  let view = render();
  assert.equal(view.report.rewards.earned_xp, 0);
  assert.equal(view.queued.needsAttention.length, 1);
  transport = async () => { throw new Error('Offline'); };
  await view.reload(); view = render();
  assert.ok(view.error); assert.equal(view.report.rewards.earned_xp, 0, 'Failure retains labelled last confirmed data; it awards nothing');
  transport = async () => ({ data: sample({ state: 'finalized', confirmed_event_ids: ['first'], rewards: { earned_xp: 5 } }) });
  await view.reload(); view = render();
  assert.equal(view.queued.needsAttention.length, 0);
  assert.equal(view.report.rewards.earned_xp, 5, 'Only matching server results confirm XP after sync');
  const oldCalls = calls; poll(); await tick(); assert.equal(calls, oldCalls, 'Finalized reconciled reports stop polling');
  transport = async () => { const error = new Error('Withdrawn'); error.response = { status: 403, data: { detail: 'No longer released.' } }; throw error; };
  await view.reload(); view = render();
  assert.equal(view.report, null, 'Revoked access clears last confirmed report');
  assert.equal(view.error, 'No longer released.');
  let release;
  transport = () => new Promise(resolve => { release = resolve; });
  const refresh = view.reload(); await tick();
  await view.reload(); assert.ok(release, 'Refreshes serialize during a slow request');
  scope.setSessionOwner('B');
  release({ data: sample({ rewards: { earned_xp: 999 } }) }); await refresh;
  view = render(); assert.equal(view.report, null, 'Late result from A cannot appear for B');
  assert.equal(view.queued.pending.length + view.queued.needsAttention.length, 0);
  blur();
  // Reopening requests the original ID and reproduces its server result.
  scope.setSessionOwner('A'); transport = async () => ({ data: sample({ state: 'finalized', rewards: { earned_xp: 5 } }) });
  render(); blur = focus(); await tick();
  assert.equal(render().report.rewards.earned_xp, 5);
  blur();
  console.log('Phase 4 client checks passed: attempt identity, null/zero scores, pending/rejected separation, account isolation, refresh/reconciliation, revoked access and reopen.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
