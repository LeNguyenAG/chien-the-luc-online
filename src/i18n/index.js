import { reactive } from 'vue';
import vi from './vi.json';
import en from './en.json';
import api, { AUTH_TOKEN_KEY, setApiErrorTranslator } from '../api/axios.js';
import { registerDataTranslator } from './runtime.js';

const LOCALE_KEY = 'tld_locale_v1';
const MESSAGES = { vi, en };

function readInitialLocale() {
  try {
    const saved = String(localStorage.getItem(LOCALE_KEY) || '').toLowerCase();
    if (saved === 'en' || saved === 'vi') return saved;
  } catch { /* ignore */ }
  return 'vi';
}

function resolvePath(obj, path) {
  if (!obj || !path) return undefined;
  const parts = String(path).split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur && Object.prototype.hasOwnProperty.call(cur, p)) cur = cur[p];
    else return undefined;
  }
  return typeof cur === 'string' ? cur : undefined;
}

export const i18nState = reactive({
  locale: readInitialLocale(),
});

function applyHtmlLang(lang) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}
applyHtmlLang(i18nState.locale);

export function t(key, params = null) {
  if (key === '__locale__') return i18nState.locale;
  const dict = MESSAGES[i18nState.locale] || vi;
  let text = resolvePath(dict, key) ?? resolvePath(vi, key) ?? key;
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v ?? ''));
    }
  }
  return text;
}

export function setLocale(next, { sync = true } = {}) {
  const lang = next === 'en' ? 'en' : 'vi';
  if (i18nState.locale === lang && !sync) return lang;
  i18nState.locale = lang;
  applyHtmlLang(lang);
  try {
    localStorage.setItem(LOCALE_KEY, lang);
  } catch { /* ignore */ }

  if (sync) {
    try {
      const hasToken = Boolean(localStorage.getItem(AUTH_TOKEN_KEY));
      if (hasToken) {
        api.patch('/auth/profile', { preferredLanguage: lang }).catch(() => {});
      }
    } catch { /* ignore */ }
  }
  return lang;
}

export function syncLocaleFromUser(user) {
  const lang = String(user?.preferredLanguage || '').toLowerCase();
  if (lang === 'en' || lang === 'vi') {
    setLocale(lang, { sync: false });
  }
}

setApiErrorTranslator((k, p) => t(k, p));
registerDataTranslator((key, fallback, params) => {
  const dict = MESSAGES[i18nState.locale] || vi;
  let text = resolvePath(dict, key) ?? resolvePath(vi, key) ?? fallback ?? key;
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v ?? ''));
    }
  }
  return text;
});

export function useI18n() {
  return {
    state: i18nState,
    t,
    setLocale,
  };
}
