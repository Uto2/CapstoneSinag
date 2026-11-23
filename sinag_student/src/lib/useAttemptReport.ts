import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import api from './api';
import { apiErrorMessage } from './availability';
import { matchesSession, sessionScope } from './sessionScope';
import { queuedAttemptEvents, AttemptQueueEvent } from './offlineSync';
import { AttemptReport, pendingReportEvents, validateAttemptReport } from './attemptReport';
import { subscribeOfflineChanges } from './offlineSignals';

type Snapshot = { owner: string; epoch: number; questId: string; attemptId: string; report: AttemptReport | null; events: AttemptQueueEvent[]; error: string; queueError: string };

// Refresh after synchronization without interpreting queue removal as a grade.
export function useAttemptReport(questId?: string, attemptId?: string) {
  const { user } = useAuth();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const revision = useRef(0);
  const latest = useRef<Snapshot | null>(null);
  const active = useRef(false);
  const inFlight = useRef<{ key: string; revision: number } | null>(null);
  const reload = useCallback(async () => {
    const scope = sessionScope();
    if (!active.current || !scope.owner || !questId || !attemptId) { setLoading(false); return; }
    const key = `${scope.owner}:${scope.epoch}:${questId}:${attemptId}`;
    if (inFlight.current?.key === key) return;
    const request = ++revision.current;
    inFlight.current = { key, revision: request };
    const [result, queue] = await Promise.allSettled([
      api.get<AttemptReport>(`/quests/${questId}/results/`, { params: { attempt_id: attemptId }, timeout: 10000 })
        .then(({ data }) => validateAttemptReport(data, questId, attemptId)),
      queuedAttemptEvents(attemptId),
    ]);
    if (inFlight.current?.revision === request) inFlight.current = null;
    if (!active.current || request !== revision.current || !matchesSession(scope.owner, scope.epoch)) return;
    const previous = latest.current;
    const same = previous?.owner === scope.owner && previous.epoch === scope.epoch && previous.attemptId === attemptId && previous.questId === questId;
    // Retain this screen's last confirmed report only for connectivity/server errors.
    // Access revocation or authentication failure clears it immediately.
    const status = result.status === 'rejected' ? result.reason?.response?.status : undefined;
    const retain = same && (!status || status >= 500);
    const next: Snapshot = { owner: scope.owner, epoch: scope.epoch, questId, attemptId,
      report: result.status === 'fulfilled' ? result.value : retain ? previous.report : null,
      events: queue.status === 'fulfilled' ? queue.value : [],
      error: result.status === 'rejected' ? apiErrorMessage(result.reason, 'Could not refresh this attempt report. Reconnect and retry.') : '',
      queueError: queue.status === 'rejected' ? 'Saved submissions could not be read. Their status is unknown.' : '' };
    latest.current = next; setSnapshot(next); setLoading(false);
  }, [questId, attemptId, user?.user_id]);

  useFocusEffect(useCallback(() => {
    active.current = true; setLoading(true); void reload();
    const unsubscribe = subscribeOfflineChanges(change => { if (change.owner === user?.user_id) void reload(); });
    const interval = setInterval(() => {
      const current = latest.current;
      const local = pendingReportEvents(current?.events ?? [], current?.report?.confirmed_event_ids);
      const followupStatus = current?.report?.mastery_followup?.status;
      const waitingApproval = Boolean(
        (followupStatus && ['queued', 'running', 'awaiting_teacher', 'rejected'].includes(followupStatus))
        || current?.report?.next_activity?.route === '/quest/remedial-sandbox'
      );
      if (!current?.report || current.report.state !== 'finalized' || current.error || current.queueError || local.pending.length > 0 || local.needsAttention.length > 0 || waitingApproval) void reload();
    }, 6000);
    return () => { active.current = false; revision.current++; inFlight.current = null; clearInterval(interval); unsubscribe(); };
  }, [reload]));
  const current = snapshot && snapshot.owner === user?.user_id && matchesSession(snapshot.owner, snapshot.epoch) &&
    snapshot.questId === questId && snapshot.attemptId === attemptId ? snapshot : null;
  const queued = pendingReportEvents(current?.events ?? [], current?.report?.confirmed_event_ids);
  return { report: current?.report ?? null, error: current?.error ?? '', queueError: current?.queueError ?? '',
    loading, queued, reload };
}
