<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  ArrowLeft,
  Bell,
  Check,
  Crown,
  Flame,
  Globe,
  KeyRound,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  Sparkles,
  Swords,
  UserPlus,
  Users,
  X,
} from '@lucide/vue';
import api, { apiError } from '../api/axios.js';
import { t } from '../i18n/index.js';
import { getRankTier } from '../data/rank.data.js';
import { useAuthStore } from '../stores/auth.store.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';
import RankBadge from '../components/icons/RankBadge.vue';
import UserAvatar from '../components/UserAvatar.vue';

const emit = defineEmits(['back', 'match-found']);

const auth = useAuthStore();
const mp = useMultiplayerStore();

// Rank cá nhân
const myRank = ref({
  rankTier: 'SAT',
  rankName: t('ranked.defaultTier'),
  rankStars: 0,
  rankPoints: 0,
  peakRankName: t('ranked.defaultTier'),
});
const ladderPos = ref(1);
const gradeStats = ref({ totalMatches: 0, totalWins: 0, sssCount: 0, ssCount: 0, sCount: 0 });

// Chế độ ghép trận
const matchMode = ref('solo'); // 'solo' | 'team'
const teamSize = ref(4); // 2..6
const waitSeconds = ref(0);
let waitTimer = null;
let unsubMatch = null;
let unsubRoomStart = null;

// Bạn bè & tìm kiếm
const friends = ref([]);
const incomingFriendReqs = ref([]);
const searchQuery = ref('');
const searchResults = ref([]);
const searching = ref(false);
const localError = ref('');

// Modal tạo phòng PK & nhập mật khẩu phòng PK
const showCreatePk = ref(false);
const pkName = ref('');
const pkPrivate = ref(false);
const pkPassword = ref('');
const pkMaxPlayers = ref(2);

const joinTargetRoom = ref(null);
const joinPassword = ref('');
const joiningRoom = ref(false);

const isSearchingMatch = computed(() => Boolean(mp.mmQueue));
const isRoomHost = computed(() => mp.currentRoom?.hostUserId === auth.user?.id);
const isFinishedOrRankedRoom = computed(() => Boolean(
  mp.currentRoom && (String(mp.currentRoom.code || '').startsWith('RK') || mp.currentRoom.status === 'FINISHED'),
));

const queueHint = computed(() => {
  if (!isSearchingMatch.value) {
    if (mp.currentRoom && mp.currentRoom.playerCount >= 2) {
      return t('ranked.hintPartyReady', { cur: mp.currentRoom.playerCount, target: Math.max(4, teamSize.value) });
    }
    return matchMode.value === 'solo'
      ? t('ranked.hintSolo')
      : t('ranked.hintTeam', { n: teamSize.value });
  }
  if (waitSeconds.value < 6) return t('ranked.hintWait1');
  if (waitSeconds.value < 13) return t('ranked.hintWait2');
  return t('ranked.hintWait3');
});

function formatWait(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function loadMyRank() {
  try {
    const { data } = await api.get('/rank/me');
    if (data.rank) myRank.value = data.rank;
    if (data.ladderPosition) ladderPos.value = data.ladderPosition;
    if (data.stats) gradeStats.value = data.stats;
  } catch { /* ignore */ }
}

async function loadFriends() {
  try {
    const { data } = await api.get('/friends');
    friends.value = data.friends || [];
    incomingFriendReqs.value = data.incomingRequests || [];
  } catch { /* ignore */ }
}

async function handleSearchFriends() {
  searching.value = true;
  localError.value = '';
  try {
    const { data } = await api.get(`/friends/search?q=${encodeURIComponent(searchQuery.value.trim())}`);
    searchResults.value = data.results || [];
  } catch (err) {
    localError.value = apiError(err, t('friends.errSearch'));
  } finally {
    searching.value = false;
  }
}

async function handleAddFriend(user) {
  localError.value = '';
  try {
    const { data } = await api.post('/friends/request', { targetUserId: user.userId });
    mp.inviteNotice = data.code ? t(`errors.${data.code}`) : (data.message || t('friends.msgSent'));
    await loadFriends();
    if (searchResults.value.length) await handleSearchFriends();
  } catch (err) {
    localError.value = apiError(err, t('friends.errSend'));
  }
}

async function handleRespondFriendReq(friendshipId, action) {
  try {
    await api.post(`/friends/${friendshipId}/respond`, { action });
    await loadFriends();
  } catch (err) {
    localError.value = apiError(err, t('friends.errRespond'));
  }
}

function toggleFindMatch() {
  localError.value = '';
  if (isSearchingMatch.value) {
    mp.leaveMatchmaking();
    return;
  }
  const hasPartyRoom = Boolean(mp.currentRoom?.id && mp.currentRoom.status === 'WAITING');
  if (hasPartyRoom && !isRoomHost.value) {
    localError.value = t('ranked.onlyHostQueue');
    return;
  }
  waitSeconds.value = 0;
  if (hasPartyRoom) {
    if (String(mp.currentRoom.code || '').startsWith('RK')) {
      localError.value = 'Phòng Đấu Rank đã kết thúc. Vui lòng rời phòng để ghép trận ngẫu nhiên mới!';
      return;
    }
    const pCount = mp.currentRoom.playerCount || 1;
    // Tổ đội bạn bè (>=2 người) luôn đánh 2v2 (4P) hoặc 3v3 (6P) CÙNG 1 PHE chống kẻ địch ngẫu nhiên!
    const target = pCount >= 3 ? 6 : (teamSize.value >= 6 ? 6 : 4);
    matchMode.value = 'team';
    teamSize.value = target;
    mp.joinMatchmaking('team', target, mp.currentRoom.id);
    return;
  }
  const soloOrTeamTarget = matchMode.value === 'solo' ? 2 : (teamSize.value >= 6 ? 6 : 4);
  mp.joinMatchmaking(matchMode.value, soloOrTeamTarget, null);
}

async function inviteFriendToPlay(friend) {
  localError.value = '';
  try {
    // Nếu chưa ở trong phòng nào -> tạo phòng tổ đội/PK rồi mời bạn bè ngay
    let roomId = mp.currentRoom?.id || null;
    if (!roomId) {
      const cap = matchMode.value === 'solo' ? 4 : Math.max(2, teamSize.value);
      if (matchMode.value === 'solo') {
        matchMode.value = 'team';
        teamSize.value = 4;
      }
      const created = await mp.createRoom({
        name: t('ranked.defaultMatchRoomName', { name: auth.user?.displayName || t('app.defaultGovernor') }),
        isPrivate: false,
        maxPlayers: cap,
      });
      roomId = created?.id || null;
    }
    mp.sendFriendInvite({
      targetUserId: friend.userId,
      kind: 'party',
      roomId,
      mode: 'team',
      teamSize: Math.max(4, teamSize.value),
    });
  } catch (err) {
    localError.value = apiError(err, t('ranked.errCreateInvite'));
  }
}

function openCreatePkModal() {
  pkName.value = t('ranked.defaultArenaName', { name: auth.user?.displayName || t('app.defaultGovernor') });
  pkPrivate.value = false;
  pkPassword.value = '';
  pkMaxPlayers.value = 2;
  showCreatePk.value = true;
}

function submitCreatePk() {
  if (pkPrivate.value && pkPassword.value.length < 3) {
    localError.value = t('ranked.passMinErr');
    return;
  }
  mp.createPkRoom({
    name: pkName.value.trim(),
    isPrivate: pkPrivate.value,
    password: pkPrivate.value ? pkPassword.value : '',
    maxPlayers: Number(pkMaxPlayers.value) || 2,
  });
  showCreatePk.value = false;
}

async function handleJoinPkClick(room) {
  localError.value = '';
  const alreadyIn = room.players?.some((p) => p.userId === auth.user?.id);
  if (room.isPrivate && !alreadyIn) {
    joinTargetRoom.value = room;
    joinPassword.value = '';
    return;
  }
  await executeJoinRoom(room.id, '');
}

async function executeJoinRoom(roomId, password) {
  joiningRoom.value = true;
  localError.value = '';
  try {
    await mp.joinRoom(roomId, password);
    joinTargetRoom.value = null;
    joinPassword.value = '';
  } catch (err) {
    localError.value = apiError(err, t('ranked.errJoinPk'));
  } finally {
    joiningRoom.value = false;
  }
}

onMounted(() => {
  mp.connect();
  mp.fetchRooms().catch(() => {});
  loadMyRank();
  loadFriends();

  waitTimer = setInterval(() => {
    if (mp.mmQueue?.joinedAt) {
      waitSeconds.value = Math.max(0, Math.floor((Date.now() - mp.mmQueue.joinedAt) / 1000));
    } else {
      waitSeconds.value = 0;
    }
  }, 500);

  unsubMatch = mp.onMatchFound((payload) => {
    emit('match-found', payload);
  });

  unsubRoomStart = mp.onRoomStarted((room) => {
    emit('match-found', { room: room || mp.currentRoom });
  });
});

onBeforeUnmount(() => {
  if (waitTimer) clearInterval(waitTimer);
  if (unsubMatch) unsubMatch();
  if (unsubRoomStart) unsubRoomStart();
  if (mp.mmQueue) mp.leaveMatchmaking();
});
</script>

<template>
  <section class="ranked-shell">
    <!-- THANH ĐỈNH GRADIENT RỰC RỠ: RANK HIỆN TẠI + CHỌN CHẾ ĐỘ -->
    <header class="ranked-hero">
      <div class="hero-left">
        <button type="button" class="button button-ghost back-btn" @click="emit('back')">
          <ArrowLeft :size="15" /> {{ t('common.lobby') }}
        </button>

        <RankBadge
          :tier="myRank.rankTier"
          :stars="myRank.rankStars"
          :points="myRank.rankPoints"
          :size="78"
          show-points
          compact
        />

        <div class="rank-meta-pills">
          <span class="meta-chip gold"><Crown :size="13" /> {{ t('ranked.serverRank', { pos: ladderPos }) }}</span>
          <span class="meta-chip">{{ t('ranked.peak') }} <b>{{ myRank.peakRank ? getRankTier(myRank.peakRank).name : (myRank.peakRankName || getRankTier(myRank.rankTier).name) }}</b></span>
          <span class="meta-chip violet">
            <Sparkles :size="13" />
            SSS: <b>{{ gradeStats.sssCount }}</b> · SS: <b>{{ gradeStats.ssCount }}</b> · S: <b>{{ gradeStats.sCount }}</b>
          </span>
        </div>
      </div>

      <div class="mode-selector">
        <button
          type="button"
          class="mode-tab"
          :class="{ active: matchMode === 'solo' }"
          :disabled="isSearchingMatch"
          @click="matchMode = 'solo'"
        >
          <Swords :size="16" />
          <div>
            <b>{{ t('ranked.solo') }}</b>
            <small>{{ t('ranked.soloSub') }}</small>
          </div>
        </button>

        <button
          type="button"
          class="mode-tab team"
          :class="{ active: matchMode === 'team' }"
          :disabled="isSearchingMatch"
          @click="matchMode = 'team'"
        >
          <Users :size="16" />
          <div>
            <b>{{ t('ranked.team') }}</b>
            <small>{{ t('ranked.teamSub') }}</small>
          </div>
        </button>

        <div v-if="matchMode === 'team'" class="size-pills">
          <button
            v-for="n in [2, 3, 4, 5, 6]"
            :key="n"
            type="button"
            :class="{ active: teamSize === n }"
            :disabled="isSearchingMatch"
            @click="teamSize = n"
          >
            {{ n }}P
          </button>
        </div>
      </div>
    </header>

    <div v-if="localError" class="alert alert-error rk-alert">{{ localError }}</div>
    <div v-else-if="mp.inviteNotice" class="alert alert-success rk-alert">
      <span>{{ mp.inviteNotice }}</span>
      <button type="button" class="icon-x" @click="mp.inviteNotice = ''">×</button>
    </div>

    <!-- THÂN 2 CỘT: TRUNG TÂM TÌM TRẬN & CỘT BẠN BÈ + PHÒNG PK -->
    <div class="ranked-grid">
      <!-- CỘT TRÁI: TRUNG TÂM TÌM TRẬN & PHÒNG PK HIỆN TẠI -->
      <div class="arena-center">
        <div class="match-card" :class="{ searching: isSearchingMatch }">
          <div class="mc-glow" />
          <span class="mc-eyebrow">
            <Flame :size="14" />
            {{ matchMode === 'solo' ? t('ranked.eyebrowSolo') : t('ranked.eyebrowTeam', { n: teamSize }) }}
          </span>
          <h2>{{ isSearchingMatch ? t('ranked.searchingTitle') : t('ranked.readyTitle') }}</h2>
          <p class="mc-hint">{{ queueHint }}</p>

          <!-- Vòng radar & nút lớn Tìm Trận -->
          <div class="radar-wrap">
            <span v-if="isSearchingMatch" class="radar-ring r1" />
            <span v-if="isSearchingMatch" class="radar-ring r2" />
            <button
              type="button"
              class="find-match-btn"
              :class="{ active: isSearchingMatch }"
              @click="toggleFindMatch"
            >
              <template v-if="isSearchingMatch">
                <span class="wait-clock">{{ formatWait(waitSeconds) }}</span>
                <small>{{ t('ranked.cancelFind') }}</small>
              </template>
              <template v-else>
                <Swords :size="30" />
                <strong>{{ t('ranked.findMatch') }}</strong>
                <small>{{ matchMode === 'solo' ? t('ranked.soloBtn') : t('ranked.teamBtn', { n: teamSize }) }}</small>
              </template>
            </button>
          </div>

          <div class="mc-rules">
            <span>★ {{ t('ranked.rule1') }}</span>
            <span>⚡ {{ t('ranked.rule2') }}</span>
            <span>🛡️ {{ t('ranked.rule3') }}</span>
          </div>
        </div>

        <!-- PHÒNG PK / PARTY HIỆN TẠI (NẾU ĐANG MỞ) -->
        <div v-if="mp.currentRoom" class="active-pk-box">
          <header>
            <div>
              <span class="pk-tag">
                <Lock v-if="mp.currentRoom.isPrivate" :size="12" />
                <Globe v-else :size="12" />
                {{ t('ranked.roomTag', { code: mp.currentRoom.code, cur: mp.currentRoom.playerCount, max: mp.currentRoom.maxPlayers }) }}
              </span>
              <h3>{{ mp.currentRoom.name }}</h3>
            </div>
            <div class="pk-head-btns">
              <span v-if="isFinishedOrRankedRoom" class="pk-tag">
                🏆 Trận Rank đã đóng — Rời phòng để ghép mới
              </span>
              <button
                v-if="isRoomHost && !isFinishedOrRankedRoom"
                type="button"
                class="button button-primary"
                title="Ghép cả tổ đội CÙNG 1 PHE (2v2 / 3v3) đối đầu kẻ địch ngẫu nhiên để tính điểm Rank"
                @click="toggleFindMatch"
              >
                <Swords :size="15" /> {{ isSearchingMatch ? t('ranked.cancelFind') : t('ranked.queuePartyBtn') }}
              </button>
              <button
                v-if="isRoomHost && !isFinishedOrRankedRoom"
                type="button"
                class="button button-secondary"
                :disabled="isSearchingMatch"
                title="Đấu giao hữu tự đối đầu trong phòng (KHÔNG cộng/trừ sao Rank)"
                @click="mp.startRoom()"
              >
                <Play :size="15" /> Giao Hữu (0 Rank)
              </button>
              <button type="button" class="button button-ghost" @click="mp.leaveRoom()">{{ t('ranked.leave') }}</button>
            </div>
          </header>

          <div class="pk-slots">
            <div v-for="p in mp.currentRoom.players" :key="p.userId" class="pk-slot filled">
              <UserAvatar :src="p.avatarUrl" :name="p.displayName" :size="30" />
              <b>{{ p.displayName }}</b>
              <small>{{ p.userId === mp.currentRoom.hostUserId ? `👑 ${t('lobby.hostBadge')}` : t('lobby.ready') }}</small>
            </div>
            <div
              v-for="i in Math.max(0, mp.currentRoom.maxPlayers - mp.currentRoom.playerCount)"
              :key="`empty-${i}`"
              class="pk-slot empty"
            >
              {{ t('ranked.emptySlot') }}
            </div>
          </div>
        </div>
      </div>

      <!-- CỘT PHẢI: DANH SÁCH BẠN BÈ REALTIME & PHÒNG PK -->
      <aside class="side-col">
        <!-- PANEL BẠN BÈ REALTIME -->
        <div class="side-panel">
          <header class="sp-head">
            <div>
              <h3><Users :size="16" /> {{ t('ranked.friendsTitle', { count: friends.length }) }}</h3>
              <small>{{ t('ranked.friendsSub') }}</small>
            </div>
            <button type="button" class="icon-button sm" :title="t('common.refresh')" @click="loadFriends">
              <RefreshCw :size="14" />
            </button>
          </header>

          <!-- Tìm kiếm kết bạn mới -->
          <form class="friend-search" @submit.prevent="handleSearchFriends">
            <input
              v-model="searchQuery"
              type="text"
              :placeholder="t('ranked.searchPh')"
            />
            <button type="submit" class="button button-secondary sm" :disabled="searching">
              <Search :size="14" /> {{ t('ranked.findBtn') }}
            </button>
            <button
              v-if="searchResults.length"
              type="button"
              class="icon-button sm"
              :title="t('ranked.closeSearch')"
              @click="searchResults = []; searchQuery = ''"
            >
              <X :size="14" />
            </button>
          </form>

          <!-- Lời mời kết bạn đến -->
          <div v-if="incomingFriendReqs.length" class="freq-list">
            <div v-for="req in incomingFriendReqs" :key="req.friendshipId" class="freq-item">
              <span><b>{{ req.displayName }}</b> {{ t('friends.wantsFriend') }}</span>
              <div>
                <button type="button" class="mini-ok" @click="handleRespondFriendReq(req.friendshipId, 'accept')"><Check :size="13" /></button>
                <button type="button" class="mini-no" @click="handleRespondFriendReq(req.friendshipId, 'reject')"><X :size="13" /></button>
              </div>
            </div>
          </div>

          <!-- Kết quả tìm kiếm -->
          <div v-if="searchResults.length" class="friends-list search-mode">
            <div v-for="u in searchResults" :key="u.userId" class="friend-row">
              <i class="status-dot" :class="{ on: u.isOnline || u.isBot }" />
              <UserAvatar :src="u.avatarUrl" :name="u.displayName" :size="30" :is-bot="u.isBot" />
              <RankBadge :tier="u.rankTier" :stars="u.rankStars" :size="32" :show-label="false" :show-stars="false" compact />
              <div class="f-info">
                <b>{{ u.displayName }}</b>
                <small>{{ u.rankTier ? getRankTier(u.rankTier).name : u.rankName }} · {{ u.rankStars }}★</small>
              </div>
              <button
                v-if="u.relation === 'none'"
                type="button"
                class="button button-primary xs"
                @click="handleAddFriend(u)"
              >
                <UserPlus :size="13" /> {{ t('friends.addFriend') }}
              </button>
              <span v-else class="rel-tag">{{ u.relation === 'accepted' ? t('ranked.alreadyFriend') : t('ranked.sent') }}</span>
            </div>
          </div>

          <!-- Danh sách bạn bè chính -->
          <div v-else class="friends-list">
            <div v-if="!friends.length" class="sp-empty">
              {{ t('ranked.noFriendsHint') }}
            </div>
            <div v-for="f in friends" :key="f.userId" class="friend-row">
              <i class="status-dot" :class="{ on: f.isOnline || f.isBot }" :title="(f.isOnline || f.isBot) ? t('common.online') : t('common.offline')" />
              <UserAvatar :src="f.avatarUrl" :name="f.displayName" :size="32" :is-bot="f.isBot" />
              <RankBadge :tier="f.rankTier" :stars="f.rankStars" :size="34" :show-label="false" :show-stars="false" compact />
              <div class="f-info">
                <b>{{ f.displayName }}</b>
                <small>{{ f.rankTier ? getRankTier(f.rankTier).name : f.rankName }} {{ f.rankStars }}★ · {{ (f.isOnline || f.isBot) ? 'Online' : 'Offline' }}</small>
              </div>
              <button
                type="button"
                class="button button-secondary xs"
                :disabled="!f.isOnline && !f.isBot"
                @click="inviteFriendToPlay(f)"
              >
                <Send :size="12" /> {{ t('ranked.invite') }}
              </button>
            </div>
          </div>
        </div>

        <!-- PANEL DANH SÁCH PHÒNG PK -->
        <div class="side-panel">
          <header class="sp-head">
            <div>
              <h3><Shield :size="16" /> {{ t('ranked.pkTitle', { count: mp.rooms.length }) }}</h3>
              <small>{{ t('ranked.pkSub') }}</small>
            </div>
            <button type="button" class="button button-primary xs" @click="openCreatePkModal">
              <Plus :size="14" /> {{ t('ranked.createPk') }}
            </button>
          </header>

          <div class="pk-list">
            <div v-if="!mp.rooms.length" class="sp-empty">
              {{ t('ranked.noPk') }}
            </div>
            <div v-for="room in mp.rooms" :key="room.id" class="pk-row">
              <div class="pk-row-info">
                <div class="pk-title-line">
                  <Lock v-if="room.isPrivate" :size="13" class="lock-ico" :title="t('lobby.lockedRoom')" />
                  <Globe v-else :size="13" class="open-ico" :title="t('lobby.publicRoom')" />
                  <b>{{ room.name }}</b>
                </div>
                <small>#{{ room.code }} · {{ t('ranked.hostShort') }} {{ room.hostDisplayName }} · {{ room.playerCount }}/{{ room.maxPlayers }}</small>
              </div>
              <button
                type="button"
                class="button xs"
                :class="room.isPrivate ? 'button-secondary' : 'button-primary'"
                :disabled="room.status !== 'WAITING' && !room.players?.some((p) => p.userId === auth.user?.id)"
                @click="handleJoinPkClick(room)"
              >
                <KeyRound v-if="room.isPrivate" :size="12" />
                {{ room.status === 'WAITING' ? t('ranked.enter') : t('ranked.playing') }}
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <!-- MODAL TẠO PHÒNG PK RIÊNG -->
    <div v-if="showCreatePk" class="rk-modal-backdrop" @click.self="showCreatePk = false">
      <div class="rk-modal">
        <header>
          <h3>{{ t('ranked.createPkTitle') }}</h3>
          <button type="button" class="icon-button sm" @click="showCreatePk = false"><X :size="16" /></button>
        </header>
        <form @submit.prevent="submitCreatePk">
          <label class="field">
            <span>{{ t('ranked.pkNameLabel') }}</span>
            <input v-model="pkName" type="text" maxlength="100" required />
          </label>
          <label class="field">
            <span>{{ t('lobby.maxPlayersLabel') }}</span>
            <select v-model="pkMaxPlayers">
              <option v-for="n in [2, 3, 4, 5, 6]" :key="n" :value="n">{{ t('ranked.pkMaxPlayers', { n }) }}</option>
            </select>
          </label>
          <div class="pk-priv-switch">
            <button type="button" :class="{ active: !pkPrivate }" @click="pkPrivate = false">
              <Globe :size="14" /> {{ t('lobby.publicRoom') }}
            </button>
            <button type="button" :class="{ active: pkPrivate }" @click="pkPrivate = true">
              <Lock :size="14" /> {{ t('ranked.setPassword') }}
            </button>
          </div>
          <label v-if="pkPrivate" class="field">
            <span>{{ t('lobby.roomPassLabel') }}</span>
            <input v-model="pkPassword" type="password" minlength="3" required :placeholder="t('ranked.passMinPh')" />
          </label>
          <div class="rk-modal-foot">
            <button type="button" class="button button-ghost" @click="showCreatePk = false">{{ t('common.cancel') }}</button>
            <button type="submit" class="button button-primary">{{ t('ranked.createPkNow') }}</button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL NHẬP PASS VÀO PHÒNG PK -->
    <div v-if="joinTargetRoom" class="rk-modal-backdrop" @click.self="joinTargetRoom = null">
      <div class="rk-modal">
        <header>
          <h3><Lock :size="16" /> {{ joinTargetRoom.name }}</h3>
          <button type="button" class="icon-button sm" @click="joinTargetRoom = null"><X :size="16" /></button>
        </header>
        <form @submit.prevent="executeJoinRoom(joinTargetRoom.id, joinPassword)">
          <label class="field">
            <span>{{ t('ranked.enterPkPass') }}</span>
            <input v-model="joinPassword" type="password" required autofocus :placeholder="t('ranked.pkPassPh')" />
          </label>
          <div class="rk-modal-foot">
            <button type="button" class="button button-ghost" @click="joinTargetRoom = null">{{ t('common.cancel') }}</button>
            <button type="submit" class="button button-primary" :disabled="joiningRoom">
              {{ joiningRoom ? t('ranked.joining') : t('lobby.enterRoom') }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ranked-shell {
  display: grid;
  gap: 16px;
}

.ranked-hero {
  padding: 20px 24px;
  border-radius: 4px 18px 4px 18px;
  border: 1px solid rgba(236, 188, 102, 0.48);
  border-top: 2.5px solid #f2c972;
  background:
    radial-gradient(circle at 12% 18%, rgba(194, 54, 42, 0.3), transparent 46%),
    radial-gradient(circle at 88% 18%, rgba(45, 134, 104, 0.24), transparent 48%),
    linear-gradient(155deg, #2b1812 0%, #1d1510 54%, #131d19 100%);
  box-shadow: inset 0 1px 0 rgba(255, 236, 186, 0.22), 0 18px 44px rgba(0, 0, 0, 0.48);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.hero-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

.rank-meta-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.meta-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 99px;
  font-size: 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(0, 0, 0, 0.3);
  color: #e7dbc6;
}

.meta-chip.gold {
  border-color: rgba(250, 204, 21, 0.45);
  background: rgba(234, 179, 8, 0.16);
  color: #fef08a;
  font-weight: 800;
}

.meta-chip.violet {
  border-color: rgba(192, 132, 252, 0.45);
  background: rgba(168, 85, 247, 0.16);
  color: #f3e8ff;
}

.mode-selector {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.mode-tab {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 9px 16px;
  border-radius: 3px 12px 3px 12px;
  clip-path: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px);
  border: 1px solid rgba(224, 185, 110, 0.24);
  background: rgba(20, 14, 10, 0.72);
  color: #cfc0a4;
  cursor: pointer;
  text-align: left;
  transition: transform 0.16s ease, border-color 0.18s ease, background 0.2s ease, box-shadow 0.2s ease;
}

.mode-tab:hover {
  transform: translateY(-1.5px);
  border-color: rgba(238, 198, 118, 0.55);
}

.mode-tab:active {
  transform: translateY(1px) scale(0.97);
}

.mode-tab b {
  display: block;
  font-size: 13px;
}

.mode-tab small {
  font-size: 11px;
  opacity: 0.8;
}

.mode-tab.active {
  color: #fff7df;
  border-color: #f4bd58;
  background: linear-gradient(180deg, rgba(190, 48, 36, 0.62), rgba(116, 26, 18, 0.78));
  box-shadow: inset 0 1px 0 rgba(255, 224, 174, 0.32), 0 8px 22px rgba(186, 48, 36, 0.34);
}

.mode-tab.team.active {
  border-color: #62d8aa;
  background: linear-gradient(180deg, rgba(36, 116, 86, 0.68), rgba(20, 68, 52, 0.84));
  box-shadow: inset 0 1px 0 rgba(180, 248, 218, 0.32), 0 8px 22px rgba(45, 140, 104, 0.32);
}

.size-pills {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(56, 189, 248, 0.3);
}

.size-pills button {
  width: 34px;
  height: 30px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #cbd5e1;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.size-pills button.active {
  color: #0b1320;
  background: linear-gradient(135deg, #7dd3fc, #38bdf8);
}

.rk-alert {
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.icon-x {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 18px;
  cursor: pointer;
}

.ranked-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(330px, 0.9fr);
  gap: 16px;
  align-items: start;
}

.arena-center {
  display: grid;
  gap: 14px;
}

.match-card {
  position: relative;
  overflow: hidden;
  padding: 32px 26px;
  border-radius: 18px;
  border: 1px solid rgba(245, 184, 95, 0.36);
  background:
    radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.22), transparent 55%),
    radial-gradient(circle at 15% 90%, rgba(220, 38, 38, 0.18), transparent 48%),
    radial-gradient(circle at 88% 85%, rgba(56, 189, 248, 0.18), transparent 48%),
    linear-gradient(165deg, #1b1412, #12131c 60%, #14100d);
  text-align: center;
  display: grid;
  justify-items: center;
  gap: 10px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
}

.match-card.searching {
  border-color: rgba(56, 189, 248, 0.65);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5), 0 0 32px rgba(56, 189, 248, 0.18);
}

.mc-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #fde68a;
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.38);
}

.match-card h2 {
  margin: 4px 0 0;
  font-size: 28px;
  color: #fff7e6;
}

.mc-hint {
  margin: 0;
  max-width: 480px;
  font-size: 13px;
  color: #cbd5e1;
  min-height: 20px;
}

.radar-wrap {
  position: relative;
  margin: 18px 0;
  width: 190px;
  height: 190px;
  display: grid;
  place-items: center;
}

.radar-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px solid rgba(56, 189, 248, 0.6);
  animation: radarPulse 2s ease-out infinite;
  pointer-events: none;
}

.radar-ring.r2 {
  animation-delay: 1s;
}

@keyframes radarPulse {
  0% { transform: scale(0.78); opacity: 0.9; }
  100% { transform: scale(1.38); opacity: 0; }
}

.find-match-btn {
  position: relative;
  z-index: 2;
  width: 164px;
  height: 164px;
  border-radius: 50%;
  border: 3px solid #fde047;
  background: radial-gradient(circle at 32% 25%, #fbbf24, #ea580c 58%, #991b1b 100%);
  color: #fffbeb;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  cursor: pointer;
  box-shadow: 0 14px 36px rgba(234, 88, 12, 0.48), inset 0 2px 8px rgba(255, 255, 255, 0.45);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.find-match-btn:hover {
  transform: scale(1.04);
  box-shadow: 0 18px 44px rgba(245, 158, 11, 0.62), inset 0 2px 10px rgba(255, 255, 255, 0.55);
}

.find-match-btn strong {
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 0.06em;
}

.find-match-btn small {
  font-size: 11px;
  opacity: 0.92;
}

.find-match-btn.active {
  border-color: #7dd3fc;
  background: radial-gradient(circle at 32% 25%, #0284c7, #1e3a8a 65%, #0f172a 100%);
  box-shadow: 0 0 34px rgba(56, 189, 248, 0.55);
}

.wait-clock {
  font-size: 28px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  color: #e0f2fe;
}

.mc-rules {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 16px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  font-size: 12px;
  color: #cbd5e1;
}

.mc-rules b {
  color: #fde047;
}

.active-pk-box {
  padding: 16px 18px;
  border-radius: 14px;
  border: 1px solid rgba(56, 189, 248, 0.45);
  background: linear-gradient(145deg, rgba(15, 30, 46, 0.85), rgba(18, 16, 24, 0.92));
  display: grid;
  gap: 12px;
}

.active-pk-box header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.pk-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 800;
  color: #7dd3fc;
}

.active-pk-box h3 {
  margin: 3px 0 0;
  font-size: 18px;
}

.pk-head-btns {
  display: flex;
  gap: 8px;
}

.pk-slots {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}

.pk-slot {
  padding: 10px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.04);
  font-size: 12px;
}

.pk-slot b {
  display: block;
}

.pk-slot small {
  color: #94a3b8;
}

.pk-slot.empty {
  border-style: dashed;
  color: #94a3b8;
  display: grid;
  place-items: center;
  text-align: center;
}

/* Cột phải */
.side-col {
  display: grid;
  gap: 14px;
}

.side-panel {
  padding: 16px;
  border-radius: 15px;
  border: 1px solid rgba(216, 174, 98, 0.28);
  background: linear-gradient(160deg, rgba(28, 22, 18, 0.94), rgba(16, 14, 19, 0.96));
  display: grid;
  gap: 11px;
}

.sp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.sp-head h3 {
  margin: 0;
  font-size: 15px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #fde68a;
}

.sp-head small {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: #9ca3af;
}

.friend-search {
  display: flex;
  gap: 6px;
}

.friend-search input {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid rgba(216, 174, 98, 0.28);
  background: rgba(0, 0, 0, 0.35);
  color: #f8fafc;
  font-size: 12px;
}

.freq-list {
  display: grid;
  gap: 6px;
}

.freq-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 10px;
  border-radius: 8px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.35);
  font-size: 12px;
}

.freq-item > div {
  display: flex;
  gap: 4px;
}

.mini-ok,
.mini-no {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 0;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.mini-ok { background: #10b981; color: #052e16; }
.mini-no { background: rgba(239, 68, 68, 0.25); color: #fecaca; }

.friends-list,
.pk-list {
  display: grid;
  gap: 7px;
  max-height: 240px;
  overflow-y: auto;
  padding-right: 2px;
}

.friend-row,
.pk-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #64748b;
  flex: 0 0 auto;
}

.status-dot.on {
  background: #22c55e;
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.85);
}

.f-info,
.pk-row-info {
  min-width: 0;
  flex: 1;
}

.f-info b,
.pk-title-line b {
  display: block;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.f-info small,
.pk-row-info small {
  font-size: 11px;
  color: #94a3b8;
}

.pk-title-line {
  display: flex;
  align-items: center;
  gap: 5px;
}

.lock-ico { color: #fbbf24; flex-shrink: 0; }
.open-ico { color: #34d399; flex-shrink: 0; }

.rel-tag {
  font-size: 11px;
  color: #94a3b8;
}

.sp-empty {
  padding: 18px 10px;
  text-align: center;
  font-size: 12px;
  color: #94a3b8;
}

.button.xs {
  min-height: 28px;
  padding: 0 10px;
  font-size: 11.5px;
  border-radius: 7px;
}

.button.sm,
.icon-button.sm {
  min-height: 34px;
  height: 34px;
}

/* Toast lời mời Realtime */
.invite-toast-stack {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 180;
  display: grid;
  gap: 10px;
  width: min(380px, calc(100vw - 32px));
}

.invite-toast {
  padding: 13px 14px;
  border-radius: 13px;
  border: 1px solid rgba(250, 204, 21, 0.65);
  background: linear-gradient(135deg, rgba(30, 22, 14, 0.97), rgba(22, 18, 32, 0.97));
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.65), 0 0 22px rgba(250, 204, 21, 0.25);
  display: grid;
  grid-template-columns: 34px 1fr;
  gap: 10px;
  animation: toastSlideIn 0.26s ease-out;
}

@keyframes toastSlideIn {
  from { transform: translateY(18px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}

.it-icon {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  background: rgba(245, 158, 11, 0.2);
  color: #fde047;
}

.it-eyebrow {
  display: block;
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #38bdf8;
}

.it-body b {
  display: block;
  font-size: 13px;
  color: #fef3c7;
}

.it-body small {
  font-size: 11.5px;
  color: #cbd5e1;
}

.it-actions {
  grid-column: 1 / -1;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* Modal */
.rk-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 170;
  background: rgba(6, 6, 10, 0.76);
  backdrop-filter: blur(5px);
  display: grid;
  place-items: center;
  padding: 16px;
}

.rk-modal {
  width: min(420px, 100%);
  padding: 20px;
  border-radius: 14px;
  border: 1px solid rgba(245, 184, 95, 0.45);
  background: #171419;
  display: grid;
  gap: 12px;
}

.rk-modal header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.rk-modal h3 {
  margin: 0;
  font-size: 18px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.rk-modal .field {
  margin-bottom: 10px;
}

.pk-priv-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 10px;
}

.pk-priv-switch button {
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.03);
  color: #94a3b8;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.pk-priv-switch button.active {
  color: #fef08a;
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.18);
}

.rk-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 6px;
}

@media (max-width: 960px) {
  .ranked-grid {
    grid-template-columns: 1fr;
  }
}
</style>
