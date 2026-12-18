const ACTIVE_MATCH_KEY = 'active_match_state';
const MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 giờ

export function saveActiveMatchState(record) {
  if (!record || typeof record !== 'object') return false;
  try {
    const payload = {
      ...record,
      updatedAt: Date.now(),
    };
    localStorage.setItem(ACTIVE_MATCH_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadActiveMatchState(userId = null) {
  try {
    const raw = localStorage.getItem(ACTIVE_MATCH_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || !data.snapshot) return null;
    if (userId && data.userId && data.userId !== userId) return null;
    if (Date.now() - Number(data.updatedAt || data.startedAt || 0) > MAX_AGE_MS) {
      localStorage.removeItem(ACTIVE_MATCH_KEY);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function clearActiveMatchState() {
  try {
    localStorage.removeItem(ACTIVE_MATCH_KEY);
  } catch {
    // ignore
  }
}
