import { reactive } from 'vue';
import api, { apiError } from '../api/axios.js';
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
      state.applyProfile(data);
      return data;
    } catch (err) {
      state.error = apiError(err, 'Không thể tải dữ liệu Quân Doanh từ máy chủ.');
      throw err;
    } finally {
      state.loading = false;
    }
  },

  async syncCampaignFromLocal() {
    try {
      const { data } = await api.put('/player/campaign', {
        gold: campaign.gold,
        clearedStages: campaign.clearedStages,
        stageStars: campaign.stageStars,
        troopUpgrades: campaign.upgrades.troops,
      });
      state.applyProfile(data);
    } catch { /* ignore */ }
  },

  async renameGeneral(role, name) {
    state.busy = true;
    state.clearFeedback();
    try {
      const { data } = await api.patch(`/player/generals/${encodeURIComponent(role)}/rename`, { name });
      state.applyProfile(data.profile);
      state.notice = `Đã đổi danh hiệu tướng thành "${name}".`;
      return data.profile;
    } catch (err) {
      state.error = apiError(err, 'Không thể đổi tên tướng.');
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
      state.notice = `Đã nâng cấp tướng lên Lv.${data.level} (-${Number(data.cost || 0).toLocaleString('vi-VN')} vàng).`;
      return data;
    } catch (err) {
      state.error = apiError(err, 'Không thể nâng cấp tướng.');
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
      state.notice = replaceSkillId ? 'Đã đổi kỹ năng tướng thành công!' : 'Đã học kỹ năng tướng mới!';
      return data;
    } catch (err) {
      state.error = apiError(err, 'Không thể học kỹ năng cho tướng.');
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
      state.notice = `Đã nâng cấp binh chủng lên Lv.${data.level} (-${Number(data.cost || 0).toLocaleString('vi-VN')} vàng).`;
      return data;
    } catch (err) {
      state.error = apiError(err, 'Không thể nâng cấp binh chủng.');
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
      state.notice = replaceSkillId ? 'Đã đổi kỹ năng binh chủng thành công!' : 'Đã học kỹ năng binh chủng mới!';
      return data;
    } catch (err) {
      state.error = apiError(err, 'Không thể học kỹ năng cho binh chủng.');
      throw err;
    } finally {
      state.busy = false;
    }
  },
});

export function useArmyStore() {
  return state;
}
