<script setup>
import { computed, ref } from 'vue';
import {
  ArrowUpCircle,
  Check,
  Coins,
  Crown,
  Flame,
  Info,
  Lock,
  Shield,
  Swords,
  Users,
  X,
} from '@lucide/vue';
import { t } from '../i18n/index.js';
import { CAMPAIGN_ECONOMY } from '../data/campaign.data.js';
import { GENERAL_UNLOCK_CHAPTER } from '../data/warfare.data.js';
import {
  GENERAL_ROLE_META,
  UPGRADE_COST_TABLE,
  useCampaignStore,
} from '../stores/campaign.store.js';
import { useArmyStore } from '../stores/army.store.js';
import SpritePortrait from './SpritePortrait.vue';
import { GeneralBannerIcon } from './icons/index.js';
import { resolveGeneralSpriteKey } from '../data/battleAssetManager.js';

const TROOP_UPG_VISUAL = Object.freeze({
  attack: { art: '/assets/nodes/node_ore_mine.webp', color: '#d9534f' },
  defense: { art: '/assets/nodes/node_citadel_large.webp', color: '#4a90d9' },
  regen: { art: '/assets/nodes/node_granary.webp', color: '#38ad82' },
});

const props = defineProps({
  inline: { type: Boolean, default: false },
});
const emit = defineEmits(['close']);
const campaign = useCampaignStore();
const army = useArmyStore();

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
    const armyGen = army.generals.find((g) => g.role === role);
    const isUnlocked = armyGen ? Boolean(armyGen.isUnlocked) : false;
    const unlockChapter = GENERAL_UNLOCK_CHAPTER[role]?.chapter || 1;
    const level = armyGen ? Number(armyGen.level || 1) : (campaign.upgrades.generals[role] || 1);
    const cost = campaign.getGeneralCost(role);
    const isMax = cost === null || level >= maxLv;
    const curBuff = Math.round((level - 1) * CAMPAIGN_ECONOMY.generalUpgrade.buffPerLevel * 100);
    const nextBuff = Math.round(level * CAMPAIGN_ECONOMY.generalUpgrade.buffPerLevel * 100);
    return {
      ...meta,
      isUnlocked,
      unlockChapter,
      level,
      cost,
      isMax,
      canAfford: isUnlocked && !isMax && army.gold >= cost,
      curBuff,
      nextBuff,
    };
  }),
);

function handleUpgradeTroop(key) {
  const res = campaign.upgradeTroop(key);
  if (res?.ok) {
    army.gold = campaign.gold;
  }
}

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
        <span class="sum-chip st-atk"><Swords :size="13" /> {{ t('upgrade.atk') }} <b>{{ pct(campaign.bonuses.attackPct) }}</b></span>
        <span class="sum-chip st-def"><Shield :size="13" /> {{ t('upgrade.def') }} <b>{{ pct(campaign.bonuses.defensePct) }}</b></span>
        <span class="sum-chip st-reg"><Flame :size="13" /> {{ t('upgrade.regen') }} <b>{{ pct(campaign.bonuses.regenPct) }}</b></span>
        <span class="sum-chip st-res"><Users :size="13" /> {{ t('upgrade.reserve') }} <b>+{{ campaign.bonuses.bonusReserve }}</b></span>
        <span class="sum-chip st-gen"><Crown :size="13" /> {{ t('upgrade.genBuff') }} <b>{{ pct(campaign.bonuses.generalBuffPct) }}</b></span>
      </div>

      <nav class="upg-tabs">
        <button type="button" :class="{ active: activeTab === 'TROOPS' }" @click="activeTab = 'TROOPS'">
          <Swords :size="15" /> {{ t('upgrade.tabArmy') }}
        </button>
        <button v-if="!props.inline" type="button" :class="{ active: activeTab === 'GENERALS' }" @click="activeTab = 'GENERALS'">
          <Crown :size="15" /> {{ t('upgrade.tabGenerals') }}
        </button>
        <button type="button" :class="{ active: activeTab === 'TABLE' }" @click="activeTab = 'TABLE'">
          <Info :size="15" /> {{ t('upgrade.tabCosts') }}
        </button>
      </nav>

      <div v-if="campaign.lastError" class="alert alert-error upg-alert">{{ campaign.lastError }}</div>
      <div v-else-if="campaign.lastMessage" class="alert alert-success upg-alert">{{ campaign.lastMessage }}</div>

      <div class="upg-body">
        <Transition name="tab-slide" mode="out-in">
        <!-- TAB QUÂN ĐỘI -->
        <div v-if="activeTab === 'TROOPS'" key="TROOPS" class="troop-list">
          <article
            v-for="item in troopItems"
            :key="item.key"
            class="upg-card troop-card"
            :style="{ '--tc': TROOP_UPG_VISUAL[item.key]?.color || '#e6b85c' }"
          >
            <div class="troop-art-frame">
              <img
                v-if="TROOP_UPG_VISUAL[item.key]?.art"
                :src="TROOP_UPG_VISUAL[item.key].art"
                :alt="item.name"
                class="troop-art-img"
                loading="lazy"
                decoding="async"
              />
              <span class="troop-art-crest">
                <component :is="item.icon" :size="15" />
              </span>
            </div>

            <div class="card-info">
              <div class="card-title-row">
                <h3>{{ item.name }}</h3>
                <span class="lv-badge">Lv.{{ item.level }} / {{ maxLv }}</span>
              </div>
              <p>{{ item.description }}</p>
              <div class="lv-bar">
                <div class="lv-bar-fill troop-fill" :style="{ width: `${(item.level / maxLv) * 100}%` }" />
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
              @click="handleUpgradeTroop(item.key)"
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

        <!-- TAB VÕ TƯỚNG (chỉ hiện khi mở modal độc lập; trong Quân Doanh đã có tab Võ Tướng riêng) -->
        <div v-else-if="!props.inline && activeTab === 'GENERALS'" key="GENERALS" class="general-grid">
          <article
            v-for="g in generalItems"
            :key="g.role"
            class="upg-card general-card"
            :class="{ locked: !g.isUnlocked }"
            :style="{ '--gc': g.color }"
          >
            <header class="gen-head">
              <div class="gen-portrait-box">
                <SpritePortrait
                  :sprite-key="resolveGeneralSpriteKey(g.role)"
                  :width="72"
                  :height="78"
                  :locked="!g.isUnlocked"
                />
                <span class="gen-crest">
                  <GeneralBannerIcon :role="g.role" :size="18" />
                </span>
              </div>
              <div class="gen-title">
                <div class="card-title-row">
                  <h3>{{ g.title }}</h3>
                  <span class="lv-badge">Lv.{{ g.level }}/{{ maxLv }}</span>
                </div>
                <small>{{ g.focus }}</small>
                <div class="lv-bar gen-bar">
                  <div class="lv-bar-fill gen-fill" :style="{ width: `${(g.level / maxLv) * 100}%` }" />
                </div>
              </div>
            </header>

            <footer class="gen-foot">
              <div v-if="!g.isUnlocked" class="stat-delta compact">
                <span><Lock :size="12" /> {{ t('army.unlockGeneral', { ch: g.unlockChapter }) }}</span>
              </div>
              <template v-else>
                <div class="stat-delta compact">
                  <span>Buff: <b>+{{ g.curBuff }}%</b></span>
                  <span v-if="!g.isMax" class="next-val">→ <b>+{{ g.nextBuff }}%</b></span>
                </div>
                <button
                  type="button"
                  class="button upg-btn sm"
                  :class="g.canAfford ? 'button-primary' : 'button-secondary'"
                  :disabled="army.busy || !g.canAfford"
                  @click="army.upgradeGeneral(g.role)"
                >
                  <template v-if="g.isMax">
                    <Check :size="14" /> {{ t('upgrade.max') }}
                  </template>
                  <template v-else>
                    <Coins :size="13" /> {{ g.cost.toLocaleString('vi-VN') }}
                  </template>
                </button>
              </template>
            </footer>
          </article>
        </div>

        <!-- TAB BẢNG CHI PHÍ -->
        <div v-else key="TABLE" class="cost-table-wrap">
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
        </Transition>
      </div>

      <footer class="upg-foot">
        <small class="muted">{{ t('upgrade.saveNote') }}</small>
        <button v-if="!props.inline" type="button" class="button button-secondary" @click="emit('close')">{{ t('common.close') }}</button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.upg-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  background: var(--modal-backdrop);
  display: grid;
  place-items: center;
  padding: 18px;
}

.upg-modal {
  width: min(820px, 100%);
  max-height: 88vh;
  display: grid;
  grid-template-rows: auto auto auto auto 1fr auto;
  padding: 22px 24px;
  gap: 14px;
  background:
    radial-gradient(ellipse 52% 28% at 88% 0%, rgba(230, 184, 92, 0.13), transparent 60%),
    linear-gradient(164deg, var(--surface-elevated), rgba(11, 15, 24, 0.98));
  border-color: var(--line-strong);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.62);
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
  align-items: center;
  gap: 14px;
}

.upg-head h2 {
  margin: 3px 0 0;
  font-size: clamp(21px, 2.3vw, 26px);
  font-family: var(--font-display);
  letter-spacing: 0.02em;
  color: var(--gold-light);
  text-shadow: 0 2px 10px rgba(230, 184, 92, 0.24);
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
  min-height: 38px;
  padding: 0 14px;
  border-radius: var(--radius-chamfer);
  border: 1px solid var(--gold);
  background: linear-gradient(180deg, rgba(176, 126, 44, 0.28), rgba(78, 52, 18, 0.42));
  color: var(--gold-light);
  font-size: 14px;
  box-shadow: inset 0 1px 0 rgba(252, 230, 168, 0.24);
}

.upg-gold b {
  font-family: var(--font-display);
  font-size: 15.5px;
}

.upg-gold span {
  font-size: 12px;
  color: var(--muted);
}

.upg-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-chamfer);
  background: rgba(9, 13, 21, 0.72);
  font-size: 12px;
}

.sum-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 99px;
  border: 1px solid rgba(224, 188, 114, 0.16);
  background: rgba(20, 26, 38, 0.72);
  color: var(--muted);
}

.sum-chip b {
  color: var(--ink);
  font-family: var(--font-display);
  font-size: 13px;
}

.sum-chip.st-atk svg { color: #f8a599; }
.sum-chip.st-def svg { color: #93c5fd; }
.sum-chip.st-reg svg { color: #7ee8be; }
.sum-chip.st-res svg { color: #fde08a; }
.sum-chip.st-gen svg { color: var(--gold); }

.upg-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: var(--radius-chamfer);
  background: rgba(9, 13, 21, 0.72);
}

.upg-tabs button {
  --t1: #c2412c;
  --t2: #d4982a;
  flex: 1 1 130px;
  min-height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px solid color-mix(in srgb, var(--t1) 50%, var(--t2));
  border-radius: var(--radius-chamfer);
  clip-path: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px);
  background: linear-gradient(120deg, color-mix(in srgb, var(--t1) 24%, #131824), color-mix(in srgb, var(--t2) 24%, #101520));
  color: #f4ebd8;
  font-size: 13px;
  font-weight: 750;
  cursor: pointer;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, filter var(--dur-fast) ease, color var(--dur-fast) ease;
}

.upg-tabs button:nth-child(1) { --t1: #c2412c; --t2: #d4982a; }
.upg-tabs button:nth-child(2) { --t1: #c49c28; --t2: #1f9b76; }
.upg-tabs button:nth-child(3) { --t1: #1f9b76; --t2: #326cc4; }

.upg-tabs button:hover {
  color: #ffffff;
  border-color: color-mix(in srgb, var(--t2) 72%, #fff3d1);
  background: linear-gradient(120deg, color-mix(in srgb, var(--t1) 44%, #141926), color-mix(in srgb, var(--t2) 44%, #121722));
  transform: translateY(-1.5px);
}

.upg-tabs button:active {
  transform: translateY(1px) scale(0.98);
}

.upg-tabs button.active {
  color: #ffffff;
  border-color: color-mix(in srgb, var(--t2) 55%, #fff5d6);
  background: linear-gradient(120deg, var(--t1), var(--t2));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.34), 0 6px 16px color-mix(in srgb, var(--t1) 36%, transparent);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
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
  gap: 12px;
}

.upg-card {
  border: 1px solid var(--line);
  border-radius: var(--radius-chamfer);
  background:
    linear-gradient(162deg, rgba(25, 32, 46, 0.95), rgba(13, 17, 26, 0.98));
  padding: 15px 16px;
  box-shadow: inset 0 1px 0 rgba(255, 240, 200, 0.1), 0 8px 20px rgba(3, 6, 12, 0.36);
  transition: transform var(--dur-base) var(--ease-out), border-color var(--dur-base) ease;
}

.upg-card:hover {
  transform: translateY(-2px);
  border-color: var(--line-strong);
}

.troop-card {
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  border-left: 3px solid var(--tc, var(--gold));
  background:
    radial-gradient(circle at 92% 10%, color-mix(in srgb, var(--tc, var(--gold)) 12%, transparent), transparent 45%),
    linear-gradient(162deg, rgba(25, 32, 46, 0.96), rgba(13, 17, 26, 0.98));
}

.troop-card:hover {
  border-color: color-mix(in srgb, var(--tc, var(--gold)) 72%, var(--gold-light));
}

.troop-art-frame {
  position: relative;
  width: 92px;
  height: 74px;
  border-radius: 9px;
  overflow: hidden;
  border: 1.5px solid color-mix(in srgb, var(--tc, var(--gold)) 58%, var(--line-strong));
  background: rgba(10, 14, 22, 0.94);
  box-shadow: inset 0 1px 0 rgba(255, 240, 200, 0.2), 0 4px 12px rgba(0, 0, 0, 0.44);
}

.troop-art-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: contrast(1.08) saturate(1.12);
  transition: transform var(--dur-base) var(--ease-out);
}

.troop-card:hover .troop-art-img {
  transform: scale(1.06);
}

.troop-art-crest {
  position: absolute;
  bottom: 4px;
  right: 4px;
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  border-radius: 6px;
  background: rgba(10, 14, 22, 0.88);
  border: 1px solid color-mix(in srgb, var(--tc, var(--gold)) 68%, var(--gold-light));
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
  font-family: var(--font-display);
  font-size: 17.5px;
  letter-spacing: 0.02em;
  color: var(--gold-light);
}

.card-info p {
  margin: 4px 0 9px;
  font-size: 12.5px;
  color: var(--muted);
  line-height: 1.45;
}

.lv-badge {
  padding: 3px 9px;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 800;
  color: var(--gold-light);
  border: 1px solid var(--line-strong);
  background: rgba(230, 184, 92, 0.14);
  white-space: nowrap;
}

.lv-bar {
  height: 6px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
  margin-bottom: 7px;
}

.lv-bar-fill {
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, #c99340, var(--gold-light));
  transition: width 220ms ease;
}

.troop-fill {
  background: linear-gradient(90deg, var(--tc, var(--gold)), var(--gold-light));
}

.gen-fill {
  background: linear-gradient(90deg, var(--gc, var(--gold)), var(--gold-light));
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
  color: var(--jade-bright);
}

.max-val {
  color: var(--gold-light);
  font-weight: 700;
}

.upg-btn {
  min-width: 136px;
  min-height: 44px;
  white-space: nowrap;
}

.upg-btn.sm {
  min-width: 104px;
  min-height: 38px;
  padding: 0 12px;
  font-size: 12.5px;
}

/* ====== TAB VÕ TƯỚNG (SHARP SPRITE PORTRAITS) ====== */
.general-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(290px, 100%), 1fr));
  gap: 12px;
}

.general-card {
  display: grid;
  gap: 10px;
  border-top: 2.5px solid color-mix(in srgb, var(--gc, var(--gold)) 78%, var(--gold-light));
  background:
    radial-gradient(circle at 92% 8%, color-mix(in srgb, var(--gc, var(--gold)) 13%, transparent), transparent 46%),
    linear-gradient(162deg, rgba(25, 32, 46, 0.96), rgba(13, 17, 26, 0.98));
}

.general-card:hover {
  border-color: color-mix(in srgb, var(--gc, var(--gold)) 76%, var(--gold-light));
}

.general-card:hover :deep(.sprite-portrait-canvas) {
  transform: translateY(-2px) scale(1.04);
}

.gen-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.gen-portrait-box {
  position: relative;
  width: 78px;
  height: 84px;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  border-radius: var(--radius-chamfer);
  border: 1.5px solid color-mix(in srgb, var(--gc, var(--gold)) 60%, rgba(252, 230, 168, 0.35));
  background:
    radial-gradient(circle at 50% 44%, color-mix(in srgb, var(--gc, var(--gold)) 24%, transparent), transparent 68%),
    linear-gradient(180deg, rgba(24, 31, 46, 0.94) 0%, rgba(12, 16, 24, 0.98) 74%, rgba(32, 23, 13, 0.96) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 244, 208, 0.2), 0 4px 12px rgba(0, 0, 0, 0.42);
  overflow: hidden;
}

.gen-crest {
  position: absolute;
  top: 4px;
  left: 4px;
  width: 22px;
  height: 22px;
  display: grid;
  place-items: center;
  border-radius: 5px;
  background: rgba(11, 15, 24, 0.86);
  border: 1px solid rgba(230, 184, 92, 0.45);
}

.gen-title {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 4px;
}

.gen-title small {
  display: block;
  font-size: 11.5px;
  line-height: 1.38;
  color: var(--muted);
}

.gen-bar {
  margin-top: 3px;
  margin-bottom: 0;
}

.gen-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(224, 188, 114, 0.14);
}

/* ====== TAB BẢNG CHI PHÍ ====== */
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
  border: 1px solid var(--line);
  border-radius: 10px;
  overflow: hidden;
}

.cost-table th,
.cost-table td {
  padding: 9px 13px;
  text-align: left;
  border-bottom: 1px solid var(--line);
}

.cost-table th {
  color: var(--gold-light);
  font-family: var(--font-display);
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  background: rgba(230, 184, 92, 0.1);
}

.cost-table tbody tr:nth-child(even) {
  background: rgba(255, 255, 255, 0.02);
}

.upg-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

@media (max-width: 680px) {
  .upg-modal {
    padding: 15px;
  }
  .troop-card {
    grid-template-columns: 78px minmax(0, 1fr);
  }
  .troop-card .upg-btn {
    grid-column: 1 / -1;
    width: 100%;
  }
  .troop-art-frame {
    width: 78px;
    height: 66px;
  }
}
</style>
