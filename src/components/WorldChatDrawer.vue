<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import {
  Check,
  Globe,
  Languages,
  LogOut,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Minimize2,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Swords,
  Undo2,
  UserPlus,
  Users,
  X,
} from '@lucide/vue';
import api from '../api/axios.js';
import { useAuthStore } from '../stores/auth.store.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';

const emit = defineEmits(['join-world']);
const auth = useAuthStore();
const mp = useMultiplayerStore();

const BOT_FRIENDS_KEY = 'tld_chat_bot_friends_v1';

// ====== TRẠNG THÁI CHUNG KHUNG CHAT ======
const activeTab = ref('WORLD'); // 'WORLD' | 'DM' | 'GROUP' | 'FRIENDS'
const isExpanded = ref(false);
const targetLang = ref('vi');
const inputText = ref('');
const sending = ref(false);
const errMsg = ref('');
const toastMsg = ref('');
const inputEl = ref(null);
const listEl = ref(null);
const joiningInviteId = ref('');
const replyingTo = ref(null); // { id, userId, displayName, text }
const showRecruitMenu = ref(false);
const reactPickerMsgId = ref('');
const REACTION_EMOJIS = ['👍', '😂', '🔥', '❤️', '😮'];
const RECALL_LIMIT_MS = 120000; // 2 phút

// ====== DỊCH TIN NHẮN (INLINE PER-MESSAGE) ======
const translations = ref({}); // msgId -> { text, loading, hidden, targetLang, detectedLang }

// ====== MENU TƯƠNG TÁC KHI BẤM VÀO TÊN NGƯỜI CHƠI ======
const selectedPerson = ref(null); // { userId, displayName, rankIcon }

// ====== NHẮN RIÊNG (DM) ======
const activeDmPeer = ref(null); // { id, displayName, rankIcon, isBot }

// ====== NHÓM CHAT (GROUP) ======
const activeGroupId = ref('');
const showCreateGroup = ref(false);
const newGroupName = ref('');
const joinGroupCode = ref('');
const showGroupSettings = ref(false);
const editGroupName = ref('');
const editGroupIcon = ref('👥');
const editGroupAvatarUrl = ref(null);
const confirmDeleteGroup = ref(false);
const GROUP_ICON_CHOICES = ['👥', '⚔️', '👑', '🐉', '🔥', '🛡️', '🏯', '🐎', '🏹', '🌙', '🌸', '🔮'];
const selectedInviteIds = ref([]);

// ====== BẠN BÈ (API + CHAT BOT FRIENDS) ======
const friendsLoading = ref(false);
const realFriends = ref([]);
const incomingRequests = ref([]);
const searchQuery = ref('');
const searchResults = ref([]);
const searching = ref(false);
const localBotFriends = ref(loadBotFriends());

function loadBotFriends() {
  try {
    const raw = JSON.parse(localStorage.getItem(BOT_FRIENDS_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveBotFriends(list) {
  localBotFriends.value = list;
  try {
    localStorage.setItem(BOT_FRIENDS_KEY, JSON.stringify(list));
  } catch { /* ignore */ }
}

const QUICK_CHIPS = [
  'Ai rảnh làm ván Tranh Bá không?',
  'Cần tìm đồng minh lập nhóm đánh hội đồng!',
  'Có ai solo 1v1 giải trí không? ⚔️',
  'Xin kết bạn giao lưu anh em ơi 🤝',
];

const LANG_OPTIONS = [
  { code: 'vi', label: '🇻🇳 VI' },
  { code: 'en', label: '🇬🇧 EN' },
  { code: 'ja', label: '🇯🇵 JA' },
  { code: 'ko', label: '🇰🇷 KO' },
  { code: 'zh', label: '🇨🇳 ZH' },
  { code: 'th', label: '🇹🇭 TH' },
  { code: 'es', label: '🇪🇸 ES' },
  { code: 'fr', label: '🇫🇷 FR' },
  { code: 'ru', label: '🇷🇺 RU' },
  { code: 'id', label: '🇮🇩 ID' },
  { code: 'pt', label: '🇧🇷 PT' },
];

const LANG_FLAG = {
  vi: '🇻🇳',
  en: '🇬🇧',
  ja: '🇯🇵',
  ko: '🇰🇷',
  zh: '🇨🇳',
  th: '🇹🇭',
  es: '🇪🇸',
  fr: '🇫🇷',
  ru: '🇷🇺',
  id: '🇮🇩',
  pt: '🇧🇷',
};

const totalUnread = computed(() =>
  Math.min(99, (mp.worldChatUnread || 0) + (mp.dmUnread || 0) + (mp.groupUnread || 0)),
);

function formatPresence(isOnline, lastSeen) {
  if (isOnline) return 'Trực tuyến';
  if (!lastSeen) return 'Ngoại tuyến';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(lastSeen).getTime()) / 1000));
  if (diffSec < 60) return 'Offline vừa xong';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Offline ${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Offline ${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return `Offline ${days} ngày trước`;
}

function getPresenceForUser(uid) {
  if (!uid) return { isOnline: false, lastSeen: null };
  const f = allFriends.value.find((item) => item.userId === uid);
  if (f) return { isOnline: Boolean(f.isOnline), lastSeen: f.lastSeen || null };
  const b = (mp.worldChatBots || []).find((item) => item.userId === uid);
  if (b) return { isOnline: Boolean(b.isOnline), lastSeen: b.lastSeen || null };
  return { isOnline: true, lastSeen: null };
}

const allFriends = computed(() => {
  const seen = new Set();
  const merged = [];
  for (const f of realFriends.value) {
    if (!f?.userId || seen.has(f.userId)) continue;
    seen.add(f.userId);
    merged.push({
      userId: f.userId,
      displayName: f.displayName || f.username,
      rankIcon: f.rankIcon || '⚔️',
      isOnline: Boolean(f.isOnline),
      lastSeen: f.lastSeen || null,
      isBot: Boolean(f.isBot),
      isVirtualBot: false,
    });
  }
  for (const b of localBotFriends.value) {
    if (!b?.userId || seen.has(b.userId)) continue;
    seen.add(b.userId);
    const liveBot = (mp.worldChatBots || []).find((item) => item.userId === b.userId);
    merged.push({
      userId: b.userId,
      displayName: b.displayName,
      rankIcon: b.rankIcon || '⚔️',
      isOnline: liveBot ? Boolean(liveBot.isOnline) : true,
      lastSeen: liveBot?.lastSeen || null,
      isBot: true,
      isVirtualBot: true,
    });
  }
  // Xếp bạn bè đang Online lên trước
  merged.sort((a, b) => Number(b.isOnline) - Number(a.isOnline));
  return merged;
});

const activeDmMessages = computed(() => {
  if (!activeDmPeer.value?.id) return [];
  return mp.dmMessagesByPeer[activeDmPeer.value.id] || [];
});

const activeGroup = computed(() =>
  mp.chatGroups.find((g) => g.id === activeGroupId.value) || null,
);

const activeGroupMessages = computed(() => {
  if (!activeGroupId.value) return [];
  return mp.groupMessagesById[activeGroupId.value] || [];
});

// CHỈ hiển thị người ĐÃ KẾT BẠN khi chọn thành viên tạo nhóm (đúng logic xã hội!)
const inviteCandidateList = computed(() => allFriends.value.slice(0, 40));

function showToast(msg) {
  toastMsg.value = msg;
  setTimeout(() => {
    if (toastMsg.value === msg) toastMsg.value = '';
  }, 2600);
}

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
    if (activeTab.value === 'DM') mp.dmUnread = 0;
    if (activeTab.value === 'GROUP') mp.groupUnread = 0;
    if (!mp.worldChatMessages.length) mp.joinWorldChat();
    loadFriends();
    scrollToBottom();
  } else {
    selectedPerson.value = null;
  }
}

function switchTab(tab) {
  activeTab.value = tab;
  selectedPerson.value = null;
  replyingTo.value = null;
  errMsg.value = '';
  if (tab === 'WORLD') mp.worldChatUnread = 0;
  if (tab === 'DM') {
    mp.dmUnread = 0;
    if (!activeDmPeer.value && mp.dmThreads.length) {
      openDmWith(mp.dmThreads[0].peer);
    }
  }
  if (tab === 'GROUP') {
    mp.groupUnread = 0;
    if (!activeGroupId.value && mp.chatGroups.length) {
      selectGroup(mp.chatGroups[0].id);
    }
  }
  if (tab === 'FRIENDS') {
    loadFriends();
  }
  scrollToBottom();
}

function formatClock(iso) {
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

// ====== DỊCH TIN NHẮN ======
async function handleTranslate(msg) {
  if (!msg?.id || !msg?.text) return;
  const current = translations.value[msg.id];
  if (current && !current.loading && current.targetLang === targetLang.value) {
    translations.value[msg.id] = { ...current, hidden: !current.hidden };
    return;
  }
  translations.value[msg.id] = { loading: true, hidden: false, text: '', targetLang: targetLang.value };
  const res = await mp.translateChatText(msg.text, targetLang.value);
  if (res?.ok) {
    translations.value[msg.id] = {
      loading: false,
      hidden: false,
      text: res.translatedText,
      targetLang: targetLang.value,
      detectedLang: res.detectedLang || msg.lang || 'auto',
    };
  } else {
    translations.value[msg.id] = {
      loading: false,
      hidden: false,
      error: res?.error || 'Không dịch được.',
      targetLang: targetLang.value,
    };
  }
}

// ====== BẠN BÈ ======
async function loadFriends() {
  if (friendsLoading.value) return;
  friendsLoading.value = true;
  try {
    const { data } = await api.get('/friends');
    realFriends.value = Array.isArray(data?.friends) ? data.friends : [];
    incomingRequests.value = Array.isArray(data?.incomingRequests) ? data.incomingRequests : [];
  } catch { /* ignore */ } finally {
    friendsLoading.value = false;
  }
}

async function handleSearchPlayers() {
  const q = searchQuery.value.trim();
  searching.value = true;
  try {
    const { data } = await api.get('/friends/search', { params: { q, limit: 12 } });
    searchResults.value = Array.isArray(data?.results) ? data.results : [];
  } catch {
    searchResults.value = [];
  } finally {
    searching.value = false;
  }
}

function isAlreadyFriend(userId) {
  return allFriends.value.some((f) => f.userId === userId);
}

async function handleAddFriend(person) {
  const uid = person?.userId || person?.id;
  if (!uid || uid === auth.user?.id || uid === 'system') return;
  selectedPerson.value = null;

  // Nếu là AI Persona của Kênh Thế Giới -> kết bạn ngay để nhắn riêng & kéo vào nhóm
  const isChatBot = String(uid).startsWith('u_') || (mp.worldChatBots || []).some((b) => b.userId === uid);
  if (isChatBot) {
    if (!localBotFriends.value.some((b) => b.userId === uid)) {
      saveBotFriends([
        { userId: uid, displayName: person.displayName || 'Lãnh Chúa', rankIcon: person.rankIcon || '⚔️' },
        ...localBotFriends.value,
      ]);
    }
    showToast(`Đã kết bạn với ${person.displayName}!`);
    return;
  }

  try {
    const { data } = await api.post('/friends/request', { targetUserId: uid });
    showToast(data?.message || `Đã gửi lời mời kết bạn tới ${person.displayName}!`);
    loadFriends();
    if (searchResults.value.length) handleSearchPlayers();
  } catch (err) {
    errMsg.value = err?.response?.data?.message || 'Không gửi được lời mời kết bạn.';
  }
}

async function respondFriendRequest(friendshipId, action) {
  try {
    await api.post(`/friends/${friendshipId}/respond`, { action });
    showToast(action === 'accept' ? 'Đã chấp nhận kết bạn!' : 'Đã từ chối lời mời.');
    loadFriends();
  } catch {
    errMsg.value = 'Không thể xử lý lời mời kết bạn.';
  }
}

// ====== TƯƠNG TÁC NGƯỜI CHƠI TRÊN CHAT ======
function openPersonMenu(msg) {
  const uid = msg.userId || msg.fromUserId;
  if (!uid || uid === auth.user?.id || uid === 'system') return;
  if (selectedPerson.value?.userId === uid) {
    selectedPerson.value = null;
    return;
  }
  selectedPerson.value = {
    userId: uid,
    displayName: msg.displayName || msg.fromName || 'Lãnh Chúa',
    rankIcon: msg.rankIcon || msg.fromIcon || '⚔️',
  };
}

async function openDmWith(person) {
  const pid = person?.id || person?.userId;
  if (!pid || pid === auth.user?.id) return;
  selectedPerson.value = null;
  activeDmPeer.value = {
    id: pid,
    displayName: person.displayName || person.username || 'Lãnh Chúa',
    rankIcon: person.rankIcon || '⚔️',
    isBot: Boolean(person.isBot || String(pid).startsWith('u_')),
  };
  activeTab.value = 'DM';
  mp.dmUnread = 0;
  const thread = mp.dmThreads.find((t) => t.peer?.id === pid);
  if (thread) thread.unread = 0;
  await mp.fetchDmHistory(pid);
  scrollToBottom();
}

// ====== NHÓM CHAT ======
async function selectGroup(groupId) {
  activeGroupId.value = groupId;
  showCreateGroup.value = false;
  showGroupSettings.value = false;
  confirmDeleteGroup.value = false;
  await mp.fetchGroupHistory(groupId);
  scrollToBottom();
}

function toggleInvitePick(uid) {
  const idx = selectedInviteIds.value.indexOf(uid);
  if (idx >= 0) selectedInviteIds.value.splice(idx, 1);
  else selectedInviteIds.value.push(uid);
}

async function handleCreateGroup() {
  const members = inviteCandidateList.value.filter((c) => selectedInviteIds.value.includes(c.userId));
  let name = newGroupName.value.trim();
  // Nếu người dùng quên nhập tên nhóm -> tự đặt tên gọn đẹp theo thành viên đã chọn để lập nhóm luôn không bị chặn!
  if (name.length < 2) {
    if (members.length) {
      name = `Hội ${members.slice(0, 2).map((m) => m.displayName).join(' & ')}`.slice(0, 44);
    } else {
      name = `Nhóm của ${auth.user?.displayName || auth.user?.username || 'Lãnh Chúa'}`.slice(0, 44);
    }
  }
  errMsg.value = '';
  const res = await mp.createChatGroup({ name, initialMembers: members });
  if (!res?.ok) {
    errMsg.value = res?.error || 'Không tạo được nhóm.';
    return;
  }
  newGroupName.value = '';
  selectedInviteIds.value = [];
  showCreateGroup.value = false;
  if (res.group?.id) {
    await selectGroup(res.group.id);
    showToast(`Đã lập nhóm "${res.group.name}" (Mã: ${res.group.code})`);
  }
}

async function handleJoinGroup() {
  const code = joinGroupCode.value.trim().toUpperCase();
  if (!code) return;
  errMsg.value = '';
  const res = await mp.joinChatGroup(code);
  if (!res?.ok) {
    errMsg.value = res?.error || 'Không tìm thấy mã nhóm.';
    return;
  }
  joinGroupCode.value = '';
  if (res.group?.id) {
    await selectGroup(res.group.id);
    showToast(`Đã tham gia nhóm "${res.group.name}"!`);
  }
}

async function handleInvitePersonToActiveGroup(person) {
  selectedPerson.value = null;
  if (!mp.chatGroups.length) {
    // Tạo nhanh nhóm với người đó
    const res = await mp.createChatGroup({
      name: `Hội Chiến ${person.displayName}`,
      initialMembers: [person],
    });
    if (res?.ok && res.group?.id) {
      activeTab.value = 'GROUP';
      await selectGroup(res.group.id);
      showToast(`Đã tạo nhóm cùng ${person.displayName}!`);
    }
    return;
  }
  const targetGroupId = activeGroupId.value || mp.chatGroups[0].id;
  const res = await mp.inviteToChatGroup({
    groupId: targetGroupId,
    targetId: person.userId || person.id,
    targetName: person.displayName,
    targetIcon: person.rankIcon || '⚔️',
  });
  if (res?.ok) {
    activeTab.value = 'GROUP';
    await selectGroup(targetGroupId);
    showToast(`Đã mời ${person.displayName} vào nhóm!`);
  }
}

async function handleLeaveGroup() {
  if (!activeGroupId.value) return;
  const gid = activeGroupId.value;
  await mp.leaveChatGroup(gid);
  showGroupSettings.value = false;
  activeGroupId.value = mp.chatGroups[0]?.id || '';
  showToast('Đã rời nhóm chat.');
}

function toggleGroupSettings() {
  if (!activeGroup.value) return;
  showGroupSettings.value = !showGroupSettings.value;
  confirmDeleteGroup.value = false;
  if (showGroupSettings.value) {
    editGroupName.value = activeGroup.value.name || '';
    editGroupIcon.value = activeGroup.value.avatarIcon || '👥';
    editGroupAvatarUrl.value = activeGroup.value.avatarUrl || null;
  }
}

function handleGroupAvatarFile(e) {
  const file = e?.target?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const size = 96;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d');
      if (!g) return;
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      g.drawImage(img, sx, sy, side, side, 0, 0, size, size);
      const dataUrl = c.toDataURL('image/jpeg', 0.78);
      if (dataUrl.length > 30000) {
        editGroupAvatarUrl.value = c.toDataURL('image/jpeg', 0.55);
      } else {
        editGroupAvatarUrl.value = dataUrl;
      }
    };
    img.src = String(reader.result || '');
  };
  reader.readAsDataURL(file);
  e.target.value = '';
}

async function handleSaveGroupSettings() {
  if (!activeGroup.value) return;
  const res = await mp.updateChatGroup({
    groupId: activeGroup.value.id,
    name: editGroupName.value.trim(),
    avatarIcon: editGroupIcon.value,
    avatarUrl: editGroupAvatarUrl.value,
  });
  if (!res?.ok) {
    showToast(res?.error || 'Không thể lưu tùy chỉnh nhóm.');
    return;
  }
  showGroupSettings.value = false;
  showToast('Đã cập nhật thông tin nhóm!');
}

async function handleDeleteGroup() {
  if (!activeGroup.value) return;
  if (!confirmDeleteGroup.value) {
    confirmDeleteGroup.value = true;
    return;
  }
  const gid = activeGroup.value.id;
  const res = await mp.deleteChatGroup(gid);
  if (!res?.ok) {
    showToast(res?.error || 'Không thể giải tán nhóm.');
    return;
  }
  showGroupSettings.value = false;
  confirmDeleteGroup.value = false;
  activeGroupId.value = mp.chatGroups[0]?.id || '';
  showToast('Đã giải tán nhóm chat.');
}

function startReply(msg) {
  if (!msg?.id || !msg?.text || msg.recalled || msg.userId === 'system') return;
  replyingTo.value = {
    id: msg.id,
    userId: msg.userId || msg.fromUserId || null,
    displayName: msg.displayName || msg.fromName || 'Lãnh Chúa',
    text: String(msg.text).slice(0, 120),
  };
  nextTick(() => inputEl.value?.focus());
}

function canRecall(msg) {
  if (!msg?.id || msg.recalled || msg.userId === 'system') return false;
  const ownerId = msg.userId || msg.fromUserId;
  if (ownerId !== auth.user?.id) return false;
  const age = Date.now() - new Date(msg.createdAt || 0).getTime();
  return age >= 0 && age <= RECALL_LIMIT_MS;
}

function reactionEntries(msg) {
  if (!msg?.reactions || typeof msg.reactions !== 'object') return [];
  return Object.entries(msg.reactions)
    .filter(([, users]) => Array.isArray(users) && users.length > 0)
    .map(([emoji, users]) => ({
      emoji,
      count: users.length,
      mine: users.includes(auth.user?.id),
    }));
}

async function handleReact(scope, msg, emoji) {
  reactPickerMsgId.value = '';
  await mp.reactToChatMessage({
    scope,
    messageId: msg.id,
    emoji,
    peerId: scope === 'DM' ? activeDmPeer.value?.id : null,
    groupId: scope === 'GROUP' ? activeGroupId.value : null,
  });
}

async function handleRecall(scope, msg) {
  const res = await mp.recallChatMessage({
    scope,
    messageId: msg.id,
    peerId: scope === 'DM' ? activeDmPeer.value?.id : null,
    groupId: scope === 'GROUP' ? activeGroupId.value : null,
  });
  if (!res?.ok) {
    errMsg.value = res?.error || 'Không thể thu hồi tin nhắn.';
  } else {
    showToast('Đã thu hồi tin nhắn.');
  }
}

// ====== GỬI TIN NHẮN (WORLD / DM / GROUP) ======
async function handleSend(customText = null, invite = null) {
  const txt = String(customText ?? inputText.value).trim();
  if (!txt || sending.value) return;
  sending.value = true;
  errMsg.value = '';
  const quotePayload = customText === null && replyingTo.value ? { ...replyingTo.value } : null;
  try {
    let res = null;
    if (activeTab.value === 'WORLD') {
      res = await mp.sendWorldChat(txt, invite, quotePayload);
    } else if (activeTab.value === 'DM' && activeDmPeer.value?.id) {
      res = await mp.sendDmMessage({
        peerId: activeDmPeer.value.id,
        peerName: activeDmPeer.value.displayName,
        peerIcon: activeDmPeer.value.rankIcon,
        text: txt,
        invite,
        replyTo: quotePayload,
      });
    } else if (activeTab.value === 'GROUP' && activeGroupId.value) {
      res = await mp.sendGroupMessage({
        groupId: activeGroupId.value,
        text: txt,
        invite,
        replyTo: quotePayload,
      });
    }
    if (!res?.ok) {
      errMsg.value = res?.error || 'Không gửi được tin nhắn.';
    } else if (customText === null) {
      inputText.value = '';
      replyingTo.value = null;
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

function postRecruitCard(kind) {
  showRecruitMenu.value = false;
  const hostName = auth.user?.displayName || auth.user?.username || 'Lãnh Chúa';
  if (kind === 'RANK_2V2') {
    handleSend('[CHIÊU MỘ] Tìm đồng đội Đấu Rank 2v2, bấm Tham Gia Ngay để ghép chung nhé! 🔥', {
      kind: 'RECRUIT_RANK',
      rankMode: 'team',
      teamSize: 2,
      tierReq: 'Mọi hạng',
      slots: '1/2',
      hostName,
      label: 'Chiêu Mộ Đấu Rank 2v2',
    });
    return;
  }
  if (kind === 'RANK_1V1') {
    handleSend('[CHIÊU MỘ] Kèo Đấu Rank 1v1 so trình, ai dám nhận chiến thư không? ⚔️', {
      kind: 'RECRUIT_RANK',
      rankMode: 'solo',
      teamSize: 1,
      tierReq: 'Mọi hạng',
      slots: '1/2',
      hostName,
      label: 'Chiêu Mộ Đấu Rank 1v1',
    });
    return;
  }
  if (kind === 'NEW_WORLD') {
    handleSend('[CHIÊU MỘ] Lập Map Tranh Bá 22 Vùng Mới (công bằng từ 0%), anh em vào chiến từ đầu nào! 🗺️', {
      kind: 'RECRUIT_NEW_WORLD',
      maxPlayers: 6,
      slots: '1/6',
      hostName,
      label: 'Chiêu Mộ Map 22 Vùng Mới (0%)',
    });
    return;
  }
  shareCurrentWorldInvite();
}

async function handleAcceptInvite(inv) {
  if (!inv?.kind || joiningInviteId.value) return;
  const key = inv.worldId || inv.roomCode || inv.kind;
  joiningInviteId.value = key;
  try {
    emit('join-world', inv);
    mp.worldChatOpen = false;
  } finally {
    setTimeout(() => { joiningInviteId.value = ''; }, 700);
  }
}

watch(
  () => [
    mp.worldChatMessages.length,
    activeDmMessages.value.length,
    activeGroupMessages.value.length,
  ],
  () => {
    if (mp.worldChatOpen) scrollToBottom();
  },
);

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
    <!-- Nút nổi siêu gọn khi thu lại -->
    <button
      v-if="!mp.worldChatOpen"
      type="button"
      class="wchat-fab"
      title="Mở Trung Tâm Chat & Bạn Bè"
      @click="toggleOpen"
    >
      <MessageCircle :size="18" />
      <span>Chat · Bạn Bè</span>
      <em v-if="totalUnread > 0" class="wchat-unread">{{ totalUnread }}</em>
    </button>

    <!-- Khung Social Chat Hub mở rộng (Thế Giới · Nhắn Riêng · Nhóm · Bạn Bè · Dịch) -->
    <Transition name="modal-pop">
      <section
        v-if="mp.worldChatOpen"
        class="wchat-drawer panel"
        :class="{ expanded: isExpanded }"
        aria-label="Trung Tâm Chat & Kết Bạn"
      >
        <!-- HEADER -->
        <header class="wchat-head">
          <div class="wchat-title">
            <span class="wchat-dot" :class="{ on: mp.connected }" />
            <b>Giao Lưu Thiên Hạ</b>
            <small>{{ mp.connected ? 'Trực tuyến' : 'Đang nối lại' }}</small>
          </div>
          <div class="wchat-head-acts">
            <label class="wchat-lang-box" title="Chọn ngôn ngữ đích để dịch tin nhắn">
              <Languages :size="13" />
              <select v-model="targetLang" aria-label="Ngôn ngữ dịch">
                <option v-for="l in LANG_OPTIONS" :key="l.code" :value="l.code">{{ l.label }}</option>
              </select>
            </label>
            <button
              v-if="activeTab !== 'FRIENDS'"
              type="button"
              class="wchat-invite-btn"
              title="Đăng thẻ Chiêu Mộ (Đấu Rank / Map 22 Vùng Mới)"
              @click="showRecruitMenu = !showRecruitMenu"
            >
              📣 Chiêu Mộ
            </button>
            <button
              type="button"
              class="wchat-icon-btn"
              :title="isExpanded ? 'Thu nhỏ khung chat' : 'Phóng to khung chat'"
              @click="isExpanded = !isExpanded"
            >
              <Minimize2 v-if="isExpanded" :size="15" />
              <Maximize2 v-else :size="15" />
            </button>
            <button type="button" class="wchat-icon-btn" title="Đóng" @click="toggleOpen">
              <X :size="16" />
            </button>
          </div>
        </header>

        <!-- 4 TAB CHÍNH -->
        <nav class="wchat-tabs" aria-label="Kênh trò chuyện">
          <button
            type="button"
            class="wchat-tab tab-world"
            :class="{ active: activeTab === 'WORLD' }"
            @click="switchTab('WORLD')"
          >
            <Globe :size="14" />
            <span>Thế Giới</span>
            <em v-if="mp.worldChatUnread > 0">{{ mp.worldChatUnread }}</em>
          </button>
          <button
            type="button"
            class="wchat-tab tab-dm"
            :class="{ active: activeTab === 'DM' }"
            @click="switchTab('DM')"
          >
            <MessageSquare :size="14" />
            <span>Nhắn Riêng</span>
            <em v-if="mp.dmUnread > 0">{{ mp.dmUnread }}</em>
          </button>
          <button
            type="button"
            class="wchat-tab tab-group"
            :class="{ active: activeTab === 'GROUP' }"
            @click="switchTab('GROUP')"
          >
            <Users :size="14" />
            <span>Nhóm ({{ mp.chatGroups.length }})</span>
            <em v-if="mp.groupUnread > 0">{{ mp.groupUnread }}</em>
          </button>
          <button
            type="button"
            class="wchat-tab tab-friends"
            :class="{ active: activeTab === 'FRIENDS' }"
            @click="switchTab('FRIENDS')"
          >
            <UserPlus :size="14" />
            <span>Bạn Bè</span>
            <em v-if="incomingRequests.length > 0">{{ incomingRequests.length }}</em>
          </button>
        </nav>

        <!-- TOAST THÔNG BÁO NHANH -->
        <div v-if="toastMsg" class="wchat-toast">{{ toastMsg }}</div>

        <!-- MENU ĐĂNG THẺ CHIÊU MỘ KIỂU LIÊN QUÂN -->
        <div v-if="showRecruitMenu && activeTab !== 'FRIENDS'" class="wchat-recruit-menu">
          <button type="button" class="wrm-btn rank" @click="postRecruitCard('RANK_2V2')">
            🔥 Chiêu Mộ Đấu Rank 2v2
          </button>
          <button type="button" class="wrm-btn rank" @click="postRecruitCard('RANK_1V1')">
            ⚔️ Chiêu Mộ Đấu Rank 1v1
          </button>
          <button type="button" class="wrm-btn world" @click="postRecruitCard('NEW_WORLD')">
            🗺️ Chiêu Mộ Map 22 Vùng Mới (0%)
          </button>
          <button
            v-if="mp.activeWorld?.id && mp.activeWorld.status === 'ACTIVE' && mp.activeWorld.mode === 'FRIENDS_PRIVATE'"
            type="button"
            class="wrm-btn priv"
            @click="postRecruitCard('CURRENT')"
          >
            🔒 Mời Phòng Bạn Bè #{{ String(mp.activeWorld.worldNumber || 1).padStart(2, '0') }}
          </button>
        </div>

        <!-- POPOVER TƯƠNG TÁC NHANH KHI BẤM VÀO TÊN NGƯỜI CHƠI -->
        <div v-if="selectedPerson" class="wchat-person-bar">
          <div class="wpb-info">
            <span class="wf-dot" :class="{ on: getPresenceForUser(selectedPerson.userId).isOnline }" />
            <b>{{ selectedPerson.rankIcon }} {{ selectedPerson.displayName }}</b>
            <small>
              {{ formatPresence(getPresenceForUser(selectedPerson.userId).isOnline, getPresenceForUser(selectedPerson.userId).lastSeen) }}
              {{ isAlreadyFriend(selectedPerson.userId) ? ' · Bạn bè' : '' }}
            </small>
          </div>
          <div class="wpb-acts">
            <button
              v-if="!isAlreadyFriend(selectedPerson.userId)"
              type="button"
              class="wpb-btn add"
              @click="handleAddFriend(selectedPerson)"
            >
              <UserPlus :size="13" /> Kết bạn
            </button>
            <button type="button" class="wpb-btn dm" @click="openDmWith(selectedPerson)">
              <MessageSquare :size="13" /> Nhắn riêng
            </button>
            <button type="button" class="wpb-btn grp" @click="handleInvitePersonToActiveGroup(selectedPerson)">
              <Users :size="13" /> Mời nhóm
            </button>
            <button type="button" class="wpb-close" @click="selectedPerson = null">
              <X :size="13" />
            </button>
          </div>
        </div>

        <!-- ==================== TAB 1: KÊNH THẾ GIỚI ==================== -->
        <template v-if="activeTab === 'WORLD'">
          <div ref="listEl" class="wchat-list">
            <div v-if="!mp.worldChatMessages.length" class="wchat-empty">
              Chưa có tin nhắn nào — bấm vào tên người chơi để kết bạn hoặc nhắn riêng!
            </div>
            <article
              v-for="m in mp.worldChatMessages"
              :key="m.id"
              class="wchat-msg"
              :class="{ mine: m.userId === auth.user?.id }"
              @dblclick="startReply(m)"
            >
              <div class="wchat-meta">
                <button
                  type="button"
                  class="wchat-author-btn"
                  :disabled="m.userId === auth.user?.id"
                  :title="m.userId === auth.user?.id ? 'Bạn' : 'Bấm để Kết bạn / Nhắn riêng / Mời nhóm'"
                  @click="openPersonMenu(m)"
                >
                  <span>{{ m.rankIcon || '⚔️' }} {{ m.displayName }}</span>
                  <span v-if="m.lang && m.lang !== targetLang" class="wchat-lang-tag">
                    {{ LANG_FLAG[m.lang] || m.lang.toUpperCase() }}
                  </span>
                </button>
                <div class="wchat-meta-right">
                  <template v-if="!m.recalled">
                    <button
                      type="button"
                      class="wchat-tr-btn"
                      title="Thả cảm xúc"
                      @click="reactPickerMsgId = reactPickerMsgId === m.id ? '' : m.id"
                    >
                      <Smile :size="11" />
                    </button>
                    <button
                      type="button"
                      class="wchat-tr-btn wchat-reply-btn"
                      title="Trả lời tin nhắn này (hoặc nhấp đúp)"
                      @click="startReply(m)"
                    >
                      <Reply :size="11" />
                      <span>Trả lời</span>
                    </button>
                    <button
                      type="button"
                      class="wchat-tr-btn"
                      :class="{ foreign: m.lang && m.lang !== targetLang }"
                      title="Dịch tin nhắn này"
                      @click="handleTranslate(m)"
                    >
                      <Languages :size="11" />
                      <span>{{ translations[m.id]?.loading ? '...' : (translations[m.id] && !translations[m.id].hidden ? 'Ẩn dịch' : 'Dịch') }}</span>
                    </button>
                    <button
                      v-if="canRecall(m)"
                      type="button"
                      class="wchat-tr-btn wchat-recall-btn"
                      title="Thu hồi tin nhắn (trong 2 phút)"
                      @click="handleRecall('WORLD', m)"
                    >
                      <Undo2 :size="11" />
                      <span>Thu hồi</span>
                    </button>
                  </template>
                  <small>{{ formatClock(m.createdAt) }}</small>
                </div>
              </div>
              <div v-if="reactPickerMsgId === m.id && !m.recalled" class="wchat-react-picker">
                <button v-for="em in REACTION_EMOJIS" :key="em" type="button" @click="handleReact('WORLD', m, em)">
                  {{ em }}
                </button>
              </div>
              <p v-if="m.recalled" class="wchat-recalled">Tin nhắn đã được thu hồi</p>
              <template v-else>
                <div v-if="m.replyTo" class="wchat-quote">
                  <b>↩ {{ m.replyTo.displayName }}</b>
                  <span>{{ m.replyTo.text }}</span>
                </div>
                <p>{{ m.text }}</p>
                <div v-if="translations[m.id] && !translations[m.id].hidden && !translations[m.id].loading" class="wchat-tr-box">
                  <span v-if="translations[m.id].error" class="wchat-tr-err">{{ translations[m.id].error }}</span>
                  <template v-else>
                    <small>🌐 Dịch ({{ targetLang.toUpperCase() }}):</small>
                    <span>{{ translations[m.id].text }}</span>
                  </template>
                </div>
                <div
                  v-if="m.invite && m.invite.kind"
                  class="wchat-recruit-card"
                  :class="m.invite.kind.toLowerCase()"
                >
                  <div class="wrc-info">
                    <span class="wrc-badge">
                      {{ m.invite.kind === 'RECRUIT_RANK' ? '🔥 CHIÊU MỘ ĐẤU RANK'
                        : m.invite.kind === 'RECRUIT_NEW_WORLD' ? '🗺️ MAP 22 VÙNG MỚI (0%)'
                          : m.invite.kind === 'RECRUIT_PK' ? '🏟️ CHIÊU MỘ PHÒNG PK'
                            : '⚔️ MỜI VÀO MAP' }}
                    </span>
                    <b>{{ m.invite.label || 'Tham Gia Trận Đấu' }}</b>
                    <small>
                      <template v-if="m.invite.slots">Chỗ: {{ m.invite.slots }}</template>
                      <template v-if="m.invite.tierReq"> · {{ m.invite.tierReq }}</template>
                      <template v-if="m.invite.roomCode"> · Mã: {{ m.invite.roomCode }}</template>
                      <template v-if="m.invite.kind === 'RECRUIT_NEW_WORLD'"> · Khởi đầu công bằng</template>
                    </small>
                  </div>
                  <button
                    type="button"
                    class="wrc-join-btn"
                    :disabled="Boolean(joiningInviteId)"
                    @click="handleAcceptInvite(m.invite)"
                  >
                    <Swords :size="13" />
                    <span>Tham Gia Ngay</span>
                  </button>
                </div>
                <div v-if="reactionEntries(m).length" class="wchat-reactions">
                  <button
                    v-for="r in reactionEntries(m)"
                    :key="r.emoji"
                    type="button"
                    class="wchat-react-pill"
                    :class="{ mine: r.mine }"
                    @click="handleReact('WORLD', m, r.emoji)"
                  >
                    {{ r.emoji }} <b>{{ r.count }}</b>
                  </button>
                </div>
              </template>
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
        </template>

        <!-- ==================== TAB 2: NHẮN RIÊNG (DM) ==================== -->
        <template v-else-if="activeTab === 'DM'">
          <div class="wchat-split">
            <aside class="wchat-sidebar">
              <div class="wsb-label">Hội thoại ({{ mp.dmThreads.length }})</div>
              <div v-if="!mp.dmThreads.length" class="wsb-empty">
                Bấm vào tên ai đó ở <b>Thế Giới</b> hoặc <b>Bạn Bè</b> để nhắn riêng!
              </div>
              <button
                v-for="th in mp.dmThreads"
                :key="th.threadId"
                type="button"
                class="wsb-item"
                :class="{ active: activeDmPeer?.id === th.peer?.id }"
                @click="openDmWith(th.peer)"
              >
                <span class="wsb-name">{{ th.peer?.rankIcon || '⚔️' }} {{ th.peer?.displayName }}</span>
                <small class="wsb-preview">{{ th.lastMessage?.text || 'Bắt đầu trò chuyện' }}</small>
                <em v-if="th.unread > 0" class="wsb-badge">{{ th.unread }}</em>
              </button>
            </aside>

            <div class="wchat-thread-pane">
              <div v-if="!activeDmPeer" class="wchat-empty">
                Chọn 1 người bạn bên trái (hoặc bấm vào tên bất kỳ trên Kênh Thế Giới) để nhắn tin riêng!
              </div>
              <template v-else>
                <div class="wtp-head">
                  <div class="wtp-peer-meta">
                    <span class="wf-dot" :class="{ on: getPresenceForUser(activeDmPeer.id).isOnline }" />
                    <div>
                      <b>{{ activeDmPeer.rankIcon }} {{ activeDmPeer.displayName }}</b>
                      <small class="wtp-sub">
                        {{ formatPresence(getPresenceForUser(activeDmPeer.id).isOnline, getPresenceForUser(activeDmPeer.id).lastSeen) }}
                      </small>
                    </div>
                  </div>
                  <button
                    v-if="!isAlreadyFriend(activeDmPeer.id)"
                    type="button"
                    class="wpb-btn add"
                    @click="handleAddFriend({ userId: activeDmPeer.id, displayName: activeDmPeer.displayName, rankIcon: activeDmPeer.rankIcon })"
                  >
                    <UserPlus :size="12" /> Kết bạn
                  </button>
                </div>
                <div ref="listEl" class="wchat-list">
                  <div v-if="!activeDmMessages.length" class="wchat-empty">
                    Gửi lời chào tới {{ activeDmPeer.displayName }} nào!
                  </div>
                  <article
                    v-for="m in activeDmMessages"
                    :key="m.id"
                    class="wchat-msg"
                    :class="{ mine: m.fromUserId === auth.user?.id }"
                    @dblclick="startReply(m)"
                  >
                    <div class="wchat-meta">
                      <b>{{ m.fromIcon || '⚔️' }} {{ m.fromName }}</b>
                      <div class="wchat-meta-right">
                        <template v-if="!m.recalled">
                          <button
                            type="button"
                            class="wchat-tr-btn"
                            title="Thả cảm xúc"
                            @click="reactPickerMsgId = reactPickerMsgId === m.id ? '' : m.id"
                          >
                            <Smile :size="11" />
                          </button>
                          <button
                            type="button"
                            class="wchat-tr-btn wchat-reply-btn"
                            title="Trả lời tin nhắn này"
                            @click="startReply(m)"
                          >
                            <Reply :size="11" />
                            <span>Trả lời</span>
                          </button>
                          <button
                            type="button"
                            class="wchat-tr-btn"
                            :class="{ foreign: m.lang && m.lang !== targetLang }"
                            @click="handleTranslate(m)"
                          >
                            <Languages :size="11" />
                            <span>{{ translations[m.id]?.loading ? '...' : (translations[m.id] && !translations[m.id].hidden ? 'Ẩn' : 'Dịch') }}</span>
                          </button>
                          <button
                            v-if="canRecall(m)"
                            type="button"
                            class="wchat-tr-btn wchat-recall-btn"
                            title="Thu hồi tin nhắn (trong 2 phút)"
                            @click="handleRecall('DM', m)"
                          >
                            <Undo2 :size="11" />
                          </button>
                        </template>
                        <small>{{ formatClock(m.createdAt) }}</small>
                      </div>
                    </div>
                    <div v-if="reactPickerMsgId === m.id && !m.recalled" class="wchat-react-picker">
                      <button v-for="em in REACTION_EMOJIS" :key="em" type="button" @click="handleReact('DM', m, em)">
                        {{ em }}
                      </button>
                    </div>
                    <p v-if="m.recalled" class="wchat-recalled">Tin nhắn đã được thu hồi</p>
                    <template v-else>
                      <div v-if="m.replyTo" class="wchat-quote">
                        <b>↩ {{ m.replyTo.displayName }}</b>
                        <span>{{ m.replyTo.text }}</span>
                      </div>
                      <p>{{ m.text }}</p>
                      <div v-if="translations[m.id] && !translations[m.id].hidden && !translations[m.id].loading" class="wchat-tr-box">
                        <span v-if="translations[m.id].error" class="wchat-tr-err">{{ translations[m.id].error }}</span>
                        <template v-else>
                          <small>🌐 Dịch:</small>
                          <span>{{ translations[m.id].text }}</span>
                        </template>
                      </div>
                      <div
                        v-if="m.invite && m.invite.kind"
                        class="wchat-recruit-card"
                        :class="m.invite.kind.toLowerCase()"
                      >
                        <div class="wrc-info">
                          <span class="wrc-badge">
                            {{ m.invite.kind === 'RECRUIT_RANK' ? '🔥 CHIÊU MỘ ĐẤU RANK'
                              : m.invite.kind === 'RECRUIT_NEW_WORLD' ? '🗺️ MAP 22 VÙNG MỚI (0%)'
                                : m.invite.kind === 'RECRUIT_PK' ? '🏟️ CHIÊU MỘ PHÒNG PK'
                                  : '⚔️ MỜI VÀO MAP' }}
                          </span>
                          <b>{{ m.invite.label || 'Tham Gia Trận Đấu' }}</b>
                          <small v-if="m.invite.slots || m.invite.roomCode">
                            {{ m.invite.slots ? `Chỗ: ${m.invite.slots}` : '' }}
                            {{ m.invite.roomCode ? ` · Mã: ${m.invite.roomCode}` : '' }}
                          </small>
                        </div>
                        <button
                          type="button"
                          class="wrc-join-btn"
                          :disabled="Boolean(joiningInviteId)"
                          @click="handleAcceptInvite(m.invite)"
                        >
                          <Swords :size="13" />
                          <span>Tham Gia Ngay</span>
                        </button>
                      </div>
                      <div v-if="reactionEntries(m).length" class="wchat-reactions">
                        <button
                          v-for="r in reactionEntries(m)"
                          :key="r.emoji"
                          type="button"
                          class="wchat-react-pill"
                          :class="{ mine: r.mine }"
                          @click="handleReact('DM', m, r.emoji)"
                        >
                          {{ r.emoji }} <b>{{ r.count }}</b>
                        </button>
                      </div>
                    </template>
                  </article>
                </div>
              </template>
            </div>
          </div>
        </template>

        <!-- ==================== TAB 3: NHÓM CHAT (GROUP) ==================== -->
        <template v-else-if="activeTab === 'GROUP'">
          <div class="wchat-split">
            <aside class="wchat-sidebar">
              <div class="wsb-actions">
                <button type="button" class="wsb-create-btn" @click="showCreateGroup = !showCreateGroup">
                  <Plus :size="13" /> Tạo nhóm
                </button>
              </div>
              <form class="wsb-join-form" @submit.prevent="handleJoinGroup">
                <input v-model="joinGroupCode" type="text" maxlength="10" placeholder="Mã nhóm (NH...)" />
                <button type="submit" :disabled="!joinGroupCode.trim()">Vào</button>
              </form>
              <div class="wsb-label">Nhóm của bạn ({{ mp.chatGroups.length }})</div>
              <div v-if="!mp.chatGroups.length" class="wsb-empty">Chưa có nhóm nào. Bấm "Tạo nhóm" nhé!</div>
              <button
                v-for="g in mp.chatGroups"
                :key="g.id"
                type="button"
                class="wsb-item"
                :class="{ active: activeGroupId === g.id && !showCreateGroup }"
                @click="selectGroup(g.id)"
              >
                <span class="wsb-name">
                  <img v-if="g.avatarUrl" :src="g.avatarUrl" alt="" class="wgrp-mini-ava" />
                  <span v-else>{{ g.avatarIcon || '👥' }}</span>
                  {{ g.name }}
                </span>
                <small class="wsb-preview">Mã: {{ g.code }} · {{ g.members?.length || 1 }} TV</small>
              </button>
            </aside>

            <div class="wchat-thread-pane">
              <!-- Form tạo nhóm mới -->
              <div v-if="showCreateGroup" class="wgrp-create">
                <h4>Tạo Nhóm Trò Chuyện Mới</h4>
                <input
                  v-model="newGroupName"
                  type="text"
                  maxlength="48"
                  placeholder="Đặt tên nhóm (VD: Hội Đánh Kinh Châu)..."
                  class="wgrp-input"
                />
                <div class="wgrp-pick-label">Chọn bạn bè đã kết bạn để mời ({{ selectedInviteIds.length }}/{{ inviteCandidateList.length }}):</div>
                <div v-if="!inviteCandidateList.length" class="wsb-empty">
                  Bạn chưa kết bạn với ai. Vẫn có thể bấm <b>Lập Nhóm Ngay</b> rồi gửi Mã nhóm, hoặc bấm vào tên người chơi ở <b>Thế Giới</b> để kết bạn trước!
                </div>
                <div v-else class="wgrp-pick-grid">
                  <button
                    v-for="c in inviteCandidateList"
                    :key="c.userId"
                    type="button"
                    class="wgrp-pick-chip"
                    :class="{ picked: selectedInviteIds.includes(c.userId) }"
                    @click="toggleInvitePick(c.userId)"
                  >
                    <span>{{ c.rankIcon }} {{ c.displayName }}</span>
                    <Check v-if="selectedInviteIds.includes(c.userId)" :size="12" />
                  </button>
                </div>
                <div class="wgrp-create-acts">
                  <button type="button" class="wpb-btn dm" @click="handleCreateGroup">
                    <Users :size="13" /> Lập Nhóm Ngay
                  </button>
                  <button type="button" class="wpb-close-txt" @click="showCreateGroup = false">Hủy</button>
                </div>
              </div>

              <!-- Khung chat nhóm đang mở -->
              <template v-else-if="activeGroup">
                <div class="wtp-head">
                  <div class="wgrp-head-left">
                    <img v-if="activeGroup.avatarUrl" :src="activeGroup.avatarUrl" alt="" class="wgrp-head-ava" />
                    <span v-else class="wgrp-head-ico">{{ activeGroup.avatarIcon || '👥' }}</span>
                    <div>
                      <b>{{ activeGroup.name }}</b>
                      <small class="wtp-sub">Mã mời: <code>{{ activeGroup.code }}</code> · {{ activeGroup.members?.length || 1 }} thành viên</small>
                    </div>
                  </div>
                  <div class="wgrp-head-acts">
                    <button
                      v-if="activeGroup.ownerId === auth.user?.id"
                      type="button"
                      class="wpb-edit-grp"
                      :class="{ active: showGroupSettings }"
                      title="Đổi tên, ảnh đại diện hoặc giải tán nhóm"
                      @click="toggleGroupSettings"
                    >
                      ⚙️ Tùy chỉnh
                    </button>
                    <button type="button" class="wpb-leave" title="Rời nhóm" @click="handleLeaveGroup">
                      <LogOut :size="12" /> Rời
                    </button>
                  </div>
                </div>

                <!-- Panel Tùy Chỉnh / Xóa Nhóm (chỉ chủ nhóm) -->
                <div v-if="showGroupSettings && activeGroup.ownerId === auth.user?.id" class="wgrp-settings-box">
                  <div class="wgs-row">
                    <label>Tên nhóm:</label>
                    <input v-model="editGroupName" type="text" maxlength="48" class="wgrp-input" placeholder="Nhập tên nhóm..." />
                  </div>
                  <div class="wgs-row">
                    <label>Biểu tượng hoặc ảnh nhóm:</label>
                    <div class="wgs-icons">
                      <button
                        v-for="ic in GROUP_ICON_CHOICES"
                        :key="ic"
                        type="button"
                        class="wgs-ico-btn"
                        :class="{ active: !editGroupAvatarUrl && editGroupIcon === ic }"
                        @click="editGroupIcon = ic; editGroupAvatarUrl = null"
                      >{{ ic }}</button>
                      <label class="wgs-upload-btn" title="Tải ảnh đại diện nhóm (tự nén nhẹ)">
                        📷 Tải ảnh
                        <input type="file" accept="image/*" hidden @change="handleGroupAvatarFile" />
                      </label>
                      <button v-if="editGroupAvatarUrl" type="button" class="wgs-clear-btn" @click="editGroupAvatarUrl = null">Gỡ ảnh</button>
                    </div>
                  </div>
                  <div class="wgs-foot">
                    <button type="button" class="wpb-btn dm" @click="handleSaveGroupSettings">Lưu thay đổi</button>
                    <button type="button" class="wpb-close-txt" @click="showGroupSettings = false">Đóng</button>
                    <button type="button" class="wgs-del-btn" @click="handleDeleteGroup">
                      {{ confirmDeleteGroup ? '⚠️ Bấm lại để xóa hẳn' : '🗑️ Xóa nhóm' }}
                    </button>
                  </div>
                </div>
                <div ref="listEl" class="wchat-list">
                  <article
                    v-for="m in activeGroupMessages"
                    :key="m.id"
                    class="wchat-msg"
                    :class="{ mine: m.userId === auth.user?.id, sys: m.userId === 'system' }"
                    @dblclick="startReply(m)"
                  >
                    <div class="wchat-meta">
                      <button
                        type="button"
                        class="wchat-author-btn"
                        :disabled="m.userId === auth.user?.id || m.userId === 'system'"
                        @click="openPersonMenu(m)"
                      >
                        {{ m.rankIcon || '⚔️' }} {{ m.displayName }}
                      </button>
                      <div class="wchat-meta-right">
                        <template v-if="m.userId !== 'system' && !m.recalled">
                          <button
                            type="button"
                            class="wchat-tr-btn"
                            title="Thả cảm xúc"
                            @click="reactPickerMsgId = reactPickerMsgId === m.id ? '' : m.id"
                          >
                            <Smile :size="11" />
                          </button>
                          <button
                            type="button"
                            class="wchat-tr-btn wchat-reply-btn"
                            title="Trả lời tin nhắn này"
                            @click="startReply(m)"
                          >
                            <Reply :size="11" />
                            <span>Trả lời</span>
                          </button>
                          <button
                            type="button"
                            class="wchat-tr-btn"
                            :class="{ foreign: m.lang && m.lang !== targetLang }"
                            @click="handleTranslate(m)"
                          >
                            <Languages :size="11" />
                            <span>{{ translations[m.id]?.loading ? '...' : (translations[m.id] && !translations[m.id].hidden ? 'Ẩn' : 'Dịch') }}</span>
                          </button>
                          <button
                            v-if="canRecall(m)"
                            type="button"
                            class="wchat-tr-btn wchat-recall-btn"
                            title="Thu hồi tin nhắn (trong 2 phút)"
                            @click="handleRecall('GROUP', m)"
                          >
                            <Undo2 :size="11" />
                          </button>
                        </template>
                        <small>{{ formatClock(m.createdAt) }}</small>
                      </div>
                    </div>
                    <div v-if="reactPickerMsgId === m.id && !m.recalled" class="wchat-react-picker">
                      <button v-for="em in REACTION_EMOJIS" :key="em" type="button" @click="handleReact('GROUP', m, em)">
                        {{ em }}
                      </button>
                    </div>
                    <p v-if="m.recalled" class="wchat-recalled">Tin nhắn đã được thu hồi</p>
                    <template v-else>
                      <div v-if="m.replyTo" class="wchat-quote">
                        <b>↩ {{ m.replyTo.displayName }}</b>
                        <span>{{ m.replyTo.text }}</span>
                      </div>
                      <p>{{ m.text }}</p>
                      <div v-if="translations[m.id] && !translations[m.id].hidden && !translations[m.id].loading" class="wchat-tr-box">
                        <span v-if="translations[m.id].error" class="wchat-tr-err">{{ translations[m.id].error }}</span>
                        <template v-else>
                          <small>🌐 Dịch:</small>
                          <span>{{ translations[m.id].text }}</span>
                        </template>
                      </div>
                      <div
                        v-if="m.invite && m.invite.kind"
                        class="wchat-recruit-card"
                        :class="m.invite.kind.toLowerCase()"
                      >
                        <div class="wrc-info">
                          <span class="wrc-badge">
                            {{ m.invite.kind === 'RECRUIT_RANK' ? '🔥 CHIÊU MỘ ĐẤU RANK'
                              : m.invite.kind === 'RECRUIT_NEW_WORLD' ? '🗺️ MAP 22 VÙNG MỚI (0%)'
                                : m.invite.kind === 'RECRUIT_PK' ? '🏟️ CHIÊU MỘ PHÒNG PK'
                                  : '⚔️ MỜI VÀO MAP' }}
                          </span>
                          <b>{{ m.invite.label || 'Tham Gia Trận Đấu' }}</b>
                          <small v-if="m.invite.slots || m.invite.roomCode">
                            {{ m.invite.slots ? `Chỗ: ${m.invite.slots}` : '' }}
                            {{ m.invite.roomCode ? ` · Mã: ${m.invite.roomCode}` : '' }}
                          </small>
                        </div>
                        <button
                          type="button"
                          class="wrc-join-btn"
                          :disabled="Boolean(joiningInviteId)"
                          @click="handleAcceptInvite(m.invite)"
                        >
                          <Swords :size="13" />
                          <span>Tham Gia Ngay</span>
                        </button>
                      </div>
                      <div v-if="reactionEntries(m).length" class="wchat-reactions">
                        <button
                          v-for="r in reactionEntries(m)"
                          :key="r.emoji"
                          type="button"
                          class="wchat-react-pill"
                          :class="{ mine: r.mine }"
                          @click="handleReact('GROUP', m, r.emoji)"
                        >
                          {{ r.emoji }} <b>{{ r.count }}</b>
                        </button>
                      </div>
                    </template>
                  </article>
                </div>
              </template>

              <div v-else class="wchat-empty">
                Tạo nhóm chat mới hoặc nhập mã nhóm (VD: <code>NH1A2B</code>) để bàn chiến thuật cùng anh em!
              </div>
            </div>
          </div>
        </template>

        <!-- ==================== TAB 4: BẠN BÈ & KẾT BẠN ==================== -->
        <template v-else-if="activeTab === 'FRIENDS'">
          <div class="wfriends-pane">
            <form class="wfriends-search" @submit.prevent="handleSearchPlayers">
              <Search :size="14" />
              <input v-model="searchQuery" type="text" placeholder="Tìm người chơi theo tên hoặc @username..." />
              <button type="submit" :disabled="searching">{{ searching ? '...' : 'Tìm' }}</button>
            </form>

            <!-- Kết quả tìm kiếm -->
            <div v-if="searchResults.length" class="wf-section">
              <div class="wf-sec-title">Kết quả tìm kiếm ({{ searchResults.length }})</div>
              <div v-for="u in searchResults" :key="u.userId" class="wf-row">
                <div class="wf-info">
                  <span class="wf-dot" :class="{ on: u.isOnline }" />
                  <b>{{ u.rankIcon || '⚔️' }} {{ u.displayName }}</b>
                  <small>@{{ u.username }}</small>
                </div>
                <div class="wf-acts">
                  <button
                    v-if="u.relation === 'none'"
                    type="button"
                    class="wpb-btn add"
                    @click="handleAddFriend(u)"
                  >
                    <UserPlus :size="12" /> Kết bạn
                  </button>
                  <span v-else-if="u.relation === 'pending_out'" class="wf-tag">Đã gửi</span>
                  <button type="button" class="wpb-btn dm" @click="openDmWith(u)">
                    <MessageSquare :size="12" /> Nhắn
                  </button>
                </div>
              </div>
            </div>

            <!-- Lời mời kết bạn đến -->
            <div v-if="incomingRequests.length" class="wf-section">
              <div class="wf-sec-title">Lời mời kết bạn ({{ incomingRequests.length }})</div>
              <div v-for="r in incomingRequests" :key="r.friendshipId" class="wf-row">
                <div class="wf-info">
                  <b>{{ r.rankIcon || '⚔️' }} {{ r.displayName }}</b>
                  <small>muốn kết bạn</small>
                </div>
                <div class="wf-acts">
                  <button type="button" class="wpb-btn add" @click="respondFriendRequest(r.friendshipId, 'accept')">
                    ✓ Đồng ý
                  </button>
                  <button type="button" class="wpb-leave" @click="respondFriendRequest(r.friendshipId, 'reject')">
                    ✕
                  </button>
                </div>
              </div>
            </div>

            <!-- Danh sách bạn bè hiện tại -->
            <div class="wf-section">
              <div class="wf-sec-title">Bạn bè của bạn ({{ allFriends.length }})</div>
              <div v-if="!allFriends.length" class="wchat-empty">
                Chưa có bạn bè nào. Tìm ở trên hoặc bấm vào tên bất kỳ người chơi nào trên Kênh Thế Giới để kết bạn!
              </div>
              <div v-for="f in allFriends" :key="f.userId" class="wf-row">
                <div class="wf-info">
                  <span class="wf-dot" :class="{ on: f.isOnline }" />
                  <b>{{ f.rankIcon }} {{ f.displayName }}</b>
                  <small>{{ formatPresence(f.isOnline, f.lastSeen) }}</small>
                </div>
                <div class="wf-acts">
                  <button type="button" class="wpb-btn dm" @click="openDmWith(f)">
                    <MessageSquare :size="12" /> Nhắn riêng
                  </button>
                  <button type="button" class="wpb-btn grp" @click="handleInvitePersonToActiveGroup(f)">
                    <Users :size="12" /> Mời nhóm
                  </button>
                </div>
              </div>
            </div>
          </div>
        </template>

        <!-- LỖI & FORM NHẬP TIN NHẮN (HIỆN Ở WORLD / DM / GROUP) -->
        <small v-if="errMsg" class="wchat-err">{{ errMsg }}</small>

        <!-- THANH XEM TRƯỚC TRẢ LỜI TIN NHẮN CỤ THỂ -->
        <div
          v-if="replyingTo && (activeTab === 'WORLD' || (activeTab === 'DM' && activeDmPeer) || (activeTab === 'GROUP' && activeGroup && !showCreateGroup))"
          class="wchat-reply-bar"
        >
          <div class="wrb-text">
            <b>↩ Đang trả lời {{ replyingTo.displayName }}</b>
            <small>{{ replyingTo.text }}</small>
          </div>
          <button type="button" class="wpb-close" title="Hủy trả lời" @click="replyingTo = null">
            <X :size="12" />
          </button>
        </div>

        <div
          v-if="activeTab === 'WORLD' && mp.systemConfig?.modes?.WORLD_CHAT?.enabled === false && !(auth.isAdmin && mp.systemConfig?.allowAdminBypass)"
          class="wchat-locked-bar"
        >
          🔒 {{ mp.systemConfig?.modes?.WORLD_CHAT?.note || 'Kênh Chat Thế Giới đang tạm khóa bởi Quản Trị Viên.' }}
        </div>

        <form
          v-else-if="activeTab === 'WORLD' || (activeTab === 'DM' && activeDmPeer) || (activeTab === 'GROUP' && activeGroup && !showCreateGroup)"
          class="wchat-form"
          @submit.prevent="handleSend()"
        >
          <input
            ref="inputEl"
            v-model="inputText"
            type="text"
            maxlength="260"
            :placeholder="activeTab === 'WORLD'
              ? 'Nhắn kênh thế giới (bấm vào tên để kết bạn / nhắn riêng)...'
              : activeTab === 'DM'
                ? `Nhắn riêng cho ${activeDmPeer?.displayName}...`
                : `Nhắn vào nhóm ${activeGroup?.name}...`"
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

.wchat-locked-bar {
  padding: 10px 12px;
  border-top: 1px solid rgba(245, 158, 11, 0.38);
  background: rgba(68, 34, 12, 0.72);
  color: #fde68a;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
}

.wchat-fab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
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

/* KHUNG CHAT MỞ RỘNG TO RÕ RÀNG, KHÔNG BLUR NẶNG */
.wchat-drawer {
  width: min(560px, calc(100vw - 20px));
  height: min(600px, calc(100dvh - 74px));
  display: flex;
  flex-direction: column;
  padding: 12px;
  gap: 8px;
  background: var(--modal-surface, #131824);
  border: 1.5px solid var(--gold, #e6b85c);
  box-shadow: 0 20px 52px rgba(0, 0, 0, 0.72);
  transition: width 180ms ease, height 180ms ease;
}
.wchat-drawer.expanded {
  width: min(760px, calc(100vw - 24px));
  height: min(720px, calc(100dvh - 48px));
}

.wchat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
  flex-wrap: wrap;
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
  font-size: 16px;
  color: var(--gold-light);
}
.wchat-title small {
  font-size: 11px;
  color: var(--muted);
}

.wchat-head-acts {
  display: flex;
  align-items: center;
  gap: 6px;
}
.wchat-lang-box {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 7px;
  border: 1px solid rgba(125, 211, 252, 0.4);
  background: rgba(24, 52, 86, 0.45);
  color: #bfe6ff;
  font-size: 11px;
}
.wchat-lang-box select {
  background: transparent;
  border: 0;
  color: #eef7ff;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  outline: 0;
}
.wchat-lang-box option {
  background: #141925;
  color: #fff;
}
.wchat-invite-btn {
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid rgba(230, 184, 92, 0.55);
  background: linear-gradient(120deg, rgba(196, 62, 38, 0.55), rgba(212, 146, 38, 0.5));
  color: #fff6de;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
}
.wchat-invite-btn:hover {
  filter: brightness(1.12);
}
.wchat-icon-btn {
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
.wchat-icon-btn:hover {
  color: #fff;
  border-color: var(--gold);
}

/* 4 TAB CHUYỂN SẮC LIÊN TỤC */
.wchat-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px;
}
.wchat-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 34px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: #cfc4b0;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 150ms ease, filter 150ms ease;
}
.wchat-tab:hover {
  color: #fff;
  filter: brightness(1.08);
}
.wchat-tab.active {
  color: #fff;
  border-color: rgba(255, 240, 200, 0.65);
}
.wchat-tab.tab-world.active { background: linear-gradient(110deg, #b8332a, #d87a20); }
.wchat-tab.tab-dm.active { background: linear-gradient(110deg, #d87a20, #239660); }
.wchat-tab.tab-group.active { background: linear-gradient(110deg, #239660, #286ec8); }
.wchat-tab.tab-friends.active { background: linear-gradient(110deg, #286ec8, #8b3dc7); }
.wchat-tab em {
  font-style: normal;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 99px;
  background: #e11d48;
  color: #fff;
  font-size: 10px;
  font-weight: 900;
  display: inline-grid;
  place-items: center;
}

.wchat-toast {
  padding: 6px 10px;
  border-radius: 7px;
  background: rgba(34, 139, 94, 0.25);
  border: 1px solid rgba(74, 222, 128, 0.5);
  color: #bbf7d0;
  font-size: 11.5px;
  font-weight: 700;
}

/* POPOVER TƯƠNG TÁC NGƯỜI CHƠI */
.wchat-person-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 7px 10px;
  border-radius: 8px;
  background: rgba(230, 184, 92, 0.12);
  border: 1px solid rgba(230, 184, 92, 0.45);
}
.wpb-info {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.wpb-info b {
  color: var(--gold-light);
  font-size: 12.5px;
}
.wpb-info small {
  color: var(--muted);
  font-size: 10.5px;
}
.wpb-acts {
  display: flex;
  align-items: center;
  gap: 5px;
}
.wpb-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
}
.wpb-btn.add { background: linear-gradient(110deg, #1b7a52, #239660); }
.wpb-btn.dm { background: linear-gradient(110deg, #2157a8, #3576d6); }
.wpb-btn.grp { background: linear-gradient(110deg, #7434b5, #9a42d6); }
.wpb-btn:hover { filter: brightness(1.12); }
.wpb-close {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.06);
  color: var(--muted);
  display: grid;
  place-items: center;
  cursor: pointer;
}
.wpb-leave {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid rgba(248, 113, 113, 0.45);
  background: rgba(185, 28, 28, 0.28);
  color: #fecaca;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

/* DANH SÁCH TIN NHẮN */
.wchat-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 4px;
}
.wchat-empty {
  margin: auto;
  padding: 18px 12px;
  font-size: 12.5px;
  color: var(--muted);
  text-align: center;
  line-height: 1.5;
}
.wchat-msg {
  padding: 8px 11px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(224, 188, 114, 0.14);
  display: grid;
  gap: 4px;
}
.wchat-msg.mine {
  background: rgba(230, 184, 92, 0.12);
  border-color: rgba(230, 184, 92, 0.42);
}
.wchat-msg.sys {
  background: rgba(59, 130, 246, 0.1);
  border-color: rgba(96, 165, 250, 0.28);
}
.wchat-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 11.5px;
}
.wchat-author-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--gold-light);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  text-align: left;
}
.wchat-author-btn:hover:not(:disabled) {
  text-decoration: underline;
  color: #fff;
}
.wchat-author-btn:disabled {
  cursor: default;
}
.wchat-lang-tag {
  font-size: 11px;
}
.wchat-meta-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.wchat-meta small {
  color: var(--muted);
  font-size: 10px;
}
.wchat-tr-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: #a9b8cf;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
}
.wchat-tr-btn.foreign {
  border-color: rgba(96, 165, 250, 0.55);
  background: rgba(37, 99, 235, 0.25);
  color: #dbeafe;
}
.wchat-reply-btn {
  border-color: rgba(230, 184, 92, 0.42);
  background: rgba(230, 184, 92, 0.14);
  color: #f6dc9b;
}
.wchat-recall-btn {
  border-color: rgba(248, 113, 113, 0.42);
  background: rgba(185, 28, 28, 0.18);
  color: #fecaca;
}
.wchat-recalled {
  font-style: italic;
  color: var(--muted) !important;
  font-size: 12px !important;
}
.wchat-react-picker {
  display: inline-flex;
  gap: 4px;
  padding: 3px 6px;
  border-radius: 99px;
  background: rgba(12, 16, 26, 0.92);
  border: 1px solid rgba(230, 184, 92, 0.45);
  justify-self: end;
}
.wchat-react-picker button {
  width: 26px;
  height: 24px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font-size: 14px;
  cursor: pointer;
  transition: transform 140ms ease;
}
.wchat-react-picker button:hover {
  transform: scale(1.22);
  background: rgba(255, 255, 255, 0.08);
}
.wchat-reactions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
}
.wchat-react-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: 99px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  color: #e6d8bd;
  font-size: 11px;
  cursor: pointer;
}
.wchat-react-pill.mine {
  border-color: rgba(230, 184, 92, 0.7);
  background: rgba(230, 184, 92, 0.18);
  color: #fff6de;
}
.wchat-react-pill b {
  font-size: 10.5px;
}
.wchat-tr-btn:hover {
  border-color: var(--gold);
  color: #fff;
}
.wchat-msg p {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--ink);
  word-break: break-word;
}
.wchat-tr-box {
  padding: 5px 8px;
  border-radius: 6px;
  background: rgba(30, 64, 115, 0.28);
  border-left: 2px solid #60a5fa;
  font-size: 12px;
  color: #dbeafe;
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  line-height: 1.4;
}
.wchat-tr-box small {
  color: #93c5fd;
  font-weight: 800;
}
.wchat-tr-err {
  color: #fca5a5;
  font-size: 11px;
}

.wchat-quote {
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.045);
  border-left: 2.5px solid var(--gold, #e6b85c);
  display: grid;
  gap: 1px;
  font-size: 11.5px;
}
.wchat-quote b {
  color: var(--gold-light);
  font-size: 10.5px;
}
.wchat-quote span {
  color: #c2b8a3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wchat-reply-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 9px;
  border-radius: 7px;
  background: rgba(230, 184, 92, 0.1);
  border-left: 3px solid var(--gold, #e6b85c);
}
.wrb-text {
  min-width: 0;
  display: grid;
  gap: 1px;
}
.wrb-text b {
  font-size: 11px;
  color: var(--gold-light);
}
.wrb-text small {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wchat-join-card {
  margin-top: 3px;
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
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

/* THẺ CHIÊU MỘ KIỂU LIÊN QUÂN */
.wchat-recruit-menu {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 7px 9px;
  border-radius: 8px;
  background: rgba(230, 184, 92, 0.1);
  border: 1px solid rgba(230, 184, 92, 0.42);
}
.wrm-btn {
  padding: 5px 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: #fff;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
}
.wrm-btn.rank { background: linear-gradient(110deg, #b8332a, #d87a20); }
.wrm-btn.world { background: linear-gradient(110deg, #1b7a52, #286ec8); }
.wrm-btn.priv { background: linear-gradient(110deg, #6d32b5, #9b44d6); }
.wrm-btn:hover { filter: brightness(1.12); }

.wchat-recruit-card {
  margin-top: 4px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid rgba(230, 184, 92, 0.5);
  background: linear-gradient(115deg, rgba(184, 51, 42, 0.22), rgba(216, 122, 32, 0.16));
}
.wchat-recruit-card.recruit_new_world {
  border-color: rgba(74, 222, 128, 0.55);
  background: linear-gradient(115deg, rgba(27, 122, 82, 0.25), rgba(40, 110, 200, 0.2));
}
.wchat-recruit-card.recruit_pk {
  border-color: rgba(167, 139, 250, 0.55);
  background: linear-gradient(115deg, rgba(109, 50, 181, 0.25), rgba(40, 110, 200, 0.2));
}
.wrc-info {
  display: grid;
  gap: 2px;
}
.wrc-badge {
  font-size: 9.5px;
  font-weight: 900;
  letter-spacing: 0.05em;
  color: #fde68a;
}
.wrc-info b {
  font-size: 12.5px;
  color: #fff;
}
.wrc-info small {
  font-size: 10.5px;
  color: #d6cbb4;
}
.wrc-join-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 12px;
  border-radius: 7px;
  border: 1px solid rgba(255, 240, 200, 0.7);
  background: linear-gradient(110deg, #c93b2b, #e08b26);
  color: #fff;
  font-size: 11.5px;
  font-weight: 900;
  cursor: pointer;
}
.wchat-recruit-card.recruit_new_world .wrc-join-btn {
  background: linear-gradient(110deg, #1b7a52, #286ec8);
}
.wrc-join-btn:hover {
  filter: brightness(1.12);
}

/* BỐ CỤC 2 CỘT CHO DM & NHÓM CHAT */
.wchat-split {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 165px 1fr;
  gap: 8px;
}
.wchat-sidebar {
  border-right: 1px solid var(--line);
  padding-right: 7px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
}
.wsb-label {
  font-size: 10.5px;
  font-weight: 800;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.wsb-empty {
  font-size: 11px;
  color: var(--muted);
  line-height: 1.4;
}
.wsb-item {
  position: relative;
  display: grid;
  gap: 2px;
  text-align: left;
  padding: 7px 8px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
  color: var(--ink);
  cursor: pointer;
}
.wsb-item.active {
  background: rgba(230, 184, 92, 0.16);
  border-color: var(--gold);
}
.wsb-name {
  font-size: 12px;
  font-weight: 800;
  color: var(--gold-light);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wsb-preview {
  font-size: 10.5px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wsb-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  font-style: normal;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 99px;
  background: #e11d48;
  color: #fff;
  font-size: 10px;
  font-weight: 900;
  display: grid;
  place-items: center;
}
.wsb-create-btn {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 30px;
  border-radius: 7px;
  border: 1px solid rgba(132, 240, 202, 0.55);
  background: linear-gradient(110deg, #1b6656, #2864b8);
  color: #fff;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
}
.wsb-join-form {
  display: flex;
  gap: 4px;
}
.wsb-join-form input {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: rgba(8, 11, 18, 0.72);
  color: #fff;
  font-size: 11px;
}
.wsb-join-form button {
  padding: 0 8px;
  height: 28px;
  border-radius: 6px;
  border: 1px solid var(--gold);
  background: rgba(230, 184, 92, 0.2);
  color: var(--gold-light);
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
}

.wchat-thread-pane {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.wtp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 9px;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--line);
}
.wtp-head b {
  display: block;
  font-size: 12.5px;
  color: var(--gold-light);
}
.wtp-peer-meta {
  display: flex;
  align-items: center;
  gap: 7px;
}
.wtp-sub {
  font-size: 10.5px;
  color: var(--muted);
}
.wtp-sub code {
  color: #93c5fd;
  font-weight: 800;
}

/* FORM TẠO NHÓM */
.wgrp-create {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 4px;
}
.wgrp-create h4 {
  margin: 0;
  font-size: 13.5px;
  color: var(--gold-light);
}
.wgrp-input {
  height: 34px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: rgba(8, 11, 18, 0.75);
  color: #fff;
  font-size: 12.5px;
}
.wgrp-pick-label {
  font-size: 11.5px;
  color: var(--muted);
}
.wgrp-pick-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.wgrp-pick-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 99px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.04);
  color: #dfd2b8;
  font-size: 11px;
  cursor: pointer;
}
.wgrp-pick-chip.picked {
  border-color: #4ade80;
  background: rgba(34, 139, 94, 0.28);
  color: #fff;
}
.wgrp-create-acts {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}
.wpb-close-txt {
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--muted);
  font-size: 11.5px;
  cursor: pointer;
}

/* TAB BẠN BÈ */
.wfriends-pane {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 3px;
}
.wfriends-search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: rgba(8, 11, 18, 0.72);
  color: var(--muted);
}
.wfriends-search input {
  flex: 1;
  min-width: 0;
  height: 28px;
  border: 0;
  background: transparent;
  color: #fff;
  font-size: 12px;
  outline: 0;
}
.wfriends-search button {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--gold);
  background: linear-gradient(110deg, #b8332a, #d87a20);
  color: #fff;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
}
.wf-section {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.wf-sec-title {
  font-size: 11px;
  font-weight: 800;
  color: var(--gold-light);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.wf-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(255, 255, 255, 0.08);
}
.wf-info {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.wf-info b {
  font-size: 12.5px;
  color: #f3e6cc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wf-info small {
  font-size: 10.5px;
  color: var(--muted);
}
.wf-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #64748b;
  flex: 0 0 auto;
}
.wf-dot.on {
  background: #4ade80;
}
.wf-acts {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
}
.wf-tag {
  font-size: 11px;
  color: var(--muted);
  padding: 2px 6px;
}

/* CHIP NHANH & FORM GỬI */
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
  padding: 4px 10px;
  border-radius: 99px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.04);
  color: #dfd2b8;
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
}
.wchat-chip:hover {
  border-color: var(--gold);
  color: var(--gold-light);
}

.wchat-err {
  color: #f6b7b2;
  font-size: 11.5px;
}

.wchat-form {
  display: flex;
  gap: 6px;
}
.wchat-form input {
  flex: 1;
  min-width: 0;
  height: 38px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: rgba(8, 11, 18, 0.78);
  color: var(--ink);
  font-size: 13px;
}
.wchat-form input:focus-visible {
  border-color: var(--gold);
  outline: 0;
}
.wchat-send {
  width: 42px;
  height: 38px;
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

.wgrp-mini-ava {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  object-fit: cover;
  vertical-align: middle;
  margin-right: 4px;
  border: 1px solid rgba(230, 184, 92, 0.5);
}

.wgrp-head-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.wgrp-head-ava {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  object-fit: cover;
  border: 1.5px solid rgba(230, 184, 92, 0.65);
  flex: none;
}

.wgrp-head-ico {
  font-size: 18px;
  line-height: 1;
}

.wgrp-head-acts {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.wpb-edit-grp {
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid rgba(230, 184, 92, 0.4);
  background: rgba(230, 184, 92, 0.12);
  color: #fde68a;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.wpb-edit-grp.active,
.wpb-edit-grp:hover {
  border-color: #e6b85c;
  background: rgba(230, 184, 92, 0.24);
}

.wgrp-settings-box {
  display: grid;
  gap: 8px;
  padding: 10px;
  margin-bottom: 6px;
  border-radius: 9px;
  background: rgba(12, 16, 26, 0.94);
  border: 1px solid rgba(230, 184, 92, 0.35);
}

.wgs-row {
  display: grid;
  gap: 4px;
}

.wgs-row label {
  font-size: 11px;
  color: #cbd5e1;
  font-weight: 700;
}

.wgs-icons {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.wgs-ico-btn {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(255, 255, 255, 0.04);
  cursor: pointer;
  font-size: 13px;
}

.wgs-ico-btn.active {
  border-color: #e6b85c;
  background: rgba(230, 184, 92, 0.24);
}

.wgs-upload-btn,
.wgs-clear-btn {
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid rgba(56, 189, 248, 0.45);
  background: rgba(14, 165, 233, 0.16);
  color: #bae6fd;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.wgs-clear-btn {
  border-color: rgba(148, 163, 184, 0.4);
  background: rgba(148, 163, 184, 0.14);
  color: #e2e8f0;
}

.wgs-foot {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.wgs-del-btn {
  margin-left: auto;
  padding: 5px 9px;
  border-radius: 7px;
  border: 1px solid rgba(239, 68, 68, 0.55);
  background: rgba(185, 28, 28, 0.26);
  color: #fecaca;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
}

.wgs-del-btn:hover {
  background: rgba(220, 38, 38, 0.42);
}

@media (max-width: 600px) {
  .wchat-root {
    right: 8px;
    bottom: 8px;
  }
  .wchat-drawer,
  .wchat-drawer.expanded {
    width: calc(100vw - 16px);
    height: min(82dvh, 620px);
  }
  .wchat-split {
    grid-template-columns: 1fr;
    grid-template-rows: auto 1fr;
  }
  .wchat-sidebar {
    border-right: 0;
    border-bottom: 1px solid var(--line);
    padding-right: 0;
    padding-bottom: 6px;
    max-height: 130px;
  }
  .wchat-tab span {
    font-size: 11px;
  }
}
</style>
