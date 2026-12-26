<script setup>
import { computed, reactive, ref, watch } from 'vue';
import {
  AlertTriangle,
  ArrowRight,
  Crown,
  Gauge,
  Save,
  Shield,
  Swords,
  Wheat,
  X,
} from '@lucide/vue';
import { UNIT_TYPES } from '../data/warfare.data.js';
import {
  collectSkillEffects,
  computeConvoySpeedMult,
  grainPerSecToPerDay,
  pxPerSecToLiPerDay,
  pxToBattleLi,
  secondsToBattleDays,
  sumUnitMix,
} from '../data/conquestEngine.js';
import { GENERAL_ROLE_META } from '../stores/campaign.store.js';
import {
  evaluateConvoyHeroModifiers,
  evaluateHeroMatchup,
  getHeroArchetype,
  getHeroById,
} from '../data/generalsRoster.data.js';
import { GeneralBannerIcon, OutpostIcon, UnitIcon } from './icons/index.js';
import { t } from '../i18n/index.js';

const UNIT_KEYS = ['INFANTRY', 'ARCHER', 'CAVALRY', 'SIEGE'];
const QUICK_PCTS = [25, 50, 75, 100];
const PRESET_STORAGE_KEY = 'tts_deploy_presets_v1';

function loadCustomPresets() {
  try {
    const raw = JSON.parse(localStorage.getItem(PRESET_STORAGE_KEY) || '{}');
    return {
      SLOT_1: raw?.SLOT_1 && typeof raw.SLOT_1 === 'object' ? raw.SLOT_1 : null,
      SLOT_2: raw?.SLOT_2 && typeof raw.SLOT_2 === 'object' ? raw.SLOT_2 : null,
    };
  } catch {
    return { SLOT_1: null, SLOT_2: null };
  }
}

const props = defineProps({
  fromNode: { type: Object, required: true },
  toNode: { type: Object, required: true },
  stationedGenerals: { type: Array, default: () => [] },
  allGenerals: { type: Array, default: () => [] },
  distancePx: { type: Number, default: 0 },
  baseSpeed: { type: Number, default: 39 },
  unitSkills: { type: Object, default: () => ({}) },
  initialRatio: { type: Number, default: 0.5 },
  grainEconomy: { type: Object, default: null },
  isNight: { type: Boolean, default: false },
  lineupGrainUpkeepMult: { type: Number, default: 1 },
});

const emit = defineEmits(['confirm', 'cancel', 'open-supply']);

const selectedUnits = reactive({
  INFANTRY: 0,
  ARCHER: 0,
  CAVALRY: 0,
  SIEGE: 0,
});
const selectedGeneralRole = ref(null);
const activePct = ref(50);
const activePreset = ref(null);
const savedFlashSlot = ref(null);
const customPresets = reactive(loadCustomPresets());

const availableUnits = computed(() => ({
  INFANTRY: Math.max(0, Math.floor(Number(props.fromNode?.units?.INFANTRY || 0))),
  ARCHER: Math.max(0, Math.floor(Number(props.fromNode?.units?.ARCHER || 0))),
  CAVALRY: Math.max(0, Math.floor(Number(props.fromNode?.units?.CAVALRY || 0))),
  SIEGE: Math.max(0, Math.floor(Number(props.fromNode?.units?.SIEGE || 0))),
}));

const totalAvailable = computed(() => sumUnitMix(availableUnits.value));
const totalSelected = computed(() => sumUnitMix(selectedUnits));
const remainingGarrison = computed(() => Math.max(0, totalAvailable.value - totalSelected.value));

function applyPercent(pct) {
  activePct.value = pct;
  activePreset.value = null;
  const ratio = pct / 100;
  for (const key of UNIT_KEYS) {
    selectedUnits[key] = Math.min(
      availableUnits.value[key],
      Math.floor(availableUnits.value[key] * ratio),
    );
  }
  // Giữ lại ít nhất 1 lính giữ thành khi bấm chọn nhanh (nếu tổng thành > 1)
  if (pct >= 100 && totalAvailable.value > 1 && sumUnitMix(selectedUnits) >= totalAvailable.value) {
    const largest = [...UNIT_KEYS].sort((a, b) => selectedUnits[b] - selectedUnits[a])[0];
    if (selectedUnits[largest] > 0) selectedUnits[largest] -= 1;
  }
  if (pct > 0 && totalAvailable.value >= 1 && sumUnitMix(selectedUnits) === 0) {
    const largest = [...UNIT_KEYS].sort((a, b) => availableUnits.value[b] - availableUnits.value[a])[0];
    if (availableUnits.value[largest] > 0) selectedUnits[largest] = 1;
  }
}

function setUnitCount(key, rawVal) {
  activePct.value = null;
  activePreset.value = null;
  const n = Math.max(0, Math.min(availableUnits.value[key], Math.floor(Number(rawVal) || 0)));
  selectedUnits[key] = n;
}

function applyFormationPreset(presetId) {
  activePct.value = null;
  activePreset.value = presetId;
  const avail = availableUnits.value;
  if (presetId === 'FULL_INF' || presetId === 'FULL_CAV' || presetId === 'FULL_ARC') {
    const targetKey = presetId === 'FULL_INF' ? 'INFANTRY' : presetId === 'FULL_CAV' ? 'CAVALRY' : 'ARCHER';
    for (const k of UNIT_KEYS) selectedUnits[k] = 0;
    const cnt = avail[targetKey] || 0;
    if (cnt > 0) {
      // Giữ lại 1 lính thủ thành nếu toàn thành chỉ có đúng binh chủng này và tổng > 1
      selectedUnits[targetKey] = cnt >= totalAvailable.value && totalAvailable.value > 1 ? cnt - 1 : cnt;
    }
    return;
  }
  if (presetId === 'BALANCED') {
    const present = UNIT_KEYS.filter((k) => avail[k] > 0);
    for (const k of UNIT_KEYS) selectedUnits[k] = 0;
    if (!present.length) return;
    const targetTotal = Math.max(1, Math.floor(totalAvailable.value * 0.6));
    const perType = Math.max(1, Math.floor(targetTotal / present.length));
    for (const k of present) {
      selectedUnits[k] = Math.min(avail[k], perType);
    }
    if (totalAvailable.value > 1 && sumUnitMix(selectedUnits) >= totalAvailable.value) {
      const largest = [...present].sort((a, b) => selectedUnits[b] - selectedUnits[a])[0];
      if (selectedUnits[largest] > 0) selectedUnits[largest] -= 1;
    }
    return;
  }
  const saved = customPresets[presetId];
  if (!saved) return;
  for (const k of UNIT_KEYS) {
    const r = Math.max(0, Math.min(1, Number(saved[k] || 0)));
    selectedUnits[k] = Math.min(avail[k], Math.round(avail[k] * r));
  }
  if (totalAvailable.value > 1 && sumUnitMix(selectedUnits) >= totalAvailable.value) {
    const largest = [...UNIT_KEYS].sort((a, b) => selectedUnits[b] - selectedUnits[a])[0];
    if (selectedUnits[largest] > 0) selectedUnits[largest] -= 1;
  }
}

function saveCustomPreset(slotKey) {
  const avail = availableUnits.value;
  const ratios = {};
  for (const k of UNIT_KEYS) {
    ratios[k] = avail[k] > 0 ? Number((selectedUnits[k] / avail[k]).toFixed(3)) : 0;
  }
  customPresets[slotKey] = ratios;
  activePreset.value = slotKey;
  savedFlashSlot.value = slotKey;
  setTimeout(() => {
    if (savedFlashSlot.value === slotKey) savedFlashSlot.value = null;
  }, 1200);
  try {
    localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify({
      SLOT_1: customPresets.SLOT_1,
      SLOT_2: customPresets.SLOT_2,
    }));
  } catch { /* ignore */ }
}

function toggleGeneral(role) {
  selectedGeneralRole.value = selectedGeneralRole.value === role ? null : role;
}

const chosenGeneral = computed(() =>
  props.stationedGenerals.find((g) => g.role === selectedGeneralRole.value) || null,
);

const skillEff = computed(() =>
  collectSkillEffects(chosenGeneral.value?.skills || [], props.unitSkills || {}),
);

const heroConvoyMods = computed(() =>
  evaluateConvoyHeroModifiers(chosenGeneral.value, { isNight: Boolean(props.isNight) }),
);

const speedMult = computed(() => {
  if (totalSelected.value <= 0) return 0;
  return computeConvoySpeedMult(selectedUnits, props.unitSkills || {}) * (1 + skillEff.value.marchSpeedPct + (heroConvoyMods.value.speedBonus || 0));
});

const estimatedSpeed = computed(() => Math.round(props.baseSpeed * speedMult.value * 10) / 10);
const estDistanceLi = computed(() => pxToBattleLi(props.distancePx));
const estSpeedLiPerDay = computed(() => pxPerSecToLiPerDay(estimatedSpeed.value));

const hasSiege = computed(() => selectedUnits.SIEGE > 0);
const speedLabel = computed(() => {
  if (totalSelected.value <= 0) return '—';
  if (speedMult.value >= 1.25) return t('deploy.speedVeryFast');
  if (speedMult.value >= 0.95) return t('deploy.speedNormal');
  if (speedMult.value >= 0.72) return t('deploy.speedSlow');
  return t('deploy.speedVerySlow');
});

const cityGrain = computed(() => Math.max(0, Math.floor(Number(props.fromNode?.localGrain ?? 0))));
const neededGrain = computed(() =>
  totalSelected.value > 0 ? Math.max(20, Math.round(totalSelected.value * 1.45)) : 0,
);
const carriedGrain = computed(() => Math.min(cityGrain.value, neededGrain.value));
const remainingCityGrain = computed(() => Math.max(0, cityGrain.value - carriedGrain.value));
const grainUpkeepMult = computed(() =>
  Number(skillEff.value.grainUpkeepMult || 1)
  * Number(heroConvoyMods.value.grainUpkeepMult || 1)
  * Number(props.lineupGrainUpkeepMult || 1),
);

const enemyTargetGenerals = computed(() =>
  !props.toNode?.isAlly && Array.isArray(props.toNode?.enemyGenerals) ? props.toNode.enemyGenerals : [],
);

function getGenArchetype(g) {
  return getHeroArchetype(g?.heroId || getHeroById(null, g?.role)?.id);
}

function getGeneralMatchupPreview(g) {
  if (!g || props.toNode?.isAlly) return null;
  const res = evaluateHeroMatchup({
    attGeneral: g,
    defGenerals: enemyTargetGenerals.value,
    attUnits: selectedUnits,
    defUnits: props.toNode?.units || null,
    attTroops: totalSelected.value,
    defTroops: Number(props.toNode?.troops || 0),
    isNight: Boolean(props.isNight),
    isMidRoad: false,
    isSiege: true,
  });
  if (!res.tag && res.status === 'NEUTRAL') return null;
  return {
    status: res.status,
    tag: res.tag || (res.attMult > 1.08 ? `⚔️ Ưu Thế +${Math.round((res.attMult - 1) * 100)}%` : ''),
  };
}
const estTravelSec = computed(() =>
  props.distancePx > 0 && estimatedSpeed.value > 0 ? Math.round(props.distancePx / estimatedSpeed.value) : 0,
);
const estTravelDays = computed(() => secondsToBattleDays(estTravelSec.value));
const estDailyGrainDrain = computed(() => {
  if (totalSelected.value <= 0) return 0;
  return grainPerSecToPerDay(Math.max(0.35, totalSelected.value * 0.04) * grainUpkeepMult.value);
});
const econGrainPerDay = computed(() => grainPerSecToPerDay(props.grainEconomy?.ratePerSec || 0));
const estTripDrain = computed(() => {
  if (totalSelected.value <= 0 || estTravelSec.value <= 0) return 0;
  return Math.round(Math.max(0.35, totalSelected.value * 0.04) * grainUpkeepMult.value * estTravelSec.value);
});
const grainShortage = computed(() => neededGrain.value > cityGrain.value || (estTripDrain.value > 0 && estTripDrain.value > carriedGrain.value));
const lowCityGrain = computed(() => !grainShortage.value && remainingCityGrain.value < 45 && totalSelected.value > 0);
const grainUpkeepPct = computed(() => Math.round(grainUpkeepMult.value * 100));

const fallenGenerals = computed(() =>
  (props.allGenerals || []).filter((g) => g.dead || g.status === 'TU_TRAN'),
);
const elsewhereGenerals = computed(() =>
  (props.allGenerals || []).filter((g) => !g.dead && g.status !== 'TU_TRAN' && g.stationedCode && g.stationedCode !== props.fromNode?.code),
);

const unitRows = computed(() =>
  UNIT_KEYS.map((key) => ({
    key,
    meta: UNIT_TYPES[key],
    available: availableUnits.value[key],
    selected: selectedUnits[key],
  })),
);

function handleConfirm() {
  if (totalSelected.value < 1) return;
  emit('confirm', {
    units: {
      INFANTRY: selectedUnits.INFANTRY,
      ARCHER: selectedUnits.ARCHER,
      CAVALRY: selectedUnits.CAVALRY,
      SIEGE: selectedUnits.SIEGE,
    },
    generalRole: selectedGeneralRole.value,
  });
}

watch(
  () => [props.fromNode?.code, props.toNode?.code],
  () => {
    const pct = Math.round((props.initialRatio || 0.5) * 100);
    applyPercent(QUICK_PCTS.includes(pct) ? pct : 50);
    selectedGeneralRole.value = props.stationedGenerals?.[0]?.role && !props.toNode?.isAlly
      ? props.stationedGenerals[0].role
      : null;
  },
  { immediate: true },
);
</script>

<template>
  <div class="deploy-backdrop" @click.self="emit('cancel')" @pointerdown.stop>
    <section class="deploy-modal panel" role="dialog" aria-modal="true" :aria-label="t('deploy.ariaLabel')">
      <header class="deploy-head">
        <div>
          <span class="deploy-eyebrow" :class="{ ally: toNode.isAlly }">
            {{ toNode.isAlly ? t('deploy.eyebrowAlly') : t('deploy.eyebrowAttack') }}
          </span>
          <h3 class="route-title">
            <span>{{ fromNode.name }}</span>
            <ArrowRight :size="17" class="route-arrow" />
            <span>{{ toNode.name }}</span>
          </h3>
          <small class="route-sub">
            {{ t('deploy.forcesAt', { name: fromNode.short }) }} <b>{{ totalAvailable }}</b> {{ t('deploy.soldiers') }} ·
            <OutpostIcon type="KHO_LUONG" :size="15" /> {{ t('deploy.warehouseGrain') }} <b>{{ cityGrain }} kg</b>
            <template v-if="grainEconomy">
              {{ t('deploy.econSummary', { day: econGrainPerDay, sec: grainEconomy.ratePerSec, min: grainEconomy.ratePerMin, sustain: grainEconomy.maxSustainedTroops, march: grainEconomy.maxMarchTroops }) }}<template v-if="grainEconomy.isOutpost">{{ t('deploy.garrisonTag', { pct: grainEconomy.garrisonBonusPct }) }}</template>
            </template>
          </small>
        </div>
        <button type="button" class="icon-button" :title="t('common.close')" @click="emit('cancel')">
          <X :size="17" />
        </button>
      </header>

      <!-- Thân modal 2 cột gọn gàng cho màn hình ngang desktop -->
      <div class="deploy-body">
        <!-- Cột trái: Chọn nhanh & 4 binh chủng -->
        <div class="deploy-col-left">
          <div class="quick-row">
            <span>{{ t('deploy.quickSelect') }}</span>
            <div class="quick-btns">
              <button
                v-for="pct in QUICK_PCTS"
                :key="pct"
                type="button"
                :class="{ active: activePct === pct }"
                @click="applyPercent(pct)"
              >
                {{ pct }}%
              </button>
            </div>
          </div>

          <div class="preset-row">
            <button type="button" class="preset-chip" :class="{ active: activePreset === 'FULL_INF' }" :disabled="availableUnits.INFANTRY === 0" @click="applyFormationPreset('FULL_INF')">{{ t('deploy.presetInf') }}</button>
            <button type="button" class="preset-chip" :class="{ active: activePreset === 'FULL_CAV' }" :disabled="availableUnits.CAVALRY === 0" @click="applyFormationPreset('FULL_CAV')">{{ t('deploy.presetCav') }}</button>
            <button type="button" class="preset-chip" :class="{ active: activePreset === 'FULL_ARC' }" :disabled="availableUnits.ARCHER === 0" @click="applyFormationPreset('FULL_ARC')">{{ t('deploy.presetArc') }}</button>
            <button type="button" class="preset-chip" :class="{ active: activePreset === 'BALANCED' }" :disabled="totalAvailable === 0" @click="applyFormationPreset('BALANCED')">{{ t('deploy.presetBal') }}</button>
            <span class="preset-sep" />
            <div v-for="slot in ['SLOT_1', 'SLOT_2']" :key="slot" class="custom-slot">
              <button
                type="button"
                class="preset-chip slot-apply"
                :class="{ active: activePreset === slot, empty: !customPresets[slot] }"
                :disabled="!customPresets[slot]"
                :title="customPresets[slot] ? t('deploy.applySlotTip') : t('deploy.emptySlotTip')"
                @click="applyFormationPreset(slot)"
              >
                {{ savedFlashSlot === slot ? t('deploy.savedShort') : (slot === 'SLOT_1' ? t('deploy.slot1') : t('deploy.slot2')) }}
              </button>
              <button
                type="button"
                class="slot-save-btn"
                :title="t('deploy.saveSlotTip')"
                :disabled="totalSelected === 0"
                @click="saveCustomPreset(slot)"
              >
                <Save :size="11" />
              </button>
            </div>
          </div>

          <div class="units-list">
            <div
              v-for="row in unitRows"
              :key="row.key"
              class="unit-row"
              :class="{ empty: row.available === 0 }"
            >
              <div class="u-label">
                <UnitIcon :unit="row.key" :size="26" />
                <div>
                  <b>{{ row.meta.name }}</b>
                  <small>{{ t('deploy.available', { n: row.available }) }}</small>
                </div>
              </div>

              <input
                type="range"
                min="0"
                :max="row.available"
                :value="row.selected"
                :disabled="row.available === 0"
                class="u-slider"
                @input="setUnitCount(row.key, $event.target.value)"
              />

              <input
                type="number"
                min="0"
                :max="row.available"
                :value="row.selected"
                :disabled="row.available === 0"
                class="u-num"
                @input="setUnitCount(row.key, $event.target.value)"
              />
            </div>
          </div>
        </div>

        <!-- Cột phải: Tướng cắm cờ, Dự tính tốc độ/lương & Cảnh báo -->
        <div class="deploy-col-right">
          <div class="gen-section">
            <div class="gen-section-head">
              <span><Crown :size="14" /> {{ t('deploy.generalsAt', { name: fromNode.short }) }}</span>
              <small>{{ selectedGeneralRole ? t('deploy.oneGenSelected') : t('deploy.stayDefend') }}</small>
            </div>

            <div v-if="enemyTargetGenerals.length" class="enemy-guard-strip">
              <span>🎯 Tướng địch thủ thành:</span>
              <div class="enemy-guard-pills">
                <span
                  v-for="eg in enemyTargetGenerals"
                  :key="`eg-${eg.role}-${eg.heroId}`"
                  class="enemy-guard-pill"
                  :style="{ borderColor: getGenArchetype(eg).border, color: getGenArchetype(eg).color, background: getGenArchetype(eg).bg }"
                >
                  {{ getGenArchetype(eg).icon }} {{ eg.name }} ({{ getGenArchetype(eg).short }})
                </span>
              </div>
            </div>

            <div v-if="!stationedGenerals.length && !fallenGenerals.length && !elsewhereGenerals.length" class="gen-empty">
              {{ t('deploy.noGenerals') }}
            </div>

            <div v-else class="gen-list">
              <button
                v-for="g in stationedGenerals"
                :key="g.role"
                type="button"
                class="gen-chip"
                :class="{ active: selectedGeneralRole === g.role }"
                @click="toggleGeneral(g.role)"
              >
                <input type="checkbox" :checked="selectedGeneralRole === g.role" tabindex="-1" readonly />
                <GeneralBannerIcon :role="g.role" :size="22" />
                <div class="g-info">
                  <div class="g-name-row">
                    <b>{{ g.name }}</b>
                    <span
                      class="g-arch-pill"
                      :style="{ color: getGenArchetype(g).color, borderColor: getGenArchetype(g).border, background: getGenArchetype(g).bg }"
                    >
                      {{ getGenArchetype(g).icon }} {{ getGenArchetype(g).short }}
                    </span>
                  </div>
                  <small>
                    HP {{ Math.round(g.hp ?? 100) }}/{{ Math.round(g.maxHp ?? 120) }}
                    <template v-if="getGeneralMatchupPreview(g)?.tag">
                      · <em class="g-match-tag" :class="getGeneralMatchupPreview(g).status.toLowerCase()">{{ getGeneralMatchupPreview(g).tag }}</em>
                    </template>
                  </small>
                </div>
                <em class="g-state">
                  <Swords v-if="selectedGeneralRole === g.role" :size="11" />
                  <Shield v-else :size="11" />
                  {{ selectedGeneralRole === g.role ? t('deploy.marchWith') : t('deploy.defend') }}
                </em>
              </button>

              <div v-for="g in elsewhereGenerals" :key="`other-${g.role}`" class="gen-chip disabled elsewhere">
                <GeneralBannerIcon :role="g.role" :size="20" />
                <div class="g-info">
                  <b>{{ g.name }}</b>
                  <small>{{ t('deploy.stationedAt', { name: g.stationedName || g.stationedCode }) }}</small>
                </div>
                <em class="g-state">{{ t('deploy.otherCity') }}</em>
              </div>

              <div v-for="g in fallenGenerals" :key="`dead-${g.role}`" class="gen-chip disabled dead">
                <input type="checkbox" disabled tabindex="-1" />
                <GeneralBannerIcon :role="g.role" :size="20" />
                <div class="g-info">
                  <b>{{ g.name }}</b>
                  <small>{{ t('deploy.cannotRevive') }}</small>
                </div>
                <em class="g-state dead-tag">{{ t('deploy.fallen') }}</em>
              </div>
            </div>
          </div>

          <div class="estimate-grid">
            <div class="est-card">
              <span><Gauge :size="12" /> {{ t('deploy.estSpeed') }}</span>
              <b :class="{ slow: hasSiege }">
                {{ t('deploy.speedLiDay', { li: estSpeedLiPerDay }) }} <small>({{ speedLabel }})</small>
              </b>
              <small v-if="estDistanceLi > 0">
                {{ t('deploy.routeDist', { li: estDistanceLi, days: estTravelDays, sec: estTravelSec }) }}
              </small>
            </div>
            <div class="est-card">
              <span><Wheat :size="12" /> {{ t('deploy.grainRemain') }}</span>
              <b :class="{ warn: grainShortage }">
                {{ t('deploy.grainSplit', { carried: carriedGrain, remain: remainingCityGrain }) }}
              </b>
              <small v-if="estTripDrain > 0">
                {{ t('deploy.tripDrain', { days: estTravelDays, sec: estTravelSec, perDay: estDailyGrainDrain }) }} <b>{{ estTripDrain }} kg</b>
                <template v-if="grainUpkeepPct < 100"> ({{ grainUpkeepPct }}%)</template>
              </small>
            </div>
          </div>

          <div v-if="hasSiege" class="deploy-warn">
            <AlertTriangle :size="13" />
            <span>{{ t('deploy.warnSiege') }}</span>
          </div>
          <div v-if="grainShortage" class="deploy-warn danger">
            <AlertTriangle :size="13" />
            <span>{{ t('deploy.warnShortage', { carried: carriedGrain, need: Math.max(neededGrain, estTripDrain) }) }}</span>
          </div>
          <div v-else-if="lowCityGrain" class="deploy-warn">
            <AlertTriangle :size="13" />
            <span>{{ t('deploy.warnLow', { name: fromNode.short, remain: remainingCityGrain }) }}</span>
          </div>
        </div>
      </div>

      <footer class="deploy-foot">
        <div class="foot-summary">
          {{ t('deploy.footDeploy') }} <b>{{ totalSelected }}</b> · {{ t('deploy.footRemain') }} <b>{{ remainingGarrison }}</b>
        </div>
        <div class="foot-actions">
          <button type="button" class="button button-ghost" @click="emit('cancel')">{{ t('common.cancel') }}</button>
          <button
            v-if="toNode.isAlly"
            type="button"
            class="button button-secondary"
            :title="t('deploy.supplyTip')"
            @click="emit('open-supply')"
          >
            <Wheat :size="15" /> {{ t('deploy.supplyBtn') }}
          </button>
          <button
            type="button"
            class="button button-primary"
            :disabled="totalSelected < 1"
            @click="handleConfirm"
          >
            <Swords :size="15" /> {{ t('deploy.confirmBtn', { n: totalSelected }) }}
          </button>
        </div>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.deploy-backdrop {
  position: fixed;
  inset: 0;
  z-index: 160;
  background: rgba(8, 6, 4, 0.84);
  display: grid;
  place-items: center;
  padding: 16px;
}

.deploy-modal {
  width: min(900px, 96vw);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
  background: linear-gradient(160deg, #1e1811, #130f0b);
  border: 1px solid rgba(216, 174, 98, 0.48);
  border-radius: 14px;
  color: #f4ead6;
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.65);
}

.deploy-head {
  flex: 0 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 20px 12px;
  border-bottom: 1px solid rgba(216, 174, 98, 0.2);
  background: rgba(18, 14, 10, 0.92);
}

.deploy-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 20px;
  display: grid;
  grid-template-columns: 1.3fr 1fr;
  gap: 14px;
  align-items: start;
}

.deploy-col-left,
.deploy-col-right {
  display: grid;
  gap: 9px;
  min-width: 0;
}

.deploy-eyebrow {
  display: inline-block;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #f4a48f;
}

.deploy-eyebrow.ally {
  color: #8ee0b0;
}

.route-title {
  margin: 4px 0 3px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  font-size: 19px;
  color: #f3d794;
}

.route-arrow {
  color: #d8ae62;
}

.route-sub {
  font-size: 12px;
  color: #b4a58d;
}

.quick-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(216, 174, 98, 0.18);
  font-size: 12px;
  color: #c7b89e;
}

.quick-btns {
  display: flex;
  gap: 6px;
}

.quick-btns button {
  min-width: 52px;
  height: 30px;
  border-radius: 7px;
  border: 1px solid rgba(216, 174, 98, 0.28);
  background: rgba(0, 0, 0, 0.25);
  color: #e8dac0;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.quick-btns button.active {
  color: #21170a;
  border-color: #e1ba72;
  background: linear-gradient(135deg, #f0d18d, #c99340);
}

.preset-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  padding: 5px 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.025);
  border: 1px solid rgba(216, 174, 98, 0.16);
}

.preset-chip {
  height: 26px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid rgba(216, 174, 98, 0.3);
  background: rgba(0, 0, 0, 0.28);
  color: #e8dac0;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.preset-chip.active {
  color: #21170a;
  border-color: #f0d18d;
  background: linear-gradient(135deg, #f0d18d, #c99340);
}

.preset-chip:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.preset-sep {
  width: 1px;
  height: 16px;
  background: rgba(216, 174, 98, 0.25);
  margin: 0 1px;
}

.custom-slot {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  overflow: hidden;
  border: 1px solid rgba(216, 174, 98, 0.32);
  background: rgba(0, 0, 0, 0.26);
}

.custom-slot .slot-apply {
  border: 0;
  border-radius: 0;
  background: transparent;
  padding: 0 7px;
}

.custom-slot .slot-apply.active {
  background: linear-gradient(135deg, #f0d18d, #c99340);
  color: #21170a;
}

.slot-save-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 26px;
  border: 0;
  border-left: 1px solid rgba(216, 174, 98, 0.24);
  background: rgba(216, 174, 98, 0.14);
  color: #f3d794;
  cursor: pointer;
}

.slot-save-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.units-list {
  display: grid;
  gap: 6px;
}

.unit-row {
  display: grid;
  grid-template-columns: 122px minmax(0, 1fr) 64px;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 9px;
  border: 1px solid rgba(216, 174, 98, 0.16);
  background: rgba(255, 255, 255, 0.025);
}

.unit-row.empty {
  opacity: 0.45;
}

.u-label {
  display: flex;
  align-items: center;
  gap: 8px;
}

.u-ico {
  font-size: 18px;
}

.u-label b {
  display: block;
  font-size: 13px;
}

.u-label small {
  font-size: 11px;
  color: #ad9f88;
}

.u-slider {
  width: 100%;
  accent-color: #d8ae62;
  cursor: pointer;
}

.u-num {
  width: 100%;
  height: 34px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid rgba(216, 174, 98, 0.28);
  background: rgba(0, 0, 0, 0.32);
  color: #f4ead6;
  text-align: center;
  font-weight: 700;
  font-size: 13px;
}

.gen-section {
  display: grid;
  gap: 7px;
}

.gen-section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: #d8c8ad;
}

.enemy-guard-strip {
  display: grid;
  gap: 5px;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid rgba(251, 113, 133, 0.3);
  background: rgba(225, 29, 72, 0.08);
  font-size: 11px;
  color: #fda4af;
}

.enemy-guard-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.enemy-guard-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid;
  font-size: 10.5px;
  font-weight: 700;
}

.g-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.g-arch-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.3;
}

.g-match-tag {
  font-style: normal;
  font-weight: 700;
  color: #fde68a;
}

.g-match-tag.counter {
  color: #6ee7b7;
}

.g-match-tag.countered {
  color: #fda4af;
}

.gen-section-head span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 700;
}

.gen-section-head small {
  color: #ad9f88;
  font-size: 11px;
}

.gen-empty {
  padding: 10px;
  border-radius: 8px;
  border: 1px dashed rgba(216, 174, 98, 0.2);
  font-size: 12px;
  color: #938672;
  text-align: center;
}

.gen-list {
  display: grid;
  gap: 5px;
  max-height: 162px;
  overflow-y: auto;
  padding-right: 2px;
}

.gen-chip {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 9px;
  border-radius: 8px;
  border: 1px solid rgba(216, 174, 98, 0.2);
  background: rgba(255, 255, 255, 0.02);
  color: #f4ead6;
  cursor: pointer;
  text-align: left;
}

.gen-chip.active {
  border-color: rgba(240, 207, 123, 0.7);
  background: rgba(216, 174, 98, 0.14);
}

.gen-chip input[type='checkbox'] {
  accent-color: #d8ae62;
  pointer-events: none;
}

.g-badge {
  font-size: 17px;
}

.g-info {
  flex: 1;
  min-width: 0;
}

.g-info b {
  display: block;
  font-size: 13px;
}

.g-info small {
  font-size: 11px;
  color: #ad9f88;
}

.g-state {
  font-style: normal;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 700;
  color: #ad9f88;
}

.gen-chip.active .g-state {
  color: #f3d794;
}

.gen-chip.disabled {
  cursor: not-allowed;
  opacity: 0.58;
}

.gen-chip.dead {
  border-color: rgba(190, 85, 76, 0.32);
  background: rgba(120, 32, 26, 0.14);
}

.gen-chip.dead .g-info b {
  text-decoration: line-through;
  color: #c79a96;
}

.gen-chip .dead-tag {
  color: #f49b94;
}

.estimate-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.est-card {
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid rgba(216, 174, 98, 0.2);
  background: rgba(0, 0, 0, 0.24);
  display: grid;
  gap: 3px;
}

.est-card span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: #ad9f88;
}

.est-card b {
  font-size: 13px;
  color: #f4ead6;
}

.est-card b.slow {
  color: #f4c16e;
}

.est-card b.warn {
  color: #f49b94;
}

.est-card small {
  font-weight: 500;
  color: #b4a58d;
  font-size: 11px;
}

.deploy-warn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 11px;
  border-radius: 8px;
  font-size: 12px;
  border: 1px solid rgba(211, 155, 61, 0.4);
  background: rgba(211, 155, 61, 0.12);
  color: #f4d08c;
}

.deploy-warn.danger {
  border-color: rgba(190, 85, 76, 0.45);
  background: rgba(190, 85, 76, 0.14);
  color: #f6b7b2;
}

.deploy-foot {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 20px;
  border-top: 1px solid rgba(216, 174, 98, 0.2);
  background: rgba(18, 14, 10, 0.94);
}

@media (max-width: 780px) and (min-height: 551px) {
  .deploy-body {
    grid-template-columns: 1fr;
    padding: 12px 14px;
  }
  .deploy-head,
  .deploy-foot {
    padding: 12px 14px;
  }
  .gen-list {
    max-height: none;
  }
}

@media (max-height: 550px) {
  .deploy-backdrop {
    padding: 6px;
    backdrop-filter: none;
    background: rgba(8, 6, 4, 0.84);
  }
  .deploy-modal {
    width: min(96vw, 760px);
    max-height: 92dvh;
    border-radius: 10px;
  }
  .deploy-head {
    padding: 6px 12px;
    gap: 6px;
    align-items: center;
  }
  .deploy-eyebrow {
    font-size: 9px;
  }
  .route-title {
    margin: 1px 0 0;
    font-size: 13.5px;
    gap: 5px;
  }
  .route-sub {
    font-size: 10px;
  }
  .deploy-body {
    grid-template-columns: 1.25fr 1fr;
    padding: 6px 12px;
    gap: 8px;
    overflow-y: auto;
  }
  .deploy-col-left,
  .deploy-col-right {
    gap: 5px;
  }
  .quick-row {
    padding: 4px 7px;
    gap: 6px;
    font-size: 10.5px;
    border-radius: 7px;
  }
  .quick-btns {
    gap: 4px;
  }
  .quick-btns button {
    min-width: 38px;
    height: 24px;
    padding: 0 5px;
    font-size: 10.5px;
    border-radius: 5px;
  }
  .preset-row {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    padding: 3px 6px;
    gap: 4px;
  }
  .preset-row::-webkit-scrollbar {
    display: none;
  }
  .preset-chip,
  .slot-save-btn {
    height: 22px;
    font-size: 9.5px;
  }
  .preset-chip {
    padding: 0 6px;
  }
  .slot-save-btn {
    width: 20px;
  }
  .units-list {
    gap: 4px;
  }
  .unit-row {
    grid-template-columns: 98px minmax(0, 1fr) 50px;
    gap: 6px;
    padding: 3px 7px;
    border-radius: 6px;
  }
  .u-label {
    gap: 5px;
  }
  .u-label b {
    font-size: 11px;
    line-height: 1.15;
  }
  .u-label small {
    font-size: 9.5px;
  }
  .u-num {
    height: 24px;
    padding: 0 4px;
    font-size: 11px;
    border-radius: 5px;
  }
  .gen-section {
    gap: 4px;
  }
  .gen-section-head {
    font-size: 10.5px;
  }
  .gen-section-head small {
    font-size: 9.5px;
  }
  .gen-empty {
    padding: 6px;
    font-size: 10.5px;
  }
  .gen-list {
    gap: 3px;
    max-height: 76px;
  }
  .gen-chip {
    padding: 3px 6px;
    gap: 5px;
    border-radius: 6px;
  }
  .g-info b {
    font-size: 11px;
    line-height: 1.15;
  }
  .g-info small {
    font-size: 9.5px;
  }
  .g-state {
    font-size: 9.5px;
  }
  .estimate-grid {
    gap: 5px;
  }
  .est-card {
    padding: 5px 7px;
    border-radius: 7px;
    gap: 1px;
  }
  .est-card span {
    font-size: 9.5px;
  }
  .est-card b {
    font-size: 11px;
  }
  .est-card small {
    font-size: 9.5px;
  }
  .deploy-warn {
    padding: 4px 7px;
    font-size: 10px;
    gap: 5px;
    border-radius: 6px;
  }
  .deploy-foot {
    padding: 6px 12px;
    gap: 6px;
  }
  .foot-summary {
    font-size: 10.5px;
  }
  .foot-actions {
    gap: 6px;
  }
  .foot-actions button {
    padding: 5px 10px;
    font-size: 11px;
    min-height: 30px;
  }
}

.foot-summary {
  font-size: 12px;
  color: #c7b89e;
}

.foot-summary b {
  color: #f3d794;
}

.foot-actions {
  display: flex;
  gap: 8px;
}
</style>
