export const CONTROL_STORAGE_KEY = 'tts_conquest_controls_v1';

export const CONTROL_ACTIONS = Object.freeze([
  { id: 'selectSend', label: 'Chọn thành / Xuất quân', category: 'COMBAT', hint: 'Chọn thành nguồn rồi kích hoạt lên thành đích (Chuột trái hỗ trợ cả Bấm & Kéo-Thả)' },
  { id: 'ratioUp', label: 'Tăng % quân xuất', category: 'COMBAT', hint: '25% → 50% → 75% → 100%' },
  { id: 'ratioDown', label: 'Giảm % quân xuất', category: 'COMBAT', hint: '100% → 75% → 50% → 25%' },
  { id: 'deployGeneral', label: 'Điều Tướng trấn thủ', category: 'TACTIC', hint: 'Điều 1 Võ Tướng rảnh vào thành đang trỏ' },
  { id: 'massRally', label: 'Dồn quân Tổng Lực', category: 'TACTIC', hint: 'Xuất quân đồng loạt từ mọi thành kề vào thành đang trỏ' },
  { id: 'useItem', label: 'Dùng Vật Phẩm', category: 'TACTIC', hint: 'Kích hoạt 🚧 Cự Mã / 🔥 Hỏa Công / 📯 Thần Tốc' },
  { id: 'buildRoad', label: '🛤️ Mở Đường Mới', category: 'ENG', hint: 'Cử công binh mở Sạn Đạo nối 2 thành' },
  { id: 'buildCamp', label: '🏕️ Lập Doanh Trại Tạm', category: 'ENG', hint: 'Dựng căn cứ dã chiến 95s có Cung Thủ tầm gần' },
  { id: 'buildCannon', label: '💣 Đặt Pháo Mai Phục', category: 'ENG', hint: 'Đặt ụ Pháo ẩn bên tuyến quan đạo bắn nổ lan tầm xa (330px)' },
  { id: 'deployAmbush', label: '🥷 Cử Quân Mai Phục', category: 'TACTIC', hint: 'Cử đạo quân ẩn nấp giữa đường để tập kích (+35% ST) hoặc chặn đường lui' },
  { id: 'up', label: 'Di chuyển trỏ: Lên', category: 'MOVE', hint: 'Chỉ cần cho bàn phím (chế độ Chuột tự trỏ theo con trỏ chuột)' },
  { id: 'down', label: 'Di chuyển trỏ: Xuống', category: 'MOVE', hint: 'Chỉ cần cho bàn phím' },
  { id: 'left', label: 'Di chuyển trỏ: Trái', category: 'MOVE', hint: 'Chỉ cần cho bàn phím' },
  { id: 'right', label: 'Di chuyển trỏ: Phải', category: 'MOVE', hint: 'Chỉ cần cho bàn phím' },
]);

export const CONTROL_PRESETS = Object.freeze({
  LEFT_KB: {
    id: 'LEFT_KB',
    name: 'Bàn Phím Trái (WASD)',
    short: '⌨️ Trái (WASD)',
    icon: '⌨️',
    usesMouseAim: false,
    summary: 'WASD di chuyển · F/Space xuất quân · Q/E chỉnh % · R tướng · G tổng lực · T vật phẩm · C đường · V trại',
    bindings: {
      up: 'KeyW',
      down: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      selectSend: 'Space',
      ratioDown: 'KeyQ',
      ratioUp: 'KeyE',
      deployGeneral: 'KeyR',
      massRally: 'KeyG',
      useItem: 'KeyT',
      buildRoad: 'KeyC',
      buildCamp: 'KeyV',
      buildCannon: 'KeyB',
      deployAmbush: 'KeyX',
    },
    altBindings: {
      selectSend: ['KeyF'],
    },
  },
  RIGHT_KB: {
    id: 'RIGHT_KB',
    name: 'Bàn Phím Phải (Mũi Tên + Num)',
    short: '⌨️ Phải (↑↓←→)',
    icon: '🔢',
    usesMouseAim: false,
    summary: '↑↓←→ di chuyển · Num0/Enter xuất quân · Num7/9 chỉnh % · Num5 tướng · Num6 tổng lực · Num8 vật phẩm · Num1 đường · Num3 trại',
    bindings: {
      up: 'ArrowUp',
      down: 'ArrowDown',
      left: 'ArrowLeft',
      right: 'ArrowRight',
      selectSend: 'Numpad0',
      ratioDown: 'Numpad7',
      ratioUp: 'Numpad9',
      deployGeneral: 'Numpad5',
      massRally: 'Numpad6',
      useItem: 'Numpad8',
      buildRoad: 'Numpad1',
      buildCamp: 'Numpad3',
      buildCannon: 'Numpad2',
      deployAmbush: 'Numpad4',
    },
    altBindings: {
      selectSend: ['Enter', 'NumpadEnter', 'NumpadDecimal', 'Insert', 'Slash'],
      ratioDown: ['Home', 'BracketLeft'],
      ratioUp: ['PageUp', 'BracketRight'],
      deployGeneral: ['Numpad4', 'ShiftRight'],
      massRally: ['NumpadAdd'],
      useItem: ['NumpadSubtract'],
      buildRoad: ['NumpadDivide'],
      buildCamp: ['NumpadMultiply'],
    },
  },
  MOUSE: {
    id: 'MOUSE',
    name: 'Chuột Toàn Năng (Di chuột + Scroll + 2 Nút Hông)',
    short: '🖱️ Bàn Chuột',
    icon: '🖱️',
    usesMouseAim: true,
    summary: 'Di chuột trỏ thành · Trái kéo/bấm xuất quân · Phải điều Tướng · Giữa Tổng Lực · Cuộn Lên/Xuống chỉnh % · Hông Trên Vật Phẩm · Hông Dưới Mở Đường!',
    bindings: {
      up: '',
      down: '',
      left: '',
      right: '',
      selectSend: 'Mouse0',
      ratioUp: 'WheelUp',
      ratioDown: 'WheelDown',
      deployGeneral: 'Mouse2',
      massRally: 'Mouse1',
      useItem: 'Mouse4',
      buildRoad: 'Mouse3',
      buildCamp: 'KeyV',
      buildCannon: 'KeyB',
      deployAmbush: 'KeyX',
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
  if (!code) return 'Chưa gán';
  const map = {
    Mouse0: '🖱️ Chuột Trái',
    Mouse1: '🖱️ Chuột Giữa',
    Mouse2: '🖱️ Chuột Phải',
    Mouse3: '🖱️ Hông Dưới (Back)',
    Mouse4: '🖱️ Hông Trên (Fwd)',
    WheelUp: '🖱️ Cuộn Lên',
    WheelDown: '🖱️ Cuộn Xuống',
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
        out[fid] = {
          preset: parsed[fid].preset || base.preset,
          usesMouseAim: typeof parsed[fid].usesMouseAim === 'boolean' ? parsed[fid].usesMouseAim : base.usesMouseAim,
          bindings: { ...base.bindings, ...parsed[fid].bindings },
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
