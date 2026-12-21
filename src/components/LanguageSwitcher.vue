<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ChevronDown, Globe } from '@lucide/vue';
import { SUPPORTED_LOCALES, i18nState, setLocale } from '../i18n/index.js';

defineProps({
  compact: { type: Boolean, default: false },
});

const open = ref(false);
const rootRef = ref(null);

const currentMeta = computed(() =>
  SUPPORTED_LOCALES.find((l) => l.code === i18nState.locale) || SUPPORTED_LOCALES[0],
);

function choose(lang) {
  setLocale(lang, { sync: true });
  open.value = false;
}

function onDocClick(e) {
  if (open.value && rootRef.value && !rootRef.value.contains(e.target)) {
    open.value = false;
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocClick);
});

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocClick);
});
</script>

<template>
  <div ref="rootRef" class="lang-dd" :class="{ compact, open }">
    <button
      type="button"
      class="lang-trigger"
      :aria-expanded="open"
      aria-haspopup="listbox"
      aria-label="Language"
      @click.stop="open = !open"
    >
      <Globe :size="compact ? 12 : 14" class="ls-ico" />
      <span class="ls-cur">{{ currentMeta.short }}</span>
      <ChevronDown :size="compact ? 11 : 13" class="ls-caret" />
    </button>

    <div v-if="open" class="lang-menu" role="listbox" @pointerdown.stop>
      <button
        v-for="item in SUPPORTED_LOCALES"
        :key="item.code"
        type="button"
        role="option"
        :aria-selected="item.code === i18nState.locale"
        class="lang-opt"
        :class="{ active: item.code === i18nState.locale }"
        @click.stop="choose(item.code)"
      >
        <span class="lo-short">{{ item.short }}</span>
        <span class="lo-name">{{ item.label }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.lang-dd {
  position: relative;
  display: inline-block;
  z-index: 80;
}

.lang-trigger {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid rgba(226, 185, 108, 0.42);
  border-radius: 3px 10px 3px 10px;
  background: linear-gradient(180deg, rgba(44, 34, 22, 0.92), rgba(20, 15, 10, 0.95));
  color: #fae5aa;
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: border-color 0.16s ease, transform 0.14s ease, box-shadow 0.16s ease;
}

.lang-dd.compact .lang-trigger {
  height: 27px;
  padding: 0 8px;
  font-size: 10.5px;
}

.lang-trigger:hover {
  border-color: rgba(246, 208, 128, 0.78);
  box-shadow: 0 4px 14px rgba(216, 174, 98, 0.22);
}

.ls-ico {
  color: var(--gold, #e2b458);
}

.ls-caret {
  opacity: 0.78;
  transition: transform 0.16s ease;
}

.lang-dd.open .ls-caret {
  transform: rotate(180deg);
}

.lang-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  min-width: 158px;
  padding: 5px;
  display: grid;
  gap: 3px;
  border: 1px solid rgba(235, 196, 118, 0.5);
  border-radius: 3px 12px 3px 12px;
  background: linear-gradient(165deg, rgba(36, 27, 18, 0.98), rgba(16, 12, 8, 0.99));
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.72);
  z-index: 260;
}

.lang-opt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: 2px 8px 2px 8px;
  background: transparent;
  color: #e6d6b8;
  font-size: 12px;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.lang-opt:hover {
  background: rgba(226, 180, 88, 0.14);
  border-color: rgba(226, 180, 88, 0.35);
  color: #fff6dc;
}

.lang-opt.active {
  color: #211406;
  border-color: #f4d284;
  background: linear-gradient(180deg, #f5da98, #cf953b);
}

.lo-short {
  font-size: 10.5px;
  font-weight: 900;
  opacity: 0.85;
}

.lo-name {
  flex: 1;
  text-align: right;
}
</style>
