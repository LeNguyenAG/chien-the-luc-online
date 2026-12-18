<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import {
  ArrowLeft,
  Check,
  Copy,
  RefreshCw,
  Search,
  UserMinus,
  UserPlus,
  Users,
  X,
} from '@lucide/vue';
import api, { apiError } from '../api/axios.js';
import { t } from '../i18n/index.js';
import { getRankTier } from '../data/rank.data.js';
import { useAuthStore } from '../stores/auth.store.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';
import UserAvatar from '../components/UserAvatar.vue';
import RankBadge from '../components/icons/RankBadge.vue';

const emit = defineEmits(['back', 'pending-count']);
const auth = useAuthStore();
const mp = useMultiplayerStore();

const friends = ref([]);
const incoming = ref([]);
const outgoing = ref([]);
const query = ref('');
const results = ref([]);
const loading = ref(false);
const searching = ref(false);
const error = ref('');
const notice = ref('');
const copiedId = ref(false);

let unsubFriend = null;

async function loadFriends() {
  loading.value = true;
  error.value = '';
  try {
    const { data } = await api.get('/friends');
    friends.value = data.friends || [];
    incoming.value = data.incomingRequests || [];
    outgoing.value = data.outgoingRequests || [];
    emit('pending-count', incoming.value.length);
  } catch (err) {
    error.value = apiError(err, t('friends.errLoad'));
  } finally {
    loading.value = false;
  }
}

async function handleSearch() {
  searching.value = true;
  error.value = '';
  try {
    const { data } = await api.get(`/friends/search?q=${encodeURIComponent(query.value.trim())}&limit=20`);
    results.value = data.results || [];
  } catch (err) {
    error.value = apiError(err, t('friends.errSearch'));
  } finally {
    searching.value = false;
  }
}

async function sendRequest(user) {
  error.value = '';
  notice.value = '';
  try {
    const { data } = await api.post('/friends/request', { targetUserId: user.userId });
    notice.value = data.message || t('friends.msgSent');
    await loadFriends();
    if (results.value.length) await handleSearch();
  } catch (err) {
    error.value = apiError(err, t('friends.errSend'));
  }
}

async function respond(friendshipId, action) {
  error.value = '';
  notice.value = '';
  try {
    await api.post(`/friends/${friendshipId}/respond`, { action });
    notice.value = action === 'accept' ? t('friends.msgAccepted') : t('friends.msgRejected');
    await loadFriends();
    if (results.value.length) await handleSearch();
  } catch (err) {
    error.value = apiError(err, t('friends.errRespond'));
  }
}

async function removeFriend(user, isCancelOutgoing = false) {
  const msg = isCancelOutgoing
    ? t('friends.confirmCancel', { name: user.displayName })
    : t('friends.confirmUnfriend', { name: user.displayName });
  if (!window.confirm(msg)) return;
  error.value = '';
  notice.value = '';
  try {
    await api.delete(`/friends/${encodeURIComponent(user.userId)}`);
    notice.value = isCancelOutgoing ? t('friends.msgCanceled') : t('friends.msgRemoved', { name: user.displayName });
    await loadFriends();
    if (results.value.length) await handleSearch();
  } catch (err) {
    error.value = apiError(err, t('friends.errAction'));
  }
}

async function copyMyId() {
  try {
    await navigator.clipboard.writeText(auth.user?.id || '');
    copiedId.value = true;
    setTimeout(() => { copiedId.value = false; }, 1600);
  } catch { /* ignore */ }
}

onMounted(() => {
  loadFriends();
  unsubFriend = mp.onFriendEvent((type, payload) => {
    if (type === 'presence' && payload?.userId) {
      for (const f of friends.value) {
        if (f.userId === payload.userId && !f.isBot) f.isOnline = Boolean(payload.isOnline);
      }
      for (const u of results.value) {
        if (u.userId === payload.userId && !u.isBot) u.isOnline = Boolean(payload.isOnline);
      }
    } else if (type === 'updated') {
      loadFriends();
      if (results.value.length) handleSearch();
    }
  });
});

onBeforeUnmount(() => {
  if (unsubFriend) unsubFriend();
});
</script>

<template>
  <section class="panel fr-shell">
    <header class="fr-head">
      <div class="fr-title">
        <button type="button" class="button button-ghost" @click="emit('back')">
          <ArrowLeft :size="15" /> {{ t('common.lobby') }}
        </button>
        <div>
          <span class="eyebrow">{{ t('friends.eyebrow') }}</span>
          <h2>{{ t('friends.title', { count: friends.length }) }}</h2>
        </div>
      </div>

      <div class="fr-tools">
        <button type="button" class="id-pill" :title="t('friends.copyIdTip')" @click="copyMyId">
          <span>ID: <b>{{ (auth.user?.id || '').slice(0, 8) }}…</b></span>
          <Check v-if="copiedId" :size="13" class="ok-ico" />
          <Copy v-else :size="13" />
        </button>
        <button type="button" class="icon-button" :title="t('common.refresh')" :disabled="loading" @click="loadFriends">
          <RefreshCw :size="16" :class="{ spin: loading }" />
        </button>
      </div>
    </header>

    <div v-if="error" class="alert alert-error fr-alert">{{ error }}</div>
    <div v-if="notice" class="alert alert-success fr-alert">{{ notice }}</div>

    <!-- TÌM KIẾM NGƯỜI CHƠI THEO TÊN / @USERNAME / ID -->
    <form class="fr-search" @submit.prevent="handleSearch">
      <input
        v-model="query"
        type="text"
        :placeholder="t('friends.searchPh')"
      />
      <button type="submit" class="button button-primary" :disabled="searching">
        <Search :size="15" /> {{ searching ? t('common.searching') : t('common.search') }}
      </button>
      <button v-if="results.length" type="button" class="button button-ghost" @click="results = []; query = ''">
        {{ t('friends.closeResults') }}
      </button>
    </form>

    <div v-if="results.length" class="fr-section">
      <h3>{{ t('friends.resultsTitle', { count: results.length }) }}</h3>
      <div class="fr-grid">
        <article v-for="u in results" :key="u.userId" class="fr-card">
          <div class="fr-card-left">
            <div class="av-wrap">
              <UserAvatar :src="u.avatarUrl" :name="u.displayName" :size="40" :is-bot="u.isBot" />
              <i class="dot" :class="{ on: u.isOnline || u.isBot }" />
            </div>
            <div class="fr-meta">
              <b>{{ u.displayName }} <em v-if="u.isBot" class="bot-tag">Bot</em></b>
              <small>@{{ u.username }} · {{ u.rankTier ? getRankTier(u.rankTier).name : u.rankName }} {{ u.rankStars }}★</small>
            </div>
          </div>
          <div class="fr-card-right">
            <button v-if="u.relation === 'none'" type="button" class="button button-primary xs" @click="sendRequest(u)">
              <UserPlus :size="13" /> {{ t('friends.addFriend') }}
            </button>
            <button v-else-if="u.relation === 'pending_in'" type="button" class="button button-primary xs" @click="respond(u.friendshipId, 'accept')">
              <Check :size="13" /> {{ t('friends.accept') }}
            </button>
            <span v-else class="rel-pill">
              {{ u.relation === 'accepted' ? t('friends.alreadyFriends') : u.relation === 'pending_out' ? t('friends.sentReq') : t('friends.blocked') }}
            </span>
          </div>
        </article>
      </div>
    </div>

    <div class="fr-columns">
      <!-- DANH SÁCH BẠN BÈ -->
      <div class="fr-section">
        <h3><Users :size="16" /> {{ t('friends.listTitle', { count: friends.length }) }}</h3>
        <div v-if="!friends.length" class="fr-empty muted">
          {{ t('friends.emptyFriends') }}
        </div>
        <div v-else class="fr-list">
          <article v-for="f in friends" :key="f.userId" class="fr-card">
            <div class="fr-card-left">
              <div class="av-wrap">
                <UserAvatar :src="f.avatarUrl" :name="f.displayName" :size="42" :is-bot="f.isBot" />
                <i class="dot" :class="{ on: f.isOnline || f.isBot }" :title="(f.isOnline || f.isBot) ? t('common.online') : t('common.offline')" />
              </div>
              <div class="fr-meta">
                <b>{{ f.displayName }} <em v-if="f.isBot" class="bot-tag">Bot</em></b>
                <small>
                  @{{ f.username }} ·
                  <span :class="(f.isOnline || f.isBot) ? 'on-txt' : 'muted'">
                    {{ (f.isOnline || f.isBot) ? t('common.online') : t('common.offline') }}
                  </span>
                </small>
              </div>
            </div>
            <div class="fr-card-right">
              <RankBadge :tier="f.rankTier" :stars="f.rankStars" :size="32" :show-label="false" :show-stars="false" compact />
              <button type="button" class="icon-button sm danger-ico" :title="t('friends.unfriendTip')" @click="removeFriend(f)">
                <UserMinus :size="15" />
              </button>
            </div>
          </article>
        </div>
      </div>

      <!-- LỜI MỜI KẾT BẠN -->
      <div class="fr-section">
        <h3><UserPlus :size="16" /> {{ t('friends.requestsTitle', { count: incoming.length }) }}</h3>
        <div v-if="!incoming.length && !outgoing.length" class="fr-empty muted">
          {{ t('friends.emptyRequests') }}
        </div>

        <div v-if="incoming.length" class="fr-list">
          <article v-for="req in incoming" :key="req.friendshipId" class="fr-card incoming">
            <div class="fr-card-left">
              <UserAvatar :src="req.avatarUrl" :name="req.displayName" :size="38" />
              <div class="fr-meta">
                <b>{{ req.displayName }}</b>
                <small>@{{ req.username }} {{ t('friends.wantsFriend') }}</small>
              </div>
            </div>
            <div class="fr-card-right">
              <button type="button" class="button button-primary xs" @click="respond(req.friendshipId, 'accept')">
                <Check :size="13" /> {{ t('friends.accept') }}
              </button>
              <button type="button" class="button button-ghost xs" @click="respond(req.friendshipId, 'reject')">
                <X :size="13" /> {{ t('friends.reject') }}
              </button>
            </div>
          </article>
        </div>

        <template v-if="outgoing.length">
          <h4 class="sub-lbl muted">{{ t('friends.outgoingTitle', { count: outgoing.length }) }}</h4>
          <div class="fr-list">
            <article v-for="req in outgoing" :key="req.friendshipId" class="fr-card">
              <div class="fr-card-left">
                <UserAvatar :src="req.avatarUrl" :name="req.displayName" :size="36" />
                <div class="fr-meta">
                  <b>{{ req.displayName }}</b>
                  <small>@{{ req.username }} · {{ t('friends.waitingReply') }}</small>
                </div>
              </div>
              <button type="button" class="button button-ghost xs" @click="removeFriend(req, true)">
                {{ t('friends.cancelReq') }}
              </button>
            </article>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.fr-shell {
  padding: 22px;
  display: grid;
  gap: 16px;
}

.fr-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.fr-title {
  display: flex;
  align-items: center;
  gap: 12px;
}
.fr-title h2 {
  margin: 3px 0 0;
  color: var(--gold-light);
}

.fr-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

.id-pill {
  height: 36px;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border-radius: 9px;
  border: 1px solid var(--line-strong);
  background: rgba(216, 174, 98, 0.08);
  color: var(--gold-light);
  font-size: 12px;
  cursor: pointer;
}
.ok-ico { color: #86efac; }

.fr-alert { margin: 0; }

.fr-search {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.fr-search input {
  flex: 1 1 260px;
  height: 40px;
  padding: 0 13px;
  border-radius: 9px;
  border: 1px solid var(--line-strong);
  background: rgba(0, 0, 0, 0.3);
  color: var(--ink);
  font-size: 13px;
}

.fr-columns {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.fr-section {
  display: grid;
  gap: 10px;
}
.fr-section h3 {
  margin: 0;
  font-size: 15px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--gold-light);
}
.sub-lbl {
  margin: 6px 0 0;
  font-size: 12px;
}

.fr-grid,
.fr-list {
  display: grid;
  gap: 8px;
}
.fr-grid {
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
}

.fr-card {
  padding: 10px 12px;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.025);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.fr-card.incoming {
  border-color: rgba(250, 204, 21, 0.38);
  background: rgba(234, 179, 8, 0.07);
}

.fr-card-left,
.fr-card-right {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.av-wrap {
  position: relative;
  flex-shrink: 0;
}
.dot {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #64748b;
  border: 2px solid #16120d;
}
.dot.on {
  background: #22c55e;
  box-shadow: 0 0 7px rgba(34, 197, 94, 0.85);
}

.fr-meta {
  min-width: 0;
}
.fr-meta b {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  color: var(--ink);
}
.fr-meta small {
  display: block;
  font-size: 11.5px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.on-txt { color: #86efac; font-weight: 700; }

.bot-tag {
  font-style: normal;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 800;
  color: #cbd5e1;
  background: rgba(100, 116, 139, 0.35);
}

.rel-pill {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--muted);
  padding: 3px 9px;
  border-radius: 99px;
  border: 1px solid var(--line);
}

.button.xs {
  min-height: 30px;
  padding: 0 10px;
  font-size: 11.5px;
}

.icon-button.sm {
  width: 32px;
  height: 32px;
}
.danger-ico:hover {
  color: #fca5a5;
  border-color: rgba(248, 113, 113, 0.5);
}

.fr-empty {
  padding: 20px;
  border-radius: 10px;
  border: 1px dashed var(--line);
  font-size: 12.5px;
  text-align: center;
}

.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

@media (max-width: 820px) {
  .fr-columns {
    grid-template-columns: 1fr;
  }
}
</style>
