<script setup>
import { ref } from 'vue';
import { ArrowLeft, Crown, Eye, EyeOff, KeyRound, Lock, Mail, Shield, Swords, Users } from '@lucide/vue';
import { useAuthStore } from '../stores/auth.store.js';
import { apiError } from '../api/axios.js';
import { t } from '../i18n/index.js';
import LanguageSwitcher from '../components/LanguageSwitcher.vue';

const auth = useAuthStore();

const mode = ref('login'); // 'login' | 'register' | 'forgot'
const username = ref('');
const displayName = ref('');
const email = ref('');
const password = ref('');
const confirmPassword = ref('');
const showPassword = ref(false);
const localError = ref('');
const localNotice = ref('');

// Luồng Quên mật khẩu (OTP 6 số)
const forgotStep = ref(1); // 1: nhập email -> 2: nhập OTP + mật khẩu mới
const resetEmail = ref('');
const resetCode = ref('');
const newPassword = ref('');
const confirmNewPassword = ref('');
const forgotLoading = ref(false);

function switchMode(next) {
  mode.value = next;
  localError.value = '';
  localNotice.value = '';
  auth.error = '';
  if (next === 'forgot') {
    forgotStep.value = 1;
    resetCode.value = '';
    newPassword.value = '';
    confirmNewPassword.value = '';
  }
}

async function handleSendOtp() {
  localError.value = '';
  localNotice.value = '';
  const em = resetEmail.value.trim().toLowerCase();
  if (!em) {
    localError.value = t('auth.errMissingEmail');
    return;
  }
  forgotLoading.value = true;
  try {
    const res = await auth.forgotPassword(em);
    localNotice.value = res.code ? t(`errors.${res.code}`) : (res.message || t('auth.otpSentOk'));
    forgotStep.value = 2;
  } catch (err) {
    localError.value = apiError(err, t('auth.errSendOtp'));
  } finally {
    forgotLoading.value = false;
  }
}

async function handleResetPassword() {
  localError.value = '';
  localNotice.value = '';
  const code = resetCode.value.trim();
  if (!/^\d{6}$/.test(code)) {
    localError.value = t('auth.errOtpFormat');
    return;
  }
  if (newPassword.value.length < 6) {
    localError.value = t('auth.errNewPasswordShort');
    return;
  }
  if (newPassword.value !== confirmNewPassword.value) {
    localError.value = t('auth.errPasswordMismatch');
    return;
  }
  forgotLoading.value = true;
  try {
    const res = await auth.resetPassword({
      email: resetEmail.value.trim(),
      code,
      newPassword: newPassword.value,
    });
    if (res.username) username.value = res.username;
    password.value = '';
    mode.value = 'login';
    localNotice.value = t('auth.resetOk');
  } catch (err) {
    localError.value = apiError(err, t('auth.errReset'));
  } finally {
    forgotLoading.value = false;
  }
}

async function handleSubmit() {
  localError.value = '';
  auth.error = '';

  const u = username.value.trim();
  const p = password.value;

  if (!u || !p) {
    localError.value = t('auth.errMissingCreds');
    return;
  }

  try {
    if (mode.value === 'login') {
      await auth.login({ username: u, password: p });
    } else {
      if (u.length < 3) {
        localError.value = t('auth.errUsernameShort');
        return;
      }
      if (p.length < 6) {
        localError.value = t('auth.errPasswordShort');
        return;
      }
      if (p !== confirmPassword.value) {
        localError.value = t('auth.errPasswordMismatch');
        return;
      }
      await auth.register({
        username: u,
        displayName: displayName.value.trim() || u,
        email: email.value.trim() || undefined,
        password: p,
      });
    }
  } catch {
    // auth.error đã được store cập nhật
  }
}
</script>

<template>
  <div class="auth-page">
    <div class="auth-lang-float">
      <LanguageSwitcher />
    </div>
    <section class="auth-story">
      <div class="auth-brand">
        <img src="/assets/Thaoluocdai.png" :alt="t('brand.name')" class="brand-logo-img" />
        {{ t('brand.name') }}
      </div>

      <div class="story-copy">
        <span class="eyebrow">{{ t('brand.storyEyebrow') }}</span>
        <h1>{{ t('auth.heroTitle1') }}<br /><em>{{ t('auth.heroTitle2') }}</em></h1>
        <p>{{ t('auth.heroDesc') }}</p>

        <div class="story-features">
          <div>
            <Swords :size="20" />
            <span>
              <b>{{ t('auth.feat1Title') }}</b>
              <small>{{ t('auth.feat1Desc') }}</small>
            </span>
          </div>
          <div>
            <Users :size="20" />
            <span>
              <b>{{ t('auth.feat2Title') }}</b>
              <small>{{ t('auth.feat2Desc') }}</small>
            </span>
          </div>
          <div>
            <Crown :size="20" />
            <span>
              <b>{{ t('auth.feat3Title') }}</b>
              <small>{{ t('auth.feat3Desc') }}</small>
            </span>
          </div>
        </div>
      </div>

      <footer>{{ t('brand.quote') }}</footer>
    </section>

    <section class="auth-form-panel">
      <div class="auth-card">
        <div class="mobile-auth-brand">
          <img src="/assets/Thaoluocdai.png" :alt="t('brand.name')" class="brand-logo-img" />
          {{ t('brand.name') }}
        </div>

        <span class="eyebrow">
          {{ mode === 'login' ? t('auth.loginEyebrow') : mode === 'register' ? t('auth.registerEyebrow') : t('auth.forgotEyebrow') }}
        </span>
        <h2>
          {{ mode === 'login' ? t('auth.loginTitle') : mode === 'register' ? t('auth.registerTitle') : t('auth.forgotTitle') }}
        </h2>
        <p class="muted">
          {{ mode === 'login'
            ? t('auth.loginHint')
            : mode === 'register'
              ? t('auth.registerHint')
              : forgotStep === 1
                ? t('auth.forgotHint1')
                : t('auth.forgotHint2') }}
        </p>

        <div v-if="mode !== 'forgot'" class="auth-mode-tabs">
          <button type="button" :class="{ active: mode === 'login' }" @click="switchMode('login')">
            <Shield :size="15" /> {{ t('auth.tabLogin') }}
          </button>
          <button type="button" :class="{ active: mode === 'register' }" @click="switchMode('register')">
            <Crown :size="15" /> {{ t('auth.tabRegister') }}
          </button>
        </div>

        <div v-if="localError || auth.error" class="alert alert-error">
          {{ localError || auth.error }}
        </div>
        <div v-if="localNotice" class="alert alert-success">
          {{ localNotice }}
        </div>

        <!-- LUỒNG QUÊN MẬT KHẨU (2 BƯỚC: EMAIL -> OTP + PASS MỚI) -->
        <form v-if="mode === 'forgot' && forgotStep === 1" @submit.prevent="handleSendOtp">
          <label class="field">
            <span>{{ t('auth.emailLabel') }}</span>
            <input
              v-model="resetEmail"
              type="email"
              autocomplete="email"
              :placeholder="t('auth.emailPh')"
              required
            />
          </label>
          <button type="submit" class="button button-primary button-full auth-submit" :disabled="forgotLoading">
            <Mail :size="16" /> {{ forgotLoading ? t('auth.sendingOtp') : t('auth.sendOtp') }}
          </button>
          <p class="auth-switch">
            <a href="#" @click.prevent="switchMode('login')"><ArrowLeft :size="13" style="vertical-align:-2px" /> {{ t('auth.backToLogin') }}</a>
          </p>
        </form>

        <form v-else-if="mode === 'forgot' && forgotStep === 2" @submit.prevent="handleResetPassword">
          <label class="field">
            <span>{{ t('auth.emailSentLabel') }}</span>
            <input :value="resetEmail" type="email" disabled />
          </label>
          <label class="field">
            <span>{{ t('auth.otpLabel') }}</span>
            <input
              v-model="resetCode"
              type="text"
              inputmode="numeric"
              maxlength="6"
              :placeholder="t('auth.otpPh')"
              required
            />
          </label>
          <label class="field">
            <span>{{ t('auth.newPasswordLabel') }}</span>
            <input
              v-model="newPassword"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              :placeholder="t('auth.passwordRegPh')"
              required
            />
          </label>
          <label class="field">
            <span>{{ t('auth.confirmNewPasswordLabel') }}</span>
            <input
              v-model="confirmNewPassword"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              :placeholder="t('auth.confirmPasswordPh')"
              required
            />
          </label>
          <button type="submit" class="button button-primary button-full auth-submit" :disabled="forgotLoading">
            <KeyRound :size="16" /> {{ forgotLoading ? t('auth.resetting') : t('auth.confirmReset') }}
          </button>
          <p class="auth-switch">
            <a href="#" @click.prevent="handleSendOtp">{{ t('auth.resendOtp') }}</a> ·
            <a href="#" @click.prevent="switchMode('login')">{{ t('auth.backToLogin') }}</a>
          </p>
        </form>

        <form v-else @submit.prevent="handleSubmit">
          <label class="field">
            <span>{{ mode === 'login' ? t('auth.usernameLoginLabel') : t('auth.usernameRegLabel') }}</span>
            <input
              v-model="username"
              type="text"
              autocomplete="username"
              :placeholder="mode === 'login' ? t('auth.usernameLoginPh') : t('auth.usernameRegPh')"
              required
            />
          </label>

          <template v-if="mode === 'register'">
            <label class="field">
              <span>{{ t('auth.displayNameLabel') }}</span>
              <input
                v-model="displayName"
                type="text"
                maxlength="80"
                :placeholder="t('auth.displayNamePh')"
              />
            </label>

            <label class="field">
              <span>{{ t('auth.emailRegLabel') }}</span>
              <input
                v-model="email"
                type="email"
                autocomplete="email"
                :placeholder="t('auth.emailPh')"
              />
            </label>
          </template>

          <label class="field">
            <span>{{ t('auth.passwordLabel') }}</span>
            <div class="password-field">
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                :placeholder="mode === 'login' ? t('auth.passwordLoginPh') : t('auth.passwordRegPh')"
                required
              />
              <button
                type="button"
                :title="showPassword ? t('auth.hidePassword') : t('auth.showPassword')"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" :size="17" />
                <Eye v-else :size="17" />
              </button>
            </div>
          </label>

          <label v-if="mode === 'register'" class="field">
            <span>{{ t('auth.confirmPasswordLabel') }}</span>
            <input
              v-model="confirmPassword"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              :placeholder="t('auth.confirmPasswordPh')"
              required
            />
          </label>

          <div v-if="mode === 'login'" class="forgot-link-row">
            <a href="#" @click.prevent="switchMode('forgot')">{{ t('auth.forgotLink') }}</a>
          </div>

          <button type="submit" class="button button-primary button-full auth-submit" :disabled="auth.loading">
            <Lock :size="16" />
            {{ auth.loading
              ? t('auth.submitting')
              : mode === 'login' ? t('auth.submitLogin') : t('auth.submitRegister') }}
          </button>
        </form>

        <p v-if="mode !== 'forgot'" class="auth-switch">
          <template v-if="mode === 'login'">
            {{ t('auth.noAccount') }}
            <a href="#" @click.prevent="switchMode('register')">{{ t('auth.registerNow') }}</a>
          </template>
          <template v-else>
            {{ t('auth.hasAccount') }}
            <a href="#" @click.prevent="switchMode('login')">{{ t('auth.backToLogin') }}</a>
          </template>
        </p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.auth-lang-float {
  position: fixed;
  top: 16px;
  right: 18px;
  z-index: 40;
}

.auth-mode-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  padding: 5px;
  margin-bottom: 18px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.25);
}

.auth-mode-tabs button {
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: 0.16s ease;
}

.auth-mode-tabs button.active {
  color: var(--gold-light);
  border-color: var(--line-strong);
  background: rgba(216, 174, 98, 0.14);
}

.auth-submit {
  margin-top: 8px;
}

.forgot-link-row {
  display: flex;
  justify-content: flex-end;
  margin: -4px 0 6px;
  font-size: 12.5px;
}
.forgot-link-row a {
  color: var(--gold-light);
  font-weight: 600;
}
.forgot-link-row a:hover {
  text-decoration: underline;
}

@media (max-width: 900px) {
  .auth-page {
    grid-template-columns: 1fr;
  }
  .auth-story {
    display: none;
  }
  .mobile-auth-brand {
    display: flex;
  }
  .auth-form-panel {
    padding: 20px;
  }
}
</style>
