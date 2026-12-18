import { reactive, watch } from 'vue';
import {
  CAMPAIGN_ECONOMY,
  CAMPAIGN_STAGES,
  CAMPAIGN_STAGE_BY_ID,
  computeCampaignPlayerBonuses,
  getGeneralUpgradeCost,
  getTroopUpgradeCost,
} from '../data/campaign.data.js';
import { useAuthStore } from './auth.store.js';

const STORAGE_PREFIX = 'tts_campaign_save_v1_';

export const GENERAL_ROLE_META = Object.freeze({
  CHU_CONG: { role: 'CHU_CONG', title: 'Chủ Công', badge: '👑', color: '#f2c14e', focus: 'Tăng buff toàn quân & hồi phục hậu phương' },
  DAI_TUONG: { role: 'DAI_TUONG', title: 'Đại Tướng', badge: '⚔️', color: '#e65a4f', focus: 'Tăng sức công & sát thương công thành' },
  TIEN_PHONG: { role: 'TIEN_PHONG', title: 'Tiên Phong', badge: '🐎', color: '#e89543', focus: 'Tăng tốc độ hành quân & đột kích cánh' },
  PHO_TUONG_1: { role: 'PHO_TUONG_1', title: 'Phó Tướng 1', badge: '🛡️', color: '#52a8d8', focus: 'Tăng sức thủ & độ bền tường thành' },
  PHO_TUONG_2: { role: 'PHO_TUONG_2', title: 'Phó Tướng 2', badge: '♻️', color: '#59c484', focus: 'Tăng tỷ lệ cứu thương & hồi sinh binh sĩ' },
  HAU_UNG: { role: 'HAU_UNG', title: 'Hậu Ứng', badge: '🏕️', color: '#b07ee0', focus: 'Giảm tổn thất & tăng kho quân dự bị' },
});

/**
 * Bảng chi phí nâng cấp tăng dần (Lv 1 -> Lv 10) tính trực tiếp từ campaign.data.js,
 * đảm bảo khớp 100% với tổng rewardGold mỗi chương (460 / 1.540 / 1.850 / 5.660 / 12.650).
 */
export const UPGRADE_COST_TABLE = Object.freeze(
  Array.from({ length: CAMPAIGN_ECONOMY.maxLevel - 1 }, (_, idx) => {
    const fromLevel = idx + 1;
    const toLevel = idx + 2;
    return Object.freeze({
      fromLevel,
      toLevel,
      troopCost: getTroopUpgradeCost(fromLevel),
      generalCost: getGeneralUpgradeCost(fromLevel),
    });
  }),
);

function createDefaultUpgrades() {
  return {
    troops: {
      attack: 1,
      defense: 1,
      regen: 1,
    },
    generals: Object.fromEntries(
      CAMPAIGN_ECONOMY.generalUpgrade.roles.map((role) => [role, 1]),
    ),
  };
}

function getStorageKey(userId) {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

function clampLevel(val) {
  return Math.max(1, Math.min(CAMPAIGN_ECONOMY.maxLevel, Math.floor(Number(val) || 1)));
}

function normalizeSave(raw) {
  const defaults = createDefaultUpgrades();
  if (!raw || typeof raw !== 'object') {
    return { gold: 0, clearedStages: [], stageStars: {}, upgrades: defaults };
  }
  const clearedStages = Array.isArray(raw.clearedStages)
    ? Array.from(new Set(raw.clearedStages.filter((id) => Boolean(CAMPAIGN_STAGE_BY_ID[id]))))
    : [];
  const stageStars = {};
  if (raw.stageStars && typeof raw.stageStars === 'object') {
    for (const [id, st] of Object.entries(raw.stageStars)) {
      if (CAMPAIGN_STAGE_BY_ID[id]) stageStars[id] = Math.max(1, Math.min(3, Math.floor(Number(st) || 1)));
    }
  }
  const upgrades = {
    troops: {
      attack: clampLevel(raw.upgrades?.troops?.attack),
      defense: clampLevel(raw.upgrades?.troops?.defense),
      regen: clampLevel(raw.upgrades?.troops?.regen),
    },
    generals: Object.fromEntries(
      CAMPAIGN_ECONOMY.generalUpgrade.roles.map((role) => [
        role,
        clampLevel(raw.upgrades?.generals?.[role]),
      ]),
    ),
  };
  return {
    gold: Math.max(0, Math.floor(Number(raw.gold) || 0)),
    clearedStages,
    stageStars,
    upgrades,
  };
}

function loadSave(userId) {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    return normalizeSave(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeSave(null);
  }
}

function writeSave(userId, payload) {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(payload));
  } catch { /* ignore */ }
}

const auth = useAuthStore();
let currentOwnerId = auth.user?.id || 'guest';
const initial = loadSave(currentOwnerId);

function hasAffordableUpgrade(gold, upgrades) {
  for (const key of Object.keys(upgrades.troops)) {
    const cost = getTroopUpgradeCost(upgrades.troops[key]);
    if (cost !== null && gold >= cost) return true;
  }
  for (const role of Object.keys(upgrades.generals)) {
    const cost = getGeneralUpgradeCost(upgrades.generals[role]);
    if (cost !== null && gold >= cost) return true;
  }
  return false;
}

const state = reactive({
  gold: initial.gold,
  clearedStages: initial.clearedStages,
  stageStars: initial.stageStars,
  upgrades: initial.upgrades,
  bonuses: computeCampaignPlayerBonuses(initial.upgrades),
  canAffordAny: hasAffordableUpgrade(initial.gold, initial.upgrades),
  lastMessage: '',
  lastError: '',

  syncDerived() {
    state.bonuses = computeCampaignPlayerBonuses(state.upgrades);
    state.canAffordAny = hasAffordableUpgrade(state.gold, state.upgrades);
  },

  persist() {
    state.syncDerived();
    writeSave(currentOwnerId, {
      gold: state.gold,
      clearedStages: state.clearedStages,
      stageStars: state.stageStars,
      upgrades: state.upgrades,
    });
  },

  reloadForUser(userId = auth.user?.id || 'guest') {
    currentOwnerId = userId || 'guest';
    const next = loadSave(currentOwnerId);
    state.gold = next.gold;
    state.clearedStages = next.clearedStages;
    state.stageStars = next.stageStars;
    state.upgrades = next.upgrades;
    state.lastMessage = '';
    state.lastError = '';
    state.syncDerived();
  },

  getTroopCost(key) {
    return getTroopUpgradeCost(state.upgrades.troops[key] || 1);
  },

  getGeneralCost(role) {
    return getGeneralUpgradeCost(state.upgrades.generals[role] || 1);
  },

  upgradeTroop(key) {
    state.lastError = '';
    state.lastMessage = '';
    const meta = CAMPAIGN_ECONOMY.troopUpgrades[key];
    if (!meta) return { ok: false, message: 'Loại nâng cấp không hợp lệ.' };

    const cur = state.upgrades.troops[key] || 1;
    const cost = getTroopUpgradeCost(cur);
    if (cost === null) {
      state.lastError = `${meta.name} đã đạt cấp tối đa (${CAMPAIGN_ECONOMY.maxLevel}).`;
      return { ok: false, message: state.lastError };
    }
    if (state.gold < cost) {
      state.lastError = `Cần ${cost.toLocaleString('vi-VN')} vàng để nâng ${meta.name}.`;
      return { ok: false, message: state.lastError };
    }

    state.gold -= cost;
    state.upgrades.troops[key] = cur + 1;
    state.persist();
    state.lastMessage = `Đã nâng ${meta.name} lên Lv.${cur + 1}!`;
    return { ok: true, level: cur + 1, cost };
  },

  upgradeGeneral(role) {
    state.lastError = '';
    state.lastMessage = '';
    const meta = GENERAL_ROLE_META[role];
    if (!meta) return { ok: false, message: 'Võ tướng không hợp lệ.' };

    const cur = state.upgrades.generals[role] || 1;
    const cost = getGeneralUpgradeCost(cur);
    if (cost === null) {
      state.lastError = `${meta.title} đã đạt cấp tối đa (${CAMPAIGN_ECONOMY.maxLevel}).`;
      return { ok: false, message: state.lastError };
    }
    if (state.gold < cost) {
      state.lastError = `Cần ${cost.toLocaleString('vi-VN')} vàng để huấn luyện ${meta.title}.`;
      return { ok: false, message: state.lastError };
    }

    state.gold -= cost;
    state.upgrades.generals[role] = cur + 1;
    state.persist();
    state.lastMessage = `Đã huấn luyện ${meta.title} lên Lv.${cur + 1}!`;
    return { ok: true, level: cur + 1, cost };
  },

  recordStageVictory(stageId, stars = 3) {
    const stage = CAMPAIGN_STAGE_BY_ID[stageId];
    if (!stage) return { ok: false, earnedGold: 0 };

    const safeStars = Math.max(1, Math.min(3, Math.floor(Number(stars) || 1)));
    const isFirstClear = !state.clearedStages.includes(stageId);
    const starBonus = CAMPAIGN_ECONOMY.starBonusRatio[safeStars] || 0;
    const earnedGold = isFirstClear
      ? Math.round(stage.rewardGold * (1 + starBonus))
      : Math.round(stage.rewardGold * CAMPAIGN_ECONOMY.replayGoldRatio);

    if (isFirstClear) {
      state.clearedStages.push(stageId);
    }
    state.stageStars[stageId] = Math.max(state.stageStars[stageId] || 0, safeStars);
    state.gold += earnedGold;
    state.persist();

    return {
      ok: true,
      isFirstClear,
      earnedGold,
      stars: safeStars,
      totalCleared: state.clearedStages.length,
      totalStages: CAMPAIGN_STAGES.length,
    };
  },

  resetProgress() {
    state.gold = 0;
    state.clearedStages = [];
    state.stageStars = {};
    state.upgrades = createDefaultUpgrades();
    state.lastMessage = 'Đã đặt lại toàn bộ tiến trình chiến dịch.';
    state.lastError = '';
    state.persist();
  },
});

watch(
  () => auth.user?.id,
  (nextId) => {
    state.reloadForUser(nextId || 'guest');
  },
);

export function useCampaignStore() {
  return state;
}
