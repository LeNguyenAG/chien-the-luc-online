<script setup>
import { t } from '../i18n/index.js';
import { localizeBootstrap, localizeEmpireLabel, localizeGeneralRole, localizeRegionRecords } from '../i18n/geo.js';
import { getGradeMeta } from '../data/rank.data.js';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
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
import ConquestBattleCanvas from '../components/ConquestBattleCanvas.vue';
import { preloadBattleAssets } from '../data/battleAssetManager.js';
import ConquestControlModal from '../components/ConquestControlModal.vue';
import MatchupIntelCard from '../components/MatchupIntelCard.vue';
import SeasonTerritoryMap from '../components/SeasonTerritoryMap.vue';
import { useAuthStore } from '../stores/auth.store.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';
import { useCampaignStore } from '../stores/campaign.store.js';
import { useArmyStore } from '../stores/army.store.js';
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
});
const emit = defineEmits(['open-lobby', 'enter-room-game']);
const campaign = useCampaignStore();
const army = useArmyStore();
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
const bootstrap = ref(null);

// Chơi Đấu Tự Do cùng bạn bè & Hệ thống Chiến Khu Mùa Giải 22 Vùng (Map #01, #02...)
const showFriendCoop = ref(false);
const freeFriends = ref([]);
const loadingFriends = ref(false);
const creatingFriendRoom = ref(false);
let unsubRoomStart = null;
let unsubWorldChallenge = null;

const worldBusy = ref(false);
const worldJoinCode = ref('');
const showWorldInvitePanel = ref(false);
const activeWorldBattleMeta = ref(null); // { worldId, isAiDefense, defenderSeat }
const outgoingChallengeSecLeft = ref(0);
let outgoingChallengeTimer = null;

const activeWorld = computed(() => mp.activeWorld);
const worldOverview = computed(() => mp.worldOverview);
const myWorldSeat = computed(() => mp.myWorldSeat);
const myWorldEmpire = computed(() => {
  const code = myWorldSeat.value?.regionCode;
  if (!code) return null;
  return (mp.empires || []).find((e) => e.empireCode === code) || null;
});
const canBattleInActiveWorld = computed(() => (
  Boolean(activeWorld.value && activeWorld.value.status === 'ACTIVE' && myWorldSeat.value?.status === 'ACTIVE')
));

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
  const fallback = ['TU_LE', 'KINH_CHAU', 'DUONG_CHAU', 'KY_CHAU', 'ICH_CHAU', 'LUONG_CHAU'];
  for (const f of fallback) {
    if (next.length >= 6) break;
    if (!next.includes(f)) next.push(f);
  }
  selectedCodes.value = next.slice(0, 6);
  if (factionCount.value > 2 && activeWorld.value?.mode === 'PUBLIC_MATCH') {
    factionCount.value = 2;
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
  worldBusy.value = true;
  notice.value = '';
  try {
    const pref = selectedCodes.value[0] || null;
    const detail = await mp.createWorld({ mode, preferredRegion: pref });
    await mp.fetchWorldsOverview().catch(() => {});
    anchorSlotsToMyWorldSeat();
    const wNum = String(detail?.world?.worldNumber || 1).padStart(2, '0');
    notice.value = mode === 'SOLO_BOT'
      ? `🤖 Đã mở Chiến Khu Đấu Bot #${wNum} (22 vùng) — Khởi binh từ ${regionsByCode.value[detail?.mySeat?.regionCode]?.name || pref}!`
      : `🤝 Đã tạo Chiến Khu Phòng Bạn #${wNum} · Mã mời: ${detail?.world?.inviteCode} — Hãy mời bạn bè cùng tranh bá!`;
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
const battleTheaterMode = ref('LAND'); // LAND | NAVAL (Thủy Chiến Xích Bích & Hải Đảo)
const controlProfiles = ref(loadControlProfiles('PVE_1P'));
const stage = ref('LOBBY'); // LOBBY | BATTLE | RESULT
const auth = useAuthStore();
const mp = useMultiplayerStore();
const canAdvanceSeason = computed(() => ['ADMIN', 'KING'].includes(auth.user?.systemRole));

function resolveSeasonEmpire(regionCode) {
  return resolveEmpireBundleClient(mp.season, regionCode, regionsByCode.value, regionRecords.value);
}

const empireFrontierSuggestion = computed(() => {
  const firstCode = activeRegionCodes.value[0];
  if (!firstCode || !Object.keys(regionsByCode.value).length) return { empireCode: firstCode, empireName: '', controlledRegions: [], targets: [] };
  const raw = computeEmpireAttackableTargets(mp.season, firstCode, regionsByCode.value, regionRecords.value);
  return {
    ...raw,
    targets: (raw.targets || []).map((tg) => ({
      ...tg,
      fairness: evaluateTargetFairness(mp.season, firstCode, tg.regionCode, regionsByCode.value, regionRecords.value),
    })),
  };
});
const attackableRegionSet = computed(() => new Set(empireFrontierSuggestion.value.targets.map((t) => t.regionCode)));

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

function pickAutoSurroundingOpponents(baseCode, totalSlots = Number(factionCount.value) || 2) {
  const contiguous = autoBuildContiguousMatchup(mp.season, baseCode, 6, regionsByCode.value, regionRecords.value);
  const picked = contiguous.length >= 2 ? contiguous : [baseCode];
  return {
    codes: picked,
    suggestedNames: picked.slice(1, totalSlots).map((c) => regionsByCode.value[c]?.name || c),
  };
}

function allowedRegionsForSlot(slotIdx) {
  // Đấu Tự Do: cho phép chọn BẤT KỲ vùng khởi đầu nào trên 22 vùng, chỉ chặn trùng vùng hoặc trùng cùng 1 đế chế đã chiếm trọn!
  return getAllowedRegionsForSlot(mp.season, selectedCodes.value.slice(0, factionCount.value), slotIdx, regionsByCode.value, regionRecords.value, { allowAnyStart: true });
}

watch(factionCount, (nextCnt) => {
  const n = Number(nextCnt) || 2;
  if (!Object.keys(regionsByCode.value).length) return;
  const cur = selectedCodes.value.slice(0, n);
  const check = validateClientMatchup(mp.season, cur, regionsByCode.value, regionRecords.value, { allowAnyStart: true });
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
    const pBonus = computeCampaignPlayerBonuses(campaign.upgrades);
    const allowedBotRoles = new Set(bot.generals || []);
    const botGenerals = deepClone(enemyRec.generals || [])
      .filter((g) => !allowedBotRoles.size || allowedBotRoles.has(g.role))
      .map((g) => ({ ...g, status: 'SAN_SANG', lives: 2, level: bot.generalLevel || 1 }));
    const armyGenByRole = Object.fromEntries((army.generals || []).map((g) => [g.role, g]));
    const playerUnitSkills = Object.fromEntries((army.units || []).map((u) => [u.unitId, u.skills || []]));
    const playerGenerals = deepClone(playerRec.generals || []).map((g) => {
      const ag = armyGenByRole[g.role];
      return {
        ...g,
        name: ag?.customName || g.name,
        status: 'SAN_SANG',
        lives: 2,
        dead: false,
        level: ag?.level || campaign.upgrades?.generals?.[g.role] || 1,
        skills: Array.isArray(ag?.skills) ? [...ag.skills] : [],
      };
    });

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
          campaignMods: {
            attackBonus: pBonus.attackPct,
            defenseBonus: pBonus.defensePct,
            regenPct: pBonus.regenPct,
            marchSpeedPct: pBonus.generalBuffPct * 0.25,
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

  const factions = selectedParticipants.value.map((p, idx) => {
    const emp = resolveSeasonEmpire(p.regionCode);
    const labelBase = emp.empireCode !== p.regionCode ? `${localizeEmpireLabel(emp.empireName, emp.empireCode)} (${p.short})` : p.regionName;
    const rp = roomRoster[idx] || null;
    const isRoomHuman = Boolean(effectiveRoom && rp && !rp.isBot);
    const isSlotAi = effectiveRoom ? !isRoomHuman : p.isAi;
    const displayName = isRoomHuman
      ? `${rp.displayName || labelBase} (${p.short})`
      : controlMode.value === 'PVP_2P' && !effectiveRoom
        ? (idx === 0 ? `${labelBase} (P1)` : idx === 1 ? `${labelBase} (P2)` : `${labelBase} (AI)`)
        : controlMode.value === 'PVE_1P' && !effectiveRoom
          ? (idx === 0 ? `${labelBase} (P1)` : `${labelBase} (AI)`)
          : `${labelBase} (AI)`;
    return {
      id: p.id,
      teamId: slotTeams.value[idx] || rp?.teamId || 'FFA',
      regionCode: p.regionCode,
      empireCode: emp.empireCode,
      extraRegionShares: emp.extraRegionShares,
      regionName: labelBase,
      baseName: labelBase,
      name: displayName,
      color: p.color,
      isAi: isSlotAi,
      militaryScore: Number(p.record?.militaryScore || 0),
      carryoverReserve: Number(p.record?.carryoverReserve || 0),
      aiExp: Number(p.record?.aiExp || 0),
      generals: deepClone(p.record?.generals || []),
    };
  });
  const battlefieldRegionId = matchedRoom?.regionId || effectiveRoom?.regionId || selectedCodes.value[0] || 'TU_LE';
  return {
    controlMode: effectiveRoom ? 'PVE_1P' : controlMode.value,
    observerMode: !effectiveRoom && controlMode.value === 'AI_VS_AI',
    navalMode: battleTheaterMode.value === 'NAVAL',
    battlefieldRegionId,
    regions: bootstrap.value.regions,
    factions,
  };
});

const ownershipStats = computed(() => {
  if (mp.empires?.length) {
    return mp.empires.slice(0, 6).map((e) => ({
      code: e.empireCode,
      name: e.empireName,
      color: e.color || '#b8944f',
      count: e.weightedRegions,
      score: regionRecords.value[e.empireCode]?.militaryScore || 0,
    }));
  }
  const counts = {};
  for (const rec of Object.values(regionRecords.value)) {
    const owner = rec.ownerCode || rec.code;
    counts[owner] = (counts[owner] || 0) + 1;
  }
  return Object.entries(counts)
    .map(([code, count]) => ({ code, name: regionsByCode.value[code]?.name || code, color: regionRecords.value[code]?.color || '#b8944f', count, score: regionRecords.value[code]?.militaryScore || 0 }))
    .sort((a, b) => b.count - a.count || b.score - a.score)
    .slice(0, 6);
});

const localMapSplitGradients = computed(() => {
  const terrs = mp.season?.territories || {};
  const list = [];
  for (const poly of allMapPolys) {
    const t = terrs[poly.code];
    if (!t || !t.isSplit || !t.shares?.length) continue;
    const stops = [];
    let cursor = 0;
    t.shares.forEach((s, idx) => {
      const start = Math.max(0, Math.min(100, cursor));
      const end = idx === t.shares.length - 1 ? 100 : Math.max(start, Math.min(100, cursor + Number(s.share || 0)));
      stops.push({ offset: `${start}%`, color: s.color || poly.color });
      stops.push({ offset: `${Math.max(start, end - 0.8)}%`, color: s.color || poly.color });
      cursor = end;
    });
    list.push({ id: `cq-split-${poly.code}`, stops });
  }
  return list;
});

function pointsAttr(points) {
  return (points || []).map(([x, y]) => `${x},${100 - y}`).join(' ');
}

function ownerColorOf(code) {
  // ĐỒNG BỘ 100% MÀU CHIẾM ĐƯỢC & CHIA MÀU TỪ MÙA GIẢI!
  const terr = mp.season?.territories?.[code];
  if (terr?.shares?.length) {
    if (terr.isSplit && terr.shares.length > 1) return `url(#cq-split-${code})`;
    return terr.shares[0].color || allMapPolys.find((p) => p.code === terr.shares[0].empireCode)?.color || '#5e5342';
  }
  const rec = regionRecords.value[code];
  const owner = rec?.ownerCode || code;
  return regionRecords.value[owner]?.color || allMapPolys.find((p) => p.code === code)?.color || '#5e5342';
}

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
  const n = Number(factionCount.value) || 2;
  const next = [...selectedCodes.value];
  const existingIdx = next.slice(0, n).indexOf(code);
  if (existingIdx >= 0 && existingIdx !== slotIdx) {
    const old = next[slotIdx];
    next[slotIdx] = code;
    next[existingIdx] = old;
  } else {
    next[slotIdx] = code;
  }

  // Cho phép chọn BẤT KỲ vùng khởi đầu nào (giữ nguyên luật không 2 phe thuộc trọn vẹn cùng 1 Đế chế!)
  const check = validateClientMatchup(mp.season, next.slice(0, n), regionsByCode.value, regionRecords.value, { allowAnyStart: true });
  if (!check.ok) {
    if (slotIdx === 0) {
      const auto = pickAutoSurroundingOpponents(code, n);
      selectedCodes.value = auto.codes;
      notice.value = auto.suggestedNames.length
        ? t('cv.autoSelected', { name: regionsByCode.value[code]?.name || code, list: auto.suggestedNames.join(', ') })
        : '';
      if (mp.currentRoom && mp.currentRoom.status === 'WAITING') mp.selectRegion(code);
      return true;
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
  if (tg?.fairness && ['BOSS_1V3', 'STRONG_1V2'].includes(tg.fairness.tier) && tg.fairness.helpers?.length) {
    const selfCode = activeRegionCodes.value[0];
    const codes = [selfCode, tg.regionCode, ...tg.fairness.helpers.map((h) => h.regionCode)];
    const teams = codes.map((c) => (c === tg.regionCode ? 'TEAM_1' : 'TEAM_2'));
    applyCoalitionSuggestion({
      buttonLabel: t('cv.vsLabel', { badge: tg.fairness.shortBadge, name: tg.defenderEmpireName }),
      regionCodes: codes,
      teamAssignments: teams,
    });
    return;
  }
  setSlotRegion(1, tg.regionCode);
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
  const matchupCheck = validateClientMatchup(mp.season, activeRegionCodes.value, regionsByCode.value, regionRecords.value, { allowAnyStart: true });
  if (!matchupCheck.ok) {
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

function onMatchEnd(result) {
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

  lastResult.value = { ...result, newlyUnlocked };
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
  preloadBattleAssets();
  await loadBootstrap(false);
  mp.connect();
  if (!props.campaignStage && !props.activeRoom) {
    refreshWorldsHub(true);
  }
  mp.fetchSeason().catch(() => {});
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
        notice.value = '⏱️ Chủ đất không ứng chiến sau 25s — Tiến quân đánh với Quân Thủ Thành AI của đối thủ!';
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
    } else if (ev === 'error' && payload?.message) {
      notice.value = payload.message;
    }
  });
});

onBeforeUnmount(() => {
  if (unsubRoomStart) unsubRoomStart();
  if (unsubWorldChallenge) unsubWorldChallenge();
  if (outgoingChallengeTimer) clearInterval(outgoingChallengeTimer);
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
    <header class="cq-hero panel">
      <div>
        <span class="eyebrow">{{ t('cv.heroEyebrow') }}</span>
        <h1>{{ t('cv.heroTitle') }}</h1>
        <p>{{ t('cv.heroDesc') }}</p>
      </div>
      <div class="hero-btns">
        <button type="button" class="button button-primary" @click="emit('open-lobby')">{{ t('cv.btnOnline') }}</button>
        <button class="button button-secondary" @click="showControlSetup = true"><Sliders :size="16" /> {{ t('cv.btnControls') }}</button>
        <button class="button button-secondary" @click="showGuide = true"><BookOpen :size="16" /> {{ t('cv.btnGuide') }}</button>
        <button class="button button-secondary" @click="resetAll"><RotateCcw :size="16" /> {{ t('cv.btnReset') }}</button>
      </div>
    </header>

    <div v-if="notice" class="alert alert-success">{{ notice }}</div>

    <!-- TRUNG TÂM CHIẾN KHU MÙA GIẢI 22 VÙNG (TỰ CHIA MAP #01, #02... THEO TRÌNH ĐỘ · MỜI BẠN · ĐẤU BOT) -->
    <section v-if="stage === 'LOBBY' && !props.campaignStage && !props.activeRoom" class="worlds-hub panel">
      <div class="wh-top">
        <div class="wh-title-wrap">
          <span class="eyebrow">🏛️ TRANH BÁ THIÊN HẠ · 22 VÙNG ĐẤT / CHIẾN KHU · THỐNG NHẤT ĐỂ KHẮC NGỌC TỶ</span>
          <h2>
            <Crown :size="18" />
            <template v-if="activeWorld">
              Chiến Khu #{{ String(activeWorld.worldNumber).padStart(2, '0') }} · Mùa {{ activeWorld.seasonNumber }}
              <span class="wh-mode-pill" :class="activeWorld.mode.toLowerCase()">
                {{ activeWorld.mode === 'PUBLIC_MATCH' ? '⚔️ Ghép Ngang Trình' : activeWorld.mode === 'FRIENDS_PRIVATE' ? '🤝 Phòng Bạn Bè' : '🤖 Đấu Bot 22 Vùng' }}
              </span>
            </template>
            <template v-else>Chọn hoặc Ghép Chiến Khu Mùa Giải (Map #01, #02...)</template>
          </h2>
        </div>

        <div v-if="worldOverview?.mySkill" class="wh-skill-badge" :style="{ '--bc': worldOverview.mySkill.bracket.color }">
          <span>{{ worldOverview.mySkill.bracket.icon }} Nhóm: <b>{{ worldOverview.mySkill.bracket.name }}</b></span>
          <small>{{ worldOverview.mySkill.rankIcon }} {{ worldOverview.mySkill.rankName }} · Lực chiến ghép: {{ worldOverview.mySkill.skillPower }}</small>
        </div>
      </div>

      <!-- HÀNG NÚT HÀNH ĐỘNG NHANH -->
      <div class="wh-actions-row">
        <button type="button" class="button wh-btn-match" :disabled="worldBusy" @click="handleAutoJoinPublicWorld">
          <Swords :size="15" /> {{ worldBusy ? 'Đang ghép...' : '⚔️ Ghép Chiến Khu Ngang Trình' }}
        </button>
        <button type="button" class="button button-secondary" :disabled="worldBusy" @click="handleCreateCustomWorld('FRIENDS_PRIVATE')">
          <Users :size="15" /> 🤝 Tạo Map Mời Bạn (22 Vùng)
        </button>
        <button type="button" class="button button-secondary" :disabled="worldBusy" @click="handleCreateCustomWorld('SOLO_BOT')">
          <Bot :size="15" /> 🤖 Tạo Map Solo Bot (22 Vùng)
        </button>
        <div class="wh-code-join">
          <input v-model="worldJoinCode" type="text" maxlength="12" placeholder="Nhập mã mời (VD: CK01AB)..." @keyup.enter="handleSelectOrJoinWorld(worldJoinCode)" />
          <button type="button" class="button button-secondary" :disabled="worldBusy || !worldJoinCode.trim()" @click="handleSelectOrJoinWorld(worldJoinCode)">Vào</button>
        </div>
      </div>

      <!-- TRẠNG THÁI LÃNH CHÚA TRONG MAP # HIỆN TẠI -->
      <div v-if="activeWorld" class="wh-active-bar" :class="{ unified: activeWorld.status === 'UNIFIED', fallen: myWorldSeat?.status === 'ELIMINATED' }">
        <div v-if="activeWorld.status === 'UNIFIED'" class="wh-status-msg">
          👑 <b>MÙA {{ activeWorld.seasonNumber }} · MAP #{{ String(activeWorld.worldNumber).padStart(2, '0') }} ĐÃ THỐNG NHẤT THIÊN HẠ!</b>
          Thiên Tử: <b>{{ activeWorld.championName }}</b> ({{ activeWorld.championRegionName }}) — Ngọc Tỷ đã được khắc vĩnh viễn vào Trang Cá Nhân!
          <button type="button" class="tiny-cfg-btn" @click="handleAutoJoinPublicWorld">⚔️ Đăng Ký Chiến Khu # Mới</button>
        </div>
        <div v-else-if="myWorldSeat?.status === 'ELIMINATED'" class="wh-status-msg">
          ⚔️ <b>Lãnh thổ của bạn tại Map #{{ String(activeWorld.worldNumber).padStart(2, '0') }} đã thất thủ!</b>
          Chiến tích tham chiến đã được ghi vào Trang Cá Nhân. Bạn có thể đăng ký sang một Chiến Khu # mới ngay lập tức!
          <button type="button" class="tiny-cfg-btn" @click="handleAutoJoinPublicWorld">🔄 Ghép Chiến Khu # Mới Ngay</button>
        </div>
        <div v-else-if="myWorldSeat" class="wh-lord-strip">
          <div class="wh-lord-info">
            <span>🏯 Lãnh địa của bạn: <b>{{ regionsByCode[myWorldSeat.regionCode]?.name || myWorldSeat.regionName }}</b></span>
            <span>🗺️ Đang nắm: <b>{{ myWorldEmpire?.weightedRegions || 1 }}/22 vùng</b></span>
            <span>👥 Trong Map: <b>{{ activeWorld.activeHumanCount }} Người · {{ Math.max(0, 22 - activeWorld.activeHumanCount) }} Bot</b></span>
            <span v-if="myWorldSeat.shieldRemainingSec > 0" class="wh-shield-pill">🛡️ Khiên bảo hộ: {{ Math.ceil(myWorldSeat.shieldRemainingSec / 60) }}p</span>
          </div>
          <div class="wh-lord-tools">
            <button type="button" class="tiny-cfg-btn" @click="copyWorldInviteCode(activeWorld.inviteCode)">📋 Mã mời: {{ activeWorld.inviteCode }}</button>
            <button type="button" class="tiny-cfg-btn" @click="openWorldInviteFriends">👥 Mời bạn vào Map #{{ String(activeWorld.worldNumber).padStart(2, '0') }}</button>
            <button type="button" class="tiny-cfg-btn danger-mini" @click="handleLeaveActiveWorld">Rời Map</button>
          </div>
        </div>
        <div v-else class="wh-status-msg">
          👁️ Đang xem <b>Map #{{ String(activeWorld.worldNumber).padStart(2, '0') }}</b> ({{ activeWorld.activeHumanCount }}/22 người thật · còn {{ activeWorld.botRegionsOpen }} vùng Bot trống).
          <button v-if="activeWorld.status === 'ACTIVE' && activeWorld.botRegionsOpen > 0" type="button" class="tiny-cfg-btn" @click="handleSelectOrJoinWorld(activeWorld.id)">⚔️ Tham Gia Map Này Ngay</button>
        </div>

        <!-- KHUNG MỜI BẠN BÈ VÀO CHUNG MAP #N -->
        <div v-if="showWorldInvitePanel && activeWorld" class="wh-invite-drawer">
          <small>Chọn bạn bè để mời trực tiếp vào <b>Map #{{ String(activeWorld.worldNumber).padStart(2, '0') }}</b> (nhận vùng đất riêng trên cùng bản đồ 22 vùng):</small>
          <div v-if="freeFriends.length" class="fc-friends-list">
            <div v-for="fr in freeFriends" :key="fr.userId" class="fc-friend-chip">
              <span><i class="fc-dot" :class="{ on: fr.isOnline }" /> {{ fr.displayName }}</span>
              <button type="button" class="tiny-cfg-btn" @click="mp.inviteFriendToWorld(fr.userId, activeWorld.id); notice = `📨 Đã gửi lời mời vào Map #${String(activeWorld.worldNumber).padStart(2, '0')} cho ${fr.displayName}!`">Mời vào Map</button>
            </div>
          </div>
          <small v-else class="fc-wait-note">Chưa có bạn bè trong danh sách. Bạn có thể gửi mã mời <b>{{ activeWorld.inviteCode }}</b> cho bạn bè nhập ở trên!</small>
        </div>
      </div>

      <!-- DANH SÁCH CÁC CHIẾN KHU ĐANG MỞ & ĐÃ THỐNG NHẤT (PHÂN BIỆT THEO SỐ #01, #02, #03...) -->
      <div v-if="(worldOverview?.activeWorlds?.length || 0) + (worldOverview?.unifiedWorlds?.length || 0) > 0" class="wh-maps-strip">
        <button
          v-for="w in [...(worldOverview?.activeWorlds || []), ...(worldOverview?.unifiedWorlds || []).slice(0, 4)]"
          :key="w.id"
          type="button"
          class="wh-map-card"
          :class="{ selected: activeWorld?.id === w.id, unified: w.status === 'UNIFIED', joined: w.mySeatStatus === 'ACTIVE' }"
          @click="mp.loadWorld(w.id).then(() => anchorSlotsToMyWorldSeat())"
        >
          <div class="wmc-head">
            <span class="wmc-num">MAP #{{ String(w.worldNumber).padStart(2, '0') }}</span>
            <span class="wmc-season">Mùa {{ w.seasonNumber }}</span>
            <span class="wmc-tag" :style="{ color: w.bracket?.color || '#f5d07a' }">{{ w.bracket?.icon || '🗺️' }} {{ w.mode === 'SOLO_BOT' ? 'Bot' : (w.mode === 'FRIENDS_PRIVATE' ? 'Bạn bè' : w.bracket?.name) }}</span>
          </div>
          <div class="wmc-meta">
            <span>👥 {{ w.activeHumanCount }}/22 Người</span>
            <span v-if="w.status === 'UNIFIED'" class="wmc-champ">👑 {{ w.championName }}</span>
            <span v-else-if="w.topEmpireName">🏆 {{ w.topEmpireName }} ({{ w.topEmpireRegions }}/22)</span>
          </div>
          <small v-if="w.mySeatStatus === 'ACTIVE'" class="wmc-mine">★ Bạn đang giữ {{ w.myRegionName }}</small>
          <small v-else-if="w.mySeatStatus === 'ELIMINATED'" class="wmc-fallen">Đã diệt quốc</small>
        </button>
      </div>
    </section>

    <!-- OVERLAY ĐẾM NGƯỢC CHIẾN THƯ PvP 25 GIÂY (BÊN CÔNG ĐANG CHỜ CHỦ ĐẤT ONLINE ỨNG CHIẾN) -->
    <div v-if="mp.outgoingWorldChallenge" class="challenge-wait-backdrop">
      <div class="challenge-wait-modal panel">
        <Swords :size="36" class="gold-crown" />
        <span class="eyebrow">⚔️ CHIẾN THƯ TRỰC TIẾP · MAP #{{ String(mp.outgoingWorldChallenge.worldNumber || 1).padStart(2, '0') }}</span>
        <h3>Đang gửi Chiến Thư tới {{ mp.outgoingWorldChallenge.defenderRankIcon }} {{ mp.outgoingWorldChallenge.defenderName }}</h3>
        <p>Chủ đất đang Online! Nếu đối thủ chấp nhận trong <b>{{ outgoingChallengeSecLeft }}s</b>, hai bên sẽ giao chiến <b>PvP thời gian thực</b>. Hết giờ hoặc từ chối sẽ tự động đánh với <b>Quân Thủ Thành AI</b> của chủ đất!</p>
        <div class="cwm-countdown">{{ outgoingChallengeSecLeft }}s</div>
        <button type="button" class="button button-ghost" @click="mp.cancelWorldChallenge()">Rút lại chiến thư</button>
      </div>
    </div>

    <!-- BẢN ĐỒ CHIẾN TRƯỜNG MÙA GIẢI DÙNG CHUNG (SƠN MÀU & CHIA NỬA MÀU 2 PHE) -->
    <SeasonTerritoryMap
      v-if="stage === 'LOBBY' && mp.season"
      :season="mp.season"
      :empires="mp.empires"
      :regions-by-code="regionsByCode"
      :active-slots="selectedParticipants.map((p, idx) => ({ factionId: p.id, regionCode: p.regionCode, displayName: p.regionName, teamId: slotTeams[idx] || 'FFA', color: p.color, kind: p.isAi ? 'AI' : 'HUMAN' }))"
      :selected-region-code="activeRegionCodes[activeSlot] || activeRegionCodes[0]"
      :can-advance-season="canAdvanceSeason"
      :compact="true"
      @select-region="onMapRegionClick"
      @advance-season="handleAdvanceSeason"
    />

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

    <!-- LOBBY -->
    <template v-if="stage === 'LOBBY'">
      <section class="lobby-top-grid">
        <!-- BẢN ĐỒ 22 VÙNG CHIẾM ĐƯỢC & ĐIỂM QUÂN ĐỘI -->
        <article class="panel map-card">
          <header>
            <div>
              <span class="eyebrow">{{ t('cv.mapEyebrow', { n: activeSlot + 1 }) }}</span>
              <h2><MapIcon :size="18" /> {{ t('cv.mapTitle') }}</h2>
            </div>
            <div class="slot-indicator">
              <button
                v-for="i in factionCount"
                :key="i"
                :class="{ active: activeSlot === i - 1 }"
                :style="{ '--sc': FACTION_PALETTE[(i - 1) % FACTION_PALETTE.length] }"
                @click="activeSlot = i - 1"
              >
                Phe {{ i }}: {{ regionsByCode[activeRegionCodes[i - 1]]?.short || '?' }}
              </button>
            </div>
          </header>

          <div class="svg-map-wrap">
            <svg viewBox="-12 -14 126 128" class="territory-svg">
              <defs>
                <linearGradient
                  v-for="grad in localMapSplitGradients"
                  :key="grad.id"
                  :id="grad.id"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop v-for="(st, si) in grad.stops" :key="si" :offset="st.offset" :stop-color="st.color" />
                </linearGradient>
              </defs>
              <image href="/assets/han-imperial-atlas-v1.5.1.png" x="-10" y="-15" width="120" height="130" preserveAspectRatio="xMidYMid slice" opacity="0.45" pointer-events="none" />
              <g v-for="poly in allMapPolys" :key="poly.code" class="map-region" @click="onMapRegionClick(poly.code)">
                <polygon
                  :points="pointsAttr(poly.points)"
                  :fill="ownerColorOf(poly.code)"
                  :fill-opacity="activeRegionCodes.includes(poly.code) ? 0.78 : (mp.season?.territories?.[poly.code]?.isSplit || (mp.season?.territories?.[poly.code]?.dominantEmpireCode && mp.season.territories[poly.code].dominantEmpireCode !== poly.code)) ? 0.68 : attackableRegionSet.has(poly.code) ? 0.48 : 0.3"
                  :stroke="activeRegionCodes.includes(poly.code) ? '#ffe680' : attackableRegionSet.has(poly.code) ? '#7dffb2' : '#d6be8c'"
                  :stroke-width="activeRegionCodes.includes(poly.code) ? 1.25 : attackableRegionSet.has(poly.code) ? 0.95 : 0.45"
                  :stroke-dasharray="attackableRegionSet.has(poly.code) && !activeRegionCodes.includes(poly.code) ? '2.2 1.2' : null"
                />
                <text :x="poly.label[0]" :y="100 - poly.label[1]" text-anchor="middle" class="map-lbl">
                  {{ attackableRegionSet.has(poly.code) && !activeRegionCodes.includes(poly.code) ? `🎯${poly.short || poly.name}` : (poly.short || poly.name) }}
                </text>
                <text
                  v-if="(regionRecords[poly.code]?.militaryScore || 0) > 0"
                  :x="poly.label[0]"
                  :y="100 - poly.label[1] + 3.2"
                  text-anchor="middle"
                  class="map-score-lbl"
                >
                  ★{{ regionRecords[poly.code].militaryScore }}{{ evaluateRegionLegacyBuffs(regionRecords[poly.code].militaryScore).active.map((m) => m.icon).join('') }}
                </text>
              </g>
            </svg>
          </div>

          <div class="ownership-strip">
            <span v-for="o in ownershipStats" :key="o.code" :style="{ '--oc': o.color }">
              <i /><b>{{ localizeEmpireLabel(o.name) }}</b>: {{ o.count }} {{ t('stm.regionsUnit') }} <small v-if="o.score > 0">(★{{ o.score }})</small>
            </span>
          </div>
        </article>

        <!-- THIẾT LẬP MẶT TRẬN -->
        <article class="panel config-card">
          <header>
            <div><span class="eyebrow">{{ t('cv.pickEyebrow') }}</span><h2>{{ t('cv.pickTitle') }}</h2></div>
            <Gamepad2 :size="20" />
          </header>

          <div class="quick-presets">
            <button class="fair-rand-btn" @click="drawRandomBorderMatchup(false)"><Dices :size="14" /> {{ t('cv.btnRandFair', { n: factionCount }) }}</button>
            <button @click="drawRandomBorderMatchup(true)"><Dices :size="14" /> 🎯 Random quanh {{ regionsByCode[selectedCodes[0]]?.short || 'Phe 1' }}</button>
            <button @click="applyPreset(2, ['TU_LE', 'KINH_CHAU'])">{{ t('cv.preset1') }}</button>
            <button @click="applyPreset(4, ['TU_LE', 'KY_CHAU', 'KINH_CHAU', 'DU_CHAU'])">{{ t('cv.preset2') }}</button>
          </div>

          <div v-if="empireFrontierSuggestion.targets.length" class="frontier-suggest-box">
            <small>
              🎯 <b>{{ t('cv.frontierHead', { name: localizeEmpireLabel(empireFrontierSuggestion.empireName, empireFrontierSuggestion.empireCode) }) }}</b>
              ({{ t('cv.frontierSub') }}):
            </small>
            <div class="frontier-chips">
              <button
                v-for="tg in empireFrontierSuggestion.targets.slice(0, 8)"
                :key="tg.regionCode"
                type="button"
                class="frontier-chip"
                :class="{ picked: activeRegionCodes.slice(1).includes(tg.regionCode) }"
                :title="tg.fairness?.fullLabel || ''"
                @click="quickSelectFrontierTarget(tg)"
              >
                ⚔️ {{ localizeEmpireLabel(tg.regionName, tg.regionCode) }}
                <small v-if="tg.defenderEmpireCode !== tg.regionCode">({{ localizeEmpireLabel(tg.defenderEmpireName, tg.defenderEmpireCode) }})</small>
                <small v-else-if="tg.isSplit">({{ t('stm.splitTag') }})</small>
                <em
                  v-if="tg.fairness"
                  class="fair-chip-tag"
                  :style="{ borderColor: tg.fairness.color, color: tg.fairness.color }"
                >{{ tg.fairness.shortBadge }}</em>
              </button>
            </div>
          </div>

          <div class="selector-group">
            <label>{{ t('cv.numFactions') }}</label>
            <div class="btn-row">
              <button v-for="n in [2, 3, 4, 5, 6]" :key="n" :class="{ active: factionCount === n }" @click="factionCount = n">
                <b>{{ n }} {{ t('cv.regionsCap') }}</b>
                <small>{{ t('cv.mode' + n) }}</small>
              </button>
            </div>
          </div>

          <div class="selector-group">
            <label>{{ t('cv.pickEach') }}</label>
            <div class="slot-selects">
              <div v-for="i in factionCount" :key="i" class="slot-select-item" :style="{ '--fc': FACTION_PALETTE[(i - 1) % FACTION_PALETTE.length] }">
                <span>
                  Phe {{ i }}
                  <em v-if="slotTeams[i - 1] && slotTeams[i - 1] !== 'FFA'" class="team-mini-tag">
                    {{ slotTeams[i - 1] === 'TEAM_1' ? t('cv.team1') : slotTeams[i - 1] === 'TEAM_2' ? t('cv.team2') : t('cv.team3') }}
                  </em>
                </span>
                <select :value="selectedCodes[i - 1]" @change="setSlotRegion(i - 1, $event.target.value)">
                  <option
                    v-for="r in regionsList"
                    :key="r.code"
                    :value="r.code"
                    :disabled="i > 1 && selectedCodes[i - 1] !== r.code && !allowedRegionsForSlot(i - 1).has(r.code)"
                  >
                    {{ (i > 1 && attackableRegionSet.has(r.code)) ? '⚔️ ' : '' }}{{ r.name }} ({{ (r.cities || []).length }} {{ t('stm.citiesUnit') }} · ★{{ regionRecords[r.code]?.militaryScore || 0 }})
                  </option>
                </select>
              </div>
            </div>
            <div v-if="factionCount >= 3" class="balance-team-bar">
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

          <div class="selector-group">
            <label>🗺️ Loại Chiến Trường</label>
            <div class="btn-row">
              <button type="button" :class="{ active: battleTheaterMode === 'LAND' }" @click="battleTheaterMode = 'LAND'">
                <b>🏔️ Lục Chiến Đại Hán</b>
                <small>22 châu quận · Thành trì, quan đạo &amp; địa hình thật</small>
              </button>
              <button type="button" :class="{ active: battleTheaterMode === 'NAVAL' }" @click="battleTheaterMode = 'NAVAL'">
                <b>⚓ Thủy Chiến Xích Bích &amp; Hải Đảo</b>
                <small>Quần đảo · Hướng Gió · Triều Lên/Ròng · Hỏa Thuyền · Cọc Ngầm</small>
              </button>
            </div>
          </div>

          <div class="selector-group">
            <label>{{ t('cv.playMode') }}</label>
            <div class="btn-row">
              <button :class="{ active: controlMode === 'PVP_2P' }" @click="controlMode = 'PVP_2P'">
                <Users :size="15" /><b>2P + {{ Math.max(0, factionCount - 2) }} AI</b>
                <small>{{ t('cv.pm2p') }}</small>
              </button>
              <button :class="{ active: controlMode === 'PVE_1P' }" @click="controlMode = 'PVE_1P'">
                <Swords :size="15" /><b>1P vs {{ factionCount - 1 }} AI</b>
                <small>{{ t('cv.pm1p') }}</small>
              </button>
              <button :class="{ active: controlMode === 'AI_VS_AI' }" @click="controlMode = 'AI_VS_AI'">
                <Bot :size="15" /><b>{{ t('cv.pmObs', { n: factionCount }) }}</b>
                <small>{{ t('cv.pmObsSub') }}</small>
              </button>
              <button type="button" :class="{ active: showFriendCoop || Boolean(activeFreeWaitingRoom) }" @click="openFriendCoopPanel">
                <Users :size="15" /><b>{{ t('cv.pmFriends') }}</b>
                <small>{{ t('cv.pmFriendsSub') }}</small>
              </button>
            </div>
          </div>

          <!-- PHÒNG ĐẤU TỰ DO CÙNG BẠN BÈ (MỜI BẠN TRỰC TIẾP + CHỌN BẤT KỲ VÙNG KHỞI ĐẦU + GIỮ LOGIC ĐẤT CHIẾM ĐƯỢC) -->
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

          <!-- CHỌN 3 KIỂU ĐIỀU KHIỂN (BÀN TRÁI / BÀN PHẢI / CHUỘT) & TÙY CHỈNH NÚT RIÊNG -->
          <div v-if="controlMode !== 'AI_VS_AI'" class="selector-group ctrl-quick-box">
            <div class="ctrl-quick-head">
              <label>{{ t('cv.ctrlMode') }}</label>
              <button class="tiny-cfg-btn" @click="showControlSetup = true"><Sliders :size="12" /> {{ t('cv.btnCustomize') }}</button>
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

          <!-- THỐNG KÊ LÃNH THỔ ĐỐI ĐẦU & GỢI Ý CÂN BẰNG KÈO TRƯỚC KHI ĐÁNH -->
          <MatchupIntelCard
            :report="preBattleReport"
            :can-apply-coalition="true"
            :can-auto-balance="factionCount >= 3"
            @apply-coalition="applyCoalitionSuggestion"
            @auto-balance="applyAutoBalancedTeams(2)"
          />

          <button class="button button-primary button-full start-btn" @click="startBattle">
            <Swords :size="19" /> {{ t('cv.btnStart') }} ({{ selectedParticipants.map((p) => p.short).join(' ⚔ ') }})
          </button>
        </article>
      </section>

      <!-- XEM TRƯỚC CÁC THÀNH TRÌ THẬT, BUFF LỊCH SỬ & VÕ TƯỚNG CỦA CÁC VÙNG THAM CHIẾN -->
      <section class="participants-grid">
        <article v-for="p in selectedParticipants" :key="p.regionCode" class="panel faction-box" :style="{ '--fc': p.color }">
          <header>
            <span>
              <i />
              <b>{{ p.regionName }}</b>
              <em class="ctrl-tag">{{ p.roleTag }}</em>
              <select v-model="slotTeams[p.slotIdx]" class="team-select" :title="t('cv.teamSelTip')">
                <option value="FFA">{{ t('cv.optFfa') }}</option>
                <option value="TEAM_1">{{ t('cv.team1') }}</option>
                <option value="TEAM_2">{{ t('cv.team2') }}</option>
                <option value="TEAM_3">{{ t('cv.team3') }}</option>
              </select>
            </span>
            <small>{{ t('cv.wins') }} {{ p.record?.wins || 0 }} · {{ t('cv.milScore') }}: <b class="gold-num">★{{ p.legacy.score }}</b> · {{ t('cv.reserve') }}: <b>+{{ p.record?.carryoverReserve || 0 }}</b></small>
          </header>

          <!-- BUFF LỊCH SỬ ĐANG HIỆU LỰC -->
          <div class="legacy-row">
            <span class="legacy-lbl"><Award :size="13" /> {{ t('cv.legacyLbl') }}</span>
            <template v-if="p.legacy.active.length">
              <span v-for="m in p.legacy.active" :key="m.code" class="legacy-pill" :title="m.desc">{{ m.icon }} {{ m.name }} ({{ m.desc }})</span>
            </template>
            <span v-else class="legacy-none">{{ t('cv.legacyNone', { score: REGION_LEGACY_MILESTONES[0].minScore, icon: REGION_LEGACY_MILESTONES[0].icon, name: REGION_LEGACY_MILESTONES[0].name }) }}</span>
            <small v-if="p.nextMilestone" class="next-ms">{{ t('cv.nextMs') }}: {{ p.nextMilestone.icon }} {{ p.nextMilestone.minScore }}{{ t('histExtra.ptsShort') }}</small>
          </div>

          <!-- DANH SÁCH THÀNH TRÌ THẬT SẼ RA TRẬN -->
          <div class="cities-preview">
            <span v-for="c in p.citiesPreview" :key="c.code || c.id" class="city-tag" :data-tier="c.tierInfo.tier">
              {{ c.tierInfo.icon }} {{ c.ten }} <small>{{ c.tierInfo.defaultTroops }} {{ t('cv.troops') }} · +{{ c.tierInfo.regenPerSec }}/s</small>
            </span>
          </div>

          <!-- 6 VÕ TƯỚNG -->
          <div class="mini-gens">
            <span v-for="g in p.record?.generals || []" :key="g.role" :data-status="g.status.toLowerCase()" :title="`${g.name}: ${GENERAL_GARRISON_BUFFS[g.role]?.summary}`">
              {{ bootstrap.generalsCatalog[g.role]?.badge }} {{ localizeGeneralRole(g.role, 'prebattle', g.title) }}
              <em class="h-row"><Heart v-for="n in 2" :key="n" :size="9" :class="{ lost: n > g.lives }" /></em>
              <button v-if="g.status === 'BAT_SONG'" class="ransom-mini" @click="ransomGeneral(p.regionCode, g.role)">{{ t('cv.ransomBtn') }}</button>
            </span>
          </div>
        </article>
      </section>

      <!-- LỊCH SỬ GIAO CHIẾN -->
      <section class="panel history-panel">
        <header>
          <h3><History :size="17" /> {{ t('cv.histTitle') }}</h3>
          <small>{{ matchHistory.length }} {{ t('stm.battlesRecorded') }}</small>
        </header>
        <div v-if="matchHistory.length" class="history-list">
          <article v-for="h in matchHistory.slice(0, 10)" :key="h.id" class="history-item">
            <div>
              <small>{{ h.at }}</small>
              <b>{{ h.fighters }}</b> → <span class="win-txt">👑 {{ h.winnerName }}</span> ({{ h.duration }})
            </div>
            <p class="score-line">📊 {{ h.scores }}</p>
            <p v-if="h.unlocked?.length" class="unlock-line">✨ {{ h.unlocked.join(' · ') }}</p>
          </article>
        </div>
        <p v-else class="empty-hist">{{ t('cv.emptyHist') }}</p>
      </section>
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
        @match-recorded="(r) => { recordMatchHistoryOnce(r); if (!props.campaignStage) reportLocalSeasonOnce(r); }"
        @match-end="onMatchEnd"
        @exit="(props.campaignStage || props.activeRoom || props.resumeSession) ? emit('open-lobby') : (stage = 'LOBBY')"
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

.lobby-top-grid{display:grid;grid-template-columns:1.18fr 1fr;gap:14px;align-items:start}
.map-card,.config-card{padding:18px;display:grid;gap:12px}
.map-card>header,.config-card>header{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.map-card h2,.config-card h2{margin:2px 0 0;color:#f4e0b5;font:700 1.18rem "Segoe UI",Inter,system-ui,sans-serif;display:inline-flex;align-items:center;gap:7px}

.slot-indicator{display:flex;gap:5px;flex-wrap:wrap}
.slot-indicator button{padding:4px 9px;border-radius:8px;border:1px solid #594c36;border-left:3px solid var(--sc);background:#1b1610;color:#ded0b4;font-size:.73rem;cursor:pointer}
.slot-indicator button.active{border-color:#f0ca68;background:#352812;color:#fff2c2;font-weight:700}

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

.quick-presets{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.frontier-suggest-box{padding:8px 10px;border-radius:10px;background:rgba(46,35,16,.65);border:1px solid #8a6e38;display:grid;gap:6px}
.frontier-suggest-box>small{color:#f5df9c;font-size:.76rem;line-height:1.35}
.frontier-chips{display:flex;gap:5px;flex-wrap:wrap}
.frontier-chip{padding:4px 9px;border-radius:8px;border:1px solid #9e7d3c;background:#241c12;color:#ffebb3;font-size:.75rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
.frontier-chip small{color:#c9b48a;font-weight:500}
.fair-chip-tag{font-style:normal;font-size:.66rem;font-weight:800;padding:1px 6px;border-radius:999px;border:1px solid currentColor;background:rgba(0,0,0,.35)}
.frontier-chip.picked,.frontier-chip:hover{border-color:#ffd45e;background:#453212;color:#fff6cc}
.quick-presets button{display:inline-flex;justify-content:center;align-items:center;gap:5px;padding:8px;border-radius:9px;border:1px solid #5d4f38;background:#1e1811;color:#f1dfb6;font-size:.77rem;font-weight:700;cursor:pointer}
.quick-presets button.fair-rand-btn{border-color:#e5bd57;background:linear-gradient(135deg,#3f2d0f,#2a1d0a);color:#fff2b8}
.quick-presets button:hover{border-color:#e5bd57;background:#2f2412}

.selector-group{display:grid;gap:6px}
.selector-group>label{color:#d2c5ab;font-size:.8rem;font-weight:700}
.btn-row{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
.btn-row button{display:grid;justify-items:center;gap:2px;padding:9px 6px;border:1px solid #594b34;border-radius:10px;background:#191510;color:#ded0b4;cursor:pointer}
.btn-row button.active{border-color:#e5bd57;background:#352710;color:#fff0bc}
.btn-row button small{color:#a89b84;font-size:.69rem}

.slot-selects{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.slot-select-item{display:grid;gap:3px;padding:6px 8px;border-radius:9px;background:#18140f;border:1px solid #483d2c;border-left:3px solid var(--fc)}
.slot-select-item span{font-size:.7rem;color:#c9b898;font-weight:700}
.slot-select-item select{background:#231c14;color:#f6e6c2;border:1px solid #5c4e36;border-radius:6px;padding:5px 7px;font-size:.76rem}
.team-mini-tag{font-style:normal;margin-left:5px;color:#ffe694;font-weight:800}
.balance-team-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px}
.bal-btn{padding:5px 10px;border-radius:8px;border:1px solid #6b5838;background:#211a12;color:#f3e1b8;font-size:.74rem;font-weight:800;cursor:pointer}
.bal-btn.gold{border-color:#e5bd57;background:#3a2b10;color:#fff2b3}
.bal-summary{display:inline-flex;gap:8px;font-size:.73rem;color:#9cf7bc}
.start-btn{padding:12px;font-size:.96rem}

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

.worlds-hub{padding:14px 16px;display:grid;gap:12px;border-color:rgba(235,193,102,.46);background:linear-gradient(160deg,rgba(36,26,16,.95),rgba(17,13,9,.97))}
.wh-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.wh-title-wrap h2{margin:3px 0 0;display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:1.12rem;color:#ffeaaf}
.wh-mode-pill{font-size:.7rem;padding:2px 8px;border-radius:99px;border:1px solid #d4a64a;background:rgba(212,166,74,.16);color:#ffe49c;font-weight:700}
.wh-mode-pill.friends_private{border-color:#60a5fa;background:rgba(96,165,250,.15);color:#bfdbfe}
.wh-mode-pill.solo_bot{border-color:#4ade80;background:rgba(74,222,128,.15);color:#bbf7d0}
.wh-skill-badge{display:grid;gap:2px;padding:7px 12px;border-radius:10px;border:1px solid color-mix(in srgb,var(--bc) 55%,#524430);background:rgba(16,13,9,.82);text-align:right;font-size:.76rem;color:#f4e3be}
.wh-skill-badge b{color:var(--bc)}
.wh-skill-badge small{color:#bca988;font-size:.69rem}

.wh-actions-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.wh-btn-match{color:#1b1104;font-weight:800;border-color:#fde047;background:linear-gradient(135deg,#fde047,#e59d1c)}
.wh-code-join{display:inline-flex;gap:6px;margin-left:auto}
.wh-code-join input{width:170px;padding:7px 10px;border-radius:8px;border:1px solid #6b5637;background:#14100b;color:#ffefc2;font-size:.78rem;text-transform:uppercase}

.wh-active-bar{padding:10px 12px;border-radius:10px;border:1px solid #59462b;background:#17120c;display:grid;gap:8px}
.wh-active-bar.unified{border-color:#facc15;background:linear-gradient(135deg,rgba(82,58,12,.6),rgba(24,18,10,.92))}
.wh-active-bar.fallen{border-color:#ef4444;background:linear-gradient(135deg,rgba(78,22,20,.55),rgba(22,13,12,.92))}
.wh-status-msg{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:.8rem;color:#f5e4be}
.wh-lord-strip{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px}
.wh-lord-info{display:flex;flex-wrap:wrap;gap:12px;font-size:.79rem;color:#ecd9b3}
.wh-lord-info b{color:#ffe699}
.wh-shield-pill{padding:2px 8px;border-radius:99px;background:rgba(56,189,248,.18);border:1px solid #38bdf8;color:#bae6fd;font-weight:700;font-size:.72rem}
.wh-lord-tools{display:flex;flex-wrap:wrap;gap:6px}
.danger-mini{border-color:#b94a48 !important;background:#351514 !important;color:#fecaca !important}
.wh-invite-drawer{padding-top:8px;border-top:1px dashed rgba(212,175,98,.28);display:grid;gap:7px;font-size:.75rem;color:#d6c39e}

.wh-maps-strip{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:8px}
.wh-map-card{padding:9px 11px;border-radius:10px;border:1px solid #4a3d2a;background:#15110c;color:#f3e2be;text-align:left;cursor:pointer;display:grid;gap:4px;transition:border-color .16s,transform .16s}
.wh-map-card:hover{border-color:#d8ae59;transform:translateY(-1px)}
.wh-map-card.selected{border-color:#fde047;background:linear-gradient(155deg,#2e2210,#17120c);box-shadow:0 0 14px rgba(250,204,21,.22)}
.wh-map-card.unified{border-color:#c084fc}
.wmc-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.wmc-num{font-size:.74rem;font-weight:900;padding:1px 6px;border-radius:5px;background:#3a2b12;color:#ffe699;border:1px solid #c99b44}
.wmc-season{font-size:.68rem;color:#baa786;font-weight:700}
.wmc-tag{margin-left:auto;font-size:.67rem;font-weight:800}
.wmc-meta{display:flex;justify-content:space-between;gap:6px;font-size:.71rem;color:#d8c6a4}
.wmc-champ{color:#fde047;font-weight:800}
.wmc-mine{font-size:.68rem;color:#86efac;font-weight:700}
.wmc-fallen{font-size:.68rem;color:#fca5a5}

.challenge-wait-backdrop{position:fixed;inset:0;z-index:10010;background:rgba(6,5,4,.78);backdrop-filter:blur(4px);display:grid;place-items:center;padding:16px}
.challenge-wait-modal{width:min(440px,100%);padding:24px 22px;text-align:center;display:grid;justify-items:center;gap:10px;border:2px solid #f59e0b}
.challenge-wait-modal h3{margin:0;color:#ffe7a6}
.challenge-wait-modal p{margin:0;font-size:.82rem;color:#dfd0b2;line-height:1.45}
.cwm-countdown{font-size:2.2rem;font-weight:900;color:#fde047;text-shadow:0 0 18px rgba(250,204,21,.45)}

@media(max-width:1050px){.lobby-top-grid,.trait-grid,.participants-grid{grid-template-columns:1fr}.slot-selects,.quick-presets{grid-template-columns:1fr}.wh-code-join{margin-left:0;width:100%}.wh-code-join input{flex:1}}
</style>
