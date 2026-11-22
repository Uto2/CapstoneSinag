import axios from 'axios';
import { jwtDecode } from 'jwt-decode';
import { adminApiBaseUrl } from './apiBaseUrl.mjs';

const API_BASE = adminApiBaseUrl(import.meta.env.VITE_API_URL, import.meta.env.DEV);
const ACCESS_KEY = 'sinag_admin_token';
const REFRESH_KEY = 'sinag_admin_refresh_token';
export const UNIFIED_LANDING_URL = '/';
const api = axios.create({ baseURL: API_BASE });
let refreshPromise = null;

export function redirectToLanding() {
  window.location.replace(UNIFIED_LANDING_URL);
}

export function clearAdminSession() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem('sinag_admin_username');
}

export async function logoutAdminSession() {
  const refresh = localStorage.getItem(REFRESH_KEY);
  clearAdminSession();
  if (refresh) {
    try {
      await axios.post(`${API_BASE}/api/v1/auth/logout/`, { refresh }, { timeout: 3000 });
    } catch {
      // The saved login is still removed from this device when offline.
    }
  }
}

function validToken(token) {
  if (!token) return false;
  try {
    return jwtDecode(token).exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export function hasAdminSession() {
  const access = localStorage.getItem(ACCESS_KEY);
  const refresh = localStorage.getItem(REFRESH_KEY);
  try {
    const claims = jwtDecode(access);
    return claims.role === 'admin' && !claims.is_superuser &&
      (validToken(access) || Boolean(refresh));
  } catch {
    return false;
  }
}

function refreshAccessToken() {
  if (!refreshPromise) {
    const refresh = localStorage.getItem(REFRESH_KEY);
    if (!refresh) return Promise.reject(new Error('Session unavailable'));
    refreshPromise = axios.post(`${API_BASE}/api/v1/auth/refresh/`, { refresh })
      .then(({ data }) => {
        if (localStorage.getItem(REFRESH_KEY) !== refresh) {
          throw new Error('Session changed');
        }
        localStorage.setItem(ACCESS_KEY, data.access);
        if (data.refresh) localStorage.setItem(REFRESH_KEY, data.refresh);
        return data.access;
      })
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

function isPublicRequest(url = '') {
  return /\/auth\/(school-admin\/login|request-password-reset|confirm-password-reset)\/|\/admin\/invitations\//.test(url);
}

api.interceptors.request.use(async (config) => {
  if (isPublicRequest(config.url)) return config;
  const session = localStorage.getItem(REFRESH_KEY);
  if (config._sessionRefresh !== undefined && config._sessionRefresh !== session) throw new Error('Session changed');
  let token = localStorage.getItem(ACCESS_KEY);
  if (token && !validToken(token)) {
    try {
      token = await refreshAccessToken();
    } catch (error) {
      if (error.message === 'Session changed') return Promise.reject(error);
      clearAdminSession();
      redirectToLanding();
      return Promise.reject(new Error('Session expired'));
    }
  }
  if (session !== localStorage.getItem(REFRESH_KEY)) throw new Error('Session changed');
  config._sessionRefresh = session;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (response.config._sessionRefresh !== undefined && response.config._sessionRefresh !== localStorage.getItem(REFRESH_KEY)) throw new Error('Session changed');
    return response;
  },
  async (error) => {
    const config = error.config;
    if (config?._sessionRefresh !== undefined && config._sessionRefresh !== localStorage.getItem(REFRESH_KEY)) return Promise.reject(new Error('Session changed'));
    if (error.response?.status === 401 && config?.headers?.Authorization && !config._retry) {
      config._retry = true;
      try {
        config.headers.Authorization = `Bearer ${await refreshAccessToken()}`;
        return api(config);
      } catch (refreshError) {
        if (refreshError.message === 'Session changed') return Promise.reject(refreshError);
        clearAdminSession();
        redirectToLanding();
      }
    }
    return Promise.reject(error);
  }
);

export default api;
