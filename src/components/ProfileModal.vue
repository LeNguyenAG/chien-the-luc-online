<script setup>
import { computed, onMounted, ref } from 'vue';
import { Award, Camera, Check, Crown, Flame, Lock, Shield, Sparkles, Swords, Trash2, Trophy, Upload, X } from '@lucide/vue';
import { useAuthStore } from '../stores/auth.store.js';
import { useArmyStore } from '../stores/army.store.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';
import { HERO_AVATAR_CATALOG, HERO_RARITY_META } from '../data/generalsRoster.data.js';
import { POINTS_PER_BONUS_STAR, getRankTier } from '../data/rank.data.js';
import api, { apiError } from '../api/axios.js';
import { i18nState, setLocale, t } from '../i18n/index.js';
import { localizeRegion } from '../i18n/geo.js';
import UserAvatar from './UserAvatar.vue';
import RankBadge from './icons/RankBadge.vue';

const emit = defineEmits(['close']);
const auth = useAuthStore();
const army = useArmyStore();
const mp = useMultiplayerStore();
const showHeroAvatars = ref(false);

const displayName = ref(auth.user?.displayName || '');
const email = ref(auth.user?.email || '');
const preferredLanguage = ref(auth.user?.preferredLanguage || i18nState.locale || 'vi');
const avatarPreview = ref(auth.user?.avatarUrl || '');
const compressedKb = ref(0);
const fileInput = ref(null);
const saving = ref(false);
const localError = ref('');
const localSuccess = ref('');
const stats = ref(null);
const rankInfo = ref(null);
const ladderPos = ref(null);
const seasonTrophies = ref([]);
const loadingStats = ref(false);

const imperialCrownsCount = computed(() => seasonTrophies.value.filter((tr) => tr.titleTier === 'IMPERIAL' || tr.placement === 1).length);

const currentSeasonNumber = computed(() => Number(mp.season?.seasonNumber || 1));
const currentTierMeta = computed(() => getRankTier(rankInfo.value?.rankTier || 'SAT'));
const peakTierMeta = computed(() => getRankTier(rankInfo.value?.peakRank || rankInfo.value?.rankTier || 'SAT'));
const rankPointsPct = computed(() => {
  const pts = Math.max(0, Number(rankInfo.value?.rankPoints || 0));
  return Math.min(100, Math.round((pts / POINTS_PER_BONUS_STAR) * 100));
});

const ownedHeroIdSet = computed(() => {
  const set = new Set();
  for (const h of army.ownedHeroes || []) {
    const id = typeof h === 'string' ? h : (h?.heroId || h?.hero_id || h?.id);
    if (id) set.add(String(id));
  }
  return set;
});

const heroAvatarOptions = computed(() => {
  const owned = ownedHeroIdSet.value;
  return HERO_AVATAR_CATALOG
    .map((item) => ({
      ...item,
      unlocked: item.isApprentice || owned.has(item.heroId),
      rarityColor: HERO_RARITY_META[item.rarity]?.color || '#94a3b8',
    }))
    .sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
});

const unlockedHeroAvatarCount = computed(() => heroAvatarOptions.value.filter((x) => x.unlocked).length);

function selectHeroAvatar(item) {
  if (!item?.unlocked) return;
  localError.value = '';
  localSuccess.value = '';
  avatarPreview.value = item.portrait;
  compressedKb.value = 0;
}

onMounted(async () => {
  loadingStats.value = true;
  try {
    const tasks = [api.get('/rank/me')];
    if (!army.loaded) tasks.push(army.fetchProfile().catch(() => null));
    const [rankRes] = await Promise.all(tasks);
    const data = rankRes?.data;
    if (data?.stats) stats.value = data.stats;
    if (data?.rank) rankInfo.value = data.rank;
    if (data?.ladderPosition) ladderPos.value = Number(data.ladderPosition);
    if (Array.isArray(data?.seasonTrophies)) seasonTrophies.value = data.seasonTrophies;
  } catch { /* ignore */ } finally {
    loadingStats.value = false;
  }
});

const MAX_BYTES = 500 * 1024;

/**
 * Nén ảnh ở client bằng Canvas (crop vuông tối đa 256×256, xuất WebP/JPEG ~15–45KB) để cực nhẹ cho TiDB Cloud.
 */
function compressImageToDataUrl(file, maxDim = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(t('app.errReadFile')));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(t('app.errInvalidImg')));
      img.onload = () => {
        const side = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - side) / 2);
        const sy = Math.floor((img.height - side) / 2);
        const outSize = Math.min(maxDim, side || maxDim);

        const canvas = document.createElement('canvas');
        canvas.width = outSize;
        canvas.height = outSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error(t('app.errNoCanvas')));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);

        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (dataUrl.length > MAX_BYTES) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function handleFileChange(ev) {
  const file = ev.target?.files?.[0];
  if (!file) return;
  localError.value = '';
  localSuccess.value = '';
  if (!file.type.startsWith('image/')) {
    localError.value = t('profile.errNotImage');
    return;
  }
  try {
    const compressed = await compressImageToDataUrl(file, 256);
    if (compressed.length > MAX_BYTES) {
      localError.value = t('profile.errTooBig');
      return;
    }
    avatarPreview.value = compressed;
    compressedKb.value = Math.max(1, Math.round(compressed.length / 1024));
  } catch (err) {
    localError.value = err?.message || t('profile.errProcess');
  } finally {
    if (fileInput.value) fileInput.value.value = '';
  }
}

function clearAvatar() {
  avatarPreview.value = '';
  compressedKb.value = 0;
}

const hasChanges = computed(() =>
  avatarPreview.value !== (auth.user?.avatarUrl || '')
  || displayName.value.trim() !== (auth.user?.displayName || '')
  || email.value.trim().toLowerCase() !== (auth.user?.email || '')
  || preferredLanguage.value !== (auth.user?.preferredLanguage || 'vi'),
);

async function handleSave() {
  localError.value = '';
  localSuccess.value = '';
  if (!displayName.value.trim()) {
    localError.value = t('profile.errEmptyName');
    return;
  }
  saving.value = true;
  try {
    await auth.updateProfile({
      displayName: displayName.value.trim(),
      email: email.value.trim() || null,
      preferredLanguage: preferredLanguage.value,
      avatarUrl: avatarPreview.value || null,
    });
    setLocale(preferredLanguage.value, { sync: false });
    localSuccess.value = t('profile.saved');
    setTimeout(() => emit('close'), 550);
  } catch (err) {
    localError.value = apiError(err, t('profile.errSave'));
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal-box panel profile-modal">
      <header class="pm-head">
        <div>
          <span class="eyebrow">{{ t('profile.eyebrow') }}</span>
          <h3>{{ t('profile.title') }}</h3>
        </div>
        <button type="button" class="icon-button" @click="emit('close')"><X :size="18" /></button>
      </header>

      <div v-if="localError" class="alert alert-error">{{ localError }}</div>
      <div v-if="localSuccess" class="alert alert-success">{{ localSuccess }}</div>

      <div class="pm-body">
        <form id="profile-edit-form" class="pm-form" @submit.prevent="handleSave">
          <div class="pm-avatar-box">
            <UserAvatar :src="avatarPreview" :name="displayName || auth.user?.username" :size="72" />
            <div class="pm-avatar-actions">
              <input
                ref="fileInput"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                @change="handleFileChange"
              />
              <div class="pm-btn-row">
                <button type="button" class="button button-secondary sm" @click="fileInput?.click()">
                  <Upload :size="14" /> {{ t('profile.pickAvatar') }}
                </button>
                <button
                  type="button"
                  class="button button-secondary sm hero-avt-toggle"
                  :class="{ active: showHeroAvatars }"
                  @click="showHeroAvatars = !showHeroAvatars"
                >
                  <Sparkles :size="14" /> Ảnh Tướng ({{ unlockedHeroAvatarCount }}/{{ heroAvatarOptions.length }})
                </button>
                <button v-if="avatarPreview" type="button" class="button button-ghost sm" @click="clearAvatar">
                  <Trash2 :size="14" /> {{ t('profile.removeAvatar') }}
                </button>
              </div>
              <small class="muted">
                <Camera :size="12" style="vertical-align:-2px" />
                {{ t('profile.avatarHint') }}
                <b v-if="compressedKb > 0" class="gold-note"> {{ t('profile.compressed', { kb: compressedKb }) }}</b>
              </small>
            </div>
          </div>

          <!-- KHO ẢNH ĐẠI DIỆN VÕ TƯỚNG (SỞ HỮU TƯỚNG NÀO MỞ KHÓA ẢNH TƯỚNG ĐÓ) -->
          <div v-if="showHeroAvatars" class="pm-hero-avatar-drawer">
            <div class="pm-had-head">
              <b>Chọn Ảnh Võ Tướng Trong Game</b>
              <small class="muted">Sở hữu tướng nào sẽ mở khóa ảnh đại diện tướng đó</small>
            </div>
            <div class="pm-had-grid">
              <button
                v-for="item in heroAvatarOptions"
                :key="item.heroId"
                type="button"
                class="pm-had-item"
                :class="{
                  selected: avatarPreview === item.portrait,
                  locked: !item.unlocked,
                }"
                :disabled="!item.unlocked"
                :title="item.unlocked ? `${item.name} (${item.rarity}) — Bấm để chọn làm ảnh đại diện` : `${item.name} — Chiêu mộ / mở khóa tướng để dùng ảnh này`"
                @click="selectHeroAvatar(item)"
              >
                <span class="pm-had-thumb" :style="{ borderColor: avatarPreview === item.portrait ? '#fde047' : item.rarityColor }">
                  <img :src="item.portrait" :alt="item.name" loading="lazy" />
                  <span v-if="!item.unlocked" class="pm-had-lock"><Lock :size="12" /></span>
                  <span v-else-if="avatarPreview === item.portrait" class="pm-had-check"><Check :size="12" /></span>
                </span>
                <span class="pm-had-name">{{ item.name }}</span>
              </button>
            </div>
          </div>

          <div class="pm-fields-grid">
            <label class="field">
              <span>{{ t('profile.usernameFixed') }}</span>
              <input :value="`@${auth.user?.username || ''}`" type="text" disabled />
            </label>

            <label class="field">
              <span>{{ t('profile.langLabel') }}</span>
              <select v-model="preferredLanguage">
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
              </select>
            </label>
          </div>

          <label class="field">
            <span>{{ t('profile.displayNameLabel') }}</span>
            <input v-model="displayName" type="text" maxlength="80" required />
          </label>

          <label class="field">
            <span>{{ t('profile.emailLabel') }}</span>
            <input v-model="email" type="email" :placeholder="t('auth.emailPh')" />
          </label>
        </form>

        <div class="pm-right-col">
          <section class="pm-rank-card">
            <div class="pm-rank-head">
              <span class="pm-season-pill">{{ t('profile.stats.seasonLabel', { n: currentSeasonNumber }) }}</span>
              <small v-if="ladderPos" class="pm-ladder-pos">{{ t('profile.stats.serverRank', { pos: ladderPos }) }}</small>
            </div>
            <div class="pm-rank-main">
              <RankBadge
                :tier="rankInfo?.rankTier || 'SAT'"
                :stars="rankInfo?.rankStars || 0"
                :points="rankInfo?.rankPoints || 0"
                :size="64"
                :show-label="false"
                :show-stars="false"
                compact
              />
              <div class="pm-rank-meta">
                <small class="muted">{{ t('profile.stats.currentRank') }}</small>
                <div class="pm-rank-title-row">
                  <strong :style="{ color: currentTierMeta.color }">{{ currentTierMeta.name }}</strong>
                  <span class="pm-star-chip">{{ rankInfo?.rankStars || 0 }} ★</span>
                </div>
                <div class="pm-rank-bar">
                  <div class="pm-rank-bar-track">
                    <div class="pm-rank-bar-fill" :style="{ width: `${rankPointsPct}%` }" />
                  </div>
                  <small>{{ rankInfo?.rankPoints || 0 }} / {{ POINTS_PER_BONUS_STAR }}</small>
                </div>
                <small class="pm-peak-note">
                  {{ t('profile.stats.peakRank') }}:
                  <b :style="{ color: peakTierMeta.color }">{{ peakTierMeta.icon }} {{ peakTierMeta.name }}</b>
                </small>
              </div>
            </div>
          </section>

          <section class="pm-stats-box">
            <div class="pm-stats-head">
              <span><Trophy :size="14" /> {{ t('profile.stats.title') }}</span>
              <small v-if="loadingStats" class="muted">...</small>
            </div>
            <div v-if="stats" class="pm-stats-grid">
              <div class="pm-stat-card">
                <small>{{ t('profile.stats.overall') }}</small>
                <b>{{ stats.overallWinRate }}%</b>
                <span>{{ stats.totalWins }}W · {{ stats.totalLosses }}L ({{ stats.totalMatches }})</span>
              </div>
              <div class="pm-stat-card ranked">
                <small><Shield :size="11" /> {{ t('profile.stats.ranked') }}</small>
                <b>{{ stats.rankedMatches ? `${stats.rankedWinRate}%` : '—' }}</b>
                <span>{{ stats.rankedWins }}/{{ stats.rankedMatches }}</span>
              </div>
              <div class="pm-stat-card">
                <small>{{ t('profile.stats.normal') }}</small>
                <b>{{ stats.normalMatches ? `${stats.normalWinRate}%` : '—' }}</b>
                <span>{{ stats.normalWins }}/{{ stats.normalMatches }}</span>
              </div>
              <div class="pm-stat-card">
                <small>{{ t('profile.stats.campaign') }}</small>
                <b>{{ stats.campaignStagesCleared }}/24</b>
                <span>{{ stats.campaignWins }}/{{ stats.campaignMatches }}</span>
              </div>
              <div class="pm-stat-card mini">
                <small><Swords :size="11" /> {{ t('profile.stats.kills') }}</small>
                <b>{{ Number(stats.totalKills || 0).toLocaleString() }}</b>
              </div>
              <div class="pm-stat-card mini">
                <small>{{ t('profile.stats.cities') }}</small>
                <b>{{ Number(stats.totalCitiesCaptured || 0).toLocaleString() }}</b>
              </div>
              <div class="pm-stat-card mini">
                <small><Award :size="11" /> {{ t('profile.stats.highGrade') }}</small>
                <b>{{ stats.highGradeCount || 0 }}</b>
              </div>
              <div class="pm-stat-card mini">
                <small><Flame :size="11" /> {{ t('profile.stats.streak') }}</small>
                <b>{{ stats.currentStreak || 0 }} / {{ stats.bestStreak || 0 }}</b>
              </div>
            </div>
          </section>
        </div>
      </div>

      <!-- NGỌC TỶ & CHIẾN TÍCH THỐNG NHẤT THIÊN HẠ (TRƯNG BÀY TRÊN TRANG CÁ NHÂN!) -->
      <section class="pm-trophies-box">
        <div class="pm-trophies-head">
          <div class="pm-trophies-title">
            <Crown :size="16" class="pm-crown-ico" />
            <strong>Ngọc Tỷ &amp; Chiến Tích Thống Nhất Thiên Hạ</strong>
          </div>
          <div class="pm-trophies-counts">
            <span class="pm-crown-pill">👑 {{ imperialCrownsCount }} Lần Thống Nhất</span>
            <span class="pm-season-count">📜 {{ seasonTrophies.length }} Mùa Đã Ghi Danh</span>
          </div>
        </div>

        <div v-if="seasonTrophies.length" class="pm-trophy-grid">
          <article
            v-for="tr in seasonTrophies"
            :key="tr.id"
            class="pm-trophy-card"
            :class="`tier-${String(tr.titleTier || 'BRONZE').toLowerCase()}`"
          >
            <div class="ptc-seal">
              <span>{{ tr.placement === 1 ? '👑' : tr.placement === 2 ? '🥈' : tr.placement === 3 ? '🥉' : '⚔️' }}</span>
              <small>#{{ tr.placement }}</small>
            </div>
            <div class="ptc-body">
              <div class="ptc-top-row">
                <b class="ptc-badge">{{ tr.titleBadge }}</b>
                <span class="ptc-map-tag">MAP #{{ String(tr.worldNumber).padStart(2, '0') }} · Mùa {{ tr.seasonNumber }}</span>
              </div>
              <p class="ptc-sub">
                Khởi binh: <b>{{ localizeRegion(tr.homeRegion, tr.homeRegionName) }}</b> · Đỉnh cao: <b>{{ tr.regionsPeak }}/22 vùng</b> · {{ tr.wins }}W–{{ tr.losses }}L · 💀{{ Number(tr.troopsKilled || 0).toLocaleString('vi-VN') }}
              </p>
              <div v-if="tr.honors?.length" class="ptc-honors">
                <span v-for="(h, hi) in tr.honors" :key="hi">{{ h }}</span>
              </div>
            </div>
          </article>
        </div>

        <div v-else class="pm-trophy-empty">
          <span>🏛️</span>
          <div>
            <b>Chưa có Ấn Ký Mùa Giải nào được khắc lên trang cá nhân</b>
            <small>Vào <b>Đấu Tự Do → Ghép Chiến Khu 22 Vùng</b> và thống nhất thiên hạ để nhận <b>Ngọc Tỷ Hoàng Đế</b> trưng bày tại đây!</small>
          </div>
        </div>
      </section>

      <footer class="modal-foot pm-foot">
        <button type="button" class="button button-ghost" @click="emit('close')">{{ t('common.close') }}</button>
        <button type="submit" form="profile-edit-form" class="button button-primary" :disabled="saving || !hasChanges">
          <Check :size="15" /> {{ saving ? t('common.saving') : t('common.save') }}
        </button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.profile-modal {
  width: min(920px, 95vw);
  max-height: 92vh;
  overflow-y: auto;
  padding: 20px 22px;
  display: grid;
  gap: 14px;
}

.pm-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.18fr);
  gap: 16px;
  align-items: start;
}

.pm-fields-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.pm-right-col {
  display: grid;
  gap: 12px;
}

.pm-rank-card {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid rgba(250, 204, 21, 0.38);
  background: linear-gradient(135deg, rgba(216, 174, 98, 0.14), rgba(15, 12, 8, 0.65));
  display: grid;
  gap: 8px;
}

.pm-rank-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pm-season-pill {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 2px 9px;
  border-radius: 999px;
  color: #fef08a;
  background: rgba(234, 179, 8, 0.22);
  border: 1px solid rgba(250, 204, 21, 0.45);
}

.pm-ladder-pos {
  font-size: 11px;
  color: var(--gold-light);
  font-weight: 600;
}

.pm-rank-main {
  display: flex;
  align-items: center;
  gap: 14px;
}

.pm-rank-meta {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 3px;
}

.pm-rank-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pm-rank-title-row strong {
  font-size: 18px;
  line-height: 1.15;
}

.pm-star-chip {
  font-size: 12px;
  font-weight: 700;
  color: #fde047;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(250, 204, 21, 0.14);
  border: 1px solid rgba(250, 204, 21, 0.35);
}

.pm-rank-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}

.pm-rank-bar-track {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.pm-rank-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #f59e0b, #fde047);
}

.pm-rank-bar small {
  font-size: 10px;
  color: var(--muted);
  white-space: nowrap;
}

.pm-peak-note {
  font-size: 11px;
  color: var(--muted);
}

.pm-foot {
  padding-top: 10px;
  border-top: 1px solid var(--line);
}

.hero-avt-toggle.active {
  border-color: var(--gold);
  color: var(--gold-light);
  background: rgba(230, 184, 92, 0.16);
}

.pm-hero-avatar-drawer {
  padding: 11px 12px;
  border-radius: 12px;
  border: 1px solid rgba(230, 184, 92, 0.28);
  background: rgba(11, 15, 24, 0.88);
  display: grid;
  gap: 9px;
}

.pm-had-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

.pm-had-head b {
  font-size: 12.5px;
  color: var(--gold-light);
}

.pm-had-head small {
  font-size: 11px;
}

.pm-had-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(68px, 1fr));
  gap: 8px;
  max-height: 184px;
  overflow-y: auto;
  padding-right: 4px;
}

.pm-had-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 5px 4px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(20, 26, 39, 0.72);
  color: #e6dcc8;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease, background-color 0.14s ease;
}

.pm-had-item:not(:disabled):hover {
  transform: translateY(-1px);
  border-color: rgba(230, 184, 92, 0.6);
  background: rgba(34, 43, 62, 0.88);
}

.pm-had-item.selected {
  border-color: #fde047;
  background: rgba(212, 152, 42, 0.22);
}

.pm-had-item.locked {
  opacity: 0.48;
  cursor: not-allowed;
}

.pm-had-thumb {
  position: relative;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 2px solid rgba(230, 184, 92, 0.55);
  overflow: hidden;
  background: #141824;
  flex-shrink: 0;
}

.pm-had-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.pm-had-lock,
.pm-had-check {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}

.pm-had-lock {
  background: rgba(8, 12, 20, 0.62);
  color: #cbd5e1;
}

.pm-had-check {
  inset: auto 0 0 auto;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #eab308;
  color: #111;
}

.pm-had-name {
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pm-stats-box {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--line-strong);
  background: rgba(15, 12, 8, 0.55);
  display: grid;
  gap: 10px;
}

.pm-stats-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--gold-light);
}

.pm-stats-head span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.pm-stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.pm-stat-card {
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid rgba(216, 174, 98, 0.22);
  background: rgba(216, 174, 98, 0.05);
  display: grid;
  gap: 2px;
  text-align: center;
}

.pm-stat-card.ranked {
  border-color: rgba(250, 204, 21, 0.42);
  background: rgba(250, 204, 21, 0.08);
}

.pm-stat-card small {
  font-size: 10px;
  color: var(--muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
}

.pm-stat-card b {
  font-size: 16px;
  color: var(--gold-light);
}

.pm-stat-card span {
  font-size: 10px;
  color: var(--text-soft, #cbbda3);
}

@media (max-width: 780px) {
  .pm-body {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 520px) {
  .pm-stats-grid,
  .pm-fields-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.pm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}
.pm-head h3 {
  margin: 3px 0 0;
  color: var(--gold-light);
}

.pm-form {
  display: grid;
  gap: 12px;
}

.pm-avatar-box {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--line-strong);
  background: rgba(216, 174, 98, 0.06);
}

.pm-avatar-actions {
  display: grid;
  gap: 6px;
}

.pm-btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.button.sm {
  min-height: 34px;
  padding: 0 12px;
  font-size: 12px;
}

.gold-note {
  color: #fde047;
}

.pm-trophies-box {
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid rgba(235, 191, 96, 0.42);
  background: linear-gradient(160deg, rgba(40, 27, 14, 0.92), rgba(16, 12, 8, 0.96));
  display: grid;
  gap: 11px;
}

.pm-trophies-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.pm-trophies-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #ffe8a3;
  font-size: 14px;
}

.pm-crown-ico {
  color: #facc15;
}

.pm-trophies-counts {
  display: inline-flex;
  gap: 7px;
  flex-wrap: wrap;
}

.pm-crown-pill,
.pm-season-count {
  padding: 3px 9px;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 800;
}

.pm-crown-pill {
  background: linear-gradient(135deg, rgba(250, 204, 21, 0.24), rgba(217, 119, 6, 0.24));
  border: 1px solid rgba(250, 204, 21, 0.65);
  color: #fef08a;
}

.pm-season-count {
  background: rgba(148, 163, 184, 0.14);
  border: 1px solid rgba(212, 175, 98, 0.35);
  color: #e6d5b2;
}

.pm-trophy-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 10px;
  max-height: 240px;
  overflow-y: auto;
  padding-right: 2px;
}

.pm-trophy-card {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 11px 12px;
  border-radius: 12px;
  border: 1px solid rgba(196, 157, 82, 0.42);
  background: rgba(22, 17, 12, 0.92);
  overflow: hidden;
}

.pm-trophy-card.tier-imperial {
  border: 1.5px solid #facc15;
  background: linear-gradient(140deg, rgba(102, 24, 18, 0.88) 0%, rgba(56, 36, 10, 0.94) 55%, rgba(26, 18, 10, 0.96) 100%);
  box-shadow: 0 8px 24px rgba(245, 158, 11, 0.24), inset 0 0 18px rgba(250, 204, 21, 0.14);
}

.pm-trophy-card.tier-gold {
  border-color: #f59e0b;
  background: linear-gradient(145deg, rgba(72, 48, 14, 0.78), rgba(22, 16, 10, 0.94));
}

.pm-trophy-card.tier-silver {
  border-color: #94a3b8;
  background: linear-gradient(145deg, rgba(45, 55, 72, 0.75), rgba(18, 20, 24, 0.94));
}

.pm-trophy-card.tier-bronze {
  border-color: #b45309;
  background: linear-gradient(145deg, rgba(64, 34, 16, 0.75), rgba(20, 14, 10, 0.94));
}

.ptc-seal {
  width: 44px;
  height: 44px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  background: rgba(14, 10, 6, 0.65);
  border: 1px solid rgba(250, 204, 21, 0.42);
  line-height: 1;
}

.ptc-seal span {
  font-size: 20px;
}

.ptc-seal small {
  font-size: 10px;
  font-weight: 900;
  color: #fde68a;
}

.ptc-body {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 4px;
}

.ptc-top-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ptc-badge {
  font-size: 13px;
  color: #fff3c4;
}

.pm-trophy-card.tier-imperial .ptc-badge {
  color: #fde047;
  text-shadow: 0 0 10px rgba(250, 204, 21, 0.45);
}

.ptc-map-tag {
  font-size: 10px;
  font-weight: 800;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(0, 0, 0, 0.45);
  border: 1px solid rgba(245, 208, 122, 0.35);
  color: #f3d692;
}

.ptc-sub {
  margin: 0;
  font-size: 11px;
  color: #d9c8a7;
  line-height: 1.4;
}

.ptc-sub b {
  color: #ffebb0;
}

.ptc-honors {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
}

.ptc-honors span {
  padding: 2px 6px;
  border-radius: 6px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(250, 204, 21, 0.14);
  border: 1px solid rgba(250, 204, 21, 0.34);
  color: #fef08a;
}

.pm-trophy-empty {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px dashed rgba(212, 175, 98, 0.35);
  background: rgba(16, 12, 8, 0.65);
}

.pm-trophy-empty span {
  font-size: 24px;
}

.pm-trophy-empty b {
  display: block;
  font-size: 12.5px;
  color: #f3dfae;
}

.pm-trophy-empty small {
  display: block;
  font-size: 11.5px;
  color: #bda988;
  margin-top: 2px;
}
</style>
