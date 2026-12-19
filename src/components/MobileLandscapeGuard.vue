<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Maximize2, Minimize2, Smartphone, X } from '@lucide/vue';
import { t } from '../i18n/index.js';

const isMobileDevice = ref(false);
const isPortrait = ref(false);
const canFullscreen = ref(false);
const isFullscreen = ref(false);
const fsPillDismissed = ref(false);

function detectState() {
  if (typeof window === 'undefined') return;
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches || (navigator.maxTouchPoints || 0) > 0;
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  isMobileDevice.value = Boolean(coarse && shortSide <= 900);
  isPortrait.value = window.innerHeight > window.innerWidth;
  canFullscreen.value = Boolean(
    document.fullscreenEnabled
    || document.webkitFullscreenEnabled
    || document.documentElement?.requestFullscreen
    || document.documentElement?.webkitRequestFullscreen,
  );
  isFullscreen.value = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

async function enterFullscreen() {
  try {
    const el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      return;
    }
    if (el.requestFullscreen) await el.requestFullscreen();
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    if (screen.orientation?.lock) {
      await screen.orientation.lock('landscape').catch(() => {});
    }
  } catch { /* ignore unsupported browsers */ }
}

onMounted(() => {
  detectState();
  window.addEventListener('resize', detectState, { passive: true });
  window.addEventListener('orientationchange', detectState, { passive: true });
  document.addEventListener('fullscreenchange', detectState);
  document.addEventListener('webkitfullscreenchange', detectState);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', detectState);
  window.removeEventListener('orientationchange', detectState);
  document.removeEventListener('fullscreenchange', detectState);
  document.removeEventListener('webkitfullscreenchange', detectState);
});
</script>

<template>
  <!-- Overlay bắt buộc xoay ngang trên điện thoại ở chế độ dọc -->
  <div v-if="isMobileDevice && isPortrait" class="mlg-overlay" role="dialog" aria-modal="true">
    <div class="mlg-card panel">
      <div class="mlg-icon-wrap" aria-hidden="true">
        <Smartphone :size="52" class="mlg-phone" />
      </div>
      <span class="eyebrow">{{ t('mobile.eyebrow') }}</span>
      <h2>{{ t('mobile.rotateTitle') }}</h2>
      <p>{{ t('mobile.rotateDesc') }}</p>
      <button
        v-if="canFullscreen"
        type="button"
        class="button button-primary mlg-fs-btn"
        @click="enterFullscreen"
      >
        <Maximize2 :size="16" /> {{ t('mobile.tryFullscreen') }}
      </button>
    </div>
  </div>

  <!-- Nút nhỏ Toàn màn hình trên Android/trình duyệt hỗ trợ khi đã xoay ngang -->
  <div
    v-else-if="isMobileDevice && canFullscreen && !isFullscreen && !fsPillDismissed"
    class="mlg-fs-pill"
  >
    <button type="button" class="mlg-pill-main" @click="enterFullscreen">
      <Maximize2 :size="15" />
      <span>{{ t('mobile.fullscreenBtn') }}</span>
    </button>
    <button
      type="button"
      class="mlg-pill-close"
      :aria-label="t('common.close')"
      @click="fsPillDismissed = true"
    >
      <X :size="14" />
    </button>
  </div>
</template>

<style scoped>
.mlg-overlay {
  position: fixed;
  inset: 0;
  z-index: 200000;
  width: 100vw;
  width: 100dvw;
  height: 100vh;
  height: 100dvh;
  background: radial-gradient(circle at 50% 30%, rgba(44, 32, 18, 0.96), rgba(12, 9, 6, 0.99));
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 24px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.mlg-card {
  width: min(380px, 100%);
  padding: 28px 24px;
  text-align: center;
  display: grid;
  justify-items: center;
  gap: 12px;
  border-color: var(--line-strong);
  background: linear-gradient(160deg, rgba(31, 24, 16, 0.95), rgba(16, 12, 8, 0.98));
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.7);
}

.mlg-icon-wrap {
  width: 84px;
  height: 84px;
  border-radius: 22px;
  border: 1px solid rgba(250, 204, 21, 0.4);
  background: rgba(250, 204, 21, 0.08);
  display: grid;
  place-items: center;
  color: var(--gold-light);
}

.mlg-phone {
  animation: mlg-rotate 2.4s ease-in-out infinite;
}

@keyframes mlg-rotate {
  0%, 20% { transform: rotate(0deg); }
  55%, 80% { transform: rotate(-90deg); }
  100% { transform: rotate(0deg); }
}

.mlg-card h2 {
  margin: 0;
  font-size: 21px;
  color: var(--gold-light);
}

.mlg-card p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--muted);
}

.mlg-fs-btn {
  margin-top: 6px;
  min-height: 44px;
  padding: 0 18px;
}

.mlg-fs-pill {
  position: fixed;
  right: max(12px, env(safe-area-inset-right));
  bottom: max(12px, env(safe-area-inset-bottom));
  z-index: 150000;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  border: 1px solid rgba(250, 204, 21, 0.45);
  background: rgba(18, 14, 9, 0.88);
  backdrop-filter: blur(6px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  overflow: hidden;
}

.mlg-pill-main,
.mlg-pill-close {
  border: 0;
  background: transparent;
  color: var(--gold-light);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  cursor: pointer;
  touch-action: manipulation;
}

.mlg-pill-main {
  gap: 6px;
  padding: 0 12px 0 14px;
  font-size: 12px;
  font-weight: 700;
}

.mlg-pill-close {
  width: 36px;
  border-left: 1px solid rgba(250, 204, 21, 0.22);
  color: var(--muted);
}
</style>
