<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import {
  ArrowLeft,
  Bell,
  Check,
  Crown,
  Gift,
  Lock,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  Shield,
  Sliders,
  Swords,
  Trash2,
  Trophy,
  Unlock,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from '@lucide/vue';
import api, { apiError } from '../api/axios.js';
import { useAuthStore } from '../stores/auth.store.js';
import { useMultiplayerStore } from '../stores/multiplayer.store.js';
import { RANK_TIERS } from '../data/rank.data.js';
import UserAvatar from '../components/UserAvatar.vue';
import LoadingState from '../components/LoadingState.vue';

const emit = defineEmits(['back']);

const auth = useAuthStore();
const mp = useMultiplayerStore();

const activeTab = ref('MODES'); // 'MODES' | 'USERS' | 'SEASON' | 'SYSTEM'
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const notice = ref('');

// Tổng quan & cấu hình hệ thống
const overview = ref({
  totalUsers: 0,
  activeUsers: 0,
  bannedUsers: 0,
  adminUsers: 0,
  newUsers24h: 0,
  onlineNow: 0,
  totalMatches: 0,
  matches24h: 0,
  openRooms: 0,
  playingRooms: 0,
  activeWorlds: 0,
  fallenHeroes: 0,
});
const modeCatalog = ref([]);
const heroesCatalog = ref([]);
const configDraft = ref({
  modes: {},
  allowAdminBypass: true,
  maintenanceMode: { enabled: false, message: '' },
  announcement: { enabled: false, tone: 'info', text: '' },
});
const broadcastText = ref('');
const broadcasting = ref(false);

// Quản lý tài khoản
const userQuery = ref('');
const userRoleFilter = ref('ALL');
const userStatusFilter = ref('ALL');
const userPage = ref(1);
const userTotal = ref(0);
const userPageSize = 15;
const usersList = ref([]);
const loadingUsers = ref(false);

// Modal quản lý 1 user cụ thể
const selectedUser = ref(null);
const showCreateAccountModal = ref(false);
const createAccountDraft = reactive({
  username: '',
  displayName: '',
  email: '',
  password: '',
  systemRole: 'ADMIN',
});
const editUserDraft = reactive({
  displayName: '',
  systemRole: 'PLAYER',
  isActive: true,
  clearAvatar: false,
  rankTier: 'SAT',
  rankStars: 0,
  rankPoints: 0,
  goldDelta: 0,
  ticketsDelta: 0,
  universalShardsDelta: 0,
  forgeStonesDelta: 0,
  reviveElixirsDelta: 0,
  reviveAllFallenHeroes: false,
  unlockHeroId: '',
});

// Quản lý mùa giải
const seasonData = ref(null);
const seasonEmpires = ref([]);
const seasonDraft = reactive({
  name: '',
  subtitle: '',
});
const clearHallOfFameOnReset = ref(false);

// Quản lý phòng đấu
const roomsList = ref([]);
const loadingRooms = ref(false);

const totalUserPages = computed(() => Math.max(1, Math.ceil(userTotal.value / userPageSize)));

function flashNotice(msg) {
  error.value = '';
  notice.value = msg;
}

function flashError(err, fallback) {
  notice.value = '';
  error.value = typeof err === 'string' ? err : apiError(err, fallback);
}

function cloneConfig(cfg) {
  return JSON.parse(JSON.stringify(cfg || {}));
}

async function fetchOverview() {
  loading.value = true;
  error.value = '';
  try {
    const { data } = await api.get('/admin/overview');
    if (data?.stats) overview.value = data.stats;
    if (Array.isArray(data?.modeCatalog)) modeCatalog.value = data.modeCatalog;
    if (Array.isArray(data?.heroesCatalog)) heroesCatalog.value = data.heroesCatalog;
    if (data?.config) {
      configDraft.value = cloneConfig(data.config);
      mp.systemConfig = data.config;
    }
  } catch (err) {
    flashError(err, 'Không thể tải dữ liệu quản trị.');
  } finally {
    loading.value = false;
  }
}

async function saveSystemConfig(customMsg = null) {
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    const { data } = await api.patch('/admin/config', configDraft.value);
    if (data?.config) {
      configDraft.value = cloneConfig(data.config);
      mp.systemConfig = data.config;
    }
    flashNotice(customMsg || data?.message || 'Đã lưu & đồng bộ cấu hình hệ thống.');
    return true;
  } catch (err) {
    flashError(err, 'Không thể lưu cấu hình hệ thống.');
    return false;
  } finally {
    saving.value = false;
  }
}

async function toggleModeDraft(key) {
  if (saving.value) return;
  if (!configDraft.value.modes[key]) {
    configDraft.value.modes[key] = { enabled: true, note: '' };
  }
  const prev = Boolean(configDraft.value.modes[key].enabled);
  const next = !prev;
  configDraft.value.modes[key].enabled = next;
  const modeMeta = modeCatalog.value.find((m) => m.key === key);
  const label = modeMeta?.name || key;
  const ok = await saveSystemConfig(
    next
      ? `✅ Đã MỞ "${label}" — đồng bộ tức thì tới toàn bộ người chơi!`
      : `🔒 Đã KHÓA "${label}" — người chơi không thể vào ngay lập tức!`,
  );
  if (!ok) {
    configDraft.value.modes[key].enabled = prev;
  }
}

async function handleToggleBypass() {
  await saveSystemConfig(
    configDraft.value.allowAdminBypass
      ? '👑 Đã BẬT quyền Admin vào test chế độ đang khóa.'
      : 'Đã TẮT Admin Bypass (Admin sẽ thấy đúng trạng thái như người chơi thường).',
  );
}

async function handleToggleAnnouncement() {
  await saveSystemConfig(
    configDraft.value.announcement.enabled
      ? '📢 Đã BẬT Banner thông báo ở Sảnh Chính!'
      : 'Đã TẮT Banner thông báo ở Sảnh Chính.',
  );
}

async function handleToggleMaintenance() {
  await saveSystemConfig(
    configDraft.value.maintenanceMode.enabled
      ? '🛠️ Đã BẬT Chế Độ Bảo Trì toàn server!'
      : '✅ Đã TẮT Chế Độ Bảo Trì — mở lại server cho người chơi!',
  );
}

async function sendWorldBroadcast() {
  const txt = broadcastText.value.trim();
  if (!txt) return;
  broadcasting.value = true;
  try {
    const { data } = await api.post('/admin/broadcast', { text: txt });
    broadcastText.value = '';
    flashNotice(data?.message || 'Đã phát thông báo tới Kênh Chat Thế Giới.');
  } catch (err) {
    flashError(err, 'Không thể gửi thông báo Chat Thế Giới.');
  } finally {
    broadcasting.value = false;
  }
}

async function fetchUsers(page = 1) {
  loadingUsers.value = true;
  error.value = '';
  try {
    userPage.value = page;
    const { data } = await api.get('/admin/users', {
      params: {
        q: userQuery.value.trim(),
        role: userRoleFilter.value,
        status: userStatusFilter.value,
        page,
        pageSize: userPageSize,
      },
    });
    usersList.value = data?.users || [];
    userTotal.value = Number(data?.total || 0);
  } catch (err) {
    flashError(err, 'Không thể tải danh sách tài khoản.');
  } finally {
    loadingUsers.value = false;
  }
}

function openCreateAccountModal() {
  createAccountDraft.username = '';
  createAccountDraft.displayName = '';
  createAccountDraft.email = '';
  createAccountDraft.password = '';
  createAccountDraft.systemRole = 'ADMIN';
  showCreateAccountModal.value = true;
}

async function submitCreateAccount() {
  saving.value = true;
  try {
    const { data } = await api.post('/admin/users', {
      username: createAccountDraft.username.trim().toLowerCase(),
      displayName: createAccountDraft.displayName.trim(),
      email: createAccountDraft.email.trim() || null,
      password: createAccountDraft.password,
      systemRole: createAccountDraft.systemRole,
    });
    showCreateAccountModal.value = false;
    flashNotice(data?.message || 'Đã tạo tài khoản mới thành công.');
    await Promise.all([fetchUsers(1), fetchOverview()]);
  } catch (err) {
    flashError(err, 'Không thể tạo tài khoản mới.');
  } finally {
    saving.value = false;
  }
}

function openUserEditor(u) {
  selectedUser.value = u;
  editUserDraft.displayName = u.displayName || '';
  editUserDraft.systemRole = u.systemRole || 'PLAYER';
  editUserDraft.isActive = Boolean(u.isActive);
  editUserDraft.clearAvatar = false;
  editUserDraft.rankTier = u.rankTier || 'SAT';
  editUserDraft.rankStars = Number(u.rankStars || 0);
  editUserDraft.rankPoints = Number(u.rankPoints || 0);
  editUserDraft.goldDelta = 0;
  editUserDraft.ticketsDelta = 0;
  editUserDraft.universalShardsDelta = 0;
  editUserDraft.forgeStonesDelta = 0;
  editUserDraft.reviveElixirsDelta = 0;
  editUserDraft.reviveAllFallenHeroes = false;
  editUserDraft.unlockHeroId = '';
}

function closeUserEditor() {
  selectedUser.value = null;
}

async function saveUserAccount() {
  if (!selectedUser.value) return;
  saving.value = true;
  try {
    const { data } = await api.patch(`/admin/users/${selectedUser.value.id}`, {
      displayName: editUserDraft.displayName.trim(),
      systemRole: editUserDraft.systemRole,
      isActive: editUserDraft.isActive,
      clearAvatar: editUserDraft.clearAvatar,
    });
    flashNotice(data?.message || 'Đã cập nhật tài khoản.');
    await Promise.all([fetchUsers(userPage.value), fetchOverview()]);
    const refreshed = usersList.value.find((x) => x.id === selectedUser.value?.id);
    if (refreshed) openUserEditor(refreshed);
  } catch (err) {
    flashError(err, 'Không thể cập nhật tài khoản.');
  } finally {
    saving.value = false;
  }
}

async function quickToggleBan(u) {
  const nextActive = !u.isActive;
  const label = nextActive ? `Mở khóa tài khoản @${u.username}?` : `Khóa tài khoản @${u.username} ngay lập tức?`;
  if (!window.confirm(label)) return;
  saving.value = true;
  try {
    const { data } = await api.patch(`/admin/users/${u.id}`, { isActive: nextActive });
    flashNotice(data?.message || 'Đã cập nhật trạng thái tài khoản.');
    await Promise.all([fetchUsers(userPage.value), fetchOverview()]);
  } catch (err) {
    flashError(err, 'Không thể đổi trạng thái khóa tài khoản.');
  } finally {
    saving.value = false;
  }
}

async function submitUserGrant() {
  if (!selectedUser.value) return;
  saving.value = true;
  try {
    const { data } = await api.post(`/admin/users/${selectedUser.value.id}/grant`, {
      goldDelta: Number(editUserDraft.goldDelta) || 0,
      ticketsDelta: Number(editUserDraft.ticketsDelta) || 0,
      universalShardsDelta: Number(editUserDraft.universalShardsDelta) || 0,
      forgeStonesDelta: Number(editUserDraft.forgeStonesDelta) || 0,
      reviveElixirsDelta: Number(editUserDraft.reviveElixirsDelta) || 0,
      reviveAllFallenHeroes: Boolean(editUserDraft.reviveAllFallenHeroes),
      unlockHeroId: editUserDraft.unlockHeroId || '',
    });
    flashNotice(data?.message || 'Đã cấp tài nguyên.');
    await Promise.all([fetchUsers(userPage.value), fetchOverview()]);
    const refreshed = usersList.value.find((x) => x.id === selectedUser.value?.id);
    if (refreshed) openUserEditor(refreshed);
  } catch (err) {
    flashError(err, 'Không thể cấp tài nguyên.');
  } finally {
    saving.value = false;
  }
}

async function submitUserRank(reset = false) {
  if (!selectedUser.value) return;
  if (reset && !window.confirm(`Đặt lại Rank của @${selectedUser.value.username} về Sắt 0★?`)) return;
  saving.value = true;
  try {
    const { data } = await api.patch(`/admin/users/${selectedUser.value.id}/rank`, reset
      ? { reset: true }
      : {
          rankTier: editUserDraft.rankTier,
          rankStars: Number(editUserDraft.rankStars) || 0,
          rankPoints: Number(editUserDraft.rankPoints) || 0,
        });
    flashNotice(data?.message || 'Đã cập nhật Rank.');
    await fetchUsers(userPage.value);
    const refreshed = usersList.value.find((x) => x.id === selectedUser.value?.id);
    if (refreshed) openUserEditor(refreshed);
  } catch (err) {
    flashError(err, 'Không thể cập nhật Rank.');
  } finally {
    saving.value = false;
  }
}

async function deleteUserAccount(u) {
  if (!window.confirm(`XÓA VĨNH VIỄN tài khoản @${u.username} (${u.displayName})? Hành động này không thể hoàn tác!`)) return;
  saving.value = true;
  try {
    const { data } = await api.delete(`/admin/users/${u.id}`);
    if (selectedUser.value?.id === u.id) selectedUser.value = null;
    flashNotice(data?.message || 'Đã xóa tài khoản.');
    await Promise.all([fetchUsers(userPage.value), fetchOverview()]);
  } catch (err) {
    flashError(err, 'Không thể xóa tài khoản.');
  } finally {
    saving.value = false;
  }
}

async function fetchSeason() {
  try {
    const { data } = await api.get('/season');
    seasonData.value = data?.season || null;
    seasonEmpires.value = data?.empires || [];
    if (seasonData.value) {
      seasonDraft.name = seasonData.value.name || '';
      seasonDraft.subtitle = seasonData.value.subtitle || '';
    }
  } catch (err) {
    flashError(err, 'Không thể tải dữ liệu mùa giải.');
  }
}

async function handleSaveSeason() {
  saving.value = true;
  try {
    const data = await mp.editSeason({
      name: seasonDraft.name.trim(),
      subtitle: seasonDraft.subtitle.trim(),
    });
    seasonData.value = data?.season || seasonData.value;
    seasonEmpires.value = data?.empires || seasonEmpires.value;
    flashNotice('Đã cập nhật thông tin mùa giải.');
  } catch (err) {
    flashError(err, 'Không thể cập nhật mùa giải.');
  } finally {
    saving.value = false;
  }
}

async function handleAdvanceSeason() {
  if (!window.confirm('Mở MÙA GIẢI MỚI? Bản đồ thế lực mùa hiện tại sẽ kết thúc và lưu sử sách.')) return;
  saving.value = true;
  try {
    const data = await mp.advanceSeason();
    seasonData.value = data?.season || seasonData.value;
    seasonEmpires.value = data?.empires || seasonEmpires.value;
    if (seasonData.value) {
      seasonDraft.name = seasonData.value.name || '';
      seasonDraft.subtitle = seasonData.value.subtitle || '';
    }
    flashNotice(`Đã khai mở Mùa ${seasonData.value?.seasonNumber || ''} thành công!`);
    await fetchOverview();
  } catch (err) {
    flashError(err, 'Không thể mở mùa giải mới.');
  } finally {
    saving.value = false;
  }
}

async function handleResetSeason() {
  const warnText = clearHallOfFameOnReset.value
    ? 'Đặt lại Mùa hiện tại VÀ XÓA sạch Đại Điện Danh Vọng? Không thể hoàn tác!'
    : 'Đặt lại toàn bộ bản đồ 22 vùng của Mùa hiện tại về trạng thái khởi đầu?';
  if (!window.confirm(warnText)) return;
  saving.value = true;
  try {
    const data = await mp.resetSeason({ clearHallOfFame: clearHallOfFameOnReset.value });
    seasonData.value = data?.season || seasonData.value;
    seasonEmpires.value = data?.empires || seasonEmpires.value;
    flashNotice('Đã đặt lại mùa giải thành công.');
    await fetchOverview();
  } catch (err) {
    flashError(err, 'Không thể đặt lại mùa giải.');
  } finally {
    saving.value = false;
  }
}

async function fetchRoomsAdmin() {
  loadingRooms.value = true;
  try {
    const { data } = await api.get('/admin/rooms');
    roomsList.value = data?.rooms || [];
  } catch (err) {
    flashError(err, 'Không thể tải danh sách phòng đấu.');
  } finally {
    loadingRooms.value = false;
  }
}

async function forceCloseRoom(room) {
  if (!window.confirm(`Giải tán phòng [${room.code}] ${room.name}?`)) return;
  saving.value = true;
  try {
    const { data } = await api.delete(`/admin/rooms/${room.id}`);
    flashNotice(data?.message || 'Đã giải tán phòng.');
    await Promise.all([fetchRoomsAdmin(), fetchOverview()]);
  } catch (err) {
    flashError(err, 'Không thể giải tán phòng.');
  } finally {
    saving.value = false;
  }
}

async function refreshLeaderboardCache() {
  saving.value = true;
  try {
    const { data } = await api.post('/admin/cache/refresh');
    flashNotice(data?.message || 'Đã làm mới cache Bảng Xếp Hạng.');
  } catch (err) {
    flashError(err, 'Không thể làm mới cache.');
  } finally {
    saving.value = false;
  }
}

function switchTab(tab) {
  activeTab.value = tab;
  error.value = '';
  notice.value = '';
  if (tab === 'USERS' && !usersList.value.length) fetchUsers(1);
  if (tab === 'SEASON') fetchSeason();
  if (tab === 'SYSTEM') fetchRoomsAdmin();
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '—';
  }
}

onMounted(() => {
  fetchOverview();
});
</script>

<template>
  <section class="admin-shell panel">
    <header class="admin-head">
      <div class="admin-title-group">
        <button type="button" class="button button-ghost" @click="emit('back')">
          <ArrowLeft :size="15" /> Quay lại
        </button>
        <div>
          <span class="eyebrow">QUẢN TRỊ HỆ THỐNG · CHỈ DÀNH CHO ADMIN</span>
          <h2><Crown :size="22" class="gold-ico" /> Trung Tâm Điều Hành Thao Lược Đài</h2>
        </div>
      </div>

      <div class="admin-head-actions">
        <button type="button" class="button button-secondary" :disabled="loading" @click="fetchOverview">
          <RefreshCw :size="15" :class="{ spin: loading }" /> Đồng bộ dữ liệu
        </button>
      </div>
    </header>

    <!-- 6 THẺ CHỈ SỐ TỔNG QUAN REALTIME -->
    <div class="admin-kpi-grid">
      <article class="kpi-card">
        <small>Tổng tài khoản thật</small>
        <b>{{ overview.totalUsers }}</b>
        <span>+{{ overview.newUsers24h }} trong 24h · {{ overview.bannedUsers }} bị khóa</span>
      </article>
      <article class="kpi-card online">
        <small>Đang Online</small>
        <b>{{ overview.onlineNow }}</b>
        <span>Realtime Socket.IO</span>
      </article>
      <article class="kpi-card">
        <small>Tổng trận đã đấu</small>
        <b>{{ overview.totalMatches }}</b>
        <span>+{{ overview.matches24h }} trận / 24h</span>
      </article>
      <article class="kpi-card">
        <small>Phòng &amp; Chiến Khu</small>
        <b>{{ overview.openRooms }} / {{ overview.activeWorlds }}</b>
        <span>{{ overview.playingRooms }} phòng đang đánh</span>
      </article>
      <article class="kpi-card gold">
        <small>Tướng tử trận</small>
        <b>{{ overview.fallenHeroes }}</b>
        <span>Đang chờ hồi sinh toàn server</span>
      </article>
      <article class="kpi-card" :class="configDraft.maintenanceMode?.enabled ? 'danger' : 'online'">
        <small>Trạng thái Server</small>
        <b>{{ configDraft.maintenanceMode?.enabled ? 'BẢO TRÌ' : 'HOẠT ĐỘNG' }}</b>
        <span>{{ configDraft.allowAdminBypass ? 'Admin Bypass: Bật' : 'Admin Bypass: Tắt' }}</span>
      </article>
    </div>

    <!-- THANH CHUYỂN 4 KHU VỰC QUẢN TRỊ -->
    <nav class="admin-tabs">
      <button type="button" :class="{ active: activeTab === 'MODES' }" @click="switchTab('MODES')">
        <Sliders :size="15" /> Chế Độ Chơi &amp; Thông Báo
      </button>
      <button type="button" :class="{ active: activeTab === 'USERS' }" @click="switchTab('USERS')">
        <Users :size="15" /> Tài Khoản ({{ overview.totalUsers }})
      </button>
      <button type="button" :class="{ active: activeTab === 'SEASON' }" @click="switchTab('SEASON')">
        <Trophy :size="15" /> Mùa Giải
      </button>
      <button type="button" :class="{ active: activeTab === 'SYSTEM' }" @click="switchTab('SYSTEM')">
        <Server :size="15" /> Phòng Đấu &amp; Bảo Trì
      </button>
    </nav>

    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="notice" class="alert alert-success">{{ notice }}</div>

    <LoadingState v-if="loading && !modeCatalog.length" />

    <!-- ================================================================ -->
    <!-- TAB 1: QUẢN LÝ MỞ/KHÓA CHẾ ĐỘ CHƠI & THÔNG BÁO TOÀN SERVER       -->
    <!-- ================================================================ -->
    <div v-else-if="activeTab === 'MODES'" class="admin-section-grid">
      <div class="admin-card">
        <header class="card-head">
          <div>
            <h3><Sliders :size="16" /> Bật / Tắt Chế Độ Chơi Toàn Server</h3>
            <p class="muted">Quyết định tức thì chế độ nào được mở hoặc khóa (vd: mở Thủy Chiến, khóa chế độ giải trí, khóa Đấu Rank...). Thay đổi đồng bộ realtime tới mọi người chơi.</p>
          </div>
          <label class="bypass-toggle">
            <input v-model="configDraft.allowAdminBypass" type="checkbox" :disabled="saving" @change="handleToggleBypass" />
            <span>👑 Cho phép ADMIN vào test chế độ đang khóa</span>
          </label>
        </header>

        <div class="modes-grid">
          <article
            v-for="m in modeCatalog"
            :key="m.key"
            class="mode-row"
            :class="{ locked: !configDraft.modes?.[m.key]?.enabled }"
          >
            <div class="mode-row-top">
              <div>
                <span class="mode-cat">{{ m.category }}</span>
                <b>{{ m.name }}</b>
              </div>
              <button
                type="button"
                class="toggle-pill"
                :class="configDraft.modes?.[m.key]?.enabled ? 'on' : 'off'"
                :disabled="saving"
                @click="toggleModeDraft(m.key)"
              >
                <Unlock v-if="configDraft.modes?.[m.key]?.enabled" :size="13" />
                <Lock v-else :size="13" />
                {{ configDraft.modes?.[m.key]?.enabled ? 'ĐANG MỞ' : 'ĐANG KHÓA' }}
              </button>
            </div>
            <input
              v-if="configDraft.modes?.[m.key]"
              v-model="configDraft.modes[m.key].note"
              type="text"
              maxlength="160"
              class="mode-note-input"
              placeholder="Ghi chú hiển thị khi chế độ bị khóa..."
            />
          </article>
        </div>

        <footer class="card-foot">
          <button type="button" class="button button-primary" :disabled="saving" @click="saveSystemConfig()">
            <Save :size="15" /> {{ saving ? 'Đang lưu...' : 'Lưu & Đồng Bộ Chế Độ Chơi' }}
          </button>
        </footer>
      </div>

      <!-- THÔNG BÁO TOÀN SERVER (BANNER + WORLD CHAT) -->
      <div class="admin-two-col">
        <div class="admin-card">
          <header class="card-head">
            <div>
              <h3><Bell :size="16" /> Banner Thông Báo Ở Sảnh Chính</h3>
              <p class="muted">Ghim 1 dải thông báo nổi bật ở đầu Sảnh Chính cho tất cả người chơi.</p>
            </div>
            <label class="bypass-toggle">
              <input v-model="configDraft.announcement.enabled" type="checkbox" :disabled="saving" @change="handleToggleAnnouncement" />
              <span>Hiển thị Banner</span>
            </label>
          </header>

          <div class="form-stack">
            <label class="field">
              <span>Kiểu hiển thị</span>
              <select v-model="configDraft.announcement.tone">
                <option value="info">🔵 Thông tin chung</option>
                <option value="event">🟣 Sự kiện / Mở chế độ mới</option>
                <option value="warn">🟠 Cảnh báo / Lịch bảo trì</option>
              </select>
            </label>
            <label class="field">
              <span>Nội dung Banner</span>
              <input
                v-model="configDraft.announcement.text"
                type="text"
                maxlength="240"
                placeholder="VD: Chế độ Thủy Chiến Xích Bích đã chính thức khai mở cuối tuần này!"
              />
            </label>
            <button type="button" class="button button-secondary" :disabled="saving" @click="saveSystemConfig('Đã cập nhật Banner Sảnh Chính!')">
              <Save :size="14" /> Lưu Banner
            </button>
          </div>
        </div>

        <div class="admin-card">
          <header class="card-head">
            <div>
              <h3><Megaphone :size="16" /> Phát Loa Kênh Chat Thế Giới</h3>
              <p class="muted">Gửi tin nhắn hệ thống nổi bật tức thì vào Kênh Thế Giới của mọi người chơi.</p>
            </div>
          </header>

          <form class="form-stack" @submit.prevent="sendWorldBroadcast">
            <label class="field">
              <span>Nội dung thông báo</span>
              <textarea
                v-model="broadcastText"
                rows="3"
                maxlength="320"
                placeholder="Nhập thông báo khẩn, lịch sự kiện, tặng quà server..."
              />
            </label>
            <button type="submit" class="button button-primary" :disabled="broadcasting || !broadcastText.trim()">
              <Megaphone :size="14" /> {{ broadcasting ? 'Đang phát...' : 'Phát Tới Chat Thế Giới' }}
            </button>
          </form>
        </div>
      </div>
    </div>

    <!-- ================================================================ -->
    <!-- TAB 2: QUẢN LÝ TÀI KHOẢN NGƯỜI CHƠI                              -->
    <!-- ================================================================ -->
    <div v-else-if="activeTab === 'USERS'" class="admin-section-grid">
      <div class="admin-card">
        <div class="user-toolbar">
          <form class="search-form" @submit.prevent="fetchUsers(1)">
            <div class="search-input-wrap">
              <Search :size="15" />
              <input v-model="userQuery" type="text" placeholder="Tìm theo tên, @username, email..." />
            </div>
            <select v-model="userRoleFilter" @change="fetchUsers(1)">
              <option value="ALL">Mọi quyền</option>
              <option value="ADMIN">ADMIN</option>
              <option value="KING">KING</option>
              <option value="PLAYER">PLAYER</option>
            </select>
            <select v-model="userStatusFilter" @change="fetchUsers(1)">
              <option value="ALL">Mọi trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="BANNED">Đang bị khóa</option>
            </select>
            <button type="submit" class="button button-secondary sm">Tìm</button>
            <button type="button" class="button button-primary sm" @click="openCreateAccountModal">
              <UserPlus :size="14" /> Tạo Tài Khoản / Admin
            </button>
          </form>
        </div>

        <LoadingState v-if="loadingUsers && !usersList.length" />

        <div v-else class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Quyền &amp; Trạng thái</th>
                <th>Rank</th>
                <th>Tài sản</th>
                <th>Võ Tướng / Trận</th>
                <th>Đăng nhập gần nhất</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="u in usersList" :key="u.id" :class="{ banned: !u.isActive }">
                <td>
                  <div class="u-cell">
                    <i class="on-dot" :class="{ on: u.isOnline }" />
                    <UserAvatar :src="u.avatarUrl" :name="u.displayName" :size="32" />
                    <div>
                      <b>{{ u.displayName }}</b>
                      <small class="muted">@{{ u.username }}<template v-if="u.email"> · {{ u.email }}</template></small>
                    </div>
                  </div>
                </td>
                <td>
                  <div class="pill-stack">
                    <span class="role-tag" :class="u.systemRole.toLowerCase()">{{ u.systemRole }}</span>
                    <span class="state-tag" :class="u.isActive ? 'ok' : 'ban'">
                      {{ u.isActive ? 'Hoạt động' : 'Bị khóa' }}
                    </span>
                  </div>
                </td>
                <td>
                  <b :style="{ color: u.rankColor }">{{ u.rankIcon }} {{ u.rankTier }}</b>
                  <small class="muted"> {{ u.rankStars }}★ · {{ u.rankPoints }}đ</small>
                </td>
                <td>
                  <div class="asset-mini">
                    <span>🪙 {{ u.gold.toLocaleString('vi-VN') }}</span>
                    <span>🎟️ {{ u.tickets }}</span>
                    <span>🪷 {{ u.reviveElixirs }}</span>
                  </div>
                </td>
                <td>
                  <b>{{ u.ownedHeroCount }}</b> tướng
                  <span v-if="u.fallenHeroCount > 0" class="fallen-mini">({{ u.fallenHeroCount }} tử)</span>
                  <small class="muted"> · {{ u.totalMatches }} trận</small>
                </td>
                <td><small class="muted">{{ formatDate(u.lastLoginAt || u.createdAt) }}</small></td>
                <td>
                  <div class="row-actions">
                    <button type="button" class="button button-secondary xs" @click="openUserEditor(u)">
                      Quản lý
                    </button>
                    <button
                      v-if="u.id !== auth.user?.id"
                      type="button"
                      class="button xs"
                      :class="u.isActive ? 'button-danger' : 'button-ghost'"
                      :title="u.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'"
                      @click="quickToggleBan(u)"
                    >
                      <UserX v-if="u.isActive" :size="13" />
                      <UserCheck v-else :size="13" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="totalUserPages > 1" class="pager">
          <button type="button" class="button button-ghost sm" :disabled="userPage <= 1" @click="fetchUsers(userPage - 1)">Trước</button>
          <span>Trang {{ userPage }} / {{ totalUserPages }} ({{ userTotal }} tài khoản)</span>
          <button type="button" class="button button-ghost sm" :disabled="userPage >= totalUserPages" @click="fetchUsers(userPage + 1)">Sau</button>
        </div>
      </div>
    </div>

    <!-- ================================================================ -->
    <!-- TAB 3: QUẢN LÝ MÙA GIẢI                                          -->
    <!-- ================================================================ -->
    <div v-else-if="activeTab === 'SEASON'" class="admin-section-grid">
      <div class="admin-two-col">
        <div class="admin-card">
          <header class="card-head">
            <div>
              <h3><Trophy :size="16" /> Thông Tin Mùa Giải Hiện Tại</h3>
              <p class="muted">Chỉnh tên mùa, khẩu hiệu hoặc theo dõi tiến độ thống nhất 22 vùng.</p>
            </div>
            <span v-if="seasonData" class="season-num-pill">Mùa #{{ seasonData.seasonNumber }}</span>
          </header>

          <form class="form-stack" @submit.prevent="handleSaveSeason">
            <label class="field">
              <span>Tên Mùa Giải</span>
              <input v-model="seasonDraft.name" type="text" maxlength="100" placeholder="VD: Mùa 1 · Khởi Tranh Tam Quốc" />
            </label>
            <label class="field">
              <span>Mô tả ngắn</span>
              <input v-model="seasonDraft.subtitle" type="text" maxlength="180" placeholder="VD: 22 vùng đất — Ai sẽ lên ngôi Thiên Tử?" />
            </label>
            <div v-if="seasonData" class="season-meta-row">
              <span>Trạng thái: <b>{{ seasonData.status || 'ACTIVE' }}</b></span>
              <span>Tổng trận mùa: <b>{{ seasonData.totalBattles || 0 }}</b></span>
              <span>Thế lực dẫn đầu: <b>{{ seasonEmpires[0]?.name || 'Chưa phân thắng bại' }}</b></span>
            </div>
            <button type="submit" class="button button-primary" :disabled="saving">
              <Save :size="14" /> Lưu Thông Tin Mùa
            </button>
          </form>
        </div>

        <div class="admin-card danger-card">
          <header class="card-head">
            <div>
              <h3><RotateCcw :size="16" /> Điều Khiển Chu Kỳ Mùa Giải</h3>
              <p class="muted">Các thao tác cấp cao ảnh hưởng trực tiếp tới bản đồ Thế Lực toàn server.</p>
            </div>
          </header>

          <div class="form-stack">
            <button type="button" class="button button-secondary" :disabled="saving" @click="handleAdvanceSeason">
              <Crown :size="15" /> Chuyển Sang Mùa Giải Tiếp Theo (Lưu Sử Sách)
            </button>

            <div class="reset-box">
              <label class="bypass-toggle">
                <input v-model="clearHallOfFameOnReset" type="checkbox" />
                <span>Xóa luôn Đại Điện Danh Vọng (Hall of Fame) khi đặt lại</span>
              </label>
              <button type="button" class="button button-danger" :disabled="saving" @click="handleResetSeason">
                <RotateCcw :size="15" /> Đặt Lại Bản Đồ Mùa Hiện Tại
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ================================================================ -->
    <!-- TAB 4: PHÒNG ĐẤU ONLINE & BẢO TRÌ HỆ THỐNG                       -->
    <!-- ================================================================ -->
    <div v-else class="admin-section-grid">
      <div class="admin-two-col">
        <div class="admin-card">
          <header class="card-head">
            <div>
              <h3><Shield :size="16" /> Chế Độ Bảo Trì Toàn Server</h3>
              <p class="muted">Khi bật, toàn bộ người chơi thường sẽ bị khóa mọi chế độ chơi và thấy thông báo bảo trì. Tài khoản ADMIN vẫn vào được bình thường.</p>
            </div>
            <label class="bypass-toggle">
              <input v-model="configDraft.maintenanceMode.enabled" type="checkbox" :disabled="saving" @change="handleToggleMaintenance" />
              <span>{{ configDraft.maintenanceMode.enabled ? 'ĐANG BẢO TRÌ' : 'Tắt bảo trì' }}</span>
            </label>
          </header>

          <div class="form-stack">
            <label class="field">
              <span>Thông điệp bảo trì</span>
              <textarea
                v-model="configDraft.maintenanceMode.message"
                rows="3"
                maxlength="240"
                placeholder="Hệ thống đang bảo trì nâng cấp định kỳ..."
              />
            </label>
            <div class="row-actions">
              <button type="button" class="button button-primary" :disabled="saving" @click="saveSystemConfig('Đã cập nhật trạng thái bảo trì!')">
                <Save :size="14" /> Lưu Chế Độ Bảo Trì
              </button>
              <button type="button" class="button button-secondary" :disabled="saving" @click="refreshLeaderboardCache">
                <RefreshCw :size="14" /> Làm Mới Cache BXH
              </button>
            </div>
          </div>
        </div>

        <div class="admin-card">
          <header class="card-head">
            <div>
              <h3><Swords :size="16" /> Phòng Đấu Online Đang Mở ({{ roomsList.length }})</h3>
              <p class="muted">Kiểm tra &amp; giải tán phòng bị kẹt bất cứ lúc nào.</p>
            </div>
            <button type="button" class="button button-ghost sm" :disabled="loadingRooms" @click="fetchRoomsAdmin">
              <RefreshCw :size="14" :class="{ spin: loadingRooms }" />
            </button>
          </header>

          <div v-if="!roomsList.length" class="empty-mini muted">Hiện không có phòng đấu nào đang mở.</div>
          <div v-else class="rooms-mini-list">
            <article v-for="rm in roomsList" :key="rm.id" class="rm-item">
              <div>
                <b>[{{ rm.code }}] {{ rm.name }}</b>
                <small class="muted">Chủ phòng: {{ rm.hostDisplayName }} · {{ rm.playerCount }}/{{ rm.maxPlayers }} người · {{ rm.status }}</small>
              </div>
              <button type="button" class="button button-danger xs" :disabled="saving" @click="forceCloseRoom(rm)">
                <Trash2 :size="13" /> Giải tán
              </button>
            </article>
          </div>
        </div>
      </div>
    </div>

    <!-- ================================================================ -->
    <!-- MODAL TẠO TÀI KHOẢN / ADMIN MỚI (CHỈ ADMIN ĐƯỢC PHÉP TẠO)        -->
    <!-- ================================================================ -->
    <div v-if="showCreateAccountModal" class="modal-backdrop" @click.self="showCreateAccountModal = false">
      <div class="modal-box panel user-edit-modal" style="max-width: 520px">
        <header class="uem-head">
          <div>
            <span class="eyebrow">CẤP TÀI KHOẢN NỘI BỘ</span>
            <h3><UserPlus :size="18" class="gold-ico" /> Tạo Tài Khoản / Admin Mới</h3>
          </div>
          <button type="button" class="icon-button" @click="showCreateAccountModal = false"><X :size="18" /></button>
        </header>

        <form class="form-stack" @submit.prevent="submitCreateAccount">
          <p class="muted" style="margin:0; font-size:12.5px">
            Tài khoản tạo tại đây sẽ đăng nhập qua cùng cổng đăng nhập bình thường; hệ thống tự động nhận diện quyền (ADMIN / KING / PLAYER).
          </p>
          <div class="uem-grid-2">
            <label class="field">
              <span>Tên đăng nhập *</span>
              <input v-model="createAccountDraft.username" type="text" required minlength="3" maxlength="32" placeholder="vd: admin_mod01" />
            </label>
            <label class="field">
              <span>Vai trò hệ thống *</span>
              <select v-model="createAccountDraft.systemRole">
                <option value="ADMIN">ADMIN (Quản Trị Viên)</option>
                <option value="KING">KING (Hoàng Đế / VIP)</option>
                <option value="PLAYER">PLAYER (Người chơi)</option>
              </select>
            </label>
          </div>
          <label class="field">
            <span>Tên hiển thị *</span>
            <input v-model="createAccountDraft.displayName" type="text" required maxlength="80" placeholder="vd: Quản Trị Viên 02" />
          </label>
          <label class="field">
            <span>Mật khẩu * (tối thiểu 6 ký tự)</span>
            <input v-model="createAccountDraft.password" type="password" required minlength="6" maxlength="100" placeholder="Nhập mật khẩu mạnh..." />
          </label>
          <label class="field">
            <span>Email (tùy chọn)</span>
            <input v-model="createAccountDraft.email" type="email" placeholder="admin@example.com" />
          </label>
          <div class="row-actions" style="justify-content:flex-end; margin-top:4px">
            <button type="button" class="button button-ghost sm" @click="showCreateAccountModal = false">Hủy</button>
            <button type="submit" class="button button-primary sm" :disabled="saving">
              <Check :size="14" /> {{ saving ? 'Đang tạo...' : 'Xác Nhận Tạo Tài Khoản' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- ================================================================ -->
    <!-- MODAL QUẢN LÝ CHI TIẾT 1 TÀI KHOẢN                               -->
    <!-- ================================================================ -->
    <div v-if="selectedUser" class="modal-backdrop" @click.self="closeUserEditor">
      <div class="modal-box panel user-edit-modal">
        <header class="uem-head">
          <div class="u-cell">
            <UserAvatar :src="selectedUser.avatarUrl" :name="selectedUser.displayName" :size="44" />
            <div>
              <span class="eyebrow">QUẢN LÝ TÀI KHOẢN</span>
              <h3>{{ selectedUser.displayName }} <small class="muted">@{{ selectedUser.username }}</small></h3>
            </div>
          </div>
          <button type="button" class="icon-button" @click="closeUserEditor"><X :size="18" /></button>
        </header>

        <div class="uem-body">
          <!-- 1. Thông tin & Quyền -->
          <section class="uem-block">
            <h4><Shield :size="14" /> Quyền Hạn &amp; Trạng Thái</h4>
            <div class="uem-grid-2">
              <label class="field">
                <span>Tên hiển thị</span>
                <input v-model="editUserDraft.displayName" type="text" maxlength="80" />
              </label>
              <label class="field">
                <span>Vai trò hệ thống</span>
                <select v-model="editUserDraft.systemRole">
                  <option value="PLAYER">PLAYER (Người chơi)</option>
                  <option value="KING">KING (Hoàng Đế / VIP)</option>
                  <option value="ADMIN">ADMIN (Quản Trị Viên)</option>
                </select>
              </label>
            </div>
            <div class="uem-checks">
              <label class="bypass-toggle">
                <input v-model="editUserDraft.isActive" type="checkbox" :disabled="selectedUser.id === auth.user?.id" />
                <span>Tài khoản đang hoạt động (bỏ tick để Khóa)</span>
              </label>
              <label class="bypass-toggle">
                <input v-model="editUserDraft.clearAvatar" type="checkbox" />
                <span>Xóa ảnh đại diện hiện tại</span>
              </label>
            </div>
            <button type="button" class="button button-primary sm" :disabled="saving" @click="saveUserAccount">
              <Check :size="14" /> Lưu Quyền &amp; Thông Tin
            </button>
          </section>

          <!-- 2. Cấp / Điều chỉnh Tài Nguyên & Tướng -->
          <section class="uem-block">
            <h4><Gift :size="14" /> Cấp / Điều Chỉnh Tài Nguyên &amp; Võ Tướng (Số âm để trừ)</h4>
            <div class="uem-grid-3">
              <label class="field">
                <span>🪙 Vàng (hiện: {{ selectedUser.gold.toLocaleString('vi-VN') }})</span>
                <input v-model.number="editUserDraft.goldDelta" type="number" step="100" />
              </label>
              <label class="field">
                <span>🎟️ Lệnh Chiêu Mộ (hiện: {{ selectedUser.tickets }})</span>
                <input v-model.number="editUserDraft.ticketsDelta" type="number" />
              </label>
              <label class="field">
                <span>💎 Mảnh Vạn Năng (hiện: {{ selectedUser.universalShards }})</span>
                <input v-model.number="editUserDraft.universalShardsDelta" type="number" />
              </label>
              <label class="field">
                <span>⚒️ Đá Rèn (hiện: {{ selectedUser.forgeStones }})</span>
                <input v-model.number="editUserDraft.forgeStonesDelta" type="number" />
              </label>
              <label class="field">
                <span>🪷 Hoàn Hồn Đan (hiện: {{ selectedUser.reviveElixirs }})</span>
                <input v-model.number="editUserDraft.reviveElixirsDelta" type="number" />
              </label>
              <label class="field">
                <span>👑 Tặng trực tiếp Võ Tướng</span>
                <select v-model="editUserDraft.unlockHeroId">
                  <option value="">-- Không tặng --</option>
                  <option v-for="h in heroesCatalog" :key="h.id" :value="h.id">[{{ h.rarity }}] {{ h.name }}</option>
                </select>
              </label>
            </div>
            <label class="bypass-toggle">
              <input v-model="editUserDraft.reviveAllFallenHeroes" type="checkbox" />
              <span>🪷 Hồi sinh toàn bộ tướng đang tử trận ({{ selectedUser.fallenHeroCount }} tướng)</span>
            </label>
            <button type="button" class="button button-secondary sm" :disabled="saving" @click="submitUserGrant">
              <Gift :size="14" /> Thực Thi Cấp Phát
            </button>
          </section>

          <!-- 3. Điều chỉnh Rank -->
          <section class="uem-block">
            <h4><Trophy :size="14" /> Điều Chỉnh Bậc Rank</h4>
            <div class="uem-grid-3">
              <label class="field">
                <span>Bậc Rank</span>
                <select v-model="editUserDraft.rankTier">
                  <option v-for="rt in RANK_TIERS" :key="rt.code" :value="rt.code">{{ rt.icon }} {{ rt.name }}</option>
                </select>
              </label>
              <label class="field">
                <span>Số sao (0–5)</span>
                <input v-model.number="editUserDraft.rankStars" type="number" min="0" max="5" />
              </label>
              <label class="field">
                <span>Điểm tinh anh (0–999)</span>
                <input v-model.number="editUserDraft.rankPoints" type="number" min="0" max="999" />
              </label>
            </div>
            <div class="row-actions">
              <button type="button" class="button button-secondary sm" :disabled="saving" @click="submitUserRank(false)">
                <Save :size="14" /> Lưu Rank
              </button>
              <button type="button" class="button button-ghost sm" :disabled="saving" @click="submitUserRank(true)">
                <RotateCcw :size="14" /> Reset về Sắt 0★
              </button>
            </div>
          </section>

          <!-- 4. Xóa tài khoản test -->
          <section v-if="selectedUser.id !== auth.user?.id && selectedUser.systemRole !== 'ADMIN'" class="uem-block danger">
            <div class="row-between">
              <div>
                <b>Xóa vĩnh viễn tài khoản</b>
                <small class="muted">Dùng để dọn tài khoản test/rác. Mọi dữ liệu tướng, lịch sử, rank của tài khoản này sẽ bị xóa.</small>
              </div>
              <button type="button" class="button button-danger sm" :disabled="saving" @click="deleteUserAccount(selectedUser)">
                <Trash2 :size="14" /> Xóa tài khoản
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.admin-shell {
  padding: 20px 22px;
  display: grid;
  gap: 16px;
}

.admin-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.admin-title-group {
  display: flex;
  align-items: center;
  gap: 14px;
}

.admin-title-group h2 {
  margin: 2px 0 0;
  font-size: clamp(20px, 2.2vw, 26px);
  color: var(--gold-light);
  display: flex;
  align-items: center;
  gap: 8px;
}

.gold-ico {
  color: var(--gold);
}

.admin-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
  gap: 10px;
}

.kpi-card {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: rgba(13, 18, 28, 0.86);
  display: grid;
  gap: 3px;
}

.kpi-card small {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}

.kpi-card b {
  font-family: var(--font-display);
  font-size: 22px;
  color: #fff6de;
}

.kpi-card span {
  font-size: 11.5px;
  color: var(--muted);
}

.kpi-card.online {
  border-color: rgba(34, 197, 94, 0.42);
}

.kpi-card.online b {
  color: #4ade80;
}

.kpi-card.gold {
  border-color: rgba(230, 184, 92, 0.42);
}

.kpi-card.gold b {
  color: var(--gold-light);
}

.kpi-card.danger {
  border-color: rgba(239, 68, 68, 0.52);
  background: rgba(68, 18, 22, 0.55);
}

.kpi-card.danger b {
  color: #f87171;
}

.admin-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 7px;
  padding: 5px;
  border-radius: var(--radius-chamfer);
  border: 1px solid var(--line);
  background: rgba(10, 14, 22, 0.86);
  justify-self: start;
  max-width: 100%;
}

.admin-tabs button {
  min-height: 38px;
  padding: 0 15px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  background: rgba(24, 31, 46, 0.72);
  color: #d6cbb8;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.admin-tabs button:hover {
  color: #fff;
  border-color: rgba(230, 184, 92, 0.55);
}

.admin-tabs button.active {
  color: #fff9ec;
  border-color: var(--gold);
  background: linear-gradient(120deg, #9a6412, #d49622);
}

.admin-section-grid {
  display: grid;
  gap: 14px;
}

.admin-two-col {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 14px;
}

.admin-card {
  padding: 16px 18px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: rgba(14, 19, 30, 0.88);
  display: grid;
  gap: 14px;
  align-content: start;
}

.admin-card.danger-card {
  border-color: rgba(239, 68, 68, 0.35);
}

.card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.card-head h3 {
  margin: 0;
  font-size: 16px;
  color: var(--gold-light);
  display: flex;
  align-items: center;
  gap: 7px;
}

.card-head p {
  margin: 4px 0 0;
  font-size: 12.5px;
}

.card-foot {
  display: flex;
  justify-content: flex-end;
  padding-top: 8px;
  border-top: 1px solid var(--line);
}

.bypass-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: #f4ebd8;
  cursor: pointer;
}

.modes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 10px;
}

.mode-row {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid rgba(34, 197, 94, 0.32);
  background: rgba(16, 28, 30, 0.55);
  display: grid;
  gap: 9px;
}

.mode-row.locked {
  border-color: rgba(245, 158, 11, 0.42);
  background: rgba(40, 24, 16, 0.52);
}

.mode-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.mode-cat {
  display: block;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}

.mode-row-top b {
  font-size: 13.5px;
  color: #fff6de;
}

.toggle-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
  border: 1px solid transparent;
  flex-shrink: 0;
}

.toggle-pill.on {
  background: rgba(22, 163, 74, 0.22);
  border-color: rgba(74, 222, 128, 0.55);
  color: #86efac;
}

.toggle-pill.off {
  background: rgba(220, 38, 38, 0.22);
  border-color: rgba(248, 113, 113, 0.55);
  color: #fca5a5;
}

.mode-note-input {
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: rgba(8, 12, 20, 0.65);
  color: #e6dcc8;
  font-size: 12px;
}

.form-stack {
  display: grid;
  gap: 11px;
}

.form-stack textarea {
  width: 100%;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: rgba(8, 12, 20, 0.65);
  color: var(--ink);
  font-family: inherit;
  font-size: 13px;
  resize: vertical;
}

.user-toolbar .search-form {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.search-input-wrap {
  flex: 1 1 220px;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: rgba(8, 12, 20, 0.68);
  color: var(--muted);
}

.search-input-wrap input {
  flex: 1;
  background: transparent;
  border: 0;
  color: var(--ink);
  outline: 0;
  font-size: 13px;
}

.user-toolbar select {
  height: 38px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: rgba(8, 12, 20, 0.78);
  color: var(--ink);
  font-size: 12.5px;
}

.table-wrap {
  overflow-x: auto;
}

.admin-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}

.admin-table th,
.admin-table td {
  padding: 10px;
  text-align: left;
  border-bottom: 1px solid var(--line);
  vertical-align: middle;
}

.admin-table th {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}

.admin-table tr.banned {
  opacity: 0.65;
  background: rgba(127, 29, 29, 0.14);
}

.u-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.u-cell b {
  display: block;
  color: #fff6de;
}

.on-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #475569;
  flex-shrink: 0;
}

.on-dot.on {
  background: #22c55e;
}

.pill-stack {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.role-tag,
.state-tag {
  padding: 2px 7px;
  border-radius: 99px;
  font-size: 10.5px;
  font-weight: 800;
}

.role-tag.admin {
  background: rgba(234, 179, 8, 0.22);
  color: #fde047;
  border: 1px solid rgba(250, 204, 21, 0.45);
}

.role-tag.king {
  background: rgba(168, 85, 247, 0.22);
  color: #e9d5ff;
  border: 1px solid rgba(192, 132, 252, 0.45);
}

.role-tag.player {
  background: rgba(148, 163, 184, 0.14);
  color: #cbd5e1;
}

.state-tag.ok {
  background: rgba(34, 197, 94, 0.16);
  color: #86efac;
}

.state-tag.ban {
  background: rgba(239, 68, 68, 0.2);
  color: #fca5a5;
}

.asset-mini {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: #f4ebd8;
}

.fallen-mini {
  color: #f87171;
  font-weight: 700;
  font-size: 11.5px;
}

.row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.button.xs {
  min-height: 30px;
  padding: 0 9px;
  font-size: 11.5px;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  font-size: 12.5px;
  color: var(--muted);
}

.season-num-pill {
  padding: 4px 11px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 800;
  color: #fde047;
  background: rgba(234, 179, 8, 0.2);
  border: 1px solid rgba(250, 204, 21, 0.45);
}

.season-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12.5px;
  color: var(--muted);
}

.season-meta-row b {
  color: #fff6de;
}

.reset-box {
  padding: 12px;
  border-radius: 10px;
  border: 1px dashed rgba(239, 68, 68, 0.45);
  display: grid;
  gap: 10px;
}

.rooms-mini-list {
  display: grid;
  gap: 8px;
}

.rm-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: rgba(10, 14, 22, 0.72);
}

.rm-item b {
  display: block;
  font-size: 13px;
  color: #fff6de;
}

.empty-mini {
  padding: 20px;
  text-align: center;
  font-size: 13px;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  background: rgba(5, 8, 15, 0.84);
  display: grid;
  place-items: center;
  padding: 16px;
}

.user-edit-modal {
  width: min(720px, 100%);
  max-height: 90vh;
  overflow-y: auto;
  padding: 20px 22px;
  display: grid;
  gap: 14px;
  background: var(--modal-surface);
}

.uem-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.uem-head h3 {
  margin: 2px 0 0;
  font-size: 19px;
}

.uem-body {
  display: grid;
  gap: 12px;
}

.uem-block {
  padding: 13px 15px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: rgba(12, 16, 26, 0.78);
  display: grid;
  gap: 10px;
}

.uem-block.danger {
  border-color: rgba(239, 68, 68, 0.42);
}

.uem-block h4 {
  margin: 0;
  font-size: 13.5px;
  color: var(--gold-light);
  display: flex;
  align-items: center;
  gap: 6px;
}

.uem-grid-2 {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
}

.uem-grid-3 {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
  gap: 10px;
}

.uem-checks {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
}

.row-between {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.row-between b {
  display: block;
  color: #fca5a5;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 720px) {
  .admin-shell {
    padding: 14px;
  }
  .admin-two-col {
    grid-template-columns: 1fr;
  }
  .modes-grid {
    grid-template-columns: 1fr;
  }
}
</style>
