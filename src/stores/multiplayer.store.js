import { reactive } from 'vue';
import { io } from 'socket.io-client';
import api, { AUTH_TOKEN_KEY } from '../api/axios.js';
import { t } from '../i18n/index.js';

const SNAP_PREFIX = 'tts_mp_snap_';

let socket = null;
const packetListeners = new Set();
const startListeners = new Set();
const matchFoundListeners = new Set();
const friendListeners = new Set();
const connectListeners = new Set();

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
  mmQueue: null,
  lastMatched: null,
  incomingInvites: [],
  inviteNotice: '',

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
      if (state.currentRoom?.id) {
        socket.emit('room:subscribe', { roomId: state.currentRoom.id });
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

    socket.on('room:started', ({ room } = {}) => {
      if (room && state.currentRoom?.id === room.id) {
        state.currentRoom = room;
      }
      for (const fn of startListeners) {
        try { fn(room); } catch { /* ignore */ }
      }
    });

    socket.on('season:updated', ({ season, empires } = {}) => {
      if (season) state.season = season;
      if (Array.isArray(empires)) state.empires = empires;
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

  async editSeason(patch = {}) {
    const { data } = await api.patch('/season', patch);
    state.season = data.season;
    state.empires = data.empires || [];
    return data;
  },
});

export function useMultiplayerStore() {
  return state;
}
