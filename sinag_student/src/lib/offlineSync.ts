import AsyncStorage from '@react-native-async-storage/async-storage';
import { AxiosInstance } from 'axios';
import { matchesSession, sessionScope } from './sessionScope';
import { recordOfflineConfirmation, recordOfflineConfirmations, invalidateOfflineRun } from './offlineLearning';
import { offlineChanged } from './offlineSignals';

type QueuedRequest = { id: string; ownerId: string; method: string; url: string; data: unknown; timestamp: number; errorStatus?: number; errorMessage?: string };
const writes = new Map<string, Promise<unknown>>();
const workers = new Map<string, Promise<void>>();
const syncingOwners = new Set<string>();
const key = (userId: string) => `@sinag:${userId}:offline_queue`;

// Anonymous legacy queues/caches are never replayed. Owned pending work is
// retained for the same account after logout; no cross-account migration.
async function updateQueue(userId: string, update: (queue: QueuedRequest[]) => QueuedRequest[]): Promise<QueuedRequest[]> {
  const previous = writes.get(userId) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(async () => {
    const raw = await AsyncStorage.getItem(key(userId));
    const queue: QueuedRequest[] = raw ? JSON.parse(raw) : [];
    const nextQueue = update(queue);
    const serialized = JSON.stringify(nextQueue);
    await AsyncStorage.setItem(key(userId), serialized);
    offlineChanged(userId, 'queue');
    return nextQueue;
  });
  writes.set(userId, next);
  try { return await next; } finally { if (writes.get(userId) === next) writes.delete(userId); }
}

export async function queueRequest(userId: string, sessionEpoch: number, method: string, url: string, data: unknown, deduplicate = false): Promise<QueuedRequest[]> {
  if (!matchesSession(userId, sessionEpoch)) throw new Error('Session changed; answer was not queued.');
  const item: QueuedRequest = { id: `${Date.now()}-${Math.random()}`, ownerId: userId, method, url, data, timestamp: Date.now() };
  const result = await updateQueue(userId, queue => {
    if (!matchesSession(userId, sessionEpoch)) throw new Error('Session changed; answer was not queued.');
    if (deduplicate && (data as any)?.event_id && queue.some(row => row.ownerId === userId && (row.data as any)?.event_id === (data as any).event_id)) return queue;
    const next = [...queue, item];
    // Bound admission, while allowing an older oversized queue to drain and
    // record rejections rather than trapping its already-saved work.
    if (next.length > 500 || JSON.stringify(next).length * 2 > 500000) throw new Error('Saved-answer storage is full. Synchronize or review saved work before answering again.');
    return next;
  });
  if (!matchesSession(userId, sessionEpoch)) throw new Error('Session changed. Saved work belongs to the previous account.');
  return result;
}

export async function queuedAnswer(attemptId: string, stepId: string): Promise<(Record<string, any> & { _queueErrorStatus?: number }) | null> {
  const scope = sessionScope();
  if (!scope.owner) return null;
  await writes.get(scope.owner);
  const raw = await AsyncStorage.getItem(key(scope.owner));
  if (!matchesSession(scope.owner, scope.epoch)) throw new Error('Session changed.');
  const queue: QueuedRequest[] = raw ? JSON.parse(raw) : [];
  const entry = queue.find(item => {
    const payload = item.data as any;
    return item.ownerId === scope.owner && item.url === '/bkt/interaction/' &&
      payload?.attempt_id === attemptId && payload?.step_id === stepId;
  });
  return entry ? { ...entry.data as Record<string, any>, _queueErrorStatus: entry.errorStatus } : null;
}

export type AttemptQueueEvent = { event_id: string; step_id: string; status: 'pending' | 'needs_attention'; saved_at: number; error_status?: number };

// Read-only projection: reports never replay, discard or expose raw saved answers.
export async function queuedAttemptEvents(attemptId: string): Promise<AttemptQueueEvent[]> {
  const scope = sessionScope();
  if (!scope.owner) return [];
  await writes.get(scope.owner);
  const raw = await AsyncStorage.getItem(key(scope.owner));
  if (!matchesSession(scope.owner, scope.epoch)) throw new Error('Session changed.');
  const queue: QueuedRequest[] = raw ? JSON.parse(raw) : [];
  return queue.filter(item => item.ownerId === scope.owner && item.url === '/bkt/interaction/' &&
    (item.data as any)?.attempt_id === attemptId).map(item => {
      const payload = item.data as any;
      return { event_id: payload.event_id || `local:${item.id}`, step_id: payload.step_id,
        status: item.errorStatus || !payload.event_id ? 'needs_attention' : 'pending',
        saved_at: item.timestamp, error_status: item.errorStatus };
    });
}

export async function syncQueue(api: AxiosInstance, userId: string) {
  if (workers.has(userId)) return workers.get(userId);
  const scope = sessionScope();
  if (!matchesSession(userId, scope.epoch)) return;
  let notified = false;
  const worker = (async () => {
    await writes.get(userId);
    const raw = await AsyncStorage.getItem(key(userId));
    const queue: QueuedRequest[] = raw ? JSON.parse(raw) : [];
    if (!queue.some(item => item.ownerId === userId && !item.errorStatus) || !matchesSession(userId, scope.epoch)) return;
    notified = true; syncingOwners.add(userId); offlineChanged(userId, 'sync');
    const envelopeUrl = '/adaptive/offline-attempts/';
    const blockedAttempts = new Set(queue.filter(x => x.url === envelopeUrl).map(x => (x.data as any)?.attempt_id));
    // Stable ordering within each group; unrelated interactions retain their order.
    const ordered = [...queue.filter(x => x.url === envelopeUrl), ...queue.filter(x => x.url !== envelopeUrl)];
    for (const item of ordered) {
      if (item.url === '/bkt/interaction/' && blockedAttempts.has((item.data as any)?.attempt_id)) continue;
      if (!matchesSession(userId, scope.epoch)) break;
      if (item.ownerId !== userId) continue;
      if (item.errorStatus) continue; // A permanent rejection needs an explicit retry/discard decision.
      try {
        const response = await api.request({
          method: item.method, url: item.url, data: item.data,
          _sessionOwner: userId, _sessionEpoch: scope.epoch,
          headers: { 'X-Offline-Sync': 'true' },
          timeout: 20000,
        });
        if (response.data?.offline) break;
        const payload = item.data as any;
        if (item.url === envelopeUrl) {
          if (response.data?.attempt_id !== payload?.attempt_id || response.data?.origin !== 'offline_started') throw new Error('Server did not confirm the offline attempt.');
          blockedAttempts.delete(payload.attempt_id);
        }
        if (item.url === '/bkt/interaction/' && payload?.event_id &&
            (response.data?.event_id !== payload.event_id || typeof response.data?.is_correct !== 'boolean')) {
          throw new Error('Server did not confirm this submission event.');
        }
        if (item.url === '/bkt/interaction/' && payload?.event_id) await recordOfflineConfirmation(userId, payload, response.data);
        await updateQueue(userId, current => current.filter(entry => entry.id !== item.id));
      } catch (error: any) {
        const status = error.response?.status;
        if (permanentRejection(error)) {
          await invalidateRejectedRun(userId, item.data, status, error.response?.data);
          await updateQueue(userId, current => current.map(entry => entry.id === item.id ? { ...entry, errorStatus: status,
            errorMessage: rejectionMessage(status, error.response?.data) } : entry));
          // Retain rejected work, but do not let it block unrelated new answers.
          continue;
        }
        break;
      }
    }
  })();
  workers.set(userId, worker);
  try { await worker; } finally { if (workers.get(userId) === worker) workers.delete(userId); if (notified) { syncingOwners.delete(userId); offlineChanged(userId, 'sync'); } }
}

function rejectionMessage(status: number, data: any) {
  const code = data?.code;
  if (code === 'invalid_answer_pattern') return 'This step cannot be graded. Ask your teacher to repair its answer rule.';
  if (code === 'attempt_expired') return 'Assessment deadline passed. Saved work is retained; ask your teacher.';
  if (status === 403 || status === 404) return 'Access, enrollment or publication changed. Reconnect and check with your teacher.';
  if (status === 409 || code === 'content_version_mismatch') return 'Saved content or event conflicts with the server. Ask your teacher to review this run.';
  return 'The server rejected this saved submission. Reopen the activity online or ask your teacher.';
}
function permanentRejection(error: any) {
  const status = error.response?.status;
  return (status >= 400 && status < 500 && ![401, 408, 429].includes(status)) || error.response?.data?.code === 'invalid_answer_pattern';
}
async function invalidateRejectedRun(owner: string, payload: any, status: number, data: any) {
  if (payload?.attempt_id && ([403, 404, 409].includes(status) || data?.code === 'attempt_expired' || /activity content changed/i.test(typeof data === 'string' ? data : data?.detail || ''))) {
    await invalidateOfflineRun(owner, payload.attempt_id, rejectionMessage(status, data));
  }
}
export async function savedSubmissions() {
  const scope = sessionScope(); if (!scope.owner) return { syncing: false, entries: [] };
  await writes.get(scope.owner);
  const raw = await AsyncStorage.getItem(key(scope.owner));
  if (!matchesSession(scope.owner, scope.epoch)) throw new Error('Session changed.');
  const rows: QueuedRequest[] = raw ? JSON.parse(raw) : [];
  return { syncing: syncingOwners.has(scope.owner), entries: rows.filter(row => row.ownerId === scope.owner).map(row => ({
    id: row.id, attemptId: (row.data as any)?.attempt_id, eventId: (row.data as any)?.event_id,
    stepId: (row.data as any)?.step_id, savedAt: row.timestamp,
    status: row.errorStatus || !(row.data as any)?.event_id ? 'needs_attention' as const : 'pending' as const,
    message: row.errorMessage || (row.errorStatus ? rejectionMessage(row.errorStatus, {}) : !(row.data as any)?.event_id ? 'Older saved work has no stable event ID. Ask your teacher before discarding.' : 'Saved on this device; awaiting server validation.'),
  })) };
}
export async function retrySavedSubmission(id: string) {
  const scope = sessionScope(); if (!scope.owner) throw new Error('Sign in first.');
  await updateQueue(scope.owner, rows => {
    if (!matchesSession(scope.owner!, scope.epoch)) throw new Error('Session changed.');
    return rows.map(row => row.id === id ? { ...row, errorStatus: undefined, errorMessage: undefined } : row);
  });
}
export async function discardSavedSubmission(id: string) {
  const scope = sessionScope(); if (!scope.owner) throw new Error('Sign in first.');
  if (workers.has(scope.owner)) throw new Error('Wait until synchronization finishes before discarding saved work.');
  await updateQueue(scope.owner, rows => {
    if (!matchesSession(scope.owner!, scope.epoch)) throw new Error('Session changed.');
    if (workers.has(scope.owner!)) throw new Error('Wait until synchronization finishes before discarding saved work.');
    return rows.filter(row => row.id !== id);
  });
}
// Write ahead of transport, including token refresh, so an interrupted request or
// process restart does not lose an ambiguous submission. A matching server receipt
// is required before the durable outbox can be acknowledged.
export async function submitSavedAnswer(api: AxiosInstance, payload: any) {
  const scope = sessionScope(); if (!scope.owner) throw new Error('Sign in first.');
  const saved = await queueRequest(scope.owner, scope.epoch, 'post', '/bkt/interaction/', payload, true);
  if (!matchesSession(scope.owner, scope.epoch)) throw new Error('Session changed. Saved work belongs to the previous account.');
  if (saved.some(row => row.ownerId === scope.owner && row.url === '/adaptive/offline-attempts/' && (row.data as any)?.attempt_id === payload.attempt_id)) return { data: { offline: true } };
  const first = saved.find(row => row.ownerId === scope.owner && !row.errorStatus);
  if (workers.has(scope.owner) || (first && (first.data as any)?.event_id !== payload.event_id)) {
    // The worker owns ordered replay. A later answer must not bypass its backlog.
    // Root's scheduler and report refresh reconcile this durable pending result.
    return { data: { offline: true } };
  }
  let releaseWorker: (() => void) | undefined;
  const directGuard = new Promise<void>(resolve => { releaseWorker = resolve; });
  workers.set(scope.owner, directGuard);
  try {
    const response = await api.post('/bkt/interaction/', payload, { _sessionOwner: scope.owner, _sessionEpoch: scope.epoch,
      headers: { 'X-Offline-Sync': 'true' }, timeout: 20000 });
    if (!matchesSession(scope.owner, scope.epoch)) throw new Error('Session changed.');
    await recordOfflineConfirmation(scope.owner, payload, response.data);
    await updateQueue(scope.owner, rows => rows.filter(row => (row.data as any)?.event_id !== payload.event_id));
    return response;
  } catch (error: any) {
    if (!matchesSession(scope.owner, scope.epoch)) throw new Error('Session changed. Saved work belongs to the previous account.');
    const status = error.response?.status;
    if (permanentRejection(error)) {
      await invalidateRejectedRun(scope.owner, payload, status, error.response?.data);
      await updateQueue(scope.owner, rows => rows.map(row => (row.data as any)?.event_id === payload.event_id ?
        { ...row, errorStatus: status, errorMessage: rejectionMessage(status, error.response?.data) } : row));
      throw error;
    }
    return { data: { offline: true } };
  } finally {
    releaseWorker?.();
    if (workers.get(scope.owner) === directGuard) workers.delete(scope.owner);
  }
}

export async function submitSavedBatch(
  api: AxiosInstance,
  attemptId: string,
  payloads: Record<string, any>[],
  opts?: { completionItemId?: string; contentVersion?: string },
) {
  if (!payloads.length) return { data: null, results: [] as any[] };
  if (payloads.length === 1) {
    const single = await submitSavedAnswer(api, payloads[0]);
    return { data: single.data, results: [single.data] };
  }
  const scope = sessionScope();
  if (!scope.owner) throw new Error('Sign in first.');
  const ownerId = scope.owner;
  const epoch = scope.epoch;

  const saved = await updateQueue(ownerId, queue => {
    if (!matchesSession(ownerId, epoch)) throw new Error('Session changed; answers were not queued.');
    const existingIds = new Set(
      queue.filter(row => row.ownerId === ownerId && (row.data as any)?.event_id).map(row => (row.data as any).event_id),
    );
    const additions: QueuedRequest[] = [];
    const now = Date.now();
    for (let i = 0; i < payloads.length; i++) {
      const p = payloads[i];
      if (p?.event_id && existingIds.has(p.event_id)) continue;
      if (p?.event_id) existingIds.add(p.event_id);
      additions.push({
        id: `${now}-${i}-${Math.random()}`,
        ownerId,
        method: 'post',
        url: '/bkt/interaction/',
        data: p,
        timestamp: now,
      });
    }
    const next = [...queue, ...additions];
    if (next.length > 500 || JSON.stringify(next).length * 2 > 500000) {
      throw new Error('Saved-answer storage is full. Synchronize or review saved work before answering again.');
    }
    return next;
  });

  if (!matchesSession(ownerId, epoch)) throw new Error('Session changed. Saved work belongs to the previous account.');
  if (saved.some(row => row.ownerId === ownerId && row.url === '/adaptive/offline-attempts/' && (row.data as any)?.attempt_id === attemptId)) {
    return { data: { offline: true }, results: [] as any[] };
  }
  const batchEventIds = new Set(payloads.map(p => p.event_id).filter(Boolean));
  const firstUnrelated = saved.find(
    row => row.ownerId === ownerId && !row.errorStatus && !batchEventIds.has((row.data as any)?.event_id),
  );
  if (workers.has(ownerId) || firstUnrelated) {
    return { data: { offline: true }, results: [] as any[] };
  }

  let releaseWorker: (() => void) | undefined;
  const directGuard = new Promise<void>(resolve => { releaseWorker = resolve; });
  workers.set(ownerId, directGuard);
  try {
    const response = await api.post(
      '/bkt/interactions/batch/',
      {
        attempt_id: attemptId,
        completion_item_id: opts?.completionItemId ?? payloads[0]?.completion_item_id,
        content_version: opts?.contentVersion ?? payloads[0]?.content_version,
        items: payloads.map(p => ({
          step_id: p.step_id,
          answer: p.answer,
          used_hint: Boolean(p.used_hint),
          hint_id: p.hint_id,
          event_id: p.event_id,
          occurred_at: p.occurred_at,
          content_version: p.content_version,
        })),
      },
      {
        _sessionOwner: ownerId,
        _sessionEpoch: epoch,
        headers: { 'X-Offline-Sync': 'true' },
        timeout: 30000,
      },
    );
    if (!matchesSession(ownerId, epoch)) throw new Error('Session changed.');
    const results: any[] = Array.isArray(response.data?.results) ? response.data.results : [];
    const finalResult = response.data?.final_result ?? results[results.length - 1] ?? response.data;
    const confirmationPairs: { payload: any; response: any }[] = [];
    for (let i = 0; i < payloads.length; i++) {
      if (results[i]) {
        confirmationPairs.push({ payload: payloads[i], response: results[i] });
      }
    }
    await recordOfflineConfirmations(ownerId, confirmationPairs);
    await updateQueue(ownerId, rows => rows.filter(row => !batchEventIds.has((row.data as any)?.event_id)));
    return { data: finalResult, results };
  } catch (error: any) {
    if (!matchesSession(ownerId, epoch)) throw new Error('Session changed. Saved work belongs to the previous account.');
    const status = error.response?.status;
    if (permanentRejection(error)) {
      const lastPayload = payloads[payloads.length - 1];
      await invalidateRejectedRun(ownerId, lastPayload, status, error.response?.data);
      await updateQueue(ownerId, rows =>
        rows.map(row =>
          batchEventIds.has((row.data as any)?.event_id)
            ? { ...row, errorStatus: status, errorMessage: rejectionMessage(status, error.response?.data) }
            : row,
        ),
      );
      throw error;
    }
    return { data: { offline: true }, results: [] as any[] };
  } finally {
    releaseWorker?.();
    if (workers.get(ownerId) === directGuard) workers.delete(ownerId);
  }
}
