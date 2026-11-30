type Entry<T> = {
  value: T;
  expiresAt: number;
};

const TTL_MS = 25000;
const startCache = new Map<string, Entry<any>>();
const adaptiveCache = new Map<string, Entry<{ run: any; pack: any }>>();

export function setPreloadedStart(questId: string, startPayload: any) {
  if (!questId || !startPayload) return;
  startCache.set(questId, { value: startPayload, expiresAt: Date.now() + TTL_MS });
}

export function consumePreloadedStart(questId: string): any | null {
  const entry = startCache.get(questId);
  if (!entry) return null;
  startCache.delete(questId);
  if (entry.expiresAt < Date.now()) return null;
  return entry.value;
}

export function setPreloadedAdaptivePack(questId: string, run: any, pack: any) {
  if (!questId || !run || !pack) return;
  adaptiveCache.set(questId, { value: { run, pack }, expiresAt: Date.now() + TTL_MS });
}

export function consumePreloadedAdaptivePack(questId: string): { run: any; pack: any } | null {
  const entry = adaptiveCache.get(questId);
  if (!entry) return null;
  adaptiveCache.delete(questId);
  if (entry.expiresAt < Date.now()) return null;
  return entry.value;
}
