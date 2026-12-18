import jwt from 'jsonwebtoken';
import pool from '../config/db.js';

function getJwtSecret() {
  return process.env.JWT_SECRET || 'dev-fallback-secret-change-me';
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

export async function findUserById(id) {
  const [rows] = await pool.query(
    'SELECT id, username, email, display_name, avatar_url, preferred_language, system_role, is_active, created_at, last_login_at FROM users WHERE id = ? LIMIT 1',
    [id],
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
    const userRow = await findUserById(payload.sub);
    if (!userRow || !userRow.is_active) {
      return res.status(401).json({ code: 'SESSION_INVALID', message: 'Phiên đăng nhập không hợp lệ hoặc tài khoản đã bị khóa.' });
    }
    req.user = serializeUser(userRow);
    next();
  } catch (err) {
    return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
  }
}
