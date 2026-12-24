<script setup>
import { computed, reactive } from 'vue';
import { t } from '../i18n/index.js';
import { localizeEmpireLabel } from '../i18n/geo.js';

const props = defineProps({
  report: { type: Object, default: null },
  canApplyCoalition: { type: Boolean, default: true },
  canAutoBalance: { type: Boolean, default: false },
});

const emit = defineEmits(['apply-coalition', 'auto-balance']);
const expandedSides = reactive({});

const maxCitiesAcrossSides = computed(() => {
  const list = props.report?.sides || [];
  return Math.max(1, ...list.map((s) => Number(s.totalCities || 0)));
});

const statusBadgeText = computed(() => {
  const st = props.report?.verdict?.status;
  if (st === 'FAIR') return '⚖️ Cân Tài Cân Sức';
  if (st === 'SLIGHT_EDGE') return '📊 Nhỉnh Hơn Nhẹ';
  if (st === 'STRONG_1V2') return '⚔️ Chênh Lệch Lớn';
  if (st === 'BOSS_1V3') return '🔥 Bá Chủ Áp Đảo';
  return props.report?.verdict?.badge || 'Tình Báo';
});

const tacticalSummary = computed(() => {
  const sides = props.report?.sides || [];
  if (sides.length < 2) return null;
  const sorted = [...sides].sort((a, b) => (b.powerPct || 0) - (a.powerPct || 0));
  const top = sorted[0];
  const second = sorted[1];
  const cityDiff = Math.max(0, Number(top.totalCities || 0) - Number(second.totalCities || 0));
  const regionDiff = Math.max(0, Math.round((Number(top.totalRegions || 0) - Number(second.totalRegions || 0)) * 10) / 10);
  const pctGap = Math.max(0, Number(top.powerPct || 0) - Number(second.powerPct || 0));
  let note = 'Thế trận ngang sức — tốc độ chiếm thành trung tâm và giữ đường vận lương sẽ quyết định thắng bại.';
  if (pctGap >= 28) {
    note = `${localizeEmpireLabel(top.shortLabel)} áp đảo (+${cityDiff} thành, +${regionDiff} vùng). Khuyến nghị lập Liên Minh Thảo Phạt hoặc đánh cắt tuyến hậu cần sớm.`;
  } else if (pctGap >= 14) {
    note = `${localizeEmpireLabel(top.shortLabel)} chiếm ưu thế (+${cityDiff} thành). Bên yếu hơn nên phòng thủ thành lớn, tích quân phản công vào sườn mỏng.`;
  }
  return { top, second, cityDiff, regionDiff, pctGap, note };
});

function densityOf(side) {
  const regs = Math.max(0.5, Number(side.totalRegions || 0.5));
  return (Number(side.totalCities || 0) / regs).toFixed(1);
}

function visibleRegions(side) {
  const all = side.ownedRegions || [];
  if (expandedSides[side.sideId] || all.length <= 4) return all;
  return all.slice(0, 4);
}
</script>

<template>
  <section v-if="report" class="matchup-intel-card" :data-status="report.verdict.status">
    <header class="mic-head">
      <div>
        <span class="mic-eyebrow">📊 TÌNH BÁO &amp; PHÂN TÍCH TƯƠNG QUAN TRƯỚC TRẬN</span>
        <h4>{{ report.verdict.headline.replace(/1 cân \d/gi, 'Liên Minh Thảo Phạt') }}</h4>
      </div>
      <span class="mic-badge" :data-status="report.verdict.status">{{ statusBadgeText }}</span>
    </header>

    <!-- THANH CÁN CÂN THỰC LỰC CÁC BÊN -->
    <div class="mic-power-bar" :title="t('mic.powerTip')">
      <div
        v-for="s in report.sides"
        :key="s.sideId"
        class="mic-power-seg"
        :style="{ width: `${Math.max(10, s.powerPct)}%`, background: `linear-gradient(120deg, ${s.color}, color-mix(in srgb, ${s.color} 72%, #111827))` }"
      >
        <span>{{ localizeEmpireLabel(s.shortLabel) }} · {{ s.powerPct }}%</span>
      </div>
    </div>

    <!-- THẺ THỐNG KÊ CHI TIẾT TỪNG PHE / ĐỘI -->
    <div class="mic-sides-grid">
      <article v-for="s in report.sides" :key="s.sideId" class="mic-side-box" :style="{ '--sc': s.color }">
        <div class="mic-side-title">
          <i />
          <b>{{ s.sideLabel }}</b>
          <span class="mic-pct">{{ s.powerPct }}% thực lực</span>
        </div>

        <div class="mic-kpi-grid">
          <div class="mic-kpi">
            <span>Lãnh thổ</span>
            <b>{{ s.totalRegions }} <small>vùng</small></b>
          </div>
          <div class="mic-kpi">
            <span>Thành trì</span>
            <b>{{ s.totalCities }} <small>thành</small></b>
          </div>
          <div class="mic-kpi">
            <span>Mật độ</span>
            <b>{{ densityOf(s) }} <small>thành/vùng</small></b>
          </div>
          <div class="mic-kpi">
            <span>Thủ phủ</span>
            <b class="cap-name">{{ s.strongestCity?.name || '—' }}</b>
          </div>
        </div>

        <div class="mic-city-bar" aria-hidden="true">
          <div class="mic-city-fill" :style="{ width: `${Math.round((Number(s.totalCities || 0) / maxCitiesAcrossSides) * 100)}%` }" />
        </div>

        <div class="mic-regions-list">
          <em
            v-for="r in visibleRegions(s)"
            :key="r.code"
            :class="{ sub: r.isSubordinate }"
            :title="r.isSubordinate ? t('mic.subordinate') : t('mic.native')"
          >
            {{ r.short }}<template v-if="r.share < 100"> ({{ r.share }}%)</template><template v-else-if="r.isSubordinate"> ★</template>
          </em>
          <button
            v-if="(s.ownedRegions?.length || 0) > 4"
            type="button"
            class="mic-more-btn"
            @click="expandedSides[s.sideId] = !expandedSides[s.sideId]"
          >
            {{ expandedSides[s.sideId] ? 'Thu gọn' : `+${s.ownedRegions.length - 4} vùng` }}
          </button>
        </div>
      </article>
    </div>

    <!-- ĐÁNH GIÁ CHIẾN THUẬT & HÀNH ĐỘNG CÂN BẰNG -->
    <footer class="mic-footer">
      <p>{{ tacticalSummary?.note || report.verdict.adviceText }}</p>
      <div class="mic-actions">
        <button
          v-if="canApplyCoalition && report.verdict.coalitionSuggestion"
          type="button"
          class="mic-btn coal"
          @click="emit('apply-coalition', report.verdict.coalitionSuggestion)"
        >
          ⚔️ Lập Liên Minh Thảo Phạt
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
  gap: 11px;
  padding: 14px 16px;
  border-radius: var(--radius-chamfer, 3px 12px 3px 12px);
  background: linear-gradient(164deg, var(--surface-elevated, rgba(24, 30, 44, 0.95)), rgba(11, 15, 24, 0.98));
  border: 1px solid var(--line, rgba(224, 188, 114, 0.28));
  border-top: 2px solid var(--gold, #e6b85c);
}
.matchup-intel-card[data-status="FAIR"] {
  border-top-color: var(--jade, #38ad82);
}
.matchup-intel-card[data-status="STRONG_1V2"] {
  border-top-color: var(--amber, #e6a43c);
}
.matchup-intel-card[data-status="BOSS_1V3"] {
  border-top-color: var(--crimson, #cc3f32);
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
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: var(--gold, #e6b85c);
}
.mic-head h4 {
  margin: 3px 0 0;
  font-family: var(--font-display);
  font-size: 16px;
  color: var(--gold-light, #fce6a8);
}
.mic-badge {
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 800;
  white-space: nowrap;
  border: 1px solid var(--line);
}
.mic-badge[data-status="FAIR"] { background: rgba(56, 173, 130, 0.2); color: #84f0ca; border-color: rgba(79, 209, 165, 0.52); }
.mic-badge[data-status="SLIGHT_EDGE"] { background: rgba(230, 184, 92, 0.18); color: #fce6a8; border-color: rgba(230, 184, 92, 0.5); }
.mic-badge[data-status="STRONG_1V2"] { background: rgba(217, 130, 43, 0.24); color: #ffd49a; border-color: rgba(230, 164, 60, 0.6); }
.mic-badge[data-status="BOSS_1V3"] { background: rgba(204, 63, 50, 0.28); color: #ffb4ab; border-color: rgba(242, 122, 102, 0.65); }

.mic-power-bar {
  display: flex;
  width: 100%;
  height: 24px;
  border-radius: 7px;
  overflow: hidden;
  border: 1px solid rgba(252, 230, 168, 0.24);
  background: rgba(8, 11, 18, 0.72);
}
.mic-power-seg {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  padding: 0 8px;
  font-size: 11.5px;
  font-weight: 800;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  border-right: 1px solid rgba(0, 0, 0, 0.45);
  transition: width 220ms var(--ease-out, ease);
}
.mic-power-seg:last-child { border-right: none; }

.mic-sides-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr));
  gap: 10px;
}
.mic-side-box {
  padding: 10px 12px;
  border-radius: 9px;
  background: rgba(10, 14, 22, 0.72);
  border: 1px solid color-mix(in srgb, var(--sc) 44%, rgba(255, 255, 255, 0.1));
  border-left: 3px solid var(--sc);
  display: grid;
  gap: 8px;
}
.mic-side-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13.5px;
  color: var(--ink, #f7f0e2);
}
.mic-side-title i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--sc);
  flex-shrink: 0;
}
.mic-side-title b { flex: 1; font-family: var(--font-display); }
.mic-pct {
  font-size: 11.5px;
  font-weight: 800;
  color: var(--gold-light, #fce6a8);
}

.mic-kpi-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.mic-kpi {
  padding: 6px 8px;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(224, 188, 114, 0.14);
  display: grid;
  gap: 1px;
}
.mic-kpi span {
  font-size: 10px;
  color: var(--muted, #b4bece);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.mic-kpi b {
  font-size: 13px;
  color: var(--ink, #f7f0e2);
}
.mic-kpi small {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--muted, #b4bece);
}
.mic-kpi .cap-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--gold-light, #fce6a8);
}

.mic-city-bar {
  height: 4px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}
.mic-city-fill {
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, var(--sc), var(--gold-light, #fce6a8));
  transition: width 220ms ease;
}

.mic-regions-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.mic-regions-list em {
  font-style: normal;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.05);
  color: #dfd2b8;
}
.mic-regions-list em.sub {
  background: rgba(230, 184, 92, 0.16);
  color: var(--gold-light, #fce6a8);
  border: 1px solid rgba(230, 184, 92, 0.34);
}
.mic-more-btn {
  padding: 2px 7px;
  border-radius: 5px;
  border: 1px dashed rgba(230, 184, 92, 0.45);
  background: transparent;
  color: var(--gold-light, #fce6a8);
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
}
.mic-more-btn:hover {
  background: rgba(230, 184, 92, 0.12);
}

.mic-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 8px;
  border-top: 1px dashed rgba(224, 188, 114, 0.24);
}
.mic-footer p {
  margin: 0;
  font-size: 12.5px;
  color: #d6cbb4;
  line-height: 1.45;
  flex: 1;
  min-width: 220px;
}
.mic-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.mic-btn {
  min-height: 36px;
  padding: 0 13px;
  border-radius: var(--radius-chamfer, 3px 10px 3px 10px);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  border: 1px solid rgba(255, 224, 150, 0.6);
  color: #fff6de;
  transition: transform 160ms ease, filter 160ms ease;
}
.mic-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.08);
}
.mic-btn.coal {
  background: linear-gradient(120deg, #c93b2b, #d9822b);
}
.mic-btn.bal {
  background: linear-gradient(120deg, #1f7a64, #2b6ec2);
}
</style>
