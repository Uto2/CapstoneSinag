// Real HTTP + production Axios/TanStack adapters. Native storage is an in-memory
// host substitute; this does not pretend to be a handset storage/render test.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { createRequire } = require('node:module'), { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '../..');
let stage = 'input';
async function run(input) {
  const endpoint = new URL(input.base_url);
  assert.equal(endpoint.hostname, '127.0.0.1', 'Only the disposable loopback test server is allowed');
  assert.equal(endpoint.pathname, '/api/v1');
  process.env.EXPO_PUBLIC_API_URL = input.base_url;
  const clients = [];
  function adapter(role) {
    const source = path.join(root, `sinag_${role}/src/lib`), appRequire = createRequire(path.join(source, 'api.ts'));
    const ts = appRequire('typescript'), native = new Map(), disk = new Map(), modules = new Map();
    const { timeoutManager } = appRequire('@tanstack/react-query');
    timeoutManager.setTimeoutProvider({ setTimeout: (fn, ms) => { const timer = setTimeout(fn, ms); timer.unref(); return timer; }, clearTimeout,
      setInterval: (fn, ms) => { const timer = setInterval(fn, ms); timer.unref(); return timer; }, clearInterval });
    const storage = { getItemAsync: async key => native.get(key) ?? null, setItemAsync: async (key, value) => { native.set(key, value); }, deleteItemAsync: async key => { native.delete(key); } };
    function load(file) {
      file = path.resolve(file.endsWith('.ts') ? file : file + '.ts');
      if (modules.has(file)) return modules.get(file).exports;
      const module = { exports: {} }; modules.set(file, module);
      const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true,
      } }).outputText;
      const mocks = { 'react-native': { Platform: { OS: 'android' } }, 'expo-constants': { expoConfig: {} }, './authStorage': storage,
        '@react-native-async-storage/async-storage': { getItem: async key => disk.get(key) ?? null, setItem: async (key, value) => { disk.set(key, value); } } };
      new Function('require', 'module', 'exports', 'window', code)(id => mocks[id] ??
        (id.startsWith('.') ? load(path.resolve(path.dirname(file), id)) : appRequire(id)), module, module.exports, {});
      return module.exports;
    }
    const api = load(path.join(source, 'api')), reads = load(path.join(source, 'serverReads'))[role === 'teacher' ? 'teacherReads' : 'studentReads'];
    const scope = role === 'teacher' ? load(path.join(source, 'serverReads')) : load(path.join(source, 'sessionScope'));
    const owner = id => role === 'teacher' ? scope.setTeacherReadOwner(id) : scope.setSessionOwner(id);
    const tokenKey = role === 'teacher' ? 'teacher_access_token' : 'access_token';
    const refreshKey = role === 'teacher' ? 'teacher_refresh_token' : 'refresh_token';
    clients.push(reads);
    const queue = role === 'student' ? load(path.join(source, 'offlineSync')) : null;
    return { api: api.default, read: api.readGet, reads, native, tokenKey, refreshKey, queue,
      offline() {
        const adapter = api.default.defaults.adapter;
        api.default.defaults.adapter = async config => { throw new (appRequire('axios').AxiosError)('Synthetic connection loss', 'ERR_NETWORK', config); };
        return () => { api.default.defaults.adapter = adapter; };
      },
      async login(key) {
        owner(null); native.clear();
        const { data } = await api.default.post('/auth/login/', { username: input.accounts[key].username, password: input.password });
        native.set(tokenKey, data.access); native.set(refreshKey, data.refresh); owner(input.accounts[key].id);
      },
      logout: role === 'teacher' ? api.logoutTeacherSession : api.logoutStoredSession,
    };
  }
  const teacher = adapter('teacher'), student = adapter('student');
  const denied = async (request, statuses) => { await assert.rejects(request, error => statuses.includes(error.response?.status)); };
  const curriculum = '/classes/my-lesson-modules/', homework = '/classes/my-modules/?summary=1';
  try {
    stage = 'teacher-sign-in'; await teacher.login('teacher');
    stage = 'student-sign-in'; await student.login('student');
    stage = 'student-first-read';
    assert.equal((await student.read(curriculum)).data.modules.length, 0);
    await teacher.read(`/classes/${input.class_id}/`);
    stage = 'teacher-publish-and-assign';
    await teacher.api.patch(`/modules/${input.module_id}/toggle-publish/`);
    assert.equal(teacher.reads.peek(`/classes/${input.class_id}/`).data.id, input.class_id);
    await teacher.api.post(`/classes/${input.class_id}/assign-quest/`, { quest_id: input.quest_id });
    // Another device's mutation is observed on explicit refresh; it does not
    // secretly invalidate a different app's still-fresh memory cache.
    assert.equal((await student.read(curriculum)).data.modules.length, 0);
    assert.equal((await student.read(curriculum, { force: true })).data.modules.length, 1);
    const assigned = (await student.read(homework)).data.modules.find(row => row.id === input.quest_id);
    assert.ok(assigned?.assignment_id);
    stage = 'start-answer-complete-reconcile';
    const run = (await student.api.post(`/quests/${input.quest_id}/start/`, { assignment_id: assigned.assignment_id, completion_item_id: input.item_id })).data;
    const event = { event_id: randomUUID(), occurred_at: new Date().toISOString(), step_id: input.step_id,
      attempt_id: run.attempt_id, assignment_id: assigned.assignment_id, completion_item_id: input.item_id, answer: '2' };
    stage = 'offline-pending-no-credit';
    const reconnect = student.offline();
    const pending = await student.queue.submitSavedAnswer(student.api, event);
    assert.equal(pending.data.offline, true);
    assert.equal((await student.queue.savedSubmissions()).entries.length, 1);
    const observations = async () => (await teacher.api.get(`/classes/${input.class_id}/analytics/`)).data.students.find(row => row.id === input.accounts.student.id).observation_count;
    assert.equal(await observations(), 0, 'Offline pending work has no server credit');
    reconnect();
    stage = 'queued-owner-account-switch';
    await student.logout(); await student.login('classmate');
    assert.equal((await student.queue.savedSubmissions()).entries.length, 0);
    await student.queue.syncQueue(student.api, input.accounts.student.id);
    assert.equal(await observations(), 0, 'A different account cannot replay the original owner queue');
    await student.logout(); await student.login('student');
    assert.equal((await student.queue.savedSubmissions()).entries.length, 1, 'Original owner retains unsynced work');
    stage = 'offline-reconnect-confirmation';
    await student.queue.syncQueue(student.api, input.accounts.student.id);
    assert.equal((await student.queue.savedSubmissions()).entries.length, 0, 'Only a matching server receipt clears the outbox');
    assert.equal(await observations(), 1);
    await student.api.post('/bkt/interaction/', event); // Exact transport replay.
    await student.api.post(`/quests/${input.quest_id}/finalize/`, { attempt_id: run.attempt_id });
    const report = (await student.read(`/quests/${input.quest_id}/results/`, { params: { attempt_id: run.attempt_id } })).data;
    assert.equal(report.first_response_accuracy.value, 1);
    assert.equal((await student.read(curriculum)).data.modules[0].completed_items, 1, 'Confirmed writes refresh cached progress');
    stage = 'teacher-results';
    const insights = (await teacher.api.get(`/classes/${input.class_id}/analytics/`)).data;
    const row = insights.students.find(row => row.id === input.accounts.student.id);
    assert.equal(row.homeworks_completed, 1);
    stage = 'expired-tokens';
    student.native.set(student.tokenKey, input.expired_access.student);
    await student.read(curriculum, { force: true });
    assert.notEqual(student.native.get(student.tokenKey), input.expired_access.student);
    teacher.native.set(teacher.tokenKey, input.expired_access.teacher);
    await teacher.api.get('/auth/profile/');
    assert.notEqual(teacher.native.get(teacher.tokenKey), input.expired_access.teacher);
    stage = 'revoked-access-with-warm-cache';
    await teacher.api.patch(`/classes/${input.class_id}/curriculum-terms/`, { term_number: 1, locked: true });
    await denied(student.api.post(`/quests/${input.quest_id}/start/`, { completion_item_id: input.item_id, assignment_id: assigned.assignment_id }), [403]);
    await denied(student.read(`/modules/${input.module_id}/student-summary/`, { force: true }), [403]);
    assert.equal(student.reads.peek(curriculum), undefined);
    await teacher.api.patch(`/classes/${input.class_id}/curriculum-terms/`, { term_number: 1, locked: false });
    stage = 'student-account-switch';
    await student.logout(); await student.login('classmate');
    assert.equal(student.reads.peek(curriculum), undefined);
    assert.equal((await student.read(curriculum)).data.modules[0].completed_items, 0);
    await denied(student.api.get(`/quests/${input.quest_id}/results/`, { params: { attempt_id: run.attempt_id } }), [403, 404]);
    await student.logout(); await student.login('outsider');
    assert.equal((await student.read(curriculum)).data.modules.length, 0);
    await denied(student.api.post(`/quests/${input.quest_id}/start/`, { completion_item_id: input.item_id }), [403, 404]);
    stage = 'teacher-account-switch';
    await teacher.logout(); await teacher.login('other_teacher');
    assert.equal(teacher.reads.peek(`/classes/${input.class_id}/`), undefined);
    await denied(teacher.api.get(`/classes/${input.class_id}/analytics/`), [403, 404]);
    stage = 'done'; console.log(JSON.stringify({ status: 'passed', checks: ['publish', 'assign', 'pending-no-credit', 'offline-reconnect', 'queue-owner-switch', 'grade', 'replay', 'complete', 'results', 'refresh', 'revocation', 'student-switch', 'teacher-switch'] }));
  } finally { clients.forEach(reads => reads.clear()); }
}
let input = ''; process.stdin.setEncoding('utf8'); process.stdin.on('data', chunk => { input += chunk; });
process.stdin.on('end', () => { run(JSON.parse(input)).catch(error => { console.log(JSON.stringify({ status: 'failed', stage,
  error_type: error.name, http_status: error.response?.status ?? null, code: error.code ?? null })); process.exitCode = 1; }); });
