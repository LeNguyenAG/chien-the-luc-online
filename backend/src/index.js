import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { initDatabase, pool } from './config/db.js';
import authRoutes from './routes/auth.routes.js';
import roomRoutes from './routes/room.routes.js';
import gameRoutes from './routes/game.routes.js';
import playerRoutes from './routes/player.routes.js';
import matchRoutes from './routes/match.routes.js';
import rankRoutes from './routes/rank.routes.js';
import friendRoutes from './routes/friend.routes.js';
import worldRoutes from './routes/world.routes.js';
import adminRoutes from './routes/admin.routes.js';
import { broadcastRooms, cleanupStaleRooms } from './services/room.service.js';
import { ensureSystemConfigLoaded, initSystemConfig } from './services/systemConfig.service.js';
import { createRateLimiter } from './middleware/rateLimit.middleware.js';
import { jsonGzipMiddleware } from './middleware/gzip.middleware.js';
import { setupSocket } from './socket/index.js';
import { getLlmDiagnostic } from './services/worldChat.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const PORT = Number(process.env.PORT || 3001);
const rawOrigins = [process.env.CLIENT_URL || '', process.env.CORS_ORIGIN || '']
  .join(',')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowAllOrigins = rawOrigins.length === 0 || rawOrigins.includes('*');

const corsOptions = {
  origin(origin, callback) {
    // Cho phép healthcheck / server-to-server / Postman (không có Origin header)
    if (!origin || allowAllOrigins) return callback(null, true);
    const clean = origin.replace(/\/+$/, '');
    if (rawOrigins.includes(clean)) return callback(null, true);
    return callback(new Error(`CORS blocked origin: ${origin}`), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: corsOptions,
  maxHttpBufferSize: 512 * 1024, // Giới hạn gói Socket tối đa 512KB chống ngập RAM
  pingInterval: 15000,
  pingTimeout: 45000,
  // Đã có cơ chế khôi phục trận MP_RESUME_SNAPSHOT -> tắt connectionStateRecovery để tiết kiệm ~150MB RAM trên Render 512MB!
});

app.set('trust proxy', 1);
app.set('io', io);
app.use(cors(corsOptions));
app.use(express.json({ limit: '1.5mb' }));
app.use(jsonGzipMiddleware);

// Lưới bảo vệ tổng chống flood API (240 request/phút mỗi IP — dư dả khi chơi bình thường)
const globalApiLimiter = createRateLimiter({
  windowMs: 60000,
  max: 240,
  code: 'API_RATE_LIMITED',
  message: 'Hệ thống nhận quá nhiều yêu cầu cùng lúc, vui lòng chờ vài giây.',
});
app.use('/api', globalApiLimiter);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'chien-the-luc-backend',
    time: new Date().toISOString(),
    llm: getLlmDiagnostic(),
  });
});

app.get('/api/system/config', async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const config = await ensureSystemConfigLoaded({ forceFresh: true });
    return res.json({ config });
  } catch {
    return res.status(500).json({ message: 'Không thể tải cấu hình trò chơi.' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/player', playerRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/rank', rankRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/worlds', worldRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', gameRoutes);

setupSocket(io);

async function start() {
  try {
    await initDatabase();
    await initSystemConfig();
    const cleaned = await cleanupStaleRooms({ isStartup: true, force: true });
    if (cleaned > 0) console.log(`[ROOMS] Đã tự động dọn ${cleaned} phòng kẹt cũ khi khởi động.`);
    setInterval(() => {
      cleanupStaleRooms({ force: true })
        .then((n) => { if (n > 0) broadcastRooms(io).catch(() => {}); })
        .catch(() => {});
    }, 5 * 60 * 1000);
    console.log(`[DB] Kết nối MySQL thành công (${process.env.DB_NAME || 'chien_the_luc'}).`);
  } catch (err) {
    console.error('[DB] Lỗi kết nối MySQL:', err.message);
    console.error('[DB] Hãy kiểm tra lại file backend/.env (copy từ backend/.env.example) và đảm bảo MySQL đang chạy.');
    process.exit(1);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[SERVER] Backend + Socket.IO đang chạy tại http://localhost:${PORT}`);
  });
}

let shuttingDown = false;
async function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[SERVER] Nhận tín hiệu ${signal}, đang đóng kết nối gọn gàng...`);
  const forceExit = setTimeout(() => process.exit(1), 6000);
  if (forceExit.unref) forceExit.unref();
  try {
    await new Promise((resolve) => io.close(() => resolve()));
  } catch { /* ignore */ }
  try {
    await new Promise((resolve) => server.close(() => resolve()));
  } catch { /* ignore */ }
  try {
    await pool.end();
  } catch { /* ignore */ }
  process.exit(0);
}

process.on('SIGTERM', () => { gracefulShutdown('SIGTERM').catch(() => process.exit(1)); });
process.on('SIGINT', () => { gracefulShutdown('SIGINT').catch(() => process.exit(1)); });

process.on('unhandledRejection', (reason) => {
  console.error('[PROCESS unhandledRejection]', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[PROCESS uncaughtException]', err);
});

start();
