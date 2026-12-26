import pool from '../config/db.js';

export const SYSTEM_CONFIG_KEY = 'game_runtime_config';

export const GAME_MODE_CATALOG = Object.freeze([
  {
    key: 'CAMPAIGN',
    name: 'Chiến Dịch (Cốt Truyện)',
    category: 'Chiến Trường',
    defaultEnabled: true,
    defaultNote: 'Đang tạm đóng bảo trì chiến dịch cốt truyện.',
  },
  {
    key: 'SOLO',
    name: 'Chiến Dịch Tự Do (22 Vùng)',
    category: 'Giải Trí',
    defaultEnabled: true,
    defaultNote: 'Chế độ Chiến Dịch Tự Do tạm đóng bởi Quản Trị Viên.',
  },
  {
    key: 'NAVAL',
    name: 'Thủy Chiến (Xích Bích & Hải Đảo)',
    category: 'Sự Kiện / Giải Trí',
    defaultEnabled: false,
    defaultNote: 'Đang hoàn thiện — Sẽ sớm mở',
  },
  {
    key: 'RANKED',
    name: 'Đấu Rank Xếp Hạng',
    category: 'Cạnh Tranh',
    defaultEnabled: true,
    defaultNote: 'Hệ thống Đấu Rank đang tạm đóng để tổng kết/bảo trì.',
  },
  {
    key: 'ROOMS',
    name: 'Phòng Đấu Online (PvP Tự Do)',
    category: 'Giải Trí',
    defaultEnabled: true,
    defaultNote: 'Phòng Đấu Online đang tạm khóa bởi Quản Trị Viên.',
  },
  {
    key: 'ARMY',
    name: 'Quân Doanh & Điểm Tướng Đài',
    category: 'Phát Triển',
    defaultEnabled: true,
    defaultNote: 'Quân Doanh đang tạm bảo trì.',
  },
  {
    key: 'WORLD_CHAT',
    name: 'Chat Thế Giới',
    category: 'Cộng Đồng',
    defaultEnabled: true,
    defaultNote: 'Kênh Chat Thế Giới đang tạm khóa để ổn định server.',
  },
]);

export function createDefaultSystemConfig() {
  const modes = {};
  for (const m of GAME_MODE_CATALOG) {
    modes[m.key] = {
      enabled: m.defaultEnabled,
      note: m.defaultNote,
    };
  }
  return {
    modes,
    allowAdminBypass: true,
    maintenanceMode: {
      enabled: false,
      message: 'Hệ thống đang bảo trì nâng cấp định kỳ. Vui lòng quay lại sau ít phút.',
    },
    announcement: {
      enabled: false,
      tone: 'info', // 'info' | 'warn' | 'event'
      text: '',
    },
    updatedAt: null,
  };
}

let cachedConfig = createDefaultSystemConfig();
let configLoaded = false;
let lastLoadedAt = 0;
const CONFIG_REFRESH_TTL_MS = 3000;

export function normalizeSystemConfig(raw) {
  const base = createDefaultSystemConfig();
  if (!raw || typeof raw !== 'object') return base;

  const rawModes = raw.modes && typeof raw.modes === 'object' ? raw.modes : {};
  for (const m of GAME_MODE_CATALOG) {
    const incoming = rawModes[m.key];
    if (incoming && typeof incoming === 'object') {
      base.modes[m.key] = {
        enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : m.defaultEnabled,
        note: String(incoming.note ?? m.defaultNote).trim().slice(0, 160),
      };
    }
  }

  if (typeof raw.allowAdminBypass === 'boolean') {
    base.allowAdminBypass = raw.allowAdminBypass;
  }

  if (raw.maintenanceMode && typeof raw.maintenanceMode === 'object') {
    base.maintenanceMode = {
      enabled: Boolean(raw.maintenanceMode.enabled),
      message: String(raw.maintenanceMode.message || base.maintenanceMode.message).trim().slice(0, 240),
    };
  }

  if (raw.announcement && typeof raw.announcement === 'object') {
    const tone = ['info', 'warn', 'event'].includes(raw.announcement.tone) ? raw.announcement.tone : 'info';
    base.announcement = {
      enabled: Boolean(raw.announcement.enabled),
      tone,
      text: String(raw.announcement.text || '').trim().slice(0, 240),
    };
  }

  if (raw.updatedAt) base.updatedAt = raw.updatedAt;
  return base;
}

export async function initSystemConfig() {
  try {
    const [rows] = await pool.query(
      'SELECT value_json, updated_at FROM system_settings WHERE setting_key = ? LIMIT 1',
      [SYSTEM_CONFIG_KEY],
    );
    if (rows.length && rows[0].value_json) {
      const parsed = typeof rows[0].value_json === 'string'
        ? JSON.parse(rows[0].value_json)
        : rows[0].value_json;
      cachedConfig = normalizeSystemConfig({ ...parsed, updatedAt: rows[0].updated_at || parsed?.updatedAt || null });
    } else {
      cachedConfig = createDefaultSystemConfig();
      await pool.query(
        `INSERT IGNORE INTO system_settings (setting_key, value_json, updated_by)
         VALUES (?, ?, NULL)`,
        [SYSTEM_CONFIG_KEY, JSON.stringify(cachedConfig)],
      );
    }
    configLoaded = true;
    lastLoadedAt = Date.now();
  } catch (err) {
    console.warn('[SYSTEM CONFIG] Fallback mặc định:', err?.message || err);
    if (!configLoaded) cachedConfig = createDefaultSystemConfig();
  }
  return cachedConfig;
}

export function getSystemConfig() {
  return cachedConfig;
}

export async function ensureSystemConfigLoaded({ forceFresh = false } = {}) {
  const stale = Date.now() - lastLoadedAt > CONFIG_REFRESH_TTL_MS;
  if (!configLoaded || (forceFresh && stale)) {
    return initSystemConfig();
  }
  return cachedConfig;
}

export async function updateSystemConfig(patch = {}, updatedBy = null) {
  const current = await ensureSystemConfigLoaded();
  const mergedModes = { ...current.modes };
  if (patch.modes && typeof patch.modes === 'object') {
    for (const m of GAME_MODE_CATALOG) {
      const incoming = patch.modes[m.key];
      if (incoming && typeof incoming === 'object') {
        mergedModes[m.key] = {
          enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : mergedModes[m.key].enabled,
          note: incoming.note !== undefined ? String(incoming.note).trim().slice(0, 160) : mergedModes[m.key].note,
        };
      }
    }
  }

  const next = normalizeSystemConfig({
    ...current,
    modes: mergedModes,
    allowAdminBypass: typeof patch.allowAdminBypass === 'boolean' ? patch.allowAdminBypass : current.allowAdminBypass,
    maintenanceMode: patch.maintenanceMode
      ? { ...current.maintenanceMode, ...patch.maintenanceMode }
      : current.maintenanceMode,
    announcement: patch.announcement
      ? { ...current.announcement, ...patch.announcement }
      : current.announcement,
    updatedAt: new Date().toISOString(),
  });

  await pool.query(
    `INSERT INTO system_settings (setting_key, value_json, updated_by)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_by = VALUES(updated_by)`,
    [SYSTEM_CONFIG_KEY, JSON.stringify(next), updatedBy || null],
  );
  cachedConfig = next;
  configLoaded = true;
  lastLoadedAt = Date.now();
  return next;
}

/**
 * Kiểm tra người dùng có được phép vào 1 chế độ chơi hay không.
 * - ADMIN có thể vượt khóa nếu `allowAdminBypass = true` (tiện test chế độ như Thủy Chiến trước khi mở rộng rãi).
 */
export function checkModeAccess(modeKey, user = null) {
  const cfg = getSystemConfig();
  const isAdmin = user?.systemRole === 'ADMIN' || user?.system_role === 'ADMIN';

  if (cfg.maintenanceMode?.enabled && !isAdmin) {
    return {
      allowed: false,
      code: 'MAINTENANCE_MODE',
      message: cfg.maintenanceMode.message || 'Hệ thống đang bảo trì.',
    };
  }

  const mode = cfg.modes?.[modeKey];
  if (!mode) return { allowed: true };
  if (mode.enabled) return { allowed: true };
  if (isAdmin && cfg.allowAdminBypass) return { allowed: true, adminBypass: true };

  return {
    allowed: false,
    code: 'MODE_LOCKED',
    message: mode.note || 'Chế độ này đang tạm khóa bởi Quản Trị Viên.',
  };
}
