/** Only accept known learning routes returned by the pending-work gate. */
export function pendingActivityRoute(error: any) {
  if (error?.response?.data?.code !== 'pending_remediation') return null;
  const next = error.response.data.pending_activity;
  if (!next?.quest_id || !['/quest/quiz', '/quest/victory', '/quest/remedial-sandbox'].includes(next.route)) return null;
  return { pathname: next.route, params: {
    questId: next.quest_id,
    ...(next.assignment_id ? { assignmentId: next.assignment_id } : {}),
    ...(next.attempt_id ? { attemptId: next.attempt_id } : {}),
    ...(next.skill_id ? { skillId: next.skill_id } : {}),
  } };
}
