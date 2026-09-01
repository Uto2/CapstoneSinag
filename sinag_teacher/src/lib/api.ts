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

export default api;
