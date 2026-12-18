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
    name: 'Vựa Lương Thảo',
    icon: '🌾',
    color: '#d9b552',
    summary: '+250 lương đầu trận & hồi lương nhanh hơn khi chiếm giữ.',
    grainBonus: 250,
  },
  KY_MA: {
    code: 'KY_MA',
    name: 'Đất Kỵ Mã',
    icon: '🐎',
    color: '#e38b55',
    summary: '+10% tốc độ di chuyển nòng bắn & đạn thun bay nhanh hơn.',
    speedBonus: 0.1,
  },
  HIEM_DIA: {
    code: 'HIEM_DIA',
    name: 'Hiểm Địa Thành Quách',
    icon: '🏯',
    color: '#7fa8c9',
    summary: '+1 Công sự chắn đạn (tối đa 4) & tăng +1 HP độ bền công sự.',
    fortBonus: 1,
  },
  XUONG_REN: {
    code: 'XUONG_REN',
    name: 'Xưởng Rèn Binh Công',
    icon: '⚒️',
    color: '#c9725b',
    summary: '+12% tốc độ tụ lực bắn thun & tăng sức phá công sự.',
    chargeBonus: 0.12,
  },
  BIEN_HAI: {
    code: 'BIEN_HAI',
    name: 'Thủy Lộ Duyên Hải',
    icon: '⛵',
    color: '#4ca9bd',
    summary: '+25% tốc độ chiếm 5 Ô Trung Tuyến & +1 quân hồi sau trận.',
    captureBonus: 0.25,
    recoveryBonus: 1,
  },
});

export const ARENA_REGIONS = Object.freeze([
  { id: 1, code: 'TAY_VUC', name: 'Tây Vực', short: 'Tây Vực', color: '#a33f55', buff: 'KY_MA', neighbors: ['KHUONG', 'LUONG_CHAU'] },
  { id: 2, code: 'KHUONG', name: 'Khương', short: 'Khương', color: '#4f64b8', buff: 'KY_MA', neighbors: ['TAY_VUC', 'ICH_CHAU', 'LUONG_CHAU'] },
  { id: 3, code: 'LUONG_CHAU', name: 'Lương Châu', short: 'Lương', color: '#c74352', buff: 'KY_MA', neighbors: ['TAY_VUC', 'KHUONG', 'ICH_CHAU', 'TU_LE', 'TINH_CHAU'] },
  { id: 4, code: 'ICH_CHAU', name: 'Ích Châu', short: 'Ích', color: '#a84464', buff: 'VUA_LUONG', neighbors: ['KHUONG', 'LUONG_CHAU', 'NAM_MAN', 'GIAO_CHAU', 'KINH_CHAU'] },
  { id: 5, code: 'NAM_MAN', name: 'Nam Man', short: 'Nam Man', color: '#a13f78', buff: 'HIEM_DIA', neighbors: ['ICH_CHAU', 'GIAO_CHAU'] },
  { id: 6, code: 'LAM_AP', name: 'Lâm Ấp', short: 'Lâm Ấp', color: '#5963c4', buff: 'BIEN_HAI', neighbors: ['GIAO_CHAU'] },
  { id: 7, code: 'GIAO_CHAU', name: 'Giao Châu', short: 'Giao', color: '#3477a8', buff: 'VUA_LUONG', neighbors: ['LAM_AP', 'NAM_MAN', 'ICH_CHAU', 'KINH_CHAU', 'SON_VIET'] },
  { id: 8, code: 'SON_VIET', name: 'Sơn Việt', short: 'Sơn Việt', color: '#3a8b48', buff: 'HIEM_DIA', neighbors: ['GIAO_CHAU', 'DUONG_CHAU'] },
  { id: 9, code: 'DUONG_CHAU', name: 'Dương Châu', short: 'Dương', color: '#2d9a91', buff: 'VUA_LUONG', neighbors: ['SON_VIET', 'KINH_CHAU', 'DU_CHAU', 'TU_CHAU'] },
  { id: 10, code: 'KINH_CHAU', name: 'Kinh Châu', short: 'Kinh', color: '#bd4e32', buff: 'VUA_LUONG', neighbors: ['GIAO_CHAU', 'ICH_CHAU', 'DUONG_CHAU', 'DU_CHAU', 'TU_LE'] },
  { id: 11, code: 'DU_CHAU', name: 'Dự Châu', short: 'Dự', color: '#567f35', buff: 'VUA_LUONG', neighbors: ['KINH_CHAU', 'DUONG_CHAU', 'TU_CHAU', 'DUYEN_CHAU', 'TU_LE'] },
  { id: 12, code: 'TU_LE', name: 'Tư Lệ', short: 'Tư Lệ', color: '#b23f83', buff: 'HIEM_DIA', neighbors: ['KINH_CHAU', 'DU_CHAU', 'DUYEN_CHAU', 'TINH_CHAU', 'LUONG_CHAU'] },
  { id: 13, code: 'TINH_CHAU', name: 'Tịnh Châu', short: 'Tịnh', color: '#3d78c5', buff: 'HIEM_DIA', neighbors: ['LUONG_CHAU', 'TU_LE', 'DUYEN_CHAU', 'KY_CHAU', 'HUNG_NO'] },
  { id: 14, code: 'HUNG_NO', name: 'Hung Nô', short: 'Hung Nô', color: '#287f64', buff: 'KY_MA', neighbors: ['TINH_CHAU', 'KY_CHAU', 'TIEN_TI'] },
  { id: 15, code: 'TIEN_TI', name: 'Tiên Ti', short: 'Tiên Ti', color: '#8f45ad', buff: 'KY_MA', neighbors: ['HUNG_NO', 'KY_CHAU', 'O_HOAN'] },
  { id: 16, code: 'KY_CHAU', name: 'Ký Châu', short: 'Ký', color: '#864fc4', buff: 'XUONG_REN', neighbors: ['TINH_CHAU', 'DUYEN_CHAU', 'U_CHAU', 'HUNG_NO', 'TIEN_TI'] },
  { id: 17, code: 'U_CHAU', name: 'U Châu', short: 'U', color: '#258aa5', buff: 'BIEN_HAI', neighbors: ['KY_CHAU', 'THANH_CHAU', 'O_HOAN', 'CAO_CAU_LY'] },
  { id: 18, code: 'O_HOAN', name: 'Ô Hoàn', short: 'Ô Hoàn', color: '#c14d38', buff: 'KY_MA', neighbors: ['U_CHAU', 'TIEN_TI', 'CAO_CAU_LY'] },
  { id: 19, code: 'CAO_CAU_LY', name: 'Cao Câu Ly', short: 'Cao Câu Ly', color: '#257eaa', buff: 'BIEN_HAI', neighbors: ['U_CHAU', 'O_HOAN'] },
  { id: 20, code: 'DUYEN_CHAU', name: 'Duyện Châu', short: 'Duyện', color: '#d05a37', buff: 'XUONG_REN', neighbors: ['TU_LE', 'DU_CHAU', 'TU_CHAU', 'THANH_CHAU', 'KY_CHAU', 'TINH_CHAU'] },
  { id: 21, code: 'TU_CHAU', name: 'Từ Châu', short: 'Từ', color: '#6b5bd2', buff: 'XUONG_REN', neighbors: ['DUONG_CHAU', 'DU_CHAU', 'DUYEN_CHAU', 'THANH_CHAU'] },
  { id: 22, code: 'THANH_CHAU', name: 'Thanh Châu', short: 'Thanh', color: '#2f9b73', buff: 'XUONG_REN', neighbors: ['TU_CHAU', 'DUYEN_CHAU', 'U_CHAU'] },
]);

export const ARENA_MATCHUPS = Object.freeze([
  { id: 1, code: 'TRAN_01', label: 'Trận 01', a: 'TAY_VUC', b: 'KHUONG' },
  { id: 2, code: 'TRAN_02', label: 'Trận 02', a: 'TAY_VUC', b: 'LUONG_CHAU' },
  { id: 3, code: 'TRAN_03', label: 'Trận 03', a: 'KHUONG', b: 'LUONG_CHAU' },
  { id: 4, code: 'TRAN_04', label: 'Trận 04', a: 'KHUONG', b: 'ICH_CHAU' },
  { id: 5, code: 'TRAN_05', label: 'Trận 05', a: 'LUONG_CHAU', b: 'ICH_CHAU' },
  { id: 6, code: 'TRAN_06', label: 'Trận 06', a: 'LUONG_CHAU', b: 'TU_LE' },
  { id: 7, code: 'TRAN_07', label: 'Trận 07', a: 'LUONG_CHAU', b: 'TINH_CHAU' },
  { id: 8, code: 'TRAN_08', label: 'Trận 08', a: 'ICH_CHAU', b: 'NAM_MAN' },
  { id: 9, code: 'TRAN_09', label: 'Trận 09', a: 'ICH_CHAU', b: 'GIAO_CHAU' },
  { id: 10, code: 'TRAN_10', label: 'Trận 10', a: 'ICH_CHAU', b: 'KINH_CHAU' },
  { id: 11, code: 'TRAN_11', label: 'Trận 11', a: 'NAM_MAN', b: 'GIAO_CHAU' },
  { id: 12, code: 'TRAN_12', label: 'Trận 12', a: 'LAM_AP', b: 'GIAO_CHAU' },
  { id: 13, code: 'TRAN_13', label: 'Trận 13', a: 'GIAO_CHAU', b: 'KINH_CHAU' },
  { id: 14, code: 'TRAN_14', label: 'Trận 14', a: 'GIAO_CHAU', b: 'SON_VIET' },
  { id: 15, code: 'TRAN_15', label: 'Trận 15', a: 'SON_VIET', b: 'DUONG_CHAU' },
  { id: 16, code: 'TRAN_16', label: 'Trận 16', a: 'DUONG_CHAU', b: 'KINH_CHAU' },
  { id: 17, code: 'TRAN_17', label: 'Trận 17', a: 'DUONG_CHAU', b: 'DU_CHAU' },
  { id: 18, code: 'TRAN_18', label: 'Trận 18', a: 'DUONG_CHAU', b: 'TU_CHAU' },
  { id: 19, code: 'TRAN_19', label: 'Trận 19', a: 'KINH_CHAU', b: 'DU_CHAU' },
  { id: 20, code: 'TRAN_20', label: 'Trận 20', a: 'KINH_CHAU', b: 'TU_LE' },
  { id: 21, code: 'TRAN_21', label: 'Trận 21', a: 'DU_CHAU', b: 'TU_CHAU' },
  { id: 22, code: 'TRAN_22', label: 'Trận 22', a: 'DU_CHAU', b: 'DUYEN_CHAU' },
  { id: 23, code: 'TRAN_23', label: 'Trận 23', a: 'DU_CHAU', b: 'TU_LE' },
  { id: 24, code: 'TRAN_24', label: 'Trận 24', a: 'TU_LE', b: 'DUYEN_CHAU' },
  { id: 25, code: 'TRAN_25', label: 'Trận 25', a: 'TU_LE', b: 'TINH_CHAU' },
  { id: 26, code: 'TRAN_26', label: 'Trận 26', a: 'TINH_CHAU', b: 'DUYEN_CHAU' },
  { id: 27, code: 'TRAN_27', label: 'Trận 27', a: 'TINH_CHAU', b: 'KY_CHAU' },
  { id: 28, code: 'TRAN_28', label: 'Trận 28', a: 'TINH_CHAU', b: 'HUNG_NO' },
  { id: 29, code: 'TRAN_29', label: 'Trận 29', a: 'HUNG_NO', b: 'KY_CHAU' },
  { id: 30, code: 'TRAN_30', label: 'Trận 30', a: 'HUNG_NO', b: 'TIEN_TI' },
  { id: 31, code: 'TRAN_31', label: 'Trận 31', a: 'TIEN_TI', b: 'KY_CHAU' },
  { id: 32, code: 'TRAN_32', label: 'Trận 32', a: 'TIEN_TI', b: 'O_HOAN' },
  { id: 33, code: 'TRAN_33', label: 'Trận 33', a: 'KY_CHAU', b: 'DUYEN_CHAU' },
  { id: 34, code: 'TRAN_34', label: 'Trận 34', a: 'KY_CHAU', b: 'U_CHAU' },
  { id: 35, code: 'TRAN_35', label: 'Trận 35', a: 'U_CHAU', b: 'THANH_CHAU' },
  { id: 36, code: 'TRAN_36', label: 'Trận 36', a: 'U_CHAU', b: 'O_HOAN' },
  { id: 37, code: 'TRAN_37', label: 'Trận 37', a: 'U_CHAU', b: 'CAO_CAU_LY' },
  { id: 38, code: 'TRAN_38', label: 'Trận 38', a: 'O_HOAN', b: 'CAO_CAU_LY' },
  { id: 39, code: 'TRAN_39', label: 'Trận 39', a: 'DUYEN_CHAU', b: 'TU_CHAU' },
  { id: 40, code: 'TRAN_40', label: 'Trận 40', a: 'DUYEN_CHAU', b: 'THANH_CHAU' },
  { id: 41, code: 'TRAN_41', label: 'Trận 41', a: 'TU_CHAU', b: 'THANH_CHAU' },
  { id: 42, code: 'TRAN_42', label: 'Trận 42', a: 'TAY_VUC', b: 'NAM_MAN' },
  { id: 43, code: 'TRAN_43', label: 'Trận 43', a: 'LUONG_CHAU', b: 'KINH_CHAU' },
  { id: 44, code: 'TRAN_44', label: 'Trận 44', a: 'TINH_CHAU', b: 'U_CHAU' },
  { id: 45, code: 'TRAN_45', label: 'Trận 45', a: 'KY_CHAU', b: 'THANH_CHAU' },
  { id: 46, code: 'TRAN_46', label: 'Trận 46', a: 'SON_VIET', b: 'KINH_CHAU' },
  { id: 47, code: 'TRAN_47', label: 'Trận 47', a: 'LAM_AP', b: 'SON_VIET' },
  { id: 48, code: 'TRAN_48', label: 'Trận 48', a: 'CAO_CAU_LY', b: 'TIEN_TI' },
  { id: 49, code: 'TRAN_49', label: 'Trận 49', a: 'HUNG_NO', b: 'O_HOAN' },
  { id: 50, code: 'TRAN_50', label: 'Trận 50', a: 'DU_CHAU', b: 'THANH_CHAU' },
  { id: 51, code: 'TRAN_51', label: 'Trận 51', a: 'KINH_CHAU', b: 'TU_CHAU' },
  { id: 52, code: 'TRAN_52', label: 'Trận 52', a: 'TU_LE', b: 'KY_CHAU' },
]);

export const ARENA_GENERALS_CATALOG = Object.freeze({
  CHU_CONG: {
    role: 'CHU_CONG',
    title: 'Chủ Công',
    badge: '👑',
    color: '#f2c14e',
    skillName: 'Át Chủ Bài',
    description: 'Nếu Chủ Công bảo toàn mạng sống tới cuối trận (hết 3 hiệp), vùng đất chắc chắn được thưởng +2 lính hồi phục từ hậu phương.',
    activeSkill: false,
  },
  DAI_TUONG: {
    role: 'DAI_TUONG',
    title: 'Đại Tướng',
    badge: '⚔️',
    color: '#e65a4f',
    skillName: 'Khai Hỏa Phủ Đầu',
    description: 'Được phép bóp cò bắn trước 1 phát duy nhất ngay trước khi phát lệnh chiến đấu tự do của hiệp.',
    activeSkill: true,
  },
  TIEN_PHONG: {
    role: 'TIEN_PHONG',
    title: 'Tiên Phong',
    badge: '🐎',
    color: '#e89543',
    skillName: 'Đột Kích Sườn',
    description: 'Được đặt đứng lẻ loi ở vị trí góc lệch cánh để phân tán tầm ngắm và mở góc bắn chéo vào sườn đối thủ.',
    activeSkill: false,
  },
  PHO_TUONG_1: {
    role: 'PHO_TUONG_1',
    title: 'Phó Tướng 1',
    badge: '🛡️',
    color: '#52a8d8',
    skillName: 'Đỡ Đạn Vật Lý',
    description: '1 lần/hiệp lao ra che chắn trực tiếp đỡ đạn (tạo khiên chắn cho lính tinh nhuệ / đồng đội).',
    activeSkill: true,
  },
  PHO_TUONG_2: {
    role: 'PHO_TUONG_2',
    title: 'Phó Tướng 2',
    badge: '♻️',
    color: '#59c484',
    skillName: 'Tái Định Vị',
    description: '1 lần/hiệp dựng đứng lại ngay lập tức 1 lính vừa bị đối thủ bắn ngã trong hiệp.',
    activeSkill: true,
  },
  HAU_UNG: {
    role: 'HAU_UNG',
    title: 'Hậu Ứng',
    badge: '🏕️',
    color: '#b07ee0',
    skillName: 'Bảo Toàn Hậu Phương',
    description: 'Nếu thua hiệp, sự có mặt của Hậu Ứng giúp giảm 50% tổn thất lính vĩnh viễn của hiệp đó.',
    activeSkill: false,
  },
});

export const ARENA_GENERAL_ROLES = Object.freeze(Object.keys(ARENA_GENERALS_CATALOG));

export const ARENA_ITEMS_CATALOG = Object.freeze({
  KHIEN_KIEN_CO: {
    code: 'KHIEN_KIEN_CO',
    name: 'Khiên Kiên Cố',
    icon: '🛡️',
    color: '#6bb6ce',
    trigger: 'PASSIVE_FRONT',
    description: 'Đặt tấm chắn trước mặt 1 lính; đối thủ buộc phải bắn vỡ khiên trước mới bắn ngã được lính.',
  },
  PHAN_KICH: {
    code: 'PHAN_KICH',
    name: 'Phản Kích (Bẫy Chết Chùm)',
    icon: '💥',
    color: '#e65a4f',
    trigger: 'ON_FALL',
    description: 'Khi lính mang bẫy bị bắn ngã, 1 lính bất kỳ bên đối phương lập tức bị dính bẫy ngã theo.',
  },
  TIEP_VIEN_NHANH: {
    code: 'TIEP_VIEN_NHANH',
    name: 'Tiếp Viện Nhanh',
    icon: '📯',
    color: '#62c484',
    trigger: 'ROUND_START',
    description: 'Đặt thêm ngay lập tức +2 lính từ kho dự bị ra sân ngay khi bắt đầu hiệp đấu.',
  },
  NHIEU_LOAN: {
    code: 'NHIEU_LOAN',
    name: 'Nhiễu Loạn (Delay 5s)',
    icon: '⚡',
    color: '#b87ce8',
    trigger: 'ON_FALL',
    description: 'Khi bị bắn ngã, đối thủ bị phạt dừng bắn 5 giây (hoặc mất 1 lượt xả đạn), tạo khoảng trống phản công.',
  },
  BAO_HO_TUONG: {
    code: 'BAO_HO_TUONG',
    name: 'Bảo Hộ Tướng',
    icon: '🏯',
    color: '#e8b94f',
    trigger: 'ROUND_START',
    description: 'Gắn cho Tướng: xếp thêm 2 lính đứng sát hai bên che chắn hoàn toàn tầm bắn bọc sườn.',
  },
  HOA_CONG: {
    code: 'HOA_CONG',
    name: 'Hỏa Công (Sát Thương Lan)',
    icon: '🔥',
    color: '#eb7d3c',
    trigger: 'ON_FALL_OR_SHOT',
    description: 'Cú ngã/hỏa công gây va chạm cơ học làm đổ thêm 1 lính đứng cạnh.',
  },
  DIEM_BAN_CHUAN_XAC: {
    code: 'DIEM_BAN_CHUAN_XAC',
    name: 'Điểm Bắn Chuẩn Xác',
    icon: '🎯',
    color: '#f5dc78',
    trigger: 'ACTIVE_3S',
    description: 'Kích hoạt giữ góc bàn 3 giây để hiện tia ngắm chuẩn xác và tăng tốc độ đạn thun.',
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
    governorName: dbSummary?.governorName || `Thái thú ${regionMeta.short}`,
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
    return { code: 'DU_LUONG', label: 'Dư lương (Sĩ khí cao)', ratio, reloadFactor: 1.1, speedFactor: 1.04, powerFactor: 1.08 };
  }
  if (ratio < 0.3) {
    return { code: 'THIEU_LUONG', label: 'Thiếu lương (Đói quân)', ratio, reloadFactor: 0.78, speedFactor: 0.85, powerFactor: 0.86 };
  }
  return { code: 'DU_DUNG', label: 'Đủ lương', ratio, reloadFactor: 1, speedFactor: 1, powerFactor: 1 };
}

export function evaluateAiExperience(aiExp = 0) {
  const exp = Math.max(0, Math.floor(Number(aiExp || 0)));
  if (exp >= 9) return { exp, rank: 'Danh Tướng AI', level: 4, aimSpread: 0.012, dodgeSkill: 0.94, powerFactor: 1.16 };
  if (exp >= 5) return { exp, rank: 'Bách Chiến AI', level: 3, aimSpread: 0.025, dodgeSkill: 0.82, powerFactor: 1.11 };
  if (exp >= 2) return { exp, rank: 'Lão Luyện AI', level: 2, aimSpread: 0.045, dodgeSkill: 0.62, powerFactor: 1.06 };
  return { exp, rank: 'Tân Binh AI', level: 1, aimSpread: 0.075, dodgeSkill: 0.38, powerFactor: 1 };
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
      return { ...general, eligible: false, reason: 'Đã hy sinh vĩnh viễn' };
    }
    if (general.status === 'BAT_SONG' || general.capturedBy) {
      return { ...general, eligible: false, reason: `Đang bị bắt giữ (cần ${ARENA_CONSTANTS.RANSOM_COST_SOLDIERS} lính chuộc)` };
    }
    if (general.status === 'TRONG_THUONG' || Number(general.injuredBattlesLeft || 0) > 0) {
      return { ...general, eligible: false, reason: 'Đang dưỡng thương (nghỉ 1 trận)' };
    }
    if (restedSet.has(general.role)) {
      return { ...general, eligible: false, reason: `Bắt buộc nghỉ Hiệp ${roundNumber} sau khi đánh Hiệp ${roundNumber - 1}` };
    }
    return { ...general, eligible: true, reason: 'Sẵn sàng ra trận' };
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
  if (idx < 0) return { ok: false, error: 'Không tìm thấy tướng bị bắt sống.' };
  if (available < cost + 5) return { ok: false, error: `Cần tối thiểu ${cost + 5} lính để trả ${cost} lính chuộc tướng mà vẫn giữ phòng thủ.` };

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
        roundLogs.push({ round, event: `${att.short} tuyên bố ĐẦU HÀNG bảo toàn 100% quân (${attPool} lính); ${cap.capturedName || 'Chủ tướng'} bị bắt sống!` });
        break;
      }
      if (defRoundWins === 0 && attRoundWins >= 1 && defPool < attPool * 0.55 && defPool >= 8 && random() < 0.55) {
        const cap = applySurrenderCapture(def, att.code);
        def = cap.region;
        surrenderedBy = def.code;
        capturedGeneral = cap.capturedName;
        roundLogs.push({ round, event: `${def.short} tuyên bố ĐẦU HÀNG bảo toàn 100% quân (${defPool} lính); ${cap.capturedName || 'Chủ tướng'} bị bắt sống!` });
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
      deployA += 2; usedItemsA.add('TIEP_VIEN_NHANH'); notes.push(`${att.short} kích hoạt Tiếp Viện Nhanh (+2)`);
    }
    if (defItems.includes('TIEP_VIEN_NHANH') && !usedItemsD.has('TIEP_VIEN_NHANH') && defPool >= deployD + 2) {
      deployD += 2; usedItemsD.add('TIEP_VIEN_NHANH'); notes.push(`${def.short} kích hoạt Tiếp Viện Nhanh (+2)`);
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
      lossD = Math.min(deployD, lossD + 1); usedItemsA.add('PHAN_KICH'); notes.push(`${att.short} dính bẫy Phản Kích → hạ thêm 1 lính ${def.short}`);
    }
    if (defItems.includes('PHAN_KICH') && !usedItemsD.has('PHAN_KICH') && lossD > 0) {
      lossA = Math.min(deployA, lossA + 1); usedItemsD.add('PHAN_KICH'); notes.push(`${def.short} kích Phản Kích → hạ thêm 1 lính ${att.short}`);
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
      notes.push(`Hậu Ứng ${att.short} bảo toàn 50% quân`);
    }
    if (aWinsRound && gensD.includes('HAU_UNG')) {
      lossD = Math.ceil(lossD * 0.5);
      notes.push(`Hậu Ứng ${def.short} bảo toàn 50% quân`);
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
      if (hurt) notes.push(`${hurt.name} (${att.short}) ${hurt.status === 'HY_SINH' ? 'HY SINH' : 'trọng thương (nghỉ 1 trận)'}`);
    } else {
      const hurt = hitGeneral(def, gensD, defItems.includes('BAO_HO_TUONG'));
      if (hurt) notes.push(`${hurt.name} (${def.short}) ${hurt.status === 'HY_SINH' ? 'HY SINH' : 'trọng thương (nghỉ 1 trận)'}`);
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
      ? `${matchupLabel ? `${matchupLabel}: ` : ''}${winnerCode === att.code ? att.short : def.short} thắng do đối thủ đầu hàng bảo toàn lực lượng (bắt sống ${capturedGeneral || 'Chủ tướng'}).`
      : `${matchupLabel ? `${matchupLabel}: ` : ''}${winnerCode === att.code ? att.short : def.short} thắng ${attRoundWins}–${defRoundWins} (hạ ${winnerCode === att.code ? attTotalKnocked : defTotalKnocked} lính, hồi +${winnerCode === att.code ? recA.totalRecovered : recD.totalRecovered} quân).`,
  };
}
