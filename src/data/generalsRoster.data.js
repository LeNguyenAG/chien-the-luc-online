/**
 * DÀN 12 VÕ TƯỚNG MỚI (THUẦN TÊN & NGOẠI HÌNH CỔ PHONG):
 * - Tách biệt hoàn toàn khỏi dữ liệu vùng đất cũ!
 * - Bản thân mỗi võ tướng chỉ mang Tên, Biệt Hiệu & Chân Dung Ngoại Hình.
 * - Khi người chơi mở khóa Chức Vụ (Chủ Công, Tướng Tiên Phong, Phó Tướng Thủ, Phó Tướng Cứu Thương,
 *   Hậu Cần Tướng, Đại Tướng) qua tiến trình ải Chiến Dịch và BỔ NHIỆM một võ tướng lên chức vụ đó,
 *   võ tướng đó sẽ nhận toàn bộ chỉ số, cấp độ & kỹ năng của chức vụ ấy và xuất trận!
 */

export const GENERAL_HERO_ROSTER = Object.freeze([
  {
    id: 'hero_ly_thanh_van',
    name: 'Lý Thanh Vân',
    title: 'Kim Giáp Thống Soái',
    portrait: '/assets/generals/hero_ly_thanh_van.jpg',
    accent: '#f5c451',
    bio: 'Khí độ vương giả, điềm tĩnh giữa thiên quân vạn mã.',
  },
  {
    id: 'hero_trieu_phong',
    name: 'Triệu Phong',
    title: 'Bạch Bào Kỵ Tướng',
    portrait: '/assets/generals/hero_trieu_phong.jpg',
    accent: '#93c5fd',
    bio: 'Thương ra như rồng, đơn kỵ xông pha vạn quân không đổi sắc.',
  },
  {
    id: 'hero_lam_nhu_nguyet',
    name: 'Lâm Như Nguyệt',
    title: 'Ngọc Cung Nữ Tướng',
    portrait: '/assets/generals/hero_lam_nhu_nguyet.jpg',
    accent: '#5eead4',
    bio: 'Bách phát bách trúng, trầm tĩnh giữ vững phòng tuyến.',
  },
  {
    id: 'hero_quan_thiet_son',
    name: 'Quan Thiết Sơn',
    title: 'Huyền Giáp Mãnh Tướng',
    portrait: '/assets/generals/hero_quan_thiet_son.jpg',
    accent: '#fb923c',
    bio: 'Trọng đao chấn núi, một người giữ ải vạn phu nan khai.',
  },
  {
    id: 'hero_tham_mac_vu',
    name: 'Thẩm Mặc Vũ',
    title: 'Vũ Phiến Quân Sư',
    portrait: '/assets/generals/hero_tham_mac_vu.jpg',
    accent: '#a78bfa',
    bio: 'Phe phẩy quạt lông, liệu định thế trận ngoài ngàn dặm.',
  },
  {
    id: 'hero_to_van_khanh',
    name: 'Tô Vân Khanh',
    title: 'Bạch Y Dược Sư',
    portrait: '/assets/generals/hero_to_van_khanh.jpg',
    accent: '#6ee7b7',
    bio: 'Nhân tâm tế thế, cứu thương dưỡng binh nơi tiền tuyến.',
  },
  {
    id: 'hero_ma_cuong_long',
    name: 'Mã Cuồng Long',
    title: 'Tây Lương Thiết Kỵ',
    portrait: '/assets/generals/hero_ma_cuong_long.jpg',
    accent: '#cbd5e1',
    bio: 'Phong trần biên ải, tung hoành thảo nguyên không ai cản nổi.',
  },
  {
    id: 'hero_diep_linh_nhi',
    name: 'Diệp Linh Nhi',
    title: 'Lam Y Trợ Tướng',
    portrait: '/assets/generals/hero_diep_linh_nhi.jpg',
    accent: '#67e8f9',
    bio: 'Linh hoạt mưu trí, tiếp ứng cứu nguy đúng thời khắc quyết định.',
  },
  {
    id: 'hero_duong_pha_quan',
    name: 'Dương Phá Quân',
    title: 'Công Thành Đại Tướng',
    portrait: '/assets/generals/hero_duong_pha_quan.jpg',
    accent: '#fbbf24',
    bio: 'Thiết chùy phá thành, uy danh lừng lẫy khắp trung nguyên.',
  },
  {
    id: 'hero_vuong_hoai_nam',
    name: 'Vương Hoài Nam',
    title: 'Hậu Cần Đô Đốc',
    portrait: '/assets/generals/hero_vuong_hoai_nam.jpg',
    accent: '#d6a45a',
    bio: 'Lương thảo sung túc, binh mã hậu phương không bao giờ cạn.',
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
      status: 'SAN_SANG',
      lives: 2,
      dead: false,
      level,
      skills: [],
      stationedCode: null,
    };
  });
}
