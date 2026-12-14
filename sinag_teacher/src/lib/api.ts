import axios from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as SecureStore from './authStorage';

import { apiBaseUrl } from './apiBaseUrl';
import { teacherReads, setTeacherReadOwner } from './serverReads';
import type { ReadOptions } from '../../../sinag_shared/serverReads';
import { AI_REQUEST_TIMEOUT_MS } from '../../../sinag_shared/teacherApi';

const API_URL = apiBaseUrl(process.env.EXPO_PUBLIC_API_URL, Constants.expoConfig?.hostUri,
  Platform.OS === 'web' && typeof window !== 'undefined' ? window.location?.origin : undefined);

function isLongRunningAiRequest(url = '') {
  return /\/rag\/|\/generate-drafts\/|\/generate-draft\/|\/question-bank\/generate\/|\/reject\//.test(url);
}

function isHeavyTeacherWriteRequest(url = '', method = '') {
  const m = method.toLowerCase();
  return m !== 'get' && /\/teacher\/quizzes\/|\/topics\/[^/]+\/progression\//.test(url);
}

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config) => {
  if (isLongRunningAiRequest(config.url) && (!config.timeout || config.timeout < AI_REQUEST_TIMEOUT_MS)) {
    config.timeout = AI_REQUEST_TIMEOUT_MS;
  } else if (isHeavyTeacherWriteRequest(config.url, config.method) && (!config.timeout || config.timeout < 60000)) {
    config.timeout = 60000;
  }
  const scoped = config as typeof config & { _sessionRefresh?: string | null };
  const session = await SecureStore.getItemAsync('teacher_refresh_token');
  if (scoped._sessionRefresh !== undefined && scoped._sessionRefresh !== session) throw new Error('Session changed');
  scoped._sessionRefresh = session;
  const token = await SecureStore.getItemAsync('teacher_access_token');
  if (session !== await SecureStore.getItemAsync('teacher_refresh_token')) throw new Error('Session changed');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshRequest: Promise<string> | null = null;
let onSessionExpired: (() => void) | null = null;

export function setTeacherSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

async function clearTeacherSession() {
  setTeacherReadOwner(null);
  await Promise.all([
    SecureStore.deleteItemAsync('teacher_access_token'),
    SecureStore.deleteItemAsync('teacher_refresh_token'),
  ]);
  onSessionExpired?.();
}

export function refreshTeacherAccess(): Promise<string> {
  if (!refreshRequest) {
    refreshRequest = (async () => {
      const refresh = await SecureStore.getItemAsync('teacher_refresh_token');
      if (!refresh) throw new Error('No saved login');
      const response = await axios.post(`${API_URL}/auth/refresh/`, { refresh }, { timeout: 10000 });
      if (await SecureStore.getItemAsync('teacher_refresh_token') !== refresh) throw new Error('Session changed');
      await SecureStore.setItemAsync('teacher_access_token', response.data.access);
      if (response.data.refresh) await SecureStore.setItemAsync('teacher_refresh_token', response.data.refresh);
      return response.data.access as string;
    })().finally(() => { refreshRequest = null; });
  }
  return refreshRequest;
}

export async function logoutTeacherSession() {
  const refresh = await SecureStore.getItemAsync('teacher_refresh_token');
  await clearTeacherSession();
  if (refresh) {
    try {
      await axios.post(`${API_URL}/auth/logout/`, { refresh }, { timeout: 3000 });
    } catch {
      // The saved login is still removed from this device when offline.
    }
  }
}

api.interceptors.response.use(
  async (response) => {
    const config = response.config as typeof response.config & { _sessionRefresh?: string | null };
    if (config._sessionRefresh !== undefined && config._sessionRefresh !== await SecureStore.getItemAsync('teacher_refresh_token')) throw new Error('Session changed');
    if (config.method && !['get', 'head', 'options'].includes(config.method.toLowerCase())) teacherReads.invalidate();
    return response;
  },
  async (error) => {
    const original = error.config as (typeof error.config & { _retry?: boolean; _sessionRefresh?: string | null }) | undefined;
    if (original?._sessionRefresh !== undefined && original._sessionRefresh !== await SecureStore.getItemAsync('teacher_refresh_token')) return Promise.reject(new Error('Session changed'));
    const isLoginRequest = original?.url?.includes('/auth/login/') || original?.url?.includes('/auth/refresh/');
    if (error.response?.status === 401 && original?._retry) await clearTeacherSession();
    if (error.response?.status !== 401 || !original || original._retry || isLoginRequest) {
      return Promise.reject(error);
    }
    if (!original._sessionRefresh) {
      if (original.headers?.Authorization) await clearTeacherSession();
      return Promise.reject(error);
    }

    original._retry = true;
    try {
      const access = await refreshTeacherAccess();
      if (original._sessionRefresh !== await SecureStore.getItemAsync('teacher_refresh_token')) throw new Error('Session changed');
      original.headers.Authorization = `Bearer ${access}`;
      return api(original);
    } catch (refreshError) {
      if (original._sessionRefresh !== await SecureStore.getItemAsync('teacher_refresh_token')) return Promise.reject(new Error('Session changed'));
      if (axios.isAxiosError(refreshError) && refreshError.response?.status === 401) {
        await clearTeacherSession();
      }
      return Promise.reject(refreshError);
    }
  },
);

export function readGet<T = any>(url: string, options?: ReadOptions) {
  return teacherReads.get<T>((path, config) => api.get(path, config), url, options);
}
Object.assign(api, { readGet });
export default api;
