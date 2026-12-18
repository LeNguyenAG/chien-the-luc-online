<script setup>
import { computed, ref } from 'vue';
import { Camera, Check, Trash2, Upload, X } from '@lucide/vue';
import { useAuthStore } from '../stores/auth.store.js';
import { apiError } from '../api/axios.js';
import { i18nState, setLocale, t } from '../i18n/index.js';
import UserAvatar from './UserAvatar.vue';

const emit = defineEmits(['close']);
const auth = useAuthStore();

const displayName = ref(auth.user?.displayName || '');
const email = ref(auth.user?.email || '');
const preferredLanguage = ref(auth.user?.preferredLanguage || i18nState.locale || 'vi');
const avatarPreview = ref(auth.user?.avatarUrl || '');
const compressedKb = ref(0);
const fileInput = ref(null);
const saving = ref(false);
const localError = ref('');
const localSuccess = ref('');

const MAX_BYTES = 500 * 1024;

/**
 * Nén ảnh ở client bằng Canvas (crop vuông tối đa 256×256, xuất WebP/JPEG ~15–45KB) để cực nhẹ cho TiDB Cloud.
 */
function compressImageToDataUrl(file, maxDim = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc file ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        const side = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - side) / 2);
        const sy = Math.floor((img.height - side) / 2);
        const outSize = Math.min(maxDim, side || maxDim);

        const canvas = document.createElement('canvas');
        canvas.width = outSize;
        canvas.height = outSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Trình duyệt không hỗ trợ nén ảnh Canvas.'));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);

        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (dataUrl.length > MAX_BYTES) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function handleFileChange(ev) {
  const file = ev.target?.files?.[0];
  if (!file) return;
  localError.value = '';
  localSuccess.value = '';
  if (!file.type.startsWith('image/')) {
    localError.value = t('profile.errNotImage');
    return;
  }
  try {
    const compressed = await compressImageToDataUrl(file, 256);
    if (compressed.length > MAX_BYTES) {
      localError.value = t('profile.errTooBig');
      return;
    }
    avatarPreview.value = compressed;
    compressedKb.value = Math.max(1, Math.round(compressed.length / 1024));
  } catch (err) {
    localError.value = err?.message || t('profile.errProcess');
  } finally {
    if (fileInput.value) fileInput.value.value = '';
  }
}

function clearAvatar() {
  avatarPreview.value = '';
  compressedKb.value = 0;
}

const hasChanges = computed(() =>
  avatarPreview.value !== (auth.user?.avatarUrl || '')
  || displayName.value.trim() !== (auth.user?.displayName || '')
  || email.value.trim().toLowerCase() !== (auth.user?.email || '')
  || preferredLanguage.value !== (auth.user?.preferredLanguage || 'vi'),
);

async function handleSave() {
  localError.value = '';
  localSuccess.value = '';
  if (!displayName.value.trim()) {
    localError.value = t('profile.errEmptyName');
    return;
  }
  saving.value = true;
  try {
    await auth.updateProfile({
      displayName: displayName.value.trim(),
      email: email.value.trim() || null,
      preferredLanguage: preferredLanguage.value,
      avatarUrl: avatarPreview.value || null,
    });
    setLocale(preferredLanguage.value, { sync: false });
    localSuccess.value = t('profile.saved');
    setTimeout(() => emit('close'), 550);
  } catch (err) {
    localError.value = apiError(err, t('profile.errSave'));
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal-box panel profile-modal">
      <header class="pm-head">
        <div>
          <span class="eyebrow">{{ t('profile.eyebrow') }}</span>
          <h3>{{ t('profile.title') }}</h3>
        </div>
        <button type="button" class="icon-button" @click="emit('close')"><X :size="18" /></button>
      </header>

      <div v-if="localError" class="alert alert-error">{{ localError }}</div>
      <div v-if="localSuccess" class="alert alert-success">{{ localSuccess }}</div>

      <form class="pm-form" @submit.prevent="handleSave">
        <div class="pm-avatar-box">
          <UserAvatar :src="avatarPreview" :name="displayName || auth.user?.username" :size="78" />
          <div class="pm-avatar-actions">
            <input
              ref="fileInput"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              @change="handleFileChange"
            />
            <div class="pm-btn-row">
              <button type="button" class="button button-secondary sm" @click="fileInput?.click()">
                <Upload :size="14" /> {{ t('profile.pickAvatar') }}
              </button>
              <button v-if="avatarPreview" type="button" class="button button-ghost sm" @click="clearAvatar">
                <Trash2 :size="14" /> {{ t('profile.removeAvatar') }}
              </button>
            </div>
            <small class="muted">
              <Camera :size="12" style="vertical-align:-2px" />
              {{ t('profile.avatarHint') }}
              <b v-if="compressedKb > 0" class="gold-note"> {{ t('profile.compressed', { kb: compressedKb }) }}</b>
            </small>
          </div>
        </div>

        <label class="field">
          <span>{{ t('profile.usernameFixed') }}</span>
          <input :value="`@${auth.user?.username || ''}`" type="text" disabled />
        </label>

        <label class="field">
          <span>{{ t('profile.displayNameLabel') }}</span>
          <input v-model="displayName" type="text" maxlength="80" required />
        </label>

        <label class="field">
          <span>{{ t('profile.emailLabel') }}</span>
          <input v-model="email" type="email" :placeholder="t('auth.emailPh')" />
        </label>

        <label class="field">
          <span>{{ t('profile.langLabel') }}</span>
          <select v-model="preferredLanguage">
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </select>
        </label>

        <div class="modal-foot">
          <button type="button" class="button button-ghost" @click="emit('close')">{{ t('common.close') }}</button>
          <button type="submit" class="button button-primary" :disabled="saving || !hasChanges">
            <Check :size="15" /> {{ saving ? t('common.saving') : t('common.save') }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.profile-modal {
  width: min(480px, 95vw);
  padding: 22px;
  display: grid;
  gap: 14px;
}

.pm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}
.pm-head h3 {
  margin: 3px 0 0;
  color: var(--gold-light);
}

.pm-form {
  display: grid;
  gap: 12px;
}

.pm-avatar-box {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--line-strong);
  background: rgba(216, 174, 98, 0.06);
}

.pm-avatar-actions {
  display: grid;
  gap: 6px;
}

.pm-btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.button.sm {
  min-height: 34px;
  padding: 0 12px;
  font-size: 12px;
}

.gold-note {
  color: #fde047;
}
</style>
