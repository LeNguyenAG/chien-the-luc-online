/**
 * DỮ LIỆU CỐT TRUYỆN (CAMPAIGN MODE) — CHIẾN THẾ LỰC
 * Khởi nguồn từ Nam Man (NAM_MAN), mở rộng tuần tự ra toàn bộ 22 vùng đất trên bản đồ Tam Quốc.
 *
 * Quy ước liên kết:
 * - territoryId khớp trực tiếp với `code` trong `ARENA_REGIONS` (src/offline/arena.rules.js)
 *   và `threeKingdomsMap.js` / cột `thanh.chau` trong `database/minigame2_schema.sql`.
 * - biome khớp với key trong `BATTLEFIELD_BIOMES` (src/data/battlefieldBiomes.js).
 * - generals khớp với key trong `generalsCatalog` (CHU_CONG, DAI_TUONG, TIEN_PHONG,
 *   PHO_TUONG_1, PHO_TUONG_2, HAU_UNG).
 * - aiExp khớp với `evaluateAiExperience()` trong `src/data/arenaEngine.js` (0-1, 2-4, 5-8, >=9).
 */

import { tr } from '../i18n/runtime.js';

export const CAMPAIGN_START_TERRITORY = 'NAM_MAN';

export const CAMPAIGN_ECONOMY = Object.freeze({
  replayGoldRatio: 0.35, // Thưởng vàng khi đánh lại ải đã qua (tránh farm quá dễ)
  starBonusRatio: Object.freeze({ 1: 0, 2: 0.1, 3: 0.2 }), // Thưởng thêm theo số sao
  maxLevel: 25,
  citadelMaxLevel: 20,
  troopUpgrades: Object.freeze({
    attack: Object.freeze({
      key: 'attack',
      get name() { return tr('data.campaign.econ.attackName', "Weapon Forging"); },
      get description() { return tr('data.campaign.econ.attackDesc', "+3.5% attack in field battles and sieges per level."); },
      baseCost: 85,
      growthEarly: 1.36,
      growthLate: 1.48,
      bonusPerLevel: 0.035,
      unit: 'pct',
    }),
    defense: Object.freeze({
      key: 'defense',
      get name() { return tr('data.campaign.econ.defenseName', "Armor & Shields"); },
      get description() { return tr('data.campaign.econ.defenseDesc', "+3.5% fortress defense and lower casualties per level."); },
      baseCost: 85,
      growthEarly: 1.36,
      growthLate: 1.48,
      bonusPerLevel: 0.035,
      unit: 'pct',
    }),
    regen: Object.freeze({
      key: 'regen',
      get name() { return tr('data.campaign.econ.regenName', "Provisions & Levy"); },
      get description() { return tr('data.campaign.econ.regenDesc', "+4% troop regen per second and +2 reserve troops per level."); },
      baseCost: 85,
      growthEarly: 1.36,
      growthLate: 1.48,
      bonusPerLevel: 0.04,
      reservePerLevel: 2,
      unit: 'pct',
    }),
  }),
  generalUpgrade: Object.freeze({
    get name() { return tr('data.campaign.econ.genName', "General Drilling"); },
    get description() { return tr('data.campaign.econ.genDesc', "+4% garrison general buff & +8% post-battle recovery speed per level."); },
    baseCost: 110,
    growthEarly: 1.36,
    growthLate: 1.48,
    buffPerLevel: 0.04,
    recoveryPerLevel: 0.08,
    roles: Object.freeze([
      'CHU_CONG',
      'DAI_TUONG',
      'TIEN_PHONG',
      'PHO_TUONG_1',
      'PHO_TUONG_2',
      'HAU_UNG',
    ]),
  }),
});

/**
 * 6 nhánh Công nghệ Nâng cấp Thành trì vĩnh viễn (áp dụng cho Đô thành chính mọi bản đồ + cộng hưởng 35% cho thành nhỏ).
 */
export const CITADEL_UPGRADES = Object.freeze({
  granary: Object.freeze({
    key: 'granary',
    icon: '🌾',
    color: '#eab308',
    baseCost: 100,
    maxLevel: 20,
    get name() { return tr('citadel.granary.name', 'Imperial Granary'); },
    get description() { return tr('citadel.granary.desc', '+8% max grain capacity & -2.5% supply transit loss per level.'); },
    perLevel: { grainCapPct: 0.08, transitLossReducePct: 0.025 },
  }),
  barracks: Object.freeze({
    key: 'barracks',
    icon: '⚔️',
    color: '#ef4444',
    baseCost: 110,
    maxLevel: 20,
    get name() { return tr('citadel.barracks.name', 'Elite Barracks'); },
    get description() { return tr('citadel.barracks.desc', '+4% capital troop recruitment speed (+1.5% small cities) per level.'); },
    perLevel: { regenPct: 0.04 },
  }),
  walls: Object.freeze({
    key: 'walls',
    icon: '🧱',
    color: '#f97316',
    baseCost: 105,
    maxLevel: 20,
    get name() { return tr('citadel.walls.name', 'Fortified Ramparts'); },
    get description() { return tr('citadel.walls.desc', '+6% wall durability & -2% siege damage taken per level.'); },
    perLevel: { wallHpPct: 0.06, siegeResistPct: 0.02 },
  }),
  caravan: Object.freeze({
    key: 'caravan',
    icon: '🐴',
    color: '#10b981',
    baseCost: 100,
    maxLevel: 20,
    get name() { return tr('citadel.caravan.name', 'Logistics Caravan'); },
    get description() { return tr('citadel.caravan.desc', '+3.5% supply wagon speed & +4% capital grain yield per level.'); },
    perLevel: { wagonSpeedPct: 0.035, grainYieldPct: 0.04 },
  }),
  watchtower: Object.freeze({
    key: 'watchtower',
    icon: '🗼',
    color: '#38bdf8',
    baseCost: 95,
    maxLevel: 20,
    get name() { return tr('citadel.watchtower.name', 'Watchtower & Tunnels'); },
    get description() { return tr('citadel.watchtower.desc', '+5% scout vision range & +3% wounded recovery while defending per level.'); },
    perLevel: { visionPct: 0.05, defendHealPct: 0.03 },
  }),
  arsenal: Object.freeze({
    key: 'arsenal',
    icon: '💣',
    color: '#a855f7',
    baseCost: 115,
    maxLevel: 20,
    get name() { return tr('citadel.arsenal.name', 'Citadel Arsenal'); },
    get description() { return tr('citadel.arsenal.desc', '+4% tower/cannon defense fire & +3% in-battle city upgrade resonance per level.'); },
    perLevel: { turretDmgPct: 0.04, resonancePct: 0.03 },
  }),
});

export function createDefaultCitadelUpgrades() {
  return { granary: 1, barracks: 1, walls: 1, caravan: 1, watchtower: 1, arsenal: 1 };
}

function calcExponentialCost(baseCost, lv, maxLevel, growthEarly = 1.36, growthLate = 1.48) {
  if (lv >= maxLevel) return null;
  const earlySteps = Math.min(8, Math.max(0, lv - 1));
  const lateSteps = Math.max(0, lv - 9);
  const raw = baseCost * Math.pow(growthEarly, earlySteps) * Math.pow(growthLate, lateSteps);
  return Math.round(raw / 10) * 10;
}

/**
 * Chi phí nâng cấp 1 chỉ số Lính / Binh chủng từ `currentLevel` lên `currentLevel + 1` (Max Lv 25).
 * Giai đoạn đầu (Lv1->9) tăng vừa phải (1.36^n), từ Lv10 trở đi tăng mạnh theo cấp số nhân (1.48^n).
 */
export function getTroopUpgradeCost(currentLevel = 1) {
  const lv = Math.max(1, Math.floor(Number(currentLevel) || 1));
  const { baseCost, growthEarly, growthLate } = CAMPAIGN_ECONOMY.troopUpgrades.attack;
  return calcExponentialCost(baseCost, lv, CAMPAIGN_ECONOMY.maxLevel, growthEarly, growthLate);
}

/**
 * Chi phí nâng cấp 1 Võ Tướng từ `currentLevel` lên `currentLevel + 1` (Max Lv 25).
 */
export function getGeneralUpgradeCost(currentLevel = 1) {
  const lv = Math.max(1, Math.floor(Number(currentLevel) || 1));
  const { baseCost, growthEarly, growthLate } = CAMPAIGN_ECONOMY.generalUpgrade;
  return calcExponentialCost(baseCost, lv, CAMPAIGN_ECONOMY.maxLevel, growthEarly, growthLate);
}

/**
 * Chi phí nâng cấp 1 nhánh Thành Trì từ `currentLevel` lên `currentLevel + 1` (Max Lv 20).
 */
export function getCitadelUpgradeCost(branchKey, currentLevel = 1) {
  const meta = CITADEL_UPGRADES[branchKey];
  if (!meta) return null;
  const lv = Math.max(1, Math.floor(Number(currentLevel) || 1));
  return calcExponentialCost(meta.baseCost, lv, meta.maxLevel || CAMPAIGN_ECONOMY.citadelMaxLevel, 1.38, 1.5);
}

/**
 * Tính sẵn toàn bộ hệ số cộng thêm từ Công nghệ Thành Trì (cache 1 lần đầu trận -> 0 lag mỗi frame!).
 */
export function computeCitadelModifiers(citadel = {}) {
  const gLv = Math.max(1, Number(citadel?.granary || 1)) - 1;
  const bLv = Math.max(1, Number(citadel?.barracks || 1)) - 1;
  const wLv = Math.max(1, Number(citadel?.walls || 1)) - 1;
  const cLv = Math.max(1, Number(citadel?.caravan || 1)) - 1;
  const vLv = Math.max(1, Number(citadel?.watchtower || 1)) - 1;
  const aLv = Math.max(1, Number(citadel?.arsenal || 1)) - 1;
  return {
    grainCapMult: 1 + gLv * 0.08,
    transitLossMult: Math.max(0.45, 1 - gLv * 0.025),
    capitalRegenMult: 1 + bLv * 0.04,
    smallCityRegenMult: 1 + bLv * 0.015,
    wallHpMult: 1 + wLv * 0.06,
    siegeDamageTakenMult: Math.max(0.55, 1 - wLv * 0.02),
    wagonSpeedMult: 1 + cLv * 0.035,
    capitalGrainYieldMult: 1 + cLv * 0.04,
    visionMult: 1 + vLv * 0.05,
    defendHealMult: 1 + vLv * 0.03,
    turretDmgMult: 1 + aLv * 0.04,
    smallCityResonanceMult: 1 + aLv * 0.03,
  };
}

/**
 * Tính tổng chỉ số cộng thêm cho người chơi từ cấu hình nâng cấp hiện tại.
 */
export function computeCampaignPlayerBonuses(upgrades = {}) {
  const atkLv = Math.max(1, Number(upgrades.troops?.attack || 1));
  const defLv = Math.max(1, Number(upgrades.troops?.defense || 1));
  const regLv = Math.max(1, Number(upgrades.troops?.regen || 1));
  const genLevels = CAMPAIGN_ECONOMY.generalUpgrade.roles.map((r) =>
    Math.max(1, Number(upgrades.generals?.[r] || 1)),
  );
  const avgGenLv = genLevels.reduce((sum, v) => sum + v, 0) / genLevels.length;

  return {
    attackPct: (atkLv - 1) * CAMPAIGN_ECONOMY.troopUpgrades.attack.bonusPerLevel,
    defensePct: (defLv - 1) * CAMPAIGN_ECONOMY.troopUpgrades.defense.bonusPerLevel,
    regenPct: (regLv - 1) * CAMPAIGN_ECONOMY.troopUpgrades.regen.bonusPerLevel,
    bonusReserve: (regLv - 1) * CAMPAIGN_ECONOMY.troopUpgrades.regen.reservePerLevel,
    generalBuffPct: (avgGenLv - 1) * CAMPAIGN_ECONOMY.generalUpgrade.buffPerLevel,
    generalRecoveryPct: (avgGenLv - 1) * CAMPAIGN_ECONOMY.generalUpgrade.recoveryPerLevel,
  };
}

export const CAMPAIGN_CHAPTERS = Object.freeze([
  {
    id: 'CH1',
    number: 1,
    get name() { return tr('data.campaign.ch.CH1.name', "Chapter 1: Pacifying Nanman"); },
    get subtitle() { return tr('data.campaign.ch.CH1.subtitle', "Tropical jungle · Learn the basics"); },
    get description() { return tr('data.campaign.ch.CH1.description', "Subdue the scattered tribes deep in the Nanman jungle, mastering marches, secret trails, and capturing strongholds."); },
    primaryBiome: 'RUNG_RAM',
    recommendedTroopLevel: 1,
    recommendedGeneralLevel: 1,
    totalRewardGold: 460,
  },
  {
    id: 'CH2',
    number: 2,
    get name() { return tr('data.campaign.ch.CH2.name', "Chapter 2: Southwest Expansion"); },
    get subtitle() { return tr('data.campaign.ch.CH2.subtitle', "Jiaozhi · Bashu · Western Qiang · Western Regions"); },
    get description() { return tr('data.campaign.ch.CH2.description', "Cross treacherous peaks and southern jungles to build a solid base; foes begin coordinating defenses and two-pronged attacks."); },
    primaryBiome: 'BA_THUC',
    recommendedTroopLevel: 2,
    recommendedGeneralLevel: 2,
    totalRewardGold: 1540,
  },
  {
    id: 'CH3',
    number: 3,
    get name() { return tr('data.campaign.ch.CH3.name', "Chapter 3: Hegemony of Jiangnan"); },
    get subtitle() { return tr('data.campaign.ch.CH3.subtitle', "Shanyue · Yangzhou · Jingzhou · Xuzhou"); },
    get description() { return tr('data.campaign.ch.CH3.description', "Push into the Yangtze waterways and southeastern gates. Divided terrain demands bridges, ambushes, and seizing capitals."); },
    primaryBiome: 'GIANG_NAM',
    recommendedTroopLevel: 4,
    recommendedGeneralLevel: 3,
    totalRewardGold: 1850,
  },
  {
    id: 'CH4',
    number: 4,
    get name() { return tr('data.campaign.ch.CH4.name', "Chapter 4: Northern Expedition"); },
    get subtitle() { return tr('data.campaign.ch.CH4.subtitle', "Yu · Qing · Yan · Liang · Bing · Ji Provinces"); },
    get description() { return tr('data.campaign.ch.CH4.description', "Clash with mighty warlords holding grand citadels, fortresses, and veteran generals. Requires balanced armies and tight supply."); },
    primaryBiome: 'TRUNG_NGUYEN',
    recommendedTroopLevel: 5,
    recommendedGeneralLevel: 4,
    totalRewardGold: 5660,
  },
  {
    id: 'CH5',
    number: 5,
    get name() { return tr('data.campaign.ch.CH5.name', "Chapter 5: Unifying the Realm"); },
    get subtitle() { return tr('data.campaign.ch.CH5.subtitle', "Northern Steppe & Imperial Luoyang"); },
    get description() { return tr('data.campaign.ch.CH5.description', "Crush steppe cavalry and frozen border garrisons before launching the final assault on Sili — Luoyang to end the era of chaos."); },
    primaryBiome: 'BAC_CUONG',
    recommendedTroopLevel: 7,
    recommendedGeneralLevel: 6,
    totalRewardGold: 12650,
  },
]);

export const CAMPAIGN_STAGES = Object.freeze([
  // ==========================================================================
  // CHƯƠNG 1: BÌNH ĐỊNH NAM MAN (3 ải — Tổng 460 vàng)
  // Đủ nâng: 3 chỉ số Lính -> Lv2 (240) + 2 Tướng -> Lv2 (200) = 440 vàng
  // ==========================================================================
  {
    id: 'C1_S1',
    chapter: 1,
    order: 1,
    territoryId: 'NAM_MAN',
    get featuredCities() { return tr('data.campaign.stage.C1_S1.cities', "Yongchang|Zhuangxi").split('|'); },
    biome: 'RUNG_RAM',
    get name() { return tr('data.campaign.stage.C1_S1.name', "Gates of Yongchang"); },
    get description() { return tr('data.campaign.stage.C1_S1.description', "Small camps around Yongchang are fractured after the monsoon. March your first squads in and topple their banners."); },
    difficulty: 1,
    isBoss: false,
    botConfig: {
      aiExp: 0,
      aggression: 0.25,
      decisionIntervalMs: 3600,
      formation: 'SCATTERED',
      unitMix: ['BO_BINH'],
      generals: ['CHU_CONG'],
      generalLevel: 1,
      startingTroops: 30,
      startingReserve: 0,
      startingGrain: 900,
      regenMult: 0.78,
      attackMult: 0.85,
      defenseMult: 0.85,
    },
    rewardGold: 120,
    unlockCondition: null,
  },
  {
    id: 'C1_S2',
    chapter: 1,
    order: 2,
    territoryId: 'NAM_MAN',
    get featuredCities() { return tr('data.campaign.stage.C1_S2.cities', "Dianchi|Xingbi").split('|'); },
    biome: 'RUNG_RAM',
    get name() { return tr('data.campaign.stage.C1_S2.name', "Mists of Dianchi"); },
    get description() { return tr('data.campaign.stage.C1_S2.description', "Dianchi defenders hold a single narrow jungle path. Cut a new secret trail and launch a pincer strike to break the line."); },
    difficulty: 1,
    isBoss: false,
    botConfig: {
      aiExp: 1,
      aggression: 0.35,
      decisionIntervalMs: 3200,
      formation: 'DEFENSIVE_HOLD',
      unitMix: ['BO_BINH', 'CUNG_THU'],
      generals: ['CHU_CONG', 'TIEN_PHONG'],
      generalLevel: 1,
      startingTroops: 38,
      startingReserve: 5,
      startingGrain: 1000,
      regenMult: 0.85,
      attackMult: 0.9,
      defenseMult: 0.92,
    },
    rewardGold: 150,
    unlockCondition: { requiredStageIds: ['C1_S1'], mode: 'ALL' },
  },
  {
    id: 'C1_S3',
    chapter: 1,
    order: 3,
    territoryId: 'NAM_MAN',
    get featuredCities() { return tr('data.campaign.stage.C1_S3.cities', "Bana Grotto|Jianning").split('|'); },
    biome: 'RUNG_RAM',
    get name() { return tr('data.campaign.stage.C1_S3.name', "Bana Stronghold"); },
    get description() { return tr('data.campaign.stage.C1_S3.description', "The supreme Nanman chieftain rallies all remnants at Bana Grotto and Jianning. Take this stronghold to unite your homeland."); },
    difficulty: 2,
    isBoss: true,
    botConfig: {
      aiExp: 2,
      aggression: 0.45,
      decisionIntervalMs: 2800,
      formation: 'JUNGLE_AMBUSH',
      unitMix: ['BO_BINH', 'CUNG_THU', 'THUONG_BINH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG'],
      generalLevel: 2,
      startingTroops: 48,
      startingReserve: 10,
      startingGrain: 1150,
      regenMult: 0.92,
      attackMult: 0.96,
      defenseMult: 0.98,
    },
    rewardGold: 190,
    unlockCondition: { requiredStageIds: ['C1_S2'], mode: 'ALL' },
  },

  // ==========================================================================
  // CHƯƠNG 2: MỞ CÕI TÂY NAM (5 ải — Tổng 1.540 vàng)
  // Đủ nâng thêm: 3 chỉ số Lính -> Lv4 (780) + 4 Tướng -> Lv3 (720) = 1.500 vàng
  // ==========================================================================
  {
    id: 'C2_S1',
    chapter: 2,
    order: 1,
    territoryId: 'GIAO_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C2_S1.cities', "Jiaozhi|Me Linh|Jiuzhen").split('|'); },
    biome: 'GIANG_NAM',
    get name() { return tr('data.campaign.stage.C2_S1.name', "Jiaozhi Frontier"); },
    get description() { return tr('data.campaign.stage.C2_S1.description', "Advance into Jiaozhou across tangled river estuaries. Local forces replenish swiftly via waterways and defend their rear well."); },
    difficulty: 2,
    isBoss: false,
    botConfig: {
      aiExp: 2,
      aggression: 0.48,
      decisionIntervalMs: 2600,
      formation: 'RIVER_GUARD',
      unitMix: ['BO_BINH', 'CUNG_THU', 'THUY_BINH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'PHO_TUONG_1'],
      generalLevel: 2,
      startingTroops: 54,
      startingReserve: 12,
      startingGrain: 1200,
      regenMult: 0.98,
      attackMult: 1.0,
      defenseMult: 1.02,
    },
    rewardGold: 240,
    unlockCondition: { requiredStageIds: ['C1_S3'], mode: 'ALL' },
  },
  {
    id: 'C2_S2',
    chapter: 2,
    order: 2,
    territoryId: 'LAM_AP',
    get featuredCities() { return tr('data.campaign.stage.C2_S2.cities', "Qusu|Xianglin|Tra Kieu").split('|'); },
    biome: 'RUNG_RAM',
    get name() { return tr('data.campaign.stage.C2_S2.name', "Coast of Linyi"); },
    get description() { return tr('data.campaign.stage.C2_S2.description', "March south from Jiaozhou to pacify coastal Linyi. Enemy raiders frequently strike outlying cities to harass your rear."); },
    difficulty: 2,
    isBoss: false,
    botConfig: {
      aiExp: 3,
      aggression: 0.54,
      decisionIntervalMs: 2450,
      formation: 'FLANK_RAID',
      unitMix: ['BO_BINH', 'THUONG_BINH', 'THUY_BINH'],
      generals: ['CHU_CONG', 'TIEN_PHONG', 'HAU_UNG'],
      generalLevel: 2,
      startingTroops: 58,
      startingReserve: 15,
      startingGrain: 1250,
      regenMult: 1.0,
      attackMult: 1.04,
      defenseMult: 1.02,
    },
    rewardGold: 270,
    unlockCondition: { requiredStageIds: ['C2_S1'], mode: 'ALL' },
  },
  {
    id: 'C2_S3',
    chapter: 2,
    order: 3,
    territoryId: 'ICH_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C2_S3.cities', "Chengdu|Hanzhong|Jiangzhou").split('|'); },
    biome: 'BA_THUC',
    get name() { return tr('data.campaign.stage.C2_S3.name', "Shu Road to Chengdu"); },
    get description() { return tr('data.campaign.stage.C2_S3.description', "The road into Yizhou is steep as climbing to heaven, and its fortresses enjoy mountain defense. Build field camps to siege Chengdu."); },
    difficulty: 3,
    isBoss: true,
    botConfig: {
      aiExp: 4,
      aggression: 0.56,
      decisionIntervalMs: 2300,
      formation: 'MOUNTAIN_FORTRESS',
      unitMix: ['THUONG_BINH', 'NO_BINH', 'HO_VE'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1'],
      generalLevel: 3,
      startingTroops: 66,
      startingReserve: 18,
      startingGrain: 1350,
      regenMult: 1.04,
      attackMult: 1.06,
      defenseMult: 1.1,
    },
    rewardGold: 310,
    unlockCondition: { requiredStageIds: ['C2_S2'], mode: 'ALL' },
  },
  {
    id: 'C2_S4',
    chapter: 2,
    order: 4,
    territoryId: 'KHUONG',
    get featuredCities() { return tr('data.campaign.stage.C2_S4.cities', "Mianchi|Xihai|Songpan").split('|'); },
    biome: 'THAO_NGUYEN',
    get name() { return tr('data.campaign.stage.C2_S4.name', "Western Qiang Cavalry"); },
    get description() { return tr('data.campaign.stage.C2_S4.description', "Allied Qiang tribes press against the Bashu border. Blistering steppe march speeds demand you keep reserves ready to intercept."); },
    difficulty: 3,
    isBoss: false,
    botConfig: {
      aiExp: 4,
      aggression: 0.65,
      decisionIntervalMs: 2150,
      formation: 'CAVALRY_SWARM',
      unitMix: ['KY_BINH', 'KY_XA', 'THUONG_BINH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'HAU_UNG'],
      generalLevel: 3,
      startingTroops: 70,
      startingReserve: 20,
      startingGrain: 1400,
      regenMult: 1.06,
      attackMult: 1.1,
      defenseMult: 1.04,
    },
    rewardGold: 340,
    unlockCondition: { requiredStageIds: ['C2_S3'], mode: 'ALL' },
  },
  {
    id: 'C2_S5',
    chapter: 2,
    order: 5,
    territoryId: 'TAY_VUC',
    get featuredCities() { return tr('data.campaign.stage.C2_S5.cities', "Khotan|Gaochang|Hecheng").split('|'); },
    biome: 'THAO_NGUYEN',
    get name() { return tr('data.campaign.stage.C2_S5.name', "Western Regions Trail"); },
    get description() { return tr('data.campaign.stage.C2_S5.description', "Lock down the western flank by securing the oasis trade routes. The enemy concentrates elites around three core citadels."); },
    difficulty: 3,
    isBoss: false,
    botConfig: {
      aiExp: 5,
      aggression: 0.62,
      decisionIntervalMs: 2100,
      formation: 'OASIS_TRIANGLE',
      unitMix: ['KY_BINH', 'KY_XA', 'CUNG_THU'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'PHO_TUONG_1', 'PHO_TUONG_2'],
      generalLevel: 3,
      startingTroops: 74,
      startingReserve: 22,
      startingGrain: 1450,
      regenMult: 1.08,
      attackMult: 1.12,
      defenseMult: 1.08,
    },
    rewardGold: 380,
    unlockCondition: { requiredStageIds: ['C2_S4'], mode: 'ALL' },
  },

  // ==========================================================================
  // CHƯƠNG 3: TRANH BÁ GIANG NAM (4 ải — Tổng 1.850 vàng)
  // Đủ nâng thêm: 3 chỉ số Lính -> Lv5 (600) + 4 Tướng -> Lv4 (720) + 2 Tướng -> Lv3 (460) = 1.780 vàng
  // ==========================================================================
  {
    id: 'C3_S1',
    chapter: 3,
    order: 1,
    territoryId: 'SON_VIET',
    get featuredCities() { return tr('data.campaign.stage.C3_S1.cities', "Dongye|Yangling|Lingyang").split('|'); },
    biome: 'RUNG_RAM',
    get name() { return tr('data.campaign.stage.C3_S1.name', "Shanyue Highlands"); },
    get description() { return tr('data.campaign.stage.C3_S1.description', "The Shanyue hills shield Jiangdong from the south. Enemy squads excel at ambushing armies that overextend far from base."); },
    difficulty: 3,
    isBoss: false,
    botConfig: {
      aiExp: 5,
      aggression: 0.64,
      decisionIntervalMs: 2000,
      formation: 'JUNGLE_AMBUSH',
      unitMix: ['BO_BINH', 'NO_BINH', 'THUONG_BINH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'HAU_UNG'],
      generalLevel: 4,
      startingTroops: 80,
      startingReserve: 25,
      startingGrain: 1500,
      regenMult: 1.12,
      attackMult: 1.14,
      defenseMult: 1.12,
    },
    rewardGold: 410,
    unlockCondition: { requiredStageIds: ['C2_S5'], mode: 'ALL' },
  },
  {
    id: 'C3_S2',
    chapter: 3,
    order: 2,
    territoryId: 'DUONG_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C3_S2.cities', "Jianye|Hefei|Shouxun").split('|'); },
    biome: 'GIANG_NAM',
    get name() { return tr('data.campaign.stage.C3_S2.name', "Battle of Jianye"); },
    get description() { return tr('data.campaign.stage.C3_S2.description', "Topple the prosperous heart of Yangzhou. Repeating crossbows at Hefei and Jianye marines constantly reinforce one another."); },
    difficulty: 3,
    isBoss: true,
    botConfig: {
      aiExp: 6,
      aggression: 0.66,
      decisionIntervalMs: 1900,
      formation: 'NAVAL_PINCER',
      unitMix: ['THUY_BINH', 'NO_BINH', 'HO_VE', 'BO_BINH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2'],
      generalLevel: 4,
      startingTroops: 88,
      startingReserve: 28,
      startingGrain: 1600,
      regenMult: 1.16,
      attackMult: 1.16,
      defenseMult: 1.16,
    },
    rewardGold: 440,
    unlockCondition: { requiredStageIds: ['C3_S1'], mode: 'ALL' },
  },
  {
    id: 'C3_S3',
    chapter: 3,
    order: 3,
    territoryId: 'KINH_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C3_S3.cities', "Xiangyang|Jiangling|Red Cliffs").split('|'); },
    biome: 'GIANG_NAM',
    get name() { return tr('data.campaign.stage.C3_S3.name', "Siege of Xiangyang"); },
    get description() { return tr('data.campaign.stage.C3_S3.description', "Jingzhou is the crossroads of the realm and key to the Central Plains. Secure Red Cliffs and Jiangling before encircling Xiangyang."); },
    difficulty: 3,
    isBoss: true,
    botConfig: {
      aiExp: 6,
      aggression: 0.68,
      decisionIntervalMs: 1850,
      formation: 'RIVER_CITADEL',
      unitMix: ['THUY_BINH', 'THUONG_BINH', 'CUNG_THU', 'CONG_THANH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 4,
      startingTroops: 94,
      startingReserve: 30,
      startingGrain: 1650,
      regenMult: 1.18,
      attackMult: 1.18,
      defenseMult: 1.18,
    },
    rewardGold: 480,
    unlockCondition: { requiredStageIds: ['C3_S2'], mode: 'ALL' },
  },
  {
    id: 'C3_S4',
    chapter: 3,
    order: 4,
    territoryId: 'TU_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C3_S4.cities', "Xiapi|Pengcheng|Yinping").split('|'); },
    biome: 'TRUNG_NGUYEN',
    get name() { return tr('data.campaign.stage.C3_S4.name', "Xuzhou Crossroads"); },
    get description() { return tr('data.campaign.stage.C3_S4.description', "Sweep across the Xuzhou plains to open a northeastern staging ground. Foes ring Xiapi with barricades and siege engines."); },
    difficulty: 3,
    isBoss: false,
    botConfig: {
      aiExp: 6,
      aggression: 0.7,
      decisionIntervalMs: 1800,
      formation: 'IRON_PHALANX',
      unitMix: ['THUONG_BINH', 'BO_BINH', 'KY_BINH', 'CONG_THANH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 5,
      startingTroops: 100,
      startingReserve: 32,
      startingGrain: 1700,
      regenMult: 1.2,
      attackMult: 1.2,
      defenseMult: 1.2,
    },
    rewardGold: 520,
    unlockCondition: { requiredStageIds: ['C3_S3'], mode: 'ALL' },
  },

  // ==========================================================================
  // CHƯƠNG 4: BẮC PHẠT TRUNG NGUYÊN (6 ải — Tổng 5.660 vàng)
  // Đủ nâng thêm: 3 chỉ số Lính -> Lv7 (1.890) + 6 Tướng -> Lv6 (3.720) = 5.610 vàng
  // ==========================================================================
  {
    id: 'C4_S1',
    chapter: 4,
    order: 1,
    territoryId: 'DU_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C4_S1.cities', "Xudu|Runan|Xiaopei").split('|'); },
    biome: 'TRUNG_NGUYEN',
    get name() { return tr('data.campaign.stage.C4_S1.name', "Plains of Xudu"); },
    get description() { return tr('data.campaign.stage.C4_S1.description', "Step into grain-rich Yuzhou. Xudu levies troops at blistering speed — cut off its satellite towns first."); },
    difficulty: 4,
    isBoss: false,
    botConfig: {
      aiExp: 7,
      aggression: 0.72,
      decisionIntervalMs: 1720,
      formation: 'BALANCED_SIEGE',
      unitMix: ['BO_BINH', 'NO_BINH', 'KY_BINH', 'HO_VE'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 5,
      startingTroops: 108,
      startingReserve: 36,
      startingGrain: 1750,
      regenMult: 1.24,
      attackMult: 1.24,
      defenseMult: 1.22,
    },
    rewardGold: 680,
    unlockCondition: { requiredStageIds: ['C3_S4'], mode: 'ALL' },
  },
  {
    id: 'C4_S2',
    chapter: 4,
    order: 2,
    territoryId: 'THANH_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C4_S2.cities', "Linzi|Beihai|Qi").split('|'); },
    biome: 'TRUNG_NGUYEN',
    get name() { return tr('data.campaign.stage.C4_S2.name', "Qingzhou Peninsula"); },
    get description() { return tr('data.campaign.stage.C4_S2.description', "Clear the elite Qingzhou garrisons along the eastern sea. Foes wield keen steel and counterattack the instant you slip."); },
    difficulty: 4,
    isBoss: false,
    botConfig: {
      aiExp: 7,
      aggression: 0.74,
      decisionIntervalMs: 1680,
      formation: 'SPEAR_WALL',
      unitMix: ['BO_BINH', 'THUONG_BINH', 'CUNG_THU', 'NO_BINH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 5,
      startingTroops: 114,
      startingReserve: 38,
      startingGrain: 1800,
      regenMult: 1.26,
      attackMult: 1.28,
      defenseMult: 1.24,
    },
    rewardGold: 760,
    unlockCondition: { requiredStageIds: ['C4_S1'], mode: 'ALL' },
  },
  {
    id: 'C4_S3',
    chapter: 4,
    order: 3,
    territoryId: 'DUYEN_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C4_S3.cities', "Chenliu|Dingtao|Rencheng").split('|'); },
    biome: 'TRUNG_NGUYEN',
    get name() { return tr('data.campaign.stage.C4_S3.name', "Yanzhou Junction"); },
    get description() { return tr('data.campaign.stage.C4_S3.description', "A battlefield where six provinces meet. The enemy shifts armies swiftly between Chenliu and Dingtao, leaving few openings."); },
    difficulty: 4,
    isBoss: false,
    botConfig: {
      aiExp: 8,
      aggression: 0.76,
      decisionIntervalMs: 1620,
      formation: 'CROSSROAD_BLITZ',
      unitMix: ['KY_BINH', 'BO_BINH', 'NO_BINH', 'CONG_THANH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 6,
      startingTroops: 122,
      startingReserve: 42,
      startingGrain: 1850,
      regenMult: 1.28,
      attackMult: 1.3,
      defenseMult: 1.26,
    },
    rewardGold: 860,
    unlockCondition: { requiredStageIds: ['C4_S2'], mode: 'ALL' },
  },
  {
    id: 'C4_S4',
    chapter: 4,
    order: 4,
    territoryId: 'LUONG_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C4_S4.cities', "Guzang|Jincheng|Ji County").split('|'); },
    biome: 'THAO_NGUYEN',
    get name() { return tr('data.campaign.stage.C4_S4.name', "Liangzhou Iron Cavalry"); },
    get description() { return tr('data.campaign.stage.C4_S4.description', "Drive northwest from Bashu into the lair of the Liangzhou iron horse. Anchor your frontline to blunt the opening charge."); },
    difficulty: 4,
    isBoss: true,
    botConfig: {
      aiExp: 8,
      aggression: 0.82,
      decisionIntervalMs: 1550,
      formation: 'HEAVY_CAVALRY',
      unitMix: ['KY_BINH', 'KY_XA', 'THUONG_BINH', 'HO_VE'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 6,
      startingTroops: 128,
      startingReserve: 45,
      startingGrain: 1900,
      regenMult: 1.3,
      attackMult: 1.35,
      defenseMult: 1.26,
    },
    rewardGold: 960,
    unlockCondition: { requiredStageIds: ['C4_S3'], mode: 'ALL' },
  },
  {
    id: 'C4_S5',
    chapter: 4,
    order: 5,
    territoryId: 'TINH_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C4_S5.cities', "Jinyang|Shangdang|Pingcheng").split('|'); },
    biome: 'BA_THUC',
    get name() { return tr('data.campaign.stage.C4_S5.name', "Taihang & Bingzhou"); },
    get description() { return tr('data.campaign.stage.C4_S5.description', "Cross the jagged Taihang peaks to capture Jinyang. High mountains and thick walls make every frontal assault costly."); },
    difficulty: 4,
    isBoss: false,
    botConfig: {
      aiExp: 8,
      aggression: 0.75,
      decisionIntervalMs: 1520,
      formation: 'MOUNTAIN_FORTRESS',
      unitMix: ['HO_VE', 'THUONG_BINH', 'NO_BINH', 'KY_BINH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 6,
      startingTroops: 134,
      startingReserve: 48,
      startingGrain: 1920,
      regenMult: 1.32,
      attackMult: 1.32,
      defenseMult: 1.34,
    },
    rewardGold: 1100,
    unlockCondition: { requiredStageIds: ['C4_S4'], mode: 'ALL' },
  },
  {
    id: 'C4_S6',
    chapter: 4,
    order: 6,
    territoryId: 'KY_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C4_S6.cities', "Ye City|Nanyang|Ji").split('|'); },
    biome: 'TRUNG_NGUYEN',
    get name() { return tr('data.campaign.stage.C4_S6.name', "Citadel of Ye"); },
    get description() { return tr('data.campaign.stage.C4_S6.description', "Hebei’s mightiest bastion, armed with capital cannons and premier forges. Take Ye to fling open the northern gate."); },
    difficulty: 4,
    isBoss: true,
    botConfig: {
      aiExp: 9,
      aggression: 0.78,
      decisionIntervalMs: 1450,
      formation: 'IMPERIAL_BASTION',
      unitMix: ['HO_VE', 'BO_BINH', 'NO_BINH', 'KY_BINH', 'CONG_THANH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 7,
      startingTroops: 142,
      startingReserve: 52,
      startingGrain: 2000,
      regenMult: 1.36,
      attackMult: 1.36,
      defenseMult: 1.36,
    },
    rewardGold: 1300,
    unlockCondition: { requiredStageIds: ['C4_S5'], mode: 'ALL' },
  },

  // ==========================================================================
  // CHƯƠNG 5: NHẤT THỐNG THIÊN HẠ (6 ải — Tổng 12.650 vàng)
  // 5 ải đầu = 9.450 vàng -> đủ nâng Lính Lv9-10 & Tướng Lv7-8 trước Chung Kết C5_S6
  // ==========================================================================
  {
    id: 'C5_S1',
    chapter: 5,
    order: 1,
    territoryId: 'HUNG_NO',
    get featuredCities() { return tr('data.campaign.stage.C5_S1.cities', "Wangting|Xihe|Qiyuan").split('|'); },
    biome: 'THAO_NGUYEN',
    get name() { return tr('data.campaign.stage.C5_S1.name', "Xiongnu Steppe"); },
    get description() { return tr('data.campaign.stage.C5_S1.description', "Nomadic Xiongnu hordes pour down from Wangting. Split your forces to guard multiple fronts and counterattack on the beat."); },
    difficulty: 5,
    isBoss: false,
    botConfig: {
      aiExp: 9,
      aggression: 0.85,
      decisionIntervalMs: 1380,
      formation: 'STEPPE_STORM',
      unitMix: ['KY_BINH', 'KY_XA', 'BO_BINH', 'HO_VE'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 7,
      startingTroops: 150,
      startingReserve: 56,
      startingGrain: 2000,
      regenMult: 1.38,
      attackMult: 1.42,
      defenseMult: 1.34,
    },
    rewardGold: 1450,
    unlockCondition: { requiredStageIds: ['C4_S6'], mode: 'ALL' },
  },
  {
    id: 'C5_S2',
    chapter: 5,
    order: 2,
    territoryId: 'TIEN_TI',
    get featuredCities() { return tr('data.campaign.stage.C5_S2.cities', "Shengle|Liucheng|Shanggu").split('|'); },
    biome: 'THAO_NGUYEN',
    get name() { return tr('data.campaign.stage.C5_S2.name', "Xianbei Confederacy"); },
    get description() { return tr('data.campaign.stage.C5_S2.description', "The Xianbei unite tens of thousands of elite horse archers across the north. Use oasis camps to keep numerical superiority."); },
    difficulty: 5,
    isBoss: false,
    botConfig: {
      aiExp: 10,
      aggression: 0.86,
      decisionIntervalMs: 1340,
      formation: 'HORSE_ARCHER_RING',
      unitMix: ['KY_XA', 'KY_BINH', 'THUONG_BINH', 'CONG_THANH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 8,
      startingTroops: 158,
      startingReserve: 60,
      startingGrain: 2000,
      regenMult: 1.4,
      attackMult: 1.45,
      defenseMult: 1.38,
    },
    rewardGold: 1650,
    unlockCondition: { requiredStageIds: ['C5_S1'], mode: 'ALL' },
  },
  {
    id: 'C5_S3',
    chapter: 5,
    order: 3,
    territoryId: 'U_CHAU',
    get featuredCities() { return tr('data.campaign.stage.C5_S3.cities', "Ji County|Xiangping|Yijing").split('|'); },
    biome: 'BAC_CUONG',
    get name() { return tr('data.campaign.stage.C5_S3.name', "Frozen Youzhou"); },
    get description() { return tr('data.campaign.stage.C5_S3.description', "Youzhou blizzards slow marches while hardening enemy defenses. Patiently raise heated camps and peel away each outpost."); },
    difficulty: 5,
    isBoss: false,
    botConfig: {
      aiExp: 10,
      aggression: 0.82,
      decisionIntervalMs: 1300,
      formation: 'FROST_WALL',
      unitMix: ['HO_VE', 'THUONG_BINH', 'NO_BINH', 'KY_BINH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 8,
      startingTroops: 166,
      startingReserve: 64,
      startingGrain: 2000,
      regenMult: 1.44,
      attackMult: 1.46,
      defenseMult: 1.46,
    },
    rewardGold: 1850,
    unlockCondition: { requiredStageIds: ['C5_S2'], mode: 'ALL' },
  },
  {
    id: 'C5_S4',
    chapter: 5,
    order: 4,
    territoryId: 'O_HOAN',
    get featuredCities() { return tr('data.campaign.stage.C5_S4.cities', "Liaodong|Liaoxi|Pinggang").split('|'); },
    biome: 'THAO_NGUYEN',
    get name() { return tr('data.campaign.stage.C5_S4.name', "Wuhuan Raid"); },
    get description() { return tr('data.campaign.stage.C5_S4.description', "The Wuhuan throw everything into a flanking strike from Liaodong. React swiftly to shatter their elite cavalry spearhead."); },
    difficulty: 5,
    isBoss: false,
    botConfig: {
      aiExp: 11,
      aggression: 0.9,
      decisionIntervalMs: 1260,
      formation: 'CAVALRY_SWARM',
      unitMix: ['KY_BINH', 'KY_XA', 'BO_BINH', 'NO_BINH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 8,
      startingTroops: 174,
      startingReserve: 68,
      startingGrain: 2000,
      regenMult: 1.46,
      attackMult: 1.52,
      defenseMult: 1.44,
    },
    rewardGold: 2100,
    unlockCondition: { requiredStageIds: ['C5_S3'], mode: 'ALL' },
  },
  {
    id: 'C5_S5',
    chapter: 5,
    order: 5,
    territoryId: 'CAO_CAU_LY',
    get featuredCities() { return tr('data.campaign.stage.C5_S5.cities', "Hwando|Jian|Lelang").split('|'); },
    biome: 'BAC_CUONG',
    get name() { return tr('data.campaign.stage.C5_S5.name', "Goguryeo Frostlands"); },
    get description() { return tr('data.campaign.stage.C5_S5.description', "The final icebound stronghold in the far northeast. Seize Hwando to secure the entire border before the historic finale."); },
    difficulty: 5,
    isBoss: true,
    botConfig: {
      aiExp: 11,
      aggression: 0.88,
      decisionIntervalMs: 1220,
      formation: 'FROST_CITADEL',
      unitMix: ['HO_VE', 'NO_BINH', 'KY_BINH', 'CONG_THANH', 'THUONG_BINH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 9,
      startingTroops: 184,
      startingReserve: 74,
      startingGrain: 2000,
      regenMult: 1.5,
      attackMult: 1.54,
      defenseMult: 1.52,
    },
    rewardGold: 2400,
    unlockCondition: { requiredStageIds: ['C5_S4'], mode: 'ALL' },
  },
  {
    id: 'C5_S6',
    chapter: 5,
    order: 6,
    territoryId: 'TU_LE',
    get featuredCities() { return tr('data.campaign.stage.C5_S6.cities', "Luoyang|Chang'an|Tong Pass|Hangu Pass").split('|'); },
    biome: 'TRUNG_NGUYEN',
    get name() { return tr('data.campaign.stage.C5_S6.name', "Imperial Luoyang — Unification"); },
    get description() { return tr('data.campaign.stage.C5_S6.description', "Luoyang, Chang'an, Tong Pass, and Hangu Pass form the ultimate gauntlet. Smash the imperial host to unify the realm!"); },
    difficulty: 5,
    isBoss: true,
    botConfig: {
      aiExp: 12,
      aggression: 0.94,
      decisionIntervalMs: 1150,
      formation: 'GRAND_IMPERIAL',
      unitMix: ['HO_VE', 'BO_BINH', 'THUONG_BINH', 'NO_BINH', 'KY_BINH', 'CONG_THANH'],
      generals: ['CHU_CONG', 'DAI_TUONG', 'TIEN_PHONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG'],
      generalLevel: 10,
      startingTroops: 200,
      startingReserve: 80,
      startingGrain: 2000,
      regenMult: 1.58,
      attackMult: 1.62,
      defenseMult: 1.6,
    },
    rewardGold: 3200,
    unlockCondition: { requiredStageIds: ['C5_S5'], mode: 'ALL' },
  },
]);

export const CAMPAIGN_STAGE_BY_ID = Object.freeze(
  Object.fromEntries(CAMPAIGN_STAGES.map((s) => [s.id, s])),
);

/**
 * Ánh xạ chính xác cặp vùng đất thi đấu (phe ta tiến công từ đâu -> vùng địch của ải đó)
 * cho toàn bộ 24 ải thuộc 5 chương, giúp MỖI ẢI đều tải đúng chiến trường, địa hình & bản đồ riêng biệt!
 */
export const CAMPAIGN_STAGE_THEATERS = Object.freeze({
  // Chương 1: 3 chiến trường riêng biệt quanh vùng Tây Nam / Nam Man
  C1_S1: { playerCode: 'NAM_MAN', enemyCode: 'LAM_AP', battlefieldRegionId: 'NAM_MAN' },
  C1_S2: { playerCode: 'NAM_MAN', enemyCode: 'GIAO_CHAU', battlefieldRegionId: 'GIAO_CHAU' },
  C1_S3: { playerCode: 'NAM_MAN', enemyCode: 'ICH_CHAU', battlefieldRegionId: 'ICH_CHAU' },
  // Chương 2: Mở cõi Tây Nam
  C2_S1: { playerCode: 'LAM_AP', enemyCode: 'GIAO_CHAU', battlefieldRegionId: 'GIAO_CHAU' },
  C2_S2: { playerCode: 'GIAO_CHAU', enemyCode: 'LAM_AP', battlefieldRegionId: 'LAM_AP' },
  C2_S3: { playerCode: 'NAM_MAN', enemyCode: 'ICH_CHAU', battlefieldRegionId: 'ICH_CHAU' },
  C2_S4: { playerCode: 'ICH_CHAU', enemyCode: 'KHUONG', battlefieldRegionId: 'KHUONG' },
  C2_S5: { playerCode: 'KHUONG', enemyCode: 'TAY_VUC', battlefieldRegionId: 'TAY_VUC' },
  // Chương 3: Tranh bá Giang Nam & Kinh Dương
  C3_S1: { playerCode: 'GIAO_CHAU', enemyCode: 'SON_VIET', battlefieldRegionId: 'SON_VIET' },
  C3_S2: { playerCode: 'SON_VIET', enemyCode: 'DUONG_CHAU', battlefieldRegionId: 'DUONG_CHAU' },
  C3_S3: { playerCode: 'ICH_CHAU', enemyCode: 'KINH_CHAU', battlefieldRegionId: 'KINH_CHAU' },
  C3_S4: { playerCode: 'DUONG_CHAU', enemyCode: 'TU_CHAU', battlefieldRegionId: 'TU_CHAU' },
  // Chương 4: Bắc phạt Trung Nguyên
  C4_S1: { playerCode: 'KINH_CHAU', enemyCode: 'DU_CHAU', battlefieldRegionId: 'DU_CHAU' },
  C4_S2: { playerCode: 'TU_CHAU', enemyCode: 'THANH_CHAU', battlefieldRegionId: 'THANH_CHAU' },
  C4_S3: { playerCode: 'DU_CHAU', enemyCode: 'DUYEN_CHAU', battlefieldRegionId: 'DUYEN_CHAU' },
  C4_S4: { playerCode: 'KHUONG', enemyCode: 'LUONG_CHAU', battlefieldRegionId: 'LUONG_CHAU' },
  C4_S5: { playerCode: 'LUONG_CHAU', enemyCode: 'TINH_CHAU', battlefieldRegionId: 'TINH_CHAU' },
  C4_S6: { playerCode: 'DUYEN_CHAU', enemyCode: 'KY_CHAU', battlefieldRegionId: 'KY_CHAU' },
  // Chương 5: Nhất thống Thiên hạ
  C5_S1: { playerCode: 'TINH_CHAU', enemyCode: 'HUNG_NO', battlefieldRegionId: 'HUNG_NO' },
  C5_S2: { playerCode: 'HUNG_NO', enemyCode: 'TIEN_TI', battlefieldRegionId: 'TIEN_TI' },
  C5_S3: { playerCode: 'KY_CHAU', enemyCode: 'U_CHAU', battlefieldRegionId: 'U_CHAU' },
  C5_S4: { playerCode: 'U_CHAU', enemyCode: 'O_HOAN', battlefieldRegionId: 'O_HOAN' },
  C5_S5: { playerCode: 'O_HOAN', enemyCode: 'CAO_CAU_LY', battlefieldRegionId: 'CAO_CAU_LY' },
  C5_S6: { playerCode: 'DU_CHAU', enemyCode: 'TU_LE', battlefieldRegionId: 'TU_LE' },
});

export function resolveCampaignStageTheater(stage) {
  if (!stage) {
    return { playerCode: CAMPAIGN_START_TERRITORY, enemyCode: 'LAM_AP', battlefieldRegionId: CAMPAIGN_START_TERRITORY };
  }
  const mapped = CAMPAIGN_STAGE_THEATERS[stage.id];
  if (mapped) return mapped;
  const enemyCode = stage.territoryId === CAMPAIGN_START_TERRITORY ? 'LAM_AP' : (stage.territoryId || 'LAM_AP');
  return {
    playerCode: CAMPAIGN_START_TERRITORY,
    enemyCode,
    battlefieldRegionId: enemyCode,
  };
}

export function getStagesByChapter(chapterNumber) {
  return CAMPAIGN_STAGES.filter((s) => s.chapter === Number(chapterNumber));
}

export function isStageUnlocked(stageId, completedStageIds = []) {
  const stage = CAMPAIGN_STAGE_BY_ID[stageId];
  if (!stage) return false;
  const cond = stage.unlockCondition;
  if (!cond || !cond.requiredStageIds?.length) return true;
  const done = new Set(completedStageIds);
  if (cond.mode === 'ANY') {
    return cond.requiredStageIds.some((id) => done.has(id));
  }
  return cond.requiredStageIds.every((id) => done.has(id));
}
