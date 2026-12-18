<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { Gamepad2, Keyboard, Mouse, RotateCcw, X } from '@lucide/vue';
import LanguageSwitcher from './LanguageSwitcher.vue';
import {
  CONTROL_ACTIONS,
  CONTROL_PRESETS,
  applyPresetToProfile,
  formatBindingLabel,
  rebindProfileAction,
} from '../data/conquestControls.js';

const props = defineProps({
  profiles: { type: Object, required: true },
  showP2: { type: Boolean, default: false },
});

const emit = defineEmits(['update', 'close']);

const activePlayer = ref('F1');
const listeningAction = ref(null); // actionId đang chờ người chơi bấm phím hoặc nút chuột

const currentProfile = computed(() => props.profiles[activePlayer.value] || applyPresetToProfile('MOUSE'));
const presetList = Object.values(CONTROL_PRESETS);

function cloneProfiles() {
  return {
    F1: {
      ...props.profiles.F1,
      bindings: { ...(props.profiles.F1?.bindings || {}) },
    },
    F2: {
      ...props.profiles.F2,
      bindings: { ...(props.profiles.F2?.bindings || {}) },
    },
  };
}

function selectPreset(presetId) {
  listeningAction.value = null;
  const next = cloneProfiles();
  next[activePlayer.value] = applyPresetToProfile(presetId);
  emit('update', next);
}

function toggleMouseAim() {
  const next = cloneProfiles();
  next[activePlayer.value].usesMouseAim = !next[activePlayer.value].usesMouseAim;
  next[activePlayer.value].preset = 'CUSTOM';
  emit('update', next);
}

function clearActionBinding(actionId) {
  listeningAction.value = null;
  const next = cloneProfiles();
  next[activePlayer.value].bindings[actionId] = '';
  next[activePlayer.value].preset = 'CUSTOM';
  emit('update', next);
}

function commitBinding(inputCode) {
  if (!listeningAction.value) return;
  const next = cloneProfiles();
  next[activePlayer.value] = rebindProfileAction(next[activePlayer.value], listeningAction.value, inputCode);
  listeningAction.value = null;
  emit('update', next);
}

function resetPlayerDefaults() {
  listeningAction.value = null;
  const defaultPreset = activePlayer.value === 'F2'
    ? 'RIGHT_KB'
    : (props.showP2 ? 'LEFT_KB' : 'MOUSE');
  selectPreset(defaultPreset);
}

function onCaptureKeyDown(e) {
  if (!listeningAction.value) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.code === 'Escape') {
    listeningAction.value = null;
    return;
  }
  commitBinding(e.code);
}

function onCaptureMouseDown(e) {
  if (!listeningAction.value) return;
  // Bỏ qua nếu bấm nút Hủy trên modal
  if (e.target?.closest?.('.cancel-listen-btn')) return;
  e.preventDefault();
  e.stopPropagation();
  const code = `Mouse${e.button}`;
  commitBinding(code);
}

function onCaptureAuxClick(e) {
  if (!listeningAction.value) return;
  e.preventDefault();
  e.stopPropagation();
}

function onCaptureContextMenu(e) {
  if (!listeningAction.value) return;
  e.preventDefault();
  e.stopPropagation();
}

function onCaptureWheel(e) {
  if (!listeningAction.value) return;
  e.preventDefault();
  e.stopPropagation();
  commitBinding(e.deltaY < 0 ? 'WheelUp' : 'WheelDown');
}

onMounted(() => {
  window.addEventListener('keydown', onCaptureKeyDown, { capture: true, passive: false });
  window.addEventListener('mousedown', onCaptureMouseDown, { capture: true, passive: false });
  window.addEventListener('auxclick', onCaptureAuxClick, { capture: true, passive: false });
  window.addEventListener('contextmenu', onCaptureContextMenu, { capture: true, passive: false });
  window.addEventListener('wheel', onCaptureWheel, { capture: true, passive: false });
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onCaptureKeyDown, { capture: true });
  window.removeEventListener('mousedown', onCaptureMouseDown, { capture: true });
  window.removeEventListener('auxclick', onCaptureAuxClick, { capture: true });
  window.removeEventListener('contextmenu', onCaptureContextMenu, { capture: true });
  window.removeEventListener('wheel', onCaptureWheel, { capture: true });
});
</script>

<template>
  <div class="ctrl-backdrop" @click.self="!listeningAction && $emit('close')">
    <section class="ctrl-modal" role="dialog" aria-modal="true">
      <header class="ctrl-head">
        <div>
          <span class="eyebrow">3 Kiểu Điều Khiển &amp; Tùy Chỉnh Phím / Chuột Từng Thao Tác</span>
          <h3><Gamepad2 :size="18" /> Cài Đặt Điều Khiển Thao Lược Đài</h3>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <LanguageSwitcher compact />
          <button class="icon-btn" @click="$emit('close')"><X :size="16" /> Xong</button>
        </div>
      </header>

      <!-- CHỌN NGƯỜI CHƠI P1 / P2 -->
      <div class="player-tabs">
        <button :class="{ active: activePlayer === 'F1' }" @click="activePlayer = 'F1'; listeningAction = null">
          🔴 Người chơi 1 (P1) — {{ CONTROL_PRESETS[profiles.F1?.preset]?.short || '⚙️ Tùy chỉnh' }}
        </button>
        <button v-if="showP2" :class="{ active: activePlayer === 'F2' }" @click="activePlayer = 'F2'; listeningAction = null">
          🔵 Người chơi 2 (P2) — {{ CONTROL_PRESETS[profiles.F2?.preset]?.short || '⚙️ Tùy chỉnh' }}
        </button>
      </div>

      <!-- 3 KIỂU ĐIỀU KHIỂN MẪU -->
      <div class="preset-grid">
        <button
          v-for="p in presetList"
          :key="p.id"
          class="preset-card"
          :class="{ active: currentProfile.preset === p.id }"
          @click="selectPreset(p.id)"
        >
          <div class="preset-top">
            <component :is="p.id === 'MOUSE' ? Mouse : Keyboard" :size="16" />
            <b>{{ p.name }}</b>
          </div>
          <small>{{ p.summary }}</small>
        </button>
      </div>

      <!-- TÙY CHỌN NHẮM BẰNG DI CHUỘT -->
      <div class="aim-row">
        <label class="aim-toggle">
          <input type="checkbox" :checked="currentProfile.usesMouseAim" @change="toggleMouseAim" />
          <span><b>🖱️ Di chuột tự trỏ thành trên bản đồ</b> (hỗ trợ kéo-thả chuột trái &amp; dùng nút hông chuột trực tiếp lên thành đang rê tới)</span>
        </label>
        <button class="reset-btn" @click="resetPlayerDefaults"><RotateCcw :size="13" /> Mặc định</button>
      </div>

      <!-- THÔNG BÁO ĐANG CHỜ GÁN PHÍM / NÚT CHUỘT -->
      <div v-if="listeningAction" class="listen-banner">
        <span>⏳ Đang chờ nút mới cho <b>{{ CONTROL_ACTIONS.find((a) => a.id === listeningAction)?.label }}</b> — hãy bấm <b>phím bất kỳ</b>, <b>Chuột Trái/Phải/Giữa</b>, <b>Cuộn Lên/Xuống</b> hoặc <b>2 Nút Hông Chuột (Trên/Dưới)</b>!</span>
        <button class="cancel-listen-btn" @click.stop="listeningAction = null">Hủy (Esc)</button>
      </div>

      <!-- DANH SÁCH TÙY CHỈNH TỪNG THAO TÁC RIÊNG -->
      <div class="bind-grid">
        <div v-for="act in CONTROL_ACTIONS" :key="act.id" class="bind-row" :class="{ listening: listeningAction === act.id }">
          <div class="bind-info">
            <b>{{ act.label }}</b>
            <small>{{ act.hint }}</small>
          </div>
          <div class="bind-controls">
            <button
              class="key-btn"
              :class="{ active: listeningAction === act.id, empty: !currentProfile.bindings?.[act.id] }"
              @click.stop="listeningAction = act.id"
            >
              {{ listeningAction === act.id ? '⏳ Nhấn phím / chuột...' : formatBindingLabel(currentProfile.bindings?.[act.id]) }}
            </button>
            <button
              v-if="currentProfile.bindings?.[act.id]"
              class="clear-btn"
              title="Xóa nút gán"
              @click.stop="clearActionBinding(act.id)"
            >×</button>
          </div>
        </div>
      </div>

      <p class="ctrl-tip">
        💡 <b>Mẹo chơi 2 người:</b> P1 có thể chọn <b>⌨️ Bàn Phím Trái (WASD)</b> còn P2 chọn <b>🖱️ Bàn Chuột</b> hoặc <b>🔢 Bàn Phím Phải</b> (hoặc ngược lại) — mọi thao tác đều có thể gán tự do theo thói quen tay của bạn!
      </p>
    </section>
  </div>
</template>

<style scoped>
.ctrl-backdrop{position:fixed;inset:0;z-index:220;background:rgba(8,6,4,.84);display:grid;place-items:center;padding:14px}
.ctrl-modal{width:min(940px,100%);max-height:92vh;overflow:auto;display:grid;gap:12px;padding:18px 20px;border:1.5px solid #c29b4d;border-radius:14px;background:#17130e;color:#f5e5c2;box-shadow:0 20px 48px #000d}
.ctrl-head{display:flex;justify-content:space-between;align-items:center;gap:10px}
.ctrl-head h3{margin:2px 0 0;display:inline-flex;align-items:center;gap:7px;color:#f7e4b8;font:700 1.15rem Georgia,serif}
.icon-btn{display:inline-flex;align-items:center;gap:5px;padding:7px 12px;border-radius:8px;border:1px solid #8a7040;background:#2a2116;color:#ffeab5;font-weight:700;font-size:.78rem;cursor:pointer}
.icon-btn:hover{border-color:#f0c75e;background:#3a2d1b}

.player-tabs{display:flex;gap:8px;flex-wrap:wrap}
.player-tabs button{flex:1;min-width:220px;padding:9px 12px;border-radius:9px;border:1px solid #594b34;background:#1f1912;color:#d6c7aa;font-weight:700;font-size:.8rem;cursor:pointer;text-align:left}
.player-tabs button.active{border-color:#f2c75c;background:#382910;color:#fff2bd}

.preset-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.preset-card{display:grid;gap:5px;padding:11px 12px;border-radius:10px;border:1.5px solid #52442e;background:#1b1610;color:#dfd1b6;text-align:left;cursor:pointer}
.preset-card:hover{border-color:#b8944a}
.preset-card.active{border-color:#f2c75c;background:#352710;color:#fff3c4;box-shadow:0 0 12px #f2c75c33}
.preset-top{display:flex;align-items:center;gap:6px;font-size:.82rem}
.preset-card small{font-size:.7rem;color:#bfb093;line-height:1.38}

.aim-row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 12px;border-radius:9px;background:#13100c;border:1px solid #443928}
.aim-toggle{display:inline-flex;align-items:center;gap:8px;font-size:.77rem;color:#e8d9bb;cursor:pointer}
.aim-toggle input{width:16px;height:16px;accent-color:#e5bd57}
.reset-btn{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:7px;border:1px solid #69573a;background:#261e15;color:#edd9b0;font-size:.74rem;font-weight:700;cursor:pointer}
.reset-btn:hover{border-color:#e5bd57}

.listen-banner{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 13px;border-radius:9px;background:#3b270b;border:1.5px solid #ffd561;color:#fff0b5;font-size:.8rem}
.cancel-listen-btn{padding:5px 10px;border-radius:7px;border:1px solid #ffd561;background:#21170a;color:#ffe699;font-weight:700;font-size:.74rem;cursor:pointer;white-space:nowrap}

.bind-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.bind-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:9px;background:#14110d;border:1px solid #423726}
.bind-row.listening{border-color:#ffd561;background:#2d200b}
.bind-info{display:grid;gap:2px;min-width:0}
.bind-info b{font-size:.78rem;color:#f5e3ba}
.bind-info small{font-size:.67rem;color:#a89a82;line-height:1.25}
.bind-controls{display:inline-flex;align-items:center;gap:4px;flex-shrink:0}
.key-btn{min-width:118px;padding:6px 10px;border-radius:7px;border:1px solid #75613e;background:#261f16;color:#ffebb3;font:700 .73rem monospace;cursor:pointer;text-align:center}
.key-btn:hover{border-color:#ebbf57;color:#fff6d1}
.key-btn.active{border-color:#ffd866;background:#4d360d;color:#fff4be}
.key-btn.empty{color:#8f826d;border-style:dashed}
.clear-btn{width:24px;height:28px;border-radius:6px;border:1px solid #594a34;background:#1e1812;color:#d49e94;font-weight:800;cursor:pointer}
.clear-btn:hover{border-color:#d46b5c;color:#ffb4a8}

.ctrl-tip{margin:0;padding:8px 11px;border-radius:8px;background:#121814;border:1px solid #3c5442;color:#c7dec9;font-size:.74rem;line-height:1.45}

@media(max-width:780px){.preset-grid,.bind-grid{grid-template-columns:1fr}}
</style>
