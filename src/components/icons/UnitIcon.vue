<script setup>
defineProps({
  unit: { type: String, required: true }, // ARCHER | INFANTRY | CAVALRY | SIEGE
  size: { type: [Number, String], default: 24 },
});
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    class="w-icon"
    aria-hidden="true"
  >
    <!-- CUNG THỦ (ARCHER) -->
    <template v-if="unit === 'ARCHER'">
      <circle cx="16" cy="16" r="14" fill="#182325" stroke="#c89a48" stroke-width="1.4" />
      <path d="M11 6.5C18.5 8.5 21 12.2 21 16C21 19.8 18.5 23.5 11 25.5" stroke="#e8c474" stroke-width="2.4" stroke-linecap="round" />
      <path d="M11.3 7.2L11.3 24.8" stroke="#c9b896" stroke-width="1.1" stroke-dasharray="1.5 0.5" />
      <path d="M7.5 16H24.5" stroke="#f0d79b" stroke-width="1.8" stroke-linecap="round" />
      <path d="M21.5 13L26 16L21.5 19L22.8 16L21.5 13Z" fill="#c24136" stroke="#f0d79b" stroke-width="0.7" />
      <path d="M7 13.8L10.5 16L7 18.2L8.2 16L7 13.8Z" fill="#c24136" />
      <circle cx="20.8" cy="16" r="1.5" fill="#8f5d1e" stroke="#f0d79b" stroke-width="0.7" />
    </template>

    <!-- BỘ BINH / KHIÊN (INFANTRY) -->
    <template v-else-if="unit === 'INFANTRY'">
      <circle cx="16" cy="16" r="14" fill="#211812" stroke="#c89a48" stroke-width="1.4" />
      <path
        d="M16 5.8L23.5 8.8V16.2C23.5 21.1 20.1 24.6 16 26.6C11.9 24.6 8.5 21.1 8.5 16.2V8.8L16 5.8Z"
        fill="#8e2c24"
        stroke="#e8c474"
        stroke-width="1.9"
        stroke-linejoin="round"
      />
      <path
        d="M16 8.2L21.2 10.4V15.9C21.2 19.6 18.8 22.3 16 23.9C13.2 22.3 10.8 19.6 10.8 15.9V10.4L16 8.2Z"
        fill="#6e1f19"
        stroke="#c89a48"
        stroke-width="0.8"
      />
      <path d="M16 8.6V23.4M11.2 15.5H20.8" stroke="#d8ae62" stroke-width="1.2" />
      <circle cx="16" cy="15.5" r="2.6" fill="#f0d79b" stroke="#6f4b18" stroke-width="0.9" />
    </template>

    <!-- KỴ BINH (CAVALRY) -->
    <template v-else-if="unit === 'CAVALRY'">
      <circle cx="16" cy="16" r="14" fill="#231614" stroke="#c89a48" stroke-width="1.4" />
      <path d="M8 23.5L24.5 7.5" stroke="#d8ae62" stroke-width="1.4" stroke-linecap="round" />
      <path d="M22.2 6.8L26.2 6L24.8 9.8L22.2 6.8Z" fill="#f0d79b" />
      <path
        d="M10.5 24.2L12.6 17.8L10.8 15.2L13.5 11.2L15.6 8.6L16.8 10.8L19.6 10.2L22.4 13.6L21.6 16.4L19.2 16.2L18.4 18.6L20.8 24.2H10.5Z"
        fill="#c24136"
        stroke="#f0d79b"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <path d="M12.2 12.2C10.2 12.8 8.8 14.5 8.2 16.8" stroke="#e8c474" stroke-width="1.4" stroke-linecap="round" />
      <circle cx="18.2" cy="12.9" r="0.9" fill="#fff2cc" />
    </template>

    <!-- XE CÔNG THÀNH (SIEGE) -->
    <template v-else>
      <circle cx="16" cy="16" r="14" fill="#1b1821" stroke="#c89a48" stroke-width="1.4" />
      <path d="M8.5 14L13.5 9H21.5L24.5 14H8.5Z" fill="#7c5228" stroke="#e8c474" stroke-width="1.4" stroke-linejoin="round" />
      <rect x="6.5" y="15.2" width="17.5" height="3.8" rx="1" fill="#5e3b1b" stroke="#d8ae62" stroke-width="1.2" />
      <path d="M23.5 14.4L27.2 17.1L23.5 19.8V14.4Z" fill="#c24136" stroke="#f0d79b" stroke-width="0.9" />
      <path d="M12.5 14V20.5M20 14V20.5" stroke="#c89a48" stroke-width="1.5" />
      <circle cx="11.5" cy="22.4" r="3.2" fill="#2a2118" stroke="#e8c474" stroke-width="1.6" />
      <circle cx="20.5" cy="22.4" r="3.2" fill="#2a2118" stroke="#e8c474" stroke-width="1.6" />
      <circle cx="11.5" cy="22.4" r="1" fill="#f0d79b" />
      <circle cx="20.5" cy="22.4" r="1" fill="#f0d79b" />
    </template>
  </svg>
</template>

<style scoped>
.w-icon {
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
}
</style>
