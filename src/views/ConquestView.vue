<script setup>
import { t } from '../i18n/index.js';
import { localizeBootstrap, localizeEmpireLabel, localizeGeneralRole, localizeRegion, localizeRegionRecords } from '../i18n/geo.js';
import { getGradeMeta } from '../data/rank.data.js';
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  Award,
  BookOpen,
  Bot,
  Crown,
  Dices,
  Gamepad2,
  Heart,
  History,
  Map as MapIcon,
  RotateCcw,
  ScrollText,
  Sliders,
  Swords,
  Users,
  X,
} from '@lucide/vue';
import api from '../api/axios.js';
import LoadingState from '../components/LoadingState.vue';
import { preloadBattleAssets } from '../data/battleAssetManager.js';
import MatchupIntelCard from '../components/MatchupIntelCard.vue';
import SeasonTerritoryMap from '../components/SeasonTerritoryMap.vue';
const ConquestBattleCanvas = defineAsyncComponent({
  loader: () => import('../components/ConquestBattleCanvas.vue'),
  loadingComponent: LoadingState,
  delay: 120,
});
const ConquestControlModal = defineAsyncComponent(() => import('../components/ConquestControlModal.vue'));
import { useAuthStore } from '../stores/auth.store.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';
import { useCampaignStore } from '../stores/campaign.store.js';
import { useArmyStore } from '../stores/army.store.js';
import { buildFreshBotGeneralsFromRoster, computeHeroPowerBonuses, evaluateLineupSynergy, getHeroById, isApprenticeHero, resolveHeroDisplayName, REVIVE_ELIXIR_META } from '../data/generalsRoster.data.js';
import { useStrategyStore } from '../stores/strategy.store.js';
import RankBadge from '../components/icons/RankBadge.vue';
import {
  POINTS_PER_BONUS_STAR,
  applyRankMatchDelta,
  evaluateMatchPerformance,
} from '../data/rank.data.js';
import {
  CAMPAIGN_STAGES,
  CAMPAIGN_START_TERRITORY,
  computeCampaignPlayerBonuses,
  resolveCampaignStageTheater,
} from '../data/campaign.data.js';
import {
  CONTROL_PRESETS,
  applyPresetToProfile,
  loadControlProfiles,
  saveControlProfiles,
} from '../data/conquestControls.js';
import { outerTerritories, provinceMap } from '../data/threeKingdomsMap.js';
import {
  FLAG_PRESETS,
  compressUploadedFlagImage,
  loadSavedPersonalFlag,
  resolveEmpireFlag,
  savePersonalFlagLocally,
} from '../data/flagPresets.js';
import { evaluateAiExperience, recoverGeneralsAfterBattle } from '../data/arenaEngine.js';
import { deepClone } from '../utils/activityManager.js';
import { clearActiveMatchState } from '../utils/activeMatchStorage.js';
import {
  CITY_TIER_RULES,
  CONQUEST_CONSTANTS,
  CONQUEST_HUNT_BUFFS,
  CONQUEST_TACTICAL_ITEMS,
  GENERAL_GARRISON_BUFFS,
  REGION_LEGACY_MILESTONES,
  classifyCityTier,
  evaluateRegionLegacyBuffs,
} from '../data/conquestEngine.js';
import {
  autoBalanceTeams,
  autoBuildContiguousMatchup,
  buildPreBattleTerritoryReport,
  computeEmpireAttackableTargets,
  evaluateTargetFairness,
  getAllowedRegionsForSlot,
  resolveEmpireBundleClient,
  rollFairBorderMatchup,
  validateClientMatchup,
} from '../data/seasonMatchLogic.js';

const props = defineProps({
  activeRoom: { type: Object, default: null },
  campaignStage: { type: Object, default: null },
  resumeSession: { type: Object, default: null },
  navalPreset: { type: Object, default: null },
});
const emit = defineEmits(['open-lobby', 'enter-room-game']);
const campaign = useCampaignStore();
const army = useArmyStore();
const auth = useAuthStore();
const mp = useMultiplayerStore();
const strategy = useStrategyStore();
const campaignOutcome = ref(null);
const matchSummaryStats = ref(null);
const prevPersonalRecords = ref(null);
const currentUserRank = ref(null);
const battleKey = ref(0);
const resumeSnapshot = ref(null);
const STORAGE_KEY = 'tts_conquest_campaign_v2';
const FACTION_PALETTE = ['#d94d42', '#3a88d4', '#3aa86f', '#c99330', '#9d5bd2', '#29a8b8'];
const loading = ref(true);
const error = ref('');
const notice = ref('');
const showGuide = ref(false);
const showControlSetup = ref(false);
const showPersonalArchive = ref(false);
const showFlagStudio = ref(false);
const flagBusy = ref(false);
const lobbyInfoTab = ref('INTEL'); // INTEL | FORCES | HISTORY
const configPanelTab = ref('DEPLOY'); // DEPLOY | SETTINGS
const showFriendsCodeJoin = ref(false);
const spectatingLiveBattle = ref(null); // LiveBattle đang vào xem ở chế độ Khán Giả
const bootstrap = ref(null);

// Chơi Đấu Tự Do cùng bạn bè & Hệ thống Chiến Khu Mùa Giải 22 Vùng (Map #01, #02...)
const showFriendCoop = ref(false);
const freeFriends = ref([]);
const loadingFriends = ref(false);
const creatingFriendRoom = ref(false);
let unsubRoomStart = null;
let unsubWorldChallenge = null;

const worldBusy = ref(false);
const loadingWorldId = ref(null);
const mapRailFilter = ref('ACTIVE'); // 'ACTIVE' | 'RECENT' | 'ARCHIVE'
const worldJoinCode = ref('');
const showWorldInvitePanel = ref(false);
const activeWorldBattleMeta = ref(null); // { worldId, isAiDefense, defenderSeat }

function recentWorldsStorageKey() {
  return `tts_recent_worlds_v1_${auth.user?.id || 'guest'}`;
}
function hiddenWorldsStorageKey() {
  return `tts_hidden_worlds_v1_${auth.user?.id || 'guest'}`;
}
function loadRecentWorldHistory() {
  try {
    const raw = localStorage.getItem(recentWorldsStorageKey());
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
function loadHiddenWorldIds() {
  try {
    const raw = localStorage.getItem(hiddenWorldsStorageKey());
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
const recentWorldHistory = ref(loadRecentWorldHistory());
const hiddenWorldIds = ref(loadHiddenWorldIds());
const honorWorldModal = ref(null); // { world, empires, battles }
const loadingHonorWorld = ref(false);

function persistHiddenWorlds() {
  try { localStorage.setItem(hiddenWorldsStorageKey(), JSON.stringify(hiddenWorldIds.value)); } catch { /* ignore */ }
}

function hideWorldFromRail(worldId) {
  if (!worldId) return;
  if (!hiddenWorldIds.value.includes(worldId)) {
    hiddenWorldIds.value = [...hiddenWorldIds.value, worldId];
    persistHiddenWorlds();
  }
  recentWorldHistory.value = recentWorldHistory.value.filter((x) => x.id !== worldId);
  try { localStorage.setItem(recentWorldsStorageKey(), JSON.stringify(recentWorldHistory.value)); } catch { /* ignore */ }
}

function restoreHiddenWorld(worldId) {
  hiddenWorldIds.value = hiddenWorldIds.value.filter((id) => id !== worldId);
  persistHiddenWorlds();
}

function restoreAllHiddenWorlds() {
  hiddenWorldIds.value = [];
  persistHiddenWorlds();
  mapRailFilter.value = 'ACTIVE';
}

async function openHonorHallModal(w) {
  if (!w?.id) return;
  loadingHonorWorld.value = true;
  honorWorldModal.value = { world: w, empires: [], battles: [], loading: true };
  try {
    if (activeWorld.value?.id !== w.id) {
      await mp.loadWorld(w.id);
    }
    const worldObj = mp.activeWorld || w;
    const battles = Array.isArray(mp.season?.battles) ? mp.season.battles.slice(0, 6) : [];
    const empires = Array.isArray(mp.empires) ? mp.empires.slice(0, 5) : [];
    honorWorldModal.value = {
      world: worldObj,
      empires,
      battles,
      totalBattles: Array.isArray(mp.season?.battles) ? mp.season.battles.length : 0,
      loading: false,
    };
  } catch {
    honorWorldModal.value = { world: w, empires: [], battles: [], totalBattles: 0, loading: false };
  } finally {
    loadingHonorWorld.value = false;
  }
}

function trackViewedWorld(w) {
  if (!w?.id) return;
  const entry = {
    id: w.id,
    worldNumber: w.worldNumber,
    mode: w.mode,
    status: w.status,
    myRegionCode: w.myRegionCode || myWorldSeat.value?.regionCode || null,
    myRegionName: w.myRegionName || null,
    topEmpireCode: w.topEmpireCode || null,
    topEmpireName: w.topEmpireName || null,
    viewedAt: Date.now(),
  };
  const next = [entry, ...recentWorldHistory.value.filter((x) => x.id !== w.id)].slice(0, 10);
  recentWorldHistory.value = next;
  try { localStorage.setItem(recentWorldsStorageKey(), JSON.stringify(next)); } catch { /* ignore */ }
}

const allKnownWorldsById = computed(() => {
  const map = new Map();
  for (const w of worldOverview.value?.activeWorlds || []) map.set(w.id, w);
  for (const w of worldOverview.value?.unifiedWorlds || []) map.set(w.id, w);
  return map;
});

const hiddenWorldSet = computed(() => new Set(hiddenWorldIds.value));

const visibleActiveWorlds = computed(() => (worldOverview.value?.activeWorlds || []).filter((w) => !hiddenWorldSet.value.has(w.id)));
const visibleUnifiedWorlds = computed(() => (worldOverview.value?.unifiedWorlds || []).filter((w) => !hiddenWorldSet.value.has(w.id)));
const hiddenWorldsList = computed(() => {
  const out = [];
  for (const id of hiddenWorldIds.value) {
    const found = allKnownWorldsById.value.get(id);
    if (found) out.push(found);
  }
  return out;
});

const displayedWorldRail = computed(() => {
  if (mapRailFilter.value === 'HIDDEN') {
    return hiddenWorldsList.value;
  }
  if (mapRailFilter.value === 'ARCHIVE') {
    return visibleUnifiedWorlds.value;
  }
  if (mapRailFilter.value === 'RECENT') {
    return recentWorldHistory.value
      .filter((item) => !hiddenWorldSet.value.has(item.id))
      .map((item) => allKnownWorldsById.value.get(item.id) || item)
      .filter(Boolean);
  }
  return visibleActiveWorlds.value;
});

async function switchWorldOnDemand(w) {
  if (!w?.id || loadingWorldId.value === w.id || activeWorld.value?.id === w.id) return;
  loadingWorldId.value = w.id;
  try {
    await mp.loadWorld(w.id);
    trackViewedWorld(w);
    anchorSlotsToMyWorldSeat();
    if (w.mode === 'FRIENDS_PRIVATE') loadFreeFriends();
  } catch (err) {
    notice.value = err?.response?.data?.message || err?.message || 'Không thể nạp Chiến Khu này.';
  } finally {
    loadingWorldId.value = null;
  }
}

const outgoingChallengeSecLeft = ref(0);
const incomingChallengeSecLeft = ref(0);
let outgoingChallengeTimer = null;
let incomingChallengeTimer = null;

const activeWorld = computed(() => mp.activeWorld);
const worldOverview = computed(() => mp.worldOverview);
const myWorldSeat = computed(() => mp.myWorldSeat);

watch(() => activeWorld.value?.id, (id) => {
  if (id && activeWorld.value) trackViewedWorld(activeWorld.value);
}, { immediate: true });
const myWorldEmpire = computed(() => {
  const code = myWorldSeat.value?.regionCode;
  if (!code) return null;
  return (mp.empires || []).find((e) => e.empireCode === code) || null;
});
const canBattleInActiveWorld = computed(() => (
  Boolean(activeWorld.value && activeWorld.value.status === 'ACTIVE' && myWorldSeat.value?.status === 'ACTIVE')
));
const myWorldByMode = computed(() => {
  const list = worldOverview.value?.myActiveWorlds || [];
  return {
    PUBLIC_MATCH: list.find((w) => w.mode === 'PUBLIC_MATCH') || null,
    FRIENDS_PRIVATE: list.find((w) => w.mode === 'FRIENDS_PRIVATE') || null,
    SOLO_BOT: list.find((w) => w.mode === 'SOLO_BOT') || null,
  };
});
const myActiveWorldCount = computed(() => (worldOverview.value?.myActiveWorlds || []).length);
// Chế độ Đấu Luyện (100% Bot AI): tự do chọn phe, chọn vùng đánh, chọn số phe & độ khó.
// Chế độ Tranh Bá & Phòng Bạn Bè: KHÓA CỨNG PHE 1 vào đúng vùng đất ngẫu nhiên của bạn suốt mùa!
const isTrainingMode = computed(() => !activeWorld.value || activeWorld.value.mode === 'SOLO_BOT');
const isFactionLocked = computed(() => Boolean(
  activeWorld.value
  && activeWorld.value.mode !== 'SOLO_BOT'
  && myWorldSeat.value?.status === 'ACTIVE',
));
const myLockedEmpireCode = computed(() => {
  if (isFactionLocked.value && myWorldSeat.value?.regionCode) return myWorldSeat.value.regionCode;
  return activeRegionCodes.value[0] || '';
});

// Bảng tổng hợp thời gian thực của Chiến Khu đang mở: Top 1 đất đai, Khu vực bị loại, Vùng đất bị chiếm mới nhất
const worldTopEmpires = computed(() => {
  const list = Array.isArray(mp.empires) ? mp.empires : [];
  const seatsMap = mp.season?.worldSeats || {};
  return list.slice(0, 3).map((emp, idx) => {
    const lordName = emp.lordName || seatsMap[emp.empireCode]?.displayName || null;
    const conqueredNames = (emp.fullRegions || [])
      .filter((c) => c !== emp.empireCode)
      .map((c) => localizeRegion(c, regionsByCode.value[c]?.name || c));
    return {
      rank: idx + 1,
      empireCode: emp.empireCode,
      regionName: localizeRegion(emp.empireCode, emp.empireName),
      lordName,
      color: emp.color || '#f5d07a',
      weightedRegions: Math.round((Number(emp.weightedRegions || 0)) * 10) / 10,
      sharePct: emp.sharePct ?? Math.round(((Number(emp.weightedRegions || 0)) / 22) * 1000) / 10,
      conqueredNames,
    };
  });
});

const worldEliminatedRegions = computed(() => {
  const fromServer = activeWorld.value?.eliminatedRegions;
  if (Array.isArray(fromServer)) {
    return fromServer.map((el) => ({
      ...el,
      regionName: localizeRegion(el.regionCode, el.regionName),
      conqueredByName: el.conqueredByCode ? localizeRegion(el.conqueredByCode, el.conqueredByCode) : null,
    }));
  }
  const aliveSet = new Set((mp.empires || []).map((e) => e.empireCode));
  const seatsMap = mp.season?.worldSeats || {};
  const terrs = mp.season?.territories || {};
  if (!aliveSet.size) return [];
  return regionsList.value
    .filter((r) => !aliveSet.has(r.code))
    .map((r) => {
      const domCode = terrs[r.code]?.dominantEmpireCode || terrs[r.code]?.shares?.[0]?.empireCode || null;
      return {
        regionCode: r.code,
        regionName: localizeRegion(r.code, r.name),
        lordName: seatsMap[r.code]?.displayName || null,
        conqueredByCode: domCode,
        conqueredByName: domCode ? localizeRegion(domCode, domCode) : null,
        conqueredByLordName: domCode ? (seatsMap[domCode]?.displayName || null) : null,
      };
    });
});

function formatEventClock(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

const worldLiveEvents = computed(() => {
  const raw = activeWorld.value?.worldEvents?.length
    ? activeWorld.value.worldEvents
    : (Array.isArray(mp.season?.worldEvents) ? mp.season.worldEvents : []);
  if (raw.length) {
    return raw.slice(0, 12).map((ev) => {
      const regName = localizeRegion(ev.regionCode, ev.regionCode);
      const attName = ev.attackerEmpireCode ? localizeRegion(ev.attackerEmpireCode, ev.attackerEmpireCode) : '';
      const byName = ev.eliminatedByEmpireCode ? localizeRegion(ev.eliminatedByEmpireCode, ev.eliminatedByEmpireCode) : '';
      const timeStr = formatEventClock(ev.at);
      if (ev.type === 'UNIFIED') {
        return {
          id: ev.id || `${ev.type}-${ev.at}`,
          kind: 'unified',
          timeStr,
          text: `👑 ${ev.lordName ? `${ev.lordName} (${regName})` : regName} đã Thống Nhất Thiên Hạ 22/22 vùng!`,
        };
      }
      if (ev.type === 'ELIMINATED') {
        const victim = `${regName}${ev.lordName ? ` · ${ev.lordName}` : ''}`;
        const killer = byName ? ` bởi ${ev.eliminatedByLordName ? `${ev.eliminatedByLordName} (${byName})` : byName}` : '';
        return {
          id: ev.id || `${ev.type}-${ev.regionCode}-${ev.at}`,
          kind: 'eliminated',
          timeStr,
          text: `☠️ Khu vực ${victim} đã bị loại${killer}${ev.placement ? ` (Hạng #${ev.placement})` : ''}`,
        };
      }
      const actor = ev.attackerLordName ? `${ev.attackerLordName} (${attName})` : attName;
      if (ev.type === 'SPLIT') {
        return {
          id: ev.id || `${ev.type}-${ev.regionCode}-${ev.at}`,
          kind: 'split',
          timeStr,
          text: `⚔️ ${actor} chiếm ${ev.sharePct || 50}% vùng ${regName}`,
        };
      }
      return {
        id: ev.id || `${ev.type}-${ev.regionCode}-${ev.at}`,
        kind: 'conquest',
        timeStr,
        text: `🚩 ${actor} đã chiếm trọn vùng ${regName}`,
      };
    });
  }
  // Fallback cho các Chiến Khu cũ chưa có mảng worldEvents: đọc từ season.battles
  const battles = Array.isArray(mp.season?.battles) ? mp.season.battles : [];
  return battles.slice(0, 8).map((b, idx) => {
    const winCode = b.winnerEmpireCode || b.participants?.find((p) => p.won)?.empireCode;
    const winName = winCode ? localizeRegion(winCode, winCode) : 'Phe thắng';
    const loserNames = (b.participants || [])
      .filter((p) => !p.won && (p.regionCode || p.empireCode) !== winCode)
      .map((p) => localizeRegion(p.regionCode || p.empireCode, p.regionCode || p.empireCode));
    return {
      id: b.id || `b-${idx}`,
      kind: 'conquest',
      timeStr: formatEventClock(b.at),
      text: loserNames.length
        ? `🚩 ${winName} vừa giao tranh chiếm đất tại ${loserNames.join(', ')}`
        : `⚔️ ${winName} vừa giành chiến thắng biên giới`,
    };
  });
});

watch(() => mp.outgoingWorldChallenge, (ch) => {
  if (outgoingChallengeTimer) { clearInterval(outgoingChallengeTimer); outgoingChallengeTimer = null; }
  if (ch?.expiresAt) {
    const tick = () => {
      outgoingChallengeSecLeft.value = Math.max(0, Math.ceil((ch.expiresAt - Date.now()) / 1000));
    };
    tick();
    outgoingChallengeTimer = setInterval(tick, 300);
  } else {
    outgoingChallengeSecLeft.value = 0;
  }
});

watch(() => mp.incomingWorldChallenge, (ch) => {
  if (incomingChallengeTimer) { clearInterval(incomingChallengeTimer); incomingChallengeTimer = null; }
  if (ch?.expiresAt) {
    const tick = () => {
      incomingChallengeSecLeft.value = Math.max(0, Math.ceil((ch.expiresAt - Date.now()) / 1000));
    };
    tick();
    incomingChallengeTimer = setInterval(tick, 300);
  } else {
    incomingChallengeSecLeft.value = 0;
  }
});

const myCurrentFlag = computed(() => {
  const code = myWorldSeat.value?.regionCode || myLockedEmpireCode.value;
  return resolveEmpireFlag(mp.season?.worldFlags, code, auth.user?.id || code);
});

async function applyFlagChoice(flagObj) {
  if (!flagObj) return;
  savePersonalFlagLocally(flagObj);
  if (!activeWorld.value?.id || !myWorldSeat.value) {
    notice.value = `🚩 Đã lưu mẫu cờ "${flagObj.name || 'Cờ Riêng'}" — sẽ tự cắm khi bạn vào Chiến Khu!`;
    showFlagStudio.value = false;
    return;
  }
  flagBusy.value = true;
  try {
    await mp.saveWorldFlag(flagObj, activeWorld.value.id);
    notice.value = `🚩 Đã cắm cờ "${flagObj.name || 'Cờ Riêng'}" lên toàn bộ lãnh thổ của bạn!`;
    showFlagStudio.value = false;
  } catch (err) {
    notice.value = err?.response?.data?.message || err?.message || 'Không thể cập nhật cờ hiệu.';
  } finally {
    flagBusy.value = false;
  }
}

async function handleFlagFileUpload(e) {
  const file = e?.target?.files?.[0];
  if (!file) return;
  flagBusy.value = true;
  try {
    const compressed = await compressUploadedFlagImage(file);
    await applyFlagChoice(compressed);
  } catch (err) {
    notice.value = err?.message || 'Không thể xử lý ảnh cờ.';
  } finally {
    flagBusy.value = false;
    if (e?.target) e.target.value = '';
  }
}

// Lịch sử RIÊNG CỦA MAP HIỆN TẠI: ghi rõ AI THẮNG AI / AI THUA AI và ĐẤT ĐÓ NAY THUỘC VỀ AI!
const activeWorldBattles = computed(() => {
  const list = Array.isArray(mp.season?.battles) ? mp.season.battles : [];
  const seatsMap = mp.season?.worldSeats || {};
  const labelOfSide = (empCode, displayName, fallbackRegion) => {
    const reg = localizeRegion(empCode || fallbackRegion, fallbackRegion || empCode);
    const lord = seatsMap[empCode]?.displayName || (displayName && displayName !== reg ? displayName : null);
    return lord ? `${lord} (${reg})` : reg;
  };
  return list.slice(0, 30).map((b, idx) => {
    const parts = Array.isArray(b.participants) ? b.participants : [];
    const isDraw = b.outcome === 'DRAW';
    const winCode = b.winnerEmpireCode || parts.find((p) => p.won)?.empireCode;
    const winners = parts.filter((p) => p.won || (winCode && p.empireCode === winCode));
    const losers = parts.filter((p) => !winners.includes(p));

    let matchLine = '';
    if (isDraw) {
      const sides = parts.map((p) => labelOfSide(p.empireCode, p.displayName, p.regionCode));
      matchLine = `🤝 ${sides.join(' hòa hoãn với ')}`;
    } else if (winners.length && losers.length) {
      const wStr = winners.map((p) => labelOfSide(p.empireCode, p.displayName, p.regionCode)).join(' + ');
      const lStr = losers.map((p) => labelOfSide(p.empireCode, p.displayName, p.regionCode)).join(', ');
      matchLine = `🏆 ${wStr} đánh bại 💀 ${lStr}`;
    } else {
      const sides = parts.map((p) => labelOfSide(p.empireCode, p.displayName, p.regionCode));
      matchLine = `⚔️ ${sides.join(' vs ')} → 👑 ${localizeRegion(winCode, b.winnerName || 'Chiến thắng')}`;
    }

    const landOwnershipLines = (b.changes || []).map((ch) => {
      const rName = localizeRegion(ch.regionCode, ch.regionName);
      if (ch.isSplit && Array.isArray(ch.shares) && ch.shares.length > 1) {
        const splitDesc = ch.shares
          .map((s) => `${s.share}% ${labelOfSide(s.empireCode, null, s.empireName)}`)
          .join(' / ');
        return `Đất ${rName} chia quyền kiểm soát: ${splitDesc}`;
      }
      const ownerCode = ch.dominantEmpireCode || ch.shares?.[0]?.empireCode || winCode;
      return `Đất ${rName} nay thuộc về: ${labelOfSide(ownerCode, null, ownerCode)}`;
    });

    return {
      id: b.id || `wb-${idx}`,
      at: formatEventClock(b.at),
      matchLine,
      landOwnershipText: landOwnershipLines.join(' · '),
      modeTag: b.mode === 'WORLD_SIM' ? '🌍 Diễn biến phòng' : b.mode === 'WORLD_PVP' ? '🔥 PvP Trực Tiếp' : '⚔️ Công Thành',
    };
  });
});

// Vào xem trực tiếp 1 trận đang diễn ra trong Map #NN (chế độ Khán Giả AI vs AI — không làm thay đổi kết quả thật trên server!)
function spectateLiveWorldBattle(lb) {
  if (!lb?.attackerRegionCode || !lb?.defenderRegionCode) return;
  spectatingLiveBattle.value = lb;
  const savedBefore = {
    codes: [...selectedCodes.value],
    count: factionCount.value,
    mode: controlMode.value,
  };
  spectatingLiveBattle.value = { ...lb, _restore: savedBefore };
  const att = lb.attackerRegionCode;
  const def = lb.targetRegionCode || lb.defenderRegionCode;
  const rest = selectedCodes.value.filter((c) => c !== att && c !== def);
  selectedCodes.value = [att, def, ...rest].slice(0, 6);
  factionCount.value = 2;
  controlMode.value = 'AI_VS_AI';
  activeWorldBattleMeta.value = null;
  localSeasonRecorded = true; // Khán giả xem trận tuyệt đối KHÔNG gửi đè kết quả lên server!
  matchHistoryRecorded = true;
  resumeSnapshot.value = null;
  battleKey.value += 1;
  stage.value = 'BATTLE';
}

function handleExitBattleCanvas() {
  if (spectatingLiveBattle.value?._restore) {
    const r = spectatingLiveBattle.value._restore;
    selectedCodes.value = r.codes;
    factionCount.value = r.count;
    controlMode.value = r.mode;
    spectatingLiveBattle.value = null;
    stage.value = 'LOBBY';
    if (activeWorld.value?.id) mp.loadWorld(activeWorld.value.id).catch(() => {});
    return;
  }
  if (activeWorld.value?.id && !props.campaignStage) {
    mp.notifyWorldBattleEnd(activeWorld.value.id, activeRegionCodes.value, { finished: Boolean(localSeasonRecorded) });
  }
  if (props.campaignStage || props.activeRoom || props.resumeSession || props.navalPreset) {
    emit('open-lobby');
  } else {
    stage.value = 'LOBBY';
  }
}

watch(() => mp.worldNotice, (msg) => {
  if (msg) {
    notice.value = msg;
    mp.worldNotice = '';
  }
});

function anchorSlotsToMyWorldSeat() {
  const home = myWorldSeat.value?.regionCode;
  if (!home || !Object.keys(regionsByCode.value).length) return;
  const targets = computeEmpireAttackableTargets(mp.season, home, regionsByCode.value, regionRecords.value)?.targets || [];
  const next = [home];
  for (const tg of targets) {
    if (next.length >= 6) break;
    if (!next.includes(tg.regionCode)) next.push(tg.regionCode);
  }
  if (next.length < 2) {
    const auto = autoBuildContiguousMatchup(mp.season, home, 6, regionsByCode.value, regionRecords.value);
    for (const c of auto) {
      if (next.length >= 6) break;
      if (!next.includes(c)) next.push(c);
    }
  }
  const fallback = ['TU_LE', 'KINH_CHAU', 'DUONG_CHAU', 'KY_CHAU', 'ICH_CHAU', 'LUONG_CHAU'];
  for (const f of fallback) {
    if (next.length >= 6) break;
    if (!next.includes(f)) next.push(f);
  }
  selectedCodes.value = next.slice(0, 6);
  if (activeWorld.value?.mode !== 'SOLO_BOT') {
    factionCount.value = 2;
    controlMode.value = 'PVE_1P';
    activeSlot.value = 1;
  }
}

async function handleFillFriendsOpponents() {
  if (!activeWorld.value?.id || activeWorld.value.mode !== 'FRIENDS_PRIVATE') return;
  worldBusy.value = true;
  notice.value = '';
  try {
    const detail = await mp.fillFriendsWorldOpponents(activeWorld.value.id);
    await mp.fetchWorldsOverview().catch(() => {});
    anchorSlotsToMyWorldSeat();
    notice.value = `⚔️ Đã ghép đủ ${detail?.world?.activeHumanCount || 22}/22 Lãnh Chúa ngang trình vào Chiến Khu Bạn Bè #${String(detail?.world?.worldNumber || 1).padStart(2, '0')}!`;
  } catch (err) {
    notice.value = err?.response?.data?.message || err?.message || 'Không thể ghép bù đối thủ.';
  } finally {
    worldBusy.value = false;
  }
}

async function refreshWorldsHub(autoOpenActive = false) {
  try {
    const ov = await mp.fetchWorldsOverview();
    if (autoOpenActive) {
      if (mp.activeWorld?.id) {
        await mp.loadWorld(mp.activeWorld.id);
        anchorSlotsToMyWorldSeat();
      } else if (ov?.myActiveWorlds?.length) {
        await mp.loadWorld(ov.myActiveWorlds[0].id);
        anchorSlotsToMyWorldSeat();
      }
    }
  } catch { /* ignore */ }
}

async function handleAutoJoinPublicWorld() {
  worldBusy.value = true;
  notice.value = '';
  try {
    const detail = await mp.autoJoinWorld();
    const savedFlag = loadSavedPersonalFlag();
    if (savedFlag && detail?.world?.id) mp.saveWorldFlag(savedFlag, detail.world.id).catch(() => {});
    await mp.fetchWorldsOverview().catch(() => {});
    anchorSlotsToMyWorldSeat();
    const wNum = String(detail?.world?.worldNumber || 1).padStart(2, '0');
    const regName = regionsByCode.value[detail?.mySeat?.regionCode]?.name || detail?.mySeat?.regionCode || '';
    notice.value = `⚔️ Đã vào Chiến Khu #${wNum} (${detail?.world?.bracket?.name || 'Công khai'}) — Lãnh địa khởi binh: ${regName}!`;
  } catch (err) {
    notice.value = err?.response?.data?.message || err?.message || 'Không thể ghép Chiến Khu tự động.';
  } finally {
    worldBusy.value = false;
  }
}

async function handleCreateCustomWorld(mode) {
  const existing = myWorldByMode.value[mode];
  if (existing?.id) {
    worldBusy.value = true;
    try {
      await mp.loadWorld(existing.id);
      anchorSlotsToMyWorldSeat();
      if (mode === 'FRIENDS_PRIVATE') {
        showWorldInvitePanel.value = true;
        await loadFreeFriends();
      }
      notice.value = `🗺️ Đã mở lại ${mode === 'SOLO_BOT' ? 'Đấu Luyện' : 'Chiến Khu Bạn Bè'} #${String(existing.worldNumber).padStart(2, '0')} đang chơi (mỗi chế độ tối đa 1 phòng)!`;
    } finally {
      worldBusy.value = false;
    }
    return;
  }
  worldBusy.value = true;
  notice.value = '';
  try {
    const pref = mode === 'SOLO_BOT' ? (selectedCodes.value[0] || null) : null;
    const detail = await mp.createWorld({ mode, preferredRegion: pref });
    const savedFlag = loadSavedPersonalFlag();
    if (savedFlag && detail?.world?.id) mp.saveWorldFlag(savedFlag, detail.world.id).catch(() => {});
    await mp.fetchWorldsOverview().catch(() => {});
    anchorSlotsToMyWorldSeat();
    const wNum = String(detail?.world?.worldNumber || 1).padStart(2, '0');
    notice.value = mode === 'SOLO_BOT'
      ? `🎯 Đã mở Đấu Luyện #${wNum} (100% Bot AI · Tự do chọn phe & vùng đánh)!`
      : `🤝 Đã tạo Chiến Khu Bạn Bè #${wNum} (Random vùng: ${regionsByCode.value[detail?.mySeat?.regionCode]?.name || ''}) · Mã mời: ${detail?.world?.inviteCode}!`;
    if (mode === 'FRIENDS_PRIVATE') {
      showWorldInvitePanel.value = true;
      await loadFreeFriends();
    }
  } catch (err) {
    notice.value = err?.response?.data?.message || err?.message || 'Không thể tạo Chiến Khu mới.';
  } finally {
    worldBusy.value = false;
  }
}

async function handleSelectOrJoinWorld(worldIdOrCode) {
  const key = String(worldIdOrCode || '').trim();
  if (!key) return;
  worldBusy.value = true;
  notice.value = '';
  try {
    const detail = await mp.joinWorld(key);
    worldJoinCode.value = '';
    await mp.fetchWorldsOverview().catch(() => {});
    anchorSlotsToMyWorldSeat();
    const wNum = String(detail?.world?.worldNumber || 1).padStart(2, '0');
    notice.value = `🗺️ Đã mở Chiến Khu #${wNum} (${detail?.world?.name || ''})!`;
  } catch (err) {
    notice.value = err?.response?.data?.message || err?.message || 'Không thể vào Chiến Khu này.';
  } finally {
    worldBusy.value = false;
  }
}

async function handleLeaveActiveWorld() {
  if (!activeWorld.value?.id) return;
  if (!window.confirm(`Rời khỏi Chiến Khu #${String(activeWorld.value.worldNumber).padStart(2, '0')} để đăng ký Chiến Khu khác?`)) return;
  worldBusy.value = true;
  try {
    await mp.leaveWorld(activeWorld.value.id);
    await mp.fetchWorldsOverview().catch(() => {});
    mp.fetchSeason().catch(() => {});
    notice.value = 'Đã rời Chiến Khu. Bạn có thể ghép ngay vào một Chiến Khu # mới!';
  } catch (err) {
    notice.value = err?.response?.data?.message || 'Không thể rời Chiến Khu.';
  } finally {
    worldBusy.value = false;
  }
}

async function openWorldInviteFriends() {
  showWorldInvitePanel.value = !showWorldInvitePanel.value;
  if (showWorldInvitePanel.value) await loadFreeFriends();
}

function copyWorldInviteCode(code) {
  if (!code) return;
  try {
    navigator.clipboard?.writeText(code);
    notice.value = `📋 Đã sao chép mã mời Chiến Khu: ${code}`;
  } catch {
    notice.value = `Mã mời Chiến Khu: ${code}`;
  }
}

const factionCount = ref(2); // 2 đến 6 vùng giao chiến trên bản đồ thành trì thật!
const selectedCodes = ref(['TU_LE', 'KINH_CHAU', 'DUONG_CHAU', 'KY_CHAU', 'ICH_CHAU', 'LUONG_CHAU']);
const slotTeams = ref(['FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA']);
const activeSlot = ref(0);
const controlMode = ref('PVE_1P'); // PVP_2P | PVE_1P | AI_VS_AI
const battleTheaterMode = ref('LAND'); // LAND | NAVAL (Thủy Chiến đang khóa "Sẽ sớm mở")
const battleScopeMode = ref('TOTAL_WAR'); // TOTAL_WAR (Gộp nhiều vùng liên thông) | BORDER_1V1 (Thỏa hiệp 1v1 giáp ranh) | CUSTOM (Tự chọn số vùng giáp nhau)
const customScopeExtraCodes = ref([]); // Danh sách mã vùng bổ sung người chơi tích chọn khi ở chế độ CUSTOM
const BOT_DIFFICULTY_LEVELS = Object.freeze([
  {
    id: 'LOW',
    label: 'Low',
    viName: 'Dễ · Tập Chơi',
    icon: '🟢',
    color: '#34d399',
    desc: 'AI ra quân chậm, hồi lính -18%, ít dựng công sự — cực hợp để làm quen & luyện thao tác',
    botConfig: { decisionIntervalMs: 4100, itemChance: 0.14, buildChance: 0.03 },
    mods: { attackBonus: -0.10, defenseBonus: -0.08, regenPct: -0.18, marchSpeedPct: -0.06 },
    aiExp: 0,
  },
  {
    id: 'MEDIUM',
    label: 'Medium',
    viName: 'Trung Bình',
    icon: '🔵',
    color: '#38bdf8',
    desc: 'Cân bằng tiêu chuẩn 100% — nhịp trận chiến thực tế, vừa sức như người chơi thật',
    botConfig: { decisionIntervalMs: 2650, itemChance: 0.34, buildChance: 0.09 },
    mods: { attackBonus: 0, defenseBonus: 0, regenPct: 0, marchSpeedPct: 0 },
    aiExp: 2,
  },
  {
    id: 'HIGH',
    label: 'High',
    viName: 'Cao Thủ',
    icon: '🟠',
    color: '#fb923c',
    desc: 'AI phản xạ nhanh, biết dựng Tháp Cung & Pháo mai phục, +12% hồi lính & công thủ',
    botConfig: { decisionIntervalMs: 1750, itemChance: 0.54, buildChance: 0.16 },
    mods: { attackBonus: 0.10, defenseBonus: 0.08, regenPct: 0.12, marchSpeedPct: 0.05 },
    aiExp: 5,
  },
  {
    id: 'EXTRA_HIGH',
    label: 'Extra High',
    viName: 'Địa Ngục',
    icon: '🔴',
    color: '#f43f5e',
    desc: 'AI siêu gắt, dồn tổng lực & xây công sự liên tục, +24% hồi lính — chuẩn luyện trình Pro!',
    botConfig: { decisionIntervalMs: 1120, itemChance: 0.74, buildChance: 0.25 },
    mods: { attackBonus: 0.18, defenseBonus: 0.15, regenPct: 0.24, marchSpeedPct: 0.10 },
    aiExp: 9,
  },
]);
const botDifficulty = ref(
  (typeof window !== 'undefined' && BOT_DIFFICULTY_LEVELS.some((d) => d.id === window.localStorage?.getItem('tts_bot_difficulty')))
    ? window.localStorage.getItem('tts_bot_difficulty')
    : 'MEDIUM',
);
const activeBotDiffMeta = computed(() => BOT_DIFFICULTY_LEVELS.find((d) => d.id === botDifficulty.value) || BOT_DIFFICULTY_LEVELS[1]);
function setBotDifficulty(id) {
  if (!BOT_DIFFICULTY_LEVELS.some((d) => d.id === id)) return;
  botDifficulty.value = id;
  try { window.localStorage?.setItem('tts_bot_difficulty', id); } catch {}
}
const controlProfiles = ref(loadControlProfiles('PVE_1P'));
const stage = ref('LOBBY'); // LOBBY | BATTLE | RESULT
const canAdvanceSeason = computed(() => ['ADMIN', 'KING'].includes(auth.user?.systemRole));

function resolveSeasonEmpire(regionCode, options = {}) {
  return resolveEmpireBundleClient(mp.season, regionCode, regionsByCode.value, regionRecords.value, options);
}

const empireFrontierSuggestion = computed(() => {
  const firstCode = activeRegionCodes.value[0];
  if (!firstCode || !Object.keys(regionsByCode.value).length) return { empireCode: firstCode, empireName: '', controlledRegions: [], targets: [] };
  const raw = computeEmpireAttackableTargets(mp.season, firstCode, regionsByCode.value, regionRecords.value);
  const empireCounts = {};
  // `territories` là object { [regionCode]: terr } — KHÔNG phải mảng, nên phải duyệt bằng Object.entries.
  const terrObj = mp.season?.territories;
  const terrEntries = Array.isArray(terrObj) ? terrObj.map((t) => [t?.regionCode, t]) : Object.entries(terrObj || {});
  for (const [rCode, t] of terrEntries) {
    const owner = t?.dominantEmpireCode || t?.ownerEmpireCode || t?.shares?.[0]?.empireCode || t?.regionCode || rCode;
    empireCounts[owner] = (empireCounts[owner] || 0) + 1;
  }
  return {
    ...raw,
    targets: (raw.targets || []).map((tg) => {
      const defEmp = tg.defenderEmpireCode || tg.regionCode;
      return {
        ...tg,
        defenderRegionCount: empireCounts[defEmp] || 1,
      };
    }),
  };
});
const attackableRegionSet = computed(() => new Set(empireFrontierSuggestion.value.targets.map((t) => t.regionCode)));

// Liên Minh Thảo Phạt Bá Chủ: chỉ tính nhẹ khi thực sự có Bá Chủ (>= 4 vùng) giáp biên giới!
const hegemonAllianceSuggestion = computed(() => {
  const targets = empireFrontierSuggestion.value.targets || [];
  if (!targets.length) return null;
  const selfCode = activeRegionCodes.value[0];
  const myCount = Math.max(1, (empireFrontierSuggestion.value.controlledRegions || []).length);
  const candidates = targets
    .filter((tg) => (tg.defenderRegionCount || 1) >= 4 && (tg.defenderRegionCount || 1) >= myCount + 2)
    .sort((a, b) => (b.defenderRegionCount || 1) - (a.defenderRegionCount || 1));
  if (!candidates.length) return null;
  const top = candidates[0];
  const fairness = evaluateTargetFairness(mp.season, selfCode, top.regionCode, regionsByCode.value, regionRecords.value);
  const helpers = (fairness?.helpers || [])
    .filter((h) => h.regionCode && h.regionCode !== selfCode && h.regionCode !== top.regionCode)
    .slice(0, 2);
  return {
    hegemonEmpireCode: top.defenderEmpireCode || top.regionCode,
    hegemonEmpireName: localizeEmpireLabel(top.defenderEmpireName, top.defenderEmpireCode || top.regionCode),
    hegemonRegionCount: top.defenderRegionCount,
    targetRegionCode: top.regionCode,
    targetRegionName: localizeRegion(top.regionCode, top.regionName),
    helpers,
    helperNames: helpers.map((h) => localizeRegion(h.regionCode, h.regionName || regionsByCode.value[h.regionCode]?.name || h.regionCode)),
  };
});

const preBattleReport = computed(() => {
  if (!selectedParticipants.value?.length || !Object.keys(regionsByCode.value).length) return null;
  return buildPreBattleTerritoryReport(
    mp.season,
    selectedParticipants.value.map((p, idx) => ({
      regionCode: p.regionCode,
      displayName: p.regionName,
      teamId: slotTeams.value[idx] || 'FFA',
      color: p.color,
      isAi: p.isAi,
    })),
    regionsByCode.value,
    regionRecords.value
  );
});

// === QUY MÔ MẶT TRẬN CHIẾN DỊCH TỰ DO (TỔNG LỰC NHIỀU VÙNG · THỎA HIỆP 1v1 · TỰ CHỌN VÙNG GIÁP NHAU) ===
function areRegionsAdjacent(codeA, codeB) {
  if (!codeA || !codeB || codeA === codeB) return false;
  const nbs = regionsByCode.value[codeA]?.neighbors || [];
  return nbs.includes(codeB);
}

function isRegionSetContiguous(codes) {
  const unique = Array.from(new Set((codes || []).filter(Boolean)));
  if (unique.length <= 1) return true;
  const set = new Set(unique);
  const visited = new Set([unique[0]]);
  const queue = [unique[0]];
  while (queue.length) {
    const cur = queue.shift();
    for (const nb of regionsByCode.value[cur]?.neighbors || []) {
      if (set.has(nb) && !visited.has(nb)) {
        visited.add(nb);
        queue.push(nb);
      }
    }
  }
  return visited.size === set.size;
}

function pickContiguousFromAnchor(candidateCodes, anchorCode, maxCount = 6) {
  const pool = new Set((candidateCodes || []).filter(Boolean));
  if (!anchorCode || !pool.has(anchorCode)) return Array.from(pool).slice(0, maxCount);
  const out = [anchorCode];
  const visited = new Set([anchorCode]);
  const queue = [anchorCode];
  while (queue.length && out.length < maxCount) {
    const cur = queue.shift();
    for (const nb of regionsByCode.value[cur]?.neighbors || []) {
      if (pool.has(nb) && !visited.has(nb)) {
        visited.add(nb);
        out.push(nb);
        queue.push(nb);
        if (out.length >= maxCount) break;
      }
    }
  }
  return out;
}

function formatRegionWithOwner(regionCode, ownerName) {
  const rName = localizeRegion(regionCode, regionsByCode.value[regionCode]?.name || regionCode);
  const oName = String(ownerName || '').trim();
  if (!oName || oName.toLowerCase() === rName.toLowerCase()) return rName;
  return `${rName} (${oName})`;
}

const battleScopePlan = computed(() => {
  if (props.campaignStage || props.activeRoom || selectedParticipants.value.length < 2) return null;
  const p1 = selectedParticipants.value[0];
  const p2 = selectedParticipants.value[1];
  if (!p1 || !p2) return null;

  const liveSpec = spectatingLiveBattle.value;
  const emp1 = resolveSeasonEmpire(p1.regionCode, {
    forcedEmpireCode: liveSpec?.attackerEmpireCode || null,
  });
  const emp2 = resolveSeasonEmpire(p2.regionCode, {
    forcedEmpireCode: liveSpec?.defenderEmpireCode || null,
    excludeEmpireCode: emp1.empireCode,
  });
  const emp1Name = localizeEmpireLabel(emp1.empireName, emp1.empireCode);
  const emp2Name = localizeEmpireLabel(emp2.empireName, emp2.empireCode);

  const owned1 = Array.from(new Set([p1.regionCode, ...(emp1.extraRegionShares || []).map((s) => s.regionCode)].filter(Boolean)));
  const owned2 = Array.from(new Set([p2.regionCode, ...(emp2.extraRegionShares || []).map((s) => s.regionCode)].filter(Boolean)));

  // Tìm cặp vùng biên giới giáp nhau trực tiếp giữa Phe 1 và Phe 2 (ưu tiên mục tiêu p2.regionCode)
  let anchor2 = p2.regionCode;
  let anchor1 = owned1.find((c1) => areRegionsAdjacent(c1, anchor2)) || p1.regionCode;
  if (!areRegionsAdjacent(anchor1, anchor2)) {
    outer: for (const c1 of owned1) {
      for (const c2 of owned2) {
        if (areRegionsAdjacent(c1, c2)) {
          anchor1 = c1;
          anchor2 = c2;
          break outer;
        }
      }
    }
  }

  const maxPerSide = factionCount.value >= 4 ? 3 : 6;
  const totalSide1 = pickContiguousFromAnchor(owned1, anchor1, maxPerSide);
  const totalSide2 = pickContiguousFromAnchor(owned2, anchor2, maxPerSide);

  let chosenSide1 = totalSide1;
  let chosenSide2 = totalSide2;
  if (battleScopeMode.value === 'BORDER_1V1') {
    chosenSide1 = [anchor1];
    chosenSide2 = [anchor2];
  } else if (battleScopeMode.value === 'CUSTOM') {
    const pickedExtra = new Set(customScopeExtraCodes.value || []);
    const raw1 = [anchor1, ...owned1.filter((c) => c !== anchor1 && pickedExtra.has(c))];
    const raw2 = [anchor2, ...owned2.filter((c) => c !== anchor2 && pickedExtra.has(c))];
    chosenSide1 = pickContiguousFromAnchor(raw1, anchor1, maxPerSide);
    chosenSide2 = pickContiguousFromAnchor(raw2, anchor2, maxPerSide);
  }

  const chosenAll = Array.from(new Set([...chosenSide1, ...chosenSide2]));
  const canToggleCode = (side, code) => {
    const isAnchor = side === 1 ? code === anchor1 : code === anchor2;
    if (isAnchor) return { allowed: false, locked: true, reason: 'Vùng biên giới chính (bắt buộc)' };
    const isSelected = (side === 1 ? chosenSide1 : chosenSide2).includes(code);
    if (isSelected) {
      const next = (side === 1 ? chosenSide1 : chosenSide2).filter((c) => c !== code);
      const ok = isRegionSetContiguous(next);
      return { allowed: ok, locked: false, reason: ok ? 'Bấm để bỏ khỏi mặt trận' : 'Đang nối vùng phía sau, hãy bỏ vùng xa trước' };
    }
    const sidePool = side === 1 ? chosenSide1 : chosenSide2;
    if (sidePool.length >= maxPerSide) {
      return { allowed: false, locked: false, reason: `Tối đa ${maxPerSide} vùng/phe để giữ 60 FPS mượt` };
    }
    const touchesSide = sidePool.some((c) => areRegionsAdjacent(c, code));
    return { allowed: touchesSide, locked: false, reason: touchesSide ? 'Giáp ranh hợp lệ — bấm để gộp vào trận' : 'Chưa giáp khối vùng đang chọn' };
  };

  return {
    anchor1,
    anchor2,
    emp1Name,
    emp2Name,
    owned1,
    owned2,
    chosenSide1,
    chosenSide2,
    chosenAll,
    hasMultiRegion: owned1.length > 1 || owned2.length > 1,
    contiguousOk: isRegionSetContiguous(chosenAll),
    summaryLeft: chosenSide1.map((c) => formatRegionWithOwner(c, emp1Name)).join(', '),
    summaryRight: chosenSide2.map((c) => formatRegionWithOwner(c, emp2Name)).join(', '),
    side1Chips: owned1.map((code) => ({
      code,
      label: formatRegionWithOwner(code, emp1Name),
      selected: chosenSide1.includes(code),
      isAnchor: code === anchor1,
      ...canToggleCode(1, code),
    })),
    side2Chips: owned2.map((code) => ({
      code,
      label: formatRegionWithOwner(code, emp2Name),
      selected: chosenSide2.includes(code),
      isAnchor: code === anchor2,
      ...canToggleCode(2, code),
    })),
  };
});

function setBattleScopeMode(mode) {
  battleScopeMode.value = mode;
  if (mode === 'CUSTOM' && battleScopePlan.value) {
    const plan = battleScopePlan.value;
    if (!customScopeExtraCodes.value.length) {
      customScopeExtraCodes.value = [];
    } else {
      const validPool = new Set([...plan.owned1, ...plan.owned2]);
      customScopeExtraCodes.value = customScopeExtraCodes.value.filter((c) => validPool.has(c));
    }
  }
}

function toggleCustomScopeRegion(side, code) {
  const plan = battleScopePlan.value;
  if (!plan) return;
  const chips = side === 1 ? plan.side1Chips : plan.side2Chips;
  const chip = chips.find((c) => c.code === code);
  if (!chip || !chip.allowed) return;
  const next = new Set(customScopeExtraCodes.value);
  if (chip.selected) next.delete(code);
  else next.add(code);
  customScopeExtraCodes.value = Array.from(next);
}

function pickAutoSurroundingOpponents(baseCode, totalSlots = Number(factionCount.value) || 2) {
  const contiguous = autoBuildContiguousMatchup(mp.season, baseCode, 6, regionsByCode.value, regionRecords.value);
  const picked = contiguous.length >= 2 ? contiguous : [baseCode];
  return {
    codes: picked,
    suggestedNames: picked.slice(1, totalSlots).map((c) => regionsByCode.value[c]?.name || c),
  };
}

function allowedRegionsForSlot(slotIdx) {
  // Đấu Luyện (100% Bot AI): tự do chọn bất kỳ vùng nào.
  // Tranh Bá & Phòng Bạn Bè: CHỈ được chọn vùng giáp biên giới với lãnh thổ gốc hoặc vùng đất bạn đã chiếm được!
  return getAllowedRegionsForSlot(mp.season, selectedCodes.value.slice(0, factionCount.value), slotIdx, regionsByCode.value, regionRecords.value, { allowAnyStart: isTrainingMode.value });
}

watch(factionCount, (nextCnt) => {
  const n = Number(nextCnt) || 2;
  if (!Object.keys(regionsByCode.value).length) return;
  const cur = selectedCodes.value.slice(0, n);
  const check = validateClientMatchup(mp.season, cur, regionsByCode.value, regionRecords.value, { allowAnyStart: isTrainingMode.value });
  if (!check.ok || cur.length < n) {
    const auto = pickAutoSurroundingOpponents(selectedCodes.value[0] || 'TU_LE', n);
    selectedCodes.value = auto.codes;
    if (n >= 3) applyAutoBalancedTeams(n >= 5 ? 3 : 2);
    else slotTeams.value = ['FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA'];
  }
});

async function handleAdvanceSeason() {
  const nextNum = (mp.season?.seasonNumber || 1) + 1;
  if (!window.confirm(t('cv.confirmNextSeason', { cur: mp.season?.seasonNumber || 1, next: nextNum }))) return;
  try {
    await mp.advanceSeason();
    notice.value = t('cv.nextSeasonOk', { next: nextNum });
  } catch { /* ignore */ }
}

function updateControlProfiles(next) {
  controlProfiles.value = next;
  saveControlProfiles(next);
}

function setQuickPreset(fid, presetId) {
  const next = {
    F1: { ...controlProfiles.value.F1, bindings: { ...(controlProfiles.value.F1?.bindings || {}) } },
    F2: { ...controlProfiles.value.F2, bindings: { ...(controlProfiles.value.F2?.bindings || {}) } },
  };
  next[fid] = applyPresetToProfile(presetId);
  updateControlProfiles(next);
}

const regionRecords = ref({}); // map[regionCode] => { code, name, short, color, ownerCode, militaryScore, wins, losses, citiesCaptured, carryoverReserve, aiExp, generals }
const lastResult = ref(null);
const matchHistory = ref([]);
let localSeasonRecorded = false;
let matchHistoryRecorded = false;

function reportLocalSeasonOnce(result) {
  if (localSeasonRecorded || !result?.factions) return;
  localSeasonRecorded = true;
  const worldMeta = props.activeRoom?.worldMeta || mp.lastMatched?.worldMeta || activeWorldBattleMeta.value || null;
  const targetWorldId = worldMeta?.worldId || activeWorld.value?.id || null;
  const isAiDefense = worldMeta?.isAiDefense !== undefined ? Boolean(worldMeta.isAiDefense) : !props.activeRoom;

  const payload = {
    gameType: 'CONQUEST',
    mode: props.activeRoom ? 'WORLD_PVP' : 'LOCAL',
    isAiDefense,
    outcome: result.outcome || 'FULL_CONQUEST',
    winnerEmpireCode: result.winnerEmpireCode || result.winnerRegionCode || null,
    regionCityBreakdown: result.regionCityBreakdown || undefined,
    regionCityOwners: result.regionCityOwners || undefined,
    participants: result.factions.map((f) => ({
      regionCode: f.regionCode,
      empireCode: f.empireCode || resolveSeasonEmpire(f.regionCode).empireCode,
      displayName: String(f.name || f.regionName || '').slice(0, 110),
      teamId: f.teamId || 'FFA',
      isAi: Boolean(f.isAi),
      won: Boolean(f.won),
      surrendered: Boolean(f.surrendered),
      citiesHeld: Number(f.citiesHeld || f.territories || 0),
      troopsKilled: Number(f.troopsKilled ?? f.enemyTroopsDefeated ?? 0),
      citiesCaptured: Number(f.citiesCaptured || 0),
    })),
  };

  if (targetWorldId) {
    // Trong trận PvP trực tiếp giữa 2 người chơi -> chỉ Host báo kết quả để tránh gửi trùng 2 lần!
    if (props.activeRoom && battleOnlineCtx.value && !battleOnlineCtx.value.isHost) {
      setTimeout(() => {
        mp.loadWorld(targetWorldId).catch(() => {});
        mp.fetchWorldsOverview().catch(() => {});
      }, 900);
      return;
    }
    mp.reportWorldBattle(targetWorldId, payload)
      .then((res) => {
        mp.fetchWorldsOverview().catch(() => {});
        if (res?.unifiedNow && res?.championInfo) {
          notice.value = `👑 CHÚC MỪNG! ${res.championInfo.displayName} đã Thống Nhất 22/22 vùng tại Map #${String(res.championInfo.worldNumber).padStart(2, '0')}! Ngọc Tỷ đã khắc vào Trang Cá Nhân!`;
        }
      })
      .catch(() => {});
    return;
  }

  mp.reportSeasonBattle(payload).then(() => mp.fetchSeason()).catch(() => {});
}

const allMapPolys = [...outerTerritories, ...provinceMap];

const regionsList = computed(() => bootstrap.value?.regions || []);
const regionsByCode = computed(() => Object.fromEntries(regionsList.value.map((r) => [r.code, r])));

const activeRegionCodes = computed(() => selectedCodes.value.slice(0, Number(factionCount.value) || 2));

const selectedParticipants = computed(() => activeRegionCodes.value.map((code, idx) => {
  const dbReg = regionsByCode.value[code];
  const rec = regionRecords.value[code];
  const color = FACTION_PALETTE[idx % FACTION_PALETTE.length];
  const rawCities = (dbReg?.cities || []).slice(0, 6);
  const citiesPreview = rawCities.map((c, ci) => ({
    ...c,
    tierInfo: classifyCityTier(c, ci),
  }));
  const legacy = evaluateRegionLegacyBuffs(rec?.militaryScore || 0);
  const nextMilestone = REGION_LEGACY_MILESTONES.find((m) => m.minScore > legacy.score) || null;
  return {
    slotIdx: idx,
    id: `F${idx + 1}`,
    regionCode: code,
    regionName: dbReg?.name || code,
    short: dbReg?.short || code,
    color,
    record: rec,
    citiesPreview,
    legacy,
    nextMilestone,
    isAi: controlMode.value === 'AI_VS_AI' ? true : controlMode.value === 'PVE_1P' ? idx > 0 : idx >= 2,
    roleTag: controlMode.value === 'PVP_2P'
      ? (idx === 0 ? t('cv.p1') : idx === 1 ? t('cv.p2') : `AI · ${evaluateAiExperience(rec?.aiExp || 0).rank}`)
      : controlMode.value === 'PVE_1P'
        ? (idx === 0 ? t('cv.p1') : `AI · ${evaluateAiExperience(rec?.aiExp || 0).rank}`)
        : `AI · ${evaluateAiExperience(rec?.aiExp || 0).rank}`,
  };
}));

const battleConfig = computed(() => {
  const effectiveCampaignStage = props.campaignStage || props.resumeSession?.campaignStage || null;
  if (effectiveCampaignStage && bootstrap.value) {
    const cs = effectiveCampaignStage;
    const bot = cs.botConfig || {};
    const theater = resolveCampaignStageTheater(cs);
    const playerCode = theater.playerCode;
    const enemyCode = theater.enemyCode;
    const playerRec = regionRecords.value[playerCode] || {};
    const enemyRec = regionRecords.value[enemyCode] || {};
    const baseBonus = computeCampaignPlayerBonuses(campaign.upgrades);
    const docMods = strategy.getActiveDoctrine()?.mods || {};
    const pBonus = {
      ...baseBonus,
      attackPct: (baseBonus.attackPct || 0) + (docMods.atkPct || 0),
      defensePct: (baseBonus.defensePct || 0) + (docMods.defPct || 0),
      regenPct: (baseBonus.regenPct || 0) + (docMods.regenPct || 0),
    };
    const allowedBotRoles = Array.isArray(bot.generals) && bot.generals.length ? bot.generals : ['CHU_CONG'];
    const botGenerals = buildFreshBotGeneralsFromRoster(allowedBotRoles, cs.id, bot.generalLevel || 1);
    const playerUnitSkills = Object.fromEntries((army.units || []).map((u) => [u.unitId, u.skills || []]));
    const ownedMap = Object.fromEntries((army.ownedHeroes || []).map((h) => [h.heroId, h]));
    // Xuất trận toàn bộ chức vụ CHÍNH THỨC + TẠM QUYỀN/TẬP SỰ còn sống (Tướng Tập Sự không bao giờ chết vĩnh viễn!)
    const unlockedArmyGens = (army.generals || []).filter((g) => g.isUnlocked || g.isProvisional);
    const livingArmyGens = unlockedArmyGens.filter((ag) => {
      const h = getHeroById(ag.heroId, ag.role, Boolean(ag.isProvisional));
      return h.isApprentice || !ownedMap[h.id]?.isFallen;
    });
    const heroTalentTotals = { attackPct: 0, defensePct: 0, regenPct: 0, marchSpeedPct: 0, grainBonus: 0 };
    const playerGenerals = unlockedArmyGens.length
      ? livingArmyGens.map((ag) => {
          const hero = getHeroById(ag.heroId, ag.role, Boolean(ag.isProvisional));
          const hb = computeHeroPowerBonuses(hero.id, ownedMap[hero.id] || null);
          heroTalentTotals.attackPct += hb.talentMods.attackPct;
          heroTalentTotals.defensePct += hb.talentMods.defensePct;
          heroTalentTotals.regenPct += hb.talentMods.regenPct;
          heroTalentTotals.marchSpeedPct += hb.talentMods.marchSpeedPct;
          heroTalentTotals.grainBonus += hb.talentMods.grainBonus;
          const mult = 1 + hb.statPct;
          const baseAtk = ag.isProvisional && hero.isApprentice ? 62 : Number(ag.stats?.attack || 65);
          const baseDef = ag.isProvisional && hero.isApprentice ? 62 : Number(ag.stats?.defense || 65);
          const baseSpd = ag.isProvisional && hero.isApprentice ? 64 : Number(ag.stats?.speed || 65);
          const baseLead = ag.isProvisional && hero.isApprentice ? 66 : Number(ag.stats?.leadership || 70);
          return {
            role: ag.role,
            heroId: hero.id,
            archetype: hero.archetype,
            isApprentice: Boolean(hero.isApprentice),
            name: hero.isApprentice ? hero.name : resolveHeroDisplayName(ag.customName, hero),
            portrait: hero.portrait,
            rarity: hero.rarity,
            stars: hb.stars,
            weaponLv: Number(ownedMap[hero.id]?.weaponLv || 1),
            armorLv: Number(ownedMap[hero.id]?.armorLv || 1),
            relicLv: Number(ownedMap[hero.id]?.relicLv || 1),
            status: 'SAN_SANG',
            lives: 2,
            dead: false,
            level: ag.isProvisional ? 1 : Number(ag.level || campaign.upgrades?.generals?.[ag.role] || 1),
            attack: Math.round(baseAtk * mult) + hb.gearBonus.attack,
            defense: Math.round(baseDef * mult) + hb.gearBonus.defense,
            speed: Math.round(baseSpd * mult) + hb.gearBonus.speed,
            leadership: Math.round(baseLead * mult) + hb.gearBonus.leadership,
            skills: ag.isProvisional ? [] : (Array.isArray(ag.skills) ? [...ag.skills] : []),
            stationedCode: null,
          };
        })
      : [buildFreshBotGeneralsFromRoster(['CHU_CONG'], 'player_default', 1)[0]];
    const playerSynergy = evaluateLineupSynergy(playerGenerals);
    heroTalentTotals.attackPct += playerSynergy.mods.attackPct;
    heroTalentTotals.defensePct += playerSynergy.mods.defensePct;
    heroTalentTotals.regenPct += playerSynergy.mods.regenPct;
    heroTalentTotals.marchSpeedPct += playerSynergy.mods.marchSpeedPct;
    heroTalentTotals.grainBonus += playerSynergy.mods.grainBonus;

    return {
      controlMode: 'PVE_1P',
      observerMode: false,
      campaignStageId: cs.id,
      battlefieldRegionId: theater.battlefieldRegionId,
      regions: bootstrap.value.regions,
      factions: [
        {
          id: 'F1',
          teamId: 'FFA',
          regionCode: playerCode,
          empireCode: playerCode,
          extraRegionShares: [],
          regionName: t('cv.nanmanArmy'),
          baseName: t('cv.nanmanArmy'),
          name: `${auth.user?.displayName || t('cv.governor')} (P1)`,
          color: '#3aa86f',
          isAi: false,
          militaryScore: Number(playerRec.militaryScore || 0),
          carryoverReserve: Number(pBonus.bonusReserve || 0),
          campaignBonusReserve: Number(pBonus.bonusReserve || 0),
          startingGrain: 1200 + Math.min(1400, heroTalentTotals.grainBonus),
          lineupGrainUpkeepMult: playerSynergy.mods.grainUpkeepMult || 1,
          campaignMods: {
            attackBonus: pBonus.attackPct + Math.min(0.4, heroTalentTotals.attackPct),
            defenseBonus: pBonus.defensePct + Math.min(0.4, heroTalentTotals.defensePct),
            regenPct: pBonus.regenPct + Math.min(0.4, heroTalentTotals.regenPct),
            marchSpeedPct: pBonus.generalBuffPct * 0.25 + Math.min(0.3, heroTalentTotals.marchSpeedPct),
          },
          aiExp: 0,
          unitSkills: playerUnitSkills,
          generals: playerGenerals,
        },
        {
          id: 'F2',
          teamId: 'FFA',
          regionCode: enemyCode,
          empireCode: enemyCode,
          extraRegionShares: [],
          regionName: cs.name,
          baseName: cs.name,
          name: `${cs.name} (${cs.isBoss ? 'BOSS' : 'AI'})`,
          color: '#d94d42',
          isAi: true,
          militaryScore: 0,
          carryoverReserve: Number(bot.startingReserve || 0),
          startingTroopsOverride: Number(bot.startingTroops || 0),
          startingGrain: Number(bot.startingGrain || 1200),
          botConfig: deepClone(bot),
          campaignMods: {
            attackBonus: Number(bot.attackMult ?? 1) - 1,
            defenseBonus: Number(bot.defenseMult ?? 1) - 1,
            regenPct: Number(bot.regenMult ?? 1) - 1,
            marchSpeedPct: 0,
          },
          aiExp: Number(bot.aiExp ?? 0),
          generals: botGenerals,
        },
      ],
    };
  }
  if (!bootstrap.value || selectedParticipants.value.length < 2) return null;
  const effectiveRoom = props.activeRoom || props.resumeSession?.room || null;
  const matchedRoom = effectiveRoom && mp.lastMatched?.roomId === effectiveRoom.id
    ? mp.lastMatched
    : (props.resumeSession?.matched || null);
  const roomRoster = matchedRoom?.participants?.length
    ? matchedRoom.participants
    : (effectiveRoom?.players || []);

  const diffMeta = activeBotDiffMeta.value;
  // Khi đối thủ trong Tranh Bá / Bạn Bè không Online hoặc bỏ qua Chiến Thư 25s -> Bot Thủ Thành hộ (yếu hơn ~mức Dễ để khuyến khích online tự thủ!)
  const isOfflineGarrisonDefense = Boolean(
    !effectiveRoom
    && activeWorld.value?.id
    && activeWorld.value.mode !== 'SOLO_BOT'
    && activeWorldBattleMeta.value?.isAiDefense,
  );
  const effectiveAiMeta = isOfflineGarrisonDefense ? BOT_DIFFICULTY_LEVELS[0] : diffMeta;
  const worldSeatsMap = mp.season?.worldSeats || {};
  const isDisguisedWorld = activeWorld.value?.mode === 'PUBLIC_MATCH';

  const scopePlan = !effectiveRoom ? battleScopePlan.value : null;
  const liveSpecForFactions = spectatingLiveBattle.value;
  let firstResolvedEmpireCode = null;
  const factions = selectedParticipants.value.map((p, idx) => {
    const forcedEmp = idx === 0
      ? (liveSpecForFactions?.attackerEmpireCode || null)
      : idx === 1
        ? (liveSpecForFactions?.defenderEmpireCode || null)
        : null;
    const emp = resolveSeasonEmpire(p.regionCode, {
      forcedEmpireCode: forcedEmp,
      excludeEmpireCode: idx === 1 ? firstResolvedEmpireCode : null,
    });
    if (idx === 0) firstResolvedEmpireCode = emp.empireCode;
    const cleanEmpireName = localizeEmpireLabel(emp.empireName, emp.empireCode);

    // Áp dụng Quy Mô Mặt Trận (Tổng Lực / Thỏa Hiệp 1v1 / Tự Chọn Vùng Giáp Nhau) cho Phe 1 & Phe 2
    let effectivePrimaryCode = p.regionCode;
    let effectiveExtraShares = emp.extraRegionShares;
    if (scopePlan && (idx === 0 || idx === 1)) {
      const chosenList = idx === 0 ? scopePlan.chosenSide1 : scopePlan.chosenSide2;
      if (chosenList?.length) {
        effectivePrimaryCode = chosenList[0];
        const shareByCode = new Map((emp.extraRegionShares || []).map((s) => [s.regionCode, s]));
        effectiveExtraShares = chosenList.slice(1).map((rCode) => {
          const existing = shareByCode.get(rCode);
          if (existing) return existing;
          return { regionCode: rCode, share: 100, ownedCityCodes: [] };
        });
      }
    }

    const effReg = regionsByCode.value[effectivePrimaryCode] || {};
    const effShort = effReg.short || p.short;
    const effRegName = localizeRegion(effectivePrimaryCode, effReg.name || p.regionName);
    const labelBase = emp.empireCode !== effectivePrimaryCode ? `${effRegName} (${cleanEmpireName})` : effRegName;
    const rp = roomRoster[idx] || null;
    const isRoomHuman = Boolean(effectiveRoom && rp && !rp.isBot);
    const isSlotAi = effectiveRoom ? !isRoomHuman : p.isAi;
    const seatLord = worldSeatsMap[emp.empireCode] || worldSeatsMap[effectivePrimaryCode] || null;
    const displayName = isRoomHuman
      ? `${rp.displayName || labelBase} (${effShort})`
      : isDisguisedWorld && seatLord?.displayName && isSlotAi
        ? `${seatLord.displayName} (${effShort})`
        : controlMode.value === 'PVP_2P' && !effectiveRoom
          ? (idx === 0 ? `${labelBase} (P1)` : idx === 1 ? `${labelBase} (P2)` : `${labelBase} (${effectiveAiMeta.label})`)
          : controlMode.value === 'PVE_1P' && !effectiveRoom
            ? (idx === 0 ? `${auth.user?.displayName || labelBase} (${effShort})` : `${labelBase} (${isOfflineGarrisonDefense ? 'AI Thủ Thành' : effectiveAiMeta.label})`)
            : `${labelBase} (${effectiveAiMeta.label})`;
    const unlockedMyGens = (army.generals || []).filter((g) => g.isUnlocked || g.isProvisional);
    const ownedMap = Object.fromEntries((army.ownedHeroes || []).map((h) => [h.heroId, h]));
    const livingMyGens = unlockedMyGens.filter((ag) => {
      const h = getHeroById(ag.heroId, ag.role, Boolean(ag.isProvisional));
      return h.isApprentice || !ownedMap[h.id]?.isFallen;
    });
    const myTalentTotals = { attackPct: 0, defensePct: 0, regenPct: 0, marchSpeedPct: 0, grainBonus: 0 };
    const myAppointedGenerals = unlockedMyGens.length
      ? livingMyGens.map((ag) => {
          const hero = getHeroById(ag.heroId, ag.role, Boolean(ag.isProvisional));
          const hb = computeHeroPowerBonuses(hero.id, ownedMap[hero.id] || null);
          myTalentTotals.attackPct += hb.talentMods.attackPct;
          myTalentTotals.defensePct += hb.talentMods.defensePct;
          myTalentTotals.regenPct += hb.talentMods.regenPct;
          myTalentTotals.marchSpeedPct += hb.talentMods.marchSpeedPct;
          myTalentTotals.grainBonus += hb.talentMods.grainBonus;
          const mult = 1 + hb.statPct;
          const baseAtk = ag.isProvisional && hero.isApprentice ? 62 : Number(ag.stats?.attack || 65);
          const baseDef = ag.isProvisional && hero.isApprentice ? 62 : Number(ag.stats?.defense || 65);
          const baseSpd = ag.isProvisional && hero.isApprentice ? 64 : Number(ag.stats?.speed || 65);
          const baseLead = ag.isProvisional && hero.isApprentice ? 66 : Number(ag.stats?.leadership || 70);
          return {
            role: ag.role,
            heroId: hero.id,
            archetype: hero.archetype,
            isApprentice: Boolean(hero.isApprentice),
            name: hero.isApprentice ? hero.name : resolveHeroDisplayName(ag.customName, hero),
            portrait: hero.portrait,
            rarity: hero.rarity,
            stars: hb.stars,
            weaponLv: Number(ownedMap[hero.id]?.weaponLv || 1),
            armorLv: Number(ownedMap[hero.id]?.armorLv || 1),
            relicLv: Number(ownedMap[hero.id]?.relicLv || 1),
            status: 'SAN_SANG',
            lives: 2,
            dead: false,
            level: ag.isProvisional ? 1 : Number(ag.level || 1),
            attack: Math.round(baseAtk * mult) + hb.gearBonus.attack,
            defense: Math.round(baseDef * mult) + hb.gearBonus.defense,
            speed: Math.round(baseSpd * mult) + hb.gearBonus.speed,
            leadership: Math.round(baseLead * mult) + hb.gearBonus.leadership,
            skills: ag.isProvisional ? [] : (Array.isArray(ag.skills) ? [...ag.skills] : []),
            stationedCode: null,
          };
        })
      : [buildFreshBotGeneralsFromRoster(['CHU_CONG'], 'player_default', 1)[0]];
    const mySynergy = evaluateLineupSynergy(myAppointedGenerals);
    myTalentTotals.attackPct += mySynergy.mods.attackPct;
    myTalentTotals.defensePct += mySynergy.mods.defensePct;
    myTalentTotals.regenPct += mySynergy.mods.regenPct;
    myTalentTotals.marchSpeedPct += mySynergy.mods.marchSpeedPct;
    myTalentTotals.grainBonus += mySynergy.mods.grainBonus;
    const botRosterRoles = unlockedMyGens.length
      ? unlockedMyGens.map((ag) => ag.role)
      : ['CHU_CONG'];
    const factionGenerals = !isSlotAi
      ? myAppointedGenerals
      : buildFreshBotGeneralsFromRoster(botRosterRoles, `${effectivePrimaryCode}_${idx}`, Math.max(1, Math.round(myAppointedGenerals.reduce((s, g) => s + g.level, 0) / Math.max(1, myAppointedGenerals.length))));
    return {
      id: p.id,
      teamId: slotTeams.value[idx] || rp?.teamId || 'FFA',
      regionCode: effectivePrimaryCode,
      empireCode: emp.empireCode,
      empireName: cleanEmpireName,
      extraRegionShares: effectiveExtraShares,
      regionName: effRegName,
      baseName: cleanEmpireName,
      name: displayName,
      color: p.color,
      isAi: isSlotAi,
      militaryScore: Number(p.record?.militaryScore || 0),
      carryoverReserve: Number(p.record?.carryoverReserve || 0),
      ...(isSlotAi ? {
        botConfig: { ...effectiveAiMeta.botConfig },
        campaignMods: { ...effectiveAiMeta.mods },
        aiExp: isOfflineGarrisonDefense ? 0 : Math.max(Number(p.record?.aiExp || 0), effectiveAiMeta.aiExp),
      } : {
        startingGrain: 1200 + Math.min(1200, myTalentTotals.grainBonus),
        lineupGrainUpkeepMult: mySynergy.mods.grainUpkeepMult || 1,
        campaignMods: {
          attackBonus: Math.min(0.34, myTalentTotals.attackPct),
          defenseBonus: Math.min(0.34, myTalentTotals.defensePct),
          regenPct: Math.min(0.34, myTalentTotals.regenPct),
          marchSpeedPct: Math.min(0.26, myTalentTotals.marchSpeedPct),
        },
        aiExp: Number(p.record?.aiExp || 0),
      }),
      generals: factionGenerals,
    };
  });
  const battlefieldRegionId = matchedRoom?.regionId || effectiveRoom?.regionId || selectedCodes.value[0] || 'TU_LE';
  const liveSpectate = spectatingLiveBattle.value;
  return {
    controlMode: effectiveRoom ? 'PVE_1P' : controlMode.value,
    observerMode: !effectiveRoom && controlMode.value === 'AI_VS_AI',
    navalMode: battleTheaterMode.value === 'NAVAL',
    battlefieldRegionId,
    regions: bootstrap.value.regions,
    factions,
    worldId: activeWorldBattleMeta.value?.worldId || activeWorld.value?.id || null,
    spectateLiveBattle: liveSpectate ? {
      worldId: liveSpectate.worldId,
      battleId: liveSpectate.id,
      kind: liveSpectate.kind,
      startedAt: liveSpectate.startedAt,
      elapsedSec: Math.max(0, Math.floor((Date.now() - (liveSpectate.startedAt || Date.now())) / 1000)),
      attackerMomentum: liveSpectate.attackerMomentum ?? 50,
    } : null,
  };
});

function buildFreshRecords(dbRegions) {
  const out = {};
  for (const r of dbRegions) {
    const poly = allMapPolys.find((p) => p.code === r.code);
    out[r.code] = {
      code: r.code,
      name: r.name,
      short: r.short,
      color: poly?.color || '#b8863e',
      ownerCode: r.code,
      militaryScore: 0,
      wins: 0,
      losses: 0,
      citiesCaptured: 0,
      carryoverReserve: 0,
      aiExp: 0,
      generals: (r.generals || []).map((g) => ({ ...g, stationedCode: null })),
    };
  }
  return out;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      regionRecords: regionRecords.value,
      history: matchHistory.value.slice(0, 30),
    }));
  } catch { /* ignore */ }
}

async function loadBootstrap(forceReset = false) {
  loading.value = true;
  error.value = '';
  try {
    const { data } = await api.get('/arena/bootstrap');
    localizeBootstrap(data);
    bootstrap.value = data;
    const fresh = buildFreshRecords(data.regions);
    if (!forceReset) {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        if (saved?.regionRecords && Object.keys(saved.regionRecords).length >= 15) {
          for (const [code, rec] of Object.entries(fresh)) {
            if (saved.regionRecords[code]) {
              fresh[code] = { ...rec, ...saved.regionRecords[code], name: rec.name, short: rec.short };
            }
          }
          regionRecords.value = localizeRegionRecords(fresh);
          matchHistory.value = saved.history || [];
          loading.value = false;
          return;
        }
      } catch { /* ignore */ }
    }
    regionRecords.value = localizeRegionRecords(fresh);
    matchHistory.value = [];
    saveState();
    if (forceReset) notice.value = t('cv.resetDone');
  } catch (err) {
    error.value = err?.response?.data?.message || t('cv.loadErr');
  } finally {
    loading.value = false;
  }
}

function resetAll() {
  if (!window.confirm(t('cv.confirmResetAll'))) return;
  stage.value = 'LOBBY';
  loadBootstrap(true);
}

function setSlotRegion(slotIdx, code) {
  if (slotIdx === 0 && isFactionLocked.value) {
    const myReg = regionsByCode.value[myWorldSeat.value?.regionCode]?.name || myWorldSeat.value?.regionCode || '';
    notice.value = `🔒 Phe của bạn đã được cố định là ${myReg} trong suốt mùa giải (không thể đổi phe)! Hãy chọn vùng địch để tiến đánh.`;
    return false;
  }
  const n = Number(factionCount.value) || 2;
  const next = [...selectedCodes.value];
  const existingIdx = next.slice(0, n).indexOf(code);
  if (existingIdx >= 0 && existingIdx !== slotIdx) {
    if (existingIdx === 0 && isFactionLocked.value) {
      notice.value = '🔒 Không thể chọn chính lãnh địa gốc của bạn làm đối thủ!';
      return false;
    }
    const old = next[slotIdx];
    next[slotIdx] = code;
    next[existingIdx] = old;
  } else {
    next[slotIdx] = code;
  }

  // Đấu Luyện: cho phép chọn bất kỳ vùng nào. Tranh Bá / Bạn Bè: BẮT BUỘC giáp biên giới với lãnh thổ đang sở hữu!
  const check = validateClientMatchup(mp.season, next.slice(0, n), regionsByCode.value, regionRecords.value, { allowAnyStart: isTrainingMode.value });
  if (!check.ok) {
    if (slotIdx === 0 && !isFactionLocked.value) {
      const auto = pickAutoSurroundingOpponents(code, n);
      selectedCodes.value = auto.codes;
      notice.value = auto.suggestedNames.length
        ? t('cv.autoSelected', { name: regionsByCode.value[code]?.name || code, list: auto.suggestedNames.join(', ') })
        : '';
      if (mp.currentRoom && mp.currentRoom.status === 'WAITING') mp.selectRegion(code);
      return true;
    }
    if (!isTrainingMode.value) {
      const tgtName = localizeRegion(code, regionsByCode.value[code]?.name || code);
      const validNames = empireFrontierSuggestion.value.targets.map((tg) => localizeRegion(tg.regionCode, tg.regionName)).join(', ');
      notice.value = validNames
        ? `🚫 Không thể đánh vượt biên sang ${tgtName}! Chỉ được đánh các vùng giáp biên giới: ${validNames}.`
        : check.reason;
      return false;
    }
    notice.value = check.reason;
    return false;
  }

  selectedCodes.value = next;
  notice.value = '';
  // Nếu đang mở phòng Đấu Tự Do cùng bạn bè -> đồng bộ vùng khởi đầu của mình lên phòng ngay!
  if (slotIdx === 0 && mp.currentRoom && mp.currentRoom.status === 'WAITING') {
    mp.selectRegion(code);
  }
  return true;
}

const isFreeRoomHost = computed(() => Boolean(mp.currentRoom && mp.currentRoom.hostUserId === auth.user?.id));
const activeFreeWaitingRoom = computed(() => (
  mp.currentRoom && mp.currentRoom.status === 'WAITING' && !String(mp.currentRoom.code || '').startsWith('RK')
    ? mp.currentRoom
    : null
));

async function loadFreeFriends() {
  loadingFriends.value = true;
  try {
    const { data } = await api.get('/friends');
    freeFriends.value = data.friends || [];
  } catch { /* ignore */ }
  finally {
    loadingFriends.value = false;
  }
}

async function openFriendCoopPanel() {
  showFriendCoop.value = !showFriendCoop.value;
  if (showFriendCoop.value) {
    await loadFreeFriends();
  }
}

async function ensureAndInviteFriend(friend) {
  notice.value = '';
  try {
    let roomId = activeFreeWaitingRoom.value?.id || null;
    if (!roomId) {
      creatingFriendRoom.value = true;
      const created = await mp.createRoom({
        name: t('cv.freeRoomName', { name: auth.user?.displayName || t('cv.governor') }),
        isPrivate: false,
        maxPlayers: Math.max(2, Number(factionCount.value) || 2),
      });
      roomId = created?.id || null;
      if (roomId && selectedCodes.value[0]) {
        mp.selectRegion(selectedCodes.value[0]);
      }
    }
    if (roomId) {
      mp.sendFriendInvite({
        targetUserId: friend.userId,
        kind: 'pk',
        roomId,
        mode: 'team',
        teamSize: Math.max(2, Number(factionCount.value) || 2),
      });
      notice.value = t('mp.inviteSent', { name: friend.displayName });
    }
  } catch (err) {
    notice.value = err?.response?.data?.message || t('ranked.errCreateInvite');
  } finally {
    creatingFriendRoom.value = false;
  }
}

async function createFreeFriendRoomNow() {
  if (activeFreeWaitingRoom.value) return;
  creatingFriendRoom.value = true;
  try {
    const created = await mp.createRoom({
      name: t('cv.freeRoomName', { name: auth.user?.displayName || t('cv.governor') }),
      isPrivate: false,
      maxPlayers: Math.max(2, Number(factionCount.value) || 2),
    });
    if (created?.id && selectedCodes.value[0]) {
      mp.selectRegion(selectedCodes.value[0]);
    }
    await loadFreeFriends();
  } catch (err) {
    notice.value = err?.response?.data?.message || t('ranked.errCreateInvite');
  } finally {
    creatingFriendRoom.value = false;
  }
}

function startFreeFriendRoomBattle() {
  const room = activeFreeWaitingRoom.value;
  if (!room || !isFreeRoomHost.value) return;
  const n = Math.max(room.players?.length || 2, Number(factionCount.value) || 2);
  // Ghép vùng khởi đầu từng bạn bè đã chọn + các vùng AI còn lại chủ phòng chọn
  const merged = [];
  for (const p of room.players || []) {
    if (p.regionCode && !merged.includes(p.regionCode)) merged.push(p.regionCode);
  }
  for (const c of selectedCodes.value) {
    if (merged.length >= n) break;
    if (c && !merged.includes(c)) merged.push(c);
  }
  const check = validateClientMatchup(mp.season, merged.slice(0, n), regionsByCode.value, regionRecords.value, { allowAnyStart: true });
  if (!check.ok) {
    notice.value = check.reason;
    return;
  }
  mp.startRoom({
    preserveSelections: true,
    factionCount: n,
    factionRegions: merged.slice(0, n),
    slotTeams: slotTeams.value.slice(0, n),
  });
}

function onMapRegionClick(code) {
  if (isFactionLocked.value) {
    // Trong Tranh Bá / Bạn Bè: Phe 1 đã khóa cứng -> bấm lên bản đồ chỉ chọn Mục tiêu địch giáp biên giới (Phe 2)!
    if (code === myWorldSeat.value?.regionCode) return;
    if (!attackableRegionSet.value.has(code)) {
      const tgtName = localizeRegion(code, regionsByCode.value[code]?.name || code);
      const validNames = empireFrontierSuggestion.value.targets.map((tg) => localizeRegion(tg.regionCode, tg.regionName)).join(', ');
      notice.value = validNames
        ? `🚫 ${tgtName} chưa giáp biên giới lãnh thổ của bạn! Hãy chọn các vùng đánh được: ${validNames}.`
        : `🚫 ${tgtName} không thể tiến đánh lúc này.`;
      return;
    }
    setSlotRegion(1, code);
    activeSlot.value = 1;
    return;
  }
  const ok = setSlotRegion(activeSlot.value, code);
  if (ok) activeSlot.value = (activeSlot.value + 1) % factionCount.value;
}

const teamBalancePreview = computed(() => {
  const n = Number(factionCount.value) || 2;
  const activeTeams = slotTeams.value.slice(0, n);
  if (activeTeams.every((t) => !t || t === 'FFA')) return null;
  const byTeam = {};
  activeRegionCodes.value.forEach((code, idx) => {
    const tid = activeTeams[idx] || 'FFA';
    const power = autoBalanceTeams([code], 2, mp.season, regionsByCode.value, regionRecords.value).teamTotals[0]?.totalPower || 100;
    if (!byTeam[tid]) byTeam[tid] = { teamId: tid, totalPower: 0, names: [] };
    byTeam[tid].totalPower += power;
    byTeam[tid].names.push(regionsByCode.value[code]?.short || code);
  });
  const list = Object.values(byTeam);
  const sum = Math.max(1, list.reduce((s, t) => s + t.totalPower, 0));
  return list.map((t) => ({ ...t, pct: Math.round((t.totalPower / sum) * 100) }));
});

function applyAutoBalancedTeams(teamCount = 2) {
  const n = Number(factionCount.value) || 2;
  if (n < 3) {
    slotTeams.value = ['FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA'];
    return;
  }
  const res = autoBalanceTeams(activeRegionCodes.value, teamCount, mp.season, regionsByCode.value, regionRecords.value);
  const next = [...slotTeams.value];
  res.teamAssignments.forEach((tid, idx) => { next[idx] = tid; });
  slotTeams.value = next;
  const summary = res.teamTotals.map((tm, i) => t('cv.teamSumItem', { i: i + 1, pct: tm.pct, names: tm.names.join(' + ') })).join(' ⚔ ');
  notice.value = t('cv.teamsBalanced', { n: teamCount, score: res.balanceScore, summary });
}

function clearTeamsToFfa() {
  slotTeams.value = ['FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA'];
  notice.value = t('cv.ffaNotice');
}

function applyCoalitionSuggestion(coalition) {
  if (!coalition?.regionCodes?.length) return;
  const cnt = Math.max(3, Math.min(6, coalition.regionCodes.length));
  factionCount.value = cnt;
  const nextCodes = [...selectedCodes.value];
  coalition.regionCodes.forEach((rc, i) => { nextCodes[i] = rc; });
  selectedCodes.value = nextCodes;
  const nextTeams = ['FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA'];
  (coalition.teamAssignments || []).forEach((tid, i) => { nextTeams[i] = tid; });
  slotTeams.value = nextTeams;
  notice.value = t('cv.coalitionNotice', { label: coalition.buttonLabel });
}

function quickSelectFrontierTarget(tg) {
  setSlotRegion(1, tg.regionCode);
}

function launchHegemonCoalition() {
  const sug = hegemonAllianceSuggestion.value;
  if (!sug) return;
  if (isTrainingMode.value && sug.helpers.length) {
    const selfCode = activeRegionCodes.value[0];
    const codes = [selfCode, sug.targetRegionCode, ...sug.helpers.map((h) => h.regionCode)];
    const teams = codes.map((c) => (c === sug.targetRegionCode ? 'TEAM_1' : 'TEAM_2'));
    applyCoalitionSuggestion({
      buttonLabel: `Liên Minh Thảo Phạt ${sug.hegemonEmpireName}`,
      regionCodes: codes,
      teamAssignments: teams,
    });
    return;
  }
  setSlotRegion(1, sug.targetRegionCode);
  notice.value = `🤝 Đã khóa mục tiêu thảo phạt Bá Chủ ${sug.hegemonEmpireName} tại ${sug.targetRegionName}! Các chư hầu lân cận cũng đang tự động liên minh vây đánh.`;
}
function applyPreset(count, codes) {
  factionCount.value = count;
  const next = [...selectedCodes.value];
  codes.forEach((c, i) => { next[i] = c; });
  selectedCodes.value = next;
  activeSlot.value = 0;
}

function drawRandomBorderMatchup(anchorSelf = false) {
  const n = Number(factionCount.value) || 2;
  const rolled = rollFairBorderMatchup(mp.season, n, regionsByCode.value, {
    anchorRegionCode: anchorSelf ? selectedCodes.value[0] : null,
    fallbackLocalRecords: regionRecords.value,
  });
  if (!rolled || rolled.regionCodes.length < 2) {
    notice.value = t('cv.noMatchup');
    return;
  }
  factionCount.value = rolled.regionCodes.length;
  const padded = autoBuildContiguousMatchup(mp.season, rolled.regionCodes[0], 6, regionsByCode.value, regionRecords.value);
  const nextCodes = [...rolled.regionCodes];
  for (const c of padded) {
    if (nextCodes.length >= 6) break;
    if (!nextCodes.includes(c)) nextCodes.push(c);
  }
  selectedCodes.value = nextCodes;
  const nextTeams = ['FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA'];
  (rolled.teamAssignments || []).forEach((tid, idx) => { nextTeams[idx] = tid; });
  slotTeams.value = nextTeams;
  const names = rolled.regionCodes.map((c) => regionsByCode.value[c]?.name || c).join(' ⚔ ');
  notice.value = t('cv.randNotice', { score: rolled.balanceScore, names });
}

function launchLocalBattleNow(worldMeta = null) {
  for (const code of activeRegionCodes.value) {
    const rec = regionRecords.value[code];
    if (rec) rec.generals = recoverGeneralsAfterBattle(rec.generals);
  }
  activeWorldBattleMeta.value = worldMeta;
  localSeasonRecorded = false;
  matchHistoryRecorded = false;
  resumeSnapshot.value = null;
  stage.value = 'BATTLE';
}

function startBattle() {
  const unique = new Set(activeRegionCodes.value);
  if (unique.size < factionCount.value) {
    notice.value = t('cv.pickDistinct');
    return;
  }
  const matchupCheck = validateClientMatchup(mp.season, activeRegionCodes.value, regionsByCode.value, regionRecords.value, { allowAnyStart: isTrainingMode.value });
  if (!matchupCheck.ok) {
    if (!isTrainingMode.value) {
      const validNames = empireFrontierSuggestion.value.targets.map((tg) => localizeRegion(tg.regionCode, tg.regionName)).join(', ');
      notice.value = validNames
        ? `🚫 Chỉ được tiến đánh vùng giáp biên giới với lãnh thổ bạn đang sở hữu! Các vùng đánh được: ${validNames}.`
        : matchupCheck.reason;
      return;
    }
    notice.value = matchupCheck.reason;
    return;
  }

  // Nếu đang ở trong Chiến Khu Tranh Bá (PUBLIC_MATCH / FRIENDS_PRIVATE) -> gửi Chiến Thư PvP 25s nếu chủ đất đang Online!
  if (activeWorld.value?.id && activeWorld.value.status === 'ACTIVE' && activeWorld.value.mode !== 'SOLO_BOT') {
    if (myWorldSeat.value?.status === 'ELIMINATED') {
      notice.value = '⚔️ Lãnh thổ của bạn tại Chiến Khu này đã bị diệt quốc. Hãy bấm "Ghép Chiến Khu # Mới" để chinh chiến tiếp!';
      return;
    }
    const attCode = myWorldSeat.value?.regionCode || activeRegionCodes.value[0];
    const tgtCode = activeRegionCodes.value[1];
    if (attCode && tgtCode && attCode !== tgtCode) {
      mp.sendWorldChallenge({
        worldId: activeWorld.value.id,
        attackerRegionCode: attCode,
        targetRegionCode: tgtCode,
        theaterMode: battleTheaterMode.value || 'LAND',
      });
      return;
    }
  }

  launchLocalBattleNow(activeWorld.value?.id ? { worldId: activeWorld.value.id, isAiDefense: true } : null);
}

function ransomGeneral(code, role) {
  const rec = regionRecords.value[code];
  if (!rec) return;
  const idx = rec.generals.findIndex((g) => g.role === role && g.status === 'BAT_SONG');
  if (idx < 0) return;
  if (Number(rec.carryoverReserve || 0) < CONQUEST_CONSTANTS.RANSOM_COST) {
    notice.value = t('cv.ransomNeed', { cost: CONQUEST_CONSTANTS.RANSOM_COST, name: rec.name });
    return;
  }
  rec.carryoverReserve -= CONQUEST_CONSTANTS.RANSOM_COST;
  rec.generals[idx] = { ...rec.generals[idx], status: 'SAN_SANG', lives: Math.max(1, rec.generals[idx].lives || 1) };
  notice.value = t('cv.ransomOk', { cost: CONQUEST_CONSTANTS.RANSOM_COST, gen: rec.generals[idx].name, name: rec.name });
  saveState();
}

function recordMatchHistoryOnce(result) {
  if (matchHistoryRecorded || !result?.factions) return;
  clearActiveMatchState();
  const matched = props.activeRoom && mp.lastMatched?.roomId === props.activeRoom.id
    ? mp.lastMatched
    : null;
  const roomPlayers = props.activeRoom?.players || [];
  const myRoomPlayer = roomPlayers.find((p) => p.userId === auth.user?.id) || null;
  const myFactionId = matched?.myFactionId || (myRoomPlayer ? `F${Number(myRoomPlayer.slotIndex) + 1}` : 'F1');

  const playerFactionRes = result.factions.find((f) => f.id === myFactionId)
    || result.factions.find((f) => !f.isAi)
    || null;
  if (!playerFactionRes) {
    matchSummaryStats.value = null;
    return;
  }

  matchHistoryRecorded = true;
  const troopsKilled = Number(playerFactionRes.troopsKilled ?? playerFactionRes.enemyTroopsDefeated ?? 0);
  const siegeKilled = Number(playerFactionRes.siegeKilled ?? 0);
  const citiesCaptured = Number(playerFactionRes.citiesCaptured ?? 0);
  const troopsLost = Number(playerFactionRes.troopsLost ?? 0);
  const foodSent = Number(playerFactionRes.foodSent ?? 0);
  const durationSec = Math.max(0, Math.floor(Number(result.elapsed || 0)));
  const isDraw = result.outcome === 'DRAW';
  const didWin = !isDraw && Boolean(playerFactionRes.won);
  const finalResultStr = isDraw ? 'draw' : (didWin ? 'win' : 'lose');

  const prev = prevPersonalRecords.value;
  const newRecords = [];
  if (prev && Number(prev.totalMatches || 0) > 0) {
    if (troopsKilled > Number(prev.maxTroopsKilled || 0)) newRecords.push(t('cv.recKills'));
    if (citiesCaptured > Number(prev.maxCitiesCaptured || 0)) newRecords.push(t('cv.recCities'));
    if (siegeKilled > 0 && siegeKilled > Number(prev.maxSiegeKilled || 0)) newRecords.push(t('cv.recSiege'));
  } else if (troopsKilled > 0 || citiesCaptured > 0) {
    newRecords.push(t('cv.recFirst'));
  }

  const teamSize = Math.max(1, Math.min(6, Number(matched?.targetPlayers || result.factions.length || 2)));
  const totalCitiesChangedLocal = Number(
    result.citiesChanged ?? result.factions.reduce((s, f) => s + Number(f.citiesCaptured || 0), 0),
  );
  const enemySiegeKilledLocal = result.factions
    .filter((f) => f.id !== playerFactionRes.id)
    .reduce((s, f) => s + Number(f.siegeKilled || 0), 0);
  const localPerf = evaluateMatchPerformance({
    result: finalResultStr,
    durationSec,
    troopsKilled,
    troopsLost,
    siegeKilled,
    citiesCaptured,
    foodSent,
    totalCitiesChanged: totalCitiesChangedLocal,
    enemySiegeKilled: enemySiegeKilledLocal,
  });
  const isRanked = Boolean(!props.campaignStage && ((matched && matched.mode !== 'world_pvp') || String(props.activeRoom?.code || '').startsWith('RK')));
  const localRankUpd = isRanked
    ? applyRankMatchDelta(currentUserRank.value || {}, {
        result: finalResultStr,
        performanceScore: localPerf.score,
        performanceGrade: localPerf.grade,
        teamSize,
      })
    : null;

  const modeKey = isRanked
    ? 'RANKED'
    : props.campaignStage
      ? 'CAMPAIGN'
      : battleTheaterMode.value === 'NAVAL'
        ? 'NAVAL'
        : (props.activeRoom || activeWorld.value?.mode === 'PUBLIC_MATCH' || activeWorld.value?.mode === 'FRIENDS_PRIVATE')
          ? 'WORLD_PK'
          : 'CASUAL';
  const meritReward = strategy.evaluateAndAwardMatchMerit({
    result: finalResultStr,
    mode: modeKey,
    durationSec,
    troopsKilled,
    troopsLost,
    siegeKilled,
    citiesCaptured,
    foodSent,
    perfScore: localPerf.score,
  });
  if (meritReward?.goldGain > 0) {
    campaign.gold += meritReward.goldGain;
    campaign.persist();
    army.gold = campaign.gold;
    if (auth.isAuthenticated) {
      army.syncCampaignFromLocal();
    }
  }

  matchSummaryStats.value = {
    troopsKilled,
    siegeKilled,
    citiesCaptured,
    troopsLost,
    foodSent,
    durationSec,
    newRecords,
    performance: localPerf,
    isRanked,
    rankUpdate: localRankUpd,
    meritReward,
    saved: false,
  };

  const rosterByFaction = new Map();
  (matched?.participants || []).forEach((p, idx) => {
    rosterByFaction.set(p.factionId || `F${idx + 1}`, p);
  });
  roomPlayers.forEach((p, idx) => {
    const fid = `F${Number(p.slotIndex ?? idx) + 1}`;
    if (!rosterByFaction.has(fid)) {
      rosterByFaction.set(fid, {
        userId: p.userId,
        displayName: p.displayName || p.username,
        isBot: Boolean(p.isBot),
        teamId: p.teamId || 'FFA',
        rankTier: p.rankTier || 'SAT',
        factionId: fid,
      });
    }
  });

  const participants = result.factions.map((f, idx) => {
    const roster = rosterByFaction.get(f.id) || (matched?.participants?.[idx]) || null;
    const isMe = f.id === playerFactionRes.id;
    const isBot = isMe ? false : Boolean(roster?.isBot ?? f.isAi);
    const pResult = isDraw ? 'draw' : (f.won ? 'win' : 'lose');
    const pKilled = Number(f.troopsKilled ?? f.enemyTroopsDefeated ?? 0);
    const pSiege = Number(f.siegeKilled ?? 0);
    const pCities = Number(f.citiesCaptured ?? 0);
    const pLost = Number(f.troopsLost ?? 0);
    const pFood = Number(f.foodSent ?? 0);
    const pPerf = isMe ? localPerf : evaluateMatchPerformance({
      result: pResult,
      durationSec,
      troopsKilled: pKilled,
      troopsLost: pLost,
      siegeKilled: pSiege,
      citiesCaptured: pCities,
      foodSent: pFood,
      totalCitiesChanged: totalCitiesChangedLocal,
      enemySiegeKilled: siegeKilled,
    });
    return {
      user_id: isMe ? auth.user?.id : (roster?.userId || null),
      name: isMe
        ? (auth.user?.displayName || auth.user?.username || f.name)
        : (roster?.displayName || f.name || f.regionName),
      is_bot: isBot,
      team: f.teamId && f.teamId !== 'FFA' ? f.teamId : (roster?.teamId || 'FFA'),
      faction_id: f.id,
      rank_tier: isMe ? (currentUserRank.value?.rankTier || 'SAT') : (roster?.rankTier || 'SAT'),
      result: pResult,
      troops_killed: pKilled,
      siege_killed: pSiege,
      cities_captured: pCities,
      troops_lost: pLost,
      food_sent: pFood,
      performance_grade: pPerf.grade,
      performance_score: pPerf.score,
      stars_delta: isRanked ? (isMe ? (localRankUpd?.starsDelta || 0) : (pResult === 'win' ? 1 : 0)) : 0,
    };
  });

  const mode = props.campaignStage ? 'campaign' : (props.activeRoom || matched ? 'multiplayer' : 'campaign');
  const roomId = props.activeRoom?.id || matched?.roomId || null;
  const matchKey = matched?.matchKey || (roomId ? `mm-${roomId}` : `local-${battleKey.value}-${Date.now()}`);

  const matchSummary = {
    duration_sec: durationSec,
    main_weather: result.weather?.name || t('histExtra.clearWeather'),
    weather_code: result.weather?.code || 'QUANG_DANG',
    weather_icon: result.weather?.icon || '☀️',
    cities_changed: Number(result.citiesChanged ?? result.factions.reduce((s, f) => s + Number(f.citiesCaptured || 0), 0)),
    total_cities: Number(result.totalCities || 0),
    outcome: result.outcome || 'FULL_CONQUEST',
    is_ranked: isRanked,
    queue_mode: matched?.mode || (teamSize > 2 ? 'team' : 'solo'),
    room_code: props.activeRoom?.code || matched?.roomCode || null,
    room_name: props.activeRoom?.name || matched?.roomName || null,
    winner_name: result.winnerName || null,
    team_size: teamSize,
    stage_id: props.campaignStage?.id || null,
  };

  api.post('/matches', {
    mode,
    isRanked,
    roomId,
    matchKey,
    stageId: props.campaignStage?.id || null,
    result: finalResultStr,
    durationSec,
    troopsKilled,
    siegeKilled,
    citiesCaptured,
    troopsLost,
    foodSent,
    teamSize,
    participants,
    matchSummary,
  }).then(({ data }) => {
    if (matchSummaryStats.value) {
      matchSummaryStats.value.saved = true;
      if (data?.performance) matchSummaryStats.value.performance = data.performance;
      if (isRanked && data?.rankUpdate) {
        matchSummaryStats.value.rankUpdate = data.rankUpdate;
        currentUserRank.value = {
          rankTier: data.rankUpdate.rankTier,
          rankStars: data.rankUpdate.rankStars,
          rankPoints: data.rankUpdate.rankPoints,
          peakRank: data.rankUpdate.peakRank,
        };
      } else if (!isRanked) {
        matchSummaryStats.value.rankUpdate = null;
      }
    }
    if (!data?.duplicate) {
      prevPersonalRecords.value = {
        ...(prev || {}),
        totalMatches: Number(prev?.totalMatches || 0) + 1,
        maxTroopsKilled: Math.max(Number(prev?.maxTroopsKilled || 0), troopsKilled),
        maxCitiesCaptured: Math.max(Number(prev?.maxCitiesCaptured || 0), citiesCaptured),
        maxSiegeKilled: Math.max(Number(prev?.maxSiegeKilled || 0), siegeKilled),
      };
    }
  }).catch((err) => {
    console.warn('[MATCH HISTORY] Lưu trận thất bại:', err?.response?.data?.message || err?.message);
    matchHistoryRecorded = false;
  });
}

const fallenAppointedHeroes = computed(() => {
  const ownedMap = Object.fromEntries((army.ownedHeroes || []).map((h) => [h.heroId, h]));
  return (army.generals || [])
    .filter((g) => g.isUnlocked || g.isProvisional)
    .map((g) => {
      const hero = getHeroById(g.heroId, g.role, Boolean(g.isProvisional));
      if (hero.isApprentice) return null;
      const owned = ownedMap[hero.id];
      return owned?.isFallen ? { ...hero, role: g.role, fallenReason: owned.fallenReason } : null;
    })
    .filter(Boolean);
});

function handleHeroFallenInBattle(ev) {
  if (!ev?.heroId || isApprenticeHero(ev.heroId)) return;
  army.markHeroesFallen([{ heroId: ev.heroId, reason: ev.reason || 'Tử trận nơi sa trường' }]);
}

function onMatchEnd(result) {
  // Đồng bộ chắc chắn mọi võ tướng phe mình tử trận trong trận này ra ngoài Quân Doanh (bù trường hợp guest online)
  const myFactionId = battleOnlineCtx.value?.myFactionId || null;
  const myResultFaction = myFactionId
    ? (result.factions || []).find((f) => f.id === myFactionId && !f.isAi)
    : (result.factions || []).find((f) => !f.isAi);
  const matchFallenHeroes = [];
  let savedLivingOnSurrender = 0;
  if (myResultFaction && !battleConfig.value?.observerMode) {
    for (const g of myResultFaction.generals || []) {
      if ((g.dead || g.status === 'TU_TRAN') && g.heroId && !g.isApprentice && !isApprenticeHero(g.heroId)) {
        matchFallenHeroes.push({
          heroId: g.heroId,
          name: g.name,
          reason: `Tử trận tại ${result.winnerName ? `trận ${myResultFaction.regionName}` : 'sa trường'}`,
        });
      } else if (myResultFaction.surrendered && g.heroId) {
        savedLivingOnSurrender += 1;
      }
    }
    if (matchFallenHeroes.length) {
      army.markHeroesFallen(matchFallenHeroes);
    }
  }
  const winnerCode = result.winnerRegionCode;
  const newlyUnlocked = [];

  for (const resF of result.factions) {
    const rec = regionRecords.value[resF.regionCode];
    if (!rec) continue;
    const prevBuffCount = evaluateRegionLegacyBuffs(rec.militaryScore || 0).active.length;

    rec.militaryScore = Number(rec.militaryScore || 0) + Number(resF.militaryScoreGain || 0);
    rec.carryoverReserve = resF.nextReserve;
    rec.citiesCaptured = Number(rec.citiesCaptured || 0) + Number(resF.citiesCaptured || 0);
    rec.generals = (resF.generals || []).map((g) => ({ ...g, stationedCode: null }));

    const nextLegacy = evaluateRegionLegacyBuffs(rec.militaryScore);
    if (nextLegacy.active.length > prevBuffCount) {
      const unlocked = nextLegacy.active.slice(prevBuffCount);
      for (const u of unlocked) newlyUnlocked.push(t('cv.unlockedBuff', { reg: rec.name, icon: u.icon, name: u.name, desc: u.desc }));
    }

    if (resF.won) {
      rec.wins += 1;
      rec.ownerCode = winnerCode;
      if (resF.isAi) rec.aiExp = Number(rec.aiExp || 0) + 1;
    } else {
      rec.losses += 1;
      // Vùng bại trận được ghi nhận bị sáp nhập vào bản đồ vùng chiếm được của phe thắng!
      if (winnerCode && !resF.surrendered) rec.ownerCode = winnerCode;
    }
  }

  lastResult.value = {
    ...result,
    newlyUnlocked,
    matchFallenHeroes,
    savedLivingOnSurrender,
  };
  const fightersLabel = result.factions.map((f) => f.regionName).join(' vs ');
  matchHistory.value.unshift({
    id: Date.now(),
    at: new Date().toLocaleTimeString('vi-VN'),
    fighters: fightersLabel,
    winnerName: result.winnerName,
    duration: `${Math.floor(result.elapsed / 60)}${t('histExtra.minUnit')}${result.elapsed % 60}s`,
    scores: result.factions.map((f) => `${f.regionName} +${f.militaryScoreGain}${t('histExtra.ptsShort')}`).join(' · '),
    unlocked: newlyUnlocked,
  });
  saveState();

  // Ghi nhận tổng kết trận ngay (hoặc bỏ qua nếu đã lưu từ sự kiện @match-recorded)
  recordMatchHistoryOnce(result);

  const effectiveCampaign = props.campaignStage || props.resumeSession?.campaignStage || null;
  if (effectiveCampaign) {
    const cs = effectiveCampaign;
    const playerF = result.factions?.find((f) => f.id === 'F1');
    const playerWon = Boolean(playerF?.won);
    if (playerWon) {
      const elapsed = Number(result.elapsed || 0);
      const stars = elapsed <= 420 ? 3 : elapsed <= 720 ? 2 : 1;
      const reward = campaign.recordStageVictory(cs.id, stars);
      api.post('/player/campaign/stage-clear', { stageId: cs.id, stars })
        .then(({ data }) => {
          if (data?.profile) army.applyProfile(data.profile);
        })
        .catch((err) => {
          console.warn('[CLOUD SYNC] Lưu thắng ải thất bại, thử đồng bộ lại:', err?.response?.data?.message || err?.message);
          army.syncCampaignFromLocal();
        });
      const nextStage = CAMPAIGN_STAGES.find((s) =>
        s.unlockCondition?.requiredStageIds?.includes(cs.id),
      ) || null;
      campaignOutcome.value = {
        won: true,
        stage: cs,
        stars,
        earnedGold: reward.earnedGold,
        isFirstClear: reward.isFirstClear,
        nextStage,
        totalGold: campaign.gold,
      };
    } else {
      campaignOutcome.value = {
        won: false,
        stage: cs,
        canAffordAny: campaign.canAffordAny,
        totalGold: campaign.gold,
      };
    }
  } else {
    campaignOutcome.value = null;
    reportLocalSeasonOnce(result);
  }
  stage.value = 'RESULT';
}

const battleOnlineCtx = computed(() => {
  const room = props.activeRoom || props.resumeSession?.room || null;
  if (!room?.id) return null;
  const matched = mp.lastMatched?.roomId === room.id ? mp.lastMatched : (props.resumeSession?.matched || null);
  const myPlayer = (room.players || []).find((p) => p.userId === auth.user?.id);
  const myFactionId = matched?.myFactionId || (myPlayer ? `F${Number(myPlayer.slotIndex) + 1}` : 'F1');
  const isHost = matched ? Boolean(matched.isHost) : (room.hostUserId === auth.user?.id || myFactionId === 'F1');
  const humanCount = matched?.humanCount ?? Math.max(1, (room.players || []).filter((p) => !p.isBot).length);
  return {
    roomId: room.id,
    myFactionId,
    isHost,
    spectator: false,
    humanCount,
    initialSnapshot: resumeSnapshot.value ? { kind: 'CONQUEST', data: resumeSnapshot.value } : null,
  };
});

const battleSessionMeta = computed(() => {
  const room = props.activeRoom || props.resumeSession?.room || null;
  const matched = room?.id && mp.lastMatched?.roomId === room.id ? mp.lastMatched : (props.resumeSession?.matched || null);
  const isRanked = Boolean((matched && matched.mode !== 'world_pvp') || String(room?.code || '').startsWith('RK'));
  const cs = props.campaignStage || props.resumeSession?.campaignStage || null;
  const mode = cs ? 'campaign' : (room ? 'multiplayer' : 'campaign');
  const title = cs
    ? t('cv.campLabel', { ch: cs.chapter, name: cs.name })
    : room
      ? (isRanked ? t('cv.rankedLabel', { name: room.name }) : t('cv.pkLabel', { name: room.name }))
      : t('cv.freeLabel', { pair: activeRegionCodes.value.slice(0, 2).map((c) => regionsByCode.value[c]?.short || c).join(' vs ') });
  const matchId = matched?.matchKey || (room?.id ? `mm-${room.id}` : (props.resumeSession?.matchId || `local-${auth.user?.id || 'u'}-${cs?.id || 'free'}`));
  return {
    matchId,
    matchKey: matchId,
    roomId: room?.id || null,
    userId: auth.user?.id || null,
    mode,
    isRanked,
    title,
    teamSize: Number(matched?.targetPlayers || room?.maxPlayers || factionCount.value || 2),
    campaignStage: cs ? { ...cs } : null,
    room: room ? { ...room } : null,
    matched: matched ? { ...matched } : null,
    factionCount: Number(factionCount.value || 2),
    selectedCodes: [...selectedCodes.value],
    slotTeams: [...slotTeams.value],
    controlMode: controlMode.value,
    startedAt: props.resumeSession?.startedAt || Date.now(),
  };
});

function replayCampaignStage() {
  if (!props.campaignStage) return;
  campaignOutcome.value = null;
  matchHistoryRecorded = false;
  resumeSnapshot.value = null;
  battleKey.value += 1;
  stage.value = 'BATTLE';
}

async function recordToChronicle() {
  if (!lastResult.value) return;
  try {
    const fighters = lastResult.value.factions.map((f) => f.regionName).join(' vs ');
    await api.post('/arena/record', {
      title: t('cv.chronTitle', { fighters, winner: lastResult.value.winnerName }),
      content: t('cv.chronBody', { winner: lastResult.value.winnerName, total: lastResult.value.totalCities, fighters, m: Math.floor(lastResult.value.elapsed / 60), s: lastResult.value.elapsed % 60 }),
      metadata: { mode: 'CONQUEST_CITIES', winner: lastResult.value.winnerName, fighters, elapsed: lastResult.value.elapsed },
    });
    notice.value = t('cv.chronOk');
  } catch {
    notice.value = t('cv.chronErr');
  }
}

function applyActiveRoomAndLaunch(room) {
  if (!room || !bootstrap.value) return;
  const matched = mp.lastMatched?.roomId === room.id ? mp.lastMatched : null;
  const totalCount = Math.min(6, Math.max(2, Number(matched?.targetPlayers || room.factionCount || room.players?.length || room.maxPlayers || 2)));
  factionCount.value = totalCount;
  const serverRegions = Array.isArray(matched?.factionRegions) && matched.factionRegions.length
    ? [...matched.factionRegions]
    : (Array.isArray(room.factionRegions) && room.factionRegions.length
      ? [...room.factionRegions]
      : (matched?.participants || room.players || []).map((p) => p.regionCode).filter(Boolean));
  const codes = [...serverRegions];
  const defaults = ['TU_LE', 'KINH_CHAU', 'DUONG_CHAU', 'KY_CHAU', 'ICH_CHAU', 'LUONG_CHAU'];
  for (let i = 0; i < 6; i += 1) {
    if (!codes[i]) codes[i] = defaults.find((d) => !codes.includes(d)) || defaults[i];
  }
  selectedCodes.value = codes.slice(0, 6);
  const serverTeams = Array.isArray(matched?.slotTeams) && matched.slotTeams.length >= 2
    ? matched.slotTeams
    : (Array.isArray(room.slotTeams) ? room.slotTeams : null);
  if (serverTeams) {
    slotTeams.value = [...serverTeams, 'FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA'].slice(0, 6);
  }
  const wMeta = room.worldMeta || matched?.worldMeta || null;
  if (wMeta?.theaterMode) {
    battleTheaterMode.value = wMeta.theaterMode;
  }
  activeWorldBattleMeta.value = wMeta?.worldId ? { ...wMeta, isAiDefense: false } : null;
  if (room.status === 'PLAYING') {
    controlMode.value = 'PVE_1P';
    localSeasonRecorded = false;
    matchHistoryRecorded = false;
    resumeSnapshot.value = null;
    battleKey.value += 1;
    stage.value = 'BATTLE';
  }
}

watch(
  () => [props.activeRoom?.id, props.activeRoom?.status],
  ([id, st]) => {
    if (id && st === 'PLAYING' && bootstrap.value && stage.value !== 'BATTLE') {
      applyActiveRoomAndLaunch(props.activeRoom);
    }
  },
);

onMounted(async () => {
  if (!army.loaded) army.fetchProfile().catch(() => {});
  await loadBootstrap(false);
  mp.connect();
  if (!props.campaignStage && !props.activeRoom && !props.navalPreset) {
    battleTheaterMode.value = 'LAND';
    refreshWorldsHub(true);
  }
  // Luôn tải bản đồ mùa mặc định để SeasonTerritoryMap hiển thị ngay tức thì (kể cả khi chưa vào Chiến Khu nào!)
  mp.fetchSeason().catch(() => {});
  // Trì hoãn tải sẵn ảnh chiến trường sang lúc trình duyệt rảnh để Sảnh Đấu Tự Do mở mượt tức thì (0 giật lag!)
  const deferPreload = () => { preloadBattleAssets(); };
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(deferPreload, { timeout: 3500 });
  } else {
    setTimeout(deferPreload, 2600);
  }
  api.get('/matches/leaderboard?limit=1').then(({ data }) => {
    prevPersonalRecords.value = data?.mySummary || null;
  }).catch(() => {});
  api.get('/rank/me').then(({ data }) => {
    if (data?.rank) currentUserRank.value = data.rank;
  }).catch(() => {});
  if (props.resumeSession && bootstrap.value) {
    const rs = props.resumeSession;
    const rsRoom = rs.room || props.activeRoom || null;
    const rsMatched = rs.matched || (rsRoom?.id && mp.lastMatched?.roomId === rsRoom.id ? mp.lastMatched : null);
    const inferredCount = Number(
      rs.factionCount
      || rsMatched?.targetPlayers
      || rsRoom?.factionCount
      || rsRoom?.players?.length
      || rsRoom?.maxPlayers
      || 2,
    );
    factionCount.value = Math.min(6, Math.max(2, inferredCount));
    const inferredCodes = Array.isArray(rs.selectedCodes) && rs.selectedCodes.length >= 2
      ? [...rs.selectedCodes]
      : (Array.isArray(rsMatched?.factionRegions) && rsMatched.factionRegions.length >= 2
        ? [...rsMatched.factionRegions]
        : (Array.isArray(rsRoom?.factionRegions) && rsRoom.factionRegions.length >= 2
          ? [...rsRoom.factionRegions]
          : (rsRoom?.players || []).map((p) => p.regionCode).filter(Boolean)));
    if (inferredCodes.length >= 2) {
      const defaults = ['TU_LE', 'KINH_CHAU', 'DUONG_CHAU', 'KY_CHAU', 'ICH_CHAU', 'LUONG_CHAU'];
      const merged = [...inferredCodes];
      for (const d of defaults) {
        if (merged.length >= 6) break;
        if (!merged.includes(d)) merged.push(d);
      }
      selectedCodes.value = merged.slice(0, 6);
    }
    const inferredTeams = Array.isArray(rs.slotTeams) && rs.slotTeams.length >= 2
      ? rs.slotTeams
      : (Array.isArray(rsMatched?.slotTeams) && rsMatched.slotTeams.length >= 2
        ? rsMatched.slotTeams
        : (Array.isArray(rsRoom?.slotTeams) ? rsRoom.slotTeams : null));
    if (inferredTeams) {
      slotTeams.value = [...inferredTeams, 'FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA'].slice(0, 6);
    }
    controlMode.value = rs.controlMode || 'PVE_1P';
    resumeSnapshot.value = rs.snapshot || null;
    matchHistoryRecorded = false;
    battleKey.value += 1;
    stage.value = 'BATTLE';
  } else if (props.navalPreset && bootstrap.value) {
    // Khóa chế độ Thủy Chiến (đang hoàn thiện — Sẽ sớm mở)
    battleTheaterMode.value = 'LAND';
    notice.value = '🔒 Chế độ Thủy Chiến đang hoàn thiện — Sẽ sớm mở!';
    stage.value = 'LOBBY';
  } else if (props.campaignStage && bootstrap.value) {
    controlMode.value = 'PVE_1P';
    campaignOutcome.value = null;
    matchHistoryRecorded = false;
    battleKey.value += 1;
    stage.value = 'BATTLE';
  } else if (props.activeRoom && bootstrap.value) {
    applyActiveRoomAndLaunch(props.activeRoom);
  }

  unsubRoomStart = mp.onRoomStarted((room) => {
    if (stage.value === 'LOBBY') {
      emit('enter-room-game', room || mp.currentRoom);
    }
  });

  unsubWorldChallenge = mp.onWorldChallenge((ev, payload) => {
    if (ev === 'resolved' && payload?.mode === 'AI_DEFENSE' && stage.value === 'LOBBY') {
      if (payload.reason === 'TIMEOUT') {
        notice.value = '⏱️ Chủ đất không ứng chiến sau 60s — Tiến quân đánh với Quân Thủ Thành AI của đối thủ!';
      } else if (payload.reason === 'DECLINED') {
        notice.value = '🤖 Chủ đất chọn để AI thủ thành — Tiến quân công thành ngay!';
      }
      if (payload.attackerRegionCode && payload.targetRegionCode) {
        const next = [payload.attackerRegionCode, payload.targetRegionCode, ...selectedCodes.value.filter((c) => c !== payload.attackerRegionCode && c !== payload.targetRegionCode)];
        selectedCodes.value = next.slice(0, 6);
        factionCount.value = 2;
      }
      launchLocalBattleNow({
        worldId: payload.worldId,
        isAiDefense: true,
        defenderSeat: payload.defenderSeat || null,
      });
    } else if (ev === 'resolved' && payload?.mode === 'BOT_INVASION_DEFEND' && stage.value === 'LOBBY') {
      notice.value = `⚔️ Bạn đã chấp nhận ứng chiến bảo vệ biên giới trước ${payload.attackerName || 'đối thủ'}!`;
      const myCode = myWorldSeat.value?.regionCode || payload.targetRegionCode;
      const invCode = payload.attackerRegionCode;
      if (myCode && invCode) {
        const next = [myCode, invCode, ...selectedCodes.value.filter((c) => c !== myCode && c !== invCode)];
        selectedCodes.value = next.slice(0, 6);
        factionCount.value = 2;
      }
      launchLocalBattleNow({
        worldId: payload.worldId,
        isAiDefense: false,
        defenderSeat: null,
      });
    } else if (ev === 'error' && payload?.message) {
      notice.value = payload.message;
    }
  });
});

onBeforeUnmount(() => {
  if (unsubRoomStart) unsubRoomStart();
  if (unsubWorldChallenge) unsubWorldChallenge();
  if (outgoingChallengeTimer) clearInterval(outgoingChallengeTimer);
  if (incomingChallengeTimer) clearInterval(incomingChallengeTimer);
});
</script>

<template>
  <LoadingState v-if="loading" />
  <section v-else-if="error" class="panel err-box">
    <Swords :size="38" />
    <h2>{{ t('cv.cantOpen') }}</h2>
    <p>{{ error }}</p>
    <button class="button button-primary" @click="loadBootstrap(false)">{{ t('cv.retry') }}</button>
  </section>

  <div v-else class="conquest-page">
    <header class="cq-hero compact-hero panel">
      <div class="cq-hero-left">
        <span class="eyebrow">{{ t('cv.heroEyebrow') }}</span>
        <h1>{{ t('cv.heroTitle') }}</h1>
      </div>
      <div class="hero-btns">
        <button type="button" class="button button-primary hero-sm" @click="emit('open-lobby')">{{ t('cv.btnOnline') }}</button>
        <button type="button" class="button hero-sm flag-hero-btn" title="Chọn mẫu cờ hoặc tải ảnh cờ riêng" @click="showFlagStudio = true">
          <span class="mini-flag-ico" :style="myCurrentFlag.type !== 'image' ? { background: myCurrentFlag.bg } : {}">
            <img v-if="myCurrentFlag.type === 'image'" :src="myCurrentFlag.imageUrl" alt="" />
            <template v-else>{{ myCurrentFlag.symbol }}</template>
          </span>
          <span>Cờ Hiệu</span>
        </button>
        <button class="button button-secondary hero-sm" title="Kỷ lục & Tổng hợp lịch sử cá nhân" @click="showPersonalArchive = true"><Award :size="15" /> <span class="hide-xs">Kỷ Lục</span></button>
        <button class="button button-secondary hero-sm" :title="t('cv.btnControls')" @click="showControlSetup = true"><Sliders :size="15" /> <span class="hide-xs">{{ t('cv.btnControls') }}</span></button>
        <button class="button button-secondary hero-sm" :title="t('cv.btnGuide')" @click="showGuide = true"><BookOpen :size="15" /> <span class="hide-xs">{{ t('cv.btnGuide') }}</span></button>
        <button class="button button-secondary hero-sm" :title="t('cv.btnReset')" @click="resetAll"><RotateCcw :size="15" /></button>
      </div>
    </header>

    <div v-if="notice" class="alert alert-success">{{ notice }}</div>

    <!-- THANH CHỌN 3 CHẾ ĐỘ GỌN GÀNG & CHUYỂN MAP # (TỐI GIẢN CHO ĐIỆN THOẠI & PC) -->
    <section v-if="stage === 'LOBBY' && !props.campaignStage && !props.activeRoom && !props.navalPreset" class="worlds-hub compact-hub panel">
      <div class="wh-compact-modes">
        <button
          type="button"
          class="wh-seg-btn pub"
          :class="{ active: activeWorld?.mode === 'PUBLIC_MATCH' }"
          :disabled="worldBusy"
          @click="handleAutoJoinPublicWorld"
        >
          <span class="wsb-main"><Swords :size="14" /> <b>Tranh Bá</b></span>
          <small>{{ myWorldByMode.PUBLIC_MATCH ? `Map #${String(myWorldByMode.PUBLIC_MATCH.worldNumber).padStart(2, '0')}` : 'Ghép 22 vùng' }}</small>
        </button>

        <button
          type="button"
          class="wh-seg-btn frd"
          :class="{ active: activeWorld?.mode === 'FRIENDS_PRIVATE' }"
          :disabled="worldBusy"
          @click="handleCreateCustomWorld('FRIENDS_PRIVATE')"
        >
          <span class="wsb-main"><Users :size="14" /> <b>Bạn Bè</b></span>
          <small>{{ myWorldByMode.FRIENDS_PRIVATE ? `Map #${String(myWorldByMode.FRIENDS_PRIVATE.worldNumber).padStart(2, '0')}` : 'Tạo / Mời bạn' }}</small>
        </button>

        <button
          type="button"
          class="wh-seg-btn trn"
          :class="{ active: activeWorld?.mode === 'SOLO_BOT' }"
          :disabled="worldBusy"
          @click="handleCreateCustomWorld('SOLO_BOT')"
        >
          <span class="wsb-main"><Bot :size="14" /> <b>Đấu Luyện</b></span>
          <small>{{ myWorldByMode.SOLO_BOT ? `Map #${String(myWorldByMode.SOLO_BOT.worldNumber).padStart(2, '0')}` : '100% Bot · Tự do' }}</small>
        </button>

        <button
          type="button"
          class="wh-seg-btn code-toggle"
          :class="{ active: showFriendsCodeJoin }"
          title="Nhập mã mời Chiến Khu Bạn Bè"
          @click="showFriendsCodeJoin = !showFriendsCodeJoin"
        >
          <span class="wsb-main">🔑 <b>Mã Mời</b></span>
          <small>Vào phòng bạn</small>
        </button>
      </div>

      <!-- Ô NHẬP MÃ MỜI (CHỈ MỞ KHI BẤM NÚT MÃ MỜI) -->
      <div v-if="showFriendsCodeJoin" class="wh-code-drawer">
        <input v-model="worldJoinCode" type="text" maxlength="12" placeholder="Nhập mã mời Chiến Khu (VD: CK01AB)..." @keyup.enter="handleSelectOrJoinWorld(worldJoinCode)" />
        <button type="button" class="wh-code-go" :disabled="worldBusy || !worldJoinCode.trim()" @click="handleSelectOrJoinWorld(worldJoinCode)">Vào Map</button>
      </div>

      <!-- THANH TRẠNG THÁI GỌN 1 DÒNG CỦA MAP HIỆN TẠI -->
      <div v-if="activeWorld" class="wh-active-bar compact-bar" :class="{ unified: activeWorld.status === 'UNIFIED', fallen: myWorldSeat?.status === 'ELIMINATED' }">
        <div v-if="activeWorld.status === 'UNIFIED'" class="wh-status-msg">
          👑 <b>MAP #{{ String(activeWorld.worldNumber).padStart(2, '0') }} ĐÃ THỐNG NHẤT!</b>
          Thiên Tử: <b>{{ activeWorld.championName }}</b> ({{ localizeRegion(activeWorld.championRegion, activeWorld.championRegionName) }})
          <button type="button" class="tiny-cfg-btn" @click="handleAutoJoinPublicWorld">⚔️ Sang Map Mới</button>
        </div>
        <div v-else-if="myWorldSeat?.status === 'ELIMINATED'" class="wh-status-msg">
          ☠️ <b>Bạn đã bị loại tại Map #{{ String(activeWorld.worldNumber).padStart(2, '0') }}!</b>
          <button type="button" class="tiny-cfg-btn" @click="handleAutoJoinPublicWorld">🔄 Ghép Map Mới Ngay</button>
        </div>
        <div v-else-if="myWorldSeat" class="wh-lord-strip">
          <div class="wh-lord-info">
            <span class="wmc-num">MAP #{{ String(activeWorld.worldNumber).padStart(2, '0') }}</span>
            <span v-if="isFactionLocked" class="wh-lock-pill">🔒 <b>{{ localizeRegion(myWorldSeat.regionCode, regionsByCode[myWorldSeat.regionCode]?.name || myWorldSeat.regionName) }}</b> ({{ myWorldEmpire?.weightedRegions || 1 }}/22)</span>
            <span v-else class="wh-free-pill">🎯 Đấu Luyện Tự Do</span>
            <span v-if="worldTopEmpires[0]" class="wh-top1-mini">👑 Top 1: <b>{{ worldTopEmpires[0].lordName || worldTopEmpires[0].regionName }}</b> ({{ worldTopEmpires[0].weightedRegions }}/22)</span>
            <span v-if="mp.worldLiveBattles.length" class="wh-live-mini" @click="lobbyInfoTab = 'INTEL'">🔴 {{ mp.worldLiveBattles.length }} trận đang đánh</span>
            <span v-if="worldEliminatedRegions.length" class="wh-elim-mini">☠️ Loại {{ worldEliminatedRegions.length }}</span>
            <span v-if="myWorldSeat.shieldRemainingSec > 0" class="wh-shield-pill">🛡️ {{ Math.ceil(myWorldSeat.shieldRemainingSec / 60) }}p</span>
          </div>
          <div class="wh-lord-tools">
            <template v-if="activeWorld.mode === 'FRIENDS_PRIVATE'">
              <button type="button" class="tiny-cfg-btn" @click="copyWorldInviteCode(activeWorld.inviteCode)">📋 {{ activeWorld.inviteCode }}</button>
              <button type="button" class="tiny-cfg-btn" @click="openWorldInviteFriends">👥 Mời</button>
              <button
                v-if="activeWorld.activeHumanCount < 22 && activeWorld.hostUserId === auth.user?.id"
                type="button"
                class="tiny-cfg-btn fill-btn"
                :disabled="worldBusy"
                @click="handleFillFriendsOpponents"
              >
                ⚔️ Ghép Đủ 22
              </button>
            </template>
            <button type="button" class="tiny-cfg-btn danger-mini" @click="handleLeaveActiveWorld">Rời Map</button>
          </div>
        </div>
        <div v-else class="wh-status-msg">
          👁️ Đang xem <b>Map #{{ String(activeWorld.worldNumber).padStart(2, '0') }}</b> ({{ activeWorld.activeHumanCount }}/22).
          <button v-if="activeWorld.status === 'ACTIVE' && activeWorld.botRegionsOpen > 0" type="button" class="tiny-cfg-btn" @click="handleSelectOrJoinWorld(activeWorld.id)">⚔️ Tham Gia</button>
        </div>

        <!-- KHUNG MỜI BẠN BÈ (CHỈ MỞ KHI BẤM MỜI HOẶC PHÒNG BẠN BÈ CHƯA ĐỦ NGƯỜI) -->
        <div v-if="showWorldInvitePanel && activeWorld.mode === 'FRIENDS_PRIVATE' && myWorldSeat?.status === 'ACTIVE'" class="wh-invite-drawer">
          <div class="wid-head">
            <small>🤝 <b>Mời bạn bè vào Map #{{ String(activeWorld.worldNumber).padStart(2, '0') }}</b> (Mã: <b>{{ activeWorld.inviteCode }}</b>)</small>
            <button type="button" class="tiny-cfg-btn" @click="loadFreeFriends">🔄 Tải lại</button>
          </div>
          <div v-if="freeFriends.length" class="fc-friends-list">
            <div v-for="fr in freeFriends" :key="fr.userId" class="fc-friend-chip">
              <span><i class="fc-dot" :class="{ on: fr.isOnline }" /> {{ fr.displayName }}</span>
              <button type="button" class="tiny-cfg-btn" @click="mp.inviteFriendToWorld(fr.userId, activeWorld.id); notice = `📨 Đã mời ${fr.displayName} vào Map #${String(activeWorld.worldNumber).padStart(2, '0')}!`">Mời</button>
            </div>
          </div>
          <small v-else class="fc-wait-note">Gửi mã mời <b>{{ activeWorld.inviteCode }}</b> cho bạn bè nhập vào nút 🔑 Mã Mời!</small>
        </div>
      </div>

      <!-- QUẢN LÝ CHUYỂN MAP THEO NHU CẦU (BẤM TỚI ĐÂU LOAD TỚI ĐÓ, ẨN/HIỆN MAP & VINH DANH THỐNG NHẤT) -->
      <div v-if="(worldOverview?.activeWorlds?.length || 0) + (worldOverview?.unifiedWorlds?.length || 0) > 0" class="wh-maps-manager">
        <div class="wh-maps-head">
          <div class="wh-maps-tabs">
            <button type="button" :class="{ active: mapRailFilter === 'ACTIVE' }" @click="mapRailFilter = 'ACTIVE'">
              ⚔️ Đang Chiến ({{ visibleActiveWorlds.length }})
            </button>
            <button type="button" :class="{ active: mapRailFilter === 'RECENT' }" @click="mapRailFilter = 'RECENT'">
              🕒 Đã Xem Gần Đây ({{ recentWorldHistory.filter((x) => !hiddenWorldSet.has(x.id)).length }})
            </button>
            <button
              v-if="visibleUnifiedWorlds.length"
              type="button"
              :class="{ active: mapRailFilter === 'ARCHIVE' }"
              @click="mapRailFilter = 'ARCHIVE'"
            >
              🏆 Vinh Danh ({{ visibleUnifiedWorlds.length }})
            </button>
            <button
              v-if="hiddenWorldsList.length"
              type="button"
              class="tab-hidden-maps"
              :class="{ active: mapRailFilter === 'HIDDEN' }"
              @click="mapRailFilter = 'HIDDEN'"
            >
              👁️ Đã Ẩn ({{ hiddenWorldsList.length }})
            </button>
          </div>
          <div class="wh-lazy-right">
            <button
              v-if="mapRailFilter === 'HIDDEN' && hiddenWorldsList.length"
              type="button"
              class="tiny-cfg-btn"
              @click="restoreAllHiddenWorlds"
            >
              ↩️ Hiện tất cả
            </button>
            <small class="wh-lazy-hint">Bấm để nạp từng Map — bấm × để ẩn bớt</small>
          </div>
        </div>

        <Transition name="tab-slide" mode="out-in">
          <div :key="mapRailFilter" class="wh-maps-rail">
            <p v-if="!displayedWorldRail.length" class="wh-rail-empty">
              {{
                mapRailFilter === 'RECENT'
                  ? 'Chưa có Map nào trong lịch sử đã xem — hãy bấm vào 1 Map đang chiến.'
                  : mapRailFilter === 'HIDDEN'
                    ? 'Không có Map nào đang bị ẩn.'
                    : 'Hiện chưa có Map nào trong mục này.'
              }}
            </p>
            <div
              v-for="w in displayedWorldRail"
              :key="w.id"
              class="wh-map-pill-wrap"
            >
              <button
                type="button"
                class="wh-map-pill"
                :class="{
                  selected: activeWorld?.id === w.id,
                  dimmed: Boolean(activeWorld?.id) && activeWorld?.id !== w.id,
                  loading: loadingWorldId === w.id,
                  unified: w.status === 'UNIFIED',
                }"
                :disabled="loadingWorldId !== null && loadingWorldId !== w.id"
                @click="mapRailFilter === 'ARCHIVE' || w.status === 'UNIFIED' ? openHonorHallModal(w) : switchWorldOnDemand(w)"
              >
                <span class="wmp-status-dot" :class="{ on: activeWorld?.id === w.id }" />
                <b>MAP #{{ String(w.worldNumber || 1).padStart(2, '0') }}</b>
                <span>{{ w.mode === 'SOLO_BOT' ? '🎯 Luyện' : (w.mode === 'FRIENDS_PRIVATE' ? '🤝 Bạn bè' : '⚔️ Tranh Bá') }}</span>
                <small v-if="loadingWorldId === w.id" class="wmp-loading">⏳ Đang nạp...</small>
                <small v-else-if="w.status === 'UNIFIED'" class="wmp-champ">👑 {{ w.championName || localizeRegion(w.championRegionCode || w.topEmpireCode, w.topEmpireName || 'Thống Nhất') }}</small>
                <small v-else-if="activeWorld?.id === w.id" class="wmp-live-tag">● Đang mở</small>
                <small v-else-if="w.mySeatStatus === 'ACTIVE' || w.myRegionCode" class="wmp-mine">· {{ localizeRegion(w.myRegionCode, w.myRegionName) }}</small>
                <small v-else-if="w.topEmpireCode">· 🏆 {{ localizeRegion(w.topEmpireCode, w.topEmpireName) }}</small>
              </button>
              <button
                v-if="mapRailFilter === 'HIDDEN'"
                type="button"
                class="wmp-act-btn restore"
                title="Hiện lại Map này"
                @click.stop="restoreHiddenWorld(w.id)"
              >
                ↩
              </button>
              <button
                v-else
                type="button"
                class="wmp-act-btn hide"
                title="Ẩn Map khỏi danh sách (có thể hiện lại ở mục Đã Ẩn)"
                @click.stop="hideWorldFromRail(w.id)"
              >
                ×
              </button>
            </div>
          </div>
        </Transition>
      </div>

      <!-- MODAL VINH DANH NHÀ THỐNG NHẤT 22/22 VÙNG (SIÊU NHẸ, NẠP KHI BẤM) -->
      <Transition name="modal-pop">
        <div v-if="honorWorldModal" class="challenge-wait-backdrop" @click.self="honorWorldModal = null">
          <div class="honor-hall-modal panel">
            <header class="hh-head">
              <div>
                <span class="eyebrow">👑 BẢNG VÀNG VINH DANH · MAP #{{ String(honorWorldModal.world?.worldNumber || 1).padStart(2, '0') }}</span>
                <h3>Thiên Hạ Nhất Thống 22/22 Vùng</h3>
              </div>
              <button type="button" class="icon-button" @click="honorWorldModal = null"><X :size="18" /></button>
            </header>

            <div class="hh-champ-banner">
              <Crown :size="32" class="hh-crown" />
              <div class="hh-champ-info">
                <small>NHÀ THỐNG NHẤT ĐẠI HÁN</small>
                <b>{{ honorWorldModal.world?.championName || honorWorldModal.empires?.[0]?.lordName || 'Bá Chủ Thiên Hạ' }}</b>
                <span>
                  Vùng gốc: <b>{{ localizeRegion(honorWorldModal.world?.championRegionCode || honorWorldModal.empires?.[0]?.empireCode, honorWorldModal.world?.championRegionName || 'Trung Nguyên') }}</b>
                  · Tổng số trận: <b>{{ honorWorldModal.totalBattles || 0 }}</b>
                </span>
              </div>
            </div>

            <div v-if="honorWorldModal.loading" class="hh-loading">⏳ Đang tải thống kê bảng vàng...</div>
            <template v-else>
              <div v-if="honorWorldModal.empires?.length" class="hh-section">
                <span class="hh-sec-title">🏆 Bảng Xếp Hạng Cuối Mùa</span>
                <div class="hh-ranks">
                  <div v-for="(emp, idx) in honorWorldModal.empires.slice(0, 3)" :key="emp.empireCode" class="hh-rank-row">
                    <b>#{{ idx + 1 }}</b>
                    <span>{{ emp.lordName ? `${emp.lordName} (${localizeRegion(emp.empireCode, emp.empireName)})` : localizeRegion(emp.empireCode, emp.empireName) }}</span>
                    <em>{{ Math.round((emp.weightedRegions || 0) * 10) / 10 }} vùng</em>
                  </div>
                </div>
              </div>

              <div v-if="honorWorldModal.battles?.length" class="hh-section">
                <span class="hh-sec-title">⚔️ Diễn Biến Các Trận Quyết Định</span>
                <div class="hh-battles">
                  <div v-for="(b, idx) in honorWorldModal.battles.slice(0, 5)" :key="b.id || idx" class="hh-battle-line">
                    <small>{{ formatEventClock(b.at) }}</small>
                    <span>👑 {{ localizeRegion(b.winnerEmpireCode, b.winnerName || 'Chiến thắng') }} thắng trận {{ b.outcome === 'FULL_CONQUEST' ? 'chiếm trọn' : 'tranh chấp' }}</span>
                  </div>
                </div>
              </div>
            </template>

            <footer class="hh-foot">
              <button
                type="button"
                class="button button-secondary"
                @click="switchWorldOnDemand(honorWorldModal.world); honorWorldModal = null"
              >
                🗺️ Xem Bản Đồ Cuối Mùa
              </button>
              <button type="button" class="button button-primary" @click="honorWorldModal = null">Đóng</button>
            </footer>
          </div>
        </div>
      </Transition>
    </section>

    <!-- OVERLAY ĐẾM NGƯỢC CHIẾN THƯ PvP 60 GIÂY (BÊN CÔNG ĐANG CHỜ CHỦ ĐẤT ONLINE ỨNG CHIẾN) -->
    <div v-if="mp.outgoingWorldChallenge" class="challenge-wait-backdrop">
      <div class="challenge-wait-modal panel">
        <Swords :size="36" class="gold-crown" />
        <span class="eyebrow">⚔️ CHIẾN THƯ TRỰC TIẾP · MAP #{{ String(mp.outgoingWorldChallenge.worldNumber || 1).padStart(2, '0') }}</span>
        <h3>Đang gửi Chiến Thư tới {{ mp.outgoingWorldChallenge.defenderRankIcon }} {{ mp.outgoingWorldChallenge.defenderName }}</h3>
        <p>Chủ đất đang Online! Nếu đối thủ chấp nhận trong <b>{{ outgoingChallengeSecLeft }}s</b>, hai bên sẽ giao chiến <b>PvP thời gian thực</b>. Hết 1 phút hoặc từ chối sẽ tự động đánh với <b>Quân Thủ Thành AI</b> của đối thủ!</p>
        <div class="cwm-countdown">{{ outgoingChallengeSecLeft }}s</div>
        <button type="button" class="button button-ghost" @click="mp.cancelWorldChallenge()">Rút lại chiến thư</button>
      </div>
    </div>

    <!-- OVERLAY CHIẾN THƯ ĐẾN (60 GIÂY): LÁNG GIỀNG HOẶC NGƯỜI CHƠI KHÁC ĐANG TẤN CÔNG BIÊN GIỚI CỦA BẠN! -->
    <div v-if="mp.incomingWorldChallenge && stage === 'LOBBY'" class="challenge-wait-backdrop">
      <div class="challenge-wait-modal incoming-invasion panel">
        <Swords :size="38" class="invasion-ico" />
        <span class="eyebrow">🚨 CẢNH BÁO XÂM LƯỢC · MAP #{{ String(mp.incomingWorldChallenge.worldNumber || 1).padStart(2, '0') }}</span>
        <h3>{{ mp.incomingWorldChallenge.attackerRankIcon }} {{ mp.incomingWorldChallenge.attackerName }} đang tiến đánh biên giới của bạn!</h3>
        <p>
          Quân địch từ <b>{{ localizeRegion(mp.incomingWorldChallenge.attackerRegionCode, mp.incomingWorldChallenge.attackerRegionCode) }}</b>
          đang kéo sang đánh <b>{{ localizeRegion(mp.incomingWorldChallenge.targetRegionCode, mp.incomingWorldChallenge.targetRegionCode) }}</b>!
          Nếu không vào thủ thành trong <b>{{ incomingChallengeSecLeft }}s</b>, trận đấu sẽ tự bắt đầu với <b>Bot Thủ Thành (yếu)</b> đánh hộ bạn!
        </p>
        <div class="cwm-countdown danger">{{ incomingChallengeSecLeft }}s</div>
        <div class="cwm-actions">
          <button type="button" class="start-btn-aurora cwm-accept" @click="mp.respondWorldChallenge(mp.incomingWorldChallenge.challengeId, true)">
            <Swords :size="16" /> Ứng Chiến Thủ Thành Ngay
          </button>
          <button type="button" class="button button-ghost" @click="mp.respondWorldChallenge(mp.incomingWorldChallenge.challengeId, false)">
            🤖 Để AI Thủ Hộ
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL CẮM CỜ HIỆU / TẢI ẢNH CỜ RIÊNG (MẪU CÓ SẴN + UPLOAD ẢNH) -->
    <div v-if="showFlagStudio" class="guide-backdrop" @click.self="showFlagStudio = false">
      <section class="guide-modal flag-studio-modal panel">
        <header>
          <div>
            <span class="eyebrow">🚩 QUỐC KỲ &amp; CỜ HIỆU LÃNH ĐỊA (ĐỒNG BỘ TOÀN PHÒNG)</span>
            <h2>Chọn Mẫu Cờ Hoặc Tải Ảnh Cờ Riêng</h2>
          </div>
          <button class="icon-close" @click="showFlagStudio = false"><X :size="20" /></button>
        </header>

        <div class="flag-preview-bar">
          <div class="flag-preview-box" :style="myCurrentFlag.type !== 'image' ? { background: `linear-gradient(135deg, ${myCurrentFlag.bg}, ${myCurrentFlag.bg2})` } : {}">
            <img v-if="myCurrentFlag.type === 'image'" :src="myCurrentFlag.imageUrl" alt="Cờ hiện tại" />
            <span v-else>{{ myCurrentFlag.symbol }}</span>
          </div>
          <div class="flag-preview-meta">
            <b>{{ myCurrentFlag.name || 'Cờ Hiệu Hiện Tại' }}</b>
            <small>Cờ của bạn sẽ cắm trực tiếp lên tất cả vùng đất bạn kiểm soát trên bản đồ 22 vùng (AI cũng tự mang cờ hiệu riêng).</small>
            <label class="flag-upload-btn" :class="{ disabled: flagBusy }">
              📤 Tải Ảnh Cờ Từ Máy (PNG/JPG)
              <input type="file" accept="image/*" hidden :disabled="flagBusy" @change="handleFlagFileUpload" />
            </label>
          </div>
        </div>

        <div class="flag-presets-grid">
          <button
            v-for="p in FLAG_PRESETS"
            :key="p.id"
            type="button"
            class="flag-preset-card"
            :class="{ active: myCurrentFlag.presetId === p.id && myCurrentFlag.type !== 'image' }"
            :disabled="flagBusy"
            @click="applyFlagChoice({ type: 'preset', presetId: p.id, ...p })"
          >
            <span class="fpc-banner" :style="{ background: `linear-gradient(135deg, ${p.bg}, ${p.bg2})`, borderColor: p.accent }">
              {{ p.symbol }}
            </span>
            <small>{{ p.name }}</small>
          </button>
        </div>
      </section>
    </div>

    <!-- MODAL KỶ LỤC & TỔNG HỢP LỊCH SỬ CÁ NHÂN (TÁCH RIÊNG KHỎI LỊCH SỬ CỦA TỪNG MAP!) -->
    <div v-if="showPersonalArchive" class="guide-backdrop" @click.self="showPersonalArchive = false">
      <section class="guide-modal panel">
        <header>
          <div>
            <span class="eyebrow">🏆 TỔNG HỢP KỶ LỤC &amp; CHIẾN TÍCH CÁ NHÂN (MỌI MAP)</span>
            <h2>Kỷ Lục &amp; Lưu Trữ Trận Đấu Cá Nhân</h2>
          </div>
          <button class="icon-close" @click="showPersonalArchive = false"><X :size="20" /></button>
        </header>
        <div class="archive-kpis">
          <div><small>Tổng trận cá nhân</small><b>{{ prevPersonalRecords?.totalMatches || matchHistory.length }}</b></div>
          <div><small>Diệt địch cao nhất</small><b>{{ Number(prevPersonalRecords?.maxTroopsKilled || 0).toLocaleString('vi-VN') }}</b></div>
          <div><small>Chiếm thành cao nhất</small><b>{{ Number(prevPersonalRecords?.maxCitiesCaptured || 0) }}</b></div>
          <div><small>Phá khí giới cao nhất</small><b>{{ Number(prevPersonalRecords?.maxSiegeKilled || 0) }}</b></div>
        </div>
        <div class="guide-body">
          <div v-if="matchHistory.length" class="history-list">
            <article v-for="h in matchHistory.slice(0, 20)" :key="h.id" class="history-item">
              <div>
                <small>{{ h.at }}</small>
                <b>{{ h.fighters }}</b> → <span class="win-txt">👑 {{ h.winnerName }}</span> ({{ h.duration }})
              </div>
              <p class="score-line">📊 {{ h.scores }}</p>
              <p v-if="h.unlocked?.length" class="unlock-line">✨ {{ h.unlocked.join(' · ') }}</p>
            </article>
          </div>
          <p v-else class="empty-hist">Chưa có trận đấu cá nhân nào được lưu lại.</p>
        </div>
      </section>
    </div>

    <!-- MODAL CÀI ĐẶT 3 KIỂU ĐIỀU KHIỂN & TÙY CHỈNH NÚT -->
    <ConquestControlModal
      v-if="showControlSetup"
      :profiles="controlProfiles"
      :show-p2="controlMode === 'PVP_2P'"
      @update="updateControlProfiles"
      @close="showControlSetup = false"
    />

    <!-- HỘP LUẬT CHƠI CHI TIẾT -->
    <div v-if="showGuide" class="guide-backdrop" @click.self="showGuide = false">
      <section class="guide-modal panel">
        <header>
          <div><span class="eyebrow">{{ t('cv.guideEyebrow') }}</span><h2>{{ t('cv.guideTitle') }}</h2></div>
          <button class="icon-close" @click="showGuide = false"><X :size="20" /></button>
        </header>
        <div class="guide-body">
          <article>
            <h3>{{ t('cv.g1') }}</h3>
            <div class="trait-grid">
              <span v-for="(t, k) in CITY_TIER_RULES" :key="k"><b>{{ t.icon }} {{ t.name }}:</b> {{ t.summary }}</span>
            </div>
          </article>
          <article>
            <h3>{{ t('cv.g2') }}</h3>
            <div class="trait-grid">
              <span v-for="(it, k) in CONQUEST_TACTICAL_ITEMS" :key="k"><b>{{ it.icon }} {{ it.name }}:</b> {{ it.desc }}</span>
            </div>
          </article>
          <article>
            <h3>{{ t('cv.g3') }}</h3>
            <ul>
              <li>{{ t('cv.g3a') }}</li>
              <li>{{ t('cv.g3b') }}</li>
              <li>{{ t('cv.g3c') }}</li>
              <li><b>{{ t('cv.g3d') }}</b> {{ CONQUEST_HUNT_BUFFS.map((b) => `${b.icon} ${b.name} (${b.desc})`).join(' · ') }}</li>
            </ul>
          </article>
          <article>
            <h3>{{ t('cv.g4') }}</h3>
            <div class="trait-grid">
              <span v-for="m in REGION_LEGACY_MILESTONES" :key="m.code"><b>{{ m.icon }} {{ m.name }} (≥ {{ m.minScore }}{{ t('histExtra.ptsShort') }}):</b> {{ m.desc }}</span>
            </div>
          </article>
          <article>
            <h3>{{ t('cv.g5') }}</h3>
            <div class="trait-grid">
              <span v-for="(info, role) in bootstrap.generalsCatalog" :key="role"><b>{{ info.badge }} {{ info.title }}:</b> {{ GENERAL_GARRISON_BUFFS[role]?.summary }}</span>
            </div>
          </article>
        </div>
      </section>
    </div>

    <!-- LOBBY: BỐ CỤC 2 CỘT CÂN XỨNG GỌN GÀNG (TRÁI: BẢN ĐỒ TƯƠNG TÁC DUY NHẤT · PHẢI: BẢNG ĐIỀU KHIỂN & CHỌN ĐỘ KHÓ BOT) -->
    <template v-if="stage === 'LOBBY'">
      <section class="lobby-top-grid revamped-deck">
        <!-- CỘT TRÁI: BẢN ĐỒ CHIẾN KHU 22 VÙNG TƯƠNG TÁC (SÁNG RÕ THẾ LỰC MÌNH SỞ HỮU · LÀM MỜ NHẸ THẾ LỰC KHÁC!) -->
        <div class="deck-map-col">
          <div class="deck-slot-bar panel">
            <span class="dsb-label">
              <MapIcon :size="14" />
              <template v-if="isFactionLocked">🔒 Phe cố định: <b style="color:#fde047">{{ regionsByCode[myLockedEmpireCode]?.name || myLockedEmpireCode }}</b> · Bấm vùng địch để đánh</template>
              <template v-else>🎯 Đấu Luyện Tự Do — Đang chọn vùng cho:</template>
            </span>
            <div class="slot-indicator">
              <button
                v-for="i in factionCount"
                :key="i"
                :class="{ active: activeSlot === i - 1, locked: isFactionLocked && i === 1 }"
                :style="{ '--sc': FACTION_PALETTE[(i - 1) % FACTION_PALETTE.length] }"
                :disabled="isFactionLocked && i === 1"
                @click="activeSlot = i - 1"
              >
                {{ isFactionLocked && i === 1 ? '🔒 ' : '' }}Phe {{ i }}: {{ regionsByCode[activeRegionCodes[i - 1]]?.short || '?' }}
              </button>
            </div>
          </div>

          <SeasonTerritoryMap
            v-if="mp.season"
            :season="mp.season"
            :empires="mp.empires"
            :regions-by-code="regionsByCode"
            :active-slots="selectedParticipants.map((p, idx) => ({ factionId: p.id, regionCode: p.regionCode, displayName: p.regionName, teamId: slotTeams[idx] || 'FFA', color: p.color, kind: p.isAi ? 'AI' : 'HUMAN' }))"
            :selected-region-code="activeRegionCodes[activeSlot] || activeRegionCodes[0]"
            :my-empire-code="myLockedEmpireCode"
            :attackable-codes="Array.from(attackableRegionSet)"
            :can-advance-season="canAdvanceSeason"
            :compact="true"
            @select-region="onMapRegionClick"
            @advance-season="handleAdvanceSeason"
          />
        </div>

        <!-- CỘT PHẢI: KHAI CHIẾN + 2 TAB GỌN (XUẤT QUÂN · TÙY CHỈNH & PHÍM) -->
        <article class="panel config-card deck-config-col">
          <button class="start-btn-aurora top-launch-btn" @click="startBattle">
            <Swords :size="19" />
            <span>{{ t('cv.btnStart') }} ({{ selectedParticipants.map((p) => p.short).join(' ⚔ ') }})</span>
          </button>

          <div class="cfg-mini-tabs">
            <button type="button" :class="{ active: configPanelTab === 'DEPLOY' }" @click="configPanelTab = 'DEPLOY'">
              ⚔️ Xuất Quân &amp; Mục Tiêu
            </button>
            <button type="button" :class="{ active: configPanelTab === 'SETTINGS' }" @click="configPanelTab = 'SETTINGS'">
              ⚙️ Cài Đặt, Bot &amp; Phím
            </button>
          </div>

          <Transition name="tab-slide" mode="out-in">
          <div v-if="configPanelTab === 'DEPLOY'" key="DEPLOY" class="cfg-tab-pane">
          <div v-if="empireFrontierSuggestion.targets.length" class="frontier-suggest-box">
            <small>
              🎯 <b>{{ t('cv.frontierHead', { name: localizeEmpireLabel(empireFrontierSuggestion.empireName, empireFrontierSuggestion.empireCode) }) }}</b>:
            </small>
            <div class="frontier-chips">
              <button
                v-for="tg in empireFrontierSuggestion.targets"
                :key="tg.regionCode"
                type="button"
                class="frontier-chip"
                :class="{ picked: activeRegionCodes.slice(1).includes(tg.regionCode) }"
                @click="quickSelectFrontierTarget(tg)"
              >
                ⚔️ {{ localizeEmpireLabel(tg.regionName, tg.regionCode) }}
                <small v-if="tg.defenderEmpireCode !== tg.regionCode">({{ localizeEmpireLabel(tg.defenderEmpireName, tg.defenderEmpireCode) }}<template v-if="tg.defenderRegionCount >= 2"> · {{ tg.defenderRegionCount }} vùng</template>)</small>
                <small v-else-if="tg.defenderRegionCount >= 2">({{ tg.defenderRegionCount }} vùng)</small>
                <small v-else-if="tg.isSplit">({{ t('stm.splitTag') }})</small>
                <span v-if="tg.defenderRegionCount >= 4" class="frontier-crown" title="Đế Chế Bá Chủ">👑</span>
              </button>
            </div>
            <!-- LIÊN MINH THẢO PHẠT BÁ CHỦ -->
            <div v-if="hegemonAllianceSuggestion" class="hegemon-alliance-bar">
              <span>
                🤝 <b>Bá Chủ {{ hegemonAllianceSuggestion.hegemonEmpireName }}</b> đang nắm {{ hegemonAllianceSuggestion.hegemonRegionCount }} vùng
                <template v-if="hegemonAllianceSuggestion.helperNames.length">
                  — Chư hầu <b>{{ hegemonAllianceSuggestion.helperNames.join(', ') }}</b> sẵn sàng liên minh thảo phạt!
                </template>
                <template v-else>— Các chư hầu lân cận đang tự động hợp sức vây đánh!</template>
              </span>
              <button type="button" class="coalition-act-btn" @click="launchHegemonCoalition">
                {{ isTrainingMode && hegemonAllianceSuggestion.helpers.length ? '🤝 Lập Liên Minh' : '⚔️ Đánh Bá Chủ' }}
              </button>
            </div>
          </div>

          <div class="selector-group">
            <label>{{ isFactionLocked ? '⚔️ Phe Cố Định & Mục Tiêu Tiến Đánh' : t('cv.pickEach') }}</label>
            <div class="slot-selects">
              <div v-for="i in factionCount" :key="i" class="slot-select-item" :style="{ '--fc': FACTION_PALETTE[(i - 1) % FACTION_PALETTE.length] }">
                <span>
                  {{ isFactionLocked && i === 1 ? '🔒 Phe của bạn (Cố định)' : isFactionLocked && i === 2 ? '🎯 Vùng địch tiến đánh' : `Phe ${i}` }}
                  <em v-if="slotTeams[i - 1] && slotTeams[i - 1] !== 'FFA'" class="team-mini-tag">
                    {{ slotTeams[i - 1] === 'TEAM_1' ? t('cv.team1') : slotTeams[i - 1] === 'TEAM_2' ? t('cv.team2') : t('cv.team3') }}
                  </em>
                </span>
                <select
                  :value="selectedCodes[i - 1]"
                  :disabled="isFactionLocked && i === 1"
                  @change="setSlotRegion(i - 1, $event.target.value)"
                >
                  <template v-if="isFactionLocked && i > 1 && empireFrontierSuggestion.targets.length">
                    <option
                      v-for="tg in empireFrontierSuggestion.targets"
                      :key="tg.regionCode"
                      :value="tg.regionCode"
                    >
                      ⚔️ {{ localizeRegion(tg.regionCode, tg.regionName) }} (giáp {{ localizeRegion(tg.viaRegionCode, tg.viaRegionName) }}{{ tg.isSplit ? ' · Đang tranh chấp' : '' }})
                    </option>
                  </template>
                  <template v-else>
                    <option
                      v-for="r in regionsList"
                      :key="r.code"
                      :value="r.code"
                      :disabled="i > 1 && selectedCodes[i - 1] !== r.code && !allowedRegionsForSlot(i - 1).has(r.code)"
                    >
                      {{ (i > 1 && attackableRegionSet.has(r.code)) ? '⚔️ ' : '' }}{{ r.name }} ({{ (r.cities || []).length }} {{ t('stm.citiesUnit') }} · ★{{ regionRecords[r.code]?.militaryScore || 0 }})
                    </option>
                  </template>
                </select>
              </div>
            </div>
            <div v-if="isTrainingMode && factionCount >= 3" class="balance-team-bar">
              <button type="button" class="bal-btn gold" @click="applyAutoBalancedTeams(2)">{{ t('cv.bal2') }}</button>
              <button v-if="factionCount >= 5" type="button" class="bal-btn gold" @click="applyAutoBalancedTeams(3)">{{ t('cv.bal3') }}</button>
              <button type="button" class="bal-btn" @click="clearTeamsToFfa">{{ t('cv.btnFfa') }}</button>
              <span v-if="teamBalancePreview" class="bal-summary">
                <b v-for="tm in teamBalancePreview" :key="tm.teamId">
                  {{ tm.teamId === 'TEAM_1' ? t('cv.t1s') : tm.teamId === 'TEAM_2' ? t('cv.t2s') : t('cv.t3s') }} ({{ tm.pct }}%)
                </b>
              </span>
            </div>
          </div>

          <!-- QUY MÔ MẶT TRẬN CHIẾN DỊCH TỰ DO: TỔNG LỰC · THỎA HIỆP 1v1 · TỰ CHỌN VÙNG GIÁP NHAU -->
          <div v-if="battleScopePlan" class="scope-card">
            <div class="scope-head">
              <label>🗺️ Quy Mô Mặt Trận (Giáp Ranh)</label>
              <span class="scope-badge" :class="{ ok: battleScopePlan.contiguousOk }">
                {{ battleScopePlan.chosenSide1.length }}v{{ battleScopePlan.chosenSide2.length }} vùng
              </span>
            </div>
            <div class="scope-mode-row">
              <button type="button" class="scope-mode-btn" :class="{ active: battleScopeMode === 'TOTAL_WAR' }" @click="setBattleScopeMode('TOTAL_WAR')">
                🔥 Tổng Lực
              </button>
              <button type="button" class="scope-mode-btn" :class="{ active: battleScopeMode === 'BORDER_1V1' }" @click="setBattleScopeMode('BORDER_1V1')">
                🤝 Thỏa Hiệp 1v1
              </button>
              <button type="button" class="scope-mode-btn" :class="{ active: battleScopeMode === 'CUSTOM' }" @click="setBattleScopeMode('CUSTOM')">
                🎛️ Tự Chọn Vùng
              </button>
            </div>
            <div class="scope-front-summary">
              <span class="sfs-side left">{{ battleScopePlan.summaryLeft }}</span>
              <b class="sfs-vs">⚔</b>
              <span class="sfs-side right">{{ battleScopePlan.summaryRight }}</span>
            </div>
            <div v-if="battleScopeMode === 'CUSTOM'" class="scope-custom-pickers">
              <div class="scp-group">
                <small>Phe 1 · {{ battleScopePlan.emp1Name }}:</small>
                <div class="scp-chips">
                  <button
                    v-for="ch in battleScopePlan.side1Chips"
                    :key="`s1_${ch.code}`"
                    type="button"
                    class="scp-chip"
                    :class="{ selected: ch.selected, anchor: ch.isAnchor }"
                    :disabled="!ch.allowed"
                    :title="ch.reason"
                    @click="toggleCustomScopeRegion(1, ch.code)"
                  >
                    {{ ch.isAnchor ? '📍' : (ch.selected ? '✓' : '+') }} {{ ch.label }}
                  </button>
                </div>
              </div>
              <div class="scp-group">
                <small>Phe 2 · {{ battleScopePlan.emp2Name }}:</small>
                <div class="scp-chips">
                  <button
                    v-for="ch in battleScopePlan.side2Chips"
                    :key="`s2_${ch.code}`"
                    type="button"
                    class="scp-chip"
                    :class="{ selected: ch.selected, anchor: ch.isAnchor }"
                    :disabled="!ch.allowed"
                    :title="ch.reason"
                    @click="toggleCustomScopeRegion(2, ch.code)"
                  >
                    {{ ch.isAnchor ? '📍' : (ch.selected ? '✓' : '+') }} {{ ch.label }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div v-if="isTrainingMode" class="quick-presets">
            <button class="fair-rand-btn" @click="drawRandomBorderMatchup(false)"><Dices :size="14" /> {{ t('cv.btnRandFair', { n: factionCount }) }}</button>
            <button @click="drawRandomBorderMatchup(true)"><Dices :size="14" /> 🎯 Random quanh {{ regionsByCode[selectedCodes[0]]?.short || 'Phe 1' }}</button>
          </div>
          </div>

          <!-- TAB PHỤ: GỘP ĐỘ KHÓ BOT, SỐ PHE, BẠN BÈ & CÀI ĐẶT PHÍM -->
          <div v-else key="SETTINGS" class="cfg-tab-pane">
          <!-- ĐỘ KHÓ BOT AI (HIỆN TRONG ĐẤU LUYỆN 100% BOT AI) -->
          <div v-if="isTrainingMode" class="selector-group bot-diff-group">
            <div class="bot-diff-head">
              <label>🎯 Độ Khó Bot AI (Đấu Luyện)</label>
              <span class="bot-diff-active" :style="{ color: activeBotDiffMeta.color }">{{ activeBotDiffMeta.icon }} {{ activeBotDiffMeta.label }} · {{ activeBotDiffMeta.viName }}</span>
            </div>
            <div class="bot-diff-row">
              <button
                v-for="lv in BOT_DIFFICULTY_LEVELS"
                :key="lv.id"
                type="button"
                class="bot-diff-btn"
                :class="{ active: botDifficulty === lv.id }"
                :style="{ '--dc': lv.color }"
                @click="setBotDifficulty(lv.id)"
              >
                <b>{{ lv.icon }} {{ lv.label }}</b>
                <small>{{ lv.viName }}</small>
              </button>
            </div>
            <small class="bot-diff-desc">{{ activeBotDiffMeta.desc }}</small>
          </div>

          <div v-if="isTrainingMode" class="selector-group">
            <label>{{ t('cv.numFactions') }}</label>
            <div class="btn-row five-col">
              <button v-for="n in [2, 3, 4, 5, 6]" :key="n" :class="{ active: factionCount === n }" @click="factionCount = n">
                <b>{{ n }} Phe</b>
                <small>{{ t('cv.mode' + n) }}</small>
              </button>
            </div>
          </div>

          <!-- PHÒNG ĐẤU TỰ DO CÙNG BẠN BÈ -->
          <div v-if="showFriendCoop || activeFreeWaitingRoom" class="selector-group friend-coop-box">
            <div class="ctrl-quick-head">
              <label>👥 {{ t('cv.friendCoopTitle') }}</label>
              <div style="display:flex;gap:6px;align-items:center">
                <button v-if="!activeFreeWaitingRoom" type="button" class="tiny-cfg-btn" :disabled="creatingFriendRoom" @click="createFreeFriendRoomNow">
                  + {{ t('cv.createFriendRoom') }}
                </button>
                <button v-else type="button" class="tiny-cfg-btn" @click="mp.leaveRoom()">{{ t('ranked.leave') }}</button>
                <button type="button" class="tiny-cfg-btn" @click="loadFreeFriends">{{ t('common.refresh') }}</button>
              </div>
            </div>

            <div v-if="activeFreeWaitingRoom" class="fc-room-info">
              <div class="fc-room-head">
                <span><b>{{ activeFreeWaitingRoom.name }}</b> (#{{ activeFreeWaitingRoom.code }}) · {{ activeFreeWaitingRoom.playerCount }}/{{ activeFreeWaitingRoom.maxPlayers }}</span>
              </div>
              <div class="fc-players">
                <div v-for="p in activeFreeWaitingRoom.players" :key="p.userId" class="fc-player-row">
                  <span>
                    <b>{{ p.displayName }}</b>
                    <small v-if="p.userId === activeFreeWaitingRoom.hostUserId"> (👑)</small>
                  </span>
                  <select
                    v-if="p.userId === auth.user?.id"
                    :value="p.regionCode"
                    class="fc-region-sel"
                    @change="mp.selectRegion($event.target.value); setSlotRegion(0, $event.target.value)"
                  >
                    <option v-for="r in regionsList" :key="r.code" :value="r.code">{{ r.name }}</option>
                  </select>
                  <span v-else class="fc-region-tag">{{ regionsByCode[p.regionCode]?.name || p.regionCode }}</span>
                </div>
              </div>
              <button
                v-if="isFreeRoomHost"
                type="button"
                class="button button-primary button-full"
                style="margin-top:6px"
                @click="startFreeFriendRoomBattle"
              >
                <Swords :size="16" /> {{ t('cv.startWithFriends') }}
              </button>
              <small v-else class="fc-wait-note">{{ t('cv.waitHostStart') }}</small>
            </div>

            <div class="fc-friends-list">
              <small v-if="loadingFriends">{{ t('common.loading') }}...</small>
              <small v-else-if="!freeFriends.length" class="fc-wait-note">{{ t('cv.noFriendsYet') }}</small>
              <div v-for="fr in freeFriends" :key="fr.userId" class="fc-friend-chip">
                <span>
                  <i class="fc-dot" :class="{ on: fr.isOnline }" />
                  <b>{{ fr.displayName }}</b>
                </span>
                <button
                  type="button"
                  class="tiny-cfg-btn"
                  :disabled="!fr.isOnline && !fr.isBot"
                  @click="ensureAndInviteFriend(fr)"
                >
                  {{ t('ranked.invite') }}
                </button>
              </div>
            </div>
          </div>

          <!-- CHỌN 3 KIỂU ĐIỀU KHIỂN -->
          <div v-if="controlMode !== 'AI_VS_AI'" class="selector-group ctrl-quick-box">
            <div class="ctrl-quick-head">
              <label>{{ t('cv.ctrlMode') }}</label>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                <button
                  v-if="isTrainingMode"
                  type="button"
                  class="tiny-cfg-btn"
                  :class="{ active: controlMode === 'PVP_2P' }"
                  @click="controlMode = controlMode === 'PVP_2P' ? 'PVE_1P' : 'PVP_2P'"
                >
                  👥 {{ controlMode === 'PVP_2P' ? 'Đang bật 2P chung máy' : '2P chung máy' }}
                </button>
                <button class="tiny-cfg-btn" @click="showControlSetup = true"><Sliders :size="12" /> {{ t('cv.btnCustomize') }}</button>
              </div>
            </div>
            <div class="ctrl-player-row">
              <span>🔴 P1:</span>
              <div class="preset-pills">
                <button
                  v-for="p in Object.values(CONTROL_PRESETS)"
                  :key="p.id"
                  :class="{ active: controlProfiles.F1?.preset === p.id }"
                  @click="setQuickPreset('F1', p.id)"
                >{{ p.short }}</button>
                <span v-if="controlProfiles.F1?.preset === 'CUSTOM'" class="custom-tag">{{ t('cv.customTag') }}</span>
              </div>
            </div>
            <div v-if="controlMode === 'PVP_2P'" class="ctrl-player-row">
              <span>🔵 P2:</span>
              <div class="preset-pills">
                <button
                  v-for="p in Object.values(CONTROL_PRESETS)"
                  :key="p.id"
                  :class="{ active: controlProfiles.F2?.preset === p.id }"
                  @click="setQuickPreset('F2', p.id)"
                >{{ p.short }}</button>
                <span v-if="controlProfiles.F2?.preset === 'CUSTOM'" class="custom-tag">{{ t('cv.customTag') }}</span>
              </div>
            </div>
          </div>
          </div>
          </Transition>
        </article>
      </section>

      <!-- KHU VỰC THÔNG TIN GỘP GỌN THEO TAB (TÌNH HÌNH PHÒNG · THÀNH & TƯỚNG · LỊCH SỬ RIÊNG CỦA MAP NÀY) -->
      <section class="panel unified-info-hub">
        <div class="uih-tabs">
          <button type="button" :class="{ active: lobbyInfoTab === 'INTEL' }" @click="lobbyInfoTab = 'INTEL'">
            📊 Tình Hình Phòng
            <small v-if="mp.worldLiveBattles.length" class="live-tab-badge">🔴 {{ mp.worldLiveBattles.length }}</small>
            <small v-else-if="worldEliminatedRegions.length">({{ 22 - worldEliminatedRegions.length }}/22)</small>
          </button>
          <button type="button" :class="{ active: lobbyInfoTab === 'FORCES' }" @click="lobbyInfoTab = 'FORCES'">
            🏯 Thành &amp; Võ Tướng <small>({{ selectedParticipants.length }})</small>
          </button>
          <button type="button" :class="{ active: lobbyInfoTab === 'HISTORY' }" @click="lobbyInfoTab = 'HISTORY'">
            📜 Lịch Sử {{ activeWorld ? `Map #${String(activeWorld.worldNumber).padStart(2, '0')}` : 'Mùa Này' }}
            <small>({{ activeWorldBattles.length }})</small>
          </button>
        </div>

        <!-- TAB 1: TÌNH HÌNH PHÒNG (TRẬN ĐANG ĐÁNH LIVE + VÀO XEM · TOP 1 ĐẤT ĐAI · KHU VỰC BỊ LOẠI · CHIẾN BÁO) -->
        <div v-if="lobbyInfoTab === 'INTEL'" class="uih-body">
          <!-- CÁC TRẬN GIAO TRANH ĐANG DIỄN RA TRỰC TIẾP TRONG MAP NÀY (CÓ THỂ VÀO XEM!) -->
          <div v-if="activeWorld && activeWorld.mode !== 'SOLO_BOT'" class="live-battles-panel">
            <div class="lbp-head">
              <b>🔥 Trận Đang Giao Tranh Trong Map #{{ String(activeWorld.worldNumber).padStart(2, '0') }} ({{ mp.worldLiveBattles.length }})</b>
              <small>Các thế lực đang đánh nhau không thể bị mời chồng · Bấm <b>Vào Xem</b> để quan chiến trực tiếp</small>
            </div>
            <div v-if="mp.worldLiveBattles.length" class="lbp-grid">
              <article v-for="lb in mp.worldLiveBattles" :key="lb.id" class="lbp-card" :class="lb.kind.toLowerCase()">
                <div class="lbp-top">
                  <span class="lbp-tag">
                    {{ lb.kind === 'PVP' ? '🔥 PvP Trực Tiếp' : lb.kind === 'PLAYER_VS_AI' ? '⚔️ Lãnh Chúa Công Thành' : '🤖 Chiến Sự Biên Giới' }}
                  </span>
                  <small>⏱ {{ Math.floor(lb.elapsedSec / 60) }}p{{ String(lb.elapsedSec % 60).padStart(2, '0') }}s</small>
                </div>
                <div class="lbp-match">
                  <b>{{ lb.attackerName }} <small>({{ localizeRegion(lb.attackerRegionCode, lb.attackerRegionCode) }})</small></b>
                  <span class="lbp-vs">⚔</span>
                  <b>{{ lb.defenderName }} <small>({{ localizeRegion(lb.targetRegionCode || lb.defenderRegionCode, lb.defenderRegionCode) }})</small></b>
                </div>
                <div class="lbp-bar-wrap">
                  <div class="lbp-bar">
                    <div class="lbp-bar-fill" :style="{ width: `${lb.progressPct}%` }" />
                  </div>
                  <small>{{ lb.statusText }} · {{ lb.progressPct }}%</small>
                </div>
                <button type="button" class="lbp-watch-btn" @click="spectateLiveWorldBattle(lb)">
                  👁️ Vào Xem Trận
                </button>
              </article>
            </div>
            <small v-else class="wib-empty">Đang điều quân áp sát biên giới... Các trận giao tranh mới trong phòng sẽ sớm bùng nổ!</small>
          </div>
          <div v-if="activeWorld" class="wh-intel-grid">
            <div class="wh-intel-box top1">
              <div class="wib-head">
                <b>🏆 Top Đất Đai Trong Phòng</b>
                <small>{{ 22 - worldEliminatedRegions.length }}/22 khu vực còn lại</small>
              </div>
              <div v-if="worldTopEmpires.length" class="wib-top-list">
                <div v-for="emp in worldTopEmpires" :key="emp.empireCode" class="wib-top-row" :class="{ first: emp.rank === 1 }">
                  <span class="wib-rank">{{ emp.rank === 1 ? '👑 #1' : emp.rank === 2 ? '🥈 #2' : '🥉 #3' }}</span>
                  <span class="wib-dot" :style="{ background: emp.color }" />
                  <span class="wib-who">
                    <b>{{ emp.lordName || emp.regionName }}</b>
                    <small v-if="emp.lordName">({{ emp.regionName }})</small>
                  </span>
                  <span class="wib-land"><b>{{ emp.weightedRegions }}/22</b> <small>({{ emp.sharePct }}%)</small></span>
                </div>
                <small v-if="worldTopEmpires[0]?.conqueredNames?.length" class="wib-conq-line">
                  🚩 Top 1 đã chiếm: <b>{{ worldTopEmpires[0].conqueredNames.join(', ') }}</b>
                </small>
              </div>
              <small v-else class="wib-empty">Đang khởi tạo bản đồ 22 vùng...</small>
            </div>

            <div class="wh-intel-box elim">
              <div class="wib-head">
                <b>☠️ Khu Vực Đã Bị Loại ({{ worldEliminatedRegions.length }})</b>
                <small>Mất toàn bộ lãnh thổ</small>
              </div>
              <div v-if="worldEliminatedRegions.length" class="wib-elim-chips">
                <span
                  v-for="el in worldEliminatedRegions"
                  :key="el.regionCode"
                  class="wib-elim-chip"
                  :title="el.conqueredByName ? `Bị ${el.conqueredByLordName || el.conqueredByName} chiếm` : 'Đã bị loại'"
                >
                  ☠️ <b>{{ el.regionName }}</b>
                  <small v-if="el.lordName">· {{ el.lordName }}</small>
                </span>
              </div>
              <small v-else class="wib-empty">Chưa có khu vực nào bị loại — cả 22 vùng vẫn đang tranh bá!</small>
            </div>

            <div class="wh-intel-box feed">
              <div class="wib-head">
                <b>📜 Vùng Đất Bị Chiếm &amp; Chiến Báo</b>
                <small>{{ worldLiveEvents.length }} sự kiện gần nhất</small>
              </div>
              <div v-if="worldLiveEvents.length" class="wib-feed-list">
                <div v-for="ev in worldLiveEvents.slice(0, 6)" :key="ev.id" class="wib-feed-item" :class="ev.kind">
                  <span>{{ ev.text }}</span>
                  <small v-if="ev.timeStr">{{ ev.timeStr }}</small>
                </div>
              </div>
              <small v-else class="wib-empty">Chưa có vùng đất nào đổi chủ trong Chiến Khu này.</small>
            </div>
          </div>

          <MatchupIntelCard
            :report="preBattleReport"
            :can-apply-coalition="true"
            :can-auto-balance="factionCount >= 3"
            @apply-coalition="applyCoalitionSuggestion"
            @auto-balance="applyAutoBalancedTeams(2)"
          />
        </div>

        <!-- TAB 2: XEM TRƯỚC THÀNH TRÌ, BUFF LỊCH SỬ & VÕ TƯỚNG -->
        <div v-else-if="lobbyInfoTab === 'FORCES'" class="participants-grid">
          <article v-for="p in selectedParticipants" :key="p.regionCode" class="panel faction-box" :style="{ '--fc': p.color }">
            <header>
              <span>
                <i />
                <b>{{ p.regionName }}</b>
                <em class="ctrl-tag">{{ p.roleTag }}</em>
                <select v-if="isTrainingMode" v-model="slotTeams[p.slotIdx]" class="team-select" :title="t('cv.teamSelTip')">
                  <option value="FFA">{{ t('cv.optFfa') }}</option>
                  <option value="TEAM_1">{{ t('cv.team1') }}</option>
                  <option value="TEAM_2">{{ t('cv.team2') }}</option>
                  <option value="TEAM_3">{{ t('cv.team3') }}</option>
                </select>
              </span>
              <small>{{ t('cv.wins') }} {{ p.record?.wins || 0 }} · {{ t('cv.milScore') }}: <b class="gold-num">★{{ p.legacy.score }}</b></small>
            </header>

            <div class="legacy-row">
              <span class="legacy-lbl"><Award :size="13" /> {{ t('cv.legacyLbl') }}</span>
              <template v-if="p.legacy.active.length">
                <span v-for="m in p.legacy.active" :key="m.code" class="legacy-pill" :title="m.desc">{{ m.icon }} {{ m.name }}</span>
              </template>
              <span v-else class="legacy-none">{{ t('cv.legacyNone', { score: REGION_LEGACY_MILESTONES[0].minScore, icon: REGION_LEGACY_MILESTONES[0].icon, name: REGION_LEGACY_MILESTONES[0].name }) }}</span>
            </div>

            <div class="cities-preview">
              <span v-for="c in p.citiesPreview" :key="c.code || c.id" class="city-tag" :data-tier="c.tierInfo.tier">
                {{ c.tierInfo.icon }} {{ c.ten }} <small>{{ c.tierInfo.defaultTroops }} · +{{ c.tierInfo.regenPerSec }}/s</small>
              </span>
            </div>

            <div class="mini-gens">
              <span v-for="g in p.record?.generals || []" :key="g.role" :data-status="g.status.toLowerCase()" :title="`${g.name}: ${GENERAL_GARRISON_BUFFS[g.role]?.summary}`">
                {{ bootstrap.generalsCatalog[g.role]?.badge }} {{ localizeGeneralRole(g.role, 'prebattle', g.title) }}
                <em class="h-row"><Heart v-for="n in 2" :key="n" :size="9" :class="{ lost: n > g.lives }" /></em>
                <button v-if="g.status === 'BAT_SONG'" class="ransom-mini" @click="ransomGeneral(p.regionCode, g.role)">{{ t('cv.ransomBtn') }}</button>
              </span>
            </div>
          </article>
        </div>

        <!-- TAB 3: LỊCH SỬ RIÊNG CỦA MAP HIỆN TẠI (KHÔNG TRỘN LỊCH SỬ CŨ CỦA MAP KHÁC!) -->
        <div v-else class="uih-body">
          <div class="map-hist-head">
            <small>Chỉ hiển thị các trận giao tranh diễn ra trong <b>{{ activeWorld ? `Map #${String(activeWorld.worldNumber).padStart(2, '0')}` : 'Mùa giải hiện tại' }}</b>.</small>
            <button type="button" class="tiny-cfg-btn" @click="showPersonalArchive = true">🏆 Xem Kỷ Lục &amp; Lịch Sử Cá Nhân Tổng</button>
          </div>
          <div v-if="activeWorldBattles.length" class="history-list">
            <article v-for="b in activeWorldBattles" :key="b.id" class="history-item">
              <div class="mhi-top">
                <small>{{ b.at }}</small>
                <span class="mhi-tag">{{ b.modeTag }}</span>
              </div>
              <div class="mhi-result"><b>{{ b.matchLine }}</b></div>
              <p v-if="b.landOwnershipText" class="score-line">🚩 {{ b.landOwnershipText }}</p>
            </article>
          </div>
          <p v-else class="empty-hist">Map này vừa khởi tạo — chưa có trận giao tranh nào kết thúc!</p>
        </div>
      </section>

      <!-- CẢNH BÁO TƯỚNG TỬ TRẬN TRƯỚC KHI XUẤT QUÂN -->
      <div v-if="fallenAppointedHeroes.length" class="fallen-lobby-alert">
        <span>
          🕯️ <b>{{ fallenAppointedHeroes.length }} võ tướng đang Tử Trận</b>
          ({{ fallenAppointedHeroes.map((h) => h.name).join(', ') }}) sẽ <b>không ra trận</b>!
          Vào <b>Quân Doanh</b> dùng {{ REVIVE_ELIXIR_META.icon }} <b>{{ REVIVE_ELIXIR_META.name }}</b> để hồi sinh hoặc đổi tướng khác lên chức vụ.
        </span>
      </div>

      <!-- THANH XUẤT QUÂN DÍNH DƯỚI ĐÁY RIÊNG CHO ĐIỆN THOẠI (LUÔN THẤY NÚT ĐÁNH KHÔNG CẦN LƯỚT!) -->
      <div class="mobile-sticky-launch">
        <div class="msl-pair">
          <small>{{ isFactionLocked ? '🔒 Đấu Tự Do' : '🎯 Đấu Luyện' }}</small>
          <b>{{ selectedParticipants.map((p) => p.short).join(' ⚔ ') }}</b>
        </div>
        <button type="button" class="start-btn-aurora msl-btn" @click="startBattle">
          <Swords :size="16" /> {{ t('cv.btnStart') }}
        </button>
      </div>
    </template>

    <!-- FULLSCREEN REAL-TIME BATTLE -->
    <template v-else-if="stage === 'BATTLE' && battleConfig">
      <ConquestBattleCanvas
        :key="battleKey"
        :config="battleConfig"
        :generals-catalog="bootstrap.generalsCatalog"
        :control-profiles="controlProfiles"
        :online-ctx="battleOnlineCtx"
        :session-meta="battleSessionMeta"
        :initial-snapshot="resumeSnapshot"
        @update-controls="updateControlProfiles"
        @hero-fallen="handleHeroFallenInBattle"
        @match-recorded="(r) => { recordMatchHistoryOnce(r); if (!props.campaignStage) reportLocalSeasonOnce(r); }"
        @match-end="onMatchEnd"
        @exit="handleExitBattleCanvas"
      />
    </template>

    <!-- RESULT -->
    <template v-else-if="stage === 'RESULT' && lastResult">
      <section class="panel result-card">
        <Crown :size="46" class="gold-crown" />
        <span class="eyebrow">{{ t('cv.resEyebrow', { c: lastResult.totalCities, m: Math.floor(lastResult.elapsed / 60), s: lastResult.elapsed % 60 }) }}</span>
        <h2>{{ t('cv.resVictory', { name: lastResult.winnerName }) }}</h2>

        <div v-if="campaignOutcome" class="campaign-outcome-box" :class="campaignOutcome.won ? 'win' : 'lose'">
          <template v-if="campaignOutcome.won">
            <h3>{{ t('cv.campWin', { name: campaignOutcome.stage.name }) }} ({{ '★'.repeat(campaignOutcome.stars) }}{{ '☆'.repeat(3 - campaignOutcome.stars) }})</h3>
            <p>
              {{ t('cv.reward') }} <b>+{{ campaignOutcome.earnedGold.toLocaleString() }} {{ t('cv.gold') }}</b>
              <span v-if="!campaignOutcome.isFirstClear"> ({{ t('cv.replayBonus') }})</span>
              · {{ t('cv.currentGold') }} <b>{{ campaignOutcome.totalGold.toLocaleString() }} {{ t('cv.gold') }}</b>.
            </p>
            <p v-if="campaignOutcome.isFirstClear && campaignOutcome.nextStage">
              {{ t('cv.unlockedNext') }} <b>{{ campaignOutcome.nextStage.name }}</b>!
            </p>
            <p v-else-if="campaignOutcome.isFirstClear && !campaignOutcome.nextStage">
              {{ t('cv.allCleared') }}
            </p>
          </template>
          <template v-else>
            <h3>{{ t('cv.campLose', { name: campaignOutcome.stage.name }) }}</h3>
            <p>
              {{ t('cv.campLoseTip') }}
              {{ t('cv.campLoseTip2') }}
            </p>
            <p v-if="campaignOutcome.canAffordAny" class="hint-gold">
              {{ t('cv.canUpgradeTip', { gold: campaignOutcome.totalGold.toLocaleString() }) }}
            </p>
          </template>
        </div>

        <div v-if="lastResult.matchFallenHeroes?.length" class="result-fallen-box">
          <h4>🕯️ Võ Tướng Tử Trận Trong Trận ({{ lastResult.matchFallenHeroes.length }})</h4>
          <p>
            <b>{{ lastResult.matchFallenHeroes.map((h) => h.name).join(', ') }}</b> đã tử trận và sẽ <b>vắng mặt ở trận sau</b>.
            Hãy vào <b>Quân Doanh → Dược Đường</b> dùng {{ REVIVE_ELIXIR_META.icon }} <b>{{ REVIVE_ELIXIR_META.name }}</b> để hồi sinh (hoặc đổi tướng dự bị ra trận)!
          </p>
        </div>
        <div v-else-if="lastResult.savedLivingOnSurrender > 0" class="result-saved-box">
          <h4>🛡️ Rút Lui Bảo Toàn Danh Tướng</h4>
          <p>Đầu hàng kịp thời đã bảo toàn toàn bộ <b>{{ lastResult.savedLivingOnSurrender }} võ tướng</b> an toàn rút về Quân Doanh!</p>
        </div>

        <div v-if="matchSummaryStats" class="match-summary-card">
          <div class="ms-head">
            <span class="eyebrow">{{ t('cv.sumEyebrow') }}</span>
            <div v-if="matchSummaryStats.newRecords?.length" class="record-badges">
              <span v-for="rec in matchSummaryStats.newRecords" :key="rec" class="record-pill">
                {{ t('cv.newRecord', { rec }) }}
              </span>
            </div>
          </div>

          <!-- KHỐI ĐÁNH GIÁ C/B/A/S/SS/SSS + RANK & ĐIỂM TINH ANH -->
          <div v-if="matchSummaryStats.performance" class="grade-rank-showcase">
            <div class="grade-emblem-box">
              <div
                class="grade-seal"
                :data-grade="matchSummaryStats.performance.grade"
              >
                {{ matchSummaryStats.performance.grade }}
              </div>
              <div class="grade-copy">
                <b>{{ getGradeMeta(matchSummaryStats.performance.grade).title }}</b>
                <small>{{ matchSummaryStats.performance.score }}/100 {{ t('cv.perfPts') }}</small>
              </div>
            </div>

            <div v-if="matchSummaryStats.isRanked && matchSummaryStats.rankUpdate" class="rank-delta-box">
              <div class="rd-top">
                <RankBadge
                  :tier="matchSummaryStats.rankUpdate.rankTier"
                  :stars="matchSummaryStats.rankUpdate.rankStars"
                  :size="54"
                  compact
                />
                <div class="rd-deltas">
                  <span
                    class="star-delta-pill"
                    :class="matchSummaryStats.rankUpdate.starsDelta > 0 ? 'gain' : matchSummaryStats.rankUpdate.starsDelta < 0 ? 'loss' : 'keep'"
                  >
                    {{
                      matchSummaryStats.rankUpdate.starsDelta > 0
                        ? `+${matchSummaryStats.rankUpdate.starsDelta} ★`
                        : matchSummaryStats.rankUpdate.starsDelta < 0
                          ? `${matchSummaryStats.rankUpdate.starsDelta} ★`
                          : t('cv.protectedStar')
                    }}
                  </span>
                  <span v-if="matchSummaryStats.rankUpdate.promoted" class="promo-tag">{{ t('cv.promoted') }}</span>
                  <span v-if="matchSummaryStats.rankUpdate.bonusStarsFromPoints > 0" class="bonus-star-tag">
                    +{{ matchSummaryStats.rankUpdate.bonusStarsFromPoints }}★ {{ t('cv.bonus1k') }}
                  </span>
                </div>
              </div>

              <div class="elite-bar-wrap">
                <div class="eb-labels">
                  <span>{{ t('cv.rankPts') }} <b class="gain-txt">+{{ matchSummaryStats.rankUpdate.pointsDelta }}</b></span>
                  <b>{{ matchSummaryStats.rankUpdate.rankPoints }} / {{ POINTS_PER_BONUS_STAR }}</b>
                </div>
                <div class="eb-track">
                  <div
                    class="eb-fill"
                    :style="{ width: `${Math.min(100, Math.round((matchSummaryStats.rankUpdate.rankPoints / POINTS_PER_BONUS_STAR) * 100))}%` }"
                  />
                </div>
              </div>
            </div>
          </div>
          <div class="ms-grid">
            <div><span>{{ t('cv.mKills') }}</span><b>{{ matchSummaryStats.troopsKilled.toLocaleString('vi-VN') }}</b></div>
            <div><span>{{ t('cv.mSiege') }}</span><b>{{ matchSummaryStats.siegeKilled.toLocaleString('vi-VN') }}</b></div>
            <div><span>{{ t('cv.mCities') }}</span><b>{{ matchSummaryStats.citiesCaptured }}</b></div>
            <div><span>{{ t('cv.mLost') }}</span><b class="loss-num">{{ matchSummaryStats.troopsLost.toLocaleString('vi-VN') }}</b></div>
          </div>

          <div v-if="matchSummaryStats.meritReward" class="merit-reward-box">
            <div class="mr-head">
              <div class="mr-title">
                <span class="mr-eyebrow">CHIẾN TÍCH THỰC CHIẾN</span>
                <b>{{ matchSummaryStats.meritReward.featTitle }} · {{ matchSummaryStats.meritReward.featScore }}/100đ</b>
              </div>
              <span class="mr-time-tag" :class="matchSummaryStats.meritReward.timeTone">
                {{ matchSummaryStats.meritReward.timeTag }}
              </span>
            </div>
            <div class="mr-pills">
              <span class="mr-pill gold">+{{ matchSummaryStats.meritReward.goldGain }} Vàng</span>
              <span class="mr-pill merit">+{{ matchSummaryStats.meritReward.meritGain }} Công Huân</span>
              <span class="mr-pill scroll">+{{ matchSummaryStats.meritReward.scrollGain }} Binh Pháp</span>
            </div>
            <small class="mr-cap-note">
              Hạn mức Công Huân hôm nay: <b>{{ matchSummaryStats.meritReward.dailyMeritEarned }}/{{ matchSummaryStats.meritReward.dailyMeritCap }}</b>
              <template v-if="matchSummaryStats.meritReward.meritCapHit"> · Đã qua mốc 100% (nhận 35% chống cày vô hạn)</template>
            </small>
          </div>
        </div>

        <div v-if="lastResult.newlyUnlocked?.length" class="unlocked-banner">
          {{ t('cv.newLegacy') }} {{ lastResult.newlyUnlocked.join(' · ') }}
        </div>

        <div class="res-grid">
          <article v-for="f in lastResult.factions" :key="f.id" :style="{ '--fc': f.color }">
            <h4>{{ f.name }} <small v-if="f.won">{{ t('cv.fWon') }}</small><small v-else-if="f.surrendered">{{ t('cv.fSurr') }}</small></h4>
            <p>{{ t('cv.fCaptured') }} <b>{{ f.citiesCaptured }}</b> · {{ t('cv.fBandits') }} <b>{{ f.banditsCleared || 0 }}</b> · {{ t('cv.fDefeated') }} <b>{{ f.enemyTroopsDefeated }}</b> · {{ t('cv.fCapitals') }}: <b>{{ f.bigCitiesHeld }}</b></p>
            <p class="score-gain">⭐ {{ t('cv.fScore') }} <b>{{ f.prevScore }} → {{ f.nextScore }} (+{{ f.militaryScoreGain }}{{ t('histExtra.ptsShort') }})</b></p>
            <small>{{ t('cv.fReserve') }} <b>+{{ f.nextReserve }} {{ t('cv.troops') }}</b></small>
          </article>
        </div>

        <div class="res-actions">
          <template v-if="campaignOutcome">
            <button v-if="!campaignOutcome.won" class="button button-primary" @click="replayCampaignStage">
              <RotateCcw :size="16" /> {{ t('cv.replayStage') }}
            </button>
            <button
              class="button"
              :class="campaignOutcome.won ? 'button-primary' : 'button-secondary'"
              @click="emit('open-lobby')"
            >
              {{ campaignOutcome.won ? t('cv.backCamp') : t('cv.backUpgrade') }}
            </button>
            <button v-if="campaignOutcome.won" class="button button-secondary" @click="replayCampaignStage">
              <RotateCcw :size="16" /> {{ t('cv.retryStage') }}
            </button>
          </template>
          <template v-else>
            <button class="button button-primary" @click="stage = 'LOBBY'">{{ t('cv.back22') }}</button>
            <button class="button button-secondary" @click="recordToChronicle"><ScrollText :size="16" /> {{ t('cv.btnChronicle') }}</button>
          </template>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.conquest-page{display:grid;gap:14px}
.campaign-outcome-box{width:min(680px,100%);margin:6px auto 12px;padding:14px 18px;border-radius:12px;border:1px solid;text-align:center;display:grid;gap:6px}
.campaign-outcome-box.win{border-color:rgba(110,196,146,.5);background:rgba(52,132,86,.16);color:#d7f5e3}
.campaign-outcome-box.lose{border-color:rgba(218,96,86,.5);background:rgba(166,54,46,.16);color:#fad0cc}
.campaign-outcome-box h3{margin:0;font-size:1.08rem}
.campaign-outcome-box p{margin:0;font-size:.88rem;line-height:1.45}
.campaign-outcome-box .hint-gold{color:#f6d98c}
.match-summary-card{width:min(680px,100%);margin:0 auto 12px;padding:14px 16px;border-radius:12px;border:1px solid rgba(216,174,98,.34);background:rgba(24,19,13,.88);display:grid;gap:10px}
.ms-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.record-badges{display:flex;flex-wrap:wrap;gap:6px}
.record-pill{padding:3px 10px;border-radius:99px;font-size:.74rem;font-weight:800;color:#21170a;background:linear-gradient(135deg,#f7dc94,#d49c3d);box-shadow:0 0 12px rgba(240,207,123,.45)}
.ms-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.ms-grid>div{padding:9px;border-radius:8px;border:1px solid rgba(216,174,98,.18);background:rgba(255,255,255,.025);text-align:center}
.ms-grid span{display:block;font-size:.72rem;color:#b2a38a}
.ms-grid b{font-size:1.15rem;color:#f4e2b8}
.ms-grid b.loss-num{color:#f2a199}
.grade-rank-showcase{display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:center;padding:12px 14px;border-radius:11px;border:1px solid rgba(245,184,95,.32);background:linear-gradient(135deg,rgba(36,24,15,.85),rgba(19,17,28,.9))}
.grade-emblem-box{display:flex;align-items:center;gap:12px;padding-right:14px;border-right:1px solid rgba(255,255,255,.1)}
.grade-seal{min-width:68px;height:68px;padding:0 10px;border-radius:16px;display:grid;place-items:center;font:900 28px/1 Georgia,"Segoe UI",serif;letter-spacing:.03em;border:2px solid rgba(255,255,255,.35);color:#f8fafc;background:linear-gradient(145deg,#475569,#1e293b);animation:gradePop .38s cubic-bezier(.2,1.3,.4,1)}
.grade-seal[data-grade='B']{border-color:#4ade80;background:linear-gradient(145deg,#16a34a,#14532d)}
.grade-seal[data-grade='A']{border-color:#7dd3fc;background:linear-gradient(145deg,#0284c7,#1e3a8a);box-shadow:0 0 16px rgba(56,189,248,.35)}
.grade-seal[data-grade='S']{border-color:#e9d5ff;background:linear-gradient(145deg,#a855f7,#581c87);box-shadow:0 0 22px rgba(168,85,247,.55)}
.grade-seal[data-grade='SS']{border-color:#fed7aa;background:linear-gradient(145deg,#f97316,#991b1b);box-shadow:0 0 26px rgba(249,115,22,.62)}
.grade-seal[data-grade='SSS']{color:#1c1204;border-color:#fef9c3;background:linear-gradient(135deg,#fef08a,#f59e0b 52%,#fb7185);box-shadow:0 0 32px rgba(253,224,71,.78)}
@keyframes gradePop{0%{transform:scale(.55) rotate(-8deg);opacity:0}100%{transform:scale(1) rotate(0);opacity:1}}
.grade-copy{text-align:left;display:grid;gap:3px}
.grade-copy b{font-size:1rem;color:#fef3c7}
.grade-copy small{font-size:.78rem;color:#cbd5e1}
.rank-delta-box{display:grid;gap:8px;min-width:0}
.rd-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.rd-deltas{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.star-delta-pill{padding:4px 11px;border-radius:99px;font-size:.82rem;font-weight:900}
.star-delta-pill.gain{color:#052e16;background:linear-gradient(135deg,#86efac,#22c55e)}
.star-delta-pill.loss{color:#fee2e2;background:rgba(220,38,38,.35);border:1px solid rgba(248,113,113,.5)}
.star-delta-pill.keep{color:#e2e8f0;background:rgba(148,163,184,.22);border:1px solid rgba(203,213,225,.3)}
.promo-tag{padding:3px 9px;border-radius:99px;font-size:.72rem;font-weight:900;color:#1c1204;background:linear-gradient(135deg,#fef08a,#f59e0b)}
.bonus-star-tag{padding:3px 8px;border-radius:99px;font-size:.71rem;font-weight:800;color:#e9d5ff;background:rgba(168,85,247,.25);border:1px solid rgba(192,132,252,.45)}
.elite-bar-wrap{display:grid;gap:4px}
.eb-labels{display:flex;justify-content:space-between;font-size:.74rem;color:#cbd5e1}
.gain-txt{color:#fde047}
.eb-track{height:7px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
.eb-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,#f59e0b,#fde047,#38bdf8);transition:width .35s ease}
@media (max-width:640px){.grade-rank-showcase{grid-template-columns:1fr}.grade-emblem-box{border-right:0;border-bottom:1px solid rgba(255,255,255,.1);padding-right:0;padding-bottom:10px}}
.cq-hero{display:flex;justify-content:space-between;align-items:center;gap:18px;padding:22px 24px;border-top:3px solid #52cc99;background:radial-gradient(circle at 86% 14%,rgba(56,173,130,.24),transparent 42%),radial-gradient(circle at 12% 85%,rgba(230,180,82,.16),transparent 42%),linear-gradient(148deg,#162629,#151c29 56%,#121622)}
.cq-hero h1{margin:4px 0 8px;color:#fce7ad;font:700 clamp(24px,2.8vw,34px) var(--font-display);letter-spacing:.02em}
.cq-hero p{margin:0;max-width:800px;color:#c3d0dc;line-height:1.52;font-size:.88rem}
.hero-btns{display:flex;gap:8px;flex-wrap:wrap}

.guide-backdrop{position:fixed;inset:0;z-index:130;background:#070604dd;display:grid;place-items:center;padding:16px}
.guide-modal{width:min(980px,100%);max-height:92vh;overflow:auto;padding:22px;border:1px solid #a88747;display:grid;gap:14px}
.guide-modal>header{display:flex;justify-content:space-between;align-items:center}
.guide-modal h2{margin:3px 0 0;color:#f5e1b6;font:700 1.3rem "Segoe UI",Inter,system-ui,sans-serif}
.icon-close{border:1px solid #63533a;background:#241d15;color:#f5e1b8;border-radius:9px;padding:7px;cursor:pointer;display:grid}
.guide-body{display:grid;gap:12px}
.guide-body article{padding:14px;border:1px solid #4c402d;border-radius:12px;background:#14110d;display:grid;gap:8px}
.guide-body h3{margin:0;color:#f0d696;font-size:.98rem}
.guide-body ul{margin:0;padding-left:18px;display:grid;gap:5px;color:#d6c8ad;font-size:.82rem;line-height:1.45}
.trait-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:.77rem;color:#e2d4b8}
.trait-grid span{padding:8px 10px;border-radius:9px;background:#1d1711;border:1px solid #493d2b;line-height:1.4}

.lobby-top-grid{display:grid;grid-template-columns:1.28fr 1fr;gap:14px;align-items:start}
.revamped-deck{align-items:stretch}
.deck-map-col{display:grid;gap:12px;align-content:start}
.deck-slot-bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:10px 14px;border-radius:12px;border:1px solid rgba(56,189,248,.28);background:linear-gradient(135deg,rgba(15,28,44,.92),rgba(13,18,30,.95))}
.dsb-label{display:inline-flex;align-items:center;gap:6px;font-size:.78rem;font-weight:700;color:#bae6fd}
.deck-config-col{padding:16px 18px;display:grid;gap:12px;align-content:start;border-radius:14px;border:1px solid rgba(125,211,252,.25);border-top:2px solid #38bdf8;background:radial-gradient(circle at 92% 8%,rgba(56,189,248,.14),transparent 36%),radial-gradient(circle at 8% 92%,rgba(245,158,11,.12),transparent 38%),linear-gradient(160deg,rgba(17,24,39,.95),rgba(11,15,25,.97));box-shadow:0 16px 36px rgba(0,0,0,.45)}
.cfg-head-ico{color:#38bdf8}
.map-card,.config-card{padding:16px 18px;display:grid;gap:12px}
.map-card>header,.config-card>header{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.map-card h2,.config-card h2{margin:2px 0 0;color:#f8fafc;font:800 1.15rem "Segoe UI",Inter,system-ui,sans-serif;display:inline-flex;align-items:center;gap:7px}

.slot-indicator{display:flex;gap:6px;flex-wrap:wrap}
.slot-indicator button{padding:5px 10px;border-radius:8px;border:1px solid rgba(148,163,184,.28);border-left:3px solid var(--sc);background:rgba(15,23,42,.82);color:#e2e8f0;font-size:.74rem;font-weight:600;cursor:pointer;transition:all .16s ease}
.slot-indicator button:hover{border-color:#7dd3fc;transform:translateY(-1px)}
.slot-indicator button.active{border-color:#fde047;background:linear-gradient(135deg,rgba(250,204,21,.22),rgba(234,179,8,.1));color:#fef08a;font-weight:800;box-shadow:0 0 12px rgba(250,204,21,.22)}

.svg-map-wrap{border-radius:4px 14px 4px 14px;border:1px solid rgba(226,188,114,.32);background:radial-gradient(circle at 50% 45%,#1d2738,#0e131e);padding:8px}
.territory-svg{width:100%;height:auto;max-height:360px;display:block}
.map-region{cursor:pointer}
.map-region polygon{transition:fill-opacity .15s ease,stroke-width .15s ease}
.map-region:hover polygon{fill-opacity:.85;stroke:#fff1b8}
.map-lbl{fill:#fff5de;font:700 2.7px sans-serif;pointer-events:none;paint-order:stroke;stroke:#000000cc;stroke-width:.6px}
.map-score-lbl{fill:#ffe580;font:700 2.3px sans-serif;pointer-events:none;paint-order:stroke;stroke:#000000cc;stroke-width:.5px}

.ownership-strip{display:flex;flex-wrap:wrap;gap:6px}
.ownership-strip span{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:7px;background:#191510;border:1px solid #443a29;font-size:.73rem;color:#ddd0b4}
.ownership-strip i{width:8px;height:8px;border-radius:50%;background:var(--oc)}
.ownership-strip small{color:#ffd878}

.quick-presets{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.frontier-suggest-box{padding:10px 12px;border-radius:11px;background:linear-gradient(135deg,rgba(20,40,58,.72),rgba(17,24,39,.85));border:1px solid rgba(56,189,248,.34);display:grid;gap:7px}
.frontier-suggest-box>small{color:#bae6fd;font-size:.75rem;line-height:1.35}
.frontier-chips{display:flex;gap:6px;flex-wrap:wrap}
.frontier-chip{padding:5px 10px;border-radius:9px;border:1px solid rgba(125,211,252,.35);background:rgba(15,23,42,.88);color:#f1f5f9;font-size:.74rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;transition:all .16s ease}
.frontier-chip small{color:#94a3b8;font-weight:500}
.fair-chip-tag{font-style:normal;font-size:.65rem;font-weight:800;padding:1px 6px;border-radius:999px;border:1px solid currentColor;background:rgba(0,0,0,.38)}
.frontier-chip.picked,.frontier-chip:hover{border-color:#fde047;background:linear-gradient(135deg,rgba(250,204,21,.22),rgba(249,115,22,.16));color:#fef08a;transform:translateY(-1px)}
.frontier-crown{font-size:.78rem;line-height:1;filter:drop-shadow(0 0 4px rgba(250,204,21,.6))}
.hegemon-alliance-bar{margin-top:2px;padding:7px 10px;border-radius:9px;background:linear-gradient(135deg,rgba(245,158,11,.15),rgba(220,38,38,.12));border:1px solid rgba(251,191,36,.42);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:.73rem;color:#fef3c7;line-height:1.35}
.hegemon-alliance-bar b{color:#fde047}
.coalition-act-btn{padding:4px 10px;border-radius:8px;border:1px solid #fde047;background:linear-gradient(135deg,rgba(245,158,11,.32),rgba(234,88,12,.26));color:#fef08a;font-size:.72rem;font-weight:800;cursor:pointer;white-space:nowrap;transition:all .16s ease}
.coalition-act-btn:hover{transform:translateY(-1px);box-shadow:0 4px 12px rgba(245,158,11,.3)}
.quick-presets button{display:inline-flex;justify-content:center;align-items:center;gap:6px;padding:9px 10px;border-radius:10px;border:1px solid rgba(148,163,184,.3);background:rgba(22,31,48,.9);color:#e2e8f0;font-size:.77rem;font-weight:700;cursor:pointer;transition:all .18s ease}
.quick-presets button.fair-rand-btn{border-color:rgba(250,204,21,.62);background:linear-gradient(135deg,rgba(245,158,11,.24),rgba(14,165,233,.2));color:#fef08a}
.quick-presets button:hover{border-color:#38bdf8;transform:translateY(-1px);box-shadow:0 6px 16px rgba(56,189,248,.18)}

.bot-diff-group{padding:11px 12px;border-radius:12px;background:linear-gradient(145deg,rgba(15,23,42,.92),rgba(23,18,38,.9));border:1px solid rgba(167,139,250,.32)}
.bot-diff-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.bot-diff-active{font-size:.73rem;font-weight:800}
.bot-diff-row{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.bot-diff-btn{display:grid;justify-items:center;gap:2px;padding:8px 4px;border-radius:10px;border:1px solid rgba(148,163,184,.25);background:rgba(15,23,42,.78);color:#cbd5e1;cursor:pointer;transition:all .18s ease}
.bot-diff-btn b{font-size:.76rem}
.bot-diff-btn small{font-size:.64rem;color:#94a3b8}
.bot-diff-btn:hover{border-color:var(--dc);transform:translateY(-1px)}
.bot-diff-btn.active{border-color:var(--dc);background:linear-gradient(145deg,color-mix(in srgb,var(--dc) 26%,#0f172a),rgba(15,23,42,.92));color:#fff;box-shadow:0 0 16px color-mix(in srgb,var(--dc) 32%,transparent)}
.bot-diff-btn.active small{color:#f1f5f9}
.bot-diff-desc{font-size:.71rem;color:#94a3b8;line-height:1.35}

.selector-group{display:grid;gap:6px}
.selector-group>label,.bot-diff-head>label{color:#cbd5e1;font-size:.78rem;font-weight:800;letter-spacing:.01em}
.btn-row{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
.btn-row.two-col{grid-template-columns:repeat(2,1fr)}
.btn-row.five-col{grid-template-columns:repeat(5,1fr)}
.btn-row button{display:grid;justify-items:center;gap:2px;padding:8px 6px;border:1px solid rgba(148,163,184,.26);border-radius:10px;background:rgba(15,23,42,.82);color:#e2e8f0;cursor:pointer;transition:all .16s ease}
.btn-row button:hover{border-color:#38bdf8;transform:translateY(-1px)}
.btn-row button.active{border-color:#38bdf8;background:linear-gradient(135deg,rgba(14,165,233,.28),rgba(99,102,241,.22));color:#f0f9ff;box-shadow:0 0 14px rgba(56,189,248,.24)}
.btn-row button small{color:#94a3b8;font-size:.67rem}
.btn-row button.active small{color:#bae6fd}

.slot-selects{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.slot-select-item{display:grid;gap:3px;padding:7px 9px;border-radius:10px;background:rgba(15,23,42,.82);border:1px solid rgba(148,163,184,.24);border-left:3px solid var(--fc)}
.slot-select-item span{font-size:.7rem;color:#cbd5e1;font-weight:700}
.slot-select-item select{background:#0f172a;color:#f8fafc;border:1px solid rgba(148,163,184,.32);border-radius:7px;padding:5px 7px;font-size:.75rem}
.team-mini-tag{font-style:normal;margin-left:5px;color:#fde047;font-weight:800}
.balance-team-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px}
.bal-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(148,163,184,.32);background:rgba(15,23,42,.88);color:#e2e8f0;font-size:.73rem;font-weight:800;cursor:pointer}
.bal-btn.gold{border-color:#facc15;background:rgba(250,204,21,.16);color:#fef08a}
.bal-summary{display:inline-flex;gap:8px;font-size:.73rem;color:#86efac}

.start-btn-aurora{width:100%;display:inline-flex;align-items:center;justify-content:center;gap:9px;padding:13px 16px;border-radius:12px;border:1.5px solid #fef08a;background:linear-gradient(120deg,#f59e0b 0%,#fb7185 48%,#06b6d4 100%);color:#0f172a;font:900 .96rem "Segoe UI",Inter,system-ui,sans-serif;letter-spacing:.02em;cursor:pointer;box-shadow:0 8px 22px rgba(245,158,11,.28);transition:transform .14s ease}
.start-btn-aurora:hover{transform:translateY(-1px)}

.participants-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:12px}
.faction-box{display:grid;gap:9px;padding:14px 16px;border:1px solid color-mix(in srgb,var(--fc) 50%,#453a2a);border-left:4px solid var(--fc);background:#17130e}
.faction-box>header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px}
.faction-box>header>span{display:flex;align-items:center;gap:7px}
.faction-box i{width:10px;height:10px;border-radius:50%;background:var(--fc)}
.faction-box b{color:#f6e2b6}
.gold-num{color:#ffd970}
.ctrl-tag{padding:2px 8px;border-radius:999px;background:#ffffff12;color:#d6c8ad;font-size:.7rem;font-style:normal}
.faction-box>header>small{color:#c9b898;font-size:.75rem}

.legacy-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:7px 9px;border-radius:9px;background:#13181e;border:1px solid #354c61;font-size:.74rem}
.legacy-lbl{display:inline-flex;align-items:center;gap:4px;color:#9cd4ff;font-weight:700}
.legacy-pill{padding:2px 7px;border-radius:6px;background:#1f3345;border:1px solid #5284ad;color:#d8f0ff;font-weight:700}
.legacy-none{color:#95a3ad;font-style:italic}
.next-ms{margin-left:auto;color:#f0ce7d;font-weight:700}

.cities-preview{display:flex;flex-wrap:wrap;gap:6px}
.city-tag{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:8px;background:#211a12;border:1px solid #524531;font-size:.74rem;color:#f3e2be}
.city-tag[data-tier=DO_THANH]{border-color:#e3b952;background:#332610;font-weight:700}
.city-tag[data-tier=TRONG_TRAN]{border-color:#a38853;background:#261e13}
.city-tag small{color:#bcae92;font-size:.67rem}

.mini-gens{display:flex;flex-wrap:wrap;gap:5px}
.mini-gens span{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:8px;background:#211b13;border:1px solid #473c2a;font-size:.71rem;color:#e5d7ba}
.mini-gens span[data-status=bat_song]{border-color:#b35644;background:#2e1612}
.mini-gens span[data-status=hy_sinh]{opacity:.45}
.h-row{display:inline-flex;gap:1px;color:#e8645a;font-style:normal}
.h-row .lost{opacity:.2}
.ransom-mini{padding:1px 6px;border:1px solid #d4a650;border-radius:5px;background:#3a2b11;color:#ffe69e;font-size:.65rem;cursor:pointer}

.history-panel{padding:16px 18px;display:grid;gap:10px}
.history-panel>header{display:flex;justify-content:space-between;align-items:center}
.history-panel h3{margin:0;display:inline-flex;align-items:center;gap:7px;color:#f2dca8;font:700 1.05rem "Segoe UI",Inter,system-ui,sans-serif}
.history-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:8px}
.history-item{padding:10px 12px;border-radius:10px;background:#17130e;border:1px solid #463a28;border-left:3px solid #d4aa5a;display:grid;gap:4px;font-size:.78rem;color:#e6d7b8}
.history-item small{color:#9a8d77;margin-right:6px}
.win-txt{color:#ffe082;font-weight:700}
.score-line{margin:0;color:#b8d7f0;font-size:.74rem}
.unlock-line{margin:0;color:#9df2b8;font-size:.74rem;font-weight:700}
.empty-hist{margin:0;color:#a3957d;font-size:.82rem}

.result-card{display:grid;justify-items:center;text-align:center;gap:12px;padding:28px 22px;border-top:3px solid #e8c363}
.gold-crown{color:#f0c457}
.result-card h2{margin:0;color:#f7e4b9;font:800 1.8rem "Segoe UI",Inter,system-ui,sans-serif}
.unlocked-banner{padding:9px 16px;border-radius:10px;background:#1b3324;border:1px solid #57b57a;color:#b2f7cb;font-weight:700;font-size:.86rem}
.res-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;width:min(960px,100%)}
.res-grid article{padding:13px;border:1px solid color-mix(in srgb,var(--fc) 55%,#4a3e2c);border-left:4px solid var(--fc);border-radius:11px;background:#19140f;text-align:left;display:grid;gap:4px}
.res-grid h4{margin:0;color:#f5e1b6}
.res-grid p{margin:0;color:#ded0b4;font-size:.82rem}
.score-gain{color:#ffd878 !important}
.res-grid small{color:#9ad4aa;font-size:.75rem}
.res-actions{display:flex;gap:10px;flex-wrap:wrap}

.ctrl-quick-box{padding:10px 11px;border-radius:10px;background:#16120d;border:1px solid #4c402c;display:grid;gap:7px}
.ctrl-quick-head{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap}
.tiny-cfg-btn{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:7px;border:1px solid #c9a14a;background:#32240e;color:#ffeba6;font-size:.72rem;font-weight:700;cursor:pointer}
.tiny-cfg-btn:hover{border-color:#ffe078;background:#453112}
.ctrl-player-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.76rem;color:#f3dfb6;font-weight:700}
.preset-pills{display:flex;gap:5px;flex-wrap:wrap;flex:1}
.preset-pills button{padding:5px 9px;border-radius:7px;border:1px solid #594b34;background:#201a13;color:#d6c8ad;font-size:.72rem;font-weight:700;cursor:pointer}
.preset-pills button.active{border-color:#f0c457;background:#3a2b10;color:#fff2bd}
.custom-tag{padding:4px 8px;border-radius:7px;border:1px solid #75b8ff;background:#152c40;color:#bfe4ff;font-size:.7rem;font-weight:700}

.friend-coop-box{padding:11px 12px;border-radius:10px;background:#17130d;border:1px solid #6b5431;display:grid;gap:8px}
.fc-room-info{padding:9px 10px;border-radius:8px;background:#1e1810;border:1px solid #524228;display:grid;gap:6px}
.fc-room-head{font-size:.78rem;color:#fce4a6}
.fc-players{display:grid;gap:5px}
.fc-player-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:.76rem;color:#efe1c4}
.fc-region-sel{padding:4px 7px;border-radius:6px;border:1px solid #7c633b;background:#14100b;color:#ffeab5;font-size:.74rem}
.fc-region-tag{padding:3px 7px;border-radius:6px;background:#261e14;color:#e7cf98;font-size:.72rem}
.fc-wait-note{color:#b9a788;font-size:.74rem}
.fc-friends-list{display:flex;flex-wrap:wrap;gap:6px}
.fc-friend-chip{display:inline-flex;align-items:center;gap:8px;padding:5px 8px;border-radius:8px;background:#201a12;border:1px solid #493c28;font-size:.75rem;color:#f3e3c2}
.fc-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#6b7280;margin-right:4px}
.fc-dot.on{background:#4ade80;box-shadow:0 0 6px #4ade80}

.worlds-hub{padding:16px 18px;display:grid;gap:12px;border-radius:16px;border:1px solid rgba(56,189,248,.34);border-top:2.5px solid transparent;background:linear-gradient(160deg,rgba(15,24,40,.96),rgba(10,14,24,.98)) padding-box,linear-gradient(90deg,#06b6d4,#facc15,#f43f5e) border-box;box-shadow:0 16px 40px rgba(0,0,0,.48)}
.wh-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.wh-eyebrow-aurora{background:linear-gradient(90deg,#38bdf8,#fde047,#fb7185);-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:900}
.wh-crown-glow{color:#facc15;filter:drop-shadow(0 0 8px rgba(250,204,21,.55))}
.wh-title-wrap h2{margin:3px 0 0;display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:1.18rem;color:#f8fafc}
.wh-mode-pill{font-size:.7rem;padding:3px 10px;border-radius:99px;border:1px solid rgba(250,204,21,.55);background:linear-gradient(135deg,rgba(250,204,21,.2),rgba(249,115,22,.16));color:#fef08a;font-weight:800}
.wh-mode-pill.friends_private{border-color:#38bdf8;background:rgba(14,165,233,.18);color:#bae6fd}
.wh-mode-pill.solo_bot{border-color:#a78bfa;background:rgba(139,92,246,.2);color:#ddd6fe}
.wh-skill-badge{display:grid;gap:2px;padding:8px 13px;border-radius:12px;border:1px solid color-mix(in srgb,var(--bc) 55%,#334155);background:linear-gradient(145deg,rgba(15,23,42,.92),rgba(30,41,59,.78));text-align:right;font-size:.76rem;color:#f1f5f9;box-shadow:0 6px 18px rgba(0,0,0,.3)}
.wh-skill-badge b{color:var(--bc)}
.wh-skill-badge small{color:#94a3b8;font-size:.69rem}

.wh-actions-row{display:flex;flex-wrap:wrap;gap:9px;align-items:center}
.wh-modes-trio{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.wh-mode-card{padding:12px 13px;border-radius:12px;border:1px solid rgba(148,163,184,.25);background:rgba(15,23,42,.82);display:grid;gap:8px;align-content:space-between;transition:all .18s ease}
.wh-mode-card.pub.active{border-color:#facc15;background:linear-gradient(155deg,rgba(56,38,14,.68),rgba(15,23,42,.95));box-shadow:0 0 18px rgba(250,204,21,.2)}
.wh-mode-card.frd.active{border-color:#38bdf8;background:linear-gradient(155deg,rgba(12,52,78,.68),rgba(15,23,42,.95));box-shadow:0 0 18px rgba(56,189,248,.22)}
.wh-mode-card.trn.active{border-color:#a78bfa;background:linear-gradient(155deg,rgba(56,28,92,.68),rgba(15,23,42,.95));box-shadow:0 0 18px rgba(167,139,250,.22)}
.wmc-top{display:flex;justify-content:space-between;align-items:center;gap:6px}
.wmc-top b{font-size:.86rem;color:#f8fafc}
.wmc-slot-cap{padding:2px 7px;border-radius:99px;font-size:.67rem;font-weight:800;background:rgba(255,255,255,.08);color:#fde68a;border:1px solid rgba(250,204,21,.35)}
.wh-mode-card p{margin:0;font-size:.73rem;color:#cbd5e1;line-height:1.4}
.wh-mode-card p b{color:#f8fafc}
.wmc-frd-actions{display:grid;gap:6px}
.wh-code-mini{display:flex;gap:5px}
.wh-code-mini input{flex:1;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(125,211,252,.35);background:rgba(10,16,28,.9);color:#f0f9ff;font-size:.74rem;text-transform:uppercase}
.wh-lock-pill{padding:2px 9px;border-radius:99px;background:rgba(250,204,21,.16);border:1px solid rgba(250,204,21,.55);color:#fef08a;font-weight:800}
.wh-free-pill{padding:2px 9px;border-radius:99px;background:rgba(167,139,250,.18);border:1px solid rgba(167,139,250,.55);color:#e9d5ff;font-weight:800}
.fill-btn{border-color:#4ade80 !important;background:linear-gradient(135deg,rgba(22,163,74,.45),rgba(14,116,144,.4)) !important;color:#dcfce7 !important}
.wid-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.btn-row.three-col{grid-template-columns:repeat(3,1fr)}
.slot-indicator button.locked{opacity:.9;border-color:#facc15;cursor:not-allowed}
@media(max-width:960px){.wh-modes-trio{grid-template-columns:1fr}}
.wh-action-btn{display:inline-flex;align-items:center;gap:7px;padding:9px 14px;border-radius:11px;font-size:.8rem;font-weight:800;cursor:pointer;border:1px solid transparent;transition:all .18s ease}
.wh-action-btn:disabled{opacity:.55;cursor:not-allowed}
.wh-action-btn.primary-aurora{color:#0f172a;border-color:#fef08a;background:linear-gradient(125deg,#fde047,#f59e0b 55%,#fb7185);box-shadow:0 6px 16px rgba(245,158,11,.28)}
.wh-action-btn.teal-aurora{color:#ecfeff;border-color:rgba(34,211,238,.55);background:linear-gradient(135deg,rgba(8,145,178,.52),rgba(14,116,144,.38))}
.wh-action-btn.violet-aurora{color:#f5f3ff;border-color:rgba(167,139,250,.55);background:linear-gradient(135deg,rgba(124,58,237,.48),rgba(79,70,229,.35))}
.wh-action-btn:hover:not(:disabled){transform:translateY(-2px);filter:brightness(1.08)}
.wh-code-join{display:inline-flex;gap:6px;margin-left:auto}
.wh-code-join input{width:175px;padding:8px 11px;border-radius:10px;border:1px solid rgba(125,211,252,.36);background:rgba(15,23,42,.92);color:#f0f9ff;font-size:.78rem;text-transform:uppercase}
.wh-code-go{padding:8px 13px;border-radius:10px;border:1px solid #38bdf8;background:rgba(14,165,233,.24);color:#e0f2fe;font-size:.78rem;font-weight:800;cursor:pointer}
.wh-code-go:hover:not(:disabled){background:rgba(14,165,233,.4)}

.wh-active-bar{padding:11px 14px;border-radius:12px;border:1px solid rgba(56,189,248,.28);background:linear-gradient(135deg,rgba(15,28,44,.86),rgba(15,23,42,.92));display:grid;gap:8px}
.wh-active-bar.unified{border-color:#facc15;background:linear-gradient(135deg,rgba(92,58,12,.68),rgba(24,18,10,.94))}
.wh-active-bar.fallen{border-color:#f43f5e;background:linear-gradient(135deg,rgba(88,20,32,.62),rgba(18,14,22,.94))}
.wh-status-msg{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:.8rem;color:#f1f5f9}
.wh-lord-strip{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px}
.wh-lord-info{display:flex;flex-wrap:wrap;gap:12px;font-size:.79rem;color:#e2e8f0}
.wh-lord-info b{color:#fde047}
.wh-shield-pill{padding:2px 9px;border-radius:99px;background:rgba(56,189,248,.2);border:1px solid #38bdf8;color:#bae6fd;font-weight:800;font-size:.72rem}
.wh-lord-tools{display:flex;flex-wrap:wrap;gap:6px}
.danger-mini{border-color:#f43f5e !important;background:rgba(190,18,60,.28) !important;color:#fecdd3 !important}
.wh-invite-drawer{padding-top:8px;border-top:1px dashed rgba(56,189,248,.3);display:grid;gap:7px;font-size:.75rem;color:#cbd5e1}

.wh-maps-strip{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}
.wh-map-card{padding:10px 12px;border-radius:11px;border:1px solid rgba(148,163,184,.25);background:rgba(15,23,42,.82);color:#f1f5f9;text-align:left;cursor:pointer;display:grid;gap:4px;transition:all .18s ease}
.wh-map-card:hover{border-color:#38bdf8;transform:translateY(-2px);box-shadow:0 8px 20px rgba(14,165,233,.18)}
.wh-map-card.selected{border-color:#fde047;background:linear-gradient(145deg,rgba(30,41,59,.95),rgba(56,38,14,.82));box-shadow:0 0 18px rgba(250,204,21,.26)}
.wh-map-card.unified{border-color:#c084fc}
.wmc-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.wmc-num{font-size:.73rem;font-weight:900;padding:2px 7px;border-radius:6px;background:linear-gradient(135deg,#0284c7,#4f46e5);color:#f8fafc}
.wmc-season{font-size:.68rem;color:#94a3b8;font-weight:700}
.wmc-tag{margin-left:auto;font-size:.67rem;font-weight:800}
.wmc-meta{display:flex;justify-content:space-between;gap:6px;font-size:.72rem;color:#cbd5e1}
.wmc-champ{color:#fde047;font-weight:800}
.wmc-mine{font-size:.69rem;color:#4ade80;font-weight:800}
.wmc-fallen{font-size:.68rem;color:#fda4af}
.wmc-elim{color:#fca5a5;font-weight:700}

.wh-intel-grid{display:grid;grid-template-columns:1.05fr 0.95fr 1.25fr;gap:10px;margin-top:8px;padding-top:10px;border-top:1px dashed rgba(148,163,184,.22)}
.wh-intel-box{padding:10px 12px;border-radius:11px;background:rgba(10,16,28,.82);border:1px solid rgba(148,163,184,.2);display:grid;gap:7px;align-content:start}
.wh-intel-box.top1{border-color:rgba(250,204,21,.34);background:linear-gradient(145deg,rgba(44,32,12,.5),rgba(10,16,28,.88))}
.wh-intel-box.elim{border-color:rgba(244,63,94,.3);background:linear-gradient(145deg,rgba(45,14,22,.46),rgba(10,16,28,.88))}
.wh-intel-box.feed{border-color:rgba(56,189,248,.3);background:linear-gradient(145deg,rgba(12,32,48,.5),rgba(10,16,28,.88))}
.wib-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.wib-head b{font-size:.76rem;color:#f8fafc}
.wib-head small{font-size:.67rem;color:#94a3b8}
.wib-top-list{display:grid;gap:5px}
.wib-top-row{display:flex;align-items:center;gap:6px;padding:4px 7px;border-radius:7px;background:rgba(15,23,42,.72);font-size:.73rem;color:#e2e8f0}
.wib-top-row.first{background:linear-gradient(90deg,rgba(250,204,21,.18),rgba(15,23,42,.82));border:1px solid rgba(250,204,21,.36);color:#fef08a}
.wib-rank{font-weight:800;font-size:.7rem;white-space:nowrap}
.wib-dot{width:8px;height:8px;border-radius:50%;flex:none}
.wib-who{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wib-who small{color:#94a3b8;margin-left:4px}
.wib-land{white-space:nowrap;font-size:.72rem;color:#fde047}
.wib-land small{color:#cbd5e1;font-weight:400}
.wib-conq-line{font-size:.69rem;color:#86efac;line-height:1.35}
.wib-elim-chips{display:flex;flex-wrap:wrap;gap:5px;max-height:94px;overflow:auto}
.wib-elim-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:7px;background:rgba(244,63,94,.16);border:1px solid rgba(251,113,133,.36);color:#fecdd3;font-size:.7rem}
.wib-elim-chip small{color:#fda4af}
.wib-feed-list{display:grid;gap:4px;max-height:98px;overflow:auto}
.wib-feed-item{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:4px 7px;border-radius:7px;background:rgba(15,23,42,.74);border-left:2px solid #38bdf8;font-size:.71rem;color:#e2e8f0;line-height:1.3}
.wib-feed-item.eliminated{border-left-color:#fb7185;color:#fecdd3}
.wib-feed-item.unified{border-left-color:#facc15;color:#fef08a;font-weight:700}
.wib-feed-item.split{border-left-color:#fb923c}
.wib-feed-item small{color:#64748b;font-size:.65rem;flex:none}
.wib-empty{font-size:.71rem;color:#94a3b8;font-style:italic}
@media (max-width:980px){.wh-intel-grid{grid-template-columns:1fr}}

.challenge-wait-backdrop{position:fixed;inset:0;z-index:10010;background:rgba(6,8,14,.88);display:grid;place-items:center;padding:16px}
.challenge-wait-modal{width:min(440px,100%);padding:24px 22px;text-align:center;display:grid;justify-items:center;gap:10px;border:2px solid #f59e0b;background:linear-gradient(155deg,#1e1b2e,#111827)}
.challenge-wait-modal h3{margin:0;color:#fef08a}
.challenge-wait-modal p{margin:0;font-size:.82rem;color:#cbd5e1;line-height:1.45}
.cwm-countdown{font-size:2.3rem;font-weight:900;color:#fde047;text-shadow:0 0 20px rgba(250,204,21,.5)}

@media(max-width:1100px){.lobby-top-grid,.trait-grid,.participants-grid{grid-template-columns:1fr}.slot-selects,.quick-presets{grid-template-columns:1fr}.bot-diff-row{grid-template-columns:repeat(2,1fr)}.btn-row.five-col{grid-template-columns:repeat(3,1fr)}.wh-code-join{margin-left:0;width:100%}.wh-code-join input{flex:1}.deck-config-col{order:-1}}

.compact-hero{padding:11px 16px;gap:10px}
.compact-hero h1{margin:2px 0 0;font-size:clamp(18px,2.2vw,24px)}
.hero-sm{padding:6px 10px;font-size:.76rem;min-height:34px}
.compact-hub{padding:10px 12px;display:grid;gap:8px}
.wh-compact-modes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
.wh-seg-btn{padding:8px 10px;border-radius:10px;border:1px solid rgba(148,163,184,.26);background:rgba(15,23,42,.86);color:#e2e8f0;text-align:left;cursor:pointer;display:grid;gap:2px;transition:all .16s ease}
.wh-seg-btn:hover:not(:disabled){border-color:#38bdf8;transform:translateY(-1px)}
.wh-seg-btn .wsb-main{display:inline-flex;align-items:center;gap:5px;font-size:.8rem}
.wh-seg-btn small{font-size:.67rem;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wh-seg-btn.pub.active{border-color:#facc15;background:linear-gradient(135deg,rgba(120,76,12,.58),rgba(15,23,42,.95));color:#fef08a}
.wh-seg-btn.frd.active{border-color:#38bdf8;background:linear-gradient(135deg,rgba(12,74,110,.58),rgba(15,23,42,.95));color:#bae6fd}
.wh-seg-btn.trn.active{border-color:#a78bfa;background:linear-gradient(135deg,rgba(76,29,149,.58),rgba(15,23,42,.95));color:#e9d5ff}
.wh-seg-btn.code-toggle.active{border-color:#38bdf8;background:rgba(14,165,233,.2)}
.wh-code-drawer{display:flex;gap:6px}
.wh-code-drawer input{flex:1;min-width:0;padding:8px 11px;border-radius:9px;border:1px solid rgba(56,189,248,.4);background:rgba(10,16,28,.92);color:#f0f9ff;font-size:.8rem;text-transform:uppercase}
.compact-bar{padding:8px 11px}
.wh-top1-mini{font-size:.74rem;color:#fef08a}
.wh-elim-mini{font-size:.73rem;color:#fca5a5;font-weight:700}
.wh-maps-rail{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;-webkit-overflow-scrolling:touch;scrollbar-width:thin}
.wh-map-pill{flex:none;display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:99px;border:1px solid rgba(148,163,184,.28);background:rgba(15,23,42,.85);color:#cbd5e1;font-size:.72rem;cursor:pointer;white-space:nowrap}
.wh-map-pill b{color:#38bdf8}
.wh-map-pill.selected{border-color:#facc15;background:rgba(250,204,21,.18);color:#fef08a}
.wh-map-pill.selected b{color:#fde047}
.wmp-mine{color:#4ade80;font-weight:700}

.unified-info-hub{padding:12px 14px;display:grid;gap:10px}
.uih-tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid rgba(148,163,184,.18);padding-bottom:8px}
.uih-tabs button{padding:7px 12px;border-radius:9px;border:1px solid rgba(148,163,184,.24);background:rgba(15,23,42,.78);color:#cbd5e1;font-size:.78rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:all .15s ease}
.uih-tabs button small{color:#94a3b8;font-weight:600}
.uih-tabs button.active{border-color:#38bdf8;background:linear-gradient(135deg,rgba(14,165,233,.26),rgba(59,130,246,.16));color:#f0f9ff}
.uih-body{display:grid;gap:10px}

.mobile-sticky-launch{display:none}
@media(max-width:900px){
  .conquest-page{padding-bottom:74px;gap:10px}
  .hide-xs,.hide-mobile-ctrl{display:none !important}
  .wh-compact-modes{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
  .wh-seg-btn{padding:7px 9px}
  .deck-config-col{padding:12px}
  .slot-selects{grid-template-columns:1fr 1fr}
  .mobile-sticky-launch{
    display:flex;align-items:center;justify-content:space-between;gap:10px;
    position:fixed;left:0;right:0;bottom:0;z-index:85;
    padding:9px 14px calc(9px + env(safe-area-inset-bottom));
    background:rgba(10,15,26,.97);
    border-top:1.5px solid rgba(250,204,21,.45);
    box-shadow:0 -8px 20px rgba(0,0,0,.55);
  }
  .msl-pair{display:grid;gap:1px;min-width:0}
  .msl-pair small{font-size:.66rem;color:#94a3b8}
  .msl-pair b{font-size:.82rem;color:#fef08a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .msl-btn{width:auto;padding:10px 16px;font-size:.84rem;white-space:nowrap;flex:none}
}

.wh-live-mini{padding:2px 8px;border-radius:99px;background:rgba(244,63,94,.24);border:1px solid rgba(251,113,133,.6);color:#fecdd3;font-size:.71rem;font-weight:800;cursor:pointer}
.live-tab-badge{color:#fda4af !important;font-weight:900 !important}

.live-battles-panel{padding:11px 13px;border-radius:12px;background:linear-gradient(145deg,rgba(42,14,22,.42),rgba(10,16,28,.9));border:1px solid rgba(251,113,133,.34);display:grid;gap:9px}

.merit-reward-box{margin-top:12px;padding:12px 14px;border-radius:3px 12px 3px 12px;border:1px solid rgba(230,184,92,.44);background:radial-gradient(circle at 90% 10%,rgba(230,184,92,.14),transparent 46%),linear-gradient(160deg,rgba(22,30,46,.95),rgba(12,16,26,.98));display:grid;gap:9px}

.wh-maps-manager{display:grid;gap:8px;padding-top:6px;border-top:1px solid rgba(224,188,114,.16)}
.wh-maps-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.wh-maps-tabs{display:inline-flex;flex-wrap:wrap;gap:6px}
.wh-maps-tabs button{padding:5px 11px;border-radius:3px 9px 3px 9px;border:1px solid rgba(224,188,114,.22);background:rgba(16,22,34,.75);color:#c8bca4;font-size:.73rem;font-weight:750;cursor:pointer;transition:transform .16s ease,border-color .16s ease,color .16s ease,background .16s ease}
.wh-maps-tabs button:nth-child(1){--m1:#c93b2b;--m2:#d48224}
.wh-maps-tabs button:nth-child(2){--m1:#1f9b76;--m2:#2e6cc4}
.wh-maps-tabs button:nth-child(3){--m1:#2e6cc4;--m2:#8846c8}
.wh-maps-tabs button:hover{color:#fff;border-color:color-mix(in srgb,var(--m2) 65%,#fff)}
.wh-maps-tabs button.active{color:#fff;border-color:color-mix(in srgb,var(--m2) 60%,#fff5d6);background:linear-gradient(120deg,var(--m1),var(--m2));box-shadow:0 4px 12px color-mix(in srgb,var(--m1) 34%,transparent)}
.wh-lazy-hint{font-size:.69rem;color:#94a3b8}
.wh-rail-empty{margin:0;font-size:.74rem;color:#94a3b8;font-style:italic;padding:4px 2px}
.wh-map-pill{transition:opacity .16s ease,transform .16s ease,border-color .16s ease !important}
.wh-map-pill.dimmed{opacity:.56}
.wh-map-pill.dimmed:hover{opacity:.96;transform:translateY(-1px)}
.wh-map-pill.selected{opacity:1;border-color:#f5c864 !important;background:linear-gradient(120deg,rgba(196,128,34,.34),rgba(32,126,96,.32)) !important;box-shadow:0 4px 14px rgba(230,184,92,.25);transform:translateY(-1px)}
.wh-map-pill.loading{opacity:1;border-color:#62ace0 !important}
.wmp-status-dot{width:7px;height:7px;border-radius:50%;background:#64748b;flex-shrink:0}
.wmp-status-dot.on{background:#4ade80;box-shadow:0 0 8px rgba(74,222,128,.75)}
.wmp-live-tag{color:#86efac;font-weight:800}
.wmp-loading{color:#7dd3fc;font-weight:800}
.wmp-champ{color:#fde08a;font-weight:800}
.wh-lazy-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.wh-maps-tabs button:nth-child(4){--m1:#64748b;--m2:#475569}
.wh-map-pill-wrap{display:inline-flex;align-items:center;gap:2px}
.wmp-act-btn{width:22px;height:22px;border-radius:50%;border:1px solid rgba(255,255,255,.16);background:rgba(15,20,32,.85);color:#94a3b8;font-size:13px;font-weight:800;line-height:1;display:grid;place-items:center;cursor:pointer;transition:color .14s ease,border-color .14s ease,background .14s ease}
.wmp-act-btn.hide:hover{color:#fca5a5;border-color:rgba(248,113,113,.6);background:rgba(127,29,29,.45)}
.wmp-act-btn.restore:hover{color:#86efac;border-color:rgba(74,222,128,.6);background:rgba(20,83,45,.45)}

.honor-hall-modal{width:min(520px,100%);padding:20px;display:grid;gap:14px;background:var(--modal-surface,#141925);border:1.5px solid var(--gold,#e6b85c)}
.hh-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.hh-head h3{margin:3px 0 0;font-family:var(--font-display);font-size:21px;color:var(--gold-light)}
.hh-champ-banner{display:flex;align-items:center;gap:14px;padding:14px;border-radius:var(--radius-chamfer,3px 12px 3px 12px);border:1px solid rgba(230,184,92,.55);background:radial-gradient(circle at 12% 50%,rgba(230,184,92,.22),transparent 52%),rgba(18,24,38,.92)}
.hh-crown{color:#fde047;flex-shrink:0}
.hh-champ-info{display:grid;gap:2px}
.hh-champ-info small{font-size:10px;font-weight:800;letter-spacing:.1em;color:var(--gold)}
.hh-champ-info b{font-family:var(--font-display);font-size:19px;color:#fff6db}
.hh-champ-info span{font-size:12px;color:var(--muted)}
.hh-loading{text-align:center;padding:16px;font-size:12.5px;color:#7dd3fc}
.hh-section{display:grid;gap:7px}
.hh-sec-title{font-size:11.5px;font-weight:800;color:var(--gold-light);letter-spacing:.04em}
.hh-ranks,.hh-battles{display:grid;gap:6px}
.hh-rank-row,.hh-battle-line{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 10px;border-radius:8px;background:rgba(255,255,255,.03);border:1px solid var(--line);font-size:12.5px}
.hh-rank-row b{color:var(--gold-light);min-width:24px}
.hh-rank-row span{flex:1;color:var(--ink)}
.hh-rank-row em{font-style:normal;font-weight:800;color:#84f0ca}
.hh-battle-line small{color:var(--muted);font-size:11px}
.hh-battle-line span{flex:1;color:#e2d7c2;font-size:12px}
.hh-foot{display:flex;justify-content:flex-end;gap:8px;padding-top:8px;border-top:1px solid var(--line)}

.cfg-mini-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;border-radius:var(--radius-chamfer,3px 10px 3px 10px);background:rgba(9,13,21,.72);border:1px solid var(--line)}
.cfg-mini-tabs button{min-height:36px;padding:0 10px;border-radius:3px 8px 3px 8px;border:1px solid rgba(224,188,114,.18);background:rgba(20,26,38,.7);color:#cbbda2;font-size:.78rem;font-weight:800;cursor:pointer;transition:transform .15s ease,border-color .15s ease,color .15s ease}
.cfg-mini-tabs button:nth-child(1){--c1:#c93b2b;--c2:#d48224}
.cfg-mini-tabs button:nth-child(2){--c1:#1f9b76;--c2:#2e6cc4}
.cfg-mini-tabs button:hover{color:#fff;border-color:color-mix(in srgb,var(--c2) 65%,#fff)}
.cfg-mini-tabs button.active{color:#fff;border-color:color-mix(in srgb,var(--c2) 55%,#fff5d6);background:linear-gradient(120deg,var(--c1),var(--c2));box-shadow:0 4px 12px color-mix(in srgb,var(--c1) 34%,transparent)}
.cfg-tab-pane{display:grid;gap:11px;align-content:start}
.uih-tabs button:nth-child(1){--u1:#c93b2b;--u2:#d48224}
.uih-tabs button:nth-child(2){--u1:#1f9b76;--u2:#2e6cc4}
.uih-tabs button:nth-child(3){--u1:#2e6cc4;--u2:#8846c8}
.uih-tabs button.active{color:#fff !important;border-color:color-mix(in srgb,var(--u2) 55%,#fff5d6) !important;background:linear-gradient(120deg,var(--u1),var(--u2)) !important}
.mr-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.mr-title{display:grid;gap:2px}
.mr-eyebrow{font-size:10px;font-weight:800;letter-spacing:.12em;color:var(--gold)}
.mr-title b{font-family:var(--font-display);font-size:16px;color:var(--gold-light)}
.mr-time-tag{padding:3px 9px;border-radius:99px;font-size:11px;font-weight:700;border:1px solid var(--line);color:var(--muted);background:rgba(255,255,255,.04)}
.mr-time-tag.boost{color:#84f0ca;border-color:rgba(79,209,165,.52);background:rgba(56,173,130,.16)}
.mr-time-tag.warn{color:#f4d08c;border-color:rgba(230,164,60,.48);background:rgba(230,164,60,.14)}
.mr-pills{display:flex;flex-wrap:wrap;gap:8px}
.mr-pill{padding:5px 11px;border-radius:99px;font-size:12.5px;font-weight:800;border:1px solid}
.mr-pill.gold{color:#fce6a8;border-color:rgba(230,184,92,.62);background:rgba(212,146,38,.2)}
.mr-pill.merit{color:#f3e8ff;border-color:rgba(216,180,254,.55);background:rgba(147,51,234,.22)}
.mr-pill.scroll{color:#cbe8ff;border-color:rgba(98,172,224,.58);background:rgba(38,92,146,.28)}
.mr-cap-note{font-size:11px;color:var(--muted)}
.mr-cap-note b{color:var(--ink)}
.lbp-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.lbp-head b{font-size:.82rem;color:#fecdd3}
.lbp-head small{font-size:.7rem;color:#94a3b8}
.lbp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:8px}
.lbp-card{padding:9px 11px;border-radius:10px;background:rgba(15,23,42,.88);border:1px solid rgba(148,163,184,.25);border-left:3px solid #fb7185;display:grid;gap:6px}
.lbp-card.pvp{border-left-color:#facc15;background:linear-gradient(135deg,rgba(56,38,14,.55),rgba(15,23,42,.92))}
.lbp-top{display:flex;justify-content:space-between;align-items:center;font-size:.69rem;color:#94a3b8}
.lbp-tag{font-weight:800;color:#fda4af}
.lbp-card.pvp .lbp-tag{color:#fde047}
.lbp-match{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:.77rem;color:#f8fafc}
.lbp-match small{color:#94a3b8;font-weight:500}
.lbp-vs{color:#fb7185;font-weight:900}
.lbp-bar-wrap{display:grid;gap:3px}
.lbp-bar-wrap small{font-size:.68rem;color:#cbd5e1}
.lbp-bar{height:5px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
.lbp-bar-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,#f43f5e,#f59e0b,#38bdf8);transition:width .6s ease}
.lbp-watch-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(56,189,248,.48);background:rgba(14,165,233,.18);color:#bae6fd;font-size:.73rem;font-weight:800;cursor:pointer;justify-self:start;transition:all .15s ease}
.lbp-watch-btn:hover{background:rgba(14,165,233,.34);color:#fff;transform:translateY(-1px)}

.incoming-invasion{border-color:#f43f5e;background:linear-gradient(155deg,#2a1019,#111827)}
.invasion-ico{color:#fb7185}
.cwm-countdown.danger{color:#fb7185;text-shadow:0 0 22px rgba(244,63,94,.6)}
.cwm-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;width:100%}
.cwm-accept{width:auto;padding:10px 18px;font-size:.86rem}

.archive-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.archive-kpis>div{padding:10px;border-radius:10px;background:rgba(15,23,42,.85);border:1px solid rgba(250,204,21,.28);text-align:center;display:grid;gap:3px}
.archive-kpis small{font-size:.7rem;color:#94a3b8}
.archive-kpis b{font-size:1.1rem;color:#fde047}
.map-hist-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:.76rem;color:#cbd5e1}
.mhi-top{display:flex;justify-content:space-between;align-items:center;gap:6px}
.mhi-tag{font-size:.67rem;font-weight:800;color:#7dd3fc}
.mhi-result{color:#fef08a;font-size:.8rem;line-height:1.35}
.flag-btn{border-color:rgba(250,204,21,.55) !important;background:rgba(250,204,21,.16) !important;color:#fef08a !important}
.flag-hero-btn{border:1px solid rgba(250,204,21,.6) !important;background:linear-gradient(135deg,rgba(120,76,12,.55),rgba(30,41,59,.9)) !important;color:#fef08a !important;display:inline-flex;align-items:center;gap:6px;font-weight:800}
.mini-flag-ico{width:22px;height:16px;border-radius:3px;border:1px solid #fde047;display:inline-grid;place-items:center;font-size:.72rem;overflow:hidden;flex:none}
.mini-flag-ico img{width:100%;height:100%;object-fit:cover}
.launch-flag-row{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:stretch}
.flag-quick-card{padding:6px 11px;border-radius:12px;border:1.5px solid rgba(250,204,21,.55);background:linear-gradient(145deg,rgba(56,38,14,.65),rgba(15,23,42,.92));color:#fef08a;cursor:pointer;display:grid;justify-items:center;align-content:center;gap:3px;transition:all .16s ease}
.flag-quick-card:hover{border-color:#fde047;transform:translateY(-1px);box-shadow:0 6px 16px rgba(250,204,21,.22)}
.fqc-ico{width:32px;height:22px;border-radius:4px;border:1px solid #fde047;display:grid;place-items:center;font-size:.95rem;overflow:hidden}
.fqc-ico img{width:100%;height:100%;object-fit:cover}
.flag-quick-card small{font-size:.66rem;font-weight:800;white-space:nowrap}
.flag-studio-modal{width:min(680px,100%)}
.flag-preview-bar{display:flex;align-items:center;gap:14px;padding:12px;border-radius:12px;background:rgba(15,23,42,.85);border:1px solid rgba(250,204,21,.34)}
.flag-preview-box{width:68px;height:52px;border-radius:8px;border:2px solid #fde047;display:grid;place-items:center;font-size:1.8rem;overflow:hidden;flex:none;box-shadow:0 6px 16px rgba(0,0,0,.45)}
.flag-preview-box img{width:100%;height:100%;object-fit:cover}
.flag-preview-meta{display:grid;gap:5px;min-width:0}
.flag-preview-meta b{color:#fef08a;font-size:.92rem}
.flag-preview-meta small{color:#cbd5e1;font-size:.74rem;line-height:1.35}
.flag-upload-btn{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;border:1px solid #38bdf8;background:rgba(14,165,233,.22);color:#e0f2fe;font-size:.76rem;font-weight:800;cursor:pointer;justify-self:start}
.flag-upload-btn:hover{background:rgba(14,165,233,.36)}
.flag-presets-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.flag-preset-card{padding:8px 6px;border-radius:10px;border:1px solid rgba(148,163,184,.25);background:rgba(15,23,42,.82);color:#e2e8f0;cursor:pointer;display:grid;justify-items:center;gap:5px;transition:all .15s ease}
.flag-preset-card:hover,.flag-preset-card.active{border-color:#facc15;background:rgba(250,204,21,.16);transform:translateY(-1px)}
.fpc-banner{width:52px;height:36px;border-radius:6px;border:1.5px solid #fde047;display:grid;place-items:center;font-size:1.25rem}
.flag-preset-card small{font-size:.71rem;font-weight:700}
.scope-card{display:grid;gap:7px;padding:9px 10px;border-radius:10px;background:rgba(15,23,42,.72);border:1px solid rgba(230,184,92,.28)}
.scope-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
.scope-head label{font-size:.74rem;font-weight:800;color:#f5d98e;margin:0}
.scope-badge{padding:2px 7px;border-radius:99px;font-size:.67rem;font-weight:800;background:rgba(34,197,94,.16);border:1px solid rgba(74,222,128,.45);color:#bbf7d0}
.scope-mode-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
.scope-mode-btn{padding:6px 5px;border-radius:8px;border:1px solid rgba(148,163,184,.28);background:rgba(12,17,28,.85);color:#cbd5e1;font-size:.7rem;font-weight:700;cursor:pointer;transition:transform .14s ease,border-color .15s ease,background .15s ease}
.scope-mode-btn:hover{border-color:rgba(230,184,92,.65);color:#fff}
.scope-mode-btn.active{border-color:#e6b85c;background:linear-gradient(135deg,rgba(196,62,32,.36),rgba(212,130,36,.32));color:#fef3c7}
.scope-front-summary{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:6px 8px;border-radius:7px;background:rgba(8,12,20,.72);border:1px solid rgba(230,184,92,.18);font-size:.71rem;line-height:1.38}
.sfs-side.left{color:#93c5fd;font-weight:700}
.sfs-side.right{color:#fca5a5;font-weight:700}
.sfs-vs{color:#facc15;font-size:.76rem}
.scope-custom-pickers{display:grid;gap:6px;padding-top:2px}
.scp-group{display:grid;gap:4px}
.scp-group small{font-size:.68rem;color:#cbd5e1;font-weight:700}
.scp-chips{display:flex;flex-wrap:wrap;gap:4px}
.scp-chip{padding:3px 7px;border-radius:99px;border:1px solid rgba(148,163,184,.3);background:rgba(15,23,42,.85);color:#cbd5e1;font-size:.67rem;font-weight:700;cursor:pointer;transition:all .14s ease}
.scp-chip.selected{border-color:#e6b85c;background:rgba(230,184,92,.18);color:#fef08a}
.scp-chip.anchor{border-color:#38bdf8;background:rgba(14,165,233,.2);color:#e0f2fe}
.scp-chip:disabled:not(.anchor){opacity:.4;cursor:not-allowed}
.fallen-lobby-alert{margin:8px 0;padding:10px 14px;border-radius:11px;border:1px solid rgba(251,113,133,.52);background:rgba(127,29,29,.28);color:#fecdd3;font-size:.82rem;line-height:1.45}
.fallen-lobby-alert b{color:#fef08a}
.result-fallen-box{width:100%;padding:12px 15px;border-radius:12px;border:1px solid rgba(251,113,133,.55);background:rgba(127,29,29,.26);text-align:left;display:grid;gap:5px}
.result-fallen-box h4{margin:0;color:#fda4af;font-size:.94rem}
.result-fallen-box p{margin:0;color:#ffe4e6;font-size:.83rem;line-height:1.45}
.result-saved-box{width:100%;padding:11px 15px;border-radius:12px;border:1px solid rgba(52,211,153,.5);background:rgba(6,78,59,.28);text-align:left;display:grid;gap:4px}
.result-saved-box h4{margin:0;color:#6ee7b7;font-size:.92rem}
.result-saved-box p{margin:0;color:#d1fae5;font-size:.83rem;line-height:1.45}
@media(max-width:640px){.archive-kpis,.flag-presets-grid{grid-template-columns:repeat(2,1fr)}}
</style>
