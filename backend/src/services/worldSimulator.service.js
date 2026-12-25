import crypto from 'node:crypto';
import pool from '../config/db.js';
import {
  REGION_BY_CODE,
  getEmpireFrontierTargets,
  resolveControllingEmpire,
} from '../../../src/offline/season.rules.js';
import { getWorldDetail, recordWorldBattle } from './seasonWorld.service.js';

const WATCH_TTL_MS = 6 * 60 * 60 * 1000; // Thế giới vẫn tự vận hành liên tục tới 6 tiếng kể cả khi người chơi tạm out!
const SIM_TICK_MS = 10000; // Nhịp cập nhật thế giới sống mỗi 10 giây
const PLAYER_BATTLE_MAX_MS = 35 * 60 * 1000; // An toàn giải phóng khóa nếu client tắt đột ngột
const BOT_INVASION_COOLDOWN_MS = 85 * 1000; // Tối thiểu 85s giữa 2 lần láng giềng gửi chiến thư

let ioRef = null;
let botInvasionHandler = null;
let simTimer = null;
let isTickingLivingWorlds = false;
let lastSimMemorySweepMs = 0;
const SIM_SNAPSHOT_TTL_MS = 30 * 60 * 1000; // Dọn snapshot spectate quá 30 phút

export function sweepWorldSimulatorMemory(now = Date.now()) {
  let removed = 0;
  // 1. Dọn cooldown chiến thư đã hết hạn
  for (const [uid, nextOk] of botInvasionCooldown.entries()) {
    if (now >= Number(nextOk || 0)) {
      botInvasionCooldown.delete(uid);
      removed += 1;
    }
  }
  // 2. Thu thập các battleId đang còn sống để xóa snapshot mồ côi hoặc quá hạn 30 phút
  const activeBattleIds = new Set();
  for (const [wid, bMap] of liveBattlesByWorld.entries()) {
    if (!bMap || bMap.size === 0) {
      if (!watchedWorlds.has(wid)) {
        liveBattlesByWorld.delete(wid);
        removed += 1;
      }
      continue;
    }
    for (const bid of bMap.keys()) activeBattleIds.add(bid);
  }
  for (const [bid, snap] of liveSnapshotsByBattle.entries()) {
    const expired = now - Number(snap?.updatedAt || 0) > SIM_SNAPSHOT_TTL_MS;
    if (expired || !activeBattleIds.has(bid)) {
      liveSnapshotsByBattle.delete(bid);
      removed += 1;
    }
  }
  return removed;
}

const watchedWorlds = new Map(); // worldId -> { lastActivityMs }
const liveBattlesByWorld = new Map(); // worldId -> Map<battleId, LiveBattle>
const liveSnapshotsByBattle = new Map(); // battleId -> { snapshot, updatedAt }
const botInvasionCooldown = new Map(); // userId -> nextAllowedMs

function getWorldBattlesMap(worldId) {
  if (!liveBattlesByWorld.has(worldId)) {
    liveBattlesByWorld.set(worldId, new Map());
  }
  return liveBattlesByWorld.get(worldId);
}

export function attachWorldSimulatorIO(io, { onBotInvasion } = {}) {
  ioRef = io;
  if (typeof onBotInvasion === 'function') botInvasionHandler = onBotInvasion;
  if (!simTimer) {
    // Nạp toàn bộ các Chiến Khu ACTIVE từ DB khi server khởi động để thế giới chạy liên tục kể cả lúc chưa có ai mở trang!
    pool.query("SELECT id FROM season_worlds WHERE status = 'ACTIVE' AND mode != 'SOLO_BOT' LIMIT 24")
      .then(([rows]) => {
        for (const r of rows || []) {
          if (r?.id) watchedWorlds.set(r.id, { lastActivityMs: Date.now() });
        }
      })
      .catch(() => {});
    simTimer = setInterval(() => {
      tickLivingWorlds().catch((err) => {
        console.error('[WORLD SIM TICK]', err?.message || err);
      });
    }, SIM_TICK_MS);
    if (simTimer.unref) simTimer.unref();
  }
}

export function touchWatchedWorld(worldId) {
  if (!worldId) return;
  const isNew = !watchedWorlds.has(worldId);
  watchedWorlds.set(worldId, { lastActivityMs: Date.now() });
  if (isNew) {
    // Kích hoạt ngay 1 nhịp sinh trận đầu tiên sau 1.2s để vào phòng là thấy chiến sự sôi động ngay!
    setTimeout(() => {
      tickSingleWorld(worldId).catch(() => {});
    }, 1200);
  }
}

export function getLiveBattlesForWorld(worldId) {
  if (!worldId) return [];
  const map = liveBattlesByWorld.get(worldId);
  if (!map) return [];
  const now = Date.now();
  const out = [];
  for (const b of map.values()) {
    const elapsedSec = Math.max(0, Math.floor((now - b.startedAt) / 1000));
    out.push({
      id: b.id,
      worldId: b.worldId,
      kind: b.kind,
      attackerEmpireCode: b.attackerEmpireCode,
      attackerRegionCode: b.attackerRegionCode,
      attackerName: b.attackerName,
      attackerUserId: b.attackerUserId || null,
      defenderEmpireCode: b.defenderEmpireCode,
      defenderRegionCode: b.defenderRegionCode,
      defenderName: b.defenderName,
      defenderUserId: b.defenderUserId || null,
      targetRegionCode: b.targetRegionCode || b.defenderRegionCode,
      startedAt: b.startedAt,
      elapsedSec,
      progressPct: Math.min(99, Math.max(2, Math.round(b.progressPct || 0))),
      attackerMomentum: Math.round(b.attackerMomentum ?? 50),
      statusText: b.statusText || 'Đang giao tranh biên giới',
    });
  }
  return out.sort((a, b) => b.startedAt - a.startedAt);
}

export function broadcastLiveBattles(worldId) {
  if (!ioRef || !worldId) return;
  ioRef.to(`world:${worldId}`).emit('world:live_battles', {
    worldId,
    liveBattles: getLiveBattlesForWorld(worldId),
  });
}

export function isEmpireBusyInWorld(worldId, empireCode) {
  if (!worldId || !empireCode) return false;
  const map = liveBattlesByWorld.get(worldId);
  if (!map) return false;
  for (const b of map.values()) {
    if (b.attackerEmpireCode === empireCode || b.defenderEmpireCode === empireCode) return true;
  }
  return false;
}

export function isUserInActiveWorldBattle(userId) {
  if (!userId) return false;
  for (const map of liveBattlesByWorld.values()) {
    for (const b of map.values()) {
      if (b.attackerUserId === userId || b.defenderUserId === userId) return true;
    }
  }
  return false;
}

export function registerLiveWorldBattle({
  worldId,
  kind = 'PLAYER_VS_AI',
  attackerEmpireCode,
  attackerRegionCode,
  attackerName,
  attackerUserId = null,
  defenderEmpireCode,
  defenderRegionCode,
  defenderName,
  defenderUserId = null,
  targetRegionCode = null,
  durationMs = null,
  isOfflineHumanDefense = false,
}) {
  if (!worldId || !attackerEmpireCode || !defenderEmpireCode) return null;
  const map = getWorldBattlesMap(worldId);
  // Tránh đăng ký trùng cặp đang đánh
  for (const existing of map.values()) {
    if (
      (existing.attackerEmpireCode === attackerEmpireCode && existing.defenderEmpireCode === defenderEmpireCode)
      || (existing.attackerUserId && attackerUserId && existing.attackerUserId === attackerUserId)
    ) {
      return existing;
    }
  }
  const id = `LB_${crypto.randomUUID().slice(0, 10)}`;
  const battle = {
    id,
    worldId,
    kind,
    attackerEmpireCode,
    attackerRegionCode: attackerRegionCode || attackerEmpireCode,
    attackerName: attackerName || REGION_BY_CODE[attackerEmpireCode]?.name || attackerEmpireCode,
    attackerUserId,
    defenderEmpireCode,
    defenderRegionCode: defenderRegionCode || defenderEmpireCode,
    defenderName: defenderName || REGION_BY_CODE[defenderEmpireCode]?.name || defenderEmpireCode,
    defenderUserId,
    targetRegionCode: targetRegionCode || defenderRegionCode || defenderEmpireCode,
    startedAt: Date.now(),
    durationMs: durationMs || (kind === 'AI_VS_AI' ? (55000 + Math.floor(Math.random() * 40000)) : PLAYER_BATTLE_MAX_MS),
    progressPct: 4,
    attackerMomentum: isOfflineHumanDefense ? 72 : (45 + Math.floor(Math.random() * 14)),
    isOfflineHumanDefense: Boolean(isOfflineHumanDefense),
    statusText: kind === 'PVP'
      ? '⚔️ Trận PvP trực tiếp đang diễn ra'
      : kind === 'PLAYER_VS_AI'
        ? '⚔️ Lãnh chúa đang công thành'
        : '🔥 Giao tranh biên giới đang nổ ra',
  };
  map.set(id, battle);
  broadcastLiveBattles(worldId);
  return battle;
}

export function saveLiveBattleSnapshot(worldId, userId, snapshot) {
  if (!worldId || !snapshot) return null;
  const map = liveBattlesByWorld.get(worldId);
  if (!map) return null;
  for (const b of map.values()) {
    if (userId && (b.attackerUserId === userId || b.defenderUserId === userId)) {
      liveSnapshotsByBattle.set(b.id, { snapshot, updatedAt: Date.now() });
      if (ioRef) {
        ioRef.to(`spectate:${b.id}`).emit('world:spectate:snapshot', {
          worldId,
          battleId: b.id,
          snapshot,
          elapsedSec: Math.max(0, Math.floor((Date.now() - b.startedAt) / 1000)),
        });
      }
      return b.id;
    }
  }
  return null;
}

export function getLiveBattleSnapshot(battleId) {
  if (!battleId) return null;
  return liveSnapshotsByBattle.get(battleId)?.snapshot || null;
}

export function getLiveBattleById(worldId, battleId) {
  if (!worldId || !battleId) return null;
  return liveBattlesByWorld.get(worldId)?.get(battleId) || null;
}

export function clearLiveBattleForEmpires(worldId, empireCodes = [], userId = null) {
  if (!worldId) return;
  const map = liveBattlesByWorld.get(worldId);
  if (!map) return;
  const empSet = new Set((empireCodes || []).filter(Boolean));
  let removed = false;
  for (const [id, b] of map.entries()) {
    if (
      (userId && (b.attackerUserId === userId || b.defenderUserId === userId))
      || (empSet.size && (empSet.has(b.attackerEmpireCode) || empSet.has(b.defenderEmpireCode)))
    ) {
      if (b.kind !== 'AI_VS_AI' || empSet.size >= 2) {
        map.delete(id);
        liveSnapshotsByBattle.delete(id);
        removed = true;
      }
    }
  }
  if (removed) broadcastLiveBattles(worldId);
}

export function handoverPlayerBattleToAi(worldId, userId) {
  if (!userId) return;
  const targets = worldId ? [[worldId, liveBattlesByWorld.get(worldId)]] : Array.from(liveBattlesByWorld.entries());
  for (const [wid, map] of targets) {
    if (!map) continue;
    let changed = false;
    for (const [, b] of map.entries()) {
      if (b.attackerUserId === userId || b.defenderUserId === userId) {
        const userWasAttacker = b.attackerUserId === userId;
        b.kind = 'AI_VS_AI';
        b.attackerUserId = null;
        b.defenderUserId = null;
        b.isOfflineHumanDefense = true;
        // Phe có người chơi rời trận sẽ yếu thế hơn phe đối thủ (Bot Thủ Thành yếu) để có hệ quả thực tế!
        b.attackerMomentum = userWasAttacker ? 30 : 74;
        b.durationMs = Math.max(40000, Math.min(75000, (Date.now() - b.startedAt) + 45000));
        b.statusText = '🤖 Chủ tướng rời trận — Bot đang đánh tiếp tới hồi kết!';
        changed = true;
      }
    }
    if (changed) broadcastLiveBattles(wid);
  }
}

export function clearLiveBattlesForUser(userId) {
  handoverPlayerBattleToAi(null, userId);
}

async function resolveSimulatedAiBattle(battle) {
  try {
    const attWinChance = Math.max(0.18, Math.min(0.88, (battle.attackerMomentum || 50) / 100));
    const roll = Math.random();
    const attWon = roll < attWinChance;
    // Khi đánh người chơi offline hoặc vào giai đoạn Chung Kết (<=4 thế lực): tăng mạnh tỉ lệ chiếm trọn để phân thắng bại thật sự, không lặp 3 vùng mãi!
    const outcomeRoll = Math.random();
    const isEndgame = Boolean(battle.isEndgame);
    const fullThreshold = battle.isOfflineHumanDefense ? 0.78 : (isEndgame ? 0.80 : 0.68);
    const partialThreshold = battle.isOfflineHumanDefense ? 0.93 : (isEndgame ? 0.95 : 0.89);
    const outcome = outcomeRoll < fullThreshold ? 'FULL_CONQUEST' : outcomeRoll < partialThreshold ? 'PARTIAL_CONQUEST' : 'DRAW';
    const winnerEmp = outcome === 'DRAW' ? null : (attWon ? battle.attackerEmpireCode : battle.defenderEmpireCode);

    const payload = {
      gameType: 'CONQUEST',
      mode: 'WORLD_SIM',
      outcome,
      winnerEmpireCode: winnerEmp,
      participants: [
        {
          regionCode: battle.attackerRegionCode,
          empireCode: battle.attackerEmpireCode,
          displayName: battle.attackerName,
          teamId: 'FFA',
          isAi: true,
          won: outcome !== 'DRAW' && attWon,
          citiesHeld: attWon ? 4 : 2,
          troopsKilled: 320 + Math.floor(Math.random() * 580),
          citiesCaptured: attWon ? (outcome === 'FULL_CONQUEST' ? 3 : 1) : 1,
        },
        {
          regionCode: battle.targetRegionCode || battle.defenderRegionCode,
          empireCode: battle.defenderEmpireCode,
          displayName: battle.defenderName,
          teamId: 'FFA',
          isAi: true,
          won: outcome !== 'DRAW' && !attWon,
          citiesHeld: attWon ? 1 : 4,
          troopsKilled: 280 + Math.floor(Math.random() * 520),
          citiesCaptured: !attWon ? (outcome === 'FULL_CONQUEST' ? 3 : 1) : 1,
        },
      ],
    };

    const result = await recordWorldBattle(battle.worldId, payload, {
      isAiDefense: Boolean(battle.isOfflineHumanDefense),
    });

    if (ioRef && result?.world?.id) {
      ioRef.to(`world:${result.world.id}`).emit('world:updated', {
        worldId: result.world.id,
        world: result.world,
        season: result.season,
        empires: result.empires,
        seats: result.seats,
        changedRegions: result.changedRegions || [],
        newlyEliminated: result.newlyEliminated || [],
      });
      if (result.unifiedNow && result.championInfo) {
        ioRef.to(`world:${result.world.id}`).emit('world:unified', {
          worldId: result.world.id,
          champion: result.championInfo,
        });
      }
      for (const el of result.newlyEliminated || []) {
        ioRef.to(`user:${el.userId}`).emit('world:eliminated', {
          worldId: result.world.id,
          worldNumber: result.world.worldNumber,
          worldName: result.world.name,
          placement: el.placement,
        });
      }
    }
  } catch (err) {
    // Bỏ qua nếu biên giới đã thay đổi trong lúc đánh
    if (err?.message && !err.message.includes('vượt biên')) {
      console.warn('[WORLD SIM RESOLVE]', err.message);
    }
  }
}

async function tickSingleWorld(worldId) {
  const detail = await getWorldDetail(worldId, null, { includeInternal: true });
  if (!detail?.world || detail.world.status !== 'ACTIVE') {
    liveBattlesByWorld.delete(worldId);
    watchedWorlds.delete(worldId);
    return;
  }
  // Đấu Luyện (SOLO_BOT) là phòng luyện tập cá nhân -> không tự chạy chiến tranh AI ngầm
  if (detail.world.mode === 'SOLO_BOT') return;
  // Phòng Bạn Bè chưa bấm "Ghép Đủ 22" -> chưa kích hoạt bot tự đánh ngầm
  if (detail.world.mode === 'FRIENDS_PRIVATE' && !detail.season?.opponentsFilled) return;

  const map = getWorldBattlesMap(worldId);
  const now = Date.now();
  let changed = false;

  // 1. Cập nhật tiến độ các trận đang diễn ra
  for (const [id, b] of Array.from(map.entries())) {
    const elapsed = now - b.startedAt;
    if (b.kind === 'AI_VS_AI') {
      b.progressPct = Math.min(100, Math.round((elapsed / Math.max(10000, b.durationMs)) * 100));
      b.attackerMomentum = Math.max(18, Math.min(82, b.attackerMomentum + Math.floor(Math.random() * 13) - 6));
      if (b.progressPct >= 75) b.statusText = '🔥 Tổng công kích thành cuối!';
      else if (b.progressPct >= 40) b.statusText = '⚔️ Giao tranh ác liệt giữa biên giới';
      changed = true;
      if (b.progressPct >= 100) {
        map.delete(id);
        await resolveSimulatedAiBattle(b);
      }
    } else if (elapsed > PLAYER_BATTLE_MAX_MS) {
      map.delete(id);
      changed = true;
    } else {
      b.progressPct = Math.min(95, Math.max(8, Math.round((elapsed / 360000) * 100)));
      changed = true;
    }
  }

  // 2. Duy trì 3–4 trận giao tranh biên giới sống động giữa các thế lực trong Map
  const activeEmpires = (detail.empires || []).filter((e) => e.weightedRegions > 0.05);
  const seatByRegion = new Map((detail.seats || []).map((s) => [s.regionCode, s]));
  const aiBattleCount = Array.from(map.values()).filter((b) => b.kind === 'AI_VS_AI').length;
  const targetConcurrentAi = Math.min(4, Math.max(1, Math.floor(activeEmpires.length / 4)));

  if (aiBattleCount < targetConcurrentAi && activeEmpires.length >= 2) {
    const shuffled = [...activeEmpires].sort(() => Math.random() - 0.5);
    let spawned = 0;
    for (const att of shuffled) {
      if (aiBattleCount + spawned >= targetConcurrentAi) break;
      const attSeat = seatByRegion.get(att.empireCode);
      // Không tự dùng người chơi thật làm bên chủ động đi tấn công
      if (attSeat && !attSeat._isBotInternal) continue;
      if (isEmpireBusyInWorld(worldId, att.empireCode)) continue;

      const frontier = getEmpireFrontierTargets(detail.season, att.empireCode);
      const validTargets = (frontier?.targets || []).filter((tg) => {
        const defEmp = tg.defenderEmpireCode || resolveControllingEmpire(detail.season, tg.regionCode);
        if (!defEmp || defEmp === att.empireCode) return false;
        if (isEmpireBusyInWorld(worldId, defEmp)) return false;
        const defSeat = seatByRegion.get(defEmp);
        if (defSeat?.shieldRemainingSec > 0) return false;
        // TUYỆT ĐỐI không đánh phe đang có người chơi thật trong bất kỳ trận đấu nào (đang đánh vùng khác thì không thể bị đánh cùng lúc!)
        if (defSeat && !defSeat._isBotInternal) {
          if (isUserInActiveWorldBattle(defSeat.userId)) return false;
          const defSockets = ioRef?.sockets?.adapter?.rooms?.get(`user:${defSeat.userId}`);
          if (defSockets && defSockets.size > 0) return false;
        }
        return true;
      });

      if (!validTargets.length) continue;
      // 1. Nếu có người chơi thật đang Offline & hết khiên ở sát biên giới -> ưu tiên nắm thời cơ (55%)
      const offlineHumanTargets = validTargets.filter((tg) => {
        const defEmp = tg.defenderEmpireCode || resolveControllingEmpire(detail.season, tg.regionCode);
        const ds = seatByRegion.get(defEmp);
        return ds && !ds._isBotInternal;
      });
      // 2. Đánh giống người thật: ưu tiên đánh láng giềng yếu hơn hoặc vùng đang bị chia cắt để mở rộng nhanh, tránh đánh dàn trải 3 vùng mãi không dứt
      const attRegions = Number(att.weightedRegions || 1);
      const isEndgame = activeEmpires.length <= 4;
      const scoredTargets = validTargets.map((tg) => {
        const dEmp = tg.defenderEmpireCode || resolveControllingEmpire(detail.season, tg.regionCode);
        const dObj = activeEmpires.find((e) => e.empireCode === dEmp);
        const dRegions = Number(dObj?.weightedRegions || 1);
        const terr = detail.season?.territories?.[tg.regionCode];
        const isSplit = Boolean(terr?.shares?.length > 1);
        let weight = 10;
        if (dRegions < attRegions) weight += 12; // Ưu tiên nuốt phe yếu hơn như người chơi thật
        if (isSplit) weight += 10; // Ưu tiên dứt điểm vùng đang tranh chấp
        if (isEndgame && dRegions <= 3) weight += 16; // Chung kết: tập trung loại dứt điểm phe sắp thua
        return { tg, weight };
      });
      const pickWeighted = () => {
        const totalW = scoredTargets.reduce((s, x) => s + x.weight, 0);
        let r = Math.random() * totalW;
        for (const item of scoredTargets) {
          r -= item.weight;
          if (r <= 0) return item.tg;
        }
        return scoredTargets[0].tg;
      };

      const chosen = (offlineHumanTargets.length && Math.random() < 0.55)
        ? offlineHumanTargets[Math.floor(Math.random() * offlineHumanTargets.length)]
        : pickWeighted();
      const defEmp = chosen.defenderEmpireCode || resolveControllingEmpire(detail.season, chosen.regionCode);
      const defSeat = seatByRegion.get(defEmp);
      const isOfflineRealHuman = Boolean(defSeat && !defSeat._isBotInternal);

      const defEmpireObj = activeEmpires.find((e) => e.empireCode === defEmp);
      const defRegions = Number(defEmpireObj?.weightedRegions || 1);
      // Chênh lệch thực lực thực tế (đế chế mạnh hơn có lợi thế tiến công tự nhiên, không bị kẹt 50/50 mãi)
      const powerDelta = Math.max(-16, Math.min(18, Math.round((attRegions - defRegions) * 3)));
      // Liên Minh Thảo Phạt Bá Chủ CHỈ kích hoạt ở giai đoạn giữa trận (>= 5 thế lực còn sống) khi Bá Chủ >= 8 vùng và áp đảo kẻ đánh >= 3 vùng
      // Khi vào Chung Kết (<= 4 thế lực), bỏ cơ chế kéo lùi để thế lực mạnh thật sự bứt phá Thống Nhất 22/22!
      const isAntiHegemonCoalition = Boolean(
        !isOfflineRealHuman
        && !isEndgame
        && defRegions >= 8
        && (defRegions - attRegions) >= 3,
      );

      const liveB = registerLiveWorldBattle({
        worldId,
        kind: 'AI_VS_AI',
        attackerEmpireCode: att.empireCode,
        attackerRegionCode: att.empireCode,
        attackerName: attSeat?.displayName || REGION_BY_CODE[att.empireCode]?.name || att.empireCode,
        defenderEmpireCode: defEmp,
        defenderRegionCode: chosen.regionCode,
        defenderName: defSeat?.displayName || REGION_BY_CODE[defEmp]?.name || defEmp,
        targetRegionCode: chosen.regionCode,
        isOfflineHumanDefense: isOfflineRealHuman,
        durationMs: isEndgame ? (38000 + Math.floor(Math.random() * 26000)) : null,
      });
      if (liveB) {
        liveB.isEndgame = isEndgame;
        if (!isOfflineRealHuman) {
          liveB.attackerMomentum = Math.max(26, Math.min(78, (liveB.attackerMomentum || 50) + powerDelta));
        }
        if (isAntiHegemonCoalition) {
          liveB.attackerMomentum = Math.min(72, (liveB.attackerMomentum || 50) + 10);
          liveB.statusText = '🤝 Liên Minh Chư Hầu đang thảo phạt Bá Chủ!';
        } else if (isEndgame) {
          liveB.statusText = '👑 Quyết Chiến Chung Kết — Tranh Quyền Thống Nhất!';
        }
      }
      spawned += 1;
      changed = true;
    }
  }

  // 3. Thỉnh thoảng (mỗi ~85s+) một thế lực láng giềng gửi Chiến Thư 60s thách đấu người chơi thật đang Online (nếu họ đang rảnh!)
  if (ioRef && botInvasionHandler) {
    const humanSeats = (detail.seats || []).filter((s) => !s._isBotInternal && s.status === 'ACTIVE' && s.shieldRemainingSec <= 0);
    for (const hSeat of humanSeats) {
      const userSockets = ioRef.sockets.adapter.rooms.get(`user:${hSeat.userId}`);
      if (!userSockets || userSockets.size === 0) continue;
      // Chỉ mời đấu khi người chơi đang mở đúng phòng Chiến Khu này (tránh làm phiền lúc đang ở Sảnh/Chiến Dịch)
      const worldRoom = ioRef.sockets.adapter.rooms.get(`world:${worldId}`);
      let inWorldRoom = false;
      if (worldRoom) {
        for (const sid of userSockets) {
          if (worldRoom.has(sid)) { inWorldRoom = true; break; }
        }
      }
      if (!inWorldRoom) continue;
      if (isUserInActiveWorldBattle(hSeat.userId) || isEmpireBusyInWorld(worldId, hSeat.regionCode)) continue;
      const nextOk = botInvasionCooldown.get(hSeat.userId) || 0;
      if (now < nextOk) continue;

      // Xác suất nhẹ mỗi tick (~28%) để nhịp tự nhiên, không dồn dập máy móc
      if (Math.random() > 0.28) continue;

      const myFrontier = getEmpireFrontierTargets(detail.season, hSeat.regionCode);
      const rivalCandidates = (myFrontier?.targets || []).filter((tg) => {
        const rivEmp = tg.defenderEmpireCode;
        if (!rivEmp || rivEmp === hSeat.regionCode) return false;
        if (isEmpireBusyInWorld(worldId, rivEmp)) return false;
        const rSeat = seatByRegion.get(rivEmp);
        return !rSeat || rSeat._isBotInternal;
      });
      if (!rivalCandidates.length) continue;

      const invader = rivalCandidates[Math.floor(Math.random() * rivalCandidates.length)];
      const invaderSeat = seatByRegion.get(invader.defenderEmpireCode) || null;
      botInvasionCooldown.set(hSeat.userId, now + BOT_INVASION_COOLDOWN_MS + Math.floor(Math.random() * 45000));

      botInvasionHandler({
        world: detail.world,
        attackerEmpireCode: invader.defenderEmpireCode,
        attackerRegionCode: invader.regionCode,
        attackerName: invaderSeat?.displayName || REGION_BY_CODE[invader.defenderEmpireCode]?.name || invader.defenderEmpireCode,
        attackerRankIcon: invaderSeat?.rankIcon || '⚔️',
        defenderSeat: hSeat,
        targetRegionCode: invader.viaRegionCode || hSeat.regionCode,
      });
    }
  }

  if (changed) {
    broadcastLiveBattles(worldId);
  }
}

export async function tickLivingWorlds() {
  if (isTickingLivingWorlds) return { skipped: true };
  isTickingLivingWorlds = true;
  let processed = 0;
  try {
    const now = Date.now();
    for (const [worldId, meta] of Array.from(watchedWorlds.entries())) {
      if (now - meta.lastActivityMs > WATCH_TTL_MS) {
        watchedWorlds.delete(worldId);
        continue;
      }
      try {
        await tickSingleWorld(worldId);
        processed += 1;
      } catch (err) {
        console.warn('[WORLD SIM SINGLE]', worldId, err?.message || err);
      }
    }
    if (now - lastSimMemorySweepMs >= 5 * 60 * 1000) {
      lastSimMemorySweepMs = now;
      sweepWorldSimulatorMemory(now);
    }
    return { skipped: false, processed };
  } finally {
    isTickingLivingWorlds = false;
  }
}
