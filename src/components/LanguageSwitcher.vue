<script setup>
import { Globe } from '@lucide/vue';
import { i18nState, setLocale } from '../i18n/index.js';

defineProps({
  compact: { type: Boolean, default: false },
});

function choose(lang) {
  setLocale(lang, { sync: true });
}
</script>

<template>
  <div class="lang-switch" :class="{ compact }" role="group" aria-label="Language">
    <Globe v-if="!compact" :size="13" class="ls-ico" />
    <button type="button" :class="{ active: i18nState.locale === 'vi' }" @click="choose('vi')">VI</button>
    <button type="button" :class="{ active: i18nState.locale === 'en' }" @click="choose('en')">EN</button>
  </div>
</template>

<style scoped>
.lang-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 8px;
  border: 1px solid rgba(219, 184, 116, 0.34);
  background: rgba(16, 13, 9, 0.86);
  backdrop-filter: blur(8px);
}

.ls-ico {
  margin: 0 4px 0 5px;
  color: var(--gold, #d8ae62);
}

.lang-switch button {
  min-width: 30px;
  height: 24px;
  padding: 0 7px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #b8aa92;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: 0.14s ease;
}

.lang-switch.compact button {
  min-width: 26px;
  height: 22px;
  padding: 0 5px;
  font-size: 10.5px;
}

.lang-switch button:hover {
  color: #fff4d2;
}

.lang-switch button.active {
  color: #1c1306;
  background: linear-gradient(135deg, #f0d18d, #c99340);
}
</style>
