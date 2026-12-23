import { tr } from '../i18n/runtime.js';

export const ARENA_CONSTANTS = Object.freeze({
  INITIAL_NORMAL_SOLDIERS: 42,
  INITIAL_ELITE_SOLDIERS: 3,
  INITIAL_TOTAL_SOLDIERS: 45,
  MIN_REGION_SOLDIERS: 40,
  MAX_REGION_SOLDIERS: 50,
  INITIAL_FORTIFICATIONS: 3,
  INITIAL_GRAIN: 1200,
  MAX_GRAIN: 2000,
  GRID_COLS: 5,
  GRID_ROWS: 6,
  ROUNDS_PER_BATTLE: 3,
  MAX_ITEMS_SELECTED: 5,
  MAX_GENERALS_PER_ROUND: 3,
  RANSOM_COST_SOLDIERS: 5,
  CHU_CONG_SURVIVAL_BONUS: 2,
  NHIEU_LOAN_SECONDS: 5,
  PRECISION_AIM_SECONDS: 3,
  CRATE_GRAIN_VALUE: 180,
  DEPOT_RAID_GRAIN: 260,
});

export const ARENA_REGION_BUFFS = Object.freeze({
  VUA_LUONG: {
    code: 'VUA_LUONG',
    get name() { return tr('ar.b.vl', 'Granary Heartland'); },
    icon: '🌾',
    color: '#d9b552',
    get summary() { return tr('arr.b.vls', '+250 starting grain.'); },
    grainBonus: 250,
  },
  KY_MA: {
    code: 'KY_MA',
    get name() { return tr('ar.b.km', 'Cavalry Country'); },
    icon: '🐎',
    color: '#e38b55',
    get summary() { return tr('arr.b.kms', '+10% aim speed.'); },
    speedBonus: 0.1,
  },
  HIEM_DIA: {
    code: 'HIEM_DIA',
    get name() { return tr('ar.b.hd', 'Fortified Ground'); },
    icon: '🏯',
    color: '#7fa8c9',
    get summary() { return tr('arr.b.hds', '+1 barricade.'); },
    fortBonus: 1,
  },
  XUONG_REN: {
    code: 'XUONG_REN',
    get name() { return tr('ar.b.xr', 'Master Forge'); },
    icon: '⚒️',
    color: '#c9725b',
    get summary() { return tr('arr.b.xrs', '+12% charge speed.'); },
    chargeBonus: 0.12,
  },
  BIEN_HAI: {
    code: 'BIEN_HAI',
    get name() { return tr('ar.b.bh', 'Coastal Waterway'); },
    icon: '⛵',
    color: '#4ca9bd',
    get summary() { return tr('ar.b.bhs', '+25% capture speed.'); },
    captureBonus: 0.25,
    recoveryBonus: 1,
  },
});

export const ARENA_REGIONS = Object.freeze([
  { id: 1, code: 'TAY_VUC', get name() { return tr('data.map.outer.TAY_VUC.name', "Western Regions"); }, get short() { return tr('arr.rs.TAY_VUC', "Western Regions"); }, color: '#a33f55', buff: 'KY_MA', neighbors: ['KHUONG', 'LUONG_CHAU'] },
  { id: 2, code: 'KHUONG', get name() { return tr('data.map.outer.KHUONG.name', "Qiang"); }, get short() { return tr('arr.rs.KHUONG', "Qiang"); }, color: '#4f64b8', buff: 'KY_MA', neighbors: ['TAY_VUC', 'ICH_CHAU', 'LUONG_CHAU', 'NAM_MAN'] },
  { id: 3, code: 'LUONG_CHAU', get name() { return tr('data.map.prov.LUONG_CHAU.name', "Liangzhou"); }, get short() { return tr('arr.rs.LUONG_CHAU', "Liang"); }, color: '#c74352', buff: 'KY_MA', neighbors: ['TAY_VUC', 'KHUONG', 'ICH_CHAU', 'TU_LE', 'TINH_CHAU', 'HUNG_NO'] },
  { id: 4, code: 'ICH_CHAU', get name() { return tr('data.map.prov.ICH_CHAU.name', "Yizhou"); }, get short() { return tr('arr.rs.ICH_CHAU', "Yi"); }, color: '#a84464', buff: 'VUA_LUONG', neighbors: ['KHUONG', 'LUONG_CHAU', 'NAM_MAN', 'GIAO_CHAU', 'KINH_CHAU', 'TU_LE'] },
  { id: 5, code: 'NAM_MAN', name: 'Nam Man', short: 'Nam Man', color: '#a13f78', buff: 'HIEM_DIA', neighbors: ['ICH_CHAU', 'GIAO_CHAU', 'KHUONG', 'LAM_AP'] },
  { id: 6, code: 'LAM_AP', get name() { return tr('data.map.outer.LAM_AP.name', "Linyi"); }, get short() { return tr('arr.rs.LAM_AP', "Linyi"); }, color: '#5963c4', buff: 'BIEN_HAI', neighbors: ['GIAO_CHAU', 'NAM_MAN', 'DUONG_CHAU', 'SON_VIET'] },
  { id: 7, code: 'GIAO_CHAU', get name() { return tr('data.map.prov.GIAO_CHAU.name', "Jiaozhou"); }, get short() { return tr('arr.rs.GIAO_CHAU', "Jiao"); }, color: '#3477a8', buff: 'VUA_LUONG', neighbors: ['LAM_AP', 'NAM_MAN', 'ICH_CHAU', 'KINH_CHAU', 'DUONG_CHAU'] },
  { id: 8, code: 'SON_VIET', get name() { return tr('data.map.outer.SON_VIET.name', "Shanyue"); }, get short() { return tr('arr.rs.SON_VIET', "Shanyue"); }, color: '#3a8b48', buff: 'HIEM_DIA', neighbors: ['LAM_AP', 'DUONG_CHAU', 'TU_CHAU'] },
  { id: 9, code: 'DUONG_CHAU', get name() { return tr('data.map.prov.DUONG_CHAU.name', "Yangzhou"); }, get short() { return tr('arr.rs.DUONG_CHAU', "Yang"); }, color: '#2d9a91', buff: 'VUA_LUONG', neighbors: ['SON_VIET', 'LAM_AP', 'GIAO_CHAU', 'KINH_CHAU', 'DU_CHAU', 'TU_CHAU'] },
  { id: 10, code: 'KINH_CHAU', get name() { return tr('data.map.prov.KINH_CHAU.name', "Jingzhou"); }, get short() { return tr('arr.rs.KINH_CHAU', "Jing"); }, color: '#bd4e32', buff: 'VUA_LUONG', neighbors: ['GIAO_CHAU', 'ICH_CHAU', 'DUONG_CHAU', 'DU_CHAU', 'TU_LE'] },
  { id: 11, code: 'DU_CHAU', get name() { return tr('data.map.prov.DU_CHAU.name', "Yuzhou"); }, get short() { return tr('arr.rs.DU_CHAU', "Yu"); }, color: '#567f35', buff: 'VUA_LUONG', neighbors: ['KINH_CHAU', 'DUONG_CHAU', 'TU_CHAU', 'DUYEN_CHAU', 'TU_LE'] },
  { id: 12, code: 'TU_LE', get name() { return tr('data.map.prov.TU_LE.name', "Sili"); }, get short() { return tr('arr.rs.TU_LE', "Sili"); }, color: '#b23f83', buff: 'HIEM_DIA', neighbors: ['KINH_CHAU', 'ICH_CHAU', 'DU_CHAU', 'DUYEN_CHAU', 'KY_CHAU', 'TINH_CHAU', 'LUONG_CHAU'] },
  { id: 13, code: 'TINH_CHAU', get name() { return tr('data.map.prov.TINH_CHAU.name', "Bingzhou"); }, get short() { return tr('arr.rs.TINH_CHAU', "Bing"); }, color: '#3d78c5', buff: 'HIEM_DIA', neighbors: ['LUONG_CHAU', 'TU_LE', 'KY_CHAU', 'HUNG_NO'] },
  { id: 14, code: 'HUNG_NO', get name() { return tr('data.map.outer.HUNG_NO.name', "Xiongnu"); }, get short() { return tr('arr.rs.HUNG_NO', "Xiongnu"); }, color: '#287f64', buff: 'KY_MA', neighbors: ['LUONG_CHAU', 'TINH_CHAU', 'U_CHAU', 'TIEN_TI'] },
  { id: 15, code: 'TIEN_TI', get name() { return tr('data.map.outer.TIEN_TI.name', "Xianbei"); }, get short() { return tr('arr.rs.TIEN_TI', "Xianbei"); }, color: '#8f45ad', buff: 'KY_MA', neighbors: ['HUNG_NO', 'U_CHAU', 'O_HOAN'] },
  { id: 16, code: 'KY_CHAU', get name() { return tr('data.map.prov.KY_CHAU.name', "Jizhou"); }, get short() { return tr('arr.rs.KY_CHAU', "Ji"); }, color: '#864fc4', buff: 'XUONG_REN', neighbors: ['TU_LE', 'TINH_CHAU', 'DUYEN_CHAU', 'THANH_CHAU', 'U_CHAU'] },
  { id: 17, code: 'U_CHAU', get name() { return tr('data.map.prov.U_CHAU.name', "Youzhou"); }, get short() { return tr('arr.rs.U_CHAU', "You"); }, color: '#258aa5', buff: 'BIEN_HAI', neighbors: ['KY_CHAU', 'THANH_CHAU', 'HUNG_NO', 'TIEN_TI', 'O_HOAN'] },
  { id: 18, code: 'O_HOAN', get name() { return tr('data.map.outer.O_HOAN.name', "Wuhuan"); }, get short() { return tr('arr.rs.O_HOAN', "Wuhuan"); }, color: '#c14d38', buff: 'KY_MA', neighbors: ['U_CHAU', 'TIEN_TI', 'CAO_CAU_LY'] },
  { id: 19, code: 'CAO_CAU_LY', get name() { return tr('data.map.outer.CAO_CAU_LY.name', "Goguryeo"); }, get short() { return tr('arr.rs.CAO_CAU_LY', "Goguryeo"); }, color: '#257eaa', buff: 'BIEN_HAI', neighbors: ['THANH_CHAU', 'O_HOAN'] },
  { id: 20, code: 'DUYEN_CHAU', get name() { return tr('data.map.prov.DUYEN_CHAU.name', "Yanzhou"); }, get short() { return tr('arr.rs.DUYEN_CHAU', "Yan"); }, color: '#d05a37', buff: 'XUONG_REN', neighbors: ['TU_LE', 'DU_CHAU', 'TU_CHAU', 'THANH_CHAU', 'KY_CHAU'] },
  { id: 21, code: 'TU_CHAU', get name() { return tr('data.map.prov.TU_CHAU.name', "Xuzhou"); }, get short() { return tr('arr.rs.TU_CHAU', "Xu"); }, color: '#6b5bd2', buff: 'XUONG_REN', neighbors: ['SON_VIET', 'DUONG_CHAU', 'DU_CHAU', 'DUYEN_CHAU', 'THANH_CHAU'] },
  { id: 22, code: 'THANH_CHAU', get name() { return tr('data.map.prov.THANH_CHAU.name', "Qingzhou"); }, get short() { return tr('arr.rs.THANH_CHAU', "Qing"); }, color: '#2f9b73', buff: 'XUONG_REN', neighbors: ['TU_CHAU', 'DUYEN_CHAU', 'KY_CHAU', 'U_CHAU', 'CAO_CAU_LY'] },
]);

export const ARENA_MATCHUPS = Object.freeze([
  { id: 1, code: 'TRAN_01', get label() { return tr('arr.matchN', 'Match 01', { n: '01' }); }, a: 'TAY_VUC', b: 'KHUONG' },
  { id: 2, code: 'TRAN_02', get label() { return tr('arr.matchN', 'Match 02', { n: '02' }); }, a: 'TAY_VUC', b: 'LUONG_CHAU' },
  { id: 3, code: 'TRAN_03', get label() { return tr('arr.matchN', 'Match 03', { n: '03' }); }, a: 'KHUONG', b: 'LUONG_CHAU' },
  { id: 4, code: 'TRAN_04', get label() { return tr('arr.matchN', 'Match 04', { n: '04' }); }, a: 'KHUONG', b: 'ICH_CHAU' },
  { id: 5, code: 'TRAN_05', get label() { return tr('arr.matchN', 'Match 05', { n: '05' }); }, a: 'LUONG_CHAU', b: 'ICH_CHAU' },
  { id: 6, code: 'TRAN_06', get label() { return tr('arr.matchN', 'Match 06', { n: '06' }); }, a: 'LUONG_CHAU', b: 'TU_LE' },
  { id: 7, code: 'TRAN_07', get label() { return tr('arr.matchN', 'Match 07', { n: '07' }); }, a: 'LUONG_CHAU', b: 'TINH_CHAU' },
  { id: 8, code: 'TRAN_08', get label() { return tr('arr.matchN', 'Match 08', { n: '08' }); }, a: 'ICH_CHAU', b: 'NAM_MAN' },
  { id: 9, code: 'TRAN_09', get label() { return tr('arr.matchN', 'Match 09', { n: '09' }); }, a: 'ICH_CHAU', b: 'GIAO_CHAU' },
  { id: 10, code: 'TRAN_10', get label() { return tr('arr.matchN', 'Match 10', { n: '10' }); }, a: 'ICH_CHAU', b: 'KINH_CHAU' },
  { id: 11, code: 'TRAN_11', get label() { return tr('arr.matchN', 'Match 11', { n: '11' }); }, a: 'NAM_MAN', b: 'GIAO_CHAU' },
  { id: 12, code: 'TRAN_12', get label() { return tr('arr.matchN', 'Match 12', { n: '12' }); }, a: 'LAM_AP', b: 'GIAO_CHAU' },
  { id: 13, code: 'TRAN_13', get label() { return tr('arr.matchN', 'Match 13', { n: '13' }); }, a: 'GIAO_CHAU', b: 'KINH_CHAU' },
  { id: 14, code: 'TRAN_14', get label() { return tr('arr.matchN', 'Match 14', { n: '14' }); }, a: 'GIAO_CHAU', b: 'SON_VIET' },
  { id: 15, code: 'TRAN_15', get label() { return tr('arr.matchN', 'Match 15', { n: '15' }); }, a: 'SON_VIET', b: 'DUONG_CHAU' },
  { id: 16, code: 'TRAN_16', get label() { return tr('arr.matchN', 'Match 16', { n: '16' }); }, a: 'DUONG_CHAU', b: 'KINH_CHAU' },
  { id: 17, code: 'TRAN_17', get label() { return tr('arr.matchN', 'Match 17', { n: '17' }); }, a: 'DUONG_CHAU', b: 'DU_CHAU' },
  { id: 18, code: 'TRAN_18', get label() { return tr('arr.matchN', 'Match 18', { n: '18' }); }, a: 'DUONG_CHAU', b: 'TU_CHAU' },
  { id: 19, code: 'TRAN_19', get label() { return tr('arr.matchN', 'Match 19', { n: '19' }); }, a: 'KINH_CHAU', b: 'DU_CHAU' },
  { id: 20, code: 'TRAN_20', get label() { return tr('arr.matchN', 'Match 20', { n: '20' }); }, a: 'KINH_CHAU', b: 'TU_LE' },
  { id: 21, code: 'TRAN_21', get label() { return tr('arr.matchN', 'Match 21', { n: '21' }); }, a: 'DU_CHAU', b: 'TU_CHAU' },
  { id: 22, code: 'TRAN_22', get label() { return tr('arr.matchN', 'Match 22', { n: '22' }); }, a: 'DU_CHAU', b: 'DUYEN_CHAU' },
  { id: 23, code: 'TRAN_23', get label() { return tr('arr.matchN', 'Match 23', { n: '23' }); }, a: 'DU_CHAU', b: 'TU_LE' },
  { id: 24, code: 'TRAN_24', get label() { return tr('arr.matchN', 'Match 24', { n: '24' }); }, a: 'TU_LE', b: 'DUYEN_CHAU' },
  { id: 25, code: 'TRAN_25', get label() { return tr('arr.matchN', 'Match 25', { n: '25' }); }, a: 'TU_LE', b: 'TINH_CHAU' },
  { id: 26, code: 'TRAN_26', get label() { return tr('arr.matchN', 'Match 26', { n: '26' }); }, a: 'TINH_CHAU', b: 'DUYEN_CHAU' },
  { id: 27, code: 'TRAN_27', get label() { return tr('arr.matchN', 'Match 27', { n: '27' }); }, a: 'TINH_CHAU', b: 'KY_CHAU' },
  { id: 28, code: 'TRAN_28', get label() { return tr('arr.matchN', 'Match 28', { n: '28' }); }, a: 'TINH_CHAU', b: 'HUNG_NO' },
  { id: 29, code: 'TRAN_29', get label() { return tr('arr.matchN', 'Match 29', { n: '29' }); }, a: 'HUNG_NO', b: 'KY_CHAU' },
  { id: 30, code: 'TRAN_30', get label() { return tr('arr.matchN', 'Match 30', { n: '30' }); }, a: 'HUNG_NO', b: 'TIEN_TI' },
  { id: 31, code: 'TRAN_31', get label() { return tr('arr.matchN', 'Match 31', { n: '31' }); }, a: 'TIEN_TI', b: 'KY_CHAU' },
  { id: 32, code: 'TRAN_32', get label() { return tr('arr.matchN', 'Match 32', { n: '32' }); }, a: 'TIEN_TI', b: 'O_HOAN' },
  { id: 33, code: 'TRAN_33', get label() { return tr('arr.matchN', 'Match 33', { n: '33' }); }, a: 'KY_CHAU', b: 'DUYEN_CHAU' },
  { id: 34, code: 'TRAN_34', get label() { return tr('arr.matchN', 'Match 34', { n: '34' }); }, a: 'KY_CHAU', b: 'U_CHAU' },
  { id: 35, code: 'TRAN_35', get label() { return tr('arr.matchN', 'Match 35', { n: '35' }); }, a: 'U_CHAU', b: 'THANH_CHAU' },
  { id: 36, code: 'TRAN_36', get label() { return tr('arr.matchN', 'Match 36', { n: '36' }); }, a: 'U_CHAU', b: 'O_HOAN' },
  { id: 37, code: 'TRAN_37', get label() { return tr('arr.matchN', 'Match 37', { n: '37' }); }, a: 'U_CHAU', b: 'CAO_CAU_LY' },
  { id: 38, code: 'TRAN_38', get label() { return tr('arr.matchN', 'Match 38', { n: '38' }); }, a: 'O_HOAN', b: 'CAO_CAU_LY' },
  { id: 39, code: 'TRAN_39', get label() { return tr('arr.matchN', 'Match 39', { n: '39' }); }, a: 'DUYEN_CHAU', b: 'TU_CHAU' },
  { id: 40, code: 'TRAN_40', get label() { return tr('arr.matchN', 'Match 40', { n: '40' }); }, a: 'DUYEN_CHAU', b: 'THANH_CHAU' },
  { id: 41, code: 'TRAN_41', get label() { return tr('arr.matchN', 'Match 41', { n: '41' }); }, a: 'TU_CHAU', b: 'THANH_CHAU' },
  { id: 42, code: 'TRAN_42', get label() { return tr('arr.matchN', 'Match 42', { n: '42' }); }, a: 'TAY_VUC', b: 'NAM_MAN' },
  { id: 43, code: 'TRAN_43', get label() { return tr('arr.matchN', 'Match 43', { n: '43' }); }, a: 'LUONG_CHAU', b: 'KINH_CHAU' },
  { id: 44, code: 'TRAN_44', get label() { return tr('arr.matchN', 'Match 44', { n: '44' }); }, a: 'TINH_CHAU', b: 'U_CHAU' },
  { id: 45, code: 'TRAN_45', get label() { return tr('arr.matchN', 'Match 45', { n: '45' }); }, a: 'KY_CHAU', b: 'THANH_CHAU' },
  { id: 46, code: 'TRAN_46', get label() { return tr('arr.matchN', 'Match 46', { n: '46' }); }, a: 'SON_VIET', b: 'KINH_CHAU' },
  { id: 47, code: 'TRAN_47', get label() { return tr('arr.matchN', 'Match 47', { n: '47' }); }, a: 'LAM_AP', b: 'SON_VIET' },
  { id: 48, code: 'TRAN_48', get label() { return tr('arr.matchN', 'Match 48', { n: '48' }); }, a: 'CAO_CAU_LY', b: 'TIEN_TI' },
  { id: 49, code: 'TRAN_49', get label() { return tr('arr.matchN', 'Match 49', { n: '49' }); }, a: 'HUNG_NO', b: 'O_HOAN' },
  { id: 50, code: 'TRAN_50', get label() { return tr('arr.matchN', 'Match 50', { n: '50' }); }, a: 'DU_CHAU', b: 'THANH_CHAU' },
  { id: 51, code: 'TRAN_51', get label() { return tr('arr.matchN', 'Match 51', { n: '51' }); }, a: 'KINH_CHAU', b: 'TU_CHAU' },
  { id: 52, code: 'TRAN_52', get label() { return tr('arr.matchN', 'Match 52', { n: '52' }); }, a: 'TU_LE', b: 'KY_CHAU' },
]);

export const ARENA_GENERALS_CATALOG = Object.freeze({
  CHU_CONG: {
    role: 'CHU_CONG',
    get title() { return tr('store.campaign.CHU_CONG.title', 'Warlord'); },
    badge: '👑',
    color: '#f2c14e',
    get skillName() { return tr('arr.g.1s', 'Trump Card'); },
    get description() { return tr('arr.g.1d', '+2 recovered troops if alive.'); },
    activeSkill: false,
  },
  DAI_TUONG: {
    role: 'DAI_TUONG',
    get title() { return tr('store.campaign.DAI_TUONG.title', 'Grand General'); },
    badge: '⚔️',
    color: '#e65a4f',
    get skillName() { return tr('arr.g.2s', 'Opening Volley'); },
    get description() { return tr('arr.g.2d', '1 preemptive shot.'); },
    activeSkill: true,
  },
  TIEN_PHONG: {
    role: 'TIEN_PHONG',
    get title() { return tr('store.campaign.TIEN_PHONG.title', 'Vanguard'); },
    badge: '🐎',
    color: '#e89543',
    get skillName() { return tr('arr.g.3s', 'Flank Strike'); },
    get description() { return tr('arr.g.3d', 'Deploys on outer wing.'); },
    activeSkill: false,
  },
  PHO_TUONG_1: {
    role: 'PHO_TUONG_1',
    get title() { return tr('store.campaign.PHO_TUONG_1.title', 'Deputy 1'); },
    badge: '🛡️',
    color: '#52a8d8',
    get skillName() { return tr('arr.g.4s', 'Bodyguard Block'); },
    get description() { return tr('arr.g.4d', 'Shields 1 ally per round.'); },
    activeSkill: true,
  },
  PHO_TUONG_2: {
    role: 'PHO_TUONG_2',
    get title() { return tr('store.campaign.PHO_TUONG_2.title', 'Deputy 2'); },
    badge: '♻️',
    color: '#59c484',
    get skillName() { return tr('arr.g.5s', 'Rally Back'); },
    get description() { return tr('arr.g.5d', 'Revives 1 troop per round.'); },
    activeSkill: true,
  },
  HAU_UNG: {
    role: 'HAU_UNG',
    get title() { return tr('store.campaign.HAU_UNG.title', 'Logistics'); },
    badge: '🏕️',
    color: '#b07ee0',
    get skillName() { return tr('arr.g.6s', 'Rear Safeguard'); },
    get description() { return tr('arr.g.6d', '-50% permanent losses.'); },
    activeSkill: false,
  },
});

export const ARENA_GENERAL_ROLES = Object.freeze(Object.keys(ARENA_GENERALS_CATALOG));

export const ARENA_ITEMS_CATALOG = Object.freeze({
  KHIEN_KIEN_CO: {
    code: 'KHIEN_KIEN_CO',
    get name() { return tr('arr.i.1', 'Heavy Shield'); },
    icon: '🛡️',
    color: '#6bb6ce',
    trigger: 'PASSIVE_FRONT',
    get description() { return tr('arr.i.1d', 'Shields 1 troop.'); },
  },
  PHAN_KICH: {
    code: 'PHAN_KICH',
    get name() { return tr('arr.i.2', 'Counter Trap'); },
    icon: '💥',
    color: '#e65a4f',
    trigger: 'ON_FALL',
    get description() { return tr('arr.i.2d', 'Takes 1 enemy down on fall.'); },
  },
  TIEP_VIEN_NHANH: {
    code: 'TIEP_VIEN_NHANH',
    get name() { return tr('arr.i.3', 'Quick Reinforce'); },
    icon: '📯',
    color: '#62c484',
    trigger: 'ROUND_START',
    get description() { return tr('arr.i.3d', '+2 reserve troops at start.'); },
  },
  NHIEU_LOAN: {
    code: 'NHIEU_LOAN',
    get name() { return tr('arr.i.4', 'Disrupt (5s Delay)'); },
    icon: '⚡',
    color: '#b87ce8',
    trigger: 'ON_FALL',
    get description() { return tr('arr.i.4d', 'Stalls opponent 5s.'); },
  },
  BAO_HO_TUONG: {
    code: 'BAO_HO_TUONG',
    get name() { return tr('arr.i.5', 'General Escort'); },
    icon: '🏯',
    color: '#e8b94f',
    trigger: 'ROUND_START',
    get description() { return tr('arr.i.5d', '+2 flanking guards.'); },
  },
  HOA_CONG: {
    code: 'HOA_CONG',
    get name() { return tr('arr.i.6', 'Fire Attack (Splash)'); },
    icon: '🔥',
    color: '#eb7d3c',
    trigger: 'ON_FALL_OR_SHOT',
    get description() { return tr('arr.i.6d', 'Topples 1 adjacent troop.'); },
  },
  DIEM_BAN_CHUAN_XAC: {
    code: 'DIEM_BAN_CHUAN_XAC',
    get name() { return tr('arr.i.7', 'Precision Sight'); },
    icon: '🎯',
    color: '#f5dc78',
    trigger: 'ACTIVE_3S',
    get description() { return tr('arr.i.7d', 'Reveals aim line.'); },
  },
});

export const ARENA_ITEM_CODES = Object.freeze(Object.keys(ARENA_ITEMS_CATALOG));

export function createInitialRegionState(regionMeta, dbSummary = null) {
  const realNames = dbSummary?.generalNames || [];
  const generals = ARENA_GENERAL_ROLES.map((role, index) => ({
    role,
    title: ARENA_GENERALS_CATALOG[role].title,
    name: realNames[index] || `${ARENA_GENERALS_CATALOG[role].title} ${regionMeta.short}`,
    lives: 2,
    status: 'SAN_SANG', // SAN_SANG | TRONG_THUONG | BAT_SONG | HY_SINH
    injuredBattlesLeft: 0,
    capturedBy: null,
  }));
  return {
    id: regionMeta.id,
    code: regionMeta.code,
    name: regionMeta.name,
    short: regionMeta.short,
    color: dbSummary?.color || regionMeta.color,
    buff: regionMeta.buff || 'VUA_LUONG',
    neighbors: [...regionMeta.neighbors],
    ownerCode: regionMeta.code,
    capitalName: dbSummary?.capitalName || regionMeta.name,
    governorName: dbSummary?.governorName || tr('arr.gov', 'Governor', { r: regionMeta.short }),
    citiesCount: Number(dbSummary?.citiesCount || 1),
    normalSoldiers: ARENA_CONSTANTS.INITIAL_NORMAL_SOLDIERS,
    eliteSoldiers: ARENA_CONSTANTS.INITIAL_ELITE_SOLDIERS,
    fortifications: ARENA_CONSTANTS.INITIAL_FORTIFICATIONS,
    grain: ARENA_CONSTANTS.INITIAL_GRAIN,
    maxGrain: ARENA_CONSTANTS.MAX_GRAIN,
    aiExp: 0,
    wins: 0,
    losses: 0,
    generals,
  };
}

export function evaluateGrainStatus(grain = 1200, maxGrain = ARENA_CONSTANTS.MAX_GRAIN) {
  const ratio = Math.max(0, Math.min(1, Number(grain || 0) / Math.max(1, Number(maxGrain || ARENA_CONSTANTS.MAX_GRAIN))));
  if (ratio >= 0.7) {
    return { code: 'DU_LUONG', label: tr('arr.g.high', 'Surplus'), ratio, reloadFactor: 1.1, speedFactor: 1.04, powerFactor: 1.08 };
  }
  if (ratio < 0.3) {
    return { code: 'THIEU_LUONG', label: tr('arr.g.low', 'Low Grain'), ratio, reloadFactor: 0.78, speedFactor: 0.85, powerFactor: 0.86 };
  }
  return { code: 'DU_DUNG', label: tr('ar.g.ok', 'Steady'), ratio, reloadFactor: 1, speedFactor: 1, powerFactor: 1 };
}

export function evaluateAiExperience(aiExp = 0) {
  const exp = Math.max(0, Math.floor(Number(aiExp || 0)));
  if (exp >= 9) return { exp, rank: tr('ar.ai.4', 'Master AI'), level: 4, aimSpread: 0.012, dodgeSkill: 0.94, powerFactor: 1.16 };
  if (exp >= 5) return { exp, rank: tr('ar.ai.3', 'Veteran AI'), level: 3, aimSpread: 0.025, dodgeSkill: 0.82, powerFactor: 1.11 };
  if (exp >= 2) return { exp, rank: tr('ar.ai.2', 'Seasoned AI'), level: 2, aimSpread: 0.045, dodgeSkill: 0.62, powerFactor: 1.06 };
  return { exp, rank: tr('ar.ai.1', 'Recruit AI'), level: 1, aimSpread: 0.075, dodgeSkill: 0.38, powerFactor: 1 };
}

export function computeOwnedRegionBuffs(ownerCode, allRegions = []) {
  const owned = allRegions.filter((r) => r.ownerCode === ownerCode);
  const buffCounts = { VUA_LUONG: 0, KY_MA: 0, HIEM_DIA: 0, XUONG_REN: 0, BIEN_HAI: 0 };
  for (const r of owned) {
    if (r.buff && buffCounts[r.buff] !== undefined) buffCounts[r.buff] += 1;
  }
  return {
    ownedCount: owned.length,
    buffCounts,
    grainBonus: Math.min(750, buffCounts.VUA_LUONG * 250),
    speedBonus: Math.min(0.24, buffCounts.KY_MA * 0.08),
    fortBonus: Math.min(2, buffCounts.HIEM_DIA),
    chargeBonus: Math.min(0.25, buffCounts.XUONG_REN * 0.1),
    captureBonus: Math.min(0.5, buffCounts.BIEN_HAI * 0.2),
    recoveryBonus: Math.min(2, buffCounts.BIEN_HAI),
  };
}

export function totalRegionSoldiers(region) {
  return Math.max(0, Number(region?.normalSoldiers || 0)) + Math.max(0, Number(region?.eliteSoldiers || 0));
}

export function eligibleGeneralsForRound(generals = [], roundNumber = 1, lastRoundDeployedRoles = []) {
  const restedSet = new Set(roundNumber > 1 ? lastRoundDeployedRoles : []);
  return generals.map((general) => {
    if (general.status === 'HY_SINH' || general.lives <= 0) {
      return { ...general, eligible: false, reason: tr('ar.e.dead', 'Fallen permanently') };
    }
    if (general.status === 'BAT_SONG' || general.capturedBy) {
      return { ...general, eligible: false, reason: tr('ar.e.cap', 'Captured', { n: ARENA_CONSTANTS.RANSOM_COST_SOLDIERS }) };
    }
    if (general.status === 'TRONG_THUONG' || Number(general.injuredBattlesLeft || 0) > 0) {
      return { ...general, eligible: false, reason: tr('ar.e.inj', 'Recovering') };
    }
    if (restedSet.has(general.role)) {
      return { ...general, eligible: false, reason: tr('ar.e.rest', 'Resting', { r: roundNumber, p: roundNumber - 1 }) };
    }
    return { ...general, eligible: true, reason: tr('ar.e.ok', 'Ready') };
  });
}

export function applyGeneralDamage(general) {
  const nextLives = Math.max(0, Number(general.lives ?? 2) - 1);
  if (nextLives >= 1) {
    return {
      ...general,
      lives: 1,
      status: 'TRONG_THUONG',
      injuredBattlesLeft: 1,
    };
  }
  return {
    ...general,
    lives: 0,
    status: 'HY_SINH',
    injuredBattlesLeft: 0,
  };
}

export function recoverGeneralsAfterBattle(generals = []) {
  return generals.map((g) => {
    if (g.status === 'TRONG_THUONG' && Number(g.injuredBattlesLeft || 0) > 0) {
      const next = Number(g.injuredBattlesLeft) - 1;
      return { ...g, injuredBattlesLeft: next, status: next <= 0 ? 'SAN_SANG' : 'TRONG_THUONG' };
    }
    return g;
  });
}

export function calculatePostBattleRecovery({ enemyTroopsKnocked = 0, chuCongSurvived = false, currentTotal = 0, random = Math.random } = {}) {
  const maxEnemy = Math.max(0, Math.floor(Number(enemyTroopsKnocked || 0)));
  const randomRecovered = maxEnemy > 0 ? Math.floor(random() * (maxEnemy + 1)) : 0;
  const chuCongBonus = chuCongSurvived ? ARENA_CONSTANTS.CHU_CONG_SURVIVAL_BONUS : 0;
  const rawGain = randomRecovered + chuCongBonus;
  const room = Math.max(0, ARENA_CONSTANTS.MAX_REGION_SOLDIERS - Math.max(0, Number(currentTotal || 0)));
  return {
    randomRecovered,
    chuCongBonus,
    totalRecovered: Math.min(room, rawGain),
  };
}

export function canDeclareSurrender(nextRoundNumber) {
  return nextRoundNumber === 2 || nextRoundNumber === 3;
}

export function applySurrenderCapture(surrenderingRegion, victorRegionCode) {
  const generals = (surrenderingRegion.generals || []).map((g) => ({ ...g }));
  const target = generals.find((g) => g.role === 'DAI_TUONG' && g.status === 'SAN_SANG')
    || generals.find((g) => g.role === 'CHU_CONG' && g.status === 'SAN_SANG')
    || generals.find((g) => g.status === 'SAN_SANG');
  let capturedRole = null;
  if (target) {
    target.status = 'BAT_SONG';
    target.capturedBy = victorRegionCode;
    capturedRole = target.role;
  }
  return {
    region: { ...surrenderingRegion, generals },
    capturedRole,
    capturedName: target?.name || null,
  };
}

export function ransomCapturedGeneral(region, generalRole) {
  const cost = ARENA_CONSTANTS.RANSOM_COST_SOLDIERS;
  const available = totalRegionSoldiers(region);
  const idx = (region.generals || []).findIndex((g) => g.role === generalRole && (g.status === 'BAT_SONG' || g.capturedBy));
  if (idx < 0) return { ok: false, error: tr('ar.err.noCap', 'Not found') };
  if (available < cost + 5) return { ok: false, error: tr('ar.err.need', 'Not enough troops', { min: cost + 5, cost }) };

  let remainingCost = cost;
  let normalSoldiers = Number(region.normalSoldiers || 0);
  let eliteSoldiers = Number(region.eliteSoldiers || 0);
  const fromNormal = Math.min(normalSoldiers, remainingCost);
  normalSoldiers -= fromNormal;
  remainingCost -= fromNormal;
  if (remainingCost > 0) eliteSoldiers = Math.max(0, eliteSoldiers - remainingCost);

  const generals = region.generals.map((g, i) => (
    i === idx ? { ...g, status: 'SAN_SANG', capturedBy: null, lives: Math.max(1, g.lives || 1) } : g
  ));
  return {
    ok: true,
    cost,
    general: generals[idx],
    region: { ...region, normalSoldiers, eliteSoldiers, generals },
  };
}

export function chooseAiItems(random = Math.random) {
  const priority = ['KHIEN_KIEN_CO', 'PHAN_KICH', 'NHIEU_LOAN', 'HOA_CONG', 'TIEP_VIEN_NHANH', 'BAO_HO_TUONG', 'DIEM_BAN_CHUAN_XAC'];
  const pool = [...priority].sort((a, b) => (priority.indexOf(a) - priority.indexOf(b)) + (random() - 0.5) * 3.2);
  return pool.slice(0, ARENA_CONSTANTS.MAX_ITEMS_SELECTED);
}

export function chooseAiGenerals(generals, roundNumber, lastDeployed = []) {
  const eligible = eligibleGeneralsForRound(generals, roundNumber, lastDeployed).filter((g) => g.eligible);
  const order = roundNumber === 1
    ? ['DAI_TUONG', 'PHO_TUONG_1', 'TIEN_PHONG', 'PHO_TUONG_2', 'HAU_UNG', 'CHU_CONG']
    : roundNumber === 2
      ? ['PHO_TUONG_2', 'HAU_UNG', 'CHU_CONG', 'DAI_TUONG', 'PHO_TUONG_1', 'TIEN_PHONG']
      : ['DAI_TUONG', 'CHU_CONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG', 'TIEN_PHONG'];
  return eligible.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)).slice(0, 3).map((g) => g.role);
}

/**
 * AI chiến thuật mô phỏng trọn vẹn 1 trận 3 hiệp theo đúng 100% luật:
 * - Cooldown tướng giữa các hiệp
 * - 6 kỹ năng tướng (Khai Hỏa Phủ Đầu, Đỡ Đạn, Tái Định Vị, Hậu Ứng -50% tổn thất, Chủ Công +2 hồi)
 * - 7 Item bí mật (Khiên, Phản Kích, Tiếp Viện +2, Nhiễu Loạn 5s, Bảo Hộ Tướng, Hỏa Công, Điểm Bắn Chuẩn Xác)
 * - Không hồi lính giữa hiệp; có cân nhắc Đầu Hàng bảo toàn lực lượng trước Hiệp 2/3
 */
export function simulateArenaBattleAI(attackerRegion, defenderRegion, { matchupLabel = '', random = Math.random } = {}) {
  let att = structuredClone(attackerRegion);
  let def = structuredClone(defenderRegion);

  // Dưỡng thương tướng từ trận trước
  att.generals = recoverGeneralsAfterBattle(att.generals);
  def.generals = recoverGeneralsAfterBattle(def.generals);

  const attItems = chooseAiItems(random);
  const defItems = chooseAiItems(random);
  const usedItemsA = new Set();
  const usedItemsD = new Set();

  let lastGenA = [];
  let lastGenD = [];
  let attRoundWins = 0;
  let defRoundWins = 0;
  let attTotalKnocked = 0;
  let defTotalKnocked = 0;
  let surrenderedBy = null;
  let capturedGeneral = null;
  const roundLogs = [];

  for (let round = 1; round <= ARENA_CONSTANTS.ROUNDS_PER_BATTLE; round += 1) {
    const attPool = totalRegionSoldiers(att);
    const defPool = totalRegionSoldiers(def);

    // Kiểm tra quyết định Đầu Hàng Bảo Toàn Lực Lượng (chỉ trước Hiệp 2 hoặc Hiệp 3)
    if (canDeclareSurrender(round)) {
      if (attRoundWins === 0 && defRoundWins >= 1 && attPool < defPool * 0.55 && attPool >= 8 && random() < 0.55) {
        const cap = applySurrenderCapture(att, def.code);
        att = cap.region;
        surrenderedBy = att.code;
        capturedGeneral = cap.capturedName;
        roundLogs.push({ round, event: tr('arr.rl.surr', 'Surrendered', { s: att.short, n: attPool, c: cap.capturedName || tr('ar.lord', 'Commander') }) });
        break;
      }
      if (defRoundWins === 0 && attRoundWins >= 1 && defPool < attPool * 0.55 && defPool >= 8 && random() < 0.55) {
        const cap = applySurrenderCapture(def, att.code);
        def = cap.region;
        surrenderedBy = def.code;
        capturedGeneral = cap.capturedName;
        roundLogs.push({ round, event: tr('arr.rl.surr', 'Surrendered', { s: def.short, n: defPool, c: cap.capturedName || tr('ar.lord', 'Commander') }) });
        break;
      }
    }

    if (attPool <= 0 || defPool <= 0) break;

    const gensA = chooseAiGenerals(att.generals, round, lastGenA);
    const gensD = chooseAiGenerals(def.generals, round, lastGenD);
    lastGenA = gensA;
    lastGenD = gensD;

    let deployA = Math.min(attPool, Math.max(6, Math.round(attPool * (round === 3 ? 0.55 : 0.38))));
    let deployD = Math.min(defPool, Math.max(6, Math.round(defPool * (round === 3 ? 0.55 : 0.38))));

    const notes = [];
    if (attItems.includes('TIEP_VIEN_NHANH') && !usedItemsA.has('TIEP_VIEN_NHANH') && attPool >= deployA + 2) {
      deployA += 2; usedItemsA.add('TIEP_VIEN_NHANH'); notes.push(tr('arr.rl.reinf', 'Reinforce', { s: att.short }));
    }
    if (defItems.includes('TIEP_VIEN_NHANH') && !usedItemsD.has('TIEP_VIEN_NHANH') && defPool >= deployD + 2) {
      deployD += 2; usedItemsD.add('TIEP_VIEN_NHANH'); notes.push(tr('arr.rl.reinf', 'Reinforce', { s: def.short }));
    }

    // Tính hiệu suất chiến thuật hiệp: chênh lệch quân số lớn áp đảo mạnh + dư/thiếu lương + kinh nghiệm AI (không buff ảo người chơi)
    const calcPower = (region, deployed, enemyDeployed, gens, items, usedSet) => {
      const grainState = evaluateGrainStatus(region.grain, region.maxGrain);
      const aiTier = evaluateAiExperience(region.aiExp);
      const numRatio = deployed / Math.max(1, enemyDeployed);
      const superiorityScale = Math.pow(Math.max(0.45, Math.min(2.6, numRatio)), 0.45);
      let score = deployed * 1.0 * superiorityScale + Math.min(region.eliteSoldiers, 3) * 0.65 + (region.fortifications || 0) * 0.55;
      if (gens.includes('DAI_TUONG')) score += 1.8;
      if (gens.includes('TIEN_PHONG')) score += 1.1;
      if (gens.includes('PHO_TUONG_1')) score += 1.2;
      if (gens.includes('PHO_TUONG_2')) score += 1.3;
      if (items.includes('KHIEN_KIEN_CO') && !usedSet.has('KHIEN_KIEN_CO')) score += 1.0;
      if (items.includes('DIEM_BAN_CHUAN_XAC') && !usedSet.has('DIEM_BAN_CHUAN_XAC')) score += 1.1;
      if (items.includes('BAO_HO_TUONG') && !usedSet.has('BAO_HO_TUONG')) score += 0.9;
      return score * grainState.powerFactor * aiTier.powerFactor * (0.86 + random() * 0.28);
    };

    const powerA = calcPower(att, deployA, deployD, gensA, attItems, usedItemsA);
    const powerD = calcPower(def, deployD, deployA, gensD, defItems, usedItemsD);
    // Tiêu hao lương theo quân số triển khai mỗi hiệp
    att.grain = Math.max(0, Number(att.grain ?? ARENA_CONSTANTS.INITIAL_GRAIN) - deployA * 14);
    def.grain = Math.max(0, Number(def.grain ?? ARENA_CONSTANTS.INITIAL_GRAIN) - deployD * 14);
    const aWinsRound = powerA >= powerD;

    let lossA = Math.min(deployA, Math.max(1, Math.round(deployA * (aWinsRound ? 0.24 : 0.48) * (0.8 + random() * 0.4))));
    let lossD = Math.min(deployD, Math.max(1, Math.round(deployD * (aWinsRound ? 0.48 : 0.24) * (0.8 + random() * 0.4))));

    // Item Phản Kích / Hỏa Công / Nhiễu Loạn
    if (attItems.includes('PHAN_KICH') && !usedItemsA.has('PHAN_KICH') && lossA > 0) {
      lossD = Math.min(deployD, lossD + 1); usedItemsA.add('PHAN_KICH'); notes.push(tr('arr.rl.trap1', 'Trap', { a: att.short, d: def.short }));
    }
    if (defItems.includes('PHAN_KICH') && !usedItemsD.has('PHAN_KICH') && lossD > 0) {
      lossA = Math.min(deployA, lossA + 1); usedItemsD.add('PHAN_KICH'); notes.push(tr('arr.rl.trap2', 'Trap', { d: def.short, a: att.short }));
    }
    if (attItems.includes('HOA_CONG') && !usedItemsA.has('HOA_CONG')) {
      lossD = Math.min(deployD, lossD + 1); usedItemsA.add('HOA_CONG');
    }
    if (defItems.includes('HOA_CONG') && !usedItemsD.has('HOA_CONG')) {
      lossA = Math.min(deployA, lossA + 1); usedItemsD.add('HOA_CONG');
    }
    // Phó Tướng 2: Tái Định Vị (dựng lại 1 lính ngã)
    if (gensA.includes('PHO_TUONG_2') && lossA > 0) lossA = Math.max(0, lossA - 1);
    if (gensD.includes('PHO_TUONG_2') && lossD > 0) lossD = Math.max(0, lossD - 1);

    // Hậu Ứng: nếu thua hiệp → giảm 50% tổn thất lính vĩnh viễn!
    if (!aWinsRound && gensA.includes('HAU_UNG')) {
      lossA = Math.ceil(lossA * 0.5);
      notes.push(tr('arr.rl.rear', 'Saved 50%', { s: att.short }));
    }
    if (aWinsRound && gensD.includes('HAU_UNG')) {
      lossD = Math.ceil(lossD * 0.5);
      notes.push(tr('arr.rl.rear', 'Saved 50%', { s: def.short }));
    }

    // Khấu trừ tổn thất vào quân số thật của vùng (ưu tiên trừ lính thường trước)
    const deduct = (region, amount) => {
      let rem = amount;
      const fromNormal = Math.min(region.normalSoldiers, rem);
      region.normalSoldiers -= fromNormal;
      rem -= fromNormal;
      if (rem > 0) region.eliteSoldiers = Math.max(0, region.eliteSoldiers - rem);
    };
    deduct(att, lossA);
    deduct(def, lossD);

    // Xác suất tướng bên thua hiệp bị bắn ngã (mất 1 mạng)
    const hitGeneral = (region, deployedRoles, hasProtect) => {
      if (!deployedRoles.length || random() > (hasProtect ? 0.14 : 0.28)) return null;
      const picked = deployedRoles[Math.floor(random() * deployedRoles.length)];
      const idx = region.generals.findIndex((g) => g.role === picked);
      if (idx < 0) return null;
      region.generals[idx] = applyGeneralDamage(region.generals[idx]);
      return region.generals[idx];
    };
    if (!aWinsRound) {
      const hurt = hitGeneral(att, gensA, attItems.includes('BAO_HO_TUONG'));
      if (hurt) notes.push(tr('arr.rl.hurt', 'Hurt', { n: hurt.name, s: att.short, st: hurt.status === 'HY_SINH' ? tr('arr.rl.killed', 'FALLEN') : tr('arr.rl.wounded', 'wounded') }));
    } else {
      const hurt = hitGeneral(def, gensD, defItems.includes('BAO_HO_TUONG'));
      if (hurt) notes.push(tr('arr.rl.hurt', 'Hurt', { n: hurt.name, s: def.short, st: hurt.status === 'HY_SINH' ? tr('arr.rl.killed', 'FALLEN') : tr('arr.rl.wounded', 'wounded') }));
    }

    attTotalKnocked += lossD;
    defTotalKnocked += lossA;
    if (aWinsRound) attRoundWins += 1;
    else defRoundWins += 1;

    roundLogs.push({
      round,
      winner: aWinsRound ? att.code : def.code,
      lossA,
      lossD,
      gensA,
      gensD,
      notes,
    });
  }

  const winnerCode = surrenderedBy
    ? (surrenderedBy === att.code ? def.code : att.code)
    : attRoundWins > defRoundWins
      ? att.code
      : defRoundWins > attRoundWins
        ? def.code
        : attTotalKnocked >= defTotalKnocked
          ? att.code
          : def.code;

  // Hồi quân sau khi kết thúc trận (nếu không đầu hàng sớm)
  const attChuCongAlive = att.generals.some((g) => g.role === 'CHU_CONG' && g.status === 'SAN_SANG');
  const defChuCongAlive = def.generals.some((g) => g.role === 'CHU_CONG' && g.status === 'SAN_SANG');
  const recA = surrenderedBy === att.code
    ? { randomRecovered: 0, chuCongBonus: 0, totalRecovered: 0 }
    : calculatePostBattleRecovery({ enemyTroopsKnocked: attTotalKnocked, chuCongSurvived: attChuCongAlive, currentTotal: totalRegionSoldiers(att), random });
  const recD = surrenderedBy === def.code
    ? { randomRecovered: 0, chuCongBonus: 0, totalRecovered: 0 }
    : calculatePostBattleRecovery({ enemyTroopsKnocked: defTotalKnocked, chuCongSurvived: defChuCongAlive, currentTotal: totalRegionSoldiers(def), random });

  att.normalSoldiers += recA.totalRecovered;
  def.normalSoldiers += recD.totalRecovered;

  if (winnerCode === att.code) {
    att.wins += 1;
    att.aiExp = Number(att.aiExp || 0) + 1;
    att.grain = Math.min(att.maxGrain || ARENA_CONSTANTS.MAX_GRAIN, Number(att.grain || 0) + ARENA_CONSTANTS.DEPOT_RAID_GRAIN);
    def.losses += 1;
    def.ownerCode = att.ownerCode;
    def.color = att.color;
  } else {
    def.wins += 1;
    def.aiExp = Number(def.aiExp || 0) + 1;
    def.grain = Math.min(def.maxGrain || ARENA_CONSTANTS.MAX_GRAIN, Number(def.grain || 0) + ARENA_CONSTANTS.DEPOT_RAID_GRAIN);
    att.losses += 1;
    att.ownerCode = def.ownerCode;
    att.color = def.color;
  }

  return {
    matchupLabel,
    winnerCode,
    winnerName: winnerCode === att.code ? att.name : def.name,
    loserCode: winnerCode === att.code ? def.code : att.code,
    loserName: winnerCode === att.code ? def.name : att.name,
    score: `${attRoundWins}–${defRoundWins}`,
    surrenderedBy,
    capturedGeneral,
    recovery: { attacker: recA, defender: recD },
    attackerAfter: att,
    defenderAfter: def,
    roundLogs,
    summary: surrenderedBy
      ? tr('arr.log.surr', 'Won by surrender', { p: matchupLabel ? `${matchupLabel}: ` : '', w: winnerCode === att.code ? att.short : def.short, c: capturedGeneral || tr('ar.lord', 'Commander') })
      : tr('arr.log.win', 'Victory', { p: matchupLabel ? `${matchupLabel}: ` : '', w: winnerCode === att.code ? att.short : def.short, a: attRoundWins, d: defRoundWins, k: winnerCode === att.code ? attTotalKnocked : defTotalKnocked, r: winnerCode === att.code ? recA.totalRecovered : recD.totalRecovered }),
  };
}
