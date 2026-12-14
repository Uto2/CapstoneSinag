import AsyncStorage from '@react-native-async-storage/async-storage';
import { matchesSession, sessionScope } from './sessionScope';
import { newSubmissionEvent } from './submissionEvent';
import { localQuestDeadline } from './questTiming';
import { offlineChanged } from './offlineSignals';
import {
  cachedCoreGrant,
  loadCoreRun,
  reserveCoreEvent,
  saveCoreCheckpoint,
} from './content/coreOffline';
import { resolveSource } from './content/sourceResolver';
import { consumePreloadedAdaptivePack, consumePreloadedStart } from './questPreload';

export type QuestContext = { questId: string; completionItemId?: string; assignmentId?: string; practice?: boolean };
export type LearningDownload = {
  key: string; owner: string; kind: 'quest' | 'lesson'; title: string; savedAt: number; validUntil: number;
  context?: QuestContext; lesson?: any; quest?: any; run?: any; invalidReason?: string;
};
const storageKey = (owner: string) => `@sinag:${owner}:learning_downloads:v1`;
const writes = new Map<string, Promise<unknown>>();
const MAX_DOWNLOADS = 3, MAX_BYTES = 1000000, STORE_BYTES = 1500000, LEASE_MS = 7 * 86400000;
const requireOwner = () => {
  const scope = sessionScope();
  if (!scope.owner) throw new Error('Sign in to access your downloads.');
  return scope as { owner: string; epoch: number };
};
function check(scope: { owner: string; epoch: number }) {
  if (!matchesSession(scope.owner, scope.epoch)) throw new Error('Session changed.');
}
async function read(owner: string): Promise<LearningDownload[]> {
  const raw = await AsyncStorage.getItem(storageKey(owner));
  const data = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(data) || data.some(row => row.owner !== owner)) throw new Error('Downloads could not be read safely.');
  return data;
}
async function update(owner: string, transform: (rows: LearningDownload[]) => LearningDownload[]) {
  const next = (writes.get(owner) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const rows = transform(await read(owner));
    for (const row of rows) {
      // Conservative UTF-16 bounds apply to both each download and the entire
      // array stored under one AsyncStorage key, including embedded media.
      if (JSON.stringify(row).length * 2 > MAX_BYTES) throw new Error('This activity is too large for device storage. Use it online.');
    }
    const serialized = JSON.stringify(rows);
    if (serialized.length * 2 > STORE_BYTES) throw new Error('Download storage is full. Remove an older download first; saved answers are retained.');
    await AsyncStorage.setItem(storageKey(owner), serialized);
    offlineChanged(owner, 'download');
  });
  writes.set(owner, next);
  try { await next; } finally { if (writes.get(owner) === next) writes.delete(owner); }
}
const questKey = (context: QuestContext) => JSON.stringify(['quest', context.questId, context.completionItemId || '', context.assignmentId || '', Boolean(context.practice)]);
function sameContext(row: LearningDownload, context: QuestContext) {
  return row.kind === 'quest' && row.context?.questId === context.questId &&
    (row.context.completionItemId || '') === (context.completionItemId || '') &&
    Boolean(row.context.practice) === Boolean(context.practice) &&
    (context.assignmentId ? row.run?.assignment_id === context.assignmentId || row.context.assignmentId === context.assignmentId : !row.context.assignmentId);
}
export function recoverableConnectionError(error: any) {
  return !error?.response || error.response.status >= 500 || [408, 429].includes(error.response.status);
}
export async function learningDownloads() {
  const scope = requireOwner(); await writes.get(scope.owner);
  const rows = await read(scope.owner); check(scope); return rows;
}
function usable(row?: LearningDownload) {
  if (!row) throw new Error('This activity has not been downloaded. Connect and prepare it for offline use.');
  if (row.invalidReason) throw new Error(row.invalidReason);
  if (row.validUntil <= Date.now()) throw new Error('This download needs an online refresh after seven days. Your saved answers are retained.');
  return row;
}
export async function savedQuest(context: QuestContext) {
  return usable((await learningDownloads()).find(row => sameContext(row, context)));
}
async function put(row: LearningDownload, scope: { owner: string; epoch: number }) {
  check(scope);
  await update(scope.owner, rows => {
    check(scope);
    const remaining = rows.filter(existing => existing.key !== row.key);
    if (remaining.length >= MAX_DOWNLOADS) throw new Error('Keep up to three downloads. Remove an older download first; saved answers are retained.');
    return [...remaining, row];
  });
  check(scope);
}
// External diagrams are embedded, not merely left in an evictable image cache.
// No login header/cookie is forwarded to a resource host. Failed/oversized media
// aborts preparation, so the UI never labels an incomplete download as ready.
async function embeddedImage(url: string): Promise<string> {
  if (url.startsWith('data:image/')) return url;
  if (!/^https?:\/\//i.test(url)) throw new Error('This diagram cannot be downloaded. Use the activity online.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, { credentials: 'omit', signal: controller.signal });
    if (!response.ok) throw new Error('A required diagram could not be downloaded.');
    const svgText = /image\/svg\+xml/i.test(response.headers.get('content-type') || '') ? await response.clone().text() : null;
    const blob = await response.blob();
    if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/i.test(blob.type) || blob.size > 150000) throw new Error('A diagram is unsupported or too large for offline use.');
    if (blob.type === 'image/svg+xml') {
      const svg = svgText ?? await blob.text();
      if (externalSvg(svg)) throw new Error('A diagram contains external resources. Use it online.');
    }
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader(); reader.onerror = () => reject(new Error('A diagram could not be stored.'));
      reader.onload = () => resolve(String(reader.result)); reader.readAsDataURL(blob);
    });
  } finally { clearTimeout(timer); }
}
function externalSvg(svg: string) {
  // Only local fragment references are self-contained; relative URLs also need
  // a network host and must not be called an offline-ready diagram.
  const refs = [...svg.matchAll(/(?:href\s*=\s*["']([^"']*)["']|url\(\s*([^)]+)\))/gi)];
  return /<script\b|@import\b|<!ENTITY\b/i.test(svg) || refs.some(match => !(match[1] ?? match[2]).trim().replace(/^["']|["']$/g, '').startsWith('#'));
}
async function downloadMedia(quest: any) {
  const copy = JSON.parse(JSON.stringify(quest));
  for (const problem of copy.problems || []) {
    if (problem.diagram_type === 'image_url' && problem.diagram_data) problem.diagram_data = await embeddedImage(problem.diagram_data);
    if (problem.diagram_type === 'svg' && externalSvg(problem.diagram_data || '')) throw new Error('A diagram contains external resources. Use this activity online.');
  }
  return copy;
}
function preparedRun(data: any) {
  if (!data?.attempt_id || !data.content_version || !data.class_id || !Array.isArray(data.event_ids)) throw new Error('The server did not provide a complete offline run. Update the backend and retry.');
  // Runtime countdown uses a monotonic clock; persisted deadlines must use an
  // epoch clock so closing/restarting the process cannot restart the timer.
  return { ...data, server_clock_offset: Date.parse(data.server_now) - Date.now(),
    local_deadline: data.mode === 'practice' ? null : localQuestDeadline(data.expires_at, data.server_now, Date.now()) };
}
export async function prepareQuestDownload(api: any, context: QuestContext) {
  const scope = requireOwner();
  const { data } = await api.get(`/quests/${context.questId}/`, { params: { assignment_id: context.assignmentId, completion_item_id: context.completionItemId }, timeout: 15000 });
  check(scope);
  if (data.delivery_mode === 'adaptive') {
    const adaptive = await loadAdaptiveRun(api, context);
    check(scope);
    // Teacher packs persist in downloads; Core Pool persists its separate run/checkpoint.
    return (await learningDownloads()).find(row => sameContext(row, context)) ?? { key: questKey(context), owner: scope.owner, kind: 'quest' as const, title: data.name, savedAt: Date.now(), validUntil: Date.now() + LEASE_MS, context, quest: { content_version: adaptive.run.content_version, adaptive_pack: adaptive.pack }, run: adaptive.run };
  }
  if (!data.content_version || !data.problems?.length || data.problems.some((problem: any) => !problem.steps?.length)) throw new Error('This activity has no complete downloadable content.');
  const quest = await downloadMedia(data); check(scope);
  // This explicit action starts/resumes the authorized server run. The UI explains
  // that preparing a timed assessment starts its timer now; practice is untimed.
  const response = await api.post(`/quests/${context.questId}/start/`, { completion_item_id: context.completionItemId, assignment_id: context.assignmentId }, { timeout: 15000 });
  const run = preparedRun(response.data);
  if (run.adaptive) {
    const adaptive = await loadAdaptiveRun(api, context);
    return (await learningDownloads()).find(row => sameContext(row, context)) ?? { key: questKey(context), owner: scope.owner, kind: 'quest', title: data.name, savedAt: Date.now(), validUntil: Date.now() + LEASE_MS, context, quest: { content_version: adaptive.run.content_version, adaptive_pack: adaptive.pack }, run: adaptive.run };
  }
  if (run.content_version !== data.content_version) throw new Error('The activity changed during download. Refresh it online.');
  if (run.expired || run.state !== 'in_progress') throw new Error('This run cannot accept offline answers. Ask your teacher to review it.');
  const row: LearningDownload = { key: questKey(context), owner: scope.owner, kind: 'quest', title: data.name,
    savedAt: Date.now(), validUntil: Date.now() + LEASE_MS, context, quest, run };
  await put(row, scope); return row;
}
export async function prepareLessonDownload(api: any, itemId: string) {
  const scope = requireOwner();
  const { data } = await api.get(`/items/${itemId}/`, { timeout: 15000, _requireOnline: true });
  if (!['note', 'ai_lesson'].includes(data.type) || !data.content?.text) throw new Error('Only published text lessons can be downloaded. Links and polls require a connection.');
  const lesson = JSON.parse(JSON.stringify(data));
  const images = [...lesson.content.text.matchAll(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/g)];
  // Reference images, titled URLs and relative paths need richer asset handling.
  // Reject them explicitly so a required image never remains online-only.
  const withoutSupportedImages = lesson.content.text.replace(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/g, '');
  if (/!\[/.test(withoutSupportedImages)) throw new Error('This lesson uses unsupported image references. Use it online.');
  for (const match of images) lesson.content.text = lesson.content.text.replace(match[1], await embeddedImage(match[1]));
  if (/<(?:img|iframe|video)\b/i.test(lesson.content.text)) throw new Error('This lesson embeds unsupported media. Use it online.');
  await put({ key: `lesson:${itemId}`, owner: scope.owner, kind: 'lesson', title: data.title, savedAt: Date.now(), validUntil: Date.now() + LEASE_MS, lesson }, scope);
}
export async function invalidateDownload(key: string, reason: string) {
  const scope = requireOwner();
  await update(scope.owner, rows => { check(scope); return rows.map(row => row.key === key ? { ...row, invalidReason: reason } : row); });
}
export async function removeDownload(key: string) {
  const scope = requireOwner();
  await update(scope.owner, rows => { check(scope); return rows.filter(row => row.key !== key); });
}
async function invalidateContext(context: QuestContext) {
  const scope = requireOwner();
  await update(scope.owner, rows => { check(scope); return rows.map(row => sameContext(row, context) ? { ...row, invalidReason: 'Access or content changed. Refresh this download online; saved work remains available in Offline learning.' } : row); });
}
export async function loadQuestDetail(api: any, context: QuestContext) {
  try {
    return { data: (await api.get(`/quests/${context.questId}/`, { params: { assignment_id: context.assignmentId, completion_item_id: context.completionItemId }, timeout: 12000 })).data, offline: false };
  } catch (error) {
    if (!recoverableConnectionError(error)) { await invalidateContext(context); throw error; }
    const row = await savedQuest(context); return { data: row.quest, offline: true };
  }
}
export async function loadQuestRun(api: any, context: QuestContext) {
  const scope = requireOwner();
  const preloaded = !context.practice ? consumePreloadedStart(context.questId) : null;
  if (preloaded && Array.isArray(preloaded.problems)) {
    return {
      data: {
        id: context.questId,
        name: preloaded.name,
        delivery_mode: preloaded.delivery_mode || 'fixed',
        content_version: preloaded.content_version,
        problems: preloaded.problems,
      },
      run: preloaded,
      offline: false,
    };
  }
  let data: any, response: any;
  try {
    response = await api.post(
      `/quests/${context.questId}/start/`,
      { completion_item_id: context.completionItemId, assignment_id: context.assignmentId, practice: Boolean(context.practice) },
      { timeout: 12000 },
    );
    if (response.data?.adaptive) {
      data = {
        id: context.questId,
        name: response.data.name,
        delivery_mode: response.data.delivery_mode || 'adaptive',
        content_version: response.data.content_version,
      };
    } else if (Array.isArray(response.data?.problems)) {
      data = {
        id: context.questId,
        name: response.data.name,
        delivery_mode: response.data.delivery_mode || 'fixed',
        content_version: response.data.content_version,
        problems: response.data.problems,
      };
    } else {
      const detail = await api.get(`/quests/${context.questId}/`, {
        params: { assignment_id: context.assignmentId, completion_item_id: context.completionItemId },
        timeout: 12000,
      });
      data = detail.data;
    }
  } catch (error) {
    check(scope);
    if (context.practice || !recoverableConnectionError(error)) {
      await invalidateContext(context).catch(() => undefined);
      throw error;
    }
    const row = await savedQuest(context); check(scope);
    const run = { ...row.run, event_ids: [...row.run.event_ids], server_now: new Date().toISOString(),
      expires_at: row.run.local_deadline === null ? null : new Date(row.run.local_deadline).toISOString() };
    return { data: row.quest, run, offline: true };
  }
  check(scope);
  if (data.content_version !== response.data.content_version) {
    await invalidateContext(context).catch(() => undefined);
    throw new Error('Activity version could not be verified. Refresh online.');
  }
  // Sync local download metadata in the background so Question 1 renders immediately.
  void learningDownloads().then(async rows => {
    if (!matchesSession(scope.owner, scope.epoch)) return;
    const previous = rows.find(row => sameContext(row, context));
    if (previous && previous.quest.content_version === data.content_version) {
      await put({ ...previous, invalidReason: undefined, validUntil: Date.now() + LEASE_MS, run: preparedRun(response.data) }, scope);
    } else if (previous) {
      await invalidateContext(context);
    }
  }).catch(() => undefined);
  return { data, run: response.data, offline: false };
}
export async function loadLesson(api: any, itemId: string) {
  try {
    const response = await api.get(`/items/${itemId}/`, { timeout: 12000, _requireOnline: true });
    // The generic item cache must not be mistaken for an explicit complete download.
    return { data: response.data, offline: !!response.offlineCache };
  } catch (error) {
    if (!recoverableConnectionError(error)) { await invalidateDownload(`lesson:${itemId}`, 'This lesson is no longer available. Refresh online.'); throw error; }
    const row = usable((await learningDownloads()).find(row => row.key === `lesson:${itemId}`));
    return { data: row.lesson, offline: true };
  }
}
// Persist ID consumption before use; a restarted client cannot reuse an ID for
// a different answer. Losing an unused ID is safe, duplicating one is not.
export async function reserveQuestEvent(context: QuestContext, fallbackIds: string[], contentVersion: string) {
  const coreEvent = context.practice ? null : await reserveCoreEvent(context); if (coreEvent) return coreEvent;
  const scope = requireOwner(); let result: any;
  await update(scope.owner, rows => {
    check(scope); const row = rows.find(row => sameContext(row, context));
    if (row) { usable(row); result = { ...newSubmissionEvent(row.run.event_ids, new Date(Date.now() + (row.run.server_clock_offset || 0))), content_version: row.run.content_version }; }
    else result = { ...newSubmissionEvent(fallbackIds), content_version: contentVersion };
    return rows;
  });
  check(scope); return result;
}
export async function recordOfflineConfirmations(owner: string, items: { payload: any; response: any }[]) {
  if (!items.length) return;
  for (const { payload, response } of items) {
    if (response?.event_id !== payload?.event_id || typeof response?.is_correct !== 'boolean') {
      throw new Error('Server confirmation does not match the saved answer.');
    }
  }
  const attemptIds = new Set(items.map(i => i.payload?.attempt_id).filter(Boolean));
  if (!attemptIds.size) return;
  const next = (writes.get(owner) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const rows = await read(owner);
    if (!rows.some(row => attemptIds.has(row.run?.attempt_id))) return;
    const updated = rows.map(row => {
      const matching = items.filter(i => i.payload?.attempt_id === row.run?.attempt_id);
      if (!matching.length) return row;
      const submitted = new Set<string>(row.run.submitted_step_ids || []);
      for (const { payload, response } of matching) {
        if (row.run.mode !== 'practice' || response.is_correct) submitted.add(payload.step_id);
        if (!response.is_correct) {
          row.run.failed_topics = [...new Set([...(row.run.failed_topics || []), response.struggle_topic].filter(Boolean))];
        }
        if (response.completion?.quest_complete) row.run.state = 'finalized';
      }
      row.run.submitted_step_ids = [...submitted];
      return row;
    });
    for (const row of updated) {
      if (JSON.stringify(row).length * 2 > MAX_BYTES) throw new Error('This activity is too large for device storage. Use it online.');
    }
    const serialized = JSON.stringify(updated);
    if (serialized.length * 2 > STORE_BYTES) throw new Error('Download storage is full. Remove an older download first; saved answers are retained.');
    await AsyncStorage.setItem(storageKey(owner), serialized);
    offlineChanged(owner, 'download');
  });
  writes.set(owner, next);
  try { await next; } finally { if (writes.get(owner) === next) writes.delete(owner); }
}
export async function recordOfflineConfirmation(owner: string, payload: any, response: any) {
  await recordOfflineConfirmations(owner, [{ payload, response }]);
}
export async function invalidateOfflineRun(owner: string, attemptId: string, reason: string) {
  await update(owner, rows => rows.map(row => row.run?.attempt_id === attemptId ? { ...row, invalidReason: reason } : row));
}


// Adaptive packs share the existing per-owner quota, lease and serialized writes.
export async function loadAdaptiveRun(api: any, context: QuestContext) {
  const scopeForSource = requireOwner();
  const preloadedAdaptive = !context.practice ? consumePreloadedAdaptivePack(context.questId) : null;
  if (preloadedAdaptive) {
    const run = preparedRun(preloadedAdaptive.run);
    const pack = preloadedAdaptive.pack;
    const { validatePack } = await import('./adaptive/adaptivePack');
    validatePack(pack, scopeForSource.owner, run.attempt_id, run.content_version);
    const row: LearningDownload = {
      key: questKey(context),
      owner: scopeForSource.owner,
      kind: 'quest',
      title: 'Adaptive activity',
      savedAt: Date.now(),
      validUntil: Date.now() + LEASE_MS,
      context,
      quest: { content_version: run.content_version, adaptive_pack: pack },
      run,
    };
    void put(row, scopeForSource).catch(() => undefined);
    return { pack, run, offline: false };
  }
  const grant = context.practice ? null : await cachedCoreGrant(context);
  const saved = (await learningDownloads()).find(row => sameContext(row,context) && !row.invalidReason && row.validUntil>Date.now() && row.quest?.adaptive_pack);
  const origin = saved?.quest?.adaptive_pack?.content_origin;
  // Compare only sources for this already-selected authorized activity context.
  const source = resolveSource({owner:scopeForSource.owner,currentOwner:sessionScope().owner||'',released:!!(grant||saved),available:!!(grant||saved),
    remediation:saved&&origin==='remediation'?{kind:'remediation',questId:context.questId}:undefined,
    teacher:saved&&origin!=='core_pool'&&origin!=='remediation'?{kind:'teacher',questId:context.questId}:undefined,
    core:grant?{kind:'core_pool',questId:context.questId}:undefined});
  if (source?.kind==='core_pool') return loadCoreRun(api, context);
  const scope = requireOwner();
  let response:any, pack:any;
  try {
    response = await api.post(`/quests/${context.questId}/start/`, {completion_item_id:context.completionItemId,assignment_id:context.assignmentId,practice:Boolean(context.practice)}, {timeout:12000});
    check(scope);
    pack = (await api.get(`/quests/${context.questId}/adaptive-pack/`, {params:{attempt_id:response.data.attempt_id},timeout:15000,_requireOnline:true})).data;
  } catch(error) {
    check(scope);
    if(!recoverableConnectionError(error)){await invalidateContext(context);throw error;}
    const row=await savedQuest(context);check(scope);
    if(!row.quest?.adaptive_pack)throw new Error('Download this adaptive run while online first.');
    const {validatePack}=await import('./adaptive/adaptivePack');
    validatePack(row.quest.adaptive_pack,scope.owner,row.run.attempt_id,row.run.content_version);
    return {pack:row.quest.adaptive_pack,run:{...row.run},offline:true};
  }
  check(scope);
  const run=preparedRun(response.data);
  const {validatePack}=await import('./adaptive/adaptivePack');
  validatePack(pack,scope.owner,run.attempt_id,run.content_version);
  const row:LearningDownload={key:questKey(context),owner:scope.owner,kind:'quest',title:'Adaptive activity',savedAt:Date.now(),validUntil:Date.now()+LEASE_MS,context,quest:{content_version:run.content_version,adaptive_pack:pack},run};
  await put(row,scope);return {pack,run,offline:false};
}
export async function saveAdaptiveCheckpoint(context:QuestContext,pack:any) {
  if (!context.practice && await saveCoreCheckpoint(context,pack)) return;
  const scope=requireOwner();
  await update(scope.owner,rows=>{check(scope);const row=rows.find(r=>sameContext(r,context));
    if(!row||row.run.attempt_id!==pack.attempt_id||row.run.content_version!==pack.content_version)throw new Error('Adaptive checkpoint is stale.');
    row.quest.adaptive_pack=pack;return rows;});check(scope);
}
