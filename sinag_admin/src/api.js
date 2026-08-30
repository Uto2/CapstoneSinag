import axios from 'axios';

const API_BASE = 'http://127.0.0.1:8000';

const api = axios.create({ baseURL: API_BASE });

// Attach JWT token to every request automatically
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sinag_admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-logout on 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('sinag_admin_token');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;
