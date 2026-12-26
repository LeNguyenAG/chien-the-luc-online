<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ChevronLeft, ChevronRight, Lock, Sparkles, X } from '@lucide/vue';
import {
  GEAR_SLOTS,
  HERO_ARCHETYPES,
  HERO_FOUR_AXIS_META,
  REVIVE_ELIXIR_META,
  getGearTierMeta,
  getGearUpgradeCost,
} from '../data/generalsRoster.data.js';

const props = defineProps({
  heroes: { type: Array, default: () => [] },
  heroId: { type: String, default: null },
  gold: { type: Number, default: 0 },
  universalShards: { type: Number, default: 0 },
  forgeStones: { type: Number, default: 0 },
  busy: { type: Boolean, default: false },
});

const emit = defineEmits(['close', 'select-hero', 'star-up', 'upgrade-gear', 'open-revive', 'go-recruit']);

const slideDir = ref('next');

const currentIndex = computed(() => {
  if (!props.heroId || !props.heroes.length) return -1;
  return props.heroes.findIndex((h) => h.id === props.heroId);
});

const hero = computed(() => (currentIndex.value >= 0 ? props.heroes[currentIndex.value] : null));

const prevHero = computed(() => {
  if (!props.heroes.length || currentIndex.value < 0) return null;
  const idx = (currentIndex.value - 1 + props.heroes.length) % props.heroes.length;
  return props.heroes[idx];
});

const nextHero = computed(() => {
  if (!props.heroes.length || currentIndex.value < 0) return null;
  const idx = (currentIndex.value + 1) % props.heroes.length;
  return props.heroes[idx];
});

const FACTION_META = Object.freeze({
  'Ngụy': { color: '#60a5fa', bg: 'rgba(37, 99, 235, 0.22)', border: 'rgba(96, 165, 250, 0.6)' },
  'Thục': { color: '#4ade80', bg: 'rgba(22, 163, 74, 0.22)', border: 'rgba(74, 222, 128, 0.6)' },
  'Ngô': { color: '#fb923c', bg: 'rgba(234, 88, 12, 0.22)', border: 'rgba(251, 146, 60, 0.6)' },
  'Hán': { color: '#facc15', bg: 'rgba(202, 138, 4, 0.22)', border: 'rgba(250, 204, 21, 0.6)' },
  'Viên': { color: '#c084fc', bg: 'rgba(147, 51, 234, 0.22)', border: 'rgba(192, 132, 252, 0.6)' },
});

const factionStyle = computed(() => FACTION_META[hero.value?.faction] || FACTION_META['Hán']);

// Tính tọa độ Tứ Diện Radar (SVG 180x180, tâm 90,90, bán kính tối đa 62)
const RADAR_CX = 90;
const RADAR_CY = 90;
const RADAR_R = 60;

function diamondPoints(ratio) {
  const r = RADAR_R * ratio;
  return `${RADAR_CX},${RADAR_CY - r} ${RADAR_CX + r},${RADAR_CY} ${RADAR_CX},${RADAR_CY + r} ${RADAR_CX - r},${RADAR_CY}`;
}

const radarData = computed(() => {
  const fa = hero.value?.bonuses?.fourAttr;
  const t = fa?.total || { might: 70, intellect: 70, command: 70, charm: 70 };
  const rMight = Math.max(0.12, Math.min(1, t.might / 100)) * RADAR_R;
  const rInt = Math.max(0.12, Math.min(1, t.intellect / 100)) * RADAR_R;
  const rCmd = Math.max(0.12, Math.min(1, t.command / 100)) * RADAR_R;
  const rCharm = Math.max(0.12, Math.min(1, t.charm / 100)) * RADAR_R;

  const pts = [
    { key: 'might', x: RADAR_CX, y: RADAR_CY - rMight, val: t.might, over: Math.max(0, t.might - 100), color: '#fb7185' },
    { key: 'intellect', x: RADAR_CX + rInt, y: RADAR_CY, val: t.intellect, over: Math.max(0, t.intellect - 100), color: '#a78bfa' },
    { key: 'command', x: RADAR_CX, y: RADAR_CY + rCmd, val: t.command, over: Math.max(0, t.command - 100), color: '#38bdf8' },
    { key: 'charm', x: RADAR_CX - rCharm, y: RADAR_CY, val: t.charm, over: Math.max(0, t.charm - 100), color: '#facc15' },
  ];
  return {
    polygon: pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    pts,
    profileLabel: fa?.profileLabel || 'Danh Tướng',
    avg: fa?.avg || 70,
    base: fa?.base || t,
    bonus: fa?.bonus || { might: 0, intellect: 0, command: 0, charm: 0 },
    over: fa?.over || { might: 0, intellect: 0, command: 0, charm: 0 },
    overTotal: fa?.overTotal || 0,
    total: t,
  };
});

const starUpStatus = computed(() => {
  const h = hero.value;
  if (!h?.isOwned || !h.nextNeedShards) {
    return { enoughShards: true, enoughGold: true, missingShards: 0, missingGold: 0, label: '' };
  }
  const haveShards = Number(h.shards || 0) + Number(props.universalShards || 0);
  const needShards = Number(h.nextNeedShards || 0);
  const needGold = Number(h.nextStarGold || 0);
  const missingShards = Math.max(0, needShards - haveShards);
  const missingGold = Math.max(0, needGold - Number(props.gold || 0));
  const enoughShards = missingShards === 0;
  const enoughGold = missingGold === 0;
  let label = `⭐ Đột Phá ${h.stars + 1}★`;
  if (!enoughShards) label = `🧩 Thiếu ${missingShards} mảnh`;
  else if (!enoughGold) label = `🪙 Thiếu ${missingGold.toLocaleString('vi-VN')} vàng`;
  return { enoughShards, enoughGold, missingShards, missingGold, haveShards, needShards, needGold, label };
});

function goPrev() {
  if (!prevHero.value) return;
  slideDir.value = 'prev';
  emit('select-hero', prevHero.value.id);
}

function goNext() {
  if (!nextHero.value) return;
  slideDir.value = 'next';
  emit('select-hero', nextHero.value.id);
}

let touchStartX = 0;
let touchStartY = 0;

function onTouchStart(e) {
  const t = e.touches?.[0];
  if (!t) return;
  touchStartX = t.clientX;
  touchStartY = t.clientY;
}

function onTouchEnd(e) {
  const t = e.changedTouches?.[0];
  if (!t || props.heroes.length <= 1) return;
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;
  if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.35) {
    if (dx < 0) goNext();
    else goPrev();
  }
}

function handleKeydown(e) {
  if (!hero.value) return;
  if (e.key === 'Escape') {
    emit('close');
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    goPrev();
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    goNext();
  }
}

watch(
  () => props.heroId,
  (val) => {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = val ? 'hidden' : '';
    }
  },
);

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (typeof document !== 'undefined') {
    document.body.style.overflow = '';
  }
});
</script>

<template>
  <Teleport to="body">
    <Transition name="hs-fade" :duration="{ enter: 210, leave: 160 }">
      <div v-if="hero" class="hs-backdrop" @click.self="emit('close')">
        <div class="hs-stage-outer">
          <!-- Nút mũi tên trái (Desktop bên hông) -->
          <button
            v-if="heroes.length > 1"
            type="button"
            class="hs-side-arrow left"
            :title="`Tướng trước: ${prevHero?.name || ''}`"
            @click="goPrev"
          >
            <ChevronLeft :size="24" />
          </button>

          <!-- Khung Trang Xem Võ Tướng Riêng (cố định kích thước, mượt 60fps) -->
          <div
            class="hs-modal"
            :style="{ '--rc': hero.rMeta.color, '--rb': hero.rMeta.border }"
            @touchstart.passive="onTouchStart"
            @touchend.passive="onTouchEnd"
          >
            <header class="hs-topbar">
              <div class="hs-top-left">
                <span class="hs-eyebrow">📜 DANH TƯỚNG LỤC · CHÍNH SỬ TAM QUỐC</span>
                <span class="hs-counter">{{ currentIndex + 1 }} / {{ heroes.length }}</span>
                <span
                  class="hs-faction-pill"
                  :style="{ color: factionStyle.color, background: factionStyle.bg, borderColor: factionStyle.border }"
                >
                  Phe {{ hero.faction || 'Hán' }}
                </span>
                <span v-if="hero.holdingRole" class="hs-holding-pill">⚔️ Đang giữ: {{ hero.holdingRole }}</span>
              </div>
              <button type="button" class="hs-close-btn" title="Đóng (Esc)" @click="emit('close')">
                <X :size="17" />
              </button>
            </header>

            <Transition :name="slideDir === 'next' ? 'hs-next' : 'hs-prev'" mode="out-in">
              <div :key="hero.id" class="hs-body">
                <!-- CỘT TRÁI: CHÂN DUNG PHÓNG TO + TỨ DIỆN RADAR (1-100) -->
                <aside class="hs-left-col">
                  <div class="hs-portrait-card">
                    <div class="hs-portrait-aura" :style="{ background: `radial-gradient(circle at 50% 42%, ${hero.rMeta.glow}, transparent 70%)` }" />
                    <div class="hs-portrait-row">
                      <button
                        v-if="heroes.length > 1"
                        type="button"
                        class="hs-mob-arrow left"
                        aria-label="Tướng trước"
                        @click="goPrev"
                      >
                        <ChevronLeft :size="18" />
                      </button>
                      <div class="hs-portrait-frame" :class="{ locked: !hero.isOwned, fallen: hero.isFallen }">
                        <img
                          :src="hero.portrait"
                          :alt="hero.name"
                          class="hs-portrait-img"
                          decoding="async"
                        />
                        <span class="hs-rar-ribbon" :style="{ background: hero.rMeta.color }">{{ hero.rarity }} · {{ hero.rMeta.label }}</span>
                        <span
                          class="hs-arch-ribbon"
                          :style="{ color: hero.bonuses.archetype.color, borderColor: hero.bonuses.archetype.border, background: 'rgba(10,14,24,0.88)' }"
                        >
                          {{ hero.bonuses.archetype.icon }} {{ hero.bonuses.archetype.label }}
                        </span>
                        <span v-if="!hero.isOwned" class="hs-lock-stamp"><Lock :size="13" /> Chưa Sở Hữu</span>
                        <span v-else-if="hero.isFallen" class="hs-fallen-stamp">🕯️ TỬ TRẬN</span>
                      </div>
                      <button
                        v-if="heroes.length > 1"
                        type="button"
                        class="hs-mob-arrow right"
                        aria-label="Tướng kế tiếp"
                        @click="goNext"
                      >
                        <ChevronRight :size="18" />
                      </button>
                    </div>

                    <div class="hs-nameplate">
                      <h2>
                        {{ hero.name }}
                        <small v-if="hero.courtesyName">tự {{ hero.courtesyName }}</small>
                      </h2>
                      <div class="hs-sub-row">
                        <span class="hs-title-text">{{ hero.title }}</span>
                        <span v-if="hero.isOwned" class="hs-stars">{{ '★'.repeat(hero.stars) }}{{ '☆'.repeat(5 - hero.stars) }}</span>
                      </div>
                    </div>
                  </div>

                  <!-- BIỂU ĐỒ TỨ DIỆN (VÕ LỰC · TRÍ LỰC · CHỈ HUY · MỊ LỰC) -->
                  <section class="hs-radar-card">
                    <div class="hs-radar-head">
                      <span>🧭 Tứ Diện Võ Tướng</span>
                      <span class="hs-profile-tag">{{ radarData.profileLabel }} · TB {{ radarData.avg }}</span>
                    </div>

                    <div class="hs-radar-content">
                      <svg class="hs-radar-svg" viewBox="0 0 180 180" aria-label="Biểu đồ tứ diện võ tướng">
                        <!-- 3 lớp tứ diện nền -->
                        <polygon :points="diamondPoints(1)" class="radar-ring outer" />
                        <polygon :points="diamondPoints(0.66)" class="radar-ring" />
                        <polygon :points="diamondPoints(0.33)" class="radar-ring" />
                        <!-- Trục chữ thập -->
                        <line x1="90" y1="30" x2="90" y2="150" class="radar-axis" />
                        <line x1="30" y1="90" x2="150" y2="90" class="radar-axis" />
                        <!-- Đa giác giá trị -->
                        <polygon
                          :points="radarData.polygon"
                          class="radar-shape"
                          :style="{ fill: hero.rMeta.color, stroke: hero.rMeta.color }"
                        />
                        <!-- 4 đỉnh chấm sáng (đỉnh Phá Cực > 100 phát viền vàng kim!) -->
                        <circle
                          v-for="pt in radarData.pts"
                          :key="pt.key"
                          :cx="pt.x"
                          :cy="pt.y"
                          :r="pt.over > 0 ? 4.8 : 3.8"
                          :fill="pt.over > 0 ? '#fef08a' : pt.color"
                          :stroke="pt.over > 0 ? '#f59e0b' : '#0b101c'"
                          :stroke-width="pt.over > 0 ? 1.8 : 1.3"
                        />
                        <!-- Nhãn 4 cực -->
                        <text x="90" y="17" text-anchor="middle" class="radar-lbl" fill="#fb7185">Võ {{ radarData.total.might }}</text>
                        <text x="163" y="94" text-anchor="middle" class="radar-lbl" fill="#a78bfa">Trí</text>
                        <text x="90" y="168" text-anchor="middle" class="radar-lbl" fill="#38bdf8">Thống {{ radarData.total.command }}</text>
                        <text x="17" y="94" text-anchor="middle" class="radar-lbl" fill="#facc15">Mị</text>
                      </svg>

                      <div class="hs-attr-bars">
                        <div v-for="ax in HERO_FOUR_AXIS_META" :key="ax.key" class="hs-bar-row">
                          <div class="hs-bar-top">
                            <span>{{ ax.icon }} {{ ax.label }}</span>
                            <b :style="{ color: radarData.over[ax.key] > 0 ? '#fef08a' : ax.color }">
                              {{ radarData.total[ax.key] }}
                              <em v-if="radarData.over[ax.key] > 0" class="over-tag" title="Phá Cực >100: chuyển thẳng thành thưởng thực chiến khi ra trận!">✨+{{ radarData.over[ax.key] }}</em>
                              <em v-else-if="hero.isOwned && radarData.bonus[ax.key] > 0">+{{ radarData.bonus[ax.key] }}</em>
                            </b>
                          </div>
                          <div class="hs-bar-track">
                            <div
                              class="hs-bar-fill"
                              :class="{ 'is-over': radarData.over[ax.key] > 0 }"
                              :style="{ width: `${Math.min(100, radarData.total[ax.key])}%`, background: radarData.over[ax.key] > 0 ? 'linear-gradient(90deg, #f59e0b, #fef08a)' : ax.color }"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                    <small v-if="radarData.overTotal > 0" class="hs-over-note">
                      ✨ <b>Phá Cực (+{{ radarData.overTotal }} điểm vượt 100):</b> Chuyển thẳng thành thưởng thực chiến (Công/Thủ/Tốc/HP/Cứu thương)!
                    </small>
                  </section>
                </aside>

                <!-- CỘT PHẢI: TIỂU SỬ · KHẮC CHẾ · THIÊN PHÚ · SAO & 3 TRANG BỊ -->
                <div class="hs-right-col">
                  <!-- Tiểu sử chính sử -->
                  <div class="hs-bio-box">
                    <span class="hs-bio-quote">“</span>
                    <p>{{ hero.bio }}</p>
                  </div>

                  <!-- Banner Tử Trận nếu có -->
                  <div v-if="hero.isOwned && hero.isFallen" class="hs-fallen-banner">
                    <div>
                      <b>🕯️ Võ Tướng Đang Tử Trận</b>
                      <small>{{ hero.fallenReason || 'Ngã xuống nơi sa trường' }} — cần dùng {{ REVIVE_ELIXIR_META.icon }} {{ REVIVE_ELIXIR_META.name }} để tái xuất!</small>
                    </div>
                    <button type="button" class="hs-revive-cta" @click="emit('open-revive', hero.id)">
                      {{ REVIVE_ELIXIR_META.icon }} Hồi Sinh Ngay
                    </button>
                  </div>

                  <!-- Hệ Khắc Chế & Nội Tại Thực Chiến -->
                  <section class="hs-panel counter">
                    <div class="hs-panel-head">
                      <span>{{ hero.bonuses.trait.icon }} Nội Tại Thực Chiến: <b>{{ hero.bonuses.trait.name }}</b></span>
                      <small>Điểm Chỉ Huy: <b>{{ hero.bonuses.commandCost }}đ</b> · Hệ số: ×{{ hero.bonuses.trait.scale.toFixed(2) }}</small>
                    </div>
                    <p class="hs-panel-desc">{{ hero.bonuses.trait.description }}</p>
                    <div class="hs-counter-chips">
                      <template v-if="hero.bonuses.archetype.counters">
                        <span class="hcc-good">
                          ✅ Khắc hệ: <b>{{ HERO_ARCHETYPES[hero.bonuses.archetype.counters].icon }} {{ HERO_ARCHETYPES[hero.bonuses.archetype.counters].label }}</b> (+22% Công / -16% Địch)
                        </span>
                        <span class="hcc-bad">
                          ⚠️ Bị khắc: <b>{{ HERO_ARCHETYPES[hero.bonuses.archetype.counteredBy].icon }} {{ HERO_ARCHETYPES[hero.bonuses.archetype.counteredBy].label }}</b> (-16% Công)
                        </span>
                      </template>
                      <span v-else class="hcc-good">
                        🌿 Hệ Hậu Cần: <b>Không bị khắc hệ</b> · Chuyên khắc chế chiến thuật thực chiến!
                      </span>
                    </div>
                  </section>

                  <!-- Thiên Phú Riêng -->
                  <section class="hs-panel talent">
                    <div class="hs-panel-head">
                      <span>{{ hero.talent.icon }} Thiên Phú: <b>{{ hero.talent.name }}</b></span>
                      <small>Hệ số Sao: ×{{ hero.bonuses.talentMult.toFixed(2) }}</small>
                    </div>
                    <p class="hs-panel-desc">{{ hero.talent.summary }}</p>
                    <div class="hs-mod-chips">
                      <span v-if="hero.bonuses.talentMods.attackPct > 0">⚔️ Công +{{ Math.round(hero.bonuses.talentMods.attackPct * 100) }}%</span>
                      <span v-if="hero.bonuses.talentMods.defensePct > 0">🛡️ Thủ +{{ Math.round(hero.bonuses.talentMods.defensePct * 100) }}%</span>
                      <span v-if="hero.bonuses.talentMods.regenPct > 0">💠 Hồi binh +{{ Math.round(hero.bonuses.talentMods.regenPct * 100) }}%</span>
                      <span v-if="hero.bonuses.talentMods.marchSpeedPct > 0">🐎 Hành quân +{{ Math.round(hero.bonuses.talentMods.marchSpeedPct * 100) }}%</span>
                      <span v-if="hero.bonuses.talentMods.grainBonus > 0">🌾 Lương mở màn +{{ hero.bonuses.talentMods.grainBonus }}</span>
                    </div>
                  </section>

                  <!-- Đột Phá Sao & 3 Ô Trang Bị (khi đã sở hữu & không phải Tướng Tập Sự) -->
                  <section v-if="hero.isApprentice" class="hs-panel apprentice-info">
                    <div class="hs-panel-head">
                      <span>🔰 Tướng Tập Sự Quân Doanh (Miễn Phí Khởi Đầu)</span>
                      <small>Điểm Chỉ Huy: <b>1đ</b></small>
                    </div>
                    <p class="hs-panel-desc">
                      Tướng Tập Sự giúp bạn có sẵn <b>3 tướng xuất trận ngay từ trận đầu tiên</b> dù chưa vượt ải Chiến Dịch, và <b>không bao giờ tử trận vĩnh viễn</b>. Khi chiêu mộ được Danh Tướng chính sử tại Điểm Tướng Đài, bạn có thể bấm <b>Đổi Tướng</b> để thay vào vị trí này bất cứ lúc nào!
                    </p>
                    <button type="button" class="button button-primary sm" @click="emit('go-recruit')">
                      <Sparkles :size="14" /> Sang Điểm Tướng Đài Chiêu Mộ Danh Tướng
                    </button>
                  </section>

                  <template v-else-if="hero.isOwned">
                    <section class="hs-panel">
                      <div class="hs-panel-head">
                        <span>⭐ Đột Phá Sao ({{ hero.stars }}/5★)</span>
                        <small>Mảnh riêng: <b>{{ hero.shards }}</b> · 💎 Vạn năng: <b>{{ universalShards }}</b> · 🪙 Vàng: <b :class="{ 'lack-txt': !starUpStatus.enoughGold }">{{ gold.toLocaleString('vi-VN') }}</b></small>
                      </div>
                      <div v-if="hero.nextNeedShards" class="hs-star-row">
                        <div>
                          <span>
                            Cần
                            <b :class="starUpStatus.enoughShards ? 'ok-txt' : 'lack-txt'">{{ hero.nextNeedShards }} mảnh</b> <i>(tự bù 💎)</i>
                            + <b :class="starUpStatus.enoughGold ? 'ok-txt' : 'lack-txt'">{{ hero.nextStarGold.toLocaleString('vi-VN') }} vàng</b>
                          </span>
                          <small v-if="!starUpStatus.enoughGold" class="lack-note">⚠️ Bạn đang thiếu {{ starUpStatus.missingGold.toLocaleString('vi-VN') }} vàng (cày Chiến Dịch / mở Rương để nhận thêm vàng)!</small>
                          <small v-else-if="!starUpStatus.enoughShards" class="lack-note">⚠️ Cần thêm {{ starUpStatus.missingShards }} mảnh riêng hoặc 💎 Mảnh Vạn Năng!</small>
                          <small v-else>Tăng mạnh hệ số Thiên Phú, Nội Tại &amp; điểm Tứ Diện!</small>
                        </div>
                        <button
                          type="button"
                          class="button sm"
                          :class="hero.canStarUp ? 'button-primary' : 'button-secondary'"
                          :disabled="busy || !hero.canStarUp"
                          @click="emit('star-up', hero.id)"
                        >
                          {{ starUpStatus.label }}
                        </button>
                      </div>
                      <p v-else class="hs-max-note">✨ Danh tướng đã đạt cực phẩm 5★ (Thiên Phú ×2.35, Chỉ số +34%)!</p>
                    </section>

                    <section class="hs-panel">
                      <div class="hs-panel-head">
                        <span>⚒️ Rèn 3 Ô Trang Bị</span>
                        <small>Đá Rèn: <b>{{ forgeStones }}⚒️</b> · Vàng: <b>{{ gold.toLocaleString('vi-VN') }}🪙</b></small>
                      </div>
                      <div class="hs-gear-grid">
                        <div
                          v-for="slot in GEAR_SLOTS"
                          :key="slot.key"
                          class="hs-gear-card"
                          :style="{ '--gc': getGearTierMeta(hero.owned[`${slot.key}Lv`]).color }"
                        >
                          <div class="hsg-top">
                            <span>{{ slot.icon }} <b>{{ slot.name }}</b></span>
                            <em :style="{ color: getGearTierMeta(hero.owned[`${slot.key}Lv`]).color }">
                              Lv.{{ hero.owned[`${slot.key}Lv`] }} · {{ getGearTierMeta(hero.owned[`${slot.key}Lv`]).name }}
                            </em>
                          </div>
                          <small class="hsg-bonus">+{{ (hero.owned[`${slot.key}Lv`] - 1) * slot.perLevelBonus }} {{ slot.statLabel }}</small>
                          <button
                            v-if="getGearUpgradeCost(hero.owned[`${slot.key}Lv`])"
                            type="button"
                            class="hsg-btn"
                            :disabled="busy || forgeStones < getGearUpgradeCost(hero.owned[`${slot.key}Lv`]).stones || gold < getGearUpgradeCost(hero.owned[`${slot.key}Lv`]).gold"
                            @click="emit('upgrade-gear', { heroId: hero.id, slot: slot.key })"
                          >
                            Rèn Lv.{{ hero.owned[`${slot.key}Lv`] + 1 }} ({{ getGearUpgradeCost(hero.owned[`${slot.key}Lv`]).stones }}⚒️ · {{ getGearUpgradeCost(hero.owned[`${slot.key}Lv`]).gold }}🪙)
                          </button>
                          <span v-else class="hsg-max">✨ Tối đa Lv.10</span>
                        </div>
                      </div>
                    </section>
                  </template>

                  <section v-else class="hs-panel locked-unlock">
                    <div class="hs-panel-head">
                      <span>🔒 Cách Chiêu Mộ Danh Tướng Này</span>
                      <small>{{ hero.rarity }} · {{ hero.rMeta.label }}</small>
                    </div>
                    <p class="hs-panel-desc">{{ hero.unlockHint }}</p>
                    <button type="button" class="button button-primary sm" @click="emit('go-recruit')">
                      <Sparkles :size="14" /> Sang Điểm Tướng Đài Chiêu Mộ
                    </button>
                  </section>
                </div>
              </div>
            </Transition>

            <!-- Thanh điều hướng dưới đáy (hiện tên tướng trước/sau, mượt trên cả PC lẫn Mobile) -->
            <footer v-if="heroes.length > 1" class="hs-bottom-nav">
              <button type="button" class="hs-nav-btn prev" @click="goPrev">
                <ChevronLeft :size="16" />
                <span><b>{{ prevHero?.name }}</b><small>{{ prevHero?.rarity }}</small></span>
              </button>
              <span class="hs-nav-hint">Dùng mũi tên ← / → để duyệt danh tướng</span>
              <button type="button" class="hs-nav-btn next" @click="goNext">
                <span><b>{{ nextHero?.name }}</b><small>{{ nextHero?.rarity }}</small></span>
                <ChevronRight :size="16" />
              </button>
            </footer>
          </div>

          <!-- Nút mũi tên phải (Desktop bên hông) -->
          <button
            v-if="heroes.length > 1"
            type="button"
            class="hs-side-arrow right"
            :title="`Tướng kế tiếp: ${nextHero?.name || ''}`"
            @click="goNext"
          >
            <ChevronRight :size="24" />
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* GPU 60FPS — 0 backdrop-filter: blur(), 0 box-shadow animation, 0 filter: grayscale() */
.hs-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9700;
  background: rgba(5, 8, 16, 0.88);
  display: grid;
  place-items: center;
  padding: 14px;
}

.hs-stage-outer {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  max-width: 100%;
}

.hs-side-arrow {
  width: 44px;
  height: 76px;
  border-radius: 12px;
  border: 1px solid rgba(230, 184, 92, 0.36);
  background: rgba(18, 23, 38, 0.92);
  color: #f6e2b4;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: transform 0.16s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.16s ease, background 0.16s ease;
}

.hs-side-arrow.left:hover {
  transform: translate3d(-3px, 0, 0);
  border-color: #facc15;
  background: rgba(34, 42, 66, 0.98);
}

.hs-side-arrow.right:hover {
  transform: translate3d(3px, 0, 0);
  border-color: #facc15;
  background: rgba(34, 42, 66, 0.98);
}

.hs-modal {
  width: min(1020px, 92vw);
  height: min(88dvh, 700px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 16px;
  border: 1.5px solid var(--rb, rgba(230, 184, 92, 0.55));
  background: linear-gradient(160deg, #131a2b 0%, #0a0f1a 100%);
  color: #f4ebd6;
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.72);
  contain: layout style;
}

.hs-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 18px;
  border-bottom: 1px solid rgba(230, 184, 92, 0.2);
  background: rgba(9, 13, 24, 0.72);
  flex-shrink: 0;
}

.hs-top-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.hs-eyebrow {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #e6b85c;
}

.hs-counter {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  font-size: 11px;
  font-weight: 700;
  color: #e2e8f0;
}

.hs-faction-pill {
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid;
  font-size: 11px;
  font-weight: 800;
}

.hs-holding-pill {
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(52, 211, 153, 0.45);
  color: #6ee7b7;
  font-size: 11px;
  font-weight: 700;
}

.hs-close-btn {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid rgba(230, 184, 92, 0.3);
  background: rgba(255, 255, 255, 0.05);
  color: #f4ebd6;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease;
}

.hs-close-btn:hover {
  transform: scale(1.06);
  border-color: #fb7185;
}

.hs-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 360px minmax(0, 1fr);
  gap: 16px;
  padding: 16px 18px;
  overflow: hidden;
}

.hs-left-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  overflow-y: auto;
  padding-right: 2px;
}

.hs-portrait-card {
  position: relative;
  flex-shrink: 0;
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 14px 12px 12px;
  border-radius: 14px;
  border: 1px solid rgba(230, 184, 92, 0.28);
  background: linear-gradient(170deg, rgba(24, 30, 48, 0.9), rgba(11, 15, 26, 0.96));
  overflow: hidden;
}

.hs-portrait-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
}

.hs-mob-arrow {
  display: none;
  width: 34px;
  height: 54px;
  border-radius: 10px;
  border: 1px solid rgba(230, 184, 92, 0.36);
  background: rgba(15, 22, 38, 0.92);
  color: #f6e2b4;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: transform 0.14s ease, border-color 0.14s ease;
}

.hs-mob-arrow:active {
  transform: scale(0.94);
  border-color: #facc15;
}

.hs-portrait-aura {
  position: absolute;
  inset: -10px;
  pointer-events: none;
  opacity: 0.72;
}

.hs-portrait-frame {
  position: relative;
  flex-shrink: 0;
  width: 224px;
  height: 224px;
  border-radius: 16px;
  border: 2px solid var(--rc, #facc15);
  overflow: hidden;
  background: #090d16;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.6);
}

.hs-portrait-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.26s cubic-bezier(0.16, 1, 0.3, 1);
}

.hs-portrait-frame:hover .hs-portrait-img {
  transform: scale(1.045);
}

.hs-portrait-frame.locked .hs-portrait-img,
.hs-portrait-frame.fallen .hs-portrait-img {
  opacity: 0.52;
}

.hs-rar-ribbon {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 9px;
  border-radius: 7px;
  color: #0b101d;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.02em;
}

.hs-arch-ribbon {
  position: absolute;
  bottom: 8px;
  right: 8px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid;
  font-size: 11px;
  font-weight: 800;
}

.hs-lock-stamp,
.hs-fallen-stamp {
  position: absolute;
  left: 8px;
  bottom: 8px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 800;
}

.hs-lock-stamp {
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.55);
  color: #e2e8f0;
}

.hs-fallen-stamp {
  background: rgba(159, 18, 57, 0.94);
  border: 1px solid rgba(253, 164, 175, 0.72);
  color: #fff1f2;
}

.hs-nameplate {
  position: relative;
  text-align: center;
  display: grid;
  gap: 4px;
}

.hs-nameplate h2 {
  margin: 0;
  font-size: 22px;
  color: #fef08a;
  font-family: var(--font-display);
  line-height: 1.2;
}

.hs-nameplate h2 small {
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  color: #cbd5e1;
  margin-left: 4px;
}

.hs-sub-row {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.hs-title-text {
  font-size: 12px;
  color: #cbd5e1;
  font-weight: 600;
}

.hs-stars {
  color: #facc15;
  font-size: 14px;
  letter-spacing: 1px;
}

/* TỨ DIỆN RADAR CARD */
.hs-radar-card {
  flex-shrink: 0;
  display: grid;
  gap: 8px;
  padding: 11px 12px;
  border-radius: 13px;
  border: 1px solid rgba(230, 184, 92, 0.25);
  background: rgba(11, 16, 28, 0.88);
}

.hs-radar-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 800;
  color: #f6e2b4;
}

.hs-profile-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(230, 184, 92, 0.14);
  border: 1px solid rgba(230, 184, 92, 0.35);
  color: #fde68a;
  font-size: 10.5px;
  font-weight: 700;
}

.hs-radar-content {
  display: grid;
  grid-template-columns: 146px minmax(0, 1fr);
  align-items: center;
  gap: 10px;
}

.hs-radar-svg {
  width: 146px;
  height: 146px;
  display: block;
}

.radar-ring {
  fill: none;
  stroke: rgba(216, 174, 98, 0.18);
  stroke-width: 1;
}

.radar-ring.outer {
  fill: rgba(15, 23, 42, 0.55);
  stroke: rgba(216, 174, 98, 0.36);
}

.radar-axis {
  stroke: rgba(216, 174, 98, 0.2);
  stroke-width: 1;
}

.radar-shape {
  fill-opacity: 0.28;
  stroke-width: 2;
  transition: all 0.22s ease;
}

.radar-lbl {
  font-size: 10px;
  font-weight: 800;
}

.hs-attr-bars {
  display: grid;
  gap: 7px;
}

.hs-bar-row {
  display: grid;
  gap: 3px;
}

.hs-bar-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11.5px;
  color: #cbd5e1;
}

.hs-bar-top b {
  font-size: 12px;
}

.hs-bar-top em {
  font-style: normal;
  font-size: 10px;
  color: #6ee7b7;
  margin-left: 2px;
}

.hs-bar-track {
  height: 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.hs-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.24s cubic-bezier(0.16, 1, 0.3, 1);
}

/* CỘT PHẢI */
.hs-right-col {
  display: flex;
  flex-direction: column;
  gap: 11px;
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
  scrollbar-gutter: stable;
}

.hs-bio-box {
  position: relative;
  flex-shrink: 0;
  padding: 10px 14px 10px 30px;
  border-radius: 11px;
  border: 1px solid rgba(230, 184, 92, 0.24);
  background: rgba(28, 22, 14, 0.56);
}

.hs-bio-quote {
  position: absolute;
  left: 10px;
  top: 4px;
  font-size: 26px;
  line-height: 1;
  color: rgba(230, 184, 92, 0.5);
  font-family: Georgia, serif;
}

.hs-bio-box p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: #e7dec8;
}

.hs-fallen-banner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 11px;
  border: 1px solid rgba(251, 113, 133, 0.55);
  background: rgba(136, 19, 55, 0.28);
}

.hs-fallen-banner b {
  display: block;
  color: #fda4af;
  font-size: 13px;
}

.hs-fallen-banner small {
  color: #ffe4e6;
  font-size: 11.5px;
}

.hs-revive-cta {
  padding: 7px 14px;
  border-radius: 9px;
  border: 1px solid rgba(52, 211, 153, 0.65);
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.36), rgba(217, 119, 6, 0.32));
  color: #ecfdf5;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.hs-panel {
  flex-shrink: 0;
  display: grid;
  gap: 8px;
  padding: 11px 13px;
  border-radius: 12px;
  border: 1px solid rgba(230, 184, 92, 0.22);
  background: rgba(13, 18, 30, 0.84);
}

.hs-panel.counter {
  border-color: rgba(56, 189, 248, 0.35);
  background: rgba(13, 24, 38, 0.78);
}

.hs-panel.talent {
  border-color: rgba(250, 204, 21, 0.28);
}

.hs-panel.locked-unlock {
  border-color: rgba(192, 132, 252, 0.4);
  background: rgba(34, 20, 48, 0.48);
  justify-items: start;
}

.hs-panel.apprentice-info {
  border-color: rgba(52, 211, 153, 0.42);
  background: rgba(10, 42, 34, 0.48);
  justify-items: start;
}

.hs-panel-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: #fef08a;
}

.hs-panel-head small {
  font-size: 11.5px;
  color: #cbd5e1;
}

.hs-panel-desc {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.48;
  color: #e2e8f0;
}

.hs-counter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  font-size: 11.5px;
}

.hcc-good {
  padding: 3px 9px;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(52, 211, 153, 0.38);
  color: #a7f3d0;
}

.hcc-bad {
  padding: 3px 9px;
  border-radius: 8px;
  background: rgba(225, 29, 72, 0.14);
  border: 1px solid rgba(251, 113, 133, 0.38);
  color: #fecdd3;
}

.hs-mod-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.hs-mod-chips span {
  padding: 3px 9px;
  border-radius: 8px;
  border: 1px solid rgba(250, 204, 21, 0.26);
  background: rgba(250, 204, 21, 0.08);
  color: #fde68a;
  font-size: 11.5px;
  font-weight: 700;
}

.hs-star-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.hs-star-row > div {
  display: grid;
  gap: 2px;
  font-size: 12.5px;
}

.hs-star-row small {
  font-size: 11px;
  color: #94a3b8;
}

.ok-txt {
  color: #6ee7b7;
}

.lack-txt {
  color: #fda4af !important;
}

.lack-note {
  color: #fda4af !important;
  font-weight: 600;
}

.over-tag {
  color: #fef08a !important;
  font-weight: 800;
}

.hs-over-note {
  font-size: 11px;
  line-height: 1.4;
  color: #fde68a;
  padding: 5px 8px;
  border-radius: 7px;
  background: rgba(234, 179, 8, 0.12);
  border: 1px solid rgba(250, 204, 21, 0.32);
}

.hs-max-note {
  margin: 0;
  font-size: 12.5px;
  color: #6ee7b7;
  font-weight: 700;
}

.hs-gear-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.hs-gear-card {
  display: grid;
  gap: 6px;
  padding: 9px;
  border-radius: 10px;
  border: 1px solid rgba(230, 184, 92, 0.24);
  background: rgba(8, 12, 22, 0.78);
}

.hsg-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
}

.hsg-top em {
  font-style: normal;
  font-size: 10.5px;
  font-weight: 700;
}

.hsg-bonus {
  font-size: 11.5px;
  font-weight: 700;
  color: #6ee7b7;
}

.hsg-btn {
  width: 100%;
  padding: 6px 7px;
  border-radius: 8px;
  border: 1px solid rgba(230, 184, 92, 0.42);
  background: rgba(230, 184, 92, 0.14);
  color: #fef08a;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.hsg-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.hsg-max {
  font-size: 11px;
  color: #6ee7b7;
  font-weight: 700;
}

/* THANH ĐIỀU HƯỚNG DƯỚI ĐÁY */
.hs-bottom-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 16px;
  border-top: 1px solid rgba(230, 184, 92, 0.2);
  background: rgba(9, 13, 24, 0.78);
  flex-shrink: 0;
}

.hs-nav-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 11px;
  border-radius: 9px;
  border: 1px solid rgba(230, 184, 92, 0.28);
  background: rgba(255, 255, 255, 0.04);
  color: #f4ebd6;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease;
}

.hs-nav-btn.prev:hover {
  transform: translate3d(-2px, 0, 0);
  border-color: #facc15;
}

.hs-nav-btn.next:hover {
  transform: translate3d(2px, 0, 0);
  border-color: #facc15;
}

.hs-nav-btn span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
}

.hs-nav-btn small {
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.08);
  color: #cbd5e1;
  font-size: 10px;
  font-weight: 700;
}

.hs-nav-hint {
  font-size: 11px;
  color: #94a3b8;
}

/* TRANSITIONS GPU 60FPS */
.hs-fade-enter-active {
  transition: opacity 180ms ease-out;
}
.hs-fade-leave-active {
  transition: opacity 140ms ease-in;
}
.hs-fade-enter-from,
.hs-fade-leave-to {
  opacity: 0;
}

.hs-next-enter-active,
.hs-prev-enter-active {
  transition: opacity 160ms cubic-bezier(0.16, 1, 0.3, 1), transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
}
.hs-next-leave-active,
.hs-prev-leave-active {
  transition: opacity 100ms ease-out, transform 100ms ease-out;
}
.hs-next-enter-from {
  opacity: 0;
  transform: translate3d(16px, 0, 0);
}
.hs-next-leave-to {
  opacity: 0;
  transform: translate3d(-12px, 0, 0);
}
.hs-prev-enter-from {
  opacity: 0;
  transform: translate3d(-16px, 0, 0);
}
.hs-prev-leave-to {
  opacity: 0;
  transform: translate3d(12px, 0, 0);
}

/* MOBILE DỌC & TABLET NHỎ (< 960px): Chuyển hẳn sang flex-column cuộn mượt, CẤM ép co hay đè khung ảnh! */
@media (max-width: 960px) {
  .hs-backdrop {
    padding: 8px;
  }
  .hs-stage-outer {
    width: 100%;
  }
  .hs-side-arrow {
    display: none;
  }
  .hs-mob-arrow {
    display: inline-flex;
  }
  .hs-modal {
    width: 100%;
    max-width: 680px;
    height: min(92dvh, 800px);
  }
  .hs-topbar {
    padding: 10px 12px;
  }
  .hs-eyebrow {
    font-size: 10px;
  }
  .hs-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
    overflow-y: auto;
    overflow-x: hidden;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
  }
  .hs-left-col,
  .hs-right-col {
    flex: 0 0 auto;
    min-height: auto;
    overflow: visible;
    padding-right: 0;
    scrollbar-gutter: auto;
  }
  .hs-portrait-frame {
    width: 184px;
    height: 184px;
  }
  .hs-nameplate h2 {
    font-size: 19px;
  }
  .hs-radar-content {
    grid-template-columns: 132px minmax(0, 1fr);
    gap: 8px;
  }
  .hs-radar-svg {
    width: 132px;
    height: 132px;
  }
  .hs-gear-grid {
    grid-template-columns: 1fr;
  }
  .hs-bottom-nav {
    padding: 8px 10px;
    gap: 8px;
  }
  .hs-nav-btn {
    max-width: 48%;
    padding: 6px 9px;
  }
  .hs-nav-btn span {
    min-width: 0;
    overflow: hidden;
  }
  .hs-nav-btn b {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .hs-nav-hint {
    display: none;
  }
}

/* ĐIỆN THOẠI MÀN HÌNH RẤT HẸP (< 390px) */
@media (max-width: 390px) {
  .hs-portrait-frame {
    width: 156px;
    height: 156px;
  }
  .hs-radar-content {
    grid-template-columns: 1fr;
    justify-items: center;
  }
  .hs-attr-bars {
    width: 100%;
  }
}

/* ĐIỆN THOẠI XOAY NGANG (LANDSCAPE MOBILE — cao <= 540px, rộng >= 560px): 2 cột độc lập gọn gàng, nhìn thấy cả ảnh lẫn thông số! */
@media (max-height: 540px) and (min-width: 560px) {
  .hs-backdrop {
    padding: 6px;
  }
  .hs-modal {
    width: 97vw;
    max-width: 960px;
    height: 94dvh;
  }
  .hs-topbar {
    padding: 7px 12px;
  }
  .hs-body {
    display: grid;
    grid-template-columns: 268px minmax(0, 1fr);
    gap: 12px;
    padding: 10px 12px;
    overflow: hidden;
  }
  .hs-left-col,
  .hs-right-col {
    flex: initial;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    -webkit-overflow-scrolling: touch;
    padding-right: 3px;
  }
  .hs-portrait-card {
    padding: 10px 8px;
    gap: 6px;
  }
  .hs-portrait-frame {
    width: 140px;
    height: 140px;
  }
  .hs-mob-arrow {
    width: 28px;
    height: 44px;
  }
  .hs-nameplate h2 {
    font-size: 16px;
  }
  .hs-radar-content {
    grid-template-columns: 112px minmax(0, 1fr);
    gap: 6px;
  }
  .hs-radar-svg {
    width: 112px;
    height: 112px;
  }
  .hs-gear-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .hs-bottom-nav {
    padding: 6px 10px;
  }
}
</style>
