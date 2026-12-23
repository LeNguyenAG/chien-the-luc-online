/**
 * Hệ thống Cờ Hiệu / Quốc Kỳ (16 mẫu cổ điển + hỗ trợ tải ảnh cờ riêng 96×96 siêu nhẹ + tự sinh cờ cho mọi Bot AI!)
 */

export const FLAG_PRESETS = Object.freeze([
  { id: 'dragon_gold', name: 'Hoàng Long', bg: '#991b1b', bg2: '#7f1d1d', pattern: 'DIAGONAL', symbol: '🐉', accent: '#fde047' },
  { id: 'tiger_jade', name: 'Bạch Hổ', bg: '#065f46', bg2: '#064e3b', pattern: 'VERTICAL', symbol: '🐯', accent: '#fef08a' },
  { id: 'eagle_azure', name: 'Thiên Ưng', bg: '#1e3a8a', bg2: '#1d4ed8', pattern: 'CROSS', symbol: '🦅', accent: '#bae6fd' },
  { id: 'wolf_violet', name: 'Bắc Lang', bg: '#4c1d95', bg2: '#6d28d9', pattern: 'DIAGONAL', symbol: '🐺', accent: '#e9d5ff' },
  { id: 'flame_crimson', name: 'Xích Diễm', bg: '#b91c1c', bg2: '#ea580c', pattern: 'SUNBURST', symbol: '🔥', accent: '#fef08a' },
  { id: 'crown_imperial', name: 'Thiên Tử', bg: '#78350f', bg2: '#b45309', pattern: 'VERTICAL', symbol: '👑', accent: '#fde047' },
  { id: 'swords_steel', name: 'Thiết Kỵ', bg: '#1e293b', bg2: '#334155', pattern: 'CROSS', symbol: '⚔️', accent: '#f8fafc' },
  { id: 'thunder_cobalt', name: 'Lôi Đình', bg: '#0c4a6e', bg2: '#0284c7', pattern: 'DIAGONAL', symbol: '⚡', accent: '#fde047' },
  { id: 'crescent_night', name: 'Huyền Nguyệt', bg: '#172554', bg2: '#312e81', pattern: 'SOLID', symbol: '🌙', accent: '#fcd34d' },
  { id: 'sun_crimson', name: 'Nhật Luân', bg: '#881337', bg2: '#be123c', pattern: 'SUNBURST', symbol: '☀️', accent: '#fde68a' },
  { id: 'lion_amber', name: 'Kim Sư', bg: '#92400e', bg2: '#d97706', pattern: 'VERTICAL', symbol: '🦁', accent: '#fef3c7' },
  { id: 'shield_emerald', name: 'Trấn Quốc', bg: '#14532d', bg2: '#15803d', pattern: 'CROSS', symbol: '🛡️', accent: '#bbf7d0' },
  { id: 'bow_teal', name: 'Thần Tiễn', bg: '#115e59', bg2: '#0d9488', pattern: 'DIAGONAL', symbol: '🏹', accent: '#ccfbf1' },
  { id: 'anchor_navy', name: 'Thủy Sư', bg: '#164e63', bg2: '#0e7490', pattern: 'VERTICAL', symbol: '⚓', accent: '#a5f3fc' },
  { id: 'fleur_plum', name: 'Vương Tước', bg: '#581c87', bg2: '#9333ea', pattern: 'SUNBURST', symbol: '⚜️', accent: '#fde047' },
  { id: 'citadel_bronze', name: 'Hùng Quan', bg: '#451a03', bg2: '#78350f', pattern: 'SOLID', symbol: '🏯', accent: '#fed7aa' },
]);

export const FLAG_PRESET_BY_ID = Object.freeze(
  Object.fromEntries(FLAG_PRESETS.map((p) => [p.id, p])),
);

const LOCAL_FLAG_STORAGE_KEY = 'tts_player_custom_flag_v1';

/**
 * Sinh cờ tự động ổn định (deterministic) cho bất kỳ vùng/lãnh chúa AI nào
 * để 100% 22 thế lực trên bản đồ đều có cờ riêng sắc nét như người chơi thật!
 */
export function getDeterministicFlagForEmpire(empireCode = '', seedKey = '') {
  const raw = `${empireCode}|${seedKey}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const idx = (h >>> 0) % FLAG_PRESETS.length;
  const preset = FLAG_PRESETS[idx];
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
