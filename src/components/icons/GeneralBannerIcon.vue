<script setup>
import { computed } from 'vue';

const props = defineProps({
  role: { type: String, required: true },
  size: { type: [Number, String], default: 24 },
});

const ROLE_STYLE = {
  CHU_CONG: { fill: '#b5342b', stroke: '#f5d882', glyph: '帥', text: '#fff5d1' },
  DAI_TUONG: { fill: '#8e2420', stroke: '#e8b962', glyph: '將', text: '#ffe8b6' },
  TIEN_PHONG: { fill: '#b85b24', stroke: '#f2ca76', glyph: '先', text: '#fff0cc' },
  PHO_TUONG_1: { fill: '#225263', stroke: '#e2be72', glyph: '副', text: '#f6ebd0' },
  PHO_TUONG_2: { fill: '#225d49', stroke: '#e2be72', glyph: '醫', text: '#f6ebd0' },
  HAU_UNG: { fill: '#4c3266', stroke: '#e2be72', glyph: '糧', text: '#f6ebd0' },
};

const cfg = computed(() => ROLE_STYLE[props.role] || ROLE_STYLE.DAI_TUONG);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    class="g-banner"
    aria-hidden="true"
  >
    <!-- Cán cờ đồng vàng -->
    <path d="M7.5 4.5V28" stroke="#e8c474" stroke-width="2" stroke-linecap="round" />
    <circle cx="7.5" cy="4.2" r="1.8" fill="#f5d882" stroke="#6f4b18" stroke-width="0.7" />
    <path d="M5.5 7H25.5" stroke="#c89a48" stroke-width="1.3" stroke-linecap="round" />
    <!-- Thân lá cờ đuôi nheo cổ điển -->
    <path
      d="M8.8 7.6H24.6V23.2L16.7 19.6L8.8 23.2V7.6Z"
      :fill="cfg.fill"
      :stroke="cfg.stroke"
      stroke-width="1.5"
      stroke-linejoin="round"
    />
    <!-- Viền chỉ vàng trong -->
    <path
      d="M10.7 9.4H22.7V20.2L16.7 17.5L10.7 20.2V9.4Z"
      fill="none"
      :stroke="cfg.stroke"
      stroke-opacity="0.45"
      stroke-width="0.7"
    />
    <!-- Chữ Hán ấn triện -->
    <text
      x="16.7"
      y="16.3"
      text-anchor="middle"
      dominant-baseline="central"
      font-size="9.5"
      font-weight="800"
      font-family="Georgia, 'Times New Roman', serif"
      :fill="cfg.text"
    >{{ cfg.glyph }}</text>
  </svg>
</template>

<style scoped>
.g-banner {
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
}
</style>
