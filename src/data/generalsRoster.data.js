/**
 * HỆ THỐNG DÀN 13 VÕ TƯỚNG KHẮC CHẾ 4 HỆ · CÂN BẰNG 4 PHẨM CHẤT (3 R · 4 SR · 3 SSR · 3 UR):
 * - Tách biệt hoàn toàn khỏi dữ liệu vùng đất cũ.
 * - Vòng tròn khắc chế 3 Hệ chính + 1 Hệ Hậu Cần (áp dụng TRỰC TIẾP vào giao tranh thực chiến):
 *   + ⚡ Xung Kích ➔ khắc 🏹 Mưu Lược (+22% Công / -16% Sát thương nhận)
 *   + 🏹 Mưu Lược ➔ khắc 🛡️ Kiên Thủ (+22% Công / -16% Sát thương nhận)
 *   + 🛡️ Kiên Thủ ➔ khắc ⚡ Xung Kích (+22% Công / -16% Sát thương nhận)
 *   + 🌿 Hậu Cần: Không bị khắc hệ, sở hữu Nội Tại Chiến Thuật chuyên khắc Hỏa Công / Dạ Chiến / Đánh Dài Hơi.
 * - Mọi chỉ số (Sao 1★–5★, 3 món Trang Bị Lv.1–10, Nội Tại Khắc Chế, Thống Soái Hợp Trận)
 *   đều được tính đồng bộ vào cả UI Quân Doanh lẫn công thức chiến đấu thực tế trong conquestEngine & ConquestBattleCanvas.
 */

export const HERO_ARCHETYPES = Object.freeze({
  XUNG_KICH: {
    code: 'XUNG_KICH',
    label: 'Xung Kích',
    short: 'Xung Kích',
    icon: '⚡',
    color: '#fb923c',
    bg: 'rgba(249, 115, 22, 0.18)',
    border: 'rgba(251, 146, 60, 0.6)',
    counters: 'MUU_LUOC',
    counteredBy: 'KIEN_THU',
    desc: 'Kỵ binh & đột kích phá trận — áp sát khắc cứng Mưu Lược / Cung Tiễn, nhưng ngại tường khiên Kiên Thủ.',
  },
  MUU_LUOC: {
    code: 'MUU_LUOC',
    label: 'Mưu Lược',
    short: 'Mưu Lược',
    icon: '🏹',
    color: '#c084fc',
    bg: 'rgba(168, 85, 247, 0.18)',
    border: 'rgba(192, 132, 252, 0.62)',
    counters: 'KIEN_THU',
    counteredBy: 'XUNG_KICH',
    desc: 'Quân sư, hỏa công & xạ tiễn — xuyên giáp khắc cứng Kiên Thủ, nhưng dễ bị Xung Kích áp sát.',
  },
  KIEN_THU: {
    code: 'KIEN_THU',
    label: 'Kiên Thủ',
    short: 'Kiên Thủ',
    icon: '🛡️',
    color: '#38bdf8',
    bg: 'rgba(14, 165, 233, 0.18)',
    border: 'rgba(56, 189, 248, 0.6)',
    counters: 'XUNG_KICH',
    counteredBy: 'MUU_LUOC',
    desc: 'Trọng thuẫn & thiết giáp — tường sắt chặn đứng Xung Kích, nhưng sợ Hỏa Công & Mưu Lược.',
  },
  HAU_CAN: {
    code: 'HAU_CAN',
    label: 'Hậu Cần',
    short: 'Hậu Cần',
    icon: '🌿',
    color: '#34d399',
    bg: 'rgba(16, 185, 129, 0.18)',
    border: 'rgba(52, 211, 153, 0.6)',
    counters: null,
    counteredBy: null,
    desc: 'Không bị khắc hệ — giữ nội tại đặc trị Hỏa Công, Đêm Không Trăng & tiếp ứng trường kỳ.',
  },
});

export const HERO_ARCHETYPE_ORDER = Object.freeze(['XUNG_KICH', 'MUU_LUOC', 'KIEN_THU', 'HAU_CAN']);

export const ARCHETYPE_COUNTER_RULES = Object.freeze({
  advantageAtkBonus: 0.22, // +22% công kích khi khắc hệ
  advantageDefBonus: 0.16, // +16% sức chống chịu (hoặc giảm 16% công địch) khi khắc hệ
  disadvantageAtkPenalty: 0.16, // -16% công kích khi bị khắc hệ
});

export const HERO_RARITY_META = Object.freeze({
  N: {
    code: 'N',
    label: 'Tập Sự',
    short: 'Tập Sự',
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.16)',
    border: 'rgba(148, 163, 184, 0.52)',
    glow: 'rgba(148, 163, 184, 0.28)',
    rate: 0,
    dupShards: 0,
    dupUniversal: 0,
    commandCost: 1,
  },
  R: {
    code: 'R',
    label: 'Tinh Nhuệ',
    short: 'R',
    color: '#38bdf8',
    bg: 'rgba(14, 165, 233, 0.16)',
    border: 'rgba(56, 189, 248, 0.55)',
    glow: 'rgba(56, 189, 248, 0.35)',
    rate: 48,
    dupShards: 18,
    dupUniversal: 2,
    commandCost: 2,
  },
  SR: {
    code: 'SR',
    label: 'Danh Tướng',
    short: 'SR',
    color: '#c084fc',
    bg: 'rgba(168, 85, 247, 0.18)',
    border: 'rgba(192, 132, 252, 0.62)',
    glow: 'rgba(192, 132, 252, 0.4)',
    rate: 34,
    dupShards: 26,
    dupUniversal: 4,
    commandCost: 3,
  },
  SSR: {
    code: 'SSR',
    label: 'Thần Tướng',
    short: 'SSR',
    color: '#facc15',
    bg: 'rgba(234, 179, 8, 0.18)',
    border: 'rgba(250, 204, 21, 0.72)',
    glow: 'rgba(250, 204, 21, 0.45)',
    rate: 14,
    dupShards: 36,
    dupUniversal: 7,
    commandCost: 4,
  },
  UR: {
    code: 'UR',
    label: 'Tuyệt Thế',
    short: 'UR',
    color: '#fb7185',
    bg: 'rgba(225, 29, 72, 0.2)',
    border: 'rgba(251, 113, 133, 0.78)',
    glow: 'rgba(244, 63, 94, 0.5)',
    rate: 4,
    dupShards: 50,
    dupUniversal: 12,
    commandCost: 5,
  },
});

export const GACHA_PITY_RULES = Object.freeze({
  srOrHigherAt: 10, // Bảo hiểm mỗi 10 lượt chắc chắn từ SR/SSR trở lên (ưu tiên SSR)
  urGuaranteedAt: 35, // Bảo hiểm 35 lượt chắc chắn ra UR Tuyệt Thế
  newHeroPriorityChance: 0.7, // Khi ra SSR/UR, 70% ưu tiên tướng chưa sở hữu để tránh trùng liên tiếp
});

/**
 * HỆ THỐNG SINH TỬ SA TRƯỜNG & LINH ĐAN HỒI SINH CỔ TRANG:
 * - Võ tướng tử trận (TU_TRAN) trong chiến đấu sẽ rơi vào trạng thái Tử Trận ngoài Quân Doanh và không thể xuất trận tiếp.
 * - Đầu hàng sớm khi tướng còn sống giúp bảo toàn toàn bộ võ tướng rút lui an toàn!
 * - Dùng Cửu Chuyển Hoàn Hồn Đan (có thể kèm mảnh tướng theo phẩm chất, hoặc dùng thuần đan) để hồi sinh võ tướng.
 */
export const REVIVE_ELIXIR_META = Object.freeze({
  name: 'Cửu Chuyển Hoàn Hồn Đan',
  shortName: 'Hoàn Hồn Đan',
  icon: '🪷',
  tagline: 'Thượng Cổ Linh Đan · Khởi Tử Hoàn Sinh',
  desc: 'Linh đan luyện từ chín vị kỳ dược, gọi hồn danh tướng tử trận trở về sa trường với toàn vẹn cấp độ, sao & trang bị.',
  dailyAdLimit: 3,
  adReward: Object.freeze({
    reviveElixirs: 1,
    universalShards: 2,
  }),
  shopPackages: Object.freeze([
    {
      id: 'pkg_elixir_3',
      name: 'Hộp Tiểu Hoàn Đan',
      icon: '🪷',
      elixirs: 3,
      universalShards: 6,
      badge: 'Phổ Thông',
      priceLabel: '29.000đ · Sắp Mở',
    },
    {
      id: 'pkg_elixir_10',
      name: 'Bảo Hạp Cửu Chuyển',
      icon: '🏺',
      elixirs: 10,
      universalShards: 25,
      badge: 'Phổ Biến Nhất',
      priceLabel: '79.000đ · Sắp Mở',
    },
    {
      id: 'pkg_elixir_25',
      name: 'Thái Thượng Kim Đan Đỉnh',
      icon: '👑',
      elixirs: 25,
      universalShards: 70,
      badge: 'Siêu Tiết Kiệm',
      priceLabel: '169.000đ · Sắp Mở',
    },
  ]),
});

export const HERO_REVIVE_RULES = Object.freeze({
  R: { elixirs: 1, shards: 0, gold: 100, fastElixirs: 1 },
  SR: { elixirs: 1, shards: 2, gold: 180, fastElixirs: 2 },
  SSR: { elixirs: 1, shards: 4, gold: 300, fastElixirs: 2 },
  UR: { elixirs: 1, shards: 6, gold: 450, fastElixirs: 3 },
});

export function getHeroReviveCost(heroOrRarity) {
  const rarity = typeof heroOrRarity === 'string'
    ? (HERO_REVIVE_RULES[heroOrRarity] ? heroOrRarity : GENERAL_HERO_BY_ID[heroOrRarity]?.rarity)
    : heroOrRarity?.rarity;
  return HERO_REVIVE_RULES[rarity] || HERO_REVIVE_RULES.SR;
}

export const STAR_UPGRADE_RULES = Object.freeze({
  maxStars: 5,
  // Chi phí lên sao tiếp theo (index = sao hiện tại 1..4)
  costs: {
    1: { shards: 20, gold: 300, talentMult: 1.0, statPct: 0, traitScale: 1.0 },
    2: { shards: 40, gold: 600, talentMult: 1.25, statPct: 0.06, traitScale: 1.15 },
    3: { shards: 70, gold: 1000, talentMult: 1.55, statPct: 0.13, traitScale: 1.3 },
    4: { shards: 110, gold: 1500, talentMult: 1.9, statPct: 0.22, traitScale: 1.45 },
    5: { shards: null, gold: null, talentMult: 2.35, statPct: 0.34, traitScale: 1.6 },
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

export const LEGACY_HERO_NAMES = Object.freeze(new Set([
  'Vương Hoài Nam',
  'Diệp Linh Nhi',
  'Trương Thiết Thuẫn',
  'Lý Thanh Vân',
  'Tô Vân Khanh',
  'Lâm Như Nguyệt',
  'Mã Cuồng Long',
  'Quan Thiết Sơn',
  'Thẩm Mặc Vũ',
  'Hàn Liệt Hỏa',
  'Dương Phá Quân',
  'Triệu Phong',
  'Lục Trường Sinh',
]));

export const HERO_FOUR_AXIS_META = Object.freeze([
  { key: 'might', label: 'Võ Lực', short: 'Võ', icon: '⚔️', color: '#fb7185' },
  { key: 'intellect', label: 'Trí Lực', short: 'Trí', icon: '🧠', color: '#a78bfa' },
  { key: 'command', label: 'Chỉ Huy', short: 'Thống', icon: '🚩', color: '#38bdf8' },
  { key: 'charm', label: 'Mị Lực', short: 'Mị', icon: '✨', color: '#facc15' },
]);

export const GENERAL_HERO_ROSTER = Object.freeze([
  // ==================== BẬC R · TINH NHUỆ (3 TƯỚNG CHÍNH SỬ — COST 2, DỄ LÊN 5★, KHẮC CHẾ CHUYÊN BIỆT) ====================
  {
    id: 'hero_vuong_hoai_nam',
    name: 'Mãn Sủng',
    courtesyName: 'Bá Ninh',
    faction: 'Ngụy',
    title: 'Hậu Cần Đô Đốc · Ngụy',
    rarity: 'R',
    archetype: 'HAU_CAN',
    portrait: '/assets/generals/hero_vuong_hoai_nam.jpg',
    accent: '#d6a45a',
    bio: 'Trọng thần Tào Ngụy nổi danh nghiêm minh, giỏi đồn điền tích lương và xây Hợp Phì Tân Thành chặn đứng đại quân Đông Ngô.',
    attributes: { might: 58, intellect: 82, command: 84, charm: 76 },
    unlockSource: 'STAGE',
    unlockStageId: 'C1_S2',
    unlockHint: 'Vượt Ải 1-2 (Điền Trì) hoặc Chiêu Mộ',
    playstyleTag: 'Hậu Cần · Trường Chinh',
    talent: {
      name: 'Túc Lương Bền Binh',
      icon: '🌾',
      summary: 'Bổ sung kho lương mở màn dồi dào & hồi binh ổn định dài hơi.',
      mods: { attackPct: 0.02, defensePct: 0.05, regenPct: 0.09, marchSpeedPct: 0.03, grainBonus: 280 },
    },
    combatTrait: {
      key: 'SUPPLY_FORTIFY',
      name: 'Túc Thảo Cố Thành',
      icon: '🌾',
      counterTag: 'Khắc Đánh Tiêu Hao',
      base: {
        grainUpkeepReducePct: 0.34, // Giảm 34% -> 54% tiêu hao lương khi cầm quân
        minStarveMorale: 0.9, // Dù cạn lương sĩ khí không tụt dưới 90% (thay vì 72%)
        localRegenPct: 0.16, // +16% -> +26% tốc độ tuyển quân tại thành đang trấn giữ
      },
    },
  },
  {
    id: 'hero_diep_linh_nhi',
    name: 'Hoàng Nguyệt Anh',
    courtesyName: 'A Sửu',
    faction: 'Thục',
    title: 'Cơ Quan Nữ Kiệt · Thục',
    rarity: 'R',
    archetype: 'HAU_CAN',
    portrait: '/assets/generals/hero_diep_linh_nhi.jpg',
    accent: '#67e8f9',
    bio: 'Tài nữ Kinh Châu tinh thông thiên văn, cơ quan và binh thư; chế tạo đèn báo hiệu giúp quân sĩ nhìn rõ địa hình xuyên màn đêm không trăng.',
    attributes: { might: 46, intellect: 88, command: 72, charm: 84 },
    unlockSource: 'STAGE',
    unlockStageId: 'C1_S3',
    unlockHint: 'Vượt Ải 1-3 (Kiến Ninh) hoặc Chiêu Mộ',
    playstyleTag: 'Dạ Chiến · Tiếp Ứng',
    talent: {
      name: 'Diệu Thủ Hồi Xuân',
      icon: '🌙',
      summary: 'Đẩy nhanh tốc độ hồi phục binh sĩ và hành quân tiếp ứng xuyên đêm.',
      mods: { attackPct: 0.03, defensePct: 0.03, regenPct: 0.1, marchSpeedPct: 0.07, grainBonus: 110 },
    },
    combatTrait: {
      key: 'NIGHT_VISION',
      name: 'Dạ Hành Minh Đăng',
      icon: '🌙',
      counterTag: 'Khắc Đêm Không Trăng',
      base: {
        ignoreNightRangePenalty: true, // Thành đang trấn giữ miễn 100% giảm tầm bắn cung/pháo ban đêm!
        nightSpeedBonus: 0.2, // +20% -> +32% tốc hành quân ban đêm
        nightAttackBonus: 0.14, // +14% -> +22% công kích ban đêm
      },
    },
  },
  {
    id: 'hero_truong_thiet_thuan',
    name: 'Liêu Hóa',
    courtesyName: 'Nguyên Kiệm',
    faction: 'Thục',
    title: 'Thiết Thuẫn Tiên Phong · Thục',
    rarity: 'R',
    archetype: 'KIEN_THU',
    portrait: '/assets/generals/hero_truong_thiet_thuan.jpg',
    accent: '#60a5fa',
    bio: 'Lão tướng trung liệt suốt ba đời Thục Hán; cứng cỏi bền bỉ, dựng tường thuẫn sắt chắn ải ngăn kỵ binh địch.',
    attributes: { might: 75, intellect: 56, command: 79, charm: 66 },
    unlockSource: 'STAGE',
    unlockStageId: 'C2_S2',
    unlockHint: 'Vượt Ải 2-2 (Lâm Ấp) hoặc Chiêu Mộ',
    playstyleTag: 'Trọng Thuẫn · Phản Kỵ',
    talent: {
      name: 'Thiết Thuẫn Chặn Ải',
      icon: '🛡️',
      summary: 'Tăng mạnh giáp thủ thành & sức trụ giao tranh ở tuyến đầu.',
      mods: { attackPct: 0.02, defensePct: 0.11, regenPct: 0.06, marchSpeedPct: 0, grainBonus: 90 },
    },
    combatTrait: {
      key: 'ANTI_CHARGE',
      name: 'Thiết Bích Phản Kỵ',
      icon: '🛡️',
      counterTag: 'Khắc Xung Kích & Kỵ Binh',
      base: {
        vsChargeBonus: 0.18, // +18% -> +29% công/phản kích trước Xung Kích hoặc quân có Kỵ Binh
        wallDamageReducePct: 0.22, // Giảm 22% -> 35% sát thương phá tường thành phải chịu
      },
    },
  },
  {
    id: 'hero_lang_thong',
    name: 'Lăng Thống',
    courtesyName: 'Công Tích',
    faction: 'Ngô',
    title: 'Khoái Đao Tiên Phong · Ngô',
    rarity: 'R',
    archetype: 'XUNG_KICH',
    portrait: '/assets/generals/hero_lang_thong.jpg',
    accent: '#fb923c',
    bio: 'Thiếu tướng quả cảm đất Giang Đông, thân thủ lanh lẹ, nổi tiếng đánh úp chớp nhoáng kết liễu thành vỡ và thu nạp tàn binh tức thì.',
    attributes: { might: 81, intellect: 62, command: 76, charm: 74 },
    unlockSource: 'STAGE',
    unlockStageId: 'C1_S5',
    unlockHint: 'Vượt Ải 1-5 (Vĩnh Xương) hoặc Chiêu Mộ',
    playstyleTag: 'Đột Kích · Kết Liễu Thành Vỡ',
    talent: {
      name: 'Khoái Đao Trảm Tướng',
      icon: '⚔️',
      summary: 'Tăng tốc đột kích và sức kết liễu thành địch suy yếu nhanh gọn.',
      mods: { attackPct: 0.06, defensePct: 0.02, regenPct: 0.04, marchSpeedPct: 0.09, grainBonus: 50 },
    },
    combatTrait: {
      key: 'SWIFT_FLANK',
      name: 'Khoái Đao Tập Hậu',
      icon: '🗡️',
      counterTag: 'Khắc Thành Vỡ & Truy Kích',
      base: {
        brokenWallBonusPct: 0.22, // +22% -> +35% sát thương kết liễu khi đánh thành tường đã vỡ hoặc quân địch ít hơn
        captureReinforcePct: 0.14, // Chiếm thành hồi ngay +14% -> +22% quân tiếp viện tại chỗ!
      },
    },
  },

  // ==================== BẬC SR · DANH TƯỚNG (4 TƯỚNG CHÍNH SỬ — COST 3, XƯƠNG SỐNG KHẮC CHẾ) ====================
  {
    id: 'hero_ly_thanh_van',
    name: 'Trình Phổ',
    courtesyName: 'Đức Mưu',
    faction: 'Ngô',
    title: 'Đông Ngô Lão Tướng · Ngô',
    rarity: 'SR',
    archetype: 'KIEN_THU',
    portrait: '/assets/generals/hero_ly_thanh_van.jpg',
    accent: '#f5c451',
    bio: 'Khai quốc nguyên lão phò tá ba đời họ Tôn, uy tín lẫy lừng Giang Đông, trầm ổn giữ vững trận tuyến khi lấy ít địch nhiều.',
    attributes: { might: 80, intellect: 76, command: 86, charm: 84 },
    unlockSource: 'STARTER',
    unlockStageId: null,
    unlockHint: 'Tặng sẵn khi khởi tạo quân đội',
    playstyleTag: 'Kiên Thủ · Lấy Ít Địch Nhiều',
    talent: {
      name: 'Vương Đạo Khai Quốc',
      icon: '👑',
      summary: 'Cường hóa đều công thủ toàn quân & giữ vững thế trận bền bỉ.',
      mods: { attackPct: 0.05, defensePct: 0.06, regenPct: 0.07, marchSpeedPct: 0.03, grainBonus: 80 },
    },
    combatTrait: {
      key: 'RALLY_GUARD',
      name: 'Vương Kỳ Trấn Quân',
      icon: '👑',
      counterTag: 'Khắc Lấy Đông Hiếp Yếu',
      base: {
        damageTakenReducePct: 0.12, // Giảm 12% -> 19% sát thương nhận vào
        outnumberedAtkBonus: 0.14, // +14% -> +22% công khi quân số ít hơn đối thủ
      },
    },
  },
  {
    id: 'hero_to_van_khanh',
    name: 'Mã Lương',
    courtesyName: 'Quý Thường',
    faction: 'Thục',
    title: 'Bạch Mi Nho Sĩ · Thục',
    rarity: 'SR',
    archetype: 'HAU_CAN',
    portrait: '/assets/generals/hero_to_van_khanh.jpg',
    accent: '#6ee7b7',
    bio: 'Đứng đầu "Mã thị ngũ thường" nổi danh nhân đức; giỏi vỗ về sĩ khí, cứu chữa thương binh và hóa giải hỏa công tiền tuyến.',
    attributes: { might: 42, intellect: 88, command: 74, charm: 91 },
    unlockSource: 'STAGE',
    unlockStageId: 'C2_S5',
    unlockHint: 'Vượt Ải 2-5 (Tây Vực) hoặc Chiêu Mộ',
    playstyleTag: 'Y Dược · Kháng Hỏa Công',
    talent: {
      name: 'Y Tâm Tế Thế',
      icon: '🌿',
      summary: 'Tăng lớn tốc độ dưỡng binh & phòng ngự kiên cường.',
      mods: { attackPct: 0.02, defensePct: 0.07, regenPct: 0.12, marchSpeedPct: 0.02, grainBonus: 160 },
    },
    combatTrait: {
      key: 'ANTI_FIRE',
      name: 'Thanh Tâm Dập Hỏa',
      icon: '💧',
      counterTag: 'Khắc Hỏa Công & Thiêu Đốt',
      base: {
        fireDamageReducePct: 0.45, // Giảm 45% -> 68% sát thương Hỏa Công, Hỏa Tiễn, Hỏa Thuyền & Hoàng Cái!
        woundedSaveBonus: 0.16, // Cứu thêm +16% -> +25% thương binh sau trận
      },
    },
  },
  {
    id: 'hero_lam_nhu_nguyet',
    name: 'Tôn Thượng Hương',
    courtesyName: 'Cung Yêu Cơ',
    faction: 'Ngô',
    title: 'Kiêu Cơ Đông Ngô · Ngô',
    rarity: 'SR',
    archetype: 'MUU_LUOC',
    portrait: '/assets/generals/hero_lam_nhu_nguyet.jpg',
    accent: '#5eead4',
    bio: 'Em gái Tôn Quyền, hào kiệt hơn cả nam nhi; tinh thông cung tiễn bách phát bách trúng, giỏi bắn tỉa chặn đường tiến quân địch.',
    attributes: { might: 84, intellect: 70, command: 77, charm: 89 },
    unlockSource: 'STAGE',
    unlockStageId: 'C3_S2',
    unlockHint: 'Vượt Ải 3-2 (Kiến Nghiệp) hoặc Chiêu Mộ',
    playstyleTag: 'Xạ Tiễn · Bắn Chặn Đường',
    talent: {
      name: 'Lưu Tinh Xuyên Vân',
      icon: '🏹',
      summary: 'Tăng sát thương tấn công & cường hóa hỏa lực phòng thủ xạ tiễn.',
      mods: { attackPct: 0.08, defensePct: 0.05, regenPct: 0.04, marchSpeedPct: 0.05, grainBonus: 40 },
    },
    combatTrait: {
      key: 'ANTI_MARCH_SNIPE',
      name: 'Truy Phong Tiễn',
      icon: '🎯',
      counterTag: 'Khắc Quân Đẩy Đường',
      base: {
        turretDamageBonusPct: 0.25, // +25% -> +40% sát thương tháp cung/pháo tại thành đang trấn giữ
        midRoadBonusPct: 0.16, // +16% -> +25% công khi đánh chặn giữa đường
      },
    },
  },
  {
    id: 'hero_ma_cuong_long',
    name: 'Mã Đại',
    courtesyName: 'Bá Chiêm',
    faction: 'Thục',
    title: 'Tây Lương Thiết Kỵ · Thục',
    rarity: 'SR',
    archetype: 'XUNG_KICH',
    portrait: '/assets/generals/hero_ma_cuong_long.jpg',
    accent: '#cbd5e1',
    bio: 'Kỵ tướng tinh nhuệ đất Tây Lương theo Bắc phạt nhiều năm, nổi tiếng đột kích thần tốc xuyên mưa tên phá vỡ đội hình cung thủ.',
    attributes: { might: 85, intellect: 65, command: 82, charm: 73 },
    unlockSource: 'GACHA',
    unlockStageId: null,
    unlockHint: 'Chiêu Mộ tại Điểm Tướng Đài',
    playstyleTag: 'Kỵ Binh · Phá Cung & Tháp',
    talent: {
      name: 'Thiết Kỵ Phi Phong',
      icon: '🐎',
      summary: 'Tăng vượt trội tốc độ hành quân & sức đột kích mở giao tranh.',
      mods: { attackPct: 0.07, defensePct: 0.03, regenPct: 0.03, marchSpeedPct: 0.11, grainBonus: 30 },
    },
    combatTrait: {
      key: 'ANTI_ARCHER_RAID',
      name: 'Đột Kích Phá Cung',
      icon: '🐎',
      counterTag: 'Khắc Cung Thủ & Mưa Tên',
      base: {
        vsRangedBonus: 0.18, // +18% -> +29% công trước quân có Cung Thủ hoặc tướng Mưu Lược
        rangedDamageReducePct: 0.28, // Giảm 28% -> 45% sát thương tên/pháo bắn tỉa dọc đường
      },
    },
  },

  // ==================== BẬC SSR · DANH TƯỚNG KHỞI ĐẦU (3 TƯỚNG CHÍNH SỬ — COST 4, TRỤ CỘT CHUYÊN BIỆT) ====================
  {
    id: 'hero_quan_thiet_son',
    name: 'Văn Sú',
    courtesyName: 'Hà Bắc Danh Tướng',
    faction: 'Viên',
    title: 'Hà Bắc Đại Tướng · Viên',
    rarity: 'SSR',
    archetype: 'KIEN_THU',
    portrait: '/assets/generals/hero_quan_thiet_son.jpg',
    accent: '#fb923c',
    bio: 'Song trụ cột Hà Bắc dưới trướng Viên Thiệu; võ dũng phi phàm, uy trấn Bắc Cương, một mình cầm đại đao giữ vững ải lớn.',
    attributes: { might: 92, intellect: 54, command: 83, charm: 71 },
    unlockSource: 'STAGE',
    unlockStageId: 'C4_S3',
    unlockHint: 'Vượt Ải 4-3 (Trần Lưu) hoặc Chiêu Mộ',
    playstyleTag: 'Thiết Giáp · Pháo Đài Thủ',
    talent: {
      name: 'Bất Động Như Sơn',
      icon: '🏯',
      summary: 'Gia cố phòng thủ cực đại & giảm mạnh tổn thất khi thủ thành.',
      mods: { attackPct: 0.05, defensePct: 0.12, regenPct: 0.06, marchSpeedPct: 0, grainBonus: 120 },
    },
    combatTrait: {
      key: 'IRON_BASTION',
      name: 'Huyền Giáp Thủ Ải',
      icon: '🏯',
      counterTag: 'Khắc Công Thành',
      base: {
        garrisonDefBonus: 0.16, // +16% -> +26% phòng thủ nội thành
        wallDamageReducePct: 0.24, // Giảm 24% -> 38% sát thương phá tường
      },
    },
  },
  {
    id: 'hero_tham_mac_vu',
    name: 'Từ Thứ',
    courtesyName: 'Nguyên Trực',
    faction: 'Thục',
    title: 'Kỳ Môn Quân Sư · Hán',
    rarity: 'SSR',
    archetype: 'MUU_LUOC',
    portrait: '/assets/generals/hero_tham_mac_vu.jpg',
    accent: '#a78bfa',
    bio: 'Văn võ song toàn, từng dùng kỳ mưu phá tan Bát Môn Kim Tỏa Trận của Tào Nhân tại Tân Dã, khiến quân địch kinh hồn bạt vía.',
    attributes: { might: 68, intellect: 93, command: 84, charm: 87 },
    unlockSource: 'GACHA',
    unlockStageId: null,
    unlockHint: 'Chiêu Mộ tại Điểm Tướng Đài',
    playstyleTag: 'Mưu Lược · Phá Trận',
    talent: {
      name: 'Khổng Minh Di Kế',
      icon: '🪶',
      summary: 'Cường hóa toàn diện công, thủ, tốc độ và hậu cần toàn quân.',
      mods: { attackPct: 0.07, defensePct: 0.07, regenPct: 0.07, marchSpeedPct: 0.06, grainBonus: 160 },
    },
    combatTrait: {
      key: 'TACTICAL_WEAKEN',
      name: 'Kỳ Môn Phá Trận',
      icon: '🪶',
      counterTag: 'Khắc Đội Hình Giáp Dày',
      base: {
        enemyWeakenPct: 0.13, // Giảm 13% -> 21% công & thủ của đối thủ trực tiếp
        wallPenetrationPct: 0.14, // Xuyên 14% -> 22% giáp thủ thành
      },
    },
  },
  {
    id: 'hero_han_liet_hoa',
    name: 'Hoàng Cái',
    courtesyName: 'Công Phú',
    faction: 'Ngô',
    title: 'Xích Bích Hỏa Tướng · Ngô',
    rarity: 'SSR',
    archetype: 'MUU_LUOC',
    portrait: '/assets/generals/hero_han_liet_hoa.jpg',
    accent: '#f97316',
    bio: 'Lão tướng Đông Ngô quả cảm hiến khổ nhục kế, đích thân dẫn chiến thuyền phóng hỏa thiêu rụi thủy quân địch nơi Xích Bích.',
    attributes: { might: 86, intellect: 78, command: 88, charm: 82 },
    unlockSource: 'STAGE',
    unlockStageId: 'C4_S6',
    unlockHint: 'Vượt Ải 4-6 (Nghiệp Thành) hoặc Chiêu Mộ',
    playstyleTag: 'Hỏa Công · Thiêu Tường',
    talent: {
      name: 'Xích Diễm Phần Thành',
      icon: '☄️',
      summary: 'Dồn sát thương bạo phát cực mạnh kết hợp tốc hành tập kích.',
      mods: { attackPct: 0.11, defensePct: 0.03, regenPct: 0.03, marchSpeedPct: 0.07, grainBonus: 80 },
    },
    combatTrait: {
      key: 'INFERNO_BURST',
      name: 'Xích Diễm Liên Hoàn',
      icon: '🔥',
      counterTag: 'Khắc Kiên Thủ (Sợ Dập Hỏa)',
      base: {
        fireBurstAtkPct: 0.18, // +18% -> +29% sát thương Hỏa Công (bị Mã Lương khắc cứng!)
        fireWallBonusPct: 0.18, // +18% -> +29% đốt tường thành
      },
    },
  },
  {
    id: 'hero_lo_tuc',
    name: 'Lỗ Túc',
    courtesyName: 'Tử Kính',
    faction: 'Ngô',
    title: 'Hào Hiệp Đô Đốc · Ngô',
    rarity: 'SSR',
    archetype: 'HAU_CAN',
    portrait: '/assets/generals/hero_lo_tuc.jpg',
    accent: '#34d399',
    bio: 'Đại Đô Đốc khoan hậu đại cục của Đông Ngô, lừng danh điển tích "chỉ kho lương tặng bạn", hậu cần sung túc bậc nhất thiên hạ.',
    attributes: { might: 54, intellect: 91, command: 85, charm: 94 },
    unlockSource: 'GACHA',
    unlockStageId: null,
    unlockHint: 'Chiêu Mộ tại Điểm Tướng Đài',
    playstyleTag: 'Hậu Cần · Đại Kho Lương',
    talent: {
      name: 'Chỉ Thương Tặng Bạn',
      icon: '🏺',
      summary: 'Mở màn dư dả lương thảo, tăng mạnh hồi binh & giữ vững thế trận dài hơi.',
      mods: { attackPct: 0.04, defensePct: 0.07, regenPct: 0.1, marchSpeedPct: 0.05, grainBonus: 340 },
    },
    combatTrait: {
      key: 'GRAND_GRANARY',
      name: 'Chỉ Thương Tặng Lương',
      icon: '🏺',
      counterTag: 'Khắc Đánh Trường Kỳ',
      base: {
        localGrainYieldBonusPct: 0.35, // +35% -> +56% sản lượng lương tại thành đang trấn giữ!
        carryGrainMult: 1.4, // Đoàn quân mang theo gấp 1.4x lượng lương đường dài
        richGrainAtkBonus: 0.1, // +10% -> +16% công kích toàn đoàn khi kho lương phe ≥ 60%
      },
    },
  },

  // ==================== BẬC UR · KỲ TÀI MÙA KHỞI ĐẦU (3 TƯỚNG CHÍNH SỬ — CHỪA LỮ BỐ/TRIỆU VÂN/TÀO THÁO CHO SAU!) ====================
  {
    id: 'hero_duong_pha_quan',
    name: 'Cao Thuận',
    courtesyName: 'Hãm Trận Đô Đốc',
    faction: 'Hán',
    title: 'Hãm Trận Thống Lĩnh · Hán',
    rarity: 'UR',
    archetype: 'XUNG_KICH',
    portrait: '/assets/generals/hero_duong_pha_quan.jpg',
    accent: '#fb7185',
    bio: 'Thống lĩnh đội quân tinh nhuệ "Hãm Trận Doanh" đánh đâu thắng đó; kỷ luật sắt đá, công thành phá lũy không ai cản nổi.',
    attributes: { might: 90, intellect: 72, command: 95, charm: 79 },
    unlockSource: 'GACHA',
    unlockStageId: null,
    unlockHint: 'Chiêu Mộ Tuyệt Thế (Bảo hiểm 35 lượt)',
    playstyleTag: 'UR · Hãm Trận Công Thành',
    talent: {
      name: 'Phá Thành Chấn Thiên',
      icon: '🔥',
      summary: 'Thiên phú Tuyệt Thế: sức công kích phá thành áp đảo & trụ tuyến vững.',
      mods: { attackPct: 0.12, defensePct: 0.06, regenPct: 0.05, marchSpeedPct: 0.04, grainBonus: 120 },
    },
    combatTrait: {
      key: 'SIEGE_BREAKER',
      name: 'Chùy Phá Thiên Quan',
      icon: '🔨',
      counterTag: 'Phá Tường (Ngại Kiên Thủ)',
      base: {
        siegeWallBonusPct: 0.26, // +26% -> +42% sát thương phá tường thành
        wallPenetrationPct: 0.14, // Xuyên 14% -> 22% phòng thủ thành trì
      },
    },
  },
  {
    id: 'hero_trieu_phong',
    name: 'Thái Sử Từ',
    courtesyName: 'Tử Nghĩa',
    faction: 'Ngô',
    title: 'Bắc Hải Kiêu Tướng · Ngô',
    rarity: 'UR',
    archetype: 'XUNG_KICH',
    portrait: '/assets/generals/hero_trieu_phong.jpg',
    accent: '#38bdf8',
    bio: 'Nghĩa khí ngất trời, từng đơn thương phá vây Bắc Hải cứu Khổng Dung và giao đấu bất phân thắng bại với Tiểu Bá Vương Tôn Sách.',
    attributes: { might: 94, intellect: 74, command: 89, charm: 86 },
    unlockSource: 'GACHA',
    unlockStageId: null,
    unlockHint: 'Chiêu Mộ Tuyệt Thế (Bảo hiểm 35 lượt)',
    playstyleTag: 'UR · Đơn Kỵ Tốc Chiến',
    talent: {
      name: 'Long Đảm Xung Trận',
      icon: '⚡',
      summary: 'Thiên phú Tuyệt Thế: tốc độ xung phong thần tốc & sát thương sắc bén.',
      mods: { attackPct: 0.11, defensePct: 0.05, regenPct: 0.04, marchSpeedPct: 0.11, grainBonus: 60 },
    },
    combatTrait: {
      key: 'DRAGON_CHARGE',
      name: 'Long Đảm Đột Trận',
      icon: '⚡',
      counterTag: 'Tốc Chiến (Ngại Trọng Thuẫn)',
      base: {
        chargeClashBonusPct: 0.18, // +18% -> +29% sát thương chạm trán / xung phong
        rangedDamageReducePct: 0.2, // Giảm 20% -> 32% sát thương tên/pháo dọc đường
      },
    },
  },
  {
    id: 'hero_luc_truong_sinh',
    name: 'Giả Hủ',
    courtesyName: 'Văn Hòa',
    faction: 'Ngụy',
    title: 'Bát Trận Độc Sĩ · Ngụy',
    rarity: 'UR',
    archetype: 'MUU_LUOC',
    portrait: '/assets/generals/hero_luc_truong_sinh.jpg',
    accent: '#c084fc',
    bio: 'Mưu sĩ thâm trầm bậc nhất thời loạn thế, tính kế chưa từng sai một nước, xoay chuyển càn khôn lấy ít thắng nhiều.',
    attributes: { might: 52, intellect: 96, command: 90, charm: 74 },
    unlockSource: 'STAGE',
    unlockStageId: 'C5_S6',
    unlockHint: 'Vượt Ải Chung Kết 5-6 (Lạc Dương) hoặc Chiêu Mộ UR',
    playstyleTag: 'UR · Quỷ Mưu Trường Kỳ',
    talent: {
      name: 'Bát Quái Định Giang Sơn',
      icon: '☯️',
      summary: 'Thiên phú Tuyệt Thế: phòng thủ bền bỉ, hồi binh nhanh & kho lương dồi dào.',
      mods: { attackPct: 0.07, defensePct: 0.09, regenPct: 0.1, marchSpeedPct: 0.04, grainBonus: 220 },
    },
    combatTrait: {
      key: 'EIGHT_TRIGRAMS',
      name: 'Bát Quái Hồi Sinh',
      icon: '☯️',
      counterTag: 'Khắc Kiên Thủ (Ngại Xung Kích)',
      base: {
        enemyWeakenPct: 0.11, // Giảm 11% -> 18% công địch đối đầu
        woundedSaveBonus: 0.15, // Cứu thêm +15% -> +24% thương binh
      },
    },
  },
  {
    id: 'hero_tao_nhan',
    name: 'Tào Nhân',
    courtesyName: 'Tử Hiếu',
    faction: 'Ngụy',
    title: 'Phàn Thành Thống Soái · Ngụy',
    rarity: 'UR',
    archetype: 'KIEN_THU',
    portrait: '/assets/generals/hero_tao_nhan.jpg',
    accent: '#38bdf8',
    bio: 'Đệ nhất danh tướng thủ thành nhà Tào Ngụy, từng trấn giữ Nam Quận trước Chu Du và tử thủ Phàn Thành giữa biển nước không hề nao núng.',
    attributes: { might: 88, intellect: 75, command: 96, charm: 83 },
    unlockSource: 'GACHA',
    unlockStageId: null,
    unlockHint: 'Chiêu Mộ Tuyệt Thế (Bảo hiểm 35 lượt)',
    playstyleTag: 'UR · Đệ Nhất Thủ Thành',
    talent: {
      name: 'Bát Môn Kim Tỏa',
      icon: '🏰',
      summary: 'Thiên phú Tuyệt Thế: phòng thủ thành trì kiên cố tuyệt đối & phản chấn uy mãnh.',
      mods: { attackPct: 0.07, defensePct: 0.13, regenPct: 0.08, marchSpeedPct: 0.02, grainBonus: 160 },
    },
    combatTrait: {
      key: 'BASTION_COUNTER',
      name: 'Phàn Thành Bát Môn',
      icon: '🏰',
      counterTag: 'Đệ Nhất Thủ Thành (Ngại Mưu Lược)',
      base: {
        wallRegenBonusPct: 0.3, // +30% -> +48% tốc độ tự sửa tường thành khi trấn giữ!
        intactWallCounterBonus: 0.24, // +24% -> +38% phòng thủ phản chấn khi tường thành còn HP
        generalDmgReducePct: 0.22, // Giảm 22% -> 35% sát thương máu HP tướng thủ nhận vào!
      },
    },
  },
]);

/**
 * 2 TƯỚNG TẬP SỰ MIỄN PHÍ CHO NGƯỜI MỚI (KHÔNG VÀO GACHA, KHÔNG TỬ TRẬN VĨNH VIỄN):
 * - Mở sẵn ở 2 ô Tạm Quyền (TIEN_PHONG & HAU_UNG) ngay cả khi chưa vượt ải Chiến Dịch!
 * - Người chơi có thể dùng luôn Tướng Tập Sự hoặc Bổ Nhiệm Tạm Quyền bất kỳ Danh Tướng nào vừa chiêu mộ được!
 */
export const PROVISIONAL_ROLES = Object.freeze(['TIEN_PHONG', 'HAU_UNG']);

export const APPRENTICE_HEROES = Object.freeze([
  {
    id: 'apprentice_hieu_uy',
    name: 'Hiệu Úy Tập Sự',
    courtesyName: 'Tân Binh Tiền Phong',
    faction: 'Hán',
    title: 'Tướng Tập Sự · Xung Kích',
    rarity: 'N',
    isApprentice: true,
    archetype: 'XUNG_KICH',
    portrait: '/assets/generals/apprentice_hieu_uy.jpg',
    accent: '#fb923c',
    bio: 'Tướng trẻ xuất thân từ quân doanh tập sự, xung phong mở đường; không tử trận vĩnh viễn và có thể thay bằng danh tướng chiêu mộ bất cứ lúc nào.',
    attributes: { might: 62, intellect: 50, command: 58, charm: 52 },
    unlockSource: 'STARTER',
    unlockStageId: null,
    unlockHint: 'Tự động đi theo ở ô Tập Sự Tiền Phong',
    playstyleTag: 'Tập Sự · Miễn Phí Ra Trận',
    talent: {
      name: 'Tiên Phong Nhập Môn',
      icon: '🔰',
      summary: 'Tăng nhẹ tốc độ hành quân & đánh chặn giữa đường cho đội hình khởi đầu.',
      mods: { attackPct: 0.02, defensePct: 0.01, regenPct: 0.02, marchSpeedPct: 0.04, grainBonus: 40 },
    },
    combatTrait: {
      key: 'APPRENTICE_CHARGE',
      name: 'Tập Kích Sơ Khởi',
      icon: '🔰',
      counterTag: 'Tập Sự · Không Chết Vĩnh Viễn',
      base: {
        midRoadBonusPct: 0.08,
        nightSpeedBonus: 0,
        apprenticeSpeedBonus: 0.08,
      },
    },
  },
  {
    id: 'apprentice_do_ba',
    name: 'Đô Bá Tập Sự',
    courtesyName: 'Tân Binh Trấn Ải',
    faction: 'Hán',
    title: 'Tướng Tập Sự · Kiên Thủ',
    rarity: 'N',
    isApprentice: true,
    archetype: 'KIEN_THU',
    portrait: '/assets/generals/apprentice_do_ba.jpg',
    accent: '#38bdf8',
    bio: 'Đội trưởng bộ binh trấn giữ hậu phương, chắc chắn kỷ luật; không tử trận vĩnh viễn và sẵn sàng nhường chức khi bạn chiêu mộ được danh tướng mới.',
    attributes: { might: 58, intellect: 54, command: 62, charm: 55 },
    unlockSource: 'STARTER',
    unlockStageId: null,
    unlockHint: 'Tự động đi theo ở ô Tập Sự Hậu Ứng',
    playstyleTag: 'Tập Sự · Miễn Phí Thủ Thành',
    talent: {
      name: 'Trấn Ải Nhập Môn',
      icon: '🔰',
      summary: 'Gia cố nhẹ phòng thủ thành trì & tường thành cho quân đội tân thủ.',
      mods: { attackPct: 0.01, defensePct: 0.03, regenPct: 0.03, marchSpeedPct: 0, grainBonus: 60 },
    },
    combatTrait: {
      key: 'APPRENTICE_SHIELD',
      name: 'Trấn Giữ Sơ Khởi',
      icon: '🔰',
      counterTag: 'Tập Sự · Không Chết Vĩnh Viễn',
      base: {
        garrisonDefBonus: 0.08,
        wallDamageReducePct: 0.1,
      },
    },
  },
]);

export const DEFAULT_APPRENTICE_BY_ROLE = Object.freeze({
  TIEN_PHONG: 'apprentice_hieu_uy',
  HAU_UNG: 'apprentice_do_ba',
});

export const GENERAL_HERO_BY_ID = Object.freeze(
  Object.fromEntries(GENERAL_HERO_ROSTER.map((h) => [h.id, h])),
);

export const APPRENTICE_HERO_BY_ID = Object.freeze(
  Object.fromEntries(APPRENTICE_HEROES.map((h) => [h.id, h])),
);

export const ALL_PLAYABLE_HERO_BY_ID = Object.freeze({
  ...GENERAL_HERO_BY_ID,
  ...APPRENTICE_HERO_BY_ID,
});

export function isApprenticeHero(heroOrId) {
  const id = typeof heroOrId === 'string' ? heroOrId : heroOrId?.id || heroOrId?.heroId;
  return Boolean(id && APPRENTICE_HERO_BY_ID[id]);
}

export function isRoleProvisional(role) {
  return PROVISIONAL_ROLES.includes(String(role || ''));
}

export const DEFAULT_HERO_BY_ROLE = Object.freeze({
  CHU_CONG: 'hero_ly_thanh_van',
  TIEN_PHONG: 'hero_trieu_phong',
  TUONG_TIEN_PHONG: 'hero_trieu_phong',
  PHO_TUONG_1: 'hero_quan_thiet_son',
  PHO_TUONG_2: 'hero_to_van_khanh',
  HAU_UNG: 'hero_vuong_hoai_nam',
  HAU_CAN: 'hero_vuong_hoai_nam',
  DAI_TUONG: 'hero_duong_pha_quan',
});

export function getHeroById(heroId, fallbackRole = 'CHU_CONG', allowApprenticeFallback = false) {
  if (heroId && ALL_PLAYABLE_HERO_BY_ID[heroId]) return ALL_PLAYABLE_HERO_BY_ID[heroId];
  if (allowApprenticeFallback && DEFAULT_APPRENTICE_BY_ROLE[fallbackRole]) {
    return APPRENTICE_HERO_BY_ID[DEFAULT_APPRENTICE_BY_ROLE[fallbackRole]];
  }
  const defId = DEFAULT_HERO_BY_ROLE[fallbackRole] || GENERAL_HERO_ROSTER[0].id;
  return ALL_PLAYABLE_HERO_BY_ID[defId] || GENERAL_HERO_ROSTER[0];
}

export function getHeroArchetype(heroOrId) {
  const hero = typeof heroOrId === 'string' ? ALL_PLAYABLE_HERO_BY_ID[heroOrId] : heroOrId;
  const code = hero?.archetype || 'KIEN_THU';
  return HERO_ARCHETYPES[code] || HERO_ARCHETYPES.KIEN_THU;
}

export function getHeroCommandCost(heroOrId) {
  const hero = typeof heroOrId === 'string' ? ALL_PLAYABLE_HERO_BY_ID[heroOrId] : heroOrId;
  return HERO_RARITY_META[hero?.rarity]?.commandCost || 3;
}

/**
 * Lấy giá trị Nội Tại Khắc Chế thực chiến đã nhân theo cấp Sao (1★=1.0x -> 5★=1.6x)
 * cùng dòng mô tả khớp 100% số liệu chạy trong conquestEngine.
 */
export function getHeroCombatTraitValues(heroId, stars = 1) {
  const hero = ALL_PLAYABLE_HERO_BY_ID[heroId] || GENERAL_HERO_ROSTER[0];
  const st = Math.max(1, Math.min(5, Number(stars || 1)));
  const scale = hero.isApprentice ? 1.0 : (STAR_UPGRADE_RULES.costs[st]?.traitScale || 1.0);
  const tr = hero.combatTrait || { key: 'NONE', name: '', icon: '⚔️', counterTag: '', base: {} };
  const b = tr.base || {};
  const pct = (v, cap = 0.72) => Math.min(cap, Number(((v || 0) * scale).toFixed(3)));
  const vals = {
    grainUpkeepReducePct: pct(b.grainUpkeepReducePct, 0.56),
    minStarveMorale: b.minStarveMorale ? Math.min(0.96, Number((b.minStarveMorale + (st - 1) * 0.015).toFixed(3))) : 0,
    localRegenPct: pct(b.localRegenPct, 0.3),
    ignoreNightRangePenalty: Boolean(b.ignoreNightRangePenalty),
    nightSpeedBonus: pct(b.nightSpeedBonus, 0.35),
    nightAttackBonus: pct(b.nightAttackBonus, 0.26),
    vsChargeBonus: pct(b.vsChargeBonus, 0.34),
    wallDamageReducePct: pct(b.wallDamageReducePct, 0.42),
    damageTakenReducePct: pct(b.damageTakenReducePct, 0.24),
    outnumberedAtkBonus: pct(b.outnumberedAtkBonus, 0.26),
    fireDamageReducePct: pct(b.fireDamageReducePct, 0.72),
    woundedSaveBonus: pct(b.woundedSaveBonus, 0.28),
    turretDamageBonusPct: pct(b.turretDamageBonusPct, 0.45),
    midRoadBonusPct: pct(b.midRoadBonusPct, 0.28),
    vsRangedBonus: pct(b.vsRangedBonus, 0.34),
    rangedDamageReducePct: pct(b.rangedDamageReducePct, 0.48),
    garrisonDefBonus: pct(b.garrisonDefBonus, 0.3),
    enemyWeakenPct: pct(b.enemyWeakenPct, 0.24),
    wallPenetrationPct: pct(b.wallPenetrationPct, 0.26),
    fireBurstAtkPct: pct(b.fireBurstAtkPct, 0.32),
    fireWallBonusPct: pct(b.fireWallBonusPct, 0.32),
    siegeWallBonusPct: pct(b.siegeWallBonusPct, 0.45),
    chargeClashBonusPct: pct(b.chargeClashBonusPct, 0.32),
    brokenWallBonusPct: pct(b.brokenWallBonusPct, 0.4),
    captureReinforcePct: pct(b.captureReinforcePct, 0.25),
    localGrainYieldBonusPct: pct(b.localGrainYieldBonusPct, 0.6),
    carryGrainMult: b.carryGrainMult ? Number(b.carryGrainMult) : 1,
    richGrainAtkBonus: pct(b.richGrainAtkBonus, 0.18),
    wallRegenBonusPct: pct(b.wallRegenBonusPct, 0.55),
    intactWallCounterBonus: pct(b.intactWallCounterBonus, 0.42),
    generalDmgReducePct: pct(b.generalDmgReducePct, 0.38),
    apprenticeSpeedBonus: Number(b.apprenticeSpeedBonus || 0),
  };

  let description = '';
  const p = (x) => `${Math.round(x * 100)}%`;
  switch (tr.key) {
    case 'SUPPLY_FORTIFY':
      description = `Giảm ${p(vals.grainUpkeepReducePct)} tiêu hao lương hành quân, giữ sĩ khí tối thiểu ${p(vals.minStarveMorale)} khi cạn lương & +${p(vals.localRegenPct)} tuyển quân tại thành trấn giữ.`;
      break;
    case 'NIGHT_VISION':
      description = `Thành trấn giữ miễn 100% phạt giảm tầm cung/pháo ban đêm; cầm quân ban đêm +${p(vals.nightSpeedBonus)} tốc & +${p(vals.nightAttackBonus)} công.`;
      break;
    case 'ANTI_CHARGE':
      description = `Gây thêm +${p(vals.vsChargeBonus)} sát thương trước tướng Xung Kích hoặc Kỵ Binh & giảm ${p(vals.wallDamageReducePct)} sát thương phá tường.`;
      break;
    case 'SWIFT_FLANK':
      description = `Gây thêm +${p(vals.brokenWallBonusPct)} sát thương kết liễu khi đánh thành tường đã vỡ (hoặc địch ít lính hơn) & chiếm thành hồi ngay +${p(vals.captureReinforcePct)} quân tiếp viện!`;
      break;
    case 'RALLY_GUARD':
      description = `Giảm ${p(vals.damageTakenReducePct)} sát thương nhận vào; khi quân số ít hơn địch nhận thêm +${p(vals.outnumberedAtkBonus)} công kích.`;
      break;
    case 'ANTI_FIRE':
      description = `Giảm ${p(vals.fireDamageReducePct)} sát thương Hỏa Công / Hỏa Tiễn / Hỏa Thuyền & cứu thêm +${p(vals.woundedSaveBonus)} thương binh.`;
      break;
    case 'ANTI_MARCH_SNIPE':
      description = `Tăng +${p(vals.turretDamageBonusPct)} sát thương tháp cung/pháo thành trấn giữ & +${p(vals.midRoadBonusPct)} công khi đánh chặn giữa đường.`;
      break;
    case 'ANTI_ARCHER_RAID':
      description = `Gây thêm +${p(vals.vsRangedBonus)} sát thương trước tướng Mưu Lược / Cung Thủ & giảm ${p(vals.rangedDamageReducePct)} sát thương cung/pháo dọc đường.`;
      break;
    case 'IRON_BASTION':
      description = `Tăng +${p(vals.garrisonDefBonus)} phòng thủ nội thành & giảm ${p(vals.wallDamageReducePct)} sát thương phá tường thành.`;
      break;
    case 'TACTICAL_WEAKEN':
      description = `Giảm ${p(vals.enemyWeakenPct)} công/thủ của quân địch đối đầu & xuyên ${p(vals.wallPenetrationPct)} giáp phòng thủ thành trì.`;
      break;
    case 'INFERNO_BURST':
      description = `Kích hoạt Hỏa Công gây thêm +${p(vals.fireBurstAtkPct)} sát thương & +${p(vals.fireWallBonusPct)} đốt tường (bị giảm mạnh trước Mã Lương).`;
      break;
    case 'GRAND_GRANARY':
      description = `Tăng +${p(vals.localGrainYieldBonusPct)} sản lượng lương tại thành trấn giữ, mang gấp ${vals.carryGrainMult.toFixed(1)}× lương đường dài & +${p(vals.richGrainAtkBonus)} công khi kho lương phe ≥ 60%.`;
      break;
    case 'SIEGE_BREAKER':
      description = `Tăng +${p(vals.siegeWallBonusPct)} sát thương phá tường thành & xuyên ${p(vals.wallPenetrationPct)} giáp phòng thủ thành trì.`;
      break;
    case 'DRAGON_CHARGE':
      description = `Tăng +${p(vals.chargeClashBonusPct)} sát thương xung kích khi giao chiến & giảm ${p(vals.rangedDamageReducePct)} sát thương cung/pháo dọc đường.`;
      break;
    case 'EIGHT_TRIGRAMS':
      description = `Giảm ${p(vals.enemyWeakenPct)} công địch đối đầu & cứu thêm +${p(vals.woundedSaveBonus)} thương binh sau giao tranh.`;
      break;
    case 'BASTION_COUNTER':
      description = `Tăng +${p(vals.wallRegenBonusPct)} tốc độ sửa tường thành, +${p(vals.intactWallCounterBonus)} phòng thủ phản chấn khi tường còn nguyên & giảm ${p(vals.generalDmgReducePct)} sát thương máu tướng.`;
      break;
    case 'APPRENTICE_CHARGE':
      description = `Tướng Tập Sự miễn phí: +${p(vals.apprenticeSpeedBonus)} tốc hành quân, +${p(vals.midRoadBonusPct)} công đánh chặn & không bao giờ tử trận vĩnh viễn ngoài Quân Doanh.`;
      break;
    case 'APPRENTICE_SHIELD':
      description = `Tướng Tập Sự miễn phí: +${p(vals.garrisonDefBonus)} thủ thành, giảm ${p(vals.wallDamageReducePct)} sát thương tường & không bao giờ tử trận vĩnh viễn ngoài Quân Doanh.`;
      break;
    default:
      description = hero.talent?.summary || '';
  }

  return {
    key: tr.key,
    name: tr.name,
    icon: tr.icon,
    counterTag: tr.counterTag,
    scale,
    values: vals,
    description,
  };
}

export function resolveHeroDisplayName(customName, hero) {
  const clean = String(customName || '').trim();
  if (!clean || LEGACY_HERO_NAMES.has(clean)) {
    return hero?.name || clean || 'Danh Tướng';
  }
  return clean;
}

/**
 * Tính 4 chỉ số Tứ Diện (Võ Lực · Trí Lực · Chỉ Huy · Mị Lực, thang 1–100)
 * đồng bộ từ chỉ số nền Chính Sử + cộng thêm nhẹ từ Sao (1★-5★) & 3 Món Trang Bị (1-10).
 */
export function computeHeroFourAttributes(heroId, ownedData = null) {
  const hero = ALL_PLAYABLE_HERO_BY_ID[heroId] || GENERAL_HERO_ROSTER[0];
  const base = hero.attributes || { might: 70, intellect: 70, command: 70, charm: 70 };
  const stars = ownedData && !hero.isApprentice ? Math.max(1, Math.min(5, Number(ownedData.stars || 1))) : 1;
  const weaponLv = ownedData && !hero.isApprentice ? Math.max(1, Math.min(10, Number(ownedData.weaponLv || 1))) : 1;
  const armorLv = ownedData && !hero.isApprentice ? Math.max(1, Math.min(10, Number(ownedData.armorLv || 1))) : 1;
  const relicLv = ownedData && !hero.isApprentice ? Math.max(1, Math.min(10, Number(ownedData.relicLv || 1))) : 1;

  const starAdd = (stars - 1) * 1;
  const bonus = {
    might: starAdd + Math.floor((weaponLv - 1) * 0.7),
    intellect: starAdd + Math.floor((relicLv - 1) * 0.65),
    command: starAdd + Math.floor((armorLv - 1) * 0.7),
    charm: starAdd + Math.floor((relicLv - 1) * 0.5),
  };

  const clampMin = (n) => Math.max(1, Math.round(n));
  const total = {
    might: clampMin(base.might + bonus.might),
    intellect: clampMin(base.intellect + bonus.intellect),
    command: clampMin(base.command + bonus.command),
    charm: clampMin(base.charm + bonus.charm),
  };
  const over = {
    might: Math.max(0, total.might - 100),
    intellect: Math.max(0, total.intellect - 100),
    command: Math.max(0, total.command - 100),
    charm: Math.max(0, total.charm - 100),
  };
  const overTotal = over.might + over.intellect + over.command + over.charm;
  const avg = Math.round((total.might + total.intellect + total.command + total.charm) / 4);

  // Tự phân loại thiên hướng tứ diện hợp logic Tam Quốc
  let profileLabel = 'Tướng Toàn Tài';
  const spread = Math.max(base.might, base.intellect, base.command, base.charm) - Math.min(base.might, base.intellect, base.command, base.charm);
  if (overTotal > 0) {
    profileLabel = `Phá Cực +${overTotal}`;
  } else if (spread <= 14) {
    profileLabel = 'Văn Võ Toàn Tài';
  } else if (base.might >= 85 && base.intellect <= 66) {
    profileLabel = 'Mãnh Tướng Sa Trường';
  } else if (base.intellect >= 86 && base.might <= 60) {
    profileLabel = 'Mưu Sĩ / Hiền Tài';
  } else if (base.command >= 86 && base.might >= 82) {
    profileLabel = 'Thống Soái Xung Trận';
  } else if (base.charm >= 85 && base.intellect >= 80) {
    profileLabel = 'Nho Tướng An Bang';
  } else if (base.might >= 82) {
    profileLabel = 'Kiêu Tướng Tiên Phong';
  } else if (base.command >= 80) {
    profileLabel = 'Đô Đốc Trấn Ải';
  }

  return { base, bonus, total, over, overTotal, avg, profileLabel };
}

/**
 * Tính tổng chỉ số cộng thêm & buff thiên phú của 1 võ tướng dựa trên Sao (1-5★) và 3 Trang Bị (1-10).
 */
export function computeHeroPowerBonuses(heroId, ownedData = null) {
  const hero = ALL_PLAYABLE_HERO_BY_ID[heroId] || GENERAL_HERO_ROSTER[0];
  const stars = hero.isApprentice ? 1 : Math.max(1, Math.min(5, Number(ownedData?.stars || 1)));
  const weaponLv = hero.isApprentice ? 1 : Math.max(1, Math.min(10, Number(ownedData?.weaponLv || 1)));
  const armorLv = hero.isApprentice ? 1 : Math.max(1, Math.min(10, Number(ownedData?.armorLv || 1)));
  const relicLv = hero.isApprentice ? 1 : Math.max(1, Math.min(10, Number(ownedData?.relicLv || 1)));

  const starRule = STAR_UPGRADE_RULES.costs[stars] || STAR_UPGRADE_RULES.costs[1];
  const tMult = starRule.talentMult || 1;
  const baseMods = hero.talent?.mods || {};
  const traitInfo = getHeroCombatTraitValues(hero.id, stars);
  const fourAttr = computeHeroFourAttributes(hero.id, ownedData);

  return {
    stars,
    statPct: starRule.statPct || 0,
    talentMult: tMult,
    commandCost: getHeroCommandCost(hero),
    archetype: getHeroArchetype(hero),
    trait: traitInfo,
    fourAttr,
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
 * Quy đổi trực tiếp 4 chỉ số (Công / Thủ / Tốc / Lãnh Đạo) của từng vị tướng
 * (đã gồm Cấp Chức Vụ + Đột Phá Sao + 3 Món Trang Bị) thành sức mạnh THỰC CHIẾN khi tướng đó cầm quân/thủ thành.
 */
export function computeGeneralBattleStats(general) {
  if (!general) {
    return {
      directAtkBonus: 0,
      directDefBonus: 0,
      directSpdBonus: 0,
      maxHpBonus: 0,
      woundedSaveBonus: 0,
    };
  }
  const atk = Number(general.attack || 65);
  const def = Number(general.defense || 65);
  const spd = Number(general.speed || 65);
  const lead = Number(general.leadership || 70);
  // Đồng bộ toàn bộ Tứ Diện (gồm cả điểm Phá Cực > 100 từ Sao & 3 Trang Bị) vào sức chiến đấu thật!
  const hero = general.heroId ? ALL_PLAYABLE_HERO_BY_ID[general.heroId] : null;
  const four = hero ? computeHeroFourAttributes(hero.id, general) : null;
  const attr = four?.total || null;
  const over = four?.over || { might: 0, intellect: 0, command: 0, charm: 0 };
  const mightShift = attr ? (Math.min(100, attr.might) - 75) * 0.0012 + over.might * 0.006 : 0;
  const commandShift = attr ? (Math.min(100, attr.command) - 78) * 0.0012 + over.command * 0.006 : 0;
  const intellectShift = attr ? (Math.min(100, attr.intellect) - 75) * 0.001 + over.intellect * 0.005 : 0;
  const charmShift = attr ? (Math.min(100, attr.charm) - 75) * 0.001 + over.charm * 0.005 : 0;
  return {
    directAtkBonus: Math.max(-0.04, Math.min(0.4, Number(((atk - 65) * 0.0026 + mightShift + over.intellect * 0.004).toFixed(4)))),
    directDefBonus: Math.max(-0.04, Math.min(0.4, Number(((def - 65) * 0.0026 + commandShift).toFixed(4)))),
    directSpdBonus: Math.max(-0.04, Math.min(0.32, Number(((spd - 65) * 0.0022 + intellectShift * 0.7).toFixed(4)))),
    maxHpBonus: Math.max(0, Math.min(180, Math.round((lead - 70) * 1.15 + (attr ? (Math.min(100, attr.command) - 70) * 0.6 : 0) + over.command * 4))),
    woundedSaveBonus: Math.max(0, Math.min(0.22, Number(((lead - 70) * 0.0012 + Math.max(0, charmShift)).toFixed(4)))),
  };
}

/**
 * Kiểm tra tương khắc vòng tròn giữa 2 hệ tướng:
 * Trả về +1 (A khắc B), -1 (A bị B khắc), 0 (hòa hệ / có Hậu Cần).
 */
export function getArchetypeRelation(archA, archB) {
  const a = HERO_ARCHETYPES[archA];
  const b = HERO_ARCHETYPES[archB];
  if (!a || !b) return 0;
  if (a.counters && a.counters === b.code) return 1;
  if (b.counters && b.counters === a.code) return -1;
  return 0;
}

/**
 * Đánh giá hiệu ứng của võ tướng cầm quân trên đường hành quân (tốc độ, công ban đêm, giảm sát thương tên/pháo, dập hỏa, tiết kiệm lương).
 */
export function evaluateConvoyHeroModifiers(convoyGeneral, { isNight = false } = {}) {
  const stats = computeGeneralBattleStats(convoyGeneral);
  let speedBonus = stats.directSpdBonus;
  let attackBonus = stats.directAtkBonus;
  let rangedMitMult = 1;
  let fireDamageTakenMult = 1;
  let grainUpkeepMult = 1;
  let carryGrainMult = 1;
  let minStarveMorale = 0.72;
  let nightBoostActive = false;

  if (convoyGeneral?.heroId && ALL_PLAYABLE_HERO_BY_ID[convoyGeneral.heroId]) {
    const tr = getHeroCombatTraitValues(convoyGeneral.heroId, convoyGeneral.stars || 1);
    const v = tr.values;
    if (v.apprenticeSpeedBonus > 0) {
      speedBonus += v.apprenticeSpeedBonus;
    }
    if (isNight && v.nightSpeedBonus > 0) {
      speedBonus += v.nightSpeedBonus;
      attackBonus += v.nightAttackBonus;
      nightBoostActive = true;
    }
    if (v.rangedDamageReducePct > 0) {
      rangedMitMult = Math.max(0.45, 1 - v.rangedDamageReducePct);
    }
    if (v.fireDamageReducePct > 0) {
      fireDamageTakenMult = Math.max(0.28, 1 - v.fireDamageReducePct);
    }
    if (v.grainUpkeepReducePct > 0) {
      grainUpkeepMult = Math.max(0.42, 1 - v.grainUpkeepReducePct);
    }
    if (v.carryGrainMult > 1) {
      carryGrainMult = v.carryGrainMult;
    }
    if (v.minStarveMorale > minStarveMorale) {
      minStarveMorale = v.minStarveMorale;
    }
  }

  return {
    speedBonus,
    attackBonus,
    rangedMitMult,
    fireDamageTakenMult,
    grainUpkeepMult,
    carryGrainMult,
    minStarveMorale,
    nightBoostActive,
  };
}

/**
 * Đánh giá aura thực chiến của các võ tướng đang trấn giữ trong 1 thành trì (tháp bắn ban đêm, tăng sát thương tháp, dập hỏa, tuyển quân, sản lượng lương, sửa tường).
 */
export function evaluateStationedHeroAura(stationedGenerals = [], { isNight = false } = {}) {
  let ignoresNightPenalty = false;
  let turretDamageMult = 1;
  let fireDamageTakenMult = 1;
  let localRegenBonusPct = 0;
  let localGrainYieldBonusPct = 0;
  let wallRegenBonusPct = 0;

  for (const g of stationedGenerals || []) {
    if (!g?.heroId || !ALL_PLAYABLE_HERO_BY_ID[g.heroId]) continue;
    const tr = getHeroCombatTraitValues(g.heroId, g.stars || 1);
    const v = tr.values;
    if (v.ignoreNightRangePenalty) ignoresNightPenalty = true;
    if (v.turretDamageBonusPct > 0) turretDamageMult += v.turretDamageBonusPct;
    if (v.fireDamageReducePct > 0) fireDamageTakenMult = Math.min(fireDamageTakenMult, Math.max(0.28, 1 - v.fireDamageReducePct));
    if (v.localRegenPct > 0) localRegenBonusPct += v.localRegenPct;
    if (v.localGrainYieldBonusPct > 0) localGrainYieldBonusPct += v.localGrainYieldBonusPct;
    if (v.wallRegenBonusPct > 0) wallRegenBonusPct += v.wallRegenBonusPct;
  }

  return {
    ignoresNightPenalty: Boolean(ignoresNightPenalty && isNight),
    hasNightVision: ignoresNightPenalty,
    turretDamageMult: Math.min(1.75, turretDamageMult),
    fireDamageTakenMult,
    localRegenBonusPct: Math.min(0.45, localRegenBonusPct),
    localGrainYieldBonusPct: Math.min(0.8, localGrainYieldBonusPct),
    wallRegenBonusPct: Math.min(0.7, wallRegenBonusPct),
  };
}

/**
 * HÀM CỐT LÕI KHẮC CHẾ VÕ TƯỚNG THỰC CHIẾN — dùng chung cho:
 * 1) resolveMidRoadClash (chạm trán giữa đường)
 * 2) resolveConquestArrival (công thành / thủ thành)
 * 3) DeployModal.vue (dự báo khắc chế trực tiếp trước khi xuất quân)
 */
export function evaluateHeroMatchup({
  attGeneral = null,
  defGenerals = [],
  attUnits = null,
  defUnits = null,
  attTroops = 0,
  defTroops = 0,
  targetWallHp = 0,
  attGrainRatio = 0.5,
  isNight = false,
  isMidRoad = false,
  isSiege = false,
} = {}) {
  const attHero = attGeneral?.heroId ? ALL_PLAYABLE_HERO_BY_ID[attGeneral.heroId] : null;
  const defList = (Array.isArray(defGenerals) ? defGenerals : [defGenerals]).filter((g) => g && g.heroId && ALL_PLAYABLE_HERO_BY_ID[g.heroId]);

  const attStats = computeGeneralBattleStats(attGeneral);
  let defDirectDefBonus = 0;
  let defWoundedStatBonus = 0;
  for (const dg of defList) {
    const ds = computeGeneralBattleStats(dg);
    defDirectDefBonus += ds.directDefBonus;
    defWoundedStatBonus = Math.max(defWoundedStatBonus, ds.woundedSaveBonus);
  }
  defDirectDefBonus = Math.min(0.32, defDirectDefBonus);

  const attTrait = attHero ? getHeroCombatTraitValues(attHero.id, attGeneral.stars || 1) : null;
  const defTraits = defList.map((dg) => ({
    gen: dg,
    hero: ALL_PLAYABLE_HERO_BY_ID[dg.heroId],
    trait: getHeroCombatTraitValues(dg.heroId, dg.stars || 1),
  }));

  // 1) Tương khắc vòng tròn 3 Hệ (Xung Kích -> Mưu Lược -> Kiên Thủ -> Xung Kích)
  let archScore = 0; // >0: phe công khắc phe thủ; <0: phe thủ khắc phe công
  let primaryCounteredHeroName = null;
  let primaryCounteringHeroName = null;
  if (attHero && defList.length > 0) {
    for (const dg of defList) {
      const dh = ALL_PLAYABLE_HERO_BY_ID[dg.heroId];
      const rel = getArchetypeRelation(attHero.archetype, dh.archetype);
      if (rel > 0) {
        archScore += 1;
        if (!primaryCounteredHeroName) primaryCounteredHeroName = dg.name || dh.name;
      } else if (rel < 0) {
        archScore -= 1;
        if (!primaryCounteringHeroName) primaryCounteringHeroName = dg.name || dh.name;
      }
    }
  }

  let attMult = 1 + attStats.directAtkBonus;
  let defMult = 1 + defDirectDefBonus;
  let attWallBonus = 0;
  let defWallReduction = 0;
  let attPenetration = 0;
  let defWoundedBonus = defWoundedStatBonus;
  let attWoundedBonus = attStats.woundedSaveBonus;
  let captureReinforcePct = 0;
  let defGeneralDmgReducePct = 0;
  let fireTriggeredByHero = false;
  let antiFireTriggered = false;
  let status = 'NEUTRAL';
  const tags = [];

  if (archScore > 0) {
    attMult *= (1 + ARCHETYPE_COUNTER_RULES.advantageAtkBonus);
    defMult *= (1 - ARCHETYPE_COUNTER_RULES.disadvantageAtkPenalty);
    status = 'COUNTER';
    const attArch = getHeroArchetype(attHero);
    tags.push(`${attArch.icon} Khắc Hệ +${Math.round(ARCHETYPE_COUNTER_RULES.advantageAtkBonus * 100)}%`);
  } else if (archScore < 0) {
    attMult *= (1 - ARCHETYPE_COUNTER_RULES.disadvantageAtkPenalty);
    defMult *= (1 + ARCHETYPE_COUNTER_RULES.advantageDefBonus);
    status = 'COUNTERED';
    const defArch = getHeroArchetype(defList[0].heroId);
    tags.push(`${defArch.icon} Bị Khắc -${Math.round(ARCHETYPE_COUNTER_RULES.disadvantageAtkPenalty * 100)}%`);
  }

  // Hỗ trợ kiểm tra thành phần binh chủng địch
  const sumMix = (u) => (!u ? 0 : Number(u.INFANTRY || 0) + Number(u.ARCHER || 0) + Number(u.CAVALRY || 0) + Number(u.SIEGE || 0));
  const attTotalU = sumMix(attUnits);
  const defTotalU = sumMix(defUnits);
  const attHasCav = attTotalU > 0 && Number(attUnits.CAVALRY || 0) / attTotalU >= 0.12;
  const defHasCav = defTotalU > 0 && Number(defUnits.CAVALRY || 0) / defTotalU >= 0.12;
  const attHasArcher = attTotalU > 0 && Number(attUnits.ARCHER || 0) / attTotalU >= 0.15;
  const defHasArcher = defTotalU > 0 && Number(defUnits.ARCHER || 0) / defTotalU >= 0.15;

  const defHasAntiFire = defTraits.reduce((maxRed, dt) => Math.max(maxRed, dt.trait.values.fireDamageReducePct || 0), 0);
  const attHasAntiFire = attTrait ? (attTrait.values.fireDamageReducePct || 0) : 0;

  // 2) Nội Tại Khắc Chế của Tướng Công
  if (attTrait && attHero) {
    const v = attTrait.values;
    if (isNight && v.nightAttackBonus > 0) {
      attMult *= (1 + v.nightAttackBonus);
      tags.push(`🌙 Dạ Hành +${Math.round(v.nightAttackBonus * 100)}%`);
    }
    if (v.vsChargeBonus > 0 && (defTraits.some((d) => d.hero.archetype === 'XUNG_KICH') || defHasCav)) {
      attMult *= (1 + v.vsChargeBonus);
      tags.push(`🛡️ Phản Kỵ +${Math.round(v.vsChargeBonus * 100)}%`);
    }
    if (v.vsRangedBonus > 0 && (defTraits.some((d) => d.hero.archetype === 'MUU_LUOC') || defHasArcher)) {
      attMult *= (1 + v.vsRangedBonus);
      tags.push(`🐎 Phá Cung +${Math.round(v.vsRangedBonus * 100)}%`);
    }
    if (v.midRoadBonusPct > 0 && isMidRoad) {
      attMult *= (1 + v.midRoadBonusPct);
      tags.push(`🎯 Truy Phong +${Math.round(v.midRoadBonusPct * 100)}%`);
    }
    if (v.chargeClashBonusPct > 0 && (isMidRoad || isSiege)) {
      attMult *= (1 + v.chargeClashBonusPct);
    }
    if (v.damageTakenReducePct > 0) {
      defMult *= (1 - v.damageTakenReducePct * 0.85);
    }
    if (v.outnumberedAtkBonus > 0 && defTroops > 0 && attTroops > 0 && attTroops < defTroops * 0.92) {
      attMult *= (1 + v.outnumberedAtkBonus);
      tags.push(`👑 Lấy Ít Địch Nhiều +${Math.round(v.outnumberedAtkBonus * 100)}%`);
    }
    if (v.enemyWeakenPct > 0) {
      defMult *= (1 - v.enemyWeakenPct);
    }
    if (v.wallPenetrationPct > 0 && isSiege) {
      attPenetration += v.wallPenetrationPct;
    }
    if (v.siegeWallBonusPct > 0 && isSiege) {
      attWallBonus += v.siegeWallBonusPct;
    }
    if (v.fireBurstAtkPct > 0) {
      fireTriggeredByHero = true;
      const fireEffScale = defHasAntiFire > 0 ? Math.max(0.25, 1 - defHasAntiFire) : 1;
      attMult *= (1 + v.fireBurstAtkPct * fireEffScale);
      attWallBonus += v.fireWallBonusPct * fireEffScale;
      if (defHasAntiFire > 0) {
        antiFireTriggered = true;
        tags.push(`💧 Dập Hỏa -${Math.round(defHasAntiFire * 100)}%`);
      } else {
        tags.push(`🔥 Hỏa Công +${Math.round(v.fireBurstAtkPct * 100)}%`);
      }
    }
    if (v.woundedSaveBonus > 0) {
      attWoundedBonus += v.woundedSaveBonus;
    }
    if (v.brokenWallBonusPct > 0 && isSiege && (targetWallHp <= 0 || (defTroops > 0 && attTroops > defTroops * 1.1))) {
      attMult *= (1 + v.brokenWallBonusPct);
      tags.push(`🗡️ Tập Hậu +${Math.round(v.brokenWallBonusPct * 100)}%`);
    }
    if (v.captureReinforcePct > 0) {
      captureReinforcePct = Math.max(captureReinforcePct, v.captureReinforcePct);
    }
    if (v.richGrainAtkBonus > 0 && attGrainRatio >= 0.6) {
      attMult *= (1 + v.richGrainAtkBonus);
      tags.push(`🏺 Đủ Lương +${Math.round(v.richGrainAtkBonus * 100)}%`);
    }
  }

  // 3) Nội Tại Khắc Chế của Tướng Thủ (trấn thành hoặc đối đầu giữa đường)
  for (const dt of defTraits) {
    const v = dt.trait.values;
    if (isNight && v.nightAttackBonus > 0) {
      defMult *= (1 + v.nightAttackBonus);
    }
    if (v.vsChargeBonus > 0 && (attHero?.archetype === 'XUNG_KICH' || attHasCav)) {
      defMult *= (1 + v.vsChargeBonus);
      if (status !== 'COUNTERED') status = 'COUNTERED';
      tags.push(`🛡️ Thiết Bích Phản Kỵ!`);
    }
    if (v.vsRangedBonus > 0 && (attHero?.archetype === 'MUU_LUOC' || attHasArcher)) {
      defMult *= (1 + v.vsRangedBonus);
    }
    if (v.midRoadBonusPct > 0 && isMidRoad) {
      defMult *= (1 + v.midRoadBonusPct);
    }
    if (v.chargeClashBonusPct > 0 && isMidRoad) {
      defMult *= (1 + v.chargeClashBonusPct);
    }
    if (v.garrisonDefBonus > 0 && isSiege) {
      defMult *= (1 + v.garrisonDefBonus);
    }
    if (v.wallDamageReducePct > 0 && isSiege) {
      defWallReduction += v.wallDamageReducePct;
    }
    if (v.damageTakenReducePct > 0) {
      attMult *= (1 - v.damageTakenReducePct);
    }
    if (v.outnumberedAtkBonus > 0 && attTroops > 0 && defTroops > 0 && defTroops < attTroops * 0.92) {
      defMult *= (1 + v.outnumberedAtkBonus);
    }
    if (v.enemyWeakenPct > 0) {
      attMult *= (1 - v.enemyWeakenPct);
    }
    if (v.fireBurstAtkPct > 0 && isMidRoad) {
      const fireEffScale = attHasAntiFire > 0 ? Math.max(0.25, 1 - attHasAntiFire) : 1;
      defMult *= (1 + v.fireBurstAtkPct * fireEffScale);
      if (attHasAntiFire > 0) {
        antiFireTriggered = true;
        tags.push(`💧 Dập Hỏa -${Math.round(attHasAntiFire * 100)}%`);
      }
    }
    if (v.woundedSaveBonus > 0) {
      defWoundedBonus += v.woundedSaveBonus;
    }
    if (v.intactWallCounterBonus > 0 && isSiege && targetWallHp > 0) {
      defMult *= (1 + v.intactWallCounterBonus);
      tags.push(`🏰 Phàn Thành +${Math.round(v.intactWallCounterBonus * 100)}%`);
    }
    if (v.generalDmgReducePct > 0) {
      defGeneralDmgReducePct = Math.min(0.45, defGeneralDmgReducePct + v.generalDmgReducePct);
    }
  }

  return {
    attMult: Math.max(0.62, Math.min(1.75, Number(attMult.toFixed(4)))),
    defMult: Math.max(0.62, Math.min(1.75, Number(defMult.toFixed(4)))),
    attWallBonus: Math.min(0.65, Number(attWallBonus.toFixed(4))),
    defWallReduction: Math.min(0.5, Number(defWallReduction.toFixed(4))),
    attPenetration: Math.min(0.32, Number(attPenetration.toFixed(4))),
    attWoundedBonus: Math.min(0.3, Number(attWoundedBonus.toFixed(4))),
    defWoundedBonus: Math.min(0.3, Number(defWoundedBonus.toFixed(4))),
    captureReinforcePct,
    defGeneralDmgReducePct,
    fireTriggeredByHero,
    antiFireTriggered,
    archScore,
    status,
    primaryCounteredHeroName,
    primaryCounteringHeroName,
    tag: tags[0] || '',
    tags,
  };
}

/**
 * Đánh giá Thống Soái Hợp Trận của đội hình đang bổ nhiệm (dùng chung cho UI Quân Doanh & Battle Setup):
 * - Khuyến khích phủ đủ 3-4 Hệ Khắc Chế và phối hợp thông minh R/SR với SSR/UR (không phạt gắt người mới ít ô).
 */
export function evaluateLineupSynergy(appointedGenerals = []) {
  const counts = { XUNG_KICH: 0, MUU_LUOC: 0, KIEN_THU: 0, HAU_CAN: 0 };
  let totalCost = 0;
  let activeCount = 0;
  for (const g of appointedGenerals || []) {
    if (!g) continue;
    const hero = getHeroById(g.heroId, g.role);
    if (!hero) continue;
    activeCount += 1;
    const arch = hero.archetype || 'KIEN_THU';
    if (counts[arch] !== undefined) counts[arch] += 1;
    totalCost += getHeroCommandCost(hero);
  }

  const hasTriad = counts.XUNG_KICH > 0 && counts.MUU_LUOC > 0 && counts.KIEN_THU > 0;
  const hasQuad = hasTriad && counts.HAU_CAN > 0;
  const recommendedMaxCost = 20;
  const isLean = activeCount >= 4 && totalCost <= recommendedMaxCost;
  const isHeavy = activeCount >= 4 && totalCost > 22;

  const mods = {
    attackPct: 0,
    defensePct: 0,
    regenPct: 0,
    marchSpeedPct: 0,
    grainBonus: 0,
    grainUpkeepMult: 1,
  };
  const badges = [];

  if (hasQuad) {
    mods.attackPct += 0.08;
    mods.defensePct += 0.08;
    mods.regenPct += 0.1;
    mods.grainBonus += 160;
    badges.push({
      id: 'QUAD',
      tone: 'good',
      icon: '☯️',
      label: 'Tứ Tượng Hợp Nhất',
      detail: 'Đủ 4 hệ: +8% Công/Thủ · +10% Hồi binh · +160 Lương',
    });
  } else if (hasTriad) {
    mods.attackPct += 0.05;
    mods.defensePct += 0.05;
    badges.push({
      id: 'TRIAD',
      tone: 'good',
      icon: '🔺',
      label: 'Tam Tài Khắc Chế',
      detail: 'Đủ 3 hệ khắc chế: +5% Công/Thủ toàn quân',
    });
  } else if (activeCount >= 3) {
    const missing = ['XUNG_KICH', 'MUU_LUOC', 'KIEN_THU']
      .filter((k) => counts[k] === 0)
      .map((k) => `${HERO_ARCHETYPES[k].icon} ${HERO_ARCHETYPES[k].label}`);
    if (missing.length) {
      badges.push({
        id: 'GAP',
        tone: 'warn',
        icon: '⚠️',
        label: `Thiếu hệ ${missing.join(', ')}`,
        detail: 'Bổ sung đủ 3 hệ chính (hoặc cả 4 hệ) để kích hoạt buff Hợp Trận & tránh bị khắc cứng.',
      });
    }
  }

  if (isLean) {
    mods.marchSpeedPct += 0.1;
    mods.grainBonus += 180;
    mods.grainUpkeepMult = 0.85;
    badges.push({
      id: 'LEAN',
      tone: 'good',
      icon: '⚡',
      label: `Quân Đoàn Tinh Nhuệ (${totalCost}/${recommendedMaxCost} điểm)`,
      detail: 'Phối hợp R/SR hợp lý: +10% Tốc hành quân · -15% Hao lương · +180 Lương mở màn',
    });
  } else if (isHeavy) {
    mods.grainUpkeepMult = 1.15;
    badges.push({
      id: 'HEAVY',
      tone: 'warn',
      icon: '🌾',
      label: `Quân Phí Nặng (${totalCost}/${recommendedMaxCost} điểm)`,
      detail: 'Dồn quá nhiều UR/SSR khiến hậu cần nặng: +15% tiêu hao lương hành quân. Đan xen tướng R/SR để nhận buff Tinh Nhuệ!',
    });
  }

  return {
    activeCount,
    counts,
    totalCost,
    recommendedMaxCost,
    hasTriad,
    hasQuad,
    isLean,
    isHeavy,
    mods,
    badges,
  };
}

/**
 * Chọn nhanh 1 bộ võ tướng mới đa hệ (không trùng) cho phe AI / Bot trong trận
 * với đầy đủ chỉ số thực chiến & hệ khắc chế để đấu công bằng với người chơi!
 */
export function buildFreshBotGeneralsFromRoster(roles = [], seedStr = 'bot', level = 1) {
  const roleList = roles.length ? roles : ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'];
  let hash = 2166136261;
  const s = String(seedStr || 'bot');
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const lv = Math.max(1, Number(level || 1));
  const botStars = Math.max(1, Math.min(4, Math.ceil(lv / 4)));
  const startIdx = Math.abs(hash >>> 0) % GENERAL_HERO_ROSTER.length;
  const pickedIds = new Set();
  return roleList.map((role, idx) => {
    let hero = GENERAL_HERO_ROSTER[(startIdx + idx * 3) % GENERAL_HERO_ROSTER.length];
    for (let step = 0; step < GENERAL_HERO_ROSTER.length; step += 1) {
      const cand = GENERAL_HERO_ROSTER[(startIdx + idx * 3 + step) % GENERAL_HERO_ROSTER.length];
      if (!pickedIds.has(cand.id)) {
        hero = cand;
        break;
      }
    }
    pickedIds.add(hero.id);
    const baseStat = 64 + Math.min(36, (lv - 1) * 3) + (botStars - 1) * 4;
    return {
      role,
      heroId: hero.id,
      archetype: hero.archetype,
      name: hero.name,
      portrait: hero.portrait,
      rarity: hero.rarity,
      stars: botStars,
      status: 'SAN_SANG',
      lives: 2,
      dead: false,
      level: lv,
      attack: baseStat,
      defense: baseStat,
      speed: baseStat,
      leadership: baseStat + 5,
      skills: [],
      stationedCode: null,
    };
  });
}

/**
 * DANH MỤC ẢNH ĐẠI DIỆN VÕ TƯỚNG DÙNG CHUNG (NGƯỜI CHƠI + 34 TÀI KHOẢN AI).
 * Tự động sinh từ APPRENTICE_HEROES + GENERAL_HERO_ROSTER:
 * -> Từ nay trở đi, mỗi khi thêm tướng mới vào roster, ảnh chân dung của tướng đó
 *    sẽ TỰ ĐỘNG xuất hiện trong kho Avatar Hồ Sơ (mở khóa khi sở hữu tướng)
 *    và trong kho ảnh đại diện của 34 tài khoản AI trên server!
 */
export const HERO_AVATAR_CATALOG = Object.freeze(
  [...APPRENTICE_HEROES, ...GENERAL_HERO_ROSTER]
    .filter((h) => Boolean(h?.portrait))
    .map((h) => Object.freeze({
      heroId: h.id,
      name: h.name,
      title: h.title || '',
      rarity: h.rarity || 'R',
      archetype: h.archetype || 'XUNG_KICH',
      portrait: h.portrait,
      isApprentice: Boolean(h.isApprentice),
    })),
);

export const HERO_AVATAR_BY_URL = Object.freeze(
  Object.fromEntries(HERO_AVATAR_CATALOG.map((item) => [item.portrait, item])),
);

export function getHeroAvatarByUrl(url) {
  if (!url || typeof url !== 'string') return null;
  return HERO_AVATAR_BY_URL[url.trim()] || null;
}
