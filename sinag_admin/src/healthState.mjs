export function healthFailure(error) {
  return error?.response?.status === 403 ? 'restricted' : 'error';
}
export function serviceStatus(health, key) {
  const service = health?.services?.[key];
  if (!service || !['online', 'offline', 'unavailable'].includes(service.status)) {
    return { status: 'unavailable', detail: 'No verified health measurement is available.' };
  }
  return service;
}
export function metric(value, suffix = '') {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? `${value.toLocaleString()}${suffix}` : 'Unavailable';
}
