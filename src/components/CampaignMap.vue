<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  ArrowUpCircle,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  Lock,
  MapPin,
  Shield,
  Star,
  Swords,
  X,
} from '@lucide/vue';
import { t } from '../i18n/index.js';
import {
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_STAGES,
  CAMPAIGN_STAGE_BY_ID,
  isStageUnlocked,
} from '../data/campaign.data.js';
import { BATTLEFIELD_BIOMES } from '../data/battlefieldBiomes.js';
import { GeneralBannerIcon } from './icons/index.js';
import { useCampaignStore } from '../stores/campaign.store.js';
import UpgradeModal from './UpgradeModal.vue';

const campaign = useCampaignStore();
const showUpgradeModal = ref(false);

const props = defineProps({
  completedStageIds: {
    type: Array,
    default: null,
  },
  playerGold: {
    type: Number,
    default: null,
  },
});

const emit = defineEmits(['deploy']);

/**
 * Tọa độ phần trăm (x%, y%) theo mốc địa lý thực tế trên ảnh bản đồ vuông
 * (/assets/han-imperial-atlas-v1.5.1.png, tỷ lệ 1:1).
 * Khi chuyển sang ảnh rộng 16:9 (/assets/han-imperial-atlas-wide-v1.25.0.webp),
 * tọa độ được ánh xạ tuyến tính khớp khung bản đồ trung tâm.
 */
const SQUARE_COORDS = Object.freeze({
  // Chương 1: Nam Man
  C1_S1: [24.0, 70.0], // Vĩnh Xương
  C1_S2: [33.0, 62.5], // Điền Trì
  C1_S3: [30.5, 74.0], // Động Bát Nạt / Kiến Ninh

  // Chương 2: Mở cõi Tây Nam
  C2_S1: [38.0, 82.0], // Giao Châu (Giao Chỉ)
  C2_S2: [34.0, 91.5], // Lâm Ấp
  C2_S3: [34.0, 50.5], // Ích Châu (Thành Đô)
  C2_S4: [21.5, 39.5], // Khương
  C2_S5: [13.0, 22.5], // Tây Vực

  // Chương 3: Tranh bá Giang Nam
  C3_S1: [73.0, 67.5], // Sơn Việt
  C3_S2: [77.0, 50.0], // Dương Châu (Kiến Nghiệp)
  C3_S3: [57.0, 53.0], // Kinh Châu (Tương Dương)
  C3_S4: [76.0, 42.0], // Từ Châu (Hạ Bì)

  // Chương 4: Bắc phạt Trung Nguyên
  C4_S1: [61.5, 43.0], // Dự Châu (Hứa Đô)
  C4_S2: [81.0, 33.0], // Thanh Châu (Lâm Tri)
  C4_S3: [68.5, 37.0], // Duyện Châu (Trần Lưu)
  C4_S4: [33.0, 30.5], // Lương Châu (Cô Tang)
  C4_S5: [55.0, 30.0], // Tịnh Châu (Tấn Dương)
  C4_S6: [67.0, 28.5], // Ký Châu (Nghiệp Thành)

  // Chương 5: Nhất thống Thiên hạ
  C5_S1: [43.5, 20.0], // Hung Nô
  C5_S2: [60.0, 15.0], // Tiên Ti
  C5_S3: [75.0, 22.0], // U Châu
  C5_S4: [84.0, 17.0], // Ô Hoàn
  C5_S5: [92.5, 24.5], // Cao Câu Ly
  C5_S6: [52.0, 41.0], // Tư Lệ (Lạc Dương — Chung kết)
});

function toWideCoord([sx, sy]) {
  return [
    Math.round((31.35 + sx * 0.459) * 10) / 10,
    Math.round((2.5 + sy * 0.797) * 10) / 10,
  ];
}

const WIDE_QUERY = '(min-width: 900px)';
const isWide = ref(typeof window !== 'undefined' ? window.matchMedia(WIDE_QUERY).matches : true);
let mediaQueryList = null;

function handleMediaChange(event) {
  isWide.value = event.matches;
}

const activeChapterFilter = ref('ALL'); // 'ALL' | 1..5
const selectedStageId = ref(null);
const hoveredStageId = ref(null);

const effectiveCompleted = computed(() => props.completedStageIds ?? campaign.clearedStages);
const effectiveGold = computed(() => props.playerGold ?? campaign.gold);
const completedSet = computed(() => new Set(effectiveCompleted.value || []));

const svgWidth = computed(() => (isWide.value ? 1600 : 1000));
const svgHeight = computed(() => (isWide.value ? 900 : 1000));

function getStagePercent(stageId) {
  const sq = SQUARE_COORDS[stageId] || [50, 50];
  return isWide.value ? toWideCoord(sq) : sq;
}

function getStageState(stageId) {
  if (completedSet.value.has(stageId)) return 'cleared';
  if (isStageUnlocked(stageId, effectiveCompleted.value)) return 'unlocked';
  return 'locked';
}

const nodes = computed(() =>
  CAMPAIGN_STAGES.map((stage) => {
    const [pctX, pctY] = getStagePercent(stage.id);
    const x = (pctX / 100) * svgWidth.value;
    const y = (pctY / 100) * svgHeight.value;
    const state = getStageState(stage.id);
    const chapterMeta = CAMPAIGN_CHAPTERS.find((c) => c.number === stage.chapter);
    const muted = activeChapterFilter.value !== 'ALL' && Number(activeChapterFilter.value) !== stage.chapter;
    return {
      ...stage,
      pctX,
      pctY,
      x,
      y,
      state,
      muted,
      chapterMeta,
    };
  }),
);

const nodeById = computed(() => Object.fromEntries(nodes.value.map((n) => [n.id, n])));

const routes = computed(() => {
  const list = [];
  for (const node of nodes.value) {
    const reqs = node.unlockCondition?.requiredStageIds || [];
    for (const reqId of reqs) {
      const from = nodeById.value[reqId];
      if (!from) continue;
      const dx = node.x - from.x;
      const dy = node.y - from.y;
      const dist = Math.hypot(dx, dy) || 1;
      // Uốn cong nhẹ đường nối cho tự nhiên trên bản đồ cổ
      const curve = Math.min(36, dist * 0.14) * (node.order % 2 === 0 ? 1 : -1);
      const cx = (from.x + node.x) / 2 - (dy / dist) * curve;
      const cy = (from.y + node.y) / 2 + (dx / dist) * curve;
      const sameChapter = from.chapter === node.chapter;
      let status = 'locked';
      if (from.state === 'cleared' && node.state === 'cleared') status = 'cleared';
      else if (from.state === 'cleared' && node.state === 'unlocked') status = 'active';
      const muted =
        activeChapterFilter.value !== 'ALL' &&
        Number(activeChapterFilter.value) !== node.chapter &&
        Number(activeChapterFilter.value) !== from.chapter;

      list.push({
        id: `${from.id}->${node.id}`,
        d: `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${node.x.toFixed(1)} ${node.y.toFixed(1)}`,
        status,
        sameChapter,
        muted,
      });
    }
  }
  return list;
});

const selectedStage = computed(() => {
  if (!selectedStageId.value) return null;
  const node = nodeById.value[selectedStageId.value];
  if (!node) return null;
  const biomeMeta = BATTLEFIELD_BIOMES[node.biome] || null;
  const missingReqs = (node.unlockCondition?.requiredStageIds || [])
    .filter((id) => !completedSet.value.has(id))
    .map((id) => CAMPAIGN_STAGE_BY_ID[id]?.name || id);
  return { ...node, biomeMeta, missingReqs };
});

const progressPct = computed(() =>
  CAMPAIGN_STAGES.length ? Math.round((completedSet.value.size / CAMPAIGN_STAGES.length) * 100) : 0,
);

function selectDefaultStage() {
  const nextPlayable = CAMPAIGN_STAGES.find(
    (s) => !completedSet.value.has(s.id) && isStageUnlocked(s.id, effectiveCompleted.value),
  );
  selectedStageId.value = nextPlayable?.id || CAMPAIGN_STAGES[CAMPAIGN_STAGES.length - 1]?.id || null;
}

function handleNodeClick(node) {
  selectedStageId.value = node.id;
}

// DEBUG TẠM: in tọa độ { x, y } theo % ra Console khi click lên ảnh bản đồ
function handleMapDebugClick(event) {
  if (event.target?.closest?.('.stage-node')) return;
  const rect = event.currentTarget.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = Number((((event.clientX - rect.left) / rect.width) * 100).toFixed(1));
  const y = Number((((event.clientY - rect.top) / rect.height) * 100).toFixed(1));
  const squareCoords = isWide.value
    ? [Number(((x - 31.35) / 0.459).toFixed(1)), Number(((y - 2.5) / 0.797).toFixed(1))]
    : [x, y];
  console.log('[CampaignMap Debug]', {
    x,
    y,
    mode: isWide.value ? 'wide' : 'square',
    squareCoords,
  });
}

function handleDeploy() {
  if (!selectedStage.value || selectedStage.value.state === 'locked') return;
  emit('deploy', CAMPAIGN_STAGE_BY_ID[selectedStage.value.id]);
}

function shortLabel(node) {
  return node.featuredCities?.[0] || node.name;
}

watch(
  effectiveCompleted,
  () => {
    if (!selectedStageId.value) selectDefaultStage();
  },
  { deep: true },
);

onMounted(() => {
  if (typeof window !== 'undefined' && window.matchMedia) {
    mediaQueryList = window.matchMedia(WIDE_QUERY);
    isWide.value = mediaQueryList.matches;
    mediaQueryList.addEventListener('change', handleMediaChange);
  }
  selectDefaultStage();
});

onBeforeUnmount(() => {
  if (mediaQueryList) {
    mediaQueryList.removeEventListener('change', handleMediaChange);
  }
});
</script>

<template>
  <section class="campaign-shell panel">
    <header class="campaign-head">
      <div class="campaign-title">
        <span class="eyebrow"><Compass :size="12" /> {{ t('campaign.eyebrow') }}</span>
        <h2>{{ t('campaign.title') }}</h2>
      </div>

      <div class="campaign-stats">
        <div class="gold-pill">
          <Coins :size="15" /> <b>{{ effectiveGold.toLocaleString('vi-VN') }}</b> {{ t('campaign.gold') }}
        </div>
        <button
          type="button"
          class="button button-secondary upgrade-open-btn"
          @click="showUpgradeModal = true"
        >
          <ArrowUpCircle :size="16" /> {{ t('campaign.upgrade') }}
          <i v-if="campaign.canAffordAny" class="afford-dot" :title="t('campaign.canAfford')" />
        </button>
        <div class="progress-box">
          <div class="progress-text">
            <span>{{ t('campaign.progress') }}</span>
            <b>{{ t('campaign.progressVal', { done: completedSet.size, total: CAMPAIGN_STAGES.length, pct: progressPct }) }}</b>
          </div>
          <div class="progress-track">
            <div class="progress-fill" :style="{ width: `${progressPct}%` }" />
          </div>
        </div>
      </div>
    </header>

    <div class="campaign-toolbar">
      <div class="chapter-pills">
        <button
          type="button"
          :class="{ active: activeChapterFilter === 'ALL' }"
          @click="activeChapterFilter = 'ALL'"
        >
          {{ t('campaign.allMap') }}
        </button>
        <button
          v-for="ch in CAMPAIGN_CHAPTERS"
          :key="ch.id"
          type="button"
          :class="{ active: activeChapterFilter === ch.number }"
          :title="ch.name"
          @click="activeChapterFilter = ch.number"
        >
          Ch.{{ ch.number }}
        </button>
      </div>

      <div class="map-legend">
        <span><i class="dot cleared" /> {{ t('campaign.cleared') }}</span>
        <span><i class="dot unlocked" /> {{ t('campaign.unlocked') }}</span>
        <span><i class="dot locked" /> {{ t('campaign.locked') }}</span>
        <span><i class="dot boss" /> {{ t('campaign.boss') }}</span>
      </div>
    </div>

    <div class="campaign-body" :class="{ 'has-panel': Boolean(selectedStage) }">
      <div class="map-stage" :class="{ wide: isWide }" @click="handleMapDebugClick">
        <picture class="map-picture">
          <source :media="WIDE_QUERY" srcset="/assets/han-imperial-atlas-wide-v1.25.0.webp" type="image/webp" />
          <img
            src="/assets/han-imperial-atlas-v1.5.1.png"
            :alt="t('campaign.mapAlt')"
            class="map-bg"
            draggable="false"
          />
        </picture>

        <div class="map-vignette" />

        <svg
          class="map-overlay"
          :viewBox="`0 0 ${svgWidth} ${svgHeight}`"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          :aria-label="t('campaign.mapAria')"
        >
          <defs>
            <filter id="cm-glow-gold" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="cm-glow-jade" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <!-- Đường nối các ải -->
          <g class="routes-layer">
            <path
              v-for="rt in routes"
              :key="rt.id"
              :d="rt.d"
              class="route-path"
              :class="[rt.status, { cross: !rt.sameChapter, muted: rt.muted }]"
            />
          </g>

          <!-- Các điểm thành / ải -->
          <g class="nodes-layer">
            <g
              v-for="node in nodes"
              :key="node.id"
              class="stage-node"
              :class="[
                node.state,
                {
                  boss: node.isBoss,
                  selected: selectedStageId === node.id,
                  hovered: hoveredStageId === node.id,
                  muted: node.muted,
                },
              ]"
              :transform="`translate(${node.x.toFixed(1)}, ${node.y.toFixed(1)})`"
              tabindex="0"
              role="button"
              :aria-label="t('campaign.nodeAria', { name: node.name, ch: node.chapter })"
              @click="handleNodeClick(node)"
              @keydown.enter.prevent="handleNodeClick(node)"
              @mouseenter="hoveredStageId = node.id"
              @mouseleave="hoveredStageId = null"
            >
              <!-- Vòng nhấp nháy nổi bật cho ải đang mở -->
              <circle
                v-if="node.state === 'unlocked'"
                :r="node.isBoss ? 24 : 19"
                class="pulse-ring"
              />
              <circle
                v-if="selectedStageId === node.id"
                :r="node.isBoss ? 25 : 21"
                class="select-ring"
              />

              <!-- Vùng click rộng -->
              <circle r="24" fill="transparent" />

              <!-- Thân marker -->
              <circle
                :r="node.isBoss ? 15 : 11.5"
                class="node-core"
                :filter="
                  node.state === 'unlocked'
                    ? 'url(#cm-glow-gold)'
                    : node.state === 'cleared'
                      ? 'url(#cm-glow-jade)'
                      : undefined
                "
              />

              <!-- Biểu tượng trong marker -->
              <g v-if="node.state === 'cleared'" class="node-icon">
                <path d="M -4.5 0.5 L -1.2 3.8 L 5 -3.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
              </g>
              <g v-else-if="node.state === 'locked'" class="node-icon">
                <rect x="-4" y="-0.5" width="8" height="6" rx="1.2" fill="currentColor" />
                <path d="M -2.5 -0.5 V -2.6 A 2.5 2.5 0 0 1 2.5 -2.6 V -0.5" fill="none" stroke="currentColor" stroke-width="1.6" />
              </g>
              <g v-else class="node-icon">
                <text
                  v-if="node.isBoss"
                  y="4.5"
                  text-anchor="middle"
                  font-size="13"
                  font-weight="800"
                  fill="currentColor"
                >★</text>
                <circle v-else r="3.6" fill="currentColor" />
              </g>

              <!-- Nhãn tên thành -->
              <g
                class="node-label"
                :transform="`translate(0, ${node.isBoss ? 29 : 24})`"
              >
                <rect
                  :x="-(shortLabel(node).length * 3.4 + 8)"
                  y="-9"
                  :width="shortLabel(node).length * 6.8 + 16"
                  height="16"
                  rx="4"
                  class="label-bg"
                />
                <text y="2.5" text-anchor="middle" class="label-text">
                  {{ shortLabel(node) }}
                </text>
              </g>
            </g>
          </g>
        </svg>
      </div>

      <!-- Panel chi tiết ải -->
      <aside v-if="selectedStage" class="stage-panel">
        <header class="stage-panel-head">
          <div>
            <div class="stage-badges">
              <span class="badge-ch">{{ t('campaign.stageBadge', { ch: selectedStage.chapter, order: selectedStage.order }) }}</span>
              <span v-if="selectedStage.isBoss" class="badge-boss"><Crown :size="11" /> BOSS</span>
              <span v-if="selectedStage.state === 'cleared'" class="badge-cleared">
                <CheckCircle2 :size="11" /> {{ t('campaign.cleared') }}
              </span>
              <span v-else-if="selectedStage.state === 'locked'" class="badge-locked">
                <Lock :size="11" /> {{ t('campaign.locked') }}
              </span>
            </div>
            <h3>{{ selectedStage.name }}</h3>
            <p class="stage-loc">
              <MapPin :size="13" />
              {{ selectedStage.featuredCities?.join(' · ') }}
            </p>
          </div>
          <button
            type="button"
            class="icon-button close-btn"
            :title="t('campaign.closePanel')"
            @click="selectedStageId = null"
          >
            <X :size="16" />
          </button>
        </header>

        <p class="stage-desc">{{ selectedStage.description }}</p>

        <div class="stage-metrics">
          <div class="metric">
            <span>{{ t('campaign.difficulty') }}</span>
            <div class="stars" :aria-label="t('campaign.diffAria', { n: selectedStage.difficulty })">
              <Star
                v-for="i in 5"
                :key="i"
                :size="14"
                :class="{ filled: i <= selectedStage.difficulty }"
              />
            </div>
          </div>

          <div class="metric">
            <span>{{ t('campaign.reward') }}</span>
            <b class="gold-val">
              <Coins :size="14" /> {{ t('campaign.rewardVal', { gold: selectedStage.rewardGold.toLocaleString('vi-VN') }) }}
            </b>
          </div>

          <div v-if="selectedStage.biomeMeta" class="metric full">
            <span>{{ t('campaign.terrain') }}</span>
            <b>{{ selectedStage.biomeMeta.icon }} {{ selectedStage.biomeMeta.name }}</b>
          </div>

          <div class="metric full">
            <span>{{ t('campaign.enemyForce') }}</span>
            <b>
              <Shield :size="13" class="inline-ico" />
              {{ t('campaign.startingTroops', { n: selectedStage.botConfig.startingTroops }) }}
              {{ t('campaign.enemyGenerals', { n: selectedStage.botConfig.generals.length, lv: selectedStage.botConfig.generalLevel }) }}
            </b>
            <div class="enemy-banners">
              <GeneralBannerIcon
                v-for="role in selectedStage.botConfig.generals.slice(0, 6)"
                :key="role"
                :role="role"
                :size="22"
                :title="role"
              />
            </div>
          </div>
        </div>

        <div v-if="selectedStage.state === 'locked'" class="lock-notice">
          <Lock :size="15" />
          <span>{{ t('campaign.reqHint', { reqs: selectedStage.missingReqs.join(', ') }) }}</span>
        </div>

        <div class="stage-panel-foot">
          <button
            type="button"
            class="button button-primary button-full deploy-btn"
            :disabled="selectedStage.state === 'locked'"
            @click="handleDeploy"
          >
            <Lock v-if="selectedStage.state === 'locked'" :size="16" />
            <Swords v-else :size="16" />
            {{
              selectedStage.state === 'locked'
                ? t('campaign.btnLocked')
                : selectedStage.state === 'cleared'
                  ? t('campaign.btnReplay')
                  : t('campaign.btnDeploy')
            }}
          </button>
        </div>
      </aside>
    </div>

    <UpgradeModal v-if="showUpgradeModal" @close="showUpgradeModal = false" />
  </section>
</template>

<style scoped>
.campaign-shell {
  padding: 20px;
  display: grid;
  gap: 14px;
}

.campaign-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
}

.campaign-title .eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.campaign-title h2 {
  margin: 4px 0 0;
  font-size: 24px;
}

.campaign-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.gold-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 13px;
  border-radius: 10px;
  border: 1px solid var(--line-strong);
  background: rgba(216, 174, 98, 0.12);
  color: var(--gold-light);
  font-size: 13px;
}

.upgrade-open-btn {
  position: relative;
  min-height: 36px;
  padding: 0 14px;
}

.afford-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #77d49b;
  box-shadow: 0 0 0 3px rgba(119, 212, 155, 0.28);
}

.progress-box {
  min-width: 220px;
  display: grid;
  gap: 5px;
}

.progress-text {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  color: var(--muted);
}

.progress-text b {
  color: var(--gold-light);
}

.progress-track {
  height: 7px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, #6eaa85, #f0d18d);
  transition: width 0.3s ease;
}

.campaign-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}

.chapter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chapter-pills button {
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.025);
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: 0.16s ease;
}

.chapter-pills button:hover {
  color: var(--ink);
  border-color: var(--line-strong);
}

.chapter-pills button.active {
  color: #21170a;
  border-color: #e1ba72;
  background: linear-gradient(135deg, #f0d18d, #c99340);
}

.map-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12px;
  color: var(--muted);
}

.map-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.map-legend .dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
}

.map-legend .dot.cleared {
  background: #77d49b;
  box-shadow: 0 0 6px rgba(119, 212, 155, 0.7);
}

.map-legend .dot.unlocked {
  background: #ffd166;
  box-shadow: 0 0 8px rgba(255, 209, 102, 0.9);
}

.map-legend .dot.locked {
  background: #5b5246;
  border: 1px solid #8a7d6a;
}

.map-legend .dot.boss {
  background: #c84b42;
  border: 1.5px solid #ffd166;
}

.campaign-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.campaign-body.has-panel {
  grid-template-columns: minmax(0, 1fr) 330px;
}

.map-stage {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--line-strong);
  background: #231c13;
  box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.45);
}

.map-stage.wide {
  aspect-ratio: 16 / 9;
}

.map-picture,
.map-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
  user-select: none;
  pointer-events: none;
}

.map-vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(circle at center, transparent 58%, rgba(14, 11, 7, 0.48) 100%);
  box-shadow: inset 0 0 0 2px rgba(216, 174, 98, 0.18);
}

.map-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

/* Đường nối */
.route-path {
  fill: none;
  stroke-linecap: round;
  transition: opacity 0.2s ease;
}

.route-path.locked {
  stroke: rgba(38, 30, 20, 0.55);
  stroke-width: 2.2;
  stroke-dasharray: 5 6;
}

.route-path.cleared {
  stroke: #f0cf7b;
  stroke-width: 3.2;
  stroke-opacity: 0.9;
}

.route-path.active {
  stroke: #ffe07d;
  stroke-width: 3.4;
  stroke-dasharray: 8 6;
  animation: routeDash 1.1s linear infinite;
}

.route-path.cross {
  stroke-opacity: 0.72;
}

.route-path.muted {
  opacity: 0.18;
}

@keyframes routeDash {
  to {
    stroke-dashoffset: -14;
  }
}

/* Điểm thành */
.stage-node {
  cursor: pointer;
  outline: none;
  transition: opacity 0.2s ease;
}

.stage-node.muted {
  opacity: 0.28;
}

.stage-node .node-core {
  stroke-width: 2.4;
  transition: transform 0.16s ease, fill 0.16s ease;
}

.stage-node:hover .node-core,
.stage-node:focus-visible .node-core,
.stage-node.selected .node-core {
  transform: scale(1.16);
}

.stage-node.cleared .node-core {
  fill: #3d9a66;
  stroke: #f3dc9b;
}
.stage-node.cleared .node-icon {
  color: #fff6dc;
}

.stage-node.unlocked .node-core {
  fill: #d89b2d;
  stroke: #fff1bf;
}
.stage-node.unlocked.boss .node-core {
  fill: #b83b32;
  stroke: #ffe285;
}
.stage-node.unlocked .node-icon {
  color: #fff7dc;
}

.stage-node.locked .node-core {
  fill: rgba(44, 38, 30, 0.86);
  stroke: rgba(168, 152, 126, 0.65);
}
.stage-node.locked .node-icon {
  color: rgba(214, 200, 176, 0.72);
}

.pulse-ring {
  fill: rgba(255, 209, 102, 0.28);
  stroke: #ffe07d;
  stroke-width: 2;
  transform-origin: center;
  animation: nodePulse 1.7s ease-out infinite;
}

.stage-node.boss .pulse-ring {
  fill: rgba(224, 92, 82, 0.3);
  stroke: #ff8a80;
}

.select-ring {
  fill: none;
  stroke: #fff5cc;
  stroke-width: 2.4;
  stroke-dasharray: 4 3;
}

@keyframes nodePulse {
  0% {
    transform: scale(0.72);
    opacity: 0.95;
  }
  100% {
    transform: scale(1.75);
    opacity: 0;
  }
}

.label-bg {
  fill: rgba(18, 14, 10, 0.82);
  stroke: rgba(216, 174, 98, 0.35);
  stroke-width: 0.8;
}

.stage-node.locked .label-bg {
  fill: rgba(18, 14, 10, 0.62);
  stroke: rgba(140, 126, 104, 0.25);
}

.label-text {
  fill: #f6ebd5;
  font-size: 10.5px;
  font-weight: 700;
  font-family: Inter, "Segoe UI", sans-serif;
  pointer-events: none;
}

.stage-node.locked .label-text {
  fill: #b9ae9a;
}

.stage-node.selected .label-bg {
  fill: rgba(48, 34, 16, 0.95);
  stroke: #f0cf7b;
}

/* Panel chi tiết bên cạnh */
.stage-panel {
  padding: 18px;
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  background: linear-gradient(160deg, rgba(35, 28, 19, 0.96), rgba(20, 16, 12, 0.98));
  display: grid;
  gap: 14px;
}

.stage-panel-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.stage-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 6px;
}

.badge-ch {
  padding: 2px 7px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: var(--gold-light);
  background: rgba(216, 174, 98, 0.14);
  border: 1px solid var(--line-strong);
}

.badge-boss,
.badge-cleared,
.badge-locked {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 800;
}

.badge-boss {
  color: #ffd3cf;
  background: rgba(190, 70, 62, 0.28);
  border: 1px solid rgba(235, 110, 100, 0.45);
}

.badge-cleared {
  color: #b8e8ca;
  background: rgba(78, 168, 116, 0.22);
  border: 1px solid rgba(110, 196, 146, 0.4);
}

.badge-locked {
  color: #cfc4b2;
  background: rgba(120, 110, 96, 0.2);
  border: 1px solid rgba(160, 148, 130, 0.35);
}

.stage-panel-head h3 {
  margin: 0 0 4px;
  font-size: 19px;
  line-height: 1.25;
}

.stage-loc {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
}

.close-btn {
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
}

.stage-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: #dfd2b9;
  padding: 10px 12px;
  border-left: 2px solid var(--gold);
  background: rgba(216, 174, 98, 0.06);
  border-radius: 0 8px 8px 0;
}

.stage-metrics {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.metric {
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.025);
  display: grid;
  gap: 4px;
}

.metric.full {
  grid-column: 1 / -1;
}

.metric span {
  font-size: 11px;
  color: var(--muted);
}

.metric b {
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.gold-val {
  color: var(--gold-light);
}

.stars {
  display: inline-flex;
  gap: 2px;
  color: #4f463a;
}

.stars .filled {
  color: #f0c259;
  fill: #f0c259;
}

.inline-ico {
  color: var(--gold);
}

.enemy-banners {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.lock-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(190, 85, 76, 0.35);
  background: rgba(190, 85, 76, 0.1);
  color: #f6b7b2;
  font-size: 12px;
  line-height: 1.45;
}

.deploy-btn {
  min-height: 44px;
  font-size: 14px;
}

@media (max-width: 1100px) {
  .campaign-body.has-panel {
    grid-template-columns: 1fr;
  }
}
</style>
