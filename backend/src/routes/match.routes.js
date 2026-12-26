import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { getGradeMeta } from '../../../src/data/rank.data.js';
import {
  clearActiveMatchForUser,
  finalizeRankedMatch,
  getActiveMatchForUser,
  saveActiveMatchSnapshot,
} from '../services/matchmaking.service.js';

const router = Router();

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function serializeMatchRow(r) {
  const gradeMeta = getGradeMeta(r.performance_grade || 'B');
  const participants = parseJsonSafe(r.participants_json, []);
  const matchSummary = parseJsonSafe(r.match_summary_json, null);
  return {
    id: Number(r.id),
    userId: r.user_id,
    mode: r.mode,
    stageId: r.stage_id || null,
    result: r.result,
    durationSec: Number(r.duration_sec || 0),
    troopsKilled: Number(r.troops_killed || 0),
    siegeKilled: Number(r.siege_killed || 0),
    citiesCaptured: Number(r.cities_captured || 0),
    troopsLost: Number(r.troops_lost || 0),
    performanceGrade: r.performance_grade || 'B',
    performanceGradeTitle: gradeMeta.title,
    performanceGradeColor: gradeMeta.color,
    performanceScore: Number(r.performance_score || 0),
    teamSize: Number(r.team_size || 1),
    starsDelta: Number(r.stars_delta || 0),
    pointsDelta: Number(r.points_delta || 0),
    participants: Array.isArray(participants) ? participants : [],
    matchSummary,
    playedAt: r.played_at,
  };
}

// POST /api/matches — Lưu kết quả tổng kết gọn nhẹ của 1 trận đấu (dùng chung logic với Socket match:finish)
router.post('/', requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const result = body.result === 'win' ? 'win' : body.result === 'lose' ? 'lose' : body.result === 'draw' ? 'draw' : null;
    if (!result) {
      return res.status(400).json({ message: 'Kết quả trận đấu phải là "win", "lose" hoặc "draw".' });
    }

    const saved = await finalizeRankedMatch(req.user.id, { ...body, result });
    if (saved.duplicate) {
      const existingRows = saved.matchId
        ? (await pool.query('SELECT * FROM match_history WHERE id = ? AND user_id = ? LIMIT 1', [saved.matchId, req.user.id]))[0]
        : [];
      return res.status(200).json({
        duplicate: true,
        id: saved.matchId || null,
        match: existingRows[0] ? serializeMatchRow(existingRows[0]) : null,
      });
    }

    const [rows] = await pool.query(
      'SELECT * FROM match_history WHERE id = ? LIMIT 1',
      [saved.matchId],
    );

    return res.status(201).json({
      id: saved.matchId,
      match: serializeMatchRow(rows[0]),
      performance: saved.performance,
      rankUpdate: saved.rankUpdate,
    });
  } catch (err) {
    console.error('[MATCHES POST]', err);
    return res.status(500).json({ message: 'Không thể lưu kết quả trận đấu.' });
  }
});

// GET /api/matches/history — Lịch sử đấu phân trang (mặc định 20 trận gần nhất)
router.get('/history', requireAuth, async (req, res) => {
  try {
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const limit = Math.max(1, Math.min(50, Math.floor(Number(req.query.limit) || 20)));
    const offset = (page - 1) * limit;
    const modeFilter = req.query.mode === 'campaign' || req.query.mode === 'multiplayer'
      ? req.query.mode
      : null;

    const where = modeFilter ? 'user_id = ? AND mode = ?' : 'user_id = ?';
    const params = modeFilter ? [req.user.id, modeFilter] : [req.user.id];

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM match_history WHERE ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);

    const [rows] = await pool.query(
      `SELECT id, user_id, mode, stage_id, result, duration_sec, troops_killed, siege_killed, cities_captured, troops_lost,
              performance_grade, performance_score, team_size, stars_delta, points_delta,
              participants_json, match_summary_json, played_at
       FROM match_history
       WHERE ${where}
       ORDER BY played_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const items = rows.map(serializeMatchRow);
    return res.json({
      items,
      page,
      limit,
      total,
      hasMore: offset + items.length < total,
    });
  } catch (err) {
    console.error('[MATCHES HISTORY]', err);
    return res.status(500).json({ message: 'Không thể tải lịch sử đấu.' });
  }
});

// GET /api/matches/leaderboard — Tổng thành tích & kỷ lục cá nhân cao nhất
router.get('/leaderboard', requireAuth, async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(50, Math.floor(Number(req.query.limit) || 20)));
    const modeFilter = req.query.mode === 'campaign' || req.query.mode === 'multiplayer'
      ? req.query.mode
      : null;

    const whereClause = modeFilter
      ? 'WHERE u.is_active = 1 AND u.is_bot = 0 AND m.mode = ?'
      : 'WHERE u.is_active = 1 AND u.is_bot = 0';
    const params = modeFilter ? [modeFilter, limit] : [limit];

    const [rows] = await pool.query(
      `SELECT
        u.id AS user_id,
        u.username,
        u.display_name,
        COUNT(*) AS total_matches,
        SUM(CASE WHEN m.result = 'win' THEN 1 ELSE 0 END) AS total_wins,
        SUM(m.troops_killed) AS total_troops_killed,
        SUM(m.siege_killed) AS total_siege_killed,
        SUM(m.cities_captured) AS total_cities_captured,
        SUM(m.troops_lost) AS total_troops_lost,
        MAX(m.troops_killed) AS max_troops_killed,
        MAX(m.cities_captured) AS max_cities_captured,
        MAX(m.siege_killed) AS max_siege_killed
      FROM match_history m
      JOIN users u ON u.id = m.user_id
      ${whereClause}
      GROUP BY u.id, u.username, u.display_name
      ORDER BY total_wins DESC, total_troops_killed DESC
      LIMIT ?`,
      params,
    );

    const mapRow = (r) => {
      const totalMatches = Number(r.total_matches || 0);
      const totalWins = Number(r.total_wins || 0);
      return {
        userId: r.user_id,
        username: r.username,
        displayName: r.display_name,
        totalMatches,
        totalWins,
        winRate: totalMatches > 0 ? Math.round((totalWins / totalMatches) * 100) : 0,
        totalTroopsKilled: Number(r.total_troops_killed || 0),
        totalSiegeKilled: Number(r.total_siege_killed || 0),
        totalCitiesCaptured: Number(r.total_cities_captured || 0),
        totalTroopsLost: Number(r.total_troops_lost || 0),
        maxTroopsKilled: Number(r.max_troops_killed || 0),
        maxCitiesCaptured: Number(r.max_cities_captured || 0),
        maxSiegeKilled: Number(r.max_siege_killed || 0),
      };
    };

    const leaderboard = rows.map(mapRow);

    const myParams = modeFilter ? [req.user.id, modeFilter] : [req.user.id];
    const [myRows] = await pool.query(
      `SELECT
        u.id AS user_id,
        u.username,
        u.display_name,
        COUNT(*) AS total_matches,
        COALESCE(SUM(CASE WHEN m.result = 'win' THEN 1 ELSE 0 END), 0) AS total_wins,
        COALESCE(SUM(m.troops_killed), 0) AS total_troops_killed,
        COALESCE(SUM(m.siege_killed), 0) AS total_siege_killed,
        COALESCE(SUM(m.cities_captured), 0) AS total_cities_captured,
        COALESCE(SUM(m.troops_lost), 0) AS total_troops_lost,
        COALESCE(MAX(m.troops_killed), 0) AS max_troops_killed,
        COALESCE(MAX(m.cities_captured), 0) AS max_cities_captured,
        COALESCE(MAX(m.siege_killed), 0) AS max_siege_killed
      FROM match_history m
      JOIN users u ON u.id = m.user_id
      WHERE m.user_id = ? ${modeFilter ? 'AND m.mode = ?' : ''}
      GROUP BY u.id, u.username, u.display_name`,
      myParams,
    );

    const records = {
      topWins: [...leaderboard].sort((a, b) => b.totalWins - a.totalWins).slice(0, 10),
      topTroopsKilledInMatch: [...leaderboard].sort((a, b) => b.maxTroopsKilled - a.maxTroopsKilled).slice(0, 10),
      topCitiesCapturedInMatch: [...leaderboard].sort((a, b) => b.maxCitiesCaptured - a.maxCitiesCaptured).slice(0, 10),
      topSiegeKilledInMatch: [...leaderboard].sort((a, b) => b.maxSiegeKilled - a.maxSiegeKilled).slice(0, 10),
    };

    return res.json({
      leaderboard,
      records,
      mySummary: myRows[0] ? mapRow(myRows[0]) : null,
    });
  } catch (err) {
    console.error('[MATCHES LEADERBOARD]', err);
    return res.status(500).json({ message: 'Không thể tải bảng xếp hạng.' });
  }
});

// GET /api/matches/active — Kiểm tra người chơi có trận online/rank/PK chưa kết thúc không
router.get('/active', requireAuth, async (req, res) => {
  try {
    const active = await getActiveMatchForUser(req.user.id);
    return res.json({ active });
  } catch (err) {
    console.error('[MATCHES ACTIVE]', err);
    return res.status(500).json({ message: 'Không thể kiểm tra trận đấu đang diễn ra.' });
  }
});

// POST /api/matches/active/snapshot — Lưu snapshot gọn nhẹ lên RAM server (mỗi 10–15s)
router.post('/active/snapshot', requireAuth, async (req, res) => {
  try {
    const { matchId, roomId, snapshot, meta } = req.body || {};
    if (!snapshot || typeof snapshot !== 'object') {
      return res.status(400).json({ message: 'Thiếu dữ liệu snapshot.' });
    }
    const ok = saveActiveMatchSnapshot(req.user.id, { matchId, roomId, snapshot, meta });
    return res.json({ ok });
  } catch (err) {
    console.error('[MATCHES SNAPSHOT]', err);
    return res.status(500).json({ message: 'Không thể lưu snapshot trận đấu.' });
  }
});

// POST /api/matches/active/surrender — Đầu hàng trận đang dở từ ngoài sảnh (tính thua & lưu match_history)
router.post('/active/surrender', requireAuth, async (req, res) => {
  try {
    const active = await getActiveMatchForUser(req.user.id);
    if (!active) {
      clearActiveMatchForUser(req.user.id);
      return res.json({ ok: true, alreadyEnded: true });
    }
    const snap = active.snapshot || {};
    const mePart = (active.participants || []).find((p) => p.userId === req.user.id);
    const myFid = mePart?.factionId || 'F1';
    const mySnapF = (snap.factions || []).find((f) => f.id === myFid) || (snap.factions || [])[0] || {};
    const saved = await finalizeRankedMatch(req.user.id, {
      mode: 'multiplayer',
      isRanked: active.isRanked,
      roomId: active.roomId,
      matchKey: active.matchKey,
      result: 'lose',
      durationSec: Math.max(0, Math.floor(Number(snap.elapsed || active.elapsed || 0))),
      troopsKilled: Number(mySnapF.enemyTroopsDefeated || 0),
      siegeKilled: Number(mySnapF.siegeKilled || 0),
      citiesCaptured: Number(mySnapF.citiesCaptured || 0),
      troopsLost: Number(mySnapF.troopsLost || 0),
      foodSent: Number(mySnapF.foodSent || 0),
      teamSize: active.teamSize || 2,
      matchSummary: {
        outcome: 'SURRENDER',
        is_ranked: active.isRanked,
        room_name: active.title,
      },
    });
    return res.json({ ok: true, saved });
  } catch (err) {
    console.error('[MATCHES SURRENDER]', err);
    return res.status(500).json({ message: 'Không thể xử lý đầu hàng.' });
  }
});

// GET /api/matches/:matchId — Chi tiết đầy đủ của 1 trận đấu để xem lại
router.get('/:matchId', requireAuth, async (req, res) => {
  try {
    const matchId = Number(req.params.matchId);
    if (!Number.isInteger(matchId) || matchId <= 0) {
      return res.status(400).json({ message: 'Mã trận đấu không hợp lệ.' });
    }

    const [rows] = await pool.query(
      `SELECT id, user_id, mode, stage_id, result, duration_sec, troops_killed, siege_killed, cities_captured, troops_lost,
              performance_grade, performance_score, team_size, stars_delta, points_delta,
              participants_json, match_summary_json, played_at
       FROM match_history
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [matchId, req.user.id],
    );

    if (!rows.length) {
      return res.status(404).json({ message: 'Không tìm thấy trận đấu.' });
    }

    return res.json({ match: serializeMatchRow(rows[0]) });
  } catch (err) {
    console.error('[MATCHES DETAIL]', err);
    return res.status(500).json({ message: 'Không thể tải chi tiết trận đấu.' });
  }
});

export default router;
