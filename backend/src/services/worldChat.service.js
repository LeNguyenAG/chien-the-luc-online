import crypto from 'node:crypto';
import pool from '../config/db.js';

const MAX_MESSAGES = 45;
const USER_RATE_LIMIT_MS = 1400;

const BOT_PERSONAS = Object.freeze([
  { name: 'Minh Quân', rankIcon: '⚔️', region: 'Kinh Châu' },
  { name: 'Gia Huy', rankIcon: '🛡️', region: 'Dương Châu' },
  { name: 'Trần Khánh', rankIcon: '👑', region: 'Tư Lệ' },
  { name: 'Hải Đăng', rankIcon: '🐎', region: 'Lương Châu' },
  { name: 'Tuấn Kiệt', rankIcon: '🏹', region: 'Ích Châu' },
  { name: 'Bảo Long', rankIcon: '🔥', region: 'Ký Châu' },
  { name: 'Ngọc Hân', rankIcon: '⚓', region: 'Giao Châu' },
  { name: 'Đức Anh', rankIcon: '⚔️', region: 'Từ Châu' },
  { name: 'Quốc Bảo', rankIcon: '🛡️', region: 'Dự Châu' },
  { name: 'Hoàng Nam', rankIcon: '🐎', region: 'Thanh Châu' },
  { name: 'Phương Linh', rankIcon: '🏹', region: 'U Châu' },
  { name: 'Thiên Phúc', rankIcon: '👑', region: 'Tịnh Châu' },
]);

const AMBIENT_LINES = Object.freeze([
  'Có bác nào đang rảnh làm ván Tranh Bá 22 vùng không?',
  'Vừa thủ được pha công thành 3 hướng hú hồn luôn haha 😅',
  'Ai vào đánh hội đồng bá chủ phía Bắc với mình không, nó sắp ăn hết bản đồ rồi!',
  'Đội hình Kỵ + Cung kẹp hai cánh công thành nhanh thật sự.',
  'Đêm không trăng nhớ cắm đuốc giữ biên giới nha mấy bác, dễ bị úp sọt lắm.',
  'Hôm nay có ai lập kèo Đấu Rank không, đang thiếu 1 sao lên hạng!',
  'Bên Thủy Chiến thả hỏa thuyền theo chiều gió cháy đã mắt phết 🔥',
  'Mới đổi sang thế trận Hỏa Công Xung Phong, đánh phá tường nhanh hẳn.',
  'Ai thiếu đồng minh ở Chiến Dịch Tự Do thì hú tiếng nhé, mình vào phụ cho!',
  'Tuyến vận lương dài quá dễ bị cướp, xây thêm kho lương ở giữa cho chắc.',
  'Vừa thắng 1 trận thần tốc dưới 5 phút nhận thêm 15% Công Huân ngon ơ!',
  'Có ai muốn vào Map mới ghép chung từ đầu không?',
]);

const REACTIVE_PLAY_REPLIES = Object.freeze([
  'Có mình nè! Bác mở Map hoặc bấm vào Map chung đi mình theo ngay ⚔️',
  'Đang rảnh đây bác, vô Tranh Bá làm kèo luôn cho nóng!',
  'Ok luôn bác, em đang sẵn quân rồi, vào Map chiến thôi 🔥',
  'Chơi luôn bác ơi, mình chọn cánh bên cạnh hỗ trợ cho!',
]);

const REACTIVE_GREET_REPLIES = Object.freeze([
  'Chào bác! Hôm nay đánh Chiến Dịch Tự Do hay leo Rank đấy?',
  'Hello bác, vào làm vài ván giải trí cho vui nào ⚔️',
  'Chào lãnh chúa! Map hôm nay đánh căng lắm đó 😄',
]);

const REACTIVE_GENERIC_REPLIES = Object.freeze([
  'Chuẩn luôn bác ơi, đánh kiểu đó khó đỡ thật!',
  'Haha nghe hấp dẫn đấy, lát mình vào xem thử Map đó.',
  'Cố lên bác, giữ chắc hậu phương rồi phản công là lật kèo được ngay!',
  'Đúng rồi, nhớ nâng Tháp Cung ở thành biên giới cho đỡ mất lính.',
]);

let ioRef = null;
let botTimer = null;
const messages = [];
const lastSendAtByUser = new Map();
let lastAmbientIdx = -1;
let cachedPublicWorld = null;
let cachedPublicWorldAt = 0;

function pushAndBroadcast(msg) {
  messages.push(msg);
  if (messages.length > MAX_MESSAGES) {
    messages.splice(0, messages.length - MAX_MESSAGES);
  }
  if (ioRef) {
    ioRef.emit('chat:world:msg', msg);
  }
  return msg;
}

function pickPersona() {
  return BOT_PERSONAS[Math.floor(Math.random() * BOT_PERSONAS.length)];
}

async function getRandomActivePublicWorld() {
  const now = Date.now();
  if (cachedPublicWorld && now - cachedPublicWorldAt < 60000) {
    return cachedPublicWorld;
  }
  try {
    const [rows] = await pool.query(
      "SELECT id, world_number, name, mode FROM season_worlds WHERE status = 'ACTIVE' AND mode = 'PUBLIC_MATCH' ORDER BY updated_at DESC LIMIT 6",
    );
    cachedPublicWorldAt = now;
    if (rows?.length) {
      const picked = rows[Math.floor(Math.random() * rows.length)];
      cachedPublicWorld = {
        worldId: picked.id,
        worldNumber: Number(picked.world_number || 1),
        worldName: picked.name || `Chiến Khu #${picked.world_number}`,
        mode: picked.mode,
      };
      return cachedPublicWorld;
    }
  } catch { /* ignore */ }
  return null;
}

async function emitAmbientBotMessage() {
  if (!ioRef) return;
  const connectedCount = ioRef.engine?.clientsCount || 0;
  if (connectedCount <= 0) return;

  const p = pickPersona();
  const shouldInvite = Math.random() < 0.34;
  let invite = null;
  let text = '';

  if (shouldInvite) {
    const pubWorld = await getRandomActivePublicWorld();
    if (pubWorld) {
      invite = {
        kind: 'WORLD_JOIN',
        worldId: pubWorld.worldId,
        worldNumber: pubWorld.worldNumber,
        label: `Vào Map #${String(pubWorld.worldNumber).padStart(2, '0')}`,
      };
      const inviteTexts = [
        `Đang chiến cực căng ở Map #${String(pubWorld.worldNumber).padStart(2, '0')}, ai rảnh vào chung cho vui nào!`,
        `Map #${String(pubWorld.worldNumber).padStart(2, '0')} còn chỗ đẹp nè mấy bác, bấm vào chiến cùng mình đi ⚔️`,
        `Ai vào Map #${String(pubWorld.worldNumber).padStart(2, '0')} phụ mình đánh cánh biên giới không?`,
      ];
      text = inviteTexts[Math.floor(Math.random() * inviteTexts.length)];
    }
  }

  if (!text) {
    let idx = Math.floor(Math.random() * AMBIENT_LINES.length);
    if (idx === lastAmbientIdx) idx = (idx + 1) % AMBIENT_LINES.length;
    lastAmbientIdx = idx;
    text = AMBIENT_LINES[idx];
  }

  pushAndBroadcast({
    id: `wc_${crypto.randomUUID().slice(0, 10)}`,
    userId: `u_${p.name.toLowerCase().replace(/\s+/g, '_')}`,
    displayName: p.name,
    rankIcon: p.rankIcon,
    text,
    invite,
    createdAt: new Date().toISOString(),
  });
}

function scheduleNextBotChatter() {
  if (botTimer) clearTimeout(botTimer);
  const delayMs = 42000 + Math.floor(Math.random() * 38000); // 42s–80s tự nhiên, không spam
  botTimer = setTimeout(() => {
    emitAmbientBotMessage()
      .catch(() => {})
      .finally(() => scheduleNextBotChatter());
  }, delayMs);
  if (botTimer.unref) botTimer.unref();
}

export function attachWorldChatIO(io) {
  ioRef = io;
  if (!messages.length) {
    const p1 = BOT_PERSONAS[0];
    const p2 = BOT_PERSONAS[2];
    messages.push(
      {
        id: 'wc_seed_1',
        userId: 'u_minh_quan',
        displayName: p1.name,
        rankIcon: p1.rankIcon,
        text: 'Chào anh em Thao Lược Đài! Có ai vào Chiến Dịch Tự Do làm ván không?',
        invite: null,
        createdAt: new Date(Date.now() - 120000).toISOString(),
      },
      {
        id: 'wc_seed_2',
        userId: 'u_tran_khanh',
        displayName: p2.name,
        rankIcon: p2.rankIcon,
        text: 'Đang ghép Map Tranh Bá đây, ai rảnh nhảy vào đánh cùng cho vui nhé ⚔️',
        invite: null,
        createdAt: new Date(Date.now() - 55000).toISOString(),
      },
    );
  }
  if (!botTimer) scheduleNextBotChatter();
}

export function getRecentWorldMessages(limit = 30) {
  return messages.slice(-Math.min(MAX_MESSAGES, Math.max(1, limit)));
}

export function postUserWorldMessage(user, { text = '', invite = null } = {}) {
  if (!user?.id) return { ok: false, error: 'Chưa đăng nhập.' };
  const cleanText = String(text || '').trim().slice(0, 220);
  if (!cleanText) return { ok: false, error: 'Nội dung tin nhắn trống.' };

  const now = Date.now();
  const prev = lastSendAtByUser.get(user.id) || 0;
  if (now - prev < USER_RATE_LIMIT_MS) {
    return { ok: false, error: 'Bạn nhắn hơi nhanh, chờ 1 giây nhé.' };
  }
  lastSendAtByUser.set(user.id, now);

  let safeInvite = null;
  if (invite && typeof invite === 'object' && invite.kind === 'WORLD_JOIN' && invite.worldId) {
    safeInvite = {
      kind: 'WORLD_JOIN',
      worldId: String(invite.worldId).slice(0, 64),
      worldNumber: Number(invite.worldNumber || 1),
      inviteCode: invite.inviteCode ? String(invite.inviteCode).slice(0, 16) : null,
      label: String(invite.label || `Vào Map #${String(invite.worldNumber || 1).padStart(2, '0')}`).slice(0, 40),
    };
  }

  const msg = pushAndBroadcast({
    id: `wc_${crypto.randomUUID().slice(0, 10)}`,
    userId: user.id,
    displayName: user.displayName || user.username || 'Lãnh Chúa',
    rankIcon: '⚔️',
    text: cleanText,
    invite: safeInvite,
    createdAt: new Date().toISOString(),
  });

  // Phản hồi tự nhiên từ người chơi ẩn danh sau 3–6s khi người chơi rủ chơi hoặc chào hỏi
  const lower = cleanText.toLowerCase();
  const isAskingPlay = /ai chơi|rủ|chơi chung|vào map|solo|2v2|kèo|tạo phòng|rank|ghép/.test(lower) || Boolean(safeInvite);
  const isGreeting = /chào|hello|hi |hé lô|alo/.test(lower);
  if (isAskingPlay || isGreeting || Math.random() < 0.35) {
    const replyDelay = 3000 + Math.floor(Math.random() * 3500);
    setTimeout(async () => {
      const p = pickPersona();
      let replyText = REACTIVE_GENERIC_REPLIES[Math.floor(Math.random() * REACTIVE_GENERIC_REPLIES.length)];
      let replyInvite = null;
      if (isAskingPlay) {
        replyText = REACTIVE_PLAY_REPLIES[Math.floor(Math.random() * REACTIVE_PLAY_REPLIES.length)];
        if (!safeInvite) {
          const pub = await getRandomActivePublicWorld();
          if (pub) {
            replyInvite = {
              kind: 'WORLD_JOIN',
              worldId: pub.worldId,
              worldNumber: pub.worldNumber,
              label: `Vào Map #${String(pub.worldNumber).padStart(2, '0')}`,
            };
          }
        }
      } else if (isGreeting) {
        replyText = REACTIVE_GREET_REPLIES[Math.floor(Math.random() * REACTIVE_GREET_REPLIES.length)];
      }
      pushAndBroadcast({
        id: `wc_${crypto.randomUUID().slice(0, 10)}`,
        userId: `u_${p.name.toLowerCase().replace(/\s+/g, '_')}`,
        displayName: p.name,
        rankIcon: p.rankIcon,
        text: replyText,
        invite: replyInvite,
        createdAt: new Date().toISOString(),
      });
    }, replyDelay);
  }

  return { ok: true, message: msg };
}
