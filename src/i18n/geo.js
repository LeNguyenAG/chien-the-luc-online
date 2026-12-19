import { i18nState, t } from './index.js';
import vi from './vi.json';
import en from './en.json';

function norm(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

const REGION_ANY_TO_CODE = new Map();
const REGION_REPLACE_LIST = [];

function registerRegionAlias(alias, code, allowSubstr = false) {
  const s = String(alias || '').trim();
  if (!s || !code) return;
  const k = norm(s);
  if (!REGION_ANY_TO_CODE.has(k)) REGION_ANY_TO_CODE.set(k, code);
  if (allowSubstr && s.length >= 4) {
    REGION_REPLACE_LIST.push([s, code]);
  }
}

for (const [code, vnName] of Object.entries(vi.geo?.region || {})) {
  registerRegionAlias(vnName, code, true);
}
for (const [code, enName] of Object.entries(en.geo?.region || {})) {
  registerRegionAlias(enName, code, true);
}
for (const [code, vnShort] of Object.entries(vi.arr?.rs || {})) {
  registerRegionAlias(vnShort, code, false);
}
for (const [code, enShort] of Object.entries(en.arr?.rs || {})) {
  registerRegionAlias(enShort, code, false);
}
// Legacy -zhou Pinyin fallbacks emitted by Node.js backend before frontend localization
const LEGACY_ZHOU_ALIASES = {
  Liangzhou: 'LUONG_CHAU',
  Yizhou: 'ICH_CHAU',
  Jingzhou: 'KINH_CHAU',
  Yangzhou: 'DUONG_CHAU',
  Yuzhou: 'DU_CHAU',
  Xuzhou: 'TU_CHAU',
  Qingzhou: 'THANH_CHAU',
  Yanzhou: 'DUYEN_CHAU',
  Youzhou: 'U_CHAU',
  Bingzhou: 'TINH_CHAU',
  Jizhou: 'KY_CHAU',
  Jiaozhou: 'GIAO_CHAU',
  Yongzhou: 'UNG_CHAU',
};
for (const [alias, code] of Object.entries(LEGACY_ZHOU_ALIASES)) {
  registerRegionAlias(alias, code, true);
}
REGION_REPLACE_LIST.sort((a, b) => b[0].length - a[0].length);

const CITY_VN_TO_CODE = new Map();
for (const [code, vnName] of Object.entries(vi.geo?.city || {})) {
  const key = norm(vnName);
  if (!CITY_VN_TO_CODE.has(key)) CITY_VN_TO_CODE.set(key, code);
}

const WEATHER_VN_TO_KEY = new Map();
for (const [k, vnVal] of Object.entries(vi.ce?.w || {})) {
  if (typeof vnVal === 'string' && !k.endsWith('s')) {
    WEATHER_VN_TO_KEY.set(norm(vnVal), `ce.w.${k}`);
  }
}
if (vi.histExtra?.clearWeather) {
  WEATHER_VN_TO_KEY.set(norm(vi.histExtra.clearWeather), 'histExtra.clearWeather');
}

const STAGE_VN_TO_ID = new Map();
for (const [id, obj] of Object.entries(vi.data?.campaign?.stage || {})) {
  if (obj?.name) STAGE_VN_TO_ID.set(norm(obj.name), id);
}

const ROLE_VN_TO_CODE = new Map();
for (const [code, vnName] of Object.entries(vi.data?.warfare?.role || {})) {
  ROLE_VN_TO_CODE.set(norm(vnName), code);
}
for (const [code, obj] of Object.entries(vi.store?.campaign || {})) {
  if (obj?.title && !ROLE_VN_TO_CODE.has(norm(obj.title))) {
    ROLE_VN_TO_CODE.set(norm(obj.title), code);
  }
}

export function localizeRegion(codeOrName, fallback = '') {
  const raw = String(codeOrName || '').trim();
  if (!raw) return fallback;
  if (vi.geo?.region?.[raw]) return t(`geo.region.${raw}`);
  const code = REGION_ANY_TO_CODE.get(norm(raw));
  if (code) return t(`geo.region.${code}`);
  return fallback || raw;
}

export function localizeCity(codeOrName, fallback = '') {
  const raw = String(codeOrName || '').trim();
  if (!raw) return fallback;
  if (vi.geo?.city?.[raw]) return t(`geo.city.${raw}`);
  const code = CITY_VN_TO_CODE.get(norm(raw));
  if (code) return t(`geo.city.${code}`);
  return fallback || raw;
}

export function localizeGeneralRole(roleOrName, variant = 'barracks', fallback = '') {
  const raw = String(roleOrName || '').trim();
  if (!raw) return fallback;
  const code = vi.data?.warfare?.role?.[raw]
    ? raw
    : ROLE_VN_TO_CODE.get(norm(raw));
  if (code) {
    if (variant === 'prebattle' && vi.store?.campaign?.[code]?.title) {
      return t(`store.campaign.${code}.title`);
    }
    if (vi.data?.warfare?.role?.[code]) {
      return t(`data.warfare.role.${code}`);
    }
  }
  return fallback || raw;
}

export function localizeWeather(raw) {
  const s = String(raw || '').trim();
  if (!s) return t('histExtra.clearWeather');
  const key = WEATHER_VN_TO_KEY.get(norm(s));
  if (key) return t(key);
  return s;
}

export function localizeParticipant(raw) {
  const s = String(raw || '').trim();
  if (!s) return s;
  if (i18nState.locale !== 'en') return s;
  if (vi.cv?.nanmanArmy && norm(s) === norm(vi.cv.nanmanArmy)) return t('cv.nanmanArmy');

  const aiMatch = s.match(/^(.*?)(\s*\(AI\))$/i);
  if (aiMatch) {
    const base = aiMatch[1].trim();
    const stageId = STAGE_VN_TO_ID.get(norm(base));
    if (stageId) return `${t(`data.campaign.stage.${stageId}.name`)}${aiMatch[2]}`;
    const regCode = REGION_ANY_TO_CODE.get(norm(base));
    if (regCode) return `${t(`geo.region.${regCode}`)}${aiMatch[2]}`;
  }

  const stageId = STAGE_VN_TO_ID.get(norm(s));
  if (stageId) return t(`data.campaign.stage.${stageId}.name`);

  const regCode = REGION_ANY_TO_CODE.get(norm(s));
  if (regCode) return t(`geo.region.${regCode}`);

  return s;
}

export function localizeEmpireLabel(raw, code = '') {
  const s = String(raw || '').trim();
  if (code && vi.geo?.region?.[code]) {
    if (!s || s === code || REGION_ANY_TO_CODE.has(norm(s))) {
      return t(`geo.region.${code}`);
    }
  }
  if (!s) return s;
  const direct = REGION_ANY_TO_CODE.get(norm(s));
  if (direct) return t(`geo.region.${direct}`);
  let out = s;
  for (const [alias, rCode] of REGION_REPLACE_LIST) {
    const target = t(`geo.region.${rCode}`);
    if (alias !== target && out.includes(alias)) {
      out = out.split(alias).join(target);
    }
  }
  return out;
}

export function localizeGeneralList(generals, variant = 'prebattle') {
  if (!Array.isArray(generals)) return generals;
  for (const g of generals) {
    if (!g || typeof g !== 'object' || !g.role) continue;
    const rawTitle = g.title || g.role;
    Object.defineProperty(g, 'title', {
      enumerable: true,
      configurable: true,
      get() { return localizeGeneralRole(g.role, variant, rawTitle); },
      set() { /* reactive */ },
    });
  }
  return generals;
}

export function localizeBootstrap(data) {
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data.regions)) {
    for (const r of data.regions) {
      if (!r || !r.code) continue;
      const origName = r.name;
      const origShort = r.short;
      const origCap = r.capitalName;
      Object.defineProperty(r, 'name', {
        enumerable: true,
        configurable: true,
        get() { return localizeRegion(r.code, origName); },
        set() {},
      });
      Object.defineProperty(r, 'short', {
        enumerable: true,
        configurable: true,
        get() {
          if (i18nState.locale === 'en') return localizeRegion(r.code, origShort);
          return origShort;
        },
        set() {},
      });
      if (origCap) {
        Object.defineProperty(r, 'capitalName', {
          enumerable: true,
          configurable: true,
          get() { return localizeCity(origCap, origCap); },
          set() {},
        });
      }
      if (Array.isArray(r.cities)) {
        for (const c of r.cities) {
          if (!c) continue;
          const origTen = c.ten;
          const cCode = c.code || (c.id ? `CITY_${c.id}` : '');
          Object.defineProperty(c, 'ten', {
            enumerable: true,
            configurable: true,
            get() {
              if (cCode && vi.geo?.city?.[cCode]) return t(`geo.city.${cCode}`);
              return localizeCity(origTen, origTen);
            },
            set() {},
          });
        }
      }
      localizeGeneralList(r.generals, 'prebattle');
    }
  }
  if (data.generalsCatalog && typeof data.generalsCatalog === 'object') {
    for (const [role, meta] of Object.entries(data.generalsCatalog)) {
      if (!meta || typeof meta !== 'object') continue;
      const origTitle = meta.title;
      Object.defineProperty(meta, 'title', {
        enumerable: true,
        configurable: true,
        get() { return localizeGeneralRole(role, 'prebattle', origTitle); },
        set() {},
      });
    }
  }
  return data;
}

export function localizeRegionRecords(records) {
  if (!records || typeof records !== 'object') return records;
  for (const [code, rec] of Object.entries(records)) {
    if (!rec || typeof rec !== 'object') continue;
    const origName = rec.name;
    const origShort = rec.short;
    Object.defineProperty(rec, 'name', {
      enumerable: true,
      configurable: true,
      get() { return localizeRegion(code, origName); },
      set() {},
    });
    Object.defineProperty(rec, 'short', {
      enumerable: true,
      configurable: true,
      get() {
        if (i18nState.locale === 'en') return localizeRegion(code, origShort);
        return origShort;
      },
      set() {},
    });
    localizeGeneralList(rec.generals, 'prebattle');
  }
  return records;
}
