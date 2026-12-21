import pool from '../config/db.js';

const DEFAULT_REGIONS = ['TU_LE', 'KINH_CHAU', 'DUONG_CHAU', 'KY_CHAU', 'ICH_CHAU', 'LUONG_CHAU'];
let lastStaleCleanupMs = 0;

/**
 * Tự động đóng các phòng kẹt / zombie để không bao giờ còn phòng "Đang giao chiến" hàng giờ mà không vào được:
 * - Khi server vừa khởi động (`isStartup = true`): đóng mọi phòng PLAYING cũ hơn 2 phút (RAM đã reset nên không còn host).
 * - Khi đang chạy: đóng phòng PLAYING không cập nhật quá 40 phút, phòng WAITING không có người online quá 30 phút, và xóa phòng 0 người.
 */
export async function cleanupStaleRooms({ isStartup = false, force = false } = {}) {
  const now = Date.now();
  if (!isStartup && !force && now - lastStaleCleanupMs < 120000) return 0;
  lastStaleCleanupMs = now;
  let affected = 0;
  try {
    const playingCutoffMin = isStartup ? 2 : 40;
    const [r1] = await pool.query(
      `UPDATE rooms
       SET status = 'FINISHED', updated_at = NOW()
       WHERE status = 'PLAYING'
         AND COALESCE(updated_at, created_at) < DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
      [playingCutoffMin],
    );
    affected += Number(r1?.affectedRows || 0);

    // Đóng phòng WAITING quá 30 phút mà không còn người chơi thật nào đang online
    const [r2] = await pool.query(
      `UPDATE rooms r
       SET r.status = 'FINISHED', r.updated_at = NOW()
       WHERE r.status = 'WAITING'
         AND COALESCE(r.updated_at, r.created_at) < DATE_SUB(NOW(), INTERVAL 30 MINUTE)
         AND NOT EXISTS (
           SELECT 1 FROM room_players rp
           JOIN users u ON u.id = rp.user_id
           WHERE rp.room_id = r.id AND u.is_bot = 0 AND u.is_online = 1
         )`,
    );
    affected += Number(r2?.affectedRows || 0);

    // Đóng mọi phòng WAITING/PLAYING bị mồ côi (0 người chơi trong room_players)
    const [r3] = await pool.query(
      `UPDATE rooms r
       SET r.status = 'FINISHED', r.updated_at = NOW()
       WHERE r.status IN ('WAITING', 'PLAYING')
         AND NOT EXISTS (SELECT 1 FROM room_players rp WHERE rp.room_id = r.id)`,
    );
    affected += Number(r3?.affectedRows || 0);
  } catch (err) {
    console.warn('[ROOMS CLEANUP]', err?.message || err);
  }
  return affected;
}

export async function touchRoomActivity(roomId) {
  if (!roomId) return;
  try {
    await pool.query('UPDATE rooms SET updated_at = NOW() WHERE id = ?', [roomId]);
  } catch { /* ignore */ }
}

export async function listOpenRooms() {
  await cleanupStaleRooms();
  const [rooms] = await pool.query(`
    SELECT
      r.id, r.code, r.name, r.host_user_id, r.is_private,
      r.max_players, r.status, r.created_at, r.updated_at,
      u.username AS host_username, u.display_name AS host_display_name
    FROM rooms r
    JOIN users u ON u.id = r.host_user_id
    WHERE r.status = 'WAITING'
       OR (r.status = 'PLAYING' AND COALESCE(r.updated_at, r.created_at) >= DATE_SUB(NOW(), INTERVAL 40 MINUTE))
    ORDER BY r.created_at DESC
    LIMIT 60
  `);

  if (!rooms.length) return [];

  const roomIds = rooms.map((r) => r.id);
  const placeholders = roomIds.map(() => '?').join(',');
  const [players] = await pool.query(
    `
    SELECT
      rp.room_id, rp.user_id, rp.slot_index, rp.region_code, rp.team_id, rp.is_ready, rp.joined_at,
      u.username, u.display_name, u.avatar_url, u.system_role
    FROM room_players rp
    JOIN users u ON u.id = rp.user_id
    WHERE rp.room_id IN (${placeholders})
    ORDER BY rp.slot_index ASC, rp.joined_at ASC
    `,
    roomIds,
  );

  const byRoom = new Map();
  for (const p of players) {
    if (!byRoom.has(p.room_id)) byRoom.set(p.room_id, []);
    byRoom.get(p.room_id).push({
      userId: p.user_id,
      username: p.username,
      displayName: p.display_name,
      avatarUrl: p.avatar_url || null,
      systemRole: p.system_role,
      slotIndex: Number(p.slot_index),
      regionCode: p.region_code,
      teamId: p.team_id || 'FFA',
      isReady: Boolean(p.is_ready),
      joinedAt: p.joined_at,
    });
  }

  return rooms.map((r) => {
    const list = byRoom.get(r.id) || [];
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      hostUserId: r.host_user_id,
      hostUsername: r.host_username,
      hostDisplayName: r.host_display_name,
      isPrivate: Boolean(r.is_private),
      maxPlayers: Number(r.max_players),
      playerCount: list.length,
      status: r.status,
      players: list,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });
}

export async function getRoomById(roomId) {
  const [rows] = await pool.query(
    `
    SELECT
      r.id, r.code, r.name, r.host_user_id, r.is_private,
      r.max_players, r.status, r.created_at, r.updated_at,
      u.username AS host_username, u.display_name AS host_display_name
    FROM rooms r
    JOIN users u ON u.id = r.host_user_id
    WHERE r.id = ?
    LIMIT 1
    `,
    [roomId],
  );
  const r = rows[0];
  if (!r) return null;

  const [players] = await pool.query(
    `
    SELECT
      rp.room_id, rp.user_id, rp.slot_index, rp.region_code, rp.team_id, rp.is_ready, rp.joined_at,
      u.username, u.display_name, u.avatar_url, u.system_role
    FROM room_players rp
    JOIN users u ON u.id = rp.user_id
    WHERE rp.room_id = ?
    ORDER BY rp.slot_index ASC, rp.joined_at ASC
    `,
    [roomId],
  );

  return {
    id: r.id,
    code: r.code,
    name: r.name,
    hostUserId: r.host_user_id,
    hostUsername: r.host_username,
    hostDisplayName: r.host_display_name,
    isPrivate: Boolean(r.is_private),
    maxPlayers: Number(r.max_players),
    playerCount: players.length,
    status: r.status,
    players: players.map((p) => ({
      userId: p.user_id,
      username: p.username,
      displayName: p.display_name,
      avatarUrl: p.avatar_url || null,
      systemRole: p.system_role,
      slotIndex: Number(p.slot_index),
      regionCode: p.region_code,
      teamId: p.team_id || 'FFA',
      isReady: Boolean(p.is_ready),
      joinedAt: p.joined_at,
    })),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function getRoomRawById(roomId) {
  const [rows] = await pool.query('SELECT * FROM rooms WHERE id = ? LIMIT 1', [roomId]);
  return rows[0] || null;
}

export async function pickNextSlot(roomId, maxPlayers = 6) {
  const [rows] = await pool.query(
    'SELECT slot_index, region_code FROM room_players WHERE room_id = ? ORDER BY slot_index ASC',
    [roomId],
  );
  const usedSlots = new Set(rows.map((r) => Number(r.slot_index)));
  const usedRegions = new Set(rows.map((r) => r.region_code).filter(Boolean));
  let slotIndex = 0;
  while (usedSlots.has(slotIndex) && slotIndex < maxPlayers) slotIndex += 1;
  const regionCode = DEFAULT_REGIONS.find((code) => !usedRegions.has(code)) || DEFAULT_REGIONS[slotIndex % DEFAULT_REGIONS.length];
  return { slotIndex, regionCode };
}

export async function broadcastRooms(io) {
  if (!io) return;
  const rooms = await listOpenRooms();
  io.emit('rooms:updated', { rooms });
}

export async function broadcastRoom(io, roomId) {
  if (!io) return;
  const room = await getRoomById(roomId);
  if (room) {
    io.to(`room:${roomId}`).emit('room:updated', { room });
  } else {
    io.to(`room:${roomId}`).emit('room:closed', { roomId });
  }
}
