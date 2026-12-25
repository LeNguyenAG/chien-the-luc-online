import crypto from 'node:crypto';
import pool from '../config/db.js';
import {
  ALL_REGION_CODES,
  REGION_BY_CODE,
  applySeasonBattleResult,
  computeSeasonEmpires,
  createFreshSeason,
  isRegionFullyOwnedBy,
  resolveControllingEmpire,
  validateSeasonMatchup,
} from '../../../src/offline/season.rules.js';
import { getRankTier } from '../../../src/data/rank.data.js';
import { FLAG_PRESET_BY_ID, getDeterministicFlagForEmpire } from '../../../src/data/flagPresets.js';

export const SKILL_BRACKETS = Object.freeze([
  { code: 'TAN_THU', name: 'Tân Thủ', icon: '🌱', color: '#7ee0a0', min: 0, max: 139, desc: 'Tài khoản mới & rank Sắt–Đồng' },
  { code: 'CHU_HAU', name: 'Chư Hầu', icon: '⚔️', color: '#7cc4ff', min: 140, max: 349, desc: 'Lãnh chúa trung cấp · rank Bạc–Vàng' },
  { code: 'DANH_TUONG', name: 'Danh Tướng', icon: '🔥', color: '#f5b855', min: 350, max: 649, desc: 'Cao thủ giàu kinh nghiệm · rank Bạch Kim–Kim Cương' },
  { code: 'BA_CHU', name: 'Bá Chủ', icon: '👑', color: '#ff7b7b', min: 650, max: 99999, desc: 'Đỉnh cao thiên hạ · Chiến Thần & Hoàng Đế' },
]);

const OFFLINE_SHIELD_MINUTES = 6; // Khiên 6 phút sau mỗi lần thua lúc offline: tránh bị hội đồng trong 1 phút nhưng out 20-30p vẫn bị đánh mất đất thực tế!
const MAX_EMPIRE_FOR_NEWCOMER = 8; // Nếu 1 đế chế đã chiếm > 8 vùng trong Map công khai -> tự chia Map # mới để người mới vào luôn công bằng!

export function getBracketForPower(power = 0) {
  const p = Math.max(0, Number(power) || 0);
  return SKILL_BRACKETS.find((b) => p >= b.min && p <= b.max) || SKILL_BRACKETS[0];
}

export function getBracketByCode(code) {
  return SKILL_BRACKETS.find((b) => b.code === code) || {
    code: 'OPEN',
    name: 'Tự Do',
    icon: '🗺️',
    color: '#e6c57a',
    min: 0,
    max: 99999,
    desc: 'Chiến khu mở',
  };
}

function parseJsonSafe(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * Tính điểm trình độ công bằng dựa trên: Rank hiện tại + Tuổi tài khoản + Tiến độ Chiến dịch + Thành tích thắng.
 */
export async function computeUserSkillProfile(userId) {
  const [[userRow]] = await pool.query(
    'SELECT id, username, display_name, avatar_url, created_at, is_online FROM users WHERE id = ? LIMIT 1',
    [userId],
  );
  if (!userRow) return null;

  const [[rankRow]] = await pool.query(
    'SELECT rank_tier, rank_tier_index, rank_stars, rank_points, peak_rank FROM user_ranks WHERE user_id = ? LIMIT 1',
    [userId],
  );
  const [[campRow]] = await pool.query(
    'SELECT unlocked_chapters, cleared_stages FROM player_campaign WHERE user_id = ? LIMIT 1',
    [userId],
  );
  const [[histRow]] = await pool.query(
    `SELECT COUNT(*) AS matches, COALESCE(SUM(CASE WHEN result = 'win' THEN 1 ELSE 0 END), 0) AS wins
     FROM match_history WHERE user_id = ?`,
    [userId],
  );

  const tier = getRankTier(rankRow?.rank_tier || 'SAT');
  const rankStars = Math.max(0, Number(rankRow?.rank_stars || 0));
  const clearedArr = parseJsonSafe(campRow?.cleared_stages, []);
  const clearedCount = Array.isArray(clearedArr) ? clearedArr.length : 0;
  const createdMs = userRow.created_at ? new Date(userRow.created_at).getTime() : Date.now();
  const accountAgeDays = Math.max(0, Math.floor((Date.now() - createdMs) / (24 * 3600 * 1000)));
  const totalMatches = Number(histRow?.matches || 0);
  const totalWins = Number(histRow?.wins || 0);
  const winRateBonus = totalMatches >= 5 ? Math.round((totalWins / totalMatches) * 50) : 0;

  const skillPower = Math.round(
    tier.index * 125
    + rankStars * 16
    + Math.min(80, accountAgeDays * 2)
    + Math.min(120, clearedCount * 5)
    + winRateBonus,
  );
  const bracket = getBracketForPower(skillPower);

  return {
    userId: userRow.id,
    username: userRow.username,
    displayName: userRow.display_name,
    avatarUrl: userRow.avatar_url || null,
    isOnline: Boolean(userRow.is_online),
    accountAgeDays,
    rankTier: tier.code,
    rankName: tier.name,
    rankIcon: tier.icon,
    rankColor: tier.color,
    rankStars,
    clearedStages: clearedCount,
    skillPower,
    bracket,
  };
}

function makeWorldInviteCode(worldNumber) {
  const rnd = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CK${String(worldNumber).padStart(2, '0')}${rnd}`;
}

function serializeSeatRow(r, { hideBotFlag = false } = {}) {
  const tier = getRankTier(r.rank_tier || 'SAT');
  const shieldMs = r.shield_until ? new Date(r.shield_until).getTime() - Date.now() : 0;
  const isBot = Boolean(r.is_bot);
  return {
    worldId: r.world_id,
    regionCode: r.region_code,
    regionName: REGION_BY_CODE[r.region_code]?.name || r.region_code,
    regionShort: REGION_BY_CODE[r.region_code]?.short || r.region_code,
    userId: r.user_id,
    displayName: r.display_name || r.user_display_name || 'Lãnh Chúa',
    username: r.username || '',
    avatarUrl: r.avatar_url || null,
    isOnline: Boolean(r.is_online),
    ...(hideBotFlag ? {} : { isBot }),
    _isBotInternal: isBot,
    skillPower: Number(r.skill_power || 100),
    rankTier: tier.code,
    rankName: tier.name,
    rankIcon: tier.icon,
    rankColor: tier.color,
    status: r.status || 'ACTIVE',
    wins: Number(r.wins || 0),
    losses: Number(r.losses || 0),
    draws: Number(r.draws || 0),
    troopsKilled: Number(r.troops_killed || 0),
    citiesCaptured: Number(r.cities_captured || 0),
    maxRegionsHeld: Number(r.max_regions_held || 1),
    shieldUntil: r.shield_until || null,
    shieldRemainingSec: shieldMs > 0 ? Math.ceil(shieldMs / 1000) : 0,
    joinedAt: r.joined_at || null,
    eliminatedAt: r.eliminated_at || null,
  };
}

function serializeTrophyRow(r) {
  const honors = parseJsonSafe(r.honors_json, []);
  return {
    id: Number(r.id),
    userId: r.user_id,
    worldId: r.world_id,
    worldNumber: Number(r.world_number || 1),
    seasonNumber: Number(r.season_number || 1),
    worldName: r.world_name,
    worldMode: r.world_mode || 'PUBLIC_MATCH',
    placement: Number(r.placement || 1),
    titleBadge: r.title_badge,
    titleTier: r.title_tier || 'BRONZE',
    homeRegion: r.home_region,
    homeRegionName: REGION_BY_CODE[r.home_region]?.name || r.home_region,
    regionsPeak: Number(r.regions_peak || 1),
    wins: Number(r.wins || 0),
    losses: Number(r.losses || 0),
    troopsKilled: Number(r.troops_killed || 0),
    durationHours: Number(r.duration_hours || 0),
    honors: Array.isArray(honors) ? honors : [],
    awardedAt: r.awarded_at || null,
  };
}

function buildSeatOverlayOnSeason(season, seats = []) {
  const seatByRegion = {};
  const worldFlags = { ...(season?.worldFlags || {}) };
  // Ghi nhận các mẫu cờ người chơi đã tự chọn để các AI còn lại tuyệt đối không trùng cờ!
  const usedPresetIds = new Set();
  for (const fl of Object.values(worldFlags)) {
    if (fl?.presetId) usedPresetIds.add(fl.presetId);
  }
  for (const s of seats) {
    seatByRegion[s.regionCode] = {
      userId: s.userId,
      displayName: s.displayName,
      rankTier: s.rankTier,
      rankIcon: s.rankIcon,
      isOnline: s.isOnline,
      status: s.status,
      shieldRemainingSec: s.shieldRemainingSec,
    };
    if (!worldFlags[s.regionCode]) {
      worldFlags[s.regionCode] = getDeterministicFlagForEmpire(s.regionCode, s.userId || s.displayName || s.regionCode, usedPresetIds);
    }
  }
  // Đảm bảo 100% 22 vùng (kể cả vùng Bot chưa có ghế) đều có cờ hiệu riêng, 0 trùng lặp!
  for (const code of ALL_REGION_CODES) {
    if (!worldFlags[code]) {
      worldFlags[code] = getDeterministicFlagForEmpire(code, `nat-${code}`, usedPresetIds);
    }
  }
  return {
    ...season,
    worldSeats: seatByRegion,
    worldFlags,
  };
}

function findAvailableBotRegions(season, seats = []) {
  // Vùng trống hoặc vùng đang do tài khoản Bot ngụy trang trấn giữ (còn nguyên vẹn) đều có thể giao cho người chơi thật mới ghép vào!
  const takenByRealHuman = new Set(seats.filter((s) => !s._isBotInternal).map((s) => s.regionCode));
  const open = [];
  for (const code of ALL_REGION_CODES) {
    if (takenByRealHuman.has(code)) continue;
    if (isRegionFullyOwnedBy(season, code, code)) {
      open.push(code);
    }
  }
  return open;
}

/**
 * Điền các tài khoản Bot giả người thật (có tên, rank, lịch sử thật từ users.is_bot = 1)
 * vào toàn bộ các vùng còn lại của Chiến Khu Công Khai để bản đồ 22 vùng sống động như 22 người chơi thật!
 */
async function populateDisguisedBotsForWorld(worldId, bracket, takenRegions = []) {
  const takenSet = new Set(takenRegions);
  const openRegions = ALL_REGION_CODES.filter((c) => !takenSet.has(c));
  if (!openRegions.length) return;

  const targetPower = Math.round(((bracket?.min || 0) + Math.min(900, bracket?.max || 350)) / 2);
  const [botRows] = await pool.query(
    `SELECT u.id, u.display_name, u.is_online,
            COALESCE(r.rank_tier, 'SAT') AS rank_tier,
            COALESCE(r.rank_tier_index, 0) AS rank_tier_index,
            COALESCE(r.rank_stars, 1) AS rank_stars
     FROM users u
     LEFT JOIN user_ranks r ON r.user_id = u.id
     WHERE u.is_bot = 1 AND u.is_active = 1
     ORDER BY ABS((COALESCE(r.rank_tier_index, 0) * 125 + COALESCE(r.rank_stars, 0) * 16) - ?) ASC, RAND()
     LIMIT ?`,
    [targetPower, openRegions.length],
  );

  // Xáo trộn nhẹ danh sách vùng để mỗi Map # phân bổ lãnh chúa khác nhau
  const shuffledRegions = [...openRegions].sort(() => Math.random() - 0.5);
  for (let i = 0; i < Math.min(botRows.length, shuffledRegions.length); i += 1) {
    const bot = botRows[i];
    const reg = shuffledRegions[i];
    const botPower = Math.max(40, Number(bot.rank_tier_index || 0) * 125 + Number(bot.rank_stars || 0) * 16 + 45);
    await pool.query(
      `INSERT IGNORE INTO season_world_seats
       (world_id, region_code, user_id, display_name, skill_power, rank_tier, status, max_regions_held)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', 1)`,
      [worldId, reg, bot.id, bot.display_name, botPower, bot.rank_tier || 'SAT'],
    );
  }
}

function pickBestSpawnRegion(openCodes = [], seats = [], preferredRegion = null) {
  if (!openCodes.length) return null;
  if (preferredRegion && openCodes.includes(preferredRegion)) return preferredRegion;
  const humanCodes = new Set(seats.filter((s) => s.status === 'ACTIVE').map((s) => s.regionCode));
  // Ưu tiên vùng không giáp sát ngay bên cạnh quá nhiều người thật để khởi đầu công bằng, sau đó bốc ngẫu nhiên
  const scored = openCodes.map((code) => {
    const nbs = REGION_BY_CODE[code]?.neighbors || [];
    const humanNeighbors = nbs.filter((n) => humanCodes.has(n)).length;
    return { code, humanNeighbors, rnd: Math.random() };
  });
  scored.sort((a, b) => a.humanNeighbors - b.humanNeighbors || a.rnd - b.rnd);
  const bestTier = scored[0].humanNeighbors;
  const poolTop = scored.filter((x) => x.humanNeighbors === bestTier);
  return poolTop[Math.floor(Math.random() * poolTop.length)].code;
}

async function allocateNextWorldNumber() {
  const [[row]] = await pool.query('SELECT COALESCE(MAX(world_number), 0) AS max_num FROM season_worlds');
  return Number(row?.max_num || 0) + 1;
}

export async function getWorldDetail(worldId, currentUserId = null, { includeInternal = false } = {}) {
  const [[w]] = await pool.query('SELECT * FROM season_worlds WHERE id = ? LIMIT 1', [worldId]);
  if (!w) return null;

  const [seatRows] = await pool.query(
    `SELECT s.*, u.username, u.display_name AS user_display_name, u.avatar_url, u.is_online, u.is_bot
     FROM season_world_seats s
     LEFT JOIN users u ON u.id = s.user_id
     WHERE s.world_id = ?
     ORDER BY s.status ASC, s.max_regions_held DESC, s.wins DESC`,
    [worldId],
  );
  const isDisguisedPublic = w.mode === 'PUBLIC_MATCH' || Boolean(parseJsonSafe(w.state_json, null)?.opponentsFilled);
  const rawSeats = seatRows.map((r) => serializeSeatRow(r, { hideBotFlag: isDisguisedPublic && !includeInternal }));
  const seats = includeInternal
    ? rawSeats
    : rawSeats.map(({ _isBotInternal, ...pub }) => pub);
  const rawSeason = parseJsonSafe(w.state_json, createFreshSeason(w.season_number || 1));
  const season = buildSeatOverlayOnSeason({
    ...rawSeason,
    worldId: w.id,
    worldNumber: Number(w.world_number),
    worldName: w.name,
    worldMode: w.mode,
    skillBracket: w.skill_bracket,
    inviteCode: w.invite_code,
    seasonNumber: Number(w.season_number || rawSeason.seasonNumber || 1),
  }, seats);

  const empires = computeSeasonEmpires(season).map((emp) => {
    const seat = seats.find((s) => s.regionCode === emp.empireCode) || null;
    return {
      ...emp,
      lordUserId: seat?.userId || null,
      lordName: seat?.displayName || null,
      lordRankIcon: seat?.rankIcon || null,
      lordIsOnline: Boolean(seat?.isOnline),
      lordStatus: seat?.status || 'BOT',
      shieldRemainingSec: seat?.shieldRemainingSec || 0,
      isBotLord: isDisguisedPublic ? false : !seat,
    };
  });

  const mySeat = currentUserId ? (seats.find((s) => s.userId === currentUserId) || null) : null;
  const openBotRegions = findAvailableBotRegions(season, rawSeats);
  const bracket = getBracketByCode(w.skill_bracket);
  const activeLordCount = seats.filter((s) => s.status === 'ACTIVE').length;
  const activeEmpireCodeSet = new Set(empires.map((e) => e.empireCode));
  const seatByCode = new Map(seats.map((s) => [s.regionCode, s]));
  const eliminatedRegions = ALL_REGION_CODES
    .filter((code) => !activeEmpireCodeSet.has(code))
    .map((code) => {
      const seat = seatByCode.get(code) || null;
      const terr = season.territories?.[code] || null;
      const conqueredByCode = terr?.dominantEmpireCode || terr?.shares?.[0]?.empireCode || null;
      const conqueredBySeat = conqueredByCode ? (seatByCode.get(conqueredByCode) || null) : null;
      return {
        regionCode: code,
        regionName: REGION_BY_CODE[code]?.name || code,
        lordName: seat?.displayName || null,
        eliminatedAt: seat?.eliminatedAt || terr?.lastBattleAt || null,
        conqueredByCode,
        conqueredByLordName: conqueredBySeat?.displayName || null,
      };
    });
  const worldEvents = Array.isArray(season.worldEvents) ? season.worldEvents : [];

  return {
    world: {
      id: w.id,
      worldNumber: Number(w.world_number),
      seasonNumber: Number(w.season_number || 1),
      name: w.name,
      mode: w.mode,
      skillBracket: w.skill_bracket,
      bracket,
      status: w.status,
      hostUserId: w.host_user_id,
      inviteCode: w.invite_code,
      championUserId: w.champion_user_id,
      championName: w.champion_name,
      championRegion: w.champion_region,
      championRegionName: w.champion_region ? (REGION_BY_CODE[w.champion_region]?.name || w.champion_region) : null,
      humanCount: seats.length,
      activeHumanCount: activeLordCount,
      botRegionsOpen: openBotRegions.length,
      maxSeats: ALL_REGION_CODES.length,
      startedAt: w.started_at,
      unifiedAt: w.unified_at,
      updatedAt: w.updated_at,
      topEmpire: empires[0] || null,
      eliminatedRegions,
      eliminatedCount: eliminatedRegions.length,
      worldEvents: worldEvents.slice(0, 30),
    },
    season,
    empires,
    seats,
    mySeat,
    openBotRegions,
    eliminatedRegions,
    worldEvents: worldEvents.slice(0, 30),
  };
}

export async function createSeasonWorld(userId, {
  mode = 'PUBLIC_MATCH',
  name = '',
  preferredRegion = null,
  skillBracket = null,
  seasonNumber = 1,
} = {}) {
  const skill = await computeUserSkillProfile(userId);
  if (!skill) throw new Error('Không tìm thấy hồ sơ người chơi.');

  const validMode = ['PUBLIC_MATCH', 'FRIENDS_PRIVATE', 'SOLO_BOT'].includes(mode) ? mode : 'PUBLIC_MATCH';

  // CHỐNG SPAM PHÒNG NGHIÊM NGẶT: Mỗi tài khoản chỉ được có DUY NHẤT 1 Chiến Khu đang hoạt động cho MỖI chế độ (tối đa 3 phòng khác loại!)
  const [existingSameMode] = await pool.query(
    `SELECT w.id, w.world_number
     FROM season_world_seats s
     JOIN season_worlds w ON w.id = s.world_id
     WHERE s.user_id = ? AND s.status = 'ACTIVE' AND w.status = 'ACTIVE' AND w.mode = ?
     LIMIT 1`,
    [userId, validMode],
  );
  if (existingSameMode.length) {
    // Trả luôn Chiến Khu đang hoạt động của chế độ đó thay vì tạo spam phòng mới!
    return getWorldDetail(existingSameMode[0].id, userId);
  }

  const worldNumber = await allocateNextWorldNumber();
  const bracket = validMode === 'PUBLIC_MATCH'
    ? (skillBracket ? getBracketByCode(skillBracket) : skill.bracket)
    : getBracketByCode('OPEN');

  const defaultName = validMode === 'PUBLIC_MATCH'
    ? `Chiến Khu #${String(worldNumber).padStart(2, '0')} · Mùa ${seasonNumber} (${bracket.name})`
    : validMode === 'FRIENDS_PRIVATE'
      ? `Chiến Khu Bạn Bè #${String(worldNumber).padStart(2, '0')} (${skill.displayName})`
      : `Đấu Luyện #${String(worldNumber).padStart(2, '0')} (${skill.displayName})`;
  const finalName = String(name || defaultName).trim().slice(0, 120) || defaultName;
  const worldId = crypto.randomUUID();
  const inviteCode = makeWorldInviteCode(worldNumber);
  const freshSeason = createFreshSeason(seasonNumber, []);
  freshSeason.seasonName = `Mùa ${seasonNumber} · Map #${String(worldNumber).padStart(2, '0')}`;
  freshSeason.opponentsFilled = validMode === 'PUBLIC_MATCH';

  await pool.query(
    `INSERT INTO season_worlds
     (id, world_number, season_number, name, mode, skill_bracket, min_power, max_power, status, host_user_id, invite_code, state_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
    [
      worldId,
      worldNumber,
      seasonNumber,
      finalName,
      validMode,
      bracket.code,
      bracket.min || 0,
      bracket.max || 99999,
      userId,
      inviteCode,
      JSON.stringify(freshSeason),
    ],
  );

  // Tranh Bá & Phòng Bạn Bè: RANDOM vùng đất ngẫu nhiên công bằng! Chỉ Đấu Luyện (SOLO_BOT) mới cho tự chọn vùng khởi đầu!
  const openCodes = [...ALL_REGION_CODES];
  const allowCustomStart = validMode === 'SOLO_BOT';
  const assignedRegion = pickBestSpawnRegion(
    openCodes,
    [],
    allowCustomStart && preferredRegion && ALL_REGION_CODES.includes(preferredRegion) ? preferredRegion : null,
  );

  await pool.query(
    `INSERT INTO season_world_seats
     (world_id, region_code, user_id, display_name, skill_power, rank_tier, status, max_regions_held)
     VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', 1)`,
    [worldId, assignedRegion, userId, skill.displayName, skill.skillPower, skill.rankTier],
  );

  // Trong Chiến Khu Công Khai: tự động điền 21 tài khoản Bot giả người thật (có tên, rank, lịch sử thật) vào 21 vùng còn lại!
  if (validMode === 'PUBLIC_MATCH') {
    await populateDisguisedBotsForWorld(worldId, bracket, [assignedRegion]);
  }

  return getWorldDetail(worldId, userId);
}

/**
 * Dành cho Phòng Bạn Bè: sau khi mời xong bạn bè, ghép bù tài khoản người/bot ngang trình độ vào toàn bộ vùng còn thiếu cho đủ 22 lãnh chúa!
 */
export async function fillFriendsWorldOpponents(worldId, requesterUserId) {
  const [[w]] = await pool.query('SELECT * FROM season_worlds WHERE id = ? LIMIT 1', [worldId]);
  if (!w) throw new Error('Không tìm thấy Chiến Khu.');
  if (w.mode !== 'FRIENDS_PRIVATE') throw new Error('Chỉ áp dụng cho Chiến Khu Bạn Bè.');
  if (w.status !== 'ACTIVE') throw new Error('Chiến Khu này đã kết thúc.');
  if (w.host_user_id && w.host_user_id !== requesterUserId) {
    throw new Error('Chỉ chủ Chiến Khu Bạn Bè mới có thể ghép bù đối thủ.');
  }

  const [seatRows] = await pool.query(
    'SELECT region_code, skill_power FROM season_world_seats WHERE world_id = ?',
    [worldId],
  );
  const takenRegions = seatRows.map((r) => r.region_code);
  const avgPower = seatRows.length
    ? Math.round(seatRows.reduce((s, r) => s + Number(r.skill_power || 120), 0) / seatRows.length)
    : 150;
  const targetBracket = getBracketForPower(avgPower);

  await populateDisguisedBotsForWorld(worldId, targetBracket, takenRegions);

  const curSeason = parseJsonSafe(w.state_json, createFreshSeason(w.season_number || 1));
  curSeason.opponentsFilled = true;
  await pool.query('UPDATE season_worlds SET state_json = ?, skill_bracket = ? WHERE id = ?', [
    JSON.stringify(curSeason),
    targetBracket.code,
    worldId,
  ]);

  return getWorldDetail(worldId, requesterUserId);
}

/**
 * Ghép công bằng vào Chiến Khu Công Khai (Map #01, #02, #03...):
 * - Nếu người chơi đang có lãnh thổ ACTIVE trong 1 Chiến Khu công khai -> vào lại ngay.
 * - Nếu không -> tìm Map # đang mở cùng nhóm trình độ (hoặc kế cận) còn vùng Bot nguyên vẹn & chưa bị 1 đế chế nuốt quá 8 vùng.
 * - Nếu tất cả Map đã đầy hoặc quá chênh lệch -> tự động sinh Map # mới!
 */
export async function autoJoinPublicWorld(userId, preferredRegion = null) {
  const skill = await computeUserSkillProfile(userId);
  if (!skill) throw new Error('Không tìm thấy hồ sơ người chơi.');

  // 1. Đã có ghế ACTIVE ở 1 Chiến Khu công khai -> trả về luôn!
  const [existingRows] = await pool.query(
    `SELECT w.id
     FROM season_world_seats s
     JOIN season_worlds w ON w.id = s.world_id
     WHERE s.user_id = ? AND s.status = 'ACTIVE' AND w.status = 'ACTIVE' AND w.mode = 'PUBLIC_MATCH'
     ORDER BY w.updated_at DESC
     LIMIT 1`,
    [userId],
  );
  if (existingRows.length) {
    return getWorldDetail(existingRows[0].id, userId);
  }

  // 2. Quét các Chiến Khu Công Khai đang mở (đếm số người thật < 22, ưu tiên cùng skill_bracket trước!)
  const [candidates] = await pool.query(
    `SELECT w.*, COALESCE(SUM(CASE WHEN u.is_bot = 0 THEN 1 ELSE 0 END), 0) AS real_human_count
     FROM season_worlds w
     LEFT JOIN season_world_seats s ON s.world_id = w.id
     LEFT JOIN users u ON u.id = s.user_id
     WHERE w.mode = 'PUBLIC_MATCH' AND w.status = 'ACTIVE'
     GROUP BY w.id
     HAVING real_human_count < 22
     ORDER BY (w.skill_bracket = ?) DESC, ABS(((w.min_power + LEAST(w.max_power, 1200)) / 2) - ?) ASC, w.world_number ASC
     LIMIT 12`,
    [skill.bracket.code, skill.skillPower],
  );

  for (const cand of candidates) {
    // Đảm bảo không bị ghép lại vào Map mà người chơi vừa bị diệt quốc!
    const [[wasHere]] = await pool.query(
      'SELECT status FROM season_world_seats WHERE world_id = ? AND user_id = ? LIMIT 1',
      [cand.id, userId],
    );
    if (wasHere) continue;

    // Kiểm tra lệch trình độ (chỉ cho phép cùng nhóm hoặc chênh lệch tối đa 1 bậc nếu cùng nhóm không có map mở)
    const candIdx = SKILL_BRACKETS.findIndex((b) => b.code === cand.skill_bracket);
    const myIdx = SKILL_BRACKETS.findIndex((b) => b.code === skill.bracket.code);
    if (candIdx >= 0 && myIdx >= 0 && Math.abs(candIdx - myIdx) > 1) continue;

    const detail = await getWorldDetail(cand.id, userId, { includeInternal: true });
    if (!detail) continue;
    const leaderRegions = Number(detail.empires[0]?.weightedRegions || 1);
    if (leaderRegions > MAX_EMPIRE_FOR_NEWCOMER) continue;
    if (!detail.openBotRegions.length) continue;

    const realSeats = detail.seats.filter((s) => !s._isBotInternal);
    // Tranh Bá Công Khai: luôn RANDOM vùng đất công bằng cho mọi người chơi!
    const spawnCode = pickBestSpawnRegion(detail.openBotRegions, realSeats, null);
    if (!spawnCode) continue;

    try {
      // Nếu vùng đó đang do tài khoản Bot ngụy trang trấn giữ -> người chơi thật tiếp quản liền mạch vùng đất đó!
      await pool.query(
        `DELETE s FROM season_world_seats s
         JOIN users u ON u.id = s.user_id
         WHERE s.world_id = ? AND s.region_code = ? AND u.is_bot = 1`,
        [cand.id, spawnCode],
      );
      await pool.query(
        `INSERT INTO season_world_seats
         (world_id, region_code, user_id, display_name, skill_power, rank_tier, status, max_regions_held)
         VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', 1)`,
        [cand.id, spawnCode, userId, skill.displayName, skill.skillPower, skill.rankTier],
      );
      return getWorldDetail(cand.id, userId);
    } catch {
      // Nếu vừa có người khác lấy đúng vùng đó trong tích tắc -> thử map kế tiếp
    }
  }

  // 3. Không có Chiến Khu nào phù hợp -> Tự động chia tạo Map # mới cho nhóm trình độ này!
  return createSeasonWorld(userId, {
    mode: 'PUBLIC_MATCH',
    skillBracket: skill.bracket.code,
    preferredRegion,
  });
}

export async function joinSpecificWorld(userId, worldIdOrCode, preferredRegion = null) {
  const key = String(worldIdOrCode || '').trim();
  if (!key) throw new Error('Thiếu mã Chiến Khu.');

  const [[w]] = await pool.query(
    'SELECT id, mode, status FROM season_worlds WHERE id = ? OR UPPER(invite_code) = UPPER(?) LIMIT 1',
    [key, key],
  );
  if (!w) throw new Error('Không tìm thấy Chiến Khu hoặc mã mời không hợp lệ.');

  const detail = await getWorldDetail(w.id, userId, { includeInternal: true });
  if (detail.mySeat) {
    return getWorldDetail(w.id, userId); // Đã ở trong Chiến Khu này rồi -> mở luôn bản đồ!
  }
  if (w.status !== 'ACTIVE') {
    return getWorldDetail(w.id, userId); // Map đã thống nhất -> cho xem sử sách bản đồ!
  }
  if (w.mode === 'SOLO_BOT' && detail.world.hostUserId !== userId) {
    throw new Error('Đây là Chiến Khu Đấu Bot cá nhân của người chơi khác.');
  }
  if (!detail.openBotRegions.length) {
    throw new Error('Chiến Khu này đã kín 22 vùng đất hoặc không còn vùng trống để khởi binh.');
  }

  const skill = await computeUserSkillProfile(userId);
  if (!skill) throw new Error('Không tìm thấy hồ sơ người chơi.');

  const [existingSameMode] = await pool.query(
    `SELECT w.id, w.world_number
     FROM season_world_seats s
     JOIN season_worlds w ON w.id = s.world_id
     WHERE s.user_id = ? AND s.status = 'ACTIVE' AND w.status = 'ACTIVE' AND w.mode = ? AND w.id != ?
     LIMIT 1`,
    [userId, w.mode, w.id],
  );
  if (existingSameMode.length) {
    throw new Error(`Bạn đang tham gia Map #${String(existingSameMode[0].world_number).padStart(2, '0')} cùng chế độ này. Hãy rời Map cũ trước để tránh tạo nhiều phòng trùng loại!`);
  }

  const realSeats = detail.seats.filter((s) => !s._isBotInternal);
  // Random vùng đất công bằng khi tham gia Chiến Khu Công Khai / Bạn Bè!
  const spawnCode = pickBestSpawnRegion(detail.openBotRegions, realSeats, w.mode === 'SOLO_BOT' ? preferredRegion : null);
  await pool.query(
    `DELETE s FROM season_world_seats s
     JOIN users u ON u.id = s.user_id
     WHERE s.world_id = ? AND s.region_code = ? AND u.is_bot = 1`,
    [w.id, spawnCode],
  );
  await pool.query(
    `INSERT INTO season_world_seats
     (world_id, region_code, user_id, display_name, skill_power, rank_tier, status, max_regions_held)
     VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', 1)`,
    [w.id, spawnCode, userId, skill.displayName, skill.skillPower, skill.rankTier],
  );

  return getWorldDetail(w.id, userId);
}

export async function getUserSeasonTrophies(userId) {
  const [rows] = await pool.query(
    `SELECT * FROM season_trophies
     WHERE user_id = ?
     ORDER BY FIELD(title_tier, 'IMPERIAL', 'GOLD', 'SILVER', 'BRONZE', 'IRON'), awarded_at DESC
     LIMIT 30`,
    [userId],
  );
  return rows.map(serializeTrophyRow);
}

export async function listWorldsOverview(userId) {
  const skill = await computeUserSkillProfile(userId);
  const myTrophies = await getUserSeasonTrophies(userId);

  const [rows] = await pool.query(
    `SELECT w.*,
            COUNT(s.user_id) AS human_count,
            SUM(CASE WHEN s.status = 'ACTIVE' THEN 1 ELSE 0 END) AS active_human_count,
            MAX(CASE WHEN s.user_id = ? THEN s.region_code ELSE NULL END) AS my_region_code,
            MAX(CASE WHEN s.user_id = ? THEN s.status ELSE NULL END) AS my_seat_status
     FROM season_worlds w
     LEFT JOIN season_world_seats s ON s.world_id = w.id
     WHERE w.mode IN ('PUBLIC_MATCH', 'FRIENDS_PRIVATE')
        OR w.host_user_id = ?
        OR EXISTS (SELECT 1 FROM season_world_seats s2 WHERE s2.world_id = w.id AND s2.user_id = ?)
     GROUP BY w.id
     ORDER BY (my_seat_status = 'ACTIVE') DESC, (w.status = 'ACTIVE') DESC, w.world_number DESC
     LIMIT 36`,
    [userId, userId, userId, userId],
  );

  const summaries = rows.map((w) => {
    const rawSeason = parseJsonSafe(w.state_json, null);
    const emps = rawSeason ? computeSeasonEmpires(rawSeason) : [];
    const top = emps[0] || null;
    const topSeatOverlay = top?.empireCode ? rawSeason?.worldSeats?.[top.empireCode] : null;
    const bracket = getBracketByCode(w.skill_bracket);
    return {
      id: w.id,
      worldNumber: Number(w.world_number),
      seasonNumber: Number(w.season_number || 1),
      name: w.name,
      mode: w.mode,
      skillBracket: w.skill_bracket,
      bracket,
      status: w.status,
      inviteCode: w.invite_code,
      hostUserId: w.host_user_id,
      humanCount: Number(w.human_count || 0),
      activeHumanCount: Number(w.active_human_count || 0),
      maxSeats: ALL_REGION_CODES.length,
      myRegionCode: w.my_region_code || null,
      myRegionName: w.my_region_code ? (REGION_BY_CODE[w.my_region_code]?.name || w.my_region_code) : null,
      mySeatStatus: w.my_seat_status || null,
      championName: w.champion_name || null,
      championRegion: w.champion_region || null,
      championRegionName: w.champion_region ? (REGION_BY_CODE[w.champion_region]?.name || w.champion_region) : null,
      topEmpireCode: top?.empireCode || null,
      topEmpireName: top?.empireName || null,
      topEmpireLordName: topSeatOverlay?.displayName || null,
      topEmpireRegions: top ? Math.round(top.weightedRegions * 10) / 10 : 1,
      eliminatedCount: Math.max(0, ALL_REGION_CODES.length - emps.length),
      startedAt: w.started_at,
      unifiedAt: w.unified_at,
      updatedAt: w.updated_at,
    };
  });

  return {
    mySkill: skill,
    myActiveWorlds: summaries.filter((w) => w.mySeatStatus === 'ACTIVE' && w.status === 'ACTIVE'),
    activeWorlds: summaries.filter((w) => w.status === 'ACTIVE' && w.activeHumanCount > 0),
    unifiedWorlds: summaries.filter((w) => w.status === 'UNIFIED'),
    myTrophies,
  };
}

function buildSeatTrophySpec(seat, placement, worldRow, durationHours, isChampion) {
  const honors = [];
  if (isChampion) {
    honors.push('👑 Thống Nhất 22/22 Vùng');
    if (seat.losses === 0 && seat.wins >= 3) honors.push('🔥 Bách Chiến Bất Bại');
    if (durationHours > 0 && durationHours <= 12) honors.push('⚡ Thần Tốc Bình Định');
  } else if (placement === 2) {
    honors.push('🥈 Á Quân Tranh Bá');
  } else if (placement === 3) {
    honors.push('🥉 Đệ Tam Chư Hầu');
  }
  if (seat.wins >= 8) honors.push(`⚔️ ${seat.wins} Trận Toàn Thắng`);
  if (seat.maxRegionsHeld >= 10 && !isChampion) honors.push(`🏯 Bá Chủ ${seat.maxRegionsHeld} Vùng`);
  if (seat.troopsKilled >= 3000) honors.push(`💀 Chém ${seat.troopsKilled.toLocaleString('vi-VN')} Quân`);
  if (worldRow.mode === 'PUBLIC_MATCH' && isChampion) honors.push('🏆 Thiên Tử Liên Server');
  if (worldRow.mode === 'SOLO_BOT' && isChampion) honors.push('🤖 Chinh Phục 21 AI');

  let titleBadge = 'Chiến Tướng Tham Chiến';
  let titleTier = 'IRON';
  if (isChampion) {
    titleBadge = worldRow.mode === 'SOLO_BOT' ? 'Bá Chủ Độc Bộ Thiên Hạ' : 'Thiên Tử Thống Nhất';
    titleTier = 'IMPERIAL';
  } else if (placement === 2) {
    titleBadge = 'Nhiếp Chính Vương';
    titleTier = 'GOLD';
  } else if (placement === 3) {
    titleBadge = 'Trấn Quốc Đại Đô Đốc';
    titleTier = 'SILVER';
  } else if (seat.maxRegionsHeld >= 4 || seat.wins >= 3) {
    titleBadge = 'Phương Bá Chư Hầu';
    titleTier = 'BRONZE';
  }

  return { titleBadge, titleTier, honors: honors.slice(0, 4) };
}

async function grantTrophyToSeat(worldRow, seat, placement, isChampion) {
  const startedMs = worldRow.started_at ? new Date(worldRow.started_at).getTime() : Date.now();
  const durationHours = Math.max(0.1, Math.round(((Date.now() - startedMs) / 3600000) * 100) / 100);
  const { titleBadge, titleTier, honors } = buildSeatTrophySpec(seat, placement, worldRow, durationHours, isChampion);

  await pool.query(
    `INSERT INTO season_trophies
     (user_id, world_id, world_number, season_number, world_name, world_mode, placement, title_badge, title_tier, home_region, regions_peak, wins, losses, troops_killed, duration_hours, honors_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       placement = LEAST(placement, VALUES(placement)),
       title_badge = IF(VALUES(placement) <= placement, VALUES(title_badge), title_badge),
       title_tier = IF(VALUES(placement) <= placement, VALUES(title_tier), title_tier),
       regions_peak = GREATEST(regions_peak, VALUES(regions_peak)),
       wins = GREATEST(wins, VALUES(wins)),
       losses = GREATEST(losses, VALUES(losses)),
       troops_killed = GREATEST(troops_killed, VALUES(troops_killed)),
       honors_json = VALUES(honors_json)`,
    [
      seat.userId,
      worldRow.id,
      Number(worldRow.world_number || 1),
      Number(worldRow.season_number || 1),
      worldRow.name,
      worldRow.mode,
      placement,
      titleBadge,
      titleTier,
      seat.regionCode,
      Math.max(1, Number(seat.maxRegionsHeld || 1)),
      Number(seat.wins || 0),
      Number(seat.losses || 0),
      Number(seat.troopsKilled || 0),
      durationHours,
      JSON.stringify(honors),
    ],
  );
}

/**
 * Ghi nhận kết quả một trận đánh biên giới trong Chiến Khu #N:
 * - Cập nhật lãnh thổ 22 vùng theo đúng luật season.rules.js
 * - Cấp Khiên Hậu Chiến 15 phút nếu người chơi phòng thủ bị mất đất lúc AI đánh hộ (Offline)
 * - Xử lý Diệt Quốc (0 vùng -> status = ELIMINATED + khắc Chiến Tích tham chiến vào Profile)
 * - Xử lý Thống Nhất Thiên Hạ (22/22 vùng -> UNIFIED + khắc Ngọc Tỷ Hoàng Đế & Ấn Ký Top 1–3!)
 */
// Khóa tuần tự theo từng Chiến Khu (Per-World Async Mutex) để 2 trận kết thúc cùng lúc trên cùng 1 Map
// KHÔNG BAO GIỜ ghi đè làm mất vùng đất của nhau (chống Race Condition trên state_json!).
const worldMutexChains = new Map(); // worldId -> Promise

export function withWorldLock(worldId, fn) {
  const key = String(worldId || '');
  if (!key) return Promise.resolve().then(fn);
  const prev = worldMutexChains.get(key) || Promise.resolve();
  const next = prev.then(() => fn());
  const tail = next
    .catch(() => {})
    .finally(() => {
      if (worldMutexChains.get(key) === tail) {
        worldMutexChains.delete(key);
      }
    });
  worldMutexChains.set(key, tail);
  return next;
}

export async function recordWorldBattle(worldId, battlePayload = {}, { isAiDefense = false, actorUserId = null, actorRole = null } = {}) {
  return withWorldLock(worldId, async () => {
  const [[w]] = await pool.query('SELECT * FROM season_worlds WHERE id = ? LIMIT 1', [worldId]);
  if (!w) {
    const err = new Error('Không tìm thấy Chiến Khu.');
    err.statusCode = 404;
    throw err;
  }

  const currentSeason = parseJsonSafe(w.state_json, createFreshSeason(w.season_number || 1));

  // Xác thực quyền ghi kết quả trận khi nhận từ HTTP client (ngăn giả mạo trận của Map/người chơi khác)
  if (actorUserId && actorRole !== 'ADMIN') {
    const isSoloHost = w.mode === 'SOLO_BOT' && w.host_user_id === actorUserId;
    if (!isSoloHost) {
      const [mySeats] = await pool.query(
        'SELECT region_code, status FROM season_world_seats WHERE world_id = ? AND user_id = ? LIMIT 1',
        [worldId, actorUserId],
      );
      const mySeat = mySeats[0];
      if (!mySeat) {
        const err = new Error('Bạn không có ghế tham chiến trong Chiến Khu này.');
        err.statusCode = 403;
        throw err;
      }
      const pCodes = (battlePayload?.participants || [])
        .map((p) => [p?.empireCode, p?.regionCode])
        .flat()
        .filter(Boolean);
      const involved = !pCodes.length
        || pCodes.includes(mySeat.region_code)
        || pCodes.some((c) => resolveControllingEmpire(currentSeason, c) === mySeat.region_code);
      if (!involved) {
        const err = new Error('Bạn chỉ được báo cáo kết quả cho trận đấu có lãnh thổ của mình tham gia.');
        err.statusCode = 403;
        throw err;
      }
    }
  }

  // Ràng buộc giáp biên giới nghiêm ngặt cho Chiến Khu Tranh Bá & Bạn Bè
  if (w.mode !== 'SOLO_BOT' && Array.isArray(battlePayload?.participants) && battlePayload.participants.length >= 2) {
    const pCodes = battlePayload.participants
      .map((p) => p?.regionCode || p?.empireCode)
      .filter((c) => c && REGION_BY_CODE[c]);
    if (pCodes.length >= 2) {
      const borderCheck = validateSeasonMatchup(currentSeason, pCodes);
      if (!borderCheck.ok) {
        throw new Error('Không thể ghi nhận trận đánh vượt biên giới trong Chiến Khu này.');
      }
    }
  }

  // Ghi nhớ chủ đất cũ trước trận để ghi chiến báo vùng đất bị chiếm chính xác
  const prevOwnerByRegion = {};
  for (const code of ALL_REGION_CODES) {
    prevOwnerByRegion[code] = resolveControllingEmpire(currentSeason, code);
  }
  const prevAliveEmpires = new Set(computeSeasonEmpires(currentSeason).map((e) => e.empireCode));

  const { season, changedRegions, unifiedNow, empires } = applySeasonBattleResult(currentSeason, battlePayload);

  const [seatRows] = await pool.query(
    `SELECT s.*, u.username, u.display_name AS user_display_name, u.avatar_url, u.is_online
     FROM season_world_seats s
     LEFT JOIN users u ON u.id = s.user_id
     WHERE s.world_id = ?`,
    [worldId],
  );
  const seats = seatRows.map(serializeSeatRow);
  const empByCode = new Map((empires || []).map((e) => [e.empireCode, e]));

  const isDraw = battlePayload?.outcome === 'DRAW';
  const winnerCode = battlePayload?.winnerEmpireCode || battlePayload?.winnerRegionCode || null;

  for (const p of battlePayload?.participants || []) {
    const empCode = p.empireCode || p.regionCode;
    const seat = seats.find((s) => s.regionCode === empCode);
    if (!seat) continue;
    const kills = Math.max(0, Number(p.troopsKilled ?? p.enemyTroopsDefeated ?? 0));
    const caps = Math.max(0, Number(p.citiesCaptured || 0));
    const won = !isDraw && (Boolean(p.won) || (winnerCode && empCode === winnerCode));
    const lost = !isDraw && !won;

    seat.wins += won ? 1 : 0;
    seat.losses += lost ? 1 : 0;
    seat.draws += isDraw ? 1 : 0;
    seat.troopsKilled += kills;
    seat.citiesCaptured += caps;

    const empInfo = empByCode.get(empCode);
    const curHeld = Math.max(0, Math.round(empInfo?.weightedRegions || 0));
    seat.maxRegionsHeld = Math.max(seat.maxRegionsHeld, curHeld);

    // Nếu người chơi này vừa bị đánh thua lúc AI thủ thành hộ -> cấp Khiên Hậu Chiến 15 phút chống bị hội đồng lúc offline!
    const grantShield = lost && isAiDefense && curHeld > 0;
    await pool.query(
      `UPDATE season_world_seats
       SET wins = ?, losses = ?, draws = ?, troops_killed = ?, cities_captured = ?, max_regions_held = ?,
           shield_until = CASE WHEN ? THEN DATE_ADD(NOW(3), INTERVAL ? MINUTE) ELSE shield_until END
       WHERE world_id = ? AND region_code = ?`,
      [
        seat.wins,
        seat.losses,
        seat.draws,
        seat.troopsKilled,
        seat.citiesCaptured,
        seat.maxRegionsHeld,
        grantShield ? 1 : 0,
        OFFLINE_SHIELD_MINUTES,
        worldId,
        seat.regionCode,
      ],
    );
  }

  // Kiểm tra các lãnh chúa vừa bị DIỆT QUỐC (0 vùng đất còn lại) -> ELIMINATED + trao chiến tích tham chiến!
  const newlyEliminated = [];
  for (const seat of seats) {
    if (seat.status !== 'ACTIVE') continue;
    const empInfo = empByCode.get(seat.regionCode);
    const remaining = Number(empInfo?.weightedRegions || 0);
    if (remaining <= 0.01) {
      seat.status = 'ELIMINATED';
      const aliveCount = seats.filter((s) => s.status === 'ACTIVE').length;
      const placement = Math.max(2, aliveCount + 1);
      await pool.query(
        `UPDATE season_world_seats SET status = 'ELIMINATED', eliminated_at = NOW(3) WHERE world_id = ? AND region_code = ?`,
        [worldId, seat.regionCode],
      );
      await grantTrophyToSeat(w, seat, placement, false);
      newlyEliminated.push({ userId: seat.userId, displayName: seat.displayName, regionCode: seat.regionCode, placement });
    } else {
      const heldRounded = Math.max(1, Math.round(remaining));
      if (heldRounded > seat.maxRegionsHeld) {
        seat.maxRegionsHeld = heldRounded;
        await pool.query(
          'UPDATE season_world_seats SET max_regions_held = GREATEST(max_regions_held, ?) WHERE world_id = ? AND region_code = ?',
          [heldRounded, worldId, seat.regionCode],
        );
      }
    }
  }

  // Ghi lại chiến báo diễn biến phòng (vùng bị chiếm, khu vực bị loại, thống nhất) vào state_json
  const nowIso = new Date().toISOString();
  const seatByCode = new Map(seats.map((s) => [s.regionCode, s]));
  const worldEvents = Array.isArray(season.worldEvents) ? [...season.worldEvents] : [];
  const winnerSeatObj = winnerCode ? (seatByCode.get(winnerCode) || null) : null;

  for (const ch of changedRegions || []) {
    const terr = season.territories?.[ch.regionCode];
    if (!terr) continue;
    const domCode = terr.dominantEmpireCode || terr.shares?.[0]?.empireCode || winnerCode;
    const domSeat = domCode ? (seatByCode.get(domCode) || null) : null;
    const prevEmp = prevOwnerByRegion[ch.regionCode] || ch.regionCode;
    const prevSeat = prevEmp ? (seatByCode.get(prevEmp) || null) : null;
    const domShare = terr.shares?.find((s) => s.empireCode === domCode)?.share ?? 100;
    worldEvents.unshift({
      id: crypto.randomUUID(),
      type: terr.isSplit ? 'SPLIT' : 'CONQUEST',
      at: nowIso,
      regionCode: ch.regionCode,
      attackerEmpireCode: domCode,
      attackerLordName: domSeat?.displayName || null,
      prevOwnerEmpireCode: prevEmp,
      prevOwnerLordName: prevSeat?.displayName || null,
      sharePct: domShare,
    });
  }

  // Ghi nhận toàn bộ khu vực vừa mất hết đất (kể cả Bot không có ghế) để hiển thị rõ tên khu vực bị loại
  const afterAliveEmpires = new Set((empires || []).map((e) => e.empireCode));
  const loggedElimCodes = new Set();
  for (const el of newlyEliminated) {
    loggedElimCodes.add(el.regionCode);
    worldEvents.unshift({
      id: crypto.randomUUID(),
      type: 'ELIMINATED',
      at: nowIso,
      regionCode: el.regionCode,
      lordName: el.displayName || null,
      placement: el.placement,
      eliminatedByEmpireCode: winnerCode,
      eliminatedByLordName: winnerSeatObj?.displayName || null,
    });
  }
  for (const prevCode of prevAliveEmpires) {
    if (!afterAliveEmpires.has(prevCode) && !loggedElimCodes.has(prevCode)) {
      const st = seatByCode.get(prevCode) || null;
      worldEvents.unshift({
        id: crypto.randomUUID(),
        type: 'ELIMINATED',
        at: nowIso,
        regionCode: prevCode,
        lordName: st?.displayName || null,
        placement: Math.max(2, afterAliveEmpires.size + 1),
        eliminatedByEmpireCode: winnerCode,
        eliminatedByLordName: winnerSeatObj?.displayName || null,
      });
    }
  }
  season.worldEvents = worldEvents.slice(0, 40);

  let championInfo = null;
  if (unifiedNow || season.status === 'UNIFIED') {
    const champCode = season.champion?.empireCode || empires?.[0]?.empireCode || winnerCode;
    const champSeat = seats.find((s) => s.regionCode === champCode) || null;
    const champName = champSeat?.displayName || REGION_BY_CODE[champCode]?.name || champCode;

    season.worldEvents.unshift({
      id: crypto.randomUUID(),
      type: 'UNIFIED',
      at: nowIso,
      regionCode: champCode,
      lordName: champName,
    });
    season.worldEvents = season.worldEvents.slice(0, 40);

    if (champSeat) {
      season.champion = {
        ...(season.champion || {}),
        empireCode: champCode,
        empireName: REGION_BY_CODE[champCode]?.name || champCode,
        lordUserId: champSeat.userId,
        lordName: champSeat.displayName,
      };
    }

    await pool.query(
      `UPDATE season_worlds
       SET status = 'UNIFIED', unified_at = NOW(3), champion_user_id = ?, champion_name = ?, champion_region = ?, state_json = ?
       WHERE id = ?`,
      [champSeat?.userId || null, champName, champCode || null, JSON.stringify(season), worldId],
    );

    // Xếp hạng toàn bộ người chơi trong Map #N và khắc Ngọc Tỷ / Ấn Ký vào Trang Cá Nhân!
    const rankedSeats = [...seats].sort((a, b) => {
      if (a.regionCode === champCode) return -1;
      if (b.regionCode === champCode) return 1;
      return b.maxRegionsHeld - a.maxRegionsHeld || b.wins - a.wins || b.troopsKilled - a.troopsKilled;
    });

    for (let idx = 0; idx < rankedSeats.length; idx += 1) {
      const st = rankedSeats[idx];
      const isChamp = st.regionCode === champCode;
      if (isChamp) {
        await pool.query(
          `UPDATE season_world_seats SET status = 'CHAMPION', max_regions_held = 22 WHERE world_id = ? AND region_code = ?`,
          [worldId, st.regionCode],
        );
        st.maxRegionsHeld = 22;
      }
      await grantTrophyToSeat(w, st, idx + 1, isChamp);
    }

    championInfo = {
      userId: champSeat?.userId || null,
      displayName: champName,
      regionCode: champCode,
      regionName: REGION_BY_CODE[champCode]?.name || champCode,
      worldNumber: Number(w.world_number),
      seasonNumber: Number(w.season_number || 1),
    };
  } else {
    await pool.query(
      'UPDATE season_worlds SET state_json = ? WHERE id = ?',
      [JSON.stringify(season), worldId],
    );
  }

  const detail = await getWorldDetail(worldId, null);
  return {
    ...detail,
    changedRegions,
    unifiedNow: Boolean(unifiedNow || season.status === 'UNIFIED'),
    newlyEliminated,
    championInfo,
  };
  });
}

export async function leaveWorldSeat(worldId, userId) {
  const [[w]] = await pool.query('SELECT * FROM season_worlds WHERE id = ? LIMIT 1', [worldId]);
  if (!w) throw new Error('Không tìm thấy Chiến Khu.');

  const [[seatRow]] = await pool.query(
    `SELECT s.*, u.username, u.display_name AS user_display_name, u.avatar_url, u.is_online
     FROM season_world_seats s LEFT JOIN users u ON u.id = s.user_id
     WHERE s.world_id = ? AND s.user_id = ? LIMIT 1`,
    [worldId, userId],
  );
  if (!seatRow) return { ok: true };

  if (seatRow.status === 'ACTIVE' && w.status === 'ACTIVE') {
    await pool.query(
      `UPDATE season_world_seats SET status = 'ELIMINATED', eliminated_at = NOW(3) WHERE world_id = ? AND user_id = ?`,
      [worldId, userId],
    );
  }
  return { ok: true };
}

/**
 * Lưu & đồng bộ cờ hiệu (mẫu có sẵn hoặc ảnh tự tải lên <= 28KB) cho lãnh chúa của người chơi trong Chiến Khu #N.
 */
export async function updateWorldSeatFlag(worldId, userId, rawFlag = {}) {
  const [[w]] = await pool.query('SELECT * FROM season_worlds WHERE id = ? LIMIT 1', [worldId]);
  if (!w) throw new Error('Không tìm thấy Chiến Khu.');

  const [[seatRow]] = await pool.query(
    'SELECT region_code FROM season_world_seats WHERE world_id = ? AND user_id = ? LIMIT 1',
    [worldId, userId],
  );
  if (!seatRow?.region_code) throw new Error('Bạn chưa sở hữu lãnh thổ trong Chiến Khu này.');

  let cleanFlag = null;
  if (rawFlag?.type === 'image' && typeof rawFlag.imageUrl === 'string' && rawFlag.imageUrl.startsWith('data:image/')) {
    if (rawFlag.imageUrl.length > 32000) {
      throw new Error('Ảnh cờ quá lớn. Hãy chọn ảnh nhỏ hơn!');
    }
    cleanFlag = {
      type: 'image',
      imageUrl: rawFlag.imageUrl,
      name: String(rawFlag.name || 'Cờ Riêng').slice(0, 40),
    };
  } else if (rawFlag?.presetId && FLAG_PRESET_BY_ID[rawFlag.presetId]) {
    const p = FLAG_PRESET_BY_ID[rawFlag.presetId];
    cleanFlag = {
      type: 'preset',
      presetId: p.id,
      bg: p.bg,
      bg2: p.bg2,
      pattern: p.pattern,
      symbol: p.symbol,
      accent: p.accent,
      name: p.name,
    };
  } else {
    throw new Error('Mẫu cờ không hợp lệ.');
  }

  const curSeason = parseJsonSafe(w.state_json, createFreshSeason(w.season_number || 1));
  curSeason.worldFlags = {
    ...(curSeason.worldFlags || {}),
    [seatRow.region_code]: cleanFlag,
  };
  await pool.query('UPDATE season_worlds SET state_json = ? WHERE id = ?', [
    JSON.stringify(curSeason),
    worldId,
  ]);
  return getWorldDetail(worldId, userId);
}

/**
 * Tìm chủ đất thực tế (nếu là người chơi thật) đang nắm giữ `targetRegionCode` trong `worldId`.
 */
export async function resolveRegionDefender(worldId, targetRegionCode) {
  const detail = await getWorldDetail(worldId, null, { includeInternal: true });
  if (!detail) return null;
  const defEmpireCode = resolveControllingEmpire(detail.season, targetRegionCode);
  const defSeat = detail.seats.find((s) => s.regionCode === defEmpireCode && s.status === 'ACTIVE') || null;
  return {
    world: detail.world,
    season: detail.season,
    seats: detail.seats,
    targetRegionCode,
    defenderEmpireCode: defEmpireCode,
    defenderSeat: defSeat,
  };
}
