import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import pool from '../config/db.js';
import { invalidateAuthUserCache, requireAdmin, requireAuth } from '../middleware/auth.middleware.js';
import {
  GAME_MODE_CATALOG,
  ensureSystemConfigLoaded,
  updateSystemConfig,
} from '../services/systemConfig.service.js';
import { broadcastRoom, broadcastRooms, listOpenRooms } from '../services/room.service.js';
import { getGlobalChatLeaderboardEntries, postSystemWorldAnnouncement } from '../services/worldChat.service.js';
import { invalidateLeaderboardCache } from './rank.routes.js';
import { GENERAL_HERO_BY_ID, GENERAL_HERO_ROSTER } from '../../../src/data/generalsRoster.data.js';
import { RANK_TIERS, getRankTier } from '../../../src/data/rank.data.js';

const router = Router();

router.use(requireAuth, requireAdmin);

function countConnectedUsers(io) {
  if (!io?.sockets?.adapter?.rooms) return 0;
  let online = 0;
  for (const [roomName, sockets] of io.sockets.adapter.rooms.entries()) {
    if (roomName.startsWith('user:') && sockets && sockets.size > 0) online += 1;
  }
  return online;
}

function isUserSocketOnline(io, userId) {
  const room = io?.sockets?.adapter?.rooms?.get(`user:${userId}`);
  return Boolean(room && room.size > 0);
}

async function isDisplayNameTakenByAnother(displayName, excludeUserId) {
  const norm = String(displayName || '').trim().toLowerCase();
  if (!norm) return false;
  if (getGlobalChatLeaderboardEntries().some((ai) => String(ai.display_name || '').trim().toLowerCase() === norm)) {
    return true;
  }
  const [rows] = await pool.query(
    'SELECT id FROM users WHERE LOWER(TRIM(display_name)) = ? AND id <> ? AND is_active = 1 LIMIT 1',
    [norm, excludeUserId],
  );
  return rows.length > 0;
}

// GET /api/admin/overview — Tổng quan máy chủ theo thời gian thực
router.get('/overview', async (req, res) => {
  try {
    const io = req.app.get('io');
    const [
      [[userStats]],
      [[matchStats]],
      [[roomStats]],
      [[worldStats]],
      [[fallenStats]],
      [seasonRows],
      config,
    ] = await Promise.all([
      pool.query(
        `SELECT
          COUNT(*) AS total_users,
          COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS active_users,
          COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS banned_users,
          COALESCE(SUM(CASE WHEN system_role = 'ADMIN' THEN 1 ELSE 0 END), 0) AS admin_users,
          COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(NOW(3), INTERVAL 24 HOUR) THEN 1 ELSE 0 END), 0) AS new_24h
         FROM users
         WHERE is_bot = 0`,
      ),
      pool.query(
        `SELECT
          COUNT(*) AS total_matches,
          COALESCE(SUM(CASE WHEN played_at >= DATE_SUB(NOW(3), INTERVAL 24 HOUR) THEN 1 ELSE 0 END), 0) AS matches_24h
         FROM match_history m
         JOIN users u ON u.id = m.user_id
         WHERE u.is_bot = 0`,
      ),
      pool.query(
        `SELECT
          COUNT(*) AS open_rooms,
          COALESCE(SUM(CASE WHEN status = 'PLAYING' THEN 1 ELSE 0 END), 0) AS playing_rooms
         FROM rooms
         WHERE status IN ('WAITING', 'PLAYING')`,
      ),
      pool.query(
        `SELECT COUNT(*) AS active_worlds FROM season_worlds WHERE status IN ('OPEN', 'PLAYING')`,
      ).catch(() => [[{ active_worlds: 0 }]]),
      pool.query(
        `SELECT COUNT(*) AS fallen_heroes FROM player_heroes WHERE is_fallen = 1`,
      ).catch(() => [[{ fallen_heroes: 0 }]]),
      pool.query('SELECT season_number, state_json FROM season_states WHERE id = 1 LIMIT 1'),
      ensureSystemConfigLoaded(),
    ]);

    let seasonInfo = { seasonNumber: 1, name: 'Mùa 1', status: 'ACTIVE' };
    if (seasonRows?.[0]?.state_json) {
      try {
        const parsed = JSON.parse(seasonRows[0].state_json);
        seasonInfo = {
          seasonNumber: Number(parsed.seasonNumber || seasonRows[0].season_number || 1),
          name: parsed.name || `Mùa ${parsed.seasonNumber || 1}`,
          status: parsed.status || 'ACTIVE',
          totalBattles: Number(parsed.totalBattles || 0),
          unifiedBy: parsed.unifiedBy || null,
        };
      } catch { /* ignore */ }
    }

    return res.json({
      stats: {
        totalUsers: Number(userStats?.total_users || 0),
        activeUsers: Number(userStats?.active_users || 0),
        bannedUsers: Number(userStats?.banned_users || 0),
        adminUsers: Number(userStats?.admin_users || 0),
        newUsers24h: Number(userStats?.new_24h || 0),
        onlineNow: countConnectedUsers(io),
        totalMatches: Number(matchStats?.total_matches || 0),
        matches24h: Number(matchStats?.matches_24h || 0),
        openRooms: Number(roomStats?.open_rooms || 0),
        playingRooms: Number(roomStats?.playing_rooms || 0),
        activeWorlds: Number(worldStats?.active_worlds || 0),
        fallenHeroes: Number(fallenStats?.fallen_heroes || 0),
      },
      season: seasonInfo,
      config,
      modeCatalog: GAME_MODE_CATALOG,
      heroesCatalog: GENERAL_HERO_ROSTER.map((h) => ({
        id: h.id,
        name: h.name,
        rarity: h.rarity,
        archetype: h.archetype,
        portrait: h.portrait,
      })),
      rankTiers: RANK_TIERS.map((t) => ({ code: t.code, index: t.index, icon: t.icon, color: t.color })),
    });
  } catch (err) {
    console.error('[ADMIN OVERVIEW]', err);
    return res.status(500).json({ message: 'Không thể tải bảng tổng quan quản trị.' });
  }
});

// GET /api/admin/config & PATCH /api/admin/config — Bật/tắt chế độ chơi, bảo trì & thông báo toàn server
router.get('/config', async (_req, res) => {
  try {
    const config = await ensureSystemConfigLoaded();
    return res.json({ config, modeCatalog: GAME_MODE_CATALOG });
  } catch (err) {
    console.error('[ADMIN CONFIG GET]', err);
    return res.status(500).json({ message: 'Không thể tải cấu hình hệ thống.' });
  }
});

router.patch('/config', async (req, res) => {
  try {
    const updated = await updateSystemConfig(req.body || {}, req.user.id);
    const io = req.app.get('io');
    if (io) io.emit('system:config:updated', updated);
    return res.json({
      config: updated,
      modeCatalog: GAME_MODE_CATALOG,
      message: 'Đã lưu & đồng bộ cấu hình hệ thống tới toàn bộ người chơi!',
    });
  } catch (err) {
    console.error('[ADMIN CONFIG PATCH]', err);
    return res.status(500).json({ message: 'Không thể cập nhật cấu hình hệ thống.' });
  }
});

// GET /api/admin/users — Danh sách toàn bộ tài khoản người chơi thật kèm tìm kiếm & phân trang
router.get('/users', async (req, res) => {
  try {
    const io = req.app.get('io');
    const q = String(req.query.q || '').trim();
    const role = String(req.query.role || 'ALL').toUpperCase();
    const status = String(req.query.status || 'ALL').toUpperCase();
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const pageSize = Math.max(5, Math.min(50, Math.floor(Number(req.query.pageSize) || 20)));
    const offset = (page - 1) * pageSize;

    const where = ['u.is_bot = 0'];
    const params = [];

    if (q) {
      const like = `%${q}%`;
      where.push('(u.username LIKE ? OR u.display_name LIKE ? OR u.email LIKE ? OR u.id = ?)');
      params.push(like, like, like, q);
    }
    if (['ADMIN', 'KING', 'PLAYER'].includes(role)) {
      where.push('u.system_role = ?');
      params.push(role);
    }
    if (status === 'ACTIVE') {
      where.push('u.is_active = 1');
    } else if (status === 'BANNED') {
      where.push('u.is_active = 0');
    }

    const whereSql = where.join(' AND ');
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM users u WHERE ${whereSql}`, params);
    const total = Number(countRow?.total || 0);

    const [rows] = await pool.query(
      `SELECT
        u.id, u.username, u.display_name, u.email, u.avatar_url, u.system_role, u.is_active,
        u.is_online, u.last_login_at, u.created_at,
        COALESCE(r.rank_tier, 'SAT') AS rank_tier,
        COALESCE(r.rank_stars, 0) AS rank_stars,
        COALESCE(r.rank_points, 0) AS rank_points,
        COALESCE(pc.gold, 0) AS gold,
        pc.cleared_stages,
        COALESCE(w.tickets, 0) AS tickets,
        COALESCE(w.universal_shards, 0) AS universal_shards,
        COALESCE(w.forge_stones, 0) AS forge_stones,
        COALESCE(w.revive_elixirs, 0) AS revive_elixirs,
        (SELECT COUNT(*) FROM player_heroes ph WHERE ph.user_id = u.id) AS owned_hero_count,
        (SELECT COUNT(*) FROM player_heroes ph WHERE ph.user_id = u.id AND ph.is_fallen = 1) AS fallen_hero_count,
        (SELECT COUNT(*) FROM match_history mh WHERE mh.user_id = u.id) AS total_matches
      FROM users u
      LEFT JOIN user_ranks r ON r.user_id = u.id
      LEFT JOIN player_campaign pc ON pc.user_id = u.id
      LEFT JOIN player_hero_wallet w ON w.user_id = u.id
      WHERE ${whereSql}
      ORDER BY u.system_role = 'ADMIN' DESC, u.created_at DESC
      LIMIT ? OFFSET ?`,
      [...params, pageSize, offset],
    );

    const users = rows.map((row) => {
      const tier = getRankTier(row.rank_tier || 'SAT');
      let clearedCount = 0;
      if (row.cleared_stages) {
        try {
          const arr = typeof row.cleared_stages === 'string' ? JSON.parse(row.cleared_stages) : row.cleared_stages;
          if (Array.isArray(arr)) clearedCount = arr.length;
        } catch { /* ignore */ }
      }
      return {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        email: row.email || null,
        avatarUrl: row.avatar_url || null,
        systemRole: row.system_role,
        isActive: Boolean(row.is_active),
        isOnline: isUserSocketOnline(io, row.id) || Boolean(row.is_online),
        lastLoginAt: row.last_login_at,
        createdAt: row.created_at,
        rankTier: tier.code,
        rankIcon: tier.icon,
        rankColor: tier.color,
        rankStars: Number(row.rank_stars || 0),
        rankPoints: Number(row.rank_points || 0),
        gold: Number(row.gold || 0),
        clearedStagesCount: clearedCount,
        tickets: Number(row.tickets || 0),
        universalShards: Number(row.universal_shards || 0),
        forgeStones: Number(row.forge_stones || 0),
        reviveElixirs: Number(row.revive_elixirs || 0),
        ownedHeroCount: Number(row.owned_hero_count || 0),
        fallenHeroCount: Number(row.fallen_hero_count || 0),
        totalMatches: Number(row.total_matches || 0),
      };
    });

    return res.json({ users, total, page, pageSize });
  } catch (err) {
    console.error('[ADMIN USERS LIST]', err);
    return res.status(500).json({ message: 'Không thể tải danh sách tài khoản.' });
  }
});

// POST /api/admin/users — Chỉ ADMIN mới có quyền tạo tài khoản ADMIN / KING / PLAYER mới
router.post('/users', async (req, res) => {
  try {
    const rawUsername = String(req.body?.username || '').trim().toLowerCase();
    const rawDisplayName = String(req.body?.displayName || '').trim();
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const requestedRole = String(req.body?.systemRole || 'ADMIN').toUpperCase();
    const systemRole = ['ADMIN', 'KING', 'PLAYER'].includes(requestedRole) ? requestedRole : 'PLAYER';

    if (!/^[a-z0-9_.-]{3,32}$/.test(rawUsername)) {
      return res.status(400).json({
        message: 'Tên đăng nhập phải từ 3–32 ký tự (chữ thường, số, _, ., -).',
      });
    }
    if (password.length < 6 || password.length > 100) {
      return res.status(400).json({ message: 'Mật khẩu phải từ 6–100 ký tự.' });
    }
    const displayName = (rawDisplayName || rawUsername).slice(0, 80);
    const email = rawEmail || null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Địa chỉ email không hợp lệ.' });
    }

    const [dupUser] = await pool.query(
      email
        ? 'SELECT id, username, email FROM users WHERE username = ? OR email = ? LIMIT 1'
        : 'SELECT id, username, email FROM users WHERE username = ? LIMIT 1',
      email ? [rawUsername, email] : [rawUsername],
    );
    if (dupUser.length) {
      const isUser = dupUser[0].username === rawUsername;
      return res.status(409).json({
        message: isUser ? 'Tên đăng nhập này đã tồn tại.' : 'Email này đã được sử dụng.',
      });
    }
    if (await isDisplayNameTakenByAnother(displayName, '__new__')) {
      return res.status(409).json({ message: 'Tên hiển thị này đã có Thái Thú khác sử dụng.' });
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO users (id, username, email, display_name, password_hash, system_role, is_active, is_bot)
       VALUES (?, ?, ?, ?, ?, ?, 1, 0)`,
      [id, rawUsername, email, displayName, passwordHash, systemRole],
    );
    await pool.query(
      `INSERT IGNORE INTO user_ranks (user_id, rank_tier, rank_tier_index, rank_stars, rank_points, peak_rank)
       VALUES (?, 'SAT', 0, 0, 0, 'SAT')`,
      [id],
    );
    invalidateLeaderboardCache();

    return res.status(201).json({
      ok: true,
      user: { id, username: rawUsername, displayName, email, systemRole },
      message: `Đã tạo tài khoản ${systemRole} @${rawUsername} thành công!`,
    });
  } catch (err) {
    console.error('[ADMIN CREATE USER]', err);
    return res.status(500).json({ message: 'Không thể tạo tài khoản mới.' });
  }
});

// PATCH /api/admin/users/:userId — Khóa/mở tài khoản, phân quyền, đổi tên, xóa avatar
router.patch('/users/:userId', async (req, res) => {
  try {
    const targetId = String(req.params.userId || '').trim();
    const [foundRows] = await pool.query(
      'SELECT id, username, display_name, system_role, is_active, is_bot FROM users WHERE id = ? LIMIT 1',
      [targetId],
    );
    const target = foundRows[0];
    if (!target || target.is_bot) {
      return res.status(404).json({ message: 'Không tìm thấy tài khoản người chơi này.' });
    }

    const body = req.body || {};
    const updates = [];
    const params = [];

    if (typeof body.isActive === 'boolean') {
      if (!body.isActive && target.id === req.user.id) {
        return res.status(400).json({ message: 'Không thể tự khóa tài khoản Quản Trị Viên của chính mình.' });
      }
      updates.push('is_active = ?');
      params.push(body.isActive ? 1 : 0);
    }

    if (body.systemRole !== undefined) {
      const nextRole = String(body.systemRole).toUpperCase();
      if (!['PLAYER', 'KING', 'ADMIN'].includes(nextRole)) {
        return res.status(400).json({ message: 'Quyền hệ thống không hợp lệ.' });
      }
      if (target.system_role === 'ADMIN' && nextRole !== 'ADMIN') {
        const [[admCount]] = await pool.query(
          "SELECT COUNT(*) AS total FROM users WHERE system_role = 'ADMIN' AND is_active = 1 AND is_bot = 0",
        );
        if (Number(admCount?.total || 0) <= 1) {
          return res.status(400).json({ message: 'Hệ thống phải còn ít nhất 1 tài khoản ADMIN đang hoạt động.' });
        }
      }
      updates.push('system_role = ?');
      params.push(nextRole);
    }

    if (body.displayName !== undefined) {
      const cleanName = String(body.displayName || '').trim().slice(0, 80);
      if (!cleanName) return res.status(400).json({ message: 'Tên hiển thị không được để trống.' });
      if (await isDisplayNameTakenByAnother(cleanName, target.id)) {
        return res.status(409).json({ message: 'Tên hiển thị này đã có Thái Thú khác sử dụng.' });
      }
      updates.push('display_name = ?');
      params.push(cleanName);
    }

    if (body.clearAvatar === true) {
      updates.push('avatar_url = NULL');
    }

    if (!updates.length) {
      return res.status(400).json({ message: 'Không có thay đổi nào để cập nhật.' });
    }

    await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, [...params, target.id]);
    invalidateAuthUserCache(target.id);
    invalidateLeaderboardCache();

    // Nếu vừa khóa tài khoản -> ngắt kết nối Socket ngay lập tức!
    const io = req.app.get('io');
    if (io && body.isActive === false) {
      io.to(`user:${target.id}`).emit('auth:kicked', { message: 'Tài khoản của bạn đã bị tạm khóa bởi Quản Trị Viên.' });
      io.in(`user:${target.id}`).disconnectSockets(true);
    }

    return res.json({ ok: true, message: `Đã cập nhật tài khoản @${target.username}.` });
  } catch (err) {
    console.error('[ADMIN USER PATCH]', err);
    return res.status(500).json({ message: 'Không thể cập nhật tài khoản.' });
  }
});

// POST /api/admin/users/:userId/grant — Cấp/điều chỉnh tài nguyên, hồi sinh tướng, tặng tướng cho người chơi
router.post('/users/:userId/grant', async (req, res) => {
  try {
    const targetId = String(req.params.userId || '').trim();
    const [foundRows] = await pool.query('SELECT id, username, is_bot FROM users WHERE id = ? LIMIT 1', [targetId]);
    const target = foundRows[0];
    if (!target || target.is_bot) {
      return res.status(404).json({ message: 'Không tìm thấy tài khoản người chơi.' });
    }

    const body = req.body || {};
    const clampDelta = (v, maxAbs = 1000000) => {
      const n = Math.trunc(Number(v) || 0);
      return Math.max(-maxAbs, Math.min(maxAbs, n));
    };

    const goldDelta = clampDelta(body.goldDelta, 5000000);
    const ticketsDelta = clampDelta(body.ticketsDelta, 5000);
    const shardsDelta = clampDelta(body.universalShardsDelta, 50000);
    const stonesDelta = clampDelta(body.forgeStonesDelta, 50000);
    const elixirsDelta = clampDelta(body.reviveElixirsDelta, 500);
    const reviveAll = Boolean(body.reviveAllFallenHeroes);
    const unlockHeroId = body.unlockHeroId ? String(body.unlockHeroId).trim() : '';

    const actions = [];

    if (goldDelta !== 0) {
      await pool.query(
        `INSERT IGNORE INTO player_campaign (user_id, gold, unlocked_chapters, cleared_stages, stage_stars, troop_upgrades)
         VALUES (?, 0, 1, '[]', '{}', '{"attack":1,"defense":1,"regen":1}')`,
        [targetId],
      );
      await pool.query(
        'UPDATE player_campaign SET gold = GREATEST(0, CAST(gold AS SIGNED) + ?) WHERE user_id = ?',
        [goldDelta, targetId],
      );
      actions.push(`${goldDelta > 0 ? '+' : ''}${goldDelta.toLocaleString('vi-VN')} vàng`);
    }

    if (ticketsDelta !== 0 || shardsDelta !== 0 || stonesDelta !== 0 || elixirsDelta !== 0) {
      await pool.query(
        `INSERT IGNORE INTO player_hero_wallet (user_id, tickets, universal_shards, forge_stones, revive_elixirs, pity_ur, pity_ssr, total_pulls)
         VALUES (?, 5, 0, 20, 2, 0, 0, 0)`,
        [targetId],
      );
      await pool.query(
        `UPDATE player_hero_wallet
         SET tickets = GREATEST(0, CAST(tickets AS SIGNED) + ?),
             universal_shards = GREATEST(0, CAST(universal_shards AS SIGNED) + ?),
             forge_stones = GREATEST(0, CAST(forge_stones AS SIGNED) + ?),
             revive_elixirs = GREATEST(0, CAST(revive_elixirs AS SIGNED) + ?)
         WHERE user_id = ?`,
        [ticketsDelta, shardsDelta, stonesDelta, elixirsDelta, targetId],
      );
      if (ticketsDelta) actions.push(`${ticketsDelta > 0 ? '+' : ''}${ticketsDelta} Lệnh Chiêu Mộ`);
      if (shardsDelta) actions.push(`${shardsDelta > 0 ? '+' : ''}${shardsDelta} Mảnh Vạn Năng`);
      if (stonesDelta) actions.push(`${stonesDelta > 0 ? '+' : ''}${stonesDelta} Đá Rèn`);
      if (elixirsDelta) actions.push(`${elixirsDelta > 0 ? '+' : ''}${elixirsDelta} Hoàn Hồn Đan`);
    }

    if (reviveAll) {
      const [revRes] = await pool.query(
        'UPDATE player_heroes SET is_fallen = 0, fallen_at = NULL, fallen_reason = NULL WHERE user_id = ? AND is_fallen = 1',
        [targetId],
      );
      actions.push(`Hồi sinh ${revRes.affectedRows || 0} tướng tử trận`);
    }

    if (unlockHeroId) {
      const hero = GENERAL_HERO_BY_ID[unlockHeroId];
      if (!hero) return res.status(400).json({ message: 'Mã võ tướng không hợp lệ.' });
      await pool.query(
        `INSERT INTO player_heroes (user_id, hero_id, stars, shards, weapon_lv, armor_lv, relic_lv, is_fallen)
         VALUES (?, ?, 1, 0, 1, 1, 1, 0)
         ON DUPLICATE KEY UPDATE shards = shards + 20, is_fallen = 0, fallen_at = NULL`,
        [targetId, hero.id],
      );
      actions.push(`Tặng tướng ${hero.name} (${hero.rarity})`);
    }

    if (!actions.length) {
      return res.status(400).json({ message: 'Hãy nhập ít nhất 1 mục tài nguyên hoặc hành động cần cấp.' });
    }

    return res.json({
      ok: true,
      message: `Đã cập nhật cho @${target.username}: ${actions.join(' · ')}.`,
    });
  } catch (err) {
    console.error('[ADMIN USER GRANT]', err);
    return res.status(500).json({ message: 'Không thể cấp tài nguyên lúc này.' });
  }
});

// PATCH /api/admin/users/:userId/rank — Chỉnh / Đặt lại bậc Rank của người chơi
router.patch('/users/:userId/rank', async (req, res) => {
  try {
    const targetId = String(req.params.userId || '').trim();
    const [foundRows] = await pool.query('SELECT id, username, is_bot FROM users WHERE id = ? LIMIT 1', [targetId]);
    const target = foundRows[0];
    if (!target || target.is_bot) {
      return res.status(404).json({ message: 'Không tìm thấy tài khoản người chơi.' });
    }

    const body = req.body || {};
    const tier = body.reset ? getRankTier('SAT') : getRankTier(body.rankTier || 'SAT');
    const stars = body.reset ? 0 : Math.max(0, Math.min(5, Math.floor(Number(body.rankStars) || 0)));
    const points = body.reset ? 0 : Math.max(0, Math.min(999, Math.floor(Number(body.rankPoints) || 0)));

    await pool.query(
      `INSERT INTO user_ranks (user_id, rank_tier, rank_tier_index, rank_stars, rank_points, peak_rank)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         rank_tier = VALUES(rank_tier),
         rank_tier_index = VALUES(rank_tier_index),
         rank_stars = VALUES(rank_stars),
         rank_points = VALUES(rank_points),
         peak_rank = CASE WHEN ? = 1 THEN VALUES(peak_rank) ELSE peak_rank END`,
      [targetId, tier.code, tier.index, stars, points, tier.code, body.reset ? 1 : 0],
    );

    invalidateLeaderboardCache();
    return res.json({
      ok: true,
      message: body.reset
        ? `Đã đặt lại Rank của @${target.username} về Sắt 0★.`
        : `Đã chỉnh Rank @${target.username} thành ${tier.icon} ${tier.code} (${stars}★ · ${points}đ).`,
    });
  } catch (err) {
    console.error('[ADMIN USER RANK]', err);
    return res.status(500).json({ message: 'Không thể cập nhật Rank người chơi.' });
  }
});

// DELETE /api/admin/users/:userId — Xóa tài khoản test/rác (chặn xóa chính mình hoặc ADMIN khác)
router.delete('/users/:userId', async (req, res) => {
  try {
    const targetId = String(req.params.userId || '').trim();
    const [foundRows] = await pool.query('SELECT id, username, system_role, is_bot FROM users WHERE id = ? LIMIT 1', [targetId]);
    const target = foundRows[0];
    if (!target || target.is_bot) {
      return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    }
    if (target.id === req.user.id || target.system_role === 'ADMIN') {
      return res.status(400).json({ message: 'Không thể xóa tài khoản ADMIN. Hãy hạ quyền trước nếu cần.' });
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`user:${target.id}`).emit('auth:kicked', { message: 'Tài khoản đã bị xóa bởi Quản Trị Viên.' });
      io.in(`user:${target.id}`).disconnectSockets(true);
    }

    await pool.query('DELETE FROM users WHERE id = ?', [target.id]);
    invalidateAuthUserCache(target.id);
    invalidateLeaderboardCache();

    return res.json({ ok: true, message: `Đã xóa vĩnh viễn tài khoản @${target.username}.` });
  } catch (err) {
    console.error('[ADMIN USER DELETE]', err);
    return res.status(500).json({ message: 'Không thể xóa tài khoản lúc này.' });
  }
});

// GET /api/admin/rooms & DELETE /api/admin/rooms/:roomId — Quản lý phòng đấu đang mở
router.get('/rooms', async (_req, res) => {
  try {
    const rooms = await listOpenRooms();
    return res.json({ rooms });
  } catch (err) {
    console.error('[ADMIN ROOMS LIST]', err);
    return res.status(500).json({ message: 'Không thể tải danh sách phòng đấu.' });
  }
});

router.delete('/rooms/:roomId', async (req, res) => {
  try {
    const roomId = String(req.params.roomId || '').trim();
    const io = req.app.get('io');
    const [delRes] = await pool.query('DELETE FROM rooms WHERE id = ?', [roomId]);
    if (!delRes?.affectedRows) {
      return res.status(404).json({ message: 'Không tìm thấy phòng đấu này.' });
    }
    if (io) {
      await broadcastRoom(io, roomId);
      await broadcastRooms(io);
    }
    return res.json({ ok: true, message: 'Đã giải tán phòng đấu.' });
  } catch (err) {
    console.error('[ADMIN ROOM DELETE]', err);
    return res.status(500).json({ message: 'Không thể giải tán phòng đấu.' });
  }
});

// POST /api/admin/broadcast — Gửi thông báo hệ thống chính thức vào Chat Thế Giới
router.post('/broadcast', async (req, res) => {
  try {
    const text = String(req.body?.text || '').trim();
    const out = postSystemWorldAnnouncement(text, req.user.displayName || 'Quản Trị Hệ Thống');
    if (!out.ok) return res.status(400).json({ message: out.error });
    return res.json({ ok: true, message: 'Đã phát thông báo tới Kênh Chat Thế Giới.' });
  } catch (err) {
    console.error('[ADMIN BROADCAST]', err);
    return res.status(500).json({ message: 'Không thể gửi thông báo.' });
  }
});

// POST /api/admin/cache/refresh — Làm mới cache BXH ngay lập tức
router.post('/cache/refresh', (_req, res) => {
  invalidateLeaderboardCache();
  return res.json({ ok: true, message: 'Đã làm mới cache Bảng Xếp Hạng.' });
});

export default router;
