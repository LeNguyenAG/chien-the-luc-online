import crypto from 'node:crypto';
import pool from '../config/db.js';
import {
  applyRankMatchDelta,
  evaluateMatchPerformance,
  getRankTier,
} from '../../../src/data/rank.data.js';
import { broadcastRooms, getRoomById, getRoomRawById } from './room.service.js';
import { getGlobalChatLeaderboardEntries, recordBotMatchMemory } from './worldChat.service.js';

const DEFAULT_REGIONS = ['TU_LE', 'KINH_CHAU', 'DUONG_CHAU', 'KY_CHAU', 'ICH_CHAU', 'LUONG_CHAU'];

// Toàn bộ 22 vùng đất Tam Quốc kèm danh sách vùng giáp ranh để tự động xoay vòng map cân bằng cho mọi số lượng người chơi (2-6)
const REGION_ADJACENCY = Object.freeze({
  TAY_VUC: ['LUONG_CHAU', 'KHUONG'],
  KHUONG: ['TAY_VUC', 'LUONG_CHAU', 'ICH_CHAU'],
  LUONG_CHAU: ['TAY_VUC', 'KHUONG', 'ICH_CHAU', 'TU_LE', 'TINH_CHAU', 'HUNG_NO'],
  ICH_CHAU: ['KHUONG', 'LUONG_CHAU', 'TU_LE', 'KINH_CHAU', 'NAM_MAN'],
  NAM_MAN: ['ICH_CHAU', 'GIAO_CHAU', 'LAM_AP'],
  LAM_AP: ['NAM_MAN', 'GIAO_CHAU'],
  GIAO_CHAU: ['NAM_MAN', 'LAM_AP', 'KINH_CHAU', 'SON_VIET', 'DUONG_CHAU'],
  SON_VIET: ['GIAO_CHAU', 'DUONG_CHAU'],
  DUONG_CHAU: ['GIAO_CHAU', 'SON_VIET', 'KINH_CHAU', 'DU_CHAU', 'TU_CHAU'],
  KINH_CHAU: ['ICH_CHAU', 'TU_LE', 'DU_CHAU', 'DUONG_CHAU', 'GIAO_CHAU'],
  DU_CHAU: ['TU_LE', 'KINH_CHAU', 'DUONG_CHAU', 'TU_CHAU', 'DUYEN_CHAU'],
  TU_LE: ['LUONG_CHAU', 'ICH_CHAU', 'KINH_CHAU', 'DU_CHAU', 'DUYEN_CHAU', 'KY_CHAU', 'TINH_CHAU'],
  TINH_CHAU: ['LUONG_CHAU', 'TU_LE', 'KY_CHAU', 'U_CHAU', 'HUNG_NO'],
  HUNG_NO: ['LUONG_CHAU', 'TINH_CHAU', 'TIEN_TI'],
  TIEN_TI: ['HUNG_NO', 'U_CHAU', 'O_HOAN'],
  KY_CHAU: ['TINH_CHAU', 'TU_LE', 'DUYEN_CHAU', 'THANH_CHAU', 'U_CHAU'],
  U_CHAU: ['TINH_CHAU', 'KY_CHAU', 'TIEN_TI', 'O_HOAN', 'CAO_CAU_LY'],
  O_HOAN: ['TIEN_TI', 'U_CHAU', 'CAO_CAU_LY'],
  CAO_CAU_LY: ['U_CHAU', 'O_HOAN'],
  DUYEN_CHAU: ['TU_LE', 'DU_CHAU', 'TU_CHAU', 'THANH_CHAU', 'KY_CHAU'],
  TU_CHAU: ['DU_CHAU', 'DUYEN_CHAU', 'THANH_CHAU', 'DUONG_CHAU'],
  THANH_CHAU: ['KY_CHAU', 'DUYEN_CHAU', 'TU_CHAU'],
});
const ALL_22_REGIONS = Object.keys(REGION_ADJACENCY);
const lastRegionByUser = new Map(); // userId -> regionId trận gần nhất (chống lặp map liên tiếp)
let lastGlobalRegionId = null;

/**
 * Bốc ngẫu nhiên 1 vùng đất chính (`regionId`) từ 22 vùng và mở rộng cụm liền kề đủ cho `targetPlayers` phe (2..6),
 * ưu tiên vùng có nhiều nhánh nối khi phòng đông (>= 4 người) và chống lặp ngay lập tức với trận trước đó.
 */
export function pickRandomMatchTheater(targetPlayers = 2, userIds = []) {
  const count = Math.min(6, Math.max(2, Number(targetPlayers) || 2));
  const blocked = new Set();
  if (lastGlobalRegionId) blocked.add(lastGlobalRegionId);
  for (const uid of userIds || []) {
    const prev = lastRegionByUser.get(uid);
    if (prev) blocked.add(prev);
  }

  // Ưu tiên các vùng có đủ độ mở biên giới (>= 3 vùng kề) khi phòng đông người
  const preferredPool = count >= 4
    ? ALL_22_REGIONS.filter((r) => (REGION_ADJACENCY[r]?.length || 0) >= 3)
    : ALL_22_REGIONS;
  let candidates = preferredPool.filter((r) => !blocked.has(r));
  if (candidates.length === 0) candidates = ALL_22_REGIONS.filter((r) => r !== lastGlobalRegionId);
  if (candidates.length === 0) candidates = ALL_22_REGIONS;

  const regionId = candidates[Math.floor(Math.random() * candidates.length)];
  const cluster = [regionId];
  const visited = new Set([regionId]);
  const bfsQueue = [regionId];
  let qHead = 0;
  while (cluster.length < count && qHead < bfsQueue.length) {
    const cur = bfsQueue[qHead++];
    const nbs = [...(REGION_ADJACENCY[cur] || [])].sort(() => Math.random() - 0.5);
    for (const nb of nbs) {
      if (visited.has(nb)) continue;
      visited.add(nb);
      cluster.push(nb);
      bfsQueue.push(nb);
      if (cluster.length >= count) break;
    }
  }
  // Fallback an toàn nếu cần thêm vùng
  for (const r of ALL_22_REGIONS) {
    if (cluster.length >= count) break;
    if (!visited.has(r)) { visited.add(r); cluster.push(r); }
  }

  lastGlobalRegionId = regionId;
  for (const uid of userIds || []) {
    if (uid) lastRegionByUser.set(uid, regionId);
  }
  if (lastRegionByUser.size > 1000) lastRegionByUser.clear();

  return { regionId, factionRegions: cluster.slice(0, count) };
}
const RANK_EXPAND_INTERVAL_MS = 3000; // Mở rộng biên độ rank mỗi 3 giây chờ để người thật luôn gặp nhau trước khi lấp bot
const TICK_INTERVAL_MS = 1500;
const BOT_FILL_MIN_MS = 15000;
const BOT_FILL_MAX_MS = 19000;

// Queue lưu trong RAM để độ trễ cực thấp (tự tắt timer khi rỗng để tiết kiệm CPU trên Render)
// Hỗ trợ cả người chơi đơn (party 1 người) lẫn tổ đội bạn bè trong phòng (party 2..5 người)
const queueByBucket = new Map(); // key: `ranked:${targetPlayers}` -> Map<partyId, partyEntry>
const userBucketMap = new Map(); // userId -> { key, partyId }
const recordedMatchKeys = new Map(); // `${matchKey}:${userId}` -> { matchId, ts } (chống cộng sao trùng)
const activeMatchedRooms = new Map(); // roomId -> { matchKey, roomId, roomCode, roomName, mode, teamSize, targetPlayers, humanCount, participants, createdAt }
const activeMatches = new Map(); // matchId -> { matchId, roomId, matchKey, mode, title, isRanked, teamSize, room, matched, participants, snapshot, startedAt, updatedAt, activeUsers: Set<userId> }
const userActiveMatch = new Map(); // userId -> matchId
const ACTIVE_MATCH_TTL_MS = 35 * 60 * 1000;
let liveSnapshotGetter = null;

export function attachLiveSnapshotGetter(fn) {
  liveSnapshotGetter = typeof fn === 'function' ? fn : null;
}

export function getActiveMatchSnapshotByRoom(roomId) {
  if (!roomId) return null;
  const direct = activeMatches.get(`mm-${roomId}`);
  if (direct?.snapshot) return { data: direct.snapshot, ts: direct.updatedAt || Date.now() };
  for (const sess of activeMatches.values()) {
    if (sess.roomId === roomId && sess.snapshot) {
      return { data: sess.snapshot, ts: sess.updatedAt || Date.now() };
    }
  }
  return null;
}

function pruneActiveMatches() {
  const cutoff = Date.now() - ACTIVE_MATCH_TTL_MS;
  for (const [mid, sess] of activeMatches.entries()) {
    if ((sess.updatedAt || sess.startedAt || 0) < cutoff || !sess.activeUsers?.size) {
      for (const uid of sess.activeUsers || []) {
        if (userActiveMatch.get(uid) === mid) userActiveMatch.delete(uid);
      }
      activeMatches.delete(mid);
    }
  }
}

export function registerActiveMatchSession({
  matchId,
  roomId = null,
  matchKey = null,
  mode = 'multiplayer',
  title = 'Trận Đấu Online',
  isRanked = false,
  teamSize = 2,
  room = null,
  matched = null,
  participants = [],
  humanUserIds = [],
} = {}) {
  const id = String(matchId || matchKey || (roomId ? `mm-${roomId}` : '')).trim();
  if (!id) return null;
  const now = Date.now();
  const prev = activeMatches.get(id);
  const usersSet = new Set(prev?.activeUsers || []);
  for (const uid of humanUserIds) {
    if (!uid) continue;
    usersSet.add(uid);
    userActiveMatch.set(uid, id);
  }
  const session = {
    matchId: id,
    roomId: roomId || prev?.roomId || null,
    matchKey: matchKey || prev?.matchKey || id,
    mode: mode === 'campaign' ? 'campaign' : 'multiplayer',
    title: String(title || prev?.title || 'Trận Đấu Online').slice(0, 140),
    isRanked: Boolean(isRanked || prev?.isRanked),
    teamSize: Number(teamSize || prev?.teamSize || 2),
    room: room || prev?.room || null,
    matched: matched || prev?.matched || null,
    participants: participants?.length ? participants : (prev?.participants || []),
    snapshot: prev?.snapshot || null,
    startedAt: prev?.startedAt || now,
    updatedAt: now,
    activeUsers: usersSet,
  };
  activeMatches.set(id, session);
  if (activeMatches.size > 400) pruneActiveMatches();
  return session;
}

export function saveActiveMatchSnapshot(userId, { matchId = null, roomId = null, snapshot = null, meta = null } = {}) {
  if (!snapshot || typeof snapshot !== 'object') return false;
  const resolvedId = String(matchId || (roomId ? `mm-${roomId}` : '') || userActiveMatch.get(userId) || '').trim();
  if (!resolvedId) return false;
  let sess = activeMatches.get(resolvedId);
  if (!sess && roomId) {
    const cached = activeMatchedRooms.get(roomId);
    sess = registerActiveMatchSession({
      matchId: resolvedId,
      roomId,
      matchKey: resolvedId,
      mode: 'multiplayer',
      title: meta?.title || cached?.roomName || 'Trận Đấu Online',
      isRanked: Boolean(meta?.isRanked || cached),
      teamSize: Number(meta?.teamSize || cached?.targetPlayers || 2),
      matched: cached || null,
      participants: cached?.participants || [],
      humanUserIds: [userId],
    });
  }
  if (!sess) return false;
  if (userId) {
    sess.activeUsers.add(userId);
    userActiveMatch.set(userId, resolvedId);
  }
  sess.snapshot = snapshot;
  sess.updatedAt = Date.now();
  return true;
}

export async function getActiveMatchForUser(userId) {
  pruneActiveMatches();
  const mid = userActiveMatch.get(userId);
  if (!mid) return null;
  const sess = activeMatches.get(mid);
  if (!sess || !sess.activeUsers?.has(userId)) {
    userActiveMatch.delete(userId);
    return null;
  }
  if (sess.roomId) {
    const raw = await getRoomRawById(sess.roomId);
    if (!raw || raw.status !== 'PLAYING') {
      clearActiveMatchForUser(userId, mid);
      return null;
    }
    const prevRoom = sess.room;
    const freshRoom = await getRoomById(sess.roomId);
    if (freshRoom) {
      // Giữ nguyên thông tin bản đồ/vùng đã khởi tạo (không lưu trong cột DB nên dễ bị mất nếu ghi đè thẳng!)
      freshRoom.regionId = prevRoom?.regionId || sess.matched?.regionId || null;
      freshRoom.factionRegions = prevRoom?.factionRegions || sess.matched?.factionRegions || null;
      freshRoom.slotTeams = prevRoom?.slotTeams || null;
      freshRoom.factionCount = prevRoom?.factionCount || sess.teamSize || freshRoom.maxPlayers;
      sess.room = freshRoom;
    }
  }
  const liveSnap = sess.roomId && liveSnapshotGetter ? liveSnapshotGetter(sess.roomId) : null;
  const bestSnap = (liveSnap?.data && Number(liveSnap.ts || 0) >= Number(sess.updatedAt || 0))
    ? liveSnap.data
    : (sess.snapshot || liveSnap?.data || null);
  const selectedCodes = Array.isArray(sess.room?.factionRegions) && sess.room.factionRegions.length >= 2
    ? [...sess.room.factionRegions]
    : (Array.isArray(sess.matched?.factionRegions) && sess.matched.factionRegions.length >= 2
      ? [...sess.matched.factionRegions]
      : (sess.room?.players || []).map((p) => p.regionCode).filter(Boolean));
  return {
    fromServer: true,
    matchId: sess.matchId,
    roomId: sess.roomId,
    matchKey: sess.matchKey,
    mode: sess.mode,
    title: sess.title,
    isRanked: sess.isRanked,
    teamSize: sess.teamSize,
    factionCount: Number(sess.room?.factionCount || sess.matched?.targetPlayers || sess.teamSize || 2),
    selectedCodes,
    slotTeams: Array.isArray(sess.room?.slotTeams) ? [...sess.room.slotTeams] : null,
    room: sess.room,
    matched: sess.matched,
    participants: sess.participants,
    snapshot: bestSnap,
    elapsed: Number(bestSnap?.elapsed || Math.floor((Date.now() - sess.startedAt) / 1000)),
    startedAt: sess.startedAt,
    updatedAt: Math.max(Number(sess.updatedAt || 0), Number(liveSnap?.ts || 0)),
  };
}

export function clearActiveMatchForUser(userId, matchId = null) {
  const mid = matchId || userActiveMatch.get(userId);
  if (userId && (!matchId || userActiveMatch.get(userId) === matchId)) {
    userActiveMatch.delete(userId);
  }
  if (!mid) return;
  const sess = activeMatches.get(mid);
  if (!sess) return;
  if (userId) sess.activeUsers.delete(userId);
  if (!sess.activeUsers.size) activeMatches.delete(mid);
}

let tickTimer = null;
let ioRef = null;
let mmSweepTimer = null;
const MM_MEMORY_TTL_MS = 2 * 3600 * 1000; // Dọn các cache phụ cũ hơn 2 giờ để chạy 24/7 không phình RAM
const MM_SWEEP_INTERVAL_MS = 20 * 60 * 1000;
const WIN_TRADE_WINDOW_MS = 2 * 3600 * 1000; // Cửa sổ chống gặp lặp 1v1 cày Rank (2 giờ)
const MAX_RANKED_1V1_SAME_PAIR = 2; // Tối đa 1 trận 1v1/2h giữa 2 người chơi thật giống nhau (từ trận thứ 2 chặn ghép lại)
const recentRankedPairs = new Map(); // key: "uidA::uidB" (sorted) -> number[] timestamps

function pairKey(uidA, uidB) {
  return [String(uidA), String(uidB)].sort().join('::');
}

function recordRankedPairMatch(uidA, uidB, now = Date.now()) {
  if (!uidA || !uidB || uidA === uidB) return;
  const k = pairKey(uidA, uidB);
  const list = (recentRankedPairs.get(k) || []).filter((ts) => now - ts < WIN_TRADE_WINDOW_MS);
  list.push(now);
  recentRankedPairs.set(k, list);
  if (recentRankedPairs.size > 3000) {
    const oldest = recentRankedPairs.keys().next().value;
    if (oldest) recentRankedPairs.delete(oldest);
  }
}

function isPairOver1v1Limit(uidA, uidB, now = Date.now()) {
  if (!uidA || !uidB || uidA === uidB) return true;
  const list = (recentRankedPairs.get(pairKey(uidA, uidB)) || []).filter((ts) => now - ts < WIN_TRADE_WINDOW_MS);
  return list.length >= MAX_RANKED_1V1_SAME_PAIR;
}

async function areUsersFriends(uidA, uidB) {
  if (!uidA || !uidB || uidA === uidB) return false;
  try {
    const [rows] = await pool.query(
      `SELECT 1 FROM friendships
       WHERE status = 'accepted'
         AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))
       LIMIT 1`,
      [uidA, uidB, uidB, uidA],
    );
    return rows.length > 0;
  } catch {
    return false;
  }
}

export function sweepMatchmakingMemory(now = Date.now()) {
  let removed = 0;
  for (const [pk, list] of recentRankedPairs.entries()) {
    const fresh = list.filter((ts) => now - ts < WIN_TRADE_WINDOW_MS);
    if (!fresh.length) {
      recentRankedPairs.delete(pk);
      removed += 1;
    } else if (fresh.length !== list.length) {
      recentRankedPairs.set(pk, fresh);
    }
  }
  for (const [k, v] of recordedMatchKeys.entries()) {
    if (now - Number(v?.ts || 0) > MM_MEMORY_TTL_MS) {
      recordedMatchKeys.delete(k);
      removed += 1;
    }
  }
  if (recordedMatchKeys.size > 2000) {
    let drop = recordedMatchKeys.size - 1500;
    for (const k of recordedMatchKeys.keys()) {
      recordedMatchKeys.delete(k);
      removed += 1;
      drop -= 1;
      if (drop <= 0) break;
    }
  }
  for (const [rid, info] of activeMatchedRooms.entries()) {
    if (now - Number(info?.createdAt || 0) > MM_MEMORY_TTL_MS) {
      activeMatchedRooms.delete(rid);
      removed += 1;
    }
  }
  if (activeMatchedRooms.size > 500) {
    let drop = activeMatchedRooms.size - 400;
    for (const k of activeMatchedRooms.keys()) {
      activeMatchedRooms.delete(k);
      removed += 1;
      drop -= 1;
      if (drop <= 0) break;
    }
  }
  if (lastRegionByUser.size > 2000) {
    let drop = lastRegionByUser.size - 1600;
    for (const k of lastRegionByUser.keys()) {
      lastRegionByUser.delete(k);
      removed += 1;
      drop -= 1;
      if (drop <= 0) break;
    }
  }
  pruneActiveMatches();
  return removed;
}

function bucketKey(mode, teamSize) {
  const safeMode = mode === 'solo' ? 'solo' : 'team';
  const targetPlayers = safeMode === 'solo' ? 2 : Math.max(2, Math.min(6, Math.floor(Number(teamSize) || 2)));
  // Gộp chung mọi hàng đợi cùng số người chơi (vd: Đấu Đơn 1v1 và 2P đều vào ranked:2 để 2 người thật LUÔN gặp nhau, không bị kẹp bot!)
  return {
    key: `ranked:${targetPlayers}`,
    mode: targetPlayers === 2 ? 'solo' : 'team',
    targetPlayers,
  };
}

function allowedRankGap(entry, now) {
  const waited = Math.max(0, now - entry.joinedAt);
  return Math.min(9, 2 + Math.floor(waited / RANK_EXPAND_INTERVAL_MS) * 2);
}

function totalQueuedCount() {
  let sum = 0;
  for (const map of queueByBucket.values()) {
    for (const party of map.values()) sum += (party.members?.length || 1);
  }
  return sum;
}

function ensureTicker() {
  if (tickTimer || totalQueuedCount() === 0) return;
  tickTimer = setInterval(() => {
    runMatchmakingTick().catch((err) => console.error('[MM TICK]', err));
    if (totalQueuedCount() === 0 && tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }, TICK_INTERVAL_MS);
}

export function attachMatchmakingIO(io) {
  ioRef = io;
  if (!mmSweepTimer) {
    mmSweepTimer = setInterval(() => {
      sweepMatchmakingMemory();
    }, MM_SWEEP_INTERVAL_MS);
    if (mmSweepTimer.unref) mmSweepTimer.unref();
  }
}

export async function getUserRankSnapshot(userId) {
  await pool.query(
    `INSERT IGNORE INTO user_ranks (user_id, rank_tier, rank_tier_index, rank_stars, rank_points, peak_rank)
     VALUES (?, 'SAT', 0, 0, 0, 'SAT')`,
    [userId],
  );
  const [rows] = await pool.query('SELECT * FROM user_ranks WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0];
}

export async function joinQueue({ user, socketId, mode = 'solo', teamSize = 2, partyUsers = null, sourceRoomId = null }) {
  const rawUsers = Array.isArray(partyUsers) && partyUsers.length > 0 ? partyUsers : [user];
  // Rời hàng đợi cũ của tất cả thành viên tổ đội trước khi vào hàng mới
  for (const u of rawUsers) {
    if (u?.id) leaveQueue(u.id);
  }

  let requestedPlayers = mode === 'solo' ? 2 : Math.max(4, Math.min(6, Math.floor(Number(teamSize) || 4)));
  // Nếu đi theo tổ đội bạn bè (>=2 người): BẮT BUỘC đánh Tổ Đội 2v2 (4P) hoặc 3v3 (6P) để cả tổ đội CÙNG 1 PHE chống kẻ địch ngẫu nhiên,
  // TUYỆT ĐỐI KHÔNG cho bạn bè tự đối đầu nhau để gian lận leo Rank!
  if (rawUsers.length >= 2) {
    requestedPlayers = rawUsers.length >= 3 ? 6 : (requestedPlayers >= 6 ? 6 : 4);
  } else if (mode === 'team') {
    requestedPlayers = requestedPlayers >= 6 ? 6 : 4;
  }
  const effectiveMode = rawUsers.length >= 2 || requestedPlayers >= 4 ? 'team' : 'solo';
  const { key, mode: safeMode, targetPlayers } = bucketKey(effectiveMode, requestedPlayers);

  const members = [];
  for (const u of rawUsers) {
    const rankRow = await getUserRankSnapshot(u.id);
    const tier = getRankTier(rankRow?.rank_tier || 'SAT');
    members.push({
      userId: u.id,
      socketId: u.id === user.id ? socketId : null,
      username: u.username,
      displayName: u.displayName,
      rankTier: tier.code,
      rankTierIndex: tier.index,
      rankName: tier.name,
      rankIcon: tier.icon,
      rankStars: Number(rankRow?.rank_stars || 0),
    });
  }

  const now = Date.now();
  const botFillDelay = BOT_FILL_MIN_MS + Math.floor(Math.random() * (BOT_FILL_MAX_MS - BOT_FILL_MIN_MS + 1));
  const partyId = sourceRoomId ? `party:${sourceRoomId}` : `solo:${user.id}`;
  const avgRankIdx = members.reduce((s, m) => s + m.rankTierIndex, 0) / Math.max(1, members.length);

  const partyEntry = {
    partyId,
    leaderUserId: user.id,
    sourceRoomId: sourceRoomId || null,
    members,
    rankTierIndex: avgRankIdx,
    mode: safeMode,
    teamSize: safeMode === 'solo' ? 1 : targetPlayers,
    targetPlayers,
    joinedAt: now,
    botFillAt: now + botFillDelay,
  };

  if (!queueByBucket.has(key)) queueByBucket.set(key, new Map());
  queueByBucket.get(key).set(partyId, partyEntry);
  for (const m of members) {
    userBucketMap.set(m.userId, { key, partyId });
  }
  ensureTicker();

  let bucketHumans = 0;
  for (const p of queueByBucket.get(key).values()) bucketHumans += p.members.length;
  return {
    key,
    partyId,
    sourceRoomId: sourceRoomId || null,
    mode: safeMode,
    teamSize: partyEntry.teamSize,
    targetPlayers,
    partySize: members.length,
    memberUserIds: members.map((m) => m.userId),
    queueSize: bucketHumans,
    joinedAt: now,
    estimatedBotFillSec: Math.round(botFillDelay / 1000),
  };
}

export function leaveQueue(userId) {
  const ref = userBucketMap.get(userId);
  if (!ref) return { left: false, memberUserIds: [] };
  const { key, partyId } = ref;
  const bucket = queueByBucket.get(key);
  let memberUserIds = [userId];
  if (bucket) {
    const party = bucket.get(partyId);
    if (party?.members?.length) {
      memberUserIds = party.members.map((m) => m.userId);
    }
    bucket.delete(partyId);
    if (bucket.size === 0) queueByBucket.delete(key);
  }
  for (const uid of memberUserIds) {
    userBucketMap.delete(uid);
  }
  if (totalQueuedCount() === 0 && tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
  return { left: true, memberUserIds };
}

export function getQueueStatus() {
  const summary = {};
  for (const [k, map] of queueByBucket.entries()) {
    let cnt = 0;
    for (const p of map.values()) cnt += (p.members?.length || 1);
    summary[k] = cnt;
  }
  return { total: totalQueuedCount(), buckets: summary };
}

async function pickBotsNearRank(avgTierIndex, count, excludeIds = []) {
  if (count <= 0) return [];
  const excluded = new Set((excludeIds || []).map((id) => String(id)));
  const targetTier = Math.round(Number(avgTierIndex) || 0);

  // Đồng bộ tuyệt đối: Đấu Rank lấy thẳng từ 34 tài khoản AI Toàn Cầu (cùng bộ với Chat & BXH Mùa 1)
  const poolBots = getGlobalChatLeaderboardEntries()
    .filter((b) => !excluded.has(String(b.user_id)))
    .map((b) => ({
      entry: b,
      dist: Math.abs(Number(b.rank_tier_index || 0) - targetTier),
      jitter: Math.random(),
    }))
    .sort((a, b) => (a.dist - b.dist) || (a.jitter - b.jitter))
    .slice(0, count);

  return poolBots.map(({ entry: r }) => {
    const t = getRankTier(r.rank_tier);
    return {
      userId: r.user_id,
      username: r.username,
      displayName: r.display_name,
      avatarUrl: r.avatar_url || null,
      isBot: true,
      rankTier: t.code,
      rankTierIndex: t.index,
      rankName: t.name,
      rankIcon: t.icon,
      rankStars: Number(r.rank_stars || 0),
    };
  });
}

async function createMatchedRoom(parties, bots, mode, targetPlayers) {
  const roomId = crypto.randomUUID();
  const code = `RK${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const humans = parties.flatMap((p) => p.members.map((m) => ({ ...m, partyId: p.partyId })));
  const host = humans[0];
  const useTwoTeams = mode === 'team' && targetPlayers >= 4 && targetPlayers % 2 === 0;
  const roomName = targetPlayers === 2
    ? `Đấu Rank 1v1 #${code}`
    : useTwoTeams
      ? `Đấu Rank ${targetPlayers / 2}v${targetPlayers / 2} #${code}`
      : `Đấu Rank ${targetPlayers} Người #${code}`;

  await pool.query(
    `INSERT INTO rooms (id, code, name, host_user_id, is_private, password_hash, max_players, status)
     VALUES (?, ?, ?, ?, 0, NULL, ?, 'PLAYING')`,
    [roomId, code, roomName, host.userId, targetPlayers],
  );

  // Giữ bạn bè chung tổ đội ở CÙNG ĐỘI (TEAM_1 / TEAM_2) khi đánh 2v2 / 3v3 Team Rank
  const halfCap = Math.floor(targetPlayers / 2);
  const team1 = [];
  const team2 = [];

  if (useTwoTeams) {
    for (const p of parties) {
      const mList = p.members.map((m) => ({ ...m, isBot: false }));
      if (team1.length + mList.length <= halfCap) {
        team1.push(...mList);
      } else if (team2.length + mList.length <= halfCap) {
        team2.push(...mList);
      } else {
        for (const m of mList) {
          if (team1.length < halfCap) team1.push(m);
          else team2.push(m);
        }
      }
    }
    for (const b of bots) {
      if (team1.length < halfCap) team1.push(b);
      else team2.push(b);
    }
  }

  const all = useTwoTeams
    ? [
        ...team1.map((p) => ({ ...p, assignedTeam: 'TEAM_1' })),
        ...team2.map((p) => ({ ...p, assignedTeam: 'TEAM_2' })),
      ]
    : [
        ...humans.map((h) => ({ ...h, isBot: false, assignedTeam: 'FFA' })),
        ...bots.map((b) => ({ ...b, assignedTeam: 'FFA' })),
      ];

  const { regionId, factionRegions } = pickRandomMatchTheater(targetPlayers, humans.map((h) => h.userId));

  const participants = all.map((p, idx) => ({
    userId: p.userId,
    username: p.username,
    displayName: p.displayName,
    isBot: Boolean(p.isBot),
    isHost: !p.isBot && p.userId === host.userId,
    slotIndex: idx,
    factionId: `F${idx + 1}`,
    regionCode: factionRegions[idx] || DEFAULT_REGIONS[idx % DEFAULT_REGIONS.length],
    teamId: p.assignedTeam || 'FFA',
    rankTier: p.rankTier,
    rankName: p.rankName,
    rankIcon: p.rankIcon,
    rankStars: p.rankStars,
  }));

  for (const h of participants.filter((p) => !p.isBot)) {
    await pool.query(
      `INSERT INTO room_players (room_id, user_id, slot_index, region_code, team_id, is_ready)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [roomId, h.userId, h.slotIndex, h.regionCode, h.teamId],
    );
  }

  // Giải phóng các phòng chờ party tạm (nếu tổ đội xuất phát từ phòng chờ) để không kẹt phòng rác
  for (const p of parties) {
    if (p.sourceRoomId && p.sourceRoomId !== roomId) {
      await pool.query("UPDATE rooms SET status = 'FINISHED' WHERE id = ? AND status = 'WAITING'", [p.sourceRoomId]).catch(() => {});
    }
  }

  const room = await getRoomById(roomId);
  if (room) {
    room.regionId = regionId;
    room.factionRegions = factionRegions;
    room.slotTeams = participants.map((p) => p.teamId);
    room.factionCount = targetPlayers;
  }
  const matchPayload = {
    matchKey: `mm-${roomId}`,
    roomId,
    roomCode: code,
    roomName,
    regionId,
    factionRegions,
    slotTeams: participants.map((p) => p.teamId),
    mode: targetPlayers === 2 ? 'solo' : mode,
    teamSize: targetPlayers === 2 ? 1 : targetPlayers,
    targetPlayers,
    humanCount: humans.length,
    botCount: bots.length,
    room,
    participants,
  };

  // Lưu danh sách đầy đủ người thật + Bot trong RAM để luôn ghi nhận chính xác khi trận kết thúc
  if (targetPlayers === 2 && humans.length === 2) {
    recordRankedPairMatch(humans[0].userId, humans[1].userId);
  }
  activeMatchedRooms.set(roomId, {
    matchKey: matchPayload.matchKey,
    roomId,
    roomCode: code,
    roomName,
    regionId,
    factionRegions,
    mode: matchPayload.mode,
    isRanked: true,
    teamSize: matchPayload.teamSize,
    targetPlayers,
    humanCount: humans.length,
    participants,
    createdAt: Date.now(),
  });
  registerActiveMatchSession({
    matchId: matchPayload.matchKey,
    roomId,
    matchKey: matchPayload.matchKey,
    mode: 'multiplayer',
    title: roomName,
    isRanked: true,
    teamSize: targetPlayers,
    room,
    matched: matchPayload,
    participants,
    humanUserIds: humans.map((h) => h.userId),
  });
  if (activeMatchedRooms.size > 500) {
    const cutoff = Date.now() - ACTIVE_MATCH_TTL_MS;
    for (const [rid, info] of activeMatchedRooms.entries()) {
      if (info.createdAt < cutoff) activeMatchedRooms.delete(rid);
    }
  }

  return matchPayload;
}

function notifyMatchFound(payload, humans) {
  if (!ioRef) return;
  for (const h of humans) {
    const channel = `user:${h.userId}`;
    const roomSockets = ioRef.sockets.adapter.rooms.get(channel);
    if (roomSockets) {
      for (const sid of roomSockets) {
        const s = ioRef.sockets.sockets.get(sid);
        if (s) s.join(`room:${payload.roomId}`);
      }
    }
    const me = payload.participants.find((p) => p.userId === h.userId);
    ioRef.to(channel).emit('mm:found', {
      ...payload,
      mySlotIndex: me?.slotIndex ?? 0,
      myFactionId: me?.factionId || 'F1',
      isHost: Boolean(me?.isHost),
    });
  }
}

export async function runMatchmakingTick() {
  const now = Date.now();

  for (const [key, bucket] of queueByBucket.entries()) {
    if (bucket.size === 0) continue;
    const parties = Array.from(bucket.values()).sort((a, b) => a.joinedAt - b.joinedAt);
    const consumed = new Set();

    for (let i = 0; i < parties.length; i += 1) {
      const anchor = parties[i];
      if (consumed.has(anchor.partyId)) continue;

      const selectedParties = [anchor];
      let humanTotal = anchor.members.length;
      const anchorGap = allowedRankGap(anchor, now);

      // Ưu tiên gom các tổ đội / người chơi thật có bậc rank gần nhau trước (không bao giờ kẹp bot nếu đã đủ người thật!)
      const candidates = parties
        .filter((e) => !consumed.has(e.partyId) && e.partyId !== anchor.partyId)
        .sort((a, b) => Math.abs(a.rankTierIndex - anchor.rankTierIndex) - Math.abs(b.rankTierIndex - anchor.rankTierIndex));

      for (const cand of candidates) {
        if (humanTotal >= anchor.targetPlayers) break;
        if (humanTotal + cand.members.length > anchor.targetPlayers) continue;
        const maxGap = Math.max(anchorGap, allowedRankGap(cand, now));
        if (Math.abs(cand.rankTierIndex - anchor.rankTierIndex) > maxGap) continue;
        // CHỐNG GIAN LẬN RANK 1v1 (WIN-TRADING / CLONE): không ghép 2 người là bạn bè hoặc đã gặp nhau nhiều lần gần đây vào đối đầu 1v1!
        if (anchor.targetPlayers === 2 && anchor.members.length === 1 && cand.members.length === 1) {
          const uidA = anchor.members[0].userId;
          const uidB = cand.members[0].userId;
          if (isPairOver1v1Limit(uidA, uidB, now)) continue;
          if (await areUsersFriends(uidA, uidB)) continue;
        }
        selectedParties.push(cand);
        humanTotal += cand.members.length;
      }

      const isFullWithHumans = humanTotal >= anchor.targetPlayers;
      const shouldFillBots = !isFullWithHumans && now >= anchor.botFillAt;

      if (!isFullWithHumans && !shouldFillBots) continue;

      // Xóa tất cả party trong nhóm khỏi queue ngay lập tức trước khi await DB để tránh ghép trùng
      const allHumans = [];
      for (const p of selectedParties) {
        consumed.add(p.partyId);
        bucket.delete(p.partyId);
        for (const m of p.members) {
          userBucketMap.delete(m.userId);
          allHumans.push(m);
        }
      }

      try {
        let bots = [];
        if (shouldFillBots) {
          const avgTier = allHumans.reduce((s, m) => s + m.rankTierIndex, 0) / Math.max(1, allHumans.length);
          const needed = Math.max(0, anchor.targetPlayers - allHumans.length);
          bots = await pickBotsNearRank(avgTier, needed, allHumans.map((m) => m.userId));
        }
        const matchPayload = await createMatchedRoom(selectedParties, bots, anchor.mode, anchor.targetPlayers);
        notifyMatchFound(matchPayload, allHumans);
        if (ioRef) broadcastRooms(ioRef).catch(() => {});
      } catch (err) {
        console.error('[MM CREATE ROOM]', err);
      }
    }

    if (bucket.size === 0) queueByBucket.delete(key);
  }
}

async function getRoomParticipantsFromDb(roomId) {
  if (!roomId) return [];
  const [rows] = await pool.query(
    `SELECT rp.user_id, rp.slot_index, rp.team_id,
            u.display_name, u.username, u.is_bot,
            COALESCE(r.rank_tier, 'SAT') AS rank_tier
     FROM room_players rp
     JOIN users u ON u.id = rp.user_id
     LEFT JOIN user_ranks r ON r.user_id = rp.user_id
     WHERE rp.room_id = ?
     ORDER BY rp.slot_index ASC, rp.joined_at ASC`,
    [roomId],
  );
  return rows.map((r, idx) => ({
    userId: r.user_id,
    displayName: r.display_name || r.username,
    isBot: Boolean(r.is_bot),
    slotIndex: Number(r.slot_index ?? idx),
    factionId: `F${Number(r.slot_index ?? idx) + 1}`,
    teamId: r.team_id || 'FFA',
    rankTier: r.rank_tier || 'SAT',
  }));
}

async function getUserBasicInfo(userId) {
  const [rows] = await pool.query(
    'SELECT id, display_name, username, is_bot FROM users WHERE id = ? LIMIT 1',
    [userId],
  );
  return rows[0] || null;
}

function clampStat(v, max = 5000000) {
  return Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
}

function normalizeParticipantsJson({
  payloadParticipants = [],
  rosterParticipants = [],
  userId,
  userName,
  userRankTier,
  userResult,
  userStats,
  userPerformance,
  userStarsDelta,
  durationSec,
  isRanked = false,
}) {
  const rawList = Array.isArray(payloadParticipants) ? payloadParticipants.slice(0, 12) : [];
  const roster = Array.isArray(rosterParticipants) ? rosterParticipants : [];
  const usedRosterIdx = new Set();

  const findRosterMatch = (p, idx) => {
    const pid = p?.user_id || p?.userId || null;
    if (pid) {
      const i = roster.findIndex((r, ri) => !usedRosterIdx.has(ri) && r.userId === pid);
      if (i >= 0) { usedRosterIdx.add(i); return roster[i]; }
    }
    const fid = p?.faction_id || p?.factionId || null;
    if (fid) {
      const i = roster.findIndex((r, ri) => !usedRosterIdx.has(ri) && r.factionId === fid);
      if (i >= 0) { usedRosterIdx.add(i); return roster[i]; }
    }
    if (idx < roster.length && !usedRosterIdx.has(idx)) {
      usedRosterIdx.add(idx);
      return roster[idx];
    }
    return null;
  };

  const normalized = [];

  for (let i = 0; i < rawList.length; i += 1) {
    const p = rawList[i] || {};
    const rm = findRosterMatch(p, i);
    const pUserId = p.user_id || p.userId || rm?.userId || null;
    const isMe = Boolean(pUserId && pUserId === userId) || Boolean(p.is_me || p.isMe);
    const isBot = isMe ? false : Boolean(p.is_bot ?? p.isBot ?? rm?.isBot ?? false);
    const name = String(p.name || p.displayName || rm?.displayName || (isMe ? userName : `Thái Thú ${i + 1}`)).trim().slice(0, 80);
    const team = String(p.team || p.teamId || rm?.teamId || 'FFA').trim().slice(0, 20);
    const factionId = String(p.faction_id || p.factionId || rm?.factionId || `F${i + 1}`).slice(0, 12);
    const rankTier = getRankTier(isMe ? userRankTier : (p.rank_tier || p.rankTier || rm?.rankTier || 'SAT')).code;
    const pResult = isMe ? userResult : (p.result === 'draw' || userResult === 'draw' ? 'draw' : (p.result === 'win' || p.won === true ? 'win' : 'lose'));

    const troopsKilled = isMe ? userStats.troopsKilled : clampStat(p.troops_killed ?? p.troopsKilled);
    const siegeKilled = isMe ? userStats.siegeKilled : clampStat(p.siege_killed ?? p.siegeKilled, 500000);
    const citiesCaptured = isMe ? userStats.citiesCaptured : clampStat(p.cities_captured ?? p.citiesCaptured, 1000);
    const troopsLost = isMe ? userStats.troopsLost : clampStat(p.troops_lost ?? p.troopsLost);
    const foodSent = isMe ? userStats.foodSent : clampStat(p.food_sent ?? p.foodSent, 50000000);

    let grade = p.performance_grade || p.performanceGrade || null;
    let score = p.performance_score ?? p.performanceScore ?? null;
    if (isMe && userPerformance) {
      grade = userPerformance.grade;
      score = userPerformance.score;
    } else if (!grade || score === null || score === undefined) {
      const perf = evaluateMatchPerformance({
        result: pResult,
        durationSec,
        troopsKilled,
        troopsLost,
        siegeKilled,
        citiesCaptured,
      });
      grade = perf.grade;
      score = perf.score;
    }

    const starsDelta = !isRanked
      ? 0
      : isMe
        ? Number(userStarsDelta || 0)
        : (p.stars_delta !== undefined && p.stars_delta !== null ? Math.max(-5, Math.min(10, Math.round(Number(p.stars_delta)))) : (pResult === 'win' ? 1 : 0));

    normalized.push({
      user_id: isMe ? userId : pUserId,
      name,
      is_bot: isBot,
      team,
      faction_id: factionId,
      rank_tier: rankTier,
      result: pResult,
      troops_killed: troopsKilled,
      siege_killed: siegeKilled,
      cities_captured: citiesCaptured,
      troops_lost: troopsLost,
      food_sent: foodSent,
      performance_grade: ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'].includes(String(grade)) ? String(grade) : 'B',
      performance_score: clampStat(score, 5000),
      stars_delta: starsDelta,
    });
  }

  // Bổ sung bất kỳ người chơi/Bot nào có trong roster ghép trận nhưng Frontend chưa gửi lên
  for (let ri = 0; ri < roster.length; ri += 1) {
    if (usedRosterIdx.has(ri)) continue;
    const rm = roster[ri];
    const isMe = rm.userId === userId;
    const pResult = isMe ? userResult : (userResult === 'draw' ? 'draw' : (userResult === 'win' ? 'lose' : 'win'));
    const perf = isMe && userPerformance
      ? userPerformance
      : evaluateMatchPerformance({ result: pResult, durationSec, troopsKilled: 0, troopsLost: 0, siegeKilled: 0, citiesCaptured: 0 });
    normalized.push({
      user_id: rm.userId || null,
      name: String(rm.displayName || (isMe ? userName : `Thái Thú ${ri + 1}`)).slice(0, 80),
      is_bot: Boolean(rm.isBot),
      team: String(rm.teamId || 'FFA').slice(0, 20),
      faction_id: String(rm.factionId || `F${ri + 1}`).slice(0, 12),
      rank_tier: getRankTier(isMe ? userRankTier : (rm.rankTier || 'SAT')).code,
      result: pResult,
      troops_killed: isMe ? userStats.troopsKilled : 0,
      siege_killed: isMe ? userStats.siegeKilled : 0,
      cities_captured: isMe ? userStats.citiesCaptured : 0,
      troops_lost: isMe ? userStats.troopsLost : 0,
      food_sent: isMe ? userStats.foodSent : 0,
      performance_grade: perf.grade,
      performance_score: perf.score,
      stars_delta: !isRanked ? 0 : (isMe ? Number(userStarsDelta || 0) : (pResult === 'win' ? 1 : 0)),
    });
  }

  return normalized;
}

/**
 * Xử lý kết thúc trận Rank/PK/Campaign dùng chung cho cả Socket.IO và REST API:
 * - Chống ghi trùng theo (matchKey, userId)
 * - Tự ghép danh sách đối thủ/đồng đội (người thật + Bot) từ cache ghép trận / DB phòng / payload
 * - Tự tính performance_grade (C..SSS), cộng/trừ sao & +1 sao mỗi 1000 điểm
 * - Lưu đầy đủ vào match_history (kèm participants_json, match_summary_json) & cập nhật user_ranks
 * - Chỉ đóng phòng (FINISHED) SAU KHI đã lưu thành công vào DB
 */
export async function finalizeRankedMatch(userId, payload = {}) {
  const roomId = payload.roomId || payload.room_id ? String(payload.roomId || payload.room_id).trim().slice(0, 36) : null;
  const cachedMatch = roomId ? activeMatchedRooms.get(roomId) || null : null;
  const rawMatchKey = payload.matchKey || payload.match_key || (roomId ? `mm-${roomId}` : null);
  const matchKey = rawMatchKey ? String(rawMatchKey).trim().slice(0, 80) : null;
  const dedupKey = matchKey ? `${matchKey}:${userId}` : null;

  if (dedupKey) {
    const existing = recordedMatchKeys.get(dedupKey);
    if (existing) {
      // Xóa phiên trận đang diễn ra của người chơi khỏi RAM sau khi đã lưu DB
    clearActiveMatchForUser(userId, matchKey || (roomId ? `mm-${roomId}` : null));

    return { duplicate: true, matchId: existing.matchId || null };
    }
    recordedMatchKeys.set(dedupKey, { matchId: null, ts: Date.now() });
    if (recordedMatchKeys.size > 2000) {
      const cutoff = Date.now() - 30 * 60 * 1000;
      for (const [k, info] of recordedMatchKeys.entries()) {
        if ((info?.ts || 0) < cutoff) recordedMatchKeys.delete(k);
      }
    }
  }

  try {
    const roomRaw = roomId ? await getRoomRawById(roomId) : null;
    const isMultiplayer = Boolean(
      payload.mode === 'multiplayer'
      || payload.mode === 'ranked'
      || roomId
      || cachedMatch,
    );
    const mode = isMultiplayer ? 'multiplayer' : 'campaign';
    // CHỐNG GIAN LẬN RANK: Server tự xác thực isRanked — KHÔNG tin cờ payload.isRanked từ client!
    // Chỉ tính Rank cho trận được ghép ngẫu nhiên từ hệ thống Matchmaking (activeMatchedRooms / activeMatches có isRanked === true)
    // và phòng chưa bị kết thúc từ trước!
    const activeSess = matchKey ? activeMatches.get(matchKey) : (roomId ? activeMatches.get(`mm-${roomId}`) : null);
    const serverVerifiedRanked = Boolean(
      (cachedMatch && cachedMatch.isRanked === true)
      || (activeSess && activeSess.isRanked === true),
    );
    const roomNotClosedBefore = !roomRaw || roomRaw.status === 'PLAYING';
    const isRanked = mode === 'multiplayer' && !payload.stageId && serverVerifiedRanked && roomNotClosedBefore;
    const result = payload.result === 'win' ? 'win' : payload.result === 'draw' ? 'draw' : 'lose';
    const durationSec = clampStat(payload.durationSec ?? payload.duration_sec, 86400);
    const troopsKilled = clampStat(payload.troopsKilled ?? payload.troops_killed);
    const siegeKilled = clampStat(payload.siegeKilled ?? payload.siege_killed, 500000);
    const citiesCaptured = clampStat(payload.citiesCaptured ?? payload.cities_captured, 1000);
    const troopsLost = clampStat(payload.troopsLost ?? payload.troops_lost);
    const foodSent = clampStat(payload.foodSent ?? payload.food_sent, 50000000);
    const teamSize = Math.max(
      1,
      Math.min(6, Math.floor(Number(payload.teamSize ?? payload.team_size ?? cachedMatch?.targetPlayers) || 1)),
    );
    const stageId = mode === 'campaign' && payload.stageId ? String(payload.stageId).trim().slice(0, 32) : null;

    const rawSummary = payload.matchSummary || payload.match_summary || {};
    const rawParts = Array.isArray(payload.participants ?? payload.opponents) ? (payload.participants ?? payload.opponents) : [];
    const totalChangesHint = clampStat(
      rawSummary.cities_changed ?? rawSummary.citiesChanged
        ?? rawParts.reduce((s, p) => s + Number(p?.cities_captured || 0), 0),
      5000,
    );
    const enemySiegeHint = clampStat(
      rawParts
        .filter((p) => (p?.user_id || p?.userId) !== userId)
        .reduce((s, p) => s + Number(p?.siege_killed || 0), 0),
      500000,
    );

    const performance = evaluateMatchPerformance({
      result,
      durationSec,
      troopsKilled,
      troopsLost,
      siegeKilled,
      citiesCaptured,
      foodSent,
      totalCitiesChanged: totalChangesHint,
      enemySiegeKilled: enemySiegeHint,
    });

    const curRank = await getUserRankSnapshot(userId);
    const rankUpdate = isRanked
      ? applyRankMatchDelta(curRank, {
          result,
          performanceScore: performance.score,
          performanceGrade: performance.grade,
          teamSize,
        })
      : null;

    const userInfo = await getUserBasicInfo(userId);
    const dbRoster = roomId && !cachedMatch?.participants?.length
      ? await getRoomParticipantsFromDb(roomId)
      : [];
    const rosterParticipants = cachedMatch?.participants?.length ? cachedMatch.participants : dbRoster;

    const participants = normalizeParticipantsJson({
      payloadParticipants: payload.participants ?? payload.opponents ?? [],
      rosterParticipants,
      userId,
      userName: userInfo?.display_name || userInfo?.username || 'Thái Thú',
      userRankTier: curRank?.rank_tier || 'SAT',
      userResult: result,
      userStats: { troopsKilled, siegeKilled, citiesCaptured, troopsLost, foodSent },
      userPerformance: performance,
      userStarsDelta: rankUpdate ? rankUpdate.starsDelta : 0,
      durationSec,
      isRanked,
    });

    const totalCitiesChanged = clampStat(
      rawSummary.cities_changed ?? rawSummary.citiesChanged
        ?? participants.reduce((s, p) => s + Number(p.cities_captured || 0), 0),
      5000,
    );
    const matchSummary = {
      duration_sec: durationSec,
      main_weather: String(rawSummary.main_weather || rawSummary.mainWeather || 'Quang đãng').slice(0, 60),
      weather_code: String(rawSummary.weather_code || rawSummary.weatherCode || 'QUANG_DANG').slice(0, 32),
      weather_icon: String(rawSummary.weather_icon || rawSummary.weatherIcon || '☀️').slice(0, 8),
      cities_changed: totalCitiesChanged,
      total_cities: clampStat(rawSummary.total_cities ?? rawSummary.totalCities, 500),
      outcome: String(rawSummary.outcome || 'FULL_CONQUEST').slice(0, 32),
      is_ranked: isRanked,
      queue_mode: String(rawSummary.queue_mode || rawSummary.queueMode || cachedMatch?.mode || (teamSize > 2 ? 'team' : 'solo')).slice(0, 16),
      room_id: roomId,
      room_code: String(rawSummary.room_code || rawSummary.roomCode || cachedMatch?.roomCode || roomRaw?.code || '').slice(0, 16) || null,
      room_name: String(rawSummary.room_name || rawSummary.roomName || cachedMatch?.roomName || roomRaw?.name || '').slice(0, 120) || null,
      winner_name: String(rawSummary.winner_name || rawSummary.winnerName || '').slice(0, 120) || null,
      team_size: teamSize,
      stage_id: stageId,
    };

    if (isRanked && rankUpdate) {
      await pool.query(
        `UPDATE user_ranks
         SET rank_tier = ?, rank_tier_index = ?, rank_stars = ?, rank_points = ?, peak_rank = ?
         WHERE user_id = ?`,
        [
          rankUpdate.rankTier,
          rankUpdate.rankTierIndex,
          rankUpdate.rankStars,
          rankUpdate.rankPoints,
          rankUpdate.peakRank,
          userId,
        ],
      );
    }

    const [ins] = await pool.query(
      `INSERT INTO match_history
        (user_id, mode, stage_id, result, duration_sec, troops_killed, siege_killed, cities_captured, troops_lost,
         performance_grade, performance_score, team_size, stars_delta, points_delta, participants_json, match_summary_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        mode,
        stageId,
        result,
        durationSec,
        troopsKilled,
        siegeKilled,
        citiesCaptured,
        troopsLost,
        performance.grade,
        performance.score,
        teamSize,
        rankUpdate ? rankUpdate.starsDelta : 0,
        rankUpdate ? rankUpdate.pointsDelta : 0,
        JSON.stringify(participants),
        JSON.stringify(matchSummary),
      ],
    );

    const matchId = Number(ins.insertId);
    if (dedupKey) {
      recordedMatchKeys.set(dedupKey, { matchId, ts: Date.now() });
    }

    // Chỉ đánh dấu phòng FINISHED SAU KHI đã lưu lịch sử đấu thành công
    if (roomId && roomRaw && roomRaw.status === 'PLAYING') {
      const canClose = roomRaw.host_user_id === userId || (cachedMatch && cachedMatch.humanCount <= 1);
      if (canClose) {
        await pool.query("UPDATE rooms SET status = 'FINISHED' WHERE id = ?", [roomId]);
        if (ioRef) {
          broadcastRooms(ioRef).catch(() => {});
        }
      }
    }

    // Xóa phiên trận đang diễn ra của người chơi khỏi RAM sau khi đã lưu DB
    clearActiveMatchForUser(userId, matchKey || (roomId ? `mm-${roomId}` : null));

    // Ghi nhận ký ức đối đầu cho AI nếu có đối thủ thuộc dàn 34 tài khoản (chạy nền, không chặn phản hồi)
    for (const part of participants) {
      const oppId = part?.user_id || part?.userId || null;
      const oppName = part?.display_name || part?.displayName || part?.name || null;
      if (oppId && oppId === userId) continue;
      if (!oppId && !oppName) continue;
      recordBotMatchMemory({
        userId,
        opponentUserId: oppId,
        opponentName: oppName,
        userWon: result === 'win',
        draw: result === 'draw',
        regionCode: part?.region_code || part?.regionCode || matchSummary.room_name || null,
      }).catch(() => {});
    }

    return {
      duplicate: false,
      matchId,
      performance,
      rankUpdate,
      participants,
      matchSummary,
    };
  } catch (err) {
    if (dedupKey) recordedMatchKeys.delete(dedupKey);
    throw err;
  }
}
