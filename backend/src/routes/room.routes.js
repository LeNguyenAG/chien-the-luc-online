import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { checkModeAccess } from '../services/systemConfig.service.js';
import {
  broadcastRoom,
  broadcastRooms,
  getRoomById,
  getRoomRawById,
  listOpenRooms,
  pickNextSlot,
} from '../services/room.service.js';

const router = Router();
const SALT_ROUNDS = 10;

function generateRoomCode() {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

router.get('/', requireAuth, async (_req, res) => {
  try {
    const rooms = await listOpenRooms();
    return res.json({ rooms });
  } catch (err) {
    console.error('[ROOMS LIST]', err);
    return res.status(500).json({ message: 'Không thể tải danh sách phòng.' });
  }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const room = await getRoomById(req.params.id);
    if (!room) return res.status(404).json({ message: 'Không tìm thấy phòng.' });
    return res.json({ room });
  } catch (err) {
    console.error('[ROOMS GET]', err);
    return res.status(500).json({ message: 'Không thể tải thông tin phòng.' });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const access = checkModeAccess('ROOMS', req.user);
    if (!access.allowed) {
      return res.status(403).json({ code: access.code, message: access.message });
    }
    const name = String(req.body?.name || '').trim().slice(0, 120);
    const isPrivate = Boolean(req.body?.isPrivate);
    const password = String(req.body?.password || '');
    const maxPlayers = Math.min(6, Math.max(2, Number(req.body?.maxPlayers) || 6));

    if (name.length < 2) {
      return res.status(400).json({ message: 'Tên phòng phải có ít nhất 2 ký tự.' });
    }
    if (isPrivate && password.length < 3) {
      return res.status(400).json({ message: 'Mật khẩu phòng riêng tư phải từ 3 ký tự trở lên.' });
    }

    const id = crypto.randomUUID();
    const code = generateRoomCode();
    const passwordHash = isPrivate ? await bcrypt.hash(password, SALT_ROUNDS) : null;

    await pool.query(
      `INSERT INTO rooms (id, code, name, host_user_id, is_private, password_hash, max_players, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'WAITING')`,
      [id, code, name, req.user.id, isPrivate ? 1 : 0, passwordHash, maxPlayers],
    );

    await pool.query(
      `INSERT INTO room_players (room_id, user_id, slot_index, region_code, team_id, is_ready)
       VALUES (?, ?, 0, 'TU_LE', 'FFA', 1)`,
      [id, req.user.id],
    );

    const room = await getRoomById(id);
    const io = req.app.get('io');
    await broadcastRooms(io);

    return res.status(201).json({ room });
  } catch (err) {
    console.error('[ROOMS CREATE]', err);
    return res.status(500).json({ message: 'Không thể tạo phòng lúc này.' });
  }
});

router.post('/:id/join', requireAuth, async (req, res) => {
  try {
    const roomId = req.params.id;
    const raw = await getRoomRawById(roomId);
    if (!raw) return res.status(404).json({ message: 'Phòng không tồn tại hoặc đã bị giải tán.' });

    const [already] = await pool.query(
      'SELECT user_id FROM room_players WHERE room_id = ? AND user_id = ? LIMIT 1',
      [roomId, req.user.id],
    );
    if (already.length) {
      const room = await getRoomById(roomId);
      return res.json({ room });
    }

    if (String(raw.code || '').startsWith('RK')) {
      return res.status(403).json({ message: 'Phòng Đấu Rank chỉ ghép ngẫu nhiên qua hàng đợi, không thể tự tham gia bằng mã phòng.' });
    }
    if (raw.status !== 'WAITING') {
      return res.status(409).json({ message: 'Phòng này đã bắt đầu trận đấu hoặc đã kết thúc.' });
    }

    const [countRows] = await pool.query(
      'SELECT COUNT(*) AS total FROM room_players WHERE room_id = ?',
      [roomId],
    );
    if (Number(countRows[0]?.total || 0) >= Number(raw.max_players)) {
      return res.status(409).json({ message: 'Phòng đã đủ người chơi.' });
    }

    if (raw.is_private) {
      const password = String(req.body?.password || '');
      if (!password) {
        return res.status(401).json({ message: 'Phòng riêng tư yêu cầu nhập mật khẩu.' });
      }
      const ok = await bcrypt.compare(password, raw.password_hash || '');
      if (!ok) {
        return res.status(401).json({ message: 'Mật khẩu phòng không chính xác.' });
      }
    }

    const { slotIndex, regionCode } = await pickNextSlot(roomId, Number(raw.max_players));
    await pool.query(
      `INSERT INTO room_players (room_id, user_id, slot_index, region_code, team_id, is_ready)
       VALUES (?, ?, ?, ?, 'FFA', 0)`,
      [roomId, req.user.id, slotIndex, regionCode],
    );

    const room = await getRoomById(roomId);
    const io = req.app.get('io');
    await broadcastRoom(io, roomId);
    await broadcastRooms(io);

    return res.json({ room });
  } catch (err) {
    console.error('[ROOMS JOIN]', err);
    return res.status(500).json({ message: 'Không thể tham gia phòng lúc này.' });
  }
});

router.post('/:id/leave', requireAuth, async (req, res) => {
  try {
    const roomId = req.params.id;
    const raw = await getRoomRawById(roomId);
    if (!raw) return res.json({ ok: true, closed: true });

    await pool.query('DELETE FROM room_players WHERE room_id = ? AND user_id = ?', [roomId, req.user.id]);

    const [remaining] = await pool.query(
      'SELECT user_id FROM room_players WHERE room_id = ? ORDER BY slot_index ASC, joined_at ASC',
      [roomId],
    );

    let closed = false;
    if (!remaining.length) {
      await pool.query('DELETE FROM rooms WHERE id = ?', [roomId]);
      closed = true;
    } else if (raw.host_user_id === req.user.id) {
      const nextHostId = remaining[0].user_id;
      await pool.query('UPDATE rooms SET host_user_id = ? WHERE id = ?', [nextHostId, roomId]);
      await pool.query('UPDATE room_players SET is_ready = 1 WHERE room_id = ? AND user_id = ?', [roomId, nextHostId]);
    }

    const io = req.app.get('io');
    await broadcastRoom(io, roomId);
    await broadcastRooms(io);

    return res.json({ ok: true, closed });
  } catch (err) {
    console.error('[ROOMS LEAVE]', err);
    return res.status(500).json({ message: 'Không thể rời phòng lúc này.' });
  }
});

router.patch('/:id/status', requireAuth, async (req, res) => {
  try {
    const roomId = req.params.id;
    const nextStatus = String(req.body?.status || '').toUpperCase();
    if (!['WAITING', 'PLAYING', 'FINISHED'].includes(nextStatus)) {
      return res.status(400).json({ message: 'Trạng thái phòng không hợp lệ.' });
    }
    const raw = await getRoomRawById(roomId);
    if (!raw) return res.status(404).json({ message: 'Không tìm thấy phòng.' });
    if (raw.host_user_id !== req.user.id && req.user.systemRole !== 'ADMIN') {
      return res.status(403).json({ message: 'Chỉ chủ phòng mới có thể đổi trạng thái phòng.' });
    }

    await pool.query('UPDATE rooms SET status = ? WHERE id = ?', [nextStatus, roomId]);
    const room = await getRoomById(roomId);
    const io = req.app.get('io');
    await broadcastRoom(io, roomId);
    await broadcastRooms(io);

    return res.json({ room });
  } catch (err) {
    console.error('[ROOMS STATUS]', err);
    return res.status(500).json({ message: 'Không thể cập nhật trạng thái phòng.' });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const roomId = req.params.id;
    const raw = await getRoomRawById(roomId);
    if (!raw) return res.status(404).json({ message: 'Không tìm thấy phòng.' });
    if (raw.host_user_id !== req.user.id && req.user.systemRole !== 'ADMIN') {
      return res.status(403).json({ message: 'Chỉ chủ phòng hoặc ADMIN mới có thể giải tán phòng.' });
    }

    await pool.query('DELETE FROM rooms WHERE id = ?', [roomId]);
    const io = req.app.get('io');
    await broadcastRoom(io, roomId);
    await broadcastRooms(io);

    return res.json({ ok: true });
  } catch (err) {
    console.error('[ROOMS DELETE]', err);
    return res.status(500).json({ message: 'Không thể giải tán phòng.' });
  }
});

export default router;
