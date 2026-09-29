import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { jwtDecode } from 'jwt-decode';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { queueRequest } from './offlineSync';

// Dynamically grab the local IP address of your computer running the Expo server
// so physical phones can reach the Django backend automatically.
let API_URL = 'http://10.0.2.2:8000/api/v1';

if (Constants.expoConfig?.hostUri) {
  const hostIp = Constants.expoConfig.hostUri.split(':')[0];
  API_URL = `http://${hostIp}:8000/api/v1`;
}

const api = axios.create({
  baseURL: API_URL,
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
        const { data } = await axios.post(`${API_URL}/auth/refresh/`, { refresh });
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

function isPublicRequest(url = '') {
  return /\/auth\/(login|register\/student|request-password-reset|confirm-password-reset)\//.test(url);
}

api.interceptors.request.use(async (config) => {
  if (isPublicRequest(config.url)) return config;
  let token = await SecureStore.getItemAsync('access_token');
  if (!isTokenValid(token) && (token || await SecureStore.getItemAsync('refresh_token'))) {
    token = await refreshAccessToken();
  }
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  async (response) => {
    // Cache specific GET responses for offline support
    const config = response.config;
    if (config && config.method?.toLowerCase() === 'get') {
      const url = config.url || '';
      if (url.includes('/classes/my-lesson-modules/') || url.includes('/items/')) {
        const cacheKey = `@api_cache_${url}`;
        await AsyncStorage.setItem(cacheKey, JSON.stringify(response.data));
      }
    }
    return response;
  },
  async (error) => {
    const config = error.config;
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
    if (!error.response && config) {
      const method = config.method?.toLowerCase() || '';
      
      // Handle Offline Caching for GET requests
      if (method === 'get') {
        const url = config.url || '';
        if (url.includes('/classes/my-lesson-modules/') || url.includes('/items/')) {
          try {
            const cacheKey = `@api_cache_${url}`;
            const cachedData = await AsyncStorage.getItem(cacheKey);
            if (cachedData) {
              console.log(`[OfflineSync] Serving ${url} from cache`);
              return Promise.resolve({ data: JSON.parse(cachedData), status: 200, statusText: 'OK', headers: {}, config, request: {} });
            }
          } catch (e) {
            console.error('[OfflineSync] Cache read error:', e);
          }
        }
      }
      
      if (['post', 'put', 'patch'].includes(method)) {
        if (config.url?.includes('/bkt/interaction/')) {
          await queueRequest(config.method as string, config.url, JSON.parse(config.data || '{}'));
          return Promise.resolve({ data: { offline: true } });
        }
      }
    }
    
    return Promise.reject(error);
  }
);

export default api;
