import { tr } from '../i18n/runtime.js';
import { evaluateAiExperience } from './arenaEngine.js';
import {
  computeGeneralBattleStats,
  evaluateHeroMatchup,
  evaluateStationedHeroAura,
} from './generalsRoster.data.js';
import {
  GENERAL_SKILLS,
  RESOURCE_OUTPOSTS,
  UNIT_SKILLS,
  UNIT_TYPES,
  getCounterMultiplier,
} from './warfare.data.js';
import {
  desertDunes as MAP_DESERT_DUNES,
  forestClusters as MAP_FOREST_CLUSTERS,
  hillClusters as MAP_HILL_CLUSTERS,
  lakes as MAP_LAKES,
  mountainRanges as MAP_MOUNTAINS,
  provinceByCode as MAP_PROVINCE_BY_CODE,
  rivers as MAP_RIVERS,
  strategicPasses as MAP_PASSES,
  terrainZones as MAP_TERRAIN_ZONES,
} from './threeKingdomsMap.js';

export const CONQUEST_CONSTANTS = Object.freeze({
  BASE_REGEN_PER_SEC: 0.78,
  UNLIMITED_TROOPS: true, // Giới hạn lính tối đa = VÔ HẠN!
  BANDIT_MAX_TROOPS: 60,
  BASE_MARCH_SPEED: 39, // Tăng ~26% so với 31 để nhịp trận nhanh, cuốn hơn (Kỵ > Bộ/Cung > Công thành)
  WOUNDED_RECOVERY_SHARE: 0.25,
  PHO2_WOUNDED_SHARE: 0.38,
  SURPLUS_TRANSFER_RATE: 0.5,
  MAX_RESERVE_CARRYOVER: 80,
  RANSOM_COST: 5,
  SEND_RATIOS: [0.25, 0.5, 0.75, 1.0],
  BANDIT_FACTION_ID: 'BANDIT',
  ROADBLOCK_DURATION_SEC: 30,
  ROADBLOCK_HP: 42,
});

export const CITY_TIER_RULES = Object.freeze({
  DO_THANH: {
    tier: 'DO_THANH',
    get name() { return tr('ce.t.do', "Capital (Grand City)"); },
    icon: '🏛️',
    defaultTroops: 75,
    cap: Infinity,
    regenPerSec: 1.3,
    wallMaxHp: 140,
    wallRegenPerSec: 1.3,
    radius: 86,
    defenseBonus: 0.32,
    globalRegenPct: 0.15,
    globalAttackBonus: 0.1,
    globalDefenseBonus: 0.1,
    turret: { kind: 'CANNON', get name() { return tr('ce.tur.do', "Capital Cannon"); }, range: 490, interval: 1.75, baseDmg: 4, splashRadius: 105, minTroops: 10 },
    get summary() { return tr('ce.t.dos', "75 base troops · +32% DEF · 💣 Cannon along road (490px, 105px splash) · +15% regen & +10% ATK/DEF faction-wide!"); },
  },
  TRONG_TRAN: {
    tier: 'TRONG_TRAN',
    get name() { return tr('ce.t.tt', "Stronghold (Medium City)"); },
    icon: '🏯',
    defaultTroops: 52,
    cap: Infinity,
    regenPerSec: 0.96,
    wallMaxHp: 95,
    wallRegenPerSec: 0.95,
    radius: 72,
    defenseBonus: 0.26,
    globalDefenseBonus: 0.08,
    turret: { kind: 'CROSSBOW', get name() { return tr('ce.tur.tt', "Repeating Crossbow"); }, range: 360, interval: 1.4, baseDmg: 2, splashRadius: 0, minTroops: 8 },
    get summary() { return tr('ce.t.tts', "52 base troops · +26% local DEF · 🏹 Repeating Crossbow (360px) · +8% DEF faction-wide."); },
  },
  HUYEN_THANH: {
    tier: 'HUYEN_THANH',
    get name() { return tr('ce.t.ht', "County Town / Gate"); },
    icon: '🏘️',
    defaultTroops: 34,
    cap: Infinity,
    regenPerSec: 0.74,
    wallMaxHp: 66,
    wallRegenPerSec: 0.75,
    radius: 62,
    defenseBonus: 0.14,
    turret: { kind: 'ARCHER', get name() { return tr('ce.tur.ht', "Wall Archers"); }, range: 295, interval: 1.6, baseDmg: 1, splashRadius: 0, minTroops: 6 },
    get summary() { return tr('ce.t.hts', "34 base troops · +14% DEF · 🏹 Wall archers snipe approaching foes (295px)."); },
  },
  TRAI_SON_TAC: {
    tier: 'TRAI_SON_TAC',
    get name() { return tr('ce.t.st', "Bandit Camp"); },
    icon: '🏴',
    defaultTroops: 22,
    cap: Infinity,
    regenPerSec: 0.55,
    banditRegenPerSec: 0.26,
    wallMaxHp: 46,
    wallRegenPerSec: 0.4,
    radius: 60,
    farmBonusTroops: 18,
    farmMilitaryScore: 35,
    get summary() { return tr('ce.t.sts', "Roaming bandit AI! Clearing grants +18 troops, +35 Mil. Score & drops a tactical item!"); },
  },
  KHO_LUONG: {
    tier: 'KHO_LUONG',
    get name() { return tr('ce.t.kl', "Roadside Granary"); },
    icon: '🌾',
    defaultTroops: 12,
    cap: Infinity,
    regenPerSec: 0.55,
    wallMaxHp: 30,
    wallRegenPerSec: 0.35,
    radius: 60,
    defenseBonus: 0.04,
    grainPerSec: 7.2,
    grainLoot: 55,
    globalRegenPct: 0.18,
    globalAttackBonus: 0.08,
    captureBonusTroops: 12,
    captureReserveBonus: 8,
    turret: { kind: 'ARCHER', get name() { return tr('ce.tur.kl', "Granary Guards"); }, range: 235, interval: 1.9, baseDmg: 1, splashRadius: 0, minTroops: 4 },
    get summary() { return tr('ce.t.kls', "Thin-walled granary, easy to seize (basic archer guards). Larger garrison boosts grain output (up to +80%)!"); },
  },
  DICH_TRAM: {
    tier: 'DICH_TRAM',
    get name() { return tr('ce.t.dt', "Supply Relay"); },
    icon: '⛺',
    defaultTroops: 14,
    cap: Infinity,
    regenPerSec: 0.54,
    wallMaxHp: 42,
    wallRegenPerSec: 0.6,
    radius: 58,
    marchSpeedPct: 0.18,
    transitHealPct: 0.15,
    get summary() { return tr('ce.t.dts', "+18% faction march speed · Passing allied marches gain +15% reinforcement troops!"); },
  },
  QUAN_AI_BIEN: {
    tier: 'QUAN_AI_BIEN',
    get name() { return tr('ce.t.qa', "Border Pass"); },
    icon: '🏰',
    defaultTroops: 44,
    cap: Infinity,
    regenPerSec: 0.82,
    wallMaxHp: 122,
    wallRegenPerSec: 1.15,
    radius: 72,
    defenseBonus: 0.38,
    globalDefenseBonus: 0.14,
    turret: { kind: 'CANNON', get name() { return tr('ce.tur.qa', "Pass Trebuchet"); }, range: 445, interval: 1.9, baseDmg: 3, splashRadius: 88, minTroops: 8 },
    get summary() { return tr('ce.t.qas', "Heavy chokepoint (+38% local DEF, +14% faction DEF) · 💣 Trebuchet bombards roads (445px)!"); },
  },
  DOANH_TRAI_TAM: {
    tier: 'DOANH_TRAI_TAM',
    get name() { return tr('ce.t.tc', "Temporary Field Camp"); },
    icon: '🏕️',
    defaultTroops: 18,
    cap: Infinity,
    regenPerSec: 0.6,
    wallMaxHp: 52,
    wallRegenPerSec: 0.7,
    radius: 60,
    defenseBonus: 0.22,
    transitHealPct: 0.1,
    turret: { kind: 'ARCHER', get name() { return tr('ce.tur.tc', "Camp Archers"); }, range: 275, interval: 1.5, baseDmg: 2, splashRadius: 0, minTroops: 5 },
    get summary() { return tr('ce.t.tcs', "Built field base (95s): +22% DEF, 🏹 short-range archers (275px), +0.6/s, +10% resupply; safely withdraws on expiry!"); },
  },
  BEN_THUY_QUAN: {
    tier: 'BEN_THUY_QUAN',
    get name() { return tr('ce.t.bt', "Naval Dock"); },
    icon: '⚓',
    defaultTroops: 20,
    cap: Infinity,
    regenPerSec: 0.65,
    wallMaxHp: 56,
    wallRegenPerSec: 0.7,
    radius: 60,
    defenseBonus: 0.16,
    boatSpeedBonus: 0.35,
    turret: { kind: 'ARCHER', get name() { return tr('ce.tur.bt', "Marine Archers"); }, range: 295, interval: 1.55, baseDmg: 2, splashRadius: 0, minTroops: 6 },
    get summary() { return tr('ce.t.bts', "Grants +35% Warship speed across rivers/seas & ignores Flood penalties faction-wide!"); },
  },
  LO_REN: {
    tier: 'LO_REN',
    get name() { return tr('ce.t.lr', "Weapons Forge"); },
    icon: '⚒️',
    defaultTroops: 22,
    cap: Infinity,
    regenPerSec: 0.62,
    wallMaxHp: 56,
    wallRegenPerSec: 0.7,
    radius: 60,
    defenseBonus: 0.15,
    globalAttackBonus: 0.16,
    get summary() { return tr('ce.t.lrs', "Forges keen steel: +16% ATK for all allied troops & generals!"); },
  },
  DAI_PHONG_HOA: {
    tier: 'DAI_PHONG_HOA',
    get name() { return tr('ce.t.dph', "Beacon Tower (Scout)"); },
    icon: '🗼',
    defaultTroops: 16,
    cap: Infinity,
    regenPerSec: 0.54,
    wallMaxHp: 50,
    wallRegenPerSec: 0.6,
    radius: 58,
    defenseBonus: 0.18,
    scoutRangeBonus: 230,
    get summary() { return tr('ce.t.dphs', "Lights signal fires: +230px scout vision through Fog & faster enemy detection!"); },
  },
  GIAO_LO: {
    tier: 'GIAO_LO',
    get name() { return tr('ce.t.nb', "Strategic Crossroads"); },
    icon: '🚏',
    defaultTroops: 8,
    cap: Infinity,
    regenPerSec: 0.3,
    wallMaxHp: 28,
    wallRegenPerSec: 0.45,
    radius: 46,
    defenseBonus: 0.08,
    marchSpeedPct: 0.08,
    grainPerSec: 0.9,
    grainLoot: 10,
    get summary() { return tr('ce.t.nbs', "3/4-way road junction · Holding grants +8% march speed and prime spots for 🥷 Ambushes / 🚧 Barricades!"); },
  },
  Y_XA: {
    tier: 'Y_XA',
    get name() { return tr('ce.t.yx', "Field Infirmary"); },
    icon: '🏥',
    defaultTroops: 16,
    cap: Infinity,
    regenPerSec: 0.65,
    wallMaxHp: 46,
    wallRegenPerSec: 0.6,
    radius: 58,
    defenseBonus: 0.12,
    woundedRecoveryBonus: 0.18,
    generalHealMult: 2.0,
    grainPerSec: 1.8,
    grainLoot: 15,
    get summary() { return tr('ce.t.yxs', "Saves +18% wounded troops & doubles wounded General HP recovery (×2)!"); },
  },
  CANH_DONG_TRE: {
    tier: 'CANH_DONG_TRE',
    get name() { return tr('ce.t.tre', "Bamboo Grove"); },
    icon: '🎋',
    defaultTroops: 14,
    cap: Infinity,
    regenPerSec: 0.56,
    wallMaxHp: 40,
    wallRegenPerSec: 0.55,
    radius: 56,
    defenseBonus: 0.08,
    productionBonus: { ARCHER: 0.28 },
    grainPerSec: 0.9,
    grainLoot: 12,
    get summary() { return tr('ce.t.tres', "+28% Archer production for connected cities!"); },
  },
  QUANG_SAT: {
    tier: 'QUANG_SAT',
    get name() { return tr('ce.t.sat', "Iron Mine"); },
    icon: '⛏️',
    defaultTroops: 18,
    cap: Infinity,
    regenPerSec: 0.58,
    wallMaxHp: 52,
    wallRegenPerSec: 0.6,
    radius: 58,
    defenseBonus: 0.14,
    productionBonus: { INFANTRY: 0.25, SIEGE: 0.15 },
    grainPerSec: 0.6,
    grainLoot: 12,
    get summary() { return tr('ce.t.sats', "+25% Infantry & +15% Siege production for connected cities!"); },
  },
  THAO_NGUYEN_NGUA: {
    tier: 'THAO_NGUYEN_NGUA',
    get name() { return tr('ce.t.ngua', "Horse Pasture"); },
    icon: '🐎',
    defaultTroops: 20,
    cap: Infinity,
    regenPerSec: 0.6,
    wallMaxHp: 44,
    wallRegenPerSec: 0.55,
    radius: 58,
    defenseBonus: 0.06,
    marchSpeedPct: 0.06,
    productionBonus: { CAVALRY: 0.3 },
    grainPerSec: 1.2,
    grainLoot: 14,
    get summary() { return tr('ce.t.nguas', "+30% Cavalry production & +6% march speed for connected cities!"); },
  },
  XUONG_MOC: {
    tier: 'XUONG_MOC',
    get name() { return tr('ce.t.moc', "Timber Workshop"); },
    icon: '🪵',
    defaultTroops: 22,
    cap: Infinity,
    regenPerSec: 0.56,
    wallMaxHp: 54,
    wallRegenPerSec: 0.65,
    radius: 58,
    defenseBonus: 0.12,
    productionBonus: { SIEGE: 0.35 },
    grainPerSec: 0.6,
    grainLoot: 14,
    get summary() { return tr('ce.t.mocs', "+35% Siege training speed for connected cities!"); },
  },
  CANH_DONG: {
    tier: 'CANH_DONG',
    get name() { return tr('ce.t.lua', "Golden Rice Field"); },
    icon: '🌾',
    defaultTroops: 15,
    cap: Infinity,
    regenPerSec: 0.58,
    wallMaxHp: 38,
    wallRegenPerSec: 0.5,
    radius: 60,
    defenseBonus: 0.04,
    globalRegenPct: 0.12,
    grainPerSec: 8.3,
    grainLoot: 35,
    get summary() { return tr('ce.t.luas', "Strategic farmland: +5.5 grain/s, +35 instant grain loot & +12% faction regen (weak defense!)."); },
  },
  TRAI_CHAN_NUOI: {
    tier: 'TRAI_CHAN_NUOI',
    get name() { return tr('ce.t.cn', "Livestock Ranch"); },
    icon: '🐄',
    defaultTroops: 16,
    cap: Infinity,
    regenPerSec: 0.58,
    wallMaxHp: 42,
    wallRegenPerSec: 0.5,
    radius: 60,
    defenseBonus: 0.08,
    marchSpeedPct: 0.1,
    globalAttackBonus: 0.08,
    grainPerSec: 7.2,
    grainLoot: 30,
    get summary() { return tr('ce.t.cns', "Supplies meat & mounts: +4.8 grain/s, +30 loot, +10% march speed & +8% ATK!"); },
  },
  BAI_CA: {
    tier: 'BAI_CA',
    get name() { return tr('ce.t.ca', "Fishing Village"); },
    icon: '🐟',
    defaultTroops: 15,
    cap: Infinity,
    regenPerSec: 0.56,
    wallMaxHp: 40,
    wallRegenPerSec: 0.5,
    radius: 60,
    defenseBonus: 0.1,
    boatSpeedBonus: 0.15,
    grainPerSec: 7.8,
    winterImmuneGrain: true,
    grainLoot: 30,
    get summary() { return tr('ce.t.cas', "Year-round seafood: +5.2 grain/s (NO Winter penalty!), +30 loot & +15% warship speed!"); },
  },
  RUNG_SAN: {
    tier: 'RUNG_SAN',
    get name() { return tr('ce.t.rs', "Hunting Forest & Lumber"); },
    icon: '🦌',
    defaultTroops: 17,
    cap: Infinity,
    regenPerSec: 0.56,
    wallMaxHp: 44,
    wallRegenPerSec: 0.55,
    radius: 60,
    defenseBonus: 0.18,
    ambushDamageBonus: 0.15,
    buildDiscountPct: 0.2,
    grainPerSec: 6.6,
    grainLoot: 25,
    get summary() { return tr('ce.t.rss', "Game & timber: +4.4 grain/s, +25 loot, +15% Ambush DMG & -20% Road/Camp/Cannon troop cost!"); },
  },
});

// === HỆ THỐNG ĐỊA HÌNH CHIẾN THUẬT (ƯU ĐIỂM & NHƯỢC ĐIỂM RIÊNG RÕ RỆT) ===
export const TERRAIN_TACTICAL_RULES = Object.freeze({
  DONG_BANG: {
    code: 'DONG_BANG',
    get name() { return tr('ce.ter.db', "Plains"); },
    icon: '🌾',
    color: '#9ad66b',
    defenseBonus: -0.08,
    attackBonus: 0.06,
    marchSpeedMult: 1.14,
    grainYieldMult: 1.28,
    grainUpkeepMult: 1.0,
    ambushBonus: 0,
    cannonMult: 1.05,
    get pros() { return tr('ce.ter.dbp', "+14% march speed · +28% grain output"); },
    get cons() { return tr('ce.ter.dbc', "-8% DEF (open ground, easy to flank)"); },
  },
  NUI: {
    code: 'NUI',
    get name() { return tr('ce.ter.nui', "Mountains"); },
    icon: '⛰️',
    color: '#c7b299',
    defenseBonus: 0.28,
    attackBonus: 0,
    marchSpeedMult: 0.78,
    grainYieldMult: 0.82,
    grainUpkeepMult: 1.08,
    ambushBonus: 0.14,
    cannonMult: 1.15,
    get pros() { return tr('ce.ter.nuip', "+28% DEF · +15% high-ground cannon/archer power"); },
    get cons() { return tr('ce.ter.nuic', "-22% march speed · -18% grain (rocky soil)"); },
  },
  RUNG: {
    code: 'RUNG',
    get name() { return tr('ce.ter.rung', "Forest"); },
    icon: '🌲',
    color: '#5ec776',
    defenseBonus: 0.16,
    attackBonus: 0,
    marchSpeedMult: 0.88,
    grainYieldMult: 1.15,
    grainUpkeepMult: 0.95,
    ambushBonus: 0.22,
    cannonMult: 0.85,
    get pros() { return tr('ce.ter.rungp', "+22% Ambush DMG · +16% DEF · +15% hunting grain"); },
    get cons() { return tr('ce.ter.rungc', "-12% march speed · -15% Cannon power (canopy cover)"); },
  },
  SONG: {
    code: 'SONG',
    get name() { return tr('ce.ter.song', "Riverbank"); },
    icon: '🌊',
    color: '#6ecdf2',
    defenseBonus: 0.14,
    attackBonus: 0,
    marchSpeedMult: 0.86,
    grainYieldMult: 1.22,
    grainUpkeepMult: 0.96,
    ambushBonus: 0.12,
    cannonMult: 1.0,
    get pros() { return tr('ce.ter.songp', "+22% grain & fish · +14% riverbank DEF (Mid-Crossing Strike)"); },
    get cons() { return tr('ce.ter.songc', "Must board boats to cross (-22% to -44% speed in floods)"); },
  },
  DOI: {
    code: 'DOI',
    get name() { return tr('ce.ter.doi', "Hills"); },
    icon: '🏔️',
    color: '#d4b77a',
    defenseBonus: 0.16,
    attackBonus: 0.05,
    marchSpeedMult: 0.92,
    grainYieldMult: 1.02,
    grainUpkeepMult: 1.0,
    ambushBonus: 0.08,
    cannonMult: 1.1,
    get pros() { return tr('ce.ter.doip', "+16% DEF · +10% cannon power · +5% downhill ATK"); },
    get cons() { return tr('ce.ter.doic', "-8% uphill march speed"); },
  },
  SA_MAC: {
    code: 'SA_MAC',
    get name() { return tr('ce.ter.sm', "Desert"); },
    icon: '🏜️',
    color: '#f0be67',
    defenseBonus: -0.05,
    attackBonus: 0.12,
    marchSpeedMult: 0.95,
    grainYieldMult: 0.72,
    grainUpkeepMult: 1.25,
    ambushBonus: 0.06,
    cannonMult: 0.92,
    get pros() { return tr('ce.ter.smp', "+12% cavalry charge · sandstorms conceal marches"); },
    get cons() { return tr('ce.ter.smc', "+25% grain upkeep · -28% grain output · -5% DEF"); },
  },
  BIEN: {
    code: 'BIEN',
    get name() { return tr('ce.ter.bien', "Island · Coast"); },
    icon: '⛵',
    color: '#66d9ff',
    defenseBonus: 0.2,
    attackBonus: 0,
    marchSpeedMult: 0.88,
    grainYieldMult: 1.3,
    grainUpkeepMult: 0.95,
    ambushBonus: 0.08,
    cannonMult: 1.0,
    get pros() { return tr('ce.ter.bienp', "+30% year-round fish grain · +20% island DEF"); },
    get cons() { return tr('ce.ter.bienc', "Requires naval crossing, affected by tides"); },
  },
});

export function getTerrainTacticalInfo(terrainCode = 'DONG_BANG') {
  return TERRAIN_TACTICAL_RULES[terrainCode] || TERRAIN_TACTICAL_RULES.DONG_BANG;
}

// === HỆ THỐNG LƯƠNG THỰC & HẬU CẦN DÀI HẠN ===
export const GRAIN_LOGISTICS_RULES = Object.freeze({
  INITIAL_GRAIN: 185,
  MAX_GRAIN: 999,
  ABUNDANT_THRESHOLD: 140,
  STARVE_THRESHOLD: 35,
  UPKEEP_PER_GARRISON_TROOP: 0.032,
  UPKEEP_PER_MARCH_TROOP: 0.024,
  GARRISON_BONUS_PER_TROOP: 0.012, // +1.2% sản lượng mỗi lính đồn trú tại Kho lúa / trại tài nguyên
  GARRISON_BONUS_CAP: 0.8, // Trần tối đa +80% (khoảng 67 lính) để tránh lạm phát tài nguyên
  MARCH_GRAIN_PER_TROOP: 1.45,
});

export const POPULATION_RULES = Object.freeze({
  CIVILIAN_TO_TROOP_RATIO: 10, // Chuẩn lịch sử 10 dân nuôi 1 lính
  MIN_POP_FLOOR_RATIO: 0.12, // Không rút dân đi lính dưới 12% trần dân số
  GRAIN_FLOOR_MULT: 0.42, // Sàn sản lượng lúa tối thiểu khi thành ít dân
  GRAIN_FULL_BONUS: 0.70, // Đầy dân -> đạt 112% sản lượng cơ bản
  CAPTURE_CASUALTY_RATIO: 0.32, // Hao hụt dân khi thành bị công phá đổi chủ
  BASE_GROWTH_PER_SEC: 4.8, // Tăng dân tự nhiên cơ bản/giây
  MIGRATION_BONUS_PER_SEC: 9.5, // Hút dân tự nhiên từ thành hậu phương đông dân kề cận
  DEMOBILIZE_RATIO: 0.5, // Giải ngũ 50% lính thừa về làm dân (Đồn điền)
  DEMOBILIZE_KEEP_MIN: 10, // Giữ lại tối thiểu 10 lính gác thành khi giải ngũ
  REAR_GUARD_MIN_DIST: 3, // Khoảng cách tối thiểu (>= 3 thành sau tiền tuyến) mới tự khóa tuyển quân Hậu phương
  REAR_MIN_GARRISON_BY_TIER: Object.freeze({
    DO_THANH: { base: 50, perLv: 10 },
    TRONG_TRAN: { base: 36, perLv: 8 },
    QUAN_AI_BIEN: { base: 32, perLv: 6 },
    HUYEN_THANH: { base: 24, perLv: 5 },
    KHO_LUONG: { base: 20, perLv: 4 },
    BEN_THUY_QUAN: { base: 20, perLv: 4 },
  }),
  REAR_MIN_GARRISON_DEFAULT: Object.freeze({ base: 14, perLv: 3 }),
  BASE_CAP_BY_TIER: Object.freeze({
    DO_THANH: 10500,
    TRONG_TRAN: 6200,
    QUAN_AI_BIEN: 4200,
    HUYEN_THANH: 3600,
    KHO_LUONG: 4500,
    CANH_DONG: 4200,
    TRAI_CHAN: 3600,
    TRAI_CHAN_NUOI: 3600,
    BAI_CA: 3400,
    RUNG_SAN: 2800,
    CANH_DONG_TRE: 3000,
    THAO_NGUYEN_NGUA: 3000,
    XUONG_MOC: 2800,
    QUANG_SAT: 2800,
    LO_REN: 2600,
    BEN_THUY_QUAN: 3200,
    DICH_TRAM: 2400,
    Y_XA: 2600,
    DAI_PHONG_HOA: 2200,
    DOANH_TRAI_TAM: 1800,
    TRAI_SON_TAC: 2000,
    GIAO_LO: 1600,
  }),
});

export function getCityPopulationCap(node) {
  const base = POPULATION_RULES.BASE_CAP_BY_TIER[node?.tier] || 3200;
  const lv = Math.max(1, Number(node?.cityLevel || 1));
  return Math.round(base * (1 + (lv - 1) * 0.15));
}

export function getRearGuardMinGarrison(node) {
  if (!node) return POPULATION_RULES.REAR_MIN_GARRISON_DEFAULT.base;
  const spec = POPULATION_RULES.REAR_MIN_GARRISON_BY_TIER[node.tier] || POPULATION_RULES.REAR_MIN_GARRISON_DEFAULT;
  const lv = Math.max(1, Number(node.cityLevel || 1));
  return spec.base + (lv - 1) * spec.perLv;
}

export function initNodePopulation(node) {
  if (!node) return;
  const cap = getCityPopulationCap(node);
  node.populationCap = cap;
  if (!Number.isFinite(node.population)) {
    const owned = Boolean(node.ownerId && node.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID);
    node.population = Math.round(cap * (owned ? 0.78 : 0.62));
  }
  node.popFrac = 0;
  if (!node.recruitMode) node.recruitMode = 'auto'; // 'auto' | 'on' | 'off'
  if (!Number.isFinite(node.frontlineDist)) node.frontlineDist = 0;
  node.isDeepRear = node.frontlineDist >= POPULATION_RULES.REAR_GUARD_MIN_DIST;
  node.migrationRate = 0;
}

export function computePopulationGrainMult(node) {
  if (!node || !Number.isFinite(node.population)) return 1;
  const cap = Math.max(100, Number(node.populationCap || getCityPopulationCap(node)));
  const ratio = Math.max(0, Math.min(1.15, Number(node.population) / cap));
  return Math.round((POPULATION_RULES.GRAIN_FLOOR_MULT + POPULATION_RULES.GRAIN_FULL_BONUS * ratio) * 100) / 100;
}

export function isNodeRecruitPaused(node, faction = null) {
  if (!node || !node.ownerId || node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) return false;
  if (node.recruitMode === 'off') return true;
  if (node.recruitMode === 'on') return false;
  const autoOn = faction ? faction.autoRearGuard !== false : true;
  return Boolean(autoOn && node.isDeepRear);
}

/**
 * Multi-source BFS siêu nhẹ (<0.02ms) phân tầng phòng thủ cho từng phe:
 * - frontlineDist = 0: Tiền tuyến (giáp địch / trung lập / đang bị quân địch tiến sát)
 * - frontlineDist = 1..2: Tuyến dự bị (cách tiền tuyến 1–2 thành — vẫn tuyển quân để chi viện kịp)
 * - frontlineDist >= 3: Hậu phương sâu (cách tiền tuyến >= 3 thành -> Auto khóa tuyển quân mở rộng, chỉ tự bù đủ lính giữ thành tối thiểu!)
 */
export function computeRearGuardDistances(nodes = [], adjacency = new Map(), convoys = [], isAllyFn = null) {
  if (!nodes.length) return;
  const byCode = Object.create(null);
  const byFaction = Object.create(null);
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    byCode[n.code] = n;
    n.frontlineDist = 0;
    n.isDeepRear = false;
    if (n.ownerId && n.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID) {
      if (!byFaction[n.ownerId]) byFaction[n.ownerId] = [];
      byFaction[n.ownerId].push(n);
    }
  }
  const sameSide = (a, b) => {
    if (!a || !b) return false;
    if (a === b) return true;
    return typeof isAllyFn === 'function' ? Boolean(isAllyFn(a, b)) : false;
  };
  // Đánh dấu thành bị đạo quân địch đang hành quân tới hoặc áp sát <= 380px
  const threatenedCodes = new Set();
  for (let i = 0; i < convoys.length; i += 1) {
    const c = convoys[i];
    if (!c || c._dead || c.isSupplyWagon) continue;
    const target = byCode[c.toCode];
    if (target && target.ownerId && !sameSide(target.ownerId, c.ownerId)) {
      threatenedCodes.add(target.code);
    }
    const finalTarget = c.finalToCode && c.finalToCode !== c.toCode ? byCode[c.finalToCode] : null;
    if (finalTarget && finalTarget.ownerId && !sameSide(finalTarget.ownerId, c.ownerId)) {
      threatenedCodes.add(finalTarget.code);
    }
  }
  for (const fid of Object.keys(byFaction)) {
    const owned = byFaction[fid];
    const distMap = Object.create(null);
    const queue = [];
    for (let i = 0; i < owned.length; i += 1) {
      const n = owned[i];
      let isFront = threatenedCodes.has(n.code);
      if (!isFront) {
        const adj = adjacency.get(n.code);
        if (adj) {
          for (const nbCode of adj) {
            const nb = byCode[nbCode];
            if (!nb || !sameSide(nb.ownerId, fid)) {
              isFront = true;
              break;
            }
          }
        }
      }
      if (isFront) {
        distMap[n.code] = 0;
        queue.push(n.code);
      }
    }
    let head = 0;
    while (head < queue.length) {
      const curCode = queue[head++];
      const curDist = distMap[curCode];
      const adj = adjacency.get(curCode);
      if (!adj) continue;
      for (const nbCode of adj) {
        if (distMap[nbCode] !== undefined) continue;
        const nb = byCode[nbCode];
        if (!nb || nb.ownerId !== fid) continue;
        distMap[nbCode] = curDist + 1;
        queue.push(nbCode);
      }
    }
    for (let i = 0; i < owned.length; i += 1) {
      const n = owned[i];
      const d = distMap[n.code] !== undefined ? distMap[n.code] : POPULATION_RULES.REAR_GUARD_MIN_DIST;
      n.frontlineDist = d;
      n.isDeepRear = d >= POPULATION_RULES.REAR_GUARD_MIN_DIST;
    }
  }
}

export const SUPPLY_WAGON_RULES = Object.freeze({
  SPEED_MULT: 1.3, // Nhanh hơn Bộ binh (0.94), Cung (1.0), Công thành (0.56); chậm hơn Kỵ binh (1.5) một chút
  MIN_GRAIN: 10,
  RAID_LOOT_RATIO: 0.75, // Địch cướp 75% lương nếu xe ngựa không có hộ tống
  ESCORT_RAID_LOOT_RATIO: 0.25, // Nếu có quân ta hộ tống gần đó, chỉ thất thoát 25%
  ESCORT_RADIUS_PX: 95,
});

export const OUTPOST_PRODUCTION_TIERS = new Set([
  'KHO_LUONG',
  'CANH_DONG',
  'BAI_CA',
  'TRAI_CHAN',
  'RUNG_SAN',
  'CANH_DONG_TRE',
  'QUANG_SAT',
  'THAO_NGUYEN_NGUA',
  'XUONG_MOC',
]);

/**
 * Hệ số tăng sản lượng nhờ đồn trú lính bên trong Kho lúa & trại tài nguyên độc lập.
 * Có trần tối đa +80% để cân bằng kinh tế.
 */
export function computeGarrisonProductionMult(node) {
  if (!node?.ownerId || node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) return 1;
  if (!OUTPOST_PRODUCTION_TIERS.has(node.tier)) return 1;
  const troops = Math.max(0, Math.floor(Number(node.troops || 0)));
  const bonus = Math.min(GRAIN_LOGISTICS_RULES.GARRISON_BONUS_CAP, troops * GRAIN_LOGISTICS_RULES.GARRISON_BONUS_PER_TROOP);
  return 1 + bonus;
}

/**
 * Ước tính kinh tế lương thực chi tiết tại từng thành / kho lúa.
 */
export function computeNodeGrainEconomy(node, season = null) {
  const localGrain = Math.max(0, Math.floor(Number(node?.localGrain ?? 0)));
  const localGrainMax = Number(node?.localGrainMax || (node?.tier === 'KHO_LUONG' ? 2400 : 1400));
  const isOutpost = OUTPOST_PRODUCTION_TIERS.has(node?.tier);
  const garrisonMult = computeGarrisonProductionMult(node);
  const garrisonBonusPct = Math.round((garrisonMult - 1) * 100);
  const factionRatePerSec = computeNodeGrainPerSec(node, season);
  const owned = Boolean(node?.ownerId && node.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID);
  const popMult = computePopulationGrainMult(node);
  const population = Math.max(0, Math.floor(Number(node?.population ?? getCityPopulationCap(node) * 0.78)));
  const populationCap = Math.max(100, Math.round(Number(node?.populationCap || getCityPopulationCap(node))));
  const popPct = Math.round((population / populationCap) * 100);
  const recommendedTroops = Math.floor(population / POPULATION_RULES.CIVILIAN_TO_TROOP_RATIO);
  const baseLocalTier = Number(CITY_TIER_RULES[node?.tier]?.grainPerSec || (node?.tier === 'KHO_LUONG' ? 7.2 : 1.8));
  const ratePerSec = owned ? Math.round(Math.max(0.8, baseLocalTier * 3.5 * garrisonMult * popMult) * 10) / 10 : 0;
  const ratePerMin = Math.round(ratePerSec * 60);
  const ratePerHour = Math.round(ratePerSec * 3600);
  const terrain = getTerrainTacticalInfo(node?.terrain);
  const upkeepPerTroop = GRAIN_LOGISTICS_RULES.UPKEEP_PER_GARRISON_TROOP * (terrain.grainUpkeepMult || 1);
  const maxSustainedTroops = owned ? Math.floor(factionRatePerSec / Math.max(0.01, upkeepPerTroop)) : 0;
  const maxMarchTroops = localGrain >= 20 ? Math.floor(localGrain / GRAIN_LOGISTICS_RULES.MARCH_GRAIN_PER_TROOP) : 0;
  return {
    localGrain,
    localGrainMax,
    ratePerSec,
    ratePerMin,
    ratePerHour,
    factionRatePerSec,
    garrisonBonusPct,
    garrisonBonusCapPct: Math.round(GRAIN_LOGISTICS_RULES.GARRISON_BONUS_CAP * 100),
    maxSustainedTroops,
    maxMarchTroops,
    isOutpost,
    population,
    populationCap,
    popPct,
    popGrainMult: popMult,
    recommendedTroops,
  };
}

export function evaluateGrainStatus(grain = GRAIN_LOGISTICS_RULES.INITIAL_GRAIN) {
  const g = Math.max(0, Number(grain ?? GRAIN_LOGISTICS_RULES.INITIAL_GRAIN));
  if (g >= GRAIN_LOGISTICS_RULES.ABUNDANT_THRESHOLD) {
    return {
      code: 'DU_LUONG',
      label: tr('ce.gs.high', 'Surplus'),
      icon: '🌾',
      color: '#8ff5b5',
      attackMult: 1.12,
      regenMult: 1.15,
      speedMult: 1.06,
      summary: tr('ce.gs.highs', 'Abundant grain!'),
    };
  }
  if (g >= GRAIN_LOGISTICS_RULES.STARVE_THRESHOLD) {
    return {
      code: 'ON_DINH',
      label: tr('ce.gs.ok', 'Steady'),
      icon: '🌾',
      color: '#ffe694',
      attackMult: 1.0,
      regenMult: 1.0,
      speedMult: 1.0,
      summary: tr('ce.gs.oks', 'Steady grain!'),
    };
  }
  if (g > 0) {
    return {
      code: 'THIEU_LUONG',
      label: tr('ce.gs.low', 'Low Grain!'),
      icon: '⚠️',
      color: '#ffab5e',
      attackMult: 0.82,
      regenMult: 0.45,
      speedMult: 0.84,
      summary: tr('ce.gs.lows', 'Severe shortage!'),
    };
  }
  return {
    code: 'CAN_KIET',
    label: tr('ce.gs.empty', 'Starving!'),
    icon: '💀',
    color: '#ff6e5c',
    attackMult: 0.72,
    regenMult: 0.0,
    speedMult: 0.76,
    summary: tr('ce.gs.emptys', 'Granary empty!'),
  };
}

export function computeNodeGrainPerSec(node, season = null) {
  if (!node?.ownerId || node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) return 0;
  const tier = CITY_TIER_RULES[node.tier];
  const terrain = getTerrainTacticalInfo(node.terrain);
  const baseByTier = tier?.grainPerSec !== undefined
    ? tier.grainPerSec
    : node.tier === 'DO_THANH'
      ? 5.4
      : node.tier === 'TRONG_TRAN'
        ? 3.9
        : node.tier === 'KHO_LUONG'
          ? 7.2
          : node.tier === 'HUYEN_THANH'
            ? 3.0
            : 2.1;
  const seasonMult = season?.code === 'DONG'
    ? (tier?.winterImmuneGrain ? 1.0 : 0.78)
    : season?.code === 'THU'
      ? 1.18
      : season?.code === 'XUAN'
        ? 1.08
        : 1.0;
  const garrisonMult = computeGarrisonProductionMult(node);
  const popMult = computePopulationGrainMult(node);
  const yieldMult = Number(node.yieldMult || 1);
  return Math.round(baseByTier * (terrain.grainYieldMult || 1) * seasonMult * garrisonMult * popMult * yieldMult * 100) / 100;
}

export function computeFactionGrainBalance(faction, allNodes = [], activeConvoys = [], season = null) {
  if (!faction || faction.eliminated) {
    return { incomePerSec: 0, upkeepPerSec: 0, netPerSec: 0, garrisonTroops: 0, marchingTroops: 0 };
  }
  let incomePerSec = 0;
  let garrisonTroops = 0;
  let upkeepWeighted = 0;
  for (let i = 0; i < allNodes.length; i += 1) {
    const n = allNodes[i];
    if (n.ownerId !== faction.id) continue;
    incomePerSec += computeNodeGrainPerSec(n, season);
    const tr = Math.max(0, Number(n.troops || 0));
    garrisonTroops += tr;
    const tInfo = getTerrainTacticalInfo(n.terrain);
    upkeepWeighted += tr * GRAIN_LOGISTICS_RULES.UPKEEP_PER_GARRISON_TROOP * (tInfo.grainUpkeepMult || 1);
  }
  let marchingTroops = 0;
  for (let i = 0; i < activeConvoys.length; i += 1) {
    const c = activeConvoys[i];
    if (c.ownerId !== faction.id || c.isBandit) continue;
    const tr = Math.max(0, Number(c.troops || 0));
    marchingTroops += tr;
    upkeepWeighted += tr * GRAIN_LOGISTICS_RULES.UPKEEP_PER_MARCH_TROOP;
  }
  const winterExtra = season?.code === 'DONG' ? 1.16 : 1.0;
  const upkeepPerSec = Math.round(upkeepWeighted * winterExtra * 100) / 100;
  const inc = Math.round(incomePerSec * 100) / 100;
  return {
    incomePerSec: inc,
    upkeepPerSec,
    netPerSec: Math.round((inc - upkeepPerSec) * 100) / 100,
    garrisonTroops: Math.floor(garrisonTroops),
    marchingTroops: Math.floor(marchingTroops),
  };
}

export function resolveAmbushCannonClash(convoy, cannon) {
  const incoming = Math.max(1, Math.floor(convoy.troops || 0));
  const hp = Math.max(1, Math.floor(cannon.hp || 1));
  if (incoming <= hp) {
    return { destroyed: false, remainingHp: Math.max(0, hp - incoming), remainingTroops: 0 };
  }
  return { destroyed: true, remainingHp: 0, remainingTroops: Math.max(1, incoming - hp) };
}

export function computeCitadelTurretDamage(node, hasPho1 = false) {
  const turret = CITY_TIER_RULES[node?.tier]?.turret;
  if (!turret || !node?.ownerId || node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) return 0;
  if (Math.floor(node.troops || 0) < turret.minTroops) return 0;
  const garrisonScale = Math.min(3, Math.floor((node.troops || 0) / 50));
  return turret.baseDmg + garrisonScale + (hasPho1 ? 1 : 0);
}

export const CONQUEST_TACTICAL_ITEMS = Object.freeze({
  CHAN_DUONG: {
    code: 'CHAN_DUONG',
    get name() { return tr('ce.it.cm', "Road Barricade"); },
    icon: '🚧',
    duration: CONQUEST_CONSTANTS.ROADBLOCK_DURATION_SEC,
    hp: CONQUEST_CONSTANTS.ROADBLOCK_HP,
    dropRate: 22,
    get desc() { return tr('ce.it.cmd', "Blocks 1 road for 22s (enemies halted & take heavy losses; allies pass freely)!"); },
    get guide() { return tr('ce.it.cmg', "Trỏ vào thành đang bị địch tiến đánh (hoặc chọn 2 thành nối nhau) rồi bấm Dùng để dựng chướng ngại gỗ vót nhọn chặn giữa đường."); },
  },
  HOA_CONG: {
    code: 'HOA_CONG',
    get name() { return tr('ce.it.hc', "Road Fire Attack"); },
    icon: '🔥',
    radius: 290,
    damagePct: 0.32,
    dropRate: 16,
    get desc() { return tr('ce.it.hcd', "Ignites around selected city, burning 32% of all enemy troops within 290px!"); },
    get guide() { return tr('ce.it.hcg', "Trỏ vào thành có nhiều đạo quân địch đang áp sát trong bán kính 290px rồi kích hoạt để phóng dầu hỏa đốt cháy 32% quân số địch."); },
  },
  THAN_TOC: {
    code: 'THAN_TOC',
    get name() { return tr('ce.it.tt', "Rapid March Order"); },
    icon: '📯',
    duration: 12,
    speedBonus: 0.85,
    attackBonus: 0.2,
    dropRate: 14,
    get desc() { return tr('ce.it.ttd', "For 12s, all armies gain +85% march speed & +20% attack power!"); },
    get guide() { return tr('ce.it.ttg', "Kích hoạt lúc đang tổng tiến công hoặc cần chi viện gấp: toàn quân tăng +85% tốc độ hành quân và +20% sức đánh trong 12 giây."); },
  },
  LUONG_KHO: {
    code: 'LUONG_KHO',
    get name() { return tr('ce.it.lk', "Lương Khô Cấp Cứu"); },
    icon: '🎒',
    localGrainGain: 320,
    factionGrainGain: 80,
    dropRate: 15,
    get desc() { return tr('ce.it.lkd', "Tiếp tế khẩn +320 kg lương kho vào thành đang trỏ (hoặc thành đói nhất) & +80 lương tổng cục."); },
    get guide() { return tr('ce.it.lkg', "Trỏ vào thành đang bị cô lập/thiếu lương rồi kích hoạt để phát khẩu phần lương khô dự trữ, tránh quân sĩ bị đói giảm sĩ khí."); },
  },
  XUNG_XA: {
    code: 'XUNG_XA',
    get name() { return tr('ce.it.xx', "Xung Xa Công Thành"); },
    icon: '🪵',
    wallDamagePct: 0.45,
    wallDamageMin: 35,
    stunSec: 4,
    dropRate: 12,
    get desc() { return tr('ce.it.xxd', "Đập vỡ ngay 45% độ bền tường (tối thiểu 35 HP) của thành địch đang trỏ & làm choáng chòi canh 4s."); },
    get guide() { return tr('ce.it.xxg', "Trỏ vào thành địch tường dày (Đô Thành, Trọng Trấn, Quan Ải) ngay trước khi quân ta tới để phá tường và giảm thương vong công thành."); },
  },
  GIA_CO_TUONG: {
    code: 'GIA_CO_TUONG',
    get name() { return tr('ce.it.gc', "Gỗ Đá Gia Cố Thành"); },
    icon: '🧱',
    wallHealPct: 0.55,
    militiaBonus: 15,
    dropRate: 11,
    get desc() { return tr('ce.it.gcd', "Vá ngay +55% độ bền tường thành cho thành ta đang trỏ & huy động thêm +15 lính nghĩa dũng giữ thành."); },
    get guide() { return tr('ce.it.gcg', "Trỏ vào thành tiền tuyến sắp vỡ tường hoặc bị vây gấp rồi kích hoạt để gia cố tường bằng gỗ đá và bổ sung quân đồn trú tại chỗ."); },
  },
  THAM_MA: {
    code: 'THAM_MA',
    get name() { return tr('ce.it.tm', "Đội Thám Mã Tiền Tiêu"); },
    icon: '🐎',
    radius: 650,
    duration: 22,
    dropRate: 10,
    get desc() { return tr('ce.it.tmd', "Phái kỵ binh trinh sát soi sáng mọi thành địch & phá lộ quân mai phục trong bán kính 650px trong 22s."); },
    get guide() { return tr('ce.it.tmg', "Trỏ vào vùng đất địch bị che sương mù hoặc tuyến đường nghi có mai phục rồi kích hoạt để xem rõ quân số và vị trí ẩn nấp của địch."); },
  },
});

export const REGION_LEGACY_MILESTONES = Object.freeze([
  { minScore: 100, code: 'QUAN_UY_1', icon: '🏅', get name() { return tr('ce.ms.1', "Martial Might I"); }, attackBonus: 0.06, regenBonus: 0, defenseBonus: 0, speedBonus: 0, get desc() { return tr('ce.ms.1d', "+6% ATK army-wide"); } },
  { minScore: 250, code: 'BACH_CHIEN', icon: '🎖️', get name() { return tr('ce.ms.2', "Hundred Battles"); }, attackBonus: 0, regenBonus: 0.2, defenseBonus: 0, speedBonus: 0, get desc() { return tr('ce.ms.2d', "+0.2 troops/s in all cities"); } },
  { minScore: 450, code: 'THIET_BICH', icon: '🛡️', get name() { return tr('ce.ms.3', "Iron Wall"); }, attackBonus: 0, regenBonus: 0, defenseBonus: 0.1, speedBonus: 0, get desc() { return tr('ce.ms.3d', "+10% city defense"); } },
  { minScore: 700, code: 'KY_DAO', icon: '🐎', get name() { return tr('ce.ms.4', "Swift Cavalry"); }, attackBonus: 0.08, regenBonus: 0, defenseBonus: 0, speedBonus: 0.12, get desc() { return tr('ce.ms.4d', "+12% march speed & +8% ATK"); } },
]);

export const CONQUEST_NODE_TRAITS = Object.freeze({
  TRONG_TRAN: { code: 'TRONG_TRAN', get name() { return tr('ce.tr.tt', "Imperial Stronghold"); }, icon: '🏛️', color: '#f2c14e', localRegenBonus: 0.6, globalRegenPct: 0.15, get summary() { return tr('ce.tr.tts', "+15% regen faction-wide."); } },
  VUA_LUONG: { code: 'VUA_LUONG', get name() { return tr('ce.tr.vl', "Granary Heartland"); }, icon: '🌾', color: '#75c484', localRegenBonus: 0.4, globalRegenPct: 0.08, get summary() { return tr('ce.tr.vls', "+8% regen faction-wide."); } },
  KY_MA: { code: 'KY_MA', get name() { return tr('ce.tr.km', "Cavalry Country"); }, icon: '🐎', color: '#e89543', localRegenBonus: 0.2, marchSpeedPct: 0.2, get summary() { return tr('ce.tr.kms', "+20% march & reinforcement speed."); } },
  QUAN_AI: { code: 'QUAN_AI', get name() { return tr('ce.tr.qa', "Strategic Pass"); }, icon: '🏯', color: '#6bb6ce', localRegenBonus: 0.15, defenseBonus: 0.25, get summary() { return tr('ce.tr.qas', "+25% garrison defense."); } },
  XUONG_BINH: { code: 'XUONG_BINH', get name() { return tr('ce.tr.xb', "Master Forge"); }, icon: '⚒️', color: '#e36455', localRegenBonus: 0.25, attackBonus: 0.18, get summary() { return tr('ce.tr.xbs', "+18% attack power."); } },
});

export const CONQUEST_HUNT_BUFFS = Object.freeze([
  { code: 'AN_TIN_HOANG_DE', get name() { return tr('ce.hb.1', "Imperial Seal"); }, icon: '👑', regenBonus: 0.45, attackBonus: 0, defenseBonus: 0, speedBonus: 0, get desc() { return tr('ce.hb.1d', "+0.45 troops/s all cities!"); } },
  { code: 'KHO_LUONG_CO', get name() { return tr('ce.hb.2', "Han Granary"); }, icon: '🌾', regenBonus: 0.3, attackBonus: 0, defenseBonus: 0.12, speedBonus: 0, get desc() { return tr('ce.hb.2d', "+0.3 troops/s & +12% DEF!"); } },
  { code: 'BINH_PHAP_TON_TU', get name() { return tr('ce.hb.3', "Art of War"); }, icon: '📜', regenBonus: 0, attackBonus: 0.18, defenseBonus: 0, speedBonus: 0.12, get desc() { return tr('ce.hb.3d', "+18% ATK & +12% march speed!"); } },
  { code: 'THIEN_MA_QUAN', get name() { return tr('ce.hb.4', "Heavenly Steeds"); }, icon: '🐎', regenBonus: 0.15, attackBonus: 0.1, defenseBonus: 0, speedBonus: 0.24, get desc() { return tr('ce.hb.4d', "+24% march speed & +0.15/s!"); } },
]);

export const GENERAL_GARRISON_BUFFS = Object.freeze({
  CHU_CONG: {
    maxHp: 140,
    healPerSec: 3.2,
    regenPerSec: 0.75,
    neighborRegenPct: 0.1,
    attackBonus: 0.1,
    defenseBonus: 0.12,
    speedBonus: 0.05,
    siegeWallBonus: 0.1,
    wallRegenBonusPct: 0.15,
    wallDamageReduction: 0.08,
    enemyAttackDebuff: 0.1,
    enemyDefenseDebuff: 0.05,
    woundedShare: 0.25,
    auraTag: '👑+Uy',
    animStyle: 'EMPEROR',
    get allySummary() { return tr('ce.gb.1a', "+0.75 troops/s, +10% adjacent regen, +10% ATK & +12% DEF for led army"); },
    get enemySummary() { return tr('ce.gb.1e', "Imperial Aura: -10% ATK to enemies attacking this city/army"); },
    get summary() { return tr('ce.gb.1s', "+0.75/s, +10% adj. regen · -10% enemy ATK"); },
  },
  DAI_TUONG: {
    maxHp: 160,
    healPerSec: 3.5,
    regenPerSec: 0.3,
    neighborRegenPct: 0,
    attackBonus: 0.28,
    defenseBonus: 0.08,
    speedBonus: 0.06,
    siegeWallBonus: 0.35,
    wallRegenBonusPct: 0,
    wallDamageReduction: 0,
    enemyAttackDebuff: 0.06,
    enemyDefenseDebuff: 0.15,
    woundedShare: 0.25,
    get auraTag() { return tr('ce.gb.2t', "⚔️+Siege"); },
    animStyle: 'WARLORD',
    get allySummary() { return tr('ce.gb.2a', "+28% charge ATK & +35% wall-breaking damage"); },
    get enemySummary() { return tr('ce.gb.2e', "Armor Sundering: shreds -15% enemy city/troop DEF"); },
    get summary() { return tr('ce.gb.2s', "+28% ATK · +35% siege · -15% enemy DEF"); },
  },
  TIEN_PHONG: {
    maxHp: 120,
    healPerSec: 3.0,
    regenPerSec: 0.25,
    neighborRegenPct: 0,
    attackBonus: 0.15,
    defenseBonus: 0,
    speedBonus: 0.38,
    siegeWallBonus: 0.15,
    wallRegenBonusPct: 0,
    wallDamageReduction: 0,
    enemyAttackDebuff: 0.05,
    enemyDefenseDebuff: 0.08,
    enemyRangeMitigation: 0.2,
    woundedShare: 0.25,
    get auraTag() { return tr('ce.gb.3t', "🐎+Spd"); },
    animStyle: 'VANGUARD',
    get allySummary() { return tr('ce.gb.3a', "+38% cavalry march speed & +15% ambush ATK"); },
    get enemySummary() { return tr('ce.gb.3e', "Disrupting Raid: -20% road tower DMG taken & -8% enemy DEF"); },
    get summary() { return tr('ce.gb.3s', "+38% speed · -20% road fire taken"); },
  },
  PHO_TUONG_1: {
    maxHp: 150,
    healPerSec: 3.4,
    regenPerSec: 0.25,
    neighborRegenPct: 0,
    attackBonus: 0.05,
    defenseBonus: 0.32,
    speedBonus: 0,
    siegeWallBonus: 0.05,
    wallRegenBonusPct: 0.35,
    wallDamageReduction: 0.18,
    enemyAttackDebuff: 0.12,
    enemyDefenseDebuff: 0,
    woundedShare: 0.25,
    get auraTag() { return tr('ce.gb.4t', "🛡️+Wall"); },
    animStyle: 'BULWARK',
    get allySummary() { return tr('ce.gb.4a', "+32% city DEF, +35% wall repair & +1 turret DMG"); },
    get enemySummary() { return tr('ce.gb.4e', "Iron Bastion: -18% wall DMG taken & -12% enemy ATK"); },
    get summary() { return tr('ce.gb.4s', "+32% DEF · +35% repair · -18% siege taken"); },
  },
  PHO_TUONG_2: {
    maxHp: 115,
    healPerSec: 4.6,
    regenPerSec: 0.4,
    neighborRegenPct: 0.06,
    attackBonus: 0.05,
    defenseBonus: 0.12,
    speedBonus: 0.05,
    siegeWallBonus: 0,
    wallRegenBonusPct: 0.15,
    wallDamageReduction: 0.05,
    enemyAttackDebuff: 0.08,
    enemyDefenseDebuff: 0.08,
    marchHealPerSec: 1.2,
    allyGeneralHealBonus: 2.2,
    woundedShare: 0.38,
    auraTag: '🩺+Y',
    animStyle: 'STRATEGIST',
    get allySummary() { return tr('ce.gb.5a', "38% casualties saved · +1.2 troops/s marching & +2.2 HP/s to garrison generals"); },
    get enemySummary() { return tr('ce.gb.5e', "Attrition: -8% ATK & -8% DEF to opposing enemies"); },
    get summary() { return tr('ce.gb.5s', "Rapid medic recovery · -8% enemy ATK/DEF"); },
  },
  HAU_UNG: {
    maxHp: 125,
    healPerSec: 3.2,
    regenPerSec: 0.55,
    neighborRegenPct: 0.08,
    attackBonus: 0.12,
    defenseBonus: 0.14,
    speedBonus: 0.12,
    siegeWallBonus: 0.12,
    wallRegenBonusPct: 0.1,
    wallDamageReduction: 0.05,
    enemyAttackDebuff: 0.08,
    enemyDefenseDebuff: 0.1,
    skirmishVolleyDmg: 3,
    woundedShare: 0.3,
    get auraTag() { return tr('ce.gb.6t', "🏹+Bow"); },
    animStyle: 'ARCHER_LORD',
    get allySummary() { return tr('ce.gb.6a', "+0.55 troops/s, +12% speed & evacuates 40% troops if city falls"); },
    get enemySummary() { return tr('ce.gb.6e', "Covering Volley: continuous sniper fire & -10% enemy armor"); },
    get summary() { return tr('ce.gb.6s', "Covering fire · +0.55/s & 40% evacuation"); },
  },
});

export function initGeneralCombatState(general) {
  const prof = GENERAL_GARRISON_BUFFS[general?.role] || GENERAL_GARRISON_BUFFS.DAI_TUONG;
  const statBonus = computeGeneralBattleStats(general);
  const maxHp = Number(general?.maxHp || ((prof.maxHp || 120) + statBonus.maxHpBonus));
  const dead = Boolean(general?.dead || general?.status === 'TU_TRAN');
  const hp = dead ? 0 : (general?.hp !== undefined ? Math.max(0, Math.min(maxHp, Number(general.hp))) : maxHp);
  return {
    ...general,
    hp,
    maxHp,
    dead,
    healPerSec: prof.healPerSec || 3.0,
    recovering: dead ? false : Boolean(general?.recovering || hp <= 0),
    marchingConvoyId: dead ? null : (general?.marchingConvoyId || null),
  };
}

export function tickCityWallRegen(node, defenderFaction, dt) {
  if (!node || !node.wallMaxHp) return;
  if (node.wallRegenDelay > 0) {
    node.wallRegenDelay = Math.max(0, node.wallRegenDelay - dt);
    return;
  }
  if (!node.ownerId || node.wallHp >= node.wallMaxHp) return;
  const tier = CITY_TIER_RULES[node.tier];
  let rate = tier?.wallRegenPerSec || 0.7;
  if (node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) rate *= 0.6;
  if (defenderFaction) {
    const stationed = (defenderFaction.generals || []).filter(
      (g) => g.stationedCode === node.code && g.status === 'SAN_SANG' && !g.marchingConvoyId && Number(g.hp ?? 1) > 0
    );
    let bonusPct = 0;
    for (const g of stationed) bonusPct += Number(GENERAL_GARRISON_BUFFS[g.role]?.wallRegenBonusPct || 0);
    const heroWallAura = evaluateStationedHeroAura(stationed);
    rate *= (1 + bonusPct + (heroWallAura.wallRegenBonusPct || 0));
  }
  node.wallHp = Math.min(node.wallMaxHp, node.wallHp + rate * dt);
}

export function tickGeneralHealing(faction, nodeByCode, dt) {
  if (!faction || faction.eliminated) return;
  const gens = faction.generals || [];
  for (let i = 0; i < gens.length; i += 1) {
    const g = gens[i];
    if (g.dead || g.status === 'TU_TRAN' || g.status !== 'SAN_SANG' || g.marchingConvoyId) continue;
    const prof = GENERAL_GARRISON_BUFFS[g.role] || GENERAL_GARRISON_BUFFS.DAI_TUONG;
    if (!g.maxHp) g.maxHp = prof.maxHp;
    if (g.hp === undefined) g.hp = g.maxHp;
    const node = g.stationedCode ? nodeByCode[g.stationedCode] : null;
    if (!node || node.ownerId !== faction.id) continue;
    if (g.hp < g.maxHp) {
      const hasMedic = gens.some(
        (other) => other !== g && other.role === 'PHO_TUONG_2' && other.stationedCode === node.code && !other.marchingConvoyId && other.status === 'SAN_SANG' && (other.hp ?? 0) > 0
      );
      const rate = (prof.healPerSec || 3.0) + (hasMedic ? (GENERAL_GARRISON_BUFFS.PHO_TUONG_2.allyGeneralHealBonus || 2.2) : 0);
      g.hp = Math.min(g.maxHp, g.hp + rate * dt);
      if (g.recovering && g.hp >= g.maxHp * 0.4) {
        g.recovering = false;
      }
    }
  }
}

export function areAlliedFactions(factionA, factionB) {
  if (!factionA || !factionB) return false;
  if (factionA.id === factionB.id) return true;
  const tA = factionA.teamId && factionA.teamId !== 'FFA' ? factionA.teamId : null;
  const tB = factionB.teamId && factionB.teamId !== 'FFA' ? factionB.teamId : null;
  return Boolean(tA && tB && tA === tB);
}

export function classifyCityTier(city, indexInRegion = 0) {
  if (city?.isCapital || indexInRegion === 0) return CITY_TIER_RULES.DO_THANH;
  if (indexInRegion <= 2) return CITY_TIER_RULES.TRONG_TRAN;
  return CITY_TIER_RULES.HUYEN_THANH;
}

export function traitFromTerrain(terrain = 'DONG_BANG', tier = 'HUYEN_THANH') {
  if (tier === 'DO_THANH') return 'TRONG_TRAN';
  if (tier === 'KHO_LUONG') return 'VUA_LUONG';
  if (tier === 'DICH_TRAM') return 'KY_MA';
  if (tier === 'QUAN_AI_BIEN') return 'QUAN_AI';
  if (['NUI', 'RUNG', 'DOI'].includes(terrain)) return 'QUAN_AI';
  if (['SA_MAC'].includes(terrain)) return 'KY_MA';
  if (['SONG', 'HO', 'BIEN'].includes(terrain)) return 'VUA_LUONG';
  return 'XUONG_BINH';
}

export function evaluateRegionLegacyBuffs(militaryScore = 0) {
  const score = Math.max(0, Math.floor(Number(militaryScore || 0)));
  const active = REGION_LEGACY_MILESTONES.filter((m) => score >= m.minScore);
  return {
    score,
    active,
    attackBonus: active.reduce((s, m) => s + m.attackBonus, 0),
    regenBonus: active.reduce((s, m) => s + m.regenBonus, 0),
    defenseBonus: active.reduce((s, m) => s + m.defenseBonus, 0),
    speedBonus: active.reduce((s, m) => s + m.speedBonus, 0),
  };
}

export function calculateMilitaryScoreGain({ won = false, citiesCaptured = 0, enemyTroopsDefeated = 0, bigCitiesHeld = 0, banditsCleared = 0 } = {}) {
  return Math.max(15, (won ? 120 : 25) + citiesCaptured * 25 + bigCitiesHeld * 20 + banditsCleared * 35 + Math.floor(enemyTroopsDefeated / 6));
}

const UNIT_ORDER = ['INFANTRY', 'ARCHER', 'CAVALRY', 'SIEGE'];
const DEFAULT_UNIT_WEIGHTS = { INFANTRY: 0.45, ARCHER: 0.32, CAVALRY: 0.16, SIEGE: 0.07 };

export function createUnitMix(totalTroops = 0, weights = DEFAULT_UNIT_WEIGHTS) {
  const total = Math.max(0, Math.round(Number(totalTroops) || 0));
  const wSum = UNIT_ORDER.reduce((s, id) => s + Math.max(0, Number(weights?.[id] || 0)), 0) || 1;
  const mix = { INFANTRY: 0, ARCHER: 0, CAVALRY: 0, SIEGE: 0 };
  let assigned = 0;
  for (let i = 0; i < UNIT_ORDER.length; i += 1) {
    const id = UNIT_ORDER[i];
    const val = Math.floor((total * Math.max(0, Number(weights?.[id] || 0))) / wSum);
    mix[id] = val;
    assigned += val;
  }
  mix.INFANTRY += Math.max(0, total - assigned);
  return mix;
}

export function sumUnitMix(units) {
  if (!units) return 0;
  return UNIT_ORDER.reduce((s, id) => s + Math.max(0, Math.floor(Number(units[id] || 0))), 0);
}

export function normalizeUnitMix(units, targetTotal) {
  const target = Math.max(0, Math.round(Number(targetTotal) || 0));
  if (target <= 0) return { INFANTRY: 0, ARCHER: 0, CAVALRY: 0, SIEGE: 0 };
  const curTotal = sumUnitMix(units);
  if (curTotal <= 0) return createUnitMix(target);
  const next = { INFANTRY: 0, ARCHER: 0, CAVALRY: 0, SIEGE: 0 };
  let assigned = 0;
  for (const id of UNIT_ORDER) {
    const share = Math.floor((Math.max(0, Number(units[id] || 0)) / curTotal) * target);
    next[id] = share;
    assigned += share;
  }
  let rem = target - assigned;
  const sorted = [...UNIT_ORDER].sort((a, b) => Number(units[b] || 0) - Number(units[a] || 0));
  for (let i = 0; rem > 0; i += 1) {
    next[sorted[i % sorted.length]] += 1;
    rem -= 1;
  }
  return next;
}

export function splitUnitMix(sourceUnits, requestedCount) {
  const available = sumUnitMix(sourceUnits);
  const want = Math.max(0, Math.min(available, Math.floor(Number(requestedCount) || 0)));
  if (want <= 0) return { sent: createUnitMix(0), remaining: normalizeUnitMix(sourceUnits, available) };
  const sent = normalizeUnitMix(sourceUnits, want);
  const remaining = { INFANTRY: 0, ARCHER: 0, CAVALRY: 0, SIEGE: 0 };
  let deficit = 0;
  for (const id of UNIT_ORDER) {
    const src = Math.max(0, Math.floor(Number(sourceUnits?.[id] || 0)));
    if (sent[id] > src) {
      deficit += sent[id] - src;
      sent[id] = src;
    }
    remaining[id] = src - sent[id];
  }
  for (const id of UNIT_ORDER) {
    if (deficit <= 0) break;
    const take = Math.min(deficit, remaining[id]);
    sent[id] += take;
    remaining[id] -= take;
    deficit -= take;
  }
  return { sent, remaining };
}

export function mergeUnitMix(targetUnits, incomingUnits) {
  const out = { INFANTRY: 0, ARCHER: 0, CAVALRY: 0, SIEGE: 0 };
  for (const id of UNIT_ORDER) {
    out[id] = Math.max(0, Math.floor(Number(targetUnits?.[id] || 0))) + Math.max(0, Math.floor(Number(incomingUnits?.[id] || 0)));
  }
  return out;
}

export function getDominantUnitType(units) {
  let best = 'INFANTRY';
  let bestVal = -1;
  for (const id of UNIT_ORDER) {
    const v = Number(units?.[id] || 0);
    if (v > bestVal) { bestVal = v; best = id; }
  }
  return best;
}

export function collectSkillEffects(generalSkills = [], unitSkillsMap = {}) {
  const eff = {
    casualtyReductionPct: 0,
    marchSpeedPct: 0,
    garrisonDefensePct: 0,
    grainUpkeepMult: 1,
    wallDamagePct: 0,
    attackPct: 0,
    hasFireArrows: false,
  };
  for (const id of generalSkills || []) {
    const sk = GENERAL_SKILLS[id]?.effects;
    if (!sk) continue;
    if (sk.casualtyReductionPct) eff.casualtyReductionPct += sk.casualtyReductionPct;
    if (sk.marchSpeedPct) eff.marchSpeedPct += sk.marchSpeedPct;
    if (sk.garrisonDefensePct) eff.garrisonDefensePct += sk.garrisonDefensePct;
    if (sk.grainUpkeepMult) eff.grainUpkeepMult *= sk.grainUpkeepMult;
    if (sk.wallDamagePct) eff.wallDamagePct += sk.wallDamagePct;
    if (sk.attackPct) eff.attackPct += sk.attackPct;
  }
  for (const list of Object.values(unitSkillsMap || {})) {
    for (const id of list || []) {
      const sk = UNIT_SKILLS[id]?.effects;
      if (!sk) continue;
      if (id === 'HOA_CONG') eff.hasFireArrows = true;
      if (sk.wallDamagePct) eff.wallDamagePct += sk.wallDamagePct * 0.5;
      if (sk.attackPct) eff.attackPct += sk.attackPct * 0.4;
      if (sk.speedPct) eff.marchSpeedPct += sk.speedPct * 0.35;
    }
  }
  eff.casualtyReductionPct = Math.min(0.45, eff.casualtyReductionPct);
  eff.grainUpkeepMult = Math.max(0.55, eff.grainUpkeepMult);
  return eff;
}

export function computeConvoySpeedMult(units, unitSkillsMap = {}) {
  const total = sumUnitMix(units);
  if (total <= 0) return 1;
  let weighted = 0;
  for (const id of UNIT_ORDER) {
    const cnt = Number(units?.[id] || 0);
    if (cnt <= 0) continue;
    let spd = UNIT_TYPES[id]?.stats?.speedMult ?? 1;
    const skills = unitSkillsMap?.[id] || [];
    for (const sid of skills) {
      if (UNIT_SKILLS[sid]?.effects?.speedPct) spd *= 1 + UNIT_SKILLS[sid].effects.speedPct;
    }
    weighted += (cnt / total) * spd;
  }
  return Math.max(0.5, Math.min(1.6, weighted));
}

export function computeAdjacentOutpostBonuses(node, nodeByCode, adjacency) {
  const bonus = { INFANTRY: 0, ARCHER: 0, CAVALRY: 0, SIEGE: 0 };
  if (!node?.ownerId || !adjacency || !nodeByCode) return bonus;
  const selfProd = CITY_TIER_RULES[node.tier]?.productionBonus || RESOURCE_OUTPOSTS[node.tier]?.effects?.productionBonus;
  if (selfProd) {
    const selfMult = computeGarrisonProductionMult(node);
    for (const [k, v] of Object.entries(selfProd)) if (bonus[k] !== undefined) bonus[k] += Number(v || 0) * selfMult;
  }
  const nbs = adjacency.get(node.code);
  if (nbs) {
    for (const code of nbs) {
      const nb = nodeByCode[code];
      if (!nb || nb.ownerId !== node.ownerId) continue;
      const prod = CITY_TIER_RULES[nb.tier]?.productionBonus || RESOURCE_OUTPOSTS[nb.tier]?.effects?.productionBonus;
      if (!prod) continue;
      const nbMult = computeGarrisonProductionMult(nb);
      for (const [k, v] of Object.entries(prod)) if (bonus[k] !== undefined) bonus[k] += Number(v || 0) * nbMult;
    }
  }
  return bonus;
}

export function computeCompositionCounterMult(attUnits, defUnits, options = {}) {
  const aTotal = sumUnitMix(attUnits);
  const dTotal = sumUnitMix(defUnits);
  if (aTotal <= 0 || dTotal <= 0) return { counterMult: 1, wallDamageMult: 1 };
  let sumMult = 0;
  let wallMult = 0;
  for (const aId of UNIT_ORDER) {
    const aShare = Number(attUnits[aId] || 0) / aTotal;
    if (aShare <= 0) continue;
    wallMult += aShare * (UNIT_TYPES[aId]?.stats?.wallDamageMult ?? 1);
    for (const dId of UNIT_ORDER) {
      const dShare = Number(defUnits[dId] || 0) / dTotal;
      if (dShare <= 0) continue;
      const m = getCounterMultiplier(aId, dId, {
        attackerSkillIds: options.attackerUnitSkills?.[aId] || [],
        defenderSkillIds: options.defenderUnitSkills?.[dId] || [],
        isDefenderInCity: Boolean(options.isDefenderInCity),
      });
      sumMult += aShare * dShare * m;
    }
  }
  return {
    counterMult: Math.max(0.55, Math.min(1.85, sumMult || 1)),
    wallDamageMult: Math.max(0.65, Math.min(2.8, wallMult || 1)),
  };
}

export function resolveMidRoadClash(convoyA, convoyB, options = {}) {
  const unitsA = convoyA.units || createUnitMix(convoyA.troops || 0);
  const unitsB = convoyB.units || createUnitMix(convoyB.troops || 0);
  const effA = collectSkillEffects(convoyA.generalSkills, convoyA.unitSkills);
  const effB = collectSkillEffects(convoyB.generalSkills, convoyB.unitSkills);
  const { counterMult: multA } = computeCompositionCounterMult(unitsA, unitsB, {
    attackerUnitSkills: convoyA.unitSkills,
    defenderUnitSkills: convoyB.unitSkills,
  });
  const { counterMult: multB } = computeCompositionCounterMult(unitsB, unitsA, {
    attackerUnitSkills: convoyB.unitSkills,
    defenderUnitSkills: convoyA.unitSkills,
  });
  const heroMatch = evaluateHeroMatchup({
    attGeneral: convoyA.general || null,
    defGenerals: convoyB.general ? [convoyB.general] : [],
    attUnits: unitsA,
    defUnits: unitsB,
    attTroops: Number(convoyA.troops || 0),
    defTroops: Number(convoyB.troops || 0),
    isNight: Boolean(options.isNight),
    isMidRoad: true,
    isSiege: false,
  });
  const moraleA = Number(convoyA.grainMoraleMult ?? 1);
  const moraleB = Number(convoyB.grainMoraleMult ?? 1);
  const scaleA = (1 + Number(convoyA.attackBonus || 0) + effA.attackPct) * multA * moraleA * heroMatch.attMult;
  const scaleB = (1 + Number(convoyB.attackBonus || 0) + effB.attackPct) * multB * moraleB * heroMatch.defMult;
  const powerA = Number(convoyA.troops || 0) * scaleA;
  const powerB = Number(convoyB.troops || 0) * scaleB;
  const fireTriggeredA = (effA.hasFireArrows && Number(unitsA.ARCHER || 0) > 0) || heroMatch.fireTriggeredByHero;
  const fireTriggeredB = (effB.hasFireArrows && Number(unitsB.ARCHER || 0) > 0) || (convoyB.general?.heroId === 'hero_han_liet_hoa');
  const heroMeta = {
    heroCounterTag: heroMatch.tag,
    heroCounterStatus: heroMatch.status,
    antiFireTriggered: heroMatch.antiFireTriggered,
  };

  if (Math.abs(powerA - powerB) < 0.5) {
    return {
      winner: null,
      remainingA: 0,
      remainingB: 0,
      remainingUnitsA: createUnitMix(0),
      remainingUnitsB: createUnitMix(0),
      fireTriggeredA,
      fireTriggeredB,
      ...heroMeta,
      casualties: Number(convoyA.troops || 0) + Number(convoyB.troops || 0),
    };
  }
  if (powerA > powerB) {
    const rawRem = Math.max(1, Math.round((powerA - powerB) / Math.max(0.35, scaleA)));
    const rawLoss = Math.max(0, Number(convoyA.troops || 0) - rawRem);
    const saveRatioA = Math.min(0.55, effA.casualtyReductionPct + heroMatch.attWoundedBonus);
    const saved = Math.round(rawLoss * saveRatioA);
    const remainingA = Math.min(Number(convoyA.troops || 0), rawRem + saved);
    return {
      winner: convoyA.ownerId,
      remainingA,
      remainingB: 0,
      remainingUnitsA: normalizeUnitMix(unitsA, remainingA),
      remainingUnitsB: createUnitMix(0),
      fireTriggeredA,
      fireTriggeredB,
      ...heroMeta,
      casualties: (Number(convoyA.troops) - remainingA) + Number(convoyB.troops),
    };
  }
  const rawRem = Math.max(1, Math.round((powerB - powerA) / Math.max(0.35, scaleB)));
  const rawLoss = Math.max(0, Number(convoyB.troops || 0) - rawRem);
  const saveRatioB = Math.min(0.55, effB.casualtyReductionPct + heroMatch.defWoundedBonus);
  const saved = Math.round(rawLoss * saveRatioB);
  const remainingB = Math.min(Number(convoyB.troops || 0), rawRem + saved);
  return {
    winner: convoyB.ownerId,
    remainingA: 0,
    remainingB,
    remainingUnitsA: createUnitMix(0),
    remainingUnitsB: normalizeUnitMix(unitsB, remainingB),
    fireTriggeredA,
    fireTriggeredB,
    ...heroMeta,
    casualties: Number(convoyA.troops) + (Number(convoyB.troops) - remainingB),
  };
}

export function resolveBarricadeImpact(convoy, barricade) {
  const troops = Math.max(0, Number(convoy.troops || 0));
  const hp = Math.max(0, Number(barricade.hp || 0));
  if (troops <= hp) {
    return { destroyed: hp - troops <= 0, remainingHp: Math.max(0, hp - troops), remainingTroops: 0, blocked: true };
  }
  return { destroyed: true, remainingHp: 0, remainingTroops: Math.max(1, troops - hp), blocked: false };
}

export function chooseBanditRaidMove(banditNodes = [], allNodes = [], adjacency = new Map(), rng = Math.random) {
  const byCode = new Map(allNodes.map((n) => [n.code, n]));
  const raiders = banditNodes.filter((n) => n.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID && n.troops >= 18);
  if (!raiders.length || rng() > 0.45) return null;

  const picked = raiders[Math.floor(rng() * raiders.length)];
  const neighbors = Array.from(adjacency.get(picked.code) || [])
    .map((c) => byCode.get(c))
    .filter((n) => n && n.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID);
  if (!neighbors.length) return null;

  neighbors.sort((a, b) => a.troops - b.troops);
  return { fromCode: picked.code, toCode: neighbors[0].code, ratio: 0.55 };
}

export function rollTacticalItemReward(rng = Math.random) {
  const roll = rng();
  if (roll < 0.22) return CONQUEST_TACTICAL_ITEMS.CHAN_DUONG;
  if (roll < 0.38) return CONQUEST_TACTICAL_ITEMS.HOA_CONG;
  if (roll < 0.52) return CONQUEST_TACTICAL_ITEMS.THAN_TOC;
  if (roll < 0.67) return CONQUEST_TACTICAL_ITEMS.LUONG_KHO;
  if (roll < 0.79) return CONQUEST_TACTICAL_ITEMS.XUNG_XA;
  if (roll < 0.90) return CONQUEST_TACTICAL_ITEMS.GIA_CO_TUONG;
  return CONQUEST_TACTICAL_ITEMS.THAM_MA;
}

/**
/**
 * Xây dựng đại chiến trường 3200×1800 ĐỒNG BỘ 100% ĐỊA LÝ & TÊN THÀNH THẬT TỪ BẢN ĐỒ CHÍNH & DATABASE:
 * - Mỗi vùng đất giữ nguyên hình dáng lãnh thổ, vị trí tương đối các thành (toaDoX, toaDoY từ DB) và địa hình thật (sông, núi, hồ, quan ải).
 * - Tên thành giữ NGUYÊN tên trong Database (city.ten), không bịa tên ghép khi đã có dữ liệu DB.
 * - Khi 1 thế lực chiếm thêm vùng đất khác trong Mùa giải (extraRegionShares), toàn bộ vùng đất trực thuộc & các thành thật của nó tự động xuất hiện cùng địa hình cố định!
 */
// === CHẾ ĐỘ THỦY CHIẾN TAM QUỐC (XÍCH BÍCH & HẢI ĐẢO) ===
export const NAVAL_RULES = Object.freeze({
  WIND_CYCLE_SEC: 38,
  TIDE_CYCLE_SEC: 45,
  TAILWIND_SPEED_MULT: 1.35,
  HEADWIND_SPEED_MULT: 0.78,
  TAILWIND_FIRE_BONUS: 1.45,
  HIGH_TIDE_SPEED_MULT: 1.15,
  LOW_TIDE_LANDING_ATK_MULT: 1.2,
  LOW_TIDE_STAKE_DMG_MULT: 1.35,
  FIRE_SHIP_COST: 14,
  FIRE_SHIP_MIN_TROOPS: 18,
  FIRE_SHIP_COOLDOWN_SEC: 10,
  FIRE_SHIP_SPLASH_RADIUS: 220,
  FIRE_SHIP_BASE_DAMAGE: 18,
  STAKE_COST: 12,
  STAKE_MIN_TROOPS: 16,
  STAKE_HP: 32,
  STAKE_DURATION_SEC: 105,
  MAX_STAKES_PER_FACTION: 5,
});

const NAVAL_WIND_DIRS = Object.freeze([
  { code: 'SE', label: 'Đông Nam Phong', short: 'Đông Nam', angle: -Math.PI * 0.75, vx: -0.707, vy: -0.707 }, // Thổi từ Đông Nam lên Tây Bắc (gió Xích Bích!)
  { code: 'NW', label: 'Tây Bắc Phong', short: 'Tây Bắc', angle: Math.PI * 0.25, vx: 0.707, vy: 0.707 },
  { code: 'NE', label: 'Đông Bắc Phong', short: 'Đông Bắc', angle: Math.PI * 0.75, vx: -0.707, vy: 0.707 },
  { code: 'SW', label: 'Tây Nam Phong', short: 'Tây Nam', angle: -Math.PI * 0.25, vx: 0.707, vy: -0.707 },
]);

/**
 * Tính hướng gió, dòng chảy & trạng thái Thủy Triều (Triều Lên / Nước Ròng) theo thời gian trận đấu.
 * Siêu nhẹ (<0.001ms), hoàn toàn đồng bộ deterministic giữa Host và Client Online!
 */
export function computeNavalConditions(elapsed = 0) {
  const t = Math.max(0, Number(elapsed || 0));
  const windIdx = Math.floor(t / NAVAL_RULES.WIND_CYCLE_SEC) % NAVAL_WIND_DIRS.length;
  const wind = NAVAL_WIND_DIRS[windIdx];
  const windNextIn = Math.max(1, Math.ceil(NAVAL_RULES.WIND_CYCLE_SEC - (t % NAVAL_RULES.WIND_CYCLE_SEC)));

  const tidePhase = (t % NAVAL_RULES.TIDE_CYCLE_SEC) / NAVAL_RULES.TIDE_CYCLE_SEC;
  const isHighTide = tidePhase < 0.55;
  const tideNextIn = Math.max(1, Math.ceil((isHighTide ? 0.55 - tidePhase : 1 - tidePhase) * NAVAL_RULES.TIDE_CYCLE_SEC));
  return {
    windCode: wind.code,
    windLabel: wind.label,
    windShort: wind.short,
    windAngle: wind.angle,
    windVx: wind.vx,
    windVy: wind.vy,
    windNextIn,
    isHighTide,
    tideLabel: isHighTide ? '🌊 Triều Lên (Nước Lớn)' : '🏖️ Nước Ròng (Triều Cạn)',
    tideShort: isHighTide ? 'Triều Lên' : 'Nước Ròng',
    tideNextIn,
    tideLevel: isHighTide ? 1 : 0,
  };
}

/**
 * Xây dựng Đại Chiến Trường Thủy Chiến Quần Đảo & Bán Đảo (Xích Bích & Đông Hải — 5400×3040):
 * - Mỗi phe làm chủ 1 BÁN ĐẢO LỚN có 3–4 thành nối liền bằng QUAN ĐẠO ĐẤT LIỀN thật (đi bộ/kỵ/vận lương trên bờ)
 *   cùng Bến Thủy Quân / Bãi Đổ Bộ sát mép biển.
 * - Giữa biển là Đại Đảo Xích Bích (2 thành nối nhau trên đảo lớn), Đảo Đóng Tàu, Đảo Kho Lương, Đảo Hải Tặc.
 * - Tuyến trên cùng bán đảo/đảo lớn -> edgeSeaFlags = false (đường đất liền); tuyến vượt biển -> edgeSeaFlags = true (hải trình tự do bằng chiến thuyền!).
 */
export function buildNavalArchipelagoTheater(selectedFactions, W = 5400, H = 3040) {
  const fCount = Math.max(2, selectedFactions.length);
  const rawNodes = [];
  const navalLandmasses = []; // Mỗi khối đất liền (Bán đảo hoặc Đảo lớn) có thể chứa nhiều thành!

  // 1. Tạo Bán Đảo lớn cho từng phe (mỗi bán đảo có 1 Đô Thành nội địa + 1 Kho Lương hậu cần + 2 Bến Thủy Quân/Cửa Biển)
  const peninsulaLayouts = fCount === 2
    ? [
      {
        landId: 'PEN_WEST',
        cx: 740, cy: 1520, rx: 690, ry: 980, seed: 11,
        cities: [
          { suf: 'CAP', name: 'Đô Thành', short: '', tier: 'DO_THANH', terrain: 'DONG_BANG', x: 540, y: 1520 },
          { suf: 'GRAN', name: 'Kho Lương Hậu Phương', short: 'Kho Hậu Phương', tier: 'KHO_LUONG', terrain: 'DONG_BANG', x: 460, y: 940 },
          { suf: 'DOCK1', name: 'Bắc Thủy Cảng', short: 'Bắc Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 1140, y: 1080 },
          { suf: 'DOCK2', name: 'Nam Bãi Đổ Bộ', short: 'Nam Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 1120, y: 1980 },
        ],
      },
      {
        landId: 'PEN_EAST',
        cx: 4660, cy: 1520, rx: 690, ry: 980, seed: 29,
        cities: [
          { suf: 'CAP', name: 'Đô Thành', short: '', tier: 'DO_THANH', terrain: 'DONG_BANG', x: 4860, y: 1520 },
          { suf: 'GRAN', name: 'Kho Lương Hậu Phương', short: 'Kho Hậu Phương', tier: 'KHO_LUONG', terrain: 'DONG_BANG', x: 4940, y: 2100 },
          { suf: 'DOCK1', name: 'Bắc Thủy Cảng', short: 'Bắc Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 4260, y: 1060 },
          { suf: 'DOCK2', name: 'Nam Bãi Đổ Bộ', short: 'Nam Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 4280, y: 1960 },
        ],
      },
    ]
    : fCount === 3
      ? [
        {
          landId: 'PEN_NW', cx: 820, cy: 760, rx: 680, ry: 560, seed: 13,
          cities: [
            { suf: 'CAP', name: 'Đô Thành', short: '', tier: 'DO_THANH', terrain: 'DONG_BANG', x: 560, y: 660 },
            { suf: 'GRAN', name: 'Kho Đảo', short: 'Kho Lương', tier: 'KHO_LUONG', terrain: 'DONG_BANG', x: 640, y: 1140 },
            { suf: 'DOCK1', name: 'Thủy Cảng', short: 'Thủy Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 1260, y: 820 },
          ],
        },
        {
          landId: 'PEN_NE', cx: 4580, cy: 760, rx: 680, ry: 560, seed: 31,
          cities: [
            { suf: 'CAP', name: 'Đô Thành', short: '', tier: 'DO_THANH', terrain: 'DONG_BANG', x: 4840, y: 660 },
            { suf: 'GRAN', name: 'Kho Đảo', short: 'Kho Lương', tier: 'KHO_LUONG', terrain: 'DONG_BANG', x: 4760, y: 1140 },
            { suf: 'DOCK1', name: 'Thủy Cảng', short: 'Thủy Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 4140, y: 820 },
          ],
        },
        {
          landId: 'PEN_S', cx: 2700, cy: 2540, rx: 860, ry: 420, seed: 47,
          cities: [
            { suf: 'CAP', name: 'Đô Thành', short: '', tier: 'DO_THANH', terrain: 'DONG_BANG', x: 2700, y: 2660 },
            { suf: 'GRAN', name: 'Kho Đảo', short: 'Kho Lương', tier: 'KHO_LUONG', terrain: 'DONG_BANG', x: 2120, y: 2520 },
            { suf: 'DOCK1', name: 'Thủy Cảng', short: 'Thủy Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 3260, y: 2460 },
          ],
        },
      ]
      : [
        {
          landId: 'PEN_NW', cx: 760, cy: 640, rx: 640, ry: 480, seed: 13,
          cities: [
            { suf: 'CAP', name: 'Đô Thành', short: '', tier: 'DO_THANH', terrain: 'DONG_BANG', x: 520, y: 540 },
            { suf: 'GRAN', name: 'Kho Lương', short: 'Kho Lương', tier: 'KHO_LUONG', terrain: 'DONG_BANG', x: 580, y: 960 },
            { suf: 'DOCK1', name: 'Thủy Cảng', short: 'Thủy Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 1180, y: 680 },
          ],
        },
        {
          landId: 'PEN_NE', cx: 4640, cy: 640, rx: 640, ry: 480, seed: 31,
          cities: [
            { suf: 'CAP', name: 'Đô Thành', short: '', tier: 'DO_THANH', terrain: 'DONG_BANG', x: 4880, y: 540 },
            { suf: 'GRAN', name: 'Kho Lương', short: 'Kho Lương', tier: 'KHO_LUONG', terrain: 'DONG_BANG', x: 4820, y: 960 },
            { suf: 'DOCK1', name: 'Thủy Cảng', short: 'Thủy Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 4220, y: 680 },
          ],
        },
        {
          landId: 'PEN_SW', cx: 760, cy: 2400, rx: 640, ry: 480, seed: 53,
          cities: [
            { suf: 'CAP', name: 'Đô Thành', short: '', tier: 'DO_THANH', terrain: 'DONG_BANG', x: 520, y: 2500 },
            { suf: 'GRAN', name: 'Kho Lương', short: 'Kho Lương', tier: 'KHO_LUONG', terrain: 'DONG_BANG', x: 580, y: 2080 },
            { suf: 'DOCK1', name: 'Thủy Cảng', short: 'Thủy Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 1180, y: 2360 },
          ],
        },
        {
          landId: 'PEN_SE', cx: 4640, cy: 2400, rx: 640, ry: 480, seed: 71,
          cities: [
            { suf: 'CAP', name: 'Đô Thành', short: '', tier: 'DO_THANH', terrain: 'DONG_BANG', x: 4880, y: 2500 },
            { suf: 'GRAN', name: 'Kho Lương', short: 'Kho Lương', tier: 'KHO_LUONG', terrain: 'DONG_BANG', x: 4820, y: 2080 },
            { suf: 'DOCK1', name: 'Thủy Cảng', short: 'Thủy Cảng', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 4220, y: 2360 },
          ],
        },
      ];

  for (let i = 0; i < fCount; i += 1) {
    const f = selectedFactions[i];
    const pl = peninsulaLayouts[i % peninsulaLayouts.length];
    navalLandmasses.push({ id: pl.landId, x: pl.cx, y: pl.cy, rx: pl.rx, ry: pl.ry, seed: pl.seed, isPeninsula: true });
    for (const c of pl.cities) {
      rawNodes.push({
        code: `NAV_${i}_${c.suf}`,
        name: c.suf === 'CAP' ? `${c.name} ${f.regionName || f.baseName}` : `${c.name} ${f.baseName}`,
        short: c.short || (f.regionName || f.baseName),
        tier: c.tier,
        terrain: c.terrain,
        x: c.x,
        y: c.y,
        ownerId: f.id,
        landId: pl.landId,
        isPort: c.tier === 'BEN_THUY_QUAN',
      });
    }
  }

  // 2. Đại Đảo Xích Bích ở trung tâm (1 đảo lớn gồm 2 thành nối nhau bằng đường đất liền!) + các đảo chiến lược xung quanh
  navalLandmasses.push(
    { id: 'ISL_XICH_BICH', x: 2700, y: 1520, rx: 460, ry: 310, seed: 109, isPeninsula: false },
    { id: 'ISL_O_LAM', x: 2080, y: 760, rx: 280, ry: 210, seed: 131, isPeninsula: false },
    { id: 'ISL_HA_KHAU', x: 3320, y: 760, rx: 280, ry: 210, seed: 149, isPeninsula: false },
    { id: 'ISL_BA_KHAU', x: 2080, y: 2280, rx: 280, ry: 210, seed: 167, isPeninsula: false },
    { id: 'ISL_SAI_TANG', x: 3320, y: 2280, rx: 280, ry: 210, seed: 193, isPeninsula: false },
    { id: 'ISL_XUONG_TAU', x: 2700, y: 420, rx: 230, ry: 170, seed: 211, isPeninsula: false },
    { id: 'ISL_NGU_TRUONG', x: 2700, y: 2620, rx: 230, ry: 170, seed: 229, isPeninsula: false },
  );

  const neutralCities = [
    { code: 'NAV_XICH_BICH_W', name: 'Xích Bích Tây Trại', short: 'Xích Bích Tây', tier: 'TRONG_TRAN', terrain: 'SONG', x: 2440, y: 1500, ownerId: null, landId: 'ISL_XICH_BICH', isPort: true },
    { code: 'NAV_XICH_BICH_E', name: 'Xích Bích Đông Trại', short: 'Xích Bích Đông', tier: 'QUAN_AI_BIEN', terrain: 'SONG', x: 2960, y: 1540, ownerId: null, landId: 'ISL_XICH_BICH', isPort: true },
    { code: 'NAV_O_LAM', name: 'Ô Lâm Hải Quan', short: 'Ô Lâm', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 2080, y: 760, ownerId: null, landId: 'ISL_O_LAM', isPort: true },
    { code: 'NAV_HA_KHAU', name: 'Hạ Khẩu Thủy Trại', short: 'Hạ Khẩu', tier: 'HUYEN_THANH', terrain: 'SONG', x: 3320, y: 760, ownerId: null, landId: 'ISL_HA_KHAU', isPort: true },
    { code: 'NAV_BA_KHAU', name: 'Ba Khẩu Bãi Đổ Bộ', short: 'Ba Khẩu', tier: 'HUYEN_THANH', terrain: 'SONG', x: 2080, y: 2280, ownerId: null, landId: 'ISL_BA_KHAU', isPort: true },
    { code: 'NAV_SAI_TANG', name: 'Sài Tang Thủy Cảng', short: 'Sài Tang', tier: 'BEN_THUY_QUAN', terrain: 'SONG', x: 3320, y: 2280, ownerId: null, landId: 'ISL_SAI_TANG', isPort: true },
    { code: 'NAV_XUONG_THUYEN', name: 'Đảo Xưởng Đóng Tàu', short: 'Xưởng Tàu', tier: 'XUONG_MOC', terrain: 'RUNG', x: 2700, y: 420, ownerId: CONQUEST_CONSTANTS.BANDIT_FACTION_ID, landId: 'ISL_XUONG_TAU', isPort: true },
    { code: 'NAV_BAI_CA_DONG', name: 'Ngư Trường Đông Hải', short: 'Ngư Trường', tier: 'BAI_CA', terrain: 'SONG', x: 2700, y: 2620, ownerId: CONQUEST_CONSTANTS.BANDIT_FACTION_ID, landId: 'ISL_NGU_TRUONG', isPort: true },
  ];
  for (const nc of neutralCities) rawNodes.push(nc);

  const nodes = rawNodes.map((raw) => {
    const rule = CITY_TIER_RULES[raw.tier] || CITY_TIER_RULES.HUYEN_THANH;
    const isBandit = raw.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID;
    const baseTroops = raw.ownerId
      ? (isBandit ? 24 : (raw.tier === 'DO_THANH' ? 82 : raw.tier === 'BEN_THUY_QUAN' ? 40 : 32))
      : (raw.tier === 'TRONG_TRAN' ? 44 : raw.tier === 'QUAN_AI_BIEN' ? 36 : 24);
    return {
      code: raw.code,
      name: raw.name,
      short: raw.short,
      tier: raw.tier,
      terrain: raw.terrain || 'SONG',
      x: raw.x,
      y: raw.y,
      ownerId: raw.ownerId,
      troops: baseTroops,
      troopFrac: 0,
      wounded: 0,
      woundedFrac: 0,
      wallHp: rule.wallMaxHp || 70,
      wallMaxHp: rule.wallMaxHp || 70,
      grainStore: raw.tier === 'KHO_LUONG' ? 95 : 42,
      flash: 0,
      siegeShake: 0,
      burnTimer: 0,
      pulse: Math.random() * Math.PI * 2,
      landId: raw.landId,
      isPort: Boolean(raw.isPort),
      isNavalIsland: true,
    };
  });

  // 3. Kết nối thông minh:
  // - Trên CÙNG bán đảo/đảo lớn -> nối bằng QUAN ĐẠO ĐẤT LIỀN (edgeSeaFlags = false)
  // - Giữa các Bến Cảng / Đảo khác nhau -> nối bằng HẢI TRÌNH TỰ DO trên biển rộng (edgeSeaFlags = true, bán kính rộng tới 1950px để đổ bộ linh hoạt nhiều hướng!)
  const edgeKeyOf = (a, b) => (a < b ? `${a}::${b}` : `${b}::${a}`);
  const adjacency = new Map(nodes.map((n) => [n.code, new Set()]));
  const edges = [];
  const edgeSet = new Set();
  const addEdge = (a, b) => {
    if (!a || !b || a === b) return;
    const k = edgeKeyOf(a, b);
    if (edgeSet.has(k)) return;
    edgeSet.add(k);
    edges.push([a, b]);
    adjacency.get(a).add(b);
    adjacency.get(b).add(a);
  };

  // 3a. Nối đất liền toàn bộ các thành nằm trên cùng 1 bán đảo / đảo lớn
  const byLand = {};
  for (const n of nodes) {
    if (!byLand[n.landId]) byLand[n.landId] = [];
    byLand[n.landId].push(n);
  }
  for (const group of Object.values(byLand)) {
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        addEdge(group[i].code, group[j].code);
      }
    }
  }

  // 3b. Nối hải trình mở rộng giữa các bến cảng / đảo khác nhau (thuyền đi tự do qua mặt nước giữa mọi cảng/đảo gần nhau!)
  const portNodes = nodes.filter((n) => n.isPort);
  for (let i = 0; i < portNodes.length; i += 1) {
    const a = portNodes[i];
    const cands = [];
    for (let j = 0; j < portNodes.length; j += 1) {
      if (i === j) continue;
      const b = portNodes[j];
      if (a.landId === b.landId) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d <= 1950) cands.push({ code: b.code, d });
    }
    cands.sort((p, q) => p.d - q.d);
    const maxSeaLinks = a.landId === 'ISL_XICH_BICH' ? 5 : 4;
    for (let k = 0; k < Math.min(maxSeaLinks, cands.length); k += 1) {
      addEdge(a.code, cands[k].code);
    }
  }

  const nodeByCode = Object.fromEntries(nodes.map((n) => [n.code, n]));
  const edgeWaypoints = {};
  const edgeSeaFlags = {};
  for (let i = 0; i < edges.length; i += 1) {
    const [ac, bc] = edges[i];
    const ek = edgeKeyOf(ac, bc);
    const na = nodeByCode[ac];
    const nb = nodeByCode[bc];
    const isSea = na.landId !== nb.landId;
    const mx = (na.x + nb.x) * 0.5;
    const my = (na.y + nb.y) * 0.5;
    const dx = nb.x - na.x;
    const dy = nb.y - na.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const curve = isSea ? 0 : ((i % 2 === 0 ? 1 : -1) * Math.min(48, len * 0.06));
    edgeWaypoints[ek] = isSea
      ? [{ x: na.x, y: na.y }, { x: nb.x, y: nb.y }] // Trên biển thuyền đi thẳng tự do, không gò bó đường cong giả!
      : [{ x: na.x, y: na.y }, { x: mx + (-dy / len) * curve, y: my + (dx / len) * curve }, { x: nb.x, y: nb.y }];
    edgeSeaFlags[ek] = isSea;
  }

  return {
    nodes,
    adjacency,
    edges,
    edgeWaypoints,
    edgeSeaFlags,
    junctions: [],
    geoProjection: null,
    territoryPolygons: [],
    theaterContext: {
      isNavalTheater: true,
      navalIslands: navalLandmasses,
      cityCount: nodes.length,
      passNames: ['Đại Đảo Xích Bích', 'Ô Lâm Hải Quan', 'Sài Tang Thủy Cảng'],
    },
  };
}

export function buildCityTheaterGraph(selectedFactions, regionsByCode, W = 5400, H = 3040) {
  const nodes = [];
  const factionCount = Math.max(1, selectedFactions.length);
  const primaryRegionCodes = new Set(selectedFactions.map((f) => f.regionCode));
  const claimedSubordinateCodes = new Set();

  // 1. Xác định danh sách các vùng tham chiến (vùng chính + vùng trực thuộc đã chiếm trong mùa) & thành thật từ DB
  const factionPlans = selectedFactions.map((faction, fIdx) => {
    const reg = regionsByCode[faction.regionCode];
    const mainPoly = MAP_PROVINCE_BY_CODE[faction.regionCode];
    const [fallbackX, fallbackY] = mainPoly?.label || [20 + fIdx * 20, 50];

    const maxPrimaryCities = factionCount >= 5 ? 4 : factionCount >= 4 ? 5 : 6;
    let rawCities = Array.isArray(reg?.cities) && reg.cities.length
      ? reg.cities.slice(0, maxPrimaryCities).map((c) => ({
        ...c,
        originRegionCode: faction.regionCode,
        originRegionName: reg?.name || mainPoly?.name || faction.name,
        originRegionShort: reg?.short || mainPoly?.short || faction.regionCode,
        isSubordinateCity: false,
      }))
      : [];

    if (!rawCities.length) {
      rawCities.push({
        id: `${faction.regionCode}_CAP`,
        code: `${faction.regionCode}_CAP`,
        ten: reg?.capitalName || reg?.name || mainPoly?.name || faction.name,
        chau: faction.regionCode,
        originRegionCode: faction.regionCode,
        originRegionName: reg?.name || mainPoly?.name || faction.name,
        originRegionShort: reg?.short || mainPoly?.short || faction.regionCode,
        toaDoX: fallbackX,
        toaDoY: fallbackY,
        capDoThanh: 6,
        danSo: 18000,
        phongThu: 90,
        loaiDiaHinh: 'DONG_BANG',
        isCapital: true,
        isSubordinateCity: false,
      });
    }

    const cleanEmpireOwner = String(faction.empireName || faction.baseName || faction.regionName || faction.name || '')
      .replace(/\s*\([^)]*\)\s*$/g, '')
      .trim() || faction.name;
    const ownerEmpireCode = faction.empireCode || faction.regionCode;
    const regionEntries = [{
      regionCode: faction.regionCode,
      regionName: reg?.name || mainPoly?.name || faction.name,
      regionShort: reg?.short || mainPoly?.short || faction.regionCode,
      ownerFactionId: faction.id,
      ownerEmpireCode,
      ownerName: cleanEmpireOwner,
      ownerColor: faction.color,
      isSubordinate: false,
      share: 100,
    }];

    // MỞ RỘNG LÃNH THỔ TRỰC THUỘC: Nếu phe này đã chiếm vùng khác (trọn vẹn HOẶC 1 phần 2-3 thành cụ thể!),
    // mang theo NGUYÊN VẸN vùng đất & đúng các thành thật đã chiếm trong DB theo tọa độ cố định!
    const extraShares = Array.isArray(faction.extraRegionShares) ? faction.extraRegionShares : [];
    const maxSubordinateRegions = factionCount >= 5 ? 3 : 6;
    let addedSubRegions = 0;
    for (const extra of extraShares) {
      if (addedSubRegions >= maxSubRegionsSafe(maxSubordinateRegions)) break;
      const exCode = extra?.regionCode;
      if (!exCode || exCode === faction.regionCode || primaryRegionCodes.has(exCode) || claimedSubordinateCodes.has(exCode)) continue;
      const ownedCodeList = Array.isArray(extra.ownedCityCodes) ? extra.ownedCityCodes.filter(Boolean) : [];
      if (Number(extra.share || 0) < 15 && ownedCodeList.length === 0) continue;
      const exReg = regionsByCode[exCode];
      const exPoly = MAP_PROVINCE_BY_CODE[exCode];
      if (!exReg && !exPoly) continue;

      claimedSubordinateCodes.add(exCode);
      addedSubRegions += 1;
      regionEntries.push({
        regionCode: exCode,
        regionName: exReg?.name || exPoly?.name || exCode,
        regionShort: exReg?.short || exPoly?.short || exCode,
        ownerFactionId: faction.id,
        ownerEmpireCode,
        ownerName: cleanEmpireOwner,
        ownerColor: faction.color,
        isSubordinate: true,
        share: Number(extra.share || 100),
      });

      const [exLx, exLy] = exPoly?.label || [fallbackX, fallbackY];
      const allExCities = Array.isArray(exReg?.cities) && exReg.cities.length ? exReg.cities : [{
        id: `${exCode}_CAP`,
        code: `${exCode}_CAP`,
        ten: exReg?.capitalName || exReg?.name || exPoly?.name || exCode,
        toaDoX: exLx,
        toaDoY: exLy,
        capDoThanh: 5,
        danSo: 15000,
        loaiDiaHinh: 'DONG_BANG',
        isCapital: false,
      }];

      let exCities;
      if (ownedCodeList.length > 0) {
        const ownedSet = new Set(ownedCodeList);
        exCities = allExCities.filter((c) => ownedSet.has(c.code || `CITY_${c.id}`));
        if (!exCities.length) {
          const fallbackCnt = Math.min(allExCities.length, Math.max(1, ownedCodeList.length));
          exCities = allExCities.slice(0, fallbackCnt);
        }
      } else {
        const sharePct = Number(extra.share || 100);
        const shareCitiesCount = sharePct >= 95
          ? Math.min(allExCities.length, factionCount >= 4 ? 3 : 5)
          : Math.max(1, Math.round((allExCities.length * sharePct) / 100));
        exCities = allExCities.slice(0, Math.min(allExCities.length, shareCitiesCount));
      }

      for (const ec of exCities) {
        rawCities.push({
          ...ec,
          code: ec.code || `${exCode}_CITY_${ec.id}`,
          // GIỮ NGUYÊN TÊN THÀNH THẬT TRONG DATABASE (không ghép thêm ngoặc giả)
          ten: ec.ten,
          originRegionCode: exCode,
          originRegionName: exReg?.name || exPoly?.name || exCode,
          originRegionShort: exReg?.short || exPoly?.short || exCode,
          isCapital: false,
          isSubordinateCity: true,
        });
      }
    }

    return { faction, fIdx, rawCities, regionEntries };
  });

  // Nếu 2 phe tham chiến đang chia nhau 1 vùng chính (VD: A đã chiếm 3 thành của B, nay A đánh tiếp B!),
  // chuyển quyền sở hữu đúng các thành đã bị chiếm sang phe A ngay từ đầu trận!
  const cityOverrideOwnerByCode = new Map();
  for (const faction of selectedFactions) {
    for (const extra of Array.isArray(faction.extraRegionShares) ? faction.extraRegionShares : []) {
      if (!extra?.regionCode || !primaryRegionCodes.has(extra.regionCode)) continue;
      if (extra.regionCode === faction.regionCode) continue;
      if (Array.isArray(extra.ownedCityCodes) && extra.ownedCityCodes.length) {
        for (const cCode of extra.ownedCityCodes) {
          cityOverrideOwnerByCode.set(`${extra.regionCode}::${cCode}`, faction.id);
        }
      }
    }
  }

  // 2. CẮT MAP THÔNG MINH + GIÃN KHOẢNG CÁCH THÀNH CỰC RỘNG BẢO TOÀN 100% PHƯƠNG HƯỚNG ĐỊA LÝ THẬT!
  // Bước 2a: Chiếu sơ bộ tất cả thành thật từ tọa độ DB lên đại bản đồ 5400×3040
  const allRegionEntries = factionPlans.flatMap((fp) => fp.regionEntries);
  const allCityPts = [];
  for (const fp of factionPlans) {
    for (const c of fp.rawCities) {
      const regPoly = MAP_PROVINCE_BY_CODE[c.originRegionCode || fp.faction.regionCode];
      const gx = Number.isFinite(Number(c.toaDoX)) ? Number(c.toaDoX) : Number(regPoly?.label?.[0] ?? 50);
      const gy = Number.isFinite(Number(c.toaDoY)) ? Number(c.toaDoY) : Number(regPoly?.label?.[1] ?? 50);
      allCityPts.push([gx, 100 - gy]);
    }
  }
  if (allCityPts.length < 2) {
    for (const re of allRegionEntries) {
      const poly = MAP_PROVINCE_BY_CODE[re.regionCode];
      if (poly?.label) allCityPts.push([Number(poly.label[0]), 100 - Number(poly.label[1])]);
    }
  }

  const rawMinGX = allCityPts.length ? Math.min(...allCityPts.map((p) => p[0])) : 20;
  const rawMaxGX = allCityPts.length ? Math.max(...allCityPts.map((p) => p[0])) : 80;
  const rawMinSY = allCityPts.length ? Math.min(...allCityPts.map((p) => p[1])) : 20;
  const rawMaxSY = allCityPts.length ? Math.max(...allCityPts.map((p) => p[1])) : 80;
  const rawSpanX = Math.max(8, rawMaxGX - rawMinGX);
  const rawSpanY = Math.max(6, rawMaxSY - rawMinSY);

  // Mở rộng thành ra toàn khung 5400×3040 (chiếm ~86% diện tích, không còn bị gom cục nhỏ ở 1 góc!)
  const marginX = Math.round(W * 0.068);
  const marginY = Math.round(H * 0.092);
  const usableW = Math.max(1000, W - marginX * 2);
  const usableH = Math.max(700, H - marginY * 2);

  // Khung chiếu tuyến tính giữ nguyên phương hướng Đông-Tây-Nam-Bắc (nới tỷ lệ tối đa 1.45x để tận dụng trọn 16:9 mà không méo hình!)
  const baseScaleX = usableW / rawSpanX;
  const baseScaleY = usableH / rawSpanY;
  const minScale = Math.min(baseScaleX, baseScaleY);
  const scaleX = Math.min(baseScaleX, minScale * 1.45);
  const scaleY = Math.min(baseScaleY, minScale * 1.45);
  const initOffX = marginX + (usableW - rawSpanX * scaleX) * 0.5;
  const initOffY = marginY + (usableH - rawSpanY * scaleY) * 0.5;

  const projectInitial = (gx, gy) => ({
    x: initOffX + (Number(gx) - rawMinGX) * scaleX,
    y: initOffY + (100 - Number(gy) - rawMinSY) * scaleY,
  });

  // 3. Đặt toàn bộ Thành thật từ Database & GIÃN CÁCH RỘNG THÔNG THOÁNG (680px nội vùng · 1080px tiền tuyến!)
  // Đẩy NGHIÊM NGẶT theo đúng vector địa lý gốc (b.geoX - a.geoX, -(b.geoY - a.geoY)) => KHÔNG BAO GIỜ đảo hướng Đông-Tây-Nam-Bắc!
  const usedNodeCodes = new Set();
  for (const { faction, rawCities } of factionPlans) {
    rawCities.forEach((city, idx) => {
      const tierInfo = classifyCityTier(city, idx);
      const regPoly = MAP_PROVINCE_BY_CODE[city.originRegionCode || faction.regionCode];
      const fallbackGeo = regPoly?.label || [50, 50];
      const gx = Number.isFinite(Number(city.toaDoX)) ? Number(city.toaDoX) : fallbackGeo[0] + ((idx % 3) - 1) * 2.5;
      const gy = Number.isFinite(Number(city.toaDoY)) ? Number(city.toaDoY) : fallbackGeo[1] + (Math.floor(idx / 3) - 0.5) * 2.5;
      const pos = projectInitial(gx, gy);
      const carryoverPerCapital = idx === 0 ? Math.min(CONQUEST_CONSTANTS.MAX_RESERVE_CARRYOVER, Number(faction.carryoverReserve || 0)) : 0;

      let code = city.code || `${faction.id}_CITY_${city.id || idx}`;
      if (usedNodeCodes.has(code)) code = `${faction.id}_${code}_${idx}`;
      usedNodeCodes.add(code);
      const overrideOwner = cityOverrideOwnerByCode.get(`${city.originRegionCode || faction.regionCode}::${city.code || `CITY_${city.id}`}`)
        || cityOverrideOwnerByCode.get(`${city.originRegionCode || faction.regionCode}::${code}`);

      nodes.push({
        code,
        name: city.ten,
        short: city.ten,
        regionCode: city.originRegionCode || faction.regionCode,
        originRegionCode: city.originRegionCode || faction.regionCode,
        regionName: city.originRegionName || faction.name,
        isSubordinateCity: Boolean(city.isSubordinateCity || (overrideOwner && overrideOwner !== faction.id)),
        isDbCity: true,
        geoX: gx,
        geoY: gy,
        geoSvgY: 100 - gy,
        tier: tierInfo.tier,
        trait: traitFromTerrain(city.loaiDiaHinh, tierInfo.tier),
        terrain: city.loaiDiaHinh || 'DONG_BANG',
        x: pos.x,
        y: pos.y,
        ownerId: overrideOwner || faction.id,
        troops: tierInfo.defaultTroops + carryoverPerCapital,
        troopFrac: 0,
        wallHp: tierInfo.wallMaxHp || 66,
        wallMaxHp: tierInfo.wallMaxHp || 66,
        wallRegenDelay: 0,
        grainStore: tierInfo.tier === 'DO_THANH' ? 45 : tierInfo.tier === 'TRONG_TRAN' ? 30 : 18,
        wounded: 0,
        woundedFrac: 0,
        cachedRegen: tierInfo.regenPerSec,
        huntBuff: null,
        farmedOnce: false,
        pulse: 0,
        flash: 0,
        siegeShake: 0,
      });
    });
  }

  // Giãn khoảng cách CỰC RỘNG giữa các thành thật (giống độ thoáng của map cũ nhưng giữ nguyên vị trí tương đối Đông-Tây-Nam-Bắc!)
  const minSameCityDist = factionCount >= 5 ? 500 : factionCount >= 4 ? 580 : 680;
  const minOppCityDist = factionCount >= 5 ? 740 : factionCount >= 4 ? 880 : 1120;
  const padBoundX = Math.round(W * 0.06);
  const padBoundY = Math.round(H * 0.088);

  for (let iter = 0; iter < 85; iter += 1) {
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        const reqDist = a.ownerId === b.ownerId ? minSameCityDist : minOppCityDist;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < reqDist) {
          // Ưu tiên đẩy theo vector địa lý gốc giữa 2 thành để bảo toàn thứ tự Đông-Tây-Nam-Bắc 100%!
          const gdx = (b.geoX ?? 0) - (a.geoX ?? 0);
          const gdy = -((b.geoY ?? 0) - (a.geoY ?? 0));
          const gd = Math.hypot(gdx, gdy);
          let uxPush;
          let uyPush;
          if (gd > 0.25) {
            const bx = d > 1 ? dx / d : gdx / gd;
            const by = d > 1 ? dy / d : gdy / gd;
            const mixX = (gdx / gd) * 0.72 + bx * 0.28;
            const mixY = (gdy / gd) * 0.72 + by * 0.28;
            const ml = Math.max(0.001, Math.hypot(mixX, mixY));
            uxPush = mixX / ml;
            uyPush = mixY / ml;
          } else {
            const ang = ((i * 7 + j * 13) % 12) * (Math.PI / 6);
            uxPush = d > 1 ? dx / d : Math.cos(ang);
            uyPush = d > 1 ? dy / d : Math.sin(ang);
          }
          const push = (reqDist - d) * 0.42;
          a.x = Math.max(padBoundX, Math.min(W - padBoundX, a.x - uxPush * push * 0.5));
          a.y = Math.max(padBoundY, Math.min(H - padBoundY, a.y - uyPush * push * 0.5));
          b.x = Math.max(padBoundX, Math.min(W - padBoundX, b.x + uxPush * push * 0.5));
          b.y = Math.max(padBoundY, Math.min(H - padBoundY, b.y + uyPush * push * 0.5));
        }
      }
    }
  }

  // Trải đầy toàn bộ khung 5400×3040 sau khi giãn xong (nếu các thành chỉ mới chiếm phần giữa thì phóng ra vừa đẹp!)
  if (nodes.length >= 2) {
    const curMinX = Math.min(...nodes.map((n) => n.x));
    const curMaxX = Math.max(...nodes.map((n) => n.x));
    const curMinY = Math.min(...nodes.map((n) => n.y));
    const curMaxY = Math.max(...nodes.map((n) => n.y));
    const curSpanX = Math.max(1, curMaxX - curMinX);
    const curSpanY = Math.max(1, curMaxY - curMinY);
    const targetW = W - padBoundX * 2;
    const targetH = H - padBoundY * 2;
    const fitScaleX = Math.min(1.65, targetW / curSpanX);
    const fitScaleY = Math.min(1.65, targetH / curSpanY);
    const finalOffX = padBoundX + (targetW - curSpanX * fitScaleX) * 0.5;
    const finalOffY = padBoundY + (targetH - curSpanY * fitScaleY) * 0.5;
    for (const n of nodes) {
      n.x = Math.round(finalOffX + (n.x - curMinX) * fitScaleX);
      n.y = Math.round(finalOffY + (n.y - curMinY) * fitScaleY);
    }
  }

  // Khớp hệ chiếu địa lý (geoProjection) theo đúng khung tọa độ thực tế của các thành sau khi giãn rộng
  // => Đa giác vùng đất, Sông Hoàng Hà / Trường Giang, Dãy Núi & Hồ Lớn bám KHÍT 100% vào đúng vùng của chúng!
  const finalMinX = nodes.length ? Math.min(...nodes.map((n) => n.x)) : padBoundX;
  const finalMaxX = nodes.length ? Math.max(...nodes.map((n) => n.x)) : W - padBoundX;
  const finalMinY = nodes.length ? Math.min(...nodes.map((n) => n.y)) : padBoundY;
  const finalMaxY = nodes.length ? Math.max(...nodes.map((n) => n.y)) : H - padBoundY;
  const fitSX = Math.max(30, (finalMaxX - finalMinX) / Math.max(6, rawMaxGX - rawMinGX));
  const fitSY = Math.max(30, (finalMaxY - finalMinY) / Math.max(6, rawMaxSY - rawMinSY));
  const effScale = (fitSX + fitSY) * 0.5;

  const projectGeo = (gx, gy) => ({
    x: finalMinX + (Number(gx) - rawMinGX) * fitSX,
    y: finalMinY + (100 - Number(gy) - rawMinSY) * fitSY,
  });
  const unprojectToAtlas = (wx, wy) => ({
    geoX: rawMinGX + (wx - finalMinX) / Math.max(1, fitSX),
    svgY: rawMinSY + (wy - finalMinY) / Math.max(1, fitSY),
  });

  const geoProjection = {
    minGX: rawMinGX,
    maxGX: rawMaxGX,
    minSY: rawMinSY,
    maxSY: rawMaxSY,
    scale: effScale,
    scaleX: fitSX,
    scaleY: fitSY,
    offsetX: finalMinX,
    offsetY: finalMinY,
    W,
    H,
    project: projectGeo,
    unproject: unprojectToAtlas,
  };

  // Đảm bảo MỌI vùng có thành thật trên bản đồ đều có entry trong danh sách nhãn vùng (không bỏ sót vùng trực thuộc nào!)
  const entryCodeSet = new Set(allRegionEntries.map((r) => r.regionCode));
  const factionByIdQuick = new Map(selectedFactions.map((f) => [f.id, f]));
  for (const n of nodes) {
    if (!n?.isDbCity || !n.originRegionCode || entryCodeSet.has(n.originRegionCode)) continue;
    entryCodeSet.add(n.originRegionCode);
    const exReg = regionsByCode[n.originRegionCode];
    const exPoly = MAP_PROVINCE_BY_CODE[n.originRegionCode];
    const fObj = factionByIdQuick.get(n.ownerId);
    const cleanOwner = String(fObj?.empireName || fObj?.regionName || fObj?.baseName || fObj?.name || '')
      .replace(/\s*\([^)]*\)\s*$/g, '')
      .trim();
    allRegionEntries.push({
      regionCode: n.originRegionCode,
      regionName: exReg?.name || exPoly?.name || n.originRegionName || n.originRegionCode,
      regionShort: exReg?.short || exPoly?.short || n.originRegionCode,
      ownerFactionId: fObj?.id || null,
      ownerName: cleanOwner || exReg?.name || n.originRegionCode,
      ownerColor: fObj?.color || '#c9a65a',
      isSubordinate: true,
      share: 100,
    });
  }

  // Tìm điểm đặt nhãn tối ưu quanh trọng tâm cụm thành (nằm ngay giữa vùng đất, né thành trì, không bị kéo lệch lên đỉnh!)
  const pickBestLabelPos = (clusterNodes, fallbackX, fallbackY) => {
    if (!clusterNodes.length) {
      return {
        x: Math.round(Math.max(240, Math.min(W - 240, fallbackX))),
        y: Math.round(Math.max(92, Math.min(H - 92, fallbackY))),
      };
    }
    const cx = clusterNodes.reduce((s, n) => s + n.x, 0) / clusterNodes.length;
    const cy = clusterNodes.reduce((s, n) => s + n.y, 0) / clusterNodes.length;
    const offsets = [
      [0, -96], [0, 96], [0, 0],
      [-145, -70], [145, -70], [-145, 70], [145, 70],
      [-180, 0], [180, 0], [0, -145], [0, 145],
    ];
    let best = { x: cx, y: cy - 96 };
    let bestScore = -Infinity;
    for (let oi = 0; oi < offsets.length; oi += 1) {
      const tx = Math.max(240, Math.min(W - 240, cx + offsets[oi][0]));
      const ty = Math.max(92, Math.min(H - 92, cy + offsets[oi][1]));
      let minDist = Infinity;
      for (let ni = 0; ni < nodes.length; ni += 1) {
        const d = Math.hypot(nodes[ni].x - tx, nodes[ni].y - ty);
        if (d < minDist) minDist = d;
      }
      // Ưu tiên điểm cách xa thành gần nhất (tối đa tới 220px) nhưng vẫn gần trọng tâm vùng đất
      const distFromCenter = Math.hypot(tx - cx, ty - cy);
      const score = Math.min(220, minDist) - distFromCenter * 0.22;
      if (score > bestScore) {
        bestScore = score;
        best = { x: tx, y: ty };
      }
    }
    return { x: Math.round(best.x), y: Math.round(best.y) };
  };

  // Chiếu đa giác lãnh thổ cố định từ bản đồ chính & đặt nhãn nhẹ gọn "Tên Vùng (Chủ Kiểm Soát)" cho MỌI vùng!
  const territoryPolygons = [];
  for (const re of allRegionEntries) {
    const poly = MAP_PROVINCE_BY_CODE[re.regionCode];
    const pts = poly?.points?.length ? poly.points.map(([px, py]) => projectGeo(px, py)) : [];
    const regNodes = nodes.filter((n) => n.isDbCity && (n.originRegionCode === re.regionCode || n.regionCode === re.regionCode));
    if (!pts.length && !regNodes.length) continue;

    const lblFallback = poly?.label ? projectGeo(poly.label[0], poly.label[1]) : { x: W / 2, y: H / 2 };
    const cleanOwner = String(re.ownerName || '').replace(/\s*\([^)]*\)\s*$/g, '').trim();
    const sameOwner = !cleanOwner
      || (re.ownerEmpireCode && re.ownerEmpireCode === re.regionCode)
      || cleanOwner.toLowerCase() === String(re.regionName || '').toLowerCase();
    const bannerText = sameOwner ? re.regionName : `${re.regionName} (${cleanOwner})`;

    // Nếu 1 vùng bị chia thành 2 cụm thành cách xa nhau trên bản đồ lớn (>1500px), đặt nhãn tại cả cụm chính lẫn cụm phụ để không bị trống vùng!
    let extraLabelAnchors = [];
    let mainPos = pickBestLabelPos(regNodes, lblFallback.x, lblFallback.y);
    if (regNodes.length >= 4) {
      let farA = regNodes[0];
      let farB = regNodes[0];
      let maxPairDist = 0;
      for (let i = 0; i < regNodes.length; i += 1) {
        for (let j = i + 1; j < regNodes.length; j += 1) {
          const d = Math.hypot(regNodes[i].x - regNodes[j].x, regNodes[i].y - regNodes[j].y);
          if (d > maxPairDist) {
            maxPairDist = d;
            farA = regNodes[i];
            farB = regNodes[j];
          }
        }
      }
      if (maxPairDist > 1950) {
        const groupA = [];
        const groupB = [];
        for (const rn of regNodes) {
          const dA = Math.hypot(rn.x - farA.x, rn.y - farA.y);
          const dB = Math.hypot(rn.x - farB.x, rn.y - farB.y);
          if (dA <= dB) groupA.push(rn);
          else groupB.push(rn);
        }
        const bigger = groupA.length >= groupB.length ? groupA : groupB;
        const smaller = groupA.length >= groupB.length ? groupB : groupA;
        mainPos = pickBestLabelPos(bigger, lblFallback.x, lblFallback.y);
        if (smaller.length >= 2) {
          const subPos = pickBestLabelPos(smaller, lblFallback.x, lblFallback.y);
          if (Math.hypot(subPos.x - mainPos.x, subPos.y - mainPos.y) > 1300) {
            extraLabelAnchors = [subPos];
          }
        }
      }
    }

    territoryPolygons.push({
      regionCode: re.regionCode,
      regionName: re.regionName,
      regionShort: re.regionShort,
      ownerFactionId: re.ownerFactionId,
      ownerEmpireCode: re.ownerEmpireCode || null,
      ownerName: cleanOwner || re.regionName,
      ownerColor: re.ownerColor,
      isSubordinate: re.isSubordinate,
      share: re.share,
      points: pts,
      labelX: mainPos.x,
      labelY: mainPos.y,
      extraLabelAnchors,
      bannerText,
    });
  }

  // Chống đè nhãn nhẹ giữa các khu vực gần nhau để MỌI vùng đều đọc rõ ràng
  for (let i = 0; i < territoryPolygons.length; i += 1) {
    for (let j = i + 1; j < territoryPolygons.length; j += 1) {
      const a = territoryPolygons[i];
      const b = territoryPolygons[j];
      if (Math.abs(a.labelX - b.labelX) < 380 && Math.abs(a.labelY - b.labelY) < 62) {
        const shift = Math.ceil((66 - Math.abs(a.labelY - b.labelY)) / 2);
        if (a.labelY <= b.labelY) {
          a.labelY = Math.max(76, a.labelY - shift);
          b.labelY = Math.min(H - 76, b.labelY + shift);
        } else {
          b.labelY = Math.max(76, b.labelY - shift);
          a.labelY = Math.min(H - 76, a.labelY + shift);
        }
      }
    }
  }

  // 4. Phân tích NGỮ CẢNH ĐỊA LÝ thực của khung đã cắt (sông, hồ, núi, biển, sa mạc, khí hậu Bắc/Nam)
  const participatingCodes = allRegionEntries.map((r) => r.regionCode);
  const maritimePreview = resolveMaritimeProfile(participatingCodes);
  const hasCoastalCity = nodes.some((n) => n.terrain === 'BIEN');
  const hasRealSea = Boolean(maritimePreview.islandHeavy || hasCoastalCity);

  const visibleRiverPoints = [];
  const visibleRiverNames = [];
  for (const r of MAP_RIVERS) {
    const pts = r.points.map(([rx, ry]) => projectGeo(rx, ry));
    const inPts = pts.filter((p) => p.x >= 200 && p.x <= W - 200 && p.y >= 180 && p.y <= H - 180);
    if (inPts.length) {
      visibleRiverNames.push(r.name);
      visibleRiverPoints.push(...inPts);
    }
  }
  const visibleLakeNames = [];
  for (const lk of MAP_LAKES) {
    const p = projectGeo(lk.x, lk.y);
    if (p.x >= 160 && p.x <= W - 160 && p.y >= 160 && p.y <= H - 160) {
      visibleLakeNames.push(lk.name);
      visibleRiverPoints.push(p);
    }
  }
  const visibleMountainNames = [];
  for (const mr of MAP_MOUNTAINS) {
    const p = projectGeo(mr.at[0], mr.at[1]);
    if (p.x >= 160 && p.x <= W - 160 && p.y >= 160 && p.y <= H - 160) visibleMountainNames.push(mr.name);
  }
  const hasWater = visibleRiverPoints.length > 0 || hasRealSea;
  const desertSet = new Set(['TAY_VUC', 'LUONG_CHAU', 'KHUONG', 'HUNG_NO', 'TIEN_TI']);
  const coldNorthSet = new Set(['U_CHAU', 'TINH_CHAU', 'KY_CHAU', 'HUNG_NO', 'TIEN_TI', 'O_HOAN', 'CAO_CAU_LY', 'LUONG_CHAU', 'TAY_VUC']);
  const hasDesert = participatingCodes.some((c) => desertSet.has(c));
  const isColdNorth = participatingCodes.some((c) => coldNorthSet.has(c));

  // 5. Đặt Quan Ải Lịch Sử & các điểm chiến lược CHỌN LỌC GIỮA TIỀN TUYẾN (tối đa 6-7 điểm thoáng sạch, cách xa thành >= 430px!)
  const neutralTemplates = [];
  const passNames = [];
  for (let i = 0; i < MAP_PASSES.length; i += 1) {
    const pass = MAP_PASSES[i];
    const pPos = projectGeo(pass.x, pass.y);
    if (pPos.x < 320 || pPos.x > W - 320 || pPos.y < 260 || pPos.y > H - 250) continue;
    const tooClose = nodes.some((n) => Math.hypot(n.x - pPos.x, n.y - pPos.y) < 340);
    if (tooClose) continue;
    passNames.push(pass.name);
    neutralTemplates.push({
      code: `HIST_PASS_${i}`,
      name: pass.name,
      short: pass.name,
      tier: 'QUAN_AI_BIEN',
      x: pPos.x,
      y: pPos.y,
      ownerId: null,
      isHistoricalPass: true,
    });
  }

  const factionCenters = selectedFactions.map((f) => {
    const fNodes = nodes.filter((n) => n.ownerId === f.id);
    const cx = fNodes.reduce((s, n) => s + n.x, 0) / Math.max(1, fNodes.length);
    const cy = fNodes.reduce((s, n) => s + n.y, 0) / Math.max(1, fNodes.length);
    return { id: f.id, x: cx, y: cy };
  });
  const midAllX = factionCenters.reduce((s, c) => s + c.x, 0) / Math.max(1, factionCenters.length);
  const midAllY = factionCenters.reduce((s, c) => s + c.y, 0) / Math.max(1, factionCenters.length);

  const c0 = factionCenters[0] || { x: W * 0.25, y: H * 0.5 };
  const c1 = factionCenters[1] || { x: W * 0.75, y: H * 0.5 };
  const ax = c1.x - c0.x;
  const ay = c1.y - c0.y;
  const aLen = Math.max(1, Math.hypot(ax, ay));
  const ux = ax / aLen;
  const uy = ay / aLen;
  const px = -uy;
  const py = ux;
  const spread = Math.min(780, Math.max(520, aLen * 0.36));
  const clampPt = (x, y) => ({
    x: Math.max(330, Math.min(W - 330, Math.round(x))),
    y: Math.max(280, Math.min(H - 260, Math.round(y))),
  });

  // 5b. Bố trí 1–2 Kho Lúa Hậu Phương (Safe Granaries) sâu sau đô thành mỗi phe để trụ vững & phản công khi bị ép tuyến đầu!
  const rearGranaryLinks = [];
  for (let fi = 0; fi < selectedFactions.length; fi += 1) {
    const f = selectedFactions[fi];
    const cap = nodes.find((n) => n.ownerId === f.id && n.tier === 'DO_THANH') || nodes.find((n) => n.ownerId === f.id);
    if (!cap) continue;
    let rx = cap.x - midAllX;
    let ry = cap.y - midAllY;
    const rLen = Math.hypot(rx, ry);
    if (rLen < 1) { rx = fi % 2 === 0 ? -1 : 1; ry = 0; }
    else { rx /= rLen; ry /= rLen; }
    const rpx = -ry;
    const rpy = rx;

    const rear1Code = `REAR_GRANARY_${f.id}`;
    const rear1Pt = clampPt(cap.x + rx * 420, cap.y + ry * 340);
    neutralTemplates.push({
      code: rear1Code,
      get name() { return tr('ce.p.rearDep', 'Rear Safe Granary'); },
      get short() { return tr('ce.p.rearDeps', 'Rear Granary'); },
      tier: 'KHO_LUONG',
      terrain: 'DONG_BANG',
      ...rear1Pt,
      ownerId: f.id,
      isSafeRear: true,
      yieldMult: 1.15,
    });
    rearGranaryLinks.push([rear1Code, cap.code]);

    if (factionCount <= 2) {
      const rear2Code = `REAR_GRANARY2_${f.id}`;
      const rear2Pt = clampPt(cap.x + rx * 260 + rpx * 410, cap.y + ry * 240 + rpy * 360);
      neutralTemplates.push({
        code: rear2Code,
        get name() { return tr('ce.p.rearDep', 'Rear Safe Granary'); },
        get short() { return tr('ce.p.rearDeps', 'Rear Granary'); },
        tier: 'KHO_LUONG',
        terrain: 'DONG_BANG',
        ...rear2Pt,
        ownerId: f.id,
        isSafeRear: true,
        yieldMult: 1.1,
      });
      rearGranaryLinks.push([rear2Code, cap.code]);
    }
  }

  // 5c. Các Mỏ tài nguyên & Vùng lúa trọng yếu ở trung tâm / đường biên (sản lượng cao +35% đến +45% so với rìa!)
  const corridorPois = [
    { code: 'DEPOT_MID', get name() { return tr('ce.p.dep', 'Frontline Granary'); }, get short() { return tr('ce.p.deps', 'Granary'); }, tier: 'KHO_LUONG', terrain: 'DONG_BANG', ...clampPt(midAllX, midAllY), ownerId: null, yieldMult: 1.45, isCentralContested: true },
    { code: 'GRAND_GRANARY_N', get name() { return tr('ce.p.grandDep', 'Imperial Central Granary'); }, get short() { return tr('ce.p.grandDeps', 'Central Granary'); }, tier: 'KHO_LUONG', terrain: 'DONG_BANG', ...clampPt(midAllX + px * (spread * 0.56), midAllY + py * (spread * 0.56)), ownerId: null, yieldMult: 1.45, isCentralContested: true },
    { code: 'FERTILE_FIELD_S', get name() { return tr('ce.p.fertile', 'Fertile Heartland'); }, get short() { return tr('ce.p.fertiles', 'Fertile Field'); }, tier: 'CANH_DONG', terrain: 'DONG_BANG', ...clampPt(midAllX - px * (spread * 0.56), midAllY - py * (spread * 0.56)), ownerId: null, yieldMult: 1.4, isCentralContested: true },
    { code: 'FARM_MID', get name() { return tr('ce.t.lua', 'Golden Rice Field'); }, get short() { return tr('ce.p.farms', 'Rice Field'); }, tier: 'CANH_DONG', terrain: 'DONG_BANG', ...clampPt(midAllX - ux * (spread * 0.48) + px * (spread * 0.72), midAllY - uy * (spread * 0.48) + py * (spread * 0.72)), ownerId: null, yieldMult: 1.35, isCentralContested: true },
    { code: 'RANCH_MID', get name() { return tr('ce.t.cn', 'Livestock Ranch'); }, get short() { return tr('ce.p.ranchs', 'Ranch'); }, tier: 'TRAI_CHAN_NUOI', terrain: 'DOI', ...clampPt(midAllX + ux * (spread * 0.48) - px * (spread * 0.72), midAllY + uy * (spread * 0.48) - py * (spread * 0.72)), ownerId: null, yieldMult: 1.25 },
    { code: 'FOREST_HUNT', get name() { return tr('ce.t.rs', 'Hunting Forest'); }, get short() { return tr('ce.p.hunts', 'Hunting Forest'); }, tier: 'RUNG_SAN', terrain: 'RUNG', ...clampPt(midAllX - px * (spread * 1.15), midAllY - py * (spread * 1.15)), ownerId: null },
    { code: 'RELAY_FLANK_A', get name() { return tr('ce.p.rel', 'North Relay'); }, get short() { return tr('ce.p.rels', 'North Relay'); }, tier: 'DICH_TRAM', terrain: 'DONG_BANG', ...clampPt(midAllX + px * (spread * 1.15), midAllY + py * (spread * 1.15)), ownerId: null },
    { code: 'BANDIT_1', get name() { return tr('ce.p.b1', 'Black Mt. Bandits'); }, get short() { return tr('ce.p.b1s', 'Black Mt.'); }, tier: 'TRAI_SON_TAC', terrain: 'RUNG', ...clampPt(midAllX - ux * (spread * 0.35) + px * (spread * 1.55), midAllY - uy * (spread * 0.35) + py * (spread * 1.55)), ownerId: CONQUEST_CONSTANTS.BANDIT_FACTION_ID },
    { code: 'BANDIT_2', get name() { return tr('ce.p.b2', 'Greenwood Bandits'); }, get short() { return tr('ce.p.b2s', 'Greenwood'); }, tier: 'TRAI_SON_TAC', terrain: 'RUNG', ...clampPt(midAllX + ux * (spread * 0.35) - px * (spread * 1.55), midAllY + uy * (spread * 0.35) - py * (spread * 1.55)), ownerId: CONQUEST_CONSTANTS.BANDIT_FACTION_ID },
  ];

  if (hasWater) {
    let dockPos = clampPt(midAllX + px * (spread * 0.55), midAllY + py * (spread * 0.55));
    let fishPos = clampPt(midAllX - px * (spread * 0.55), midAllY - py * (spread * 0.55));
    let bestD = Infinity;
    let secondD = Infinity;
    for (const wp of visibleRiverPoints) {
      const d = Math.hypot(wp.x - midAllX, wp.y - midAllY);
      if (d < bestD) {
        secondD = bestD;
        fishPos = dockPos;
        bestD = d;
        dockPos = clampPt(wp.x, wp.y);
      } else if (d < secondD && Math.hypot(wp.x - dockPos.x, wp.y - dockPos.y) > 420) {
        secondD = d;
        fishPos = clampPt(wp.x, wp.y);
      }
    }
    corridorPois.push({ code: 'FISHERY_MID', get name() { return tr('ce.t.ca', 'Fishing Village'); }, get short() { return tr('ce.p.fishs', 'Fishery'); }, tier: 'BAI_CA', terrain: 'SONG', ...fishPos, ownerId: null });
    corridorPois.push({ code: 'DOCK_MID', get name() { return tr('ce.p.dock', 'Riverport Dock'); }, get short() { return tr('ce.p.docks', 'Naval Dock'); }, tier: 'BEN_THUY_QUAN', terrain: 'SONG', ...dockPos, ownerId: null });
  } else {
    corridorPois.push({ code: 'FARM_OASIS', get name() { return tr('ce.p.oasis', 'Oasis Farm'); }, get short() { return tr('ce.p.oasis', 'Oasis Farm'); }, tier: 'CANH_DONG', terrain: 'DONG_BANG', ...clampPt(midAllX + ux * (spread * 0.52), midAllY + uy * (spread * 0.52)), ownerId: null });
    corridorPois.push({ code: 'MEDIC_MID', get name() { return tr('ce.p.med', 'Hua Tuo Clinic'); }, get short() { return tr('ce.t.yx', 'Field Infirmary'); }, tier: 'Y_XA', terrain: 'DOI', ...clampPt(midAllX - ux * (spread * 0.52), midAllY - uy * (spread * 0.52)), ownerId: null });
  }

  corridorPois.push(
    { code: 'OUTPOST_BAMBOO', get name() { return tr('ce.t.tre', 'Bamboo Grove'); }, get short() { return tr('ce.t.tre', 'Bamboo Grove'); }, tier: 'CANH_DONG_TRE', terrain: 'RUNG', ...clampPt(midAllX + px * (spread * 1.15), midAllY + py * (spread * 1.15)), ownerId: null, yieldMult: 1.25 },
    { code: 'OUTPOST_IRON', get name() { return tr('ce.p.iron', 'Iron Ore Mine'); }, get short() { return tr('ce.t.sat', 'Iron Mine'); }, tier: 'QUANG_SAT', terrain: 'NUI', ...clampPt(midAllX - px * (spread * 1.15), midAllY - py * (spread * 1.15)), ownerId: null, yieldMult: 1.35, isCentralContested: true },
    { code: 'OUTPOST_HORSE', get name() { return tr('ce.t.ngua', 'Horse Pasture'); }, get short() { return tr('ce.t.ngua', 'Horse Pasture'); }, tier: 'THAO_NGUYEN_NGUA', terrain: 'DONG_BANG', ...clampPt(midAllX - ux * (spread * 0.85) + px * (spread * 0.78), midAllY - uy * (spread * 0.85) + py * (spread * 0.78)), ownerId: null, yieldMult: 1.35, isCentralContested: true },
    { code: 'OUTPOST_WOOD', get name() { return tr('ce.p.wood', 'Siege Workshop'); }, get short() { return tr('ce.t.moc', 'Timber Workshop'); }, tier: 'XUONG_MOC', terrain: 'RUNG', ...clampPt(midAllX + ux * (spread * 0.85) - px * (spread * 0.78), midAllY + uy * (spread * 0.85) - py * (spread * 0.78)), ownerId: null, yieldMult: 1.25 },
  );

  for (const cp of corridorPois) neutralTemplates.push(cp);

  for (const nt of neutralTemplates) {
    const tierInfo = CITY_TIER_RULES[nt.tier];
    nodes.push({
      code: nt.code,
      name: nt.name,
      short: nt.short,
      regionCode: 'NEUTRAL',
      regionName: nt.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? tr('ce.bandits', 'Bandits') : (nt.isHistoricalPass ? tr('ce.histPass', 'Historic Pass') : tr('ce.resBorder', 'Resource · Border')),
      isDbCity: false,
      tier: nt.tier,
      trait: traitFromTerrain(nt.terrain || 'DONG_BANG', nt.tier),
      terrain: nt.terrain || (nt.tier === 'TRAI_SON_TAC' || nt.tier === 'RUNG_SAN' ? 'RUNG' : nt.tier === 'BAI_CA' || nt.tier === 'BEN_THUY_QUAN' ? 'SONG' : nt.isHistoricalPass ? 'NUI' : 'DONG_BANG'),
      x: nt.x,
      y: nt.y,
      ownerId: nt.ownerId,
      troops: tierInfo.defaultTroops,
      troopFrac: 0,
      wallHp: tierInfo.wallMaxHp || 44,
      wallMaxHp: tierInfo.wallMaxHp || 44,
      wallRegenDelay: 0,
      grainStore: tierInfo.grainLoot || (nt.tier === 'KHO_LUONG' ? 40 : 18),
      yieldMult: nt.yieldMult || 1,
      isSafeRear: Boolean(nt.isSafeRear),
      isCentralContested: Boolean(nt.isCentralContested),
      wounded: 0,
      woundedFrac: 0,
      cachedRegen: nt.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? tierInfo.banditRegenPerSec : 0,
      huntBuff: null,
      farmedOnce: false,
      pulse: 0,
      flash: 0,
      siegeShake: 0,
    });
  }

  // 6. Đẩy tách mọi cặp thành/điểm bị chồng đè lên nhau (tránh 2 thành dính sát nhau làm bấm nhầm hoặc mở đường dính nhầm thành khác!)
  const minPoiDist = factionCount >= 5 ? 430 : 520;
  const minCityCityDist = 250;
  for (let iter = 0; iter < 60; iter += 1) {
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        const bothCities = a.isDbCity && b.isDbCity;
        const targetDist = bothCities ? minCityCityDist : minPoiDist;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d < 1) { dx = 1; dy = 0.5; d = 1.1; }
        if (d < targetDist) {
          const push = (targetDist - d) * (bothCities ? 0.42 : 0.48);
          const uxPush = dx / d;
          const uyPush = dy / d;
          const wa = bothCities ? 0.5 : (a.isDbCity ? 0 : (b.isDbCity ? 1 : 0.5));
          const wb = 1 - wa;
          if (wa > 0) {
            a.x = Math.max(padBoundX, Math.min(W - padBoundX, a.x - uxPush * push * wa));
            a.y = Math.max(padBoundY, Math.min(H - padBoundY, a.y - uyPush * push * wa));
          }
          if (wb > 0) {
            b.x = Math.max(padBoundX, Math.min(W - padBoundX, b.x + uxPush * push * wb));
            b.y = Math.max(padBoundY, Math.min(H - padBoundY, b.y + uyPush * push * wb));
          }
        }
      }
    }
  }

  const theaterContext = {
    cityCount: nodes.filter((n) => n.isDbCity).length,
    regionNames: allRegionEntries.map((r) => r.regionName),
    hasWater,
    hasRealSea,
    hasDesert,
    isColdNorth,
    riverNames: visibleRiverNames,
    lakeNames: visibleLakeNames,
    mountainNames: visibleMountainNames,
    passNames,
  };

  // 7. Tạo MẠNG LƯỚI QUAN ĐẠO CHIẾN THUẬT GỌN GÀNG (KHÔNG RỐI NHƯ TƠ VÒ!):
  // - Bước 7a: Dựng Cây Khung Nhỏ Nhất (MST) nối thông 100% thành trì & địa điểm với 0 đường cắt chéo!
  // - Bước 7b: Bổ sung có chọn lọc vài tuyến huyết mạch / ngã 3-4 chiến lược (cấm đường song song góc hẹp <32°, cấm cắt xuyên qua thành khác, tối đa 2 Ngã 4 sắc nét trên toàn bản đồ!)
  const adjacency = new Map(nodes.map((n) => [n.code, new Set()]));
  const edges = [];
  const byCode = Object.fromEntries(nodes.map((n) => [n.code, n]));

  const maxDegreeFor = (node) => {
    if (node.tier === 'DO_THANH' || node.tier === 'QUAN_AI_BIEN') return 4;
    if (node.tier === 'TRONG_TRAN') return 3;
    if (node.regionCode === 'NEUTRAL') return 2;
    return 3;
  };

  const segmentsCross = (a, b, c, d) => {
    if (a.code === c.code || a.code === d.code || b.code === c.code || b.code === d.code) return { cross: false, angle: 90 };
    const ccw = (p1, p2, p3) => (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
    const hit = (ccw(a, c, d) !== ccw(b, c, d)) && (ccw(a, b, c) !== ccw(a, b, d));
    if (!hit) return { cross: false, angle: 90 };
    const v1x = b.x - a.x; const v1y = b.y - a.y;
    const v2x = d.x - c.x; const v2y = d.y - c.y;
    const dot = Math.abs(v1x * v2x + v1y * v2y) / Math.max(1, Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y));
    const angle = (Math.acos(Math.min(1, dot)) * 180) / Math.PI;
    return { cross: true, angle };
  };

  const hasAcuteAngleConflict = (na, nb) => {
    const checkAt = (pivot, other) => {
      const angNew = Math.atan2(other.y - pivot.y, other.x - pivot.x);
      for (const nbCode of adjacency.get(pivot.code) || []) {
        const ex = byCode[nbCode];
        if (!ex) continue;
        const angOld = Math.atan2(ex.y - pivot.y, ex.x - pivot.x);
        let diff = Math.abs(angNew - angOld);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if ((diff * 180) / Math.PI < 30) return true;
      }
      return false;
    };
    return checkAt(na, nb) || checkAt(nb, na);
  };

  const passesThroughOtherNode = (na, nb) => {
    const dx = nb.x - na.x;
    const dy = nb.y - na.y;
    const len2 = dx * dx + dy * dy || 1;
    for (let i = 0; i < nodes.length; i += 1) {
      const m = nodes[i];
      if (m.code === na.code || m.code === nb.code) continue;
      const t = ((m.x - na.x) * dx + (m.y - na.y) * dy) / len2;
      if (t <= 0.12 || t >= 0.88) continue;
      const d = Math.hypot(m.x - (na.x + dx * t), m.y - (na.y + dy * t));
      if (d < 165) return true;
    }
    return false;
  };

  const addEdge = (a, b) => {
    if (a === b || adjacency.get(a)?.has(b)) return false;
    adjacency.get(a).add(b);
    adjacency.get(b).add(a);
    edges.push([a, b]);
    return true;
  };

  // 7a. Kruskal Minimum Spanning Tree trên toàn bộ thành trì & điểm chiến lược -> 0 đường cắt chéo, liên thông 100%!
  if (nodes.length > 1) {
    const allPairs = [];
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const na = nodes[i];
        const nb = nodes[j];
        const dist = Math.hypot(na.x - nb.x, na.y - nb.y);
        // Ưu tiên nhẹ nối cùng phe trong MST để hình thành hậu phương rõ rệt
        const sameFactionDiscount = na.ownerId && na.ownerId === nb.ownerId ? 0.88 : 1.0;
        allPairs.push({ a: na, b: nb, dist, weight: dist * sameFactionDiscount });
      }
    }
    allPairs.sort((u, v) => u.weight - v.weight);

    const parent = new Map(nodes.map((n) => [n.code, n.code]));
    const findRoot = (c) => {
      let r = c;
      while (parent.get(r) !== r) r = parent.get(r);
      let cur = c;
      while (parent.get(cur) !== r) { const nxt = parent.get(cur); parent.set(cur, r); cur = nxt; }
      return r;
    };

    for (const p of allPairs) {
      const ra = findRoot(p.a.code);
      const rb = findRoot(p.b.code);
      if (ra !== rb) {
        parent.set(ra, rb);
        addEdge(p.a.code, p.b.code);
      }
    }

    // Đảm bảo mọi Kho Lúa Hậu Phương luôn có đường vận lương nối thẳng về Đô Thành chính của phe đó
    for (const [rearCode, capCode] of rearGranaryLinks) {
      if (adjacency.has(rearCode) && adjacency.has(capCode) && !adjacency.get(rearCode).has(capCode)) {
        addEdge(rearCode, capCode);
      }
    }

    // 7b. Thêm có chọn lọc các tuyến chiến thuật phụ (tạo vòng đánh bọc hậu & tối đa 2 Ngã 4 sắc nét!)
    const maxExtraLoops = Math.min(7, Math.max(2, Math.floor(nodes.length * 0.34)));
    let extraAdded = 0;
    let totalCrossings = 0;
    const maxCrossings = 2;

    // Ưu tiên: (1) Nối biên giới 2 phe / Quan Ải biên, (2) Đường ngắn không cắt chéo
    const loopCandidates = allPairs
      .filter((p) => !adjacency.get(p.a.code).has(p.b.code) && p.dist <= 1950)
      .sort((u, v) => {
        const uFront = (u.a.ownerId !== u.b.ownerId || u.a.tier === 'QUAN_AI_BIEN' || u.b.tier === 'QUAN_AI_BIEN') ? 0.82 : 1;
        const vFront = (v.a.ownerId !== v.b.ownerId || v.a.tier === 'QUAN_AI_BIEN' || v.b.tier === 'QUAN_AI_BIEN') ? 0.82 : 1;
        return (u.dist * uFront) - (v.dist * vFront);
      });

    for (const cand of loopCandidates) {
      if (extraAdded >= maxExtraLoops) break;
      const { a, b } = cand;
      if (adjacency.get(a.code).size >= maxDegreeFor(a)) continue;
      if (adjacency.get(b.code).size >= maxDegreeFor(b)) continue;
      if (hasAcuteAngleConflict(a, b)) continue;
      if (passesThroughOtherNode(a, b)) continue;

      let crossCount = 0;
      let badAngle = false;
      for (let ei = 0; ei < edges.length; ei += 1) {
        const ea = byCode[edges[ei][0]];
        const eb = byCode[edges[ei][1]];
        const chk = segmentsCross(a, b, ea, eb);
        if (chk.cross) {
          crossCount += 1;
          if (chk.angle < 48) badAngle = true;
        }
      }
      if (badAngle || crossCount >= 2) continue;
      if (crossCount === 1 && totalCrossings >= maxCrossings) continue;

      if (addEdge(a.code, b.code)) {
        extraAdded += 1;
        totalCrossings += crossCount;
      }
    }

    // 7c. Dựng 1–2 nút giao NGÃ BA / NGÃ TƯ YẾT HẦU (GIAO_LO) thực thụ:
    // Thay vì nối thẳng chằng chịt giữa 3–4 thành kề nhau, gom các nhánh đó gặp nhau tại 1 điểm Ngã 3 / Ngã 4
    // => đi ra từ thành gặp Ngã Ba/Ngã Tư rồi rẽ sang 2–3 hướng thành khác cực thoáng mắt & chiến thuật!
    const removeEdge = (uCode, vCode) => {
      if (!adjacency.get(uCode)?.has(vCode)) return;
      adjacency.get(uCode).delete(vCode);
      adjacency.get(vCode).delete(uCode);
      for (let ei = edges.length - 1; ei >= 0; ei -= 1) {
        const [ea, eb] = edges[ei];
        if ((ea === uCode && eb === vCode) || (ea === vCode && eb === uCode)) {
          edges.splice(ei, 1);
          break;
        }
      }
    };

    const usedInJunction = new Set();
    const junctionNames = [tr('ce.j.4', 'Key Crossroads'), tr('ce.j.3a', 'Road Fork'), tr('ce.j.3b', 'Border Fork')];
    let createdJunctions = 0;
    const maxJunctions = nodes.length >= 9 ? 2 : 1;

    // Ưu tiên tìm các cụm tam giác (3 thành nối vòng nhau) hoặc chùm 3–4 thành ở khu vực mặt trận trung tâm
    const clusterCandidates = [];
    for (let i = 0; i < nodes.length; i += 1) {
      const a = nodes[i];
      const nbsA = Array.from(adjacency.get(a.code) || []);
      for (let m = 0; m < nbsA.length; m += 1) {
        for (let k = m + 1; k < nbsA.length; k += 1) {
          const b = byCode[nbsA[m]];
          const c = byCode[nbsA[k]];
          if (!b || !c) continue;
          const isTriangle = adjacency.get(b.code)?.has(c.code);
          const span = Math.max(Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(b.x - c.x, b.y - c.y), Math.hypot(a.x - c.x, a.y - c.y));
          if (span > 2200) continue;
          const owners = new Set([a.ownerId, b.ownerId, c.ownerId].filter(Boolean));
          clusterCandidates.push({
            members: [a, b, c],
            isTriangle,
            multiFaction: owners.size >= 2,
            score: (isTriangle ? 120 : 40) + (owners.size >= 2 ? 90 : 0) - span * 0.03,
          });
        }
      }
    }
    clusterCandidates.sort((u, v) => v.score - u.score);

    for (const cl of clusterCandidates) {
      if (createdJunctions >= maxJunctions) break;
      if (cl.members.some((m) => usedInJunction.has(m.code) || m.tier === 'GIAO_LO')) continue;
      // Mở rộng thành Ngã Tư nếu có thành thứ 4 gần trọng tâm & chưa vượt giới hạn
      const group = [...cl.members];
      const cx0 = group.reduce((s, m) => s + m.x, 0) / group.length;
      const cy0 = group.reduce((s, m) => s + m.y, 0) / group.length;
      const fourth = nodes
        .filter((n) => n.tier !== 'GIAO_LO' && !usedInJunction.has(n.code) && !group.some((g) => g.code === n.code))
        .map((n) => ({ n, d: Math.hypot(n.x - cx0, n.y - cy0) }))
        .filter((x) => x.d >= 360 && x.d <= 1180)
        .sort((u, v) => u.d - v.d)[0];
      if (fourth && createdJunctions === 0) {
        group.push(fourth.n);
      }

      const jx = Math.round(Math.max(padBoundX + 80, Math.min(W - padBoundX - 80, group.reduce((s, m) => s + m.x, 0) / group.length)));
      const jy = Math.round(Math.max(padBoundY + 80, Math.min(H - padBoundY - 80, group.reduce((s, m) => s + m.y, 0) / group.length)));

      // Đảm bảo điểm Ngã 3 / Ngã 4 nằm thoáng, không đè lên bất kỳ thành trì hay địa điểm nào (>= 255px)
      const tooClose = nodes.some((n) => Math.hypot(n.x - jx, n.y - jy) < 255);
      if (tooClose) continue;

      const jTier = CITY_TIER_RULES.GIAO_LO;
      const isFourWay = group.length >= 4;
      const jCode = `GIAO_LO_${createdJunctions + 1}`;
      const jName = isFourWay ? tr('ce.j.4', 'Key Crossroads') : (junctionNames[createdJunctions + 1] || tr('ce.j.3n', 'Fork', { n: createdJunctions + 1 }));
      const jNode = {
        code: jCode,
        name: jName,
        short: isFourWay ? tr('ce.j.4s', 'Crossroads') : tr('ce.j.3s', 'Fork'),
        tier: 'GIAO_LO',
        trait: 'KY_MA',
        terrain: 'DONG_BANG',
        regionCode: 'NEUTRAL',
        originRegionCode: 'NEUTRAL',
        isDbCity: false,
        isJunctionHub: true,
        ownerId: null,
        x: jx,
        y: jy,
        troops: jTier.defaultTroops,
        cap: Infinity,
        baseRegen: jTier.regenPerSec,
        wallHp: jTier.wallMaxHp,
        wallMaxHp: jTier.wallMaxHp,
        wallRegenPerSec: jTier.wallRegenPerSec,
        grainStore: jTier.grainLoot,
        radius: jTier.radius,
        huntBuff: null,
        flash: 0,
        pulse: Math.random() * 6,
      };

      // Gỡ các cạnh chéo trực tiếp giữa các thành trong cụm -> định tuyến gọn qua đúng nút Ngã 3 / Ngã 4!
      for (let gi = 0; gi < group.length; gi += 1) {
        for (let gj = gi + 1; gj < group.length; gj += 1) {
          removeEdge(group[gi].code, group[gj].code);
        }
      }
      nodes.push(jNode);
      byCode[jCode] = jNode;
      adjacency.set(jCode, new Set());
      for (const m of group) {
        addEdge(jCode, m.code);
        usedInJunction.add(m.code);
      }
      createdJunctions += 1;
    }

    // 7d. KIỂM ĐỊNH LIÊN THÔNG 100% SAU KHI DỰNG NGÃ BA / NGÃ TƯ:
    // Đảm bảo TUYỆT ĐỐI KHÔNG CÓ BẤT KỲ THÀNH NÀO bị cô lập (0 đường) hay tách thành đảo riêng biệt!
    const getComponents = () => {
      const visited = new Set();
      const comps = [];
      for (const n of nodes) {
        if (visited.has(n.code)) continue;
        const comp = [];
        const q = [n.code];
        visited.add(n.code);
        while (q.length) {
          const u = q.shift();
          comp.push(u);
          for (const v of adjacency.get(u) || []) {
            if (!visited.has(v) && byCode[v]) {
              visited.add(v);
              q.push(v);
            }
          }
        }
        comps.push(comp);
      }
      return comps;
    };
    let comps = getComponents();
    let repairGuard = 0;
    while (comps.length > 1 && ++repairGuard < 40) {
      comps.sort((a, b) => b.length - a.length);
      const mainSet = new Set(comps[0]);
      const isolatedComp = comps[1];
      let bestA = null;
      let bestB = null;
      let bestD = Infinity;
      for (const uCode of isolatedComp) {
        const nu = byCode[uCode];
        if (!nu) continue;
        for (const vCode of mainSet) {
          const nv = byCode[vCode];
          if (!nv) continue;
          const d = Math.hypot(nu.x - nv.x, nu.y - nv.y);
          if (d < bestD) { bestD = d; bestA = uCode; bestB = vCode; }
        }
      }
      if (!bestA || !bestB) break;
      addEdge(bestA, bestB);
      comps = getComponents();
    }
  }

  // 7e. CÂN BẰNG QUÂN LỰC KHỞI ĐẦU CÔNG BẰNG (Fair-Start Equalizer):
  // Nếu 1 phe / liên minh có ít thành hơn phe địch (VD: 1 vùng đấu Đế chế đã chiếm 3 vùng),
  // tự động phân bổ lại quân đồn trú khởi đầu để tổng binh lực mỗi bên/liên minh sát nhau (~88–100%),
  // tránh tình trạng bị ép 1 chiều ngay 30 giây đầu trận mà vẫn giữ đúng địa lý & số thành thật!
  const sideGroups = new Map();
  for (const f of selectedFactions) {
    const sk = f.teamId && f.teamId !== 'FFA' ? f.teamId : f.id;
    if (!sideGroups.has(sk)) sideGroups.set(sk, []);
    sideGroups.get(sk).push(f.id);
  }
  if (sideGroups.size >= 2) {
    const sideTotals = [];
    for (const [sk, fids] of sideGroups.entries()) {
      const fSet = new Set(fids);
      const sideNodes = nodes.filter((n) => n.isDbCity && fSet.has(n.ownerId));
      const totalTroops = sideNodes.reduce((s, n) => s + Number(n.troops || 0), 0);
      sideTotals.push({ sk, sideNodes, totalTroops });
    }
    const avgSideTroops = sideTotals.reduce((s, st) => s + st.totalTroops, 0) / sideTotals.length;
    const targetBaseline = Math.max(85, Math.round(avgSideTroops));
    for (const st of sideTotals) {
      if (!st.sideNodes.length || st.totalTroops <= 0) continue;
      const ratio = targetBaseline / st.totalTroops;
      // Chỉ cân chỉnh khi lệch > 14% (kéo phe yếu lên + giữ phe quá đông ở mức chiến thuật hợp lý!)
      if (ratio > 1.14 || ratio < 0.86) {
        const clampedScale = Math.max(0.76, Math.min(1.85, ratio));
        for (const n of st.sideNodes) {
          n.troops = Math.max(12, Math.round(n.troops * clampedScale));
        }
      }
    }
  }

  // 8. Tạo ĐƯỜNG HÀNH QUÂN UỐN LƯỢN THỰC TẾ (cong quanh núi/hồ, ngã 3-4-5, CHỈ vẽ Thủy Lộ biển khi chiến trường thực sự có biển!)
  const nodeMapForRoads = Object.fromEntries(nodes.map((n) => [n.code, n]));
  const roadObstacles = [
    ...MAP_MOUNTAINS.map((mr) => ({ ...projectGeo(mr.at[0], mr.at[1]), r: 170 })),
    ...MAP_LAKES.map((lk) => ({ ...projectGeo(lk.x, lk.y), r: Math.max(95, lk.rx * effScale * 0.9) })),
  ];
  const anyTrueSeaCity = nodes.some((n) => isTrueSeaCity(n));
  const edgeWaypoints = {};
  const edgeSeaFlags = {};
  for (let i = 0; i < edges.length; i += 1) {
    const [aCode, bCode] = edges[i];
    const na = nodeMapForRoads[aCode];
    const nb = nodeMapForRoads[bCode];
    if (!na || !nb) continue;
    const ek = aCode < bCode ? `${aCode}::${bCode}` : `${bCode}::${aCode}`;
    const seedVal = (aCode.charCodeAt(0) * 31 + bCode.charCodeAt(bCode.length - 1) * 17 + i * 13);
    const pts = buildCurvedRoadWaypoints(na, nb, roadObstacles, seedVal);
    edgeWaypoints[ek] = pts;
    // TUYỆT ĐỐI KHÔNG đánh dấu Thủy Lộ biển trên các chiến trường nội địa!
    if (anyTrueSeaCity) {
      let seaSamples = 0;
      for (let s = 1; s < pts.length - 1; s += 1) {
        const ag = unprojectToAtlas(pts[s].x, pts[s].y);
        if (isAtlasGeoPointInSea(ag.geoX, ag.svgY)) seaSamples += 1;
      }
      edgeSeaFlags[ek] = seaSamples >= 1 || (isTrueSeaCity(na) && isTrueSeaCity(nb));
    } else {
      edgeSeaFlags[ek] = false;
    }
  }
  const junctions = detectRoadJunctions(edges, edgeWaypoints, nodeMapForRoads);

  return { nodes, adjacency, edges, edgeWaypoints, edgeSeaFlags, junctions, geoProjection, territoryPolygons, theaterContext };
}

function maxSubRegionsSafe(n) {
  return Math.max(1, Number(n || 3));
}

export function computeFactionModifiers(faction, allNodes = []) {
  const owned = allNodes.filter((n) => n.ownerId === faction.id);
  const legacy = evaluateRegionLegacyBuffs(faction.militaryScore || 0);
  let globalRegenPct = 0;
  let marchSpeedPct = legacy.speedBonus;
  let attackBonus = legacy.attackBonus;
  let defenseBonus = legacy.defenseBonus;
  let flatRegenBonus = legacy.regenBonus;

  for (const node of owned) {
    const tier = CITY_TIER_RULES[node.tier];
    if (tier?.globalRegenPct) globalRegenPct += tier.globalRegenPct;
    if (tier?.globalAttackBonus) attackBonus += tier.globalAttackBonus;
    if (tier?.globalDefenseBonus) defenseBonus += tier.globalDefenseBonus;
    if (tier?.marchSpeedPct) marchSpeedPct += tier.marchSpeedPct;
    const trait = CONQUEST_NODE_TRAITS[node.trait];
    if (trait?.globalRegenPct && !tier?.globalRegenPct) globalRegenPct += trait.globalRegenPct;
    if (trait?.marchSpeedPct && !tier?.marchSpeedPct) marchSpeedPct += trait.marchSpeedPct * 0.4;
    if (trait?.attackBonus && !tier?.globalAttackBonus) attackBonus += trait.attackBonus * 0.35;
  }

  for (const buff of faction.huntedBuffs || []) {
    flatRegenBonus += Number(buff.regenBonus || 0);
    attackBonus += Number(buff.attackBonus || 0);
    defenseBonus += Number(buff.defenseBonus || 0);
    marchSpeedPct += Number(buff.speedBonus || 0);
  }

  if (Number(faction.speedBoostTimer || 0) > 0) {
    marchSpeedPct += CONQUEST_TACTICAL_ITEMS.THAN_TOC.speedBonus;
    attackBonus += CONQUEST_TACTICAL_ITEMS.THAN_TOC.attackBonus;
  }

  if (faction.campaignMods) {
    attackBonus += Number(faction.campaignMods.attackBonus || 0);
    defenseBonus += Number(faction.campaignMods.defenseBonus || 0);
    globalRegenPct += Number(faction.campaignMods.regenPct || 0);
    marchSpeedPct += Number(faction.campaignMods.marchSpeedPct || 0);
  }

  return {
    ownedCount: owned.length,
    bigCitiesCount: owned.filter((n) => n.tier === 'DO_THANH').length,
    depotsCount: owned.filter((n) => n.tier === 'KHO_LUONG').length,
    relaysCount: owned.filter((n) => n.tier === 'DICH_TRAM').length,
    navalDocksCount: owned.filter((n) => n.tier === 'BEN_THUY_QUAN').length,
    forgesCount: owned.filter((n) => n.tier === 'LO_REN').length,
    beaconsCount: owned.filter((n) => n.tier === 'DAI_PHONG_HOA').length,
    medicsCount: owned.filter((n) => n.tier === 'Y_XA').length,
    farmsCount: owned.filter((n) => n.tier === 'CANH_DONG').length,
    ranchesCount: owned.filter((n) => n.tier === 'TRAI_CHAN_NUOI').length,
    fisheriesCount: owned.filter((n) => n.tier === 'BAI_CA').length,
    huntingForestsCount: owned.filter((n) => n.tier === 'RUNG_SAN').length,
    scoutRangeBonus: owned.some((n) => n.tier === 'DAI_PHONG_HOA') ? 190 : 0,
    boatSpeedBonus: (owned.some((n) => n.tier === 'BEN_THUY_QUAN') ? 0.35 : 0) + (owned.some((n) => n.tier === 'BAI_CA') ? 0.15 : 0),
    ambushDamageBonus: owned.some((n) => n.tier === 'RUNG_SAN') ? 0.15 : 0,
    buildDiscountPct: owned.some((n) => n.tier === 'RUNG_SAN') ? 0.2 : 0,
    woundedRecoveryBonus: owned.some((n) => n.tier === 'Y_XA') ? 0.18 : 0,
    generalHealMult: owned.some((n) => n.tier === 'Y_XA') ? 2.0 : 1.0,
    legacy,
    globalRegenPct: Math.min(1.4, globalRegenPct),
    marchSpeedPct: Math.min(1.35, marchSpeedPct),
    attackBonus: Math.min(0.85, attackBonus),
    defenseBonus: Math.min(0.55, defenseBonus),
    flatRegenBonus: Math.min(2.6, flatRegenBonus),
  };
}

export function computeNodeRegenPerSec(node, faction, allNodes = [], adjacency = null, precomputedMods = null) {
  if (!node.ownerId) return 0;
  if (node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) {
    return node.troops < CONQUEST_CONSTANTS.BANDIT_MAX_TROOPS ? (CITY_TIER_RULES.TRAI_SON_TAC.banditRegenPerSec || 0.35) : 0;
  }
  if (!faction) return 0;

  const tier = CITY_TIER_RULES[node.tier];
  const mods = precomputedMods || computeFactionModifiers(faction, allNodes);
  const stationed = (faction.generals || []).filter((g) => g.stationedCode === node.code && g.status === 'SAN_SANG');
  let generalRegen = 0;
  for (const g of stationed) generalRegen += Number(GENERAL_GARRISON_BUFFS[g.role]?.regenPerSec || 0);
  const heroStationedAura = evaluateStationedHeroAura(stationed);

  let neighborBonusPct = 0;
  if (adjacency) {
    const neighbors = adjacency.get(node.code) || new Set();
    for (const g of faction.generals || []) {
      if (g.status === 'SAN_SANG' && g.stationedCode && neighbors.has(g.stationedCode)) {
        neighborBonusPct += Number(GENERAL_GARRISON_BUFFS[g.role]?.neighborRegenPct || 0);
      }
    }
  }
  const base = tier ? tier.regenPerSec : CONQUEST_CONSTANTS.BASE_REGEN_PER_SEC;
  const grainMult = faction.grain !== undefined ? evaluateGrainStatus(faction.grain).regenMult : 1.0;
  return Math.round((base + generalRegen + mods.flatRegenBonus) * (1 + mods.globalRegenPct + neighborBonusPct + heroStationedAura.localRegenBonusPct) * grainMult * 100) / 100;
}

export function computeNodeCap(node) {
  if (node?.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) return CONQUEST_CONSTANTS.BANDIT_MAX_TROOPS;
  return Infinity;
}

export function resolveConquestArrival({ targetNode, convoy, attackerFaction, defenderFaction, allNodes = [], isNight = false }) {
  const incoming = Math.max(1, Number(convoy.troops || 0));
  const isAlliedReinforce = targetNode.ownerId === convoy.ownerId
    || (attackerFaction && defenderFaction && areAlliedFactions(attackerFaction, defenderFaction));

  if (isAlliedReinforce) {
    const nextTroops = targetNode.troops + incoming;
    const logisticsReserve = ['KHO_LUONG', 'DICH_TRAM'].includes(targetNode.tier) ? Math.min(8, Math.floor(incoming * 0.1)) : 0;
    return {
      action: 'REINFORCE',
      alliedReinforce: targetNode.ownerId !== convoy.ownerId,
      captured: false,
      wallBroken: false,
      nextWallHp: targetNode.wallHp ?? targetNode.wallMaxHp ?? 0,
      wallDamageDealt: 0,
      nextOwnerId: targetNode.ownerId,
      nextTroops,
      nextUnits: mergeUnitMix(targetNode.units || createUnitMix(targetNode.troops || 0), convoy.units || createUnitMix(incoming)),
      reserveAdded: logisticsReserve,
      woundedAdded: 0,
      attackerLosses: 0,
      defenderLosses: 0,
      generalHit: null,
      attGeneralDmg: 0,
      defGeneralDmg: 0,
      evacuated: 0,
    };
  }

  const attMods = attackerFaction ? computeFactionModifiers(attackerFaction, allNodes) : { attackBonus: 0 };
  const defMods = defenderFaction ? computeFactionModifiers(defenderFaction, allNodes) : { defenseBonus: 0 };
  const trait = CONQUEST_NODE_TRAITS[targetNode.trait];
  const tier = CITY_TIER_RULES[targetNode.tier];
  const defStationed = defenderFaction
    ? (defenderFaction.generals || []).filter((g) => g.stationedCode === targetNode.code && g.status === 'SAN_SANG' && !g.marchingConvoyId && !g.recovering && (g.hp ?? 1) > 0)
    : [];
  const attGenProf = convoy.general?.role ? GENERAL_GARRISON_BUFFS[convoy.general.role] : null;

  let defGenBonus = 0;
  let wallDamageReduction = 0;
  let defEnemyAtkDebuff = 0;
  let woundedShare = CONQUEST_CONSTANTS.WOUNDED_RECOVERY_SHARE;
  let hasHauUng = false;
  for (const g of defStationed) {
    const gb = GENERAL_GARRISON_BUFFS[g.role];
    if (gb) {
      defGenBonus += gb.defenseBonus;
      wallDamageReduction += Number(gb.wallDamageReduction || 0);
      defEnemyAtkDebuff += Number(gb.enemyAttackDebuff || 0);
      woundedShare = Math.max(woundedShare, gb.woundedShare);
    }
    if (g.role === 'HAU_UNG') hasHauUng = true;
  }

  const attUnits = convoy.units || createUnitMix(incoming);
  const defUnits = targetNode.units || createUnitMix(targetNode.troops || 0);
  const attSkillEff = collectSkillEffects(convoy.generalSkills, convoy.unitSkills || attackerFaction?.unitSkills);
  const defGenSkills = defStationed.flatMap((g) => g.skills || []);
  const defSkillEff = collectSkillEffects(defGenSkills, defenderFaction?.unitSkills);
  const { counterMult, wallDamageMult } = computeCompositionCounterMult(attUnits, defUnits, {
    attackerUnitSkills: convoy.unitSkills || attackerFaction?.unitSkills,
    defenderUnitSkills: defenderFaction?.unitSkills,
    isDefenderInCity: true,
  });
  const heroMatch = evaluateHeroMatchup({
    attGeneral: convoy.general || null,
    defGenerals: defStationed,
    attUnits,
    defUnits,
    attTroops: incoming,
    defTroops: Number(targetNode.troops || 0),
    targetWallHp: Number(targetNode.wallHp || 0),
    attGrainRatio: attackerFaction && attackerFaction.grain !== undefined ? Math.min(1, Number(attackerFaction.grain) / 2000) : 0.65,
    isNight: Boolean(isNight),
    isMidRoad: false,
    isSiege: true,
  });
  const fireTriggered = (attSkillEff.hasFireArrows && Number(attUnits.ARCHER || 0) > 0) || heroMatch.fireTriggeredByHero;
  woundedShare = Math.min(0.72, woundedShare + defSkillEff.casualtyReductionPct + heroMatch.defWoundedBonus);

  const attWallSiegeBonus = Number(attGenProf?.siegeWallBonus || 0) + attSkillEff.wallDamagePct + heroMatch.attWallBonus;
  const attPenetration = Number(attGenProf?.enemyDefenseDebuff || 0) + heroMatch.attPenetration;
  wallDamageReduction += heroMatch.defWallReduction;
  const terrainInfo = getTerrainTacticalInfo(targetNode.terrain);
  const attGrainMult = (attackerFaction && attackerFaction.grain !== undefined ? evaluateGrainStatus(attackerFaction.grain).attackMult : 1.0) * Number(convoy.grainMoraleMult ?? 1);
  const defGrainMult = defenderFaction && defenderFaction.grain !== undefined ? evaluateGrainStatus(defenderFaction.grain).attackMult : 1.0;
  const attackMult = Math.max(0.45, (1 + Number(attMods.attackBonus || 0) + Number(convoy.attackBonus || 0) + attSkillEff.attackPct + Number(terrainInfo.attackBonus || 0)) * attGrainMult * counterMult * heroMatch.attMult * (1 - Math.min(0.36, defEnemyAtkDebuff)));
  const defenseMult = Math.max(0.65, (1 + Number(defMods.defenseBonus || 0) + Number(trait?.defenseBonus || 0) + Number(tier?.defenseBonus || 0) + Number(terrainInfo.defenseBonus || 0) + defGenBonus + defSkillEff.garrisonDefensePct) * Math.max(0.82, defGrainMult) * heroMatch.defMult * (1 - Math.min(0.36, attPenetration)));
  const heroResultMeta = {
    heroCounterTag: heroMatch.tag,
    heroCounterStatus: heroMatch.status,
    antiFireTriggered: heroMatch.antiFireTriggered,
  };

  const effAttack = incoming * attackMult;
  const curWallHp = Math.max(0, Number(targetNode.wallHp || 0));
  const maxWallHp = Math.max(1, Number(targetNode.wallMaxHp || tier?.wallMaxHp || 55));

  // TẦNG 1: PHÁ MÁU TƯỜNG THÀNH TRƯỚC! Chưa vỡ tường thì quân thủ bên trong được bảo vệ!
  let nextWallHp = curWallHp;
  let wallBroken = false;
  let wallDamageDealt = 0;
  let effAttackAfterWall = effAttack;

  if (curWallHp > 0) {
    const wallPower = effAttack * wallDamageMult * (1 + attWallSiegeBonus) * (1 - Math.min(0.55, wallDamageReduction));
    if (wallPower < curWallHp) {
      nextWallHp = Math.max(0, Math.round(curWallHp - wallPower));
      wallDamageDealt = Math.round(wallPower);
      const attGeneralDmg = attGenProf ? Math.max(14, Math.round(28 * (1 - (wallPower / Math.max(1, curWallHp)) * 0.35))) : 0;
      const defGenMit = Math.max(0.5, 1 - (heroMatch.defGeneralDmgReducePct || 0));
      const defGeneralDmg = defStationed.length ? Math.max(3, Math.round(wallDamageDealt * 0.12 * defGenMit)) : 0;
      return {
        action: 'WALL_HELD',
        captured: false,
        wallBroken: false,
        nextWallHp,
        wallDamageDealt,
        nextOwnerId: targetNode.ownerId,
        nextTroops: Math.round(targetNode.troops),
        nextUnits: normalizeUnitMix(defUnits, targetNode.troops),
        fireTriggered,
        ...heroResultMeta,
        reserveAdded: 0,
        woundedAdded: 0,
        attackerLosses: incoming,
        defenderLosses: 0,
        generalHit: null,
        attGeneralDmg,
        defGeneralDmg,
        evacuated: 0,
      };
    }
    // TƯỜNG VỠ! Phần lực công còn dư lao vào giao chiến trực diện với quân thủ!
    wallBroken = true;
    wallDamageDealt = Math.round(curWallHp);
    nextWallHp = 0;
    const leftoverRatio = Math.max(0.1, (wallPower - curWallHp) / Math.max(1, wallPower));
    effAttackAfterWall = effAttack * leftoverRatio;
  }

  // TẦNG 2: GIAO CHIẾN TRỰC DIỆN VỚI QUÂN THỦ TRONG THÀNH (KHI TƯỜNG ĐÃ VỠ!)
  const effDefense = Math.max(0, Number(targetNode.troops || 0)) * defenseMult;

  if (effAttackAfterWall > effDefense) {
    const baseRemaining = Math.max(1, Math.round((effAttackAfterWall - effDefense) / attackMult));
    const captureReinforceAdded = heroMatch.captureReinforcePct > 0
      ? Math.max(2, Math.round(incoming * heroMatch.captureReinforcePct))
      : 0;
    const remainingAttack = baseRemaining + captureReinforceAdded;
    const defenderLosses = Math.round(targetNode.troops);
    const attackerLosses = Math.max(0, incoming - baseRemaining);
    // Thành chiếm được bắt đầu ở trạng thái tường vỡ 15% rồi từ từ hồi phục lên maxWallHp!
    const capturedWallHp = Math.max(5, Math.round(maxWallHp * 0.15));
    const attGeneralDmg = attGenProf ? Math.max(10, Math.round(16 + (defenderLosses / Math.max(1, incoming)) * 22)) : 0;
    const defGenMit = Math.max(0.5, 1 - (heroMatch.defGeneralDmgReducePct || 0));
    const defGeneralDmg = defStationed.length ? Math.max(24, Math.round((52 + Math.min(40, effAttackAfterWall * 0.35)) * defGenMit)) : 0;
    return {
      action: 'CAPTURE',
      captured: true,
      wallBroken,
      nextWallHp: capturedWallHp,
      wallDamageDealt,
      nextOwnerId: convoy.ownerId,
      nextTroops: remainingAttack,
      captureReinforceAdded,
      nextUnits: normalizeUnitMix(attUnits, remainingAttack),
      fireTriggered,
      ...heroResultMeta,
      reserveAdded: 0,
      woundedAdded: Math.round(attackerLosses * Math.min(0.65, CONQUEST_CONSTANTS.WOUNDED_RECOVERY_SHARE + heroMatch.attWoundedBonus)),
      attackerLosses,
      defenderLosses,
      generalHit: defStationed[0]?.role || null,
      attGeneralDmg,
      defGeneralDmg,
      evacuated: hasHauUng ? Math.floor(defenderLosses * 0.4) : 0,
    };
  }

  const remainingDef = Math.max(0, Math.round((effDefense - effAttackAfterWall) / defenseMult));
  const defenderLosses = Math.max(0, Math.round(targetNode.troops) - remainingDef);
  const attGeneralDmg = attGenProf ? Math.max(26, Math.round(40 + Math.min(35, effDefense * 0.28))) : 0;
  const defGenMit = Math.max(0.5, 1 - (heroMatch.defGeneralDmgReducePct || 0));
  const defGeneralDmg = defStationed.length ? Math.max(6, Math.round((14 + (defenderLosses / Math.max(1, targetNode.troops || 1)) * 30) * defGenMit)) : 0;
  return {
    action: 'REPELLED',
    captured: false,
    wallBroken,
    nextWallHp,
    wallDamageDealt,
    nextOwnerId: targetNode.ownerId,
    nextTroops: remainingDef,
    nextUnits: normalizeUnitMix(defUnits, remainingDef),
    fireTriggered,
    ...heroResultMeta,
    reserveAdded: 0,
    woundedAdded: Math.round(defenderLosses * woundedShare),
    attackerLosses: incoming,
    defenderLosses,
    generalHit: null,
    attGeneralDmg,
    defGeneralDmg,
    evacuated: 0,
  };
}

export function chooseAiConquestMove(faction, allNodes, adjacency, activeConvoys = [], blockedEdges = new Set(), factionById = null) {
  const aiTier = evaluateAiExperience(faction.aiExp || 0);
  const owned = allNodes.filter((n) => n.ownerId === faction.id && n.troops >= 18);
  if (!owned.length) return null;

  const byCode = new Map(allNodes.map((n) => [n.code, n]));
  const edgeKey = (a, b) => [a, b].sort().join('::');
  const isAllyOwner = (ownerId) => {
    if (!ownerId) return false;
    if (ownerId === faction.id) return true;
    return Boolean(factionById && areAlliedFactions(faction, factionById[ownerId]));
  };

  for (const threat of activeConvoys) {
    if (isAllyOwner(threat.ownerId)) continue;
    const dst = byCode.get(threat.toCode);
    const src = byCode.get(threat.fromCode);
    if (dst && src && dst.ownerId === faction.id && !blockedEdges.has(edgeKey(dst.code, src.code)) && dst.troops >= threat.troops * 1.15 && Math.random() < 0.42 + aiTier.level * 0.1) {
      return { fromCode: dst.code, toCode: src.code, ratio: 0.6 };
    }
  }

  let bestMove = null;
  let bestScore = -999;

  for (const src of owned) {
    const neighbors = Array.from(adjacency.get(src.code) || []).map((c) => byCode.get(c)).filter(Boolean);
    const hasEnemyNeighbor = neighbors.some((n) => !isAllyOwner(n.ownerId));

    for (const dst of neighbors) {
      if (blockedEdges.has(edgeKey(src.code, dst.code))) continue;

      if (isAllyOwner(dst.ownerId)) {
        if (!hasEnemyNeighbor && src.troops >= 32) {
          const dstFront = Array.from(adjacency.get(dst.code) || []).some((c) => !isAllyOwner(byCode.get(c)?.ownerId));
          if (dstFront) {
            const allyBonus = dst.ownerId !== faction.id && dst.troops < 28 ? 14 : 0;
            const score = 22 + allyBonus + (src.troops - dst.troops) * 0.4 + aiTier.level * 4;
            if (score > bestScore) { bestScore = score; bestMove = { fromCode: src.code, toCode: dst.code, ratio: 0.6 }; }
          }
        }
        continue;
      }

      const sendRatio = src.troops > (dst.troops + (dst.wallHp || 0) * 0.65) * 1.6 ? 0.6 : 0.8;
      const troopsToSend = Math.floor(src.troops * sendRatio);
      const effectiveTarget = dst.troops + (dst.wallHp || 0) * 0.65;
      if (troopsToSend <= effectiveTarget * (dst.ownerId && dst.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? 1.08 : 0.95)) continue;

      let score = (troopsToSend - effectiveTarget) * 1.05;
      const lowGrainBonus = Number(faction.grain ?? 185) < 110 ? 32 : 0;
      if (dst.tier === 'KHO_LUONG') score += 34 + lowGrainBonus;
      if (dst.tier === 'CANH_DONG' || dst.tier === 'BAI_CA' || dst.tier === 'TRAI_CHAN_NUOI' || dst.tier === 'RUNG_SAN') score += 30 + lowGrainBonus;
      if (dst.tier === 'DICH_TRAM') score += 26;
      if (dst.tier === 'TRAI_SON_TAC') score += 28;
      if (dst.tier === 'DO_THANH') score += 36;
      if (dst.tier === 'QUAN_AI_BIEN') score += 24;
      if (dst.huntBuff) score += 42 + aiTier.level * 5;
      if (score > bestScore) { bestScore = score; bestMove = { fromCode: src.code, toCode: dst.code, ratio: sendRatio }; }
    }
  }
  return bestMove;
}

// ============================================================================
// HỆ THỐNG LỊCH 4 MÙA (NĂM 1, 2, 3...), 8 THỜI TIẾT ĐA DẠNG, SÔNG ĐỔI DÒNG & BIỂN ĐẢO THỦY CHIẾN!
// ============================================================================

export const BATTLE_CALENDAR_CONSTANTS = Object.freeze({
  SECONDS_PER_DAY: 60, // 1 ngày đêm (00:00 → 24:00) = 60 giây thật (30s ngày + 30s hoàng hôn/đêm/bình minh — dịu mắt, không chớp tắt!)
  DAYS_PER_SEASON: 3, // 1 Mùa (Xuân/Hạ/Thu/Đông) = 3 ngày chiến dịch = 180 giây (3 phút)
  SEASONS_PER_YEAR: 4,
  MONTHS_PER_SEASON: 3,
  DAYS_PER_MONTH: 1,
  DAYS_PER_YEAR: 12, // 4 Mùa × 3 Ngày = 12 ngày chiến dịch / 1 Năm (12 phút)
  SECONDS_PER_SEASON: 180, // Đồng bộ tuyệt đối: 3 ngày × 60s = 180s
  DAYS_PER_SECOND: 1 / 60, // Đúng chuẩn 1 ngày = 60 giây — đồng bộ 100% giữa Đồng Hồ Giờ, Lịch Ngày/Mùa, Hành Quân & Lương Thực!
  START_HOUR_OF_DAY: 8, // Bắt đầu trận lúc 08:00 Sáng Ngày 1
  PX_PER_LI: 10, // 10 px bản đồ = 1 dặm hành quân
});

// Quy đổi hiển thị trực quan đồng bộ 100% với chu kỳ 1 Ngày = 60 giây (KHÔNG ảnh hưởng tốc độ chạy thật của quân)
export function secondsToBattleDays(sec = 0) {
  const s = Number(sec || 0);
  if (s <= 0) return 0;
  const days = s * BATTLE_CALENDAR_CONSTANTS.DAYS_PER_SECOND;
  return days >= 1 ? Math.round(days * 10) / 10 : Math.max(0.1, Math.round(days * 10) / 10);
}

export function pxToBattleLi(px = 0) {
  const d = Number(px || 0);
  if (d <= 0) return 0;
  return Math.max(1, Math.round(d / BATTLE_CALENDAR_CONSTANTS.PX_PER_LI));
}

export function pxPerSecToLiPerDay(pxPerSec = 0) {
  const v = Number(pxPerSec || 0);
  if (v <= 0) return 0;
  return Math.round((v / BATTLE_CALENDAR_CONSTANTS.PX_PER_LI / BATTLE_CALENDAR_CONSTANTS.DAYS_PER_SECOND) * 10) / 10;
}

export function grainPerSecToPerDay(ratePerSec = 0) {
  const r = Number(ratePerSec || 0);
  const perDay = r / BATTLE_CALENDAR_CONSTANTS.DAYS_PER_SECOND;
  return Math.abs(perDay) >= 10
    ? Math.round(perDay * 10) / 10
    : Math.round(perDay * 100) / 100;
}

export const BATTLE_SEASONS = Object.freeze([
  {
    idx: 0,
    code: 'XUAN',
    get name() { return tr('ce.s.sp', "Spring"); },
    get short() { return tr('ce.s.sps', "Spr"); },
    icon: '🌸',
    color: '#ffb7d5',
    regenMult: 1.15,
    attackMult: 1.0,
    defenseMult: 1.0,
    marchSpeedMult: 1.04,
    get summary() { return tr('ce.s.spu', "Season of growth: +15% regen, +4% march speed, frequent Drizzle & Fog."); },
    weatherPool: ['QUANG_DANG', 'MUA_PHUN', 'SUONG_MU', 'NUOC_RONG'],
  },
  {
    idx: 1,
    code: 'HA',
    get name() { return tr('ce.s.su', "Summer"); },
    get short() { return tr('ce.s.sus', "Sum"); },
    icon: '☀️',
    color: '#ffcf66',
    regenMult: 1.02,
    attackMult: 1.12,
    defenseMult: 0.96,
    marchSpeedMult: 1.0,
    get summary() { return tr('ce.s.suu', "Blazing summer & floods: +12% ATK, frequent High Flood & East Wind!"); },
    weatherPool: ['QUANG_DANG', 'NUOC_LEN', 'GIO_DONG', 'MUA_PHUN', 'BAO_CAT'],
  },
  {
    idx: 2,
    code: 'THU',
    get name() { return tr('ce.s.au', "Autumn"); },
    short: 'Thu',
    icon: '🍂',
    color: '#f2a452',
    regenMult: 1.12,
    attackMult: 1.05,
    defenseMult: 1.0,
    marchSpeedMult: 1.12,
    get summary() { return tr('ce.s.auu', "Crisp harvest: +12% march speed, +12% regen, frequent East Wind & Sandstorm!"); },
    weatherPool: ['QUANG_DANG', 'GIO_DONG', 'NUOC_RONG', 'BAO_CAT', 'SUONG_MU'],
  },
  {
    idx: 3,
    code: 'DONG',
    get name() { return tr('ce.s.wi', "Winter"); },
    get short() { return tr('ce.s.wis', "Win"); },
    icon: '❄️',
    color: '#a8dcff',
    regenMult: 0.84,
    attackMult: 0.96,
    defenseMult: 1.12,
    marchSpeedMult: 0.9,
    get summary() { return tr('ce.s.wiu', "Bitter cold: +12% DEF, -16% regen, -10% march speed, frequent Blizzard & Fog!"); },
    weatherPool: ['BAO_TUYET', 'SUONG_MU', 'NUOC_RONG', 'QUANG_DANG'],
  },
]);

export function computeBattleCalendar(elapsedSeconds = 0) {
  const sec = Math.max(0, Number(elapsedSeconds || 0));
  // Đồng bộ tuyệt đối với Đồng Hồ Ngày/Đêm (bắt đầu lúc 08:00 Sáng Ngày 1; cứ bước qua 00:00 thì nhảy đúng +1 Ngày!)
  const startSecOffset = (BATTLE_CALENDAR_CONSTANTS.START_HOUR_OF_DAY / 24) * BATTLE_CALENDAR_CONSTANTS.SECONDS_PER_DAY;
  const effectiveSec = sec + startSecOffset;
  const totalDays = Math.floor(effectiveSec / BATTLE_CALENDAR_CONSTANTS.SECONDS_PER_DAY);
  const totalSeasons = Math.floor(totalDays / BATTLE_CALENDAR_CONSTANTS.DAYS_PER_SEASON);
  const year = Math.floor(totalSeasons / BATTLE_CALENDAR_CONSTANTS.SEASONS_PER_YEAR) + 1;
  const seasonIdx = totalSeasons % BATTLE_CALENDAR_CONSTANTS.SEASONS_PER_YEAR;
  const season = BATTLE_SEASONS[seasonIdx];
  const dayInSeason = totalDays % BATTLE_CALENDAR_CONSTANTS.DAYS_PER_SEASON; // 0..2
  const monthInSeason = dayInSeason + 1; // 1..3
  const monthOfYear = seasonIdx * 3 + monthInSeason; // 1..12
  const dayOfYear = totalDays % BATTLE_CALENDAR_CONSTANTS.DAYS_PER_YEAR + 1;
  const dayInMonth = dayInSeason + 1; // Ngày 1..3 của Mùa
  const seasonEndSec = (totalSeasons + 1) * BATTLE_CALENDAR_CONSTANTS.SECONDS_PER_SEASON;
  const seasonSecondsLeft = Math.max(1, Math.ceil(seasonEndSec - effectiveSec));
  const seasonDaysLeft = Math.max(1, BATTLE_CALENDAR_CONSTANTS.DAYS_PER_SEASON - dayInSeason);
  return {
    year,
    seasonIdx,
    season,
    monthInSeason,
    monthOfYear,
    dayInMonth,
    dayOfYear,
    totalDays: totalDays + 1,
    seasonSecondsLeft,
    seasonDaysLeft,
    label: tr('ce.calLbl', 'Year {y}', { y: year, i: season.icon, s: season.short, m: monthOfYear }),
    shortLabel: `N${year}·${season.icon}${season.short} N${dayInMonth}/T${monthOfYear}`,
  };
}

// 8 Loại Thời Tiết Đa Dạng Tam Quốc (kết hợp thủy triều Nước Lớn / Nước Ròng, Sương Mù, Mưa Phùn, Bão Tuyết, Bão Cát, Gió Đông!)
export const CONQUEST_WEATHER_EVENTS = Object.freeze({
  QUANG_DANG: {
    code: 'QUANG_DANG',
    get name() { return tr('ce.w.clr', "Clear"); },
    icon: '☀️',
    color: '#ffe699',
    durationSec: 20,
    marchSpeedMult: 1.0,
    riverSpeedMult: 0.78,
    mountainSpeedMult: 0.85,
    regenMult: 1.0,
    scoutRadius: 275,
    cannonDmgMult: 1.0,
    riverWidthScale: 1.0,
    windX: 0,
    get summary() { return tr('ce.w.clrs', "Clear skies · Steady marching & scouting (river boats -22% speed)."); },
  },
  NUOC_LEN: {
    code: 'NUOC_LEN',
    get name() { return tr('ce.w.fld', "High Flood"); },
    icon: '🌊',
    color: '#5ed6ff',
    durationSec: 17,
    marchSpeedMult: 0.94,
    riverSpeedMult: 0.56,
    mountainSpeedMult: 0.84,
    regenMult: 0.95,
    scoutRadius: 245,
    cannonDmgMult: 0.9,
    riverWidthScale: 1.52, // Sông phình rộng to!
    windX: 0,
    get summary() { return tr('ce.w.flds', "Rising floodwaters: rivers +52% wider, -44% crossing speed — ambush hazard!"); },
  },
  NUOC_RONG: {
    code: 'NUOC_RONG',
    get name() { return tr('ce.w.low', "Low Tide · Shallow"); },
    icon: '🏖️',
    color: '#f2d085',
    durationSec: 16,
    marchSpeedMult: 1.02,
    riverSpeedMult: 1.06, // Sông cạn lộ bãi bồi -> vượt sông nhanh hơn!
    mountainSpeedMult: 0.86,
    regenMult: 1.0,
    scoutRadius: 285,
    cannonDmgMult: 1.0,
    riverWidthScale: 0.58, // Sông thu nhỏ cạn dòng!
    windX: 0,
    get summary() { return tr('ce.w.lows', "Receding tide exposes sandbars: rivers shrink to 58%, +6% crossing speed!"); },
  },
  MUA_PHUN: {
    code: 'MUA_PHUN',
    get name() { return tr('ce.w.rain', "Drizzle · Mud"); },
    icon: '🌧️',
    color: '#88c9f2',
    durationSec: 16,
    marchSpeedMult: 0.84,
    riverSpeedMult: 0.74,
    mountainSpeedMult: 0.74,
    regenMult: 1.04,
    scoutRadius: 220,
    cannonDmgMult: 0.82,
    riverWidthScale: 1.15,
    windX: -0.2,
    get summary() { return tr('ce.w.rains', "Muddy roads (-16% march speed), damp powder (-18% cannon damage)."); },
  },
  SUONG_MU: {
    code: 'SUONG_MU',
    get name() { return tr('ce.w.fog', "Dense Fog"); },
    icon: '🌫️',
    color: '#d4e2ed',
    durationSec: 16,
    marchSpeedMult: 0.92,
    riverSpeedMult: 0.72,
    mountainSpeedMult: 0.8,
    regenMult: 1.0,
    scoutRadius: 145, // Giảm mạnh tầm trinh sát!
    cannonDmgMult: 0.86,
    riverWidthScale: 1.0,
    windX: 0,
    get summary() { return tr('ce.w.fogs', "Thick fog cuts vision to 145px — paradise for Ambushes!"); },
  },
  BAO_TUYET: {
    code: 'BAO_TUYET',
    get name() { return tr('ce.w.snow', "Blizzard"); },
    icon: '❄️',
    color: '#c9ecff',
    durationSec: 16,
    marchSpeedMult: 0.72,
    riverSpeedMult: 0.86,
    mountainSpeedMult: 0.68,
    regenMult: 0.85,
    scoutRadius: 210,
    cannonDmgMult: 0.88,
    riverWidthScale: 0.92,
    windX: -0.6,
    get summary() { return tr('ce.w.snows', "Blizzard: -28% march speed, -32% mountain passes, -15% regen — favors defenders!"); },
  },
  BAO_CAT: {
    code: 'BAO_CAT',
    get name() { return tr('ce.w.sand', "Sandstorm"); },
    icon: '🏜️',
    color: '#f5c26b',
    durationSec: 15,
    marchSpeedMult: 0.84,
    riverSpeedMult: 0.76,
    mountainSpeedMult: 0.8,
    regenMult: 0.92,
    scoutRadius: 165,
    cannonDmgMult: 0.78,
    riverWidthScale: 0.88,
    windX: 1.0,
    get summary() { return tr('ce.w.sands', "Sandstorm cuts vision to 165px & -22% cannon damage — easy to hide ambushes!"); },
  },
  GIO_DONG: {
    code: 'GIO_DONG',
    get name() { return tr('ce.w.wind', 'East Wind · Fire Gale'); },
    icon: '🔥',
    color: '#9ef5c8',
    durationSec: 15,
    marchSpeedMult: 1.05,
    riverSpeedMult: 0.88,
    mountainSpeedMult: 0.86,
    regenMult: 1.04,
    scoutRadius: 285,
    cannonDmgMult: 1.2,
    riverWidthScale: 1.04,
    windX: 1.15,
    get summary() { return tr('ce.w.winds', 'East Wind!'); },
  },
  // Giữ alias tương thích cũ cho THUAN_PHONG nếu còn snapshot cũ
  THUAN_PHONG: {
    code: 'GIO_DONG',
    get name() { return tr('ce.w.wind', 'East Wind · Fire Gale'); },
    icon: '🔥',
    color: '#9ef5c8',
    durationSec: 15,
    marchSpeedMult: 1.05,
    riverSpeedMult: 0.88,
    mountainSpeedMult: 0.86,
    regenMult: 1.04,
    scoutRadius: 285,
    cannonDmgMult: 1.2,
    riverWidthScale: 1.04,
    windX: 1.15,
    get summary() { return tr('ce.w.winds', 'East Wind!'); },
  },
});

export function rollNextWeather(prevCode = 'QUANG_DANG', biomeId = '', seasonCode = 'XUAN', terrainContext = null) {
  const seasonObj = BATTLE_SEASONS.find((s) => s.code === seasonCode) || BATTLE_SEASONS[0];
  let basePool = [...(seasonObj.weatherPool || ['QUANG_DANG', 'NUOC_LEN', 'SUONG_MU'])];
  if (biomeId === 'GIANG_NAM' || biomeId === 'NAM_MAN') basePool.push('NUOC_LEN', 'MUA_PHUN', 'GIO_DONG');
  else if (biomeId === 'TAY_BAC' || biomeId === 'BAC_CUONG') basePool.push('BAO_TUYET', 'BAO_CAT');
  else if (biomeId === 'TAY_THUC') basePool.push('SUONG_MU', 'NUOC_LEN');

  // Lọc thời tiết thông minh theo ĐÚNG NGỮ CẢNH ĐỊA HÌNH của khung map đã cắt!
  if (terrainContext) {
    if (!terrainContext.hasWater) {
      basePool = basePool.filter((c) => c !== 'NUOC_LEN' && c !== 'NUOC_RONG');
    }
    if (!terrainContext.hasDesert) {
      basePool = basePool.filter((c) => c !== 'BAO_CAT');
    }
    if (!terrainContext.isColdNorth && seasonCode !== 'DONG') {
      basePool = basePool.filter((c) => c !== 'BAO_TUYET');
    }
    if (!basePool.length) basePool = ['QUANG_DANG', 'SUONG_MU', 'GIO_DONG'];
  }

  const candidates = basePool.filter((c) => c !== prevCode);
  const picked = candidates[Math.floor(Math.random() * candidates.length)] || 'QUANG_DANG';
  return CONQUEST_WEATHER_EVENTS[picked] || CONQUEST_WEATHER_EVENTS.QUANG_DANG;
}

// Hồ sơ địa lý Bờ Biển & Hải Đảo theo đúng bản đồ Tam Quốc thực tế!
export const COASTAL_REGION_PROFILES = Object.freeze({
  GIAO_CHAU: { coastal: true, islandHeavy: true, get seaName() { return tr('ce.sea.gc', "East Sea · Jiaozhi Bay"); }, seaRatio: 0.36 },
  LAM_AP: { coastal: true, islandHeavy: true, get seaName() { return tr('ce.sea.la', "South Sea · Linyi Isles"); }, seaRatio: 0.38 },
  DUONG_CHAU: { coastal: true, islandHeavy: true, get seaName() { return tr('ce.sea.dc', "East Sea · Jiangdong"); }, seaRatio: 0.34 },
  THANH_CHAU: { coastal: true, islandHeavy: true, get seaName() { return tr('ce.sea.tc', "Bohai Bay · Shandong"); }, seaRatio: 0.32 },
  TU_CHAU: { coastal: true, islandHeavy: false, get seaName() { return tr('ce.sea.xu', "Yellow Sea · Xuzhou Coast"); }, seaRatio: 0.24 },
  U_CHAU: { coastal: true, islandHeavy: false, get seaName() { return tr('ce.sea.uc', "Liaodong Bay"); }, seaRatio: 0.22 },
  KY_CHAU: { coastal: true, islandHeavy: false, get seaName() { return tr('ce.sea.kc', "Bohai Coast"); }, seaRatio: 0.2 },
});

export function resolveMaritimeProfile(regionCodes = []) {
  let coastal = false;
  let islandHeavy = false;
  let seaRatio = 0;
  let seaName = '';
  for (const code of regionCodes || []) {
    const p = COASTAL_REGION_PROFILES[code];
    if (!p) continue;
    coastal = true;
    if (p.islandHeavy) islandHeavy = true;
    if (p.seaRatio > seaRatio) {
      seaRatio = p.seaRatio;
      seaName = p.seaName;
    }
  }
  return { coastal, islandHeavy, seaRatio, seaName };
}

/**
 * Sinh địa hình CỐ ĐỊNH ĐỒNG BỘ 100% VỚI BẢN ĐỒ CHÍNH TAM QUỐC (Hoàng Hà, Trường Giang, Hán Thủy, Hoài Hà, Vị Thủy,
 * Động Đình Hồ, Bành Lễ Trạch, Sào Hồ, Tần Lĩnh, Thái Hành Sơn, Ba Thục quần sơn, Kỳ Sơn, Nam Lĩnh,
 * đa giác lãnh thổ từng châu & vùng trực thuộc, cộng Bờ Biển / Hải Đảo thủy chiến!).
 */
// === ĐỊA LÝ BẢN ĐỒ GỐC ĐẠI HÁN (/assets/han-imperial-atlas-v1.5.1.png: x=-10..110, svgY=-15..115) ===
export const ATLAS_MAP_BOUNDS = Object.freeze({
  minX: -10,
  minY: -15,
  width: 120,
  height: 130,
});

function pointInPoly2D(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// Đường bờ biển THẬT của bản đồ gốc han-imperial-atlas-v1.5.1.png (tọa độ SVG x=-10..110, svgY=-15..115):
// - Vịnh Bột Hải & Hoàng Hải (góc trên phải, chừa bán đảo Sơn Đông & bán đảo Liêu Đông/Triều Tiên!)
// - Biển Đông Hải (mép phải, chừa đảo Đài Loan!)
// - Biển Nam Hải (mép dưới-phải, chừa đảo Hải Nam!)
// => Tương Dương (x≈45, svgY≈55), Trường An, Lạc Dương, Thành Đô nằm 100% TRONG ĐẤT LIỀN!
const ATLAS_SEA_POLYGONS = Object.freeze([
  // Biển Đông & Biển Nam Hải (từ vịnh Bột Hải xuống tới Nam Hải)
  [
    [77, 13], [88, 12], [93, 21], [86, 28], [89, 34], [95, 39],
    [114, 34], [114, 118], [32, 118], [31, 102], [41, 95],
    [54, 93], [67, 86], [77, 74], [84, 58], [86, 44], [80, 34],
    [84, 28], [76, 22],
  ],
]);

// Các bán đảo & hòn đảo thật trên bản đồ gốc (đất liền nhô ra biển!)
const ATLAS_LAND_PENINSULAS_AND_ISLANDS = Object.freeze([
  // Bán đảo Sơn Đông (Thanh Châu)
  [[72, 23], [87, 25], [88, 33], [76, 35]],
  // Bán đảo Liêu Đông / Triều Tiên (U Châu / Cao Câu Ly)
  [[91, 6], [108, 6], [108, 36], [96, 36], [91, 22]],
  // Đảo Đài Loan (Đông Hải)
  [[88, 76], [96, 76], [95, 96], [87, 96]],
  // Đảo Hải Nam (Nam Hải)
  [[42, 98], [51, 98], [51, 109], [42, 109]],
]);

export function isAtlasGeoPointInSea(geoX, svgY) {
  if (!Number.isFinite(geoX) || !Number.isFinite(svgY)) return false;
  for (let i = 0; i < ATLAS_LAND_PENINSULAS_AND_ISLANDS.length; i += 1) {
    if (pointInPoly2D(geoX, svgY, ATLAS_LAND_PENINSULAS_AND_ISLANDS[i])) return false;
  }
  for (let i = 0; i < ATLAS_SEA_POLYGONS.length; i += 1) {
    if (pointInPoly2D(geoX, svgY, ATLAS_SEA_POLYGONS[i])) return true;
  }
  return false;
}

// Các vùng 100% NỘI ĐỊA trên bản đồ Tam Quốc — KHÔNG BAO GIỜ bị vẽ biển hay đặt thành ngoài đảo!
export const STRICT_INLAND_REGIONS = Object.freeze(new Set([
  'NAM_MAN', 'ICH_CHAU', 'KHUONG', 'TAY_VUC', 'LUONG_CHAU',
  'TU_LE', 'KINH_CHAU', 'DU_CHAU', 'DUYEN_CHAU', 'TINH_CHAU',
  'KY_CHAU', 'HUNG_NO', 'TIEN_TI', 'O_HOAN',
]));

/**
 * Xác định chính xác 1 thành có THẬT SỰ nằm ngoài biển / ven hải đảo theo địa lý DB hay không:
 * - Thành thuộc vùng nội địa (Tương Dương, Thành Đô, Lạc Dương, Nam Man, Khương...) có địa hình đất liền => LUÔN LÀ ĐẤT LIỀN!
 * - Chỉ thành có loaiDiaHinh === 'BIEN' HOẶC tọa độ DB gốc thật sự nằm trên biển của vùng duyên hải mới tính là thành biển/đảo!
 */
export function isTrueSeaCity(node) {
  if (!node) return false;
  if (node.terrain === 'BIEN') return true;
  const regCode = node.originRegionCode || node.regionCode;
  if (!regCode || STRICT_INLAND_REGIONS.has(regCode)) return false;
  const gx = Number(node.geoX);
  const gsy = Number.isFinite(Number(node.geoSvgY)) ? Number(node.geoSvgY) : (Number.isFinite(Number(node.geoY)) ? 100 - Number(node.geoY) : NaN);
  if (Number.isFinite(gx) && Number.isFinite(gsy)) {
    return isAtlasGeoPointInSea(gx, gsy);
  }
  return false;
}

/**
 * Phân loại 7 HỆ SINH THÁI ĐỊA HÌNH CHIẾN TRƯỜNG ĐẶC THÙ theo đúng các vùng đang giao chiến
 * (không còn mặc định 1 kiểu map giống nhau hay trận nào cũng có biển!):
 */
export function resolveTheaterTerrainArchetype(regionCodes = [], nodes = []) {
  const set = new Set(regionCodes || []);
  const has = (...codes) => codes.some((c) => set.has(c));
  const hasRealSeaCity = (nodes || []).some((n) => isTrueSeaCity(n));

  if (has('NAM_MAN')) {
    return {
      code: 'DAI_SON_NAM_MAN',
      get name() { return tr('ce.arc.nm', "Nanman Peaks & Jungle Swamps"); },
      icon: '⛰️🌿',
      giantMountains: true,
      hasSwamps: true,
      hasJungles: true,
      hasDunes: false,
      hasMeadows: false,
      get mountainNames() { return tr('ce.am.nm', 'Great Snow Mt.|Huanglian Ridge|Five Venom Peak|Panshe Pass').split('|'); },
    };
  }
  if (has('ICH_CHAU', 'TINH_CHAU')) {
    return {
      code: 'DAI_SON_HIEM_DIA',
      get name() { return tr('ce.arc.bt', "Treacherous Peaks · Shu / Taihang"); },
      icon: '🏔️',
      giantMountains: true,
      hasSwamps: false,
      hasJungles: has('ICH_CHAU'),
      hasDunes: false,
      hasMeadows: false,
      mountainNames: has('ICH_CHAU')
        ? tr('ce.am.shu', 'Bashu Peaks|Sword Gate|Daba Mt.|Wuding Ridge').split('|')
        : tr('ce.am.th', 'Taihang Mt.|Luliang Mt.|Hengshan Pass|Yanmen Pass').split('|'),
    };
  }
  if (has('TAY_VUC', 'LUONG_CHAU', 'KHUONG')) {
    return {
      code: 'SA_MAC_OC_DAO',
      get name() { return tr('ce.arc.sm', "Desert Dunes · Canyons & Oases"); },
      icon: '🏜️',
      giantMountains: has('KHUONG'),
      hasSwamps: false,
      hasJungles: false,
      hasDunes: true,
      hasMeadows: false,
      get mountainNames() { return tr('ce.am.sm', 'Qilian Snow Mt.|Kunlun Range|Blackstone Ridge').split('|'); },
    };
  }
  if (has('GIAO_CHAU', 'SON_VIET')) {
    return {
      code: 'RUNG_NHIET_DOI',
      get name() { return tr('ce.arc.rg', "Tropical Jungle · Karst & Swamps"); },
      icon: '🌴',
      giantMountains: false,
      hasSwamps: true,
      hasJungles: true,
      hasDunes: false,
      hasMeadows: false,
      get mountainNames() { return tr('ce.am.rg', 'Nanling Mt.|Five Ridges|Truong Son Pass').split('|'); },
    };
  }
  if (has('HUNG_NO', 'TIEN_TI', 'O_HOAN')) {
    return {
      code: 'THAO_NGUYEN_TUYET',
      get name() { return tr('ce.arc.tn', "Endless Steppe & Northern Snowfields"); },
      icon: '❄️🐎',
      giantMountains: false,
      hasSwamps: false,
      hasJungles: false,
      hasDunes: false,
      hasMeadows: true,
      get mountainNames() { return tr('ce.am.tn', 'Yin Mountains|Yan Snow Peaks|Langjuxu Mt.').split('|'); },
    };
  }
  if (hasRealSeaCity && has('LAM_AP', 'CAO_CAU_LY', 'THANH_CHAU', 'U_CHAU', 'DUONG_CHAU')) {
    return {
      code: 'HAI_VUC_QUAN_DAO',
      get name() { return tr('ce.arc.dh', "Coastal & Archipelago"); },
      icon: '⛵',
      giantMountains: false,
      hasSwamps: false,
      hasJungles: has('LAM_AP'),
      hasDunes: false,
      hasMeadows: false,
      get mountainNames() { return tr('ce.am.dh', 'Mt. Tai Ridge|Reef Isles').split('|'); },
    };
  }
  if (has('KINH_CHAU', 'DUONG_CHAU')) {
    return {
      code: 'GIANG_HA_DAM_HO',
      get name() { return tr('ce.arc.gh', "Rivers · Lakes & Floodplains"); },
      icon: '🌊🌾',
      giantMountains: false,
      hasSwamps: false,
      hasJungles: true,
      hasDunes: false,
      hasMeadows: true,
      get mountainNames() { return tr('ce.am.gh', 'Dabie Mt.|Mufu Mt.|Red Cliffs').split('|'); },
    };
  }
  return {
    code: 'TRUNG_NGUYEN_BINH_NGUYEN',
    get name() { return tr('ce.arc.db', "Central Plains & Rolling Hills"); },
    icon: '🌾',
    giantMountains: false,
    hasSwamps: false,
    hasJungles: false,
    hasDunes: false,
    hasMeadows: true,
    get mountainNames() { return tr('ce.am.db', 'Mt. Song|Qinling|Hangu Hills').split('|'); },
  };
}

/**
 * Uốn lại các tuyến quan đạo vòng qua Núi Khổng Lồ, Đầm Lầy & Hồ Nước vừa được sinh ra
 * => Đường hành quân thực sự vòng quanh chân núi cực to chứ không xuyên thẳng qua đỉnh núi!
 */
export function rerouteRoadsAroundObstacles(edgeWaypoints, edgeMeta = [], nodeByCode = {}, terrainFeatures = null) {
  if (!edgeWaypoints || !terrainFeatures) return;
  const obstacles = [
    ...(terrainFeatures.mountains || []).map((m) => ({ x: m.x, y: m.y, r: m.r * (m.tier === 'GIANT' ? 1.05 : 0.92) })),
    ...(terrainFeatures.lakes || []).map((l) => ({ x: l.x, y: l.y, r: Math.max(l.rx, l.ry) * 1.05 })),
    ...(terrainFeatures.swamps || []).map((s) => ({ x: s.x, y: s.y, r: Math.max(s.rx, s.ry) * 0.95 })),
  ];
  if (!obstacles.length) return;
  for (let i = 0; i < edgeMeta.length; i += 1) {
    const em = edgeMeta[i];
    const na = nodeByCode[em.a];
    const nb = nodeByCode[em.b];
    if (!na || !nb) continue;
    const seedVal = (em.a.charCodeAt(0) * 31 + em.b.charCodeAt(em.b.length - 1) * 17 + i * 13);
    edgeWaypoints[em.key] = buildCurvedRoadWaypoints(na, nb, obstacles, seedVal);
  }
}

export function buildIslandContour(cx, cy, radius = 110, seed = 1) {
  const pts = [];
  const count = 14;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const wobble = 0.84 + 0.24 * Math.sin(a * 3 + seed * 1.7) + 0.1 * Math.cos(a * 5 - seed);
    const rx = radius * wobble * 1.12;
    const ry = radius * wobble * 0.84;
    pts.push({
      x: Math.round(cx + Math.cos(a) * rx),
      y: Math.round(cy + Math.sin(a) * ry),
    });
  }
  return pts;
}

// === HỆ THỐNG ĐƯỜNG HÀNH QUÂN UỐN LƯỢN THỰC TẾ (CONG QUA NÚI/HỒ · NGÃ 3/4/5) & TÌM ĐƯỜNG XUYÊN THÀNH ĐỒNG MINH ===
export function buildCurvedRoadWaypoints(nodeA, nodeB, obstacles = [], seed = 1) {
  const dx = nodeB.x - nodeA.x;
  const dy = nodeB.y - nodeA.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;

  // Độ cong mềm mại tự nhiên né núi/hồ (gọn gàng, KHÔNG vòng vèo rối mắt!)
  let bend = ((seed % 2 === 0 ? 1 : -1) * Math.min(82, Math.max(28, dist * 0.065))) * (0.82 + ((seed % 4) * 0.06));
  const midX = (nodeA.x + nodeB.x) * 0.5;
  const midY = (nodeA.y + nodeB.y) * 0.5;
  let worstOb = null;
  let worstOverlap = 0;
  for (let i = 0; i < obstacles.length; i += 1) {
    const ob = obstacles[i];
    const obR = ob.r || 130;
    // Kiểm tra khoảng cách từ tâm chướng ngại vật tới đoạn thẳng nối A-B
    const tProj = Math.max(0.18, Math.min(0.82, ((ob.x - nodeA.x) * dx + (ob.y - nodeA.y) * dy) / (dist * dist)));
    const qx = nodeA.x + dx * tProj;
    const qy = nodeA.y + dy * tProj;
    const dLine = Math.hypot(ob.x - qx, ob.y - qy);
    const overlap = (obR + 75) - dLine;
    if (overlap > worstOverlap) {
      worstOverlap = overlap;
      worstOb = ob;
    }
  }
  if (worstOb) {
    const side = ((worstOb.x - midX) * px + (worstOb.y - midY) * py) >= 0 ? -1 : 1;
    const detour = Math.min(340, Math.max(Math.abs(bend), (worstOb.r || 150) + 85));
    bend = side * detour;
  }
  const sCurve = ((seed % 3) - 1) * Math.min(26, dist * 0.025);
  const c1x = nodeA.x + dx * 0.33 + px * (bend * 0.82 + sCurve);
  const c1y = nodeA.y + dy * 0.33 + py * (bend * 0.82 + sCurve);
  const c2x = nodeA.x + dx * 0.67 + px * (bend * 0.82 - sCurve);
  const c2y = nodeA.y + dy * 0.67 + py * (bend * 0.82 - sCurve);

  // Lấy mẫu 9 điểm mượt dọc đường cong Cubic Bézier
  const steps = 8;
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const mt = 1 - t;
    const x = mt * mt * mt * nodeA.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * nodeB.x;
    const y = mt * mt * mt * nodeA.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * nodeB.y;
    pts.push({ x: Math.round(x), y: Math.round(y) });
  }
  return pts;
}

export function polylineLength(pts = []) {
  let total = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  }
  return Math.max(1, total);
}

export function samplePolylineAt(pts = [], t = 0.5) {
  if (!pts.length) return { x: 0, y: 0, ux: 1, uy: 0, angle: 0 };
  if (pts.length === 1) return { x: pts[0].x, y: pts[0].y, ux: 1, uy: 0, angle: 0 };
  const clamped = Math.max(0, Math.min(1, t));
  const total = polylineLength(pts);
  const target = clamped * total;
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.max(0.001, Math.hypot(b.x - a.x, b.y - a.y));
    if (acc + segLen >= target || i === pts.length - 2) {
      const localT = Math.max(0, Math.min(1, (target - acc) / segLen));
      const ux = (b.x - a.x) / segLen;
      const uy = (b.y - a.y) / segLen;
      return {
        x: a.x + (b.x - a.x) * localT,
        y: a.y + (b.y - a.y) * localT,
        ux,
        uy,
        angle: Math.atan2(uy, ux),
      };
    }
    acc += segLen;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, y: last.y, ux: 1, uy: 0, angle: 0 };
}

export function findNearestPointOnPolyline(px, py, pts = []) {
  let best = { x: pts[0]?.x || 0, y: pts[0]?.y || 0, dist: Infinity, t: 0.5, angle: 0 };
  const total = polylineLength(pts);
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLen = Math.max(0.001, Math.hypot(dx, dy));
    const localT = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (segLen * segLen)));
    const qx = a.x + dx * localT;
    const qy = a.y + dy * localT;
    const d = Math.hypot(px - qx, py - qy);
    if (d < best.dist) {
      best = {
        x: qx,
        y: qy,
        dist: d,
        t: (acc + localT * segLen) / total,
        angle: Math.atan2(dy, dx),
      };
    }
    acc += segLen;
  }
  return best;
}

function segmentIntersect2D(a, b, c, d) {
  const denom = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / denom;
  const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / denom;
  if (t > 0.12 && t < 0.88 && u > 0.12 && u < 0.88) {
    return { x: Math.round(a.x + t * (b.x - a.x)), y: Math.round(a.y + t * (b.y - a.y)) };
  }
  return null;
}

export function detectRoadJunctions(edges = [], edgeWaypoints = {}, nodeByCode = {}) {
  const junctions = [];
  const degMap = new Map();
  for (const [a, b] of edges) {
    degMap.set(a, (degMap.get(a) || 0) + 1);
    degMap.set(b, (degMap.get(b) || 0) + 1);
  }
  // 1. Nút giao tại các thành/điểm có từ 3 tuyến đường trở lên (Ngã 3, Ngã 4, Ngã 5!)
  for (const [code, deg] of degMap.entries()) {
    if (deg >= 3 && nodeByCode[code]) {
      const n = nodeByCode[code];
      junctions.push({ x: n.x, y: n.y, degree: deg, kind: 'NODE_HUB', label: tr('ce.wayN', '{n}-Way', { n: Math.min(5, deg) }) });
    }
  }
  // 2. Giao lộ cắt nhau giữa 2 tuyến đường trên chiến trường (Ngã 4 ngoài đồng!)
  const keys = Object.keys(edgeWaypoints);
  for (let i = 0; i < keys.length; i += 1) {
    const p1 = edgeWaypoints[keys[i]];
    if (!p1 || p1.length < 2) continue;
    for (let j = i + 1; j < keys.length; j += 1) {
      const p2 = edgeWaypoints[keys[j]];
      if (!p2 || p2.length < 2) continue;
      // Bỏ qua nếu 2 cạnh chung đỉnh
      const [a1, b1] = keys[i].split('::');
      const [a2, b2] = keys[j].split('::');
      if (a1 === a2 || a1 === b2 || b1 === a2 || b1 === b2) continue;
      let hit = null;
      for (let s1 = 0; s1 < p1.length - 1 && !hit; s1 += 1) {
        for (let s2 = 0; s2 < p2.length - 1 && !hit; s2 += 1) {
          hit = segmentIntersect2D(p1[s1], p1[s1 + 1], p2[s2], p2[s2 + 1]);
        }
      }
      if (hit && !junctions.some((jn) => Math.hypot(jn.x - hit.x, jn.y - hit.y) < 160)) {
        junctions.push({ x: hit.x, y: hit.y, degree: 4, kind: 'CROSSROAD', label: tr('ce.wayN', '4-Way', { n: 4 }) });
      }
    }
  }
  return junctions;
}

/**
 * Tìm đường hành quân ngắn nhất DỌC THEO HỆ THỐNG QUAN ĐẠO qua nhiều thành phe mình / đồng minh!
 * - Nếu 2 thành nối trực tiếp -> trả về [fromCode, toCode].
 * - Nếu không nối trực tiếp -> dùng Dijkstra chỉ được đi xuyên qua các thành trung gian thuộc phe mình hoặc ĐỒNG MINH!
 * - Tuyệt đối KHÔNG cho đi đường thẳng cắt ngang bản đồ khi không có quan đạo nối liền!
 */
export function findAlliedRoadPath(fromCode, toCode, factionId, nodeByCode = {}, adjacency = new Map(), isAllyFn = null) {
  if (!fromCode || !toCode || fromCode === toCode) return null;
  const src = nodeByCode[fromCode];
  const dst = nodeByCode[toCode];
  if (!src || !dst) return null;
  if (adjacency.get(fromCode)?.has(toCode)) return [fromCode, toCode];

  const canPassThrough = (code) => {
    if (code === fromCode || code === toCode) return true;
    const node = nodeByCode[code];
    if (!node || !node.ownerId) return false;
    if (node.ownerId === factionId) return true;
    return typeof isAllyFn === 'function' ? Boolean(isAllyFn(node.ownerId, factionId)) : false;
  };

  const dist = new Map([[fromCode, 0]]);
  const prev = new Map();
  const visited = new Set();
  const inQueue = new Set([fromCode]);
  const queue = [fromCode];
  let guard = 0;

  while (queue.length && ++guard < 5000) {
    // Chọn node có dist nhỏ nhất theo O(V) thay vì queue.sort() O(V log V) mỗi vòng lặp
    let bestIdx = 0;
    let bestD = dist.get(queue[0]) ?? Infinity;
    for (let qi = 1; qi < queue.length; qi += 1) {
      const qd = dist.get(queue[qi]) ?? Infinity;
      if (qd < bestD) { bestD = qd; bestIdx = qi; }
    }
    const u = queue[bestIdx];
    queue[bestIdx] = queue[queue.length - 1];
    queue.pop();
    inQueue.delete(u);
    if (visited.has(u)) continue;
    visited.add(u);
    if (u === toCode) break;
    const nu = nodeByCode[u];
    if (!nu) continue;
    for (const v of adjacency.get(u) || []) {
      if (visited.has(v) || !canPassThrough(v)) continue;
      const nv = nodeByCode[v];
      if (!nv) continue;
      const edgeWeight = Math.max(1, Math.hypot(nv.x - nu.x, nv.y - nu.y) || 1);
      const alt = bestD + edgeWeight;
      if (alt < (dist.get(v) ?? Infinity)) {
        dist.set(v, alt);
        prev.set(v, u);
        if (!inQueue.has(v)) {
          inQueue.add(v);
          queue.push(v);
        }
      }
    }
  }

  if (!prev.has(toCode)) return null;
  const path = [];
  const seenPath = new Set();
  let cur = toCode;
  let pathGuard = 0;
  while (cur && ++pathGuard < 2000 && !seenPath.has(cur)) {
    seenPath.add(cur);
    path.unshift(cur);
    if (cur === fromCode) break;
    cur = prev.get(cur);
  }
  return path[0] === fromCode ? path : null;
}

/**
 * BFS 1 lượt duy nhất O(V+E) tìm toàn bộ thành đồng minh nối đường hợp lệ từ `fromCode` (dùng cho chế độ Vận lương).
 * Có chốt chặn an toàn tuyệt đối (guard < 5000) để không bao giờ treo trình duyệt.
 */
export function findReachableAlliedNodes(fromCode, factionId, nodeByCode = {}, adjacency = new Map(), isAllyFn = null) {
  const result = [];
  if (!fromCode || !nodeByCode[fromCode]) return result;
  const visited = new Set([fromCode]);
  const queue = [fromCode];
  let head = 0;
  let guard = 0;

  while (head < queue.length && ++guard < 5000) {
    const u = queue[head++];
    for (const v of adjacency.get(u) || []) {
      if (visited.has(v)) continue;
      const nv = nodeByCode[v];
      if (!nv || !nv.ownerId) continue;
      const isAlly = nv.ownerId === factionId || (typeof isAllyFn === 'function' && Boolean(isAllyFn(nv.ownerId, factionId)));
      if (!isAlly) continue;
      visited.add(v);
      result.push(v);
      queue.push(v);
    }
  }
  return result;
}

export function buildTacticalTerrainFeatures(
  W,
  H,
  biome,
  nodes = [],
  regionCodes = [],
  geoProjection = null,
  territoryPolygons = [],
  edgeWaypoints = null
) {
  const seed = String(biome?.id || 'TRUNG_NGUYEN').split('').reduce((s, ch) => s + ch.charCodeAt(0) * 19, 101);
  const allCodes = Array.from(new Set([
    ...(regionCodes || []),
    ...(territoryPolygons || []).map((t) => t.regionCode),
  ].filter(Boolean)));
  const maritime = resolveMaritimeProfile(allCodes);

  // 1. Sông thật chiếu từ bản đồ chính (MAP_RIVERS) — hoặc fallback sông chia cắt nếu chưa truyền geoProjection
  const rivers = [];
  if (geoProjection?.project) {
    for (let rIdx = 0; rIdx < MAP_RIVERS.length; rIdx += 1) {
      const mr = MAP_RIVERS[rIdx];
      const projected = mr.points.map(([rx, ry]) => geoProjection.project(rx, ry));
      // Kiểm tra xem đoạn sông có đi qua hoặc sát khung chiến trường hay không
      const inView = projected.some((p) => p.x >= -180 && p.x <= W + 180 && p.y >= -180 && p.y <= H + 180);
      if (!inView) continue;
      // Nội suy thêm điểm giữa để khúc sông uốn lượn mềm mại & đổi dòng chảy tự nhiên
      const basePoints = [];
      for (let i = 0; i < projected.length - 1; i += 1) {
        const a = projected[i];
        const b = projected[i + 1];
        basePoints.push({ x: Math.round(a.x), y: Math.round(a.y) });
        basePoints.push({ x: Math.round((a.x + b.x) * 0.5), y: Math.round((a.y + b.y) * 0.5) });
      }
      const last = projected[projected.length - 1];
      basePoints.push({ x: Math.round(last.x), y: Math.round(last.y) });

      const baseWidth = mr.name === tr('data.map.river.1', 'Yangtze River') ? 94 : mr.name === tr('data.map.river.0', 'Yellow River') ? 86 : 66;
      const rObj = {
        name: mr.name,
        baseWidth,
        seedPhase: rIdx * 1.3 + 0.4,
        amp: 46,
        basePoints,
        points: [],
      };
      rObj.points = computeShiftedRiverPoints(rObj, W, H, 0);
      rivers.push(rObj);
    }
  } else {
    const riverBaseX = W * (maritime.islandHeavy ? 0.44 : 0.48 + ((seed % 7) - 3) * 0.014);
    const amp = 145 + (seed % 4) * 24;
    const riverWidth = biome?.id === 'GIANG_NAM' || maritime.islandHeavy ? 96 : biome?.id === 'TAY_BAC' ? 70 : 82;
    const fallbackRiver = {
      baseX: Math.round(riverBaseX),
      amp,
      seedPhase: seed % 5,
      baseWidth: riverWidth,
      name: biome?.id === 'GIANG_NAM' ? tr('data.map.river.1', 'Yangtze River') : maritime.coastal ? tr('ce.estuary', 'Great River Estuary') : tr('ce.yrTrib', 'Yellow River Tributary'),
      points: [],
    };
    fallbackRiver.points = computeShiftedRiverPoints(fallbackRiver, W, H, 0);
    rivers.push(fallbackRiver);
  }
  const river = rivers[0] || null;

  // 2. Hồ lớn thật từ bản đồ chính (Động Đình Hồ, Bành Lễ Trạch, Sào Hồ) + Hồ lấy nước tự nhiên quanh chiến trường!
  const lakes = [];
  if (geoProjection?.project) {
    for (const lk of MAP_LAKES) {
      const p = geoProjection.project(lk.x, lk.y);
      const rx = Math.max(76, Math.round(lk.rx * geoProjection.scale * 0.92));
      const ry = Math.max(50, Math.round(lk.ry * geoProjection.scale * 0.92));
      if (p.x + rx < -40 || p.x - rx > W + 40 || p.y + ry < -40 || p.y - ry > H + 40) continue;
      lakes.push({ name: lk.name, x: Math.round(p.x), y: Math.round(p.y), rx, ry });
    }
  }
  // Bổ sung 1-2 Hồ Nước / Suối Nguồn (ốc đảo lấy nước hồi sức quân!) nếu bản đồ cắt chưa có hồ lớn
  if (lakes.length < 1 && nodes.length >= 2) {
    const lakeCandidates = [
      { x: Math.round(W * 0.34), y: Math.round(H * 0.72), rx: 112, ry: 72, name: biome?.code === 'THAO_NGUYEN' ? tr('ce.l.oasis', 'Clear Spring Oasis') : tr('ce.l.jade', 'Jade Water Lake') },
      { x: Math.round(W * 0.66), y: Math.round(H * 0.28), rx: 102, ry: 66, name: tr('ce.l.dragon', 'Azure Dragon Marsh') },
    ];
    for (const cand of lakeCandidates) {
      if (lakes.length >= 2) break;
      let lx = cand.x;
      let ly = cand.y;
      const inSea = geoProjection?.unproject && isAtlasGeoPointInSea(geoProjection.unproject(lx, ly).geoX, geoProjection.unproject(lx, ly).svgY);
      if (inSea) continue;
      const clashesNode = (nodes || []).some((n) => Math.hypot(n.x - lx, n.y - ly) < 230);
      if (!clashesNode) lakes.push({ ...cand, x: lx, y: ly });
    }
  }

  // 3. Vùng địa hình sinh thái từ bản đồ chính (Sa mạc, Sơn lâm, Bình nguyên, Gò đồi)
  const terrainPolys = [];
  if (geoProjection?.project) {
    for (const tz of MAP_TERRAIN_ZONES) {
      const pts = tz.points.map(([tx, ty]) => geoProjection.project(tx, ty));
      const inView = pts.some((p) => p.x >= -260 && p.x <= W + 260 && p.y >= -260 && p.y <= H + 260);
      if (!inView) continue;
      terrainPolys.push({ type: tz.type, name: tz.name, points: pts });
    }
  }

  const archetype = resolveTheaterTerrainArchetype(allCodes, nodes);

  // 4. Bờ Biển & Quần Đảo THẬT SỰ CHÍNH XÁC (TUYỆT ĐỐI KHÔNG đặt thành nội địa ra biển hay vẽ biển giả!):
  // - Khi có geoProjection: CHỈ bật biển nếu CÓ ÍT NHẤT 1 thành thật sự là thành biển/đảo (isTrueSeaCity === true)!
  // - Mọi trận giữa các vùng nội địa (Nam Man, Ích Châu, Tư Lệ, Kinh Châu, Khương, Tây Vực, Tịnh Châu...) => sea = null 100%!
  let sea = null;
  if (geoProjection?.unproject) {
    const islands = [];
    for (let idx = 0; idx < (nodes || []).length; idx += 1) {
      const n = nodes[idx];
      if (!n.isDbCity) continue;
      if (isTrueSeaCity(n)) {
        const gsy = Number.isFinite(Number(n.geoSvgY)) ? Number(n.geoSvgY) : (100 - Number(n.geoY || 50));
        const onAtlasSea = isAtlasGeoPointInSea(Number(n.geoX), gsy);
        const islR = (CITY_TIER_RULES[n.tier]?.radius || 64) + 78;
        islands.push({
          code: n.code,
          name: n.short || n.name,
          x: Math.round(n.x),
          y: Math.round(n.y),
          r: islR,
          isPeninsula: !onAtlasSea,
          contour: buildIslandContour(n.x, n.y, islR, idx + seed),
        });
      }
    }
    if (islands.length > 0) {
      sea = {
        name: maritime.seaName,
        islandHeavy: maritime.islandHeavy || islands.length >= 2,
        useAtlasSea: true,
        coastPoints: [],
        islands,
      };
    }
  } else if (maritime.coastal) {
    // Fallback cho unit test độc lập không truyền geoProjection
    const coastStartX = Math.round(W * (1 - maritime.seaRatio));
    const coastPoints = [];
    for (let i = 0; i <= 12; i += 1) {
      const t = i / 12;
      const y = -30 + t * (H + 60);
      const x = coastStartX + Math.sin(t * Math.PI * 2.4 + seed) * 95 - (t > 0.72 ? (t - 0.72) * 420 : 0);
      coastPoints.push({ x: Math.round(x), y: Math.round(y) });
    }
    const islands = [];
    for (let idx = 0; idx < (nodes || []).length; idx += 1) {
      const n = nodes[idx];
      const coastXAtY = coastStartX + Math.sin((n.y / H) * Math.PI * 2.4 + seed) * 95 - (n.y / H > 0.72 ? (n.y / H - 0.72) * 420 : 0);
      if (n.terrain === 'BIEN' || n.x >= coastXAtY - 40) {
        const islR = (CITY_TIER_RULES[n.tier]?.radius || 64) + 70;
        islands.push({ code: n.code, x: Math.round(n.x), y: Math.round(n.y), r: islR, contour: buildIslandContour(n.x, n.y, islR, idx + seed) });
      }
    }
    sea = { name: maritime.seaName, islandHeavy: maritime.islandHeavy, useAtlasSea: false, coastStartX, coastPoints, islands };
  }

  // 5. CÁC DÃY NÚI KHỔNG LỒ CHẮN ĐƯỜNG (tùy đặc thù địa hình từng vùng: Nam Man / Ba Thục / Tịnh Châu núi CỰC TO r=250-350px!)
  const mountains = [];
  if (geoProjection?.project) {
    const mPadGeo = 7.5;
    for (const mr of MAP_MOUNTAINS) {
      const mxGeo = Number(mr.at[0]);
      const mySvg = 100 - Number(mr.at[1]);
      if (
        mxGeo < geoProjection.minGX - mPadGeo
        || mxGeo > geoProjection.maxGX + mPadGeo
        || mySvg < geoProjection.minSY - mPadGeo
        || mySvg > geoProjection.maxSY + mPadGeo
      ) continue;
      const p = geoProjection.project(mxGeo, mr.at[1]);
      const isGiant = Boolean(archetype.giantMountains);
      const r = isGiant
        ? Math.max(245, Math.min(355, Math.round(255 * (mr.scale || 1))))
        : Math.max(135, Math.min(225, Math.round(145 * (mr.scale || 1))));
      // Tránh đặt núi đè trực tiếp lên tâm thành phố
      let mx = Math.round(Math.max(240, Math.min(W - 240, p.x)));
      let my = Math.round(Math.max(220, Math.min(H - 220, p.y)));
      for (let tries = 0; tries < 6; tries += 1) {
        const clash = (nodes || []).find((n) => Math.hypot(n.x - mx, n.y - my) < r + 115);
        if (!clash) break;
        const ang = Math.atan2(my - clash.y, mx - clash.x) || 0.7;
        mx = Math.round(Math.max(240, Math.min(W - 240, mx + Math.cos(ang) * 145)));
        my = Math.round(Math.max(220, Math.min(H - 220, my + Math.sin(ang) * 145)));
      }
      mountains.push({
        x: mx,
        y: my,
        r,
        tier: isGiant ? 'GIANT' : 'NORMAL',
        snowy: allCodes.some((c) => ['U_CHAU', 'KHUONG', 'TINH_CHAU', 'HUNG_NO', 'TIEN_TI', 'O_HOAN', 'NAM_MAN'].includes(c)),
        jungleSlopes: Boolean(archetype.hasJungles),
        name: mr.name,
      });
    }
  }

  // Với các vùng Đại Sơn (Nam Man / Ích Châu / Tịnh Châu / Khương), luôn đảm bảo có 2-3 ĐỈNH NÚI CỰC TO chắn ngang tuyến tiến quân!
  const desiredGiantCount = archetype.giantMountains ? 3 : (mountains.length === 0 ? (maritime.islandHeavy ? 2 : 3) : 0);
  if (desiredGiantCount > 0 && mountains.length < desiredGiantCount) {
    const spotPool = [
      { x: W * 0.48, y: H * 0.42 },
      { x: W * 0.34, y: H * 0.28 },
      { x: W * 0.65, y: H * 0.66 },
      { x: W * 0.52, y: H * 0.76 },
      { x: W * 0.28, y: H * 0.68 },
      { x: W * 0.70, y: H * 0.26 },
    ];
    for (let i = 0; i < spotPool.length && mountains.length < desiredGiantCount; i += 1) {
      const c = spotPool[(i + seed) % spotPool.length];
      const isGiant = Boolean(archetype.giantMountains);
      const r = isGiant ? 275 + ((i * 37) % 70) : 145 + ((i * 23) % 45);
      let mx = Math.round(c.x);
      let my = Math.round(c.y);
      let safe = false;
      for (let tries = 0; tries < 10; tries += 1) {
        const clashNode = (nodes || []).find((n) => Math.hypot(n.x - mx, n.y - my) < r + 135);
        const clashMtn = mountains.find((m) => Math.hypot(m.x - mx, m.y - my) < r + m.r + 120);
        if (!clashNode && !clashMtn) { safe = true; break; }
        const ref = clashNode || clashMtn;
        const ang = Math.atan2(my - ref.y, mx - ref.x) + tries * 0.45;
        mx = Math.round(Math.max(280, Math.min(W - 280, mx + Math.cos(ang) * 185)));
        my = Math.round(Math.max(250, Math.min(H - 250, my + Math.sin(ang) * 165)));
      }
      if (!safe && mountains.length > 0) continue;
      const mNames = archetype.mountainNames || [tr('ce.m.def1', 'Tiger Pass'), tr('data.map.mtn.0', 'Mt. Qi'), tr('data.map.pass.6.name', 'Sword Gate')];
      mountains.push({
        x: mx,
        y: my,
        r,
        tier: isGiant ? 'GIANT' : 'NORMAL',
        snowy: allCodes.some((cd) => ['NAM_MAN', 'KHUONG', 'TINH_CHAU', 'U_CHAU', 'HUNG_NO', 'TIEN_TI'].includes(cd)),
        jungleSlopes: Boolean(archetype.hasJungles),
        name: mNames[mountains.length % mNames.length],
      });
    }
  }

  // 5c. CÁC ĐỊA VẬT ĐẶC THÙ TỪNG VÙNG (Đầm Lầy Nam Man/Giao Châu, Rừng Rậm Nhiệt Đới, Cồn Cát Sa Mạc, Thảo Nguyên/Đồng Lúa!)
  const swamps = [];
  if (archetype.hasSwamps) {
    const swampCand = [
      { x: W * 0.40, y: H * 0.62, rx: 165, ry: 105, name: tr('ce.sw.1', 'Miasma Swamp') },
      { x: W * 0.62, y: H * 0.34, rx: 155, ry: 98, name: tr('ce.sw.2', 'Venom Bog') },
    ];
    for (const sc of swampCand) {
      const blocked = (nodes || []).some((n) => Math.hypot(n.x - sc.x, n.y - sc.y) < 230)
        || mountains.some((m) => Math.hypot(m.x - sc.x, m.y - sc.y) < m.r + 140);
      if (!blocked) swamps.push({ ...sc, x: Math.round(sc.x), y: Math.round(sc.y) });
    }
  }

  const jungles = [];
  if (archetype.hasJungles) {
    const jCand = [
      { x: W * 0.26, y: H * 0.44, r: 165, name: tr('ce.fo.1', 'Primeval Forest') },
      { x: W * 0.72, y: H * 0.56, r: 160, name: tr('ce.fo.2', 'Misty Woods') },
      { x: W * 0.50, y: H * 0.22, r: 150, name: tr('ce.fo.3', 'Ancient Bamboo') },
    ];
    for (const jc of jCand) {
      const blocked = (nodes || []).some((n) => Math.hypot(n.x - jc.x, n.y - jc.y) < 210);
      if (!blocked) jungles.push({ ...jc, x: Math.round(jc.x), y: Math.round(jc.y) });
    }
  }

  const dunes = [];
  if (archetype.hasDunes) {
    const dCand = [
      { x: W * 0.36, y: H * 0.32, rx: 240, ry: 120, name: tr('ce.du.1', 'Shifting Dunes') },
      { x: W * 0.64, y: H * 0.68, rx: 255, ry: 125, name: tr('ce.du.2', 'Gobi Sands') },
      { x: W * 0.50, y: H * 0.50, rx: 210, ry: 110, name: tr('ce.du.3', 'Windy Gorge') },
    ];
    for (const dc of dCand) {
      const blocked = (nodes || []).some((n) => Math.hypot(n.x - dc.x, n.y - dc.y) < 220);
      if (!blocked) dunes.push({ ...dc, x: Math.round(dc.x), y: Math.round(dc.y) });
    }
  }

  const meadows = [];
  if (archetype.hasMeadows) {
    const mdCand = [
      { x: W * 0.42, y: H * 0.36, rx: 250, ry: 135, isSteppe: archetype.code === 'THAO_NGUYEN_TUYET', name: archetype.code === 'THAO_NGUYEN_TUYET' ? tr('ce.md.1a', 'Cavalry Steppe') : tr('ce.md.1b', 'Golden Plains') },
      { x: W * 0.60, y: H * 0.64, rx: 240, ry: 130, isSteppe: archetype.code === 'THAO_NGUYEN_TUYET', name: archetype.code === 'THAO_NGUYEN_TUYET' ? tr('ce.md.2a', 'Pasturelands') : tr('ce.md.2b', 'Alluvial Plain') },
    ];
    for (const mc of mdCand) {
      const blocked = (nodes || []).some((n) => Math.hypot(n.x - mc.x, n.y - mc.y) < 200);
      if (!blocked) meadows.push({ ...mc, x: Math.round(mc.x), y: Math.round(mc.y) });
    }
  }

  // 5b. Bụi Rừng Mai Phục tự nhiên ven các khúc cua quan đạo (cấp điểm ẩn nấp +15% sát thương phục kích!)
  const ambushBushes = [];
  if (edgeWaypoints && typeof edgeWaypoints === 'object') {
    const entries = Object.entries(edgeWaypoints);
    for (let i = 0; i < entries.length && ambushBushes.length < 18; i += 1) {
      const [ek, pts] = entries[i];
      if (!pts || pts.length < 3) continue;
      for (const sampleT of [0.36, 0.64]) {
        if (ambushBushes.length >= 18) break;
        const sp = samplePolylineAt(pts, sampleT);
        const side = (i + (sampleT > 0.5 ? 1 : 0)) % 2 === 0 ? 1 : -1;
        const bx = Math.round(sp.x - sp.uy * 58 * side);
        const by = Math.round(sp.y + sp.ux * 58 * side);
        if (bx < 160 || bx > W - 160 || by < 160 || by > H - 160) continue;
        if (sea && geoProjection?.unproject) {
          const ag = geoProjection.unproject(bx, by);
          if (isAtlasGeoPointInSea(ag.geoX, ag.svgY)) continue;
        }
        const nearCity = (nodes || []).some((n) => Math.hypot(n.x - bx, n.y - by) < 175);
        const nearBush = ambushBushes.some((b) => Math.hypot(b.x - bx, b.y - by) < 210);
        if (!nearCity && !nearBush) {
          ambushBushes.push({ x: bx, y: by, r: 58, edgeKey: ek, roadT: sampleT });
        }
      }
    }
  }

  // 5d. CHIẾU CHÍNH XÁC CỬA ẢI LỊCH SỬ, GÒ ĐỒI, RỪNG CÂY & CỒN CÁT THỰC TẾ TỪ BẢN ĐỒ CHÍNH WEB (threeKingdomsMap.js)!
  const passes = [];
  const hills = [];
  const forestPatches = [];
  if (geoProjection?.project) {
    for (const ps of MAP_PASSES) {
      const p = geoProjection.project(ps.x, ps.y);
      if (p.x < 120 || p.x > W - 120 || p.y < 120 || p.y > H - 120) continue;
      const nearbyNode = (nodes || []).find((n) => Math.hypot(n.x - p.x, n.y - p.y) < 165);
      passes.push({
        name: ps.name,
        note: ps.note || '',
        x: Math.round(p.x),
        y: Math.round(p.y),
        hasNode: Boolean(nearbyNode),
      });
    }
    for (const hc of MAP_HILL_CLUSTERS) {
      const p = geoProjection.project(hc.x, hc.y);
      if (p.x < 100 || p.x > W - 100 || p.y < 100 || p.y > H - 100) continue;
      const clash = (nodes || []).some((n) => Math.hypot(n.x - p.x, n.y - p.y) < 155);
      if (!clash) {
        hills.push({
          x: Math.round(p.x),
          y: Math.round(p.y),
          rx: Math.max(125, Math.min(220, Math.round(geoProjection.scale * 3.1))),
          ry: Math.max(72, Math.min(130, Math.round(geoProjection.scale * 1.8))),
        });
      }
    }
    for (const fc of MAP_FOREST_CLUSTERS) {
      const p = geoProjection.project(fc.x, fc.y);
      if (p.x < 100 || p.x > W - 100 || p.y < 100 || p.y > H - 100) continue;
      const clash = (nodes || []).some((n) => Math.hypot(n.x - p.x, n.y - p.y) < 150);
      if (!clash) {
        forestPatches.push({
          x: Math.round(p.x),
          y: Math.round(p.y),
          r: Math.max(92, Math.min(168, Math.round(122 * (fc.scale || 1)))),
        });
      }
    }
    for (const dd of MAP_DESERT_DUNES) {
      const p = geoProjection.project(dd.x, dd.y);
      if (p.x < 120 || p.x > W - 120 || p.y < 120 || p.y > H - 120) continue;
      const clash = (nodes || []).some((n) => Math.hypot(n.x - p.x, n.y - p.y) < 180)
        || dunes.some((d) => Math.hypot(d.x - p.x, d.y - p.y) < 220);
      if (!clash) {
        dunes.push({ x: Math.round(p.x), y: Math.round(p.y), rx: 215, ry: 108, name: tr('ce.du.4', 'Western Dunes') });
      }
    }
  }

  // Tổng hợp tỷ trọng địa hình thực tế từ các thành DB của vùng đang giao chiến
  const terrainCounts = { DONG_BANG: 0, NUI: 0, SONG: 0, RUNG: 0, DOI: 0, SA_MAC: 0, BIEN: 0 };
  for (let i = 0; i < (nodes || []).length; i += 1) {
    const n = nodes[i];
    if (!n?.isDbCity) continue;
    const t = n.terrain || 'DONG_BANG';
    terrainCounts[t] = (terrainCounts[t] || 0) + 1;
  }
  let dominantTerrain = 'DONG_BANG';
  let bestCount = -1;
  for (const [tk, cnt] of Object.entries(terrainCounts)) {
    if (cnt > bestCount) {
      bestCount = cnt;
      dominantTerrain = tk;
    }
  }
  const regionTerrainProfile = {
    dominant: dominantTerrain,
    counts: terrainCounts,
    hasPasses: passes.length > 0,
    hasRivers: rivers.length > 0,
    hasMountains: mountains.length > 0,
  };

  return {
    archetype,
    regionTerrainProfile,
    river,
    rivers,
    lakes,
    sea,
    mountains,
    passes,
    hills,
    forestPatches,
    swamps,
    jungles,
    dunes,
    meadows,
    ambushBushes,
    terrainPolys,
    territoryPolygons: territoryPolygons || [],
    geoProjection: geoProjection || null,
    waterMask: null,
    maritime,
  };
}

/**
 * Tính tọa độ dòng sông theo pha Đổi Dòng Chảy (`shiftPhase`) — hỗ trợ cả sông thật từ bản đồ chính (`basePoints`) lẫn sông mặc định!
 */
export function computeShiftedRiverPoints(river, W = 3200, H = 1800, shiftPhase = 0) {
  if (Array.isArray(river?.basePoints) && river.basePoints.length >= 2) {
    const bp = river.basePoints;
    const amp = river.amp ?? 44;
    const seedPhase = river.seedPhase ?? 0;
    return bp.map((p, idx) => {
      const prev = bp[Math.max(0, idx - 1)];
      const next = bp[Math.min(bp.length - 1, idx + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      // Pháp tuyến vuông góc dòng sông để uốn lượn nhẹ khi sang Năm mới / mùa lũ
      const nx = -dy / len;
      const ny = dx / len;
      const t = idx / Math.max(1, bp.length - 1);
      const shift = shiftPhase === 0 ? 0 : Math.sin(t * Math.PI * 2.2 + seedPhase + shiftPhase) * amp;
      return { x: Math.round(p.x + nx * shift), y: Math.round(p.y + ny * shift) };
    });
  }
  const pts = [];
  const baseX = river.baseX ?? W * 0.48;
  const amp = river.amp ?? 150;
  const seedPhase = river.seedPhase ?? 0;
  const lateralShift = Math.sin(shiftPhase * 1.15) * 115;
  for (let i = 0; i <= 14; i += 1) {
    const t = i / 14;
    const y = -40 + t * (H + 80);
    const x = baseX + lateralShift + Math.sin(t * Math.PI * 2.1 + seedPhase + shiftPhase) * amp;
    pts.push({ x: Math.round(x), y: Math.round(y) });
  }
  return pts;
}

export function isPointInSea(x, y, sea, terrainFeatures = null, nodes = null) {
  // Nếu trận đấu NỘI ĐỊA không có biển (sea === null) => TUYỆT ĐỐI KHÔNG BAO GIỜ tính là biển!
  if (!sea) return false;
  // 1. Trong bán kính đất liền / đảo của bất kỳ thành trì nào -> LUÔN LÀ ĐẤT LIỀN (xuống thuyền đi bộ ngay!)
  if (Array.isArray(nodes)) {
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      const landR = (CITY_TIER_RULES[n.tier]?.radius || 62) + 58;
      if (Math.hypot(x - n.x, y - n.y) <= landR) return false;
    }
  }
  if (sea?.islands?.length) {
    for (let i = 0; i < sea.islands.length; i += 1) {
      const isl = sea.islands[i];
      if (Math.hypot(x - isl.x, y - isl.y) <= isl.r * 0.88) return false;
    }
  }
  // 2. Nếu có Water Mask trích trực tiếp từ ảnh bản đồ gốc han-imperial-atlas-v1.5.1.png -> chuẩn từng pixel bờ biển!
  const wm = terrainFeatures?.waterMask;
  if (wm?.data && wm.cols > 0 && wm.rows > 0 && wm.W > 0 && wm.H > 0) {
    const col = Math.max(0, Math.min(wm.cols - 1, Math.floor((x / wm.W) * wm.cols)));
    const row = Math.max(0, Math.min(wm.rows - 1, Math.floor((y / wm.H) * wm.rows)));
    return wm.data[row * wm.cols + col] === 1;
  }
  // 3. Nếu đang dùng hệ chiếu bản đồ gốc (geoProjection.unproject) -> kiểm tra đúng đa giác biển thật của bản đồ gốc!
  if (sea?.useAtlasSea && terrainFeatures?.geoProjection?.unproject) {
    const ag = terrainFeatures.geoProjection.unproject(x, y);
    return isAtlasGeoPointInSea(ag.geoX, ag.svgY);
  }
  // 4. Fallback legacy cho test độc lập không truyền geoProjection
  if (!sea || !sea.coastPoints?.length) return false;
  const pts = sea.coastPoints;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    if ((y >= a.y && y <= b.y) || i === pts.length - 2) {
      const t = Math.max(0, Math.min(1, (y - a.y) / Math.max(1, b.y - a.y)));
      const coastX = a.x + (b.x - a.x) * t;
      return x >= coastX;
    }
  }
  return false;
}

export function distancePointToPolyline(px, py, pts) {
  let minDist = Infinity;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2));
    const d = Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
    if (d < minDist) minDist = d;
  }
  return minDist;
}

/**
 * Tính hiệu ứng địa hình + Thủy Triều Nước Lớn/Ròng + Bờ Biển/Thủy Chiến + Mùa + Thời Tiết Động tại (x, y)!
 */
export function computePointTerrainEffect(
  x,
  y,
  dirX,
  terrainFeatures,
  weather = CONQUEST_WEATHER_EVENTS.QUANG_DANG,
  { elapsed = 0, season = null, hasNavalDock = false, nodes = null } = {}
) {
  const w = weather || CONQUEST_WEATHER_EVENTS.QUANG_DANG;
  const seasonSpeed = season?.marchSpeedMult ?? 1.0;
  let speedMult = (w.marchSpeedMult ?? 1.0) * seasonSpeed;
  let onRiver = false;
  let onSea = false;
  let onMountain = false;
  let nearLake = false;
  let inBush = false;

  // Kiểm tra nhanh có đang đứng trên nền đất liền của thành trì hay không (không bao giờ đi thuyền trong thành!)
  let onCityLand = false;
  if (Array.isArray(nodes)) {
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      const landR = (CITY_TIER_RULES[n.tier]?.radius || 62) + 52;
      if (Math.hypot(x - n.x, y - n.y) <= landR) {
        onCityLand = true;
        break;
      }
    }
  }

  // Thủy triều tự nhiên Nước Lớn ↔ Nước Ròng (chu kỳ 48s) kết hợp thời tiết!
  const naturalTide = 1 + Math.sin(elapsed * 0.13) * 0.22;
  const tideWidthScale = Math.max(0.52, Math.min(1.65, (w.riverWidthScale || 1) * naturalTide));

  if (!onCityLand) {
    const riverList = Array.isArray(terrainFeatures?.rivers) && terrainFeatures.rivers.length
      ? terrainFeatures.rivers
      : (terrainFeatures?.river ? [terrainFeatures.river] : []);
    for (let i = 0; i < riverList.length; i += 1) {
      const rv = riverList[i];
      if (!rv?.points?.length) continue;
      const effHalfW = ((rv.baseWidth || 82) * tideWidthScale) * 0.56;
      if (distancePointToPolyline(x, y, rv.points) <= effHalfW) {
        onRiver = true;
        const riverMult = hasNavalDock ? Math.max(0.95, (w.riverSpeedMult ?? 0.78) + 0.35) : (w.riverSpeedMult ?? 0.78);
        speedMult *= riverMult;
        break;
      }
    }
  }
  if (terrainFeatures?.lakes?.length) {
    for (let i = 0; i < terrainFeatures.lakes.length; i += 1) {
      const lk = terrainFeatures.lakes[i];
      const nx = (x - lk.x) / Math.max(1, lk.rx * tideWidthScale);
      const ny = (y - lk.y) / Math.max(1, lk.ry * tideWidthScale);
      const r2 = nx * nx + ny * ny;
      if (!onCityLand && !onRiver && r2 <= 0.85) {
        onRiver = true;
        const riverMult = hasNavalDock ? Math.max(0.95, (w.riverSpeedMult ?? 0.78) + 0.35) : (w.riverSpeedMult ?? 0.78);
        speedMult *= riverMult;
      } else if (r2 <= 2.4) {
        // Đi ven hồ lấy nước ngọt tiếp sức (+8% tốc hành quân!)
        nearLake = true;
        speedMult *= 1.08;
      }
    }
  }
  if (!onCityLand && terrainFeatures?.sea && isPointInSea(x, y, terrainFeatures.sea, terrainFeatures, nodes)) {
    onSea = true;
    const seaMult = hasNavalDock ? 1.18 : (w.code === 'NUOC_LEN' ? 0.66 : 0.84);
    speedMult *= seaMult;
  }
  let onSwamp = false;
  let onDune = false;
  let onMeadow = false;
  if (!onSea && terrainFeatures?.mountains?.length) {
    for (let i = 0; i < terrainFeatures.mountains.length; i += 1) {
      const m = terrainFeatures.mountains[i];
      const d = Math.hypot(x - m.x, y - m.y);
      if (d <= m.r * 1.04) {
        onMountain = true;
        // Núi Khổng Lồ (Nam Man / Ba Thục / Tịnh Châu): leo qua đỉnh bị giảm tốc cực mạnh (×0.48), sườn núi ×0.66!
        const mtnFactor = m.tier === 'GIANT'
          ? (d <= m.r * 0.62 ? 0.48 : 0.66)
          : (w.mountainSpeedMult ?? 0.85);
        speedMult *= Math.min(w.mountainSpeedMult ?? 0.85, mtnFactor);
        break;
      }
    }
  }
  if (!onSea && !onRiver && terrainFeatures?.swamps?.length) {
    for (let i = 0; i < terrainFeatures.swamps.length; i += 1) {
      const sw = terrainFeatures.swamps[i];
      const nx = (x - sw.x) / Math.max(1, sw.rx);
      const ny = (y - sw.y) / Math.max(1, sw.ry);
      if (nx * nx + ny * ny <= 1) {
        onSwamp = true;
        speedMult *= 0.62;
        break;
      }
    }
  }
  if (!onSea && !onRiver && !onMountain && terrainFeatures?.dunes?.length) {
    for (let i = 0; i < terrainFeatures.dunes.length; i += 1) {
      const dn = terrainFeatures.dunes[i];
      const nx = (x - dn.x) / Math.max(1, dn.rx);
      const ny = (y - dn.y) / Math.max(1, dn.ry);
      if (nx * nx + ny * ny <= 1) {
        onDune = true;
        speedMult *= 0.78;
        break;
      }
    }
  }
  if (!onSea && terrainFeatures?.jungles?.length) {
    for (let i = 0; i < terrainFeatures.jungles.length; i += 1) {
      const jg = terrainFeatures.jungles[i];
      if (Math.hypot(x - jg.x, y - jg.y) <= jg.r) {
        inBush = true;
        speedMult *= 0.88;
        break;
      }
    }
  }
  if (!onSea && !onMountain && !onSwamp && !onDune && terrainFeatures?.meadows?.length) {
    for (let i = 0; i < terrainFeatures.meadows.length; i += 1) {
      const md = terrainFeatures.meadows[i];
      const nx = (x - md.x) / Math.max(1, md.rx);
      const ny = (y - md.y) / Math.max(1, md.ry);
      if (nx * nx + ny * ny <= 1) {
        onMeadow = true;
        speedMult *= 1.12;
        break;
      }
    }
  }
  if (terrainFeatures?.ambushBushes?.length) {
    for (let i = 0; i < terrainFeatures.ambushBushes.length; i += 1) {
      const b = terrainFeatures.ambushBushes[i];
      if (Math.hypot(x - b.x, y - b.y) <= (b.r || 58) * 1.25) {
        inBush = true;
        break;
      }
    }
  }
  if ((w.code === 'GIO_DONG' || w.code === 'THUAN_PHONG') && Math.abs(dirX) > 0.15) {
    speedMult *= dirX > 0 ? 1.22 : 0.86;
  }
  const onWater = !onCityLand && (onRiver || onSea);
  return {
    speedMult: Math.max(0.32, Math.min(1.6, speedMult)),
    onRiver,
    onSea,
    onWater,
    onMountain,
    onSwamp,
    onDune,
    onMeadow,
    nearLake,
    inBush,
    tideWidthScale,
  };
}

// === SƯƠNG MÙ CHIẾN TRANH (FOG OF WAR) & QUY LUẬT THÁM BÁO CÔNG BẰNG ===
export const FOG_OF_WAR_RULES = Object.freeze({
  BASE_SCOUT_RADIUS: 275,
  SCOUT_MEMORY_SEC: 8, // Giữ thông tin thành địch 8s sau khi quân trinh sát đi qua hoặc công thành
  OVERWHELM_RATIO: 1.5, // Nếu quân địch > 1.5x quân ta kề cạnh (cao hơn ta 1 nửa!) -> Thám báo khẩn cấp lộ tin!
  OVERWHELM_MIN_TROOPS: 24,
  OVERWHELM_REVEAL_SEC: 7, // Lộ rõ trong 7 giây vàng để người chơi ghi nhớ & điều binh
  OVERWHELM_COOLDOWN_SEC: 18, // Sau khi ẩn đi phải chờ 18s mới kích hoạt thám báo áp đảo lại
  OVERWHELM_ENABLED: false, // FOG OF INTEL: tắt lộ quân số từ xa — chỉ lộ khi áp sát cận chiến hoặc lọt tầm bắn của thành địch
  MELEE_REVEAL_PAD: 110, // Cự ly áp sát cận chiến = bán kính thành + 110 (khớp tầm công thành)
  AMBUSH_REVEAL_PAD: 140, // Quân mai phục phải nằm sát thành địch mới trinh sát được
});

// Cự ly lộ quân số của thành địch với quân phe ta: áp sát cận chiến HOẶC lọt vào tầm bắn pháo/cung/nỏ của chính thành đó.
export function getNodeIntelRevealRadius(node, weather = null) {
  const tier = CITY_TIER_RULES[node?.tier] || CITY_TIER_RULES.HUYEN_THANH;
  const melee = (tier.radius || 62) + FOG_OF_WAR_RULES.MELEE_REVEAL_PAD;
  const turretR = tier.turret ? Number(tier.turret.range || 0) : 0;
  const base = Math.max(melee, turretR);
  const wScale = weather?.scoutRadius
    ? Math.max(0.75, Math.min(1.25, weather.scoutRadius / FOG_OF_WAR_RULES.BASE_SCOUT_RADIUS))
    : 1;
  return base * wScale;
}

export function evaluateNodeVisibility({
  node,
  viewerFactionId,
  factionById = {},
  nodes = [],
  convoys = [],
  ambushes = [],
  adjacency = new Map(),
  intelMemory = {},
  elapsed = 0,
  weather = CONQUEST_WEATHER_EVENTS.QUANG_DANG,
}) {
  if (!node) return { visible: false, reason: 'NONE', remainingSec: 0 };
  if (!viewerFactionId) return { visible: true, reason: 'SPECTATOR', remainingSec: 0 };

  const viewerF = factionById[viewerFactionId];
  const isAlly = (oid) => {
    if (!oid) return false;
    if (oid === viewerFactionId) return true;
    return Boolean(viewerF && factionById[oid] && areAlliedFactions(viewerF, factionById[oid]));
  };

  if (isAlly(node.ownerId)) {
    return { visible: true, reason: 'ALLY', remainingSec: 0 };
  }

  const revealR = getNodeIntelRevealRadius(node, weather);
  const memKey = `${viewerFactionId}::${node.code}`;
  let mem = intelMemory[memKey];
  if (!mem) {
    mem = { revealUntil: 0, reason: '', overwhelmCdUntil: 0 };
    intelMemory[memKey] = mem;
  }

  // 1. Đoàn quân phe ta/đồng minh THỰC SỰ áp sát (cận chiến) hoặc lọt vào tầm bắn của thành địch -> lộ quân số & gia hạn ký ức 8s!
  // (Không còn lộ chỉ vì đã ra lệnh xuất quân từ xa: phải tiến vào cự ly thật, chấp nhận rủi ro bị bắn hao quân.)
  const nearbyFriendly = convoys.some(
    (c) => !c.isBandit && !c.isSupplyWagon && !c._dead && isAlly(c.ownerId) && Math.hypot(c.x - node.x, c.y - node.y) <= revealR
  );
  if (nearbyFriendly) {
    mem.revealUntil = Math.max(mem.revealUntil, elapsed + FOG_OF_WAR_RULES.SCOUT_MEMORY_SEC);
    mem.reason = 'SCOUT';
    return { visible: true, reason: 'SCOUT', remainingSec: Math.ceil(mem.revealUntil - elapsed) };
  }

  // 2. Đạo quân Mai Phục phe ta ẩn trên tuyến đường nối trực tiếp thành này -> tiền trạm trinh sát!
  const ambushScout = ambushes.some(
    (am) => isAlly(am.ownerId) && am.status === 'HIDDEN'
      && (am.aCode === node.code || am.bCode === node.code)
      && Math.hypot((am.x ?? node.x) - node.x, (am.y ?? node.y) - node.y) <= (CITY_TIER_RULES[node.tier]?.radius || 62) + FOG_OF_WAR_RULES.AMBUSH_REVEAL_PAD
  );
  if (ambushScout) {
    mem.revealUntil = Math.max(mem.revealUntil, elapsed + 4);
    mem.reason = 'AMBUSH_SCOUT';
    return { visible: true, reason: 'AMBUSH_SCOUT', remainingSec: 0 };
  }

  // 3. Ký ức tình báo đang còn hiệu lực (từ công thành / đi ngang / thám báo khẩn cấp)
  if (mem.revealUntil > elapsed) {
    return { visible: true, reason: mem.reason || 'INTEL', remainingSec: Math.ceil(mem.revealUntil - elapsed) };
  }

  // 4. Quy luật Thám Báo Khẩn Cấp: Thành địch giáp biên có quân số CAO HƠN TA ÍT NHẤT 1 NỬA (>= 1.5x) & >= 24 quân!
  if (FOG_OF_WAR_RULES.OVERWHELM_ENABLED && elapsed >= (mem.overwhelmCdUntil || 0) && Math.floor(node.troops || 0) >= FOG_OF_WAR_RULES.OVERWHELM_MIN_TROOPS) {
    const neighborCodes = Array.from(adjacency.get(node.code) || []);
    const myBorderCities = neighborCodes
      .map((c) => nodes.find((n) => n.code === c))
      .filter((n) => n && isAlly(n.ownerId));
    if (myBorderCities.length > 0) {
      const weakestAllyTroops = Math.max(1, Math.min(...myBorderCities.map((n) => Math.floor(n.troops || 1))));
      if (Math.floor(node.troops) >= weakestAllyTroops * FOG_OF_WAR_RULES.OVERWHELM_RATIO) {
        mem.revealUntil = elapsed + FOG_OF_WAR_RULES.OVERWHELM_REVEAL_SEC;
        mem.overwhelmCdUntil = elapsed + FOG_OF_WAR_RULES.OVERWHELM_REVEAL_SEC + FOG_OF_WAR_RULES.OVERWHELM_COOLDOWN_SEC;
        mem.reason = 'OVERWHELM_INTEL';
        return {
          visible: true,
          reason: 'OVERWHELM_INTEL',
          remainingSec: FOG_OF_WAR_RULES.OVERWHELM_REVEAL_SEC,
          justTriggered: true,
        };
      }
    }
  }

  return { visible: false, reason: 'FOG', remainingSec: 0 };
}

// === TÍNH NĂNG MAI PHỤC DỌC ĐƯỜNG (ROADSIDE AMBUSH SQUAD) ===
export const AMBUSH_RULES = Object.freeze({
  MAX_PER_FACTION: 3,
  MIN_TROOPS: 10,
  STRIKE_RANGE: 380, // Tầm phát hiện & tập kích đoàn địch đi ngang trên đại bản đồ 5400×3040
  STRIKE_ATTACK_BONUS: 0.35, // +35% sát thương Tập Kích bất ngờ!
  SORTIE_SPEED_MULT: 1.28, // +28% tốc độ xung phong khi xuất kích đánh úp thành rỗng / chặn đường lui!
  DURATION_SEC: 120,
});

export function canDeployAmbushSquad({ fromNode, toNode, factionId, adjacency, existingAmbushes = 0, ratio = 0.5 }) {
  if (!fromNode || fromNode.ownerId !== factionId) {
    return { ok: false, reason: tr('ce.amb.own', 'Select allied city') };
  }
  if (!toNode || fromNode.code === toNode.code) {
    return { ok: false, reason: tr('ce.amb.road', 'Select connected road') };
  }
  if (!adjacency?.get(fromNode.code)?.has(toNode.code)) {
    return { ok: false, reason: tr('ce.amb.conn', 'Connected roads only') };
  }
  if (existingAmbushes >= AMBUSH_RULES.MAX_PER_FACTION) {
    return { ok: false, reason: tr('ce.amb.max', 'Max ambushes', { max: AMBUSH_RULES.MAX_PER_FACTION }) };
  }
  const available = Math.floor(fromNode.troops || 0);
  const sendCount = Math.min(available - 1, Math.max(AMBUSH_RULES.MIN_TROOPS, Math.floor(available * ratio)));
  if (available < AMBUSH_RULES.MIN_TROOPS + 1 || sendCount < AMBUSH_RULES.MIN_TROOPS) {
    return { ok: false, reason: tr('ce.amb.min', 'Not enough troops', { min: AMBUSH_RULES.MIN_TROOPS + 1 }) };
  }
  return { ok: true, sendCount };
}
