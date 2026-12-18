import { computed, ref } from 'vue';

const activeFocusMode = ref(null); // e.g. 'CONQUEST_BATTLE' | 'ARENA_BATTLE' | 'LIVE_BATTLEFIELD' | null
const pageVisible = ref(typeof document === 'undefined' ? true : document.visibilityState === 'visible');

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    pageVisible.value = document.visibilityState === 'visible';
  });
}

/**
 * Kích hoạt chế độ tập trung (Exclusive Focus Mode) cho một chức năng nặng (như Canvas chiến trường).
 * Mọi tiến trình nền khác (polling, đồng hồ, AI song song ngoài màn hình) sẽ tự động chuyển sang Sleep (0 CPU).
 */
export function acquireFocusMode(modeName) {
  activeFocusMode.value = modeName;
  return () => releaseFocusMode(modeName);
}

export function releaseFocusMode(modeName) {
  if (!modeName || activeFocusMode.value === modeName) {
    activeFocusMode.value = null;
  }
}

/**
 * Kiểm tra một chức năng/timer có được phép chạy hay đang phải ngủ đông (Sleep).
 */
export function canRunBackgroundWork(ownerMode = null) {
  if (!pageVisible.value) return false;
  if (!activeFocusMode.value) return true;
  return Boolean(ownerMode && activeFocusMode.value === ownerMode);
}

export const currentFocusMode = computed(() => activeFocusMode.value);
export const isPageVisible = computed(() => pageVisible.value);

/**
 * Bản sao sâu an toàn cho cả Vue 3 Reactive Proxy (tránh lỗi DataCloneError của structuredClone).
 */
export function deepClone(value) {
  if (value === null || value === undefined || typeof value !== 'object') return value;
  return JSON.parse(JSON.stringify(value));
}
