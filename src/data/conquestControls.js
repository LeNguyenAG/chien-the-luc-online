import { tr } from '../i18n/runtime.js';

export const CONTROL_STORAGE_KEY = 'tts_conquest_controls_v1';

export const CONTROL_ACTIONS = Object.freeze([
  { id: 'selectSend', get label() { return tr('ctrl.a.selectSend', 'Select City / March'); }, category: 'COMBAT', get hint() { return tr('ctrl.h.selectSend', 'Select source city then target city'); } },
  { id: 'ratioUp', get label() { return tr('ctrl.a.ratioUp', 'Increase March %'); }, category: 'COMBAT', hint: '25% → 50% → 75% → 100%' },
  { id: 'ratioDown', get label() { return tr('ctrl.a.ratioDown', 'Decrease March %'); }, category: 'COMBAT', hint: '100% → 75% → 50% → 25%' },
  { id: 'massRally', get label() { return tr('ctrl.a.massRally', 'All-Out Rally'); }, category: 'TACTIC', get hint() { return tr('ctrl.h.massRally', 'March from all adjacent cities'); } },
  { id: 'useItem', get label() { return tr('ctrl.a.useItem', 'Use Item'); }, category: 'TACTIC', get hint() { return tr('ctrl.h.useItem', 'Activate tactical item (Barricade / Fire / Ram / Rations...)'); } },
  { id: 'toggleItemsBag', get label() { return tr('ctrl.a.toggleItemsBag', '🎒 Kho Vật Phẩm & Hướng Dẫn'); }, category: 'TACTIC', get hint() { return tr('ctrl.h.toggleItemsBag', 'Mở túi vật phẩm để xem hướng dẫn & chọn món cần dùng'); } },
  { id: 'buildRoad', get label() { return tr('ctrl.a.buildRoad', '🛤️ Build Road'); }, category: 'ENG', get hint() { return tr('ctrl.h.buildRoad', 'Open a road linking 2 cities'); } },
  { id: 'buildCamp', get label() { return tr('ctrl.a.buildCamp', '🏕️ Build Temp Camp'); }, category: 'ENG', get hint() { return tr('ctrl.h.buildCamp', 'Build a 95s field camp'); } },
  { id: 'buildCannon', get label() { return tr('ctrl.a.buildCannon', '💣 Place Ambush Cannon'); }, category: 'ENG', get hint() { return tr('ctrl.h.buildCannon', 'Hide a splash cannon along a road'); } },
  { id: 'buildTower', get label() { return tr('ctrl.a.buildTower', '🏹 Xây Tháp Cung Thủ'); }, category: 'ENG', get hint() { return tr('ctrl.h.buildTower', 'Dựng Vọng Lâu Cung Thủ ở bất kỳ điểm nào dọc đường có thành mình'); } },
  { id: 'deployAmbush', get label() { return tr('ctrl.a.deployAmbush', '🥷 Deploy Ambush'); }, category: 'TACTIC', get hint() { return tr('ctrl.h.deployAmbush', 'Hide troops mid-road to ambush'); } },
  { id: 'supplyGrain', get label() { return tr('ctrl.a.supplyGrain', '🌾 Vận Lương'); }, category: 'LOGISTICS', get hint() { return tr('ctrl.h.supplyGrain', 'Chọn thành đích để gửi xe chở lương từ thành đang trỏ'); } },
  { id: 'requestSupply', get label() { return tr('ctrl.a.requestSupply', '📢 Kêu Gọi Vận Lương'); }, category: 'LOGISTICS', get hint() { return tr('ctrl.h.requestSupply', 'Mở bảng gọi lương khẩn cấp về thành đang trỏ'); } },
  { id: 'upgradeCity', get label() { return tr('ctrl.a.upgradeCity', '⬆️ Nâng Cấp Thành / Kho'); }, category: 'LOGISTICS', get hint() { return tr('ctrl.h.upgradeCity', 'Dùng lương địa phương nâng cấp thành đang trỏ'); } },
  { id: 'toggleRecruit', get label() { return tr('ctrl.a.toggleRecruit', '⏸️ Bật/Tắt Tuyển Quân Thành'); }, category: 'LOGISTICS', get hint() { return tr('ctrl.h.toggleRecruit', 'Đổi chế độ Auto / Bật / Tắt tuyển quân tại thành đang trỏ'); } },
  { id: 'demobilize', get label() { return tr('ctrl.a.demobilize', '👥 Đồn Điền / Giải Ngũ'); }, category: 'LOGISTICS', get hint() { return tr('ctrl.h.demobilize', 'Giải ngũ lính dư thành dân để tăng sản lượng lương'); } },
  { id: 'toggleAutoRear', get label() { return tr('ctrl.a.toggleAutoRear', '🛡️ Auto Hậu Phương'); }, category: 'LOGISTICS', get hint() { return tr('ctrl.h.toggleAutoRear', 'Bật/tắt tự khóa tuyển quân ở thành cách tiền tuyến ≥ 3 thành'); } },
  { id: 'up', get label() { return tr('ctrl.a.up', 'Move Cursor: Up'); }, category: 'MOVE', get hint() { return tr('ctrl.h.moveKb', 'Keyboard only'); } },
  { id: 'down', get label() { return tr('ctrl.a.down', 'Move Cursor: Down'); }, category: 'MOVE', get hint() { return tr('ctrl.h.kbOnly', 'Keyboard only'); } },
  { id: 'left', get label() { return tr('ctrl.a.left', 'Move Cursor: Left'); }, category: 'MOVE', get hint() { return tr('ctrl.h.kbOnly', 'Keyboard only'); } },
  { id: 'right', get label() { return tr('ctrl.a.right', 'Move Cursor: Right'); }, category: 'MOVE', get hint() { return tr('ctrl.h.kbOnly', 'Keyboard only'); } },
]);

export const CONTROL_PRESETS = Object.freeze({
  LEFT_KB: {
    id: 'LEFT_KB',
    get name() { return tr('ctrl.p.wasdName', 'Left Keyboard (WASD)'); },
    get short() { return tr('ctrl.p.wasdShort', '⌨️ Left (WASD)'); },
    icon: '⌨️',
    usesMouseAim: false,
    get summary() { return tr('ctrl.p.wasdSum', 'WASD move · F/Space march'); },
    bindings: {
      up: 'KeyW',
      down: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      selectSend: 'Space',
      ratioDown: 'KeyQ',
      ratioUp: 'KeyE',
      massRally: 'KeyG',
      useItem: 'KeyT',
      toggleItemsBag: 'KeyI',
      buildRoad: 'KeyC',
      buildCamp: 'KeyV',
      buildCannon: 'KeyB',
      buildTower: 'KeyN',
      deployAmbush: 'KeyX',
      supplyGrain: 'KeyR',
      requestSupply: 'KeyU',
      upgradeCity: 'KeyY',
      toggleRecruit: 'KeyH',
      demobilize: 'KeyJ',
      toggleAutoRear: 'KeyK',
    },
    altBindings: {
      selectSend: ['KeyF'],
    },
  },
  RIGHT_KB: {
    id: 'RIGHT_KB',
    get name() { return tr('ctrl.p.arrowName', 'Right Keyboard (Arrows + Num)'); },
    get short() { return tr('ctrl.p.arrowShort', '⌨️ Right (↑↓←→)'); },
    icon: '🔢',
    usesMouseAim: false,
    get summary() { return tr('ctrl.p.arrowSum', 'Arrows move · Num0/Enter march'); },
    bindings: {
      up: 'ArrowUp',
      down: 'ArrowDown',
      left: 'ArrowLeft',
      right: 'ArrowRight',
      selectSend: 'Numpad0',
      ratioDown: 'Numpad7',
      ratioUp: 'Numpad9',
      massRally: 'Numpad6',
      useItem: 'Numpad8',
      toggleItemsBag: 'KeyI',
      buildRoad: 'Numpad1',
      buildCamp: 'Numpad3',
      buildCannon: 'Numpad2',
      buildTower: 'KeyN',
      deployAmbush: 'Numpad4',
      supplyGrain: 'Numpad5',
      requestSupply: 'KeyU',
      upgradeCity: 'KeyY',
      toggleRecruit: 'KeyH',
      demobilize: 'KeyJ',
      toggleAutoRear: 'KeyK',
    },
    altBindings: {
      selectSend: ['Enter', 'NumpadEnter', 'NumpadDecimal', 'Insert', 'Slash'],
      ratioDown: ['Home', 'BracketLeft'],
      ratioUp: ['PageUp', 'BracketRight'],
      massRally: ['NumpadAdd'],
      useItem: ['NumpadSubtract'],
      buildRoad: ['NumpadDivide'],
      buildCamp: ['NumpadMultiply'],
    },
  },
  MOUSE: {
    id: 'MOUSE',
    get name() { return tr('ctrl.p.mouseName', 'Full Mouse'); },
    get short() { return tr('ctrl.p.mouseShort', '🖱️ Mouse'); },
    icon: '🖱️',
    usesMouseAim: true,
    get summary() { return tr('ctrl.p.mouseSum', 'Hover aim · Left click/drag march'); },
    bindings: {
      up: '',
      down: '',
      left: '',
      right: '',
      selectSend: 'Mouse0',
      ratioUp: 'WheelUp',
      ratioDown: 'WheelDown',
      massRally: 'Mouse1',
      useItem: 'Mouse4',
      toggleItemsBag: 'KeyI',
      buildRoad: 'Mouse3',
      buildCamp: 'KeyV',
      buildCannon: 'KeyB',
      buildTower: 'KeyN',
      deployAmbush: 'KeyX',
      supplyGrain: 'KeyR',
      requestSupply: 'KeyU',
      upgradeCity: 'KeyY',
      toggleRecruit: 'KeyH',
      demobilize: 'KeyJ',
      toggleAutoRear: 'KeyK',
    },
    altBindings: {},
  },
});

export function createDefaultControlProfiles() {
  return {
    F1: {
      preset: 'MOUSE',
      usesMouseAim: true,
      bindings: { ...CONTROL_PRESETS.MOUSE.bindings },
    },
    F2: {
      preset: 'RIGHT_KB',
      usesMouseAim: false,
      bindings: { ...CONTROL_PRESETS.RIGHT_KB.bindings },
    },
  };
}

export function applyPresetToProfile(presetId) {
  const preset = CONTROL_PRESETS[presetId] || CONTROL_PRESETS.LEFT_KB;
  return {
    preset: preset.id,
    usesMouseAim: Boolean(preset.usesMouseAim),
    bindings: { ...preset.bindings },
  };
}

export function isMouseBinding(code) {
  return typeof code === 'string' && (code.startsWith('Mouse') || code.startsWith('Wheel'));
}

export function formatBindingLabel(code) {
  if (!code) return tr('ctrl.k.unbound', 'Unbound');
  const map = {
    Mouse0: tr('ctrl.k.m0', '🖱️ Left Click'),
    Mouse1: tr('ctrl.k.m1', '🖱️ Middle Click'),
    Mouse2: tr('ctrl.k.m2', '🖱️ Right Click'),
    Mouse3: tr('ctrl.k.m3', '🖱️ Side Back'),
    Mouse4: tr('ctrl.k.m4', '🖱️ Side Forward'),
    WheelUp: tr('ctrl.k.wu', '🖱️ Scroll Up'),
    WheelDown: tr('ctrl.k.wd', '🖱️ Scroll Down'),
    Space: 'Space',
    Enter: 'Enter',
    NumpadEnter: 'NumEnter',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    NumpadAdd: 'Num+',
    NumpadSubtract: 'Num-',
    NumpadMultiply: 'Num*',
    NumpadDivide: 'Num/',
    NumpadDecimal: 'Num.',
    BracketLeft: '[',
    BracketRight: ']',
    Slash: '/',
    ShiftLeft: 'L-Shift',
    ShiftRight: 'R-Shift',
    ControlLeft: 'L-Ctrl',
    ControlRight: 'R-Ctrl',
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num${code.slice(6)}`;
  return code;
}

export function loadControlProfiles(controlMode = 'PVE_1P') {
  const defaults = createDefaultControlProfiles();
  // Nếu chơi 2P mà chưa từng lưu config, mặc định P1 dùng Bàn Phím Trái (WASD) & P2 dùng Bàn Phím Phải (↑↓←→)
  if (controlMode === 'PVP_2P') {
    defaults.F1 = applyPresetToProfile('LEFT_KB');
    defaults.F2 = applyPresetToProfile('RIGHT_KB');
  }
  try {
    const raw = localStorage.getItem(CONTROL_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const out = { ...defaults };
    for (const fid of ['F1', 'F2']) {
      if (parsed?.[fid]?.bindings) {
        const base = applyPresetToProfile(parsed[fid].preset || defaults[fid].preset);
        const mergedBindings = { ...base.bindings, ...parsed[fid].bindings };
        delete mergedBindings.deployGeneral; // Xóa phím điều tướng cơ chế cũ
        out[fid] = {
          preset: parsed[fid].preset || base.preset,
          usesMouseAim: typeof parsed[fid].usesMouseAim === 'boolean' ? parsed[fid].usesMouseAim : base.usesMouseAim,
          bindings: mergedBindings,
        };
      }
    }
    return out;
  } catch {
    return defaults;
  }
}

export function saveControlProfiles(profiles) {
  try {
    localStorage.setItem(CONTROL_STORAGE_KEY, JSON.stringify(profiles));
  } catch { /* ignore */ }
}

/**
 * Tìm thao tác khớp với mã đầu vào (phím vật lý e.code, nút chuột Mouse0..4, hoặc WheelUp/WheelDown) cho 1 người chơi.
 */
export function resolveActionForInput(profile, inputCode) {
  if (!profile || !inputCode) return null;
  const bindings = profile.bindings || {};
  for (const [actionId, boundCode] of Object.entries(bindings)) {
    if (boundCode && boundCode === inputCode) return actionId;
  }
  // Hỗ trợ thêm phím phụ của preset nếu người chơi chưa đổi khỏi preset gốc
  const preset = CONTROL_PRESETS[profile.preset];
  if (preset?.altBindings) {
    for (const [actionId, altList] of Object.entries(preset.altBindings)) {
      if (bindings[actionId] === preset.bindings[actionId] && altList.includes(inputCode)) {
        return actionId;
      }
    }
  }
  return null;
}

/**
 * Gán nút mới cho 1 thao tác của player: tự động xóa trùng nút ở thao tác khác trong cùng hồ sơ player đó.
 */
export function rebindProfileAction(profile, actionId, newInputCode) {
  const nextBindings = { ...(profile?.bindings || {}) };
  for (const [k, v] of Object.entries(nextBindings)) {
    if (k !== actionId && v === newInputCode) nextBindings[k] = '';
  }
  nextBindings[actionId] = newInputCode;
  const hasAnyMouse = Object.values(nextBindings).some((v) => isMouseBinding(v));
  return {
    ...profile,
    preset: 'CUSTOM',
    usesMouseAim: Boolean(profile?.usesMouseAim || hasAnyMouse),
    bindings: nextBindings,
  };
}

export function collectAllBoundKeys(profiles, activeFids = ['F1']) {
  const set = new Set();
  for (const fid of activeFids) {
    const p = profiles?.[fid];
    if (!p) continue;
    for (const code of Object.values(p.bindings || {})) {
      if (code && !isMouseBinding(code)) set.add(code);
    }
    const preset = CONTROL_PRESETS[p.preset];
    if (preset?.altBindings) {
      for (const [actionId, altList] of Object.entries(preset.altBindings)) {
        if (p.bindings?.[actionId] === preset.bindings[actionId]) {
          for (const alt of altList) set.add(alt);
        }
      }
    }
  }
  return set;
}
