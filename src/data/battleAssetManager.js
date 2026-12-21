/**
 * Quản lý tập trung toàn bộ 22 asset đồ họa chiến trường 2D cổ điển (.webp):
 * - 12 địa điểm tĩnh (/assets/nodes/*.webp)
 * - 10 sprite sheet hoạt ảnh 6 khung hình (/assets/sprites/*.webp)
 *
 * Dùng chung đồng nhất 100% cho mọi chế độ chơi:
 * Đấu Cốt Truyện (Story), Đấu Rank (Ranked), Đấu Tự Do (Free) & Phòng PK.
 */

export const NODE_ASSET_MANIFEST = Object.freeze({
  CITADEL_LARGE: {
    src: '/assets/nodes/node_citadel_large.webp',
    aspect: 256 / 192,
    courtyardX: 0,
    courtyardY: 0.05,
  },
  CITADEL_SMALL: {
    src: '/assets/nodes/node_citadel_small.webp',
    aspect: 256 / 192,
    courtyardX: 0.01,
    courtyardY: 0.04,
  },
  BANDIT_CAMP: {
    src: '/assets/nodes/node_bandit_camp.webp',
    aspect: 256 / 192,
    courtyardX: 0,
    courtyardY: 0.04,
  },
  HORSE_RANCH: {
    src: '/assets/nodes/node_horse_ranch.webp',
    aspect: 256 / 192,
    courtyardX: 0,
    courtyardY: 0.03,
  },
  LUMBERYARD: {
    src: '/assets/nodes/node_lumberyard.webp',
    aspect: 256 / 192,
    courtyardX: -0.01,
    courtyardY: 0.05,
  },
  ORE_MINE: {
    src: '/assets/nodes/node_ore_mine.webp',
    aspect: 256 / 192,
    courtyardX: -0.02,
    courtyardY: 0.04,
  },
  NAVAL_BASE: {
    src: '/assets/nodes/node_naval_base.webp',
    aspect: 256 / 192,
    courtyardX: 0.02,
    courtyardY: 0.06,
  },
  LIVESTOCK_FARM: {
    src: '/assets/nodes/node_livestock_farm.webp',
    aspect: 256 / 192,
    courtyardX: 0,
    courtyardY: 0.04,
  },
  GRANARY: {
    src: '/assets/nodes/node_granary.webp',
    aspect: 256 / 192,
    courtyardX: 0,
    courtyardY: 0.05,
  },
  HUNTING_GROUNDS: {
    src: '/assets/nodes/node_hunting_grounds.webp',
    aspect: 256 / 192,
    courtyardX: -0.01,
    courtyardY: 0.07,
  },
  FARMLAND: {
    src: '/assets/nodes/node_farmland.webp',
    aspect: 256 / 144,
    courtyardX: 0,
    courtyardY: 0.03,
  },
  FISHING_DOCKS: {
    src: '/assets/nodes/node_fishing_docks.webp',
    aspect: 256 / 144,
    courtyardX: -0.02,
    courtyardY: 0.04,
  },
});

export const SPRITE_ASSET_MANIFEST = Object.freeze({
  GEN_LORD: { src: '/assets/sprites/sprite_general_lord_6f.webp', rows: 1, cols: 6, baseWorldH: 94 },
  GEN_GRAND: { src: '/assets/sprites/sprite_general_grand_6f.webp', rows: 1, cols: 6, baseWorldH: 92 },
  GEN_DEPUTY: { src: '/assets/sprites/sprite_general_deputy_6f.webp', rows: 1, cols: 6, baseWorldH: 88 },
  GEN_LOGISTICS: { src: '/assets/sprites/sprite_general_logistics_6f.webp', rows: 1, cols: 6, baseWorldH: 88 },
  GEN_VANGUARD: { src: '/assets/sprites/sprite_general_vanguard_6f.webp', rows: 1, cols: 6, baseWorldH: 92 },
  SUPPLY: { src: '/assets/sprites/sprite_supply_6f.webp', rows: 1, cols: 6, baseWorldH: 74 },
  TROOPS_4X6: {
    src: '/assets/sprites/sprite_troops_4x6.webp',
    rows: 4,
    cols: 6,
    rowWorldH: [68, 68, 84, 80], // Hàng 0: Bộ | Hàng 1: Cung | Hàng 2: Kỵ | Hàng 3: Xe công thành
  },
  ARMY_SMALL: { src: '/assets/sprites/sprite_army_small_6f.webp', rows: 1, cols: 6, baseWorldH: 96 },
  ARMY_MEDIUM: { src: '/assets/sprites/sprite_army_medium_6f.webp', rows: 1, cols: 6, baseWorldH: 108 },
  ARMY_LARGE: { src: '/assets/sprites/sprite_army_large_6f.webp', rows: 1, cols: 6, baseWorldH: 120 },
});

// Ánh xạ node.tier trong conquestEngine.js -> key trong NODE_ASSET_MANIFEST
// Các điểm phụ (GIAO_LO, DICH_TRAM, DOANH_TRAI_TAM, Y_XA, DAI_PHONG_HOA) trả về null để vẽ fallback cổ điển tối giản.
const TIER_TO_NODE_ASSET = Object.freeze({
  DO_THANH: 'CITADEL_LARGE',
  TRONG_TRAN: 'CITADEL_LARGE',
  HUYEN_THANH: 'CITADEL_SMALL',
  QUAN_AI_BIEN: 'CITADEL_SMALL',
  TRAI_SON_TAC: 'BANDIT_CAMP',
  THAO_NGUYEN_NGUA: 'HORSE_RANCH',
  XUONG_MOC: 'LUMBERYARD',
  QUANG_SAT: 'ORE_MINE',
  LO_REN: 'ORE_MINE',
  BEN_THUY_QUAN: 'NAVAL_BASE',
  TRAI_CHAN_NUOI: 'LIVESTOCK_FARM',
  KHO_LUONG: 'GRANARY',
  RUNG_SAN: 'HUNTING_GROUNDS',
  CANH_DONG: 'FARMLAND',
  CANH_DONG_TRE: 'FARMLAND',
  BAI_CA: 'FISHING_DOCKS',
});

// Ánh xạ general.role -> sprite sheet Tướng
const ROLE_TO_GENERAL_SPRITE = Object.freeze({
  CHU_CONG: 'GEN_LORD',
  DAI_TUONG: 'GEN_GRAND',
  PHO_TUONG: 'GEN_DEPUTY',
  PHO_TUONG_1: 'GEN_DEPUTY',
  PHO_TUONG_2: 'GEN_DEPUTY',
  HAU_UNG: 'GEN_LOGISTICS',
  HAU_CAN: 'GEN_LOGISTICS',
  TIEN_PHONG: 'GEN_VANGUARD',
});

// Hàng tương ứng trong sprite_troops_4x6.webp
export const TROOP_ROW_INDEX = Object.freeze({
  INFANTRY: 0,
  ARCHER: 1,
  CAVALRY: 2,
  SIEGE: 3,
});

// Thứ tự ưu tiên dàn đội hình chiến thuật từ mũi nhọn -> hậu quân
const TACTICAL_UNIT_ORDER = Object.freeze(['CAVALRY', 'INFANTRY', 'ARCHER', 'SIEGE']);

const nodeImageStore = new Map();
const spriteImageStore = new Map();
let preloadPromise = null;
let battleAssetVersion = 0;

/**
 * Phiên bản tải asset (tăng mỗi khi một ảnh .webp tải xong) — dùng để tự động
 * làm mới lớp nền tĩnh staticSceneCanvas mà không cần vẽ lại mỗi frame.
 */
export function getBattleAssetVersion() {
  return battleAssetVersion;
}

/**
 * Đo biên dọc thực tế (sy, sh) chung cho cả hàng (6 cột) đúng 1 lần khi ảnh load (~1ms tổng).
 * Giữ NGUYÊN tuyệt đối chiều rộng chia đều 6 cột (cellW = naturalWidth / 6) để không bao giờ
 * bị rung/lệch khung animation, đồng thời giúp chân lính/ngựa/bánh xe chạm đúng mặt đất!
 */
/**
 * Nâng độ phân giải & khử mờ (Upscale 2x–3x + Unsharp Mask + Làm sắc viền Alpha + Viền mực mảnh 1px)
 * ĐÚNG 1 LẦN DUY NHẤT khi mỗi sprite .webp tải xong (~2ms tổng, cache vĩnh viễn -> 0ms thêm mỗi frame 60 FPS!).
 * Giúp các sprite nhỏ (Tướng 171x96, Xe hậu cần 171x96, Đội quân 228x128, Lính 683x384) hiển thị sắc nét và nổi bật trên mọi nền địa hình.
 */
function buildSharpenedSpriteCanvas(img, cols) {
  if (typeof document === 'undefined' || !img?.naturalWidth || !img?.naturalHeight) return img;
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const frameW = srcW / Math.max(1, cols);
  // Sprite rất nhỏ (< 60px/khung: Tướng, Hậu cần, Đội quân) -> upscale 3x; sprite vừa (< 140px/khung: Lính) -> upscale 2x
  const up = frameW < 60 ? 3 : (frameW < 140 ? 2 : 1);
  if (up <= 1) return img;

  try {
    const w = srcW * up;
    const h = srcH * up;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return img;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(imgData.data);
    const dst = imgData.data;

    // 1. Unsharp Mask 3x3 + tăng nhẹ độ tương phản vi mô + làm gọn viền alpha mờ
    const sharpen = up >= 3 ? 0.85 : 0.62;
    const contrast = 1.09;
    const stride = w * 4;

    for (let y = 1; y < h - 1; y += 1) {
      const rowOff = y * stride;
      for (let x = 1; x < w - 1; x += 1) {
        const i = rowOff + x * 4;
        const aRaw = src[i + 3];
        if (aRaw < 24) {
          dst[i + 3] = 0;
          continue;
        }
        // Làm gọn viền bán trong suốt để hết cảm giác nhòe bóng ma
        const aSharp = aRaw >= 188 ? 255 : Math.min(255, Math.round(((aRaw - 24) / 164) * 255));
        dst[i + 3] = aSharp;

        for (let ch = 0; ch < 3; ch += 1) {
          const center = src[i + ch];
          const avgNb = (
            src[i - 4 + ch]
            + src[i + 4 + ch]
            + src[i - stride + ch]
            + src[i + stride + ch]
          ) * 0.25;
          let v = center + (center - avgNb) * sharpen;
          v = (v - 128) * contrast + 128;
          dst[i + ch] = v < 0 ? 0 : (v > 255 ? 255 : v);
        }
      }
    }

    // 2. Viền mực trầm siêu mảnh 1px quanh đường bao nhân vật (giúp Tướng, Lính, Xe Lương tách khối rõ trên nền cát/cỏ!)
    const snap = new Uint8ClampedArray(dst);
    for (let y = 1; y < h - 1; y += 1) {
      const rowOff = y * stride;
      for (let x = 1; x < w - 1; x += 1) {
        const i = rowOff + x * 4;
        if (snap[i + 3] > 60) continue;
        const hasOpaqueNb = snap[i - 4 + 3] > 180
          || snap[i + 4 + 3] > 180
          || snap[i - stride + 3] > 180
          || snap[i + stride + 3] > 180;
        if (hasOpaqueNb) {
          dst[i] = 24;
          dst[i + 1] = 18;
          dst[i + 2] = 12;
          dst[i + 3] = 155;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return c;
  } catch {
    return img;
  }
}

function calibrateSpriteRowMetrics(img, rows, cols) {
  const w = img.naturalWidth || img.width || 1;
  const h = img.naturalHeight || img.height || 1;
  const cellW = w / cols;
  const fixedSw = Math.max(1, Math.floor(cellW));
  const fallbackRows = [];
  for (let r = 0; r < rows; r += 1) {
    const ry0 = Math.round((r * h) / rows);
    const ry1 = Math.round(((r + 1) * h) / rows);
    fallbackRows.push({ sy: ry0, sh: Math.max(1, ry1 - ry0) });
  }
  if (typeof document === 'undefined') {
    return { w, h, cols, rows, cellW, fixedSw, rowBounds: fallbackRows };
  }
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      c.width = 0;
      c.height = 0;
      return { w, h, cols, rows, cellW, fixedSw, rowBounds: fallbackRows };
    }
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    const rowBounds = [];
    for (let r = 0; r < rows; r += 1) {
      const ry0 = Math.round((r * h) / rows);
      const ry1 = Math.round(((r + 1) * h) / rows);
      let minY = ry1;
      let maxY = ry0;
      for (let y = ry0; y < ry1; y += 1) {
        const rowOff = y * w * 4;
        for (let x = 0; x < w; x += 1) {
          if (data[rowOff + x * 4 + 3] > 18) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxY >= minY) {
        const sy = Math.max(ry0, minY - 1);
        const ey = Math.min(ry1, maxY + 2);
        rowBounds.push({ sy, sh: Math.max(1, ey - sy) });
      } else {
        rowBounds.push(fallbackRows[r]);
      }
    }
    c.width = 0;
    c.height = 0;
    return { w, h, cols, rows, cellW, fixedSw, rowBounds };
  } catch {
    return { w, h, cols, rows, cellW, fixedSw, rowBounds: fallbackRows };
  }
}

function ensureNodeEntry(key) {
  if (typeof window === 'undefined') return null;
  const meta = NODE_ASSET_MANIFEST[key];
  if (!meta) return null;
  let entry = nodeImageStore.get(key);
  if (!entry) {
    const img = new Image();
    img.decoding = 'async';
    entry = { key, meta, img, status: 'loading', promise: null };
    entry.promise = new Promise((resolve) => {
      img.onload = () => {
        entry.status = 'ready';
        battleAssetVersion += 1;
        resolve(entry);
      };
      img.onerror = () => {
        entry.status = 'error';
        resolve(entry);
      };
    });
    img.src = meta.src;
    nodeImageStore.set(key, entry);
  }
  return entry;
}

function ensureSpriteEntry(key) {
  if (typeof window === 'undefined') return null;
  const meta = SPRITE_ASSET_MANIFEST[key];
  if (!meta) return null;
  let entry = spriteImageStore.get(key);
  if (!entry) {
    const img = new Image();
    img.decoding = 'async';
    entry = { key, meta, img, source: img, status: 'loading', metrics: null, promise: null };
    entry.promise = new Promise((resolve) => {
      img.onload = () => {
        const sharpSrc = buildSharpenedSpriteCanvas(img, meta.cols);
        entry.source = sharpSrc;
        entry.metrics = calibrateSpriteRowMetrics(sharpSrc, meta.rows, meta.cols);
        entry.status = 'ready';
        battleAssetVersion += 1;
        resolve(entry);
      };
      img.onerror = () => {
        entry.status = 'error';
        resolve(entry);
      };
    });
    img.src = meta.src;
    spriteImageStore.set(key, entry);
  }
  return entry;
}

/**
 * Tải trước toàn bộ 22 ảnh .webp (12 nodes + 10 sprites).
 * An toàn gọi lặp ở nhiều nơi (ConquestView / ConquestBattleCanvas) — chỉ khởi chạy 1 lần.
 */
export function preloadBattleAssets() {
  if (typeof window === 'undefined') return Promise.resolve();
  if (!preloadPromise) {
    const tasks = [];
    for (const k of Object.keys(NODE_ASSET_MANIFEST)) {
      const e = ensureNodeEntry(k);
      if (e?.promise) tasks.push(e.promise);
    }
    for (const k of Object.keys(SPRITE_ASSET_MANIFEST)) {
      const e = ensureSpriteEntry(k);
      if (e?.promise) tasks.push(e.promise);
    }
    preloadPromise = Promise.allSettled(tasks);
  }
  return preloadPromise;
}

export function resolveNodeAssetKey(tier) {
  return TIER_TO_NODE_ASSET[tier] || null;
}

export function getReadyNodeAsset(tier) {
  const key = resolveNodeAssetKey(tier);
  if (!key) return null;
  const entry = ensureNodeEntry(key);
  return entry && entry.status === 'ready' ? entry : null;
}

export function resolveGeneralSpriteKey(role) {
  return ROLE_TO_GENERAL_SPRITE[role] || 'GEN_GRAND';
}

export function getReadySpriteAsset(spriteKey) {
  const entry = ensureSpriteEntry(spriteKey);
  return entry && entry.status === 'ready' && entry.metrics ? entry : null;
}

/**
 * Tính kích thước hiển thị (drawW, drawH) và tâm sân trống (courtX, courtY) của 1 địa điểm trên bản đồ 5400×3040.
 */
export function computeNodeVisualBox(node, radius = 62) {
  const tier = node?.tier || 'HUYEN_THANH';
  const assetKey = resolveNodeAssetKey(tier);
  const meta = assetKey ? NODE_ASSET_MANIFEST[assetKey] : null;
  const scaleMult = tier === 'DO_THANH'
    ? 3.16
    : tier === 'TRONG_TRAN'
      ? 3.04
      : tier === 'QUAN_AI_BIEN'
        ? 2.96
        : 2.92;
  const drawW = Math.round(radius * scaleMult);
  const aspect = meta ? meta.aspect : (4 / 3);
  const drawH = Math.round(drawW / aspect);
  const courtOffsetX = meta ? Math.round(drawW * meta.courtyardX) : 0;
  const courtOffsetY = meta ? Math.round(drawH * meta.courtyardY) : 2;
  return {
    assetKey,
    drawW,
    drawH,
    courtOffsetX,
    courtOffsetY,
    ringRx: Math.round(drawW * 0.48),
    ringRy: Math.round(drawH * 0.44),
  };
}

/**
 * Khóa tốc độ đổi frame animation bước chân ở mức 8–10 FPS
 * (vị trí di chuyển trên đường vẫn được nội suy mượt ở 60 FPS).
 */
export function computeWalkFrameIndex(elapsed, phase = 0, fps = 9, frameCount = 6) {
  const raw = Math.floor(Math.max(0, elapsed) * fps + phase);
  return ((raw % frameCount) + frameCount) % frameCount;
}

/**
 * Vẽ 1 khung hình từ sprite sheet 6 cột lên Canvas 2D bằng ctx.drawImage().
 * - Điểm neo (x, y) là điểm chạm đất dưới chân đơn vị (giúp sắp lớp xa-gần tự nhiên).
 * - Tự động lật ngang scale(-1, 1) khi facing < 0 (di chuyển từ phải sang trái).
 * Trả về { drawn: boolean, drawW, drawH } để caller vẽ bóng/thanh máu hoặc fallback nếu ảnh đang tải.
 */
export function drawSpriteSheetFrame(ctx, {
  spriteKey,
  row = 0,
  frameIdx = 0,
  x,
  y,
  facing = 1,
  scale = 1,
  alpha = 1,
}) {
  const entry = getReadySpriteAsset(spriteKey);
  if (!entry) return { drawn: false, drawW: 0, drawH: 0 };

  const { img, source, meta, metrics } = entry;
  const drawSrc = source || img;
  const safeRow = Math.max(0, Math.min(metrics.rows - 1, row));
  const col = ((frameIdx % metrics.cols) + metrics.cols) % metrics.cols;
  const rb = metrics.rowBounds[safeRow];

  const sw = metrics.fixedSw;
  const sx = Math.max(0, Math.min(metrics.w - sw, Math.round(col * metrics.cellW + (metrics.cellW - sw) * 0.5)));
  const sy = rb.sy;
  const sh = rb.sh;

  const baseH = Array.isArray(meta.rowWorldH)
    ? (meta.rowWorldH[safeRow] || 72)
    : (meta.baseWorldH || 84);
  const drawH = baseH * scale;
  const drawW = drawH * (sw / sh);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (alpha < 0.999) ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (facing < 0) ctx.scale(-1, 1);
  // Đặt chân đơn vị sát mốc y (dư 3px cho bóng đổ dưới móng/chân)
  ctx.drawImage(drawSrc, sx, sy, sw, sh, -drawW * 0.5, -drawH + 3 * scale, drawW, drawH);
  ctx.restore();

  return { drawn: true, drawW, drawH };
}

/**
 * Tính quy mô scale (0.9 / 1.0 / 1.12) theo tổng quân số của đạo quân.
 */
export function getConvoyScaleByTroops(troops) {
  const n = Math.max(0, Number(troops || 0));
  if (n <= 30) return 0.9;
  if (n <= 80) return 1.0;
  return 1.12;
}

/**
 * Phân tích thành phần binh chủng & quy mô quân số để tạo danh sách các slot hiển thị
 * đúng quy chuẩn chiến thuật:
 * - Tướng dẫn đầu (nếu có) đi ngay phía trước đội hình.
 * - Thuần 1 binh chủng: <=30 (1 sprite), 31–80 (2 sprite nối đuôi), >80 (3 sprite tam giác).
 * - Mix 2 binh chủng (Kỵ -> Bộ -> Cung -> Xe): <=80 (2 sprite lệch nhau), >80 (3 sprite: đông hơn 2, ít hơn 1).
 * - Mix 3–4 binh chủng: 1 sprite đội hình (small/medium/large) + nếu có SIEGE thì thêm 1 Xe công thành đi chốt hậu.
 */
export function planConvoyFormation(convoy) {
  const totalTroops = Math.max(1, Math.floor(Number(convoy?.troops || 1)));
  const sizeScale = getConvoyScaleByTroops(totalTroops);
  const hasGeneral = Boolean(convoy?.general);

  // Xác định danh sách binh chủng thực tế có mặt trong đạo quân theo thứ tự Kỵ -> Bộ -> Cung -> Xe
  const counts = { CAVALRY: 0, INFANTRY: 0, ARCHER: 0, SIEGE: 0 };
  const rawUnits = (!convoy?.isBandit && convoy?.units && typeof convoy.units === 'object') ? convoy.units : null;
  const activeTypes = [];

  if (rawUnits) {
    for (let i = 0; i < TACTICAL_UNIT_ORDER.length; i += 1) {
      const uType = TACTICAL_UNIT_ORDER[i];
      const cnt = Number(rawUnits[uType] || 0);
      if (cnt >= 0.5) {
        counts[uType] = cnt;
        activeTypes.push(uType);
      }
    }
  }

  if (activeTypes.length === 0) {
    const fallbackType = (!convoy?.isBandit && convoy?.dominantUnit && TROOP_ROW_INDEX[convoy.dominantUnit] !== undefined)
      ? convoy.dominantUnit
      : 'INFANTRY';
    counts[fallbackType] = totalTroops;
    activeTypes.push(fallbackType);
  }

  const troopBackShift = hasGeneral ? -16 : 0;
  const slots = [];

  if (activeTypes.length === 1) {
    // 1. Thuần 1 binh chủng
    const u = activeTypes[0];
    const row = TROOP_ROW_INDEX[u] ?? 0;
    if (totalTroops <= 30) {
      slots.push({ spriteKey: 'TROOPS_4X6', row, unitId: u, fwd: troopBackShift, side: 0, phaseOff: 0 });
    } else if (totalTroops <= 80) {
      slots.push(
        { spriteKey: 'TROOPS_4X6', row, unitId: u, fwd: 18 + troopBackShift, side: 0, phaseOff: 0 },
        { spriteKey: 'TROOPS_4X6', row, unitId: u, fwd: -20 + troopBackShift, side: 0, phaseOff: 2 },
      );
    } else {
      slots.push(
        { spriteKey: 'TROOPS_4X6', row, unitId: u, fwd: 22 + troopBackShift, side: 0, phaseOff: 0 },
        { spriteKey: 'TROOPS_4X6', row, unitId: u, fwd: -16 + troopBackShift, side: -21, phaseOff: 2 },
        { spriteKey: 'TROOPS_4X6', row, unitId: u, fwd: -16 + troopBackShift, side: 21, phaseOff: 4 },
      );
    }
  } else if (activeTypes.length === 2) {
    // 2. Mix 2 binh chủng (đã theo thứ tự Kỵ -> Bộ -> Cung -> Xe)
    const uFront = activeTypes[0];
    const uRear = activeTypes[1];
    const rFront = TROOP_ROW_INDEX[uFront] ?? 0;
    const rRear = TROOP_ROW_INDEX[uRear] ?? 0;

    if (totalTroops <= 80) {
      slots.push(
        { spriteKey: 'TROOPS_4X6', row: rFront, unitId: uFront, fwd: 18 + troopBackShift, side: -12, phaseOff: 0 },
        { spriteKey: 'TROOPS_4X6', row: rRear, unitId: uRear, fwd: -18 + troopBackShift, side: 12, phaseOff: 3 },
      );
    } else if (counts[uFront] >= counts[uRear]) {
      // Loại đứng trước đông hơn (hoặc bằng): vẽ 2 trước lệch cánh, 1 sau
      slots.push(
        { spriteKey: 'TROOPS_4X6', row: rFront, unitId: uFront, fwd: 22 + troopBackShift, side: -15, phaseOff: 0 },
        { spriteKey: 'TROOPS_4X6', row: rFront, unitId: uFront, fwd: 10 + troopBackShift, side: 17, phaseOff: 2 },
        { spriteKey: 'TROOPS_4X6', row: rRear, unitId: uRear, fwd: -22 + troopBackShift, side: -3, phaseOff: 4 },
      );
    } else {
      // Loại đứng sau đông hơn: vẽ 1 mũi nhọn trước, 2 cánh sau
      slots.push(
        { spriteKey: 'TROOPS_4X6', row: rFront, unitId: uFront, fwd: 22 + troopBackShift, side: 0, phaseOff: 0 },
        { spriteKey: 'TROOPS_4X6', row: rRear, unitId: uRear, fwd: -15 + troopBackShift, side: -19, phaseOff: 2 },
        { spriteKey: 'TROOPS_4X6', row: rRear, unitId: uRear, fwd: -19 + troopBackShift, side: 19, phaseOff: 4 },
      );
    }
  } else {
    // 3. Mix 3–4 binh chủng: 1 sprite đội hình quy mô + (nếu có SIEGE) thêm 1 Xe công thành đi chốt hậu
    const armyKey = totalTroops <= 30
      ? 'ARMY_SMALL'
      : totalTroops <= 80
        ? 'ARMY_MEDIUM'
        : 'ARMY_LARGE';
    const hasSiege = counts.SIEGE >= 0.5;

    if (hasSiege) {
      slots.push(
        { spriteKey: armyKey, row: 0, unitId: 'MIXED', fwd: 10 + troopBackShift, side: 0, phaseOff: 0, isArmyBlock: true },
        { spriteKey: 'TROOPS_4X6', row: TROOP_ROW_INDEX.SIEGE, unitId: 'SIEGE', fwd: -36 + troopBackShift, side: 0, phaseOff: 2 },
      );
    } else {
      slots.push(
        { spriteKey: armyKey, row: 0, unitId: 'MIXED', fwd: troopBackShift, side: 0, phaseOff: 0, isArmyBlock: true },
      );
    }
  }

  return {
    sizeScale,
    activeTypes,
    hasGeneral,
    generalFwd: 36,
    slots,
  };
}
