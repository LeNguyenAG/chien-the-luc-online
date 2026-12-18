/**
 * DỮ LIỆU LÕI CHIẾN TRANH (WARFARE DATA) — CHIẾN THẾ LỰC
 * Bao gồm: Lộ trình mở khóa theo Chương, 4 Binh chủng khắc chế, Trại tài nguyên dọc đường,
 * và Hệ thống Kỹ năng có giới hạn ô học (Slots).
 *
 * Chỉ chứa dữ liệu & công thức thuần túy (chưa can thiệp giao diện hay vòng lặp trận đánh).
 */

export const RANDOM_RULER_NAMES = Object.freeze([
  'Mạnh Hoạch',
  'Mạnh Ưu',
  'Chúc Dung',
  'Đào Khiêm',
  'Tôn Kiên',
  'Lưu Biểu',
  'Mã Đằng',
  'Công Tôn Toản',
  'Lữ Bố',
  'Viên Thiệu',
  'Trương Lỗ',
  'Sĩ Nhiếp',
  'Hoàng Tổ',
  'Khổng Dung',
  'Hàn Toại',
  'Trương Tú',
  'Lý Nghiêm',
  'Nghiêm Bạch Hổ',
  'Vương Lãng',
  'Ngô Cự',
]);

// ============================================================================
// 1. LỘ TRÌNH MỞ KHÓA THEO CHƯƠNG (khớp với campaign.data.js)
// ============================================================================

export const WARFARE_UNLOCK_ROADMAP = Object.freeze([
  {
    chapterRequired: 0,
    stageRequired: null,
    title: 'Khởi Nguyên Nam Man',
    summary: 'Lực lượng căn bản để làm quen chiến trường rừng rậm.',
    unlocks: {
      generals: [],
      units: ['INFANTRY', 'ARCHER'],
      outposts: ['KHO_LUONG', 'CANH_DONG_TRE'],
      skillTier: 0,
      maxSkillSlots: 0,
    },
  },
  {
    chapterRequired: 1,
    stageRequired: 'C1_S3',
    title: 'Hoàn Thành Chương 1 · Xưng Hùng Nam Man',
    summary: 'Mở khóa Chủ Công (tự đặt tên hoặc chọn ngẫu nhiên), ô kỹ năng đầu tiên và trại khai thác cơ bản.',
    unlocks: {
      generals: ['CHU_CONG'],
      units: [],
      outposts: ['RUNG_SAN', 'QUANG_SAT'],
      skillTier: 1,
      maxSkillSlots: 1,
      features: ['CUSTOM_RULER_NAME'],
    },
  },
  {
    chapterRequired: 2,
    stageRequired: 'C2_S5',
    title: 'Hoàn Thành Chương 2 · Mở Cõi Tây Nam',
    summary: 'Mở khóa Tướng Tiên Phong, binh chủng Kỵ binh cơ động và trại thảo nguyên ngựa.',
    unlocks: {
      generals: ['TIEN_PHONG'],
      units: ['CAVALRY'],
      outposts: ['THAO_NGUYEN_NGUA', 'Y_XA_DA_CHIEN'],
      skillTier: 1,
      maxSkillSlots: 1,
    },
  },
  {
    chapterRequired: 3,
    stageRequired: 'C3_S4',
    title: 'Hoàn Thành Chương 3 · Tranh Bá Giang Nam',
    summary: 'Mở khóa Phó Tướng 1 & 2, binh chủng Công thành, ô kỹ năng thứ 2 và Xưởng mộc.',
    unlocks: {
      generals: ['PHO_TUONG_1', 'PHO_TUONG_2'],
      units: ['SIEGE'],
      outposts: ['XUONG_MOC', 'DAI_QUAN_SAT'],
      skillTier: 2,
      maxSkillSlots: 2,
    },
  },
  {
    chapterRequired: 4,
    stageRequired: 'C4_S6',
    title: 'Hoàn Thành Chương 4 · Bắc Phạt Trung Nguyên',
    summary: 'Mở khóa Hậu Cần Tướng & Đại Tướng, ô kỹ năng thứ 3 (tối đa) và kỹ năng bậc cao.',
    unlocks: {
      generals: ['HAU_UNG', 'DAI_TUONG'],
      units: [],
      outposts: [],
      skillTier: 2,
      maxSkillSlots: 3,
    },
  },
  {
    chapterRequired: 5,
    stageRequired: 'C5_S6',
    title: 'Hoàn Thành Chương 5 · Nhất Thống Thiên Hạ',
    summary: 'Mở danh hiệu Thiên Tử Nhất Thống (+5% toàn chỉ số khi chơi lại hoặc đấu tự do).',
    unlocks: {
      generals: [],
      units: [],
      outposts: [],
      skillTier: 2,
      maxSkillSlots: 3,
      features: ['IMPERIAL_TITLE_BONUS'],
    },
  },
]);

export const GENERAL_UNLOCK_CHAPTER = Object.freeze({
  CHU_CONG: { chapter: 1, roleName: 'Chủ Công', customizableName: true },
  TIEN_PHONG: { chapter: 2, roleName: 'Tướng Tiên Phong', customizableName: false },
  PHO_TUONG_1: { chapter: 3, roleName: 'Phó Tướng (Thủ)', customizableName: false },
  PHO_TUONG_2: { chapter: 3, roleName: 'Phó Tướng (Cứu Thương)', customizableName: false },
  HAU_UNG: { chapter: 4, roleName: 'Hậu Cần Tướng', customizableName: false },
  DAI_TUONG: { chapter: 4, roleName: 'Đại Tướng', customizableName: false },
});

// ============================================================================
// 2. HỆ THỐNG 4 BINH CHỦNG KHẮC CHẾ & LÍNH CÔNG THÀNH
// ============================================================================

export const UNIT_TYPES = Object.freeze({
  ARCHER: {
    id: 'ARCHER',
    name: 'Cung Thủ',
    icon: '🏹',
    color: '#52a8d8',
    unlockChapter: 0,
    role: 'RANGED_DEFENDER',
    summary: 'Khắc chế Kỵ binh, bị Bộ binh cầm khiên khắc chế, thủ thành rất tốt.',
    stats: {
      hp: 85,
      attack: 16,
      defense: 8,
      speedMult: 1.0,
      trainCostGold: 12,
      trainTimeSec: 1.4,
      grainUpkeep: 0.9,
      wallDefenseBonus: 0.3, // +30% hiệu quả khi thủ thành
      wallDamageMult: 0.75, // phá tường yếu
      defenseVsUnits: 1.0,
    },
    preferredOutpost: 'CANH_DONG_TRE',
    strongAgainst: ['CAVALRY'],
    weakAgainst: ['INFANTRY'],
  },
  INFANTRY: {
    id: 'INFANTRY',
    name: 'Bộ Binh',
    icon: '🛡️',
    color: '#d89b2d',
    unlockChapter: 0,
    role: 'FRONTLINE_SHIELD',
    summary: 'Khắc chế Cung thủ nhờ khiên lớn, bị Kỵ binh khắc chế, công thành khá tốt.',
    stats: {
      hp: 120,
      attack: 14,
      defense: 14,
      speedMult: 0.94,
      trainCostGold: 10,
      trainTimeSec: 1.2,
      grainUpkeep: 1.0,
      wallDefenseBonus: 0.12,
      wallDamageMult: 1.15, // công thành khá tốt
      defenseVsUnits: 1.05,
    },
    preferredOutpost: 'QUANG_SAT',
    strongAgainst: ['ARCHER'],
    weakAgainst: ['CAVALRY'],
  },
  CAVALRY: {
    id: 'CAVALRY',
    name: 'Kỵ Binh',
    icon: '🐎',
    color: '#e0624c',
    unlockChapter: 2,
    role: 'FAST_FLANKER',
    summary: 'Khắc chế Bộ binh, bị Cung thủ khắc chế, tốc độ di chuyển nhanh nhất.',
    stats: {
      hp: 110,
      attack: 19,
      defense: 10,
      speedMult: 1.5, // nhanh nhất
      trainCostGold: 18,
      trainTimeSec: 1.9,
      grainUpkeep: 1.35,
      wallDefenseBonus: -0.05,
      wallDamageMult: 0.85,
      defenseVsUnits: 1.0,
    },
    preferredOutpost: 'THAO_NGUYEN_NGUA',
    strongAgainst: ['INFANTRY'],
    weakAgainst: ['ARCHER'],
  },
  SIEGE: {
    id: 'SIEGE',
    name: 'Công Thành',
    icon: '💣',
    color: '#9c78d8',
    unlockChapter: 3,
    role: 'WALL_BREAKER',
    summary: 'Di chuyển rất chậm, chống quân rất yếu nhưng phá tường thành cực nhanh.',
    stats: {
      hp: 70,
      attack: 9,
      defense: 4,
      speedMult: 0.56, // rất chậm
      trainCostGold: 32,
      trainTimeSec: 3.4,
      grainUpkeep: 1.6,
      wallDefenseBonus: 0.0,
      wallDamageMult: 2.8, // phá tường cực nhanh
      defenseVsUnits: 0.6, // rất dễ vỡ khi bị quân thường áp sát
    },
    preferredOutpost: 'XUONG_MOC',
    strongAgainst: ['WALL'],
    weakAgainst: ['ARCHER', 'INFANTRY', 'CAVALRY'],
  },
});

/**
 * Ma trận hệ số khắc chế sát thương (hàng = phe đánh, cột = phe chịu đòn).
 * Giá trị 1.30 = khắc chế mạnh (+30%), 0.78 = bị khắc chế (-22%).
 */
export const UNIT_COUNTER_MATRIX = Object.freeze({
  ARCHER: Object.freeze({ ARCHER: 1.0, INFANTRY: 0.78, CAVALRY: 1.3, SIEGE: 1.25 }),
  INFANTRY: Object.freeze({ ARCHER: 1.3, INFANTRY: 1.0, CAVALRY: 0.78, SIEGE: 1.2 }),
  CAVALRY: Object.freeze({ ARCHER: 0.78, INFANTRY: 1.3, CAVALRY: 1.0, SIEGE: 1.35 }),
  SIEGE: Object.freeze({ ARCHER: 0.65, INFANTRY: 0.65, CAVALRY: 0.55, SIEGE: 1.0 }),
});

// ============================================================================
// 3. TRẠI TÀI NGUYÊN DỌC ĐƯỜNG (OUTPOSTS)
// ============================================================================

export const RESOURCE_OUTPOSTS = Object.freeze({
  KHO_LUONG: {
    id: 'KHO_LUONG',
    name: 'Kho Lương',
    icon: '🌾',
    color: '#d9b552',
    unlockChapter: 0,
    captureCostTroops: 12,
    summary: 'Tăng sức chứa lương thực mang theo và giảm hao hụt lương khi hành quân xa.',
    effects: {
      grainCapacityBonus: 400,
      grainRegenPerSec: 6,
      grainUpkeepMult: 0.9,
    },
  },
  CANH_DONG_TRE: {
    id: 'CANH_DONG_TRE',
    name: 'Cánh Đồng Tre',
    icon: '🎋',
    color: '#59b578',
    unlockChapter: 0,
    captureCostTroops: 14,
    summary: 'Nguồn gỗ tre dồi dào làm cung tên, tăng sản lượng chiêu mộ Cung thủ.',
    effects: {
      productionBonus: { ARCHER: 0.28 },
    },
  },
  RUNG_SAN: {
    id: 'RUNG_SAN',
    name: 'Rừng Săn Bắn',
    icon: '🦌',
    color: '#4e8f5a',
    unlockChapter: 1,
    captureCostTroops: 15,
    summary: 'Cung cấp thịt tươi bổ sung quân lương, tăng nhẹ tốc độ hồi quân và sức công.',
    effects: {
      grainRegenPerSec: 4,
      globalRegenPct: 0.08,
      attackBonus: 0.04,
    },
  },
  QUANG_SAT: {
    id: 'QUANG_SAT',
    name: 'Quặng Sắt',
    icon: '⛏️',
    color: '#8f9aa6',
    unlockChapter: 1,
    captureCostTroops: 18,
    summary: 'Cung cấp thép rèn giáp và khí giới, tăng sản lượng Bộ binh & Công thành.',
    effects: {
      productionBonus: { INFANTRY: 0.25, SIEGE: 0.15 },
      defenseBonus: 0.04,
    },
  },
  THAO_NGUYEN_NGUA: {
    id: 'THAO_NGUYEN_NGUA',
    name: 'Thảo Nguyên Ngựa',
    icon: '🐎',
    color: '#c9884a',
    unlockChapter: 2,
    captureCostTroops: 20,
    summary: 'Bãi chăn thả chiến mã rộng lớn, tăng mạnh sản lượng Kỵ binh.',
    effects: {
      productionBonus: { CAVALRY: 0.3 },
      marchSpeedPct: 0.06,
    },
  },
  Y_XA_DA_CHIEN: {
    id: 'Y_XA_DA_CHIEN',
    name: 'Y Xá Dã Chiến',
    icon: '⛺',
    color: '#59c4a8',
    unlockChapter: 2,
    captureCostTroops: 18,
    isCustom: true,
    summary: 'Giảm tỷ lệ lính tử trận quanh khu vực và đẩy nhanh hồi phục võ tướng bị thương.',
    effects: {
      casualtyReductionPct: 0.12,
      generalHealMult: 1.5,
      radius: 360,
    },
  },
  XUONG_MOC: {
    id: 'XUONG_MOC',
    name: 'Xưởng Mộc',
    icon: '🪵',
    color: '#a87042',
    unlockChapter: 3,
    captureCostTroops: 22,
    summary: 'Xưởng chế tác xe bắn đá & máy công thành, tăng tốc tạo Công thành và giảm phí xây trại.',
    effects: {
      trainSpeedBonus: { SIEGE: 0.35 },
      buildCostMult: 0.85,
    },
  },
  DAI_QUAN_SAT: {
    id: 'DAI_QUAN_SAT',
    name: 'Đài Quan Sát',
    icon: '🔥',
    color: '#e67e45',
    unlockChapter: 3,
    captureCostTroops: 16,
    isCustom: true,
    summary: 'Mở rộng tầm nhìn sương mù chiến tranh và tăng tốc độ hành quân viện trợ.',
    effects: {
      visionRadiusBonus: 260,
      reinforceSpeedPct: 0.12,
    },
  },
});

// ============================================================================
// 4. HỆ THỐNG KỸ NĂNG (SKILLS) CÓ GIỚI HẠN Ô HỌC (SLOTS)
// ============================================================================

export const SKILL_SLOT_RULES = Object.freeze({
  maxSlots: 3,
  // Mở ô khi ĐẠT 1 trong 2 điều kiện (số chương đã xong HOẶC cấp nâng cấp của Tướng/Lính)
  thresholds: Object.freeze([
    { slot: 1, minClearedChapters: 1, minLevel: 2 },
    { slot: 2, minClearedChapters: 3, minLevel: 5 },
    { slot: 3, minClearedChapters: 4, minLevel: 8 },
  ]),
});

export const SKILL_CATEGORIES = Object.freeze({
  ATTACK: { id: 'ATTACK', label: 'Tấn công', color: '#ef4444' },
  DEFENSE: { id: 'DEFENSE', label: 'Phòng thủ', color: '#3b82f6' },
  WEATHER: { id: 'WEATHER', label: 'Thời tiết', color: '#f59e0b' },
  TERRAIN: { id: 'TERRAIN', label: 'Địa hình', color: '#10b981' },
});

export const SKILL_ROLE_META = Object.freeze({
  CHU_CONG: { id: 'CHU_CONG', label: 'Chủ công', color: '#f59e0b' },
  TIEN_PHONG: { id: 'TIEN_PHONG', label: 'Tiên phong', color: '#ef4444' },
  PHO_TUONG: { id: 'PHO_TUONG', label: 'Phó tướng', color: '#38bdf8' },
  HAU_CAN: { id: 'HAU_CAN', label: 'Hậu cần', color: '#a855f7' },
});

export const SKILL_TAG_META = Object.freeze({
  'Nắng': { label: 'Nắng', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.18)' },
  'Lửa': { label: 'Lửa', color: '#f97316', bg: 'rgba(249, 115, 22, 0.2)' },
  'Gió': { label: 'Gió', color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.18)' },
  'Mưa': { label: 'Mưa', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.18)' },
  'Sông': { label: 'Sông', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.18)' },
  'Sương mù': { label: 'Sương mù', color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.2)' },
  'Tuyết': { label: 'Tuyết', color: '#bae6fd', bg: 'rgba(186, 230, 253, 0.18)' },
  'Rừng': { label: 'Rừng', color: '#4ade80', bg: 'rgba(74, 222, 128, 0.18)' },
  'Núi': { label: 'Núi', color: '#d6b48a', bg: 'rgba(180, 142, 98, 0.2)' },
  'Đồng bằng': { label: 'Đồng bằng', color: '#facc15', bg: 'rgba(250, 204, 21, 0.18)' },
  'Thành trì': { label: 'Thành trì', color: '#fca5a5', bg: 'rgba(248, 113, 113, 0.18)' },
});

export const GENERAL_SKILLS = Object.freeze({
  TRI_THUONG: {
    id: 'TRI_THUONG',
    name: 'Trị Thương',
    icon: '💚',
    tier: 1,
    category: 'DEFENSE',
    roleFocus: 'HAU_CAN',
    tags: ['Thành trì', 'Mưa'],
    learnCostGold: 140,
    summary: 'Giảm 15% tỷ lệ lính tử trận trong các giao tranh có tướng tham chiến.',
    effects: { casualtyReductionPct: 0.15 },
  },
  HANH_QUAN_CAP_TOC: {
    id: 'HANH_QUAN_CAP_TOC',
    name: 'Hành Quân Cấp Tốc',
    icon: '⚡',
    tier: 1,
    category: 'TERRAIN',
    roleFocus: 'TIEN_PHONG',
    tags: ['Đồng bằng'],
    learnCostGold: 150,
    summary: 'Tăng 14% tốc độ di chuyển của toàn bộ đoàn quân do tướng chỉ huy.',
    effects: { marchSpeedPct: 0.14 },
  },
  TRAN_THU: {
    id: 'TRAN_THU',
    name: 'Trấn Thủ',
    icon: '🏰',
    tier: 1,
    category: 'DEFENSE',
    roleFocus: 'PHO_TUONG',
    tags: ['Thành trì', 'Núi'],
    learnCostGold: 150,
    summary: 'Tăng 16% sức phòng thủ thành trì khi tướng đang trú đóng.',
    effects: { garrisonDefensePct: 0.16 },
  },
  TAI_LUONG: {
    id: 'TAI_LUONG',
    name: 'Tài Lương',
    icon: '🎒',
    tier: 1,
    category: 'WEATHER',
    roleFocus: 'HAU_CAN',
    tags: ['Nắng', 'Tuyết'],
    learnCostGold: 130,
    summary: 'Giảm 18% lượng lương thực tiêu hao khi hành quân và đồn trú.',
    effects: { grainUpkeepMult: 0.82 },
  },
  DOT_PHA: {
    id: 'DOT_PHA',
    name: 'Đột Phá',
    icon: '🔨',
    tier: 2,
    category: 'ATTACK',
    roleFocus: 'TIEN_PHONG',
    tags: ['Thành trì'],
    learnCostGold: 320,
    summary: 'Tăng 18% sát thương lên tường thành khi dẫn quân công thành.',
    effects: { wallDamagePct: 0.18 },
  },
  PHUC_KICH: {
    id: 'PHUC_KICH',
    name: 'Phục Kích',
    icon: '🌿',
    tier: 2,
    category: 'TERRAIN',
    roleFocus: 'TIEN_PHONG',
    tags: ['Rừng', 'Sương mù'],
    learnCostGold: 340,
    summary: 'Tăng 20% sát thương khi đánh chặn đoàn quân địch giữa đường.',
    effects: { ambushDamagePct: 0.2 },
  },
  CO_VU: {
    id: 'CO_VU',
    name: 'Cổ Vũ',
    icon: '🚩',
    tier: 2,
    category: 'ATTACK',
    roleFocus: 'CHU_CONG',
    tags: ['Nắng', 'Đồng bằng'],
    learnCostGold: 360,
    summary: 'Tăng 12% sức công cho toàn bộ các binh chủng đi cùng tướng.',
    effects: { attackPct: 0.12 },
  },
  CHIEU_MO: {
    id: 'CHIEU_MO',
    name: 'Chiêu Mộ',
    icon: '📣',
    tier: 2,
    category: 'DEFENSE',
    roleFocus: 'CHU_CONG',
    tags: ['Thành trì'],
    learnCostGold: 350,
    summary: 'Tăng 15% tốc độ hồi quân tại thành trì mà tướng đang trấn giữ.',
    effects: { garrisonRegenPct: 0.15 },
  },
  MUON_GIO_DONG: {
    id: 'MUON_GIO_DONG',
    name: 'Mượn Gió Đông',
    icon: '🔥',
    tier: 2,
    category: 'WEATHER',
    roleFocus: 'CHU_CONG',
    tags: ['Gió', 'Nắng', 'Lửa'],
    learnCostGold: 420,
    summary: 'Combo Xích Bích: khuếch đại +25% sát thương Hỏa Tiễn & Đạn Dầu Lửa của toàn quân.',
    effects: { fireSynergyPct: 0.25, attackPct: 0.08 },
  },
  THUY_CHIEN_DAI_SU: {
    id: 'THUY_CHIEN_DAI_SU',
    name: 'Thủy Chiến Đại Sư',
    icon: '🌊',
    tier: 2,
    category: 'WEATHER',
    roleFocus: 'PHO_TUONG',
    tags: ['Mưa', 'Sông'],
    learnCostGold: 340,
    summary: 'Tăng +25% tốc độ vượt sông và +12% sức công khi giao tranh trong trời Mưa.',
    effects: { riverSpeedPct: 0.25, attackPctInRain: 0.12 },
  },
  SON_LAM_CHI_VUONG: {
    id: 'SON_LAM_CHI_VUONG',
    name: 'Sơn Lâm Chi Vương',
    icon: '⛰️',
    tier: 2,
    category: 'TERRAIN',
    roleFocus: 'TIEN_PHONG',
    tags: ['Rừng', 'Núi'],
    learnCostGold: 360,
    summary: 'Tăng +15% công & giảm 50% phạt tốc độ khi hành quân qua Rừng và Núi.',
    effects: { terrainAttackPct: 0.15, terrainPenaltyMult: 0.5 },
  },
  KHO_LUONG_DA_CHIEN: {
    id: 'KHO_LUONG_DA_CHIEN',
    name: 'Kho Lương Dã Chiến',
    icon: '🌾',
    tier: 1,
    category: 'WEATHER',
    roleFocus: 'HAU_CAN',
    tags: ['Tuyết', 'Mưa', 'Nắng'],
    learnCostGold: 220,
    summary: 'Tăng +30% lương mang theo khi xuất quân và giảm 15% hao hụt thời tiết khắc nghiệt.',
    effects: { carryGrainPct: 0.3, grainUpkeepMult: 0.85 },
  },
});

export const UNIT_SKILLS = Object.freeze({
  // ===== CUNG THỦ (5 kỹ năng) =====
  HOA_CONG: {
    id: 'HOA_CONG',
    unitId: 'ARCHER',
    name: 'Hỏa Tiễn',
    icon: '🔥',
    tier: 1,
    category: 'WEATHER',
    tags: ['Nắng', 'Gió', 'Lửa'],
    learnCostGold: 180,
    summary: 'Bắn tên lửa gây cháy mạnh trời Nắng/Gió (+24% công, +35% lên Công thành), yếu khi Mưa (-12%).',
    effects: { attackPct: 0.14, bonusVsUnit: { SIEGE: 0.35 }, weatherMod: { QUANG_DANG: 0.1, GIO_DONG: 0.18, MUA_PHUN: -0.12 } },
  },
  UNG_NHAN: {
    id: 'UNG_NHAN',
    unitId: 'ARCHER',
    name: 'Ưng Nhãn',
    icon: '🦅',
    tier: 1,
    category: 'WEATHER',
    tags: ['Sương mù'],
    learnCostGold: 190,
    summary: 'Xuyên màn sương: giữ nguyên tầm bắn & sát thương trong Sương mù / Bão cát (+10% công).',
    effects: { attackPct: 0.1, ignoreFogPenalty: true },
  },
  MUA_TEN: {
    id: 'MUA_TEN',
    unitId: 'ARCHER',
    name: 'Loạn Tiễn',
    icon: '🌧️',
    tier: 2,
    category: 'ATTACK',
    tags: ['Thành trì'],
    learnCostGold: 360,
    summary: 'Tăng +18% sức thủ khi bắn từ tường thành và +16% sát thương vào Kỵ binh.',
    effects: { wallDefensePct: 0.18, bonusVsUnit: { CAVALRY: 0.16 } },
  },
  DOC_TIEN: {
    id: 'DOC_TIEN',
    unitId: 'ARCHER',
    name: 'Độc Tiễn',
    icon: '☠️',
    tier: 2,
    category: 'TERRAIN',
    tags: ['Rừng'],
    learnCostGold: 370,
    summary: 'Tên tẩm độc rút máu địch theo thời gian (+14% sát thương cộng dồn, thêm +10% trong Rừng).',
    effects: { attackPct: 0.14, poisonDotPct: 0.08, terrainBonus: { RUNG: 0.1 } },
  },
  XUYEN_GIAP: {
    id: 'XUYEN_GIAP',
    unitId: 'ARCHER',
    name: 'Xuyên Giáp',
    icon: '🎯',
    tier: 2,
    category: 'ATTACK',
    tags: ['Thành trì'],
    learnCostGold: 380,
    summary: 'Giảm một nửa bất lợi khắc chế khi bắn vào Bộ binh cầm khiên (+12% hệ số).',
    effects: { bonusVsUnit: { INFANTRY: 0.12 } },
  },

  // ===== BỘ BINH (5 kỹ năng) =====
  TRAN_KHIEN: {
    id: 'TRAN_KHIEN',
    unitId: 'INFANTRY',
    name: 'Trận Khiên',
    icon: '🛡️',
    tier: 1,
    category: 'DEFENSE',
    tags: ['Thành trì'],
    learnCostGold: 180,
    summary: 'Giảm 24% sát thương nhận vào từ Cung thủ và nỏ liên châu trên thành.',
    effects: { damageTakenMultVs: { ARCHER: 0.76 }, turretDamageMult: 0.78 },
  },
  VUNG_NHU_BAN_THACH: {
    id: 'VUNG_NHU_BAN_THACH',
    unitId: 'INFANTRY',
    name: 'Vững Như Bàn Thạch',
    icon: '🪨',
    tier: 1,
    category: 'TERRAIN',
    tags: ['Núi', 'Rừng', 'Thành trì'],
    learnCostGold: 210,
    summary: 'Tăng +22% sức phòng thủ khi trấn giữ địa hình Núi, Rừng hoặc bên trong Thành trì.',
    effects: { defensePct: 0.12, terrainDefense: { NUI: 0.22, RUNG: 0.18 } },
  },
  CHONG_LAY: {
    id: 'CHONG_LAY',
    unitId: 'INFANTRY',
    name: 'Chống Lầy',
    icon: '🥾',
    tier: 1,
    category: 'WEATHER',
    tags: ['Mưa', 'Sông'],
    learnCostGold: 200,
    summary: 'Không bị giảm tốc độ hành quân khi trời Mưa / đường lầy và +12% tốc vượt sông.',
    effects: { ignoreRainSlow: true, speedPct: 0.08 },
  },
  GIAO_DAI: {
    id: 'GIAO_DAI',
    unitId: 'INFANTRY',
    name: 'Giáo Dài',
    icon: '🔱',
    tier: 2,
    category: 'DEFENSE',
    tags: ['Đồng bằng'],
    learnCostGold: 360,
    summary: 'Chặn đà xung phong của Kỵ binh, cộng thêm +15% hệ số khi đấu Kỵ.',
    effects: { bonusVsUnit: { CAVALRY: 0.15 } },
  },
  XUNG_PHONG: {
    id: 'XUNG_PHONG',
    unitId: 'INFANTRY',
    name: 'Đột Phá Thành',
    icon: '⚔️',
    tier: 2,
    category: 'ATTACK',
    tags: ['Thành trì'],
    learnCostGold: 340,
    summary: 'Tăng +18% sát thương khi áp sát công thành và +6% tốc độ hành quân.',
    effects: { wallDamagePct: 0.18, speedPct: 0.06 },
  },

  // ===== KỴ BINH (5 kỹ năng) =====
  DOT_KICH: {
    id: 'DOT_KICH',
    unitId: 'CAVALRY',
    name: 'Phong Lôi Đột Kích',
    icon: '⚡',
    tier: 1,
    category: 'WEATHER',
    tags: ['Nắng', 'Đồng bằng'],
    learnCostGold: 220,
    summary: 'Bùng nổ +28% sát thương ở đòn chạm trán đầu tiên khi trời Nắng hoặc trên Đồng bằng.',
    effects: { firstStrikePct: 0.28, attackPct: 0.08 },
  },
  PHI_MA: {
    id: 'PHI_MA',
    unitId: 'CAVALRY',
    name: 'Truy Kích',
    icon: '🐎',
    tier: 1,
    category: 'TERRAIN',
    tags: ['Đồng bằng'],
    learnCostGold: 240,
    summary: 'Tăng +16% tốc độ vượt địa hình trống và né 10% sát thương từ tên bắn.',
    effects: { speedPct: 0.16, damageTakenMultVs: { ARCHER: 0.9 } },
  },
  KY_BINH_RUNG_SAU: {
    id: 'KY_BINH_RUNG_SAU',
    unitId: 'CAVALRY',
    name: 'Kỳ Binh Rừng Sâu',
    icon: '🌲',
    tier: 2,
    category: 'TERRAIN',
    tags: ['Rừng', 'Sương mù'],
    learnCostGold: 390,
    summary: 'Giảm 60% phạt tốc độ trong Rừng và +12% sát thương khi đánh úp trong Sương mù.',
    effects: { forestPenaltyMult: 0.4, attackPct: 0.1 },
  },
  PHAN_CONG: {
    id: 'PHAN_CONG',
    unitId: 'CAVALRY',
    name: 'Phản Công',
    icon: '🔄',
    tier: 2,
    category: 'DEFENSE',
    tags: ['Đồng bằng'],
    learnCostGold: 380,
    summary: 'Quay đầu phản kích: giảm 14% thiệt hại và phản 18% sát thương khi bị chặn đường.',
    effects: { counterReflectPct: 0.18, defensePct: 0.1 },
  },
  CAN_QUET: {
    id: 'CAN_QUET',
    unitId: 'CAVALRY',
    name: 'Càn Quét',
    icon: '🌪️',
    tier: 2,
    category: 'ATTACK',
    tags: ['Nắng'],
    learnCostGold: 420,
    summary: 'Tăng +18% sát thương lên Bộ binh và Công thành trong giao tranh mở.',
    effects: { bonusVsUnit: { INFANTRY: 0.18, SIEGE: 0.18 } },
  },

  // ===== CÔNG THÀNH (5 kỹ năng) =====
  PHAO_DA_NANG: {
    id: 'PHAO_DA_NANG',
    unitId: 'SIEGE',
    name: 'Pháo Đá Nặng',
    icon: '🪨',
    tier: 1,
    category: 'ATTACK',
    tags: ['Thành trì'],
    learnCostGold: 260,
    summary: 'Tăng thêm +35% sát thương phá hủy tường thành và công sự.',
    effects: { wallDamagePct: 0.35 },
  },
  DAN_DAU_LUA: {
    id: 'DAN_DAU_LUA',
    unitId: 'SIEGE',
    name: 'Đạn Dầu Lửa',
    icon: '💣',
    tier: 1,
    category: 'WEATHER',
    tags: ['Nắng', 'Gió', 'Lửa'],
    learnCostGold: 290,
    summary: 'Phá tường cực nhanh (+48% khi trời Nắng hoặc Gió Đông), giảm hiệu lực khi gặp Mưa.',
    effects: { wallDamagePct: 0.42, weatherMod: { QUANG_DANG: 0.15, GIO_DONG: 0.25, MUA_PHUN: -0.2 } },
  },
  GIAP_GO: {
    id: 'GIAP_GO',
    unitId: 'SIEGE',
    name: 'Che Chắn Gỗ Sắt',
    icon: '🪵',
    tier: 2,
    category: 'DEFENSE',
    tags: ['Mưa', 'Thành trì'],
    learnCostGold: 400,
    summary: 'Tăng giáp giảm 28% sát thương nhận từ Cung thủ và pháo đài khi áp sát thành.',
    effects: { damageTakenMultVs: { ARCHER: 0.72 }, turretDamageMult: 0.72 },
  },
  BANH_XE_SAT: {
    id: 'BANH_XE_SAT',
    unitId: 'SIEGE',
    name: 'Lăn Bánh Cải Tiến',
    icon: '⚙️',
    tier: 2,
    category: 'TERRAIN',
    tags: ['Mưa', 'Núi'],
    learnCostGold: 420,
    summary: 'Tăng +25% tốc độ di chuyển và giảm bớt chậm chạp trên đường đất / trời Mưa.',
    effects: { speedPct: 0.25, ignoreRainSlow: true },
  },
  DAO_HAM: {
    id: 'DAO_HAM',
    unitId: 'SIEGE',
    name: 'Đào Hầm Công Thành',
    icon: '⛏️',
    tier: 2,
    category: 'TERRAIN',
    tags: ['Núi', 'Sương mù'],
    learnCostGold: 440,
    summary: 'Xuyên 22% giáp tường thành khi tận dụng Sương mù hoặc địa hình Núi.',
    effects: { wallDamagePct: 0.22, wallArmorPierce: 0.22 },
  },
});

// ============================================================================
// 5. CÔNG THỨC CÂN BẰNG & HÀM TIỆN ÍCH
// ============================================================================

/**
 * Trả về toàn bộ nội dung đã mở khóa dựa trên danh sách stageId đã thắng.
 */
export function getUnlockedContent(completedStageIds = []) {
  const done = new Set(completedStageIds || []);
  const generals = new Set();
  const units = new Set();
  const outposts = new Set();
  const features = new Set();
  let clearedChapters = 0;
  let skillTier = 0;
  let maxSkillSlots = 0;

  for (const step of WARFARE_UNLOCK_ROADMAP) {
    if (step.stageRequired && !done.has(step.stageRequired)) continue;
    clearedChapters = Math.max(clearedChapters, step.chapterRequired);
    for (const g of step.unlocks.generals || []) generals.add(g);
    for (const u of step.unlocks.units || []) units.add(u);
    for (const o of step.unlocks.outposts || []) outposts.add(o);
    for (const f of step.unlocks.features || []) features.add(f);
    skillTier = Math.max(skillTier, step.unlocks.skillTier || 0);
    maxSkillSlots = Math.max(maxSkillSlots, step.unlocks.maxSkillSlots || 0);
  }

  return {
    clearedChapters,
    generals: Array.from(generals),
    units: Array.from(units),
    outposts: Array.from(outposts),
    features: Array.from(features),
    skillTier,
    maxSkillSlots,
  };
}

/**
 * Tính số ô kỹ năng đã mở cho 1 Tướng hoặc 1 Binh chủng.
 */
export function getUnlockedSkillSlots(clearedChapters = 0, entityLevel = 1) {
  let slots = 0;
  for (const rule of SKILL_SLOT_RULES.thresholds) {
    if (clearedChapters >= rule.minClearedChapters || entityLevel >= rule.minLevel) {
      slots = rule.slot;
    }
  }
  return Math.min(SKILL_SLOT_RULES.maxSlots, slots);
}

/**
 * Tính hệ số sát thương khắc chế giữa 2 binh chủng (có tính kỹ năng đang trang bị).
 */
export function getCounterMultiplier(attackerId, defenderId, options = {}) {
  const base = UNIT_COUNTER_MATRIX[attackerId]?.[defenderId] ?? 1.0;
  let mult = base;

  const atkSkills = (options.attackerSkillIds || []).map((id) => UNIT_SKILLS[id]).filter(Boolean);
  for (const sk of atkSkills) {
    if (sk.effects?.bonusVsUnit?.[defenderId]) {
      mult += sk.effects.bonusVsUnit[defenderId];
    }
  }

  const defSkills = (options.defenderSkillIds || []).map((id) => UNIT_SKILLS[id]).filter(Boolean);
  for (const sk of defSkills) {
    if (sk.effects?.damageTakenMultVs?.[attackerId]) {
      mult *= sk.effects.damageTakenMultVs[attackerId];
    }
  }

  const defUnit = UNIT_TYPES[defenderId];
  if (defUnit?.stats?.defenseVsUnits && attackerId !== 'WALL') {
    mult /= defUnit.stats.defenseVsUnits;
  }

  if (options.isDefenderInCity && defUnit?.stats?.wallDefenseBonus) {
    mult /= 1 + defUnit.stats.wallDefenseBonus;
  }

  return Math.round(Math.max(0.4, Math.min(2.4, mult)) * 100) / 100;
}

/**
 * Kiểm tra có thể gắn thêm 1 kỹ năng vào Tướng / Binh chủng hay không.
 */
export function canEquipSkill({ entityType, entityId, equippedIds = [], skillId, unlockedSlots = 0, maxSkillTier = 2 }) {
  if (equippedIds.includes(skillId)) return { ok: false, reason: 'Kỹ năng này đã được trang bị.' };
  if (equippedIds.length >= unlockedSlots) return { ok: false, reason: `Đã hết ô kỹ năng trống (${unlockedSlots} ô).` };

  const skill = entityType === 'GENERAL' ? GENERAL_SKILLS[skillId] : UNIT_SKILLS[skillId];
  if (!skill) return { ok: false, reason: 'Kỹ năng không tồn tại.' };
  if (skill.tier > maxSkillTier) return { ok: false, reason: `Cần mở khóa kỹ năng bậc ${skill.tier}.` };
  if (entityType === 'UNIT' && skill.unitId !== entityId) {
    return { ok: false, reason: 'Kỹ năng này không thuộc binh chủng đã chọn.' };
  }
  return { ok: true };
}

export function pickRandomRulerName() {
  return RANDOM_RULER_NAMES[Math.floor(Math.random() * RANDOM_RULER_NAMES.length)];
}
