<script setup>
import { computed, ref } from 'vue';
import {
  ArrowUpCircle,
  Check,
  Coins,
  Crown,
  Flame,
  Info,
  Shield,
  Swords,
  Users,
  X,
} from '@lucide/vue';
import { t } from '../i18n/index.js';
import { CAMPAIGN_ECONOMY } from '../data/campaign.data.js';
import {
  GENERAL_ROLE_META,
  UPGRADE_COST_TABLE,
  useCampaignStore,
} from '../stores/campaign.store.js';

defineProps({
  inline: { type: Boolean, default: false },
});
const emit = defineEmits(['close']);
const campaign = useCampaignStore();

const activeTab = ref('TROOPS'); // 'TROOPS' | 'GENERALS' | 'TABLE'
const maxLv = CAMPAIGN_ECONOMY.maxLevel;

const troopItems = computed(() => {
  const iconMap = { attack: Swords, defense: Shield, regen: Flame };
  return Object.values(CAMPAIGN_ECONOMY.troopUpgrades).map((meta) => {
    const level = campaign.upgrades.troops[meta.key] || 1;
    const cost = campaign.getTroopCost(meta.key);
    const isMax = cost === null || level >= maxLv;
    const curPct = Math.round((level - 1) * meta.bonusPerLevel * 100);
    const nextPct = Math.round(level * meta.bonusPerLevel * 100);
    const curReserve = meta.reservePerLevel ? (level - 1) * meta.reservePerLevel : 0;
    const nextReserve = meta.reservePerLevel ? level * meta.reservePerLevel : 0;
    return {
      ...meta,
      icon: iconMap[meta.key] || Swords,
      level,
      cost,
      isMax,
      canAfford: !isMax && campaign.gold >= cost,
      curText: meta.reservePerLevel ? t('upgrade.regenReserve', { pct: curPct, res: curReserve }) : `+${curPct}%`,
      nextText: meta.reservePerLevel ? t('upgrade.regenReserve', { pct: nextPct, res: nextReserve }) : `+${nextPct}%`,
    };
  });
});

const generalItems = computed(() =>
  CAMPAIGN_ECONOMY.generalUpgrade.roles.map((role) => {
    const meta = GENERAL_ROLE_META[role];
    const level = campaign.upgrades.generals[role] || 1;
    const cost = campaign.getGeneralCost(role);
    const isMax = cost === null || level >= maxLv;
    const curBuff = Math.round((level - 1) * CAMPAIGN_ECONOMY.generalUpgrade.buffPerLevel * 100);
    const nextBuff = Math.round(level * CAMPAIGN_ECONOMY.generalUpgrade.buffPerLevel * 100);
    return {
      ...meta,
      level,
      cost,
      isMax,
      canAfford: !isMax && campaign.gold >= cost,
      curBuff,
      nextBuff,
    };
  }),
);

function pct(val) {
  return `+${Math.round((Number(val) || 0) * 100)}%`;
}
</script>

<template>
  <div :class="inline ? 'upg-inline-wrap' : 'upg-backdrop'" @click.self="!inline && emit('close')">
    <section
      class="upg-modal panel"
      :class="{ 'upg-inline': inline }"
      :role="inline ? undefined : 'dialog'"
      :aria-modal="inline ? undefined : 'true'"
      :aria-label="t('upgrade.aria')"
    >
      <header class="upg-head">
        <div>
          <span class="eyebrow">{{ t('upgrade.eyebrow') }}</span>
          <h2>{{ t('upgrade.title') }}</h2>
        </div>

        <div class="upg-head-right">
          <div class="upg-gold">
            <Coins :size="16" />
            <b>{{ campaign.gold.toLocaleString('vi-VN') }}</b>
            <span>{{ t('campaign.gold') }}</span>
          </div>
          <button v-if="!inline" type="button" class="icon-button" :title="t('common.close')" @click="emit('close')">
            <X :size="18" />
          </button>
        </div>
      </header>

      <!-- Thanh tổng quan chỉ số đang hiệu lực -->
      <div class="upg-summary">
        <span><Swords :size="13" /> {{ t('upgrade.atk') }} <b>{{ pct(campaign.bonuses.attackPct) }}</b></span>
        <span><Shield :size="13" /> {{ t('upgrade.def') }} <b>{{ pct(campaign.bonuses.defensePct) }}</b></span>
        <span><Flame :size="13" /> {{ t('upgrade.regen') }} <b>{{ pct(campaign.bonuses.regenPct) }}</b></span>
        <span><Users :size="13" /> {{ t('upgrade.reserve') }} <b>+{{ campaign.bonuses.bonusReserve }}</b></span>
        <span><Crown :size="13" /> {{ t('upgrade.genBuff') }} <b>{{ pct(campaign.bonuses.generalBuffPct) }}</b></span>
      </div>

      <nav class="upg-tabs">
        <button type="button" :class="{ active: activeTab === 'TROOPS' }" @click="activeTab = 'TROOPS'">
          <Swords :size="15" /> {{ t('upgrade.tabArmy') }}
        </button>
        <button type="button" :class="{ active: activeTab === 'GENERALS' }" @click="activeTab = 'GENERALS'">
          <Crown :size="15" /> {{ t('upgrade.tabGenerals') }}
        </button>
        <button type="button" :class="{ active: activeTab === 'TABLE' }" @click="activeTab = 'TABLE'">
          <Info :size="15" /> {{ t('upgrade.tabCosts') }}
        </button>
      </nav>

      <div v-if="campaign.lastError" class="alert alert-error upg-alert">{{ campaign.lastError }}</div>
      <div v-else-if="campaign.lastMessage" class="alert alert-success upg-alert">{{ campaign.lastMessage }}</div>

      <div class="upg-body">
        <!-- TAB QUÂN ĐỘI -->
        <div v-if="activeTab === 'TROOPS'" class="troop-list">
          <article v-for="item in troopItems" :key="item.key" class="upg-card troop-card">
            <div class="card-icon">
              <component :is="item.icon" :size="20" />
            </div>

            <div class="card-info">
              <div class="card-title-row">
                <h3>{{ item.name }}</h3>
                <span class="lv-badge">Lv.{{ item.level }} / {{ maxLv }}</span>
              </div>
              <p>{{ item.description }}</p>
              <div class="lv-bar">
                <div class="lv-bar-fill" :style="{ width: `${(item.level / maxLv) * 100}%` }" />
              </div>
              <div class="stat-delta">
                <span>{{ t('upgrade.current') }} <b>{{ item.curText }}</b></span>
                <span v-if="!item.isMax" class="next-val">→ {{ t('upgrade.next') }} <b>{{ item.nextText }}</b></span>
                <span v-else class="max-val">{{ t('upgrade.maxed') }}</span>
              </div>
            </div>

            <button
              type="button"
              class="button upg-btn"
              :class="item.canAfford ? 'button-primary' : 'button-secondary'"
              :disabled="!item.canAfford"
              @click="campaign.upgradeTroop(item.key)"
            >
              <template v-if="item.isMax">
                <Check :size="15" /> {{ t('upgrade.max') }}
              </template>
              <template v-else>
                <ArrowUpCircle :size="15" />
                {{ item.cost.toLocaleString('vi-VN') }} {{ t('campaign.gold') }}
              </template>
            </button>
          </article>
        </div>

        <!-- TAB VÕ TƯỚNG -->
        <div v-else-if="activeTab === 'GENERALS'" class="general-grid">
          <article
            v-for="g in generalItems"
            :key="g.role"
            class="upg-card general-card"
            :style="{ '--gc': g.color }"
          >
            <header class="gen-head">
              <span class="gen-badge">{{ g.badge }}</span>
              <div class="gen-title">
                <h3>{{ g.title }}</h3>
                <small>{{ g.focus }}</small>
              </div>
              <span class="lv-badge">Lv.{{ g.level }}/{{ maxLv }}</span>
            </header>

            <div class="lv-bar">
              <div class="lv-bar-fill gen-fill" :style="{ width: `${(g.level / maxLv) * 100}%` }" />
            </div>

            <footer class="gen-foot">
              <div class="stat-delta compact">
                <span>Buff: <b>+{{ g.curBuff }}%</b></span>
                <span v-if="!g.isMax" class="next-val">→ <b>+{{ g.nextBuff }}%</b></span>
              </div>
              <button
                type="button"
                class="button upg-btn sm"
                :class="g.canAfford ? 'button-primary' : 'button-secondary'"
                :disabled="!g.canAfford"
                @click="campaign.upgradeGeneral(g.role)"
              >
                <template v-if="g.isMax">
                  <Check :size="14" /> {{ t('upgrade.max') }}
                </template>
                <template v-else>
                  <Coins :size="13" /> {{ g.cost.toLocaleString('vi-VN') }}
                </template>
              </button>
            </footer>
          </article>
        </div>

        <!-- TAB BẢNG CHI PHÍ -->
        <div v-else class="cost-table-wrap">
          <p class="muted table-note">
            {{ t('upgrade.costNote') }}
          </p>
          <table class="cost-table">
            <thead>
              <tr>
                <th>{{ t('upgrade.colLevel') }}</th>
                <th>{{ t('upgrade.colTroop') }}</th>
                <th>{{ t('upgrade.colGeneral') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in UPGRADE_COST_TABLE" :key="row.fromLevel">
                <td><b>Lv.{{ row.fromLevel }} → Lv.{{ row.toLevel }}</b></td>
                <td>{{ row.troopCost.toLocaleString('vi-VN') }} {{ t('campaign.gold') }}</td>
                <td>{{ row.generalCost.toLocaleString('vi-VN') }} {{ t('campaign.gold') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <footer class="upg-foot">
        <small class="muted">{{ t('upgrade.saveNote') }}</small>
        <button type="button" class="button button-secondary" @click="emit('close')">{{ t('common.close') }}</button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.upg-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  background: rgba(8, 6, 4, 0.78);
  backdrop-filter: blur(6px);
  display: grid;
  place-items: center;
  padding: 18px;
}

.upg-modal {
  width: min(760px, 100%);
  max-height: 88vh;
  display: grid;
  grid-template-rows: auto auto auto auto 1fr auto;
  padding: 22px;
  gap: 12px;
  background: linear-gradient(160deg, #1d1811, #13100c);
  border-color: var(--line-strong);
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.6);
}

.upg-inline-wrap {
  width: 100%;
}

.upg-modal.upg-inline {
  width: 100%;
  max-height: none;
  box-shadow: none;
}

.upg-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
}

.upg-head h2 {
  margin: 4px 0 0;
  font-size: 24px;
  font-family: Georgia, "Times New Roman", serif;
  color: var(--gold-light);
}

.upg-head-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.upg-gold {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 10px;
  border: 1px solid var(--line-strong);
  background: rgba(216, 174, 98, 0.14);
  color: var(--gold-light);
  font-size: 14px;
}

.upg-gold span {
  font-size: 12px;
  color: var(--muted);
}

.upg-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.025);
  font-size: 12px;
  color: var(--muted);
}

.upg-summary span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.upg-summary b {
  color: var(--ink);
}

.upg-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.25);
}

.upg-tabs button {
  flex: 1 1 120px;
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.upg-tabs button.active {
  color: var(--gold-light);
  border-color: var(--line-strong);
  background: rgba(216, 174, 98, 0.14);
}

.upg-alert {
  margin: 0;
  padding: 8px 12px;
  font-size: 12px;
}

.upg-body {
  overflow-y: auto;
  padding-right: 4px;
}

.troop-list {
  display: grid;
  gap: 10px;
}

.upg-card {
  border: 1px solid var(--line);
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.025);
  padding: 14px;
}

.troop-card {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
}

.card-icon {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: rgba(216, 174, 98, 0.12);
  border: 1px solid var(--line-strong);
  color: var(--gold-light);
}

.card-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.card-info h3,
.gen-title h3 {
  margin: 0;
  font-size: 15px;
}

.card-info p {
  margin: 3px 0 8px;
  font-size: 12px;
  color: var(--muted);
}

.lv-badge {
  padding: 2px 8px;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 800;
  color: var(--gold-light);
  border: 1px solid var(--line-strong);
  background: rgba(216, 174, 98, 0.1);
  white-space: nowrap;
}

.lv-bar {
  height: 6px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
  margin-bottom: 6px;
}

.lv-bar-fill {
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, #c99340, #f3d794);
  transition: width 0.25s ease;
}

.gen-fill {
  background: linear-gradient(90deg, var(--gc, #d8ae62), #f5e2b0);
}

.stat-delta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: var(--muted);
}

.stat-delta b {
  color: var(--ink);
}

.next-val b {
  color: #8ad6a7;
}

.max-val {
  color: var(--gold-light);
  font-weight: 700;
}

.upg-btn {
  min-width: 130px;
  white-space: nowrap;
}

.upg-btn.sm {
  min-width: 96px;
  min-height: 34px;
  padding: 0 11px;
  font-size: 12px;
}

.general-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.general-card {
  display: grid;
  gap: 8px;
}

.gen-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.gen-badge {
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  border-radius: 8px;
  font-size: 17px;
  background: color-mix(in srgb, var(--gc, #d8ae62) 18%, transparent);
  border: 1px solid color-mix(in srgb, var(--gc, #d8ae62) 45%, var(--line));
}

.gen-title {
  min-width: 0;
  flex: 1;
}

.gen-title small {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  line-height: 1.35;
  color: var(--muted);
}

.gen-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cost-table-wrap {
  display: grid;
  gap: 10px;
}

.table-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
}

.cost-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.cost-table th,
.cost-table td {
  padding: 9px 12px;
  text-align: left;
  border-bottom: 1px solid var(--line);
}

.cost-table th {
  color: var(--gold-light);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  background: rgba(255, 255, 255, 0.03);
}

.upg-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}

@media (max-width: 640px) {
  .troop-card {
    grid-template-columns: 1fr;
  }
  .upg-btn {
    width: 100%;
  }
  .general-grid {
    grid-template-columns: 1fr;
  }
}
</style>
