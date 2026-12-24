import { reactive } from 'vue';
import { useAuthStore } from './auth.store.js';

export const TACTICAL_DOCTRINES = Object.freeze([
  {
    id: 'BALANCED',
    name: 'Ngũ Hành Chính Quy',
    tag: 'Cân Bằng',
    color: '#e6b85c',
    minMerit: 0,
    scrollCost: 0,
    bonus: '+6% Công · +6% Thủ · +8% Sản lượng lương',
    tradeoff: 'Không có ràng buộc bất lợi — ổn định mọi chiến trường',
    mods: { atkPct: 0.06, defPct: 0.06, grainPct: 0.08, spdPct: 0 },
  },
  {
    id: 'FIRE_ASSAULT',
    name: 'Hỏa Công Xung Phong',
    tag: 'Công Kích',
    color: '#d94d42',
    minMerit: 120,
    scrollCost: 15,
    bonus: '+14% Sức Công · +12% Sát thương công thành',
    tradeoff: 'Ràng buộc: -6% Phòng thủ tường thành',
    mods: { atkPct: 0.14, wallDmgPct: 0.12, defPct: -0.06, spdPct: 0.02 },
  },
  {
    id: 'EIGHT_TRIDER',
    name: 'Bát Quái Bàn Thạch',
    tag: 'Phòng Thủ',
    color: '#38ad82',
    minMerit: 220,
    scrollCost: 20,
    bonus: '+16% Phòng thủ · +10% Hồi phục hậu phương',
    tradeoff: 'Ràng buộc: -6% Tốc độ hành quân',
    mods: { defPct: 0.16, regenPct: 0.1, spdPct: -0.06, atkPct: 0 },
  },
  {
    id: 'LONG_SERPENT',
    name: 'Trường Xà Đột Kích',
    tag: 'Cơ Động',
    color: '#4a90d9',
    minMerit: 340,
    scrollCost: 25,
    bonus: '+15% Tốc độ hành quân · +10% Kỵ & Cung',
    tradeoff: 'Ràng buộc: -5% Giáp Bộ Binh cận chiến',
    mods: { spdPct: 0.15, rangedCavPct: 0.1, defPct: -0.05, atkPct: 0.04 },
  },
]);

export const MILITARY_RANKS = Object.freeze([
  { minMerit: 0, title: 'Tân Binh Giáo Úy', badge: 'I', color: '#9fb0c7', aura: '+0% Lực chiến cộng hưởng' },
  { minMerit: 120, title: 'Hiệu Úy Tiên Phong', badge: 'II', color: '#4fd1a5', aura: '+3% Công & Thủ toàn quân' },
  { minMerit: 280, title: 'Trung Lang Tướng', badge: 'III', color: '#62ace0', aura: '+6% Công & Thủ · +5% Lương' },
  { minMerit: 520, title: 'Chinh Tây Tướng Quân', badge: 'IV', color: '#e6b85c', aura: '+9% Công & Thủ · +8% Tốc độ' },
  { minMerit: 850, title: 'Đại Đô Đốc', badge: 'V', color: '#f07b6b', aura: '+12% Toàn chỉ số · Mở khóa mọi Trận Pháp' },
  { minMerit: 1300, title: 'Thừa Tướng Thống Lĩnh', badge: 'VI', color: '#d8b4fe', aura: '+16% Toàn chỉ số Hoàng Gia' },
]);

export const DAILY_REWARD_CAPS = Object.freeze({
  merit: 500,
  scrolls: 120,
  overflowRatio: 0.35,
});

function storageKey(userId) {
  return `tts_strategy_v1_${userId || 'guest'}`;
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function readSaved(userId) {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      const today = todayKey();
      const sameDay = parsed.dailyDate === today;
      return {
        scrolls: Math.max(0, Number(parsed.scrolls ?? 30)),
        bonusMerit: Math.max(0, Number(parsed.bonusMerit ?? 0)),
        activeDoctrineId: parsed.activeDoctrineId || 'BALANCED',
        unlockedDoctrines: Array.isArray(parsed.unlockedDoctrines) && parsed.unlockedDoctrines.length
          ? parsed.unlockedDoctrines
          : ['BALANCED'],
        lastCheckinDate: parsed.lastCheckinDate || '',
        checkinStreak: Math.max(0, Number(parsed.checkinStreak ?? 0)),
        dailyDate: today,
        dailyMeritEarned: sameDay ? Math.max(0, Number(parsed.dailyMeritEarned ?? 0)) : 0,
        dailyScrollsEarned: sameDay ? Math.max(0, Number(parsed.dailyScrollsEarned ?? 0)) : 0,
      };
    }
  } catch { /* ignore */ }
  return {
    scrolls: 30,
    bonusMerit: 0,
    activeDoctrineId: 'BALANCED',
    unlockedDoctrines: ['BALANCED'],
    lastCheckinDate: '',
    checkinStreak: 0,
    dailyDate: todayKey(),
    dailyMeritEarned: 0,
    dailyScrollsEarned: 0,
  };
}

function writeSaved(userId, data) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(data));
  } catch { /* ignore */ }
}

const auth = useAuthStore();
let ownerId = auth.user?.id || 'guest';
const init = readSaved(ownerId);

const state = reactive({
  scrolls: init.scrolls,
  bonusMerit: init.bonusMerit,
  activeDoctrineId: init.activeDoctrineId,
  unlockedDoctrines: [...init.unlockedDoctrines],
  lastCheckinDate: init.lastCheckinDate,
  checkinStreak: init.checkinStreak,
  dailyDate: init.dailyDate,
  dailyMeritEarned: init.dailyMeritEarned,
  dailyScrollsEarned: init.dailyScrollsEarned,
  feedback: '',

  ensureOwner() {
    const uid = auth.user?.id || 'guest';
    const today = todayKey();
    if (uid !== ownerId) {
      ownerId = uid;
      const loaded = readSaved(ownerId);
      state.scrolls = loaded.scrolls;
      state.bonusMerit = loaded.bonusMerit;
      state.activeDoctrineId = loaded.activeDoctrineId;
      state.unlockedDoctrines = [...loaded.unlockedDoctrines];
      state.lastCheckinDate = loaded.lastCheckinDate;
      state.checkinStreak = loaded.checkinStreak;
      state.dailyDate = loaded.dailyDate;
      state.dailyMeritEarned = loaded.dailyMeritEarned;
      state.dailyScrollsEarned = loaded.dailyScrollsEarned;
      state.feedback = '';
      return;
    }
    if (state.dailyDate !== today) {
      state.dailyDate = today;
      state.dailyMeritEarned = 0;
      state.dailyScrollsEarned = 0;
    }
  },

  persist() {
    writeSaved(ownerId, {
      scrolls: state.scrolls,
      bonusMerit: state.bonusMerit,
      activeDoctrineId: state.activeDoctrineId,
      unlockedDoctrines: state.unlockedDoctrines,
      lastCheckinDate: state.lastCheckinDate,
      checkinStreak: state.checkinStreak,
      dailyDate: state.dailyDate,
      dailyMeritEarned: state.dailyMeritEarned,
      dailyScrollsEarned: state.dailyScrollsEarned,
    });
  },

  canCheckinToday() {
    state.ensureOwner();
    return state.lastCheckinDate !== todayKey();
  },

  claimDailyCheckin() {
    state.ensureOwner();
    const today = todayKey();
    if (state.lastCheckinDate === today) {
      state.feedback = 'Hôm nay bạn đã Điểm Danh Quân Vụ rồi.';
      return { ok: false };
    }
    const nextStreak = Math.min(7, state.checkinStreak + 1);
    const scrollGain = 15 + nextStreak * 3;
    const meritGain = 35 + nextStreak * 5;
    state.checkinStreak = nextStreak;
    state.lastCheckinDate = today;
    state.scrolls += scrollGain;
    state.bonusMerit += meritGain;
    state.feedback = `Điểm danh ngày ${nextStreak}: +${scrollGain} Binh Pháp & +${meritGain} Quân Công!`;
    state.persist();
    return { ok: true, scrollGain, meritGain, streak: nextStreak };
  },

  computeMerit(army, campaign) {
    state.ensureOwner();
    const genLvSum = (army?.generals || []).reduce((s, g) => s + (g.isUnlocked ? Number(g.level || 1) * 14 : 0), 0);
    const unitLvSum = (army?.units || []).reduce((s, u) => s + (u.isUnlocked ? Number(u.level || 1) * 12 : 0), 0);
    const citLvSum = Object.values(army?.citadelUpgrades || {}).reduce((s, lv) => s + Math.max(0, Number(lv || 1) - 1) * 10, 0);
    const chapterScore = Number(army?.unlocked?.clearedChapters || 0) * 60 + (campaign?.clearedStages?.length || 0) * 12;
    return Math.round(genLvSum + unitLvSum + citLvSum + chapterScore + state.bonusMerit);
  },

  resolveRank(merit) {
    let cur = MILITARY_RANKS[0];
    let next = MILITARY_RANKS[1] || null;
    for (let i = 0; i < MILITARY_RANKS.length; i += 1) {
      if (merit >= MILITARY_RANKS[i].minMerit) {
        cur = MILITARY_RANKS[i];
        next = MILITARY_RANKS[i + 1] || null;
      }
    }
    const span = next ? Math.max(1, next.minMerit - cur.minMerit) : 1;
    const progressPct = next ? Math.min(100, Math.round(((merit - cur.minMerit) / span) * 100)) : 100;
    return { current: cur, next, progressPct };
  },

  selectDoctrine(doctrineId, currentMerit) {
    state.ensureOwner();
    const doc = TACTICAL_DOCTRINES.find((d) => d.id === doctrineId);
    if (!doc) return { ok: false };
    if (state.unlockedDoctrines.includes(doc.id)) {
      state.activeDoctrineId = doc.id;
      state.feedback = `Đã chuyển sang thế trận: ${doc.name}!`;
      state.persist();
      return { ok: true };
    }
    if (currentMerit < doc.minMerit) {
      state.feedback = `Cần đạt ${doc.minMerit} Quân Công để lĩnh ngộ ${doc.name}.`;
      return { ok: false };
    }
    if (state.scrolls < doc.scrollCost) {
      state.feedback = `Cần ${doc.scrollCost} Binh Pháp để mở khóa ${doc.name}.`;
      return { ok: false };
    }
    state.scrolls -= doc.scrollCost;
    state.unlockedDoctrines.push(doc.id);
    state.activeDoctrineId = doc.id;
    state.feedback = `Đã lĩnh ngộ & kích hoạt thế trận ${doc.name}!`;
    state.persist();
    return { ok: true };
  },

  getActiveDoctrine() {
    state.ensureOwner();
    return TACTICAL_DOCTRINES.find((d) => d.id === state.activeDoctrineId) || TACTICAL_DOCTRINES[0];
  },

  /**
   * Tính & thưởng Chiến Tích + Công Huân + Vàng + Binh Pháp sau MỌI trận đấu (Rank / Cốt truyện / Tự do / Thủy chiến / Phòng PK).
   * Cơ chế chống farm kéo dài trận (Anti-Stall & Anti-Surrender-Spam):
   * 1. Suy giảm logarit khi diệt quá nhiều lính (>300) + cân bằng theo tỷ lệ K/D hiệu dụng.
   * 2. Đường cong thời gian hình chuông: <45s giảm 0.25x; thắng nhanh 1.5–6p thưởng Thần Tốc 1.15x; >12p giảm dần 0.85x -> 0.65x -> 0.45x.
   * 3. Thắng nhận 1.0x, Hòa 0.72x, Thua 0.45x -> cố tình không win để farm sẽ lỗ nặng.
   * 4. Hạn mức ngày mềm (500 Công Huân / 120 Binh Pháp 100%, vượt mốc còn 35%) + trần cứng từng trận.
   */
  evaluateAndAwardMatchMerit({
    result = 'lose', // 'win' | 'draw' | 'lose'
    mode = 'CASUAL', // 'RANKED' | 'WORLD_PK' | 'CAMPAIGN' | 'NAVAL' | 'CASUAL'
    durationSec = 0,
    troopsKilled = 0,
    troopsLost = 0,
    siegeKilled = 0,
    citiesCaptured = 0,
    foodSent = 0,
    perfScore = 50,
  }) {
    state.ensureOwner();
    const dur = Math.max(0, Number(durationSec) || 0);
    const kills = Math.max(0, Number(troopsKilled) || 0);
    const lost = Math.max(0, Number(troopsLost) || 0);
    const siege = Math.max(0, Number(siegeKilled) || 0);
    const cities = Math.max(0, Number(citiesCaptured) || 0);
    const food = Math.max(0, Number(foodSent) || 0);
    const perf = Math.max(0, Math.min(100, Number(perfScore) || 50));

    // 1. Điểm Chiến Tích (0–100) có trần & suy giảm căn bậc hai chống farm vô hạn
    const killCore = kills <= 300 ? (kills / 300) * 18 : 18 + Math.min(9, Math.sqrt(kills - 300) * 0.35);
    const kdRatio = Math.min(2.4, kills / Math.max(45, lost));
    const kdPts = (kdRatio / 2.4) * 8;
    const combatScore = Math.min(35, killCore + kdPts);

    const objScore = Math.min(30, cities * 6.5 + siege * 3.5);
    const supplyScore = Math.min(15, Math.sqrt(food / 120) * 3.8);
    const perfPart = (perf / 100) * 20;
    const featScore = Math.max(8, Math.min(100, Math.round(combatScore + objScore + supplyScore + perfPart)));

    // 2. Đường cong thời gian chống đầu hàng sớm & chống câu giờ farm
    let timeMult = 1.0;
    let timeTag = '⚖️ Nhịp độ chuẩn (×1.0)';
    let timeTone = 'normal';
    if (dur < 45) {
      timeMult = 0.25;
      timeTag = '⚠️ Trận quá ngắn <45s (×0.25 chống farm)';
      timeTone = 'warn';
    } else if (result === 'win' && dur >= 90 && dur <= 360) {
      timeMult = 1.15;
      timeTag = '⚡ Thần Tốc thắng gọn (×1.15)';
      timeTone = 'boost';
    } else if (dur <= 720) {
      timeMult = 1.0;
      timeTag = '⚖️ Nhịp độ chuẩn (×1.0)';
      timeTone = 'normal';
    } else if (dur <= 1080) {
      timeMult = 0.85;
      timeTag = '⏱️ Trận kéo dài >12p (×0.85 chống câu giờ)';
      timeTone = 'warn';
    } else if (dur <= 1500) {
      timeMult = 0.65;
      timeTag = '⏱️ Trận kéo dài >18p (×0.65 chống câu giờ)';
      timeTone = 'warn';
    } else {
      timeMult = 0.45;
      timeTag = '🛡️ Trận kéo dài >25p (×0.45 trần chống farm)';
      timeTone = 'warn';
    }

    // 3. Hệ số kết quả & chế độ
    const resultMult = result === 'win' ? 1.0 : (result === 'draw' ? 0.72 : 0.45);
    const modeMult = mode === 'RANKED'
      ? 1.35
      : mode === 'WORLD_PK'
        ? 1.15
        : mode === 'CAMPAIGN'
          ? 1.0
          : mode === 'NAVAL'
            ? 0.95
            : 0.9;

    // 4. Quy đổi phần thưởng gốc + trần cứng mỗi trận
    const totalMult = timeMult * resultMult * modeMult;
    const rawMerit = Math.min(95, Math.max(4, Math.round((12 + featScore * 0.58) * totalMult)));
    const rawScrolls = Math.min(18, Math.max(1, Math.round((2 + featScore * 0.11) * totalMult)));
    const rawGold = Math.min(160, Math.max(8, Math.round((16 + featScore * 0.95) * totalMult)));

    // 5. Hạn mức ngày mềm (vượt 500 Công Huân / 120 Binh Pháp vẫn nhận 35%)
    const meritCapHit = state.dailyMeritEarned >= DAILY_REWARD_CAPS.merit;
    const scrollCapHit = state.dailyScrollsEarned >= DAILY_REWARD_CAPS.scrolls;
    const meritGain = meritCapHit ? Math.max(2, Math.round(rawMerit * DAILY_REWARD_CAPS.overflowRatio)) : rawMerit;
    const scrollGain = scrollCapHit ? Math.max(1, Math.round(rawScrolls * DAILY_REWARD_CAPS.overflowRatio)) : rawScrolls;
    const goldGain = meritCapHit ? Math.max(5, Math.round(rawGold * 0.5)) : rawGold;

    // Danh hiệu Chiến Tích
    let featTitle = 'Chiến Sĩ Xuất Trận';
    if (result === 'win' && dur >= 90 && dur <= 360 && featScore >= 65) featTitle = 'Thần Tốc Phá Trận';
    else if (kills >= 280 && kdRatio >= 1.5) featTitle = 'Chiến Thần Sát Địch';
    else if (cities >= 4) featTitle = 'Công Thành Lược Địa';
    else if (food >= 800) featTitle = 'Hậu Cần Mẫu Mực';
    else if (result === 'lose' && featScore >= 55) featTitle = 'Kiên Thủ Bất Khuất';
    else if (featScore >= 75) featTitle = 'Danh Tướng Bách Chiến';

    state.bonusMerit += meritGain;
    state.scrolls += scrollGain;
    state.dailyMeritEarned += meritGain;
    state.dailyScrollsEarned += scrollGain;
    state.persist();

    return {
      featScore,
      featTitle,
      meritGain,
      scrollGain,
      goldGain,
      timeMult,
      timeTag,
      timeTone,
      meritCapHit,
      dailyMeritEarned: state.dailyMeritEarned,
      dailyMeritCap: DAILY_REWARD_CAPS.merit,
    };
  },
});

export function useStrategyStore() {
  state.ensureOwner();
  return state;
}
