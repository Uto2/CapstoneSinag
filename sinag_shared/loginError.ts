export function loginErrorMessage(status?: number): string {
  if (status === 400 || status === 401) return 'The sign-in identifier or password does not match. Copy the exact details from your latest welcome email and try again.';
  if (status === 403) return 'This account cannot sign in here. Contact your school administrator.';
  if (status === 429) return 'Too many sign-in attempts. Wait a moment and try again.';
  if (status && status >= 500) return 'The server could not complete sign-in. Please try again shortly or contact your school administrator.';
  return 'Cannot connect to SINAG. Check your connection and try again.';
}
