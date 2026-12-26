<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  CheckCircle2,
  ChevronDown,
  Circle,
  Crown,
  Flame,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  Map as MapIcon,
  Play,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Swords,
  Trash2,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  X,
} from '@lucide/vue';
import { useAuthStore } from '../stores/auth.store.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';
import api, { apiError } from '../api/axios.js';
import { t } from '../i18n/index.js';
import CampaignMap from '../components/CampaignMap.vue';
import LanguageSwitcher from '../components/LanguageSwitcher.vue';
import UserAvatar from '../components/UserAvatar.vue';
const ProfileModal = defineAsyncComponent(() => import('../components/ProfileModal.vue'));
const ArmyUpgradeView = defineAsyncComponent(() => import('./ArmyUpgradeView.vue'));
const FriendsView = defineAsyncComponent(() => import('./FriendsView.vue'));
const HistoryView = defineAsyncComponent(() => import('./HistoryView.vue'));
const RankedLobbyView = defineAsyncComponent(() => import('./RankedLobbyView.vue'));
const AdminDashboardView = defineAsyncComponent(() => import('./AdminDashboardView.vue'));

const REGION_OPTIONS = [
  { code: 'TU_LE', get label() { return t('data.map.prov.TU_LE.name'); } },
  { code: 'KINH_CHAU', get label() { return t('data.map.prov.KINH_CHAU.name'); } },
  { code: 'DUONG_CHAU', get label() { return t('data.map.prov.DUONG_CHAU.name'); } },
  { code: 'KY_CHAU', get label() { return t('data.map.prov.KY_CHAU.name'); } },
  { code: 'ICH_CHAU', get label() { return t('data.map.prov.ICH_CHAU.name'); } },
  { code: 'LUONG_CHAU', get label() { return t('data.map.prov.LUONG_CHAU.name'); } },
  { code: 'DU_CHAU', get label() { return t('data.map.prov.DU_CHAU.name'); } },
  { code: 'TU_CHAU', get label() { return t('data.map.prov.TU_CHAU.name'); } },
  { code: 'THANH_CHAU', get label() { return t('data.map.prov.THANH_CHAU.name'); } },
  { code: 'DUYEN_CHAU', get label() { return t('data.map.prov.DUYEN_CHAU.name'); } },
  { code: 'U_CHAU', get label() { return t('data.map.prov.U_CHAU.name'); } },
  { code: 'TINH_CHAU', get label() { return t('data.map.prov.TINH_CHAU.name'); } },
  { code: 'GIAO_CHAU', get label() { return t('data.map.prov.GIAO_CHAU.name'); } },
  { code: 'TAY_VUC', get label() { return t('data.map.outer.TAY_VUC.name'); } },
  { code: 'KHUONG', get label() { return t('data.map.outer.KHUONG.name'); } },
  { code: 'NAM_MAN', get label() { return t('data.map.outer.NAM_MAN.name'); } },
  { code: 'LAM_AP', get label() { return t('data.map.outer.LAM_AP.name'); } },
  { code: 'SON_VIET', get label() { return t('data.map.outer.SON_VIET.name'); } },
  { code: 'HUNG_NO', get label() { return t('data.map.outer.HUNG_NO.name'); } },
  { code: 'TIEN_TI', get label() { return t('data.map.outer.TIEN_TI.name'); } },
  { code: 'O_HOAN', get label() { return t('data.map.outer.O_HOAN.name'); } },
  { code: 'CAO_CAU_LY', get label() { return t('data.map.outer.CAO_CAU_LY.name'); } },
];

const emit = defineEmits(['enter-game', 'enter-room-game', 'start-campaign', 'start-naval', 'logout']);

const auth = useAuthStore();
const mp = useMultiplayerStore();

const lobbyTab = ref('CAMPAIGN'); // 'CAMPAIGN' | 'RANKED' | 'NAVAL' | 'ARMY' | 'HISTORY' | 'FRIENDS' | 'ROOMS' | 'ADMIN'
const lastPvpTab = ref('RANKED');
const lastSocialTab = ref('HISTORY');

function modeAccess(key) {
  const cfg = mp.systemConfig || {};
  const isAdmin = Boolean(auth.isAdmin);
  if (cfg.maintenanceMode?.enabled && !isAdmin) {
    return {
      allowed: false,
      lockedForPlayers: true,
      adminBypass: false,
      note: cfg.maintenanceMode.message || 'Hệ thống đang bảo trì.',
    };
  }
  const m = cfg.modes?.[key];
  if (!m || m.enabled) {
    return { allowed: true, lockedForPlayers: false, adminBypass: false, note: '' };
  }
  if (isAdmin && cfg.allowAdminBypass) {
    return {
      allowed: true,
      lockedForPlayers: true,
      adminBypass: true,
      note: m.note || 'Đang khóa với người chơi',
    };
  }
  return {
    allowed: false,
    lockedForPlayers: true,
    adminBypass: false,
    note: m.note || 'Tạm khóa bởi Quản Trị Viên',
  };
}

const activeAnnouncement = computed(() => {
  const ann = mp.systemConfig?.announcement;
  if (!ann?.enabled || !String(ann.text || '').trim()) return null;
  return ann;
});

const isMaintenanceActive = computed(() => Boolean(mp.systemConfig?.maintenanceMode?.enabled));

const activeLobbyGroup = computed(() => {
  if (lobbyTab.value === 'ADMIN') return 'ADMIN';
  if (lobbyTab.value === 'RANKED' || lobbyTab.value === 'ROOMS') return 'PVP';
  if (lobbyTab.value === 'ARMY') return 'ARMY';
  if (lobbyTab.value === 'HISTORY' || lobbyTab.value === 'FRIENDS') return 'SOCIAL';
  return 'BATTLE';
});

function selectLobbyTab(tab) {
  if (tab === 'ADMIN' && !auth.isAdmin) return;
  if (['CAMPAIGN', 'NAVAL', 'RANKED', 'ROOMS', 'ARMY'].includes(tab)) {
    const acc = modeAccess(tab);
    if (!acc.allowed) {
      error.value = acc.note || 'Chế độ này đang tạm khóa.';
      return;
    }
  }
  error.value = '';
  lobbyTab.value = tab;
  if (tab === 'RANKED' || tab === 'ROOMS') lastPvpTab.value = tab;
  if (tab === 'HISTORY' || tab === 'FRIENDS') lastSocialTab.value = tab;
}

function handleEnterSolo() {
  const acc = modeAccess('SOLO');
  if (!acc.allowed) {
    error.value = acc.note || 'Chế độ Chiến Dịch Tự Do đang tạm khóa.';
    return;
  }
  error.value = '';
  emit('enter-game');
}

function selectLobbyGroup(group) {
  error.value = '';
  if (group === 'ADMIN') {
    if (auth.isAdmin) lobbyTab.value = 'ADMIN';
    return;
  }
  if (group === 'BATTLE') {
    if (modeAccess('CAMPAIGN').allowed) lobbyTab.value = 'CAMPAIGN';
    else if (modeAccess('NAVAL').allowed) lobbyTab.value = 'NAVAL';
    else lobbyTab.value = 'CAMPAIGN';
  } else if (group === 'PVP') {
    const pref = lastPvpTab.value || 'RANKED';
    if (modeAccess(pref).allowed) lobbyTab.value = pref;
    else if (modeAccess(pref === 'RANKED' ? 'ROOMS' : 'RANKED').allowed) lobbyTab.value = pref === 'RANKED' ? 'ROOMS' : 'RANKED';
    else lobbyTab.value = pref;
  } else if (group === 'ARMY') {
    selectLobbyTab('ARMY');
  } else if (group === 'SOCIAL') {
    if (pendingFriendCount.value > 0 && activeLobbyGroup.value !== 'SOCIAL') {
      selectLobbyTab('FRIENDS');
    } else {
      lobbyTab.value = lastSocialTab.value || 'HISTORY';
    }
  }
}

watch(
  () => mp.pendingLobbyTab,
  (nextTab) => {
    if (nextTab) {
      selectLobbyTab(nextTab);
      mp.pendingLobbyTab = '';
    }
  },
  { immediate: true },
);
const navalFactionCount = ref(2);
const navalBotDifficulty = ref('MEDIUM');
const navalHomeCode = ref('DUONG_CHAU');
const NAVAL_FLEET_CHOICES = [
  { code: 'DUONG_CHAU', name: 'Thủy Quân Giang Đông (Ngô)', sub: 'Lợi thế hỏa công & thuyền chiến tốc độ' },
  { code: 'KINH_CHAU', name: 'Hạm Đội Kinh Châu (Thục)', sub: 'Đảo lớn phòng thủ chắc & tầm tiếp vận rộng' },
  { code: 'THANH_CHAU', name: 'Bắc Hải Thủy Sư (Ngụy)', sub: 'Lâu Thuyền giáp dày, hỏa lực áp đảo' },
  { code: 'GIAO_CHAU', name: 'Nam Hải Đảo Quân', sub: 'Cơ động đánh úp, lợi dụng thủy triều cạn' },
];
const NAVAL_DIFF_CHOICES = [
  { id: 'LOW', label: '🟢 Low', sub: 'Tập chơi' },
  { id: 'MEDIUM', label: '🔵 Medium', sub: 'Tiêu chuẩn' },
  { id: 'HIGH', label: '🟠 High', sub: 'Cao thủ' },
  { id: 'EXTRA_HIGH', label: '🔴 Extra High', sub: 'Địa ngục' },
];
function launchNavalBattle() {
  const acc = modeAccess('NAVAL');
  if (!acc.allowed) {
    error.value = acc.note || 'Chế độ Thủy Chiến đang tạm khóa.';
    return;
  }
  error.value = '';
  emit('start-naval', {
    homeCode: navalHomeCode.value,
    factionCount: navalFactionCount.value,
    botDifficulty: navalBotDifficulty.value,
  });
}
const showProfileModal = ref(false);
const pendingFriendCount = ref(0);

const loadingRooms = ref(false);
const error = ref('');
const notice = ref('');

// Modal tạo phòng
const showCreateModal = ref(false);
const newRoomName = ref('');
const newRoomPrivate = ref(false);
const newRoomPassword = ref('');
const newRoomMaxPlayers = ref(4);
const creating = ref(false);

// Modal nhập mật khẩu phòng
const joinTargetRoom = ref(null);
const joinPassword = ref('');
const joining = ref(false);

// Chat phòng chờ
const chatInput = ref('');

const isHost = computed(() => mp.currentRoom?.hostUserId === auth.user?.id);
const myPlayer = computed(() => mp.currentRoom?.players?.find((p) => p.userId === auth.user?.id) || null);
const allReady = computed(() => {
  const players = mp.currentRoom?.players || [];
  if (!players.length) return false;
  return players.every((p) => p.isReady || p.userId === mp.currentRoom?.hostUserId);
});

let unsubStart = null;
let unsubFriend = null;

async function refreshPendingFriends() {
  try {
    const { data } = await api.get('/friends');
    pendingFriendCount.value = (data.incomingRequests || []).length;
  } catch { /* ignore */ }
}

async function refreshRooms() {
  loadingRooms.value = true;
  error.value = '';
  try {
    await mp.fetchRooms();
  } catch (err) {
    error.value = apiError(err, t('lobby.errLoadRooms'));
  } finally {
    loadingRooms.value = false;
  }
}

function openCreateModal() {
  error.value = '';
  newRoomName.value = t('app.defaultRoomName', { name: auth.user?.displayName || t('app.defaultGovernor') });
  newRoomPrivate.value = false;
  newRoomPassword.value = '';
  newRoomMaxPlayers.value = 4;
  showCreateModal.value = true;
}

async function handleCreateRoom() {
  error.value = '';
  creating.value = true;
  try {
    await mp.createRoom({
      name: newRoomName.value.trim(),
      isPrivate: newRoomPrivate.value,
      password: newRoomPrivate.value ? newRoomPassword.value : '',
      maxPlayers: Number(newRoomMaxPlayers.value) || 4,
    });
    showCreateModal.value = false;
    notice.value = t('lobby.msgCreated');
  } catch (err) {
    error.value = apiError(err, t('lobby.errCreateRoom'));
  } finally {
    creating.value = false;
  }
}

async function handleJoinClick(room) {
  error.value = '';
  notice.value = '';
  const alreadyIn = room.players?.some((p) => p.userId === auth.user?.id);
  if (room.isPrivate && !alreadyIn) {
    joinTargetRoom.value = room;
    joinPassword.value = '';
    return;
  }
  await executeJoin(room.id, '');
}

async function executeJoin(roomId, password) {
  joining.value = true;
  error.value = '';
  try {
    await mp.joinRoom(roomId, password);
    joinTargetRoom.value = null;
    joinPassword.value = '';
  } catch (err) {
    error.value = apiError(err, t('lobby.errJoinRoom'));
  } finally {
    joining.value = false;
  }
}

async function handleLeaveRoom() {
  error.value = '';
  try {
    await mp.leaveRoom();
    notice.value = t('lobby.msgLeft');
  } catch (err) {
    error.value = apiError(err, t('lobby.errLeaveRoom'));
  }
}

async function handleDeleteRoom() {
  if (!window.confirm(t('lobby.confirmDisband'))) return;
  error.value = '';
  try {
    await mp.deleteRoom();
    notice.value = t('lobby.msgDeleted');
  } catch (err) {
    error.value = apiError(err, t('lobby.errDeleteRoom'));
  }
}

function handleSendChat() {
  const txt = chatInput.value.trim();
  if (!txt) return;
  mp.sendRoomChat(txt);
  chatInput.value = '';
}

function goHome() {
  lobbyTab.value = 'CAMPAIGN';
  showProfileModal.value = false;
  showCreateModal.value = false;
  joinTargetRoom.value = null;
}

const isRankedLockedRoom = computed(() => Boolean(
  mp.currentRoom && (String(mp.currentRoom.code || '').startsWith('RK') || mp.currentRoom.status === 'FINISHED'),
));

function handleStartRoom() {
  if (isRankedLockedRoom.value) {
    error.value = 'Phòng Đấu Rank chỉ ghép ngẫu nhiên 1 trận duy nhất, không thể bắt đầu lại để chống gian lận Rank.';
    return;
  }
  mp.startRoom();
}

function statusLabel(status) {
  if (status === 'WAITING') return t('lobby.statusWaiting');
  if (status === 'PLAYING') return t('lobby.statusPlaying');
  return t('lobby.statusFinished');
}

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

let lastConfigSyncAt = 0;
function syncConfigOnFocus() {
  if (document.visibilityState && document.visibilityState !== 'visible') return;
  const now = Date.now();
  if (now - lastConfigSyncAt < 8000) return;
  lastConfigSyncAt = now;
  mp.fetchSystemConfig();
}

onMounted(() => {
  mp.connect();
  mp.fetchSystemConfig();
  lastConfigSyncAt = Date.now();
  window.addEventListener('focus', syncConfigOnFocus);
  document.addEventListener('visibilitychange', syncConfigOnFocus);
  refreshRooms();
  refreshPendingFriends();
  unsubStart = mp.onRoomStarted((room) => {
    emit('enter-room-game', room || mp.currentRoom);
  });
  unsubFriend = mp.onFriendEvent((type) => {
    if (type === 'updated') refreshPendingFriends();
  });
});

onBeforeUnmount(() => {
  window.removeEventListener('focus', syncConfigOnFocus);
  document.removeEventListener('visibilitychange', syncConfigOnFocus);
  if (unsubStart) unsubStart();
  if (unsubFriend) unsubFriend();
});
</script>

<template>
  <div class="lobby-wrap">
    <header class="lobby-topbar panel">
      <button type="button" class="lobby-brand" :title="t('common.backToLobby')" @click="goHome">
        <img src="/assets/Thaoluocdai.png" :alt="t('brand.name')" class="brand-logo-img" />
        <div>
          <strong>{{ t('brand.name') }}</strong>
          <small>{{ t('brand.lobbySub') }}</small>
        </div>
      </button>

      <div class="lobby-user-bar">
        <LanguageSwitcher compact />
        <span class="conn-pill" :class="{ online: mp.connected }">
          <Wifi v-if="mp.connected" :size="14" />
          <WifiOff v-else :size="14" />
          {{ mp.connected ? t('lobby.realtimeOn') : t('lobby.realtimeOff') }}
        </span>

        <button type="button" class="user-chip clickable" :title="t('lobby.profileTooltip')" @click="showProfileModal = true">
          <UserAvatar :src="auth.user?.avatarUrl" :name="auth.user?.displayName || auth.user?.username" :size="36" />
          <div>
            <b>
              {{ auth.user?.displayName }}
              <Crown v-if="auth.isHighAuthority" :size="13" class="gold-icon" />
            </b>
            <small>@{{ auth.user?.username }} · {{ t('common.profile') }}</small>
          </div>
        </button>

        <button class="button button-ghost" :title="t('common.logout')" @click="emit('logout')">
          <LogOut :size="16" /> {{ t('common.logout') }}
        </button>
      </div>
    </header>

    <div v-if="isMaintenanceActive" class="sys-banner warn">
      <span>🛠️ <b>Chế độ Bảo Trì đang bật:</b> {{ mp.systemConfig?.maintenanceMode?.message }}</span>
      <small v-if="auth.isAdmin" class="sys-admin-chip">👑 Bạn là ADMIN (có thể thao tác bình thường)</small>
    </div>
    <div v-if="activeAnnouncement" class="sys-banner" :class="activeAnnouncement.tone || 'info'">
      <span>📢 <b>Thông báo hệ thống:</b> {{ activeAnnouncement.text }}</span>
    </div>

    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="notice" class="alert alert-success">{{ notice }}</div>

    <!-- CHẾ ĐỘ ĐANG TRONG PHÒNG CHỜ (ẩn khi đang ở tab Đấu Rank vì Đấu Rank có sẵn khung phòng riêng) -->
    <section v-if="mp.currentRoom && lobbyTab !== 'RANKED'" class="room-stage">
      <div class="panel room-main">
        <header class="room-header">
          <div>
            <div class="room-badges">
              <span class="badge-code">{{ t('lobby.roomCode', { code: mp.currentRoom.code }) }}</span>
              <span class="badge-type" :class="{ private: mp.currentRoom.isPrivate }">
                <Lock v-if="mp.currentRoom.isPrivate" :size="12" />
                <Globe v-else :size="12" />
                {{ mp.currentRoom.isPrivate ? t('lobby.privateRoom') : t('lobby.publicRoom') }}
              </span>
              <span class="badge-status">{{ statusLabel(mp.currentRoom.status) }}</span>
            </div>
            <h2>{{ mp.currentRoom.name }}</h2>
            <p class="muted">
              {{ t('lobby.hostLabel') }} <b>{{ mp.currentRoom.hostDisplayName }}</b> ·
              {{ t('lobby.playersLabel') }} <b>{{ mp.currentRoom.playerCount }}/{{ mp.currentRoom.maxPlayers }}</b>
            </p>
          </div>

          <div class="room-actions">
            <span v-if="isRankedLockedRoom" class="ranked-closed-note">
              🏆 Phòng Đấu Rank đã kết thúc — Vui lòng rời phòng để ghép trận ngẫu nhiên mới (không tái đấu phòng cũ)
            </span>
            <button
              v-else-if="isHost"
              class="button button-primary"
              :disabled="!allReady && mp.currentRoom.playerCount > 1"
              @click="handleStartRoom"
            >
              <Play :size="16" /> {{ t('lobby.startBattle') }}
            </button>
            <button
              v-else
              class="button"
              :class="myPlayer?.isReady ? 'button-secondary' : 'button-primary'"
              @click="mp.toggleReady(!myPlayer?.isReady)"
            >
              <CheckCircle2 v-if="myPlayer?.isReady" :size="16" />
              <Circle v-else :size="16" />
              {{ myPlayer?.isReady ? t('lobby.unready') : t('lobby.ready') }}
            </button>

            <button v-if="isHost && !String(mp.currentRoom.code || '').startsWith('RK')" class="button button-danger" @click="handleDeleteRoom">
              <Trash2 :size="15" /> {{ t('lobby.disband') }}
            </button>
            <button class="button button-ghost" @click="handleLeaveRoom">
              {{ t('lobby.leaveRoom') }}
            </button>
          </div>
        </header>

        <div class="players-grid">
          <article
            v-for="p in mp.currentRoom.players"
            :key="p.userId"
            class="player-card"
            :class="{ me: p.userId === auth.user?.id, ready: p.isReady }"
          >
            <div class="player-head">
              <span class="slot-num">#{{ p.slotIndex + 1 }}</span>
              <UserAvatar :src="p.avatarUrl" :name="p.displayName || p.username" :size="34" />
              <div class="player-info">
                <b>
                  {{ p.displayName }}
                  <Crown v-if="p.userId === mp.currentRoom.hostUserId" :size="14" class="gold-icon" />
                </b>
                <small>@{{ p.username }}</small>
              </div>
              <span class="ready-pill" :class="{ ok: p.isReady }">
                {{ p.userId === mp.currentRoom.hostUserId ? t('lobby.hostBadge') : p.isReady ? t('lobby.ready') : t('lobby.waitingBadge') }}
              </span>
            </div>

            <div class="player-region">
              <span>{{ t('lobby.regionLabel') }}</span>
              <select
                v-if="p.userId === auth.user?.id"
                :value="p.regionCode || 'TU_LE'"
                @change="mp.selectRegion($event.target.value)"
              >
                <option v-for="r in REGION_OPTIONS" :key="r.code" :value="r.code">{{ r.label }}</option>
              </select>
              <b v-else>{{ REGION_OPTIONS.find((r) => r.code === p.regionCode)?.label || p.regionCode || t('data.map.prov.TU_LE.name') }}</b>
            </div>
          </article>

          <article
            v-for="idx in Math.max(0, mp.currentRoom.maxPlayers - mp.currentRoom.playerCount)"
            :key="`empty-${idx}`"
            class="player-card empty"
          >
            <Users :size="20" />
            <span>{{ t('lobby.waitingPlayer') }}</span>
          </article>
        </div>
      </div>

      <aside class="panel room-chat">
        <header>
          <h3>{{ t('lobby.chatTitle') }}</h3>
          <small>Realtime</small>
        </header>
        <div class="chat-list">
          <div v-if="!mp.roomMessages.length" class="chat-empty">
            {{ t('lobby.chatEmpty') }}
          </div>
          <div v-for="m in mp.roomMessages" :key="m.id" class="chat-msg" :class="{ mine: m.userId === auth.user?.id }">
            <div class="chat-meta">
              <b>{{ m.displayName }}</b>
              <small>{{ formatTime(m.createdAt) }}</small>
            </div>
            <p>{{ m.text }}</p>
          </div>
        </div>
        <form class="chat-form" @submit.prevent="handleSendChat">
          <input v-model="chatInput" type="text" maxlength="300" :placeholder="t('lobby.chatPh')" />
          <button type="submit" class="button button-primary" :disabled="!chatInput.trim()">
            <Send :size="15" />
          </button>
        </form>
      </aside>
    </section>

    <!-- THANH ĐIỀU HƯỚNG TỐI GIẢN: 4 NHÓM CHÍNH + THANH CON THEO NHÓM -->
    <template v-else>
      <div class="lobby-nav-shell">
        <nav class="lobby-tabs panel" aria-label="Điều hướng sảnh chính">
          <button
            type="button"
            class="nav-group-btn g-battle"
            :class="{ active: activeLobbyGroup === 'BATTLE' }"
            @click="selectLobbyGroup('BATTLE')"
          >
            <Swords :size="16" />
            <span>Chiến Trường</span>
            <ChevronDown :size="14" class="nav-caret" :class="{ open: activeLobbyGroup === 'BATTLE' }" />
          </button>

          <button
            type="button"
            class="nav-group-btn g-pvp"
            :class="{ active: activeLobbyGroup === 'PVP' }"
            @click="selectLobbyGroup('PVP')"
          >
            <Flame :size="16" />
            <span>Đấu Trường</span>
            <span v-if="mp.rooms.length > 0" class="tab-badge soft">{{ mp.rooms.length }}</span>
            <ChevronDown :size="14" class="nav-caret" :class="{ open: activeLobbyGroup === 'PVP' }" />
          </button>

          <button
            type="button"
            class="nav-group-btn g-army"
            :class="{ active: activeLobbyGroup === 'ARMY', 'is-locked': !modeAccess('ARMY').allowed }"
            :disabled="!modeAccess('ARMY').allowed"
            :title="modeAccess('ARMY').lockedForPlayers ? modeAccess('ARMY').note : ''"
            @click="selectLobbyGroup('ARMY')"
          >
            <Shield :size="16" />
            <span>{{ t('lobby.tabArmy') }}</span>
            <span v-if="modeAccess('ARMY').lockedForPlayers" class="tab-soon-tag">
              {{ modeAccess('ARMY').adminBypass ? '👑 Test' : '🔒 Khóa' }}
            </span>
          </button>

          <button
            type="button"
            class="nav-group-btn g-social"
            :class="{ active: activeLobbyGroup === 'SOCIAL' }"
            @click="selectLobbyGroup('SOCIAL')"
          >
            <Trophy :size="16" />
            <span>Cộng Đồng</span>
            <span v-if="pendingFriendCount > 0" class="tab-badge">{{ pendingFriendCount }}</span>
            <ChevronDown :size="14" class="nav-caret" :class="{ open: activeLobbyGroup === 'SOCIAL' }" />
          </button>

          <button
            v-if="auth.isAdmin"
            type="button"
            class="nav-group-btn g-admin"
            :class="{ active: activeLobbyGroup === 'ADMIN' }"
            @click="selectLobbyGroup('ADMIN')"
          >
            <Crown :size="16" />
            <span>Quản Trị</span>
          </button>
        </nav>

        <!-- Thanh lựa chọn con chỉ hiện khi chọn nhóm có nhiều chế độ -->
        <div v-if="activeLobbyGroup === 'BATTLE'" class="lobby-subtabs" role="tablist" aria-label="Chế độ chiến trường">
          <button
            type="button"
            class="subtab-btn"
            :class="{ active: lobbyTab === 'CAMPAIGN', 'is-locked': !modeAccess('CAMPAIGN').allowed }"
            :disabled="!modeAccess('CAMPAIGN').allowed"
            :title="modeAccess('CAMPAIGN').lockedForPlayers ? modeAccess('CAMPAIGN').note : ''"
            @click="selectLobbyTab('CAMPAIGN')"
          >
            <MapIcon :size="14" /> {{ t('lobby.tabCampaign') }}
            <span v-if="modeAccess('CAMPAIGN').lockedForPlayers" class="tab-soon-tag">
              {{ modeAccess('CAMPAIGN').adminBypass ? '👑 Test' : '🔒 Khóa' }}
            </span>
          </button>
          <button
            type="button"
            class="subtab-btn subtab-action"
            :class="{ 'is-locked': !modeAccess('SOLO').allowed }"
            :disabled="!modeAccess('SOLO').allowed"
            :title="modeAccess('SOLO').lockedForPlayers ? modeAccess('SOLO').note : ''"
            @click="handleEnterSolo"
          >
            <Swords :size="14" /> {{ t('lobby.ctaSolo') }}
            <span v-if="modeAccess('SOLO').lockedForPlayers" class="tab-soon-tag">
              {{ modeAccess('SOLO').adminBypass ? '👑 Test' : '🔒 Khóa' }}
            </span>
          </button>
          <button
            type="button"
            class="subtab-btn tab-naval"
            :class="{ active: lobbyTab === 'NAVAL', 'is-locked': !modeAccess('NAVAL').allowed }"
            :disabled="!modeAccess('NAVAL').allowed"
            :title="modeAccess('NAVAL').lockedForPlayers ? modeAccess('NAVAL').note : 'Chế độ Thủy Chiến Xích Bích & Hải Đảo'"
            @click="selectLobbyTab('NAVAL')"
          >
            ⚓ Thủy Chiến
            <span v-if="modeAccess('NAVAL').lockedForPlayers" class="tab-soon-tag">
              {{ modeAccess('NAVAL').adminBypass ? '👑 Test (Đang khóa)' : `🔒 ${modeAccess('NAVAL').note || 'Sẽ sớm mở'}` }}
            </span>
            <span v-else class="tab-new-tag">MỞ</span>
          </button>
        </div>

        <div v-else-if="activeLobbyGroup === 'PVP'" class="lobby-subtabs" role="tablist" aria-label="Chế độ đấu trường">
          <button
            type="button"
            class="subtab-btn"
            :class="{ active: lobbyTab === 'RANKED', 'is-locked': !modeAccess('RANKED').allowed }"
            :disabled="!modeAccess('RANKED').allowed"
            :title="modeAccess('RANKED').lockedForPlayers ? modeAccess('RANKED').note : ''"
            @click="selectLobbyTab('RANKED')"
          >
            <Flame :size="14" /> {{ t('lobby.tabRanked') }}
            <span v-if="modeAccess('RANKED').lockedForPlayers" class="tab-soon-tag">
              {{ modeAccess('RANKED').adminBypass ? '👑 Test' : '🔒 Khóa' }}
            </span>
          </button>
          <button
            type="button"
            class="subtab-btn"
            :class="{ active: lobbyTab === 'ROOMS', 'is-locked': !modeAccess('ROOMS').allowed }"
            :disabled="!modeAccess('ROOMS').allowed"
            :title="modeAccess('ROOMS').lockedForPlayers ? modeAccess('ROOMS').note : ''"
            @click="selectLobbyTab('ROOMS')"
          >
            <Users :size="14" /> {{ t('lobby.tabRooms', { count: mp.rooms.length }) }}
            <span v-if="modeAccess('ROOMS').lockedForPlayers" class="tab-soon-tag">
              {{ modeAccess('ROOMS').adminBypass ? '👑 Test' : '🔒 Khóa' }}
            </span>
          </button>
        </div>

        <div v-else-if="activeLobbyGroup === 'SOCIAL'" class="lobby-subtabs" role="tablist" aria-label="Cộng đồng và xếp hạng">
          <button
            type="button"
            class="subtab-btn"
            :class="{ active: lobbyTab === 'HISTORY' }"
            @click="selectLobbyTab('HISTORY')"
          >
            <Trophy :size="14" /> {{ t('lobby.tabHistory') }}
          </button>
          <button
            type="button"
            class="subtab-btn"
            :class="{ active: lobbyTab === 'FRIENDS' }"
            @click="selectLobbyTab('FRIENDS')"
          >
            <Users :size="14" /> {{ t('lobby.tabFriends') }}
            <span v-if="pendingFriendCount > 0" class="tab-badge">{{ pendingFriendCount }}</span>
          </button>
        </div>
      </div>

      <AdminDashboardView
        v-if="lobbyTab === 'ADMIN' && auth.isAdmin"
        @back="lobbyTab = 'CAMPAIGN'"
      />

      <section
        v-else-if="['CAMPAIGN', 'NAVAL', 'RANKED', 'ROOMS', 'ARMY'].includes(lobbyTab) && !modeAccess(lobbyTab).allowed"
        class="panel mode-locked-panel"
      >
        <Lock :size="36" class="mlp-icon" />
        <h2>Chế độ này đang tạm khóa</h2>
        <p>{{ modeAccess(lobbyTab).note || 'Quản Trị Viên đã tạm đóng chế độ này. Vui lòng quay lại sau.' }}</p>
      </section>

      <CampaignMap
        v-else-if="lobbyTab === 'CAMPAIGN'"
        @deploy="(stage) => emit('start-campaign', stage)"
      />

      <RankedLobbyView
        v-else-if="lobbyTab === 'RANKED'"
        @back="lobbyTab = 'CAMPAIGN'"
        @match-found="(m) => emit('enter-room-game', m?.room || mp.currentRoom)"
      />

      <!-- CHẾ ĐỘ GAME RIÊNG: THỦY CHIẾN XÍCH BÍCH & HẢI ĐẢO -->
      <section v-else-if="lobbyTab === 'NAVAL'" class="panel naval-hub-panel">
        <div class="nh-hero">
          <div>
            <span class="nh-eyebrow">⚓ CHẾ ĐỘ GAME MỚI · XÍCH BÍCH &amp; QUẦN ĐẢO TAM QUỐC</span>
            <h2>Đại Chiến Thủy Sư — Gió Đông · Thủy Triều · Hỏa Thuyền</h2>
            <p>Chiến trường hải đảo độc lập với bán đảo nhiều thành trì nối đường bộ và đại dương mở để hạm đội tự do hành quân. Làm chủ 3 lớp chiến thuyền (<b>Mông Xung</b>, <b>Lâu Thuyền</b>, <b>Hỏa Thuyền</b>), tận dụng <b>Hướng Gió (+35% tốc · +45% Hỏa Công)</b>, <b>Triều Lên / Nước Ròng</b> và giăng <b>Cọc Ngầm</b> mai phục địch!</p>
          </div>
          <div class="nh-badges">
            <span>⛵ Tự Do Vượt Biển</span>
            <span>🧭 Gió Đông Đổi Chiều</span>
            <span>🌊 Triều Lên / Nước Ròng</span>
            <span>🔥 Hỏa Thuyền Cảm Tử</span>
            <span>🪵 Cọc Ngầm Mai Phục</span>
          </div>
        </div>

        <div class="nh-setup-grid">
          <div class="nh-card">
            <label>🏴 Chọn Hạm Đội Xuất Phát</label>
            <div class="nh-fleet-list">
              <button
                v-for="fl in NAVAL_FLEET_CHOICES"
                :key="fl.code"
                type="button"
                class="nh-opt-btn"
                :class="{ active: navalHomeCode === fl.code }"
                @click="navalHomeCode = fl.code"
              >
                <b>{{ fl.name }}</b>
                <small>{{ fl.sub }}</small>
              </button>
            </div>
          </div>

          <div class="nh-card">
            <label>⚓ Số Hạm Đội Tham Chiến</label>
            <div class="nh-pill-row">
              <button v-for="n in [2, 3, 4]" :key="n" type="button" class="nh-pill" :class="{ active: navalFactionCount === n }" @click="navalFactionCount = n">
                <b>{{ n }} Hạm Đội</b>
                <small>{{ n === 2 ? '1 vs 1 Xích Bích' : n === 3 ? 'Tam Quốc Thủy Chiến' : 'Tứ Hải Tranh Hùng' }}</small>
              </button>
            </div>

            <label style="margin-top:8px">🤖 Độ Khó Thủy Sư AI</label>
            <div class="nh-pill-row four">
              <button v-for="lv in NAVAL_DIFF_CHOICES" :key="lv.id" type="button" class="nh-pill" :class="{ active: navalBotDifficulty === lv.id }" @click="navalBotDifficulty = lv.id">
                <b>{{ lv.label }}</b>
                <small>{{ lv.sub }}</small>
              </button>
            </div>

            <button
              type="button"
              class="nh-launch-btn"
              :disabled="!modeAccess('NAVAL').allowed"
              @click="launchNavalBattle"
            >
              <template v-if="modeAccess('NAVAL').allowed">
                ⚓ RA KHƠI ĐẠI CHIẾN THỦY SƯ
                <span v-if="modeAccess('NAVAL').adminBypass"> (👑 Admin Test)</span>
              </template>
              <template v-else>
                🔒 {{ modeAccess('NAVAL').note || 'SẼ SỚM MỞ — ĐANG HOÀN THIỆN THỦY CHIẾN' }}
              </template>
            </button>
          </div>
        </div>
      </section>

      <ArmyUpgradeView
        v-else-if="lobbyTab === 'ARMY'"
        @back="lobbyTab = 'CAMPAIGN'"
      />

      <HistoryView
        v-else-if="lobbyTab === 'HISTORY'"
        @back="lobbyTab = 'CAMPAIGN'"
      />

      <FriendsView
        v-else-if="lobbyTab === 'FRIENDS'"
        @back="lobbyTab = 'CAMPAIGN'"
        @pending-count="(n) => { pendingFriendCount = n; }"
      />

      <!-- DANH SÁCH PHÒNG ĐANG MỞ -->
      <section v-else class="panel lobby-list-panel">
      <header class="list-header">
        <div>
          <span class="eyebrow">{{ t('lobby.roomsEyebrow') }}</span>
          <h2>{{ t('lobby.roomsTitle', { count: mp.rooms.length }) }}</h2>
          <p class="muted">{{ t('lobby.roomsDesc') }}</p>
        </div>
        <div class="list-actions">
          <button class="button button-secondary" :disabled="loadingRooms" @click="refreshRooms">
            <RefreshCw :size="15" :class="{ spin: loadingRooms }" /> {{ t('common.refresh') }}
          </button>
          <button class="button button-primary" @click="openCreateModal">
            <Plus :size="16" /> {{ t('lobby.createRoom') }}
          </button>
        </div>
      </header>

      <div v-if="!mp.rooms.length" class="empty-rooms">
        <Swords :size="40" />
        <h3>{{ t('lobby.emptyRoomsTitle') }}</h3>
        <p class="muted">{{ t('lobby.emptyRoomsDesc') }}</p>
        <button class="button button-primary" @click="openCreateModal">
          <Plus :size="16" /> {{ t('lobby.createFirstRoom') }}
        </button>
      </div>

      <div v-else class="rooms-grid">
        <article v-for="room in mp.rooms" :key="room.id" class="room-card">
          <div class="room-card-top">
            <span class="badge-code">#{{ room.code }}</span>
            <span class="badge-type" :class="{ private: room.isPrivate }">
              <Lock v-if="room.isPrivate" :size="12" />
              <Globe v-else :size="12" />
              {{ room.isPrivate ? t('lobby.lockedRoom') : t('lobby.publicRoom') }}
            </span>
            <span class="badge-status" :data-status="room.status">{{ statusLabel(room.status) }}</span>
          </div>

          <h3>{{ room.name }}</h3>
          <p class="room-host">{{ t('lobby.hostLabel') }} <b>{{ room.hostDisplayName }}</b></p>

          <div class="room-card-foot">
            <span class="player-count">
              <Users :size="15" /> {{ room.playerCount }} / {{ room.maxPlayers }}
            </span>
            <button
              class="button"
              :class="room.isPrivate ? 'button-secondary' : 'button-primary'"
              :disabled="room.status !== 'WAITING' && !room.players?.some((p) => p.userId === auth.user?.id)"
              @click="handleJoinClick(room)"
            >
              <KeyRound v-if="room.isPrivate" :size="14" />
              <Play v-else :size="14" />
              {{ room.players?.some((p) => p.userId === auth.user?.id) ? t('lobby.rejoin') : t('lobby.join') }}
            </button>
          </div>
        </article>
      </div>
    </section>
    </template>

    <!-- MODAL TẠO PHÒNG -->
    <div v-if="showCreateModal" class="modal-backdrop" @click.self="showCreateModal = false">
      <div class="modal-box panel">
        <header>
          <div>
            <span class="eyebrow">{{ t('lobby.createEyebrow') }}</span>
            <h3>{{ t('lobby.createRoom') }}</h3>
          </div>
          <button class="icon-button" @click="showCreateModal = false"><X :size="18" /></button>
        </header>

        <form @submit.prevent="handleCreateRoom">
          <label class="field">
            <span>{{ t('lobby.roomNameLabel') }}</span>
            <input v-model="newRoomName" type="text" maxlength="120" required :placeholder="t('lobby.roomNamePh')" />
          </label>

          <label class="field">
            <span>{{ t('lobby.maxPlayersLabel') }}</span>
            <select v-model="newRoomMaxPlayers">
              <option :value="2">{{ t('lobby.nPlayers', { n: 2 }) }}</option>
              <option :value="3">{{ t('lobby.nPlayers', { n: 3 }) }}</option>
              <option :value="4">{{ t('lobby.nPlayers', { n: 4 }) }}</option>
              <option :value="5">{{ t('lobby.nPlayers', { n: 5 }) }}</option>
              <option :value="6">{{ t('lobby.nPlayers', { n: 6 }) }}</option>
            </select>
          </label>

          <div class="privacy-toggle">
            <button type="button" :class="{ active: !newRoomPrivate }" @click="newRoomPrivate = false">
              <Globe :size="16" /> {{ t('lobby.publicLong') }}
            </button>
            <button type="button" :class="{ active: newRoomPrivate }" @click="newRoomPrivate = true">
              <Lock :size="16" /> {{ t('lobby.privateLong') }}
            </button>
          </div>

          <label v-if="newRoomPrivate" class="field">
            <span>{{ t('lobby.roomPassLabel') }}</span>
            <input
              v-model="newRoomPassword"
              type="password"
              required
              minlength="3"
              :placeholder="t('lobby.roomPassPh')"
            />
          </label>

          <div class="modal-foot">
            <button type="button" class="button button-ghost" @click="showCreateModal = false">{{ t('common.cancel') }}</button>
            <button type="submit" class="button button-primary" :disabled="creating">
              {{ creating ? t('lobby.creating') : t('lobby.confirmCreate') }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL NHẬP MẬT KHẨU PHÒNG -->
    <div v-if="joinTargetRoom" class="modal-backdrop" @click.self="joinTargetRoom = null">
      <div class="modal-box panel">
        <header>
          <div>
            <span class="eyebrow">{{ t('lobby.privateRoom') }}</span>
            <h3>{{ joinTargetRoom.name }}</h3>
          </div>
          <button class="icon-button" @click="joinTargetRoom = null"><X :size="18" /></button>
        </header>

        <form @submit.prevent="executeJoin(joinTargetRoom.id, joinPassword)">
          <label class="field">
            <span>{{ t('lobby.enterPassLabel') }}</span>
            <input
              v-model="joinPassword"
              type="password"
              required
              autofocus
              :placeholder="t('lobby.enterPassPh')"
            />
          </label>

          <div class="modal-foot">
            <button type="button" class="button button-ghost" @click="joinTargetRoom = null">{{ t('common.cancel') }}</button>
            <button type="submit" class="button button-primary" :disabled="joining">
              <KeyRound :size="15" /> {{ joining ? t('lobby.checking') : t('lobby.enterRoom') }}
            </button>
          </div>
        </form>
      </div>
    </div>
    <ProfileModal v-if="showProfileModal" @close="showProfileModal = false" />
  </div>
</template>

<style scoped>
.lobby-wrap {
  width: min(1400px, 100%);
  margin: 0 auto;
  display: grid;
  gap: 18px;
}

.lobby-topbar {
  padding: 16px 22px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.lobby-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 10px 4px 4px;
  border: 1px solid transparent;
  border-radius: var(--radius-chamfer);
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, background-color var(--dur-fast) ease;
}

.lobby-brand:hover {
  transform: translateY(-1px);
  border-color: var(--line-strong);
  background: var(--surface-hover);
}

.lobby-brand:active {
  transform: translateY(1px) scale(0.98);
}

.lobby-brand:hover .brand-logo-img {
  box-shadow: 0 0 12px rgba(230, 184, 92, 0.34);
}

.lobby-brand strong {
  display: block;
  font: 700 22px var(--font-display);
  color: var(--gold-light);
  letter-spacing: 0.06em;
  text-shadow: 0 2px 8px rgba(216, 174, 98, 0.24);
}

.lobby-brand small {
  color: var(--muted);
  font-size: 12px;
}

.lobby-user-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.conn-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 99px;
  font-size: 12px;
  border: 1px solid var(--status-offline-border);
  color: var(--status-offline-fg);
  background: var(--status-offline-bg);
}

.conn-pill.online {
  border-color: var(--status-online-border);
  color: var(--status-online-fg);
  background: var(--status-online-bg);
}

.user-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 5px 12px 5px 7px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface-subtle);
  text-align: left;
}
.user-chip.clickable {
  cursor: pointer;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, background-color var(--dur-fast) ease;
}
.user-chip.clickable:hover {
  border-color: var(--line-strong);
  background: var(--surface-hover);
}
.user-chip.clickable:active {
  transform: scale(0.98);
}

.user-chip b {
  display: block;
  font-size: 13px;
}

.user-chip small {
  color: var(--muted);
  font-size: 11px;
}

.gold-icon {
  color: var(--gold);
  display: inline;
  vertical-align: -2px;
}

.lobby-list-panel {
  padding: 24px;
}

.lobby-nav-shell {
  display: grid;
  gap: 8px;
  justify-items: start;
  max-width: 100%;
}

.lobby-tabs {
  padding: 6px;
  display: inline-flex;
  flex-wrap: wrap;
  gap: 7px;
  justify-self: start;
  max-width: 100%;
}

.lobby-tabs .nav-group-btn {
  --t1: #b83227;
  --t2: #d48224;
  position: relative;
  min-height: 42px;
  padding: 0 18px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1px solid color-mix(in srgb, var(--t1) 46%, var(--t2));
  border-radius: var(--radius-chamfer);
  background: linear-gradient(120deg, color-mix(in srgb, var(--t1) 20%, #131824), color-mix(in srgb, var(--t2) 20%, #101520));
  color: #f4ebd8;
  font-size: 13.5px;
  font-weight: 750;
  cursor: pointer;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, color var(--dur-fast) ease;
}

.lobby-tabs .g-battle { --t1: #b83227; --t2: #d47c24; }
.lobby-tabs .g-pvp { --t1: #d46b24; --t2: #d8a82e; }
.lobby-tabs .g-army { --t1: #1f9b76; --t2: #1c8cb0; }
.lobby-tabs .g-social { --t1: #2f68c2; --t2: #7248c4; }
.lobby-tabs .g-admin { --t1: #a16207; --t2: #eab308; }

.sys-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-radius: var(--radius-chamfer);
  border: 1px solid rgba(56, 189, 248, 0.45);
  background: rgba(14, 42, 68, 0.72);
  color: #e0f2fe;
  font-size: 13px;
}

.sys-banner.warn {
  border-color: rgba(245, 158, 11, 0.55);
  background: rgba(92, 46, 12, 0.76);
  color: #fef3c7;
}

.sys-banner.event {
  border-color: rgba(168, 85, 247, 0.55);
  background: rgba(59, 20, 92, 0.76);
  color: #f3e8ff;
}

.sys-admin-chip {
  padding: 2px 9px;
  border-radius: 99px;
  background: rgba(250, 204, 21, 0.2);
  border: 1px solid rgba(250, 204, 21, 0.5);
  color: #fde047;
  font-size: 11px;
  font-weight: 700;
}

.mode-locked-panel {
  padding: 46px 24px;
  text-align: center;
  display: grid;
  justify-items: center;
  gap: 10px;
}

.mlp-icon {
  color: var(--gold);
  opacity: 0.85;
}

.mode-locked-panel h2 {
  margin: 0;
  color: var(--gold-light);
}

.mode-locked-panel p {
  margin: 0;
  color: var(--muted);
  max-width: 480px;
}

.subtab-btn.is-locked,
.nav-group-btn.is-locked {
  opacity: 0.58;
  cursor: not-allowed;
}

.lobby-tabs .nav-group-btn:hover {
  color: #ffffff;
  border-color: color-mix(in srgb, var(--t2) 72%, #fff3d1);
  background: linear-gradient(120deg, color-mix(in srgb, var(--t1) 40%, #141926), color-mix(in srgb, var(--t2) 40%, #121722));
  transform: translateY(-1px);
}

.lobby-tabs .nav-group-btn:active {
  transform: translateY(1px) scale(0.98);
}

.lobby-tabs .nav-group-btn.active {
  color: #ffffff;
  border-color: color-mix(in srgb, var(--t2) 55%, #fff5d6);
  background: linear-gradient(120deg, var(--t1), var(--t2));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 6px 16px color-mix(in srgb, var(--t1) 34%, transparent);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.nav-caret {
  opacity: 0.72;
  transition: transform 0.18s ease, opacity 0.18s ease;
}

.nav-caret.open {
  opacity: 1;
  transform: rotate(180deg);
}

.lobby-subtabs {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 5px 6px;
  border-radius: var(--radius-chamfer);
  border: 1px solid rgba(230, 184, 92, 0.22);
  background: rgba(12, 16, 26, 0.88);
  max-width: 100%;
}

.subtab-btn {
  min-height: 36px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  background: rgba(24, 31, 46, 0.72);
  color: #d6cbb8;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, background-color var(--dur-fast) ease, color var(--dur-fast) ease;
}

.subtab-btn:not(:disabled):hover {
  color: #fff8e7;
  border-color: rgba(230, 184, 92, 0.55);
  background: rgba(38, 48, 70, 0.88);
}

.subtab-btn:not(:disabled):active {
  transform: scale(0.98);
}

.subtab-btn.active {
  color: #fff9ec;
  border-color: rgba(245, 200, 108, 0.78);
  background: linear-gradient(120deg, rgba(184, 128, 36, 0.42), rgba(214, 152, 42, 0.28));
  box-shadow: inset 0 1px 0 rgba(255, 240, 204, 0.26);
}

.subtab-btn.subtab-action {
  color: #b7f5de;
  border-color: rgba(45, 196, 148, 0.42);
  background: rgba(18, 78, 62, 0.36);
}

.subtab-btn.subtab-action:hover {
  color: #e6fff5;
  border-color: rgba(74, 226, 176, 0.72);
  background: rgba(22, 104, 82, 0.52);
}

.tab-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 99px;
  background: var(--crimson);
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  display: inline-grid;
  place-items: center;
}

.tab-badge.soft {
  background: rgba(15, 23, 42, 0.55);
  border: 1px solid rgba(255, 240, 204, 0.36);
  color: #fff6de;
}

.ranked-cta-btn {
  color: #fff6de;
  border-color: var(--gold);
  background: linear-gradient(120deg, #d13b2c 0%, #b8561e 55%, #d69828 100%);
  box-shadow: inset 0 1px 0 rgba(255, 228, 184, 0.42), 0 6px 16px rgba(196, 62, 32, 0.38);
}

.ranked-cta-btn:not(:disabled):hover {
  border-color: var(--gold-light);
  box-shadow: inset 0 1px 0 rgba(255, 240, 204, 0.58), 0 8px 20px rgba(212, 82, 36, 0.46);
}

.tab-new-tag {
  margin-left: 4px;
  padding: 1px 6px;
  border-radius: 99px;
  font-size: 9px;
  font-weight: 900;
  color: #0a2528;
  background: linear-gradient(135deg, var(--naval-accent-light), var(--gold-light));
}

.tab-naval.is-locked {
  opacity: 0.62;
  cursor: not-allowed;
}

.tab-soon-tag {
  margin-left: 4px;
  padding: 1px 6px;
  border-radius: 99px;
  font-size: 9px;
  font-weight: 800;
  color: #fde68a;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(230, 184, 92, 0.45);
}

.ranked-closed-note {
  padding: 7px 12px;
  border-radius: 8px;
  background: rgba(230, 184, 92, 0.14);
  border: 1px solid rgba(230, 184, 92, 0.42);
  color: #fde68a;
  font-size: 12px;
  font-weight: 700;
}

.naval-hub-panel {
  padding: 20px 22px;
  display: grid;
  gap: 16px;
  border-radius: var(--radius-chamfer);
  border: 1px solid var(--naval-border);
  border-top: 2px solid var(--naval-accent);
  background:
    radial-gradient(circle at 88% 10%, rgba(56, 178, 172, 0.18), transparent 44%),
    radial-gradient(circle at 12% 92%, rgba(230, 184, 92, 0.12), transparent 42%),
    linear-gradient(155deg, var(--naval-surface), var(--naval-surface-deep));
}

.nh-hero {
  display: grid;
  gap: 10px;
}

.nh-eyebrow {
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--gold);
}

.nh-hero h2 {
  margin: 2px 0;
  font-size: 1.4rem;
  color: var(--gold-light);
}

.nh-hero p {
  margin: 0;
  font-size: 0.86rem;
  color: var(--ink);
  opacity: 0.88;
  line-height: 1.55;
  max-width: 860px;
}

.nh-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.nh-badges span {
  padding: 4px 10px;
  border-radius: 99px;
  font-size: 0.74rem;
  font-weight: 700;
  background: rgba(24, 118, 116, 0.24);
  border: 1px solid var(--naval-border);
  color: var(--naval-accent-light);
}

.nh-setup-grid {
  display: grid;
  grid-template-columns: 1fr 1.1fr;
  gap: 14px;
}

.nh-card {
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid var(--naval-border);
  background: rgba(10, 20, 30, 0.76);
  display: grid;
  gap: 9px;
  align-content: start;
}

.nh-card label {
  font-size: 0.8rem;
  font-weight: 800;
  color: var(--gold-light);
}

.nh-fleet-list {
  display: grid;
  gap: 7px;
}

.nh-opt-btn {
  min-height: 44px;
  padding: 9px 12px;
  border-radius: 9px;
  border: 1px solid var(--line);
  background: rgba(14, 24, 36, 0.86);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  display: grid;
  gap: 2px;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, background-color var(--dur-fast) ease, color var(--dur-fast) ease;
}

.nh-opt-btn small {
  font-size: 0.72rem;
  color: var(--muted);
}

.nh-opt-btn:hover {
  border-color: var(--naval-accent);
  background: rgba(24, 118, 116, 0.2);
  color: var(--naval-accent-light);
  transform: translateY(-1px);
}

.nh-opt-btn:active {
  transform: scale(0.98);
}

.nh-opt-btn.active {
  border-color: var(--gold);
  background: linear-gradient(135deg, rgba(24, 118, 116, 0.36), rgba(230, 184, 92, 0.14));
  color: var(--gold-light);
  box-shadow: inset 0 1px 0 rgba(252, 230, 168, 0.22);
}

.nh-opt-btn:disabled,
.nh-pill:disabled,
.nh-launch-btn:disabled {
  cursor: not-allowed;
  opacity: 0.48;
  transform: none;
}

.nh-pill-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
}

.nh-pill-row.four {
  grid-template-columns: repeat(4, 1fr);
}

.nh-pill {
  min-height: 44px;
  padding: 8px 6px;
  border-radius: 9px;
  border: 1px solid var(--line);
  background: rgba(14, 24, 36, 0.84);
  color: var(--ink);
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 2px;
  cursor: pointer;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, background-color var(--dur-fast) ease, color var(--dur-fast) ease;
}

.nh-pill small {
  font-size: 0.68rem;
  color: var(--muted);
}

.nh-pill:hover {
  border-color: var(--naval-accent);
  background: rgba(24, 118, 116, 0.22);
  color: var(--naval-accent-light);
  transform: translateY(-1px);
}

.nh-pill:active {
  transform: scale(0.98);
}

.nh-pill.active {
  border-color: var(--gold);
  background: linear-gradient(135deg, rgba(24, 118, 116, 0.36), rgba(230, 184, 92, 0.16));
  color: var(--gold-light);
}

.nh-launch-btn {
  margin-top: 8px;
  min-height: 46px;
  padding: 12px 16px;
  border-radius: var(--radius-chamfer);
  border: 1.5px solid var(--gold);
  background: linear-gradient(180deg, #1b6e6a 0%, #11474a 62%, #0c3136 100%);
  color: var(--gold-light);
  font-size: 0.94rem;
  font-weight: 850;
  letter-spacing: 0.03em;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(252, 230, 168, 0.32), 0 6px 18px rgba(12, 68, 72, 0.4);
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, filter var(--dur-fast) ease;
}

.nh-launch-btn:not(:disabled):hover {
  transform: translateY(-2px);
  border-color: var(--gold-light);
}

.nh-launch-btn:not(:disabled):active {
  transform: translateY(1px) scale(0.98);
}

@media (max-width: 820px) {
  .nh-setup-grid {
    grid-template-columns: 1fr;
  }
  .nh-pill-row.four {
    grid-template-columns: repeat(2, 1fr);
  }
}

.list-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 22px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
}

.list-header h2 {
  margin: 4px 0;
  font-size: 26px;
}

.list-header p {
  margin: 0;
  font-size: 13px;
}

.list-actions {
  display: flex;
  gap: 10px;
}

.empty-rooms {
  padding: 60px 20px;
  text-align: center;
  display: grid;
  justify-items: center;
  gap: 10px;
  color: var(--muted);
}

.empty-rooms svg {
  color: var(--gold);
  opacity: 0.7;
}

.empty-rooms h3 {
  margin: 0;
  color: var(--ink);
}

.rooms-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: 14px;
}

.room-card {
  position: relative;
  overflow: hidden;
  padding: 18px 20px;
  border: 1px solid var(--line);
  border-left: 3.5px solid var(--gold);
  border-radius: var(--radius-chamfer);
  background: linear-gradient(160deg, var(--surface-elevated), rgba(17, 22, 34, 0.96));
  box-shadow: 0 6px 16px rgba(4, 6, 12, 0.34);
  contain: layout style paint;
  display: grid;
  gap: 10px;
  transition: border-color var(--dur-base) ease, transform var(--dur-base) var(--ease-out);
}

.room-card:hover {
  border-color: var(--line-strong);
  transform: translateY(-2px);
}

.room-card-top, .room-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.badge-code {
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 800;
  color: var(--gold-light);
  background: rgba(216, 174, 98, 0.14);
  border: 1px solid var(--line-strong);
}

.badge-type {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 11px;
  color: var(--status-online-fg);
  background: var(--status-online-bg);
}

.badge-type.private {
  color: var(--status-warn-fg);
  background: var(--status-warn-bg);
}

.badge-status {
  margin-left: auto;
  font-size: 11px;
  color: var(--muted);
}

.room-card h3 {
  margin: 2px 0 0;
  font-family: var(--font-display);
  font-size: 20px;
  letter-spacing: 0.02em;
  color: var(--gold-light);
}

.room-host {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.room-card-foot {
  margin-top: 6px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.player-count {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  font-size: 13px;
}

/* Phòng chờ */
.room-stage {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(300px, 0.85fr);
  gap: 18px;
}

.room-main {
  padding: 24px;
  display: grid;
  gap: 20px;
  align-content: start;
}

.room-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
}

.room-header h2 {
  margin: 10px 0 4px;
  font-size: 26px;
}

.room-header p {
  margin: 0;
  font-size: 13px;
}

.room-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.button-danger {
  color: var(--status-offline-fg);
  border-color: var(--status-offline-border);
  background: var(--status-offline-bg);
}

.players-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: 12px;
}

.player-card {
  padding: 15px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface-subtle);
  display: grid;
  gap: 12px;
}

.player-card.me {
  border-color: var(--line-strong);
  background: var(--surface-hover);
}

.player-card.empty {
  border-style: dashed;
  color: var(--muted);
  place-items: center;
  min-height: 112px;
  font-size: 12px;
  gap: 6px;
}

.player-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.slot-num {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border-radius: 8px;
  background: rgba(216, 174, 98, 0.14);
  color: var(--gold-light);
  font-weight: 800;
  font-size: 12px;
}

.player-info {
  min-width: 0;
  flex: 1;
}

.player-info b {
  display: block;
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.player-info small {
  color: var(--muted);
  font-size: 11px;
}

.ready-pill {
  padding: 3px 8px;
  border-radius: 99px;
  font-size: 11px;
  border: 1px solid var(--line);
  color: var(--muted);
}

.ready-pill.ok {
  border-color: var(--status-online-border);
  color: var(--status-online-fg);
  background: var(--status-online-bg);
}

.player-region {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--muted);
}

.player-region select {
  height: 38px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink);
  transition: border-color var(--dur-fast) ease;
}

.player-region select:focus-visible {
  border-color: var(--gold);
  box-shadow: 0 0 0 3px rgba(230, 184, 92, 0.12);
  outline: 0;
}

.room-chat {
  padding: 18px;
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: 12px;
  min-height: 460px;
  max-height: 620px;
}

.room-chat header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
}

.room-chat header h3 {
  margin: 0;
  font-size: 16px;
}

.room-chat header small {
  color: var(--jade);
  font-size: 11px;
}

.chat-list {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
}

.chat-empty {
  margin: auto;
  text-align: center;
  color: var(--muted);
  font-size: 12px;
}

.chat-msg {
  padding: 9px 11px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid var(--line);
}

.chat-msg.mine {
  background: rgba(216, 174, 98, 0.1);
  border-color: var(--line-strong);
}

.chat-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  margin-bottom: 3px;
}

.chat-meta b {
  color: var(--gold-light);
}

.chat-meta small {
  color: var(--muted);
}

.chat-msg p {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  word-break: break-word;
}

.chat-form {
  display: flex;
  gap: 8px;
}

.chat-form input {
  flex: 1;
  height: 40px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: rgba(0, 0, 0, 0.25);
  color: var(--ink);
  transition: border-color var(--dur-fast) ease;
}

.chat-form input:focus-visible {
  border-color: var(--gold);
  box-shadow: 0 0 0 3px rgba(230, 184, 92, 0.12);
  outline: 0;
}

/* Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: var(--modal-backdrop);
  display: grid;
  place-items: center;
  padding: 20px;
}

.modal-box {
  width: min(460px, 100%);
  padding: 24px;
  background: var(--modal-surface);
}

.modal-box header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 18px;
}

.modal-box h3 {
  margin: 4px 0 0;
  font-size: 22px;
}

.modal-box .field {
  margin-bottom: 14px;
}

.privacy-toggle {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 14px;
}

.privacy-toggle button {
  min-height: 44px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--surface-subtle);
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur-fast) ease, background-color var(--dur-fast) ease, color var(--dur-fast) ease;
}

.privacy-toggle button:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}

.privacy-toggle button:active {
  transform: scale(0.98);
}

.privacy-toggle button.active {
  color: var(--gold-light);
  border-color: var(--gold);
  background: var(--surface-hover);
}

.modal-foot {
  margin-top: 18px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 1024px) {
  .lobby-topbar {
    padding: 14px 16px;
    gap: 12px;
  }
  .lobby-user-bar {
    gap: 8px;
  }
}

@media (max-width: 960px) {
  .room-stage {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .lobby-topbar,
  .lobby-list-panel,
  .room-main,
  .naval-hub-panel {
    padding: 14px;
  }
  .lobby-nav-shell {
    width: 100%;
    justify-items: stretch;
  }
  .lobby-tabs,
  .lobby-subtabs {
    display: flex;
    width: 100%;
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding: 6px 16px 6px 6px;
    scroll-padding-inline: 10px;
  }
  .lobby-tabs::-webkit-scrollbar,
  .lobby-subtabs::-webkit-scrollbar {
    display: none;
  }
  .lobby-tabs .nav-group-btn {
    flex: 0 0 auto;
    min-height: 44px;
    white-space: nowrap;
  }
  .subtab-btn {
    flex: 0 0 auto;
    min-height: 40px;
    white-space: nowrap;
  }
  .lobby-user-bar .button {
    min-height: 44px;
  }
  .list-actions {
    width: 100%;
    flex-wrap: wrap;
  }
}
</style>
