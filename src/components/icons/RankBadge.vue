<script setup>
import { computed, useId } from 'vue';
import {
  POINTS_PER_BONUS_STAR,
  STARS_PER_TIER,
  getRankTier,
} from '../../data/rank.data.js';
import { t } from '../../i18n/index.js';

const props = defineProps({
  tier: { type: [String, Number], default: 'SAT' },
  stars: { type: Number, default: 0 },
  points: { type: Number, default: 0 },
  size: { type: Number, default: 72 },
  showLabel: { type: Boolean, default: true },
  showStars: { type: Boolean, default: true },
  showPoints: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
});

const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

const TIER_VISUALS = {
  SAT: {
    c1: '#e2e8f0', c2: '#94a3b8', c3: '#334155',
    rim: '#cbd5e1', core: '#1e293b', glow: 'rgba(148,163,184,0.28)',
    glyph: '鐵', wings: 0, halo: false, sheen: false,
  },
  DONG: {
    c1: '#f0b683', c2: '#b8682d', c3: '#5a2c0e',
    rim: '#e5a46c', core: '#2b1609', glow: 'rgba(184,104,45,0.34)',
    glyph: '銅', wings: 0, halo: false, sheen: false,
  },
  VANG: {
    c1: '#fef08a', c2: '#eab308', c3: '#854d0e',
    rim: '#fde047', core: '#2c1e05', glow: 'rgba(234,179,8,0.42)',
    glyph: '金', wings: 1, halo: false, sheen: true,
  },
  BACH_KIM: {
    c1: '#f0f9ff', c2: '#38bdf8', c3: '#0e7490',
    rim: '#bae6fd', core: '#0c2330', glow: 'rgba(56,189,248,0.46)',
    glyph: '鉑', wings: 1, halo: false, sheen: true,
  },
  KIM_CUONG: {
    c1: '#dbeafe', c2: '#3b82f6', c3: '#1e3a8a',
    rim: '#93c5fd', core: '#0e1b3d', glow: 'rgba(59,130,246,0.52)',
    glyph: '鑽', wings: 1, halo: false, sheen: true,
  },
  TINH_ANH: {
    c1: '#fae8ff', c2: '#c026d3', c3: '#581c87',
    rim: '#f0abfc', core: '#240c38', glow: 'rgba(192,38,211,0.56)',
    glyph: '英', wings: 2, halo: false, sheen: true,
  },
  CAO_THU: {
    c1: '#fee2e2', c2: '#ef4444', c3: '#7f1d1d',
    rim: '#fca5a5', core: '#2d0b0b', glow: 'rgba(239,68,68,0.6)',
    glyph: '高', wings: 2, halo: false, sheen: true,
  },
  CHI_TON: {
    c1: '#fef3c7', c2: '#f97316', c3: '#7c2d12',
    rim: '#fcd34d', core: '#2b1206', glow: 'rgba(249,115,22,0.65)',
    glyph: '尊', wings: 2, halo: true, sheen: true,
  },
  BA_CHU: {
    c1: '#f87171', c2: '#27272a', c3: '#09090b',
    rim: '#f59e0b', core: '#180909', glow: 'rgba(220,38,38,0.72)',
    glyph: '霸', wings: 3, halo: true, sheen: true,
  },
  THIEN_DE: {
    c1: '#fde047', c2: '#fb7185', c3: '#38bdf8',
    rim: '#fef08a', core: '#1f1606', glow: 'rgba(253,224,71,0.85)',
    glyph: '帝', wings: 3, halo: true, sheen: true, prismatic: true,
  },
};

const tierMeta = computed(() => getRankTier(props.tier));
const vis = computed(() => TIER_VISUALS[tierMeta.value.code] || TIER_VISUALS.SAT);
const safeStars = computed(() => Math.max(0, Math.floor(Number(props.stars) || 0)));
const safePoints = computed(() => Math.max(0, Math.floor(Number(props.points) || 0)));
const pointsPct = computed(() => Math.min(100, Math.round((safePoints.value / POINTS_PER_BONUS_STAR) * 100)));
const isInfiniteStars = computed(() => Boolean(tierMeta.value.isTopServer) && safeStars.value > STARS_PER_TIER);
</script>

<template>
  <div
    class="rank-badge"
    :class="{ compact, 'has-glow': vis.sheen, 'is-emperor': vis.prismatic }"
    :style="{ '--rglow': vis.glow, '--rrim': vis.rim }"
    :title="t('app.rankBadgeTitle', { name: tierMeta.name, stars: safeStars, points: safePoints, max: POINTS_PER_BONUS_STAR })"
  >
    <div class="emblem-wrap" :style="{ width: `${size}px`, height: `${size}px` }">
      <svg :width="size" :height="size" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient :id="`rb-bg-${uid}`" x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" :stop-color="vis.c1" />
            <stop offset="50%" :stop-color="vis.c2" />
            <stop offset="100%" :stop-color="vis.c3" />
          </linearGradient>

          <linearGradient v-if="vis.prismatic" :id="`rb-prism-${uid}`" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fde047" />
            <stop offset="25%" stop-color="#fb7185" />
            <stop offset="50%" stop-color="#c084fc" />
            <stop offset="75%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#fde047" />
          </linearGradient>

          <linearGradient :id="`rb-sheen-${uid}`" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.55" />
            <stop offset="38%" stop-color="#ffffff" stop-opacity="0.08" />
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
          </linearGradient>
        </defs>

        <!-- Hào quang xoay cho Chí Tôn / Bá Chủ / Thiên Đế -->
        <g v-if="vis.halo" class="halo-ring">
          <circle
            cx="50"
            cy="50"
            r="44"
            :stroke="vis.prismatic ? `url(#rb-prism-${uid})` : vis.rim"
            stroke-width="2"
            stroke-dasharray="6 5"
            stroke-opacity="0.85"
          />
          <circle
            v-if="vis.prismatic"
            cx="50"
            cy="50"
            r="39"
            stroke="#fef08a"
            stroke-width="1"
            stroke-dasharray="2 6"
            stroke-opacity="0.7"
          />
        </g>

        <!-- Đôi cánh cổ điển (từ Vàng trở lên) -->
        <g v-if="vis.wings >= 1" :fill="vis.prismatic ? `url(#rb-prism-${uid})` : `url(#rb-bg-${uid})`" :stroke="vis.rim" stroke-width="1.2">
          <path d="M22 44L7 32L14 50L9 58L25 56Z" />
          <path d="M78 44L93 32L86 50L91 58L75 56Z" />
        </g>
        <g v-if="vis.wings >= 2" :fill="vis.rim" fill-opacity="0.85">
          <path d="M24 34L12 18L28 28Z" />
          <path d="M76 34L88 18L72 28Z" />
        </g>
        <g v-if="vis.wings >= 3" :fill="vis.prismatic ? '#fef08a' : '#f59e0b'">
          <path d="M50 4L55 15L66 10L60 22H40L34 10L45 15L50 4Z" />
        </g>

        <!-- Khiên ấn triện chính -->
        <path
          d="M50 12L79 24V51C79 69.5 66.2 82.8 50 90C33.8 82.8 21 69.5 21 51V24L50 12Z"
          :fill="vis.prismatic ? `url(#rb-prism-${uid})` : `url(#rb-bg-${uid})`"
          :stroke="vis.rim"
          stroke-width="2.6"
          stroke-linejoin="round"
        />

        <!-- Lõi khiên sâu -->
        <path
          d="M50 20L71.5 29V50.5C71.5 64.8 61.9 75.2 50 81C38.1 75.2 28.5 64.8 28.5 50.5V29L50 20Z"
          :fill="vis.core"
          :stroke="vis.rim"
          stroke-width="1.3"
          stroke-opacity="0.78"
        />

        <!-- Ánh kim chéo -->
        <path
          v-if="vis.sheen"
          d="M50 12L79 24V51C79 69.5 66.2 82.8 50 90C33.8 82.8 21 69.5 21 51V24L50 12Z"
          :fill="`url(#rb-sheen-${uid})`"
        />

        <!-- Chữ Hán ấn triện đại diện bậc -->
        <text
          x="50"
          y="53"
          text-anchor="middle"
          dominant-baseline="central"
          font-size="30"
          font-weight="900"
          font-family="Georgia, 'Times New Roman', serif"
          :fill="vis.prismatic ? `url(#rb-prism-${uid})` : vis.rim"
          stroke="#090705"
          stroke-width="1.2"
          paint-order="stroke"
        >{{ vis.glyph }}</text>
      </svg>
    </div>

    <div class="rb-info">
      <strong v-if="showLabel" class="rb-name">{{ tierMeta.name }}</strong>

      <div v-if="showStars" class="rb-stars">
        <span v-if="isInfiniteStars" class="rb-inf-star">★ {{ safeStars }}</span>
        <template v-else>
          <span
            v-for="i in STARS_PER_TIER"
            :key="i"
            class="rb-star"
            :class="{ lit: i <= safeStars }"
          >★</span>
        </template>
      </div>

      <div v-if="showPoints" class="rb-points">
        <div class="rb-bar">
          <div class="rb-bar-fill" :style="{ width: `${pointsPct}%` }" />
        </div>
        <small>{{ safePoints.toLocaleString('vi-VN') }} / {{ POINTS_PER_BONUS_STAR.toLocaleString('vi-VN') }}</small>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rank-badge {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  user-select: none;
}

.rank-badge.compact {
  flex-direction: row;
  gap: 8px;
}

.emblem-wrap {
  position: relative;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
}

.rank-badge.has-glow .emblem-wrap svg {
  filter: drop-shadow(0 4px 12px var(--rglow));
}

.rank-badge.is-emperor .emblem-wrap svg {
  filter: drop-shadow(0 0 16px rgba(253, 224, 71, 0.78));
}

.halo-ring {
  transform-origin: 50px 50px;
  animation: rbSpin 18s linear infinite;
}

@keyframes rbSpin {
  to {
    transform: rotate(360deg);
  }
}

.rb-info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.rank-badge.compact .rb-info {
  align-items: flex-start;
}

.rb-name {
  font-size: 13px;
  font-weight: 800;
  color: var(--rrim, #f0d79b);
  letter-spacing: 0.02em;
  line-height: 1.15;
}

.rb-stars {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  line-height: 1;
}

.rb-star {
  font-size: 12px;
  color: rgba(148, 136, 118, 0.35);
}

.rb-star.lit {
  color: #fde047;
  text-shadow: 0 0 6px rgba(253, 224, 71, 0.65);
}

.rb-inf-star {
  font-size: 12px;
  font-weight: 800;
  color: #fde047;
  text-shadow: 0 0 8px rgba(253, 224, 71, 0.75);
}

.rb-points {
  margin-top: 3px;
  width: 112px;
  display: grid;
  gap: 2px;
  text-align: center;
}

.rank-badge.compact .rb-points {
  text-align: left;
}

.rb-bar {
  height: 5px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.rb-bar-fill {
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, var(--rrim, #eab308), #fef08a);
  transition: width 0.3s ease;
}

.rb-points small {
  font-size: 10px;
  color: #bfb096;
  font-variant-numeric: tabular-nums;
}
</style>
