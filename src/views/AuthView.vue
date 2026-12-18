<script setup>
import { ref } from 'vue';
import { Crown, Eye, EyeOff, Lock, Shield, Swords, Users } from '@lucide/vue';
import { useAuthStore } from '../stores/auth.store.js';

const auth = useAuthStore();

const mode = ref('login'); // 'login' | 'register'
const username = ref('');
const displayName = ref('');
const email = ref('');
const password = ref('');
const confirmPassword = ref('');
const showPassword = ref(false);
const localError = ref('');

function switchMode(next) {
  mode.value = next;
  localError.value = '';
  auth.error = '';
}

async function handleSubmit() {
  localError.value = '';
  auth.error = '';

  const u = username.value.trim();
  const p = password.value;

  if (!u || !p) {
    localError.value = 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.';
    return;
  }

  try {
    if (mode.value === 'login') {
      await auth.login({ username: u, password: p });
    } else {
      if (u.length < 3) {
        localError.value = 'Tên đăng nhập phải có ít nhất 3 ký tự.';
        return;
      }
      if (p.length < 6) {
        localError.value = 'Mật khẩu phải có ít nhất 6 ký tự.';
        return;
      }
      if (p !== confirmPassword.value) {
        localError.value = 'Mật khẩu xác nhận không khớp.';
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
    <section class="auth-story">
      <div class="auth-brand">
        <span>漢</span>
        CHIẾN THẾ LỰC
      </div>

      <div class="story-copy">
        <span class="eyebrow">Thái Thú · Đại Sa Bàn Tam Quốc</span>
        <h1>Công Thành<br /><em>Đoạt Địa</em></h1>
        <p>
          Xưng hùng một phương trên bản đồ 22 châu quận. Điều binh khiển tướng, mở đường chiến lược,
          lập doanh trại dã chiến và tranh bá cùng các Thái Thú khác theo thời gian thực.
        </p>

        <div class="story-features">
          <div>
            <Swords :size="20" />
            <span>
              <b>Sa Bàn 3200×1800</b>
              <small>6 sinh cảnh Tam Quốc, thời tiết động và thành trì thật.</small>
            </span>
          </div>
          <div>
            <Users :size="20" />
            <span>
              <b>Phòng Đấu Realtime</b>
              <small>Tạo phòng công khai hoặc đặt mật khẩu mời bạn bè tham chiến.</small>
            </span>
          </div>
          <div>
            <Crown :size="20" />
            <span>
              <b>Bản Đồ Mùa Giải</b>
              <small>Tích lũy chiến công, mở rộng đế chế và lưu danh Bảng Vàng.</small>
            </span>
          </div>
        </div>
      </div>

      <footer>“Thiên hạ đại thế, phân cửu tất hợp, hợp cửu tất phân.”</footer>
    </section>

    <section class="auth-form-panel">
      <div class="auth-card">
        <div class="mobile-auth-brand">
          <span>漢</span>
          CHIẾN THẾ LỰC
        </div>

        <span class="eyebrow">{{ mode === 'login' ? 'Xác thực Thái Thú' : 'Ghi danh nhập cuộc' }}</span>
        <h2>{{ mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản' }}</h2>
        <p class="muted">
          {{ mode === 'login'
            ? 'Nhập ấn tín tài khoản để vào sảnh chờ và tham chiến.'
            : 'Đăng ký tài khoản mới. Tài khoản đầu tiên sẽ nhận quyền ADMIN quản lý mùa giải.' }}
        </p>

        <div class="auth-mode-tabs">
          <button type="button" :class="{ active: mode === 'login' }" @click="switchMode('login')">
            <Shield :size="15" /> Đăng nhập
          </button>
          <button type="button" :class="{ active: mode === 'register' }" @click="switchMode('register')">
            <Crown :size="15" /> Đăng ký
          </button>
        </div>

        <div v-if="localError || auth.error" class="alert alert-error">
          {{ localError || auth.error }}
        </div>

        <form @submit.prevent="handleSubmit">
          <label class="field">
            <span>Tên đăng nhập {{ mode === 'login' ? '(hoặc Email)' : '*' }}</span>
            <input
              v-model="username"
              type="text"
              autocomplete="username"
              :placeholder="mode === 'login' ? 'vd: thaithu01' : '3–32 ký tự (chữ thường, số, _)'"
              required
            />
          </label>

          <template v-if="mode === 'register'">
            <label class="field">
              <span>Tên hiển thị (Danh hiệu)</span>
              <input
                v-model="displayName"
                type="text"
                maxlength="80"
                placeholder="vd: Lưu Huyền Đức"
              />
            </label>

            <label class="field">
              <span>Email (không bắt buộc)</span>
              <input
                v-model="email"
                type="email"
                autocomplete="email"
                placeholder="vd: thaithu@example.com"
              />
            </label>
          </template>

          <label class="field">
            <span>Mật khẩu *</span>
            <div class="password-field">
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                :placeholder="mode === 'login' ? 'Nhập mật khẩu' : 'Tối thiểu 6 ký tự'"
                required
              />
              <button
                type="button"
                :title="showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" :size="17" />
                <Eye v-else :size="17" />
              </button>
            </div>
          </label>

          <label v-if="mode === 'register'" class="field">
            <span>Xác nhận mật khẩu *</span>
            <input
              v-model="confirmPassword"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="Nhập lại mật khẩu"
              required
            />
          </label>

          <button type="submit" class="button button-primary button-full auth-submit" :disabled="auth.loading">
            <Lock :size="16" />
            {{ auth.loading
              ? 'Đang xác thực...'
              : mode === 'login' ? 'Vào Sảnh Chờ' : 'Đăng ký & Vào Game' }}
          </button>
        </form>

        <p class="auth-switch">
          <template v-if="mode === 'login'">
            Chưa có tài khoản?
            <a href="#" @click.prevent="switchMode('register')">Đăng ký ngay</a>
          </template>
          <template v-else>
            Đã có tài khoản?
            <a href="#" @click.prevent="switchMode('login')">Quay lại đăng nhập</a>
          </template>
        </p>
      </div>
    </section>
  </div>
</template>

<style scoped>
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
