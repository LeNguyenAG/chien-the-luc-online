import axios from 'axios';

export const AUTH_TOKEN_KEY = 'tts_auth_token_v1';

function resolveApiBaseUrl() {
  const raw = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return '/api';
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch { /* ignore */ }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = String(error?.config?.url || '');
    // Chỉ tự xóa token khi 401 từ phiên đăng nhập (không xóa khi nhập sai mật khẩu phòng)
    if (status === 401 && !url.includes('/rooms/') && !url.includes('/auth/login')) {
      try {
        localStorage.removeItem(AUTH_TOKEN_KEY);
      } catch { /* ignore */ }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tts:auth-expired'));
      }
    }
    return Promise.reject(error);
  },
);

export function apiError(err, fallback = 'Không thể kết nối tới máy chủ.') {
  return err?.response?.data?.message || err?.message || fallback;
}

export default api;
