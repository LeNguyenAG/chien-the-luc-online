/**
 * DỮ LIỆU LÕI CHIẾN TRANH (WARFARE DATA) — CHIẾN THẾ LỰC
 * Bao gồm: Lộ trình mở khóa theo Chương, 4 Binh chủng khắc chế, Trại tài nguyên dọc đường,
 * và Hệ thống Kỹ năng có giới hạn ô học (Slots).
 *
 * Chỉ chứa dữ liệu & công thức thuần túy (chưa can thiệp giao diện hay vòng lặp trận đánh).
 */

import { tr } from '../i18n/runtime.js';

export const RANDOM_RULER_NAMES = Object.freeze([
  "Meng Huo",
  "Meng You",
  "Zhu Rong",
  "Tao Qian",
  "Sun Jian",
  "Liu Biao",
  "Ma Teng",
  "Gongsun Zan",
  "Lu Bu",
  "Yuan Shao",
  "Zhang Lu",
  "Shi Xie",
  "Huang Zu",
  "Kong Rong",
  "Han Sui",
  "Zhang Xiu",
  "Li Yan",
  "Yan Baihu",
  "Wang Lang",
  "Wu Ju",
]);

// ============================================================================
// 1. LỘ TRÌNH MỞ KHÓA THEO CHƯƠNG (khớp với campaign.data.js)
// ============================================================================

export const WARFARE_UNLOCK_ROADMAP = Object.freeze([
  {
    chapterRequired: 0,
    stageRequired: null,
    get title() { return tr('data.warfare.roadmap.0.title', "Nanman Origins"); },
    get summary() { return tr('data.warfare.roadmap.0.summary', "Core forces to learn the ropes of jungle warfare."); },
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
    get title() { return tr('data.warfare.roadmap.1.title', "Chapter 1 Clear · Lord of Nanman"); },
    get summary() { return tr('data.warfare.roadmap.1.summary', "Unlocks your Warlord (custom or random name), first skill slot, and basic resource outposts."); },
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
    get title() { return tr('data.warfare.roadmap.2.title', "Chapter 2 Clear · Southwest Reach"); },
    get summary() { return tr('data.warfare.roadmap.2.summary', "Unlocks Vanguard General, swift Cavalry unit, and Horse Pasture outpost."); },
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
    get title() { return tr('data.warfare.roadmap.3.title', "Chapter 3 Clear · Jiangnan Hegemon"); },
    get summary() { return tr('data.warfare.roadmap.3.summary', "Unlocks Deputy Generals 1 & 2, Siege unit, 2nd skill slot, and Timber Workshop."); },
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
    get title() { return tr('data.warfare.roadmap.4.title', "Chapter 4 Clear · Northern March"); },
    get summary() { return tr('data.warfare.roadmap.4.summary', "Unlocks Logistics & Grand General, 3rd (max) skill slot, and Tier 2 skills."); },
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
    get title() { return tr('data.warfare.roadmap.5.title', "Chapter 5 Clear · Son of Heaven"); },
    get summary() { return tr('data.warfare.roadmap.5.summary', "Unlocks the Unified Emperor title (+5% all stats in replays and free skirmishes)."); },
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
  CHU_CONG: { chapter: 1, get roleName() { return tr('data.warfare.role.CHU_CONG', "Warlord"); }, customizableName: true },
  TIEN_PHONG: { chapter: 2, get roleName() { return tr('data.warfare.role.TIEN_PHONG', "Vanguard General"); }, customizableName: false },
  PHO_TUONG_1: { chapter: 3, get roleName() { return tr('data.warfare.role.PHO_TUONG_1', "Deputy General (Defense)"); }, customizableName: false },
  PHO_TUONG_2: { chapter: 3, get roleName() { return tr('data.warfare.role.PHO_TUONG_2', "Deputy General (Medic)"); }, customizableName: false },
  HAU_UNG: { chapter: 4, get roleName() { return tr('data.warfare.role.HAU_UNG', "Logistics General"); }, customizableName: false },
  DAI_TUONG: { chapter: 4, get roleName() { return tr('data.warfare.role.DAI_TUONG', "Grand General"); }, customizableName: false },
});

// ============================================================================
// 2. HỆ THỐNG 4 BINH CHỦNG KHẮC CHẾ & LÍNH CÔNG THÀNH
// ============================================================================

export const UNIT_TYPES = Object.freeze({
  ARCHER: {
    id: 'ARCHER',
    get name() { return tr('data.warfare.unit.ARCHER.name', "Archer"); },
    icon: '🏹',
    color: '#52a8d8',
    unlockChapter: 0,
    role: 'RANGED_DEFENDER',
    get summary() { return tr('data.warfare.unit.ARCHER.summary', "Counters Cavalry, countered by shielded Infantry, excels at city defense."); },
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
    get name() { return tr('data.warfare.unit.INFANTRY.name', "Infantry"); },
    icon: '🛡️',
    color: '#d89b2d',
    unlockChapter: 0,
    role: 'FRONTLINE_SHIELD',
    get summary() { return tr('data.warfare.unit.INFANTRY.summary', "Counters Archers with heavy shields, countered by Cavalry, solid in sieges."); },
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
    get name() { return tr('data.warfare.unit.CAVALRY.name', "Cavalry"); },
    icon: '🐎',
    color: '#e0624c',
    unlockChapter: 2,
    role: 'FAST_FLANKER',
    get summary() { return tr('data.warfare.unit.CAVALRY.summary', "Counters Infantry, countered by Archers, fastest march speed."); },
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
    get name() { return tr('data.warfare.unit.SIEGE.name', "Siege"); },
    icon: '💣',
    color: '#9c78d8',
    unlockChapter: 3,
    role: 'WALL_BREAKER',
    get summary() { return tr('data.warfare.unit.SIEGE.summary', "Very slow and fragile against troops, but shreds city walls."); },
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
    get name() { return tr('data.warfare.outpost.KHO_LUONG.name', "Granary"); },
    icon: '🌾',
    color: '#d9b552',
    unlockChapter: 0,
    captureCostTroops: 12,
    get summary() { return tr('data.warfare.outpost.KHO_LUONG.summary', "Raises carried grain capacity and reduces upkeep on long marches."); },
    effects: {
      grainCapacityBonus: 400,
      grainRegenPerSec: 9,
      grainUpkeepMult: 0.9,
    },
  },
  CANH_DONG_TRE: {
    id: 'CANH_DONG_TRE',
    get name() { return tr('data.warfare.outpost.CANH_DONG_TRE.name', "Bamboo Grove"); },
    icon: '🎋',
    color: '#59b578',
    unlockChapter: 0,
    captureCostTroops: 14,
    get summary() { return tr('data.warfare.outpost.CANH_DONG_TRE.summary', "Abundant bamboo for bows and arrows; boosts Archer production."); },
    effects: {
      productionBonus: { ARCHER: 0.28 },
    },
  },
  RUNG_SAN: {
    id: 'RUNG_SAN',
    get name() { return tr('data.warfare.outpost.RUNG_SAN.name', "Hunting Forest"); },
    icon: '🦌',
    color: '#4e8f5a',
    unlockChapter: 1,
    captureCostTroops: 15,
    get summary() { return tr('data.warfare.outpost.RUNG_SAN.summary', "Supplies fresh rations; slightly boosts troop regen and attack."); },
    effects: {
      grainRegenPerSec: 6,
      globalRegenPct: 0.08,
      attackBonus: 0.04,
    },
  },
  QUANG_SAT: {
    id: 'QUANG_SAT',
    get name() { return tr('data.warfare.outpost.QUANG_SAT.name', "Iron Mine"); },
    icon: '⛏️',
    color: '#8f9aa6',
    unlockChapter: 1,
    captureCostTroops: 18,
    get summary() { return tr('data.warfare.outpost.QUANG_SAT.summary', "Supplies steel for armor and weapons; boosts Infantry & Siege production."); },
    effects: {
      productionBonus: { INFANTRY: 0.25, SIEGE: 0.15 },
      defenseBonus: 0.04,
    },
  },
  THAO_NGUYEN_NGUA: {
    id: 'THAO_NGUYEN_NGUA',
    get name() { return tr('data.warfare.outpost.THAO_NGUYEN_NGUA.name', "Horse Pasture"); },
    icon: '🐎',
    color: '#c9884a',
    unlockChapter: 2,
    captureCostTroops: 20,
    get summary() { return tr('data.warfare.outpost.THAO_NGUYEN_NGUA.summary', "Wide warhorse grazing grounds; greatly boosts Cavalry production."); },
    effects: {
      productionBonus: { CAVALRY: 0.3 },
      marchSpeedPct: 0.06,
    },
  },
  Y_XA_DA_CHIEN: {
    id: 'Y_XA_DA_CHIEN',
    get name() { return tr('data.warfare.outpost.Y_XA_DA_CHIEN.name', "Field Infirmary"); },
    icon: '⛺',
    color: '#59c4a8',
    unlockChapter: 2,
    captureCostTroops: 18,
    isCustom: true,
    get summary() { return tr('data.warfare.outpost.Y_XA_DA_CHIEN.summary', "Reduces nearby troop casualties and speeds up wounded general recovery."); },
    effects: {
      casualtyReductionPct: 0.12,
      generalHealMult: 1.5,
      radius: 360,
    },
  },
  XUONG_MOC: {
    id: 'XUONG_MOC',
    get name() { return tr('data.warfare.outpost.XUONG_MOC.name', "Timber Workshop"); },
    icon: '🪵',
    color: '#a87042',
    unlockChapter: 3,
    captureCostTroops: 22,
    get summary() { return tr('data.warfare.outpost.XUONG_MOC.summary', "Crafts catapults and siege gear; speeds Siege training and cuts build costs."); },
    effects: {
      trainSpeedBonus: { SIEGE: 0.35 },
      buildCostMult: 0.85,
    },
  },
  DAI_QUAN_SAT: {
    id: 'DAI_QUAN_SAT',
    get name() { return tr('data.warfare.outpost.DAI_QUAN_SAT.name', "Watchtower"); },
    icon: '🔥',
    color: '#e67e45',
    unlockChapter: 3,
    captureCostTroops: 16,
    isCustom: true,
    get summary() { return tr('data.warfare.outpost.DAI_QUAN_SAT.summary', "Expands fog-of-war vision and speeds up reinforcement marches."); },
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
  ATTACK: { id: 'ATTACK', get label() { return tr('data.warfare.cat.ATTACK', "Attack"); }, color: '#ef4444' },
  DEFENSE: { id: 'DEFENSE', get label() { return tr('data.warfare.cat.DEFENSE', "Defense"); }, color: '#3b82f6' },
  WEATHER: { id: 'WEATHER', get label() { return tr('data.warfare.cat.WEATHER', "Weather"); }, color: '#f59e0b' },
  TERRAIN: { id: 'TERRAIN', get label() { return tr('data.warfare.cat.TERRAIN', "Terrain"); }, color: '#10b981' },
});

export const SKILL_ROLE_META = Object.freeze({
  CHU_CONG: { id: 'CHU_CONG', get label() { return tr('data.warfare.roleFocus.CHU_CONG', "Warlord"); }, color: '#f59e0b' },
  TIEN_PHONG: { id: 'TIEN_PHONG', get label() { return tr('data.warfare.roleFocus.TIEN_PHONG', "Vanguard"); }, color: '#ef4444' },
  PHO_TUONG: { id: 'PHO_TUONG', get label() { return tr('data.warfare.roleFocus.PHO_TUONG', "Deputy"); }, color: '#38bdf8' },
  HAU_CAN: { id: 'HAU_CAN', get label() { return tr('data.warfare.roleFocus.HAU_CAN', "Logistics"); }, color: '#a855f7' },
});

export const SKILL_TAG_META = Object.freeze({
  SUN: { get label() { return tr('data.warfare.tag.SUN', "Sun"); }, color: '#fb923c', bg: 'rgba(251, 146, 60, 0.18)' },
  FIRE: { get label() { return tr('data.warfare.tag.FIRE', "Fire"); }, color: '#f97316', bg: 'rgba(249, 115, 22, 0.2)' },
  WIND: { get label() { return tr('data.warfare.tag.WIND', "Wind"); }, color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.18)' },
  RAIN: { get label() { return tr('data.warfare.tag.RAIN', "Rain"); }, color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.18)' },
  RIVER: { get label() { return tr('data.warfare.tag.RIVER', "River"); }, color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.18)' },
  FOG: { get label() { return tr('data.warfare.tag.FOG', "Fog"); }, color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.2)' },
  SNOW: { get label() { return tr('data.warfare.tag.SNOW', "Snow"); }, color: '#bae6fd', bg: 'rgba(186, 230, 253, 0.18)' },
  FOREST: { get label() { return tr('data.warfare.tag.FOREST', "Forest"); }, color: '#4ade80', bg: 'rgba(74, 222, 128, 0.18)' },
  MOUNTAIN: { get label() { return tr('data.warfare.tag.MOUNTAIN', "Mountain"); }, color: '#d6b48a', bg: 'rgba(180, 142, 98, 0.2)' },
  PLAINS: { get label() { return tr('data.warfare.tag.PLAINS', "Plains"); }, color: '#facc15', bg: 'rgba(250, 204, 21, 0.18)' },
  FORTRESS: { get label() { return tr('data.warfare.tag.FORTRESS', "Fortress"); }, color: '#fca5a5', bg: 'rgba(248, 113, 113, 0.18)' },
});

export const GENERAL_SKILLS = Object.freeze({
  TRI_THUONG: {
    id: 'TRI_THUONG',
    get name() { return tr('data.warfare.gskill.TRI_THUONG.name', "Field Medicine"); },
    icon: '💚',
    tier: 1,
    category: 'DEFENSE',
    roleFocus: 'HAU_CAN',
    tags: ['FORTRESS', 'RAIN'],
    learnCostGold: 140,
    get summary() { return tr('data.warfare.gskill.TRI_THUONG.summary', "Reduces troop casualties by 15% in battles led by this general."); },
    effects: { casualtyReductionPct: 0.15 },
  },
  HANH_QUAN_CAP_TOC: {
    id: 'HANH_QUAN_CAP_TOC',
    get name() { return tr('data.warfare.gskill.HANH_QUAN_CAP_TOC.name', "Forced March"); },
    icon: '⚡',
    tier: 1,
    category: 'TERRAIN',
    roleFocus: 'TIEN_PHONG',
    tags: ['PLAINS'],
    learnCostGold: 150,
    get summary() { return tr('data.warfare.gskill.HANH_QUAN_CAP_TOC.summary', "Increases march speed of the entire led army by 14%."); },
    effects: { marchSpeedPct: 0.14 },
  },
  TRAN_THU: {
    id: 'TRAN_THU',
    get name() { return tr('data.warfare.gskill.TRAN_THU.name', "Garrison Hold"); },
    icon: '🏰',
    tier: 1,
    category: 'DEFENSE',
    roleFocus: 'PHO_TUONG',
    tags: ['FORTRESS', 'MOUNTAIN'],
    learnCostGold: 150,
    get summary() { return tr('data.warfare.gskill.TRAN_THU.summary', "Increases city defense by 16% while this general is stationed there."); },
    effects: { garrisonDefensePct: 0.16 },
  },
  TAI_LUONG: {
    id: 'TAI_LUONG',
    get name() { return tr('data.warfare.gskill.TAI_LUONG.name', "Quartermaster"); },
    icon: '🎒',
    tier: 1,
    category: 'WEATHER',
    roleFocus: 'HAU_CAN',
    tags: ['SUN', 'SNOW'],
    learnCostGold: 130,
    get summary() { return tr('data.warfare.gskill.TAI_LUONG.summary', "Cuts grain upkeep by 18% while marching and garrisoning."); },
    effects: { grainUpkeepMult: 0.82 },
  },
  DOT_PHA: {
    id: 'DOT_PHA',
    get name() { return tr('data.warfare.gskill.DOT_PHA.name', "Wallbreaker"); },
    icon: '🔨',
    tier: 2,
    category: 'ATTACK',
    roleFocus: 'TIEN_PHONG',
    tags: ['FORTRESS'],
    learnCostGold: 320,
    get summary() { return tr('data.warfare.gskill.DOT_PHA.summary', "Increases damage to city walls by 18% when leading a siege."); },
    effects: { wallDamagePct: 0.18 },
  },
  PHUC_KICH: {
    id: 'PHUC_KICH',
    get name() { return tr('data.warfare.gskill.PHUC_KICH.name', "Ambush"); },
    icon: '🌿',
    tier: 2,
    category: 'TERRAIN',
    roleFocus: 'TIEN_PHONG',
    tags: ['FOREST', 'FOG'],
    learnCostGold: 340,
    get summary() { return tr('data.warfare.gskill.PHUC_KICH.summary', "Increases damage by 20% when intercepting enemy marches on the road."); },
    effects: { ambushDamagePct: 0.2 },
  },
  CO_VU: {
    id: 'CO_VU',
    get name() { return tr('data.warfare.gskill.CO_VU.name', "Rally"); },
    icon: '🚩',
    tier: 2,
    category: 'ATTACK',
    roleFocus: 'CHU_CONG',
    tags: ['SUN', 'PLAINS'],
    learnCostGold: 360,
    get summary() { return tr('data.warfare.gskill.CO_VU.summary', "Increases attack by 12% for all units marching with this general."); },
    effects: { attackPct: 0.12 },
  },
  CHIEU_MO: {
    id: 'CHIEU_MO',
    get name() { return tr('data.warfare.gskill.CHIEU_MO.name', "Conscript"); },
    icon: '📣',
    tier: 2,
    category: 'DEFENSE',
    roleFocus: 'CHU_CONG',
    tags: ['FORTRESS'],
    learnCostGold: 350,
    get summary() { return tr('data.warfare.gskill.CHIEU_MO.summary', "Increases troop regen by 15% in the city this general guards."); },
    effects: { garrisonRegenPct: 0.15 },
  },
  MUON_GIO_DONG: {
    id: 'MUON_GIO_DONG',
    get name() { return tr('data.warfare.gskill.MUON_GIO_DONG.name', "Borrow East Wind"); },
    icon: '🔥',
    tier: 2,
    category: 'WEATHER',
    roleFocus: 'CHU_CONG',
    tags: ['WIND', 'SUN', 'FIRE'],
    learnCostGold: 420,
    get summary() { return tr('data.warfare.gskill.MUON_GIO_DONG.summary', "Red Cliffs combo: amplifies Fire Arrow & Fire Oil Shot damage by +25% army-wide."); },
    effects: { fireSynergyPct: 0.25, attackPct: 0.08 },
  },
  THUY_CHIEN_DAI_SU: {
    id: 'THUY_CHIEN_DAI_SU',
    get name() { return tr('data.warfare.gskill.THUY_CHIEN_DAI_SU.name', "River Admiral"); },
    icon: '🌊',
    tier: 2,
    category: 'WEATHER',
    roleFocus: 'PHO_TUONG',
    tags: ['RAIN', 'RIVER'],
    learnCostGold: 340,
    get summary() { return tr('data.warfare.gskill.THUY_CHIEN_DAI_SU.summary', "+25% river crossing speed and +12% attack when fighting in Rain."); },
    effects: { riverSpeedPct: 0.25, attackPctInRain: 0.12 },
  },
  SON_LAM_CHI_VUONG: {
    id: 'SON_LAM_CHI_VUONG',
    get name() { return tr('data.warfare.gskill.SON_LAM_CHI_VUONG.name', "Lord of the Wilds"); },
    icon: '⛰️',
    tier: 2,
    category: 'TERRAIN',
    roleFocus: 'TIEN_PHONG',
    tags: ['FOREST', 'MOUNTAIN'],
    learnCostGold: 360,
    get summary() { return tr('data.warfare.gskill.SON_LAM_CHI_VUONG.summary', "+15% attack & halves speed penalties when marching through Forests and Mountains."); },
    effects: { terrainAttackPct: 0.15, terrainPenaltyMult: 0.5 },
  },
  KHO_LUONG_DA_CHIEN: {
    id: 'KHO_LUONG_DA_CHIEN',
    get name() { return tr('data.warfare.gskill.KHO_LUONG_DA_CHIEN.name', "Field Supply Train"); },
    icon: '🌾',
    tier: 1,
    category: 'WEATHER',
    roleFocus: 'HAU_CAN',
    tags: ['SNOW', 'RAIN', 'SUN'],
    learnCostGold: 220,
    get summary() { return tr('data.warfare.gskill.KHO_LUONG_DA_CHIEN.summary', "+30% carried grain on march and -15% attrition in harsh weather."); },
    effects: { carryGrainPct: 0.3, grainUpkeepMult: 0.85 },
  },
});

export const UNIT_SKILLS = Object.freeze({
  // ===== CUNG THỦ (5 kỹ năng) =====
  HOA_CONG: {
    id: 'HOA_CONG',
    unitId: 'ARCHER',
    get name() { return tr('data.warfare.uskill.HOA_CONG.name', "Fire Arrows"); },
    icon: '🔥',
    tier: 1,
    category: 'WEATHER',
    tags: ['SUN', 'WIND', 'FIRE'],
    learnCostGold: 180,
    get summary() { return tr('data.warfare.uskill.HOA_CONG.summary', "Burns fiercely in Sun/Wind (+24% ATK, +35% vs Siege), weaker in Rain (-12%)."); },
    effects: { attackPct: 0.14, bonusVsUnit: { SIEGE: 0.35 }, weatherMod: { QUANG_DANG: 0.1, GIO_DONG: 0.18, MUA_PHUN: -0.12 } },
  },
  UNG_NHAN: {
    id: 'UNG_NHAN',
    unitId: 'ARCHER',
    get name() { return tr('data.warfare.uskill.UNG_NHAN.name', "Eagle Eye"); },
    icon: '🦅',
    tier: 1,
    category: 'WEATHER',
    tags: ['FOG'],
    learnCostGold: 190,
    get summary() { return tr('data.warfare.uskill.UNG_NHAN.summary', "Pierces haze: keeps full range & damage in Fog / Sandstorm (+10% ATK)."); },
    effects: { attackPct: 0.1, ignoreFogPenalty: true },
  },
  MUA_TEN: {
    id: 'MUA_TEN',
    unitId: 'ARCHER',
    get name() { return tr('data.warfare.uskill.MUA_TEN.name', "Arrow Volley"); },
    icon: '🌧️',
    tier: 2,
    category: 'ATTACK',
    tags: ['FORTRESS'],
    learnCostGold: 360,
    get summary() { return tr('data.warfare.uskill.MUA_TEN.summary', "+18% defense when firing from city walls and +16% damage vs Cavalry."); },
    effects: { wallDefensePct: 0.18, bonusVsUnit: { CAVALRY: 0.16 } },
  },
  DOC_TIEN: {
    id: 'DOC_TIEN',
    unitId: 'ARCHER',
    get name() { return tr('data.warfare.uskill.DOC_TIEN.name', "Poison Arrows"); },
    icon: '☠️',
    tier: 2,
    category: 'TERRAIN',
    tags: ['FOREST'],
    learnCostGold: 370,
    get summary() { return tr('data.warfare.uskill.DOC_TIEN.summary', "Venom drains enemies over time (+14% bonus damage, extra +10% in Forests)."); },
    effects: { attackPct: 0.14, poisonDotPct: 0.08, terrainBonus: { RUNG: 0.1 } },
  },
  XUYEN_GIAP: {
    id: 'XUYEN_GIAP',
    unitId: 'ARCHER',
    get name() { return tr('data.warfare.uskill.XUYEN_GIAP.name', "Armor Piercer"); },
    icon: '🎯',
    tier: 2,
    category: 'ATTACK',
    tags: ['FORTRESS'],
    learnCostGold: 380,
    get summary() { return tr('data.warfare.uskill.XUYEN_GIAP.summary', "Halves counter penalty against shielded Infantry (+12% multiplier)."); },
    effects: { bonusVsUnit: { INFANTRY: 0.12 } },
  },

  // ===== BỘ BINH (5 kỹ năng) =====
  TRAN_KHIEN: {
    id: 'TRAN_KHIEN',
    unitId: 'INFANTRY',
    get name() { return tr('data.warfare.uskill.TRAN_KHIEN.name', "Shield Wall"); },
    icon: '🛡️',
    tier: 1,
    category: 'DEFENSE',
    tags: ['FORTRESS'],
    learnCostGold: 180,
    get summary() { return tr('data.warfare.uskill.TRAN_KHIEN.summary', "Reduces damage taken from Archers and wall crossbows by 24%."); },
    effects: { damageTakenMultVs: { ARCHER: 0.76 }, turretDamageMult: 0.78 },
  },
  VUNG_NHU_BAN_THACH: {
    id: 'VUNG_NHU_BAN_THACH',
    unitId: 'INFANTRY',
    get name() { return tr('data.warfare.uskill.VUNG_NHU_BAN_THACH.name', "Unshakable Rock"); },
    icon: '🪨',
    tier: 1,
    category: 'TERRAIN',
    tags: ['MOUNTAIN', 'FOREST', 'FORTRESS'],
    learnCostGold: 210,
    get summary() { return tr('data.warfare.uskill.VUNG_NHU_BAN_THACH.summary', "+22% defense when holding Mountain, Forest, or Fortress terrain."); },
    effects: { defensePct: 0.12, terrainDefense: { NUI: 0.22, RUNG: 0.18 } },
  },
  CHONG_LAY: {
    id: 'CHONG_LAY',
    unitId: 'INFANTRY',
    get name() { return tr('data.warfare.uskill.CHONG_LAY.name', "Mud Striders"); },
    icon: '🥾',
    tier: 1,
    category: 'WEATHER',
    tags: ['RAIN', 'RIVER'],
    learnCostGold: 200,
    get summary() { return tr('data.warfare.uskill.CHONG_LAY.summary', "Ignores Rain/mud march slowdowns and gains +12% river crossing speed."); },
    effects: { ignoreRainSlow: true, speedPct: 0.08 },
  },
  GIAO_DAI: {
    id: 'GIAO_DAI',
    unitId: 'INFANTRY',
    get name() { return tr('data.warfare.uskill.GIAO_DAI.name', "Long Pikes"); },
    icon: '🔱',
    tier: 2,
    category: 'DEFENSE',
    tags: ['PLAINS'],
    learnCostGold: 360,
    get summary() { return tr('data.warfare.uskill.GIAO_DAI.summary', "Halts Cavalry charges, adding +15% multiplier when fighting Cavalry."); },
    effects: { bonusVsUnit: { CAVALRY: 0.15 } },
  },
  XUNG_PHONG: {
    id: 'XUNG_PHONG',
    unitId: 'INFANTRY',
    get name() { return tr('data.warfare.uskill.XUNG_PHONG.name', "Breach Assault"); },
    icon: '⚔️',
    tier: 2,
    category: 'ATTACK',
    tags: ['FORTRESS'],
    learnCostGold: 340,
    get summary() { return tr('data.warfare.uskill.XUNG_PHONG.summary', "+18% damage when storming city walls and +6% march speed."); },
    effects: { wallDamagePct: 0.18, speedPct: 0.06 },
  },

  // ===== KỴ BINH (5 kỹ năng) =====
  DOT_KICH: {
    id: 'DOT_KICH',
    unitId: 'CAVALRY',
    get name() { return tr('data.warfare.uskill.DOT_KICH.name', "Thunder Charge"); },
    icon: '⚡',
    tier: 1,
    category: 'WEATHER',
    tags: ['SUN', 'PLAINS'],
    learnCostGold: 220,
    get summary() { return tr('data.warfare.uskill.DOT_KICH.summary', "Bursts +28% damage on first contact in Sun or on open Plains."); },
    effects: { firstStrikePct: 0.28, attackPct: 0.08 },
  },
  PHI_MA: {
    id: 'PHI_MA',
    unitId: 'CAVALRY',
    get name() { return tr('data.warfare.uskill.PHI_MA.name', "Pursuit"); },
    icon: '🐎',
    tier: 1,
    category: 'TERRAIN',
    tags: ['PLAINS'],
    learnCostGold: 240,
    get summary() { return tr('data.warfare.uskill.PHI_MA.summary', "+16% speed across open ground and evades 10% of incoming arrow damage."); },
    effects: { speedPct: 0.16, damageTakenMultVs: { ARCHER: 0.9 } },
  },
  KY_BINH_RUNG_SAU: {
    id: 'KY_BINH_RUNG_SAU',
    unitId: 'CAVALRY',
    get name() { return tr('data.warfare.uskill.KY_BINH_RUNG_SAU.name', "Woodland Riders"); },
    icon: '🌲',
    tier: 2,
    category: 'TERRAIN',
    tags: ['FOREST', 'FOG'],
    learnCostGold: 390,
    get summary() { return tr('data.warfare.uskill.KY_BINH_RUNG_SAU.summary', "Cuts Forest speed penalty by 60% and adds +12% ambush damage in Fog."); },
    effects: { forestPenaltyMult: 0.4, attackPct: 0.1 },
  },
  PHAN_CONG: {
    id: 'PHAN_CONG',
    unitId: 'CAVALRY',
    get name() { return tr('data.warfare.uskill.PHAN_CONG.name', "Counter-Charge"); },
    icon: '🔄',
    tier: 2,
    category: 'DEFENSE',
    tags: ['PLAINS'],
    learnCostGold: 380,
    get summary() { return tr('data.warfare.uskill.PHAN_CONG.summary', "Wheels around to strike back: -14% damage taken and reflects 18% when intercepted."); },
    effects: { counterReflectPct: 0.18, defensePct: 0.1 },
  },
  CAN_QUET: {
    id: 'CAN_QUET',
    unitId: 'CAVALRY',
    get name() { return tr('data.warfare.uskill.CAN_QUET.name', "Sweep"); },
    icon: '🌪️',
    tier: 2,
    category: 'ATTACK',
    tags: ['SUN'],
    learnCostGold: 420,
    get summary() { return tr('data.warfare.uskill.CAN_QUET.summary', "+18% damage against Infantry and Siege units in open clashes."); },
    effects: { bonusVsUnit: { INFANTRY: 0.18, SIEGE: 0.18 } },
  },

  // ===== CÔNG THÀNH (5 kỹ năng) =====
  PHAO_DA_NANG: {
    id: 'PHAO_DA_NANG',
    unitId: 'SIEGE',
    get name() { return tr('data.warfare.uskill.PHAO_DA_NANG.name', "Heavy Trebuchet"); },
    icon: '🪨',
    tier: 1,
    category: 'ATTACK',
    tags: ['FORTRESS'],
    learnCostGold: 260,
    get summary() { return tr('data.warfare.uskill.PHAO_DA_NANG.summary', "Adds +35% bonus damage against city walls and fortifications."); },
    effects: { wallDamagePct: 0.35 },
  },
  DAN_DAU_LUA: {
    id: 'DAN_DAU_LUA',
    unitId: 'SIEGE',
    get name() { return tr('data.warfare.uskill.DAN_DAU_LUA.name', "Fire Oil Shot"); },
    icon: '💣',
    tier: 1,
    category: 'WEATHER',
    tags: ['SUN', 'WIND', 'FIRE'],
    learnCostGold: 290,
    get summary() { return tr('data.warfare.uskill.DAN_DAU_LUA.summary', "Shatters walls rapidly (+48% in Sun or East Wind), weaker in Rain."); },
    effects: { wallDamagePct: 0.42, weatherMod: { QUANG_DANG: 0.15, GIO_DONG: 0.25, MUA_PHUN: -0.2 } },
  },
  GIAP_GO: {
    id: 'GIAP_GO',
    unitId: 'SIEGE',
    get name() { return tr('data.warfare.uskill.GIAP_GO.name', "Ironclad Mantlet"); },
    icon: '🪵',
    tier: 2,
    category: 'DEFENSE',
    tags: ['RAIN', 'FORTRESS'],
    learnCostGold: 400,
    get summary() { return tr('data.warfare.uskill.GIAP_GO.summary', "Reinforced shields cut damage from Archers and towers by 28%."); },
    effects: { damageTakenMultVs: { ARCHER: 0.72 }, turretDamageMult: 0.72 },
  },
  BANH_XE_SAT: {
    id: 'BANH_XE_SAT',
    unitId: 'SIEGE',
    get name() { return tr('data.warfare.uskill.BANH_XE_SAT.name', "Reinforced Wheels"); },
    icon: '⚙️',
    tier: 2,
    category: 'TERRAIN',
    tags: ['RAIN', 'MOUNTAIN'],
    learnCostGold: 420,
    get summary() { return tr('data.warfare.uskill.BANH_XE_SAT.summary', "+25% march speed and less slowdown on dirt roads or in Rain."); },
    effects: { speedPct: 0.25, ignoreRainSlow: true },
  },
  DAO_HAM: {
    id: 'DAO_HAM',
    unitId: 'SIEGE',
    get name() { return tr('data.warfare.uskill.DAO_HAM.name', "Siege Sapping"); },
    icon: '⛏️',
    tier: 2,
    category: 'TERRAIN',
    tags: ['MOUNTAIN', 'FOG'],
    learnCostGold: 440,
    get summary() { return tr('data.warfare.uskill.DAO_HAM.summary', "Pierces 22% of wall armor when aided by Fog or Mountain terrain."); },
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
  if (equippedIds.includes(skillId)) return { ok: false, reason: tr('data.warfare.err.equipped', 'This skill is already equipped.') };
  if (equippedIds.length >= unlockedSlots) return { ok: false, reason: tr('data.warfare.err.noSlots', 'No empty skill slots left ({slots} slots).', { slots: unlockedSlots }) };

  const skill = entityType === 'GENERAL' ? GENERAL_SKILLS[skillId] : UNIT_SKILLS[skillId];
  if (!skill) return { ok: false, reason: tr('data.warfare.err.notFound', 'Skill does not exist.') };
  if (skill.tier > maxSkillTier) return { ok: false, reason: tr('data.warfare.err.needTier', 'Requires unlocking Tier {tier} skills.', { tier: skill.tier }) };
  if (entityType === 'UNIT' && skill.unitId !== entityId) {
    return { ok: false, reason: tr('data.warfare.err.wrongUnit', 'This skill does not belong to the selected unit.') };
  }
  return { ok: true };
}

export function pickRandomRulerName() {
  const list = tr('data.warfare.rulers', "Meng Huo|Meng You|Zhu Rong|Tao Qian|Sun Jian|Liu Biao|Ma Teng|Gongsun Zan|Lu Bu|Yuan Shao|Zhang Lu|Shi Xie|Huang Zu|Kong Rong|Han Sui|Zhang Xiu|Li Yan|Yan Baihu|Wang Lang|Wu Ju").split('|');
  return list[Math.floor(Math.random() * list.length)];
}
