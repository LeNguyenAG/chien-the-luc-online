import zlib from 'node:zlib';

const MIN_COMPRESS_BYTES = 1024; // Chỉ nén JSON >= 1KB để tiết kiệm CPU cho các response nhỏ

/**
 * Middleware nén Gzip siêu nhẹ cho res.json() bằng node:zlib có sẵn (0 dependency ngoài).
 * Giảm 70–85% băng thông cho /api/worlds/:id, /api/rank/leaderboard, /api/arena/bootstrap, /api/player/profile.
 */
export function jsonGzipMiddleware(req, res, next) {
  const acceptEncoding = String(req.headers?.['accept-encoding'] || '').toLowerCase();
  if (!acceptEncoding.includes('gzip')) return next();

  const origJson = res.json.bind(res);
  res.json = function gzippedJson(body) {
    if (res.headersSent || req.method === 'HEAD') {
      return origJson(body);
    }
    let jsonStr;
    try {
      jsonStr = JSON.stringify(body);
    } catch {
      return origJson(body);
    }
    if (typeof jsonStr !== 'string') {
      return origJson(body);
    }
    const rawBuf = Buffer.from(jsonStr, 'utf8');
    if (rawBuf.length < MIN_COMPRESS_BYTES) {
      return origJson(body);
    }

    zlib.gzip(rawBuf, { level: zlib.constants.Z_BEST_SPEED }, (err, compressed) => {
      if (res.headersSent) return;
      if (err || !compressed || compressed.length >= rawBuf.length) {
        origJson(body);
        return;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      res.end(compressed);
    });
    return res;
  };

  return next();
}
