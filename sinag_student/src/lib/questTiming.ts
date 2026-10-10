export function remainingSeconds(deadlineMs: number, nowMs = performance.now()) {
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}

export function localQuestDeadline(expiresAt: string, serverNow: string, clientNow = performance.now()) {
  const expires = Date.parse(expiresAt);
  const now = Date.parse(serverNow);
  if (!Number.isFinite(expires) || !Number.isFinite(now)) throw new Error('Quest deadline unavailable.');
  return clientNow + Math.max(0, expires - now);
}
