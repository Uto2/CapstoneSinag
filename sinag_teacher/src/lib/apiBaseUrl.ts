export function apiBaseUrl(configured?: string, hostUri?: string, webOrigin?: string): string {
  if (configured?.trim()) return configured.trim().replace(/\/+$/, '');
  if (hostUri) {
    const host = new URL(hostUri.includes('://') ? hostUri : `http://${hostUri}`).hostname;
    return `http://${host}:8000/api/v1`;
  }
  if (webOrigin) {
    const origin = new URL(webOrigin);
    return `${origin.protocol}//${origin.hostname}:8000/api/v1`;
  }
  return 'http://10.0.2.2:8000/api/v1';
}
