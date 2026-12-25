import { Router } from 'express';
import {
  DEFAULT_HERO_BY_ROLE,
  GENERAL_HERO_BY_ID,
} from '../../../src/data/generalsRoster.data.js';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import {
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_ECONOMY,
  CAMPAIGN_STAGE_BY_ID,
  CITADEL_UPGRADES,
  createDefaultCitadelUpgrades,
  getCitadelUpgradeCost,
  getGeneralUpgradeCost,
  getTroopUpgradeCost,
} from '../../../src/data/campaign.data.js';
import {
  GENERAL_SKILLS,
  GENERAL_UNLOCK_CHAPTER,
  UNIT_SKILLS,
  UNIT_TYPES,
  canEquipSkill,
  getUnlockedContent,
  getUnlockedSkillSlots,
} from '../../../src/data/warfare.data.js';

const router = Router();

const GENERAL_ROLES = Object.keys(GENERAL_UNLOCK_CHAPTER);
const UNIT_IDS = Object.keys(UNIT_TYPES);

const GENERAL_BASE_STATS = Object.freeze({
  CHU_CONG: { attack: 60, defense: 60, speed: 58, leadership: 72 },
  DAI_TUONG: { attack: 74, defense: 60, speed: 58, leadership: 64 },
  TIEN_PHONG: { attack: 68, defense: 52, speed: 74, leadership: 58 },
  PHO_TUONG_1: { attack: 54, defense: 74, speed: 52, leadership: 62 },
  PHO_TUONG_2: { attack: 50, defense: 64, speed: 60, leadership: 66 },
  HAU_UNG: { attack: 52, defense: 60, speed: 56, leadership: 70 },
});

function parseJson(val, fallback) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function statsForGeneralLevel(role, level) {
  const base = GENERAL_BASE_STATS[role] || { attack: 55, defense: 55, speed: 55, leadership: 55 };
  const lv = Math.max(1, Number(level) || 1);
  const inc = (lv - 1) * 4;
  return {
    attack: base.attack + inc,
    defense: base.defense + inc,
    speed: base.speed + Math.round(inc * 0.75),
    leadership: base.leadership + Math.round(inc * 1.1),
  };
}

async function ensurePlayerProfile(userId, displayName = '') {
  await pool.query(
    `INSERT IGNORE INTO player_campaign (user_id, gold, unlocked_chapters, cleared_stages, stage_stars, troop_upgrades)
     VALUES (?, 0, 1, '[]', '{}', '{"attack":1,"defense":1,"regen":1}')`,
    [userId],
  );

  for (const role of GENERAL_ROLES) {
    const st = statsForGeneralLevel(role, 1);
    const defaultName = role === 'CHU_CONG' ? (displayName || 'Chủ Công').slice(0, 80) : null;
    await pool.query(
      `INSERT IGNORE INTO player_generals (user_id, role, custom_name, is_unlocked, level, attack, defense, speed, leadership, skills)
       VALUES (?, ?, ?, 0, 1, ?, ?, ?, ?, '[]')`,
      [userId, role, defaultName, st.attack, st.defense, st.speed, st.leadership],
    );
  }

  for (const unitId of UNIT_IDS) {
    const isDefaultUnlocked = UNIT_TYPES[unitId].unlockChapter === 0 ? 1 : 0;
    await pool.query(
      `INSERT IGNORE INTO player_units (user_id, unit_id, is_unlocked, level, skills)
       VALUES (?, ?, ?, 1, '[]')`,
      [userId, unitId, isDefaultUnlocked],
    );
  }
}

async function syncUnlocksFromStages(userId, clearedStages = []) {
  const unlocked = getUnlockedContent(clearedStages);
  const unlockedChapters = Math.min(CAMPAIGN_CHAPTERS.length, unlocked.clearedChapters + 1);

  await pool.query(
    'UPDATE player_campaign SET unlocked_chapters = GREATEST(unlocked_chapters, ?) WHERE user_id = ?',
    [unlockedChapters, userId],
  );

  if (unlocked.generals.length) {
    const ph = unlocked.generals.map(() => '?').join(',');
    await pool.query(
      `UPDATE player_generals SET is_unlocked = 1 WHERE user_id = ? AND role IN (${ph})`,
      [userId, ...unlocked.generals],
    );
  }

  if (unlocked.units.length) {
    const ph = unlocked.units.map(() => '?').join(',');
    await pool.query(
      `UPDATE player_units SET is_unlocked = 1 WHERE user_id = ? AND unit_id IN (${ph})`,
      [userId, ...unlocked.units],
    );
  }

  return unlocked;
}

async function loadFullProfile(userId, displayName = '') {
  await ensurePlayerProfile(userId, displayName);

  const [campRows] = await pool.query(
    'SELECT user_id, gold, unlocked_chapters, cleared_stages, stage_stars, troop_upgrades, updated_at FROM player_campaign WHERE user_id = ? LIMIT 1',
    [userId],
  );
  const camp = campRows[0];
  const clearedStages = parseJson(camp.cleared_stages, []);
  const stageStars = parseJson(camp.stage_stars, {});
  const rawTroopUpgrades = parseJson(camp.troop_upgrades, { attack: 1, defense: 1, regen: 1 });
  const troopUpgrades = {
    attack: Number(rawTroopUpgrades?.attack || 1),
    defense: Number(rawTroopUpgrades?.defense || 1),
    regen: Number(rawTroopUpgrades?.regen || 1),
  };
  const defCitadel = createDefaultCitadelUpgrades();
  const rawCitadel = rawTroopUpgrades?.citadel && typeof rawTroopUpgrades.citadel === 'object' ? rawTroopUpgrades.citadel : {};
  const citadelUpgrades = {};
  for (const key of Object.keys(defCitadel)) {
    citadelUpgrades[key] = Math.max(1, Math.min(CITADEL_UPGRADES[key]?.maxLevel || 20, Number(rawCitadel[key]) || 1));
  }
  const unlocked = await syncUnlocksFromStages(userId, clearedStages);

  const [genRows] = await pool.query(
    'SELECT role, custom_name, hero_id, is_unlocked, level, attack, defense, speed, leadership, skills, updated_at FROM player_generals WHERE user_id = ? ORDER BY id ASC',
    [userId],
  );
  const [unitRows] = await pool.query(
    'SELECT unit_id, is_unlocked, level, skills, updated_at FROM player_units WHERE user_id = ? ORDER BY id ASC',
    [userId],
  );

  return {
    campaign: {
      gold: Number(camp.gold || 0),
      unlockedChapters: Math.max(Number(camp.unlocked_chapters || 1), Math.min(CAMPAIGN_CHAPTERS.length, unlocked.clearedChapters + 1)),
      clearedStages,
      stageStars,
      troopUpgrades,
      citadelUpgrades,
      updatedAt: camp.updated_at,
    },
    generals: genRows.map((g) => ({
      role: g.role,
      roleName: GENERAL_UNLOCK_CHAPTER[g.role]?.roleName || g.role,
      customizableName: Boolean(GENERAL_UNLOCK_CHAPTER[g.role]?.customizableName),
      heroId: (g.hero_id && GENERAL_HERO_BY_ID[g.hero_id]) ? g.hero_id : (DEFAULT_HERO_BY_ROLE[g.role] || 'hero_ly_thanh_van'),
      customName: g.custom_name,
      isUnlocked: Boolean(g.is_unlocked),
      level: Number(g.level),
      stats: {
        attack: Number(g.attack),
        defense: Number(g.defense),
        speed: Number(g.speed),
        leadership: Number(g.leadership),
      },
      skills: parseJson(g.skills, []),
      unlockedSlots: getUnlockedSkillSlots(unlocked.clearedChapters, Number(g.level)),
      updatedAt: g.updated_at,
    })),
    units: unitRows.map((u) => ({
      unitId: u.unit_id,
      isUnlocked: Boolean(u.is_unlocked),
      level: Number(u.level),
      skills: parseJson(u.skills, []),
      unlockedSlots: getUnlockedSkillSlots(unlocked.clearedChapters, Number(u.level)),
      updatedAt: u.updated_at,
    })),
    unlocked,
  };
}

// GET /api/player/profile — Tải toàn bộ tiến trình khi đăng nhập
router.get('/profile', requireAuth, async (req, res) => {
  try {
    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json(profile);
  } catch (err) {
    console.error('[PLAYER PROFILE GET]', err);
    return res.status(500).json({ message: 'Không thể tải dữ liệu tiến trình người chơi.' });
  }
});

// PUT /api/player/campaign — Đồng bộ tiến trình chiến dịch (có ràng buộc chống tự sửa vàng / nâng cấp miễn phí)
router.put('/campaign', requireAuth, async (req, res) => {
  try {
    await ensurePlayerProfile(req.user.id, req.user.displayName);
    const body = req.body || {};
    const prevProfile = await loadFullProfile(req.user.id, req.user.displayName);
    const prevCleared = Array.isArray(prevProfile.campaign.clearedStages) ? prevProfile.campaign.clearedStages : [];
    const prevGold = Math.max(0, Math.floor(Number(prevProfile.campaign.gold) || 0));
    const isFreshCloudAccount = prevCleared.length === 0 && prevGold === 0;

    const rawClearedStages = Array.isArray(body.clearedStages)
      ? Array.from(new Set(body.clearedStages.filter((id) => Boolean(CAMPAIGN_STAGE_BY_ID[id]))))
      : [];
    const requestedGold = Math.max(0, Math.floor(Number(body.gold) || 0));
    const isExplicitReset = requestedGold === 0 && rawClearedStages.length === 0;

    // Tài khoản đã có dữ liệu trên server không được tự bơm thêm ải qua PUT (phải qua POST /stage-clear), trừ trường hợp Reset về 0
    const clearedStages = isExplicitReset
      ? []
      : isFreshCloudAccount
        ? rawClearedStages
        : prevCleared;

    const rawStageStars = body.stageStars && typeof body.stageStars === 'object' ? body.stageStars : {};
    const stageStars = {};
    for (const sid of clearedStages) {
      const prevS = Number(prevProfile.campaign.stageStars?.[sid] || 0);
      const reqS = Math.max(1, Math.min(3, Math.floor(Number(rawStageStars?.[sid]) || 1)));
      stageStars[sid] = isFreshCloudAccount ? reqS : Math.max(1, prevS || reqS);
    }

    // Chống bơm vàng:
    // - Nếu là Reset: về 0.
    // - Nếu tài khoản mới đồng bộ từ localStorage: giới hạn tối đa hợp lý theo số ải đã vượt (<= 15.000 vàng).
    // - Nếu tài khoản đã có tiến trình server: PUT tuyệt đối không được tăng vàng (tăng vàng phải qua POST /stage-clear!).
    let gold = prevGold;
    if (isExplicitReset) {
      gold = 0;
    } else if (isFreshCloudAccount) {
      const maxMigrationGold = Math.min(
        15000,
        500 + clearedStages.reduce((sum, sid) => sum + Math.round((CAMPAIGN_STAGE_BY_ID[sid]?.rewardGold || 0) * 1.6), 0),
      );
      gold = Math.min(requestedGold, maxMigrationGold);
    } else {
      gold = Math.min(requestedGold, prevGold);
    }

    // Chống nâng cấp miễn phí qua PUT:
    // - Nếu Reset: đặt lại toàn bộ về Lv.1.
    // - Nếu đã có dữ liệu server: cấp nâng cấp không được vượt quá cấp đang lưu trên server (nâng cấp phải qua POST .../upgrade!).
    const defCit = createDefaultCitadelUpgrades();
    const prevTroops = prevProfile.campaign.troopUpgrades || { attack: 1, defense: 1, regen: 1 };
    const prevCit = prevProfile.campaign.citadelUpgrades || defCit;
    const incomingCitadel = body.citadelUpgrades && typeof body.citadelUpgrades === 'object' ? body.citadelUpgrades : prevCit;
    const safeCitadel = {};
    for (const k of Object.keys(defCit)) {
      const maxLv = CITADEL_UPGRADES[k]?.maxLevel || 20;
      const reqLv = Math.max(1, Math.min(maxLv, Math.floor(Number(incomingCitadel?.[k]) || 1)));
      if (isExplicitReset) safeCitadel[k] = 1;
      else if (isFreshCloudAccount) safeCitadel[k] = Math.min(reqLv, Math.min(maxLv, 1 + Math.floor(clearedStages.length / 2)));
      else safeCitadel[k] = Math.min(reqLv, Number(prevCit[k] || 1));
    }

    const clampTroopLv = (key) => {
      const reqLv = Math.max(1, Math.min(CAMPAIGN_ECONOMY.maxLevel, Math.floor(Number(body.troopUpgrades?.[key]) || 1)));
      if (isExplicitReset) return 1;
      if (isFreshCloudAccount) return Math.min(reqLv, Math.min(CAMPAIGN_ECONOMY.maxLevel, 1 + clearedStages.length));
      return Math.min(reqLv, Number(prevTroops[key] || 1));
    };
    const troopUpgrades = {
      attack: clampTroopLv('attack'),
      defense: clampTroopLv('defense'),
      regen: clampTroopLv('regen'),
      citadel: safeCitadel,
    };

    const unlockedMeta = getUnlockedContent(clearedStages);
    const unlockedChapters = Math.max(1, Math.min(CAMPAIGN_CHAPTERS.length, unlockedMeta.clearedChapters + 1));

    await pool.query(
      `UPDATE player_campaign
       SET gold = ?, unlocked_chapters = ?, cleared_stages = ?, stage_stars = ?, troop_upgrades = ?
       WHERE user_id = ?`,
      [gold, unlockedChapters, JSON.stringify(clearedStages), JSON.stringify(stageStars), JSON.stringify(troopUpgrades), req.user.id],
    );

    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json(profile);
  } catch (err) {
    console.error('[PLAYER CAMPAIGN PUT]', err);
    return res.status(500).json({ message: 'Không thể lưu tiến trình chiến dịch.' });
  }
});

// POST /api/player/campaign/stage-clear — Ghi nhận thắng ải & cộng vàng chuẩn server
router.post('/campaign/stage-clear', requireAuth, async (req, res) => {
  try {
    const stageId = String(req.body?.stageId || '');
    const stage = CAMPAIGN_STAGE_BY_ID[stageId];
    if (!stage) return res.status(400).json({ message: 'Ải không tồn tại.' });

    const stars = Math.max(1, Math.min(3, Math.floor(Number(req.body?.stars) || 1)));
    const profileBefore = await loadFullProfile(req.user.id, req.user.displayName);
    const cleared = [...profileBefore.campaign.clearedStages];
    const stageStars = { ...profileBefore.campaign.stageStars };
    const isFirstClear = !cleared.includes(stageId);

    const starBonus = CAMPAIGN_ECONOMY.starBonusRatio[stars] || 0;
    const earnedGold = isFirstClear
      ? Math.round(stage.rewardGold * (1 + starBonus))
      : Math.round(stage.rewardGold * CAMPAIGN_ECONOMY.replayGoldRatio);

    if (isFirstClear) cleared.push(stageId);
    stageStars[stageId] = Math.max(Number(stageStars[stageId] || 0), stars);

    await pool.query(
      'UPDATE player_campaign SET gold = gold + ?, cleared_stages = ?, stage_stars = ? WHERE user_id = ?',
      [earnedGold, JSON.stringify(cleared), JSON.stringify(stageStars), req.user.id],
    );

    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ reward: { stageId, stars, isFirstClear, earnedGold }, profile });
  } catch (err) {
    console.error('[PLAYER STAGE CLEAR]', err);
    return res.status(500).json({ message: 'Không thể ghi nhận chiến thắng.' });
  }
});

// POST /api/player/troops/:statKey/upgrade — Nâng cấp 1 trong 3 nhánh lính (attack/defense/regen)
router.post('/troops/:statKey/upgrade', requireAuth, async (req, res) => {
  try {
    const statKey = String(req.params.statKey || '');
    if (!CAMPAIGN_ECONOMY.troopUpgrades[statKey]) {
      return res.status(400).json({ message: 'Nhánh nâng cấp lính không hợp lệ.' });
    }
    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const curLv = Number(profile.campaign.troopUpgrades[statKey] || 1);
    const cost = getTroopUpgradeCost(curLv);
    if (cost === null) return res.status(400).json({ message: 'Đã đạt cấp tối đa.' });
    if (profile.campaign.gold < cost) return res.status(400).json({ message: 'Không đủ vàng để nâng cấp.' });

    const nextUpgrades = {
      ...profile.campaign.troopUpgrades,
      [statKey]: curLv + 1,
      citadel: profile.campaign.citadelUpgrades,
    };
    await pool.query(
      'UPDATE player_campaign SET gold = gold - ?, troop_upgrades = ? WHERE user_id = ?',
      [cost, JSON.stringify(nextUpgrades), req.user.id],
    );

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ cost, level: curLv + 1, profile: updated });
  } catch (err) {
    console.error('[PLAYER TROOP UPGRADE]', err);
    return res.status(500).json({ message: 'Không thể nâng cấp quân đội.' });
  }
});

// POST /api/player/citadel/:branchKey/upgrade — Nâng cấp 1 trong 6 nhánh Công nghệ Thành Trì
router.post('/citadel/:branchKey/upgrade', requireAuth, async (req, res) => {
  try {
    const branchKey = String(req.params.branchKey || '');
    if (!CITADEL_UPGRADES[branchKey]) {
      return res.status(400).json({ message: 'Nhánh nâng cấp thành trì không hợp lệ.' });
    }
    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const curLv = Number(profile.campaign.citadelUpgrades?.[branchKey] || 1);
    const cost = getCitadelUpgradeCost(branchKey, curLv);
    if (cost === null) return res.status(400).json({ message: 'Đã đạt cấp tối đa.' });
    if (profile.campaign.gold < cost) return res.status(400).json({ message: 'Không đủ vàng để nâng cấp.' });

    const nextCitadel = { ...profile.campaign.citadelUpgrades, [branchKey]: curLv + 1 };
    const nextPayload = { ...profile.campaign.troopUpgrades, citadel: nextCitadel };
    await pool.query(
      'UPDATE player_campaign SET gold = gold - ?, troop_upgrades = ? WHERE user_id = ?',
      [cost, JSON.stringify(nextPayload), req.user.id],
    );

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ branchKey, cost, level: curLv + 1, profile: updated });
  } catch (err) {
    console.error('[PLAYER CITADEL UPGRADE]', err);
    return res.status(500).json({ message: 'Không thể nâng cấp thành trì.' });
  }
});

// PATCH /api/player/generals/:role/appoint — Bổ nhiệm võ tướng từ Dàn 12 Võ Tướng lên chức vụ đã mở khóa
router.patch('/generals/:role/appoint', requireAuth, async (req, res) => {
  try {
    const role = String(req.params.role || '');
    if (!GENERAL_UNLOCK_CHAPTER[role]) return res.status(404).json({ message: 'Không tìm thấy chức vụ tướng.' });
    const heroId = String(req.body?.heroId || '').trim();
    const hero = GENERAL_HERO_BY_ID[heroId];
    if (!hero) return res.status(400).json({ message: 'Võ tướng không tồn tại trong danh sách.' });

    const profileBefore = await loadFullProfile(req.user.id, req.user.displayName);
    const targetRole = profileBefore.generals.find((g) => g.role === role);
    if (!targetRole?.isUnlocked) {
      return res.status(403).json({ message: 'Chức vụ này chưa được mở khóa. Hãy hoàn thành ải Chiến Dịch để mở!' });
    }

    // Nếu võ tướng này đang giữ 1 chức vụ khác -> hoán đổi vị trí mượt mà để không trùng 1 người giữ 2 chức!
    const prevHeroId = targetRole.heroId || DEFAULT_HERO_BY_ROLE[role];
    const conflict = profileBefore.generals.find((g) => g.role !== role && g.heroId === heroId);
    if (conflict) {
      await pool.query(
        'UPDATE player_generals SET hero_id = ?, custom_name = ? WHERE user_id = ? AND role = ?',
        [prevHeroId, GENERAL_HERO_BY_ID[prevHeroId]?.name || null, req.user.id, conflict.role],
      );
    }

    await pool.query(
      'UPDATE player_generals SET hero_id = ?, custom_name = ? WHERE user_id = ? AND role = ?',
      [heroId, hero.name, req.user.id, role],
    );

    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ profile, appointedHero: hero });
  } catch (err) {
    console.error('[PLAYER GENERAL APPOINT]', err);
    return res.status(500).json({ message: 'Không thể bổ nhiệm võ tướng.' });
  }
});

// PATCH /api/player/generals/:role/rename — Đặt tên tùy chỉnh cho tướng
router.patch('/generals/:role/rename', requireAuth, async (req, res) => {
  try {
    const role = String(req.params.role || '');
    if (!GENERAL_UNLOCK_CHAPTER[role]) return res.status(404).json({ message: 'Không tìm thấy vị trí tướng.' });
    const customName = String(req.body?.name || req.body?.customName || '').trim().slice(0, 80);
    if (customName.length < 2) {
      return res.status(400).json({ message: 'Tên tướng phải có ít nhất 2 ký tự.' });
    }

    await ensurePlayerProfile(req.user.id, req.user.displayName);
    await pool.query(
      'UPDATE player_generals SET custom_name = ? WHERE user_id = ? AND role = ?',
      [customName, req.user.id, role],
    );

    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ profile });
  } catch (err) {
    console.error('[PLAYER GENERAL RENAME]', err);
    return res.status(500).json({ message: 'Không thể đổi tên tướng.' });
  }
});

// POST /api/player/generals/:role/upgrade — Nâng cấp cấp độ & chỉ số tướng
router.post('/generals/:role/upgrade', requireAuth, async (req, res) => {
  try {
    const role = String(req.params.role || '');
    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const general = profile.generals.find((g) => g.role === role);
    if (!general) return res.status(404).json({ message: 'Không tìm thấy tướng.' });

    const cost = getGeneralUpgradeCost(general.level);
    if (cost === null) return res.status(400).json({ message: 'Tướng đã đạt cấp tối đa.' });
    if (profile.campaign.gold < cost) return res.status(400).json({ message: 'Không đủ vàng để nâng cấp tướng.' });

    const nextLv = general.level + 1;
    const nextStats = statsForGeneralLevel(role, nextLv);
    await pool.query('UPDATE player_campaign SET gold = gold - ? WHERE user_id = ?', [cost, req.user.id]);
    await pool.query(
      `UPDATE player_generals
       SET level = ?, attack = ?, defense = ?, speed = ?, leadership = ?
       WHERE user_id = ? AND role = ?`,
      [nextLv, nextStats.attack, nextStats.defense, nextStats.speed, nextStats.leadership, req.user.id, role],
    );

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ cost, level: nextLv, stats: nextStats, profile: updated });
  } catch (err) {
    console.error('[PLAYER GENERAL UPGRADE]', err);
    return res.status(500).json({ message: 'Không thể nâng cấp tướng.' });
  }
});

// POST /api/player/generals/:role/skills — Học kỹ năng mới cho tướng (có kiểm tra ô kỹ năng)
router.post('/generals/:role/skills', requireAuth, async (req, res) => {
  try {
    const role = String(req.params.role || '');
    const skillId = String(req.body?.skillId || '');
    const replaceSkillId = req.body?.replaceSkillId ? String(req.body.replaceSkillId) : null;
    const skill = GENERAL_SKILLS[skillId];
    if (!skill) return res.status(400).json({ message: 'Kỹ năng tướng không hợp lệ.' });

    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const general = profile.generals.find((g) => g.role === role);
    if (!general) return res.status(404).json({ message: 'Không tìm thấy tướng.' });

    const baseSkills = replaceSkillId
      ? general.skills.filter((id) => id !== replaceSkillId)
      : [...general.skills];

    const check = canEquipSkill({
      entityType: 'GENERAL',
      entityId: role,
      equippedIds: baseSkills,
      skillId,
      unlockedSlots: general.unlockedSlots,
      maxSkillTier: Math.max(1, profile.unlocked.skillTier || 0),
    });
    if (!check.ok) return res.status(400).json({ message: check.reason });

    const cost = Number(skill.learnCostGold || 0);
    if (profile.campaign.gold < cost) return res.status(400).json({ message: 'Không đủ vàng để học kỹ năng này.' });

    const nextSkills = [...baseSkills, skillId];
    await pool.query('UPDATE player_campaign SET gold = gold - ? WHERE user_id = ?', [cost, req.user.id]);
    await pool.query(
      'UPDATE player_generals SET skills = ? WHERE user_id = ? AND role = ?',
      [JSON.stringify(nextSkills), req.user.id, role],
    );

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ cost, skills: nextSkills, profile: updated });
  } catch (err) {
    console.error('[PLAYER GENERAL SKILL]', err);
    return res.status(500).json({ message: 'Không thể học kỹ năng cho tướng.' });
  }
});

// POST /api/player/units/:unitId/upgrade — Nâng cấp cấp độ binh chủng
router.post('/units/:unitId/upgrade', requireAuth, async (req, res) => {
  try {
    const unitId = String(req.params.unitId || '').toUpperCase();
    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const unit = profile.units.find((u) => u.unitId === unitId);
    if (!unit) return res.status(404).json({ message: 'Không tìm thấy binh chủng.' });

    const cost = getTroopUpgradeCost(unit.level);
    if (cost === null) return res.status(400).json({ message: 'Binh chủng đã đạt cấp tối đa.' });
    if (profile.campaign.gold < cost) return res.status(400).json({ message: 'Không đủ vàng để nâng cấp binh chủng.' });

    const nextLv = unit.level + 1;
    await pool.query('UPDATE player_campaign SET gold = gold - ? WHERE user_id = ?', [cost, req.user.id]);
    await pool.query(
      'UPDATE player_units SET level = ? WHERE user_id = ? AND unit_id = ?',
      [nextLv, req.user.id, unitId],
    );

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ cost, level: nextLv, profile: updated });
  } catch (err) {
    console.error('[PLAYER UNIT UPGRADE]', err);
    return res.status(500).json({ message: 'Không thể nâng cấp binh chủng.' });
  }
});

// POST /api/player/units/:unitId/skills — Học kỹ năng mới cho binh chủng
router.post('/units/:unitId/skills', requireAuth, async (req, res) => {
  try {
    const unitId = String(req.params.unitId || '').toUpperCase();
    const skillId = String(req.body?.skillId || '');
    const replaceSkillId = req.body?.replaceSkillId ? String(req.body.replaceSkillId) : null;
    const skill = UNIT_SKILLS[skillId];
    if (!skill) return res.status(400).json({ message: 'Kỹ năng binh chủng không hợp lệ.' });

    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const unit = profile.units.find((u) => u.unitId === unitId);
    if (!unit) return res.status(404).json({ message: 'Không tìm thấy binh chủng.' });

    const baseSkills = replaceSkillId
      ? unit.skills.filter((id) => id !== replaceSkillId)
      : [...unit.skills];

    const check = canEquipSkill({
      entityType: 'UNIT',
      entityId: unitId,
      equippedIds: baseSkills,
      skillId,
      unlockedSlots: unit.unlockedSlots,
      maxSkillTier: Math.max(1, profile.unlocked.skillTier || 0),
    });
    if (!check.ok) return res.status(400).json({ message: check.reason });

    const cost = Number(skill.learnCostGold || 0);
    if (profile.campaign.gold < cost) return res.status(400).json({ message: 'Không đủ vàng để học kỹ năng này.' });

    const nextSkills = [...baseSkills, skillId];
    await pool.query('UPDATE player_campaign SET gold = gold - ? WHERE user_id = ?', [cost, req.user.id]);
    await pool.query(
      'UPDATE player_units SET skills = ? WHERE user_id = ? AND unit_id = ?',
      [JSON.stringify(nextSkills), req.user.id, unitId],
    );

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ cost, skills: nextSkills, profile: updated });
  } catch (err) {
    console.error('[PLAYER UNIT SKILL]', err);
    return res.status(500).json({ message: 'Không thể học kỹ năng cho binh chủng.' });
  }
});

export default router;
