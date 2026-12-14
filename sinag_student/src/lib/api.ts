import axios from 'axios';
import * as SecureStore from './authStorage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { jwtDecode } from 'jwt-decode';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { queueRequest } from './offlineSync';
import { cacheKey, matchesSession, sessionScope, setSessionOwner } from './sessionScope';
import { apiBaseUrl } from './apiBaseUrl';
import { studentReads } from './serverReads';
import type { ReadOptions } from '../../../sinag_shared/serverReads';

declare module 'axios' {
  interface AxiosRequestConfig {
    _sessionOwner?: string;
    _sessionEpoch?: number;
    _retry?: boolean;
    _requireOnline?: boolean;
  }
}

// Dynamically grab the local IP address of your computer running the Expo server
// so physical phones can reach the Django backend automatically.
const API_URL = apiBaseUrl(process.env.EXPO_PUBLIC_API_URL, Constants.expoConfig?.hostUri,
  Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined);

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise: Promise<string> | null = null;
let onSessionExpired: (() => void) | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

export function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  try {
    return (jwtDecode<{ exp?: number }>(token).exp ?? 0) * 1000 > Date.now();
  } catch {
    return false;
  }
}

export async function clearStoredSession() {
  setSessionOwner(null);
  studentReads.clear();
  await SecureStore.deleteItemAsync('access_token');
  await SecureStore.deleteItemAsync('refresh_token');
}

export async function logoutStoredSession() {
  const refresh = await SecureStore.getItemAsync('refresh_token');
  await clearStoredSession();
  if (refresh) {
    try {
      await axios.post(`${API_URL}/auth/logout/`, { refresh }, { timeout: 3000 });
    } catch {
      // The saved login is still removed from this device when offline.
    }
  }
}

async function expireSession() {
  await clearStoredSession();
  onSessionExpired?.();
}

export function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refresh = await SecureStore.getItemAsync('refresh_token');
      if (!refresh) {
        await expireSession();
        throw new Error('Session expired');
      }
      try {
        const { data } = await axios.post(`${API_URL}/auth/refresh/`, { refresh }, { timeout: 10000 });
        // A logout or new login while the request was pending must win.
        if (await SecureStore.getItemAsync('refresh_token') !== refresh) {
          throw new Error('Session changed');
        }
        await SecureStore.setItemAsync('access_token', data.access);
        if (data.refresh) await SecureStore.setItemAsync('refresh_token', data.refresh);
        return data.access as string;
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401 &&
            await SecureStore.getItemAsync('refresh_token') === refresh) {
          await expireSession();
        }
        throw error;
      }
    })().finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

const AI_REQUEST_TIMEOUT_MS = 120000;

function isLongRunningAiRequest(url = '') {
  return /\/rag\/|\/generate-drafts\//.test(url);
}

function isHeavyLibraryRead(url = '') {
  return /\/library\/|\/classes\/my-/.test(url);
}

function isPublicRequest(url = '') {
  return /\/auth\/(login|register\/student|request-password-reset|verify-password-reset-code|confirm-password-reset)\//.test(url);
}

api.interceptors.request.use(async (config) => {
  if (isLongRunningAiRequest(config.url) && (!config.timeout || config.timeout < AI_REQUEST_TIMEOUT_MS)) {
    config.timeout = AI_REQUEST_TIMEOUT_MS;
  } else if (isHeavyLibraryRead(config.url) && (!config.timeout || config.timeout < 30000)) {
    config.timeout = 30000;
  }
  if (isPublicRequest(config.url)) return config;
  const scope = sessionScope();
  if (!scope.owner || (config._sessionOwner && !matchesSession(config._sessionOwner, config._sessionEpoch!))) {
    throw new Error('Session changed.');
  }
  let token = await SecureStore.getItemAsync('access_token');
  if (!isTokenValid(token) && (token || await SecureStore.getItemAsync('refresh_token'))) {
    token = await refreshAccessToken();
  }
  if (!token || !matchesSession(scope.owner, scope.epoch) || jwtDecode<{ user_id: string }>(token).user_id !== scope.owner) {
    throw new Error('Session changed.');
  }
  config._sessionOwner = scope.owner;
  config._sessionEpoch = scope.epoch;
  config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  async (response) => {
    if (response.config._sessionOwner && !matchesSession(response.config._sessionOwner, response.config._sessionEpoch!)) {
      throw new Error('Session changed.');
    }
    // Cache specific GET responses for offline support
    const config = response.config;
    if (config.method && !['get', 'head', 'options'].includes(config.method.toLowerCase())) {
      if (config.url?.includes('/classes/join/')) studentReads.clear();
      else studentReads.invalidate();
    }
    if (config && config.method?.toLowerCase() === 'get') {
      const url = config.url || '';
      if (url.includes('/classes/my-lesson-modules/') || url.includes('/items/') || url.includes('/student-summary/')) {
        if (config._sessionOwner && matchesSession(config._sessionOwner, config._sessionEpoch!)) {
          await AsyncStorage.setItem(cacheKey(config._sessionOwner, url), JSON.stringify(response.data));
        }
      }
    }
    return response;
  },
  async (error) => {
    const config = error.config;
    if (error.code === 'ERR_CANCELED') return Promise.reject(error);
    if (config?._sessionOwner && !matchesSession(config._sessionOwner, config._sessionEpoch!)) {
      return Promise.reject(new Error('Session changed.'));
    }
    if (error.response?.status === 401 && config?._retry) {
      await expireSession();
    }
    if (error.response?.status === 401 && config?.headers?.Authorization && !config._retry) {
      config._retry = true;
      try {
        config.headers.Authorization = `Bearer ${await refreshAccessToken()}`;
        return api(config);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }
    
    // Offline Queue Logic for BKT interactions
    if (!error.response && config?._sessionOwner && matchesSession(config._sessionOwner, config._sessionEpoch!)) {
      const method = config.method?.toLowerCase() || '';
      
      // Handle Offline Caching for GET requests
      if (method === 'get') {
        const url = config.url || '';
        if (!config._requireOnline && (url.includes('/classes/my-lesson-modules/') || url.includes('/items/') || url.includes('/student-summary/'))) {
          try {
            let cachedData = await AsyncStorage.getItem(cacheKey(config._sessionOwner, url));
            // Older/downloaded libraries already hold module headers. Keep
            // those usable offline when the new summary route was not visited.
            if (!cachedData && url.includes('/student-summary/')) {
              const moduleId = url.match(/^\/modules\/([^/]+)\/student-summary\/$/)?.[1];
              const library = await AsyncStorage.getItem(cacheKey(config._sessionOwner, '/classes/my-lesson-modules/'));
              const summary = library && moduleId ? JSON.parse(library).modules?.find((row: any) => row.id === moduleId) : null;
              if (summary) cachedData = JSON.stringify(summary);
            }
            if (!matchesSession(config._sessionOwner, config._sessionEpoch!)) throw new Error('Session changed.');
            if (cachedData) {
              console.log(`[OfflineSync] Serving ${url} from cache`);
              return Promise.resolve({ data: JSON.parse(cachedData), offlineCache: true, status: 200, statusText: 'OK', headers: {}, config, request: {} });
            }
          } catch (e) {
            console.error('[OfflineSync] Cache read error:', e);
          }
        }
      }
      
      if (['post', 'put', 'patch'].includes(method)) {
        if (config.url?.includes('/bkt/interaction/') && !config.headers?.['X-Offline-Sync']) {
          await queueRequest(config._sessionOwner, config._sessionEpoch!, config.method as string, config.url,
            typeof config.data === 'string' ? JSON.parse(config.data || '{}') : config.data);
          return Promise.resolve({ data: { offline: true } });
        }
      }
    }
    
    return Promise.reject(error);
  }
);

export function readGet<T = any>(url: string, options?: ReadOptions) {
  return studentReads.get<T>((path, config) => api.get(path, config), url, options);
}

// Shared teacher screens can use the same session-isolated read policy.
Object.assign(api, { readGet });
export default api;
