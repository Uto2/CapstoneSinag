export function submissionResult(data: { offline?: boolean; is_correct?: boolean }) {
  if (data?.offline === true) return 'pending' as const;
  if (typeof data?.is_correct !== 'boolean') throw new Error('The server did not return a grade.');
  return data.is_correct ? 'correct' as const : 'incorrect' as const;
}
