<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpCircle,
  Award,
  CalendarCheck,
  Castle,
  Check,
  ChevronDown,
  Coins,
  Compass,
  Crown,
  Dices,
  Hammer,
  Heart,
  Lock,
  Plus,
  RefreshCw,
  Save,
  ScrollText,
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
import {
  APPRENTICE_HEROES,
  ARCHETYPE_COUNTER_RULES,
  DEFAULT_APPRENTICE_BY_ROLE,
  GACHA_PITY_RULES,
  GEAR_SLOTS,
  GENERAL_HERO_BY_ID,
  GENERAL_HERO_ROSTER,
  HERO_ARCHETYPES,
  HERO_ARCHETYPE_ORDER,
  HERO_RARITY_META,
  REVIVE_ELIXIR_META,
  STAR_UPGRADE_RULES,
  computeHeroPowerBonuses,
  evaluateLineupSynergy,
  getGearTierMeta,
  getGearUpgradeCost,
  getHeroArchetype,
  getHeroById,
  getHeroCommandCost,
  getHeroReviveCost,
  isApprenticeHero,
  resolveHeroDisplayName,
} from '../data/generalsRoster.data.js';
import { useArmyStore } from '../stores/army.store.js';
import { useCampaignStore } from '../stores/campaign.store.js';
import { TACTICAL_DOCTRINES, useStrategyStore } from '../stores/strategy.store.js';
import HeroShowcaseModal from '../components/HeroShowcaseModal.vue';
import UpgradeModal from '../components/UpgradeModal.vue';
import LoadingState from '../components/LoadingState.vue';
import SpritePortrait from '../components/SpritePortrait.vue';
import { GeneralBannerIcon, UnitIcon } from '../components/icons/index.js';
import { TROOP_ROW_INDEX, resolveGeneralSpriteKey } from '../data/battleAssetManager.js';

const CITADEL_NODE_ART = Object.freeze({
  granary: '/assets/nodes/node_granary.webp',
  barracks: '/assets/nodes/node_citadel_small.webp',
  walls: '/assets/nodes/node_citadel_large.webp',
  caravan: '/assets/nodes/node_horse_ranch.webp',
  watchtower: '/assets/nodes/node_lumberyard.webp',
  arsenal: '/assets/nodes/node_ore_mine.webp',
});

function statBarPct(val, maxRef = 160) {
  return Math.max(12, Math.min(100, Math.round((Number(val || 0) / maxRef) * 100)));
}

const emit = defineEmits(['back']);
const army = useArmyStore();
const campaign = useCampaignStore();
const strategy = useStrategyStore();

const activeTab = ref('GENERALS'); // 'GENERALS' | 'RECRUIT' | 'UNITS' | 'CITADEL' | 'DOCTRINE' | 'CAMPAIGN_UPGRADE'
const lastHeroTab = ref('GENERALS');
const lastForceTab = ref('UNITS');
const lastStrategyTab = ref('DOCTRINE');

const activeArmyGroup = computed(() => {
  if (activeTab.value === 'UNITS' || activeTab.value === 'CITADEL') return 'FORCES';
  if (activeTab.value === 'DOCTRINE' || activeTab.value === 'CAMPAIGN_UPGRADE') return 'STRATEGY';
  return 'HEROES';
});

function selectArmyTab(tab) {
  activeTab.value = tab;
  if (tab === 'GENERALS' || tab === 'RECRUIT') lastHeroTab.value = tab;
  else if (tab === 'UNITS' || tab === 'CITADEL') lastForceTab.value = tab;
  else if (tab === 'DOCTRINE' || tab === 'CAMPAIGN_UPGRADE') lastStrategyTab.value = tab;
}

function selectArmyGroup(group) {
  if (group === 'HEROES') activeTab.value = lastHeroTab.value || 'GENERALS';
  else if (group === 'FORCES') activeTab.value = lastForceTab.value || 'UNITS';
  else if (group === 'STRATEGY') activeTab.value = lastStrategyTab.value || 'DOCTRINE';
}
const currentMerit = computed(() => strategy.computeMerit(army, campaign));
const rankProgress = computed(() => strategy.resolveRank(currentMerit.value));
const activeDoctrine = computed(() => strategy.getActiveDoctrine());
const canCheckin = computed(() => strategy.canCheckinToday());
const nameDrafts = reactive({});
const skillPicker = ref(null); // { entityType: 'GENERAL'|'UNIT', entityId, title, equippedIds, replaceSkillId }
const pickerCategory = ref('ALL');
const appointPickerRole = ref(null); // role đang mở modal bổ nhiệm võ tướng
const appointRarityFilter = ref('ALL');
const appointArchFilter = ref('ALL');
const vaultRarityFilter = ref('ALL');
const vaultArchFilter = ref('ALL');
const inspectHeroId = ref(null); // heroId đang mở modal bồi dưỡng (Sao + Trang Bị + Thiên Phú)
const gachaModalOpen = ref(false);
const gachaSummoning = ref(false);
const gachaPendingCount = ref(1);
const gachaBatchId = ref(0);
const gachaRevealResults = ref(null); // mảng kết quả chiêu mộ gần nhất để chạy hiệu ứng mở thẻ
const chestModalOpen = ref(false);
const chestOpening = ref(false);
const chestPendingCount = ref(1);
const chestBatchId = ref(0);
const chestRevealDrops = ref(null); // mảng quà vừa mở từ rương
const reviveTargetHeroId = ref(null); // heroId đang mở Hồi Hồn Đàn để hồi sinh
const pharmacyModalOpen = ref(false); // mở Dược Đường & Thương Hội Linh Đan
const adModalOpen = ref(false); // mở Modal Xem Quảng Cáo nhận Cửu Chuyển Hoàn Hồn Đan
const adCountdown = ref(5);
const adClaiming = ref(false);
let adTimerHandle = null;

const showcaseSource = ref('ALL'); // 'ALL' | 'VAULT' — để mũi tên trái/phải duyệt đúng danh sách đang xem
const showcaseHeroes = computed(() => {
  if (showcaseSource.value === 'VAULT' && filteredVaultCards.value.length) return filteredVaultCards.value;
  if (showcaseSource.value === 'APPRENTICE') return [...apprenticeCards.value, ...heroVaultCards.value];
  return heroVaultCards.value;
});

function openHeroShowcase(heroId, source = 'ALL') {
  if (!heroId) return;
  showcaseSource.value = source;
  inspectHeroId.value = heroId;
}

const AD_TACTICAL_TIPS = Object.freeze([
  '⚔️ Mẹo chiến thuật: Tướng R 5★ đúng hệ khắc chế (+22% Công) đủ sức kìm chân tướng UR 2★ trên chiến trường!',
  '🛡️ Mẹo bảo toàn tướng: Khi thế trận sắp thua mà danh tướng vẫn còn sống, hãy Đầu Hàng kịp lúc để đưa toàn bộ tướng rút lui an toàn!',
  '🌿 Mẹo khắc chế: Mã Lương giảm tới 68% sát thương Hỏa Công, còn Hoàng Nguyệt Anh giúp tháp thành miễn phạt Đêm Không Trăng!',
]);
const adTipText = ref(AD_TACTICAL_TIPS[0]);

let heroPortraitsPreloaded = false;
function preloadHeroPortraits() {
  if (heroPortraitsPreloaded || typeof window === 'undefined') return;
  heroPortraitsPreloaded = true;
  const run = () => {
    for (const hero of [...GENERAL_HERO_ROSTER, ...APPRENTICE_HEROES]) {
      if (!hero?.portrait) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = hero.portrait;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    }
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 600 });
  } else {
    window.setTimeout(run, 120);
  }
}

const ownedHeroMap = computed(() =>
  Object.fromEntries((army.ownedHeroes || []).map((h) => [h.heroId, h])),
);

const hasRecruitAlert = computed(() =>
  Boolean(
    army.heroWallet?.canClaimDailyEvent
    || (army.heroWallet?.chests || 0) > 0
    || (army.heroWallet?.recruitOrders || 0) > 0,
  ),
);

const heroVaultCards = computed(() =>
  GENERAL_HERO_ROSTER.map((hero) => {
    const owned = ownedHeroMap.value[hero.id] || null;
    const rMeta = HERO_RARITY_META[hero.rarity] || HERO_RARITY_META.R;
    const bonuses = computeHeroPowerBonuses(hero.id, owned);
    const starRule = owned ? STAR_UPGRADE_RULES.costs[owned.stars] : null;
    const nextNeedShards = starRule?.shards || null;
    const totalAvailShards = owned ? Number(owned.shards || 0) + Number(army.heroWallet?.universalShards || 0) : 0;
    const canStarUp = Boolean(
      owned
      && nextNeedShards !== null
      && totalAvailShards >= nextNeedShards
      && army.gold >= Number(starRule?.gold || 0),
    );
    return {
      ...hero,
      rMeta,
      owned,
      isOwned: Boolean(owned),
      isFallen: Boolean(owned?.isFallen),
      fallenAt: owned?.fallenAt || null,
      fallenReason: owned?.fallenReason || null,
      reviveCost: getHeroReviveCost(hero),
      stars: owned ? owned.stars : 0,
      shards: owned ? owned.shards : 0,
      bonuses,
      nextNeedShards,
      nextStarGold: starRule?.gold || null,
      totalAvailShards,
      canStarUp,
      holdingRole: roleHoldingHero(hero.id),
    };
  }),
);

const RARITY_FILTER_TABS = Object.freeze([
  { id: 'ALL', label: 'Tất Cả', color: '#f8fafc' },
  { id: 'UR', label: 'UR', color: HERO_RARITY_META.UR.color },
  { id: 'SSR', label: 'SSR', color: HERO_RARITY_META.SSR.color },
  { id: 'SR', label: 'SR', color: HERO_RARITY_META.SR.color },
  { id: 'R', label: 'R', color: HERO_RARITY_META.R.color },
]);

const ARCHETYPE_FILTER_TABS = Object.freeze([
  { id: 'ALL', label: 'Mọi Hệ', icon: '✦', color: '#f8fafc' },
  ...HERO_ARCHETYPE_ORDER.map((code) => ({
    id: code,
    label: HERO_ARCHETYPES[code].short,
    icon: HERO_ARCHETYPES[code].icon,
    color: HERO_ARCHETYPES[code].color,
  })),
]);

function buildRarityCounts(archFilter) {
  const counts = { ALL: 0, UR: 0, SSR: 0, SR: 0, R: 0 };
  for (const h of heroVaultCards.value) {
    if (archFilter !== 'ALL' && h.archetype !== archFilter) continue;
    counts.ALL += 1;
    if (counts[h.rarity] !== undefined) counts[h.rarity] += 1;
  }
  return counts;
}

function buildArchCounts(rarityFilter) {
  const counts = { ALL: 0, XUNG_KICH: 0, MUU_LUOC: 0, KIEN_THU: 0, HAU_CAN: 0 };
  for (const h of heroVaultCards.value) {
    if (rarityFilter !== 'ALL' && h.rarity !== rarityFilter) continue;
    counts.ALL += 1;
    if (counts[h.archetype] !== undefined) counts[h.archetype] += 1;
  }
  return counts;
}

const vaultRarityCounts = computed(() => buildRarityCounts(vaultArchFilter.value));
const vaultArchCounts = computed(() => buildArchCounts(vaultRarityFilter.value));
const appointRarityCounts = computed(() => buildRarityCounts(appointArchFilter.value));
const appointArchCounts = computed(() => buildArchCounts(appointRarityFilter.value));

function selectVaultRarity(id) {
  vaultRarityFilter.value = id;
  if (id !== 'ALL' && vaultArchFilter.value !== 'ALL') {
    const matchCount = heroVaultCards.value.filter((c) => c.rarity === id && c.archetype === vaultArchFilter.value).length;
    if (matchCount === 0) vaultArchFilter.value = 'ALL';
  }
}

function selectVaultArch(id) {
  vaultArchFilter.value = id;
  if (id !== 'ALL' && vaultRarityFilter.value !== 'ALL') {
    const matchCount = heroVaultCards.value.filter((c) => c.archetype === id && c.rarity === vaultRarityFilter.value).length;
    if (matchCount === 0) vaultRarityFilter.value = 'ALL';
  }
}

function selectAppointRarity(id) {
  appointRarityFilter.value = id;
  if (id !== 'ALL' && appointArchFilter.value !== 'ALL') {
    const matchCount = heroVaultCards.value.filter((c) => c.rarity === id && c.archetype === appointArchFilter.value).length;
    if (matchCount === 0) appointArchFilter.value = 'ALL';
  }
}

function selectAppointArch(id) {
  appointArchFilter.value = id;
  if (id !== 'ALL' && appointRarityFilter.value !== 'ALL') {
    const matchCount = heroVaultCards.value.filter((c) => c.archetype === id && c.rarity === appointRarityFilter.value).length;
    if (matchCount === 0) appointRarityFilter.value = 'ALL';
  }
}

const filteredVaultCards = computed(() =>
  heroVaultCards.value.filter((c) =>
    (vaultRarityFilter.value === 'ALL' || c.rarity === vaultRarityFilter.value)
    && (vaultArchFilter.value === 'ALL' || c.archetype === vaultArchFilter.value),
  ),
);

const filteredAppointCards = computed(() =>
  heroVaultCards.value.filter((c) =>
    (appointRarityFilter.value === 'ALL' || c.rarity === appointRarityFilter.value)
    && (appointArchFilter.value === 'ALL' || c.archetype === appointArchFilter.value),
  ),
);

const apprenticeCards = computed(() =>
  APPRENTICE_HEROES.map((hero) => {
    const rMeta = HERO_RARITY_META.N;
    const bonuses = computeHeroPowerBonuses(hero.id, null);
    return {
      ...hero,
      rMeta,
      owned: null,
      isOwned: true,
      isApprentice: true,
      isFallen: false,
      fallenAt: null,
      fallenReason: null,
      reviveCost: getHeroReviveCost('R'),
      stars: 1,
      shards: 0,
      bonuses,
      nextNeedShards: null,
      nextStarGold: null,
      totalAvailShards: 0,
      canStarUp: false,
      holdingRole: roleHoldingHero(hero.id),
    };
  }),
);

const activeLineupSynergy = computed(() =>
  evaluateLineupSynergy(
    (army.generals || []).filter((g) => isGeneralActive(g) && !isGeneralFallen(g)),
  ),
);

function isGeneralActive(g) {
  return Boolean(g?.isUnlocked || g?.isProvisional);
}

const fallenHeroCards = computed(() => heroVaultCards.value.filter((c) => c.isOwned && c.isFallen));
const reviveTargetCard = computed(() =>
  reviveTargetHeroId.value ? heroVaultCards.value.find((c) => c.id === reviveTargetHeroId.value) || null : null,
);

function isGeneralFallen(g) {
  if (!isGeneralActive(g)) return false;
  const hero = getHeroForGeneral(g);
  if (hero?.isApprentice) return false;
  const owned = getOwnedForGeneral(g);
  return Boolean(owned?.isFallen);
}

function canReviveHero(hc, mode = 'STANDARD') {
  if (!hc?.isOwned || !hc.isFallen) return false;
  const cost = hc.reviveCost || getHeroReviveCost(hc);
  const haveElixirs = Number(army.heroWallet?.reviveElixirs || 0);
  if (mode === 'PURE_ELIXIR') {
    return haveElixirs >= Number(cost.fastElixirs || 1);
  }
  const haveShards = Number(hc.shards || 0) + Number(army.heroWallet?.universalShards || 0);
  return haveElixirs >= Number(cost.elixirs || 1)
    && haveShards >= Number(cost.shards || 0)
    && army.gold >= Number(cost.gold || 0);
}

function openReviveModal(heroId) {
  if (!heroId) return;
  reviveTargetHeroId.value = heroId;
}

async function handleReviveHero(heroId, mode = 'STANDARD') {
  if (!heroId || army.busy) return;
  try {
    await army.reviveHero(heroId, mode);
    reviveTargetHeroId.value = null;
  } catch { /* error shown in banner */ }
}

function stopAdTimer() {
  if (adTimerHandle) {
    window.clearInterval(adTimerHandle);
    adTimerHandle = null;
  }
}

async function openRewardedAdModal() {
  if (!army.heroWallet?.canWatchAdRevive || army.busy) return;
  // Hook sẵn cho SDK quảng cáo thực tế (AdSense / AdMob / Unity / Poki) sau này:
  if (typeof window !== 'undefined' && typeof window.__GAME_REWARDED_AD_HOOK__ === 'function') {
    try {
      const ok = await window.__GAME_REWARDED_AD_HOOK__('REVIVE_PHARMACY');
      if (ok) await army.claimAdElixir('REVIVE_PHARMACY');
      return;
    } catch { /* fallback modal */ }
  }
  stopAdTimer();
  adTipText.value = AD_TACTICAL_TIPS[Math.floor(Math.random() * AD_TACTICAL_TIPS.length)];
  adCountdown.value = 5;
  adClaiming.value = false;
  adModalOpen.value = true;
  adTimerHandle = window.setInterval(() => {
    if (adCountdown.value > 0) {
      adCountdown.value -= 1;
    } else {
      stopAdTimer();
    }
  }, 1000);
}

function closeAdModal() {
  if (adClaiming.value) return;
  stopAdTimer();
  adModalOpen.value = false;
}

async function confirmClaimAdElixir() {
  if (adCountdown.value > 0 || adClaiming.value) return;
  adClaiming.value = true;
  try {
    await army.claimAdElixir('REVIVE_PHARMACY');
    stopAdTimer();
    adModalOpen.value = false;
  } catch {
    // error displayed in banner
  } finally {
    adClaiming.value = false;
  }
}

function getGeneralBonuses(g) {
  const hero = getHeroForGeneral(g);
  const owned = ownedHeroMap.value[hero.id] || null;
  return computeHeroPowerBonuses(hero.id, owned);
}

function getEffectiveGeneralStats(g) {
  if (!isGeneralActive(g)) return g?.stats || { attack: 65, defense: 65, speed: 65, leadership: 70 };
  const hero = getHeroForGeneral(g);
  const hb = getGeneralBonuses(g);
  const mult = 1 + hb.statPct;
  const baseAtk = g.isProvisional && hero.isApprentice ? 62 : Number(g.stats?.attack || 65);
  const baseDef = g.isProvisional && hero.isApprentice ? 62 : Number(g.stats?.defense || 65);
  const baseSpd = g.isProvisional && hero.isApprentice ? 64 : Number(g.stats?.speed || 65);
  const baseLead = g.isProvisional && hero.isApprentice ? 66 : Number(g.stats?.leadership || 70);
  return {
    attack: Math.round(baseAtk * mult) + hb.gearBonus.attack,
    defense: Math.round(baseDef * mult) + hb.gearBonus.defense,
    speed: Math.round(baseSpd * mult) + hb.gearBonus.speed,
    leadership: Math.round(baseLead * mult) + hb.gearBonus.leadership,
  };
}

const inspectedHeroCard = computed(() =>
  inspectHeroId.value ? heroVaultCards.value.find((c) => c.id === inspectHeroId.value) || null : null,
);

const appointCurrentHeroId = computed(() => {
  if (!appointPickerRole.value) return '';
  return army.generals.find((x) => x.role === appointPickerRole.value)?.heroId || '';
});

function getHeroForGeneral(g) {
  return getHeroById(g?.heroId, g?.role, Boolean(g?.isProvisional));
}

function getOwnedForGeneral(g) {
  const hero = getHeroForGeneral(g);
  return ownedHeroMap.value[hero.id] || null;
}

function getHeroRarityMeta(hero) {
  return HERO_RARITY_META[hero?.rarity] || HERO_RARITY_META.SR;
}

function roleHoldingHero(heroId) {
  const found = (army.generals || []).find((g) => (g.isUnlocked || g.isProvisional) && g.heroId === heroId);
  return found ? localizeGeneralRole(found.role, 'barracks', found.roleName) : '';
}

function openAppointPicker(g) {
  if (!isGeneralActive(g)) return;
  appointRarityFilter.value = 'ALL';
  appointArchFilter.value = 'ALL';
  appointPickerRole.value = g.role;
}

const appointApprenticeOption = computed(() => {
  const role = appointPickerRole.value;
  if (!role) return null;
  const appId = DEFAULT_APPRENTICE_BY_ROLE[role];
  if (!appId) return null;
  return apprenticeCards.value.find((a) => a.id === appId) || null;
});

function handleSelectHeroForRole(heroCard) {
  const role = appointPickerRole.value;
  if (!role || !heroCard?.id) return;
  if (!heroCard.isOwned) {
    appointPickerRole.value = null;
    activeTab.value = 'RECRUIT';
    return;
  }
  if (heroCard.isFallen) {
    appointPickerRole.value = null;
    openReviveModal(heroCard.id);
    return;
  }
  // Đóng popup & cập nhật ngay lập tức (0ms), đồng bộ server ở nền nhờ optimistic update trong army.store
  nameDrafts[role] = heroCard.name;
  appointPickerRole.value = null;
  army.appointGeneral(role, heroCard.id).catch(() => {});
}

function closeGachaModal() {
  if (gachaSummoning.value) return;
  gachaModalOpen.value = false;
  gachaRevealResults.value = null;
}

function closeChestModal() {
  if (chestOpening.value) return;
  chestModalOpen.value = false;
  chestRevealDrops.value = null;
}

async function handleOpenChest(count) {
  if (army.busy || chestOpening.value) return;
  chestPendingCount.value = count;
  chestModalOpen.value = true;
  chestOpening.value = true;
  chestRevealDrops.value = null;
  const startedAt = performance.now();
  try {
    const res = await army.openHeroChest(count);
    const waitLeft = Math.max(0, 240 - (performance.now() - startedAt));
    if (waitLeft > 0) await new Promise((r) => setTimeout(r, waitLeft));
    if (res?.drops?.length) {
      chestBatchId.value += 1;
      chestRevealDrops.value = res.drops;
    } else {
      chestModalOpen.value = false;
    }
  } catch {
    chestModalOpen.value = false;
  } finally {
    chestOpening.value = false;
  }
}

async function handleRecruit(count) {
  if (army.busy || gachaSummoning.value) return;
  gachaPendingCount.value = count;
  gachaModalOpen.value = true;
  gachaSummoning.value = true;
  gachaRevealResults.value = null;
  const startedAt = performance.now();
  try {
    const res = await army.recruitHeroes(count);
    const waitLeft = Math.max(0, 280 - (performance.now() - startedAt));
    if (waitLeft > 0) await new Promise((r) => setTimeout(r, waitLeft));
    if (res?.results?.length) {
      gachaBatchId.value += 1;
      gachaRevealResults.value = res.results;
    } else {
      gachaModalOpen.value = false;
    }
  } catch {
    gachaModalOpen.value = false;
  } finally {
    gachaSummoning.value = false;
  }
}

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
    const hero = getHeroForGeneral(g);
    nameDrafts[g.role] = g.isUnlocked ? resolveHeroDisplayName(g.customName, hero) : localizeGeneralRole(g.role, 'barracks', g.roleName);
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
      const hero = getHeroForGeneral(g);
      nameDrafts[g.role] = g.isUnlocked ? resolveHeroDisplayName(g.customName, hero) : localizeGeneralRole(g.role, 'barracks', g.roleName);
    }
  } catch { /* error shown in banner */ }
}

onMounted(() => {
  refresh();
  preloadHeroPortraits();
});

onBeforeUnmount(() => {
  stopAdTimer();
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
        <span class="scroll-pill" title="Binh Pháp — dùng lĩnh ngộ Trận Pháp chiến thuật">
          <ScrollText :size="14" /> <b>{{ strategy.scrolls }}</b> Binh Pháp
        </span>
        <span class="merit-pill" :style="{ '--rc': rankProgress.current.color }" title="Quân Công — tích lũy từ nâng cấp & vượt ải để thăng Quan Tước">
          <Award :size="14" /> <b>{{ currentMerit }}</b> Quân Công
        </span>
        <span class="gold-pill">
          <Coins :size="15" /> <b>{{ army.gold.toLocaleString('vi-VN') }}</b> {{ t('campaign.gold') }}
        </span>
        <button
          type="button"
          class="button sm checkin-btn"
          :class="canCheckin ? 'button-crimson' : 'button-ghost'"
          :disabled="!canCheckin"
          @click="strategy.claimDailyCheckin()"
        >
          <CalendarCheck :size="14" />
          {{ canCheckin ? 'Điểm Danh' : `Đã Điểm Danh (${strategy.checkinStreak}d)` }}
        </button>
        <button type="button" class="icon-button" :title="t('army.reloadTip')" :disabled="army.loading" @click="refresh">
          <RefreshCw :size="16" :class="{ spin: army.loading }" />
        </button>
      </div>
    </header>

    <!-- Dải Quan Tước & Trận Pháp đang kích hoạt -->
    <div class="command-ribbon">
      <div class="rank-banner" :style="{ '--rc': rankProgress.current.color }">
        <span class="rank-seal-chip">{{ rankProgress.current.badge }}</span>
        <div class="rank-copy">
          <div class="rank-title-line">
            <b>{{ rankProgress.current.title }}</b>
            <small>{{ rankProgress.current.aura }}</small>
          </div>
          <div class="rank-bar-row">
            <div class="rank-bar">
              <div class="rank-bar-fill" :style="{ width: `${rankProgress.progressPct}%` }" />
            </div>
            <span v-if="rankProgress.next" class="rank-next">{{ currentMerit }}/{{ rankProgress.next.minMerit }} → {{ rankProgress.next.title }}</span>
            <span v-else class="rank-next">Đỉnh Phong Quân Tước</span>
          </div>
        </div>
      </div>

      <button type="button" class="doctrine-chip" :style="{ '--dc': activeDoctrine.color }" @click="activeTab = 'DOCTRINE'">
        <Compass :size="16" />
        <span>
          <small>Trận Pháp Đang Kích Hoạt</small>
          <b>{{ activeDoctrine.name }} · {{ activeDoctrine.tag }}</b>
        </span>
      </button>
    </div>

    <div class="army-nav-shell">
      <nav class="army-tabs" aria-label="Nhóm mục Quân Doanh">
        <button
          type="button"
          class="army-group-btn g-heroes"
          :class="{ active: activeArmyGroup === 'HEROES' }"
          @click="selectArmyGroup('HEROES')"
        >
          <Crown :size="16" />
          <span>Tướng Lĩnh</span>
          <span v-if="hasRecruitAlert" class="afford-dot" />
          <ChevronDown :size="14" class="nav-caret" :class="{ open: activeArmyGroup === 'HEROES' }" />
        </button>

        <button
          type="button"
          class="army-group-btn g-forces"
          :class="{ active: activeArmyGroup === 'FORCES' }"
          @click="selectArmyGroup('FORCES')"
        >
          <Swords :size="16" />
          <span>Quân Lực &amp; Thành Trì</span>
          <span v-if="canAffordCitadel" class="afford-dot" />
          <ChevronDown :size="14" class="nav-caret" :class="{ open: activeArmyGroup === 'FORCES' }" />
        </button>

        <button
          type="button"
          class="army-group-btn g-strategy"
          :class="{ active: activeArmyGroup === 'STRATEGY' }"
          @click="selectArmyGroup('STRATEGY')"
        >
          <Compass :size="16" />
          <span>Chiến Lược</span>
          <span v-if="canCheckin || campaign.canAffordAny" class="afford-dot" />
          <ChevronDown :size="14" class="nav-caret" :class="{ open: activeArmyGroup === 'STRATEGY' }" />
        </button>
      </nav>

      <!-- Thanh con chỉ hiện 2 mục của nhóm đang chọn -->
      <div v-if="activeArmyGroup === 'HEROES'" class="army-subtabs" role="tablist">
        <button
          type="button"
          class="army-sub-btn"
          :class="{ active: activeTab === 'GENERALS' }"
          @click="selectArmyTab('GENERALS')"
        >
          <Crown :size="14" /> {{ t('army.tabGenerals', { cur: army.generals.filter((g) => g.isUnlocked || g.isProvisional).length, total: army.generals.length }) }}
        </button>
        <button
          type="button"
          class="army-sub-btn"
          :class="{ active: activeTab === 'RECRUIT' }"
          @click="selectArmyTab('RECRUIT')"
        >
          <Sparkles :size="14" /> Điểm Tướng Đài ({{ army.ownedHeroes.length }}/{{ GENERAL_HERO_ROSTER.length }})
          <span v-if="hasRecruitAlert" class="afford-dot" />
        </button>
      </div>

      <div v-else-if="activeArmyGroup === 'FORCES'" class="army-subtabs" role="tablist">
        <button
          type="button"
          class="army-sub-btn"
          :class="{ active: activeTab === 'UNITS' }"
          @click="selectArmyTab('UNITS')"
        >
          <Swords :size="14" /> {{ t('army.tabUnits', { cur: army.units.filter((u) => u.isUnlocked).length, total: army.units.length }) }}
        </button>
        <button
          type="button"
          class="army-sub-btn"
          :class="{ active: activeTab === 'CITADEL' }"
          @click="selectArmyTab('CITADEL')"
        >
          <Castle :size="14" /> {{ t('citadel.tabTitle') }}
          <span v-if="canAffordCitadel" class="afford-dot" />
        </button>
      </div>

      <div v-else class="army-subtabs" role="tablist">
        <button
          type="button"
          class="army-sub-btn"
          :class="{ active: activeTab === 'DOCTRINE' }"
          @click="selectArmyTab('DOCTRINE')"
        >
          <Compass :size="14" /> Binh Pháp Trận Đồ
          <span v-if="canCheckin" class="afford-dot" />
        </button>
        <button
          type="button"
          class="army-sub-btn"
          :class="{ active: activeTab === 'CAMPAIGN_UPGRADE' }"
          @click="selectArmyTab('CAMPAIGN_UPGRADE')"
        >
          <ArrowUpCircle :size="14" /> {{ t('army.tabCampaignUpgrade') }}
          <span v-if="campaign.canAffordAny" class="afford-dot" />
        </button>
      </div>
    </div>

    <div v-if="army.error" class="alert alert-error army-alert">{{ army.error }}</div>
    <div v-else-if="army.notice" class="alert alert-success army-alert">{{ army.notice }}</div>
    <div v-else-if="strategy.feedback" class="alert alert-success army-alert">{{ strategy.feedback }}</div>

    <LoadingState v-if="army.loading && !army.loaded" />

    <Transition v-else name="tab-slide" mode="out-in">
    <!-- TAB QUẢN LÝ TƯỚNG -->
    <div v-if="activeTab === 'GENERALS'" key="GENERALS" class="generals-tab-wrap">
      <!-- BẢNG VÒNG TRÒN KHẮC CHẾ 4 HỆ & THỐNG SOÁI HỢP TRẬN (ĐỒNG BỘ TRỰC TIẾP VÀO TRẬN ĐẤU) -->
      <section class="hero-synergy-panel">
        <div class="hsp-top">
          <div class="hsp-cycle">
            <span class="hsp-title">⚔️ Hệ Khắc Chế Võ Tướng:</span>
            <span class="arch-chip" :style="{ color: HERO_ARCHETYPES.XUNG_KICH.color, borderColor: HERO_ARCHETYPES.XUNG_KICH.border, background: HERO_ARCHETYPES.XUNG_KICH.bg }">⚡ Xung Kích</span>
            <ArrowRight :size="14" class="c-arrow" />
            <span class="arch-chip" :style="{ color: HERO_ARCHETYPES.MUU_LUOC.color, borderColor: HERO_ARCHETYPES.MUU_LUOC.border, background: HERO_ARCHETYPES.MUU_LUOC.bg }">🏹 Mưu Lược</span>
            <ArrowRight :size="14" class="c-arrow" />
            <span class="arch-chip" :style="{ color: HERO_ARCHETYPES.KIEN_THU.color, borderColor: HERO_ARCHETYPES.KIEN_THU.border, background: HERO_ARCHETYPES.KIEN_THU.bg }">🛡️ Kiên Thủ</span>
            <ArrowRight :size="14" class="c-arrow" />
            <span class="arch-chip" :style="{ color: HERO_ARCHETYPES.XUNG_KICH.color, borderColor: HERO_ARCHETYPES.XUNG_KICH.border, background: HERO_ARCHETYPES.XUNG_KICH.bg }">⚡ Xung Kích</span>
            <em class="hsp-mult">+{{ Math.round(ARCHETYPE_COUNTER_RULES.advantageAtkBonus * 100) }}% Công / -{{ Math.round(ARCHETYPE_COUNTER_RULES.disadvantageAtkPenalty * 100) }}% Địch</em>
          </div>
          <div class="hsp-haucan">
            <span class="arch-chip" :style="{ color: HERO_ARCHETYPES.HAU_CAN.color, borderColor: HERO_ARCHETYPES.HAU_CAN.border, background: HERO_ARCHETYPES.HAU_CAN.bg }">🌿 Hậu Cần</span>
            <small>Không bị khắc hệ · Đặc trị Hỏa Công, Đêm Không Trăng &amp; Đánh Dài Hơi</small>
          </div>
        </div>

        <div class="hsp-live">
          <div class="hsp-counts">
            <span
              v-for="code in HERO_ARCHETYPE_ORDER"
              :key="`hc-${code}`"
              class="hsp-count-pill"
              :class="{ zero: activeLineupSynergy.counts[code] === 0 }"
              :style="{ '--ac': HERO_ARCHETYPES[code].color }"
            >
              {{ HERO_ARCHETYPES[code].icon }} {{ HERO_ARCHETYPES[code].short }}: <b>{{ activeLineupSynergy.counts[code] }}</b>
            </span>
            <span
              class="hsp-cost-pill"
              :class="{ lean: activeLineupSynergy.isLean, heavy: activeLineupSynergy.isHeavy }"
              title="Điểm Chỉ Huy: UR 5đ · SSR 4đ · SR 3đ · R 2đ. Giữ ≤ 20đ khi ra ≥ 4 tướng để kích hoạt Quân Đoàn Tinh Nhuệ!"
            >
              🎖️ Điểm Chỉ Huy: <b>{{ activeLineupSynergy.totalCost }}</b>/{{ activeLineupSynergy.recommendedMaxCost }}
            </span>
          </div>
          <div v-if="activeLineupSynergy.badges.length" class="hsp-badges">
            <div
              v-for="b in activeLineupSynergy.badges"
              :key="b.id"
              class="hsp-badge"
              :class="b.tone"
            >
              <b>{{ b.icon }} {{ b.label }}</b>
              <small>{{ b.detail }}</small>
            </div>
          </div>
        </div>
        <!-- THANH HỒI HỒN DƯỢC ĐƯỜNG: CỬU CHUYỂN HOÀN HỒN ĐAN · CẢNH BÁO TỬ TRẬN · QUẢNG CÁO / THƯƠNG HỘI -->
        <div class="hsp-pharmacy-strip" :class="{ 'has-fallen': fallenHeroCards.length > 0 }">
          <div class="hps-left">
            <span class="elixir-pill" :title="REVIVE_ELIXIR_META.desc">
              {{ REVIVE_ELIXIR_META.icon }} <b>{{ army.heroWallet.reviveElixirs ?? 0 }}</b> {{ REVIVE_ELIXIR_META.name }}
            </span>
            <span v-if="fallenHeroCards.length" class="fallen-alert-pill">
              🕯️ <b>{{ fallenHeroCards.length }}</b> Võ Tướng Tử Trận (không thể ra trận)
            </span>
            <small v-else class="hps-hint">
              🛡️ Mẹo Sinh Tử: Tướng tử trận sẽ vắng mặt trận sau — hãy bảo vệ danh tướng hoặc đầu hàng sớm khi thất thế!
            </small>
          </div>
          <div class="hps-actions">
            <button
              type="button"
              class="pharmacy-btn ad"
              :disabled="army.busy || !army.heroWallet.canWatchAdRevive"
              @click="openRewardedAdModal"
            >
              📺 {{ army.heroWallet.canWatchAdRevive ? `Xem QC +1 Đan (${army.heroWallet.adReviveToday}/${army.heroWallet.adReviveLimit})` : `Hết lượt QC (${army.heroWallet.adReviveLimit}/${army.heroWallet.adReviveLimit})` }}
            </button>
            <button
              type="button"
              class="pharmacy-btn hall"
              @click="pharmacyModalOpen = true"
            >
              🏮 Hồi Hồn Dược Đường
            </button>
          </div>
        </div>
      </section>

    <div class="generals-grid">
      <article
        v-for="g in army.generals"
        :key="g.role"
        class="gen-card"
        :class="{ locked: !isGeneralActive(g), provisional: g.isProvisional, 'is-fallen': isGeneralFallen(g) }"
        :style="{ '--gc': GENERAL_ROLE_META[g.role]?.color || '#d8ae62' }"
      >
        <header class="gen-stage">
          <button
            type="button"
            class="portrait-frame gen-portrait-frame clickable-portrait"
            :title="isGeneralActive(g) ? `Xem chi tiết & tứ diện ${getHeroForGeneral(g).name}` : 'Chức vụ chưa mở khóa'"
            @click="isGeneralActive(g) ? openHeroShowcase(getHeroForGeneral(g).id, isApprenticeHero(getHeroForGeneral(g).id) ? 'APPRENTICE' : 'ALL') : null"
          >
            <img
              :src="getHeroForGeneral(g).portrait"
              :alt="getHeroForGeneral(g).name"
              class="hero-portrait-img"
              :class="{ locked: !isGeneralActive(g), fallen: isGeneralFallen(g) }"
              loading="lazy"
            />
            <span class="portrait-crest">
              <GeneralBannerIcon :role="g.role" :size="20" />
            </span>
            <span v-if="!isGeneralActive(g)" class="portrait-lock-seal" aria-hidden="true">
              <Lock :size="16" />
            </span>
            <span v-else-if="isGeneralFallen(g)" class="portrait-fallen-seal">
              🕯️ TỬ TRẬN
            </span>
            <span v-else class="portrait-view-hint">👁️ Tứ Diện</span>
          </button>

          <div class="gen-meta">
            <div class="gen-meta-top">
              <span class="role-tag">{{ localizeGeneralRole(g.role, 'barracks', g.roleName) }}</span>
              <span v-if="g.isProvisional" class="prov-pill">🔰 Tạm Quyền</span>
              <span v-else class="lv-pill">Lv.{{ g.level }}/{{ maxLv }}</span>
            </div>
            <div class="gen-name-line">
              <h3>{{ isGeneralActive(g) ? (getHeroForGeneral(g).isApprentice ? getHeroForGeneral(g).name : resolveHeroDisplayName(g.customName, getHeroForGeneral(g))) : localizeGeneralRole(g.role, 'barracks', g.roleName) }}</h3>
              <div v-if="isGeneralActive(g)" class="gen-head-btns">
                <button
                  v-if="isGeneralFallen(g)"
                  type="button"
                  class="revive-btn"
                  :disabled="army.busy"
                  :title="`Dùng ${REVIVE_ELIXIR_META.name} hồi sinh võ tướng này`"
                  @click="openReviveModal(getHeroForGeneral(g).id)"
                >
                  {{ REVIVE_ELIXIR_META.icon }} Hồi Sinh
                </button>
                <button
                  type="button"
                  class="appoint-btn"
                  :disabled="army.busy"
                  :title="g.isProvisional ? 'Bổ nhiệm Danh Tướng vừa chiêu mộ vào ô Tập Sự này để ra trận ngay!' : 'Bổ nhiệm võ tướng khác từ Dàn Võ Tướng lên chức vụ này'"
                  @click="openAppointPicker(g)"
                >
                  ⚔️ {{ g.isProvisional ? 'Đổi Tướng' : 'Bổ Nhiệm' }}
                </button>
              </div>
            </div>
            <p class="gen-focus">
              <template v-if="isGeneralActive(g)">
                <span class="rarity-mini-pill" :style="{ color: getHeroRarityMeta(getHeroForGeneral(g)).color, borderColor: getHeroRarityMeta(getHeroForGeneral(g)).border, background: getHeroRarityMeta(getHeroForGeneral(g)).bg }">
                  {{ getHeroForGeneral(g).isApprentice ? 'Tập Sự' : getHeroForGeneral(g).rarity }} · {{ getHeroCommandCost(getHeroForGeneral(g)) }}đ
                </span>
                <span
                  class="arch-mini-pill"
                  :style="{ color: getHeroArchetype(getHeroForGeneral(g)).color, borderColor: getHeroArchetype(getHeroForGeneral(g)).border, background: getHeroArchetype(getHeroForGeneral(g)).bg }"
                >
                  {{ getHeroArchetype(getHeroForGeneral(g)).icon }} {{ getHeroArchetype(getHeroForGeneral(g)).short }}
                </span>
                <span v-if="!getHeroForGeneral(g).isApprentice" class="stars-mini">{{ '★'.repeat(getOwnedForGeneral(g)?.stars || 1) }}</span>
              </template>
              <template v-else>
                {{ GENERAL_ROLE_META[g.role]?.focus }}
              </template>
            </p>
            <div class="lv-track" aria-hidden="true">
              <div class="lv-track-fill" :style="{ width: `${Math.round((g.level / maxLv) * 100)}%` }" />
            </div>
          </div>
        </header>

        <!-- Đặt tên / Ngẫu nhiên (khóa gọn cùng chiều cao khi chưa chiêu mộ) -->
        <div v-if="g.isUnlocked" class="rename-row">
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
        <div v-else-if="g.isProvisional" class="rename-row prov-note-row">
          <span>🔰 <b>Ra trận Tạm Quyền:</b> Mang theo được ngay (có thể đổi bằng tướng chiêu mộ!)</span>
        </div>
        <div v-else class="rename-row rename-locked" aria-hidden="true">
          <Lock :size="13" />
          <span>Chưa chiêu mộ · Thông số cơ bản đang khóa</span>
        </div>

        <!-- Cảnh báo Tử Trận trên thẻ chức vụ -->
        <div v-if="isGeneralFallen(g)" class="gen-fallen-strip">
          <span>🕯️ <b>Đang Tử Trận</b> — {{ getOwnedForGeneral(g)?.fallenReason || 'Ngã xuống nơi sa trường' }}. Sẽ không ra trận cho đến khi hồi sinh hoặc thay tướng khác!</span>
        </div>

        <!-- Nội tại khắc chế thực chiến (đã nhân theo Sao hiện tại) -->
        <div v-if="isGeneralActive(g)" class="gen-trait-box">
          <div class="gtb-head">
            <b>{{ getGeneralBonuses(g).trait.icon }} {{ getGeneralBonuses(g).trait.name }}</b>
            <span>{{ getGeneralBonuses(g).trait.counterTag }}</span>
          </div>
          <small>{{ getGeneralBonuses(g).trait.description }}</small>
        </div>

        <!-- 4 chỉ số thực tế (đã cộng Sao + 3 Món Trang Bị & áp thẳng vào giao tranh!) -->
        <div class="stats-4 gen-stats" :class="{ 'locked-section': !isGeneralActive(g) }">
          <div class="stat-item st-atk">
            <span><Swords :size="11" /> {{ t('army.statAtk') }}</span>
            <b>{{ getEffectiveGeneralStats(g).attack }}</b>
            <i class="stat-bar"><em :style="{ width: `${statBarPct(getEffectiveGeneralStats(g).attack, 180)}%` }" /></i>
          </div>
          <div class="stat-item st-def">
            <span><Shield :size="11" /> {{ t('army.statDef') }}</span>
            <b>{{ getEffectiveGeneralStats(g).defense }}</b>
            <i class="stat-bar"><em :style="{ width: `${statBarPct(getEffectiveGeneralStats(g).defense, 180)}%` }" /></i>
          </div>
          <div class="stat-item st-spd">
            <span><Zap :size="11" /> {{ t('army.statSpd') }}</span>
            <b>{{ getEffectiveGeneralStats(g).speed }}</b>
            <i class="stat-bar"><em :style="{ width: `${statBarPct(getEffectiveGeneralStats(g).speed, 160)}%` }" /></i>
          </div>
          <div class="stat-item st-lead">
            <span><Crown :size="11" /> {{ t('army.statLead') }}</span>
            <b>{{ getEffectiveGeneralStats(g).leadership }}</b>
            <i class="stat-bar"><em :style="{ width: `${statBarPct(getEffectiveGeneralStats(g).leadership, 200)}%` }" /></i>
          </div>
        </div>

        <!-- Ô kỹ năng (Slots) -->
        <div class="slots-section" :class="{ 'locked-section': !g.isUnlocked }">
          <small>{{ t('army.skillSlots', { used: g.isUnlocked ? g.skills.length : 0, open: g.isUnlocked ? g.unlockedSlots : 0, max: maxSlots }) }}</small>
          <div class="slots-row">
            <template v-for="idx in maxSlots" :key="idx">
              <button
                v-if="g.isUnlocked && g.skills[idx - 1]"
                type="button"
                class="skill-slot filled"
                :title="`${getSkillMeta('GENERAL', g.skills[idx - 1])?.summary || ''}${t('army.clickToSwap')}`"
                @click="openSkillPicker('GENERAL', g, g.skills[idx - 1])"
              >
                <span>{{ getSkillMeta('GENERAL', g.skills[idx - 1])?.icon }}</span>
                <b>{{ getSkillMeta('GENERAL', g.skills[idx - 1])?.name }}</b>
              </button>
              <button
                v-else-if="g.isUnlocked && idx <= g.unlockedSlots"
                type="button"
                class="skill-slot open"
                @click="openSkillPicker('GENERAL', g, null)"
              >
                <Plus :size="14" /> {{ t('army.learnSkill') }}
              </button>
              <div v-else class="skill-slot closed" :title="g.isUnlocked ? slotUnlockHint(idx - 1) : t('army.unlockGeneral', { ch: generalUnlockChapter(g.role) })">
                <Lock :size="13" /> {{ t('army.slotN', { n: idx }) }}
              </div>
            </template>
          </div>
        </div>

        <footer class="card-foot">
          <div v-if="g.isProvisional" class="lock-banner lock-banner-foot prov-foot-banner">
            <span>🔰 Đang xuất trận Tạm Quyền · Vượt Chương {{ generalUnlockChapter(g.role) }} để phong chức Chính Thức (mở Nâng Cấp &amp; Kỹ Năng)</span>
          </div>
          <div v-else-if="!g.isUnlocked" class="lock-banner lock-banner-foot">
            <Lock :size="15" />
            <span>{{ t('army.unlockGeneral', { ch: generalUnlockChapter(g.role) }) }}</span>
          </div>
          <button
            v-else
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
      </article>
    </div>
    </div>

    <!-- TAB ĐIỂM TƯỚNG ĐÀI: CHIÊU MỘ · RƯƠNG · SỰ KIỆN · KHO VÕ TƯỚNG (SAO & TRANG BỊ) -->
    <div v-else-if="activeTab === 'RECRUIT'" key="RECRUIT" class="recruit-hub">
      <!-- 1. TÀI NGUYÊN CHIÊU MỘ + SỰ KIỆN + MỞ RƯƠNG -->
      <section class="rh-top-strip">
        <div class="rh-wallet-grid">
          <div class="rh-res-card gold-glow">
            <span>🎟️ Lệnh Chiêu Mộ</span>
            <b>{{ army.heroWallet.recruitOrders }}</b>
            <small>Chỉ nhận qua Sự Kiện &amp; Rương</small>
          </div>
          <div class="rh-res-card cyan-glow">
            <span>🎁 Rương Chiến Lợi</span>
            <b>{{ army.heroWallet.chests }}</b>
            <small>Mỗi ải thắng lần đầu tặng +1</small>
          </div>
          <div class="rh-res-card purple-glow">
            <span>💎 Mảnh Vạn Năng</span>
            <b>{{ army.heroWallet.universalShards }}</b>
            <small>Bù đột phá sao cho mọi tướng</small>
          </div>
          <div class="rh-res-card amber-glow">
            <span>⚒️ Đá Rèn Trang Bị</span>
            <b>{{ army.heroWallet.forgeStones }}</b>
            <small>Rèn Vũ Khí · Giáp · Bảo Vật</small>
          </div>
          <div class="rh-res-card lotus-glow">
            <span>{{ REVIVE_ELIXIR_META.icon }} {{ REVIVE_ELIXIR_META.shortName }}</span>
            <b>{{ army.heroWallet.reviveElixirs ?? 0 }}</b>
            <small>Hồi sinh danh tướng tử trận</small>
          </div>
        </div>

        <div class="rh-event-actions">
          <button
            type="button"
            class="rh-act-btn event"
            :disabled="army.busy || !army.heroWallet.canClaimDailyEvent"
            @click="army.claimDailyEvent()"
          >
            🎉 {{ army.heroWallet.canClaimDailyEvent ? 'Sự Kiện Hôm Nay (+2 Lệnh · +1 Rương · +10 Đá · +1 Hoàn Hồn Đan)' : 'Đã nhận Quà Sự Kiện hôm nay' }}
          </button>
          <button
            type="button"
            class="rh-act-btn pharmacy"
            @click="pharmacyModalOpen = true"
          >
            🏮 Dược Đường ({{ fallenHeroCards.length ? `${fallenHeroCards.length} Tử Trận` : 'Nhận Đan' }})
          </button>
          <button
            type="button"
            class="rh-act-btn chest"
            :disabled="army.busy || army.heroWallet.chests < 1"
            @click="handleOpenChest(1)"
          >
            🎁 Mở Rương ×1
          </button>
          <button
            v-if="army.heroWallet.chests >= 5"
            type="button"
            class="rh-act-btn chest-multi"
            :disabled="army.busy"
            @click="handleOpenChest(5)"
          >
            ✨ Mở Nhanh ×5
          </button>
        </div>
      </section>

      <!-- 2. ĐÀI CHIÊU MỘ CỔ PHONG (GACHA + BẢO HIỂM) -->
      <section class="rh-summon-stage">
        <div class="rh-summon-copy">
          <span class="role-tag">🏯 ĐIỂM TƯỚNG ĐÀI TAM QUỐC</span>
          <h3>Chiêu Mộ Danh Tướng — Tụ Nghĩa Thiên Hạ</h3>
          <p>
            Tỷ lệ công bằng (<b>4 UR · 4 SSR · 4 SR · 4 R</b> — tròn 16 Danh Tướng):
            <b style="color:#fb7185">UR {{ HERO_RARITY_META.UR.rate }}%</b> ·
            <b style="color:#facc15">SSR {{ HERO_RARITY_META.SSR.rate }}%</b> ·
            <b style="color:#c084fc">SR {{ HERO_RARITY_META.SR.rate }}%</b> ·
            <b style="color:#38bdf8">R {{ HERO_RARITY_META.R.rate }}%</b>.
            Quay trúng <b>SSR/UR</b> ưu tiên <b>70% tướng chưa có</b>; trùng hóa <b>Mảnh + 💎 Vạn Năng</b> để Đột Phá 5★ (tướng R 5★ đủ sức đấu ngang SSR/UR)!
          </p>
          <div class="rh-pity-bars">
            <div class="rh-pity-item">
              <span>Bảo Hiểm Danh/Thần Tướng: <b>{{ army.heroWallet.pitySr }}/{{ GACHA_PITY_RULES.srOrHigherAt }}</b></span>
              <i><em :style="{ width: `${Math.min(100, (army.heroWallet.pitySr / GACHA_PITY_RULES.srOrHigherAt) * 100)}%`, background: 'linear-gradient(90deg,#a855f7,#facc15)' }" /></i>
            </div>
            <div class="rh-pity-item">
              <span>Bảo Hiểm UR Tuyệt Thế: <b>{{ army.heroWallet.pityUr }}/{{ GACHA_PITY_RULES.urGuaranteedAt }}</b></span>
              <i><em :style="{ width: `${Math.min(100, (army.heroWallet.pityUr / GACHA_PITY_RULES.urGuaranteedAt) * 100)}%`, background: 'linear-gradient(90deg,#f59e0b,#fb7185)' }" /></i>
            </div>
          </div>
        </div>

        <div class="rh-summon-btns">
          <button
            type="button"
            class="summon-cta one"
            :disabled="army.busy || army.heroWallet.recruitOrders < 1"
            @click="handleRecruit(1)"
          >
            <span>✨ Chiêu Mộ ×1</span>
            <small>1 Lệnh Chiêu Mộ</small>
          </button>
          <button
            type="button"
            class="summon-cta ten"
            :disabled="army.busy || army.heroWallet.recruitOrders < 10"
            @click="handleRecruit(10)"
          >
            <span>🔥 Chiêu Mộ ×10</span>
            <small>10 Lệnh · Chắc chắn SR+/SSR</small>
          </button>
        </div>
      </section>

      <!-- 3. TỦ VÕ TƯỚNG (13 VÕ TƯỚNG CÂN BẰNG 4 PHẨM CHẤT: THIÊN PHÚ · SAO · 3 Ô TRANG BỊ) -->
      <section class="rh-vault">
        <div class="rh-vault-head">
          <h4>📚 Tủ Võ Tướng Chính Sử ({{ army.ownedHeroes.length }}/{{ GENERAL_HERO_ROSTER.length }} Đã Sở Hữu)</h4>
          <small>Bấm vào bất kỳ danh tướng nào để mở <b>Danh Tướng Lục (Tứ Diện · Chi Tiết · Đột Phá Sao · Rèn Trang Bị)</b></small>
        </div>
        <div class="filter-rows-wrap">
          <div class="rar-filter-bar">
            <span class="filter-row-label">Phẩm chất:</span>
            <button
              v-for="rf in RARITY_FILTER_TABS"
              :key="rf.id"
              type="button"
              class="rar-filter-pill"
              :class="{ active: vaultRarityFilter === rf.id, 'is-zero': vaultRarityCounts[rf.id] === 0 }"
              :style="{ '--rfc': rf.color }"
              @click="selectVaultRarity(rf.id)"
            >
              {{ rf.label }} <span>{{ vaultRarityCounts[rf.id] }}</span>
            </button>
          </div>
          <div class="rar-filter-bar">
            <span class="filter-row-label">Hệ tướng:</span>
            <button
              v-for="af in ARCHETYPE_FILTER_TABS"
              :key="`va-${af.id}`"
              type="button"
              class="rar-filter-pill"
              :class="{ active: vaultArchFilter === af.id, 'is-zero': vaultArchCounts[af.id] === 0 }"
              :style="{ '--rfc': af.color }"
              @click="selectVaultArch(af.id)"
            >
              {{ af.icon }} {{ af.label }} <span>{{ vaultArchCounts[af.id] }}</span>
            </button>
          </div>
        </div>
        <div class="rh-vault-grid">
          <button
            v-for="hc in filteredVaultCards"
            :key="hc.id"
            type="button"
            class="vault-hero-card"
            :class="{ locked: !hc.isOwned, 'can-up': hc.canStarUp, 'is-fallen': hc.isFallen }"
            :style="{ '--rc': hc.rMeta.color, '--rb': hc.rMeta.border, '--rg': hc.rMeta.glow }"
            @click="openHeroShowcase(hc.id, 'VAULT')"
          >
            <div class="vhc-ava-wrap">
              <img :src="hc.portrait" :alt="hc.name" class="vhc-img" :class="{ fallen: hc.isFallen }" decoding="async" />
              <span class="vhc-rar" :style="{ background: hc.rMeta.color }">{{ hc.rarity }}</span>
              <span v-if="!hc.isOwned" class="vhc-lock"><Lock :size="15" /></span>
              <span v-else-if="hc.isFallen" class="vhc-fallen-tag">🕯️ TỬ TRẬN</span>
              <span v-else-if="hc.canStarUp" class="vhc-up-dot" title="Đủ mảnh đột phá sao!" />
            </div>
            <div class="vhc-body">
              <div class="vhc-name-row">
                <b>{{ hc.name }}</b>
                <span v-if="hc.isOwned" class="vhc-stars">{{ '★'.repeat(hc.stars) }}</span>
              </div>
              <div class="vhc-arch-row">
                <span
                  class="arch-mini-pill"
                  :style="{ color: hc.bonuses.archetype.color, borderColor: hc.bonuses.archetype.border, background: hc.bonuses.archetype.bg }"
                >
                  {{ hc.bonuses.archetype.icon }} {{ hc.bonuses.archetype.short }}
                </span>
                <span class="vhc-cost-chip">{{ hc.bonuses.commandCost }}đ</span>
                <span class="vhc-counter-chip">{{ hc.bonuses.trait.counterTag }}</span>
              </div>
              <div class="vhc-talent">{{ hc.bonuses.trait.icon }} <b>{{ hc.bonuses.trait.name }}</b></div>
              <small v-if="hc.isOwned" class="vhc-meta">
                Mảnh: <b>{{ hc.shards }}</b><template v-if="hc.nextNeedShards">/{{ hc.nextNeedShards }}</template>
                · Trang bị: Lv.{{ hc.owned.weaponLv }}/{{ hc.owned.armorLv }}/{{ hc.owned.relicLv }}
              </small>
              <small v-else class="vhc-unlock-hint">🔒 {{ hc.unlockHint }}</small>
              <em v-if="hc.holdingRole" class="hpc-holding">Đang giữ: {{ hc.holdingRole }}</em>
            </div>
          </button>
        </div>
      </section>
    </div>

    <!-- TAB 4 BINH CHỦNG -->
    <div v-else-if="activeTab === 'UNITS'" key="UNITS" class="units-wrap">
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
          <!-- 1. Showcase Binh chủng: Sprite thật sắc nét + Huy hiệu + Thông tin -->
          <header class="unit-card-head">
            <div class="unit-stage">
              <div class="portrait-frame unit-portrait-frame">
                <SpritePortrait
                  sprite-key="TROOPS_4X6"
                  :row="TROOP_ROW_INDEX[u.unitId] ?? 0"
                  :width="92"
                  :height="88"
                  :locked="!u.isUnlocked"
                />
                <span class="portrait-crest">
                  <UnitIcon :unit="u.unitId" :size="20" />
                </span>
                <span v-if="!u.isUnlocked" class="portrait-lock-seal" aria-hidden="true">
                  <Lock :size="16" />
                </span>
              </div>
              <div class="unit-title-col">
                <div class="gen-meta-top">
                  <span class="unit-role-sub">{{ u.unitId === 'ARCHER' ? t('army.roleArcher') : u.unitId === 'INFANTRY' ? t('army.roleInfantry') : u.unitId === 'CAVALRY' ? t('army.roleCavalry') : t('army.roleSiege') }}</span>
                  <span class="lv-pill unit-lv">Lv.{{ u.level }}/{{ maxLv }}</span>
                </div>
                <h3>{{ u.meta.name }}</h3>
                <p class="unit-desc">{{ u.meta.summary }}</p>
              </div>
            </div>
          </header>

          <!-- 2. Cặp tag Khắc chế nằm ngang (luôn giữ bố cục đồng đều) -->
          <div class="counter-tags" :class="{ 'locked-section': !u.isUnlocked }">
            <span class="tag-strong">{{ t('army.strongAgainst') }} {{ (u.meta.strongAgainst || []).map((id) => id === 'WALL' ? t('army.wall') : UNIT_TYPES[id]?.name || id).join(', ') }}</span>
            <span class="tag-weak">{{ t('army.weakAgainst') }} {{ (u.meta.weakAgainst || []).map((id) => UNIT_TYPES[id]?.name || id).join(', ') }}</span>
          </div>

          <!-- 3. Lưới chỉ số 3 cột × 2 hàng -->
          <div class="stats-4 unit-stats" :class="{ 'locked-section': !u.isUnlocked }">
            <div class="stat-item st-hp"><span><Heart :size="11" /> {{ t('army.statHp') }}</span><b>{{ u.scaledHp }}</b></div>
            <div class="stat-item st-atk"><span><Swords :size="11" /> {{ t('army.statAtk') }}</span><b>{{ u.scaledAttack }}</b></div>
            <div class="stat-item st-def"><span><Shield :size="11" /> {{ t('army.statDef') }}</span><b>{{ u.scaledDefense }}</b></div>
            <div class="stat-item st-spd"><span><Zap :size="11" /> {{ t('army.statSpd') }}</span><b>×{{ u.meta.stats?.speedMult }}</b></div>
            <div class="stat-item st-wall"><span><Hammer :size="11" /> {{ t('army.statWall') }}</span><b>×{{ u.meta.stats?.wallDamageMult }}</b></div>
            <div class="stat-item st-gar"><span><Castle :size="11" /> {{ t('army.statGar') }}</span><b>{{ (u.meta.stats?.wallDefenseBonus || 0) >= 0 ? '+' : '' }}{{ Math.round((u.meta.stats?.wallDefenseBonus || 0) * 100) }}%</b></div>
          </div>

          <!-- 4. Khu vực 3 ô Kỹ năng nằm ngang -->
          <div class="slots-section" :class="{ 'locked-section': !u.isUnlocked }">
            <small>{{ t('army.unitSkillSlots', { used: u.isUnlocked ? u.skills.length : 0, open: u.isUnlocked ? u.unlockedSlots : 0, max: maxSlots }) }}</small>
            <div class="slots-row">
              <template v-for="idx in maxSlots" :key="idx">
                <button
                  v-if="u.isUnlocked && u.skills[idx - 1]"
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
                  v-else-if="u.isUnlocked && idx <= u.unlockedSlots"
                  type="button"
                  class="skill-slot open"
                  @click="openSkillPicker('UNIT', u, null)"
                >
                  <Plus :size="14" /> {{ t('army.learnSkill') }}
                </button>
                <div v-else class="skill-slot closed" :title="u.isUnlocked ? slotUnlockHint(idx - 1) : t('army.unlockUnit', { ch: u.meta.unlockChapter })">
                  <Lock :size="13" /> {{ t('army.slotN', { n: idx }) }}
                </div>
              </template>
            </div>
          </div>

          <!-- 5. Footer: nút Nâng cấp hoặc thanh khóa đồng bộ chiều cao -->
          <footer class="card-foot unit-card-foot">
            <div v-if="!u.isUnlocked" class="lock-banner lock-banner-foot">
              <Lock :size="15" />
              <span>{{ t('army.unlockUnit', { ch: u.meta.unlockChapter }) }}</span>
            </div>
            <button
              v-else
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
        </article>
      </div>
    </div>

    <!-- TAB NÂNG CẤP THÀNH TRÌ (áp dụng vĩnh viễn cho Đô thành chính mọi bản đồ + cộng hưởng thành nhỏ) -->
    <div v-else-if="activeTab === 'CITADEL'" key="CITADEL" class="citadel-tab">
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
            <div class="cit-art-frame">
              <img
                v-if="CITADEL_NODE_ART[c.key]"
                :src="CITADEL_NODE_ART[c.key]"
                :alt="c.name"
                class="cit-art-img"
                loading="lazy"
                decoding="async"
              />
              <span v-else class="cit-ico">{{ c.icon }}</span>
            </div>
            <div class="cit-meta">
              <div class="gen-meta-top">
                <h3>{{ c.name }}</h3>
                <span class="lv-pill">Lv.{{ c.level }}/{{ c.maxLevel }}</span>
              </div>
              <p>{{ c.description }}</p>
            </div>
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

    <!-- TAB BINH PHÁP TRẬN ĐỒ (CHỌN THẾ TRẬN & RÀNG BUỘC CHIẾN THUẬT) -->
    <div v-else-if="activeTab === 'DOCTRINE'" key="DOCTRINE" class="doctrine-tab">
      <div class="doctrine-intro">
        <Compass :size="18" />
        <p>Chọn <b>1 Thế Trận chủ đạo</b> cho toàn quân. Mỗi Binh Pháp mang lại lợi thế cực mạnh đi kèm <b>ràng buộc chiến thuật</b> riêng — tích lũy <b>Quân Công</b> &amp; <b>Binh Pháp</b> (từ vượt ải và Điểm Danh hàng ngày) để lĩnh ngộ!</p>
      </div>
      <div class="doctrine-grid">
        <article
          v-for="doc in TACTICAL_DOCTRINES"
          :key="doc.id"
          class="doctrine-card"
          :class="{
            active: strategy.activeDoctrineId === doc.id,
            locked: !strategy.unlockedDoctrines.includes(doc.id),
          }"
          :style="{ '--dc': doc.color }"
        >
          <header class="doc-head">
            <span class="doc-tag">{{ doc.tag }}</span>
            <span v-if="strategy.activeDoctrineId === doc.id" class="doc-state-pill on">Đang Kích Hoạt</span>
            <span v-else-if="strategy.unlockedDoctrines.includes(doc.id)" class="doc-state-pill">Đã Lĩnh Ngộ</span>
            <span v-else class="doc-state-pill lock"><Lock :size="11" /> Cần {{ doc.minMerit }} Quân Công</span>
          </header>
          <h3>{{ doc.name }}</h3>
          <div class="doc-effects">
            <p class="doc-bonus">✦ {{ doc.bonus }}</p>
            <p class="doc-tradeoff">⚑ {{ doc.tradeoff }}</p>
          </div>
          <footer class="doc-foot">
            <button
              type="button"
              class="button button-full"
              :class="strategy.activeDoctrineId === doc.id ? 'button-secondary' : (strategy.unlockedDoctrines.includes(doc.id) ? 'button-primary' : 'button-crimson')"
              :disabled="strategy.activeDoctrineId === doc.id || (!strategy.unlockedDoctrines.includes(doc.id) && (currentMerit < doc.minMerit || strategy.scrolls < doc.scrollCost))"
              @click="strategy.selectDoctrine(doc.id, currentMerit)"
            >
              <template v-if="strategy.activeDoctrineId === doc.id">
                <Check :size="15" /> Đang Áp Dụng Thế Trận
              </template>
              <template v-else-if="strategy.unlockedDoctrines.includes(doc.id)">
                <Compass :size="15" /> Chuyển Sang Thế Trận Này
              </template>
              <template v-else>
                <ScrollText :size="15" /> Lĩnh Ngộ ({{ doc.scrollCost }} Binh Pháp)
              </template>
            </button>
          </footer>
        </article>
      </div>
    </div>

    <!-- TAB NÂNG CẤP CHIẾN DỊCH (gộp từ sảnh) -->
    <div v-else-if="activeTab === 'CAMPAIGN_UPGRADE'" key="CAMPAIGN_UPGRADE" class="campaign-upg-tab">
      <UpgradeModal inline />
    </div>
    </Transition>

    <!-- MODAL CHỌN HỌC / ĐỔI KỸ NĂNG -->
    <Transition name="modal-pop">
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
    </Transition>

    <!-- MODAL BỔ NHIỆM VÕ TƯỚNG (NỔI NHẸ NGAY GIỮA MÀN HÌNH · GPU 60FPS · 0 KHỰNG) -->
    <Teleport to="body">
    <Transition name="float-pop" :duration="{ enter: 240, leave: 170 }">
    <div v-if="appointPickerRole" class="army-float-backdrop" @click.self="appointPickerRole = null">
      <div class="army-float-modal appoint-modal">
        <header class="afm-head">
          <div>
            <span class="role-tag">BỔ NHIỆM CHỨC VỤ</span>
            <h3>Chọn Võ Tướng đảm nhiệm {{ localizeGeneralRole(appointPickerRole, 'barracks', appointPickerRole) }}</h3>
          </div>
          <button type="button" class="icon-button" @click="appointPickerRole = null">
            <X :size="16" />
          </button>
        </header>
        <p class="appoint-sub">
          Võ tướng được bổ nhiệm sẽ kế thừa toàn bộ cấp độ, chỉ số &amp; kỹ năng của chức vụ này khi ra trận. Nếu chọn tướng đang giữ chức khác, hệ thống sẽ tự hoán đổi vị trí.
        </p>
        <div class="filter-rows-wrap compact">
          <div class="rar-filter-bar compact">
            <span class="filter-row-label">Phẩm chất:</span>
            <button
              v-for="rf in RARITY_FILTER_TABS"
              :key="rf.id"
              type="button"
              class="rar-filter-pill"
              :class="{ active: appointRarityFilter === rf.id, 'is-zero': appointRarityCounts[rf.id] === 0 }"
              :style="{ '--rfc': rf.color }"
              @click="selectAppointRarity(rf.id)"
            >
              {{ rf.label }} <span>{{ appointRarityCounts[rf.id] }}</span>
            </button>
          </div>
          <div class="rar-filter-bar compact">
            <span class="filter-row-label">Hệ tướng:</span>
            <button
              v-for="af in ARCHETYPE_FILTER_TABS"
              :key="`aa-${af.id}`"
              type="button"
              class="rar-filter-pill"
              :class="{ active: appointArchFilter === af.id, 'is-zero': appointArchCounts[af.id] === 0 }"
              :style="{ '--rfc': af.color }"
              @click="selectAppointArch(af.id)"
            >
              {{ af.icon }} {{ af.label }} <span>{{ appointArchCounts[af.id] }}</span>
            </button>
          </div>
        </div>
        <div class="hero-roster-grid">
          <!-- Tùy chọn nhanh dùng Tướng Tập Sự Miễn Phí (luôn có sẵn cho ô Tiền Phong & Hậu Ứng) -->
          <button
            v-if="appointApprenticeOption"
            type="button"
            class="hero-pick-card apprentice-pick"
            :class="{ current: appointCurrentHeroId === appointApprenticeOption.id }"
            :style="{ '--hc': '#d6a45a' }"
            :disabled="army.busy"
            @click="handleSelectHeroForRole(appointApprenticeOption)"
          >
            <div class="hpc-ava-box">
              <img :src="appointApprenticeOption.portrait" :alt="appointApprenticeOption.name" class="hpc-img" decoding="async" />
              <span class="hpc-rar-tag" style="background: #d6a45a">Tập Sự</span>
            </div>
            <div class="hpc-info">
              <div class="hpc-head-line">
                <b>🔰 {{ appointApprenticeOption.name }}</b>
              </div>
              <div class="vhc-arch-row">
                <span
                  class="arch-mini-pill"
                  :style="{ color: appointApprenticeOption.bonuses.archetype.color, borderColor: appointApprenticeOption.bonuses.archetype.border, background: appointApprenticeOption.bonuses.archetype.bg }"
                >
                  {{ appointApprenticeOption.bonuses.archetype.icon }} {{ appointApprenticeOption.bonuses.archetype.short }}
                </span>
                <span class="vhc-cost-chip">1đ · Miễn Phí</span>
              </div>
              <span class="hpc-title">{{ appointApprenticeOption.bonuses.trait.icon }} {{ appointApprenticeOption.bonuses.trait.name }}</span>
              <small>{{ appointApprenticeOption.bonuses.trait.description }}</small>
            </div>
          </button>

          <button
            v-for="hc in filteredAppointCards"
            :key="hc.id"
            type="button"
            class="hero-pick-card"
            :class="{ current: appointCurrentHeroId === hc.id, 'is-locked': !hc.isOwned, 'is-fallen': hc.isFallen }"
            :style="{ '--hc': hc.rMeta.color }"
            :disabled="army.busy"
            @click="handleSelectHeroForRole(hc)"
          >
            <div class="hpc-ava-box">
              <img :src="hc.portrait" :alt="hc.name" class="hpc-img" :class="{ fallen: hc.isFallen }" decoding="async" />
              <span class="hpc-rar-tag" :style="{ background: hc.rMeta.color }">{{ hc.rarity }}</span>
              <span v-if="hc.isFallen" class="vhc-fallen-tag">🕯️</span>
            </div>
            <div class="hpc-info">
              <div class="hpc-head-line">
                <b>{{ hc.name }}</b>
                <span v-if="hc.isFallen" class="fallen-mini-chip">🕯️ Tử Trận · Bấm để Hồi Sinh</span>
                <span v-else-if="hc.isOwned" class="vhc-stars">{{ '★'.repeat(hc.stars) }}</span>
              </div>
              <div class="vhc-arch-row">
                <span
                  class="arch-mini-pill"
                  :style="{ color: hc.bonuses.archetype.color, borderColor: hc.bonuses.archetype.border, background: hc.bonuses.archetype.bg }"
                >
                  {{ hc.bonuses.archetype.icon }} {{ hc.bonuses.archetype.short }}
                </span>
                <span class="vhc-cost-chip">{{ hc.bonuses.commandCost }}đ</span>
              </div>
              <span class="hpc-title">{{ hc.bonuses.trait.icon }} {{ hc.bonuses.trait.name }}</span>
              <small v-if="hc.isOwned">{{ hc.bonuses.trait.description }}</small>
              <small v-else class="vhc-unlock-hint">🔒 {{ hc.unlockHint }} (Bấm để sang Điểm Tướng Đài)</small>
              <em v-if="hc.holdingRole" class="hpc-holding">Đang giữ: {{ hc.holdingRole }}</em>
            </div>
          </button>
        </div>
      </div>
    </div>
    </Transition>
    </Teleport>

    <!-- TRANG XEM VÕ TƯỚNG RIÊNG: CHÂN DUNG PHÓNG TO · TỨ DIỆN RADAR 1-100 · MŨI TÊN TRÁI/PHẢI · SAO & TRANG BỊ -->
    <HeroShowcaseModal
      :heroes="showcaseHeroes"
      :hero-id="inspectHeroId"
      :gold="army.gold"
      :universal-shards="army.heroWallet.universalShards"
      :forge-stones="army.heroWallet.forgeStones"
      :busy="army.busy"
      @close="inspectHeroId = null"
      @select-hero="(id) => (inspectHeroId = id)"
      @star-up="(id) => army.starUpHero(id)"
      @upgrade-gear="({ heroId, slot }) => army.upgradeHeroGear(heroId, slot)"
      @open-revive="(id) => { inspectHeroId = null; openReviveModal(id); }"
      @go-recruit="() => { inspectHeroId = null; activeTab = 'RECRUIT'; }"
    />

    <!-- POPUP HỒI HỒN ĐÀN: DÙNG CỬU CHUYỂN HOÀN HỒN ĐAN (+ MẢNH HOẶC THUẦN ĐAN) ĐỂ HỒI SINH VÕ TƯỚNG -->
    <Teleport to="body">
    <Transition name="float-pop" :duration="{ enter: 240, leave: 170 }">
    <div v-if="reviveTargetCard" class="army-float-backdrop" @click.self="reviveTargetHeroId = null">
      <div class="army-float-modal revive-modal">
        <header class="afm-head">
          <div class="hdm-head-left">
            <img
              :src="reviveTargetCard.portrait"
              :alt="reviveTargetCard.name"
              class="hdm-ava fallen"
              decoding="async"
              :style="{ borderColor: '#fb7185' }"
            />
            <div>
              <span class="role-tag fallen-tag">🕯️ HỒI HỒN ĐÀN · KHỞI TỬ HOÀN SINH</span>
              <h3>{{ reviveTargetCard.name }} <small>({{ reviveTargetCard.rarity }} · {{ '★'.repeat(reviveTargetCard.stars) }})</small></h3>
              <span class="hdm-bio">{{ reviveTargetCard.fallenReason || 'Tử trận nơi sa trường' }}</span>
            </div>
          </div>
          <button type="button" class="icon-button" @click="reviveTargetHeroId = null"><X :size="16" /></button>
        </header>

        <div class="revive-wallet-row">
          <span>{{ REVIVE_ELIXIR_META.icon }} Hoàn Hồn Đan hiện có: <b>{{ army.heroWallet.reviveElixirs ?? 0 }}</b></span>
          <span>🧩 Mảnh riêng: <b>{{ reviveTargetCard.shards }}</b> · 💎 Vạn năng: <b>{{ army.heroWallet.universalShards }}</b></span>
          <span>🪙 Vàng: <b>{{ army.gold.toLocaleString('vi-VN') }}</b></span>
        </div>

        <div class="revive-methods-grid">
          <div class="revive-method-card standard">
            <div class="rmc-head">
              <b>{{ REVIVE_ELIXIR_META.icon }} Luyện Hồn Chính Tông (Tiết Kiệm Đan)</b>
              <span class="rmc-badge">Khuyên dùng</span>
            </div>
            <p class="rmc-cost">
              Tiêu hao:
              <b>{{ reviveTargetCard.reviveCost.elixirs }} {{ REVIVE_ELIXIR_META.shortName }}</b>
              <template v-if="reviveTargetCard.reviveCost.shards > 0">
                + <b>{{ reviveTargetCard.reviveCost.shards }} Mảnh</b> <i>(tự bù 💎)</i>
              </template>
              + <b>{{ reviveTargetCard.reviveCost.gold }} Vàng</b>
            </p>
            <button
              type="button"
              class="button button-full"
              :class="canReviveHero(reviveTargetCard, 'STANDARD') ? 'button-primary' : 'button-secondary'"
              :disabled="army.busy || !canReviveHero(reviveTargetCard, 'STANDARD')"
              @click="handleReviveHero(reviveTargetCard.id, 'STANDARD')"
            >
              {{ REVIVE_ELIXIR_META.icon }} Hồi Sinh Ngay (Chính Tông)
            </button>
          </div>

          <div
            v-if="reviveTargetCard.reviveCost.shards > 0 || reviveTargetCard.reviveCost.fastElixirs !== reviveTargetCard.reviveCost.elixirs"
            class="revive-method-card pure"
          >
            <div class="rmc-head">
              <b>🏺 Cứu Hồn Thuần Đan (Không Tốn Mảnh &amp; Vàng)</b>
              <span class="rmc-badge jade">Nhanh gọn</span>
            </div>
            <p class="rmc-cost">
              Tiêu hao duy nhất:
              <b>{{ reviveTargetCard.reviveCost.fastElixirs }} {{ REVIVE_ELIXIR_META.name }}</b>
              (0 Mảnh · 0 Vàng)
            </p>
            <button
              type="button"
              class="button button-full"
              :class="canReviveHero(reviveTargetCard, 'PURE_ELIXIR') ? 'button-primary' : 'button-secondary'"
              :disabled="army.busy || !canReviveHero(reviveTargetCard, 'PURE_ELIXIR')"
              @click="handleReviveHero(reviveTargetCard.id, 'PURE_ELIXIR')"
            >
              🏺 Hồi Sinh Bằng Thuần Đan ({{ reviveTargetCard.reviveCost.fastElixirs }} {{ REVIVE_ELIXIR_META.icon }})
            </button>
          </div>
        </div>

        <footer class="grm-foot">
          <small class="grm-left">Thiếu {{ REVIVE_ELIXIR_META.shortName }}? Xem quảng cáo nhận ngay <b>+1 {{ REVIVE_ELIXIR_META.icon }} &amp; +2 💎</b> miễn phí!</small>
          <div class="grm-btns">
            <button
              type="button"
              class="pharmacy-btn ad"
              :disabled="army.busy || !army.heroWallet.canWatchAdRevive"
              @click="openRewardedAdModal"
            >
              📺 Xem QC +1 Đan ({{ army.heroWallet.adReviveToday }}/{{ army.heroWallet.adReviveLimit }})
            </button>
            <button type="button" class="pharmacy-btn hall" @click="reviveTargetHeroId = null; pharmacyModalOpen = true">
              🏮 Mở Dược Đường
            </button>
          </div>
        </footer>
      </div>
    </div>
    </Transition>
    </Teleport>

    <!-- POPUP HỒI HỒN DƯỢC ĐƯỜNG & THƯƠNG HỘI LINH ĐAN (QUẢNG CÁO + SẴN KHUNG NẠP GAME SAU NÀY) -->
    <Teleport to="body">
    <Transition name="float-pop" :duration="{ enter: 240, leave: 170 }">
    <div v-if="pharmacyModalOpen" class="army-float-backdrop" @click.self="pharmacyModalOpen = false">
      <div class="army-float-modal pharmacy-modal">
        <header class="afm-head">
          <div>
            <span class="role-tag">🏮 THÁI Y VIỆN · HỒI HỒN DƯỢC ĐƯỜNG</span>
            <h3>{{ REVIVE_ELIXIR_META.icon }} {{ REVIVE_ELIXIR_META.name }}</h3>
          </div>
          <button type="button" class="icon-button" @click="pharmacyModalOpen = false"><X :size="16" /></button>
        </header>

        <p class="appoint-sub">{{ REVIVE_ELIXIR_META.desc }}</p>

        <!-- Danh sách tướng đang tử trận -->
        <div class="hdm-section">
          <div class="hdm-sec-title">
            <span>🕯️ Danh Sách Võ Tướng Tử Trận ({{ fallenHeroCards.length }})</span>
            <small>Đang có: <b>{{ army.heroWallet.reviveElixirs ?? 0 }} {{ REVIVE_ELIXIR_META.icon }}</b></small>
          </div>
          <div v-if="fallenHeroCards.length" class="pharmacy-fallen-list">
            <div v-for="fc in fallenHeroCards" :key="`pf-${fc.id}`" class="pf-row">
              <img :src="fc.portrait" :alt="fc.name" class="pf-ava" decoding="async" />
              <div class="pf-info">
                <b>{{ fc.name }} <em :style="{ color: fc.rMeta.color }">({{ fc.rarity }} · {{ '★'.repeat(fc.stars) }})</em></b>
                <small>{{ fc.fallenReason || 'Tử trận nơi sa trường' }}</small>
              </div>
              <button type="button" class="revive-btn" @click="pharmacyModalOpen = false; openReviveModal(fc.id)">
                {{ REVIVE_ELIXIR_META.icon }} Hồi Sinh
              </button>
            </div>
          </div>
          <p v-else class="pf-empty">✨ Toàn quân bình an vô sự — chưa có võ tướng nào tử trận!</p>
        </div>

        <!-- Kênh nhận miễn phí: Xem Quảng Cáo -->
        <div class="hdm-section ad-channel-box">
          <div class="hdm-sec-title">
            <span>📺 Thái Y Trợ Duyên (Xem Quảng Cáo Nhận Linh Đan Miễn Phí)</span>
            <small>Hôm nay: <b>{{ army.heroWallet.adReviveToday }}/{{ army.heroWallet.adReviveLimit }} lượt</b></small>
          </div>
          <div class="ad-channel-row">
            <div class="acr-copy">
              <b>Mỗi lượt xem nhận ngay +{{ REVIVE_ELIXIR_META.adReward.reviveElixirs }} {{ REVIVE_ELIXIR_META.icon }} {{ REVIVE_ELIXIR_META.name }} + {{ REVIVE_ELIXIR_META.adReward.universalShards }} 💎 Mảnh Vạn Năng</b>
              <small>Ngoài ra Sự Kiện Hàng Ngày tặng +1 Hoàn Hồn Đan và Rương Chiến Lợi cũng có tỷ lệ mở ra Hoàn Hồn Đan!</small>
            </div>
            <button
              type="button"
              class="button button-primary sm"
              :disabled="army.busy || !army.heroWallet.canWatchAdRevive"
              @click="openRewardedAdModal"
            >
              📺 {{ army.heroWallet.canWatchAdRevive ? 'Xem Quảng Cáo (5s)' : 'Đã hết lượt hôm nay' }}
            </button>
          </div>
        </div>

        <!-- Kênh thương mại hóa sau này: Thương Hội Dược Đường -->
        <div class="hdm-section">
          <div class="hdm-sec-title">
            <span>🏺 Thương Hội Dược Đường (Nạp Ngọc · Sắp Ra Mắt)</span>
            <small>Khung sẵn sàng tích hợp cổng thanh toán</small>
          </div>
          <div class="shop-pkg-grid">
            <div v-for="pkg in REVIVE_ELIXIR_META.shopPackages" :key="pkg.id" class="shop-pkg-card">
              <span class="spk-badge">{{ pkg.badge }}</span>
              <div class="spk-ico">{{ pkg.icon }}</div>
              <b>{{ pkg.name }}</b>
              <small>+{{ pkg.elixirs }} {{ REVIVE_ELIXIR_META.shortName }} · +{{ pkg.universalShards }} 💎</small>
              <button type="button" class="spk-btn" disabled>{{ pkg.priceLabel }}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
    </Transition>
    </Teleport>

    <!-- POPUP XEM QUẢNG CÁO NHẬN LINH ĐAN (5S ĐẾM NGƯỢC · SẴN HOOK SDK QUẢNG CÁO THẬT) -->
    <Teleport to="body">
    <Transition name="float-pop" :duration="{ enter: 240, leave: 170 }">
    <div v-if="adModalOpen" class="army-float-backdrop">
      <div class="army-float-modal ad-watch-modal">
        <header class="afm-head">
          <div>
            <span class="role-tag">📺 THÁI Y TRỢ DUYÊN · QUẢNG CÁO THƯỞNG</span>
            <h3>Luyện Chế {{ REVIVE_ELIXIR_META.icon }} {{ REVIVE_ELIXIR_META.name }}</h3>
          </div>
          <button type="button" class="icon-button" :disabled="adClaiming" @click="closeAdModal"><X :size="16" /></button>
        </header>

        <div class="ad-stage-card">
          <div class="ad-lotus-emblem">{{ REVIVE_ELIXIR_META.icon }}</div>
          <p class="ad-tip-copy">{{ adTipText }}</p>
          <div class="ad-progress-track">
            <div class="ad-progress-fill" :style="{ width: `${Math.round(((5 - adCountdown) / 5) * 100)}%` }" />
          </div>
          <small class="ad-countdown-note">
            <template v-if="adCountdown > 0">⏳ Đang luyện đan... còn <b>{{ adCountdown }} giây</b> để nhận thưởng</template>
            <template v-else>✨ Đan đã thành! Bấm nhận ngay <b>+1 {{ REVIVE_ELIXIR_META.icon }} {{ REVIVE_ELIXIR_META.name }} &amp; +2 💎</b></template>
          </small>
        </div>

        <footer class="grm-foot">
          <button type="button" class="button button-secondary" :disabled="adClaiming" @click="closeAdModal">Đóng</button>
          <button
            type="button"
            class="button button-primary"
            :disabled="adCountdown > 0 || adClaiming"
            @click="confirmClaimAdElixir"
          >
            {{ adClaiming ? 'Đang nhận...' : adCountdown > 0 ? `Chờ ${adCountdown}s...` : `🪷 Nhận +1 Hoàn Hồn Đan & +2💎` }}
          </button>
        </footer>
      </div>
    </div>
    </Transition>
    </Teleport>

    <!-- POPUP KẾT QUẢ CHIÊU MỘ (HIỆN TỨC THÌ 0MS · HIỆU ỨNG TRIỆU HỒI GPU 60FPS · LẬT THẺ MƯỢT) -->
    <Teleport to="body">
    <Transition name="float-pop" :duration="{ enter: 240, leave: 170 }">
    <div v-if="gachaModalOpen" class="army-float-backdrop" @click.self="closeGachaModal">
      <div class="army-float-modal gacha-reveal-modal">
        <header class="afm-head">
          <div>
            <span class="role-tag">🏯 ĐIỂM TƯỚNG ĐÀI</span>
            <h3>
              <template v-if="gachaSummoning">✨ Đang Triệu Hồi ({{ gachaPendingCount }} Lượt)...</template>
              <template v-else>✨ Kết Quả Chiêu Mộ ({{ gachaRevealResults?.length || 0 }} Lượt)</template>
            </h3>
          </div>
          <button type="button" class="icon-button" :disabled="gachaSummoning" @click="closeGachaModal"><X :size="16" /></button>
        </header>

        <Transition name="reveal-swap" mode="out-in">
          <div v-if="gachaSummoning" key="summoning" class="ritual-stage">
            <div class="ritual-seal">
              <span class="ritual-ring outer" />
              <span class="ritual-ring inner" />
              <span class="ritual-core">🏯</span>
            </div>
            <p class="ritual-caption">Đang phát Lệnh Chiêu Mộ khắp thiên hạ...</p>
          </div>
          <div v-else-if="gachaRevealResults?.length" :key="`batch-${gachaBatchId}`" class="rh-reveal-grid">
            <div
              v-for="(r, ri) in gachaRevealResults"
              :key="`${gachaBatchId}_${r.heroId}_${ri}`"
              class="rh-reveal-card"
              :class="`rar-${r.rarity.toLowerCase()}`"
              :style="{
                '--rc': HERO_RARITY_META[r.rarity]?.color || '#e6b85c',
                '--rg': HERO_RARITY_META[r.rarity]?.glow || 'rgba(230,184,92,.35)',
                '--idx': Math.min(ri, 9),
              }"
            >
              <span class="rrc-rarity">{{ r.rarity }}</span>
              <img :src="r.portrait" :alt="r.name" class="rrc-img" decoding="async" />
              <b>{{ r.name }}</b>
              <small v-if="r.isNew" class="rrc-new">✨ TƯỚNG MỚI!</small>
              <small v-else class="rrc-dup">+{{ r.shardsGained }} Mảnh · +{{ r.universalGained }}💎</small>
            </div>
          </div>
        </Transition>

        <footer class="grm-foot">
          <span class="grm-left">🎟️ Còn lại: <b>{{ army.heroWallet.recruitOrders }}</b> Lệnh Chiêu Mộ</span>
          <div class="grm-btns">
            <button
              v-if="army.heroWallet.recruitOrders >= 1"
              type="button"
              class="button button-secondary sm"
              :disabled="army.busy || gachaSummoning"
              @click="handleRecruit(1)"
            >
              ✨ Chiêu Mộ ×1 Tiếp
            </button>
            <button
              v-if="army.heroWallet.recruitOrders >= 10"
              type="button"
              class="button button-primary sm"
              :disabled="army.busy || gachaSummoning"
              @click="handleRecruit(10)"
            >
              🔥 Chiêu Mộ ×10 Tiếp
            </button>
            <button type="button" class="button button-ghost sm" :disabled="gachaSummoning" @click="closeGachaModal">Đóng</button>
          </div>
        </footer>
      </div>
    </div>
    </Transition>
    </Teleport>

    <!-- POPUP KẾT QUẢ MỞ RƯƠNG (HIỆN TỨC THÌ 0MS · MƯỢT GPU 60FPS) -->
    <Teleport to="body">
    <Transition name="float-pop" :duration="{ enter: 240, leave: 170 }">
    <div v-if="chestModalOpen" class="army-float-backdrop" @click.self="closeChestModal">
      <div class="army-float-modal chest-reveal-modal">
        <header class="afm-head">
          <div>
            <span class="role-tag">🎁 RƯƠNG CHIẾN LỢI PHẨM</span>
            <h3>
              <template v-if="chestOpening">🎁 Đang Mở {{ chestPendingCount }} Rương...</template>
              <template v-else>Phần Thưởng Vừa Mở ({{ chestRevealDrops?.length || 0 }} Rương)</template>
            </h3>
          </div>
          <button type="button" class="icon-button" :disabled="chestOpening" @click="closeChestModal"><X :size="16" /></button>
        </header>

        <Transition name="reveal-swap" mode="out-in">
          <div v-if="chestOpening" key="opening" class="ritual-stage chest">
            <div class="ritual-seal chest">
              <span class="ritual-ring outer" />
              <span class="ritual-ring inner" />
              <span class="ritual-core">🎁</span>
            </div>
            <p class="ritual-caption">Đang mở rương chiến lợi phẩm...</p>
          </div>
          <div v-else-if="chestRevealDrops?.length" :key="`chest-${chestBatchId}`" class="rh-drop-list modal-drops">
            <span
              v-for="(d, di) in chestRevealDrops"
              :key="`${chestBatchId}_${di}`"
              class="rh-drop-chip big reveal-chip"
              :style="{
                borderColor: HERO_RARITY_META[d.rarity]?.border || '#e6b85c',
                color: HERO_RARITY_META[d.rarity]?.color || '#fef08a',
                '--idx': Math.min(di, 8),
              }"
            >
              {{ d.icon }} {{ d.label }}
            </span>
          </div>
        </Transition>

        <footer class="grm-foot">
          <span class="grm-left">🎁 Còn lại: <b>{{ army.heroWallet.chests }}</b> Rương</span>
          <div class="grm-btns">
            <button
              v-if="army.heroWallet.chests >= 1"
              type="button"
              class="button button-primary sm"
              :disabled="army.busy || chestOpening"
              @click="handleOpenChest(1)"
            >
              🎁 Mở Tiếp ×1
            </button>
            <button type="button" class="button button-ghost sm" :disabled="chestOpening" @click="closeChestModal">Đóng</button>
          </div>
        </footer>
      </div>
    </div>
    </Transition>
    </Teleport>
  </section>
</template>

<style scoped>
.army-shell {
  padding: 22px 24px;
  display: grid;
  gap: 18px;
  background:
    radial-gradient(ellipse 52% 28% at 88% 0%, rgba(230, 184, 92, 0.14), transparent 62%),
    radial-gradient(ellipse 42% 30% at 6% 100%, rgba(204, 63, 50, 0.1), transparent 60%),
    linear-gradient(164deg, var(--surface-elevated), rgba(11, 15, 24, 0.98));
}

.army-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
}

.army-title-group {
  display: flex;
  align-items: center;
  gap: 14px;
}

.army-title-group h2 {
  margin: 2px 0 0;
  font-size: clamp(22px, 2.4vw, 28px);
  font-weight: 700;
  font-family: var(--font-display);
  letter-spacing: 0.03em;
  color: var(--gold-light);
  text-shadow: 0 2px 10px rgba(230, 184, 92, 0.24);
}

.army-head-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px;
}

.tier-pill,
.scroll-pill,
.merit-pill,
.gold-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 12px;
  border-radius: var(--radius-chamfer);
  font-size: 12px;
  font-weight: 700;
  border: 1px solid var(--line);
  background: rgba(14, 18, 28, 0.84);
  color: var(--muted);
}

.tier-pill svg {
  color: var(--gold);
}

.scroll-pill {
  border-color: rgba(98, 172, 224, 0.54);
  background: linear-gradient(180deg, rgba(38, 92, 146, 0.34), rgba(16, 40, 72, 0.5));
  color: #cbe8ff;
}

.scroll-pill svg {
  color: #7cc4fa;
}

.merit-pill {
  border-color: color-mix(in srgb, var(--rc, #d8b4fe) 58%, transparent);
  background: linear-gradient(180deg, color-mix(in srgb, var(--rc, #d8b4fe) 22%, rgba(20, 26, 38, 0.9)), rgba(14, 18, 28, 0.92));
  color: #f3e8ff;
}

.merit-pill svg {
  color: var(--rc, #d8b4fe);
}

.gold-pill {
  border-color: var(--gold);
  background: linear-gradient(180deg, rgba(176, 126, 44, 0.28), rgba(78, 52, 18, 0.42));
  color: var(--gold-light);
  font-size: 13.5px;
  box-shadow: inset 0 1px 0 rgba(252, 230, 168, 0.24);
}

.gold-pill b,
.scroll-pill b,
.merit-pill b {
  font-family: var(--font-display);
  font-size: 14.5px;
  letter-spacing: 0.02em;
}

/* Dải Quan Tước & Trận Pháp */
.command-ribbon {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.75fr);
  gap: 12px;
}

.rank-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 14px;
  border-radius: var(--radius-chamfer);
  border: 1px solid color-mix(in srgb, var(--rc, var(--gold)) 42%, var(--line));
  background:
    radial-gradient(circle at 6% 50%, color-mix(in srgb, var(--rc, var(--gold)) 14%, transparent), transparent 44%),
    rgba(13, 18, 28, 0.86);
}

.rank-seal-chip {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 3px 10px 3px 10px;
  font-family: var(--font-display);
  font-size: 17px;
  font-weight: 800;
  color: #13100a;
  background: linear-gradient(145deg, var(--gold-light), var(--rc, var(--gold)));
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
}

.rank-copy {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 5px;
}

.rank-title-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
}

.rank-title-line b {
  font-family: var(--font-display);
  font-size: 15.5px;
  color: var(--gold-light);
}

.rank-title-line small {
  font-size: 11.5px;
  color: var(--jade-bright);
}

.rank-bar-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.rank-bar {
  flex: 1;
  height: 5px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.rank-bar-fill {
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, var(--rc, var(--gold)), var(--gold-light));
  transition: width 260ms var(--ease-out);
}

.rank-next {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
}

.doctrine-chip {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 10px 14px;
  border-radius: var(--radius-chamfer);
  border: 1.5px solid color-mix(in srgb, var(--dc, var(--gold)) 58%, var(--line));
  background:
    radial-gradient(circle at 92% 20%, color-mix(in srgb, var(--dc, var(--gold)) 20%, transparent), transparent 52%),
    linear-gradient(160deg, rgba(24, 31, 46, 0.94), rgba(12, 16, 25, 0.96));
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease;
}

.doctrine-chip:hover {
  transform: translateY(-2px);
  border-color: var(--gold-light);
}

.doctrine-chip svg {
  color: var(--dc, var(--gold));
  flex-shrink: 0;
}

.doctrine-chip span {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.doctrine-chip small {
  font-size: 10.5px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--muted);
}

.doctrine-chip b {
  font-family: var(--font-display);
  font-size: 14.5px;
  color: var(--gold-light);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Tab Binh Pháp Trận Đồ */
.doctrine-tab {
  display: grid;
  gap: 14px;
}

.doctrine-intro {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 15px;
  border-radius: var(--radius-chamfer);
  border: 1px solid rgba(98, 172, 224, 0.45);
  background: rgba(38, 92, 146, 0.16);
  color: #e2f1ff;
  font-size: 13px;
}

.doctrine-intro svg {
  color: #7cc4fa;
  flex-shrink: 0;
}

.doctrine-intro p {
  margin: 0;
  line-height: 1.48;
}

.doctrine-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
  gap: 14px;
}

.doctrine-card {
  display: flex;
  flex-direction: column;
  gap: 11px;
  padding: 16px;
  border-radius: var(--radius-chamfer);
  border: 1px solid color-mix(in srgb, var(--dc, var(--gold)) 42%, var(--line));
  border-top: 3px solid var(--dc, var(--gold));
  background: linear-gradient(162deg, rgba(25, 32, 46, 0.96), rgba(13, 17, 26, 0.98));
  box-shadow: 0 6px 16px rgba(3, 6, 12, 0.34);
  contain: layout style paint;
  transition: transform var(--dur-base) var(--ease-out), border-color var(--dur-base) ease;
}

.doctrine-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--dc, var(--gold)) 78%, var(--gold-light));
}

.doctrine-card.active {
  border-color: var(--gold);
  box-shadow: inset 0 1px 0 rgba(255, 244, 208, 0.24), 0 10px 26px rgba(212, 146, 38, 0.22);
}

.doctrine-card.locked {
  opacity: 0.88;
}

.doc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.doc-tag {
  padding: 3px 9px;
  border-radius: 99px;
  font-size: 10.5px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #fff;
  background: color-mix(in srgb, var(--dc, var(--gold)) 34%, rgba(12, 16, 24, 0.9));
  border: 1px solid color-mix(in srgb, var(--dc, var(--gold)) 68%, transparent);
}

.doc-state-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 99px;
  font-size: 10.5px;
  font-weight: 700;
  color: var(--muted);
  border: 1px solid var(--line);
}

.doc-state-pill.on {
  color: var(--status-online-fg);
  border-color: var(--status-online-border);
  background: var(--status-online-bg);
}

.doc-state-pill.lock {
  color: var(--status-warn-fg);
  border-color: rgba(230, 164, 60, 0.42);
  background: var(--status-warn-bg);
}

.doctrine-card h3 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 19px;
  color: var(--gold-light);
}

.doc-effects {
  display: grid;
  gap: 6px;
}

.doc-bonus {
  margin: 0;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--jade-bright);
  line-height: 1.45;
}

.doc-tradeoff {
  margin: 0;
  font-size: 12px;
  color: #f6b7b2;
  line-height: 1.42;
}

.doc-foot {
  margin-top: auto;
  padding-top: 4px;
}

@media (max-width: 860px) {
  .command-ribbon {
    grid-template-columns: 1fr;
  }
}

.army-nav-shell {
  display: grid;
  gap: 8px;
  justify-items: start;
  max-width: 100%;
}

.army-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 7px;
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: var(--radius-chamfer);
  background: rgba(9, 13, 21, 0.78);
  justify-self: start;
  max-width: 100%;
}

.army-tabs .army-group-btn {
  --t1: #b83227;
  --t2: #d48224;
  min-height: 40px;
  padding: 0 17px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1px solid color-mix(in srgb, var(--t1) 46%, var(--t2));
  border-radius: var(--radius-chamfer);
  background: linear-gradient(120deg, color-mix(in srgb, var(--t1) 20%, #131824), color-mix(in srgb, var(--t2) 20%, #101520));
  color: #f4ebd8;
  font-size: 13px;
  font-weight: 750;
  cursor: pointer;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, color var(--dur-fast) ease;
}

.army-tabs .g-heroes { --t1: #b83227; --t2: #d48224; }
.army-tabs .g-forces { --t1: #1f9b76; --t2: #2e6cc4; }
.army-tabs .g-strategy { --t1: #3b5ec9; --t2: #8846c8; }

.army-tabs .army-group-btn:hover {
  color: #ffffff;
  border-color: color-mix(in srgb, var(--t2) 72%, #fff3d1);
  background: linear-gradient(120deg, color-mix(in srgb, var(--t1) 40%, #141926), color-mix(in srgb, var(--t2) 40%, #121722));
  transform: translateY(-1px);
}

.army-tabs .army-group-btn:active {
  transform: translateY(1px) scale(0.98);
}

.army-tabs .army-group-btn.active {
  color: #ffffff;
  border-color: color-mix(in srgb, var(--t2) 55%, #fff5d6);
  background: linear-gradient(120deg, var(--t1), var(--t2));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 6px 16px color-mix(in srgb, var(--t1) 34%, transparent);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.army-tabs .nav-caret {
  opacity: 0.72;
  transition: transform 0.18s ease, opacity 0.18s ease;
}

.army-tabs .nav-caret.open {
  opacity: 1;
  transform: rotate(180deg);
}

.army-subtabs {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 5px 6px;
  border-radius: var(--radius-chamfer);
  border: 1px solid rgba(230, 184, 92, 0.22);
  background: rgba(12, 16, 26, 0.88);
  max-width: 100%;
}

.army-sub-btn {
  min-height: 35px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  background: rgba(24, 31, 46, 0.72);
  color: #d6cbb8;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, background-color var(--dur-fast) ease, color var(--dur-fast) ease;
}

.army-sub-btn:hover {
  color: #fff8e7;
  border-color: rgba(230, 184, 92, 0.55);
  background: rgba(38, 48, 70, 0.88);
}

.army-sub-btn:active {
  transform: scale(0.98);
}

.army-sub-btn.active {
  color: #fff9ec;
  border-color: rgba(245, 200, 108, 0.78);
  background: linear-gradient(120deg, rgba(184, 128, 36, 0.42), rgba(214, 152, 42, 0.28));
  box-shadow: inset 0 1px 0 rgba(255, 240, 204, 0.26);
}

.army-alert {
  margin: 0;
}

/* ====== PORTRAIT PEDESTAL (SHARP SPRITE SHOWCASE) ====== */
.portrait-frame {
  position: relative;
  width: 92px;
  height: 98px;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  border-radius: var(--radius-chamfer);
  border: 1.5px solid color-mix(in srgb, var(--gc, var(--gold)) 58%, rgba(252, 230, 168, 0.35));
  background:
    radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--gc, var(--gold)) 26%, transparent), transparent 68%),
    linear-gradient(180deg, rgba(24, 31, 46, 0.94) 0%, rgba(12, 16, 24, 0.98) 72%, rgba(34, 25, 14, 0.96) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 244, 208, 0.22),
    inset 0 -10px 18px rgba(0, 0, 0, 0.48),
    0 6px 16px rgba(0, 0, 0, 0.42);
  overflow: hidden;
}

.portrait-frame::after {
  content: '';
  position: absolute;
  left: 10%;
  right: 10%;
  bottom: 8px;
  height: 2px;
  border-radius: 99px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--gc, var(--gold)) 70%, var(--gold-light)), transparent);
  opacity: 0.7;
  pointer-events: none;
}

.unit-portrait-frame {
  width: 100px;
  height: 96px;
  border-color: color-mix(in srgb, var(--uc-a, var(--gold)) 64%, rgba(252, 230, 168, 0.35));
  background:
    radial-gradient(circle at 50% 44%, color-mix(in srgb, var(--uc-a, var(--gold)) 26%, transparent), transparent 68%),
    linear-gradient(180deg, rgba(22, 30, 44, 0.95) 0%, rgba(11, 15, 23, 0.98) 74%, rgba(30, 22, 13, 0.96) 100%);
}

.unit-portrait-frame::after {
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--uc-a, var(--gold)) 78%, var(--gold-light)), transparent);
}

.portrait-crest {
  position: absolute;
  top: 5px;
  left: 5px;
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  border-radius: 6px;
  background: rgba(11, 15, 24, 0.86);
  border: 1px solid rgba(230, 184, 92, 0.45);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5);
}

.portrait-lock-seal {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(8, 11, 18, 0.42);
  color: var(--gold-light);
}

/* ====== GENERALS GRID & HERO CARDS ====== */
.generals-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(330px, 100%), 1fr));
  gap: 15px;
  align-items: stretch;
}

.gen-card {
  position: relative;
  padding: 16px 18px;
  border: 1px solid color-mix(in srgb, var(--gc, var(--gold)) 42%, var(--line));
  border-top: 2.5px solid color-mix(in srgb, var(--gc, var(--gold)) 78%, var(--gold-light));
  border-radius: var(--radius-chamfer);
  background: linear-gradient(162deg, rgba(25, 32, 46, 0.96), rgba(13, 17, 26, 0.98));
  box-shadow: 0 6px 16px rgba(3, 6, 12, 0.36);
  contain: layout style paint;
  display: grid;
  gap: 12px;
  align-content: start;
  min-width: 0;
  transition: transform var(--dur-base) var(--ease-out), border-color var(--dur-base) ease;
}

.gen-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--gc, var(--gold)) 74%, var(--gold-light));
}

.gen-card:hover .sprite-portrait-canvas {
  transform: translateY(-2px) scale(1.04);
}

.gen-card.locked,
.unit-card.locked {
  opacity: 0.84;
  border-top-color: rgba(180, 190, 206, 0.34);
  background: linear-gradient(162deg, rgba(19, 24, 34, 0.9), rgba(11, 14, 21, 0.96));
}

.gen-stage {
  display: flex;
  align-items: center;
  gap: 14px;
}

.gen-meta {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 4px;
}

.gen-meta-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.role-tag {
  font-size: 10.5px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: color-mix(in srgb, var(--gc, var(--gold)) 78%, var(--gold-light));
}

.gen-meta h3 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gen-focus {
  margin: 0;
  font-size: 11.5px;
  color: var(--muted);
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.lv-track {
  margin-top: 3px;
  height: 4px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.lv-track-fill {
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--gc, var(--gold)) 75%, var(--gold)), var(--gold-light));
  transition: width 220ms ease;
}

.lv-pill {
  padding: 3px 9px;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 800;
  color: var(--gold-light);
  border: 1px solid var(--line-strong);
  background: rgba(230, 184, 92, 0.14);
  white-space: nowrap;
}

.lock-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px dashed rgba(230, 184, 92, 0.34);
  background: rgba(8, 11, 18, 0.45);
  color: #cbbda2;
  font-size: 12px;
}

.lock-banner svg {
  color: var(--gold);
  flex-shrink: 0;
}
.lock-banner-foot {
  width: 100%;
  min-height: 40px;
  justify-content: center;
  font-size: 12px;
}
.rename-locked {
  min-height: 36px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px dashed rgba(255, 255, 255, 0.12);
  background: rgba(8, 11, 18, 0.42);
  color: var(--muted);
  font-size: 11.5px;
}
.locked-section {
  opacity: 0.48;
  pointer-events: none;
  user-select: none;
}
.gen-card .card-foot,
.unit-card .card-foot {
  margin-top: auto;
}

.rename-row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.rename-row input {
  flex: 1;
  min-width: 0;
  height: 38px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: rgba(9, 13, 21, 0.72);
  color: var(--ink);
  font-size: 13px;
  transition: border-color var(--dur-fast) ease;
}

.rename-row input:focus-visible {
  border-color: var(--gold);
  box-shadow: 0 0 0 3px rgba(230, 184, 92, 0.12);
  outline: 0;
}

.icon-button.sm {
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
}

.button.sm {
  min-height: 38px;
  padding: 0 12px;
  font-size: 12px;
}

/* ====== TACTICAL STATS WITH POWER BARS ====== */
.stats-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}

.unit-stats {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.stat-item {
  padding: 8px 6px 7px;
  border-radius: 8px;
  background: rgba(10, 14, 22, 0.72);
  border: 1px solid rgba(224, 188, 114, 0.18);
  text-align: center;
  display: grid;
  gap: 3px;
}

.stat-item span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 10.5px;
  font-weight: 700;
  color: var(--muted);
}

.stat-item b {
  display: block;
  font-family: var(--font-display);
  font-size: 17px;
  line-height: 1.1;
  color: var(--ink);
}

.stat-bar {
  display: block;
  height: 3px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
  margin-top: 2px;
}

.stat-bar em {
  display: block;
  height: 100%;
  border-radius: 99px;
  background: var(--gold);
}

.gen-stats .st-atk span { color: #f8a599; }
.gen-stats .st-atk .stat-bar em { background: linear-gradient(90deg, #b83227, #f07b6b); }
.gen-stats .st-def span { color: #93c5fd; }
.gen-stats .st-def .stat-bar em { background: linear-gradient(90deg, #2d6ca8, #7cc0f8); }
.gen-stats .st-spd span { color: #fde08a; }
.gen-stats .st-spd .stat-bar em { background: linear-gradient(90deg, #c98a22, #fde08a); }
.gen-stats .st-lead span { color: #8be6c2; }
.gen-stats .st-lead .stat-bar em { background: linear-gradient(90deg, #2a8a66, #7ee8be); }

.unit-stats .stat-item {
  padding: 9px 8px;
}
.unit-stats .st-hp span { color: #fca5a5; }
.unit-stats .st-atk span { color: #fdba74; }
.unit-stats .st-def span { color: #93c5fd; }
.unit-stats .st-spd span { color: #fde047; }
.unit-stats .st-wall span { color: #d8b4fe; }
.unit-stats .st-gar span { color: #6ee7b7; }

/* ====== SKILL SEALS (SLOTS) ====== */
.slots-section {
  display: grid;
  gap: 6px;
}

.slots-section small {
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
}

.slots-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}

.skill-slot {
  min-height: 48px;
  padding: 6px 5px;
  border-radius: 3px 9px 3px 9px;
  font-size: 11px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  text-align: center;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, background-color var(--dur-fast) ease;
}

.skill-slot.filled {
  border: 1px solid var(--gold);
  background: linear-gradient(160deg, rgba(164, 118, 42, 0.28), rgba(46, 33, 15, 0.56));
  color: var(--gold-light);
  cursor: pointer;
}

.skill-slot.filled:hover {
  border-color: var(--gold-light);
  background: linear-gradient(160deg, rgba(196, 144, 52, 0.36), rgba(62, 44, 18, 0.66));
  transform: translateY(-1px);
}

.skill-slot.filled:active,
.skill-slot.open:active {
  transform: scale(0.97);
}

.unit-skill-filled {
  min-height: 62px;
  border-color: color-mix(in srgb, var(--uc-a) 68%, var(--gold-light));
  background: linear-gradient(155deg, color-mix(in srgb, var(--uc-a) 22%, rgba(24, 30, 42, 0.92)), rgba(12, 16, 24, 0.96));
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

.skill-slot.open {
  border: 1px dashed var(--status-online-border);
  background: var(--status-online-bg);
  color: var(--status-online-fg);
  cursor: pointer;
  flex-direction: row;
  gap: 4px;
  font-weight: 700;
}

.skill-slot.open:hover {
  border-color: var(--jade-bright);
  transform: translateY(-1px);
}

.skill-slot.closed {
  border: 1px dashed rgba(224, 188, 114, 0.18);
  background: rgba(8, 11, 18, 0.42);
  color: #7c8494;
  flex-direction: row;
  gap: 4px;
}

/* ====== 4 BINH CHỦNG (ELITE REGIMENTS) ====== */
.units-wrap {
  display: grid;
  gap: 15px;
}

.counter-banner {
  padding: 13px 16px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-chamfer);
  background:
    radial-gradient(circle at 10% 50%, rgba(230, 184, 92, 0.1), transparent 45%),
    rgba(15, 20, 31, 0.88);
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
  background: rgba(9, 13, 21, 0.72);
}

.c-node.archer { border-color: rgba(45, 157, 120, 0.58); color: #99f0ce; }
.c-node.infantry { border-color: rgba(201, 59, 43, 0.58); color: #fecaca; }
.c-node.cavalry { border-color: rgba(59, 130, 196, 0.58); color: #bfdbfe; }
.c-node.siege { border-color: rgba(217, 130, 43, 0.58); color: #fde2b8; }

.c-arrow {
  color: var(--gold);
}

.c-mult {
  font-style: normal;
  font-size: 11px;
  font-weight: 700;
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
  gap: 15px;
}

.unit-card {
  --uc-a: var(--gold);
  --uc-b: #9a6d28;
  --uc-glow: rgba(230, 184, 92, 0.22);
  padding: 18px 20px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 13px;
  border-radius: var(--radius-chamfer);
  border: 1px solid color-mix(in srgb, var(--uc-a) 46%, var(--line));
  border-top: 3px solid var(--uc-a);
  background: linear-gradient(162deg, rgba(25, 32, 46, 0.96), rgba(13, 17, 26, 0.98) 78%);
  box-shadow: 0 6px 16px rgba(3, 6, 12, 0.36);
  contain: layout style paint;
  transition: transform var(--dur-base) var(--ease-out), border-color var(--dur-base) ease;
}

.unit-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--uc-a) 80%, var(--gold-light));
}

.unit-card:hover .sprite-portrait-canvas {
  transform: translateY(-2px) scale(1.04);
}

.unit-card[data-unit='ARCHER'] {
  --uc-a: #2d9d78;
  --uc-b: #1b6950;
  --uc-glow: rgba(45, 157, 120, 0.24);
}
.unit-card[data-unit='INFANTRY'] {
  --uc-a: #c93b2b;
  --uc-b: #821e17;
  --uc-glow: rgba(201, 59, 43, 0.24);
}
.unit-card[data-unit='CAVALRY'] {
  --uc-a: #3b82c4;
  --uc-b: #215182;
  --uc-glow: rgba(59, 130, 196, 0.24);
}
.unit-card[data-unit='SIEGE'] {
  --uc-a: #d9822b;
  --uc-b: #8f4e16;
  --uc-glow: rgba(217, 130, 43, 0.24);
}

.unit-card-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.unit-stage {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.unit-title-col {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 4px;
}

.unit-title-col h3 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 21px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--gold-light);
}

.unit-role-sub {
  font-size: 10.5px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  color: color-mix(in srgb, var(--uc-a) 80%, #ffffff);
}

.unit-lv {
  color: #fff6dc;
  border-color: color-mix(in srgb, var(--uc-a) 68%, var(--gold-light));
  background: color-mix(in srgb, var(--uc-a) 24%, rgba(16, 20, 30, 0.85));
}

.unit-desc {
  margin: 2px 0 0;
  font-size: 12.5px;
  color: var(--muted);
  line-height: 1.48;
  white-space: normal;
  word-break: normal;
  overflow-wrap: break-word;
}

.counter-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  font-size: 11.5px;
  font-weight: 700;
}

.tag-strong {
  padding: 4px 10px;
  border-radius: 99px;
  color: var(--status-online-fg);
  border: 1px solid var(--status-online-border);
  background: var(--status-online-bg);
}

.tag-weak {
  padding: 4px 10px;
  border-radius: 99px;
  color: var(--status-offline-fg);
  border: 1px solid var(--status-offline-border);
  background: var(--status-offline-bg);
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
  color: #211305;
  border-color: var(--gold-light);
  background: linear-gradient(180deg, #fae2a0 0%, #dda142 56%, #b57722 100%);
  box-shadow: inset 0 1px 0 rgba(255, 252, 236, 0.85), 0 6px 18px rgba(196, 134, 38, 0.34);
}

/* ====== THÀNH TRÌ (IMPERIAL CITADEL) ====== */
.afford-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--jade-bright);
  box-shadow: 0 0 6px var(--jade-bright);
  display: inline-block;
  margin-left: 4px;
}

.citadel-tab {
  display: grid;
  gap: 14px;
}

.citadel-intro {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 15px;
  border-radius: var(--radius-chamfer);
  border: 1px solid var(--line-strong);
  background: rgba(230, 184, 92, 0.09);
  color: var(--ink);
  font-size: 13px;
}

.citadel-intro svg {
  color: var(--gold);
  flex-shrink: 0;
}

.citadel-intro p {
  margin: 0;
}

.citadel-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(290px, 100%), 1fr));
  gap: 14px;
}

.citadel-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: var(--radius-chamfer);
  border: 1px solid color-mix(in srgb, var(--cc, var(--gold)) 42%, var(--line));
  border-top: 2.5px solid color-mix(in srgb, var(--cc, var(--gold)) 78%, var(--gold-light));
  background: linear-gradient(162deg, rgba(25, 32, 46, 0.96), rgba(13, 17, 26, 0.98));
  box-shadow: 0 6px 16px rgba(3, 6, 12, 0.34);
  contain: layout style paint;
  transition: transform var(--dur-base) var(--ease-out), border-color var(--dur-base) ease;
}

.citadel-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--cc, var(--gold)) 76%, var(--gold-light));
}

.cit-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.cit-art-frame {
  width: 82px;
  height: 66px;
  flex-shrink: 0;
  border-radius: 9px;
  overflow: hidden;
  display: grid;
  place-items: center;
  border: 1.5px solid color-mix(in srgb, var(--cc, var(--gold)) 55%, var(--line-strong));
  background:
    radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--cc, var(--gold)) 20%, transparent), rgba(10, 14, 22, 0.95));
  box-shadow: inset 0 1px 0 rgba(255, 240, 200, 0.2), 0 4px 12px rgba(0, 0, 0, 0.42);
}

.cit-art-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--dur-base) var(--ease-out);
}

.citadel-card:hover .cit-art-img {
  transform: scale(1.06);
}

.cit-ico {
  font-size: 24px;
}

.cit-meta {
  flex: 1;
  min-width: 0;
}

.cit-meta h3 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 16.5px;
  color: var(--gold-light);
}

.cit-meta p {
  margin: 5px 0 0;
  font-size: 12px;
  line-height: 1.42;
  color: var(--muted);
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
  background: linear-gradient(90deg, var(--cc, var(--gold)), var(--gold-light));
  transition: width 220ms ease;
}

.cit-foot {
  margin-top: auto;
}

/* ====== MODAL CHỌN KỸ NĂNG (0 BLUR LAG) ====== */
.picker-backdrop {
  position: fixed;
  inset: 0;
  z-index: 130;
  background: var(--modal-backdrop);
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
  background: var(--modal-surface);
  border-color: var(--line-strong);
}

.picker-cats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.picker-cats button {
  height: 30px;
  padding: 0 12px;
  border-radius: 99px;
  border: 1px solid var(--line);
  background: var(--surface-subtle);
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color var(--dur-fast) ease, background-color var(--dur-fast) ease, color var(--dur-fast) ease;
}

.picker-cats button.active {
  color: #fff;
  border-color: var(--cc, var(--gold));
  background: color-mix(in srgb, var(--cc, var(--gold)) 26%, rgba(16, 20, 30, 0.92));
}

.picker-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.picker-head h3 {
  margin: 4px 0 0;
  font-family: var(--font-display);
  font-size: 22px;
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
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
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
  .units-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .army-shell {
    padding: 14px;
  }
  .army-nav-shell {
    width: 100%;
    justify-items: stretch;
  }
  .army-tabs,
  .army-subtabs {
    display: flex;
    width: 100%;
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding: 6px 16px 6px 6px;
    scroll-padding-inline: 10px;
  }
  .army-tabs::-webkit-scrollbar,
  .army-subtabs::-webkit-scrollbar {
    display: none;
  }
  .army-tabs .army-group-btn {
    flex: 0 0 auto;
    min-height: 44px;
    white-space: nowrap;
  }
  .army-sub-btn {
    flex: 0 0 auto;
    min-height: 40px;
    white-space: nowrap;
  }
  .portrait-frame {
    width: 82px;
    height: 88px;
  }
  .unit-portrait-frame {
    width: 86px;
    height: 84px;
  }
}

@media (max-height: 550px) {
  .citadel-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .citadel-card {
    padding: 10px;
    gap: 7px;
  }
  .cit-art-frame {
    width: 64px;
    height: 52px;
  }
  .cit-meta h3 {
    font-size: 13.5px;
  }
  .cit-meta p {
    font-size: 10.5px;
  }
}

.hero-portrait-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: inherit;
  display: block;
}

.hero-portrait-img.locked {
  opacity: 0.38;
}

.gen-name-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.appoint-btn {
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid rgba(230, 184, 92, 0.58);
  background: linear-gradient(125deg, rgba(196, 62, 32, 0.36), rgba(212, 130, 36, 0.34));
  color: #fef08a;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.14s ease, border-color 0.15s ease;
}

.appoint-btn:hover:not(:disabled) {
  border-color: #fde047;
  transform: translateY(-1px);
}

.hero-title-tag {
  color: #fde68a;
  font-weight: 700;
}

.appoint-modal {
  width: min(760px, 95vw);
}

.appoint-sub {
  margin: 0;
  font-size: 12px;
  color: #cbd5e1;
  line-height: 1.45;
}

.hero-roster-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 10px;
  max-height: 58dvh;
  overflow-y: auto;
  padding-right: 4px;
}

.hero-pick-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(15, 22, 36, 0.88);
  color: #f4ebd6;
  text-align: left;
  cursor: pointer;
  contain: layout style paint;
  transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
}

.hero-pick-card:hover {
  border-color: var(--hc, #e6b85c);
  background: rgba(26, 34, 52, 0.94);
  transform: translateY(-1px);
}

.hero-pick-card.current {
  border-color: #fde047;
  background: rgba(230, 184, 92, 0.16);
  box-shadow: 0 0 0 1px rgba(253, 224, 71, 0.35);
}

.hpc-img {
  width: 62px;
  height: 62px;
  border-radius: 9px;
  object-fit: cover;
  border: 1.5px solid var(--hc, #e6b85c);
  flex: none;
}

.hpc-info {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.hpc-info b {
  font-size: 13.5px;
  color: #fff6d6;
}

.hpc-title {
  font-size: 11px;
  font-weight: 700;
  color: var(--hc, #fde68a);
}

.hpc-info small {
  font-size: 10.5px;
  color: #b4bece;
  line-height: 1.3;
}

.hpc-holding {
  font-style: normal;
  font-size: 10px;
  font-weight: 800;
  color: #86efac;
  margin-top: 2px;
}

.rarity-mini-pill {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 99px;
  border: 1px solid;
  font-size: 10px;
  font-weight: 900;
  margin-right: 4px;
}

.stars-mini,
.vhc-stars {
  color: #facc15;
  font-size: 11px;
  letter-spacing: 0.5px;
  margin-right: 4px;
}

.vhc-stars.big {
  font-size: 14px;
}

/* ====== ĐIỂM TƯỚNG ĐÀI (CHIÊU MỘ · RƯƠNG · KHO VÕ TƯỚNG) ====== */
.recruit-hub {
  display: grid;
  gap: 16px;
}

.rh-top-strip {
  display: grid;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  background: linear-gradient(150deg, rgba(20, 26, 40, 0.94), rgba(11, 15, 24, 0.98));
  border: 1px solid rgba(230, 184, 92, 0.28);
}

.rh-wallet-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}

.rh-res-card {
  display: grid;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(15, 22, 36, 0.88);
  border: 1px solid rgba(148, 163, 184, 0.25);
}

.rh-res-card.gold-glow { border-color: rgba(250, 204, 21, 0.5); }
.rh-res-card.cyan-glow { border-color: rgba(56, 189, 248, 0.45); }
.rh-res-card.purple-glow { border-color: rgba(192, 132, 252, 0.48); }
.rh-res-card.amber-glow { border-color: rgba(251, 146, 60, 0.45); }
.rh-res-card span { font-size: 11.5px; color: #cbd5e1; font-weight: 700; }
.rh-res-card b { font-size: 22px; color: #fff6d6; line-height: 1.1; }
.rh-res-card small { font-size: 10.5px; color: #94a3b8; }

.rh-event-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.rh-act-btn {
  padding: 8px 13px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  border: 1px solid transparent;
  transition: transform 0.15s ease, opacity 0.15s ease;
}

.rh-act-btn:hover:not(:disabled) { transform: translateY(-1px); }
.rh-act-btn:disabled { opacity: 0.46; cursor: not-allowed; }
.rh-act-btn.event {
  background: linear-gradient(120deg, #b91c1c, #d97706);
  border-color: rgba(253, 224, 71, 0.55);
  color: #fffbeb;
}
.rh-act-btn.chest {
  background: linear-gradient(120deg, #0369a1, #0d9488);
  border-color: rgba(103, 232, 249, 0.5);
  color: #ecfeff;
}
.rh-act-btn.chest-multi {
  background: linear-gradient(120deg, #7e22ce, #db2777);
  border-color: rgba(244, 114, 182, 0.55);
  color: #fdf2f8;
}

.rh-drop-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.rh-drop-chip {
  padding: 4px 9px;
  border-radius: 99px;
  border: 1px solid;
  background: rgba(10, 14, 24, 0.85);
  font-size: 11.5px;
  font-weight: 800;
}

.rh-summon-stage {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.9fr);
  gap: 16px;
  align-items: center;
  padding: 18px;
  border-radius: 14px;
  border: 1.5px solid rgba(250, 204, 21, 0.42);
  background:
    radial-gradient(circle at 85% 18%, rgba(251, 113, 133, 0.2), transparent 44%),
    radial-gradient(circle at 15% 88%, rgba(250, 204, 21, 0.16), transparent 45%),
    linear-gradient(145deg, #1a1324, #0e1320);
}

.rh-summon-copy h3 {
  margin: 4px 0 6px;
  font-size: 20px;
  color: #fef08a;
  font-family: var(--font-display);
}

.rh-summon-copy p {
  margin: 0 0 10px;
  font-size: 12.5px;
  color: #cbd5e1;
  line-height: 1.48;
}

.rh-pity-bars {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.rh-pity-item {
  display: grid;
  gap: 4px;
  font-size: 11.5px;
  color: #e2e8f0;
}

.rh-pity-item i {
  display: block;
  height: 6px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.rh-pity-item em {
  display: block;
  height: 100%;
  border-radius: 99px;
  transition: width 0.25s ease;
}

.rh-summon-btns {
  display: grid;
  gap: 10px;
}

.summon-cta {
  display: grid;
  justify-items: center;
  gap: 2px;
  padding: 12px 16px;
  border-radius: 11px;
  cursor: pointer;
  border: 1.5px solid;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.summon-cta span { font-size: 14.5px; font-weight: 900; }
.summon-cta small { font-size: 11px; opacity: 0.9; }
.summon-cta:hover:not(:disabled) { transform: translateY(-2px); }
.summon-cta:disabled { opacity: 0.42; cursor: not-allowed; }
.summon-cta.one {
  border-color: #38bdf8;
  background: linear-gradient(125deg, #0c4a6e, #1d4ed8);
  color: #f0f9ff;
}
.summon-cta.ten {
  border-color: #fde047;
  background: linear-gradient(125deg, #b91c1c 0%, #d97706 55%, #ca8a04 100%);
  color: #fffbeb;
  box-shadow: 0 8px 20px rgba(217, 119, 6, 0.34);
}

.rh-reveal-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  gap: 10px;
}

@keyframes gachaPopIn {
  from {
    opacity: 0;
    transform: translate3d(0, 10px, 0) scale(0.92);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.rh-reveal-card {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 4px;
  padding: 8px;
  border-radius: 10px;
  border: 1.5px solid var(--rc);
  background: linear-gradient(160deg, rgba(24, 30, 46, 0.96), rgba(11, 15, 24, 0.99));
  box-shadow: 0 4px 12px var(--rg);
  animation: gachaPopIn 240ms cubic-bezier(0.16, 1, 0.3, 1) both;
  animation-delay: calc(var(--idx, 0) * 38ms);
  will-change: transform, opacity;
  backface-visibility: hidden;
}

.reveal-chip {
  animation: gachaPopIn 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
  animation-delay: calc(var(--idx, 0) * 40ms);
  will-change: transform, opacity;
}

.rrc-rarity {
  position: absolute;
  top: 5px;
  left: 5px;
  padding: 1px 6px;
  border-radius: 99px;
  background: var(--rc);
  color: #0b0f19;
  font-size: 9.5px;
  font-weight: 900;
}

.rrc-img {
  width: 78px;
  height: 78px;
  border-radius: 9px;
  object-fit: cover;
  border: 1px solid var(--rc);
}

.rh-reveal-card b { font-size: 12px; color: #fff7dc; text-align: center; }
.rrc-new { font-size: 10px; font-weight: 900; color: #4ade80; }
.rrc-dup { font-size: 10px; color: #cbd5e1; text-align: center; }

.rh-vault {
  display: grid;
  gap: 10px;
}

.rh-vault-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 6px;
}

.rh-vault-head h4 { margin: 0; font-size: 15px; color: #fef08a; }
.rh-vault-head small { font-size: 11.5px; color: #94a3b8; }

.rar-filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.rar-filter-bar.compact {
  margin-top: -2px;
}

.rar-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 99px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(15, 22, 36, 0.85);
  color: #cbd5e1;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}

.rar-filter-pill span {
  padding: 0 5px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.08);
  font-size: 10px;
}

.rar-filter-pill.active {
  color: #0b0f19;
  border-color: var(--rfc, #facc15);
  background: var(--rfc, #facc15);
}

.rar-filter-pill.active span {
  background: rgba(11, 15, 25, 0.2);
  color: #0b0f19;
}

.rh-vault-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 10px;
  min-height: 360px;
  align-content: start;
}

.vault-hero-card {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px;
  border-radius: 11px;
  border: 1px solid var(--rb, rgba(148, 163, 184, 0.28));
  background: linear-gradient(155deg, rgba(20, 27, 42, 0.94), rgba(11, 15, 24, 0.98));
  color: #f4ebd6;
  text-align: left;
  cursor: pointer;
  contain: layout style paint;
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.vault-hero-card:hover:not(.locked) {
  transform: translateY(-2px);
  border-color: var(--rc);
}

.vault-hero-card.locked {
  opacity: 0.65;
  cursor: default;
}

.vault-hero-card.locked .vhc-img {
  opacity: 0.42;
}

.vhc-ava-wrap {
  position: relative;
  width: 68px;
  height: 68px;
  flex: none;
}

.vhc-img {
  width: 100%;
  height: 100%;
  border-radius: 10px;
  object-fit: cover;
  border: 1.5px solid var(--rc);
}

.vhc-rar {
  position: absolute;
  top: -4px;
  left: -4px;
  padding: 1px 6px;
  border-radius: 99px;
  color: #0b0f19;
  font-size: 9.5px;
  font-weight: 900;
}

.vhc-lock {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #fef08a;
}

.vhc-up-dot {
  position: absolute;
  top: -3px;
  right: -3px;
  width: 10px;
  height: 10px;
  border-radius: 99px;
  background: #4ade80;
  box-shadow: 0 0 8px #4ade80;
}

.vhc-body { display: grid; gap: 2px; min-width: 0; flex: 1; }
.vhc-name-row { display: flex; justify-content: space-between; align-items: center; gap: 4px; }
.vhc-name-row b { font-size: 13.5px; color: #fff6d6; }
.vhc-style { font-size: 10.5px; color: var(--rc); font-weight: 700; }
.vhc-talent { font-size: 11px; color: #e2e8f0; }
.vhc-meta { font-size: 10.5px; color: #94a3b8; }
.vhc-unlock-hint { font-size: 10.5px; color: #fca5a5; }

.hpc-ava-box { position: relative; flex: none; }
.hpc-rar-tag {
  position: absolute;
  top: -4px;
  left: -4px;
  padding: 1px 5px;
  border-radius: 99px;
  color: #0b0f19;
  font-size: 9px;
  font-weight: 900;
}
.hpc-head-line { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.hero-pick-card.is-locked { opacity: 0.62; }
.hero-pick-card.is-locked .hpc-img { opacity: 0.42; }

.hero-detail-modal { width: min(680px, 95vw); }
.hdm-head-left { display: flex; gap: 12px; align-items: center; }
.hdm-ava { width: 76px; height: 76px; border-radius: 12px; object-fit: cover; border: 2px solid; flex: none; }
.hdm-badges { display: flex; align-items: center; gap: 6px; margin-bottom: 3px; }
.hdm-head-left h3 { margin: 0; font-size: 18px; color: #fff6d6; }
.hdm-head-left h3 small { font-size: 12.5px; color: #cbd5e1; font-weight: 600; }
.hdm-bio { font-size: 11.5px; color: #94a3b8; }
.hdm-section {
  display: grid;
  gap: 8px;
  padding: 12px;
  border-radius: 10px;
  background: rgba(15, 22, 36, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.22);
}
.hdm-section.talent-box { border-color: rgba(250, 204, 21, 0.35); }
.hdm-sec-title { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; color: #fef08a; }
.hdm-sec-title small { font-size: 11px; color: #cbd5e1; }
.hdm-section p { margin: 0; font-size: 12px; color: #e2e8f0; }
.hdm-mod-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.hdm-mod-chips span {
  padding: 3px 8px;
  border-radius: 99px;
  background: rgba(230, 184, 92, 0.14);
  border: 1px solid rgba(230, 184, 92, 0.38);
  color: #fde68a;
  font-size: 11px;
  font-weight: 700;
}
.hdm-star-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.hdm-star-info { display: grid; gap: 2px; font-size: 12px; color: #e2e8f0; }
.hdm-star-info small { font-size: 11px; color: #94a3b8; }
.hdm-max-note { color: #86efac !important; font-weight: 700; }
.hdm-gear-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; }
.hdm-gear-card {
  display: grid;
  gap: 6px;
  padding: 9px;
  border-radius: 9px;
  background: rgba(10, 14, 24, 0.9);
  border: 1px solid var(--gc, rgba(148, 163, 184, 0.3));
}
.hgc-top { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #f4ebd6; }
.hgc-top em { font-style: normal; font-size: 10.5px; font-weight: 800; }
.hgc-bonus { font-size: 11.5px; color: #86efac; font-weight: 700; }
.hgc-btn {
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid rgba(230, 184, 92, 0.5);
  background: rgba(230, 184, 92, 0.16);
  color: #fef08a;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
}
.hgc-btn:disabled { opacity: 0.42; cursor: not-allowed; }
.hgc-max { font-size: 11px; color: #fb7185; font-weight: 800; }

@media (max-width: 720px) {
  .rh-summon-stage { grid-template-columns: 1fr; }
  .rh-pity-bars { grid-template-columns: 1fr; }
}

/* ====== OVERLAY NỔI GIỮA MÀN HÌNH (SIÊU MƯỢT GPU 60FPS · 0 BLUR LAG · 0 PHẢI CUỘN) ====== */
.army-float-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9600;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(5, 8, 15, 0.78);
  contain: layout style;
  will-change: opacity;
}

.army-float-modal {
  width: min(760px, 96vw);
  max-height: min(86dvh, 720px);
  overflow-y: auto;
  overscroll-behavior: contain;
  display: grid;
  gap: 12px;
  padding: 18px 20px;
  border-radius: 14px;
  border: 1.5px solid rgba(230, 184, 92, 0.52);
  background: linear-gradient(160deg, #161d2f 0%, #0d121f 100%);
  color: #f4ebd6;
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.66);
  transform: translate3d(0, 0, 0);
  backface-visibility: hidden;
  contain: layout style;
  will-change: transform, opacity;
}

/* Cố định kích thước khung Bổ Nhiệm để chuyển bộ lọc KHÔNG bao giờ thu phóng / nhảy khung */
.army-float-modal.appoint-modal {
  width: min(780px, 95vw);
  height: min(84dvh, 660px);
  max-height: min(84dvh, 660px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.army-float-modal.appoint-modal .hero-roster-grid {
  flex: 1;
  min-height: 0;
  max-height: none;
  overflow-y: auto;
  align-content: start;
  scrollbar-gutter: stable;
}

.gacha-reveal-modal {
  width: min(720px, 96vw);
  border-color: rgba(250, 204, 21, 0.68);
}

.chest-reveal-modal {
  width: min(520px, 95vw);
  border-color: rgba(56, 189, 248, 0.58);
}

/* Sân khấu triệu hồi / mở rương 60fps thuần GPU (chỉ transform + opacity) */
.ritual-stage {
  min-height: 170px;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 14px;
  padding: 16px 8px;
}

.ritual-seal {
  position: relative;
  width: 82px;
  height: 82px;
  display: grid;
  place-items: center;
}

.ritual-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px solid transparent;
  will-change: transform;
}

.ritual-ring.outer {
  border-top-color: #facc15;
  border-right-color: rgba(251, 113, 133, 0.78);
  animation: ritualSpinCW 0.85s linear infinite;
}

.ritual-ring.inner {
  inset: 10px;
  border-bottom-color: #38bdf8;
  border-left-color: rgba(250, 204, 21, 0.8);
  animation: ritualSpinCCW 0.65s linear infinite;
}

.ritual-seal.chest .ritual-ring.outer {
  border-top-color: #38bdf8;
  border-right-color: #34d399;
}

.ritual-core {
  font-size: 30px;
  line-height: 1;
  animation: ritualPulse 0.75s ease-in-out infinite alternate;
  will-change: transform, opacity;
}

.ritual-caption {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: #fde68a;
  letter-spacing: 0.02em;
}

@keyframes ritualSpinCW {
  from { transform: rotate(0deg) translateZ(0); }
  to { transform: rotate(360deg) translateZ(0); }
}

@keyframes ritualSpinCCW {
  from { transform: rotate(360deg) translateZ(0); }
  to { transform: rotate(0deg) translateZ(0); }
}

@keyframes ritualPulse {
  from { transform: scale(0.92) translateZ(0); opacity: 0.82; }
  to { transform: scale(1.08) translateZ(0); opacity: 1; }
}

.reveal-swap-enter-active,
.reveal-swap-leave-active {
  transition: opacity 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}
.reveal-swap-enter-from {
  opacity: 0;
  transform: translate3d(0, 6px, 0) scale(0.98);
}
.reveal-swap-leave-to {
  opacity: 0;
  transform: translate3d(0, -4px, 0) scale(0.98);
}

.afm-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(230, 184, 92, 0.2);
}

.afm-head h3 {
  margin: 4px 0 0;
  font-size: 18px;
  color: #fef08a;
  font-family: var(--font-display);
}

.modal-drops {
  padding: 10px 4px;
  justify-content: center;
}

.rh-drop-chip.big {
  padding: 7px 14px;
  font-size: 13px;
}

.grm-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid rgba(230, 184, 92, 0.2);
}

.grm-left {
  font-size: 12.5px;
  color: #cbd5e1;
}

.grm-left b {
  color: #fef08a;
}

.grm-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* Chuyển tab trong Quân Doanh nhanh gọn hơn, không trễ nhịp */
.tab-slide-enter-active {
  transition: opacity 140ms cubic-bezier(0.16, 1, 0.3, 1), transform 140ms cubic-bezier(0.16, 1, 0.3, 1);
}
.tab-slide-leave-active {
  transition: opacity 90ms ease-out, transform 90ms ease-out;
}
.tab-slide-enter-from {
  opacity: 0;
  transform: translate3d(0, 6px, 0);
}
.tab-slide-leave-to {
  opacity: 0;
  transform: translate3d(0, -3px, 0);
}

.float-pop-enter-active {
  transition: opacity 200ms cubic-bezier(0.16, 1, 0.3, 1);
}
.float-pop-leave-active {
  transition: opacity 150ms cubic-bezier(0.4, 0, 1, 1);
}
.float-pop-enter-active .army-float-modal {
  transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms cubic-bezier(0.16, 1, 0.3, 1);
}
.float-pop-leave-active .army-float-modal {
  transition: transform 150ms cubic-bezier(0.4, 0, 1, 1), opacity 140ms ease-in;
}
.float-pop-enter-from,
.float-pop-leave-to {
  opacity: 0;
}
.float-pop-enter-from .army-float-modal {
  transform: translate3d(0, 12px, 0) scale(0.955);
  opacity: 0;
}
.float-pop-leave-to .army-float-modal {
  transform: translate3d(0, 8px, 0) scale(0.97);
  opacity: 0;
}

/* ==================== HỆ KHẮC CHẾ 4 HỆ & THỐNG SOÁI HỢP TRẬN (GPU 60FPS, 0 BLUR) ==================== */
.generals-tab-wrap {
  display: grid;
  gap: 14px;
}

.hero-synergy-panel {
  display: grid;
  gap: 10px;
  padding: 13px 15px;
  border-radius: 14px;
  border: 1px solid rgba(216, 174, 98, 0.34);
  background: linear-gradient(155deg, rgba(30, 22, 14, 0.96), rgba(16, 12, 9, 0.98));
}

.hsp-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.hsp-cycle {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.hsp-title {
  font-size: 12.5px;
  font-weight: 800;
  color: #f6e2b4;
  margin-right: 2px;
}

.arch-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid;
  font-size: 11.5px;
  font-weight: 700;
}

.arch-mini-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.4;
}

.hsp-mult {
  font-style: normal;
  font-size: 11.5px;
  font-weight: 700;
  color: #6ee7b7;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(52, 211, 153, 0.34);
}

.hsp-haucan {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.hsp-haucan small {
  font-size: 11.5px;
  color: #b8c2cc;
}

.hsp-live {
  display: grid;
  gap: 8px;
  padding-top: 9px;
  border-top: 1px solid rgba(216, 174, 98, 0.18);
}

.hsp-counts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.hsp-count-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  font-size: 11.5px;
  color: var(--ac, #e2e8f0);
}

.hsp-count-pill.zero {
  opacity: 0.52;
  border-style: dashed;
}

.hsp-cost-pill {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 8px;
  border: 1px solid rgba(216, 174, 98, 0.35);
  background: rgba(216, 174, 98, 0.1);
  font-size: 12px;
  color: #f6e2b4;
}

.hsp-cost-pill.lean {
  border-color: rgba(52, 211, 153, 0.52);
  background: rgba(16, 185, 129, 0.15);
  color: #6ee7b7;
}

.hsp-cost-pill.heavy {
  border-color: rgba(251, 113, 133, 0.52);
  background: rgba(225, 29, 72, 0.15);
  color: #fda4af;
}

.hsp-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.hsp-badge {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 9px;
  font-size: 11.5px;
  border: 1px solid;
}

.hsp-badge.good {
  border-color: rgba(52, 211, 153, 0.42);
  background: rgba(16, 185, 129, 0.12);
  color: #a7f3d0;
}

.hsp-badge.warn {
  border-color: rgba(251, 191, 36, 0.42);
  background: rgba(217, 119, 6, 0.12);
  color: #fde68a;
}

.hsp-badge small {
  color: #d6d3d1;
  font-size: 11px;
}

.gen-trait-box {
  display: grid;
  gap: 3px;
  padding: 7px 10px;
  border-radius: 9px;
  border: 1px solid rgba(216, 174, 98, 0.22);
  background: rgba(12, 10, 8, 0.55);
}

.gtb-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
}

.gtb-head b {
  color: #fef08a;
}

.gtb-head span {
  font-size: 10.5px;
  font-weight: 700;
  color: #6ee7b7;
}

.gen-trait-box small {
  font-size: 11px;
  line-height: 1.38;
  color: #cbd5e1;
}

.filter-rows-wrap {
  display: grid;
  gap: 7px;
}

.filter-row-label {
  font-size: 11px;
  font-weight: 700;
  color: #94a3b8;
  min-width: 66px;
  align-self: center;
}

.rar-filter-pill.is-zero:not(.active) {
  opacity: 0.48;
}

.vhc-arch-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin: 2px 0;
}

.vhc-cost-chip {
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid rgba(216, 174, 98, 0.32);
  background: rgba(216, 174, 98, 0.1);
  color: #f6e2b4;
  font-size: 10px;
  font-weight: 700;
}

.vhc-counter-chip {
  font-size: 10.5px;
  color: #93c5fd;
  font-weight: 600;
}

.counter-trait-box {
  border-color: rgba(56, 189, 248, 0.35) !important;
  background: rgba(14, 24, 38, 0.72) !important;
}

.hdm-trait-desc {
  margin: 6px 0 8px;
  font-size: 12.5px;
  line-height: 1.45;
  color: #e2e8f0;
}

.hdm-counter-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11.5px;
}

.hcm-good {
  padding: 3px 9px;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(52, 211, 153, 0.38);
  color: #a7f3d0;
}

.hcm-bad {
  padding: 3px 9px;
  border-radius: 8px;
  background: rgba(225, 29, 72, 0.14);
  border: 1px solid rgba(251, 113, 133, 0.38);
  color: #fecdd3;
}

.hcm-neutral {
  padding: 3px 9px;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(52, 211, 153, 0.38);
  color: #6ee7b7;
}

/* ==================== HỒI HỒN DƯỢC ĐƯỜNG & SINH TỬ SA TRƯỜNG (GPU 60FPS, 0 BLUR, 0 FILTER) ==================== */
.hsp-pharmacy-strip {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid rgba(52, 211, 153, 0.32);
  background: rgba(6, 40, 32, 0.55);
}

.hsp-pharmacy-strip.has-fallen {
  border-color: rgba(251, 113, 133, 0.58);
  background: rgba(95, 16, 28, 0.45);
}

.hps-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.elixir-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(52, 211, 153, 0.52);
  background: rgba(16, 185, 129, 0.16);
  color: #a7f3d0;
  font-size: 12px;
  font-weight: 700;
}

.elixir-pill b {
  color: #fef08a;
  font-size: 13px;
}

.fallen-alert-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(251, 113, 133, 0.65);
  background: rgba(225, 29, 72, 0.22);
  color: #fecdd3;
  font-size: 12px;
  font-weight: 700;
}

.hps-hint {
  font-size: 11.5px;
  color: #cbd5e1;
}

.hps-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.pharmacy-btn {
  padding: 6px 11px;
  border-radius: 9px;
  border: 1px solid;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.14s ease, opacity 0.14s ease;
}

.pharmacy-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}

.pharmacy-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.pharmacy-btn.ad {
  border-color: rgba(250, 204, 21, 0.55);
  background: rgba(180, 120, 18, 0.28);
  color: #fef08a;
}

.pharmacy-btn.hall {
  border-color: rgba(52, 211, 153, 0.52);
  background: rgba(16, 185, 129, 0.18);
  color: #a7f3d0;
}

.gen-card.is-fallen {
  border-color: rgba(251, 113, 133, 0.62) !important;
  background: linear-gradient(160deg, rgba(44, 16, 22, 0.94), rgba(18, 11, 13, 0.98)) !important;
}

.hero-portrait-img.fallen,
.vhc-img.fallen,
.hpc-img.fallen,
.hdm-ava.fallen {
  opacity: 0.44;
}

.portrait-fallen-seal {
  position: absolute;
  inset: auto 4px 4px 4px;
  padding: 2px 4px;
  border-radius: 6px;
  background: rgba(159, 18, 57, 0.92);
  border: 1px solid rgba(253, 164, 175, 0.72);
  color: #fff1f2;
  font-size: 9.5px;
  font-weight: 800;
  text-align: center;
  letter-spacing: 0.03em;
}

.gen-head-btns {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.revive-btn {
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid rgba(52, 211, 153, 0.65);
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.34), rgba(217, 119, 6, 0.3));
  color: #ecfdf5;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.14s ease;
}

.revive-btn.lg {
  padding: 7px 14px;
  font-size: 12.5px;
}

.revive-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}

.gen-fallen-strip {
  padding: 7px 10px;
  border-radius: 9px;
  border: 1px solid rgba(251, 113, 133, 0.45);
  background: rgba(136, 19, 55, 0.25);
  color: #fecdd3;
  font-size: 11.5px;
  line-height: 1.4;
}

.rh-res-card.lotus-glow {
  border-color: rgba(52, 211, 153, 0.45);
  background: linear-gradient(145deg, rgba(10, 48, 38, 0.62), rgba(14, 18, 22, 0.92));
}

.rh-act-btn.pharmacy {
  border-color: rgba(52, 211, 153, 0.52);
  background: rgba(16, 185, 129, 0.2);
  color: #a7f3d0;
}

.vault-hero-card.is-fallen,
.hero-pick-card.is-fallen {
  border-color: rgba(251, 113, 133, 0.58) !important;
}

.vhc-fallen-tag {
  position: absolute;
  left: 3px;
  right: 3px;
  bottom: 3px;
  padding: 2px 3px;
  border-radius: 5px;
  background: rgba(159, 18, 57, 0.92);
  color: #fff1f2;
  font-size: 9px;
  font-weight: 800;
  text-align: center;
}

.fallen-mini-chip {
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(225, 29, 72, 0.22);
  border: 1px solid rgba(251, 113, 133, 0.55);
  color: #fecdd3;
  font-size: 10px;
  font-weight: 700;
}

.hdm-fallen-banner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(251, 113, 133, 0.55);
  background: rgba(136, 19, 55, 0.26);
}

.hdm-fallen-banner b {
  display: block;
  color: #fda4af;
  font-size: 13px;
}

.hdm-fallen-banner small {
  color: #ffe4e6;
  font-size: 11.5px;
}

.fallen-tag {
  background: rgba(225, 29, 72, 0.24) !important;
  border-color: rgba(251, 113, 133, 0.6) !important;
  color: #fecdd3 !important;
}

.revive-modal,
.pharmacy-modal {
  width: min(640px, 95vw);
}

.ad-watch-modal {
  width: min(490px, 94vw);
}

.revive-wallet-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  padding: 9px 12px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(216, 174, 98, 0.25);
  font-size: 12px;
  color: #cbd5e1;
}

.revive-wallet-row b {
  color: #fef08a;
}

.revive-methods-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 10px;
}

.revive-method-card {
  display: grid;
  gap: 9px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(216, 174, 98, 0.34);
  background: rgba(22, 18, 13, 0.9);
}

.revive-method-card.pure {
  border-color: rgba(52, 211, 153, 0.42);
  background: rgba(10, 32, 28, 0.85);
}

.rmc-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: #fef08a;
}

.rmc-badge {
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(250, 204, 21, 0.18);
  color: #fde047;
  border: 1px solid rgba(250, 204, 21, 0.45);
}

.rmc-badge.jade {
  background: rgba(16, 185, 129, 0.18);
  color: #6ee7b7;
  border-color: rgba(52, 211, 153, 0.45);
}

.rmc-cost {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: #e2e8f0;
}

.pharmacy-fallen-list {
  display: grid;
  gap: 8px;
  margin-top: 8px;
}

.pf-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid rgba(251, 113, 133, 0.36);
  background: rgba(88, 16, 28, 0.3);
}

.pf-ava {
  width: 42px;
  height: 42px;
  border-radius: 8px;
  object-fit: cover;
  opacity: 0.65;
  border: 1px solid rgba(251, 113, 133, 0.55);
}

.pf-info {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
}

.pf-info b {
  font-size: 13px;
  color: #fff1f2;
}

.pf-info em {
  font-style: normal;
  font-size: 11.5px;
}

.pf-info small {
  font-size: 11.5px;
  color: #fecdd3;
}

.pf-empty {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: #6ee7b7;
}

.ad-channel-box {
  border-color: rgba(250, 204, 21, 0.42) !important;
  background: rgba(54, 36, 10, 0.45) !important;
}

.ad-channel-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
}

.acr-copy {
  flex: 1;
  min-width: 200px;
  display: grid;
  gap: 3px;
}

.acr-copy b {
  font-size: 12.5px;
  color: #fef08a;
}

.acr-copy small {
  font-size: 11.5px;
  color: #cbd5e1;
}

.shop-pkg-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 9px;
  margin-top: 8px;
}

@media (max-width: 600px) {
  .shop-pkg-grid {
    grid-template-columns: 1fr;
  }
}

.shop-pkg-card {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 5px;
  padding: 12px 10px;
  border-radius: 11px;
  border: 1px solid rgba(216, 174, 98, 0.3);
  background: rgba(18, 16, 14, 0.85);
  text-align: center;
}

.spk-badge {
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(250, 204, 21, 0.16);
  color: #fde047;
  font-size: 10px;
  font-weight: 700;
}

.spk-ico {
  font-size: 26px;
}

.shop-pkg-card b {
  font-size: 12.5px;
  color: #fef08a;
}

.shop-pkg-card small {
  font-size: 11px;
  color: #a7f3d0;
}

.spk-btn {
  width: 100%;
  margin-top: 4px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px dashed rgba(216, 174, 98, 0.4);
  background: rgba(255, 255, 255, 0.04);
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 700;
  cursor: not-allowed;
}

.ad-stage-card {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 20px 16px;
  border-radius: 12px;
  border: 1px solid rgba(250, 204, 21, 0.35);
  background: linear-gradient(155deg, rgba(36, 26, 14, 0.94), rgba(14, 18, 26, 0.96));
  text-align: center;
}

.ad-lotus-emblem {
  font-size: 44px;
  line-height: 1;
}

.ad-tip-copy {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #f8fafc;
}

.ad-progress-track {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.ad-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #10b981, #facc15);
  transition: width 0.3s linear;
}

.ad-countdown-note {
  font-size: 12px;
  color: #fde68a;
}

.clickable-portrait {
  padding: 0;
  cursor: pointer;
  border: 0;
  transition: transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);
}

.clickable-portrait:hover {
  transform: scale(1.04);
}

.portrait-view-hint {
  position: absolute;
  left: 4px;
  right: 4px;
  bottom: 4px;
  padding: 1px 4px;
  border-radius: 5px;
  background: rgba(10, 15, 28, 0.84);
  border: 1px solid rgba(230, 184, 92, 0.45);
  color: #fef08a;
  font-size: 9px;
  font-weight: 800;
  text-align: center;
  opacity: 0;
  transition: opacity 0.16s ease;
}

.clickable-portrait:hover .portrait-view-hint {
  opacity: 1;
}

.gen-card.provisional {
  border-color: rgba(52, 211, 153, 0.45) !important;
}

.prov-pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(52, 211, 153, 0.48);
  color: #6ee7b7;
  font-size: 11px;
  font-weight: 800;
}

.prov-note-row {
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid rgba(52, 211, 153, 0.28);
  background: rgba(16, 185, 129, 0.08);
  font-size: 11.5px;
  color: #a7f3d0;
}

.prov-foot-banner {
  border-color: rgba(52, 211, 153, 0.42) !important;
  background: rgba(10, 44, 34, 0.48) !important;
  color: #a7f3d0 !important;
  font-size: 11.5px;
}

.hero-pick-card.apprentice-pick {
  border-color: rgba(214, 164, 90, 0.55);
  background: rgba(46, 34, 16, 0.42);
}
</style>
