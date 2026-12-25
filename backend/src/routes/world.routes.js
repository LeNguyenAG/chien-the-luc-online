import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { createRateLimiter } from '../middleware/rateLimit.middleware.js';
import {
  autoJoinPublicWorld,
  createSeasonWorld,
  fillFriendsWorldOpponents,
  getUserSeasonTrophies,
  getWorldDetail,
  joinSpecificWorld,
  leaveWorldSeat,
  listWorldsOverview,
  recordWorldBattle,
  updateWorldSeatFlag,
} from '../services/seasonWorld.service.js';
import {
  clearLiveBattleForEmpires,
  getLiveBattlesForWorld,
  touchWatchedWorld,
} from '../services/worldSimulator.service.js';

const router = Router();
const worldCreateLimiter = createRateLimiter({
  windowMs: 60000,
  max: 12,
  keyFn: (req) => `wcreate:${req.user?.id || req.ip}`,
  code: 'WORLD_CREATE_RATE_LIMITED',
  message: 'Bạn tạo/ghép Chiến Khu quá nhanh, vui lòng chờ vài giây.',
});

// GET /api/worlds/overview — Toàn bộ Chiến Khu đang mở (#01, #02...), điểm trình độ & chiến tích mùa giải
router.get('/overview', requireAuth, async (req, res) => {
  try {
    const data = await listWorldsOverview(req.user.id);
    return res.json(data);
  } catch (err) {
    console.error('[WORLDS OVERVIEW]', err);
    return res.status(500).json({ message: 'Không thể tải danh sách Chiến Khu Mùa Giải.' });
  }
});

// GET /api/worlds/trophies/me — Danh sách Ngọc Tỷ & Chiến Tích Thống Nhất Thiên Hạ của người chơi
router.get('/trophies/me', requireAuth, async (req, res) => {
  try {
    const trophies = await getUserSeasonTrophies(req.user.id);
    return res.json({ trophies });
  } catch (err) {
    console.error('[WORLDS TROPHIES]', err);
    return res.status(500).json({ message: 'Không thể tải chiến tích mùa giải.' });
  }
});

// POST /api/worlds/auto-join — Tự động ghép ngang trình vào Chiến Khu 22 vùng (tự chia Map # mới nếu đông)
router.post('/auto-join', requireAuth, worldCreateLimiter, async (req, res) => {
  try {
    const preferredRegion = req.body?.preferredRegion || null;
    const detail = await autoJoinPublicWorld(req.user.id, preferredRegion);
    const io = req.app.get('io');
    if (io && detail?.world?.id) {
      io.to(`world:${detail.world.id}`).emit('world:updated', {
        worldId: detail.world.id,
        world: detail.world,
        season: detail.season,
        empires: detail.empires,
        seats: detail.seats,
      });
    }
    return res.json(detail);
  } catch (err) {
    console.error('[WORLDS AUTO JOIN]', err);
    return res.status(400).json({ message: err?.message || 'Không thể ghép Chiến Khu tự động.' });
  }
});

// POST /api/worlds/create — Tạo Chiến Khu riêng (Mời Bạn + Bot) hoặc Chiến Khu Solo Bot 22 vùng
router.post('/create', requireAuth, worldCreateLimiter, async (req, res) => {
  try {
    const { mode = 'FRIENDS_PRIVATE', name = '', preferredRegion = null } = req.body || {};
    const safeMode = mode === 'SOLO_BOT' ? 'SOLO_BOT' : (mode === 'PUBLIC_MATCH' ? 'PUBLIC_MATCH' : 'FRIENDS_PRIVATE');
    const detail = await createSeasonWorld(req.user.id, { mode: safeMode, name, preferredRegion });
    return res.json(detail);
  } catch (err) {
    console.error('[WORLDS CREATE]', err);
    return res.status(400).json({ message: err?.message || 'Không thể tạo Chiến Khu mới.' });
  }
});

// POST /api/worlds/:worldId/join — Vào 1 Chiến Khu cụ thể (theo ID hoặc Mã mời CK01AB)
router.post('/:worldId/join', requireAuth, async (req, res) => {
  try {
    const preferredRegion = req.body?.preferredRegion || null;
    const detail = await joinSpecificWorld(req.user.id, req.params.worldId, preferredRegion);
    const io = req.app.get('io');
    if (io && detail?.world?.id) {
      io.to(`world:${detail.world.id}`).emit('world:updated', {
        worldId: detail.world.id,
        world: detail.world,
        season: detail.season,
        empires: detail.empires,
        seats: detail.seats,
      });
    }
    return res.json(detail);
  } catch (err) {
    console.error('[WORLDS JOIN]', err);
    return res.status(400).json({ message: err?.message || 'Không thể tham gia Chiến Khu này.' });
  }
});

// GET /api/worlds/:worldId — Chi tiết bản đồ 22 vùng, danh sách lãnh chúa & trạng thái Online/Khiên
router.get('/:worldId', requireAuth, async (req, res) => {
  try {
    const detail = await getWorldDetail(req.params.worldId, req.user.id);
    if (!detail) return res.status(404).json({ message: 'Không tìm thấy Chiến Khu.' });
    touchWatchedWorld(detail.world.id);
    return res.json({
      ...detail,
      liveBattles: getLiveBattlesForWorld(detail.world.id),
    });
  } catch (err) {
    console.error('[WORLDS GET]', err);
    return res.status(500).json({ message: 'Không thể tải dữ liệu Chiến Khu.' });
  }
});

// POST /api/worlds/:worldId/battle — Ghi nhận kết quả giao tranh trong Chiến Khu #N (cập nhật đất, khiên, diệt quốc & thống nhất!)
router.post('/:worldId/battle', requireAuth, async (req, res) => {
  try {
    const payload = req.body || {};
    const result = await recordWorldBattle(req.params.worldId, payload, {
      isAiDefense: Boolean(payload.isAiDefense),
      actorUserId: req.user.id,
      actorRole: req.user.systemRole,
    });
    const participantEmpires = (payload.participants || []).map((p) => p?.empireCode || p?.regionCode).filter(Boolean);
    clearLiveBattleForEmpires(result?.world?.id || req.params.worldId, participantEmpires, req.user.id);
    const io = req.app.get('io');
    if (io && result?.world?.id) {
      io.to(`world:${result.world.id}`).emit('world:updated', {
        worldId: result.world.id,
        world: result.world,
        season: result.season,
        empires: result.empires,
        seats: result.seats,
        changedRegions: result.changedRegions || [],
        newlyEliminated: result.newlyEliminated || [],
      });
      if (result.unifiedNow && result.championInfo) {
        io.to(`world:${result.world.id}`).emit('world:unified', {
          worldId: result.world.id,
          champion: result.championInfo,
        });
      }
      for (const el of result.newlyEliminated || []) {
        io.to(`user:${el.userId}`).emit('world:eliminated', {
          worldId: result.world.id,
          worldNumber: result.world.worldNumber,
          worldName: result.world.name,
          placement: el.placement,
        });
      }
    }
    return res.json(result);
  } catch (err) {
    console.error('[WORLDS BATTLE]', err);
    const status = Number(err?.statusCode || 500);
    return res.status(status).json({ message: err?.message || 'Không thể cập nhật kết quả Chiến Khu.' });
  }
});

// POST /api/worlds/:worldId/fill-opponents — Ghép bù đối thủ ngang trình (người/bot) cho đủ 22 lãnh chúa trong Phòng Bạn Bè!
router.post('/:worldId/fill-opponents', requireAuth, async (req, res) => {
  try {
    const detail = await fillFriendsWorldOpponents(req.params.worldId, req.user.id);
    const io = req.app.get('io');
    if (io && detail?.world?.id) {
      io.to(`world:${detail.world.id}`).emit('world:updated', {
        worldId: detail.world.id,
        world: detail.world,
        season: detail.season,
        empires: detail.empires,
        seats: detail.seats,
      });
    }
    return res.json(detail);
  } catch (err) {
    console.error('[WORLDS FILL OPPONENTS]', err);
    return res.status(400).json({ message: err?.message || 'Không thể ghép bù đối thủ.' });
  }
});

// POST /api/worlds/:worldId/flag — Cắm cờ hiệu / tải ảnh cờ riêng cho lãnh địa của người chơi trong Chiến Khu #N
router.post('/:worldId/flag', requireAuth, async (req, res) => {
  try {
    const detail = await updateWorldSeatFlag(req.params.worldId, req.user.id, req.body?.flag || req.body);
    const io = req.app.get('io');
    if (io && detail?.world?.id) {
      io.to(`world:${detail.world.id}`).emit('world:updated', {
        worldId: detail.world.id,
        world: detail.world,
        season: detail.season,
        empires: detail.empires,
        seats: detail.seats,
      });
    }
    return res.json(detail);
  } catch (err) {
    console.error('[WORLDS FLAG]', err);
    return res.status(400).json({ message: err?.message || 'Không thể cập nhật cờ hiệu.' });
  }
});

// POST /api/worlds/:worldId/leave — Thoát ghế khỏi Chiến Khu để chuyển sang Chiến Khu khác
router.post('/:worldId/leave', requireAuth, async (req, res) => {
  try {
    await leaveWorldSeat(req.params.worldId, req.user.id);
    return res.json({ ok: true });
  } catch (err) {
    console.error('[WORLDS LEAVE]', err);
    return res.status(400).json({ message: err?.message || 'Không thể rời Chiến Khu.' });
  }
});

export default router;
