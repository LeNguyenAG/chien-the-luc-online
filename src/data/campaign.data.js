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

export const CAMPAIGN_START_TERRITORY = 'NAM_MAN';

export const CAMPAIGN_ECONOMY = Object.freeze({
  replayGoldRatio: 0.35, // Thưởng vàng khi đánh lại ải đã qua (tránh farm quá dễ)
  starBonusRatio: Object.freeze({ 1: 0, 2: 0.1, 3: 0.2 }), // Thưởng thêm theo số sao
  maxLevel: 10,
  troopUpgrades: Object.freeze({
    attack: Object.freeze({
      key: 'attack',
      name: 'Cường Hóa Binh Khí',
      description: '+4% sức công khi xung trận và công thành mỗi cấp.',
      baseCost: 80,
      growth: 1.35,
      bonusPerLevel: 0.04,
      unit: 'pct',
    }),
    defense: Object.freeze({
      key: 'defense',
      name: 'Rèn Giáp & Khiên',
      description: '+4% phòng thủ thành trì và giảm thương vong mỗi cấp.',
      baseCost: 80,
      growth: 1.35,
      bonusPerLevel: 0.04,
      unit: 'pct',
    }),
    regen: Object.freeze({
      key: 'regen',
      name: 'Quân Lương & Chiêu Mộ',
      description: '+5% tốc độ hồi quân mỗi giây và +3 lính dự bị mỗi cấp.',
      baseCost: 80,
      growth: 1.35,
      bonusPerLevel: 0.05,
      reservePerLevel: 3,
      unit: 'pct',
    }),
  }),
  generalUpgrade: Object.freeze({
    name: 'Huấn Luyện Võ Tướng',
    description: '+5% hiệu lực buff tướng trú đóng & +10% tốc độ hồi phục sau trận mỗi cấp.',
    baseCost: 100,
    growth: 1.34,
    buffPerLevel: 0.05,
    recoveryPerLevel: 0.1,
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
 * Chi phí nâng cấp 1 chỉ số Lính từ `currentLevel` lên `currentLevel + 1`.
 * Bảng giá (Lv1->10): 80, 110, 150, 200, 270, 360, 480, 650, 880 (Tổng 3.180/chỉ số).
 */
export function getTroopUpgradeCost(currentLevel = 1) {
  const lv = Math.max(1, Math.floor(Number(currentLevel) || 1));
  if (lv >= CAMPAIGN_ECONOMY.maxLevel) return null;
  const { baseCost, growth } = CAMPAIGN_ECONOMY.troopUpgrades.attack;
  return Math.round((baseCost * Math.pow(growth, lv - 1)) / 10) * 10;
}

/**
 * Chi phí nâng cấp 1 Võ Tướng từ `currentLevel` lên `currentLevel + 1`.
 * Bảng giá (Lv1->10): 100, 130, 180, 240, 320, 430, 580, 780, 1040 (Tổng 3.800/tướng).
 */
export function getGeneralUpgradeCost(currentLevel = 1) {
  const lv = Math.max(1, Math.floor(Number(currentLevel) || 1));
  if (lv >= CAMPAIGN_ECONOMY.maxLevel) return null;
  const { baseCost, growth } = CAMPAIGN_ECONOMY.generalUpgrade;
  return Math.round((baseCost * Math.pow(growth, lv - 1)) / 10) * 10;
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
    name: 'Chương 1: Bình Định Nam Man',
    subtitle: 'Rừng rậm nhiệt đới · Làm quen cơ chế',
    description:
      'Thu phục các bộ lạc rời rạc nơi rừng sâu Nam Man, nắm vững điều binh, mở mật đạo và chiếm giữ Trọng Trấn.',
    primaryBiome: 'RUNG_RAM',
    recommendedTroopLevel: 1,
    recommendedGeneralLevel: 1,
    totalRewardGold: 460,
  },
  {
    id: 'CH2',
    number: 2,
    name: 'Chương 2: Mở Cõi Tây Nam',
    subtitle: 'Giao Chỉ · Ba Thục · Tây Khương · Tây Vực',
    description:
      'Vượt dãy núi hiểm trở và rừng rậm phương nam để lập căn cứ địa vững chắc; địch bắt đầu biết co cụm phòng thủ và phối hợp hai mũi.',
    primaryBiome: 'BA_THUC',
    recommendedTroopLevel: 2,
    recommendedGeneralLevel: 2,
    totalRewardGold: 1540,
  },
  {
    id: 'CH3',
    number: 3,
    name: 'Chương 3: Tranh Bá Giang Nam',
    subtitle: 'Sơn Việt · Dương Châu · Kinh Châu · Từ Châu',
    description:
      'Tiến vào thủy vực Trường Giang và cửa ngõ Đông Nam. Địa hình chia cắt buộc bạn phải tận dụng bắc cầu, mai phục và chiếm Đô Thành.',
    primaryBiome: 'GIANG_NAM',
    recommendedTroopLevel: 4,
    recommendedGeneralLevel: 3,
    totalRewardGold: 1850,
  },
  {
    id: 'CH4',
    number: 4,
    name: 'Chương 4: Bắc Phạt Trung Nguyên',
    subtitle: 'Dự · Thanh · Duyện · Lương · Tịnh · Ký Châu',
    description:
      'Đụng độ các thế lực hào hùng với thành lớn, pháo đài và tướng mạnh. Đòi hỏi đội hình chuẩn, nâng cấp đồng đều và kiểm soát lương thảo.',
    primaryBiome: 'TRUNG_NGUYEN',
    recommendedTroopLevel: 5,
    recommendedGeneralLevel: 4,
    totalRewardGold: 5660,
  },
  {
    id: 'CH5',
    number: 5,
    name: 'Chương 5: Nhất Thống Thiên Hạ',
    subtitle: 'Thảo nguyên Bắc Cương & Kinh đô Lạc Dương',
    description:
      'Dẹp yên kỵ binh thảo nguyên và tuyết lĩnh biên ải trước khi tổng công kích vào Tư Lệ — Lạc Dương để khép lại thời loạn thế.',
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
    featuredCities: ['Vĩnh Xương', 'Trang Khê'],
    biome: 'RUNG_RAM',
    name: 'Cửa Ngõ Vĩnh Xương',
    description:
      'Các trại nhỏ quanh Vĩnh Xương đang chia rẽ sau mùa mưa rừng. Hãy điều những đạo quân đầu tiên áp sát và hạ cờ đối thủ.',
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
    featuredCities: ['Điền Trì', 'Hưng Tỉ'],
    biome: 'RUNG_RAM',
    name: 'Sương Mù Điền Trì',
    description:
      'Quân thủ Điền Trì dựa vào đường rừng độc đạo để cố thủ. Mở một mật đạo mới xuyên rừng và đánh kẹp hai gọng kìm để phá vỡ phòng tuyến.',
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
    featuredCities: ['Động Bát Nạt', 'Kiến Ninh'],
    biome: 'RUNG_RAM',
    name: 'Thủ Phủ Động Bát Nạt',
    description:
      'Thủ lĩnh tối cao Nam Man tập hợp toàn bộ tàn quân tại Động Bát Nạt và Kiến Ninh. Hạ gục Trọng Trấn này để thống nhất quê nhà.',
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
    featuredCities: ['Giao Chỉ', 'Mê Linh', 'Cửu Chân'],
    biome: 'GIANG_NAM',
    name: 'Bờ Cõi Giao Chỉ',
    description:
      'Tiến quân xuống Giao Châu qua các cửa sông chằng chịt. Quân bản địa hồi quân nhanh nhờ thủy vận và rất biết phòng thủ tuyến sau.',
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
    featuredCities: ['Khu Túc', 'Tượng Lâm', 'Trà Kiệu'],
    biome: 'RUNG_RAM',
    name: 'Hải Vực Lâm Ấp',
    description:
      'Từ Giao Châu nam tiến dẹp yên vương quốc Lâm Ấp ven biển. Địch thường xuyên tung quân tập kích các thành ngoại vi để quấy rối hậu phương.',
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
    featuredCities: ['Thành Đô', 'Hán Trung', 'Giang Châu'],
    biome: 'BA_THUC',
    name: 'Thục Đạo Thành Đô',
    description:
      'Đường vào Ích Châu hiểm trở như lên trời, thành trì lại hưởng lợi thế phòng thủ núi cao. Lập doanh trại dã chiến làm bàn đạp công phá Thành Đô.',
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
    featuredCities: ['Miên Trì', 'Tây Hải', 'Tùng Phan'],
    biome: 'THAO_NGUYEN',
    name: 'Kỵ Binh Tây Khương',
    description:
      'Các bộ tộc Tây Khương liên minh áp sát biên ải Ba Thục. Tốc độ hành quân cực nhanh trên thảo nguyên đòi hỏi bạn luôn giữ quân dự bị chặn đường.',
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
    featuredCities: ['Vu Điền', 'Cao Xương', 'Hà Thành'],
    biome: 'THAO_NGUYEN',
    name: 'Con Đường Tây Vực',
    description:
      'Khóa chặt sườn tây bằng việc kiểm soát các ốc đảo thương lộ Tây Vực. Đối thủ tập trung tinh binh quanh 3 thành cốt lõi rất khó bẻ gãy.',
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
    featuredCities: ['Đông Dã', 'Dương Lăng', 'Lăng Dương'],
    biome: 'RUNG_RAM',
    name: 'Sơn Địa Sơn Việt',
    description:
      'Rừng núi Sơn Việt là tấm khiên phía nam của Giang Đông. Quân địch giỏi phục kích bất ngờ khi bạn kéo quân đi quá xa căn cứ.',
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
    featuredCities: ['Kiến Nghiệp', 'Hợp Phì', 'Thọ Xuân'],
    biome: 'GIANG_NAM',
    name: 'Thủy Chiến Kiến Nghiệp',
    description:
      'Hạ gục trung tâm phồn hoa Dương Châu. Hỏa lực nỏ liên châu tại Hợp Phì và thủy binh Kiến Nghiệp sẽ liên tục chi viện lẫn nhau.',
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
    featuredCities: ['Tương Dương', 'Giang Lăng', 'Xích Bích'],
    biome: 'GIANG_NAM',
    name: 'Huyết Chiến Tương Dương',
    description:
      'Kinh Châu là yết hầu bốn phương, nắm giữ chìa khóa mở đường lên Trung Nguyên. Kiểm soát Xích Bích và Giang Lăng trước khi vây ép Tương Dương.',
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
    featuredCities: ['Hạ Bì', 'Bành Thành', 'Âm Bình'],
    biome: 'TRUNG_NGUYEN',
    name: 'Yết Hầu Từ Châu',
    description:
      'Đạp bằng bình nguyên Từ Châu để mở bàn đạp phía đông bắc. Địch bố trí cự mã và công thành khí vây chặt quanh Hạ Bì.',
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
    featuredCities: ['Hứa Đô', 'Nhữ Nam', 'Tiểu Bái'],
    biome: 'TRUNG_NGUYEN',
    name: 'Bình Nguyên Hứa Đô',
    description:
      'Đặt chân vào đất Dự Châu giàu có lương thảo. Hứa Đô có tốc độ chiêu mộ cực nhanh — hãy cắt đứt các huyện thành vệ tinh trước.',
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
    featuredCities: ['Lâm Tri', 'Bắc Hải', 'Tề Quốc'],
    biome: 'TRUNG_NGUYEN',
    name: 'Bán Đảo Thanh Châu',
    description:
      'Quét sạch quân tinh nhuệ Thanh Châu bên bờ biển Đông. Địch sở hữu vũ khí rèn sắc bén và sẵn sàng tổng phản công khi bạn mất thế.',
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
    featuredCities: ['Trần Lưu', 'Định Đào', 'Nhậm Thành'],
    biome: 'TRUNG_NGUYEN',
    name: 'Ngã Tư Duyện Châu',
    description:
      'Chiến trường giao điểm của sáu châu quận. Địch điều động quân rất linh hoạt giữa Trần Lưu và Định Đào, không để lộ sơ hở lâu.',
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
    featuredCities: ['Cô Tang', 'Kim Thành', 'Ký Huyện'],
    biome: 'THAO_NGUYEN',
    name: 'Thiết Kỵ Lương Châu',
    description:
      'Phát động cánh quân tây bắc từ Ba Thục đánh vào sào huyệt thiết kỵ Lương Châu. Hãy dựng phòng tuyến chắc chắn để đỡ đợt xung phong đầu trận.',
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
    featuredCities: ['Tấn Dương', 'Thượng Đảng', 'Bình Thành'],
    biome: 'BA_THUC',
    name: 'Thái Hành Tịnh Châu',
    description:
      'Vượt dãy Thái Hành hiểm trở đánh chiếm Tấn Dương. Địa thế núi cao kết hợp tường thành dày khiến mọi đợt tấn công trực diện đều tốn kém.',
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
    featuredCities: ['Nghiệp Thành', 'Nam Dương', 'Kế'],
    biome: 'TRUNG_NGUYEN',
    name: 'Đại Bản Doanh Nghiệp Thành',
    description:
      'Pháo đài kiên cố nhất miền Hà Bắc với đại bác Đô Thành và xưởng rèn vũ khí bậc nhất. Hạ Nghiệp Thành để mở toang cánh cửa phương Bắc.',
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
    featuredCities: ['Vương Đình', 'Tây Hà', 'Kỳ Nguyện'],
    biome: 'THAO_NGUYEN',
    name: 'Thảo Nguyên Hung Nô',
    description:
      'Đội quân du mục Hung Nô dồn dập tràn xuống từ Vương Đình. Bạn phải chia quân bảo vệ nhiều hướng cùng lúc và phản công đúng nhịp.',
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
    featuredCities: ['Thịnh Lạc', 'Liễu Thành', 'Thượng Cốc'],
    biome: 'THAO_NGUYEN',
    name: 'Liên Minh Tiên Ti',
    description:
      'Liên minh Tiên Ti quy tụ hàng vạn kỵ xạ tinh nhuệ khắp phương Bắc. Tận dụng doanh trại ốc đảo để giữ quân số luôn áp đảo.',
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
    featuredCities: ['Kế Huyện', 'Tương Bình', 'Dịch Kinh'],
    biome: 'BAC_CUONG',
    name: 'Tuyết Lĩnh U Châu',
    description:
      'Bão tuyết U Châu làm chậm bước hành quân nhưng gia cố mạnh cho công sự địch. Kiên nhẫn lập trại sưởi ấm và bóc tách từng cứ điểm.',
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
    featuredCities: ['Liêu Đông', 'Liêu Tây', 'Bình Cương Thành'],
    biome: 'THAO_NGUYEN',
    name: 'Đột Kích Ô Hoàn',
    description:
      'Ô Hoàn dồn toàn lực đánh bọc hậu từ vùng Liêu Đông. Phải phản ứng nhanh, đặt cự mã đúng lúc để bẻ gãy mũi kỵ binh tinh nhuệ.',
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
    featuredCities: ['Hoàn Đô', 'Tập An', 'Lạc Lãng'],
    biome: 'BAC_CUONG',
    name: 'Hàn Địa Cao Câu Ly',
    description:
      'Thành trì cuối cùng nơi cực đông bắc phủ đầy băng tuyết. Chiếm trọn Hoàn Đô để yên ổn toàn bộ biên cương trước trận quyết chiến lịch sử.',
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
    featuredCities: ['Lạc Dương', 'Trường An', 'Đồng Quan', 'Hàm Cốc Quan'],
    biome: 'TRUNG_NGUYEN',
    name: 'Kinh Đô Lạc Dương — Nhất Thống',
    description:
      'Hai kinh đô Lạc Dương, Trường An cùng ải Đồng Quan và Hàm Cốc Quan tạo thành tử địa cuối cùng. Phá tan đại quân triều đình để thống nhất thiên hạ!',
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
