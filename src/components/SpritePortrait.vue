<script setup>
import { onMounted, ref, watch } from 'vue';
import { getReadySpriteAsset, preloadBattleAssets } from '../data/battleAssetManager.js';

const props = defineProps({
  spriteKey: { type: String, required: true },
  row: { type: Number, default: 0 },
  frameIdx: { type: Number, default: 0 },
  width: { type: Number, default: 88 },
  height: { type: Number, default: 96 },
  locked: { type: Boolean, default: false },
});

const canvasEl = ref(null);
const ready = ref(false);

function drawPortrait() {
  const canvas = canvasEl.value;
  if (!canvas) return;
  const entry = getReadySpriteAsset(props.spriteKey);
  if (!entry) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = Math.max(32, Number(props.width) || 88);
  const h = Math.max(32, Number(props.height) || 96);

  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const { img, source, metrics } = entry;
  const drawSrc = source || img;
  const safeRow = Math.max(0, Math.min(metrics.rows - 1, props.row));
  const col = ((props.frameIdx % metrics.cols) + metrics.cols) % metrics.cols;
  const rb = metrics.rowBounds[safeRow];

  const sw = metrics.fixedSw;
  const sx = Math.max(0, Math.min(metrics.w - sw, Math.round(col * metrics.cellW + (metrics.cellW - sw) * 0.5)));
  const sy = rb.sy;
  const sh = rb.sh;

  // Căn tỷ lệ lấp ~84% khung mà không cắt mép
  const padX = w * 0.08;
  const padTop = h * 0.06;
  const padBot = h * 0.12;
  const maxW = w - padX * 2;
  const maxH = h - padTop - padBot;
  const aspect = sw / Math.max(1, sh);

  let drawH = maxH;
  let drawW = drawH * aspect;
  if (drawW > maxW) {
    drawW = maxW;
    drawH = drawW / Math.max(0.01, aspect);
  }

  const dx = (w - drawW) * 0.5;
  const dy = h - padBot - drawH;

  // Bóng chân mềm trên bệ đứng
  const shadowGrad = ctx.createRadialGradient(w * 0.5, h - padBot + 1, 2, w * 0.5, h - padBot + 1, Math.max(14, drawW * 0.42));
  shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h - padBot + 1, Math.max(14, drawW * 0.42), 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(drawSrc, sx, sy, sw, sh, dx, dy, drawW, drawH);
  ctx.restore();
  ready.value = true;
}

async function ensureAndDraw() {
  if (getReadySpriteAsset(props.spriteKey)) {
    drawPortrait();
    return;
  }
  await preloadBattleAssets();
  drawPortrait();
}

onMounted(() => {
  ensureAndDraw();
});

watch(
  () => [props.spriteKey, props.row, props.frameIdx, props.width, props.height],
  () => {
    ensureAndDraw();
  },
);
</script>

<template>
  <canvas
    ref="canvasEl"
    class="sprite-portrait-canvas"
    :class="{ ready, locked }"
    :style="{ width: `${width}px`, height: `${height}px` }"
    aria-hidden="true"
  />
</template>

<style scoped>
.sprite-portrait-canvas {
  display: block;
  flex-shrink: 0;
  opacity: 0;
  transition: opacity 200ms ease, transform 220ms cubic-bezier(0.22, 0.8, 0.28, 1);
}

.sprite-portrait-canvas.ready {
  opacity: 1;
}

.sprite-portrait-canvas.locked {
  filter: grayscale(0.85) brightness(0.62) contrast(1.1);
}
</style>
