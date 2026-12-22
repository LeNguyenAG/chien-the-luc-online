import { ARENA_REGIONS } from './arena.rules.js';

export const REGION_BY_CODE = Object.freeze(
  Object.fromEntries(ARENA_REGIONS.map((r) => [r.code, r])),
);

export const ALL_REGION_CODES = Object.freeze(ARENA_REGIONS.map((r) => r.code));

function normalizeShares(rawShares = []) {
  const merged = new Map();
  for (const s of rawShares) {
    const code = s?.empireCode;
    const shareVal = Number(s?.share || 0);
    if (!code || !REGION_BY_CODE[code] || shareVal <= 0) continue;
    merged.set(code, (merged.get(code) || 0) + shareVal);
  }
  let entries = Array.from(merged.entries())
    .filter(([, val]) => val >= 5)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  if (!entries.length) return [];

  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  let normalized = entries.map(([code, val]) => ({
    empireCode: code,
    empireName: REGION_BY_CODE[code].name,
    empireShort: REGION_BY_CODE[code].short,
    color: REGION_BY_CODE[code].color,
    share: Math.max(5, Math.round((val / total) * 100)),
  }));

  // Cân chỉnh tổng đúng bằng 100%
  const diff = 100 - normalized.reduce((s, item) => s + item.share, 0);
  if (diff !== 0 && normalized[0]) {
    normalized[0].share = Math.max(1, normalized[0].share + diff);
  }

  // Nếu 1 phe chiếm >= 95% thì quy về 100% trọn vẹn
  if (normalized.length === 1 || normalized[0].share >= 95) {
    const top = normalized[0];
    normalized = [{ ...top, share: 100 }];
  }

  return normalized;
}

import { tr } from '../i18n/runtime.js';

export function createFreshSeason(seasonNumber = 1, hallOfFame = []) {
  const territories = {};
  for (const r of ARENA_REGIONS) {
    territories[r.code] = {
      regionCode: r.code,
      nativeName: r.name,
      nativeShort: r.short,
      nativeColor: r.color,
      shares: [
        {
          empireCode: r.code,
          empireName: r.name,
          empireShort: r.short,
          color: r.color,
          share: 100,
        },
      ],
      dominantEmpireCode: r.code,
      isSplit: false,
      cityOwners: {},
      lastBattleAt: null,
    };
  }
  return {
    seasonNumber: Math.max(1, Number(seasonNumber) || 1),
    seasonName: tr('sr.seasonN', 'Season {n}', { n: Math.max(1, Number(seasonNumber) || 1) }),
    status: 'ACTIVE', // ACTIVE | UNIFIED
    startedAt: new Date().toISOString(),
    unifiedAt: null,
    champion: null,
    territories,
    battles: [],
    hallOfFame: Array.isArray(hallOfFame) ? [...hallOfFame] : [],
  };
}

export function computeSeasonEmpires(season) {
  const map = new Map();
  const territories = season?.territories || {};
  const battleStats = new Map();

  for (const b of season?.battles || []) {
    const isDraw = b?.outcome === 'DRAW';
    for (const p of b?.participants || []) {
      const empCode = p?.empireCode || p?.regionCode;
      if (!empCode || !REGION_BY_CODE[empCode]) continue;
      if (!battleStats.has(empCode)) battleStats.set(empCode, { wins: 0, losses: 0, draws: 0, battles: 0 });
      const st = battleStats.get(empCode);
      st.battles += 1;
      if (isDraw) st.draws += 1;
      else if (p.won) st.wins += 1;
      else st.losses += 1;
    }
  }

  for (const r of ARENA_REGIONS) {
    const terr = territories[r.code];
    const shares = terr?.shares?.length
      ? terr.shares
      : [{ empireCode: r.code, empireName: r.name, empireShort: r.short, color: r.color, share: 100 }];

    for (const s of shares) {
      if (!REGION_BY_CODE[s.empireCode] || s.share <= 0) continue;
      if (!map.has(s.empireCode)) {
        const meta = REGION_BY_CODE[s.empireCode];
        map.set(s.empireCode, {
          empireCode: s.empireCode,
          empireName: meta.name,
          empireShort: meta.short,
          color: meta.color,
          fullRegions: [],
          partialRegions: [],
          weightedRegions: 0,
        });
      }
      const emp = map.get(s.empireCode);
      emp.weightedRegions += s.share / 100;
      if (s.share >= 99) {
        emp.fullRegions.push(r.code);
      } else {
        emp.partialRegions.push({ regionCode: r.code, regionName: r.name, share: s.share });
      }
    }
  }

  return Array.from(map.values())
    .map((emp) => {
      const rounded = Math.round(emp.weightedRegions * 100) / 100;
      const allOwnedCodes = [
        ...emp.fullRegions,
        ...emp.partialRegions.map((p) => p.regionCode),
      ];
      const conqueredNames = emp.fullRegions
        .filter((c) => c !== emp.empireCode)
        .map((c) => REGION_BY_CODE[c]?.name || c);
      const splitNames = emp.partialRegions.map((p) => `${p.share}% ${p.regionName}`);
      const extraParts = [...conqueredNames, ...splitNames];
      const st = battleStats.get(emp.empireCode) || { wins: 0, losses: 0, draws: 0, battles: 0 };
      const winRate = st.battles > 0 ? Math.round((st.wins / st.battles) * 100) : 0;
      const seasonPoints = Math.round(rounded * 100 + st.wins * 40 + st.draws * 12);
      return {
        ...emp,
        weightedRegions: rounded,
        sharePct: Math.round((rounded / ARENA_REGIONS.length) * 1000) / 10,
        allOwnedCodes,
        wins: st.wins,
        losses: st.losses,
        draws: st.draws,
        battles: st.battles,
        winRate,
        seasonPoints,
        displayTitle: extraParts.length
          ? `${emp.empireName} (${extraParts.slice(0, 3).join(', ')}${extraParts.length > 3 ? ` +${extraParts.length - 3}` : ''})`
          : emp.empireName,
      };
    })
    .sort((a, b) => b.weightedRegions - a.weightedRegions || b.seasonPoints - a.seasonPoints || b.wins - a.wins);
}

export function resolveControllingEmpire(season, regionCode) {
  const terr = season?.territories?.[regionCode];
  if (!terr || !terr.shares?.length) return regionCode;
  return terr.dominantEmpireCode || terr.shares[0].empireCode || regionCode;
}

export function isRegionFullyOwnedBy(season, regionCode, empireCode) {
  const terr = season?.territories?.[regionCode];
  if (!terr || !terr.shares?.length) return regionCode === empireCode;
  return !terr.isSplit && terr.shares.length === 1 && terr.shares[0].empireCode === empireCode;
}

/**
 * Tính danh sách các vùng ĐỐI THỦ giáp biên giới thực tế của cả Đế chế (gồm cả vùng gốc lẫn vùng đã chiếm trọn/1 phần!):
 * - Nếu Đế chế A chiếm trọn B, và D giáp B -> D nằm trong danh sách gợi ý vùng A có thể đánh!
 * - Loại trừ tuyệt đối các vùng mà A đã chiếm trọn 100% (không cho tự đánh nhau trong cùng đế chế!).
 */
export function getEmpireFrontierTargets(season, empireCode) {
  const territories = season?.territories || {};
  const controlledRegions = [];
  for (const r of ARENA_REGIONS) {
    const terr = territories[r.code];
    const hasShare = terr?.shares?.some((s) => s.empireCode === empireCode && s.share > 0);
    if (hasShare || (!terr && r.code === empireCode)) {
      controlledRegions.push(r.code);
    }
  }
  const seenTargets = new Map();
  for (const fromCode of controlledRegions) {
    const meta = REGION_BY_CODE[fromCode];
    for (const nbCode of meta?.neighbors || []) {
      if (isRegionFullyOwnedBy(season, nbCode, empireCode)) continue;
      if (seenTargets.has(nbCode)) continue;
      const nbTerr = territories[nbCode];
      const defEmp = resolveControllingEmpire(season, nbCode);
      seenTargets.set(nbCode, {
        regionCode: nbCode,
        regionName: REGION_BY_CODE[nbCode]?.name || nbCode,
        defenderEmpireCode: defEmp,
        defenderEmpireName: REGION_BY_CODE[defEmp]?.name || defEmp,
        isSplit: Boolean(nbTerr?.isSplit),
        viaRegionCode: fromCode,
        viaRegionName: meta?.name || fromCode,
      });
    }
  }
  // Thêm cả các vùng đang bị chia 2 màu mà đế chế này đang tranh chấp (có thể đánh tiếp để thống nhất trọn vẹn!)
  for (const fromCode of controlledRegions) {
    const terr = territories[fromCode];
    if (terr?.isSplit && !seenTargets.has(fromCode)) {
      const otherShare = terr.shares.find((s) => s.empireCode !== empireCode);
      const defEmp = otherShare?.empireCode || resolveControllingEmpire(season, fromCode);
      seenTargets.set(fromCode, {
        regionCode: fromCode,
        regionName: REGION_BY_CODE[fromCode]?.name || fromCode,
        defenderEmpireCode: defEmp,
        defenderEmpireName: REGION_BY_CODE[defEmp]?.name || defEmp,
        isSplit: true,
        viaRegionCode: fromCode,
        viaRegionName: REGION_BY_CODE[fromCode]?.name || fromCode,
      });
    }
  }
  return {
    empireCode,
    empireName: REGION_BY_CODE[empireCode]?.name || empireCode,
    controlledRegions,
    targets: Array.from(seenTargets.values()),
  };
}

function getControlledRegionsOfEmpire(season, empireCode) {
  const territories = season?.territories || {};
  const list = [];
  for (const r of ARENA_REGIONS) {
    const terr = territories[r.code];
    const hasShare = terr?.shares?.some((s) => s.empireCode === empireCode && s.share > 0);
    if (hasShare || (!terr && r.code === empireCode)) list.push(r.code);
  }
  if (!list.length && REGION_BY_CODE[empireCode]) list.push(empireCode);
  return list;
}

export function areRegionsOrEmpiresBordering(season, regionCodeA, regionCodeB) {
  if (!regionCodeA || !regionCodeB) return false;
  if (regionCodeA === regionCodeB) return true;
  const empA = resolveControllingEmpire(season, regionCodeA);
  const empB = resolveControllingEmpire(season, regionCodeB);
  const setA = new Set(getControlledRegionsOfEmpire(season, empA));
  const setB = new Set(getControlledRegionsOfEmpire(season, empB));
  setA.add(regionCodeA);
  setB.add(regionCodeB);

  for (const rA of setA) {
    if (setB.has(rA)) return true; // Cùng tranh chấp 1 vùng đang chia màu
    const nbs = REGION_BY_CODE[rA]?.neighbors || [];
    for (const nb of nbs) {
      if (setB.has(nb)) return true;
    }
  }
  for (const rB of setB) {
    const nbs = REGION_BY_CODE[rB]?.neighbors || [];
    for (const nb of nbs) {
      if (setA.has(nb)) return true;
    }
  }
  return false;
}

/**
 * Kiểm tra tính hợp lệ của cặp/nhóm vùng tham chiến trong Mùa Giải:
 * 1. CẤM 2 vùng đều thuộc trọn vẹn CÙNG 1 Đế chế tuyên chiến với nhau (VD: A đã chiếm trọn B & C thì B không được đánh C!).
 * 2. CẤM đánh vượt biên không giáp ranh: toàn bộ các thế lực tham chiến phải tạo thành 1 MẶT TRẬN LIỀN KỀ GIÁP BIÊN GIỚI thực tế!
 */
export function validateSeasonMatchup(season, regionCodes = []) {
  const seenFullByEmpire = new Map();
  const resolved = [];
  for (const rCode of regionCodes) {
    if (!REGION_BY_CODE[rCode]) continue;
    const terr = season?.territories?.[rCode];
    const empCode = resolveControllingEmpire(season, rCode);
    const isFull = !terr?.isSplit;
    resolved.push({ regionCode: rCode, empireCode: empCode, isFull });
    if (isFull) {
      if (seenFullByEmpire.has(empCode)) {
        const prevRegion = seenFullByEmpire.get(empCode);
        const empName = REGION_BY_CODE[empCode]?.name || empCode;
        const n1 = REGION_BY_CODE[prevRegion]?.name || prevRegion;
        const n2 = REGION_BY_CODE[rCode]?.name || rCode;
        return {
          ok: false,
          reason: tr('sr.sameEmp', 'Same empire', { n1, n2, emp: empName }),
          resolved,
        };
      }
      seenFullByEmpire.set(empCode, rCode);
    }
  }

  // Ràng buộc 2: Mọi phe tham chiến PHẢI tạo thành 1 khối mặt trận liền kề giáp biên giới!
  if (resolved.length >= 2) {
    const visited = new Set([0]);
    const queue = [0];
    while (queue.length) {
      const i = queue.shift();
      for (let j = 0; j < resolved.length; j += 1) {
        if (visited.has(j)) continue;
        if (areRegionsOrEmpiresBordering(season, resolved[i].regionCode, resolved[j].regionCode)) {
          visited.add(j);
          queue.push(j);
        }
      }
    }
    if (visited.size < resolved.length) {
      const baseName = REGION_BY_CODE[resolved[0].regionCode]?.name || resolved[0].regionCode;
      const isolated = resolved.find((_, idx) => !visited.has(idx));
      const badName = REGION_BY_CODE[isolated.regionCode]?.name || isolated.regionCode;
      return {
        ok: false,
        reason: tr('sr.notAdj', 'Not adjacent', { bad: badName, base: baseName }),
        resolved,
      };
    }
  }
  return { ok: true, resolved };
}

function setTerritoryShares(season, regionCode, nextShares, nowIso) {
  const terr = season.territories[regionCode];
  if (!terr) return null;
  const normalized = normalizeShares(nextShares);
  if (!normalized.length) return null;
  terr.shares = normalized;
  terr.isSplit = normalized.length > 1;
  terr.dominantEmpireCode = normalized.length > 1 && normalized[0].share === normalized[1].share
    ? normalized[0].empireCode
    : normalized[0].empireCode;
  terr.lastBattleAt = nowIso;
  return terr;
}

/**
 * Ghi nhận kết quả trận chiến (từ bất kỳ mini-game nào: CONQUEST, ARENA, CHESS — Online hoặc Local)
 * vào Mùa Giải hiện tại:
 * - FULL_CONQUEST: Chuyển toàn bộ 100% phần đất của các phe thua sang phe/liên minh thắng!
 * - PARTIAL_CONQUEST: Chia tỷ lệ % theo đúng số thành thực tế mỗi bên chiếm trong vùng đó -> sơn 2 màu!
 * - SURRENDER / DRAW: Chia đôi lãnh thổ tranh chấp (mặc định 50/50 hoặc theo thành đã chiếm 30%–70%) -> sơn nửa màu bên này, nửa màu phe kia!
 */
export function applySeasonBattleResult(seasonInput, payload = {}) {
  const season = JSON.parse(JSON.stringify(seasonInput || createFreshSeason(1)));
  if (season.status === 'UNIFIED') {
    return { season, changedRegions: [], unifiedNow: false };
  }

  const nowIso = new Date().toISOString();
  const gameType = ['CONQUEST', 'ARENA', 'CHESS'].includes(payload.gameType) ? payload.gameType : 'CONQUEST';
  const mode = payload.mode === 'ONLINE' ? 'ONLINE' : 'LOCAL';
  const outcome = ['FULL_CONQUEST', 'PARTIAL_CONQUEST', 'SURRENDER', 'DRAW'].includes(payload.outcome)
    ? payload.outcome
    : 'FULL_CONQUEST';

  const rawParticipants = Array.isArray(payload.participants) ? payload.participants : [];
  const participants = rawParticipants
    .filter((p) => p && REGION_BY_CODE[p.regionCode || p.empireCode])
    .map((p) => {
      const regCode = REGION_BY_CODE[p.regionCode] ? p.regionCode : p.empireCode;
      const empCode = REGION_BY_CODE[p.empireCode]
        ? p.empireCode
        : resolveControllingEmpire(season, regCode);
      return {
        regionCode: regCode,
        empireCode: empCode,
        empireName: REGION_BY_CODE[empCode]?.name || empCode,
        displayName: p.displayName || REGION_BY_CODE[empCode]?.name || empCode,
        teamId: p.teamId || 'FFA',
        isAi: Boolean(p.isAi),
        won: Boolean(p.won),
        surrendered: Boolean(p.surrendered),
        citiesHeld: Math.max(0, Number(p.citiesHeld || 0)),
      };
    });

  if (participants.length < 2) {
    return { season, changedRegions: [], unifiedNow: false };
  }

  const changedRegions = [];
  const breakdown = payload.regionCityBreakdown && typeof payload.regionCityBreakdown === 'object'
    ? payload.regionCityBreakdown
    : null;
  const cityOwnersPayload = payload.regionCityOwners && typeof payload.regionCityOwners === 'object'
    ? payload.regionCityOwners
    : null;

  const updateCityOwnersForRegion = (regionCode, ownerMap) => {
    const terr = season.territories[regionCode];
    if (!terr || !ownerMap || typeof ownerMap !== 'object') return;
    if (!terr.cityOwners || typeof terr.cityOwners !== 'object') terr.cityOwners = {};
    for (const [cityCode, empCode] of Object.entries(ownerMap)) {
      if (cityCode && REGION_BY_CODE[empCode]) terr.cityOwners[cityCode] = empCode;
    }
  };

  const winners = participants.filter((p) => p.won);
  const losers = participants.filter((p) => !p.won);
  const primaryWinner = winners.sort((a, b) => b.citiesHeld - a.citiesHeld)[0]
    || (payload.winnerEmpireCode && REGION_BY_CODE[payload.winnerEmpireCode]
      ? { empireCode: payload.winnerEmpireCode, empireName: REGION_BY_CODE[payload.winnerEmpireCode].name }
      : null);

  const sharesSignature = (shares = []) => shares
    .map((s) => `${s.empireCode}:${Math.round(Number(s.share || 0))}`)
    .sort()
    .join('|');

  // 1. Nếu có bản phân bổ thành cụ thể theo từng vùng (Chiến Thế Lực đình chiến/đầu hàng/một phần)
  if (breakdown && (outcome === 'PARTIAL_CONQUEST' || outcome === 'SURRENDER' || outcome === 'DRAW')) {
    let anyRegionSplit = false;
    let anyRegionChanged = false;

    for (const [targetRegionCode, countsByEmpire] of Object.entries(breakdown)) {
      const prevTerr = season.territories[targetRegionCode];
      if (!prevTerr || !countsByEmpire || typeof countsByEmpire !== 'object') continue;
      const entries = Object.entries(countsByEmpire)
        .filter(([emp, cnt]) => REGION_BY_CODE[emp] && Number(cnt) > 0);
      if (!entries.length) continue;

      const total = entries.reduce((s, [, c]) => s + Number(c), 0);
      const nextShares = entries.map(([emp, cnt]) => ({
        empireCode: emp,
        share: Math.round((Number(cnt) / total) * 100),
      }));

      // Giữ nguyên 100% lãnh thổ hậu phương chưa bị xâm phạm!
      // CHỈ chia % cho vùng thực sự có thành bị chia đôi giữa 2 phe trên chiến trường,
      // hoặc đổi chủ 100% nếu 1 bên đã chiếm sạch toàn bộ thành của vùng đó!
      const prevSig = sharesSignature(prevTerr.shares);
      const updated = setTerritoryShares(season, targetRegionCode, nextShares, nowIso);
      if (updated) {
        if (updated.isSplit) {
          anyRegionSplit = true;
          if (cityOwnersPayload?.[targetRegionCode]) updateCityOwnersForRegion(targetRegionCode, cityOwnersPayload[targetRegionCode]);
        } else {
          updated.cityOwners = {};
        }
        const nextSig = sharesSignature(updated.shares);
        if (nextSig !== prevSig) {
          anyRegionChanged = true;
          changedRegions.push({
            regionCode: targetRegionCode,
            regionName: updated.nativeName,
            shares: updated.shares,
            isSplit: updated.isSplit,
            dominantEmpireCode: updated.dominantEmpireCode,
            cityOwners: updated.cityOwners || {},
          });
        }
      }
    }

    // Nếu hòa hoãn (DRAW) khi chưa có thành nào đổi chủ ở bất kỳ vùng nào -> CHỈ chia đôi 50/50 DUY NHẤT vùng đang tranh chấp mục tiêu (participants[1].regionCode), tuyệt đối KHÔNG chia đôi hậu phương của 2 bên!
    if (outcome === 'DRAW' && !anyRegionSplit && !anyRegionChanged && participants.length >= 2) {
      const a = participants[0];
      const b = participants[1];
      const contestedCode = b.regionCode;
      if (contestedCode && season.territories[contestedCode] && a.empireCode !== b.empireCode) {
        const updated = setTerritoryShares(season, contestedCode, [
          { empireCode: a.empireCode, share: 50 },
          { empireCode: b.empireCode, share: 50 },
        ], nowIso);
        if (updated) {
          changedRegions.push({
            regionCode: contestedCode,
            regionName: updated.nativeName,
            shares: updated.shares,
            isSplit: updated.isSplit,
            dominantEmpireCode: updated.dominantEmpireCode,
          });
        }
      }
    }
  } else if (outcome === 'DRAW') {
    // 2. Hòa nhau (không có breakdown chi tiết): chia đôi 50% / 50% vùng tranh chấp chính của bên phòng thủ!
    const a = participants[0];
    const b = participants[1];
    const contestedRegion = b.regionCode;
    const updated = setTerritoryShares(season, contestedRegion, [
      { empireCode: a.empireCode, share: 50 },
      { empireCode: b.empireCode, share: 50 },
    ], nowIso);
    if (updated) {
      changedRegions.push({
        regionCode: contestedRegion,
        regionName: updated.nativeName,
        shares: updated.shares,
        isSplit: updated.isSplit,
      });
    }
  } else if (outcome === 'SURRENDER' || outcome === 'PARTIAL_CONQUEST') {
    // 3. Đầu hàng bảo toàn quân hoặc chiếm một phần: bên thắng lấy 50% vùng của bên thua/đầu hàng, bên thua giữ 50%!
    const winnerEmp = primaryWinner?.empireCode || participants[0].empireCode;
    const targets = losers.length ? losers : [participants[1]];
    for (const loser of targets) {
      const targetCode = loser.regionCode;
      if (loser.empireCode === winnerEmp) continue;
      const terr = season.territories[targetCode];
      if (!terr) continue;
      // Gộp 50% từ phần của bên thua sang bên thắng (nếu bên thắng đã giữ >=50% từ trận trước thì trọn vẹn 100%!)
      const existingWinnerShare = terr.shares.find((s) => s.empireCode === winnerEmp)?.share || 0;
      const existingLoserShare = terr.shares.find((s) => s.empireCode === loser.empireCode)?.share || 0;
      const transfer = Math.min(existingLoserShare || 50, 50);
      const nextShares = terr.shares
        .map((s) => (s.empireCode === loser.empireCode ? { ...s, share: Math.max(0, s.share - transfer) } : { ...s }))
        .filter((s) => s.share > 0);
      if (existingWinnerShare > 0) {
        for (const s of nextShares) {
          if (s.empireCode === winnerEmp) s.share += transfer;
        }
      } else {
        nextShares.push({ empireCode: winnerEmp, share: transfer });
      }
      const updated = setTerritoryShares(season, targetCode, nextShares, nowIso);
      if (updated) {
        changedRegions.push({
          regionCode: targetCode,
          regionName: updated.nativeName,
          shares: updated.shares,
          isSplit: updated.isSplit,
        });
      }
    }
  } else if (primaryWinner) {
    // 4. FULL_CONQUEST: Chuyển toàn bộ vùng đất mục tiêu & vùng trực thuộc tham chiến của phe thua sang phe/liên minh thắng!
    const winnerTeam = winners.length > 1 ? winners : [primaryWinner];
    const loserEmpires = new Set(losers.map((l) => l.empireCode));
    const targetRegionCodes = new Set(losers.map((l) => l.regionCode));
    // Mọi vùng đất thật có thành tham chiến trên sa bàn (gồm cả vùng trực thuộc của phe thua!) đều đổi chủ trọn vẹn theo phe thắng!
    if (breakdown) {
      for (const rCode of Object.keys(breakdown)) {
        const t = season.territories[rCode];
        if (t && (loserEmpires.has(t.dominantEmpireCode) || t.shares?.some((s) => loserEmpires.has(s.empireCode)))) {
          targetRegionCodes.add(rCode);
        }
      }
    }
    if (cityOwnersPayload) {
      for (const rCode of Object.keys(cityOwnersPayload)) {
        const t = season.territories[rCode];
        if (t && (loserEmpires.has(t.dominantEmpireCode) || t.shares?.some((s) => loserEmpires.has(s.empireCode)))) {
          targetRegionCodes.add(rCode);
        }
      }
    }

    for (const targetCode of targetRegionCodes) {
      const terr = season.territories[targetCode];
      if (!terr) continue;

      if (winnerTeam.length === 1) {
        const wCode = winnerTeam[0].empireCode;
        const nextShares = terr.shares.map((s) => (
          loserEmpires.has(s.empireCode) || terr.dominantEmpireCode === s.empireCode
            ? { ...s, empireCode: wCode }
            : { ...s }
        ));
        if (!nextShares.some((s) => s.empireCode === wCode)) {
          nextShares.push({ empireCode: wCode, share: 100 });
        }
        const updated = setTerritoryShares(season, targetCode, nextShares, nowIso);
        if (updated) {
          if (cityOwnersPayload?.[targetCode]) {
            updateCityOwnersForRegion(targetCode, cityOwnersPayload[targetCode]);
          } else if (updated.cityOwners) {
            for (const cKey of Object.keys(updated.cityOwners)) {
              if (loserEmpires.has(updated.cityOwners[cKey])) updated.cityOwners[cKey] = wCode;
            }
          }
          if (!updated.isSplit) updated.cityOwners = {};
          changedRegions.push({
            regionCode: targetCode,
            regionName: updated.nativeName,
            shares: updated.shares,
            isSplit: updated.isSplit,
          });
        }
      } else {
        // Liên minh nhiều đồng minh thắng cùng nhau:
        // Nếu 1 đồng minh đóng góp áp đảo (citiesHeld chênh > 1), đồng minh đó hưởng trọn; ngược lại chia đều cho tổ đội đồng minh!
        const sortedAllies = [...winnerTeam].sort((a, b) => b.citiesHeld - a.citiesHeld);
        const dominantAlly = sortedAllies[0].citiesHeld >= (sortedAllies[1]?.citiesHeld || 0) + 2;
        const nextShares = dominantAlly
          ? [{ empireCode: sortedAllies[0].empireCode, share: 100 }]
          : sortedAllies.map((ally) => ({
            empireCode: ally.empireCode,
            share: Math.round(100 / sortedAllies.length),
          }));
        const updated = setTerritoryShares(season, targetCode, nextShares, nowIso);
        if (updated) {
          changedRegions.push({
            regionCode: targetCode,
            regionName: updated.nativeName,
            shares: updated.shares,
            isSplit: updated.isSplit,
          });
        }
      }
    }
  }

  const battleSummary = payload.summary || buildBattleSummaryText({
    gameType,
    outcome,
    primaryWinner,
    winners,
    losers,
    changedRegions,
  });

  season.battles = [
    {
      id: `B_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      at: nowIso,
      gameType,
      mode,
      outcome,
      winnerEmpireCode: primaryWinner?.empireCode || null,
      winnerName: winners.length > 1
        ? tr('sr.alliance', 'Alliance', { names: winners.map((w) => w.empireName).join(' + ') })
        : (primaryWinner?.empireName || tr('sr.draw', 'Draw')),
      participants: participants.map((p) => ({
        empireCode: p.empireCode,
        empireName: p.empireName,
        regionCode: p.regionCode,
        displayName: p.displayName,
        teamId: p.teamId,
        isAi: p.isAi,
        won: p.won,
      })),
      changes: changedRegions,
      summary: battleSummary,
    },
    ...(season.battles || []),
  ].slice(0, 60);

  // Kiểm tra điều kiện THỐNG NHẤT THIÊN HẠ: chỉ còn 1 thế lực duy nhất nắm giữ toàn bộ 22 vùng!
  const empires = computeSeasonEmpires(season);
  let unifiedNow = false;
  if (empires.length === 1) {
    const champ = empires[0];
    unifiedNow = true;
    season.status = 'UNIFIED';
    season.unifiedAt = nowIso;
    season.champion = {
      seasonNumber: season.seasonNumber,
      empireCode: champ.empireCode,
      empireName: champ.empireName,
      color: champ.color,
      playerNames: winners.filter((w) => !w.isAi).map((w) => w.displayName),
      totalBattles: season.battles.length,
      startedAt: season.startedAt,
      unifiedAt: nowIso,
    };
    const alreadyInHof = (season.hallOfFame || []).some((h) => h.seasonNumber === season.seasonNumber);
    if (!alreadyInHof) {
      season.hallOfFame = [season.champion, ...(season.hallOfFame || [])].slice(0, 20);
    }
  }

  return { season, changedRegions, unifiedNow, empires };
}

function buildBattleSummaryText({ gameType, outcome, primaryWinner, winners, losers, changedRegions }) {
  const gameLabel = gameType === 'ARENA' ? tr('sr.arena', 'Arena') : gameType === 'CHESS' ? tr('sr.chess', 'Geo Chess') : tr('sr.conquest', "Tactician's Spire");
  const changeDesc = changedRegions
    .map((c) => (c.isSplit
      ? tr('sr.split', 'split', { r: c.regionName, shares: c.shares.map((s) => `${s.share}% ${s.empireShort || s.empireName}`).join(' / ') })
      : tr('sr.yielded', 'yielded', { r: c.regionName, e: c.shares[0]?.empireName || '' })))
    .join('; ');
  if (outcome === 'DRAW') {
    return tr('sr.logDraw', 'Draw', { g: gameLabel, d: changeDesc || tr('sr.splitFront', 'frontline split') });
  }
  const winStr = winners.length > 1
    ? tr('sr.alliance', 'Alliance', { names: winners.map((w) => w.empireName).join(' + ') })
    : (primaryWinner?.empireName || tr('sr.winner', 'Winner'));
  const loseStr = losers.map((l) => l.empireName).join(', ');
  if (outcome === 'SURRENDER') {
    return tr('sr.logSurr', 'Surrendered', { g: gameLabel, l: loseStr, w: winStr, d: changeDesc || tr('sr.cedeHalf', 'ceded half') });
  }
  return tr('sr.logWin', 'Defeated', { g: gameLabel, w: winStr, l: loseStr || tr('sr.enemy', 'enemy'), d: changeDesc || tr('sr.heldBorder', 'borders held') });
}

export function startNextSeasonState(currentSeason) {
  const hallOfFame = [...(currentSeason?.hallOfFame || [])];
  const hasThisSeasonInHof = hallOfFame.some((h) => h.seasonNumber === currentSeason?.seasonNumber);

  if (currentSeason && !hasThisSeasonInHof && (currentSeason.battles?.length || 0) > 0) {
    const topEmpire = computeSeasonEmpires(currentSeason)[0];
    if (topEmpire) {
      hallOfFame.unshift({
        seasonNumber: currentSeason.seasonNumber,
        empireCode: topEmpire.empireCode,
        empireName: topEmpire.empireName,
        color: topEmpire.color,
        weightedRegions: topEmpire.weightedRegions,
        playerNames: [],
        totalBattles: currentSeason.battles.length,
        startedAt: currentSeason.startedAt,
        unifiedAt: new Date().toISOString(),
        endedEarly: currentSeason.status !== 'UNIFIED',
      });
    }
  }

  return createFreshSeason((currentSeason?.seasonNumber || 1) + 1, hallOfFame.slice(0, 20));
}

/**
 * Đặt lại (Reset) toàn bộ mùa hiện tại về vạch xuất phát 22 vùng độc lập (dùng sau khi test Mùa 1 hoặc muốn xóa dữ liệu thử nghiệm!)
 */
export function resetSeasonState(currentSeason, { seasonNumber = null, seasonName = null, clearHallOfFame = false } = {}) {
  const targetNum = Math.max(1, Number(seasonNumber ?? currentSeason?.seasonNumber ?? 1) || 1);
  const nextHof = clearHallOfFame ? [] : [...(currentSeason?.hallOfFame || [])];
  const fresh = createFreshSeason(targetNum, nextHof);
  if (seasonName && String(seasonName).trim()) {
    fresh.seasonName = String(seasonName).trim().slice(0, 80);
  }
  return fresh;
}

/**
 * Sửa thông tin mùa hiện tại (đổi số mùa/tên mùa, xóa từng trận test, xóa mục Bảng Vàng test, hoặc gán lại chủ sở hữu từng vùng!)
 */
export function patchSeasonState(currentSeason, patch = {}) {
  const season = JSON.parse(JSON.stringify(currentSeason || createFreshSeason(1)));
  const nowIso = new Date().toISOString();

  if (patch.seasonNumber !== undefined && Number.isFinite(Number(patch.seasonNumber))) {
    season.seasonNumber = Math.max(1, Math.min(999, Math.floor(Number(patch.seasonNumber))));
  }
  if (typeof patch.seasonName === 'string' && patch.seasonName.trim()) {
    season.seasonName = patch.seasonName.trim().slice(0, 80);
  }
  if (patch.clearBattles) {
    season.battles = [];
  } else if (patch.deleteBattleId) {
    season.battles = (season.battles || []).filter((b) => b.id !== patch.deleteBattleId);
  }
  if (patch.clearHallOfFame) {
    season.hallOfFame = [];
  } else if (patch.deleteHallOfFameIndex !== undefined && Number.isInteger(Number(patch.deleteHallOfFameIndex))) {
    const idx = Number(patch.deleteHallOfFameIndex);
    if (idx >= 0 && idx < (season.hallOfFame || []).length) {
      season.hallOfFame.splice(idx, 1);
    }
  }
  if (Array.isArray(patch.regionOwnerUpdates)) {
    for (const upd of patch.regionOwnerUpdates) {
      const rCode = upd?.regionCode;
      const oCode = upd?.ownerEmpireCode || rCode;
      if (!rCode || !season.territories?.[rCode] || !REGION_BY_CODE[oCode]) continue;
      const updated = setTerritoryShares(season, rCode, [{ empireCode: oCode, share: 100 }], nowIso);
      if (updated) updated.cityOwners = {};
    }
  }
  const empires = computeSeasonEmpires(season);
  if (empires.length > 1 && season.status === 'UNIFIED') {
    season.status = 'ACTIVE';
    season.unifiedAt = null;
    season.champion = null;
  }
  return { season, empires };
}
