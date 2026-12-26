import { Router } from 'express';
import {
  ALL_PLAYABLE_HERO_BY_ID,
  APPRENTICE_HERO_BY_ID,
  DEFAULT_APPRENTICE_BY_ROLE,
  DEFAULT_HERO_BY_ROLE,
  GACHA_PITY_RULES,
  GEAR_SLOTS,
  GENERAL_HERO_BY_ID,
  GENERAL_HERO_ROSTER,
  HERO_RARITY_META,
  REVIVE_ELIXIR_META,
  STAR_UPGRADE_RULES,
  getGearUpgradeCost,
  getHeroReviveCost,
  isApprenticeHero,
  isRoleProvisional,
  resolveHeroDisplayName,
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

  const { wallet: heroWallet, ownedHeroes } = await syncHeroWalletAndUnlocks(userId, clearedStages);
  const ownedHeroIdSet = new Set(ownedHeroes.map((h) => h.heroId));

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
    generals: genRows.map((g) => {
      const isUnlocked = Boolean(g.is_unlocked);
      const isProvisional = !isUnlocked && isRoleProvisional(g.role);
      let resolvedHeroId;
      if (isProvisional) {
        if (g.hero_id && (ownedHeroIdSet.has(g.hero_id) || APPRENTICE_HERO_BY_ID[g.hero_id])) {
          resolvedHeroId = g.hero_id;
        } else {
          resolvedHeroId = DEFAULT_APPRENTICE_BY_ROLE[g.role] || 'apprentice_hieu_uy';
        }
      } else {
        resolvedHeroId = (g.hero_id && ALL_PLAYABLE_HERO_BY_ID[g.hero_id])
          ? g.hero_id
          : (DEFAULT_HERO_BY_ROLE[g.role] || 'hero_ly_thanh_van');
      }
      const heroObj = ALL_PLAYABLE_HERO_BY_ID[resolvedHeroId] || GENERAL_HERO_ROSTER[0];
      return {
        role: g.role,
        roleName: GENERAL_UNLOCK_CHAPTER[g.role]?.roleName || g.role,
        customizableName: Boolean(GENERAL_UNLOCK_CHAPTER[g.role]?.customizableName),
        heroId: resolvedHeroId,
        customName: isProvisional && heroObj.isApprentice ? heroObj.name : resolveHeroDisplayName(g.custom_name, heroObj),
        isUnlocked,
        isProvisional,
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
      };
    }),
    units: unitRows.map((u) => ({
      unitId: u.unit_id,
      isUnlocked: Boolean(u.is_unlocked),
      level: Number(u.level),
      skills: parseJson(u.skills, []),
      unlockedSlots: getUnlockedSkillSlots(unlocked.clearedChapters, Number(u.level)),
      updatedAt: u.updated_at,
    })),
    heroWallet,
    ownedHeroes,
    unlocked,
  };
}

function todayDateKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function syncHeroWalletAndUnlocks(userId, clearedStages = []) {
  await pool.query(
    `INSERT IGNORE INTO player_hero_wallet
      (user_id, recruit_orders, chests, universal_shards, forge_stones, revive_elixirs, pity_sr, pity_ur, claimed_stage_rewards)
     VALUES (?, 3, 1, 10, 15, 2, 0, 0, '[]')`,
    [userId],
  );
  // Tặng sẵn tướng khởi đầu Lý Thanh Vân
  await pool.query(
    `INSERT IGNORE INTO player_heroes (user_id, hero_id, stars, shards, weapon_lv, armor_lv, relic_lv)
     VALUES (?, 'hero_ly_thanh_van', 1, 0, 1, 1, 1)`,
    [userId],
  );

  const [wRows] = await pool.query(
    'SELECT recruit_orders, chests, universal_shards, forge_stones, pity_sr, pity_ur, last_event_claim_date, claimed_stage_rewards FROM player_hero_wallet WHERE user_id = ? LIMIT 1',
    [userId],
  );
  const w = wRows[0] || {};
  const claimedSet = new Set(parseJson(w.claimed_stage_rewards, []));
  const stageList = Array.isArray(clearedStages) ? clearedStages : [];
  let bonusChests = 0;
  let changed = false;

  for (const stId of stageList) {
    if (!stId) continue;
    const stageHero = GENERAL_HERO_ROSTER.find((h) => h.unlockStageId === stId);
    if (!claimedSet.has(stId)) {
      claimedSet.add(stId);
      bonusChests += 1;
      changed = true;
      if (stageHero) {
        await pool.query(
          `INSERT INTO player_heroes (user_id, hero_id, stars, shards, weapon_lv, armor_lv, relic_lv)
           VALUES (?, ?, 1, 0, 1, 1, 1)
           ON DUPLICATE KEY UPDATE shards = shards + ?`,
          [userId, stageHero.id, HERO_RARITY_META[stageHero.rarity]?.dupShards || 18],
        );
      }
    } else if (stageHero) {
      // Cấp bù an toàn cho người chơi đã vượt ải trước khi bổ sung tướng mốc ải (không cộng trùng mảnh)
      await pool.query(
        `INSERT IGNORE INTO player_heroes (user_id, hero_id, stars, shards, weapon_lv, armor_lv, relic_lv)
         VALUES (?, ?, 1, 0, 1, 1, 1)`,
        [userId, stageHero.id],
      );
    }
  }

  if (changed) {
    await pool.query(
      'UPDATE player_hero_wallet SET chests = chests + ?, claimed_stage_rewards = ? WHERE user_id = ?',
      [bonusChests, JSON.stringify(Array.from(claimedSet)), userId],
    );
  }

  const [wFreshRows] = await pool.query(
    'SELECT recruit_orders, chests, universal_shards, forge_stones, revive_elixirs, ad_revive_date, ad_revive_count, pity_sr, pity_ur, last_event_claim_date FROM player_hero_wallet WHERE user_id = ? LIMIT 1',
    [userId],
  );
  const wf = wFreshRows[0] || w;
  const [heroRows] = await pool.query(
    'SELECT hero_id, stars, shards, weapon_lv, armor_lv, relic_lv, is_fallen, fallen_at, fallen_reason, unlocked_at FROM player_heroes WHERE user_id = ? ORDER BY unlocked_at ASC',
    [userId],
  );

  const today = todayDateKey();
  const adReviveToday = wf.ad_revive_date === today ? Number(wf.ad_revive_count || 0) : 0;
  const adReviveLimit = Number(REVIVE_ELIXIR_META.dailyAdLimit || 3);
  return {
    wallet: {
      recruitOrders: Number(wf.recruit_orders || 0),
      chests: Number(wf.chests || 0),
      universalShards: Number(wf.universal_shards || 0),
      forgeStones: Number(wf.forge_stones || 0),
      reviveElixirs: Number(wf.revive_elixirs ?? 2),
      adReviveToday,
      adReviveLimit,
      canWatchAdRevive: adReviveToday < adReviveLimit,
      pitySr: Number(wf.pity_sr || 0),
      pityUr: Number(wf.pity_ur || 0),
      lastEventClaimDate: wf.last_event_claim_date || null,
      canClaimDailyEvent: wf.last_event_claim_date !== today,
    },
    ownedHeroes: heroRows.map((r) => ({
      heroId: r.hero_id,
      stars: Number(r.stars || 1),
      shards: Number(r.shards || 0),
      weaponLv: Number(r.weapon_lv || 1),
      armorLv: Number(r.armor_lv || 1),
      relicLv: Number(r.relic_lv || 1),
      isFallen: Boolean(r.is_fallen),
      fallenAt: r.fallen_at || null,
      fallenReason: r.fallen_reason || null,
      unlockedAt: r.unlocked_at,
    })),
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

// PATCH /api/player/generals/:role/appoint — Bổ nhiệm võ tướng (hoặc Tướng Tập Sự) lên chức vụ chính thức / tạm quyền
router.patch('/generals/:role/appoint', requireAuth, async (req, res) => {
  try {
    const role = String(req.params.role || '');
    if (!GENERAL_UNLOCK_CHAPTER[role]) return res.status(404).json({ message: 'Không tìm thấy chức vụ tướng.' });
    const heroId = String(req.body?.heroId || '').trim();
    const hero = ALL_PLAYABLE_HERO_BY_ID[heroId];
    if (!hero) return res.status(400).json({ message: 'Võ tướng không tồn tại trong danh sách.' });

    const profileBefore = await loadFullProfile(req.user.id, req.user.displayName);
    const targetRole = profileBefore.generals.find((g) => g.role === role);
    if (!targetRole?.isUnlocked && !targetRole?.isProvisional) {
      return res.status(403).json({ message: 'Chức vụ này chưa được mở khóa. Hãy hoàn thành ải Chiến Dịch để mở!' });
    }
    const isApp = isApprenticeHero(heroId);
    const ownsHero = isApp || (profileBefore.ownedHeroes || []).some((h) => h.heroId === heroId);
    if (!ownsHero) {
      return res.status(403).json({ message: `Bạn chưa sở hữu võ tướng ${hero.name}. Hãy vượt ải hoặc Chiêu Mộ tại Điểm Tướng Đài!` });
    }

    // Nếu võ tướng này đang giữ 1 chức vụ khác -> hoán đổi vị trí mượt mà để không trùng 1 người giữ 2 chức!
    const prevHeroId = targetRole.heroId || DEFAULT_HERO_BY_ROLE[role];
    const conflict = !isApp
      ? profileBefore.generals.find((g) => g.role !== role && (g.isUnlocked || g.isProvisional) && g.heroId === heroId)
      : null;
    if (conflict) {
      const swapHeroId = (conflict.isProvisional && isApprenticeHero(prevHeroId))
        ? prevHeroId
        : (ALL_PLAYABLE_HERO_BY_ID[prevHeroId] ? prevHeroId : (DEFAULT_APPRENTICE_BY_ROLE[conflict.role] || DEFAULT_HERO_BY_ROLE[conflict.role]));
      await pool.query(
        'UPDATE player_generals SET hero_id = ?, custom_name = ? WHERE user_id = ? AND role = ?',
        [swapHeroId, ALL_PLAYABLE_HERO_BY_ID[swapHeroId]?.name || null, req.user.id, conflict.role],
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

// ============================================================================
// ĐIỂM TƯỚNG ĐÀI: SỰ KIỆN LỆNH CHIÊU MỘ · MỞ RƯƠNG · CHIÊU MỘ GACHA · SAO · TRANG BỊ
// ============================================================================
function pickHeroByRarity(rarity, ownedSet = null) {
  const poolList = GENERAL_HERO_ROSTER.filter((h) => h.rarity === rarity);
  const list = poolList.length ? poolList : GENERAL_HERO_ROSTER;
  // Chống trùng công bằng cho SSR & UR: nếu còn tướng chưa sở hữu cùng bậc -> 70% ưu tiên mở tướng mới
  if (ownedSet && (rarity === 'SSR' || rarity === 'UR')) {
    const unowned = list.filter((h) => !ownedSet.has(h.id));
    if (unowned.length && Math.random() < (GACHA_PITY_RULES.newHeroPriorityChance || 0.7)) {
      return unowned[Math.floor(Math.random() * unowned.length)];
    }
  }
  return list[Math.floor(Math.random() * list.length)];
}

function rollOneGachaHero(pitySr, pityUr, ownedSet = null) {
  const nextSr = pitySr + 1;
  const nextUr = pityUr + 1;
  let rarity = 'R';
  if (nextUr >= GACHA_PITY_RULES.urGuaranteedAt) {
    rarity = 'UR';
  } else if (nextSr >= GACHA_PITY_RULES.srOrHigherAt) {
    // Bảo hiểm lượt 10: 68% SSR, 24% SR, 8% UR
    const pr = Math.random() * 100;
    rarity = pr < 8 ? 'UR' : pr < 76 ? 'SSR' : 'SR';
  } else {
    const r = Math.random() * 100;
    if (r < HERO_RARITY_META.UR.rate) rarity = 'UR';
    else if (r < HERO_RARITY_META.UR.rate + HERO_RARITY_META.SSR.rate) rarity = 'SSR';
    else if (r < HERO_RARITY_META.UR.rate + HERO_RARITY_META.SSR.rate + HERO_RARITY_META.SR.rate) rarity = 'SR';
    else rarity = 'R';
  }
  const hero = pickHeroByRarity(rarity, ownedSet);
  return {
    hero,
    rarity,
    nextPitySr: (rarity === 'SSR' || rarity === 'UR') ? 0 : (nextSr >= GACHA_PITY_RULES.srOrHigherAt ? 0 : nextSr),
    nextPityUr: rarity === 'UR' ? 0 : nextUr,
  };
}

// POST /api/player/heroes/claim-daily-event — Nhận Quà Sự Kiện Hàng Ngày (Lệnh Chiêu Mộ + Rương + Đá Rèn)
router.post('/heroes/claim-daily-event', requireAuth, async (req, res) => {
  try {
    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const today = todayDateKey();
    if (!profile.heroWallet?.canClaimDailyEvent) {
      return res.status(400).json({ message: 'Hôm nay bạn đã nhận Quà Sự Kiện Chiêu Mộ rồi. Hẹn ngày mai nhé!' });
    }
    const reward = { recruitOrders: 2, chests: 1, forgeStones: 10, reviveElixirs: 1 };
    await pool.query(
      `UPDATE player_hero_wallet
       SET recruit_orders = recruit_orders + ?, chests = chests + ?, forge_stones = forge_stones + ?, revive_elixirs = revive_elixirs + ?, last_event_claim_date = ?
       WHERE user_id = ?`,
      [reward.recruitOrders, reward.chests, reward.forgeStones, reward.reviveElixirs, today, req.user.id],
    );
    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ ok: true, reward, profile: updated });
  } catch (err) {
    console.error('[HEROES DAILY EVENT]', err);
    return res.status(500).json({ message: 'Không thể nhận quà sự kiện hôm nay.' });
  }
});

// POST /api/player/heroes/open-chest — Mở Rương Chiến Lợi Phẩm (nhận Lệnh Chiêu Mộ, Mảnh Vạn Năng, Đá Rèn, Vàng)
router.post('/heroes/open-chest', requireAuth, async (req, res) => {
  try {
    const reqCount = Number(req.body?.count) === 5 ? 5 : 1;
    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const avail = Number(profile.heroWallet?.chests || 0);
    if (avail <= 0) return res.status(400).json({ message: 'Bạn chưa có Rương nào. Hãy vượt ải Chiến Dịch hoặc nhận Sự Kiện hàng ngày!' });
    const openCount = Math.min(reqCount, avail);

    let addOrders = 0;
    let addUniversal = 0;
    let addStones = 0;
    let addElixirs = 0;
    let addGold = 0;
    const drops = [];

    for (let i = 0; i < openCount; i += 1) {
      const r = Math.random() * 100;
      if (r < 42) {
        const n = r < 10 ? 3 : r < 24 ? 2 : 1;
        addOrders += n;
        drops.push({ kind: 'ORDER', icon: '🎟️', label: `Lệnh Chiêu Mộ ×${n}`, rarity: n >= 3 ? 'SSR' : n === 2 ? 'SR' : 'R' });
      } else if (r < 62) {
        const n = 6 + Math.floor(Math.random() * 10);
        addUniversal += n;
        drops.push({ kind: 'SHARD', icon: '💎', label: `Mảnh Vạn Năng ×${n}`, rarity: n >= 12 ? 'SSR' : 'SR' });
      } else if (r < 78) {
        const n = 8 + Math.floor(Math.random() * 11);
        addStones += n;
        drops.push({ kind: 'STONE', icon: '⚒️', label: `Đá Rèn Trang Bị ×${n}`, rarity: 'R' });
      } else if (r < 92) {
        addElixirs += 1;
        drops.push({ kind: 'ELIXIR', icon: REVIVE_ELIXIR_META.icon, label: `${REVIVE_ELIXIR_META.name} ×1`, rarity: 'SSR' });
      } else {
        const n = 250 + Math.floor(Math.random() * 351);
        addGold += n;
        drops.push({ kind: 'GOLD', icon: '🪙', label: `Vàng Quân Nhu +${n}`, rarity: 'SR' });
      }
    }

    await pool.query(
      `UPDATE player_hero_wallet
       SET chests = chests - ?, recruit_orders = recruit_orders + ?, universal_shards = universal_shards + ?, forge_stones = forge_stones + ?, revive_elixirs = revive_elixirs + ?
       WHERE user_id = ?`,
      [openCount, addOrders, addUniversal, addStones, addElixirs, req.user.id],
    );
    if (addGold > 0) {
      await pool.query('UPDATE player_campaign SET gold = gold + ? WHERE user_id = ?', [addGold, req.user.id]);
    }
    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({
      ok: true,
      opened: openCount,
      drops,
      summary: { recruitOrders: addOrders, universalShards: addUniversal, forgeStones: addStones, reviveElixirs: addElixirs, gold: addGold },
      profile: updated,
    });
  } catch (err) {
    console.error('[HEROES OPEN CHEST]', err);
    return res.status(500).json({ message: 'Không thể mở rương lúc này.' });
  }
});

// POST /api/player/heroes/recruit — Chiêu Mộ Võ Tướng (1 hoặc 10 lượt, có Bảo Hiểm SSR 10 / UR 40 & đổi trùng ra Mảnh)
router.post('/heroes/recruit', requireAuth, async (req, res) => {
  try {
    const count = Number(req.body?.count) === 10 ? 10 : 1;
    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const orders = Number(profile.heroWallet?.recruitOrders || 0);
    if (orders < count) {
      return res.status(400).json({ message: `Cần ${count} Lệnh Chiêu Mộ (hiện có ${orders}). Hãy mở Rương hoặc nhận Sự Kiện hàng ngày!` });
    }

    let pitySr = Number(profile.heroWallet?.pitySr || 0);
    let pityUr = Number(profile.heroWallet?.pityUr || 0);
    const ownedSet = new Set((profile.ownedHeroes || []).map((h) => h.heroId));
    const results = [];
    let totalUniversalGain = 0;

    for (let i = 0; i < count; i += 1) {
      const rolled = rollOneGachaHero(pitySr, pityUr, ownedSet);
      pitySr = rolled.nextPitySr;
      pityUr = rolled.nextPityUr;
      const hero = rolled.hero;
      const rMeta = HERO_RARITY_META[hero.rarity] || HERO_RARITY_META.R;
      const isDuplicate = ownedSet.has(hero.id);

      if (isDuplicate) {
        totalUniversalGain += rMeta.dupUniversal;
        await pool.query(
          'UPDATE player_heroes SET shards = shards + ? WHERE user_id = ? AND hero_id = ?',
          [rMeta.dupShards, req.user.id, hero.id],
        );
      } else {
        ownedSet.add(hero.id);
        await pool.query(
          `INSERT INTO player_heroes (user_id, hero_id, stars, shards, weapon_lv, armor_lv, relic_lv)
           VALUES (?, ?, 1, 0, 1, 1, 1)
           ON DUPLICATE KEY UPDATE shards = shards + ?`,
          [req.user.id, hero.id, rMeta.dupShards],
        );
      }

      results.push({
        heroId: hero.id,
        name: hero.name,
        title: hero.title,
        portrait: hero.portrait,
        rarity: hero.rarity,
        isNew: !isDuplicate,
        shardsGained: isDuplicate ? rMeta.dupShards : 0,
        universalGained: isDuplicate ? rMeta.dupUniversal : 0,
      });
    }

    await pool.query(
      `UPDATE player_hero_wallet
       SET recruit_orders = recruit_orders - ?, universal_shards = universal_shards + ?, pity_sr = ?, pity_ur = ?
       WHERE user_id = ?`,
      [count, totalUniversalGain, pitySr, pityUr, req.user.id],
    );

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ ok: true, count, results, profile: updated });
  } catch (err) {
    console.error('[HEROES RECRUIT]', err);
    return res.status(500).json({ message: 'Không thể thực hiện chiêu mộ lúc này.' });
  }
});

// POST /api/player/heroes/:heroId/star-up — Đột Phá Sao (1★ -> 5★) dùng Mảnh riêng + bù Mảnh Vạn Năng + Vàng
router.post('/heroes/:heroId/star-up', requireAuth, async (req, res) => {
  try {
    const heroId = String(req.params.heroId || '').trim();
    if (!GENERAL_HERO_BY_ID[heroId]) return res.status(404).json({ message: 'Không tìm thấy võ tướng.' });

    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const owned = (profile.ownedHeroes || []).find((h) => h.heroId === heroId);
    if (!owned) return res.status(403).json({ message: 'Bạn chưa sở hữu võ tướng này.' });
    if (owned.stars >= STAR_UPGRADE_RULES.maxStars) {
      return res.status(400).json({ message: 'Võ tướng đã đạt tối đa 5★ Cực Phẩm!' });
    }

    const rule = STAR_UPGRADE_RULES.costs[owned.stars];
    const needShards = Number(rule?.shards || 20);
    const needGold = Number(rule?.gold || 300);
    const haveHeroShards = Number(owned.shards || 0);
    const haveUni = Number(profile.heroWallet?.universalShards || 0);

    if (haveHeroShards + haveUni < needShards) {
      return res.status(400).json({ message: `Thiếu mảnh đột phá! Cần ${needShards} mảnh (đang có ${haveHeroShards} mảnh riêng + ${haveUni} mảnh vạn năng).` });
    }
    if (profile.campaign.gold < needGold) {
      return res.status(400).json({ message: `Không đủ vàng (cần ${needGold} vàng).` });
    }

    const useHeroShards = Math.min(haveHeroShards, needShards);
    const useUniShards = needShards - useHeroShards;
    const nextStars = owned.stars + 1;

    await pool.query('UPDATE player_campaign SET gold = gold - ? WHERE user_id = ?', [needGold, req.user.id]);
    await pool.query(
      'UPDATE player_heroes SET stars = ?, shards = shards - ? WHERE user_id = ? AND hero_id = ?',
      [nextStars, useHeroShards, req.user.id, heroId],
    );
    if (useUniShards > 0) {
      await pool.query(
        'UPDATE player_hero_wallet SET universal_shards = universal_shards - ? WHERE user_id = ?',
        [useUniShards, req.user.id],
      );
    }

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ ok: true, heroId, stars: nextStars, profile: updated });
  } catch (err) {
    console.error('[HEROES STAR UP]', err);
    return res.status(500).json({ message: 'Không thể đột phá sao cho võ tướng.' });
  }
});

// POST /api/player/heroes/:heroId/upgrade-gear — Rèn Nâng Bậc 3 Ô Trang Bị (Vũ Khí · Chiến Giáp · Bảo Vật)
router.post('/heroes/:heroId/upgrade-gear', requireAuth, async (req, res) => {
  try {
    const heroId = String(req.params.heroId || '').trim();
    const slotKey = String(req.body?.slot || '').trim();
    const slotMeta = GEAR_SLOTS.find((s) => s.key === slotKey);
    if (!GENERAL_HERO_BY_ID[heroId] || !slotMeta) {
      return res.status(400).json({ message: 'Võ tướng hoặc ô trang bị không hợp lệ.' });
    }

    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const owned = (profile.ownedHeroes || []).find((h) => h.heroId === heroId);
    if (!owned) return res.status(403).json({ message: 'Bạn chưa sở hữu võ tướng này.' });

    const curLv = Number(owned[`${slotKey}Lv`] || 1);
    const cost = getGearUpgradeCost(curLv);
    if (!cost) return res.status(400).json({ message: `${slotMeta.name} đã đạt cấp tối đa Lv.10!` });

    const haveStones = Number(profile.heroWallet?.forgeStones || 0);
    if (haveStones < cost.stones) {
      return res.status(400).json({ message: `Thiếu Đá Rèn (cần ${cost.stones}, hiện có ${haveStones}). Hãy mở Rương hoặc nhận Sự Kiện!` });
    }
    if (profile.campaign.gold < cost.gold) {
      return res.status(400).json({ message: `Không đủ vàng (cần ${cost.gold} vàng).` });
    }

    const nextLv = curLv + 1;
    await pool.query('UPDATE player_campaign SET gold = gold - ? WHERE user_id = ?', [cost.gold, req.user.id]);
    await pool.query('UPDATE player_hero_wallet SET forge_stones = forge_stones - ? WHERE user_id = ?', [cost.stones, req.user.id]);
    await pool.query(
      `UPDATE player_heroes SET \`${slotMeta.col}\` = ? WHERE user_id = ? AND hero_id = ?`,
      [nextLv, req.user.id, heroId],
    );

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ ok: true, heroId, slot: slotKey, level: nextLv, profile: updated });
  } catch (err) {
    console.error('[HEROES UPGRADE GEAR]', err);
    return res.status(500).json({ message: 'Không thể rèn nâng bậc trang bị.' });
  }
});

// POST /api/player/heroes/mark-fallen — Ghi nhận võ tướng tử trận trong chiến đấu (bền vững ngoài Quân Doanh)
router.post('/heroes/mark-fallen', requireAuth, async (req, res) => {
  try {
    const rawList = Array.isArray(req.body?.fallen) ? req.body.fallen : [];
    const normalized = [];
    const seen = new Set();
    for (const item of rawList) {
      const heroId = String(typeof item === 'string' ? item : (item?.heroId || '')).trim();
      if (!heroId || !GENERAL_HERO_BY_ID[heroId] || seen.has(heroId)) continue;
      seen.add(heroId);
      const reason = String(typeof item === 'object' && item?.reason ? item.reason : 'Tử trận nơi sa trường').trim().slice(0, 130);
      normalized.push({ heroId, reason });
    }
    if (!normalized.length) {
      const profile = await loadFullProfile(req.user.id, req.user.displayName);
      return res.json({ ok: true, markedIds: [], profile });
    }

    await ensurePlayerProfile(req.user.id, req.user.displayName);
    const markedIds = [];
    for (const entry of normalized) {
      const [upd] = await pool.query(
        `UPDATE player_heroes
         SET is_fallen = 1, fallen_at = CURRENT_TIMESTAMP(3), fallen_reason = ?
         WHERE user_id = ? AND hero_id = ? AND is_fallen = 0`,
        [entry.reason, req.user.id, entry.heroId],
      );
      if (upd.affectedRows > 0) markedIds.push(entry.heroId);
    }

    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ ok: true, markedIds, profile });
  } catch (err) {
    console.error('[HEROES MARK FALLEN]', err);
    return res.status(500).json({ message: 'Không thể ghi nhận trạng thái tử trận của võ tướng.' });
  }
});

// POST /api/player/heroes/:heroId/revive — Dùng Cửu Chuyển Hoàn Hồn Đan (+ Mảnh/Vàng hoặc Thuần Đan) để hồi sinh võ tướng tử trận
router.post('/heroes/:heroId/revive', requireAuth, async (req, res) => {
  try {
    const heroId = String(req.params.heroId || '').trim();
    const hero = GENERAL_HERO_BY_ID[heroId];
    if (!hero) return res.status(404).json({ message: 'Không tìm thấy võ tướng.' });

    const mode = String(req.body?.mode || 'STANDARD').toUpperCase() === 'PURE_ELIXIR' ? 'PURE_ELIXIR' : 'STANDARD';
    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const owned = (profile.ownedHeroes || []).find((h) => h.heroId === heroId);
    if (!owned) return res.status(403).json({ message: 'Bạn chưa sở hữu võ tướng này.' });
    if (!owned.isFallen) {
      return res.status(400).json({ message: `${hero.name} vẫn đang mạnh khỏe, không cần dùng ${REVIVE_ELIXIR_META.name}!` });
    }

    const rule = getHeroReviveCost(hero);
    const haveElixirs = Number(profile.heroWallet?.reviveElixirs || 0);
    const haveHeroShards = Number(owned.shards || 0);
    const haveUni = Number(profile.heroWallet?.universalShards || 0);

    if (mode === 'PURE_ELIXIR') {
      const needElixirs = Number(rule.fastElixirs || 1);
      if (haveElixirs < needElixirs) {
        return res.status(400).json({
          message: `Cần ${needElixirs} ${REVIVE_ELIXIR_META.name} (hiện có ${haveElixirs}). Hãy xem quảng cáo hoặc nhận quà sự kiện tại Dược Đường!`,
        });
      }
      await pool.query(
        'UPDATE player_hero_wallet SET revive_elixirs = revive_elixirs - ? WHERE user_id = ?',
        [needElixirs, req.user.id],
      );
    } else {
      const needElixirs = Number(rule.elixirs || 1);
      const needShards = Number(rule.shards || 0);
      const needGold = Number(rule.gold || 0);
      if (haveElixirs < needElixirs) {
        return res.status(400).json({
          message: `Thiếu ${REVIVE_ELIXIR_META.name} (cần ${needElixirs}, hiện có ${haveElixirs}). Bạn có thể xem quảng cáo để nhận miễn phí!`,
        });
      }
      if (haveHeroShards + haveUni < needShards) {
        return res.status(400).json({
          message: `Thiếu mảnh tướng để hồi sinh (cần ${needShards} mảnh, có ${haveHeroShards} riêng + ${haveUni} vạn năng). Bạn có thể chuyển sang cách Thuần Đan (${rule.fastElixirs} viên)!`,
        });
      }
      if (profile.campaign.gold < needGold) {
        return res.status(400).json({ message: `Không đủ vàng (cần ${needGold} vàng).` });
      }
      const useHeroShards = Math.min(haveHeroShards, needShards);
      const useUniShards = needShards - useHeroShards;

      if (needGold > 0) {
        await pool.query('UPDATE player_campaign SET gold = gold - ? WHERE user_id = ?', [needGold, req.user.id]);
      }
      await pool.query(
        'UPDATE player_hero_wallet SET revive_elixirs = revive_elixirs - ?, universal_shards = universal_shards - ? WHERE user_id = ?',
        [needElixirs, useUniShards, req.user.id],
      );
      if (useHeroShards > 0) {
        await pool.query(
          'UPDATE player_heroes SET shards = shards - ? WHERE user_id = ? AND hero_id = ?',
          [useHeroShards, req.user.id, heroId],
        );
      }
    }

    await pool.query(
      'UPDATE player_heroes SET is_fallen = 0, fallen_at = NULL, fallen_reason = NULL WHERE user_id = ? AND hero_id = ?',
      [req.user.id, heroId],
    );

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({ ok: true, heroId, heroName: hero.name, mode, profile: updated });
  } catch (err) {
    console.error('[HEROES REVIVE]', err);
    return res.status(500).json({ message: 'Không thể hồi sinh võ tướng lúc này.' });
  }
});

// POST /api/player/heroes/claim-ad-elixir — Xem Quảng Cáo nhận Cửu Chuyển Hoàn Hồn Đan + Mảnh Vạn Năng (tối đa 3 lượt/ngày)
router.post('/heroes/claim-ad-elixir', requireAuth, async (req, res) => {
  try {
    const profile = await loadFullProfile(req.user.id, req.user.displayName);
    const today = todayDateKey();
    const limit = Number(REVIVE_ELIXIR_META.dailyAdLimit || 3);
    const usedToday = Number(profile.heroWallet?.adReviveToday || 0);
    if (usedToday >= limit) {
      return res.status(400).json({ message: `Bạn đã xem đủ ${limit}/${limit} lượt quảng cáo nhận linh đan hôm nay. Hẹn ngày mai nhé!` });
    }

    const reward = REVIVE_ELIXIR_META.adReward;
    const nextCount = usedToday + 1;
    await pool.query(
      `UPDATE player_hero_wallet
       SET revive_elixirs = revive_elixirs + ?, universal_shards = universal_shards + ?, ad_revive_date = ?, ad_revive_count = ?
       WHERE user_id = ?`,
      [reward.reviveElixirs, reward.universalShards, today, nextCount, req.user.id],
    );

    const updated = await loadFullProfile(req.user.id, req.user.displayName);
    return res.json({
      ok: true,
      reward,
      adReviveToday: nextCount,
      adReviveLimit: limit,
      profile: updated,
    });
  } catch (err) {
    console.error('[HEROES AD ELIXIR]', err);
    return res.status(500).json({ message: 'Không thể nhận linh đan từ quảng cáo lúc này.' });
  }
});

export default router;
