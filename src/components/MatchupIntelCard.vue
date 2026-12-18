<script setup>
import { t } from '../i18n/index.js';
import { localizeEmpireLabel } from '../i18n/geo.js';
defineProps({
  report: { type: Object, default: null },
  canApplyCoalition: { type: Boolean, default: true },
  canAutoBalance: { type: Boolean, default: false },
});

const emit = defineEmits(['apply-coalition', 'auto-balance']);
</script>

<template>
  <section v-if="report" class="matchup-intel-card" :data-status="report.verdict.status">
    <header class="mic-head">
      <div>
        <span class="mic-eyebrow">{{ t('mic.eyebrow') }}</span>
        <h4>{{ report.verdict.headline }}</h4>
      </div>
      <span class="mic-badge" :data-status="report.verdict.status">{{ report.verdict.badge }}</span>
    </header>

    <!-- THANH CÁN CÂN THỰC LỰC CÁC BÊN -->
    <div class="mic-power-bar" :title="t('mic.powerTip')">
      <div
        v-for="s in report.sides"
        :key="s.sideId"
        class="mic-power-seg"
        :style="{ width: `${Math.max(10, s.powerPct)}%`, background: s.color }"
      >
        <span>{{ localizeEmpireLabel(s.shortLabel) }} · {{ s.powerPct }}%</span>
      </div>
    </div>

    <!-- THẺ SO SÁNH LÃNH THỔ TỪNG PHE / ĐỘI -->
    <div class="mic-sides-grid">
      <article v-for="s in report.sides" :key="s.sideId" class="mic-side-box" :style="{ '--sc': s.color }">
        <div class="mic-side-title">
          <i />
          <b>{{ s.sideLabel }}</b>
          <span class="mic-pct">{{ s.powerPct }}%</span>
        </div>
        <div class="mic-metrics">
          <span>🗺️ <b>{{ s.totalRegions }}</b> {{ t('mic.regions') }}</span>
          <span>🏰 <b>{{ s.totalCities }}</b> {{ t('mic.cities') }}</span>
          <span>⭐ Lv.<b>{{ s.avgCityLevel }}</b></span>
          <span v-if="s.strongestCity">👑 {{ s.strongestCity.name }} (Lv.{{ s.strongestCity.level }})</span>
        </div>
        <div class="mic-regions-list">
          <em
            v-for="r in s.ownedRegions"
            :key="r.code"
            :class="{ sub: r.isSubordinate }"
            :title="r.isSubordinate ? t('mic.subordinate') : t('mic.native')"
          >
            {{ r.short }}<template v-if="r.share < 100"> ({{ r.share }}%)</template><template v-else-if="r.isSubordinate"> ★</template>
          </em>
        </div>
      </article>
    </div>

    <!-- KHUYẾN NGHỊ CÂN BẰNG KÈO + NÚT 1 BẤM LẬP LIÊN MINH 1 CÂN 2 / 1 CÂN 3 -->
    <footer class="mic-footer">
      <p>{{ report.verdict.adviceText }}</p>
      <div class="mic-actions">
        <button
          v-if="canApplyCoalition && report.verdict.coalitionSuggestion"
          type="button"
          class="mic-btn coal"
          @click="emit('apply-coalition', report.verdict.coalitionSuggestion)"
        >
          {{ report.verdict.coalitionSuggestion.buttonLabel }}
        </button>
        <button
          v-if="canAutoBalance && report.sides.length >= 3"
          type="button"
          class="mic-btn bal"
          @click="emit('auto-balance')"
        >
          {{ t('mic.autoBalance') }}
        </button>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.matchup-intel-card {
  display: grid;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(24, 18, 12, 0.94), rgba(14, 11, 8, 0.96));
  border: 1px solid rgba(212, 169, 85, 0.34);
}
.matchup-intel-card[data-status="FAIR"] {
  border-color: rgba(94, 232, 139, 0.44);
}
.matchup-intel-card[data-status="STRONG_1V2"] {
  border-color: rgba(255, 173, 66, 0.56);
}
.matchup-intel-card[data-status="BOSS_1V3"] {
  border-color: rgba(255, 107, 82, 0.68);
}

.mic-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  flex-wrap: wrap;
}
.mic-eyebrow {
  display: block;
  font-size: 0.7rem;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #c7a96c;
}
.mic-head h4 {
  margin: 2px 0 0;
  font-size: 0.92rem;
  color: #fff3cf;
}
.mic-badge {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 800;
  white-space: nowrap;
  border: 1px solid rgba(255, 255, 255, 0.2);
}
.mic-badge[data-status="FAIR"] { background: rgba(34, 150, 76, 0.28); color: #8dffb0; border-color: rgba(94, 232, 139, 0.55); }
.mic-badge[data-status="SLIGHT_EDGE"] { background: rgba(180, 140, 48, 0.26); color: #ffe38e; border-color: rgba(235, 195, 92, 0.55); }
.mic-badge[data-status="STRONG_1V2"] { background: rgba(196, 108, 22, 0.32); color: #ffc875; border-color: rgba(255, 173, 66, 0.65); }
.mic-badge[data-status="BOSS_1V3"] { background: rgba(186, 42, 34, 0.36); color: #ffaba0; border-color: rgba(255, 107, 82, 0.72); }

.mic-power-bar {
  display: flex;
  width: 100%;
  height: 24px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid rgba(255, 228, 158, 0.25);
  background: rgba(0, 0, 0, 0.45);
}
.mic-power-seg {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  padding: 0 6px;
  font-size: 0.72rem;
  font-weight: 800;
  color: #fff;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  border-right: 1px solid rgba(0, 0, 0, 0.4);
}
.mic-power-seg:last-child { border-right: none; }

.mic-sides-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 8px;
}
.mic-side-box {
  padding: 8px 10px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid color-mix(in srgb, var(--sc) 45%, rgba(255, 255, 255, 0.1));
  display: grid;
  gap: 5px;
}
.mic-side-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.82rem;
  color: #fff2cf;
}
.mic-side-title i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--sc);
  flex-shrink: 0;
}
.mic-side-title b { flex: 1; }
.mic-pct {
  font-size: 0.76rem;
  font-weight: 800;
  color: #ffd87a;
}
.mic-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  font-size: 0.74rem;
  color: #d6c8ad;
}
.mic-metrics b { color: #fff4d2; }

.mic-regions-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.mic-regions-list em {
  font-style: normal;
  font-size: 0.69rem;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.06);
  color: #dfd2b8;
}
.mic-regions-list em.sub {
  background: rgba(212, 169, 85, 0.2);
  color: #ffe391;
  border: 1px solid rgba(212, 169, 85, 0.4);
}

.mic-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 6px;
  border-top: 1px dashed rgba(212, 169, 85, 0.22);
}
.mic-footer p {
  margin: 0;
  font-size: 0.76rem;
  color: #cbbda2;
  flex: 1;
  min-width: 200px;
}
.mic-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.mic-btn {
  padding: 6px 12px;
  border-radius: 8px;
  font-size: 0.76rem;
  font-weight: 800;
  cursor: pointer;
  border: 1px solid rgba(255, 214, 120, 0.55);
  color: #fff6d6;
}
.mic-btn.coal {
  background: linear-gradient(135deg, #c24b24, #d9822b);
}
.mic-btn.coal:hover { filter: brightness(1.1); }
.mic-btn.bal {
  background: rgba(212, 169, 85, 0.22);
  color: #ffe28a;
}
</style>
