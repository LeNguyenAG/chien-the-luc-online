import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import {
  POINTS_PER_BONUS_STAR,
  RANK_TIERS,
  STARS_PER_TIER,
  getGradeMeta,
  getRankTier,
} from '../../../src/data/rank.data.js';
import { getUserSeasonTrophies } from '../services/seasonWorld.service.js';
import { getGlobalChatLeaderboardEntries } from '../services/worldChat.service.js';

const router = Router();

const CURRENT_SEASON_META = Object.freeze({
  number: 1,
  name: 'Mùa 1 · Khởi Tranh',
});

const LEADERBOARD_CACHE_TTL_MS = 45000; // Cache 45s trong RAM -> giảm ~95% tải GROUP BY trên TiDB/MySQL
const LEADERBOARD_MAX_LIMIT = 80;
let leaderboardCache = null; // { expiresAt, topRank, topKills, fastestCapture, topStrategist }
let leaderboardInFlight = null; // Single-flight stampede guard: 100 request cùng lúc chỉ chạy 1 batch DB!

export function invalidateLeaderboardCache() {
  leaderboardCache = null;
}

async function loadLeaderboardSnapshot() {
  const now = Date.now();
  if (leaderboardCache && now < leaderboardCache.expiresAt) {
    return leaderboardCache;
  }
  if (leaderboardInFlight) {
    return leaderboardInFlight;
  }

  leaderboardInFlight = (async () => {
    const [topRankRows, topKillsRows, fastestRows, strategistRows] = await Promise.all([
      pool.query(
        `SELECT u.id AS user_id, u.username, u.display_name, u.avatar_url, u.is_bot, u.is_online, u.last_seen,
                r.rank_tier, r.rank_tier_index, r.rank_stars, r.rank_points, r.peak_rank
         FROM user_ranks r
         JOIN users u ON u.id = r.user_id
         WHERE u.is_active = 1 AND u.is_bot = 0
         ORDER BY r.rank_tier_index DESC, r.rank_stars DESC, r.rank_points DESC
         LIMIT ?`,
        [LEADERBOARD_MAX_LIMIT],
      ).then(([rows]) => rows),
      pool.query(
        `SELECT u.id AS user_id, u.username, u.display_name, u.avatar_url, u.is_bot, u.is_online,
                COALESCE(r.rank_tier, 'SAT') AS rank_tier,
                SUM(m.troops_killed) AS total_kills,
                MAX(m.troops_killed) AS max_kills_in_match,
                SUM(m.siege_killed) AS total_siege_killed,
                COUNT(*) AS total_matches
         FROM match_history m
         JOIN users u ON u.id = m.user_id
         LEFT JOIN user_ranks r ON r.user_id = u.id
         WHERE u.is_active = 1 AND u.is_bot = 0
         GROUP BY u.id, u.username, u.display_name, u.avatar_url, u.is_bot, u.is_online, r.rank_tier
         ORDER BY total_kills DESC, max_kills_in_match DESC
         LIMIT ?`,
        [LEADERBOARD_MAX_LIMIT],
      ).then(([rows]) => rows),
      pool.query(
        `SELECT u.id AS user_id, u.username, u.display_name, u.avatar_url, u.is_bot, u.is_online,
                COALESCE(r.rank_tier, 'SAT') AS rank_tier,
                MAX(m.cities_captured / GREATEST(1, m.duration_sec / 60.0)) AS cities_per_min,
                MIN(m.duration_sec) AS best_duration_sec,
                MAX(m.cities_captured) AS max_cities
         FROM match_history m
         JOIN users u ON u.id = m.user_id
         LEFT JOIN user_ranks r ON r.user_id = u.id
         WHERE u.is_active = 1 AND u.is_bot = 0 AND m.result = 'win' AND m.cities_captured >= 2 AND m.duration_sec > 0
         GROUP BY u.id, u.username, u.display_name, u.avatar_url, u.is_bot, u.is_online, r.rank_tier
         ORDER BY cities_per_min DESC, best_duration_sec ASC
         LIMIT ?`,
        [LEADERBOARD_MAX_LIMIT],
      ).then(([rows]) => rows),
      pool.query(
        `SELECT u.id AS user_id, u.username, u.display_name, u.avatar_url, u.is_bot, u.is_online,
                COALESCE(r.rank_tier, 'SAT') AS rank_tier,
                SUM(CASE WHEN m.performance_grade IN ('S','SS','SSS') THEN 1 ELSE 0 END) AS high_grade_count,
                SUM(CASE WHEN m.performance_grade = 'SSS' THEN 1 ELSE 0 END) AS sss_count,
                SUM(CASE WHEN m.performance_grade = 'SS' THEN 1 ELSE 0 END) AS ss_count,
                SUM(CASE WHEN m.performance_grade = 'S' THEN 1 ELSE 0 END) AS s_count,
                ROUND(AVG(m.performance_score)) AS avg_score
         FROM match_history m
         JOIN users u ON u.id = m.user_id
         LEFT JOIN user_ranks r ON r.user_id = u.id
         WHERE u.is_active = 1 AND u.is_bot = 0
         GROUP BY u.id, u.username, u.display_name, u.avatar_url, u.is_bot, u.is_online, r.rank_tier
         HAVING high_grade_count > 0
         ORDER BY high_grade_count DESC, sss_count DESC, avg_score DESC
         LIMIT ?`,
        [LEADERBOARD_MAX_LIMIT],
      ).then(([rows]) => rows),
    ]);

    const globalEntries = getGlobalChatLeaderboardEntries();
    const mergeUnique = (dbRows, extraRows, sortFn) => {
      const seenIds = new Set();
      const seenNames = new Set();
      const merged = [];
      for (const r of dbRows || []) {
        const idKey = String(r.user_id || '');
        const nameKey = String(r.display_name || '').trim().toLowerCase();
        if ((idKey && seenIds.has(idKey)) || (nameKey && seenNames.has(nameKey))) continue;
        if (idKey) seenIds.add(idKey);
        if (nameKey) seenNames.add(nameKey);
        merged.push(r);
      }
      for (const r of extraRows || []) {
        const idKey = String(r.user_id || '');
        const nameKey = String(r.display_name || '').trim().toLowerCase();
        if ((idKey && seenIds.has(idKey)) || (nameKey && seenNames.has(nameKey))) continue;
        if (idKey) seenIds.add(idKey);
        if (nameKey) seenNames.add(nameKey);
        merged.push(r);
      }
      merged.sort(sortFn);
      return merged.slice(0, LEADERBOARD_MAX_LIMIT);
    };

    const mergedTopRank = mergeUnique(topRankRows, globalEntries, (a, b) =>
      (Number(b.rank_tier_index || 0) - Number(a.rank_tier_index || 0))
      || (Number(b.rank_stars || 0) - Number(a.rank_stars || 0))
      || (Number(b.rank_points || 0) - Number(a.rank_points || 0)));

    const mergedTopKills = mergeUnique(topKillsRows, globalEntries, (a, b) =>
      (Number(b.total_kills || 0) - Number(a.total_kills || 0))
      || (Number(b.max_kills_in_match || 0) - Number(a.max_kills_in_match || 0)));

    const mergedFastest = mergeUnique(fastestRows, globalEntries, (a, b) =>
      (Number(b.cities_per_min || 0) - Number(a.cities_per_min || 0))
      || (Number(a.best_duration_sec || 9999) - Number(b.best_duration_sec || 9999)));

    const mergedStrategist = mergeUnique(
      strategistRows,
      globalEntries.filter((g) => Number(g.high_grade_count || 0) > 0),
      (a, b) =>
        (Number(b.high_grade_count || 0) - Number(a.high_grade_count || 0))
        || (Number(b.sss_count || 0) - Number(a.sss_count || 0))
        || (Number(b.avg_score || 0) - Number(a.avg_score || 0)),
    );

    leaderboardCache = {
      expiresAt: Date.now() + LEADERBOARD_CACHE_TTL_MS,
      topRank: mergedTopRank.map((r, idx) => ({
        position: idx + 1,
        userId: r.user_id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: r.avatar_url || null,
        isBot: Boolean(r.is_bot),
        isOnline: Boolean(r.is_online),
        lastSeen: r.last_seen || null,
        rankTrend: Number(r.rank_trend || 0),
        ...serializeRank(r),
      })),
      topKills: mergedTopKills.map((r, idx) => {
        const t = getRankTier(r.rank_tier);
        return {
          position: idx + 1,
          userId: r.user_id,
          username: r.username,
          displayName: r.display_name,
          avatarUrl: r.avatar_url || null,
          isBot: Boolean(r.is_bot),
          isOnline: Boolean(r.is_online),
          rankTrend: Number(r.rank_trend || 0),
          rankTier: t.code,
          rankName: t.name,
          rankIcon: t.icon,
          totalKills: Number(r.total_kills || 0),
          maxKillsInMatch: Number(r.max_kills_in_match || 0),
          totalSiegeKilled: Number(r.total_siege_killed || 0),
          totalMatches: Number(r.total_matches || 0),
        };
      }),
      fastestCapture: mergedFastest.map((r, idx) => {
        const t = getRankTier(r.rank_tier);
        return {
          position: idx + 1,
          userId: r.user_id,
          username: r.username,
          displayName: r.display_name,
          avatarUrl: r.avatar_url || null,
          isBot: Boolean(r.is_bot),
          isOnline: Boolean(r.is_online),
          rankTrend: Number(r.rank_trend || 0),
          rankTier: t.code,
          rankName: t.name,
          rankIcon: t.icon,
          citiesPerMin: Number(Number(r.cities_per_min || 0).toFixed(2)),
          bestDurationSec: Number(r.best_duration_sec || 0),
          maxCities: Number(r.max_cities || 0),
        };
      }),
      topStrategist: mergedStrategist.map((r, idx) => {
        const t = getRankTier(r.rank_tier);
        return {
          position: idx + 1,
          userId: r.user_id,
          username: r.username,
          displayName: r.display_name,
          avatarUrl: r.avatar_url || null,
          isBot: Boolean(r.is_bot),
          isOnline: Boolean(r.is_online),
          rankTrend: Number(r.rank_trend || 0),
          rankTier: t.code,
          rankName: t.name,
          rankIcon: t.icon,
          highGradeCount: Number(r.high_grade_count || 0),
          sssCount: Number(r.sss_count || 0),
          ssCount: Number(r.ss_count || 0),
          sCount: Number(r.s_count || 0),
          avgScore: Number(r.avg_score || 0),
        };
      }),
    };
    return leaderboardCache;
  })().finally(() => {
    leaderboardInFlight = null;
  });

  return leaderboardInFlight;
}

async function ensureUserRank(userId) {
  await pool.query(
    `INSERT IGNORE INTO user_ranks (user_id, rank_tier, rank_tier_index, rank_stars, rank_points, peak_rank)
     VALUES (?, 'SAT', 0, 0, 0, 'SAT')`,
    [userId],
  );
  const [rows] = await pool.query('SELECT * FROM user_ranks WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0];
}

function serializeRank(row) {
  const tier = getRankTier(row?.rank_tier || 'SAT');
  const peak = getRankTier(row?.peak_rank || tier.code);
  const stars = Number(row?.rank_stars || 0);
  const points = Number(row?.rank_points || 0);
  return {
    rankTier: tier.code,
    rankTierIndex: tier.index,
    rankName: tier.name,
    rankIcon: tier.icon,
    rankColor: tier.color,
    rankStars: stars,
    starsPerTier: STARS_PER_TIER,
    rankPoints: points,
    pointsForBonusStar: POINTS_PER_BONUS_STAR,
    peakRank: peak.code,
    peakRankName: peak.name,
    peakRankIcon: peak.icon,
    updatedAt: row?.updated_at || null,
  };
}

// GET /api/rank/me — Thông tin Rank cá nhân + thống kê S/SS/SSS + 10 trận gần nhất có grade
router.get('/me', requireAuth, async (req, res) => {
  try {
    const rankRow = await ensureUserRank(req.user.id);
    const rank = serializeRank(rankRow);

    const [gradeRows] = await pool.query(
      `SELECT
        COUNT(*) AS total_matches,
        COALESCE(SUM(CASE WHEN result = 'win' THEN 1 ELSE 0 END), 0) AS total_wins,
        COALESCE(SUM(CASE WHEN result = 'lose' THEN 1 ELSE 0 END), 0) AS total_losses,
        COALESCE(SUM(CASE WHEN result = 'draw' THEN 1 ELSE 0 END), 0) AS total_draws,
        COALESCE(SUM(troops_killed), 0) AS total_kills,
        COALESCE(SUM(cities_captured), 0) AS total_cities_captured,
        COALESCE(SUM(CASE WHEN performance_grade = 'SSS' THEN 1 ELSE 0 END), 0) AS sss_count,
        COALESCE(SUM(CASE WHEN performance_grade = 'SS' THEN 1 ELSE 0 END), 0) AS ss_count,
        COALESCE(SUM(CASE WHEN performance_grade = 'S' THEN 1 ELSE 0 END), 0) AS s_count,
        COALESCE(SUM(CASE WHEN performance_grade IN ('S','SS','SSS') THEN 1 ELSE 0 END), 0) AS high_grade_count,
        COALESCE(SUM(CASE WHEN mode = 'multiplayer' AND JSON_UNQUOTE(JSON_EXTRACT(match_summary_json, '$.is_ranked')) IN ('true','1') THEN 1 ELSE 0 END), 0) AS ranked_matches,
        COALESCE(SUM(CASE WHEN mode = 'multiplayer' AND JSON_UNQUOTE(JSON_EXTRACT(match_summary_json, '$.is_ranked')) IN ('true','1') AND result = 'win' THEN 1 ELSE 0 END), 0) AS ranked_wins,
        COALESCE(SUM(CASE WHEN mode = 'multiplayer' AND JSON_UNQUOTE(JSON_EXTRACT(match_summary_json, '$.is_ranked')) IN ('true','1') AND result = 'lose' THEN 1 ELSE 0 END), 0) AS ranked_losses,
        COALESCE(SUM(CASE WHEN mode = 'campaign' AND stage_id IS NOT NULL THEN 1 ELSE 0 END), 0) AS campaign_matches,
        COALESCE(SUM(CASE WHEN mode = 'campaign' AND stage_id IS NOT NULL AND result = 'win' THEN 1 ELSE 0 END), 0) AS campaign_wins,
        COALESCE(SUM(CASE WHEN NOT (mode = 'multiplayer' AND JSON_UNQUOTE(JSON_EXTRACT(match_summary_json, '$.is_ranked')) IN ('true','1')) AND NOT (mode = 'campaign' AND stage_id IS NOT NULL) THEN 1 ELSE 0 END), 0) AS normal_matches,
        COALESCE(SUM(CASE WHEN NOT (mode = 'multiplayer' AND JSON_UNQUOTE(JSON_EXTRACT(match_summary_json, '$.is_ranked')) IN ('true','1')) AND NOT (mode = 'campaign' AND stage_id IS NOT NULL) AND result = 'win' THEN 1 ELSE 0 END), 0) AS normal_wins
      FROM match_history
      WHERE user_id = ?`,
      [req.user.id],
    );
    const g = gradeRows[0] || {};

    const [streakRows] = await pool.query(
      `SELECT result FROM match_history WHERE user_id = ? ORDER BY played_at DESC, id DESC LIMIT 100`,
      [req.user.id],
    );
    let currentStreak = 0;
    let countingCurrent = true;
    let bestStreak = 0;
    let run = 0;
    for (const sr of streakRows) {
      if (sr.result === 'win') {
        run += 1;
        if (run > bestStreak) bestStreak = run;
        if (countingCurrent) currentStreak += 1;
      } else {
        countingCurrent = false;
        run = 0;
      }
    }

    const [campRows] = await pool.query(
      'SELECT cleared_stages FROM player_campaign WHERE user_id = ? LIMIT 1',
      [req.user.id],
    );
    let campaignStagesCleared = 0;
    if (campRows[0]?.cleared_stages) {
      try {
        const parsed = typeof campRows[0].cleared_stages === 'string'
          ? JSON.parse(campRows[0].cleared_stages)
          : campRows[0].cleared_stages;
        if (Array.isArray(parsed)) campaignStagesCleared = parsed.length;
      } catch { /* ignore */ }
    }

    const [recentRows] = await pool.query(
      `SELECT id, mode, stage_id, result, duration_sec, troops_killed, siege_killed, cities_captured, troops_lost,
              performance_grade, performance_score, team_size, stars_delta, points_delta, played_at
       FROM match_history
       WHERE user_id = ?
       ORDER BY played_at DESC, id DESC
       LIMIT 10`,
      [req.user.id],
    );

    // Tính thứ hạng đồng bộ 100% giữa người chơi thật (u.is_bot = 0) + 34 tài khoản AI Toàn Cầu
    const [posRows] = await pool.query(
      `SELECT COUNT(*) AS real_above
       FROM user_ranks r
       JOIN users u ON u.id = r.user_id
       WHERE u.is_active = 1 AND u.is_bot = 0
         AND (r.rank_tier_index > ?
          OR (r.rank_tier_index = ? AND r.rank_stars > ?)
          OR (r.rank_tier_index = ? AND r.rank_stars = ? AND r.rank_points > ?))`,
      [rank.rankTierIndex, rank.rankTierIndex, rank.rankStars, rank.rankTierIndex, rank.rankStars, rank.rankPoints],
    );
    const aiAbove = getGlobalChatLeaderboardEntries().filter((ai) =>
      ai.rank_tier_index > rank.rankTierIndex
      || (ai.rank_tier_index === rank.rankTierIndex && ai.rank_stars > rank.rankStars)
      || (ai.rank_tier_index === rank.rankTierIndex && ai.rank_stars === rank.rankStars && ai.rank_points > rank.rankPoints)).length;
    const ladderPosition = Number(posRows[0]?.real_above || 0) + aiAbove + 1;

    const seasonTrophies = await getUserSeasonTrophies(req.user.id).catch(() => []);

    return res.json({
      season: CURRENT_SEASON_META,
      rank,
      ladderPosition,
      seasonTrophies,
      stats: (() => {
        const totalMatches = Number(g.total_matches || 0);
        const totalWins = Number(g.total_wins || 0);
        const totalLosses = Number(g.total_losses || 0);
        const totalDraws = Number(g.total_draws || 0);
        const rankedMatches = Number(g.ranked_matches || 0);
        const rankedWins = Number(g.ranked_wins || 0);
        const rankedLosses = Number(g.ranked_losses || 0);
        const campaignMatches = Number(g.campaign_matches || 0);
        const campaignWins = Number(g.campaign_wins || 0);
        const normalMatches = Number(g.normal_matches || 0);
        const normalWins = Number(g.normal_wins || 0);
        const pct = (w, m) => (m > 0 ? Math.round((w / m) * 100) : 0);
        return {
          totalMatches,
          totalWins,
          totalLosses,
          totalDraws,
          overallWinRate: pct(totalWins, totalMatches),
          rankedMatches,
          rankedWins,
          rankedLosses,
          rankedWinRate: pct(rankedWins, rankedMatches),
          campaignMatches,
          campaignWins,
          campaignStagesCleared,
          normalMatches,
          normalWins,
          normalWinRate: pct(normalWins, normalMatches),
          totalKills: Number(g.total_kills || 0),
          totalCitiesCaptured: Number(g.total_cities_captured || 0),
          currentStreak,
          bestStreak,
          sssCount: Number(g.sss_count || 0),
          ssCount: Number(g.ss_count || 0),
          sCount: Number(g.s_count || 0),
          highGradeCount: Number(g.high_grade_count || 0),
        };
      })(),
      recentMatches: recentRows.map((r) => ({
        id: Number(r.id),
        mode: r.mode,
        stageId: r.stage_id,
        result: r.result,
        durationSec: Number(r.duration_sec || 0),
        troopsKilled: Number(r.troops_killed || 0),
        siegeKilled: Number(r.siege_killed || 0),
        citiesCaptured: Number(r.cities_captured || 0),
        troopsLost: Number(r.troops_lost || 0),
        performanceGrade: r.performance_grade || 'B',
        performanceGradeColor: getGradeMeta(r.performance_grade || 'B').color,
        performanceScore: Number(r.performance_score || 0),
        teamSize: Number(r.team_size || 1),
        starsDelta: Number(r.stars_delta || 0),
        pointsDelta: Number(r.points_delta || 0),
        playedAt: r.played_at,
      })),
      tiersCatalog: RANK_TIERS,
    });
  } catch (err) {
    console.error('[RANK ME]', err);
    return res.status(500).json({ message: 'Không thể tải thông tin Rank cá nhân.' });
  }
});

// GET /api/rank/leaderboard — Bảng xếp hạng Thế giới đa hạng mục (có cache 45s + chống stampede)
router.get('/leaderboard', requireAuth, async (req, res) => {
  try {
    const limit = Math.max(5, Math.min(LEADERBOARD_MAX_LIMIT, Math.floor(Number(req.query.limit) || 50)));
    const uid = req.user.id;
    const [myRankRow, snap] = await Promise.all([
      ensureUserRank(uid),
      loadLeaderboardSnapshot(),
    ]);

    const myRank = serializeRank(myRankRow);
    const findMe = (list) => list.find((r) => String(r.userId) === String(uid)) || null;

    // Tính vị trí chính xác của người chơi ở CẢ 4 HẠNG MỤC (kể cả khi server đông vượt ngoài top limit)
    let myTopRank = findMe(snap.topRank);
    if (!myTopRank) {
      const [[posRow]] = await pool.query(
        `SELECT COUNT(*) AS real_above
         FROM user_ranks r
         JOIN users u ON u.id = r.user_id
         WHERE u.is_active = 1 AND u.is_bot = 0
           AND (r.rank_tier_index > ?
            OR (r.rank_tier_index = ? AND r.rank_stars > ?)
            OR (r.rank_tier_index = ? AND r.rank_stars = ? AND r.rank_points > ?))`,
        [myRank.rankTierIndex, myRank.rankTierIndex, myRank.rankStars, myRank.rankTierIndex, myRank.rankStars, myRank.rankPoints],
      );
      const aiAbove = getGlobalChatLeaderboardEntries().filter((ai) =>
        ai.rank_tier_index > myRank.rankTierIndex
        || (ai.rank_tier_index === myRank.rankTierIndex && ai.rank_stars > myRank.rankStars)
        || (ai.rank_tier_index === myRank.rankTierIndex && ai.rank_stars === myRank.rankStars && ai.rank_points > myRank.rankPoints)).length;
      myTopRank = {
        position: Number(posRow?.real_above || 0) + aiAbove + 1,
        userId: uid,
        username: req.user.username,
        displayName: req.user.displayName,
        avatarUrl: req.user.avatarUrl || null,
        ...myRank,
      };
    }

    const myTopKills = findMe(snap.topKills);
    const myFastest = findMe(snap.fastestCapture);
    const myStrategist = findMe(snap.topStrategist);

    return res.json({
      season: CURRENT_SEASON_META,
      totals: {
        topRank: snap.topRank.length,
        topKills: snap.topKills.length,
        fastestCapture: snap.fastestCapture.length,
        topStrategist: snap.topStrategist.length,
      },
      myPositions: {
        topRank: myTopRank,
        topKills: myTopKills,
        fastestCapture: myFastest,
        topStrategist: myStrategist,
      },
      topRank: snap.topRank.slice(0, limit),
      topKills: snap.topKills.slice(0, limit),
      fastestCapture: snap.fastestCapture.slice(0, limit),
      topStrategist: snap.topStrategist.slice(0, limit),
      myRank,
    });
  } catch (err) {
    console.error('[RANK LEADERBOARD]', err);
    return res.status(500).json({ message: 'Không thể tải Bảng xếp hạng Thế giới.' });
  }
});

export default router;
