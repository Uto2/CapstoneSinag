import axios from 'axios';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

let API_URL = 'http://10.0.2.2:8000/api/v1';

if (Constants.expoConfig?.hostUri) {
  const hostIp = Constants.expoConfig.hostUri.split(':')[0];
  API_URL = `http://${hostIp}:8000/api/v1`;
}

const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync('teacher_access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshRequest: Promise<string> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config as (typeof error.config & { _retry?: boolean }) | undefined;
    const isLoginRequest = original?.url?.includes('/auth/login/') || original?.url?.includes('/auth/refresh/');
    if (error.response?.status !== 401 || !original || original._retry || isLoginRequest) {
      return Promise.reject(error);
    }

    original._retry = true;
    try {
      if (!refreshRequest) {
        refreshRequest = (async () => {
          const refresh = await SecureStore.getItemAsync('teacher_refresh_token');
          if (!refresh) throw new Error('No refresh token');
          const response = await axios.post(`${API_URL}/auth/refresh/`, { refresh });
          await SecureStore.setItemAsync('teacher_access_token', response.data.access);
          if (response.data.refresh) await SecureStore.setItemAsync('teacher_refresh_token', response.data.refresh);
          return response.data.access as string;
        })().finally(() => { refreshRequest = null; });
      }
      const access = await refreshRequest;
      original.headers.Authorization = `Bearer ${access}`;
      return api(original);
    } catch {
      await Promise.all([
        SecureStore.deleteItemAsync('teacher_access_token'),
        SecureStore.deleteItemAsync('teacher_refresh_token'),
      ]);
      return Promise.reject(error);
    }
  },
);

export default api;
