<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import {
  BookOpen,
  Crown,
  Eye,
  EyeOff,
  Flag,
  History,
  Info,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  Sliders,
  Swords,
  Volume2,
  VolumeX,
  X,
} from '@lucide/vue';
import { applyGeneralDamage, evaluateAiExperience, playArenaSfx } from '../data/arenaEngine.js';
import { isWarAudioUnlocked, startWarBgm, stopWarBgm, subscribeWarAudioState, syncWarBgmState, unlockWarAudio } from '../data/warAudioEngine.js';
import { acquireFocusMode, deepClone } from '../utils/activityManager.js';
import { clearActiveMatchState, saveActiveMatchState } from '../utils/activeMatchStorage.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';
import { useArmyStore } from '../stores/army.store.js';
import { computeCitadelModifiers } from '../data/campaign.data.js';
import ConquestControlModal from './ConquestControlModal.vue';
import DeployModal from './DeployModal.vue';
import LanguageSwitcher from './LanguageSwitcher.vue';
import SupplyModal from './SupplyModal.vue';
import { t } from '../i18n/index.js';
import { localizeRegion } from '../i18n/geo.js';
import { OutpostIcon, UnitIcon } from './icons/index.js';
import {
  CONTROL_ACTIONS,
  CONTROL_PRESETS,
  collectAllBoundKeys,
  createDefaultControlProfiles,
  formatBindingLabel,
  resolveActionForInput,
} from '../data/conquestControls.js';
import {
  ENGINEERING_RULES,
  canBuildAmbushCannon,
  canBuildArcherTower,
  canBuildCustomRoad,
  canBuildTempCamp,
  createAmbientLife,
  drawAmbientLife,
  renderLivingBiomeBackground,
  resolveTheaterBiome,
  updateAmbientLife,
} from '../data/battlefieldBiomes.js';
import {
  AMBUSH_RULES,
  ATLAS_MAP_BOUNDS,
  CITY_TIER_RULES,
  CONQUEST_CONSTANTS,
  CONQUEST_HUNT_BUFFS,
  CONQUEST_NODE_TRAITS,
  CONQUEST_TACTICAL_ITEMS,
  CONQUEST_WEATHER_EVENTS,
  GENERAL_GARRISON_BUFFS,
  GRAIN_LOGISTICS_RULES,
  NAVAL_RULES,
  POPULATION_RULES,
  REGION_LEGACY_MILESTONES,
  SUPPLY_WAGON_RULES,
  areAlliedFactions,
  buildCityTheaterGraph,
  buildCurvedRoadWaypoints,
  buildNavalArchipelagoTheater,
  buildTacticalTerrainFeatures,
  calculateMilitaryScoreGain,
  canDeployAmbushSquad,
  chooseAiConquestMove,
  chooseBanditRaidMove,
  collectSkillEffects,
  computeAdjacentOutpostBonuses,
  computeBattleCalendar,
  computeCitadelTurretDamage,
  computeConvoySpeedMult,
  computeFactionGrainBalance,
  computeNavalConditions,
  computeFactionModifiers,
  computeNodeGrainEconomy,
  computeNodeGrainPerSec,
  computeNodeRegenPerSec,
  computePointTerrainEffect,
  computeRearGuardDistances,
  computeShiftedRiverPoints,
  createUnitMix,
  evaluateGrainStatus,
  evaluateNodeVisibility,
  grainPerSecToPerDay,
  pxToBattleLi,
  secondsToBattleDays,
  evaluateRegionLegacyBuffs,
  findAlliedRoadPath,
  findReachableAlliedNodes,
  findNearestPointOnPolyline,
  getCityPopulationCap,
  getDominantUnitType,
  getRearGuardMinGarrison,
  initNodePopulation,
  isNodeRecruitPaused,
  getTerrainTacticalInfo,
  initGeneralCombatState,
  mergeUnitMix,
  normalizeUnitMix,
  rerouteRoadsAroundObstacles,
  resolveAmbushCannonClash,
  resolveBarricadeImpact,
  resolveConquestArrival,
  resolveMidRoadClash,
  rollNextWeather,
  rollTacticalItemReward,
  samplePolylineAt,
  splitUnitMix,
  sumUnitMix,
  tickCityWallRegen,
  tickGeneralHealing,
} from '../data/conquestEngine.js';
import {
  evaluateConvoyHeroModifiers,
  evaluateStationedHeroAura,
  getHeroArchetype,
  isApprenticeHero,
} from '../data/generalsRoster.data.js';
import {
  getBattleAssetVersion,
  preloadBattleAssets,
} from '../data/battleAssetManager.js';
import {
  clearConquestRendererCaches,
  drawAmbushPlacementTargets,
  drawAmbushSquad,
  drawAncientCannon,
  drawAnimatedWaterRipples,
  drawCrispTerrainDetailOverlay,
  drawNavalDynamicAtmosphere,
  drawNavalOceanAndIslands,
  drawWorldSpaceCrispGround,
  drawCurvedRoadNetwork,
  drawDynamicNodeOverlays,
  drawDynamicRoadOverlays,
  drawDynamicWeatherOverlay,
  drawLiveFactionTerritoryTint,
  drawMarchingSoldiers,
  drawStaticNodeArchitecture,
  drawTacticalTerrainOverlay,
  drawTerritoryRegionBanners,
} from '../data/conquestRenderer.js';

const props = defineProps({
  config: { type: Object, required: true },
  generalsCatalog: { type: Object, required: true },
  controlProfiles: { type: Object, default: () => createDefaultControlProfiles() },
  onlineCtx: { type: Object, default: null }, // { roomId, myFactionId, isHost, spectator, humanCount, initialSnapshot }
  sessionMeta: { type: Object, default: null },
  initialSnapshot: { type: Object, default: null },
});

const emit = defineEmits(['match-end', 'match-recorded', 'exit', 'update-controls', 'hero-fallen']);
const mp = useMultiplayerStore();
const armyStore = useArmyStore();
let unsubMp = null;
let netSyncAccum = 0;
let localSaveAccum = 0;
let serverSaveAccum = 0;
let drawOfferCooldownUntil = 0;
let guestSyncWatchdog = 0;
let hostSyncHoldTimer = 0; // Giữ không cho Host vừa mount ghi đè snapshot rỗng lên server trước khi nhận MP_RESUME_SNAPSHOT!

const shellRef = ref(null);
const canvasRef = ref(null);
const paused = ref(false);
const showHelp = ref(false);
const showHistory = ref(false);
const showControls = ref(false);
const showItemsBag = ref(false);
const TACTICAL_ITEM_LIST = Object.values(CONQUEST_TACTICAL_ITEMS);
const hudCollapsed = ref(false);
const activeHudPopover = ref(null); // null | 'weather' | 'grain' | 'prod'
function toggleHudPopover(key) {
  activeHudPopover.value = activeHudPopover.value === key ? null : key;
  if (activeHudPopover.value === 'prod') syncHud();
}
const pendingDeploy = ref(null);
const pendingSupply = ref(null);
const pendingRequestSupply = ref(null);
const requestSupplySort = ref('smart'); // 'smart' | 'grain' | 'fast'
const selectedConvoyId = ref(null);
const selectedConvoyPopup = ref(null);
let wasPausedBeforeDeploy = false;

const WEATHER_DETAILS = Object.freeze({
  QUANG_DANG: {
    get effects() { return [t('cb.wd.clr1'), t('cb.wd.clr2'), t('cb.wd.clr3')]; },
    get tip() { return t('cb.wd.clrt'); },
  },
  NUOC_LEN: {
    get effects() { return [t('cb.wd.fld1'), t('cb.wd.fld2'), t('cb.wd.fld3')]; },
    get tip() { return t('cb.wd.fldt'); },
  },
  NUOC_RONG: {
    get effects() { return [t('cb.wd.low1'), t('cb.wd.low2'), t('cb.wd.low3')]; },
    get tip() { return t('cb.wd.lowt'); },
  },
  MUA_PHUN: {
    get effects() { return [t('cb.wd.rain1'), t('cb.wd.rain2'), t('cb.wd.rain3')]; },
    get tip() { return t('cb.wd.raint'); },
  },
  SUONG_MU: {
    get effects() { return [t('cb.wd.fog1'), t('cb.wd.fog2'), t('cb.wd.fog3')]; },
    get tip() { return t('cb.wd.fogt'); },
  },
  BAO_TUYET: {
    get effects() { return [t('cb.wd.snow1'), t('cb.wd.snow2'), t('cb.wd.snow3')]; },
    get tip() { return t('cb.wd.snowt'); },
  },
  BAO_CAT: {
    get effects() { return [t('cb.wd.sand1'), t('cb.wd.sand2'), t('cb.wd.sand3')]; },
    get tip() { return t('cb.wd.sandt'); },
  },
  GIO_DONG: {
    get effects() { return [t('cb.wd.wind1'), t('cb.wd.wind2'), t('cb.wd.wind3')]; },
    get tip() { return t('cb.wd.windt'); },
  },
});
const muted = ref(typeof window !== 'undefined' && window.localStorage?.getItem('tts_battle_muted') === '1');
const bgmMuted = ref(typeof window !== 'undefined' && window.localStorage?.getItem('tts_battle_bgm_muted') === '1');
const audioUnlocked = ref(isWarAudioUnlocked());
let unsubAudioState = null;

function toggleMute() {
  if (muted.value) {
    muted.value = false;
    try { window.localStorage?.setItem('tts_battle_muted', '0'); } catch {}
    unlockWarAudio();
    audioUnlocked.value = isWarAudioUnlocked();
    syncWarBgmState({ muted: false, bgmMuted: bgmMuted.value });
    playArenaSfx('march', false);
  } else if (!audioUnlocked.value) {
    // Trên điện thoại khi trình duyệt chưa cấp quyền âm thanh: chạm 1 lần để mở khóa ngay thay vì tắt tiếng!
    unlockWarAudio();
    audioUnlocked.value = isWarAudioUnlocked();
    syncWarBgmState({ muted: false, bgmMuted: bgmMuted.value });
    playArenaSfx('march', false);
  } else {
    muted.value = true;
    try { window.localStorage?.setItem('tts_battle_muted', '1'); } catch {}
    syncWarBgmState({ muted: true });
  }
}

function toggleBgm() {
  if (muted.value) {
    muted.value = false;
    bgmMuted.value = false;
    try {
      window.localStorage?.setItem('tts_battle_muted', '0');
      window.localStorage?.setItem('tts_battle_bgm_muted', '0');
    } catch {}
    unlockWarAudio();
    audioUnlocked.value = isWarAudioUnlocked();
    syncWarBgmState({ muted: false, bgmMuted: false });
    return;
  }
  bgmMuted.value = !bgmMuted.value;
  try { window.localStorage?.setItem('tts_battle_bgm_muted', bgmMuted.value ? '1' : '0'); } catch {}
  if (!bgmMuted.value) {
    unlockWarAudio();
    audioUnlocked.value = isWarAudioUnlocked();
  }
  syncWarBgmState({ muted: muted.value, bgmMuted: bgmMuted.value });
}
const isBrowserFullscreen = ref(false);
const isPseudoFullscreen = ref(false);
const matchEnded = ref(false);
const bannerText = ref('');
const incomingDrawOffer = ref(null); // { fromName, fromFactionId }
const outgoingDrawPending = ref(false);
const isMobileDevice = ref(typeof window !== 'undefined' && (window.innerWidth <= 960 || 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0));
const isCompactViewport = ref(typeof window !== 'undefined' && (window.innerHeight < 550 || isMobileDevice.value));
const mobileRatioIdx = ref(1);
const showTouchDock = ref(typeof window !== 'undefined' && (window.innerWidth <= 960 || 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0));
const showFactionsDrawer = ref(false);
const hideFloatingChrome = ref(false);
const weatherBarHidden = ref(false);
const autoSupplyEnabled = ref(true); // Tự động điều phối xe vận lương giữa các thành kề cận mỗi 4 giây
const showDayClock = ref(true); // Đồng hồ Ngày / Đêm nhỏ gọn trên HUD (bấm để ẩn / hiện)
const clockDesktopEl = ref(null);
const clockMobileEl = ref(null);
let lastRenderedClockStr = '08:00'; // Cập nhật thẳng vào DOM textContent (0 Vue VDOM diff — không gây lag 24Hz!)
let currentFrameDayNight = { cannonRangeMult: 1, archerRangeMult: 1 };
let worldLiveSnapAccum = 0;
let unsubWorldSpectate = null;

const smoothLightingState = { mr: 255, mg: 255, mb: 255, torch: 0, lastPerfMs: 0 };

/**
 * Chu kỳ Ngày / Đêm THIÊN VĂN 4 MÙA (Hạ Chí ngày dài đêm ngắn · Đông Chí đêm dài ngày ngắn) + CHUYỂN SẮC LIỀN MẠCH:
 * - Đồng bộ tuyệt đối với Lịch 12 Ngày / Năm (`BATTLE_CALENDAR_CONSTANTS.SECONDS_PER_DAY = 60s`, bắt đầu 08:00 Sáng Ngày 1).
 * - Xuân Phân (giữa Xuân): Ngày 12h (06:00–18:00) | Hạ Chí (giữa Hạ): Ngày dài 15h (04:30–19:30), Đêm ngắn 9h
 * - Thu Phân (giữa Thu): Ngày 12h (06:00–18:00) | Đông Chí (giữa Đông): Ngày ngắn 9h (07:30–16:30), Đêm dài 15h!
 * - Kết hợp làm mượt theo thời gian thực (exponential smoothing trong render()) nên kể cả khi đổi thời tiết giữa đêm cũng KHÔNG BAO GIỜ giật sáng/tối đột ngột!
 */
function computeBattleDayNight(elapsedSec = 0, weatherCode = 'QUANG_DANG') {
  const secPerHour = 60 / 24; // 2.5 giây = 1 giờ game -> 60 giây = 1 ngày đêm 24 giờ!
  const totalHours = 8 + Math.max(0, Number(elapsedSec || 0)) / secPerHour;
  const totalDaysFloat = totalHours / 24;
  const dayNum = 1 + Math.floor(totalDaysFloat);
  const hourFloat = totalHours % 24;
  const hh = Math.floor(hourFloat);
  const mm = Math.floor((hourFloat - hh) * 60);
  const clockStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  // Chu kỳ thiên văn 12 ngày/năm: Xuân Phân (ngày 1.5), Hạ Chí (ngày 4.5), Thu Phân (ngày 7.5), Đông Chí (ngày 10.5)
  const dayInYearFloat = totalDaysFloat % 12;
  const solarAngle = ((dayInYearFloat - 1.5) / 12) * Math.PI * 2;
  const daylightShift = Math.sin(solarAngle) * 1.5; // -1.5h (Đông Chí) .. +1.5h (Hạ Chí)
  const sunriseHour = 6.0 - daylightShift; // 4.5h (Hạ Chí) .. 7.5h (Đông Chí)
  const sunsetHour = 18.0 + daylightShift; // 19.5h (Hạ Chí) .. 16.5h (Đông Chí)
  const daylightHours = Math.round((sunsetHour - sunriseHour) * 10) / 10;
  const nightHours = Math.round((24 - daylightHours) * 10) / 10;

  let solarTerm = '🌸 Xuân Phân';
  if (dayInYearFloat >= 3.0 && dayInYearFloat < 6.0) solarTerm = '☀️ Hạ Chí (Ngày dài)';
  else if (dayInYearFloat >= 6.0 && dayInYearFloat < 9.0) solarTerm = '🍂 Thu Phân';
  else if (dayInYearFloat >= 9.0) solarTerm = '❄️ Đông Chí (Đêm dài)';

  // Pha Mặt Trăng theo ÂM LỊCH THỰC TẾ NGOÀI ĐỜI (chu kỳ giao hội 29.53058867 ngày từ mốc Sóc 2000-01-06 18:14 UTC)
  const SYNODIC_MS = 29.53058867 * 86400000;
  const REF_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
  const phaseMs = (((Date.now() - REF_NEW_MOON_MS) % SYNODIC_MS) + SYNODIC_MS) % SYNODIC_MS;
  const lunarAgeDays = phaseMs / 86400000;
  const lunarDay = Math.min(30, Math.floor(lunarAgeDays) + 1);
  // Đêm Không Trăng CHỈ xảy ra khi lịch thực tế ngoài đời là kỳ Trăng Non / Sóc (Mùng 30, Mùng 1, Mùng 2 Âm lịch)
  const isRealMoonless = lunarAgeDays <= 1.8 || lunarAgeDays >= 27.7;
  let moonIcon = '🌙';
  let moonName = 'Trăng Khuyết';
  if (isRealMoonless) { moonIcon = '🌑'; moonName = 'Đêm Không Trăng'; }
  else if (lunarAgeDays < 6.4) { moonIcon = '🌒'; moonName = 'Trăng Lưỡi Liềm'; }
  else if (lunarAgeDays < 8.4) { moonIcon = '🌓'; moonName = 'Trăng Thượng Huyền'; }
  else if (lunarAgeDays < 13.5) { moonIcon = '🌔'; moonName = 'Trăng Khuyết Sáng'; }
  else if (lunarAgeDays < 16.2) { moonIcon = '🌕'; moonName = 'Trăng Rằm'; }
  else if (lunarAgeDays < 21.2) { moonIcon = '🌖'; moonName = 'Trăng Sau Rằm'; }
  else if (lunarAgeDays < 23.2) { moonIcon = '🌗'; moonName = 'Trăng Hạ Huyền'; }
  else { moonIcon = '🌘'; moonName = 'Trăng Tàn'; }

  const isMoonlessCandidate = isRealMoonless;
  const deepNightStart = Math.min(23.2, sunsetHour + 1.9);
  const deepNightEnd = Math.max(0.8, sunriseHour - 1.7);
  const isNightWindow = hourFloat >= deepNightStart || hourFloat <= deepNightEnd;
  const isMoonlessNight = isNightWindow && isMoonlessCandidate;

  // Chuyển sắc Ngày -> Hoàng Hôn -> Đêm -> Bình Minh êm dịu, KHÔNG chói mắt (tắt đèn screen khi trời còn sáng!)
  const nightRgb = isMoonlessCandidate ? [76, 86, 120] : [124, 138, 176];
  const nightTorch = isMoonlessCandidate ? 0.82 : 0.54;
  // Tầm bắn Pháo & Cung ban đêm giảm do không thấy địch hành quân từ xa
  const nightCannonMult = isMoonlessCandidate ? 0.50 : 0.65;
  const nightArcherMult = isMoonlessCandidate ? 0.62 : 0.76;

  const preDawn = Math.max(0.4, sunriseHour - 2.0);
  const dawnMid = sunriseHour - 0.7;
  const sunriseSoft = sunriseHour + 0.35;
  const fullDayStart = Math.min(11.0, sunriseHour + 1.6);
  const preSunset = Math.max(13.0, sunsetHour - 1.7);
  const duskMid = sunsetHour + 0.15;
  const twilightMid = Math.min(22.4, sunsetHour + 1.25);
  const fullNightStart = Math.min(23.5, sunsetHour + 2.35);

  const keyframes = [
    { h: 0.0, rgb: nightRgb, torch: nightTorch, cMult: nightCannonMult, aMult: nightArcherMult },
    { h: preDawn, rgb: nightRgb, torch: nightTorch, cMult: nightCannonMult, aMult: nightArcherMult },
    { h: dawnMid, rgb: [168, 166, 194], torch: 0.18, cMult: 0.84, aMult: 0.89 },
    { h: sunriseSoft, rgb: [228, 212, 194], torch: 0.0, cMult: 0.94, aMult: 0.96 },
    { h: fullDayStart, rgb: [255, 255, 255], torch: 0.0, cMult: 1.0, aMult: 1.0 },
    { h: preSunset, rgb: [255, 255, 255], torch: 0.0, cMult: 1.0, aMult: 1.0 },
    { h: duskMid, rgb: [224, 200, 180], torch: 0.0, cMult: 0.90, aMult: 0.94 },
    { h: twilightMid, rgb: [164, 162, 192], torch: 0.22, cMult: 0.78, aMult: 0.85 },
    { h: fullNightStart, rgb: nightRgb, torch: nightTorch, cMult: nightCannonMult, aMult: nightArcherMult },
    { h: 24.0, rgb: nightRgb, torch: nightTorch, cMult: nightCannonMult, aMult: nightArcherMult },
  ];

  let k0 = keyframes[0];
  let k1 = keyframes[keyframes.length - 1];
  for (let i = 0; i < keyframes.length - 1; i += 1) {
    if (hourFloat >= keyframes[i].h && hourFloat <= keyframes[i + 1].h) {
      k0 = keyframes[i];
      k1 = keyframes[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, k1.h - k0.h);
  const rawFrac = Math.max(0, Math.min(1, (hourFloat - k0.h) / span));
  const t = 0.5 - 0.5 * Math.cos(Math.PI * rawFrac);
  const mr = k0.rgb[0] + (k1.rgb[0] - k0.rgb[0]) * t;
  const mg = k0.rgb[1] + (k1.rgb[1] - k0.rgb[1]) * t;
  const mb = k0.rgb[2] + (k1.rgb[2] - k0.rgb[2]) * t;
  const torchAlpha = k0.torch + (k1.torch - k0.torch) * t;
  const cannonRangeMult = k0.cMult + (k1.cMult - k0.cMult) * t;
  const archerRangeMult = k0.aMult + (k1.aMult - k0.aMult) * t;

  let phase = 'DAY';
  let icon = '☀️';
  let label = 'Ban Ngày';
  if (hourFloat >= fullDayStart - 0.4 && hourFloat < preSunset + 0.4) {
    phase = 'DAY'; icon = '☀️'; label = 'Ban Ngày';
  } else if (hourFloat >= preSunset + 0.4 && hourFloat < deepNightStart) {
    phase = 'DUSK'; icon = '🌇'; label = 'Hoàng Hôn';
  } else if (isNightWindow) {
    phase = isMoonlessNight ? 'MOONLESS' : 'NIGHT';
    icon = moonIcon;
    label = isMoonlessNight ? `Đêm Không Trăng (${lunarDay} ÂL)` : `Đêm ${moonName} (${lunarDay} ÂL)`;
  } else {
    phase = 'DAWN'; icon = '🌅'; label = 'Bình Minh';
  }

  return {
    dayNum,
    hourFloat,
    clockStr,
    phase,
    icon,
    label,
    lunarDay,
    moonName,
    solarTerm,
    daylightHours,
    nightHours,
    mr,
    mg,
    mb,
    needsMultiply: mr < 254.2 || mg < 254.2 || mb < 254.2,
    torchAlpha,
    cannonRangeMult,
    archerRangeMult,
    isMoonless: isMoonlessNight,
    isNight: isNightWindow,
  };
}
const autoRearGuardEnabled = ref(true); // Tự động khóa tuyển quân ở thành Hậu phương sâu (cách tiền tuyến >= 3 thành)
const inspectedCityCode = ref(null);
const inspectedCannonId = ref(null); // Chạm vào ụ Pháo Mai Phục dọc đường để soi tốc độ bắn (phát/s), tầm & sát thương!
const ambushPlaceMode = ref(false); // Khi bật: chạm lên đường hoặc thành kề để cử quân đi Mai Phục!
const towerPlaceMode = ref(false); // Khi bật: chạm bất kỳ vị trí nào dọc đường có thành mình để dựng Tháp Cung Thủ!
const stakePlaceMode = ref(false); // Chế độ Thủy Chiến: chạm dọc luồng thủy đạo để đóng Cọc Ngầm Mai Phục!
const selectedShipType = ref('MONG_XUNG'); // 'MONG_XUNG' | 'LAU_THUYEN' | 'HOA_THUYEN'
const supplyTargetMode = shallowRef(null); // shallowRef tránh Vue Proxy bọc Set/Array -> không gây lag reactivity!
const selectedAmbushId = ref(null);
const cmdFeedback = ref('');
let cmdFeedbackTimer = null;
let lastNodeTap = { code: null, count: 0, ts: 0 }; // Ấn 3 LẦN LIÊN TIẾP vào cùng 1 thành (<= 650ms) mới mở bảng thông tin (tránh pop-up dư thừa!)
let lastTouchCmdTs = 0;
const zoomLevel = ref(1); // 1.0 -> 2.5 (hỗ trợ cả nút Zoom lẫn chụm 2 ngón trên iPhone!)
let camPanX = 0; // Lệch tâm camera theo tọa độ world (px)
let camPanY = 0;

// Đại chiến trường rộng lớn 5400×3040 (các thành cách xa rộng rãi 680–1120px+ cho hành quân chiến thuật!), buffer nét căng khi zoom 100%–400% vẫn 60fps!
const W = 5400;
const H = 3040;
let pixelScale = 0.42;
let bufW = 2268;
let bufH = 1277;
let cachedCtx = null;

const heldKeys = new Map(); // code => pressTs (tránh kẹt phím do bộ gõ UniKey/Telex)
const activeRoadsSet = new Set();
const blockedRoadsSet = new Set();
const HUD_OUTPOST_TIERS = new Set(['CANH_DONG_TRE', 'QUANG_SAT', 'THAO_NGUYEN_NGUA', 'XUONG_MOC', 'KHO_LUONG', 'RUNG_SAN', 'Y_XA', 'DAI_PHONG_HOA', 'DICH_TRAM', 'CANH_DONG']);
let imeTipShown = false;

let rafId = null;
let lastFrame = 0;
let avgFrameMs = 16.6;
let resizeDprTimer = null;
let renderDirty = true;
let hudAccum = 0;
let regenCacheAccum = 0;
let grainBalAccum = 0;
let autoSupplyAccum = 0;
let sessionSaveDirty = false;
let lastStaticSceneBakeMs = 0;
let staticSceneBaseKey = '';
const previewPathCache = new Map();
let previewPathCacheOwnerSig = '';
let releaseFocus = null;
let state = null;
let bgCanvas = null;
let staticSceneCanvas = null;
let staticSceneKey = '';
let atlasCropRect = null;
let zoomedStaticTile = { canvas: null, key: '', baseKey: '', z: 1, tx: 0, ty: 0 };
let lastCameraMoveMs = 0;
const minimapRef = ref(null);
const showMinimap = ref(typeof window !== 'undefined' ? window.innerWidth > 960 : true);
let lastMinimapDrawMs = 0;
let minimapDragging = false;
const endOverlay = ref(null);
let endCinematicElapsed = 0;
let endFireworkAccum = 0;
let endTransitionTimer = null;
let endDeferredRecordTimer = null;
let atlasPaintVersion = 0;
let lastVisEvalAt = -1;
const stationedMapCache = Object.create(null);
let dragOwnerId = null;
let dragFromCode = null;
let dragPos = null;
let dragMoved = false;
let dragStartClientX = 0;
let dragStartClientY = 0;
let dragWasAlreadySelected = false;
let dragPointerId = null;
let hoveredCode = null;
// Quản lý đa chạm (Pinch-to-Zoom 2 ngón & Pan 1 ngón mượt trên iPhone Safari)
const activePointers = new Map(); // pointerId => { x, y }
let pinchStartDist = 0;
let pinchStartZoom = 1;
let panPointerId = null;
let panStartClientX = 0;
let panStartClientY = 0;
let panOriginX = 0;
let panOriginY = 0;
let panMoved = false;

const isFullMap = computed(() => isBrowserFullscreen.value || isPseudoFullscreen.value || isCompactViewport.value);

const hud = ref({
  elapsed: 0,
  calendar: null,
  biome: null,
  weather: null,
  weatherRemaining: 0,
  dayNight: computeBattleDayNight(0, 'QUANG_DANG'),
  isMaritimeMap: false,
  factions: [],
  feed: [],
  inspectedNode: null,
  selectedAmbush: null,
});

function showCmdToast(msg) {
  if (!msg) return;
  cmdFeedback.value = msg;
  clearTimeout(cmdFeedbackTimer);
  cmdFeedbackTimer = setTimeout(() => { cmdFeedback.value = ''; }, 1800);
}

const isOnline = computed(() => Boolean(props.onlineCtx?.roomId));
const isSpectator = computed(() => Boolean(props.onlineCtx?.spectator));
const isObserver = computed(() => Boolean(isSpectator.value || props.config?.observerMode || props.config?.controlMode === 'AI_VS_AI'));
const isOnlineGuest = computed(() => Boolean(props.onlineCtx?.roomId && !props.onlineCtx?.isHost));
const is2P = computed(() => !isOnline.value && props.config.controlMode === 'PVP_2P');
const activeHumanFids = computed(() => {
  if (isObserver.value) return [];
  if (isOnline.value) return [props.onlineCtx.myFactionId || 'F1'];
  return is2P.value ? ['F1', 'F2'] : ['F1'];
});
const primaryMobileFid = computed(() => activeHumanFids.value[0] || null);
const hasOnlineHumanOpponent = computed(() => Boolean(isOnline.value && Number(props.onlineCtx?.humanCount || 1) >= 2));
function profileForFid(fid) {
  if (isOnline.value) return props.controlProfiles?.F1;
  return props.controlProfiles?.[fid];
}
const boundKeySet = computed(() => {
  if (isOnline.value) return collectAllBoundKeys({ F1: props.controlProfiles?.F1 }, ['F1']);
  return collectAllBoundKeys(props.controlProfiles, activeHumanFids.value);
});

function isModalBlocking() {
  return paused.value || showHelp.value || showHistory.value || showControls.value || Boolean(pendingRequestSupply.value) || matchEnded.value;
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function edgeKeyOf(a, b) {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function measureAndCacheNodeLabel(node) {
  const tierInfo = CITY_TIER_RULES[node.tier] || CITY_TIER_RULES.HUYEN_THANH;
  node.labelText = `${tierInfo.icon} ${node.short}`;
  if (cachedCtx) {
    cachedCtx.font = node.tier === 'DO_THANH' ? '900 40px system-ui, sans-serif' : '800 35px system-ui, sans-serif';
    node.labelWidth = cachedCtx.measureText(node.labelText).width;
  } else {
    node.labelWidth = node.labelText.length * 22;
  }
}

function refreshStationedIcons() {
  if (!state) return;
  for (const n of state.nodes) n.stationedIcons = '';
  for (const f of state.factions) {
    if (f.eliminated) continue;
    const byNode = {};
    for (const g of f.generals || []) {
      if (g.status === 'SAN_SANG' && g.stationedCode) {
        const badge = props.generalsCatalog[g.role]?.badge || '⚔️';
        byNode[g.stationedCode] = byNode[g.stationedCode] ? `${byNode[g.stationedCode]} ${badge}` : badge;
      }
    }
    for (const [code, icons] of Object.entries(byNode)) {
      const node = state.nodeByCode[code];
      if (node && node.ownerId === f.id) node.stationedIcons = icons;
    }
  }
}

function releaseCanvas(c) {
  if (!c) return;
  try {
    if (c._nodesLayer) {
      c._nodesLayer.width = 0;
      c._nodesLayer.height = 0;
      c._nodesLayer = null;
    }
    c.width = 0;
    c.height = 0;
  } catch {
    // ignore
  }
}

function computeOptimalCanvasMetrics() {
  const mobile = isMobileDevice.value;
  // Tối ưu DPR & độ phân giải đệm GPU để giữ 60 FPS siêu mượt không tụt khung hình trên cả laptop lẫn điện thoại!
  const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5);
  const cssW = canvasRef.value?.clientWidth || window.innerWidth || 1440;
  const cssH = canvasRef.value?.clientHeight || window.innerHeight || 900;
  // Đồng bộ tỉ lệ chuẩn 5400:3040 theo đúng khung hiển thị thực tế (object-fit: contain) trên cả màn dọc điện thoại lẫn màn rộng PC!
  const fittedCssW = Math.min(cssW, cssH * (W / H));
  const maxW = mobile ? 1360 : 2160;
  const minW = mobile ? 900 : 1440;
  const targetW = Math.min(maxW, Math.max(minW, Math.round(fittedCssW * dpr)));
  const nextScale = Math.min(mobile ? 0.26 : 0.40, Math.max(mobile ? 0.18 : 0.28, Math.round((targetW / W) * 100) / 100));
  return {
    nextScale,
    nextW: Math.round(W * nextScale),
    nextH: Math.round(H * nextScale),
  };
}

function syncCanvasDpr(rebuildBg = false, forceRebuild = false) {
  const canvas = canvasRef.value;
  if (!canvas) return false;
  const { nextScale, nextW, nextH } = computeOptimalCanvasMetrics();
  if (!forceRebuild && cachedCtx && canvas.width === nextW && canvas.height === nextH && Math.abs(pixelScale - nextScale) < 0.001) {
    return false;
  }
  pixelScale = nextScale;
  bufW = nextW;
  bufH = nextH;
  canvas.width = bufW;
  canvas.height = bufH;
  // Trên Mobile KHÔNG dùng desynchronized: true (gây lỗi đen màn hình trên iOS Safari / Android Chrome khi resize hoặc có HUD phủ lên!)
  const ctxOpts = isMobileDevice.value ? { alpha: false } : { alpha: false, desynchronized: true };
  cachedCtx = canvas.getContext('2d', ctxOpts) || canvas.getContext('2d', { alpha: false });
  if (cachedCtx) {
    cachedCtx.imageSmoothingEnabled = true;
    cachedCtx.imageSmoothingQuality = isMobileDevice.value ? 'low' : 'high';
  }
  releaseCanvas(staticSceneCanvas);
  staticSceneCanvas = null;
  staticSceneKey = '';
  releaseCanvas(zoomedStaticTile.canvas);
  zoomedStaticTile = { canvas: null, key: '', baseKey: '', z: 1, tx: 0, ty: 0 };
  renderDirty = true;

  if (rebuildBg && state) {
    staticSceneKey = '';
    renderDirty = true;
  }
  return true;
}

function recoverCanvasSurface() {
  if (isUnmounted) return;
  clearConquestRendererCaches();
  syncCanvasDpr(true, true);
  renderDirty = true;
  if (state && cachedCtx) {
    try {
      render();
      renderDirty = false;
    } catch {
      // Sẽ vẽ lại ở frame kế tiếp
    }
  }
}

function handleCanvasContextLost(e) {
  e?.preventDefault?.();
  cachedCtx = null;
  releaseCanvas(staticSceneCanvas);
  staticSceneCanvas = null;
  staticSceneKey = '';
  releaseCanvas(zoomedStaticTile.canvas);
  zoomedStaticTile = { canvas: null, key: '', baseKey: '', z: 1, tx: 0, ty: 0 };
  clearConquestRendererCaches();
}

function handleCanvasContextRestored() {
  recoverCanvasSurface();
}

function handlePageShow(e) {
  if (e?.persisted) {
    recoverCanvasSurface();
    scheduleNextFrame();
  }
}

function scheduleDprSync() {
  isMobileDevice.value = typeof window !== 'undefined' && (window.innerWidth <= 960 || 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);
  isCompactViewport.value = typeof window !== 'undefined' && (window.innerHeight < 550 || isMobileDevice.value);
  clearTimeout(resizeDprTimer);
  if (endTransitionTimer) { clearTimeout(endTransitionTimer); endTransitionTimer = null; }
  if (endDeferredRecordTimer) { clearTimeout(endDeferredRecordTimer); endDeferredRecordTimer = null; }
  releaseCanvas(zoomedStaticTile.canvas);
  zoomedStaticTile = { canvas: null, key: '', baseKey: '', z: 1, tx: 0, ty: 0 };
  resizeDprTimer = setTimeout(() => {
    syncCanvasDpr(true);
  }, 150);
}

const battlefieldRegionLabel = computed(() => {
  const rid = props.config?.battlefieldRegionId || props.config?.factions?.[0]?.regionCode || '';
  if (!rid) return '';
  return localizeRegion(rid, rid);
});

function initGame() {
  // Xóa sạch toàn bộ cache nền tĩnh & sprite trước khi dựng bản đồ mới (tránh dính nền của trận trước!)
  releaseCanvas(staticSceneCanvas);
  releaseCanvas(bgCanvas);
  releaseCanvas(zoomedStaticTile.canvas);
  staticSceneCanvas = null;
  bgCanvas = null;
  zoomedStaticTile = { canvas: null, key: '', baseKey: '', z: 1, tx: 0, ty: 0 };
  atlasCropUV = null;
  atlasCropRect = null;
  staticSceneKey = '';
  staticSceneBaseKey = '';
  previewPathCache.clear();
  previewPathCacheOwnerSig = '';
  clearConquestRendererCaches();
  syncCanvasDpr(false, true);
  lastVisEvalAt = -1;

  const regionsByCode = Object.fromEntries((props.config.regions || []).map((r) => [r.code, r]));
  const factions = props.config.factions.map((f) => ({
    ...deepClone(f),
    generals: (f.generals || []).map((g) => initGeneralCombatState(deepClone(g))),
    huntedBuffs: [],
    items: [],
    grain: Number.isFinite(f.startingGrain) ? f.startingGrain : GRAIN_LOGISTICS_RULES.INITIAL_GRAIN,
    grainNet: 0,
    grainWarnCd: 0,
    speedBoostTimer: 0,
    customRoadsBuilt: 0,
    reserveGained: 0,
    citiesCaptured: 0,
    banditsCleared: 0,
    enemyTroopsDefeated: 0,
    siegeKilled: 0,
    troopsLost: 0,
    foodSent: 0,
    eliminated: false,
    surrendered: false,
    autoRearGuard: true,
    aiTimer: 1.4 + Math.random() * 1.1,
  }));
  const factionById = Object.fromEntries(factions.map((f) => [f.id, f]));

  const biome = props.config?.navalMode ? resolveTheaterBiome(['GIANG_NAM']) : resolveTheaterBiome(factions.map((f) => f.regionCode));
  const isNaval = Boolean(props.config?.navalMode);
  const {
    nodes,
    adjacency,
    edges,
    edgeWaypoints,
    edgeSeaFlags,
    junctions,
    geoProjection,
    territoryPolygons,
    theaterContext,
  } = isNaval
    ? buildNavalArchipelagoTheater(factions, W, H)
    : buildCityTheaterGraph(factions, regionsByCode, W, H);
  const nodeByCode = Object.fromEntries(nodes.map((n) => [n.code, n]));
  const edgeMeta = edges.map(([a, b]) => ({ a, b, key: edgeKeyOf(a, b) }));

  for (const n of nodes) {
    n.stationedIcons = '';
    n.turretCd = 0.5 + Math.random() * 0.6;
    n.cannonAngle = 0;
    n.cannonRecoil = 0;
    n.units = createUnitMix(n.troops);
    n.localGrain = n.tier === 'KHO_LUONG'
      ? Math.max(320, Math.round((n.grainStore || 55) * 8 + n.troops * 2))
      : Math.max(80, Math.round((n.grainStore || 40) * 5 + n.troops * 1.6));
    n.localGrainMax = n.tier === 'KHO_LUONG' ? 2400 : 1400;
    n.cityLevel = 1;
    n.cityRegenMult = 1;
    n.supplyLocked = false;
    initNodePopulation(n);
    measureAndCacheNodeLabel(n);
  }
  computeRearGuardDistances(nodes, adjacency, [], isAllyOwner);

  for (const f of factions) {
    const myCities = nodes.filter((n) => n.ownerId === f.id);
    const capital = myCities.find((n) => n.tier === 'DO_THANH') || myCities[0];
    const frontline = myCities.find((n) => n.code !== capital?.code) || capital;
    // Cache chỉ số Công nghệ Thành trì 1 lần duy nhất lúc bắt đầu trận -> 0 lag mỗi frame!
    f.citadelMods = !f.isAi ? computeCitadelModifiers(armyStore.citadelUpgrades) : null;
    if (f.citadelMods) {
      const cm = f.citadelMods;
      for (const c of myCities) {
        const isCap = c.code === capital?.code;
        const capScale = isCap ? cm.grainCapMult : (1 + (cm.grainCapMult - 1) * 0.35);
        const wallScale = isCap ? cm.wallHpMult : (1 + (cm.wallHpMult - 1) * 0.35);
        c.localGrainMax = Math.round(c.localGrainMax * capScale);
        c.wallMaxHp = Math.round((c.wallMaxHp || 55) * wallScale);
        c.wallHp = c.wallMaxHp;
        c.cityRegenMult = isCap ? cm.capitalRegenMult : cm.smallCityRegenMult;
        if (isCap) c.yieldMult = Number(c.yieldMult || 1) * cm.capitalGrainYieldMult;
      }
    }
    for (const g of f.generals || []) { g.stationedCode = null; g.marchingConvoyId = null; }
    const ready = (f.generals || []).filter((g) => g.status === 'SAN_SANG');
    if (capital && ready[0]) ready[0].stationedCode = capital.code;
    if (capital && ready[1]) ready[1].stationedCode = capital.code;
    if (frontline && ready[2]) ready[2].stationedCode = frontline.code;
    f.capitalCode = capital?.code || null;
    if (capital && Number.isFinite(f.startingTroopsOverride) && f.startingTroopsOverride > 0) {
      capital.troops = Math.round(f.startingTroopsOverride);
      capital.units = createUnitMix(capital.troops);
    }
    if (Number(f.campaignBonusReserve || 0) > 0 && myCities.length) {
      const bonusPerCity = Math.max(1, Math.floor(Number(f.campaignBonusReserve) / myCities.length));
      for (const c of myCities) {
        c.troops += bonusPerCity;
        c.units = normalizeUnitMix(c.units, c.troops);
      }
    }
  }

  // Tối ưu GPU VRAM: không cấp phát thêm bgCanvas hay tải 4 mảnh 2048×2048 thừa nữa (lớp nền ghép ô 512px drawWorldSpaceCrispGround phủ trực tiếp sắc nét 1:1 & tiết kiệm ~85MB VRAM!)
  const ambient = createAmbientLife(W, H, biome);

  const cursors = {};
  for (const f of factions) {
    const startNode = nodeByCode[f.capitalCode] || nodes[0];
    cursors[f.id] = {
      focusCode: startNode?.code,
      rx: startNode?.x || W * 0.5,
      ry: startNode?.y || H * 0.5,
      sourceCode: null,
      ratioIdx: 1,
      repeatTimer: 0,
      lastStepTs: 0,
    };
  }

  const terrainFeatures = isNaval
    ? {
      isNavalTheater: true,
      navalIslands: theaterContext?.navalIslands || [],
      rivers: [],
      lakes: [],
      mountains: [],
      forests: [],
      passes: [],
      sea: { useAtlasSea: true, coastPoints: [] },
      territoryPolygons: [],
    }
    : buildTacticalTerrainFeatures(
      W,
      H,
      biome,
      nodes,
      factions.map((f) => f.regionCode),
      geoProjection,
      territoryPolygons,
      edgeWaypoints
    );

  if (!isNaval) {
    // Uốn lại các tuyến quan đạo vòng qua Núi Khổng Lồ (Nam Man/Ba Thục/Tịnh Châu), Đầm Lầy & Hồ Nước!
    rerouteRoadsAroundObstacles(edgeWaypoints, edgeMeta, nodeByCode, terrainFeatures);
  }
  atlasPaintVersion += 1;
  staticSceneKey = '';

  state = {
    elapsed: 0,
    isNavalMode: isNaval,
    navalIslands: theaterContext?.navalIslands || [],
    navalStakes: [],
    fireShipCdByFaction: {},
    lastNavalWindCode: 'SE',
    lastNavalTideHigh: true,
    biome,
    ambient,
    terrainFeatures,
    theaterContext: theaterContext || null,
    riverShiftPhase: 0,
    lastSeasonKey: '1-0',
    weather: CONQUEST_WEATHER_EVENTS.QUANG_DANG,
    weatherTimer: 16,
    intelMemory: {},
    buffSpawnTimer: 16,
    banditTimer: 9.5,
    campSeq: 0,
    factions,
    factionById,
    nodes,
    nodeByCode,
    adjacency,
    edges,
    edgeMeta,
    edgeWaypoints: edgeWaypoints || {},
    edgeSeaFlags: edgeSeaFlags || {},
    junctions: junctions || [],
    geoProjection,
    customRoads: [],
    roadProjects: [],
    convoys: [],
    ambushes: [],
    barricades: [],
    ambushCannons: [],
    archerTowers: [],
    projectiles: [],
    particles: [],
    rings: [],
    explosions: [],
    slashes: [],
    scorchMarks: [],
    muzzleFlashes: [],
    floats: [],
    netFxQueue: [],
    feed: [],
    cursors,
  };

  refreshStationedIcons();
  const titleRegions = factions.map((f) => f.regionName || f.baseName).join(' ⚔ ');
  const arch = terrainFeatures?.archetype;
  bannerText.value = `${arch?.icon || biome.icon} ${(arch?.name || biome.name).toUpperCase()} · ${titleRegions.toUpperCase()}`;
  const ctxFeatures = [
    ...(arch?.name ? [`${arch.icon} ${arch.name}`] : []),
    ...(theaterContext?.riverNames?.length ? [`🌊 ${theaterContext.riverNames.join(', ')}`] : []),
    ...(theaterContext?.lakeNames?.length ? [`💧 ${theaterContext.lakeNames.join(', ')}`] : []),
    ...(terrainFeatures?.mountains?.length ? [`⛰️ ${terrainFeatures.mountains.map((m) => m.name).slice(0, 3).join(', ')}`] : []),
    ...(theaterContext?.passNames?.length ? [`🏰 ${theaterContext.passNames.join(', ')}`] : []),
  ];
  pushFeed(t('cb.f.geo', { n: theaterContext?.cityCount || nodes.length, f: ctxFeatures.join(' · ') }));
  pushFeed(t('cb.f.biome', { i: biome.icon, n: biome.name, s: biome.summary }));
  startWarBgm({ muted: muted.value, bgmMuted: bgmMuted.value });
  playArenaSfx('drum', muted.value);
  setTimeout(() => { if (bannerText.value.includes(titleRegions.toUpperCase())) bannerText.value = ''; }, 2600);
  refreshCachedRegen();
  syncHud();
}

let cachedOfficialAtlasImg = null;
const ATLAS_TILE_SPECS = [
  { key: 'nw', col: 0, row: 0, url: '/assets/atlas-tiles/atlas_nw.jpg' },
  { key: 'ne', col: 1, row: 0, url: '/assets/atlas-tiles/atlas_ne.jpg' },
  { key: 'sw', col: 0, row: 1, url: '/assets/atlas-tiles/atlas_sw.jpg' },
  { key: 'se', col: 1, row: 1, url: '/assets/atlas-tiles/atlas_se.jpg' },
];
const cachedAtlasTiles = {}; // key -> HTMLImageElement
let atlasCropUV = null; // { u0, v0, u1, v1 }

function drawTiledAtlasOntoCtx(ctx, uv, destX, destY, destW, destH) {
  if (!uv) return false;
  const { u0, v0, u1, v1 } = uv;
  const spanU = Math.max(0.001, u1 - u0);
  const spanV = Math.max(0.001, v1 - v0);
  let drewAnyTile = false;
  let allNeededReady = true;

  for (let i = 0; i < ATLAS_TILE_SPECS.length; i += 1) {
    const spec = ATLAS_TILE_SPECS[i];
    const tu0 = spec.col * 0.5;
    const tv0 = spec.row * 0.5;
    const iu0 = Math.max(u0, tu0);
    const iv0 = Math.max(v0, tv0);
    const iu1 = Math.min(u1, tu0 + 0.5);
    const iv1 = Math.min(v1, tv0 + 0.5);
    if (iu1 <= iu0 || iv1 <= iv0) continue;

    const tileImg = cachedAtlasTiles[spec.key];
    if (!tileImg?.complete || !tileImg.naturalWidth) {
      allNeededReady = false;
      continue;
    }
    const tsx = ((iu0 - tu0) / 0.5) * tileImg.naturalWidth;
    const tsy = ((iv0 - tv0) / 0.5) * tileImg.naturalHeight;
    const tsw = ((iu1 - iu0) / 0.5) * tileImg.naturalWidth;
    const tsh = ((iv1 - iv0) / 0.5) * tileImg.naturalHeight;
    const tdx = destX + ((iu0 - u0) / spanU) * destW;
    const tdy = destY + ((iv0 - v0) / spanV) * destH;
    const tdw = ((iu1 - iu0) / spanU) * destW;
    const tdh = ((iv1 - iv0) / spanV) * destH;
    ctx.drawImage(tileImg, tsx, tsy, tsw, tsh, tdx, tdy, tdw, tdh);
    drewAnyTile = true;
  }
  return drewAnyTile && allNeededReady;
}

function paintOfficialAtlasOntoBg(geoProjection, terrainFeatures) {
  if (!bgCanvas || !geoProjection?.unproject) return;
  const tl = geoProjection.unproject(0, 0);
  const br = geoProjection.unproject(W, H);
  let u0 = (tl.geoX - ATLAS_MAP_BOUNDS.minX) / ATLAS_MAP_BOUNDS.width;
  let v0 = (tl.svgY - ATLAS_MAP_BOUNDS.minY) / ATLAS_MAP_BOUNDS.height;
  let u1 = (br.geoX - ATLAS_MAP_BOUNDS.minX) / ATLAS_MAP_BOUNDS.width;
  let v1 = (br.svgY - ATLAS_MAP_BOUNDS.minY) / ATLAS_MAP_BOUNDS.height;

  const isInlandOnly = !terrainFeatures?.sea;
  const maxU = isInlandOnly ? 0.72 : 0.99;
  const maxV = isInlandOnly ? 0.76 : 0.99;
  const minBound = 0.01;
  const centerU = (u0 + u1) * 0.5;
  const centerV = (v0 + v1) * 0.5;
  // Khóa tỉ lệ nguồn đúng 16:9 và tối thiểu ~1966×1106 px (trên 4 mảnh 4096×4096) -> nét 1:1 Full HD, không còn phóng mờ hay kéo méo!
  const targetAspect = W / H;
  let spanU = Math.max(0.48, Math.min(maxU - minBound, u1 - u0));
  let spanV = spanU / targetAspect;
  if (spanV > maxV - minBound) {
    spanV = maxV - minBound;
    spanU = Math.min(maxU - minBound, spanV * targetAspect);
  }
  u0 = Math.max(minBound, Math.min(maxU - spanU, centerU - spanU * 0.5));
  u1 = u0 + spanU;
  v0 = Math.max(minBound, Math.min(maxV - spanV, centerV - spanV * 0.5));
  v1 = v0 + spanV;
  atlasCropUV = { u0, v0, u1, v1 };

  const drawAtlasComposite = () => {
    if (!bgCanvas || !atlasCropUV) return;
    const bctx = bgCanvas.getContext('2d');
    if (!bctx) return;

    bctx.save();
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.imageSmoothingEnabled = true;
    bctx.imageSmoothingQuality = 'high';
    bctx.fillStyle = '#2a2217';
    bctx.fillRect(0, 0, bgCanvas.width, bgCanvas.height);

    // Ưu tiên dán từ 4 mảnh HD 2048x2048 (tổng 4096x4096 đã làm mịn & sắc nét), fallback về bản gốc nếu mảnh đang tải
    const tilesReady = drawTiledAtlasOntoCtx(bctx, atlasCropUV, 0, 0, bgCanvas.width, bgCanvas.height);
    if (!tilesReady && cachedOfficialAtlasImg?.complete && cachedOfficialAtlasImg.naturalWidth > 0) {
      const imgW = cachedOfficialAtlasImg.naturalWidth;
      const imgH = cachedOfficialAtlasImg.naturalHeight;
      const sx = Math.max(0, Math.min(imgW - 4, atlasCropUV.u0 * imgW));
      const sy = Math.max(0, Math.min(imgH - 4, atlasCropUV.v0 * imgH));
      const sw = Math.max(4, Math.min(imgW - sx, (atlasCropUV.u1 - atlasCropUV.u0) * imgW));
      const sh = Math.max(4, Math.min(imgH - sy, (atlasCropUV.v1 - atlasCropUV.v0) * imgH));
      atlasCropRect = { sx, sy, sw, sh };
      bctx.drawImage(cachedOfficialAtlasImg, sx, sy, sw, sh, 0, 0, bgCanvas.width, bgCanvas.height);
    }

    // Phủ tối cực nhẹ (8%) để giữ trọn nét vẽ giấy cổ sơn thủy mà thành trì & quân vẫn nổi bật
    bctx.fillStyle = 'rgba(14, 11, 7, 0.08)';
    bctx.fillRect(0, 0, bgCanvas.width, bgCanvas.height);
    bctx.restore();
    atlasPaintVersion += 1;
    staticSceneKey = '';
    renderDirty = true;

    // CHỈ trích Water Mask biển khi trận đấu THỰC SỰ CÓ BIỂN (terrainFeatures.sea != null)!
    if (terrainFeatures?.sea && (tilesReady || cachedOfficialAtlasImg?.naturalWidth)) {
      try {
        const cols = 180;
        const rows = 100;
        const sampleC = document.createElement('canvas');
        sampleC.width = cols;
        sampleC.height = rows;
        const sctx = sampleC.getContext('2d', { willReadFrequently: true });
        if (!drawTiledAtlasOntoCtx(sctx, atlasCropUV, 0, 0, cols, rows) && cachedOfficialAtlasImg?.naturalWidth && atlasCropRect) {
          sctx.drawImage(cachedOfficialAtlasImg, atlasCropRect.sx, atlasCropRect.sy, atlasCropRect.sw, atlasCropRect.sh, 0, 0, cols, rows);
        }
        const px = sctx.getImageData(0, 0, cols, rows).data;
        const mask = new Uint8Array(cols * rows);
        for (let i = 0; i < cols * rows; i += 1) {
          const r = px[i * 4];
          const g = px[i * 4 + 1];
          const b = px[i * 4 + 2];
          if (b > r + 7 && b >= 76 && g >= r + 2) mask[i] = 1;
        }
        terrainFeatures.waterMask = { cols, rows, W, H, data: mask };
        releaseCanvas(sampleC);
      } catch {
        // Fallback sang đa giác biển isAtlasGeoPointInSea nếu trình duyệt hạn chế getImageData
      }
    } else if (terrainFeatures) {
      terrainFeatures.waterMask = null;
    }
  };

  // Chỉ tải các mảnh HD 2048x2048 giao với khung chiến trường hiện tại (1–4 mảnh) -> nhanh & sắc nét gấp ~10x!
  let pendingTiles = 0;
  for (let i = 0; i < ATLAS_TILE_SPECS.length; i += 1) {
    const spec = ATLAS_TILE_SPECS[i];
    const tu0 = spec.col * 0.5;
    const tv0 = spec.row * 0.5;
    if (Math.min(u1, tu0 + 0.5) <= Math.max(u0, tu0) || Math.min(v1, tv0 + 0.5) <= Math.max(v0, tv0)) {
      continue;
    }
    const existing = cachedAtlasTiles[spec.key];
    if (existing?.complete && existing.naturalWidth > 0) continue;
    pendingTiles += 1;
    if (!existing) {
      const tImg = new Image();
      tImg.crossOrigin = 'anonymous';
      cachedAtlasTiles[spec.key] = tImg;
      tImg.onload = () => {
        drawAtlasComposite();
      };
      tImg.src = spec.url;
    } else {
      const prevOnload = existing.onload;
      existing.onload = () => {
        if (typeof prevOnload === 'function') prevOnload();
        drawAtlasComposite();
      };
    }
  }

  if (pendingTiles === 0) {
    drawAtlasComposite();
    return;
  }

  // Trong lúc chờ mảnh HD tải (~150ms), vẽ trước bản gốc nếu đã có cache để không bị nháy khung nền
  if (cachedOfficialAtlasImg?.complete && cachedOfficialAtlasImg.naturalWidth > 0) {
    drawAtlasComposite();
  } else {
    const fallbackImg = new Image();
    fallbackImg.crossOrigin = 'anonymous';
    fallbackImg.onload = () => {
      cachedOfficialAtlasImg = fallbackImg;
      drawAtlasComposite();
    };
    fallbackImg.src = '/assets/han-imperial-atlas-v1.5.1.png';
  }
}

function getOrientedWaypoints(fromCode, toCode) {
  const na = state?.nodeByCode?.[fromCode];
  const nb = state?.nodeByCode?.[toCode];
  if (!na || !nb) return [];
  const ek = edgeKeyOf(fromCode, toCode);
  const raw = state?.edgeWaypoints?.[ek];
  if (!raw || raw.length < 2) {
    return [{ x: na.x, y: na.y }, { x: nb.x, y: nb.y }];
  }
  const dStart = Math.hypot(raw[0].x - na.x, raw[0].y - na.y);
  const dEnd = Math.hypot(raw[raw.length - 1].x - na.x, raw[raw.length - 1].y - na.y);
  return dStart <= dEnd ? raw : [...raw].reverse();
}

function shiftAllRivers(phase) {
  const tf = state?.terrainFeatures;
  if (!tf) return;
  if (Array.isArray(tf.rivers) && tf.rivers.length) {
    for (const rv of tf.rivers) rv.points = computeShiftedRiverPoints(rv, W, H, phase);
    tf.river = tf.rivers[0];
  } else if (tf.river) {
    tf.river.points = computeShiftedRiverPoints(tf.river, W, H, phase);
  }
}

function pushFeed(text) {
  if (!state) return;
  state.feed.unshift({ id: `${Date.now()}-${Math.random()}`, time: formatTime(state.elapsed), text });
  if (state.feed.length > 45) state.feed.length = 45;
}

function addScreenShake() {
  // Đã chuyển sang rung cục bộ đúng tại mục tiêu bị bắn (node.siegeShake / convoy.hitShake / barricade.hitShake), không rung cả map!
}

function spawnParticles(x, y, color, count = 12, speedScale = 1, debris = false) {
  if (avgFrameMs > 26) return;
  const maxP = isMobileDevice.value ? 20 : 70;
  if (state.particles.length > maxP) return;
  const effCount = isMobileDevice.value ? Math.max(1, Math.ceil(count * 0.3)) : Math.max(3, Math.ceil(count * 0.68));
  const allow = Math.min(effCount, maxP + 4 - state.particles.length);
  for (let i = 0; i < allow; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const s = (65 + Math.random() * 190) * speedScale;
    const isSpark = !debris && Math.random() < 0.55;
    state.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (debris ? 55 : 0),
      life: 0.28 + Math.random() * 0.42, maxLife: 0.7,
      size: debris ? 5 + Math.random() * 6 : 3 + Math.random() * 4.5,
      color: isSpark ? '#fff0a8' : color,
      smoke: false,
      spark: isSpark,
      debris,
      gravity: debris ? 340 : 0,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 14,
    });
  }
}

function spawnSmoke(x, y, count = 4, dark = false) {
  if (avgFrameMs > 25) return;
  const maxP = isMobileDevice.value ? 20 : 70;
  if (state.particles.length > maxP) return;
  const effCount = Math.min(isMobileDevice.value ? 1 : 3, count);
  for (let i = 0; i < effCount; i += 1) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * 28, y: y + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 28, vy: -26 - Math.random() * 38,
      life: 0.55 + Math.random() * 0.5, maxLife: 1.05,
      size: 11 + Math.random() * 12, color: dark ? '#261f1a' : '#574c41', smoke: true,
    });
  }
}

function queueNetFx(ev) {
  if (!state || !isOnline.value || !props.onlineCtx?.isHost || isSpectator.value) return;
  if (!state.netFxQueue) state.netFxQueue = [];
  if (state.netFxQueue.length < 22) state.netFxQueue.push(ev);
}

function playSyncSfx(type) {
  playArenaSfx(type, muted.value);
  queueNetFx({ k: 'sfx', s: type });
}

function spawnExplosion(x, y, maxR = 64, color = '#ff7b24', leaveScorch = true, fromNet = false) {
  const maxEx = isMobileDevice.value ? 7 : 12;
  if (state.explosions.length > maxEx) state.explosions.shift();
  state.explosions.push({ x, y, r: 10, maxR, color, life: 0.36, maxLife: 0.36 });
  spawnRing(x, y, '#ffd87a', maxR * 1.28);
  if (leaveScorch) {
    const maxScorch = isMobileDevice.value ? 10 : 18;
    if (state.scorchMarks.length > maxScorch) state.scorchMarks.shift();
    state.scorchMarks.push({ x, y, r: maxR * 0.55, life: 16, maxLife: 16, seed: Math.random() * 6.28 });
  }
  if (!fromNet) queueNetFx({ k: 'ex', x: Math.round(x), y: Math.round(y), r: Math.round(maxR), c: color });
}

function spawnClashSlashes(x, y, color = '#fff2c2', count = 2, fromNet = false) {
  for (let i = 0; i < Math.min(2, count); i += 1) {
    if (state.slashes.length > 12) state.slashes.shift();
    state.slashes.push({
      x: x + (Math.random() - 0.5) * 24,
      y: y + (Math.random() - 0.5) * 24,
      angle: Math.random() * Math.PI * 2,
      radius: 26 + Math.random() * 20,
      color: i === 0 ? '#ffffff' : color,
      life: 0.24,
      maxLife: 0.24,
    });
  }
  if (!fromNet) queueNetFx({ k: 'sl', x: Math.round(x), y: Math.round(y), c: color, n: count });
}

function spawnMuzzleFlash(x, y, angle, fromNet = false) {
  if (state.muzzleFlashes.length > 16) state.muzzleFlashes.shift();
  state.muzzleFlashes.push({ x, y, angle, life: 0.14, maxLife: 0.14 });
  if (!fromNet) queueNetFx({ k: 'mf', x: Math.round(x), y: Math.round(y), a: Number(angle.toFixed(2)) });
}

function spawnRing(x, y, color, maxR = 72) {
  const maxRings = isMobileDevice.value ? 14 : 24;
  if (state.rings.length > maxRings) state.rings.shift();
  state.rings.push({ x, y, r: 14, maxR, color, life: 0.42, maxLife: 0.42 });
}

function spawnVolley(x1, y1, x2, y2, color = '#ffcf70', count = 3) {
  const maxProj = isMobileDevice.value ? 20 : 36;
  if (state.projectiles.length > maxProj) return;
  for (let i = 0; i < count; i += 1) {
    const jx = (Math.random() - 0.5) * 22;
    const jy = (Math.random() - 0.5) * 22;
    state.projectiles.push({
      sx: x1 + jx * 0.4, sy: y1 + jy * 0.4,
      tx: x2 + jx, ty: y2 + jy,
      t: -i * 0.055, duration: 0.3 + Math.random() * 0.14,
      arc: 22 + Math.random() * 22, color, fire: Math.random() < 0.45,
    });
  }
}

function spawnFloat(x, y, text, color = '#ffe59c', fromNet = false) {
  if (state.floats.length > 22) state.floats.shift();
  state.floats.push({ x, y, text, color, life: 1.65, maxLife: 1.65 });
  if (!fromNet) queueNetFx({ k: 'fl', x: Math.round(x), y: Math.round(y), t: text, c: color });
}

function isAllyOwner(ownerIdA, ownerIdB) {
  if (!ownerIdA || !ownerIdB) return false;
  if (ownerIdA === ownerIdB) return true;
  if (!state?.factionById) return false;
  return areAlliedFactions(state.factionById[ownerIdA], state.factionById[ownerIdB]);
}

function buildRegionCityBreakdown() {
  const breakdown = {};
  if (!state) return breakdown;
  for (const node of state.nodes) {
    const reg = node.originRegionCode || node.regionCode;
    if (!reg || reg === 'NEUTRAL' || node.tier === 'DOANH_TRAI_TAM') continue;
    if (!node.ownerId || node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) continue;
    const ownerFaction = state.factionById[node.ownerId];
    const empCode = ownerFaction?.empireCode || ownerFaction?.regionCode;
    if (!empCode) continue;
    if (!breakdown[reg]) breakdown[reg] = {};
    breakdown[reg][empCode] = (breakdown[reg][empCode] || 0) + 1;
  }
  return breakdown;
}

function buildRegionCityOwners() {
  const owners = {};
  if (!state) return owners;
  for (const node of state.nodes) {
    if (!node.isDbCity) continue;
    const reg = node.originRegionCode || node.regionCode;
    if (!reg || reg === 'NEUTRAL') continue;
    if (!node.ownerId || node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) continue;
    const ownerFaction = state.factionById[node.ownerId];
    const empCode = ownerFaction?.empireCode || ownerFaction?.regionCode;
    if (!empCode) continue;
    if (!owners[reg]) owners[reg] = {};
    owners[reg][node.code] = empCode;
  }
  return owners;
}

function activeEnemyBarricadeOn(edgeKey, moverOwnerId) {
  for (let i = 0; i < state.barricades.length; i += 1) {
    const b = state.barricades[i];
    if (b.edgeKey === edgeKey && !isAllyOwner(b.ownerId, moverOwnerId)) return b;
  }
  return null;
}

function killGeneralInBattle(faction, general, nearX = 0, nearY = 0, reason = t('cb.r.wiped')) {
  if (!faction || !general) return;
  const realGen = (faction.generals || []).find((g) => g.role === general.role && g.name === general.name)
    || (faction.generals || []).find((g) => g.role === general.role);
  if (!realGen || realGen.dead || realGen.status === 'TU_TRAN') return;
  realGen.dead = true;
  realGen.status = 'TU_TRAN';
  realGen.hp = 0;
  realGen.recovering = false;
  realGen.stationedCode = null;
  realGen.marchingConvoyId = null;
  spawnExplosion(nearX, nearY, 64, '#d94d42', true);
  spawnFloat(nearX, nearY - 48, t('cb.fl.genDead', { n: realGen.name }), '#ff8a80');
  pushFeed(t('cb.f.genDead', { n: realGen.name, f: faction.baseName, r: reason }));
  refreshStationedIcons();

  // Ghi nhận Tử Trận bền vững ra ngoài Quân Doanh nếu là võ tướng chính thức của người chơi hiện tại (Tướng Tập Sự không chết vĩnh viễn!)
  const isMyHumanFaction = !faction.isAi
    && !isObserver.value
    && (!isOnline.value || faction.id === props.onlineCtx?.myFactionId);
  if (isMyHumanFaction && realGen.heroId && !realGen.isApprentice && !isApprenticeHero(realGen.heroId)) {
    emit('hero-fallen', {
      heroId: realGen.heroId,
      role: realGen.role,
      name: realGen.name,
      reason: String(reason || 'Tử trận nơi sa trường'),
    });
    showCmdToast(`🕯️ ${realGen.name} đã TỬ TRẬN! Trận sau cần dùng 🪷 Cửu Chuyển Hoàn Hồn Đan để hồi sinh.`);
  }
}

function retreatGeneralToSafety(faction, general, damage = 0, nearX = 0, nearY = 0) {
  if (!faction || !general) return;
  const realGen = (faction.generals || []).find((g) => g.role === general.role && g.name === general.name)
    || (faction.generals || []).find((g) => g.role === general.role);
  if (!realGen) return;
  realGen.marchingConvoyId = null;
  if (damage > 0) {
    realGen.hp = Math.max(0, Math.round((realGen.hp ?? realGen.maxHp ?? 120) - damage));
    if (realGen.hp <= 0) {
      realGen.recovering = true;
    }
  }
  const safeNodes = state.nodes
    .filter((n) => n.ownerId === faction.id)
    .sort((a, b) => Math.hypot(a.x - nearX, a.y - nearY) - Math.hypot(b.x - nearX, b.y - nearY));
  if (safeNodes[0]) {
    realGen.stationedCode = safeNodes[0].code;
    if (realGen.recovering) {
      spawnFloat(safeNodes[0].x, safeNodes[0].y - 54, t('cb.fl.genRet', { n: realGen.name }), '#d9b3ff');
    }
  } else {
    realGen.stationedCode = null;
  }
}

function stationGeneralAtNode(faction, general, targetCode, damage = 0) {
  if (!faction || !general) return;
  const realGen = (faction.generals || []).find((g) => g.role === general.role && g.name === general.name)
    || (faction.generals || []).find((g) => g.role === general.role);
  if (!realGen) return;
  realGen.marchingConvoyId = null;
  if (damage > 0) {
    realGen.hp = Math.max(1, Math.round((realGen.hp ?? realGen.maxHp ?? 120) - damage));
  }
  realGen.stationedCode = targetCode;
}

function openDeployModal(factionId, fromCode, toCode, ratio = 0.5) {
  const fromNode = state.nodeByCode[fromCode];
  const toNode = state.nodeByCode[toCode];
  if (!fromNode || !toNode || fromCode === toCode) return false;
  if (fromNode.ownerId !== factionId) return false;

  const routeCodes = findAlliedRoadPath(fromCode, toCode, factionId, state.nodeByCode, state.adjacency, isAllyOwner);
  if (!routeCodes || routeCodes.length < 2) {
    const msg = t('cb.t.noRoad');
    spawnFloat(toNode.x, toNode.y - 36, msg, '#ffad99');
    showCmdToast(msg);
    return false;
  }

  if (!fromNode.units) fromNode.units = createUnitMix(fromNode.troops);
  if (sumUnitMix(fromNode.units) < 1) {
    showCmdToast(t('cb.t.noTroops'));
    return false;
  }

  const faction = state.factionById[factionId];
  const stationed = faction
    ? (faction.generals || [])
        .filter((g) => g.stationedCode === fromCode && !g.dead && g.status === 'SAN_SANG' && !g.marchingConvoyId && !g.recovering && (g.hp ?? 1) >= (g.maxHp ?? 120) * 0.3)
        .map((g) => ({
          role: g.role,
          heroId: g.heroId || null,
          archetype: g.archetype || null,
          rarity: g.rarity || null,
          stars: Number(g.stars || 1),
          attack: Number(g.attack || 65),
          defense: Number(g.defense || 65),
          speed: Number(g.speed || 65),
          leadership: Number(g.leadership || 70),
          name: g.name,
          hp: g.hp,
          maxHp: g.maxHp,
          skills: [...(g.skills || [])],
        }))
    : [];

  const toIsAlly = isAllyOwner(toNode.ownerId, factionId);
  const toDefFaction = !toIsAlly && toNode.ownerId && toNode.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID
    ? state.factionById[toNode.ownerId]
    : null;
  const enemyStationed = toDefFaction
    ? (toDefFaction.generals || [])
        .filter((g) => g.stationedCode === toNode.code && !g.dead && g.status === 'SAN_SANG' && !g.marchingConvoyId && !g.recovering && (g.hp ?? 1) > 0)
        .map((g) => ({
          role: g.role,
          heroId: g.heroId || null,
          archetype: g.archetype || null,
          rarity: g.rarity || null,
          stars: Number(g.stars || 1),
          attack: Number(g.attack || 65),
          defense: Number(g.defense || 65),
          speed: Number(g.speed || 65),
          leadership: Number(g.leadership || 70),
          name: g.name,
        }))
    : [];

  if (!isOnline.value) {
    wasPausedBeforeDeploy = paused.value;
    paused.value = true;
  }

  let distancePx = 0;
  for (let ri = 0; ri < routeCodes.length - 1; ri += 1) {
    const aN = state.nodeByCode[routeCodes[ri]];
    const bN = state.nodeByCode[routeCodes[ri + 1]];
    if (aN && bN) distancePx += Math.hypot(bN.x - aN.x, bN.y - aN.y);
  }
  const allGenerals = faction
    ? (faction.generals || []).map((g) => ({
        role: g.role,
        name: g.name,
        dead: Boolean(g.dead || g.status === 'TU_TRAN'),
        status: g.status,
        stationedCode: g.stationedCode,
        stationedName: g.stationedCode ? (state.nodeByCode[g.stationedCode]?.short || g.stationedCode) : null,
      }))
    : [];

  const cal = computeBattleCalendar(state.elapsed || 0);
  pendingDeploy.value = {
    factionId,
    fromNode: {
      code: fromNode.code,
      name: fromNode.name,
      short: fromNode.short,
      troops: fromNode.troops,
      units: { ...fromNode.units },
      localGrain: Number(fromNode.localGrain ?? 200),
    },
    toNode: {
      code: toNode.code,
      name: toNode.name,
      short: toNode.short,
      troops: toNode.troops,
      units: toNode.units ? { ...toNode.units } : null,
      isAlly: toIsAlly,
      enemyGenerals: enemyStationed,
    },
    isNight: Boolean(computeBattleDayNight(state.elapsed || 0, state.weather?.code).isNight),
    lineupGrainUpkeepMult: Number(faction?.lineupGrainUpkeepMult || 1),
    stationedGenerals: stationed,
    allGenerals,
    distancePx: Math.round(distancePx),
    baseSpeed: CONQUEST_CONSTANTS.BASE_MARCH_SPEED,
    unitSkills: faction?.unitSkills || {},
    initialRatio: ratio,
    grainEconomy: computeNodeGrainEconomy(fromNode, cal.season),
  };
  return true;
}

function closeDeployModal() {
  pendingDeploy.value = null;
  if (!isOnline.value && !pendingSupply.value) {
    paused.value = wasPausedBeforeDeploy;
  }
}

function getInBattleCityUpgradeCost(node) {
  const lv = Math.max(1, Number(node?.cityLevel || 1));
  if (lv >= 5) return null;
  return Math.round((180 * Math.pow(1.55, lv - 1)) / 10) * 10;
}

function upgradeCityInBattle(nodeCode, forceFactionId = null) {
  if (!state || matchEnded.value || isObserver.value) return false;
  const fid = forceFactionId || primaryMobileFid.value || 'F1';
  const node = state.nodeByCode?.[nodeCode];
  if (!node || node.ownerId !== fid) return false;
  const curLv = Math.max(1, Number(node.cityLevel || 1));
  const cost = getInBattleCityUpgradeCost(node);
  if (cost === null) return false;
  const curGrain = Math.floor(Number(node.localGrain || 0));
  if (curGrain < cost) {
    if (!forceFactionId) showCmdToast(t('cb.u.cityUpgradeNoGrain', { cur: curGrain, cost }));
    return false;
  }
  if (isOnlineGuest.value && fid === props.onlineCtx?.myFactionId && !forceFactionId) {
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'UPGRADE_CITY', factionId: fid, nodeCode });
    playArenaSfx('capture', muted.value);
    return true;
  }
  const f = state.factionById?.[fid];
  const resMult = Number(f?.citadelMods?.smallCityResonanceMult || 1);
  node.localGrain = curGrain - cost;
  node.cityLevel = curLv + 1;
  node.populationCap = getCityPopulationCap(node);
  node.yieldMult = Number((Number(node.yieldMult || 1) * (1 + 0.18 * resMult)).toFixed(3));
  node.localGrainMax = Math.round((node.localGrainMax || 1400) * 1.15);
  node.wallMaxHp = Math.round((node.wallMaxHp || 55) * (1 + 0.2 * resMult));
  node.wallHp = Math.min(node.wallMaxHp, Math.round((node.wallHp || 55) + node.wallMaxHp * 0.25));
  node.flash = 0.55;
  refreshCachedRegen();
  playSyncSfx('capture');
  showCmdToast(t('cb.u.cityUpgradedToast', { name: node.short || node.name, lv: node.cityLevel }));
  syncHud();
  return true;
}

function cancelSupplyTargetMode() {
  supplyTargetMode.value = null;
}

function startSupplyTargetMode(fromCode = null) {
  if (!state || matchEnded.value || isObserver.value) return false;
  const fid = primaryMobileFid.value || 'F1';
  const cur = state.cursors?.[fid];
  let src = fromCode ? state.nodeByCode[fromCode] : null;
  if (!src || src.ownerId !== fid) {
    const focusCode = cur?.sourceCode || cur?.focusCode;
    if (focusCode && state.nodeByCode[focusCode]?.ownerId === fid) src = state.nodeByCode[focusCode];
  }
  if (!src) {
    src = state.nodes.find((n) => n.ownerId === fid && n.tier === 'KHO_LUONG') || state.nodes.find((n) => n.ownerId === fid);
  }
  if (!src) {
    showCmdToast(t('cb.t.noCitySupply'));
    return false;
  }

  // Dùng BFS 1 lượt duy nhất O(V+E) thay vì gọi lặp Dijkstra cho 30+ thành!
  const reachableList = findReachableAlliedNodes(src.code, fid, state.nodeByCode, state.adjacency, isAllyOwner);
  if (reachableList.length === 0) {
    showCmdToast(t('cb.t.noSupplyTarget', { c: src.short }));
    return false;
  }
  const targetCodes = new Set(reachableList);

  ambushPlaceMode.value = false;
  towerPlaceMode.value = false;
  stakePlaceMode.value = false;
  inspectedCityCode.value = null;
  inspectedCannonId.value = null;
  selectedAmbushId.value = null;
  supplyTargetMode.value = {
    factionId: fid,
    fromCode: src.code,
    fromName: src.name,
    fromShort: src.short,
    targetCodes,
    targetList: reachableList,
  };
  renderDirty = true;
  syncHud();
  return true;
}

function openSupplyModal(fromCode = null, initialTargetCode = '') {
  if (!state || matchEnded.value || isObserver.value) return false;
  supplyTargetMode.value = null;
  const fid = primaryMobileFid.value || 'F1';
  const cur = state.cursors?.[fid];
  let src = fromCode ? state.nodeByCode[fromCode] : null;
  if (!src || src.ownerId !== fid) {
    const focusCode = cur?.sourceCode || cur?.focusCode;
    if (focusCode && state.nodeByCode[focusCode]?.ownerId === fid) src = state.nodeByCode[focusCode];
  }
  if (!src) {
    src = state.nodes.find((n) => n.ownerId === fid && n.tier === 'KHO_LUONG') || state.nodes.find((n) => n.ownerId === fid);
  }
  if (!src) {
    showCmdToast(t('cb.t.noCitySupply'));
    return false;
  }

  const wagonSpeed = Math.round(CONQUEST_CONSTANTS.BASE_MARCH_SPEED * SUPPLY_WAGON_RULES.SPEED_MULT * 10) / 10;
  const targets = [];
  for (const n of state.nodes) {
    if (n.code === src.code || !n.ownerId || !isAllyOwner(n.ownerId, fid)) continue;
    const route = findAlliedRoadPath(src.code, n.code, fid, state.nodeByCode, state.adjacency, isAllyOwner);
    if (!route || route.length < 2) continue;
    let distPx = 0;
    for (let i = 0; i < route.length - 1; i += 1) {
      const a = state.nodeByCode[route[i]];
      const b = state.nodeByCode[route[i + 1]];
      if (a && b) distPx += Math.hypot(b.x - a.x, b.y - a.y);
    }
    const ownerF = state.factionById[n.ownerId];
    targets.push({
      code: n.code,
      name: n.name,
      short: n.short,
      tier: n.tier,
      localGrain: Number(n.localGrain ?? 0),
      localGrainMax: Number(n.localGrainMax || (n.tier === 'KHO_LUONG' ? 2400 : 1400)),
      distancePx: Math.round(distPx),
      etaSec: Math.max(1, Math.round(distPx / Math.max(10, wagonSpeed))),
      isOwn: n.ownerId === fid,
      ownerName: ownerF?.shortName || ownerF?.baseName || '',
    });
  }
  targets.sort((a, b) => a.distancePx - b.distancePx);

  if (!pendingDeploy.value) wasPausedBeforeDeploy = paused.value;
  pendingDeploy.value = null;
  if (!isOnline.value) paused.value = true;

  const cal = computeBattleCalendar(state.elapsed || 0);
  pendingSupply.value = {
    factionId: fid,
    fromNode: {
      code: src.code,
      name: src.name,
      short: src.short,
      tier: src.tier,
      localGrain: Number(src.localGrain ?? 0),
    },
    targets,
    initialTargetCode: initialTargetCode || targets[0]?.code || '',
    economy: computeNodeGrainEconomy(src, cal.season),
    wagonSpeed,
  };
  return true;
}

function closeSupplyModal() {
  pendingSupply.value = null;
  if (!isOnline.value && !pendingDeploy.value && !pendingRequestSupply.value) {
    paused.value = wasPausedBeforeDeploy;
  }
}

function buildRequestSupplyDonors(targetNode, fid) {
  if (!state || !targetNode) return [];
  const wagonSpeed = Math.round(CONQUEST_CONSTANTS.BASE_MARCH_SPEED * SUPPLY_WAGON_RULES.SPEED_MULT * 10) / 10;
  const donors = [];
  for (let i = 0; i < state.nodes.length; i += 1) {
    const n = state.nodes[i];
    if (n.code === targetNode.code || n.ownerId !== fid) continue;
    const avail = Math.floor(Number(n.localGrain ?? 0));
    if (avail < SUPPLY_WAGON_RULES.MIN_GRAIN) continue;
    const route = findAlliedRoadPath(n.code, targetNode.code, fid, state.nodeByCode, state.adjacency, isAllyOwner);
    if (!route || route.length < 2) continue;
    let distPx = 0;
    for (let j = 0; j < route.length - 1; j += 1) {
      const a = state.nodeByCode[route[j]];
      const b = state.nodeByCode[route[j + 1]];
      if (a && b) distPx += Math.hypot(b.x - a.x, b.y - a.y);
    }
    const etaSec = Math.max(1, Math.round(distPx / Math.max(10, wagonSpeed)));
    const etaDays = secondsToBattleDays(etaSec);
    const distLi = pxToBattleLi(distPx);
    const distKm = Math.max(0.5, Math.round(distLi * 0.5 * 10) / 10);
    const maxG = Math.max(1, Number(n.localGrainMax || (n.tier === 'KHO_LUONG' ? 2400 : 1400)));
    const rearMult = n.isDeepRear ? 1.35 : (n.frontlineDist >= 1 ? 1.12 : 0.9);
    const score = (avail / Math.max(2, etaSec)) * rearMult;
    donors.push({
      code: n.code,
      name: n.name,
      short: n.short || n.name,
      localGrain: avail,
      localGrainMax: maxG,
      grainPct: Math.min(100, Math.round((avail / maxG) * 100)),
      distPx: Math.round(distPx),
      distLi,
      distKm,
      etaSec,
      etaDays,
      isDeepRear: Boolean(n.isDeepRear),
      frontlineDist: Number(n.frontlineDist || 0),
      supplyLocked: Boolean(n.supplyLocked),
      sentAmount: 0,
      score,
    });
  }
  return donors;
}

const sortedRequestDonors = computed(() => {
  const list = pendingRequestSupply.value?.donors ? [...pendingRequestSupply.value.donors] : [];
  if (requestSupplySort.value === 'grain') {
    list.sort((a, b) => b.localGrain - a.localGrain || a.etaSec - b.etaSec);
  } else if (requestSupplySort.value === 'fast') {
    list.sort((a, b) => a.etaSec - b.etaSec || b.localGrain - a.localGrain);
  } else {
    list.sort((a, b) => b.score - a.score);
  }
  return list;
});

function openRequestSupplyModal(targetCode = null) {
  if (!state || matchEnded.value || isObserver.value) return false;
  supplyTargetMode.value = null;
  const fid = primaryMobileFid.value || 'F1';
  const cur = state.cursors?.[fid];
  let target = targetCode ? state.nodeByCode[targetCode] : null;
  if (!target || target.ownerId !== fid) {
    const focusCode = cur?.sourceCode || cur?.focusCode;
    if (focusCode && state.nodeByCode[focusCode]?.ownerId === fid) target = state.nodeByCode[focusCode];
  }
  if (!target) {
    showCmdToast(t('cb.t.noCitySupply'));
    return false;
  }
  const donors = buildRequestSupplyDonors(target, fid);
  if (donors.length === 0) {
    showCmdToast(t('cb.req.noDonors', { c: target.short || target.name }));
    return false;
  }
  if (!pendingDeploy.value && !pendingSupply.value) wasPausedBeforeDeploy = paused.value;
  pendingDeploy.value = null;
  pendingSupply.value = null;
  inspectedCityCode.value = null;
  if (!isOnline.value) paused.value = true;
  requestSupplySort.value = 'smart';
  pendingRequestSupply.value = {
    factionId: fid,
    targetCode: target.code,
    targetName: target.name,
    targetShort: target.short || target.name,
    targetGrain: Math.floor(Number(target.localGrain ?? 0)),
    targetGrainMax: Number(target.localGrainMax || (target.tier === 'KHO_LUONG' ? 2400 : 1400)),
    donors,
  };
  return true;
}

function closeRequestSupplyModal() {
  pendingRequestSupply.value = null;
  if (!isOnline.value && !pendingDeploy.value && !pendingSupply.value) {
    paused.value = wasPausedBeforeDeploy;
  }
}

function sendQuickRequestedSupply(donorCode, pct = 50) {
  const ctx = pendingRequestSupply.value;
  if (!ctx || !state) return false;
  const donorNode = state.nodeByCode?.[donorCode];
  if (!donorNode || donorNode.ownerId !== ctx.factionId) return false;
  const avail = Math.floor(Number(donorNode.localGrain ?? 0));
  if (avail < SUPPLY_WAGON_RULES.MIN_GRAIN) {
    showCmdToast(t('cb.req.donorEmpty'));
    return false;
  }
  const amt = Math.max(SUPPLY_WAGON_RULES.MIN_GRAIN, Math.floor((avail * pct) / 100));
  const ok = dispatchSupplyWagon(ctx.factionId, donorCode, ctx.targetCode, amt);
  if (ok) {
    const item = ctx.donors.find((d) => d.code === donorCode);
    if (item) {
      item.localGrain = Math.max(0, Math.floor(Number(donorNode.localGrain ?? avail - amt)));
      item.grainPct = Math.min(100, Math.round((item.localGrain / Math.max(1, item.localGrainMax)) * 100));
      item.sentAmount = (item.sentAmount || 0) + amt;
    }
    showCmdToast(t('cb.req.sentToast', { from: donorNode.short || donorNode.name, to: ctx.targetShort, amt }));
    syncHud();
  }
  return ok;
}

function toggleNodeSupplyLock(nodeCode, forceFactionId = null) {
  if (!state || matchEnded.value || isObserver.value) return false;
  const fid = forceFactionId || primaryMobileFid.value || 'F1';
  const node = state.nodeByCode?.[nodeCode];
  if (!node || node.ownerId !== fid) return false;
  if (isOnlineGuest.value && fid === props.onlineCtx?.myFactionId && !forceFactionId) {
    node.supplyLocked = !node.supplyLocked; // Cập nhật lạc quan nhẹ trên UI, Host sẽ chốt đồng bộ ngay
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'TOGGLE_SUPPLY_LOCK', factionId: fid, nodeCode });
    renderDirty = true;
    syncHud();
    return true;
  }
  node.supplyLocked = !node.supplyLocked;
  sessionSaveDirty = true;
  renderDirty = true;
  syncHud();
  return true;
}

function toggleAutoRearGuard(forceFactionId = null, explicitVal = null) {
  if (!state || matchEnded.value || isObserver.value) return false;
  const fid = forceFactionId || primaryMobileFid.value || 'F1';
  const f = state.factionById?.[fid];
  if (!f) return false;
  const nextVal = explicitVal !== null ? Boolean(explicitVal) : !Boolean(f.autoRearGuard !== false);
  if (!forceFactionId) autoRearGuardEnabled.value = nextVal;
  if (isOnlineGuest.value && fid === props.onlineCtx?.myFactionId && !forceFactionId) {
    f.autoRearGuard = nextVal;
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'TOGGLE_AUTO_REAR_GUARD', factionId: fid, enabled: nextVal });
    refreshCachedRegen();
    syncHud();
    showCmdToast(nextVal ? t('cb.u.autoRearOnToast') : t('cb.u.autoRearOffToast'));
    return true;
  }
  f.autoRearGuard = nextVal;
  refreshCachedRegen();
  sessionSaveDirty = true;
  syncHud();
  if (!forceFactionId) {
    showCmdToast(nextVal ? t('cb.u.autoRearOnToast') : t('cb.u.autoRearOffToast'));
  }
  return true;
}

function cycleNodeRecruitMode(nodeCode, forceFactionId = null, explicitMode = null) {
  if (!state || matchEnded.value || isObserver.value) return false;
  const fid = forceFactionId || primaryMobileFid.value || 'F1';
  const node = state.nodeByCode?.[nodeCode];
  if (!node || node.ownerId !== fid) return false;
  const cur = node.recruitMode || 'auto';
  const nextMode = explicitMode || (cur === 'auto' ? 'off' : cur === 'off' ? 'on' : 'auto');
  if (isOnlineGuest.value && fid === props.onlineCtx?.myFactionId && !forceFactionId) {
    node.recruitMode = nextMode;
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'SET_RECRUIT_MODE', factionId: fid, nodeCode, mode: nextMode });
    refreshCachedRegen();
    syncHud();
    return true;
  }
  node.recruitMode = nextMode;
  refreshCachedRegen();
  sessionSaveDirty = true;
  renderDirty = true;
  if (!forceFactionId) {
    const modeLbl = nextMode === 'auto' ? t('cb.u.recruitAuto') : nextMode === 'off' ? t('cb.u.recruitOff') : t('cb.u.recruitOn');
    spawnFloat(node.x, node.y - 54, `${node.short || node.name}: ${modeLbl}`, nextMode === 'off' ? '#fcd34d' : '#86efac');
    showCmdToast(t('cb.u.recruitModeToast', { name: node.short || node.name, mode: modeLbl }));
  }
  syncHud();
  return true;
}

function demobilizeNodeTroops(nodeCode, forceFactionId = null) {
  if (!state || matchEnded.value || isObserver.value) return false;
  const fid = forceFactionId || primaryMobileFid.value || 'F1';
  const node = state.nodeByCode?.[nodeCode];
  if (!node || node.ownerId !== fid) return false;
  const curTroops = Math.floor(Number(node.troops || 0));
  const minKeep = node.recruitPaused ? getRearGuardMinGarrison(node) : POPULATION_RULES.DEMOBILIZE_KEEP_MIN;
  if (curTroops <= minKeep) {
    if (!forceFactionId) showCmdToast(t('cb.u.demobTooFew', { min: minKeep }));
    return false;
  }
  const cut = Math.max(1, Math.floor((curTroops - minKeep) * POPULATION_RULES.DEMOBILIZE_RATIO));
  if (isOnlineGuest.value && fid === props.onlineCtx?.myFactionId && !forceFactionId) {
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'DEMOBILIZE_NODE', factionId: fid, nodeCode });
    playArenaSfx('harvest', muted.value);
    return true;
  }
  node.troops = Math.max(minKeep, curTroops - cut);
  node.units = normalizeUnitMix(node.units || createUnitMix(node.troops), node.troops);
  const popCap = Math.max(100, Number(node.populationCap || getCityPopulationCap(node)));
  const maxPopBoost = Math.round(popCap * 1.15);
  node.population = Math.min(maxPopBoost, Math.round((node.population ?? popCap * 0.6) + cut));
  node.flash = 0.42;
  refreshCachedRegen();
  sessionSaveDirty = true;
  renderDirty = true;
  playSyncSfx('harvest');
  spawnFloat(node.x, node.y - 58, `-${cut}⚔️ +${cut}👥`, '#86efac');
  if (!forceFactionId) {
    showCmdToast(t('cb.u.demobToast', { name: node.short || node.name, n: cut }));
  }
  syncHud();
  return true;
}

function runAutoSupplyTick() {
  if (!state || !autoSupplyEnabled.value || matchEnded.value || isObserver.value) return;
  const maxWagonsPerTick = 3;
  let spawned = 0;
  for (const fid of activeHumanFids.value) {
    if (spawned >= maxWagonsPerTick) break;
    const f = state.factionById?.[fid];
    if (!f || f.eliminated) continue;

    // Đánh dấu nhanh các thành đã có xe lương đồng minh đang trên đường tới
    const incomingTo = new Set();
    for (let i = 0; i < state.convoys.length; i += 1) {
      const c = state.convoys[i];
      if (c && c.isSupplyWagon && !c._dead && isAllyOwner(c.ownerId, fid)) {
        incomingTo.add(c.finalToCode || c.toCode);
      }
    }

    // Ưu tiên tiếp tế TIỀN TUYẾN (frontlineDist = 0) trước, rồi mới tới tuyến dự bị (1..2).
    // Hậu phương sâu (isDeepRear) không tự xin xe lương kéo ngược từ ngoài vào!
    const needyNodes = [];
    for (let i = 0; i < state.nodes.length; i += 1) {
      const n = state.nodes[i];
      if (!n || n.ownerId !== fid || n.isDeepRear) continue;
      if (incomingTo.has(n.code)) continue;
      const nMax = Math.max(1, Number(n.localGrainMax || (n.tier === 'KHO_LUONG' ? 2400 : 1400)));
      const nCur = Number(n.localGrain ?? 0);
      const ratio = nCur / nMax;
      // Tiền tuyến cần lương sớm hơn (< 48%), tuyến dự bị cần khi < 34%
      const threshold = (n.frontlineDist || 0) === 0 ? 0.48 : 0.34;
      if (ratio >= threshold) continue;
      needyNodes.push({ node: n, dist: Number(n.frontlineDist || 0), ratio, nMax, nCur });
    }
    needyNodes.sort((a, b) => a.dist - b.dist || a.ratio - b.ratio);

    for (let k = 0; k < needyNodes.length && spawned < maxWagonsPerTick; k += 1) {
      const { node: need, dist: needDist, ratio: needRatio } = needyNodes[k];

      // BFS gọn nhẹ tối đa 4 bước qua đất đồng minh để tìm nguồn lương từ HẬU PHƯƠNG SÂU & THÀNH TRONG ra tiền tuyến!
      let bestDonor = null;
      let bestScore = -Infinity;
      let bestGrain = 0;
      let bestIsDeepRear = false;

      const visited = new Set([need.code]);
      const queue = [{ code: need.code, hops: 0 }];
      while (queue.length) {
        const cur = queue.shift();
        if (cur.hops >= 4) continue;
        const adj = state.adjacency.get(cur.code);
        if (!adj) continue;
        for (const nbCode of adj) {
          if (visited.has(nbCode)) continue;
          const nb = state.nodeByCode[nbCode];
          if (!nb || !isAllyOwner(nb.ownerId, fid)) continue;
          visited.add(nbCode);
          const nextHops = cur.hops + 1;
          queue.push({ code: nbCode, hops: nextHops });

          // Chỉ lấy lương từ thành của CHÍNH MÌNH và chưa bị khóa vận lương
          if (nb.ownerId !== fid || nb.supplyLocked) continue;
          const nbDist = Number(nb.frontlineDist || 0);

          // TUYỆT ĐỐI KHÔNG vận lương ngược từ tiền tuyến về hậu phương (nbDist < needDist)!
          if (nbDist < needDist) continue;

          const nbMax = Math.max(1, Number(nb.localGrainMax || (nb.tier === 'KHO_LUONG' ? 2400 : 1400)));
          const nbCur = Number(nb.localGrain ?? 0);
          const nbRatio = nbCur / nbMax;

          if (nbDist > needDist) {
            // Hậu phương sâu (isDeepRear) hoặc thành trong (nbDist > needDist) vận ra ngoài:
            // Thành trong đất an toàn sẵn sàng xuất lương từ mức > 42%, tuyến dự bị từ > 55%
            const minDonorRatio = nb.isDeepRear ? 0.42 : 0.55;
            if (nbRatio <= minDonorRatio) continue;
            const isGranary = nb.tier === 'KHO_LUONG';
            // Ưu tiên tối đa hậu phương sâu (isDeepRear) -> càng sâu trong đất an toàn càng ưu tiên xuất ra trước -> Kho lương -> nhiều lương -> ít bước hơn
            const score = (nb.isDeepRear ? 1000 : 0)
              + nbDist * 180
              + (isGranary ? 140 : 0)
              + nbRatio * 120
              - nextHops * 18;
            if (score > bestScore) {
              bestScore = score;
              bestDonor = nb;
              bestGrain = nbCur;
              bestIsDeepRear = Boolean(nb.isDeepRear);
            }
          } else if (nbDist === 0 && needDist === 0 && nextHops === 1 && needRatio < 0.22) {
            // Trường hợp đặc biệt & hạn chế: CẢ 2 MẶT ĐỀU LÀ CHIẾN TRƯỜNG (cùng frontlineDist = 0)
            // Chỉ san sẻ khẩn cấp nếu thành kề cận đang rất dư lương (>= 78%) và thành kia sắp cạn (< 22%)!
            if (nbRatio < 0.78) continue;
            const score = -500 + nbRatio * 100; // Luôn xếp sau mọi nguồn từ hậu phương!
            if (score > bestScore) {
              bestScore = score;
              bestDonor = nb;
              bestGrain = nbCur;
              bestIsDeepRear = false;
            }
          }
        }
      }
      if (!bestDonor) continue;

      const donorMax = Math.max(1, Number(bestDonor.localGrainMax || (bestDonor.tier === 'KHO_LUONG' ? 2400 : 1400)));
      // Hậu phương sâu giữ lại 25% lương là đủ an toàn; tuyến dự bị giữ 42%; chiến trường 2 mặt giữ 60%
      const reserveRatio = bestIsDeepRear ? 0.25 : ((bestDonor.frontlineDist || 0) === 0 ? 0.60 : 0.42);
      const sendFraction = bestIsDeepRear ? 0.38 : ((bestDonor.frontlineDist || 0) === 0 ? 0.20 : 0.30);
      const maxSafeSend = Math.floor(bestGrain - donorMax * reserveRatio);
      const sendAmt = Math.min(maxSafeSend, Math.floor(bestGrain * sendFraction));
      if (sendAmt < SUPPLY_WAGON_RULES.MIN_GRAIN) continue;

      if (dispatchSupplyWagon(fid, bestDonor.code, need.code, sendAmt, { silent: true })) {
        incomingTo.add(need.code);
        spawned += 1;
      }
    }
  }
}

function dispatchSupplyWagon(factionId, fromCode, toCode, amount, opts = {}) {
  if (!state) return false;
  const silent = Boolean(opts?.silent);
  const fromNode = state.nodeByCode[fromCode];
  const toNode = state.nodeByCode[toCode];
  const faction = state.factionById[factionId];
  if (!fromNode || !toNode || !faction || fromCode === toCode) return false;
  if (fromNode.ownerId !== factionId || !isAllyOwner(toNode.ownerId, factionId)) return false;

  const avail = Math.max(0, Math.floor(Number(fromNode.localGrain ?? 0)));
  const sendAmt = Math.min(avail, Math.floor(Number(amount) || 0));
  if (sendAmt < SUPPLY_WAGON_RULES.MIN_GRAIN) {
    if (!silent) showCmdToast(t('cb.t.minGrain', { n: SUPPLY_WAGON_RULES.MIN_GRAIN }));
    return false;
  }

  const routeCodes = findAlliedRoadPath(fromCode, toCode, factionId, state.nodeByCode, state.adjacency, isAllyOwner);
  if (!routeCodes || routeCodes.length < 2) {
    if (!silent) showCmdToast(t('cb.t.noAllyRoad'));
    return false;
  }

  // Nếu là Guest trong trận Online/Rank: gửi lệnh lên Server/Host xử lý tập trung (tránh tạo trùng 2 xe & tránh bị snapshot ghi đè!)
  if (isOnlineGuest.value && factionId === props.onlineCtx?.myFactionId) {
    mp.sendPacket('MP_CONQUEST_CMD', {
      roomId: props.onlineCtx.roomId,
      cmd: 'SUPPLY_WAGON',
      factionId,
      fromCode,
      toCode,
      amount: sendAmt,
      silent,
    });
    if (!silent) {
      showCmdToast(t('cb.t.sentWagon', { n: sendAmt, a: fromNode.short, b: toNode.short }));
      spawnFloat(fromNode.x, fromNode.y - 44, `🐴 −${sendAmt}🌾`, '#fde047');
      playArenaSfx('march', muted.value);
    }
    return true;
  }

  fromNode.localGrain = Math.max(0, avail - sendAmt);
  faction.foodSent = (faction.foodSent || 0) + sendAmt;

  const firstHopToCode = routeCodes[1];
  const firstHopNode = state.nodeByCode[firstHopToCode];
  const waypoints = getOrientedWaypoints(fromCode, firstHopToCode);
  const nextWp = waypoints[1] || { x: firstHopNode.x, y: firstHopNode.y };
  const ek = edgeKeyOf(fromCode, firstHopToCode);
  const speed = CONQUEST_CONSTANTS.BASE_MARCH_SPEED * SUPPLY_WAGON_RULES.SPEED_MULT;

  state.convoys.push({
    id: `sw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    isSupplyWagon: true,
    ownerId: factionId,
    color: faction.color,
    isBandit: false,
    originCode: fromCode,
    spawnedAt: Number(state.elapsed || 0),
    returning: false,
    fromCode,
    toCode: firstHopToCode,
    finalToCode: toCode,
    routeCodes,
    routeIdx: 0,
    waypoints,
    wpIdx: 1,
    laneOffset: 0,
    edgeKey: ek,
    x: fromNode.x,
    y: fromNode.y,
    tx: nextWp.x,
    ty: nextWp.y,
    troops: 0,
    units: { INFANTRY: 0, ARCHER: 0, CAVALRY: 0, SIEGE: 0 },
    dominantUnit: 'INFANTRY',
    grain: sendAmt,
    maxGrain: sendAmt,
    grainUpkeepMult: 0,
    grainMoraleMult: 1,
    starving: false,
    speed,
    attackBonus: 0,
    isReinforce: true,
    general: null,
    phase: Math.random() * Math.PI * 2,
    volleyTimer: 99,
    dustTimer: 0.22,
    healedAtRelays: new Set(),
    hitShake: 0,
    hitFlash: 0,
    onWater: false,
  });

  if (!silent) {
    showCmdToast(t('cb.t.sentWagon', { n: sendAmt, a: fromNode.short, b: toNode.short }));
    spawnFloat(fromNode.x, fromNode.y - 44, `🐴 −${sendAmt}🌾`, '#fde047');
    playSyncSfx('march');
    syncHud();
    sessionSaveDirty = true;
  }
  return true;
}

function confirmSupplyModal(order) {
  const ctx = pendingSupply.value;
  if (!ctx || !order) return;
  closeSupplyModal();
  dispatchSupplyWagon(ctx.factionId, order.fromCode, order.toCode, order.amount);
}

function confirmDeployModal(order) {
  const ctx = pendingDeploy.value;
  if (!ctx) return;
  closeDeployModal();
  const cur = state.cursors[ctx.factionId];
  dispatchMarch(ctx.factionId, ctx.fromNode.code, ctx.toNode.code, ctx.initialRatio, order);
  if (cur) cur.sourceCode = null;
  syncHud();
}

function ensureStateRoadConnectivity() {
  if (!state || !Array.isArray(state.nodes) || state.nodes.length < 2) return;
  const existingKeys = new Set((state.edgeMeta || []).map((e) => e.key));
  const linkNodes = (aCode, bCode) => {
    if (!aCode || !bCode || aCode === bCode) return;
    const na = state.nodeByCode[aCode];
    const nb = state.nodeByCode[bCode];
    if (!na || !nb) return;
    if (!state.adjacency.has(aCode)) state.adjacency.set(aCode, new Set());
    if (!state.adjacency.has(bCode)) state.adjacency.set(bCode, new Set());
    state.adjacency.get(aCode).add(bCode);
    state.adjacency.get(bCode).add(aCode);
    const ek = edgeKeyOf(aCode, bCode);
    if (!existingKeys.has(ek)) {
      existingKeys.add(ek);
      state.edges.push([aCode, bCode]);
      state.edgeMeta.push({ a: aCode, b: bCode, key: ek });
      if (!state.edgeWaypoints[ek]) {
        state.edgeWaypoints[ek] = buildCurvedRoadWaypoints(na, nb, state.terrainFeatures?.mountains || [], ek.length * 17);
      }
    }
  };
  // 1. Bảo đảm mọi đường tự mở (customRoads) đều luôn tồn tại 2 chiều trong adjacency!
  for (const cr of state.customRoads || []) {
    linkNodes(cr.aCode, cr.bCode);
  }
  // 2. Dọn các liên kết mồ côi trỏ tới node đã bị xóa
  for (const [code, set] of state.adjacency.entries()) {
    if (!state.nodeByCode[code]) { state.adjacency.delete(code); continue; }
    for (const nb of Array.from(set)) {
      if (!state.nodeByCode[nb]) set.delete(nb);
    }
  }
  // 3. Kiểm định toàn đồ thị liên thông 100%: nếu bất kỳ thành nào bị tách biệt (0 đường / đảo cô lập) -> tự nối liền vào thành gần nhất!
  const getComps = () => {
    const seen = new Set();
    const comps = [];
    for (const n of state.nodes) {
      if (!n || seen.has(n.code)) continue;
      const comp = [];
      const q = [n.code];
      seen.add(n.code);
      while (q.length) {
        const u = q.shift();
        comp.push(u);
        for (const v of state.adjacency.get(u) || []) {
          if (!seen.has(v) && state.nodeByCode[v]) {
            seen.add(v);
            q.push(v);
          }
        }
      }
      comps.push(comp);
    }
    return comps;
  };
  let comps = getComps();
  let guard = 0;
  while (comps.length > 1 && ++guard < 30) {
    comps.sort((a, b) => b.length - a.length);
    const mainSet = new Set(comps[0]);
    const isolated = comps[1];
    let bestA = null; let bestB = null; let bestD = Infinity;
    for (const u of isolated) {
      const nu = state.nodeByCode[u];
      if (!nu) continue;
      for (const v of mainSet) {
        const nv = state.nodeByCode[v];
        if (!nv) continue;
        const d = Math.hypot(nu.x - nv.x, nu.y - nv.y);
        if (d < bestD) { bestD = d; bestA = u; bestB = v; }
      }
    }
    if (!bestA || !bestB) break;
    linkNodes(bestA, bestB);
    comps = getComps();
  }
}

function dispatchMarch(factionId, fromCode, toCode, ratio = 0.5, customOrder = null) {
  const fromNode = state.nodeByCode[fromCode];
  const toNode = state.nodeByCode[toCode];
  if (!fromNode || !toNode || fromCode === toCode) return false;
  if (fromNode.ownerId !== factionId) return false;

  const isBandit = factionId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID;
  // Đồng bộ chắc chắn mọi đường tự mở vào adjacency trước khi tìm đường hành quân!
  for (const cr of state.customRoads || []) {
    if (state.nodeByCode[cr.aCode] && state.nodeByCode[cr.bCode]) {
      state.adjacency.get(cr.aCode)?.add(cr.bCode);
      state.adjacency.get(cr.bCode)?.add(cr.aCode);
    }
  }
  // TÌM ĐƯỜNG THỰC TẾ DỌC THEO QUAN ĐẠO (cho phép xuyên qua nhiều thành phe mình / đồng minh, CẤM bay thẳng cắt bản đồ!)
  const routeCodes = findAlliedRoadPath(fromCode, toCode, factionId, state.nodeByCode, state.adjacency, isAllyOwner);
  if (!routeCodes || routeCodes.length < 2) {
    if (!isBandit) {
      const msg = t('cb.t.noRoad');
      spawnFloat(toNode.x, toNode.y - 36, msg, '#ffad99');
      showCmdToast(msg);
    }
    return false;
  }

  const firstHopToCode = routeCodes[1];
  const firstHopNode = state.nodeByCode[firstHopToCode] || toNode;

  if (isOnlineGuest.value && factionId === props.onlineCtx?.myFactionId) {
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'MARCH', factionId, fromCode, toCode, ratio, customOrder });
    spawnRing(fromNode.x, fromNode.y, '#ffe680', 54);
    spawnRing(toNode.x, toNode.y, '#ff9852', 46);
    const isBigOffensive = !isAllyOwner(toNode.ownerId, factionId) && (ratio >= 0.7 || (fromNode.troops * ratio) >= 40);
    playArenaSfx(isBigOffensive ? 'war_cry' : 'march', muted.value);
    return true;
  }

  const faction = isBandit ? null : state.factionById[factionId];
  if (!isBandit && !faction) return false;

  const ek = edgeKeyOf(fromCode, firstHopToCode);
  const blocker = activeEnemyBarricadeOn(ek, factionId);
  if (blocker) {
    if (!isBandit) spawnFloat(blocker.x, blocker.y - 24, t('cb.fl.blocked', { s: Math.ceil(blocker.timer) }), '#ffae70');
    return false;
  }

  if (!fromNode.units) fromNode.units = createUnitMix(fromNode.troops);
  const available = sumUnitMix(fromNode.units);
  let sentUnits;
  let remainingUnits;
  if (customOrder?.units) {
    sentUnits = {
      INFANTRY: Math.max(0, Math.min(fromNode.units.INFANTRY || 0, Math.floor(Number(customOrder.units.INFANTRY || 0)))),
      ARCHER: Math.max(0, Math.min(fromNode.units.ARCHER || 0, Math.floor(Number(customOrder.units.ARCHER || 0)))),
      CAVALRY: Math.max(0, Math.min(fromNode.units.CAVALRY || 0, Math.floor(Number(customOrder.units.CAVALRY || 0)))),
      SIEGE: Math.max(0, Math.min(fromNode.units.SIEGE || 0, Math.floor(Number(customOrder.units.SIEGE || 0)))),
    };
    remainingUnits = {
      INFANTRY: Math.max(0, (fromNode.units.INFANTRY || 0) - sentUnits.INFANTRY),
      ARCHER: Math.max(0, (fromNode.units.ARCHER || 0) - sentUnits.ARCHER),
      CAVALRY: Math.max(0, (fromNode.units.CAVALRY || 0) - sentUnits.CAVALRY),
      SIEGE: Math.max(0, (fromNode.units.SIEGE || 0) - sentUnits.SIEGE),
    };
  } else {
    const sendCountAuto = Math.min(available - 1, Math.max(1, Math.floor(available * ratio)));
    if (sendCountAuto < 1) return false;
    const split = splitUnitMix(fromNode.units, sendCountAuto);
    sentUnits = split.sent;
    remainingUnits = split.remaining;
  }
  const actualSent = sumUnitMix(sentUnits);
  const sendCount = actualSent;
  if (actualSent < 1) return false;
  fromNode.units = remainingUnits;
  fromNode.troops = sumUnitMix(remainingUnits);
  const mods = faction ? computeFactionModifiers(faction, state.nodes) : { marchSpeedPct: -0.08, attackBonus: 0 };
  const stationed = faction
    ? (faction.generals || []).filter((g) => g.stationedCode === fromCode && !g.dead && g.status === 'SAN_SANG' && !g.marchingConvoyId && !g.recovering && (g.hp ?? 1) >= (g.maxHp ?? 120) * 0.3)
    : [];

  // Chọn 1 vị Tướng trực tiếp cầm quân xuất trận (nếu người chơi chọn từ DeployModal thì tuân thủ tuyệt đối)
  const isAttackMove = !isAllyOwner(toNode.ownerId, factionId);
  let leadingGen = null;
  if (customOrder && customOrder.generalRole !== undefined) {
    if (customOrder.generalRole) {
      leadingGen = stationed.find((g) => g.role === customOrder.generalRole) || null;
    }
  } else if (faction && stationed.length > 0 && ratio >= 0.45 && sendCount >= 12) {
    const priority = isAttackMove
      ? ['DAI_TUONG', 'TIEN_PHONG', 'HAU_UNG', 'PHO_TUONG_2', 'PHO_TUONG_1', 'CHU_CONG']
      : ['PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG', 'TIEN_PHONG', 'DAI_TUONG', 'CHU_CONG'];
    for (const role of priority) {
      const picked = stationed.find((g) => g.role === role);
      if (picked) { leadingGen = picked; break; }
    }
    if (!leadingGen) leadingGen = stationed[0];
  }

  let genAtk = 0;
  let genSpd = 0;
  if (leadingGen) {
    genAtk = Number(GENERAL_GARRISON_BUFFS[leadingGen.role]?.attackBonus || 0);
    genSpd = Number(GENERAL_GARRISON_BUFFS[leadingGen.role]?.speedBonus || 0);
  } else {
    for (const g of stationed) {
      genAtk += Number(GENERAL_GARRISON_BUFFS[g.role]?.attackBonus || 0) * 0.6;
      genSpd += Number(GENERAL_GARRISON_BUFFS[g.role]?.speedBonus || 0) * 0.6;
    }
  }
  const trait = CONQUEST_NODE_TRAITS[fromNode.trait];
  const biomeSpeed = Number(state.biome?.modifiers?.marchSpeedPct || 0);
  const biomeAtk = Number(state.biome?.modifiers?.attackPct || 0);
  const unitSkillsMap = faction?.unitSkills || {};
  const generalSkills = leadingGen?.skills || [];
  const skillEff = collectSkillEffects(generalSkills, unitSkillsMap);
  const launchDayNight = computeBattleDayNight(state.elapsed || 0, state.weather?.code);
  const heroConvoyMods = evaluateConvoyHeroModifiers(leadingGen, { isNight: Boolean(launchDayNight.isNight) });
  const compSpeedMult = computeConvoySpeedMult(sentUnits, unitSkillsMap);
  const speed = CONQUEST_CONSTANTS.BASE_MARCH_SPEED * Math.max(0.5, (1 + mods.marchSpeedPct + genSpd + heroConvoyMods.speedBonus + skillEff.marchSpeedPct + Number(trait?.marchSpeedPct || 0) + biomeSpeed) * compSpeedMult);

  const neededGrain = Math.max(20, Math.round(actualSent * 1.45 * Number(heroConvoyMods.carryGrainMult || 1)));
  const curCityGrain = Math.max(0, Number(fromNode.localGrain ?? neededGrain));
  const carriedGrain = Math.min(curCityGrain, neededGrain);
  fromNode.localGrain = Math.max(0, curCityGrain - carriedGrain);
  if (faction && carriedGrain > 0) faction.foodSent = (faction.foodSent || 0) + carriedGrain;

  const waypoints = getOrientedWaypoints(fromCode, firstHopToCode);
  const nextWp = waypoints[1] || { x: firstHopNode.x, y: firstHopNode.y };
  const dx = nextWp.x - fromNode.x;
  const dy = nextWp.y - fromNode.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const perpX = -dy / len;
  const perpY = dx / len;
  let sameRoadCount = 0;
  for (let i = 0; i < state.convoys.length; i += 1) {
    if (state.convoys[i].fromCode === fromCode && state.convoys[i].toCode === firstHopToCode) sameRoadCount += 1;
  }
  const laneOffset = ((sameRoadCount % 3) - 1) * 10;
  const convoyId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  let convoyGeneral = null;
  if (leadingGen) {
    leadingGen.marchingConvoyId = convoyId;
    leadingGen.stationedCode = null;
    convoyGeneral = {
      role: leadingGen.role,
      heroId: leadingGen.heroId || null,
      archetype: leadingGen.archetype || null,
      portrait: leadingGen.portrait || null,
      isApprentice: Boolean(leadingGen.isApprentice || isApprenticeHero(leadingGen.heroId)),
      rarity: leadingGen.rarity || null,
      stars: Number(leadingGen.stars || 1),
      weaponLv: Number(leadingGen.weaponLv || 1),
      armorLv: Number(leadingGen.armorLv || 1),
      relicLv: Number(leadingGen.relicLv || 1),
      attack: Number(leadingGen.attack || 65),
      defense: Number(leadingGen.defense || 65),
      speed: Number(leadingGen.speed || 65),
      leadership: Number(leadingGen.leadership || 70),
      name: leadingGen.name,
      hp: Math.round(leadingGen.hp ?? leadingGen.maxHp ?? 120),
      maxHp: Math.round(leadingGen.maxHp ?? 120),
      recovering: false,
    };
    refreshStationedIcons();
    const gProf = GENERAL_GARRISON_BUFFS[leadingGen.role];
    const archIcon = leadingGen.heroId ? getHeroArchetype(leadingGen.heroId).icon : (gProf?.auraTag || '⚔️');
    spawnFloat(fromNode.x, fromNode.y - 54, t('cb.fl.genMarch', { i: archIcon, n: leadingGen.name }), '#ffe585');
  }

  state.convoys.push({
    id: convoyId,
    ownerId: factionId,
    color: isBandit ? '#b88635' : faction.color,
    isBandit,
    originCode: fromCode,
    spawnedAt: Number(state.elapsed || 0),
    returning: false,
    fromCode,
    toCode: firstHopToCode,
    finalToCode: toCode,
    routeCodes,
    routeIdx: 0,
    waypoints,
    wpIdx: 1,
    laneOffset,
    edgeKey: ek,
    x: fromNode.x + perpX * laneOffset,
    y: fromNode.y + perpY * laneOffset,
    tx: nextWp.x,
    ty: nextWp.y,
    troops: actualSent,
    units: sentUnits,
    dominantUnit: getDominantUnitType(sentUnits),
    unitSkills: unitSkillsMap,
    generalSkills,
    grain: carriedGrain,
    maxGrain: neededGrain,
    grainUpkeepMult: Number(skillEff.grainUpkeepMult || 1) * Number(heroConvoyMods.grainUpkeepMult || 1) * Number(faction?.lineupGrainUpkeepMult || 1),
    minStarveMorale: heroConvoyMods.minStarveMorale || 0.72,
    rangedMitMult: heroConvoyMods.rangedMitMult || 1,
    fireDamageTakenMult: heroConvoyMods.fireDamageTakenMult || 1,
    grainMoraleMult: carriedGrain > 0 ? 1 : (heroConvoyMods.minStarveMorale || 0.72),
    starving: carriedGrain <= 0,
    starveFrac: 0,
    starveWarnCd: 0,
    speed,
    attackBonus: mods.attackBonus + genAtk + Number(trait?.attackBonus || 0) + biomeAtk + (state.isNavalMode && state.edgeSeaFlags?.[ek] && !faction?.isAi && selectedShipType.value === 'LAU_THUYEN' ? 0.3 : 0),
    shipType: state.isNavalMode && state.edgeSeaFlags?.[ek] ? (!faction?.isAi ? selectedShipType.value : (actualSent >= 50 ? 'LAU_THUYEN' : 'MONG_XUNG')) : null,
    isFireShip: Boolean(state.isNavalMode && state.edgeSeaFlags?.[ek] && !faction?.isAi && selectedShipType.value === 'HOA_THUYEN' && !isAllyOwner(toNode.ownerId, factionId)),
    isReinforce: isAllyOwner(toNode.ownerId, factionId),
    general: convoyGeneral,
    marchHealFrac: 0,
    skirmishCd: 0.7,
    healedAtRelays: new Set(),
    phase: Math.random() * Math.PI * 2,
    volleyTimer: 0.15,
    dustTimer: 0.18,
    hitShake: 0,
    hitFlash: 0,
    onWater: false,
  });
  if (!isBandit) {
    const isBigAssault = !isAllyOwner(toNode.ownerId, factionId) && (actualSent >= 40 || Boolean(convoyGeneral));
    playSyncSfx(isBigAssault ? 'war_cry' : 'march');
    if (routeCodes.length > 2) {
      showCmdToast(t('cb.t.thruAlly', { n: routeCodes.length - 2, d: toNode.short }));
    }
    sessionSaveDirty = true;
  }
  return true;
}

function useTacticalItem(factionId, preferredIndex = 0) {
  const faction = state.factionById[factionId];
  if (!faction || faction.eliminated || !faction.items?.length) {
    const curNode = state.nodeByCode[state.cursors[factionId]?.focusCode];
    if (curNode) spawnFloat(curNode.x, curNode.y - 36, t('cb.fl.noItem'), '#ffd88a');
    showCmdToast(t('cb.t.noItem'));
    return false;
  }

  const idx = Math.min(preferredIndex, faction.items.length - 1);
  const item = faction.items[idx];
  const cur = state.cursors[factionId];
  const focusNode = state.nodeByCode[cur?.focusCode] || state.nodes.find((n) => n.ownerId === factionId);
  if (!focusNode) return false;

  if (item.code === 'CHAN_DUONG') {
    let aNode = null;
    let bNode = null;
    if (cur?.sourceCode && state.adjacency.get(cur.sourceCode)?.has(focusNode.code)) {
      aNode = state.nodeByCode[cur.sourceCode];
      bNode = focusNode;
    } else {
      const incomingEnemy = state.convoys.find((c) => c.ownerId !== factionId && (c.toCode === focusNode.code || c.fromCode === focusNode.code));
      if (incomingEnemy) {
        aNode = state.nodeByCode[incomingEnemy.fromCode];
        bNode = state.nodeByCode[incomingEnemy.toCode];
      } else {
        const neighbors = Array.from(state.adjacency.get(focusNode.code) || []).map((c) => state.nodeByCode[c]).filter(Boolean);
        const enemyNeighbor = neighbors.find((n) => n.ownerId !== factionId) || neighbors[0];
        if (enemyNeighbor) { aNode = focusNode; bNode = enemyNeighbor; }
      }
    }

    if (!aNode || !bNode) {
      spawnFloat(focusNode.x, focusNode.y - 36, t('cb.fl.noRoadBar'), '#ffad99');
      return false;
    }

    const ek = edgeKeyOf(aNode.code, bNode.code);
    const mx = (aNode.x + bNode.x) / 2;
    const my = (aNode.y + bNode.y) / 2;
    const angle = Math.atan2(bNode.y - aNode.y, bNode.x - aNode.x);

    state.barricades.push({
      id: `${Date.now()}-${Math.random()}`,
      edgeKey: ek,
      aCode: aNode.code,
      bCode: bNode.code,
      x: mx,
      y: my,
      angle,
      ownerId: factionId,
      color: faction.color,
      hp: CONQUEST_TACTICAL_ITEMS.CHAN_DUONG.hp,
      maxHp: CONQUEST_TACTICAL_ITEMS.CHAN_DUONG.hp,
      timer: CONQUEST_TACTICAL_ITEMS.CHAN_DUONG.duration,
    });
    faction.items.splice(idx, 1);
    spawnRing(mx, my, '#ffbe55', 70);
    spawnParticles(mx, my, '#d9a452', 14);
    spawnFloat(mx, my - 26, t('cb.fl.bar', { f: faction.baseName }), '#ffe27a');
    pushFeed(t('cb.f.bar', { f: faction.baseName, a: aNode.short, b: bNode.short }));
    playArenaSfx('shield', muted.value);
    syncHud();
    return true;
  }

  if (item.code === 'HOA_CONG') {
    let burnedTotal = 0;
    const radius = CONQUEST_TACTICAL_ITEMS.HOA_CONG.radius;
    for (let i = state.convoys.length - 1; i >= 0; i -= 1) {
      const c = state.convoys[i];
      if (isAllyOwner(c.ownerId, factionId)) continue;
      if (Math.hypot(c.x - focusNode.x, c.y - focusNode.y) <= radius) {
        const fireMit = Number(c.fireDamageTakenMult ?? 1);
        const dmg = Math.max(1, Math.ceil(c.troops * CONQUEST_TACTICAL_ITEMS.HOA_CONG.damagePct * fireMit));
        c.troops -= dmg;
        burnedTotal += dmg;
        spawnParticles(c.x, c.y, fireMit < 0.9 ? '#6ee7b7' : '#ff7b29', 12);
        spawnSmoke(c.x, c.y, 3);
        if (fireMit < 0.9) spawnFloat(c.x, c.y - 30, `💧 Dập Hỏa -${Math.round((1 - fireMit) * 100)}%`, '#6ee7b7');
        if (c.troops <= 0) state.convoys.splice(i, 1);
      }
    }
    faction.items.splice(idx, 1);
    faction.enemyTroopsDefeated += burnedTotal;
    spawnRing(focusNode.x, focusNode.y, '#ff6d2e', radius);
    spawnFloat(focusNode.x, focusNode.y - 44, t('cb.fl.fire', { n: burnedTotal }), '#ffae66');
    pushFeed(t('cb.f.fire', { f: faction.baseName, c: focusNode.name, n: burnedTotal }));
    playSyncSfx('bomb');
    syncHud();
    return true;
  }

  if (item.code === 'THAN_TOC') {
    faction.speedBoostTimer = CONQUEST_TACTICAL_ITEMS.THAN_TOC.duration;
    faction.items.splice(idx, 1);
    spawnRing(focusNode.x, focusNode.y, '#ffe470', 110);
    spawnFloat(focusNode.x, focusNode.y - 44, t('cb.fl.rapid'), '#fff09c');
    pushFeed(t('cb.f.rapid', { f: faction.baseName }));
    playSyncSfx('war_cry');
    syncHud();
    return true;
  }

  if (item.code === 'LUONG_KHO') {
    const spec = CONQUEST_TACTICAL_ITEMS.LUONG_KHO;
    const myCities = state.nodes.filter((n) => n.ownerId === factionId);
    const targetCity = (focusNode.ownerId === factionId ? focusNode : null)
      || myCities.sort((a, b) => (a.localGrain || 0) - (b.localGrain || 0))[0];
    if (!targetCity) return false;
    const cap = Number(targetCity.localGrainMax || (targetCity.tier === 'KHO_LUONG' ? 2400 : 1400));
    targetCity.localGrain = Math.min(cap, Number(targetCity.localGrain || 0) + spec.localGrainGain);
    faction.grain = Math.min(GRAIN_LOGISTICS_RULES.MAX_GRAIN, Number(faction.grain || 0) + spec.factionGrainGain);
    faction.items.splice(idx, 1);
    spawnRing(targetCity.x, targetCity.y, '#86efac', 95);
    spawnParticles(targetCity.x, targetCity.y, '#fde047', 14);
    spawnFloat(targetCity.x, targetCity.y - 44, `🎒 +${spec.localGrainGain}🌾 ${targetCity.short}`, '#bbf7d0');
    pushFeed(`🎒 ${faction.baseName} phát Lương Khô Cấp Cứu (+${spec.localGrainGain}🌾) cho ${targetCity.name}!`);
    playArenaSfx('harvest', muted.value);
    syncHud();
    return true;
  }

  if (item.code === 'XUNG_XA') {
    const spec = CONQUEST_TACTICAL_ITEMS.XUNG_XA;
    let enemyNode = (focusNode.ownerId && !isAllyOwner(focusNode.ownerId, factionId)) ? focusNode : null;
    if (!enemyNode) {
      let bestDist = Infinity;
      for (let i = 0; i < state.nodes.length; i += 1) {
        const n = state.nodes[i];
        if (!n.ownerId || isAllyOwner(n.ownerId, factionId)) continue;
        const d = Math.hypot(n.x - focusNode.x, n.y - focusNode.y);
        if (d < bestDist) { bestDist = d; enemyNode = n; }
      }
    }
    if (!enemyNode) return false;
    const maxWall = Number(enemyNode.wallMaxHp || 60);
    const dmg = Math.max(spec.wallDamageMin, Math.round(maxWall * spec.wallDamagePct));
    enemyNode.wallHp = Math.max(0, Number(enemyNode.wallHp ?? maxWall) - dmg);
    enemyNode.turretCd = Math.max(enemyNode.turretCd || 0, spec.stunSec);
    enemyNode.siegeShake = 0.5;
    faction.items.splice(idx, 1);
    spawnRing(enemyNode.x, enemyNode.y, '#f97316', 105);
    spawnParticles(enemyNode.x, enemyNode.y, '#d6b48a', 18);
    spawnSmoke(enemyNode.x, enemyNode.y, 4);
    spawnFloat(enemyNode.x, enemyNode.y - 44, `🪵 -${dmg}🧱 ${enemyNode.short}!`, '#fdba74');
    pushFeed(`🪵 ${faction.baseName} đẩy Xung Xa phá ${dmg} độ bền tường thành ${enemyNode.name}!`);
    playSyncSfx('siege_ram');
    syncHud();
    return true;
  }

  if (item.code === 'GIA_CO_TUONG') {
    const spec = CONQUEST_TACTICAL_ITEMS.GIA_CO_TUONG;
    const myCities = state.nodes.filter((n) => n.ownerId === factionId);
    const targetCity = (focusNode.ownerId === factionId ? focusNode : null)
      || myCities.sort((a, b) => ((a.wallHp ?? a.wallMaxHp ?? 60) / Math.max(1, a.wallMaxHp || 60)) - ((b.wallHp ?? b.wallMaxHp ?? 60) / Math.max(1, b.wallMaxHp || 60)))[0];
    if (!targetCity) return false;
    const maxWall = Number(targetCity.wallMaxHp || 60);
    const heal = Math.round(maxWall * spec.wallHealPct);
    targetCity.wallHp = Math.min(maxWall, Number(targetCity.wallHp ?? maxWall) + heal);
    if (!targetCity.units) targetCity.units = createUnitMix(targetCity.troops);
    targetCity.units.INFANTRY = (targetCity.units.INFANTRY || 0) + spec.militiaBonus;
    targetCity.troops = sumUnitMix(targetCity.units);
    faction.items.splice(idx, 1);
    spawnRing(targetCity.x, targetCity.y, '#60a5fa', 95);
    spawnParticles(targetCity.x, targetCity.y, '#93c5fd', 14);
    spawnFloat(targetCity.x, targetCity.y - 44, `🧱 +${heal} tường · +${spec.militiaBonus}⚔`, '#bfdbfe');
    pushFeed(`🧱 ${faction.baseName} gia cố tường ${targetCity.name} (+${heal}🧱) & huy động +${spec.militiaBonus} nghĩa dũng!`);
    playArenaSfx('shield', muted.value);
    syncHud();
    return true;
  }

  if (item.code === 'THAM_MA') {
    const spec = CONQUEST_TACTICAL_ITEMS.THAM_MA;
    const until = (state.elapsed || 0) + spec.duration;
    let revealedCount = 0;
    for (let i = 0; i < state.nodes.length; i += 1) {
      const n = state.nodes[i];
      if (isAllyOwner(n.ownerId, factionId)) continue;
      if (Math.hypot(n.x - focusNode.x, n.y - focusNode.y) <= spec.radius) {
        const memKey = `${factionId}::${n.code}`;
        state.intelMemory[memKey] = {
          revealUntil: Math.max(state.intelMemory[memKey]?.revealUntil || 0, until),
          reason: 'SCOUT',
          overwhelmCdUntil: state.intelMemory[memKey]?.overwhelmCdUntil || 0,
        };
        revealedCount += 1;
      }
    }
    for (let i = 0; i < (state.ambushCannons || []).length; i += 1) {
      const ac = state.ambushCannons[i];
      if (isAllyOwner(ac.ownerId, factionId)) continue;
      if (Math.hypot(ac.x - focusNode.x, ac.y - focusNode.y) <= spec.radius) {
        ac.revealedTimer = Math.max(ac.revealedTimer || 0, spec.duration);
        revealedCount += 1;
      }
    }
    faction.items.splice(idx, 1);
    lastVisEvalAt = -1;
    spawnRing(focusNode.x, focusNode.y, '#38bdf8', spec.radius * 0.65);
    spawnFloat(focusNode.x, focusNode.y - 44, `🐎 Trinh sát lộ ${revealedCount} mục tiêu (${spec.duration}s)`, '#bae6fd');
    pushFeed(`🐎 ${faction.baseName} tung Đội Thám Mã trinh sát khu vực ${focusNode.name}, phát hiện ${revealedCount} mục tiêu địch!`);
    playArenaSfx('drum', muted.value);
    syncHud();
    return true;
  }

  return false;
}

function massRally(factionId, targetCode) {
  const target = state.nodeByCode[targetCode];
  if (!target) return;
  const neighbors = Array.from(state.adjacency.get(targetCode) || []);
  let sent = 0;
  for (const code of neighbors) {
    const n = state.nodeByCode[code];
    if (n && n.ownerId === factionId && n.troops >= 6) {
      if (dispatchMarch(factionId, code, targetCode, 0.55)) sent += 1;
    }
  }
  if (sent > 0) {
    spawnFloat(target.x, target.y - 44, t('cb.fl.rally', { n: sent }), '#ffe59c');
    pushFeed(t('cb.f.rally', { f: state.factionById[factionId]?.baseName, n: sent, c: target.name }));
    playSyncSfx('war_cry');
  } else {
    spawnFloat(target.x, target.y - 40, t('cb.fl.rallyNeed'), '#ffad99');
  }
}

function buildCustomRoad(factionId) {
  const faction = state.factionById[factionId];
  if (!faction || faction.eliminated) return false;
  const cur = state.cursors[factionId];
  let fromNode = cur?.sourceCode ? state.nodeByCode[cur.sourceCode] : null;
  let toNode = cur?.focusCode ? state.nodeByCode[cur.focusCode] : null;

  if (!fromNode || fromNode.ownerId !== factionId || !toNode || fromNode.code === toNode.code) {
    const minCost = ENGINEERING_RULES.CONQUEST.ROAD_TROOP_COST;
    const ownedRich = state.nodes.filter((n) => n.ownerId === factionId).sort((a, b) => b.troops - a.troops);
    fromNode = (toNode && toNode.ownerId === factionId && toNode.troops >= minCost + 1)
      ? toNode
      : ownedRich[0];
    if (!fromNode) return false;
    const candidates = state.nodes
      .filter((n) => n.code !== fromNode.code && !state.adjacency.get(fromNode.code)?.has(n.code))
      .map((n) => ({ n, d: Math.hypot(n.x - fromNode.x, n.y - fromNode.y) }))
      .filter((x) => x.d <= ENGINEERING_RULES.CONQUEST.ROAD_MAX_DISTANCE)
      .sort((a, b) => (a.n.ownerId !== factionId ? -160 : 0) + a.d - ((b.n.ownerId !== factionId ? -160 : 0) + b.d));
    toNode = candidates[0]?.n || null;
  }

  const check = canBuildCustomRoad({
    fromNode,
    toNode,
    factionId,
    adjacency: state.adjacency,
    existingCustomRoads: faction.customRoadsBuilt || 0,
    biome: state.biome,
  });
  if (!check.ok) {
    if (fromNode) spawnFloat(fromNode.x, fromNode.y - 38, `⚠ ${check.reason}`, '#ffad99');
    showCmdToast(`🛤️ ${check.reason}`);
    return false;
  }

  const key = edgeKeyOf(fromNode.code, toNode.code);
  if (state.roadProjects.some((rp) => rp.key === key)) {
    spawnFloat(fromNode.x, fromNode.y - 38, t('cb.fl.roadBusy'), '#ffd98a');
    showCmdToast(t('cb.t.roadBusy'));
    return false;
  }

  const fMods = computeFactionModifiers(faction, state.nodes);
  const finalCost = Math.max(10, Math.round(check.cost * (1 - Number(fMods.buildDiscountPct || 0))));
  fromNode.troops = Math.max(1, fromNode.troops - finalCost);
  faction.customRoadsBuilt = (faction.customRoadsBuilt || 0) + 1;
  state.roadProjects.push({
    id: `${Date.now()}-${Math.random()}`,
    key,
    aCode: fromNode.code,
    bCode: toNode.code,
    ownerId: factionId,
    color: faction.color,
    progress: 0,
    duration: check.buildTime,
  });
  if (cur) cur.sourceCode = null;
  spawnParticles((fromNode.x + toNode.x) / 2, (fromNode.y + toNode.y) / 2, '#f5d27a', 12);
  spawnFloat((fromNode.x + toNode.x) / 2, (fromNode.y + toNode.y) / 2 - 22, t('cb.fl.roadBuild', { c: finalCost, s: check.buildTime }), '#ffe48f');
  pushFeed(t('cb.f.roadBuild', { f: faction.baseName, c: finalCost, a: fromNode.short, b: toNode.short }));
  showCmdToast(t('cb.t.roadBuild', { a: fromNode.short, b: toNode.short, s: check.buildTime }));
  playSyncSfx('build');
  return true;
}

function buildTempCamp(factionId) {
  const faction = state.factionById[factionId];
  if (!faction || faction.eliminated) return false;
  const cur = state.cursors[factionId];
  const focusNode = cur?.focusCode ? state.nodeByCode[cur.focusCode] : null;
  const minNeed = ENGINEERING_RULES.CONQUEST.CAMP_MIN_SOURCE_TROOPS;
  const ownedRich = state.nodes.filter((n) => n.ownerId === factionId).sort((a, b) => b.troops - a.troops);
  let sourceNode = (cur?.sourceCode && state.nodeByCode[cur.sourceCode]?.ownerId === factionId)
    ? state.nodeByCode[cur.sourceCode]
    : (focusNode?.ownerId === factionId ? focusNode : ownedRich[0]);
  if (sourceNode && sourceNode.troops < minNeed && ownedRich[0] && ownedRich[0].troops >= minNeed) {
    sourceNode = ownedRich[0];
  }

  const existingTempCamps = state.nodes.filter((n) => n.ownerId === factionId && n.tier === 'DOANH_TRAI_TAM').length;
  const check = canBuildTempCamp({ sourceNode, factionId, existingTempCamps, biome: state.biome });
  if (!check.ok) {
    if (sourceNode) spawnFloat(sourceNode.x, sourceNode.y - 38, `⚠ ${check.reason}`, '#ffad99');
    showCmdToast(`🏕️ ${check.reason}`);
    return false;
  }

  let aimX = W * 0.5;
  let aimY = H * 0.5;
  if (focusNode && focusNode.code !== sourceNode.code) {
    aimX = focusNode.x;
    aimY = focusNode.y;
  } else {
    const enemy = state.nodes.find((n) => n.ownerId && n.ownerId !== factionId && n.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID);
    if (enemy) { aimX = enemy.x; aimY = enemy.y; }
  }
  const dx = aimX - sourceNode.x;
  const dy = aimY - sourceNode.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const step = Math.min(390, Math.max(240, dist * 0.42));
  let cx = Math.max(220, Math.min(W - 220, sourceNode.x + (dx / dist) * step));
  let cy = Math.max(200, Math.min(H - 180, sourceNode.y + (dy / dist) * step));

  for (let tries = 0; tries < 6; tries += 1) {
    const clash = state.nodes.find((n) => Math.hypot(n.x - cx, n.y - cy) < 210);
    if (!clash) break;
    const ang = tries * 1.05 + 0.6;
    cx = Math.max(220, Math.min(W - 220, cx + Math.cos(ang) * 140));
    cy = Math.max(200, Math.min(H - 180, cy + Math.sin(ang) * 140));
  }

  const fMods = computeFactionModifiers(faction, state.nodes);
  const finalCost = Math.max(14, Math.round(check.cost * (1 - Number(fMods.buildDiscountPct || 0))));
  sourceNode.troops = Math.max(1, sourceNode.troops - finalCost);
  state.campSeq += 1;
  const campCode = `CAMP_${factionId}_${state.campSeq}`;
  const campNode = {
    code: campCode,
    name: t('cb.campName', { f: faction.baseName, n: state.campSeq }),
    short: t('cb.campShort', { n: state.campSeq }),
    regionCode: faction.regionCode,
    regionName: faction.baseName,
    tier: 'DOANH_TRAI_TAM',
    trait: 'QUAN_AI',
    terrain: 'DONG_BANG',
    x: cx,
    y: cy,
    ownerId: factionId,
    troops: check.initialTroops,
    troopFrac: 0,
    wallHp: CITY_TIER_RULES.DOANH_TRAI_TAM.wallMaxHp || 45,
    wallMaxHp: CITY_TIER_RULES.DOANH_TRAI_TAM.wallMaxHp || 45,
    wallRegenDelay: 0,
    wounded: 0,
    woundedFrac: 0,
    cachedRegen: ENGINEERING_RULES.CONQUEST.CAMP_REGEN_PER_SEC,
    tempTimer: check.duration,
    tempMax: check.duration,
    huntBuff: null,
    farmedOnce: false,
    pulse: 0,
    flash: 0.25,
    siegeShake: 0,
    stationedIcons: '',
  };
  measureAndCacheNodeLabel(campNode);

  state.nodes.push(campNode);
  state.nodeByCode[campCode] = campNode;
  state.adjacency.set(campCode, new Set());

  const nearest = state.nodes
    .filter((n) => n.code !== campCode)
    .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
  const linkTargets = [sourceNode, ...nearest.filter((n) => n.code !== sourceNode.code).slice(0, 2)];
  for (const lt of linkTargets) {
    const k = edgeKeyOf(campCode, lt.code);
    state.adjacency.get(campCode).add(lt.code);
    state.adjacency.get(lt.code).add(campCode);
    state.edges.push([campCode, lt.code]);
    state.edgeMeta.push({ a: campCode, b: lt.code, key: k });
    state.edgeWaypoints[k] = buildCurvedRoadWaypoints(campNode, lt, state.terrainFeatures?.mountains || [], campCode.length * 13);
    state.customRoads.push({ key: k, aCode: campCode, bCode: lt.code, ownerId: factionId, color: faction.color, isCampLink: true });
  }

  if (cur) { cur.sourceCode = null; cur.focusCode = campCode; }
  spawnRing(cx, cy, faction.color, 85);
  spawnParticles(cx, cy, '#ffe085', 16);
  spawnFloat(cx, cy - 36, t('cb.fl.camp', { s: check.duration }), '#ffe68c');
  pushFeed(t('cb.f.camp', { f: faction.baseName, c: campNode.name, src: sourceNode.short, s: check.duration }));
  showCmdToast(t('cb.t.camp', { c: campNode.short, src: sourceNode.short }));
  playSyncSfx('build');
  refreshCachedRegen();
  syncHud();
  return true;
}

function dismantleTempCamp(campNode, evacuated = true) {
  const code = campNode.code;
  const ownerId = campNode.ownerId;
  if (evacuated && ownerId && campNode.troops >= 1) {
    const safe = state.nodes
      .filter((n) => n.ownerId === ownerId && n.code !== code && n.tier !== 'DOANH_TRAI_TAM')
      .sort((a, b) => Math.hypot(a.x - campNode.x, a.y - campNode.y) - Math.hypot(b.x - campNode.x, b.y - campNode.y))[0];
    if (safe) {
      const f = state.factionById[ownerId];
      state.convoys.push({
        id: `${Date.now()}-${Math.random()}`,
        ownerId,
        color: f?.color || '#ffe49e',
        isBandit: false,
        fromCode: code,
        toCode: safe.code,
        edgeKey: edgeKeyOf(code, safe.code),
        x: campNode.x,
        y: campNode.y,
        tx: safe.x,
        ty: safe.y,
        troops: Math.floor(campNode.troops),
        units: campNode.units ? { ...campNode.units } : createUnitMix(Math.floor(campNode.troops)),
        speed: CONQUEST_CONSTANTS.BASE_MARCH_SPEED * 1.25,
        attackBonus: 0,
        isReinforce: true,
        healedAtRelays: new Set(),
        phase: 0,
        volleyTimer: 1,
        dustTimer: 0.2,
      });
      spawnFloat(campNode.x, campNode.y - 28, t('cb.fl.campExp', { n: Math.floor(campNode.troops), d: safe.short }), '#9cf5bd');
      pushFeed(t('cb.f.campExp', { c: campNode.name, n: Math.floor(campNode.troops), d: safe.name }));
    }
  }
  const f = ownerId ? state.factionById[ownerId] : null;
  if (f) for (const g of f.generals || []) if (g.stationedCode === code) g.stationedCode = null;
  refreshStationedIcons();

  const idx = state.nodes.findIndex((n) => n.code === code);
  if (idx >= 0) state.nodes.splice(idx, 1);
  delete state.nodeByCode[code];
  for (const nb of state.adjacency.get(code) || []) state.adjacency.get(nb)?.delete(code);
  state.adjacency.delete(code);
  state.edges = state.edges.filter(([a, b]) => a !== code && b !== code);
  state.edgeMeta = state.edgeMeta.filter((e) => e.a !== code && e.b !== code);
  state.customRoads = state.customRoads.filter((r) => r.aCode !== code && r.bCode !== code);
  state.ambushCannons = state.ambushCannons.filter((ac) => ac.aCode !== code && ac.bCode !== code);
  state.archerTowers = (state.archerTowers || []).filter((tw) => tw.aCode !== code && tw.bCode !== code);
  for (const fid of ['F1', 'F2']) {
    if (state.cursors[fid]?.focusCode === code) state.cursors[fid].focusCode = state.nodes[0]?.code;
    if (state.cursors[fid]?.sourceCode === code) state.cursors[fid].sourceCode = null;
  }
  ensureStateRoadConnectivity();
  spawnSmoke(campNode.x, campNode.y, 4);
}

function buildAmbushCannon(factionId) {
  const faction = state.factionById[factionId];
  if (!faction || faction.eliminated) return false;
  const cur = state.cursors[factionId];
  const focusNode = cur?.focusCode ? state.nodeByCode[cur.focusCode] : null;
  const minNeed = ENGINEERING_RULES.CONQUEST.CANNON_MIN_SOURCE_TROOPS;
  const ownedRich = state.nodes.filter((n) => n.ownerId === factionId).sort((a, b) => b.troops - a.troops);
  let sourceNode = (cur?.sourceCode && state.nodeByCode[cur.sourceCode]?.ownerId === factionId)
    ? state.nodeByCode[cur.sourceCode]
    : (focusNode?.ownerId === factionId ? focusNode : ownedRich[0]);
  if (sourceNode && sourceNode.troops < minNeed && ownedRich[0] && ownedRich[0].troops >= minNeed) {
    sourceNode = ownedRich[0];
  }

  if (!sourceNode) return false;

  let targetNode = null;
  if (focusNode && focusNode.code !== sourceNode.code && state.adjacency.get(sourceNode.code)?.has(focusNode.code)) {
    targetNode = focusNode;
  } else {
    const nbs = Array.from(state.adjacency.get(sourceNode.code) || [])
      .map((c) => state.nodeByCode[c])
      .filter(Boolean);
    targetNode = nbs.find((n) => n.ownerId && !isAllyOwner(n.ownerId, factionId))
      || nbs.find((n) => !n.ownerId)
      || nbs[0]
      || null;
  }

  const ek = targetNode ? edgeKeyOf(sourceNode.code, targetNode.code) : '';
  const existingCannons = state.ambushCannons.filter((c) => c.ownerId === factionId).length;
  const existingCannonOnEdge = Boolean(ek && state.ambushCannons.some((c) => c.ownerId === factionId && c.edgeKey === ek));

  const check = canBuildAmbushCannon({
    fromNode: sourceNode,
    toNode: targetNode,
    factionId,
    adjacency: state.adjacency,
    existingCannons,
    existingCannonOnEdge,
    biome: state.biome,
  });
  if (!check.ok) {
    spawnFloat(sourceNode.x, sourceNode.y - 38, `⚠ ${check.reason}`, '#ffad99');
    showCmdToast(`💣 ${check.reason}`);
    return false;
  }

  const fMods = computeFactionModifiers(faction, state.nodes);
  const finalCost = Math.max(12, Math.round(check.cost * (1 - Number(fMods.buildDiscountPct || 0))));
  sourceNode.troops = Math.max(1, sourceNode.troops - finalCost);
  const dx = targetNode.x - sourceNode.x;
  const dy = targetNode.y - sourceNode.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / dist;
  const ny = dx / dist;
  // Đặt ụ pháo ẩn ngay sát mép tuyến quan đạo (45% quãng đường, lệch 48px sang lề cỏ/bụi cây mai phục!)
  const sideSign = existingCannons % 2 === 0 ? 1 : -1;
  const px = Math.max(160, Math.min(W - 160, sourceNode.x + dx * 0.45 + nx * 48 * sideSign));
  const py = Math.max(150, Math.min(H - 150, sourceNode.y + dy * 0.45 + ny * 48 * sideSign));

  state.ambushCannons.push({
    id: `ac-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownerId: factionId,
    color: faction.color,
    edgeKey: ek,
    aCode: sourceNode.code,
    bCode: targetNode.code,
    x: px,
    y: py,
    angle: Math.atan2(dy, dx),
    recoil: 0,
    hitShake: 0,
    cd: 0.45,
    revealedTimer: 0,
    hp: check.hp,
    maxHp: check.hp,
    timer: check.duration,
    maxTimer: check.duration,
    range: check.range,
    interval: check.interval,
    damage: check.damage,
    splashRadius: check.splashRadius,
  });
  if (cur) cur.sourceCode = null;
  spawnRing(px, py, '#ffbe55', 86);
  spawnParticles(px, py, '#88b86a', 12, 0.9);
  spawnFloat(px, py - 34, t('cb.fl.can', { c: finalCost, r: check.range, s: check.duration }), '#ffe278');
  pushFeed(t('cb.f.can', { f: faction.baseName, a: sourceNode.short, b: targetNode.short, r: check.range, s: check.duration }));
  showCmdToast(t('cb.t.can', { a: sourceNode.short, b: targetNode.short }));
  playSyncSfx('build');
  syncHud();
  return true;
}

function buildArcherTower(factionId, customPoint = null) {
  const faction = state.factionById[factionId];
  if (!faction || faction.eliminated) return false;
  const cur = state.cursors[factionId];
  const focusNode = cur?.focusCode ? state.nodeByCode[cur.focusCode] : null;
  const minNeed = ENGINEERING_RULES.CONQUEST.TOWER_MIN_SOURCE_TROOPS;
  const ownedRich = state.nodes.filter((n) => n.ownerId === factionId).sort((a, b) => b.troops - a.troops);

  let sourceNode = null;
  let targetNode = null;
  if (customPoint?.fromCode && customPoint?.toCode) {
    const aN = state.nodeByCode[customPoint.fromCode];
    const bN = state.nodeByCode[customPoint.toCode];
    if (aN?.ownerId === factionId && bN) {
      sourceNode = aN;
      targetNode = bN;
    } else if (bN?.ownerId === factionId && aN) {
      sourceNode = bN;
      targetNode = aN;
    }
  }
  if (!sourceNode) {
    sourceNode = (cur?.sourceCode && state.nodeByCode[cur.sourceCode]?.ownerId === factionId)
      ? state.nodeByCode[cur.sourceCode]
      : (focusNode?.ownerId === factionId ? focusNode : ownedRich[0]);
    if (sourceNode && sourceNode.troops < minNeed && ownedRich[0] && ownedRich[0].troops >= minNeed) {
      sourceNode = ownedRich[0];
    }
    if (!sourceNode) return false;
    if (focusNode && focusNode.code !== sourceNode.code && state.adjacency.get(sourceNode.code)?.has(focusNode.code)) {
      targetNode = focusNode;
    } else {
      const nbs = Array.from(state.adjacency.get(sourceNode.code) || [])
        .map((c) => state.nodeByCode[c])
        .filter(Boolean);
      targetNode = nbs.find((n) => n.ownerId && !isAllyOwner(n.ownerId, factionId))
        || nbs.find((n) => !n.ownerId)
        || nbs[0]
        || null;
    }
  }
  if (!sourceNode || !targetNode) return false;

  const ek = edgeKeyOf(sourceNode.code, targetNode.code);
  const towers = state.archerTowers || [];
  const existingTowers = towers.filter((tw) => tw.ownerId === factionId).length;
  const towersOnEdge = towers.filter((tw) => tw.ownerId === factionId && tw.edgeKey === ek).length;

  const dx = targetNode.x - sourceNode.x;
  const dy = targetNode.y - sourceNode.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / dist;
  const ny = dx / dist;
  const sideSign = existingTowers % 2 === 0 ? 1 : -1;
  const baseX = Number.isFinite(customPoint?.tx) ? customPoint.tx : (sourceNode.x + dx * 0.42);
  const baseY = Number.isFinite(customPoint?.ty) ? customPoint.ty : (sourceNode.y + dy * 0.42);
  const px = Math.max(150, Math.min(W - 150, baseX + nx * 36 * sideSign));
  const py = Math.max(140, Math.min(H - 140, baseY + ny * 36 * sideSign));
  const tooClose = towers.some((tw) => tw.ownerId === factionId && Math.hypot(tw.x - px, tw.y - py) < ENGINEERING_RULES.CONQUEST.TOWER_MIN_SPACING_PX);

  const check = canBuildArcherTower({
    fromNode: sourceNode,
    toNode: targetNode,
    factionId,
    adjacency: state.adjacency,
    existingTowers,
    towersOnEdge,
    tooClose,
    biome: state.biome,
  });
  if (!check.ok) {
    spawnFloat(sourceNode.x, sourceNode.y - 38, `⚠ ${check.reason}`, '#ffad99');
    showCmdToast(`🏹 ${check.reason}`);
    return false;
  }

  const fMods = computeFactionModifiers(faction, state.nodes);
  const finalCost = Math.max(10, Math.round(check.cost * (1 - Number(fMods.buildDiscountPct || 0))));
  sourceNode.troops = Math.max(1, sourceNode.troops - finalCost);
  if (sourceNode.units) sourceNode.units = normalizeUnitMix(sourceNode.units, sourceNode.troops);

  state.archerTowers.push({
    id: `tw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownerId: factionId,
    color: faction.color,
    edgeKey: ek,
    aCode: sourceNode.code,
    bCode: targetNode.code,
    x: px,
    y: py,
    angle: Math.atan2(dy, dx),
    recoil: 0,
    hitShake: 0,
    fireGlow: 1.5,
    cd: 0.35,
    hp: check.hp,
    maxHp: check.hp,
    timer: check.duration,
    maxTimer: check.duration,
    range: check.range,
    interval: check.interval,
    damage: check.damage,
  });
  if (cur) cur.sourceCode = null;
  spawnRing(px, py, '#f5d26b', 82);
  spawnParticles(px, py, '#d9b06c', 14, 0.9);
  spawnFloat(px, py - 38, `🏹 Tháp Cung Thủ (-${finalCost}⚔ · ${check.range}px · ${check.duration}s)`, '#ffe78a');
  pushFeed(`🏹 ${faction.baseName} dựng Vọng Lâu Cung Thủ trên tuyến ${sourceNode.short} ↔ ${targetNode.short} (Tầm ${check.range}px · ${check.duration}s)!`);
  showCmdToast(`🏹 Đã dựng Tháp Cung Thủ gần ${sourceNode.short} ↔ ${targetNode.short}!`);
  playSyncSfx('build');
  syncHud();
  return true;
}

function launchFireShip(factionId) {
  if (!state?.isNavalMode) return false;
  const faction = state.factionById[factionId];
  if (!faction || faction.eliminated) return false;
  const cdLeft = Number(state.fireShipCdByFaction?.[factionId] || 0);
  if (cdLeft > 0.1) {
    showCmdToast(`🔥 Hỏa Thuyền đang chuẩn bị (${Math.ceil(cdLeft)}s)!`);
    return false;
  }
  const cur = state.cursors[factionId];
  const focusNode = cur?.focusCode ? state.nodeByCode[cur.focusCode] : null;
  const ownedRich = state.nodes.filter((n) => n.ownerId === factionId).sort((a, b) => b.troops - a.troops);
  let fromNode = (cur?.sourceCode && state.nodeByCode[cur.sourceCode]?.ownerId === factionId)
    ? state.nodeByCode[cur.sourceCode]
    : (focusNode?.ownerId === factionId ? focusNode : ownedRich[0]);
  if (fromNode && fromNode.troops < NAVAL_RULES.FIRE_SHIP_MIN_TROOPS && ownedRich[0]?.troops >= NAVAL_RULES.FIRE_SHIP_MIN_TROOPS) {
    fromNode = ownedRich[0];
  }
  if (!fromNode || Math.floor(fromNode.troops) < NAVAL_RULES.FIRE_SHIP_MIN_TROOPS) {
    showCmdToast(`🔥 Cần tối thiểu ${NAVAL_RULES.FIRE_SHIP_MIN_TROOPS} lính tại đảo để phóng Hỏa Thuyền!`);
    return false;
  }
  let toNode = (focusNode && focusNode.code !== fromNode.code && state.adjacency.get(fromNode.code)?.has(focusNode.code))
    ? focusNode
    : null;
  if (!toNode) {
    const nbs = Array.from(state.adjacency.get(fromNode.code) || []).map((c) => state.nodeByCode[c]).filter(Boolean);
    toNode = nbs.find((n) => n.ownerId && !isAllyOwner(n.ownerId, factionId)) || nbs.find((n) => !n.ownerId) || nbs[0];
  }
  if (!toNode) return false;

  fromNode.troops = Math.max(1, fromNode.troops - NAVAL_RULES.FIRE_SHIP_COST);
  if (fromNode.units) fromNode.units = normalizeUnitMix(fromNode.units, fromNode.troops);
  state.fireShipCdByFaction[factionId] = NAVAL_RULES.FIRE_SHIP_COOLDOWN_SEC;

  const wps = getOrientedWaypoints(fromNode.code, toNode.code);
  const firstTarget = wps.length >= 2 ? wps[1] : { x: toNode.x, y: toNode.y };
  state.convoys.push({
    id: `fs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownerId: factionId,
    color: faction.color,
    fromCode: fromNode.code,
    toCode: toNode.code,
    finalToCode: toNode.code,
    x: fromNode.x,
    y: fromNode.y,
    tx: firstTarget.x,
    ty: firstTarget.y,
    waypoints: wps,
    wpIdx: 1,
    troops: NAVAL_RULES.FIRE_SHIP_COST,
    units: createUnitMix(NAVAL_RULES.FIRE_SHIP_COST),
    dominantUnit: 'INFANTRY',
    speed: 175,
    onWater: true,
    isFireShip: true,
    phase: Math.random() * Math.PI * 2,
    hitShake: 0,
    hitFlash: 0,
  });
  spawnRing(fromNode.x, fromNode.y, '#ff7b24', 86);
  spawnFloat(fromNode.x, fromNode.y - 38, `🔥 Phóng Hỏa Thuyền → ${toNode.short}!`, '#ffbb66');
  pushFeed(`🔥 ${faction.baseName} phóng Hỏa Thuyền cảm tử từ ${fromNode.short} lao thẳng về ${toNode.short}!`);
  playSyncSfx('fire');
  syncHud();
  return true;
}

function detonateFireShip(fs) {
  if (!fs || fs._dead) return;
  fs._dead = true;
  const navalCond = computeNavalConditions(state.elapsed);
  const dx = (fs.tx || fs.x) - fs.x;
  const dy = (fs.ty || fs.y) - fs.y;
  const dLen = Math.max(1, Math.hypot(dx, dy));
  const dot = (dx / dLen) * navalCond.windVx + (dy / dLen) * navalCond.windVy;
  const windMult = dot > 0.3 ? NAVAL_RULES.TAILWIND_FIRE_BONUS : 1.0;
  const radius = NAVAL_RULES.FIRE_SHIP_SPLASH_RADIUS;
  const baseDmg = Math.round(NAVAL_RULES.FIRE_SHIP_BASE_DAMAGE * windMult);

  let totalHit = 0;
  for (let i = state.convoys.length - 1; i >= 0; i -= 1) {
    const cv = state.convoys[i];
    if (cv === fs || cv._dead || isAllyOwner(cv.ownerId, fs.ownerId)) continue;
    if (Math.hypot(cv.x - fs.x, cv.y - fs.y) <= radius) {
      const fireMit = Number(cv.fireDamageTakenMult ?? 1);
      const dmg = Math.min(cv.troops, Math.max(2, Math.round(baseDmg * (0.75 + Math.random() * 0.4) * fireMit)));
      cv.troops = Math.max(0, cv.troops - dmg);
      if (cv.units) cv.units = normalizeUnitMix(cv.units, cv.troops);
      cv.hitFlash = 0.8;
      cv.hitShake = 1.2;
      totalHit += dmg;
      if (fireMit < 0.9) spawnFloat(cv.x, cv.y - 28, `💧 Dập Hỏa!`, '#6ee7b7');
      if (cv.troops <= 0) cv._dead = true;
    }
  }
  for (let i = 0; i < state.nodes.length; i += 1) {
    const nd = state.nodes[i];
    if (isAllyOwner(nd.ownerId, fs.ownerId)) continue;
    if (Math.hypot(nd.x - fs.x, nd.y - fs.y) <= radius * 0.85) {
      const ndOwner = nd.ownerId && nd.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? state.factionById[nd.ownerId] : null;
      const ndStationed = ndOwner ? (ndOwner.generals || []).filter((g) => g.stationedCode === nd.code && g.status === 'SAN_SANG' && !g.marchingConvoyId) : [];
      const ndFireMit = evaluateStationedHeroAura(ndStationed).fireDamageTakenMult;
      nd.wallHp = Math.max(0, (nd.wallHp ?? nd.wallMaxHp ?? 60) - Math.round(baseDmg * 1.1 * ndFireMit));
      nd.burnTimer = Math.max(nd.burnTimer || 0, ndFireMit < 0.9 ? 2.5 : 5.5);
      nd.siegeShake = 0.8;
      const tDmg = Math.min(Math.max(0, nd.troops - 1), Math.round(baseDmg * 0.7 * ndFireMit));
      if (tDmg > 0) {
        nd.troops -= tDmg;
        if (nd.units) nd.units = normalizeUnitMix(nd.units, nd.troops);
        totalHit += tDmg;
      }
      if (ndFireMit < 0.9) spawnFloat(nd.x, nd.y - 38, '💧 Dập Hỏa!', '#6ee7b7');
    }
  }
  spawnExplosion(fs.x, fs.y, radius * 0.65, '#ff6b1a', true, true);
  spawnRing(fs.x, fs.y, '#ff9d3b', radius);
  spawnSmoke(fs.x, fs.y, 5, true);
  spawnFloat(fs.x, fs.y - 36, `🔥 HỎA CÔNG${windMult > 1 ? ' XUÔI GIÓ' : ''}! -${totalHit}⚔`, '#ffd070');
  playSyncSfx('bomb');
}

function buildNavalStake(factionId, customPoint = null) {
  if (!state?.isNavalMode) return false;
  const faction = state.factionById[factionId];
  if (!faction || faction.eliminated) return false;
  const stakes = state.navalStakes || [];
  if (stakes.filter((s) => s.ownerId === factionId).length >= NAVAL_RULES.MAX_STAKES_PER_FACTION) {
    showCmdToast(`🪵 Tối đa ${NAVAL_RULES.MAX_STAKES_PER_FACTION} bãi Cọc Ngầm mỗi phe!`);
    return false;
  }
  let fromNode = null;
  let toNode = null;
  if (customPoint?.fromCode && customPoint?.toCode) {
    const aN = state.nodeByCode[customPoint.fromCode];
    const bN = state.nodeByCode[customPoint.toCode];
    if (aN?.ownerId === factionId && bN) { fromNode = aN; toNode = bN; }
    else if (bN?.ownerId === factionId && aN) { fromNode = bN; toNode = aN; }
  }
  if (!fromNode || !toNode) {
    showCmdToast('🪵 Hãy chạm dọc tuyến thủy đạo nối với đảo của mình để đóng Cọc Ngầm!');
    return false;
  }
  if (Math.floor(fromNode.troops) < NAVAL_RULES.STAKE_MIN_TROOPS) {
    showCmdToast(`🪵 Đảo cần tối thiểu ${NAVAL_RULES.STAKE_MIN_TROOPS} lính để đóng Cọc Ngầm (tốn ${NAVAL_RULES.STAKE_COST})!`);
    return false;
  }
  const px = Number.isFinite(customPoint?.tx) ? customPoint.tx : (fromNode.x + toNode.x) * 0.5;
  const py = Number.isFinite(customPoint?.ty) ? customPoint.ty : (fromNode.y + toNode.y) * 0.5;
  fromNode.troops = Math.max(1, fromNode.troops - NAVAL_RULES.STAKE_COST);
  if (fromNode.units) fromNode.units = normalizeUnitMix(fromNode.units, fromNode.troops);

  state.navalStakes.push({
    id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownerId: factionId,
    color: faction.color,
    aCode: fromNode.code,
    bCode: toNode.code,
    x: px,
    y: py,
    angle: Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x),
    hp: NAVAL_RULES.STAKE_HP,
    maxHp: NAVAL_RULES.STAKE_HP,
    timer: NAVAL_RULES.STAKE_DURATION_SEC,
    maxTimer: NAVAL_RULES.STAKE_DURATION_SEC,
    hitShake: 0,
  });
  spawnRing(px, py, '#67e8f9', 76);
  spawnFloat(px, py - 32, `🪵 Đã đóng Cọc Ngầm (-${NAVAL_RULES.STAKE_COST}⚔)`, '#bae6fd');
  pushFeed(`🪵 ${faction.baseName} đóng bãi Cọc Ngầm mai phục trên luồng ${fromNode.short} ↔ ${toNode.short}!`);
  playSyncSfx('build');
  syncHud();
  return true;
}

function moveCursor(factionId, dx, dy) {
  const cur = state.cursors[factionId];
  const current = state.nodeByCode[cur?.focusCode];
  if (!current || (!dx && !dy)) return false;

  // Chống nhảy đúp & định vị ổn định: tăng debounce lên 110ms và ưu tiên thành nối liền quan đạo theo đúng hướng!
  const now = performance.now();
  if (now - (cur.lastStepTs || 0) < 110) return false;

  const mag = Math.hypot(dx, dy);
  const ux = dx / mag;
  const uy = dy / mag;
  const adjSet = state.adjacency.get(current.code);

  const findBest = (minDot) => {
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < state.nodes.length; i += 1) {
      const candidate = state.nodes[i];
      if (candidate.code === current.code) continue;
      const vx = candidate.x - current.x;
      const vy = candidate.y - current.y;
      const dist = Math.hypot(vx, vy);
      if (dist < 1) continue;
      const dot = (vx / dist) * ux + (vy / dist) * uy;
      if (dot < minDot) continue;
      let score = dist * (1.55 - dot * 0.78);
      if (adjSet?.has(candidate.code)) score *= 0.82; // Ưu tiên nhảy mượt dọc tuyến quan đạo nối liền!
      if (score < bestScore) { bestScore = score; best = candidate; }
    }
    return best;
  };

  const picked = findBest(0.55) || findBest(0.22);
  if (picked) {
    cur.focusCode = picked.code;
    cur.lastStepTs = now;
    return true;
  }
  return false;
}

function getHeldMoveVector(factionId) {
  const profile = profileForFid(factionId);
  if (!profile?.bindings) return { dx: 0, dy: 0 };
  const b = profile.bindings;
  let dx = 0;
  let dy = 0;
  if (b.up && heldKeys.has(b.up)) dy -= 1;
  if (b.down && heldKeys.has(b.down)) dy += 1;
  if (b.left && heldKeys.has(b.left)) dx -= 1;
  if (b.right && heldKeys.has(b.right)) dx += 1;
  return { dx, dy };
}

function updateKeyboardNavigation(dt) {
  if (!state) return;
  const smoothFactor = Math.min(1, dt * 16); // Lướt con trỏ chậm rãi ổn định, không giật cục!
  const now = performance.now();

  if (heldKeys.size > 0) {
    for (const [code, ts] of heldKeys.entries()) {
      if (now - ts > 3500) heldKeys.delete(code);
    }
  }

  for (const fid of Object.keys(state.cursors)) {
    const cur = state.cursors[fid];
    if (!cur) continue;
    const focusNode = state.nodeByCode[cur.focusCode];
    if (focusNode) {
      cur.rx += (focusNode.x - cur.rx) * smoothFactor;
      cur.ry += (focusNode.y - cur.ry) * smoothFactor;
    }

    if (!activeHumanFids.value.includes(fid)) continue;

    const { dx, dy } = getHeldMoveVector(fid);
    if (dx !== 0 || dy !== 0) {
      cur.repeatTimer -= dt;
      if (cur.repeatTimer <= 0) {
        moveCursor(fid, dx, dy);
        cur.repeatTimer = 0.21; // Giữ phím di chuyển định vị chậm rãi, chắc tay!
      }
    } else {
      cur.repeatTimer = 0;
    }
  }
}

function activateCursorAction(factionId) {
  const cur = state.cursors[factionId];
  const focused = state.nodeByCode[cur?.focusCode];
  if (!focused) return;
  if (!cur.sourceCode) {
    if (focused.ownerId === factionId) cur.sourceCode = focused.code;
    else spawnFloat(focused.x, focused.y - 30, t('cb.fl.pickOwn'), '#ffad99');
    return;
  }
  if (cur.sourceCode === focused.code) {
    cur.sourceCode = null;
    return;
  }
  const ratio = CONQUEST_CONSTANTS.SEND_RATIOS[cur.ratioIdx] || 0.5;
  const ok = dispatchMarch(factionId, cur.sourceCode, focused.code, ratio);
  if (ok || focused.ownerId === factionId) cur.sourceCode = null;
}

function triggerControlAction(factionId, actionId, itemIdx = 0) {
  const cur = state?.cursors?.[factionId];
  if (!cur || !actionId) return false;
  if (actionId === 'ratioDown') {
    cur.ratioIdx = (cur.ratioIdx + 3) % 4;
    return true;
  }
  if (actionId === 'ratioUp') {
    cur.ratioIdx = (cur.ratioIdx + 1) % 4;
    return true;
  }
  if (actionId === 'selectSend') {
    activateCursorAction(factionId);
    return true;
  }
  if (state.isNavalMode && ['buildRoad', 'buildCamp', 'buildCannon', 'buildTower', 'deployAmbush'].includes(actionId)) {
    showCmdToast('⚓ Trong chế độ Thủy Chiến, hãy dùng Chiến Thuyền (Mông Xung / Lâu Thuyền / Hỏa Thuyền) & Cọc Ngầm!');
    return true;
  }
  if (actionId === 'toggleItemsBag') {
    showItemsBag.value = !showItemsBag.value;
    return true;
  }
  if (actionId === 'buildTower') {
    toggleTowerMode();
    return true;
  }
  if (actionId === 'supplyGrain') {
    if (supplyTargetMode.value) cancelSupplyTargetMode();
    else startSupplyTargetMode(cur.sourceCode || cur.focusCode);
    return true;
  }
  if (actionId === 'requestSupply') {
    openRequestSupplyModal(cur.sourceCode || cur.focusCode);
    return true;
  }
  if (actionId === 'upgradeCity') {
    upgradeCityInBattle(cur.sourceCode || cur.focusCode, factionId);
    return true;
  }
  if (actionId === 'toggleRecruit') {
    cycleNodeRecruitMode(cur.sourceCode || cur.focusCode, factionId);
    return true;
  }
  if (actionId === 'demobilize') {
    demobilizeNodeTroops(cur.sourceCode || cur.focusCode, factionId);
    return true;
  }
  if (actionId === 'toggleAutoRear') {
    toggleAutoRearGuard(factionId);
    return true;
  }
  if (isOnlineGuest.value && factionId === props.onlineCtx?.myFactionId) {
    mp.sendPacket('MP_CONQUEST_CMD', {
      roomId: props.onlineCtx.roomId,
      cmd: actionId,
      factionId,
      focusCode: cur.focusCode,
      sourceCode: cur.sourceCode,
      itemIdx,
    });
    const fn = cur.focusCode ? state.nodeByCode[cur.focusCode] : null;
    if (fn) spawnRing(fn.x, fn.y, '#ffe685', 52);
    playArenaSfx(actionId === 'massRally' ? 'war_cry' : 'shoot', muted.value);
    return true;
  }
  if (actionId === 'massRally') {
    massRally(factionId, cur.focusCode);
    return true;
  }
  if (actionId === 'useItem') {
    useTacticalItem(factionId, itemIdx);
    return true;
  }
  if (actionId === 'buildRoad') {
    buildCustomRoad(factionId);
    return true;
  }
  if (actionId === 'buildCamp') {
    buildTempCamp(factionId);
    return true;
  }
  if (actionId === 'buildCannon') {
    buildAmbushCannon(factionId);
    return true;
  }
  if (actionId === 'deployAmbush') {
    deployAmbushSquad(factionId);
    return true;
  }
  return false;
}

// === HỆ THỐNG ĐẠO QUÂN MAI PHỤC DỌC ĐƯỜNG (CỬ QUÂN -> ẨN MÌNH -> TẬP KÍCH +35% HOẶC ĐÁNH ÚP / CHẶN ĐƯỜNG LUI!) ===
function findNearestRoadPoint(px, py, factionId, preferredFromCode = null) {
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < state.edgeMeta.length; i += 1) {
    const em = state.edgeMeta[i];
    const na = state.nodeByCode[em.a];
    const nb = state.nodeByCode[em.b];
    if (!na || !nb) continue;
    let fromN = null;
    let toN = null;
    if (preferredFromCode) {
      if (na.code === preferredFromCode && na.ownerId === factionId) { fromN = na; toN = nb; }
      else if (nb.code === preferredFromCode && nb.ownerId === factionId) { fromN = nb; toN = na; }
      else continue;
    } else if (na.ownerId === factionId) {
      fromN = na; toN = nb;
    } else if (nb.ownerId === factionId) {
      fromN = nb; toN = na;
    } else {
      continue;
    }
    const pts = getOrientedWaypoints(fromN.code, toN.code);
    const nearest = findNearestPointOnPolyline(px, py, pts);
    const clampedT = Math.max(0.22, Math.min(0.78, nearest.t));
    const sampled = samplePolylineAt(pts, clampedT);
    const d = Math.hypot(px - sampled.x, py - sampled.y);
    if (d < bestDist) {
      bestDist = d;
      best = { fromNode: fromN, toNode: toN, tx: Math.round(sampled.x), ty: Math.round(sampled.y), dist: d };
    }
  }
  return best;
}

/**
 * Sinh các DẤU ✕ MAI PHỤC tương tác dọc theo MỌI tuyến đường nối ra từ thành đang chọn (kể cả nối thành ta & thành địch!)
 * — tự động ghim vào 🌿 Bụi Rừng Mai Phục gần đó nếu có (+15% ST phục kích)!
 */
function getActiveAmbushSpots() {
  if (!ambushPlaceMode.value || !state || isObserver.value) return [];
  const fid = primaryMobileFid.value;
  if (!fid) return [];
  const cur = state.cursors[fid];
  const srcCand = cur?.sourceCode && state.nodeByCode[cur.sourceCode]?.ownerId === fid
    ? state.nodeByCode[cur.sourceCode]
    : (cur?.focusCode && state.nodeByCode[cur.focusCode]?.ownerId === fid
      ? state.nodeByCode[cur.focusCode]
      : state.nodes.filter((n) => n.ownerId === fid).sort((a, b) => b.troops - a.troops)[0]);
  if (!srcCand) return [];

  const spots = [];
  const bushes = state.terrainFeatures?.ambushBushes || [];
  for (const nbCode of state.adjacency.get(srcCand.code) || []) {
    const nb = state.nodeByCode[nbCode];
    if (!nb) continue;
    const pts = getOrientedWaypoints(srcCand.code, nbCode);
    for (const t of [0.34, 0.66]) {
      const sp = samplePolylineAt(pts, t);
      // Ưu tiên điểm gần Bụi Rừng Mai Phục
      let sx = Math.round(sp.x);
      let sy = Math.round(sp.y);
      let inBush = false;
      for (let bi = 0; bi < bushes.length; bi += 1) {
        const b = bushes[bi];
        if (Math.hypot(b.x - sx, b.y - sy) <= 135) {
          sx = Math.round((sx + b.x) * 0.5);
          sy = Math.round((sy + b.y) * 0.5);
          inBush = true;
          break;
        }
      }
      spots.push({
        fromCode: srcCand.code,
        toCode: nbCode,
        x: sx,
        y: sy,
        inBush,
      });
    }
  }
  return spots;
}

function deployAmbushSquad(factionId, customTarget = null) {
  const faction = state.factionById[factionId];
  if (!faction || faction.eliminated) return false;
  const cur = state.cursors[factionId];
  let fromNode = customTarget?.fromCode ? state.nodeByCode[customTarget.fromCode] : null;
  let toNode = customTarget?.toCode ? state.nodeByCode[customTarget.toCode] : null;
  let tx = customTarget?.tx;
  let ty = customTarget?.ty;

  if (!fromNode) {
    const src = cur?.sourceCode ? state.nodeByCode[cur.sourceCode] : null;
    const foc = cur?.focusCode ? state.nodeByCode[cur.focusCode] : null;
    fromNode = (src && src.ownerId === factionId)
      ? src
      : (foc && foc.ownerId === factionId)
        ? foc
        : state.nodes.filter((n) => n.ownerId === factionId).sort((a, b) => b.troops - a.troops)[0];
  }
  if (!toNode && fromNode) {
    const foc = cur?.focusCode ? state.nodeByCode[cur.focusCode] : null;
    if (foc && foc.code !== fromNode.code && state.adjacency.get(fromNode.code)?.has(foc.code)) {
      toNode = foc;
    } else {
      const nbs = Array.from(state.adjacency.get(fromNode.code) || []).map((c) => state.nodeByCode[c]).filter(Boolean);
      toNode = nbs.find((n) => n.ownerId && !isAllyOwner(n.ownerId, factionId)) || nbs.find((n) => !n.ownerId) || nbs[0] || null;
    }
  }
  const ratio = CONQUEST_CONSTANTS.SEND_RATIOS[cur?.ratioIdx ?? 1] || 0.5;
  const existingAmbushes = state.ambushes.filter((a) => a.ownerId === factionId).length;
  const check = canDeployAmbushSquad({ fromNode, toNode, factionId, adjacency: state.adjacency, existingAmbushes, ratio });
  if (!check.ok) {
    if (fromNode) spawnFloat(fromNode.x, fromNode.y - 38, `⚠ ${check.reason}`, '#ffad99');
    else showCmdToast(`⚠ ${check.reason}`);
    return false;
  }

  if (typeof tx !== 'number' || typeof ty !== 'number') {
    const midPt = samplePolylineAt(getOrientedWaypoints(fromNode.code, toNode.code), 0.5);
    tx = midPt.x;
    ty = midPt.y;
  }
  const inBush = Boolean(
    customTarget?.inBush
    || (state.terrainFeatures?.ambushBushes || []).some((b) => Math.hypot(b.x - tx, b.y - ty) <= 135)
  );
  fromNode.troops -= check.sendCount;
  const am = {
    id: `am-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownerId: factionId,
    color: faction.color,
    aCode: fromNode.code,
    bCode: toNode.code,
    edgeKey: edgeKeyOf(fromNode.code, toNode.code),
    x: fromNode.x,
    y: fromNode.y,
    tx: Math.round(tx),
    ty: Math.round(ty),
    inBush,
    troops: check.sendCount,
    speed: CONQUEST_CONSTANTS.BASE_MARCH_SPEED * 1.15,
    status: 'MOVING', // 'MOVING' -> 'HIDDEN'
    strikeRange: AMBUSH_RULES.STRIKE_RANGE,
    timer: AMBUSH_RULES.DURATION_SEC,
  };
  state.ambushes.push(am);
  if (cur) cur.sourceCode = null;
  spawnRing(tx, ty, '#74f5a8', 62);
  spawnFloat(fromNode.x, fromNode.y - 38, t('cb.fl.amb', { n: check.sendCount, bush: inBush ? t('cb.bushTag') : '', a: fromNode.short, b: toNode.short }), '#9cf5bc');
  pushFeed(t('cb.f.amb', { f: faction.baseName, n: check.sendCount, a: fromNode.short, b: toNode.short }));
  playSyncSfx('march');
  syncHud();
  return true;
}

function triggerAmbushStrike(factionId, ambushId) {
  const idx = state.ambushes.findIndex((a) => a.id === ambushId && a.ownerId === factionId);
  if (idx < 0) return false;
  const am = state.ambushes[idx];
  // Tìm đoàn quân địch gần nhất trong tầm tập kích!
  let targetConvoy = null;
  let bestDist = am.strikeRange || AMBUSH_RULES.STRIKE_RANGE;
  for (let i = 0; i < state.convoys.length; i += 1) {
    const cv = state.convoys[i];
    if (isAllyOwner(cv.ownerId, factionId) || cv.troops <= 0) continue;
    const d = Math.hypot(cv.x - am.x, cv.y - am.y);
    if (d <= bestDist) {
      bestDist = d;
      targetConvoy = cv;
    }
  }
  if (!targetConvoy) {
    spawnFloat(am.x, am.y - 34, t('cb.fl.ambNone'), '#ffd98a');
    return false;
  }

  // Tập kích bất ngờ (+35% ST; Bán Độ Nhi Kích +45%; cộng thêm ưu thế địa hình Rừng/Núi & Rừng Săn Bắn!)
  const isHalfCross = Boolean(targetConvoy.onWater);
  const nearNodeA = state.nodeByCode[am.aCode];
  const nearNodeB = state.nodeByCode[am.bCode];
  const terrAmbushBonus = Math.max(
    getTerrainTacticalInfo(nearNodeA?.terrain).ambushBonus || 0,
    getTerrainTacticalInfo(nearNodeB?.terrain).ambushBonus || 0,
  );
  const huntForestBonus = state.nodes.some((n) => n.ownerId === factionId && n.tier === 'RUNG_SAN') ? 0.15 : 0;
  const bushBonus = am.inBush ? 0.15 : 0;
  const fakeAmbushConvoy = {
    ownerId: factionId,
    troops: Math.floor(am.troops),
    attackBonus: (isHalfCross ? 0.45 : AMBUSH_RULES.STRIKE_ATTACK_BONUS) + terrAmbushBonus + huntForestBonus + bushBonus,
  };
  const clashRes = resolveMidRoadClash(fakeAmbushConvoy, targetConvoy);
  const mx = (am.x + targetConvoy.x) / 2;
  const my = (am.y + targetConvoy.y) / 2;
  const fA = state.factionById[factionId];
  const fB = targetConvoy.isBandit ? null : state.factionById[targetConvoy.ownerId];
  if (fA) fA.enemyTroopsDefeated += Math.max(0, targetConvoy.troops - clashRes.remainingB);

  spawnExplosion(mx, my, 62, '#ff8e36', true);
  spawnClashSlashes(mx, my, '#ffe899', 4);
  spawnParticles(mx, my, '#ffd17a', 18, 1.3);
  playSyncSfx('war_cry');
  playSyncSfx('clash');

  const prevSiegeB = Number(targetConvoy.units?.SIEGE || 0);
  targetConvoy.troops = clashRes.remainingB;
  targetConvoy.units = clashRes.remainingUnitsB || normalizeUnitMix(targetConvoy.units, clashRes.remainingB);
  const lostSiegeB = Math.max(0, prevSiegeB - Number(targetConvoy.units?.SIEGE || 0));
  if (fA && lostSiegeB > 0) fA.siegeKilled = (fA.siegeKilled || 0) + lostSiegeB;
  if (fB) fB.troopsLost = (fB.troopsLost || 0) + Math.max(0, Number(clashRes.casualties || 0) - Math.max(0, Math.floor(am.troops) - clashRes.remainingA));
  targetConvoy.hitShake = 1.3;
  targetConvoy.hitFlash = 0.7;
  if (targetConvoy.troops <= 0) {
    if (fB && targetConvoy.general) killGeneralInBattle(fB, targetConvoy.general, mx, my, t('cb.r.amb'));
    const cIdx = state.convoys.indexOf(targetConvoy);
    if (cIdx >= 0) state.convoys.splice(cIdx, 1);
  }

  state.ambushes.splice(idx, 1);
  if (clashRes.remainingA > 0) {
    // Phục binh còn sống tự động truy kích về phía thành địch gần nhất trên tuyến đường (hoặc thành aCode)
    const na = state.nodeByCode[am.aCode];
    const nb = state.nodeByCode[am.bCode];
    const dst = (nb && !isAllyOwner(nb.ownerId, factionId)) ? nb : (na || nb);
    if (dst) {
      state.convoys.push({
        id: `as-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ownerId: factionId,
        color: am.color,
        isBandit: false,
        fromCode: am.aCode,
        toCode: dst.code,
        edgeKey: edgeKeyOf(am.aCode, dst.code),
        x: mx,
        y: my,
        tx: dst.x,
        ty: dst.y,
        troops: clashRes.remainingA,
        speed: CONQUEST_CONSTANTS.BASE_MARCH_SPEED * AMBUSH_RULES.SORTIE_SPEED_MULT,
        attackBonus: 0.2,
        isReinforce: isAllyOwner(dst.ownerId, factionId),
        healedAtRelays: new Set(),
        phase: Math.random() * 6,
        volleyTimer: 0.5,
        dustTimer: 0.2,
        hitShake: 0,
        hitFlash: 0,
      });
    }
    spawnFloat(
      mx,
      my - 30,
      isHalfCross
        ? t('cb.fl.midRiver', { n: clashRes.remainingA })
        : t('cb.fl.ambWin', { n: clashRes.remainingA }),
      '#9ef5bc'
    );
  } else {
    spawnFloat(mx, my - 30, t('cb.fl.ambDie'), '#ffad85');
  }
  pushFeed(t('cb.f.ambHit', { f: fA?.baseName || factionId }));
  if (selectedAmbushId.value === ambushId) selectedAmbushId.value = null;
  syncHud();
  return true;
}

function triggerAmbushMarchTo(factionId, ambushId, targetCode) {
  const idx = state.ambushes.findIndex((a) => a.id === ambushId && a.ownerId === factionId);
  if (idx < 0) return false;
  const am = state.ambushes[idx];
  const dst = state.nodeByCode[targetCode];
  if (!dst) return false;
  state.ambushes.splice(idx, 1);
  state.convoys.push({
    id: `amg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownerId: factionId,
    color: am.color,
    isBandit: false,
    fromCode: targetCode === am.aCode ? am.bCode : am.aCode,
    toCode: dst.code,
    edgeKey: edgeKeyOf(am.aCode, am.bCode),
    x: am.x,
    y: am.y,
    tx: dst.x,
    ty: dst.y,
    troops: Math.floor(am.troops),
    speed: CONQUEST_CONSTANTS.BASE_MARCH_SPEED * AMBUSH_RULES.SORTIE_SPEED_MULT,
    attackBonus: 0.25,
    isReinforce: isAllyOwner(dst.ownerId, factionId),
    healedAtRelays: new Set(),
    phase: Math.random() * 6,
    volleyTimer: 0.45,
    dustTimer: 0.18,
    hitShake: 0,
    hitFlash: 0,
  });
  spawnRing(am.x, am.y, '#ffe678', 66);
  spawnFloat(am.x, am.y - 30, t('cb.fl.ambRaid', { d: dst.short }), '#ffe68c');
  pushFeed(t('cb.f.ambRaid', { f: state.factionById[factionId]?.baseName || '', d: dst.name }));
  playSyncSfx('march');
  if (selectedAmbushId.value === ambushId) selectedAmbushId.value = null;
  syncHud();
  return true;
}

function surrenderFaction(factionId, skipConfirm = false) {
  if (matchEnded.value) return;
  const faction = state.factionById[factionId];
  if (!faction || faction.eliminated || faction.surrendered) return;
  const aliveTroops = state.nodes.filter((n) => n.ownerId === factionId).reduce((sum, n) => sum + Math.floor(n.troops), 0);
  const aliveGensCount = (faction.generals || []).filter((g) => !g.dead && g.status !== 'TU_TRAN').length;
  const baseSurrConfirm = t('cb.c.surr', { f: faction.name, n: CONQUEST_CONSTANTS.MAX_RESERVE_CARRYOVER });
  const protectNote = aliveGensCount > 0
    ? `\n\n🛡️ Rút lui lúc này sẽ bảo toàn toàn bộ ${aliveGensCount} võ tướng còn sống về Quân Doanh (tránh tử trận mất tướng)!`
    : '';
  if (!skipConfirm && !window.confirm(`${baseSurrConfirm}${protectNote}`)) return;

  if (isOnlineGuest.value && factionId === props.onlineCtx?.myFactionId && !skipConfirm) {
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'SURRENDER', factionId });
    pushFeed(t('cb.f.surrSent', { f: faction.name }));
    return;
  }

  faction.surrendered = true;
  faction.eliminated = true;
  faction.reserveGained = Math.min(CONQUEST_CONSTANTS.MAX_RESERVE_CARRYOVER, faction.reserveGained + aliveTroops);

  const capTarget = (faction.generals || []).find((g) => g.role === 'DAI_TUONG' && g.status === 'SAN_SANG')
    || (faction.generals || []).find((g) => g.status === 'SAN_SANG');
  if (capTarget) { capTarget.status = 'BAT_SONG'; capTarget.stationedCode = null; }
  for (const n of state.nodes) {
    if (n.ownerId === factionId) { n.ownerId = null; n.troops = 12; }
  }
  refreshStationedIcons();
  pushFeed(t('cb.f.surrDone', { f: faction.name, n: Math.floor(faction.reserveGained) }));
  checkVictory();
}

function buildConquestMatchResult({ winningSideKey = null, outcome = 'FULL_CONQUEST' } = {}) {
  const regionCityBreakdown = buildRegionCityBreakdown();
  const regionCityOwners = buildRegionCityOwners();
  const isDraw = outcome === 'DRAW';
  const summaryFactions = state.factions.map((f) => {
    const ownedNodes = state.nodes.filter((n) => n.ownerId === f.id);
    const boardTroops = ownedNodes.reduce((s, n) => s + Math.floor(n.troops), 0);
    const bigCitiesHeld = ownedNodes.filter((n) => n.tier === 'DO_THANH').length;
    const nextReserve = Math.min(CONQUEST_CONSTANTS.MAX_RESERVE_CARRYOVER, Math.floor(f.reserveGained + boardTroops * 0.2));
    const sideKey = f.teamId && f.teamId !== 'FFA' ? f.teamId : f.id;
    const won = !isDraw && Boolean(winningSideKey && sideKey === winningSideKey);
    const militaryScoreGain = calculateMilitaryScoreGain({
      won,
      citiesCaptured: f.citiesCaptured,
      enemyTroopsDefeated: f.enemyTroopsDefeated,
      bigCitiesHeld,
      banditsCleared: f.banditsCleared,
    });
    return {
      id: f.id,
      teamId: f.teamId || 'FFA',
      regionCode: f.regionCode,
      empireCode: f.empireCode || f.regionCode,
      regionName: f.regionName || f.baseName,
      name: f.name,
      color: f.color,
      isAi: f.isAi,
      won,
      surrendered: f.surrendered,
      territories: ownedNodes.length,
      citiesHeld: ownedNodes.length,
      citiesCaptured: f.citiesCaptured,
      banditsCleared: f.banditsCleared,
      enemyTroopsDefeated: f.enemyTroopsDefeated,
      troopsKilled: f.enemyTroopsDefeated,
      siegeKilled: f.siegeKilled || 0,
      troopsLost: f.troopsLost || 0,
      foodSent: Math.round(f.foodSent || 0),
      bigCitiesHeld,
      boardTroops,
      nextReserve,
      militaryScoreGain,
      prevScore: Number(f.militaryScore || 0),
      nextScore: Number(f.militaryScore || 0) + militaryScoreGain,
      huntedBuffs: f.huntedBuffs.length,
      generals: f.generals,
    };
  });

  const winners = summaryFactions.filter((f) => f.won).sort((a, b) => b.territories - a.territories);
  const topWinner = winners[0] || summaryFactions[0];
  const winnerName = isDraw
    ? t('cb.drawTitle')
    : (winners.length > 1 ? t('sr.alliance', { names: winners.map((w) => w.regionName).join(' + ') }) : topWinner.name);

  return {
    outcome,
    winnerId: isDraw ? null : topWinner.id,
    winnerTeamId: !isDraw && winners.length > 1 ? topWinner.teamId : null,
    winnerRegionCode: isDraw ? null : topWinner.regionCode,
    winnerEmpireCode: isDraw ? null : topWinner.empireCode,
    winnerName,
    elapsed: Math.floor(state.elapsed),
    totalCities: state.nodes.length,
    citiesChanged: summaryFactions.reduce((s, f) => s + Number(f.citiesCaptured || 0), 0),
    weather: state.weather ? { code: state.weather.code, name: state.weather.name, icon: state.weather.icon || '☀️' } : null,
    regionCityBreakdown,
    regionCityOwners,
    factions: summaryFactions,
    battleLog: state.feed.slice(0, 20),
  };
}

function proceedFromEndOverlay() {
  if (!endOverlay.value?.result) return;
  const res = endOverlay.value.result;
  if (endTransitionTimer) {
    clearTimeout(endTransitionTimer);
    endTransitionTimer = null;
  }
  endOverlay.value = null;
  emit('match-end', res);
}

function triggerMatchEndCinematic(matchResult, { broadcastHost = false, recordLocal = true } = {}) {
  if (!matchResult) return;
  matchEnded.value = true;
  incomingDrawOffer.value = null;
  outgoingDrawPending.value = false;
  endCinematicElapsed = 0;
  endFireworkAccum = 0;
  bannerText.value = '';

  const isDraw = matchResult.outcome === 'DRAW';
  const myFid = isObserver.value ? null : (primaryMobileFid.value || (isOnline.value ? props.onlineCtx?.myFactionId : 'F1'));
  const myFactionRes = myFid ? (matchResult.factions || []).find((f) => f.id === myFid) : null;
  const type = isDraw
    ? 'DRAW'
    : isObserver.value || !myFactionRes
      ? 'FINISHED'
      : myFactionRes.won
        ? 'VICTORY'
        : 'DEFEAT';

  const winnerFac = (matchResult.factions || []).find((f) => f.won) || (matchResult.factions || [])[0];
  endOverlay.value = {
    type,
    title: type === 'VICTORY'
      ? t('cb.end.victory')
      : type === 'DEFEAT'
        ? t('cb.end.defeat')
        : type === 'DRAW'
          ? t('cb.end.draw')
          : t('cb.end.finished'),
    stamp: type === 'VICTORY'
      ? t('cb.end.stampWin')
      : type === 'DEFEAT'
        ? t('cb.end.stampLose')
        : t('cb.end.stampDraw'),
    subtitle: isDraw
      ? t('cb.ban.draw')
      : t('cb.ban.win', { n: matchResult.winnerName || '' }),
    winnerName: matchResult.winnerName || '',
    winnerColor: winnerFac?.color || '#f5c242',
    result: matchResult,
  };

  // Pháo hoa / sóng xung kích tức thì ngay trên bản đồ (không khựng 1 frame!)
  if (state) {
    const cx = W * 0.5 + camPanX;
    const cy = H * 0.5 + camPanY;
    if (type === 'VICTORY' || type === 'FINISHED') {
      spawnRing(cx, cy, '#ffe066', 420);
      spawnParticles(cx, cy, '#ffd859', 26, 1.8, false);
      spawnParticles(cx - 260, cy - 120, '#ff9c42', 18, 1.5, false);
      spawnParticles(cx + 260, cy - 100, '#7dffb2', 18, 1.5, false);
    } else if (type === 'DEFEAT') {
      spawnRing(cx, cy, '#d94538', 360);
      spawnParticles(cx, cy, '#ff5c42', 20, 1.5, false);
    } else {
      spawnRing(cx, cy, '#9ec9ff', 340);
    }
  }
  syncWarBgmState({ matchEnded: true });
  playArenaSfx(type === 'DEFEAT' ? 'wall_break' : 'drum', muted.value);
  scheduleNextFrame();

  // Trì hoãn nhẹ 90ms cho các tác vụ lưu localStorage / API / socket để frame kết liễu không bị khựng
  if (endDeferredRecordTimer) clearTimeout(endDeferredRecordTimer);
  endDeferredRecordTimer = setTimeout(() => {
    endDeferredRecordTimer = null;
    clearActiveMatchState();
    if (recordLocal) emit('match-recorded', matchResult);
    if (broadcastHost && isOnline.value && props.onlineCtx?.isHost) {
      mp.sendPacket('MP_MATCH_END', { roomId: props.onlineCtx.roomId, result: matchResult });
    }
  }, 90);

  if (endTransitionTimer) clearTimeout(endTransitionTimer);
  endTransitionTimer = setTimeout(() => {
    proceedFromEndOverlay();
  }, 2900);
}

function finalizeCeasefireDraw() {
  if (matchEnded.value || !state) return;
  const matchResult = buildConquestMatchResult({ winningSideKey: null, outcome: 'DRAW' });
  triggerMatchEndCinematic(matchResult, { broadcastHost: true, recordLocal: true });
}

function declareCeasefireDraw() {
  if (matchEnded.value || !state || isSpectator.value) return;

  // Trong phòng Online có từ 2 người chơi thật trở lên: gửi đề nghị để đối thủ đồng ý
  if (hasOnlineHumanOpponent.value) {
    if (outgoingDrawPending.value) {
      pushFeed(t('cb.f.drawWait'));
      return;
    }
    if (!window.confirm(t('cb.c.drawOn'))) return;
    outgoingDrawPending.value = true;
    mp.sendPacket('MP_DRAW_OFFER', {
      roomId: props.onlineCtx.roomId,
      fromFactionId: props.onlineCtx.myFactionId,
    });
    pushFeed(t('cb.f.drawWait'));
    syncHud();
    return;
  }

  // Đấu với Bot / Cốt truyện / Local: Bot cân nhắc dựa trên tương quan lực lượng
  const nowSec = Number(state.elapsed || 0);
  if (nowSec < drawOfferCooldownUntil) {
    const wait = Math.ceil(drawOfferCooldownUntil - nowSec);
    showCmdToast(t('cb.t.drawCd', { s: wait }));
    return;
  }
  if (!window.confirm(t('cb.c.drawBot'))) return;

  const myFid = primaryMobileFid.value || 'F1';
  const calcPower = (isMine) => {
    let p = 0;
    for (const n of state.nodes) {
      if (!n.ownerId || n.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) continue;
      if (isAllyOwner(n.ownerId, myFid) === isMine) p += 30 + Math.floor(n.troops || 0);
    }
    for (const c of state.convoys) {
      if (c.isBandit || c.isSupplyWagon) continue;
      if (isAllyOwner(c.ownerId, myFid) === isMine) p += Math.floor(c.troops || 0);
    }
    return p;
  };
  const myPow = calcPower(true);
  const enemyPow = Math.max(1, calcPower(false));
  const ratio = myPow / enemyPow;
  const accepted = (nowSec >= 45 && ratio >= 0.85) || ratio >= 1.25;

  if (accepted) {
    pushFeed(t('cb.f.drawBotOk'));
    finalizeCeasefireDraw();
  } else {
    drawOfferCooldownUntil = nowSec + 25;
    const reason = nowSec < 45 ? t('cb.r.tooEarly') : t('cb.r.ahead');
    showCmdToast(t('cb.t.drawNo', { r: reason }));
    pushFeed(t('cb.f.drawNo', { r: reason }));
    syncHud();
  }
}

function respondDrawOffer(accepted) {
  if (!incomingDrawOffer.value || !isOnline.value) return;
  const offer = incomingDrawOffer.value;
  incomingDrawOffer.value = null;
  mp.sendPacket('MP_DRAW_RESPONSE', {
    roomId: props.onlineCtx.roomId,
    accepted: Boolean(accepted),
    fromFactionId: props.onlineCtx.myFactionId,
  });
  if (accepted) {
    pushFeed(t('cb.f.drawAcc', { n: offer.fromName }));
    if (props.onlineCtx.isHost) {
      finalizeCeasefireDraw();
    } else {
      mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'CEASEFIRE_AGREED', factionId: props.onlineCtx.myFactionId });
    }
  } else {
    pushFeed(t('cb.f.drawDec', { n: offer.fromName }));
  }
  syncHud();
}

function cleanupFactionRemnants(factionId) {
  if (!state || !factionId) return;
  // 1. Dỡ bỏ toàn bộ Doanh trại tạm (không thể tự tồn tại khi mất sạch thành chính thức)
  const tempCamps = state.nodes.filter((n) => n.ownerId === factionId && n.tier === 'DOANH_TRAI_TAM');
  for (const camp of tempCamps) {
    dismantleTempCamp(camp, false);
  }
  // 2. Xóa xe vận lương, đạo quân chết/0 lính/đang rút về thành không còn tồn tại
  for (let i = state.convoys.length - 1; i >= 0; i -= 1) {
    const c = state.convoys[i];
    if (!c || c.ownerId !== factionId) continue;
    const targetMissing = !state.nodeByCode[c.toCode];
    if (c.isSupplyWagon || c._dead || c.troops <= 0 || c.returning || targetMissing) {
      const f = state.factionById[factionId];
      if (f && c.general) killGeneralInBattle(f, c.general, c.x, c.y, t('cb.r.clash'));
      state.convoys.splice(i, 1);
    }
  }
  // 3. Xóa sạch đạo mai phục, pháo mai phục, chướng ngại vật và đường đang xây của phe mất thành
  if (Array.isArray(state.ambushes) && state.ambushes.length) {
    state.ambushes = state.ambushes.filter((a) => a.ownerId !== factionId);
  }
  if (Array.isArray(state.ambushCannons) && state.ambushCannons.length) {
    state.ambushCannons = state.ambushCannons.filter((ac) => ac.ownerId !== factionId);
  }
  if (Array.isArray(state.archerTowers) && state.archerTowers.length) {
    state.archerTowers = state.archerTowers.filter((tw) => tw.ownerId !== factionId);
  }
  if (Array.isArray(state.barricades) && state.barricades.length) {
    state.barricades = state.barricades.filter((b) => b.ownerId !== factionId);
  }
  if (Array.isArray(state.roadProjects) && state.roadProjects.length) {
    state.roadProjects = state.roadProjects.filter((rp) => rp.ownerId !== factionId);
  }
}

function checkVictory() {
  if (matchEnded.value || !state || isOnlineGuest.value) return;
  const aliveFactions = state.factions.filter((f) => {
    if (f.surrendered) {
      f.eliminated = true;
      cleanupFactionRemnants(f.id);
      return false;
    }
    const hasOfficialNode = state.nodes.some((n) => n.ownerId === f.id && n.tier !== 'DOANH_TRAI_TAM');
    if (!hasOfficialNode) {
      cleanupFactionRemnants(f.id);
    }
    const hasValidCombatConvoy = state.convoys.some(
      (c) => c.ownerId === f.id && !c.isSupplyWagon && !c._dead && !c.returning && c.troops > 0 && Boolean(state.nodeByCode[c.toCode]),
    );
    if (!hasOfficialNode && !hasValidCombatConvoy) {
      f.eliminated = true;
    }
    return !f.eliminated;
  });

  const aliveSideKeys = new Set(aliveFactions.map((f) => (f.teamId && f.teamId !== 'FFA' ? f.teamId : f.id)));

  if (aliveSideKeys.size <= 1) {
    const winningSideKey = Array.from(aliveSideKeys)[0] || (state.factions[0].teamId !== 'FFA' ? state.factions[0].teamId : state.factions[0].id);
    const anySurrendered = state.factions.some((f) => f.surrendered);
    const outcome = anySurrendered ? 'SURRENDER' : 'FULL_CONQUEST';
    const matchResult = buildConquestMatchResult({ winningSideKey, outcome });
    triggerMatchEndCinematic(matchResult, { broadcastHost: true, recordLocal: true });
  }
}

function refreshCachedRegen() {
  if (!state) return;
  // Tính khoảng cách tiền tuyến (<0.02ms) để tự nhận diện Hậu phương sâu (cách tiền tuyến >= 3 thành)
  computeRearGuardDistances(state.nodes, state.adjacency, state.convoys, isAllyOwner);
  // Tính mods, sản lượng lúa, bonus trại kề và cờ bến thủy quân 1 lần mỗi 0.4s (O(N) thay vì lặp 60Hz!)
  const cal = computeBattleCalendar(state.elapsed || 0);
  const modsByFaction = {};
  for (let i = 0; i < state.factions.length; i += 1) {
    const f = state.factions[i];
    f._hasNavalDock = false;
    if (!f.eliminated) modsByFaction[f.id] = computeFactionModifiers(f, state.nodes);
  }
  for (let i = 0; i < state.nodes.length; i += 1) {
    const node = state.nodes[i];
    if (node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) {
      node.cachedRegen = computeNodeRegenPerSec(node, null, state.nodes, state.adjacency);
      node.cachedGrainPerSec = 0;
      node.cachedOutpostBonus = null;
      node.recruitPaused = false;
    } else if (node.ownerId && modsByFaction[node.ownerId]) {
      const f = state.factionById[node.ownerId];
      if (node.tier === 'BEN_THUY_QUAN' && f) f._hasNavalDock = true;
      const pausedRecruit = isNodeRecruitPaused(node, f);
      node.recruitPaused = pausedRecruit;
      const minGarrison = pausedRecruit ? getRearGuardMinGarrison(node) : 0;
      node.rearMinGarrison = minGarrison;
      if (pausedRecruit && (node.troops || 0) >= minGarrison) {
        node.cachedRegen = 0;
      } else {
        const baseRegen = computeNodeRegenPerSec(node, f, state.nodes, state.adjacency, modsByFaction[node.ownerId]);
        const lvMult = 1 + (Math.max(1, Number(node.cityLevel || 1)) - 1) * 0.12;
        const citMult = Number(node.cityRegenMult || 1);
        node.cachedRegen = Math.round(baseRegen * lvMult * citMult * 100) / 100;
      }
      node.cachedGrainPerSec = computeNodeGrainPerSec(node, cal.season);
      node.cachedOutpostBonus = computeAdjacentOutpostBonuses(node, state.nodeByCode, state.adjacency);
    } else {
      node.cachedRegen = 0;
      node.cachedGrainPerSec = 0;
      node.cachedOutpostBonus = null;
      node.recruitPaused = false;
    }
  }
}

function buildOnlineSnapshotPayload(includeFullNodeMeta = false) {
  if (!state) return null;
  const fx = (state.netFxQueue || []).splice(0, 20);
  return {
    savedAt: Date.now(),
    elapsed: Number(state.elapsed.toFixed(2)),
    nodes: state.nodes.map((n) => {
      const base = {
        code: n.code,
        ownerId: n.ownerId,
        troops: Math.floor(n.troops),
        units: n.units ? { ...n.units } : undefined,
        localGrain: Math.round(n.localGrain ?? 0),
        localGrainMax: Math.round(n.localGrainMax || 1400),
        supplyLocked: Boolean(n.supplyLocked),
        cityLevel: Math.max(1, Number(n.cityLevel || 1)),
        population: Math.round(n.population ?? getCityPopulationCap(n) * 0.75),
        populationCap: Math.round(n.populationCap || getCityPopulationCap(n)),
        recruitMode: n.recruitMode || 'auto',
        frontlineDist: Number(n.frontlineDist || 0),
        isDeepRear: Boolean(n.isDeepRear),
        recruitPaused: Boolean(n.recruitPaused),
        rearMinGarrison: Number(n.rearMinGarrison || 0),
        migrationRate: Number((n.migrationRate || 0).toFixed(1)),
        cachedRegen: Number((n.cachedRegen || 0).toFixed(1)),
        wallHp: Math.round(n.wallHp ?? n.wallMaxHp ?? 55),
        wallMaxHp: Math.round(n.wallMaxHp ?? 55),
        grainStore: Math.round(n.grainStore || 0),
        wounded: n.wounded || 0,
        cannonAngle: Number((n.cannonAngle || 0).toFixed(2)),
        stationedIcons: n.stationedIcons || '',
      };
      if (n.tempTimer !== undefined) { base.tempTimer = Math.ceil(n.tempTimer); base.tempMax = n.tempMax; }
      if (n.huntBuff) base.huntBuff = { code: n.huntBuff.code, icon: n.huntBuff.icon, name: n.huntBuff.name };
      if (includeFullNodeMeta || n.tier === 'DOANH_TRAI_TAM') {
        base.name = n.name; base.short = n.short; base.tier = n.tier;
        base.x = Math.round(n.x); base.y = Math.round(n.y);
      }
      return base;
    }),
    convoys: state.convoys.map((c) => ({
      id: c.id, ownerId: c.ownerId, color: c.color, isBandit: Boolean(c.isBandit), edgeKey: c.edgeKey,
      fromCode: c.fromCode, toCode: c.toCode, isReinforce: Boolean(c.isReinforce),
      finalToCode: c.finalToCode || c.toCode, originCode: c.originCode || c.fromCode,
      routeCodes: Array.isArray(c.routeCodes) ? c.routeCodes : [c.fromCode, c.toCode],
      routeIdx: Number(c.routeIdx || 0), spawnedAt: Number(c.spawnedAt || 0), returning: Boolean(c.returning),
      isSupplyWagon: Boolean(c.isSupplyWagon), dominantUnit: c.dominantUnit || 'INFANTRY',
      units: c.units ? { ...c.units } : undefined,
      grain: Math.round(c.grain || 0), maxGrain: Math.round(c.maxGrain || 0),
      x: Math.round(c.x), y: Math.round(c.y), tx: Math.round(c.tx), ty: Math.round(c.ty),
      onWater: Boolean(c.onWater),
      shipType: c.shipType || null,
      isFireShip: Boolean(c.isFireShip),
      troops: c.troops, speed: Math.round(c.speed), attackBonus: Number((c.attackBonus || 0).toFixed(2)), phase: Number((c.phase || 0).toFixed(2)),
      general: c.general ? { role: c.general.role, heroId: c.general.heroId || null, archetype: c.general.archetype || null, portrait: c.general.portrait || null, isApprentice: Boolean(c.general.isApprentice), stars: c.general.stars || 1, rarity: c.general.rarity || null, name: c.general.name, hp: Math.round(c.general.hp), maxHp: Math.round(c.general.maxHp) } : null,
    })),
    projectiles: state.projectiles.slice(-26).map((p) => ({
      sx: Math.round(p.sx), sy: Math.round(p.sy), tx: Math.round(p.tx), ty: Math.round(p.ty),
      t: Number(Math.max(0, Math.min(1, p.t)).toFixed(2)),
      duration: Number((p.duration || 0.35).toFixed(2)),
      arc: Math.round(p.arc || 24),
      color: p.color,
      fire: Boolean(p.fire),
      isCannon: Boolean(p.isCannon),
    })),
    fx,
    riverShiftPhase: Number((state.riverShiftPhase || 0).toFixed(2)),
    weather: state.weather ? { code: state.weather.code, timer: Math.ceil(state.weatherTimer || 0) } : null,
    ambushes: (state.ambushes || []).map((a) => ({
      id: a.id, ownerId: a.ownerId, color: a.color, aCode: a.aCode, bCode: a.bCode, edgeKey: a.edgeKey,
      x: Math.round(a.x), y: Math.round(a.y), tx: Math.round(a.tx), ty: Math.round(a.ty),
      troops: Math.floor(a.troops), speed: Math.round(a.speed), status: a.status,
      strikeRange: a.strikeRange, timer: Math.ceil(a.timer),
    })),
    barricades: state.barricades.map((b) => ({
      id: b.id, edgeKey: b.edgeKey, x: Math.round(b.x), y: Math.round(b.y), angle: Number((b.angle || 0).toFixed(2)),
      ownerId: b.ownerId, color: b.color, hp: b.hp, timer: Math.ceil(b.timer),
    })),
    ambushCannons: state.ambushCannons.map((ac) => ({
      id: ac.id, ownerId: ac.ownerId, color: ac.color, edgeKey: ac.edgeKey, aCode: ac.aCode, bCode: ac.bCode,
      x: Math.round(ac.x), y: Math.round(ac.y), angle: Number((ac.angle || 0).toFixed(2)),
      hp: ac.hp, maxHp: ac.maxHp, timer: Math.ceil(ac.timer), maxTimer: ac.maxTimer,
      range: ac.range, revealedTimer: Number((ac.revealedTimer || 0).toFixed(1)),
    })),
    archerTowers: (state.archerTowers || []).map((tw) => ({
      id: tw.id, ownerId: tw.ownerId, color: tw.color, edgeKey: tw.edgeKey, aCode: tw.aCode, bCode: tw.bCode,
      x: Math.round(tw.x), y: Math.round(tw.y), angle: Number((tw.angle || 0).toFixed(2)),
      hp: tw.hp, maxHp: tw.maxHp, timer: Math.ceil(tw.timer), maxTimer: tw.maxTimer,
      range: tw.range, fireGlow: Number((tw.fireGlow || 0).toFixed(1)),
    })),
    navalStakes: (state.navalStakes || []).map((st) => ({
      id: st.id, ownerId: st.ownerId, color: st.color, aCode: st.aCode, bCode: st.bCode,
      x: Math.round(st.x), y: Math.round(st.y), angle: Number((st.angle || 0).toFixed(2)),
      hp: st.hp, maxHp: st.maxHp, timer: Math.ceil(st.timer), maxTimer: st.maxTimer,
    })),
    customRoads: state.customRoads,
    roadProjects: state.roadProjects,
    factions: state.factions.map((f) => ({
      id: f.id, items: f.items, speedBoostTimer: Math.ceil(f.speedBoostTimer || 0), eliminated: f.eliminated, surrendered: f.surrendered,
      grain: Math.round(f.grain ?? GRAIN_LOGISTICS_RULES.INITIAL_GRAIN),
      grainNet: Number((f.grainNet || 0).toFixed(1)),
      citiesCaptured: f.citiesCaptured, banditsCleared: f.banditsCleared, enemyTroopsDefeated: f.enemyTroopsDefeated,
      siegeKilled: f.siegeKilled || 0, troopsLost: f.troopsLost || 0, foodSent: Math.round(f.foodSent || 0),
      generals: (f.generals || []).map((g) => ({
        role: g.role, name: g.name, hp: Math.round(g.hp ?? g.maxHp ?? 120), maxHp: Math.round(g.maxHp ?? 120),
        status: g.status, dead: Boolean(g.dead), stationedCode: g.stationedCode, recovering: Boolean(g.recovering), marchingConvoyId: g.marchingConvoyId || null,
      })),
    })),
    feed: state.feed.slice(0, 8),
  };
}

function saveSessionSnapshot(sendToServer = false) {
  if (!state || matchEnded.value || isObserver.value || !props.sessionMeta) return;
  const snapshot = buildOnlineSnapshotPayload(true);
  if (!snapshot) return;
  saveActiveMatchState({
    ...props.sessionMeta,
    elapsed: Math.floor(state.elapsed || 0),
    snapshot,
  });
  if (sendToServer && props.sessionMeta.roomId) {
    mp.saveMatchSnapshot({
      matchId: props.sessionMeta.matchId,
      roomId: props.sessionMeta.roomId,
      snapshot,
      meta: {
        title: props.sessionMeta.title,
        isRanked: props.sessionMeta.isRanked,
        teamSize: props.sessionMeta.teamSize,
      },
    });
  }
}

function broadcastOnlineSnapshot(useBeacon = false) {
  if (!state || !props.onlineCtx?.isHost || !props.onlineCtx?.roomId) return;
  if (!useBeacon && hostSyncHoldTimer > 0 && state.elapsed < 1.5) return;
  const snapshot = buildOnlineSnapshotPayload(useBeacon);
  if (!snapshot) return;
  mp.cacheSnapshot(props.onlineCtx.roomId, 'CONQUEST', snapshot);
  mp.sendPacket('MP_CONQUEST_STATE', {
    roomId: props.onlineCtx.roomId,
    snapshot,
  });
  if (useBeacon) {
    mp.persistSnapshotBeacon(props.onlineCtx.roomId, 'CONQUEST', snapshot);
  }
}

function applyOnlineSnapshot(snap) {
  if (!state || !snap) return;
  state.elapsed = snap.elapsed ?? state.elapsed;
  hostSyncHoldTimer = 0;
  guestSyncWatchdog = 0;
  const incomingCodes = new Set();
  for (const sn of snap.nodes || []) {
    incomingCodes.add(sn.code);
    let node = state.nodeByCode[sn.code];
    if (!node) {
      node = {
        ...sn, regionCode: 'CAMP', regionName: '', trait: 'QUAN_AI', terrain: 'DONG_BANG',
        troopFrac: 0, woundedFrac: 0, farmedOnce: false, pulse: 0, flash: 0.3, siegeShake: 0, burnTimer: 0,
      };
      measureAndCacheNodeLabel(node);
      state.nodes.push(node);
      state.nodeByCode[node.code] = node;
    } else {
      const ownerChanged = node.ownerId !== sn.ownerId;
      const wallDamaged = sn.wallHp !== undefined && node.wallHp !== undefined && sn.wallHp < node.wallHp - 1;
      const troopsLost = sn.troops < node.troops - 2 && !ownerChanged;
      node.ownerId = sn.ownerId;
      node.troops = sn.troops;
      if (sn.units) node.units = { ...sn.units };
      else node.units = normalizeUnitMix(node.units || createUnitMix(sn.troops), sn.troops);
      if (sn.localGrain !== undefined) node.localGrain = sn.localGrain;
      if (sn.localGrainMax !== undefined) node.localGrainMax = sn.localGrainMax;
      if (sn.supplyLocked !== undefined) node.supplyLocked = Boolean(sn.supplyLocked);
      if (sn.cityLevel !== undefined) node.cityLevel = Math.max(1, Number(sn.cityLevel || 1));
      if (sn.population !== undefined) node.population = sn.population;
      if (sn.populationCap !== undefined) node.populationCap = sn.populationCap;
      if (sn.recruitMode !== undefined) node.recruitMode = sn.recruitMode;
      if (sn.frontlineDist !== undefined) node.frontlineDist = sn.frontlineDist;
      if (sn.isDeepRear !== undefined) node.isDeepRear = Boolean(sn.isDeepRear);
      if (sn.recruitPaused !== undefined) node.recruitPaused = Boolean(sn.recruitPaused);
      if (sn.rearMinGarrison !== undefined) node.rearMinGarrison = Number(sn.rearMinGarrison || 0);
      if (sn.migrationRate !== undefined) node.migrationRate = sn.migrationRate;
      node.cachedRegen = sn.cachedRegen;
      if (sn.wallHp !== undefined) node.wallHp = sn.wallHp;
      if (sn.wallMaxHp !== undefined) node.wallMaxHp = sn.wallMaxHp;
      if (sn.grainStore !== undefined) node.grainStore = sn.grainStore;
      node.wounded = sn.wounded || 0;
      node.tempTimer = sn.tempTimer;
      node.tempMax = sn.tempMax;
      node.huntBuff = sn.huntBuff || null;
      if (sn.cannonAngle !== undefined) node.cannonAngle = sn.cannonAngle;
      node.stationedIcons = sn.stationedIcons || '';
      if (ownerChanged) {
        node.siegeShake = 1.2;
        node.flash = 0.6;
        node.burnTimer = 4.5;
        spawnRing(node.x, node.y, '#ffe078', 78);
        playArenaSfx('capture', muted.value);
      } else if (wallDamaged) {
        node.siegeShake = 0.9;
        node.burnTimer = Math.max(node.burnTimer || 0, 2.2);
        playArenaSfx(sn.wallHp <= 0 ? 'wall_break' : 'siege', muted.value);
      } else if (troopsLost && state.convoys.some((c) => Math.hypot(c.x - node.x, c.y - node.y) < 95)) {
        node.siegeShake = 0.7;
      }
    }
  }
  for (let i = state.nodes.length - 1; i >= 0; i -= 1) {
    if (!incomingCodes.has(state.nodes[i].code)) {
      delete state.nodeByCode[state.nodes[i].code];
      state.nodes.splice(i, 1);
    }
  }
  const prevConvoyById = Object.fromEntries((state.convoys || []).map((c) => [c.id, c]));
  state.convoys = (snap.convoys || []).map((c) => {
    const old = prevConvoyById[c.id];
    const tookDmg = old && c.troops < old.troops;
    const wps = old?.waypoints || (c.fromCode && c.toCode ? getOrientedWaypoints(c.fromCode, c.toCode) : []);
    return {
      ...c,
      waypoints: wps,
      wpIdx: old?.wpIdx ?? Math.min(1, Math.max(0, wps.length - 1)),
      healedAtRelays: new Set(),
      dustTimer: 0.25,
      volleyTimer: c.isSupplyWagon ? 99 : 0.5,
      hitShake: tookDmg ? 0.95 : (old?.hitShake || 0),
      hitFlash: tookDmg ? 0.45 : (old?.hitFlash || 0),
    };
  });
  if (Array.isArray(snap.projectiles)) {
    const prevCount = state.projectiles.length;
    state.projectiles = snap.projectiles.map((p) => ({
      sx: p.sx, sy: p.sy, tx: p.tx, ty: p.ty,
      t: p.t, duration: p.duration || 0.35, arc: p.arc || 24,
      color: p.color || '#ffe49e', fire: Boolean(p.fire), isCannon: Boolean(p.isCannon),
    }));
    if (state.projectiles.length > prevCount) {
      const hasCannon = state.projectiles.some((p) => p.isCannon && p.t < 0.25);
      playArenaSfx(hasCannon ? 'cannon' : 'shoot', muted.value);
    }
  }
  if (Array.isArray(snap.fx)) {
    for (const ev of snap.fx) {
      if (ev.k === 'ex') {
        spawnExplosion(ev.x, ev.y, ev.r || 64, ev.c || '#ff7b24', true, true);
        spawnSmoke(ev.x, ev.y, 2, true);
        spawnParticles(ev.x, ev.y, ev.c || '#ff9436', 8, 1.05, true);
      } else if (ev.k === 'sl') {
        spawnClashSlashes(ev.x, ev.y, ev.c || '#fff2c2', ev.n || 2, true);
        spawnParticles(ev.x, ev.y, '#ffe699', 5, 0.85, false);
      } else if (ev.k === 'mf') {
        spawnMuzzleFlash(ev.x, ev.y, ev.a || 0, true);
        spawnSmoke(ev.x, ev.y, 1, false);
      } else if (ev.k === 'fl') {
        spawnFloat(ev.x, ev.y, ev.t, ev.c || '#ffe59c', true);
      } else if (ev.k === 'sfx' && ev.s) {
        playArenaSfx(ev.s, muted.value);
      }
    }
  }
  if (typeof snap.riverShiftPhase === 'number' && Math.abs(snap.riverShiftPhase - (state.riverShiftPhase || 0)) > 0.05) {
    state.riverShiftPhase = snap.riverShiftPhase;
    shiftAllRivers(state.riverShiftPhase);
  }
  if (snap.weather?.code && CONQUEST_WEATHER_EVENTS[snap.weather.code]) {
    state.weather = CONQUEST_WEATHER_EVENTS[snap.weather.code];
    state.weatherTimer = snap.weather.timer ?? state.weatherTimer;
  }
  if (Array.isArray(snap.ambushes)) {
    state.ambushes = snap.ambushes.map((a) => ({ ...a }));
    if (selectedAmbushId.value && !state.ambushes.some((a) => a.id === selectedAmbushId.value)) {
      selectedAmbushId.value = null;
    }
  }
  state.barricades = (snap.barricades || []).map((b) => ({ ...b, hitShake: 0 }));
  state.ambushCannons = (snap.ambushCannons || []).map((ac) => ({ ...ac, recoil: 0, hitShake: 0, cd: ac.cd ?? 0.6 }));
  state.archerTowers = (snap.archerTowers || []).map((tw) => ({ ...tw, recoil: 0, hitShake: 0, cd: tw.cd ?? 0.5 }));
  state.navalStakes = (snap.navalStakes || []).map((st) => ({ ...st, hitShake: 0 }));
  state.customRoads = snap.customRoads || [];
  state.roadProjects = snap.roadProjects || [];
  const existingEdges = new Set(state.edgeMeta.map((e) => e.key));
  for (const cr of state.customRoads) {
    if (!state.adjacency.has(cr.aCode)) state.adjacency.set(cr.aCode, new Set());
    if (!state.adjacency.has(cr.bCode)) state.adjacency.set(cr.bCode, new Set());
    state.adjacency.get(cr.aCode).add(cr.bCode);
    state.adjacency.get(cr.bCode).add(cr.aCode);
    const ek = cr.key || edgeKeyOf(cr.aCode, cr.bCode);
    if (!existingEdges.has(ek)) {
      existingEdges.add(ek);
      state.edges.push([cr.aCode, cr.bCode]);
      state.edgeMeta.push({ a: cr.aCode, b: cr.bCode, key: ek });
      const na = state.nodeByCode[cr.aCode];
      const nb = state.nodeByCode[cr.bCode];
      if (na && nb && !state.edgeWaypoints[ek]) {
        state.edgeWaypoints[ek] = buildCurvedRoadWaypoints(na, nb, state.terrainFeatures?.mountains || [], ek.length * 17);
      }
    }
  }
  ensureStateRoadConnectivity();
  for (const sf of snap.factions || []) {
    const f = state.factionById[sf.id];
    if (f) {
      f.items = sf.items || [];
      f.speedBoostTimer = sf.speedBoostTimer || 0;
      f.eliminated = Boolean(sf.eliminated);
      if (sf.grain !== undefined) f.grain = sf.grain;
      if (sf.grainNet !== undefined) f.grainNet = sf.grainNet;
      if (sf.surrendered !== undefined) f.surrendered = Boolean(sf.surrendered);
      if (sf.citiesCaptured !== undefined) f.citiesCaptured = sf.citiesCaptured;
      if (sf.banditsCleared !== undefined) f.banditsCleared = sf.banditsCleared;
      if (sf.enemyTroopsDefeated !== undefined) f.enemyTroopsDefeated = sf.enemyTroopsDefeated;
      if (sf.siegeKilled !== undefined) f.siegeKilled = sf.siegeKilled;
      if (sf.troopsLost !== undefined) f.troopsLost = sf.troopsLost;
      if (sf.foodSent !== undefined) f.foodSent = sf.foodSent;
      if (Array.isArray(sf.generals)) {
        for (const sg of sf.generals) {
          const g = (f.generals || []).find((x) => x.role === sg.role);
          if (g) {
            g.hp = sg.hp;
            g.maxHp = sg.maxHp;
            g.status = sg.status;
            g.dead = Boolean(sg.dead || sg.status === 'TU_TRAN');
            g.stationedCode = sg.stationedCode;
            g.recovering = Boolean(sg.recovering);
            g.marchingConvoyId = sg.marchingConvoyId || null;
          }
        }
      }
    }
  }
  if (Array.isArray(snap.feed) && snap.feed.length) state.feed = snap.feed;
  refreshStationedIcons();
  refreshCachedRegen();
  syncHud();
}

function updateSimulation(dt) {
  if (!state || isModalBlocking()) return;
  if (matchEnded.value) {
    // Slow-motion cinematic cuối trận: chỉ chạy hiệu ứng hạt, sóng, cờ bay mượt 60 FPS — không chạy giao tranh
    const slowDt = dt * 0.32;
    state.elapsed += slowDt;
    endCinematicElapsed += dt;
    endFireworkAccum += dt;
    updateAmbientLife(state.ambient, W, H, state.elapsed, slowDt);
    if (endOverlay.value?.type === 'VICTORY' && endFireworkAccum >= 0.45 && endCinematicElapsed < 2.5) {
      endFireworkAccum = 0;
      const fx = W * 0.5 + camPanX + (Math.random() - 0.5) * (W / Math.max(1, zoomLevel.value)) * 0.65;
      const fy = H * 0.5 + camPanY + (Math.random() - 0.5) * (H / Math.max(1, zoomLevel.value)) * 0.55;
      const cols = ['#ffe066', '#ff9f43', '#7dffb2', '#fff3c4'];
      const c = cols[Math.floor(Math.random() * cols.length)];
      spawnRing(fx, fy, c, 210);
      spawnParticles(fx, fy, c, 14, 1.4, false);
    }
    for (let i = state.rings.length - 1; i >= 0; i -= 1) {
      const r = state.rings[i];
      r.life -= dt * 0.7;
      r.r += (r.maxR - r.r) * Math.min(1, dt * 4.5);
      if (r.life <= 0) state.rings.splice(i, 1);
    }
    for (let i = state.explosions.length - 1; i >= 0; i -= 1) {
      const ex = state.explosions[i];
      ex.life -= dt * 0.7;
      ex.r += (ex.maxR - ex.r) * Math.min(1, dt * 5);
      if (ex.life <= 0) state.explosions.splice(i, 1);
    }
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.x += pt.vx * slowDt;
      pt.y += pt.vy * slowDt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      pt.life -= dt * 0.55;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floats.length - 1; i >= 0; i -= 1) {
      state.floats[i].y -= 14 * dt;
      state.floats[i].life -= dt * 0.6;
      if (state.floats[i].life <= 0) state.floats.splice(i, 1);
    }
    return;
  }
  if (isOnlineGuest.value) {
    // Máy khách (điện thoại/PC Guest) chạy nội suy mượt 60fps ĐẦY ĐỦ: lính chạy, đạn bay, nổ, rung cục bộ, khói lửa!
    state.elapsed += dt;
    guestSyncWatchdog += dt;
    if (guestSyncWatchdog >= 2.2 && props.onlineCtx?.roomId) {
      guestSyncWatchdog = 0;
      mp.sendPacket('MP_SYNC_REQUEST', { roomId: props.onlineCtx.roomId });
    }
    updateKeyboardNavigation(dt);
    updateAmbientLife(state.ambient, W, H, state.elapsed, dt);
    for (let i = 0; i < state.nodes.length; i += 1) {
      const n = state.nodes[i];
      if (n.flash > 0) n.flash = Math.max(0, n.flash - dt);
      if (n.siegeShake > 0) n.siegeShake = Math.max(0, n.siegeShake - dt * 3.2);
      if (n.burnTimer > 0) n.burnTimer = Math.max(0, n.burnTimer - dt);
      if (n.cannonRecoil > 0) n.cannonRecoil = Math.max(0, n.cannonRecoil - dt * 4);
      if (n.huntBuff) n.pulse += dt * 4;
    }
    const guestCal = computeBattleCalendar(state.elapsed);
    for (let i = 0; i < state.convoys.length; i += 1) {
      const c = state.convoys[i];
      if (c.hitShake > 0) c.hitShake = Math.max(0, c.hitShake - dt * 5);
      if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt * 4);
      const dx = c.tx - c.x;
      const dy = c.ty - c.y;
      const d = Math.hypot(dx, dy);
      if (d > 10) {
        const hasDock = state.nodes.some((n) => n.ownerId === c.ownerId && n.tier === 'BEN_THUY_QUAN');
        const terr = computePointTerrainEffect(c.x, c.y, dx / d, state.terrainFeatures, state.weather, {
          elapsed: state.elapsed,
          season: guestCal.season,
          hasNavalDock: hasDock,
          nodes: state.nodes,
        });
        c.onWater = terr.onWater;
        const cOwnerF = !c.isBandit ? state.factionById[c.ownerId] : null;
        const grainSpeedMult = cOwnerF ? evaluateGrainStatus(cOwnerF.grain ?? GRAIN_LOGISTICS_RULES.INITIAL_GRAIN).speedMult : 1;
        const fromTerrMult = getTerrainTacticalInfo(state.nodeByCode[c.fromCode]?.terrain).marchSpeedMult || 1;
        c.x += (dx / d) * c.speed * terr.speedMult * grainSpeedMult * fromTerrMult * dt;
        c.y += (dy / d) * c.speed * terr.speedMult * grainSpeedMult * fromTerrMult * dt;
      }
    }
    for (let i = 0; i < (state.ambushes || []).length; i += 1) {
      const am = state.ambushes[i];
      if (am.status === 'MOVING') {
        const dx = am.tx - am.x;
        const dy = am.ty - am.y;
        const d = Math.hypot(dx, dy);
        if (d > 10) {
          am.x += (dx / d) * (am.speed || 44) * dt;
          am.y += (dy / d) * (am.speed || 44) * dt;
        }
      }
    }
    for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
      const p = state.projectiles[i];
      p.t += dt / Math.max(0.12, p.duration || 0.35);
      if (p.t >= 1) {
        if (p.isCannon) spawnExplosion(p.tx, p.ty, 68, '#ff6d1f', true, true);
        state.projectiles.splice(i, 1);
      }
    }
    for (let i = state.rings.length - 1; i >= 0; i -= 1) {
      const r = state.rings[i];
      r.life -= dt;
      r.r += (r.maxR - r.r) * Math.min(1, dt * 9);
      if (r.life <= 0) state.rings.splice(i, 1);
    }
    for (let i = state.explosions.length - 1; i >= 0; i -= 1) {
      const ex = state.explosions[i];
      ex.life -= dt;
      ex.r += (ex.maxR - ex.r) * Math.min(1, dt * 11);
      if (ex.life <= 0) state.explosions.splice(i, 1);
    }
    for (let i = state.slashes.length - 1; i >= 0; i -= 1) {
      state.slashes[i].life -= dt;
      if (state.slashes[i].life <= 0) state.slashes.splice(i, 1);
    }
    for (let i = state.muzzleFlashes.length - 1; i >= 0; i -= 1) {
      state.muzzleFlashes[i].life -= dt;
      if (state.muzzleFlashes[i].life <= 0) state.muzzleFlashes.splice(i, 1);
    }
    for (let i = state.scorchMarks.length - 1; i >= 0; i -= 1) {
      state.scorchMarks[i].life -= dt;
      if (state.scorchMarks[i].life <= 0) state.scorchMarks.splice(i, 1);
    }
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      if (pt.gravity) pt.vy += pt.gravity * dt;
      pt.vx *= 0.92; pt.vy *= 0.92; pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floats.length - 1; i >= 0; i -= 1) {
      state.floats[i].y -= 26 * dt;
      state.floats[i].life -= dt;
      if (state.floats[i].life <= 0) state.floats.splice(i, 1);
    }
    // Guest trong trận Rank/Online cũng chạy bộ đếm Tự vận lương mỗi 4s (gửi lệnh lên Host qua Socket.IO)
    autoSupplyAccum += dt;
    if (autoSupplyAccum >= 4.0) {
      autoSupplyAccum = 0;
      runAutoSupplyTick();
    }
    return;
  }
  state.elapsed += dt;
  updateKeyboardNavigation(dt);
  updateAmbientLife(state.ambient, W, H, state.elapsed, dt);

  // 1. LỊCH NĂM & 4 MÙA CHIẾN TRẬN (Năm 1 -> Năm 2 -> Năm 3... · Xuân/Hạ/Thu/Đông!)
  const cal = computeBattleCalendar(state.elapsed);
  const seasonKey = `${cal.year}-${cal.seasonIdx}`;
  if (seasonKey !== state.lastSeasonKey) {
    state.lastSeasonKey = seasonKey;
    pushFeed(t('cb.f.season', { y: cal.year, i: cal.season.icon, n: cal.season.name.toUpperCase(), s: cal.season.summary }));
    spawnFloat(W * 0.5, 130, t('cb.fl.season', { y: cal.year, i: cal.season.icon, n: cal.season.name.toUpperCase() }), cal.season.color);
    playSyncSfx('drum');
    // Sang Năm mới -> Sông đổi dòng chảy tự nhiên theo mùa lũ!
    if (cal.seasonIdx === 0 && cal.year > 1 && (state.terrainFeatures?.rivers?.length || state.terrainFeatures?.river)) {
      state.riverShiftPhase = (state.riverShiftPhase || 0) + 0.72;
      shiftAllRivers(state.riverShiftPhase);
      const rName = state.terrainFeatures.river?.name || t('cb.greatRivers');
      pushFeed(t('cb.f.river', { r: rName, y: cal.year }));
      spawnFloat(W * 0.5, 220, t('cb.fl.river'), '#7ae8ff');
    }
  }

  // 2. CHU KỲ 8 LOẠI THỜI TIẾT ĐA DẠNG THEO MÙA & NGỮ CẢNH ĐỊA HÌNH THỰC CỦA KHUNG MAP!
  state.weatherTimer = (state.weatherTimer ?? 18) - dt;
  if (state.weatherTimer <= 0) {
    const nextW = rollNextWeather(state.weather?.code, state.biome?.id, cal.season.code, state.theaterContext);
    state.weather = nextW;
    state.weatherTimer = nextW.durationSec;
    pushFeed(t('cb.f.weather', { i: nextW.icon, c: cal.shortLabel, n: nextW.name, s: nextW.summary }));
    spawnFloat(W * 0.5, 190, `${nextW.icon} ${nextW.name.toUpperCase()}!`, nextW.color);
    if (nextW.code === 'NUOC_LEN' && (state.terrainFeatures?.rivers?.length || state.terrainFeatures?.river)) {
      // Lũ lớn làm khúc sông uốn lượn dịch dòng nhẹ!
      state.riverShiftPhase = (state.riverShiftPhase || 0) + 0.42;
      shiftAllRivers(state.riverShiftPhase);
    }
    if (nextW.code !== 'QUANG_DANG') playSyncSfx('drum');
  }

  // 2b. KINH TẾ LƯƠNG THỰC DÀI HẠN (cập nhật cân bằng ròng mỗi 0.25s = 4Hz, cộng dồn mỗi frame -> không quét O(F×N) 60Hz!)
  grainBalAccum += dt;
  const shouldRefreshGrainBal = grainBalAccum >= 0.25;
  if (shouldRefreshGrainBal) grainBalAccum = 0;
  for (let i = 0; i < state.factions.length; i += 1) {
    const f = state.factions[i];
    if (f.eliminated) continue;
    if (shouldRefreshGrainBal || f.grainNet === undefined) {
      const bal = computeFactionGrainBalance(f, state.nodes, state.convoys, cal.season);
      f.grainNet = bal.netPerSec;
    }
    const netRate = Number(f.grainNet || 0);
    f.grain = Math.max(0, Math.min(GRAIN_LOGISTICS_RULES.MAX_GRAIN, Number(f.grain ?? GRAIN_LOGISTICS_RULES.INITIAL_GRAIN) + netRate * dt));
    if (f.grainWarnCd > 0) f.grainWarnCd -= dt;
    if (f.grain < GRAIN_LOGISTICS_RULES.STARVE_THRESHOLD && f.grainWarnCd <= 0) {
      f.grainWarnCd = 24;
      pushFeed(t('cb.f.lowGrain', { f: f.baseName, g: Math.round(f.grain), net: (netRate >= 0 ? '+' : '') + netRate }));
    }
  }
  for (let i = 0; i < state.nodes.length; i += 1) {
    const nd = state.nodes[i];
    const maxStore = CITY_TIER_RULES[nd.tier]?.grainLoot || (nd.tier === 'DO_THANH' ? 45 : nd.tier === 'TRONG_TRAN' ? 30 : 18);
    if ((nd.grainStore ?? maxStore) < maxStore) {
      nd.grainStore = Math.min(maxStore, (nd.grainStore || 0) + dt * 0.45);
    }
  }

  // Cập nhật các Đạo Quân Mai Phục (chạy tới vị trí -> ẩn mình ven đường -> chờ lệnh chủ động!)
  for (let i = state.ambushes.length - 1; i >= 0; i -= 1) {
    const am = state.ambushes[i];
    am.timer -= dt;
    if (am.timer <= 0 || am.troops <= 0) {
      // Nếu thành gốc (vd: Doanh trại tạm) đã biến mất khiến triggerAmbushMarchTo trả false -> xóa luôn tránh kẹt vĩnh viễn!
      if (am.troops <= 0 || !triggerAmbushMarchTo(am.ownerId, am.id, am.aCode)) {
        state.ambushes.splice(i, 1);
      }
      continue;
    }
    if (am.status === 'MOVING') {
      const dx = am.tx - am.x;
      const dy = am.ty - am.y;
      const d = Math.hypot(dx, dy);
      if (d <= 14) {
        am.x = am.tx;
        am.y = am.ty;
        am.status = 'HIDDEN';
        spawnRing(am.x, am.y, '#74f5a8', 48);
        spawnFloat(am.x, am.y - 26, t('cb.fl.ambHid'), '#9ef5bc');
      } else {
        const terr = computePointTerrainEffect(am.x, am.y, dx / d, state.terrainFeatures, state.weather);
        am.x += (dx / d) * am.speed * terr.speedMult * dt;
        am.y += (dy / d) * am.speed * terr.speedMult * dt;
      }
    } else if (am.status === 'HIDDEN') {
      // Nếu là đạo quân Mai Phục của Bot AI và có địch yếu/ngang tầm đi ngang qua -> AI chủ động tập kích!
      const ownerF = state.factionById[am.ownerId];
      if (ownerF?.isAi) {
        const victim = state.convoys.find((cv) => !isAllyOwner(cv.ownerId, am.ownerId) && Math.hypot(cv.x - am.x, cv.y - am.y) <= 165);
        if (victim) triggerAmbushStrike(am.ownerId, am.id);
      }
    }
  }

  for (let i = state.roadProjects.length - 1; i >= 0; i -= 1) {
    const rp = state.roadProjects[i];
    rp.progress += dt;
    if (rp.progress >= rp.duration) {
      const a = state.nodeByCode[rp.aCode];
      const b = state.nodeByCode[rp.bCode];
      if (a && b && !state.adjacency.get(rp.aCode)?.has(rp.bCode)) {
        state.adjacency.get(rp.aCode)?.add(rp.bCode);
        state.adjacency.get(rp.bCode)?.add(rp.aCode);
        state.edges.push([rp.aCode, rp.bCode]);
        state.edgeMeta.push({ a: rp.aCode, b: rp.bCode, key: rp.key });
        state.edgeWaypoints[rp.key] = buildCurvedRoadWaypoints(a, b, state.terrainFeatures?.mountains || [], rp.key.length * 17);
        state.customRoads.push({ key: rp.key, aCode: rp.aCode, bCode: rp.bCode, ownerId: rp.ownerId, color: rp.color });
        spawnRing((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffe078', 70);
        spawnFloat((a.x + b.x) / 2, (a.y + b.y) / 2 - 20, t('cb.fl.roadDone', { a: a.short, b: b.short }), '#9df7bc');
        pushFeed(t('cb.f.roadDone', { a: a.name, b: b.name }));
        playArenaSfx('revive', muted.value);
      }
      state.roadProjects.splice(i, 1);
    }
  }

  for (let i = state.nodes.length - 1; i >= 0; i -= 1) {
    const n = state.nodes[i];
    if (n.tier === 'DOANH_TRAI_TAM' && typeof n.tempTimer === 'number') {
      n.tempTimer -= dt;
      if (n.tempTimer <= 0) dismantleTempCamp(n, true);
    }
  }

  for (let i = 0; i < state.factions.length; i += 1) {
    const f = state.factions[i];
    if (f.speedBoostTimer > 0) f.speedBoostTimer = Math.max(0, f.speedBoostTimer - dt);
    tickGeneralHealing(f, state.nodeByCode, dt);
  }
  for (let i = state.barricades.length - 1; i >= 0; i -= 1) {
    const b = state.barricades[i];
    b.timer -= dt;
    if (b.hitShake > 0) b.hitShake = Math.max(0, b.hitShake - dt * 5);
    if (b.timer <= 0 || b.hp <= 0) {
      spawnSmoke(b.x, b.y, 3);
      state.barricades.splice(i, 1);
    }
  }

  // Hệ số tầm bắn Pháo & Cung theo Ngày/Đêm (ban đêm thiếu ánh sáng -> phải lại gần hơn mới bắn được!)
  const simDayNight = computeBattleDayNight(state.elapsed, state.weather?.code);
  const cannonNightMult = simDayNight.cannonRangeMult ?? 1.0;
  const archerNightMult = simDayNight.archerRangeMult ?? 1.0;

  // Pháo Mai Phục dọc đường: tự phục kích bắn nổ lan đoàn quân địch (giảm tầm ban đêm)
  for (let i = state.ambushCannons.length - 1; i >= 0; i -= 1) {
    const ac = state.ambushCannons[i];
    ac.timer -= dt;
    if (ac.recoil > 0) ac.recoil = Math.max(0, ac.recoil - dt * 4.5);
    if (ac.hitShake > 0) ac.hitShake = Math.max(0, ac.hitShake - dt * 5);
    if (ac.revealedTimer > 0) ac.revealedTimer = Math.max(0, ac.revealedTimer - dt);
    if (ac.timer <= 0 || ac.hp <= 0) {
      spawnSmoke(ac.x, ac.y, 4, true);
      state.ambushCannons.splice(i, 1);
      continue;
    }
    ac.cd = (ac.cd || 0) - dt;
    if (ac.cd <= 0 && state.convoys.length > 0) {
      let bestTarget = null;
      let bestDist = (ac.range || ENGINEERING_RULES.CONQUEST.CANNON_RANGE) * cannonNightMult;
      for (let k = 0; k < state.convoys.length; k += 1) {
        const cv = state.convoys[k];
        if (isAllyOwner(cv.ownerId, ac.ownerId) || cv.troops <= 0) continue;
        const d = Math.hypot(cv.x - ac.x, cv.y - ac.y);
        if (d <= bestDist) {
          bestDist = d;
          bestTarget = cv;
        }
      }
      if (bestTarget) {
        ac.cd = ac.interval || ENGINEERING_RULES.CONQUEST.CANNON_INTERVAL;
        ac.angle = Math.atan2(bestTarget.y - ac.y, bestTarget.x - ac.x);
        ac.recoil = 1;
        ac.hitShake = 0.7;
        ac.revealedTimer = 4.2;
        const cdx = bestTarget.tx - bestTarget.x;
        const cdy = bestTarget.ty - bestTarget.y;
        const cLen = Math.max(1, Math.hypot(cdx, cdy));
        const aimX = bestTarget.x + (cdx / cLen) * bestTarget.speed * 0.34;
        const aimY = bestTarget.y + (cdy / cLen) * bestTarget.speed * 0.34;
        const mx = ac.x + Math.cos(ac.angle) * 26;
        const my = ac.y + Math.sin(ac.angle) * 26;
        if (state.projectiles.length < 52) {
          state.projectiles.push({
            sx: mx, sy: my, tx: aimX, ty: aimY, t: 0,
            duration: 0.42, arc: 48, color: '#ff7b24', fire: true, isCannon: true,
            damage: ac.damage || ENGINEERING_RULES.CONQUEST.CANNON_DAMAGE,
            splashRadius: ac.splashRadius || ENGINEERING_RULES.CONQUEST.CANNON_SPLASH_RADIUS,
            ownerId: ac.ownerId, targetId: bestTarget.id,
          });
        }
        spawnMuzzleFlash(mx, my, ac.angle);
        spawnSmoke(mx, my, 3, true);
        playArenaSfx('cannon', muted.value);
      } else {
        ac.cd = 0.25;
      }
    }
  }

  // Tháp Cung Thủ (Vọng Lâu Tiễn Tháp) dọc đường: bắn liên châu 2 mũi tên nhanh (1.05s/loạt) tỉa quân địch trong tầm 380px!
  for (let i = (state.archerTowers || []).length - 1; i >= 0; i -= 1) {
    const tw = state.archerTowers[i];
    tw.timer -= dt;
    if (tw.recoil > 0) tw.recoil = Math.max(0, tw.recoil - dt * 5.5);
    if (tw.hitShake > 0) tw.hitShake = Math.max(0, tw.hitShake - dt * 5);
    if (tw.fireGlow > 0) tw.fireGlow = Math.max(0, tw.fireGlow - dt);
    if (tw.timer <= 0 || tw.hp <= 0) {
      spawnSmoke(tw.x, tw.y, 4, true);
      state.archerTowers.splice(i, 1);
      continue;
    }
    tw.cd = (tw.cd || 0) - dt;
    if (tw.cd <= 0 && state.convoys.length > 0) {
      let bestTarget = null;
      let bestDist = (tw.range || ENGINEERING_RULES.CONQUEST.TOWER_RANGE) * archerNightMult;
      for (let k = 0; k < state.convoys.length; k += 1) {
        const cv = state.convoys[k];
        if (isAllyOwner(cv.ownerId, tw.ownerId) || cv.troops <= 0) continue;
        const d = Math.hypot(cv.x - tw.x, cv.y - tw.y);
        if (d <= bestDist) {
          bestDist = d;
          bestTarget = cv;
        }
      }
      if (bestTarget) {
        tw.cd = tw.interval || ENGINEERING_RULES.CONQUEST.TOWER_INTERVAL;
        tw.angle = Math.atan2(bestTarget.y - tw.y, bestTarget.x - tw.x);
        tw.recoil = 1;
        tw.fireGlow = 2.2;
        const cdx = bestTarget.tx - bestTarget.x;
        const cdy = bestTarget.ty - bestTarget.y;
        const cLen = Math.max(1, Math.hypot(cdx, cdy));
        const aimX = bestTarget.x + (cdx / cLen) * bestTarget.speed * 0.22;
        const aimY = bestTarget.y + (cdy / cLen) * bestTarget.speed * 0.22;
        const totalDmg = tw.damage || ENGINEERING_RULES.CONQUEST.TOWER_DAMAGE;
        const volleyCount = 2;
        for (let v = 0; v < volleyCount; v += 1) {
          if (state.projectiles.length >= 58) break;
          const spread = (v === 0 ? -1 : 1) * 10;
          const pxOff = -Math.sin(tw.angle) * spread;
          const pyOff = Math.cos(tw.angle) * spread;
          state.projectiles.push({
            sx: tw.x + pxOff * 0.6,
            sy: tw.y - 26 + pyOff * 0.6,
            tx: aimX + pxOff,
            ty: aimY + pyOff,
            t: v * 0.08,
            duration: 0.30,
            arc: 34,
            color: '#ffe078',
            fire: false,
            isCannon: false,
            damage: Math.max(1, Math.round(totalDmg / volleyCount)),
            splashRadius: 0,
            ownerId: tw.ownerId,
            targetId: bestTarget.id,
          });
        }
        playArenaSfx('archer_tower', muted.value);
      } else {
        tw.cd = 0.22;
      }
    }
  }

  // Thủy Chiến: giảm hồi chiêu Hỏa Thuyền, thời gian Cọc Ngầm & thông báo rõ mỗi khi đổi Gió / đổi Thủy Triều!
  if (state.isNavalMode) {
    const nCondNow = computeNavalConditions(state.elapsed);
    if (state.lastNavalWindCode && state.lastNavalWindCode !== nCondNow.windCode) {
      state.lastNavalWindCode = nCondNow.windCode;
      showCmdToast(`🧭 Đổi hướng gió: ${nCondNow.windLabel} (Xuôi gió +35% tốc · Hỏa Công +45%)!`);
      pushFeed(`🧭 Gió biển đổi chiều sang ${nCondNow.windLabel}!`);
    }
    if (typeof state.lastNavalTideHigh === 'boolean' && state.lastNavalTideHigh !== nCondNow.isHighTide) {
      state.lastNavalTideHigh = nCondNow.isHighTide;
      const tideMsg = nCondNow.isHighTide
        ? '🌊 TRIỀU LÊN (Nước Lớn): Tàu +15% tốc · Cọc Ngầm ngập ẩn dưới nước!'
        : '🏖️ NƯỚC RÒNG (Triều Cạn): Lộ bãi cát đổ bộ · Cọc Ngầm +35% sát thương!';
      showCmdToast(tideMsg);
      pushFeed(tideMsg);
    }
    for (const fid of Object.keys(state.fireShipCdByFaction || {})) {
      if (state.fireShipCdByFaction[fid] > 0) {
        state.fireShipCdByFaction[fid] = Math.max(0, state.fireShipCdByFaction[fid] - dt);
      }
    }
    for (let si = (state.navalStakes || []).length - 1; si >= 0; si -= 1) {
      const st = state.navalStakes[si];
      st.timer -= dt;
      if (st.hitShake > 0) st.hitShake = Math.max(0, st.hitShake - dt * 5);
      if (st.timer <= 0 || st.hp <= 0) {
        state.navalStakes.splice(si, 1);
      }
    }
  }

  regenCacheAccum += dt;
  if (regenCacheAccum >= 0.4) {
    regenCacheAccum = 0;
    refreshCachedRegen();
  }

  const biomeRegenMult = 1 + Number(state.biome?.modifiers?.regenPct || 0);
  for (let i = 0; i < state.nodes.length; i += 1) {
    const node = state.nodes[i];
    if (node.flash > 0) node.flash = Math.max(0, node.flash - dt);
    if (node.siegeShake > 0) node.siegeShake = Math.max(0, node.siegeShake - dt * 3.2);
    if (node.burnTimer > 0) {
      node.burnTimer = Math.max(0, node.burnTimer - dt);
      if (Math.random() < dt * 4.5) spawnSmoke(node.x, node.y - 18, 1, true);
    }
    if (node.cannonRecoil > 0) node.cannonRecoil = Math.max(0, node.cannonRecoil - dt * 4);
    if (node.huntBuff) node.pulse += dt * 4;
    if (!node.ownerId) continue;

    // 1b. HỎA LỰC PHÒNG THỦ THÀNH TRÌ: Lính thủ thành nả cung/nỏ tầm xa & Đô Thành / Quan Ải nả ĐẠI BÁC dọc đường đi!
    const turret = CITY_TIER_RULES[node.tier]?.turret;
    if (turret && node.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID && state.convoys.length > 0) {
      node.turretCd = (node.turretCd || 0) - dt;
      if (node.turretCd <= 0 && Math.floor(node.troops) >= turret.minTroops) {
        const ownerF = state.factionById[node.ownerId];
        const nodeStationedGens = (ownerF?.generals || []).filter((g) => g.stationedCode === node.code && g.status === 'SAN_SANG' && !g.marchingConvoyId);
        const heroAura = evaluateStationedHeroAura(nodeStationedGens, { isNight: Boolean(simDayNight.isNight) });
        const nightMult = heroAura.ignoresNightPenalty ? 1.0 : (turret.kind === 'CANNON' ? cannonNightMult : archerNightMult);
        let bestTarget = null;
        let bestDist = turret.range * nightMult;
        for (let k = 0; k < state.convoys.length; k += 1) {
          const cv = state.convoys[k];
          if (isAllyOwner(cv.ownerId, node.ownerId) || cv.troops <= 0) continue;
          const d = Math.hypot(cv.x - node.x, cv.y - node.y);
          if (d <= bestDist) {
            bestDist = d;
            bestTarget = cv;
          }
        }
        if (bestTarget) {
          const hasPho1 = nodeStationedGens.some((g) => g.role === 'PHO_TUONG_1');
          const dmg = Math.max(1, Math.round(computeCitadelTurretDamage(node, hasPho1) * heroAura.turretDamageMult));
          node.turretCd = turret.interval;
          node.cannonAngle = Math.atan2(bestTarget.y - node.y, bestTarget.x - node.x);
          node.cannonRecoil = 1;
          const isCannon = turret.kind === 'CANNON';
          // Dự đoán điểm chặn phía trước đoàn quân địch trên đường đi
          const leadSec = isCannon ? 0.36 : 0.22;
          const cdx = bestTarget.tx - bestTarget.x;
          const cdy = bestTarget.ty - bestTarget.y;
          const cLen = Math.max(1, Math.hypot(cdx, cdy));
          const aimX = bestTarget.x + (cdx / cLen) * bestTarget.speed * leadSec;
          const aimY = bestTarget.y + (cdy / cLen) * bestTarget.speed * leadSec;
          if (state.projectiles.length < 48) {
            state.projectiles.push({
              sx: node.x + Math.cos(node.cannonAngle) * 28,
              sy: node.y + Math.sin(node.cannonAngle) * 28,
              tx: aimX,
              ty: aimY,
              t: 0,
              duration: isCannon ? 0.44 : 0.28,
              arc: isCannon ? 54 : 26,
              color: isCannon ? '#ff7b24' : '#ffe38a',
              fire: isCannon,
              isCannon,
              damage: dmg,
              splashRadius: turret.splashRadius || 0,
              ownerId: node.ownerId,
              targetId: bestTarget.id,
            });
          }
          if (isCannon) {
            const mx = node.x + Math.cos(node.cannonAngle) * (CITY_TIER_RULES[node.tier]?.radius + 14 || 56);
            const my = node.y + Math.sin(node.cannonAngle) * (CITY_TIER_RULES[node.tier]?.radius + 14 || 56);
            spawnMuzzleFlash(mx, my, node.cannonAngle);
            spawnSmoke(mx, my, 3, true);
            addScreenShake(3.2);
            playArenaSfx('cannon', muted.value);
          } else {
            playArenaSfx('shoot', muted.value);
          }
        } else {
          node.turretCd = 0.28;
        }
      }
    }

    const isBandit = node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID;
    const ownerFaction = isBandit ? null : state.factionById[node.ownerId];
    tickCityWallRegen(node, ownerFaction, dt);
    const regen = (node.cachedRegen || 0) * (isBandit ? 1 : biomeRegenMult);
    if (!isBandit && ownerFaction) {
      const gCap = Number(node.localGrainMax || (node.tier === 'KHO_LUONG' ? 2400 : 1400));
      const baseGRate = node.cachedGrainPerSec !== undefined ? node.cachedGrainPerSec : computeNodeGrainPerSec(node, cal.season);
      const nodeGrainGens = (ownerFaction.generals || []).filter((g) => g.stationedCode === node.code && g.status === 'SAN_SANG' && !g.marchingConvoyId);
      const heroGrainMult = nodeGrainGens.length ? (1 + (evaluateStationedHeroAura(nodeGrainGens).localGrainYieldBonusPct || 0)) : 1;
      node.localGrain = Math.min(gCap, Number(node.localGrain ?? 200) + baseGRate * heroGrainMult * dt);

      // Tăng dân tự nhiên + Di dân ẩn từ các thành hậu phương đông dân kề cận
      const popCap = Math.max(100, Number(node.populationCap || getCityPopulationCap(node)));
      if (!Number.isFinite(node.population)) node.population = Math.round(popCap * 0.78);
      if (node.population < popCap) {
        const grainRatio = Number(node.localGrain || 0) / Math.max(1, gCap);
        const grainGrowMult = grainRatio >= 0.45 ? 1.25 : grainRatio >= 0.15 ? 0.85 : 0.4;
        const peaceMult = node.isDeepRear ? 1.3 : node.frontlineDist >= 1 ? 1.05 : 0.85;
        let migBonus = 0;
        if (node.population < popCap * 0.78) {
          const adj = state.adjacency.get(node.code);
          if (adj) {
            let donors = 0;
            for (const nbCode of adj) {
              const nb = state.nodeByCode[nbCode];
              if (!nb || nb.ownerId !== node.ownerId) continue;
              const nbCap = Math.max(100, Number(nb.populationCap || getCityPopulationCap(nb)));
              if ((nb.population || 0) >= nbCap * 0.8) {
                donors += 1;
                if (donors >= 2) break;
              }
            }
            migBonus = donors * POPULATION_RULES.MIGRATION_BONUS_PER_SEC;
          }
        }
        node.migrationRate = migBonus;
        const growRate = POPULATION_RULES.BASE_GROWTH_PER_SEC * grainGrowMult * peaceMult + migBonus;
        node.popFrac = (node.popFrac || 0) + growRate * dt;
        if (node.popFrac >= 1) {
          const addPop = Math.floor(node.popFrac);
          node.popFrac -= addPop;
          node.population = Math.min(popCap, node.population + addPop);
        }
      } else {
        node.migrationRate = 0;
      }
    }
    if (regen > 0) {
      node.troopFrac += regen * dt;
      if (node.troopFrac >= 1) {
        const whole = Math.floor(node.troopFrac);
        node.troopFrac -= whole;
        if (!node.units) node.units = createUnitMix(node.troops);
        const outpostBonus = node.cachedOutpostBonus || computeAdjacentOutpostBonuses(node, state.nodeByCode, state.adjacency);
        const wInf = 0.44 * (1 + (outpostBonus.INFANTRY || 0));
        const wArc = 0.30 * (1 + (outpostBonus.ARCHER || 0));
        const wCav = 0.17 * (1 + (outpostBonus.CAVALRY || 0));
        const wSie = 0.09 * (1 + (outpostBonus.SIEGE || 0));
        const wSum = wInf + wArc + wCav + wSie;
        const r = Math.random() * wSum;
        const picked = r < wInf ? 'INFANTRY' : r < wInf + wArc ? 'ARCHER' : r < wInf + wArc + wCav ? 'CAVALRY' : 'SIEGE';
        const cap = isBandit
          ? CONQUEST_CONSTANTS.BANDIT_MAX_TROOPS
          : (node.recruitPaused ? (node.rearMinGarrison || getRearGuardMinGarrison(node)) : Infinity);
        let add = Math.max(0, Math.min(whole, cap - node.troops));
        // Tuyển quân = Dân nhập ngũ (1:1), giữ lại mức sàn dân tối thiểu
        if (!isBandit && ownerFaction && add > 0) {
          const popCap = Math.max(100, Number(node.populationCap || getCityPopulationCap(node)));
          const minFloor = Math.round(popCap * POPULATION_RULES.MIN_POP_FLOOR_RATIO);
          const availPop = Math.max(0, Math.floor((node.population ?? popCap) - minFloor));
          add = Math.min(add, availPop);
          if (add > 0) node.population = Math.max(minFloor, (node.population ?? popCap) - add);
        }
        if (add > 0) {
          node.units[picked] = (node.units[picked] || 0) + add;
          node.troops = sumUnitMix(node.units);
        }
      }
    }

    if (!isBandit && node.wounded > 0) {
      let hasAdjRelay = false;
      const adj = state.adjacency.get(node.code);
      if (adj) {
        for (const c of adj) {
          const nb = state.nodeByCode[c];
          if (nb && nb.ownerId === node.ownerId && nb.tier === 'DICH_TRAM') { hasAdjRelay = true; break; }
        }
      }
      node.woundedFrac += (hasAdjRelay ? 1.1 : 0.55) * dt;
      if (node.woundedFrac >= 1) {
        const healed = Math.min(node.wounded, Math.floor(node.woundedFrac));
        node.wounded -= healed;
        node.troops += healed;
        node.units = normalizeUnitMix(node.units, node.troops);
        node.woundedFrac -= healed;
      }
    }
  }

  state.buffSpawnTimer -= dt;
  if (state.buffSpawnTimer <= 0) {
    state.buffSpawnTimer = 24;
    if (state.nodes.filter((n) => n.huntBuff).length < 2) {
      const candidates = state.nodes.filter((n) => !n.huntBuff && !['DO_THANH', 'TRAI_SON_TAC'].includes(n.tier));
      const pickNode = candidates[Math.floor(Math.random() * candidates.length)] || state.nodes[0];
      const pickBuff = CONQUEST_HUNT_BUFFS[Math.floor(Math.random() * CONQUEST_HUNT_BUFFS.length)];
      if (pickNode && pickBuff) {
        pickNode.huntBuff = pickBuff;
        spawnRing(pickNode.x, pickNode.y, '#ffe675', 68);
        spawnFloat(pickNode.x, pickNode.y - 46, t('cb.fl.buff', { i: pickBuff.icon, n: pickBuff.name, c: pickNode.short }), '#ffe680');
        pushFeed(t('cb.f.buff', { i: pickBuff.icon, n: pickBuff.name, c: pickNode.name, d: pickBuff.desc }));
      }
    }
  }

  state.banditTimer -= dt;
  if (state.banditTimer <= 0) {
    state.banditTimer = 8.5 + Math.random() * 5.0;
    const banditNodes = state.nodes.filter((n) => n.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID);
    const raid = chooseBanditRaidMove(banditNodes, state.nodes, state.adjacency);
    if (raid && dispatchMarch(CONQUEST_CONSTANTS.BANDIT_FACTION_ID, raid.fromCode, raid.toCode, raid.ratio)) {
      const fromN = state.nodeByCode[raid.fromCode];
      const toN = state.nodeByCode[raid.toCode];
      spawnFloat(fromN.x, fromN.y - 36, t('cb.fl.bandit', { c: toN.short }), '#f2b866');
      pushFeed(t('cb.f.bandit', { a: fromN.name, b: toN.name }));
    }
  }

  for (let i = 0; i < state.factions.length; i += 1) {
    const faction = state.factions[i];
    if (!faction.isAi || faction.eliminated) continue;
    faction.aiTimer -= dt;
    if (faction.aiTimer <= 0) {
      const tier = evaluateAiExperience(faction.aiExp || 0);
      faction.aiTimer = faction.botConfig?.decisionIntervalMs
        ? Math.max(0.85, Number(faction.botConfig.decisionIntervalMs) / 1000) + Math.random() * 0.45
        : Math.max(2.1, 3.6 - tier.level * 0.25) + Math.random() * 0.9;
      const enemyBlocked = new Set(state.barricades.filter((b) => !isAllyOwner(b.ownerId, faction.id)).map((b) => b.edgeKey));
      const move = chooseAiConquestMove(faction, state.nodes, state.adjacency, state.convoys, enemyBlocked, state.factionById);
      if (move) dispatchMarch(faction.id, move.fromCode, move.toCode, move.ratio);

      const itemChance = Number(faction.botConfig?.itemChance ?? 0.35);
      if (faction.items.length > 0 && Math.random() < itemChance) {
        const threatened = state.convoys.find((c) => c.ownerId !== faction.id && state.nodeByCode[c.toCode]?.ownerId === faction.id);
        if (threatened) {
          state.cursors[faction.id] = state.cursors[faction.id] || { focusCode: threatened.toCode, sourceCode: null, ratioIdx: 1 };
          state.cursors[faction.id].focusCode = threatened.toCode;
          useTacticalItem(faction.id, 0);
        }
      }

      const buildChance = Number(faction.botConfig?.buildChance ?? 0.09);
      if (Math.random() < buildChance) {
        const richNode = state.nodes.find((n) => n.ownerId === faction.id && n.troops >= 58);
        if (richNode) {
          state.cursors[faction.id] = state.cursors[faction.id] || { focusCode: richNode.code, sourceCode: null, ratioIdx: 1 };
          state.cursors[faction.id].focusCode = richNode.code;
          state.cursors[faction.id].sourceCode = null;
          const rRoll = Math.random();
          if (state.isNavalMode) {
            if (rRoll < 0.55) buildNavalStake(faction.id);
            else launchFireShip(faction.id);
          } else if (rRoll < 0.32) {
            buildAmbushCannon(faction.id);
          } else if (rRoll < 0.62) {
            buildArcherTower(faction.id);
          } else if (rRoll < 0.82) {
            buildTempCamp(faction.id);
          } else {
            buildCustomRoad(faction.id);
          }
        }
      }

      const freeGen = (faction.generals || []).find((g) => g.status === 'SAN_SANG' && !g.stationedCode && !g.marchingConvoyId);
      if (freeGen) {
        const myBest = state.nodes.filter((n) => n.ownerId === faction.id).sort((a, b) => (b.tier === 'DO_THANH' ? 2 : 0) - (a.tier === 'DO_THANH' ? 2 : 0) || b.troops - a.troops)[0];
        if (myBest) { freeGen.stationedCode = myBest.code; refreshStationedIcons(); }
      }
    }
  }

  // Gom sẵn danh sách Dịch Trạm / Doanh Trại Tạm (1–3 điểm) 1 lần thay vì duyệt toàn bộ 35+ thành cho từng đoàn quân!
  const relayNodes = [];
  for (let ri = 0; ri < state.nodes.length; ri += 1) {
    const rn = state.nodes[ri];
    if (rn.tier === 'DICH_TRAM' || rn.tier === 'DOANH_TRAI_TAM') relayNodes.push(rn);
  }

  for (let i = state.convoys.length - 1; i >= 0; i -= 1) {
    const c = state.convoys[i];
    if (c.raidCd > 0) c.raidCd = Math.max(0, c.raidCd - dt);
    if (c.hitShake > 0) c.hitShake = Math.max(0, c.hitShake - dt * 5);
    if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt * 5);
    const target = state.nodeByCode[c.toCode];
    if (!target) { state.convoys.splice(i, 1); continue; }
    // Bám sát từng điểm uốn lượn dọc tuyến Quan Đạo thực tế (không chạy thẳng cắt ngang núi/biển!)
    const wps = Array.isArray(c.waypoints) && c.waypoints.length >= 2 ? c.waypoints : null;
    if (wps) {
      let curWpIdx = Math.max(1, Math.min(wps.length - 1, c.wpIdx || 1));
      let wpPt = wps[curWpIdx];
      while (curWpIdx < wps.length - 1 && Math.hypot(wpPt.x - c.x, wpPt.y - c.y) <= Math.max(28, c.speed * dt * 1.5)) {
        curWpIdx += 1;
        wpPt = wps[curWpIdx];
      }
      c.wpIdx = curWpIdx;
      c.tx = wpPt.x;
      c.ty = wpPt.y;
    } else {
      c.tx = target.x;
      c.ty = target.y;
    }
    const dx = c.tx - c.x;
    const dy = c.ty - c.y;
    const dist = Math.hypot(dx, dy);
    const distToTargetNode = Math.hypot(target.x - c.x, target.y - c.y);
    const isFinalWaypoint = !wps || c.wpIdx >= wps.length - 1;
    const targetR = CITY_TIER_RULES[target.tier]?.radius || 30;

    const blocker = activeEnemyBarricadeOn(c.edgeKey, c.ownerId);
    if (blocker && Math.hypot(c.x - blocker.x, c.y - blocker.y) < 52) {
      const impact = resolveBarricadeImpact(c, blocker);
      blocker.hp = impact.remainingHp;
      blocker.hitShake = 1;
      c.hitShake = 1;
      c.hitFlash = 0.6;
      spawnExplosion(blocker.x, blocker.y, 46, '#ff8e36', true);
      spawnParticles(blocker.x, blocker.y, '#a66b2e', 14, 1.15, true);
      spawnSmoke(blocker.x, blocker.y, 4, true);
      playArenaSfx('knock', muted.value);
      if (impact.blocked) {
        const cvF = c.isBandit ? null : state.factionById[c.ownerId];
        if (cvF && c.general) killGeneralInBattle(cvF, c.general, blocker.x, blocker.y, t('cb.r.bar'));
        spawnFloat(blocker.x, blocker.y - 26, t('cb.fl.barStop', { n: c.troops }), '#ffcf6b');
        pushFeed(t('cb.f.barStop', { n: c.troops }));
        state.convoys.splice(i, 1);
        continue;
      } else {
        c.troops = impact.remainingTroops;
        c.units = normalizeUnitMix(c.units, c.troops);
        spawnFloat(blocker.x, blocker.y - 26, t('cb.fl.barBrk', { n: c.troops }), '#ffad70');
        blocker.hp = 0;
      }
    }

    // Nếu đoàn quân địch áp sát trực tiếp ụ Pháo Mai Phục (< 38px) thì lao vào phá hủy ụ pháo!
    let wipedByCannon = false;
    for (let aci = state.ambushCannons.length - 1; aci >= 0; aci -= 1) {
      const ac = state.ambushCannons[aci];
      if (isAllyOwner(ac.ownerId, c.ownerId)) continue;
      if (Math.hypot(c.x - ac.x, c.y - ac.y) < 56) {
        const clash = resolveAmbushCannonClash(c, ac);
        ac.hp = clash.remainingHp;
        ac.hitShake = 1.2;
        ac.revealedTimer = 5;
        c.hitShake = 1.1;
        c.hitFlash = 0.6;
        spawnExplosion(ac.x, ac.y, 50, '#ff7b24', true);
        spawnClashSlashes(ac.x, ac.y, '#ffe699', 2);
        spawnParticles(ac.x, ac.y, '#a66b2e', 14, 1.2, true);
        playArenaSfx('knock', muted.value);
        if (clash.destroyed) {
          c.troops = clash.remainingTroops;
          c.units = normalizeUnitMix(c.units, c.troops);
          spawnFloat(ac.x, ac.y - 28, t('cb.fl.canBrk', { n: c.troops }), '#ffad70');
          pushFeed(t('cb.f.canBrk'));
          state.ambushCannons.splice(aci, 1);
        } else {
          spawnFloat(ac.x, ac.y - 28, t('cb.fl.canHold', { hp: ac.hp }), '#ffe07a');
          wipedByCannon = true;
        }
        break;
      }
    }
    if (wipedByCannon) {
      const cvF = c.isBandit ? null : state.factionById[c.ownerId];
      if (cvF && c.general) killGeneralInBattle(cvF, c.general, c.x, c.y, t('cb.r.can'));
      state.convoys.splice(i, 1);
      continue;
    }

    // Nếu đoàn quân địch áp sát trực tiếp Tháp Cung Thủ (< 52px) thì lao vào công phá tháp!
    let wipedByTower = false;
    for (let twi = (state.archerTowers || []).length - 1; twi >= 0; twi -= 1) {
      const tw = state.archerTowers[twi];
      if (isAllyOwner(tw.ownerId, c.ownerId)) continue;
      if (Math.hypot(c.x - tw.x, c.y - tw.y) < 52) {
        const clash = resolveAmbushCannonClash(c, tw);
        tw.hp = clash.remainingHp;
        tw.hitShake = 1.1;
        tw.fireGlow = 3;
        c.hitShake = 1.0;
        c.hitFlash = 0.5;
        spawnClashSlashes(tw.x, tw.y - 12, '#ffe699', 2);
        spawnParticles(tw.x, tw.y - 8, '#b5844a', 14, 1.1, true);
        playArenaSfx('knock', muted.value);
        if (clash.destroyed) {
          c.troops = clash.remainingTroops;
          c.units = normalizeUnitMix(c.units, c.troops);
          spawnFloat(tw.x, tw.y - 32, `🏹 Tháp Cung bị phá! (địch còn ${c.troops}⚔)`, '#ffad70');
          pushFeed(`🏹 Một Tháp Cung Thủ đã bị quân địch áp sát phá hủy!`);
          state.archerTowers.splice(twi, 1);
        } else {
          spawnFloat(tw.x, tw.y - 32, `🏹 Tháp Cung giữ vững! (${tw.hp} HP)`, '#ffe07a');
          wipedByTower = true;
        }
        break;
      }
    }
    if (wipedByTower) {
      const cvF = c.isBandit ? null : state.factionById[c.ownerId];
      if (cvF && c.general) killGeneralInBattle(cvF, c.general, c.x, c.y, 'Tháp Cung Thủ');
      state.convoys.splice(i, 1);
      continue;
    }

    // Thủy Chiến: Tàu địch đâm trúng bãi Cọc Ngầm Mai Phục -> thủng đáy tàu chịu sát thương nặng (Nước Ròng +35% ST!)
    if (state.isNavalMode && (state.navalStakes || []).length > 0) {
      const nCond = computeNavalConditions(state.elapsed);
      let wipedByStake = false;
      for (let sti = state.navalStakes.length - 1; sti >= 0; sti -= 1) {
        const st = state.navalStakes[sti];
        if (isAllyOwner(st.ownerId, c.ownerId)) continue;
        if (Math.hypot(c.x - st.x, c.y - st.y) < 54) {
          const tideMult = nCond.isHighTide ? 1.0 : NAVAL_RULES.LOW_TIDE_STAKE_DMG_MULT;
          const shipDmg = Math.max(4, Math.round(Math.min(c.troops, 10) * tideMult));
          const stakeDmg = Math.max(5, Math.round(Math.min(st.hp, Math.max(6, c.troops * 0.4))));
          c.troops = Math.max(0, c.troops - shipDmg);
          if (c.units) c.units = normalizeUnitMix(c.units, c.troops);
          c.hitShake = 1.2;
          c.hitFlash = 0.7;
          st.hp = Math.max(0, st.hp - stakeDmg);
          st.hitShake = 1.2;
          spawnParticles(st.x, st.y, '#93c5fd', 12, 1.1);
          spawnFloat(st.x, st.y - 30, `🪵 Mắc Cọc Ngầm! -${shipDmg}⚔`, '#7dd3fc');
          playArenaSfx('knock', muted.value);
          if (st.hp <= 0) state.navalStakes.splice(sti, 1);
          if (c.troops <= 0) wipedByStake = true;
          break;
        }
      }
      if (wipedByStake) {
        const cvF = c.isBandit ? null : state.factionById[c.ownerId];
        if (cvF && c.general) killGeneralInBattle(cvF, c.general, c.x, c.y, 'Cọc Ngầm Thủy Chiến');
        state.convoys.splice(i, 1);
        continue;
      }
    }

    if (!c.isBandit && !c.isSupplyWagon && relayNodes.length > 0) {
      if (!(c.healedAtRelays instanceof Set)) c.healedAtRelays = new Set();
      for (let k = 0; k < relayNodes.length; k += 1) {
        const node = relayNodes[k];
        if (isAllyOwner(node.ownerId, c.ownerId) && node.code !== c.fromCode && node.code !== c.toCode && !c.healedAtRelays.has(node.code)) {
          if (Math.hypot(c.x - node.x, c.y - node.y) < 62) {
            c.healedAtRelays.add(node.code);
            const pct = CITY_TIER_RULES[node.tier]?.transitHealPct || 0.1;
            const bonus = Math.max(2, Math.round(c.troops * pct));
            c.troops += bonus;
            c.units = normalizeUnitMix(c.units, c.troops);
            c.grain = Math.max(c.grain || 0, Math.round((c.maxGrain || bonus * 4) * 0.9));
            c.starving = false;
            spawnFloat(node.x, node.y - 34, t('cb.fl.resup', { i: CITY_TIER_RULES[node.tier].icon, n: bonus }), '#8df5b8');
          }
        }
      }
    }

    c.dustTimer -= dt;
    if (c.dustTimer <= 0) {
      c.dustTimer = 0.34;
      if (state.particles.length < 70) {
        state.particles.push({
          x: c.x, y: c.y, vx: -(dx / Math.max(1, dist)) * 10, vy: -(dy / Math.max(1, dist)) * 10,
          life: 0.28, maxLife: 0.28, size: 4.2, color: '#8f7d60', smoke: true,
        });
      }
    }

    if (!c.isSupplyWagon && !isAllyOwner(target.ownerId, c.ownerId) && dist < targetR + 95 && dist > targetR + 14) {
      c.volleyTimer -= dt;
      if (c.volleyTimer <= 0) {
        c.volleyTimer = 0.48;
        spawnVolley(c.x, c.y, target.x, target.y, '#ffbe55', 2);
        spawnVolley(target.x, target.y, c.x, c.y, '#f5e2b8', 2);
      }
    }

    // Kỹ năng Tướng hành quân cùng đoàn quân: Phó Tướng 2 (Quân Y hồi lính dọc đường) & Hậu Ứng (bắn tên tỉa địch gần)!
    if (c.general && !c.isBandit) {
      if (c.general.role === 'PHO_TUONG_2') {
        c.marchHealFrac = (c.marchHealFrac || 0) + (GENERAL_GARRISON_BUFFS.PHO_TUONG_2.marchHealPerSec || 1.2) * dt;
        if (c.marchHealFrac >= 1) {
          const add = Math.floor(c.marchHealFrac);
          c.marchHealFrac -= add;
          c.troops += add;
        }
      } else if (c.general.role === 'HAU_UNG') {
        c.skirmishCd = (c.skirmishCd || 0) - dt;
        if (c.skirmishCd <= 0) {
          const nearEnemy = state.convoys.find((ev) => !isAllyOwner(ev.ownerId, c.ownerId) && Math.hypot(ev.x - c.x, ev.y - c.y) <= 210);
          if (nearEnemy) {
            c.skirmishCd = 1.15;
            spawnVolley(c.x, c.y, nearEnemy.x, nearEnemy.y, '#ffe680', 2);
            nearEnemy.troops = Math.max(0, nearEnemy.troops - 2);
            nearEnemy.hitShake = 0.7;
            nearEnemy.hitFlash = 0.35;
            if (nearEnemy.troops <= 0) {
              const neF = nearEnemy.isBandit ? null : state.factionById[nearEnemy.ownerId];
              if (neF && nearEnemy.general) killGeneralInBattle(neF, nearEnemy.general, nearEnemy.x, nearEnemy.y, t('cb.r.arrow'));
              nearEnemy._dead = true;
            }
          } else {
            c.skirmishCd = 0.35;
          }
        }
      }
    }

    if (isFinalWaypoint && distToTargetNode <= c.speed * dt + targetR * 0.58) {
      // Nếu đang hành quân XUYÊN THÀNH ĐỒNG MINH và vẫn còn chặng tiếp theo trong routeCodes -> chuyển sang chặng kế tiếp dọc quan đạo!
      if (
        Array.isArray(c.routeCodes)
        && Number(c.routeIdx || 0) + 1 < c.routeCodes.length - 1
        && isAllyOwner(target.ownerId, c.ownerId)
      ) {
        c.routeIdx = Number(c.routeIdx || 0) + 1;
        c.fromCode = c.routeCodes[c.routeIdx];
        c.toCode = c.routeCodes[c.routeIdx + 1];
        c.edgeKey = edgeKeyOf(c.fromCode, c.toCode);
        const nextWps = getOrientedWaypoints(c.fromCode, c.toCode);
        c.waypoints = nextWps;
        c.wpIdx = 1;
        c.x = target.x;
        c.y = target.y;
        c.tx = nextWps[1]?.x ?? target.x;
        c.ty = nextWps[1]?.y ?? target.y;
        c.onWater = false; // Qua thành trung gian đất liền lập tức chuyển sang bộ binh!
        continue;
      }
      // Xử lý riêng cho Đoàn Xe Ngựa Vận Lương khi tới đích
      if (c.isSupplyWagon) {
        const cargo = Math.max(0, Math.round(c.grain || 0));
        if (isAllyOwner(target.ownerId, c.ownerId)) {
          const cap = Number(target.localGrainMax || (target.tier === 'KHO_LUONG' ? 2400 : 1400));
          const curG = Number(target.localGrain || 0);
          const put = Math.min(cargo, Math.max(0, cap - curG));
          target.localGrain = curG + put;
          const overflow = cargo - put;
          const recvF = target.ownerId && target.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? state.factionById[target.ownerId] : null;
          if (overflow > 0 && recvF) {
            recvF.grain = Math.min(GRAIN_LOGISTICS_RULES.MAX_GRAIN, Number(recvF.grain ?? 0) + overflow);
          }
          spawnRing(target.x, target.y, '#facc15', targetR + 20);
          spawnFloat(target.x, target.y - targetR - 18, t('cb.fl.wagonOk', { n: cargo, c: target.short }), '#fef08a');
        } else {
          const loot = Math.round(cargo * SUPPLY_WAGON_RULES.RAID_LOOT_RATIO);
          const enemyF = target.ownerId && target.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? state.factionById[target.ownerId] : null;
          const cap = Number(target.localGrainMax || 1400);
          target.localGrain = Math.min(cap, Number(target.localGrain || 0) + loot);
          if (enemyF) enemyF.grain = Math.min(GRAIN_LOGISTICS_RULES.MAX_GRAIN, Number(enemyF.grain ?? 0) + Math.round(loot * 0.4));
          spawnParticles(target.x, target.y, '#f59e0b', 12, 1.0, false);
          spawnFloat(target.x, target.y - targetR - 18, t('cb.fl.wagonLoot', { n: loot }), '#fca5a5');
        }
        state.convoys.splice(i, 1);
        continue;
      }
      const attF = c.isBandit ? null : state.factionById[c.ownerId];
      const defF = target.ownerId && target.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? state.factionById[target.ownerId] : null;
      const prevOwner = target.ownerId;
      const res = resolveConquestArrival({ targetNode: target, convoy: c, attackerFaction: attF, defenderFaction: defF, allNodes: state.nodes, isNight: Boolean(simDayNight.isNight) });
      if (res.action !== 'REINFORCE' && res.heroCounterTag) {
        const tagColor = res.heroCounterStatus === 'COUNTER' ? '#6ee7b7' : res.heroCounterStatus === 'COUNTERED' ? '#fca5a5' : '#fde68a';
        spawnFloat(target.x, target.y - targetR - 46, res.heroCounterTag, tagColor);
      }

      const prevDefSiege = Number(target.units?.SIEGE || 0);
      const prevAttSiege = Number(c.units?.SIEGE || 0);
      target.ownerId = res.nextOwnerId;
      target.troops = res.nextTroops;
      target.units = res.nextUnits || normalizeUnitMix(target.units, res.nextTroops);
      target.wallHp = res.nextWallHp;
      target.wounded += res.woundedAdded;
      target.flash = 0.28;
      if (res.action !== 'REINFORCE') {
        target.wallRegenDelay = 3.5;
      }

      if (attF && res.defenderLosses > 0) {
        attF.enemyTroopsDefeated += res.defenderLosses;
        const lostDefSiege = res.captured ? prevDefSiege : Math.max(0, prevDefSiege - Number(target.units?.SIEGE || 0));
        if (lostDefSiege > 0) attF.siegeKilled = (attF.siegeKilled || 0) + lostDefSiege;
      }
      if (attF && res.attackerLosses > 0) attF.troopsLost = (attF.troopsLost || 0) + res.attackerLosses;
      if (defF && res.attackerLosses > 0) {
        defF.enemyTroopsDefeated += res.attackerLosses;
        const lostAttSiege = !res.captured ? prevAttSiege : Math.max(0, prevAttSiege - Number(target.units?.SIEGE || 0));
        if (lostAttSiege > 0) defF.siegeKilled = (defF.siegeKilled || 0) + lostAttSiege;
      }
      if (defF && res.defenderLosses > 0) defF.troopsLost = (defF.troopsLost || 0) + res.defenderLosses;
      if (res.reserveAdded > 0 && attF) {
        attF.reserveGained = Math.min(CONQUEST_CONSTANTS.MAX_RESERVE_CARRYOVER, attF.reserveGained + res.reserveAdded);
      }

      if (defF && res.defGeneralDmg > 0) {
        const defGens = (defF.generals || []).filter((g) => g.stationedCode === target.code && g.status === 'SAN_SANG' && !g.marchingConvoyId);
        for (const dg of defGens) {
          dg.hp = Math.max(0, Math.round((dg.hp ?? dg.maxHp ?? 120) - res.defGeneralDmg));
          if (dg.hp <= 0) dg.recovering = true;
        }
      }

      if (res.action === 'REINFORCE') {
        if (attF && c.general) stationGeneralAtNode(attF, c.general, target.code, 0);
        if (c.grain > 0) target.localGrain = Math.min(target.localGrainMax || 1400, Number(target.localGrain || 0) + Math.round(c.grain));
        spawnRing(target.x, target.y, '#7be8a5', targetR + 20);
        spawnFloat(target.x, target.y - targetR - 8, res.alliedReinforce ? t('cb.fl.reinfAlly', { n: c.troops }) : t('cb.fl.reinf', { n: c.troops }), '#9cf2b6');
        playArenaSfx('revive', muted.value);
      } else if (res.action === 'WALL_HELD') {
        target.siegeShake = 0.9;
        target.burnTimer = Math.max(target.burnTimer || 0, res.fireTriggered ? 5.0 : 2.0);
        if (res.fireTriggered) {
          spawnVolley(c.x, c.y, target.x, target.y, '#ff6a24', 6);
          spawnFloat(target.x, target.y - targetR - 36, t('cb.fl.fireTag'), '#ff9642');
        }
        if (attF && c.general) killGeneralInBattle(attF, c.general, target.x, target.y, t('cb.r.siegeFail', { c: target.short }));
        spawnVolley(target.x, target.y, c.x, c.y, '#ffe49e', 4);
        spawnParticles(target.x, target.y, '#8a7a66', 14, 1.1, true);
        spawnSmoke(target.x, target.y, 3, true);
        spawnRing(target.x, target.y, '#7ad4ff', targetR + 24);
        spawnFloat(target.x, target.y - targetR - 14, t('cb.fl.wallHold', { d: res.wallDamageDealt, h: res.nextWallHp, m: target.wallMaxHp }), '#a8e2ff');
        playArenaSfx('siege', muted.value);
      } else if (res.captured) {
        target.siegeShake = 1.35;
        target.burnTimer = 4.5;
        spawnVolley(c.x, c.y, target.x, target.y, '#ff9843', 5);
        spawnExplosion(target.x, target.y, targetR + 34, c.color, true);
        spawnClashSlashes(target.x, target.y, '#ffe48a', 3);
        spawnParticles(target.x, target.y, '#8a7a66', 16, 1.4, true);
        spawnParticles(target.x, target.y, c.color, 18, 1.35, true);
        spawnSmoke(target.x, target.y, 6, true);
        if (res.wallBroken) playArenaSfx('wall_break', muted.value);
        playArenaSfx('capture', muted.value);

        if (attF && c.general) {
          stationGeneralAtNode(attF, c.general, target.code, res.attGeneralDmg || 12);
        }
        if (c.grain > 0) target.localGrain = Math.min(target.localGrainMax || 1400, Number(target.localGrain || 0) + Math.round(c.grain));
        if (res.fireTriggered) {
          spawnFloat(target.x, target.y - targetR - 58, t('cb.fl.fireTag'), '#ff9642');
        }
        if (res.captureReinforceAdded > 0) {
          spawnFloat(target.x, target.y - targetR - 72, `🗡️ Tập Hậu +${res.captureReinforceAdded} quân!`, '#fb923c');
        }
        // Hao hụt dân cư do chiến tranh khi thành thất thủ + đặt lại Auto Hậu Phương cho chủ mới
        const tPopCap = Math.max(100, Number(target.populationCap || getCityPopulationCap(target)));
        const curPop = Number.isFinite(target.population) ? target.population : Math.round(tPopCap * 0.7);
        target.population = Math.max(Math.round(tPopCap * 0.22), Math.round(curPop * (1 - POPULATION_RULES.CAPTURE_CASUALTY_RATIO)));
        target.recruitMode = 'auto';

        if (attF) {
          attF.citiesCaptured += 1;
          // Cướp lương thực dự trữ tại thành / cánh đồng / trại chăn / bãi cá / rừng săn!
          const lootGrain = Math.round(target.grainStore || CITY_TIER_RULES[target.tier]?.grainLoot || 16);
          if (lootGrain > 0) {
            attF.grain = Math.min(GRAIN_LOGISTICS_RULES.MAX_GRAIN, Number(attF.grain ?? GRAIN_LOGISTICS_RULES.INITIAL_GRAIN) + lootGrain);
            if (defF) defF.grain = Math.max(0, Number(defF.grain ?? GRAIN_LOGISTICS_RULES.INITIAL_GRAIN) - Math.round(lootGrain * 0.45));
            target.grainStore = 0;
          }

          if (prevOwner === CONQUEST_CONSTANTS.BANDIT_FACTION_ID && !target.farmedOnce) {
            target.farmedOnce = true;
            attF.banditsCleared += 1;
            const bonusTroops = CITY_TIER_RULES.TRAI_SON_TAC.farmBonusTroops || 18;
            target.troops += bonusTroops;
            const loot = rollTacticalItemReward();
            if (attF.items.length < 5) attF.items.push(loot);
            spawnFloat(target.x, target.y - targetR - 18, t('cb.fl.banditClr', { n: bonusTroops, g: lootGrain, i: loot.icon, it: loot.name }), '#ffe678');
            pushFeed(t('cb.f.banditClr', { f: attF.baseName, c: target.name, n: bonusTroops, g: lootGrain, i: loot.icon, it: loot.name }));
          } else if (['CANH_DONG', 'TRAI_CHAN_NUOI', 'BAI_CA', 'RUNG_SAN'].includes(target.tier)) {
            const tMeta = CITY_TIER_RULES[target.tier];
            if (!target.farmedOnce) {
              target.farmedOnce = true;
              if (attF.items.length < 5 && Math.random() < 0.45) {
                const farmLoot = rollTacticalItemReward();
                attF.items.push(farmLoot);
                pushFeed(`🎒 ${attF.baseName} thu thêm quân nhu ${farmLoot.icon} ${farmLoot.name} tại ${target.name}!`);
              }
            }
            spawnFloat(target.x, target.y - targetR - 18, t('cb.fl.capRes', { i: tMeta.icon, c: target.short.toUpperCase(), g: lootGrain, r: tMeta.grainPerSec }), '#9cf7b8');
            pushFeed(t('cb.f.capRes', { i: tMeta.icon, f: attF.baseName, c: target.name, g: lootGrain, r: tMeta.grainPerSec }));
            playSyncSfx('harvest');
          } else if (target.tier === 'KHO_LUONG' && !target.farmedOnce) {
            target.farmedOnce = true;
            const bonusT = CITY_TIER_RULES.KHO_LUONG.captureBonusTroops || 15;
            const bonusR = CITY_TIER_RULES.KHO_LUONG.captureReserveBonus || 10;
            target.troops += bonusT;
            attF.reserveGained = Math.min(CONQUEST_CONSTANTS.MAX_RESERVE_CARRYOVER, attF.reserveGained + bonusR);
            if (attF.items.length < 5 && Math.random() < 0.45) {
              const granLoot = rollTacticalItemReward();
              attF.items.push(granLoot);
              pushFeed(`🎒 ${attF.baseName} thu giữ quân nhu ${granLoot.icon} ${granLoot.name} từ ${target.name}!`);
            }
            spawnFloat(target.x, target.y - targetR - 18, t('cb.fl.capGran', { n: bonusT, g: lootGrain }), '#9cf7b8');
            pushFeed(t('cb.f.capGran', { f: attF.baseName, c: target.name, n: bonusT, g: lootGrain, r: bonusR }));
            playSyncSfx('harvest');
          } else if (target.tier === 'DICH_TRAM') {
            spawnFloat(target.x, target.y - targetR - 14, t('cb.fl.capRel', { g: lootGrain }), '#8be0ff');
            pushFeed(t('cb.f.capRel', { f: attF.baseName, c: target.name }));
          } else {
            const breachTag = res.wallBroken ? t('cb.breachTag') : '';
            const tierNote = target.tier === 'DO_THANH' ? t('cb.capNote') : '';
            if (defF && attF.items.length < 5) {
              const isMajor = ['DO_THANH', 'TRONG_TRAN', 'QUAN_AI_BIEN', 'KHO_LUONG'].includes(target.tier);
              if (Math.random() < (isMajor ? 0.50 : 0.35)) {
                const warLoot = rollTacticalItemReward();
                attF.items.push(warLoot);
                pushFeed(`🎒 ${attF.baseName} thu chiến lợi phẩm ${warLoot.icon} ${warLoot.name} khi hạ ${target.name}!`);
              }
            }
            spawnFloat(target.x, target.y - targetR - 14, t('cb.fl.cap', { b: breachTag, f: attF.baseName, c: target.short, g: lootGrain, n: tierNote }), '#ffe685');
            pushFeed(t('cb.f.cap', { b: breachTag, f: attF.baseName, c: target.name, g: lootGrain }));
          }

          if (target.huntBuff) {
            attF.huntedBuffs.push(target.huntBuff);
            const bonusItem = rollTacticalItemReward();
            if (attF.items.length < 5) attF.items.push(bonusItem);
            spawnFloat(target.x, target.y - targetR - 42, t('cb.fl.claimBuff', { i: target.huntBuff.icon, n: target.huntBuff.name, bi: bonusItem.icon }), '#fff099');
            pushFeed(t('cb.f.claimBuff', { f: attF.baseName, n: target.huntBuff.name, bi: bonusItem.icon, bn: bonusItem.name }));
            target.huntBuff = null;
          }
        } else {
          spawnFloat(target.x, target.y - targetR - 14, t('cb.fl.banditCap', { c: target.short }), '#f2b866');
          pushFeed(t('cb.f.banditCap', { c: target.name }));
        }

        if (defF && res.evacuated > 0) {
          const safeNode = state.nodes.find((n) => n.ownerId === defF.id && n.code !== target.code);
          if (safeNode) {
            safeNode.troops += res.evacuated;
            spawnFloat(safeNode.x, safeNode.y - 34, t('cb.fl.evac', { n: res.evacuated }), '#d9b8ff');
          }
        }
        if (defF) {
          const trappedGens = (defF.generals || []).filter((g) => g.stationedCode === target.code);
          for (const tg of trappedGens) {
            retreatGeneralToSafety(defF, tg, 0, target.x, target.y);
            pushFeed(t('cb.f.genEvac', { g: tg.name, f: defF.baseName, c: target.name, h: Math.round(tg.hp), m: tg.maxHp }));
          }
        }
        refreshStationedIcons();
        refreshCachedRegen();
        if (prevOwner !== res.nextOwnerId) {
          sessionSaveDirty = true;
          checkVictory();
        }
      } else {
        target.siegeShake = 0.95;
        target.burnTimer = Math.max(target.burnTimer || 0, res.fireTriggered ? 5.0 : 2.5);
        if (res.fireTriggered) {
          spawnVolley(c.x, c.y, target.x, target.y, '#ff6a24', 6);
          spawnFloat(target.x, target.y - targetR - 36, t('cb.fl.fireTag'), '#ff9642');
        }
        if (attF && c.general) killGeneralInBattle(attF, c.general, target.x, target.y, t('cb.r.failAt', { c: target.short }));
        spawnVolley(target.x, target.y, c.x, c.y, '#ffe49e', 4);
        spawnClashSlashes(target.x, target.y, '#ffe699', 2);
        spawnParticles(target.x, target.y, '#ffbe55', 14, 1.2, res.wallBroken);
        spawnSmoke(target.x, target.y, 4, true);
        spawnRing(target.x, target.y, res.wallBroken ? '#ff8b42' : '#a4d9f5', targetR + 28);
        spawnFloat(
          target.x,
          target.y - targetR - 14,
          res.wallBroken ? t('cb.fl.brkHold', { c: target.short }) : t('cb.fl.held', { c: target.short }),
          res.wallBroken ? '#ffbe6b' : '#a4d9f5'
        );
        playArenaSfx(res.wallBroken ? 'wall_break' : 'siege', muted.value);
      }

      refreshStationedIcons();
      state.convoys.splice(i, 1);
      if (!res.captured && !c.isBandit) {
        checkVictory();
      }
      continue;
    }

    const cOwnerF = !c.isBandit ? state.factionById[c.ownerId] : null;
    const boostMult = !c.isBandit && (cOwnerF?.speedBoostTimer || 0) > 0 ? 1.75 : 1;
    // Cache hiệu ứng địa hình trên từng đoàn quân mỗi 0.15s -> giảm ~85% phép tính hình học sông/núi/hồ khi đông quân cuối trận!
    c._terrCd = (c._terrCd || 0) - dt;
    if (!c._terrCache || c._terrCd <= 0) {
      c._terrCd = 0.15;
      const hasDock = Boolean(!c.isBandit && cOwnerF?._hasNavalDock);
      c._terrCache = computePointTerrainEffect(c.x, c.y, dx / Math.max(1, dist), state.terrainFeatures, state.weather, {
        elapsed: state.elapsed,
        season: cal.season,
        hasNavalDock: hasDock,
        nodes: state.nodes,
      });
    }
    const terr = c._terrCache;
    const curEdgeKey = edgeKeyOf(c.fromCode, c.toCode);
    c.onWater = state.isNavalMode ? Boolean(state.edgeSeaFlags?.[curEdgeKey]) : terr.onWater;
    // Thủy Chiến: Hỏa Thuyền tự phát nổ khi áp sát đảo địch hoặc hạm đội địch!
    if (c.isFireShip) {
      const hitEnemyFleet = state.convoys.some((o) => o !== c && !o._dead && !isAllyOwner(o.ownerId, c.ownerId) && Math.hypot(o.x - c.x, o.y - c.y) < 76);
      const targetNode = state.nodeByCode[c.toCode];
      const hitEnemyIsland = targetNode && !isAllyOwner(targetNode.ownerId, c.ownerId) && Math.hypot(targetNode.x - c.x, targetNode.y - c.y) < 120;
      if (hitEnemyFleet || hitEnemyIsland) {
        detonateFireShip(c);
        state.convoys.splice(i, 1);
        continue;
      }
    }
    // Tiêu hao lương thực mang theo trên đoàn quân (xe ngựa vận lương không tự ăn lương)
    let convoyGrainSpeedMult = 1;
    if (!c.isBandit && !c.isSupplyWagon && c.grain !== undefined) {
      const drain = Math.max(0.35, c.troops * 0.04) * (c.grainUpkeepMult || 1) * dt;
      c.grain = Math.max(0, c.grain - drain);
      if (c.grain <= 0) {
        c.starving = true;
        convoyGrainSpeedMult = Number(c.minStarveMorale || 0.72) >= 0.85 ? 0.82 : 0.62;
        c.grainMoraleMult = Number(c.minStarveMorale || 0.72);
        c.starveWarnCd = Math.max(0, (c.starveWarnCd || 0) - dt);
        if (c.starveWarnCd <= 0) {
          c.starveWarnCd = 5.5;
          spawnFloat(c.x, c.y - 34, t('cb.fl.starve'), '#ffb370');
        }
        c.starveFrac = (c.starveFrac || 0) + Math.max(0.2, c.troops * 0.015) * dt;
        if (c.starveFrac >= 1) {
          const drop = Math.floor(c.starveFrac);
          c.starveFrac -= drop;
          c.troops = Math.max(0, c.troops - drop);
          c.units = normalizeUnitMix(c.units, c.troops);
          if (cOwnerF) cOwnerF.troopsLost = (cOwnerF.troopsLost || 0) + drop;
          if (c.troops <= 0) {
            if (cOwnerF && c.general) killGeneralInBattle(cOwnerF, c.general, c.x, c.y, t('cb.r.starve'));
            state.convoys.splice(i, 1);
            checkVictory();
            continue;
          }
        }
      } else {
        c.starving = false;
        c.grainMoraleMult = 1;
      }
    }
    const grainSpeedMult = (cOwnerF ? evaluateGrainStatus(cOwnerF.grain ?? GRAIN_LOGISTICS_RULES.INITIAL_GRAIN).speedMult : 1) * convoyGrainSpeedMult;
    const fromTerrMult = getTerrainTacticalInfo(state.nodeByCode[c.fromCode]?.terrain).marchSpeedMult || 1;
    const stepLen = Math.max(1, dist);
    let navalMult = 1;
    if (state.isNavalMode && c.onWater) {
      const nCond = computeNavalConditions(state.elapsed);
      const dot = (dx / stepLen) * nCond.windVx + (dy / stepLen) * nCond.windVy;
      const windMult = dot > 0.35 ? NAVAL_RULES.TAILWIND_SPEED_MULT : (dot < -0.35 ? NAVAL_RULES.HEADWIND_SPEED_MULT : 1);
      const tideMult = nCond.isHighTide ? NAVAL_RULES.HIGH_TIDE_SPEED_MULT : 1;
      const classMult = c.isFireShip ? 1.38 : (c.shipType === 'MONG_XUNG' ? 1.22 : (c.shipType === 'LAU_THUYEN' ? 0.86 : 1));
      navalMult = windMult * tideMult * classMult;
    }
    c.x += (dx / stepLen) * c.speed * boostMult * terr.speedMult * grainSpeedMult * fromTerrMult * navalMult * dt;
    c.y += (dy / stepLen) * c.speed * boostMult * terr.speedMult * grainSpeedMult * fromTerrMult * navalMult * dt;
  }

  let anyConvoyDead = false;
  for (let i = state.convoys.length - 1; i >= 0; i -= 1) {
    const a = state.convoys[i];
    if (!a || a._dead) continue;
    for (let j = i - 1; j >= 0; j -= 1) {
      const b = state.convoys[j];
      if (!b || b._dead || isAllyOwner(a.ownerId, b.ownerId)) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 36) {
        // Hai xe ngựa vận lương ngược chiều không có sức chiến đấu -> lướt qua nhau
        if (a.isSupplyWagon && b.isSupplyWagon) continue;
        // Xe ngựa vận lương gặp quân địch giữa đường -> bị chặn/cướp (giảm thiệt hại nếu có hộ tống gần đó!)
        if (a.isSupplyWagon || b.isSupplyWagon) {
          const wagon = a.isSupplyWagon ? a : b;
          const raider = a.isSupplyWagon ? b : a;
          if (wagon.raidCd > 0) continue;
          const hasEscort = state.convoys.some((ec) =>
            !ec._dead
            && !ec.isSupplyWagon
            && ec.troops > 0
            && isAllyOwner(ec.ownerId, wagon.ownerId)
            && Math.hypot(ec.x - wagon.x, ec.y - wagon.y) <= SUPPLY_WAGON_RULES.ESCORT_RADIUS_PX,
          );
          const cargo = Math.max(0, Math.round(wagon.grain || 0));
          const ratio = hasEscort ? SUPPLY_WAGON_RULES.ESCORT_RAID_LOOT_RATIO : SUPPLY_WAGON_RULES.RAID_LOOT_RATIO;
          const loot = Math.round(cargo * ratio);
          const raiderF = !raider.isBandit ? state.factionById[raider.ownerId] : null;
          if (loot > 0) {
            raider.grain = Number(raider.grain || 0) + Math.round(loot * 0.6);
            if (raiderF) raiderF.grain = Math.min(GRAIN_LOGISTICS_RULES.MAX_GRAIN, Number(raiderF.grain ?? 0) + Math.round(loot * 0.4));
          }
          const mx = (wagon.x + raider.x) / 2;
          const my = (wagon.y + raider.y) / 2;
          spawnParticles(mx, my, '#facc15', 14, 1.1, false);
          spawnRing(mx, my, '#f59e0b', 46);
          if (hasEscort && cargo - loot > 0) {
            wagon.grain = cargo - loot;
            wagon.hitShake = 0.8;
            wagon.raidCd = 0.85;
            spawnFloat(mx, my - 24, t('cb.fl.escort', { n: loot }), '#fde68a');
            continue;
          }
          spawnFloat(mx, my - 24, t('cb.fl.raided', { n: loot }), '#fca5a5');
          wagon._dead = true;
          anyConvoyDead = true;
          if (wagon === a) break;
          continue;
        }
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const clashRes = resolveMidRoadClash(a, b, { isNight: Boolean(simDayNight.isNight) });
        if (clashRes.heroCounterTag) {
          const tagColor = clashRes.heroCounterStatus === 'COUNTER' ? '#6ee7b7' : clashRes.heroCounterStatus === 'COUNTERED' ? '#fca5a5' : '#fde68a';
          spawnFloat(mx, my - 56, clashRes.heroCounterTag, tagColor);
        }
        const fA = a.isBandit ? null : state.factionById[a.ownerId];
        const fB = b.isBandit ? null : state.factionById[b.ownerId];
        const lostA = Math.max(0, a.troops - clashRes.remainingA);
        const lostB = Math.max(0, b.troops - clashRes.remainingB);
        const prevSiegeA = Number(a.units?.SIEGE || 0);
        const prevSiegeBC = Number(b.units?.SIEGE || 0);
        if (fA) { fA.enemyTroopsDefeated += lostB; fA.troopsLost = (fA.troopsLost || 0) + lostA; }
        if (fB) { fB.enemyTroopsDefeated += lostA; fB.troopsLost = (fB.troopsLost || 0) + lostB; }

        spawnVolley(a.x, a.y, b.x, b.y, '#ffbe55', 3);
        spawnClashSlashes(mx, my, '#ffe89e', 3);
        spawnParticles(mx, my, '#ffd17a', 16, 1.25);
        spawnSmoke(mx, my, 3, false);
        spawnRing(mx, my, '#ffbe55', 56);
        addScreenShake(5.2);
        playArenaSfx('clash', muted.value);

        if (!clashRes.winner) {
          spawnFloat(mx, my - 22, t('cb.fl.clash'), '#ffdd88');
        } else {
          const winName = clashRes.winner === CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? t('ce.bandits') : state.factionById[clashRes.winner]?.baseName;
          const rem = clashRes.winner === a.ownerId ? clashRes.remainingA : clashRes.remainingB;
          spawnFloat(mx, my - 22, t('cb.fl.clashWin', { w: winName, n: rem }), '#ffe68a');
        }

        a.troops = clashRes.remainingA;
        b.troops = clashRes.remainingB;
        a.units = clashRes.remainingUnitsA || normalizeUnitMix(a.units, clashRes.remainingA);
        b.units = clashRes.remainingUnitsB || normalizeUnitMix(b.units, clashRes.remainingB);
        if (fA) fA.siegeKilled = (fA.siegeKilled || 0) + Math.max(0, prevSiegeBC - Number(b.units?.SIEGE || 0));
        if (fB) fB.siegeKilled = (fB.siegeKilled || 0) + Math.max(0, prevSiegeA - Number(a.units?.SIEGE || 0));
        if (clashRes.fireTriggeredA || clashRes.fireTriggeredB) {
          spawnVolley(mx - 10, my - 10, mx + 10, my + 10, '#ff6a24', 5);
          spawnFloat(mx, my - 42, t('cb.fl.fireTag'), '#ff9642');
        }
        a.hitShake = 1; a.hitFlash = 0.5;
        b.hitShake = 1; b.hitFlash = 0.5;
        if (b.troops <= 0) {
          if (fB && b.general) killGeneralInBattle(fB, b.general, mx, my, t('cb.r.clash'));
          b._dead = true;
          anyConvoyDead = true;
        } else if (b.general) {
          b.general.hp = Math.max(10, b.general.hp - 12);
        }
        if (a.troops <= 0) {
          if (fA && a.general) killGeneralInBattle(fA, a.general, mx, my, t('cb.r.clash'));
          a._dead = true;
          anyConvoyDead = true;
          break;
        } else if (a.general) {
          a.general.hp = Math.max(10, a.general.hp - 12);
        }
      }
    }
  }
  if (anyConvoyDead) {
    for (let k = state.convoys.length - 1; k >= 0; k -= 1) {
      if (state.convoys[k]._dead) state.convoys.splice(k, 1);
    }
    checkVictory();
  }

  for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
    const p = state.projectiles[i];
    p.t += dt / p.duration;
    if (p.t >= 1) {
      // Đạn phòng thủ / Đại Bác từ Thành Trì thực sự gây sát thương lên đoàn quân địch dọc đường!
      if (p.damage > 0 && p.ownerId) {
        const ownerF = state.factionById[p.ownerId];
        if (p.isCannon) {
          spawnExplosion(p.tx, p.ty, p.splashRadius || 76, '#ff6d1f', true);
          spawnParticles(p.tx, p.ty, '#59422b', 14, 1.35, true);
          spawnParticles(p.tx, p.ty, '#ff9436', 12, 1.25, false);
          spawnSmoke(p.tx, p.ty, 5, true);
          addScreenShake(8.5);
          let totalHit = 0;
          for (let k = state.convoys.length - 1; k >= 0; k -= 1) {
            const cv = state.convoys[k];
            if (isAllyOwner(cv.ownerId, p.ownerId)) continue;
            if (Math.hypot(cv.x - p.tx, cv.y - p.ty) <= (p.splashRadius || 76)) {
              const rangeMit = (cv.general?.role === 'TIEN_PHONG' ? 0.8 : 1) * Number(cv.rangedMitMult ?? 1);
              const deal = Math.min(cv.troops, Math.max(1, Math.round(p.damage * rangeMit)));
              cv.troops -= deal;
              cv.hitShake = 1.25;
              cv.hitFlash = 0.7;
              if (cv.general) cv.general.hp = Math.max(8, cv.general.hp - Math.round(deal * 2.5));
              totalHit += deal;
              if (cv.troops <= 0) {
                const cvF = cv.isBandit ? null : state.factionById[cv.ownerId];
                if (cvF && cv.general) killGeneralInBattle(cvF, cv.general, cv.x, cv.y, t('cb.r.turret'));
                state.convoys.splice(k, 1);
                checkVictory();
              } else {
                cv.units = normalizeUnitMix(cv.units, cv.troops);
              }
            }
          }
          if (totalHit > 0) {
            if (ownerF) ownerF.enemyTroopsDefeated += totalHit;
            spawnFloat(p.tx, p.ty - 18, `💣 -${totalHit}`, '#ffae62');
          }
        } else {
          const hitConvoy = state.convoys.find((cv) => cv.id === p.targetId && !isAllyOwner(cv.ownerId, p.ownerId))
            || state.convoys.find((cv) => !isAllyOwner(cv.ownerId, p.ownerId) && Math.hypot(cv.x - p.tx, cv.y - p.ty) <= 56);
          if (hitConvoy) {
            const rangeMit = (hitConvoy.general?.role === 'TIEN_PHONG' ? 0.8 : 1) * Number(hitConvoy.rangedMitMult ?? 1);
            const deal = Math.min(hitConvoy.troops, Math.max(1, Math.round(p.damage * rangeMit)));
            hitConvoy.troops -= deal;
            hitConvoy.hitShake = 0.85;
            hitConvoy.hitFlash = 0.45;
            if (hitConvoy.general) hitConvoy.general.hp = Math.max(8, hitConvoy.general.hp - deal * 2);
            if (ownerF) ownerF.enemyTroopsDefeated += deal;
            spawnParticles(hitConvoy.x, hitConvoy.y, '#ffd878', 6, 0.7);
            if (hitConvoy.troops <= 0) {
              const cvF = hitConvoy.isBandit ? null : state.factionById[hitConvoy.ownerId];
              if (cvF && hitConvoy.general) killGeneralInBattle(cvF, hitConvoy.general, hitConvoy.x, hitConvoy.y, t('cb.r.arrow'));
              const idx = state.convoys.indexOf(hitConvoy);
              if (idx >= 0) state.convoys.splice(idx, 1);
              spawnFloat(hitConvoy.x, hitConvoy.y - 16, t('cb.fl.shotDown'), '#ffe08a');
              checkVictory();
            } else {
              hitConvoy.units = normalizeUnitMix(hitConvoy.units, hitConvoy.troops);
            }
          }
        }
      } else if (p.fire) {
        spawnParticles(p.tx, p.ty, '#ff9d3b', 2, 0.5);
      }
      state.projectiles.splice(i, 1);
    }
  }
  if (hostSyncHoldTimer > 0) hostSyncHoldTimer = Math.max(0, hostSyncHoldTimer - dt);
  for (let i = state.rings.length - 1; i >= 0; i -= 1) {
    const r = state.rings[i];
    r.life -= dt;
    r.r += (r.maxR - r.r) * Math.min(1, dt * 9);
    if (r.life <= 0) state.rings.splice(i, 1);
  }
  for (let i = state.explosions.length - 1; i >= 0; i -= 1) {
    const ex = state.explosions[i];
    ex.life -= dt;
    ex.r += (ex.maxR - ex.r) * Math.min(1, dt * 11);
    if (ex.life <= 0) state.explosions.splice(i, 1);
  }
  for (let i = state.slashes.length - 1; i >= 0; i -= 1) {
    state.slashes[i].life -= dt;
    if (state.slashes[i].life <= 0) state.slashes.splice(i, 1);
  }
  for (let i = state.muzzleFlashes.length - 1; i >= 0; i -= 1) {
    state.muzzleFlashes[i].life -= dt;
    if (state.muzzleFlashes[i].life <= 0) state.muzzleFlashes.splice(i, 1);
  }
  for (let i = state.scorchMarks.length - 1; i >= 0; i -= 1) {
    state.scorchMarks[i].life -= dt;
    if (state.scorchMarks[i].life <= 0) state.scorchMarks.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    if (pt.gravity) pt.vy += pt.gravity * dt;
    if (pt.vrot) pt.rot = (pt.rot || 0) + pt.vrot * dt;
    if (pt.smoke) pt.size += dt * 14;
    pt.vx *= pt.smoke ? 0.95 : 0.91;
    pt.vy *= pt.smoke ? 0.95 : 0.91;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floats.length - 1; i >= 0; i -= 1) {
    const fl = state.floats[i];
    fl.y -= 26 * dt; fl.life -= dt;
    if (fl.life <= 0) state.floats.splice(i, 1);
  }

  hudAccum += dt;
  const hudInterval = isMobileDevice.value ? 0.75 : 0.55;
  if (hudAccum >= hudInterval) {
    hudAccum = 0;
    checkVictory();
    syncHud();
  }
  autoSupplyAccum += dt;
  if (autoSupplyAccum >= 4.0) {
    autoSupplyAccum = 0;
    runAutoSupplyTick();
  }
  // Phát snapshot trực tiếp mỗi 2.2s cho khán giả đang "Vào Xem Trận" trong Chiến Khu 22 vùng!
  if (props.config?.worldId && !isObserver.value && !matchEnded.value) {
    worldLiveSnapAccum += dt;
    if (worldLiveSnapAccum >= 2.2) {
      worldLiveSnapAccum = 0;
      const snap = buildOnlineSnapshotPayload(false);
      if (snap) mp.sendWorldLiveSnapshot(props.config.worldId, snap);
    }
  }
  if (!matchEnded.value && !isObserver.value && props.sessionMeta) {
    localSaveAccum += dt;
    // Lưu cục bộ tối đa 1 lần mỗi 3s nếu có biến động lớn (hoặc định kỳ 8s), đảm bảo F5 vẫn khôi phục đủ mà không nghẽn Main Thread
    if ((sessionSaveDirty && localSaveAccum >= 3.0) || localSaveAccum >= 8.0) {
      localSaveAccum = 0;
      sessionSaveDirty = false;
      saveSessionSnapshot(false);
    }
    if (props.sessionMeta.roomId) {
      serverSaveAccum += dt;
      if (serverSaveAccum >= 15.0) {
        serverSaveAccum = 0;
        saveSessionSnapshot(true);
      }
    }
  }
  if (isOnline.value && props.onlineCtx?.isHost) {
    netSyncAccum += dt;
    // Giảm tần suất gửi full snapshot từ 11Hz xuống ~6.7Hz (0.15s) -> giảm ~40% JSON serialize & băng thông Socket.IO
    if (netSyncAccum >= 0.15) {
      netSyncAccum = 0;
      broadcastOnlineSnapshot();
    }
  }
}

function syncHud() {
  if (!state) return;
  updateSelectedConvoyPopup();
  const viewerFid = isObserver.value ? null : primaryMobileFid.value;
  const cal = computeBattleCalendar(state.elapsed);
  hud.value = {
    elapsed: Math.floor(state.elapsed),
    isNavalMode: Boolean(state.isNavalMode),
    navalCond: state.isNavalMode ? computeNavalConditions(state.elapsed) : null,
    fireShipCd: state.isNavalMode ? Math.ceil(Number(state.fireShipCdByFaction?.[viewerFid || 'F1'] || 0)) : 0,
    calendar: cal,
    isMaritimeMap: Boolean(state.terrainFeatures?.sea),
    biome: state.biome ? { icon: state.biome.icon, name: state.biome.name, summary: state.biome.summary } : null,
    weather: state.weather ? { code: state.weather.code, icon: state.weather.icon, name: state.weather.name, summary: state.weather.summary, color: state.weather.color } : null,
    weatherRemaining: Math.ceil(state.weatherTimer || 0),
    dayNight: computeBattleDayNight(state.elapsed || 0, state.weather?.code || 'QUANG_DANG'),
    factions: state.factions.map((f) => {
      const owned = state.nodes.filter((n) => n.ownerId === f.id);
      const isViewerAlly = !viewerFid || f.id === viewerFid || isAllyOwner(f.id, viewerFid);
      const totalTroops = isViewerAlly ? owned.reduce((s, n) => s + Math.floor(n.troops), 0) : '?';
      const totalRegen = isViewerAlly ? owned.reduce((s, n) => s + Number(n.cachedRegen || 0), 0).toFixed(1) : '?';
      const grainBal = isViewerAlly ? computeFactionGrainBalance(f, state.nodes, state.convoys, cal.season) : null;
      const totalLocalGrain = isViewerAlly
        ? owned.reduce((s, n) => s + Math.max(0, Math.floor(Number(n.localGrain ?? 0))), 0)
        : '?';
      const allTroopsCount = isViewerAlly
        ? (grainBal ? (grainBal.garrisonTroops + grainBal.marchingTroops) : Number(totalTroops || 0))
        : '?';
      const grainNetNum = Number(grainBal ? grainBal.netPerSec : (f.grainNet || 0));
      const grainNetDay = isViewerAlly ? grainPerSecToPerDay(grainNetNum) : 0;
      const grainNetTxt = isViewerAlly ? `${grainNetDay >= 0 ? '+' : ''}${grainNetDay} kg/${t('supply.dayShort')}` : '';
      const grainStatus = evaluateGrainStatus(f.grain ?? GRAIN_LOGISTICS_RULES.INITIAL_GRAIN);
      const mods = computeFactionModifiers(f, state.nodes);
      const legacy = evaluateRegionLegacyBuffs(f.militaryScore || 0);
      const totals = { INFANTRY: 0, ARCHER: 0, CAVALRY: 0, SIEGE: 0 };
      const rates = { INFANTRY: 0, ARCHER: 0, CAVALRY: 0, SIEGE: 0 };
      const outpostCounts = {};
      let unitBreakdownTitle = t('cb.fogged');
      if (isViewerAlly) {
        const needDetailedProd = activeHudPopover.value === 'prod' || showFactionsDrawer.value;
        for (const n of owned) {
          totals.INFANTRY += Math.floor(Number(n.units?.INFANTRY || 0));
          totals.ARCHER += Math.floor(Number(n.units?.ARCHER || 0));
          totals.CAVALRY += Math.floor(Number(n.units?.CAVALRY || 0));
          totals.SIEGE += Math.floor(Number(n.units?.SIEGE || 0));
          if (HUD_OUTPOST_TIERS.has(n.tier)) {
            outpostCounts[n.tier] = (outpostCounts[n.tier] || 0) + 1;
          }
          if (needDetailedProd) {
            const r = Number(n.cachedRegen || 0);
            if (r > 0) {
              const ob = computeAdjacentOutpostBonuses(n, state.nodeByCode, state.adjacency);
              const wI = 0.44 * (1 + (ob.INFANTRY || 0));
              const wA = 0.30 * (1 + (ob.ARCHER || 0));
              const wC = 0.17 * (1 + (ob.CAVALRY || 0));
              const wS = 0.09 * (1 + (ob.SIEGE || 0));
              const wT = wI + wA + wC + wS;
              rates.INFANTRY += (r * wI) / wT;
              rates.ARCHER += (r * wA) / wT;
              rates.CAVALRY += (r * wC) / wT;
              rates.SIEGE += (r * wS) / wT;
            }
          }
        }
        unitBreakdownTitle = needDetailedProd
          ? `${t('cb.unitBreak')}\n• ${t('data.warfare.unit.INFANTRY.name')}: ${totals.INFANTRY} (+${rates.INFANTRY.toFixed(2)}/s)\n• ${t('data.warfare.unit.ARCHER.name')}: ${totals.ARCHER} (+${rates.ARCHER.toFixed(2)}/s)\n• ${t('data.warfare.unit.CAVALRY.name')}: ${totals.CAVALRY} (+${rates.CAVALRY.toFixed(2)}/s)\n• ${t('data.warfare.unit.SIEGE.name')}: ${totals.SIEGE} (+${rates.SIEGE.toFixed(2)}/s)`
          : '';
      }
      const ownedOutposts = Object.entries(outpostCounts).map(([tier, count]) => ({
        tier,
        name: CITY_TIER_RULES[tier]?.name || tier,
        icon: CITY_TIER_RULES[tier]?.icon || '⛺',
        count,
      }));
      return {
        id: f.id,
        teamId: f.teamId || 'FFA',
        teamLabel: f.teamId === 'TEAM_1' ? t('cb.t1') : f.teamId === 'TEAM_2' ? t('cb.t2') : f.teamId === 'TEAM_3' ? t('cb.t3') : '',
        shortName: f.regionName || f.baseName,
        tag: f.isAi ? 'AI' : f.id,
        color: f.color,
        isAi: f.isAi,
        territories: owned.length,
        bigCities: mods.bigCitiesCount,
        depots: mods.depotsCount,
        relays: mods.relaysCount,
        totalTroops,
        totalRegen,
        unitBreakdownTitle,
        unitTotals: totals,
        unitRates: {
          INFANTRY: Number(rates.INFANTRY.toFixed(2)),
          ARCHER: Number(rates.ARCHER.toFixed(2)),
          CAVALRY: Number(rates.CAVALRY.toFixed(2)),
          SIEGE: Number(rates.SIEGE.toFixed(2)),
        },
        ownedOutposts,
        grain: totalLocalGrain,
        allTroops: allTroopsCount,
        garrisonTroops: grainBal ? grainBal.garrisonTroops : 0,
        marchingTroops: grainBal ? grainBal.marchingTroops : 0,
        grainIncome: grainBal ? Number(grainBal.incomePerSec || 0).toFixed(1) : '0.0',
        grainUpkeep: grainBal ? Number(grainBal.upkeepPerSec || 0).toFixed(1) : '0.0',
        grainNetNum,
        grainNetDay,
        grainNet: grainNetTxt,
        grainLabel: grainStatus.label,
        grainColor: isViewerAlly ? grainStatus.color : '#bca989',
        grainTitle: isViewerAlly ? `${grainStatus.label}: ${grainStatus.summary}` : t('cb.fogged'),
        legacyIcons: legacy.active.map((m) => m.icon).join(''),
        items: isViewerAlly ? f.items.map((it) => ({ code: it.code, icon: it.icon, name: it.name })) : [],
        speedBoost: Math.ceil(f.speedBoostTimer || 0),
        eliminated: f.eliminated,
      };
    }),
    feed: state.feed.slice(0, 28),
    selectedAmbush: (() => {
      if (!selectedAmbushId.value) return null;
      const am = (state.ambushes || []).find((a) => a.id === selectedAmbushId.value);
      if (!am) return null;
      const na = state.nodeByCode[am.aCode];
      const nb = state.nodeByCode[am.bCode];
      const hasEnemy = state.convoys.some((cv) => !isAllyOwner(cv.ownerId, am.ownerId) && Math.hypot(cv.x - am.x, cv.y - am.y) <= (am.strikeRange || 265));
      return {
        id: am.id,
        troops: Math.floor(am.troops),
        status: am.status,
        timer: Math.ceil(am.timer),
        aCode: am.aCode,
        aName: na?.short || am.aCode,
        bCode: am.bCode,
        bName: nb?.short || am.bCode,
        hasEnemy,
      };
    })(),
    inspectedNode: (() => {
      // Nếu đang soi 1 ụ Pháo Mai Phục dọc đường
      if (inspectedCannonId.value) {
        const ac = (state.ambushCannons || []).find((x) => x.id === inspectedCannonId.value);
        if (ac) {
          const ownerF = state.factionById[ac.ownerId];
          const interval = Math.max(0.2, Number(ac.interval || ENGINEERING_RULES.CONQUEST.CANNON_INTERVAL || 2.1));
          const shotsPerSec = (1 / interval).toFixed(2);
          const dmg = ac.damage || ENGINEERING_RULES.CONQUEST.CANNON_DAMAGE || 4;
          const splash = ac.splashRadius || ENGINEERING_RULES.CONQUEST.CANNON_SPLASH_RADIUS || 95;
          const rangePx = ac.range || ENGINEERING_RULES.CONQUEST.CANNON_RANGE || 470;
          return {
            code: ac.id,
            isCannon: true,
            name: t('cb.ac.name'),
            tierName: t('cb.ac.tier'),
            terrainIcon: '🎯',
            terrainName: t('cb.ac.ter'),
            terrainPros: t('cb.ac.pros', { r: rangePx, s: splash }),
            terrainCons: t('cb.ac.cons', { s: Math.ceil(ac.timer) }),
            grainRate: '0.0',
            grainStore: 0,
            fogHidden: false,
            intelNote: '',
            regen: '0.0',
            ownerName: ownerF ? (ownerF.regionName || ownerF.baseName) : t('cb.ours'),
            ownerColor: ownerF?.color || ac.color || '#ff9f43',
            troops: `${Math.ceil(ac.timer)}s`,
            wallHp: Math.ceil(ac.hp),
            wallMaxHp: Math.round(ac.maxHp || 30),
            firepower: {
              icon: '💣',
              name: t('cb.ac.gun'),
              shotsPerSec,
              unitLabel: t('cb.shotsSec'),
              dmgPerShot: dmg,
              rangePx,
              splashRadius: splash,
              minTroops: 0,
              active: true,
              note: t('cb.ac.note', { sps: shotsPerSec, i: interval.toFixed(1), d: dmg }),
            },
            generals: [],
          };
        }
        inspectedCannonId.value = null;
      }
      // CHỈ HIỆN KHI ẤN 3 LẦN VÀO THÀNH (inspectedCityCode), KHÔNG HIỆN KHI QUƠ CHUỘT QUA!
      const inspectCode = inspectedCityCode.value;
      const n = inspectCode ? state.nodeByCode[inspectCode] : null;
      if (!n) return null;
      const vis = evaluateNodeVisibility({
        node: n,
        viewerFactionId: viewerFid,
        factionById: state.factionById,
        nodes: state.nodes,
        convoys: state.convoys,
        ambushes: state.ambushes || [],
        adjacency: state.adjacency,
        intelMemory: state.intelMemory,
        elapsed: state.elapsed,
        weather: state.weather,
      });
      const tier = CITY_TIER_RULES[n.tier] || CITY_TIER_RULES.HUYEN_THANH;
      const ownerF = n.ownerId && n.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? state.factionById[n.ownerId] : null;
      const gens = vis.visible && ownerF
        ? (ownerF.generals || [])
          .filter((g) => g.stationedCode === n.code && g.status === 'SAN_SANG' && !g.marchingConvoyId)
          .map((g) => {
            const prof = GENERAL_GARRISON_BUFFS[g.role] || GENERAL_GARRISON_BUFFS.DAI_TUONG;
            return {
              role: g.role,
              name: g.name,
              title: props.generalsCatalog[g.role]?.title || g.role,
              hp: Math.round(g.hp ?? g.maxHp ?? 120),
              maxHp: Math.round(g.maxHp ?? 120),
              recovering: Boolean(g.recovering),
              auraTag: prof.auraTag,
              allySummary: prof.allySummary,
              enemySummary: prof.enemySummary,
            };
          })
        : [];
      const terrainInfo = getTerrainTacticalInfo(n.terrain);
      const nodeGrainRate = computeNodeGrainPerSec(n, cal.season);
      const grainEconomy = computeNodeGrainEconomy(n, cal.season);
      const localUpkeepPerSec = (Number(n.troops || 0) * Number(GRAIN_LOGISTICS_RULES.TROOP_UPKEEP_PER_SEC || 0.012));
      const grainNetPerSec = Number((grainEconomy.ratePerSec - localUpkeepPerSec).toFixed(2));
      const grainSustainSec = grainNetPerSec < -0.01
        ? Math.max(0, Math.floor((grainEconomy.localGrain || 0) / Math.abs(grainNetPerSec)))
        : null;
      const grainLow = (grainEconomy.localGrain || 0) / Math.max(1, grainEconomy.localGrainMax || 1400) < 0.25;
      const turret = tier.turret || null;
      const hasPho1 = Boolean(ownerF?.generals?.some((g) => g.role === 'PHO_TUONG_1' && g.stationedCode === n.code && g.status === 'SAN_SANG'));
      const firepower = turret
        ? (() => {
            const interval = Math.max(0.25, Number(turret.interval || 1.6));
            const shotsPerSec = (1 / interval).toFixed(2);
            const isCannon = turret.kind === 'CANNON';
            const dmg = computeCitadelTurretDamage(n, hasPho1);
            const active = vis.visible ? Math.floor(n.troops) >= (turret.minTroops || 0) : true;
            return {
              icon: isCannon ? '💣' : '🏹',
              name: turret.name,
              shotsPerSec,
              unitLabel: isCannon ? t('cb.canSec') : t('cb.arrSec'),
              dmgPerShot: dmg,
              rangePx: turret.range,
              splashRadius: turret.splashRadius || 0,
              minTroops: turret.minTroops || 0,
              active,
              note: isCannon
                ? t('cb.tur.can', { sps: shotsPerSec, i: interval.toFixed(1), d: dmg, sp: turret.splashRadius ? t('cb.tur.sp', { r: turret.splashRadius }) : '' })
                : t('cb.tur.arr', { sps: shotsPerSec, i: interval.toFixed(1), d: dmg }),
            };
          })()
        : null;
      return {
        code: n.code,
        isCannon: false,
        name: n.name,
        tierName: tier.name,
        terrainIcon: terrainInfo.icon,
        terrainName: terrainInfo.name,
        terrainPros: terrainInfo.pros,
        terrainCons: terrainInfo.cons,
        grainRate: nodeGrainRate.toFixed(1),
        grainStore: Math.round(n.grainStore || tier.grainLoot || 18),
        grainEconomy,
        grainNetPerSec,
        grainSustainSec,
        grainLow,
        cityLevel: Math.max(1, Number(n.cityLevel || 1)),
        cityUpgradeCost: getInBattleCityUpgradeCost(n),
        supplyLocked: Boolean(n.supplyLocked),
        population: vis.visible ? Math.floor(Number(n.population ?? grainEconomy.population ?? 0)) : '?',
        populationCap: vis.visible ? Math.round(Number(n.populationCap ?? grainEconomy.populationCap ?? 3000)) : '?',
        popPct: vis.visible ? Number(grainEconomy.popPct ?? 0) : 0,
        popGrainPct: vis.visible ? Math.round(Number(grainEconomy.popGrainMult ?? 1) * 100) : 100,
        recommendedTroops: vis.visible ? Number(grainEconomy.recommendedTroops ?? 0) : '?',
        migrationRate: vis.visible ? Math.round(Number(n.migrationRate || 0) * 10) / 10 : 0,
        frontlineDist: Number(n.frontlineDist || 0),
        isDeepRear: Boolean(n.isDeepRear),
        recruitMode: n.recruitMode || 'auto',
        recruitPaused: Boolean(n.recruitPaused),
        rearMinGarrison: Number(n.rearMinGarrison || 0),
        canDemobilize: Boolean(vis.visible && Math.floor(n.troops || 0) > (n.recruitPaused ? getRearGuardMinGarrison(n) : POPULATION_RULES.DEMOBILIZE_KEEP_MIN)),
        isOwnedByViewer: Boolean(viewerFid && n.ownerId === viewerFid),
        fogHidden: !vis.visible,
        intelNote: vis.reason === 'OVERWHELM_INTEL' ? t('cb.intelOver', { s: vis.remainingSec }) : '',
        regen: vis.visible ? Number(n.cachedRegen || 0).toFixed(1) : '?',
        ownerName: ownerF ? (ownerF.regionName || ownerF.baseName) : (n.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? t('ce.bandits') : t('cr.neutral')),
        ownerColor: ownerF?.color || '#b8a582',
        troops: vis.visible ? Math.floor(n.troops) : '?',
        wallHp: vis.visible ? Math.ceil(n.wallHp ?? n.wallMaxHp ?? tier.wallMaxHp ?? 55) : '?',
        wallMaxHp: vis.visible ? Math.round(n.wallMaxHp ?? tier.wallMaxHp ?? 55) : '?',
        firepower,
        generals: gens,
      };
    })(),
  };
}

function drawPolygon(ctx, cx, cy, r, sides, rotation = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const a = rotation + (i / sides) * Math.PI * 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawCitadel(ctx, node, faction) {
  const tierInfo = CITY_TIER_RULES[node.tier] || CITY_TIER_RULES.HUYEN_THANH;
  const r = tierInfo.radius;
  const isBandit = node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID;
  const shakeX = node.siegeShake > 0 ? Math.sin(state.elapsed * 64) * node.siegeShake * 8 : 0;
  const shakeY = node.siegeShake > 0 ? Math.cos(state.elapsed * 58) * node.siegeShake * 6 : 0;
  const x = node.x + shakeX;
  const y = node.y + shakeY;

  if (node.huntBuff) {
    ctx.strokeStyle = '#ffe675';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, r + 15 + Math.sin(node.pulse) * 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000c';
    ctx.strokeText(`${node.huntBuff.icon} ${node.huntBuff.name}`, x, y - r - 28);
    ctx.fillStyle = '#fff09c';
    ctx.fillText(`${node.huntBuff.icon} ${node.huntBuff.name}`, x, y - r - 28);
  }

  // Bóng đổ sâu + nền hào đá chân thành
  ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
  ctx.beginPath();
  ctx.arc(x + 6, y + 9, r + 5, 0, Math.PI * 2);
  ctx.fill();

  // Viền cảnh báo giao tranh khi thành đang bị vây hãm
  if (node.burnTimer > 0) {
    const glow = 0.25 + Math.abs(Math.sin(state.elapsed * 12)) * 0.35;
    ctx.strokeStyle = `rgba(255, 92, 34, ${glow})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(x, y, r + 11, 0, Math.PI * 2);
    ctx.stroke();
  }

  const baseCol = node.flash > 0 ? '#fff2c4' : isBandit ? '#8a551c' : faction ? faction.color : '#4b453d';

  if (node.tier === 'DO_THANH') {
    // Tường đá ngoại thành 2 tầng + 8 chòi canh góc bát giác
    drawPolygon(ctx, x, y, r + 10, 8, Math.PI / 8);
    ctx.fillStyle = '#241b11';
    ctx.fill();
    ctx.strokeStyle = '#c99b44';
    ctx.lineWidth = 4;
    ctx.stroke();

    for (let t = 0; t < 8; t += 1) {
      const a = Math.PI / 8 + (t / 8) * Math.PI * 2;
      const tx = x + Math.cos(a) * (r + 7);
      const ty = y + Math.sin(a) * (r + 7);
      ctx.fillStyle = '#3b2e1e';
      ctx.strokeStyle = '#f2cc6c';
      ctx.lineWidth = 2;
      ctx.fillRect(tx - 6, ty - 6, 12, 12);
      ctx.strokeRect(tx - 6, ty - 6, 12, 12);
    }

    // Lõi thành + vệt ánh sáng mái đồng 3D
    drawPolygon(ctx, x, y, r - 1, 8, Math.PI / 8);
    ctx.fillStyle = baseCol;
    ctx.fill();
    ctx.strokeStyle = '#ffebb0';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Tầng tối bán nguyệt dưới tạo độ sâu kim loại/đá khối
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r - 5, 0.15 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 245, 210, 0.18)';
    ctx.beginPath();
    ctx.arc(x - 6, y - 8, r * 0.56, Math.PI, Math.PI * 1.9);
    ctx.closePath();
    ctx.fill();
  } else if (node.tier === 'TRONG_TRAN' || node.tier === 'QUAN_AI_BIEN') {
    // Tường đá lục giác + 6 tháp góc & lỗ châu mai
    drawPolygon(ctx, x, y, r + 6, 6, Math.PI / 6);
    ctx.fillStyle = '#241c13';
    ctx.fill();
    ctx.strokeStyle = node.tier === 'QUAN_AI_BIEN' ? '#79d0eb' : '#d9b566';
    ctx.lineWidth = 3.4;
    ctx.stroke();

    for (let t = 0; t < 6; t += 1) {
      const a = Math.PI / 6 + (t / 6) * Math.PI * 2;
      const tx = x + Math.cos(a) * (r + 4);
      const ty = y + Math.sin(a) * (r + 4);
      ctx.fillStyle = '#3c3022';
      ctx.strokeStyle = node.tier === 'QUAN_AI_BIEN' ? '#a6e5ff' : '#f2d085';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(tx, ty, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    drawPolygon(ctx, x, y, r - 2, 6, Math.PI / 6);
    ctx.fillStyle = baseCol;
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.beginPath();
    ctx.arc(x, y, r - 5, 0.12 * Math.PI, 0.95 * Math.PI);
    ctx.closePath();
    ctx.fill();
  } else if (node.tier === 'KHO_LUONG') {
    // Mái kho lúa 2 lớp gỗ & viền xanh ngọc
    drawPolygon(ctx, x, y, r + 6, 4, Math.PI / 4);
    ctx.fillStyle = '#2b2012';
    ctx.fill();
    ctx.strokeStyle = '#8ef5a8';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    drawPolygon(ctx, x, y, r - 2, 4, Math.PI / 4);
    ctx.fillStyle = baseCol;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,244,190,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x + r * 0.55, y); ctx.stroke();
  } else if (node.tier === 'DICH_TRAM') {
    ctx.fillStyle = '#1f1c18';
    ctx.strokeStyle = '#7cd7ff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = baseCol;
    ctx.beginPath(); ctx.arc(x, y, r - 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(124, 215, 255, 0.42)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(x, y, r + 10, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  } else if (node.tier === 'TRAI_SON_TAC') {
    // Hàng rào cọc gỗ nhọn quanh trại sơn tặc
    ctx.strokeStyle = '#b87d3b';
    ctx.lineWidth = 3.2;
    for (let k = 0; k < 10; k += 1) {
      const a = (k / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
      ctx.lineTo(x + Math.cos(a) * (r + 10), y + Math.sin(a) * (r + 10));
      ctx.stroke();
    }
    drawPolygon(ctx, x, y, r + 1, 5, -Math.PI / 2);
    ctx.fillStyle = baseCol;
    ctx.fill();
    ctx.strokeStyle = isBandit ? '#ff9d3b' : '#f0dba8';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (node.tier === 'DOANH_TRAI_TAM') {
    drawPolygon(ctx, x, y, r + 4, 3, -Math.PI / 2);
    ctx.fillStyle = baseCol;
    ctx.fill();
    ctx.strokeStyle = '#ffe585';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (typeof node.tempTimer === 'number' && node.tempMax) {
      const ratio = Math.max(0, node.tempTimer / node.tempMax);
      ctx.strokeStyle = '#9ef5bc';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(x, y, r + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
    }
  } else {
    // Huyện Thành: tường đá cổ + lỗ châu mai 8 khía
    ctx.fillStyle = '#251e16';
    ctx.strokeStyle = '#cfb788';
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = baseCol;
    ctx.beginPath(); ctx.arc(x, y, r - 2, 0, Math.PI * 2); ctx.fill();

    // Bóng khối dưới + ánh sáng trên trái
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath(); ctx.arc(x, y, r - 3, 0.1 * Math.PI, 0.9 * Math.PI); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 245, 215, 0.35)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(x, y, r - 4, Math.PI * 1.1, Math.PI * 1.85); ctx.stroke();
  }

  // Cờ Quân Kỳ bay phấp phới bên sườn thành (cho thành đã có chủ!)
  if (faction || isBandit) {
    const fx = x + r * 0.72;
    const fy = y - r * 0.62;
    const wv = Math.sin(state.elapsed * 8.5 + node.x * 0.03) * 4;
    ctx.strokeStyle = '#e8cf8e';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(fx, fy + 16); ctx.lineTo(fx, fy - 24); ctx.stroke();
    ctx.fillStyle = isBandit ? '#d9842b' : faction.color;
    ctx.strokeStyle = '#fff0bd';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(fx, fy - 24);
    ctx.quadraticCurveTo(fx + 14, fy - 22 + wv, fx + 26, fy - 18 - wv * 0.5);
    ctx.lineTo(fx + 21, fy - 12);
    ctx.quadraticCurveTo(fx + 12, fy - 8 + wv * 0.6, fx, fy - 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Lửa cháy bập bùng trên tường thành khi đang bị công phá!
  if (node.burnTimer > 0) {
    const fl = Math.sin(state.elapsed * 22 + node.x) * 4;
    ctx.fillStyle = '#ff5719';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.65, y - r * 0.35);
    ctx.quadraticCurveTo(x - r * 0.55 + fl, y - r * 0.95, x - r * 0.42, y - r * 0.35);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(x - r * 0.53, y - r * 0.46, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = node.tier === 'DO_THANH' ? '900 48px system-ui, sans-serif' : '900 40px system-ui, sans-serif';
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.94)';
  ctx.strokeText(String(Math.floor(node.troops)), x, y - 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(Math.floor(node.troops)), x, y - 8);

  const regen = node.cachedRegen || 0;
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
  const subLabel = node.tier === 'DOANH_TRAI_TAM' && typeof node.tempTimer === 'number'
    ? `+${regen}/s · ${Math.ceil(node.tempTimer)}s`
    : (isBandit ? `🏴+${regen}/s` : faction ? `+${regen}/s` : t('cr.neutral'));
  ctx.strokeText(subLabel, x, y + 23);
  ctx.fillStyle = isBandit ? '#ffd285' : '#ffefad';
  ctx.fillText(subLabel, x, y + 23);

  // Nhãn tên thành to, sắc nét, có đinh đồng hai đầu
  const tw = node.labelWidth || 150;
  const tagY = y + r + 29;
  ctx.fillStyle = 'rgba(12, 9, 6, 0.95)';
  ctx.strokeStyle = isBandit ? '#d98c2b' : faction ? `${faction.color}ff` : '#7d6f56';
  ctx.lineWidth = 2.6;
  ctx.fillRect(x - tw / 2 - 14, tagY - 19, tw + 28, 38);
  ctx.strokeRect(x - tw / 2 - 14, tagY - 19, tw + 28, 38);
  ctx.font = node.tier === 'DO_THANH' ? '900 28px system-ui, sans-serif' : '800 25px system-ui, sans-serif';
  ctx.fillStyle = '#fff7de';
  ctx.fillText(node.labelText, x, tagY);

  if (node.wounded > 0) {
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillStyle = '#8ef5b3';
    ctx.fillText(`🏥+${node.wounded}`, x + r + 42, y);
  }

  if (node.stationedIcons) {
    ctx.font = '26px Segoe UI Emoji, sans-serif';
    ctx.fillText(node.stationedIcons, x, y - r - 20);
  }

  // Nòng Đại Bác bằng gang đen viền đồng thau HOẶC Tháp Cung Doanh Trại/Thành Trì xoay theo địch + tầm bắn!
  if (tierInfo.turret && faction && Math.floor(node.troops) >= tierInfo.turret.minTroops) {
    const isFocused = hoveredCode === node.code || state.cursors.F1?.focusCode === node.code || state.cursors.F2?.focusCode === node.code;
    if (isFocused) {
      ctx.strokeStyle = tierInfo.turret.kind === 'CANNON'
        ? 'rgba(255, 168, 76, 0.42)'
        : node.tier === 'DOANH_TRAI_TAM'
          ? 'rgba(130, 245, 175, 0.42)'
          : 'rgba(255, 232, 152, 0.28)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(x, y, tierInfo.turret.range, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (tierInfo.turret.kind === 'CANNON') {
      const ang = node.cannonAngle || 0;
      const recoil = (node.cannonRecoil || 0) * 10;
      ctx.save();
      ctx.translate(x + Math.cos(ang) * (r - 6 - recoil), y + Math.sin(ang) * (r - 6 - recoil));
      ctx.rotate(ang);
      ctx.fillStyle = '#5e3c1e';
      ctx.strokeStyle = '#d4a650';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-10, -11, 14, 5);
      ctx.fillRect(-10, 6, 14, 5);
      ctx.fillStyle = '#1f1c19';
      ctx.strokeStyle = '#e2b65b';
      ctx.lineWidth = 2.2;
      ctx.fillRect(-8, -6, 30, 12);
      ctx.strokeRect(-8, -6, 30, 12);
      ctx.fillStyle = '#d4a650';
      ctx.fillRect(16, -7.5, 6, 15);
      ctx.restore();
    } else if (node.tier === 'DOANH_TRAI_TAM') {
      // Tháp Cung gỗ + cánh cung đồng bắn tầm gần (195px — thấp hơn Pháo 330px!) trên Doanh Trại Dã Chiến!
      const ang = node.cannonAngle || 0;
      const recoil = (node.cannonRecoil || 0) * 4;
      ctx.save();
      ctx.translate(x + Math.cos(ang) * (r - 4 - recoil), y + Math.sin(ang) * (r - 4 - recoil));
      ctx.rotate(ang);
      ctx.fillStyle = '#6b4722';
      ctx.strokeStyle = '#d9b56c';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.strokeStyle = '#ffe285';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(4, 0, 12, -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(18, 0);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawArcherTower(ctx, tw) {
  const sx = tw.hitShake > 0 ? Math.sin(state.elapsed * 72) * tw.hitShake * 6 : 0;
  const sy = tw.hitShake > 0 ? Math.cos(state.elapsed * 66) * tw.hitShake * 4 : 0;
  const x = tw.x + sx;
  const y = tw.y + sy;
  const ratio = Math.max(0, tw.timer / Math.max(1, tw.maxTimer || 110));
  const fCol = tw.color || '#d94d42';
  const pulse = 0.5 + 0.5 * Math.sin((state.elapsed || 0) * 5.2);

  // Vòng tầm bắn nhẹ khi mới xây hoặc đang khai hỏa
  if ((tw.fireGlow || 0) > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 224, 120, ${Math.min(0.32, tw.fireGlow * 0.14)})`;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    const twRangeMult = currentFrameDayNight?.archerRangeMult ?? 1;
    ctx.arc(x, y, (tw.range || 380) * twRangeMult, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.38, 1.38);

  // Bóng đổ nền rộng tạo cảm giác uy nghi
  ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
  ctx.beginPath();
  ctx.ellipse(4, 13, 30, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Vòng thời gian tồn tại ở chân tháp
  ctx.strokeStyle = 'rgba(18, 14, 10, 0.72)';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(0, 8, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#f5d26b';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 8, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
  ctx.stroke();

  // Móng đá bậc thang & cọc gỗ chống kỵ binh xung quanh chân tháp
  ctx.fillStyle = '#5c554c';
  ctx.strokeStyle = '#241e18';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-21, 14);
  ctx.lineTo(21, 14);
  ctx.lineTo(17, 2);
  ctx.lineTo(-17, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hàng cọc nhọn gỗ phía trước
  ctx.strokeStyle = '#8b5e34';
  ctx.lineWidth = 2.2;
  for (let k = -2; k <= 2; k += 1) {
    const px = k * 7.5;
    ctx.beginPath();
    ctx.moveTo(px, 15);
    ctx.lineTo(px + k * 1.4, 7);
    ctx.stroke();
  }

  // Thân tháp gỗ lim 2 tầng kiên cố
  const bodyGrad = ctx.createLinearGradient(-14, 0, 14, 0);
  bodyGrad.addColorStop(0, '#4a311e');
  bodyGrad.addColorStop(0.5, '#7c5331');
  bodyGrad.addColorStop(1, '#3a2515');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#1f140c';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.lineTo(14, 4);
  ctx.lineTo(11, -24);
  ctx.lineTo(-11, -24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Khung dầm chéo + lỗ châu mai bắn tên
  ctx.strokeStyle = '#2b1b10';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-11, 2); ctx.lineTo(10, -14);
  ctx.moveTo(11, 2); ctx.lineTo(-10, -14);
  ctx.stroke();

  // Sàn chiến đấu (Vọng lâu) nhô ra có lan can & lá chắn sơn màu phe
  ctx.fillStyle = '#5e3d22';
  ctx.strokeStyle = '#1c120a';
  ctx.lineWidth = 1.7;
  ctx.fillRect(-17, -28, 34, 9);
  ctx.strokeRect(-17, -28, 34, 9);

  // Dải giáp màu phe + viền kim đồng quanh sàn canh
  ctx.fillStyle = fCol;
  ctx.fillRect(-15, -26, 30, 4.5);
  ctx.strokeStyle = '#f3cc6b';
  ctx.lineWidth = 1.1;
  ctx.strokeRect(-15, -26, 30, 4.5);

  // Lỗ bắn tên trên sàn canh
  ctx.fillStyle = '#15100c';
  ctx.fillRect(-10, -24, 3, 4);
  ctx.fillRect(-1.5, -24, 3, 4);
  ctx.fillRect(7, -24, 3, 4);

  // Nỏ Liên Châu xoay theo góc ngắm địch (giật nhẹ khi bắn)
  const ang = tw.angle || 0;
  const kick = (tw.recoil || 0) * 4;
  ctx.save();
  ctx.translate(0, -30);
  ctx.rotate(ang);
  ctx.strokeStyle = '#f8e096';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(4 - kick, -8);
  ctx.quadraticCurveTo(11 - kick, 0, 4 - kick, 8);
  ctx.stroke();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-4 - kick, 0);
  ctx.lineTo(13 - kick, 0);
  ctx.stroke();
  ctx.restore();

  // Mái ngói cong 2 lớp kiểu Vọng Lâu Hán – Tam Quốc (uy lực, sang trọng)
  const roofGrad = ctx.createLinearGradient(0, -49, 0, -28);
  roofGrad.addColorStop(0, '#3a4554');
  roofGrad.addColorStop(0.55, '#242c38');
  roofGrad.addColorStop(1, '#141922');
  ctx.fillStyle = roofGrad;
  ctx.strokeStyle = '#e6b85c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -49);
  ctx.quadraticCurveTo(11, -39, 23, -32);
  ctx.lineTo(18, -28);
  ctx.lineTo(-18, -28);
  ctx.lineTo(-23, -32);
  ctx.quadraticCurveTo(-11, -39, 0, -49);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Đỉnh tháp đồng vàng & cờ hiệu phe bay phấp phới
  ctx.strokeStyle = '#f5d26b';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -49);
  ctx.lineTo(0, -64);
  ctx.stroke();
  const wave = Math.sin((state.elapsed || 0) * 7 + x * 0.02) * 3;
  ctx.fillStyle = fCol;
  ctx.beginPath();
  ctx.moveTo(0, -63);
  ctx.quadraticCurveTo(9, -62 + wave, 17, -58 + wave * 0.8);
  ctx.lineTo(13, -53 + wave * 0.5);
  ctx.lineTo(0, -54);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffe58f';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  ctx.restore();

  // Nhãn HP & thời gian gọn gàng
  const txt = `🏹 ${Math.ceil(tw.hp)} · ${Math.ceil(tw.timer)}s`;
  const badgeTop = Math.max(46, y - 92);
  ctx.save();
  ctx.font = '900 18px "Segoe UI", Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bw = Math.max(108, Math.ceil(ctx.measureText(txt).width + 20));
  ctx.fillStyle = 'rgba(10, 12, 18, 0.9)';
  ctx.strokeStyle = tw.fireGlow > 0 ? '#ffe678' : fCol;
  ctx.lineWidth = 2.2;
  ctx.fillRect(x - bw / 2, badgeTop - 14, bw, 28);
  ctx.strokeRect(x - bw / 2, badgeTop - 14, bw, 28);
  ctx.fillStyle = '#fff3c4';
  ctx.fillText(txt, x, badgeTop + 1);
  ctx.restore();
}

function drawAmbushCannon(ctx, ac) {
  const sx = ac.hitShake > 0 ? Math.sin(state.elapsed * 72) * ac.hitShake * 7 : 0;
  const sy = ac.hitShake > 0 ? Math.cos(state.elapsed * 66) * ac.hitShake * 5 : 0;
  const x = ac.x + sx;
  const y = ac.y + sy;
  const isRevealed = ac.revealedTimer > 0;
  const ratio = Math.max(0, ac.timer / Math.max(1, ac.maxTimer || 75));

  // Vòng tầm bắn Pháo Mai Phục khi đang khai hỏa lộ hình
  if (isRevealed) {
    ctx.strokeStyle = 'rgba(255, 148, 56, 0.34)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    const acRangeMult = currentFrameDayNight?.cannonRangeMult ?? 1;
    ctx.arc(x, y, (ac.range || 470) * acRangeMult, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.45, 1.45);
  ctx.translate(-x, -y);

  // Bụi lá ngụy trang mai phục & bóng đổ
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + 6, 26, 19, 0, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = isRevealed ? 'rgba(54, 82, 40, 0.72)' : 'rgba(46, 86, 40, 0.92)';
  ctx.strokeStyle = ac.color;
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(x, y, 23, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Tán lá ngụy trang xung quanh ụ pháo
  ctx.fillStyle = '#3b6b32';
  for (let k = 0; k < 5; k += 1) {
    const a = k * 1.25 + 0.3;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 16, y + Math.sin(a) * 16, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vòng thời gian tồn tại của ụ pháo
  ctx.strokeStyle = '#ffcf5c';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(x, y, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
  ctx.stroke();

  // Cỗ Xe Pháo Thần Công Tam Quốc (nòng đồng thau cached 2× + bánh xe nan hoa lăn động + giật lùi + cờ phe bay!)
  drawAncientCannon(ctx, x, y, ac.angle || 0, {
    scale: 1.06,
    recoil: ac.recoil || 0,
    flag: ac.color || '#d94d42',
    elapsed: state.elapsed,
  });

  // Nhãn HP & thời gian gọn gàng, kẹp vị trí để không bị che ở sát mép trên màn hình!
  const txt = `💣 ${ac.hp} · ${Math.ceil(ac.timer)}s`;
  const badgeTop = Math.max(46, y - 54);
  ctx.font = '900 19px "Segoe UI", Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10, 8, 6, 0.92)';
  ctx.strokeStyle = ac.color;
  ctx.lineWidth = 2.2;
  ctx.fillRect(x - 58, badgeTop, 116, 26);
  ctx.strokeRect(x - 58, badgeTop, 116, 26);
  ctx.fillStyle = '#ffe585';
  ctx.fillText(txt, x, badgeTop + 13);
  ctx.restore();
}

function drawMarchingArmy(ctx, c) {
  const jx = c.hitShake > 0 ? Math.sin(state.elapsed * 78 + c.phase) * c.hitShake * 7 : 0;
  const jy = c.hitShake > 0 ? Math.cos(state.elapsed * 70 + c.phase) * c.hitShake * 5 : 0;
  const cx = c.x + jx;
  const cy = c.y + jy;
  const dx = c.tx - c.x;
  const dy = c.ty - c.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const soldierCount = Math.min(7, Math.max(3, Math.ceil(c.troops / 11)));
  const stride = state.elapsed * 14 + c.phase;

  // Khí thế xung phong cho đại quân hoặc đang bật Tốc Hành!
  const boosted = !c.isBandit && (state.factionById[c.ownerId]?.speedBoostTimer || 0) > 0;
  if (boosted || c.troops >= 35) {
    ctx.strokeStyle = boosted ? 'rgba(255, 224, 110, 0.55)' : 'rgba(255, 240, 200, 0.28)';
    ctx.lineWidth = boosted ? 3.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + ux * 20 - px * 16, cy + uy * 20 - py * 16);
    ctx.lineTo(cx + ux * 32, cy + uy * 32);
    ctx.lineTo(cx + ux * 20 + px * 16, cy + uy * 20 + py * 16);
    ctx.stroke();
  }

  for (let s = 0; s < soldierCount; s += 1) {
    const row = Math.floor((s + 1) / 2);
    const side = s === 0 ? 0 : (s % 2 === 1 ? -1 : 1);
    const bob = Math.sin(stride + s * 1.4) * 2.4;
    const lx = -row * 11 + bob;
    const ly = side * (8 + row * 4.2);
    const sx = cx + ux * lx + px * ly;
    const sy = cy + uy * lx + py * ly;

    // Bóng chạm đất
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(sx + 2, sy + 5, 7.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Giáo/Kích ánh thép chĩa thẳng hướng hành quân
    ctx.strokeStyle = '#c4a168';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(sx - ux * 4, sy - uy * 4);
    ctx.lineTo(sx + ux * 16, sy + uy * 16);
    ctx.stroke();
    ctx.strokeStyle = '#f5f8ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(sx + ux * 12, sy + uy * 12);
    ctx.lineTo(sx + ux * 21, sy + uy * 21);
    ctx.stroke();

    // Thân giáp chiến binh + mũ thép sáng (chớp trắng cục bộ khi vừa bị trúng đạn!)
    ctx.fillStyle = c.hitFlash > 0 ? '#fff4cc' : c.color;
    ctx.strokeStyle = '#201812';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx, sy, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Khiên tròn viền đồng phía trước
    ctx.fillStyle = '#3b2d20';
    ctx.strokeStyle = '#f0cf7b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx + ux * 4.5 + px * 3, sy + uy * 4.5 + py * 3, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Đỉnh mũ thép phản sáng
    ctx.fillStyle = '#e5ebf2';
    ctx.beginPath();
    ctx.arc(sx - 1.5, sy - 1.8, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cờ Chiến Tam Quốc lượn sóng 2 nhịp + tua rua vàng
  const w1 = Math.sin(state.elapsed * 11 + c.phase) * 4.5;
  const w2 = Math.cos(state.elapsed * 11 + c.phase) * 3.5;
  ctx.strokeStyle = '#f2d180';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(cx, cy + 4); ctx.lineTo(cx, cy - 34); ctx.stroke();

  ctx.fillStyle = c.color;
  ctx.strokeStyle = '#fff0b8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 34);
  ctx.quadraticCurveTo(cx + 15, cy - 32 + w1, cx + 28, cy - 26 + w2);
  ctx.lineTo(cx + 22, cy - 20 + w1 * 0.4);
  ctx.lineTo(cx + 27, cy - 14 + w2);
  ctx.quadraticCurveTo(cx + 14, cy - 12 + w1 * 0.6, cx, cy - 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const badgeTxt = c.isBandit ? `🏴${c.troops}` : String(c.troops);
  const bw = Math.max(60, badgeTxt.length * 18 + 24);
  ctx.fillStyle = 'rgba(10, 8, 6, 0.96)';
  ctx.strokeStyle = c.hitFlash > 0 ? '#ff6a42' : c.attackBonus > 0.18 ? '#ffd86b' : c.color;
  ctx.lineWidth = 2.8;
  ctx.fillRect(cx - bw / 2, cy - 72, bw, 36);
  ctx.strokeRect(cx - bw / 2, cy - 72, bw, 36);

  ctx.font = '900 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(badgeTxt, cx, cy - 54);
}

function drawNavalStake(ctx, st, isHighTide, viewerFid) {
  const isMine = !viewerFid || isAllyOwner(st.ownerId, viewerFid);
  // Khi Triều Lên: Cọc Ngầm ẩn dưới mặt nước đối với địch!
  if (isHighTide && !isMine) return;
  const sx = st.hitShake > 0 ? Math.sin(state.elapsed * 70) * st.hitShake * 5 : 0;
  const x = st.x + sx;
  const y = st.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(st.angle + Math.PI / 2);
  ctx.globalAlpha = isHighTide ? 0.52 : 0.96;

  // Vòng sóng nước quanh bãi cọc
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 16, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 5 cọc gỗ lim vót nhọn nhô khỏi mặt nước (Nước Ròng nhô cao rõ, Triều Lên ngập nửa)
  const tipH = isHighTide ? 12 : 24;
  for (let k = -2; k <= 2; k += 1) {
    const px = k * 14;
    ctx.fillStyle = '#5c3c1e';
    ctx.strokeStyle = '#e5c17b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px - 4, 8);
    ctx.lineTo(px, -tipH);
    ctx.lineTo(px + 4, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  if (isMine || !isHighTide) {
    ctx.save();
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const txt = `🪵 ${Math.ceil(st.hp)} · ${Math.ceil(st.timer)}s`;
    const bw = Math.max(96, Math.ceil(ctx.measureText(txt).width + 18));
    ctx.fillStyle = 'rgba(8, 20, 32, 0.88)';
    ctx.strokeStyle = isHighTide ? '#67e8f9' : '#f5d26b';
    ctx.lineWidth = 1.8;
    ctx.fillRect(x - bw / 2, y - 48, bw, 24);
    ctx.strokeRect(x - bw / 2, y - 48, bw, 24);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(txt, x, y - 35);
    ctx.restore();
  }
}

function drawBarricade(ctx, b) {
  const bx = b.x + (b.hitShake > 0 ? Math.sin(state.elapsed * 74) * b.hitShake * 8 : 0);
  const by = b.y + (b.hitShake > 0 ? Math.cos(state.elapsed * 66) * b.hitShake * 7 : 0);
  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(1.45, 1.45);
  ctx.rotate(b.angle + Math.PI / 2);
  ctx.fillStyle = '#6b421c';
  ctx.strokeStyle = '#ffcf6b';
  ctx.lineWidth = 2.5;
  ctx.fillRect(-24, -7, 48, 14);
  ctx.strokeRect(-24, -7, 48, 14);
  ctx.strokeStyle = '#f5e0b0';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let k = -18; k <= 18; k += 9) {
    ctx.moveTo(k, -14);
    ctx.lineTo(k, 14);
  }
  ctx.stroke();
  ctx.restore();

  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(12, 9, 6, 0.94)';
  ctx.strokeStyle = b.color;
  ctx.lineWidth = 3;
  ctx.fillRect(bx - 88, by - 66, 176, 40);
  ctx.strokeRect(bx - 88, by - 66, 176, 40);
  ctx.fillStyle = '#ffe585';
  ctx.fillText(`🚧 ${b.hp} · ${Math.ceil(b.timer)}s`, bx, by - 36);
}

function clampCamera() {
  const z = Math.max(1, Math.min(4.0, zoomLevel.value));
  zoomLevel.value = Number(z.toFixed(2));
  lastCameraMoveMs = performance.now();
  if (z <= 1.001) {
    camPanX = 0;
    camPanY = 0;
    return;
  }
  const maxPanX = (W * (z - 1)) / (2 * z);
  const maxPanY = (H * (z - 1)) / (2 * z);
  camPanX = Math.max(-maxPanX, Math.min(maxPanX, camPanX));
  camPanY = Math.max(-maxPanY, Math.min(maxPanY, camPanY));
}

function zoomBy(delta, anchorClientX = null, anchorClientY = null) {
  const prevZ = Math.max(1, zoomLevel.value);
  const nextZ = Math.max(1, Math.min(4.0, Number((prevZ + delta).toFixed(2))));
  if (Math.abs(nextZ - prevZ) < 0.001) return;

  if (anchorClientX !== null && anchorClientY !== null && canvasRef.value) {
    const { rect, drawW, drawH, offX, offY } = getCanvasDrawBox();
    const nx = Math.max(0, Math.min(1, (anchorClientX - rect.left - offX) / Math.max(1, drawW)));
    const ny = Math.max(0, Math.min(1, (anchorClientY - rect.top - offY) / Math.max(1, drawH)));
    const worldX = W / 2 + camPanX + (nx - 0.5) * (W / prevZ);
    const worldY = H / 2 + camPanY + (ny - 0.5) * (H / prevZ);
    zoomLevel.value = nextZ;
    camPanX = worldX - W / 2 - (nx - 0.5) * (W / nextZ);
    camPanY = worldY - H / 2 - (ny - 0.5) * (H / nextZ);
  } else {
    zoomLevel.value = nextZ;
  }
  clampCamera();
}

function resetZoom() {
  zoomLevel.value = 1;
  camPanX = 0;
  camPanY = 0;
}

function cycleZoom() {
  if (zoomLevel.value >= 2.2) resetZoom();
  else zoomBy(0.5);
}

const CONVOY_INTEL_CLOSE_PX = 130; // Áp sát quân/thành phe ta (cận chiến)
const CONVOY_INTEL_ARCHER_PX = 230; // Cung thủ đi cùng đạo quân phe ta
const CONVOY_INTEL_NODE_PAD = 95; // Cự ly sát tường thành phe ta = bán kính + 95

// Đạo quân địch lộ quân số khi: (1) sát quân/thành phe ta, (2) lọt tầm bắn pháo/nỏ/cung của thành hoặc ụ pháo mai phục phe ta, (3) cung thủ phe ta.
// Chỉ ảnh hưởng hiển thị theo góc nhìn từng người chơi (Rank/PK mỗi client tự ẩn đối thủ); KHÔNG đổi logic giao tranh/AI.
function isConvoyCountRevealed(c, viewerFid) {
  if (!viewerFid || !state) return true;
  if (c.ownerId === viewerFid || isAllyOwner(c.ownerId, viewerFid)) return true;
  const nodes = state.nodes;
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (!n.ownerId || n.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID) continue;
    if (n.ownerId !== viewerFid && !isAllyOwner(n.ownerId, viewerFid)) continue;
    const tier = CITY_TIER_RULES[n.tier];
    const d = Math.hypot(c.x - n.x, c.y - n.y);
    if (d <= (tier?.radius || 62) + CONVOY_INTEL_NODE_PAD) return true;
    if (tier?.turret && d <= tier.turret.range && Math.floor(n.troops) >= (tier.turret.minTroops || 0)) return true;
  }
  const convoys = state.convoys;
  for (let i = 0; i < convoys.length; i += 1) {
    const o = convoys[i];
    if (o === c || o._dead || o.isBandit || o.isSupplyWagon) continue;
    if (o.ownerId !== viewerFid && !isAllyOwner(o.ownerId, viewerFid)) continue;
    const d = Math.hypot(c.x - o.x, c.y - o.y);
    if (d <= CONVOY_INTEL_CLOSE_PX) return true;
    if (d <= CONVOY_INTEL_ARCHER_PX && Number(o.units?.ARCHER || 0) >= 1) return true;
  }
  const cannons = state.ambushCannons || [];
  for (let i = 0; i < cannons.length; i += 1) {
    const ac = cannons[i];
    if (ac.ownerId !== viewerFid && !isAllyOwner(ac.ownerId, viewerFid)) continue;
    if (Math.hypot(c.x - ac.x, c.y - ac.y) <= (ac.range || 470)) return true;
  }
  return false;
}

function ensureStaticSceneCache() {
  if (!state) return;
  let ownerSig = '';
  for (let i = 0; i < state.nodes.length; i += 1) {
    const nd = state.nodes[i];
    if (nd.tier === 'DOANH_TRAI_TAM') continue;
    ownerSig += `${nd.code}:${nd.ownerId || '_'};`;
  }
  const viewerFid = isObserver.value ? null : primaryMobileFid.value;
  const assetVer = getBattleAssetVersion();
  const langSample = state.nodes[0]?.labelText || '';
  const baseKey = `${bufW}x${bufH}|${atlasPaintVersion}|av${assetVer}|vf:${viewerFid || 'OBS'}|lbl:${langSample}|${state.weather?.code || 'Q'}|${state.customRoads.length}|${state.edgeMeta.length}`;
  const key = `${baseKey}|${ownerSig}`;
  if (staticSceneCanvas && staticSceneKey === key) return;
  // Khi chiếm nhiều thành dồn dập cuối trận: debounce bake lại lớp tĩnh tối đa 1 lần / 260ms (trừ khi đổi kích thước/thời tiết/đường/asset)
  const nowMs = performance.now();
  if (staticSceneCanvas && staticSceneBaseKey === baseKey && nowMs - lastStaticSceneBakeMs < 260) {
    return;
  }
  lastStaticSceneBakeMs = nowMs;
  staticSceneBaseKey = baseKey;

  if (!staticSceneCanvas || staticSceneCanvas.width !== bufW || staticSceneCanvas.height !== bufH) {
    releaseCanvas(staticSceneCanvas);
    staticSceneCanvas = document.createElement('canvas');
    staticSceneCanvas.width = bufW;
    staticSceneCanvas.height = bufH;
  }
  const sctx = staticSceneCanvas.getContext('2d', { alpha: false });
  if (!sctx) return;

  // Bake toàn bộ lớp tĩnh (Bản đồ màu địa lý + Nền địa hình ghép ô 512px sắc nét + Địa hình + Biên giới Vector + Quan Đạo)
  // Không vẽ lại mỗi frame 60 FPS; khi pan/zoom chỉ cần 1 lệnh drawImage từ staticSceneCanvas!
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  if (state.isNavalMode) {
    sctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
    drawNavalOceanAndIslands(sctx, state.navalIslands, W, H);
  } else {
    sctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
    drawWorldSpaceCrispGround(sctx, state.biome?.code, W, H, state.terrainFeatures);
  }
  drawTacticalTerrainOverlay(sctx, state.terrainFeatures, state.weather, 0, W, H, state.nodes, state.factionById);
  drawLiveFactionTerritoryTint(sctx, state.nodes, state.factionById, W, H);
  if (state.customRoads.length) {
    for (let i = 0; i < state.customRoads.length; i += 1) {
      const cr = state.customRoads[i];
      const na = state.nodeByCode[cr.aCode];
      const nb = state.nodeByCode[cr.bCode];
      if (!na || !nb) continue;
      sctx.strokeStyle = 'rgba(42, 28, 12, 0.78)';
      sctx.lineWidth = 14;
      sctx.setLineDash([]);
      sctx.beginPath(); sctx.moveTo(na.x, na.y); sctx.lineTo(nb.x, nb.y); sctx.stroke();
      sctx.strokeStyle = '#c4934d';
      sctx.lineWidth = 8;
      sctx.setLineDash([14, 5]);
      sctx.beginPath(); sctx.moveTo(na.x, na.y); sctx.lineTo(nb.x, nb.y); sctx.stroke();
    }
    sctx.setLineDash([]);
  }
  drawCurvedRoadNetwork(sctx, {
    edgeMeta: state.edgeMeta,
    edgeWaypoints: state.edgeWaypoints,
    edgeSeaFlags: state.edgeSeaFlags,
    junctions: state.junctions,
    nodeByCode: state.nodeByCode,
    staticOnly: true,
  });
  // Lớp công trình .webp bake RIÊNG (trong suốt): chỉ dán lại khi zoom = 1. Khi zoom > 1 vẽ trực tiếp ctx.drawImage ở tọa độ thế giới để giữ độ nét tối đa (không kéo giãn bitmap).
  if (!staticSceneCanvas._nodesLayer || staticSceneCanvas._nodesLayer.width !== bufW || staticSceneCanvas._nodesLayer.height !== bufH) {
    if (staticSceneCanvas._nodesLayer) {
      staticSceneCanvas._nodesLayer.width = 0;
      staticSceneCanvas._nodesLayer.height = 0;
    }
    const nl = document.createElement('canvas');
    nl.width = bufW;
    nl.height = bufH;
    staticSceneCanvas._nodesLayer = nl;
  }
  const nctx = staticSceneCanvas._nodesLayer.getContext('2d');
  if (nctx) {
    nctx.setTransform(1, 0, 0, 1, 0, 0);
    nctx.clearRect(0, 0, bufW, bufH);
    nctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
    nctx.imageSmoothingEnabled = true;
    nctx.imageSmoothingQuality = 'high';
  }
  for (let i = 0; i < state.nodes.length; i += 1) {
    const node = state.nodes[i];
    if (node.tier === 'DOANH_TRAI_TAM') continue;
    const f = node.ownerId && node.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID
      ? state.factionById[node.ownerId]
      : null;
    const relation = !node.ownerId
      ? 'NEUTRAL'
      : node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID
        ? 'BANDIT'
        : !viewerFid
          ? 'NEUTRAL'
          : node.ownerId === viewerFid
            ? 'SELF'
            : isAllyOwner(node.ownerId, viewerFid)
              ? 'ALLY'
              : 'ENEMY';
    if (nctx) drawStaticNodeArchitecture(nctx, node, f, { relation });
  }
  staticSceneKey = key;
}

function ensureZoomedStaticTile(z, tx, ty) {
  if (!state || z <= 1.04) return null;
  const zKey = `${staticSceneKey}|z:${z.toFixed(2)}|tx:${Math.round(tx / 4)}|ty:${Math.round(ty / 4)}`;
  if (zoomedStaticTile.canvas && zoomedStaticTile.key === zKey) {
    return zoomedStaticTile;
  }
  // Khi đang kéo pan / pinch liên tục, chờ dừng tay 90ms mới bake lại tile siêu nét để giữ mượt 60 FPS
  const isInteracting = panPointerId !== null || activePointers.size >= 2 || minimapDragging;
  const sinceMove = performance.now() - lastCameraMoveMs;
  if (isInteracting || (sinceMove < 90 && zoomedStaticTile.canvas && zoomedStaticTile.baseKey === staticSceneKey)) {
    return zoomedStaticTile.canvas && zoomedStaticTile.baseKey === staticSceneKey ? zoomedStaticTile : null;
  }

  if (!zoomedStaticTile.canvas || zoomedStaticTile.canvas.width !== bufW || zoomedStaticTile.canvas.height !== bufH) {
    releaseCanvas(zoomedStaticTile.canvas);
    const zc = document.createElement('canvas');
    zc.width = bufW;
    zc.height = bufH;
    zoomedStaticTile.canvas = zc;
  }
  const zctx = zoomedStaticTile.canvas.getContext('2d', { alpha: false });
  if (!zctx) return null;

  // Vẽ lại lớp nền bản đồ + địa hình vector + biên giới lãnh thổ + quan đạo ở đúng độ phân giải pixelScale * z
  zctx.setTransform(1, 0, 0, 1, 0, 0);
  zctx.fillStyle = '#18130d';
  zctx.fillRect(0, 0, bufW, bufH);
  zctx.imageSmoothingEnabled = true;
  zctx.imageSmoothingQuality = 'high';
  zctx.setTransform(pixelScale * z, 0, 0, pixelScale * z, tx, ty);

  if (state.isNavalMode) {
    drawNavalOceanAndIslands(zctx, state.navalIslands, W, H);
  } else {
    // Phủ nền địa hình ghép ô 512px theo tọa độ thế giới -> zoom 200%-400% sỏi đá, cỏ, gợn cát vẫn nét căng 1:1 (0ms mỗi frame & không tốn 64MB VRAM!)
    drawWorldSpaceCrispGround(zctx, state.biome?.code, W, H, state.terrainFeatures);
  }

  drawTacticalTerrainOverlay(zctx, state.terrainFeatures, state.weather, 0, W, H, state.nodes, state.factionById);
  drawLiveFactionTerritoryTint(zctx, state.nodes, state.factionById, W, H);
  if (state.customRoads.length) {
    for (let i = 0; i < state.customRoads.length; i += 1) {
      const cr = state.customRoads[i];
      const na = state.nodeByCode[cr.aCode];
      const nb = state.nodeByCode[cr.bCode];
      if (!na || !nb) continue;
      zctx.strokeStyle = 'rgba(42, 28, 12, 0.78)';
      zctx.lineWidth = 14;
      zctx.setLineDash([]);
      zctx.beginPath(); zctx.moveTo(na.x, na.y); zctx.lineTo(nb.x, nb.y); zctx.stroke();
      zctx.strokeStyle = '#c4934d';
      zctx.lineWidth = 8;
      zctx.setLineDash([14, 5]);
      zctx.beginPath(); zctx.moveTo(na.x, na.y); zctx.lineTo(nb.x, nb.y); zctx.stroke();
    }
    zctx.setLineDash([]);
  }
  drawCurvedRoadNetwork(zctx, {
    edgeMeta: state.edgeMeta,
    edgeWaypoints: state.edgeWaypoints,
    edgeSeaFlags: state.edgeSeaFlags,
    junctions: state.junctions,
    nodeByCode: state.nodeByCode,
    staticOnly: true,
  });

  zoomedStaticTile.key = zKey;
  zoomedStaticTile.baseKey = staticSceneKey;
  zoomedStaticTile.z = z;
  zoomedStaticTile.tx = tx;
  zoomedStaticTile.ty = ty;
  return zoomedStaticTile;
}

function jumpCameraFromMinimap(e) {
  const mc = minimapRef.value;
  if (!mc) return;
  const rect = mc.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  if (zoomLevel.value <= 1.05) {
    zoomLevel.value = 1.9;
  }
  camPanX = nx * W - W * 0.5;
  camPanY = ny * H - H * 0.5;
  clampCamera();
  renderDirty = true;
}

function onMinimapPointerDown(e) {
  minimapDragging = true;
  e.currentTarget?.setPointerCapture?.(e.pointerId);
  jumpCameraFromMinimap(e);
}

function onMinimapPointerMove(e) {
  if (!minimapDragging) return;
  jumpCameraFromMinimap(e);
}

function onMinimapPointerUp(e) {
  if (!minimapDragging) return;
  minimapDragging = false;
  e.currentTarget?.releasePointerCapture?.(e.pointerId);
  lastCameraMoveMs = performance.now() - 95; // bake nét ngay khi thả tay
}

function drawMinimap() {
  if (!showMinimap.value || !state) return;
  const mc = minimapRef.value;
  if (!mc) return;
  const nowMs = performance.now();
  if (nowMs - lastMinimapDrawMs < 115) return; // Khóa ~8–9 FPS cho minimap -> siêu nhẹ CPU
  lastMinimapDrawMs = nowMs;

  const mctx = mc.getContext('2d');
  if (!mctx) return;
  const mw = mc.width;
  const mh = mc.height;
  const sx = mw / W;
  const sy = mh / H;

  mctx.clearRect(0, 0, mw, mh);
  if (staticSceneCanvas) {
    mctx.drawImage(staticSceneCanvas, 0, 0, mw, mh);
  } else {
    mctx.fillStyle = '#1b1610';
    mctx.fillRect(0, 0, mw, mh);
  }
  // Làm tối rất nhẹ nền minimap để chấm thành, quân và cảnh báo chiến sự nổi bật ngay
  mctx.fillStyle = 'rgba(10, 8, 5, 0.28)';
  mctx.fillRect(0, 0, mw, mh);

  // Vẽ các thành trì theo màu chủ sở hữu + cảnh báo đỏ nhấp nháy tại nơi đang bị công thành
  const pulse = 0.5 + 0.5 * Math.sin((state.elapsed || 0) * 9);
  for (let i = 0; i < state.nodes.length; i += 1) {
    const n = state.nodes[i];
    const nx = n.x * sx;
    const ny = n.y * sy;
    const isBandit = n.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID;
    const fac = !isBandit && n.ownerId ? state.factionById[n.ownerId] : null;
    const col = isBandit ? '#d98c2b' : (fac?.color || '#9a8e7a');
    const isMajor = n.tier === 'DO_THANH' || n.tier === 'TRONG_TRAN';
    const dotR = isMajor ? 4.2 : 2.8;

    if (n.burnTimer > 0 || n.siegeShake > 0.05 || n.flash > 0.12) {
      mctx.strokeStyle = `rgba(255, 78, 42, ${0.55 + pulse * 0.45})`;
      mctx.lineWidth = 2;
      mctx.beginPath();
      mctx.arc(nx, ny, dotR + 4 + pulse * 5, 0, Math.PI * 2);
      mctx.stroke();
    }
    mctx.fillStyle = col;
    mctx.beginPath();
    mctx.arc(nx, ny, dotR, 0, Math.PI * 2);
    mctx.fill();
    if (isMajor) {
      mctx.strokeStyle = '#fff3c4';
      mctx.lineWidth = 1;
      mctx.stroke();
    }
  }

  // Vẽ các đạo quân đang hành quân trên bản đồ
  for (let i = 0; i < state.convoys.length; i += 1) {
    const c = state.convoys[i];
    mctx.fillStyle = c.isSupplyWagon ? '#fde047' : (c.color || '#ffffff');
    mctx.fillRect(c.x * sx - 1.5, c.y * sy - 1.5, 3, 3);
  }

  // Vòng sáng báo điểm giao tranh giữa đường (nổ pháo / đụng độ)
  for (let i = 0; i < state.explosions.length; i += 1) {
    const ex = state.explosions[i];
    mctx.strokeStyle = 'rgba(255, 196, 66, 0.9)';
    mctx.lineWidth = 1.6;
    mctx.beginPath();
    mctx.arc(ex.x * sx, ex.y * sy, 5 + pulse * 3, 0, Math.PI * 2);
    mctx.stroke();
  }

  // Khung camera hiện tại khi đang phóng to
  const z = Math.max(1, zoomLevel.value);
  const viewW = (W / z) * sx;
  const viewH = (H / z) * sy;
  const vx = (W * 0.5 + camPanX - W / (2 * z)) * sx;
  const vy = (H * 0.5 + camPanY - H / (2 * z)) * sy;
  mctx.strokeStyle = z > 1.02 ? '#ffe585' : 'rgba(255, 229, 133, 0.45)';
  mctx.lineWidth = z > 1.02 ? 1.8 : 1;
  mctx.strokeRect(vx, vy, viewW, viewH);
}

function render() {
  if (!state) return;
  if (!cachedCtx && canvasRef.value) {
    cachedCtx = canvasRef.value.getContext('2d', { alpha: false });
  }
  const ctx = cachedCtx;
  if (!ctx) return;
  ensureStaticSceneCache();
  const z = Math.max(1, zoomLevel.value);
  const tx = bufW / 2 - (W / 2 + camPanX) * pixelScale * z;
  const ty = bufH / 2 - (H / 2 + camPanY) * pixelScale * z;

  // 1. Dán LỚP NỀN TĨNH: zoom=1 dùng staticSceneCanvas (<0.3ms); zoom>1 dùng tile siêu nét ở đúng tỉ lệ pixelScale*z (KHÔNG bị bể/nhòe!)
  const baseLayer = staticSceneCanvas || bgCanvas;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (z <= 1.04) {
    if (baseLayer) ctx.drawImage(baseLayer, 0, 0, bufW, bufH);
  } else {
    ctx.fillStyle = '#0c0a07';
    ctx.fillRect(0, 0, bufW, bufH);
    const zTile = ensureZoomedStaticTile(z, tx, ty);
    if (zTile?.canvas) {
      if (Math.abs(zTile.z - z) < 0.005 && Math.abs(zTile.tx - tx) < 1 && Math.abs(zTile.ty - ty) < 1) {
        ctx.drawImage(zTile.canvas, 0, 0, bufW, bufH);
      } else {
        // Khi đang kéo/zoom mượt: chiếu lại tile nét gần nhất theo ma trận tương đối rồi tự bake nét lại sau 90ms
        const relScale = z / zTile.z;
        const relTx = tx - zTile.tx * relScale;
        const relTy = ty - zTile.ty * relScale;
        if (baseLayer) {
          ctx.setTransform(z, 0, 0, z, tx, ty);
          ctx.drawImage(baseLayer, 0, 0, bufW, bufH);
        }
        ctx.setTransform(relScale, 0, 0, relScale, relTx, relTy);
        ctx.drawImage(zTile.canvas, 0, 0, bufW, bufH);
      }
    } else if (baseLayer) {
      ctx.setTransform(z, 0, 0, z, tx, ty);
      ctx.drawImage(baseLayer, 0, 0, bufW, bufH);
    }
  }
  ctx.setTransform(pixelScale * z, 0, 0, pixelScale * z, tx, ty);

  // 1a. Vân sóng biển, dòng chảy sông & hiệu ứng Gió/Sóng Thủy Chiến động siêu nhẹ (<0.12ms/frame)
  if (avgFrameMs < 24) {
    if (state.isNavalMode) {
      drawNavalDynamicAtmosphere(ctx, computeNavalConditions(state.elapsed), state.navalIslands, state.elapsed || 0, W, H, isMobileDevice.value);
    } else {
      drawAnimatedWaterRipples(ctx, state.terrainFeatures, state.elapsed || 0, isMobileDevice.value);
    }
  }

  // 1b. Hố pháo & vết cháy xém tàn tích giao tranh trên mặt đất
  for (let i = 0; i < state.scorchMarks.length; i += 1) {
    const sm = state.scorchMarks[i];
    ctx.globalAlpha = Math.min(0.42, (sm.life / sm.maxLife) * 0.48);
    ctx.fillStyle = '#17110c';
    ctx.beginPath();
    ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 3. Dự án công binh đang xây đường (nếu có)
  for (let i = 0; i < state.roadProjects.length; i += 1) {
    const rp = state.roadProjects[i];
    const na = state.nodeByCode[rp.aCode];
    const nb = state.nodeByCode[rp.bCode];
    if (!na || !nb) continue;
    const pct = Math.min(1, rp.progress / rp.duration);
    ctx.strokeStyle = 'rgba(255, 224, 120, 0.45)';
    ctx.lineWidth = 6;
    ctx.setLineDash([10, 10]);
    ctx.beginPath(); ctx.moveTo(na.x, na.y); ctx.lineTo(nb.x, nb.y); ctx.stroke();
    ctx.setLineDash([]);

    const px = na.x + (nb.x - na.x) * pct;
    const py = na.y + (nb.y - na.y) * pct;
    ctx.strokeStyle = '#ffe57a';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(na.x, na.y); ctx.lineTo(px, py); ctx.stroke();
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff1a8';
    ctx.fillText(`🛤️ ${Math.round(pct * 100)}%`, px, py - 14);
  }

  activeRoadsSet.clear();
  for (let i = 0; i < state.convoys.length; i += 1) activeRoadsSet.add(state.convoys[i].edgeKey);
  blockedRoadsSet.clear();
  for (let i = 0; i < state.barricades.length; i += 1) blockedRoadsSet.add(state.barricades[i].edgeKey);

  // Tính đường hành quân dự kiến (cache theo cặp thành + ownerSig, KHÔNG chạy lại Dijkstra 60 lần/giây trong render!)
  const curPathSig = `${staticSceneKey}|${state.edgeMeta.length}`;
  if (previewPathCacheOwnerSig !== curPathSig) {
    previewPathCache.clear();
    previewPathCacheOwnerSig = curPathSig;
  }
  const getCachedPreviewPath = (fromC, toC, fidKey) => {
    const ck = `${fidKey}|${fromC}|${toC}`;
    if (previewPathCache.has(ck)) return previewPathCache.get(ck);
    const res = findAlliedRoadPath(fromC, toC, fidKey, state.nodeByCode, state.adjacency, isAllyOwner);
    if (previewPathCache.size > 64) previewPathCache.clear();
    previewPathCache.set(ck, res);
    return res;
  };
  const previewPathEdges = new Set();
  const previewRouteLabels = [];
  for (const fid of activeHumanFids.value) {
    const cur = state.cursors[fid];
    if (cur?.sourceCode && cur.focusCode && cur.sourceCode !== cur.focusCode) {
      const path = getCachedPreviewPath(cur.sourceCode, cur.focusCode, fid);
      if (path && path.length >= 2) {
        for (let k = 0; k < path.length - 1; k += 1) previewPathEdges.add(edgeKeyOf(path[k], path[k + 1]));
        const midSeg = getOrientedWaypoints(path[Math.floor((path.length - 1) / 2)], path[Math.floor((path.length - 1) / 2) + 1]);
        const mpPt = samplePolylineAt(midSeg, 0.5);
        const ratio = CONQUEST_CONSTANTS.SEND_RATIOS[cur.ratioIdx] || 0.5;
        const srcN = state.nodeByCode[cur.sourceCode];
        const sendCnt = srcN ? Math.min(Math.floor(srcN.troops) - 1, Math.max(1, Math.floor(srcN.troops * ratio))) : 0;
        previewRouteLabels.push({ x: mpPt.x, y: mpPt.y, text: `⚔️ ${Math.round(ratio * 100)}% (${sendCnt} ${t('cv.troops')})`, color: '#ffe67d' });
      }
    }
  }
  if (dragFromCode && dragPos && dragMoved && dragOwnerId) {
    const hoveredTarget = findNodeAt(dragPos.x, dragPos.y, false, 1280, zoomLevel.value);
    if (hoveredTarget && hoveredTarget.code !== dragFromCode) {
      const path = getCachedPreviewPath(dragFromCode, hoveredTarget.code, dragOwnerId);
      if (path && path.length >= 2) {
        for (let k = 0; k < path.length - 1; k += 1) previewPathEdges.add(edgeKeyOf(path[k], path[k + 1]));
      }
    }
  }

  // 3b. Chỉ vẽ overlay ĐỘNG cho các tuyến đang hành quân / bị chặn / đang ngắm xuất quân (1–6 tuyến thay vì 60+ tuyến!)
  drawDynamicRoadOverlays(ctx, {
    edgeMeta: state.edgeMeta,
    edgeWaypoints: state.edgeWaypoints,
    edgeSeaFlags: state.edgeSeaFlags,
    nodeByCode: state.nodeByCode,
    activeRoadsSet,
    blockedRoadsSet,
    highlightPathEdges: previewPathEdges,
    elapsed: state.elapsed,
  });

  // 3c. Vẽ các DẤU ✕ MAI PHỤC tương tác dọc theo mọi tuyến đường nối từ thành đang chọn (cả thành ta & thành địch!)
  const activeAmbushSpots = getActiveAmbushSpots();
  if (activeAmbushSpots.length) {
    drawAmbushPlacementTargets(ctx, activeAmbushSpots, state.elapsed);
  }

  // 4. Đường kéo thả trực quan + Nhãn % quân số đem theo RÕ RÀNG KHÔNG BỊ ĐÈ!
  if (dragFromCode && dragPos && dragMoved) {
    const src = state.nodeByCode[dragFromCode];
    if (src) {
      ctx.strokeStyle = '#ffe585';
      ctx.lineWidth = 7;
      ctx.setLineDash([18, 12]);
      ctx.beginPath(); ctx.moveTo(src.x, src.y); ctx.lineTo(dragPos.x, dragPos.y); ctx.stroke();
      ctx.setLineDash([]);
      const cur = state.cursors[dragOwnerId];
      const ratio = CONQUEST_CONSTANTS.SEND_RATIOS[cur?.ratioIdx ?? 1] || 0.5;
      const sendCnt = Math.min(Math.floor(src.troops) - 1, Math.max(1, Math.floor(src.troops * ratio)));
      previewRouteLabels.push({
        x: (src.x + dragPos.x) * 0.5,
        y: (src.y + dragPos.y) * 0.5 - 32,
        text: `⚔️ ${Math.round(ratio * 100)}% (${sendCnt} ${t('cv.troops')})`, 
        color: '#ffe67d',
      });
    }
  }

  // 5. Vòng sóng chấn động
  for (let i = 0; i < state.rings.length; i += 1) {
    const r = state.rings[i];
    ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 6. Rào Cự Mã, Pháo Mai Phục, Tháp Cung Thủ, Cọc Ngầm Thủy Chiến & Đạo Quân Mai Phục Ẩn Mình Ven Đường
  if ((towerPlaceMode.value || stakePlaceMode.value) && !isObserver.value) {
    const myFid = primaryMobileFid.value;
    if (myFid) {
      const pulse = 0.5 + 0.5 * Math.sin((state.elapsed || 0) * 6);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(245, 210, 107, ${0.32 + pulse * 0.24})`;
      ctx.lineWidth = 18;
      for (let i = 0; i < state.edgeMeta.length; i += 1) {
        const em = state.edgeMeta[i];
        const na = state.nodeByCode[em.a];
        const nb = state.nodeByCode[em.b];
        if (!na || !nb || (na.ownerId !== myFid && nb.ownerId !== myFid)) continue;
        // Cọc Ngầm chỉ đặt được trên mặt biển (edgeSeaFlags = true), KHÔNG đặt lên đường đất liền!
        if (stakePlaceMode.value && !state.edgeSeaFlags?.[em.key]) continue;
        const pts = state.edgeWaypoints?.[em.key];
        ctx.beginPath();
        if (pts && pts.length >= 2) {
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let k = 1; k < pts.length; k += 1) ctx.lineTo(pts[k].x, pts[k].y);
        } else {
          ctx.moveTo(na.x, na.y);
          ctx.lineTo(nb.x, nb.y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  for (let i = 0; i < state.barricades.length; i += 1) drawBarricade(ctx, state.barricades[i]);
  for (let i = 0; i < state.ambushCannons.length; i += 1) drawAmbushCannon(ctx, state.ambushCannons[i]);
  for (let i = 0; i < (state.archerTowers || []).length; i += 1) drawArcherTower(ctx, state.archerTowers[i]);
  if (state.isNavalMode && (state.navalStakes || []).length > 0) {
    const nCond = computeNavalConditions(state.elapsed);
    const vFid = isObserver.value ? null : primaryMobileFid.value;
    for (let i = 0; i < state.navalStakes.length; i += 1) {
      drawNavalStake(ctx, state.navalStakes[i], nCond.isHighTide, vFid);
    }
  }
  const viewerFid = isObserver.value ? null : primaryMobileFid.value;
  for (let i = 0; i < (state.ambushes || []).length; i += 1) {
    const am = state.ambushes[i];
    const canSeeAmbush = !viewerFid || am.ownerId === viewerFid || isAllyOwner(am.ownerId, viewerFid) || am.status === 'MOVING';
    if (!canSeeAmbush) continue;
    const hasEnemy = state.convoys.some((cv) => !isAllyOwner(cv.ownerId, am.ownerId) && Math.hypot(cv.x - am.x, cv.y - am.y) <= (am.strikeRange || 265));
    const ownerTag = isObserver.value ? (state.factionById[am.ownerId]?.regionName || am.ownerId) : '';
    drawAmbushSquad(ctx, am, state.elapsed, selectedAmbushId.value === am.id, hasEnemy, ownerTag);
  }

  // 7. Các Thành Trì 3D thực thụ + Sương Mù Chiến Tranh (cache trinh sát ~3Hz mobile / ~4.5Hz PC -> giảm tải O(N^2)!)
  const visInterval = isMobileDevice.value ? 0.32 : 0.22;
  const needVisRefresh = lastVisEvalAt < 0 || (state.elapsed - lastVisEvalAt) >= visInterval;
  if (needVisRefresh) lastVisEvalAt = state.elapsed;
  for (const k in stationedMapCache) delete stationedMapCache[k];
  for (let fi = 0; fi < state.factions.length; fi += 1) {
    const fac = state.factions[fi];
    const gens = fac.generals;
    if (!gens) continue;
    for (let gi = 0; gi < gens.length; gi += 1) {
      const g = gens[gi];
      if (g.stationedCode && g.status === 'SAN_SANG' && !g.marchingConvoyId) {
        const list = stationedMapCache[g.stationedCode] || (stationedMapCache[g.stationedCode] = []);
        list.push(g);
      }
    }
  }
  const EMPTY_ARR = [];
  const dayNightNow = computeBattleDayNight(state.elapsed || 0, state.weather?.code || 'QUANG_DANG');
  currentFrameDayNight = dayNightNow;
  if (lastRenderedClockStr !== dayNightNow.clockStr) {
    lastRenderedClockStr = dayNightNow.clockStr;
    if (clockDesktopEl.value) clockDesktopEl.value.textContent = dayNightNow.clockStr;
    if (clockMobileEl.value) clockMobileEl.value.textContent = dayNightNow.clockStr;
  }
  const isMoonlessDarkForViewer = Boolean(dayNightNow.isMoonless && viewerFid && !isObserver.value);

  // Kiểm tra 1 điểm (x, y) có đang được ánh đuốc của thành ta, quân ta đang hành quân, hoặc phục binh ta soi sáng trong Đêm Không Trăng hay không!
  const isLitInMoonless = (tx, ty) => {
    const citySq = 305 * 305;
    for (let ni = 0; ni < state.nodes.length; ni += 1) {
      const nd = state.nodes[ni];
      if (!nd || !isAllyOwner(nd.ownerId, viewerFid)) continue;
      const dx = nd.x - tx; const dy = nd.y - ty;
      if (dx * dx + dy * dy <= citySq) return true;
    }
    const armySq = 265 * 265;
    for (let ci = 0; ci < state.convoys.length; ci += 1) {
      const ac = state.convoys[ci];
      if (!ac || !isAllyOwner(ac.ownerId, viewerFid)) continue;
      const dx = ac.x - tx; const dy = ac.y - ty;
      if (dx * dx + dy * dy <= armySq) return true;
    }
    const ambSq = 235 * 235;
    const ambs = state.ambushes || [];
    for (let ai = 0; ai < ambs.length; ai += 1) {
      const am = ambs[ai];
      if (!am || !isAllyOwner(am.ownerId, viewerFid)) continue;
      const dx = am.x - tx; const dy = am.y - ty;
      if (dx * dx + dy * dy <= ambSq) return true;
    }
    return false;
  };

  // Công trình .webp: zoom = 1 dán 1 lệnh từ lớp bake (riêng Đêm Không Trăng vẽ trực tiếp để ẨN hoàn toàn thành địch ngoài tầm đuốc!)
  const nodesLayerBitmap = (z <= 1.001 && !isMoonlessDarkForViewer) ? staticSceneCanvas?._nodesLayer : null;
  const nodesBaked = Boolean(nodesLayerBitmap && nodesLayerBitmap.width === bufW);
  if (nodesBaked) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(nodesLayerBitmap, 0, 0, bufW, bufH);
    ctx.restore();
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  for (let i = 0; i < state.nodes.length; i += 1) {
    const node = state.nodes[i];
    // ĐÊM KHÔNG TRĂNG: ẩn hoàn toàn thành địch ngoài tầm ánh đuốc của thành/quân ta (quân đi tới đâu chiếu đèn mới thấy tới đó!)
    if (isMoonlessDarkForViewer && node.ownerId && !isAllyOwner(node.ownerId, viewerFid) && !isLitInMoonless(node.x, node.y)) {
      continue;
    }
    const f = node.ownerId && node.ownerId !== CONQUEST_CONSTANTS.BANDIT_FACTION_ID ? state.factionById[node.ownerId] : null;
    let vis = node._visCache;
    if (needVisRefresh || !vis) {
      vis = evaluateNodeVisibility({
        node,
        viewerFactionId: viewerFid,
        factionById: state.factionById,
        nodes: state.nodes,
        convoys: state.convoys,
        ambushes: state.ambushes || [],
        adjacency: state.adjacency,
        intelMemory: state.intelMemory,
        elapsed: state.elapsed,
        weather: state.weather,
      });
      node._visCache = vis;
      if (vis.justTriggered && !isObserver.value) {
        spawnFloat(node.x, node.y - 68, t('cb.fl.scoutBig', { c: node.short, n: Math.floor(node.troops) }), '#ffbe4f', true);
        playArenaSfx('drum', muted.value);
      }
    }
    const stationedGenerals = (f && stationedMapCache[node.code]) ? stationedMapCache[node.code] : EMPTY_ARR;
    const intelBadge = vis.reason === 'OVERWHELM_INTEL'
      ? t('cb.scoutS', { s: vis.remainingSec })
      : (vis.reason === 'SCOUT' && vis.remainingSec > 0 && vis.remainingSec <= 6 ? t('cb.reconS', { s: vis.remainingSec }) : '');
    const relation = !node.ownerId
      ? 'NEUTRAL'
      : node.ownerId === CONQUEST_CONSTANTS.BANDIT_FACTION_ID
        ? 'BANDIT'
        : !viewerFid
          ? 'NEUTRAL'
          : node.ownerId === viewerFid
            ? 'SELF'
            : isAllyOwner(node.ownerId, viewerFid)
              ? 'ALLY'
              : 'ENEMY';
    drawDynamicNodeOverlays(ctx, node, f, {
      elapsed: state.elapsed,
      hoveredCode,
      cursors: state.cursors,
      stationedGenerals,
      fogHidden: !vis.visible,
      intelBadge,
      relation,
      staticBaked: nodesBaked,
    });
  }

  // 7a. Vẽ nhãn tên từng khu vực "Tên Vùng (Chủ Kiểm Soát)" ở LỚP TRÊN CÙNG (trên núi, sông, thành trì -> rõ nét 100%!)
  if (!state.isNavalMode) {
    drawTerritoryRegionBanners(ctx, state.terrainFeatures, W, H, state.nodes, state.factionById);
  }

  // 7b. Highlight thành xuất phát & các thành đồng minh hợp lệ khi đang ở chế độ Chọn Thành Đích Vận Lương!
  if (supplyTargetMode.value) {
    const sm = supplyTargetMode.value;
    const srcNode = state.nodeByCode[sm.fromCode];
    const pulse = 0.5 + 0.5 * Math.sin((state.elapsed || 0) * 6.5);
    ctx.save();
    if (srcNode && srcNode.ownerId === sm.factionId) {
      const sr = (CITY_TIER_RULES[srcNode.tier]?.radius || 62) + 26;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 7;
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.arc(srcNode.x, srcNode.y, sr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const tList = sm.targetList || [];
    for (let ti = 0; ti < tList.length; ti += 1) {
      const tn = state.nodeByCode[tList[ti]];
      if (!tn || !tn.ownerId || !isAllyOwner(tn.ownerId, sm.factionId)) continue;
      const baseR = CITY_TIER_RULES[tn.tier]?.radius || 62;
      const ringR = baseR + 24 + pulse * 14;
      ctx.beginPath();
      ctx.arc(tn.x, tn.y, ringR + 10, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(74, 222, 128, ${0.14 + pulse * 0.14})`;
      ctx.fill();

      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(tn.x, tn.y, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(tn.x, tn.y, baseR + 14, 0, Math.PI * 2);
      ctx.stroke();

      // Huy hiệu 🌾 nổi trên đỉnh thành đích (dùng fillRect/strokeRect chuẩn 100% trình duyệt, KHÔNG dùng ctx.roundRect gây crash iOS Safari cũ!)
      const by = tn.y - baseR - 46;
      ctx.fillStyle = 'rgba(14, 24, 16, 0.92)';
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 3;
      ctx.fillRect(tn.x - 42, by - 22, 84, 40);
      ctx.strokeRect(tn.x - 42, by - 22, 84, 40);
      ctx.font = '800 24px "Segoe UI", Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('🐴🌾', tn.x, by - 1);
    }
    ctx.restore();
  }

  // 8. Vòng con trỏ P1 / P2 trượt mượt mà + Hộp hiển thị % QUÂN SỐ XUẤT QUÂN SIÊU TO RÕ, KHÔNG BỊ ĐÈ!
  const drawCursorRing = (cur, color, label) => {
    const rm = getRadialScaleMetrics();
    const cssPx = rm.worldPerCssPx;
    const elapsed = state.elapsed || 0;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.4);

    // 1. VÒNG CHỌN THÀNH NGUỒN (THÀNH ĐANG CHỈ HUY XUẤT QUÂN) — RÕ NÉT, NỔI BẬT Ở MỌI MỨC ZOOM!
    if (cur.sourceCode) {
      const src = state.nodeByCode[cur.sourceCode];
      if (src) {
        const baseR = (CITY_TIER_RULES[src.tier]?.radius || 62);
        const sr = Math.max(baseR + 28, baseR + cssPx * 10);

        ctx.save();
        // Ánh sáng dẫn đường nhẹ trên các tuyến quan đạo kề cận để nhìn phát biết ngay đi được tới đâu!
        const adj = state.adjacency?.get(src.code);
        if (adj) {
          ctx.lineCap = 'round';
          ctx.strokeStyle = `rgba(255, 224, 118, ${0.22 + pulse * 0.14})`;
          ctx.lineWidth = Math.max(10, cssPx * 3.4);
          for (const nbCode of adj) {
            const ek = edgeKeyOf(src.code, nbCode);
            const pts = state.edgeWaypoints?.[ek];
            if (pts && pts.length >= 2) {
              ctx.beginPath();
              ctx.moveTo(pts[0].x, pts[0].y);
              for (let k = 1; k < pts.length; k += 1) ctx.lineTo(pts[k].x, pts[k].y);
              ctx.stroke();
            } else {
              const nb = state.nodeByCode?.[nbCode];
              if (nb) {
                ctx.beginPath();
                ctx.moveTo(src.x, src.y);
                ctx.lineTo(nb.x, nb.y);
                ctx.stroke();
              }
            }
          }
        }

        // Hào quang hoàng kim lan tỏa mềm quanh thành đang chọn
        const glowR = sr + cssPx * 18;
        const glow = ctx.createRadialGradient(src.x, src.y, baseR * 0.4, src.x, src.y, glowR);
        glow.addColorStop(0, `rgba(255, 224, 118, ${0.14 + pulse * 0.08})`);
        glow.addColorStop(0.62, `rgba(255, 206, 84, ${0.26 + pulse * 0.14})`);
        glow.addColorStop(1, 'rgba(255, 206, 84, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(src.x, src.y, glowR, 0, Math.PI * 2);
        ctx.fill();

        // Viền mực tối tương phản cao + vòng vàng rực chuẩn pixel màn hình thật (không bao giờ bị mảnh/mờ!)
        ctx.strokeStyle = 'rgba(12, 9, 5, 0.88)';
        ctx.lineWidth = Math.max(12, cssPx * 6.0);
        ctx.beginPath();
        ctx.arc(src.x, src.y, sr, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ffe678';
        ctx.lineWidth = Math.max(7, cssPx * 3.4);
        ctx.beginPath();
        ctx.arc(src.x, src.y, sr, 0, Math.PI * 2);
        ctx.stroke();

        // Vòng nét đứt la bàn xoay chậm bên ngoài
        ctx.save();
        ctx.translate(src.x, src.y);
        ctx.rotate(elapsed * 0.55);
        ctx.strokeStyle = 'rgba(255, 245, 194, 0.9)';
        ctx.lineWidth = Math.max(4.5, cssPx * 2.1);
        ctx.setLineDash([Math.max(24, cssPx * 11), Math.max(18, cssPx * 9)]);
        ctx.beginPath();
        ctx.arc(0, 0, sr + cssPx * 6.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // 4 mũi nhọn chỉ huy (4 góc Đông-Tây-Nam-Bắc) nhịp nhẹ chĩa vào thành -> nhìn lướt qua nhận ra ngay!
        const brkDist = sr + cssPx * (12 + pulse * 4.5);
        const brkLen = cssPx * 11;
        const brkHalfW = cssPx * 7.5;
        ctx.fillStyle = '#ffe57a';
        ctx.strokeStyle = 'rgba(15, 10, 5, 0.94)';
        ctx.lineWidth = Math.max(3, cssPx * 1.8);
        for (let k = 0; k < 4; k += 1) {
          const ang = k * (Math.PI / 2);
          ctx.save();
          ctx.translate(src.x + Math.cos(ang) * brkDist, src.y + Math.sin(ang) * brkDist);
          ctx.rotate(ang + Math.PI); // Mũi nhọn hướng vào tâm thành
          ctx.beginPath();
          ctx.moveTo(brkLen * 0.5, 0);
          ctx.lineTo(-brkLen * 0.5, -brkHalfW);
          ctx.lineTo(-brkLen * 0.18, 0);
          ctx.lineTo(-brkLen * 0.5, brkHalfW);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Nhãn chỉ huy rõ nét bám chuẩn CSS pixel phía trên thành đang chọn (chừa khoảng tránh đè mũi tên Bắc)
        ctx.save();
        ctx.translate(src.x, Math.max(cssPx * 22, src.y - sr - cssPx * 36));
        ctx.scale(cssPx, cssPx);
        ctx.font = '800 12.5px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const pillText = `⚔️ ${label}`;
        const pw = Math.max(106, Math.ceil(ctx.measureText(pillText).width + 20));
        const ph = 24;
        ctx.fillStyle = 'rgba(14, 18, 30, 0.94)';
        ctx.strokeStyle = '#ffe275';
        ctx.lineWidth = 2;
        ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
        ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
        ctx.fillStyle = '#fff3bf';
        ctx.fillText(pillText, 0, 0.5);
        ctx.restore();

        ctx.restore();
      }
    }

    // 2. Vòng con trỏ phụ (focusCode) khi ngắm thành khác — thanh mảnh để không tranh spotlight với thành đang chọn!
    const n = state.nodeByCode[cur.focusCode];
    if (!n || n.code === cur.sourceCode) return;
    const rr = (CITY_TIER_RULES[n.tier]?.radius || 62) + Math.max(18, cssPx * 6);
    const cx = cur.rx ?? n.x;
    const cy = cur.ry ?? n.y;
    ctx.save();
    ctx.strokeStyle = 'rgba(10, 8, 5, 0.72)';
    ctx.lineWidth = Math.max(8, cssPx * 4.2);
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(4.5, cssPx * 2.2);
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();

    if (!cur.sourceCode) {
      ctx.translate(cx, Math.min(H - cssPx * 24, cy + rr + cssPx * 30));
      ctx.scale(cssPx, cssPx);
      ctx.font = '800 11.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const bw = Math.max(88, Math.ceil(ctx.measureText(label).width + 18));
      ctx.fillStyle = 'rgba(12, 16, 26, 0.88)';
      ctx.strokeStyle = 'rgba(230, 184, 92, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-bw / 2, -11, bw, 22);
      ctx.strokeRect(-bw / 2, -11, bw, 22);
      ctx.fillStyle = '#f7eedb';
      ctx.fillText(label, 0, 0.5);
    }
    ctx.restore();
  };
  for (const fid of activeHumanFids.value) {
    const cur = state.cursors[fid];
    if (!cur) continue;
    const fCol = state.factionById[fid]?.color || (fid === 'F1' ? '#ff7d6b' : '#6bc8ff');
    const tag = isOnline.value ? (state.factionById[fid]?.regionName || fid) : (fid === 'F1' ? 'P1' : 'P2');
    const pct = Math.round(CONQUEST_CONSTANTS.SEND_RATIOS[cur.ratioIdx] * 100);
    drawCursorRing(cur, fCol, t('cb.curSend', { tag, pct }));
  }
  // Vẽ nhãn % + số quân ngay giữa tuyến đang kéo/ngắm xuất quân!
  for (let i = 0; i < previewRouteLabels.length; i += 1) {
    const pl = previewRouteLabels[i];
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const bw = Math.max(210, Math.ceil(ctx.measureText(pl.text).width + 38));
    ctx.fillStyle = 'rgba(16, 12, 7, 0.95)';
    ctx.strokeStyle = pl.color;
    ctx.lineWidth = 4;
    ctx.fillRect(pl.x - bw / 2, pl.y - 24, bw, 48);
    ctx.strokeRect(pl.x - bw / 2, pl.y - 24, bw, 48);
    ctx.fillStyle = '#fff4c2';
    ctx.fillText(pl.text, pl.x, pl.y);
  }
  if (hoveredCode) {
    const hn = state.nodeByCode[hoveredCode];
    if (hn) {
      ctx.strokeStyle = 'rgba(255, 232, 150, 0.5)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(hn.x, hn.y, (CITY_TIER_RULES[hn.tier]?.radius || 30) + 9, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // 9. Đoàn quân hành quân (Lính có chân tay chạy thật + Tướng cưỡi ngựa / 6 animation riêng!)
  // FOG OF INTEL + ĐÊM KHÔNG TRĂNG: trong đêm không trăng siêu tối, quân địch ngoài tầm đuốc quân/thành ta bị ẩn hoàn toàn!
  const convoyTotal = state.convoys.length;
  for (let i = 0; i < convoyTotal; i += 1) {
    const c = state.convoys[i];
    if (isMoonlessDarkForViewer && !c.isBandit && !isAllyOwner(c.ownerId, viewerFid) && !isLitInMoonless(c.x, c.y)) {
      continue;
    }
    const boosted = !c.isBandit && (state.factionById[c.ownerId]?.speedBoostTimer || 0) > 0;
    if (needVisRefresh || c._intelShow === undefined) {
      if (isConvoyCountRevealed(c, viewerFid)) {
        c._intelShow = true;
        c._intelUntil = state.elapsed + 1.6; // giữ 1.6s chống nhấp nháy ở mép cự ly
      } else {
        c._intelShow = (c._intelUntil || 0) > state.elapsed;
      }
    }
    drawMarchingSoldiers(ctx, c, state.elapsed, boosted, convoyTotal, c._intelShow !== false);
  }

  // 10. Mũi tên lửa sắc lẹm & Đạn Đại Bác bốc cháy oanh tạc dọc đường!
  for (let i = 0; i < state.projectiles.length; i += 1) {
    const p = state.projectiles[i];
    if (p.t < 0 || p.t > 1) continue;
    const px = p.sx + (p.tx - p.sx) * p.t;
    const py = p.sy + (p.ty - p.sy) * p.t - Math.sin(p.t * Math.PI) * p.arc;
    const prevT = Math.max(0, p.t - (p.isCannon ? 0.22 : 0.16));
    const ox = p.sx + (p.tx - p.sx) * prevT;
    const oy = p.sy + (p.ty - p.sy) * prevT - Math.sin(prevT * Math.PI) * p.arc;
    const ang = Math.atan2(py - oy, px - ox);
    if (p.isCannon) {
      // Bóng đạn pháo trượt trên mặt đất giúp cảm nhận độ cao vòng cung đạn bay!
      const pyGround = p.sy + (p.ty - p.sy) * p.t;
      const heightRatio = Math.sin(p.t * Math.PI);
      ctx.fillStyle = `rgba(10, 8, 6, ${0.34 * (1 - heightRatio * 0.45)})`;
      ctx.beginPath();
      ctx.ellipse(px, pyGround + 10, 14 * (1 - heightRatio * 0.25), 6.5 * (1 - heightRatio * 0.25), 0, 0, Math.PI * 2);
      ctx.fill();

      // 3 cuộn khói đen mịn dọc theo quỹ đạo vòng cung (vẽ trực tiếp, 0 cấp phát hạt thừa -> mượt 60fps!)
      for (let k = 1; k <= 3; k += 1) {
        const st = Math.max(0, p.t - k * 0.065);
        const sxP = p.sx + (p.tx - p.sx) * st;
        const syP = p.sy + (p.ty - p.sy) * st - Math.sin(st * Math.PI) * p.arc;
        ctx.fillStyle = `rgba(42, 33, 26, ${0.42 - k * 0.1})`;
        ctx.beginPath();
        ctx.arc(sxP, syP, 8 + k * 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Đuôi khói đen + vệt lửa rực (phóng to rõ trên 5400×3040!)
      ctx.strokeStyle = 'rgba(30, 22, 16, 0.56)';
      ctx.lineWidth = 15;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 136, 40, 0.94)';
      ctx.lineWidth = 8.5;
      ctx.beginPath(); ctx.moveTo((ox + px) * 0.5, (oy + py) * 0.5); ctx.lineTo(px, py); ctx.stroke();
      ctx.lineCap = 'butt';
      // Hào quang lửa & đạn gang nung đỏ
      ctx.fillStyle = 'rgba(255, 118, 30, 0.48)';
      ctx.beginPath(); ctx.arc(px, py, 21, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e1612';
      ctx.strokeStyle = '#ffcf5c';
      ctx.lineWidth = 3.8;
      ctx.beginPath(); ctx.arc(px, py, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff2ad';
      ctx.beginPath(); ctx.arc(px - 3, py - 3, 4.5, 0, Math.PI * 2); ctx.fill();
    } else {
      // Mũi tên chiến trận xoay đúng hướng bay + đầu thép + đuôi lửa
      ctx.strokeStyle = p.fire ? '#ff7c24' : p.color;
      ctx.lineWidth = p.fire ? 5.2 : 3.8;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
      ctx.fillStyle = p.fire ? '#fff2a6' : '#f2f7ff';
      ctx.beginPath();
      ctx.moveTo(px + Math.cos(ang) * 11, py + Math.sin(ang) * 11);
      ctx.lineTo(px + Math.cos(ang + 2.4) * 7.5, py + Math.sin(ang + 2.4) * 7.5);
      ctx.lineTo(px + Math.cos(ang - 2.4) * 7.5, py + Math.sin(ang - 2.4) * 7.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 10b. Chớp lửa đầu nòng Đại Bác
  for (let i = 0; i < state.muzzleFlashes.length; i += 1) {
    const mf = state.muzzleFlashes[i];
    const ratio = mf.life / mf.maxLife;
    ctx.save();
    ctx.translate(mf.x, mf.y);
    ctx.rotate(mf.angle);
    ctx.globalAlpha = ratio;
    ctx.fillStyle = '#ff8024';
    ctx.beginPath();
    ctx.moveTo(0, -22 * ratio);
    ctx.lineTo(52 * ratio, 0);
    ctx.lineTo(0, 22 * ratio);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff9cc';
    ctx.beginPath();
    ctx.moveTo(0, -11 * ratio);
    ctx.lineTo(30 * ratio, 0);
    ctx.lineTo(0, 11 * ratio);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 10c. Cầu lửa nổ đa tầng (lõi trắng -> vàng -> cam đỏ -> viền khói)
  for (let i = 0; i < state.explosions.length; i += 1) {
    const ex = state.explosions[i];
    const ratio = Math.max(0, ex.life / ex.maxLife);
    const er = ex.r * 1.45;
    ctx.globalAlpha = ratio * 0.88;
    ctx.fillStyle = '#2b1b12';
    ctx.beginPath(); ctx.arc(ex.x, ex.y, er * 1.05, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ex.color;
    ctx.beginPath(); ctx.arc(ex.x, ex.y, er * 0.82, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffbe42';
    ctx.beginPath(); ctx.arc(ex.x, ex.y, er * 0.56, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath(); ctx.arc(ex.x, ex.y, er * 0.28, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 10d. Vệt chém đao kiếm giao tranh (Crescent Steel Slashes)
  for (let i = 0; i < state.slashes.length; i += 1) {
    const sl = state.slashes[i];
    const ratio = Math.max(0, sl.life / sl.maxLife);
    ctx.save();
    ctx.translate(sl.x, sl.y);
    ctx.rotate(sl.angle);
    ctx.globalAlpha = ratio;
    ctx.strokeStyle = sl.color;
    ctx.lineWidth = 7.5 * ratio + 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, sl.radius * 1.45, -0.95, 0.95);
    ctx.stroke();
    ctx.restore();
  }

  // 11. Hạt khói, tia lửa xé gió & mảnh vỡ xoay văng có trọng lực
  for (let i = 0; i < state.particles.length; i += 1) {
    const pt = state.particles[i];
    const a = Math.max(0, pt.life / pt.maxLife);
    const pSize = pt.size * 1.45;
    ctx.globalAlpha = pt.smoke ? a * 0.45 : a;
    ctx.fillStyle = pt.color;
    if (pt.smoke) {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pSize, 0, Math.PI * 2); ctx.fill();
    } else if (pt.spark) {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 0.06, pt.y - pt.vy * 0.06);
      ctx.stroke();
    } else if (pt.debris) {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot || 0);
      ctx.fillRect(-pSize * 0.65, -pSize * 0.35, pSize * 1.3, pSize * 0.7);
      ctx.restore();
    } else {
      ctx.fillRect(pt.x - pSize / 2, pt.y - pSize / 2, pSize, pSize);
    }
  }
  ctx.globalAlpha = 1;

  // 11b. Hiệu ứng Thời Tiết Động nhẹ nhàng (tự điều chỉnh theo tốc độ khung hình avgFrameMs để khóa 60fps mượt trên cả PC lẫn điện thoại!)
  if (!isMobileDevice.value && avgFrameMs < 22 && state.convoys.length <= 6) {
    drawAmbientLife(ctx, state.ambient, state.elapsed);
  }
  if (!isMobileDevice.value || avgFrameMs <= 26) {
    drawDynamicWeatherOverlay(ctx, W, H, state.weather, state.elapsed, isMobileDevice.value || avgFrameMs > 23);
  }

  // 11c. Chu kỳ Ngày / Đêm CHUYỂN SẮC LIỀN MẠCH 100% (exponential frame smoothing -> TUYỆT ĐỐI KHÔNG BAO GIỜ nhảy sáng/tối đột ngột!)
  const nowLightingMs = performance.now();
  const lDt = smoothLightingState.lastPerfMs > 0 ? Math.min(0.25, Math.max(0.004, (nowLightingMs - smoothLightingState.lastPerfMs) / 1000)) : 0.016;
  smoothLightingState.lastPerfMs = nowLightingMs;
  const lBlend = 1 - Math.exp(-lDt * 0.78);
  smoothLightingState.mr += (dayNightNow.mr - smoothLightingState.mr) * lBlend;
  smoothLightingState.mg += (dayNightNow.mg - smoothLightingState.mg) * lBlend;
  smoothLightingState.mb += (dayNightNow.mb - smoothLightingState.mb) * lBlend;
  smoothLightingState.torch += (dayNightNow.torchAlpha - smoothLightingState.torch) * lBlend;

  const smR = Math.round(smoothLightingState.mr);
  const smG = Math.round(smoothLightingState.mg);
  const smB = Math.round(smoothLightingState.mb);
  if (smR < 254 || smG < 254 || smB < 254) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgb(${smR}, ${smG}, ${smB})`;
    ctx.fillRect(0, 0, W, H);

    if (smoothLightingState.torch > 0.04) {
      ctx.globalCompositeOperation = 'screen';
      const tAlpha = smoothLightingState.torch;
      // 1) Ánh đuốc quanh thành trì êm dịu, không chói mắt
      for (let i = 0; i < state.nodes.length; i += 1) {
        const nd = state.nodes[i];
        if (!nd) continue;
        const isFriendlyNode = !viewerFid || isObserver.value || isAllyOwner(nd.ownerId, viewerFid);
        if (isMoonlessDarkForViewer && !isFriendlyNode) continue;
        const rGlow = isFriendlyNode ? 275 : 115;
        const g = ctx.createRadialGradient(nd.x, nd.y, 12, nd.x, nd.y, rGlow);
        g.addColorStop(0, `rgba(255, 200, 118, ${(tAlpha * (isFriendlyNode ? 0.21 : 0.08)).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 180, 80, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(nd.x, nd.y, rGlow, 0, Math.PI * 2);
        ctx.fill();
      }
      // 2) Ánh đuốc di động của các đạo quân ta đang hành quân
      for (let i = 0; i < state.convoys.length; i += 1) {
        const cv = state.convoys[i];
        if (!cv || cv.isBandit) continue;
        const isFriendlyArmy = !viewerFid || isObserver.value || isAllyOwner(cv.ownerId, viewerFid);
        if (!isFriendlyArmy) continue;
        const rArmy = isMoonlessDarkForViewer ? 245 : 140;
        const g = ctx.createRadialGradient(cv.x, cv.y, 8, cv.x, cv.y, rArmy);
        g.addColorStop(0, `rgba(255, 208, 128, ${(tAlpha * (isMoonlessDarkForViewer ? 0.26 : 0.14)).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 185, 85, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cv.x, cv.y, rArmy, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 12. Thông báo nổi trên bản đồ (chữ lớn rõ ràng trên 5400×3040!)
  for (let i = 0; i < state.floats.length; i += 1) {
    const fl = state.floats[i];
    ctx.globalAlpha = Math.min(1, fl.life / 0.5);
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#000000dd';
    ctx.strokeText(fl.text, fl.x, fl.y);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
  }
  ctx.globalAlpha = 1;
  drawRearGuardBadges(ctx);
  drawRadialMenuOverlay(ctx);
  drawMinimap();
}

let isUnmounted = false;
let unsubMpConnect = null;

function scheduleNextFrame() {
  if (isUnmounted) return;
  if (rafId) window.cancelAnimationFrame(rafId);
  rafId = window.requestAnimationFrame(loop);
}

function requestOnlineResync() {
  if (!isOnline.value || !props.onlineCtx?.roomId || matchEnded.value) return;
  mp.connect();
  mp.subscribeRoom(props.onlineCtx.roomId);
  mp.sendPacket('MP_SYNC_REQUEST', { roomId: props.onlineCtx.roomId });
}

function loop(ts) {
  rafId = null;
  if (isUnmounted || document.visibilityState !== 'visible') {
    return;
  }
  if (!lastFrame) lastFrame = ts;
  const rawMs = ts - lastFrame;
  // Giới hạn nhịp khung hình (~48fps trên Mobile, ~60fps trên PC) giúp giảm nhiệt & tránh quá tải GPU trên màn 120Hz/Retina!
  const minFrameMs = isMobileDevice.value ? 20.0 : 15.2;
  if (rawMs < minFrameMs) {
    scheduleNextFrame();
    return;
  }
  const dt = Math.min(0.05, Math.max(0.001, rawMs / 1000));
  lastFrame = ts;
  avgFrameMs = avgFrameMs * 0.9 + Math.min(60, rawMs) * 0.1;

  const offlinePaused = !isOnline.value && isModalBlocking();
  if (!offlinePaused) {
    try {
      updateSimulation(dt);
    } catch (err) {
      console.error('[BATTLE SIM]', err);
    }
    try {
      render();
      renderDirty = false;
    } catch (err) {
      console.error('[BATTLE RENDER]', err);
    }
  } else if (renderDirty) {
    try {
      render();
      renderDirty = false;
    } catch (err) {
      console.error('[BATTLE RENDER]', err);
    }
  }
  if (matchEnded.value && !endOverlay.value) {
    if (renderDirty) {
      render();
      renderDirty = false;
    }
    return;
  }
  scheduleNextFrame();
}

function clearHeldKeys() {
  heldKeys.clear();
}

function handleVisibilitySleep() {
  clearHeldKeys();
  if (document.visibilityState === 'visible') {
    lastFrame = performance.now();
    // Khôi phục bề mặt canvas nếu OS vừa thu hồi GPU khi ẩn tab/chuyển ứng dụng
    if (isMobileDevice.value || !cachedCtx) {
      recoverCanvasSurface();
    } else {
      renderDirty = true;
    }
    scheduleNextFrame();
    requestOnlineResync();
  } else {
    flushSnapshotBeforeUnload();
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }
}

function isEditableElement(el) {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

function onKeyDown(e) {
  if (showControls.value) return; // Đang gán nút trong modal cài đặt!
  // Khi đang gõ trong ô Chat Trong Trận (hoặc bất kỳ ô nhập liệu nào) -> KHÔNG cướp phím hay chặn bộ gõ tiếng Việt!
  if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
  if (boundKeySet.value.has(e.code)) {
    e.preventDefault();
    e.stopPropagation();
    if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
  }
  if (!state || isModalBlocking()) return;

  if (!imeTipShown && (e.isComposing || e.key === 'Process') && /^Key[A-Z]$/.test(e.code)) {
    imeTipShown = true;
    pushFeed(t('cb.f.imeTip'));
  }

  if (e.repeat) return;

  // Phím tắt phóng to / thu nhỏ / vừa khung bản đồ (+ / - / 0) nếu không trùng phím điều khiển
  if (!boundKeySet.value.has(e.code)) {
    if (e.code === 'Equal' || e.code === 'NumpadAdd') { e.preventDefault(); zoomBy(0.25); return; }
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') { e.preventDefault(); zoomBy(-0.25); return; }
    if (e.code === 'Digit0' || e.code === 'Numpad0') { e.preventDefault(); resetZoom(); return; }
  }

  const wasHeld = heldKeys.has(e.code);
  heldKeys.set(e.code, performance.now());

  for (const fid of activeHumanFids.value) {
    const profile = profileForFid(fid);
    if (!profile) continue;
    const actionId = resolveActionForInput(profile, e.code);
    if (!actionId) continue;

    if (actionId === 'up' || actionId === 'down' || actionId === 'left' || actionId === 'right') {
      if (!wasHeld) {
        // Di chuyển chính xác 1 bước theo đúng hướng phím vừa bấm + độ trễ giữ 260ms chống nhảy đúp!
        const dx = actionId === 'left' ? -1 : actionId === 'right' ? 1 : 0;
        const dy = actionId === 'up' ? -1 : actionId === 'down' ? 1 : 0;
        moveCursor(fid, dx, dy);
        state.cursors[fid].repeatTimer = 0.32; // Định vị chắc tay, tránh trượt lố 2 thành!
      }
      continue;
    }
    triggerControlAction(fid, actionId);
  }
}

function onKeyUp(e) {
  heldKeys.delete(e.code);
}

// === HỆ THỐNG CẢM ỨNG IPHONE/MOBILE + CHUỘT ĐA NĂNG (CHẠM CHỌN -> CHẠM XUẤT QUÂN, KÉO-THẢ, PINCH ZOOM, PAN) ===
function findMouseAimPlayer() {
  for (const fid of activeHumanFids.value) {
    if (profileForFid(fid)?.usesMouseAim) return fid;
  }
  return null;
}

function getCanvasDrawBox() {
  const rect = canvasRef.value.getBoundingClientRect();
  if (isCompactViewport.value) {
    // Mobile landscape dùng object-fit: fill tràn viền 100dvw x 100dvh -> không có 2 viền đen trái/phải và tọa độ chạm chuẩn 100%
    return { rect, drawW: rect.width, drawH: rect.height, offX: 0, offY: 0 };
  }
  const canvasRatio = W / H;
  const boxRatio = rect.width / Math.max(1, rect.height);
  let drawW = rect.width;
  let drawH = rect.height;
  let offX = 0;
  let offY = 0;
  if (boxRatio > canvasRatio) {
    drawW = rect.height * canvasRatio;
    offX = (rect.width - drawW) / 2;
  } else {
    drawH = rect.width / canvasRatio;
    offY = (rect.height - drawH) / 2;
  }
  return { rect, drawW, drawH, offX, offY };
}

function canvasCoordsFromClient(clientX, clientY) {
  const { rect, drawW, drawH, offX, offY } = getCanvasDrawBox();
  const z = Math.max(1, zoomLevel.value);
  const nx = (clientX - rect.left - offX) / Math.max(1, drawW); // 0..1 trên khung canvas hiển thị
  const ny = (clientY - rect.top - offY) / Math.max(1, drawH);
  return {
    x: W / 2 + camPanX + (nx - 0.5) * (W / z),
    y: H / 2 + camPanY + (ny - 0.5) * (H / z),
    drawW,
    z,
  };
}

function canvasCoords(e) {
  return canvasCoordsFromClient(e.clientX, e.clientY);
}

function worldToCanvasCss(wx, wy) {
  const { drawW, drawH, offX, offY } = getCanvasDrawBox();
  const z = Math.max(1, zoomLevel.value);
  const nx = 0.5 + (wx - (W / 2 + camPanX)) / (W / z);
  const ny = 0.5 + (wy - (H / 2 + camPanY)) / (H / z);
  const ox = canvasRef.value?.offsetLeft || 0;
  const oy = canvasRef.value?.offsetTop || 0;
  return { x: ox + offX + nx * drawW, y: oy + offY + ny * drawH };
}

function findOwnConvoyAt(x, y, isTouch = false, drawW = 1280, z = 1) {
  if (!state?.convoys?.length || isObserver.value) return null;
  const fids = activeHumanFids.value;
  if (!fids.length) return null;
  const limit = isTouch ? Math.max(84, (36 / Math.max(240, drawW)) * (W / Math.max(1, z))) : 68;
  let best = null;
  let bestDist = Infinity;
  for (let i = state.convoys.length - 1; i >= 0; i -= 1) {
    const cv = state.convoys[i];
    if (!cv || cv.isBandit || !fids.includes(cv.ownerId)) continue;
    const d = Math.hypot(cv.x - x, cv.y - y);
    if (d <= limit && d < bestDist) {
      bestDist = d;
      best = cv;
    }
  }
  return best;
}

function updateSelectedConvoyPopup() {
  if (!selectedConvoyId.value || !state) {
    selectedConvoyPopup.value = null;
    return;
  }
  const cv = state.convoys.find((c) => c.id === selectedConvoyId.value);
  if (!cv || cv.troops <= 0) {
    selectedConvoyId.value = null;
    selectedConvoyPopup.value = null;
    return;
  }
  const originCode = cv.originCode || cv.fromCode;
  const origin = state.nodeByCode[originCode];
  const originOwned = Boolean(origin && origin.ownerId === cv.ownerId);
  const ageSec = Math.max(0, Number(state.elapsed || 0) - Number(cv.spawnedAt ?? state.elapsed ?? 0));
  const freeLeft = Math.max(0, Math.ceil(5 - ageSec));
  const pos = worldToCanvasCss(cv.x, cv.y);
  selectedConvoyPopup.value = {
    id: cv.id,
    ownerId: cv.ownerId,
    troops: Math.round(cv.troops),
    originShort: origin?.short || originCode,
    originOwned,
    returning: Boolean(cv.returning),
    freeRecall: ageSec < 5,
    freeLeft,
    x: pos.x,
    y: Math.max(54, pos.y - 54),
  };
}

function recallConvoy(factionId, convoyId) {
  if (!state || !convoyId) return false;
  const idx = state.convoys.findIndex((c) => c.id === convoyId && c.ownerId === factionId);
  if (idx < 0) return false;
  const c = state.convoys[idx];
  if (c.returning) {
    showCmdToast(t('cb.t.retAlready'));
    return false;
  }
  const originCode = c.originCode || c.fromCode;
  const origin = state.nodeByCode[originCode];
  if (!origin || origin.ownerId !== factionId) {
    showCmdToast(t('cb.t.retLost'));
    updateSelectedConvoyPopup();
    return false;
  }

  if (isOnlineGuest.value && factionId === props.onlineCtx?.myFactionId) {
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'RECALL', factionId, convoyId });
    selectedConvoyId.value = null;
    selectedConvoyPopup.value = null;
    return true;
  }

  const faction = state.factionById[factionId];
  const ageSec = Math.max(0, Number(state.elapsed || 0) - Number(c.spawnedAt ?? state.elapsed ?? 0));

  if (ageSec < 5) {
    // Mới xuất quân < 5s -> quay về ngay, không phạt!
    if (!c.isSupplyWagon) {
      origin.units = mergeUnitMix(origin.units || createUnitMix(origin.troops), c.units || createUnitMix(c.troops));
      origin.troops = sumUnitMix(origin.units);
    }
    if (c.grain > 0) {
      origin.localGrain = Math.min(origin.localGrainMax || (origin.tier === 'KHO_LUONG' ? 2400 : 1400), Number(origin.localGrain || 0) + Math.round(c.grain));
    }
    if (faction && c.general) {
      stationGeneralAtNode(faction, c.general, origin.code, 0);
      refreshStationedIcons();
    }
    state.convoys.splice(idx, 1);
    spawnRing(origin.x, origin.y, '#7be8a5', 56);
    spawnFloat(origin.x, origin.y - 42, c.isSupplyWagon ? t('cb.fl.retWagon', { n: Math.round(c.grain), c: origin.short }) : t('cb.fl.retTroop', { n: Math.round(c.troops), c: origin.short }), '#9cf2b6');
    playArenaSfx('revive', muted.value);
  } else {
    // Đã đi >= 5s -> đảo ngược hướng đi về lại thành xuất phát theo đúng tốc độ hiện tại (vẫn tiêu lương & giao tranh bình thường)
    const prevFrom = c.fromCode;
    const prevTo = c.toCode;
    c.fromCode = prevTo;
    c.toCode = prevFrom;
    c.finalToCode = originCode;
    c.returning = true;
    c.isReinforce = true;

    const revPath = prevFrom === originCode
      ? [prevTo, originCode]
      : (findAlliedRoadPath(prevFrom, originCode, factionId, state.nodeByCode, state.adjacency, isAllyOwner) || [prevFrom, originCode]);
    c.routeCodes = revPath[0] === prevTo ? revPath : [prevTo, ...revPath];
    c.routeIdx = 0;

    const revWps = getOrientedWaypoints(c.fromCode, c.toCode);
    c.waypoints = revWps;
    // Tìm waypoint kế tiếp gần nhất hướng về prevFrom
    let nextIdx = 1;
    let bestD = Infinity;
    for (let wi = 0; wi < revWps.length; wi += 1) {
      const d = Math.hypot(revWps[wi].x - c.x, revWps[wi].y - c.y);
      if (d < bestD) { bestD = d; nextIdx = Math.min(revWps.length - 1, wi + 1); }
    }
    c.wpIdx = nextIdx;
    const nwp = revWps[c.wpIdx] || { x: origin.x, y: origin.y };
    c.tx = nwp.x;
    c.ty = nwp.y;
    c.edgeKey = edgeKeyOf(c.fromCode, c.toCode);
    spawnFloat(c.x, c.y - 36, t('cb.fl.retTurn', { c: origin.short }), '#ffe082');
    playArenaSfx('march', muted.value);
  }

  selectedConvoyId.value = null;
  selectedConvoyPopup.value = null;
  syncHud();
  return true;
}

function findNodeAt(x, y, isTouch = false, drawW = 1280, z = 1) {
  if (!state) return null;
  // Trên iPhone/điện thoại đảm bảo vùng chạm tối thiểu 38px CSS thực tế (không bao giờ bấm trượt!)
  const touchWorldPad = isTouch ? Math.max(62, (38 / Math.max(240, drawW)) * (W / Math.max(1, z))) : 28;
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < state.nodes.length; i += 1) {
    const n = state.nodes[i];
    const limit = (CITY_TIER_RULES[n.tier]?.radius || 32) + touchWorldPad;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d <= limit && d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

function findAmbushAt(x, y, fid, isTouch = false, drawW = 1280, z = 1) {
  if (!state?.ambushes?.length || !fid) return null;
  const pad = isTouch ? Math.max(58, (36 / Math.max(240, drawW)) * (W / Math.max(1, z))) : 38;
  for (let i = 0; i < state.ambushes.length; i += 1) {
    const am = state.ambushes[i];
    if (am.ownerId !== fid) continue;
    if (Math.hypot(am.x - x, am.y - y) <= pad) return am;
  }
  return null;
}

function sendAmbushCommand(cmd, extra = {}) {
  unlockWarAudio();
  const fid = primaryMobileFid.value;
  if (!fid || isSpectator.value) return;
  if (isOnlineGuest.value && fid === props.onlineCtx?.myFactionId) {
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd, factionId: fid, ...extra });
    playArenaSfx(cmd === 'ambushStrike' ? 'clash' : 'march', muted.value);
    if (cmd !== 'deployAmbushPoint') selectedAmbushId.value = null;
    return;
  }
  if (cmd === 'deployAmbushPoint') deployAmbushSquad(fid, extra);
  else if (cmd === 'ambushStrike') triggerAmbushStrike(fid, extra.ambushId);
  else if (cmd === 'ambushMarch') triggerAmbushMarchTo(fid, extra.ambushId, extra.targetCode);
}

function toggleAmbushMode() {
  unlockWarAudio();
  if (isSpectator.value) return;
  const fid = primaryMobileFid.value;
  if (!fid) return;
  ambushPlaceMode.value = !ambushPlaceMode.value;
  if (ambushPlaceMode.value) {
    supplyTargetMode.value = null;
    towerPlaceMode.value = false;
    showCmdToast(t('cb.t.ambHint'));
  }
}

function sendTowerBuildCommand(extra = {}) {
  const fid = primaryMobileFid.value;
  if (!fid || !state) return;
  if (isOnlineGuest.value && fid === props.onlineCtx?.myFactionId) {
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'buildTowerPoint', factionId: fid, ...extra });
    playArenaSfx('build', muted.value);
    return;
  }
  buildArcherTower(fid, extra);
}

function toggleTowerMode() {
  unlockWarAudio();
  if (isSpectator.value) return;
  const fid = primaryMobileFid.value;
  if (!fid) return;
  towerPlaceMode.value = !towerPlaceMode.value;
  if (towerPlaceMode.value) {
    supplyTargetMode.value = null;
    ambushPlaceMode.value = false;
    stakePlaceMode.value = false;
    showCmdToast('🏹 Chạm bất kỳ vị trí nào dọc đoạn đường có thành của mình để dựng Tháp Cung Thủ!');
  }
}

function triggerFireShipBtn() {
  unlockWarAudio();
  if (isSpectator.value || !state?.isNavalMode) return;
  const fid = primaryMobileFid.value;
  if (!fid) return;
  if (isOnlineGuest.value && fid === props.onlineCtx?.myFactionId) {
    const cur = state.cursors[fid];
    mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'launchFireShip', factionId: fid, focusCode: cur?.focusCode, sourceCode: cur?.sourceCode });
    playArenaSfx('cannon', muted.value);
    return;
  }
  launchFireShip(fid);
}

function toggleStakeMode() {
  unlockWarAudio();
  if (isSpectator.value || !state?.isNavalMode) return;
  const fid = primaryMobileFid.value;
  if (!fid) return;
  stakePlaceMode.value = !stakePlaceMode.value;
  if (stakePlaceMode.value) {
    supplyTargetMode.value = null;
    ambushPlaceMode.value = false;
    towerPlaceMode.value = false;
    showCmdToast('🪵 Chạm bất kỳ vị trí nào dọc luồng thủy đạo nối đảo ta để đóng Cọc Ngầm Mai Phục!');
  }
}
// ── MENU VÒNG TRÒN ĐÈ & VUỐT (HOLD & DRAG RADIAL MENU) — 0 DOM, 60 FPS ──
const RADIAL_HOLD_MS = 260;
let radialHoldTimer = null;
let radialHoldPending = null; // { nodeCode, ownerId, pointerId, startTs, clientX, clientY, x, y, owned }
let radialMenu = null; // { nodeCode, ownerId, x, y, pointerId, activeIdx, openedAt, items: [] }

function clearRadialHold() {
  if (radialHoldTimer) {
    window.clearTimeout(radialHoldTimer);
    radialHoldTimer = null;
  }
  radialHoldPending = null;
}

function closeRadialMenu() {
  clearRadialHold();
  radialMenu = null;
}

function buildRadialItemsForNode(node) {
  const upgCost = getInBattleCityUpgradeCost(node);
  const curGrain = Math.floor(Number(node.localGrain || 0));
  const canUpg = upgCost !== null && curGrain >= upgCost;
  const rMode = node.recruitMode || 'auto';
  const rPaused = Boolean(node.recruitPaused);
  const rLabel = rMode === 'auto'
    ? (rPaused ? t('cb.rad.recAutoOff') : t('cb.rad.recAutoOn'))
    : (rMode === 'off' ? t('cb.rad.recOff') : t('cb.rad.recOn'));
  const curTroops = Math.floor(Number(node.troops || 0));
  const minKeep = rPaused ? getRearGuardMinGarrison(node) : POPULATION_RULES.DEMOBILIZE_KEEP_MIN;
  const demobCut = curTroops > minKeep ? Math.max(1, Math.floor((curTroops - minKeep) * POPULATION_RULES.DEMOBILIZE_RATIO)) : 0;
  return [
    { id: 'supply', icon: '🌾', label: t('cb.rad.supply'), sub: `${curGrain}`, accent: '#f0c45c', enabled: curGrain >= SUPPLY_WAGON_RULES.MIN_GRAIN },
    { id: 'requestSupply', icon: '📢', label: t('cb.rad.reqSupply'), sub: t('cb.rad.reqSub'), accent: '#38bdf8', enabled: true },
    { id: 'upgrade', icon: '⬆️', label: upgCost !== null ? t('cb.rad.upgrade') : t('cb.rad.maxLv'), sub: upgCost !== null ? `${upgCost}🌾` : `Lv.${node.cityLevel || 1}`, accent: '#52c49b', enabled: canUpg },
    { id: 'recruit', icon: rPaused ? '⏸️' : '⚔️', label: rLabel, sub: node.isDeepRear ? `${t('cb.rad.deepRear')} ≥${getRearGuardMinGarrison(node)}⚔` : (node.frontlineDist >= 1 ? t('cb.rad.reserve') : t('cb.rad.front')), accent: rPaused ? '#f59e0b' : '#60a5fa', enabled: true },
    { id: 'demobilize', icon: '👥', label: t('cb.rad.demob'), sub: demobCut > 0 ? `-${demobCut}⚔` : `<=${minKeep}`, accent: '#86efac', enabled: demobCut > 0 },
    { id: 'inspect', icon: '📜', label: t('cb.rad.inspect'), sub: `${Math.round((node.population || 0) / 100) / 10}k👥`, accent: '#d8b4fe', enabled: true },
  ];
}

function getRadialScaleMetrics() {
  const z = Math.max(1, zoomLevel.value);
  const { drawW } = canvasRef.value ? getCanvasDrawBox() : { drawW: 1200 };
  const worldPerCssPx = W / Math.max(1, drawW * z);
  const compact = Boolean(isCompactViewport.value || isMobileDevice.value || drawW < 820);
  return {
    z,
    worldPerCssPx,
    compact,
    innerR: compact ? 38 : 46,
    outerR: compact ? 124 : 150,
    cancelR: compact ? 34 : 42,
  };
}

function openRadialMenuForPending() {
  const p = radialHoldPending;
  radialHoldTimer = null;
  radialHoldPending = null;
  if (!p || !state || isModalBlocking()) return;
  const node = state.nodeByCode?.[p.nodeCode];
  if (!node) return;
  if (!p.owned) {
    // Đè giữ vào thành địch / trung lập -> mở thẳng thẻ soi thành (không cần bấm 3 lần!)
    inspectedCannonId.value = null;
    inspectedCityCode.value = node.code;
    resetDragState();
    playArenaSfx('click', muted.value);
    syncHud();
    return;
  }
  const m = getRadialScaleMetrics();
  const viewW = W / m.z;
  const viewH = H / m.z;
  const viewCenterX = W * 0.5 + camPanX;
  const viewCenterY = H * 0.5 + camPanY;
  const padX = Math.min(viewW * 0.44, (m.outerR + 10) * m.worldPerCssPx);
  const padY = Math.min(viewH * 0.44, (m.outerR + 10) * m.worldPerCssPx);
  const minX = viewCenterX - viewW * 0.5 + padX;
  const maxX = viewCenterX + viewW * 0.5 - padX;
  const minY = viewCenterY - viewH * 0.5 + padY;
  const maxY = viewCenterY + viewH * 0.5 - padY;
  // Mặc định tỏa tròn ngay đúng tâm thành trì đang ấn giữ; chỉ dịch tối thiểu nếu thành sát mép màn hình
  const drawX = Math.max(minX, Math.min(maxX, node.x));
  const drawY = Math.max(minY, Math.min(maxY, node.y));
  radialMenu = {
    nodeCode: node.code,
    nodeShort: node.short || node.name,
    ownerId: p.ownerId,
    x: drawX,
    y: drawY,
    originX: node.x,
    originY: node.y,
    pointerId: p.pointerId,
    activeIdx: -1,
    openedAt: performance.now(),
    items: buildRadialItemsForNode(node),
  };
  // Hủy kéo xuất quân để chuyển mượt sang chế độ vuốt chọn vòng tròn lệnh
  dragOwnerId = null;
  dragFromCode = null;
  dragPos = null;
  dragMoved = false;
  dragPointerId = null;
  playArenaSfx('click', muted.value);
  renderDirty = true;
}

function updateRadialHoverFromWorld(wx, wy) {
  if (!radialMenu) return;
  const m = getRadialScaleMetrics();
  const dxCss = (wx - radialMenu.x) / Math.max(0.001, m.worldPerCssPx);
  const dyCss = (wy - radialMenu.y) / Math.max(0.001, m.worldPerCssPx);
  const distCss = Math.hypot(dxCss, dyCss);
  if (distCss < m.cancelR) {
    radialMenu.activeIdx = -1;
    return;
  }
  const n = radialMenu.items.length;
  const step = (Math.PI * 2) / n;
  // Góc 0 ở đỉnh trên (-PI/2)
  let ang = Math.atan2(dyCss, dxCss) + Math.PI / 2 + step / 2;
  while (ang < 0) ang += Math.PI * 2;
  while (ang >= Math.PI * 2) ang -= Math.PI * 2;
  radialMenu.activeIdx = Math.floor(ang / step) % n;
}

function executeRadialAction(actionId, nodeCode, fid) {
  if (!state || !nodeCode) return;
  if (actionId === 'supply') {
    startSupplyTargetMode(nodeCode);
  } else if (actionId === 'requestSupply') {
    openRequestSupplyModal(nodeCode);
  } else if (actionId === 'upgrade') {
    upgradeCityInBattle(nodeCode, fid);
  } else if (actionId === 'recruit') {
    cycleNodeRecruitMode(nodeCode, fid);
  } else if (actionId === 'demobilize') {
    demobilizeNodeTroops(nodeCode, fid);
  } else if (actionId === 'inspect') {
    inspectedCannonId.value = null;
    inspectedCityCode.value = nodeCode;
    syncHud();
  }
}

function drawRearGuardBadges(ctx) {
  if (!state || isObserver.value) return;
  const myFid = primaryMobileFid.value;
  if (!myFid) return;
  const invZ = 1 / Math.max(1, zoomLevel.value * 0.72);
  ctx.save();
  for (let i = 0; i < state.nodes.length; i += 1) {
    const n = state.nodes[i];
    if (n.ownerId !== myFid || !n.recruitPaused) continue;
    const r = (CITY_TIER_RULES[n.tier]?.radius || 62);
    const bx = n.x + r * 0.78;
    const by = n.y - r * 0.68;
    const br = 24 * Math.min(1.15, Math.max(0.55, invZ));
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18, 25, 39, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2.6 * Math.min(1.1, invZ);
    ctx.strokeStyle = n.recruitMode === 'off' ? '#f59e0b' : '#4ad6a1';
    ctx.stroke();
    ctx.font = `700 ${Math.round(br * 1.05)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef3c7';
    ctx.fillText('🌾', bx, by + 1);
  }
  ctx.restore();
}

function drawRadialMenuOverlay(ctx) {
  const now = performance.now();
  const m = getRadialScaleMetrics();
  const s = m.worldPerCssPx; // 1 đơn vị vẽ = đúng 1 CSS px thật trên màn hình ở mọi độ phân giải & mức zoom!

  // Vòng nạp nhẹ khi đang đè giữ trên thành (sau 65ms để click thường không bị chớp)
  if (radialHoldPending && !radialMenu) {
    const elapsed = now - radialHoldPending.startTs;
    if (elapsed > 65) {
      const prog = Math.min(1, (elapsed - 65) / Math.max(1, RADIAL_HOLD_MS - 65));
      ctx.save();
      ctx.translate(radialHoldPending.x, radialHoldPending.y);
      ctx.scale(s, s);
      ctx.beginPath();
      ctx.arc(0, 0, m.compact ? 32 : 38, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, m.compact ? 32 : 38, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
      ctx.strokeStyle = '#f0c45c';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  if (!radialMenu) return;
  const openProg = Math.min(1, (now - radialMenu.openedAt) / 120);
  const ease = 1 - Math.pow(1 - openProg, 3);
  const items = radialMenu.items;
  const n = items.length;
  const step = (Math.PI * 2) / n;
  const innerR = m.innerR * ease;
  const outerR = m.outerR * ease;

  ctx.save();
  ctx.translate(radialMenu.x, radialMenu.y);
  ctx.scale(s, s);

  // Vòng đổ bóng nhẹ (không dùng shadowBlur phần mềm để giữ 60 FPS tuyệt đối!)
  ctx.beginPath();
  ctx.arc(0, 0, outerR + 14, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, outerR + 8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(9, 13, 22, 0.86)';
  ctx.fill();

  // Viền kim đồng bao ngoài
  ctx.beginPath();
  ctx.arc(0, 0, outerR + 8, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(230, 184, 92, 0.42)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const iconBase = m.compact ? 21 : 25;
  const iconAct = m.compact ? 25 : 29;
  const lblBase = m.compact ? 11.5 : 13.5;
  const lblAct = m.compact ? 13 : 15;
  const subSize = m.compact ? 10 : 11.5;

  for (let i = 0; i < n; i += 1) {
    const it = items[i];
    const isActive = radialMenu.activeIdx === i;
    const a0 = -Math.PI / 2 - step / 2 + i * step + 0.035;
    const a1 = -Math.PI / 2 - step / 2 + (i + 1) * step - 0.035;
    const midA = (a0 + a1) * 0.5;
    const rOut = isActive ? outerR + 12 : outerR;

    ctx.beginPath();
    ctx.arc(0, 0, rOut, a0, a1);
    ctx.arc(0, 0, innerR, a1, a0, true);
    ctx.closePath();

    if (isActive) {
      ctx.fillStyle = it.enabled ? 'rgba(34, 52, 82, 0.98)' : 'rgba(46, 32, 38, 0.94)';
      ctx.strokeStyle = it.enabled ? it.accent : '#94a3b8';
      ctx.lineWidth = 2.8;
    } else {
      ctx.fillStyle = it.enabled ? 'rgba(18, 26, 42, 0.94)' : 'rgba(16, 19, 28, 0.82)';
      ctx.strokeStyle = 'rgba(230, 184, 92, 0.34)';
      ctx.lineWidth = 1.4;
    }
    ctx.fill();
    ctx.stroke();

    const midR = (innerR + rOut) * 0.52;
    const tx = Math.cos(midA) * midR;
    const ty = Math.sin(midA) * midR;
    ctx.globalAlpha = it.enabled ? 1 : 0.48;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `700 ${isActive ? iconAct : iconBase}px system-ui, "Segoe UI Emoji", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(it.icon, tx, ty - (m.compact ? 15 : 18));

    ctx.font = `800 ${isActive ? lblAct : lblBase}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = isActive ? it.accent : '#fbf3e0';
    ctx.fillText(it.label, tx, ty + (m.compact ? 4 : 5));

    if (it.sub) {
      ctx.font = `700 ${subSize}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = isActive ? '#f8fafc' : '#cbd5e1';
      ctx.fillText(it.sub, tx, ty + (m.compact ? 18 : 21));
    }
    ctx.globalAlpha = 1;
  }

  // Tâm vòng tròn (Thả ở tâm = Hủy)
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(8, innerR - 3), 0, Math.PI * 2);
  ctx.fillStyle = radialMenu.activeIdx === -1 ? 'rgba(28, 39, 58, 0.96)' : 'rgba(12, 17, 29, 0.95)';
  ctx.fill();
  ctx.strokeStyle = radialMenu.activeIdx === -1 ? '#f0c45c' : 'rgba(230, 184, 92, 0.52)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${m.compact ? 11 : 12.5}px system-ui, sans-serif`;
  ctx.fillStyle = radialMenu.activeIdx === -1 ? '#fde68a' : '#94a3b8';
  ctx.fillText(radialMenu.activeIdx === -1 ? t('cb.rad.cancel') : '✓', 0, 1);

  ctx.restore();
}

function resetDragState() {
  clearRadialHold();
  radialMenu = null;
  dragOwnerId = null;
  dragFromCode = null;
  dragPos = null;
  dragMoved = false;
  dragWasAlreadySelected = false;
  dragPointerId = null;
}

function closeInspectedNode() {
  inspectedCityCode.value = null;
  inspectedCannonId.value = null;
  hoveredCode = null;
  syncHud();
}

function onPointerMove(e) {
  if (!state || isModalBlocking()) return;
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  // Chụm 2 ngón (Pinch-to-Zoom) trên iPhone / Android — giữ đúng tâm giữa 2 ngón tay!
  if (activePointers.size === 2) {
    e.preventDefault();
    const pts = [...activePointers.values()];
    const curDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (pinchStartDist > 10) {
      const targetZ = Math.max(1, Math.min(4.0, pinchStartZoom * (curDist / pinchStartDist)));
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      zoomBy(targetZ - zoomLevel.value, midX, midY);
    }
    return;
  }

  // Pan bản đồ 1 ngón trên vùng trống khi đang phóng to
  if (panPointerId === e.pointerId && zoomLevel.value > 1.01) {
    e.preventDefault();
    const dxCss = e.clientX - panStartClientX;
    const dyCss = e.clientY - panStartClientY;
    if (Math.hypot(dxCss, dyCss) > 8) panMoved = true;
    const { drawW, drawH } = getCanvasDrawBox();
    const z = Math.max(1, zoomLevel.value);
    camPanX = panOriginX - (dxCss / Math.max(1, drawW)) * (W / z);
    camPanY = panOriginY - (dyCss / Math.max(1, drawH)) * (H / z);
    clampCamera();
    return;
  }

  if (isSpectator.value) return;
  const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
  const pt = canvasCoords(e);

  // Đang mở Menu Vòng Tròn Đè & Vuốt -> cập nhật ô đang trỏ và khóa thao tác kéo bản đồ/xuất quân
  if (radialMenu && e.pointerId === radialMenu.pointerId) {
    e.preventDefault();
    updateRadialHoverFromWorld(pt.x, pt.y);
    renderDirty = true;
    return;
  }
  if (radialHoldPending && e.pointerId === radialHoldPending.pointerId) {
    if (Math.hypot(e.clientX - radialHoldPending.clientX, e.clientY - radialHoldPending.clientY) > 14) {
      clearRadialHold();
    }
  }

  const hit = findNodeAt(pt.x, pt.y, isTouch, pt.drawW, pt.z);
  if (!isTouch) hoveredCode = hit?.code || null;

  const aimFid = findMouseAimPlayer();
  if (aimFid && hit && !isTouch) {
    state.cursors[aimFid].focusCode = hit.code;
  }
  if (dragFromCode && (dragPointerId === null || dragPointerId === e.pointerId)) {
    dragPos = hit ? { x: hit.x, y: hit.y } : pt;
    // Phân biệt chạm vs kéo bằng PIXEL MÀN HÌNH (>= 18px) để ngón tay rung nhẹ trên iPhone KHÔNG làm mất chọn thành!
    if (Math.hypot(e.clientX - dragStartClientX, e.clientY - dragStartClientY) >= 18) {
      dragMoved = true;
    }
  }
}

function onPointerDown(e) {
  unlockWarAudio();
  if (!state || isModalBlocking()) return;
  const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
  if (isTouch || e.button >= 1) e.preventDefault();
  try { canvasRef.value?.setPointerCapture?.(e.pointerId); } catch {}

  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  // Bắt đầu chụm 2 ngón (Pinch-to-Zoom)
  if (activePointers.size === 2) {
    resetDragState();
    panPointerId = null;
    const pts = [...activePointers.values()];
    pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    pinchStartZoom = zoomLevel.value;
    return;
  }

  // Chuột giữa kéo pan bản đồ mọi lúc khi đang phóng to!
  if (!isTouch && e.button === 1 && zoomLevel.value > 1.01) {
    panPointerId = e.pointerId;
    panStartClientX = e.clientX;
    panStartClientY = e.clientY;
    panOriginX = camPanX;
    panOriginY = camPanY;
    panMoved = false;
    return;
  }

  const pt = canvasCoords(e);
  const hit = findNodeAt(pt.x, pt.y, isTouch, pt.drawW, pt.z);

  // Chạm trực tiếp vào ụ Pháo Mai Phục trên đường -> mở thẻ soi tốc độ bắn (phát/giây), tầm & sát thương!
  if (!hit && state.ambushCannons?.length) {
    const cRad = isTouch ? 92 : 68;
    const hitCannon = state.ambushCannons.find((ac) => Math.hypot(ac.x - pt.x, ac.y - pt.y) <= cRad);
    if (hitCannon) {
      inspectedCannonId.value = hitCannon.id;
      inspectedCityCode.value = null;
      syncHud();
      return;
    }
  }

  // Hàm kiểm tra ẤN 3 LẦN LIÊN TIẾP VÀO CÙNG 1 THÀNH (<= 650ms) mới bật thẻ thông tin thành!
  const registerCityTripleTap = (code) => {
    const nowTap = performance.now();
    if (lastNodeTap.code === code && nowTap - lastNodeTap.ts <= 650) {
      lastNodeTap.count += 1;
      lastNodeTap.ts = nowTap;
      if (lastNodeTap.count >= 3) {
        inspectedCannonId.value = null;
        inspectedCityCode.value = code;
        lastNodeTap = { code: null, count: 0, ts: 0 };
        syncHud();
        return true;
      }
    } else {
      lastNodeTap = { code, count: 1, ts: nowTap };
    }
    return false;
  };

  // Người Quan Sát (không phải người chơi): thấy 100% không ẩn, ấn 3 lần vào thành để mở thẻ chi tiết / zoom / pan
  if (isObserver.value) {
    if (hit) {
      registerCityTripleTap(hit.code);
    } else {
      inspectedCityCode.value = null;
      if (zoomLevel.value > 1.01) {
        panPointerId = e.pointerId;
        panStartClientX = e.clientX;
        panStartClientY = e.clientY;
        panOriginX = camPanX;
        panOriginY = camPanY;
        panMoved = false;
      }
      syncHud();
    }
    return;
  }

  const mouseCode = `Mouse${e.button}`;

  // HỖ TRỢ CẢM ỨNG IPHONE/MOBILE & CLICK TRÁI TRỰC TIẾP MỌI LÚC (cả 1P, Online lẫn 2P!)
  if (isTouch || (e.button === 0 && activeHumanFids.value.length >= 1)) {
    let fid = activeHumanFids.value.find((f) => state.cursors[f]?.sourceCode) || primaryMobileFid.value;
    if (hit && activeHumanFids.value.includes(hit.ownerId) && !state.cursors[fid]?.sourceCode) {
      fid = hit.ownerId;
    }
    const cur = fid ? state.cursors[fid] : null;
    if (cur) {
      // 0. Đang bật chế độ CHỌN THÀNH ĐÍCH VẬN LƯƠNG -> bấm thành đồng minh để gửi, HOẶC kéo di chuyển bản đồ khi đang phóng to!
      if (supplyTargetMode.value) {
        const sm = supplyTargetMode.value;
        if (hit && sm.targetCodes.has(hit.code) && hit.ownerId && isAllyOwner(hit.ownerId, sm.factionId)) {
          const srcCode = sm.fromCode;
          supplyTargetMode.value = null;
          openSupplyModal(srcCode, hit.code);
          return;
        }
        if (hit && hit.code === sm.fromCode) {
          supplyTargetMode.value = null;
          return;
        }
        // Cho phép kéo di chuyển (pan) bản đồ mượt mà khi đang phóng to để tới thành đích ở xa!
        if (zoomLevel.value > 1.01) {
          panPointerId = e.pointerId;
          panStartClientX = e.clientX;
          panStartClientY = e.clientY;
          panOriginX = camPanX;
          panOriginY = camPanY;
          panMoved = false;
          return;
        }
        showCmdToast(t('cb.t.supplyTapTarget'));
        return;
      }

      // 0a. Thủy Chiến: Đang bật chế độ ĐÓNG CỌC NGẦM MAI PHỤC -> chỉ đặt được trên luồng biển (edgeSeaFlags = true)!
      if (stakePlaceMode.value) {
        const roadPt = findNearestRoadPoint(pt.x, pt.y, fid, null);
        stakePlaceMode.value = false;
        const ekCheck = roadPt ? edgeKeyOf(roadPt.fromNode.code, roadPt.toNode.code) : '';
        if (roadPt && roadPt.dist <= 320 && state.edgeSeaFlags?.[ekCheck]) {
          const payload = { fromCode: roadPt.fromNode.code, toCode: roadPt.toNode.code, tx: roadPt.tx, ty: roadPt.ty };
          if (isOnlineGuest.value && fid === props.onlineCtx?.myFactionId) {
            mp.sendPacket('MP_CONQUEST_CMD', { roomId: props.onlineCtx.roomId, cmd: 'buildStakePoint', factionId: fid, ...payload });
          } else {
            buildNavalStake(fid, payload);
          }
        } else {
          showCmdToast('🪵 Cọc Ngầm chỉ đóng được trên mặt biển nối từ cảng/đảo của mình!');
        }
        return;
      }

      // 0b. Đang bật chế độ DỰNG THÁP CUNG THỦ -> chạm BẤT KỲ vị trí nào dọc đoạn đường có thành của mình!
      if (towerPlaceMode.value) {
        const roadPt = findNearestRoadPoint(pt.x, pt.y, fid, null);
        towerPlaceMode.value = false;
        if (roadPt && roadPt.dist <= 320) {
          sendTowerBuildCommand({
            fromCode: roadPt.fromNode.code,
            toCode: roadPt.toNode.code,
            tx: roadPt.tx,
            ty: roadPt.ty,
          });
        } else {
          showCmdToast('🏹 Hãy chạm gần đoạn đường nối với thành của mình để dựng Tháp Cung Thủ!');
        }
        return;
      }

      // 1. Đang bật chế độ ĐẶT MAI PHỤC -> ưu tiên chạm đúng các DẤU ✕ (hoặc bất kỳ điểm nào dọc quan đạo quanh thành)!
      if (ambushPlaceMode.value) {
        const spots = getActiveAmbushSpots();
        const hitRadius = isTouch ? 120 : 78;
        let pickedSpot = null;
        let pickedDist = Infinity;
        for (let si = 0; si < spots.length; si += 1) {
          const d = Math.hypot(spots[si].x - pt.x, spots[si].y - pt.y);
          if (d <= hitRadius && d < pickedDist) {
            pickedDist = d;
            pickedSpot = spots[si];
          }
        }
        ambushPlaceMode.value = false;
  towerPlaceMode.value = false;
  stakePlaceMode.value = false;
        if (pickedSpot) {
          sendAmbushCommand('deployAmbushPoint', {
            fromCode: pickedSpot.fromCode,
            toCode: pickedSpot.toCode,
            tx: pickedSpot.x,
            ty: pickedSpot.y,
            inBush: pickedSpot.inBush,
          });
          return;
        }
        const prefFrom = cur.sourceCode && state.nodeByCode[cur.sourceCode]?.ownerId === fid ? cur.sourceCode : null;
        const roadPt = findNearestRoadPoint(pt.x, pt.y, fid, prefFrom);
        if (roadPt && roadPt.dist <= 320) {
          sendAmbushCommand('deployAmbushPoint', { fromCode: roadPt.fromNode.code, toCode: roadPt.toNode.code, tx: roadPt.tx, ty: roadPt.ty });
        } else {
          showCmdToast(t('cb.t.ambPick'));
        }
        return;
      }

      // 2. Chạm vào ĐẠO QUÂN MAI PHỤC của phe mình -> chọn để Tập Kích / Đánh úp / Chặn đường lui!
      const hitAmbush = findAmbushAt(pt.x, pt.y, fid, isTouch, pt.drawW, pt.z);
      if (hitAmbush && !hit) {
        selectedAmbushId.value = selectedAmbushId.value === hitAmbush.id ? null : hitAmbush.id;
        cur.sourceCode = null;
        syncHud();
        return;
      }

      // 3. Đang chọn 1 đạo quân Mai Phục -> chạm thẳng vào Thành A hoặc Thành B trên tuyến đường để xuất kích!
      if (selectedAmbushId.value && hit) {
        const selAm = (state.ambushes || []).find((a) => a.id === selectedAmbushId.value && a.ownerId === fid);
        if (selAm && (hit.code === selAm.aCode || hit.code === selAm.bCode)) {
          sendAmbushCommand('ambushMarch', { ambushId: selAm.id, targetCode: hit.code });
          return;
        }
        selectedAmbushId.value = null;
      }

      if (!hit) {
        selectedAmbushId.value = null;
        const hitConvoy = findOwnConvoyAt(pt.x, pt.y, isTouch, pt.drawW, pt.z);
        if (hitConvoy) {
          selectedConvoyId.value = hitConvoy.id;
          cur.sourceCode = null;
          updateSelectedConvoyPopup();
          return;
        }
        selectedConvoyId.value = null;
        selectedConvoyPopup.value = null;
        if (zoomLevel.value > 1.01) {
          panPointerId = e.pointerId;
          panStartClientX = e.clientX;
          panStartClientY = e.clientY;
          panOriginX = camPanX;
          panOriginY = camPanY;
          panMoved = false;
        } else {
          cur.sourceCode = null;
          inspectedCityCode.value = null;
          syncHud();
        }
        return;
      }

      selectedConvoyId.value = null;
      selectedConvoyPopup.value = null;
      cur.focusCode = hit.code;
      // CHỈ HIỆN BẢNG THÔNG TIN KHI ẤN ĐỦ 3 LẦN LIÊN TIẾP VÀO CÙNG 1 THÀNH (không hiện dư thừa khi chơi!)
      registerCityTripleTap(hit.code);

      // ĐÃ CHỌN THÀNH NGUỒN -> CHẠM VÀO THÀNH KHÁC LÀ LẬP TỨC XUẤT QUÂN!
      if (cur.sourceCode && cur.sourceCode !== hit.code) {
        const ratio = CONQUEST_CONSTANTS.SEND_RATIOS[cur.ratioIdx] || 0.5;
        const opened = openDeployModal(fid, cur.sourceCode, hit.code, ratio);
        if (!opened && hit.ownerId === fid) {
          cur.sourceCode = hit.code;
        }
        syncHud();
        return;
      }

      // CHẠM VÀO THÀNH PHE MÌNH -> CHỌN NGAY LẬP TỨC (SÁNG VÒNG VÀNG) + MỞ KÉO THẢ XUẤT QUÂN + ĐÈ GIỮ MỞ MENU VÒNG TRÒN!
      if (hit.ownerId === fid) {
        dragWasAlreadySelected = cur.sourceCode === hit.code;
        cur.sourceCode = hit.code;
        dragOwnerId = fid;
        dragFromCode = hit.code;
        dragPointerId = e.pointerId;
        dragStartClientX = e.clientX;
        dragStartClientY = e.clientY;
        dragPos = pt;
        dragMoved = false;
        clearRadialHold();
        radialHoldPending = {
          nodeCode: hit.code,
          ownerId: fid,
          pointerId: e.pointerId,
          startTs: performance.now(),
          clientX: e.clientX,
          clientY: e.clientY,
          x: hit.x,
          y: hit.y,
          owned: true,
        };
        radialHoldTimer = window.setTimeout(openRadialMenuForPending, RADIAL_HOLD_MS);
        syncHud();
        return;
      }

      // Chạm thành địch/trung lập khi chưa chọn thành phe mình (đè giữ 0.26s -> mở thẳng bảng soi thành!)
      clearRadialHold();
      radialHoldPending = {
        nodeCode: hit.code,
        ownerId: fid,
        pointerId: e.pointerId,
        startTs: performance.now(),
        clientX: e.clientX,
        clientY: e.clientY,
        x: hit.x,
        y: hit.y,
        owned: false,
      };
      radialHoldTimer = window.setTimeout(openRadialMenuForPending, RADIAL_HOLD_MS);
      showCmdToast(t('cb.t.tapOwn'));
      syncHud();
      return;
    }
  }

  for (const fid of activeHumanFids.value) {
    const profile = profileForFid(fid);
    if (!profile) continue;
    const actionId = resolveActionForInput(profile, mouseCode);
    if (!actionId) continue;

    if (hit && (profile.usesMouseAim || actionId === 'selectSend')) {
      state.cursors[fid].focusCode = hit.code;
    }

    if (mouseCode === 'Mouse2' && !hit && state.cursors[fid]?.sourceCode) {
      state.cursors[fid].sourceCode = null;
      inspectedCityCode.value = null;
      syncHud();
      return;
    }

    triggerControlAction(fid, actionId);
    return;
  }
}

function onPointerUp(e) {
  activePointers.delete(e.pointerId);
  try { canvasRef.value?.releasePointerCapture?.(e.pointerId); } catch {}
  clearRadialHold();

  if (radialMenu && e.pointerId === radialMenu.pointerId) {
    const chosen = radialMenu.activeIdx >= 0 ? radialMenu.items[radialMenu.activeIdx] : null;
    const code = radialMenu.nodeCode;
    const fid = radialMenu.ownerId;
    radialMenu = null;
    resetDragState();
    if (chosen && chosen.enabled) {
      executeRadialAction(chosen.id, code, fid);
    }
    renderDirty = true;
    return;
  }

  if (panPointerId === e.pointerId) {
    const wasPan = panMoved;
    panPointerId = null;
    panMoved = false;
    if (supplyTargetMode.value) {
      if (!wasPan) showCmdToast(t('cb.t.supplyTapTarget'));
      return;
    }
    if (!wasPan && primaryMobileFid.value && state?.cursors?.[primaryMobileFid.value]) {
      state.cursors[primaryMobileFid.value].sourceCode = null;
      inspectedCityCode.value = null;
      syncHud();
    }
    return;
  }

  if (!dragFromCode || !dragOwnerId || isObserver.value) return;
  if (dragPointerId !== null && dragPointerId !== e.pointerId) return;
  const fid = dragOwnerId;
  const fromCode = dragFromCode;
  const wasDragged = dragMoved;
  const wasAlready = dragWasAlreadySelected;
  resetDragState();

  const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
  const pt = canvasCoords(e);
  const hit = findNodeAt(pt.x, pt.y, isTouch, pt.drawW, pt.z);
  const cur = state.cursors[fid];
  if (!cur) return;

  if (hit && hit.code !== fromCode) {
    const ratio = CONQUEST_CONSTANTS.SEND_RATIOS[cur.ratioIdx] || 0.5;
    openDeployModal(fid, fromCode, hit.code, ratio);
    syncHud();
  } else if (!wasDragged && wasAlready) {
    // Chạm lại đúng thành đang chọn -> hủy chọn
    cur.sourceCode = null;
    syncHud();
  } else {
    // Giữ nguyên thành vừa chọn để chạm phát tiếp theo vào thành địch là xuất quân ngay!
    cur.sourceCode = fromCode;
  }
}

function onPointerCancel(e) {
  activePointers.delete(e.pointerId);
  if (radialHoldPending?.pointerId === e.pointerId || radialMenu?.pointerId === e.pointerId) {
    closeRadialMenu();
  }
  if (panPointerId === e.pointerId) {
    panPointerId = null;
    panMoved = false;
  }
  if (dragPointerId === e.pointerId) {
    resetDragState();
  }
}

function setTouchRatio(idx) {
  unlockWarAudio();
  mobileRatioIdx.value = idx;
  const fid = primaryMobileFid.value;
  if (fid && state?.cursors?.[fid]) state.cursors[fid].ratioIdx = idx;
}

function triggerTouchCmd(cmd, itemIdx = 0) {
  const now = performance.now();
  if (now - lastTouchCmdTs < 200) return;
  lastTouchCmdTs = now;
  unlockWarAudio();
  const fid = primaryMobileFid.value;
  if (!fid || isObserver.value) return;
  triggerControlAction(fid, cmd, itemIdx);
}

const myMobileFactionHud = computed(() => {
  const fid = primaryMobileFid.value;
  if (!fid) return null;
  return hud.value.factions.find((f) => f.id === fid) || null;
});

function onCanvasWheel(e) {
  if (!state || isModalBlocking()) return;
  e.preventDefault();

  // Giữ phím Ctrl/Shift hoặc chạm trackpad pinch HOẶC ở chế độ Quan Sát -> luôn Zoom mượt theo vị trí con trỏ chuột!
  const forceZoom = e.ctrlKey || e.shiftKey || isObserver.value;
  if (!forceZoom) {
    const wheelCode = e.deltaY < 0 ? 'WheelUp' : 'WheelDown';
    for (const fid of activeHumanFids.value) {
      const profile = profileForFid(fid);
      const actionId = resolveActionForInput(profile, wheelCode);
      if (actionId) {
        triggerControlAction(fid, actionId);
        return;
      }
    }
  }
  const step = e.deltaY < 0 ? 0.25 : -0.25;
  zoomBy(step, e.clientX, e.clientY);
}

// Chặn tuyệt đối trình duyệt Back/Forward khi bấm 2 nút hông chuột (Mouse3 & Mouse4)
function blockBrowserSideButtons(e) {
  if (e.button === 3 || e.button === 4) {
    e.preventDefault();
    e.stopPropagation();
  }
}

async function toggleFullscreen() {
  const el = shellRef.value;
  try {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (el?.requestFullscreen) {
        await el.requestFullscreen();
        isBrowserFullscreen.value = true;
        isPseudoFullscreen.value = false;
        return;
      }
      if (el?.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
        isBrowserFullscreen.value = true;
        isPseudoFullscreen.value = false;
        return;
      }
      // Fallback chuẩn trên iPhone / Android không hỗ trợ Native Fullscreen API!
      isPseudoFullscreen.value = !isPseudoFullscreen.value;
    } else {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      isBrowserFullscreen.value = false;
      isPseudoFullscreen.value = false;
    }
  } catch {
    isPseudoFullscreen.value = !isPseudoFullscreen.value;
  }
  document.activeElement?.blur?.();
}

function onFullscreenChange() {
  isBrowserFullscreen.value = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  scheduleDprSync();
}

function flushSnapshotBeforeUnload() {
  if (!matchEnded.value && state && !isSpectator.value) {
    saveSessionSnapshot(Boolean(props.sessionMeta?.roomId));
  }
  if (isOnline.value && props.onlineCtx?.isHost && !isSpectator.value && !matchEnded.value && state) {
    broadcastOnlineSnapshot(true);
  }
}

const MAX_BATTLE_CHAT_MESSAGES = 50;
const MAX_BATTLE_CHAT_CHARS = 120;
const showBattleChat = ref(false);
const battleChatInput = ref('');
const battleChatMessages = ref([]);
const battleChatUnread = ref(0);
const battleChatListRef = ref(null);
let unsubBattleChat = null;
let botBattleReplyTimer = null;

function scrollBattleChatToBottom() {
  nextTick(() => {
    const el = battleChatListRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
}

const BATTLE_QUICK_CALLS = ['Tấn công!', 'Phòng thủ!', 'Đánh hay đấy!', 'GG!'];
const BOT_BATTLE_REPLIES = [
  'Khá đấy, để xem giữ nổi thành biên giới không!',
  'Đừng vội mừng, viện binh ta đang kéo tới!',
  'Trận này đánh căng thật, tiếp chiêu đi ⚔️',
  'Cẩn thận cánh sườn kìa bác ơi!',
  'GG! Đánh sòng phẳng tới phút cuối nào 🔥',
];

function toggleBattleChat() {
  showBattleChat.value = !showBattleChat.value;
  if (showBattleChat.value) {
    battleChatUnread.value = 0;
    scrollBattleChatToBottom();
  }
}

function pushBattleChatMessage(msg) {
  battleChatMessages.value.push(msg);
  if (battleChatMessages.value.length > MAX_BATTLE_CHAT_MESSAGES) {
    battleChatMessages.value.splice(0, battleChatMessages.value.length - MAX_BATTLE_CHAT_MESSAGES);
  }
  if (!showBattleChat.value) {
    battleChatUnread.value = Math.min(9, battleChatUnread.value + 1);
  } else {
    scrollBattleChatToBottom();
  }
}

function sendBattleChatMessage(customText = null) {
  const txt = String(customText ?? battleChatInput.value).trim().slice(0, MAX_BATTLE_CHAT_CHARS);
  if (!txt) return;
  if (customText === null) battleChatInput.value = '';
  const roomId = props.onlineCtx?.roomId || mp.currentRoom?.id || null;
  if (isOnline.value && roomId) {
    mp.sendBattleChat(roomId, txt);
    return;
  }
  pushBattleChatMessage({
    id: `bc_me_${Date.now()}`,
    mine: true,
    displayName: 'Bạn',
    text: txt,
  });
  // Đối thủ ẩn danh phản hồi tự nhiên sau 2–4s
  if (botBattleReplyTimer) clearTimeout(botBattleReplyTimer);
  botBattleReplyTimer = setTimeout(() => {
    const rival = (props.config?.factions || []).find((f) => f.isAi && !f.eliminated);
    const rivalName = String(rival?.name || 'Đối Thủ').replace(/\s*\((?:AI|Bot|Low|Medium|High|Extra High)\)\s*$/i, '').trim() || 'Đối Thủ';
    const reply = BOT_BATTLE_REPLIES[Math.floor(Math.random() * BOT_BATTLE_REPLIES.length)];
    pushBattleChatMessage({
      id: `bc_opp_${Date.now()}`,
      mine: false,
      displayName: rivalName,
      text: reply,
    });
  }, 2000 + Math.floor(Math.random() * 2000));
}

function handleExitToLobby() {
  flushSnapshotBeforeUnload();
  emit('exit');
}

onMounted(() => {
  mp.inBattle = true;
  unsubBattleChat = mp.onBattleChat((msg) => {
    const rid = props.onlineCtx?.roomId || mp.currentRoom?.id;
    if (rid && msg.roomId && msg.roomId !== rid) return;
    pushBattleChatMessage({
      id: msg.id || `bc_${Date.now()}`,
      mine: Boolean(props.onlineCtx?.myUserId && msg.userId === props.onlineCtx.myUserId),
      displayName: msg.displayName || 'Lãnh Chúa',
      text: msg.text,
    });
  });
  preloadBattleAssets();
  releaseFocus = acquireFocusMode('CONQUEST_BATTLE');
  initGame();
  const initialSnap = props.initialSnapshot
    ? { kind: 'CONQUEST', data: props.initialSnapshot }
    : props.onlineCtx?.initialSnapshot?.kind === 'CONQUEST'
      ? props.onlineCtx.initialSnapshot
      : (isOnline.value ? mp.getCachedSnapshot(props.onlineCtx.roomId) : null);
  if (initialSnap?.kind === 'CONQUEST' && initialSnap.data) {
    applyOnlineSnapshot(initialSnap.data);
    // TUA DIỄN BIẾN THỜI GIAN THỰC KHI RỜI TRẬN QUAY LẠI:
    // Nếu người chơi rời trận Local/Chiến Khu một khoảng thời gian (VD: 5 phút) rồi quay lại,
    // trận đấu KHÔNG bị đứng yên chờ — Bot Thủ Thành yếu tạm đánh hộ và tua mượt phần thời gian đã trôi qua!
    const savedAtMs = Number(initialSnap.data?.savedAt || props.sessionMeta?.savedAt || 0);
    const offlineSec = savedAtMs > 0 ? Math.floor((Date.now() - savedAtMs) / 1000) : 0;
    if (!isOnline.value && !isObserver.value && offlineSec >= 8 && state && !matchEnded.value) {
      const simSec = Math.min(600, offlineSec);
      const savedAiFlags = [];
      for (const f of state.factions || []) {
        savedAiFlags.push({ f, isAi: f.isAi, botConfig: f.botConfig, mods: f.campaignMods });
        if (!f.isAi && !f.eliminated) {
          // Phe người chơi vắng mặt -> Bot Thủ Thành yếu tạm giữ trận
          f.isAi = true;
          f.botConfig = { decisionIntervalMs: 4400, itemChance: 0.12, buildChance: 0.02 };
          f.campaignMods = { ...(f.campaignMods || {}), attackBonus: -0.14, defenseBonus: -0.12, regenPct: -0.22 };
        } else if (f.isAi && !f.eliminated) {
          // Đối thủ AI tranh thủ lúc chủ tướng vắng mặt -> chủ động ép công mạnh hơn thay vì đứng hòa!
          f.botConfig = { decisionIntervalMs: 1750, itemChance: 0.52, buildChance: 0.14 };
          f.campaignMods = { ...(f.campaignMods || {}), attackBonus: 0.10, defenseBonus: 0.08, regenPct: 0.12 };
        }
      }
      const stepDt = 0.25;
      const steps = Math.floor(simSec / stepDt);
      for (let s = 0; s < steps && !matchEnded.value; s += 1) {
        updateSimulation(stepDt);
      }
      for (const rec of savedAiFlags) {
        rec.f.isAi = rec.isAi;
        rec.f.botConfig = rec.botConfig;
        rec.f.campaignMods = rec.mods;
      }
      syncHud();
      const m = Math.floor(simSec / 60);
      const sc = simSec % 60;
      const labelTime = m > 0 ? `${m}p${sc > 0 ? `${sc}s` : ''}` : `${sc}s`;
      showCmdToast(`⏱️ Bạn rời trận ${labelTime} — Chiến trường đã tự diễn tiến (Bot Thủ Thành yếu giữ trận)!`);
    }
  } else if (props.config?.spectateLiveBattle && state) {
    // VÀO XEM TRẬN ĐANG DIỄN RA SONG SONG: tua ngay tới đúng thời điểm thực tế của trận đang đánh + nhận luồng snapshot trực tiếp nếu là trận của người chơi!
    const sp = props.config.spectateLiveBattle;
    const liveElapsed = Math.max(0, sp.startedAt ? Math.floor((Date.now() - sp.startedAt) / 1000) : Number(sp.elapsedSec || 0));
    const simSec = Math.min(360, liveElapsed);
    if (simSec >= 2) {
      const stepDt = 0.25;
      const steps = Math.floor(simSec / stepDt);
      for (let s = 0; s < steps && !matchEnded.value; s += 1) {
        updateSimulation(stepDt);
      }
      syncHud();
      const m = Math.floor(simSec / 60);
      const sc = simSec % 60;
      showCmdToast(`👁️ Đang quan chiến trực tiếp tại phút ${String(m).padStart(2, '0')}:${String(sc).padStart(2, '0')}!`);
    }
    if (sp.worldId && sp.battleId) {
      mp.joinWorldSpectate(sp.worldId, sp.battleId);
      unsubWorldSpectate = mp.onWorldSpectateSnapshot((payload) => {
        if (payload?.battleId === sp.battleId && payload?.snapshot && state) {
          applyOnlineSnapshot(payload.snapshot);
          syncHud();
        }
      });
    }
  } else if (isOnline.value && props.onlineCtx?.isHost && !isSpectator.value) {
    // Chặn Host ghi đè snapshot rỗng trong 1.2s đầu để kịp nhận MP_RESUME_SNAPSHOT từ server nếu là vào lại trận!
    hostSyncHoldTimer = 1.2;
  }
  if (isOnline.value) {
    requestOnlineResync();
    unsubMpConnect = mp.onConnect(() => {
      requestOnlineResync();
    });
    unsubMp = mp.onPacket(({ type, payload }) => {
      const pRid = String(payload?.roomId || '').toUpperCase();
      const myRid = String(props.onlineCtx?.roomId || '').toUpperCase();
      if (!state || !pRid || pRid !== myRid) return;
      if (props.onlineCtx.isHost && !isSpectator.value && type === 'MP_SYNC_REQUEST') {
        broadcastOnlineSnapshot(true);
      } else if (props.onlineCtx.isHost && !isSpectator.value && type === 'MP_CONQUEST_CMD') {
        const fid = payload.factionId;
        const cur = state.cursors[fid];
        if (cur && payload.focusCode) cur.focusCode = payload.focusCode;
        if (cur && payload.sourceCode !== undefined) cur.sourceCode = payload.sourceCode;
        if (payload.cmd === 'MARCH') dispatchMarch(fid, payload.fromCode, payload.toCode, payload.ratio || 0.5, payload.customOrder || null);
        else if (payload.cmd === 'SUPPLY_WAGON') dispatchSupplyWagon(fid, payload.fromCode, payload.toCode, Number(payload.amount || 0), { silent: Boolean(payload.silent) });
        else if (payload.cmd === 'TOGGLE_SUPPLY_LOCK') toggleNodeSupplyLock(payload.nodeCode, fid);
        else if (payload.cmd === 'UPGRADE_CITY') upgradeCityInBattle(payload.nodeCode, fid);
        else if (payload.cmd === 'SET_RECRUIT_MODE') cycleNodeRecruitMode(payload.nodeCode, fid, payload.mode);
        else if (payload.cmd === 'DEMOBILIZE_NODE') demobilizeNodeTroops(payload.nodeCode, fid);
        else if (payload.cmd === 'TOGGLE_AUTO_REAR_GUARD') toggleAutoRearGuard(fid, payload.enabled);
        else if (payload.cmd === 'RECALL') recallConvoy(fid, payload.convoyId);
        else if (payload.cmd === 'massRally') massRally(fid, payload.focusCode);
        else if (payload.cmd === 'useItem') useTacticalItem(fid, Number(payload.itemIdx || 0));
        else if (payload.cmd === 'buildRoad') buildCustomRoad(fid);
        else if (payload.cmd === 'buildCamp') buildTempCamp(fid);
        else if (payload.cmd === 'buildCannon') buildAmbushCannon(fid);
        else if (payload.cmd === 'buildTower') buildArcherTower(fid);
        else if (payload.cmd === 'buildTowerPoint') buildArcherTower(fid, payload);
        else if (payload.cmd === 'launchFireShip') launchFireShip(fid);
        else if (payload.cmd === 'buildStakePoint') buildNavalStake(fid, payload);
        else if (payload.cmd === 'deployAmbush') deployAmbushSquad(fid);
        else if (payload.cmd === 'deployAmbushPoint') deployAmbushSquad(fid, payload);
        else if (payload.cmd === 'ambushStrike') triggerAmbushStrike(fid, payload.ambushId);
        else if (payload.cmd === 'ambushMarch') triggerAmbushMarchTo(fid, payload.ambushId, payload.targetCode);
        else if (payload.cmd === 'SURRENDER') surrenderFaction(fid, true);
        else if (payload.cmd === 'CEASEFIRE_AGREED') finalizeCeasefireDraw();
        broadcastOnlineSnapshot();
      } else if (type === 'MP_RESUME_SNAPSHOT' && payload.snapshot) {
        const snapData = payload.snapshot?.kind === 'CONQUEST' ? payload.snapshot.data : payload.snapshot;
        // Cả Host lẫn Guest đều khôi phục nếu server đang giữ trạng thái mới hơn!
        if (snapData && (isOnlineGuest.value || Number(snapData.elapsed || 0) > state.elapsed + 0.5)) {
          applyOnlineSnapshot(snapData);
        }
      } else if (isOnlineGuest.value && type === 'MP_CONQUEST_STATE' && payload.snapshot) {
        applyOnlineSnapshot(payload.snapshot);
      } else if (!isSpectator.value && type === 'MP_DRAW_OFFER') {
        incomingDrawOffer.value = { fromName: payload.fromName || t('cb.opponent'), fromFactionId: payload.fromFactionId };
        playArenaSfx('drum', muted.value);
      } else if (!isSpectator.value && type === 'MP_DRAW_RESPONSE') {
        outgoingDrawPending.value = false;
        if (payload.accepted) {
          pushFeed(t('cb.f.oppDrawOk', { n: payload.fromName || t('cb.opponent') }));
          if (props.onlineCtx.isHost) finalizeCeasefireDraw();
        } else {
          pushFeed(t('cb.f.oppDrawNo', { n: payload.fromName || t('cb.opponent') }));
        }
        syncHud();
      } else if (type === 'MP_MATCH_END' && payload?.result) {
        if (!matchEnded.value) {
          triggerMatchEndCinematic(payload.result, { broadcastHost: false, recordLocal: true });
        }
      }
    });
  }
  window.addEventListener('beforeunload', flushSnapshotBeforeUnload);
  window.addEventListener('pagehide', flushSnapshotBeforeUnload);
  window.addEventListener('pageshow', handlePageShow);
  window.addEventListener('online', requestOnlineResync);
  window.addEventListener('resize', scheduleDprSync, { passive: true });
  window.addEventListener('orientationchange', scheduleDprSync, { passive: true });
  canvasRef.value?.addEventListener('contextlost', handleCanvasContextLost);
  canvasRef.value?.addEventListener('contextrestored', handleCanvasContextRestored);
  canvasRef.value?.addEventListener('webglcontextlost', handleCanvasContextLost);
  window.addEventListener('keydown', onKeyDown, { capture: true, passive: false });
  window.addEventListener('keyup', onKeyUp, { capture: true });
  window.addEventListener('mouseup', blockBrowserSideButtons, { capture: true, passive: false });
  window.addEventListener('auxclick', blockBrowserSideButtons, { capture: true, passive: false });
  window.addEventListener('blur', clearHeldKeys);
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('visibilitychange', handleVisibilitySleep);
  unsubAudioState = subscribeWarAudioState((unlocked) => { audioUnlocked.value = unlocked; });
  lastFrame = performance.now();
  isUnmounted = false;
  scheduleNextFrame();
});

onBeforeUnmount(() => {
  mp.inBattle = false;
  isUnmounted = true;
  // Lưu ngay snapshot mới nhất lên server (cả WS lẫn keepalive HTTP + sessionStorage) để vào lại y nguyên!
  flushSnapshotBeforeUnload();
  clearTimeout(resizeDprTimer);
  if (endTransitionTimer) { clearTimeout(endTransitionTimer); endTransitionTimer = null; }
  if (endDeferredRecordTimer) { clearTimeout(endDeferredRecordTimer); endDeferredRecordTimer = null; }
  releaseCanvas(zoomedStaticTile.canvas);
  zoomedStaticTile = { canvas: null, key: '', baseKey: '', z: 1, tx: 0, ty: 0 };
  if (unsubAudioState) { unsubAudioState(); unsubAudioState = null; }
  stopWarBgm();
  if (unsubMpConnect) { unsubMpConnect(); unsubMpConnect = null; }
  if (unsubMp) { unsubMp(); unsubMp = null; }
  if (unsubBattleChat) { unsubBattleChat(); unsubBattleChat = null; }
  if (botBattleReplyTimer) { clearTimeout(botBattleReplyTimer); botBattleReplyTimer = null; }
  if (unsubWorldSpectate) {
    unsubWorldSpectate();
    unsubWorldSpectate = null;
    if (props.config?.spectateLiveBattle?.battleId) {
      mp.leaveWorldSpectate(props.config.spectateLiveBattle.battleId);
    }
  }
  if (releaseFocus) { releaseFocus(); releaseFocus = null; }
  if (rafId) { window.cancelAnimationFrame(rafId); rafId = null; }
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  window.removeEventListener('beforeunload', flushSnapshotBeforeUnload);
  window.removeEventListener('pagehide', flushSnapshotBeforeUnload);
  window.removeEventListener('pageshow', handlePageShow);
  window.removeEventListener('online', requestOnlineResync);
  window.removeEventListener('resize', scheduleDprSync);
  window.removeEventListener('orientationchange', scheduleDprSync);
  canvasRef.value?.removeEventListener('contextlost', handleCanvasContextLost);
  canvasRef.value?.removeEventListener('contextrestored', handleCanvasContextRestored);
  canvasRef.value?.removeEventListener('webglcontextlost', handleCanvasContextLost);
  window.removeEventListener('keydown', onKeyDown, { capture: true });
  window.removeEventListener('keyup', onKeyUp, { capture: true });
  window.removeEventListener('mouseup', blockBrowserSideButtons, { capture: true });
  window.removeEventListener('auxclick', blockBrowserSideButtons, { capture: true });
  window.removeEventListener('blur', clearHeldKeys);
  document.removeEventListener('fullscreenchange', onFullscreenChange);
  document.removeEventListener('visibilitychange', handleVisibilitySleep);
  clearHeldKeys();
  closeRadialMenu();
  releaseCanvas(bgCanvas);
  releaseCanvas(staticSceneCanvas);
  releaseCanvas(canvasRef.value);
  bgCanvas = null;
  staticSceneCanvas = null;
  staticSceneKey = '';
  cachedCtx = null;
  clearConquestRendererCaches();
});
</script>

<template>
  <Teleport to="body">
  <section ref="shellRef" class="conquest-fullscreen" :class="{ 'pseudo-fs': isPseudoFullscreen, 'immersive-full': isFullMap, 'mobile-compact': isCompactViewport }" role="dialog" aria-modal="true" @contextmenu.prevent>
    <!-- LỚP PHỦ TRONG SUỐT ĐỂ BẤM RA NGOÀI TỰ ĐÓNG POPOVER HUD -->
    <div v-if="activeHudPopover" class="hud-pop-backdrop" @click="activeHudPopover = null" />

    <!-- NÚT MỞ LẠI THANH HUD KHI ĐÃ THU GỌN -->
    <button
      v-if="!isFullMap && hudCollapsed"
      type="button"
      class="hud-restore-pill"
      tabindex="-1"
      :title="t('cb.u.showHudTip')"
      @click="hudCollapsed = false"
    >
      <Eye :size="14" /> {{ t('cb.u.showHud') }}
    </button>

    <!-- DẢI HUD MẢNH GỌN TRÊN CÙNG (3 CỤM CHÍNH + POPOVER CHI TIẾT) -->
    <header v-if="!isFullMap && !hudCollapsed" class="floating-hud slim-hud" @pointerdown.stop @touchstart.stop>
      <div class="slim-clusters">
        <!-- ĐỒNG HỒ NGÀY / ĐÊM NHỎ GỌN (BẤM ĐỂ ẨN / HIỆN) -->
        <button
          type="button"
          class="hud-cluster day-clock-pill"
          :class="{ moonless: hud.dayNight?.isMoonless, collapsed: !showDayClock }"
          tabindex="-1"
          :title="showDayClock ? `${hud.dayNight?.label || 'Ban Ngày'} · ${hud.dayNight?.solarTerm || ''} (Ngày ${hud.dayNight?.daylightHours || 12}h / Đêm ${hud.dayNight?.nightHours || 12}h)${hud.dayNight?.isNight ? ` · Ban đêm: Tầm Pháo ${Math.round((hud.dayNight?.cannonRangeMult || 0.65) * 100)}%, Cung ${Math.round((hud.dayNight?.archerRangeMult || 0.76) * 100)}%` : ''} · Bấm để thu gọn` : 'Bấm để hiện đồng hồ Ngày/Đêm'"
          @click="showDayClock = !showDayClock"
        >
          <span>{{ hud.dayNight?.icon || '☀️' }}</span>
          <template v-if="showDayClock">
            <b ref="clockDesktopEl" class="clock-digits">{{ hud.dayNight?.clockStr || '08:00' }}</b>
            <small>{{ hud.dayNight?.isMoonless ? 'Không Trăng' : (hud.dayNight?.isNight ? `${hud.dayNight?.moonName || 'Trăng'}` : `N${hud.dayNight?.dayNum || 1}`) }}</small>
          </template>
        </button>

        <!-- CỤM 1: THỜI TIẾT -->
        <div class="hud-cluster-wrap">
          <button
            type="button"
            class="hud-cluster"
            :class="{ active: activeHudPopover === 'weather' }"
            tabindex="-1"
            @click="toggleHudPopover('weather')"
          >
            <span>{{ hud.weather?.icon || '☀️' }}</span>
            <b>{{ hud.weather?.name || t('ce.w.clr') }}</b>
            <small v-if="hud.weatherRemaining">{{ hud.weatherRemaining }}s</small>
            <Info :size="11" class="c-info" />
          </button>

          <div v-if="activeHudPopover === 'weather' && hud.weather" class="weather-popover hud-pop" @pointerdown.stop>
            <header>
              <div>
                <strong>{{ hud.weather.icon }} {{ hud.weather.name }}</strong>
                <small v-if="hud.weatherRemaining"> · {{ t('cb.u.leftS', { s: hud.weatherRemaining }) }}</small>
              </div>
              <button type="button" class="wp-close" @click="activeHudPopover = null"><X :size="14" /></button>
            </header>
            <p class="wp-summary">{{ hud.weather.summary }}</p>
            <ul class="wp-list">
              <li v-for="eff in (WEATHER_DETAILS[hud.weather.code]?.effects || [])" :key="eff">{{ eff }}</li>
            </ul>
            <p v-if="WEATHER_DETAILS[hud.weather.code]?.tip" class="wp-tip">
              <b>{{ t('cb.u.tipLbl') }}</b> {{ WEATHER_DETAILS[hud.weather.code].tip }}
            </p>
          </div>
        </div>

        <!-- CỤM 2: LƯƠNG THỰC -->
        <div v-if="myMobileFactionHud && !isObserver" class="hud-cluster-wrap">
          <button
            type="button"
            class="hud-cluster"
            :class="{ active: activeHudPopover === 'grain' }"
            tabindex="-1"
            @click="toggleHudPopover('grain')"
          >
            <span>🌾</span>
            <b :style="{ color: myMobileFactionHud.grainColor }">{{ typeof myMobileFactionHud.grain === 'number' ? myMobileFactionHud.grain.toLocaleString('vi-VN') : myMobileFactionHud.grain }} kg</b>
            <span class="trend-tag" :class="myMobileFactionHud.grainNetNum >= 0 ? 'up' : 'down'">
              {{ myMobileFactionHud.grainNetNum >= 0 ? '▲' : '▼' }} {{ Math.abs(myMobileFactionHud.grainNetDay || 0) }}/{{ t('supply.dayShort') }}
            </span>
          </button>

          <div v-if="activeHudPopover === 'grain'" class="weather-popover hud-pop" @pointerdown.stop>
            <header>
              <div>
                <strong>{{ t('cb.u.grainTitle') }}</strong>
                <small> · {{ myMobileFactionHud.grainLabel }}</small>
              </div>
              <button type="button" class="wp-close" @click="activeHudPopover = null"><X :size="14" /></button>
            </header>
            <div class="pop-kv">
              <span>{{ t('cb.u.grainCur') }}</span><b>{{ typeof myMobileFactionHud.grain === 'number' ? myMobileFactionHud.grain.toLocaleString('vi-VN') : myMobileFactionHud.grain }} kg</b>
              <span>{{ t('cb.u.grainIn') }}</span><b class="up">+{{ grainPerSecToPerDay(myMobileFactionHud.grainIncome) }} kg/{{ t('supply.dayShort') }}</b>
              <span>{{ t('cb.u.grainNet') }}</span>
              <b :class="myMobileFactionHud.grainNetNum >= 0 ? 'up' : 'down'">
                {{ myMobileFactionHud.grainNetNum >= 0 ? '+' : '' }}{{ myMobileFactionHud.grainNetDay }} kg/{{ t('supply.dayShort') }}
                <small>(-{{ grainPerSecToPerDay(myMobileFactionHud.grainUpkeep) }} kg)</small>
              </b>
              <span>{{ t('cb.u.grainAllTroops') }}</span>
              <b>{{ typeof myMobileFactionHud.allTroops === 'number' ? myMobileFactionHud.allTroops.toLocaleString('vi-VN') : myMobileFactionHud.allTroops }} {{ t('deploy.soldiers') }}</b>
            </div>
            <p class="wp-tip">{{ t('cb.u.grainTip') }}</p>
          </div>
        </div>

        <!-- CỤM 3: SẢN XUẤT / TRẠI -->
        <div v-if="myMobileFactionHud && !isObserver" class="hud-cluster-wrap">
          <button
            type="button"
            class="hud-cluster"
            :class="{ active: activeHudPopover === 'prod' }"
            tabindex="-1"
            @click="toggleHudPopover('prod')"
          >
            <span>🏰</span>
            <b>{{ myMobileFactionHud.territories }} {{ t('stm.citiesUnit') }}</b>
            <span class="trend-tag up">+{{ myMobileFactionHud.totalRegen }}/s</span>
          </button>

          <div v-if="activeHudPopover === 'prod'" class="weather-popover hud-pop wide" @pointerdown.stop>
            <header>
              <div>
                <strong>{{ t('cb.u.prodTitle') }}</strong>
                <small> · {{ t('cb.u.totalRegen', { n: myMobileFactionHud.totalRegen }) }}</small>
              </div>
              <button type="button" class="wp-close" @click="activeHudPopover = null"><X :size="14" /></button>
            </header>
            <div class="pop-section-lbl">{{ t('cb.u.perUnit') }}</div>
            <div class="pop-unit-grid">
              <div class="pu-row"><UnitIcon unit="INFANTRY" :size="20" /><span>{{ t('data.warfare.unit.INFANTRY.name') }}</span><b>{{ myMobileFactionHud.unitTotals?.INFANTRY || 0 }}</b><em class="up">+{{ myMobileFactionHud.unitRates?.INFANTRY || 0 }}/s</em></div>
              <div class="pu-row"><UnitIcon unit="ARCHER" :size="20" /><span>{{ t('data.warfare.unit.ARCHER.name') }}</span><b>{{ myMobileFactionHud.unitTotals?.ARCHER || 0 }}</b><em class="up">+{{ myMobileFactionHud.unitRates?.ARCHER || 0 }}/s</em></div>
              <div class="pu-row"><UnitIcon unit="CAVALRY" :size="20" /><span>{{ t('data.warfare.unit.CAVALRY.name') }}</span><b>{{ myMobileFactionHud.unitTotals?.CAVALRY || 0 }}</b><em class="up">+{{ myMobileFactionHud.unitRates?.CAVALRY || 0 }}/s</em></div>
              <div class="pu-row"><UnitIcon unit="SIEGE" :size="20" /><span>{{ t('data.warfare.unit.SIEGE.name') }}</span><b>{{ myMobileFactionHud.unitTotals?.SIEGE || 0 }}</b><em class="up">+{{ myMobileFactionHud.unitRates?.SIEGE || 0 }}/s</em></div>
            </div>
            <div class="pop-section-lbl">{{ t('cb.u.outpostsHeld') }}</div>
            <div v-if="myMobileFactionHud.ownedOutposts?.length" class="pop-outposts">
              <span v-for="op in myMobileFactionHud.ownedOutposts" :key="op.tier" class="op-chip">
                <OutpostIcon v-if="['CANH_DONG_TRE','QUANG_SAT','THAO_NGUYEN_NGUA','KHO_LUONG','XUONG_MOC'].includes(op.tier)" :type="op.tier" :size="16" />
                <span v-else>{{ op.icon }}</span>
                {{ op.name }} <b>×{{ op.count }}</b>
              </span>
            </div>
            <p v-else class="wp-summary">{{ t('cb.u.noOutposts') }}</p>
          </div>
        </div>

        <button
          v-if="hud.factions.length > 0"
          type="button"
          class="hud-cluster subtle"
          tabindex="-1"
          :title="t('cb.u.allFactions')"
          @click="showFactionsDrawer = !showFactionsDrawer; activeHudPopover = null"
        >
          <Swords :size="12" /> <b>{{ hud.factions.filter((x) => !x.eliminated).length }} phe</b>
        </button>
      </div>

      <div class="hud-controls">
        <span class="clock-pill"><Crown :size="13" /> {{ formatTime(hud.elapsed) }}</span>
        <button v-if="!isObserver" class="ctrl-btn" :class="{ gold: showItemsBag || (myMobileFactionHud?.items?.length || 0) > 0 }" tabindex="-1" title="Kho Vật Phẩm & Hướng Dẫn (I)" @click="showItemsBag = !showItemsBag; showFactionsDrawer = false">🎒{{ myMobileFactionHud?.items?.length || 0 }}</button>
        <button v-if="!isObserver" class="ctrl-btn" :class="{ gold: showTouchDock }" tabindex="-1" :title="t('cb.u.toggleDock')" @click="showTouchDock = !showTouchDock">🎛️</button>
        <button v-if="!isObserver" class="ctrl-btn gold" tabindex="-1" :title="t('cb.u.ctrlTip')" @click="showControls = true; showHelp = false; showHistory = false"><Sliders :size="13" /></button>
        <button v-if="!isOnline" class="ctrl-btn" tabindex="-1" @click="paused = !paused"><component :is="paused ? Play : Pause" :size="13" /></button>
        <button class="ctrl-btn" :class="{ gold: showBattleChat || battleChatUnread > 0 }" tabindex="-1" title="Chat trong trận" @click="toggleBattleChat">💬<span v-if="battleChatUnread > 0 && !showBattleChat" class="bc-badge">{{ battleChatUnread }}</span></button>
        <button class="ctrl-btn" tabindex="-1" :title="t('cb.u.logTip')" @click="showHistory = !showHistory; showHelp = false; showControls = false"><History :size="13" /></button>
        <button class="ctrl-btn" tabindex="-1" :title="t('cb.u.rulesTip')" @click="showHelp = !showHelp; showHistory = false; showControls = false"><BookOpen :size="13" /></button>
        <div class="zoom-group" :title="t('cb.u.zoomTip')">
          <button class="ctrl-btn z-step" tabindex="-1" :disabled="zoomLevel <= 1.01" @click="zoomBy(-0.25)">−</button>
          <button class="ctrl-btn zoom-btn" tabindex="-1" @click="zoomLevel > 1.01 ? resetZoom() : zoomBy(0.5)">{{ Math.round(zoomLevel * 100) }}%</button>
          <button class="ctrl-btn z-step" tabindex="-1" :disabled="zoomLevel >= 3.99" @click="zoomBy(0.3)">+</button>
        </div>
        <button class="ctrl-btn" :class="{ gold: showMinimap }" tabindex="-1" :title="t('cb.u.minimapTip')" @click="showMinimap = !showMinimap">🗺️</button>
        <button class="ctrl-btn gold" tabindex="-1" :title="t('cb.u.fsTip')" @click="toggleFullscreen"><component :is="(isBrowserFullscreen || isPseudoFullscreen) ? Minimize2 : Maximize2" :size="13" /></button>
        <button class="ctrl-btn" :class="{ gold: !muted && !bgmMuted }" tabindex="-1" :title="(muted || bgmMuted) ? 'Bật nhạc nền chiến trận' : 'Tắt nhạc nền chiến trận'" @click="toggleBgm"><Music :size="13" /></button>
        <button class="ctrl-btn" tabindex="-1" :title="muted ? t('cb.u.unmute') : t('cb.u.mute')" @click="toggleMute"><component :is="muted ? VolumeX : Volume2" :size="13" /></button>
        <button v-if="!isObserver && !matchEnded" class="ctrl-btn" tabindex="-1" :disabled="outgoingDrawPending" :title="t('battle.drawTip')" @click="declareCeasefireDraw">🤝 {{ t('battle.drawBtn') }}</button>
        <button v-if="!isObserver && !matchEnded" class="ctrl-btn danger" tabindex="-1" :title="t('battle.surrenderTip')" @click="surrenderFaction(primaryMobileFid || 'F1')">🏳️ {{ t('battle.surrenderBtn') }}</button>
        <button class="ctrl-btn" tabindex="-1" :title="t('cb.u.hideHud')" @click="hudCollapsed = true; activeHudPopover = null"><EyeOff :size="13" /></button>
        <button class="ctrl-btn" tabindex="-1" :title="t('battle.toLobbyTip')" @click="handleExitToLobby">{{ t('battle.toLobbyBtn') }}</button>
      </div>
    </header>

    <!-- KHUNG CHIẾN TRƯỜNG 100% TOÀN MÀN HÌNH (HỖ TRỢ CHỤM 2 NGÓN ZOOM + PAN + CHẠM XUẤT QUÂN IPHONE!) -->
    <div class="canvas-viewport">
      <canvas
        ref="canvasRef"
        class="conquest-canvas"
        :class="{
          'safe-top-hud': isCompactViewport && !hideFloatingChrome,
          'safe-bot-dock': isCompactViewport && !hideFloatingChrome && showTouchDock && !isObserver && primaryMobileFid && !matchEnded,
        }"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @wheel="onCanvasWheel"
        @auxclick.prevent
        @contextmenu.prevent
      />

      <!-- HUY HIỆU THỜI TIẾT GÓC TRÊN TRÁI (CHỈ HIỆN KHI FULL MAP HOẶC ĐÃ THU GỌN THANH HUD) -->
      <div v-if="(isFullMap || hudCollapsed) && (hud.calendar || hud.weather) && !hideFloatingChrome" class="weather-anchor">
        <div v-if="!weatherBarHidden" class="weather-row">
          <button
            type="button"
            class="weather-badge clickable"
            :style="{ '--wc': hud.weather?.color || '#ffe699' }"
            :title="`${hud.calendar?.season?.summary || ''} · ${hud.weather?.summary || ''} (${t('cb.u.clickDetail')})`"
            @click="toggleHudPopover('weather')"
          >
            <span v-if="battlefieldRegionLabel" class="map-reg-tag">🗺️ {{ battlefieldRegionLabel }}</span>
            <span v-if="battlefieldRegionLabel && hud.calendar" class="w-sep">·</span>
            <span v-if="hud.calendar" class="cal-tag" :style="{ color: hud.calendar.season.color }">📅 {{ hud.calendar.shortLabel }}</span>
            <span
              v-if="hud.dayNight"
              class="cal-clock-inline"
              :class="{ moonless: hud.dayNight.isMoonless }"
              :title="showDayClock ? `${hud.dayNight.label} · ${hud.dayNight.solarTerm} (Ngày ${hud.dayNight.daylightHours}h / Đêm ${hud.dayNight.nightHours}h) · Bấm để thu gọn` : 'Bấm để hiện giờ Ngày/Đêm'"
              @click.stop="showDayClock = !showDayClock"
            >
              · {{ hud.dayNight.icon }}<template v-if="showDayClock"> <b ref="clockMobileEl" class="clock-digits">{{ hud.dayNight.clockStr || '08:00' }}</b><small v-if="hud.dayNight.isMoonless"> (Không Trăng)</small></template>
            </span>
            <span v-if="hud.weather" class="w-sep">·</span>
            <span v-if="hud.weather">{{ hud.weather.icon }} <b>{{ hud.weather.name }}</b></span>
            <small v-if="hud.weather">{{ hud.weatherRemaining }}s</small>
            <small v-if="hud.isMaritimeMap" class="sea-tag">{{ t('cb.u.seaTag') }}</small>
            <span v-if="isFullMap && myMobileFactionHud && !isObserver" class="w-grain" :style="{ color: myMobileFactionHud.grainColor }" :title="myMobileFactionHud.grainTitle">
              · 🌾<b>{{ typeof myMobileFactionHud.grain === 'number' ? myMobileFactionHud.grain.toLocaleString('vi-VN') : myMobileFactionHud.grain }} kg</b><small v-if="myMobileFactionHud.grainNet">({{ myMobileFactionHud.grainNet }})</small>
            </span>
            <Info :size="12" class="w-info-ico" />
          </button>
          <button
            type="button"
            class="weather-toggle-btn"
            :title="t('cb.u.hideWeatherBar')"
            @click="weatherBarHidden = true; activeHudPopover = null"
          >▲</button>
        </div>
        <button
          v-else
          type="button"
          class="weather-toggle-btn restore"
          :title="t('cb.u.showWeatherBar')"
          @click="weatherBarHidden = false"
        >{{ hud.weather?.icon || '☀️' }} ▼</button>

        <div v-if="activeHudPopover === 'weather' && hud.weather" class="weather-popover" @pointerdown.stop>
          <header>
            <div>
              <strong>{{ hud.weather.icon }} {{ hud.weather.name }}</strong>
              <small v-if="hud.weatherRemaining"> · {{ t('cb.u.leftS', { s: hud.weatherRemaining }) }}</small>
            </div>
            <button type="button" class="wp-close" @click="activeHudPopover = null"><X :size="14" /></button>
          </header>
          <p class="wp-summary">{{ hud.weather.summary }}</p>
          <ul class="wp-list">
            <li v-for="eff in (WEATHER_DETAILS[hud.weather.code]?.effects || [])" :key="eff">{{ eff }}</li>
          </ul>
          <p v-if="WEATHER_DETAILS[hud.weather.code]?.tip" class="wp-tip">
            <b>{{ t('cb.u.tipLbl') }}</b> {{ WEATHER_DETAILS[hud.weather.code].tip }}
          </p>
        </div>
      </div>

      <!-- NÚT RÚT QUÂN NỔI KHI BẤM VÀO ĐOÀN QUÂN CỦA MÌNH -->
      <div
        v-if="selectedConvoyPopup"
        class="convoy-recall-pop"
        :style="{ left: `${selectedConvoyPopup.x}px`, top: `${selectedConvoyPopup.y}px` }"
        @pointerdown.stop
      >
        <button
          type="button"
          class="recall-btn"
          :disabled="!selectedConvoyPopup.originOwned || selectedConvoyPopup.returning"
          @click="recallConvoy(selectedConvoyPopup.ownerId, selectedConvoyPopup.id)"
        >
          <template v-if="selectedConvoyPopup.returning">{{ t('cb.u.returning', { c: selectedConvoyPopup.originShort }) }}</template>
          <template v-else-if="!selectedConvoyPopup.originOwned">{{ t('cb.u.cityLost') }}</template>
          <template v-else-if="selectedConvoyPopup.freeRecall">{{ t('cb.u.recallFree', { s: selectedConvoyPopup.freeLeft }) }}</template>
          <template v-else>{{ t('cb.u.recallTo', { c: selectedConvoyPopup.originShort }) }}</template>
        </button>
        <button type="button" class="recall-x" :title="t('cb.u.close')" @click="selectedConvoyId = null; selectedConvoyPopup = null">×</button>
      </div>

      <!-- PHẢN HỒI LỆNH NHANH RÕ RÀNG (HIỆN NGAY TRÊN ĐIỆN THOẠI & PC!) -->
      <div v-if="isOnline && !mp.connected && !matchEnded" class="net-reconnect-banner" role="status" aria-live="polite">
        <span class="net-dot" />
        <span>{{ mp.reconnectAttempt > 1 ? t('cb.u.reconnectingAttempt', { n: mp.reconnectAttempt }) : t('cb.u.reconnecting') }}</span>
      </div>
      <div v-if="cmdFeedback" class="cmd-toast-bar">{{ cmdFeedback }}</div>

      <!-- CỤM NÚT SIÊU GỌN GÓC TRÊN PHẢI KHI FULL MAP / IPHONE (KHÔNG BAO GIỜ CHÈN THÔNG TIN THẾ LỰC LÊN MAP!) -->
      <div v-if="isFullMap" class="fs-corner-bar" :class="{ collapsed: hideFloatingChrome }" @pointerdown.stop @touchstart.stop>
        <button
          class="fs-chip hud-eye-btn"
          :class="{ gold: hideFloatingChrome }"
          tabindex="-1"
          :title="hideFloatingChrome ? t('cb.u.showBtns') : t('cb.u.hideBtns')"
          @click="hideFloatingChrome = !hideFloatingChrome; activeHudPopover = null"
        >
          <component :is="hideFloatingChrome ? Eye : EyeOff" :size="14" />
        </button>
        <template v-if="!hideFloatingChrome">
          <span v-if="isObserver" class="spec-pill">{{ t('cb.u.obsPill') }}</span>
          <span class="fs-clock">{{ formatTime(hud.elapsed) }}</span>
          <button class="fs-chip gold" tabindex="-1" :title="t('cb.u.toggleFactions')" @click="showFactionsDrawer = !showFactionsDrawer">
            📊 {{ hud.factions.filter((x) => !x.eliminated).length }}
          </button>
          <button class="fs-chip" tabindex="-1" :title="t('stm.zoomOut')" :disabled="zoomLevel <= 1.01" @click="zoomBy(-0.3)">−</button>
          <button class="fs-chip" tabindex="-1" :title="t('stm.zoomReset')" @click="zoomLevel > 1.01 ? resetZoom() : zoomBy(0.5)">🔍{{ Math.round(zoomLevel * 100) }}%</button>
          <button class="fs-chip" tabindex="-1" :title="t('stm.zoomIn')" :disabled="zoomLevel >= 3.99" @click="zoomBy(0.35)">+</button>
          <button v-if="!isObserver" class="fs-chip" :class="{ gold: autoSupplyEnabled }" tabindex="-1" :title="autoSupplyEnabled ? t('cb.u.autoSupplyOn') : t('cb.u.autoSupplyOff')" @click="autoSupplyEnabled = !autoSupplyEnabled">🌾⚡</button>
          <button v-if="!isObserver" class="fs-chip" :class="{ gold: autoRearGuardEnabled }" tabindex="-1" :title="autoRearGuardEnabled ? t('cb.u.autoRearOn') : t('cb.u.autoRearOff')" @click="toggleAutoRearGuard()">🛡️⚡</button>
          <button v-if="!isObserver" class="fs-chip" :class="{ gold: showItemsBag || (myMobileFactionHud?.items?.length || 0) > 0 }" tabindex="-1" title="Kho Vật Phẩm & Hướng Dẫn (I)" @click="showItemsBag = !showItemsBag; showFactionsDrawer = false">🎒{{ myMobileFactionHud?.items?.length || 0 }}</button>
          <button v-if="!isObserver" class="fs-chip" :class="{ gold: showTouchDock }" tabindex="-1" :title="t('cb.u.toggleDock')" @click="showTouchDock = !showTouchDock">🎛️</button>
          <button v-if="!isObserver && !isMobileDevice" class="fs-chip gold" tabindex="-1" :title="t('cb.u.ctrlTip')" @click="showControls = true; showHelp = false; showHistory = false"><Sliders :size="13" /></button>
          <button v-if="!isOnline" class="fs-chip" tabindex="-1" @click="paused = !paused"><component :is="paused ? Play : Pause" :size="13" /></button>
          <button class="fs-chip" :class="{ gold: showBattleChat || battleChatUnread > 0 }" tabindex="-1" title="Chat trong trận" @click="toggleBattleChat">💬<span v-if="battleChatUnread > 0 && !showBattleChat" class="bc-badge">{{ battleChatUnread }}</span></button>
          <button class="fs-chip" tabindex="-1" :title="t('cb.u.logTip')" @click="showHistory = !showHistory; showHelp = false; showControls = false"><History :size="13" /></button>
          <button class="fs-chip" tabindex="-1" :title="t('cb.u.rulesKeys')" @click="showHelp = !showHelp; showHistory = false; showControls = false"><BookOpen :size="13" /></button>
          <button
            class="fs-chip"
            :class="{ gold: !muted && !bgmMuted }"
            tabindex="-1"
            :title="(muted || bgmMuted) ? 'Bật nhạc nền chiến trận' : 'Tắt nhạc nền chiến trận'"
            @click="toggleBgm"
          ><Music :size="13" /></button>
          <button
            class="fs-chip"
            :class="{ gold: !muted && !audioUnlocked }"
            tabindex="-1"
            :title="muted ? t('cb.u.unmute') : (!audioUnlocked ? t('cb.u.unlockAudio') : t('cb.u.mute'))"
            @click="toggleMute"
          ><component :is="muted ? VolumeX : Volume2" :size="13" /></button>
          <button v-if="!isObserver" class="fs-chip" tabindex="-1" :disabled="outgoingDrawPending" :title="t('cb.u.drawTip')" @click="declareCeasefireDraw">🤝</button>
          <button v-if="!isObserver && !matchEnded" class="fs-chip danger" tabindex="-1" :title="t('cb.u.surrTip')" @click="surrenderFaction(primaryMobileFid || 'F1')">🏳️</button>
          <button v-if="!isMobileDevice" class="fs-chip" tabindex="-1" :title="t('cb.u.exitFs')" @click="toggleFullscreen"><Minimize2 :size="13" /></button>
          <button class="fs-chip" tabindex="-1" :title="t('cb.u.exitLobby')" @click="handleExitToLobby">✕</button>
        </template>
      </div>

      <!-- KHO VẬT PHẨM CHIẾN THUẬT & HƯỚNG DẪN SỬ DỤNG CHI TIẾT -->
      <aside v-if="showItemsBag && !isObserver" class="items-bag-drawer" @pointerdown.stop @touchstart.stop>
        <header class="fd-head">
          <b>🎒 Kho Vật Phẩm &amp; Hướng Dẫn ({{ myMobileFactionHud?.items?.length || 0 }}/5)</b>
          <button class="close-x-btn" tabindex="-1" :aria-label="t('cb.u.close')" @click="showItemsBag = false"><X :size="16" /></button>
        </header>
        <div class="ibd-body">
          <div class="ibd-section">
            <div class="ibd-sec-title">📦 Đang có trong kho (bấm để dùng ngay)</div>
            <div v-if="myMobileFactionHud?.items?.length" class="ibd-owned-list">
              <button
                v-for="(it, iIdx) in myMobileFactionHud.items"
                :key="`${it.code}-${iIdx}`"
                type="button"
                class="ibd-owned-item"
                @click="triggerControlAction(primaryMobileFid || 'F1', 'useItem', iIdx)"
              >
                <span class="ibd-ico">{{ it.icon }}</span>
                <span class="ibd-meta">
                  <b>{{ it.name }}</b>
                  <small>{{ it.desc }}</small>
                </span>
                <span class="ibd-use-tag">Dùng</span>
              </button>
            </div>
            <p v-else class="ibd-empty">Chưa có vật phẩm nào. Hãy dẹp Trại Sơn Tặc, chiếm thành địch hoặc chiếm Kho Lương / điểm tài nguyên để thu chiến lợi phẩm!</p>
          </div>

          <div class="ibd-section">
            <div class="ibd-sec-title">🎯 Nguồn kiếm (Farm) &amp; Tỉ lệ rơi</div>
            <p class="ibd-farm-note">• Dẹp Trại Sơn Tặc / Săn Buff: <b>100%</b> · Chiếm Thành lớn / Kho Lương địch: <b>50%</b> · Chiếm Thành thường địch: <b>35%</b> · Chiếm Kho / Điểm tài nguyên lần đầu: <b>45%</b> (tối đa mang 5 món).</p>
          </div>

          <div class="ibd-section">
            <div class="ibd-sec-title">📜 Hướng dẫn từng loại vật phẩm</div>
            <div class="ibd-guide-list">
              <div v-for="item in TACTICAL_ITEM_LIST" :key="item.code" class="ibd-guide-row">
                <div class="ibd-guide-top">
                  <b>{{ item.icon }} {{ item.name }}</b>
                  <span class="ibd-rate">Tỉ lệ {{ item.dropRate }}%</span>
                </div>
                <p class="ibd-guide-desc">{{ item.desc }}</p>
                <p class="ibd-guide-how">👉 <b>Cách dùng:</b> {{ item.guide }}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <!-- BẢNG THÔNG TIN CÁC THẾ LỰC DẠNG POPUP CÓ NÚT ✕ TẮT (MẶC ĐỊNH TẮT TRONG FULL MAP & IPHONE!) -->
      <aside v-if="showFactionsDrawer" class="factions-drawer">
        <header class="fd-head">
          <b>{{ t('cb.u.factions') }} ({{ hud.biome?.icon }} {{ hud.biome?.name }})</b>
          <button class="close-x-btn" tabindex="-1" :aria-label="t('cb.u.close')" @click="showFactionsDrawer = false"><X :size="16" /></button>
        </header>
        <div class="fd-list">
          <div v-for="f in hud.factions" :key="f.id" class="fd-row" :class="{ dead: f.eliminated }" :style="{ '--fc': f.color }">
            <div class="fd-top">
              <b class="fd-name"><i /> {{ f.shortName }} <small>({{ f.teamLabel ? `${f.teamLabel}·` : '' }}{{ f.tag }})</small></b>
              <span class="fd-stats">{{ f.territories }}🏰 · ⚔️{{ f.totalTroops }} · <b>+{{ f.totalRegen }}/s</b> · <span :style="{ color: f.grainColor }">🌾{{ f.grain }}</span></span>
            </div>
            <div v-if="!f.isAi && !f.eliminated" class="fd-actions">
              <button v-for="(it, iIdx) in f.items" :key="`${it.code}-${iIdx}`" class="item-btn" @click="triggerControlAction(f.id, 'useItem', iIdx)">{{ it.icon }} {{ it.name }}</button>
              <button class="surr-ico" :title="t('cb.u.surrTip')" @click="surrenderFaction(f.id)"><Flag :size="12" /> {{ t('cb.u.surrShort') }}</button>
            </div>
          </div>
        </div>
      </aside>

      <!-- BANNER ĐỀ NGHỊ HÒA ĐỒNG THUẬN TỪ ĐỐI THỦ -->
      <div v-if="incomingDrawOffer && !isSpectator" class="draw-offer-banner">
        <span>{{ t('cb.u.drawOffer', { n: incomingDrawOffer.fromName }) }}</span>
        <div class="draw-offer-btns">
          <button class="ctrl-btn gold" @click="respondDrawOffer(true)">{{ t('cb.u.acceptDraw') }}</button>
          <button class="ctrl-btn danger" @click="respondDrawOffer(false)">{{ t('cb.u.declineDraw') }}</button>
        </div>
      </div>

      <div v-if="supplyTargetMode && !matchEnded" class="supply-pick-banner" @pointerdown.stop>
        <span>🐴 {{ t('cb.u.supplyPickPrompt', { c: supplyTargetMode.fromShort }) }}</span>
        <button type="button" class="spb-cancel" @pointerdown.stop.prevent="cancelSupplyTargetMode" @click.stop.prevent>{{ t('cb.u.supplyPickCancel') }}</button>
      </div>

      <div v-if="towerPlaceMode && !matchEnded" class="supply-pick-banner" @pointerdown.stop>
        <span>🏹 Chạm bất kỳ vị trí nào dọc đường có thành ta để dựng Tháp Cung Thủ (16⚔ · Tầm 380px · Tối đa 4)</span>
        <button type="button" class="spb-cancel" @pointerdown.stop.prevent="towerPlaceMode = false" @click.stop.prevent>Hủy</button>
      </div>

      <div v-if="stakePlaceMode && !matchEnded" class="supply-pick-banner" @pointerdown.stop>
        <span>🪵 Chạm dọc tuyến thủy đạo nối đảo ta để đóng Cọc Ngầm (12⚔ · Ẩn khi Triều Lên · +35% ST khi Nước Ròng)</span>
        <button type="button" class="spb-cancel" @pointerdown.stop.prevent="stakePlaceMode = false" @click.stop.prevent>Hủy</button>
      </div>

      <!-- LA BÀN HƯỚNG GIÓ, THỦY TRIỀU & BỘ CHỌN CHỦNG LOẠI CHIẾN THUYỀN (CHỈ HIỆN TRONG CHẾ ĐỘ THỦY CHIẾN) -->
      <aside v-if="hud.isNavalMode && hud.navalCond && !endOverlay" class="naval-compass-card" @pointerdown.stop @touchstart.stop>
        <div class="nc-row">
          <span class="nc-arrow" :style="{ transform: `rotate(${hud.navalCond.windAngle}rad)` }">➤</span>
          <div class="nc-info">
            <b>🧭 {{ hud.navalCond.windLabel }}</b>
            <small>Xuôi gió +35% tốc · Hỏa Công +45% ({{ hud.navalCond.windNextIn }}s)</small>
          </div>
        </div>
        <div class="nc-tide" :class="{ low: !hud.navalCond.isHighTide }">
          <b>{{ hud.navalCond.tideLabel }}</b>
          <small>{{ hud.navalCond.isHighTide ? 'Nước dâng +15% tốc · Cọc Ngầm ẩn' : 'Lộ bãi cát đổ bộ · Cọc Ngầm +35% ST' }} ({{ hud.navalCond.tideNextIn }}s)</small>
        </div>
        <div v-if="!isObserver" class="nc-fleet-pick">
          <span class="nc-fl-lbl">⚓ Chọn Chiến Thuyền xuất kích:</span>
          <div class="nc-fl-btns">
            <button type="button" :class="{ active: selectedShipType === 'MONG_XUNG' }" @click="selectedShipType = 'MONG_XUNG'" title="Thuyền chiến cơ động (+22% tốc độ trên biển)">⛵ Mông Xung<small>+22% tốc</small></button>
            <button type="button" :class="{ active: selectedShipType === 'LAU_THUYEN' }" @click="selectedShipType = 'LAU_THUYEN'" title="Đại hạm 2 tầng giáp dày (+30% công phá đảo thành)">🚢 Lâu Thuyền<small>+30% công</small></button>
            <button type="button" :class="{ active: selectedShipType === 'HOA_THUYEN' }" @click="selectedShipType = 'HOA_THUYEN'" title="Thuyền cảm tử nổ cháy lan 220px (+45% khi xuôi gió)">🔥 Hỏa Thuyền<small>Nổ cháy lan</small></button>
          </div>
        </div>
      </aside>

      <div v-if="bannerText && !endOverlay" class="stage-banner">{{ bannerText }}</div>

      <!-- MINIMAP CHIẾN SỰ (ẨN/HIỆN LINH HOẠT, BẤM ĐỂ NHẢY CAMERA KHI PHÓNG TO!) -->
      <aside v-if="showMinimap && !endOverlay" class="battle-minimap" @pointerdown.stop @touchstart.stop>
        <header class="mm-bar">
          <span>🗺️ {{ t('cb.u.minimapTitle') }}</span>
          <button type="button" class="mm-hide-btn" :title="t('cb.u.minimapHide')" @click="showMinimap = false">✕</button>
        </header>
        <canvas
          ref="minimapRef"
          width="240"
          height="135"
          class="mm-canvas"
          @pointerdown.stop.prevent="onMinimapPointerDown"
          @pointermove.stop.prevent="onMinimapPointerMove"
          @pointerup.stop="onMinimapPointerUp"
          @pointercancel.stop="onMinimapPointerUp"
        />
      </aside>
      <button
        v-else-if="!showMinimap && !endOverlay && zoomLevel > 1.05"
        type="button"
        class="mm-restore-pill"
        @pointerdown.stop
        @click="showMinimap = true"
      >
        🗺️ {{ t('cb.u.minimapShow') }}
      </button>

      <!-- HIỆU ỨNG KẾT THÚC TRẬN MƯỢT MÀ (CHIẾN THẮNG / THẤT BẠI / ĐÌNH CHIẾN) -->
      <transition name="end-cinematic">
        <div
          v-if="endOverlay"
          class="match-end-overlay"
          :class="endOverlay.type.toLowerCase()"
          @pointerdown.stop
        >
          <div class="meo-backdrop" />
          <div class="meo-card" :style="{ '--wc': endOverlay.winnerColor }">
            <div class="meo-burst" />
            <div class="meo-seal">{{ endOverlay.stamp }}</div>
            <h2 class="meo-title">{{ endOverlay.title }}</h2>
            <p class="meo-sub">{{ endOverlay.subtitle }}</p>
            <button type="button" class="meo-btn" @click="proceedFromEndOverlay">
              {{ t('cb.end.viewSummary') }} →
            </button>
          </div>
        </div>
      </transition>

      <!-- THẺ SOI THÀNH & ĐỊA HÌNH · LƯƠNG THỰC · TƯỚNG (CHỈ HIỆN KHI ẤN 3 LẦN LIÊN TIẾP VÀO THÀNH, CÓ NÚT ✕ TẮT!) -->
      <aside v-if="hud.inspectedNode" class="node-intel-card" :style="{ '--nc': hud.inspectedNode.ownerColor }" @pointerdown.stop>
        <div class="nic-head">
          <div class="nic-title">
            <b>{{ hud.inspectedNode.name }}</b>
            <small>{{ hud.inspectedNode.ownerName }} · +{{ hud.inspectedNode.regen }}/s</small>
          </div>
          <span class="nic-wall">🧱{{ hud.inspectedNode.wallHp }}/{{ hud.inspectedNode.wallMaxHp }}</span>
          <span class="nic-tr">⚔️{{ hud.inspectedNode.troops }}</span>
          <button class="close-x-btn" tabindex="-1" :aria-label="t('cb.u.close')" @pointerdown.stop.prevent="closeInspectedNode" @click.stop.prevent>
            <X :size="15" />
          </button>
        </div>
        <div v-if="hud.inspectedNode.firepower" class="nic-firepower">
          <div class="nic-fp-row">
            <b>{{ hud.inspectedNode.firepower.icon }} {{ hud.inspectedNode.firepower.name }}</b>
            <span class="nic-fp-rate">{{ hud.inspectedNode.firepower.shotsPerSec }} {{ hud.inspectedNode.firepower.unitLabel }}</span>
          </div>
          <p class="nic-fp-desc">
            🎯 {{ hud.inspectedNode.firepower.note }} · {{ t('cb.u.range') }} <b>{{ hud.inspectedNode.firepower.rangePx }}px</b>
            <template v-if="!hud.inspectedNode.firepower.active"> · {{ t('cb.u.needFire', { n: hud.inspectedNode.firepower.minTroops }) }}</template>
          </p>
        </div>
        <div class="nic-terrain">
          <div class="nic-t-row">
            <b>{{ hud.inspectedNode.terrainIcon }} {{ hud.inspectedNode.terrainName }}</b>
            <span class="nic-grain" :class="{ low: hud.inspectedNode.grainLow }">
              🌾 {{ t('cb.u.grainStock') }}: <b>{{ hud.inspectedNode.grainEconomy?.localGrain ?? hud.inspectedNode.grainStore }} / {{ hud.inspectedNode.grainEconomy?.localGrainMax ?? 1400 }}</b>
            </span>
          </div>
          <div v-if="hud.inspectedNode.grainEconomy" class="nic-econ-box">
            <div class="nic-econ-line">
              <span>{{ t('cb.u.output') }} <b>+{{ hud.inspectedNode.grainEconomy.ratePerSec }}/s</b></span>
              <span>
                {{ t('cb.u.grainNet') }}
                <b :style="{ color: hud.inspectedNode.grainNetPerSec >= 0 ? '#86efac' : '#fca5a5' }">
                  {{ hud.inspectedNode.grainNetPerSec >= 0 ? '+' : '' }}{{ hud.inspectedNode.grainNetPerSec }}/s
                </b>
              </span>
              <span v-if="hud.inspectedNode.grainEconomy.isOutpost" class="nic-garr-bonus">{{ t('cb.u.garrBonus', { n: hud.inspectedNode.grainEconomy.garrisonBonusPct }) }}</span>
            </div>
            <div class="nic-econ-line">
              <span>
                {{ t('cb.u.grainSustain') }}
                <b :style="{ color: hud.inspectedNode.grainSustainSec === null ? '#86efac' : '#fde047' }">
                  {{ hud.inspectedNode.grainSustainSec === null ? t('cb.u.grainSelfSustain') : formatTime(hud.inspectedNode.grainSustainSec) }}
                </b>
              </span>
              <span>{{ t('cb.u.maxSustain') }} <b>{{ hud.inspectedNode.grainEconomy.maxSustainedTroops }} {{ t('cv.troops') }}</b></span>
              <span>{{ t('cb.u.maxMarch') }} <b>~{{ hud.inspectedNode.grainEconomy.maxMarchTroops }} {{ t('cv.troops') }}</b></span>
            </div>
            <div class="nic-pop-box">
              <div class="nic-econ-line">
                <span>👥 {{ t('cb.u.popLabel') }}: <b>{{ hud.inspectedNode.population }} / {{ hud.inspectedNode.populationCap }}</b> <small>({{ hud.inspectedNode.popGrainPct }}% 🌾)</small></span>
                <span
                  class="nic-zone-pill"
                  :class="hud.inspectedNode.isDeepRear ? 'rear' : (hud.inspectedNode.frontlineDist >= 1 ? 'res' : 'front')"
                >
                  {{ hud.inspectedNode.isDeepRear ? t('cb.u.zoneDeepRear') : (hud.inspectedNode.frontlineDist >= 1 ? t('cb.u.zoneReserve') : t('cb.u.zoneFront')) }}
                </span>
              </div>
              <div class="nic-econ-line">
                <span>⚖️ {{ t('cb.u.ratio101') }}: <b>~{{ hud.inspectedNode.recommendedTroops }} {{ t('cv.troops') }}</b></span>
                <span v-if="hud.inspectedNode.migrationRate > 0" class="nic-mig-tag">✨ {{ t('cb.u.migrating') }}</span>
                <span v-else-if="hud.inspectedNode.recruitPaused" class="nic-paused-tag">⏸️ {{ t('cb.u.recruitPausedTag') }}</span>
              </div>
            </div>
            <div v-if="hud.inspectedNode.isOwnedByViewer && !isObserver" class="nic-action-row">
              <button
                type="button"
                class="nic-supply-btn"
                @pointerdown.stop.prevent="startSupplyTargetMode(hud.inspectedNode.code)"
                @click.stop.prevent
              >
                {{ t('cb.u.sendWagon') }}
              </button>
              <button
                type="button"
                class="nic-supply-btn nic-req-btn"
                @pointerdown.stop.prevent="openRequestSupplyModal(hud.inspectedNode.code)"
                @click.stop.prevent
              >
                📢 {{ t('cb.req.btn') }}
              </button>
              <button
                type="button"
                class="nic-supply-btn"
                :class="{ 'nic-locked-btn': hud.inspectedNode.supplyLocked }"
                @pointerdown.stop.prevent="toggleNodeSupplyLock(hud.inspectedNode.code)"
                @click.stop.prevent
              >
                {{ hud.inspectedNode.supplyLocked ? `🔒 ${t('cb.u.supplyLocked')}` : `🔓 ${t('cb.u.lockSupply')}` }}
              </button>
              <button
                v-if="hud.inspectedNode.cityUpgradeCost !== null"
                type="button"
                class="nic-supply-btn nic-upg-btn"
                @pointerdown.stop.prevent="upgradeCityInBattle(hud.inspectedNode.code)"
                @click.stop.prevent
              >
                {{ t('cb.u.cityUpgradeBtn', { lv: hud.inspectedNode.cityLevel + 1, cost: hud.inspectedNode.cityUpgradeCost }) }}
              </button>
              <button
                type="button"
                class="nic-supply-btn nic-rec-btn"
                :class="{ paused: hud.inspectedNode.recruitPaused }"
                @pointerdown.stop.prevent="cycleNodeRecruitMode(hud.inspectedNode.code)"
                @click.stop.prevent
              >
                {{ hud.inspectedNode.recruitMode === 'auto'
                  ? (hud.inspectedNode.recruitPaused ? `⏸️ ${t('cb.u.recruitAutoPaused')}` : `⚔️ ${t('cb.u.recruitAuto')}`)
                  : (hud.inspectedNode.recruitMode === 'off' ? `🔒 ${t('cb.u.recruitOff')}` : `⚔️ ${t('cb.u.recruitOn')}`) }}
              </button>
              <button
                type="button"
                class="nic-supply-btn nic-demob-btn"
                :disabled="!hud.inspectedNode.canDemobilize"
                @pointerdown.stop.prevent="demobilizeNodeTroops(hud.inspectedNode.code)"
                @click.stop.prevent
              >
                👥 {{ t('cb.u.demobBtn') }}
              </button>
            </div>
          </div>
          <p class="nic-pros">🟢 {{ hud.inspectedNode.terrainPros }}</p>
          <p class="nic-cons">🔴 {{ hud.inspectedNode.terrainCons }}</p>
        </div>
        <p v-if="hud.inspectedNode.fogHidden" class="nic-fog">{{ t('cb.u.fogDesc') }}</p>
        <p v-else-if="hud.inspectedNode.intelNote" class="nic-intel">{{ hud.inspectedNode.intelNote }}</p>
        <div v-for="g in hud.inspectedNode.generals" :key="g.role" class="nic-gen">
          <div class="nic-g-row">
            <b>{{ g.auraTag }} {{ g.name }}</b>
            <small>{{ g.recovering ? t('cb.u.recovering') : `❤️ ${g.hp}/${g.maxHp}` }}</small>
          </div>
          <div class="nic-hpbar"><i :style="{ width: `${Math.round((g.hp / Math.max(1, g.maxHp)) * 100)}%` }" :class="{ rec: g.recovering }" /></div>
          <p class="nic-ally">🟢 <b>Ta:</b> {{ g.allySummary }}</p>
          <p class="nic-enemy">🔴 <b>{{ t('cb.u.enemyLbl') }}</b> {{ g.enemySummary }}</p>
        </div>
      </aside>

      <!-- BẢNG LỆNH CHỦ ĐỘNG CHO ĐẠO QUÂN MAI PHỤC ĐANG CHỌN (TẬP KÍCH +35% HOẶC ĐÁNH ÚP / CHẶN ĐƯỜNG LUI!) -->
      <aside v-if="hud.selectedAmbush && !isObserver" class="ambush-cmd-card" @pointerdown.stop>
        <div class="ac-head">
          <b>{{ t('cb.u.ambushTitle') }} ({{ hud.selectedAmbush.troops }} {{ t('cv.troops') }} · {{ hud.selectedAmbush.status === 'HIDDEN' ? t('cb.u.hidden') : t('cb.u.moving') }})</b>
          <button class="close-x-btn" @pointerdown.stop @click.stop.prevent="selectedAmbushId = null"><X :size="14" /></button>
        </div>
        <div class="ac-btns">
          <button
            class="ac-strike"
            :class="{ hot: hud.selectedAmbush.hasEnemy }"
            @pointerdown.stop
            @click.stop.prevent="sendAmbushCommand('ambushStrike', { ambushId: hud.selectedAmbush.id })"
          >
            ⚔️ {{ hud.selectedAmbush.hasEnemy ? t('cb.u.ambStrikeNow') : t('cb.u.ambStrike') }}
          </button>
          <button @pointerdown.stop @click.stop.prevent="sendAmbushCommand('ambushMarch', { ambushId: hud.selectedAmbush.id, targetCode: hud.selectedAmbush.bCode })">
            {{ t('cb.u.ambRaid', { c: hud.selectedAmbush.bName }) }}
          </button>
          <button @pointerdown.stop @click.stop.prevent="sendAmbushCommand('ambushMarch', { ambushId: hud.selectedAmbush.id, targetCode: hud.selectedAmbush.aCode })">
            {{ t('cb.u.ambBack', { c: hud.selectedAmbush.aName }) }}
          </button>
        </div>
      </aside>
    </div>

    <!-- THANH ĐIỀU KHIỂN CẢM ỨNG ĐỘC LẬP NGOÀI CANVAS (KÍCH HOẠT TỨC THÌ NGAY @pointerdown, ZERO ĐƠ TRÊN IPHONE!) -->
    <div v-if="showTouchDock && !isObserver && primaryMobileFid && !matchEnded && !hideFloatingChrome" class="touch-dock-float" @pointerdown.stop @touchstart.stop>
      <div class="ratio-dock">
        <button
          v-for="(r, idx) in CONQUEST_CONSTANTS.SEND_RATIOS"
          :key="r"
          type="button"
          :class="{ active: mobileRatioIdx === idx }"
          @pointerdown.stop.prevent="setTouchRatio(idx)"
          @click.stop.prevent
        >{{ Math.round(r * 100) }}%</button>
      </div>
      <div class="cmd-dock">
        <button type="button" @pointerdown.stop.prevent="triggerTouchCmd('massRally')" @click.stop.prevent :title="t('cb.d.rallyT')">{{ t('cb.d.rally') }}</button>
        <button type="button" :class="{ active: !!supplyTargetMode }" @pointerdown.stop.prevent="supplyTargetMode ? cancelSupplyTargetMode() : startSupplyTargetMode()" @click.stop.prevent :title="t('cb.d.grainT')">{{ t('cb.d.grain') }}</button>
        <!-- Công trình bộ chiến: CHỈ hiện ở map Lục Chiến (không đặt pháo/tháp/mai phục dưới biển!) -->
        <template v-if="!hud.isNavalMode">
          <button type="button" :class="{ active: ambushPlaceMode }" @pointerdown.stop.prevent="toggleAmbushMode" @click.stop.prevent :title="t('cb.d.ambT')">{{ t('cb.d.amb') }}</button>
          <button type="button" @pointerdown.stop.prevent="triggerTouchCmd('buildRoad')" @click.stop.prevent :title="t('cb.d.roadT')">{{ t('cb.d.road') }}</button>
          <button type="button" @pointerdown.stop.prevent="triggerTouchCmd('buildCamp')" @click.stop.prevent :title="t('cb.d.campT')">{{ t('cb.d.camp') }}</button>
          <button type="button" @pointerdown.stop.prevent="triggerTouchCmd('buildCannon')" @click.stop.prevent :title="t('cb.d.canT')">{{ t('cb.d.can') }}</button>
          <button type="button" :class="{ active: towerPlaceMode }" @pointerdown.stop.prevent="toggleTowerMode" @click.stop.prevent title="Xây Tháp Cung Thủ (16 lính · Tầm 380px · Dựng bất kỳ đâu trên đường có thành ta)">🏹Tháp</button>
        </template>
        <!-- Khí tài Thủy Chiến riêng: Hỏa Thuyền nhanh & Đóng Cọc Ngầm Mai Phục -->
        <template v-else>
          <button type="button" :class="{ active: hud.fireShipCd <= 0 }" @pointerdown.stop.prevent="triggerFireShipBtn" @click.stop.prevent title="Phóng nhanh 1 Hỏa Thuyền cảm tử (14 lính · Nổ lan +45% khi xuôi gió!)">{{ hud.fireShipCd > 0 ? `🔥${hud.fireShipCd}s` : '🔥PhóngHỏaThuyền' }}</button>
          <button type="button" :class="{ active: stakePlaceMode }" @pointerdown.stop.prevent="toggleStakeMode" @click.stop.prevent title="Đóng Cọc Ngầm Mai Phục trên mặt biển (12 lính · Ẩn khi Triều Lên · +35% ST khi Nước Ròng)">🪵ĐóngCọcNgầm</button>
        </template>
        <button
          type="button"
          :class="{ active: (myMobileFactionHud?.items?.length || 0) > 0 }"
          @pointerdown.stop.prevent="triggerTouchCmd('useItem', 0)"
          @click.stop.prevent
          :title="t('cb.d.itemT')"
        >
          {{ myMobileFactionHud?.items?.[0] ? `${myMobileFactionHud.items[0].icon}${myMobileFactionHud.items.length > 1 ? `(${myMobileFactionHud.items.length})` : t('cb.d.use')}` : t('cb.d.item') }}
        </button>
        <button type="button" class="dock-close" :title="t('cb.d.hide')" @pointerdown.stop.prevent="showTouchDock = false" @click.stop.prevent><X :size="14" /></button>
      </div>
    </div>

    <DeployModal
      v-if="pendingDeploy"
      :from-node="pendingDeploy.fromNode"
      :to-node="pendingDeploy.toNode"
      :stationed-generals="pendingDeploy.stationedGenerals"
      :all-generals="pendingDeploy.allGenerals"
      :distance-px="pendingDeploy.distancePx"
      :base-speed="pendingDeploy.baseSpeed"
      :unit-skills="pendingDeploy.unitSkills"
      :initial-ratio="pendingDeploy.initialRatio"
      :grain-economy="pendingDeploy.grainEconomy"
      :is-night="pendingDeploy.isNight"
      :lineup-grain-upkeep-mult="pendingDeploy.lineupGrainUpkeepMult"
      @confirm="confirmDeployModal"
      @open-supply="openSupplyModal(pendingDeploy.fromNode.code, pendingDeploy.toNode.code)"
      @cancel="closeDeployModal"
    />

    <SupplyModal
      v-if="pendingSupply"
      :from-node="pendingSupply.fromNode"
      :targets="pendingSupply.targets"
      :initial-target-code="pendingSupply.initialTargetCode"
      :economy="pendingSupply.economy"
      :wagon-speed="pendingSupply.wagonSpeed"
      @confirm="confirmSupplyModal"
      @cancel="closeSupplyModal"
    />

    <!-- BẢNG KÊU GỌI VẬN LƯƠNG NHANH (GỌI LƯƠNG TỪ CÁC THÀNH GẦN & GIÀU VỀ THÀNH CẦN GẤP) -->
    <div v-if="pendingRequestSupply" class="req-supply-backdrop" @click.self="closeRequestSupplyModal" @pointerdown.stop>
      <section class="req-supply-modal panel" role="dialog" aria-modal="true" :aria-label="t('cb.req.title')">
        <header class="rsm-head">
          <div>
            <span class="rsm-eyebrow">📢 {{ t('cb.req.eyebrow') }}</span>
            <h3>
              {{ pendingRequestSupply.targetName }}
              <small>🌾 {{ pendingRequestSupply.targetGrain }} / {{ pendingRequestSupply.targetGrainMax }} kg</small>
            </h3>
          </div>
          <button type="button" class="close-x-btn" :aria-label="t('cb.u.close')" @click="closeRequestSupplyModal">
            <X :size="16" />
          </button>
        </header>

        <div class="rsm-toolbar">
          <div class="rsm-sorts">
            <button type="button" :class="{ active: requestSupplySort === 'smart' }" @click="requestSupplySort = 'smart'">⚡ {{ t('cb.req.sortSmart') }}</button>
            <button type="button" :class="{ active: requestSupplySort === 'grain' }" @click="requestSupplySort = 'grain'">🌾 {{ t('cb.req.sortGrain') }}</button>
            <button type="button" :class="{ active: requestSupplySort === 'fast' }" @click="requestSupplySort = 'fast'">⏱️ {{ t('cb.req.sortFast') }}</button>
          </div>
          <button
            v-if="sortedRequestDonors.length"
            type="button"
            class="rsm-quick-best"
            :disabled="sortedRequestDonors[0].localGrain < SUPPLY_WAGON_RULES.MIN_GRAIN"
            @click="sendQuickRequestedSupply(sortedRequestDonors[0].code, 50)"
          >
            ⚡ {{ t('cb.req.callBest', { c: sortedRequestDonors[0].short }) }}
          </button>
        </div>

        <div class="rsm-list">
          <article v-for="d in sortedRequestDonors" :key="d.code" class="rsm-row" :class="{ sent: d.sentAmount > 0 }">
            <div class="rsm-info">
              <div class="rsm-row-top">
                <b>{{ d.name }}</b>
                <span class="nic-zone-pill" :class="d.isDeepRear ? 'rear' : (d.frontlineDist >= 1 ? 'res' : 'front')">
                  {{ d.isDeepRear ? t('cb.rad.deepRear') : (d.frontlineDist >= 1 ? t('cb.rad.reserve') : t('cb.rad.front')) }}
                </span>
                <span v-if="d.sentAmount > 0" class="rsm-sent-badge">✓ {{ t('cb.req.sentBadge', { n: d.sentAmount }) }}</span>
              </div>
              <div class="rsm-meta">
                <span>🌾 <b>{{ d.localGrain }}</b> / {{ d.localGrainMax }} kg ({{ d.grainPct }}%)</span>
                <span>📏 <b>{{ d.distKm }} km</b> ({{ d.distLi }} {{ t('cb.req.liUnit') }})</span>
                <span>🗓️ <b>~{{ d.etaDays }} {{ t('cb.req.dayUnit') }}</b> ({{ d.etaSec }}s)</span>
              </div>
            </div>
            <div class="rsm-acts">
              <button type="button" :disabled="d.localGrain < SUPPLY_WAGON_RULES.MIN_GRAIN" @click="sendQuickRequestedSupply(d.code, 25)">25%</button>
              <button type="button" class="primary" :disabled="d.localGrain < SUPPLY_WAGON_RULES.MIN_GRAIN" @click="sendQuickRequestedSupply(d.code, 50)">50%</button>
              <button type="button" :disabled="d.localGrain < SUPPLY_WAGON_RULES.MIN_GRAIN" @click="sendQuickRequestedSupply(d.code, 75)">75%</button>
            </div>
          </article>
        </div>
      </section>
    </div>

    <!-- MODAL CÀI ĐẶT 3 KIỂU ĐIỀU KHIỂN & TÙY CHỈNH TỪNG NÚT -->
    <ConquestControlModal
      v-if="showControls"
      :profiles="controlProfiles"
      :show-p2="is2P"
      @update="(next) => emit('update-controls', next)"
      @close="showControls = false"
    />

    <!-- NGĂN CHIẾN BÁO TRẬN ĐẤU -->
    <div v-if="showHistory" class="help-overlay" @click.self="showHistory = false">
      <div class="help-card history-modal">
        <header>
          <h3>{{ t('cb.u.logTitle') }}</h3>
          <button class="ctrl-btn" @click="showHistory = false"><X :size="14" /> {{ t('cb.u.close') }}</button>
        </header>
        <div class="battle-feed-list">
          <p v-for="item in hud.feed" :key="item.id"><small>{{ item.time }}</small> {{ item.text }}</p>
          <p v-if="!hud.feed.length" class="empty-msg">{{ t('cb.u.logEmpty') }}</p>
        </div>
      </div>
    </div>

    <!-- HỘP CHÚ THÍCH PHÍM ĐANG DÙNG & LUẬT CHƠI -->
    <div v-if="showHelp" class="help-overlay" @click.self="showHelp = false">
      <div class="help-card">
        <header>
          <h3>{{ t('cb.u.helpTitle') }}</h3>
          <div style="display:flex;gap:6px;align-items:center">
            <LanguageSwitcher compact />
            <button class="ctrl-btn gold" @click="showHelp = false; showControls = true"><Sliders :size="13" /> {{ t('cb.u.changeKeys') }}</button>
            <button class="ctrl-btn" @click="showHelp = false"><X :size="14" /> {{ t('cb.u.close') }}</button>
          </div>
        </header>
        <div class="help-cols">
          <section v-for="fid in activeHumanFids.length ? activeHumanFids : ['F1']" :key="fid">
            <h4>{{ fid === 'F1' ? '🔴 ' + t('cv.p1') : '🔵 ' + t('cv.p2') }} — {{ CONTROL_PRESETS[controlProfiles[fid]?.preset]?.name || t('cv.customTag') }}</h4>
            <p><i>{{ t('cb.u.mobTip') }}</i></p>
            <div class="active-binds">
              <span v-for="act in CONTROL_ACTIONS.filter((a) => controlProfiles[fid]?.bindings?.[a.id])" :key="act.id">
                {{ act.label }}: <kbd>{{ formatBindingLabel(controlProfiles[fid].bindings[act.id]) }}</kbd>
              </span>
            </div>
          </section>
        </div>
        <div class="help-traits">
          <span>{{ t('cb.h.1') }}</span>
          <span>{{ t('cb.h.2') }}</span>
          <span>{{ t('cb.h.3') }}</span>
          <span>{{ t('cb.h.4') }}</span>
          <span>{{ t('cb.h.5') }}</span>
          <span>{{ t('cb.h.6') }}</span>
          <span><b>{{ t('cb.h.7') }}</b> {{ REGION_LEGACY_MILESTONES.map((m) => `${m.icon}${m.name}`).join(' · ') }}.</span>
        </div>

        <!-- CẨM NANG CHIẾN TRƯỜNG CHI TIẾT: NGÀY/ĐÊM · KHẮC CHẾ BINH CHỦNG · VẬT PHẨM & CÔNG TRÌNH -->
        <div class="help-codex">
          <section class="codex-box">
            <h4>🌓 Chu Kỳ Ngày / Đêm & Pha Trăng Thực Tế</h4>
            <ul>
              <li><b>Lịch Âm thực tế ngoài đời:</b> <b>Đêm Không Trăng (🌑)</b> chỉ xuất hiện vào đúng kỳ Sóc ngoài đời (Mùng 30 – Mùng 1 – Mùng 2 Âm lịch). Các đêm khác là <b>Đêm Có Trăng</b> (Trăng Khuyết / Trăng Rằm) với ánh sáng dịu mắt.</li>
              <li><b>Giảm tầm bắn Pháo & Cung ban đêm:</b> Ban đêm khó thấy địch hành quân từ xa nên vũ khí tầm xa bị giảm tầm bắn (địch phải lại gần hơn mới bị bắn):
                <br>• <i>Đêm Có Trăng:</i> Pháo giảm <b>35%</b> tầm · Cung / Tháp Cung giảm <b>24%</b> tầm.
                <br>• <i>Đêm Không Trăng:</i> Pháo giảm <b>50%</b> tầm · Cung / Tháp Cung giảm <b>38%</b> tầm; đồng thời <b>ẩn toàn bộ thành & quân địch</b> ngoài tầm ánh đuốc của thành/quân ta!
              </li>
              <li><b>Mẹo chiến thuật:</b> Ban đêm rất lợi để Kỵ Binh đột kích cánh hoặc hành quân bí mật sát vào thành địch.</li>
            </ul>
          </section>

          <section class="codex-box">
            <h4>⚔️ Khắc Chế 4 Binh Chủng</h4>
            <ul>
              <li><b>🛡️ Bộ Binh</b> khắc <b>🏹 Cung Thủ</b> & <b>🐎 Kỵ Binh lao thành</b>: Khiên dày, thủ thành bền bỉ, giữ tuyến đầu cực tốt.</li>
              <li><b>🐎 Kỵ Binh</b> khắc <b>💣 Công Thành / Pháo</b> & <b>🏹 Cung Thủ</b>: Cơ động cao, đột kích móc lốp nhanh, cắt tuyến vận lương; nhưng dễ hao quân khi húc thẳng Bộ Binh thủ thành.</li>
              <li><b>🏹 Cung Thủ</b> khắc <b>🛡️ Bộ Binh</b> từ xa: Bắn rỉa mạnh trước khi áp sát, hỗ trợ thủ thành tốt; máu mỏng và bị giảm tầm bắn vào ban đêm.</li>
              <li><b>💣 Công Thành / Pháo</b> khắc <b>🏰 Tường Thành & Công Trình</b>: Sát thương phá thành và nổ lan cực mạnh; đi chậm, cần Bộ Binh hộ tống và giảm tầm mạnh ban đêm.</li>
            </ul>
          </section>

          <section class="codex-box">
            <h4>🎒 Vật Phẩm, Công Trình & Tuyến Vận Lương</h4>
            <ul>
              <li><b>Túi Vật Phẩm (phím <code>I</code> hoặc nút <code>🎒</code>):</b> Nhặt từ Kho Vật Tư / sự kiện trên bản đồ. Bấm chọn vật phẩm (<i>Hồi Lương</i>, <i>Hỏa Công</i>, <i>Độc Kế</i>, <i>Thần Hành</i>...) rồi chạm vào thành mục tiêu để kích hoạt.</li>
              <li><b>Công trình dọc đường:</b> <b>Pháo Mai Phục</b> (bắn nổ lan đoàn quân đi qua), <b>Tháp Cung Thủ</b> (bắn liên châu 2 tên), <b>Rào Chắn / Mai Phục</b> (chặn & phục kích địch), <b>Cọc Ngầm</b> (trong Thủy Chiến).</li>
              <li><b>Võ Tướng & Tuyến Vận Lương:</b> Đưa quân từ thành hậu phương sang tiền tuyến để tiếp viện liên tục; giữ thành nối để không bị cắt đứt lương thảo và tận dụng kỹ năng Chủ Công / Phó Tướng.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>

    <!-- KHUNG CHAT TRONG TRẬN SIÊU NHẸ (THU GỌN MẶC ĐỊNH, 0 ẢNH HƯỞNG 60 FPS) -->
    <div v-if="showBattleChat" class="battle-chat-box" @pointerdown.stop @touchstart.stop @keydown.stop>
      <div class="bcb-head">
        <b>💬 Chat Trong Trận</b>
        <button type="button" class="bcb-close" @click="showBattleChat = false">×</button>
      </div>
      <div ref="battleChatListRef" class="bcb-list">
        <div v-if="!battleChatMessages.length" class="bcb-empty">Nhắn nhanh với đối thủ hoặc đồng đội...</div>
        <div v-for="m in battleChatMessages" :key="m.id" class="bcb-msg" :class="{ mine: m.mine }">
          <b>{{ m.displayName }}:</b> {{ m.text }}
        </div>
      </div>
      <div class="bcb-quick">
        <button v-for="q in BATTLE_QUICK_CALLS" :key="q" type="button" @click="sendBattleChatMessage(q)">{{ q }}</button>
      </div>
      <form class="bcb-form" @submit.prevent="sendBattleChatMessage()">
        <input v-model="battleChatInput" type="text" maxlength="120" autocomplete="off" placeholder="Nhập tin nhắn..." />
        <button type="submit" :disabled="!battleChatInput.trim()">Gửi</button>
      </form>
    </div>
  </section>
  </Teleport>
</template>

<style scoped>
.conquest-fullscreen{position:fixed;inset:0;z-index:99999;width:100vw;width:100dvw;height:100vh;height:100dvh;display:grid;grid-template-rows:auto minmax(0,1fr);background:#0c0a07;color:#f5e5c2;overflow:hidden;overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.conquest-fullscreen.immersive-full{grid-template-rows:minmax(0,1fr)}
.canvas-viewport{position:relative;width:100%;height:100%;min-height:0;overflow:hidden;background:#0c0a07}
.conquest-canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block;touch-action:none}

.floating-hud{position:relative;z-index:20;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;height:46px;padding:0 8px;background:linear-gradient(180deg,#1a140d,#110d08);border-bottom:1px solid #59472e;font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;overflow:hidden}
.factions-strip{display:flex;align-items:center;gap:6px;flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;touch-action:pan-x;overscroll-behavior-x:contain;scrollbar-width:none;min-width:0;height:100%}
.factions-strip::-webkit-scrollbar{display:none}
.f-pill{display:inline-flex;align-items:center;gap:5px;height:34px;padding:0 9px;border-radius:8px;border:1px solid color-mix(in srgb,var(--fc) 60%,#443a2b);border-left:4px solid var(--fc);background:#1b1610;white-space:nowrap;font-size:.82rem;flex-shrink:0;font-variant-numeric:tabular-nums}
.spec-pill{display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 10px;border-radius:8px;background:#1a2b42;border:1px solid #6bb6f5;color:#d0ebff;font-size:.76rem;font-weight:800;white-space:nowrap;flex-shrink:0}

.fs-corner-bar{position:absolute;top:calc(6px + env(safe-area-inset-top));right:calc(6px + env(safe-area-inset-right));z-index:24;display:flex;align-items:center;gap:4px;max-width:calc(100dvw - 12px - env(safe-area-inset-left) - env(safe-area-inset-right));overflow-x:auto;-webkit-overflow-scrolling:touch;touch-action:pan-x;overscroll-behavior-x:contain;scrollbar-width:none;padding:3px;border-radius:10px;background:rgba(16,12,8,.76);border:1px solid rgba(196,158,86,.45);font-variant-numeric:tabular-nums}
.fs-corner-bar::-webkit-scrollbar{display:none}
.fs-corner-bar > *{touch-action:pan-x}
.fs-clock{padding:0 6px;color:#ffe69e;font-size:.76rem;font-weight:800;white-space:nowrap;flex-shrink:0}
.fs-chip{display:inline-flex;align-items:center;justify-content:center;gap:3px;min-width:34px;height:32px;padding:0 8px;border-radius:7px;border:1px solid #63533a;background:rgba(30,23,16,.9);color:#f3e1bc;font-size:.76rem;font-weight:800;cursor:pointer;white-space:nowrap;touch-action:pan-x;flex-shrink:0}
.fs-chip.gold{border-color:#e5bd57;background:#3a2a10;color:#fff0ad}
.fs-chip.danger{border-color:#9e443b;background:#361613;color:#ffb4aa}

.factions-drawer{position:absolute;top:calc(48px + env(safe-area-inset-top));left:calc(8px + env(safe-area-inset-left));z-index:25;width:min(340px,calc(100dvw - 16px));max-height:min(58dvh,380px);display:grid;grid-template-rows:auto minmax(0,1fr);border-radius:12px;background:rgba(18,14,10,.96);border:1px solid #b58d46;box-shadow:0 12px 28px rgba(0,0,0,.78);overflow:hidden}
.items-bag-drawer{position:absolute;top:calc(48px + env(safe-area-inset-top));right:calc(8px + env(safe-area-inset-right));z-index:26;width:min(380px,calc(100dvw - 16px));max-height:min(74dvh,540px);display:grid;grid-template-rows:auto minmax(0,1fr);border-radius:12px;background:rgba(16,19,28,.97);border:1.5px solid #c99d4e;box-shadow:0 16px 36px rgba(0,0,0,.84);overflow:hidden;color:#f4e6c7}
.naval-compass-card{position:absolute;top:calc(52px + env(safe-area-inset-top));left:calc(10px + env(safe-area-inset-left));z-index:20;display:grid;gap:6px;padding:9px 11px;border-radius:11px;background:rgba(8,22,34,.94);border:1.2px solid rgba(110,214,240,.58);box-shadow:0 10px 24px rgba(0,0,0,.55);color:#e6f7ff;pointer-events:auto;max-width:292px}
.nc-row{display:flex;align-items:center;gap:8px}
.nc-arrow{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:999px;background:rgba(56,189,248,.18);border:1px solid rgba(125,211,252,.65);color:#ffe484;font-size:.95rem;transition:transform .4s ease}
.nc-info,.nc-tide{display:grid;gap:1px}
.nc-info b,.nc-tide b{font-size:.74rem;color:#fff2bf}
.nc-info small,.nc-tide small{font-size:.64rem;color:#a9d8ec;line-height:1.25}
.nc-tide{padding-top:4px;border-top:1px solid rgba(125,211,252,.22)}
.nc-tide.low b{color:#fde68a}
.nc-fleet-pick{padding-top:5px;border-top:1px solid rgba(125,211,252,.22);display:grid;gap:5px}
.nc-fl-lbl{font-size:.66rem;font-weight:800;color:#bae6fd;letter-spacing:.02em}
.nc-fl-btns{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.nc-fl-btns button{display:grid;gap:1px;padding:5px 4px;border-radius:7px;border:1px solid rgba(125,211,252,.32);background:rgba(12,30,46,.9);color:#d7f1ff;font-size:.67rem;font-weight:800;cursor:pointer;text-align:center}
.nc-fl-btns button small{font-size:.58rem;font-weight:600;color:#93c5fd}
.nc-fl-btns button.active{border-color:#ffd76d;background:rgba(56,38,14,.95);color:#fff2bd;box-shadow:0 0 10px rgba(255,215,109,.28)}
.nc-fl-btns button.active small{color:#fde68a}
.ibd-body{overflow:auto;padding:10px 12px;display:grid;gap:10px}
.ibd-section{display:grid;gap:6px}
.ibd-sec-title{font-size:.74rem;font-weight:800;color:#f3cb72;letter-spacing:.02em;text-transform:uppercase}
.ibd-owned-list{display:grid;gap:6px}
.ibd-owned-item{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;padding:7px 9px;border-radius:9px;border:1px solid #967238;background:rgba(36,28,17,.92);color:#fbf0d6;text-align:left;cursor:pointer}
.ibd-owned-item:hover{border-color:#ffd76d;background:rgba(56,42,21,.96)}
.ibd-ico{font-size:1.25rem}
.ibd-meta{display:grid;gap:2px}
.ibd-meta b{font-size:.78rem;color:#fff0bd}
.ibd-meta small{font-size:.69rem;color:#d6c7aa;line-height:1.3}
.ibd-use-tag{padding:4px 8px;border-radius:6px;background:#d8a33a;color:#171108;font-size:.7rem;font-weight:800}
.ibd-empty,.ibd-farm-note{margin:0;font-size:.72rem;color:#c9bba0;line-height:1.42}
.ibd-guide-list{display:grid;gap:7px}
.ibd-guide-row{padding:8px 9px;border-radius:8px;border:1px solid rgba(201,157,78,.28);background:rgba(11,14,22,.82);display:grid;gap:3px}
.ibd-guide-top{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:.78rem;color:#ffeab0}
.ibd-rate{padding:2px 6px;border-radius:999px;background:rgba(240,196,92,.16);border:1px solid rgba(240,196,92,.4);color:#f9d87c;font-size:.66rem;font-weight:700;white-space:nowrap}
.ibd-guide-desc,.ibd-guide-how{margin:0;font-size:.7rem;line-height:1.38;color:#d7ccb8}
.ibd-guide-how{color:#b9d8ff}
.fd-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:#241c13;border-bottom:1px solid #4c3e28;font-size:.82rem;color:#ffe7a3}
.fd-list{display:grid;gap:6px;padding:8px;overflow-y:auto;-webkit-overflow-scrolling:touch}
.fd-row{padding:7px 9px;border-radius:8px;background:#16110c;border:1px solid #3f3526;border-left:4px solid var(--fc);display:grid;gap:5px;font-variant-numeric:tabular-nums}
.fd-row.dead{opacity:.4}
.fd-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:.78rem}
.fd-name{display:inline-flex;align-items:center;gap:5px;color:#fff0c4}
.fd-name i{width:8px;height:8px;border-radius:50%;background:var(--fc)}
.fd-name small{color:#bca989;font-weight:400}
.fd-stats{color:#f5e6c4;white-space:nowrap}
.fd-stats b{color:#ffe28a}
.fd-actions{display:flex;gap:6px;flex-wrap:wrap}

.close-x-btn{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:8px;border:1px solid #8a6e3f;background:#2c2216;color:#ffe9b5;cursor:pointer;flex-shrink:0;touch-action:manipulation}
.close-x-btn:hover{border-color:#ffcf66;background:#403018}

.draw-offer-banner{position:absolute;left:50%;top:calc(50px + env(safe-area-inset-top));transform:translateX(-50%);z-index:26;display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 20px);padding:10px 16px;border-radius:12px;background:rgba(28,20,10,.96);border:2px solid #f5cc58;color:#fff2bd;font-size:.86rem;box-shadow:0 8px 24px #000b}
.draw-offer-btns{display:flex;gap:8px}

.touch-dock-float{position:fixed;left:calc(6px + env(safe-area-inset-left));right:calc(6px + env(safe-area-inset-right));bottom:calc(6px + env(safe-area-inset-bottom));z-index:42;display:flex;align-items:center;justify-content:center;gap:5px;flex-wrap:wrap;padding:5px 6px;border-radius:12px;background:rgba(16,12,8,.88);border:1px solid rgba(196,158,86,.55);box-shadow:0 6px 18px rgba(0,0,0,.72);pointer-events:auto}
.ratio-dock,.cmd-dock{display:flex;gap:4px;flex-wrap:wrap;justify-content:center}
.ratio-dock button,.cmd-dock button{min-width:36px;min-height:36px;padding:4px 9px;border-radius:8px;border:1px solid #5f4f36;background:#221b13;color:#f5e4be;font-size:.78rem;font-weight:800;cursor:pointer;white-space:nowrap;touch-action:manipulation;-webkit-tap-highlight-color:transparent;display:inline-flex;align-items:center;justify-content:center}
.ratio-dock button.active,.cmd-dock button.active{border-color:#f5c852;background:#4a3510;color:#fff4be;box-shadow:0 0 8px rgba(245,200,82,.4)}
.cmd-dock .dock-close{border-color:#8a443c;background:#2e1613;color:#f7b0a6}

.weather-badge{position:absolute;top:calc(6px + env(safe-area-inset-top));left:calc(6px + env(safe-area-inset-left));z-index:24;display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:9px;background:rgba(16,12,8,.84);border:1px solid color-mix(in srgb,var(--wc) 65%,#524430);color:#fff2cc;font-size:.73rem;pointer-events:none;font-variant-numeric:tabular-nums;max-width:calc(100dvw - 140px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.weather-anchor{position:absolute;top:calc(6px + env(safe-area-inset-top));left:calc(6px + env(safe-area-inset-left));z-index:45;display:grid;gap:6px;justify-items:start}
.weather-anchor .weather-badge.clickable{position:static;pointer-events:auto;cursor:pointer;transition:border-color .16s ease,box-shadow .16s ease}
.weather-anchor .weather-badge.clickable:hover{border-color:#f3d794;box-shadow:0 0 12px rgba(240,207,123,.28)}
.w-info-ico{margin-left:2px;color:#d8ae62;opacity:.88;flex-shrink:0}
.weather-popover{width:min(340px,calc(100dvw - 24px));padding:13px 15px;border-radius:11px;border:1px solid rgba(216,174,98,.55);background:linear-gradient(160deg,rgba(28,22,15,.97),rgba(15,12,9,.98));color:#f4ead6;box-shadow:0 18px 46px rgba(0,0,0,.62);display:grid;gap:8px;font-size:.78rem;line-height:1.45}
.weather-popover header{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid rgba(216,174,98,.22);padding-bottom:6px}
.weather-popover strong{color:#f5dc96;font-size:.88rem}
.weather-popover small{color:#b7a88f}
.wp-close{border:1px solid rgba(216,174,98,.28);background:transparent;color:#e6d7ba;border-radius:6px;width:24px;height:24px;display:grid;place-items:center;cursor:pointer}
.wp-summary{margin:0;color:#dfd2b9}
.wp-list{margin:0;padding-left:16px;display:grid;gap:3px;color:#f0e3c9}
.wp-tip{margin:0;padding:7px 9px;border-left:2px solid #d8ae62;background:rgba(216,174,98,.09);border-radius:0 6px 6px 0;color:#f3dfb0}
.hud-restore-pill{position:fixed;top:8px;right:10px;z-index:80;display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:99px;border:1px solid rgba(216,174,98,.55);background:rgba(18,14,10,.9);color:#f3d794;font-size:.76rem;font-weight:700;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.45)}
.hud-restore-pill:hover{background:rgba(42,32,18,.96)}
.hud-pop-backdrop{position:fixed;inset:0;z-index:65;background:transparent}
.floating-hud.slim-hud{position:relative;z-index:70;min-height:42px;padding:4px 10px;display:flex;align-items:center;justify-content:space-between;gap:8px;overflow:visible}
.slim-clusters{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.hud-cluster-wrap{position:relative}
.hud-cluster{display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 10px;border-radius:8px;border:1px solid rgba(216,174,98,.32);background:rgba(20,16,11,.9);color:#f4ead6;font-size:.76rem;cursor:pointer;white-space:nowrap;transition:border-color .15s ease,background .15s ease}
.hud-cluster:hover,.hud-cluster.active{border-color:#f0cf7b;background:rgba(46,35,20,.95)}
.day-clock-pill{gap:4px}
.day-clock-pill.collapsed{padding:0 8px}
.day-clock-pill.moonless{border-color:#a855f7;background:rgba(88,28,135,.52);color:#f3e8ff}
.day-clock-pill.moonless small{color:#e9d5ff;font-weight:800}
.cal-clock-inline{cursor:pointer;color:#fde68a}
.cal-clock-inline.moonless{color:#e9d5ff;font-weight:800}
.clock-digits{font-variant-numeric:tabular-nums;display:inline-block;min-width:38px;text-align:center}
.hud-cluster.subtle{border-color:rgba(216,174,98,.18);color:#c7b89e}
.hud-cluster small{color:#ad9f88;font-size:.69rem}
.hud-cluster .c-info{color:#d8ae62;opacity:.8}
.trend-tag{font-size:.71rem;font-weight:800;font-variant-numeric:tabular-nums}
.trend-tag.up,.up{color:#7ee0a4}
.trend-tag.down,.down{color:#f4928a}
.hud-pop{position:absolute;top:calc(100% + 6px);left:0;z-index:75}
.hud-pop.wide{width:min(380px,calc(100dvw - 24px))}
.pop-kv{display:grid;grid-template-columns:1fr auto;gap:5px 12px;font-size:.77rem}
.pop-kv span{color:#bfb096}
.pop-section-lbl{font-size:.68rem;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:#d8ae62;margin-top:2px}
.pop-unit-grid{display:grid;gap:5px}
.pu-row{display:grid;grid-template-columns:22px 1fr auto auto;align-items:center;gap:8px;padding:4px 7px;border-radius:7px;background:rgba(255,255,255,.03);border:1px solid rgba(216,174,98,.14);font-size:.75rem}
.pu-row em{font-style:normal;font-weight:700;font-size:.71rem;min-width:54px;text-align:right}
.pop-outposts{display:flex;flex-wrap:wrap;gap:5px}
.op-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:6px;border:1px solid rgba(216,174,98,.22);background:rgba(255,255,255,.03);font-size:.72rem;color:#eadcc2}
.convoy-recall-pop{position:absolute;transform:translate(-50%,-100%);z-index:55;display:inline-flex;align-items:center;gap:4px;padding:4px 5px;border-radius:9px;border:1px solid rgba(240,207,123,.75);background:rgba(20,15,10,.95);box-shadow:0 8px 24px rgba(0,0,0,.6);white-space:nowrap}
.recall-btn{height:28px;padding:0 10px;border:0;border-radius:6px;background:linear-gradient(135deg,#f0d18d,#c99340);color:#21170a;font-size:.75rem;font-weight:800;cursor:pointer}
.recall-btn:disabled{background:rgba(120,105,88,.35);color:#c7b89e;cursor:not-allowed}
.recall-x{width:24px;height:28px;border:1px solid rgba(216,174,98,.3);border-radius:6px;background:transparent;color:#e6d7ba;font-size:.9rem;line-height:1;cursor:pointer}
.cal-tag{font-weight:900}
.w-sep{opacity:.5}
.sea-tag{padding:1px 5px;border-radius:5px;background:#12384f;border:1px solid #5cd6ff;color:#b8f0ff;font-size:.66rem;font-weight:800}
.weather-badge b{color:var(--wc)}
.weather-badge small{color:#c9b898;font-weight:800}
.cmd-toast-bar{position:absolute;left:calc(6px + env(safe-area-inset-left));top:calc(36px + env(safe-area-inset-top));z-index:23;max-width:min(320px,calc(100dvw - 16px));padding:3px 10px;border-radius:8px;background:rgba(20,15,9,.86);border:1px solid rgba(240,194,89,.6);color:#fff0b8;font-size:.7rem;font-weight:700;text-align:left;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nic-fog{margin:0;font-size:.72rem;color:#c5d4e2;line-height:1.35}
.nic-intel{margin:0;font-size:.72rem;color:#ffbe4f;font-weight:800}
.ambush-cmd-card{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:43;width:min(380px,calc(100dvw - 16px));padding:9px 10px;border-radius:12px;background:rgba(16,24,18,.96);border:1.5px solid #74f5a8;box-shadow:0 10px 26px rgba(0,0,0,.82);display:grid;gap:7px;pointer-events:auto}
.ac-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:.8rem;color:#b8ffd2}
.ac-btns{display:grid;gap:5px}
.ac-btns button{min-height:36px;padding:6px 10px;border-radius:8px;border:1px solid #597a63;background:#1a2e22;color:#e6ffef;font-size:.78rem;font-weight:800;cursor:pointer;touch-action:manipulation;text-align:left}
.ac-btns .ac-strike{border-color:#d98a3b;background:#3b2310;color:#ffe69e}
.ac-btns .ac-strike.hot{border-color:#ff7b36;background:linear-gradient(90deg,#8c2a14,#5c190a);color:#fff2bd;box-shadow:0 0 12px rgba(255,123,54,.5)}

.f-pill.dead{opacity:.36}
.f-pill>i{width:7px;height:7px;border-radius:50%;background:var(--fc);flex-shrink:0}
.f-name{color:#f8e6bd;overflow:hidden;text-overflow:ellipsis;width:96px;flex-shrink:0}
.f-name small{color:#bca989;font-weight:400}
.f-num{display:inline-flex;align-items:center;justify-content:flex-end;gap:2px;color:#fff;font-weight:800;font-variant-numeric:tabular-nums;flex-shrink:0}
.f-cities{min-width:38px}
.f-troops{min-width:56px}
.f-regen{color:#ffe28a;font-weight:800;min-width:58px;text-align:right;font-variant-numeric:tabular-nums;flex-shrink:0}
.f-grain{display:inline-flex;align-items:center;gap:2px;font-weight:800;font-size:.76rem;padding:1px 5px;border-radius:5px;background:rgba(20,30,18,.82);border:1px solid rgba(130,180,95,.38);font-variant-numeric:tabular-nums;flex-shrink:0}
.f-grain small{font-size:.66rem;opacity:.9;margin-left:1px}
.w-grain{display:inline-flex;align-items:center;gap:2px;font-weight:800;white-space:nowrap}
.w-grain small{font-size:.66rem;opacity:.92}
.nic-terrain{padding:5px 7px;border-radius:7px;background:rgba(30,24,16,.88);border:1px solid #4c3e2a;display:grid;gap:2px}
.nic-firepower{padding:5px 7px;border-radius:7px;background:rgba(46,24,12,.9);border:1px solid #b56835;display:grid;gap:2px}
.nic-fp-row{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:.73rem;color:#ffdca3}
.nic-fp-rate{padding:1px 6px;border-radius:999px;background:#4a250d;border:1px solid #ff9e4a;color:#fff0b8;font-size:.69rem;font-weight:800;white-space:nowrap}
.nic-fp-desc{margin:0;font-size:.68rem;line-height:1.3;color:#f5d5b5}
.nic-t-row{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:.73rem;color:#ffe6a3}
.nic-grain{color:#9cf7b8;font-weight:800;font-size:.71rem;white-space:nowrap}
.nic-econ-box{margin:6px 0;padding:7px 9px;border-radius:8px;background:rgba(234,179,8,.08);border:1px solid rgba(234,179,8,.28);display:grid;gap:4px;font-size:.73rem;color:#f4e6c4}
.nic-econ-line{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px}
.nic-garr-bonus{color:#86efac;font-weight:800}
.nic-supply-btn{margin-top:3px;height:30px;padding:0 10px;border-radius:7px;border:1px solid #facc15;background:linear-gradient(135deg,#eab308,#ca8a04);color:#1a1205;font-size:.74rem;font-weight:800;cursor:pointer;justify-self:start}
.nic-supply-btn:hover{filter:brightness(1.08)}
.nic-supply-btn:disabled{opacity:.42;cursor:not-allowed;filter:none}
.nic-pop-box{margin:4px 0 2px;padding:6px 8px;border-radius:8px;background:rgba(16,25,40,.68);border:1px solid rgba(74,214,161,.26);display:grid;gap:3px}
.nic-zone-pill{padding:1px 7px;border-radius:999px;font-size:.66rem;font-weight:800;border:1px solid transparent}
.nic-zone-pill.rear{background:rgba(46,160,118,.22);border-color:rgba(74,214,161,.45);color:#86efac}
.nic-zone-pill.res{background:rgba(59,130,246,.2);border-color:rgba(96,165,250,.45);color:#93c5fd}
.nic-zone-pill.front{background:rgba(204,63,50,.22);border-color:rgba(248,113,113,.45);color:#fca5a5}
.nic-mig-tag{color:#86efac;font-weight:700;font-size:.7rem}
.nic-paused-tag{color:#fcd34d;font-weight:700;font-size:.7rem}
.nic-action-row{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}
.nic-rec-btn{background:linear-gradient(135deg,#2563eb,#1d4ed8);border-color:#93c5fd;color:#eff6ff}
.nic-rec-btn.paused{background:linear-gradient(135deg,#b45309,#92400e);border-color:#fcd34d;color:#fef3c7}
.nic-demob-btn{background:linear-gradient(135deg,#15803d,#166534);border-color:#86efac;color:#ecfdf5}
.nic-req-btn{background:linear-gradient(135deg,#0284c7,#0369a1);border-color:#7dd3fc;color:#f0f9ff}

.req-supply-backdrop{position:fixed;inset:0;z-index:85;background:rgba(6,10,18,.84);display:grid;place-items:center;padding:14px}
.req-supply-modal{width:min(640px,96vw);max-height:84vh;display:flex;flex-direction:column;gap:10px;padding:16px 18px;border-radius:14px;background:linear-gradient(175deg,rgba(20,28,44,.98),rgba(11,16,28,.98));border:1px solid rgba(230,184,92,.48);box-shadow:0 20px 52px rgba(0,0,0,.68);color:#f7eedb}
.rsm-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.rsm-eyebrow{display:block;font-size:.7rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#7dd3fc}
.rsm-head h3{margin:2px 0 0;font-size:1.05rem;color:#fde68a;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.rsm-head h3 small{font-size:.78rem;color:#cbd5e1;font-weight:700}
.rsm-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.rsm-sorts{display:flex;gap:5px;flex-wrap:wrap}
.rsm-sorts button{height:28px;padding:0 10px;border-radius:8px;border:1px solid rgba(230,184,92,.25);background:rgba(15,23,42,.82);color:#cbd5e1;font-size:.74rem;font-weight:700;cursor:pointer}
.rsm-sorts button.active{border-color:#f0c45c;background:rgba(230,184,92,.18);color:#fde68a}
.rsm-quick-best{height:30px;padding:0 12px;border-radius:8px;border:1px solid #7dd3fc;background:linear-gradient(135deg,#0284c7,#0369a1);color:#f0f9ff;font-size:.75rem;font-weight:800;cursor:pointer}
.rsm-quick-best:hover{filter:brightness(1.1)}
.rsm-quick-best:disabled{opacity:.45;cursor:not-allowed}
.rsm-list{overflow-y:auto;display:grid;gap:7px;padding-right:4px}
.rsm-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border-radius:10px;background:rgba(15,22,36,.84);border:1px solid rgba(230,184,92,.2);transition:border-color .15s}
.rsm-row:hover{border-color:rgba(125,211,252,.5)}
.rsm-row.sent{border-color:rgba(74,214,161,.55);background:rgba(18,36,34,.75)}
.rsm-info{display:grid;gap:4px;min-width:0}
.rsm-row-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.rsm-row-top b{font-size:.86rem;color:#fbf3e0}
.rsm-sent-badge{font-size:.68rem;font-weight:800;color:#86efac;background:rgba(21,128,61,.26);border:1px solid rgba(134,239,172,.4);padding:1px 6px;border-radius:999px}
.rsm-meta{display:flex;gap:10px;flex-wrap:wrap;font-size:.74rem;color:#cbd5e1}
.rsm-meta b{color:#fde68a}
.rsm-acts{display:flex;gap:5px;flex-shrink:0}
.rsm-acts button{height:30px;min-width:44px;padding:0 8px;border-radius:7px;border:1px solid rgba(230,184,92,.35);background:rgba(24,34,54,.92);color:#f7eedb;font-size:.74rem;font-weight:800;cursor:pointer}
.rsm-acts button:hover{border-color:#f0c45c;background:rgba(230,184,92,.2)}
.rsm-acts button.primary{border-color:#facc15;background:linear-gradient(135deg,#eab308,#ca8a04);color:#1a1205}
.rsm-acts button:disabled{opacity:.38;cursor:not-allowed}
.nic-pros,.nic-cons{margin:0;font-size:.68rem;line-height:1.28}
.nic-pros{color:#a8f7c0}
.nic-cons{color:#ffb8a8}
.mini-b{padding:1px 4px;border-radius:4px;background:#322611;border:1px solid #8a6b32;color:#ffe494;font-size:.66rem;font-weight:700;font-variant-numeric:tabular-nums}
.mini-b.g{background:#153020;border-color:#4b9968;color:#9ef5bc}
.mini-b.c{background:#122938;border-color:#4588b3;color:#9ce0ff}
.mini-b.l{background:#231b36;border-color:#7255a8;color:#d6c2ff}
.mini-b.y{background:#402d0d;border-color:#e8b343;color:#fff099;min-width:38px;text-align:center}
.item-btn{padding:2px 7px;border-radius:6px;border:1px solid #f0c259;background:#45300d;color:#fff2b8;font-size:.76rem;cursor:pointer;line-height:1.2}
.item-btn:hover:not(:disabled){background:#614412}
.item-btn:disabled{opacity:.7;cursor:default}
.eng-btn{padding:1px 5px;border-radius:5px;border:1px solid #6f8f5c;background:#1f301b;color:#d8f5c4;font-size:.74rem;cursor:pointer;line-height:1.2}
.eng-btn:hover{border-color:#b4e88e;background:#2c4526}
.eng-btn.cannon-btn{border-color:#b87638;background:#362211;color:#ffe299}
.eng-btn.cannon-btn:hover{border-color:#ffbe55;background:#4d2f14}
.biome-pill{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 8px;border-radius:8px;background:rgba(24,34,22,.92);border:1px solid #597a4f;color:#d6f0c8;font-size:.72rem;font-weight:700;white-space:nowrap}
.surr-ico{display:inline-flex;align-items:center;gap:3px;padding:3px 6px;border:1px solid #8c453c;border-radius:6px;background:#2b1512;color:#f7b1a6;cursor:pointer;font-size:.74rem}

.hud-controls{display:flex;align-items:center;gap:4px;flex-shrink:0;pointer-events:auto;flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;touch-action:pan-x;overscroll-behavior-x:contain;scrollbar-width:none}
.hud-controls::-webkit-scrollbar{display:none}
.hud-controls > *{touch-action:pan-x;flex-shrink:0}
.clock-pill{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;min-width:74px;padding:0 8px;border-radius:8px;background:rgba(24,19,13,.92);border:1px solid #6b5838;color:#ffe69e;font-size:.78rem;font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums}
.zoom-group{display:inline-flex;align-items:center;gap:2px}
.z-step{min-width:26px;padding:0 6px;font-weight:900;font-size:.9rem}
.z-step:disabled,.fs-chip:disabled{opacity:.42;cursor:default}
.zoom-btn{min-width:60px;font-variant-numeric:tabular-nums}
.ctrl-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;min-width:32px;padding:0 8px;border:1px solid #63543a;border-radius:8px;background:rgba(28,22,16,.92);color:#ecd9b3;font-size:.73rem;font-weight:700;cursor:pointer;white-space:nowrap;touch-action:manipulation}
.ctrl-btn:hover{border-color:#e5bd57;color:#fff4cc}
.ctrl-btn.gold{border-color:#d4ab48;background:#35270f;color:#ffeba6}
.ctrl-btn.danger{border-color:#8a443c;color:#f2a69c}

.stage-banner{position:absolute;left:50%;top:calc(52px + env(safe-area-inset-top));transform:translateX(-50%);z-index:18;padding:6px 16px;border:1px solid #e8c36b;border-radius:999px;background:rgba(24,18,10,.92);color:#ffe69e;font:800 .86rem "Segoe UI",Inter,system-ui,sans-serif;pointer-events:none;white-space:nowrap;max-width:calc(100dvw - 24px);overflow:hidden;text-overflow:ellipsis}
.node-intel-card{position:absolute;left:calc(8px + env(safe-area-inset-left));bottom:calc(54px + env(safe-area-inset-bottom));z-index:23;width:min(315px,calc(100dvw - 16px));padding:8px 10px;border-radius:10px;border:1px solid color-mix(in srgb,var(--nc) 65%,#6b593a);border-left:4px solid var(--nc);background:rgba(16,12,8,.94);display:grid;gap:6px;pointer-events:auto;font-variant-numeric:tabular-nums;box-shadow:0 6px 18px rgba(0,0,0,.72)}
.nic-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:.78rem;color:#fff0c4}
.nic-title{display:grid;min-width:0;flex:1}
.nic-title b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nic-title small{color:#c9b896;font-size:.68rem}
.nic-wall{color:#9cf2c0;font-weight:800;white-space:nowrap}
.nic-tr{color:#ffe594;font-weight:800;white-space:nowrap}
.nic-gen{display:grid;gap:3px;padding-top:5px;border-top:1px solid #3d3324}
.nic-g-row{display:flex;justify-content:space-between;align-items:center;font-size:.74rem;color:#ffe699}
.nic-g-row small{color:#a8f5c4;font-weight:800}
.nic-hpbar{height:5px;border-radius:999px;background:#2a2118;overflow:hidden}
.nic-hpbar i{display:block;height:100%;background:linear-gradient(90deg,#52e088,#ffe066)}
.nic-hpbar i.rec{background:#c57aff}
.nic-ally,.nic-enemy{margin:0;font-size:.69rem;line-height:1.3}
.nic-ally{color:#b8f7cd}
.nic-enemy{color:#ffbfb3}

.help-overlay{position:absolute;inset:0;z-index:30;background:#0a0806e0;display:grid;place-items:center;padding:12px}
.help-card{width:min(960px,100%);max-height:90dvh;overflow:auto;-webkit-overflow-scrolling:touch;display:grid;gap:12px;padding:16px 18px;border:1px solid #a88645;border-radius:14px;background:#1a1510}
.history-modal{width:min(720px,100%)}
.help-card>header{display:flex;justify-content:space-between;align-items:center;gap:8px}
.help-card h3{margin:0;color:#f6e2b5;font:800 1.05rem "Segoe UI",Inter,system-ui,sans-serif}
.help-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.help-cols section{padding:12px;border:1px solid #4c402d;border-radius:12px;background:#13100c;display:grid;gap:6px}
.help-cols h4{margin:0;color:#eed291;font-size:.88rem}
.help-cols p{margin:0;font-size:.76rem;color:#9cf2bc}
.active-binds{display:flex;flex-wrap:wrap;gap:5px;font-size:.74rem;color:#d6c8ad}
.active-binds span{padding:3px 7px;border-radius:6px;background:#1e1812;border:1px solid #443928}
.help-traits{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;padding:10px;border-radius:10px;background:#211a12;border:1px solid #594932;font-size:.76rem;color:#e6d8bc}
.help-traits b{color:#f5d98e}
.help-codex{margin-top:10px;display:grid;gap:8px}
.codex-box{padding:9px 11px;border-radius:9px;background:rgba(255,255,255,0.035);border:1px solid rgba(230,184,92,0.25)}
.codex-box h4{margin:0 0 6px;font-size:.82rem;color:#f6dc9b}
.codex-box ul{margin:0;padding-left:16px;display:grid;gap:4px;font-size:.75rem;line-height:1.48;color:#e4d8c0}
.codex-box code{padding:1px 4px;border-radius:4px;background:rgba(230,184,92,0.16);color:#fde68a;font-size:.72rem}
.battle-feed-list{display:grid;gap:6px;max-height:60dvh;overflow:auto}
.battle-feed-list p{margin:0;padding:7px 10px;border-radius:8px;background:#14100c;border-left:3px solid #d4aa5a;color:#e6d6b5;font-size:.8rem}
.battle-feed-list small{color:#a89678;margin-right:8px;font-weight:700}
.empty-msg{color:#9c8d74}
kbd{display:inline-block;padding:1px 6px;margin:0 1px;border:1px solid #7d6842;border-bottom-width:2px;border-radius:5px;background:#2a2217;color:#ffebb3;font:700 .7rem monospace}

.conquest-fullscreen, .conquest-fullscreen canvas {
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  overscroll-behavior: none;
}

@media (pointer: coarse) {
  .ctrl-btn, .recall-btn {
    min-height: 40px;
    min-width: 40px;
    touch-action: pan-x;
  }
  .fs-chip, .touch-dock button {
    min-height: 40px;
    min-width: 40px;
    touch-action: pan-x;
  }
}

/* Mobile landscape & low-height (< 550px) compact HUD + safe canvas fit-to-view */
.conquest-canvas.safe-top-hud {
  top: calc(38px + env(safe-area-inset-top));
  height: calc(100% - 38px - env(safe-area-inset-top));
}
.conquest-canvas.safe-bot-dock {
  bottom: calc(46px + env(safe-area-inset-bottom));
  height: calc(100% - 46px - env(safe-area-inset-bottom));
}
.conquest-canvas.safe-top-hud.safe-bot-dock {
  top: calc(38px + env(safe-area-inset-top));
  bottom: calc(46px + env(safe-area-inset-bottom));
  height: calc(100% - 84px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
}

.fs-corner-bar.collapsed {
  background: rgba(16, 12, 8, 0.58);
  padding: 2px;
}

.conquest-fullscreen.mobile-compact {
  position: fixed;
  inset: 0;
  width: 100dvw;
  height: 100dvh;
  overflow: hidden;
}
.conquest-fullscreen.mobile-compact .conquest-canvas {
  object-fit: fill;
}
.conquest-fullscreen.mobile-compact .weather-anchor {
  top: calc(3px + env(safe-area-inset-top));
  left: max(6px, env(safe-area-inset-left));
}
.conquest-fullscreen.mobile-compact .weather-badge {
  padding: 1px 6px;
  font-size: 0.62rem;
  gap: 3px;
  height: 24px;
  background: rgba(14, 11, 8, 0.86);
  backdrop-filter: none;
  max-width: calc(44dvw - 28px);
}
.weather-row {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.weather-toggle-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  border-radius: 7px;
  border: 1px solid rgba(216, 174, 98, 0.45);
  background: rgba(16, 12, 8, 0.76);
  color: #f3d794;
  font-size: 0.62rem;
  font-weight: 800;
  cursor: pointer;
  touch-action: manipulation;
  flex-shrink: 0;
}
.weather-toggle-btn.restore {
  padding: 0 8px;
}
.supply-pick-banner {
  position: absolute;
  top: calc(44px + env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  z-index: 48;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(74, 222, 128, 0.7);
  background: rgba(12, 22, 14, 0.92);
  color: #dcfce7;
  font-size: 0.78rem;
  font-weight: 700;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
  pointer-events: auto;
  max-width: 92vw;
}
.supply-pick-banner span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.spb-cancel {
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid rgba(248, 113, 113, 0.65);
  background: rgba(153, 27, 27, 0.78);
  color: #fee2e2;
  font-size: 0.72rem;
  font-weight: 800;
  cursor: pointer;
  flex-shrink: 0;
  touch-action: manipulation;
}
.conquest-fullscreen.mobile-compact .supply-pick-banner {
  top: calc(30px + env(safe-area-inset-top));
  padding: 4px 10px;
  font-size: 0.68rem;
  gap: 8px;
}
.conquest-fullscreen.mobile-compact .spb-cancel {
  padding: 2px 8px;
  font-size: 0.64rem;
}
.conquest-fullscreen.mobile-compact .fs-corner-bar {
  top: calc(3px + env(safe-area-inset-top));
  right: max(6px, env(safe-area-inset-right));
  padding: 2px;
  gap: 3px;
  background: rgba(14, 11, 8, 0.84);
  backdrop-filter: none;
  max-width: calc(52dvw - 8px);
}
.conquest-fullscreen.mobile-compact .fs-chip {
  min-width: 32px;
  min-height: 30px;
  height: 30px;
  padding: 0 6px;
  font-size: 0.69rem;
  background: rgba(28, 22, 15, 0.8);
}
.conquest-fullscreen.mobile-compact .fs-clock {
  font-size: 0.68rem;
  padding: 0 4px;
}
.conquest-fullscreen.mobile-compact .touch-dock-float {
  left: max(6px, env(safe-area-inset-left));
  right: max(6px, env(safe-area-inset-right));
  bottom: max(3px, env(safe-area-inset-bottom));
  flex-wrap: nowrap;
  justify-content: flex-start;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  padding: 3px 5px;
  gap: 4px;
  background: rgba(14, 11, 8, 0.86);
  backdrop-filter: none;
}
.conquest-fullscreen.mobile-compact .touch-dock-float::-webkit-scrollbar {
  display: none;
}
.conquest-fullscreen.mobile-compact .ratio-dock,
.conquest-fullscreen.mobile-compact .cmd-dock {
  flex-wrap: nowrap;
  flex-shrink: 0;
  gap: 3px;
}
.conquest-fullscreen.mobile-compact .ratio-dock button,
.conquest-fullscreen.mobile-compact .cmd-dock button {
  min-width: 34px;
  min-height: 34px;
  height: 34px;
  padding: 2px 7px;
  font-size: 0.7rem;
  background: rgba(32, 25, 17, 0.85);
}
.conquest-fullscreen.mobile-compact .cmd-toast-bar {
  top: calc(36px + env(safe-area-inset-top));
  font-size: 0.66rem;
}
.conquest-fullscreen.mobile-compact .node-intel-card {
  bottom: calc(48px + env(safe-area-inset-bottom));
}
.net-reconnect-banner {
  position: absolute;
  left: 50%;
  top: calc(44px + env(safe-area-inset-top));
  transform: translateX(-50%);
  z-index: 60;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid rgba(251, 191, 36, 0.72);
  background: rgba(28, 18, 8, 0.92);
  color: #fde68a;
  font-size: 0.78rem;
  font-weight: 800;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.65);
  pointer-events: none;
  white-space: nowrap;
}
.net-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #f59e0b;
  box-shadow: 0 0 8px #f59e0b;
  animation: net-pulse 1s ease-in-out infinite;
}
@keyframes net-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.35; transform: scale(0.75); }
}

/* === MINIMAP CHIẾN SỰ === */
.battle-minimap {
  position: absolute;
  right: max(10px, env(safe-area-inset-right));
  bottom: max(12px, env(safe-area-inset-bottom));
  z-index: 36;
  width: 224px;
  border-radius: 10px;
  border: 1.5px solid rgba(218, 178, 102, 0.72);
  background: rgba(16, 12, 8, 0.9);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.65);
  overflow: hidden;
  user-select: none;
}
.conquest-fullscreen.mobile-compact .battle-minimap {
  width: 158px;
  bottom: calc(50px + env(safe-area-inset-bottom));
}
.mm-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 3px 8px;
  background: rgba(34, 24, 14, 0.92);
  border-bottom: 1px solid rgba(218, 178, 102, 0.35);
  font-size: 0.68rem;
  font-weight: 800;
  color: #f4dfae;
}
.mm-hide-btn {
  border: none;
  background: transparent;
  color: #d7c39a;
  cursor: pointer;
  font-size: 0.72rem;
  padding: 0 3px;
}
.mm-hide-btn:hover { color: #fff; }
.mm-canvas {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  cursor: crosshair;
  touch-action: none;
}
.mm-restore-pill {
  position: absolute;
  right: max(10px, env(safe-area-inset-right));
  bottom: max(12px, env(safe-area-inset-bottom));
  z-index: 36;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(234, 179, 8, 0.7);
  background: rgba(20, 14, 9, 0.88);
  color: #fde68a;
  font-size: 0.74rem;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
}
.conquest-fullscreen.mobile-compact .mm-restore-pill {
  bottom: calc(50px + env(safe-area-inset-bottom));
}

/* === HIỆU ỨNG KẾT THÚC TRẬN (VICTORY / DEFEAT CINEMATIC) === */
.match-end-overlay {
  position: absolute;
  inset: 0;
  z-index: 95;
  display: grid;
  place-items: center;
  padding: 20px;
}
.meo-backdrop {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at center, rgba(16, 11, 6, 0.35), rgba(8, 5, 3, 0.82));
  animation: meo-fade 0.45s ease-out both;
}
.match-end-overlay.victory .meo-backdrop {
  background: radial-gradient(circle at center, rgba(120, 74, 14, 0.28), rgba(10, 7, 4, 0.8));
}
.match-end-overlay.defeat .meo-backdrop {
  background: radial-gradient(circle at center, rgba(110, 16, 16, 0.34), rgba(10, 4, 4, 0.86));
}
.meo-card {
  position: relative;
  z-index: 2;
  min-width: min(460px, 90vw);
  padding: 30px 36px 26px;
  border-radius: 16px;
  border: 2px solid rgba(235, 194, 108, 0.78);
  background: linear-gradient(165deg, rgba(44, 30, 16, 0.94), rgba(18, 12, 8, 0.96));
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.82), inset 0 0 28px rgba(245, 198, 92, 0.16);
  text-align: center;
  overflow: hidden;
  animation: meo-pop 0.52s cubic-bezier(0.2, 0.9, 0.25, 1.05) both;
}
.match-end-overlay.defeat .meo-card {
  border-color: rgba(235, 86, 72, 0.72);
  background: linear-gradient(165deg, rgba(48, 16, 14, 0.95), rgba(16, 8, 8, 0.97));
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.85), inset 0 0 28px rgba(220, 58, 48, 0.18);
}
.meo-burst {
  position: absolute;
  left: 50%;
  top: 40%;
  width: 260px;
  height: 260px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 224, 118, 0.28), transparent 68%);
  pointer-events: none;
  animation: meo-pulse 2.2s ease-in-out infinite;
}
.match-end-overlay.defeat .meo-burst {
  background: radial-gradient(circle, rgba(239, 68, 68, 0.24), transparent 68%);
}
.meo-seal {
  display: inline-block;
  padding: 4px 14px;
  margin-bottom: 10px;
  border: 1.5px solid #e6be68;
  border-radius: 4px;
  font-family: 'Noto Serif', 'Times New Roman', Georgia, serif;
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  color: #fde68a;
  background: rgba(145, 34, 24, 0.78);
  animation: meo-stamp 0.4s 0.15s cubic-bezier(0.2, 1.2, 0.3, 1) both;
}
.match-end-overlay.defeat .meo-seal {
  border-color: #f87171;
  color: #fecaca;
  background: rgba(90, 18, 18, 0.85);
}
.meo-title {
  margin: 0;
  font-family: 'Noto Serif', 'Times New Roman', Georgia, serif;
  font-size: clamp(2rem, 5vw, 3.1rem);
  font-weight: 900;
  letter-spacing: 0.08em;
  color: #fff2c2;
  text-shadow: 0 4px 18px rgba(245, 180, 48, 0.55), 0 2px 4px rgba(0, 0, 0, 0.9);
}
.match-end-overlay.defeat .meo-title {
  color: #fca5a5;
  text-shadow: 0 4px 18px rgba(220, 38, 38, 0.5), 0 2px 4px rgba(0, 0, 0, 0.9);
}
.meo-sub {
  margin: 10px 0 20px;
  font-size: 0.98rem;
  color: #e9dcc0;
  font-weight: 700;
}
.meo-btn {
  padding: 10px 24px;
  border-radius: 10px;
  border: 1.5px solid #f2cc72;
  background: linear-gradient(135deg, #c28524, #9b5b14);
  color: #fff8e4;
  font-weight: 800;
  font-size: 0.92rem;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
}
.match-end-overlay.defeat .meo-btn {
  border-color: #f87171;
  background: linear-gradient(135deg, #991b1b, #6b1414);
}
.meo-btn:hover { filter: brightness(1.12); }

@keyframes meo-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes meo-pop {
  from { opacity: 0; transform: scale(0.84) translateY(16px); }
  to { opacity: 1; transform: scale(1) translateY(0); }
}
@keyframes meo-stamp {
  from { opacity: 0; transform: scale(1.7); }
  to { opacity: 1; transform: scale(1); }
}
@keyframes meo-pulse {
  0%, 100% { transform: translate(-50%, -50%) scale(0.95); opacity: 0.7; }
  50% { transform: translate(-50%, -50%) scale(1.18); opacity: 1; }
}
.end-cinematic-enter-active { transition: opacity 0.35s ease; }
.end-cinematic-leave-active { transition: opacity 0.25s ease; }
.end-cinematic-enter-from, .end-cinematic-leave-to { opacity: 0; }

.bc-badge{margin-left:2px;padding:0 4px;border-radius:99px;background:#dc2626;color:#fff;font-size:10px;font-weight:900}
.battle-chat-box{position:fixed;right:12px;bottom:68px;z-index:9999;width:min(275px,calc(100vw - 24px));max-height:290px;display:grid;grid-template-rows:auto 1fr auto auto;gap:6px;padding:9px;border-radius:3px 10px 3px 10px;border:1px solid rgba(230,184,92,.55);background:rgba(14,19,30,.95);color:#f7f0e2;box-shadow:0 12px 32px rgba(0,0,0,.62);touch-action:pan-y}
.bcb-head{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#fce6a8;border-bottom:1px solid rgba(230,184,92,.22);padding-bottom:5px}
.bcb-close{border:0;background:transparent;color:#b4bece;font-size:16px;cursor:pointer;line-height:1}
.bcb-list{overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain;max-height:130px;display:grid;gap:4px;font-size:11.5px;line-height:1.35}
.bcb-empty{color:#94a3b8;font-style:italic;font-size:11px}
.bcb-msg{padding:4px 7px;border-radius:6px;background:rgba(255,255,255,.04);word-break:break-word;user-select:text;-webkit-user-select:text}
.bcb-msg.mine{background:rgba(230,184,92,.14)}
.bcb-msg b{color:#fce6a8}
.bcb-quick{display:flex;gap:4px;flex-wrap:wrap}
.bcb-quick button{padding:3px 7px;border-radius:99px;border:1px solid rgba(230,184,92,.32);background:rgba(255,255,255,.05);color:#e5d8bc;font-size:10.5px;cursor:pointer;touch-action:manipulation}
.bcb-quick button:hover{border-color:#e6b85c;color:#fff}
.bcb-form{display:flex;gap:5px}
.bcb-form input{flex:1;min-width:0;height:30px;padding:0 8px;border-radius:6px;border:1px solid rgba(230,184,92,.35);background:rgba(8,11,18,.85);color:#f7f0e2;font-size:11.5px;user-select:text;-webkit-user-select:text;touch-action:manipulation}
.bcb-form button{padding:0 10px;border-radius:6px;border:1px solid #e6b85c;background:linear-gradient(120deg,#c93b2b,#d48224);color:#fff;font-size:11px;font-weight:800;cursor:pointer;touch-action:manipulation}
.bcb-form button:disabled{opacity:.45;cursor:not-allowed}
</style>
