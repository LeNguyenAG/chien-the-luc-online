/**
 * HỆ THỐNG RANK TAM QUỐC & CHẤM ĐIỂM HIỆU SUẤT (DÙNG CHUNG FE / BE)
 * - 10 bậc Rank: Sắt -> Đồng -> Vàng -> Bạch Kim -> Kim Cương -> Tinh Anh -> Cao Thủ -> Chí Tôn -> Bá Chủ -> Thiên Đế
 * - Mỗi bậc 5 sao; mỗi +1000 điểm hiệu suất (rank_points) tự thưởng thêm +1 sao.
 * - Đánh giá cuối trận: C / B / A / S / SS / SSS.
 */

import { tr } from '../i18n/runtime.js';

export const STARS_PER_TIER = 5;
export const POINTS_PER_BONUS_STAR = 1000;

export const RANK_TIERS = Object.freeze([
  { index: 0, code: 'SAT', get name() { return tr('data.rank.SAT', 'Iron'); }, icon: '⚔️', color: '#94a3b8', protectDrop: true },
  { index: 1, code: 'DONG', get name() { return tr('data.rank.DONG', 'Bronze'); }, icon: '🥉', color: '#cd7f32', protectDrop: true },
  { index: 2, code: 'VANG', get name() { return tr('data.rank.VANG', 'Gold'); }, icon: '🥇', color: '#eab308', protectDrop: false },
  { index: 3, code: 'BACH_KIM', get name() { return tr('data.rank.BACH_KIM', 'Platinum'); }, icon: '💠', color: '#38bdf8', protectDrop: false },
  { index: 4, code: 'KIM_CUONG', get name() { return tr('data.rank.KIM_CUONG', 'Diamond'); }, icon: '💎', color: '#60a5fa', protectDrop: false },
  { index: 5, code: 'TINH_ANH', get name() { return tr('data.rank.TINH_ANH', 'Elite'); }, icon: '🔮', color: '#a855f7', protectDrop: false },
  { index: 6, code: 'CAO_THU', get name() { return tr('data.rank.CAO_THU', 'Master'); }, icon: '🔥', color: '#f43f5e', protectDrop: false },
  { index: 7, code: 'CHI_TON', get name() { return tr('data.rank.CHI_TON', 'Sovereign'); }, icon: '👑', color: '#f97316', protectDrop: false },
  { index: 8, code: 'BA_CHU', get name() { return tr('data.rank.BA_CHU', 'Overlord'); }, icon: '🐉', color: '#dc2626', protectDrop: false },
  { index: 9, code: 'THIEN_DE', get name() { return tr('data.rank.THIEN_DE', 'Celestial Emperor'); }, icon: '☀️', color: '#fde047', protectDrop: false, isTopServer: true },
]);

export const RANK_BY_CODE = Object.freeze(
  Object.fromEntries(RANK_TIERS.map((t) => [t.code, t])),
);

export const PERFORMANCE_GRADES = Object.freeze([
  { grade: 'SS', minScore: 90, get title() { return tr('data.grade.SS', 'Grand Marshal'); }, color: '#fde047', isHighGrade: true },
  { grade: 'S', minScore: 80, get title() { return tr('data.grade.S', 'Master Strategist'); }, color: '#c084fc', isHighGrade: true },
  { grade: 'A', minScore: 68, get title() { return tr('data.grade.A', 'Elite Commander'); }, color: '#38bdf8', isHighGrade: false },
  { grade: 'B', minScore: 55, get title() { return tr('data.grade.B', 'Seasoned Officer'); }, color: '#4ade80', isHighGrade: false },
  { grade: 'C', minScore: 40, get title() { return tr('data.grade.C', 'Recruit'); }, color: '#94a3b8', isHighGrade: false },
  { grade: 'D', minScore: 0, get title() { return tr('data.grade.D', 'Needs Work'); }, color: '#f87171', isHighGrade: false },
]);

export function getRankTierByIndex(index = 0) {
  const safe = Math.max(0, Math.min(RANK_TIERS.length - 1, Math.floor(Number(index) || 0)));
  return RANK_TIERS[safe];
}

export function getRankTier(tierCodeOrIndex) {
  if (typeof tierCodeOrIndex === 'number') return getRankTierByIndex(tierCodeOrIndex);
  if (RANK_BY_CODE[tierCodeOrIndex]) return RANK_BY_CODE[tierCodeOrIndex];
  return RANK_TIERS[0];
}

export function getGradeMeta(grade = 'B') {
  if (grade === 'SSS') return PERFORMANCE_GRADES[0];
  return PERFORMANCE_GRADES.find((g) => g.grade === grade) || PERFORMANCE_GRADES[3];
}

/**
 * Tính điểm hiệu suất tương đối (0..100) và xếp hạng SS / S / A / B / C / D.
 * - K/D lính: 0–30đ
 * - Tỷ lệ chiếm thành: 0–25đ
 * - Hiệu quả phá công thành: 0–15đ
 * - Hậu cần / vận lương: 0–10đ
 * - Kết quả & tốc độ trận: 0–20đ
 * - Ràng buộc:
 *   * SS: >= 90, Thắng & K/D >= 1.5
 *   * S:  >= 80 & Thắng
 *   * Thua: tối đa B (hoặc A nếu cực nổi trội: score >= 76 & K/D >= 1.25)
 */
export function evaluateMatchPerformance({
  result = 'lose',
  durationSec = 300,
  troopsKilled = 0,
  troopsLost = 0,
  siegeKilled = 0,
  citiesCaptured = 0,
  foodSent = 0,
  totalCitiesChanged = null,
  enemySiegeKilled = 0,
} = {}) {
  const won = result === 'win';
  const isDraw = result === 'draw';
  const killed = Math.max(0, Number(troopsKilled) || 0);
  const lost = Math.max(0, Number(troopsLost) || 0);
  const siege = Math.max(0, Number(siegeKilled) || 0);
  const eSiege = Math.max(0, Number(enemySiegeKilled) || 0);
  const cities = Math.max(0, Number(citiesCaptured) || 0);
  const food = Math.max(0, Number(foodSent) || 0);
  const dur = Math.max(1, Number(durationSec) || 60);

  // 1. K/D lính (0–30đ)
  const kd = killed / Math.max(lost, 1);
  const kdPoints = killed === 0 && lost === 0
    ? 8
    : Math.min(30, Math.round((Math.min(kd, 3.0) / 3.0) * 26 + Math.min(1, killed / 50) * 4));

  // 2. Tỷ lệ chiếm thành tương đối (0–25đ)
  const totalChanges = totalCitiesChanged !== null && totalCitiesChanged !== undefined
    ? Math.max(cities, Number(totalCitiesChanged) || 0)
    : 0;
  const captureShare = totalChanges > 0
    ? Math.min(1, cities / totalChanges)
    : Math.min(1, cities / Math.max(3, cities + (won ? 1 : 3)));
  const cityPoints = Math.min(25, Math.round(captureShare * 20 + Math.min(cities, 5)));

  // 3. Tỷ lệ phá pháo / công thành so với đối thủ (0–15đ)
  let siegePoints = 6;
  if (siege + eSiege > 0) {
    siegePoints = Math.round((siege / (siege + eSiege)) * 15);
  } else if (siege > 0) {
    siegePoints = Math.min(15, siege * 5);
  }

  // 4. Hiệu quả vận lương / hậu cần (0–10đ)
  const logisticsPoints = food > 0 ? Math.min(10, Math.round(4 + Math.min(food / 800, 1) * 6)) : 3;

  // 5. Kết quả & nhịp độ trận (0–20đ)
  let tempoPoints = 0;
  if (won) {
    const speedRatio = Math.max(0, 1 - Math.max(0, dur - 180) / 720);
    tempoPoints = Math.round(12 + speedRatio * 8);
  } else if (isDraw) {
    tempoPoints = 8;
  } else {
    tempoPoints = dur >= 300 ? Math.min(4, Math.round(dur / 300)) : 0;
  }

  const score = Math.max(0, Math.min(100, Math.round(kdPoints + cityPoints + siegePoints + logisticsPoints + tempoPoints)));

  let grade = 'D';
  if (won && score >= 90 && kd >= 1.5) grade = 'SS';
  else if (won && score >= 80) grade = 'S';
  else if (score >= 68) {
    if (!won && !isDraw) grade = score >= 76 && kd >= 1.25 ? 'A' : 'B';
    else grade = 'A';
  } else if (score >= 55) grade = 'B';
  else if (score >= 40) grade = 'C';
  else grade = 'D';

  const gradeObj = getGradeMeta(grade);

  return {
    score,
    maxScore: 100,
    grade: gradeObj.grade,
    gradeTitle: gradeObj.title,
    gradeColor: gradeObj.color,
    isHighGrade: gradeObj.isHighGrade,
    breakdown: {
      kd: Math.round(kd * 100) / 100,
      kdPoints,
      cityPoints,
      siegePoints,
      logisticsPoints,
      tempoPoints,
    },
  };
}

/**
 * Tính thay đổi sao & điểm tinh anh (rank_points) sau 1 trận và trả về bậc Rank mới.
 * - Thắng đơn (1–2 người): +1 sao (+1 thêm nếu SSS)
 * - Thắng đội (3–4 người): +2 sao
 * - Thắng đại chiến (5–6 người): +2 sao (+1 thêm nếu SS/SSS)
 * - Thua: -1 sao (được bảo hộ không trừ sao ở Sắt/Đồng; đạt SS/SSS khi thua được miễn trừ sao!)
 * - Mỗi +1000 điểm tinh anh (rank_points) tự động thưởng thêm +1 sao.
 */
export function applyRankMatchDelta(currentRank = {}, { result = 'lose', performanceScore = 0, performanceGrade = 'B', teamSize = 1 } = {}) {
  const curTierObj = getRankTier(currentRank.rankTier ?? currentRank.rank_tier ?? 0);
  let tierIdx = curTierObj.index;
  let stars = Math.max(0, Math.floor(Number(currentRank.rankStars ?? currentRank.rank_stars ?? 0)));
  let points = Math.max(0, Math.floor(Number(currentRank.rankPoints ?? currentRank.rank_points ?? 0)));
  const prevPeakObj = getRankTier(currentRank.peakRank ?? currentRank.peak_rank ?? curTierObj.index);
  let peakIdx = Math.max(prevPeakObj.index, tierIdx);

  const won = result === 'win';
  const isDraw = result === 'draw';
  const size = Math.max(1, Math.min(6, Math.floor(Number(teamSize) || 1)));
  const isHigh = ['S', 'SS', 'SSS'].includes(performanceGrade);

  let baseStarsDelta = 0;
  if (won) {
    if (size >= 5) baseStarsDelta = ['SS', 'SSS'].includes(performanceGrade) ? 3 : 2;
    else if (size >= 3) baseStarsDelta = 2;
    else baseStarsDelta = performanceGrade === 'SSS' ? 2 : 1;
  } else if (isDraw) {
    baseStarsDelta = 0;
  } else {
    const protectedByRank = curTierObj.protectDrop;
    const protectedBySkill = ['SS', 'SSS'].includes(performanceGrade);
    baseStarsDelta = (protectedByRank || protectedBySkill) ? 0 : -1;
  }

  // Điểm tinh anh/hiệu suất tích lũy (chuẩn hóa từ thang 0..100 mới)
  const scaledScore = performanceScore <= 120 ? performanceScore * 8 : performanceScore;
  const rawPointsDelta = won
    ? Math.round(scaledScore * 0.45 + (isHigh ? 80 : 30))
    : isDraw
      ? Math.round(scaledScore * 0.25 + 20)
      : Math.round(scaledScore * (isHigh ? 0.3 : 0.14));
  const pointsDelta = Math.max(15, rawPointsDelta);

  points += pointsDelta;
  let bonusStarsFromPoints = 0;
  while (points >= POINTS_PER_BONUS_STAR) {
    points -= POINTS_PER_BONUS_STAR;
    bonusStarsFromPoints += 1;
  }

  const totalStarsDelta = baseStarsDelta + bonusStarsFromPoints;
  stars += totalStarsDelta;

  const maxTierIdx = RANK_TIERS.length - 1;

  // Lên bậc khi đủ 5 sao (trừ bậc cao nhất Thiên Đế sẽ cộng dồn sao vô hạn)
  while (stars >= STARS_PER_TIER && tierIdx < maxTierIdx) {
    stars -= STARS_PER_TIER;
    tierIdx += 1;
  }

  // Rớt bậc nếu sao < 0 (không rớt dưới Sắt 0 sao)
  while (stars < 0 && tierIdx > 0) {
    tierIdx -= 1;
    stars += STARS_PER_TIER;
  }
  if (tierIdx === 0 && stars < 0) stars = 0;

  if (tierIdx > peakIdx) peakIdx = tierIdx;

  const nextTier = getRankTierByIndex(tierIdx);
  const peakTier = getRankTierByIndex(peakIdx);

  return {
    rankTier: nextTier.code,
    rankTierIndex: nextTier.index,
    rankTierName: nextTier.name,
    rankIcon: nextTier.icon,
    rankColor: nextTier.color,
    rankStars: stars,
    rankPoints: points,
    peakRank: peakTier.code,
    starsDelta: totalStarsDelta,
    baseStarsDelta,
    bonusStarsFromPoints,
    pointsDelta,
    promoted: tierIdx > curTierObj.index,
    demoted: tierIdx < curTierObj.index,
  };
}
