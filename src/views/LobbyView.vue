<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  CheckCircle2,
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

const lobbyTab = ref('CAMPAIGN'); // 'CAMPAIGN' | 'RANKED' | 'NAVAL' | 'ARMY' | 'HISTORY' | 'FRIENDS' | 'ROOMS'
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
  const pool = ['DUONG_CHAU', 'KINH_CHAU', 'THANH_CHAU', 'GIAO_CHAU'];
  const ordered = [navalHomeCode.value, ...pool.filter((c) => c !== navalHomeCode.value)];
  emit('start-naval', {
    factionCount: Number(navalFactionCount.value || 2),
    botDifficulty: navalBotDifficulty.value,
    codes: ordered.slice(0, Number(navalFactionCount.value || 2)),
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

function handleStartRoom() {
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

onMounted(() => {
  mp.connect();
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

        <button type="button" class="button ranked-cta-btn" @click="lobbyTab = 'RANKED'">
          <Flame :size="16" /> {{ t('lobby.ctaRanked') }}
        </button>

        <button class="button button-secondary" @click="emit('enter-game')">
          <Swords :size="16" /> {{ t('lobby.ctaSolo') }}
        </button>

        <button class="button button-ghost" :title="t('common.logout')" @click="emit('logout')">
          <LogOut :size="16" /> {{ t('common.logout') }}
        </button>
      </div>
    </header>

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
            <button
              v-if="isHost"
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

            <button v-if="isHost" class="button button-danger" @click="handleDeleteRoom">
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

    <!-- TAB CHUYỂN GIỮA BẢN ĐỒ CHIẾN DỊCH & PHÒNG ĐẤU ONLINE -->
    <template v-else>
      <nav class="lobby-tabs panel">
        <button type="button" class="tab-campaign" :class="{ active: lobbyTab === 'CAMPAIGN' }" @click="lobbyTab = 'CAMPAIGN'">
          <MapIcon :size="16" /> {{ t('lobby.tabCampaign') }}
        </button>
        <button type="button" class="ranked-nav-btn" :class="{ active: lobbyTab === 'RANKED' }" @click="lobbyTab = 'RANKED'">
          <Flame :size="16" /> {{ t('lobby.tabRanked') }}
        </button>
        <button type="button" class="tab-naval" :class="{ active: lobbyTab === 'NAVAL' }" @click="lobbyTab = 'NAVAL'">
          ⚓ Thủy Chiến <span class="tab-new-tag">MỚI</span>
        </button>
        <button type="button" class="tab-army" :class="{ active: lobbyTab === 'ARMY' }" @click="lobbyTab = 'ARMY'">
          <Shield :size="16" /> {{ t('lobby.tabArmy') }}
        </button>
        <button type="button" class="tab-history" :class="{ active: lobbyTab === 'HISTORY' }" @click="lobbyTab = 'HISTORY'">
          <Trophy :size="16" /> {{ t('lobby.tabHistory') }}
        </button>
        <button type="button" class="tab-friends" :class="{ active: lobbyTab === 'FRIENDS' }" @click="lobbyTab = 'FRIENDS'">
          <Users :size="16" /> {{ t('lobby.tabFriends') }}
          <span v-if="pendingFriendCount > 0" class="tab-badge">{{ pendingFriendCount }}</span>
        </button>
        <button type="button" class="tab-rooms" :class="{ active: lobbyTab === 'ROOMS' }" @click="lobbyTab = 'ROOMS'">
          <Users :size="16" /> {{ t('lobby.tabRooms', { count: mp.rooms.length }) }}
        </button>
      </nav>

      <CampaignMap
        v-if="lobbyTab === 'CAMPAIGN'"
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

            <button type="button" class="nh-launch-btn" @click="launchNavalBattle">
              ⚓ RA KHƠI ĐẠI CHIẾN THỦY SƯ NGAY ({{ navalFactionCount }} Hạm Đội)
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
  border-radius: 4px 12px 4px 12px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.2s ease, background 0.2s ease;
}

.lobby-brand:hover {
  transform: translateY(-1px);
  border-color: rgba(235, 196, 118, 0.42);
  background: rgba(226, 180, 88, 0.08);
}

.lobby-brand:active {
  transform: translateY(1px) scale(0.98);
}

.lobby-brand:hover .brand-logo-img {
  box-shadow: 0 0 18px rgba(240, 200, 112, 0.45);
}

.lobby-brand strong {
  display: block;
  font: 700 22px var(--font-display);
  color: var(--gold-light);
  letter-spacing: 0.06em;
  text-shadow: 0 2px 10px rgba(216, 174, 98, 0.28);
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
  border: 1px solid rgba(190, 85, 76, 0.35);
  color: #f6b7b2;
  background: rgba(190, 85, 76, 0.1);
}

.conn-pill.online {
  border-color: rgba(110, 170, 133, 0.4);
  color: #b8e1c8;
  background: rgba(110, 170, 133, 0.12);
}

.user-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 5px 12px 5px 7px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  text-align: left;
}
.user-chip.clickable {
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease;
}
.user-chip.clickable:hover {
  border-color: var(--line-strong);
  background: rgba(216, 174, 98, 0.1);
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

.lobby-tabs {
  padding: 7px;
  display: inline-flex;
  flex-wrap: wrap;
  gap: 7px;
  justify-self: start;
}

.lobby-tabs button {
  position: relative;
  min-height: 42px;
  padding: 0 17px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1px solid rgba(224, 185, 110, 0.16);
  border-radius: 2px 10px 2px 10px;
  clip-path: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px);
  background: rgba(22, 17, 12, 0.6);
  color: #c8ba9f;
  font-size: 13px;
  font-weight: 750;
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.18s ease, background 0.2s ease, color 0.18s ease, box-shadow 0.2s ease;
}

.lobby-tabs button:hover {
  color: #fff5dd;
  border-color: rgba(235, 196, 118, 0.45);
  background: rgba(216, 174, 98, 0.12);
  transform: translateY(-1.5px);
}

.lobby-tabs button:active {
  transform: translateY(1px) scale(0.97);
}

.lobby-tabs button.active {
  color: #fff6db;
  border-color: #ebc06c;
  background: linear-gradient(180deg, rgba(164, 118, 42, 0.38), rgba(74, 52, 20, 0.56));
  box-shadow: inset 0 1px 0 rgba(255, 240, 196, 0.34), 0 6px 16px rgba(176, 124, 36, 0.24);
}
.tab-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 99px;
  background: #c23b2e;
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  display: inline-grid;
  place-items: center;
}

.ranked-cta-btn {
  color: #fff6de;
  border-color: #f4c166;
  background: linear-gradient(180deg, #c93b2b 0%, #8f1d17 65%, #6b1310 100%);
  box-shadow: inset 0 1px 0 rgba(255, 224, 178, 0.45), 0 8px 22px rgba(182, 42, 32, 0.42);
}

.ranked-cta-btn:not(:disabled):hover {
  border-color: #ffe299;
  box-shadow: inset 0 1px 0 rgba(255, 236, 198, 0.65), 0 12px 28px rgba(204, 52, 38, 0.52);
}

.lobby-tabs .ranked-nav-btn {
  color: #ffd9a8;
  border-color: rgba(206, 74, 54, 0.35);
}

.lobby-tabs .ranked-nav-btn.active {
  color: #fff6df;
  border-color: #f4b956;
  background: linear-gradient(180deg, rgba(196, 52, 40, 0.78), rgba(124, 24, 18, 0.88));
  box-shadow: inset 0 1px 0 rgba(255, 224, 182, 0.38), 0 6px 18px rgba(196, 48, 36, 0.38);
}

.lobby-tabs .tab-army.active {
  color: #e4fff3;
  border-color: #5ee0aa;
  background: linear-gradient(180deg, rgba(36, 128, 92, 0.72), rgba(20, 74, 54, 0.86));
  box-shadow: inset 0 1px 0 rgba(180, 252, 220, 0.35), 0 6px 18px rgba(42, 148, 108, 0.34);
}

.lobby-tabs .tab-history.active {
  color: #fff7dc;
  border-color: #f5c962;
  background: linear-gradient(180deg, rgba(176, 120, 32, 0.72), rgba(102, 64, 14, 0.86));
  box-shadow: inset 0 1px 0 rgba(255, 238, 184, 0.38), 0 6px 18px rgba(198, 138, 36, 0.34);
}

.lobby-tabs .tab-friends.active {
  color: #e6f5ff;
  border-color: #6bc0f2;
  background: linear-gradient(180deg, rgba(40, 104, 158, 0.74), rgba(22, 60, 96, 0.88));
  box-shadow: inset 0 1px 0 rgba(190, 234, 255, 0.35), 0 6px 18px rgba(52, 130, 196, 0.34);
}

.lobby-tabs .tab-naval {
  color: #bae6fd;
  border-color: rgba(34, 211, 238, 0.38);
}

.lobby-tabs .tab-naval.active {
  color: #ecfeff;
  border-color: #22d3ee;
  background: linear-gradient(180deg, rgba(8, 145, 178, 0.82), rgba(14, 78, 114, 0.92));
  box-shadow: inset 0 1px 0 rgba(165, 243, 252, 0.4), 0 6px 18px rgba(6, 182, 212, 0.42);
}

.tab-new-tag {
  margin-left: 4px;
  padding: 1px 6px;
  border-radius: 99px;
  font-size: 9px;
  font-weight: 900;
  color: #082f49;
  background: linear-gradient(135deg, #67e8f9, #fde047);
}

.naval-hub-panel {
  padding: 20px 22px;
  display: grid;
  gap: 16px;
  border-radius: 16px;
  border: 1px solid rgba(34, 211, 238, 0.38);
  border-top: 3px solid #22d3ee;
  background: radial-gradient(circle at 88% 12%, rgba(6, 182, 212, 0.22), transparent 42%),
              radial-gradient(circle at 12% 90%, rgba(249, 115, 22, 0.14), transparent 40%),
              linear-gradient(155deg, rgba(11, 25, 42, 0.96), rgba(8, 15, 28, 0.98));
}

.nh-hero {
  display: grid;
  gap: 10px;
}

.nh-eyebrow {
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.08em;
  color: #67e8f9;
}

.nh-hero h2 {
  margin: 2px 0;
  font-size: 1.4rem;
  color: #f0f9ff;
}

.nh-hero p {
  margin: 0;
  font-size: 0.86rem;
  color: #cbd5e1;
  line-height: 1.5;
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
  background: rgba(14, 116, 144, 0.28);
  border: 1px solid rgba(56, 189, 248, 0.4);
  color: #e0f2fe;
}

.nh-setup-grid {
  display: grid;
  grid-template-columns: 1fr 1.1fr;
  gap: 14px;
}

.nh-card {
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid rgba(56, 189, 248, 0.25);
  background: rgba(15, 23, 42, 0.8);
  display: grid;
  gap: 9px;
  align-content: start;
}

.nh-card label {
  font-size: 0.8rem;
  font-weight: 800;
  color: #bae6fd;
}

.nh-fleet-list {
  display: grid;
  gap: 7px;
}

.nh-opt-btn {
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(15, 23, 42, 0.9);
  color: #e2e8f0;
  text-align: left;
  cursor: pointer;
  display: grid;
  gap: 2px;
  transition: all 0.16s ease;
}

.nh-opt-btn small {
  font-size: 0.72rem;
  color: #94a3b8;
}

.nh-opt-btn.active,
.nh-opt-btn:hover {
  border-color: #22d3ee;
  background: linear-gradient(135deg, rgba(8, 145, 178, 0.32), rgba(15, 23, 42, 0.92));
  color: #ecfeff;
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
  padding: 9px 6px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.26);
  background: rgba(15, 23, 42, 0.88);
  color: #e2e8f0;
  display: grid;
  justify-items: center;
  gap: 2px;
  cursor: pointer;
  transition: all 0.16s ease;
}

.nh-pill small {
  font-size: 0.68rem;
  color: #94a3b8;
}

.nh-pill.active,
.nh-pill:hover {
  border-color: #38bdf8;
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.3), rgba(56, 189, 248, 0.15));
  color: #f0f9ff;
}

.nh-launch-btn {
  margin-top: 8px;
  padding: 13px 16px;
  border-radius: 12px;
  border: 1.5px solid #67e8f9;
  background: linear-gradient(120deg, #06b6d4, #2563eb 55%, #f59e0b);
  color: #f8fafc;
  font-size: 0.94rem;
  font-weight: 900;
  letter-spacing: 0.02em;
  cursor: pointer;
  box-shadow: 0 10px 26px rgba(6, 182, 212, 0.35);
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.nh-launch-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 32px rgba(6, 182, 212, 0.5);
}

@media (max-width: 820px) {
  .nh-setup-grid {
    grid-template-columns: 1fr;
  }
  .nh-pill-row.four {
    grid-template-columns: repeat(2, 1fr);
  }
}

.lobby-tabs .tab-rooms.active {
  color: #ffe8f2;
  border-color: #e286b0;
  background: linear-gradient(180deg, rgba(138, 54, 96, 0.72), rgba(82, 28, 56, 0.86));
  box-shadow: inset 0 1px 0 rgba(255, 206, 228, 0.32), 0 6px 18px rgba(164, 62, 112, 0.32);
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
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 14px;
}

.room-card {
  position: relative;
  overflow: hidden;
  padding: 18px 20px;
  border: 1px solid rgba(226, 188, 114, 0.28);
  border-left: 3.5px solid var(--gold);
  border-radius: 3px 14px 3px 14px;
  background:
    radial-gradient(circle at 94% 12%, rgba(230, 184, 92, 0.12), transparent 44%),
    linear-gradient(160deg, rgba(30, 38, 54, 0.92), rgba(17, 22, 34, 0.96));
  box-shadow: inset 0 1px 0 rgba(255, 238, 192, 0.16), 0 10px 26px rgba(4, 6, 12, 0.42);
  display: grid;
  gap: 10px;
  transition: border-color 0.2s ease, transform 0.2s cubic-bezier(0.22, 0.8, 0.28, 1), box-shadow 0.2s ease;
}

.room-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(112deg, transparent 30%, rgba(255, 236, 188, 0.06) 50%, transparent 70%);
  transform: translateX(-130%);
  transition: transform 0.55s ease;
  pointer-events: none;
}

.room-card:hover {
  border-color: rgba(235, 198, 122, 0.58);
  transform: translateY(-2.5px);
  box-shadow: inset 0 1px 0 rgba(255, 236, 188, 0.22), 0 14px 30px rgba(0, 0, 0, 0.45), 0 0 18px rgba(216, 174, 98, 0.09);
}

.room-card:hover::before {
  transform: translateX(130%);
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
  color: #b8e1c8;
  background: rgba(110, 170, 133, 0.12);
}

.badge-type.private {
  color: #f4d08c;
  background: rgba(211, 155, 61, 0.16);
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
  color: #faecc8;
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
  color: #f6b7b2;
  border-color: rgba(190, 85, 76, 0.4);
  background: rgba(190, 85, 76, 0.12);
}

.players-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 12px;
}

.player-card {
  padding: 15px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.025);
  display: grid;
  gap: 12px;
}

.player-card.me {
  border-color: var(--line-strong);
  background: rgba(216, 174, 98, 0.07);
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
  border-color: rgba(110, 170, 133, 0.45);
  color: #b8e1c8;
  background: rgba(110, 170, 133, 0.14);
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
  height: 32px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--line-strong);
  background: #1a1611;
  color: var(--ink);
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
}

/* Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(0, 0, 0, 0.72);
  backdrop-filter: blur(6px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.modal-box {
  width: min(460px, 100%);
  padding: 24px;
  background: #17140f;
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
  padding: 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.02);
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.privacy-toggle button.active {
  color: var(--gold-light);
  border-color: var(--line-strong);
  background: rgba(216, 174, 98, 0.14);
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

@media (max-width: 960px) {
  .room-stage {
    grid-template-columns: 1fr;
  }
}
</style>
