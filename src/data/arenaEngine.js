import { tr } from '../i18n/runtime.js';

export const ARENA_CONSTANTS = Object.freeze({
  INITIAL_NORMAL_SOLDIERS: 42,
  INITIAL_ELITE_SOLDIERS: 3,
  INITIAL_TOTAL_SOLDIERS: 45,
  MAX_REGION_SOLDIERS: 50,
  INITIAL_FORTIFICATIONS: 3,
  INITIAL_GRAIN: 1200,
  MAX_GRAIN: 2000,
  GRID_COLS: 6,
  GRID_ROWS: 7,
  ROUNDS_PER_BATTLE: 3,
  MAX_ITEMS_SELECTED: 5,
  MAX_GENERALS_PER_ROUND: 3,
  RANSOM_COST_SOLDIERS: 5,
  CHU_CONG_SURVIVAL_BONUS: 2,
  NHIEU_LOAN_SECONDS: 5,
  PRECISION_AIM_SECONDS: 3,
  CRATE_GRAIN_VALUE: 180,
  DEPOT_RAID_GRAIN: 260,
});

export const ARENA_REGION_BUFFS = Object.freeze({
  VUA_LUONG: { code: 'VUA_LUONG', get name() { return tr('ar.b.vl', 'Granary Heartland'); }, icon: '🌾', color: '#d9b552', get summary() { return tr('ar.b.vls', '+250 starting grain & high morale.'); } },
  KY_MA: { code: 'KY_MA', get name() { return tr('ar.b.km', 'Cavalry Country'); }, icon: '🐎', color: '#e38b55', get summary() { return tr('ar.b.kms', '+10% aim speed & faster projectiles.'); } },
  HIEM_DIA: { code: 'HIEM_DIA', get name() { return tr('ar.b.hd', 'Fortified Ground'); }, icon: '🏯', color: '#7fa8c9', get summary() { return tr('ar.b.hds', '+1 barricade & +1 HP.'); } },
  XUONG_REN: { code: 'XUONG_REN', get name() { return tr('ar.b.xr', 'Master Forge'); }, icon: '⚒️', color: '#c9725b', get summary() { return tr('ar.b.xrs', '+12% charge speed.'); } },
  BIEN_HAI: { code: 'BIEN_HAI', get name() { return tr('ar.b.bh', 'Coastal Waterway'); }, icon: '⛵', color: '#4ca9bd', get summary() { return tr('ar.b.bhs', '+25% capture speed.'); } },
});

export const FORMATION_PRESETS = Object.freeze({
  PHUONG_TRAN: {
    get name() { return tr('ar.f.1', 'Square Fortress (6×7)'); },
    get desc() { return tr('ar.f.1d', 'Solid front barricades.'); },
    depotCell: [0, 3],
    fortCells: [[5, 1], [5, 2], [5, 4], [5, 5]],
    generalCells: [[1, 2], [1, 4], [0, 1]],
    flankCell: [5, 0],
    priorityCells: [[4, 1], [4, 2], [4, 3], [4, 4], [4, 5], [3, 1], [3, 2], [3, 3], [3, 4], [3, 5], [2, 1], [2, 2], [2, 3], [2, 4], [2, 5], [4, 0], [4, 6], [3, 0], [3, 6], [2, 0], [2, 6]],
  },
  NGU_LAN: {
    get name() { return tr('ar.f.2', 'Fish-Scale Stagger (6×7)'); },
    get desc() { return tr('ar.f.2d', 'Staggered formation.'); },
    depotCell: [0, 3],
    fortCells: [[5, 0], [5, 2], [5, 4], [5, 6]],
    generalCells: [[1, 1], [1, 5], [0, 5]],
    flankCell: [5, 5],
    priorityCells: [[5, 1], [5, 3], [4, 0], [4, 2], [4, 4], [4, 6], [3, 1], [3, 3], [3, 5], [2, 0], [2, 2], [2, 4], [2, 6], [1, 0], [1, 3], [1, 6], [0, 1], [0, 4]],
  },
  PHONG_THI: {
    get name() { return tr('ar.f.3', 'Arrowhead Wedge (6×7)'); },
    get desc() { return tr('ar.f.3d', 'Center-lane push.'); },
    depotCell: [0, 6],
    fortCells: [[5, 2], [5, 3], [5, 4], [4, 1]],
    generalCells: [[2, 2], [2, 4], [1, 3]],
    flankCell: [5, 0],
    priorityCells: [[4, 2], [4, 3], [4, 4], [5, 1], [5, 5], [3, 2], [3, 3], [3, 4], [4, 5], [3, 1], [3, 5], [2, 1], [2, 3], [2, 5], [4, 0], [4, 6], [3, 0], [3, 6]],
  },
  BAT_QUAI: {
    get name() { return tr('ar.f.4', 'Eight Trigrams (6×7)'); },
    get desc() { return tr('ar.f.4d', 'Protected center general.'); },
    depotCell: [0, 0],
    fortCells: [[5, 1], [5, 5], [3, 0], [3, 6]],
    generalCells: [[1, 2], [1, 4], [0, 3]],
    flankCell: [5, 6],
    priorityCells: [[4, 1], [4, 5], [4, 2], [4, 3], [4, 4], [3, 1], [3, 5], [5, 2], [5, 4], [2, 1], [2, 2], [2, 4], [2, 5], [1, 1], [1, 5], [3, 2], [3, 4]],
  },
  NHAN_HANH: {
    get name() { return tr('ar.f.5', 'Wild Geese Wings (6×7)'); },
    get desc() { return tr('ar.f.5d', 'Wide flanking wings.'); },
    depotCell: [0, 3],
    fortCells: [[5, 0], [5, 6], [4, 2], [4, 4]],
    generalCells: [[1, 1], [1, 5], [0, 4]],
    flankCell: [5, 1],
    priorityCells: [[4, 0], [4, 1], [4, 5], [4, 6], [3, 0], [3, 1], [3, 5], [3, 6], [5, 2], [5, 4], [2, 0], [2, 2], [2, 4], [2, 6], [1, 0], [1, 6], [3, 2], [3, 4]],
  },
});

export function totalRegionSoldiers(region) {
  return Math.max(0, Number(region?.normalSoldiers || 0)) + Math.max(0, Number(region?.eliteSoldiers || 0));
}

export function evaluateGrainStatus(grain = 1200, maxGrain = ARENA_CONSTANTS.MAX_GRAIN) {
  const ratio = Math.max(0, Math.min(1, Number(grain || 0) / Math.max(1, Number(maxGrain || ARENA_CONSTANTS.MAX_GRAIN))));
  if (ratio >= 0.7) return { code: 'DU_LUONG', get label() { return tr('ar.g.high', 'Surplus'); }, ratio, reloadFactor: 1.1, speedFactor: 1.04, powerFactor: 1.08 };
  if (ratio < 0.3) return { code: 'THIEU_LUONG', get label() { return tr('ar.g.low', 'Low Grain'); }, ratio, reloadFactor: 0.78, speedFactor: 0.85, powerFactor: 0.86 };
  return { code: 'DU_DUNG', get label() { return tr('ar.g.ok', 'Steady'); }, ratio, reloadFactor: 1, speedFactor: 1, powerFactor: 1 };
}

export function evaluateAiExperience(aiExp = 0) {
  const exp = Math.max(0, Math.floor(Number(aiExp || 0)));
  if (exp >= 9) return { exp, rank: tr('ar.ai.4', 'Master AI'), level: 4, aimSpread: 0.012, dodgeSkill: 0.94, powerFactor: 1.16 };
  if (exp >= 5) return { exp, rank: tr('ar.ai.3', 'Veteran AI'), level: 3, aimSpread: 0.025, dodgeSkill: 0.82, powerFactor: 1.11 };
  if (exp >= 2) return { exp, rank: tr('ar.ai.2', 'Seasoned AI'), level: 2, aimSpread: 0.045, dodgeSkill: 0.62, powerFactor: 1.06 };
  return { exp, rank: tr('ar.ai.1', 'Recruit AI'), level: 1, aimSpread: 0.075, dodgeSkill: 0.38, powerFactor: 1 };
}

export function computeOwnedRegionBuffs(ownerCode, allRegions = []) {
  const owned = allRegions.filter((r) => r.ownerCode === ownerCode);
  const buffCounts = { VUA_LUONG: 0, KY_MA: 0, HIEM_DIA: 0, XUONG_REN: 0, BIEN_HAI: 0 };
  for (const r of owned) if (r.buff && buffCounts[r.buff] !== undefined) buffCounts[r.buff] += 1;
  return {
    ownedCount: owned.length,
    buffCounts,
    grainBonus: Math.min(750, buffCounts.VUA_LUONG * 250),
    speedBonus: Math.min(0.24, buffCounts.KY_MA * 0.08),
    fortBonus: Math.min(1, buffCounts.HIEM_DIA),
    chargeBonus: Math.min(0.25, buffCounts.XUONG_REN * 0.1),
    captureBonus: Math.min(0.5, buffCounts.BIEN_HAI * 0.2),
    recoveryBonus: Math.min(2, buffCounts.BIEN_HAI),
  };
}

export function eligibleGeneralsForRound(generals = [], roundNumber = 1, lastRoundDeployedRoles = []) {
  const restedSet = new Set(roundNumber > 1 ? lastRoundDeployedRoles : []);
  return generals.map((general) => {
    if (general.status === 'HY_SINH' || general.lives <= 0) return { ...general, eligible: false, reason: tr('ar.e.dead', 'Fallen permanently') };
    if (general.status === 'BAT_SONG' || general.capturedBy) return { ...general, eligible: false, reason: tr('ar.e.cap', 'Captured', { n: ARENA_CONSTANTS.RANSOM_COST_SOLDIERS }) };
    if (general.status === 'TRONG_THUONG' || Number(general.injuredBattlesLeft || 0) > 0) return { ...general, eligible: false, reason: tr('ar.e.inj', 'Recovering') };
    if (restedSet.has(general.role)) return { ...general, eligible: false, reason: tr('ar.e.rest', 'Resting', { r: roundNumber, p: roundNumber - 1 }) };
    return { ...general, eligible: true, reason: tr('ar.e.ok', 'Ready') };
  });
}

export function applyGeneralDamage(general) {
  const nextLives = Math.max(0, Number(general.lives ?? 2) - 1);
  if (nextLives >= 1) return { ...general, lives: 1, status: 'TRONG_THUONG', injuredBattlesLeft: 1 };
  return { ...general, lives: 0, status: 'HY_SINH', injuredBattlesLeft: 0 };
}

export function recoverGeneralsAfterBattle(generals = []) {
  return generals.map((g) => {
    if (g.status === 'TRONG_THUONG' && Number(g.injuredBattlesLeft || 0) > 0) {
      const next = Number(g.injuredBattlesLeft) - 1;
      return { ...g, injuredBattlesLeft: next, status: next <= 0 ? 'SAN_SANG' : 'TRONG_THUONG' };
    }
    return g;
  });
}

export function calculatePostBattleRecovery({ enemyTroopsKnocked = 0, chuCongSurvived = false, currentTotal = 0, bonusRecovery = 0 } = {}) {
  const maxEnemy = Math.max(0, Math.floor(Number(enemyTroopsKnocked || 0)));
  const randomRecovered = maxEnemy > 0 ? Math.floor(Math.random() * (maxEnemy + 1)) : 0;
  const chuCongBonus = chuCongSurvived ? ARENA_CONSTANTS.CHU_CONG_SURVIVAL_BONUS : 0;
  const regionBonus = Math.max(0, Number(bonusRecovery || 0));
  const room = Math.max(0, ARENA_CONSTANTS.MAX_REGION_SOLDIERS - Math.max(0, Number(currentTotal || 0)));
  return { randomRecovered, chuCongBonus, regionBonus, totalRecovered: Math.min(room, randomRecovered + chuCongBonus + regionBonus) };
}

export function applySurrenderCapture(surrenderingRegion, victorRegionCode) {
  const generals = (surrenderingRegion.generals || []).map((g) => ({ ...g }));
  const target = generals.find((g) => g.role === 'DAI_TUONG' && g.status === 'SAN_SANG')
    || generals.find((g) => g.role === 'CHU_CONG' && g.status === 'SAN_SANG')
    || generals.find((g) => g.status === 'SAN_SANG');
  let capturedRole = null;
  if (target) {
    target.status = 'BAT_SONG';
    target.capturedBy = victorRegionCode;
    capturedRole = target.role;
  }
  return { region: { ...surrenderingRegion, generals }, capturedRole, capturedName: target?.name || null };
}

export function ransomCapturedGeneral(region, generalRole) {
  const cost = ARENA_CONSTANTS.RANSOM_COST_SOLDIERS;
  const available = totalRegionSoldiers(region);
  const idx = (region.generals || []).findIndex((g) => g.role === generalRole && (g.status === 'BAT_SONG' || g.capturedBy));
  if (idx < 0) return { ok: false, error: tr('ar.err.noCap', 'Not found') };
  if (available < cost + 5) return { ok: false, error: tr('ar.err.need', 'Not enough troops', { min: cost + 5, cost }) };
  let rem = cost;
  let normalSoldiers = Number(region.normalSoldiers || 0);
  let eliteSoldiers = Number(region.eliteSoldiers || 0);
  const takeNormal = Math.min(normalSoldiers, rem);
  normalSoldiers -= takeNormal;
  rem -= takeNormal;
  if (rem > 0) eliteSoldiers = Math.max(0, eliteSoldiers - rem);
  const generals = region.generals.map((g, i) => (i === idx ? { ...g, status: 'SAN_SANG', capturedBy: null, lives: Math.max(1, g.lives || 1) } : g));
  return { ok: true, cost, general: generals[idx], region: { ...region, normalSoldiers, eliteSoldiers, generals } };
}

/**
 * Tạo lưới rộng 5 cột × 6 hàng (30 ô) cho một bên theo preset (gồm cả 1 ô Kho Lương dã chiến!)
 */
export function buildGridFromPreset({ presetKey = 'PHUONG_TRAN', normalCount = 12, eliteCount = 2, fortCount = 3, generalRoles = [] }) {
  const preset = FORMATION_PRESETS[presetKey] || FORMATION_PRESETS.PHUONG_TRAN;
  const cols = ARENA_CONSTANTS.GRID_COLS;
  const rows = ARENA_CONSTANTS.GRID_ROWS;
  const cells = Array.from({ length: cols * rows }, (_, idx) => ({
    index: idx,
    col: Math.floor(idx / rows),
    row: idx % rows,
    type: null, // 'DEPOT' | 'FORT' | 'NORMAL' | 'ELITE' | 'GENERAL'
    generalRole: null,
  }));
  const getCell = (c, r) => (c >= 0 && c < cols && r >= 0 && r < rows ? cells[c * rows + r] : null);
  const freeCells = () => cells.filter((c) => !c.type);

  // 0. Đặt Kho Lương Dã Chiến (luôn có 1 kho ở hậu phương để bảo vệ hoặc bị địch bắn cướp lương!)
  const [dc, dr] = preset.depotCell || [0, 2];
  const depotCell = getCell(dc, dr);
  if (depotCell) depotCell.type = 'DEPOT';

  // 1. Đặt Công sự chắn đạn
  let fortsLeft = Math.min(4, Math.max(0, Number(fortCount || 0)));
  for (const [c, r] of preset.fortCells) {
    if (fortsLeft <= 0) break;
    const cell = getCell(c, r);
    if (cell && !cell.type) { cell.type = 'FORT'; fortsLeft -= 1; }
  }

  // 2. Đặt Tướng (Tiên Phong đứng góc lệch tuyến đầu!)
  const remainingRoles = [...generalRoles];
  if (remainingRoles.includes('TIEN_PHONG')) {
    const [fc, fr] = preset.flankCell || [cols - 1, 0];
    const flankCell = getCell(fc, fr)?.type ? getCell(cols - 1, rows - 1) : getCell(fc, fr);
    if (flankCell && !flankCell.type) {
      flankCell.type = 'GENERAL';
      flankCell.generalRole = 'TIEN_PHONG';
      remainingRoles.splice(remainingRoles.indexOf('TIEN_PHONG'), 1);
    }
  }
  const generalSlots = [...(preset.generalCells || [[1, 2], [1, 3], [0, 1]]), [0, 4], [1, 1], [1, 4]];
  for (const role of remainingRoles) {
    const slot = generalSlots.map(([c, r]) => getCell(c, r)).find((cell) => cell && !cell.type) || freeCells()[0];
    if (!slot) break;
    slot.type = 'GENERAL';
    slot.generalRole = role;
  }

  // 3. Đặt Tinh Nhuệ và Lính Thường theo thứ tự ưu tiên chiến thuật
  const order = [...preset.priorityCells.map(([c, r]) => getCell(c, r)), ...cells].filter(Boolean);
  let elitesLeft = Math.max(0, Number(eliteCount || 0));
  let normalsLeft = Math.max(0, Number(normalCount || 0));
  for (const cell of order) {
    if (cell.type) continue;
    if (elitesLeft > 0) { cell.type = 'ELITE'; elitesLeft -= 1; }
    else if (normalsLeft > 0) { cell.type = 'NORMAL'; normalsLeft -= 1; }
    else break;
  }
  return cells;
}

export function chooseAiItems() {
  const priority = ['KHIEN_KIEN_CO', 'PHAN_KICH', 'NHIEU_LOAN', 'HOA_CONG', 'TIEP_VIEN_NHANH', 'BAO_HO_TUONG', 'DIEM_BAN_CHUAN_XAC'];
  return [...priority].sort(() => Math.random() - 0.5).slice(0, ARENA_CONSTANTS.MAX_ITEMS_SELECTED);
}

export function chooseAiGenerals(generals, roundNumber, lastDeployed = []) {
  const eligible = eligibleGeneralsForRound(generals, roundNumber, lastDeployed).filter((g) => g.eligible);
  const order = roundNumber === 1
    ? ['DAI_TUONG', 'PHO_TUONG_1', 'TIEN_PHONG', 'PHO_TUONG_2', 'HAU_UNG', 'CHU_CONG']
    : roundNumber === 2
      ? ['PHO_TUONG_2', 'HAU_UNG', 'CHU_CONG', 'DAI_TUONG', 'PHO_TUONG_1', 'TIEN_PHONG']
      : ['DAI_TUONG', 'CHU_CONG', 'PHO_TUONG_1', 'PHO_TUONG_2', 'HAU_UNG', 'TIEN_PHONG'];
  return eligible.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)).slice(0, 3).map((g) => g.role);
}

/**
 * Mô phỏng 1 trận AI vs AI song song (chạy khi treo máy — tính cả chênh lệch quân số, dư/thiếu lương & kinh nghiệm AI!)
 */
export function simulateParallelMatchClient(attackerRegion, defenderRegion, matchupLabel = '') {
  let att = JSON.parse(JSON.stringify(attackerRegion));
  let def = JSON.parse(JSON.stringify(defenderRegion));
  att.generals = recoverGeneralsAfterBattle(att.generals);
  def.generals = recoverGeneralsAfterBattle(def.generals);
  if (att.grain === undefined) att.grain = ARENA_CONSTANTS.INITIAL_GRAIN;
  if (def.grain === undefined) def.grain = ARENA_CONSTANTS.INITIAL_GRAIN;

  const attItems = chooseAiItems();
  const defItems = chooseAiItems();
  const usedA = new Set();
  const usedD = new Set();
  let lastA = [];
  let lastD = [];
  let winsA = 0;
  let winsD = 0;
  let knockedA = 0;
  let knockedD = 0;
  let surrenderedBy = null;
  let capturedName = null;

  for (let round = 1; round <= 3; round += 1) {
    const poolA = totalRegionSoldiers(att);
    const poolD = totalRegionSoldiers(def);
    if (round >= 2) {
      if (winsA === 0 && winsD >= 1 && poolA < poolD * 0.55 && poolA >= 8 && Math.random() < 0.55) {
        const cap = applySurrenderCapture(att, def.code);
        att = cap.region; surrenderedBy = att.code; capturedName = cap.capturedName; break;
      }
      if (winsD === 0 && winsA >= 1 && poolD < poolA * 0.55 && poolD >= 8 && Math.random() < 0.55) {
        const cap = applySurrenderCapture(def, att.code);
        def = cap.region; surrenderedBy = def.code; capturedName = cap.capturedName; break;
      }
    }
    if (poolA <= 0 || poolD <= 0) break;

    const gensA = chooseAiGenerals(att.generals, round, lastA);
    const gensD = chooseAiGenerals(def.generals, round, lastD);
    lastA = gensA; lastD = gensD;

    let depA = Math.min(poolA, Math.max(6, Math.round(poolA * (round === 3 ? 0.58 : 0.38))));
    let depD = Math.min(poolD, Math.max(6, Math.round(poolD * (round === 3 ? 0.58 : 0.38))));
    if (attItems.includes('TIEP_VIEN_NHANH') && !usedA.has('TIEP_VIEN_NHANH') && poolA >= depA + 2) { depA += 2; usedA.add('TIEP_VIEN_NHANH'); }
    if (defItems.includes('TIEP_VIEN_NHANH') && !usedD.has('TIEP_VIEN_NHANH') && poolD >= depD + 2) { depD += 2; usedD.add('TIEP_VIEN_NHANH'); }

    const power = (reg, dep, enemyDep, gens, items) => {
      const grainSt = evaluateGrainStatus(reg.grain, reg.maxGrain);
      const aiTier = evaluateAiExperience(reg.aiExp);
      const ratio = dep / Math.max(1, enemyDep);
      const superiority = Math.pow(Math.max(0.45, Math.min(2.6, ratio)), 0.45);
      let s = dep * superiority + Math.min(reg.eliteSoldiers, 3) * 0.7 + (reg.fortifications || 0) * 0.5;
      if (gens.includes('DAI_TUONG')) s += 1.7;
      if (gens.includes('TIEN_PHONG')) s += 1.0;
      if (gens.includes('PHO_TUONG_1')) s += 1.2;
      if (gens.includes('PHO_TUONG_2')) s += 1.2;
      if (items.includes('KHIEN_KIEN_CO')) s += 0.9;
      if (items.includes('DIEM_BAN_CHUAN_XAC')) s += 1.0;
      return s * grainSt.powerFactor * aiTier.powerFactor * (0.86 + Math.random() * 0.28);
    };
    const aWins = power(att, depA, depD, gensA, attItems) >= power(def, depD, depA, gensD, defItems);
    att.grain = Math.max(0, att.grain - depA * 14);
    def.grain = Math.max(0, def.grain - depD * 14);

    let lossA = Math.min(depA, Math.max(1, Math.round(depA * (aWins ? 0.22 : 0.48) * (0.8 + Math.random() * 0.4))));
    let lossD = Math.min(depD, Math.max(1, Math.round(depD * (aWins ? 0.48 : 0.22) * (0.8 + Math.random() * 0.4))));

    if (attItems.includes('PHAN_KICH') && !usedA.has('PHAN_KICH') && lossA > 0) { lossD = Math.min(depD, lossD + 1); usedA.add('PHAN_KICH'); }
    if (defItems.includes('PHAN_KICH') && !usedD.has('PHAN_KICH') && lossD > 0) { lossA = Math.min(depA, lossA + 1); usedD.add('PHAN_KICH'); }
    if (gensA.includes('PHO_TUONG_2') && lossA > 0) lossA -= 1;
    if (gensD.includes('PHO_TUONG_2') && lossD > 0) lossD -= 1;
    if (!aWins && gensA.includes('HAU_UNG')) lossA = Math.ceil(lossA * 0.5);
    if (aWins && gensD.includes('HAU_UNG')) lossD = Math.ceil(lossD * 0.5);

    const deduct = (reg, amt) => {
      const fromN = Math.min(reg.normalSoldiers, amt);
      reg.normalSoldiers -= fromN;
      const rem = amt - fromN;
      if (rem > 0) reg.eliteSoldiers = Math.max(0, reg.eliteSoldiers - rem);
    };
    deduct(att, lossA);
    deduct(def, lossD);

    const hitGen = (reg, roles, hasProtect) => {
      if (!roles.length || Math.random() > (hasProtect ? 0.14 : 0.26)) return;
      const picked = roles[Math.floor(Math.random() * roles.length)];
      const idx = reg.generals.findIndex((g) => g.role === picked);
      if (idx >= 0) reg.generals[idx] = applyGeneralDamage(reg.generals[idx]);
    };
    if (!aWins) hitGen(att, gensA, attItems.includes('BAO_HO_TUONG'));
    else hitGen(def, gensD, defItems.includes('BAO_HO_TUONG'));

    knockedA += lossD;
    knockedD += lossA;
    if (aWins) winsA += 1; else winsD += 1;
  }

  const winnerCode = surrenderedBy ? (surrenderedBy === att.code ? def.code : att.code) : (winsA > winsD || (winsA === winsD && knockedA >= knockedD) ? att.code : def.code);
  const recA = surrenderedBy === att.code ? { totalRecovered: 0 } : calculatePostBattleRecovery({ enemyTroopsKnocked: knockedA, chuCongSurvived: att.generals.some((g) => g.role === 'CHU_CONG' && g.status === 'SAN_SANG'), currentTotal: totalRegionSoldiers(att) });
  const recD = surrenderedBy === def.code ? { totalRecovered: 0 } : calculatePostBattleRecovery({ enemyTroopsKnocked: knockedD, chuCongSurvived: def.generals.some((g) => g.role === 'CHU_CONG' && g.status === 'SAN_SANG'), currentTotal: totalRegionSoldiers(def) });
  att.normalSoldiers += recA.totalRecovered;
  def.normalSoldiers += recD.totalRecovered;

  if (winnerCode === att.code) {
    att.wins += 1; att.aiExp = Number(att.aiExp || 0) + 1; att.grain = Math.min(att.maxGrain || ARENA_CONSTANTS.MAX_GRAIN, att.grain + ARENA_CONSTANTS.DEPOT_RAID_GRAIN);
    def.losses += 1; def.ownerCode = att.ownerCode; def.color = att.color;
  } else {
    def.wins += 1; def.aiExp = Number(def.aiExp || 0) + 1; def.grain = Math.min(def.maxGrain || ARENA_CONSTANTS.MAX_GRAIN, def.grain + ARENA_CONSTANTS.DEPOT_RAID_GRAIN);
    att.losses += 1; att.ownerCode = def.ownerCode; att.color = def.color;
  }

  const winReg = winnerCode === att.code ? att : def;
  const aiTier = evaluateAiExperience(winReg.aiExp);
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    matchupLabel,
    winnerCode,
    winnerShort: winReg.short,
    loserShort: winnerCode === att.code ? def.short : att.short,
    score: `${winsA}–${winsD}`,
    surrenderedBy,
    capturedName,
    attackerAfter: att,
    defenderAfter: def,
    summary: surrenderedBy
      ? tr('ar.log.surr', 'Won by surrender', { m: matchupLabel, w: winReg.short, r: aiTier.rank, c: capturedName || tr('ar.lord', 'Commander') })
      : tr('ar.log.win', 'Victory', { m: matchupLabel, w: winReg.short, r: aiTier.rank, l: winnerCode === att.code ? def.short : att.short, a: winsA, d: winsD, g: ARENA_CONSTANTS.DEPOT_RAID_GRAIN, rec: winnerCode === att.code ? recA.totalRecovered : recD.totalRecovered }),
  };
}

import { playWarSfx } from './warAudioEngine.js';

export function playArenaSfx(type, muted = false) {
  playWarSfx(type, muted);
}
