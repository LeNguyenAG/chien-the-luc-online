/**
 * HỆ THỐNG DÀN 10 VÕ TƯỚNG MỚI: PHẨM CHẤT · THIÊN PHÚ RIÊNG · ĐỘT PHÁ SAO · TRANG BỊ · CHIÊU MỘ
 * - Tách biệt hoàn toàn khỏi dữ liệu vùng đất cũ.
 * - Mở khóa qua: Quà khởi đầu, Vượt ải Chiến Dịch, hoặc Chiêu Mộ bằng Lệnh Chiêu Mộ (từ Sự Kiện / Mở Rương).
 * - Khi bổ nhiệm võ tướng đã sở hữu lên 1 Chức Vụ đã mở, võ tướng nhận toàn bộ kỹ năng chức vụ
 *   + kích hoạt Thiên Phú riêng, Sao Đột Phá (1★-5★) và 3 món Trang Bị (Vũ Khí · Chiến Giáp · Bảo Vật) vào trận!
 */

export const HERO_RARITY_META = Object.freeze({
  R: {
    code: 'R',
    label: 'Tinh Nhuệ',
    short: 'R',
    color: '#38bdf8',
    bg: 'rgba(14, 165, 233, 0.16)',
    border: 'rgba(56, 189, 248, 0.55)',
    glow: 'rgba(56, 189, 248, 0.35)',
    rate: 50,
    dupShards: 15,
    dupUniversal: 2,
  },
  SR: {
    code: 'SR',
    label: 'Danh Tướng',
    short: 'SR',
    color: '#c084fc',
    bg: 'rgba(168, 85, 247, 0.18)',
    border: 'rgba(192, 132, 252, 0.62)',
    glow: 'rgba(192, 132, 252, 0.4)',
    rate: 35,
    dupShards: 25,
    dupUniversal: 4,
  },
  SSR: {
    code: 'SSR',
    label: 'Thần Tướng',
    short: 'SSR',
    color: '#facc15',
    bg: 'rgba(234, 179, 8, 0.18)',
    border: 'rgba(250, 204, 21, 0.72)',
    glow: 'rgba(250, 204, 21, 0.45)',
    rate: 12.5,
    dupShards: 35,
    dupUniversal: 6,
  },
  UR: {
    code: 'UR',
    label: 'Tuyệt Thế',
    short: 'UR',
    color: '#fb7185',
    bg: 'rgba(225, 29, 72, 0.2)',
    border: 'rgba(251, 113, 133, 0.78)',
    glow: 'rgba(244, 63, 94, 0.5)',
    rate: 2.5,
    dupShards: 50,
    dupUniversal: 10,
  },
});

export const GACHA_PITY_RULES = Object.freeze({
  srOrHigherAt: 10, // Bảo hiểm mỗi 10 lượt chắc chắn từ SR/SSR trở lên (ưu tiên SSR)
  urGuaranteedAt: 40, // Bảo hiểm 40 lượt chắc chắn ra UR Tuyệt Thế
});

export const STAR_UPGRADE_RULES = Object.freeze({
  maxStars: 5,
  // Chi phí lên sao tiếp theo (index = sao hiện tại 1..4)
  costs: {
    1: { shards: 20, gold: 300, talentMult: 1.0, statPct: 0 },
    2: { shards: 40, gold: 600, talentMult: 1.25, statPct: 0.06 },
    3: { shards: 70, gold: 1000, talentMult: 1.55, statPct: 0.13 },
    4: { shards: 110, gold: 1500, talentMult: 1.9, statPct: 0.22 },
    5: { shards: null, gold: null, talentMult: 2.35, statPct: 0.34 },
  },
});

export const GEAR_SLOTS = Object.freeze([
  {
    key: 'weapon',
    col: 'weapon_lv',
    name: 'Vũ Khí',
    icon: '⚔️',
    statLabel: 'Công',
    perLevelBonus: 4,
    maxLevel: 10,
  },
  {
    key: 'armor',
    col: 'armor_lv',
    name: 'Chiến Giáp',
    icon: '🛡️',
    statLabel: 'Thủ',
    perLevelBonus: 4,
    maxLevel: 10,
  },
  {
    key: 'relic',
    col: 'relic_lv',
    name: 'Bảo Vật',
    icon: '📿',
    statLabel: 'Tốc & Lãnh Đạo',
    perLevelBonus: 3,
    maxLevel: 10,
  },
]);

export function getGearUpgradeCost(currentLv) {
  const lv = Math.max(1, Number(currentLv || 1));
  if (lv >= 10) return null;
  return {
    stones: 4 + lv * 3,
    gold: 120 + lv * 95,
  };
}

export function getGearTierMeta(lv) {
  const n = Math.max(1, Number(lv || 1));
  if (n >= 9) return { name: 'Thần Khí', color: '#fb7185' };
  if (n >= 7) return { name: 'Kim Phẩm', color: '#facc15' };
  if (n >= 5) return { name: 'Tử Phẩm', color: '#c084fc' };
  if (n >= 3) return { name: 'Lam Phẩm', color: '#38bdf8' };
  return { name: 'Phàm Phẩm', color: '#94a3b8' };
}

export const GENERAL_HERO_ROSTER = Object.freeze([
  {
    id: 'hero_ly_thanh_van',
    name: 'Lý Thanh Vân',
    title: 'Kim Giáp Thống Soái',
    rarity: 'SR',
    portrait: '/assets/generals/hero_ly_thanh_van.jpg',
    accent: '#f5c451',
    bio: 'Khí độ vương giả, điềm tĩnh giữa thiên quân vạn mã.',
    unlockSource: 'STARTER',
    unlockStageId: null,
    unlockHint: 'Tặng sẵn khi khởi tạo quân đội',
    playstyleTag: 'Cân Bằng · Toàn Quân',
    talent: {
      name: 'Vương Đạo Khai Quốc',
      icon: '👑',
      summary: 'Tăng công thủ toàn quân & đẩy nhanh hồi binh thành trì.',
      mods: { attackPct: 0.04, defensePct: 0.04, regenPct: 0.06, marchSpeedPct: 0.02, grainBonus: 0 },
    },
  },
  {
    id: 'hero_vuong_hoai_nam',
    name: 'Vương Hoài Nam',
    title: 'Hậu Cần Đô Đốc',
    rarity: 'R',
    portrait: '/assets/generals/hero_vuong_hoai_nam.jpg',
    accent: '#d6a45a',
    bio: 'Lương thảo sung túc, binh mã hậu phương không bao giờ cạn.',
    unlockSource: 'STAGE',
    unlockStageId: '1-2',
    unlockHint: 'Vượt Ải 1-2 Chiến Dịch hoặc Chiêu Mộ',
    playstyleTag: 'Hậu Cần · Trường Chinh',
    talent: {
      name: 'Túc Lương Bền Binh',
      icon: '🌾',
      summary: 'Tăng mạnh kho lương mở màn & hồi quân ổn định dài hơi.',
      mods: { attackPct: 0.01, defensePct: 0.03, regenPct: 0.08, marchSpeedPct: 0.02, grainBonus: 260 },
    },
  },
  {
    id: 'hero_diep_linh_nhi',
    name: 'Diệp Linh Nhi',
    title: 'Lam Y Trợ Tướng',
    rarity: 'R',
    portrait: '/assets/generals/hero_diep_linh_nhi.jpg',
    accent: '#67e8f9',
    bio: 'Linh hoạt mưu trí, tiếp ứng cứu nguy đúng thời khắc quyết định.',
    unlockSource: 'STAGE',
    unlockStageId: '1-4',
    unlockHint: 'Vượt Ải 1-4 Chiến Dịch hoặc Chiêu Mộ',
    playstyleTag: 'Hồi Phục · Cơ Động',
    talent: {
      name: 'Diệu Thủ Hồi Xuân',
      icon: '💠',
      summary: 'Đẩy nhanh tốc độ hồi phục binh sĩ và hành quân tiếp ứng.',
      mods: { attackPct: 0.01, defensePct: 0.02, regenPct: 0.1, marchSpeedPct: 0.05, grainBonus: 80 },
    },
  },
  {
    id: 'hero_to_van_khanh',
    name: 'Tô Vân Khanh',
    title: 'Bạch Y Dược Sư',
    rarity: 'SR',
    portrait: '/assets/generals/hero_to_van_khanh.jpg',
    accent: '#6ee7b7',
    bio: 'Nhân tâm tế thế, cứu thương dưỡng binh nơi tiền tuyến.',
    unlockSource: 'STAGE',
    unlockStageId: '2-4',
    unlockHint: 'Vượt Ải 2-4 (Chương 2) hoặc Chiêu Mộ',
    playstyleTag: 'Cứu Thương · Thủ Hậu Phương',
    talent: {
      name: 'Y Tâm Tế Thế',
      icon: '🌿',
      summary: 'Tăng lớn tốc độ dưỡng binh & phòng ngự kiên cường.',
      mods: { attackPct: 0.01, defensePct: 0.06, regenPct: 0.12, marchSpeedPct: 0.02, grainBonus: 140 },
    },
  },
  {
    id: 'hero_lam_nhu_nguyet',
    name: 'Lâm Như Nguyệt',
    title: 'Ngọc Cung Nữ Tướng',
    rarity: 'SR',
    portrait: '/assets/generals/hero_lam_nhu_nguyet.jpg',
    accent: '#5eead4',
    bio: 'Bách phát bách trúng, trầm tĩnh giữ vững phòng tuyến.',
    unlockSource: 'STAGE',
    unlockStageId: '3-4',
    unlockHint: 'Vượt Ải 3-4 (Chương 3) hoặc Chiêu Mộ',
    playstyleTag: 'Xạ Tiễn · Phản Công',
    talent: {
      name: 'Lưu Tinh Xuyên Vân',
      icon: '🏹',
      summary: 'Tăng sát thương tấn công & giữ vững phòng tuyến xạ tiễn.',
      mods: { attackPct: 0.07, defensePct: 0.05, regenPct: 0.04, marchSpeedPct: 0.04, grainBonus: 0 },
    },
  },
  {
    id: 'hero_ma_cuong_long',
    name: 'Mã Cuồng Long',
    title: 'Tây Lương Thiết Kỵ',
    rarity: 'SR',
    portrait: '/assets/generals/hero_ma_cuong_long.jpg',
    accent: '#cbd5e1',
    bio: 'Phong trần biên ải, tung hoành thảo nguyên không ai cản nổi.',
    unlockSource: 'GACHA',
    unlockStageId: null,
    unlockHint: 'Chiêu Mộ tại Điểm Tướng Đài',
    playstyleTag: 'Kỵ Binh · Đột Kích Nhanh',
    talent: {
      name: 'Thiết Kỵ Phi Phong',
      icon: '🐎',
      summary: 'Tăng vượt trội tốc độ hành quân & sức đột kích mở giao tranh.',
      mods: { attackPct: 0.06, defensePct: 0.02, regenPct: 0.03, marchSpeedPct: 0.1, grainBonus: 0 },
    },
  },
  {
    id: 'hero_quan_thiet_son',
    name: 'Quan Thiết Sơn',
    title: 'Huyền Giáp Mãnh Tướng',
    rarity: 'SSR',
    portrait: '/assets/generals/hero_quan_thiet_son.jpg',
    accent: '#fb923c',
    bio: 'Trọng đao chấn núi, một người giữ ải vạn phu nan khai.',
    unlockSource: 'STAGE',
    unlockStageId: '4-4',
    unlockHint: 'Vượt Ải 4-4 (Chương 4) hoặc Chiêu Mộ',
    playstyleTag: 'Thiết Giáp · Thủ Thành',
    talent: {
      name: 'Bất Động Như Sơn',
      icon: '🏯',
      summary: 'Gia cố phòng thủ cực đại & giảm tổn thất khi thủ thành.',
      mods: { attackPct: 0.05, defensePct: 0.12, regenPct: 0.06, marchSpeedPct: 0, grainBonus: 120 },
    },
  },
  {
    id: 'hero_tham_mac_vu',
    name: 'Thẩm Mặc Vũ',
    title: 'Vũ Phiến Quân Sư',
    rarity: 'SSR',
    portrait: '/assets/generals/hero_tham_mac_vu.jpg',
    accent: '#a78bfa',
    bio: 'Phe phẩy quạt lông, liệu định thế trận ngoài ngàn dặm.',
    unlockSource: 'GACHA',
    unlockStageId: null,
    unlockHint: 'Chiêu Mộ tại Điểm Tướng Đài',
    playstyleTag: 'Mưu Lược · Đa Dụng',
    talent: {
      name: 'Khổng Minh Di Kế',
      icon: '🪶',
      summary: 'Cường hóa toàn diện công, thủ, tốc độ và hậu cần toàn quân.',
      mods: { attackPct: 0.07, defensePct: 0.07, regenPct: 0.08, marchSpeedPct: 0.06, grainBonus: 180 },
    },
  },
  {
    id: 'hero_trieu_phong',
    name: 'Triệu Phong',
    title: 'Bạch Bào Kỵ Tướng',
    rarity: 'SSR',
    portrait: '/assets/generals/hero_trieu_phong.jpg',
    accent: '#93c5fd',
    bio: 'Thương ra như rồng, đơn kỵ xông pha vạn quân không đổi sắc.',
    unlockSource: 'GACHA',
    unlockStageId: null,
    unlockHint: 'Chiêu Mộ tại Điểm Tướng Đài',
    playstyleTag: 'Tiên Phong · Xung Kích',
    talent: {
      name: 'Long Đảm Xung Trận',
      icon: '⚡',
      summary: 'Sức công kích sắc bén & tốc độ xung phong thần tốc.',
      mods: { attackPct: 0.11, defensePct: 0.04, regenPct: 0.04, marchSpeedPct: 0.09, grainBonus: 0 },
    },
  },
  {
    id: 'hero_duong_pha_quan',
    name: 'Dương Phá Quân',
    title: 'Công Thành Đại Tướng',
    rarity: 'UR',
    portrait: '/assets/generals/hero_duong_pha_quan.jpg',
    accent: '#fb7185',
    bio: 'Thiết chùy phá thành, uy danh lừng lẫy khắp trung nguyên.',
    unlockSource: 'GACHA',
    unlockStageId: null,
    unlockHint: 'Chiêu Mộ Tuyệt Thế (Bảo hiểm 40 lượt)',
    playstyleTag: 'UR · Hủy Diệt Công Thành',
    talent: {
      name: 'Phá Thành Chấn Thiên',
      icon: '🔥',
      summary: 'Thiên phú Tuyệt Thế: sức công thành hủy diệt & áp đảo toàn diện.',
      mods: { attackPct: 0.14, defensePct: 0.08, regenPct: 0.06, marchSpeedPct: 0.06, grainBonus: 150 },
    },
  },
]);

export const GENERAL_HERO_BY_ID = Object.freeze(
  Object.fromEntries(GENERAL_HERO_ROSTER.map((h) => [h.id, h])),
);

export const DEFAULT_HERO_BY_ROLE = Object.freeze({
  CHU_CONG: 'hero_ly_thanh_van',
  TUONG_TIEN_PHONG: 'hero_trieu_phong',
  PHO_TUONG_1: 'hero_quan_thiet_son',
  PHO_TUONG_2: 'hero_to_van_khanh',
  HAU_CAN: 'hero_vuong_hoai_nam',
  DAI_TUONG: 'hero_duong_pha_quan',
});

export function getHeroById(heroId, fallbackRole = 'CHU_CONG') {
  if (heroId && GENERAL_HERO_BY_ID[heroId]) return GENERAL_HERO_BY_ID[heroId];
  const defId = DEFAULT_HERO_BY_ROLE[fallbackRole] || GENERAL_HERO_ROSTER[0].id;
  return GENERAL_HERO_BY_ID[defId] || GENERAL_HERO_ROSTER[0];
}

/**
 * Tính tổng chỉ số cộng thêm & buff thiên phú của 1 võ tướng dựa trên Sao (1-5★) và 3 Trang Bị (1-10).
 */
export function computeHeroPowerBonuses(heroId, ownedData = null) {
  const hero = GENERAL_HERO_BY_ID[heroId] || GENERAL_HERO_ROSTER[0];
  const stars = Math.max(1, Math.min(5, Number(ownedData?.stars || 1)));
  const weaponLv = Math.max(1, Math.min(10, Number(ownedData?.weaponLv || 1)));
  const armorLv = Math.max(1, Math.min(10, Number(ownedData?.armorLv || 1)));
  const relicLv = Math.max(1, Math.min(10, Number(ownedData?.relicLv || 1)));

  const starRule = STAR_UPGRADE_RULES.costs[stars] || STAR_UPGRADE_RULES.costs[1];
  const tMult = starRule.talentMult || 1;
  const baseMods = hero.talent?.mods || {};

  return {
    stars,
    statPct: starRule.statPct || 0,
    talentMult: tMult,
    gearBonus: {
      attack: (weaponLv - 1) * 4,
      defense: (armorLv - 1) * 4,
      speed: (relicLv - 1) * 3,
      leadership: (relicLv - 1) * 3,
    },
    talentMods: {
      attackPct: Number(((baseMods.attackPct || 0) * tMult).toFixed(4)),
      defensePct: Number(((baseMods.defensePct || 0) * tMult).toFixed(4)),
      regenPct: Number(((baseMods.regenPct || 0) * tMult).toFixed(4)),
      marchSpeedPct: Number(((baseMods.marchSpeedPct || 0) * tMult).toFixed(4)),
      grainBonus: Math.round((baseMods.grainBonus || 0) * tMult),
    },
  };
}

/**
 * Chọn nhanh 1 bộ võ tướng mới ngẫu nhiên (không trùng) cho phe AI / Bot trong trận
 * thay vì lấy dữ liệu tên tướng cũ của vùng đất!
 */
export function buildFreshBotGeneralsFromRoster(roles = [], seedStr = 'bot', level = 1) {
  const roleList = roles.length ? roles : Object.keys(DEFAULT_HERO_BY_ROLE);
  let hash = 2166136261;
  const s = String(seedStr || 'bot');
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const startIdx = Math.abs(hash >>> 0) % GENERAL_HERO_ROSTER.length;
  return roleList.map((role, idx) => {
    const hero = GENERAL_HERO_ROSTER[(startIdx + idx * 2) % GENERAL_HERO_ROSTER.length];
    return {
      role,
      heroId: hero.id,
      name: hero.name,
      portrait: hero.portrait,
      rarity: hero.rarity,
      stars: 1,
      status: 'SAN_SANG',
      lives: 2,
      dead: false,
      level,
      skills: [],
      stationedCode: null,
    };
  });
}
