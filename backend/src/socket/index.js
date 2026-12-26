import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { findUserById, serializeUser, verifyToken } from '../middleware/auth.middleware.js';
import { createSocketRateLimiter } from '../middleware/rateLimit.middleware.js';
import {
  broadcastRoom,
  broadcastRooms,
  getRoomById,
  getRoomRawById,
  listOpenRooms,
  pickNextSlot,
  touchRoomActivity,
} from '../services/room.service.js';
import {
  attachLiveSnapshotGetter,
  attachMatchmakingIO,
  finalizeRankedMatch,
  getActiveMatchForUser,
  getActiveMatchSnapshotByRoom,
  getQueueStatus,
  getUserRankSnapshot,
  joinQueue,
  leaveQueue,
  pickRandomMatchTheater,
  registerActiveMatchSession,
  runMatchmakingTick,
  saveActiveMatchSnapshot,
} from '../services/matchmaking.service.js';
import { getRankTier } from '../../../src/data/rank.data.js';
import { checkModeAccess, ensureSystemConfigLoaded } from '../services/systemConfig.service.js';
import { getWorldDetail, joinSpecificWorld, resolveRegionDefender } from '../services/seasonWorld.service.js';
import { areRegionsOrEmpiresBordering, isRegionFullyOwnedBy, resolveControllingEmpire } from '../../../src/offline/season.rules.js';
import {
  attachWorldSimulatorIO,
  clearLiveBattleForEmpires,
  clearLiveBattlesForUser,
  getLiveBattleById,
  getLiveBattleSnapshot,
  getLiveBattlesForWorld,
  handoverPlayerBattleToAi,
  isEmpireBusyInWorld,
  isUserInActiveWorldBattle,
  registerLiveWorldBattle,
  saveLiveBattleSnapshot,
  touchWatchedWorld,
} from '../services/worldSimulator.service.js';
import {
  attachWorldChatIO,
  createChatGroup,
  deleteChatGroup,
  getDmHistory,
  getGroupMessages,
  getRecentWorldMessages,
  hydrateUserChatFromDb,
  inviteToChatGroup,
  joinChatGroupByCode,
  leaveChatGroup,
  listBotPersonas,
  listDmThreadsForUser,
  listGroupsForUser,
  postUserWorldMessage,
  recallMessage,
  sendDirectMessage,
  sendGroupMessage,
  toggleMessageReaction,
  translateMessageText,
  updateChatGroup,
} from '../services/worldChat.service.js';

const roomSnapshots = new Map();
const allowMpPacket = createSocketRateLimiter({ windowMs: 10000, max: 180 }); // Tối đa 18 gói/giây mỗi socket
const allowChatTranslate = createSocketRateLimiter({ windowMs: 60000, max: 25 }); // Tối đa 25 lượt dịch/phút mỗi user
const allowGroupAction = createSocketRateLimiter({ windowMs: 60000, max: 12 }); // Chống spam tạo/vào nhóm
const ROOM_SNAPSHOT_TTL_MS = 2 * 3600 * 1000; // Tự dọn snapshot phòng PvP treo quá 2 giờ
const ROOM_SNAPSHOT_MAX_ENTRIES = 300;
const SOCKET_SWEEP_INTERVAL_MS = 15 * 60 * 1000; // Quét dọn nhẹ mỗi 15 phút (<1ms)
let socketSweepTimer = null;
const disconnectGraceTimers = new Map(); // userId -> timeout handle
const worldBattleGraceTimers = new Map(); // userId -> timeout handle (chờ 90s trước khi bàn giao trận World sang AI)
const DISCONNECT_FORFEIT_MS = 90000; // 90s chờ kết nối lại trước khi xử thua bỏ trận Online/Rank
const pendingInvites = new Map(); // inviteId -> invite object (tự hết hạn sau 60s)
const INVITE_TTL_MS = 60000;
const pendingWorldChallenges = new Map(); // challengeId -> { ... , timer }
const WORLD_CHALLENGE_TIMEOUT_MS = 60000; // 60 giây (1 phút) chờ ứng chiến trước khi Bot Thủ Thành tự đánh hộ!

function cleanupExpiredInvites() {
  const now = Date.now();
  for (const [id, inv] of pendingInvites.entries()) {
    if (now - inv.createdAt > INVITE_TTL_MS) pendingInvites.delete(id);
  }
}

export function sweepStaleRoomSnapshots(now = Date.now()) {
  let removed = 0;
  for (const [rid, snap] of roomSnapshots.entries()) {
    const ts = Number(snap?.ts || snap?.relayTs || 0);
    if (!ts || now - ts > ROOM_SNAPSHOT_TTL_MS) {
      roomSnapshots.delete(rid);
      removed += 1;
    }
  }
  if (roomSnapshots.size > ROOM_SNAPSHOT_MAX_ENTRIES) {
    const oldest = Array.from(roomSnapshots.entries())
      .sort((a, b) => Number(a[1]?.ts || 0) - Number(b[1]?.ts || 0));
    const dropCount = roomSnapshots.size - Math.floor(ROOM_SNAPSHOT_MAX_ENTRIES * 0.85);
    for (let i = 0; i < dropCount; i += 1) {
      roomSnapshots.delete(oldest[i][0]);
      removed += 1;
    }
  }
  cleanupExpiredInvites();
  return removed;
}

async function notifyFriendsPresence(io, userId, isOnline) {
  try {
    const [rows] = await pool.query(
      `SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END AS friend_id
       FROM friendships
       WHERE (requester_id = ? OR addressee_id = ?) AND status = 'accepted'`,
      [userId, userId, userId],
    );
    for (const r of rows) {
      io.to(`user:${r.friend_id}`).emit('friend:presence', { userId, isOnline });
    }
  } catch { /* ignore */ }
}

export function setupSocket(io) {
  attachMatchmakingIO(io);
  attachWorldChatIO(io);
  attachLiveSnapshotGetter((rid) => roomSnapshots.get(rid) || null);
  if (!socketSweepTimer) {
    socketSweepTimer = setInterval(() => {
      sweepStaleRoomSnapshots();
    }, SOCKET_SWEEP_INTERVAL_MS);
    if (socketSweepTimer.unref) socketSweepTimer.unref();
  }

  function hasPendingChallengeForUser(userId) {
    if (!userId) return false;
    for (const ch of pendingWorldChallenges.values()) {
      if (ch.attackerUserId === userId || ch.defenderUserId === userId) return true;
    }
    return false;
  }

  // Kết nối bộ mô phỏng Chiến Khu sống (tự diễn ra các trận biên giới + gửi Chiến Thư 60s từ láng giềng!)
  attachWorldSimulatorIO(io, {
    onBotInvasion: ({
      world,
      attackerEmpireCode,
      attackerRegionCode,
      attackerName,
      attackerRankIcon,
      defenderSeat,
      targetRegionCode,
    }) => {
      if (!world?.id || !defenderSeat?.userId) return;
      if (isUserInActiveWorldBattle(defenderSeat.userId) || hasPendingChallengeForUser(defenderSeat.userId)) return;
      if (isEmpireBusyInWorld(world.id, attackerEmpireCode) || isEmpireBusyInWorld(world.id, defenderSeat.regionCode)) return;

      const challengeId = crypto.randomUUID();
      const expiresAt = Date.now() + WORLD_CHALLENGE_TIMEOUT_MS;

      const timer = setTimeout(() => {
        const ch = pendingWorldChallenges.get(challengeId);
        if (!ch) return;
        pendingWorldChallenges.delete(challengeId);
        io.to(`user:${ch.defenderUserId}`).emit('world:challenge:expired', { challengeId, autoBotDefense: true });
        // Hết 60 giây không ứng chiến -> tự động khởi động trận biên giới với Bot Thủ Thành yếu đánh hộ!
        registerLiveWorldBattle({
          worldId: ch.worldId,
          kind: 'AI_VS_AI',
          attackerEmpireCode: ch.attackerEmpireCode,
          attackerRegionCode: ch.attackerRegionCode,
          attackerName: ch.attackerName,
          defenderEmpireCode: ch.defenderEmpireCode,
          defenderRegionCode: ch.targetRegionCode,
          defenderName: ch.defenderName,
          targetRegionCode: ch.targetRegionCode,
          isOfflineHumanDefense: true,
        });
      }, WORLD_CHALLENGE_TIMEOUT_MS);

      pendingWorldChallenges.set(challengeId, {
        challengeId,
        isBotInvasion: true,
        worldId: world.id,
        worldNumber: world.worldNumber,
        worldName: world.name,
        attackerUserId: null,
        attackerEmpireCode,
        attackerRegionCode,
        attackerName,
        attackerRankIcon,
        defenderUserId: defenderSeat.userId,
        defenderName: defenderSeat.displayName,
        defenderEmpireCode: defenderSeat.regionCode,
        defenderSeat,
        targetRegionCode: targetRegionCode || defenderSeat.regionCode,
        theaterMode: 'LAND',
        expiresAt,
        timer,
      });

      io.to(`user:${defenderSeat.userId}`).emit('world:challenge:incoming', {
        challengeId,
        isBotInvasion: true,
        worldId: world.id,
        worldNumber: world.worldNumber,
        worldName: world.name,
        attackerUserId: null,
        attackerName,
        attackerRankIcon: attackerRankIcon || '⚔️',
        attackerRegionCode,
        attackerEmpireCode,
        targetRegionCode: targetRegionCode || defenderSeat.regionCode,
        defenderEmpireCode: defenderSeat.regionCode,
        theaterMode: 'LAND',
        expiresInSec: Math.round(WORLD_CHALLENGE_TIMEOUT_MS / 1000),
        expiresAt,
      });
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || '';
      if (!token) return next(new Error('UNAUTHORIZED'));
      const payload = verifyToken(token);
      const row = await findUserById(payload.sub, { includeAvatar: false });
      if (!row || !row.is_active) return next(new Error('UNAUTHORIZED'));
      socket.user = serializeUser(row);
      socket.data = socket.data || {};
      socket.data.user = socket.user;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    if (!socket.user && socket.data?.user) {
      socket.user = socket.data.user;
    }
    const uid = socket.user?.id;
    if (!uid) {
      console.warn('[SOCKET] Kết nối không có socket.user hợp lệ, ngắt kết nối:', socket.id);
      socket.disconnect(true);
      return;
    }

    const userChannel = `user:${uid}`;
    socket.join(userChannel);

    // Hủy đếm ngược xử thua bỏ trận nếu người chơi kết nối lại kịp thời
    if (disconnectGraceTimers.has(uid)) {
      clearTimeout(disconnectGraceTimers.get(uid));
      disconnectGraceTimers.delete(uid);
    }
    if (worldBattleGraceTimers.has(uid)) {
      clearTimeout(worldBattleGraceTimers.get(uid));
      worldBattleGraceTimers.delete(uid);
    }

    pool.query('UPDATE users SET is_online = 1, last_seen = NOW(3) WHERE id = ?', [uid]).catch(() => {});
    notifyFriendsPresence(io, uid, true);
    socket.emit('auth:ready', { user: socket.user });
    ensureSystemConfigLoaded({ forceFresh: true })
      .then((cfg) => socket.emit('system:config:updated', cfg))
      .catch(() => {});

    socket.on('disconnect', () => {
      const discUid = socket.user?.id || uid;
      if (!discUid) return;
      const leftRes = leaveQueue(discUid);
      if (leftRes?.left) {
        for (const mUid of leftRes.memberUserIds || []) {
          io.to(`user:${mUid}`).emit('mm:left', { ok: true, reason: 'member_disconnected' });
        }
      }
      const remaining = io.sockets.adapter.rooms.get(userChannel);
      if (!remaining || remaining.size === 0) {
        pool.query('UPDATE users SET is_online = 0, last_seen = NOW(3) WHERE id = ?', [discUid]).catch(() => {});
        notifyFriendsPresence(io, discUid, false);
        // CHỜ 90s trước khi bàn giao trận Chiến Khu cho Bot (tránh rớt mạng 1–2s làm server xử thua oan khi người chơi đang thắng!)
        if (isUserInActiveWorldBattle(discUid)) {
          if (worldBattleGraceTimers.has(discUid)) clearTimeout(worldBattleGraceTimers.get(discUid));
          const wbTimer = setTimeout(() => {
            worldBattleGraceTimers.delete(discUid);
            const stillOn = io.sockets.adapter.rooms.get(`user:${discUid}`);
            if (stillOn && stillOn.size > 0) return;
            clearLiveBattlesForUser(discUid);
          }, DISCONNECT_FORFEIT_MS);
          if (wbTimer.unref) wbTimer.unref();
          worldBattleGraceTimers.set(discUid, wbTimer);
        }

        // Nếu đang ở trong trận Online/Rank: bắt đầu đếm ngược 90s; quá hạn không vào lại thì xử đầu hàng để trận kết thúc & tính điểm Rank
        getActiveMatchForUser(discUid).then((sess) => {
          if (!sess || !sess.roomId || !roomSnapshots.has(sess.roomId)) return;
          const myPlayer = (sess.room?.players || []).find((p) => p.userId === discUid);
          const myFactionId = sess.matched?.myFactionId
            || (myPlayer ? `F${Number(myPlayer.slotIndex) + 1}` : null);
          if (!myFactionId) return;
          if (disconnectGraceTimers.has(discUid)) clearTimeout(disconnectGraceTimers.get(discUid));
          const timer = setTimeout(async () => {
            disconnectGraceTimers.delete(discUid);
            const stillOnline = io.sockets.adapter.rooms.get(`user:${discUid}`);
            if (stillOnline && stillOnline.size > 0) return;
            const activeRoomSockets = io.sockets.adapter.rooms.get(`room:${sess.roomId}`);
            // Nếu không còn ai trong phòng sau 90s -> đóng phòng ngay trong DB để tránh thành phòng ma/zombie
            if (!activeRoomSockets || activeRoomSockets.size === 0) {
              roomSnapshots.delete(sess.roomId);
              await pool.query("UPDATE rooms SET status = 'FINISHED', updated_at = NOW() WHERE id = ? AND status = 'PLAYING'", [sess.roomId]).catch(() => {});
              broadcastRooms(io).catch(() => {});
              return;
            }
            if (!roomSnapshots.has(sess.roomId)) return;
            io.to(`room:${sess.roomId}`).emit('mp:packet', {
              type: 'MP_CONQUEST_CMD',
              payload: {
                roomId: sess.roomId,
                cmd: 'SURRENDER',
                factionId: myFactionId,
                reason: 'DISCONNECT_TIMEOUT',
              },
            });
          }, DISCONNECT_FORFEIT_MS);
          disconnectGraceTimers.set(discUid, timer);
        }).catch(() => {});
      }
    });

    // ========================================================================
    // 1. HÀNG ĐỢI GHÉP TRẬN RANK (MATCHMAKING — HỖ TRỢ CẢ ĐƠN & TỔ ĐỘI BẠN BÈ)
    // ========================================================================
    socket.on('mm:join', async ({ mode = 'solo', teamSize = 2, roomId = null } = {}) => {
      try {
        const access = checkModeAccess('RANKED', socket.user);
        if (!access.allowed) {
          socket.emit('mm:error', { message: access.message });
          return;
        }
        let partyUsers = null;
        let sourceRoomId = null;
        if (roomId) {
          const room = await getRoomById(roomId);
          if (room && room.status === 'WAITING') {
            if (room.hostUserId !== socket.user.id) {
              socket.emit('mm:error', { message: 'Chỉ chủ phòng mới có thể bắt đầu ghép trận cho tổ đội.' });
              return;
            }
            const realPlayers = (room.players || []).filter((p) => !p.isBot);
            if (realPlayers.length > 0) {
              partyUsers = realPlayers.map((p) => ({
                id: p.userId,
                username: p.username,
                displayName: p.displayName,
              }));
              sourceRoomId = room.id;
            }
          }
        }
        const info = await joinQueue({
          user: socket.user,
          socketId: socket.id,
          mode,
          teamSize,
          partyUsers,
          sourceRoomId,
        });
        for (const mUid of info.memberUserIds || [socket.user.id]) {
          io.to(`user:${mUid}`).emit('mm:queued', info);
        }
        // Thử ghép ngay lập tức nếu đã có người thật / tổ đội khác đang chờ
        await runMatchmakingTick();
      } catch (err) {
        console.error('[SOCKET mm:join]', err);
        socket.emit('mm:error', { message: 'Không thể tham gia hàng đợi ghép trận.' });
      }
    });

    socket.on('mm:leave', () => {
      const res = leaveQueue(socket.user.id);
      for (const mUid of res?.memberUserIds?.length ? res.memberUserIds : [socket.user.id]) {
        io.to(`user:${mUid}`).emit('mm:left', { ok: true });
      }
    });

    socket.on('mm:status', () => {
      socket.emit('mm:status', getQueueStatus());
    });

    // ========================================================================
    // 2. PHÒNG PK RIÊNG (CÓ / KHÔNG MẬT KHẨU) & MỜI BẠN BÈ REALTIME
    // ========================================================================
    socket.on('pk:create', async ({ name, isPrivate = false, password = '', maxPlayers = 2 } = {}) => {
      try {
        const cleanName = String(name || `Phòng PK của ${socket.user.displayName}`).trim().slice(0, 120);
        const priv = Boolean(isPrivate);
        const pass = String(password || '');
        const cap = Math.min(6, Math.max(2, Number(maxPlayers) || 2));

        if (priv && pass.length < 3) {
          socket.emit('pk:error', { message: 'Mật khẩu phòng PK riêng phải từ 3 ký tự trở lên.' });
          return;
        }

        const roomId = crypto.randomUUID();
        const code = `PK${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const passwordHash = priv ? await bcrypt.hash(pass, 10) : null;

        await pool.query(
          `INSERT INTO rooms (id, code, name, host_user_id, is_private, password_hash, max_players, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'WAITING')`,
          [roomId, code, cleanName, socket.user.id, priv ? 1 : 0, passwordHash, cap],
        );
        await pool.query(
          `INSERT INTO room_players (room_id, user_id, slot_index, region_code, team_id, is_ready)
           VALUES (?, ?, 0, 'TU_LE', 'FFA', 1)`,
          [roomId, socket.user.id],
        );

        socket.join(`room:${roomId}`);
        const room = await getRoomById(roomId);
        socket.emit('pk:created', { room });
        await broadcastRooms(io);
      } catch (err) {
        console.error('[SOCKET pk:create]', err);
        socket.emit('pk:error', { message: 'Không thể tạo phòng PK riêng.' });
      }
    });

    socket.on('friend:invite', async ({ targetUserId, kind = 'pk', roomId = null, mode = 'team', teamSize = 2 } = {}) => {
      try {
        cleanupExpiredInvites();
        const tid = String(targetUserId || '').trim();
        if (!tid || tid === socket.user.id) return;

        const [targets] = await pool.query(
          'SELECT id, username, display_name, is_bot, is_online, is_active FROM users WHERE id = ? LIMIT 1',
          [tid],
        );
        const target = targets[0];
        if (!target || !target.is_active) {
          socket.emit('invite:error', { message: 'Không tìm thấy người chơi được mời.' });
          return;
        }

        let room = null;
        if (roomId) {
          room = await getRoomById(roomId);
          if (!room) {
            socket.emit('invite:error', { message: 'Phòng không còn tồn tại.' });
            return;
          }
          if (room.playerCount >= room.maxPlayers) {
            socket.emit('invite:error', { message: 'Phòng đã đủ người chơi.' });
            return;
          }
        }

        const myRankRow = await getUserRankSnapshot(socket.user.id);
        const myTier = getRankTier(myRankRow?.rank_tier || 'SAT');
        const inviteId = crypto.randomUUID();
        const invitePayload = {
          inviteId,
          kind: kind === 'party' ? 'party' : 'pk',
          mode,
          teamSize,
          roomId: room?.id || null,
          roomCode: room?.code || null,
          roomName: room?.name || null,
          isPrivate: Boolean(room?.isPrivate),
          fromUser: {
            userId: socket.user.id,
            username: socket.user.username,
            displayName: socket.user.displayName,
            rankTier: myTier.code,
            rankName: myTier.name,
            rankIcon: myTier.icon,
          },
          targetUserId: target.id,
          createdAt: Date.now(),
        };

        // Nếu mời Bot giả người thật -> tự động đồng ý sau 600–1100ms
        if (target.is_bot) {
          socket.emit('invite:sent', { inviteId, targetDisplayName: target.display_name, isBot: true });
          const delay = 600 + Math.floor(Math.random() * 500);
          setTimeout(async () => {
            try {
              if (roomId) {
                const raw = await getRoomRawById(roomId);
                if (!raw || raw.status !== 'WAITING') return;
                const { slotIndex, regionCode } = await pickNextSlot(roomId, Number(raw.max_players));
                await pool.query(
                  `INSERT IGNORE INTO room_players (room_id, user_id, slot_index, region_code, team_id, is_ready)
                   VALUES (?, ?, ?, ?, 'FFA', 1)`,
                  [roomId, target.id, slotIndex, regionCode],
                );
                await broadcastRoom(io, roomId);
                await broadcastRooms(io);
              }
              const updatedRoom = roomId ? await getRoomById(roomId) : null;
              io.to(userChannel).emit('invite:accepted', {
                inviteId,
                roomId,
                room: updatedRoom,
                acceptedBy: {
                  userId: target.id,
                  username: target.username,
                  displayName: target.display_name,
                  isBot: true,
                },
              });
            } catch (err) {
              console.error('[SOCKET bot invite accept]', err);
            }
          }, delay);
          return;
        }

        // Người chơi thật: kiểm tra online
        const targetSockets = io.sockets.adapter.rooms.get(`user:${target.id}`);
        if (!targetSockets || targetSockets.size === 0) {
          socket.emit('invite:error', { message: `${target.display_name} hiện đang ngoại tuyến.` });
          return;
        }

        pendingInvites.set(inviteId, invitePayload);
        io.to(`user:${target.id}`).emit('friend:invite', invitePayload);
        socket.emit('invite:sent', { inviteId, targetDisplayName: target.display_name, isBot: false });
      } catch (err) {
        console.error('[SOCKET friend:invite]', err);
        socket.emit('invite:error', { message: 'Không thể gửi lời mời.' });
      }
    });

    socket.on('invite:accept', async ({ inviteId } = {}) => {
      try {
        cleanupExpiredInvites();
        const inv = pendingInvites.get(inviteId);
        if (!inv || inv.targetUserId !== socket.user.id) {
          socket.emit('invite:error', { message: 'Lời mời đã hết hạn hoặc không hợp lệ.' });
          return;
        }
        pendingInvites.delete(inviteId);

        if (inv.kind === 'world' && inv.worldId) {
          const detail = await joinSpecificWorld(socket.user.id, inv.worldId);
          socket.join(`world:${inv.worldId}`);
          if (detail?.world) {
            io.to(`world:${inv.worldId}`).emit('world:updated', {
              worldId: detail.world.id,
              world: detail.world,
              season: detail.season,
              empires: detail.empires,
              seats: detail.seats,
            });
          }
          const worldPayload = {
            inviteId,
            kind: 'world',
            worldId: inv.worldId,
            worldDetail: detail,
            acceptedBy: {
              userId: socket.user.id,
              username: socket.user.username,
              displayName: socket.user.displayName,
              isBot: false,
            },
          };
          socket.emit('invite:accepted', worldPayload);
          io.to(`user:${inv.fromUser.userId}`).emit('invite:accepted', worldPayload);
          return;
        }

        let updatedRoom = null;
        if (inv.roomId) {
          const raw = await getRoomRawById(inv.roomId);
          if (!raw || raw.status !== 'WAITING') {
            socket.emit('invite:error', { message: 'Phòng đã đóng hoặc đã bắt đầu trận.' });
            return;
          }
          const [cntRows] = await pool.query('SELECT COUNT(*) AS total FROM room_players WHERE room_id = ?', [inv.roomId]);
          if (Number(cntRows[0]?.total || 0) >= Number(raw.max_players)) {
            socket.emit('invite:error', { message: 'Phòng đã đủ người chơi.' });
            return;
          }
          const { slotIndex, regionCode } = await pickNextSlot(inv.roomId, Number(raw.max_players));
          await pool.query(
            `INSERT IGNORE INTO room_players (room_id, user_id, slot_index, region_code, team_id, is_ready)
             VALUES (?, ?, ?, ?, 'FFA', 0)`,
            [inv.roomId, socket.user.id, slotIndex, regionCode],
          );
          socket.join(`room:${inv.roomId}`);
          updatedRoom = await getRoomById(inv.roomId);
          await broadcastRoom(io, inv.roomId);
          await broadcastRooms(io);
        }

        const payload = {
          inviteId,
          kind: inv.kind,
          roomId: inv.roomId,
          room: updatedRoom,
          acceptedBy: {
            userId: socket.user.id,
            username: socket.user.username,
            displayName: socket.user.displayName,
            isBot: false,
          },
        };
        socket.emit('invite:accepted', payload);
        io.to(`user:${inv.fromUser.userId}`).emit('invite:accepted', payload);
      } catch (err) {
        console.error('[SOCKET invite:accept]', err);
        socket.emit('invite:error', { message: 'Không thể chấp nhận lời mời.' });
      }
    });

    socket.on('invite:decline', ({ inviteId } = {}) => {
      const inv = pendingInvites.get(inviteId);
      if (!inv || inv.targetUserId !== socket.user.id) return;
      pendingInvites.delete(inviteId);
      io.to(`user:${inv.fromUser.userId}`).emit('invite:declined', {
        inviteId,
        byDisplayName: socket.user.displayName,
      });
    });

    // ========================================================================
    // 3. KẾT THÚC TRẬN -> CHẤM ĐIỂM S/SS/SSS & CẬP NHẬT RANK
    // ========================================================================
    socket.on('match:finish', async (payload = {}) => {
      try {
        const res = await finalizeRankedMatch(socket.user.id, payload);
        if (!res.duplicate) {
          socket.emit('match:ranked-result', res);
        }
      } catch (err) {
        console.error('[SOCKET match:finish]', err);
        socket.emit('match:error', { message: 'Không thể ghi nhận kết quả Rank.' });
      }
    });

    // ========================================================================
    // 4. SỰ KIỆN PHÒNG CHỜ & PACKET TRẬN ĐẤU HIỆN CÓ
    // ========================================================================
    socket.on('rooms:list', async () => {
      try {
        const rooms = await listOpenRooms();
        socket.emit('rooms:updated', { rooms });
      } catch (err) {
        console.error('[SOCKET rooms:list]', err);
      }
    });

    socket.on('room:subscribe', async ({ roomId } = {}) => {
      if (!roomId) return;
      socket.join(`room:${roomId}`);
      try {
        const room = await getRoomById(roomId);
        if (room) {
          socket.emit('room:updated', { room });
          if (room.status === 'PLAYING') {
            const snap = roomSnapshots.get(roomId) || getActiveMatchSnapshotByRoom(roomId);
            if (snap?.data) {
              socket.emit('mp:packet', {
                type: 'MP_RESUME_SNAPSHOT',
                payload: { roomId, snapshot: { kind: 'CONQUEST', data: snap.data }, ts: snap.ts || Date.now() },
              });
            }
          }
        }
      } catch (err) {
        console.error('[SOCKET room:subscribe]', err);
      }
    });

    socket.on('room:unsubscribe', ({ roomId } = {}) => {
      if (!roomId) return;
      socket.leave(`room:${roomId}`);
    });

    socket.on('room:ready', async ({ roomId, isReady } = {}) => {
      if (!roomId) return;
      try {
        await pool.query(
          'UPDATE room_players SET is_ready = ? WHERE room_id = ? AND user_id = ?',
          [isReady ? 1 : 0, roomId, socket.user.id],
        );
        await broadcastRoom(io, roomId);
        await broadcastRooms(io);
      } catch (err) {
        console.error('[SOCKET room:ready]', err);
      }
    });

    socket.on('room:select-region', async ({ roomId, regionCode } = {}) => {
      if (!roomId || !regionCode) return;
      try {
        await pool.query(
          'UPDATE room_players SET region_code = ? WHERE room_id = ? AND user_id = ?',
          [String(regionCode).slice(0, 40), roomId, socket.user.id],
        );
        await broadcastRoom(io, roomId);
      } catch (err) {
        console.error('[SOCKET room:select-region]', err);
      }
    });

    socket.on('room:chat', ({ roomId, text } = {}) => {
      const clean = String(text || '').trim().slice(0, 300);
      if (!roomId || !clean) return;
      io.to(`room:${roomId}`).emit('room:chat', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        roomId,
        userId: socket.user.id,
        displayName: socket.user.displayName,
        text: clean,
        createdAt: new Date().toISOString(),
      });
    });

    socket.on('match:snapshot', ({ matchId, roomId, snapshot, meta } = {}) => {
      if (!snapshot) return;
      saveActiveMatchSnapshot(socket.user.id, { matchId, roomId, snapshot, meta });
    });

    socket.on('room:start', async ({ roomId, preserveSelections = false, factionRegions: reqRegions = null, factionCount: reqCount = null, slotTeams: reqTeams = null } = {}) => {
      if (!roomId) return;
      try {
        const raw = await getRoomRawById(roomId);
        if (!raw) return;
        if (raw.host_user_id !== socket.user.id && socket.user.systemRole !== 'ADMIN') return;
        const isRankedCode = String(raw.code || '').startsWith('RK');
        if (isRankedCode) {
          socket.emit('room:error', { message: 'Phòng Đấu Rank chỉ ghép ngẫu nhiên 1 trận duy nhất, không thể tái đấu để chống gian lận Rank.' });
          return;
        }
        if (raw.status === 'FINISHED') {
          socket.emit('room:error', { message: 'Phòng này đã kết thúc. Vui lòng rời phòng để tạo phòng Giao Hữu mới hoặc ghép Đấu Rank ngẫu nhiên.' });
          return;
        }
        await pool.query("UPDATE rooms SET status = 'PLAYING' WHERE id = ?", [roomId]);
        const room = await getRoomById(roomId);
        if (room) {
          // Phòng tự tạo / phòng PK thủ công LUÔN là Giao Hữu (Unranked), tuyệt đối không tính sao Rank!
          const isRankedRoom = false;
          const playerCnt = Math.min(6, Math.max(2, Number(reqCount || room.players?.length || room.maxPlayers || 2)));
          const humanIds = (room.players || []).map((p) => p.userId);
          let regionId;
          let factionRegions;
          if (!isRankedRoom && (preserveSelections || (Array.isArray(reqRegions) && reqRegions.length >= 2) || (room.players || []).some((p) => p.regionCode))) {
            // Đấu Tự Do / Phòng Bạn Bè: GIỮ NGUYÊN vùng khởi đầu từng người chơi & chủ phòng đã chọn!
            const picked = [];
            const playersList = room.players || [];
            for (let i = 0; i < playerCnt; i += 1) {
              const pCode = playersList[i]?.regionCode;
              const reqCode = Array.isArray(reqRegions) ? reqRegions[i] : null;
              const chosen = (preserveSelections && reqCode) ? reqCode : (pCode || reqCode);
              if (chosen && !picked.includes(chosen)) {
                picked.push(chosen);
              }
            }
            const fallbackTheater = pickRandomMatchTheater(playerCnt, humanIds);
            for (const fc of fallbackTheater.factionRegions) {
              if (picked.length >= playerCnt) break;
              if (!picked.includes(fc)) picked.push(fc);
            }
            factionRegions = picked.slice(0, playerCnt);
            regionId = factionRegions[0] || fallbackTheater.regionId;
          } else {
            const theater = pickRandomMatchTheater(playerCnt, humanIds);
            regionId = theater.regionId;
            factionRegions = theater.factionRegions;
          }
          room.regionId = regionId;
          room.factionRegions = factionRegions;
          room.factionCount = playerCnt;
          if (Array.isArray(reqTeams) && reqTeams.length >= 2) {
            room.slotTeams = reqTeams.slice(0, 6);
          }
          for (let i = 0; i < (room.players || []).length; i += 1) {
            const p = room.players[i];
            const assignedCode = factionRegions[i] || factionRegions[0];
            p.regionCode = assignedCode;
            await pool.query(
              'UPDATE room_players SET region_code = ? WHERE room_id = ? AND user_id = ?',
              [assignedCode, roomId, p.userId],
            ).catch(() => {});
          }
          registerActiveMatchSession({
            matchId: `mm-${roomId}`,
            roomId,
            matchKey: `mm-${roomId}`,
            mode: 'multiplayer',
            title: room.name,
            isRanked: isRankedRoom,
            teamSize: playerCnt,
            room,
            humanUserIds: humanIds,
          });
        }
        io.to(`room:${roomId}`).emit('room:started', { room });
        await broadcastRooms(io);
      } catch (err) {
        console.error('[SOCKET room:start]', err);
      }
    });

    socket.on('mp:packet', ({ type, payload } = {}) => {
      if (!type || !payload?.roomId) return;
      if (!allowMpPacket(socket.id)) return;
      const roomId = payload.roomId;

      // Kiểm tra hợp lệ cơ bản cho lệnh vận lương / khóa kho / nâng cấp thành trong trận Rank/Online (chống lỗi thiếu trường)
      if (type === 'MP_CONQUEST_CMD') {
        const cmd = String(payload.cmd || '');
        if (cmd === 'SUPPLY_WAGON') {
          const amt = Number(payload.amount || 0);
          if (!payload.factionId || !payload.fromCode || !payload.toCode || payload.fromCode === payload.toCode || !Number.isFinite(amt) || amt <= 0) {
            return;
          }
        } else if ((cmd === 'TOGGLE_SUPPLY_LOCK' || cmd === 'UPGRADE_CITY') && (!payload.factionId || !payload.nodeCode)) {
          return;
        }
      }

      if (type === 'MP_CONQUEST_STATE' && payload.snapshot) {
        const prev = roomSnapshots.get(roomId);
        const now = Date.now();
        // Giới hạn tần suất relay trạng thái trận tối đa ~8Hz/phòng (120ms) tránh nghẽn mạng & lag client di động
        if (prev && now - (prev.relayTs || 0) < 120) {
          prev.data = payload.snapshot;
          return;
        }
        const prevSaveTs = prev?.saveTs || 0;
        const prevTouchTs = prev?.touchTs || 0;
        const shouldSave = !prev || now - prevSaveTs >= 5000;
        const shouldTouch = shouldSave && (!prev || now - prevTouchTs >= 60000);
        roomSnapshots.set(roomId, {
          kind: 'CONQUEST',
          data: payload.snapshot,
          ts: now,
          relayTs: now,
          saveTs: shouldSave ? now : prevSaveTs,
          touchTs: shouldTouch ? now : prevTouchTs,
        });
        if (shouldSave) {
          saveActiveMatchSnapshot(socket.user.id, { roomId, snapshot: payload.snapshot });
          if (shouldTouch) {
            touchRoomActivity(roomId);
          }
        }
      }
      if (type === 'MP_MATCH_END') {
        roomSnapshots.delete(roomId);
        pool.query("UPDATE rooms SET status = 'FINISHED', updated_at = NOW() WHERE id = ? AND status = 'PLAYING'", [roomId])
          .then(() => broadcastRooms(io))
          .catch(() => {});
      }
      if (type === 'MP_SYNC_REQUEST') {
        socket.join(`room:${roomId}`);
        const snap = roomSnapshots.get(roomId) || getActiveMatchSnapshotByRoom(roomId);
        if (snap?.data) {
          socket.emit('mp:packet', {
            type: 'MP_RESUME_SNAPSHOT',
            payload: { roomId, snapshot: { kind: 'CONQUEST', data: snap.data }, ts: snap.ts || Date.now() },
          });
        }
      }
      socket.to(`room:${roomId}`).emit('mp:packet', {
        type,
        payload: { ...payload, senderUserId: socket.user.id },
      });
    });

    // ========================================================================
    // 5. CHIẾN KHU MÙA GIẢI (22 VÙNG ĐẤT): ĐỒNG BỘ REALTIME, MỜI BẠN & CHIẾN THƯ PvP 25s
    // ========================================================================
    socket.on('world:subscribe', ({ worldId } = {}) => {
      if (!worldId) return;
      socket.join(`world:${worldId}`);
      touchWatchedWorld(worldId);
      socket.emit('world:live_battles', {
        worldId,
        liveBattles: getLiveBattlesForWorld(worldId),
      });
    });

    socket.on('world:unsubscribe', ({ worldId } = {}) => {
      if (!worldId) return;
      socket.leave(`world:${worldId}`);
    });

    socket.on('world:battle:end', ({ worldId, empireCodes = [], finished = false } = {}) => {
      // Nếu trận đã kết thúc hợp lệ (người chơi thắng/thua/hòa và đã gửi kết quả) -> CHỈ xóa khóa trận, TUYỆT ĐỐI không bàn giao cho Bot đánh lại!
      if (finished) {
        clearLiveBattleForEmpires(worldId || null, empireCodes, socket.user.id);
        return;
      }
      // Chỉ khi người chơi thoát bỏ trận giữa chừng chưa đánh xong -> mới bàn giao cho Bot đánh tiếp
      handoverPlayerBattleToAi(worldId || null, socket.user.id);
    });

    socket.on('world:live_snapshot', ({ worldId, snapshot } = {}) => {
      if (!worldId || !snapshot) return;
      saveLiveBattleSnapshot(worldId, socket.user.id, snapshot);
    });

    socket.on('world:spectate:join', ({ worldId, battleId } = {}) => {
      if (!battleId) return;
      socket.join(`spectate:${battleId}`);
      const snap = getLiveBattleSnapshot(battleId);
      const b = getLiveBattleById(worldId, battleId);
      if (snap) {
        socket.emit('world:spectate:snapshot', {
          worldId,
          battleId,
          snapshot: snap,
          elapsedSec: b ? Math.max(0, Math.floor((Date.now() - b.startedAt) / 1000)) : 0,
        });
      }
    });

    socket.on('world:spectate:leave', ({ battleId } = {}) => {
      if (!battleId) return;
      socket.leave(`spectate:${battleId}`);
    });

    socket.on('world:invite', async ({ targetUserId, worldId } = {}) => {
      try {
        const tid = String(targetUserId || '').trim();
        if (!tid || !worldId || tid === socket.user.id) return;
        const detail = await getWorldDetail(worldId, socket.user.id);
        if (!detail?.world) {
          socket.emit('invite:error', { message: 'Chiến Khu không còn tồn tại.' });
          return;
        }
        const [targets] = await pool.query(
          'SELECT id, display_name, is_active FROM users WHERE id = ? LIMIT 1',
          [tid],
        );
        const target = targets[0];
        if (!target || !target.is_active) {
          socket.emit('invite:error', { message: 'Không tìm thấy người bạn này.' });
          return;
        }
        const targetSockets = io.sockets.adapter.rooms.get(`user:${target.id}`);
        if (!targetSockets || targetSockets.size === 0) {
          socket.emit('invite:error', { message: `${target.display_name} hiện đang ngoại tuyến. Hãy gửi mã mời ${detail.world.inviteCode}!` });
          return;
        }
        const myRankRow = await getUserRankSnapshot(socket.user.id);
        const myTier = getRankTier(myRankRow?.rank_tier || 'SAT');
        const inviteId = crypto.randomUUID();
        const invitePayload = {
          inviteId,
          kind: 'world',
          worldId: detail.world.id,
          worldNumber: detail.world.worldNumber,
          worldName: detail.world.name,
          inviteCode: detail.world.inviteCode,
          roomName: detail.world.name,
          roomCode: detail.world.inviteCode,
          fromUser: {
            userId: socket.user.id,
            username: socket.user.username,
            displayName: socket.user.displayName,
            rankTier: myTier.code,
            rankName: myTier.name,
            rankIcon: myTier.icon,
          },
          targetUserId: target.id,
          createdAt: Date.now(),
        };
        pendingInvites.set(inviteId, invitePayload);
        io.to(`user:${target.id}`).emit('friend:invite', invitePayload);
        socket.emit('invite:sent', { inviteId, targetDisplayName: target.display_name });
      } catch (err) {
        console.error('[SOCKET world:invite]', err);
        socket.emit('invite:error', { message: 'Không thể gửi lời mời vào Chiến Khu.' });
      }
    });

    socket.on('world:challenge', async ({ worldId, attackerRegionCode, targetRegionCode, theaterMode = 'LAND' } = {}) => {
      try {
        if (!worldId || !attackerRegionCode || !targetRegionCode) return;
        const info = await resolveRegionDefender(worldId, targetRegionCode);
        if (!info?.world) {
          socket.emit('world:challenge:error', { message: 'Chiến Khu không tồn tại.' });
          return;
        }
        if (info.world.status !== 'ACTIVE') {
          socket.emit('world:challenge:error', { message: 'Chiến Khu này đã kết thúc Mùa Giải!' });
          return;
        }

        // Ràng buộc giáp biên giới nghiêm ngặt cho Chiến Khu Tranh Bá & Bạn Bè (chỉ được đánh vùng kế bên lãnh thổ mình đang sở hữu/đã chiếm!)
        if (info.world.mode !== 'SOLO_BOT') {
          const attSeat = (info.seats || []).find((s) => s.userId === socket.user.id && s.status === 'ACTIVE') || null;
          if (!attSeat) {
            socket.emit('world:challenge:error', { message: 'Bạn không còn lãnh thổ hoạt động trong Chiến Khu này.' });
            return;
          }
          const attCode = attSeat.regionCode;
          const attEmpire = resolveControllingEmpire(info.season, attCode);
          if (isRegionFullyOwnedBy(info.season, targetRegionCode, attEmpire)) {
            socket.emit('world:challenge:error', { message: '🚫 Vùng đất này đã thuộc quyền kiểm soát trọn vẹn của bạn!' });
            return;
          }
          if (!areRegionsOrEmpiresBordering(info.season, attCode, targetRegionCode)) {
            socket.emit('world:challenge:error', {
              message: '🚫 Không thể đánh vượt biên! Chỉ được tiến đánh vùng giáp ranh với lãnh thổ gốc hoặc vùng đất bạn đã chiếm được.',
            });
            return;
          }
          attackerRegionCode = attCode;

          // Ràng buộc chống mời/đánh chồng khi 1 trong 2 phe đang bận giao chiến ở trận khác!
          if (isUserInActiveWorldBattle(socket.user.id) || isEmpireBusyInWorld(worldId, attEmpire)) {
            socket.emit('world:challenge:error', { message: '⚔️ Bạn đang có một trận chiến chưa kết thúc trong Chiến Khu này!' });
            return;
          }
          if (isEmpireBusyInWorld(worldId, info.defenderEmpireCode) || (info.defenderSeat && isUserInActiveWorldBattle(info.defenderSeat.userId))) {
            socket.emit('world:challenge:error', { message: '⚔️ Đối thủ này đang bận giao chiến ở một mặt trận khác! Hãy chờ hoặc chọn vùng biên giới khác.' });
            return;
          }
        }

        const defSeat = info.defenderSeat;
        // 1. Nếu vùng đích thuộc về Bot trống hoặc chính mình -> vào trận ngay!
        if (!defSeat || defSeat.userId === socket.user.id) {
          registerLiveWorldBattle({
            worldId,
            kind: 'PLAYER_VS_AI',
            attackerEmpireCode: resolveControllingEmpire(info.season, attackerRegionCode),
            attackerRegionCode,
            attackerName: socket.user.displayName,
            attackerUserId: socket.user.id,
            defenderEmpireCode: info.defenderEmpireCode,
            defenderRegionCode: targetRegionCode,
            defenderName: defSeat?.displayName || info.defenderEmpireCode,
            targetRegionCode,
          });
          socket.emit('world:challenge:resolved', {
            mode: 'AI_DEFENSE',
            reason: 'BOT_TERRITORY',
            worldId,
            attackerRegionCode,
            targetRegionCode,
            defenderEmpireCode: info.defenderEmpireCode,
            defenderSeat: null,
            theaterMode,
          });
          return;
        }

        // 1b. Nếu chủ đất là tài khoản Bot ngụy trang giống người thật -> giữ nguyên tên/rank thật, chờ 1.6s tự nhiên nếu đang hiện "Online" rồi vào trận mượt mà!
        if (defSeat._isBotInternal) {
          const publicSeat = { ...defSeat };
          delete publicSeat._isBotInternal;
          delete publicSeat.isBot;
          const startBotFight = () => registerLiveWorldBattle({
            worldId,
            kind: 'PLAYER_VS_AI',
            attackerEmpireCode: resolveControllingEmpire(info.season, attackerRegionCode),
            attackerRegionCode,
            attackerName: socket.user.displayName,
            attackerUserId: socket.user.id,
            defenderEmpireCode: info.defenderEmpireCode,
            defenderRegionCode: targetRegionCode,
            defenderName: publicSeat.displayName,
            targetRegionCode,
          });
          if (defSeat.isOnline) {
            const fakeCid = crypto.randomUUID();
            socket.emit('world:challenge:waiting', {
              challengeId: fakeCid,
              worldId,
              worldNumber: info.world.worldNumber,
              worldName: info.world.name,
              defenderName: defSeat.displayName,
              defenderRankIcon: defSeat.rankIcon,
              attackerRegionCode,
              targetRegionCode,
              expiresInSec: Math.round(WORLD_CHALLENGE_TIMEOUT_MS / 1000),
              expiresAt: Date.now() + WORLD_CHALLENGE_TIMEOUT_MS,
            });
            setTimeout(() => {
              startBotFight();
              socket.emit('world:challenge:resolved', {
                challengeId: fakeCid,
                mode: 'AI_DEFENSE',
                reason: 'ENGAGED',
                worldId,
                attackerRegionCode,
                targetRegionCode,
                defenderEmpireCode: info.defenderEmpireCode,
                defenderSeat: publicSeat,
                theaterMode,
              });
            }, 1400 + Math.floor(Math.random() * 1200));
          } else {
            startBotFight();
            socket.emit('world:challenge:resolved', {
              mode: 'AI_DEFENSE',
              reason: 'DEFENDER_OFFLINE',
              worldId,
              attackerRegionCode,
              targetRegionCode,
              defenderEmpireCode: info.defenderEmpireCode,
              defenderSeat: publicSeat,
              theaterMode,
            });
          }
          return;
        }

        // 2. Kiểm tra Khiên Hậu Chiến 15 phút bảo hộ chống đánh dồn khi offline
        if (defSeat.shieldRemainingSec > 0) {
          const mins = Math.max(1, Math.ceil(defSeat.shieldRemainingSec / 60));
          socket.emit('world:challenge:error', {
            message: `🛡️ ${defSeat.displayName} đang có Khiên Hậu Chiến bảo hộ (còn ~${mins} phút). Hãy đánh vùng khác trước!`,
          });
          return;
        }

        // 3. Kiểm tra chủ đất có đang Online hay không (A1!)
        const defSockets = io.sockets.adapter.rooms.get(`user:${defSeat.userId}`);
        if (!defSockets || defSockets.size === 0) {
          // Đăng ký khóa trận ngay để không có phe thứ 3 nào đánh lén 2 bên trong lúc đang giao chiến!
          registerLiveWorldBattle({
            worldId,
            kind: 'PLAYER_VS_AI',
            attackerEmpireCode: resolveControllingEmpire(info.season, attackerRegionCode),
            attackerRegionCode,
            attackerName: socket.user.displayName,
            attackerUserId: socket.user.id,
            defenderEmpireCode: info.defenderEmpireCode,
            defenderRegionCode: targetRegionCode,
            defenderName: defSeat.displayName,
            defenderUserId: defSeat.userId,
            targetRegionCode,
            isOfflineHumanDefense: true,
          });
          socket.emit('world:challenge:resolved', {
            mode: 'AI_DEFENSE',
            reason: 'DEFENDER_OFFLINE',
            worldId,
            attackerRegionCode,
            targetRegionCode,
            defenderEmpireCode: info.defenderEmpireCode,
            defenderSeat: defSeat,
            theaterMode,
          });
          return;
        }

        // 4. Chủ đất đang Online -> Gửi CHIẾN THƯ PvP 25 GIÂY!
        const myRankRow = await getUserRankSnapshot(socket.user.id);
        const myTier = getRankTier(myRankRow?.rank_tier || 'SAT');
        const challengeId = crypto.randomUUID();
        const expiresAt = Date.now() + WORLD_CHALLENGE_TIMEOUT_MS;

        const timer = setTimeout(() => {
          const ch = pendingWorldChallenges.get(challengeId);
          if (!ch) return;
          pendingWorldChallenges.delete(challengeId);
          io.to(`user:${ch.attackerUserId}`).emit('world:challenge:resolved', {
            challengeId,
            mode: 'AI_DEFENSE',
            reason: 'TIMEOUT',
            worldId: ch.worldId,
            attackerRegionCode: ch.attackerRegionCode,
            targetRegionCode: ch.targetRegionCode,
            defenderEmpireCode: ch.defenderEmpireCode,
            defenderSeat: ch.defenderSeat,
            theaterMode: ch.theaterMode,
          });
          io.to(`user:${ch.defenderUserId}`).emit('world:challenge:expired', { challengeId });
        }, WORLD_CHALLENGE_TIMEOUT_MS);

        const challenge = {
          challengeId,
          worldId,
          worldNumber: info.world.worldNumber,
          worldName: info.world.name,
          attackerUserId: socket.user.id,
          attackerName: socket.user.displayName,
          attackerRankIcon: myTier.icon,
          attackerRegionCode,
          defenderUserId: defSeat.userId,
          defenderName: defSeat.displayName,
          defenderEmpireCode: info.defenderEmpireCode,
          defenderSeat: defSeat,
          targetRegionCode,
          theaterMode,
          expiresAt,
          timer,
        };
        pendingWorldChallenges.set(challengeId, challenge);

        socket.emit('world:challenge:waiting', {
          challengeId,
          worldId,
          worldNumber: info.world.worldNumber,
          worldName: info.world.name,
          defenderName: defSeat.displayName,
          defenderRankIcon: defSeat.rankIcon,
          attackerRegionCode,
          targetRegionCode,
          expiresInSec: Math.round(WORLD_CHALLENGE_TIMEOUT_MS / 1000),
          expiresAt,
        });

        io.to(`user:${defSeat.userId}`).emit('world:challenge:incoming', {
          challengeId,
          worldId,
          worldNumber: info.world.worldNumber,
          worldName: info.world.name,
          attackerUserId: socket.user.id,
          attackerName: socket.user.displayName,
          attackerRankIcon: myTier.icon,
          attackerRegionCode,
          targetRegionCode,
          defenderEmpireCode: info.defenderEmpireCode,
          theaterMode,
          expiresInSec: Math.round(WORLD_CHALLENGE_TIMEOUT_MS / 1000),
          expiresAt,
        });
      } catch (err) {
        console.error('[SOCKET world:challenge]', err);
        socket.emit('world:challenge:error', { message: 'Không thể gửi chiến thư vào lúc này.' });
      }
    });

    socket.on('world:challenge:cancel', ({ challengeId } = {}) => {
      const ch = pendingWorldChallenges.get(challengeId);
      if (!ch || ch.attackerUserId !== socket.user.id) return;
      clearTimeout(ch.timer);
      pendingWorldChallenges.delete(challengeId);
      io.to(`user:${ch.defenderUserId}`).emit('world:challenge:expired', { challengeId, cancelled: true });
      socket.emit('world:challenge:expired', { challengeId, cancelled: true });
    });

    socket.on('world:challenge:respond', async ({ challengeId, accept = false } = {}) => {
      try {
        const ch = pendingWorldChallenges.get(challengeId);
        if (!ch || ch.defenderUserId !== socket.user.id) return;
        clearTimeout(ch.timer);
        pendingWorldChallenges.delete(challengeId);

        if (!accept) {
          if (ch.isBotInvasion) {
            // Người chơi để AI thủ hộ trước đợt tấn công từ láng giềng -> chạy trận AI_VS_AI trên bản đồ!
            registerLiveWorldBattle({
              worldId: ch.worldId,
              kind: 'AI_VS_AI',
              attackerEmpireCode: ch.attackerEmpireCode,
              attackerRegionCode: ch.attackerRegionCode,
              attackerName: ch.attackerName,
              defenderEmpireCode: ch.defenderEmpireCode,
              defenderRegionCode: ch.targetRegionCode,
              defenderName: ch.defenderName,
              targetRegionCode: ch.targetRegionCode,
              isOfflineHumanDefense: true,
            });
            return;
          }
          registerLiveWorldBattle({
            worldId: ch.worldId,
            kind: 'PLAYER_VS_AI',
            attackerEmpireCode: ch.attackerRegionCode,
            attackerRegionCode: ch.attackerRegionCode,
            attackerName: ch.attackerName,
            attackerUserId: ch.attackerUserId,
            defenderEmpireCode: ch.defenderEmpireCode,
            defenderRegionCode: ch.targetRegionCode,
            defenderName: ch.defenderName,
            targetRegionCode: ch.targetRegionCode,
            isOfflineHumanDefense: true,
          });
          io.to(`user:${ch.attackerUserId}`).emit('world:challenge:resolved', {
            challengeId,
            mode: 'AI_DEFENSE',
            reason: 'DECLINED',
            worldId: ch.worldId,
            attackerRegionCode: ch.attackerRegionCode,
            targetRegionCode: ch.targetRegionCode,
            defenderEmpireCode: ch.defenderEmpireCode,
            defenderSeat: ch.defenderSeat,
            theaterMode: ch.theaterMode,
          });
          return;
        }

        // Trường hợp chấp nhận ứng chiến trước đợt tấn công từ Láng Giềng Bot -> Người chơi tự cầm quân thủ thành ngay!
        if (ch.isBotInvasion) {
          registerLiveWorldBattle({
            worldId: ch.worldId,
            kind: 'PLAYER_VS_AI',
            attackerEmpireCode: ch.attackerEmpireCode,
            attackerRegionCode: ch.attackerRegionCode,
            attackerName: ch.attackerName,
            defenderEmpireCode: ch.defenderEmpireCode,
            defenderRegionCode: ch.targetRegionCode,
            defenderName: ch.defenderName,
            defenderUserId: ch.defenderUserId,
            targetRegionCode: ch.targetRegionCode,
          });
          io.to(`user:${ch.defenderUserId}`).emit('world:challenge:resolved', {
            challengeId,
            mode: 'BOT_INVASION_DEFEND',
            reason: 'ACCEPTED',
            worldId: ch.worldId,
            attackerRegionCode: ch.attackerRegionCode,
            attackerEmpireCode: ch.attackerEmpireCode,
            attackerName: ch.attackerName,
            targetRegionCode: ch.targetRegionCode,
            defenderEmpireCode: ch.defenderEmpireCode,
            theaterMode: ch.theaterMode,
          });
          return;
        }

        // Chủ đất CHẤP NHẬN ỨNG CHIẾN -> Tạo phòng PvP trực tiếp ngay lập tức cho 2 người!
        const roomId = crypto.randomUUID();
        const code = `WD${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const roomName = `⚔️ Map #${String(ch.worldNumber).padStart(2, '0')} · ${ch.attackerName} vs ${ch.defenderName}`.slice(0, 120);

        await pool.query(
          `INSERT INTO rooms (id, code, name, host_user_id, is_private, password_hash, max_players, status)
           VALUES (?, ?, ?, ?, 1, NULL, 2, 'PLAYING')`,
          [roomId, code, roomName, ch.attackerUserId],
        );
        await pool.query(
          `INSERT INTO room_players (room_id, user_id, slot_index, region_code, team_id, is_ready)
           VALUES (?, ?, 0, ?, 'TEAM_1', 1), (?, ?, 1, ?, 'TEAM_2', 1)`,
          [roomId, ch.attackerUserId, ch.attackerRegionCode, roomId, ch.defenderUserId, ch.targetRegionCode],
        );

        const room = await getRoomById(roomId);
        if (!room) throw new Error('Không thể khởi tạo phòng PvP Chiến Khu.');
        room.factionCount = 2;
        room.factionRegions = [ch.attackerRegionCode, ch.targetRegionCode];
        room.slotTeams = ['TEAM_1', 'TEAM_2'];
        room.worldMeta = {
          worldId: ch.worldId,
          worldNumber: ch.worldNumber,
          worldName: ch.worldName,
          attackerRegionCode: ch.attackerRegionCode,
          targetRegionCode: ch.targetRegionCode,
          defenderEmpireCode: ch.defenderEmpireCode,
          theaterMode: ch.theaterMode,
        };

        // Gắn tất cả socket của 2 người chơi vào room:${roomId}
        const attSockets = io.sockets.adapter.rooms.get(`user:${ch.attackerUserId}`);
        if (attSockets) {
          for (const sid of attSockets) io.sockets.sockets.get(sid)?.join(`room:${roomId}`);
        }
        const defSockets = io.sockets.adapter.rooms.get(`user:${ch.defenderUserId}`);
        if (defSockets) {
          for (const sid of defSockets) io.sockets.sockets.get(sid)?.join(`room:${roomId}`);
        }

        const baseMatched = {
          roomId,
          roomCode: code,
          roomName,
          matchKey: `world-${ch.worldId}-${roomId}`,
          mode: 'world_pvp',
          targetPlayers: 2,
          humanCount: 2,
          factionRegions: [ch.attackerRegionCode, ch.targetRegionCode],
          slotTeams: ['TEAM_1', 'TEAM_2'],
          worldMeta: room.worldMeta,
        };

        registerLiveWorldBattle({
          worldId: ch.worldId,
          kind: 'PVP',
          attackerEmpireCode: ch.attackerRegionCode,
          attackerRegionCode: ch.attackerRegionCode,
          attackerName: ch.attackerName,
          attackerUserId: ch.attackerUserId,
          defenderEmpireCode: ch.defenderEmpireCode,
          defenderRegionCode: ch.targetRegionCode,
          defenderName: ch.defenderName,
          defenderUserId: ch.defenderUserId,
          targetRegionCode: ch.targetRegionCode,
        });

        io.to(`user:${ch.attackerUserId}`).emit('world:challenge:pvp_start', {
          challengeId,
          room,
          worldMeta: room.worldMeta,
          matched: { ...baseMatched, myFactionId: 'F1', isHost: true },
        });
        io.to(`user:${ch.defenderUserId}`).emit('world:challenge:pvp_start', {
          challengeId,
          room,
          worldMeta: room.worldMeta,
          matched: { ...baseMatched, myFactionId: 'F2', isHost: false },
        });
      } catch (err) {
        console.error('[SOCKET world:challenge:respond]', err);
        io.to(`user:${socket.user.id}`).emit('world:challenge:error', { message: 'Không thể khởi động trận PvP trực tiếp.' });
      }
    });

    // ====== KÊNH CHAT THẾ GIỚI, DỊCH TIN NHẮN, NHẮN RIÊNG, NHÓM CHAT & CHAT TRONG TRẬN ======
    socket.on('chat:world:join', async (cb) => {
      await hydrateUserChatFromDb(socket.user.id);
      if (typeof cb === 'function') {
        cb({
          ok: true,
          messages: getRecentWorldMessages(50),
          bots: listBotPersonas(),
          dmThreads: listDmThreadsForUser(socket.user.id),
          groups: listGroupsForUser(socket.user.id),
        });
      }
    });

    socket.on('chat:world:send', (payload = {}, cb) => {
      const access = checkModeAccess('WORLD_CHAT', socket.user);
      if (!access.allowed) {
        if (typeof cb === 'function') cb({ ok: false, error: access.message });
        return;
      }
      const res = postUserWorldMessage(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('chat:translate', async (payload = {}, cb) => {
      if (!allowChatTranslate(socket.user.id)) {
        if (typeof cb === 'function') cb({ ok: false, error: 'Bạn dịch hơi nhanh, chờ vài giây nhé.' });
        return;
      }
      const res = await translateMessageText(payload);
      if (typeof cb === 'function') cb(res);
    });

    // Nhắn tin riêng (DM 1-1)
    socket.on('chat:dm:list', async (cb) => {
      await hydrateUserChatFromDb(socket.user.id);
      if (typeof cb === 'function') cb({ ok: true, threads: listDmThreadsForUser(socket.user.id) });
    });

    socket.on('chat:dm:history', async ({ peerId } = {}, cb) => {
      await hydrateUserChatFromDb(socket.user.id);
      if (typeof cb === 'function') cb({ ok: true, messages: getDmHistory(socket.user.id, peerId) });
    });

    socket.on('chat:dm:send', (payload = {}, cb) => {
      const res = sendDirectMessage(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    // Nhóm chat (Groups)
    socket.on('chat:group:list', async (cb) => {
      await hydrateUserChatFromDb(socket.user.id);
      if (typeof cb === 'function') cb({ ok: true, groups: listGroupsForUser(socket.user.id) });
    });

    socket.on('chat:group:create', (payload = {}, cb) => {
      if (!allowGroupAction(socket.user.id)) {
        if (typeof cb === 'function') cb({ ok: false, error: 'Bạn tạo nhóm quá nhanh, chờ một lát nhé.' });
        return;
      }
      const res = createChatGroup(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('chat:group:update', async (payload = {}, cb) => {
      const res = await updateChatGroup(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('chat:group:delete', async (payload = {}, cb) => {
      const res = await deleteChatGroup(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('chat:group:join', (payload = {}, cb) => {
      if (!allowGroupAction(socket.user.id)) {
        if (typeof cb === 'function') cb({ ok: false, error: 'Bạn thử mã nhóm quá nhanh, chờ một lát nhé.' });
        return;
      }
      const res = joinChatGroupByCode(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('chat:group:invite', (payload = {}, cb) => {
      const res = inviteToChatGroup(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('chat:group:leave', (payload = {}, cb) => {
      const res = leaveChatGroup(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('chat:group:history', async ({ groupId } = {}, cb) => {
      await hydrateUserChatFromDb(socket.user.id);
      if (typeof cb === 'function') cb({ ok: true, messages: getGroupMessages(socket.user.id, groupId) });
    });

    socket.on('chat:group:send', (payload = {}, cb) => {
      const res = sendGroupMessage(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    // Thả cảm xúc & Thu hồi tin nhắn (trong 2 phút)
    socket.on('chat:react', (payload = {}, cb) => {
      const res = toggleMessageReaction(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('chat:recall', (payload = {}, cb) => {
      const res = recallMessage(socket.user, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('chat:battle:send', ({ roomId, text } = {}, cb) => {
      const clean = String(text || '').trim().slice(0, 120);
      if (!roomId || !clean) {
        if (typeof cb === 'function') cb({ ok: false });
        return;
      }
      const msg = {
        id: `bc_${crypto.randomUUID().slice(0, 10)}`,
        roomId,
        userId: socket.user.id,
        displayName: socket.user.displayName || socket.user.username || 'Lãnh Chúa',
        text: clean,
        createdAt: new Date().toISOString(),
      };
      io.to(`room:${roomId}`).emit('chat:battle:msg', msg);
      if (typeof cb === 'function') cb({ ok: true, message: msg });
    });
  });
}
