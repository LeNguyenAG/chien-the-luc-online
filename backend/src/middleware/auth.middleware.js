import jwt from 'jsonwebtoken';
import pool from '../config/db.js';

let warnedWeakSecret = false;
function getJwtSecret() {
  const secret = String(process.env.JWT_SECRET || '').trim();
  if (!secret) {
    if (process.env.NODE_ENV === 'production' && !warnedWeakSecret) {
      warnedWeakSecret = true;
      console.error('[SECURITY WARNING] JWT_SECRET chưa được cấu hình trên production! Hãy đặt JWT_SECRET mạnh ngay trên Render.');
    }
    return 'dev-fallback-secret-change-me';
  }
  return secret;
}

function getJwtExpiresIn() {
  return process.env.JWT_EXPIRES_IN || '7d';
}

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      systemRole: user.system_role || user.systemRole || 'PLAYER',
    },
    getJwtSecret(),
    { expiresIn: getJwtExpiresIn() },
  );
}

export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

export function serializeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email || null,
    displayName: row.display_name,
    avatarUrl: row.avatar_url || null,
    preferredLanguage: row.preferred_language || 'vi',
    systemRole: row.system_role,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

const AUTH_USER_CACHE_TTL_MS = 15000; // Cache thông tin auth nhẹ 15s (không chứa avatar 500KB) -> giảm ~90% query lặp
const AUTH_USER_CACHE_MAX = 1500;
const authUserCache = new Map(); // userId -> { row, expiresAt }

export function invalidateAuthUserCache(userId) {
  if (userId) authUserCache.delete(String(userId));
}

export async function findUserById(id, { includeAvatar = true } = {}) {
  const uid = String(id || '').trim();
  if (!uid) return null;

  if (!includeAvatar) {
    const now = Date.now();
    const cached = authUserCache.get(uid);
    if (cached && now < cached.expiresAt) return cached.row;
    const [rows] = await pool.query(
      'SELECT id, username, email, display_name, preferred_language, system_role, is_active, created_at, last_login_at FROM users WHERE id = ? LIMIT 1',
      [uid],
    );
    const row = rows[0] || null;
    if (row) {
      if (authUserCache.size >= AUTH_USER_CACHE_MAX) {
        let drop = 200;
        for (const k of authUserCache.keys()) {
          authUserCache.delete(k);
          drop -= 1;
          if (drop <= 0) break;
        }
      }
      authUserCache.set(uid, { row, expiresAt: now + AUTH_USER_CACHE_TTL_MS });
    }
    return row;
  }

  const [rows] = await pool.query(
    'SELECT id, username, email, display_name, avatar_url, preferred_language, system_role, is_active, created_at, last_login_at FROM users WHERE id = ? LIMIT 1',
    [uid],
  );
  return rows[0] || null;
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ code: 'AUTH_REQUIRED', message: 'Vui lòng đăng nhập để tiếp tục.' });
    }
    const payload = verifyToken(token);
    const userRow = await findUserById(payload.sub, { includeAvatar: false });
    if (!userRow || !userRow.is_active) {
      return res.status(401).json({ code: 'SESSION_INVALID', message: 'Phiên đăng nhập không hợp lệ hoặc tài khoản đã bị khóa.' });
    }
    req.user = serializeUser(userRow);
    next();
  } catch (err) {
    return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.systemRole !== 'ADMIN') {
    return res.status(403).json({
      code: 'ADMIN_REQUIRED',
      message: 'Chỉ quản trị viên (ADMIN) mới có quyền thực hiện thao tác này.',
    });
  }
  return next();
}
