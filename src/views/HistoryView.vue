<script setup>
import { computed, onMounted, ref } from 'vue';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  History,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  X,
  Zap,
} from '@lucide/vue';
import api, { apiError } from '../api/axios.js';
import { CAMPAIGN_STAGE_BY_ID } from '../data/campaign.data.js';
import { POINTS_PER_BONUS_STAR, getRankTier } from '../data/rank.data.js';
import { useAuthStore } from '../stores/auth.store.js';
import { i18nState, t } from '../i18n/index.js';
import { localizeParticipant, localizeWeather } from '../i18n/geo.js';
import LoadingState from '../components/LoadingState.vue';
import UserAvatar from '../components/UserAvatar.vue';
import RankBadge from '../components/icons/RankBadge.vue';

const emit = defineEmits(['back']);
const auth = useAuthStore();

const activeTab = ref('WORLD'); // 'WORLD' | 'HISTORY'
const worldTab = ref('topRank'); // 'topRank' | 'topKills' | 'fastestCapture' | 'topStrategist'
const modeFilter = ref('');
const loading = ref(false);
const error = ref('');

// Dữ liệu BXH Thế Giới & Rank cá nhân
const worldData = ref({
  topRank: [],
  topKills: [],
  fastestCapture: [],
  topStrategist: [],
  myRank: null,
});
const myRankDetail = ref(null);

// Dữ liệu Lịch sử đấu
const historyItems = ref([]);
const page = ref(1);
const total = ref(0);
const hasMore = ref(false);
const LIMIT = 20;

// Modal chi tiết trận đấu
const selectedMatch = ref(null);
const loadingDetail = ref(false);
const detailError = ref('');

const activeWorldRows = computed(() => worldData.value[worldTab.value] || []);

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}${t('histExtra.minUnit')}${String(r).padStart(2, '0')}s`;
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString(i18nState.locale === 'en' ? 'en-US' : 'vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function isRankedMatch(item) {
  return item?.mode === 'multiplayer' && Boolean(item?.matchSummary?.is_ranked);
}

// Chỉ hiển thị nhãn BOT ở chế độ Cốt Truyện hoặc Đấu Luyện (SOLO_BOT). Trong Chiến Dịch Tự Do / Rank, Bot ẩn danh như người chơi thật!
function shouldRevealBot(match) {
  if (!match) return false;
  if (match.stageId) return true;
  const sum = match.matchSummary || {};
  return sum.world_mode === 'SOLO_BOT' || sum.is_training === true || match.mode === 'training';
}

function displayParticipantName(rawName, match) {
  const loc = localizeParticipant(rawName);
  if (shouldRevealBot(match)) return loc;
  return String(loc || '')
    .replace(/\s*\((?:AI|Bot|Low|Medium|High|Extra High)\)\s*$/i, '')
    .trim() || loc;
}

function stageLabel(item) {
  if (item.mode === 'multiplayer') {
    const sum = item.matchSummary || {};
    if (sum.is_ranked) {
      return sum.queue_mode === 'team' || (item.teamSize || 0) > 2
        ? t('histExtra.rankedTeam', { n: item.teamSize || 2 })
        : t('histExtra.rankedSolo');
    }
    return sum.room_code ? t('histExtra.pkRoom', { code: sum.room_code }) : t('history.modeMultiplayer');
  }
  if (item.stageId && CAMPAIGN_STAGE_BY_ID[item.stageId]) {
    const st = CAMPAIGN_STAGE_BY_ID[item.stageId];
    return `Ch.${st.chapter} · ${st.name}`;
  }
  return t('histExtra.freeSkirmish');
}

function isMeParticipant(p, match) {
  const uid = auth.user?.id;
  if (uid && (p.user_id === uid || p.userId === uid)) return true;
  if (p.is_me || p.isMe) return true;
  return !p.is_bot && match && (match.participants || []).length === 2 && p.result === match.result && !(match.participants || []).some((x) => x !== p && !x.is_bot);
}

function rowOtherParticipants(item) {
  const list = Array.isArray(item.participants) ? item.participants : [];
  if (!list.length) return [];
  const me = list.find((p) => isMeParticipant(p, item));
  const myTeam = me?.team && me.team !== 'FFA' ? me.team : null;
  return list
    .filter((p) => p !== me)
    .map((p) => ({
      ...p,
      isAlly: Boolean(myTeam && p.team === myTeam),
      tierMeta: getRankTier(p.rank_tier || 'SAT'),
    }));
}

function splitMatchSides(match) {
  const list = Array.isArray(match?.participants) ? match.participants : [];
  if (!list.length) {
    // Dự phòng cho các trận cũ chưa có participants_json
    const me = {
      user_id: auth.user?.id,
      name: auth.user?.displayName || auth.user?.username || t('history.you'),
      is_bot: false,
      team: 'FFA',
      rank_tier: myRankDetail.value?.rank?.rankTier || 'SAT',
      result: match?.result || 'lose',
      troops_killed: Number(match?.troopsKilled || 0),
      siege_killed: Number(match?.siegeKilled || 0),
      cities_captured: Number(match?.citiesCaptured || 0),
      troops_lost: Number(match?.troopsLost || 0),
      food_sent: 0,
      performance_grade: match?.performanceGrade || 'B',
      performance_score: Number(match?.performanceScore || 0),
      stars_delta: Number(match?.starsDelta || 0),
      isMe: true,
      tierMeta: getRankTier(myRankDetail.value?.rank?.rankTier || 'SAT'),
    };
    return { mySide: [me], enemySide: [], hasFullData: false };
  }
  const enriched = list.map((p) => ({
    ...p,
    isMe: isMeParticipant(p, match),
    tierMeta: getRankTier(p.rank_tier || 'SAT'),
  }));
  const me = enriched.find((p) => p.isMe) || enriched[0];
  const myTeam = me?.team && me.team !== 'FFA' ? me.team : null;
  const mySide = [];
  const enemySide = [];
  for (const p of enriched) {
    if (p === me || (myTeam && p.team === myTeam)) mySide.push(p);
    else enemySide.push(p);
  }
  return { mySide, enemySide, hasFullData: true };
}

function sumSideStats(side) {
  return side.reduce((acc, p) => {
    acc.troops_killed += Number(p.troops_killed || 0);
    acc.siege_killed += Number(p.siege_killed || 0);
    acc.cities_captured += Number(p.cities_captured || 0);
    acc.troops_lost += Number(p.troops_lost || 0);
    acc.food_sent += Number(p.food_sent || 0);
    return acc;
  }, { troops_killed: 0, siege_killed: 0, cities_captured: 0, troops_lost: 0, food_sent: 0 });
}

const detailView = computed(() => {
  if (!selectedMatch.value) return null;
  const { mySide, enemySide, hasFullData } = splitMatchSides(selectedMatch.value);
  const myTotals = sumSideStats(mySide);
  const enemyTotals = sumSideStats(enemySide);
  const metrics = [
    { key: 'troops_killed', label: t('histExtra.mKills'), unit: '' },
    { key: 'siege_killed', label: t('histExtra.mSiege'), unit: '' },
    { key: 'cities_captured', label: t('histExtra.mCities'), unit: '' },
    { key: 'troops_lost', label: t('histExtra.mLost'), unit: '' },
    { key: 'food_sent', label: t('histExtra.mFood'), unit: '' },
  ].map((m) => {
    const a = myTotals[m.key];
    const b = enemyTotals[m.key];
    const sum = Math.max(1, a + b);
    return { ...m, left: a, right: b, leftPct: a + b === 0 ? 50 : Math.round((a / sum) * 100) };
  });
  return { mySide, enemySide, hasFullData, metrics };
});

async function openMatchDetail(item) {
  selectedMatch.value = item;
  detailError.value = '';
  loadingDetail.value = true;
  try {
    const { data } = await api.get(`/matches/${item.id}`);
    if (data?.match) selectedMatch.value = data.match;
  } catch (err) {
    detailError.value = apiError(err, t('history.errDetail'));
  } finally {
    loadingDetail.value = false;
  }
}

function closeMatchDetail() {
  selectedMatch.value = null;
  detailError.value = '';
}

async function fetchWorldLeaderboard() {
  loading.value = true;
  error.value = '';
  try {
    const [lbRes, meRes] = await Promise.all([
      api.get('/rank/leaderboard?limit=50'),
      api.get('/rank/me').catch(() => ({ data: null })),
    ]);
    worldData.value = {
      season: lbRes.data?.season || { number: 1, name: 'Mùa 1 · Khởi Tranh' },
      totals: lbRes.data?.totals || {},
      myPositions: lbRes.data?.myPositions || {},
      topRank: lbRes.data?.topRank || [],
      topKills: lbRes.data?.topKills || [],
      fastestCapture: lbRes.data?.fastestCapture || [],
      topStrategist: lbRes.data?.topStrategist || [],
      myRank: lbRes.data?.myRank || null,
    };
    if (meRes.data) myRankDetail.value = meRes.data;
  } catch (err) {
    error.value = apiError(err, t('history.errWorld'));
  } finally {
    loading.value = false;
  }
}

async function fetchHistory(nextPage = 1) {
  loading.value = true;
  error.value = '';
  try {
    const qs = new URLSearchParams({ page: String(nextPage), limit: String(LIMIT) });
    if (modeFilter.value) qs.set('mode', modeFilter.value);
    const { data } = await api.get(`/matches/history?${qs.toString()}`);
    historyItems.value = data.items || [];
    page.value = data.page || nextPage;
    total.value = Number(data.total || 0);
    hasMore.value = Boolean(data.hasMore);
  } catch (err) {
    error.value = apiError(err, t('history.errHistory'));
  } finally {
    loading.value = false;
  }
}

function switchMainTab(tab) {
  activeTab.value = tab;
  if (tab === 'WORLD') fetchWorldLeaderboard();
  else fetchHistory(1);
}

function reloadCurrent() {
  if (activeTab.value === 'WORLD') fetchWorldLeaderboard();
  else fetchHistory(page.value);
}

onMounted(() => {
  fetchWorldLeaderboard();
  fetchHistory(1);
});
</script>

<template>
  <section class="hist-shell panel">
    <header class="hist-head">
      <div class="hist-title-group">
        <button type="button" class="button button-ghost" @click="emit('back')">
          <ArrowLeft :size="15" /> {{ t('common.lobby') }}
        </button>
        <div>
          <span class="eyebrow">{{ t('history.eyebrow') }}</span>
          <h2>{{ t('history.title') }}</h2>
        </div>
      </div>

      <div class="hist-tools">
        <select
          v-if="activeTab === 'HISTORY'"
          :value="modeFilter"
          class="mode-select"
          @change="modeFilter = $event.target.value; fetchHistory(1)"
        >
          <option value="">{{ t('history.allModes') }}</option>
          <option value="campaign">{{ t('history.modeCampaign') }}</option>
          <option value="multiplayer">{{ t('history.modeMultiplayer') }}</option>
        </select>
        <button type="button" class="icon-button" :title="t('common.refresh')" :disabled="loading" @click="reloadCurrent">
          <RefreshCw :size="16" :class="{ spin: loading }" />
        </button>
      </div>
    </header>

    <!-- THANH TÓM TẮT RANK CÁ NHÂN -->
    <div v-if="myRankDetail?.rank || worldData.myRank" class="my-rank-banner">
      <RankBadge
        :tier="(myRankDetail?.rank || worldData.myRank).rankTier"
        :stars="(myRankDetail?.rank || worldData.myRank).rankStars"
        :points="(myRankDetail?.rank || worldData.myRank).rankPoints"
        :size="68"
        show-points
        compact
      />
      <div class="mrb-stats">
        <div class="mrb-pill season">
          <span>Mùa Giải</span>
          <b>{{ (myRankDetail?.season || worldData.season)?.name || 'Mùa 1 · Khởi Tranh' }}</b>
        </div>
        <div class="mrb-pill gold">
          <span>{{ t('history.serverRank') }}</span>
          <b>#{{ myRankDetail?.ladderPosition || '—' }}</b>
        </div>
        <div class="mrb-pill">
          <span>{{ t('history.totalWins') }}</span>
          <b>{{ myRankDetail?.stats?.totalWins || 0 }} / {{ myRankDetail?.stats?.totalMatches || 0 }}</b>
        </div>
        <div class="mrb-pill violet">
          <span>{{ t('history.highGrades') }}</span>
          <b>
            SSS: {{ myRankDetail?.stats?.sssCount || 0 }} ·
            SS: {{ myRankDetail?.stats?.ssCount || 0 }} ·
            S: {{ myRankDetail?.stats?.sCount || 0 }}
          </b>
        </div>
      </div>
    </div>

    <nav class="hist-tabs">
      <button type="button" :class="{ active: activeTab === 'WORLD' }" @click="switchMainTab('WORLD')">
        <Trophy :size="16" /> {{ t('history.tabWorld') }}
      </button>
      <button type="button" :class="{ active: activeTab === 'HISTORY' }" @click="switchMainTab('HISTORY')">
        <History :size="16" /> {{ t('history.tabHistory', { count: total }) }}
      </button>
    </nav>

    <div v-if="error" class="alert alert-error hist-alert">{{ error }}</div>

    <!-- ================================================================== -->
    <!-- TAB 1: BẢNG XẾP HẠNG THẾ GIỚI (4 HẠNG MỤC GRADIENT)                -->
    <!-- ================================================================== -->
    <div v-if="activeTab === 'WORLD'" class="world-wrap">
      <div class="world-cat-grid">
        <button
          type="button"
          class="wcat-btn rank"
          :class="{ active: worldTab === 'topRank' }"
          @click="worldTab = 'topRank'"
        >
          <Crown :size="18" />
          <div>
            <b>{{ t('history.catRank') }}</b>
            <small>{{ t('history.catRankSub') }}</small>
          </div>
        </button>

        <button
          type="button"
          class="wcat-btn kills"
          :class="{ active: worldTab === 'topKills' }"
          @click="worldTab = 'topKills'"
        >
          <Flame :size="18" />
          <div>
            <b>{{ t('history.catKills') }}</b>
            <small>{{ t('history.catKillsSub') }}</small>
          </div>
        </button>

        <button
          type="button"
          class="wcat-btn speed"
          :class="{ active: worldTab === 'fastestCapture' }"
          @click="worldTab = 'fastestCapture'"
        >
          <Zap :size="18" />
          <div>
            <b>{{ t('history.catSpeed') }}</b>
            <small>{{ t('history.catSpeedSub') }}</small>
          </div>
        </button>

        <button
          type="button"
          class="wcat-btn strat"
          :class="{ active: worldTab === 'topStrategist' }"
          @click="worldTab = 'topStrategist'"
        >
          <Sparkles :size="18" />
          <div>
            <b>{{ t('history.catStrat') }}</b>
            <small>{{ t('history.catStratSub') }}</small>
          </div>
        </button>
      </div>

      <LoadingState v-if="loading && !activeWorldRows.length" />

      <!-- THẺ THỨ HẠNG CỦA TÔI (GHIM CỐ ĐỊNH THEO HẠNG MỤC ĐANG XEM — KHÔNG CẦN CUỘN TÌM) -->
      <div v-if="activeWorldRows.length" class="my-standing-bar">
        <div class="msb-left">
          <span class="msb-label">Vị trí của bạn</span>
          <span
            class="medal-rank msb-pos"
            :data-pos="worldData.myPositions?.[worldTab]?.position || 0"
          >
            {{ worldData.myPositions?.[worldTab]?.position ? `#${worldData.myPositions[worldTab].position}` : 'Chưa xếp hạng' }}
          </span>
          <small v-if="worldData.myPositions?.[worldTab]?.position && worldData.totals?.[worldTab]" class="muted">
            / {{ worldData.totals[worldTab] }} thái thú
          </small>
        </div>

        <div class="msb-identity">
          <UserAvatar :src="auth.user?.avatarUrl" :name="auth.user?.displayName || auth.user?.username" :size="30" />
          <b>{{ auth.user?.displayName || auth.user?.username }}</b>
        </div>

        <div class="msb-metrics">
          <template v-if="worldTab === 'topRank'">
            <RankBadge
              :tier="(worldData.myPositions?.topRank || worldData.myRank || myRankDetail?.rank)?.rankTier || 'SAT'"
              :stars="(worldData.myPositions?.topRank || worldData.myRank || myRankDetail?.rank)?.rankStars || 0"
              :size="34"
              compact
            />
            <span class="msb-stat">
              <b class="gold-txt">{{ Number((worldData.myPositions?.topRank || worldData.myRank)?.rankPoints || 0).toLocaleString('vi-VN') }}</b>
              <small class="muted"> / {{ POINTS_PER_BONUS_STAR }}</small>
            </span>
          </template>
          <template v-else-if="worldTab === 'topKills'">
            <template v-if="worldData.myPositions?.topKills">
              <span class="msb-stat"><b class="crimson-txt">{{ worldData.myPositions.topKills.totalKills.toLocaleString('vi-VN') }}</b> <small class="muted">lính diệt</small></span>
              <span class="msb-stat"><b>{{ worldData.myPositions.topKills.maxKillsInMatch.toLocaleString('vi-VN') }}</b> <small class="muted">kỷ lục/trận</small></span>
            </template>
            <small v-else class="muted">Hoàn thành 1 trận đấu để ghi danh bảng này</small>
          </template>
          <template v-else-if="worldTab === 'fastestCapture'">
            <template v-if="worldData.myPositions?.fastestCapture">
              <span class="msb-stat"><b class="cyan-txt">{{ t('histExtra.citiesPerMin', { n: worldData.myPositions.fastestCapture.citiesPerMin }) }}</b></span>
              <span class="msb-stat"><b>{{ formatDuration(worldData.myPositions.fastestCapture.bestDurationSec) }}</b> · {{ t('histExtra.nCities', { n: worldData.myPositions.fastestCapture.maxCities }) }}</span>
            </template>
            <small v-else class="muted">Thắng 1 trận (chiếm ≥2 thành) để ghi danh bảng này</small>
          </template>
          <template v-else>
            <template v-if="worldData.myPositions?.topStrategist">
              <span class="msb-stat"><b class="violet-txt">{{ t('histExtra.nMatches', { n: worldData.myPositions.topStrategist.highGradeCount }) }}</b></span>
              <span class="msb-stat"><b>{{ worldData.myPositions.topStrategist.avgScore }}</b> <small class="muted">{{ t('histExtra.points') }}</small></span>
            </template>
            <small v-else class="muted">Đạt xếp hạng S / SS / SSS để ghi danh bảng này</small>
          </template>
        </div>
      </div>

      <div v-if="!loading && !activeWorldRows.length" class="empty-box">
        <Trophy :size="36" />
        <p class="muted">{{ t('history.emptyWorld') }}</p>
      </div>

      <div v-else-if="activeWorldRows.length" class="table-wrap">
        <!-- BẢNG 1: TOP RANK -->
        <table v-if="worldTab === 'topRank'" class="hist-table">
          <thead>
            <tr>
              <th>{{ t('history.colRank') }}</th>
              <th>{{ t('history.colPlayer') }}</th>
              <th>{{ t('history.colTierStars') }}</th>
              <th>{{ t('history.colPoints') }}</th>
              <th>{{ t('history.colPeak') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in worldData.topRank"
              :key="row.userId"
              :class="{ me: row.userId === auth.user?.id }"
            >
              <td>
                <span class="medal-rank" :data-pos="row.position">#{{ row.position }}</span>
                <span v-if="row.rankTrend > 0" class="trend-up" title="Vừa tăng sao">▲</span>
                <span v-else-if="row.rankTrend < 0" class="trend-down" title="Vừa tụt sao">▼</span>
              </td>
              <td>
                <div class="player-cell">
                  <i class="on-dot" :class="{ on: row.isOnline || row.isBot }" />
                  <UserAvatar :src="row.avatarUrl" :name="row.displayName" :size="32" :is-bot="row.isBot" />
                  <div>
                    <b>{{ row.displayName }}</b>
                    <small class="muted"> @{{ row.username }}</small>
                  </div>
                </div>
              </td>
              <td>
                <RankBadge :tier="row.rankTier" :stars="row.rankStars" :size="42" compact />
              </td>
              <td>
                <b class="gold-txt">{{ row.rankPoints.toLocaleString('vi-VN') }}</b>
                <small class="muted"> / {{ POINTS_PER_BONUS_STAR }}</small>
              </td>
              <td>{{ row.peakRankIcon }} {{ row.peakRank ? getRankTier(row.peakRank).name : row.peakRankName }}</td>
            </tr>
          </tbody>
        </table>

        <!-- BẢNG 2: CHIẾN THẦN DIỆT ĐỊCH -->
        <table v-else-if="worldTab === 'topKills'" class="hist-table">
          <thead>
            <tr>
              <th>{{ t('history.colRank') }}</th>
              <th>{{ t('history.colPlayer') }}</th>
              <th>Rank</th>
              <th>{{ t('history.colTotalKills') }}</th>
              <th>{{ t('history.colMaxKills') }}</th>
              <th>{{ t('history.colSiegeKills') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in worldData.topKills"
              :key="row.userId"
              :class="{ me: row.userId === auth.user?.id }"
            >
              <td>
                <span class="medal-rank" :data-pos="row.position">#{{ row.position }}</span>
                <span v-if="row.rankTrend > 0" class="trend-up" title="Vừa tăng sao">▲</span>
                <span v-else-if="row.rankTrend < 0" class="trend-down" title="Vừa tụt sao">▼</span>
              </td>
              <td>
                <div class="player-cell">
                  <UserAvatar :src="row.avatarUrl" :name="row.displayName" :size="30" :is-bot="row.isBot" />
                  <div><b>{{ row.displayName }}</b> <small class="muted">@{{ row.username }}</small></div>
                </div>
              </td>
              <td><RankBadge :tier="row.rankTier" :size="34" :show-stars="false" compact /></td>
              <td><b class="crimson-txt">{{ row.totalKills.toLocaleString('vi-VN') }}</b></td>
              <td><b>{{ row.maxKillsInMatch.toLocaleString('vi-VN') }}</b> {{ t('histExtra.perMatch') }}</td>
              <td>{{ row.totalSiegeKilled.toLocaleString('vi-VN') }}</td>
            </tr>
          </tbody>
        </table>

        <!-- BẢNG 3: THẦN TỐC CÔNG THÀNH -->
        <table v-else-if="worldTab === 'fastestCapture'" class="hist-table">
          <thead>
            <tr>
              <th>{{ t('history.colRank') }}</th>
              <th>{{ t('history.colPlayer') }}</th>
              <th>Rank</th>
              <th>{{ t('history.colCaptureSpeed') }}</th>
              <th>{{ t('history.colFastestWin') }}</th>
              <th>{{ t('history.colMaxCities') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in worldData.fastestCapture"
              :key="row.userId"
              :class="{ me: row.userId === auth.user?.id }"
            >
              <td>
                <span class="medal-rank" :data-pos="row.position">#{{ row.position }}</span>
                <span v-if="row.rankTrend > 0" class="trend-up" title="Vừa tăng sao">▲</span>
                <span v-else-if="row.rankTrend < 0" class="trend-down" title="Vừa tụt sao">▼</span>
              </td>
              <td>
                <div class="player-cell">
                  <UserAvatar :src="row.avatarUrl" :name="row.displayName" :size="30" :is-bot="row.isBot" />
                  <div><b>{{ row.displayName }}</b> <small class="muted">@{{ row.username }}</small></div>
                </div>
              </td>
              <td><RankBadge :tier="row.rankTier" :size="34" :show-stars="false" compact /></td>
              <td><b class="cyan-txt">{{ t('histExtra.citiesPerMin', { n: row.citiesPerMin }) }}</b></td>
              <td><Clock :size="12" class="ico-inline" /> {{ formatDuration(row.bestDurationSec) }}</td>
              <td>{{ t('histExtra.nCities', { n: row.maxCities }) }}</td>
            </tr>
          </tbody>
        </table>

        <!-- BẢNG 4: CHIẾN THUẬT GIA TÀI BA -->
        <table v-else class="hist-table">
          <thead>
            <tr>
              <th>{{ t('history.colRank') }}</th>
              <th>{{ t('history.colPlayer') }}</th>
              <th>Rank</th>
              <th>{{ t('history.colHighGrades') }}</th>
              <th>{{ t('history.colGradeDetail') }}</th>
              <th>{{ t('history.colAvgScore') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in worldData.topStrategist"
              :key="row.userId"
              :class="{ me: row.userId === auth.user?.id }"
            >
              <td>
                <span class="medal-rank" :data-pos="row.position">#{{ row.position }}</span>
                <span v-if="row.rankTrend > 0" class="trend-up" title="Vừa tăng sao">▲</span>
                <span v-else-if="row.rankTrend < 0" class="trend-down" title="Vừa tụt sao">▼</span>
              </td>
              <td>
                <div class="player-cell">
                  <UserAvatar :src="row.avatarUrl" :name="row.displayName" :size="30" :is-bot="row.isBot" />
                  <div><b>{{ row.displayName }}</b> <small class="muted">@{{ row.username }}</small></div>
                </div>
              </td>
              <td><RankBadge :tier="row.rankTier" :size="34" :show-stars="false" compact /></td>
              <td><b class="violet-txt">{{ t('histExtra.nMatches', { n: row.highGradeCount }) }}</b></td>
              <td>
                <div class="grade-mini-row">
                  <span class="g-pill sss">SSS ×{{ row.sssCount }}</span>
                  <span class="g-pill ss">SS ×{{ row.ssCount }}</span>
                  <span class="g-pill s">S ×{{ row.sCount }}</span>
                </div>
              </td>
              <td><b>{{ row.avgScore }}</b> {{ t('histExtra.points') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ================================================================== -->
    <!-- TAB 2: LỊCH SỬ ĐẤU CÁ NHÂN (20 TRẬN GẦN NHẤT)                      -->
    <!-- ================================================================== -->
    <div v-else class="hist-body">
      <div v-if="!historyItems.length" class="empty-box">
        <History :size="36" />
        <p class="muted">{{ t('history.emptyHistory') }}</p>
      </div>

      <div v-else class="table-wrap">
        <table class="hist-table">
          <thead>
            <tr>
              <th>{{ t('history.colResult') }}</th>
              <th>{{ t('history.colGrade') }}</th>
              <th>{{ t('history.colStarsPts') }}</th>
              <th>{{ t('history.colMode') }}</th>
              <th>{{ t('history.colOpponents') }}</th>
              <th>{{ t('history.colDuration') }}</th>
              <th>{{ t('history.colKilled') }}</th>
              <th>{{ t('history.colCaptured') }}</th>
              <th>{{ t('history.colAt') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in historyItems"
              :key="item.id"
              class="clickable-row"
              :title="t('histExtra.rowTip')"
              @click="openMatchDetail(item)"
            >
              <td>
                <span class="res-pill" :class="item.result">
                  {{ item.result === 'win' ? t('history.win') : item.result === 'draw' ? t('history.draw') : t('history.lose') }}
                </span>
              </td>
              <td>
                <span class="g-pill" :class="(item.performanceGrade || 'B').toLowerCase()">
                  {{ item.performanceGrade || 'B' }}
                </span>
                <small class="muted"> {{ item.performanceScore || 0 }}{{ t('histExtra.ptsShort') }}</small>
              </td>
              <td>
                <template v-if="isRankedMatch(item)">
                  <b :class="item.starsDelta > 0 ? 'up-txt' : item.starsDelta < 0 ? 'loss-col' : 'muted'">
                    {{ item.starsDelta > 0 ? `+${item.starsDelta}` : item.starsDelta }}★
                  </b>
                  <small v-if="item.pointsDelta" class="muted"> (+{{ item.pointsDelta }})</small>
                </template>
                <span v-else class="muted">—</span>
              </td>
              <td>
                <div class="stage-cell">
                  <b>{{ stageLabel(item) }}</b>
                  <span v-if="item.matchSummary?.is_ranked" class="rk-mini-tag">RANK</span>
                </div>
              </td>
              <td>
                <div v-if="rowOtherParticipants(item).length" class="opp-chips">
                  <span
                    v-for="(op, oi) in rowOtherParticipants(item).slice(0, 3)"
                    :key="`${item.id}-op-${oi}`"
                    class="opp-chip"
                    :class="{ ally: op.isAlly }"
                  >
                    <span class="opp-rel">{{ op.isAlly ? t('history.ally') : 'VS' }}</span>
                    <span v-if="isRankedMatch(item)" class="opp-rk">{{ op.tierMeta.icon }}</span>
                    <b>{{ displayParticipantName(op.name, item) }}</b>
                    <small v-if="isRankedMatch(item)" class="opp-tier" :style="{ color: op.tierMeta.color }">{{ op.tierMeta.name }}</small>
                    <em v-if="op.is_bot && shouldRevealBot(item)" class="bot-tag">Bot</em>
                  </span>
                  <span v-if="rowOtherParticipants(item).length > 3" class="opp-more">
                    +{{ rowOtherParticipants(item).length - 3 }}
                  </span>
                </div>
                <span v-else class="muted">—</span>
              </td>
              <td><Clock :size="12" class="ico-inline" /> {{ formatDuration(item.durationSec) }}</td>
              <td>{{ item.troopsKilled.toLocaleString('vi-VN') }}</td>
              <td>{{ item.citiesCaptured }}</td>
              <td class="muted">{{ formatDate(item.playedAt) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <footer v-if="total > LIMIT" class="pager">
        <button type="button" class="button button-ghost" :disabled="page <= 1 || loading" @click="fetchHistory(page - 1)">
          <ChevronLeft :size="15" /> {{ t('history.prevPage') }}
        </button>
        <span class="muted">{{ t('history.pageInfo', { page, total }) }}</span>
        <button type="button" class="button button-ghost" :disabled="!hasMore || loading" @click="fetchHistory(page + 1)">
          {{ t('history.nextPage') }} <ChevronRight :size="15" />
        </button>
      </footer>
    </div>
    <!-- MODAL CHI TIẾT TRẬN ĐẤU -->
    <div v-if="selectedMatch && detailView" class="md-backdrop" @click.self="closeMatchDetail">
      <div class="md-modal panel">
        <header class="md-head">
          <div class="md-title">
            <span class="res-pill" :class="selectedMatch.result">
              {{ selectedMatch.result === 'win' ? t('history.victory') : selectedMatch.result === 'draw' ? t('history.drawFull') : t('history.defeat') }}
            </span>
            <div>
              <h3>{{ stageLabel(selectedMatch) }}</h3>
              <small class="muted">
                {{ t('histExtra.matchId', { id: selectedMatch.id }) }} · {{ formatDate(selectedMatch.playedAt) }}
                <template v-if="selectedMatch.matchSummary?.room_name"> · {{ selectedMatch.matchSummary.room_name }}</template>
              </small>
            </div>
          </div>
          <button type="button" class="icon-button" :title="t('common.close')" @click="closeMatchDetail">
            <X :size="18" />
          </button>
        </header>

        <div class="md-overview">
          <div class="md-ov-item">
            <span>{{ t('history.colDuration') }}</span>
            <b><Clock :size="13" class="ico-inline" /> {{ formatDuration(selectedMatch.durationSec) }}</b>
          </div>
          <div class="md-ov-item">
            <span>{{ t('history.mainWeather') }}</span>
            <b>{{ selectedMatch.matchSummary?.weather_icon || '☀️' }} {{ localizeWeather(selectedMatch.matchSummary?.main_weather) }}</b>
          </div>
          <div class="md-ov-item">
            <span>{{ t('history.citiesChanged') }}</span>
            <b>{{ selectedMatch.matchSummary?.cities_changed ?? selectedMatch.citiesCaptured ?? 0 }}</b>
          </div>
          <div class="md-ov-item">
            <span>{{ isRankedMatch(selectedMatch) ? t('history.gradeAndStars') : t('history.gradeOnly') }}</span>
            <b>
              <span class="g-pill" :class="(selectedMatch.performanceGrade || 'B').toLowerCase()">
                {{ selectedMatch.performanceGrade || 'B' }}
              </span>
              <template v-if="isRankedMatch(selectedMatch)">
                <span :class="selectedMatch.starsDelta > 0 ? 'up-txt' : selectedMatch.starsDelta < 0 ? 'loss-col' : 'muted'">
                  {{ selectedMatch.starsDelta > 0 ? `+${selectedMatch.starsDelta}` : selectedMatch.starsDelta }}★
                </span>
                <small v-if="selectedMatch.pointsDelta" class="muted"> (+{{ selectedMatch.pointsDelta }}{{ t('histExtra.ptsShort') }})</small>
              </template>
            </b>
          </div>
        </div>

        <div v-if="detailError" class="alert alert-error hist-alert">{{ detailError }}</div>
        <div v-else-if="loadingDetail" class="md-loading muted">{{ t('histExtra.loadingDetail') }}</div>

        <!-- SO SÁNH SONG SONG 2 BÊN -->
        <div v-if="detailView.hasFullData && detailView.enemySide.length" class="md-compare">
          <div class="md-cmp-head">
            <span class="side-lbl ally"><Shield :size="14" /> {{ t('history.mySide') }} ({{ detailView.mySide.length }})</span>
            <span class="muted">{{ t('history.compare') }}</span>
            <span class="side-lbl enemy"><Swords :size="14" /> {{ t('history.enemySide') }} ({{ detailView.enemySide.length }})</span>
          </div>
          <div v-for="m in detailView.metrics" :key="m.key" class="md-bar-row">
            <b class="bar-val left">{{ m.left.toLocaleString('vi-VN') }}</b>
            <div class="bar-center">
              <small>{{ m.label }}</small>
              <div class="bar-track">
                <div class="bar-fill left" :style="{ width: `${m.leftPct}%` }" />
                <div class="bar-fill right" :style="{ width: `${100 - m.leftPct}%` }" />
              </div>
            </div>
            <b class="bar-val right">{{ m.right.toLocaleString('vi-VN') }}</b>
          </div>
        </div>

        <p v-else-if="!detailView.hasFullData" class="muted md-legacy-note">
          {{ t('history.legacyNote') }}
        </p>

        <!-- DANH SÁCH THÀNH VIÊN 2 BÊN -->
        <div class="md-sides-grid">
          <div class="md-side-col">
            <h4 class="side-lbl ally"><Shield :size="14" /> {{ t('history.mySide') }}</h4>
            <article v-for="(p, idx) in detailView.mySide" :key="`my-${idx}`" class="md-pcard" :class="{ me: p.isMe }">
              <div class="md-pcard-top">
                <RankBadge v-if="isRankedMatch(selectedMatch)" :tier="p.rank_tier || 'SAT'" :size="36" :show-label="false" :show-stars="false" compact />
                <div class="md-pinfo">
                  <div class="md-pname">
                    <b>{{ displayParticipantName(p.name, selectedMatch) }}</b>
                    <span v-if="p.isMe" class="me-tag">{{ t('history.you') }}</span>
                    <em v-if="p.is_bot && shouldRevealBot(selectedMatch)" class="bot-tag">Bot</em>
                  </div>
                  <small v-if="isRankedMatch(selectedMatch)" :style="{ color: p.tierMeta.color }">{{ p.tierMeta.icon }} {{ p.tierMeta.name }}</small>
                </div>
                <div class="md-pgrade">
                  <span class="g-pill" :class="(p.performance_grade || 'B').toLowerCase()">{{ p.performance_grade || 'B' }}</span>
                  <small v-if="isRankedMatch(selectedMatch)" :class="p.stars_delta > 0 ? 'up-txt' : p.stars_delta < 0 ? 'loss-col' : 'muted'">
                    {{ p.stars_delta > 0 ? `+${p.stars_delta}` : p.stars_delta }}★
                  </small>
                </div>
              </div>
              <div class="md-pstats">
                <div><span>{{ t('histExtra.kills') }}</span><b>{{ Number(p.troops_killed || 0).toLocaleString('vi-VN') }}</b></div>
                <div><span>{{ t('histExtra.siege') }}</span><b>{{ Number(p.siege_killed || 0).toLocaleString('vi-VN') }}</b></div>
                <div><span>{{ t('histExtra.cities') }}</span><b>{{ Number(p.cities_captured || 0) }}</b></div>
                <div><span>{{ t('histExtra.lost') }}</span><b class="loss-col">{{ Number(p.troops_lost || 0).toLocaleString('vi-VN') }}</b></div>
                <div><span>{{ t('histExtra.food') }}</span><b>{{ Number(p.food_sent || 0).toLocaleString('vi-VN') }}</b></div>
              </div>
            </article>
          </div>

          <div class="md-side-col">
            <h4 class="side-lbl enemy"><Swords :size="14" /> {{ t('history.enemySide') }}</h4>
            <div v-if="!detailView.enemySide.length" class="muted md-empty-side">{{ t('history.noEnemyData') }}</div>
            <article v-for="(p, idx) in detailView.enemySide" :key="`en-${idx}`" class="md-pcard enemy">
              <div class="md-pcard-top">
                <RankBadge v-if="isRankedMatch(selectedMatch)" :tier="p.rank_tier || 'SAT'" :size="36" :show-label="false" :show-stars="false" compact />
                <div class="md-pinfo">
                  <div class="md-pname">
                    <b>{{ displayParticipantName(p.name, selectedMatch) }}</b>
                    <em v-if="p.is_bot && shouldRevealBot(selectedMatch)" class="bot-tag">Bot</em>
                  </div>
                  <small v-if="isRankedMatch(selectedMatch)" :style="{ color: p.tierMeta.color }">{{ p.tierMeta.icon }} {{ p.tierMeta.name }}</small>
                </div>
                <div class="md-pgrade">
                  <span class="g-pill" :class="(p.performance_grade || 'B').toLowerCase()">{{ p.performance_grade || 'B' }}</span>
                  <small v-if="isRankedMatch(selectedMatch)" :class="p.stars_delta > 0 ? 'up-txt' : p.stars_delta < 0 ? 'loss-col' : 'muted'">
                    {{ p.stars_delta > 0 ? `+${p.stars_delta}` : p.stars_delta }}★
                  </small>
                </div>
              </div>
              <div class="md-pstats">
                <div><span>{{ t('histExtra.kills') }}</span><b>{{ Number(p.troops_killed || 0).toLocaleString('vi-VN') }}</b></div>
                <div><span>{{ t('histExtra.siege') }}</span><b>{{ Number(p.siege_killed || 0).toLocaleString('vi-VN') }}</b></div>
                <div><span>{{ t('histExtra.cities') }}</span><b>{{ Number(p.cities_captured || 0) }}</b></div>
                <div><span>{{ t('histExtra.lost') }}</span><b class="loss-col">{{ Number(p.troops_lost || 0).toLocaleString('vi-VN') }}</b></div>
                <div><span>{{ t('histExtra.food') }}</span><b>{{ Number(p.food_sent || 0).toLocaleString('vi-VN') }}</b></div>
              </div>
            </article>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.hist-shell {
  padding: 22px;
  display: grid;
  gap: 16px;
}

.hist-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.hist-title-group {
  display: flex;
  align-items: center;
  gap: 12px;
}

.hist-title-group h2 {
  margin: 3px 0 0;
  font-size: 25px;
  font-weight: 800;
  color: var(--gold-light);
}

.hist-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

.mode-select {
  height: 38px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid var(--line-strong);
  background: #1a1611;
  color: var(--ink);
  font-size: 13px;
}

.my-rank-banner {
  padding: 14px 18px;
  border-radius: 14px;
  border: 1px solid rgba(245, 184, 95, 0.36);
  background: linear-gradient(135deg, rgba(38, 26, 16, 0.9), rgba(20, 18, 28, 0.92));
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.mrb-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.mrb-pill {
  padding: 8px 13px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.28);
  display: grid;
  gap: 2px;
}

.mrb-pill span {
  font-size: 11px;
  color: #9ca3af;
}

.mrb-pill b {
  font-size: 14px;
  color: #f8fafc;
}

.mrb-pill.gold {
  border-color: rgba(250, 204, 21, 0.45);
  background: rgba(234, 179, 8, 0.14);
}
.mrb-pill.gold b { color: #fde047; }

.mrb-pill.violet {
  border-color: rgba(192, 132, 252, 0.45);
  background: rgba(168, 85, 247, 0.14);
}
.mrb-pill.violet b { color: #e9d5ff; }

.hist-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.25);
  justify-self: start;
}

.hist-tabs button {
  min-height: 38px;
  padding: 0 16px;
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

.hist-tabs button.active {
  color: var(--gold-light);
  border-color: var(--line-strong);
  background: rgba(216, 174, 98, 0.14);
}

.world-wrap {
  display: grid;
  gap: 14px;
}

.world-cat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.wcat-btn {
  padding: 13px 14px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.03);
  color: #cbd5e1;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.wcat-btn:hover {
  transform: translateY(-2px);
}

.wcat-btn b {
  display: block;
  font-size: 13.5px;
}

.wcat-btn small {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  opacity: 0.82;
}

.wcat-btn.rank.active {
  color: #fef9c3;
  border-color: #facc15;
  background: linear-gradient(135deg, rgba(234, 179, 8, 0.34), rgba(180, 83, 9, 0.32));
  box-shadow: 0 8px 24px rgba(234, 179, 8, 0.22);
}

.wcat-btn.kills.active {
  color: #fee2e2;
  border-color: #f87171;
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.36), rgba(153, 27, 27, 0.34));
  box-shadow: 0 8px 24px rgba(239, 68, 68, 0.22);
}

.wcat-btn.speed.active {
  color: #e0f2fe;
  border-color: #38bdf8;
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.36), rgba(29, 78, 216, 0.34));
  box-shadow: 0 8px 24px rgba(56, 189, 248, 0.22);
}

.wcat-btn.strat.active {
  color: #f3e8ff;
  border-color: #c084fc;
  background: linear-gradient(135deg, rgba(168, 85, 247, 0.38), rgba(109, 40, 217, 0.34));
  box-shadow: 0 8px 24px rgba(168, 85, 247, 0.24);
}

.hist-alert {
  margin: 0;
}

.empty-box {
  padding: 48px 20px;
  text-align: center;
  display: grid;
  justify-items: center;
  gap: 8px;
  color: var(--gold);
}

.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.24);
}

.hist-table {
  width: 100%;
  min-width: 720px;
  border-collapse: collapse;
  font-size: 13px;
}

.hist-table th,
.hist-table td {
  padding: 11px 14px;
  text-align: left;
  border-bottom: 1px solid var(--line);
  vertical-align: middle;
}

.hist-table th {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--gold-light);
  background: rgba(255, 255, 255, 0.035);
}

.hist-table tr:last-child td {
  border-bottom: 0;
}

.hist-table tr.me {
  background: rgba(216, 174, 98, 0.12);
}

.medal-rank {
  display: inline-grid;
  place-items: center;
  min-width: 34px;
  height: 26px;
  padding: 0 8px;
  border-radius: 7px;
  font-weight: 800;
  font-size: 12px;
  background: rgba(255, 255, 255, 0.06);
  color: #cbd5e1;
}

.medal-rank[data-pos='1'] {
  color: #21170a;
  background: linear-gradient(135deg, #fef08a, #eab308);
  box-shadow: 0 0 12px rgba(250, 204, 21, 0.5);
}
.medal-rank[data-pos='2'] {
  color: #0f172a;
  background: linear-gradient(135deg, #f1f5f9, #94a3b8);
}
.medal-rank[data-pos='3'] {
  color: #fff7ed;
  background: linear-gradient(135deg, #fdba74, #b45309);
}

.trend-up,
.trend-down {
  margin-left: 5px;
  font-size: 10px;
  font-weight: 800;
  vertical-align: middle;
}

.trend-up {
  color: #4ade80;
}

.trend-down {
  color: #f87171;
}

.my-standing-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid rgba(230, 184, 92, 0.42);
  background: linear-gradient(120deg, rgba(184, 128, 36, 0.16), rgba(16, 22, 34, 0.92));
}

.msb-left,
.msb-identity,
.msb-metrics {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.msb-label {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--gold-light);
}

.msb-pos {
  min-width: 40px;
}

.msb-identity b {
  font-size: 13.5px;
  color: #fff6de;
}

.msb-stat {
  font-size: 12.5px;
  color: #e6dcc8;
}

.player-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.on-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #64748b;
  flex-shrink: 0;
}
.on-dot.on {
  background: #22c55e;
  box-shadow: 0 0 7px rgba(34, 197, 94, 0.8);
}

.gold-txt { color: #fde047; }
.crimson-txt { color: #fca5a5; }
.cyan-txt { color: #7dd3fc; }
.violet-txt { color: #e9d5ff; }
.up-txt { color: #86efac; }
.loss-col { color: #fca5a5; }

.grade-mini-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.g-pill {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.04em;
  border: 1px solid rgba(255, 255, 255, 0.2);
}
.g-pill.sss {
  color: #1c1204;
  border-color: #fef08a;
  background: linear-gradient(135deg, #fde047, #f59e0b);
  box-shadow: 0 0 10px rgba(253, 224, 71, 0.45);
}
.g-pill.ss {
  color: #fff7ed;
  border-color: #fb923c;
  background: linear-gradient(135deg, #ea580c, #dc2626);
}
.g-pill.s {
  color: #faf5ff;
  border-color: #c084fc;
  background: linear-gradient(135deg, #9333ea, #6d28d9);
}
.g-pill.a { color: #bae6fd; background: rgba(14, 165, 233, 0.22); border-color: rgba(56, 189, 248, 0.45); }
.g-pill.b { color: #bbf7d0; background: rgba(34, 197, 94, 0.18); border-color: rgba(74, 222, 128, 0.4); }
.g-pill.c { color: #cbd5e1; background: rgba(100, 116, 139, 0.22); border-color: rgba(148, 163, 184, 0.35); }
.g-pill.d { color: #fecaca; background: rgba(239, 68, 68, 0.22); border-color: rgba(248, 113, 113, 0.45); }

.res-pill {
  padding: 3px 9px;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 800;
}
.res-pill.win { color: #b8e8ca; background: rgba(78, 168, 116, 0.22); border: 1px solid rgba(110, 196, 146, 0.4); }
.res-pill.draw { color: #fef08a; background: rgba(234, 179, 8, 0.2); border: 1px solid rgba(250, 204, 21, 0.45); }
.res-pill.lose { color: #f6b7b2; background: rgba(190, 85, 76, 0.18); border: 1px solid rgba(218, 96, 86, 0.38); }

.ico-inline { display: inline; vertical-align: -2px; color: var(--muted); }

.pager {
  margin-top: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
}

.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

@media (max-width: 960px) {
  .world-cat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 560px) {
  .world-cat-grid {
    grid-template-columns: 1fr;
  }
}

.clickable-row {
  cursor: pointer;
  transition: background 0.14s ease;
}
.clickable-row:hover {
  background: rgba(216, 174, 98, 0.1);
}

.stage-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.rk-mini-tag {
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 800;
  color: #fef08a;
  background: linear-gradient(135deg, rgba(234, 88, 12, 0.5), rgba(220, 38, 38, 0.5));
  border: 1px solid rgba(250, 204, 21, 0.45);
}

.opp-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-width: 300px;
}

.opp-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 7px;
  font-size: 11.5px;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(248, 113, 113, 0.25);
}
.opp-chip.ally {
  background: rgba(34, 197, 94, 0.1);
  border-color: rgba(74, 222, 128, 0.28);
}

.opp-rel {
  font-size: 9.5px;
  font-weight: 800;
  color: #fca5a5;
}
.opp-chip.ally .opp-rel {
  color: #86efac;
}

.opp-tier {
  font-size: 10.5px;
  font-weight: 700;
}

.bot-tag,
.me-tag {
  font-style: normal;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 800;
  text-transform: uppercase;
}
.bot-tag {
  color: #cbd5e1;
  background: rgba(100, 116, 139, 0.35);
  border: 1px solid rgba(148, 163, 184, 0.4);
}
.me-tag {
  color: #fef08a;
  background: rgba(234, 179, 8, 0.22);
  border: 1px solid rgba(250, 204, 21, 0.5);
}

.opp-more {
  font-size: 11px;
  color: var(--muted);
  padding: 2px 5px;
}

/* Modal chi tiết trận đấu */
.md-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(5, 4, 3, 0.82);
  display: grid;
  place-items: center;
  padding: 18px;
}

.md-modal {
  width: min(920px, 100%);
  max-height: 90vh;
  overflow-y: auto;
  padding: 20px 22px;
  border-radius: 16px;
  border: 1px solid var(--line-strong);
  background: linear-gradient(165deg, #1e1812, #141216 60%, #17130f);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
  display: grid;
  gap: 14px;
}

.md-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.md-title {
  display: flex;
  align-items: center;
  gap: 12px;
}
.md-title h3 {
  margin: 0;
  font-size: 19px;
  color: var(--gold-light);
}

.md-overview {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.md-ov-item {
  padding: 9px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--line);
  display: grid;
  gap: 3px;
}
.md-ov-item span {
  font-size: 11px;
  color: var(--muted);
}
.md-ov-item b {
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.md-loading,
.md-legacy-note,
.md-empty-side {
  font-size: 12.5px;
  margin: 0;
}

.md-compare {
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: rgba(0, 0, 0, 0.25);
  display: grid;
  gap: 10px;
}

.md-cmp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
}

.side-lbl {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 800;
}
.side-lbl.ally { color: #86efac; }
.side-lbl.enemy { color: #fca5a5; }

.md-bar-row {
  display: grid;
  grid-template-columns: 78px minmax(0, 1fr) 78px;
  align-items: center;
  gap: 12px;
}

.bar-val {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.bar-val.left { text-align: right; color: #bbf7d0; }
.bar-val.right { text-align: left; color: #fecaca; }

.bar-center {
  display: grid;
  gap: 4px;
  text-align: center;
}
.bar-center small {
  font-size: 11px;
  color: var(--muted);
}

.bar-track {
  height: 8px;
  border-radius: 99px;
  overflow: hidden;
  display: flex;
  background: rgba(255, 255, 255, 0.08);
}
.bar-fill.left {
  background: linear-gradient(90deg, #16a34a, #4ade80);
}
.bar-fill.right {
  background: linear-gradient(90deg, #f87171, #dc2626);
}

.md-sides-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.md-side-col {
  display: grid;
  gap: 8px;
  align-content: start;
}

.md-pcard {
  padding: 11px 12px;
  border-radius: 11px;
  border: 1px solid rgba(74, 222, 128, 0.24);
  background: rgba(34, 197, 94, 0.05);
  display: grid;
  gap: 9px;
}
.md-pcard.me {
  border-color: rgba(250, 204, 21, 0.55);
  background: rgba(234, 179, 8, 0.09);
}
.md-pcard.enemy {
  border-color: rgba(248, 113, 113, 0.25);
  background: rgba(239, 68, 68, 0.05);
}

.md-pcard-top {
  display: flex;
  align-items: center;
  gap: 9px;
}

.md-pinfo {
  flex: 1;
  min-width: 0;
}
.md-pname {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.md-pname b {
  font-size: 13.5px;
  color: #f8fafc;
}

.md-pgrade {
  display: grid;
  justify-items: end;
  gap: 2px;
}

.md-pstats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
  padding-top: 7px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  text-align: center;
}
.md-pstats span {
  display: block;
  font-size: 10px;
  color: var(--muted);
}
.md-pstats b {
  font-size: 12px;
  color: #f1f5f9;
}

@media (max-width: 760px) {
  .md-overview {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .md-sides-grid {
    grid-template-columns: 1fr;
  }
  .md-pstats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
