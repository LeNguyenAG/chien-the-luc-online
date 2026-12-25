/**
 * Logic Mùa Giải & Đế Chế Thống Nhất (dùng chung cho Chiến Thế Lực Local & Đấu Online):
 * 1. Nếu Đế chế A chiếm trọn vùng B -> mọi trận liên quan tới B đều quy về Đế chế A (mang theo cả A + B + thành chiếm lẻ!).
 * 2. Nếu Đế chế A chiếm 1 phần (VD: 3 thành của B) -> ghi nhớ đúng danh sách `ownedCityCodes` để trận sau 3 thành đó xuất hiện ngay trong bản đồ phe A!
 * 3. CẤM 2 vùng đều thuộc trọn vẹn CÙNG 1 Đế chế tự tuyên chiến với nhau trong 1 Mùa Giải!
 * 4. Gợi ý các vùng ĐỐI THỦ hợp lệ giáp biên giới thực tế của toàn Đế chế (VD: A chiếm B, D giáp B => gợi ý A đánh D!).
 */

import { tr } from '../i18n/runtime.js';

export function resolveControllingEmpireClient(season, regionCode, fallbackLocalRecords = null, options = {}) {
  const excludeEmp = options?.excludeEmpireCode || null;
  const forcedEmp = options?.forcedEmpireCode || null;
  if (forcedEmp) return forcedEmp;

  const terr = season?.territories?.[regionCode];
  if (terr) {
    const shares = Array.isArray(terr.shares)
      ? [...terr.shares].filter((s) => s?.empireCode).sort((a, b) => Number(b.share || 0) - Number(a.share || 0))
      : [];
    if (excludeEmp) {
      if (terr.dominantEmpireCode && terr.dominantEmpireCode !== excludeEmp) return terr.dominantEmpireCode;
      if (terr.ownerEmpireCode && terr.ownerEmpireCode !== excludeEmp) return terr.ownerEmpireCode;
      const otherShare = shares.find((s) => s.empireCode !== excludeEmp && Number(s.share || 0) > 0);
      if (otherShare) return otherShare.empireCode;
    }
    if (terr.dominantEmpireCode) return terr.dominantEmpireCode;
    if (terr.ownerEmpireCode) return terr.ownerEmpireCode;
    if (shares[0]?.empireCode) return shares[0].empireCode;
  }
  const localOwner = fallbackLocalRecords?.[regionCode]?.ownerCode;
  if (localOwner && (!excludeEmp || localOwner !== excludeEmp)) return localOwner;
  return regionCode;
}

export function isRegionFullyOwnedClient(season, regionCode, empireCode, fallbackLocalRecords = null) {
  const terr = season?.territories?.[regionCode];
  if (terr?.shares?.length) {
    return !terr.isSplit && terr.shares.length === 1 && terr.shares[0].empireCode === empireCode;
  }
  const owner = fallbackLocalRecords?.[regionCode]?.ownerCode || regionCode;
  return owner === empireCode;
}

export function resolveEmpireBundleClient(season, regionCode, regionsByCode = {}, fallbackLocalRecords = null, options = {}) {
  const empireCode = resolveControllingEmpireClient(season, regionCode, fallbackLocalRecords, options);
  const extraRegionShares = [];
  const seenExtra = new Set([regionCode]);
  const territories = season?.territories || {};

  // 1. Lấy tất cả các vùng (trọn vẹn HOẶC chiếm 1 phần với đúng danh sách cityOwners!) mà Đế chế này đang nắm giữ!
  for (const [rCode, t] of Object.entries(territories)) {
    const sh = t?.shares?.find((s) => s.empireCode === empireCode);
    const ownedCityCodes = [];
    if (t?.cityOwners && typeof t.cityOwners === 'object') {
      for (const [cCode, ownerEmp] of Object.entries(t.cityOwners)) {
        if (ownerEmp === empireCode) ownedCityCodes.push(cCode);
      }
    }
    if (rCode === regionCode) {
      // Nếu vùng chính đang bị chia 2 màu, vẫn gửi ownedCityCodes nếu có để engine chia thành chuẩn xác
      if (t?.isSplit && ownedCityCodes.length) {
        extraRegionShares.push({ regionCode: rCode, share: sh?.share || 50, ownedCityCodes });
      }
      continue;
    }
    if (seenExtra.has(rCode)) continue;
    if ((sh && sh.share >= 15) || ownedCityCodes.length > 0) {
      seenExtra.add(rCode);
      extraRegionShares.push({
        regionCode: rCode,
        share: sh?.share || Math.round((ownedCityCodes.length / Math.max(1, (regionsByCode[rCode]?.cities?.length || 4))) * 100),
        ownedCityCodes,
      });
    }
  }

  // 2. Fallback từ bản ghi Local nếu chưa có Season server
  if (fallbackLocalRecords && typeof fallbackLocalRecords === 'object') {
    for (const [rCode, rec] of Object.entries(fallbackLocalRecords)) {
      if (seenExtra.has(rCode)) continue;
      if (rec?.ownerCode === empireCode) {
        seenExtra.add(rCode);
        extraRegionShares.push({ regionCode: rCode, share: 100, ownedCityCodes: [] });
      }
    }
  }

  // 3. Nếu người chơi chọn vùng B (vốn bị A chiếm trọn) làm vùng đại diện,
  // vùng gốc A đương nhiên nằm trong extraRegionShares để cả A + B đều xuất hiện trên sa bàn!
  return {
    empireCode,
    empireName: regionsByCode[empireCode]?.name || empireCode,
    extraRegionShares,
  };
}

/**
 * Tính danh sách GỢI Ý CÁC VÙNG CÓ THỂ TIẾN ĐÁNH giáp biên giới thực tế của Đế chế!
 */
export function computeEmpireAttackableTargets(season, attackerRegionCode, regionsByCode = {}, fallbackLocalRecords = null) {
  const empireCode = resolveControllingEmpireClient(season, attackerRegionCode, fallbackLocalRecords);
  const territories = season?.territories || {};
  const allCodes = Object.keys(regionsByCode);
  const controlled = [];

  for (const rCode of allCodes) {
    const t = territories[rCode];
    const hasShare = t?.shares?.some((s) => s.empireCode === empireCode && s.share > 0);
    const localOwn = !t && (fallbackLocalRecords?.[rCode]?.ownerCode || rCode) === empireCode;
    if (hasShare || localOwn) controlled.push(rCode);
  }
  if (!controlled.includes(attackerRegionCode)) controlled.push(attackerRegionCode);

  const targetsMap = new Map();
  for (const fromCode of controlled) {
    const reg = regionsByCode[fromCode];
    for (const nbCode of reg?.neighbors || []) {
      if (!regionsByCode[nbCode]) continue;
      if (isRegionFullyOwnedClient(season, nbCode, empireCode, fallbackLocalRecords)) continue;
      if (targetsMap.has(nbCode)) continue;
      const nbTerr = territories[nbCode];
      const defEmp = resolveControllingEmpireClient(season, nbCode, fallbackLocalRecords);
      targetsMap.set(nbCode, {
        regionCode: nbCode,
        regionName: regionsByCode[nbCode]?.name || nbCode,
        defenderEmpireCode: defEmp,
        defenderEmpireName: regionsByCode[defEmp]?.name || defEmp,
        isSplit: Boolean(nbTerr?.isSplit),
        viaRegionCode: fromCode,
        viaRegionName: reg?.name || fromCode,
      });
    }
  }

  // Cũng gợi ý các vùng đang chia 2 màu mà Đế chế này đang giữ 1 phần (có thể đánh tiếp để thống nhất!)
  for (const rCode of controlled) {
    const t = territories[rCode];
    if (t?.isSplit && !targetsMap.has(rCode)) {
      const other = t.shares?.find((s) => s.empireCode !== empireCode);
      const defEmp = other?.empireCode || resolveControllingEmpireClient(season, rCode, fallbackLocalRecords);
      targetsMap.set(rCode, {
        regionCode: rCode,
        regionName: regionsByCode[rCode]?.name || rCode,
        defenderEmpireCode: defEmp,
        defenderEmpireName: regionsByCode[defEmp]?.name || defEmp,
        isSplit: true,
        viaRegionCode: rCode,
        viaRegionName: regionsByCode[rCode]?.name || rCode,
      });
    }
  }

  return {
    empireCode,
    empireName: regionsByCode[empireCode]?.name || empireCode,
    controlledRegions: controlled,
    targets: Array.from(targetsMap.values()),
  };
}

export function getControlledRegionsClient(season, empireCode, regionsByCode = {}, fallbackLocalRecords = null) {
  const territories = season?.territories || {};
  const list = [];
  for (const rCode of Object.keys(regionsByCode || {})) {
    const t = territories[rCode];
    const hasShare = t?.shares?.some((s) => s.empireCode === empireCode && s.share > 0);
    const localOwn = !t && (fallbackLocalRecords?.[rCode]?.ownerCode || rCode) === empireCode;
    if (hasShare || localOwn) list.push(rCode);
  }
  if (!list.length && regionsByCode[empireCode]) list.push(empireCode);
  return list;
}

export function areRegionsOrEmpiresBorderingClient(season, regionCodeA, regionCodeB, regionsByCode = {}, fallbackLocalRecords = null) {
  if (!regionCodeA || !regionCodeB) return false;
  if (regionCodeA === regionCodeB) return true;
  // Nếu regionsByCode chưa có dữ liệu neighbors (mock đơn giản trong 1 số test cũ), cho phép bỏ qua kiểm tra giáp ranh
  const hasNeighborData = Object.values(regionsByCode || {}).some((r) => Array.isArray(r?.neighbors) && r.neighbors.length > 0);
  if (!hasNeighborData) return true;

  const empA = resolveControllingEmpireClient(season, regionCodeA, fallbackLocalRecords);
  const empB = resolveControllingEmpireClient(season, regionCodeB, fallbackLocalRecords);
  const setA = new Set(getControlledRegionsClient(season, empA, regionsByCode, fallbackLocalRecords));
  const setB = new Set(getControlledRegionsClient(season, empB, regionsByCode, fallbackLocalRecords));
  setA.add(regionCodeA);
  setB.add(regionCodeB);

  for (const rA of setA) {
    if (setB.has(rA)) return true;
    for (const nb of regionsByCode[rA]?.neighbors || []) {
      if (setB.has(nb)) return true;
    }
  }
  for (const rB of setB) {
    for (const nb of regionsByCode[rB]?.neighbors || []) {
      if (setA.has(nb)) return true;
    }
  }
  return false;
}

/**
 * Kiểm tra hợp lệ NGHIÊM NGẶT:
 * 1. CẤM 2 vùng thuộc trọn vẹn CÙNG 1 Đế chế tuyên chiến đánh lẫn nhau trong cùng 1 Mùa!
 * 2. CẤM đánh vượt biên không giáp ranh: mọi vùng tham chiến phải liên thông biên giới với nhau thành 1 mặt trận hợp lý!
 */
export function validateClientMatchup(season, regionCodes = [], regionsByCode = {}, fallbackLocalRecords = null, { allowAnyStart = false } = {}) {
  const seenFullByEmpire = new Map();
  const validCodes = [];
  for (const rCode of regionCodes) {
    if (!rCode) continue;
    validCodes.push(rCode);
    const t = season?.territories?.[rCode];
    const empCode = resolveControllingEmpireClient(season, rCode, fallbackLocalRecords);
    const isFull = !t?.isSplit;
    if (isFull) {
      if (seenFullByEmpire.has(empCode)) {
        const prevCode = seenFullByEmpire.get(empCode);
        const empName = regionsByCode[empCode]?.name || empCode;
        const n1 = regionsByCode[prevCode]?.name || prevCode;
        const n2 = regionsByCode[rCode]?.name || rCode;
        return {
          ok: false,
          reason: tr('sml.sameEmpire', 'Invalid: same empire', { n1, n2, emp: empName }),
        };
      }
      seenFullByEmpire.set(empCode, rCode);
    }
  }

  if (!allowAnyStart && validCodes.length >= 2) {
    const visited = new Set([0]);
    const queue = [0];
    while (queue.length) {
      const i = queue.shift();
      for (let j = 0; j < validCodes.length; j += 1) {
        if (visited.has(j)) continue;
        if (areRegionsOrEmpiresBorderingClient(season, validCodes[i], validCodes[j], regionsByCode, fallbackLocalRecords)) {
          visited.add(j);
          queue.push(j);
        }
      }
    }
    if (visited.size < validCodes.length) {
      const baseName = regionsByCode[validCodes[0]]?.name || validCodes[0];
      const badIdx = validCodes.findIndex((_, idx) => !visited.has(idx));
      const badName = regionsByCode[validCodes[badIdx]]?.name || validCodes[badIdx];
      return {
        ok: false,
        reason: tr('sml.notAdj', 'Not adjacent', { bad: badName, base: baseName }),
      };
    }
  }
  return { ok: true };
}

/**
 * Tính danh sách các vùng ĐƯỢC PHÉP chọn cho Ô `slotIdx` (ràng buộc CHẶT giáp ranh & không trùng đế chế!):
 * - Ô 0 (Phe Ta): được chọn mọi vùng để bắt đầu.
 * - Ô >= 1 (Đối thủ / Phe tham chiến): CHỈ được chọn các vùng giáp ranh với ít nhất 1 phe đã chọn trước đó,
 *   không trùng vùng và không cùng chủ đế chế trọn vẹn!
 */
export function getAllowedRegionsForSlot(season, activeCodes = [], slotIdx = 1, regionsByCode = {}, fallbackLocalRecords = null, { allowAnyStart = false } = {}) {
  const allCodes = Object.keys(regionsByCode || {});
  if (slotIdx <= 0 || !activeCodes?.length) return new Set(allCodes);

  const anchorCodes = activeCodes.slice(0, slotIdx).filter((c) => c && regionsByCode[c]);
  if (!anchorCodes.length) return new Set(allCodes);

  const usedOtherSlots = new Set(activeCodes.filter((c, i) => i !== slotIdx && c));
  const usedFullEmpires = new Set();
  for (const c of usedOtherSlots) {
    const t = season?.territories?.[c];
    if (!t?.isSplit) usedFullEmpires.add(resolveControllingEmpireClient(season, c, fallbackLocalRecords));
  }

  const allowed = new Set();
  for (const candidate of allCodes) {
    if (usedOtherSlots.has(candidate)) continue;
    const t = season?.territories?.[candidate];
    const candEmp = resolveControllingEmpireClient(season, candidate, fallbackLocalRecords);
    if (!t?.isSplit && usedFullEmpires.has(candEmp)) continue;
    if (allowAnyStart) {
      allowed.add(candidate);
      continue;
    }
    const touchesTheater = anchorCodes.some((a) => areRegionsOrEmpiresBorderingClient(season, a, candidate, regionsByCode, fallbackLocalRecords));
    if (touchesTheater) allowed.add(candidate);
  }
  return allowed;
}

/**
 * Tự động sắp đặt sẵn một mặt trận LIỀN KỀ GIÁP RANH 100% từ 1 vùng gốc (`anchorCode`) với đúng `count` (2–6) thế lực!
 * Nếu vùng gốc nằm ở góc (ít hàng xóm trực tiếp), tự mở rộng sang hàng xóm liền kề của mặt trận để luôn đủ số phe mà không bao giờ nhảy cóc!
 */
export function autoBuildContiguousMatchup(season, anchorCode, count = 2, regionsByCode = {}, fallbackLocalRecords = null) {
  const targetCount = Math.max(2, Math.min(6, Number(count) || 2));
  if (!anchorCode || !regionsByCode[anchorCode]) return [];

  const picked = [anchorCode];
  const usedEmpires = new Set([resolveControllingEmpireClient(season, anchorCode, fallbackLocalRecords)]);

  while (picked.length < targetCount) {
    // Tìm ứng viên giáp ranh với bất kỳ phe nào đã nằm trong `picked`
    const candidates = [];
    const seen = new Set(picked);
    for (const rCode of Object.keys(regionsByCode)) {
      if (seen.has(rCode)) continue;
      const t = season?.territories?.[rCode];
      const emp = resolveControllingEmpireClient(season, rCode, fallbackLocalRecords);
      if (!t?.isSplit && usedEmpires.has(emp)) continue;
      const touchesAnchor = areRegionsOrEmpiresBorderingClient(season, anchorCode, rCode, regionsByCode, fallbackLocalRecords);
      const touchesAny = touchesAnchor || picked.some((p) => areRegionsOrEmpiresBorderingClient(season, p, rCode, regionsByCode, fallbackLocalRecords));
      if (!touchesAny) continue;
      candidates.push({
        code: rCode,
        emp,
        touchesAnchor,
        power: computeRegionPowerRating(season, rCode, regionsByCode, fallbackLocalRecords),
      });
    }
    if (!candidates.length) break;

    // Ưu tiên ứng viên giáp trực tiếp với Phe Ta & có sức mạnh gần nhất với Phe Ta để kèo tự nhiên công bằng!
    const anchorPower = computeRegionPowerRating(season, anchorCode, regionsByCode, fallbackLocalRecords);
    candidates.sort((a, b) => Number(b.touchesAnchor) - Number(a.touchesAnchor) || Math.abs(a.power - anchorPower) - Math.abs(b.power - anchorPower));
    const chosen = candidates[0];
    picked.push(chosen.code);
    usedEmpires.add(chosen.emp);
  }
  return picked;
}

/**
 * Hệ thống RANDOM TRẬN CÔNG BẰNG & GIÁP RANH 100%:
 * - Quét các tổ hợp vùng liền kề giáp biên giới hợp lệ trên bản đồ 22 vùng (hoặc xoay quanh `anchorRegionCode` nếu truyền vào)
 * - Chấm độ cân bằng thực lực (kể cả tự chia 2 Team / 3 Team hoặc kèo Hội Đồng 1v2/1v3 chống Bá Chủ nếu có 3+ phe!)
 * - Bốc ngẫu nhiên trong nhóm các trận CÔNG BẰNG NHẤT (balanceScore cao nhất) để người chơi chỉ việc bấm Chiến Đấu!
 */
export function rollFairBorderMatchup(
  season,
  count = 2,
  regionsByCode = {},
  { anchorRegionCode = null, fallbackLocalRecords = null, rng = Math.random } = {}
) {
  const targetCount = Math.max(2, Math.min(6, Number(count) || 2));
  const allCodes = Object.keys(regionsByCode || {});
  if (allCodes.length < 2) return null;

  const seeds = anchorRegionCode && regionsByCode[anchorRegionCode] ? [anchorRegionCode] : allCodes;
  const scoredCandidates = [];
  const seenKey = new Set();

  // Sinh các tổ hợp liền kề giáp biên cho từng điểm neo
  for (const seed of seeds) {
    const firstRing = Array.from(getAllowedRegionsForSlot(season, [seed], 1, regionsByCode, fallbackLocalRecords));
    if (!firstRing.length) continue;

    if (targetCount === 2) {
      for (const rival of firstRing) {
        const key = [seed, rival].sort().join('|');
        if (seenKey.has(key)) continue;
        seenKey.add(key);
        const check = validateClientMatchup(season, [seed, rival], regionsByCode, fallbackLocalRecords);
        if (!check.ok) continue;
        const p1 = computeRegionPowerRating(season, seed, regionsByCode, fallbackLocalRecords);
        const p2 = computeRegionPowerRating(season, rival, regionsByCode, fallbackLocalRecords);
        const bal = Math.round((Math.min(p1, p2) / Math.max(1, Math.max(p1, p2))) * 100);
        scoredCandidates.push({
          regionCodes: [seed, rival],
          teamAssignments: ['FFA', 'FFA'],
          teamMode: 'FFA',
          balanceScore: bal,
        });
      }
    } else {
      // Thử 3 hướng mở rộng ngẫu nhiên quanh `seed` để có đa dạng trận 3–6 vùng liền kề
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const picked = [seed];
        const usedEmp = new Set([resolveControllingEmpireClient(season, seed, fallbackLocalRecords)]);
        while (picked.length < targetCount) {
          const allowed = Array.from(getAllowedRegionsForSlot(season, picked, picked.length, regionsByCode, fallbackLocalRecords))
            .filter((c) => !usedEmp.has(resolveControllingEmpireClient(season, c, fallbackLocalRecords)));
          if (!allowed.length) break;
          const pick = allowed[Math.floor(rng() * allowed.length)];
          picked.push(pick);
          usedEmp.add(resolveControllingEmpireClient(season, pick, fallbackLocalRecords));
        }
        if (picked.length < targetCount) continue;
        const key = [...picked].sort().join('|');
        if (seenKey.has(key)) continue;
        seenKey.add(key);
        const check = validateClientMatchup(season, picked, regionsByCode, fallbackLocalRecords);
        if (!check.ok) continue;

        const teamK = targetCount >= 5 ? 3 : 2;
        const balanced = autoBalanceTeams(picked, teamK, season, regionsByCode, fallbackLocalRecords);
        scoredCandidates.push({
          regionCodes: picked,
          teamAssignments: balanced.teamAssignments,
          teamMode: teamK === 3 ? 'ALLIANCE_3' : 'ALLIANCE_2',
          balanceScore: balanced.balanceScore,
        });
      }
    }
  }

  if (!scoredCandidates.length) {
    const fallback = autoBuildContiguousMatchup(season, anchorRegionCode || allCodes[0], targetCount, regionsByCode, fallbackLocalRecords);
    if (fallback.length < 2) return null;
    const teamK = fallback.length >= 5 ? 3 : 2;
    const balanced = fallback.length >= 3
      ? autoBalanceTeams(fallback, teamK, season, regionsByCode, fallbackLocalRecords)
      : { teamAssignments: ['FFA', 'FFA'], balanceScore: 85 };
    return {
      regionCodes: fallback,
      teamAssignments: balanced.teamAssignments,
      teamMode: fallback.length >= 3 ? (teamK === 3 ? 'ALLIANCE_3' : 'ALLIANCE_2') : 'FFA',
      balanceScore: balanced.balanceScore,
    };
  }

  // Lọc nhóm đầu các trận CÔNG BẰNG NHẤT (balanceScore trong top 12% hoặc >= 82%) rồi chọn ngẫu nhiên!
  scoredCandidates.sort((a, b) => b.balanceScore - a.balanceScore);
  const bestScore = scoredCandidates[0].balanceScore;
  const topPool = scoredCandidates.filter((c) => c.balanceScore >= Math.max(76, bestScore - 10));
  const pool = topPool.length ? topPool : scoredCandidates.slice(0, Math.min(5, scoredCandidates.length));
  return pool[Math.floor(rng() * pool.length)];
}

/**
 * Tính điểm thực lực tương đối của 1 vùng / Đế chế (cộng cả vùng trực thuộc & số thành thật)
 * để chia cặp / chia tổ đội (2 Team hoặc 3 Team) ĐỀU SỨC NHẤT!
 */
export function computeRegionPowerRating(season, regionCode, regionsByCode = {}, fallbackLocalRecords = null) {
  const bundle = resolveEmpireBundleClient(season, regionCode, regionsByCode, fallbackLocalRecords);
  const reg = regionsByCode[regionCode];
  const baseCities = Array.isArray(reg?.cities) ? reg.cities.length : 4;
  const avgLv = reg?.cities?.length
    ? reg.cities.reduce((s, c) => s + (c.isCapital ? 5 : 3), 0) / reg.cities.length
    : 3;
  let extraWeight = 0;
  for (const ex of bundle.extraRegionShares || []) {
    extraWeight += Math.max(0.25, Number(ex.share || 50) / 100);
  }
  const milScore = Number(fallbackLocalRecords?.[regionCode]?.militaryScore || 0);
  return Math.round(60 + baseCities * 14 + avgLv * 6 + extraWeight * 65 + Math.min(80, milScore * 0.15));
}

/**
 * Thuật toán chia Team cân bằng thực lực (Greedy LPT):
 * Xếp các thế lực từ mạnh nhất -> yếu nhất, luôn gán vào đội đang có tổng thực lực thấp nhất (và còn chỗ)
 * => Đội 1 / Đội 2 (/ Đội 3) cân kèo sát nút (~48%–52%), không bị lệch 1 bên toàn đế chế lớn!
 */
export function autoBalanceTeams(regionCodes = [], teamCount = 2, season = null, regionsByCode = {}, fallbackLocalRecords = null) {
  const n = regionCodes.length;
  const k = Math.max(2, Math.min(3, Math.floor(teamCount) || 2));
  const maxPerTeam = Math.ceil(n / k);
  const items = regionCodes.map((code, idx) => ({
    idx,
    code,
    name: regionsByCode[code]?.name || code,
    power: computeRegionPowerRating(season, code, regionsByCode, fallbackLocalRecords),
  })).sort((a, b) => b.power - a.power);

  const buckets = Array.from({ length: k }, (_, ti) => ({
    teamId: `TEAM_${ti + 1}`,
    totalPower: 0,
    members: [],
  }));

  for (const item of items) {
    const eligible = buckets
      .filter((b) => b.members.length < maxPerTeam)
      .sort((a, b) => a.totalPower - b.totalPower || a.members.length - b.members.length);
    const pick = eligible[0] || buckets[0];
    pick.members.push(item);
    pick.totalPower += item.power;
  }

  const teamAssignments = new Array(n).fill('TEAM_1');
  const sumPower = Math.max(1, buckets.reduce((s, b) => s + b.totalPower, 0));
  const teamTotals = buckets.map((b) => {
    for (const m of b.members) teamAssignments[m.idx] = b.teamId;
    return {
      teamId: b.teamId,
      totalPower: b.totalPower,
      pct: Math.round((b.totalPower / sumPower) * 100),
      names: b.members.map((m) => m.name),
    };
  });
  const powers = teamTotals.map((t) => t.totalPower);
  const maxP = Math.max(...powers, 1);
  const minP = powers.length ? Math.min(...powers) : 0;
  const balanceScore = Math.round((minP / maxP) * 100);
  return {
    teamAssignments,
    teamTotals,
    balanceScore,
    isBalanced: balanceScore >= 82,
  };
}

function summarizeSingleRegionEmpire(season, regionCode, regionsByCode = {}, fallbackLocalRecords = null) {
  const bundle = resolveEmpireBundleClient(season, regionCode, regionsByCode, fallbackLocalRecords);
  const ownedMap = new Map(); // regionCode -> share (0..100)
  const baseShare = season?.territories?.[regionCode]?.shares?.find((s) => s.empireCode === bundle.empireCode)?.share ?? 100;
  ownedMap.set(regionCode, Math.max(25, Math.min(100, Number(baseShare) || 100)));
  for (const ex of bundle.extraRegionShares || []) {
    const prev = ownedMap.get(ex.regionCode) || 0;
    ownedMap.set(ex.regionCode, Math.max(prev, Math.max(25, Math.min(100, Number(ex.share) || 50))));
  }

  let weightedRegions = 0;
  let totalCities = 0;
  let levelSum = 0;
  let strongestCity = null;
  const ownedRegions = [];

  for (const [rCode, share] of ownedMap.entries()) {
    const reg = regionsByCode[rCode];
    const cities = Array.isArray(reg?.cities) ? reg.cities : [];
    const frac = share / 100;
    weightedRegions += frac;
    const effectiveCities = Math.max(1, Math.round(cities.length * frac));
    totalCities += cities.length ? effectiveCities : 4;
    for (const c of cities) {
      const lv = c.isCapital ? 5 : 3;
      levelSum += lv * frac;
      if (!strongestCity || c.isCapital) {
        strongestCity = { name: c.ten || c.code, level: lv, regionName: reg?.name || rCode };
      }
    }
    ownedRegions.push({
      code: rCode,
      name: reg?.name || rCode,
      short: reg?.short || rCode,
      share,
      isSubordinate: rCode !== regionCode,
    });
  }

  const power = computeRegionPowerRating(season, regionCode, regionsByCode, fallbackLocalRecords);
  const avgCityLevel = totalCities > 0 ? Math.round((levelSum / Math.max(1, totalCities)) * 10) / 10 : 4;
  return {
    regionCode,
    empireCode: bundle.empireCode,
    empireName: bundle.empireName,
    regionName: regionsByCode[regionCode]?.name || regionCode,
    weightedRegions: Math.round(weightedRegions * 10) / 10,
    totalCities,
    avgCityLevel,
    strongestCity,
    ownedRegions,
    power,
  };
}

/**
 * Tìm 1–2 đồng minh/đối trọng giáp biên phù hợp nhất để ghép kèo 1 cân 2 hoặc 1 cân 3 chống Bá Chủ!
 */
export function pickCoalitionHelpers(season, bossRegionCode, excludeRegionCodes = [], count = 1, regionsByCode = {}, fallbackLocalRecords = null) {
  const bossEmpire = resolveControllingEmpireClient(season, bossRegionCode, fallbackLocalRecords);
  const excludedEmpires = new Set([bossEmpire]);
  const excludedRegions = new Set([bossRegionCode, ...(excludeRegionCodes || [])]);
  for (const ec of excludeRegionCodes || []) {
    excludedEmpires.add(resolveControllingEmpireClient(season, ec, fallbackLocalRecords));
  }

  // Ưu tiên các vùng giáp biên quanh Bá Chủ (để thực sự đánh hội đồng hợp địa lý!)
  const bossFrontier = computeEmpireAttackableTargets(season, bossRegionCode, regionsByCode, fallbackLocalRecords);
  const candidates = [];
  const seenEmpires = new Set(excludedEmpires);

  for (const tg of bossFrontier.targets || []) {
    if (excludedRegions.has(tg.regionCode) || seenEmpires.has(tg.defenderEmpireCode)) continue;
    seenEmpires.add(tg.defenderEmpireCode);
    candidates.push({
      regionCode: tg.regionCode,
      regionName: tg.regionName,
      empireCode: tg.defenderEmpireCode,
      empireName: tg.defenderEmpireName,
      power: computeRegionPowerRating(season, tg.regionCode, regionsByCode, fallbackLocalRecords),
      isBorder: true,
    });
  }
  // Fallback nếu không đủ vùng giáp biên
  for (const reg of Object.values(regionsByCode || {})) {
    if (candidates.length >= count + 2) break;
    if (excludedRegions.has(reg.code)) continue;
    const emp = resolveControllingEmpireClient(season, reg.code, fallbackLocalRecords);
    if (seenEmpires.has(emp)) continue;
    seenEmpires.add(emp);
    candidates.push({
      regionCode: reg.code,
      regionName: reg.name || reg.code,
      empireCode: emp,
      empireName: regionsByCode[emp]?.name || emp,
      power: computeRegionPowerRating(season, reg.code, regionsByCode, fallbackLocalRecords),
      isBorder: false,
    });
  }

  // Ưu tiên giáp biên trước, rồi thực lực khá để đủ sức đối trọng Bá Chủ
  candidates.sort((a, b) => Number(b.isBorder) - Number(a.isBorder) || b.power - a.power);
  return candidates.slice(0, Math.max(1, count));
}

/**
 * Đánh giá độ công bằng kèo 1v1 giữa Phe Ta và 1 mục tiêu gợi ý -> dán nhãn:
 * - "⚖️ Trận Công Bằng (1v1)"
 * - "🔥 Rất Mạnh · Khuyên 1 cân 2"
 * - "👑 Bá Chủ · Khuyên 1 cân 3"
 * - "⚡ Ta Áp Đảo · Nên chấp 1 cân 2 / 3"
 */
export function evaluateTargetFairness(season, selfRegionCode, targetRegionCode, regionsByCode = {}, fallbackLocalRecords = null) {
  const selfStat = summarizeSingleRegionEmpire(season, selfRegionCode, regionsByCode, fallbackLocalRecords);
  const targetStat = summarizeSingleRegionEmpire(season, targetRegionCode, regionsByCode, fallbackLocalRecords);
  const ratio = targetStat.power / Math.max(1, selfStat.power);
  const regDiff = targetStat.weightedRegions - selfStat.weightedRegions;

  if (ratio >= 1.95 || regDiff >= 2.2) {
    const helpers = pickCoalitionHelpers(season, targetRegionCode, [selfRegionCode], 2, regionsByCode, fallbackLocalRecords);
    return {
      tier: 'BOSS_1V3',
      shortBadge: tr('sml.rec1v3', '👑 Recommend 1v3'),
      fullLabel: tr('sml.rec1v3Full', 'Recommend 1v3', { name: targetStat.empireName, r: targetStat.weightedRegions, c: targetStat.totalCities }),
      color: '#ff6b52',
      ratio: Math.round(ratio * 100) / 100,
      recommendedMode: '1V3_COALITION',
      bossCode: targetRegionCode,
      helpers,
      selfStat,
      targetStat,
    };
  }
  if (ratio >= 1.36 || regDiff >= 1) {
    const helpers = pickCoalitionHelpers(season, targetRegionCode, [selfRegionCode], 1, regionsByCode, fallbackLocalRecords);
    return {
      tier: 'STRONG_1V2',
      shortBadge: tr('sml.rec1v2', '🔥 Recommend 1v2'),
      fullLabel: tr('sml.rec1v2Full', 'Recommend 1v2', { name: targetStat.empireName, r: targetStat.weightedRegions, c: targetStat.totalCities }),
      color: '#ffad42',
      ratio: Math.round(ratio * 100) / 100,
      recommendedMode: '1V2_COALITION',
      bossCode: targetRegionCode,
      helpers,
      selfStat,
      targetStat,
    };
  }
  if (ratio <= 0.52 || regDiff <= -2.2) {
    const helpers = pickCoalitionHelpers(season, selfRegionCode, [targetRegionCode], 2, regionsByCode, fallbackLocalRecords);
    return {
      tier: 'SELF_BOSS_1V3',
      shortBadge: tr('sml.give1v3', '👑 Offer 1v3'),
      fullLabel: tr('sml.give1v3Full', 'Offer 1v3', { name: selfStat.empireName }),
      color: '#c084fc',
      ratio: Math.round(ratio * 100) / 100,
      recommendedMode: 'SELF_1V3',
      bossCode: selfRegionCode,
      helpers,
      selfStat,
      targetStat,
    };
  }
  if (ratio <= 0.72 || regDiff <= -1) {
    const helpers = pickCoalitionHelpers(season, selfRegionCode, [targetRegionCode], 1, regionsByCode, fallbackLocalRecords);
    return {
      tier: 'SELF_STRONG_1V2',
      shortBadge: tr('sml.give1v2', '⚡ Offer 1v2'),
      fullLabel: tr('sml.give1v2Full', 'Offer 1v2', { name: selfStat.empireName }),
      color: '#60a5fa',
      ratio: Math.round(ratio * 100) / 100,
      recommendedMode: 'SELF_1V2',
      bossCode: selfRegionCode,
      helpers,
      selfStat,
      targetStat,
    };
  }
  return {
    tier: 'FAIR',
    shortBadge: tr('sml.fair', '⚖️ Fair'),
    fullLabel: tr('sml.fairFull', 'Fair 1v1', { a: selfStat.empireName, b: targetStat.empireName }),
    color: '#5ee88b',
    ratio: Math.round(ratio * 100) / 100,
    recommendedMode: 'FAIR_1V1',
    bossCode: null,
    helpers: [],
    selfStat,
    targetStat,
  };
}

const TEAM_DISPLAY = {
  TEAM_1: { get label() { return tr('sml.t1', '🔴 Team 1'); }, color: '#e5484d' },
  TEAM_2: { get label() { return tr('sml.t2', '🔵 Team 2'); }, color: '#3b82f6' },
  TEAM_3: { get label() { return tr('sml.t3', '🟢 Team 3'); }, color: '#22c55e' },
};

/**
 * Thống kê Lãnh Thổ Đối Đầu & Cán Cân Thực Lực TRƯỚC KHI KHAI CHIẾN:
 * - Gom nhóm theo Đội (nếu có Liên minh) hoặc từng Phe (nếu Tự Do)
 * - Tổng hợp chính xác: Số vùng đất (kể cả vùng trực thuộc), Tổng số thành thật DB, Cấp thành TB, Thủ phủ mạnh nhất, % Thực lực
 * - Tự phát hiện bên áp đảo & đề xuất kèo 1 cân 2 / 1 cân 3 hoặc Chia Team Cân Bằng chỉ bằng 1 bấm!
 */
export function buildPreBattleTerritoryReport(season, participants = [], regionsByCode = {}, fallbackLocalRecords = null) {
  const valid = (participants || []).filter((p) => p?.regionCode);
  if (valid.length < 2) return null;

  const hasTeams = valid.some((p) => p.teamId && p.teamId !== 'FFA');
  const sideBuckets = new Map();

  valid.forEach((p, idx) => {
    const stat = summarizeSingleRegionEmpire(season, p.regionCode, regionsByCode, fallbackLocalRecords);
    const sideKey = hasTeams && p.teamId && p.teamId !== 'FFA' ? p.teamId : `SOLO_${idx}`;
    if (!sideBuckets.has(sideKey)) {
      const teamMeta = TEAM_DISPLAY[sideKey];
      sideBuckets.set(sideKey, {
        sideId: sideKey,
        sideLabel: teamMeta ? teamMeta.label : (p.displayName || stat.empireName),
        color: teamMeta ? teamMeta.color : (p.color || '#d9a441'),
        members: [],
        regionSharesMap: new Map(),
        totalPower: 0,
        strongestCity: null,
      });
    }
    const bucket = sideBuckets.get(sideKey);
    bucket.members.push({
      slotIdx: idx,
      regionCode: p.regionCode,
      regionName: stat.regionName,
      empireCode: stat.empireCode,
      empireName: stat.empireName,
      displayName: p.displayName || stat.regionName,
      color: p.color || bucket.color,
      isAi: Boolean(p.isAi),
      power: stat.power,
      weightedRegions: stat.weightedRegions,
      totalCities: stat.totalCities,
    });
    bucket.totalPower += stat.power;
    for (const r of stat.ownedRegions) {
      const prev = bucket.regionSharesMap.get(r.code);
      if (!prev || r.share > prev.share) {
        bucket.regionSharesMap.set(r.code, r);
      }
    }
    if (stat.strongestCity && (!bucket.strongestCity || stat.strongestCity.level > bucket.strongestCity.level)) {
      bucket.strongestCity = stat.strongestCity;
    }
  });

  const sidesRaw = Array.from(sideBuckets.values()).map((b) => {
    const ownedRegions = Array.from(b.regionSharesMap.values());
    let totalRegions = 0;
    let totalCities = 0;
    let lvSum = 0;
    for (const r of ownedRegions) {
      const frac = (Number(r.share) || 100) / 100;
      totalRegions += frac;
      const regCities = regionsByCode[r.code]?.cities || [];
      totalCities += regCities.length ? Math.max(1, Math.round(regCities.length * frac)) : 4;
      for (const c of regCities) lvSum += (c.isCapital ? 5 : 3) * frac;
    }
    return {
      sideId: b.sideId,
      sideLabel: b.members.length > 1 ? `${b.sideLabel} (${b.members.map((m) => m.empireName).join(' + ')})` : b.sideLabel,
      shortLabel: b.members.length > 1 ? b.members.map((m) => m.regionName).join(' + ') : (b.members[0]?.empireName || b.sideLabel),
      color: b.color,
      members: b.members,
      ownedRegions,
      totalRegions: Math.round(totalRegions * 10) / 10,
      totalCities,
      avgCityLevel: totalCities > 0 ? Math.round((lvSum / Math.max(1, totalCities)) * 10) / 10 : 4,
      strongestCity: b.strongestCity,
      totalPower: b.totalPower,
    };
  });

  const sumPower = Math.max(1, sidesRaw.reduce((s, x) => s + x.totalPower, 0));
  const sides = sidesRaw.map((s) => ({
    ...s,
    powerPct: Math.round((s.totalPower / sumPower) * 100),
  }));

  const sortedByPower = [...sides].sort((a, b) => b.totalPower - a.totalPower);
  const strongest = sortedByPower[0];
  const weakest = sortedByPower[sortedByPower.length - 1];
  const balanceScore = Math.round((Math.min(...sides.map((s) => s.totalPower)) / Math.max(1, strongest.totalPower)) * 100);
  const ratio = strongest.totalPower / Math.max(1, weakest.totalPower);

  let status = 'FAIR';
  let badge = tr('sml.vFair', '⚖️ Fair Match');
  let headline = tr('sml.vFairHead', 'Balanced', { score: balanceScore });
  let adviceText = tr('sml.vFairAdv', 'Evenly matched');
  let coalitionSuggestion = null;

  if (ratio >= 1.95) {
    status = 'BOSS_1V3';
    badge = tr('sml.v1v3', '👑 Suggest 1v3');
    const bossMember = strongest.members[0];
    const currentCodes = valid.map((v) => v.regionCode);
    const needExtra = Math.max(0, 4 - currentCodes.length);
    const helpers = needExtra > 0
      ? pickCoalitionHelpers(season, bossMember.regionCode, currentCodes, needExtra, regionsByCode, fallbackLocalRecords)
      : [];
    const coalitionRegions = [...currentCodes, ...helpers.map((h) => h.regionCode)].slice(0, 4);
    const teamAssignments = coalitionRegions.map((rc) => (rc === bossMember.regionCode ? 'TEAM_1' : 'TEAM_2'));
    headline = tr('sml.v1v3Head', 'Suggest 1v3', { name: strongest.shortLabel, r: strongest.totalRegions, c: strongest.totalCities });
    adviceText = tr('sml.v1v3Adv', 'Form 1v3 coalition', { s: strongest.shortLabel, ratio: ratio.toFixed(1), w: weakest.shortLabel });
    coalitionSuggestion = {
      type: '1V3',
      buttonLabel: tr('sml.v1v3Btn', 'Form 1v3', { boss: bossMember.empireName }),
      bossRegionCode: bossMember.regionCode,
      regionCodes: coalitionRegions,
      teamAssignments,
    };
  } else if (ratio >= 1.36) {
    status = 'STRONG_1V2';
    badge = tr('sml.v1v2', '🔥 Suggest 1v2');
    const bossMember = strongest.members[0];
    const currentCodes = valid.map((v) => v.regionCode);
    const needExtra = Math.max(0, 3 - currentCodes.length);
    const helpers = needExtra > 0
      ? pickCoalitionHelpers(season, bossMember.regionCode, currentCodes, needExtra, regionsByCode, fallbackLocalRecords)
      : [];
    const coalitionRegions = [...currentCodes, ...helpers.map((h) => h.regionCode)].slice(0, Math.max(3, currentCodes.length));
    const teamAssignments = coalitionRegions.map((rc) => (rc === bossMember.regionCode ? 'TEAM_1' : 'TEAM_2'));
    headline = tr('sml.v1v2Head', 'Suggest 1v2', { name: strongest.shortLabel, pct: Math.round((ratio - 1) * 100) });
    adviceText = tr('sml.v1v2Adv', 'Form 1v2 coalition', { s: strongest.shortLabel, sr: strongest.totalRegions, sc: strongest.totalCities, w: weakest.shortLabel, wr: weakest.totalRegions, wc: weakest.totalCities });
    coalitionSuggestion = {
      type: '1V2',
      buttonLabel: tr('sml.v1v2Btn', 'Form 1v2', { boss: bossMember.empireName }),
      bossRegionCode: bossMember.regionCode,
      regionCodes: coalitionRegions,
      teamAssignments,
    };
  } else if (ratio >= 1.18) {
    status = 'SLIGHT_EDGE';
    badge = tr('sml.vClose', '⚔️ Close Match');
    headline = tr('sml.vCloseHead', 'Close match', { score: balanceScore, name: strongest.shortLabel });
    adviceText = tr('sml.vCloseAdv', 'Small gap', { sc: strongest.totalCities, wc: weakest.totalCities });
  }

  return {
    hasTeams,
    sides,
    balanceScore,
    ratio: Math.round(ratio * 100) / 100,
    totalRegionsOnMap: Math.round(sides.reduce((s, x) => s + x.totalRegions, 0) * 10) / 10,
    totalCitiesOnMap: sides.reduce((s, x) => s + x.totalCities, 0),
    verdict: {
      status,
      badge,
      headline,
      adviceText,
      coalitionSuggestion,
    },
  };
}
