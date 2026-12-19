<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpCircle,
  Castle,
  Check,
  Coins,
  Crown,
  Dices,
  Hammer,
  Heart,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Swords,
  X,
  Zap,
} from '@lucide/vue';
import { t } from '../i18n/index.js';
import { localizeGeneralRole } from '../i18n/geo.js';
import {
  CAMPAIGN_ECONOMY,
  CITADEL_UPGRADES,
  getCitadelUpgradeCost,
  getGeneralUpgradeCost,
  getTroopUpgradeCost,
} from '../data/campaign.data.js';
import {
  GENERAL_SKILLS,
  GENERAL_UNLOCK_CHAPTER,
  SKILL_CATEGORIES,
  SKILL_ROLE_META,
  SKILL_SLOT_RULES,
  SKILL_TAG_META,
  UNIT_SKILLS,
  UNIT_TYPES,
  pickRandomRulerName,
} from '../data/warfare.data.js';
import { GENERAL_ROLE_META } from '../stores/campaign.store.js';
import { useArmyStore } from '../stores/army.store.js';
import { useCampaignStore } from '../stores/campaign.store.js';
import UpgradeModal from '../components/UpgradeModal.vue';
import LoadingState from '../components/LoadingState.vue';
import { GeneralBannerIcon, UnitIcon } from '../components/icons/index.js';

const emit = defineEmits(['back']);
const army = useArmyStore();
const campaign = useCampaignStore();

const activeTab = ref('GENERALS'); // 'GENERALS' | 'UNITS'
const nameDrafts = reactive({});
const skillPicker = ref(null); // { entityType: 'GENERAL'|'UNIT', entityId, title, equippedIds, replaceSkillId }
const pickerCategory = ref('ALL');

const maxLv = CAMPAIGN_ECONOMY.maxLevel;
const maxSlots = SKILL_SLOT_RULES.maxSlots;

const citadelCards = computed(() =>
  Object.values(CITADEL_UPGRADES).map((meta) => {
    const level = Math.max(1, Number(army.citadelUpgrades?.[meta.key] || 1));
    const maxLevel = meta.maxLevel || CAMPAIGN_ECONOMY.citadelMaxLevel;
    const cost = getCitadelUpgradeCost(meta.key, level);
    const isMax = cost === null || level >= maxLevel;
    const progressPct = Math.round(((level - 1) / Math.max(1, maxLevel - 1)) * 100);
    return {
      ...meta,
      level,
      maxLevel,
      cost,
      isMax,
      progressPct,
      canAfford: !isMax && army.gold >= cost,
    };
  }),
);

const canAffordCitadel = computed(() => citadelCards.value.some((c) => c.canAfford));

const unitCards = computed(() =>
  army.units.map((u) => {
    const meta = UNIT_TYPES[u.unitId] || {};
    const cost = getTroopUpgradeCost(u.level);
    const isMax = cost === null || u.level >= maxLv;
    const scale = 1 + (u.level - 1) * 0.06;
    return {
      ...u,
      meta,
      cost,
      isMax,
      canAfford: u.isUnlocked && !isMax && army.gold >= cost,
      scaledAttack: Math.round((meta.stats?.attack || 10) * scale),
      scaledDefense: Math.round((meta.stats?.defense || 10) * scale),
      scaledHp: Math.round((meta.stats?.hp || 100) * scale),
    };
  }),
);

const pickerSkills = computed(() => {
  if (!skillPicker.value) return [];
  const { entityType, entityId, equippedIds } = skillPicker.value;
  const source = entityType === 'GENERAL'
    ? Object.values(GENERAL_SKILLS)
    : Object.values(UNIT_SKILLS).filter((s) => s.unitId === entityId);
  const unlockedTier = Math.max(1, army.unlocked?.skillTier || 0);
  return source
    .filter((sk) => pickerCategory.value === 'ALL' || sk.category === pickerCategory.value)
    .map((sk) => ({
      ...sk,
      catMeta: SKILL_CATEGORIES[sk.category] || SKILL_CATEGORIES.ATTACK,
      roleMeta: sk.roleFocus ? SKILL_ROLE_META[sk.roleFocus] : null,
      equipped: equippedIds.includes(sk.id),
      tierLocked: sk.tier > unlockedTier,
      canAfford: army.gold >= Number(sk.learnCostGold || 0),
    }));
});

function getDraftName(g) {
  if (nameDrafts[g.role] === undefined) {
    nameDrafts[g.role] = g.customName ? localizeGeneralRole(g.customName, 'barracks', g.customName) : localizeGeneralRole(g.role, 'barracks', g.roleName);
  }
  return nameDrafts[g.role];
}

function randomizeName(g) {
  nameDrafts[g.role] = pickRandomRulerName();
}

async function saveGeneralName(g) {
  const val = String(nameDrafts[g.role] || '').trim();
  if (val.length < 2) return;
  await army.renameGeneral(g.role, val);
}

function openSkillPicker(entityType, entity, replaceSkillId = null) {
  if (!entity.isUnlocked) return;
  pickerCategory.value = 'ALL';
  skillPicker.value = {
    entityType,
    entityId: entityType === 'GENERAL' ? entity.role : entity.unitId,
    title: entityType === 'GENERAL' ? (entity.customName ? localizeGeneralRole(entity.customName, 'barracks', entity.customName) : localizeGeneralRole(entity.role, 'barracks', entity.roleName)) : (entity.meta?.name || entity.unitId),
    equippedIds: [...(entity.skills || [])],
    replaceSkillId,
  };
}

async function handlePickSkill(skill) {
  if (!skillPicker.value || skill.equipped || skill.tierLocked || !skill.canAfford) return;
  const { entityType, entityId, replaceSkillId } = skillPicker.value;
  try {
    if (entityType === 'GENERAL') {
      await army.learnGeneralSkill(entityId, skill.id, replaceSkillId);
    } else {
      await army.learnUnitSkill(entityId, skill.id, replaceSkillId);
    }
    skillPicker.value = null;
  } catch { /* error shown in banner */ }
}

function getSkillMeta(entityType, skillId) {
  return entityType === 'GENERAL' ? GENERAL_SKILLS[skillId] : UNIT_SKILLS[skillId];
}

function generalUnlockChapter(role) {
  return GENERAL_UNLOCK_CHAPTER[role]?.chapter || 1;
}

function slotUnlockHint(slotIndex) {
  const rule = SKILL_SLOT_RULES.thresholds[slotIndex];
  if (!rule) return t('army.locked');
  return t('army.slotUnlockRule', { ch: rule.minClearedChapters, lv: rule.minLevel });
}

async function refresh() {
  try {
    await army.fetchProfile();
    for (const g of army.generals) {
      nameDrafts[g.role] = g.customName ? localizeGeneralRole(g.customName, 'barracks', g.customName) : localizeGeneralRole(g.role, 'barracks', g.roleName);
    }
  } catch { /* error shown in banner */ }
}

onMounted(() => {
  refresh();
});
</script>

<template>
  <section class="army-shell panel">
    <header class="army-head">
      <div class="army-title-group">
        <button type="button" class="button button-ghost" @click="emit('back')">
          <ArrowLeft :size="15" /> {{ t('army.backMap') }}
        </button>
        <div>
          <span class="eyebrow">{{ t('army.eyebrow') }}</span>
          <h2>{{ t('army.title') }}</h2>
        </div>
      </div>

      <div class="army-head-right">
        <span class="tier-pill">
          <Sparkles :size="14" /> {{ t('army.skillTier', { tier: Math.max(1, army.unlocked?.skillTier || 0), ch: army.unlocked?.clearedChapters || 0 }) }}
          
        </span>
        <span class="gold-pill">
          <Coins :size="15" /> <b>{{ army.gold.toLocaleString('vi-VN') }}</b> {{ t('campaign.gold') }}
        </span>
        <button type="button" class="icon-button" :title="t('army.reloadTip')" :disabled="army.loading" @click="refresh">
          <RefreshCw :size="16" :class="{ spin: army.loading }" />
        </button>
      </div>
    </header>

    <nav class="army-tabs">
      <button type="button" :class="{ active: activeTab === 'GENERALS' }" @click="activeTab = 'GENERALS'">
        <Crown :size="16" /> {{ t('army.tabGenerals', { cur: army.generals.filter((g) => g.isUnlocked).length, total: army.generals.length }) }}
      </button>
      <button type="button" :class="{ active: activeTab === 'UNITS' }" @click="activeTab = 'UNITS'">
        <Swords :size="16" /> {{ t('army.tabUnits', { cur: army.units.filter((u) => u.isUnlocked).length, total: army.units.length }) }}
      </button>
      <button type="button" :class="{ active: activeTab === 'CITADEL' }" @click="activeTab = 'CITADEL'">
        <Castle :size="16" /> {{ t('citadel.tabTitle') }}
        <span v-if="canAffordCitadel" class="afford-dot" />
      </button>
      <button type="button" :class="{ active: activeTab === 'CAMPAIGN_UPGRADE' }" @click="activeTab = 'CAMPAIGN_UPGRADE'">
        <ArrowUpCircle :size="16" /> {{ t('army.tabCampaignUpgrade') }}
        <span v-if="campaign.canAffordAny" class="afford-dot" />
      </button>
    </nav>

    <div v-if="army.error" class="alert alert-error army-alert">{{ army.error }}</div>
    <div v-else-if="army.notice" class="alert alert-success army-alert">{{ army.notice }}</div>

    <LoadingState v-if="army.loading && !army.loaded" />

    <!-- TAB QUẢN LÝ TƯỚNG -->
    <div v-else-if="activeTab === 'GENERALS'" class="generals-grid">
      <article
        v-for="g in army.generals"
        :key="g.role"
        class="gen-card"
        :class="{ locked: !g.isUnlocked }"
        :style="{ '--gc': GENERAL_ROLE_META[g.role]?.color || '#d8ae62' }"
      >
        <header class="gen-top">
          <span class="gen-emblem">
            <GeneralBannerIcon :role="g.role" :size="30" />
          </span>
          <div class="gen-meta">
            <span class="role-tag">{{ localizeGeneralRole(g.role, 'barracks', g.roleName) }}</span>
            <h3>{{ g.customName ? localizeGeneralRole(g.customName, 'barracks', g.customName) : localizeGeneralRole(g.role, 'barracks', g.roleName) }}</h3>
          </div>
          <span class="lv-pill">Lv.{{ g.level }}/{{ maxLv }}</span>
        </header>

        <div v-if="!g.isUnlocked" class="lock-banner">
          <Lock :size="15" />
          <span>{{ t('army.unlockGeneral', { ch: generalUnlockChapter(g.role) }) }}</span>
        </div>

        <template v-else>
          <!-- Đặt tên / Ngẫu nhiên -->
          <div class="rename-row">
            <input
              :value="getDraftName(g)"
              type="text"
              maxlength="40"
              :placeholder="t('army.namePh')"
              @input="nameDrafts[g.role] = $event.target.value"
            />
            <button type="button" class="icon-button sm" :title="t('army.randomNameTip')" @click="randomizeName(g)">
              <Dices :size="15" />
            </button>
            <button
              type="button"
              class="button button-secondary sm"
              :disabled="army.busy || (nameDrafts[g.role] || '').trim() === (g.customName ? localizeGeneralRole(g.customName, 'barracks', g.customName) : localizeGeneralRole(g.role, 'barracks', g.roleName)) || (nameDrafts[g.role] || '').trim().length < 2"
              @click="saveGeneralName(g)"
            >
              <Save :size="13" /> {{ t('army.saveShort') }}
            </button>
          </div>

          <!-- 4 chỉ số thực tế -->
          <div class="stats-4">
            <div class="stat-item">
              <span>{{ t('army.statAtk') }}</span>
              <b>{{ g.stats.attack }}</b>
            </div>
            <div class="stat-item">
              <span>{{ t('army.statDef') }}</span>
              <b>{{ g.stats.defense }}</b>
            </div>
            <div class="stat-item">
              <span>{{ t('army.statSpd') }}</span>
              <b>{{ g.stats.speed }}</b>
            </div>
            <div class="stat-item">
              <span>{{ t('army.statLead') }}</span>
              <b>{{ g.stats.leadership }}</b>
            </div>
          </div>

          <!-- Ô kỹ năng (Slots) -->
          <div class="slots-section">
            <small>{{ t('army.skillSlots', { used: g.skills.length, open: g.unlockedSlots, max: maxSlots }) }}</small>
            <div class="slots-row">
              <template v-for="idx in maxSlots" :key="idx">
                <button
                  v-if="g.skills[idx - 1]"
                  type="button"
                  class="skill-slot filled"
                  :title="`${getSkillMeta('GENERAL', g.skills[idx - 1])?.summary || ''}${t('army.clickToSwap')}`"
                  @click="openSkillPicker('GENERAL', g, g.skills[idx - 1])"
                >
                  <span>{{ getSkillMeta('GENERAL', g.skills[idx - 1])?.icon }}</span>
                  <b>{{ getSkillMeta('GENERAL', g.skills[idx - 1])?.name }}</b>
                </button>
                <button
                  v-else-if="idx <= g.unlockedSlots"
                  type="button"
                  class="skill-slot open"
                  @click="openSkillPicker('GENERAL', g, null)"
                >
                  <Plus :size="14" /> {{ t('army.learnSkill') }}
                </button>
                <div v-else class="skill-slot closed" :title="slotUnlockHint(idx - 1)">
                  <Lock :size="13" /> {{ t('army.slotN', { n: idx }) }}
                </div>
              </template>
            </div>
          </div>

          <footer class="card-foot">
            <button
              type="button"
              class="button button-full"
              :class="getGeneralUpgradeCost(g.level) !== null && army.gold >= getGeneralUpgradeCost(g.level) ? 'button-primary' : 'button-secondary'"
              :disabled="army.busy || getGeneralUpgradeCost(g.level) === null || army.gold < getGeneralUpgradeCost(g.level)"
              @click="army.upgradeGeneral(g.role)"
            >
              <template v-if="getGeneralUpgradeCost(g.level) === null">
                <Check :size="15" /> {{ t('army.maxLevel') }}
              </template>
              <template v-else>
                <ArrowUpCircle :size="15" />
                {{ t('army.upgradeLv', { lv: g.level + 1, cost: getGeneralUpgradeCost(g.level).toLocaleString('vi-VN') }) }}
              </template>
            </button>
          </footer>
        </template>
      </article>
    </div>

    <!-- TAB 4 BINH CHỦNG -->
    <div v-else-if="activeTab === 'UNITS'" class="units-wrap">
      <div class="counter-banner">
        <div class="counter-cycle">
          <span class="c-node archer"><UnitIcon unit="ARCHER" :size="20" /> {{ t('army.archer') }}</span>
          <ArrowRight :size="15" class="c-arrow" />
          <span class="c-node cavalry"><UnitIcon unit="CAVALRY" :size="20" /> {{ t('army.cavalry') }}</span>
          <ArrowRight :size="15" class="c-arrow" />
          <span class="c-node infantry"><UnitIcon unit="INFANTRY" :size="20" /> {{ t('army.infantry') }}</span>
          <ArrowRight :size="15" class="c-arrow" />
          <span class="c-node archer"><UnitIcon unit="ARCHER" :size="20" /> {{ t('army.archer') }}</span>
          <em class="c-mult">{{ t('army.counterMult') }}</em>
        </div>
        <div class="counter-siege">
          <span class="c-node siege"><UnitIcon unit="SIEGE" :size="20" /> {{ t('army.siege') }}</span>
          <small>{{ t('army.siegeNote') }}</small>
        </div>
      </div>

      <div class="units-grid">
        <article
          v-for="u in unitCards"
          :key="u.unitId"
          class="unit-card"
          :class="{ locked: !u.isUnlocked }"
          :data-unit="u.unitId"
        >
          <!-- 1. Header xếp dọc: hàng trên Icon + Tên + Lv, hàng dưới mô tả trải ngang -->
          <header class="unit-card-head">
            <div class="unit-head-row">
              <span class="gen-emblem unit-emblem">
                <UnitIcon :unit="u.unitId" :size="36" />
              </span>
              <div class="unit-title-col">
                <h3>{{ u.meta.name }}</h3>
                <span class="unit-role-sub">{{ u.unitId === 'ARCHER' ? t('army.roleArcher') : u.unitId === 'INFANTRY' ? t('army.roleInfantry') : u.unitId === 'CAVALRY' ? t('army.roleCavalry') : t('army.roleSiege') }}</span>
              </div>
              <span class="lv-pill unit-lv">Lv.{{ u.level }}/{{ maxLv }}</span>
            </div>
            <p class="unit-desc">{{ u.meta.summary }}</p>
          </header>

          <div v-if="!u.isUnlocked" class="lock-banner">
            <Lock :size="15" />
            <span>{{ t('army.unlockUnit', { ch: u.meta.unlockChapter }) }}</span>
          </div>

          <template v-else>
            <!-- 2. Cặp tag Khắc chế nằm ngang -->
            <div class="counter-tags">
              <span class="tag-strong">{{ t('army.strongAgainst') }} {{ (u.meta.strongAgainst || []).map((id) => id === 'WALL' ? t('army.wall') : UNIT_TYPES[id]?.name || id).join(', ') }}</span>
              <span class="tag-weak">{{ t('army.weakAgainst') }} {{ (u.meta.weakAgainst || []).map((id) => UNIT_TYPES[id]?.name || id).join(', ') }}</span>
            </div>

            <!-- 3. Lưới chỉ số 3 cột × 2 hàng -->
            <div class="stats-4 unit-stats">
              <div class="stat-item st-hp"><span><Heart :size="11" /> {{ t('army.statHp') }}</span><b>{{ u.scaledHp }}</b></div>
              <div class="stat-item st-atk"><span><Swords :size="11" /> {{ t('army.statAtk') }}</span><b>{{ u.scaledAttack }}</b></div>
              <div class="stat-item st-def"><span><Shield :size="11" /> {{ t('army.statDef') }}</span><b>{{ u.scaledDefense }}</b></div>
              <div class="stat-item st-spd"><span><Zap :size="11" /> {{ t('army.statSpd') }}</span><b>×{{ u.meta.stats?.speedMult }}</b></div>
              <div class="stat-item st-wall"><span><Hammer :size="11" /> {{ t('army.statWall') }}</span><b>×{{ u.meta.stats?.wallDamageMult }}</b></div>
              <div class="stat-item st-gar"><span><Castle :size="11" /> {{ t('army.statGar') }}</span><b>{{ (u.meta.stats?.wallDefenseBonus || 0) >= 0 ? '+' : '' }}{{ Math.round((u.meta.stats?.wallDefenseBonus || 0) * 100) }}%</b></div>
            </div>

            <!-- 4. Khu vực 3 ô Kỹ năng nằm ngang -->
            <div class="slots-section">
              <small>{{ t('army.unitSkillSlots', { used: u.skills.length, open: u.unlockedSlots, max: maxSlots }) }}</small>
              <div class="slots-row">
                <template v-for="idx in maxSlots" :key="idx">
                  <button
                    v-if="u.skills[idx - 1]"
                    type="button"
                    class="skill-slot filled unit-skill-filled"
                    :title="`${getSkillMeta('UNIT', u.skills[idx - 1])?.summary || ''}${t('army.clickToSwap')}`"
                    @click="openSkillPicker('UNIT', u, u.skills[idx - 1])"
                  >
                    <span class="sk-slot-ico">{{ getSkillMeta('UNIT', u.skills[idx - 1])?.icon }}</span>
                    <b>{{ getSkillMeta('UNIT', u.skills[idx - 1])?.name }}</b>
                    <em class="sk-slot-tier">{{ t('army.tierN', { n: getSkillMeta('UNIT', u.skills[idx - 1])?.tier || 1 }) }}</em>
                  </button>
                  <button
                    v-else-if="idx <= u.unlockedSlots"
                    type="button"
                    class="skill-slot open"
                    @click="openSkillPicker('UNIT', u, null)"
                  >
                    <Plus :size="14" /> {{ t('army.learnSkill') }}
                  </button>
                  <div v-else class="skill-slot closed" :title="slotUnlockHint(idx - 1)">
                    <Lock :size="13" /> {{ t('army.slotN', { n: idx }) }}
                  </div>
                </template>
              </div>
            </div>

            <!-- 5. Footer: nút Nâng cấp trải rộng ngang -->
            <footer class="card-foot unit-card-foot">
              <button
                type="button"
                class="button button-full unit-upgrade-btn"
                :class="u.canAfford ? 'affordable' : 'button-secondary'"
                :disabled="army.busy || !u.canAfford"
                @click="army.upgradeUnit(u.unitId)"
              >
                <template v-if="u.isMax">
                  <Check :size="16" /> {{ t('army.maxLevel') }}
                </template>
                <template v-else>
                  <ArrowUpCircle :size="16" />
                  {{ t('army.upgradeLv', { lv: u.level + 1, cost: u.cost.toLocaleString('vi-VN') }) }}
                </template>
              </button>
            </footer>
          </template>
        </article>
      </div>
    </div>

    <!-- TAB NÂNG CẤP THÀNH TRÌ (áp dụng vĩnh viễn cho Đô thành chính mọi bản đồ + cộng hưởng thành nhỏ) -->
    <div v-else-if="activeTab === 'CITADEL'" class="citadel-tab">
      <div class="citadel-intro">
        <Castle :size="18" />
        <p>{{ t('citadel.introDesc') }}</p>
      </div>
      <div class="citadel-grid">
        <article
          v-for="c in citadelCards"
          :key="c.key"
          class="citadel-card"
          :style="{ '--cc': c.color }"
        >
          <header class="cit-head">
            <span class="cit-ico">{{ c.icon }}</span>
            <div class="cit-meta">
              <h3>{{ c.name }}</h3>
              <p>{{ c.description }}</p>
            </div>
            <span class="lv-pill">Lv.{{ c.level }}/{{ c.maxLevel }}</span>
          </header>
          <div class="cit-bar-wrap">
            <div class="cit-bar-fill" :style="{ width: `${c.progressPct}%` }" />
          </div>
          <footer class="cit-foot">
            <button
              type="button"
              class="button button-full"
              :class="c.canAfford ? 'button-primary' : 'button-secondary'"
              :disabled="army.busy || !c.canAfford"
              @click="army.upgradeCitadel(c.key)"
            >
              <template v-if="c.isMax">
                <Check :size="15" /> {{ t('army.maxLv') }}
              </template>
              <template v-else>
                <ArrowUpCircle :size="15" />
                {{ t('army.upgradeLv', { lv: c.level + 1, cost: c.cost.toLocaleString('vi-VN') }) }}
              </template>
            </button>
          </footer>
        </article>
      </div>
    </div>

    <!-- TAB NÂNG CẤP CHIẾN DỊCH (gộp từ sảnh) -->
    <div v-else-if="activeTab === 'CAMPAIGN_UPGRADE'" class="campaign-upg-tab">
      <UpgradeModal inline />
    </div>

    <!-- MODAL CHỌN HỌC / ĐỔI KỸ NĂNG -->
    <div v-if="skillPicker" class="picker-backdrop" @click.self="skillPicker = null">
      <div class="picker-modal panel">
        <header class="picker-head">
          <div>
            <span class="eyebrow">{{ skillPicker.replaceSkillId ? t('army.swapSkill') : t('army.learnNewSkill') }}</span>
            <h3>{{ skillPicker.title }}</h3>
          </div>
          <button type="button" class="icon-button" @click="skillPicker = null"><X :size="18" /></button>
        </header>

        <div class="picker-cats">
          <button type="button" :class="{ active: pickerCategory === 'ALL' }" @click="pickerCategory = 'ALL'">{{ t('army.all') }}</button>
          <button
            v-for="cat in Object.values(SKILL_CATEGORIES)"
            :key="cat.id"
            type="button"
            :class="{ active: pickerCategory === cat.id }"
            :style="{ '--cc': cat.color }"
            @click="pickerCategory = cat.id"
          >
            {{ cat.label }}
          </button>
        </div>

        <div class="picker-list">
          <article v-for="sk in pickerSkills" :key="sk.id" class="picker-item" :class="{ disabled: sk.tierLocked }">
            <span class="sk-ico">{{ sk.icon }}</span>
            <div class="sk-info">
              <div class="sk-title">
                <b>{{ sk.name }}</b>
                <span class="tier-tag">{{ t('army.tierN', { n: sk.tier }) }}</span>
                <span class="cat-tag" :style="{ color: sk.catMeta.color, borderColor: `${sk.catMeta.color}66`, background: `${sk.catMeta.color}1a` }">
                  {{ sk.catMeta.label }}
                </span>
                <span v-if="sk.roleMeta" class="cat-tag" :style="{ color: sk.roleMeta.color, borderColor: `${sk.roleMeta.color}66`, background: `${sk.roleMeta.color}1a` }">
                  {{ sk.roleMeta.label }}
                </span>
              </div>
              <p>{{ sk.summary }}</p>
              <div v-if="sk.tags?.length" class="sk-tags">
                <span
                  v-for="t in sk.tags"
                  :key="t"
                  class="env-tag"
                  :style="{
                    color: SKILL_TAG_META[t]?.color || '#e8dac0',
                    background: SKILL_TAG_META[t]?.bg || 'rgba(255,255,255,0.08)',
                    borderColor: `${SKILL_TAG_META[t]?.color || '#c89a48'}55`,
                  }"
                >
                  [{{ SKILL_TAG_META[t]?.label || t }}]
                </span>
              </div>
            </div>
            <button
              type="button"
              class="button sm"
              :class="!sk.equipped && !sk.tierLocked && sk.canAfford ? 'button-primary' : 'button-secondary'"
              :disabled="army.busy || sk.equipped || sk.tierLocked || !sk.canAfford"
              @click="handlePickSkill(sk)"
            >
              <template v-if="sk.equipped"><Check :size="13" /> {{ t('army.equipped') }}</template>
              <template v-else-if="sk.tierLocked"><Lock :size="13" /> {{ t('army.lockShort') }}</template>
              <template v-else><Coins :size="13" /> {{ sk.learnCostGold }}</template>
            </button>
          </article>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.army-shell {
  padding: 22px;
  display: grid;
  gap: 16px;
}

.army-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.army-title-group {
  display: flex;
  align-items: center;
  gap: 12px;
}

.army-title-group h2 {
  margin: 3px 0 0;
  font-size: 25px;
  font-weight: 800;
  font-family: Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
  letter-spacing: -0.01em;
  color: var(--gold-light);
}

.army-head-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.tier-pill,
.gold-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 10px;
  font-size: 12px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.03);
  color: var(--muted);
}

.gold-pill {
  border-color: var(--line-strong);
  background: rgba(216, 174, 98, 0.14);
  color: var(--gold-light);
  font-size: 13px;
}

.army-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.25);
  justify-self: start;
}

.army-tabs button {
  min-height: 38px;
  padding: 0 18px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.army-tabs button.active {
  color: var(--gold-light);
  border-color: var(--line-strong);
  background: rgba(216, 174, 98, 0.14);
}

.army-alert {
  margin: 0;
}

.generals-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 14px;
}

.gen-card {
  padding: 18px;
  border: 1px solid color-mix(in srgb, var(--gc, #d8ae62) 38%, var(--line));
  border-radius: 12px;
  background: linear-gradient(155deg, color-mix(in srgb, var(--gc, #d8ae62) 8%, #1d1812), #120f0b);
  display: grid;
  gap: 12px;
  align-content: start;
  min-width: 0;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.gen-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--gc, #d8ae62) 68%, #f0d79b);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.35);
}

.unit-card {
  --uc-a: #d8ae62;
  --uc-b: #9a6d28;
  --uc-glow: rgba(216, 174, 98, 0.22);
  padding: 20px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  border-radius: 14px;
  border: 1px solid color-mix(in srgb, var(--uc-a) 48%, rgba(216, 174, 98, 0.22));
  border-top: 3px solid var(--uc-a);
  background:
    radial-gradient(circle at 92% 6%, color-mix(in srgb, var(--uc-a) 18%, transparent), transparent 46%),
    linear-gradient(160deg, color-mix(in srgb, var(--uc-b) 14%, #1f1913), #130f0b 75%);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 240, 200, 0.08);
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.unit-card:hover {
  transform: translateY(-3px);
  border-color: color-mix(in srgb, var(--uc-a) 82%, #fff2cc);
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.45), 0 0 24px var(--uc-glow);
}

.unit-card[data-unit='ARCHER'] {
  --uc-a: #10b981;
  --uc-b: #059669;
  --uc-glow: rgba(16, 185, 129, 0.24);
}
.unit-card[data-unit='INFANTRY'] {
  --uc-a: #ef4444;
  --uc-b: #b91c1c;
  --uc-glow: rgba(239, 68, 68, 0.24);
}
.unit-card[data-unit='CAVALRY'] {
  --uc-a: #3b82f6;
  --uc-b: #0284c7;
  --uc-glow: rgba(59, 130, 246, 0.24);
}
.unit-card[data-unit='SIEGE'] {
  --uc-a: #f59e0b;
  --uc-b: #a855f7;
  --uc-glow: rgba(168, 85, 247, 0.24);
}

.unit-card-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.unit-head-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.unit-title-col {
  min-width: 0;
  flex: 1;
}

.unit-title-col h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: #f8eed9;
}

.unit-role-sub {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: color-mix(in srgb, var(--uc-a) 85%, #ffffff);
}

.gen-card.locked,
.unit-card.locked {
  opacity: 0.72;
  filter: grayscale(0.35);
}

.gen-top {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.gen-emblem {
  width: 44px;
  height: 44px;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  border-radius: 10px;
  font-size: 22px;
  background: color-mix(in srgb, var(--gc, #d8ae62) 18%, transparent);
  border: 1px solid color-mix(in srgb, var(--gc, #d8ae62) 50%, var(--line));
}

.unit-emblem {
  width: 52px;
  height: 52px;
  border-radius: 12px;
  background: linear-gradient(145deg, color-mix(in srgb, var(--uc-a) 28%, transparent), color-mix(in srgb, var(--uc-b) 18%, transparent));
  border: 1px solid color-mix(in srgb, var(--uc-a) 68%, #f0d79b);
  box-shadow: 0 4px 14px var(--uc-glow);
}

.unit-lv {
  color: #fff6dc;
  border-color: color-mix(in srgb, var(--uc-a) 65%, #f0d79b);
  background: color-mix(in srgb, var(--uc-a) 22%, rgba(20, 16, 12, 0.8));
}

.gen-meta {
  min-width: 0;
  flex: 1;
}

.role-tag {
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--gold);
}

.gen-meta h3 {
  margin: 2px 0 0;
  font-size: 18px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.unit-desc {
  margin: 0;
  font-size: 13px;
  color: #d6c8ae;
  line-height: 1.5;
  white-space: normal;
  word-break: normal;
  overflow-wrap: break-word;
}

.lv-pill {
  padding: 3px 9px;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 800;
  color: var(--gold-light);
  border: 1px solid var(--line-strong);
  background: rgba(216, 174, 98, 0.12);
  white-space: nowrap;
}

.lock-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  border-radius: 8px;
  border: 1px dashed var(--line-strong);
  background: rgba(0, 0, 0, 0.22);
  color: var(--muted);
  font-size: 12px;
}

.rename-row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.rename-row input {
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: rgba(0, 0, 0, 0.28);
  color: var(--ink);
  font-size: 13px;
}

.icon-button.sm {
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
}

.button.sm {
  min-height: 36px;
  padding: 0 12px;
  font-size: 12px;
}

.stats-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.unit-stats {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.stat-item {
  padding: 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--line);
  text-align: center;
}

.stat-item span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 11px;
  color: var(--muted);
}

.stat-item b {
  display: block;
  margin-top: 2px;
  font-size: 16px;
  color: var(--ink);
}

.unit-stats .stat-item {
  padding: 9px 8px;
  background: rgba(14, 11, 8, 0.55);
  border-color: rgba(216, 174, 98, 0.18);
}
.unit-stats .st-hp span { color: #fca5a5; }
.unit-stats .st-atk span { color: #fdba74; }
.unit-stats .st-def span { color: #93c5fd; }
.unit-stats .st-spd span { color: #fde047; }
.unit-stats .st-wall span { color: #d8b4fe; }
.unit-stats .st-gar span { color: #6ee7b7; }

.slots-section {
  display: grid;
  gap: 6px;
}

.slots-section small {
  font-size: 11px;
  color: var(--muted);
}

.slots-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.skill-slot {
  min-height: 44px;
  padding: 6px;
  border-radius: 8px;
  font-size: 11px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  text-align: center;
}

.skill-slot.filled {
  border: 1px solid var(--line-strong);
  background: rgba(216, 174, 98, 0.14);
  color: var(--gold-light);
  cursor: pointer;
}

.skill-slot.filled:hover {
  background: rgba(216, 174, 98, 0.22);
}

.unit-skill-filled {
  min-height: 62px;
  border-color: color-mix(in srgb, var(--uc-a) 62%, #f0d79b);
  background: linear-gradient(155deg, color-mix(in srgb, var(--uc-a) 22%, rgba(28, 22, 16, 0.9)), rgba(18, 14, 10, 0.95));
  color: #fff3d1;
}

.sk-slot-ico {
  font-size: 16px;
  line-height: 1;
}

.sk-slot-tier {
  font-style: normal;
  font-size: 9px;
  font-weight: 700;
  color: color-mix(in srgb, var(--uc-a) 80%, #fff);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.unit-card-foot {
  margin-top: auto;
  padding-top: 4px;
}

.unit-upgrade-btn {
  min-height: 44px;
  font-size: 13.5px;
  font-weight: 800;
}

.unit-upgrade-btn.affordable {
  color: #161008;
  border-color: color-mix(in srgb, var(--uc-a) 85%, #fff5d1);
  background: linear-gradient(135deg, color-mix(in srgb, var(--uc-a) 88%, #fff3c4), var(--uc-a) 55%, var(--uc-b));
  box-shadow: 0 8px 22px var(--uc-glow);
}

.skill-slot.open {
  border: 1px dashed rgba(119, 212, 155, 0.5);
  background: rgba(119, 212, 155, 0.07);
  color: #b8e8ca;
  cursor: pointer;
  flex-direction: row;
  gap: 4px;
  font-weight: 700;
}

.skill-slot.closed {
  border: 1px dashed var(--line);
  background: rgba(0, 0, 0, 0.2);
  color: #7c7160;
  flex-direction: row;
  gap: 4px;
}

.units-wrap {
  display: grid;
  gap: 14px;
}

.counter-banner {
  padding: 14px 18px;
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  background: rgba(216, 174, 98, 0.07);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.counter-cycle,
.counter-siege {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.c-node {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px 4px 6px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 700;
  border: 1px solid var(--line);
  background: rgba(0, 0, 0, 0.3);
}

.c-node.archer { border-color: rgba(16, 185, 129, 0.55); color: #a7f3d0; }
.c-node.infantry { border-color: rgba(239, 68, 68, 0.55); color: #fecaca; }
.c-node.cavalry { border-color: rgba(59, 130, 246, 0.55); color: #bfdbfe; }
.c-node.siege { border-color: rgba(168, 85, 247, 0.55); color: #e9d5ff; }

.c-arrow {
  color: var(--gold);
}

.c-mult {
  font-style: normal;
  font-size: 11px;
  color: var(--gold-light);
  margin-left: 4px;
}

.counter-siege small {
  color: var(--muted);
  font-size: 12px;
}

.units-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.counter-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
}

.tag-strong {
  padding: 5px 10px;
  border-radius: 99px;
  color: #a7f3d0;
  border: 1px solid rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.16);
}

.tag-weak {
  padding: 5px 10px;
  border-radius: 99px;
  color: #fecaca;
  border: 1px solid rgba(239, 68, 68, 0.45);
  background: rgba(239, 68, 68, 0.15);
}

/* Modal chọn kỹ năng */
.picker-backdrop {
  position: fixed;
  inset: 0;
  z-index: 130;
  background: rgba(8, 6, 4, 0.78);
  backdrop-filter: blur(6px);
  display: grid;
  place-items: center;
  padding: 18px;
}

.picker-modal {
  width: min(640px, 100%);
  max-height: 84vh;
  padding: 20px;
  display: grid;
  grid-template-rows: auto auto 1fr;
  gap: 12px;
  background: #17130e;
  border-color: var(--line-strong);
}

.picker-cats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.picker-cats button {
  height: 28px;
  padding: 0 11px;
  border-radius: 99px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.025);
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.picker-cats button.active {
  color: #fff;
  border-color: var(--cc, var(--gold));
  background: color-mix(in srgb, var(--cc, var(--gold)) 26%, rgba(20, 16, 12, 0.9));
}

.sk-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.cat-tag {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  border: 1px solid;
}

.sk-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 5px;
}

.env-tag {
  padding: 1px 7px;
  border-radius: 99px;
  font-size: 10px;
  font-weight: 700;
  border: 1px solid;
}

.picker-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.picker-head h3 {
  margin: 4px 0 0;
  font-size: 20px;
  color: var(--gold-light);
}

.picker-list {
  overflow-y: auto;
  display: grid;
  gap: 8px;
}

.picker-item {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.025);
}

.picker-item.disabled {
  opacity: 0.55;
}

.sk-ico {
  font-size: 22px;
  text-align: center;
}

.sk-title {
  display: flex;
  align-items: center;
  gap: 6px;
}

.tier-tag {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  color: var(--gold-light);
  border: 1px solid var(--line-strong);
}

.sk-info p {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.4;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 960px) {
  .units-grid,
  .generals-grid {
    grid-template-columns: 1fr;
  }
}
.afford-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #4ade80;
  box-shadow: 0 0 6px #4ade80;
  display: inline-block;
  margin-left: 4px;
}

.citadel-tab {
  display: grid;
  gap: 12px;
}

.citadel-intro {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid rgba(216, 174, 98, 0.35);
  background: rgba(216, 174, 98, 0.08);
  color: #f3e6cc;
  font-size: 13px;
}

.citadel-intro p {
  margin: 0;
}

.citadel-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 12px;
}

.citadel-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--cc, #d8ae62) 45%, rgba(255, 255, 255, 0.1));
  background: linear-gradient(155deg, rgba(30, 24, 17, 0.96), rgba(17, 13, 9, 0.98));
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.35);
}

.cit-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.cit-ico {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-size: 20px;
  flex-shrink: 0;
  background: color-mix(in srgb, var(--cc, #d8ae62) 18%, rgba(0, 0, 0, 0.35));
  border: 1px solid color-mix(in srgb, var(--cc, #d8ae62) 50%, transparent);
}

.cit-meta {
  flex: 1;
  min-width: 0;
}

.cit-meta h3 {
  margin: 0;
  font-size: 15px;
  color: #fff3d4;
}

.cit-meta p {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.4;
  color: #c8b89b;
}

.cit-bar-wrap {
  height: 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.cit-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--cc, #d8ae62);
  transition: width 0.25s ease;
}

.cit-foot {
  margin-top: auto;
}

@media (max-height: 550px) {
  .citadel-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .citadel-card {
    padding: 9px 10px;
    gap: 6px;
  }
  .cit-ico {
    width: 32px;
    height: 32px;
    font-size: 16px;
  }
  .cit-meta h3 {
    font-size: 13px;
  }
  .cit-meta p {
    font-size: 10.5px;
  }
}
</style>
