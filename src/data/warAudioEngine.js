/**
 * BỘ TỔNG HỢP ÂM THANH CHIẾN TRƯỜNG TAM QUỐC (Web Audio API Multi-Layer Synthesizer)
 * - Không cần tải file MP3 nặng (0ms độ trễ, chạy mượt cả PC & điện thoại)
 * - Có DynamicsCompressor chống vỡ tiếng, White/Pink Noise Buffer thật, Metallic FM & Ngũ Cung Đàn Tranh!
 */

let ctx = null;
let masterOut = null;
let noiseBuffer = null;
let unlockBound = false;
const audioStateListeners = new Set();
const lastPlayedAt = new Map();
let recentBurstCount = 0;
let recentBurstWindowTs = 0;

function notifyAudioState() {
  const unlocked = Boolean(ctx && ctx.state === 'running');
  for (const fn of audioStateListeners) {
    try { fn(unlocked); } catch { /* ignore */ }
  }
}

export function isWarAudioUnlocked() {
  return Boolean(ctx && ctx.state === 'running');
}

export function subscribeWarAudioState(fn) {
  if (typeof fn !== 'function') return () => {};
  audioStateListeners.add(fn);
  return () => audioStateListeners.delete(fn);
}

function ensureAudio() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) {
    ctx = new AudioCtx();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-14, ctx.currentTime);
    comp.knee.setValueAtTime(18, ctx.currentTime);
    comp.ratio.setValueAtTime(8, ctx.currentTime);
    comp.attack.setValueAtTime(0.004, ctx.currentTime);
    comp.release.setValueAtTime(0.18, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.76, ctx.currentTime);
    comp.connect(masterGain);
    masterGain.connect(ctx.destination);
    masterOut = comp;
    ctx.onstatechange = () => notifyAudioState();

    // Tạo sẵn buffer nhiễu 1.5s dùng chung cho tiếng nổ pháo, lửa cháy, gạch vỡ, tên xé gió!
    const len = Math.floor(ctx.sampleRate * 1.5);
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
    ctx.resume().then(() => notifyAudioState()).catch(() => {});
  }
  return ctx;
}

/**
 * Mở khóa tuyệt đối Web Audio API trên iPhone / iPad Safari & Chrome Mobile (chạy trong cử chỉ chạm đầu tiên hoặc khi quay lại tab!).
 */
export function unlockWarAudio() {
  const audio = ensureAudio();
  if (!audio) return false;
  try {
    if (audio.state !== 'running') {
      audio.resume().then(() => notifyAudioState()).catch(() => {});
    }
    const silent = audio.createBuffer(1, 1, audio.sampleRate || 22050);
    const src = audio.createBufferSource();
    src.buffer = silent;
    src.connect(audio.destination);
    src.start(0);
    notifyAudioState();
    return audio.state === 'running';
  } catch {
    return false;
  }
}

if (typeof window !== 'undefined' && !unlockBound) {
  unlockBound = true;
  const onUserGesture = () => {
    if (!ctx || ctx.state !== 'running') {
      unlockWarAudio();
    }
  };
  // Giữ listener nhẹ ở chế độ passive để tự động khôi phục âm thanh khi iOS Safari bị interrupted (chuyển app/khóa màn hình)
  window.addEventListener('touchstart', onUserGesture, { capture: true, passive: true });
  window.addEventListener('pointerdown', onUserGesture, { capture: true, passive: true });
  window.addEventListener('mousedown', onUserGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onUserGesture, { capture: true, passive: true });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && ctx && ctx.state !== 'running') {
        ctx.resume().then(() => notifyAudioState()).catch(() => {});
      }
    });
  }
}

function playNoiseBurst(audio, {
  start = 0,
  duration = 0.25,
  filterType = 'lowpass',
  freqStart = 900,
  freqEnd = 180,
  q = 1.2,
  gain = 0.3,
} = {}) {
  if (!noiseBuffer || !masterOut) return;
  const now = audio.currentTime + start;
  const src = audio.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = audio.createBiquadFilter();
  filter.type = filterType;
  filter.Q.setValueAtTime(q, now);
  filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

  const g = audio.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(gain, now + Math.min(0.012, duration * 0.2));
  g.gain.exponentialRampToValueAtTime(0.001, now + duration);

  src.connect(filter);
  filter.connect(g);
  g.connect(masterOut);
  src.start(now);
  src.stop(now + duration + 0.02);
}

function playTone(audio, {
  start = 0,
  duration = 0.2,
  type = 'triangle',
  freqStart = 120,
  freqEnd = 50,
  gain = 0.25,
  filterFreq = null,
} = {}) {
  if (!masterOut) return;
  const now = audio.currentTime + start;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
  }

  const g = audio.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(gain, now + Math.min(0.01, duration * 0.15));
  g.gain.exponentialRampToValueAtTime(0.001, now + duration);

  if (filterFreq) {
    const flt = audio.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(filterFreq, now);
    osc.connect(flt);
    flt.connect(g);
  } else {
    osc.connect(g);
  }
  g.connect(masterOut);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playTaikoHit(audio, start = 0, power = 1) {
  // Mặt trống da trâu trầm vang + tiếng dùi đập sắc gọn
  playTone(audio, { start, duration: 0.34, type: 'sine', freqStart: 125, freqEnd: 44, gain: 0.42 * power });
  playTone(audio, { start, duration: 0.18, type: 'triangle', freqStart: 195, freqEnd: 78, gain: 0.22 * power, filterFreq: 420 });
  playNoiseBurst(audio, { start, duration: 0.09, filterType: 'bandpass', freqStart: 620, freqEnd: 240, q: 1.5, gain: 0.24 * power });
}

function playWarHorn(audio, start = 0, baseFreq = 130.8, dur = 0.72, gain = 0.18) {
  // Kèn Tù Và Sừng Trâu trầm hùng (2 sawtooth hơi lệch pha qua lowpass ấm)
  for (const detune of [0.996, 1.004]) {
    const now = audio.currentTime + start;
    const osc = audio.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq * detune * 0.94, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * detune, now + 0.12);
    osc.frequency.setValueAtTime(baseFreq * detune, now + dur * 0.8);

    const flt = audio.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(280, now);
    flt.frequency.linearRampToValueAtTime(620, now + 0.2);
    flt.frequency.exponentialRampToValueAtTime(260, now + dur);

    const g = audio.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.12);
    g.gain.setValueAtTime(gain * 0.85, now + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(flt);
    flt.connect(g);
    g.connect(masterOut);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }
}

function playSwordClash(audio, start = 0, power = 1) {
  // Tiếng thép đao kiếm va nhau "KENG! XOẢNG!" (5 hòa âm kim loại inharmonic)
  const freqs = [1480, 2190, 3260, 4510, 5940];
  freqs.forEach((f, idx) => {
    playTone(audio, {
      start: start + idx * 0.004,
      duration: 0.14 + (idx % 2) * 0.08,
      type: idx % 2 === 0 ? 'square' : 'triangle',
      freqStart: f * (0.97 + Math.random() * 0.06),
      freqEnd: f * 0.92,
      gain: (0.065 / (1 + idx * 0.35)) * power,
    });
  });
  playNoiseBurst(audio, { start, duration: 0.08, filterType: 'highpass', freqStart: 3600, freqEnd: 1800, q: 1.4, gain: 0.2 * power });
}

function playGong(audio, start = 0, power = 1) {
  // Tiếng Chiêng Đồng chiến trận vang rền
  const partials = [185, 277, 405, 590, 815];
  partials.forEach((f, idx) => {
    playTone(audio, {
      start,
      duration: 0.85 - idx * 0.1,
      type: idx === 0 ? 'sine' : 'triangle',
      freqStart: f,
      freqEnd: f * 0.97,
      gain: (0.14 / (1 + idx * 0.4)) * power,
    });
  });
  playNoiseBurst(audio, { start, duration: 0.22, filterType: 'bandpass', freqStart: 1200, freqEnd: 480, q: 2, gain: 0.16 * power });
}

export function playWarSfx(type, muted = false) {
  if (muted || typeof window === 'undefined') return;
  try {
    const audio = ensureAudio();
    if (!audio) return;

    // Rate-limit & polyphony cap chống ồn rè / tụt FPS trên iPhone & điện thoại khi công thành đại chiến!
    const nowMs = performance.now();
    if (nowMs - recentBurstWindowTs > 120) {
      recentBurstWindowTs = nowMs;
      recentBurstCount = 0;
    }
    const isPriority = type === 'drum' || type === 'capture' || type === 'wall_break' || type === 'harvest' || type === 'build';
    if (!isPriority && recentBurstCount >= 4) return;
    const minGap = type === 'drum' || type === 'capture' ? 160 : type === 'cannon' || type === 'shoot' ? 85 : 65;
    if (nowMs - (lastPlayedAt.get(type) || 0) < minGap) return;
    lastPlayedAt.set(type, nowMs);
    recentBurstCount += 1;

    if (type === 'drum') {
      // 3 nhịp Trống Đại Hán + Tù Và Khai Chiến trầm hùng!
      playTaikoHit(audio, 0, 0.9);
      playTaikoHit(audio, 0.16, 0.85);
      playTaikoHit(audio, 0.32, 1.15);
      playWarHorn(audio, 0.24, 130.8, 0.78, 0.16);
    } else if (type === 'cannon') {
      // Tiếng Đại Bác / Pháo Thạch nổ ĐÙNG rền vang!
      playTone(audio, { start: 0, duration: 0.45, type: 'sine', freqStart: 108, freqEnd: 26, gain: 0.48 });
      playNoiseBurst(audio, { start: 0, duration: 0.52, filterType: 'lowpass', freqStart: 1200, freqEnd: 110, q: 0.9, gain: 0.42 });
      playNoiseBurst(audio, { start: 0.04, duration: 0.24, filterType: 'bandpass', freqStart: 420, freqEnd: 140, q: 1.5, gain: 0.25 });
    } else if (type === 'wall_break') {
      // Tiếng vỡ tường thành đá đổ sụp rầm rầm!
      playTone(audio, { start: 0, duration: 0.38, type: 'sine', freqStart: 95, freqEnd: 28, gain: 0.45 });
      playNoiseBurst(audio, { start: 0, duration: 0.42, filterType: 'lowpass', freqStart: 1100, freqEnd: 160, q: 1.0, gain: 0.38 });
      playNoiseBurst(audio, { start: 0.08, duration: 0.28, filterType: 'bandpass', freqStart: 880, freqEnd: 320, q: 2.2, gain: 0.22 });
      playNoiseBurst(audio, { start: 0.18, duration: 0.22, filterType: 'highpass', freqStart: 1500, freqEnd: 600, q: 1.2, gain: 0.16 });
    } else if (type === 'wall_hit' || type === 'knock') {
      // Va chạm tường đá / công sự nặng nề
      playTone(audio, { start: 0, duration: 0.18, type: 'triangle', freqStart: 145, freqEnd: 46, gain: 0.32, filterFreq: 380 });
      playNoiseBurst(audio, { start: 0, duration: 0.15, filterType: 'bandpass', freqStart: 780, freqEnd: 220, q: 1.4, gain: 0.26 });
    } else if (type === 'shoot') {
      // Tiếng dây cung bật gỗ "PHỰT!" + mũi tên xé gió "VÚT!"
      playTone(audio, { start: 0, duration: 0.075, type: 'triangle', freqStart: 260, freqEnd: 115, gain: 0.16, filterFreq: 700 });
      playNoiseBurst(audio, { start: 0.01, duration: 0.12, filterType: 'bandpass', freqStart: 2900, freqEnd: 850, q: 2.0, gain: 0.18 });
    } else if (type === 'march') {
      // Tiếng hành quân Tam Quốc: Trống lệnh xuất quân + 3 nhịp bước chân rầm rập gọn nhẹ
      playTaikoHit(audio, 0, 0.72);
      for (let step = 0; step < 3; step += 1) {
        const t0 = 0.09 + step * 0.105;
        playTone(audio, { start: t0, duration: 0.075, type: 'triangle', freqStart: 105 - step * 4, freqEnd: 46, gain: 0.16, filterFreq: 260 });
        playNoiseBurst(audio, { start: t0, duration: 0.065, filterType: 'bandpass', freqStart: 540, freqEnd: 220, q: 1.3, gain: 0.12 });
      }
    } else if (type === 'clash' || type === 'sword') {
      playSwordClash(audio, 0, 1);
      playTaikoHit(audio, 0.02, 0.45);
    } else if (type === 'shield') {
      // Khiên sắt đỡ đạn "BOONG-KENG!"
      playTone(audio, { start: 0, duration: 0.2, type: 'triangle', freqStart: 410, freqEnd: 240, gain: 0.22 });
      playSwordClash(audio, 0, 0.65);
    } else if (type === 'fire') {
      // Hỏa công bùng cháy "PHỪNG!"
      playTone(audio, { start: 0, duration: 0.32, type: 'sawtooth', freqStart: 130, freqEnd: 48, gain: 0.22, filterFreq: 340 });
      playNoiseBurst(audio, { start: 0, duration: 0.46, filterType: 'bandpass', freqStart: 1600, freqEnd: 360, q: 0.85, gain: 0.34 });
    } else if (type === 'trap' || type === 'stun') {
      // Bẫy kích hoạt + tiếng thép bật & chiêng cảnh báo
      playSwordClash(audio, 0, 0.9);
      playTone(audio, { start: 0.04, duration: 0.26, type: 'sawtooth', freqStart: 310, freqEnd: 155, gain: 0.16, filterFreq: 900 });
    } else if (type === 'capture') {
      // Hạ thành / Thắng lợi: Chiêng Đồng + Trống Trận + Kèn Khải Hoàn 2 nốt!
      playGong(audio, 0, 0.95);
      playTaikoHit(audio, 0.02, 0.95);
      playWarHorn(audio, 0.12, 196.0, 0.36, 0.13);
      playWarHorn(audio, 0.34, 261.6, 0.52, 0.15);
    } else if (type === 'harvest') {
      // Thu hoạch lương thực / chiếm cánh đồng, bãi cá, trại chăn nuôi (hòa âm trong trẻo ấm áp)
      const notes = [440.0, 587.3, 659.3, 880.0];
      notes.forEach((f, idx) => {
        playTone(audio, {
          start: idx * 0.04,
          duration: 0.22,
          type: 'triangle',
          freqStart: f,
          freqEnd: f * 1.004,
          gain: 0.14,
          filterFreq: 2400,
        });
      });
    } else if (type === 'build') {
      // Tiếng búa gỗ công binh dựng trại / đặt pháo / mở đường chắc nịch!
      playTaikoHit(audio, 0, 0.72);
      playTone(audio, { start: 0.06, duration: 0.12, type: 'triangle', freqStart: 320, freqEnd: 150, gain: 0.24 });
      playNoiseBurst(audio, { start: 0.05, duration: 0.09, filterType: 'bandpass', freqStart: 1200, freqEnd: 420, q: 1.6, gain: 0.2 });
    } else if (type === 'revive' || type === 'crate') {
      // Ngũ cung Đàn Tranh Tam Quốc (Guzheng arpeggio: D5 - E5 - A5 - D6) trong trẻo, oai hùng!
      const notes = [587.3, 659.3, 880.0, 1174.7];
      notes.forEach((f, idx) => {
        playTone(audio, {
          start: idx * 0.045,
          duration: 0.26,
          type: 'triangle',
          freqStart: f,
          freqEnd: f * 0.996,
          gain: 0.13,
          filterFreq: 2600,
        });
      });
    } else {
      playTaikoHit(audio, 0, 0.6);
    }
  } catch { /* ignore audio restrictions */ }
}
