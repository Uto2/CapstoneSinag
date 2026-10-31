// Exercise the actual TanStack-backed read policy and each app's API adapter.
module.exports = async function run(appRequire, scriptDirectory) {
  const assert = require('node:assert/strict');
  const fs = require('node:fs'), path = require('node:path');
  const ts = appRequire('typescript');
  const { QueryClient, timeoutManager } = appRequire('@tanstack/react-query');
  // Cache garbage-collection timers must not keep this standalone Node check
  // alive after assertions finish. App timers retain their normal behavior.
  timeoutManager.setTimeoutProvider({
    setTimeout: (callback, delay) => { const timer = setTimeout(callback, delay); timer.unref(); return timer; },
    clearTimeout: timer => clearTimeout(timer),
    setInterval: (callback, delay) => { const timer = setInterval(callback, delay); timer.unref(); return timer; },
    clearInterval: timer => clearInterval(timer),
  });
  function compile(filename, dependencies) {
    const mod = { exports: {} };
    const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    // React Native defines window but has no browser location. Importing the
    // real API adapter in this environment must not crash at module load.
    new Function('require', 'module', 'exports', 'window', source)(dependencies, mod, mod.exports, {});
    return mod.exports;
  }
  const { SessionReads } = compile(path.join(__dirname, 'serverReads.ts'), appRequire);
  let owner = 'student-a:1', calls = 0;
  const client = new QueryClient();
  const reads = new SessionReads(client, () => owner);
  const transport = async () => ({ data: { call: ++calls }, status: 200, config: { headers: { Authorization: 'synthetic-token' } } });
  try {
    const both = await Promise.all([reads.get(transport, '/curriculum/'), reads.get(transport, '/curriculum/')]);
    assert.equal(calls, 1, 'Concurrent screens share one network request');
    assert.equal(both[0].data.call, both[1].data.call);
    await reads.get(transport, '/curriculum/'); assert.equal(calls, 1, 'Fresh return navigation reuses the result');
    assert.equal(reads.peek('/curriculum/').data.call, 1);
    assert.equal('config' in reads.peek('/curriculum/'), false, 'Authorization headers are not cached');
    await reads.get(transport, '/curriculum/', { force: true }); assert.equal(calls, 2, 'Pull to refresh fetches again');
    reads.invalidate();
    await reads.get(transport, '/curriculum/'); assert.equal(calls, 3, 'Confirmed writes invalidate reads');
    await reads.get(transport, '/curriculum/', { params: { class: 'one' } });
    await reads.get(transport, '/curriculum/', { params: { class: 'two' } });
    assert.equal(calls, 5, 'Different classes/filters use different keys');
    client.setQueryData([owner, '/curriculum/', null], { data: { call: 3 } }, { updatedAt: Date.now() - 60000 });
    await reads.get(transport, '/curriculum/'); assert.equal(calls, 6, 'Stale results revalidate');
    await assert.rejects(reads.get(async () => { throw { response: { status: 503 } }; }, '/curriculum/', { force: true }));
    assert.equal(reads.peek('/curriculum/').data.call, 6, 'Transient errors retain display data for an explicit stale/error state');
    await assert.rejects(reads.get(async () => { throw { response: { status: 403 } }; }, '/curriculum/', { force: true }));
    assert.equal(reads.peek('/curriculum/'), undefined, 'Denied access purges cached display data');

    let release;
    const obsolete = reads.get(() => new Promise(resolve => { release = resolve; }), '/late/').then(value => ({ value }), error => ({ error }));
    owner = 'student-b:2'; assert.equal(reads.peek('/late/'), undefined);
    owner = 'student-a:3'; await reads.get(transport, '/curriculum/');
    release({ data: 'old account data' });
    assert.ok((await obsolete).error, 'Account ABA rejects the old request');
    assert.equal(reads.peek('/late/'), undefined);

    let delayedRelease, writeCalls = 0;
    const concurrent = reads.get(() => ++writeCalls === 1 ? new Promise(resolve => { delayedRelease = resolve; }) : Promise.resolve({ data: 'updated' }), '/during-write/');
    reads.invalidate();
    delayedRelease({ data: 'before write' });
    assert.equal((await concurrent).data, 'updated', 'A mutation during a GET reissues that read once');
    assert.equal(writeCalls, 2);
    owner = null; assert.equal(reads.peek('/curriculum/'), undefined);
    await assert.rejects(reads.get(transport, '/curriculum/'), /Sign in/);

    // Caching can be bypassed for comparable baseline/device measurements.
    owner = 'student-a:4';
    const bypass = new SessionReads(client, () => owner, false, false);
    await bypass.get(transport, '/bypass/'); const previous = calls;
    await bypass.get(transport, '/bypass/'); assert.equal(calls, previous + 1);
    assert.equal(bypass.peek('/bypass/'), undefined);
    bypass.clear();

    // Load the production app adapter, using only synthetic storage/transport.
    const root = path.resolve(scriptDirectory, '../src/lib');
    const loaded = new Map(), storage = new Map();
    const secure = { getItemAsync: async key => storage.get(key) ?? null,
      setItemAsync: async (key, value) => storage.set(key, value), deleteItemAsync: async key => storage.delete(key) };
    let requestHandler, successHandler, failureHandler, networkCalls = 0;
    const disk = new Map();
    const apiClient = { interceptors: {
      request: { use: handler => { requestHandler = handler; } },
      response: { use: (handler, fail) => { successHandler = handler; failureHandler = fail; } },
    }, get: async (url, options) => {
      networkCalls += 1;
      const config = await requestHandler({ ...options, url, method: 'get', headers: {} });
      return successHandler({ data: { value: networkCalls }, status: 200, config });
    } };
    const mocks = {
      axios: { create: () => apiClient, isAxiosError: error => !!error.response }, 'expo-constants': { expoConfig: {} },
      'react-native': { Platform: { OS: 'android' } },
      'jwt-decode': { jwtDecode: value => JSON.parse(value) },
      '@react-native-async-storage/async-storage': { getItem: async key => disk.get(key) ?? null, setItem: async (key, value) => disk.set(key, value) },
    };
    function load(filename) {
      filename = path.resolve(filename.endsWith('.ts') ? filename : filename + '.ts');
      if (loaded.has(filename)) return loaded.get(filename);
      const result = compile(filename, id => {
        if (id === './authStorage') return secure;
        if (id === './offlineSync') return { queueRequest: async () => { throw new Error('Read tests must not enqueue submissions'); } };
        return mocks[id] ?? (id.startsWith('.') ? load(path.resolve(path.dirname(filename), id)) : appRequire(id));
      });
      loaded.set(filename, result); return result;
    }
    const teacher = root.includes('sinag_teacher');
    storage.set(teacher ? 'teacher_access_token' : 'access_token', JSON.stringify({ user_id: 'synthetic-user', exp: Date.now()/1000+3600 }));
    storage.set(teacher ? 'teacher_refresh_token' : 'refresh_token', 'synthetic-session');
    if (teacher) load(path.join(root, 'serverReads')).setTeacherReadOwner('synthetic-user:teacher:test');
    else load(path.join(root, 'sessionScope')).setSessionOwner('synthetic-user');
    const api = load(path.join(root, 'api'));
    const appReads = load(path.join(root, 'serverReads'))[teacher ? 'teacherReads' : 'studentReads'];
    try {
      await api.readGet('/classes/'); await api.readGet('/classes/'); assert.equal(networkCalls, 1);
      await successHandler({ data: {}, config: { method: 'patch', url: '/classes/one/', headers: {} } });
      await api.readGet('/classes/'); assert.equal(networkCalls, 2, 'Production mutation interceptor invalidates reads');
      if (!teacher) {
        const config = await requestHandler({ method: 'get', url: '/modules/module-one/student-summary/', headers: {} });
        disk.set('@sinag:synthetic-user:api:/classes/my-lesson-modules/', JSON.stringify({ modules: [{ id: 'module-one', title: 'Saved header' }] }));
        const fallback = await failureHandler({ config });
        assert.equal(fallback.offlineCache, true);
        assert.equal(fallback.data.id, 'module-one', 'Existing downloaded library supplies an offline module header');
        await assert.rejects(failureHandler({ config: { ...config, _requireOnline: true } }), 'Online-required reads cannot use that fallback');
        await assert.rejects(failureHandler({ config, response: { status: 403 } }), 'Denied access cannot fall back to downloaded data');
        await assert.rejects(failureHandler({ config, code: 'ERR_CANCELED' }), 'Canceled reads are not treated as offline successes');
      }
      if (teacher) load(path.join(root, 'serverReads')).setTeacherReadOwner('another-teacher:teacher:test');
      else load(path.join(root, 'sessionScope')).setSessionOwner('another-student');
      assert.equal(appReads.peek('/classes/'), undefined);
      if (teacher) await api.logoutTeacherSession();
      else await api.clearStoredSession();
      assert.equal(appReads.peek('/classes/'), undefined, 'Logout removes the session read cache');
    } finally { appReads.clear(); }
    console.log('Performance checks passed: deduplication, freshness, forced refresh, mutation races, denied access, account ABA, bypass and production API invalidation.');
  } finally { reads.clear(); client.clear(); }
};
