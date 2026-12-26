import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { findUserById, invalidateAuthUserCache, requireAuth, serializeUser, signToken } from '../middleware/auth.middleware.js';
import { createRateLimiter } from '../middleware/rateLimit.middleware.js';
import { sendPasswordResetEmail } from '../services/mail.service.js';
import { broadcastRoom, broadcastRooms } from '../services/room.service.js';
import { getHeroAvatarByUrl } from '../../../src/data/generalsRoster.data.js';
import { getGlobalChatLeaderboardEntries } from '../services/worldChat.service.js';
import { invalidateLeaderboardCache } from './rank.routes.js';

const router = Router();
const SALT_ROUNDS = 10;
const MAX_AVATAR_BYTES = 500 * 1024; // <= 500KB
const OTP_MAX_FAILS = 5;
const otpFailCountByEmail = new Map(); // email -> { count, expiresAt }

const loginLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 20,
  code: 'LOGIN_RATE_LIMITED',
  message: 'Bạn đăng nhập sai/thử quá nhiều lần, vui lòng chờ 5 phút.',
});
const registerLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  code: 'REGISTER_RATE_LIMITED',
  message: 'Tạo tài khoản quá nhanh từ địa chỉ này, vui lòng thử lại sau 15 phút.',
});
const forgotLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 4,
  code: 'OTP_RATE_LIMITED',
  message: 'Bạn đã yêu cầu gửi OTP quá nhiều lần, vui lòng chờ 15 phút.',
});
const resetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  code: 'RESET_RATE_LIMITED',
  message: 'Nhập sai mã khôi phục quá nhiều lần, vui lòng thử lại sau 15 phút.',
});

function hashOtpCode(code) {
  return crypto.createHash('sha256').update(String(code).trim()).digest('hex');
}

function validateAvatarInput(raw) {
  if (raw === null || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, message: 'Dữ liệu ảnh đại diện không hợp lệ.' };
  const val = raw.trim();
  if (!val) return { ok: true, value: null };

  const byteLen = Buffer.byteLength(val, 'utf8');
  if (byteLen > MAX_AVATAR_BYTES) {
    return { ok: false, code: 'AVATAR_TOO_LARGE', message: 'Ảnh đại diện vượt quá giới hạn 500KB. Vui lòng chọn ảnh nhỏ hơn.' };
  }
  const isDataUrl = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val);
  const isHttpUrl = /^https?:\/\/[^\s"'<>]{4,2000}$/i.test(val);
  const heroAvatar = getHeroAvatarByUrl(val);
  if (!isDataUrl && !isHttpUrl && !heroAvatar) {
    return { ok: false, code: 'AVATAR_INVALID', message: 'Ảnh đại diện phải là ảnh PNG/JPG/WebP/GIF hợp lệ, URL https hoặc ảnh Võ Tướng trong game.' };
  }
  return { ok: true, value: val, heroAvatar };
}

async function isDisplayNameTaken(displayName, excludeUserId = null) {
  const norm = String(displayName || '').trim().toLowerCase();
  if (!norm) return false;
  // Kiểm tra trùng với 34 tài khoản AI Toàn Cầu
  const aiMatch = getGlobalChatLeaderboardEntries().some(
    (ai) => String(ai.display_name || '').trim().toLowerCase() === norm,
  );
  if (aiMatch) return true;
  // Kiểm tra trùng với tài khoản người chơi thật trong DB (không phân biệt hoa/thường)
  const [rows] = excludeUserId
    ? await pool.query(
      'SELECT id FROM users WHERE LOWER(TRIM(display_name)) = ? AND id <> ? AND is_active = 1 LIMIT 1',
      [norm, excludeUserId],
    )
    : await pool.query(
      'SELECT id FROM users WHERE LOWER(TRIM(display_name)) = ? AND is_active = 1 LIMIT 1',
      [norm],
    );
  return rows.length > 0;
}

router.post('/register', registerLimiter, async (req, res) => {
  try {
    const rawUsername = String(req.body?.username || '').trim().toLowerCase();
    const rawDisplayName = String(req.body?.displayName || '').trim();
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!/^[a-z0-9_.-]{3,32}$/.test(rawUsername)) {
      return res.status(400).json({
        code: 'INVALID_USERNAME',
        message: 'Tên đăng nhập phải từ 3–32 ký tự (chỉ gồm chữ thường, số, _, ., -).',
      });
    }
    if (password.length < 6 || password.length > 100) {
      return res.status(400).json({ code: 'INVALID_PASSWORD_LENGTH', message: 'Mật khẩu phải từ 6 ký tự trở lên.' });
    }
    const displayName = (rawDisplayName || rawUsername).slice(0, 80);
    const email = rawEmail || null;

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ code: 'INVALID_EMAIL', message: 'Địa chỉ email không hợp lệ.' });
    }

    const [existing] = await pool.query(
      email
        ? 'SELECT id, username, email FROM users WHERE username = ? OR email = ? LIMIT 1'
        : 'SELECT id, username, email FROM users WHERE username = ? LIMIT 1',
      email ? [rawUsername, email] : [rawUsername],
    );
    if (existing.length) {
      const dup = existing[0];
      const isUser = dup.username === rawUsername;
      const msg = isUser
        ? 'Tên đăng nhập này đã có người sử dụng.'
        : 'Email này đã được đăng ký.';
      return res.status(409).json({ code: isUser ? 'USERNAME_EXISTS' : 'EMAIL_EXISTS', message: msg });
    }

    if (await isDisplayNameTaken(displayName)) {
      return res.status(409).json({
        code: 'DISPLAY_NAME_EXISTS',
        message: 'Tên hiển thị này đã có Thái Thú khác sử dụng. Vui lòng chọn tên khác.',
      });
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

    const row = await findUserById(id);
    const user = serializeUser(row);
    const token = signToken(row);

    return res.status(201).json({ token, user });
  } catch (err) {
    console.error('[AUTH REGISTER]', err);
    return res.status(500).json({ message: 'Không thể đăng ký tài khoản lúc này.' });
  }
});

router.post('/login', loginLimiter, async (req, res) => {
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
      return res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
    }
    if (!row.is_active) {
      return res.status(403).json({ code: 'ACCOUNT_DISABLED', message: 'Tài khoản này đang bị tạm khóa.' });
    }

    const matched = await bcrypt.compare(password, row.password_hash);
    if (!matched) {
      return res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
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
  try {
    const fullRow = await findUserById(req.user.id, { includeAvatar: true });
    return res.json({ user: fullRow ? serializeUser(fullRow) : req.user });
  } catch {
    return res.json({ user: req.user });
  }
});

async function handleUpdateProfile(req, res) {
  try {
    const uid = req.user.id;
    const body = req.body || {};
    const updates = [];
    const params = [];

    if (body.avatarUrl !== undefined || body.avatar_url !== undefined) {
      const check = validateAvatarInput(body.avatarUrl ?? body.avatar_url);
      if (!check.ok) return res.status(400).json({ code: check.code || 'AVATAR_INVALID', message: check.message });
      if (check.heroAvatar && !check.heroAvatar.isApprentice) {
        const [ownedRows] = await pool.query(
          'SELECT 1 FROM player_heroes WHERE user_id = ? AND hero_id = ? LIMIT 1',
          [uid, check.heroAvatar.heroId],
        );
        if (!ownedRows.length) {
          return res.status(403).json({
            code: 'HERO_AVATAR_LOCKED',
            message: `Bạn cần sở hữu tướng ${check.heroAvatar.name} mới có thể dùng ảnh đại diện này.`,
          });
        }
      }
      updates.push('avatar_url = ?');
      params.push(check.value);
    }

    if (body.displayName !== undefined) {
      const cleanName = String(body.displayName || '').trim().slice(0, 80);
      if (!cleanName) return res.status(400).json({ message: 'Tên hiển thị không được để trống.' });
      if (await isDisplayNameTaken(cleanName, uid)) {
        return res.status(409).json({
          code: 'DISPLAY_NAME_EXISTS',
          message: 'Tên hiển thị này đã có Thái Thú khác sử dụng. Vui lòng chọn tên khác.',
        });
      }
      updates.push('display_name = ?');
      params.push(cleanName);
    }

    if (body.email !== undefined) {
      const cleanEmail = String(body.email || '').trim().toLowerCase() || null;
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ message: 'Địa chỉ email không hợp lệ.' });
      }
      if (cleanEmail) {
        const [dup] = await pool.query('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1', [cleanEmail, uid]);
        if (dup.length) return res.status(409).json({ code: 'EMAIL_EXISTS', message: 'Email này đã được sử dụng bởi tài khoản khác.' });
      }
      updates.push('email = ?');
      params.push(cleanEmail);
    }

    if (body.preferredLanguage !== undefined) {
      const supportedLangs = ['vi', 'en', 'zh', 'ja', 'ko', 'th', 'es', 'fr'];
      const rawLang = String(body.preferredLanguage).toLowerCase();
      const lang = supportedLangs.includes(rawLang) ? rawLang : 'vi';
      updates.push('preferred_language = ?');
      params.push(lang);
    }

    if (updates.length) {
      await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, [...params, uid]);
      invalidateAuthUserCache(uid);
      invalidateLeaderboardCache();
    }

    const updated = await findUserById(uid);
    const io = req.app.get('io');
    if (io && updates.length) {
      const [rpRows] = await pool.query('SELECT room_id FROM room_players WHERE user_id = ?', [uid]);
      for (const rp of rpRows) {
        broadcastRoom(io, rp.room_id).catch(() => {});
      }
      if (rpRows.length) broadcastRooms(io).catch(() => {});
    }

    return res.json({ user: serializeUser(updated), message: 'Đã cập nhật hồ sơ thành công.' });
  } catch (err) {
    console.error('[AUTH PROFILE UPDATE]', err);
    return res.status(500).json({ message: 'Không thể cập nhật hồ sơ lúc này.' });
  }
}

router.patch('/profile', requireAuth, handleUpdateProfile);
router.put('/avatar', requireAuth, handleUpdateProfile);

// POST /api/auth/forgot-password — Gửi mã OTP 6 số (hạn 10 phút) kèm nhắc tên đăng nhập
router.post('/forgot-password', forgotLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Vui lòng nhập địa chỉ email hợp lệ.' });
    }

    const [rows] = await pool.query(
      'SELECT id, username, display_name, email, is_active, is_bot FROM users WHERE email = ? LIMIT 1',
      [email],
    );
    const user = rows[0];
    if (!user || !user.is_active || user.is_bot) {
      return res.status(404).json({ code: 'EMAIL_NOT_FOUND', message: 'Không tìm thấy tài khoản nào đăng ký với email này.' });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtpCode(otpCode);

    await pool.query(
      'UPDATE users SET reset_code = ?, reset_expires_at = DATE_ADD(NOW(3), INTERVAL 10 MINUTE) WHERE id = ?',
      [codeHash, user.id],
    );
    otpFailCountByEmail.delete(email);

    const mailRes = await sendPasswordResetEmail({
      to: email,
      username: user.username,
      displayName: user.display_name,
      code: otpCode,
    });

    return res.json({
      ok: true,
      code: mailRes.sent ? 'OTP_SENT' : 'OTP_SENT_CONSOLE',
      delivery: mailRes.sent ? 'smtp' : 'console',
      message: mailRes.sent
        ? 'Đã gửi mã OTP 6 số (kèm tên đăng nhập) tới email của bạn. Mã có hiệu lực 10 phút.'
        : 'Mã OTP 6 số đã được tạo (chưa cấu hình SMTP nên mã được in trong Console Backend).',
    });
  } catch (err) {
    console.error('[AUTH FORGOT PASSWORD]', err);
    return res.status(500).json({ message: 'Không thể gửi mã khôi phục lúc này.' });
  }
});

// POST /api/auth/reset-password — Xác nhận email + OTP 6 số + đặt mật khẩu mới (khóa OTP sau 5 lần nhập sai!)
router.post('/reset-password', resetLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || req.body?.password || '');

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Địa chỉ email không hợp lệ.' });
    }
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ message: 'Mã xác nhận OTP phải gồm đúng 6 chữ số.' });
    }
    if (newPassword.length < 6 || newPassword.length > 100) {
      return res.status(400).json({ message: 'Mật khẩu mới phải từ 6 ký tự trở lên.' });
    }

    const [rows] = await pool.query(
      `SELECT id, username, reset_code
       FROM users
       WHERE email = ? AND is_active = 1 AND is_bot = 0
         AND reset_code IS NOT NULL AND reset_expires_at > NOW(3)
       LIMIT 1`,
      [email],
    );
    const user = rows[0];
    if (!user) {
      return res.status(400).json({ code: 'RESET_CODE_EXPIRED', message: 'Mã OTP không hợp lệ hoặc đã hết hạn (10 phút).' });
    }

    const expectedBuf = Buffer.from(String(user.reset_code), 'utf8');
    const actualBuf = Buffer.from(hashOtpCode(code), 'utf8');
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      const now = Date.now();
      const prevFail = otpFailCountByEmail.get(email);
      const nextCount = prevFail && now < prevFail.expiresAt ? prevFail.count + 1 : 1;
      otpFailCountByEmail.set(email, { count: nextCount, expiresAt: now + 10 * 60 * 1000 });
      if (nextCount >= OTP_MAX_FAILS) {
        otpFailCountByEmail.delete(email);
        await pool.query('UPDATE users SET reset_code = NULL, reset_expires_at = NULL WHERE id = ?', [user.id]);
        return res.status(400).json({
          code: 'RESET_CODE_LOCKED',
          message: 'Bạn đã nhập sai mã OTP 5 lần. Mã đã bị hủy, vui lòng yêu cầu gửi mã mới.',
        });
      }
      return res.status(400).json({
        code: 'RESET_CODE_INVALID',
        message: `Mã OTP không chính xác (còn ${OTP_MAX_FAILS - nextCount} lần thử).`,
      });
    }

    otpFailCountByEmail.delete(email);

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await pool.query(
      'UPDATE users SET password_hash = ?, reset_code = NULL, reset_expires_at = NULL WHERE id = ?',
      [passwordHash, user.id],
    );
    invalidateAuthUserCache(user.id);

    return res.json({
      ok: true,
      username: user.username,
      message: `Đặt lại mật khẩu thành công cho tài khoản @${user.username}! Bạn có thể đăng nhập ngay.`,
    });
  } catch (err) {
    console.error('[AUTH RESET PASSWORD]', err);
    return res.status(500).json({ message: 'Không thể đặt lại mật khẩu lúc này.' });
  }
});

export default router;
