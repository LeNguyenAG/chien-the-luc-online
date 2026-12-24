<script setup>
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ArrowLeft, Bell, Flag, LogOut, Play, Swords, Users } from '@lucide/vue';
import api from './api/axios.js';
import { clearActiveMatchState, loadActiveMatchState } from './utils/activeMatchStorage.js';
import { t } from './i18n/index.js';
import { useAuthStore } from './stores/auth.store.js';
import { useArmyStore } from './stores/army.store.js';
import { useCampaignStore } from './stores/campaign.store.js';
import { useMultiplayerStore } from './stores/multiplayer.store.js';
import AuthView from './views/AuthView.vue';
import LobbyView from './views/LobbyView.vue';
const ConquestView = defineAsyncComponent(() => import('./views/ConquestView.vue'));
import LoadingState from './components/LoadingState.vue';
import MobileLandscapeGuard from './components/MobileLandscapeGuard.vue';
import WorldChatDrawer from './components/WorldChatDrawer.vue';

const auth = useAuthStore();
const army = useArmyStore();
const campaign = useCampaignStore();
const mp = useMultiplayerStore();

const activeScreen = ref('LOBBY'); // 'LOBBY' | 'GAME'
const activeRoom = ref(null);
const activeCampaignStage = ref(null);
const activeNavalPreset = ref(null);
const resumeSession = ref(null);
const pendingResume = ref(null);
const surrenderingResume = ref(false);
const challengeSecLeft = ref(0);
let unsubWorldChallenge = null;
let unsubWorldInvite = null;
let challengeTickTimer = null;

function syncChallengeCountdown() {
  const ch = mp.incomingWorldChallenge;
  if (!ch?.expiresAt) {
    challengeSecLeft.value = 0;
    return;
  }
  const left = Math.max(0, Math.ceil((ch.expiresAt - Date.now()) / 1000));
  challengeSecLeft.value = left;
  if (left <= 0 && mp.incomingWorldChallenge?.challengeId === ch.challengeId) {
    mp.incomingWorldChallenge = null;
  }
}

watch(() => mp.incomingWorldChallenge, (ch) => {
  if (challengeTickTimer) { clearInterval(challengeTickTimer); challengeTickTimer = null; }
  if (ch?.expiresAt) {
    syncChallengeCountdown();
    challengeTickTimer = setInterval(syncChallengeCountdown, 300);
  } else {
    challengeSecLeft.value = 0;
  }
});

function formatResumeElapsed(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}${t('histExtra.minUnit')}${String(r).padStart(2, '0')}s`;
}

async function checkActiveMatch() {
  if (!auth.isAuthenticated || !auth.user?.id) {
    pendingResume.value = null;
    return;
  }
  const localSess = loadActiveMatchState(auth.user.id);
  let serverSess = null;
  let serverChecked = false;
  try {
    const { data } = await api.get('/matches/active');
    serverSess = data?.active || null;
    serverChecked = true;
  } catch {
    serverSess = null;
  }
  // Nếu server xác nhận trận online đã kết thúc/hủy -> xóa sạch cache local để không kẹt banner rejoin
  if (serverChecked && !serverSess && localSess && (localSess.fromServer || localSess.roomId || localSess.mode === 'multiplayer')) {
    clearActiveMatchState();
    pendingResume.value = null;
    return;
  }
  if (serverSess && localSess) {
    pendingResume.value = Number(serverSess.updatedAt || 0) >= Number(localSess.updatedAt || 0)
      ? { ...localSess, ...serverSess, snapshot: serverSess.snapshot || localSess.snapshot }
      : { ...serverSess, ...localSess, fromServer: Boolean(serverSess.fromServer) };
  } else {
    pendingResume.value = serverSess || localSess || null;
  }
}

function handleResumeMatch() {
  const sess = pendingResume.value;
  if (!sess) return;
  if (sess.room) {
    mp.currentRoom = sess.room;
    mp.connect();
    mp.subscribeRoom(sess.room.id);
  }
  if (sess.matched) mp.lastMatched = sess.matched;
  activeRoom.value = sess.room || null;
  activeCampaignStage.value = sess.campaignStage || null;
  resumeSession.value = sess;
  pendingResume.value = null;
  activeScreen.value = 'GAME';
}

async function handleSurrenderResume() {
  const sess = pendingResume.value;
  if (!sess || surrenderingResume.value) return;
  if (!window.confirm(t('reconnect.confirmSurrender', { title: sess.title || t('reconnect.defaultMatch') }))) return;
  surrenderingResume.value = true;
  try {
    if (sess.fromServer || sess.roomId) {
      await api.post('/matches/active/surrender').catch(() => {});
    } else {
      const snap = sess.snapshot || {};
      const myF = (snap.factions || []).find((f) => f.id === 'F1') || (snap.factions || [])[0] || {};
      await api.post('/matches', {
        mode: sess.mode === 'multiplayer' ? 'multiplayer' : 'campaign',
        stageId: sess.campaignStage?.id || null,
        matchKey: sess.matchId || null,
        result: 'lose',
        durationSec: Math.max(0, Math.floor(Number(snap.elapsed || sess.elapsed || 0))),
        troopsKilled: Number(myF.enemyTroopsDefeated || 0),
        siegeKilled: Number(myF.siegeKilled || 0),
        citiesCaptured: Number(myF.citiesCaptured || 0),
        troopsLost: Number(myF.troopsLost || 0),
        foodSent: Number(myF.foodSent || 0),
        teamSize: Number(sess.teamSize || 2),
        matchSummary: { outcome: 'SURRENDER', room_name: sess.title || null },
      }).catch(() => {});
    }
    clearActiveMatchState();
    pendingResume.value = null;
  } finally {
    surrenderingResume.value = false;
  }
}

function handleEnterSoloGame() {
  activeRoom.value = null;
  activeCampaignStage.value = null;
  activeNavalPreset.value = null;
  resumeSession.value = null;
  activeScreen.value = 'GAME';
}

function handleEnterRoomGame(room) {
  activeRoom.value = room || mp.currentRoom || null;
  activeCampaignStage.value = null;
  activeNavalPreset.value = null;
  resumeSession.value = null;
  activeScreen.value = 'GAME';
}

function handleStartCampaign(stage) {
  activeRoom.value = null;
  activeCampaignStage.value = stage || null;
  activeNavalPreset.value = null;
  resumeSession.value = null;
  activeScreen.value = 'GAME';
}

function handleStartNaval(preset) {
  activeRoom.value = null;
  activeCampaignStage.value = null;
  activeNavalPreset.value = preset || { factionCount: 2, botDifficulty: 'MEDIUM' };
  resumeSession.value = null;
  activeScreen.value = 'GAME';
}

async function handleJoinWorldFromChat(inv) {
  if (!inv?.kind) return;
  if (inv.kind === 'RECRUIT_RANK') {
    activeRoom.value = null;
    activeCampaignStage.value = null;
    activeNavalPreset.value = null;
    resumeSession.value = null;
    mp.pendingLobbyTab = 'RANKED';
    activeScreen.value = 'LOBBY';
    mp.joinMatchmaking(inv.rankMode || 'team', Number(inv.teamSize || 2));
    return;
  }
  if (inv.kind === 'RECRUIT_NEW_WORLD') {
    try {
      await mp.createWorld({ mode: 'PUBLIC_MATCH' });
    } catch {
      try { await mp.autoJoinWorld(); } catch { /* ignore */ }
    }
    activeRoom.value = null;
    activeCampaignStage.value = null;
    activeNavalPreset.value = null;
    resumeSession.value = null;
    activeScreen.value = 'GAME';
    return;
  }
  if (inv.kind === 'RECRUIT_PK') {
    activeRoom.value = null;
    activeCampaignStage.value = null;
    activeNavalPreset.value = null;
    resumeSession.value = null;
    mp.pendingLobbyTab = 'ROOMS';
    activeScreen.value = 'LOBBY';
    return;
  }
  if (!inv.worldId) return;
  try {
    await mp.loadWorld(inv.worldId);
  } catch { /* ignore */ }
  activeRoom.value = null;
  activeCampaignStage.value = null;
  activeNavalPreset.value = null;
  resumeSession.value = null;
  activeScreen.value = 'GAME';
}

function handleOpenLobby() {
  activeScreen.value = 'LOBBY';
  activeNavalPreset.value = null;
  resumeSession.value = null;
  checkActiveMatch();
  if (auth.isAuthenticated) army.fetchProfile().catch(() => {});
}

async function handleLogout() {
  if (mp.currentRoom?.id) {
    try { await mp.leaveRoom(); } catch { /* ignore */ }
  }
  mp.disconnect();
  clearActiveMatchState();
  army.resetOnLogout();
  campaign.clearCacheOnLogout();
  auth.logout();
  activeRoom.value = null;
  activeScreen.value = 'LOBBY';
}

watch(
  () => auth.isAuthenticated,
  (authed) => {
    if (authed) {
      mp.connect();
      army.fetchProfile().catch((err) => {
        console.warn('[CLOUD SYNC] Không thể tải tiến trình từ server:', err?.message);
      });
      checkActiveMatch();
    } else {
      mp.disconnect();
      army.resetOnLogout();
      campaign.clearCacheOnLogout();
      activeRoom.value = null;
      resumeSession.value = null;
      pendingResume.value = null;
      activeScreen.value = 'LOBBY';
    }
  },
  { immediate: true },
);

onMounted(() => {
  auth.init();
  unsubWorldChallenge = mp.onWorldChallenge((ev, payload) => {
    if (ev === 'pvp_start' && payload?.room) {
      activeRoom.value = payload.room;
      activeCampaignStage.value = null;
      resumeSession.value = null;
      activeScreen.value = 'GAME';
    }
  });
  unsubWorldInvite = mp.onWorldInviteAccepted((payload) => {
    if (payload?.worldDetail?.world && payload.acceptedBy?.userId === auth.user?.id) {
      activeRoom.value = null;
      activeCampaignStage.value = null;
      resumeSession.value = null;
      activeScreen.value = 'GAME';
    }
  });
});

onBeforeUnmount(() => {
  if (unsubWorldChallenge) unsubWorldChallenge();
  if (unsubWorldInvite) unsubWorldInvite();
  if (challengeTickTimer) clearInterval(challengeTickTimer);
});
</script>

<template>
  <MobileLandscapeGuard />
  <main v-if="auth.initializing" class="app-boot">
    <LoadingState />
  </main>

  <AuthView v-else-if="!auth.isAuthenticated" />

  <main v-else class="game-shell">
    <div v-if="activeScreen === 'LOBBY' && pendingResume" class="reconnect-banner">
      <div class="rb-info">
        <span class="rb-dot" />
        <div>
          <b>{{ t('reconnect.title') }}</b>
          <small>
            {{ pendingResume.title || t('reconnect.defaultMatch') }} ·
            {{ t('reconnect.elapsed', { time: formatResumeElapsed(pendingResume.elapsed || pendingResume.snapshot?.elapsed || 0) }) }}
          </small>
        </div>
      </div>
      <div class="rb-actions">
        <button type="button" class="button rb-resume-btn" :disabled="surrenderingResume" @click="handleResumeMatch">
          <Play :size="15" /> {{ t('reconnect.resume') }}
        </button>
        <button type="button" class="button button-danger" :disabled="surrenderingResume" @click="handleSurrenderResume">
          <Flag :size="14" /> {{ surrenderingResume ? t('reconnect.processing') : t('reconnect.surrender') }}
        </button>
      </div>
    </div>

    <LobbyView
      v-if="activeScreen === 'LOBBY'"
      @enter-game="handleEnterSoloGame"
      @enter-room-game="handleEnterRoomGame"
      @start-campaign="handleStartCampaign"
      @start-naval="handleStartNaval"
      @logout="handleLogout"
    />

    <template v-else>
      <div class="game-topbar">
        <div class="topbar-left-brand">
          <button type="button" class="topbar-logo-btn" :title="t('common.backToLobby')" @click="handleOpenLobby">
            <img src="/assets/Thaoluocdai.png" :alt="t('brand.name')" class="topbar-logo-img" />
            <span>{{ t('brand.name') }}</span>
          </button>
          <button class="button button-ghost" @click="handleOpenLobby">
            <ArrowLeft :size="15" /> {{ t('common.backToLobby') }}
          </button>
        </div>

        <div v-if="activeRoom" class="active-room-pill">
          <Users :size="14" />
          {{ t('app.room') }} <b>{{ activeRoom.name }}</b> (#{{ activeRoom.code }}) · {{ activeRoom.playerCount }}/{{ activeRoom.maxPlayers }}
        </div>
        <div v-else-if="activeCampaignStage" class="active-room-pill">
          {{ t('app.campaignChapter', { chapter: activeCampaignStage.chapter }) }} <b>{{ activeCampaignStage.name }}</b>
        </div>
        <div v-else-if="activeNavalPreset" class="active-room-pill">
          ⚓ Thủy Chiến Xích Bích · <b>{{ activeNavalPreset.factionCount || 2 }} Hạm Đội</b>
        </div>

        <div class="game-topbar-right">
          <span class="user-tag">{{ auth.user?.displayName }} (@{{ auth.user?.username }})</span>
          <button class="button button-ghost" @click="handleLogout">
            <LogOut :size="15" /> {{ t('common.logout') }}
          </button>
        </div>
      </div>

      <ConquestView
        :active-room="activeRoom"
        :campaign-stage="activeCampaignStage"
        :naval-preset="activeNavalPreset"
        :resume-session="resumeSession"
        @open-lobby="handleOpenLobby"
        @enter-room-game="handleEnterRoomGame"
      />
    </template>

    <!-- CHIẾN THƯ PvP 25 GIÂY (HIỆN TOÀN CỤC KHI CÓ LÃNH CHÚA ĐÁNH VÀO VÙNG ĐẤT CỦA BẠN) -->
    <div v-if="mp.incomingWorldChallenge" class="global-challenge-toast">
      <div class="gct-ico"><Swords :size="20" /></div>
      <div class="gct-body">
        <span class="gct-eyebrow">⚔️ CHIẾN THƯ XÂM LƯỢC · MAP #{{ String(mp.incomingWorldChallenge.worldNumber || 1).padStart(2, '0') }} ({{ challengeSecLeft }}s)</span>
        <b>{{ mp.incomingWorldChallenge.attackerRankIcon }} {{ mp.incomingWorldChallenge.attackerName }} đang tiến đánh lãnh thổ của bạn!</b>
        <small>Vùng bị công kích: <b>{{ mp.incomingWorldChallenge.targetRegionCode }}</b> · {{ mp.incomingWorldChallenge.worldName }}</small>
      </div>
      <div class="gct-actions">
        <button type="button" class="button gct-accept-btn" @click="mp.respondWorldChallenge(mp.incomingWorldChallenge.challengeId, true)">
          ⚔️ Ứng Chiến PvP ({{ challengeSecLeft }}s)
        </button>
        <button type="button" class="button button-ghost" @click="mp.respondWorldChallenge(mp.incomingWorldChallenge.challengeId, false)">
          🤖 Để AI Thủ Thành
        </button>
      </div>
    </div>

    <!-- TOAST LỜI MỜI CHƠI GAME TOÀN CỤC (NHẬN ĐƯỢC KỂ CẢ KHI Ở SẢNH CHÍNH HAY ĐẤU TỰ DO) -->
    <div v-if="mp.incomingInvites.length" class="global-invite-stack">
      <article v-for="inv in mp.incomingInvites" :key="inv.inviteId" class="global-invite-toast">
        <div class="git-ico"><Bell :size="18" /></div>
        <div class="git-body">
          <span class="git-eyebrow">{{ t('ranked.inviteEyebrow') }}</span>
          <b>{{ inv.fromUser?.rankIcon }} {{ inv.fromUser?.displayName }}</b>
          <small v-if="inv.roomName">{{ t('ranked.invitedTo', { name: inv.roomName, code: inv.roomCode }) }}</small>
        </div>
        <div class="git-actions">
          <button type="button" class="button button-primary" @click="mp.acceptInvite(inv.inviteId)">
            {{ t('ranked.accept') }}
          </button>
          <button type="button" class="button button-ghost" @click="mp.declineInvite(inv.inviteId)">
            {{ t('ranked.decline') }}
          </button>
        </div>
      </article>
    </div>
    <!-- KÊNH CHAT THẾ GIỚI NỔI SIÊU NHẸ (tự ẩn khi đang trong trận Canvas để tối ưu 60 FPS) -->
    <WorldChatDrawer v-if="!mp.inBattle" @join-world="handleJoinWorldFromChat" />
  </main>
</template>

<style scoped>
.app-boot {
  min-height: 100vh;
  min-height: 100dvh;
  display: grid;
  place-items: center;
  background: #0e0b08;
}

.game-shell {
  min-height: 100vh;
  min-height: 100dvh;
  padding: 14px;
  background: transparent;
  color: #f7eedb;
}

.game-topbar {
  max-width: 1500px;
  margin: 0 auto 14px;
  padding: 10px 16px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border: 1px solid rgba(226, 185, 108, 0.34);
  border-top: 2px solid rgba(242, 204, 124, 0.56);
  border-radius: 3px 14px 3px 14px;
  background: linear-gradient(160deg, rgba(40, 29, 19, 0.94), rgba(20, 15, 10, 0.96));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.42);
}

.topbar-left-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.topbar-logo-btn {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 4px 10px 4px 4px;
  border: 1px solid rgba(226, 185, 108, 0.32);
  border-radius: 3px 10px 3px 10px;
  background: rgba(216, 174, 98, 0.08);
  color: var(--gold-light);
  font: 700 16px var(--font-display);
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.topbar-logo-btn:hover {
  transform: translateY(-1px);
  border-color: rgba(245, 208, 126, 0.72);
  box-shadow: 0 0 16px rgba(226, 180, 88, 0.24);
}

.topbar-logo-img {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  object-fit: cover;
  border: 1px solid #e6be6a;
}

.active-room-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 99px;
  border: 1px solid var(--line-strong);
  background: rgba(216, 174, 98, 0.12);
  color: var(--gold-light);
  font-size: 12px;
}

.game-topbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.user-tag {
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
}

.reconnect-banner {
  max-width: 1400px;
  margin: 0 auto 12px;
  padding: 12px 18px;
  border-radius: 12px;
  border: 1px solid rgba(250, 204, 21, 0.55);
  background: linear-gradient(135deg, rgba(180, 83, 9, 0.28), rgba(127, 29, 29, 0.34), rgba(20, 16, 12, 0.94));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.rb-info {
  display: flex;
  align-items: center;
  gap: 10px;
}

.rb-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #facc15;
  box-shadow: 0 0 10px rgba(250, 204, 21, 0.9);
  flex-shrink: 0;
}

.rb-info b {
  display: block;
  font-size: 14px;
  color: #fef08a;
}

.rb-info small {
  font-size: 12px;
  color: #e7dbc6;
}

.rb-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.global-invite-stack {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 320;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: min(390px, 92vw);
}

.global-invite-toast {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1.5px solid rgba(250, 204, 21, 0.7);
  background: linear-gradient(145deg, rgba(44, 28, 14, 0.96), rgba(18, 12, 8, 0.98));
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.72);
  color: #f8eed8;
}

.git-ico {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: rgba(250, 204, 21, 0.16);
  color: #fde047;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.git-body {
  flex: 1;
  min-width: 0;
}

.git-eyebrow {
  display: block;
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #facc15;
}

.git-body b {
  display: block;
  font-size: 13px;
  color: #fff6dc;
}

.git-body small {
  display: block;
  font-size: 11px;
  color: #d6c4a4;
}

.git-actions {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.git-actions .button {
  padding: 5px 10px;
  font-size: 12px;
}

.rb-resume-btn {
  color: #1c1306;
  font-weight: 800;
  border-color: #fde047;
  background: linear-gradient(135deg, #fde047, #eab308);
}

.global-challenge-toast {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10020;
  width: min(560px, calc(100vw - 24px));
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 15px;
  border-radius: 14px;
  border: 2px solid #f59e0b;
  background: linear-gradient(155deg, rgba(64, 16, 14, 0.97), rgba(26, 12, 10, 0.98));
  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.72), 0 0 28px rgba(239, 68, 68, 0.42);
  animation: challengePulse 1.6s ease-in-out infinite;
}

@keyframes challengePulse {
  0%, 100% { box-shadow: 0 18px 46px rgba(0, 0, 0, 0.72), 0 0 18px rgba(239, 68, 68, 0.35); }
  50% { box-shadow: 0 18px 46px rgba(0, 0, 0, 0.72), 0 0 34px rgba(245, 158, 11, 0.65); }
}

.gct-ico {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: linear-gradient(135deg, #dc2626, #f59e0b);
  color: #fff7db;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.gct-body {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
}

.gct-eyebrow {
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.08em;
  color: #fde047;
}

.gct-body b {
  font-size: 13px;
  color: #fff5dc;
}

.gct-body small {
  font-size: 11px;
  color: #f3c8a4;
}

.gct-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
}

.gct-accept-btn {
  color: #1f1104;
  font-weight: 900;
  font-size: 12px;
  padding: 6px 11px;
  border-color: #fde047;
  background: linear-gradient(135deg, #fde047, #f59e0b);
}
</style>
