import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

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

// Request interceptor to automatically attach the JWT token
api.interceptors.request.use(
  async (config) => {
    const token = await SecureStore.getItemAsync('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Basic response interceptor to handle 401s (token refresh would go here)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    // If we receive a 401 Unauthorized, we should ideally refresh the token here.
    // For now, we reject the error so the UI can handle the logout.
    return Promise.reject(error);
  }
);

export default api;
