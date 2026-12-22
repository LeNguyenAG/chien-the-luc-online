/**
 * BỘ TỔNG HỢP ÂM THANH & NHẠC NỀN CHIẾN TRƯỜNG TAM QUỐC
 * - Nhạc nền giao hưởng "Thiên Hạ Phong Vân" (V6 Master MP3 2.01MB) phát vòng lặp mượt, tự động Auto-Ducking nhẹ khi nổ bom/công thành/hạ thành!
 * - Bộ hiệu ứng chiến trận Web Audio API đa tầng (0ms độ trễ, DynamicsCompressor chống vỡ tiếng, không gây chói tai hay tụt FPS):
 *   • Quân đội hô vang xuất quân (war_cry / march) bằng bộ lọc Formant thanh quản nhiều giọng
 *   • Công thành / Xung xa húc cổng (siege / siege_ram / wall_hit / wall_break)
 *   • Bom nổ / Hỏa thuyền / Hỏa công (bomb / fire / cannon)
 *   • Tháp Cung Thủ bắn liên châu 2 mũi tên (archer_tower / shoot)
 *   • Giao tranh đao kiếm, Chiêng khải hoàn, Thu hoạch, Xây dựng, Nút bấm gỗ gọn nhẹ
 */

let ctx = null;
let masterOut = null;
let noiseBuffer = null;
let unlockBound = false;
const audioStateListeners = new Set();
const lastPlayedAt = new Map();
let recentBurstCount = 0;
let recentBurstWindowTs = 0;

// ============================================================================
// BGM STREAMING CONTROLLER (Tối ưu RAM & mượt tuyệt đối trên PC + iPhone/Android)
// ============================================================================
const BGM_SRC = '/assets/audio/thien_ha_phong_van.mp3';
const BGM_BASE_VOLUME = 0.30; // Cân bằng vàng: Nhạc nền đủ hào hùng & cảm xúc (~30%), KHÔNG bao giờ lấn tiếng hiệu ứng chiến trận!
const BGM_MATCH_END_VOLUME = 0.17;
const BGM_DUCK_RATIO = 0.72; // Giảm nhẹ 28% trong ~0.9s khi nổ bom / hạ thành / quân hô vang rồi mượt mà trở lại

let bgmEl = null;
let bgmWanted = false;
let bgmMasterMuted = false;
let bgmMutedOnly = false;
let bgmPaused = false;
let bgmMatchEnd = false;
let bgmDuckUntil = 0;
let bgmCurrentVol = 0;
let bgmRampTimer = null;

function getBgmTargetVolume() {
  if (!bgmWanted || bgmMasterMuted || bgmMutedOnly || bgmPaused) return 0;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return 0;
  const base = bgmMatchEnd ? BGM_MATCH_END_VOLUME : BGM_BASE_VOLUME;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return now < bgmDuckUntil ? base * BGM_DUCK_RATIO : base;
}

function ensureBgmElement() {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!bgmEl) {
    bgmEl = new Audio(BGM_SRC);
    bgmEl.loop = true;
    bgmEl.preload = 'auto';
    bgmEl.playsInline = true;
    bgmEl.volume = 0;
  }
  return bgmEl;
}

function tickBgmVolumeRamp() {
  if (!bgmEl) {
    if (bgmRampTimer) { clearInterval(bgmRampTimer); bgmRampTimer = null; }
    return;
  }
  const target = getBgmTargetVolume();
  const diff = target - bgmCurrentVol;
  if (Math.abs(diff) <= 0.008) {
    bgmCurrentVol = target;
  } else {
    // Duck xuống nhanh mượt, hồi lên êm ái không giật
    const step = diff < 0 ? Math.max(diff, -0.045) : Math.min(diff, 0.022);
    bgmCurrentVol = Math.max(0, Math.min(1, bgmCurrentVol + step));
  }
  try {
    bgmEl.volume = bgmCurrentVol;
    if (bgmCurrentVol <= 0.002 && target === 0 && !bgmEl.paused) {
      bgmEl.pause();
    }
  } catch { /* ignore */ }

  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (Math.abs(target - bgmCurrentVol) <= 0.004 && now >= bgmDuckUntil) {
    clearInterval(bgmRampTimer);
    bgmRampTimer = null;
  }
}

function kickBgmRamp() {
  if (typeof window === 'undefined') return;
  if (!bgmRampTimer) {
    bgmRampTimer = window.setInterval(tickBgmVolumeRamp, 45);
  }
  tickBgmVolumeRamp();
}

function tryStartBgmPlayback() {
  if (!bgmWanted || bgmMasterMuted || bgmMutedOnly || bgmPaused) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  const el = ensureBgmElement();
  if (!el) return;
  try {
    if (el.paused) {
      el.volume = Math.max(0.01, bgmCurrentVol);
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => kickBgmRamp()).catch(() => { /* Sẽ tự phát ngay ở cú chạm đầu tiên! */ });
      } else {
        kickBgmRamp();
      }
    } else {
      kickBgmRamp();
    }
  } catch { /* ignore autoplay restriction */ }
}

function duckWarBgm(durationMs = 850) {
  if (!bgmWanted || bgmMasterMuted || bgmMutedOnly || bgmPaused) return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  bgmDuckUntil = Math.max(bgmDuckUntil, now + durationMs);
  kickBgmRamp();
}

export function startWarBgm({ muted = false, bgmMuted = false } = {}) {
  bgmWanted = true;
  bgmMasterMuted = Boolean(muted);
  bgmMutedOnly = Boolean(bgmMuted);
  bgmMatchEnd = false;
  bgmPaused = false;
  if (!bgmMasterMuted && !bgmMutedOnly) {
    tryStartBgmPlayback();
  } else {
    kickBgmRamp();
  }
}

export function syncWarBgmState({ muted, bgmMuted, paused, matchEnded } = {}) {
  if (typeof muted === 'boolean') bgmMasterMuted = muted;
  if (typeof bgmMuted === 'boolean') bgmMutedOnly = bgmMuted;
  if (typeof paused === 'boolean') bgmPaused = paused;
  if (typeof matchEnded === 'boolean') bgmMatchEnd = matchEnded;
  if (bgmWanted && !bgmMasterMuted && !bgmMutedOnly && !bgmPaused) {
    tryStartBgmPlayback();
  } else {
    kickBgmRamp();
  }
}

export function stopWarBgm() {
  bgmWanted = false;
  bgmMatchEnd = false;
  bgmDuckUntil = 0;
  if (bgmEl) {
    try {
      bgmEl.pause();
      bgmEl.currentTime = 0;
      bgmEl.volume = 0;
    } catch { /* ignore */ }
  }
  bgmCurrentVol = 0;
  if (bgmRampTimer) {
    clearInterval(bgmRampTimer);
    bgmRampTimer = null;
  }
}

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
    comp.threshold.setValueAtTime(-15, ctx.currentTime);
    comp.knee.setValueAtTime(18, ctx.currentTime);
    comp.ratio.setValueAtTime(8, ctx.currentTime);
    comp.attack.setValueAtTime(0.004, ctx.currentTime);
    comp.release.setValueAtTime(0.18, ctx.currentTime);

    const masterGain = ctx.createGain();
    // Cân bằng chuẩn với nhạc nền 0.30: SFX đủ sắc nét, uy lực mà không bị chói gắt
    masterGain.gain.setValueAtTime(0.68, ctx.currentTime);
    comp.connect(masterGain);
    masterGain.connect(ctx.destination);
    masterOut = comp;
    ctx.onstatechange = () => notifyAudioState();

    // Tạo sẵn buffer nhiễu 1.8s dùng chung cho tiếng nổ bom, lửa cháy, gạch vỡ, tên xé gió, hơi hô vang!
    const len = Math.floor(ctx.sampleRate * 1.8);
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
 * Mở khóa tuyệt đối Web Audio API + BGM trên iPhone / iPad Safari & Chrome Mobile (chạy trong cử chỉ chạm đầu tiên hoặc khi quay lại tab!).
 */
export function unlockWarAudio() {
  const audio = ensureAudio();
  if (bgmWanted && !bgmMasterMuted && !bgmMutedOnly && !bgmPaused) {
    tryStartBgmPlayback();
  }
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
    } else if (bgmWanted && !bgmMasterMuted && !bgmMutedOnly && !bgmPaused && bgmEl && bgmEl.paused) {
      tryStartBgmPlayback();
    }
  };
  // Giữ listener nhẹ ở chế độ passive để tự động khôi phục âm thanh khi iOS Safari bị interrupted (chuyển app/khóa màn hình)
  window.addEventListener('touchstart', onUserGesture, { capture: true, passive: true });
  window.addEventListener('pointerdown', onUserGesture, { capture: true, passive: true });
  window.addEventListener('mousedown', onUserGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onUserGesture, { capture: true, passive: true });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (ctx && ctx.state !== 'running') {
          ctx.resume().then(() => notifyAudioState()).catch(() => {});
        }
        if (bgmWanted && !bgmMasterMuted && !bgmMutedOnly && !bgmPaused) {
          tryStartBgmPlayback();
        }
      } else {
        kickBgmRamp();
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
  g.gain.linearRampToValueAtTime(gain, now + Math.min(0.014, duration * 0.22));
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
  playTone(audio, { start, duration: 0.34, type: 'sine', freqStart: 122, freqEnd: 42, gain: 0.40 * power });
  playTone(audio, { start, duration: 0.18, type: 'triangle', freqStart: 190, freqEnd: 74, gain: 0.20 * power, filterFreq: 420 });
  playNoiseBurst(audio, { start, duration: 0.09, filterType: 'bandpass', freqStart: 600, freqEnd: 230, q: 1.5, gain: 0.22 * power });
}

function playWarHorn(audio, start = 0, baseFreq = 130.8, dur = 0.72, gain = 0.17) {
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

/**
 * TIẾNG QUÂN ĐỘI ĐỒNG THANH HÔ VANG KHI XUẤT QUÂN / XUNG PHONG ("HÙ — SÁT!!")
 * Dùng bộ lọc Formant thanh quản nam (F1 ~ 620Hz, F2 ~ 1180Hz) trên cụm 4 giọng hơi lệch cao độ + hơi thở đám đông!
 */
function playArmyShout(audio, start = 0, { power = 1.0, duration = 0.52, pitchBase = 152, triumphant = false } = {}) {
  if (!masterOut || !noiseBuffer) return;
  const now = audio.currentTime + start;
  const voices = triumphant
    ? [0.91, 1.0, 1.12, 1.26] // Reo hò khải hoàn rộng quãng
    : [0.93, 0.99, 1.04, 1.11]; // Hô xung phong đồng thanh trầm hùng

  // Hai bộ lọc Formant thanh quản mở khẩu hình "À — Ô!"
  const f1 = audio.createBiquadFilter();
  f1.type = 'bandpass';
  f1.frequency.setValueAtTime(triumphant ? 640 : 540, now);
  f1.frequency.linearRampToValueAtTime(triumphant ? 780 : 710, now + duration * 0.35);
  f1.frequency.linearRampToValueAtTime(520, now + duration);
  f1.Q.setValueAtTime(3.2, now);

  const f2 = audio.createBiquadFilter();
  f2.type = 'bandpass';
  f2.frequency.setValueAtTime(triumphant ? 1240 : 1080, now);
  f2.frequency.linearRampToValueAtTime(triumphant ? 1420 : 1260, now + duration * 0.4);
  f2.frequency.linearRampToValueAtTime(980, now + duration);
  f2.Q.setValueAtTime(4.0, now);

  const warmLp = audio.createBiquadFilter();
  warmLp.type = 'lowpass';
  warmLp.frequency.setValueAtTime(2400, now);

  const busGain = audio.createGain();
  busGain.gain.setValueAtTime(0.001, now);
  busGain.gain.linearRampToValueAtTime(0.24 * power, now + Math.min(0.075, duration * 0.18));
  busGain.gain.setValueAtTime(0.21 * power, now + duration * 0.52);
  busGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  f1.connect(warmLp);
  f2.connect(warmLp);
  warmLp.connect(busGain);
  busGain.connect(masterOut);

  voices.forEach((ratio, idx) => {
    const osc = audio.createOscillator();
    osc.type = 'sawtooth';
    const f0 = pitchBase * ratio * (0.98 + Math.random() * 0.04);
    const vStart = now + idx * 0.014;
    osc.frequency.setValueAtTime(f0 * 0.88, vStart);
    osc.frequency.linearRampToValueAtTime(f0 * (triumphant ? 1.18 : 1.08), vStart + duration * 0.28);
    osc.frequency.exponentialRampToValueAtTime(f0 * (triumphant ? 1.05 : 0.86), vStart + duration);
    const vg = audio.createGain();
    vg.gain.setValueAtTime(0.32, vStart);
    osc.connect(vg);
    vg.connect(f1);
    vg.connect(f2);
    osc.start(vStart);
    osc.stop(vStart + duration + 0.03);
  });

  // Hơi thở & tiếng hô đám đông ở dải trung-cao tạo cảm giác hàng trăm binh sĩ đồng thanh
  playNoiseBurst(audio, {
    start: start + 0.01,
    duration: duration * 0.88,
    filterType: 'bandpass',
    freqStart: triumphant ? 1350 : 1120,
    freqEnd: 720,
    q: 1.6,
    gain: 0.13 * power,
  });
}

/**
 * TIẾNG THÁP CUNG THỦ BẮN LIÊN CHÂU 2 MŨI TÊN ("PHỰT-VÚT! PHỰT-VÚT!")
 * Gọn gàng, tinh tế, dễ nhận biết ngay khi tháp bắn mà không bị gắt tai khi nhiều tháp hoạt động cùng lúc.
 */
function playArcherTowerVolley(audio, start = 0) {
  for (let i = 0; i < 2; i += 1) {
    const t = start + i * 0.082;
    const pitchVar = i === 0 ? 1.0 : 1.07;
    // Tiếng dây cung & khung gỗ tháp bật đàn hồi
    playTone(audio, {
      start: t,
      duration: 0.068,
      type: 'triangle',
      freqStart: 310 * pitchVar,
      freqEnd: 128 * pitchVar,
      gain: 0.13,
      filterFreq: 820,
    });
    // Tiếng lông vũ mũi tên xé gió sắc gọn
    playNoiseBurst(audio, {
      start: t + 0.012,
      duration: 0.115,
      filterType: 'bandpass',
      freqStart: 3300 * pitchVar,
      freqEnd: 920,
      q: 2.4,
      gain: 0.145,
    });
  }
}

/**
 * TIẾNG BOM NỔ / HỎA THUYỀN / HỎA CÔNG CẢM TỬ
 * Sóng xung kích sub-bass rền vang + vụ nổ trung tần + lửa bùng & mảnh vỡ gỗ đá!
 */
function playBombExplosion(audio, start = 0, power = 1.0) {
  // 1. Sub-bass shockwave đầm chắc
  playTone(audio, { start, duration: 0.62, type: 'sine', freqStart: 102, freqEnd: 22, gain: 0.50 * power });
  playTone(audio, { start: start + 0.01, duration: 0.32, type: 'triangle', freqStart: 165, freqEnd: 34, gain: 0.24 * power, filterFreq: 320 });
  // 2. Vụ nổ chính dày lực
  playNoiseBurst(audio, { start, duration: 0.72, filterType: 'lowpass', freqStart: 1450, freqEnd: 95, q: 0.85, gain: 0.44 * power });
  // 3. Tiếng lửa bùng & mảnh vỡ văng tung tóe
  playNoiseBurst(audio, { start: start + 0.06, duration: 0.48, filterType: 'bandpass', freqStart: 2200, freqEnd: 460, q: 1.1, gain: 0.22 * power });
  playNoiseBurst(audio, { start: start + 0.18, duration: 0.36, filterType: 'highpass', freqStart: 2600, freqEnd: 900, q: 1.0, gain: 0.12 * power });
}

/**
 * TIẾNG CÔNG THÀNH / XUNG XA HÚC CỔNG THÀNH
 * Tiếng gỗ sồi va đập tường đá nặng nề + đá vụn rơi + tiếng hô xung phong công thành!
 */
function playSiegeImpact(audio, start = 0, { heavyRam = false } = {}) {
  const p = heavyRam ? 1.1 : 0.86;
  // Cú húc gỗ sồi nặng nề
  playTone(audio, { start, duration: heavyRam ? 0.36 : 0.26, type: 'sine', freqStart: 118, freqEnd: 36, gain: 0.42 * p });
  playTone(audio, { start, duration: 0.16, type: 'triangle', freqStart: 245, freqEnd: 78, gain: 0.24 * p, filterFreq: 520 });
  // Đá gạch rung chuyển & vỡ vụn
  playNoiseBurst(audio, { start: start + 0.01, duration: heavyRam ? 0.42 : 0.28, filterType: 'lowpass', freqStart: 1050, freqEnd: 170, q: 1.1, gain: 0.34 * p });
  playNoiseBurst(audio, { start: start + 0.09, duration: 0.22, filterType: 'bandpass', freqStart: 1350, freqEnd: 420, q: 1.8, gain: 0.18 * p });
  // Tiếng đao kiếm công thành & tiếng hô ngắn
  playSwordClash(audio, start + 0.04, heavyRam ? 0.72 : 0.52);
  if (heavyRam) {
    playArmyShout(audio, start + 0.03, { power: 0.82, duration: 0.46, pitchBase: 146 });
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
      gain: (0.058 / (1 + idx * 0.35)) * power,
    });
  });
  playNoiseBurst(audio, { start, duration: 0.08, filterType: 'highpass', freqStart: 3600, freqEnd: 1800, q: 1.4, gain: 0.18 * power });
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
      gain: (0.13 / (1 + idx * 0.4)) * power,
    });
  });
  playNoiseBurst(audio, { start, duration: 0.22, filterType: 'bandpass', freqStart: 1200, freqEnd: 480, q: 2, gain: 0.15 * power });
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
    const isPriority = type === 'drum' || type === 'capture' || type === 'wall_break' || type === 'bomb'
      || type === 'siege_ram' || type === 'war_cry' || type === 'harvest' || type === 'build';
    if (!isPriority && recentBurstCount >= 4) return;
    const minGap = type === 'drum' || type === 'capture' || type === 'bomb' ? 180
      : type === 'war_cry' ? 280
        : type === 'archer_tower' ? 135
          : type === 'cannon' || type === 'shoot' || type === 'siege' ? 95
            : type === 'click' ? 45
              : 65;
    if (nowMs - (lastPlayedAt.get(type) || 0) < minGap) return;
    lastPlayedAt.set(type, nowMs);
    recentBurstCount += 1;

    // Tự động Auto-Ducking nhẹ nhạc nền cho các âm thanh chiến trận trọng điểm để âm thanh tổng thể tách bạch, rõ ràng!
    if (type === 'bomb' || type === 'capture' || type === 'wall_break' || type === 'war_cry' || type === 'siege_ram' || type === 'drum') {
      duckWarBgm(type === 'capture' || type === 'bomb' ? 950 : 720);
    }

    if (type === 'drum') {
      // 3 nhịp Trống Đại Hán + Tù Và Khai Chiến trầm hùng!
      playTaikoHit(audio, 0, 0.88);
      playTaikoHit(audio, 0.16, 0.84);
      playTaikoHit(audio, 0.32, 1.1);
      playWarHorn(audio, 0.24, 130.8, 0.78, 0.15);
    } else if (type === 'war_cry') {
      // Tiếng quân đội hô vang khí thế xung trận (Tổng lực / Đại quân xuất kích / Phục kích!)
      playTaikoHit(audio, 0, 0.85);
      playWarHorn(audio, 0.04, 146.8, 0.52, 0.12);
      playArmyShout(audio, 0.05, { power: 1.0, duration: 0.56, pitchBase: 152 });
      for (let step = 0; step < 3; step += 1) {
        const t0 = 0.14 + step * 0.095;
        playTone(audio, { start: t0, duration: 0.075, type: 'triangle', freqStart: 108 - step * 4, freqEnd: 46, gain: 0.14, filterFreq: 260 });
      }
    } else if (type === 'bomb') {
      // Tiếng bom / Hỏa thuyền cảm tử / Hỏa công nổ vang trời!
      playBombExplosion(audio, 0, 1.0);
    } else if (type === 'cannon') {
      // Tiếng Đại Bác / Pháo Thạch nổ ĐÙNG rền vang!
      playTone(audio, { start: 0, duration: 0.46, type: 'sine', freqStart: 106, freqEnd: 25, gain: 0.46 });
      playNoiseBurst(audio, { start: 0, duration: 0.52, filterType: 'lowpass', freqStart: 1180, freqEnd: 105, q: 0.9, gain: 0.40 });
      playNoiseBurst(audio, { start: 0.04, duration: 0.24, filterType: 'bandpass', freqStart: 420, freqEnd: 140, q: 1.5, gain: 0.23 });
    } else if (type === 'siege_ram') {
      // Xung Xa húc cổng thành chấn động + quân hô công thành!
      playSiegeImpact(audio, 0, { heavyRam: true });
    } else if (type === 'siege') {
      // Tiếng công thành giao tranh dưới chân tường thành!
      playSiegeImpact(audio, 0, { heavyRam: false });
    } else if (type === 'wall_break') {
      // Tiếng vỡ tường thành đá đổ sụp rầm rầm!
      playTone(audio, { start: 0, duration: 0.40, type: 'sine', freqStart: 95, freqEnd: 26, gain: 0.45 });
      playNoiseBurst(audio, { start: 0, duration: 0.46, filterType: 'lowpass', freqStart: 1120, freqEnd: 150, q: 1.0, gain: 0.38 });
      playNoiseBurst(audio, { start: 0.08, duration: 0.30, filterType: 'bandpass', freqStart: 880, freqEnd: 300, q: 2.2, gain: 0.22 });
      playNoiseBurst(audio, { start: 0.18, duration: 0.24, filterType: 'highpass', freqStart: 1500, freqEnd: 580, q: 1.2, gain: 0.15 });
    } else if (type === 'wall_hit' || type === 'knock') {
      // Va chạm tường đá / cọc ngầm / công sự nặng nề
      playTone(audio, { start: 0, duration: 0.18, type: 'triangle', freqStart: 145, freqEnd: 46, gain: 0.30, filterFreq: 380 });
      playNoiseBurst(audio, { start: 0, duration: 0.15, filterType: 'bandpass', freqStart: 780, freqEnd: 220, q: 1.4, gain: 0.24 });
    } else if (type === 'archer_tower') {
      // Tháp Cung Thủ bắn liên châu 2 mũi tên sắc gọn!
      playArcherTowerVolley(audio, 0);
    } else if (type === 'shoot') {
      // Tiếng dây cung bật gỗ "PHỰT!" + mũi tên xé gió "VÚT!"
      playTone(audio, { start: 0, duration: 0.072, type: 'triangle', freqStart: 260, freqEnd: 115, gain: 0.14, filterFreq: 700 });
      playNoiseBurst(audio, { start: 0.01, duration: 0.115, filterType: 'bandpass', freqStart: 2850, freqEnd: 850, q: 2.0, gain: 0.15 });
    } else if (type === 'march') {
      // Tiếng hành quân xuất kích: Trống lệnh + tiếng hô ngắn gọn (cooldown 480ms chống lặp ồn) + 3 nhịp bước chân!
      playTaikoHit(audio, 0, 0.68);
      if (nowMs - (lastPlayedAt.get('_march_shout') || 0) >= 480) {
        lastPlayedAt.set('_march_shout', nowMs);
        playArmyShout(audio, 0.03, { power: 0.56, duration: 0.32, pitchBase: 158 });
      }
      for (let step = 0; step < 3; step += 1) {
        const t0 = 0.09 + step * 0.105;
        playTone(audio, { start: t0, duration: 0.075, type: 'triangle', freqStart: 105 - step * 4, freqEnd: 46, gain: 0.15, filterFreq: 260 });
        playNoiseBurst(audio, { start: t0, duration: 0.065, filterType: 'bandpass', freqStart: 540, freqEnd: 220, q: 1.3, gain: 0.11 });
      }
    } else if (type === 'clash' || type === 'sword') {
      playSwordClash(audio, 0, 0.92);
      playTaikoHit(audio, 0.02, 0.42);
    } else if (type === 'shield') {
      // Khiên sắt đỡ đạn / Gia cố tường "BOONG-KENG!"
      playTone(audio, { start: 0, duration: 0.2, type: 'triangle', freqStart: 410, freqEnd: 240, gain: 0.20 });
      playSwordClash(audio, 0, 0.62);
    } else if (type === 'fire') {
      // Hỏa công / Phóng Hỏa Thuyền bùng cháy "PHỪNG!"
      playTone(audio, { start: 0, duration: 0.32, type: 'sawtooth', freqStart: 130, freqEnd: 48, gain: 0.20, filterFreq: 340 });
      playNoiseBurst(audio, { start: 0, duration: 0.46, filterType: 'bandpass', freqStart: 1600, freqEnd: 360, q: 0.85, gain: 0.32 });
    } else if (type === 'trap' || type === 'stun') {
      // Bẫy kích hoạt + tiếng thép bật & chiêng cảnh báo
      playSwordClash(audio, 0, 0.85);
      playTone(audio, { start: 0.04, duration: 0.26, type: 'sawtooth', freqStart: 310, freqEnd: 155, gain: 0.15, filterFreq: 900 });
    } else if (type === 'capture') {
      // Hạ thành / Thắng lợi: Chiêng Đồng + Trống Trận + Kèn Khải Hoàn + Tiếng quân reo hò!
      playGong(audio, 0, 0.90);
      playTaikoHit(audio, 0.02, 0.90);
      playWarHorn(audio, 0.12, 196.0, 0.36, 0.12);
      playWarHorn(audio, 0.34, 261.6, 0.52, 0.14);
      playArmyShout(audio, 0.18, { power: 0.72, duration: 0.52, pitchBase: 168, triumphant: true });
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
          gain: 0.13,
          filterFreq: 2400,
        });
      });
    } else if (type === 'build') {
      // Tiếng búa gỗ công binh dựng Tháp Cung / Trại / Pháo / Cọc Ngầm chắc nịch!
      playTaikoHit(audio, 0, 0.65);
      playTone(audio, { start: 0.06, duration: 0.12, type: 'triangle', freqStart: 320, freqEnd: 150, gain: 0.22 });
      playNoiseBurst(audio, { start: 0.05, duration: 0.09, filterType: 'bandpass', freqStart: 1200, freqEnd: 420, q: 1.6, gain: 0.18 });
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
          gain: 0.12,
          filterFreq: 2600,
        });
      });
    } else if (type === 'click') {
      // Tiếng bấm nút/chọn thành bằng gỗ trầm nhẹ, không gây ồn
      playTone(audio, { start: 0, duration: 0.045, type: 'triangle', freqStart: 420, freqEnd: 240, gain: 0.09, filterFreq: 1100 });
    } else {
      playTaikoHit(audio, 0, 0.55);
    }
  } catch { /* ignore audio restrictions */ }
}
