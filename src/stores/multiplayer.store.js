import { reactive } from 'vue';
import { io } from 'socket.io-client';
import api, { AUTH_TOKEN_KEY } from '../api/axios.js';
import { t } from '../i18n/index.js';
import { localizeRegion } from '../i18n/geo.js';

const SNAP_PREFIX = 'tts_mp_snap_';

let socket = null;
const packetListeners = new Set();
const startListeners = new Set();
const matchFoundListeners = new Set();
const friendListeners = new Set();
const connectListeners = new Set();
const worldChallengeListeners = new Set();
const worldInviteAcceptedListeners = new Set();
const worldSpectateListeners = new Set();
const battleChatListeners = new Set();

function getSocketUrl() {
  const explicit = String(import.meta.env.VITE_SOCKET_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  const apiUrl = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (apiUrl) return apiUrl.replace(/\/api$/, '');
  return undefined; // Dùng cùng origin (Vite proxy sẽ chuyển tiếp /socket.io sang backend)
}

function getToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

const state = reactive({
  connected: false,
  reconnecting: false,
  reconnectAttempt: 0,
  rooms: [],
  currentRoom: null,
  roomMessages: [],
  season: null,
  empires: [],
  activeWorld: null,
  worldSeats: [],
  myWorldSeat: null,
  worldLiveBattles: [],
  worldOverview: null,
  incomingWorldChallenge: null,
  outgoingWorldChallenge: null,
  worldNotice: '',
  mmQueue: null,
  lastMatched: null,
  incomingInvites: [],
  inviteNotice: '',
  worldChatMessages: [],
  worldChatUnread: 0,
  worldChatOpen: false,
  worldChatBots: [],
  dmThreads: [],
  dmMessagesByPeer: {},
  dmUnread: 0,
  chatGroups: [],
  groupMessagesById: {},
  groupUnread: 0,
  pendingLobbyTab: '',
  inBattle: false,
  systemConfig: {
    modes: {
      CAMPAIGN: { enabled: true, note: '' },
      SOLO: { enabled: true, note: '' },
      NAVAL: { enabled: false, note: 'Đang hoàn thiện — Sẽ sớm mở' },
      RANKED: { enabled: true, note: '' },
      ROOMS: { enabled: true, note: '' },
      ARMY: { enabled: true, note: '' },
      WORLD_CHAT: { enabled: true, note: '' },
    },
    allowAdminBypass: true,
    maintenanceMode: { enabled: false, message: '' },
    announcement: { enabled: false, tone: 'info', text: '' },
    updatedAt: null,
  },

  connect() {
    const token = getToken();
    if (!token) return;
    if (socket) {
      if ((socket.connected || socket.active) && socket.auth?.token === token) return;
      socket.removeAllListeners();
      socket.io?.removeAllListeners?.();
      socket.disconnect();
      socket = null;
    }

    socket = io(getSocketUrl(), {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      auth: { token },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    socket.on('connect', () => {
      state.connected = true;
      state.reconnecting = false;
      state.reconnectAttempt = 0;
      socket.emit('rooms:list');
      state.fetchSystemConfig();
      if (state.currentRoom?.id) {
        socket.emit('room:subscribe', { roomId: state.currentRoom.id });
      }
      if (state.activeWorld?.id) {
        socket.emit('world:subscribe', { worldId: state.activeWorld.id });
      }
      for (const fn of connectListeners) {
        try { fn(); } catch { /* ignore */ }
      }
    });

    socket.on('disconnect', (reason) => {
      state.connected = false;
      if (reason !== 'io client disconnect') {
        state.reconnecting = true;
      }
    });

    socket.io.on('reconnect_attempt', (attempt) => {
      state.reconnecting = true;
      state.reconnectAttempt = Number(attempt || 1);
    });

    socket.on('connect_error', (err) => {
      state.connected = false;
      state.reconnecting = true;
      console.warn('[Socket.IO] Kết nối lỗi:', err?.message || err);
    });

    socket.on('rooms:updated', ({ rooms } = {}) => {
      if (Array.isArray(rooms)) state.rooms = rooms;
    });

    socket.on('system:config:updated', (cfg) => {
      if (cfg && typeof cfg === 'object' && cfg.modes) {
        state.systemConfig = cfg;
      }
    });

    socket.on('auth:kicked', ({ message } = {}) => {
      try {
        localStorage.removeItem(AUTH_TOKEN_KEY);
      } catch { /* ignore */ }
      if (message && typeof window !== 'undefined') {
        window.alert(message);
        window.location.reload();
      }
    });

    socket.on('room:updated', ({ room } = {}) => {
      if (!room) return;
      if (state.currentRoom?.id === room.id) {
        state.currentRoom = room;
      }
    });

    socket.on('room:closed', ({ roomId } = {}) => {
      if (state.currentRoom?.id === roomId) {
        state.currentRoom = null;
        state.roomMessages = [];
      }
    });

    socket.on('room:chat', (msg) => {
      if (!msg || state.currentRoom?.id !== msg.roomId) return;
      state.roomMessages.push(msg);
      if (state.roomMessages.length > 100) {
        state.roomMessages.splice(0, state.roomMessages.length - 100);
      }
    });

    socket.on('chat:world:msg', (msg) => {
      if (!msg?.id) return;
      if (state.worldChatMessages.some((m) => m.id === msg.id)) return;
      state.worldChatMessages.push(msg);
      if (state.worldChatMessages.length > 100) {
        state.worldChatMessages.splice(0, state.worldChatMessages.length - 100);
      }
      if (!state.worldChatOpen) {
        state.worldChatUnread = Math.min(99, state.worldChatUnread + 1);
      }
    });

    const patchChatMessage = ({ scope, messageId, peerId, groupId }, updater) => {
      if (scope === 'WORLD') {
        const m = state.worldChatMessages.find((item) => item.id === messageId);
        if (m) updater(m);
      } else if (scope === 'DM') {
        const keys = peerId ? [peerId] : Object.keys(state.dmMessagesByPeer);
        for (const k of keys) {
          const m = (state.dmMessagesByPeer[k] || []).find((item) => item.id === messageId);
          if (m) updater(m);
        }
        // Fallback: tìm trong tất cả DM threads (vì peerId từ người gửi có thể khác phía người nhận)
        for (const list of Object.values(state.dmMessagesByPeer)) {
          const m = (list || []).find((item) => item.id === messageId);
          if (m) updater(m);
        }
      } else if (scope === 'GROUP' && groupId) {
        const m = (state.groupMessagesById[groupId] || []).find((item) => item.id === messageId);
        if (m) updater(m);
      }
    };

    socket.on('chat:msg:reacted', (payload = {}) => {
      if (!payload.messageId) return;
      patchChatMessage(payload, (m) => {
        m.reactions = payload.reactions || {};
      });
    });

    socket.on('chat:msg:recalled', (payload = {}) => {
      if (!payload.messageId) return;
      patchChatMessage(payload, (m) => {
        m.recalled = true;
        m.text = '';
        m.invite = null;
        m.replyTo = null;
        m.reactions = {};
      });
    });

    socket.on('chat:dm:msg', ({ msg, peer } = {}) => {
      if (!msg?.id || !peer?.id) return;
      const list = state.dmMessagesByPeer[peer.id] || [];
      if (!list.some((m) => m.id === msg.id)) {
        list.push(msg);
        if (list.length > 80) list.splice(0, list.length - 80);
        state.dmMessagesByPeer[peer.id] = list;
      }
      const existingIdx = state.dmThreads.findIndex((t) => t.peer?.id === peer.id);
      const isIncoming = msg.fromUserId === peer.id;
      const prevUnread = existingIdx >= 0 ? Number(state.dmThreads[existingIdx].unread || 0) : 0;
      const nextThread = {
        threadId: msg.threadId || `${peer.id}`,
        peer,
        lastMessage: msg,
        updatedAt: msg.createdAt,
        unread: isIncoming && !state.worldChatOpen ? prevUnread + 1 : prevUnread,
      };
      if (existingIdx >= 0) state.dmThreads.splice(existingIdx, 1);
      state.dmThreads.unshift(nextThread);
      if (isIncoming && !state.worldChatOpen) {
        state.dmUnread = Math.min(99, state.dmUnread + 1);
      }
    });

    socket.on('chat:group:updated', (group) => {
      if (!group?.id) return;
      const idx = state.chatGroups.findIndex((g) => g.id === group.id);
      if (idx >= 0) {
        state.chatGroups[idx] = { ...state.chatGroups[idx], ...group };
      } else {
        state.chatGroups.unshift(group);
      }
    });

    socket.on('chat:group:deleted', ({ groupId } = {}) => {
      if (!groupId) return;
      state.chatGroups = state.chatGroups.filter((g) => g.id !== groupId);
      delete state.groupMessagesById[groupId];
    });

    socket.on('chat:group:msg', (msg) => {
      if (!msg?.id || !msg?.groupId) return;
      const list = state.groupMessagesById[msg.groupId] || [];
      if (!list.some((m) => m.id === msg.id)) {
        list.push(msg);
        if (list.length > 80) list.splice(0, list.length - 80);
        state.groupMessagesById[msg.groupId] = list;
      }
      const g = state.chatGroups.find((item) => item.id === msg.groupId);
      if (g) {
        g.lastMessage = msg;
        g.updatedAt = msg.createdAt;
      }
      if (!state.worldChatOpen && msg.userId !== 'system') {
        state.groupUnread = Math.min(99, state.groupUnread + 1);
      }
    });

    socket.on('chat:battle:msg', (msg) => {
      if (!msg?.text) return;
      for (const fn of battleChatListeners) {
        try { fn(msg); } catch { /* ignore */ }
      }
    });

    socket.on('room:started', ({ room } = {}) => {
      if (room && state.currentRoom?.id === room.id) {
        state.currentRoom = room;
      }
      for (const fn of startListeners) {
        try { fn(room); } catch { /* ignore */ }
      }
    });

    socket.on('season:updated', ({ season, empires } = {}) => {
      // Nếu đang xem 1 Chiến Khu #N riêng biệt -> không bị sự kiện season toàn cục ghi đè
      if (state.activeWorld?.id) return;
      if (season) state.season = season;
      if (Array.isArray(empires)) state.empires = empires;
    });

    socket.on('world:updated', ({ worldId, world, season, empires, seats, changedRegions, newlyEliminated } = {}) => {
      if (!worldId || state.activeWorld?.id !== worldId) return;
      if (world) state.activeWorld = world;
      if (season) state.season = season;
      if (Array.isArray(empires)) state.empires = empires;
      if (Array.isArray(seats)) {
        state.worldSeats = seats;
        const myUid = state.myWorldSeat?.userId;
        if (myUid) {
          state.myWorldSeat = seats.find((s) => s.userId === myUid) || state.myWorldSeat;
        }
      }
      if (Array.isArray(newlyEliminated) && newlyEliminated.length) {
        const names = newlyEliminated.map((e) => `${localizeRegion(e.regionCode, e.regionCode)}${e.displayName ? ` (${e.displayName})` : ''}`).join(', ');
        state.worldNotice = `☠️ Khu vực vừa bị diệt quốc: ${names}!`;
      } else if (Array.isArray(changedRegions) && changedRegions.length) {
        const first = changedRegions[0];
        const rName = localizeRegion(first.regionCode, first.regionCode);
        const ownerCode = first.dominantEmpireCode || first.shares?.[0]?.empireCode;
        const ownerName = ownerCode ? localizeRegion(ownerCode, ownerCode) : '';
        state.worldNotice = ownerName
          ? `🚩 Diễn biến mới: ${ownerName} vừa chiếm ${first.isSplit ? '1 phần ' : 'trọn '}${rName}!`
          : `🚩 Lãnh thổ ${rName} vừa thay đổi chủ sở hữu!`;
      }
    });

    socket.on('world:live_battles', ({ worldId, liveBattles } = {}) => {
      if (!worldId || state.activeWorld?.id !== worldId) return;
      state.worldLiveBattles = Array.isArray(liveBattles) ? liveBattles : [];
    });

    socket.on('world:spectate:snapshot', (payload) => {
      if (!payload?.battleId || !payload?.snapshot) return;
      for (const fn of worldSpectateListeners) {
        try { fn(payload); } catch { /* ignore */ }
      }
    });

    socket.on('world:unified', ({ worldId, champion } = {}) => {
      if (worldId && state.activeWorld?.id === worldId && champion) {
        state.worldNotice = `👑 ${champion.displayName} đã Thống Nhất Thiên Hạ 22/22 tại Chiến Khu #${String(champion.worldNumber || 1).padStart(2, '0')}!`;
      }
    });

    socket.on('world:eliminated', ({ worldNumber, placement } = {}) => {
      state.worldNotice = `⚔️ Lãnh thổ tại Chiến Khu #${String(worldNumber || 1).padStart(2, '0')} đã thất thủ (Hạng #${placement || '?'}). Chiến tích đã được lưu vào Trang Cá Nhân!`;
    });

    socket.on('world:challenge:incoming', (payload) => {
      if (!payload?.challengeId) return;
      state.incomingWorldChallenge = payload;
    });

    socket.on('world:challenge:waiting', (payload) => {
      if (!payload?.challengeId) return;
      state.outgoingWorldChallenge = payload;
    });

    socket.on('world:challenge:expired', ({ challengeId } = {}) => {
      if (state.incomingWorldChallenge?.challengeId === challengeId) state.incomingWorldChallenge = null;
      if (state.outgoingWorldChallenge?.challengeId === challengeId) state.outgoingWorldChallenge = null;
    });

    socket.on('world:challenge:error', ({ message } = {}) => {
      state.outgoingWorldChallenge = null;
      state.worldNotice = message || 'Không thể gửi chiến thư.';
      for (const fn of worldChallengeListeners) {
        try { fn('error', { message }); } catch { /* ignore */ }
      }
    });

    socket.on('world:challenge:resolved', (payload) => {
      state.outgoingWorldChallenge = null;
      for (const fn of worldChallengeListeners) {
        try { fn('resolved', payload); } catch { /* ignore */ }
      }
    });

    socket.on('world:challenge:pvp_start', (payload) => {
      state.incomingWorldChallenge = null;
      state.outgoingWorldChallenge = null;
      if (payload?.room) state.currentRoom = payload.room;
      if (payload?.matched) state.lastMatched = payload.matched;
      for (const fn of worldChallengeListeners) {
        try { fn('pvp_start', payload); } catch { /* ignore */ }
      }
    });

    socket.on('mp:packet', (packet) => {
      for (const fn of packetListeners) {
        try { fn(packet); } catch { /* ignore */ }
      }
    });

    socket.on('mm:queued', (info) => {
      state.mmQueue = info || { mode: 'solo', joinedAt: Date.now() };
    });

    socket.on('mm:left', () => {
      state.mmQueue = null;
    });

    socket.on('mm:found', (payload) => {
      state.mmQueue = null;
      state.lastMatched = payload;
      if (payload?.room) state.currentRoom = payload.room;
      for (const fn of matchFoundListeners) {
        try { fn(payload); } catch { /* ignore */ }
      }
    });

    socket.on('mm:error', ({ message } = {}) => {
      state.mmQueue = null;
      state.inviteNotice = (t('__locale__') === 'vi' && message) ? message : t('mp.mmError');
    });

    socket.on('pk:created', ({ room } = {}) => {
      if (room) {
        state.currentRoom = room;
        state.roomMessages = [];
      }
    });

    socket.on('pk:error', ({ message } = {}) => {
      state.inviteNotice = (t('__locale__') === 'vi' && message) ? message : t('mp.pkCreateError');
    });

    socket.on('friend:invite', (inv) => {
      if (!inv?.inviteId) return;
      state.incomingInvites = [
        inv,
        ...state.incomingInvites.filter((x) => x.inviteId !== inv.inviteId),
      ].slice(0, 5);
    });

    socket.on('invite:sent', ({ targetDisplayName } = {}) => {
      state.inviteNotice = t('mp.inviteSent', { name: targetDisplayName || t('mp.friendFallback') });
    });

    socket.on('invite:accepted', (payload = {}) => {
      if (payload.kind === 'world' && payload.worldDetail?.world) {
        state.applyWorldDetail(payload.worldDetail);
        for (const fn of worldInviteAcceptedListeners) {
          try { fn(payload); } catch { /* ignore */ }
        }
      }
      if (payload.room) state.currentRoom = payload.room;
      const who = payload.acceptedBy?.displayName || t('mp.playerFallback');
      state.inviteNotice = t('mp.inviteAccepted', { name: who });
    });

    socket.on('invite:declined', ({ byDisplayName } = {}) => {
      state.inviteNotice = t('mp.inviteDeclined', { name: byDisplayName || t('mp.playerFallback') });
    });

    socket.on('invite:error', ({ message } = {}) => {
      state.inviteNotice = (t('__locale__') === 'vi' && message) ? message : t('mp.inviteError');
    });

    socket.on('friend:presence', (payload = {}) => {
      for (const fn of friendListeners) {
        try { fn('presence', payload); } catch { /* ignore */ }
      }
    });

    socket.on('friend:updated', (payload = {}) => {
      for (const fn of friendListeners) {
        try { fn('updated', payload); } catch { /* ignore */ }
      }
    });
  },

  disconnect() {
    if (socket) {
      socket.removeAllListeners();
      socket.io?.removeAllListeners?.();
      socket.disconnect();
      socket = null;
    }
    state.connected = false;
    state.reconnecting = false;
    state.reconnectAttempt = 0;
    state.currentRoom = null;
    state.roomMessages = [];
    state.rooms = [];
    state.mmQueue = null;
    state.incomingInvites = [];
  },

  joinMatchmaking(mode = 'solo', teamSize = 2, roomId = null) {
    if (!socket) state.connect();
    socket?.emit('mm:join', { mode, teamSize, roomId: roomId || null });
  },

  leaveMatchmaking() {
    socket?.emit('mm:leave');
    state.mmQueue = null;
  },

  onMatchFound(fn) {
    matchFoundListeners.add(fn);
    return () => matchFoundListeners.delete(fn);
  },

  onFriendEvent(fn) {
    friendListeners.add(fn);
    return () => friendListeners.delete(fn);
  },

  createPkRoom(payload = {}) {
    if (!socket) state.connect();
    socket?.emit('pk:create', payload);
  },

  sendFriendInvite(payload = {}) {
    if (!socket) state.connect();
    socket?.emit('friend:invite', payload);
  },

  acceptInvite(inviteId) {
    state.incomingInvites = state.incomingInvites.filter((x) => x.inviteId !== inviteId);
    socket?.emit('invite:accept', { inviteId });
  },

  declineInvite(inviteId) {
    state.incomingInvites = state.incomingInvites.filter((x) => x.inviteId !== inviteId);
    socket?.emit('invite:decline', { inviteId });
  },

  async fetchRooms() {
    const { data } = await api.get('/rooms');
    state.rooms = data.rooms || [];
    return state.rooms;
  },

  async createRoom(payload) {
    const { data } = await api.post('/rooms', payload);
    state.currentRoom = data.room;
    state.roomMessages = [];
    socket?.emit('room:subscribe', { roomId: data.room.id });
    return data.room;
  },

  async joinRoom(roomId, password = '') {
    const { data } = await api.post(`/rooms/${roomId}/join`, { password });
    state.currentRoom = data.room;
    state.roomMessages = [];
    socket?.emit('room:subscribe', { roomId: data.room.id });
    return data.room;
  },

  async leaveRoom(roomId = state.currentRoom?.id) {
    if (!roomId) return;
    socket?.emit('room:unsubscribe', { roomId });
    try {
      await api.post(`/rooms/${roomId}/leave`);
    } finally {
      if (state.currentRoom?.id === roomId) {
        state.currentRoom = null;
        state.roomMessages = [];
      }
    }
  },

  async deleteRoom(roomId = state.currentRoom?.id) {
    if (!roomId) return;
    socket?.emit('room:unsubscribe', { roomId });
    await api.delete(`/rooms/${roomId}`);
    if (state.currentRoom?.id === roomId) {
      state.currentRoom = null;
      state.roomMessages = [];
    }
  },

  toggleReady(isReady) {
    if (!state.currentRoom?.id || !socket) return;
    socket.emit('room:ready', { roomId: state.currentRoom.id, isReady: Boolean(isReady) });
  },

  selectRegion(regionCode) {
    if (!state.currentRoom?.id || !socket) return;
    socket.emit('room:select-region', { roomId: state.currentRoom.id, regionCode });
  },

  sendRoomChat(text) {
    if (!state.currentRoom?.id || !socket) return;
    socket.emit('room:chat', { roomId: state.currentRoom.id, text });
  },

  joinWorldChat() {
    if (!socket) return;
    socket.emit('chat:world:join', (res) => {
      if (res?.ok) {
        if (Array.isArray(res.messages)) state.worldChatMessages = res.messages.slice(-100);
        if (Array.isArray(res.bots)) state.worldChatBots = res.bots;
        if (Array.isArray(res.dmThreads)) state.dmThreads = res.dmThreads;
        if (Array.isArray(res.groups)) state.chatGroups = res.groups;
      }
    });
  },

  sendWorldChat(text, invite = null, replyTo = null) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      socket.emit('chat:world:send', { text, invite, replyTo }, (res) => {
        resolve(res || { ok: true });
      });
    });
  },

  translateChatText(text, targetLang = 'vi') {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      socket.emit('chat:translate', { text, targetLang }, (res) => {
        resolve(res || { ok: false, error: 'Không dịch được.' });
      });
    });
  },

  fetchDmHistory(peerId) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected || !peerId) {
        resolve({ ok: false, messages: [] });
        return;
      }
      socket.emit('chat:dm:history', { peerId }, (res) => {
        if (res?.ok && Array.isArray(res.messages)) {
          state.dmMessagesByPeer[peerId] = res.messages;
        }
        resolve(res || { ok: false, messages: [] });
      });
    });
  },

  sendDmMessage({ peerId, peerName, peerIcon = '⚔️', text, invite = null, replyTo = null } = {}) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      socket.emit('chat:dm:send', { peerId, peerName, peerIcon, text, invite, replyTo }, (res) => {
        resolve(res || { ok: false, error: 'Gửi tin thất bại.' });
      });
    });
  },

  createChatGroup({ name, initialMembers = [] } = {}) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      socket.emit('chat:group:create', { name, initialMembers }, (res) => {
        if (res?.ok && res.group) {
          const idx = state.chatGroups.findIndex((g) => g.id === res.group.id);
          if (idx >= 0) state.chatGroups[idx] = res.group;
          else state.chatGroups.unshift(res.group);
        }
        resolve(res || { ok: false, error: 'Tạo nhóm thất bại.' });
      });
    });
  },

  joinChatGroup(code) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      socket.emit('chat:group:join', { code }, (res) => {
        if (res?.ok && res.group) {
          const idx = state.chatGroups.findIndex((g) => g.id === res.group.id);
          if (idx >= 0) state.chatGroups[idx] = res.group;
          else state.chatGroups.unshift(res.group);
          if (Array.isArray(res.messages)) state.groupMessagesById[res.group.id] = res.messages;
        }
        resolve(res || { ok: false, error: 'Không tham gia được nhóm.' });
      });
    });
  },

  inviteToChatGroup({ groupId, targetId, targetName, targetIcon = '⚔️' } = {}) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      socket.emit('chat:group:invite', { groupId, targetId, targetName, targetIcon }, (res) => {
        resolve(res || { ok: false });
      });
    });
  },

  leaveChatGroup(groupId) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      socket.emit('chat:group:leave', { groupId }, (res) => {
        if (res?.ok) {
          state.chatGroups = state.chatGroups.filter((g) => g.id !== groupId);
          delete state.groupMessagesById[groupId];
        }
        resolve(res || { ok: false });
      });
    });
  },

  updateChatGroup({ groupId, name = null, avatarIcon = null, avatarUrl = undefined } = {}) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: 'Máy chủ đang cập nhật, vui lòng thử lại sau vài giây.' });
      }, 4500);
      socket.emit('chat:group:update', { groupId, name, avatarIcon, avatarUrl }, (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (res?.ok && res.group?.id) {
          const idx = state.chatGroups.findIndex((g) => g.id === res.group.id);
          if (idx >= 0) state.chatGroups[idx] = { ...state.chatGroups[idx], ...res.group };
        }
        resolve(res || { ok: false, error: 'Không thể cập nhật nhóm.' });
      });
    });
  },

  deleteChatGroup(groupId) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        // Fallback nếu server cũ đang restart/chưa nhận sự kiện delete -> dùng leave để dọn nhóm khỏi giao diện
        socket.emit('chat:group:leave', { groupId }, () => {});
        state.chatGroups = state.chatGroups.filter((g) => g.id !== groupId);
        delete state.groupMessagesById[groupId];
        resolve({ ok: true, deleted: true, groupId });
      }, 3500);
      socket.emit('chat:group:delete', { groupId }, (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (res?.ok) {
          state.chatGroups = state.chatGroups.filter((g) => g.id !== groupId);
          delete state.groupMessagesById[groupId];
        }
        resolve(res || { ok: false, error: 'Không thể giải tán nhóm.' });
      });
    });
  },

  fetchGroupHistory(groupId) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected || !groupId) {
        resolve({ ok: false, messages: [] });
        return;
      }
      socket.emit('chat:group:history', { groupId }, (res) => {
        if (res?.ok && Array.isArray(res.messages)) {
          state.groupMessagesById[groupId] = res.messages;
        }
        resolve(res || { ok: false, messages: [] });
      });
    });
  },

  sendGroupMessage({ groupId, text, invite = null, replyTo = null } = {}) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      socket.emit('chat:group:send', { groupId, text, invite, replyTo }, (res) => {
        resolve(res || { ok: false, error: 'Gửi tin thất bại.' });
      });
    });
  },

  reactToChatMessage({ scope = 'WORLD', messageId, emoji, peerId = null, groupId = null } = {}) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      socket.emit('chat:react', { scope, messageId, emoji, peerId, groupId }, (res) => {
        resolve(res || { ok: false });
      });
    });
  },

  recallChatMessage({ scope = 'WORLD', messageId, peerId = null, groupId = null } = {}) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ.' });
        return;
      }
      socket.emit('chat:recall', { scope, messageId, peerId, groupId }, (res) => {
        resolve(res || { ok: false });
      });
    });
  },

  sendBattleChat(roomId, text) {
    if (!socket || !roomId || !text) return;
    socket.emit('chat:battle:send', { roomId, text });
  },

  onBattleChat(fn) {
    battleChatListeners.add(fn);
    return () => battleChatListeners.delete(fn);
  },

  startRoom(opts = {}) {
    if (!state.currentRoom?.id || !socket) return;
    socket.emit('room:start', { roomId: state.currentRoom.id, ...opts });
  },

  onRoomStarted(fn) {
    startListeners.add(fn);
    return () => startListeners.delete(fn);
  },

  sendPacket(type, payload = {}) {
    if (!socket || !socket.connected) return;
    socket.emit('mp:packet', { type, payload });
  },

  saveMatchSnapshot({ matchId, roomId, snapshot, meta } = {}) {
    if (!snapshot) return;
    if (socket && socket.connected) {
      socket.emit('match:snapshot', { matchId, roomId, snapshot, meta });
    } else if (roomId || matchId) {
      api.post('/matches/active/snapshot', { matchId, roomId, snapshot, meta }).catch(() => {});
    }
  },

  onPacket(fn) {
    packetListeners.add(fn);
    return () => packetListeners.delete(fn);
  },

  onConnect(fn) {
    connectListeners.add(fn);
    return () => connectListeners.delete(fn);
  },

  subscribeRoom(roomId) {
    if (!roomId || !socket || !socket.connected) return;
    socket.emit('room:subscribe', { roomId });
  },

  _lastCacheWriteAt: {},
  cacheSnapshot(roomId, kind, data, force = false) {
    if (!roomId) return;
    const now = Date.now();
    // Chống nghẽn main thread: sessionStorage.setItem là ghi đồng bộ -> chỉ ghi tối đa 1 lần mỗi 3 giây (trừ khi force lúc thoát/beacon)!
    if (!force && this._lastCacheWriteAt[roomId] && now - this._lastCacheWriteAt[roomId] < 3000) {
      return;
    }
    this._lastCacheWriteAt[roomId] = now;
    try {
      sessionStorage.setItem(`${SNAP_PREFIX}${roomId}`, JSON.stringify({ kind, data, ts: now }));
    } catch { /* ignore */ }
  },

  getCachedSnapshot(roomId) {
    if (!roomId) return null;
    try {
      return JSON.parse(sessionStorage.getItem(`${SNAP_PREFIX}${roomId}`) || 'null');
    } catch {
      return null;
    }
  },

  persistSnapshotBeacon(roomId, kind, data) {
    state.cacheSnapshot(roomId, kind, data, true);
  },

  async fetchSeason() {
    const { data } = await api.get('/season');
    state.season = data.season;
    state.empires = data.empires || [];
    return data;
  },

  async reportSeasonBattle(payload = {}) {
    const { data } = await api.post('/season/battle', payload);
    state.season = data.season;
    state.empires = data.empires || [];
    return data;
  },

  async advanceSeason() {
    const { data } = await api.post('/season/advance');
    state.season = data.season;
    state.empires = data.empires || [];
    return data;
  },

  async resetSeason(options = {}) {
    const { data } = await api.post('/season/reset', options);
    state.season = data.season;
    state.empires = data.empires || [];
    return data;
  },

  async fetchSystemConfig() {
    try {
      const { data } = await api.get('/system/config', { params: { _t: Date.now() } });
      if (data?.config) state.systemConfig = data.config;
      return state.systemConfig;
    } catch {
      return state.systemConfig;
    }
  },

  async editSeason(patch = {}) {
    const { data } = await api.patch('/season', patch);
    state.season = data.season;
    state.empires = data.empires || [];
    return data;
  },

  // ========================================================================
  // CHIẾN KHU MÙA GIẢI (22 VÙNG · CHIA MAP #01, #02... · CHIẾN THƯ PvP 25s)
  // ========================================================================
  applyWorldDetail(detail) {
    if (!detail?.world) return detail;
    const prevId = state.activeWorld?.id;
    if (prevId && prevId !== detail.world.id && socket?.connected) {
      socket.emit('world:unsubscribe', { worldId: prevId });
    }
    state.activeWorld = detail.world;
    if (detail.season) state.season = detail.season;
    if (Array.isArray(detail.empires)) state.empires = detail.empires;
    state.worldSeats = Array.isArray(detail.seats) ? detail.seats : [];
    state.myWorldSeat = detail.mySeat || null;
    if (Array.isArray(detail.liveBattles)) state.worldLiveBattles = detail.liveBattles;
    if (socket?.connected) {
      socket.emit('world:subscribe', { worldId: detail.world.id });
    }
    return detail;
  },

  async fetchWorldsOverview() {
    const { data } = await api.get('/worlds/overview');
    state.worldOverview = data;
    return data;
  },

  async loadWorld(worldId) {
    const { data } = await api.get(`/worlds/${worldId}`);
    return state.applyWorldDetail(data);
  },

  async autoJoinWorld(preferredRegion = null) {
    const { data } = await api.post('/worlds/auto-join', { preferredRegion });
    return state.applyWorldDetail(data);
  },

  async createWorld({ mode = 'FRIENDS_PRIVATE', name = '', preferredRegion = null } = {}) {
    const { data } = await api.post('/worlds/create', { mode, name, preferredRegion });
    return state.applyWorldDetail(data);
  },

  async joinWorld(worldIdOrCode, preferredRegion = null) {
    const { data } = await api.post(`/worlds/${encodeURIComponent(String(worldIdOrCode).trim())}/join`, { preferredRegion });
    return state.applyWorldDetail(data);
  },

  async fillFriendsWorldOpponents(worldId = state.activeWorld?.id) {
    if (!worldId) return null;
    const { data } = await api.post(`/worlds/${worldId}/fill-opponents`);
    return state.applyWorldDetail(data);
  },

  async saveWorldFlag(flag, worldId = state.activeWorld?.id) {
    if (!worldId || !flag) return null;
    const { data } = await api.post(`/worlds/${worldId}/flag`, { flag });
    return state.applyWorldDetail(data);
  },

  async leaveWorld(worldId = state.activeWorld?.id) {
    if (!worldId) return;
    await api.post(`/worlds/${worldId}/leave`);
    if (socket?.connected) socket.emit('world:unsubscribe', { worldId });
    if (state.activeWorld?.id === worldId) {
      state.activeWorld = null;
      state.worldSeats = [];
      state.myWorldSeat = null;
      state.worldLiveBattles = [];
    }
  },

  async reportWorldBattle(worldId, payload = {}) {
    const { data } = await api.post(`/worlds/${worldId}/battle`, payload);
    if (data?.world && state.activeWorld?.id === data.world.id) {
      state.activeWorld = data.world;
      if (data.season) state.season = data.season;
      if (Array.isArray(data.empires)) state.empires = data.empires;
      if (Array.isArray(data.seats)) state.worldSeats = data.seats;
    }
    return data;
  },

  inviteFriendToWorld(targetUserId, worldId = state.activeWorld?.id) {
    if (!targetUserId || !worldId) return;
    if (!socket) state.connect();
    socket?.emit('world:invite', { targetUserId, worldId });
  },

  sendWorldChallenge({ worldId, attackerRegionCode, targetRegionCode, theaterMode = 'LAND' }) {
    if (!socket) state.connect();
    socket?.emit('world:challenge', { worldId, attackerRegionCode, targetRegionCode, theaterMode });
  },

  respondWorldChallenge(challengeId, accept = false) {
    if (!challengeId) return;
    state.incomingWorldChallenge = null;
    socket?.emit('world:challenge:respond', { challengeId, accept: Boolean(accept) });
  },

  cancelWorldChallenge(challengeId = state.outgoingWorldChallenge?.challengeId) {
    if (!challengeId) return;
    state.outgoingWorldChallenge = null;
    socket?.emit('world:challenge:cancel', { challengeId });
  },

  notifyWorldBattleEnd(worldId = state.activeWorld?.id, empireCodes = [], { finished = false } = {}) {
    if (!socket?.connected) return;
    socket.emit('world:battle:end', { worldId, empireCodes, finished: Boolean(finished) });
  },

  sendWorldLiveSnapshot(worldId, snapshot) {
    if (!socket?.connected || !worldId || !snapshot) return;
    socket.emit('world:live_snapshot', { worldId, snapshot });
  },

  joinWorldSpectate(worldId, battleId) {
    if (!socket?.connected || !battleId) return;
    socket.emit('world:spectate:join', { worldId, battleId });
  },

  leaveWorldSpectate(battleId) {
    if (!socket?.connected || !battleId) return;
    socket.emit('world:spectate:leave', { battleId });
  },

  onWorldSpectateSnapshot(fn) {
    worldSpectateListeners.add(fn);
    return () => worldSpectateListeners.delete(fn);
  },

  onWorldChallenge(fn) {
    worldChallengeListeners.add(fn);
    return () => worldChallengeListeners.delete(fn);
  },

  onWorldInviteAccepted(fn) {
    worldInviteAcceptedListeners.add(fn);
    return () => worldInviteAcceptedListeners.delete(fn);
  },
});

export function useMultiplayerStore() {
  return state;
}
