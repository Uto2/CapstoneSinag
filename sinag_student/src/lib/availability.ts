export type Availability = { available: boolean; code?: string | null; detail?: string | null; next_action?: string | null };

export function availabilityMessage(state?: Availability | null, fallback = 'Ask your teacher about access.') {
  return [state?.detail, state?.next_action].filter(Boolean).join(' ') || fallback;
}

export function apiErrorMessage(error: any, fallback: string) {
  const body = error?.response?.data;
  const detail = body?.detail || body?.error;
  return typeof detail === 'string' ? [detail, body?.next_action].filter(Boolean).join(' ') : fallback;
}

export function feedbackAction(mode: 'assessment' | 'practice', isCorrect: boolean, expectedAnswer?: string | null) {
  if (isCorrect) return { advance: true, message: 'Answer confirmed.' };
  if (mode === 'practice') return { advance: false, message: expectedAnswer ? `The expected answer is ${expectedAnswer}. Try this step again.` : 'Try this step again or ask for a hint.' };
  return { advance: true, message: 'Your response has been recorded. Review the answers after submitting the assessment.' };
}
