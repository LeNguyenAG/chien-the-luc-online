<script setup>
import { nextTick, onMounted, ref, watch } from 'vue';
import { MessageCircle, Send, Swords, X } from '@lucide/vue';
import { useAuthStore } from '../stores/auth.store.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';

const emit = defineEmits(['join-world']);
const auth = useAuthStore();
const mp = useMultiplayerStore();

const inputText = ref('');
const sending = ref(false);
const errMsg = ref('');
const listEl = ref(null);
const joiningInviteId = ref('');

const QUICK_CHIPS = [
  'Ai rảnh làm ván Tranh Bá không?',
  'Vào Map chung đánh hội đồng đi!',
  'Có ai lập kèo Đấu Rank không?',
];

function scrollToBottom() {
  nextTick(() => {
    if (listEl.value) {
      listEl.value.scrollTop = listEl.value.scrollHeight;
    }
  });
}

function toggleOpen() {
  mp.worldChatOpen = !mp.worldChatOpen;
  if (mp.worldChatOpen) {
    mp.worldChatUnread = 0;
    if (!mp.worldChatMessages.length) mp.joinWorldChat();
    scrollToBottom();
  }
}

function formatClock(iso) {
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

async function handleSend(customText = null, invite = null) {
  const txt = String(customText ?? inputText.value).trim();
  if (!txt || sending.value) return;
  sending.value = true;
  errMsg.value = '';
  try {
    const res = await mp.sendWorldChat(txt, invite);
    if (!res?.ok) {
      errMsg.value = res?.error || 'Không gửi được tin nhắn.';
    } else if (customText === null) {
      inputText.value = '';
    }
  } finally {
    sending.value = false;
  }
}

function shareCurrentWorldInvite() {
  const w = mp.activeWorld;
  if (!w?.id) return;
  const num = String(w.worldNumber || 1).padStart(2, '0');
  const txt = w.mode === 'FRIENDS_PRIVATE' && w.inviteCode
    ? `Mời anh em vào Map #${num} (Phòng Bạn Bè · Mã: ${w.inviteCode}) chiến chung nhé! ⚔️`
    : `Mình đang đánh ở Map #${num} (${w.mode === 'SOLO_BOT' ? 'Đấu Luyện' : 'Tranh Bá'}), ai vào cùng không? ⚔️`;
  handleSend(txt, {
    kind: 'WORLD_JOIN',
    worldId: w.id,
    worldNumber: w.worldNumber,
    inviteCode: w.inviteCode || null,
    label: `Vào Map #${num}`,
  });
}

async function handleAcceptInvite(inv) {
  if (!inv?.worldId || joiningInviteId.value) return;
  joiningInviteId.value = inv.worldId;
  try {
    emit('join-world', inv);
    mp.worldChatOpen = false;
  } finally {
    setTimeout(() => { joiningInviteId.value = ''; }, 700);
  }
}

watch(() => mp.worldChatMessages.length, () => {
  if (mp.worldChatOpen) scrollToBottom();
});

watch(() => mp.connected, (ok) => {
  if (ok && !mp.worldChatMessages.length) {
    mp.joinWorldChat();
  }
});

onMounted(() => {
  if (mp.connected) mp.joinWorldChat();
});
</script>

<template>
  <div class="wchat-root">
    <!-- Nút nổi siêu gọn khi thu lại (0 tốn DOM/FPS) -->
    <button
      v-if="!mp.worldChatOpen"
      type="button"
      class="wchat-fab"
      title="Mở Kênh Chat Thế Giới"
      @click="toggleOpen"
    >
      <MessageCircle :size="18" />
      <span>Kênh Thế Giới</span>
      <em v-if="mp.worldChatUnread > 0" class="wchat-unread">{{ mp.worldChatUnread }}</em>
    </button>

    <!-- Khung Chat Thế Giới tinh tế, không blur nặng -->
    <Transition name="modal-pop">
      <section v-if="mp.worldChatOpen" class="wchat-drawer panel" aria-label="Kênh Chat Thế Giới">
        <header class="wchat-head">
          <div class="wchat-title">
            <span class="wchat-dot" :class="{ on: mp.connected }" />
            <b>Kênh Thế Giới</b>
            <small>{{ mp.connected ? 'Trực tuyến' : 'Đang nối lại' }}</small>
          </div>
          <div class="wchat-head-acts">
            <button
              v-if="mp.activeWorld?.id && mp.activeWorld.status === 'ACTIVE'"
              type="button"
              class="wchat-invite-btn"
              title="Rủ người chơi vào Map bạn đang mở"
              @click="shareCurrentWorldInvite"
            >
              📣 Rủ Map #{{ String(mp.activeWorld.worldNumber || 1).padStart(2, '0') }}
            </button>
            <button type="button" class="wchat-close" title="Thu gọn" @click="toggleOpen">
              <X :size="16" />
            </button>
          </div>
        </header>

        <div ref="listEl" class="wchat-list">
          <div v-if="!mp.worldChatMessages.length" class="wchat-empty">
            Chưa có tin nhắn nào — hãy chào anh em một câu nhé!
          </div>
          <article
            v-for="m in mp.worldChatMessages"
            :key="m.id"
            class="wchat-msg"
            :class="{ mine: m.userId === auth.user?.id }"
          >
            <div class="wchat-meta">
              <b>{{ m.rankIcon || '⚔️' }} {{ m.displayName }}</b>
              <small>{{ formatClock(m.createdAt) }}</small>
            </div>
            <p>{{ m.text }}</p>
            <button
              v-if="m.invite?.kind === 'WORLD_JOIN' && m.invite?.worldId"
              type="button"
              class="wchat-join-card"
              :disabled="joiningInviteId === m.invite.worldId"
              @click="handleAcceptInvite(m.invite)"
            >
              <Swords :size="13" />
              <span>{{ joiningInviteId === m.invite.worldId ? 'Đang vào...' : (m.invite.label || 'Vào Map Chung') }}</span>
            </button>
          </article>
        </div>

        <div class="wchat-quick">
          <button
            v-for="q in QUICK_CHIPS"
            :key="q"
            type="button"
            class="wchat-chip"
            :disabled="sending"
            @click="handleSend(q)"
          >
            {{ q }}
          </button>
        </div>

        <small v-if="errMsg" class="wchat-err">{{ errMsg }}</small>

        <form class="wchat-form" @submit.prevent="handleSend()">
          <input
            v-model="inputText"
            type="text"
            maxlength="220"
            placeholder="Nhắn kênh thế giới hoặc rủ chơi..."
          />
          <button type="submit" class="wchat-send" :disabled="sending || !inputText.trim()">
            <Send :size="15" />
          </button>
        </form>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.wchat-root {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 260;
}

.wchat-fab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 15px;
  border-radius: 3px 12px 3px 12px;
  border: 1.5px solid var(--gold, #e6b85c);
  background: linear-gradient(120deg, #1b5c4e, #1d3c6e);
  color: #fff6de;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.5);
  transition: transform 160ms ease, filter 160ms ease;
}
.wchat-fab:hover {
  transform: translateY(-2px);
  filter: brightness(1.1);
}
.wchat-unread {
  font-style: normal;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 99px;
  background: #d13f30;
  color: #fff;
  font-size: 11px;
  font-weight: 900;
  display: inline-grid;
  place-items: center;
}

.wchat-drawer {
  width: min(350px, calc(100vw - 24px));
  height: min(430px, calc(100dvh - 88px));
  display: grid;
  grid-template-rows: auto 1fr auto auto auto;
  padding: 12px;
  gap: 8px;
  background: var(--modal-surface, #141925);
  border: 1.5px solid var(--gold, #e6b85c);
  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.68);
}

.wchat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}
.wchat-title {
  display: flex;
  align-items: center;
  gap: 7px;
}
.wchat-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #de564a;
}
.wchat-dot.on {
  background: #4ade80;
}
.wchat-title b {
  font-family: var(--font-display);
  font-size: 15px;
  color: var(--gold-light);
}
.wchat-title small {
  font-size: 10.5px;
  color: var(--muted);
}

.wchat-head-acts {
  display: flex;
  align-items: center;
  gap: 6px;
}
.wchat-invite-btn {
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid rgba(230, 184, 92, 0.55);
  background: linear-gradient(120deg, rgba(196, 62, 38, 0.45), rgba(212, 146, 38, 0.4));
  color: #fff6de;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
}
.wchat-invite-btn:hover {
  filter: brightness(1.12);
}
.wchat-close {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.04);
  color: var(--muted);
  display: grid;
  place-items: center;
  cursor: pointer;
}
.wchat-close:hover {
  color: #fff;
  border-color: var(--gold);
}

.wchat-list {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-right: 3px;
}
.wchat-empty {
  margin: auto;
  font-size: 12px;
  color: var(--muted);
  text-align: center;
}
.wchat-msg {
  padding: 7px 10px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(224, 188, 114, 0.14);
  display: grid;
  gap: 3px;
}
.wchat-msg.mine {
  background: rgba(230, 184, 92, 0.12);
  border-color: rgba(230, 184, 92, 0.4);
}
.wchat-meta {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
}
.wchat-meta b {
  color: var(--gold-light);
}
.wchat-meta small {
  color: var(--muted);
  font-size: 10px;
}
.wchat-msg p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.4;
  color: var(--ink);
  word-break: break-word;
}
.wchat-join-card {
  margin-top: 3px;
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid rgba(132, 240, 202, 0.65);
  background: linear-gradient(120deg, #1b6656, #2864b8);
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
}
.wchat-join-card:hover {
  filter: brightness(1.1);
}

.wchat-quick {
  display: flex;
  gap: 5px;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 2px;
}
.wchat-quick::-webkit-scrollbar { display: none; }
.wchat-chip {
  flex: 0 0 auto;
  padding: 4px 9px;
  border-radius: 99px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.04);
  color: #dfd2b8;
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}
.wchat-chip:hover {
  border-color: var(--gold);
  color: var(--gold-light);
}

.wchat-err {
  color: #f6b7b2;
  font-size: 11px;
}

.wchat-form {
  display: flex;
  gap: 6px;
}
.wchat-form input {
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: rgba(8, 11, 18, 0.72);
  color: var(--ink);
  font-size: 12.5px;
}
.wchat-form input:focus-visible {
  border-color: var(--gold);
  outline: 0;
}
.wchat-send {
  width: 38px;
  height: 36px;
  border-radius: 8px;
  border: 1px solid var(--gold);
  background: linear-gradient(120deg, #c93b2b, #d48224);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.wchat-send:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
