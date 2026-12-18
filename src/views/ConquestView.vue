<script setup>
import { computed, onMounted, ref, watch } from 'vue';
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
const emit = defineEmits(['open-lobby']);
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

const factionCount = ref(2); // 2 đến 6 vùng giao chiến trên bản đồ thành trì thật!
const selectedCodes = ref(['TU_LE', 'KINH_CHAU', 'DUONG_CHAU', 'KY_CHAU', 'ICH_CHAU', 'LUONG_CHAU']);
const slotTeams = ref(['FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA']);
const activeSlot = ref(0);
const controlMode = ref('PVE_1P'); // PVP_2P | PVE_1P | AI_VS_AI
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
  return getAllowedRegionsForSlot(mp.season, selectedCodes.value.slice(0, factionCount.value), slotIdx, regionsByCode.value, regionRecords.value);
}

watch(factionCount, (nextCnt) => {
  const n = Number(nextCnt) || 2;
  if (!Object.keys(regionsByCode.value).length) return;
  const cur = selectedCodes.value.slice(0, n);
  const check = validateClientMatchup(mp.season, cur, regionsByCode.value, regionRecords.value);
  if (!check.ok || cur.length < n) {
    const auto = pickAutoSurroundingOpponents(selectedCodes.value[0] || 'TU_LE', n);
    selectedCodes.value = auto.codes;
    if (n >= 3) applyAutoBalancedTeams(n >= 5 ? 3 : 2);
    else slotTeams.value = ['FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA'];
  }
});

async function handleAdvanceSeason() {
  const nextNum = (mp.season?.seasonNumber || 1) + 1;
  if (!window.confirm(`Chốt sổ Mùa ${mp.season?.seasonNumber || 1} vào Bảng Vàng và mở Mùa ${nextNum} cho toàn bộ 22 vùng?`)) return;
  try {
    await mp.advanceSeason();
    notice.value = `🏆 Đã khởi tranh MÙA ${nextNum}! Toàn bộ bản đồ 22 vùng đã đặt lại mới.`;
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
  mp.reportSeasonBattle({
    gameType: 'CONQUEST',
    mode: 'LOCAL',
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
    })),
  }).then(() => mp.fetchSeason()).catch(() => {});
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
      ? (idx === 0 ? 'Người chơi P1' : idx === 1 ? 'Người chơi P2' : `AI · ${evaluateAiExperience(rec?.aiExp || 0).rank}`)
      : controlMode.value === 'PVE_1P'
        ? (idx === 0 ? 'Người chơi P1' : `AI · ${evaluateAiExperience(rec?.aiExp || 0).rank}`)
        : `AI · ${evaluateAiExperience(rec?.aiExp || 0).rank}`,
  };
}));

const battleConfig = computed(() => {
  if (props.resumeSession && bootstrap.value) {
    const rs = props.resumeSession;
    if (rs.factionCount) factionCount.value = Math.min(6, Math.max(2, Number(rs.factionCount)));
    if (Array.isArray(rs.selectedCodes) && rs.selectedCodes.length >= 2) {
      selectedCodes.value = [...rs.selectedCodes, ...selectedCodes.value].slice(0, 6);
    }
    if (Array.isArray(rs.slotTeams) && rs.slotTeams.length >= 2) {
      slotTeams.value = [...rs.slotTeams, ...slotTeams.value].slice(0, 6);
    }
    controlMode.value = rs.controlMode || 'PVE_1P';
    resumeSnapshot.value = rs.snapshot || null;
    matchHistoryRecorded = false;
    battleKey.value += 1;
    stage.value = 'BATTLE';
  } else if (props.campaignStage && bootstrap.value) {
    const cs = props.campaignStage;
    const bot = cs.botConfig || {};
    const playerCode = CAMPAIGN_START_TERRITORY;
    const enemyCode = cs.territoryId === playerCode ? 'LAM_AP' : cs.territoryId;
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
      regions: bootstrap.value.regions,
      factions: [
        {
          id: 'F1',
          teamId: 'FFA',
          regionCode: playerCode,
          empireCode: playerCode,
          extraRegionShares: [],
          regionName: 'Quân Nam Man',
          baseName: 'Quân Nam Man',
          name: `${auth.user?.displayName || 'Thái Thú'} (P1)`,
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
  const factions = selectedParticipants.value.map((p, idx) => {
    const emp = resolveSeasonEmpire(p.regionCode);
    const labelBase = emp.empireCode !== p.regionCode ? `${emp.empireName} (${p.short})` : p.regionName;
    return {
      id: p.id,
      teamId: slotTeams.value[idx] || 'FFA',
      regionCode: p.regionCode,
      empireCode: emp.empireCode,
      extraRegionShares: emp.extraRegionShares,
      regionName: labelBase,
      baseName: labelBase,
      name: controlMode.value === 'PVP_2P'
        ? (idx === 0 ? `${labelBase} (P1)` : idx === 1 ? `${labelBase} (P2)` : `${labelBase} (AI)`)
        : controlMode.value === 'PVE_1P'
          ? (idx === 0 ? `${labelBase} (P1)` : `${labelBase} (AI)`)
          : `${labelBase} (AI)`,
      color: p.color,
      isAi: p.isAi,
      militaryScore: Number(p.record?.militaryScore || 0),
      carryoverReserve: Number(p.record?.carryoverReserve || 0),
      aiExp: Number(p.record?.aiExp || 0),
      generals: deepClone(p.record?.generals || []),
    };
  });
  return {
    controlMode: controlMode.value,
    observerMode: controlMode.value === 'AI_VS_AI',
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
          regionRecords.value = fresh;
          matchHistory.value = saved.history || [];
          loading.value = false;
          return;
        }
      } catch { /* ignore */ }
    }
    regionRecords.value = fresh;
    matchHistory.value = [];
    saveState();
    if (forceReset) notice.value = 'Đã đặt lại bản đồ 22 vùng, điểm quân đội, buff lịch sử và võ tướng về xuất phát điểm cân bằng!';
  } catch (err) {
    error.value = err?.response?.data?.message || 'Không thể tải dữ liệu vùng & thành trì từ máy chủ.';
  } finally {
    loading.value = false;
  }
}

function resetAll() {
  if (!window.confirm('Đặt lại toàn bộ 22 vùng đất, điểm quân đội, buff lịch sử và lịch sử giao chiến?')) return;
  stage.value = 'LOBBY';
  loadBootstrap(true);
}

function setSlotRegion(slotIdx, code) {
  if (slotIdx === 0) {
    // Khi chọn vùng xuất quân (Phe 1) -> TỰ ĐỘNG sắp đặt sẵn các vùng giáp ranh liền kề hợp lý!
    const n = Number(factionCount.value) || 2;
    const auto = pickAutoSurroundingOpponents(code, n);
    selectedCodes.value = auto.codes;
    if (n >= 3) applyAutoBalancedTeams(n >= 5 ? 3 : 2);
    notice.value = auto.suggestedNames.length
      ? `🎯 Đã chọn ${regionsByCode.value[code]?.name || code} — tự sắp đặt mặt trận giáp ranh: ${auto.suggestedNames.join(', ')}!`
      : '';
    return true;
  }
  const allowed = allowedRegionsForSlot(slotIdx);
  if (!allowed.has(code)) {
    notice.value = `⛔ Không thể chọn ${regionsByCode.value[code]?.name || code}: vùng này KHÔNG giáp ranh với mặt trận hiện tại (hoặc cùng chủ đế chế)! Hãy chọn các vùng giáp biên 🎯.`;
    return false;
  }
  const next = [...selectedCodes.value];
  const existingIdx = next.slice(0, factionCount.value).indexOf(code);
  if (existingIdx >= 0 && existingIdx !== slotIdx) {
    const old = next[slotIdx];
    next[slotIdx] = code;
    next[existingIdx] = old;
  } else {
    next[slotIdx] = code;
  }
  const check = validateClientMatchup(mp.season, next.slice(0, factionCount.value), regionsByCode.value, regionRecords.value);
  if (!check.ok) {
    notice.value = check.reason;
    return false;
  }
  selectedCodes.value = next;
  notice.value = '';
  return true;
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
  const summary = res.teamTotals.map((t, i) => `Đội ${i + 1} (${t.pct}%): ${t.names.join(' + ')}`).join(' ⚔ ');
  notice.value = `⚖️ Đã chia ${teamCount} Team cân bằng (độ cân ${res.balanceScore}%): ${summary}`;
}

function clearTeamsToFfa() {
  slotTeams.value = ['FFA', 'FFA', 'FFA', 'FFA', 'FFA', 'FFA'];
  notice.value = '⚔️ Đã chuyển về chế độ Tự Do (mỗi vùng độc lập).';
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
  notice.value = `${coalition.buttonLabel} — Đã tự ghép liên minh chống Bá Chủ cực cân kèo!`;
}

function quickSelectFrontierTarget(tg) {
  if (tg?.fairness && ['BOSS_1V3', 'STRONG_1V2'].includes(tg.fairness.tier) && tg.fairness.helpers?.length) {
    const selfCode = activeRegionCodes.value[0];
    const codes = [selfCode, tg.regionCode, ...tg.fairness.helpers.map((h) => h.regionCode)];
    const teams = codes.map((c) => (c === tg.regionCode ? 'TEAM_1' : 'TEAM_2'));
    applyCoalitionSuggestion({
      buttonLabel: `${tg.fairness.shortBadge} chống ${tg.defenderEmpireName}`,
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
    notice.value = 'Chưa tìm thấy kèo giáp ranh phù hợp.';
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
  notice.value = `🎲 Random Trận Công Bằng (${rolled.balanceScore}% · 100% Giáp Ranh): ${names}!`;
}

function startBattle() {
  const unique = new Set(activeRegionCodes.value);
  if (unique.size < factionCount.value) {
    notice.value = 'Hãy chọn các vùng khác nhau cho mỗi thế lực tham chiến!';
    return;
  }
  const matchupCheck = validateClientMatchup(mp.season, activeRegionCodes.value, regionsByCode.value, regionRecords.value);
  if (!matchupCheck.ok) {
    notice.value = matchupCheck.reason;
    return;
  }
  for (const code of activeRegionCodes.value) {
    const rec = regionRecords.value[code];
    if (rec) rec.generals = recoverGeneralsAfterBattle(rec.generals);
  }
  localSeasonRecorded = false;
  matchHistoryRecorded = false;
  resumeSnapshot.value = null;
  stage.value = 'BATTLE';
}

function ransomGeneral(code, role) {
  const rec = regionRecords.value[code];
  if (!rec) return;
  const idx = rec.generals.findIndex((g) => g.role === role && g.status === 'BAT_SONG');
  if (idx < 0) return;
  if (Number(rec.carryoverReserve || 0) < CONQUEST_CONSTANTS.RANSOM_COST) {
    notice.value = `Cần ${CONQUEST_CONSTANTS.RANSOM_COST} lính trong Kho Tích Dư của ${rec.name} để chuộc tướng!`;
    return;
  }
  rec.carryoverReserve -= CONQUEST_CONSTANTS.RANSOM_COST;
  rec.generals[idx] = { ...rec.generals[idx], status: 'SAN_SANG', lives: Math.max(1, rec.generals[idx].lives || 1) };
  notice.value = `Đã xuất ${CONQUEST_CONSTANTS.RANSOM_COST} lính dự bị chuộc ${rec.generals[idx].name} về ${rec.name}!`;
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
    if (troopsKilled > Number(prev.maxTroopsKilled || 0)) newRecords.push('Diệt nhiều lính nhất 1 trận');
    if (citiesCaptured > Number(prev.maxCitiesCaptured || 0)) newRecords.push('Hạ nhiều thành nhất 1 trận');
    if (siegeKilled > 0 && siegeKilled > Number(prev.maxSiegeKilled || 0)) newRecords.push('Diệt nhiều công thành nhất 1 trận');
  } else if (troopsKilled > 0 || citiesCaptured > 0) {
    newRecords.push('Kỷ lục đầu tiên');
  }

  const teamSize = Math.max(1, Math.min(6, Number(matched?.targetPlayers || result.factions.length || 2)));
  const localPerf = evaluateMatchPerformance({
    result: finalResultStr,
    durationSec,
    troopsKilled,
    troopsLost,
    siegeKilled,
    citiesCaptured,
  });
  const localRankUpd = applyRankMatchDelta(currentUserRank.value || {}, {
    result: finalResultStr,
    performanceScore: localPerf.score,
    performanceGrade: localPerf.grade,
    teamSize,
  });

  matchSummaryStats.value = {
    troopsKilled,
    siegeKilled,
    citiesCaptured,
    troopsLost,
    foodSent,
    durationSec,
    newRecords,
    performance: localPerf,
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
      stars_delta: isMe ? localRankUpd.starsDelta : (pResult === 'win' ? 1 : 0),
    };
  });

  const isRanked = Boolean(matched || String(props.activeRoom?.code || '').startsWith('RK'));
  const mode = props.campaignStage ? 'campaign' : (props.activeRoom || matched ? 'multiplayer' : 'campaign');
  const roomId = props.activeRoom?.id || matched?.roomId || null;
  const matchKey = matched?.matchKey || (roomId ? `mm-${roomId}` : `local-${battleKey.value}-${Date.now()}`);

  const matchSummary = {
    duration_sec: durationSec,
    main_weather: result.weather?.name || 'Quang đãng',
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
      if (data?.rankUpdate) {
        matchSummaryStats.value.rankUpdate = data.rankUpdate;
        currentUserRank.value = {
          rankTier: data.rankUpdate.rankTier,
          rankStars: data.rankUpdate.rankStars,
          rankPoints: data.rankUpdate.rankPoints,
          peakRank: data.rankUpdate.peakRank,
        };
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
      for (const u of unlocked) newlyUnlocked.push(`${rec.name} mở khóa ${u.icon} ${u.name} (${u.desc})`);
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
    duration: `${Math.floor(result.elapsed / 60)}p${result.elapsed % 60}s`,
    scores: result.factions.map((f) => `${f.regionName} +${f.militaryScoreGain}đ`).join(' · '),
    unlocked: newlyUnlocked,
  });
  saveState();

  // Ghi nhận tổng kết trận ngay (hoặc bỏ qua nếu đã lưu từ sự kiện @match-recorded)
  recordMatchHistoryOnce(result);

  if (props.campaignStage) {
    const cs = props.campaignStage;
    const playerF = result.factions?.find((f) => f.id === 'F1');
    const playerWon = Boolean(playerF?.won);
    if (playerWon) {
      const elapsed = Number(result.elapsed || 0);
      const stars = elapsed <= 420 ? 3 : elapsed <= 720 ? 2 : 1;
      const reward = campaign.recordStageVictory(cs.id, stars);
      api.post('/player/campaign/stage-clear', { stageId: cs.id, stars }).catch(() => {});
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
  const isRanked = Boolean(matched || String(room?.code || '').startsWith('RK'));
  const cs = props.campaignStage || props.resumeSession?.campaignStage || null;
  const mode = cs ? 'campaign' : (room ? 'multiplayer' : 'campaign');
  const title = cs
    ? `Chiến dịch Ch.${cs.chapter} · ${cs.name}`
    : room
      ? (isRanked ? `Đấu Rank · ${room.name}` : `Phòng PK · ${room.name}`)
      : `Chiến dịch tự do (${activeRegionCodes.value.slice(0, 2).map((c) => regionsByCode.value[c]?.short || c).join(' vs ')})`;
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
      title: `Chiến Thế Lực (${fighters}): ${lastResult.value.winnerName} đại thắng`,
      content: `${lastResult.value.winnerName} công phá toàn bộ ${lastResult.value.totalCities} thành trì trong chiến dịch ${fighters} sau ${Math.floor(lastResult.value.elapsed / 60)}p${lastResult.value.elapsed % 60}s.`,
      metadata: { mode: 'CONQUEST_CITIES', winner: lastResult.value.winnerName, fighters, elapsed: lastResult.value.elapsed },
    });
    notice.value = 'Đã khắc chiến tích Chiến Thế Lực vào Sử Ký Thế Giới!';
  } catch {
    notice.value = 'Không thể ghi sử ký lúc này (điểm quân đội & bản đồ vùng chiếm đã lưu tự động).';
  }
}

onMounted(async () => {
  await loadBootstrap(false);
  mp.connect();
  mp.fetchSeason().catch(() => {});
  api.get('/matches/leaderboard?limit=1').then(({ data }) => {
    prevPersonalRecords.value = data?.mySummary || null;
  }).catch(() => {});
  api.get('/rank/me').then(({ data }) => {
    if (data?.rank) currentUserRank.value = data.rank;
  }).catch(() => {});
  if (props.resumeSession && bootstrap.value) {
    const rs = props.resumeSession;
    if (rs.factionCount) factionCount.value = Math.min(6, Math.max(2, Number(rs.factionCount)));
    if (Array.isArray(rs.selectedCodes) && rs.selectedCodes.length >= 2) {
      selectedCodes.value = [...rs.selectedCodes, ...selectedCodes.value].slice(0, 6);
    }
    if (Array.isArray(rs.slotTeams) && rs.slotTeams.length >= 2) {
      slotTeams.value = [...rs.slotTeams, ...slotTeams.value].slice(0, 6);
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
    const matched = mp.lastMatched?.roomId === props.activeRoom.id ? mp.lastMatched : null;
    const totalCount = Math.min(6, Math.max(2, Number(matched?.targetPlayers || props.activeRoom.players?.length || props.activeRoom.maxPlayers || 2)));
    factionCount.value = totalCount;
    const codes = (matched?.participants || props.activeRoom.players || [])
      .map((p) => p.regionCode)
      .filter(Boolean);
    const defaults = ['TU_LE', 'KINH_CHAU', 'DUONG_CHAU', 'KY_CHAU', 'ICH_CHAU', 'LUONG_CHAU'];
    for (let i = 0; i < 6; i += 1) {
      if (!codes[i]) codes[i] = defaults.find((d) => !codes.includes(d)) || defaults[i];
    }
    selectedCodes.value = codes.slice(0, 6);
    if (props.activeRoom.status === 'PLAYING') {
      controlMode.value = 'PVE_1P';
      matchHistoryRecorded = false;
      battleKey.value += 1;
      stage.value = 'BATTLE';
    }
  }
});
</script>

<template>
  <LoadingState v-if="loading" />
  <section v-else-if="error" class="panel err-box">
    <Swords :size="38" />
    <h2>Không thể mở Chiến Thế Lực</h2>
    <p>{{ error }}</p>
    <button class="button button-primary" @click="loadBootstrap(false)">Thử lại</button>
  </section>

  <div v-else class="conquest-page">
    <header class="cq-hero panel">
      <div>
        <span class="eyebrow">Đại Sa Bàn 3200×1800 · 6 Sinh Cảnh Tam Quốc · Tự Mở Đường &amp; Lập Doanh Trại Tạm (Dùng chung 2 chế độ!)</span>
        <h1>Chiến Thế Lực · Công Thành Đoạt Địa</h1>
        <p>Chọn <b>2–4 vùng đất</b> giao chiến: mỗi vùng mang <b>địa hình sinh cảnh &amp; thời tiết thật</b> (Trung Nguyên, Giang Nam, Ba Thục, Thảo Nguyên, Bắc Cương Tuyết Lĩnh, Nam Man Rừng Rậm). Cử công binh <b>🛤️ Mở Đường Mới (C / Num1)</b>, <b>🏕️ Lập Doanh Trại Dã Chiến Tạm 95s (V / Num3)</b>, dẹp <b>🏴 Trại Sơn Tặc</b> săn <b>🚧 Cự Mã Chặn Đường</b> và tích <b>♾️ Quân Vô Hạn</b>!</p>
      </div>
      <div class="hero-btns">
        <button type="button" class="button button-primary" @click="emit('open-lobby')">🌐 Sảnh Phòng Đấu Online (2–6 Vùng)</button>
        <button class="button button-secondary" @click="showControlSetup = true"><Sliders :size="16" /> Cài đặt Phím &amp; Chuột</button>
        <button class="button button-secondary" @click="showGuide = true"><BookOpen :size="16" /> Luật &amp; Phím bấm</button>
        <button class="button button-secondary" @click="resetAll"><RotateCcw :size="16" /> Reset chiến dịch</button>
      </div>
    </header>

    <div v-if="notice" class="alert alert-success">{{ notice }}</div>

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
          <div><span class="eyebrow">Cẩm Nang Chiến Thuật</span><h2>Công Thành · Chặn Đánh Dọc Đường · Điểm Quân Đội &amp; Buff Lịch Sử</h2></div>
          <button class="icon-close" @click="showGuide = false"><X :size="20" /></button>
        </header>
        <div class="guide-body">
          <article>
            <h3>🏛️ 1. Các Cấp Thành Trì &amp; Địa Điểm Dọc Đường (Quân Tối Đa = Vô Hạn ♾️)</h3>
            <div class="trait-grid">
              <span v-for="(t, k) in CITY_TIER_RULES" :key="k"><b>{{ t.icon }} {{ t.name }}:</b> {{ t.summary }}</span>
            </div>
          </article>
          <article>
            <h3>🚧 2. Vật Phẩm Chiến Thuật (Nhặt khi dẹp 🏴 Trại Sơn Tặc hoặc Rương Buff — Bấm T / Num8!)</h3>
            <div class="trait-grid">
              <span v-for="(it, k) in CONQUEST_TACTICAL_ITEMS" :key="k"><b>{{ it.icon }} {{ it.name }}:</b> {{ it.desc }}</span>
            </div>
          </article>
          <article>
            <h3>⚔️ 2. Chiến Thuật Quan Đạo &amp; Chặn Đánh Dọc Đường</h3>
            <ul>
              <li><b>Toàn lực hai bên ngay từ giây đầu:</b> Mỗi vùng tham chiến sở hữu đầy đủ các thành của vùng mình; bạn phải chủ động dồn quân, dương đông kích tây hoặc đánh úp Đô Thành địch.</li>
              <li><b>Chặn đánh dọc đường:</b> Bản đồ rộng (di chuyển 5–11s giữa 2 thành). Khi thành A đánh thành B mà thành B xuất quân ngược về A, hai đạo quân đụng độ giữa đường — phe đông &amp; công cao hơn thắng rồi tiếp tục tiến công!</li>
              <li><b>Nhiều thành đi chung 1 tuyến:</b> Bạn có thể điều quân nối đuôi từ nhiều thành hậu phương lên cùng 1 trục quan đạo, hoặc bấm <b>G / Num6</b> để phát lệnh <b>Tổng Lực</b> từ mọi thành kề.</li>
              <li><b>Săn Buff chiến trường:</b> {{ CONQUEST_HUNT_BUFFS.map((b) => `${b.icon} ${b.name} (${b.desc})`).join(' · ') }}</li>
            </ul>
          </article>
          <article>
            <h3>🏅 3. Điểm Quân Đội &amp; Buff Lịch Sử Vùng (Hiện trực tiếp trong trận!)</h3>
            <div class="trait-grid">
              <span v-for="m in REGION_LEGACY_MILESTONES" :key="m.code"><b>{{ m.icon }} {{ m.name }} (≥ {{ m.minScore }}đ):</b> {{ m.desc }}</span>
            </div>
          </article>
          <article>
            <h3>🎖️ 4. 6 Vị Trí Tướng Trấn Thủ Thành (Bấm R / Num5 / Chuột phải)</h3>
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
              <span class="eyebrow">Bản đồ thế cục 22 vùng · Bấm vào vùng để chọn cho Ô {{ activeSlot + 1 }}</span>
              <h2><MapIcon :size="18" /> Bản Đồ Vùng Chiếm Được &amp; Điểm Quân Đội</h2>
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
              <i /><b>{{ o.name }}</b>: {{ o.count }} vùng <small v-if="o.score > 0">(★{{ o.score }})</small>
            </span>
          </div>
        </article>

        <!-- THIẾT LẬP MẶT TRẬN -->
        <article class="panel config-card">
          <header>
            <div><span class="eyebrow">Mở mặt trận toàn màn hình 100%</span><h2>Chọn Các Vùng Giao Chiến</h2></div>
            <Gamepad2 :size="20" />
          </header>

          <div class="quick-presets">
            <button class="fair-rand-btn" @click="drawRandomBorderMatchup(false)"><Dices :size="14" /> 🎲 Random Trận Công Bằng ({{ factionCount }}P)</button>
            <button @click="drawRandomBorderMatchup(true)"><Dices :size="14" /> 🎯 Random quanh {{ regionsByCode[selectedCodes[0]]?.short || 'Phe 1' }}</button>
            <button @click="applyPreset(2, ['TU_LE', 'KINH_CHAU'])">⚔️ Tư Lệ vs Kinh Châu</button>
            <button @click="applyPreset(4, ['TU_LE', 'KY_CHAU', 'KINH_CHAU', 'DU_CHAU'])">🔥 Trung Nguyên 4 Vùng</button>
          </div>

          <div v-if="empireFrontierSuggestion.targets.length" class="frontier-suggest-box">
            <small>
              🎯 <b>Gợi ý vùng biên giới Đế chế {{ empireFrontierSuggestion.empireName }} có thể tiến đánh</b>
              (tự phân tích <b>⚖️ Trận Công Bằng</b> hoặc <b>🔥 Khuyên đánh 1 cân 2 / 1 cân 3</b> nếu địch quá mạnh!):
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
                ⚔️ {{ tg.regionName }}
                <small v-if="tg.defenderEmpireCode !== tg.regionCode">({{ tg.defenderEmpireName }})</small>
                <small v-else-if="tg.isSplit">(🌗 Đang chia)</small>
                <em
                  v-if="tg.fairness"
                  class="fair-chip-tag"
                  :style="{ borderColor: tg.fairness.color, color: tg.fairness.color }"
                >{{ tg.fairness.shortBadge }}</em>
              </button>
            </div>
          </div>

          <div class="selector-group">
            <label>Số thế lực giao chiến (2–6 vùng):</label>
            <div class="btn-row">
              <button v-for="n in [2, 3, 4, 5, 6]" :key="n" :class="{ active: factionCount === n }" @click="factionCount = n">
                <b>{{ n }} Vùng</b>
                <small>{{ n === 2 ? 'Đôi Công' : n === 3 ? 'Tam Phân' : n === 4 ? 'Tứ Hùng' : n === 5 ? 'Ngũ Bá' : 'Lục Quốc' }}</small>
              </button>
            </div>
          </div>

          <div class="selector-group">
            <label>Chọn từng vùng tham chiến (hoặc bấm trực tiếp trên bản đồ bên trái):</label>
            <div class="slot-selects">
              <div v-for="i in factionCount" :key="i" class="slot-select-item" :style="{ '--fc': FACTION_PALETTE[(i - 1) % FACTION_PALETTE.length] }">
                <span>
                  Phe {{ i }}
                  <em v-if="slotTeams[i - 1] && slotTeams[i - 1] !== 'FFA'" class="team-mini-tag">
                    {{ slotTeams[i - 1] === 'TEAM_1' ? '🔴 Đội 1' : slotTeams[i - 1] === 'TEAM_2' ? '🔵 Đội 2' : '🟢 Đội 3' }}
                  </em>
                </span>
                <select :value="selectedCodes[i - 1]" @change="setSlotRegion(i - 1, $event.target.value)">
                  <option
                    v-for="r in regionsList"
                    :key="r.code"
                    :value="r.code"
                    :disabled="i > 1 && selectedCodes[i - 1] !== r.code && !allowedRegionsForSlot(i - 1).has(r.code)"
                  >
                    {{ (i > 1 && allowedRegionsForSlot(i - 1).has(r.code)) ? '⚔️ ' : (i > 1 && selectedCodes[i - 1] !== r.code ? '⛔ ' : '') }}{{ r.name }} ({{ (r.cities || []).length }} thành · ★{{ regionRecords[r.code]?.militaryScore || 0 }}){{ (i > 1 && selectedCodes[i - 1] !== r.code && !allowedRegionsForSlot(i - 1).has(r.code)) ? ' [Không giáp]' : '' }}
                  </option>
                </select>
              </div>
            </div>
            <div v-if="factionCount >= 3" class="balance-team-bar">
              <button type="button" class="bal-btn gold" @click="applyAutoBalancedTeams(2)">⚖️ Chia 2 Team Cân Bằng</button>
              <button v-if="factionCount >= 5" type="button" class="bal-btn gold" @click="applyAutoBalancedTeams(3)">⚖️ Chia 3 Team Cân Bằng</button>
              <button type="button" class="bal-btn" @click="clearTeamsToFfa">⚔️ Đánh Tự Do</button>
              <span v-if="teamBalancePreview" class="bal-summary">
                <b v-for="t in teamBalancePreview" :key="t.teamId">
                  {{ t.teamId === 'TEAM_1' ? '🔴Đ1' : t.teamId === 'TEAM_2' ? '🔵Đ2' : '🟢Đ3' }} ({{ t.pct }}%)
                </b>
              </span>
            </div>
          </div>

          <div class="selector-group">
            <label>Chế độ đấu:</label>
            <div class="btn-row">
              <button :class="{ active: controlMode === 'PVP_2P' }" @click="controlMode = 'PVP_2P'">
                <Users :size="15" /><b>2P + {{ Math.max(0, factionCount - 2) }} AI</b>
                <small>2 người tùy chọn Phím/Chuột</small>
              </button>
              <button :class="{ active: controlMode === 'PVE_1P' }" @click="controlMode = 'PVE_1P'">
                <Swords :size="15" /><b>1P vs {{ factionCount - 1 }} AI</b>
                <small>Chọn Chuột hoặc Phím Trái/Phải</small>
              </button>
              <button :class="{ active: controlMode === 'AI_VS_AI' }" @click="controlMode = 'AI_VS_AI'">
                <Bot :size="15" /><b>👁️ Quan Sát ({{ factionCount }} AI)</b>
                <small>Không chơi · Thấy 100% không ẩn</small>
              </button>
            </div>
          </div>

          <!-- CHỌN 3 KIỂU ĐIỀU KHIỂN (BÀN TRÁI / BÀN PHẢI / CHUỘT) & TÙY CHỈNH NÚT RIÊNG -->
          <div v-if="controlMode !== 'AI_VS_AI'" class="selector-group ctrl-quick-box">
            <div class="ctrl-quick-head">
              <label>Kiểu điều khiển (3 bộ chuẩn + tự gán từng nút):</label>
              <button class="tiny-cfg-btn" @click="showControlSetup = true"><Sliders :size="12" /> Tùy chỉnh từng nút</button>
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
                <span v-if="controlProfiles.F1?.preset === 'CUSTOM'" class="custom-tag">⚙️ Tùy chỉnh</span>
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
                <span v-if="controlProfiles.F2?.preset === 'CUSTOM'" class="custom-tag">⚙️ Tùy chỉnh</span>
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
            <Swords :size="19" /> KHAI CHIẾN TOÀN MÀN HÌNH ({{ selectedParticipants.map((p) => p.short).join(' ⚔ ') }})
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
              <select v-model="slotTeams[p.slotIdx]" class="team-select" title="Chọn Tổ đội / Đồng minh (cùng Đội sẽ viện binh cho nhau & thắng chung!)">
                <option value="FFA">⚔️ Tự Do</option>
                <option value="TEAM_1">🔴 Đội 1</option>
                <option value="TEAM_2">🔵 Đội 2</option>
                <option value="TEAM_3">🟢 Đội 3</option>
              </select>
            </span>
            <small>Thắng {{ p.record?.wins || 0 }} · Điểm QĐ: <b class="gold-num">★{{ p.legacy.score }}</b> · Dự bị: <b>+{{ p.record?.carryoverReserve || 0 }}</b></small>
          </header>

          <!-- BUFF LỊCH SỬ ĐANG HIỆU LỰC -->
          <div class="legacy-row">
            <span class="legacy-lbl"><Award :size="13" /> Buff lịch sử vùng:</span>
            <template v-if="p.legacy.active.length">
              <span v-for="m in p.legacy.active" :key="m.code" class="legacy-pill" :title="m.desc">{{ m.icon }} {{ m.name }} ({{ m.desc }})</span>
            </template>
            <span v-else class="legacy-none">Chưa mở khóa (đạt {{ REGION_LEGACY_MILESTONES[0].minScore }}đ để mở {{ REGION_LEGACY_MILESTONES[0].icon }} {{ REGION_LEGACY_MILESTONES[0].name }})</span>
            <small v-if="p.nextMilestone" class="next-ms">Mốc kế: {{ p.nextMilestone.icon }} {{ p.nextMilestone.minScore }}đ</small>
          </div>

          <!-- DANH SÁCH THÀNH TRÌ THẬT SẼ RA TRẬN -->
          <div class="cities-preview">
            <span v-for="c in p.citiesPreview" :key="c.code || c.id" class="city-tag" :data-tier="c.tierInfo.tier">
              {{ c.tierInfo.icon }} {{ c.ten }} <small>{{ c.tierInfo.defaultTroops }} quân · +{{ c.tierInfo.regenPerSec }}/s</small>
            </span>
          </div>

          <!-- 6 VÕ TƯỚNG -->
          <div class="mini-gens">
            <span v-for="g in p.record?.generals || []" :key="g.role" :data-status="g.status.toLowerCase()" :title="`${g.name}: ${GENERAL_GARRISON_BUFFS[g.role]?.summary}`">
              {{ bootstrap.generalsCatalog[g.role]?.badge }} {{ g.title }}
              <em class="h-row"><Heart v-for="n in 2" :key="n" :size="9" :class="{ lost: n > g.lives }" /></em>
              <button v-if="g.status === 'BAT_SONG'" class="ransom-mini" @click="ransomGeneral(p.regionCode, g.role)">Chuộc 5</button>
            </span>
          </div>
        </article>
      </section>

      <!-- LỊCH SỬ GIAO CHIẾN -->
      <section class="panel history-panel">
        <header>
          <h3><History :size="17" /> Lịch Sử Giao Chiến &amp; Tích Lũy Điểm Quân Đội</h3>
          <small>{{ matchHistory.length }} trận đã ghi nhận</small>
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
        <p v-else class="empty-hist">Chưa có trận giao chiến nào. Hãy chọn vùng (ví dụ Tư Lệ vs Kinh Châu) và bấm Khai chiến để bắt đầu ghi điểm quân đội &amp; mở khóa Buff Lịch Sử cho vùng!</p>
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
        <span class="eyebrow">Chiến Dịch Hoàn Tất · {{ lastResult.totalCities }} Thành Trì · Thời gian {{ Math.floor(lastResult.elapsed / 60) }}p{{ lastResult.elapsed % 60 }}s</span>
        <h2>{{ lastResult.winnerName }} Đại Thắng!</h2>

        <div v-if="campaignOutcome" class="campaign-outcome-box" :class="campaignOutcome.won ? 'win' : 'lose'">
          <template v-if="campaignOutcome.won">
            <h3>🏆 Chinh Phục Thành Công: {{ campaignOutcome.stage.name }} ({{ '★'.repeat(campaignOutcome.stars) }}{{ '☆'.repeat(3 - campaignOutcome.stars) }})</h3>
            <p>
              Phần thưởng: <b>+{{ campaignOutcome.earnedGold.toLocaleString('vi-VN') }} vàng</b>
              <span v-if="!campaignOutcome.isFirstClear"> (thưởng đánh lại ải)</span>
              · Hiện có: <b>{{ campaignOutcome.totalGold.toLocaleString('vi-VN') }} vàng</b>.
            </p>
            <p v-if="campaignOutcome.isFirstClear && campaignOutcome.nextStage">
              🔓 Đã mở khóa ải tiếp theo: <b>{{ campaignOutcome.nextStage.name }}</b>!
            </p>
            <p v-else-if="campaignOutcome.isFirstClear && !campaignOutcome.nextStage">
              👑 Chúc mừng! Bạn đã hoàn thành toàn bộ 24 ải và nhất thống thiên hạ!
            </p>
          </template>
          <template v-else>
            <h3>⚔️ Thất Thủ Tại {{ campaignOutcome.stage.name }}</h3>
            <p>
              Quân địch quá mạnh hoặc tốc độ áp sát quá nhanh. Hãy quay lại bản đồ để
              <b>nâng cấp thêm Lính &amp; Võ Tướng</b> trước khi tái chiến!
            </p>
            <p v-if="campaignOutcome.canAffordAny" class="hint-gold">
              💡 Bạn đang có <b>{{ campaignOutcome.totalGold.toLocaleString('vi-VN') }} vàng</b> — đủ để nâng cấp ngay!
            </p>
          </template>
        </div>

        <div v-if="matchSummaryStats" class="match-summary-card">
          <div class="ms-head">
            <span class="eyebrow">Tổng Kết Trận Đấu &amp; Chấm Điểm Hiệu Suất</span>
            <div v-if="matchSummaryStats.newRecords?.length" class="record-badges">
              <span v-for="rec in matchSummaryStats.newRecords" :key="rec" class="record-pill">
                ★ Kỷ lục mới: {{ rec }}!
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
                <b>{{ matchSummaryStats.performance.gradeTitle }}</b>
                <small>{{ matchSummaryStats.performance.score }} điểm hiệu suất</small>
              </div>
            </div>

            <div v-if="matchSummaryStats.rankUpdate" class="rank-delta-box">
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
                          : '0 ★ (Bảo hộ)'
                    }}
                  </span>
                  <span v-if="matchSummaryStats.rankUpdate.promoted" class="promo-tag">🎉 THĂNG BẬC!</span>
                  <span v-if="matchSummaryStats.rankUpdate.bonusStarsFromPoints > 0" class="bonus-star-tag">
                    +{{ matchSummaryStats.rankUpdate.bonusStarsFromPoints }}★ thưởng 1.000đ
                  </span>
                </div>
              </div>

              <div class="elite-bar-wrap">
                <div class="eb-labels">
                  <span>Điểm tinh anh: <b class="gain-txt">+{{ matchSummaryStats.rankUpdate.pointsDelta }}</b></span>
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
            <div><span>Lính đã diệt</span><b>{{ matchSummaryStats.troopsKilled.toLocaleString('vi-VN') }}</b></div>
            <div><span>Công thành diệt</span><b>{{ matchSummaryStats.siegeKilled.toLocaleString('vi-VN') }}</b></div>
            <div><span>Thành hạ được</span><b>{{ matchSummaryStats.citiesCaptured }}</b></div>
            <div><span>Quân tổn thất</span><b class="loss-num">{{ matchSummaryStats.troopsLost.toLocaleString('vi-VN') }}</b></div>
          </div>
        </div>

        <div v-if="lastResult.newlyUnlocked?.length" class="unlocked-banner">
          ✨ MỞ KHÓA BUFF LỊCH SỬ MỚI: {{ lastResult.newlyUnlocked.join(' · ') }}
        </div>

        <div class="res-grid">
          <article v-for="f in lastResult.factions" :key="f.id" :style="{ '--fc': f.color }">
            <h4>{{ f.name }} <small v-if="f.won">👑 Toàn thắng</small><small v-else-if="f.surrendered">🏳️ Đầu hàng bảo toàn</small></h4>
            <p>Hạ <b>{{ f.citiesCaptured }}</b> điểm · Dẹp <b>{{ f.banditsCleared || 0 }}</b> trại sơn tặc · Tiêu diệt <b>{{ f.enemyTroopsDefeated }}</b> địch · Đô Thành: <b>{{ f.bigCitiesHeld }}</b></p>
            <p class="score-gain">⭐ Điểm Quân Đội vùng: <b>{{ f.prevScore }} → {{ f.nextScore }} (+{{ f.militaryScoreGain }}đ)</b></p>
            <small>Quân tích dư trận sau: <b>+{{ f.nextReserve }} lính</b></small>
          </article>
        </div>

        <div class="res-actions">
          <template v-if="campaignOutcome">
            <button v-if="!campaignOutcome.won" class="button button-primary" @click="replayCampaignStage">
              <RotateCcw :size="16" /> Chơi lại ải này
            </button>
            <button
              class="button"
              :class="campaignOutcome.won ? 'button-primary' : 'button-secondary'"
              @click="emit('open-lobby')"
            >
              {{ campaignOutcome.won ? 'Quay lại Bản Đồ Chiến Dịch' : 'Về Bản Đồ & Nâng Cấp' }}
            </button>
            <button v-if="campaignOutcome.won" class="button button-secondary" @click="replayCampaignStage">
              <RotateCcw :size="16" /> Đánh lại ải
            </button>
          </template>
          <template v-else>
            <button class="button button-primary" @click="stage = 'LOBBY'">Về Bản Đồ 22 Vùng &amp; Đánh Trận Kế</button>
            <button class="button button-secondary" @click="recordToChronicle"><ScrollText :size="16" /> Khắc vào Sử Ký Thế Giới</button>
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
.cq-hero{display:flex;justify-content:space-between;align-items:center;gap:18px;padding:20px 22px;border-top:3px solid #63b582;background:radial-gradient(circle at 86% 14%,#2d8c5a2b,transparent 38%),linear-gradient(145deg,#151d17,#100e0b)}
.cq-hero h1{margin:4px 0 8px;color:#f4e2b8;font:800 clamp(22px,2.6vw,32px) "Segoe UI",Inter,system-ui,sans-serif}
.cq-hero p{margin:0;max-width:800px;color:#c2cbbd;line-height:1.52;font-size:.88rem}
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

.svg-map-wrap{border-radius:12px;border:1px solid #524530;background:radial-gradient(circle at 50% 45%,#221c14,#110e0a);padding:8px}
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

@media(max-width:1050px){.lobby-top-grid,.trait-grid,.participants-grid{grid-template-columns:1fr}.slot-selects,.quick-presets{grid-template-columns:1fr}}
</style>
