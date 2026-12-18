import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { getRankTier } from '../../../src/data/rank.data.js';

const router = Router();

function isSocketOnline(io, userId) {
  if (!io || !userId) return false;
  const room = io.sockets?.adapter?.rooms?.get(`user:${userId}`);
  return Boolean(room && room.size > 0);
}

function formatPerson(row, io = null) {
  const tier = getRankTier(row.rank_tier || 'SAT');
  const id = row.user_id || row.id;
  const isBot = Boolean(row.is_bot);
  return {
    userId: id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url || null,
    isBot,
    isOnline: isBot ? true : (io ? isSocketOnline(io, id) : Boolean(row.is_online)),
    lastSeen: row.last_seen || null,
    rankTier: tier.code,
    rankName: tier.name,
    rankIcon: tier.icon,
    rankColor: tier.color,
    rankStars: Number(row.rank_stars || 0),
  };
}

// GET /api/friends — Danh sách bạn bè + lời mời đến/đi kèm trạng thái Online & Rank
router.get('/', requireAuth, async (req, res) => {
  try {
    const uid = req.user.id;
    const io = req.app.get('io');
    const [rows] = await pool.query(
      `SELECT
        f.id AS friendship_id, f.requester_id, f.addressee_id, f.status, f.created_at,
        u.id AS target_id, u.username, u.display_name, u.avatar_url, u.is_bot, u.is_online, u.last_seen,
        COALESCE(r.rank_tier, 'SAT') AS rank_tier, COALESCE(r.rank_stars, 0) AS rank_stars
      FROM friendships f
      JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
      LEFT JOIN user_ranks r ON r.user_id = u.id
      WHERE (f.requester_id = ? OR f.addressee_id = ?) AND f.status IN ('accepted', 'pending')
      ORDER BY u.is_online DESC, f.updated_at DESC`,
      [uid, uid, uid],
    );

    const friends = [];
    const incomingRequests = [];
    const outgoingRequests = [];

    for (const r of rows) {
      const item = {
        friendshipId: Number(r.friendship_id),
        status: r.status,
        createdAt: r.created_at,
        ...formatPerson({ ...r, user_id: r.target_id }, io),
      };
      if (r.status === 'accepted') friends.push(item);
      else if (r.addressee_id === uid) incomingRequests.push(item);
      else outgoingRequests.push(item);
    }

    return res.json({ friends, incomingRequests, outgoingRequests });
  } catch (err) {
    console.error('[FRIENDS LIST]', err);
    return res.status(500).json({ message: 'Không thể tải danh sách bạn bè.' });
  }
});

// GET /api/friends/search?q=... — Tìm kiếm người chơi thật & Bot theo tên/username
router.get('/search', requireAuth, async (req, res) => {
  try {
    const uid = req.user.id;
    const io = req.app.get('io');
    const q = String(req.query.q || '').trim().replace(/^@/, '');
    const limit = Math.max(5, Math.min(30, Math.floor(Number(req.query.limit) || 15)));

    const like = `%${q}%`;
    const [users] = await pool.query(
      q
        ? `SELECT u.id, u.username, u.display_name, u.avatar_url, u.is_bot, u.is_online, u.last_seen,
                  COALESCE(r.rank_tier, 'SAT') AS rank_tier, COALESCE(r.rank_stars, 0) AS rank_stars
           FROM users u
           LEFT JOIN user_ranks r ON r.user_id = u.id
           WHERE u.id <> ? AND u.is_active = 1
             AND (u.id = ? OR u.username LIKE ? OR u.display_name LIKE ?)
           ORDER BY u.is_online DESC, u.is_bot ASC, u.display_name ASC
           LIMIT ?`
        : `SELECT u.id, u.username, u.display_name, u.avatar_url, u.is_bot, u.is_online, u.last_seen,
                  COALESCE(r.rank_tier, 'SAT') AS rank_tier, COALESCE(r.rank_stars, 0) AS rank_stars
           FROM users u
           LEFT JOIN user_ranks r ON r.user_id = u.id
           WHERE u.id <> ? AND u.is_active = 1
           ORDER BY u.is_online DESC, r.rank_tier_index DESC
           LIMIT ?`,
      q ? [uid, q, like, like, limit] : [uid, limit],
    );

    if (!users.length) return res.json({ results: [] });

    const ids = users.map((u) => u.id);
    const ph = ids.map(() => '?').join(',');
    const [rels] = await pool.query(
      `SELECT id, requester_id, addressee_id, status FROM friendships
       WHERE (requester_id = ? AND addressee_id IN (${ph})) OR (addressee_id = ? AND requester_id IN (${ph}))`,
      [uid, ...ids, uid, ...ids],
    );

    const relByOther = new Map();
    for (const rel of rels) {
      const other = rel.requester_id === uid ? rel.addressee_id : rel.requester_id;
      const relation = rel.status === 'accepted'
        ? 'accepted'
        : rel.status === 'blocked'
          ? 'blocked'
          : (rel.requester_id === uid ? 'pending_out' : 'pending_in');
      relByOther.set(other, { friendshipId: Number(rel.id), relation });
    }

    return res.json({
      results: users.map((u) => {
        const rel = relByOther.get(u.id);
        return {
          ...formatPerson(u, io),
          friendshipId: rel?.friendshipId || null,
          relation: rel?.relation || 'none',
        };
      }),
    });
  } catch (err) {
    console.error('[FRIENDS SEARCH]', err);
    return res.status(500).json({ message: 'Không thể tìm kiếm người chơi.' });
  }
});

// POST /api/friends/request — Gửi lời mời kết bạn (nếu là Bot thì tự chấp nhận ngay!)
router.post('/request', requireAuth, async (req, res) => {
  try {
    const uid = req.user.id;
    const targetUserId = String(req.body?.targetUserId || req.body?.friendId || '').trim();
    if (!targetUserId || targetUserId === uid) {
      return res.status(400).json({ message: 'Người chơi mục tiêu không hợp lệ.' });
    }

    const [targets] = await pool.query(
      'SELECT id, username, display_name, is_bot, is_active FROM users WHERE id = ? LIMIT 1',
      [targetUserId],
    );
    const target = targets[0];
    if (!target || !target.is_active) {
      return res.status(404).json({ code: 'USER_NOT_FOUND', message: 'Không tìm thấy người chơi này.' });
    }

    const [existing] = await pool.query(
      `SELECT id, requester_id, addressee_id, status FROM friendships
       WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?) LIMIT 1`,
      [uid, targetUserId, targetUserId, uid],
    );

    const io = req.app.get('io');
    if (existing.length) {
      const rel = existing[0];
      if (rel.status === 'accepted') {
        return res.json({ ok: true, code: 'ALREADY_FRIENDS', status: 'accepted', friendshipId: Number(rel.id), message: 'Hai bạn đã là bạn bè.' });
      }
      if (rel.status === 'blocked') {
        return res.status(403).json({ code: 'USER_BLOCKED', message: 'Không thể gửi lời mời kết bạn tới người dùng này.' });
      }
      if (rel.requester_id === targetUserId) {
        // Đối phương đã gửi trước -> chấp nhận luôn!
        await pool.query("UPDATE friendships SET status = 'accepted' WHERE id = ?", [rel.id]);
        io?.to(`user:${targetUserId}`).emit('friend:updated', { type: 'accepted', fromUserId: uid });
        return res.json({ ok: true, status: 'accepted', friendshipId: Number(rel.id), autoAccepted: true });
      }
      return res.json({ ok: true, status: 'pending', friendshipId: Number(rel.id), message: 'Đã gửi lời mời kết bạn trước đó.' });
    }

    // Nếu đối tượng là Bot giả người thật -> tự động chấp nhận để người chơi mời vào phòng ngay
    const status = target.is_bot ? 'accepted' : 'pending';
    const [ins] = await pool.query(
      'INSERT INTO friendships (requester_id, addressee_id, status) VALUES (?, ?, ?)',
      [uid, targetUserId, status],
    );
    if (!target.is_bot) {
      io?.to(`user:${targetUserId}`).emit('friend:updated', { type: 'request', fromUserId: uid });
    }

    return res.status(201).json({
      ok: true,
      code: target.is_bot ? 'FRIEND_AUTO_ACCEPTED' : 'FRIEND_REQUEST_SENT',
      friendshipId: Number(ins.insertId),
      status,
      autoAccepted: Boolean(target.is_bot),
      message: target.is_bot
        ? `${target.display_name} đã chấp nhận lời mời kết bạn!`
        : `Đã gửi lời mời kết bạn tới ${target.display_name}.`,
    });
  } catch (err) {
    console.error('[FRIENDS REQUEST]', err);
    return res.status(500).json({ message: 'Không thể gửi lời mời kết bạn.' });
  }
});

// POST /api/friends/:friendshipId/respond — Chấp nhận / Từ chối / Chặn lời mời kết bạn
router.post('/:friendshipId/respond', requireAuth, async (req, res) => {
  try {
    const uid = req.user.id;
    const friendshipId = Math.floor(Number(req.params.friendshipId) || 0);
    const action = String(req.body?.action || '').toLowerCase();
    if (!['accept', 'reject', 'block'].includes(action)) {
      return res.status(400).json({ message: 'Hành động phải là accept, reject hoặc block.' });
    }

    const [rows] = await pool.query(
      'SELECT * FROM friendships WHERE id = ? AND addressee_id = ? LIMIT 1',
      [friendshipId, uid],
    );
    const rel = rows[0];
    if (!rel) return res.status(404).json({ code: 'FRIEND_REQUEST_NOT_FOUND', message: 'Không tìm thấy lời mời kết bạn.' });

    const io = req.app.get('io');
    if (action === 'reject') {
      await pool.query('DELETE FROM friendships WHERE id = ?', [friendshipId]);
      io?.to(`user:${rel.requester_id}`).emit('friend:updated', { type: 'rejected', fromUserId: uid });
      return res.json({ ok: true, status: 'rejected' });
    }

    const nextStatus = action === 'accept' ? 'accepted' : 'blocked';
    await pool.query('UPDATE friendships SET status = ? WHERE id = ?', [nextStatus, friendshipId]);
    io?.to(`user:${rel.requester_id}`).emit('friend:updated', { type: nextStatus, fromUserId: uid });
    return res.json({ ok: true, friendshipId, status: nextStatus });
  } catch (err) {
    console.error('[FRIENDS RESPOND]', err);
    return res.status(500).json({ message: 'Không thể xử lý lời mời kết bạn.' });
  }
});

// DELETE /api/friends/:friendUserId — Hủy kết bạn hoặc thu hồi lời mời
router.delete('/:friendUserId', requireAuth, async (req, res) => {
  try {
    const uid = req.user.id;
    const otherId = String(req.params.friendUserId || '').trim();
    if (!otherId) return res.status(400).json({ message: 'Thiếu ID người dùng.' });

    await pool.query(
      'DELETE FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)',
      [uid, otherId, otherId, uid],
    );
    req.app.get('io')?.to(`user:${otherId}`).emit('friend:updated', { type: 'removed', fromUserId: uid });
    return res.json({ ok: true });
  } catch (err) {
    console.error('[FRIENDS DELETE]', err);
    return res.status(500).json({ message: 'Không thể xóa kết bạn.' });
  }
});

export default router;
