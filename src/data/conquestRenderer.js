import { tr } from '../i18n/runtime.js';
import { CITY_TIER_RULES, CONQUEST_CONSTANTS, GENERAL_GARRISON_BUFFS } from './conquestEngine.js';
import { ALL_PLAYABLE_HERO_BY_ID, HERO_ARCHETYPES, HERO_RARITY_META } from './generalsRoster.data.js';
import {
  drawCanvasGeneralBanner,
  drawCanvasSupplyWagon,
  drawCanvasUnitSeal,
  drawCanvasUnitSprite,
} from '../components/icons/canvasIcons.js';
import {
  TROOP_ROW_INDEX,
  computeNodeVisualBox,
  computeWalkFrameIndex,
  drawSpriteSheetFrame,
  getReadyNodeAsset,
  planConvoyFormation,
  resolveGeneralSpriteKey,
} from './battleAssetManager.js';

// ===== BỘ SPRITE CACHE SIÊU NÉT CHO BỘ BINH, KỴ BINH, VÕ TƯỚNG & XE PHÁO TAM QUỐC =====
// Giới hạn DPR và số lượng offscreen canvas trên Mobile để tránh vượt trần bộ nhớ GPU iOS Safari / Android Chrome gây đen màn hình!
const IS_MOBILE_RENDER =
  typeof window !== 'undefined' &&
  (window.innerWidth <= 960 || 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);
const UNIT_SPRITE_DPR = IS_MOBILE_RENDER ? 1.25 : 2;
const generalSpriteCache = new Map();
const heroPortraitImgCache = new Map();
const heroMedallionCache = new Map();

function getHeroPortraitMedallion(heroId, portraitUrl, borderColor, isApprentice = false) {
  if (typeof document === 'undefined' || !portraitUrl) return null;
  const cacheKey = `${heroId || portraitUrl}|${borderColor}|${isApprentice ? 1 : 0}`;
  const existing = heroMedallionCache.get(cacheKey);
  if (existing) return existing;

  let img = heroPortraitImgCache.get(portraitUrl);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = portraitUrl;
    heroPortraitImgCache.set(portraitUrl, img);
  }
  if (!img.complete || !img.naturalWidth) return null;

  // Vẽ sẵn huy hiệu chân dung tròn 48x48 ĐÚNG 1 LẦN (0ms clip mỗi frame 60fps, không dùng roundRect/shadowBlur!)
  const size = 48;
  const half = size / 2;
  const r = 20;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  if (!c) return null;

  c.save();
  c.beginPath();
  c.arc(half, half, r + 2.5, 0, Math.PI * 2);
  c.fillStyle = 'rgba(7, 10, 18, 0.94)';
  c.fill();

  c.beginPath();
  c.arc(half, half, r, 0, Math.PI * 2);
  c.clip();
  c.drawImage(img, half - r, half - r, r * 2, r * 2);
  c.restore();

  // Viền phẩm chất / tập sự sắc nét
  c.beginPath();
  c.arc(half, half, r + 0.8, 0, Math.PI * 2);
  c.strokeStyle = borderColor || (isApprentice ? '#d6a45a' : '#facc15');
  c.lineWidth = isApprentice ? 2.2 : 2.8;
  c.stroke();

  if (heroMedallionCache.size > 64) heroMedallionCache.clear();
  heroMedallionCache.set(cacheKey, canvas);
  return canvas;
}
const infantrySpriteCache = new Map();
const cavalrySpriteCache = new Map();
const unitSpriteCache = new Map();

function releaseOffscreenCanvas(c) {
  if (!c) return;
  try {
    c.width = 0;
    c.height = 0;
  } catch {
    // ignore
  }
}

function getOrBuildSprite(cache, key, w, h, maxEntries, drawFn) {
  if (typeof document === 'undefined') return null;
  let entry = cache.get(key);
  if (!entry) {
    const cap = IS_MOBILE_RENDER ? Math.max(16, Math.round(maxEntries * 0.35)) : maxEntries;
    const c = document.createElement('canvas');
    c.width = Math.round(w * UNIT_SPRITE_DPR);
    c.height = Math.round(h * UNIT_SPRITE_DPR);
    const sctx = c.getContext('2d');
    if (sctx) {
      sctx.scale(UNIT_SPRITE_DPR, UNIT_SPRITE_DPR);
      sctx.imageSmoothingEnabled = true;
      drawFn(sctx, w / 2, h / 2);
    }
    if (cache.size >= cap) {
      const oldestKey = cache.keys().next().value;
      const oldestEntry = cache.get(oldestKey);
      releaseOffscreenCanvas(oldestEntry?.canvas);
      cache.delete(oldestKey);
    }
    entry = { canvas: c, w, h };
    cache.set(key, entry);
  }
  return entry;
}

export function clearConquestRendererCaches() {
  for (const cache of [
    generalSpriteCache,
    heroMedallionCache,
    infantrySpriteCache,
    cavalrySpriteCache,
    unitSpriteCache,
    citadelSpriteCache,
    cannonSpriteCache,
    crossbowSpriteCache,
  ]) {
    for (const entry of cache.values()) {
      releaseOffscreenCanvas(entry?.canvas);
    }
    cache.clear();
  }
}

/**
 * Vẽ 1 khung hình (0..3) của Võ Tướng Tam Quốc (Kỵ Mã / Bộ Tướng) vào tọa độ tâm (0, 0) để cache sprite 2×!
 */
function renderGeneralFrame(ctx, role, color, facing, isMarching, frameIdx) {
  const rad = (frameIdx / 4) * Math.PI * 2;
  const gallop = isMarching ? Math.sin(rad) : Math.sin(rad) * 0.22;
  const gallop2 = isMarching ? Math.cos(rad) : Math.cos(rad) * 0.18;
  const capeWave = Math.sin(rad + 0.6) * (isMarching ? 3.0 : 1.6);
  const swing = Math.sin(rad);
  const isMounted = ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'HAU_UNG'].includes(role);
  const bodyY = isMounted ? -8 : -4;
  const trimGold = '#f4d27a';
  const darkColor = shadeHex(color, -0.42);
  const lightColor = shadeHex(color, 0.34);

  // 1. Chiến mã Tam Quốc (4 chân gập khớp theo chu kỳ vó ngựa 4 nhịp + giáp trán đồng + thảm yên màu phe)
  if (isMounted) {
    const horseMain = role === 'CHU_CONG' ? '#f5f0e4' : role === 'DAI_TUONG' ? '#7a2219' : role === 'TIEN_PHONG' ? '#9e5c2e' : '#6c5138';
    const horseShade = role === 'CHU_CONG' ? '#c8bfa9' : role === 'DAI_TUONG' ? '#4a120d' : role === 'TIEN_PHONG' ? '#633517' : '#453323';
    const maneCol = role === 'CHU_CONG' ? '#e0cca0' : '#211711';

    // Đuôi ngựa uốn cong bay mềm theo nhịp phi
    ctx.strokeStyle = maneCol;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-facing * 12, 2);
    ctx.quadraticCurveTo(-facing * 19, 3 + capeWave * 0.5, -facing * 22, 10 + capeWave);
    ctx.stroke();

    const drawHorseLeg = (hipX, hipY, swingA, col) => {
      const kneeX = hipX + facing * (swingA * 4.8 + 1.5);
      const kneeY = hipY + 5.2;
      const hoofX = kneeX + facing * (swingA * 4.0 - 1.2);
      const hoofY = 14.8 - Math.max(0, swingA) * 2.6;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.quadraticCurveTo(kneeX, kneeY, hoofX, hoofY);
      ctx.stroke();
      ctx.fillStyle = '#1c1510';
      ctx.beginPath(); ctx.arc(hoofX, hoofY, 1.7, 0, Math.PI * 2); ctx.fill();
    };
    drawHorseLeg(-facing * 8, 5, -gallop, horseShade);
    drawHorseLeg(facing * 6, 5, gallop2, horseShade);

    // Thân ngựa săn chắc + cổ cong oai vệ
    ctx.fillStyle = horseMain;
    ctx.strokeStyle = '#241810';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-facing * 13, 2);
    ctx.quadraticCurveTo(-facing * 14, -3, -facing * 4, -2);
    ctx.quadraticCurveTo(facing * 5, -3, facing * 10, -2);
    ctx.quadraticCurveTo(facing * 14, 1, facing * 12, 6);
    ctx.quadraticCurveTo(facing * 4, 9, -facing * 5, 8);
    ctx.quadraticCurveTo(-facing * 13, 8, -facing * 13, 2);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(facing * 6, 0);
    ctx.quadraticCurveTo(facing * 11, -9, facing * 15, -11);
    ctx.lineTo(facing * 20.5, -6);
    ctx.quadraticCurveTo(facing * 19, -3, facing * 16, -3);
    ctx.lineTo(facing * 12, 4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Bờm ngựa & giáp trán đồng vàng + dây cương
    ctx.strokeStyle = maneCol;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(facing * 14, -11);
    ctx.quadraticCurveTo(facing * 9, -8, facing * 5, -2);
    ctx.stroke();
    ctx.fillStyle = trimGold;
    ctx.beginPath(); ctx.arc(facing * 16.5, -8.5, 1.9, 0, Math.PI * 2); ctx.fill();

    drawHorseLeg(-facing * 6, 6, gallop, horseMain);
    drawHorseLeg(facing * 8, 5.5, -gallop2, horseMain);
    ctx.lineCap = 'butt';

    // Thảm yên chiến bào thêu viền vàng đồng bộ màu phe
    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffdf7e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-facing * 8, -2);
    ctx.lineTo(facing * 6, -2);
    ctx.lineTo(facing * 7, 6.5);
    ctx.quadraticCurveTo(0, 8.5, -facing * 7, 6.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    // Bộ tướng / Quân sư: bước chân uyển chuyển 4 nhịp
    const step = gallop * 4.8;
    ctx.strokeStyle = '#241c16';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.5, 5); ctx.quadraticCurveTo(-3 + step * 0.5, 9, -3.5 + step, 14.5);
    ctx.moveTo(2.5, 5); ctx.quadraticCurveTo(3 - step * 0.5, 9, 3.5 - step, 14.5);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // 2. Áo choàng lụa dài bay mềm sau lưng (đồng bộ màu phe)
  ctx.fillStyle = role === 'CHU_CONG' ? mixHex('#d99a26', color, 0.35) : color;
  ctx.strokeStyle = 'rgba(255, 232, 165, 0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-facing * 2, bodyY - 5);
  ctx.bezierCurveTo(-facing * 10, bodyY - 3 + capeWave * 0.4, -facing * 16, bodyY + 1 + capeWave, -facing * 20, bodyY + 7.5 + capeWave);
  ctx.quadraticCurveTo(-facing * 12, bodyY + 11.5 + capeWave * 0.6, -facing * 3, bodyY + 6);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // 3. Thân chiến giáp Hán Triều có cầu vai đồng, vảy giáp & đai lưng vàng
  if (role === 'PHO_TUONG_2') {
    ctx.fillStyle = '#eef7f1';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, bodyY - 5);
    ctx.lineTo(5, bodyY - 5);
    ctx.quadraticCurveTo(8, bodyY + 2, 7.5, bodyY + 10);
    ctx.quadraticCurveTo(0, bodyY + 12, -7.5, bodyY + 10);
    ctx.quadraticCurveTo(-8, bodyY + 2, -5, bodyY - 5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-4, bodyY - 4); ctx.lineTo(4, bodyY + 4); ctx.stroke();
  } else {
    const armorGrad = ctx.createLinearGradient(0, bodyY - 6, 0, bodyY + 9);
    armorGrad.addColorStop(0, lightColor);
    armorGrad.addColorStop(0.55, color);
    armorGrad.addColorStop(1, darkColor);
    ctx.fillStyle = armorGrad;
    ctx.strokeStyle = '#ffe9a6';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-6.5, bodyY - 4.5);
    ctx.quadraticCurveTo(0, bodyY - 6.5, 6.5, bodyY - 4.5);
    ctx.lineTo(5, bodyY + 2.5);
    ctx.lineTo(7, bodyY + 8);
    ctx.quadraticCurveTo(0, bodyY + 9.5, -7, bodyY + 8);
    ctx.lineTo(-5, bodyY + 2.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#e5bd5a';
    ctx.beginPath();
    ctx.ellipse(-5.5, bodyY - 3.5, 3.2, 2.4, -0.3, 0, Math.PI * 2);
    ctx.ellipse(5.5, bodyY - 3.5, 3.2, 2.4, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-4.5, bodyY + 1.5, 9, 2.2);
  }

  // 4. Đầu + Mũ trụ / Mũ Miện / Gia Cát Cân + Lông Trĩ Vĩ
  ctx.fillStyle = '#f5cfa8';
  ctx.strokeStyle = '#5c3c24';
  ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.arc(0, bodyY - 10, 4.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  if (role === 'CHU_CONG') {
    ctx.fillStyle = '#382212';
    ctx.beginPath(); ctx.arc(0, bodyY - 11.5, 5.1, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#9e6b14';
    ctx.lineWidth = 1.1;
    ctx.fillRect(-8, bodyY - 17, 16, 3.2);
    ctx.strokeRect(-8, bodyY - 17, 16, 3.2);
    ctx.strokeStyle = '#fff3b8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-6, bodyY - 14); ctx.lineTo(-6, bodyY - 10);
    ctx.moveTo(6, bodyY - 14); ctx.lineTo(6, bodyY - 10);
    ctx.stroke();
  } else if (role === 'PHO_TUONG_2') {
    ctx.fillStyle = '#243038';
    ctx.strokeStyle = '#8ef5be';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-5.5, bodyY - 11);
    ctx.lineTo(-4.5, bodyY - 17);
    ctx.lineTo(4.5, bodyY - 17);
    ctx.lineTo(5.5, bodyY - 11);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = '#3c4552';
    ctx.strokeStyle = '#e8c468';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, bodyY - 11.5, 5.4, Math.PI * 0.92, Math.PI * 2.08);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (role === 'DAI_TUONG') {
      ctx.strokeStyle = '#ff5436';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(0, bodyY - 16.5);
      ctx.quadraticCurveTo(-facing * 8, bodyY - 25 + capeWave * 0.4, -facing * 16, bodyY - 17 + capeWave);
      ctx.moveTo(0, bodyY - 16.5);
      ctx.quadraticCurveTo(-facing * 4, bodyY - 26 + capeWave * 0.5, -facing * 12, bodyY - 22 + capeWave);
      ctx.stroke();
    } else if (role === 'TIEN_PHONG' || role === 'HAU_UNG') {
      ctx.strokeStyle = role === 'TIEN_PHONG' ? '#ff4b36' : '#ffd86b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, bodyY - 16.5);
      ctx.quadraticCurveTo(-facing * 7, bodyY - 21 + capeWave * 0.5, -facing * 12, bodyY - 13 + capeWave);
      ctx.stroke();
    }
  }

  // 5. Vũ khí đặc trưng từng vị tướng
  if (role === 'CHU_CONG') {
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(facing * 5, bodyY - 1);
    ctx.lineTo(facing * 16, bodyY - 16 + swing * 2.2);
    ctx.stroke();
    ctx.strokeStyle = '#e5a92e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(facing * 3, bodyY - 4);
    ctx.lineTo(facing * 9, bodyY - 1);
    ctx.stroke();
  } else if (role === 'DAI_TUONG') {
    const ang = swing * 0.48;
    ctx.save();
    ctx.translate(facing * 5, bodyY - 1);
    ctx.rotate(facing > 0 ? ang - 0.45 : Math.PI - ang + 0.45);
    ctx.strokeStyle = '#a87638';
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(17, 0); ctx.stroke();
    ctx.fillStyle = '#eef6ff';
    ctx.strokeStyle = '#ff9838';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(15, -1.5);
    ctx.quadraticCurveTo(23, -8, 29, -2);
    ctx.quadraticCurveTo(23, 5, 15, 2.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (role === 'TIEN_PHONG') {
    const ty = bodyY - 2 + swing * 1.6;
    ctx.strokeStyle = '#c49852';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-facing * 8, bodyY + 1); ctx.lineTo(facing * 26, ty); ctx.stroke();
    ctx.fillStyle = '#e6fbff';
    ctx.beginPath();
    ctx.moveTo(facing * 24, ty - 2.6);
    ctx.lineTo(facing * 35, ty);
    ctx.lineTo(facing * 24, ty + 2.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ff4b36';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(facing * 23, ty); ctx.lineTo(facing * 20, ty + 5 + capeWave * 0.4); ctx.stroke();
  } else if (role === 'PHO_TUONG_1') {
    ctx.fillStyle = darkColor;
    ctx.strokeStyle = '#9ce6ff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(facing * 5, bodyY - 8);
    ctx.quadraticCurveTo(facing * 14, bodyY - 5, facing * 13, bodyY + 5);
    ctx.quadraticCurveTo(facing * 9, bodyY + 12, facing * 4, bodyY + 8);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe082';
    ctx.beginPath(); ctx.arc(facing * 9, bodyY + 1, 2.3, 0, Math.PI * 2); ctx.fill();
  } else if (role === 'PHO_TUONG_2') {
    ctx.save();
    ctx.translate(facing * 5, bodyY);
    ctx.rotate(swing * 0.42);
    ctx.fillStyle = '#f6fff9';
    ctx.strokeStyle = '#7ef5b4';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 12.5, -0.78, 0.78);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (role === 'HAU_UNG') {
    ctx.strokeStyle = '#f2c86b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(facing * 7, bodyY - 1, 10.5, facing > 0 ? -1.1 : Math.PI - 1.1, facing > 0 ? 1.1 : Math.PI + 1.1);
    ctx.stroke();
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(facing * 3, bodyY - 1);
    ctx.lineTo(facing * (18 + Math.abs(swing) * 2.5), bodyY - 1);
    ctx.stroke();
  }
}

/**
 * Vẽ Võ Tướng bằng bộ sprite 2D cổ điển 6 khung hình (/assets/sprites/sprite_general_*_6f.webp),
 * khóa tốc độ bước vó ngựa 8–10 FPS, tự lật ngang scaleX(-1) khi đi phải sang trái, có fallback an toàn.
 */
export function drawGeneralUnit(ctx, general, x, y, ux, uy, color, elapsed, scale = 1, isMarching = false) {
  if (!general) return;
  const role = general.role || 'DAI_TUONG';
  const heroObj = general.heroId ? ALL_PLAYABLE_HERO_BY_ID[general.heroId] : null;
  const archCode = general.archetype || heroObj?.archetype || null;
  const archMeta = archCode ? HERO_ARCHETYPES[archCode] : null;
  const isApprentice = Boolean(general.isApprentice || heroObj?.isApprentice);
  const rarMeta = HERO_RARITY_META[general.rarity || heroObj?.rarity] || HERO_RARITY_META.SR;
  const portraitUrl = general.portrait || heroObj?.portrait || null;
  const hp = Math.max(0, Number(general.hp ?? general.maxHp ?? 100));
  const maxHp = Math.max(1, Number(general.maxHp ?? 120));
  const hpRatio = Math.max(0, Math.min(1, hp / maxHp));
  const facing = ux < -0.05 ? -1 : 1;
  const phase = (general.name?.charCodeAt(0) || 7) * 0.65;
  // Chọn ngoại hình chiến mã di chuyển theo Hệ/Tập Sự của từng tướng (không chỉ cứng theo chức vụ!)
  const archSpriteRole = isApprentice
    ? 'PHO_TUONG_1'
    : archCode === 'XUNG_KICH'
      ? 'TIEN_PHONG'
      : archCode === 'MUU_LUOC'
        ? 'CHU_CONG'
        : archCode === 'KIEN_THU'
          ? 'DAI_TUONG'
          : archCode === 'HAU_CAN'
            ? 'HAU_UNG'
            : role;
  const spriteKey = resolveGeneralSpriteKey(archSpriteRole);
  const frame6 = isMarching ? computeWalkFrameIndex(elapsed, phase, 9.2, 6) : 0;

  // Bóng đổ mềm & vòng ấn tướng màu phe + hào quang hệ khắc chế dưới chân chiến mã
  const footY = y + 14 * scale;
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(x, footY, 22 * scale, 8 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = color || '#e8c474';
  ctx.lineWidth = Math.max(2, 2.6 * scale);
  ctx.beginPath();
  ctx.ellipse(x, footY, 24 * scale, 9 * scale, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = isApprentice ? 'rgba(214, 164, 90, 0.72)' : (archMeta?.color || 'rgba(255, 226, 132, 0.78)');
  ctx.lineWidth = Math.max(1.4, 1.8 * scale);
  ctx.beginPath();
  ctx.ellipse(x, footY, 28 * scale, 10.8 * scale, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const drawnRes = drawSpriteSheetFrame(ctx, {
    spriteKey,
    row: 0,
    frameIdx: frame6,
    x,
    y: footY,
    facing,
    scale: isApprentice ? scale * 0.92 : scale,
  });

  if (!drawnRes.drawn) {
    // Fallback vector nhẹ trong tích tắc đầu nếu ảnh .webp đang giải mã
    const frame4 = frame6 & 3;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const key = `${archSpriteRole}|${color}|${facing}|${isMarching ? 1 : 0}|${frame4}`;
    const sprite = getOrBuildSprite(generalSpriteCache, key, 80, 72, 96, (sctx, ox, oy) => {
      sctx.save();
      sctx.translate(ox, oy + 6);
      renderGeneralFrame(sctx, archSpriteRole, color, facing, isMarching, frame4);
      sctx.restore();
    });
    if (sprite) {
      ctx.drawImage(sprite.canvas, -sprite.w / 2, -sprite.h / 2 - 6, sprite.w, sprite.h);
    } else {
      renderGeneralFrame(ctx, archSpriteRole, color, facing, isMarching, frame4);
    }
    ctx.restore();
  } else if (isMarching) {
    // Bụi vó ngựa nhẹ phía sau khi tướng xuất kích
    const dustAlpha = 0.2 + (frame6 % 2) * 0.12;
    ctx.fillStyle = `rgba(218, 194, 148, ${dustAlpha})`;
    ctx.beginPath();
    ctx.arc(x - facing * 18 * scale, footY - 2 * scale, (3.2 + (frame6 % 2)) * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Thanh máu HP + Huy hiệu Chân Dung Tướng di chuyển mượt 60fps (pre-cached offscreen)
  const barW = Math.round(40 * scale);
  const barH = Math.max(4, Math.round(4.5 * scale));
  const topH = drawnRes.drawn ? drawnRes.drawH : 52 * scale;
  const barY = Math.round(footY - topH - 7 * scale);
  ctx.fillStyle = 'rgba(8, 6, 4, 0.88)';
  ctx.fillRect(x - barW / 2 - 1, barY - 1, barW + 2, barH + 2);
  ctx.fillStyle = general.recovering ? '#c978ff' : hpRatio > 0.55 ? '#5ef296' : hpRatio > 0.28 ? '#ffd24d' : '#ff5a47';
  ctx.fillRect(x - barW / 2, barY, Math.round(barW * hpRatio), barH);

  // Vẽ huy hiệu chân dung tròn & bảng tên nhỏ ngay trên thanh HP để nhận ra ngay tướng nào đang di chuyển!
  const medallion = getHeroPortraitMedallion(general.heroId || heroObj?.id, portraitUrl, rarMeta.color, isApprentice);
  if (medallion) {
    const medSize = Math.round(28 * scale);
    const medY = Math.round(barY - medSize - 3 * scale);
    ctx.drawImage(medallion, Math.round(x - medSize / 2), medY, medSize, medSize);
    // Bảng tên rút gọn ngay trên chân dung khi đang hành quân
    if (isMarching && general.name) {
      const label = `${isApprentice ? '🔰' : (archMeta?.icon || '')}${general.name}`;
      ctx.font = `700 ${Math.max(10, Math.round(11 * scale))}px system-ui, sans-serif`;
      const tw = ctx.measureText(label).width;
      const padX = 5;
      const boxW = Math.round(tw + padX * 2);
      const boxH = Math.max(14, Math.round(15 * scale));
      const boxY = medY - boxH - 2;
      ctx.fillStyle = 'rgba(7, 11, 20, 0.84)';
      ctx.fillRect(Math.round(x - boxW / 2), boxY, boxW, boxH);
      ctx.strokeStyle = isApprentice ? '#d6a45a' : (rarMeta.color || '#facc15');
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x - boxW / 2) + 0.5, boxY + 0.5, boxW - 1, boxH - 1);
      ctx.fillStyle = isApprentice ? '#fde68a' : '#fff8e1';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, boxY + boxH / 2 + 0.5);
    }
  }
}

/**
 * Vẽ 1 khung hình (0..3) Bộ Binh Hán Triều sắc nét (giáp vảy đồng, khăn choàng bay, mũ trụ mào lông, khiên lục giác màu phe, trường mâu/họa kích) để cache sprite 2×!
 */
function renderInfantryFrame(ctx, color, facing, isBandit, frameIdx) {
  const rad = (frameIdx / 4) * Math.PI * 2;
  const legSwing = Math.sin(rad) * 4.2;
  const hop = Math.abs(Math.sin(rad)) * 1.5;
  const scarfWave = Math.sin(rad + 0.8) * 2.4;
  const darkCol = shadeHex(color, -0.42);
  const lightCol = shadeHex(color, 0.34);

  // Bóng đổ mềm dưới chân
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 7.6, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2 chân bước chạy cong đầu gối + ủng da chiến binh
  ctx.strokeStyle = '#251d17';
  ctx.lineWidth = 2.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-1.8, 2.5 - hop);
  ctx.quadraticCurveTo(-1.5 + legSwing * facing * 0.6, 5.8 - hop * 0.4, -2 + legSwing * facing, 9.5);
  ctx.moveTo(1.8, 2.5 - hop);
  ctx.quadraticCurveTo(1.5 - legSwing * facing * 0.6, 5.8 - hop * 0.4, 2 - legSwing * facing, 9.5);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // Dải khăn choàng cổ bay phất phơ
  ctx.strokeStyle = isBandit ? '#ff9d3b' : '#ffe38c';
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-facing * 2, -6.5 - hop);
  ctx.quadraticCurveTo(-facing * 7.5, -6 - hop + scarfWave * 0.5, -facing * 11, -3.2 - hop + scarfWave);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // Trường Mâu / Họa Kích chĩa hướng tiến quân có mũi thép & tua lụa đỏ
  ctx.strokeStyle = '#b88c4b';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-facing * 8, -1.2 - hop);
  ctx.lineTo(facing * 17, -4.5 - hop);
  ctx.stroke();
  ctx.fillStyle = '#f2f8ff';
  ctx.beginPath();
  ctx.moveTo(facing * 15, -6.2 - hop);
  ctx.lineTo(facing * 24, -5.0 - hop);
  ctx.lineTo(facing * 15, -2.8 - hop);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e83d2c';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(facing * 14, -4.2 - hop);
  ctx.lineTo(facing * 12, 0.2 - hop + scarfWave * 0.3);
  ctx.stroke();

  // Thân giáp Hán Triều (gradient tạo khối 2.5D đồng bộ màu phe)
  const tunicGrad = ctx.createLinearGradient(0, -8 - hop, 0, 5 - hop);
  tunicGrad.addColorStop(0, lightCol);
  tunicGrad.addColorStop(0.55, color);
  tunicGrad.addColorStop(1, darkCol);
  ctx.fillStyle = tunicGrad;
  ctx.strokeStyle = '#20160d';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-4.8, -6.8 - hop);
  ctx.quadraticCurveTo(0, -8.4 - hop, 4.8, -6.8 - hop);
  ctx.lineTo(3.8, -1.5 - hop);
  ctx.lineTo(5.4, 3.8 - hop);
  ctx.quadraticCurveTo(0, 5.2 - hop, -5.4, 3.8 - hop);
  ctx.lineTo(-3.8, -1.5 - hop);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Cầu vai & đai lưng đồng vàng
  ctx.fillStyle = '#e8c160';
  ctx.fillRect(-3.8, -1.8 - hop, 7.6, 1.7);
  ctx.beginPath();
  ctx.arc(-4.2, -5.8 - hop, 1.8, 0, Math.PI * 2);
  ctx.arc(4.2, -5.8 - hop, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Khiên Hán cổ lục giác sơn màu phe + viền đồng vàng + đinh khiên
  ctx.fillStyle = mixHex('#2e2014', color, 0.45);
  ctx.strokeStyle = '#f2d07a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(facing * 3.0, -6.2 - hop);
  ctx.lineTo(facing * 8.2, -4.2 - hop);
  ctx.lineTo(facing * 7.8, 1.8 - hop);
  ctx.lineTo(facing * 4.2, 4.2 - hop);
  ctx.lineTo(facing * 2.2, 1.0 - hop);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd978';
  ctx.beginPath(); ctx.arc(facing * 5.3, -1.2 - hop, 1.4, 0, Math.PI * 2); ctx.fill();

  // Đầu + Mũ trụ giáp thép viền đồng + mào lông bay
  ctx.fillStyle = '#f5cfa8';
  ctx.beginPath(); ctx.arc(0, -10.8 - hop, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#485260';
  ctx.strokeStyle = '#e2be6c';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, -12.0 - hop, 4.2, Math.PI * 0.92, Math.PI * 2.08);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = isBandit ? '#ff9d3b' : '#ff5638';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -16.0 - hop);
  ctx.quadraticCurveTo(-facing * 3.8, -18.6 - hop, -facing * 6.5, -14.5 - hop + scarfWave * 0.45);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

/**
 * Vẽ 1 khung hình (0..3) Kỵ Binh Khinh Kỵ Tam Quốc (ngựa phi nước đại 4 nhịp + kỵ sĩ mặc giáp màu phe + trường thương) để cache sprite 2×!
 */
function renderCavalryFrame(ctx, color, facing, isBandit, frameIdx) {
  const rad = (frameIdx / 4) * Math.PI * 2;
  const g1 = Math.sin(rad);
  const g2 = Math.cos(rad);
  const hop = Math.abs(g1) * 1.4;
  const horseCol = isBandit ? '#59422e' : '#855331';
  const horseDark = isBandit ? '#38291d' : '#54321b';

  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 12.5, 13, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();

  const leg = (hx, hy, sw, col) => {
    const kx = hx + facing * (sw * 3.8 + 1.1);
    const ky = hy + 4.0;
    const fx = kx + facing * (sw * 3.2 - 0.9);
    const fy = 12.2 - Math.max(0, sw) * 2.2;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hy - hop * 0.4); ctx.quadraticCurveTo(kx, ky, fx, fy); ctx.stroke();
  };
  leg(-facing * 6.5, 3.5, -g1, horseDark);
  leg(facing * 5.0, 3.5, g2, horseDark);

  // Đuôi & thân ngựa
  ctx.strokeStyle = '#1e140e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-facing * 10, 1 - hop);
  ctx.quadraticCurveTo(-facing * 15, 2 - hop, -facing * 17, 7 + g1 * 1.5);
  ctx.stroke();

  ctx.fillStyle = horseCol;
  ctx.strokeStyle = '#241710';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 2 - hop, 10.5, 4.8, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(facing * 5, -0.5 - hop);
  ctx.quadraticCurveTo(facing * 9.5, -7.5 - hop, facing * 13, -8.5 - hop);
  ctx.lineTo(facing * 16.5, -4.5 - hop);
  ctx.lineTo(facing * 10, 2.5 - hop);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  leg(-facing * 5.0, 4.5, g1, horseCol);
  leg(facing * 6.5, 4.0, -g2, horseCol);
  ctx.lineCap = 'butt';

  // Yên ngựa & Kỵ sĩ giáp màu phe
  ctx.fillStyle = color;
  ctx.strokeStyle = '#f4d27a';
  ctx.lineWidth = 1.2;
  ctx.fillRect(-5, -2.5 - hop, 10, 5.5);
  ctx.strokeRect(-5, -2.5 - hop, 10, 5.5);

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-4, -10 - hop); ctx.lineTo(4, -10 - hop);
  ctx.lineTo(5, -2 - hop); ctx.lineTo(-5, -2 - hop);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Đầu & mũ kỵ binh
  ctx.fillStyle = '#f5cfa8';
  ctx.beginPath(); ctx.arc(0, -13.5 - hop, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3f4854';
  ctx.beginPath(); ctx.arc(0, -14.5 - hop, 3.6, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();

  // Trường thương kỵ binh + cờ đuôi nhỏ
  ctx.strokeStyle = '#c49852';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-facing * 6, -6 - hop); ctx.lineTo(facing * 21, -9 - hop); ctx.stroke();
  ctx.fillStyle = '#eef8ff';
  ctx.beginPath();
  ctx.moveTo(facing * 19, -10.8 - hop); ctx.lineTo(facing * 27, -9.2 - hop); ctx.lineTo(facing * 19, -7.2 - hop);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(facing * 18, -8.8 - hop); ctx.lineTo(facing * 13, -5.8 - hop); ctx.lineTo(facing * 16, -3.8 - hop);
  ctx.closePath(); ctx.fill();
}

/**
 * Vẽ ĐỘI QUÂN HÀNH QUÂN & XE LƯƠNG bằng bộ sprite 2D cổ điển 6 khung hình (.webp):
 * - Tướng dẫn đầu (nếu có) đi mũi nhọn phía trước.
 * - Thuần 1 loại: 1 / 2 (nối đuôi) / 3 (tam giác) theo mốc <=30, 31–80, >80.
 * - Mix 2 loại (Kỵ -> Bộ -> Cung -> Xe): 2 lệch nhau (<=80) hoặc 3 (loại đông 2, loại ít 1).
 * - Mix 3–4 loại: 1 sprite đội hình (small/medium/large) + nếu có Xe công thành thì vẽ thêm 1 Xe chốt hậu.
 * - Khóa animation bước chân 8–10 FPS, nội suy vị trí 60 FPS, tự lật ngang scaleX(-1).
 */
export function drawMarchingSoldiers(ctx, c, elapsed, boosted, _totalConvoys = 1, showCount = true) {
  const jx = c.hitShake > 0 ? Math.sin(elapsed * 78 + (c.phase || 0)) * c.hitShake * 9 : 0;
  const jy = c.hitShake > 0 ? Math.cos(elapsed * 70 + (c.phase || 0)) * c.hitShake * 7 : 0;
  const cx = c.x + jx;
  const cy = c.y + jy;
  const dx = c.tx - c.x;
  const dy = c.ty - c.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const facing = dx < -0.5 ? -1 : 1;
  const factionCol = c.color || '#d8ae62';

  // === 1. ĐOÀN XE VẬN LƯƠNG (sprite_supply_6f.webp) ===
  if (c.isSupplyWagon) {
    const frameIdx = computeWalkFrameIndex(elapsed, (c.phase || 0) * 3, 8.5, 6);
    const footY = cy + 20;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx, footY, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = factionCol;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(cx, footY, 36, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const supplyRes = drawSpriteSheetFrame(ctx, {
      spriteKey: 'SUPPLY',
      row: 0,
      frameIdx,
      x: cx,
      y: footY,
      facing,
      scale: 1.44,
    });

    if (!supplyRes.drawn) {
      drawCanvasSupplyWagon(ctx, cx, cy, facing, frameIdx & 3, factionCol, c.grain || 0, 1.5);
      return;
    }

    // Nhãn số lúa gọn phía trên đoàn xe lương (không dùng ctx.roundRect để an toàn iOS Safari)
    const label = `🌾 ${Math.max(0, Math.round(c.grain || 0))}`;
    ctx.save();
    ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = Math.max(82, Math.ceil(ctx.measureText(label).width + 22));
    const by = Math.round(footY - supplyRes.drawH - 28);
    ctx.fillStyle = 'rgba(16, 12, 7, 0.92)';
    ctx.strokeStyle = factionCol;
    ctx.lineWidth = 2.6;
    ctx.fillRect(cx - tw / 2, by, tw, 28);
    ctx.strokeRect(cx - tw / 2, by, tw, 28);
    ctx.fillStyle = '#fff0b3';
    ctx.fillText(label, cx, by + 14);
    ctx.restore();
    return;
  }

  // === 2. VƯỢT SÔNG / THỦY CHIẾN TRÊN BIỂN (MÔNG XUNG / LÂU THUYỀN ĐẠI HẠM / HỎA THUYỀN!) ===
  if (c.onWater) {
    const isFireShip = Boolean(c.isFireShip || c.shipType === 'HOA_THUYEN');
    const isFlagship = !isFireShip && (c.shipType === 'LAU_THUYEN' || (!c.shipType && (c.troops >= 50 || Boolean(c.general) || c.dominantUnit === 'SIEGE')));
    const shipScale = isFireShip ? 1.48 : (isFlagship ? 1.66 : 1.42);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(shipScale, shipScale);
    ctx.translate(-cx, -cy);

    const ang = Math.atan2(uy, ux);
    const bob = Math.sin(elapsed * 4.2 + (c.phase || 0)) * 1.8;
    const oar = Math.sin(elapsed * 7.2 + (c.phase || 0)) * 0.38;
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.rotate(ang);

    // Sóng rẽ nước chữ V trắng bọt sau đuôi thuyền
    ctx.strokeStyle = isFireShip ? 'rgba(255, 196, 120, 0.78)' : 'rgba(205, 244, 255, 0.76)';
    ctx.lineWidth = isFlagship ? 3.8 : 3.0;
    ctx.beginPath();
    ctx.moveTo(-10, -14); ctx.lineTo(-38, -26);
    ctx.moveTo(-10, 14); ctx.lineTo(-38, 26);
    ctx.stroke();

    // Mái chèo đồng nhịp (Lâu Thuyền có 4 cặp mái chèo, Mông Xung 3 cặp)
    ctx.strokeStyle = '#d9b572';
    ctx.lineWidth = 2.4;
    const oarXs = isFlagship ? [-16, -6, 4, 14] : [-10, 0, 10];
    for (let oi = 0; oi < oarXs.length; oi += 1) {
      const ox = oarXs[oi];
      ctx.beginPath();
      ctx.moveTo(ox, -11); ctx.lineTo(ox - 8 + oar * 10, -23);
      ctx.moveTo(ox, 11); ctx.lineTo(ox - 8 + oar * 10, 23);
      ctx.stroke();
    }

    // Thân chiến thuyền cổ điển
    ctx.fillStyle = c.hitFlash > 0 ? '#fff5cc' : (isFireShip ? '#7a2514' : (isFlagship ? '#4b2c15' : '#5e3b1e'));
    ctx.strokeStyle = isFireShip ? '#ff9d3b' : '#e5be6a';
    ctx.lineWidth = isFlagship ? 3.0 : 2.5;
    const hullLen = isFlagship ? 36 : 32;
    const hullW = isFlagship ? 17 : 14.5;
    ctx.beginPath();
    ctx.moveTo(hullLen, 0);
    ctx.quadraticCurveTo(16, -hullW, -27, -hullW * 0.75);
    ctx.lineTo(-23, 0);
    ctx.lineTo(-27, hullW * 0.75);
    ctx.quadraticCurveTo(16, hullW, hullLen, 0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    if (isFireShip) {
      // Hỏa Thuyền: đống củi dầu bốc lửa rực cháy ngay giữa khoang tàu!
      const flick = Math.sin(elapsed * 22 + (c.phase || 0)) * 3;
      ctx.fillStyle = '#ff6b1a';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.quadraticCurveTo(2, -13 - flick * 0.4, -14, -8);
      ctx.quadraticCurveTo(-22 - flick, 0, -14, 8);
      ctx.quadraticCurveTo(2, 13 + flick * 0.4, 14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe570';
      ctx.beginPath();
      ctx.arc(0, 0, 7 + flick * 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Cánh buồm chính căng gió theo màu phe
      ctx.fillStyle = factionCol;
      ctx.strokeStyle = '#fff0b8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(4, -16);
      ctx.quadraticCurveTo(17, 0, 4, 16);
      ctx.lineTo(-5, 12);
      ctx.quadraticCurveTo(4, 0, -5, -12);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Lâu Thuyền có thêm cánh buồm mũi & lầu chỉ huy tầng 2
      if (isFlagship) {
        ctx.fillStyle = '#e5be6a';
        ctx.fillRect(-16, -7, 11, 14);
        ctx.fillStyle = factionCol;
        ctx.beginPath();
        ctx.moveTo(17, -11);
        ctx.quadraticCurveTo(25, 0, 17, 11);
        ctx.lineTo(12, 8);
        ctx.quadraticCurveTo(17, 0, 12, -8);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();

    if (!isFireShip) {
      if (c.general) {
        drawGeneralUnit(ctx, c.general, cx + ux * 8, cy - 10 + bob, ux, uy, factionCol, elapsed, 0.78, false);
      } else {
        const deckRow = TROOP_ROW_INDEX[c.dominantUnit] ?? 0;
        drawSpriteSheetFrame(ctx, {
          spriteKey: 'TROOPS_4X6',
          row: deckRow,
          frameIdx: 0,
          x: cx,
          y: cy + 4 + bob,
          facing,
          scale: 0.72,
        });
      }
    }
    const genTag = c.general ? `${GENERAL_GARRISON_BUFFS[c.general.role]?.auraTag?.slice(0, 2) || '⚔️'}` : '';
    const shipIcon = isFireShip ? '🔥' : (isFlagship ? '🚢' : '⛵');
    const badgeTxt = isFireShip ? `🔥 Hỏa Thuyền` : `${shipIcon}${genTag}${showCount ? c.troops : '?'}`;
    const bw = Math.max(104, badgeTxt.length * 22 + 34);
    const badgeY = cy - 88;
    ctx.fillStyle = isFireShip ? 'rgba(42, 12, 6, 0.96)' : 'rgba(8, 18, 28, 0.97)';
    ctx.strokeStyle = isFireShip ? '#ff8b3d' : (c.hitFlash > 0 ? '#ff6a42' : '#7ae8ff');
    ctx.lineWidth = 3.8;
    ctx.fillRect(cx - bw / 2, badgeY, bw, 48);
    ctx.strokeRect(cx - bw / 2, badgeY, bw, 48);
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isFireShip ? '#ffe28a' : '#e8fbff';
    ctx.fillText(badgeTxt, cx, badgeY + 24);
    ctx.restore();
    return;
  }

  // === 3. ĐỘI HÌNH BỘ CHIẾN TRỰC QUAN (1 LOẠI / MIX 2 LOẠI / MIX 3–4 LOẠI + TƯỚNG DẪN ĐẦU) ===
  const formation = planConvoyFormation(c);
  const sizeScale = formation.sizeScale; // 0.9 (<=30) | 1.0 (31-80) | 1.12 (>80)
  const unitDrawScale = sizeScale * 1.38;
  const spreadScale = sizeScale * 1.32;
  const walkFps = boosted ? 10 : 8.6; // Khóa ở 8–10 FPS theo đúng chuẩn tối ưu

  ctx.save();

  // Hiệu ứng mũi nhọn xung phong khi bật Thần Tốc hoặc có Tiên Phong Tướng
  if (boosted || c.general?.role === 'TIEN_PHONG') {
    const tipDist = (c.general ? 68 : 48) * sizeScale;
    ctx.strokeStyle = boosted ? 'rgba(255, 224, 110, 0.62)' : 'rgba(255, 240, 200, 0.36)';
    ctx.lineWidth = boosted ? 4.4 : 3.2;
    ctx.beginPath();
    ctx.moveTo(cx + ux * (tipDist - 20) - px * 26 * sizeScale, cy + uy * (tipDist - 20) - py * 26 * sizeScale);
    ctx.lineTo(cx + ux * tipDist, cy + uy * tipDist);
    ctx.lineTo(cx + ux * (tipDist - 20) + px * 26 * sizeScale, cy + uy * (tipDist - 20) + py * 26 * sizeScale);
    ctx.stroke();
  }

  // Đế bóng & vòng nhận diện màu phe dưới chân toàn đội hình
  const auraRx = (formation.slots.length >= 3 ? 52 : formation.slots.length === 2 ? 44 : 36) * sizeScale;
  const auraRy = (formation.slots.length >= 3 ? 21 : 16) * sizeScale;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16 * sizeScale, auraRx, auraRy, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = c.hitFlash > 0 ? '#ff7a45' : factionCol;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16 * sizeScale, auraRx + 3, auraRy + 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Tập hợp danh sách thực thể cần vẽ và sắp xếp theo tung độ wy tăng dần (xa vẽ trước, gần vẽ đè tự nhiên)
  const renderQueue = [];
  for (let i = 0; i < formation.slots.length; i += 1) {
    const sl = formation.slots[i];
    const wx = cx + (ux * sl.fwd + px * sl.side) * spreadScale;
    const wy = cy + (uy * sl.fwd + py * sl.side) * spreadScale;
    renderQueue.push({ isGeneral: false, slot: sl, wx, wy });
  }
  if (c.general) {
    const gFwd = formation.generalFwd;
    const gwx = cx + ux * gFwd * spreadScale;
    const gwy = cy + uy * gFwd * spreadScale;
    renderQueue.push({ isGeneral: true, slot: null, wx: gwx, wy: gwy });
  }
  renderQueue.sort((a, b) => a.wy - b.wy);

  let highestTopY = cy - 78 * sizeScale;
  let hasArmyBlock = false;

  for (let i = 0; i < renderQueue.length; i += 1) {
    const item = renderQueue[i];
    if (item.isGeneral) {
      drawGeneralUnit(ctx, c.general, item.wx, item.wy, ux, uy, factionCol, elapsed, sizeScale * 1.32, true);
      const genTop = item.wy - 105 * sizeScale;
      if (genTop < highestTopY) highestTopY = genTop;
    } else {
      const sl = item.slot;
      if (sl.isArmyBlock) hasArmyBlock = true;
      const frameIdx = computeWalkFrameIndex(elapsed, (c.phase || 0) * 3 + (sl.phaseOff || 0), walkFps, 6);
      const footY = item.wy + 16 * sizeScale;

      if (!sl.isArmyBlock) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(item.wx, footY, (sl.unitId === 'CAVALRY' || sl.unitId === 'SIEGE' ? 22 : 14) * sizeScale, 6 * sizeScale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const res = drawSpriteSheetFrame(ctx, {
        spriteKey: sl.spriteKey,
        row: sl.row,
        frameIdx,
        x: item.wx,
        y: footY,
        facing,
        scale: unitDrawScale,
      });

      if (!res.drawn) {
        const fbType = sl.unitId === 'MIXED' ? (c.dominantUnit || 'INFANTRY') : sl.unitId;
        drawCanvasUnitSprite(ctx, fbType, item.wx, item.wy, facing, frameIdx & 3, factionCol, unitDrawScale * 0.95);
      } else {
        const slotTop = footY - res.drawH;
        if (slotTop < highestTopY) highestTopY = slotTop;
      }
    }
  }

  // Chớp sáng nhẹ khi trúng đạn/pháo
  if (c.hitFlash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.42, c.hitFlash * 0.55);
    ctx.fillStyle = '#fff1b8';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 12 * sizeScale, auraRx * 0.85, 38 * sizeScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cờ chiến đuôi nheo màu phe (vẽ gọn bên hông nếu chưa dùng khối đại quân có sẵn cờ lớn)
  if (!hasArmyBlock) {
    const flagX = cx - ux * 10 * sizeScale;
    const flagY = cy - uy * 10 * sizeScale;
    const w1 = Math.sin(elapsed * 5.4 + (c.phase || 0)) * 3.8;
    const w2 = Math.cos(elapsed * 5.4 + (c.phase || 0)) * 2.8;
    ctx.strokeStyle = '#e8c474';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(flagX, flagY + 4);
    ctx.lineTo(flagX, flagY - 62 * sizeScale);
    ctx.stroke();

    ctx.fillStyle = factionCol;
    ctx.strokeStyle = '#fff2be';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(flagX, flagY - 62 * sizeScale);
    ctx.quadraticCurveTo(flagX + 24 * sizeScale, flagY - 59 * sizeScale + w1, flagX + 44 * sizeScale, flagY - 49 * sizeScale + w2);
    ctx.lineTo(flagX + 35 * sizeScale, flagY - 39 * sizeScale + w1 * 0.4);
    ctx.lineTo(flagX + 43 * sizeScale, flagY - 28 * sizeScale + w2);
    ctx.quadraticCurveTo(flagX + 22 * sizeScale, flagY - 26 * sizeScale + w1 * 0.6, flagX, flagY - 30 * sizeScale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Bảng quân số cổ điển gọn sắc nét phía trên đội hình
  const badgeTxt = showCount ? `${c.troops}` : '?';
  const hasCrest = Boolean(c.general || (!c.isBandit && c.dominantUnit));
  const bw = Math.max(hasCrest ? 124 : 92, badgeTxt.length * 26 + (hasCrest ? 62 : 34));
  const bh = 52;
  const badgeY = Math.round(Math.min(cy - 106 * sizeScale, highestTopY - bh - 8));

  ctx.fillStyle = 'rgba(12, 9, 6, 0.94)';
  ctx.strokeStyle = c.hitFlash > 0 ? '#ff6a42' : c.general ? '#ffd86b' : factionCol;
  ctx.lineWidth = c.general ? 4.4 : 3.6;
  ctx.fillRect(cx - bw / 2, badgeY, bw, bh);
  ctx.strokeRect(cx - bw / 2, badgeY, bw, bh);

  // Vạch màu phe bên mép trái thẻ quân số để nhận diện phe tức thì kể cả với đại quân hỗn hợp
  ctx.fillStyle = factionCol;
  ctx.fillRect(cx - bw / 2 + 3, badgeY + 3, 7, bh - 6);

  if (c.general) {
    drawCanvasGeneralBanner(ctx, c.general.role, cx - bw / 2 + 28, badgeY + bh / 2, 0.92);
  } else if (!c.isBandit && c.dominantUnit) {
    drawCanvasUnitSeal(ctx, c.dominantUnit, cx - bw / 2 + 28, badgeY + bh / 2, 16);
  }

  ctx.font = '900 32px Georgia, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = c.starving ? '#ff9e75' : '#ffffff';
  ctx.fillText(badgeTxt, cx + (hasCrest ? 18 : 3), badgeY + bh / 2 + 1);
  ctx.restore();
}

const CITADEL_SPRITE_TIERS = new Set(['DO_THANH', 'TRONG_TRAN', 'QUAN_AI_BIEN', 'HUYEN_THANH']);
const citadelSpriteCache = new Map();

// ===== BỘ MÀU ĐỒNG BỘ THEO VÙNG CHIẾM ĐÓNG: tường đá, mái ngói lưu ly, đại điện, cờ đuôi nheo & quảng trường tự đồng bộ màu phe =====
const hexParseCache = new Map();
function parseHex(hex = '#888888') {
  const cached = hexParseCache.get(hex);
  if (cached) return cached;
  const clean = String(hex).replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const rgb = [parseInt(full.slice(0, 2), 16) || 0, parseInt(full.slice(2, 4), 16) || 0, parseInt(full.slice(4, 6), 16) || 0];
  hexParseCache.set(hex, rgb);
  return rgb;
}
function toHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}
function mixHex(a, b, t) {
  const A = parseHex(a);
  const B = parseHex(b);
  return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
function shadeHex(hex, amt) {
  return amt >= 0 ? mixHex(hex, '#ffffff', amt) : mixHex(hex, '#000000', -amt);
}
function buildCitadelPalette(main) {
  return {
    main,
    light: shadeHex(main, 0.42),
    dark: shadeHex(main, -0.5),
    deep: shadeHex(main, -0.72),
    stoneTop: mixHex('#9a8e7a', main, 0.3),
    stoneMid: mixHex('#6a5f50', main, 0.36),
    stoneLow: mixHex('#3a3028', main, 0.32),
    hall: mixHex('#4a2a1c', main, 0.6),
    hallDark: mixHex('#2a160e', main, 0.5),
    gold: '#f4d27a',
    goldDeep: '#b88a2c',
  };
}

function drawPineCluster(ctx, cx, cy, s = 1) {
  ctx.fillStyle = 'rgba(10, 16, 10, 0.36)';
  ctx.beginPath(); ctx.ellipse(cx + 2 * s, cy + 5 * s, 11 * s, 5.5 * s, 0, 0, Math.PI * 2); ctx.fill();
  const puffs = [
    { ox: -5, oy: 1, r: 7.5, col: '#1c4724' },
    { ox: 5, oy: 2, r: 7, col: '#22542b' },
    { ox: 0, oy: -4, r: 8.2, col: '#2f6e37' },
    { ox: -2, oy: -6, r: 5.2, col: '#448c47' },
  ];
  for (const p of puffs) {
    ctx.fillStyle = p.col;
    ctx.beginPath(); ctx.arc(cx + p.ox * s, cy + p.oy * s, p.r * s, 0, Math.PI * 2); ctx.fill();
  }
}

/**
 * Mái ngói lưu ly cong đầu đao Tam Quốc: sườn mái lõm vút lên, hiên hất cao 2 đầu, dải ngói lượn sóng, nóc vàng đầu chi vẫn (rồng).
 */
function drawImperialPagodaRoof(ctx, cx, cy, halfBotW, halfTopW, height, pal, withRidge = true) {
  ctx.fillStyle = 'rgba(10, 6, 4, 0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 6, halfBotW * 0.92, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createLinearGradient(cx, cy - height, cx, cy + 4);
  grad.addColorStop(0, pal.light);
  grad.addColorStop(0.3, pal.main);
  grad.addColorStop(0.86, pal.dark);
  grad.addColorStop(1, pal.deep);

  ctx.fillStyle = grad;
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - halfBotW - 10, cy - 8);
  ctx.quadraticCurveTo(cx - halfBotW - 3, cy + 4, cx - halfBotW * 0.55, cy + 4);
  ctx.lineTo(cx + halfBotW * 0.55, cy + 4);
  ctx.quadraticCurveTo(cx + halfBotW + 3, cy + 4, cx + halfBotW + 10, cy - 8);
  ctx.quadraticCurveTo(cx + halfBotW * 0.62, cy - height * 0.18, cx + halfTopW, cy - height);
  ctx.lineTo(cx - halfTopW, cy - height);
  ctx.quadraticCurveTo(cx - halfBotW * 0.62, cy - height * 0.18, cx - halfBotW - 10, cy - 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.lineJoin = 'miter';

  const ribCount = Math.max(3, Math.round(halfTopW / 6));
  ctx.strokeStyle = 'rgba(255, 244, 205, 0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -ribCount; i <= ribCount; i += 1) {
    const f = i / ribCount;
    ctx.moveTo(cx + f * halfTopW * 0.94, cy - height + 2);
    ctx.quadraticCurveTo(cx + f * halfBotW * 0.7, cy - height * 0.3, cx + f * halfBotW * 0.96, cy + 3);
  }
  ctx.stroke();
  ctx.fillStyle = pal.deep;
  const scallopStep = 7;
  for (let sx = -halfBotW * 0.52; sx <= halfBotW * 0.52; sx += scallopStep) {
    ctx.beginPath();
    ctx.arc(cx + sx, cy + 3.2, 2.6, 0, Math.PI);
    ctx.fill();
  }

  if (withRidge) {
    ctx.fillStyle = pal.gold;
    ctx.strokeStyle = pal.goldDeep;
    ctx.lineWidth = 1;
    ctx.fillRect(cx - halfTopW - 3, cy - height - 3.6, (halfTopW + 3) * 2, 4.6);
    ctx.strokeRect(cx - halfTopW - 3, cy - height - 3.6, (halfTopW + 3) * 2, 4.6);
    for (const s of [-1, 1]) {
      const ex = cx + s * (halfTopW + 3);
      ctx.beginPath();
      ctx.moveTo(ex, cy - height + 0.5);
      ctx.quadraticCurveTo(ex + s * 7, cy - height - 2, ex + s * 5, cy - height - 10);
      ctx.quadraticCurveTo(ex + s * 2, cy - height - 5, ex - s * 1, cy - height - 3);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    if (halfTopW >= 14) {
      ctx.beginPath(); ctx.arc(cx, cy - height - 8, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillRect(cx - 1, cy - height - 5, 2, 3);
    }
  }
}

/** Cờ đuôi nheo màu phe treo trên chòi canh (vẽ tĩnh vào sprite cache) */
function drawSwallowPennant(ctx, px, py, len, pal, dir = 1) {
  ctx.strokeStyle = pal.goldDeep;
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - len); ctx.stroke();
  ctx.fillStyle = pal.main;
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(px, py - len);
  ctx.quadraticCurveTo(px + dir * 9, py - len - 1, px + dir * 17, py - len + 2);
  ctx.lineTo(px + dir * 12, py - len + 6);
  ctx.lineTo(px + dir * 17, py - len + 10);
  ctx.quadraticCurveTo(px + dir * 9, py - len + 8, px, py - len + 9);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
}

/** Tường thành đá vát nghiêng 2.5D: dải màu phe sơn ngang tường + hoa văn kim cương vàng + lỗ châu mai viền vàng */
function drawBatteredFortressWall(ctx, cx, cy, w, h, isBroken, pal) {
  const halfW = w / 2;
  const halfH = h / 2;
  const topY = cy - halfH;
  const botY = cy + halfH;
  const batter = 11;

  const wallGrad = ctx.createLinearGradient(cx, topY, cx, botY + 14);
  wallGrad.addColorStop(0, isBroken ? mixHex(pal.stoneTop, '#3a2a20', 0.45) : pal.stoneTop);
  wallGrad.addColorStop(0.55, isBroken ? mixHex(pal.stoneMid, '#2a1e16', 0.45) : pal.stoneMid);
  wallGrad.addColorStop(1, isBroken ? '#1e1610' : pal.stoneLow);

  ctx.fillStyle = wallGrad;
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - halfW, topY);
  ctx.lineTo(cx + halfW, topY);
  ctx.lineTo(cx + halfW + batter, botY + 8);
  ctx.lineTo(cx - halfW - batter, botY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(12, 8, 5, 0.3)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  const rows = [0.16, 0.5, 0.74, 0.9];
  rows.forEach((frac, ri) => {
    const ly = topY + (botY - topY) * frac;
    const inset = halfW + batter * frac;
    ctx.moveTo(cx - inset + 3, ly);
    ctx.lineTo(cx + inset - 3, ly);
    const step = 17;
    for (let bx = -inset + 8 + (ri % 2) * 8; bx < inset - 6; bx += step) {
      const nextY = topY + (botY - topY) * (rows[ri + 1] ?? 1);
      ctx.moveTo(cx + bx, ly);
      ctx.lineTo(cx + bx, Math.min(nextY, ly + 12));
    }
  });
  ctx.stroke();

  const bandTop = topY + (botY - topY) * 0.27;
  const bandH = Math.max(9, h * 0.15);
  const bandGrad = ctx.createLinearGradient(cx, bandTop, cx, bandTop + bandH);
  bandGrad.addColorStop(0, pal.light);
  bandGrad.addColorStop(0.5, pal.main);
  bandGrad.addColorStop(1, pal.dark);
  ctx.fillStyle = bandGrad;
  ctx.beginPath();
  const bi = halfW + batter * 0.27;
  const bi2 = halfW + batter * (0.27 + bandH / Math.max(1, botY - topY));
  ctx.moveTo(cx - bi, bandTop);
  ctx.lineTo(cx + bi, bandTop);
  ctx.lineTo(cx + bi2, bandTop + bandH);
  ctx.lineTo(cx - bi2, bandTop + bandH);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = pal.gold;
  for (let dx = -halfW + 14; dx < halfW - 8; dx += 22) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, bandTop + bandH / 2 - 3.2);
    ctx.lineTo(cx + dx + 3.2, bandTop + bandH / 2);
    ctx.lineTo(cx + dx, bandTop + bandH / 2 + 3.2);
    ctx.lineTo(cx + dx - 3.2, bandTop + bandH / 2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = isBroken ? 'rgba(28, 20, 14, 0.5)' : 'rgba(22, 18, 13, 0.4)';
  ctx.beginPath();
  ctx.moveTo(cx - halfW * 0.8, topY + 9);
  ctx.lineTo(cx + halfW * 0.8, topY + 9);
  ctx.lineTo(cx + halfW * 0.84, bandTop - 2);
  ctx.lineTo(cx - halfW * 0.84, bandTop - 2);
  ctx.closePath();
  ctx.fill();

  for (let mx = -halfW + 10; mx < halfW - 14; mx += 16) {
    ctx.fillStyle = isBroken ? '#6c5545' : pal.stoneTop;
    ctx.strokeStyle = pal.goldDeep;
    ctx.lineWidth = 1;
    ctx.fillRect(cx + mx, topY - 7, 9, 8);
    ctx.strokeRect(cx + mx, topY - 7, 9, 8);
    ctx.fillStyle = pal.main;
    ctx.fillRect(cx + mx + 2.5, topY - 5.2, 4, 1.8);
  }
}

function drawGatehouse(ctx, x, botY, gateR, pal, emblem, withLanterns = true) {
  ctx.fillStyle = '#cfc2a6';
  ctx.strokeStyle = '#756348';
  ctx.lineWidth = 1.4;
  ctx.fillRect(x - gateR - 3, botY + 3, (gateR + 3) * 2, 11);
  ctx.strokeRect(x - gateR - 3, botY + 3, (gateR + 3) * 2, 11);
  ctx.fillStyle = '#2a150a';
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x, botY + 6, gateR, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#120a05';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x, botY + 6 - gateR); ctx.lineTo(x, botY + 6); ctx.stroke();
  ctx.fillStyle = pal.gold;
  for (const dx of [-gateR * 0.42, gateR * 0.42]) {
    ctx.fillRect(x + dx - 1.4, botY - 2, 2.8, 2.8);
    ctx.fillRect(x + dx - 1.4, botY + 2.8, 2.8, 2.8);
  }
  if (emblem) {
    const pw = Math.max(30, emblem.length * 12 + 10);
    ctx.fillStyle = pal.main;
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.8;
    ctx.fillRect(x - pw / 2, botY - gateR - 14, pw, 13);
    ctx.strokeRect(x - pw / 2, botY - gateR - 14, pw, 13);
    ctx.font = '900 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff6d8';
    ctx.fillText(emblem, x, botY - gateR - 7.5);
  }
  if (withLanterns) {
    for (const sx of [-gateR - 8, gateR + 8]) {
      ctx.fillStyle = 'rgba(255, 118, 42, 0.32)';
      ctx.beginPath(); ctx.arc(x + sx, botY - 1, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff4b2b';
      ctx.strokeStyle = '#ffe07a';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(x + sx, botY - 1, 4, 5.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = pal.gold;
      ctx.fillRect(x + sx - 1.5, botY - 7, 3, 1.6);
    }
  }
}

function renderCitadelArchitecture(ctx, x, y, tier, r, pal, isBroken, emblem = '') {
  // Quảng trường đất nhuộm màu vùng chiếm đóng dưới chân thành
  const plaza = ctx.createRadialGradient(x, y + 10, r * 0.4, x, y + 10, r * 1.5);
  plaza.addColorStop(0, `${pal.main}66`);
  plaza.addColorStop(0.7, `${pal.main}30`);
  plaza.addColorStop(1, `${pal.main}00`);
  ctx.fillStyle = plaza;
  ctx.beginPath();
  ctx.ellipse(x, y + 12, r * 1.5, r * 1.02, 0, 0, Math.PI * 2);
  ctx.fill();

  if (tier === 'DO_THANH') {
    const w = r * 1.98;
    const h = r * 1.44;
    const botY = y + h / 2;

    const moat = ctx.createRadialGradient(x, y + 6, r * 0.72, x, y + 6, r * 1.42);
    moat.addColorStop(0, 'rgba(24, 96, 128, 0.74)');
    moat.addColorStop(0.78, 'rgba(18, 76, 108, 0.56)');
    moat.addColorStop(1, 'rgba(18, 76, 108, 0)');
    ctx.fillStyle = moat;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, r * 1.38, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();

    drawBatteredFortressWall(ctx, x, y, w, h, isBroken, pal);

    ctx.fillStyle = 'rgba(238, 222, 184, 0.3)';
    ctx.fillRect(x - 14, y + 8, 28, h * 0.42);
    drawPineCluster(ctx, x - w * 0.32, y + 12, 0.9);
    drawPineCluster(ctx, x + w * 0.32, y + 12, 0.9);

    // 4 chòi canh góc: tường chòi nhuộm màu phe + mái cong đầu đao + cờ đuôi nheo
    const corners = [[-1, -1, 0], [1, -1, 0], [-1, 1, 9], [1, 1, 9]];
    for (const [cxS, cyS, extraX] of corners) {
      const tx = x + cxS * (w / 2 + extraX * 0.7);
      const ty = y + cyS * (h / 2);
      ctx.fillStyle = pal.hallDark;
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 2;
      ctx.fillRect(tx - 14, ty - 14, 28, 26);
      ctx.strokeRect(tx - 14, ty - 14, 28, 26);
      ctx.fillStyle = '#ffc75c';
      ctx.fillRect(tx - 3.5, ty - 2, 7, 6);
      drawImperialPagodaRoof(ctx, tx, ty - 11, 22, 8, 15, pal, false);
      drawSwallowPennant(ctx, tx, ty - 26, 15, pal, cxS);
    }

    // Bệ bạch ngọc + Đại Điện Hoàng Đô 2 tầng
    ctx.fillStyle = '#e4dac2';
    ctx.strokeStyle = '#99835c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 54, y + 10); ctx.lineTo(x + 54, y + 10); ctx.lineTo(x + 61, y + 25); ctx.lineTo(x - 61, y + 25);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(120, 100, 66, 0.5)';
    ctx.beginPath();
    for (let sx = -44; sx <= 44; sx += 11) { ctx.moveTo(x + sx, y + 25); ctx.lineTo(x + sx * 1.04, y + 10); }
    ctx.stroke();

    ctx.fillStyle = pal.hall;
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.8;
    ctx.fillRect(x - 45, y - 22, 90, 34);
    ctx.strokeRect(x - 45, y - 22, 90, 34);
    ctx.fillStyle = '#ffd26a';
    for (const wx of [-31, -15, 5, 21]) ctx.fillRect(x + wx, y - 8, 10, 14);
    ctx.fillStyle = pal.dark;
    for (const px of [-42, -20, 0, 20, 42]) ctx.fillRect(x + px - 2, y - 20, 4, 31);
    drawImperialPagodaRoof(ctx, x, y - 16, 68, 39, 22, pal, false);

    ctx.fillStyle = pal.hallDark;
    ctx.fillRect(x - 28, y - 48, 56, 15);
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - 28, y - 48, 56, 15);
    ctx.fillStyle = '#ffdb78';
    ctx.fillRect(x - 17, y - 44, 9, 9);
    ctx.fillRect(x + 8, y - 44, 9, 9);
    drawImperialPagodaRoof(ctx, x, y - 42, 48, 24, 21, pal, true);

    drawGatehouse(ctx, x, botY, 18, pal, emblem, true);
  } else if (tier === 'TRONG_TRAN') {
    const w = r * 1.88;
    const h = r * 1.38;
    const botY = y + h / 2;
    drawBatteredFortressWall(ctx, x, y, w, h, isBroken, pal);
    drawPineCluster(ctx, x - w * 0.3, y + 11, 0.8);
    drawPineCluster(ctx, x + w * 0.3, y + 11, 0.8);

    for (const s of [-1, 1]) {
      const tx = x + s * (w * 0.46);
      ctx.fillStyle = pal.hallDark;
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 1.8;
      ctx.fillRect(tx - 12, y - h * 0.54, 24, 28);
      ctx.strokeRect(tx - 12, y - h * 0.54, 24, 28);
      ctx.fillStyle = '#ffc75c';
      ctx.fillRect(tx - 3, y - h * 0.4, 6, 7);
      drawImperialPagodaRoof(ctx, tx, y - h * 0.52, 19, 7, 14, pal, false);
      drawSwallowPennant(ctx, tx, y - h * 0.52 - 12, 14, pal, s);
    }

    ctx.fillStyle = pal.hall;
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.8;
    ctx.fillRect(x - 35, y - 16, 70, 32);
    ctx.strokeRect(x - 35, y - 16, 70, 32);
    ctx.fillStyle = '#ffd168';
    ctx.fillRect(x - 23, y - 4, 9, 11);
    ctx.fillRect(x - 4.5, y - 4, 9, 11);
    ctx.fillRect(x + 14, y - 4, 9, 11);
    drawImperialPagodaRoof(ctx, x, y - 12, 52, 26, 22, pal, true);

    drawGatehouse(ctx, x, botY, 15, pal, emblem, true);
  } else if (tier === 'QUAN_AI_BIEN') {
    const w = r * 1.94;
    const h = r * 1.2;
    drawBatteredFortressWall(ctx, x, y + 2, w, h * 0.8, isBroken, pal);
    for (const side of [-1, 1]) {
      const bx = x + side * (w * 0.37);
      const tGrad = ctx.createLinearGradient(bx - 18, y - h * 0.65, bx + 18, y + h * 0.5);
      tGrad.addColorStop(0, pal.stoneTop);
      tGrad.addColorStop(1, pal.stoneLow);
      ctx.fillStyle = tGrad;
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 2.2;
      ctx.fillRect(bx - 18, y - h * 0.62, 36, h * 1.15);
      ctx.strokeRect(bx - 18, y - h * 0.62, 36, h * 1.15);
      ctx.fillStyle = pal.main;
      ctx.fillRect(bx - 18, y - h * 0.12, 36, 8);
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 18, y - h * 0.12, 36, 8);
      ctx.fillStyle = '#ffc75c';
      ctx.fillRect(bx - 4, y - h * 0.4, 8, 9);
      ctx.fillRect(bx - 4, y + h * 0.12, 8, 9);
      drawImperialPagodaRoof(ctx, bx, y - h * 0.6, 24, 9, 17, pal, false);
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(bx - 5, y - h * 0.98, 10, 5);
    }
    ctx.fillStyle = '#15110d';
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 2.4;
    ctx.fillRect(x - 16, y - 6, 32, h * 0.5);
    ctx.strokeRect(x - 16, y - 6, 32, h * 0.5);
    ctx.strokeStyle = '#9fb0c2';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const gx of [-10, -4, 2, 8]) { ctx.moveTo(x + gx, y - 5); ctx.lineTo(x + gx, y - 6 + h * 0.49); }
    ctx.moveTo(x - 15, y + 8); ctx.lineTo(x + 15, y + 8);
    ctx.stroke();
    if (emblem) {
      ctx.fillStyle = pal.main;
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 1.6;
      const pw = Math.max(30, emblem.length * 12 + 10);
      ctx.fillRect(x - pw / 2, y - 22, pw, 13);
      ctx.strokeRect(x - pw / 2, y - 22, pw, 13);
      ctx.font = '900 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff6d8';
      ctx.fillText(emblem, x, y - 15.5);
    }
  } else {
    // Huyện thành
    const w = r * 1.76;
    const h = r * 1.3;
    const botY = y + h / 2;
    drawBatteredFortressWall(ctx, x, y, w, h, isBroken, pal);
    drawPineCluster(ctx, x - w * 0.28, y + 11, 0.7);
    drawPineCluster(ctx, x + w * 0.28, y + 11, 0.7);
    for (const s of [-1, 1]) {
      const tx = x + s * (w / 2 + 4);
      const ty = botY - 2;
      ctx.fillStyle = pal.hallDark;
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 1.4;
      ctx.fillRect(tx - 8, ty - 11, 16, 15);
      ctx.strokeRect(tx - 8, ty - 11, 16, 15);
      drawImperialPagodaRoof(ctx, tx, ty - 10, 13, 4, 10, pal, false);
    }
    ctx.fillStyle = pal.hall;
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.5;
    ctx.fillRect(x - 24, y - 10, 48, 22);
    ctx.strokeRect(x - 24, y - 10, 48, 22);
    ctx.fillStyle = '#ffcf6b';
    ctx.fillRect(x - 15, y - 2, 7, 9);
    ctx.fillRect(x + 8, y - 2, 7, 9);
    drawImperialPagodaRoof(ctx, x, y - 8, 40, 19, 18, pal, true);
    drawGatehouse(ctx, x, botY, 13, pal, emblem, true);
  }
}

function drawCachedCitadel(ctx, tier, x, y, r, baseColor, isBroken, emblem = '') {
  const pal = buildCitadelPalette(baseColor);
  if (typeof document === 'undefined') {
    renderCitadelArchitecture(ctx, x, y, tier, r, pal, isBroken, emblem);
    return;
  }
  const key = `${tier}|${Math.round(r)}|${baseColor}|${isBroken ? 1 : 0}|${emblem}`;
  let entry = citadelSpriteCache.get(key);
  if (!entry) {
    const cw = 340;
    const ch = 320;
    const ox = 170;
    const oy = 176;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const sctx = c.getContext('2d');
    if (sctx) renderCitadelArchitecture(sctx, ox, oy, tier, r, pal, isBroken, emblem);
    const citadelCap = IS_MOBILE_RENDER ? 32 : 96;
    if (citadelSpriteCache.size >= citadelCap) {
      const oldestKey = citadelSpriteCache.keys().next().value;
      const oldestEntry = citadelSpriteCache.get(oldestKey);
      releaseOffscreenCanvas(oldestEntry?.canvas);
      citadelSpriteCache.delete(oldestKey);
    }
    entry = { canvas: c, ox, oy };
    citadelSpriteCache.set(key, entry);
  }
  ctx.drawImage(entry.canvas, x - entry.ox, y - entry.oy);
}

const cannonSpriteCache = new Map();
const crossbowSpriteCache = new Map();

function renderCannonBarrelSprite(ctx, flagColor) {
  // Nòng đồng thau cổ Tam Quốc: 3 đai đồng gia cố + ánh phản chiếu kim loại + miệng loe + núm đuôi pháo + dải lụa màu phe
  ctx.fillStyle = '#5e3c16';
  ctx.strokeStyle = '#241509';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-14, -6.2); ctx.lineTo(24, -4.2); ctx.lineTo(24, 4.2); ctx.lineTo(-14, 6.2);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Dải phản sáng nửa trên nòng đồng thau
  ctx.fillStyle = '#cf974c';
  ctx.beginPath();
  ctx.moveTo(-13.5, -5.8); ctx.lineTo(23.5, -3.9); ctx.lineTo(23.5, -1.0); ctx.lineTo(-13.5, -1.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 240, 188, 0.82)';
  ctx.fillRect(-10, -4.4, 31, 1.0);

  // 3 đai gia cố bằng đồng vàng chạm khắc
  ctx.fillStyle = '#ecc86e';
  ctx.strokeStyle = '#754e14';
  ctx.lineWidth = 0.9;
  for (const bx of [-9.5, 1.0, 11.5]) {
    const halfH = 6.2 - (bx + 14) * 0.052;
    ctx.fillRect(bx, -halfH, 2.8, halfH * 2);
    ctx.strokeRect(bx, -halfH, 2.8, halfH * 2);
  }

  // Miệng loe uy nghi + lòng nòng tối
  ctx.fillStyle = '#daa74f';
  ctx.strokeStyle = '#593910';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(23, -4.5); ctx.lineTo(31, -7.0); ctx.lineTo(31, 7.0); ctx.lineTo(23, 4.5);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#140d08';
  ctx.beginPath(); ctx.ellipse(31, 0, 1.8, 4.9, 0, 0, Math.PI * 2); ctx.fill();

  // Núm đuôi pháo (cascabel)
  ctx.fillStyle = '#cf974c';
  ctx.beginPath(); ctx.arc(-15.5, 0, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Đai lụa màu phe buộc quanh nòng pháo
  ctx.fillStyle = flagColor;
  ctx.strokeStyle = '#fff0b0';
  ctx.lineWidth = 0.8;
  ctx.fillRect(14.2, -5.8, 3.6, 11.6);
  ctx.strokeRect(14.2, -5.8, 3.6, 11.6);
}

/**
 * Xe Pháo Thần Công Tam Quốc (Nòng đồng thau cached 2× + Bệ gỗ + 2 bánh xe nan hoa LĂN ĐỘNG theo góc xoay/giật lùi + Cờ hiệu phe bay + Chớp lửa đầu nòng!)
 */
export function drawAncientCannon(ctx, x, y, angle, { scale = 1, recoil = 0, flag = '#d94d42', elapsed = 0 } = {}) {
  ctx.save();
  ctx.translate(x, y);

  // Bóng đổ mềm dưới xe pháo
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(2 * scale, 9 * scale, 26 * scale, 9 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(angle);
  ctx.scale(scale, scale);
  const rc = -Math.min(1, Math.max(0, recoil)) * 9.5;
  // Góc lăn của nan hoa bánh xe gỗ (lăn mượt theo độ giật lùi khi bắn + góc xoay thân pháo!)
  const wheelRoll = angle * 2.2 + rc * 0.42;

  // 1. Đuôi xe pháo (twin wooden trail beams) tụ về điểm tựa
  ctx.strokeStyle = '#4a2e16';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -6.5); ctx.lineTo(-25, -2.2);
  ctx.moveTo(-4, 6.5); ctx.lineTo(-25, 2.2);
  ctx.stroke();
  ctx.strokeStyle = '#875a2d';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-4, -7.1); ctx.lineTo(-25, -2.8);
  ctx.moveTo(-4, 5.9); ctx.lineTo(-25, 1.6);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // 2. Hai bánh xe gỗ bọc sắt với nan hoa LĂN ĐỘNG thực tế!
  for (const sy of [-1, 1]) {
    ctx.save();
    ctx.translate(2 + rc * 0.25, sy * 10.6);
    ctx.fillStyle = '#382210';
    ctx.strokeStyle = '#c4984e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-10.5, -2.9, 21, 5.8, 2.6);
    else ctx.rect(-10.5, -2.9, 21, 5.8);
    ctx.fill(); ctx.stroke();

    // Nan hoa lăn theo wheelRoll (vạch nan trượt dọc theo vành bánh nhìn từ trên xuống!)
    ctx.strokeStyle = '#e5be6a';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let k = 0; k < 5; k += 1) {
      const sp = Math.sin(wheelRoll + (k / 5) * Math.PI) * 8.4;
      ctx.moveTo(sp, -2.4);
      ctx.lineTo(sp, 2.4);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Trục sắt & khối bệ gỗ pháo
  ctx.fillStyle = '#5c3b1c';
  ctx.strokeStyle = '#29180b';
  ctx.lineWidth = 1.3;
  ctx.fillRect(-7, -8.8, 18, 17.6);
  ctx.strokeRect(-7, -8.8, 18, 17.6);
  ctx.fillStyle = '#d4a650';
  ctx.fillRect(-1, -13.5, 4, 2.4);
  ctx.fillRect(-1, 11.1, 4, 2.4);

  // 3. Dán sprite Nòng Pháo Đồng Thau 2× đã cache (giật lùi mượt khi bắn!)
  const barrelSprite = getOrBuildSprite(cannonSpriteCache, flag, 64, 28, 48, (sctx, ox, oy) => {
    sctx.save();
    sctx.translate(ox - 6, oy);
    renderCannonBarrelSprite(sctx, flag);
    sctx.restore();
  });
  if (barrelSprite) {
    ctx.drawImage(barrelSprite.canvas, -barrelSprite.w / 2 + 6 + rc, -barrelSprite.h / 2, barrelSprite.w, barrelSprite.h);
  } else {
    ctx.save();
    ctx.translate(rc, 0);
    renderCannonBarrelSprite(ctx, flag);
    ctx.restore();
  }

  // 4. Ngòi nổ bốc lửa nhẹ + dải cờ hiệu màu phe tung bay bên nòng pháo
  const wave = Math.sin(elapsed * 6.4 + x * 0.015) * 2.5;
  ctx.strokeStyle = flag;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(15.5 + rc, 5.8);
  ctx.quadraticCurveTo(13 + rc, 11 + wave * 0.6, 8 + rc, 13.5 + wave);
  ctx.stroke();
  ctx.lineCap = 'butt';

  ctx.fillStyle = recoil > 0.2 ? '#ffbe4a' : '#2a1a0c';
  ctx.beginPath(); ctx.arc(-6 + rc, 0, 1.5, 0, Math.PI * 2); ctx.fill();

  // 5. Chớp lửa đầu nòng khi khai hỏa
  if (recoil > 0.5) {
    const f = Math.min(1, (recoil - 0.5) / 0.5);
    ctx.fillStyle = `rgba(255, 186, 66, ${0.88 * f})`;
    ctx.beginPath();
    ctx.moveTo(31 + rc, 0);
    ctx.lineTo(46 + 12 * f + rc, -7.5 * f);
    ctx.lineTo(41 + rc, 0);
    ctx.lineTo(46 + 12 * f + rc, 7.5 * f);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(255, 250, 224, ${0.92 * f})`;
    ctx.beginPath(); ctx.arc(33 + rc, 0, 5.2 * f, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/**
 * Nỏ Liên Châu Gia Cát (Doanh Trại Tạm) dùng Sprite Cache 2×: càng cung cong màu phe, hộp tên, dây nỏ kéo giật!
 */
export function drawRepeatingCrossbow(ctx, x, y, angle, { scale = 1, recoil = 0, flag = '#d94d42' } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath(); ctx.ellipse(1 * scale, 8 * scale, 17 * scale, 6 * scale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  const pulled = recoil > 0.25 ? 1 : 0;
  const key = `${flag}|${pulled}`;
  const sprite = getOrBuildSprite(crossbowSpriteCache, key, 52, 36, 48, (sctx, ox, oy) => {
    sctx.save();
    sctx.translate(ox - 6, oy);
    sctx.strokeStyle = '#4a2e16';
    sctx.lineWidth = 2.6;
    sctx.lineCap = 'round';
    sctx.beginPath();
    sctx.moveTo(-2, 0); sctx.lineTo(-10, -8);
    sctx.moveTo(-2, 0); sctx.lineTo(-10, 8);
    sctx.stroke();
    sctx.lineCap = 'butt';

    sctx.fillStyle = '#7b5530';
    sctx.strokeStyle = '#2f1d0e';
    sctx.lineWidth = 1.2;
    sctx.fillRect(-9, -2.6, 28, 5.2);
    sctx.strokeRect(-9, -2.6, 28, 5.2);
    sctx.fillStyle = '#5a3a1c';
    sctx.fillRect(-4, -6.4, 10, 4.2);
    sctx.strokeRect(-4, -6.4, 10, 4.2);

    sctx.strokeStyle = '#c48a3e';
    sctx.lineWidth = 3;
    sctx.beginPath();
    sctx.moveTo(14, -12.5);
    sctx.quadraticCurveTo(21, 0, 14, 12.5);
    sctx.stroke();
    sctx.strokeStyle = flag;
    sctx.lineWidth = 1.8;
    sctx.beginPath(); sctx.moveTo(15.4, -9); sctx.quadraticCurveTo(19.6, 0, 15.4, 9); sctx.stroke();

    sctx.strokeStyle = '#f2e6c0';
    sctx.lineWidth = 1.1;
    sctx.beginPath();
    sctx.moveTo(14, -12.5);
    sctx.lineTo(pulled ? 4 : 12, 0);
    sctx.lineTo(14, 12.5);
    sctx.stroke();

    sctx.strokeStyle = '#f5f8ff';
    sctx.lineWidth = 1.5;
    sctx.beginPath(); sctx.moveTo(pulled ? 4 : 11, 0); sctx.lineTo(26, 0); sctx.stroke();
    sctx.fillStyle = '#f5f8ff';
    sctx.beginPath(); sctx.moveTo(26, -2.2); sctx.lineTo(31, 0); sctx.lineTo(26, 2.2); sctx.closePath(); sctx.fill();
    sctx.restore();
  });

  if (sprite) {
    ctx.drawImage(sprite.canvas, -sprite.w / 2 + 6, -sprite.h / 2, sprite.w, sprite.h);
  }
  ctx.restore();
}

/**
 * Kiến trúc cổ điển tối giản đồng tông (đá xám ấm, gỗ lim, ngói nâu & đồng cổ) cho các điểm phụ
 * chưa có file .webp riêng (GIAO_LO, DICH_TRAM, DOANH_TRAI_TAM, Y_XA, DAI_PHONG_HOA) hoặc fallback khi ảnh đang tải.
 */
function drawClassicalAuxiliaryNode(ctx, node, x, y, r, baseFactionCol, isBandit) {
  const roofTint = mixHex('#6b4a33', baseFactionCol || '#8c6d46', 0.38);
  const roofDark = shadeHex(roofTint, -0.35);
  const trimBronze = '#d8b66e';

  ctx.save();
  if (node.tier === 'GIAO_LO') {
    const rad = r * 0.96;
    ctx.fillStyle = '#473e33';
    ctx.strokeStyle = trimBronze;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let s = 0; s < 8; s += 1) {
      const a = (s / 8) * Math.PI * 2 + Math.PI / 8;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad * 0.72;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(218, 192, 138, 0.36)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - rad * 0.68, y); ctx.lineTo(x + rad * 0.68, y);
    ctx.moveTo(x, y - rad * 0.5); ctx.lineTo(x, y + rad * 0.5);
    ctx.stroke();

    const pyPost = y - rad * 0.42;
    ctx.fillStyle = '#4e331c';
    ctx.fillRect(x - 3.5, pyPost - 18, 7, 24);
    ctx.fillStyle = '#cbb07c';
    ctx.strokeStyle = '#3a2512';
    ctx.lineWidth = 1.4;
    ctx.fillRect(x - 19, pyPost - 14, 38, 7);
    ctx.strokeRect(x - 19, pyPost - 14, 38, 7);
    ctx.fillStyle = roofTint;
    ctx.strokeStyle = trimBronze;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 16, pyPost - 16);
    ctx.lineTo(x, pyPost - 28);
    ctx.lineTo(x + 16, pyPost - 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (node.tier === 'DOANH_TRAI_TAM') {
    ctx.fillStyle = '#4a3f2f';
    ctx.strokeStyle = trimBronze;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(x, y + 4, r * 1.06, r * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const tents = [[-28, -10, 15], [28, -10, 15], [0, -24, 19]];
    for (const [tx, ty, ts] of tents) {
      ctx.fillStyle = '#dfd0b2';
      ctx.strokeStyle = roofDark;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x + tx - ts, y + ty + ts * 0.55);
      ctx.lineTo(x + tx, y + ty - ts * 0.85);
      ctx.lineTo(x + tx + ts, y + ty + ts * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = roofTint;
      ctx.beginPath();
      ctx.moveTo(x + tx - ts * 0.45, y + ty + ts * 0.55);
      ctx.lineTo(x + tx, y + ty - ts * 0.85);
      ctx.lineTo(x + tx + ts * 0.45, y + ty + ts * 0.55);
      ctx.closePath();
      ctx.fill();
    }
  } else if (node.tier === 'DAI_PHONG_HOA') {
    ctx.fillStyle = '#494238';
    ctx.strokeStyle = trimBronze;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, r * 0.96, r * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#63594b';
    ctx.strokeStyle = '#262018';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 22, y - 4);
    ctx.lineTo(x - 15, y - 44);
    ctx.lineTo(x + 15, y - 44);
    ctx.lineTo(x + 22, y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (node.tier === 'Y_XA') {
    ctx.fillStyle = '#3f4a3c';
    ctx.strokeStyle = '#9ec9a6';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 5, r * 1.02, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#d8ccb4';
    ctx.strokeStyle = '#3d3022';
    ctx.lineWidth = 1.6;
    ctx.fillRect(x - 24, y - 34, 48, 20);
    ctx.strokeRect(x - 24, y - 34, 48, 20);
    ctx.fillStyle = mixHex('#3d6b56', roofTint, 0.35);
    ctx.strokeStyle = trimBronze;
    ctx.beginPath();
    ctx.moveTo(x - 30, y - 32);
    ctx.lineTo(x, y - 50);
    ctx.lineTo(x + 30, y - 32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (node.tier === 'DICH_TRAM') {
    const w = r * 1.72;
    const h = r * 1.18;
    ctx.fillStyle = '#4c4133';
    ctx.strokeStyle = trimBronze;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, y - h * 0.56);
    ctx.lineTo(x + w * 0.56, y);
    ctx.lineTo(x, y + h * 0.56);
    ctx.lineTo(x - w * 0.56, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = roofTint;
    ctx.strokeStyle = trimBronze;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 28, y - 22);
    ctx.lineTo(x, y - 42);
    ctx.lineTo(x + 28, y - 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    drawCachedCitadel(ctx, CITADEL_SPRITE_TIERS.has(node.tier) ? node.tier : 'HUYEN_THANH', x, y, r, isBandit ? '#8f551d' : (baseFactionCol || '#595248'), false);
  }
  ctx.restore();
}

const CLASSIC_SERIF_STACK = "'Noto Serif', 'Times New Roman', Georgia, serif";

/**
 * Bộ đếm Odometer: theo dõi thay đổi quân số của RIÊNG từng thành (state lưu trên node, không đụng Vue/DOM).
 * Chỉ thành đang thực sự đổi số mới có animation cuộn; số đổi càng đột ngột thì cuộn càng nhanh (phản hồi tức thì).
 */
function advanceTroopOdometer(node, cur, elapsed) {
  let o = node._odo;
  if (!o) {
    o = { from: cur, to: cur, dir: 1, t0: -99, dur: 0.3, p: 1, rolling: false };
    node._odo = o;
    return o;
  }
  if (o.to !== cur) {
    const delta = cur - o.to;
    const abs = Math.abs(delta);
    o.from = o.to;
    o.to = cur;
    o.dir = delta > 0 ? 1 : -1;
    o.t0 = elapsed;
    o.dur = abs >= 30 ? 0.16 : abs >= 8 ? 0.22 : abs >= 3 ? 0.3 : 0.4;
  }
  const raw = (elapsed - o.t0) / o.dur;
  if (raw >= 1 || raw < 0 || o.from === o.to) {
    o.p = 1;
    o.rolling = false;
    o.from = o.to;
  } else {
    const inv = 1 - raw;
    o.p = 1 - inv * inv * inv; // easeOutCubic
    o.rolling = true;
  }
  return o;
}

function drawNumberGlyph(ctx, text, x, y) {
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = 'rgba(40, 22, 8, 0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#fbe9b7';
  ctx.fillText(text, x, y);
}

function drawOdometerDigits(ctx, odo, cur, cx, cy, digitW, fontPx) {
  if (!odo.rolling) {
    drawNumberGlyph(ctx, String(cur), cx, cy);
    return;
  }
  const n = Math.max(String(odo.from).length, String(odo.to).length);
  const fromStr = String(odo.from).padStart(n, ' ');
  const toStr = String(odo.to).padStart(n, ' ');
  const lineH = fontPx * 1.08;
  const x0 = cx - (n * digitW) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 - 2, cy - lineH * 0.5, n * digitW + 4, lineH);
  ctx.clip();
  const p = odo.p;
  for (let i = 0; i < n; i += 1) {
    const fd = fromStr[i];
    const td = toStr[i];
    const xc = x0 + digitW * (i + 0.5);
    if (fd === td) {
      if (td !== ' ') drawNumberGlyph(ctx, td, xc, cy);
      continue;
    }
    const oldY = odo.dir > 0 ? cy - p * lineH : cy + p * lineH;
    const newY = odo.dir > 0 ? cy + (1 - p) * lineH : cy - (1 - p) * lineH;
    if (fd !== ' ') drawNumberGlyph(ctx, fd, xc, oldY);
    if (td !== ' ') drawNumberGlyph(ctx, td, xc, newY);
  }
  ctx.restore();
}

function getNodePlateBorder(relation, isBandit, faction) {
  if (relation === 'SELF') return '#6effaa';
  if (relation === 'ALLY') return '#66eeff';
  if (relation === 'ENEMY') return '#ff5a44';
  if (isBandit) return '#d98c2b';
  if (faction) return faction.color;
  return '#8c7858';
}

export function drawStaticNodeArchitecture(ctx, node, faction, {
  relation = 'NEUTRAL',
  xOverride = null,
  yOverride = null,
} = {}) {
  const tierInfo = CITY_TIER_RULES[node.tier] || CITY_TIER_RULES.HUYEN_THANH;
  const r = tierInfo.radius;
  const x = xOverride !== null ? xOverride : node.x;
  const y = yOverride !== null ? yOverride : node.y;
  const isBandit = node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID;
  const baseFactionCol = isBandit ? '#8f551d' : faction ? faction.color : '#595248';
  const box = computeNodeVisualBox(node, r);

  ctx.save();

  // Chỉ giữ bóng đổ nhẹ dưới chân công trình — KHÔNG vẽ vòng màu phe vây quanh thành (nhận diện chủ thành bằng Đại Kỳ cổ điển + ranh giới lãnh thổ)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 10, box.ringRx * 0.9, box.ringRy * 0.84, 0, 0, Math.PI * 2);
  ctx.fill();

  const readyAsset = getReadyNodeAsset(node.tier);
  if (readyAsset) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(readyAsset.img, x - box.drawW / 2, y - box.drawH / 2, box.drawW, box.drawH);
  } else {
    drawClassicalAuxiliaryNode(ctx, node, x, y, r, baseFactionCol, isBandit);
  }

  const tw = node.labelWidth || 200;
  const tagY = Math.round(y + box.drawH * 0.45 + 22);
  const plateX = x - tw / 2 - 22;
  const plateW = tw + 44;
  const plateBorder = getNodePlateBorder(relation, isBandit, faction);

  ctx.fillStyle = 'rgba(32, 22, 12, 0.8)';
  ctx.strokeStyle = plateBorder;
  ctx.lineWidth = relation === 'SELF' || relation === 'ENEMY' ? 4 : 3.4;
  ctx.fillRect(plateX, tagY - 25, plateW, 50);
  if (faction || isBandit) {
    ctx.fillStyle = isBandit ? '#d98c2b' : faction.color;
    ctx.fillRect(plateX + 3, tagY - 22, 9, 44);
  }
  ctx.strokeRect(plateX, tagY - 25, plateW, 50);

  ctx.font = node.tier === 'DO_THANH' ? '900 38px system-ui, sans-serif' : '800 33px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff7de';
  ctx.fillText(node.labelText || node.short || node.name || '', x + (faction || isBandit ? 5 : 0), tagY);

  ctx.restore();
}
/**
 * PHA 2 (ĐỘNG — Vẽ nhẹ 60 FPS đè lên công trình đã bake ở lớp tĩnh):
 * - Badge số quân + tốc hồi nằm GỌN trong khoảng sân trống ở giữa mỗi công trình.
 * - Đại kỳ phe bay, thanh máu tường thành, huy hiệu lúa & khóa kho, tướng đồn trú, pháo/nỏ & sương mù.
 */
export function drawDynamicNodeOverlays(ctx, node, faction, {
  elapsed = 0,
  hoveredCode = null,
  cursors = null,
  stationedGenerals = [],
  fogHidden = false,
  intelBadge = '',
  relation = 'NEUTRAL',
  staticBaked = false,
} = {}) {
  const tierInfo = CITY_TIER_RULES[node.tier] || CITY_TIER_RULES.HUYEN_THANH;
  const r = tierInfo.radius;
  const isBandit = node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID;
  const isShaking = node.siegeShake > 0.015;
  const shakeX = isShaking ? Math.sin(elapsed * 64) * node.siegeShake * 8 : 0;
  const shakeY = isShaking ? Math.cos(elapsed * 58) * node.siegeShake * 6 : 0;
  const x = node.x + shakeX;
  const y = node.y + shakeY;
  const box = computeNodeVisualBox(node, r);

  if (!staticBaked || node.tier === 'DOANH_TRAI_TAM') {
    drawStaticNodeArchitecture(ctx, node, faction, { relation, xOverride: x, yOverride: y });
  }

  if (node.tier === 'DOANH_TRAI_TAM' && typeof node.tempTimer === 'number' && node.tempMax) {
    const ratio = Math.max(0, node.tempTimer / node.tempMax);
    ctx.strokeStyle = '#9ef5bc';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(x, y + 4, r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
  }

  const wallMax = Math.max(1, Number(node.wallMaxHp || tierInfo.wallMaxHp || 55));
  const wallHp = Math.max(0, Number(node.wallHp ?? wallMax));
  const wallRatio = Math.max(0, Math.min(1, wallHp / wallMax));
  const isWallBroken = wallHp <= 0.5;
  const rawFlagLbl = isBandit ? tr('cr.banditTag', 'BND') : faction ? String(faction.regionName || faction.baseName || faction.id || '').trim() : '';
  const flagTxt = rawFlagLbl ? rawFlagLbl.split(/\s+/)[0].slice(0, 4).toUpperCase() : '';

  if (node.flash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.42, node.flash * 0.6);
    ctx.fillStyle = '#fff5cc';
    ctx.beginPath();
    ctx.ellipse(x, y, box.drawW * 0.44, box.drawH * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (node.huntBuff) {
    ctx.strokeStyle = '#ffe675';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, box.ringRx + 14 + Math.sin(node.pulse || 0) * 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000d';
    ctx.strokeText(`${node.huntBuff.icon} ${node.huntBuff.name}`, x, y - box.drawH * 0.5 - 48);
    ctx.fillStyle = '#fff09c';
    ctx.fillText(`${node.huntBuff.icon} ${node.huntBuff.name}`, x, y - box.drawH * 0.5 - 48);
  }

  if (node.burnTimer > 0) {
    const glow = 0.25 + Math.abs(Math.sin(elapsed * 12)) * 0.35;
    ctx.strokeStyle = `rgba(255, 88, 32, ${glow})`;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, box.ringRx + 9, box.ringRy + 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (node.tier === 'DAI_PHONG_HOA') {
    ctx.fillStyle = '#ff6a22';
    ctx.beginPath();
    ctx.arc(x, y - 48, 9 + Math.sin(elapsed * 14) * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff09c';
    ctx.beginPath();
    ctx.arc(x, y - 48, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (!fogHidden && (node.burnTimer > 0 || isWallBroken)) {
    const fl = Math.sin(elapsed * 22 + node.x) * 4;
    ctx.fillStyle = '#ff5719';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.65, y - r * 0.2);
    ctx.quadraticCurveTo(x - r * 0.55 + fl, y - r * 0.78, x - r * 0.42, y - r * 0.2);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(x - r * 0.54, y - r * 0.3, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // ĐẠI KỲ CỔ ĐIỂN TAM QUỐC BÊN SƯỜN PHẢI CÔNG TRÌNH (cột gỗ đai đồng, mũi kích vàng, tua rua bay gió & cờ lụa có nếp sóng 3D)
  if (faction || isBandit) {
    const fx = Math.round(x + box.drawW * 0.4);
    const fy = Math.round(y - box.drawH * 0.1);
    const phase = elapsed * 3.8 + node.x * 0.02 + node.y * 0.015;
    const w1 = Math.sin(phase) * 4.2;
    const w2 = Math.sin(phase - 1.35) * 5.2;
    const w3 = Math.cos(phase - 0.7) * 3.1;
    const baseCol = isBandit ? '#a85a1c' : faction.color;
    const clothDark = mixHex(baseCol, '#1a0e06', 0.36);
    const clothLight = mixHex(baseCol, '#fff4d6', 0.24);
    const trimGold = '#e6c273';
    const isSelfFlag = relation === 'SELF';
    const isAllyFlag = relation === 'ALLY';
    const isEnemyFlag = relation === 'ENEMY';
    const relCol = isSelfFlag ? '#7dffb2' : isAllyFlag ? '#76ecff' : isEnemyFlag ? '#ff6a52' : '#f2d38a';
    const poleTopY = fy - 76;
    const poleBotY = fy + 26;

    ctx.save();
    // Bóng đổ mềm dưới chân cột cờ
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(fx + 2, poleBotY + 1, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cột cờ gỗ lim thuôn nhẹ + 2 đai đồng cổ
    ctx.fillStyle = '#472c18';
    ctx.strokeStyle = '#1c1008';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(fx - 3.2, poleBotY);
    ctx.lineTo(fx - 1.9, poleTopY + 10);
    ctx.lineTo(fx + 1.9, poleTopY + 10);
    ctx.lineTo(fx + 3.2, poleBotY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#c89e4c';
    ctx.fillRect(fx - 3.4, poleTopY + 14, 6.8, 3.2);
    ctx.fillRect(fx - 3.6, poleTopY + 50, 7.2, 3.2);

    // Mũi kích đồng vàng trên đỉnh cột
    ctx.fillStyle = '#f2d282';
    ctx.strokeStyle = '#3b240c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(fx, poleTopY - 11);
    ctx.lineTo(fx + 4.8, poleTopY + 2);
    ctx.lineTo(fx, poleTopY + 10);
    ctx.lineTo(fx - 4.8, poleTopY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Chùm tua rua đỏ/vàng rủ mềm dưới mũi kích
    ctx.strokeStyle = isEnemyFlag ? '#d93c2a' : '#d69e36';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(fx, poleTopY + 9);
    ctx.quadraticCurveTo(fx - 7 + w1 * 0.35, poleTopY + 20, fx - 10 + w2 * 0.45, poleTopY + 30);
    ctx.moveTo(fx, poleTopY + 9);
    ctx.quadraticCurveTo(fx - 2 + w1 * 0.25, poleTopY + 22, fx - 4 + w2 * 0.35, poleTopY + 32);
    ctx.stroke();

    // Đường biên lá cờ lụa uốn 2 nhịp sóng cổ điển (có đuôi nhọn mềm mại)
    const topY = poleTopY + 13;
    const botY = poleTopY + 54;
    const flagLen = 84;
    const traceSilkFlag = () => {
      ctx.beginPath();
      ctx.moveTo(fx + 2, topY);
      ctx.bezierCurveTo(
        fx + flagLen * 0.32, topY - 4 + w1,
        fx + flagLen * 0.68, topY + 6 + w2,
        fx + flagLen, topY + 2 + w3,
      );
      ctx.lineTo(fx + flagLen - 11, (topY + botY) * 0.5 + w2 * 0.45);
      ctx.lineTo(fx + flagLen - 2, botY - 2 + w3);
      ctx.bezierCurveTo(
        fx + flagLen * 0.66, botY + 5 + w2 * 0.85,
        fx + flagLen * 0.32, botY - 5 + w1 * 0.85,
        fx + 2, botY,
      );
      ctx.closePath();
    };

    // Đổ nền lụa gradient theo nếp sóng (sáng-tối tạo độ phồng vải thật, không phẳng như mô hình)
    const silkGrad = ctx.createLinearGradient(fx + 2, topY, fx + flagLen, botY);
    silkGrad.addColorStop(0, clothDark);
    silkGrad.addColorStop(0.28, clothLight);
    silkGrad.addColorStop(0.58, baseCol);
    silkGrad.addColorStop(0.82, clothDark);
    silkGrad.addColorStop(1, clothLight);

    traceSilkFlag();
    ctx.fillStyle = silkGrad;
    ctx.fill();

    // Đường gân bóng nếp gấp vải lụa bên trong cờ
    ctx.save();
    traceSilkFlag();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 245, 215, 0.16)';
    ctx.beginPath();
    ctx.moveTo(fx + 20, topY - 6);
    ctx.quadraticCurveTo(fx + 28, (topY + botY) * 0.5 + w1 * 0.4, fx + 22, botY + 8);
    ctx.lineTo(fx + 35, botY + 8);
    ctx.quadraticCurveTo(fx + 40, (topY + botY) * 0.5 + w1 * 0.4, fx + 32, topY - 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(15, 8, 4, 0.22)';
    ctx.beginPath();
    ctx.moveTo(fx + 48, topY - 6);
    ctx.quadraticCurveTo(fx + 54, (topY + botY) * 0.5 + w2 * 0.4, fx + 50, botY + 8);
    ctx.lineTo(fx + 62, botY + 8);
    ctx.quadraticCurveTo(fx + 66, (topY + botY) * 0.5 + w2 * 0.4, fx + 60, topY - 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Viền mực trầm + đường viền gấm vàng cổ điển mảnh
    traceSilkFlag();
    ctx.strokeStyle = 'rgba(24, 14, 6, 0.85)';
    ctx.lineWidth = 3.4;
    ctx.stroke();

    traceSilkFlag();
    ctx.strokeStyle = trimGold;
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // Chỉ dấu quan hệ gọn gàng (★ Phe Ta / ✦ Đồng Minh / ⚔ Địch) ngay bên trên đỉnh kích
    if (isSelfFlag || isAllyFlag || isEnemyFlag) {
      const crestY = poleTopY - 21;
      ctx.font = `900 17px ${CLASSIC_SERIF_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = 'rgba(20, 10, 4, 0.92)';
      const sym = isSelfFlag ? '★' : isAllyFlag ? '✦' : '⚔';
      ctx.strokeText(sym, fx, crestY);
      ctx.fillStyle = relCol;
      ctx.fillText(sym, fx, crestY);
    }

    // Chữ hiệu thế lực kiểu thư pháp cổ điển trên thân cờ
    ctx.font = `800 19px ${CLASSIC_SERIF_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = 'rgba(24, 12, 4, 0.92)';
    const txtX = fx + 38;
    const txtY = (topY + botY) * 0.5 + w1 * 0.35;
    ctx.strokeText(flagTxt, txtX, txtY);
    ctx.fillStyle = '#fff5d6';
    ctx.fillText(flagTxt, txtX, txtY);
    ctx.restore();
  }

  // TƯỚNG ĐANG TRẤN THỦ
  if (!fogHidden && stationedGenerals.length > 0 && faction) {
    const showGens = stationedGenerals.slice(0, 2);
    showGens.forEach((g, idx) => {
      const gx = showGens.length === 1 ? x - box.drawW * 0.38 : x + (idx === 0 ? -box.drawW * 0.41 : box.drawW * 0.41);
      const gy = y - box.drawH * 0.14;
      drawGeneralUnit(ctx, g, gx, gy, idx === 0 ? 1 : -1, 0, faction.color, elapsed, 1.05, false);
      drawCanvasGeneralBanner(ctx, g.role, gx, gy - 54, 0.92);
      if (g.name) {
        const gLabel = String(g.name).slice(0, 12);
        ctx.font = '800 13px Inter, "Segoe UI", sans-serif';
        const lw = Math.max(54, gLabel.length * 7.6 + 12);
        ctx.fillStyle = 'rgba(14, 11, 8, 0.88)';
        ctx.strokeStyle = 'rgba(232, 196, 116, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.fillRect(gx - lw / 2, gy + 18, lw, 19);
        ctx.strokeRect(gx - lw / 2, gy + 18, lw, 19);
        ctx.fillStyle = '#f8e7b8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(gLabel, gx, gy + 27.5);
      }
    });
  }

  // THANH MÁU TƯỜNG THÀNH PHÍA TRÊN CÔNG TRÌNH
  const barW = Math.max(108, Math.round(r * 1.56));
  const barH = 13;
  const barX = x - barW / 2;
  const barY = Math.round(y - box.drawH * 0.46 - 14);
  if (!fogHidden) {
    ctx.fillStyle = 'rgba(10, 8, 6, 0.92)';
    ctx.strokeStyle = isWallBroken ? '#ff5736' : '#c9a65a';
    ctx.lineWidth = 2.4;
    ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
    ctx.strokeRect(barX - 2, barY - 2, barW + 4, barH + 4);
    if (wallRatio > 0) {
      ctx.fillStyle = wallRatio > 0.55 ? '#5ce69a' : wallRatio > 0.25 ? '#f5c242' : '#ff5a36';
      ctx.fillRect(barX, barY, barW * wallRatio, barH);
    }
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = 'rgba(0,0,0,0.95)';
    const wallTxt = isWallBroken ? tr('cr.wallBroken', '💥 BREACHED') : `🧱 ${Math.ceil(wallHp)}/${wallMax}`;
    ctx.strokeText(wallTxt, x, barY - 13);
    ctx.fillStyle = isWallBroken ? '#ff8f75' : '#e8f7e4';
    ctx.fillText(wallTxt, x, barY - 13);
  }
  // Thành địch chưa rõ quân số: không vẽ vòng tròn bao quanh thành (chỉ hiển thị dấu ? trong khung số sân thành)

  if (intelBadge && !fogHidden) {
    ctx.save();
    const pulse = 0.65 + Math.abs(Math.sin(elapsed * 7)) * 0.35;
    ctx.strokeStyle = `rgba(255, 168, 54, ${pulse})`;
    ctx.lineWidth = 4.8;
    ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.ellipse(x, y + 6, box.ringRx + 14, box.ringRy + 10, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#000e';
    ctx.strokeText(intelBadge, x, barY - 36);
    ctx.fillStyle = '#ffbe4f';
    ctx.fillText(intelBadge, x, barY - 36);
    ctx.restore();
  }

  // BADGE SỐ QUÂN & TỐC HỒI CĂN GỌN VÀO KHOẢNG SÂN TRỐNG Ở GIỮA CÔNG TRÌNH
  const courtX = x + box.courtOffsetX;
  const courtY = y + box.courtOffsetY;
  const regen = node.cachedRegen || 0;
  const subLabel = fogHidden
    ? tr('cr.unknown', '🌫️ ?')
    : node.tier === 'DOANH_TRAI_TAM' && typeof node.tempTimer === 'number'
      ? `+${regen}/s · ${Math.ceil(node.tempTimer)}s`
      : (isBandit ? `🏴+${regen}/s` : faction ? `+${regen}/s` : tr('cr.neutral', 'Neutral'));

  // KHUNG SỐ QUÂN HOÀI CỔ: giấy da nâu trầm bán trong suốt + viền đồng mảnh + chữ Serif vàng ngà (không khối đen kịt)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mainPx = node.tier === 'DO_THANH' ? 31 : 27;
  const mainFont = `800 ${mainPx}px ${CLASSIC_SERIF_STACK}`;
  const subFont = `italic 700 15px ${CLASSIC_SERIF_STACK}`;
  ctx.font = mainFont;
  const digitW = Math.ceil(ctx.measureText('0').width);
  const curTroops = Math.max(0, Math.floor(node.troops));
  const odo = fogHidden ? null : advanceTroopOdometer(node, curTroops, elapsed);
  if (fogHidden) node._odo = null;
  const digitCount = fogHidden ? 1 : String(Math.max(odo.from, odo.to, curTroops)).length;
  const wMain = fogHidden ? ctx.measureText('?').width : digitCount * digitW;
  ctx.font = subFont;
  const wSub = ctx.measureText(subLabel).width;

  const badgeW = Math.max(58, Math.min(132, Math.ceil(Math.max(wMain + 20, wSub + 16))));
  const badgeH = 42;
  const bx = Math.round(courtX - badgeW / 2);
  const by = Math.round(courtY - badgeH / 2);

  ctx.fillStyle = 'rgba(66, 44, 22, 0.52)';
  ctx.fillRect(bx, by, badgeW, badgeH);
  ctx.strokeStyle = 'rgba(214, 170, 92, 0.92)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(bx, by, badgeW, badgeH);
  ctx.strokeStyle = getNodePlateBorder(relation, isBandit, faction);
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(bx + 3, by + 3, badgeW - 6, badgeH - 6);
  ctx.globalAlpha = 1;

  const numY = courtY - 6;
  ctx.font = mainFont;
  if (fogHidden) {
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(40, 22, 8, 0.85)';
    ctx.strokeText('?', courtX, numY);
    ctx.fillStyle = '#e6d6b0';
    ctx.fillText('?', courtX, numY);
  } else {
    drawOdometerDigits(ctx, odo, curTroops, courtX, numY, digitW, mainPx);
  }

  ctx.font = subFont;
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(40, 22, 8, 0.8)';
  ctx.strokeText(subLabel, courtX, courtY + 13);
  ctx.fillStyle = fogHidden ? '#cdbf9c' : isBandit ? '#ffd285' : '#f4e0a8';
  ctx.fillText(subLabel, courtX, courtY + 13);
  ctx.restore();

  // HUY HIỆU KHO LƯƠNG & KHÓA XUẤT LƯƠNG PHÍA DƯỚI BIỂN TÊN THÀNH
  const tagY = Math.round(y + box.drawH * 0.45 + 22);
  if (!fogHidden && (faction || node.tier === 'KHO_LUONG')) {
    const gVal = Math.max(0, Math.floor(Number(node.localGrain ?? 0)));
    const gMax = Math.max(1, Math.round(Number(node.localGrainMax || (node.tier === 'KHO_LUONG' ? 2400 : 1400))));
    const gRatio = Math.max(0, Math.min(1, gVal / gMax));
    if (node._grainLabelInt !== gVal) {
      node._grainLabelInt = gVal;
      node._grainLabelTxt = `🌾 ${gVal}`;
    }
    const isLow = gRatio < 0.25;
    const isMid = !isLow && gRatio < 0.55;
    const gColor = isLow ? '#ef4444' : isMid ? '#eab308' : '#4ade80';
    const gTextCol = isLow ? '#fca5a5' : isMid ? '#fef08a' : '#dcfce7';
    const gw = 148;
    const gh = 30;
    const gx = x - gw / 2;
    const gy = tagY + 28;

    ctx.fillStyle = isLow ? 'rgba(42, 12, 10, 0.92)' : 'rgba(12, 10, 7, 0.9)';
    ctx.strokeStyle = gColor;
    ctx.lineWidth = 2.4;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeRect(gx, gy, gw, gh);

    const barPad = 4;
    const gBarW = gw - barPad * 2;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(gx + barPad, gy + gh - 7, gBarW, 4);
    ctx.fillStyle = gColor;
    ctx.fillRect(gx + barPad, gy + gh - 7, Math.max(2, Math.round(gBarW * gRatio)), 4);

    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = gTextCol;
    ctx.fillText(node._grainLabelTxt, x, gy + 12);

    if (node.supplyLocked) {
      const lx = gx + gw + 5;
      ctx.fillStyle = 'rgba(42, 24, 10, 0.94)';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.fillRect(lx, gy, 30, gh);
      ctx.strokeRect(lx, gy, 30, gh);
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillStyle = '#fde68a';
      ctx.fillText('🔒', lx + 15, gy + 15);
    }
  }

  if (node.wounded > 0) {
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#8ef5b3';
    ctx.fillText(`🏥+${node.wounded}`, x + box.drawW * 0.5 + 34, y + 8);
  }

  if (tierInfo.turret && faction && Math.floor(node.troops) >= tierInfo.turret.minTroops) {
    const isFocused = hoveredCode === node.code || cursors?.F1?.focusCode === node.code || cursors?.F2?.focusCode === node.code;
    if (isFocused) {
      ctx.strokeStyle = tierInfo.turret.kind === 'CANNON'
        ? 'rgba(255, 168, 76, 0.42)'
        : node.tier === 'DOANH_TRAI_TAM'
          ? 'rgba(130, 245, 175, 0.42)'
          : 'rgba(255, 232, 152, 0.28)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(x, y, tierInfo.turret.range, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (tierInfo.turret.kind === 'CANNON') {
      const ang = node.cannonAngle || 0;
      const cxTurret = x + Math.cos(ang) * (r * 0.82);
      const cyTurret = y + Math.sin(ang) * (r * 0.68);
      drawAncientCannon(ctx, cxTurret, cyTurret, ang, {
        scale: 1.38,
        recoil: node.cannonRecoil || 0,
        flag: faction.color,
        elapsed,
      });
    } else if (node.tier === 'DOANH_TRAI_TAM') {
      const ang = node.cannonAngle || 0;
      const cxTurret = x + Math.cos(ang) * (r * 0.72);
      const cyTurret = y + Math.sin(ang) * (r * 0.58);
      drawRepeatingCrossbow(ctx, cxTurret, cyTurret, ang, {
        scale: 1.4,
        recoil: node.cannonRecoil || 0,
        flag: faction.color,
      });
    }
  }
}

export function drawFortressCitadel(ctx, node, faction, opts = {}) {
  drawDynamicNodeOverlays(ctx, node, faction, { ...opts, staticBaked: false });
}

/**
 * Vẽ Địa Hình Cố Định Đồng Bộ Bản Đồ Chính:
 * - Đa giác lãnh thổ từng vùng & vùng trực thuộc (ghi rõ VD: "KÝ CHÂU · TRỰC THUỘC KHƯƠNG")
 * - Miền sinh thái bản đồ chính (Sa mạc, Sơn lâm, Bình nguyên, Gò đồi)
 * - Bờ Biển & Quần Đảo Thủy Chiến + Hệ thống Sông Thật Đổi Dòng (Hoàng Hà, Trường Giang, Hán Thủy...) + Hồ Lớn + Dãy Núi Hiểm Yếu!
 */
// ── HÀM VẼ ĐỊA HÌNH THỦY MẶC CỔ ĐIỂN (TÙNG BÁCH, ĐỒI NÚI SƠN THỦY, HỒ TỰ NHIÊN) ──
function drawClassicalPineTree(ctx, x, y, r, shadeIdx = 0) {
  const palettes = [
    ['#1e2d1a', '#2c4024', '#3d5330', '#687647'],
    ['#23331e', '#324729', '#455b35', '#74824f'],
    ['#1b2919', '#293d24', '#395031', '#607046'],
  ];
  const pal = palettes[Math.abs(shadeIdx) % palettes.length];
  // Bóng tán cây dịu trên nền giấy cổ
  ctx.fillStyle = 'rgba(18, 24, 14, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.18, y + r * 0.44, r * 0.92, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  // Thân tùng mảnh cổ điển
  ctx.strokeStyle = '#382a1c';
  ctx.lineWidth = Math.max(1.8, r * 0.14);
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.46);
  ctx.lineTo(x, y - r * 0.15);
  ctx.stroke();
  // 3 tầng tán lá tùng xếp lớp kiểu tranh thủy mặc
  const tiers = [
    { oy: 0.14, w: 0.96, h: 0.56, col: pal[0] },
    { oy: -0.18, w: 0.78, h: 0.52, col: pal[1] },
    { oy: -0.48, w: 0.54, h: 0.46, col: pal[2] },
  ];
  for (let t = 0; t < tiers.length; t += 1) {
    const tr = tiers[t];
    ctx.fillStyle = tr.col;
    ctx.beginPath();
    ctx.moveTo(x, y + (tr.oy - tr.h) * r);
    ctx.quadraticCurveTo(x - tr.w * 0.45 * r, y + (tr.oy - tr.h * 0.15) * r, x - tr.w * r, y + tr.oy * r);
    ctx.quadraticCurveTo(x - tr.w * 0.35 * r, y + (tr.oy + 0.14) * r, x, y + (tr.oy + 0.08) * r);
    ctx.quadraticCurveTo(x + tr.w * 0.35 * r, y + (tr.oy + 0.14) * r, x + tr.w * r, y + tr.oy * r);
    ctx.quadraticCurveTo(x + tr.w * 0.45 * r, y + (tr.oy - tr.h * 0.15) * r, x, y + (tr.oy - tr.h) * r);
    ctx.closePath();
    ctx.fill();
  }
  // Nét bắt sáng rìu nắng nhẹ phía tây-bắc tán cây
  ctx.fillStyle = pal[3];
  ctx.globalAlpha = 0.52;
  ctx.beginPath();
  ctx.moveTo(x, y - 0.92 * r);
  ctx.quadraticCurveTo(x - 0.34 * r, y - 0.62 * r, x - 0.44 * r, y - 0.46 * r);
  ctx.quadraticCurveTo(x - 0.12 * r, y - 0.42 * r, x + 0.05 * r, y - 0.46 * r);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

function traceOrganicLakePath(ctx, cx, cy, rx, ry, seed = 1) {
  const segs = 16;
  const pts = [];
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const wobble = 1
      + Math.sin(a * 2 + seed * 1.7) * 0.12
      + Math.cos(a * 3 - seed * 2.3) * 0.08
      + Math.sin(a * 5 + seed * 0.9) * 0.04;
    pts.push({
      x: cx + Math.cos(a) * rx * wobble,
      y: cy + Math.sin(a) * ry * wobble,
    });
  }
  ctx.beginPath();
  const firstMidX = (pts[segs - 1].x + pts[0].x) * 0.5;
  const firstMidY = (pts[segs - 1].y + pts[0].y) * 0.5;
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < segs; i += 1) {
    const cur = pts[i];
    const next = pts[(i + 1) % segs];
    ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + next.x) * 0.5, (cur.y + next.y) * 0.5);
  }
  ctx.closePath();
}

function drawClassicalMapLabel(ctx, text, x, y, size = 28, fill = '#f4ead2', stroke = 'rgba(20, 15, 10, 0.88)', italic = true) {
  ctx.save();
  ctx.font = `${italic ? 'italic ' : ''}700 ${size}px Georgia, "Times New Roman", "Noto Serif", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3.5, size * 0.19);
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

// === NỀN ĐỊA HÌNH GHÉP Ô MẬT ĐỘ CAO 512×512 THEO TỌA ĐỘ THẾ GIỚI (NÉT CĂNG KỂ CẢ ZOOM 400%, 0MS/FRAME!) ===
const worldTerrainTileCache = new Map();

function getOrCreateWorldTerrainTile(biomeCode = 'TRUNG_NGUYEN') {
  if (typeof document === 'undefined') return null;
  const key = biomeCode || 'TRUNG_NGUYEN';
  const cached = worldTerrainTileCache.get(key);
  if (cached) return cached;

  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  if (!g) return null;

  const palettes = {
    THAO_NGUYEN: { base: '#9e855b', patchA: '#b49a6c', patchB: '#7d6844', tuft: '#5c6638', tuftHi: '#8a9152', rock: '#6b5e4b', rockHi: '#bfa989', arid: true },
    BAC_CUONG: { base: '#87816d', patchA: '#9d9782', patchB: '#666355', tuft: '#4e5d48', tuftHi: '#7b8a72', rock: '#5c5e61', rockHi: '#b4b8bd', arid: true },
    TRUNG_NGUYEN: { base: '#8e8458', patchA: '#a49968', patchB: '#716a46', tuft: '#4b6333', tuftHi: '#7c9454', rock: '#696254', rockHi: '#b5aa94', arid: false },
    GIANG_NAM: { base: '#6f8252', patchA: '#829660', patchB: '#54663d', tuft: '#3a592b', tuftHi: '#6b8f4c', rock: '#5b6359', rockHi: '#9ea89b', arid: false },
    BA_THUC: { base: '#757d54', patchA: '#8b9164', patchB: '#596141', tuft: '#3f5931', tuftHi: '#6f8a52', rock: '#5c5a52', rockHi: '#a6a293', arid: false },
    RUNG_RAM: { base: '#587143', patchA: '#6b8751', patchB: '#415731', tuft: '#2b4a22', tuftHi: '#567d3d', rock: '#50574a', rockHi: '#8f9986', arid: false },
  };
  const pal = palettes[key] || palettes.TRUNG_NGUYEN;

  // PRNG cố định theo từng biome
  let seed = 42421;
  for (let i = 0; i < key.length; i += 1) seed = (seed * 37 + key.charCodeAt(i)) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Helper vẽ lặp không viền (wrap 512px)
  const drawWrapped = (x, y, r, fn) => {
    const oxs = [0];
    const oys = [0];
    if (x - r < 0) oxs.push(S);
    if (x + r > S) oxs.push(-S);
    if (y - r < 0) oys.push(S);
    if (y + r > S) oys.push(-S);
    for (let i = 0; i < oxs.length; i += 1) {
      for (let j = 0; j < oys.length; j += 1) {
        fn(x + oxs[i], y + oys[j]);
      }
    }
  };

  // 1. Nền địa hình hữu cơ nhiều lớp (không bao giờ lộ ô vuông lặp)
  g.fillStyle = pal.base;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 36; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 42 + rand() * 88;
    const col = i % 2 === 0 ? pal.patchA : pal.patchB;
    drawWrapped(x, y, r, (wx, wy) => {
      const gr = g.createRadialGradient(wx, wy, r * 0.1, wx, wy, r);
      gr.addColorStop(0, col);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.34;
      g.fillStyle = gr;
      g.beginPath();
      g.arc(wx, wy, r, 0, Math.PI * 2);
      g.fill();
    });
  }
  g.globalAlpha = 1;

  // 2. Hạt đất/cát siêu mịn 1–2px sắc nét
  const img = g.getImageData(0, 0, S, S);
  const d = img.data;
  const amp = pal.arid ? 17 : 13;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 2 * amp;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.85));
  }
  g.putImageData(img, 0, 0);

  // 3. Gợn cát gió / đường đồng mức đất sắc cạnh
  g.lineCap = 'round';
  const ridgeCount = pal.arid ? 44 : 26;
  for (let i = 0; i < ridgeCount; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    const len = 24 + rand() * 52;
    const bend = (rand() - 0.5) * 10;
    drawWrapped(x, y, len, (wx, wy) => {
      g.strokeStyle = 'rgba(38, 30, 18, 0.18)';
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(wx, wy + 1.5);
      g.quadraticCurveTo(wx + len * 0.5, wy + bend + 1.5, wx + len, wy + 2.5);
      g.stroke();

      g.strokeStyle = 'rgba(246, 234, 200, 0.22)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(wx, wy);
      g.quadraticCurveTo(wx + len * 0.5, wy + bend, wx + len, wy + 1);
      g.stroke();
    });
  }

  // 4. Sỏi đá tự nhiên có bóng đổ & cạnh bắt sáng (rất nét khi zoom 300–400%!)
  const rockCount = pal.arid ? 68 : 42;
  for (let i = 0; i < rockCount; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    const rx = 2.4 + rand() * 5.2;
    const ry = rx * (0.55 + rand() * 0.35);
    const rot = rand() * Math.PI;
    drawWrapped(x, y, rx + 4, (wx, wy) => {
      g.save();
      g.translate(wx, wy);
      g.rotate(rot);
      g.fillStyle = 'rgba(20, 16, 10, 0.28)';
      g.beginPath();
      g.ellipse(1.2, 1.5, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = pal.rock;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = pal.rockHi;
      g.beginPath();
      g.ellipse(-rx * 0.24, -ry * 0.22, rx * 0.45, ry * 0.4, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    });
  }

  // 5. Khóm cỏ / bụi cây thấp sắc nét (từng nhánh lá nhỏ có bóng & ánh sáng)
  const tuftCount = pal.arid ? 56 : 115;
  for (let i = 0; i < tuftCount; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    const sz = 4.5 + rand() * 5.5;
    drawWrapped(x, y, sz + 4, (wx, wy) => {
      g.fillStyle = 'rgba(20, 18, 12, 0.20)';
      g.beginPath();
      g.ellipse(wx + 1, wy + 2, sz * 0.85, sz * 0.36, 0, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 1.3;
      g.strokeStyle = pal.tuft;
      g.beginPath();
      g.moveTo(wx, wy + 1); g.quadraticCurveTo(wx - sz * 0.45, wy - sz * 0.45, wx - sz * 0.72, wy - sz * 0.78);
      g.moveTo(wx, wy + 1); g.quadraticCurveTo(wx - sz * 0.08, wy - sz * 0.65, wx + sz * 0.05, wy - sz);
      g.moveTo(wx, wy + 1); g.quadraticCurveTo(wx + sz * 0.42, wy - sz * 0.45, wx + sz * 0.72, wy - sz * 0.72);
      g.stroke();
      g.lineWidth = 0.9;
      g.strokeStyle = pal.tuftHi;
      g.beginPath();
      g.moveTo(wx - 0.5, wy); g.quadraticCurveTo(wx - sz * 0.12, wy - sz * 0.55, wx + sz * 0.02, wy - sz * 0.9);
      g.stroke();
    });
  }

  worldTerrainTileCache.set(key, c);
  return c;
}

/**
 * Phủ nền địa hình ghép ô 512×512 trực tiếp theo TỌA ĐỘ THẾ GIỚI (380px thế giới / ô):
 * - Giữ nguyên màu vùng miền & đường bờ biển từ bản đồ Đại Hán bên dưới.
 * - Khi zoom 100% đến 400%, mọi hạt cát, sỏi đá, khóm cỏ đều nét căng chuẩn 1:1 (0ms mỗi frame!).
 */
export function drawWorldSpaceCrispGround(ctx, biomeCode, W = 5400, H = 3040, terrainFeatures = null) {
  const tile = getOrCreateWorldTerrainTile(biomeCode);
  if (!tile || !ctx) return;
  const pat = ctx.createPattern(tile, 'repeat');
  if (!pat) return;

  const worldTileSize = 380;
  const scale = worldTileSize / tile.width;

  ctx.save();
  // Phủ kín 100% (opaque) vì staticSceneCanvas dùng alpha:false (nền khởi tạo đen) — tránh bị loang nền đen tối thui!
  ctx.scale(scale, scale);
  ctx.globalAlpha = 1;
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, W / scale, H / scale);
  ctx.restore();
}

// Giữ lại hàm cũ tương thích nếu nơi khác gọi
export function drawCrispTerrainDetailOverlay(ctx, biomeCode, bufW, bufH, offsetX = 0, offsetY = 0) {
  if (!ctx || !bufW || !bufH) return;
  const tile = getOrCreateWorldTerrainTile(biomeCode);
  if (!tile) return;
  const pat = ctx.createPattern(tile, 'repeat');
  if (!pat) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const ox = ((offsetX % 512) + 512) % 512;
  const oy = ((offsetY % 512) + 512) % 512;
  ctx.translate(ox - 512, oy - 512);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, bufW + 1024, bufH + 1024);
  ctx.restore();
}

// === NỀN ĐẠI DƯƠNG & QUẦN ĐẢO THỦY CHIẾN CỔ ĐIỂN (BAKE 1 LẦN -> NÉT CĂNG 400%, 0MS/FRAME!) ===
let cachedOceanTile = null;

function getOrCreateOceanWaveTile() {
  if (typeof document === 'undefined') return null;
  if (cachedOceanTile) return cachedOceanTile;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  if (!g) return null;

  g.fillStyle = '#1d4456';
  g.fillRect(0, 0, S, S);

  let seed = 88219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Mảng nước sâu/nông tự nhiên (lặp không viền)
  for (let i = 0; i < 28; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 55 + rand() * 95;
    const col = i % 2 === 0 ? '#245266' : '#163646';
    const gr = g.createRadialGradient(x, y, r * 0.1, x, y, r);
    gr.addColorStop(0, col);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.42;
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;

  // Vân sóng thủy mặc cổ điển (nét mảnh sắc nét ở mọi mức zoom)
  g.lineCap = 'round';
  for (let row = 0; row < 16; row += 1) {
    const y = row * 32 + 16;
    for (let col = 0; col < 10; col += 1) {
      const x = col * 51.2 + (row % 2 ? 25.6 : 0);
      g.strokeStyle = 'rgba(182, 224, 236, 0.17)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(x - 18, y + 3);
      g.quadraticCurveTo(x, y - 5, x + 18, y + 3);
      g.stroke();
      g.strokeStyle = 'rgba(12, 32, 44, 0.22)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(x - 14, y + 6);
      g.quadraticCurveTo(x, y, x + 14, y + 6);
      g.stroke();
    }
  }
  cachedOceanTile = c;
  return c;
}

function traceOrganicIsland(ctx, cx, cy, rx, ry, seed) {
  const segs = 22;
  const pts = [];
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const wobble = 1
      + Math.sin(a * 2 + seed * 1.3) * 0.09
      + Math.cos(a * 3 - seed * 2.1) * 0.06
      + Math.sin(a * 5 + seed * 0.7) * 0.03;
    pts.push({ x: cx + Math.cos(a) * rx * wobble, y: cy + Math.sin(a) * ry * wobble });
  }
  ctx.beginPath();
  ctx.moveTo((pts[segs - 1].x + pts[0].x) * 0.5, (pts[segs - 1].y + pts[0].y) * 0.5);
  for (let i = 0; i < segs; i += 1) {
    const cur = pts[i];
    const next = pts[(i + 1) % segs];
    ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + next.x) * 0.5, (cur.y + next.y) * 0.5);
  }
  ctx.closePath();
}

export function drawNavalOceanAndIslands(ctx, navalIslands = [], W = 5400, H = 3040) {
  if (!ctx) return;
  const oceanTile = getOrCreateOceanWaveTile();
  ctx.save();
  if (oceanTile) {
    const pat = ctx.createPattern(oceanTile, 'repeat');
    const sc = 420 / oceanTile.width;
    ctx.save();
    ctx.scale(sc, sc);
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, W / sc, H / sc);
    ctx.restore();
  } else {
    ctx.fillStyle = '#1d4456';
    ctx.fillRect(0, 0, W, H);
  }

  // Ánh sáng mặt biển dịu ở trung tâm chiến trường
  const seaLight = ctx.createRadialGradient(W * 0.5, H * 0.48, 220, W * 0.5, H * 0.5, W * 0.62);
  seaLight.addColorStop(0, 'rgba(92, 168, 190, 0.16)');
  seaLight.addColorStop(1, 'rgba(8, 22, 32, 0.34)');
  ctx.fillStyle = seaLight;
  ctx.fillRect(0, 0, W, H);

  // Vẽ từng Bán Đảo / Đại Đảo: vành nước nông xanh ngọc -> bãi cát đổ bộ -> đất đảo cỏ/đá 512px sắc nét -> cụm tùng ven bờ
  const landTile = getOrCreateWorldTerrainTile('GIANG_NAM');
  const landPat = landTile ? ctx.createPattern(landTile, 'repeat') : null;
  for (let i = 0; i < navalIslands.length; i += 1) {
    const isl = navalIslands[i];
    const rx = isl.rx || isl.r || 200;
    const ry = isl.ry || (isl.r ? isl.r * 0.84 : 170);

    // 1. Vành nước nông xanh ngọc quanh bán đảo/đảo
    traceOrganicIsland(ctx, isl.x, isl.y, rx * 1.18, ry * 1.18, isl.seed);
    ctx.fillStyle = 'rgba(72, 164, 170, 0.30)';
    ctx.fill();

    // 2. Bãi cát đổ bộ vàng ấm
    traceOrganicIsland(ctx, isl.x, isl.y, rx * 1.03, ry * 1.03, isl.seed);
    ctx.fillStyle = '#c8b07e';
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 222, 186, 0.58)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 3. Lòng bán đảo/đảo bằng tile 512px sắc nét
    traceOrganicIsland(ctx, isl.x, isl.y, rx * 0.94, ry * 0.94, isl.seed);
    ctx.save();
    ctx.clip();
    if (landPat) {
      ctx.scale(0.68, 0.68);
      ctx.fillStyle = landPat;
      ctx.fillRect((isl.x - rx * 1.2) / 0.68, (isl.y - ry * 1.2) / 0.68, (rx * 2.4) / 0.68, (ry * 2.4) / 0.68);
    } else {
      ctx.fillStyle = '#5c7446';
      ctx.fill();
    }
    ctx.restore();

    // 4. Rừng tùng điểm xuyết quanh mép bán đảo/đảo
    const treeCount = isl.isPeninsula ? 8 : 4;
    for (let t = 0; t < treeCount; t += 1) {
      const ang = (t / treeCount) * Math.PI * 2 + isl.seed * 0.3;
      const tx = isl.x + Math.cos(ang) * rx * 0.78;
      const ty = isl.y + Math.sin(ang) * ry * 0.76;
      drawClassicalPineTree(ctx, tx, ty, 20 + (t % 2) * 5, t + i);
    }
  }
  ctx.restore();
}

/**
 * Hiệu ứng Thủy Triều Lên / Nước Ròng RÕ RÀNG bằng mắt thường + sóng vỗ & vệt gió lướt (<0.18ms/frame, 60 FPS cực mượt!):
 * - NƯỚC RÒNG: Hiện rõ dải bãi bồi cát vàng rộng mở quanh từng bán đảo/đảo + cồn cát ngầm lộ ra giữa biển!
 * - TRIỀU LÊN: Nước biển xanh dâng tràn ngập bãi bồi + sóng bọt trắng vỗ mạnh sát bờ!
 */
export function drawNavalDynamicAtmosphere(ctx, navalCond, navalIslands = [], elapsed = 0, W = 5400, H = 3040, isMobile = false) {
  if (!ctx || !navalCond) return;
  ctx.save();
  const isHigh = navalCond.isHighTide;
  const foamPulse = 0.5 + 0.5 * Math.sin(elapsed * 2.6);

  // 1. Hiệu ứng Thủy Triều RÕ RỆT quanh các Bán Đảo & Đảo
  for (let i = 0; i < navalIslands.length; i += 1) {
    const isl = navalIslands[i];
    const rx = isl.rx || isl.r || 200;
    const ry = isl.ry || (isl.r ? isl.r * 0.84 : 170);

    if (!isHigh) {
      // NƯỚC RÒNG: Dải bãi bồi cát vàng ẩm lộ hẳn ra ngoài bờ đảo -> nhìn phát biết ngay đang Nước Ròng!
      ctx.strokeStyle = 'rgba(218, 192, 134, 0.52)';
      ctx.lineWidth = 28;
      ctx.beginPath();
      ctx.ellipse(isl.x, isl.y, rx * 1.09, ry * 1.09, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(244, 232, 196, ${0.34 + foamPulse * 0.16})`;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([22, 16]);
      ctx.beginPath();
      ctx.ellipse(isl.x, isl.y, rx * (1.15 + foamPulse * 0.015), ry * (1.15 + foamPulse * 0.015), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // TRIỀU LÊN: Sóng nước sâu dâng tràn vào sát mép bờ + 2 lớp bọt trắng vỗ liên tục!
      ctx.strokeStyle = 'rgba(22, 86, 118, 0.42)';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.ellipse(isl.x, isl.y, rx * 1.02, ry * 1.02, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(210, 246, 255, ${0.36 + foamPulse * 0.24})`;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.ellipse(isl.x, isl.y, rx * (1.01 + foamPulse * 0.03), ry * (1.01 + foamPulse * 0.03), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 2. Vệt gió lướt rõ ràng theo đúng hướng gió hiện tại (12 vệt mobile, 18 vệt PC)
  const streakCount = isMobile ? 12 : 18;
  const vx = navalCond.windVx || 0.707;
  const vy = navalCond.windVy || 0.707;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3.4;
  for (let i = 0; i < streakCount; i += 1) {
    const speed = 240 + (i % 4) * 60;
    const baseX = ((i * 547 + elapsed * speed * vx) % W + W) % W;
    const baseY = ((i * 389 + elapsed * speed * vy) % H + H) % H;
    const len = 120 + (i % 3) * 50;
    const alpha = 0.18 + 0.12 * Math.sin(elapsed * 2.5 + i);
    ctx.strokeStyle = `rgba(225, 250, 255, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.lineTo(baseX + vx * len, baseY + vy * len);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawTacticalTerrainOverlay(ctx, terrainFeatures, weather, elapsed = 0, W = 3200, H = 1800, liveNodes = null, factionById = null) {
  if (!terrainFeatures) return;
  const isFlood = weather?.code === 'NUOC_LEN';
  const isLowTide = weather?.code === 'NUOC_RONG';
  const isSnow = weather?.code === 'BAO_TUYET';

  // 0. Không phủ màu đục hay lưới ô vuông đè lên bản đồ gốc Đại Hán — giữ nguyên địa hình sắc nét, không trộn màu hay tối đen 4 góc!

  // 0b. Đường biên giới & vùng lãnh thổ ĐỒNG BỘ MÀU TRỰC TIẾP KHI CHIẾM THÀNH (toàn vùng hoặc chia 2 màu tỷ lệ!)
  // Nhãn tên vùng được vẽ RIÊNG ở lớp trên cùng bằng `drawTerritoryRegionBanners` (trên cả núi, sông, đường & thành trì!)
  if (terrainFeatures.territoryPolygons?.length) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    for (const tp of terrainFeatures.territoryPolygons) {
      // Tính màu chủ quản THỰC TẾ của vùng đất này dựa trên các thành đang chiếm trong trận!
      let fillStyle = tp.ownerColor || '#c9a65a';
      let strokeColor = tp.ownerColor || '#e2c47a';
      let isLiveSplit = false;

      if (Array.isArray(liveNodes) && factionById) {
        const regCities = liveNodes.filter((n) => n.isDbCity && (n.originRegionCode === tp.regionCode || n.regionCode === tp.regionCode));
        if (regCities.length > 0) {
          const counts = new Map();
          for (let ci = 0; ci < regCities.length; ci += 1) {
            const oid = regCities[ci].ownerId;
            if (!oid || oid === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) continue;
            counts.set(oid, (counts.get(oid) || 0) + 1);
          }
          const ranked = Array.from(counts.entries())
            .map(([fid, cnt]) => {
              const fObj = factionById[fid];
              return {
                fid,
                cnt,
                color: fObj?.color || tp.ownerColor || '#c9a65a',
              };
            })
            .sort((a, b) => b.cnt - a.cnt);

          if (ranked.length === 1) {
            fillStyle = ranked[0].color;
            strokeColor = ranked[0].color;
          } else if (ranked.length >= 2) {
            isLiveSplit = true;
            strokeColor = ranked[0].color;
            if (tp.points?.length) {
              let minX = Infinity; let maxX = -Infinity;
              for (let pi = 0; pi < tp.points.length; pi += 1) {
                if (tp.points[pi].x < minX) minX = tp.points[pi].x;
                if (tp.points[pi].x > maxX) maxX = tp.points[pi].x;
              }
              const grad = ctx.createLinearGradient(minX, 0, Math.max(minX + 10, maxX), 0);
              let cursor = 0;
              ranked.forEach((sh, si) => {
                const start = Math.max(0, Math.min(1, cursor));
                const end = si === ranked.length - 1 ? 1 : Math.max(start, Math.min(1, cursor + sh.cnt / regCities.length));
                grad.addColorStop(start, sh.color);
                grad.addColorStop(Math.max(start, end - 0.015), sh.color);
                cursor = end;
              });
              fillStyle = grad;
            }
          }
        }
      }

      if (tp.points?.length) {
        ctx.beginPath();
        ctx.moveTo(tp.points[0].x, tp.points[0].y);
        for (let i = 1; i < tp.points.length; i += 1) ctx.lineTo(tp.points[i].x, tp.points[i].y);
        ctx.closePath();

        ctx.globalAlpha = isLiveSplit ? 0.14 : (tp.isSubordinate ? 0.12 : 0.1);
        ctx.fillStyle = fillStyle;
        ctx.fill();

        ctx.globalAlpha = tp.isSubordinate ? 0.72 : 0.65;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = tp.isSubordinate ? 5.6 : 4.6;
        if (tp.isSubordinate || isLiveSplit) ctx.setLineDash([22, 12]);
        else ctx.setLineDash([14, 9]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  // 0c. VÙNG BIỂN ĐÔNG / HẢI ĐẢO & ĐẮP ĐẢO / BÁN ĐẢO 3D CHO CÁC THÀNH NGOÀI BIỂN!
  const sea = terrainFeatures.sea;
  if (sea) {
    ctx.save();
    // Chỉ vẽ dải biển nhân tạo khi không có nền ảnh bản đồ gốc (fallback legacy)
    if (!sea.useAtlasSea && sea.coastPoints?.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(sea.coastPoints[0].x - 24, sea.coastPoints[0].y);
      for (let i = 1; i < sea.coastPoints.length; i += 1) {
        ctx.lineTo(sea.coastPoints[i].x - 24, sea.coastPoints[i].y);
      }
      ctx.lineTo(W + 40, H + 40);
      ctx.lineTo(W + 40, -40);
      ctx.closePath();
      ctx.fillStyle = isLowTide ? 'rgba(205, 178, 118, 0.72)' : 'rgba(182, 154, 102, 0.56)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(sea.coastPoints[0].x, sea.coastPoints[0].y);
      for (let i = 1; i < sea.coastPoints.length; i += 1) {
        ctx.lineTo(sea.coastPoints[i].x, sea.coastPoints[i].y);
      }
      ctx.lineTo(W + 40, H + 40);
      ctx.lineTo(W + 40, -40);
      ctx.closePath();
      ctx.fillStyle = isFlood ? 'rgba(14, 74, 128, 0.86)' : 'rgba(16, 82, 126, 0.8)';
      ctx.fill();
    }

    // Vẽ từng Hòn Đảo / Bán Đảo Đá-Cát-Rừng 3D chân thực dưới các thành ngoài biển (kèm cầu cảng gỗ!)
    for (const isl of sea.islands || []) {
      const pts = isl.contour;
      const traceContour = (scaleX = 1, scaleY = 1, oy = 0) => {
        ctx.beginPath();
        if (pts?.length >= 3) {
          for (let i = 0; i < pts.length; i += 1) {
            const px = isl.x + (pts[i].x - isl.x) * scaleX;
            const py = isl.y + oy + (pts[i].y - isl.y) * scaleY;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        } else {
          ctx.ellipse(isl.x, isl.y + oy, isl.r * scaleX, isl.r * 0.76 * scaleY, 0, 0, Math.PI * 2);
        }
      };
      // Sóng trắng khắc vân thủy mặc vỗ bờ đảo
      const wavePulse = 1.13;
      traceContour(wavePulse, wavePulse, 5);
      ctx.fillStyle = 'rgba(176, 214, 222, 0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 236, 240, 0.44)';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([14, 14]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Bờ cát giấy cổ + vách đá ven đảo hài hòa với bản đồ gốc
      traceContour(1.02, 1.02, 4);
      ctx.fillStyle = '#bca272';
      ctx.strokeStyle = 'rgba(66, 52, 32, 0.72)';
      ctx.lineWidth = 2.8;
      ctx.fill();
      ctx.stroke();

      // Thảm cỏ đồi xanh rêu thủy mặc trên đảo
      traceContour(0.84, 0.84, 2);
      ctx.fillStyle = '#53643d';
      ctx.fill();

      // Cầu cảng gỗ cổ vươn ra mặt nước phía đông-nam đảo
      ctx.save();
      ctx.translate(isl.x + isl.r * 0.72, isl.y + isl.r * 0.34);
      ctx.rotate(0.45);
      ctx.fillStyle = '#6b4725';
      ctx.strokeStyle = '#cbb07a';
      ctx.lineWidth = 1.8;
      ctx.fillRect(0, -8, 40, 16);
      ctx.strokeRect(0, -8, 40, 16);
      ctx.restore();
    }
    ctx.restore();
  }

  // 1. HỆ THỐNG SÔNG CỔ ĐIỂN ĐỒNG TÔNG BẢN ĐỒ ĐẠI HÁN (Hoàng Hà, Trường Giang, Hán Thủy, Hoài Hà, Vị Thủy)
  const riverList = Array.isArray(terrainFeatures.rivers) && terrainFeatures.rivers.length
    ? terrainFeatures.rivers
    : (terrainFeatures.river ? [terrainFeatures.river] : []);
  const naturalTide = 1 + Math.sin(elapsed * 0.13) * 0.12;
  const tideScale = Math.max(0.58, Math.min(1.5, (weather?.riverWidthScale || 1) * naturalTide));

  for (const river of riverList) {
    if (!river?.points?.length || river.points.length < 2) continue;
    const effW = (river.baseWidth || 78) * tideScale;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const traceRiver = () => {
      ctx.beginPath();
      ctx.moveTo(river.points[0].x, river.points[0].y);
      for (let i = 1; i < river.points.length; i += 1) {
        const prev = river.points[i - 1];
        const cur = river.points[i];
        ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + cur.x) / 2, (prev.y + cur.y) / 2);
      }
      const last = river.points[river.points.length - 1];
      ctx.lineTo(last.x, last.y);
    };
    // Bờ phù sa giấy cổ mềm mại
    traceRiver();
    ctx.strokeStyle = isLowTide ? 'rgba(196, 172, 122, 0.56)' : isFlood ? 'rgba(62, 114, 134, 0.36)' : 'rgba(148, 128, 88, 0.36)';
    ctx.lineWidth = Math.max((river.baseWidth || 78) * 1.24, effW + 24);
    ctx.stroke();
    // Viền mực bờ sông mảnh
    traceRiver();
    ctx.strokeStyle = 'rgba(32, 48, 52, 0.48)';
    ctx.lineWidth = effW + 5;
    ctx.stroke();
    // Mặt nước lam-ngọc cổ điển khớp 100% với bản đồ gốc
    traceRiver();
    ctx.strokeStyle = isSnow ? 'rgba(134, 174, 192, 0.78)' : isFlood ? 'rgba(36, 86, 108, 0.84)' : 'rgba(56, 94, 102, 0.76)';
    ctx.lineWidth = effW;
    ctx.stroke();
    // Lòng sông sâu tông lam đá trầm
    traceRiver();
    ctx.strokeStyle = isSnow ? 'rgba(104, 142, 162, 0.55)' : 'rgba(31, 61, 71, 0.58)';
    ctx.lineWidth = effW * 0.52;
    ctx.stroke();
    // Đường thủy văn nét mảnh cổ điển
    traceRiver();
    ctx.strokeStyle = 'rgba(208, 232, 236, 0.34)';
    ctx.lineWidth = Math.max(2.2, effW * 0.11);
    ctx.setLineDash([34, 42]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ghi tên dòng sông bằng chữ thư pháp cổ (Serif nghiêng, không dùng emoji hoạt hình)
    const visiblePts = river.points.filter((p) => p.x >= 160 && p.x <= W - 160 && p.y >= 120 && p.y <= H - 120);
    const labelPt = visiblePts[Math.floor(visiblePts.length / 2)] || river.points[Math.floor(river.points.length / 2)];
    if (river.name && labelPt && labelPt.x >= 60 && labelPt.x <= W - 60 && labelPt.y >= 60 && labelPt.y <= H - 60) {
      drawClassicalMapLabel(ctx, river.name, labelPt.x, labelPt.y - 8, 30, '#e2f2f4', 'rgba(14, 28, 36, 0.92)', true);
    }
    ctx.restore();
  }

  // 1b. HỒ LỚN LỊCH SỬ BỜ TỰ NHIÊN THỦY MẶC (Động Đình Hồ, Bành Lễ Trạch, Sào Hồ)
  if (terrainFeatures.lakes?.length) {
    ctx.save();
    for (let li = 0; li < terrainFeatures.lakes.length; li += 1) {
      const lk = terrainFeatures.lakes[li];
      const rx = lk.rx * tideScale;
      const ry = lk.ry * tideScale;
      const seed = (lk.x * 0.013 + lk.y * 0.017 + li) % 19;
      // Bờ bồi giấy cổ mềm
      traceOrganicLakePath(ctx, lk.x, lk.y, rx + 11, ry + 9, seed);
      ctx.fillStyle = isLowTide ? 'rgba(196, 172, 120, 0.48)' : 'rgba(138, 122, 86, 0.34)';
      ctx.fill();
      // Mặt hồ lam-ngọc cổ điển có chiều sâu tâm hồ
      const lGrad = ctx.createRadialGradient(lk.x, lk.y, rx * 0.12, lk.x, lk.y, Math.max(rx, ry));
      lGrad.addColorStop(0, isFlood ? 'rgba(26, 68, 88, 0.88)' : 'rgba(34, 68, 78, 0.84)');
      lGrad.addColorStop(0.7, isFlood ? 'rgba(42, 92, 114, 0.82)' : 'rgba(58, 96, 104, 0.78)');
      lGrad.addColorStop(1, 'rgba(78, 116, 118, 0.72)');
      traceOrganicLakePath(ctx, lk.x, lk.y, rx, ry, seed);
      ctx.fillStyle = lGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 48, 52, 0.62)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      // Vân thủy văn đồng tâm cổ điển
      traceOrganicLakePath(ctx, lk.x, lk.y, rx * 0.78, ry * 0.74, seed);
      ctx.strokeStyle = 'rgba(210, 232, 236, 0.28)';
      ctx.lineWidth = 2;
      ctx.stroke();
      traceOrganicLakePath(ctx, lk.x, lk.y, rx * 0.52, ry * 0.48, seed);
      ctx.strokeStyle = 'rgba(210, 232, 236, 0.2)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      drawClassicalMapLabel(ctx, lk.name, lk.x, lk.y + 4, 24, '#e4f4f6', 'rgba(12, 26, 34, 0.9)', true);
    }
    ctx.restore();
  }

  // 1c. BỤI RỪNG TÙNG MAI PHỤC VEN ĐƯỜNG (tán tùng cổ điển thay cho vòng tròn xanh hoạt hình!)
  if (terrainFeatures.ambushBushes?.length) {
    ctx.save();
    for (let bi = 0; bi < terrainFeatures.ambushBushes.length; bi += 1) {
      const b = terrainFeatures.ambushBushes[bi];
      ctx.fillStyle = 'rgba(22, 32, 18, 0.22)';
      ctx.beginPath(); ctx.ellipse(b.x + 4, b.y + 10, b.r * 0.96, b.r * 0.58, 0, 0, Math.PI * 2); ctx.fill();
      const spots = [
        { ox: -b.r * 0.42, oy: b.r * 0.08, tr: b.r * 0.42 },
        { ox: b.r * 0.42, oy: b.r * 0.12, tr: b.r * 0.38 },
        { ox: -b.r * 0.08, oy: -b.r * 0.22, tr: b.r * 0.46 },
        { ox: b.r * 0.16, oy: b.r * 0.18, tr: b.r * 0.36 },
      ];
      for (let k = 0; k < spots.length; k += 1) {
        drawClassicalPineTree(ctx, b.x + spots[k].ox, b.y + spots[k].oy, spots[k].tr, bi + k);
      }
    }
    ctx.restore();
  }

  // 1d. BÌNH NGUYÊN / THẢO NGUYÊN KỴ MÃ (nét viền cổ điển tinh tế, chữ thư pháp)
  if (terrainFeatures.meadows?.length) {
    ctx.save();
    for (const md of terrainFeatures.meadows) {
      ctx.fillStyle = md.isSteppe ? 'rgba(116, 134, 78, 0.12)' : 'rgba(196, 168, 96, 0.11)';
      ctx.strokeStyle = md.isSteppe ? 'rgba(142, 164, 96, 0.34)' : 'rgba(208, 178, 102, 0.34)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([14, 14]);
      ctx.beginPath(); ctx.ellipse(md.x, md.y, md.rx, md.ry, -0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      const tag = `${md.name} (+12% ${tr('cr.spd', 'spd')})`;
      drawClassicalMapLabel(ctx, tag, md.x, md.y, 22, md.isSteppe ? '#dfeec4' : '#f7e7bc', 'rgba(22, 18, 10, 0.86)', true);
    }
    ctx.restore();
  }

  // 1d2. GÒ ĐỒI THỦY MẶC CHIẾU TỪ BẢN ĐỒ CHÍNH (nét bút sơn thủy mềm hòa vào giấy cổ)
  if (terrainFeatures.hills?.length) {
    ctx.save();
    for (const hl of terrainFeatures.hills) {
      const mounds = [
        { ox: -hl.rx * 0.34, oy: hl.ry * 0.16, w: hl.rx * 0.54, h: hl.ry * 0.52 },
        { ox: hl.rx * 0.30, oy: hl.ry * 0.18, w: hl.rx * 0.48, h: hl.ry * 0.46 },
        { ox: 0, oy: 0, w: hl.rx * 0.68, h: hl.ry * 0.68 },
      ];
      for (const m of mounds) {
        const g = ctx.createLinearGradient(hl.x + m.ox - m.w * 0.3, hl.y + m.oy - m.h, hl.x + m.ox + m.w * 0.3, hl.y + m.oy + m.h * 0.38);
        g.addColorStop(0, 'rgba(176, 156, 114, 0.72)');
        g.addColorStop(0.55, 'rgba(116, 102, 72, 0.54)');
        g.addColorStop(1, 'rgba(62, 54, 36, 0.04)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(hl.x + m.ox - m.w, hl.y + m.oy + m.h * 0.34);
        ctx.quadraticCurveTo(hl.x + m.ox - m.w * 0.2, hl.y + m.oy - m.h, hl.x + m.ox + m.w, hl.y + m.oy + m.h * 0.34);
        ctx.closePath();
        ctx.fill();
        // Nét sống đồi thủy mặc mảnh
        ctx.strokeStyle = 'rgba(54, 44, 28, 0.48)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(hl.x + m.ox - m.w * 0.82, hl.y + m.oy + m.h * 0.24);
        ctx.quadraticCurveTo(hl.x + m.ox - m.w * 0.16, hl.y + m.oy - m.h * 0.88, hl.x + m.ox + m.w * 0.78, hl.y + m.oy + m.h * 0.24);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 1d3. RỪNG TÙNG BÁCH THỦY MẶC CHIẾU TỪ BẢN ĐỒ CHÍNH (forestClusters)
  if (terrainFeatures.forestPatches?.length) {
    ctx.save();
    for (let fi = 0; fi < terrainFeatures.forestPatches.length; fi += 1) {
      const fp = terrainFeatures.forestPatches[fi];
      ctx.fillStyle = 'rgba(28, 40, 22, 0.22)';
      ctx.beginPath(); ctx.ellipse(fp.x, fp.y + 8, fp.r * 0.92, fp.r * 0.58, 0, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 7; k += 1) {
        const a = (k / 7) * Math.PI * 2 + 0.35;
        const dist = k === 0 ? 0 : fp.r * (0.42 + (k % 2) * 0.14);
        const tx = fp.x + Math.cos(a) * dist;
        const ty = fp.y + Math.sin(a) * dist * 0.66;
        const tr = k === 0 ? fp.r * 0.36 : fp.r * (0.26 + (k % 3) * 0.03);
        drawClassicalPineTree(ctx, tx, ty, tr, fi + k);
      }
    }
    ctx.restore();
  }

  // 1e. CỒN CÁT SA MẠC LƯU SA (−22% tốc hành quân)
  if (terrainFeatures.dunes?.length) {
    ctx.save();
    for (const dn of terrainFeatures.dunes) {
      ctx.fillStyle = 'rgba(196, 158, 88, 0.24)';
      ctx.beginPath(); ctx.ellipse(dn.x, dn.y, dn.rx, dn.ry, 0.12, 0, Math.PI * 2); ctx.fill();
      for (let k = -1; k <= 1; k += 1) {
        const oy = k * dn.ry * 0.42;
        ctx.strokeStyle = 'rgba(232, 202, 136, 0.56)';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(dn.x - dn.rx * 0.72, dn.y + oy + 8);
        ctx.quadraticCurveTo(dn.x - dn.rx * 0.15, dn.y + oy - 22, dn.x + dn.rx * 0.72, dn.y + oy + 6);
        ctx.stroke();
      }
      drawClassicalMapLabel(ctx, `${dn.name} (−22% ${tr('cr.spd', 'spd')})`, dn.x, dn.y + dn.ry * 0.62, 23, '#f6dfa4', 'rgba(34, 22, 8, 0.88)', true);
    }
    ctx.restore();
  }

  // 1f. ĐẦM LẦY LAM CHƯỚNG (Nam Man / Giao Châu · −38% tốc hành quân!)
  if (terrainFeatures.swamps?.length) {
    ctx.save();
    for (let si = 0; si < terrainFeatures.swamps.length; si += 1) {
      const sw = terrainFeatures.swamps[si];
      traceOrganicLakePath(ctx, sw.x, sw.y, sw.rx, sw.ry, si + 3.1);
      ctx.fillStyle = 'rgba(42, 56, 36, 0.52)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(98, 122, 68, 0.48)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = 'rgba(64, 88, 56, 0.46)';
      ctx.beginPath(); ctx.ellipse(sw.x - sw.rx * 0.26, sw.y - 6, sw.rx * 0.4, sw.ry * 0.32, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(sw.x + sw.rx * 0.28, sw.y + 10, sw.rx * 0.34, sw.ry * 0.28, -0.2, 0, Math.PI * 2); ctx.fill();
      drawClassicalMapLabel(ctx, `${sw.name} (−38% ${tr('cr.spd', 'spd')})`, sw.x, sw.y + 4, 23, '#d6ebae', 'rgba(12, 22, 12, 0.9)', true);
    }
    ctx.restore();
  }

  // 1g. RỪNG RẬM NGUYÊN SINH THỦY MẶC (ẩn quân mai phục +22% ST!)
  if (terrainFeatures.jungles?.length) {
    ctx.save();
    for (let ji = 0; ji < terrainFeatures.jungles.length; ji += 1) {
      const jg = terrainFeatures.jungles[ji];
      ctx.fillStyle = 'rgba(24, 42, 22, 0.30)';
      ctx.beginPath(); ctx.ellipse(jg.x, jg.y + 10, jg.r * 1.02, jg.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 9; k += 1) {
        const a = (k / 9) * Math.PI * 2 + 0.4;
        const dist = k === 0 ? 0 : jg.r * (0.4 + (k % 2) * 0.22);
        const tx = jg.x + Math.cos(a) * dist;
        const ty = jg.y + Math.sin(a) * dist * 0.7;
        const tr = k === 0 ? jg.r * 0.42 : jg.r * (0.28 + (k % 3) * 0.04);
        drawClassicalPineTree(ctx, tx, ty, tr, ji + k);
      }
      drawClassicalMapLabel(ctx, jg.name, jg.x, jg.y + jg.r * 0.62, 23, '#d4ecc4', 'rgba(10, 20, 10, 0.9)', true);
    }
    ctx.restore();
  }

  // 1h. DÃY NÚI & ĐẠI SƠN SƠN THỦY (răng cưa đá sắc cạnh, vân rìu chém mực tàu, sương mù chân núi!)
  for (const m of terrainFeatures.mountains || []) {
    const isGiant = m.tier === 'GIANT';
    ctx.save();
    ctx.translate(m.x, m.y);
    // Sương mù & bóng chân núi mềm (không vẽ hình bầu dục đen đặc)
    const baseGrad = ctx.createRadialGradient(0, 16, m.r * 0.15, 0, 16, m.r * 1.05);
    baseGrad.addColorStop(0, isGiant ? 'rgba(28, 25, 19, 0.44)' : 'rgba(32, 28, 20, 0.32)');
    baseGrad.addColorStop(0.7, m.jungleSlopes ? 'rgba(42, 58, 34, 0.26)' : 'rgba(64, 56, 40, 0.14)');
    baseGrad.addColorStop(1, 'rgba(32, 28, 20, 0)');
    ctx.fillStyle = baseGrad;
    ctx.beginPath(); ctx.ellipse(0, 16, m.r * 1.08, m.r * 0.62, 0, 0, Math.PI * 2); ctx.fill();

    const peaks = isGiant
      ? [
        { ox: -m.r * 0.52, oy: 22, w: m.r * 0.50, h: m.r * 0.68, col: '#5a5645', shade: '#333128' },
        { ox: m.r * 0.50, oy: 24, w: m.r * 0.48, h: m.r * 0.64, col: '#615d4a', shade: '#38362c' },
        { ox: -m.r * 0.24, oy: 12, w: m.r * 0.60, h: m.r * 0.90, col: '#6d6853', shade: '#3d3a2f' },
        { ox: m.r * 0.26, oy: 16, w: m.r * 0.56, h: m.r * 0.84, col: '#746e58', shade: '#413e33' },
        { ox: 0, oy: 6, w: m.r * 0.70, h: m.r * 1.14, col: '#827a61', shade: '#454135' },
      ]
      : [
        { ox: -m.r * 0.34, oy: 14, w: m.r * 0.60, h: m.r * 0.72, col: '#635e4b', shade: '#37352b' },
        { ox: m.r * 0.32, oy: 16, w: m.r * 0.56, h: m.r * 0.66, col: '#6d6752', shade: '#3d3a2f' },
        { ox: 0, oy: 8, w: m.r * 0.74, h: m.r * 0.96, col: '#7c745c', shade: '#433f33' },
      ];

    for (let pi = 0; pi < peaks.length; pi += 1) {
      const pk = peaks[pi];
      const mGrad = ctx.createLinearGradient(pk.ox - pk.w * 0.3, pk.oy - pk.h, pk.ox + pk.w * 0.2, pk.oy + 24);
      mGrad.addColorStop(0, '#c8b68e');
      mGrad.addColorStop(0.32, pk.col);
      mGrad.addColorStop(0.82, '#453e30');
      mGrad.addColorStop(1, 'rgba(54, 46, 34, 0.04)');
      ctx.fillStyle = mGrad;
      ctx.strokeStyle = 'rgba(40, 34, 24, 0.46)';
      ctx.lineWidth = isGiant ? 2.0 : 1.6;
      // Đường đỉnh đá răng cưa bất đối xứng kiểu tranh sơn thủy thật
      ctx.beginPath();
      ctx.moveTo(pk.ox - pk.w, pk.oy + 24);
      ctx.lineTo(pk.ox - pk.w * 0.62, pk.oy - pk.h * 0.28);
      ctx.lineTo(pk.ox - pk.w * 0.36, pk.oy - pk.h * 0.58);
      ctx.lineTo(pk.ox - pk.w * 0.16, pk.oy - pk.h * 0.72);
      ctx.lineTo(pk.ox, pk.oy - pk.h);
      ctx.lineTo(pk.ox + pk.w * 0.22, pk.oy - pk.h * 0.64);
      ctx.lineTo(pk.ox + pk.w * 0.46, pk.oy - pk.h * 0.42);
      ctx.lineTo(pk.ox + pk.w * 0.72, pk.oy - pk.h * 0.14);
      ctx.lineTo(pk.ox + pk.w, pk.oy + 24);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // Sườn núi khuất nắng (mảng mực đậm tạo khối 3D sơn thủy)
      ctx.fillStyle = pk.shade;
      ctx.globalAlpha = 0.76;
      ctx.beginPath();
      ctx.moveTo(pk.ox, pk.oy - pk.h);
      ctx.lineTo(pk.ox - pk.w * 0.04, pk.oy - pk.h * 0.54);
      ctx.lineTo(pk.ox + pk.w * 0.12, pk.oy - pk.h * 0.22);
      ctx.lineTo(pk.ox + pk.w * 0.06, pk.oy + 24);
      ctx.lineTo(pk.ox + pk.w, pk.oy + 24);
      ctx.lineTo(pk.ox + pk.w * 0.72, pk.oy - pk.h * 0.14);
      ctx.lineTo(pk.ox + pk.w * 0.46, pk.oy - pk.h * 0.42);
      ctx.lineTo(pk.ox + pk.w * 0.22, pk.oy - pk.h * 0.64);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // Nét phác sống đá (phủ phách thuẫn) mảnh trên sườn sáng
      ctx.strokeStyle = 'rgba(42, 36, 26, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pk.ox - pk.w * 0.14, pk.oy - pk.h * 0.7);
      ctx.lineTo(pk.ox - pk.w * 0.34, pk.oy - pk.h * 0.18);
      ctx.moveTo(pk.ox - pk.w * 0.36, pk.oy - pk.h * 0.54);
      ctx.lineTo(pk.ox - pk.w * 0.58, pk.oy + 4);
      ctx.stroke();

      // Ánh sáng sườn đá vôi / đỉnh tuyết cổ điển (ấm dịu tiệp màu nền sa bàn)
      ctx.fillStyle = (isSnow || m.snowy) ? 'rgba(234, 232, 222, 0.62)' : 'rgba(232, 218, 186, 0.30)';
      ctx.beginPath();
      ctx.moveTo(pk.ox, pk.oy - pk.h);
      ctx.lineTo(pk.ox - pk.w * 0.16, pk.oy - pk.h * 0.72);
      ctx.lineTo(pk.ox - pk.w * 0.30, pk.oy - pk.h * 0.56);
      ctx.lineTo(pk.ox - pk.w * 0.04, pk.oy - pk.h * 0.62);
      ctx.closePath();
      ctx.fill();
    }

    // Dải mây mù thủy mặc vờn quanh chân/sườn đại sơn
    if (isGiant) {
      const mistG = ctx.createLinearGradient(-m.r * 0.7, 0, m.r * 0.7, 0);
      mistG.addColorStop(0, 'rgba(235, 228, 210, 0)');
      mistG.addColorStop(0.5, 'rgba(235, 228, 210, 0.22)');
      mistG.addColorStop(1, 'rgba(235, 228, 210, 0)');
      ctx.fillStyle = mistG;
      ctx.beginPath(); ctx.ellipse(-m.r * 0.12, -m.r * 0.24, m.r * 0.68, 22, -0.06, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(m.r * 0.18, 6, m.r * 0.58, 18, 0.05, 0, Math.PI * 2); ctx.fill();
    }

    const labelTxt = isGiant ? `${m.name} (${tr('cr.highPeak', 'High Peak')} −52%)` : m.name;
    drawClassicalMapLabel(ctx, labelTxt, 0, m.r * 0.52, isGiant ? 32 : 26, isGiant ? '#f7e8be' : '#efe3c6', 'rgba(16, 13, 8, 0.92)', false);
    ctx.restore();
  }

  // 1i. CỬA ẢI LỊCH SỬ CHIẾU TỪ BẢN ĐỒ CHÍNH WEB (Hàm Cốc Quan, Đồng Quan, Hổ Lao Quan, Kiếm Các, Vũ Quan...)
  if (terrainFeatures.passes?.length) {
    ctx.save();
    for (const ps of terrainFeatures.passes) {
      ctx.save();
      ctx.translate(ps.x, ps.y);

      // Đôi vách đá kẹp hẻm núi + tường đá cửa ải cổ Tam Quốc
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#4e463a';
        ctx.strokeStyle = '#241e16';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(side * 42, 24);
        ctx.lineTo(side * 74, -22);
        ctx.lineTo(side * 108, 24);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      if (!ps.hasNode) {
        // Trường thành đá chắn giữa hẻm ải + đôi chòi canh mái ngói cổ
        ctx.fillStyle = '#6c5f4c';
        ctx.strokeStyle = '#d9b86c';
        ctx.lineWidth = 2.8;
        ctx.fillRect(-54, -12, 108, 22);
        ctx.strokeRect(-54, -12, 108, 22);
        ctx.fillStyle = '#22170e';
        ctx.beginPath(); ctx.arc(0, 10, 14, Math.PI, Math.PI * 2); ctx.fill();
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#524739';
          ctx.fillRect(side * 42 - 12, -26, 24, 24);
          ctx.strokeRect(side * 42 - 12, -26, 24, 24);
          ctx.fillStyle = '#7d3a2c';
          ctx.beginPath();
          ctx.moveTo(side * 42 - 18, -24);
          ctx.lineTo(side * 42, -40);
          ctx.lineTo(side * 42 + 18, -24);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
        // Biển tên Cửa Ải cổ điển
        ctx.font = '900 26px "Segoe UI", Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const pTxt = `🏯 ${ps.name}`;
        const pw = Math.max(150, ctx.measureText(pTxt).width + 28);
        ctx.fillStyle = 'rgba(18, 13, 8, 0.88)';
        ctx.strokeStyle = '#d9b566';
        ctx.lineWidth = 2.8;
        ctx.fillRect(-pw / 2, 22, pw, 36);
        ctx.strokeRect(-pw / 2, 22, pw, 36);
        ctx.fillStyle = '#ffebb3';
        ctx.fillText(pTxt, 0, 40);
      }
      ctx.restore();
    }
    ctx.restore();
  }
}

/**
 * Vẽ nhãn tên từng khu vực "Tên Vùng (Thế Lực Kiểm Soát)" ở LỚP TRÊN CÙNG (trên núi, sông, rừng & thành trì)
 * với cỡ chữ rõ nét, độ tương phản cao, siêu nhẹ (<0.15ms/frame) để nhìn lướt qua là thấy ngay mặt trận!
 */
export function drawTerritoryRegionBanners(ctx, terrainFeatures, W = 5400, H = 3040, liveNodes = null, factionById = null) {
  if (!terrainFeatures?.territoryPolygons?.length) return;
  const cleanOwner = (raw) => String(raw || '').replace(/\s*\([^)]*\)\s*$/g, '').trim();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < terrainFeatures.territoryPolygons.length; i += 1) {
    const tp = terrainFeatures.territoryPolygons[i];
    const baseRegionTitle = String(tp.regionName || tp.regionCode || '').trim();
    if (!baseRegionTitle) continue;

    let strokeColor = tp.ownerColor || '#e2c47a';
    const initOwner = cleanOwner(tp.ownerName);
    const initSameOwner = !initOwner
      || (tp.ownerEmpireCode && tp.ownerEmpireCode === tp.regionCode)
      || initOwner.toLowerCase() === baseRegionTitle.toLowerCase();
    let liveBanner = initSameOwner ? baseRegionTitle : `${baseRegionTitle} (${initOwner})`;
    let isLiveSplit = false;

    if (Array.isArray(liveNodes) && factionById) {
      const counts = new Map();
      let totalRegCities = 0;
      for (let ni = 0; ni < liveNodes.length; ni += 1) {
        const n = liveNodes[ni];
        if (!n.isDbCity || (n.originRegionCode !== tp.regionCode && n.regionCode !== tp.regionCode)) continue;
        totalRegCities += 1;
        const oid = n.ownerId;
        if (!oid || oid === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) continue;
        counts.set(oid, (counts.get(oid) || 0) + 1);
      }
      if (totalRegCities > 0 && counts.size > 0) {
        const ranked = Array.from(counts.entries())
          .map(([fid, cnt]) => {
            const fObj = factionById[fid];
            const ownerClean = cleanOwner(fObj?.empireName || fObj?.baseName || fObj?.regionName || fid);
            return {
              fid,
              cnt,
              pct: Math.round((cnt / totalRegCities) * 100),
              color: fObj?.color || tp.ownerColor || '#c9a65a',
              empireCode: fObj?.empireCode || null,
              short: ownerClean || fid,
            };
          })
          .sort((a, b) => b.cnt - a.cnt);

        if (ranked.length === 1) {
          strokeColor = ranked[0].color;
          const isSelfOwned = (ranked[0].empireCode && ranked[0].empireCode === tp.regionCode)
            || ranked[0].short.toLowerCase() === baseRegionTitle.toLowerCase();
          liveBanner = isSelfOwned ? baseRegionTitle : `${baseRegionTitle} (${ranked[0].short})`;
        } else if (ranked.length >= 2) {
          isLiveSplit = true;
          strokeColor = ranked[0].color;
          liveBanner = `${baseRegionTitle} (${ranked.slice(0, 2).map((s) => `${s.pct}% ${s.short}`).join(' · ')})`;
        }
      }
    }

    const anchors = [{ x: tp.labelX, y: tp.labelY }];
    if (Array.isArray(tp.extraLabelAnchors)) {
      for (let ai = 0; ai < tp.extraLabelAnchors.length; ai += 1) {
        anchors.push(tp.extraLabelAnchors[ai]);
      }
    }

    const fontPx = (tp.isSubordinate || isLiveSplit) ? 54 : 60;
    ctx.font = `900 ${fontPx}px "Segoe UI", Inter, system-ui, sans-serif`;
    const tw = ctx.measureText(liveBanner).width;
    const boxW = tw + 52;
    const boxH = fontPx + 24;
    const rr = 16;

    for (let ai = 0; ai < anchors.length; ai += 1) {
      const drawX = Math.max(boxW / 2 + 28, Math.min(W - boxW / 2 - 28, anchors[ai].x));
      const drawY = Math.max(boxH / 2 + 28, Math.min(H - boxH / 2 - 28, anchors[ai].y));
      const rx = drawX - boxW / 2;
      const ry = drawY - boxH / 2;

      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(rx + rr, ry);
      ctx.lineTo(rx + boxW - rr, ry);
      ctx.quadraticCurveTo(rx + boxW, ry, rx + boxW, ry + rr);
      ctx.lineTo(rx + boxW, ry + boxH - rr);
      ctx.quadraticCurveTo(rx + boxW, ry + boxH, rx + boxW - rr, ry + boxH);
      ctx.lineTo(rx + rr, ry + boxH);
      ctx.quadraticCurveTo(rx, ry + boxH, rx, ry + boxH - rr);
      ctx.lineTo(rx, ry + rr);
      ctx.quadraticCurveTo(rx, ry, rx + rr, ry);
      ctx.closePath();
      ctx.fillStyle = 'rgba(10, 12, 18, 0.82)';
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 4.2;
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(8, 8, 12, 0.9)';
      ctx.strokeText(liveBanner, drawX, drawY + 2);
      ctx.fillStyle = (tp.isSubordinate || isLiveSplit) ? '#ffe89e' : '#fff8dc';
      ctx.fillText(liveBanner, drawX, drawY + 2);
    }
  }
  ctx.restore();
}

/**
 * Vẽ 8 hiệu ứng Thời Tiết Động (Bão Tuyết, Bão Cát, Lũ Mưa, Mưa Phùn, Sương Mù, Nước Ròng, Gió Đông) siêu nhẹ 60fps!
 */
export function drawDynamicWeatherOverlay(ctx, W, H, weather, elapsed = 0, isMobile = false) {
  if (!weather || weather.code === 'QUANG_DANG') return;
  const count = isMobile ? 16 : 32;
  ctx.save();
  if (weather.code === 'BAO_TUYET') {
    ctx.fillStyle = 'rgba(180, 225, 255, 0.12)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(240, 250, 255, 0.82)';
    for (let i = 0; i < count; i += 1) {
      const sx = ((i * 211 + elapsed * (-220 - (i % 5) * 35)) % W + W) % W;
      const sy = ((i * 157 + elapsed * (240 + (i % 4) * 45)) % H + H) % H;
      ctx.beginPath(); ctx.arc(sx, sy, 3.5 + (i % 4), 0, Math.PI * 2); ctx.fill();
    }
  } else if (weather.code === 'BAO_CAT') {
    ctx.fillStyle = 'rgba(196, 146, 62, 0.18)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(248, 210, 128, 0.48)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < count; i += 1) {
      const sx = ((i * 193 + elapsed * (540 + (i % 5) * 65)) % W + W) % W;
      const sy = ((i * 139 + Math.sin(elapsed * 2 + i) * 35) % H + H) % H;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 75 + (i % 3) * 30, sy + 8);
    }
    ctx.stroke();
  } else if (weather.code === 'NUOC_LEN' || weather.code === 'MUA_PHUN') {
    const heavy = weather.code === 'NUOC_LEN';
    ctx.fillStyle = heavy ? 'rgba(24, 62, 98, 0.13)' : 'rgba(62, 88, 112, 0.08)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = heavy ? 'rgba(165, 228, 255, 0.45)' : 'rgba(190, 225, 245, 0.34)';
    ctx.lineWidth = heavy ? 2.4 : 1.7;
    ctx.beginPath();
    for (let i = 0; i < count; i += 1) {
      const sx = ((i * 173 - elapsed * (heavy ? 150 : 80)) % W + W) % W;
      const sy = ((i * 127 + elapsed * (heavy ? 700 : 460)) % H + H) % H;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - (heavy ? 12 : 6), sy + (heavy ? 36 : 22));
    }
    ctx.stroke();
  } else if (weather.code === 'SUONG_MU') {
    ctx.fillStyle = 'rgba(210, 226, 238, 0.14)';
    ctx.fillRect(0, 0, W, H);
    const fogCount = isMobile ? 8 : 14;
    ctx.fillStyle = 'rgba(225, 238, 248, 0.13)';
    for (let i = 0; i < fogCount; i += 1) {
      const fx = ((i * 347 + elapsed * (28 + (i % 3) * 14)) % (W + 500)) - 250;
      const fy = (i * 197) % H;
      ctx.beginPath(); ctx.ellipse(fx, fy, 260 + (i % 3) * 70, 95 + (i % 2) * 35, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (weather.code === 'NUOC_RONG') {
    ctx.fillStyle = 'rgba(255, 224, 152, 0.06)';
    ctx.fillRect(0, 0, W, H);
  } else if (weather.code === 'GIO_DONG' || weather.code === 'THUAN_PHONG') {
    ctx.strokeStyle = 'rgba(210, 255, 226, 0.38)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < Math.floor(count * 0.6); i += 1) {
      const sx = ((i * 251 + elapsed * 640) % W + W) % W;
      const sy = ((i * 149) % H + H) % H;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 115, sy - 6);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Vẽ Đạo Quân Mai Phục ven đường (ẩn trong bụi cây/đá; chỉ hiện với phe ta & đồng minh, HOẶC Người Quan Sát thấy 100% kèm tên phe!)
 */
export function drawAmbushSquad(ctx, am, elapsed = 0, isSelected = false, hasNearbyEnemy = false, ownerLabel = '') {
  const x = am.x;
  const y = am.y;
  const isHidden = am.status === 'HIDDEN';

  ctx.save();
  if (isSelected || hasNearbyEnemy) {
    const pulse = 0.4 + Math.abs(Math.sin(elapsed * 6)) * 0.45;
    ctx.strokeStyle = hasNearbyEnemy ? `rgba(255, 118, 48, ${pulse})` : 'rgba(116, 245, 168, 0.55)';
    ctx.lineWidth = hasNearbyEnemy ? 5 : 3.4;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(x, y, am.strikeRange || 380, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.translate(x, y);
  ctx.scale(1.42, 1.42);
  ctx.translate(-x, -y);

  ctx.fillStyle = isHidden ? 'rgba(28, 62, 36, 0.82)' : 'rgba(34, 26, 18, 0.85)';
  ctx.strokeStyle = isSelected ? '#ffe878' : hasNearbyEnemy ? '#ff7c36' : am.color;
  ctx.lineWidth = isSelected ? 4.2 : 3;
  ctx.beginPath(); ctx.arc(x, y, 28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  if (isHidden) {
    ctx.fillStyle = '#336b38';
    for (let k = 0; k < 5; k += 1) {
      const a = k * 1.25 + 0.2;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 20, 8.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  const ambushFrame = isHidden ? 0 : computeWalkFrameIndex(elapsed, 0, 8.6, 6);
  const ambushSprite = drawSpriteSheetFrame(ctx, {
    spriteKey: 'TROOPS_4X6',
    row: TROOP_ROW_INDEX.ARCHER,
    frameIdx: ambushFrame,
    x,
    y: y + 18,
    facing: 1,
    scale: 0.64,
  });
  if (!ambushSprite.drawn) {
    ctx.font = '24px Segoe UI Emoji, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🥷', x, y - 2);
  }

  const label = ownerLabel
    ? `${isHidden ? '🥷' : '🏃'} ${ownerLabel} · ${Math.floor(am.troops)}`
    : (isHidden ? `🥷 ${Math.floor(am.troops)}` : `🏃 ${Math.floor(am.troops)}`);
  ctx.font = '900 20px system-ui, sans-serif';
  const boxW = Math.max(108, Math.ceil(ctx.measureText(label).width + 24));
  ctx.fillStyle = 'rgba(10, 8, 6, 0.94)';
  ctx.strokeStyle = hasNearbyEnemy ? '#ff7c36' : isSelected ? '#ffe878' : (ownerLabel ? am.color : '#74f5a8');
  ctx.lineWidth = 2.4;
  ctx.fillRect(x - boxW / 2, y - 60, boxW, 30);
  ctx.strokeRect(x - boxW / 2, y - 60, boxW, 30);
  ctx.fillStyle = '#fff5cf';
  ctx.fillText(label, x, y - 45);

  if (hasNearbyEnemy && isHidden) {
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000e';
    ctx.strokeText(tr('cr.enemyNear', '⚔️ ENEMY NEARBY!'), x, y + 44);
    ctx.fillStyle = '#ffae52';
    ctx.fillText(tr('cr.enemyNear', '⚔️ ENEMY NEARBY!'), x, y + 44);
  }
  ctx.restore();
}

/**
 * Vẽ Hệ Thống Quan Đạo Uốn Lượn Thực Tế (RÕ NÉT, NỔI BẬT TRÊN BẢN ĐỒ GỐC):
 * - Đường bộ: Quan Đạo nền nâu sẫm viền sáng + lối đá vàng đất dễ nhìn 100%
 * - Đường biển: Thủy Lộ nét đứt xanh ngọc viền vàng
 * - Nút giao Ngã 3 / Ngã 4 / Ngã 5 có mốc đá giao lộ
 * - Nổi bật tuyến đang hành quân & tuyến bị Cự Mã chặn!
 */
export function drawCurvedRoadNetwork(ctx, {
  edgeMeta = [],
  edgeWaypoints = {},
  edgeSeaFlags = {},
  junctions = [],
  nodeByCode = {},
  activeRoadsSet = null,
  blockedRoadsSet = null,
  highlightPathEdges = null,
  elapsed = 0,
  staticOnly = false,
} = {}) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const tracePts = (pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < pts.length; k += 1) {
      ctx.lineTo(pts[k].x, pts[k].y);
    }
  };

  for (let i = 0; i < edgeMeta.length; i += 1) {
    const em = edgeMeta[i];
    const pts = edgeWaypoints[em.key] || (() => {
      const na = nodeByCode[em.a];
      const nb = nodeByCode[em.b];
      return na && nb ? [{ x: na.x, y: na.y }, { x: nb.x, y: nb.y }] : null;
    })();
    if (!pts || pts.length < 2) continue;
    const isSea = Boolean(edgeSeaFlags[em.key]);
    const isBlocked = !staticOnly && Boolean(blockedRoadsSet?.has(em.key));
    const isActive = !staticOnly && Boolean(activeRoadsSet?.has(em.key));
    const isHighlighted = !staticOnly && Boolean(highlightPathEdges?.has(em.key));

    if (isSea) {
      // Biển mở tự do: KHÔNG vẽ đường nền tối dưới nước; chỉ hiện chấm hải đồ cực mảnh (khi chọn thành xuất quân sẽ phát sáng hướng đi!)
      tracePts(pts);
      ctx.strokeStyle = isHighlighted ? '#ffe97d' : 'rgba(196, 232, 238, 0.22)';
      ctx.lineWidth = isHighlighted ? 7.0 : 2.6;
      ctx.setLineDash(isHighlighted ? [22, 16] : [8, 28]);
      ctx.lineDashOffset = staticOnly ? 0 : -elapsed * 18;
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Quan Đạo đất nện cổ điển hài hòa với nền bản đồ giấy da
      tracePts(pts);
      ctx.strokeStyle = 'rgba(34, 24, 13, 0.58)';
      ctx.lineWidth = isHighlighted ? 22 : 14.5;
      ctx.setLineDash([]);
      ctx.stroke();

      tracePts(pts);
      ctx.strokeStyle = isHighlighted ? '#f5d273' : '#b79a69';
      ctx.lineWidth = isHighlighted ? 13 : 8.6;
      ctx.stroke();

      tracePts(pts);
      ctx.strokeStyle = isHighlighted ? '#fff4cc' : 'rgba(72, 50, 24, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([12, 16]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (isBlocked) {
      tracePts(pts);
      ctx.strokeStyle = 'rgba(255, 92, 48, 0.9)';
      ctx.lineWidth = 10;
      ctx.setLineDash([18, 14]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isActive) {
      tracePts(pts);
      ctx.strokeStyle = 'rgba(255, 232, 120, 0.92)';
      ctx.lineWidth = 8.5;
      ctx.setLineDash([22, 18]);
      ctx.lineDashOffset = -elapsed * 42;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Mốc đá tại các Giao Lộ Ngã 4 cắt nhau ngoài chiến trường!
  for (let i = 0; i < junctions.length; i += 1) {
    const jn = junctions[i];
    if (jn.kind !== 'CROSSROAD') continue;
    ctx.fillStyle = '#3c2e1c';
    ctx.strokeStyle = '#cfa968';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(jn.x, jn.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ede0be';
    ctx.beginPath();
    ctx.arc(jn.x, jn.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Vân sóng biển, dòng chảy sông & lăn tăn mặt hồ CỔ ĐIỂN chạy động siêu nhẹ (<0.12ms/frame, 0 cấp phát bộ nhớ)!
 */
export function drawAnimatedWaterRipples(ctx, terrainFeatures, elapsed = 0, isMobile = false) {
  if (!terrainFeatures) return;
  ctx.save();
  ctx.lineCap = 'round';

  // 1. Dòng chảy mảnh trôi êm dọc theo các con sông lịch sử
  const rivers = Array.isArray(terrainFeatures.rivers) && terrainFeatures.rivers.length
    ? terrainFeatures.rivers
    : (terrainFeatures.river ? [terrainFeatures.river] : []);
  if (rivers.length) {
    ctx.strokeStyle = 'rgba(218, 238, 242, 0.34)';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([36, 78]);
    ctx.lineDashOffset = -elapsed * 32;
    for (let r = 0; r < rivers.length; r += 1) {
      const pts = rivers[r]?.points;
      if (!pts || pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        ctx.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // 2. Sóng gợn nhẹ trên mặt hồ
  if (terrainFeatures.lakes?.length) {
    ctx.strokeStyle = 'rgba(222, 242, 246, 0.28)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < terrainFeatures.lakes.length; i += 1) {
      const lk = terrainFeatures.lakes[i];
      const phase = (elapsed * 0.45 + i * 0.7) % 1;
      const rx = lk.rx * (0.35 + phase * 0.48);
      const ry = lk.ry * (0.35 + phase * 0.48);
      ctx.globalAlpha = (1 - phase) * 0.45;
      ctx.beginPath();
      ctx.ellipse(lk.x, lk.y, rx, ry, 0, -0.6, 0.9);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 3. Vân sóng biển cổ điển (bờ đảo + mặt biển đông)
  const sea = terrainFeatures.sea;
  if (sea) {
    // Sóng vỗ nhẹ quanh các hòn đảo
    const islands = sea.islands || [];
    for (let i = 0; i < islands.length; i += 1) {
      const isl = islands[i];
      const wavePhase = (elapsed * 0.55 + i * 0.37) % 1;
      const sc = 1.06 + wavePhase * 0.16;
      ctx.globalAlpha = (1 - wavePhase) * 0.42;
      ctx.strokeStyle = '#dff2f6';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(isl.x, isl.y + 4, isl.r * sc, isl.r * 0.76 * sc, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Các cụm sóng lượn thủy mặc trên mặt biển (sử dụng waterMask nếu có để chỉ vẽ đúng trên mặt nước!)
    const wm = terrainFeatures.waterMask;
    if (wm?.data) {
      const count = isMobile ? 14 : 26;
      ctx.strokeStyle = 'rgba(214, 236, 240, 0.34)';
      ctx.lineWidth = 2.6;
      for (let i = 0; i < count; i += 1) {
        const u = ((i * 0.381966 + 0.13) % 1);
        const v = ((i * 0.618033 + 0.09) % 1);
        const col = Math.min(wm.cols - 1, Math.floor(u * wm.cols));
        const row = Math.min(wm.rows - 1, Math.floor(v * wm.rows));
        if (!wm.data[row * wm.cols + col]) continue;
        const drift = Math.sin(elapsed * 1.15 + i * 1.9) * 26;
        const wx = u * wm.W + drift;
        const wy = v * wm.H + Math.cos(elapsed * 0.9 + i * 1.3) * 8;
        const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(elapsed * 1.6 + i * 2.1));
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        // 2 nhịp sóng cổ điển (vân hải ba)
        ctx.moveTo(wx - 34, wy);
        ctx.quadraticCurveTo(wx - 17, wy - 10, wx, wy);
        ctx.quadraticCurveTo(wx + 17, wy - 10, wx + 34, wy);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

/**
 * Lớp phủ Quan Đạo ĐỘNG siêu nhẹ (chỉ vẽ 1–6 tuyến đang hành quân / bị chặn / đang ngắm xuất quân mỗi frame,
 * còn toàn bộ 50+ quan đạo nền đã được bake sẵn vào staticSceneCanvas -> giữ 60fps mượt tuyệt đối!)
 */
export function drawDynamicRoadOverlays(ctx, {
  edgeMeta = [],
  edgeWaypoints = {},
  edgeSeaFlags = {},
  nodeByCode = {},
  activeRoadsSet = null,
  blockedRoadsSet = null,
  highlightPathEdges = null,
  elapsed = 0,
} = {}) {
  const hasActive = Boolean(activeRoadsSet?.size);
  const hasBlocked = Boolean(blockedRoadsSet?.size);
  const hasHighlight = Boolean(highlightPathEdges?.size);
  if (!hasActive && !hasBlocked && !hasHighlight) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < edgeMeta.length; i += 1) {
    const em = edgeMeta[i];
    const isBlocked = hasBlocked && blockedRoadsSet.has(em.key);
    const isActive = hasActive && activeRoadsSet.has(em.key);
    const isHighlighted = hasHighlight && highlightPathEdges.has(em.key);
    if (!isBlocked && !isActive && !isHighlighted) continue;

    const pts = edgeWaypoints[em.key] || (() => {
      const na = nodeByCode[em.a];
      const nb = nodeByCode[em.b];
      return na && nb ? [{ x: na.x, y: na.y }, { x: nb.x, y: nb.y }] : null;
    })();
    if (!pts || pts.length < 2) continue;

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < pts.length; k += 1) ctx.lineTo(pts[k].x, pts[k].y);

    if (isHighlighted) {
      ctx.strokeStyle = edgeSeaFlags[em.key] ? '#ffe97d' : '#ffdf78';
      ctx.lineWidth = 18;
      ctx.setLineDash([]);
      ctx.stroke();
    }
    if (isBlocked) {
      ctx.strokeStyle = 'rgba(255, 92, 48, 0.9)';
      ctx.lineWidth = 10;
      ctx.setLineDash([18, 14]);
      ctx.lineDashOffset = 0;
      ctx.stroke();
    } else if (isActive) {
      ctx.strokeStyle = 'rgba(255, 236, 138, 0.88)';
      ctx.lineWidth = 8;
      ctx.setLineDash([22, 18]);
      ctx.lineDashOffset = -elapsed * 38;
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.restore();
}

const rgbCache = new Map();
function hexToRgbTriplet(hex = '#d94d42') {
  if (rgbCache.has(hex)) return rgbCache.get(hex);
  const clean = String(hex).replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 180;
  const g = parseInt(full.slice(2, 4), 16) || 120;
  const b = parseInt(full.slice(4, 6), 16) || 80;
  const val = `${r}, ${g}, ${b}`;
  rgbCache.set(hex, val);
  return val;
}

let territoryOffscreenCanvas = null;
let territoryOwnerGrid = null;

function parseHexRgbNums(hex = '#d94d42') {
  const clean = String(hex).replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  return [
    parseInt(full.slice(0, 2), 16) || 180,
    parseInt(full.slice(2, 4), 16) || 120,
    parseInt(full.slice(4, 6), 16) || 80,
  ];
}

/**
 * Vẽ Vùng Lãnh Thổ & Đường Ranh Giới Lãnh Thổ mở rộng động theo từng thành chiếm được!
 * - Chạy trên lưới Voronoi nhỏ (216×122) bake 1 lần duy nhất vào staticSceneCanvas khi đổi chủ thành (~1.5ms, 0ms trong vòng lặp 60 FPS).
 * - Các thành cùng phe tự động hợp khối liền mạch, tự vẽ đường ranh giới lãnh thổ sắc nét dọc biên giới mở rộng.
 */
export function drawLiveFactionTerritoryTint(ctx, nodes = [], factionById = {}, mapW = 5400, mapH = 3040) {
  if (!nodes?.length || typeof document === 'undefined') return;

  const gw = 216;
  const gh = 122;
  const cellW = mapW / gw;
  const cellH = mapH / gh;

  // Ánh xạ ownerId -> chỉ số nguyên (0 = vô chủ/sơn tặc, 1..N = các phe)
  const ownerToIdx = new Map();
  const paletteRgb = [[0, 0, 0]];
  const seeds = [];

  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (n.tier === 'DOANH_TRAI_TAM') continue;
    const isRealOwner = Boolean(n.ownerId && n.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID && factionById[n.ownerId]?.color);
    let idx = 0;
    if (isRealOwner) {
      idx = ownerToIdx.get(n.ownerId);
      if (!idx) {
        idx = paletteRgb.length;
        ownerToIdx.set(n.ownerId, idx);
        paletteRgb.push(parseHexRgbNums(factionById[n.ownerId].color));
      }
    }
    const maxR = n.tier === 'DO_THANH'
      ? 780
      : n.tier === 'TRONG_TRAN'
        ? 670
        : n.tier === 'HUYEN_THANH' || n.tier === 'QUAN_AI_BIEN'
          ? 580
          : 510;
    const weight = n.tier === 'DO_THANH' ? 1.16 : n.tier === 'TRONG_TRAN' ? 1.07 : 1.0;
    seeds.push({ x: n.x, y: n.y, idx, maxR2: maxR * maxR, invW: 1 / weight });
  }

  if (paletteRgb.length <= 1 || !seeds.length) return;

  if (!territoryOwnerGrid || territoryOwnerGrid.length !== gw * gh) {
    territoryOwnerGrid = new Uint8Array(gw * gh);
  }
  const grid = territoryOwnerGrid;
  const seedLen = seeds.length;

  // Bước 1: Tính vùng sở hữu theo từng ô lưới (có tính cả thành trung lập để lãnh thổ chỉ mở rộng tới đúng thành đã chiếm)
  for (let gy = 0; gy < gh; gy += 1) {
    const wy = (gy + 0.5) * cellH;
    const rowOff = gy * gw;
    for (let gx = 0; gx < gw; gx += 1) {
      const wx = (gx + 0.5) * cellW;
      let bestScore = Infinity;
      let bestIdx = 0;
      for (let s = 0; s < seedLen; s += 1) {
        const sd = seeds[s];
        const dx = wx - sd.x;
        const dy = wy - sd.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > sd.maxR2) continue;
        const score = d2 * sd.invW * sd.invW;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = sd.idx;
        }
      }
      grid[rowOff + gx] = bestIdx;
    }
  }

  // Bước 2: Vẽ lớp màu phủ lãnh thổ dịu nhẹ lên offscreen canvas (KHÔNG vẽ viền nhòe lên raster!)
  if (!territoryOffscreenCanvas || territoryOffscreenCanvas.width !== gw || territoryOffscreenCanvas.height !== gh) {
    territoryOffscreenCanvas = document.createElement('canvas');
    territoryOffscreenCanvas.width = gw;
    territoryOffscreenCanvas.height = gh;
  }
  const tctx = territoryOffscreenCanvas.getContext('2d');
  if (!tctx) return;

  const imgData = tctx.createImageData(gw, gh);
  const data = imgData.data;

  for (let gy = 0; gy < gh; gy += 1) {
    const rowOff = gy * gw;
    for (let gx = 0; gx < gw; gx += 1) {
      const pos = rowOff + gx;
      const cur = grid[pos];
      if (cur === 0) continue;
      const p4 = pos * 4;
      const rgb = paletteRgb[cur];
      const nearEdge = (gx > 0 && grid[pos - 1] !== cur)
        || (gx < gw - 1 && grid[pos + 1] !== cur)
        || (gy > 0 && grid[pos - gw] !== cur)
        || (gy < gh - 1 && grid[pos + gw] !== cur);
      data[p4] = rgb[0];
      data[p4 + 1] = rgb[1];
      data[p4 + 2] = rgb[2];
      data[p4 + 3] = nearEdge ? 38 : 18;
    }
  }

  tctx.putImageData(imgData, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(territoryOffscreenCanvas, 0, 0, mapW, mapH);

  // Bước 3: Vẽ đường biên giới lãnh thổ bằng VECTOR MARCHING-SQUARES SẮC LẸM (nét căng kể cả zoom 400%, hết hẳn vệt nhòe!)
  // Bảng nối trung điểm cạnh: 0=Top, 1=Right, 2=Bottom, 3=Left
  const MS_EDGES = [
    null, [[3, 0]], [[0, 1]], [[3, 1]],
    [[1, 2]], [[3, 0], [1, 2]], [[0, 2]], [[3, 2]],
    [[2, 3]], [[0, 2]], [[0, 1], [2, 3]], [[1, 2]],
    [[1, 3]], [[0, 1]], [[3, 0]], null,
  ];
  const segsByFaction = Array.from({ length: paletteRgb.length }, () => []);
  const seen = [];
  for (let gy = 0; gy < gh - 1; gy += 1) {
    const r0 = gy * gw;
    const r1 = (gy + 1) * gw;
    const cy0 = (gy + 0.5) * cellH;
    const cyM = (gy + 1.0) * cellH;
    const cy1 = (gy + 1.5) * cellH;
    for (let gx = 0; gx < gw - 1; gx += 1) {
      const c00 = grid[r0 + gx];
      const c10 = grid[r0 + gx + 1];
      const c01 = grid[r1 + gx];
      const c11 = grid[r1 + gx + 1];
      if (c00 === c10 && c10 === c01 && c01 === c11) continue;
      seen.length = 0;
      if (c00 > 0) seen.push(c00);
      if (c10 > 0 && !seen.includes(c10)) seen.push(c10);
      if (c01 > 0 && !seen.includes(c01)) seen.push(c01);
      if (c11 > 0 && !seen.includes(c11)) seen.push(c11);
      if (!seen.length) continue;

      const cx0 = (gx + 0.5) * cellW;
      const cxM = (gx + 1.0) * cellW;
      const cx1 = (gx + 1.5) * cellW;
      const mids = [
        [cxM, cy0], // 0: Top
        [cx1, cyM], // 1: Right
        [cxM, cy1], // 2: Bottom
        [cx0, cyM], // 3: Left
      ];

      for (let si = 0; si < seen.length; si += 1) {
        const fIdx = seen[si];
        const mask = (c00 === fIdx ? 1 : 0)
          | (c10 === fIdx ? 2 : 0)
          | (c11 === fIdx ? 4 : 0)
          | (c01 === fIdx ? 8 : 0);
        const pairs = MS_EDGES[mask];
        if (!pairs) continue;
        const bucket = segsByFaction[fIdx];
        for (let pi = 0; pi < pairs.length; pi += 1) {
          const pA = mids[pairs[pi][0]];
          const pB = mids[pairs[pi][1]];
          bucket.push(pA[0], pA[1], pB[0], pB[1]);
        }
      }
    }
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let fIdx = 1; fIdx < segsByFaction.length; fIdx += 1) {
    const segs = segsByFaction[fIdx];
    if (!segs.length) continue;
    const rgb = paletteRgb[fIdx];
    const br = Math.min(255, Math.round(rgb[0] * 0.78 + 255 * 0.22));
    const bg = Math.min(255, Math.round(rgb[1] * 0.78 + 240 * 0.22));
    const bb = Math.min(255, Math.round(rgb[2] * 0.78 + 195 * 0.22));

    ctx.beginPath();
    for (let i = 0; i < segs.length; i += 4) {
      ctx.moveTo(segs[i], segs[i + 1]);
      ctx.lineTo(segs[i + 2], segs[i + 3]);
    }
    // Viền mực tối mảnh phía dưới tạo chiều sâu sắc nét
    ctx.strokeStyle = 'rgba(16, 12, 8, 0.72)';
    ctx.lineWidth = 10;
    ctx.stroke();
    // Đường biên giới chính màu phe sáng rõ
    ctx.strokeStyle = `rgba(${br}, ${bg}, ${bb}, 0.92)`;
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Vẽ các DẤU ✕ MAI PHỤC tương tác dọc theo mọi tuyến đường tỏa ra từ thành đang chọn (kể cả thành ta & thành địch)!
 */
export function drawAmbushPlacementTargets(ctx, spots = [], elapsed = 0) {
  if (!spots?.length) return;
  ctx.save();
  const pulse = 1 + Math.sin(elapsed * 7) * 0.1;
  for (let i = 0; i < spots.length; i += 1) {
    const sp = spots[i];
    const r = (sp.inBush ? 36 : 31) * pulse;
    ctx.fillStyle = sp.inBush ? 'rgba(24, 92, 42, 0.88)' : 'rgba(130, 28, 22, 0.86)';
    ctx.strokeStyle = sp.inBush ? '#8effb2' : '#ffe066';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dấu ✕ nổi bật chính giữa
    const arm = r * 0.48;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sp.x - arm, sp.y - arm);
    ctx.lineTo(sp.x + arm, sp.y + arm);
    ctx.moveTo(sp.x + arm, sp.y - arm);
    ctx.lineTo(sp.x - arm, sp.y + arm);
    ctx.stroke();

    if (sp.inBush) {
      ctx.font = '900 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#000e';
      ctx.strokeText('🌿+15%', sp.x, sp.y - r - 14);
      ctx.fillStyle = '#9effbc';
      ctx.fillText('🌿+15%', sp.x, sp.y - r - 14);
    }
  }
  ctx.restore();
}
