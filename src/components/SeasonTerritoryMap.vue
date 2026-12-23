<script setup>
import { t } from '../i18n/index.js';
import { localizeEmpireLabel, localizeRegion } from '../i18n/geo.js';
import { computed, ref } from 'vue';
import { Castle, Crown, Flag, History, Map as MapIcon, Pencil, RotateCcw, Search, Shield, Sparkles, Swords, Trash2, Trophy } from '@lucide/vue';
import { outerTerritories, provinceMap, rivers } from '../data/threeKingdomsMap.js';
import { resolveEmpireFlag } from '../data/flagPresets.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';

const mp = useMultiplayerStore();

const props = defineProps({
  season: { type: Object, default: null },
  empires: { type: Array, default: () => [] },
  regionsByCode: { type: Object, default: () => ({}) },
  activeSlots: { type: Array, default: () => [] }, // [{ factionId, regionCode, displayName, teamId, color, kind }]
  selectedRegionCode: { type: String, default: '' },
  myEmpireCode: { type: String, default: '' },
  attackableCodes: { type: Array, default: () => [] },
  canAdvanceSeason: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
});

const emit = defineEmits(['select-region', 'advance-season']);

const allPolys = [...outerTerritories, ...provinceMap];
const polyByCode = Object.fromEntries(allPolys.map((p) => [p.code, p]));

const inspectedCode = ref(props.selectedRegionCode || 'TU_LE');
const sideTab = ref('EMPIRES'); // EMPIRES | CITIES | BATTLES | HOF
const citySearch = ref('');
const cityRegionFilter = ref('ALL');
const showSeasonAdmin = ref(false);
const adminBusy = ref(false);
const adminMsg = ref('');
const editSeasonNumber = ref(1);
const editSeasonName = ref('');
const editRegionCode = ref('TU_LE');
const editOwnerEmpireCode = ref('TU_LE');
const mapZoom = ref(1);
const mapPanX = ref(0);
const mapPanY = ref(0);
let dragPan = null;
let dragMoved = false;

const svgViewBox = computed(() => {
  const baseW = 120;
  const baseH = 124;
  const z = Math.max(1, Math.min(3.4, mapZoom.value));
  const vw = baseW / z;
  const vh = baseH / z;
  const cx = 50 + mapPanX.value;
  const cy = 48 + mapPanY.value;
  return `${(cx - vw / 2).toFixed(2)} ${(cy - vh / 2).toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`;
});

function clampSeasonPan() {
  const z = Math.max(1, Math.min(3.4, mapZoom.value));
  mapZoom.value = Number(z.toFixed(2));
  if (z <= 1.001) { mapPanX.value = 0; mapPanY.value = 0; return; }
  const maxX = (120 * (z - 1)) / (2 * z);
  const maxY = (124 * (z - 1)) / (2 * z);
  mapPanX.value = Math.max(-maxX, Math.min(maxX, mapPanX.value));
  mapPanY.value = Math.max(-maxY, Math.min(maxY, mapPanY.value));
}

function zoomSeasonMap(delta) {
  mapZoom.value = Math.max(1, Math.min(3.4, Number((mapZoom.value + delta).toFixed(2))));
  clampSeasonPan();
}

function resetSeasonZoom() {
  mapZoom.value = 1;
  mapPanX.value = 0;
  mapPanY.value = 0;
}

function onSeasonWheel(e) {
  e.preventDefault();
  zoomSeasonMap(e.deltaY < 0 ? 0.35 : -0.35);
}

function onSeasonPointerDown(e) {
  if (mapZoom.value <= 1.01) return;
  dragPan = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: mapPanX.value, oy: mapPanY.value };
  dragMoved = false;
}

function onSeasonPointerMove(e) {
  if (!dragPan || dragPan.id !== e.pointerId) return;
  const dx = e.clientX - dragPan.x;
  const dy = e.clientY - dragPan.y;
  if (Math.hypot(dx, dy) > 6) dragMoved = true;
  const rect = e.currentTarget?.getBoundingClientRect?.();
  if (!rect?.width) return;
  const z = Math.max(1, mapZoom.value);
  mapPanX.value = dragPan.ox - (dx / rect.width) * (120 / z);
  mapPanY.value = dragPan.oy - (dy / rect.height) * (124 / z);
  clampSeasonPan();
}

function onSeasonPointerUp(e) {
  if (dragPan?.id === e.pointerId) dragPan = null;
}

const territories = computed(() => props.season?.territories || {});

const activeSlotByRegion = computed(() => {
  const map = {};
  for (const s of props.activeSlots || []) {
    if (s?.regionCode) map[s.regionCode] = s;
  }
  return map;
});

// Tính các gradient chia nhiều màu ĐÚNG HƯỚNG ĐỊA LÝ:
// Ví dụ: Từ Châu (Tây Bắc) chiếm 50% Duyện Châu -> nửa màu tím của Từ Châu PHẢI nằm sát biên giới phía Từ Châu,
// trừ khi có dữ liệu thành chiếm thực tế (cityOwners) bị cắt sâu ở phía khác thì theo đúng vị trí thành đã chiếm!
const splitGradients = computed(() => {
  const list = [];
  const allTerrs = territories.value || {};

  const getPolySvgCenter = (code) => {
    const p = polyByCode[code];
    if (!p?.label) return null;
    return { x: p.label[0], y: 100 - p.label[1] };
  };

  const getCityOwnerCentroid = (regionCode, empCode, cityOwners) => {
    if (!cityOwners || typeof cityOwners !== 'object') return null;
    const cities = props.regionsByCode?.[regionCode]?.cities || [];
    if (!cities.length) return null;
    let sx = 0;
    let sy = 0;
    let cnt = 0;
    for (const c of cities) {
      if (cityOwners[c.code] === empCode && Number.isFinite(c.x) && Number.isFinite(c.y)) {
        sx += c.x;
        sy += c.y;
        cnt += 1;
      }
    }
    return cnt > 0 ? { x: sx / cnt, y: sy / cnt } : null;
  };

  const getEmpireAnchorForRegion = (regionCode, empCode) => {
    // 1. Ưu tiên tìm các vùng đang thuộc Đế chế `empCode` mà GIÁP TRỰC TIẾP với `regionCode`
    const nbs = props.regionsByCode?.[regionCode]?.neighbors || [];
    let sx = 0;
    let sy = 0;
    let cnt = 0;
    for (const nbCode of nbs) {
      const nbTerr = allTerrs[nbCode];
      const nbOwner = nbTerr?.dominantEmpireCode || nbTerr?.shares?.[0]?.empireCode || nbCode;
      if (nbOwner === empCode) {
        const pt = getPolySvgCenter(nbCode);
        if (pt) { sx += pt.x; sy += pt.y; cnt += 1; }
      }
    }
    if (cnt > 0) return { x: sx / cnt, y: sy / cnt };
    // 2. Nếu không giáp trực tiếp (hoặc vùng gốc ở xa) -> lấy tâm của vùng gốc Đế chế (trừ khi chính là vùng bản địa)
    if (empCode !== regionCode) {
      return getPolySvgCenter(empCode);
    }
    return null;
  };

  for (const poly of allPolys) {
    const terr = allTerrs[poly.code];
    if (!terr || !terr.isSplit || !terr.shares?.length) continue;

    const cPt = getPolySvgCenter(poly.code) || { x: 50, y: 50 };
    let dx = 1;
    let dy = 1;

    if (terr.shares.length >= 2) {
      const emp0 = terr.shares[0].empireCode;
      const emp1 = terr.shares[1].empireCode;

      // Nếu có tọa độ thành bị chiếm thực tế từ trận chiến (hỗ trợ cả trường hợp đánh thọc sâu/chia cắt!)
      const c0 = getCityOwnerCentroid(poly.code, emp0, terr.cityOwners);
      const c1 = getCityOwnerCentroid(poly.code, emp1, terr.cityOwners);
      if (c0 && c1 && Math.hypot(c1.x - c0.x, c1.y - c0.y) > 1) {
        dx = c1.x - c0.x;
        dy = c1.y - c0.y;
      } else {
        const a0 = getEmpireAnchorForRegion(poly.code, emp0);
        const a1 = getEmpireAnchorForRegion(poly.code, emp1);
        if (a0 && a1) {
          dx = a1.x - a0.x;
          dy = a1.y - a0.y;
        } else if (a0 && !a1) {
          // emp0 là phe ngoài tiến đánh vào vùng bản địa emp1 -> vector hướng TỪ emp0 QUA tâm vùng về phía đối diện!
          dx = cPt.x - a0.x;
          dy = cPt.y - a0.y;
        } else if (!a0 && a1) {
          // emp0 là chủ bản địa, emp1 là phe ngoài tiến đánh -> vector hướng TỪ tâm vùng VỀ phía emp1!
          dx = a1.x - cPt.x;
          dy = a1.y - cPt.y;
        }
      }
    }

    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const x1 = `${Math.round(50 - nx * 50)}%`;
    const y1 = `${Math.round(50 - ny * 50)}%`;
    const x2 = `${Math.round(50 + nx * 50)}%`;
    const y2 = `${Math.round(50 + ny * 50)}%`;

    const stops = [];
    let cursor = 0;
    terr.shares.forEach((s, idx) => {
      const start = Math.max(0, Math.min(100, cursor));
      const end = idx === terr.shares.length - 1 ? 100 : Math.max(start, Math.min(100, cursor + Number(s.share || 0)));
      stops.push({ offset: `${start}%`, color: s.color || poly.color });
      stops.push({ offset: `${Math.max(start, end - 0.8)}%`, color: s.color || poly.color });
      cursor = end;
    });
    list.push({ id: `tts-split-${poly.code}`, x1, y1, x2, y2, stops });
  }
  return list;
});

// Đường tiến quân nối giữa các vùng đang tham chiến trong phòng
const activeBattleRoutes = computed(() => {
  const slots = (props.activeSlots || []).filter((s) => s?.regionCode && polyByCode[s.regionCode]);
  if (slots.length < 2) return [];
  const routes = [];
  for (let i = 0; i < slots.length; i += 1) {
    for (let j = i + 1; j < slots.length; j += 1) {
      const a = slots[i];
      const b = slots[j];
      const pA = polyByCode[a.regionCode];
      const pB = polyByCode[b.regionCode];
      const sameTeam = a.teamId && a.teamId !== 'FFA' && a.teamId === b.teamId;
      routes.push({
        key: `${a.regionCode}-${b.regionCode}`,
        x1: pA.label[0],
        y1: 100 - pA.label[1],
        x2: pB.label[0],
        y2: 100 - pB.label[1],
        sameTeam,
      });
    }
  }
  return routes;
});

function regionFill(poly) {
  const terr = territories.value[poly.code];
  if (!terr || !terr.shares?.length) return poly.color;
  if (terr.isSplit && terr.shares.length > 1) return `url(#tts-split-${poly.code})`;
  return terr.shares[0].color || poly.color;
}

function regionSubLabel(poly) {
  const terr = territories.value[poly.code];
  if (!terr || !terr.shares?.length) return '';
  if (terr.isSplit) {
    return terr.shares.slice(0, 2).map((s) => `${s.share}% ${localizeEmpireLabel(s.empireShort || s.empireName, s.empireCode)}`).join(' / ');
  }
  const owner = terr.shares[0];
  if (owner.empireCode !== poly.code) {
    return t('stm.belongsTo', { name: localizeEmpireLabel(owner.empireShort || owner.empireName, owner.empireCode) });
  }
  return '';
}

const inspectedCodeEff = computed(() => inspectedCode.value || props.selectedRegionCode || 'TU_LE');
const inspectedTerr = computed(() => territories.value[inspectedCodeEff.value] || null);
const inspectedRegionDb = computed(() => props.regionsByCode[inspectedCodeEff.value] || null);

// Đế chế đang kiểm soát vùng đang xem (bao gồm toàn bộ các vùng + thành mà Đế chế đó đang nắm giữ!)
const inspectedEmpire = computed(() => {
  const dom = inspectedTerr.value?.dominantEmpireCode || inspectedCodeEff.value;
  return (props.empires || []).find((e) => e.empireCode === dom) || null;
});

const inspectedEmpireCities = computed(() => {
  const emp = inspectedEmpire.value;
  if (!emp) return [];
  const out = [];
  for (const rCode of emp.allOwnedCodes || [emp.empireCode]) {
    const dbReg = props.regionsByCode[rCode];
    const shareObj = territories.value[rCode]?.shares?.find((s) => s.empireCode === emp.empireCode);
    const sharePct = shareObj?.share ?? 100;
    const rawCities = Array.isArray(dbReg?.cities) && dbReg.cities.length
      ? dbReg.cities
      : [{ ten: dbReg?.capitalName || dbReg?.name || rCode }];
    const count = sharePct >= 95 ? rawCities.length : Math.max(1, Math.round((rawCities.length * sharePct) / 100));
    rawCities.slice(0, count).forEach((c) => {
      out.push({
        name: c.ten,
        regionName: dbReg?.name || rCode,
        isConquered: rCode !== emp.empireCode,
        sharePct,
      });
    });
  }
  return out;
});

const inspectedEmpireRegionSet = computed(() => new Set(inspectedEmpire.value?.allOwnedCodes || []));
const attackableCodeSet = computed(() => new Set(props.attackableCodes || []));

const myOwnedRegionSet = computed(() => {
  const mine = props.myEmpireCode;
  if (!mine) return new Set();
  const out = new Set([mine]);
  const terrs = territories.value || {};
  for (const [code, t] of Object.entries(terrs)) {
    if (t?.dominantEmpireCode === mine || t?.shares?.some((s) => s.empireCode === mine && s.share > 0)) {
      out.add(code);
    }
  }
  return out;
});

const formattedSeasonBattles = computed(() => {
  const list = Array.isArray(props.season?.battles) ? props.season.battles : [];
  const seatsMap = props.season?.worldSeats || {};
  const labelSide = (empCode, displayName, regCode) => {
    const regName = localizeRegion(empCode || regCode, regCode || empCode);
    const lord = seatsMap[empCode]?.displayName || (displayName && displayName !== regName && displayName !== empCode ? displayName : null);
    return lord ? `${lord} (${regName})` : regName;
  };
  const outcomeVi = (oc) => {
    if (oc === 'FULL_CONQUEST') return 'Chiếm trọn';
    if (oc === 'PARTIAL_CONQUEST') return 'Chiếm một phần';
    if (oc === 'DRAW') return 'Hòa hoãn';
    if (oc === 'SURRENDER') return 'Đầu hàng';
    return 'Giao tranh';
  };
  const modeVi = (m) => {
    if (m === 'WORLD_PVP' || m === 'ONLINE') return '🔥 PvP Trực Tiếp';
    if (m === 'WORLD_SIM') return '🌍 Chiến sự biên giới';
    return '⚔️ Công thành';
  };

  return list.slice(0, 30).map((b, idx) => {
    const parts = Array.isArray(b.participants) ? b.participants : [];
    const isDraw = b.outcome === 'DRAW';
    const winCode = b.winnerEmpireCode || parts.find((p) => p.won)?.empireCode;
    const winners = parts.filter((p) => p.won || (winCode && p.empireCode === winCode));
    const losers = parts.filter((p) => !winners.includes(p));

    const matchup = parts.length >= 2
      ? parts.map((p) => localizeRegion(p.regionCode || p.empireCode, p.empireName || p.regionCode)).join(' ⚔ ')
      : 'Giao tranh biên giới';

    let headline = '';
    if (isDraw && parts.length >= 2) {
      headline = `🤝 ${parts.map((p) => labelSide(p.empireCode, p.displayName, p.regionCode)).join(' hòa hoãn với ')}`;
    } else if (winners.length && losers.length) {
      const wTxt = winners.map((p) => labelSide(p.empireCode, p.displayName, p.regionCode)).join(' + ');
      const lTxt = losers.map((p) => labelSide(p.empireCode, p.displayName, p.regionCode)).join(', ');
      headline = `🏆 ${wTxt} thắng 💀 ${lTxt}`;
    } else {
      headline = `⚔️ ${matchup} → 👑 ${localizeRegion(winCode, b.winnerName || 'Thắng trận')}`;
    }

    const landParts = (b.changes || []).map((ch) => {
      const rName = localizeRegion(ch.regionCode, ch.regionName);
      if (ch.isSplit && Array.isArray(ch.shares) && ch.shares.length > 1) {
        const sp = ch.shares.map((s) => `${s.share}% ${localizeRegion(s.empireCode, s.empireName)}`).join(' / ');
        return `Đất ${rName} chia: ${sp}`;
      }
      const ownerCode = ch.dominantEmpireCode || ch.shares?.[0]?.empireCode || winCode;
      return `Đất ${rName} thuộc về ${labelSide(ownerCode, null, ownerCode)}`;
    });

    let timeStr = '';
    if (b.at) {
      try { timeStr = new Date(b.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); } catch {}
    }

    return {
      id: b.id || `sb-${idx}`,
      matchup,
      headline,
      landText: landParts.join(' · '),
      metaLine: `${modeVi(b.mode)} · ${outcomeVi(b.outcome)}${timeStr ? ` · ${timeStr}` : ''}`,
    };
  });
});

const renderedRegions = computed(() => {
  const terrs = territories.value || {};
  const seats = props.season?.worldSeats || {};
  const flags = props.season?.worldFlags || {};
  const slots = activeSlotByRegion.value;
  const mine = myOwnedRegionSet.value;
  const atk = attackableCodeSet.value;
  const hasFocus = Boolean(props.myEmpireCode);
  const inspCode = inspectedCodeEff.value;
  const inspEmpSet = inspectedEmpireRegionSet.value;

  return allPolys.map((poly) => {
    const code = poly.code;
    const terr = terrs[code];
    const isMine = mine.has(code);
    const slot = slots[code] || null;
    const isAtk = atk.has(code);
    const isInsp = inspCode === code;

    let fill = poly.color;
    if (terr?.shares?.length) {
      fill = (terr.isSplit && terr.shares.length > 1) ? `url(#tts-split-${code})` : (terr.shares[0].color || poly.color);
    }

    let fillOpacity = 0.72;
    if (!hasFocus) {
      fillOpacity = isInsp ? 0.88 : inspEmpSet.has(code) ? 0.80 : 0.72;
    } else if (isMine) fillOpacity = 0.92;
    else if (slot) fillOpacity = 0.86;
    else if (isAtk) fillOpacity = 0.80;
    else if (isInsp) fillOpacity = 0.78;

    const labelOpacity = !hasFocus ? 1 : (isMine || slot) ? 1 : (isAtk || isInsp) ? 0.96 : 0.90;

    let subLabel = '';
    if (terr?.shares?.length) {
      if (terr.isSplit) {
        subLabel = terr.shares.slice(0, 2).map((s) => `${s.share}% ${localizeEmpireLabel(s.empireShort || s.empireName, s.empireCode)}`).join(' / ');
      } else if (terr.shares[0].empireCode !== code) {
        subLabel = t('stm.belongsTo', { name: localizeEmpireLabel(terr.shares[0].empireShort || terr.shares[0].empireName, terr.shares[0].empireCode) });
      }
    }

    const ownerEmp = terr?.dominantEmpireCode || terr?.shares?.[0]?.empireCode || code;
    const seat = seats[ownerEmp] || null;
    const flag = resolveEmpireFlag(flags, ownerEmp, seat?.userId || seat?.displayName || ownerEmp);

    const stroke = isMine ? '#fde047' : slot ? '#fb923c' : isAtk ? '#38bdf8' : isInsp ? '#fff5cc' : '#1e293b';
    const strokeWidth = isMine ? 1.25 : slot ? 1.1 : isAtk ? 0.95 : isInsp ? 0.85 : 0.4;
    const strokeDasharray = (isAtk && !isMine && !slot) ? '2.2 1.2' : null;
    const lx = poly.label[0];
    const ly = 100 - poly.label[1];

    return {
      poly,
      code,
      fill,
      fillOpacity,
      labelOpacity,
      stroke,
      strokeWidth,
      strokeDasharray,
      subLabel,
      flag,
      slot,
      lx,
      ly,
      displayTitle: (isAtk && !slot) ? `🎯${poly.short || poly.name}` : (poly.short || poly.name),
    };
  });
});

function regionFlag(code) {
  const terr = territories.value[code];
  const ownerEmp = terr?.dominantEmpireCode || terr?.shares?.[0]?.empireCode || code;
  const seat = props.season?.worldSeats?.[ownerEmp] || null;
  return resolveEmpireFlag(props.season?.worldFlags, ownerEmp, seat?.userId || seat?.displayName || ownerEmp);
}

function regionOpacity(code) {
  const hasFocus = Boolean(props.myEmpireCode);
  if (!hasFocus) {
    return inspectedCodeEff.value === code ? 0.88 : inspectedEmpireRegionSet.value.has(code) ? 0.80 : 0.72;
  }
  if (myOwnedRegionSet.value.has(code)) return 0.92;
  if (activeSlotByRegion.value[code]) return 0.86;
  if (attackableCodeSet.value.has(code)) return 0.80;
  if (inspectedCodeEff.value === code) return 0.78;
  // Hiển thị ĐẦY ĐỦ màu chủ sở hữu cho toàn bộ 22 vùng (chỉ phân biệt bằng viền vàng cho phe mình & viền xanh đứt nét cho vùng biên giới đánh được!)
  return 0.72;
}

function regionLabelOpacity(code) {
  if (!props.myEmpireCode) return 1;
  if (myOwnedRegionSet.value.has(code) || activeSlotByRegion.value[code]) return 1;
  if (attackableCodeSet.value.has(code) || inspectedCodeEff.value === code) return 0.96;
  return 0.90;
}

const inspectedNeighbors = computed(() => {
  const dbReg = inspectedRegionDb.value;
  const list = Array.isArray(dbReg?.neighbors) ? dbReg.neighbors : [];
  return list.map((code) => ({
    code,
    name: props.regionsByCode[code]?.name || polyByCode[code]?.name || localizeRegion(code),
    ownerName: localizeEmpireLabel(territories.value[code]?.shares?.[0]?.empireName || code, territories.value[code]?.shares?.[0]?.empireCode || code),
  }));
});

function handlePolyClick(poly) {
  if (dragMoved) { dragMoved = false; return; }
  inspectedCode.value = poly.code;
  emit('select-region', poly.code);
}

const topEmpire = computed(() => props.empires?.[0] || null);
const showNextSeasonBtn = computed(() => props.season?.status === 'UNIFIED' || props.canAdvanceSeason);

// Danh sách TOÀN BỘ THÀNH TRÌ (chỉ lưu tên thành, vùng & tọa độ vị trí trên bản đồ Đại Hán)
const allSeasonCities = computed(() => {
  const list = [];
  const q = citySearch.value.trim().toLowerCase();
  for (const [rCode, reg] of Object.entries(props.regionsByCode || {})) {
    if (cityRegionFilter.value !== 'ALL' && cityRegionFilter.value !== rCode) continue;
    const terr = territories.value[rCode];
    const cityOwners = terr?.cityOwners || {};
    const domOwner = terr?.dominantEmpireCode || terr?.shares?.[0]?.empireCode || rCode;
    for (const c of reg?.cities || []) {
      const cCode = c.code || `CITY_${c.id}`;
      const ownerEmpCode = cityOwners[cCode] || domOwner;
      const ownerPoly = polyByCode[ownerEmpCode];
      const ownerName = localizeRegion(ownerEmpCode, props.regionsByCode[ownerEmpCode]?.name || ownerPoly?.name || ownerEmpCode);
      const ownerColor = ownerPoly?.color || terr?.shares?.find((s) => s.empireCode === ownerEmpCode)?.color || '#d4aa48';
      const item = {
        id: c.id || cCode,
        code: cCode,
        name: c.ten || cCode,
        regionCode: rCode,
        regionName: localizeRegion(rCode, reg.name || rCode),
        ownerEmpCode,
        ownerName,
        ownerColor,
        isCapital: Boolean(c.isCapital),
        isConquered: ownerEmpCode !== rCode,
        x: Number(c.toaDoX ?? 0),
        y: Number(c.toaDoY ?? 0),
      };
      if (q && !`${item.name} ${item.regionName} ${item.ownerName}`.toLowerCase().includes(q)) continue;
      list.push(item);
    }
  }
  return list.sort((a, b) => Number(b.isCapital) - Number(a.isCapital) || a.regionName.localeCompare(b.regionName, 'vi') || a.name.localeCompare(b.name, 'vi'));
});

function openSeasonAdminEditor() {
  showSeasonAdmin.value = !showSeasonAdmin.value;
  if (showSeasonAdmin.value) {
    editSeasonNumber.value = Number(props.season?.seasonNumber || 1);
    editSeasonName.value = props.season?.seasonName || t('sr.seasonN', { n: props.season?.seasonNumber || 1 });
    editRegionCode.value = inspectedCode.value || 'TU_LE';
    editOwnerEmpireCode.value = territories.value[editRegionCode.value]?.dominantEmpireCode || editRegionCode.value;
    adminMsg.value = '';
  }
}

async function handleResetCurrentSeason(clearHof = false) {
  const label = clearHof
    ? t('stm.confirmWipe')
    : t('stm.confirmReset', { n: props.season?.seasonNumber || 1 });
  if (!window.confirm(label)) return;
  adminBusy.value = true;
  adminMsg.value = '';
  try {
    await mp.resetSeason({
      seasonNumber: clearHof ? 1 : Number(props.season?.seasonNumber || 1),
      seasonName: clearHof ? t('sr.seasonN', { n: 1 }) : (props.season?.seasonName || t('sr.seasonN', { n: props.season?.seasonNumber || 1 })),
      clearHallOfFame: clearHof,
    });
    adminMsg.value = clearHof ? t('stm.wipedOk') : t('stm.resetOk');
  } catch {
    adminMsg.value = t('stm.resetErr');
  } finally {
    adminBusy.value = false;
  }
}

async function handleSaveSeasonMeta() {
  adminBusy.value = true;
  adminMsg.value = '';
  try {
    await mp.editSeason({
      seasonNumber: Number(editSeasonNumber.value || 1),
      seasonName: editSeasonName.value.trim() || t('sr.seasonN', { n: editSeasonNumber.value || 1 }),
    });
    adminMsg.value = t('stm.updatedOk', { name: editSeasonName.value || t('sr.seasonN', { n: editSeasonNumber.value }) });
  } catch {
    adminMsg.value = t('stm.updatedErr');
  } finally {
    adminBusy.value = false;
  }
}

async function handleUpdateRegionOwner() {
  adminBusy.value = true;
  adminMsg.value = '';
  try {
    await mp.editSeason({
      regionOwnerUpdates: [{ regionCode: editRegionCode.value, ownerEmpireCode: editOwnerEmpireCode.value }],
    });
    adminMsg.value = t('stm.ownerOk', { a: polyByCode[editRegionCode.value]?.name || editRegionCode.value, b: polyByCode[editOwnerEmpireCode.value]?.name || editOwnerEmpireCode.value });
  } catch {
    adminMsg.value = t('stm.ownerErr');
  } finally {
    adminBusy.value = false;
  }
}

async function handleDeleteBattle(battleId) {
  if (!battleId || !window.confirm(t('stm.confirmDelBattle'))) return;
  try {
    await mp.editSeason({ deleteBattleId: battleId });
  } catch { /* ignore */ }
}

async function handleDeleteHof(idx) {
  if (!window.confirm(t('stm.confirmDelHof'))) return;
  try {
    await mp.editSeason({ deleteHallOfFameIndex: idx });
  } catch { /* ignore */ }
}
</script>

<template>
  <section class="season-map-shell panel" :class="{ compact }">
    <!-- THANH MÙA GIẢI & THỐNG NHẤT THIÊN HẠ -->
    <header class="season-head">
      <div class="season-title-wrap">
        <span class="season-pill" :class="{ unified: season?.status === 'UNIFIED' }">
          <Trophy :size="13" />
          <template v-if="season?.worldNumber">
            {{ season?.status === 'UNIFIED' ? `👑 Đã Thống Nhất · Map #${String(season.worldNumber).padStart(2, '0')} · Mùa ${season.seasonNumber || 1}` : `🗺️ Map #${String(season.worldNumber).padStart(2, '0')} · Mùa ${season.seasonNumber || 1}` }}
          </template>
          <template v-else>
            {{ season?.status === 'UNIFIED' ? t('stm.unified', { n: season?.seasonNumber || 1 }) : t('stm.activeTitle', { n: season?.seasonNumber || 1 }) }}
          </template>
        </span>
        <div class="season-stats">
          <span v-if="topEmpire">
            {{ t('stm.leader') }} <b :style="{ color: topEmpire.color }">{{ localizeEmpireLabel(topEmpire.empireName, topEmpire.empireCode) }}</b>
            ({{ topEmpire.weightedRegions }}/22 {{ t('stm.regionsUnit') }} · {{ topEmpire.sharePct }}%)
          </span>
          <span>· {{ t('stm.factionsLeft') }} <b>{{ empires.length || 22 }}</b> {{ t('stm.factionsUnit') }}</span>
          <span>· <b>{{ season?.battles?.length || 0 }}</b> {{ t('stm.battlesRecorded') }}</span>
        </div>
      </div>

      <div class="season-actions">
        <button
          v-if="canAdvanceSeason"
          type="button"
          class="button button-secondary"
          :title="t('stm.editTip')"
          @click="openSeasonAdminEditor"
        >
          <Pencil :size="14" /> {{ showSeasonAdmin ? t('stm.closeEdit') : t('stm.editSeason') }}
        </button>
        <button
          v-if="canAdvanceSeason"
          type="button"
          class="button button-secondary"
          :disabled="adminBusy"
          :title="t('stm.resetTip')"
          @click="handleResetCurrentSeason(false)"
        >
          <RotateCcw :size="14" /> {{ t('stm.resetBtn', { n: season?.seasonNumber || 1 }) }}
        </button>
        <button
          v-if="showNextSeasonBtn"
          class="button"
          :class="season?.status === 'UNIFIED' ? 'button-primary' : 'button-secondary'"
          @click="emit('advance-season')"
        >
          <Trophy :size="14" /> {{ t('stm.openNext', { n: (season?.seasonNumber || 1) + 1 }) }}
        </button>
      </div>
    </header>

    <!-- BẢNG QUẢN TRỊ XÓA / SỬA / RESET MÙA (ADMIN & THIÊN TỬ) -->
    <div v-if="canAdvanceSeason && showSeasonAdmin" class="season-admin-bar">
      <div class="sa-group">
        <label>{{ t('stm.seasonNum') }} <input v-model.number="editSeasonNumber" type="number" min="1" max="999" style="width:68px" /></label>
        <label>{{ t('stm.seasonName') }} <input v-model="editSeasonName" type="text" :placeholder="t('stm.seasonNamePh')" /></label>
        <button type="button" class="sa-btn gold" :disabled="adminBusy" @click="handleSaveSeasonMeta">{{ t('stm.saveMeta') }}</button>
      </div>
      <div class="sa-group">
        <label>
          {{ t('stm.editOwner') }}
          <select v-model="editRegionCode">
            <option v-for="p in allPolys" :key="p.code" :value="p.code">{{ p.name }}</option>
          </select>
        </label>
        <span>→</span>
        <select v-model="editOwnerEmpireCode">
          <option v-for="p in allPolys" :key="p.code" :value="p.code">{{ p.name }}</option>
        </select>
        <button type="button" class="sa-btn" :disabled="adminBusy" @click="handleUpdateRegionOwner">{{ t('stm.updateOwner') }}</button>
        <button type="button" class="sa-btn danger" :disabled="adminBusy" @click="handleResetCurrentSeason(true)">
          <Trash2 :size="13" /> {{ t('stm.wipeBtn') }}
        </button>
      </div>
      <small v-if="adminMsg" class="sa-msg">{{ adminMsg }}</small>
    </div>

    <!-- BANNER VÔ ĐỊCH MÙA -->
    <div v-if="season?.status === 'UNIFIED' && season?.champion" class="unified-banner">
      <Crown :size="22" />
      <div>
        <b>{{ t('stm.champBanner', { name: localizeEmpireLabel(season.champion.empireName, season.champion.empireCode).toUpperCase(), n: season.seasonNumber }) }}</b>
        <small>
          {{ t('stm.champSub', { b: season.champion.totalBattles, n: season.seasonNumber + 1 }) }}
        </small>
      </div>
    </div>

    <div class="season-body">
      <!-- BẢN ĐỒ 22 VÙNG TAM QUỐC (SƠN MÀU & CHIA NỬA MÀU 2 PHE · HỖ TRỢ PHÓNG TO & KÉO BẢN ĐỒ!) -->
      <div class="map-stage">
        <div class="svg-zoom-wrap">
          <div class="svg-zoom-controls">
            <button type="button" :disabled="mapZoom <= 1.01" :title="t('stm.zoomOut')" @click="zoomSeasonMap(-0.35)">−</button>
            <button type="button" :title="t('stm.zoomReset')" @click="mapZoom > 1.01 ? resetSeasonZoom() : zoomSeasonMap(0.6)">🔍{{ Math.round(mapZoom * 100) }}%</button>
            <button type="button" :disabled="mapZoom >= 3.39" :title="t('stm.zoomIn')" @click="zoomSeasonMap(0.35)">+</button>
          </div>
          <svg
            :viewBox="svgViewBox"
            class="season-svg"
            :class="{ zoomed: mapZoom > 1.01 }"
            role="img"
            :aria-label="t('stm.mapAria')"
            @wheel="onSeasonWheel"
            @pointerdown="onSeasonPointerDown"
            @pointermove="onSeasonPointerMove"
            @pointerup="onSeasonPointerUp"
            @pointercancel="onSeasonPointerUp"
          >
          <defs>
            <linearGradient
              v-for="grad in splitGradients"
              :key="grad.id"
              :id="grad.id"
              :x1="grad.x1"
              :y1="grad.y1"
              :x2="grad.x2"
              :y2="grad.y2"
            >
              <stop v-for="(st, idx) in grad.stops" :key="idx" :offset="st.offset" :stop-color="st.color" />
            </linearGradient>
          </defs>

          <!-- Nền bản đồ gốc Đại Hán siêu nhẹ (JPG 1024px ~237KB thay vì PNG 3.15MB!) -->
          <rect x="-10" y="-15" width="120" height="130" fill="#14181e" rx="3" />
          <image href="/assets/han-imperial-atlas-v1.5.1.jpg" x="-10" y="-15" width="120" height="130" preserveAspectRatio="xMidYMid slice" opacity="0.58" pointer-events="none" />

          <!-- 22 đa giác lãnh thổ (memoized trong renderedRegions — 0 hàm gọi lại trong template!) -->
          <g
            v-for="item in renderedRegions"
            :key="item.code"
            class="poly-group"
            @click="handlePolyClick(item.poly)"
          >
            <polygon
              :points="item.poly.pointsAttr"
              :fill="item.fill"
              :fill-opacity="item.fillOpacity"
              :stroke="item.stroke"
              :stroke-width="item.strokeWidth"
              :stroke-dasharray="item.strokeDasharray"
            />
          </g>

          <!-- Sông lớn Tam Quốc -->
          <path
            v-for="rv in rivers"
            :key="rv.name"
            :d="rv.pathAttr"
            fill="none"
            stroke="#59a2c4"
            stroke-width="0.6"
            stroke-opacity="0.55"
            pointer-events="none"
          />

          <!-- Đường giao tranh giữa các phe đang ngồi trong phòng -->
          <g pointer-events="none">
            <line
              v-for="rt in activeBattleRoutes"
              :key="rt.key"
              :x1="rt.x1"
              :y1="rt.y1"
              :x2="rt.x2"
              :y2="rt.y2"
              :stroke="rt.sameTeam ? '#66f0a8' : '#ffd257'"
              :stroke-width="rt.sameTeam ? 0.85 : 1.0"
              :stroke-dasharray="rt.sameTeam ? '1.8 1.4' : '2.4 1.6'"
              stroke-opacity="0.9"
            />
          </g>

          <!-- Nhãn tên vùng, cờ hiệu cắm trên lãnh thổ, chủ sở hữu & huy hiệu chia màu -->
          <g v-for="item in renderedRegions" :key="`lbl-${item.code}`" :opacity="item.labelOpacity" pointer-events="none">
            <g :transform="`translate(${item.lx - 2.3}, ${item.ly - 7.6})`">
              <line x1="0" y1="0" x2="0" y2="5.4" stroke="#fef08a" stroke-width="0.42" stroke-linecap="round" />
              <circle cx="0" cy="0" r="0.45" fill="#fde047" />
              <template v-if="item.flag.type === 'image'">
                <rect x="0.3" y="0.2" width="4.4" height="3.2" rx="0.4" fill="#0f172a" stroke="#fde047" stroke-width="0.32" />
                <image :href="item.flag.imageUrl" x="0.45" y="0.35" width="4.1" height="2.9" preserveAspectRatio="xMidYMid slice" />
              </template>
              <template v-else>
                <rect x="0.3" y="0.2" width="4.4" height="3.2" rx="0.4" :fill="item.flag.bg" stroke="#fde047" stroke-width="0.32" />
                <rect v-if="item.flag.pattern === 'VERTICAL'" x="2.5" y="0.2" width="2.2" height="3.2" :fill="item.flag.bg2" opacity="0.85" />
                <polygon v-else-if="item.flag.pattern === 'DIAGONAL'" points="0.3,3.4 4.7,0.2 4.7,3.4" :fill="item.flag.bg2" opacity="0.85" />
                <path v-else-if="item.flag.pattern === 'CROSS'" d="M2.5 0.2 V3.4 M0.3 1.8 H4.7" :stroke="item.flag.accent" stroke-width="0.42" opacity="0.55" />
                <text x="2.5" y="2.45" text-anchor="middle" font-size="2.05">{{ item.flag.symbol }}</text>
              </template>
            </g>
            <circle
              v-if="item.slot"
              :cx="item.lx"
              :cy="item.ly"
              r="3.4"
              :fill="item.slot.color || '#ffcf5c'"
              stroke="#fff4c4"
              stroke-width="0.65"
            />
            <text
              :x="item.lx"
              :y="item.ly - (item.subLabel ? 0.6 : -0.8)"
              text-anchor="middle"
              class="map-region-name"
            >
              {{ item.displayTitle }}
            </text>
            <text
              v-if="item.subLabel"
              :x="item.lx"
              :y="item.ly + 2.6"
              text-anchor="middle"
              class="map-region-sub"
            >
              {{ item.subLabel }}
            </text>
            <text
              v-if="item.slot"
              :x="item.lx"
              :y="item.ly - 3.6"
              text-anchor="middle"
              class="map-slot-badge"
            >
              ⚔ {{ item.slot.factionId }}
            </text>
          </g>
        </svg>
        </div>

        <div class="map-legend">
          <span><i class="lg-dot full" /> {{ t('stm.legFull') }}</span>
          <span><i class="lg-dot split" /> {{ t('stm.legSplit') }}</span>
          <span><i class="lg-dot war" /> {{ t('stm.legWar') }}</span>
          <span><i class="lg-dot ally" /> {{ t('stm.legAlly') }}</span>
        </div>
      </div>

      <!-- BẢNG TRA CỨU VÙNG + XẾP HẠNG ĐẾ CHẾ + LỊCH SỬ MÙA -->
      <aside class="season-side">
        <!-- Chi tiết vùng & Đế chế đang bấm trên bản đồ -->
        <div class="inspect-box">
          <div class="inspect-head">
            <div>
              <span class="eyebrow">{{ t('stm.selectedEyebrow') }}</span>
              <h3>{{ localizeRegion(inspectedCodeEff, inspectedTerr?.nativeName || polyByCode[inspectedCodeEff]?.name || inspectedCodeEff) }}</h3>
            </div>
            <span v-if="inspectedTerr?.isSplit" class="split-tag">{{ t('stm.splitTag') }}</span>
            <span v-else class="owner-tag" :style="{ '--oc': inspectedTerr?.shares?.[0]?.color || '#d4aa48' }">
              {{ localizeEmpireLabel(inspectedTerr?.shares?.[0]?.empireName, inspectedTerr?.shares?.[0]?.empireCode || inspectedCodeEff) }}
            </span>
          </div>

          <!-- Tỷ lệ sở hữu vùng này -->
          <div class="share-bars">
            <div v-for="sh in (inspectedTerr?.shares || [])" :key="sh.empireCode" class="share-row">
              <span class="sh-dot" :style="{ background: sh.color }" />
              <b>{{ localizeEmpireLabel(sh.empireName, sh.empireCode) }}</b>
              <div class="sh-track"><div class="sh-fill" :style="{ width: `${sh.share}%`, background: sh.color }" /></div>
              <small>{{ sh.share }}%</small>
            </div>
          </div>

          <!-- Lãnh thổ mở rộng của Đế chế chủ quản (gộp cả các thành ở vùng đã chiếm!) -->
          <div v-if="inspectedEmpire" class="empire-scope">
            <small class="scope-title">
              <Flag :size="12" /> {{ t('stm.empireHoldsPre') }} <b>{{ localizeEmpireLabel(inspectedEmpire.empireName, inspectedEmpire.empireCode) }}</b> {{ t('stm.empireHoldsMid') }}
              <b>{{ inspectedEmpire.weightedRegions }}</b> {{ t('stm.regionsUnit') }} · <b>{{ inspectedEmpireCities.length }}</b> {{ t('stm.citiesUnit') }}:
            </small>
            <div class="city-chips">
              <span
                v-for="(c, ci) in inspectedEmpireCities.slice(0, 10)"
                :key="`${c.name}-${ci}`"
                class="city-chip"
                :class="{ conquered: c.isConquered }"
              >
                {{ c.name }}<em v-if="c.isConquered"> ({{ c.regionName }})</em>
              </span>
              <span v-if="inspectedEmpireCities.length > 10" class="city-chip">+{{ inspectedEmpireCities.length - 10 }} {{ t('stm.citiesUnit') }}</span>
            </div>
          </div>

          <div v-if="inspectedNeighbors.length" class="neighbors-row">
            <small>{{ t('stm.borderTargets') }}</small>
            <div class="nb-pills">
              <button
                v-for="nb in inspectedNeighbors"
                :key="nb.code"
                class="nb-btn"
                @click="handlePolyClick({ code: nb.code })"
              >
                {{ nb.name }}
              </button>
            </div>
          </div>
        </div>

        <!-- Tabs: Xếp Hạng Mùa / Soi Toàn Bộ Thành / Trận Đấu / Bảng Vàng -->
        <div class="side-tabs four">
          <button :class="{ active: sideTab === 'EMPIRES' }" @click="sideTab = 'EMPIRES'"><Shield :size="13" /> {{ t('stm.tabEmpires') }} ({{ empires.length }})</button>
          <button :class="{ active: sideTab === 'CITIES' }" @click="sideTab = 'CITIES'"><Castle :size="13" /> {{ t('stm.tabCities') }} ({{ allSeasonCities.length }})</button>
          <button :class="{ active: sideTab === 'BATTLES' }" @click="sideTab = 'BATTLES'"><History :size="13" /> {{ t('stm.tabBattles') }} ({{ (season?.battles || []).length }})</button>
          <button :class="{ active: sideTab === 'HOF' }" @click="sideTab = 'HOF'"><Trophy :size="13" /> {{ t('stm.tabHof') }}</button>
        </div>

        <div v-if="sideTab === 'EMPIRES'" class="side-list">
          <article
            v-for="(emp, idx) in empires"
            :key="emp.empireCode"
            class="emp-row"
            :class="{ 'is-my-empire': myEmpireCode && emp.empireCode === myEmpireCode, 'is-dim-empire': myEmpireCode && emp.empireCode !== myEmpireCode }"
            @click="handlePolyClick({ code: emp.empireCode })"
          >
            <span class="rank-no">{{ idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}` }}</span>
            <i class="emp-swatch" :style="{ background: emp.color }" />
            <div class="emp-info">
              <b class="emp-title-line">
                {{ localizeEmpireLabel(emp.displayTitle, emp.empireCode) }}
                <span v-if="emp.lordName" class="lord-pill" :class="{ online: emp.lordIsOnline, fallen: emp.lordStatus === 'ELIMINATED' }">
                  <i class="lord-dot" :class="{ on: emp.lordIsOnline }" />
                  {{ emp.lordRankIcon || '⚔️' }} {{ emp.lordName }}
                  <em v-if="emp.shieldRemainingSec > 0">🛡️</em>
                </span>
                <span v-else-if="season?.worldNumber && season?.worldMode === 'SOLO_BOT'" class="lord-pill bot">🤖 Bot AI</span>
              </b>
              <small>
                {{ emp.weightedRegions }}/22 {{ t('stm.regionsUnit') }} ({{ emp.sharePct }}%)
                <template v-if="emp.battles > 0"> · {{ emp.wins }}{{ t('stm.wShort') }}-{{ emp.draws }}{{ t('stm.dShort') }}-{{ emp.losses }}{{ t('stm.lShort') }} ({{ emp.winRate }}%)</template>
                · ★{{ emp.seasonPoints || Math.round(emp.weightedRegions * 100) }}{{ t('histExtra.ptsShort') }}
              </small>
            </div>
          </article>
        </div>

        <div v-else-if="sideTab === 'CITIES'" class="cities-rank-wrap">
          <div class="city-filter-bar">
            <div class="cf-search">
              <Search :size="13" />
              <input v-model="citySearch" :placeholder="t('stm.searchCityPh')" />
            </div>
            <select v-model="cityRegionFilter">
              <option value="ALL">{{ t('stm.all22') }}</option>
              <option v-for="p in allPolys" :key="p.code" :value="p.code">{{ p.name }}</option>
            </select>
          </div>
          <div class="side-list tall">
            <article
              v-for="(c, idx) in allSeasonCities.slice(0, 60)"
              :key="c.code"
              class="city-rank-row"
              @click="handlePolyClick({ code: c.regionCode })"
            >
              <span class="rank-no">#{{ idx + 1 }}</span>
              <i class="emp-swatch" :style="{ background: c.ownerColor }" />
              <div class="emp-info">
                <b>
                  {{ c.name }}
                  <span v-if="c.isCapital" class="cr-lv">👑 Đô Thành</span>
                  <span v-if="c.isConquered" class="cr-conq">{{ t('stm.conqueredBy', { name: c.ownerName }) }}</span>
                </b>
                <small>📍 {{ c.regionName }} · Vị trí ({{ c.x.toFixed(1) }}, {{ c.y.toFixed(1) }})</small>
              </div>
            </article>
            <p v-if="!allSeasonCities.length" class="empty-note">{{ t('stm.noCities') }}</p>
          </div>
        </div>

        <div v-else-if="sideTab === 'BATTLES'" class="side-list">
          <article v-for="b in formattedSeasonBattles" :key="b.id" class="battle-row">
            <div class="br-top">
              <b>{{ b.headline }}</b>
              <button v-if="canAdvanceSeason" type="button" class="mini-del-btn" :title="t('stm.delBattleTip')" @click="handleDeleteBattle(b.id)">
                <Trash2 :size="12" />
              </button>
            </div>
            <small v-if="b.landText" style="color:#86efac">🚩 {{ b.landText }}</small>
            <small>{{ b.matchup }} · {{ b.metaLine }}</small>
          </article>
          <p v-if="!formattedSeasonBattles.length" class="empty-note">
            {{ t('stm.noBattles', { n: season?.seasonNumber || 1 }) }}
          </p>
        </div>

        <div v-else class="side-list">
          <article v-for="(h, hIdx) in (season?.hallOfFame || [])" :key="`${h.seasonNumber}-${hIdx}`" class="hof-row">
            <Crown :size="15" :style="{ color: h.color }" />
            <div style="flex:1">
              <b>{{ t('stm.hofRow', { n: h.seasonNumber, name: localizeEmpireLabel(h.empireName, h.empireCode) }) }}</b>
              <small>{{ h.totalBattles }} {{ t('stm.battlesUnit') }} {{ h.endedEarly ? t('stm.endedEarly') : t('stm.unified22') }}</small>
            </div>
            <button v-if="canAdvanceSeason" type="button" class="mini-del-btn" :title="t('stm.delHofTip')" @click="handleDeleteHof(hIdx)">
              <Trash2 :size="12" />
            </button>
          </article>
          <p v-if="!(season?.hallOfFame || []).length" class="empty-note">
            {{ t('stm.noHof') }}
          </p>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.season-map-shell{padding:16px;display:grid;gap:12px;border-top:3px solid #e6b84c;background:linear-gradient(155deg,#171410,#100e0b)}
.season-map-shell.compact{padding:12px}
.season-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.season-title-wrap{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.season-pill{display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;background:#2d2210;border:1px solid #d4a644;color:#ffe69b;font-size:.75rem;font-weight:800;letter-spacing:.02em}
.season-pill.unified{background:#3a2807;border-color:#ffda5c;color:#fff2aa;box-shadow:0 0 14px #f5c34244}
.season-stats{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:.78rem;color:#d6c8ac}
.unified-banner{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:10px;background:linear-gradient(120deg,#3d2a08,#221808);border:1px solid #f5cc58;color:#fff1b8}
.unified-banner b{display:block;font-size:.9rem}
.unified-banner small{color:#e6d5a3;font-size:.77rem}

.season-body{display:grid;grid-template-columns:1.35fr 1fr;gap:14px;align-items:start}
.compact .season-body{grid-template-columns:1fr;gap:12px}
.compact.season-map-shell{border-radius:14px;border:1px solid rgba(56,189,248,.28);border-top:2px solid #06b6d4;background:radial-gradient(circle at 10% 10%,rgba(6,182,212,.12),transparent 42%),linear-gradient(160deg,rgba(15,23,42,.95),rgba(10,15,26,.97))}
.compact .season-svg{max-height:430px;border-color:rgba(56,189,248,.3)}
.compact .inspect-box{background:rgba(15,23,42,.85);border-color:rgba(148,163,184,.26)}
.compact .side-tabs button{background:rgba(15,23,42,.82);border-color:rgba(148,163,184,.26);color:#cbd5e1}
.compact .side-tabs button.active{border-color:#38bdf8;background:linear-gradient(135deg,rgba(14,165,233,.28),rgba(99,102,241,.22));color:#f0f9ff}
.compact .emp-row,.compact .battle-row,.compact .hof-row,.compact .city-rank-row{background:rgba(15,23,42,.8);border-color:rgba(148,163,184,.22)}
.map-stage{display:grid;gap:8px}
.svg-zoom-wrap{position:relative;contain:layout style paint}
.svg-zoom-controls{position:absolute;top:8px;right:8px;z-index:6;display:inline-flex;gap:3px;padding:3px;border-radius:8px;background:rgba(14,11,8,.88);border:1px solid #6b5838}
.svg-zoom-controls button{min-width:28px;height:26px;padding:0 6px;border-radius:6px;border:1px solid #594a33;background:#221b13;color:#f6e4bc;font-size:.74rem;font-weight:800;cursor:pointer}
.svg-zoom-controls button:hover:not(:disabled){border-color:#f0c250;color:#fff6cc}
.svg-zoom-controls button:disabled{opacity:.4;cursor:default}
.season-svg{width:100%;height:auto;max-height:460px;border-radius:11px;border:1px solid #4d412d;background:#0d131a;display:block;touch-action:none}
.season-svg.zoomed{cursor:grab}
.season-svg.zoomed:active{cursor:grabbing}
.compact .season-svg{max-height:360px}
.poly-group{cursor:pointer}
.poly-group:hover polygon{fill-opacity:1;stroke:#fff6c8;stroke-width:1.05}
.emp-row.is-my-empire{border-color:#fde047 !important;background:linear-gradient(135deg,rgba(250,204,21,.22),rgba(15,23,42,.92)) !important;box-shadow:0 0 12px rgba(250,204,21,.22)}
.emp-row.is-dim-empire{opacity:.68}
.emp-row.is-dim-empire:hover{opacity:1}
.map-region-name{fill:#fff8e6;font-size:3.5px;font-weight:800;paint-order:stroke;stroke:#0d0b08;stroke-width:.85px;font-family:Inter,'Segoe UI',Roboto,system-ui,sans-serif;letter-spacing:0}
.map-region-sub{fill:#ffe599;font-size:2.35px;font-weight:700;paint-order:stroke;stroke:#0d0b08;stroke-width:.6px;font-family:Inter,'Segoe UI',Roboto,system-ui,sans-serif;letter-spacing:0}
.map-slot-badge{fill:#fff5b8;font-size:2.8px;font-weight:800;paint-order:stroke;stroke:#241305;stroke-width:.85px;font-family:Inter,'Segoe UI',Roboto,system-ui,sans-serif;letter-spacing:0}

.map-legend{display:flex;gap:12px;flex-wrap:wrap;font-size:.72rem;color:#bfb093}
.map-legend span{display:inline-flex;align-items:center;gap:5px}
.lg-dot{width:11px;height:11px;border-radius:3px;display:inline-block}
.lg-dot.full{background:#4f64b8}
.lg-dot.split{background:linear-gradient(135deg,#4f64b8 50%,#864fc4 50%)}
.lg-dot.war{background:#ffd257}
.lg-dot.ally{background:#66f0a8}

.season-side{display:grid;gap:10px}
.inspect-box{padding:11px 12px;border-radius:10px;background:#16130e;border:1px solid #483d2b;display:grid;gap:8px}
.inspect-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
.inspect-head h3{margin:1px 0 0;font-size:1.02rem;color:#f7e5bc}
.split-tag{padding:3px 8px;border-radius:999px;background:#2f2238;border:1px solid #b57ae6;color:#edd4ff;font-size:.7rem;font-weight:700}
.owner-tag{padding:3px 9px;border-radius:999px;background:color-mix(in srgb,var(--oc) 28%,#18140f);border:1px solid var(--oc);color:#fff2d0;font-size:.72rem;font-weight:700}

.share-bars{display:grid;gap:5px}
.share-row{display:grid;grid-template-columns:10px auto 1fr 34px;align-items:center;gap:6px;font-size:.74rem;color:#e5d8bc}
.sh-dot{width:9px;height:9px;border-radius:50%}
.sh-track{height:6px;border-radius:999px;background:#272119;overflow:hidden}
.sh-fill{height:100%;border-radius:999px}

.empire-scope{display:grid;gap:5px;padding-top:6px;border-top:1px solid #332b1e}
.scope-title{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;font-size:.74rem;color:#d8c9a9}
.city-chips{display:flex;flex-wrap:wrap;gap:4px}
.city-chip{padding:2px 7px;border-radius:6px;background:#221c14;border:1px solid #4d402c;color:#e8d9b9;font-size:.7rem}
.city-chip.conquered{background:#1b2638;border-color:#5b88c9;color:#cfe4ff}
.city-chip em{font-style:normal;color:#93beff}

.neighbors-row{display:grid;gap:4px;padding-top:5px;border-top:1px solid #332b1e}
.neighbors-row small{color:#a89b82;font-size:.71rem}
.nb-pills{display:flex;flex-wrap:wrap;gap:4px}
.nb-btn{padding:3px 7px;border-radius:6px;border:1px solid #594b34;background:#1f1912;color:#ebd8b2;font-size:.7rem;cursor:pointer}
.nb-btn:hover{border-color:#e8bc55;color:#fff4c9}

.side-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.side-tabs.four{grid-template-columns:repeat(4,1fr)}
.side-tabs button{display:inline-flex;justify-content:center;align-items:center;gap:4px;padding:6px 4px;border-radius:8px;border:1px solid #4d402c;background:#18140f;color:#cfc0a3;font-size:.71rem;font-weight:700;cursor:pointer;white-space:nowrap}
.side-tabs button.active{border-color:#ebbf57;background:#342610;color:#fff1ba}

.season-actions{display:flex;gap:6px;flex-wrap:wrap}
.season-admin-bar{padding:10px 12px;border-radius:10px;background:#1b150e;border:1px solid #9c7a38;display:grid;gap:8px}
.sa-group{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.75rem;color:#ecd9b1}
.sa-group label{display:inline-flex;align-items:center;gap:5px;font-weight:700}
.sa-group input,.sa-group select{padding:4px 8px;border-radius:7px;border:1px solid #635235;background:#261e14;color:#fff0c4;font-size:.75rem}
.sa-btn{display:inline-flex;align-items:center;gap:4px;padding:5px 10px;border-radius:7px;border:1px solid #78623d;background:#292014;color:#f5e4bc;font-size:.73rem;font-weight:700;cursor:pointer}
.sa-btn.gold{border-color:#e8bc50;background:#3d2d0f;color:#fff2b3}
.sa-btn.danger{border-color:#b34c42;background:#381613;color:#ffc0b8}
.sa-msg{color:#9cf7bc;font-size:.75rem;font-weight:700}

.cities-rank-wrap{display:grid;gap:6px}
.city-filter-bar{display:grid;grid-template-columns:1fr auto;gap:6px}
.cf-search{display:flex;align-items:center;gap:5px;padding:4px 8px;border-radius:8px;background:#16120d;border:1px solid #4d402c;color:#c9b896}
.cf-search input{width:100%;background:transparent;border:0;outline:0;color:#f6e7c3;font-size:.74rem}
.city-filter-bar select{padding:4px 8px;border-radius:8px;background:#1d1710;border:1px solid #4d402c;color:#f4e3bd;font-size:.73rem}
.side-list.tall{max-height:245px}
.city-rank-row{display:flex;align-items:center;gap:7px;padding:6px 8px;border-radius:8px;background:#16130e;border:1px solid #3c3324;font-size:.74rem;cursor:pointer}
.city-rank-row:hover{border-color:#d4a748}
.cr-lv{margin-left:5px;padding:1px 5px;border-radius:4px;background:#2c2418;border:1px solid #6e5a39;color:#ffe69b;font-size:.66rem}
.cr-conq{margin-left:5px;padding:1px 5px;border-radius:4px;background:#202b40;border:1px solid #5f94d6;color:#cce6ff;font-size:.65rem}
.br-top{width:100%;display:flex;align-items:flex-start;justify-content:space-between;gap:6px}
.mini-del-btn{padding:3px 5px;border-radius:6px;border:1px solid #8c4138;background:#2e1411;color:#ffb4aa;cursor:pointer;flex-shrink:0}
.mini-del-btn:hover{background:#4a1d18}

.side-list{display:grid;gap:6px;max-height:220px;overflow:auto}
.emp-row,.battle-row,.hof-row{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:8px;background:#16130e;border:1px solid #3e3425;font-size:.75rem}
.emp-row{cursor:pointer}
.emp-row:hover{border-color:#d4a748}
.rank-no{color:#e6bc5a;font-weight:800;min-width:22px}
.emp-swatch{width:10px;height:10px;border-radius:3px;flex-shrink:0}
.emp-info b,.battle-row b,.hof-row b{display:block;color:#f3e2bb;font-family:Inter,'Segoe UI',Roboto,system-ui,sans-serif;letter-spacing:0}
.emp-title-line{display:flex !important;flex-wrap:wrap;align-items:center;gap:5px}
.lord-pill{display:inline-flex;align-items:center;gap:4px;padding:1px 6px;border-radius:99px;font-size:.65rem;font-weight:700;background:rgba(56,189,248,.14);border:1px solid rgba(56,189,248,.4);color:#bae6fd}
.lord-pill.online{background:rgba(34,197,94,.16);border-color:rgba(74,222,128,.55);color:#bbf7d0}
.lord-pill.fallen{opacity:.55;text-decoration:line-through}
.lord-pill.bot{background:rgba(148,163,184,.12);border-color:rgba(148,163,184,.3);color:#cbd5e1}
.lord-dot{width:6px;height:6px;border-radius:50%;background:#64748b;display:inline-block}
.lord-dot.on{background:#4ade80;box-shadow:0 0 6px #4ade80}
.emp-info small,.battle-row small,.hof-row small{color:#a89a81;font-size:.7rem;font-family:Inter,'Segoe UI',Roboto,system-ui,sans-serif;letter-spacing:0;font-variant-numeric:tabular-nums}
.battle-row{flex-direction:column;align-items:flex-start;gap:2px}
.empty-note{margin:0;color:#9f927a;font-size:.76rem;line-height:1.45}

@media(max-width:1080px){.season-body{grid-template-columns:1fr}}
</style>
