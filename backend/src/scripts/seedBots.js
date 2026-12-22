import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import pool, { initDatabase } from '../config/db.js';
import { getRankTier } from '../../../src/data/rank.data.js';

/**
 * 18 tài khoản Bot giả người thật trải đều từ Sắt -> Cao Thủ,
 * có lịch sử đấu mẫu để Bảng Xếp Hạng & Tìm Bạn hoạt động sống động ngay lập tức.
 */
export const BOT_ROSTER = Object.freeze([
  { id: 'bot-01-sat', username: 'tuan_namman', displayName: 'Tuấn Nam Man', tier: 'SAT', stars: 2, points: 320, online: 1, wins: 3, losses: 4, kills: 210, cities: 3, duration: 540, highGrades: 0 },
  { id: 'bot-02-sat', username: 'nam_tanbinh', displayName: 'Nam Tân Binh', tier: 'SAT', stars: 4, points: 610, online: 0, wins: 5, losses: 5, kills: 260, cities: 4, duration: 490, highGrades: 0 },
  { id: 'bot-03-dong', username: 'hoang_giaochi', displayName: 'Hoàng Giao Chỉ', tier: 'DONG', stars: 1, points: 440, online: 1, wins: 7, losses: 5, kills: 310, cities: 4, duration: 460, highGrades: 1 },
  { id: 'bot-04-dong', username: 'kien_cungthu', displayName: 'Kiên Cung Thủ', tier: 'DONG', stars: 3, points: 790, online: 1, wins: 9, losses: 6, kills: 355, cities: 5, duration: 440, highGrades: 1 },
  { id: 'bot-05-dong', username: 'phuc_bathuc', displayName: 'Phúc Ba Thục', tier: 'DONG', stars: 4, points: 520, online: 0, wins: 10, losses: 6, kills: 390, cities: 5, duration: 430, highGrades: 1 },
  { id: 'bot-06-vang', username: 'minhquan_99', displayName: 'Minh Quân 99', tier: 'VANG', stars: 1, points: 360, online: 1, wins: 14, losses: 7, kills: 460, cities: 6, duration: 395, highGrades: 2 },
  { id: 'bot-07-vang', username: 'haiphong_kybinh', displayName: 'Hải Phong Kỵ Binh', tier: 'VANG', stars: 3, points: 680, online: 1, wins: 16, losses: 8, kills: 510, cities: 6, duration: 375, highGrades: 2 },
  { id: 'bot-08-vang', username: 'duy_giangdong', displayName: 'Duy Giang Đông', tier: 'VANG', stars: 4, points: 890, online: 0, wins: 18, losses: 7, kills: 540, cities: 7, duration: 360, highGrades: 3 },
  { id: 'bot-09-bk', username: 'thai_thu_kinhchau', displayName: 'Thái Thú Kinh Châu', tier: 'BACH_KIM', stars: 2, points: 420, online: 1, wins: 22, losses: 9, kills: 620, cities: 7, duration: 340, highGrades: 3 },
  { id: 'bot-10-bk', username: 'huy_chienthuat', displayName: 'Huy Chiến Thuật', tier: 'BACH_KIM', stars: 4, points: 740, online: 1, wins: 25, losses: 10, kills: 680, cities: 8, duration: 325, highGrades: 4 },
  { id: 'bot-11-kc', username: 'bach_y_dogiang', displayName: 'Bạch Y Độ Giang', tier: 'KIM_CUONG', stars: 1, points: 550, online: 1, wins: 29, losses: 11, kills: 760, cities: 8, duration: 305, highGrades: 5 },
  { id: 'bot-12-kc', username: 'phongvu_tayluong', displayName: 'Phong Vũ Tây Lương', tier: 'KIM_CUONG', stars: 3, points: 810, online: 0, wins: 33, losses: 12, kills: 840, cities: 9, duration: 290, highGrades: 5 },
  { id: 'bot-13-kc', username: 'long_ho_tuong', displayName: 'Long Hổ Tướng', tier: 'KIM_CUONG', stars: 4, points: 920, online: 1, wins: 36, losses: 11, kills: 910, cities: 9, duration: 280, highGrades: 6 },
  { id: 'bot-14-ta', username: 'chu_cong_can', displayName: 'Chu Công Cẩn', tier: 'TINH_ANH', stars: 2, points: 630, online: 1, wins: 42, losses: 12, kills: 1020, cities: 10, duration: 265, highGrades: 7 },
  { id: 'bot-15-ta', username: 'trieu_tu_long', displayName: 'Triệu Tử Long', tier: 'TINH_ANH', stars: 4, points: 870, online: 1, wins: 46, losses: 13, kills: 1140, cities: 11, duration: 250, highGrades: 8 },
  { id: 'bot-16-ct', username: 'quan_van_truong', displayName: 'Quan Vân Trường', tier: 'CAO_THU', stars: 1, points: 480, online: 1, wins: 52, losses: 14, kills: 1280, cities: 12, duration: 235, highGrades: 9 },
  { id: 'bot-17-ct', username: 'gia_cat_khongminh', displayName: 'Gia Cát Khổng Minh', tier: 'CAO_THU', stars: 3, points: 790, online: 1, wins: 58, losses: 13, kills: 1350, cities: 12, duration: 220, highGrades: 11 },
  { id: 'bot-18-ct', username: 'tao_manh_duc', displayName: 'Tào Mạnh Đức', tier: 'CAO_THU', stars: 4, points: 940, online: 1, wins: 64, losses: 15, kills: 1490, cities: 13, duration: 210, highGrades: 12 },
  { id: 'bot-19-sat', username: 'khoi_binhnguyen', displayName: 'Khôi Bình Nguyên', tier: 'SAT', stars: 3, points: 480, online: 1, wins: 4, losses: 3, kills: 245, cities: 3, duration: 510, highGrades: 0 },
  { id: 'bot-20-dong', username: 'bao_duongchau', displayName: 'Bảo Dương Châu', tier: 'DONG', stars: 2, points: 590, online: 0, wins: 8, losses: 5, kills: 330, cities: 4, duration: 450, highGrades: 1 },
  { id: 'bot-21-vang', username: 'son_truongsa', displayName: 'Sơn Trường Sa', tier: 'VANG', stars: 2, points: 510, online: 1, wins: 15, losses: 8, kills: 495, cities: 6, duration: 380, highGrades: 2 },
  { id: 'bot-22-bk', username: 'dat_bacbinh', displayName: 'Đạt Bắc Bình', tier: 'BACH_KIM', stars: 1, points: 390, online: 0, wins: 20, losses: 9, kills: 590, cities: 7, duration: 350, highGrades: 3 },
  { id: 'bot-23-bk', username: 'thinh_han_trung', displayName: 'Thịnh Hán Trung', tier: 'BACH_KIM', stars: 3, points: 670, online: 1, wins: 24, losses: 9, kills: 660, cities: 8, duration: 330, highGrades: 4 },
  { id: 'bot-24-kc', username: 'khanh_luongchau', displayName: 'Khánh Lương Châu', tier: 'KIM_CUONG', stars: 2, points: 710, online: 1, wins: 31, losses: 11, kills: 800, cities: 9, duration: 295, highGrades: 5 },
]);

export async function seedBotAccounts({ silent = false } = {}) {
  const passwordHash = await bcrypt.hash('BotOnly#NotForLogin!2026', 8);
  let insertedBots = 0;

  for (const bot of BOT_ROSTER) {
    const tierObj = getRankTier(bot.tier);

    const [uRes] = await pool.query(
      `INSERT IGNORE INTO users (id, username, email, display_name, password_hash, system_role, is_active, is_bot, is_online, last_seen)
       VALUES (?, ?, NULL, ?, ?, 'PLAYER', 1, 1, ?, NOW(3))`,
      [bot.id, bot.username, bot.displayName, passwordHash, bot.online],
    );
    if (uRes.affectedRows > 0) insertedBots += 1;

    await pool.query(
      `INSERT IGNORE INTO user_ranks (user_id, rank_tier, rank_tier_index, rank_stars, rank_points, peak_rank)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [bot.id, tierObj.code, tierObj.index, bot.stars, bot.points, tierObj.code],
    );

    // Chèn vài trận lịch sử mẫu 1 lần duy nhất cho mỗi bot để Bảng Xếp Hạng đa hạng mục có dữ liệu thật
    const [histCount] = await pool.query(
      'SELECT COUNT(*) AS total FROM match_history WHERE user_id = ?',
      [bot.id],
    );
    if (Number(histCount[0]?.total || 0) === 0) {
      const sampleCount = Math.min(6, Math.max(2, Math.ceil((bot.wins + bot.losses) / 10)));
      for (let i = 0; i < sampleCount; i += 1) {
        const isWin = i < Math.max(1, sampleCount - 1);
        const isPeakMatch = i === 0;
        const grade = isPeakMatch && bot.highGrades >= 8
          ? 'SSS'
          : isPeakMatch && bot.highGrades >= 4
            ? 'SS'
            : (i < bot.highGrades ? 'S' : isWin ? 'A' : 'B');
        const score = grade === 'SSS' ? 960 : grade === 'SS' ? 835 : grade === 'S' ? 700 : grade === 'A' ? 540 : 380;
        const kills = Math.round(bot.kills * (isPeakMatch ? 1 : 0.72 + i * 0.05));
        const siege = Math.max(1, Math.round(kills / 90));
        const cities = Math.max(2, Math.round(bot.cities * (isPeakMatch ? 1 : 0.75)));
        const lost = Math.max(40, Math.round(kills * (isWin ? 0.55 : 1.15)));
        const dur = Math.max(150, bot.duration + i * 25);

        await pool.query(
          `INSERT INTO match_history
            (user_id, mode, stage_id, result, duration_sec, troops_killed, siege_killed, cities_captured, troops_lost, performance_grade, performance_score, team_size, stars_delta, points_delta, played_at)
           VALUES (?, 'multiplayer', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_SUB(NOW(3), INTERVAL ? HOUR))`,
          [bot.id, isWin ? 'win' : 'lose', dur, kills, siege, cities, lost, grade, score, 2, isWin ? 1 : -1, Math.round(score * 0.4), (i + 1) * 5],
        );
      }
    }
  }

  if (!silent) {
    console.log(`[SEED BOTS] Đã đảm bảo ${BOT_ROSTER.length} bot giả người thật (thêm mới: ${insertedBots}).`);
  }
  return { total: BOT_ROSTER.length, inserted: insertedBots };
}

// Cho phép chạy trực tiếp: node src/scripts/seedBots.js
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  initDatabase()
    .then(() => seedBotAccounts())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[SEED BOTS ERROR]', err);
      process.exit(1);
    });
}
