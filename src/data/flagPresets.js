/**
 * Hệ thống Cờ Hiệu / Quốc Kỳ (24 mẫu cổ điển riêng biệt — ánh xạ 1-1 cho đủ 22 vùng không bao giờ trùng
 * + hỗ trợ tải ảnh cờ riêng 96×96 siêu nhẹ + tự sinh cờ không trùng lặp cho mọi Bot AI!)
 */

export const FLAG_PRESETS = Object.freeze([
  { id: 'crown_imperial', name: 'Thiên Tử', bg: '#78350f', bg2: '#b45309', pattern: 'VERTICAL', symbol: '👑', accent: '#fde047' },
  { id: 'dragon_gold', name: 'Hoàng Long', bg: '#991b1b', bg2: '#7f1d1d', pattern: 'DIAGONAL', symbol: '🐉', accent: '#fde047' },
  { id: 'lion_amber', name: 'Kim Sư', bg: '#92400e', bg2: '#d97706', pattern: 'VERTICAL', symbol: '🦁', accent: '#fef3c7' },
  { id: 'swords_steel', name: 'Thiết Kỵ', bg: '#1e293b', bg2: '#334155', pattern: 'CROSS', symbol: '⚔️', accent: '#f8fafc' },
  { id: 'shield_emerald', name: 'Trấn Quốc', bg: '#14532d', bg2: '#15803d', pattern: 'CROSS', symbol: '🛡️', accent: '#bbf7d0' },
  { id: 'thunder_cobalt', name: 'Lôi Đình', bg: '#0c4a6e', bg2: '#0284c7', pattern: 'DIAGONAL', symbol: '⚡', accent: '#fde047' },
  { id: 'eagle_azure', name: 'Thiên Ưng', bg: '#1e3a8a', bg2: '#1d4ed8', pattern: 'CROSS', symbol: '🦅', accent: '#bae6fd' },
  { id: 'anchor_navy', name: 'Thủy Sư', bg: '#164e63', bg2: '#0e7490', pattern: 'VERTICAL', symbol: '⚓', accent: '#a5f3fc' },
  { id: 'citadel_bronze', name: 'Hùng Quan', bg: '#451a03', bg2: '#78350f', pattern: 'SOLID', symbol: '🏯', accent: '#fed7aa' },
  { id: 'horse_ochre', name: 'Tây Lương Kỵ', bg: '#713f12', bg2: '#a16207', pattern: 'DIAGONAL', symbol: '🐎', accent: '#fef08a' },
  { id: 'trident_iron', name: 'Phương Thiên', bg: '#3f1d2e', bg2: '#701a75', pattern: 'CROSS', symbol: '🔱', accent: '#f5d0fe' },
  { id: 'frost_north', name: 'Bắc Cương', bg: '#0f172a', bg2: '#0369a1', pattern: 'SUNBURST', symbol: '❄️', accent: '#e0f2fe' },
  { id: 'lotus_jade', name: 'Nam Hải', bg: '#064e3b', bg2: '#059669', pattern: 'SUNBURST', symbol: '🪷', accent: '#fbcfe8' },
  { id: 'elephant_jungle', name: 'Tượng Binh', bg: '#1e3a2f', bg2: '#3f6212', pattern: 'VERTICAL', symbol: '🐘', accent: '#d9f99d' },
  { id: 'tiger_jade', name: 'Bạch Hổ', bg: '#065f46', bg2: '#047857', pattern: 'VERTICAL', symbol: '🐯', accent: '#fef08a' },
  { id: 'flame_crimson', name: 'Xích Diễm', bg: '#b91c1c', bg2: '#ea580c', pattern: 'SUNBURST', symbol: '🔥', accent: '#fef08a' },
  { id: 'ram_sand', name: 'Tây Khương', bg: '#7c2d12', bg2: '#c2410c', pattern: 'DIAGONAL', symbol: '🐏', accent: '#ffedd5' },
  { id: 'crescent_night', name: 'Huyền Nguyệt', bg: '#172554', bg2: '#312e81', pattern: 'SOLID', symbol: '🌙', accent: '#fcd34d' },
  { id: 'wolf_violet', name: 'Bắc Lang', bg: '#4c1d95', bg2: '#6d28d9', pattern: 'DIAGONAL', symbol: '🐺', accent: '#e9d5ff' },
  { id: 'bow_teal', name: 'Thần Tiễn', bg: '#115e59', bg2: '#0d9488', pattern: 'DIAGONAL', symbol: '🏹', accent: '#ccfbf1' },
  { id: 'axe_obsidian', name: 'Ô Hoàn Phủ', bg: '#27272a', bg2: '#52525b', pattern: 'CROSS', symbol: '🪓', accent: '#fca5a5' },
  { id: 'sun_crimson', name: 'Nhật Luân', bg: '#881337', bg2: '#be123c', pattern: 'SUNBURST', symbol: '☀️', accent: '#fde68a' },
  { id: 'fleur_plum', name: 'Vương Tước', bg: '#581c87', bg2: '#9333ea', pattern: 'SUNBURST', symbol: '⚜️', accent: '#fde047' },
  { id: 'star_imperial', name: 'Bắc Đẩu', bg: '#1e1b4b', bg2: '#4338ca', pattern: 'SOLID', symbol: '⭐', accent: '#fef08a' },
]);

export const FLAG_PRESET_BY_ID = Object.freeze(
  Object.fromEntries(FLAG_PRESETS.map((p) => [p.id, p])),
);

/**
 * Ánh xạ 1-1 riêng biệt cho đủ 22 vùng đất (đảm bảo 100% không trùng cờ mặc định giữa các thế lực!).
 */
export const REGION_DEFAULT_FLAG_ID = Object.freeze({
  TU_LE: 'crown_imperial',
  DU_CHAU: 'dragon_gold',
  KY_CHAU: 'lion_amber',
  DUYEN_CHAU: 'swords_steel',
  TU_CHAU: 'shield_emerald',
  THANH_CHAU: 'thunder_cobalt',
  KINH_CHAU: 'eagle_azure',
  DUONG_CHAU: 'anchor_navy',
  ICH_CHAU: 'citadel_bronze',
  LUONG_CHAU: 'horse_ochre',
  TINH_CHAU: 'trident_iron',
  U_CHAU: 'frost_north',
  GIAO_CHAU: 'lotus_jade',
  NAM_MAN: 'elephant_jungle',
  SON_VIET: 'tiger_jade',
  LAM_AP: 'flame_crimson',
  KHUONG: 'ram_sand',
  TAY_VUC: 'crescent_night',
  HUNG_NO: 'wolf_violet',
  TIEN_TI: 'bow_teal',
  O_HOAN: 'axe_obsidian',
  CAO_CAU_LY: 'sun_crimson',
});

const LOCAL_FLAG_STORAGE_KEY = 'tts_player_custom_flag_v1';

/**
 * Sinh cờ riêng biệt không trùng cho bất kỳ vùng/lãnh chúa AI nào
 * (ưu tiên ánh xạ 1-1 theo vùng; nếu người chơi đã chọn trùng mẫu đó thì tự đổi sang mẫu còn trống!).
 */
export function getDeterministicFlagForEmpire(empireCode = '', seedKey = '', usedPresetIds = null) {
  const mappedId = REGION_DEFAULT_FLAG_ID[empireCode];
  let preset = mappedId ? FLAG_PRESET_BY_ID[mappedId] : null;
  if (!preset) {
    const raw = `${empireCode}|${seedKey}`;
    let h = 2166136261;
    for (let i = 0; i < raw.length; i += 1) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    preset = FLAG_PRESETS[(h >>> 0) % FLAG_PRESETS.length];
  }
  if (usedPresetIds && usedPresetIds.has(preset.id)) {
    const free = FLAG_PRESETS.find((p) => !usedPresetIds.has(p.id));
    if (free) preset = free;
  }
  if (usedPresetIds) usedPresetIds.add(preset.id);
  return {
    type: 'preset',
    presetId: preset.id,
    bg: preset.bg,
    bg2: preset.bg2,
    pattern: preset.pattern,
    symbol: preset.symbol,
    accent: preset.accent,
    name: preset.name,
  };
}

export function resolveEmpireFlag(worldFlags = {}, empireCode = '', lordSeed = '') {
  const saved = worldFlags?.[empireCode];
  if (saved && typeof saved === 'object') {
    if (saved.type === 'image' && typeof saved.imageUrl === 'string' && saved.imageUrl.startsWith('data:image/')) {
      return saved;
    }
    if (saved.presetId && FLAG_PRESET_BY_ID[saved.presetId]) {
      const p = FLAG_PRESET_BY_ID[saved.presetId];
      return {
        type: 'preset',
        presetId: p.id,
        bg: saved.bg || p.bg,
        bg2: saved.bg2 || p.bg2,
        pattern: saved.pattern || p.pattern,
        symbol: saved.symbol || p.symbol,
        accent: saved.accent || p.accent,
        name: p.name,
      };
    }
  }
  return getDeterministicFlagForEmpire(empireCode, lordSeed);
}

export function loadSavedPersonalFlag() {
  try {
    const raw = window.localStorage?.getItem(LOCAL_FLAG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function savePersonalFlagLocally(flagObj) {
  try {
    if (!flagObj) window.localStorage?.removeItem(LOCAL_FLAG_STORAGE_KEY);
    else window.localStorage?.setItem(LOCAL_FLAG_STORAGE_KEY, JSON.stringify(flagObj));
  } catch { /* ignore */ }
}

/**
 * Nén ảnh cờ người chơi tải lên xuống chuẩn 96×96 siêu nhẹ (~4-8KB data URL) để đồng bộ mượt tức thì!
 */
export function compressUploadedFlagImage(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ảnh bị lỗi hoặc không được hỗ trợ.'));
      img.onload = () => {
        const size = 96;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('Trình duyệt không hỗ trợ nén ảnh.')); return; }
        // Cắt giữa vuông (center-crop) để lá cờ luôn cân đối sắc nét
        const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
        const sx = Math.floor(((img.naturalWidth || img.width) - minSide) / 2);
        const sy = Math.floor(((img.naturalHeight || img.height) - minSide) / 2);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 18000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        }
        resolve({
          type: 'image',
          imageUrl: dataUrl,
          name: 'Cờ Tự Tải Lên',
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
