import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pool from '../config/db.js';
import { requireAdmin, requireAuth } from '../middleware/auth.middleware.js';
// Lưu ý: backend phụ thuộc trực tiếp vào src/offline/season.rules.js & offlineBootstrap.json (không được xóa!)
import {
  applySeasonBattleResult,
  computeSeasonEmpires,
  createFreshSeason,
  patchSeasonState,
  resetSeasonState,
  startNextSeasonState,
} from '../../../src/offline/season.rules.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BOOTSTRAP_PATH = path.resolve(__dirname, '../../../src/offline/offlineBootstrap.json');

const router = Router();
let cachedBootstrap = null;

async function getBootstrapData() {
  if (!cachedBootstrap) {
    const raw = await fs.readFile(BOOTSTRAP_PATH, 'utf8');
    cachedBootstrap = JSON.parse(raw);
  }
  return cachedBootstrap;
}

async function loadSeasonFromDb() {
  const [rows] = await pool.query('SELECT state_json FROM season_states WHERE id = 1 LIMIT 1');
  if (rows.length) {
    try {
      const parsed = JSON.parse(rows[0].state_json);
      if (parsed && parsed.territories) return parsed;
    } catch { /* fallback below */ }
  }
  const fresh = createFreshSeason(1);
  await saveSeasonToDb(fresh);
  return fresh;
}

async function saveSeasonToDb(season) {
  await pool.query(
    `INSERT INTO season_states (id, season_number, state_json)
     VALUES (1, ?, ?)
     ON DUPLICATE KEY UPDATE season_number = VALUES(season_number), state_json = VALUES(state_json)`,
    [Number(season.seasonNumber || 1), JSON.stringify(season)],
  );
}

router.get('/arena/bootstrap', requireAuth, async (_req, res) => {
  try {
    const data = await getBootstrapData();
    return res.json(data);
  } catch (err) {
    console.error('[ARENA BOOTSTRAP]', err);
    return res.status(500).json({ message: 'Không thể tải dữ liệu bản đồ & võ tướng.' });
  }
});

router.post('/arena/record', requireAuth, async (req, res) => {
  try {
    const title = String(req.body?.title || 'Chiến tích Chiến Thế Lực').slice(0, 200);
    const content = String(req.body?.content || '');
    const roomId = req.body?.roomId || null;
    const metadata = req.body?.metadata ? JSON.stringify(req.body.metadata) : null;

    await pool.query(
      'INSERT INTO match_logs (user_id, room_id, title, content, metadata) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, roomId, title, content, metadata],
    );
    return res.json({ ok: true });
  } catch (err) {
    console.error('[ARENA RECORD]', err);
    return res.status(500).json({ message: 'Không thể lưu lịch sử trận đấu.' });
  }
});

router.get('/season', requireAuth, async (_req, res) => {
  try {
    const season = await loadSeasonFromDb();
    return res.json({ season, empires: computeSeasonEmpires(season) });
  } catch (err) {
    console.error('[SEASON GET]', err);
    return res.status(500).json({ message: 'Không thể tải trạng thái mùa giải.' });
  }
});

router.post('/season/battle', requireAuth, async (req, res) => {
  try {
    const current = await loadSeasonFromDb();
    const { season, changedRegions, unifiedNow, empires } = applySeasonBattleResult(current, req.body || {});
    await saveSeasonToDb(season);
    const result = { season, empires: empires || computeSeasonEmpires(season), changedRegions, unifiedNow };
    req.app.get('io')?.emit('season:updated', { season: result.season, empires: result.empires });
    return res.json(result);
  } catch (err) {
    console.error('[SEASON BATTLE]', err);
    return res.status(500).json({ message: 'Không thể cập nhật kết quả mùa giải.' });
  }
});

router.post('/season/advance', requireAuth, requireAdmin, async (req, res) => {
  try {
    const current = await loadSeasonFromDb();
    const next = startNextSeasonState(current);
    await saveSeasonToDb(next);
    const empires = computeSeasonEmpires(next);
    req.app.get('io')?.emit('season:updated', { season: next, empires });
    return res.json({ season: next, empires });
  } catch (err) {
    console.error('[SEASON ADVANCE]', err);
    return res.status(500).json({ message: 'Không thể mở mùa giải mới.' });
  }
});

router.post('/season/reset', requireAuth, requireAdmin, async (req, res) => {
  try {
    const current = await loadSeasonFromDb();
    const next = resetSeasonState(current, req.body || {});
    await saveSeasonToDb(next);
    const empires = computeSeasonEmpires(next);
    req.app.get('io')?.emit('season:updated', { season: next, empires });
    return res.json({ season: next, empires });
  } catch (err) {
    console.error('[SEASON RESET]', err);
    return res.status(500).json({ message: 'Không thể đặt lại mùa giải.' });
  }
});

router.patch('/season', requireAuth, requireAdmin, async (req, res) => {
  try {
    const current = await loadSeasonFromDb();
    const { season, empires } = patchSeasonState(current, req.body || {});
    await saveSeasonToDb(season);
    const finalEmpires = empires || computeSeasonEmpires(season);
    req.app.get('io')?.emit('season:updated', { season, empires: finalEmpires });
    return res.json({ season, empires: finalEmpires });
  } catch (err) {
    console.error('[SEASON PATCH]', err);
    return res.status(500).json({ message: 'Không thể chỉnh sửa mùa giải.' });
  }
});

export default router;
