<script setup>
defineProps({
  type: { type: String, required: true }, // CANH_DONG_TRE | QUANG_SAT | THAO_NGUYEN_NGUA | KHO_LUONG | XUONG_MOC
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
    class="o-icon"
    aria-hidden="true"
  >
    <circle cx="16" cy="16" r="14" fill="#171f1d" stroke="#c89a48" stroke-width="1.4" />

    <!-- CÁNH ĐỒNG TRE -->
    <template v-if="type === 'CANH_DONG_TRE'">
      <path d="M12 25V8.5M19.5 25V7" stroke="#4fa673" stroke-width="2.4" stroke-linecap="round" />
      <path d="M10.5 13.5H13.5M10.5 19.5H13.5M18 12.2H21M18 18.2H21" stroke="#e8c474" stroke-width="1.2" stroke-linecap="round" />
      <path d="M12 13C9.2 12.2 7.5 10.6 7 8.8C9.2 8.8 11.2 10.2 12 13Z" fill="#77c996" />
      <path d="M19.5 12C22.4 11.1 24 9.5 24.6 7.8C22.2 7.9 20.4 9.2 19.5 12Z" fill="#77c996" />
      <path d="M19.5 18C22.2 17.5 23.8 16.4 24.5 14.8C22.4 14.9 20.5 15.9 19.5 18Z" fill="#59b578" />
    </template>

    <!-- QUẶNG SẮT -->
    <template v-else-if="type === 'QUANG_SAT'">
      <path d="M6.5 23L11.5 12.5L16.5 16.5L21 10.5L25.5 23H6.5Z" fill="#3a464f" stroke="#c89a48" stroke-width="1.4" stroke-linejoin="round" />
      <path d="M11.5 12.5L14 23M21 10.5L18 23" stroke="#7d8f9c" stroke-width="1" />
      <path d="M10 18.5L12.5 17M19 16L21.5 17.8M15 19.5L17 18.2" stroke="#f0d79b" stroke-width="1.3" stroke-linecap="round" />
      <path d="M11.5 8.5L20.5 8.5" stroke="#c24136" stroke-width="1.6" stroke-linecap="round" />
    </template>

    <!-- THẢO NGUYÊN NGỰA -->
    <template v-else-if="type === 'THAO_NGUYEN_NGUA'">
      <path d="M4.5 22C9 18.5 14 18.5 18 20.5C21.5 22 25 21 27.5 19.5V24.5C24 27 8 27 4.5 24.5V22Z" fill="#3b5e3b" />
      <path
        d="M9 19.5L10.8 14.8L15.8 14.2L18.4 10.5L21.2 10.2L22.6 12.2L20.8 13.5L19.6 15.8L21.8 20L19.8 20L18.2 17.2H13.4L11.4 20L9 19.5Z"
        fill="#e8c474"
        stroke="#6f4b18"
        stroke-width="0.8"
        stroke-linejoin="round"
      />
    </template>

    <!-- KHO LƯƠNG -->
    <template v-else-if="type === 'KHO_LUONG'">
      <path d="M6.5 13.5L16 7.5L25.5 13.5H6.5Z" fill="#8e2c24" stroke="#e8c474" stroke-width="1.4" stroke-linejoin="round" />
      <rect x="9" y="13.5" width="14" height="10.5" fill="#2a2117" stroke="#c89a48" stroke-width="1.3" />
      <path d="M13 22V15.5M16 22V14.8M19 22V15.5" stroke="#f0d79b" stroke-width="1.7" stroke-linecap="round" />
      <path d="M11.5 18.8H20.5" stroke="#c24136" stroke-width="1.4" />
    </template>

    <!-- XƯỞNG MỘC / KHÁC -->
    <template v-else>
      <circle cx="11.5" cy="19.5" r="3" fill="#7c5228" stroke="#e8c474" stroke-width="1.2" />
      <circle cx="17.5" cy="19.5" r="3" fill="#7c5228" stroke="#e8c474" stroke-width="1.2" />
      <circle cx="14.5" cy="14.2" r="3" fill="#8e5f30" stroke="#e8c474" stroke-width="1.2" />
      <path d="M19 11L24.5 16.5" stroke="#e8c474" stroke-width="1.8" stroke-linecap="round" />
      <path d="M22.5 10L25.5 13L22 14.5L20.5 12L22.5 10Z" fill="#c24136" />
    </template>
  </svg>
</template>

<style scoped>
.o-icon {
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
}
</style>
