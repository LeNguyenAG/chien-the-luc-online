/**
 * Rate Limiter in-memory siêu nhẹ (0 dependency ngoài, tự dọn RAM định kỳ).
 * Bảo vệ Auth/OTP, Create World, Translate và Socket events trước spam/DoS.
 */
const MAX_BUCKETS = 5000;

export function getClientIp(req) {
  const fwd = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.ip || req.socket?.remoteAddress || 'unknown';
}

export function createRateLimiter({
  windowMs = 60000,
  max = 60,
  keyFn = null,
  code = 'RATE_LIMITED',
  message = 'Bạn thao tác quá nhanh, vui lòng thử lại sau giây lát.',
} = {}) {
  const hits = new Map(); // key -> { count, resetAt }

  const sweepTimer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits.entries()) {
      if (now >= v.resetAt) hits.delete(k);
    }
  }, Math.max(30000, Math.min(300000, windowMs)));
  if (sweepTimer.unref) sweepTimer.unref();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const key = String(keyFn ? keyFn(req) : getClientIp(req));
    let entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      if (hits.size >= MAX_BUCKETS) {
        // Evict oldest 10% to keep RAM strictly bounded
        let drop = Math.floor(MAX_BUCKETS * 0.1);
        for (const oldKey of hits.keys()) {
          hits.delete(oldKey);
          drop -= 1;
          if (drop <= 0) break;
        }
      }
      entry = { count: 1, resetAt: now + windowMs };
      hits.set(key, entry);
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ code, message, retryAfterSec });
    }
    return next();
  };
}

export function createSocketRateLimiter({ windowMs = 60000, max = 30 } = {}) {
  const hits = new Map();
  const sweepTimer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits.entries()) {
      if (now >= v.resetAt) hits.delete(k);
    }
  }, Math.max(30000, windowMs));
  if (sweepTimer.unref) sweepTimer.unref();

  return function allow(key) {
    const now = Date.now();
    const k = String(key || 'anon');
    let entry = hits.get(k);
    if (!entry || now >= entry.resetAt) {
      if (hits.size >= MAX_BUCKETS) {
        let drop = 500;
        for (const oldKey of hits.keys()) {
          hits.delete(oldKey);
          drop -= 1;
          if (drop <= 0) break;
        }
      }
      hits.set(k, { count: 1, resetAt: now + windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= max;
  };
}
