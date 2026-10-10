import { matchesSession, sessionScope } from './sessionScope';
// Retry even when the device remains connected through a backend-only outage.
// The queue itself owns the single-worker guard; timers only request a pass.
export function createSyncScheduler(owner: string, sync: () => Promise<unknown>, onError: () => void = () => {}) {
  const epoch = sessionScope().epoch;
  let running = false, stopped = false, failures = 0, nextAt = 0;
  return {
    async trigger(force = false) {
      if (stopped || running || !matchesSession(owner, epoch) || (!force && Date.now() < nextAt)) return;
      running = true;
      try { await sync(); failures = 0; nextAt = Date.now() + 15000; }
      catch { failures++; nextAt = Date.now() + Math.min(60000, 5000 * 2 ** Math.min(failures, 4)); onError(); }
      finally { running = false; }
    },
    stop() { stopped = true; },
  };
}
