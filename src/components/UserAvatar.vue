<script setup>
import { computed, ref, watch } from 'vue';

const props = defineProps({
  src: { type: String, default: '' },
  name: { type: String, default: 'T' },
  size: { type: Number, default: 34 },
  isBot: { type: Boolean, default: false },
});

const broken = ref(false);
watch(() => props.src, () => { broken.value = false; });

const initials = computed(() => {
  const clean = String(props.name || 'T').trim();
  if (!clean) return 'T';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
});
</script>

<template>
  <span
    class="u-avatar"
    :class="{ bot: isBot }"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.max(10, Math.round(size * 0.36))}px` }"
  >
    <img v-if="src && !broken" :src="src" :alt="name" loading="lazy" @error="broken = true" />
    <b v-else>{{ initials }}</b>
  </span>
</template>

<style scoped>
.u-avatar {
  display: inline-grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
  border: 1.5px solid rgba(220, 177, 104, 0.72);
  background: radial-gradient(circle at 30% 25%, #5b3c1b, #23190f);
  color: #f6e2b3;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.35);
  user-select: none;
}

.u-avatar.bot {
  border-color: rgba(148, 163, 184, 0.6);
  background: radial-gradient(circle at 30% 25%, #334155, #18202c);
  color: #cbd5e1;
}

.u-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.u-avatar b {
  font-weight: 800;
  letter-spacing: 0.02em;
  line-height: 1;
}
</style>
