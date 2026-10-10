// IDs come from the server when a run starts; no native randomness dependency.
// Keep the same envelope across ambiguous transport failures and offline replay.
export type SubmissionEvent = { event_id: string; occurred_at: string };
export function newSubmissionEvent(eventIds: string[], now = new Date()): SubmissionEvent {
  const event_id = eventIds.shift();
  if (!event_id) throw new Error('Submission IDs exhausted. Reopen this activity while connected.');
  return { event_id, occurred_at: now.toISOString() };
}
