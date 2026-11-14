/** Visual guidance. Server validation remains authoritative. */
export function passwordStrength(password: string) {
  const checks = [
    { label: '8+ characters', met: password.length >= 8 },
    { label: 'Uppercase A–Z', met: /[A-Z]/.test(password) },
    { label: 'Lowercase a–z', met: /[a-z]/.test(password) },
    { label: 'Number 0–9', met: /[0-9]/.test(password) },
    { label: 'Symbol ! ; , .', met: /[^\p{L}\p{N}\s]/u.test(password) },
  ];
  const count = checks.filter(check => check.met).length;
  const score = password.length < 8 ? Math.min(count, 1) : count;
  const label = !password ? 'Password strength' : score <= 2 ? 'Weak' : score < 5 ? 'Fair' : password.length < 12 ? 'Good' : 'Strong';
  const color = !password ? '#927967' : score <= 2 ? '#AE3E45' : score < 5 ? '#A66B12' : '#28714F';
  return { checks, score, label, color };
}
