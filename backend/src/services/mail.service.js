import nodemailer from 'nodemailer';

let cachedTransporter = null;
let cachedKey = '';

function getTransporter() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();

  if (!host || !user || !pass) return null;

  const key = `${host}:${port}:${user}`;
  if (cachedTransporter && cachedKey === key) return cachedTransporter;

  cachedKey = key;
  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465 || process.env.SMTP_SECURE === 'true',
    auth: { user, pass },
  });
  return cachedTransporter;
}

/**
 * Gửi email chứa mã OTP 6 số khôi phục mật khẩu (hạn 10 phút) kèm nhắc Tên đăng nhập.
 * Nếu chưa cấu hình SMTP_* trên máy/server thì in mã OTP ra console để không crash server.
 */
export async function sendPasswordResetEmail({ to, username, displayName, code }) {
  const from = String(process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@thaoluocdai.local').trim();
  const transporter = getTransporter();

  if (!transporter) {
    console.log(
      `[MAIL FALLBACK - SMTP chưa cấu hình] Gửi tới: ${to} | Tên đăng nhập: ${username} | Mã OTP (10 phút): ${code}`,
    );
    return { sent: false, fallback: 'console' };
  }

  const subject = `[Thao Lược Đài] Mã OTP khôi phục mật khẩu: ${code}`;
  const text = [
    `Xin chào ${displayName || username},`,
    '',
    'Bạn vừa yêu cầu đặt lại mật khẩu tại Thao Lược Đài.',
    `- Tên đăng nhập của bạn: ${username}`,
    `- Mã xác nhận OTP (6 số): ${code}`,
    '- Thời hạn hiệu lực: 10 phút.',
    '',
    'Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này.',
  ].join('\n');

  const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#16120d;color:#f4ead6;border:1px solid #8a6d3b;border-radius:12px">
      <h2 style="margin:0 0 12px;color:#f0d79b;letter-spacing:0.04em">THAO LƯỢC ĐÀI</h2>
      <p style="margin:0 0 12px">Xin chào <b>${displayName || username}</b>,</p>
      <p style="margin:0 0 14px">Bạn vừa yêu cầu đặt lại mật khẩu. Dưới đây là thông tin tài khoản và mã OTP của bạn:</p>
      <div style="padding:14px 16px;background:#221b13;border:1px solid #caa052;border-radius:10px;margin-bottom:16px">
        <div style="font-size:13px;color:#cbbba0;margin-bottom:6px">Tên đăng nhập: <b style="color:#fff4d2">${username}</b></div>
        <div style="font-size:13px;color:#cbbba0">Mã xác nhận OTP (hiệu lực 10 phút):</div>
        <div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#fde047;margin-top:4px">${code}</div>
      </div>
      <p style="margin:0;font-size:12px;color:#ad9f88">Nếu bạn không yêu cầu khôi phục mật khẩu, vui lòng bỏ qua email này.</p>
    </div>
  `;

  try {
    await transporter.sendMail({ from, to, subject, text, html });
    return { sent: true };
  } catch (err) {
    console.error('[MAIL ERROR] Gửi SMTP thất bại, in OTP dự phòng ra console:', err.message);
    console.log(`[MAIL FALLBACK] Gửi tới: ${to} | Tên đăng nhập: ${username} | Mã OTP: ${code}`);
    return { sent: false, fallback: 'console', error: err.message };
  }
}
