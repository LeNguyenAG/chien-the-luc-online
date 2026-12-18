import { tr } from '../i18n/runtime.js';

export const provinceMap = [
  { code: 'LUONG_CHAU', get name() { return tr('data.map.prov.LUONG_CHAU.name', "Liangzhou"); }, get short() { return tr('data.map.prov.LUONG_CHAU.short', "LIANG"); }, color: '#c74352', label: [69, 22], points: [[50, 8], [76, 8], [84, 20], [76, 35], [63, 34], [54, 27]] },
  { code: 'TINH_CHAU', get name() { return tr('data.map.prov.TINH_CHAU.name', "Bingzhou"); }, get short() { return tr('data.map.prov.TINH_CHAU.short', "BING"); }, color: '#3d78c5', label: [79, 43], points: [[67, 34], [89, 37], [91, 51], [78, 55], [65, 48]] },
  { code: 'U_CHAU', get name() { return tr('data.map.prov.U_CHAU.name', "Youzhou"); }, get short() { return tr('data.map.prov.U_CHAU.short', "YOU"); }, color: '#258aa5', label: [88, 72], points: [[78, 55], [96, 58], [98, 89], [86, 95], [72, 87], [68, 76]] },
  { code: 'KY_CHAU', get name() { return tr('data.map.prov.KY_CHAU.name', "Jizhou"); }, get short() { return tr('data.map.prov.KY_CHAU.short', "JI"); }, color: '#864fc4', label: [72, 61], points: [[57, 51], [78, 55], [78, 72], [68, 76], [53, 70], [50, 59]] },
  { code: 'THANH_CHAU', get name() { return tr('data.map.prov.THANH_CHAU.name', "Qingzhou"); }, get short() { return tr('data.map.prov.THANH_CHAU.short', "QING"); }, color: '#2f9b73', label: [66, 82], points: [[57, 73], [68, 76], [78, 72], [91, 74], [94, 61], [83, 55], [69, 57]] },
  { code: 'DUYEN_CHAU', get name() { return tr('data.map.prov.DUYEN_CHAU.name', "Yanzhou"); }, get short() { return tr('data.map.prov.DUYEN_CHAU.short', "YAN"); }, color: '#d05a37', label: [58, 66], points: [[47, 57], [57, 51], [69, 57], [70, 68], [57, 73], [48, 67]] },
  { code: 'TU_LE', get name() { return tr('data.map.prov.TU_LE.name', "Sili"); }, get short() { return tr('data.map.prov.TU_LE.short', "SILI"); }, color: '#b23f83', label: [58, 46], points: [[48, 27], [65, 34], [65, 48], [57, 51], [47, 57], [40, 50], [42, 36]] },
  { code: 'DU_CHAU', get name() { return tr('data.map.prov.DU_CHAU.name', "Yuzhou"); }, get short() { return tr('data.map.prov.DU_CHAU.short', "YU"); }, color: '#567f35', label: [47, 60], points: [[36, 48], [47, 57], [48, 67], [42, 72], [34, 65], [32, 54]] },
  { code: 'TU_CHAU', get name() { return tr('data.map.prov.TU_CHAU.name', "Xuzhou"); }, get short() { return tr('data.map.prov.TU_CHAU.short', "XU"); }, color: '#6b5bd2', label: [49, 80], points: [[42, 72], [48, 67], [57, 73], [69, 57], [83, 55], [86, 42], [69, 42], [56, 48]] },
  { code: 'KINH_CHAU', get name() { return tr('data.map.prov.KINH_CHAU.name', "Jingzhou"); }, get short() { return tr('data.map.prov.KINH_CHAU.short', "JING"); }, color: '#bd4e32', label: [34, 52], points: [[22, 36], [36, 32], [48, 27], [42, 36], [40, 50], [36, 48], [32, 54], [22, 61], [16, 48]] },
  { code: 'DUONG_CHAU', get name() { return tr('data.map.prov.DUONG_CHAU.name', "Yangzhou"); }, get short() { return tr('data.map.prov.DUONG_CHAU.short', "YANG"); }, color: '#2d9a91', label: [29, 75], points: [[14, 62], [22, 61], [32, 54], [34, 65], [42, 72], [56, 48], [69, 42], [75, 29], [64, 20], [45, 19], [31, 25]] },
  { code: 'ICH_CHAU', get name() { return tr('data.map.prov.ICH_CHAU.name', "Yizhou"); }, get short() { return tr('data.map.prov.ICH_CHAU.short', "YI"); }, color: '#a84464', label: [31, 24], points: [[14, 11], [42, 10], [45, 19], [31, 25], [22, 36], [16, 48], [8, 42], [6, 24]] },
  { code: 'GIAO_CHAU', get name() { return tr('data.map.prov.GIAO_CHAU.name', "Jiaozhou"); }, get short() { return tr('data.map.prov.GIAO_CHAU.short', "JIAO"); }, color: '#3477a8', label: [9, 56], points: [[2, 34], [14, 11], [42, 10], [45, 19], [64, 20], [70, 10], [63, 3], [40, 1], [22, 5]] },
];

export const outerTerritories = [
  { code: 'TAY_VUC', get name() { return tr('data.map.outer.TAY_VUC.name', "Western Regions"); }, get subtitle() { return tr('data.map.outer.TAY_VUC.subtitle', "Silk Road oasis route"); }, color: '#a33f55', label: [60, 1], points: [[35, -12], [82, -12], [86, 6], [76, 8], [50, 8], [42, 2]] },
  { code: 'KHUONG', get name() { return tr('data.map.outer.KHUONG.name', "Qiang"); }, get subtitle() { return tr('data.map.outer.KHUONG.subtitle', "Western Qiang tribes"); }, color: '#4f64b8', label: [42, 4], points: [[19, -7], [50, -5], [50, 8], [42, 16], [25, 12]] },
  { code: 'HUNG_NO', get name() { return tr('data.map.outer.HUNG_NO.name', "Xiongnu"); }, get subtitle() { return tr('data.map.outer.HUNG_NO.subtitle', "Northern steppe"); }, color: '#287f64', label: [96, 43], points: [[89, 23], [108, 25], [108, 57], [91, 51], [89, 37]] },
  { code: 'TIEN_TI', get name() { return tr('data.map.outer.TIEN_TI.name', "Xianbei"); }, get subtitle() { return tr('data.map.outer.TIEN_TI.subtitle', "Steppe confederacy"); }, color: '#8f45ad', label: [103, 68], points: [[91, 51], [108, 57], [108, 83], [98, 89], [86, 95], [86, 82]] },
  { code: 'O_HOAN', get name() { return tr('data.map.outer.O_HOAN.name', "Wuhuan"); }, get subtitle() { return tr('data.map.outer.O_HOAN.subtitle', "Northern cavalry"); }, color: '#c14d38', label: [99, 93], points: [[86, 82], [86, 95], [98, 89], [108, 88], [108, 108], [84, 108]] },
  { code: 'CAO_CAU_LY', get name() { return tr('data.map.outer.CAO_CAU_LY.name', "Goguryeo"); }, get subtitle() { return tr('data.map.outer.CAO_CAU_LY.subtitle', "Liaodong frontier"); }, color: '#257eaa', label: [81, 104], points: [[58, 98], [86, 95], [84, 108], [61, 108]] },
  { code: 'SON_VIET', get name() { return tr('data.map.outer.SON_VIET.name', "Shanyue"); }, get subtitle() { return tr('data.map.outer.SON_VIET.subtitle', "Jiangdong highlands"); }, color: '#3a8b48', label: [27, 101], points: [[8, 89], [29, 75], [42, 78], [47, 96], [35, 108], [9, 108]] },
  { code: 'NAM_MAN', get name() { return tr('data.map.outer.NAM_MAN.name', "Nanman"); }, get subtitle() { return tr('data.map.outer.NAM_MAN.subtitle', "Southwestern tribes"); }, color: '#a13f78', label: [5, 18], points: [[-8, 1], [22, 5], [14, 11], [6, 24], [-8, 30]] },
  { code: 'LAM_AP', get name() { return tr('data.map.outer.LAM_AP.name', "Linyi"); }, get subtitle() { return tr('data.map.outer.LAM_AP.subtitle', "Southern coast"); }, color: '#5963c4', label: [-5, 58], points: [[-8, 30], [22, 5], [40, 1], [63, 3], [65, -8], [20, -8]] },
];

export const rivers = [
  { get name() { return tr('data.map.river.0', "Yellow River"); }, points: [[44, 19], [50, 25], [58, 35], [63, 47], [61, 58], [70, 63], [78, 72], [86, 79]], color: '#657f82' },
  { get name() { return tr('data.map.river.1', "Yangtze River"); }, points: [[20, 29], [29, 33], [38, 37], [49, 38], [57, 34], [67, 31], [78, 29], [91, 24]], color: '#506f76' },
  { get name() { return tr('data.map.river.2', "Han River"); }, points: [[34, 45], [39, 43], [44, 39], [49, 38]], color: '#71888a' },
  { get name() { return tr('data.map.river.3', "Huai River"); }, points: [[48, 54], [58, 50], [69, 47], [78, 51]], color: '#788c8b' },
  { get name() { return tr('data.map.river.4', "Wei River"); }, points: [[30, 59], [36, 58], [44, 56], [53, 57]], color: '#7d8e8b' },
];

export const mountainRanges = [
  { get name() { return tr('data.map.mtn.0', "Mt. Qi"); }, at: [31, 50], rotate: -12, scale: .9 },
  { get name() { return tr('data.map.mtn.1', "Qinling"); }, at: [43, 47], rotate: 5, scale: 1.25 },
  { get name() { return tr('data.map.mtn.2', "Bashu Peaks"); }, at: [19, 29], rotate: -10, scale: 1.45 },
  { get name() { return tr('data.map.mtn.3', "Daba Mountains"); }, at: [31, 39], rotate: 8, scale: 1.05 },
  { get name() { return tr('data.map.mtn.4', "Taihang Mountains"); }, at: [67, 72], rotate: 74, scale: 1.2 },
  { get name() { return tr('data.map.mtn.5', "Nanling"); }, at: [39, 12], rotate: -4, scale: 1.55 },
];

export const terrainZones = [
  { type: 'SA_MAC', get name() { return tr('data.map.zone.SA_MAC', "Hexi Desert"); }, points: [[42, -11], [82, -11], [80, 8], [57, 10], [45, 4]] },
  { type: 'DONG_BANG', get name() { return tr('data.map.zone.DONG_BANG', "North China Plain"); }, points: [[48, 50], [67, 45], [91, 53], [95, 81], [72, 88], [52, 70]] },
  { type: 'RUNG', get name() { return tr('data.map.zone.RUNG', "Jing–Jiao Forests"); }, points: [[8, 10], [35, 6], [47, 20], [36, 31], [19, 38], [5, 27]] },
  { type: 'DOI', get name() { return tr('data.map.zone.DOI', "Jiangdong Hills"); }, points: [[56, 17], [82, 12], [91, 29], [75, 38], [61, 32]] },
];

export const lakes = [
  { get name() { return tr('data.map.lake.0', "Dongting Lake"); }, x: 52, y: 27, rx: 4.4, ry: 2.1 },
  { get name() { return tr('data.map.lake.1', "Poyang Lake"); }, x: 65, y: 27, rx: 3.4, ry: 1.65 },
  { get name() { return tr('data.map.lake.2', "Chao Lake"); }, x: 72, y: 35, rx: 2.2, ry: 1.1 },
];

export const forestClusters = [
  { x: 14, y: 23, scale: 1.1 }, { x: 22, y: 17, scale: .85 }, { x: 31, y: 18, scale: 1.05 },
  { x: 44, y: 20, scale: .8 }, { x: 59, y: 17, scale: .9 }, { x: 76, y: 18, scale: 1.1 },
  { x: 84, y: 24, scale: .8 }, { x: 26, y: 35, scale: .8 },
];

export const hillClusters = [
  { x: 60, y: 24 }, { x: 68, y: 21 }, { x: 76, y: 25 }, { x: 24, y: 44 }, { x: 37, y: 32 },
];

export const desertDunes = [
  { x: 53, y: 0 }, { x: 63, y: 2 }, { x: 73, y: -2 }, { x: 44, y: 5 },
];

export const historicalRoads = [
  { get name() { return tr('data.map.road.0', "Guanzhong–Luoyang"); }, points: [[35, 60], [44, 59], [55, 58]] },
  { get name() { return tr('data.map.road.1', "Jing–Xiang Highway"); }, points: [[49, 38], [48, 52], [55, 58]] },
  { get name() { return tr('data.map.road.2', "Shu Road"); }, points: [[20, 35], [27, 42], [35, 45], [35, 60]] },
  { get name() { return tr('data.map.road.3', "Jiangdong Waterway"); }, points: [[49, 38], [67, 30], [79, 29]] },
];

export const strategicPasses = [
  { get name() { return tr('data.map.pass.0.name', "Hangu Pass"); }, x: 43, y: 57, get note() { return tr('data.map.pass.0.note', "Eastern gateway to Guanzhong"); } },
  { get name() { return tr('data.map.pass.1.name', "Tong Pass"); }, x: 39, y: 59, get note() { return tr('data.map.pass.1.note', "Chokepoint between Chang'an and Luoyang"); } },
  { get name() { return tr('data.map.pass.2.name', "Hulao Pass"); }, x: 58, y: 56, get note() { return tr('data.map.pass.2.note', "Mighty fortress east of Luoyang"); } },
  { get name() { return tr('data.map.pass.3.name', "Wu Pass"); }, x: 40, y: 49, get note() { return tr('data.map.pass.3.note', "Southern approach to Guanzhong"); } },
  { get name() { return tr('data.map.pass.4.name', "San Pass"); }, x: 31, y: 53, get note() { return tr('data.map.pass.4.note', "Gateway into Hanzhong"); } },
  { get name() { return tr('data.map.pass.5.name', "Yangping Pass"); }, x: 31, y: 44, get note() { return tr('data.map.pass.5.note', "Western gate of Hanzhong"); } },
  { get name() { return tr('data.map.pass.6.name', "Sword Gate"); }, x: 23, y: 42, get note() { return tr('data.map.pass.6.note', "Treacherous pass into Shu"); } },
  { get name() { return tr('data.map.pass.7.name', "Yiling"); }, x: 61, y: 31, get note() { return tr('data.map.pass.7.note', "Yangtze gateway into Jingzhou"); } },
];

// Chia toàn bộ bản đồ theo miền gần nhất quanh tâm nhãn. Các cạnh được dùng chung
// tuyệt đối giữa hai vùng, nên không thể còn phần U Châu/Ký Châu (hay vùng khác)
// chồng lên nhau như các đa giác vẽ tay trước đây.
function clipHalfPlane(polygon, site, other) {
  const a = other[0] - site[0];
  const b = other[1] - site[1];
  const c = (other[0] ** 2 + other[1] ** 2 - site[0] ** 2 - site[1] ** 2) / 2;
  const inside = ([x, y]) => a * x + b * y <= c + 1e-7;
  const intersection = (start, end) => {
    const dx = end[0] - start[0]; const dy = end[1] - start[1];
    const denominator = a * dx + b * dy;
    const t = Math.abs(denominator) < 1e-9 ? 0 : (c - a * start[0] - b * start[1]) / denominator;
    return [start[0] + dx * t, start[1] + dy * t];
  };
  const result = [];
  for (let index = 0; index < polygon.length; index += 1) {
    const start = polygon[index]; const end = polygon[(index + 1) % polygon.length];
    if (inside(start) && inside(end)) result.push(end);
    else if (inside(start) && !inside(end)) result.push(intersection(start, end));
    else if (!inside(start) && inside(end)) result.push(intersection(start, end), end);
  }
  return result;
}

function territoryCell(region, regions) {
  return regions.reduce((polygon, other) => other === region || !polygon.length ? polygon : clipHalfPlane(polygon, region.label, other.label), [[-8, -12], [108, -12], [108, 108], [-8, 108]]);
}

function toSvgPoints(points = []) {
  return points.map(([x, y]) => `${x},${100 - Number(y)}`).join(' ');
}

function toSvgPath(points = []) {
  return points.map(([x, y], index) => `${index ? 'L' : 'M'} ${x} ${100 - Number(y)}`).join(' ');
}

export function buildInfluenceCells(items) {
  const sites = items.map((item) => ({ ...item, label: [Number(item.toaDoX), Number(item.toaDoY)] }));
  return sites.map((site) => {
    const points = territoryCell(site, sites);
    return { ...site, points, pointsAttr: toSvgPoints(points) };
  });
}

const territoryRegions = [...provinceMap, ...outerTerritories];
for (const region of territoryRegions) {
  region.points = territoryCell(region, territoryRegions);
  region.pointsAttr = toSvgPoints(region.points);
}
for (const road of historicalRoads) road.pathAttr = toSvgPath(road.points);
for (const river of rivers) {
  river.pathAttr = toSvgPath(river.points);
  const mid = river.points[Math.floor(river.points.length / 2)];
  river.midX = mid[0];
  river.midY = 100 - Number(mid[1]) - 1.2;
}

export const provinceOptions = [...provinceMap, ...outerTerritories].map((p) => ({ code: p.code, get name() { return p.name; }, color: p.color }));

export const provinceByCode = Object.fromEntries([...provinceMap, ...outerTerritories].map((province) => [province.code, province]));
