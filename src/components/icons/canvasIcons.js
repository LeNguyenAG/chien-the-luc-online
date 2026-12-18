/**
 * Hàm vẽ vector cổ điển trên Canvas 2D (đồng bộ tông vàng đồng, đỏ son, xanh mực tàu
 * với UnitIcon.vue, GeneralBannerIcon.vue và OutpostIcon.vue).
 */

const ROLE_GLYPH = {
  CHU_CONG: { fill: '#b5342b', glyph: '帥' },
  DAI_TUONG: { fill: '#8e2420', glyph: '將' },
  TIEN_PHONG: { fill: '#b85b24', glyph: '先' },
  PHO_TUONG_1: { fill: '#225263', glyph: '副' },
  PHO_TUONG_2: { fill: '#225d49', glyph: '醫' },
  HAU_UNG: { fill: '#4c3266', glyph: '糧' },
};

export function drawCanvasGeneralBanner(ctx, role, x, y, scale = 1) {
  const cfg = ROLE_GLYPH[role] || ROLE_GLYPH.DAI_TUONG;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Cán cờ
  ctx.strokeStyle = '#e8c474';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -18);
  ctx.lineTo(-10, 18);
  ctx.stroke();

  ctx.fillStyle = '#f5d882';
  ctx.beginPath();
  ctx.arc(-10, -19, 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Lá cờ đuôi nheo
  ctx.fillStyle = cfg.fill;
  ctx.strokeStyle = '#f5d882';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-8.5, -14);
  ctx.lineTo(13, -14);
  ctx.lineTo(13, 9);
  ctx.lineTo(2.2, 4);
  ctx.lineTo(-8.5, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Chữ Hán ấn triện
  ctx.fillStyle = '#fff5d1';
  ctx.font = '800 13px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cfg.glyph, 2.2, -3.5);
  ctx.restore();
}


export function drawCanvasOutpostEmblem(ctx, tier, x, y, radius = 22) {
  const s = radius / 16;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  ctx.fillStyle = 'rgba(20, 26, 24, 0.92)';
  ctx.strokeStyle = '#e8c474';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (tier === 'CANH_DONG_TRE') {
    ctx.strokeStyle = '#4fa673';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-4, 9); ctx.lineTo(-4, -8);
    ctx.moveTo(4, 9); ctx.lineTo(4, -9);
    ctx.stroke();
    ctx.fillStyle = '#77c996';
    ctx.beginPath();
    ctx.ellipse(-7, -4, 3.2, 1.4, -0.5, 0, Math.PI * 2);
    ctx.ellipse(7, -5, 3.2, 1.4, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (tier === 'QUANG_SAT') {
    ctx.fillStyle = '#4b5a66';
    ctx.strokeStyle = '#e8c474';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-9, 7); ctx.lineTo(-4, -4); ctx.lineTo(1, 1); ctx.lineTo(5, -6); ctx.lineTo(9, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (tier === 'THAO_NGUYEN_NGUA') {
    ctx.fillStyle = '#e8c474';
    ctx.beginPath();
    ctx.moveTo(-7, 5); ctx.lineTo(-5, -1); ctx.lineTo(1, -2); ctx.lineTo(4, -6);
    ctx.lineTo(7, -5); ctx.lineTo(5, -1); ctx.lineTo(7, 5); ctx.lineTo(4, 5);
    ctx.lineTo(2, 1); ctx.lineTo(-3, 1); ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
  } else if (tier === 'KHO_LUONG') {
    ctx.fillStyle = '#8e2c24';
    ctx.strokeStyle = '#e8c474';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-9, -2); ctx.lineTo(0, -8); ctx.lineTo(9, -2); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f0d79b';
    ctx.fillRect(-5, 0, 10, 7);
  } else if (tier === 'XUONG_MOC') {
    ctx.fillStyle = '#8e5f30';
    ctx.strokeStyle = '#e8c474';
    ctx.lineWidth = 1.2;
    for (const [cx, cy] of [[-4, 4], [2, 4], [-1, -1]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}


export function drawCanvasUnitSeal(ctx, unitId, x, y, radius = 14) {
  const s = radius / 14;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#1d1610';
  ctx.strokeStyle = '#e8c474';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const glyph = unitId === 'ARCHER' ? '弓' : unitId === 'CAVALRY' ? '騎' : unitId === 'SIEGE' ? '車' : '步';
  ctx.fillStyle = unitId === 'CAVALRY' ? '#f2957e' : unitId === 'ARCHER' ? '#8fd0f2' : unitId === 'SIEGE' ? '#cbb2f2' : '#f5d882';
  ctx.font = '800 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, 0, 1);
  ctx.restore();
}


// ===== HỖ TRỢ ẢNH PNG TÙY CHỈNH TỪ CANVA (/assets/units/<unit>.png) =====
const PNG_SPRITE_PATHS = {
  ARCHER: '/assets/units/archer.png',
  INFANTRY: '/assets/units/infantry.png',
  CAVALRY: '/assets/units/cavalry.png',
  SIEGE: '/assets/units/siege.png',
};
const pngSpriteCache = new Map();

function getCustomUnitPng(unitId) {
  if (typeof window === 'undefined' || !PNG_SPRITE_PATHS[unitId]) return null;
  let entry = pngSpriteCache.get(unitId);
  if (!entry) {
    entry = { status: 'loading', img: new Image() };
    entry.img.onload = () => { entry.status = 'ready'; };
    entry.img.onerror = () => { entry.status = 'missing'; };
    entry.img.src = PNG_SPRITE_PATHS[unitId];
    pngSpriteCache.set(unitId, entry);
  }
  return entry.status === 'ready' ? entry.img : null;
}

/**
 * Vẽ sprite chi tiết 4 binh chủng (tự dùng PNG trong public/assets/units/ nếu có,
 * nếu chưa có sẽ vẽ vector Canvas 2D cổ điển sắc nét).
 */
export function drawCanvasUnitSprite(ctx, unitId, x, y, facing = 1, frameIdx = 0, factionColor = '#c24136', scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Đổ bóng mềm dưới chân
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 11, unitId === 'SIEGE' ? 18 : unitId === 'CAVALRY' ? 16 : 10, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const customImg = getCustomUnitPng(unitId);
  if (customImg) {
    const bob = Math.sin(frameIdx * (Math.PI / 2)) * (unitId === 'CAVALRY' ? 2.4 : 1.3);
    const sz = unitId === 'SIEGE' ? 42 : unitId === 'CAVALRY' ? 38 : 30;
    ctx.scale(facing < 0 ? -1 : 1, 1);
    ctx.drawImage(customImg, -sz / 2, -sz / 2 - 4 - bob, sz, sz);
    ctx.restore();
    return;
  }

  ctx.scale(facing < 0 ? -1 : 1, 1);
  const bob = Math.sin(frameIdx * (Math.PI / 2)) * (unitId === 'CAVALRY' ? 2.6 : 1.2);
  const stride = Math.cos(frameIdx * (Math.PI / 2));

  if (unitId === 'ARCHER') {
    // Cung thủ: áo xanh lục đậm + mũ đồng + cung phản khúc & tên
    ctx.translate(0, -bob);
    // Chân
    ctx.strokeStyle = '#1b2620';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-2, 4); ctx.lineTo(-2 - stride * 3, 10);
    ctx.moveTo(2, 4); ctx.lineTo(2 + stride * 3, 10);
    ctx.stroke();
    // Áo xanh lục đậm
    ctx.fillStyle = '#1f4d36';
    ctx.strokeStyle = '#c89a48';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-6, 5); ctx.lineTo(-4.5, -5); ctx.lineTo(4.5, -5); ctx.lineTo(6, 5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Ống tên sau lưng
    ctx.strokeStyle = '#8b5a2b';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-2, -9); ctx.stroke();
    // Đầu & mũ nón xanh lục viền vàng
    ctx.fillStyle = '#e7c39c';
    ctx.beginPath(); ctx.arc(0, -8, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#183d2a';
    ctx.beginPath();
    ctx.moveTo(-7.5, -9); ctx.lineTo(0, -14.5); ctx.lineTo(7.5, -9); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Cung & mũi tên
    ctx.strokeStyle = '#e8c474';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(5, -1, 8.5, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    ctx.strokeStyle = '#d8ccb2';
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(6.2, -9.2); ctx.lineTo(6.2, 7.2); ctx.stroke();
    ctx.strokeStyle = '#f5e1ad';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(3, -1); ctx.lineTo(16, -1); ctx.stroke();
    ctx.fillStyle = '#c24136';
    ctx.beginPath(); ctx.moveTo(14.5, -3); ctx.lineTo(18, -1); ctx.lineTo(14.5, 1); ctx.closePath(); ctx.fill();
  } else if (unitId === 'CAVALRY') {
    // Kỵ binh: ngựa phi nhịp nhàng + giáp đồng + thương dài & cờ nhỏ đỏ son
    ctx.translate(0, -bob);
    // 4 chân ngựa phi
    ctx.strokeStyle = '#3c2112';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, 2); ctx.lineTo(-10 - stride * 5, 10);
    ctx.moveTo(-4, 2); ctx.lineTo(-3 + stride * 4, 10);
    ctx.moveTo(6, 2); ctx.lineTo(9 + stride * 5, 10);
    ctx.moveTo(4, 2); ctx.lineTo(2 - stride * 4, 10);
    ctx.stroke();
    // Thân ngựa nâu sẫm
    ctx.fillStyle = '#5c341d';
    ctx.strokeStyle = '#c89a48';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, -1, 12, 5.8, -0.05, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Cổ & đầu ngựa
    ctx.beginPath();
    ctx.moveTo(7, -4); ctx.lineTo(13, -12); ctx.lineTo(17.5, -10); ctx.lineTo(16, -6); ctx.lineTo(11, -1);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Yên/giáp ngựa màu phe
    ctx.fillStyle = factionColor;
    ctx.fillRect(-5, -6, 10, 6);
    // Kỵ sĩ
    ctx.fillStyle = '#a83228';
    ctx.fillRect(-4, -14, 7.5, 8.5);
    ctx.fillStyle = '#e8c474';
    ctx.beginPath(); ctx.arc(0, -16.5, 3.3, 0, Math.PI * 2); ctx.fill();
    // Giáo dài & cờ nhỏ đỏ son
    ctx.strokeStyle = '#f0d79b';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-10, -8); ctx.lineTo(22, -16); ctx.stroke();
    ctx.fillStyle = '#d14338';
    ctx.beginPath(); ctx.moveTo(14, -14); ctx.lineTo(20, -15.5); ctx.lineTo(15, -10.5 - stride * 1.2); ctx.closePath(); ctx.fill();
  } else if (unitId === 'SIEGE') {
    // Công thành: xe gỗ nâu sẫm, mái che, dầm phá thành & 2 bánh đồng lớn xoay
    const wheelRot = frameIdx * (Math.PI / 4);
    // Thân xe & mái gỗ
    ctx.fillStyle = '#4f321a';
    ctx.strokeStyle = '#c89a48';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-14, -6, 26, 10);
    ctx.strokeRect(-14, -6, 26, 10);
    ctx.fillStyle = '#6e4625';
    ctx.beginPath();
    ctx.moveTo(-16, -6); ctx.lineTo(-10, -15); ctx.lineTo(10, -15); ctx.lineTo(14, -6);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Dầm phá thành & đầu sắt đỏ son
    ctx.fillStyle = '#3b2412';
    ctx.fillRect(-18, -3, 35, 5);
    ctx.fillStyle = '#c24136';
    ctx.beginPath(); ctx.moveTo(16, -5.5); ctx.lineTo(23, -0.5); ctx.lineTo(16, 4.5); ctx.closePath(); ctx.fill();
    ctx.stroke();
    // 2 bánh xe lớn xoay
    for (const wx of [-8, 8]) {
      ctx.save();
      ctx.translate(wx, 5.5);
      ctx.rotate(wheelRot);
      ctx.fillStyle = '#2c1e12';
      ctx.strokeStyle = '#e8c474';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.moveTo(0, -5); ctx.lineTo(0, 5); ctx.stroke();
      ctx.restore();
    }
  } else {
    // Bộ binh: giáp đỏ son/đồng + khiên tròn + giáo dài
    ctx.translate(0, -bob);
    ctx.strokeStyle = '#241a13';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-2, 4); ctx.lineTo(-2 - stride * 3, 10);
    ctx.moveTo(2, 4); ctx.lineTo(2 + stride * 3, 10);
    ctx.stroke();
    // Thương/giáo
    ctx.strokeStyle = '#d8ae62';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(11, -16); ctx.stroke();
    ctx.fillStyle = '#f5e6c4';
    ctx.beginPath(); ctx.moveTo(9, -15); ctx.lineTo(13.5, -19.5); ctx.lineTo(12.2, -13); ctx.closePath(); ctx.fill();
    // Áo giáp đỏ son
    ctx.fillStyle = '#a83228';
    ctx.strokeStyle = '#e8c474';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-6, 5); ctx.lineTo(-5, -5); ctx.lineTo(5, -5); ctx.lineTo(6, 5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Mũ đồng
    ctx.fillStyle = '#e7c39c';
    ctx.beginPath(); ctx.arc(0, -8, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b68432';
    ctx.beginPath(); ctx.arc(0, -9.2, 4.2, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Khiên tròn sơn son viền đồng
    ctx.fillStyle = '#7c221b';
    ctx.strokeStyle = '#f0d79b';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(6.5, 0, 5.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f5d882';
    ctx.beginPath(); ctx.arc(6.5, 0, 2, 0, Math.PI * 2); ctx.fill();
  }

  ctx.restore();
}



/**
 * Vẽ đoàn xe ngựa vận lương cổ điển trên Canvas 2D (ngựa kéo + xe gỗ chở bao lúa vàng + bánh xe quay + cờ hiệu phe).
 */
export function drawCanvasSupplyWagon(ctx, x, y, facing = 1, frameIdx = 0, factionColor = '#c24136', grainAmount = 0, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Đổ bóng mềm dưới xe và ngựa
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.ellipse(2, 12, 26, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(facing < 0 ? -1 : 1, 1);

  const bob = Math.sin(frameIdx * (Math.PI / 2)) * 1.4;
  const stride = Math.cos(frameIdx * (Math.PI / 2));
  const wheelRot = frameIdx * (Math.PI / 3);

  // 1. Con ngựa kéo phía trước
  ctx.save();
  ctx.translate(15, -bob * 0.9);
  ctx.strokeStyle = '#3d2415';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5, 2); ctx.lineTo(-7 - stride * 4, 11);
  ctx.moveTo(-2, 2); ctx.lineTo(-1 + stride * 3.5, 11);
  ctx.moveTo(4, 2); ctx.lineTo(6 + stride * 4, 11);
  ctx.moveTo(2, 2); ctx.lineTo(1 - stride * 3.5, 11);
  ctx.stroke();

  ctx.fillStyle = '#6f4226';
  ctx.strokeStyle = '#c89a48';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(0, -1, 8.5, 4.6, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(5, -3); ctx.lineTo(10, -10); ctx.lineTo(13.5, -8); ctx.lineTo(12, -4.5); ctx.lineTo(8, -1);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();

  // Càng xe nối ngựa với thùng xe
  ctx.strokeStyle = '#4a2e16';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-2, 1); ctx.lineTo(13, -1 - bob * 0.5);
  ctx.stroke();

  // 2. Thùng xe gỗ chở bao lúa
  ctx.translate(-10, -bob * 0.4);
  ctx.fillStyle = '#e5be60';
  ctx.strokeStyle = '#8b651f';
  ctx.lineWidth = 1.1;
  for (const [sx, sy, rx, ry] of [[-6, -7, 6, 4.2], [2, -7, 6, 4.2], [-2, -11, 6.2, 4]]) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#5c381c';
  ctx.strokeStyle = '#e8c474';
  ctx.lineWidth = 1.3;
  ctx.fillRect(-12, -6, 23, 9.5);
  ctx.strokeRect(-12, -6, 23, 9.5);
  ctx.strokeStyle = '#3b2310';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-12, -1.2); ctx.lineTo(11, -1.2);
  ctx.moveTo(-4, -6); ctx.lineTo(-4, 3.5);
  ctx.moveTo(4, -6); ctx.lineTo(4, 3.5);
  ctx.stroke();

  // Cờ hiệu nhỏ màu phe cắm sau xe
  ctx.strokeStyle = '#e8c474';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(-10, -19); ctx.stroke();
  ctx.fillStyle = factionColor;
  ctx.beginPath();
  ctx.moveTo(-10, -19); ctx.lineTo(-2, -16.5); ctx.lineTo(-10, -13.5);
  ctx.closePath();
  ctx.fill();

  // 2 bánh xe gỗ viền đồng xoay
  for (const wx of [-6.5, 5.5]) {
    ctx.save();
    ctx.translate(wx, 5.5);
    ctx.rotate(wheelRot);
    ctx.fillStyle = '#2d1c0f';
    ctx.strokeStyle = '#e8c474';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4.6, 0); ctx.lineTo(4.6, 0);
    ctx.moveTo(0, -4.6); ctx.lineTo(0, 4.6);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 3. Nhãn số lúa gọn phía trên xe
  const label = `🌾 ${Math.max(0, Math.round(grainAmount))}`;
  ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(label).width + 12;
  ctx.fillStyle = 'rgba(18, 13, 8, 0.9)';
  ctx.strokeStyle = '#f5cc58';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-tw / 2, -31, tw, 16, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff0b3';
  ctx.fillText(label, 0, -23);

  ctx.restore();
}
