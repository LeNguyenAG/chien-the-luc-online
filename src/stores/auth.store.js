import { reactive } from 'vue';
import api, { AUTH_TOKEN_KEY, apiError } from '../api/axios.js';
import { syncLocaleFromUser } from '../i18n/index.js';

const USER_KEY = 'tts_auth_user_v1';

function readToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function readCachedUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function applyRoleFlags(target, user) {
  const role = user?.systemRole || 'PLAYER';
  target.isAuthenticated = Boolean(target.token && user);
  target.isKing = role === 'KING';
  target.isAdmin = role === 'ADMIN';
  target.isHighAuthority = role === 'ADMIN' || role === 'KING';
}

const initialToken = readToken();
const initialUser = initialToken ? readCachedUser() : null;

const state = reactive({
  token: initialToken,
  user: initialUser,
  initializing: Boolean(initialToken),
  loading: false,
  error: '',
  isAuthenticated: false,
  isKing: false,
  isAdmin: false,
  isHighAuthority: false,
  primaryThanh: null,

  persist(token, user) {
    state.token = token || '';
    state.user = user || null;
    try {
      if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
      else localStorage.removeItem(AUTH_TOKEN_KEY);
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
      else localStorage.removeItem(USER_KEY);
    } catch { /* ignore */ }
    applyRoleFlags(state, state.user);
    if (state.user) syncLocaleFromUser(state.user);
  },

  async init() {
    if (!state.token) {
      state.initializing = false;
      state.persist('', null);
      return null;
    }
    state.initializing = true;
    try {
      return await state.fetchMe();
    } catch {
      state.persist('', null);
      return null;
    } finally {
      state.initializing = false;
    }
  },

  async login(payload) {
    state.loading = true;
    state.error = '';
    try {
      const { data } = await api.post('/auth/login', payload);
      state.persist(data.token, data.user);
      return data.user;
    } catch (err) {
      state.error = apiError(err, 'errors.LOGIN_FAILED');
      throw err;
    } finally {
      state.loading = false;
    }
  },

  async register(payload) {
    state.loading = true;
    state.error = '';
    try {
      const { data } = await api.post('/auth/register', payload);
      state.persist(data.token, data.user);
      return data.user;
    } catch (err) {
      state.error = apiError(err, 'errors.REGISTER_FAILED');
      throw err;
    } finally {
      state.loading = false;
    }
  },

  async fetchMe() {
    const { data } = await api.get('/auth/me');
    state.persist(state.token, data.user);
    return data.user;
  },

  async updateProfile(payload) {
    const { data } = await api.patch('/auth/profile', payload);
    state.persist(state.token, data.user);
    return data.user;
  },

  async forgotPassword(email) {
    const { data } = await api.post('/auth/forgot-password', { email });
    return data;
  },

  async resetPassword({ email, code, newPassword }) {
    const { data } = await api.post('/auth/reset-password', { email, code, newPassword });
    return data;
  },

  async setCityAi() {
    return { ok: true };
  },

  logout() {
    state.error = '';
    state.persist('', null);
  },
});

applyRoleFlags(state, initialUser);

if (typeof window !== 'undefined') {
  window.addEventListener('tts:auth-expired', () => {
    if (state.token || state.user) {
      state.logout();
    }
  });
}

export function useAuthStore() {
  return state;
}
