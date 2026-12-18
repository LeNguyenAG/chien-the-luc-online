import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { requireAuth, serializeUser, signToken } from '../middleware/auth.middleware.js';

const router = Router();
const SALT_ROUNDS = 10;

router.post('/register', async (req, res) => {
  try {
    const rawUsername = String(req.body?.username || '').trim().toLowerCase();
    const rawDisplayName = String(req.body?.displayName || '').trim();
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!/^[a-z0-9_.-]{3,32}$/.test(rawUsername)) {
      return res.status(400).json({
        message: 'Tên đăng nhập phải từ 3–32 ký tự (chỉ gồm chữ thường, số, _, ., -).',
      });
    }
    if (password.length < 6 || password.length > 100) {
      return res.status(400).json({ message: 'Mật khẩu phải từ 6 ký tự trở lên.' });
    }
    const displayName = (rawDisplayName || rawUsername).slice(0, 80);
    const email = rawEmail || null;

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Địa chỉ email không hợp lệ.' });
    }

    const [existing] = await pool.query(
      email
        ? 'SELECT id, username, email FROM users WHERE username = ? OR email = ? LIMIT 1'
        : 'SELECT id, username, email FROM users WHERE username = ? LIMIT 1',
      email ? [rawUsername, email] : [rawUsername],
    );
    if (existing.length) {
      const dup = existing[0];
      const msg = dup.username === rawUsername
        ? 'Tên đăng nhập này đã có người sử dụng.'
        : 'Email này đã được đăng ký.';
      return res.status(409).json({ message: msg });
    }

    // Tài khoản đầu tiên trong hệ thống được cấp quyền ADMIN để quản lý mùa giải
    const [countRows] = await pool.query('SELECT COUNT(*) AS total FROM users');
    const isFirstUser = Number(countRows[0]?.total || 0) === 0;
    const systemRole = isFirstUser ? 'ADMIN' : 'PLAYER';

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    await pool.query(
      `INSERT INTO users (id, username, email, display_name, password_hash, system_role, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(3))`,
      [id, rawUsername, email, displayName, passwordHash, systemRole],
    );

    const [rows] = await pool.query(
      'SELECT id, username, email, display_name, system_role, is_active, created_at, last_login_at FROM users WHERE id = ? LIMIT 1',
      [id],
    );
    const user = serializeUser(rows[0]);
    const token = signToken(rows[0]);

    return res.status(201).json({ token, user });
  } catch (err) {
    console.error('[AUTH REGISTER]', err);
    return res.status(500).json({ message: 'Không thể đăng ký tài khoản lúc này.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const identifier = String(req.body?.username || req.body?.email || req.body?.identifier || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
    }

    const [rows] = await pool.query(
      'SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1',
      [identifier, identifier],
    );
    const row = rows[0];
    if (!row) {
      return res.status(401).json({ message: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
    }
    if (!row.is_active) {
      return res.status(403).json({ message: 'Tài khoản này đang bị tạm khóa.' });
    }

    const matched = await bcrypt.compare(password, row.password_hash);
    if (!matched) {
      return res.status(401).json({ message: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
    }

    await pool.query('UPDATE users SET last_login_at = NOW(3) WHERE id = ?', [row.id]);
    row.last_login_at = new Date();

    const user = serializeUser(row);
    const token = signToken(row);
    return res.json({ token, user });
  } catch (err) {
    console.error('[AUTH LOGIN]', err);
    return res.status(500).json({ message: 'Không thể đăng nhập lúc này.' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  return res.json({ user: req.user });
});

export default router;
