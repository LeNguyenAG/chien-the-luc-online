<script setup>
import { computed, ref, watch } from 'vue';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Gauge,
  Shield,
  Users,
  Wheat,
  X,
} from '@lucide/vue';
import {
  SUPPLY_WAGON_RULES,
  grainPerSecToPerDay,
  pxPerSecToLiPerDay,
  pxToBattleLi,
  secondsToBattleDays,
} from '../data/conquestEngine.js';
import { OutpostIcon } from './icons/index.js';
import { t } from '../i18n/index.js';

const QUICK_PCTS = [25, 50, 75, 100];

const props = defineProps({
  fromNode: { type: Object, required: true },
  targets: { type: Array, default: () => [] }, // [{ code, name, short, tier, localGrain, localGrainMax, distancePx, etaSec, isOwn, ownerName }]
  initialTargetCode: { type: String, default: '' },
  economy: { type: Object, required: true },
  wagonSpeed: { type: Number, default: 50 },
});

const emit = defineEmits(['confirm', 'cancel']);

const selectedTargetCode = ref('');
const grainAmount = ref(0);
const activePct = ref(50);

const maxSendable = computed(() => Math.max(0, Math.floor(Number(props.economy?.localGrain ?? props.fromNode?.localGrain ?? 0))));
const minSendable = SUPPLY_WAGON_RULES.MIN_GRAIN;

const selectedTarget = computed(() =>
  props.targets.find((t) => t.code === selectedTargetCode.value) || props.targets[0] || null,
);

const remainingOrigin = computed(() => Math.max(0, maxSendable.value - grainAmount.value));
const targetAfter = computed(() => {
  if (!selectedTarget.value) return 0;
  return Math.min(
    Number(selectedTarget.value.localGrainMax || 1400),
    Math.floor(Number(selectedTarget.value.localGrain || 0)) + grainAmount.value,
  );
});
const targetOverflow = computed(() => {
  if (!selectedTarget.value) return 0;
  const raw = Math.floor(Number(selectedTarget.value.localGrain || 0)) + grainAmount.value;
  return Math.max(0, raw - Number(selectedTarget.value.localGrainMax || 1400));
});

const wagonSpeedLiPerDay = computed(() => pxPerSecToLiPerDay(props.wagonSpeed));
const econRatePerDay = computed(() => grainPerSecToPerDay(props.economy?.ratePerSec || 0));
const escortRadiusLi = pxToBattleLi(SUPPLY_WAGON_RULES.ESCORT_RADIUS_PX);
const canConfirm = computed(() =>
  Boolean(selectedTarget.value) && grainAmount.value >= minSendable && grainAmount.value <= maxSendable.value,
);

function applyPct(pct) {
  activePct.value = pct;
  const val = Math.floor((maxSendable.value * pct) / 100);
  grainAmount.value = maxSendable.value >= minSendable ? Math.max(minSendable, val) : 0;
}

function setAmount(raw) {
  activePct.value = null;
  const n = Math.floor(Number(raw) || 0);
  grainAmount.value = Math.max(0, Math.min(maxSendable.value, n));
}

function handleConfirm() {
  if (!canConfirm.value) return;
  emit('confirm', {
    fromCode: props.fromNode.code,
    toCode: selectedTarget.value.code,
    amount: grainAmount.value,
  });
}

watch(
  () => [props.fromNode?.code, props.initialTargetCode],
  () => {
    const exists = props.targets.some((t) => t.code === props.initialTargetCode);
    selectedTargetCode.value = exists ? props.initialTargetCode : (props.targets[0]?.code || '');
    applyPct(50);
  },
  { immediate: true },
);
</script>

<template>
  <div class="supply-backdrop" @click.self="emit('cancel')" @pointerdown.stop>
    <section class="supply-modal panel" role="dialog" aria-modal="true" :aria-label="t('supply.eyebrow')">
      <header class="sm-head">
        <div>
          <span class="sm-eyebrow">{{ t('supply.eyebrow') }}</span>
          <h3 class="sm-title">
            <OutpostIcon type="KHO_LUONG" :size="20" />
            <span>{{ fromNode.name }}</span>
            <ArrowRight v-if="selectedTarget" :size="16" class="sm-arrow" />
            <span v-if="selectedTarget">{{ selectedTarget.short }}</span>
          </h3>
        </div>
        <button type="button" class="icon-button" :title="t('common.close')" @click="emit('cancel')">
          <X :size="17" />
        </button>
      </header>

      <!-- Kinh tế lúa tại thành xuất phát -->
      <div class="sm-econ-grid">
        <div class="sm-econ-box gold">
          <span><Wheat :size="12" /> {{ t('supply.currentGrain') }}</span>
          <b>{{ economy.localGrain.toLocaleString('vi-VN') }} kg <small>/ {{ economy.localGrainMax }} kg</small></b>
        </div>
        <div class="sm-econ-box">
          <span>{{ t('supply.production') }}</span>
          <b>+{{ econRatePerDay }} kg/{{ t('supply.dayShort') }} <small>(+{{ economy.ratePerSec }} kg/s)</small></b>
          <em v-if="economy.isOutpost" class="sm-garrison-tag">
            {{ t('supply.garrison', { pct: economy.garrisonBonusPct, cap: economy.garrisonBonusCapPct }) }}
          </em>
        </div>
        <div class="sm-econ-box">
          <span><Users :size="12" /> {{ t('supply.maxSustain') }}</span>
          <b>{{ t('supply.troops', { n: economy.maxSustainedTroops }) }}</b>
        </div>
        <div class="sm-econ-box">
          <span><Shield :size="12" /> {{ t('supply.maxMarch') }}</span>
          <b>~{{ t('supply.troops', { n: economy.maxMarchTroops }) }}</b>
        </div>
      </div>

      <div class="sm-body">
        <div class="sm-field">
          <label for="supply-target">{{ t('supply.targetLabel') }}</label>
          <div v-if="!targets.length" class="sm-empty">
            {{ t('supply.noTarget', { name: fromNode.short }) }}
          </div>
          <select v-else id="supply-target" v-model="selectedTargetCode" class="sm-select">
            <option v-for="tg in targets" :key="tg.code" :value="tg.code">
              {{ tg.isOwn ? '🏰' : '🤝' }} {{ tg.name }} · {{ Math.floor(tg.localGrain) }}/{{ tg.localGrainMax }} kg · ~{{ pxToBattleLi(tg.distancePx) }} {{ t('supply.liShort') }} (~{{ secondsToBattleDays(tg.etaSec) }} {{ t('supply.dayShort') }})
            </option>
          </select>
        </div>

        <div class="sm-field">
          <div class="sm-qty-head">
            <label>{{ t('supply.qtyLabel') }}</label>
            <div class="sm-quick-btns">
              <button
                v-for="pct in QUICK_PCTS"
                :key="pct"
                type="button"
                :class="{ active: activePct === pct }"
                :disabled="maxSendable < minSendable"
                @click="applyPct(pct)"
              >
                {{ pct }}%
              </button>
            </div>
          </div>
          <div class="sm-slider-row">
            <input
              type="range"
              :min="0"
              :max="maxSendable"
              :value="grainAmount"
              :disabled="maxSendable < minSendable"
              class="sm-slider"
              @input="setAmount($event.target.value)"
            />
            <input
              type="number"
              :min="0"
              :max="maxSendable"
              :value="grainAmount"
              :disabled="maxSendable < minSendable"
              class="sm-num"
              @input="setAmount($event.target.value)"
            />
          </div>
        </div>

        <div class="sm-preview">
          <div class="sm-pv-item">
            <span><Gauge :size="13" /> {{ t('supply.speedLabel') }}</span>
            <b>{{ t('supply.speedLiDay', { li: wagonSpeedLiPerDay }) }} <small>{{ t('supply.speedNote', { mult: SUPPLY_WAGON_RULES.SPEED_MULT }) }}</small></b>
          </div>
          <div class="sm-pv-item">
            <span><Clock :size="13" /> {{ t('supply.etaLabel') }}</span>
            <b>{{ selectedTarget ? t('supply.etaDays', { days: secondsToBattleDays(selectedTarget.etaSec), sec: selectedTarget.etaSec }) : '—' }}</b>
          </div>
          <div class="sm-pv-item">
            <span>{{ t('supply.originRemain', { name: fromNode.short }) }}</span>
            <b>{{ t('supply.grainUnit', { n: remainingOrigin.toLocaleString('vi-VN') }) }}</b>
          </div>
          <div class="sm-pv-item">
            <span>{{ t('supply.targetAfter') }}</span>
            <b>
              {{ targetAfter.toLocaleString('vi-VN') }} kg
              <small v-if="targetOverflow > 0">{{ t('supply.overflow', { n: targetOverflow }) }}</small>
            </b>
          </div>
        </div>

        <div class="sm-warn">
          <AlertTriangle :size="15" />
          <span>
            <b>{{ t('supply.warnTitle') }}</b> {{ t('supply.warnBody', { radiusLi: escortRadiusLi, pct: Math.round(SUPPLY_WAGON_RULES.RAID_LOOT_RATIO * 100) }) }}
          </span>
        </div>
      </div>

      <footer class="sm-foot">
        <span class="sm-foot-note">{{ t('supply.minNote', { min: minSendable }) }}</span>
        <div class="sm-foot-actions">
          <button type="button" class="button button-ghost" @click="emit('cancel')">{{ t('common.cancel') }}</button>
          <button type="button" class="button sm-send-btn" :disabled="!canConfirm" @click="handleConfirm">
            <Wheat :size="15" /> {{ t('supply.sendBtn', { n: grainAmount }) }}
          </button>
        </div>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.supply-backdrop {
  position: fixed;
  inset: 0;
  z-index: 165;
  background: rgba(8, 6, 4, 0.76);
  backdrop-filter: blur(5px);
  display: grid;
  place-items: center;
  padding: 16px;
}

.supply-modal {
  width: min(640px, 96vw);
  max-height: 90vh;
  overflow-y: auto;
  padding: 0;
  border-radius: 14px;
  border: 1px solid rgba(234, 179, 8, 0.52);
  background: linear-gradient(160deg, #21190f, #130f0a);
  color: #f4ead6;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.68);
  display: grid;
}

.sm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 18px 12px;
  border-bottom: 1px solid rgba(216, 174, 98, 0.22);
}

.sm-eyebrow {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #facc15;
}

.sm-title {
  margin: 3px 0 0;
  font-size: 18px;
  display: flex;
  align-items: center;
  gap: 7px;
  color: #fef3c7;
}
.sm-arrow { color: #d8ae62; }

.sm-econ-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  padding: 12px 18px 0;
}

.sm-econ-box {
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.03);
  display: grid;
  gap: 2px;
}
.sm-econ-box.gold {
  border-color: rgba(250, 204, 21, 0.4);
  background: rgba(234, 179, 8, 0.1);
}
.sm-econ-box span {
  font-size: 10.5px;
  color: #cbbba0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.sm-econ-box b {
  font-size: 13px;
  color: #fef9c3;
}
.sm-econ-box small {
  font-size: 10.5px;
  font-weight: 500;
  color: #c7b89c;
}
.sm-garrison-tag {
  font-style: normal;
  font-size: 10px;
  font-weight: 700;
  color: #86efac;
}

.sm-body {
  padding: 14px 18px;
  display: grid;
  gap: 12px;
}

.sm-field {
  display: grid;
  gap: 6px;
}
.sm-field label {
  font-size: 12px;
  font-weight: 700;
  color: #e6d5b5;
}

.sm-select {
  height: 38px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid rgba(216, 174, 98, 0.42);
  background: #1a140d;
  color: #f8eed8;
  font-size: 13px;
}

.sm-empty {
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 12px;
  color: #fca5a5;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(248, 113, 113, 0.25);
}

.sm-qty-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sm-quick-btns {
  display: inline-flex;
  gap: 4px;
}
.sm-quick-btns button {
  padding: 3px 9px;
  border-radius: 6px;
  border: 1px solid rgba(216, 174, 98, 0.35);
  background: rgba(255, 255, 255, 0.04);
  color: #e6d5b5;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}
.sm-quick-btns button.active {
  color: #1c1306;
  background: linear-gradient(135deg, #fde047, #eab308);
  border-color: #fef08a;
}

.sm-slider-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 92px;
  gap: 10px;
  align-items: center;
}
.sm-slider {
  accent-color: #eab308;
}
.sm-num {
  height: 36px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid rgba(216, 174, 98, 0.42);
  background: #1a140d;
  color: #fef08a;
  font-size: 14px;
  font-weight: 800;
  text-align: right;
}

.sm-preview {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.sm-pv-item {
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.28);
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: grid;
  gap: 2px;
}
.sm-pv-item span {
  font-size: 11px;
  color: #bfb095;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.sm-pv-item b {
  font-size: 12.5px;
  color: #f8fafc;
}
.sm-pv-item small {
  font-weight: 400;
  color: #86efac;
  font-size: 10.5px;
}

.sm-warn {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 11px;
  border-radius: 9px;
  font-size: 11.5px;
  line-height: 1.45;
  color: #fde68a;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.32);
}

.sm-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid rgba(216, 174, 98, 0.2);
  background: rgba(12, 9, 6, 0.72);
}
.sm-foot-note {
  font-size: 11.5px;
  color: #b5a489;
}
.sm-foot-actions {
  display: flex;
  gap: 8px;
}
.sm-send-btn {
  color: #1c1306;
  font-weight: 800;
  border-color: #fde047;
  background: linear-gradient(135deg, #fde047, #eab308);
}
.sm-send-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (max-width: 620px) and (min-height: 551px) {
  .sm-econ-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .sm-preview {
    grid-template-columns: 1fr;
  }
}

@media (max-height: 550px) {
  .supply-backdrop {
    padding: 6px;
    backdrop-filter: none;
    background: rgba(8, 6, 4, 0.84);
  }
  .supply-modal {
    width: min(96vw, 680px);
    max-height: 92dvh;
    border-radius: 10px;
  }
  .sm-head {
    padding: 6px 12px;
    gap: 6px;
  }
  .sm-eyebrow {
    font-size: 9px;
  }
  .sm-title {
    margin: 1px 0 0;
    font-size: 13.5px;
  }
  .sm-econ-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 5px;
    padding: 6px 12px 0;
  }
  .sm-econ-box {
    padding: 4px 6px;
    border-radius: 6px;
    gap: 1px;
  }
  .sm-econ-box span {
    font-size: 9px;
  }
  .sm-econ-box b {
    font-size: 11px;
  }
  .sm-econ-box small,
  .sm-garrison-tag {
    font-size: 9px;
  }
  .sm-body {
    padding: 6px 12px;
    gap: 6px;
  }
  .sm-field {
    gap: 3px;
  }
  .sm-field label {
    font-size: 10.5px;
  }
  .sm-select {
    height: 28px;
    font-size: 11.5px;
    padding: 0 8px;
  }
  .sm-quick-btns button {
    padding: 2px 7px;
    font-size: 10px;
  }
  .sm-num {
    height: 26px;
    font-size: 12px;
  }
  .sm-preview {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 5px;
  }
  .sm-pv-item {
    padding: 4px 7px;
    border-radius: 6px;
  }
  .sm-pv-item span {
    font-size: 9.5px;
  }
  .sm-pv-item b {
    font-size: 11px;
  }
  .sm-warn {
    padding: 4px 8px;
    font-size: 10px;
    line-height: 1.25;
  }
  .sm-foot {
    padding: 6px 12px;
    gap: 6px;
  }
  .sm-foot-note {
    font-size: 10px;
  }
  .sm-foot-actions button {
    padding: 5px 10px;
    font-size: 11px;
    min-height: 30px;
  }
}
</style>
