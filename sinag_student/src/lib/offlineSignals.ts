type Change = { owner: string; kind: 'queue' | 'sync' | 'download' };
const listeners = new Set<(change: Change) => void>();
export function subscribeOfflineChanges(listener: (change: Change) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function offlineChanged(owner: string, kind: Change['kind']) {
  for (const listener of listeners) { try { listener({ owner, kind }); } catch {} }
}
