import { tr } from '../i18n/runtime.js';

export const BATTLEFIELD_BIOMES = Object.freeze({
  TRUNG_NGUYEN: {
    code: 'TRUNG_NGUYEN',
    get name() { return tr('data.biome.TRUNG_NGUYEN.name', "Central Plains"); },
    icon: '🌾',
    regions: ['TU_LE', 'DU_CHAU', 'DUYEN_CHAU', 'KY_CHAU', 'THANH_CHAU', 'TU_CHAU'],
    palette: {
      center: '#3c542f',
      mid: '#2d4123',
      edge: '#1d2b17',
      patches: ['rgba(94,130,60,0.22)', 'rgba(122,138,66,0.18)', 'rgba(70,96,46,0.24)', 'rgba(136,118,72,0.16)'],
      waterShore: 'rgba(154,136,92,0.45)',
      waterShallow: '#386f7c',
      waterDeep: '#224b59',
      mountainLit: '#6a725e',
      mountainDark: '#424b40',
      roadBorder: 'rgba(42,34,22,0.72)',
      roadFill: '#87704e',
      flowers: ['#f7df6d', '#fff6dc', '#f08c8c', '#8ecaf5'],
    },
    weather: 'CLEAR',
    treeMix: { pine: 0.25, broad: 0.55, autumn: 0.2 },
    modifiers: { marchSpeedPct: 0.1, buildCostMult: 0.85, defensePct: 0, attackPct: 0, regenPct: 0.05 },
    get summary() { return tr('data.biome.TRUNG_NGUYEN.summary', "Fertile plains: +10% march speed, +5% regen, -15% Road & Camp build cost!"); },
  },
  GIANG_NAM: {
    code: 'GIANG_NAM',
    get name() { return tr('data.biome.GIANG_NAM.name', "Jiangnan Waterways"); },
    icon: '🌊',
    regions: ['KINH_CHAU', 'DUONG_CHAU', 'GIAO_CHAU'],
    palette: {
      center: '#2f5241',
      mid: '#223e33',
      edge: '#152922',
      patches: ['rgba(58,122,94,0.24)', 'rgba(46,96,104,0.2)', 'rgba(78,132,76,0.18)', 'rgba(116,130,82,0.15)'],
      waterShore: 'rgba(146,138,100,0.48)',
      waterShallow: '#2f828f',
      waterDeep: '#1a5666',
      mountainLit: '#546b60',
      mountainDark: '#33463f',
      roadBorder: 'rgba(32,38,30,0.74)',
      roadFill: '#7d6f54',
      flowers: ['#f9a4b8', '#fff5e4', '#f7df79', '#7be3d2'],
    },
    weather: 'MIST',
    treeMix: { pine: 0.15, broad: 0.75, autumn: 0.1 },
    modifiers: { marchSpeedPct: -0.06, buildCostMult: 0.95, defensePct: 0.05, attackPct: 0, regenPct: 0.15 },
    get summary() { return tr('data.biome.GIANG_NAM.summary', "Rich rivers & lakes: +15% regen/river supply, +5% riverbank defense; build roads & bridges to flank!"); },
  },
  BA_THUC: {
    code: 'BA_THUC',
    get name() { return tr('data.biome.BA_THUC.name', "Bashu Highlands"); },
    icon: '⛰️',
    regions: ['ICH_CHAU', 'TINH_CHAU'],
    palette: {
      center: '#364a37',
      mid: '#28362a',
      edge: '#19231b',
      patches: ['rgba(74,98,74,0.24)', 'rgba(98,104,88,0.22)', 'rgba(54,78,56,0.24)', 'rgba(112,96,76,0.16)'],
      waterShore: 'rgba(128,124,110,0.45)',
      waterShallow: '#396b78',
      waterDeep: '#224754',
      mountainLit: '#71786b',
      mountainDark: '#414944',
      roadBorder: 'rgba(38,34,28,0.78)',
      roadFill: '#7c6e58',
      flowers: ['#f5e8a6', '#e8f5e9', '#f29cb0', '#a9d0f5'],
    },
    weather: 'MIST',
    treeMix: { pine: 0.72, broad: 0.2, autumn: 0.08 },
    modifiers: { marchSpeedPct: -0.05, buildCostMult: 1.0, defensePct: 0.15, attackPct: 0, regenPct: 0 },
    get summary() { return tr('data.biome.BA_THUC.summary', "Rugged peaks: +15% city & Temp Camp defense; carve mountain trails for deadly ambushes!"); },
  },
  THAO_NGUYEN: {
    code: 'THAO_NGUYEN',
    get name() { return tr('data.biome.THAO_NGUYEN.name', "Northwest Steppe & Desert"); },
    icon: '🏜️',
    regions: ['LUONG_CHAU', 'TAY_VUC', 'KHUONG', 'HUNG_NO', 'TIEN_TI', 'O_HOAN'],
    palette: {
      center: '#6b5b39',
      mid: '#52442a',
      edge: '#342a1a',
      patches: ['rgba(166,136,78,0.25)', 'rgba(138,118,64,0.22)', 'rgba(104,112,56,0.2)', 'rgba(184,148,88,0.18)'],
      waterShore: 'rgba(176,154,104,0.52)',
      waterShallow: '#488188',
      waterDeep: '#2c5b63',
      mountainLit: '#997c52',
      mountainDark: '#634d33',
      roadBorder: 'rgba(54,42,24,0.72)',
      roadFill: '#a6895a',
      flowers: ['#f7cf60', '#f5a15b', '#fff0bf', '#d97855'],
    },
    weather: 'DUST',
    treeMix: { pine: 0.2, broad: 0.35, autumn: 0.45 },
    modifiers: { marchSpeedPct: 0.18, buildCostMult: 1.0, defensePct: -0.05, attackPct: 0.08, regenPct: 0 },
    get summary() { return tr('data.biome.THAO_NGUYEN.summary', "Open cavalry country: +18% march speed & +8% attack; build oasis camps to hold supply lines!"); },
  },
  BAC_CUONG: {
    code: 'BAC_CUONG',
    get name() { return tr('data.biome.BAC_CUONG.name', "Northern Snowfields"); },
    icon: '❄️',
    regions: ['U_CHAU', 'CAO_CAU_LY'],
    palette: {
      center: '#4a5a63',
      mid: '#38464f',
      edge: '#242f36',
      patches: ['rgba(208,224,235,0.22)', 'rgba(165,188,202,0.2)', 'rgba(92,114,124,0.22)', 'rgba(230,240,248,0.16)'],
      waterShore: 'rgba(196,216,228,0.55)',
      waterShallow: '#6ba0b8',
      waterDeep: '#3d6d85',
      mountainLit: '#b7c7d1',
      mountainDark: '#5b6c78',
      roadBorder: 'rgba(42,50,58,0.72)',
      roadFill: '#8d969c',
      flowers: ['#ffffff', '#cce8ff', '#a8d4f0', '#e3f2fd'],
    },
    weather: 'SNOW',
    treeMix: { pine: 0.88, broad: 0.12, autumn: 0 },
    modifiers: { marchSpeedPct: -0.08, buildCostMult: 1.0, defensePct: 0.12, attackPct: 0, regenPct: 0.04 },
    get summary() { return tr('data.biome.BAC_CUONG.summary', "Frozen frontier: +12% fortification defense, -8% march speed; warm campfire camps sustain frontline regen!"); },
  },
  RUNG_RAM: {
    code: 'RUNG_RAM',
    get name() { return tr('data.biome.RUNG_RAM.name', "Nanman Jungle"); },
    icon: '🌿',
    regions: ['NAM_MAN', 'SON_VIET', 'LAM_AP'],
    palette: {
      center: '#254a2b',
      mid: '#1b3820',
      edge: '#112414',
      patches: ['rgba(46,118,58,0.26)', 'rgba(34,94,54,0.25)', 'rgba(72,128,48,0.22)', 'rgba(96,118,52,0.16)'],
      waterShore: 'rgba(104,116,74,0.48)',
      waterShallow: '#2f7a6e',
      waterDeep: '#1a4f48',
      mountainLit: '#4c6b4d',
      mountainDark: '#2c4230',
      roadBorder: 'rgba(28,36,22,0.78)',
      roadFill: '#6e5c3e',
      flowers: ['#ff6e7f', '#ffe066', '#ff9f43', '#d980fa'],
    },
    weather: 'FIREFLY',
    treeMix: { pine: 0.18, broad: 0.72, autumn: 0.1 },
    modifiers: { marchSpeedPct: -0.04, buildCostMult: 0.9, defensePct: 0.06, attackPct: 0.12, regenPct: 0 },
    get summary() { return tr('data.biome.RUNG_RAM.summary', "Tropical jungle: +12% ambush attack, +6% jungle defense; cut secret trails at -10% cost!"); },
  },
});

export const ENGINEERING_RULES = Object.freeze({
  CONQUEST: {
    ROAD_TROOP_COST: 20,
    ROAD_BUILD_TIME: 3.5,
    ROAD_MAX_DISTANCE: 1450,
    MAX_CUSTOM_ROADS_PER_FACTION: 4,
    CAMP_TROOP_COST: 28,
    CAMP_MIN_SOURCE_TROOPS: 34,
    CAMP_INITIAL_TROOPS: 16,
    CAMP_REGEN_PER_SEC: 0.7,
    CAMP_DEFENSE_BONUS: 0.16,
    CAMP_DURATION_SEC: 95,
    MAX_TEMP_CAMPS_PER_FACTION: 2,
    CANNON_TROOP_COST: 22,
    CANNON_MIN_SOURCE_TROOPS: 28,
    CANNON_HP: 26,
    CANNON_DURATION_SEC: 75,
    CANNON_RANGE: 470,
    CANNON_INTERVAL: 2.15,
    CANNON_DAMAGE: 4,
    CANNON_SPLASH_RADIUS: 105,
    MAX_AMBUSH_CANNONS_PER_FACTION: 2,
    TOWER_TROOP_COST: 16,
    TOWER_MIN_SOURCE_TROOPS: 22,
    TOWER_HP: 34,
    TOWER_DURATION_SEC: 110,
    TOWER_RANGE: 380,
    TOWER_INTERVAL: 1.05,
    TOWER_DAMAGE: 2,
    MAX_ARCHER_TOWERS_PER_FACTION: 4,
    MAX_ARCHER_TOWERS_PER_EDGE: 2,
    TOWER_MIN_SPACING_PX: 110,
  },
  ARENA: {
    ROAD_GRAIN_COST: 180,
    ROAD_DURATION_SEC: 22,
    ROAD_COOLDOWN_SEC: 14,
    ROAD_SPEED_BOOST: 0.38,
    CAMP_GRAIN_COST: 260,
    CAMP_DURATION_SEC: 28,
    CAMP_COOLDOWN_SEC: 18,
    CAMP_HP: 3,
    CAMP_GRAIN_REGEN_PER_SEC: 35,
  },
});

export function getBiomeForRegion(regionCode) {
  for (const biome of Object.values(BATTLEFIELD_BIOMES)) {
    if (biome.regions.includes(regionCode)) return biome;
  }
  return BATTLEFIELD_BIOMES.TRUNG_NGUYEN;
}

export function resolveTheaterBiome(regionCodes = []) {
  const valid = (regionCodes || []).filter(Boolean);
  if (!valid.length) return BATTLEFIELD_BIOMES.TRUNG_NGUYEN;
  const mapped = valid.map((c) => getBiomeForRegion(c));
  const distinct = mapped.find((b) => b.code !== 'TRUNG_NGUYEN');
  return distinct || mapped[0];
}

export function computeRoadBuildCost(biome, baseCost = ENGINEERING_RULES.CONQUEST.ROAD_TROOP_COST) {
  return Math.max(8, Math.round(baseCost * Number(biome?.modifiers?.buildCostMult || 1)));
}

export function computeCampBuildCost(biome, baseCost = ENGINEERING_RULES.CONQUEST.CAMP_TROOP_COST) {
  return Math.max(12, Math.round(baseCost * Number(biome?.modifiers?.buildCostMult || 1)));
}

export function computeCannonBuildCost(biome, baseCost = ENGINEERING_RULES.CONQUEST.CANNON_TROOP_COST) {
  return Math.max(10, Math.round(baseCost * Number(biome?.modifiers?.buildCostMult || 1)));
}

export function computeTowerBuildCost(biome, baseCost = ENGINEERING_RULES.CONQUEST.TOWER_TROOP_COST) {
  return Math.max(8, Math.round(baseCost * Number(biome?.modifiers?.buildCostMult || 1)));
}

export function canBuildArcherTower({ fromNode, toNode, factionId, adjacency, existingTowers = 0, towersOnEdge = 0, tooClose = false, biome }) {
  if (!fromNode || fromNode.ownerId !== factionId) {
    return { ok: false, reason: tr('data.eng.towerOwn', 'Chỉ xây được Tháp Cung Thủ trên đoạn đường có thành của mình!') };
  }
  if (!toNode || fromNode.code === toNode.code || !adjacency?.get(fromNode.code)?.has(toNode.code)) {
    return { ok: false, reason: tr('data.eng.towerRoad', 'Hãy chọn vị trí nằm dọc tuyến đường nối với thành của mình!') };
  }
  if (tooClose) {
    return { ok: false, reason: tr('data.eng.towerClose', 'Vị trí này quá sát một Tháp Cung Thủ khác!') };
  }
  if (towersOnEdge >= ENGINEERING_RULES.CONQUEST.MAX_ARCHER_TOWERS_PER_EDGE) {
    return { ok: false, reason: tr('data.eng.towerEdgeMax', 'Mỗi đoạn đường chỉ dựng tối đa {max} Tháp Cung Thủ!', { max: ENGINEERING_RULES.CONQUEST.MAX_ARCHER_TOWERS_PER_EDGE }) };
  }
  if (existingTowers >= ENGINEERING_RULES.CONQUEST.MAX_ARCHER_TOWERS_PER_FACTION) {
    return { ok: false, reason: tr('data.eng.towerMax', 'Mỗi phe chỉ duy trì tối đa {max} Tháp Cung Thủ cùng lúc!', { max: ENGINEERING_RULES.CONQUEST.MAX_ARCHER_TOWERS_PER_FACTION }) };
  }
  const cost = computeTowerBuildCost(biome);
  const minNeed = Math.max(cost + 4, ENGINEERING_RULES.CONQUEST.TOWER_MIN_SOURCE_TROOPS);
  if (Math.floor(fromNode.troops) < minNeed) {
    return { ok: false, reason: tr('data.eng.towerMin', 'Thành nguồn cần tối thiểu {min} lính để dựng Tháp Cung Thủ (tốn {cost} lính)!', { min: minNeed, cost }) };
  }
  return {
    ok: true,
    cost,
    hp: ENGINEERING_RULES.CONQUEST.TOWER_HP,
    duration: ENGINEERING_RULES.CONQUEST.TOWER_DURATION_SEC,
    range: ENGINEERING_RULES.CONQUEST.TOWER_RANGE,
    interval: ENGINEERING_RULES.CONQUEST.TOWER_INTERVAL,
    damage: ENGINEERING_RULES.CONQUEST.TOWER_DAMAGE,
  };
}

export function canBuildAmbushCannon({ fromNode, toNode, factionId, adjacency, existingCannons = 0, existingCannonOnEdge = false, biome }) {
  if (!fromNode || fromNode.ownerId !== factionId) {
    return { ok: false, reason: tr('data.eng.cannonOwn', 'Select an allied city to deploy an Ambush Cannon along the road!') };
  }
  if (!toNode || fromNode.code === toNode.code || !adjacency?.get(fromNode.code)?.has(toNode.code)) {
    return { ok: false, reason: tr('data.eng.cannonRoad', 'Choose a road connected to the source city to place an Ambush Cannon!') };
  }
  if (existingCannonOnEdge) {
    return { ok: false, reason: tr('data.eng.cannonExists', 'This road already has an allied Ambush Cannon!') };
  }
  if (existingCannons >= ENGINEERING_RULES.CONQUEST.MAX_AMBUSH_CANNONS_PER_FACTION) {
    return { ok: false, reason: tr('data.eng.cannonMax', 'Maximum {max} Ambush Cannons active per faction!', { max: ENGINEERING_RULES.CONQUEST.MAX_AMBUSH_CANNONS_PER_FACTION }) };
  }
  const cost = computeCannonBuildCost(biome);
  if (Math.floor(fromNode.troops) < Math.max(cost + 5, ENGINEERING_RULES.CONQUEST.CANNON_MIN_SOURCE_TROOPS)) {
    return { ok: false, reason: tr('data.eng.cannonMin', 'Need at least {min} troops in the city to deploy an Ambush Cannon (costs {cost} troops)!', { min: Math.max(cost + 5, ENGINEERING_RULES.CONQUEST.CANNON_MIN_SOURCE_TROOPS), cost }) };
  }
  return {
    ok: true,
    cost,
    hp: ENGINEERING_RULES.CONQUEST.CANNON_HP,
    duration: ENGINEERING_RULES.CONQUEST.CANNON_DURATION_SEC,
    range: ENGINEERING_RULES.CONQUEST.CANNON_RANGE,
    interval: ENGINEERING_RULES.CONQUEST.CANNON_INTERVAL,
    damage: ENGINEERING_RULES.CONQUEST.CANNON_DAMAGE,
    splashRadius: ENGINEERING_RULES.CONQUEST.CANNON_SPLASH_RADIUS,
  };
}

export function canBuildCustomRoad({ fromNode, toNode, factionId, adjacency, existingCustomRoads = 0, biome }) {
  if (!fromNode || !toNode || fromNode.code === toNode.code) return { ok: false, reason: tr('data.eng.roadDiff', 'Select 2 different locations to build a road!') };
  if (fromNode.ownerId !== factionId) return { ok: false, reason: tr('data.eng.roadOwn', 'Engineers must depart from an allied city!') };
  if (adjacency?.get(fromNode.code)?.has(toNode.code)) return { ok: false, reason: tr('data.eng.roadExists', 'These two points are already connected by a road!') };
  if (existingCustomRoads >= ENGINEERING_RULES.CONQUEST.MAX_CUSTOM_ROADS_PER_FACTION) {
    return { ok: false, reason: tr('data.eng.roadMax', 'Maximum {max} custom roads per faction!', { max: ENGINEERING_RULES.CONQUEST.MAX_CUSTOM_ROADS_PER_FACTION }) };
  }
  const dist = Math.hypot(toNode.x - fromNode.x, toNode.y - fromNode.y);
  if (dist > ENGINEERING_RULES.CONQUEST.ROAD_MAX_DISTANCE) {
    return { ok: false, reason: tr('data.eng.roadFar', 'Distance is too far for engineers to build a direct road!') };
  }
  const cost = computeRoadBuildCost(biome);
  if (Math.floor(fromNode.troops) <= cost + 2) {
    return { ok: false, reason: tr('data.eng.roadMin', 'Need more than {min} troops in the source city to send {cost} engineers!', { min: cost + 2, cost }) };
  }
  return { ok: true, cost, dist, buildTime: ENGINEERING_RULES.CONQUEST.ROAD_BUILD_TIME };
}

export function canBuildTempCamp({ sourceNode, factionId, existingTempCamps = 0, biome }) {
  if (!sourceNode || sourceNode.ownerId !== factionId) return { ok: false, reason: tr('data.eng.campOwn', 'Select an allied city to establish a Temporary Camp!') };
  if (existingTempCamps >= ENGINEERING_RULES.CONQUEST.MAX_TEMP_CAMPS_PER_FACTION) {
    return { ok: false, reason: tr('data.eng.campMax', 'Maximum {max} Temporary Camps active per faction!', { max: ENGINEERING_RULES.CONQUEST.MAX_TEMP_CAMPS_PER_FACTION }) };
  }
  const cost = computeCampBuildCost(biome);
  if (Math.floor(sourceNode.troops) < Math.max(cost + 6, ENGINEERING_RULES.CONQUEST.CAMP_MIN_SOURCE_TROOPS)) {
    return { ok: false, reason: tr('data.eng.campMin', 'Need at least {min} troops in the city to build a Temporary Camp (costs {cost} troops)!', { min: Math.max(cost + 6, ENGINEERING_RULES.CONQUEST.CAMP_MIN_SOURCE_TROOPS), cost }) };
  }
  return { ok: true, cost, initialTroops: ENGINEERING_RULES.CONQUEST.CAMP_INITIAL_TROOPS, duration: ENGINEERING_RULES.CONQUEST.CAMP_DURATION_SEC };
}

function createSeededRng(seed = 2026) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function drawPeak(ctx, x, y, w, h, pal, isSnow, rng) {
  ctx.fillStyle = 'rgba(10, 16, 10, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.08, y + h * 0.06, w * 0.62, h * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal.mountainLit;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.52, y);
  ctx.lineTo(x - w * 0.04, y - h);
  ctx.lineTo(x + w * 0.04, y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.mountainDark;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.04, y - h);
  ctx.lineTo(x + w * 0.54, y);
  ctx.lineTo(x + w * 0.04, y);
  ctx.closePath();
  ctx.fill();

  if (h > 58 || isSnow) {
    ctx.fillStyle = isSnow ? 'rgba(244, 250, 255, 0.72)' : 'rgba(228, 232, 218, 0.42)';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.04, y - h);
    ctx.lineTo(x - w * 0.17, y - h * 0.65);
    ctx.lineTo(x - w * 0.02, y - h * 0.72);
    ctx.lineTo(x + w * 0.14, y - h * 0.64);
    ctx.closePath();
    ctx.fill();
  }

  if (rng() > 0.35 && !isSnow) {
    ctx.fillStyle = 'rgba(30, 62, 30, 0.75)';
    ctx.beginPath();
    ctx.arc(x - w * 0.28, y - 4, 10, 0, Math.PI * 2);
    ctx.arc(x + w * 0.25, y - 3, 9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTree(ctx, x, y, scale, kind, isSnow) {
  ctx.fillStyle = 'rgba(10, 18, 10, 0.3)';
  ctx.beginPath();
  ctx.ellipse(x + 4 * scale, y + 6 * scale, 12 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#4e3722';
  ctx.fillRect(x - 2 * scale, y - 4 * scale, 4 * scale, 10 * scale);

  if (kind === 0) {
    ctx.fillStyle = isSnow ? '#2d4d4a' : '#1e4324';
    ctx.beginPath();
    ctx.moveTo(x, y - 24 * scale);
    ctx.lineTo(x - 12 * scale, y - 3 * scale);
    ctx.lineTo(x + 12 * scale, y - 3 * scale);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isSnow ? '#d8edf5' : '#2d5c2f';
    ctx.beginPath();
    ctx.moveTo(x, y - 29 * scale);
    ctx.lineTo(x - 9 * scale, y - 12 * scale);
    ctx.lineTo(x + 9 * scale, y - 12 * scale);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 1) {
    ctx.fillStyle = '#244d24';
    ctx.beginPath();
    ctx.arc(x - 5 * scale, y - 10 * scale, 9 * scale, 0, Math.PI * 2);
    ctx.arc(x + 5 * scale, y - 9 * scale, 8.5 * scale, 0, Math.PI * 2);
    ctx.arc(x, y - 15 * scale, 9.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#437837';
    ctx.beginPath();
    ctx.arc(x - 2 * scale, y - 17 * scale, 5.5 * scale, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#8f5f24';
    ctx.beginPath();
    ctx.arc(x - 4 * scale, y - 10 * scale, 8 * scale, 0, Math.PI * 2);
    ctx.arc(x + 4 * scale, y - 9 * scale, 7.5 * scale, 0, Math.PI * 2);
    ctx.arc(x, y - 15 * scale, 8.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c48d37';
    ctx.beginPath();
    ctx.arc(x - 1.5 * scale, y - 16 * scale, 4.5 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBoulder(ctx, x, y, s, isSnow) {
  ctx.fillStyle = 'rgba(12, 18, 12, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + s * 0.45, s * 1.1, s * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isSnow ? '#73828a' : '#6b6d62';
  ctx.beginPath();
  ctx.moveTo(x - s, y + s * 0.25);
  ctx.lineTo(x - s * 0.65, y - s * 0.65);
  ctx.lineTo(x + s * 0.35, y - s * 0.72);
  ctx.lineTo(x + s, y + s * 0.1);
  ctx.lineTo(x + s * 0.4, y + s * 0.45);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = isSnow ? '#d4e5ee' : '#8b8e80';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.65, y - s * 0.65);
  ctx.lineTo(x + s * 0.35, y - s * 0.72);
  ctx.lineTo(x + s * 0.1, y - s * 0.1);
  ctx.lineTo(x - s * 0.55, y - s * 0.05);
  ctx.closePath();
  ctx.fill();
}

/**
 * Bộ vẽ địa hình sinh cảnh Tam Quốc dùng chung cho CẢ 2 CHẾ ĐỘ (Chiến Thế Lực & Sa Bàn Rút Gỗ)!
 * Vẽ 1 lần lên Offscreen Canvas => 60fps tuyệt đối!
 */
export function renderLivingBiomeBackground({
  width,
  height,
  pixelScale = 1,
  biome = BATTLEFIELD_BIOMES.TRUNG_NGUYEN,
  nodes = [],
  edges = [],
  nodeByCode = {},
  mode = 'CONQUEST',
  seed = 32001800,
}) {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(width * pixelScale));
  off.height = Math.max(1, Math.round(height * pixelScale));
  const ctx = off.getContext('2d', { alpha: false });
  if (pixelScale !== 1) ctx.scale(pixelScale, pixelScale);
  const pal = biome.palette;
  const isSnow = biome.code === 'BAC_CUONG';
  const isDesert = biome.code === 'THAO_NGUYEN';
  const isWater = biome.code === 'GIANG_NAM';
  const isMountain = biome.code === 'BA_THUC';
  const isJungle = biome.code === 'RUNG_RAM';
  const rng = createSeededRng(seed + biome.code.charCodeAt(0) * 997);

  // 1. Nền sinh cảnh theo vùng đất
  const baseGrad = ctx.createRadialGradient(width * 0.5, height * 0.48, width * 0.08, width * 0.5, height * 0.5, width * 0.76);
  baseGrad.addColorStop(0, pal.center);
  baseGrad.addColorStop(0.58, pal.mid);
  baseGrad.addColorStop(1, pal.edge);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Các mảng sinh cảnh mềm mại (đồi cỏ, cồn cát, đầm lầy, băng tuyết)
  for (let i = 0; i < 54; i += 1) {
    ctx.fillStyle = pal.patches[i % pal.patches.length];
    ctx.beginPath();
    ctx.ellipse(rng() * width, rng() * height, 110 + rng() * 260, 70 + rng() * 165, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ruộng lúa vàng quanh Kho Lương
  for (const n of nodes) {
    if (n.tier !== 'KHO_LUONG') continue;
    ctx.fillStyle = 'rgba(196, 160, 68, 0.28)';
    ctx.beginPath();
    ctx.ellipse(n.x, n.y, 136, 92, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Sông suối / Hồ nước đặc trưng theo vùng (Giang Nam sông rộng, Sa Mạc có ốc đảo!)
  const strokeWater = (pts, w, col) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i += 1) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    ctx.stroke();
  };

  if (mode === 'ARENA') {
    if (isDesert) {
      const oases = [[width * 0.5, height * 0.22], [width * 0.5, height * 0.78]];
      for (const [ox, oy] of oases) {
        ctx.fillStyle = 'rgba(72, 126, 58, 0.35)';
        ctx.beginPath(); ctx.ellipse(ox, oy, 135, 68, 0.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pal.waterShallow;
        ctx.beginPath(); ctx.ellipse(ox, oy, 72, 34, 0.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pal.waterDeep;
        ctx.beginPath(); ctx.ellipse(ox, oy, 42, 18, 0.1, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      const wMult = isWater ? 1.5 : 1.0;
      const riverPaths = [[[width * 0.5, -20], [width * 0.48, height * 0.35], [width * 0.52, height * 0.68], [width * 0.5, height + 20]]];
      for (const pts of riverPaths) {
        strokeWater(pts, 66 * wMult, pal.waterShore);
        strokeWater(pts, 46 * wMult, pal.waterShallow);
        strokeWater(pts, 26 * wMult, pal.waterDeep);
        strokeWater(pts, 5, 'rgba(200, 238, 248, 0.26)');
      }
    }
  }

  // Tránh vẽ đè lên thành trì / quan đạo / vùng xếp quân Rút Gỗ
  const isClear = (px, py, padNode = 108, padRoad = 46) => {
    if (mode === 'ARENA') {
      // Trong Sa Bàn Rút Gỗ, giữ sạch khu vực đánh nhau ở giữa (chủ yếu trang trí rìa trên/dưới/góc đẹp mắt & thoáng!)
      const inPlayBand = py > height * 0.15 && py < height * 0.88 && px > width * 0.08 && px < width * 0.92;
      if (inPlayBand) return false;
    }
    for (const n of nodes) {
      if (Math.hypot(px - n.x, py - n.y) < padNode) return false;
    }
    for (const [a, b] of edges) {
      const na = nodeByCode[a];
      const nb = nodeByCode[b];
      if (na && nb && pointToSegmentDist(px, py, na.x, na.y, nb.x, nb.y) < padRoad) return false;
    }
    return true;
  };

  // 4. Dãy núi trang trí viền (chỉ vẽ viền nhẹ cho Arena; trong Conquest dùng Dãy Núi Thật từ bản đồ chính!)
  if (mode === 'ARENA') {
    const peakFactor = isMountain ? 1.7 : isDesert ? 0.85 : 1.0;
    const ridgeZones = [
      [width * 0.08, height * 0.07], [width * 0.27, height * 0.06], [width * 0.5, height * 0.055],
      [width * 0.73, height * 0.06], [width * 0.92, height * 0.07],
      [width * 0.1, height * 0.95], [width * 0.34, height * 0.96], [width * 0.66, height * 0.96], [width * 0.9, height * 0.95],
    ];
    for (const [zx, zy] of ridgeZones) {
      const cnt = Math.round(2 * peakFactor);
      for (let k = 0; k < cnt; k += 1) {
        const mx = zx + (rng() - 0.5) * 260;
        const my = zy + (rng() - 0.5) * 90;
        if (isClear(mx, my, 125, 56)) {
          drawPeak(ctx, mx, my, (95 + rng() * 82) * (isMountain ? 1.15 : 1), (52 + rng() * 58) * (isMountain ? 1.2 : 1), pal, isSnow, rng);
        }
      }
    }
  }

  // 5. Cỏ xanh & Hoa dại đủ màu
  const grassCount = mode === 'ARENA' ? 180 : isDesert ? 220 : 540;
  for (let i = 0; i < grassCount; i += 1) {
    const gx = 32 + rng() * (width - 64);
    const gy = 32 + rng() * (height - 64);
    if (!isClear(gx, gy, 56, 22)) continue;

    ctx.strokeStyle = isDesert ? 'rgba(156, 138, 68, 0.55)' : isSnow ? 'rgba(182, 206, 218, 0.45)' : 'rgba(104, 156, 72, 0.62)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 4, gy - 8);
    ctx.moveTo(gx, gy); ctx.lineTo(gx + 1, gy - 10);
    ctx.moveTo(gx, gy); ctx.lineTo(gx + 5, gy - 7);
    ctx.stroke();

    if (rng() < (isJungle ? 0.52 : 0.36)) {
      ctx.fillStyle = pal.flowers[Math.floor(rng() * pal.flowers.length)];
      ctx.beginPath();
      ctx.arc(gx + (rng() - 0.5) * 9, gy - 7 + (rng() - 0.5) * 4, 2.3 + rng() * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 6. Đất đá & Tảng đá rêu phong
  const rockCount = mode === 'ARENA' ? 40 : isMountain ? 135 : 100;
  for (let i = 0; i < rockCount; i += 1) {
    const rx = 40 + rng() * (width - 80);
    const ry = 40 + rng() * (height - 80);
    if (!isClear(rx, ry, 84, 30)) continue;
    drawBoulder(ctx, rx, ry, 7 + rng() * 11, isSnow);
  }

  // 7. Rừng cây (thông, cổ thụ, lá thu — sắp xếp 2.5D theo trục Y)
  const treePoints = [];
  for (const n of nodes) {
    if (n.tier === 'TRAI_SON_TAC') {
      for (let k = 0; k < 14; k += 1) {
        const a = rng() * Math.PI * 2;
        const d = 66 + rng() * 76;
        const tx = n.x + Math.cos(a) * d;
        const ty = n.y + Math.sin(a) * d;
        if (isClear(tx, ty, 64, 28)) treePoints.push({ x: tx, y: ty, scale: 0.9 + rng() * 0.45, kind: 0 });
      }
    }
  }
  const treeTotal = mode === 'ARENA' ? 65 : isDesert ? 95 : isJungle ? 340 : 275;
  for (let i = 0; i < treeTotal; i += 1) {
    const tx = 44 + rng() * (width - 88);
    const ty = 44 + rng() * (height - 88);
    if (!isClear(tx, ty, 94, 36)) continue;
    const r = rng();
    const kind = r < biome.treeMix.pine ? 0 : r < biome.treeMix.pine + biome.treeMix.broad ? 1 : 2;
    treePoints.push({ x: tx, y: ty, scale: 0.78 + rng() * 0.62, kind });
  }
  treePoints.sort((a, b) => a.y - b.y);
  for (const tp of treePoints) drawTree(ctx, tp.x, tp.y, tp.scale, tp.kind, isSnow);

  // 8. Mạng lưới Quan Đạo lát đất đá to rõ cho Chiến Thế Lực 5400×3040
  if (mode === 'CONQUEST') {
    const roadScale = Math.max(1, width / 3600);
    ctx.lineCap = 'round';
    for (const [a, b] of edges) {
      const na = nodeByCode[a];
      const nb = nodeByCode[b];
      if (!na || !nb) continue;
      ctx.strokeStyle = pal.roadBorder;
      ctx.lineWidth = 20 * roadScale;
      ctx.beginPath(); ctx.moveTo(na.x, na.y); ctx.lineTo(nb.x, nb.y); ctx.stroke();

      ctx.strokeStyle = pal.roadFill;
      ctx.lineWidth = 13 * roadScale;
      ctx.beginPath(); ctx.moveTo(na.x, na.y); ctx.lineTo(nb.x, nb.y); ctx.stroke();

      ctx.strokeStyle = 'rgba(240, 220, 174, 0.46)';
      ctx.lineWidth = 3 * roadScale;
      ctx.setLineDash([16 * roadScale, 14 * roadScale]);
      ctx.beginPath(); ctx.moveTo(na.x, na.y); ctx.lineTo(nb.x, nb.y); ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  ctx.strokeStyle = 'rgba(218, 186, 118, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, width - 20, height - 20);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return off;
}

export function createAmbientLife(width, height, biome) {
  const clouds = Array.from({ length: 4 }, (_, i) => ({
    x: i * (width / 3.6) + 140,
    y: height * (0.18 + (i % 3) * 0.3),
    rx: 210 + (i % 2) * 90,
    ry: 72 + (i % 2) * 28,
    speed: 14 + i * 3,
  }));
  const birds = Array.from({ length: 6 }, (_, i) => ({
    x: (i * (width / 5)) % width,
    y: 120 + (i * 195) % Math.max(200, height - 240),
    speed: 40 + (i % 3) * 14,
    phase: i * 1.4,
  }));
  const weatherCount = biome?.weather === 'SNOW' ? 38 : biome?.weather === 'DUST' ? 24 : biome?.weather === 'FIREFLY' ? 24 : 0;
  const weatherParticles = Array.from({ length: weatherCount }, (_, i) => ({
    x: (i * 137) % width,
    y: (i * 211) % height,
    vx: biome.weather === 'DUST' ? 68 + (i % 4) * 18 : biome.weather === 'SNOW' ? -14 + (i % 3) * 10 : (i % 2 ? 12 : -12),
    vy: biome.weather === 'SNOW' ? 36 + (i % 4) * 12 : biome.weather === 'DUST' ? 8 : -8 + (i % 3) * 7,
    size: biome.weather === 'SNOW' ? 2.5 + (i % 3) : 2.2,
    phase: i * 0.9,
  }));
  return { clouds, birds, weatherParticles, weather: biome?.weather || 'CLEAR' };
}

export function updateAmbientLife(ambient, width, height, elapsed, dt) {
  if (!ambient) return;
  for (const cl of ambient.clouds) {
    cl.x += cl.speed * dt;
    if (cl.x - cl.rx > width + 80) cl.x = -cl.rx - 60;
  }
  for (const bd of ambient.birds) {
    bd.x += bd.speed * dt;
    bd.y += Math.sin(elapsed * 1.4 + bd.phase) * 9 * dt;
    if (bd.x > width + 60) { bd.x = -60; bd.y = 110 + ((bd.y + 280) % Math.max(180, height - 220)); }
  }
  for (const wp of ambient.weatherParticles) {
    wp.x += wp.vx * dt;
    wp.y += wp.vy * dt;
    if (wp.x > width + 20) wp.x = -20;
    if (wp.x < -20) wp.x = width + 20;
    if (wp.y > height + 20) wp.y = -20;
    if (wp.y < -20) wp.y = height + 20;
  }
}

export function drawAmbientLife(ctx, ambient, elapsed) {
  if (!ambient) return;
  ctx.fillStyle = ambient.weather === 'MIST' ? 'rgba(225, 244, 240, 0.065)' : 'rgba(235, 245, 228, 0.042)';
  for (const cl of ambient.clouds) {
    ctx.beginPath();
    ctx.ellipse(cl.x, cl.y, cl.rx, cl.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (ambient.weather !== 'SNOW') {
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.62)';
    ctx.lineWidth = 2;
    for (const bd of ambient.birds) {
      const flap = Math.sin(elapsed * 9 + bd.phase) * 5;
      ctx.beginPath();
      ctx.moveTo(bd.x - 8, bd.y + flap);
      ctx.quadraticCurveTo(bd.x - 3, bd.y - 4, bd.x, bd.y);
      ctx.quadraticCurveTo(bd.x + 3, bd.y - 4, bd.x + 8, bd.y + flap);
      ctx.stroke();
    }
  }
  if (ambient.weather === 'SNOW') {
    ctx.fillStyle = 'rgba(242, 250, 255, 0.72)';
    for (const wp of ambient.weatherParticles) {
      ctx.beginPath(); ctx.arc(wp.x, wp.y, wp.size, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ambient.weather === 'DUST') {
    ctx.strokeStyle = 'rgba(238, 206, 138, 0.34)';
    ctx.lineWidth = 2;
    for (const wp of ambient.weatherParticles) {
      ctx.beginPath(); ctx.moveTo(wp.x, wp.y); ctx.lineTo(wp.x - 24, wp.y - 3); ctx.stroke();
    }
  } else if (ambient.weather === 'FIREFLY') {
    for (const wp of ambient.weatherParticles) {
      const glow = 0.35 + 0.55 * Math.abs(Math.sin(elapsed * 3 + wp.phase));
      ctx.fillStyle = `rgba(204, 255, 130, ${glow.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(wp.x, wp.y, wp.size + 1, 0, Math.PI * 2); ctx.fill();
    }
  }
}
