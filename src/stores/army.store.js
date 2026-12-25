import { reactive } from 'vue';
import api, { apiError } from '../api/axios.js';
import { t } from '../i18n/index.js';
import { createDefaultCitadelUpgrades } from '../data/campaign.data.js';
import { GENERAL_HERO_BY_ID } from '../data/generalsRoster.data.js';
import { useCampaignStore } from './campaign.store.js';

const campaign = useCampaignStore();

const state = reactive({
  loading: false,
  busy: false,
  loaded: false,
  error: '',
  notice: '',
  gold: 0,
  unlockedChapters: 1,
  clearedStages: [],
  generals: [],
  units: [],
  ownedHeroes: [],
  heroWallet: {
    recruitOrders: 0,
    chests: 0,
    universalShards: 0,
    forgeStones: 0,
    pitySr: 0,
    pityUr: 0,
    lastEventClaimDate: null,
    canClaimDailyEvent: false,
  },
  citadelUpgrades: createDefaultCitadelUpgrades(),
  unlocked: {
    clearedChapters: 0,
    generals: [],
    units: ['INFANTRY', 'ARCHER'],
    outposts: [],
    features: [],
    skillTier: 0,
    maxSkillSlots: 0,
  },

  applyProfile(profile) {
    if (!profile) return;
    state.gold = Number(profile.campaign?.gold ?? 0);
    state.unlockedChapters = Number(profile.campaign?.unlockedChapters ?? 1);
    state.clearedStages = Array.isArray(profile.campaign?.clearedStages) ? profile.campaign.clearedStages : [];
    state.generals = Array.isArray(profile.generals) ? profile.generals : [];
    state.units = Array.isArray(profile.units) ? profile.units : [];
    if (Array.isArray(profile.ownedHeroes)) {
      state.ownedHeroes = profile.ownedHeroes;
    }
    if (profile.heroWallet && typeof profile.heroWallet === 'object') {
      state.heroWallet = {
        ...state.heroWallet,
        ...profile.heroWallet,
      };
    }
    if (profile.campaign?.citadelUpgrades) {
      state.citadelUpgrades = {
        ...createDefaultCitadelUpgrades(),
        ...profile.campaign.citadelUpgrades,
      };
      campaign.upgrades.citadel = { ...state.citadelUpgrades };
    }
    if (profile.unlocked) state.unlocked = profile.unlocked;
    state.loaded = true;

    // Đồng bộ vàng & ải đã thắng sang campaign.store.js để bản đồ hiển thị khớp
    campaign.gold = state.gold;
    campaign.clearedStages = [...state.clearedStages];
    if (profile.campaign?.stageStars) {
      campaign.stageStars = { ...profile.campaign.stageStars };
    }
    if (profile.campaign?.troopUpgrades) {
      campaign.upgrades.troops = {
        ...campaign.upgrades.troops,
        ...profile.campaign.troopUpgrades,
      };
    }
    for (const g of state.generals) {
      if (campaign.upgrades.generals[g.role] !== undefined) {
        campaign.upgrades.generals[g.role] = Number(g.level || 1);
      }
    }
    campaign.persist();
  },

  clearFeedback() {
    state.error = '';
    state.notice = '';
  },

  async fetchProfile() {
    state.loading = true;
    state.error = '';
    try {
      const { data } = await api.get('/player/profile');
      const serverCleared = Array.isArray(data?.campaign?.clearedStages) ? data.campaign.clearedStages : [];
      const serverGold = Number(data?.campaign?.gold ?? 0);
      // Nếu DB chưa có tiến trình chiến dịch nhưng thiết bị hiện tại đã chơi sẵn trong localStorage -> đẩy ngược lên DB để đồng bộ đa thiết bị!
      if (serverCleared.length === 0 && serverGold === 0 && (campaign.clearedStages.length > 0 || campaign.gold > 0)) {
        try {
          const { data: synced } = await api.put('/player/campaign', {
            gold: campaign.gold,
            clearedStages: campaign.clearedStages,
            stageStars: campaign.stageStars,
            troopUpgrades: campaign.upgrades.troops,
            citadelUpgrades: campaign.upgrades.citadel || state.citadelUpgrades,
          });
          state.applyProfile(synced);
          return synced;
        } catch {
          // fallback dùng dữ liệu server
        }
      }
      state.applyProfile(data);
      return data;
    } catch (err) {
      state.error = apiError(err, t('store.army.loadErr'));
      throw err;
    } finally {
      state.loading = false;
    }
  },

  resetOnLogout() {
    state.loaded = false;
    state.loading = false;
    state.busy = false;
    state.error = '';
    state.notice = '';
    state.gold = 0;
    state.unlockedChapters = 1;
    state.clearedStages = [];
    state.generals = [];
    state.units = [];
    state.ownedHeroes = [];
    state.heroWallet = {
      recruitOrders: 0,
      chests: 0,
      universalShards: 0,
      forgeStones: 0,
      pitySr: 0,
      pityUr: 0,
      lastEventClaimDate: null,
      canClaimDailyEvent: false,
    };
    state.citadelUpgrades = createDefaultCitadelUpgrades();
  },

  async syncCampaignFromLocal() {
    try {
      const { data } = await api.put('/player/campaign', {
        gold: campaign.gold,
        clearedStages: campaign.clearedStages,
        stageStars: campaign.stageStars,
        troopUpgrades: campaign.upgrades.troops,
        citadelUpgrades: state.citadelUpgrades,
      });
      state.applyProfile(data);
    } catch { /* ignore */ }
  },

  async appointGeneral(role, heroId) {
    state.busy = true;
    state.clearFeedback();
    // Optimistic update: đổi chân dung & tên tướng tức thì (0ms) để người chơi không thấy khựng chờ mạng
    const prevSnapshot = state.generals.map((g) => ({ ...g }));
    const targetGen = state.generals.find((g) => g.role === role);
    const nextHero = GENERAL_HERO_BY_ID[heroId];
    if (targetGen && nextHero) {
      const oldHeroId = targetGen.heroId;
      const otherGen = state.generals.find((g) => g.role !== role && g.heroId === heroId);
      if (otherGen && oldHeroId) {
        const oldHero = GENERAL_HERO_BY_ID[oldHeroId];
        otherGen.heroId = oldHeroId;
        if (oldHero) otherGen.customName = oldHero.name;
      }
      targetGen.heroId = heroId;
      targetGen.customName = nextHero.name;
    }
    try {
      const { data } = await api.patch(`/player/generals/${encodeURIComponent(role)}/appoint`, { heroId });
      state.applyProfile(data.profile);
      state.notice = `Đã bổ nhiệm ${data.appointedHero?.name || nextHero?.name || 'võ tướng'} đảm nhiệm chức vụ!`;
      return data.profile;
    } catch (err) {
      state.generals = prevSnapshot;
      state.error = apiError(err, 'Không thể bổ nhiệm võ tướng.');
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async renameGeneral(role, name) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.patch(`/player/generals/${encodeURIComponent(role)}/rename`, { name });
      state.applyProfile(data.profile);
      state.notice = t('store.army.renamed', { name });
      return data.profile;
    } catch (err) {
      state.error = apiError(err, t('store.army.renameErr'));
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async upgradeGeneral(role) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.post(`/player/generals/${encodeURIComponent(role)}/upgrade`);
      state.applyProfile(data.profile);
      state.notice = t('store.army.genUpgraded', { lv: data.level, cost: Number(data.cost || 0).toLocaleString() });
      return data;
    } catch (err) {
      state.error = apiError(err, t('store.army.genUpgradeErr'));
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async learnGeneralSkill(role, skillId, replaceSkillId = null) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.post(`/player/generals/${encodeURIComponent(role)}/skills`, {
        skillId,
        replaceSkillId,
      });
      state.applyProfile(data.profile);
      state.notice = replaceSkillId ? t('store.army.genSkillReplaced') : t('store.army.genSkillLearned');
      return data;
    } catch (err) {
      state.error = apiError(err, t('store.army.genSkillErr'));
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async upgradeUnit(unitId) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.post(`/player/units/${encodeURIComponent(unitId)}/upgrade`);
      state.applyProfile(data.profile);
      state.notice = t('store.army.unitUpgraded', { lv: data.level, cost: Number(data.cost || 0).toLocaleString() });
      return data;
    } catch (err) {
      state.error = apiError(err, t('store.army.unitUpgradeErr'));
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async learnUnitSkill(unitId, skillId, replaceSkillId = null) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.post(`/player/units/${encodeURIComponent(unitId)}/skills`, {
        skillId,
        replaceSkillId,
      });
      state.applyProfile(data.profile);
      state.notice = replaceSkillId ? t('store.army.unitSkillReplaced') : t('store.army.unitSkillLearned');
      return data;
    } catch (err) {
      state.error = apiError(err, t('store.army.unitSkillErr'));
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async upgradeCitadel(branchKey) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.post(`/player/citadel/${encodeURIComponent(branchKey)}/upgrade`);
      state.applyProfile(data.profile);
      state.notice = t('citadel.upgraded', { lv: data.level, cost: Number(data.cost || 0).toLocaleString() });
      return data;
    } catch (err) {
      state.error = apiError(err, t('citadel.upgradeErr'));
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async claimDailyEvent() {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.post('/player/heroes/claim-daily-event');
      if (data?.profile) state.applyProfile(data.profile);
      state.notice = '🎁 Đã nhận Quà Sự Kiện hôm nay: +2 Lệnh Chiêu Mộ, +1 Rương, +10 Đá Rèn!';
      return data;
    } catch (err) {
      state.error = apiError(err, 'Không thể nhận quà sự kiện hôm nay.');
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async openHeroChest(count = 1) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.post('/player/heroes/open-chest', { count });
      if (data?.profile) state.applyProfile(data.profile);
      return data;
    } catch (err) {
      state.error = apiError(err, 'Không thể mở rương.');
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async recruitHeroes(count = 1) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.post('/player/heroes/recruit', { count });
      if (data?.profile) state.applyProfile(data.profile);
      return data;
    } catch (err) {
      state.error = apiError(err, 'Không thể chiêu mộ võ tướng.');
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async starUpHero(heroId) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.post(`/player/heroes/${encodeURIComponent(heroId)}/star-up`);
      if (data?.profile) state.applyProfile(data.profile);
      state.notice = `⭐ Đột phá thành công lên ${data.stars}★! Thiên phú & chỉ số tăng mạnh!`;
      return data;
    } catch (err) {
      state.error = apiError(err, 'Không thể đột phá sao.');
      throw err;
    } finally {
      state.busy = false;
    }
  },

  async upgradeHeroGear(heroId, slot) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.post(`/player/heroes/${encodeURIComponent(heroId)}/upgrade-gear`, { slot });
      if (data?.profile) state.applyProfile(data.profile);
      state.notice = `⚒️ Rèn nâng bậc trang bị thành công lên Lv.${data.level}!`;
      return data;
    } catch (err) {
      state.error = apiError(err, 'Không thể rèn trang bị.');
      throw err;
    } finally {
      state.busy = false;
    }
  },
});

export function useArmyStore() {
  return state;
}
