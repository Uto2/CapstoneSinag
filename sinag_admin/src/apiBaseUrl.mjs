// Admin requests already include /api/v1; configure the backend root origin.
export function adminApiBaseUrl(configured, development = false) {
  const value = configured?.trim().replace(/\/+$/, '') ?? '';
  if (!value) return development ? 'http://127.0.0.1:8000' : '';
  const endpoint = new URL(value);
  if (!['https:', 'http:'].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.pathname !== '/') {
    throw new Error('VITE_API_URL must be a backend origin, without credentials or /api/v1.');
  }
  if (!development && endpoint.protocol !== 'https:') throw new Error('Production VITE_API_URL must use HTTPS.');
  return endpoint.origin;
}
