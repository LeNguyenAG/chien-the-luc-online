import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { findUserById, serializeUser, verifyToken } from '../middleware/auth.middleware.js';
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

const roomSnapshots = new Map();
const disconnectGraceTimers = new Map(); // userId -> timeout handle
const DISCONNECT_FORFEIT_MS = 90000; // 90s chờ kết nối lại trước khi xử thua bỏ trận Online/Rank
const pendingInvites = new Map(); // inviteId -> invite object (tự hết hạn sau 60s)
const INVITE_TTL_MS = 60000;

function cleanupExpiredInvites() {
  const now = Date.now();
  for (const [id, inv] of pendingInvites.entries()) {
    if (now - inv.createdAt > INVITE_TTL_MS) pendingInvites.delete(id);
  }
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
  attachLiveSnapshotGetter((rid) => roomSnapshots.get(rid) || null);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || '';
      if (!token) return next(new Error('UNAUTHORIZED'));
      const payload = verifyToken(token);
      const row = await findUserById(payload.sub);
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

    pool.query('UPDATE users SET is_online = 1, last_seen = NOW(3) WHERE id = ?', [uid]).catch(() => {});
    notifyFriendsPresence(io, uid, true);
    socket.emit('auth:ready', { user: socket.user });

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
        await pool.query("UPDATE rooms SET status = 'PLAYING' WHERE id = ?", [roomId]);
        const room = await getRoomById(roomId);
        if (room) {
          const isRankedRoom = String(room.code || '').startsWith('RK');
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
        const shouldSave = !prev || now - prevSaveTs >= 5000;
        roomSnapshots.set(roomId, {
          kind: 'CONQUEST',
          data: payload.snapshot,
          ts: now,
          relayTs: now,
          saveTs: shouldSave ? now : prevSaveTs,
        });
        if (shouldSave) {
          saveActiveMatchSnapshot(socket.user.id, { roomId, snapshot: payload.snapshot });
          if (!prev || now - (prev.touchTs || 0) >= 60000) {
            const curSnap = roomSnapshots.get(roomId);
            if (curSnap) curSnap.touchTs = now;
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
  });
}
