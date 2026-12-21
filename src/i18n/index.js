import { reactive } from 'vue';
import vi from './vi.json';
import en from './en.json';
import api, { AUTH_TOKEN_KEY, setApiErrorTranslator } from '../api/axios.js';
import { registerDataTranslator } from './runtime.js';

const LOCALE_KEY = 'tld_locale_v1';

export const SUPPORTED_LOCALES = Object.freeze([
  { code: 'vi', short: 'VI', label: 'Tiếng Việt' },
  { code: 'en', short: 'EN', label: 'English' },
  { code: 'zh', short: '中文', label: '简体中文' },
  { code: 'ja', short: '日本語', label: '日本語' },
  { code: 'ko', short: '한국어', label: '한국어' },
  { code: 'th', short: 'ไทย', label: 'ภาษาไทย' },
  { code: 'es', short: 'ES', label: 'Español' },
  { code: 'fr', short: 'FR', label: 'Français' },
]);

const SUPPORTED_SET = new Set(SUPPORTED_LOCALES.map((l) => l.code));
const MESSAGES = { vi, en };
const LAZY_LOADERS = {
  zh: () => import('./zh.json'),
  ja: () => import('./ja.json'),
  ko: () => import('./ko.json'),
  th: () => import('./th.json'),
  es: () => import('./es.json'),
  fr: () => import('./fr.json'),
};
const pendingLoads = new Map();

function normalizeLocale(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return SUPPORTED_SET.has(s) ? s : 'vi';
}

function readInitialLocale() {
  try {
    const saved = String(localStorage.getItem(LOCALE_KEY) || '').toLowerCase();
    if (SUPPORTED_SET.has(saved)) return saved;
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
  version: 0,
});

function applyHtmlLang(lang) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}

export function ensureLocaleLoaded(lang) {
  const code = normalizeLocale(lang);
  if (MESSAGES[code]) return Promise.resolve(MESSAGES[code]);
  const loader = LAZY_LOADERS[code];
  if (!loader) return Promise.resolve(vi);
  if (!pendingLoads.has(code)) {
    const p = loader()
      .then((mod) => {
        MESSAGES[code] = mod?.default || mod || {};
        i18nState.version += 1;
        return MESSAGES[code];
      })
      .catch((err) => {
        console.warn(`[i18n] Không tải được ngôn ngữ ${code}:`, err?.message || err);
        return en;
      })
      .finally(() => {
        pendingLoads.delete(code);
      });
    pendingLoads.set(code, p);
  }
  return pendingLoads.get(code);
}

applyHtmlLang(i18nState.locale);
if (!MESSAGES[i18nState.locale]) {
  ensureLocaleLoaded(i18nState.locale);
}

export function t(key, params = null) {
  if (key === '__locale__') return i18nState.locale;
  // Đọc i18nState.version để Vue tự động cập nhật UI ngay khi gói ngôn ngữ lazy-load tải xong
  void i18nState.version;
  const lang = i18nState.locale;
  const dict = MESSAGES[lang] || (lang === 'vi' ? vi : en);
  let text = resolvePath(dict, key) ?? resolvePath(en, key) ?? resolvePath(vi, key) ?? key;
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v ?? ''));
    }
  }
  return text;
}

export function setLocale(next, { sync = true } = {}) {
  const lang = normalizeLocale(next);
  if (i18nState.locale === lang && MESSAGES[lang] && !sync) return lang;
  i18nState.locale = lang;
  applyHtmlLang(lang);
  ensureLocaleLoaded(lang);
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
  if (SUPPORTED_SET.has(lang)) {
    setLocale(lang, { sync: false });
  }
}

setApiErrorTranslator((k, p) => t(k, p));
registerDataTranslator((key, fallback, params) => {
  void i18nState.version;
  const lang = i18nState.locale;
  const dict = MESSAGES[lang] || (lang === 'vi' ? vi : en);
  let text = resolvePath(dict, key) ?? resolvePath(en, key) ?? resolvePath(vi, key) ?? fallback ?? key;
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
    locales: SUPPORTED_LOCALES,
    t,
    setLocale,
  };
}
