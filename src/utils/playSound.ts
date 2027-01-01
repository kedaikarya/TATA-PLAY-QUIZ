let sharedAudioCtx: AudioContext | null = null;
let iosHardwarePrimed = false;
let globalUnlockInstalled = false;

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: {
    type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
  };
}

/**
 * Mengaktifkan sesi audio "playback" pada iOS 17+ Safari agar Web Audio API
 * tetap bersuara meskipun tombol fisik Silent / Mode Senyap iPhone aktif.
 */
function enableIosPlaybackAudioSession(): void {
  try {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as NavigatorWithAudioSession;
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // Abaikan jika browser tidak mendukung AudioSession API
  }
}

function isAudioCtxPaused(ctx: AudioContext): boolean {
  const state = ctx.state as string;
  return state === 'suspended' || state === 'interrupted';
}

function resetCachedAudioNodes(): void {
  bgmState.masterGain = null;
  bgmState.filterNode = null;
  dinoBgmState.masterGain = null;
  dinoBgmState.filterNode = null;
  pancingWaveGain = null;
  pancingWaveStarted = false;
  iosHardwarePrimed = false;
}

function ensureAudioContextInstance(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (sharedAudioCtx && sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = null;
      resetCachedAudioNodes();
    }
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
      iosHardwarePrimed = false;
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function primeIosAudioHardware(ctx: AudioContext): void {
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    iosHardwarePrimed = true;
  } catch {
    // Abaikan jika buffer senyap gagal diputar sebelum gesture sah
  }
}

/**
 * Membuka kunci AudioContext pada iPhone / iOS Safari di dalam event interaksi pengguna
 * (touchstart, touchend, click, pointerdown, keydown). Aman dipanggil berulang kali.
 */
export function unlockAudioContext(): AudioContext | null {
  enableIosPlaybackAudioSession();
  const ctx = ensureAudioContextInstance();
  if (!ctx) return null;

  if (isAudioCtxPaused(ctx)) {
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Abaikan penolakan sementara
    }
  }

  if (!iosHardwarePrimed || ctx.state !== 'running') {
    primeIosAudioHardware(ctx);
  }

  return ctx;
}

function getAudioContext(): AudioContext | null {
  enableIosPlaybackAudioSession();
  const ctx = ensureAudioContextInstance();
  if (!ctx) return null;
  if (isAudioCtxPaused(ctx)) {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function runWhenAudioReady(ctx: AudioContext, play: (activeCtx: AudioContext) => void): void {
  if (ctx.state === 'running') {
    play(ctx);
    return;
  }
  if (!isAudioCtxPaused(ctx)) return;
  const requestedAt = Date.now();
  try {
    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running' && Date.now() - requestedAt <= 450) {
          play(ctx);
        }
      })
      .catch(() => {});
  } catch {
    // Abaikan jika browser belum mengizinkan resume
  }
}

function installGlobalIosAudioUnlock(): void {
  if (globalUnlockInstalled) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  globalUnlockInstalled = true;

  const handleGestureUnlock = () => {
    if (sharedAudioCtx && sharedAudioCtx.state === 'running' && iosHardwarePrimed) {
      return;
    }
    unlockAudioContext();
  };

  const handleResumeOnReturn = () => {
    if (document.visibilityState !== 'visible') return;
    enableIosPlaybackAudioSession();
    if (!sharedAudioCtx) return;
    if (isAudioCtxPaused(sharedAudioCtx)) {
      iosHardwarePrimed = false;
      sharedAudioCtx.resume().catch(() => {});
    }
  };

  const gestureEvents: Array<keyof WindowEventMap> = [
    'touchstart',
    'touchend',
    'pointerdown',
    'click',
    'keydown',
  ];
  gestureEvents.forEach((evt) => {
    window.addEventListener(evt, handleGestureUnlock, { capture: true, passive: true });
  });
  document.addEventListener('visibilitychange', handleResumeOnReturn);
  window.addEventListener('pageshow', handleResumeOnReturn);
}

installGlobalIosAudioUnlock();

export type SoundCue = 'tap' | 'correct' | 'wrong' | 'roll' | 'victory';

export function playSoundCue(cue: SoundCue, muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  runWhenAudioReady(ctx, (activeCtx) => {
    const now = activeCtx.currentTime;

    const playTone = (
      frequency: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = 'sine',
      gainPeak = 0.06
    ) => {
      const osc = activeCtx.createOscillator();
      const gain = activeCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(activeCtx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    switch (cue) {
      case 'tap':
        playTone(520, 0, 0.07, 'sine', 0.035);
        break;
      case 'correct':
        playTone(523.25, 0, 0.14, 'triangle', 0.06);
        playTone(659.25, 0.09, 0.18, 'triangle', 0.06);
        break;
      case 'wrong':
        playTone(260, 0, 0.14, 'sawtooth', 0.03);
        playTone(210, 0.1, 0.18, 'sawtooth', 0.028);
        break;
      case 'roll':
        playTone(360, 0, 0.06, 'square', 0.022);
        playTone(440, 0.07, 0.06, 'square', 0.022);
        playTone(540, 0.14, 0.08, 'square', 0.022);
        break;
      case 'victory':
        playTone(523.25, 0, 0.16, 'triangle', 0.065);
        playTone(659.25, 0.12, 0.16, 'triangle', 0.065);
        playTone(783.99, 0.24, 0.18, 'triangle', 0.065);
        playTone(1046.5, 0.36, 0.34, 'triangle', 0.07);
        break;
    }
  });
}

export type LebahSfx = 'click' | 'place' | 'remove' | 'shuffle' | 'correct' | 'wrong';

export function playLebahSfx(type: LebahSfx, muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  runWhenAudioReady(ctx, (activeCtx) => {
    const now = activeCtx.currentTime;

    const note = (freq: number, offset: number, dur: number, peak = 0.06) => {
      const osc = activeCtx.createOscillator();
      const gain = activeCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(gain);
      gain.connect(activeCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.03);
    };

    switch (type) {
      case 'click':
        note(523.25, 0, 0.08, 0.045); // C5
        break;
      case 'place':
        note(659.25, 0, 0.09, 0.055); // E5
        break;
      case 'remove':
        note(440, 0, 0.075, 0.04); // A4
        break;
      case 'shuffle':
        note(587.33, 0, 0.07, 0.045); // D5
        note(739.99, 0.06, 0.07, 0.045); // F#5
        break;
      case 'correct':
        note(523.25, 0, 0.32, 0.055); // C5
        note(659.25, 0.03, 0.32, 0.055); // E5
        note(783.99, 0.06, 0.34, 0.055); // G5
        note(1046.5, 0.09, 0.38, 0.065); // C6
        break;
      case 'wrong':
        note(174.61, 0, 0.18, 0.06); // F3
        note(164.81, 0.1, 0.24, 0.055); // E3
        break;
    }
  });
}

/* --------------------- Lebah Kata 3D Background Music --------------------- */

interface BgmState {
  intervalId: number | null;
  masterGain: GainNode | null;
  filterNode: BiquadFilterNode | null;
  step: number;
  running: boolean;
}

const bgmState: BgmState = {
  intervalId: null,
  masterGain: null,
  filterNode: null,
  step: 0,
  running: false,
};

// Ceria & tenang (progresi C -> Am -> F -> G dalam tangga nada pentatonik hangat)
const BGM_CHORDS: Array<{
  bass: number;
  pad: number[];
  melody: Array<number | null>;
}> = [
  {
    bass: 130.81, // C3
    pad: [261.63, 329.63, 392.0], // C4 E4 G4
    melody: [523.25, null, 659.25, 783.99, null, 659.25, 587.33, null],
  },
  {
    bass: 110.0, // A2
    pad: [220.0, 261.63, 329.63], // A3 C4 E4
    melody: [523.25, null, 659.25, null, 880.0, 783.99, 659.25, null],
  },
  {
    bass: 174.61, // F3 (lembut)
    pad: [261.63, 349.23, 440.0], // C4 F4 A4
    melody: [698.46, null, 659.25, 523.25, null, 587.33, 659.25, null],
  },
  {
    bass: 196.0, // G3
    pad: [246.94, 293.66, 392.0], // B3 D4 G4
    melody: [587.33, null, 659.25, 783.99, null, 659.25, 523.25, null],
  },
];

function scheduleBgmStep(): void {
  const ctx = sharedAudioCtx;
  if (!ctx || !bgmState.masterGain || !bgmState.filterNode || ctx.state !== 'running') {
    return;
  }

  const now = ctx.currentTime;
  const barIdx = Math.floor(bgmState.step / 8) % BGM_CHORDS.length;
  const beatIdx = bgmState.step % 8;
  const chord = BGM_CHORDS[barIdx];

  // Warm soft pad di awal setiap bar
  if (beatIdx === 0) {
    chord.pad.forEach((freq) => {
      if (!bgmState.filterNode) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.25);
      osc.connect(gain);
      gain.connect(bgmState.filterNode);
      osc.start(now);
      osc.stop(now + 2.35);
    });
  }

  // Petikan bass lembut pada ketukan 1 & 5
  if (beatIdx === 0 || beatIdx === 4) {
    const bassOsc = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bassOsc.type = 'triangle';
    bassOsc.frequency.setValueAtTime(chord.bass, now);
    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.exponentialRampToValueAtTime(beatIdx === 0 ? 0.16 : 0.1, now + 0.03);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    bassOsc.connect(bassGain);
    bassGain.connect(bgmState.filterNode);
    bassOsc.start(now);
    bassOsc.stop(now + 0.6);
  }

  // Arpeggio kalimba/marimba hangat
  const melFreq = chord.melody[beatIdx];
  if (melFreq) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(melFreq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(gain);
    gain.connect(bgmState.filterNode);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  bgmState.step = (bgmState.step + 1) % (BGM_CHORDS.length * 8);
}

export function startLebahBgm(muted: boolean): void {
  if (muted) {
    setLebahBgmMuted(true);
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) return;

  if (!bgmState.masterGain || !bgmState.filterNode) {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const filterNode = ctx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.setValueAtTime(1150, ctx.currentTime);
    filterNode.connect(masterGain);

    bgmState.masterGain = masterGain;
    bgmState.filterNode = filterNode;
  }

  // Volume nyaman di bawah SFX klik/benar/salah
  bgmState.masterGain.gain.setTargetAtTime(0.14, ctx.currentTime, 0.25);

  if (!bgmState.running) {
    bgmState.running = true;
    bgmState.step = 0;
    scheduleBgmStep();
    // ~104 BPM eighth-note grid (288ms/step)
    bgmState.intervalId = window.setInterval(scheduleBgmStep, 290);
  }
}

export function setLebahBgmMuted(muted: boolean): void {
  if (!sharedAudioCtx || !bgmState.masterGain) return;
  bgmState.masterGain.gain.setTargetAtTime(
    muted ? 0.0001 : 0.14,
    sharedAudioCtx.currentTime,
    0.15
  );
}

export function stopLebahBgm(): void {
  if (bgmState.intervalId !== null) {
    window.clearInterval(bgmState.intervalId);
    bgmState.intervalId = null;
  }
  bgmState.running = false;
  if (sharedAudioCtx && bgmState.masterGain) {
    try {
      bgmState.masterGain.gain.setTargetAtTime(0.0001, sharedAudioCtx.currentTime, 0.08);
    } catch {
      // Ignore audio teardown errors
    }
  }
}

/* --------------------- Dino Bricks 3D Audio & BGM ------------------------- */

export type DinoSfx = 'jump' | 'correct' | 'wrong';

export function playDinoSfx(type: DinoSfx, muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  runWhenAudioReady(ctx, (activeCtx) => {
    const now = activeCtx.currentTime;

    const playNote = (
      freq: number,
      offset: number,
      duration: number,
      wave: OscillatorType,
      peak: number
    ) => {
      const osc = activeCtx.createOscillator();
      const gain = activeCtx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      osc.connect(gain);
      gain.connect(activeCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.03);
    };

    switch (type) {
      case 'jump':
        // E5 naik cepat agar terasa ringan & playful
        playNote(659.25, 0, 0.09, 'triangle', 0.06);
        playNote(783.99, 0.04, 0.09, 'triangle', 0.045);
        break;
      case 'correct':
        // G5 -> B5 -> C6 ceria saat lolos kuis
        playNote(783.99, 0, 0.14, 'triangle', 0.07);
        playNote(987.77, 0.06, 0.16, 'triangle', 0.065);
        playNote(1046.5, 0.12, 0.24, 'triangle', 0.07);
        break;
      case 'wrong':
        // C3 turun saat brick berantakan
        playNote(196.0, 0, 0.16, 'sawtooth', 0.04);
        playNote(130.81, 0.11, 0.3, 'sawtooth', 0.045);
        break;
    }
  });
}

const dinoBgmState: BgmState = {
  intervalId: null,
  masterGain: null,
  filterNode: null,
  step: 0,
  running: false,
};

// Melodi petualangan ceria dari Dino Bricks 3D asli:
// C5 E5 G5 A5 G5 E5 D5 G4 C5 E5 G5 C6 B5 G5 F5 D5
const DINO_MELODY_HZ: number[] = [
  523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 392.0,
  523.25, 659.25, 783.99, 1046.5, 987.77, 783.99, 698.46, 587.33,
];

// Bass: C3 / G2 / A2 / F2 / G2
const DINO_BASS_HZ: Array<number | null> = [
  130.81, null, 130.81, null, 98.0, null, 98.0, null,
  110.0, null, 110.0, null, 87.31, null, 98.0, null,
];

function scheduleDinoBgmStep(): void {
  const ctx = sharedAudioCtx;
  if (!ctx || !dinoBgmState.masterGain || !dinoBgmState.filterNode || ctx.state !== 'running') {
    return;
  }

  const now = ctx.currentTime;
  const idx = dinoBgmState.step % DINO_MELODY_HZ.length;
  const mFreq = DINO_MELODY_HZ[idx];
  const bFreq = DINO_BASS_HZ[idx];

  if (mFreq) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(mFreq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
    osc.connect(gain);
    gain.connect(dinoBgmState.filterNode);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  if (bFreq) {
    const bassOsc = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bassOsc.type = 'triangle';
    bassOsc.frequency.setValueAtTime(bFreq, now);
    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.exponentialRampToValueAtTime(0.18, now + 0.012);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    bassOsc.connect(bassGain);
    bassGain.connect(dinoBgmState.filterNode);
    bassOsc.start(now);
    bassOsc.stop(now + 0.25);
  }

  dinoBgmState.step = (dinoBgmState.step + 1) % DINO_MELODY_HZ.length;
}

export function startDinoBgm(muted: boolean): void {
  if (muted) {
    setDinoBgmMuted(true);
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) return;

  if (!dinoBgmState.masterGain || !dinoBgmState.filterNode) {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const filterNode = ctx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.setValueAtTime(1600, ctx.currentTime);
    filterNode.connect(masterGain);

    dinoBgmState.masterGain = masterGain;
    dinoBgmState.filterNode = filterNode;
  }

  dinoBgmState.masterGain.gain.setTargetAtTime(0.14, ctx.currentTime, 0.18);

  if (!dinoBgmState.running) {
    dinoBgmState.running = true;
    dinoBgmState.step = 0;
    scheduleDinoBgmStep();
    dinoBgmState.intervalId = window.setInterval(scheduleDinoBgmStep, 220);
  }
}

export function setDinoBgmMuted(muted: boolean): void {
  if (!sharedAudioCtx || !dinoBgmState.masterGain) return;
  dinoBgmState.masterGain.gain.setTargetAtTime(
    muted ? 0.0001 : 0.14,
    sharedAudioCtx.currentTime,
    0.12
  );
}

export function stopDinoBgm(): void {
  if (dinoBgmState.intervalId !== null) {
    window.clearInterval(dinoBgmState.intervalId);
    dinoBgmState.intervalId = null;
  }
  dinoBgmState.running = false;
  if (sharedAudioCtx && dinoBgmState.masterGain) {
    try {
      dinoBgmState.masterGain.gain.setTargetAtTime(0.0001, sharedAudioCtx.currentTime, 0.08);
    } catch {
      // Ignore audio teardown errors
    }
  }
}

/* --------------------- SUHU (Susun Huruf) SFX ----------------------------- */

export type SuhuSfx = 'tap' | 'slide' | 'success' | 'error';

export function playSuhuSfx(type: SuhuSfx, muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  runWhenAudioReady(ctx, (activeCtx) => {
    const now = activeCtx.currentTime;
    const osc = activeCtx.createOscillator();
    const gain = activeCtx.createGain();
    osc.connect(gain);
    gain.connect(activeCtx.destination);

    switch (type) {
      case 'tap':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
        osc.start(now);
        osc.stop(now + 0.075);
        break;
      case 'slide':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.08);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
        osc.start(now);
        osc.stop(now + 0.11);
        break;
      case 'success':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        osc.frequency.setValueAtTime(783.99, now + 0.16);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.32);
        break;
      case 'error':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, now);
        gain.gain.setValueAtTime(0.065, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.18);
        break;
    }
  });
}

/* --------------------- PASANG KATA SFX ------------------------------------ */

export type PasangSfx = 'tap' | 'correct' | 'wrong' | 'win';

export function playPasangSfx(type: PasangSfx, muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  runWhenAudioReady(ctx, (activeCtx) => {
    const now = activeCtx.currentTime;
    const note = (
      freq: number,
      offset: number,
      duration: number,
      wave: OscillatorType,
      peak: number
    ) => {
      const osc = activeCtx.createOscillator();
      const gain = activeCtx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      osc.connect(gain);
      gain.connect(activeCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.02);
    };

    switch (type) {
      case 'tap':
        note(520, 0, 0.08, 'sine', 0.09);
        break;
      case 'correct':
        note(523.25, 0, 0.12, 'triangle', 0.12);
        note(659.25, 0.09, 0.12, 'triangle', 0.12);
        note(783.99, 0.18, 0.22, 'triangle', 0.13);
        break;
      case 'wrong':
        note(220, 0, 0.14, 'sawtooth', 0.06);
        note(165, 0.1, 0.2, 'sawtooth', 0.06);
        break;
      case 'win':
        note(523.25, 0, 0.22, 'triangle', 0.12);
        note(659.25, 0.12, 0.22, 'triangle', 0.12);
        note(783.99, 0.24, 0.22, 'triangle', 0.12);
        note(1046.5, 0.36, 0.34, 'triangle', 0.14);
        break;
    }
  });
}

/* --------------------- CARI KATA 3D SFX ----------------------------------- */

export type CariKataSfx = 'click' | 'wrong' | 'hint' | 'success';

export function playCariKataSfx(type: CariKataSfx, muted: boolean, combo = 1): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  runWhenAudioReady(ctx, (activeCtx) => {
    const now = activeCtx.currentTime;
    const tone = (
      freq: number,
      offset: number,
      dur: number,
      wave: OscillatorType,
      peak: number
    ) => {
      const osc = activeCtx.createOscillator();
      const gain = activeCtx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(gain);
      gain.connect(activeCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    };

    switch (type) {
      case 'click':
        tone(580, 0, 0.065, 'sine', 0.08);
        break;
      case 'wrong':
        tone(190, 0, 0.14, 'sawtooth', 0.07);
        tone(150, 0.095, 0.18, 'sawtooth', 0.07);
        break;
      case 'hint':
        tone(740, 0, 0.16, 'sine', 0.1);
        tone(980, 0.1, 0.22, 'sine', 0.11);
        break;
      case 'success': {
        const f = 460 * Math.pow(1.06, Math.min(combo, 6));
        tone(f, 0, 0.16, 'triangle', 0.11);
        tone(f * 1.25, 0.075, 0.18, 'triangle', 0.12);
        tone(f * 1.5, 0.15, 0.28, 'sine', 0.13);
        break;
      }
    }
  });
}

/* --------------------- PULAU PANCING CERIA 3D AUDIO ----------------------- */

let pancingWaveGain: GainNode | null = null;
let pancingWaveStarted = false;

export function setPancingWavesActive(active: boolean): void {
  if (!active && !sharedAudioCtx) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (!pancingWaveStarted && active) {
    try {
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i += 1) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.4;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 0.04;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start();
      lfo.start();

      pancingWaveGain = gain;
      pancingWaveStarted = true;
    } catch {
      return;
    }
  }

  if (pancingWaveGain) {
    pancingWaveGain.gain.setTargetAtTime(active ? 0.085 : 0.0001, ctx.currentTime, 0.3);
  }
}

export function playPancingSplash(muted: boolean, strength = 1.0): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  runWhenAudioReady(ctx, (activeCtx) => {
    try {
      const len = Math.floor(activeCtx.sampleRate * 0.28);
      const buf = activeCtx.createBuffer(1, len, activeCtx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (activeCtx.sampleRate * 0.07));
      }
      const src = activeCtx.createBufferSource();
      src.buffer = buf;
      const bp = activeCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, activeCtx.currentTime);
      bp.frequency.exponentialRampToValueAtTime(320, activeCtx.currentTime + 0.24);
      const g = activeCtx.createGain();
      g.gain.value = 0.16 * Math.min(strength, 1.3);
      src.connect(bp);
      bp.connect(g);
      g.connect(activeCtx.destination);
      src.start();
    } catch {
      // noop
    }
  });
}

export function playPancingTone(muted: boolean, freq = 520, dur = 0.12): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  runWhenAudioReady(ctx, (activeCtx) => {
    const osc = activeCtx.createOscillator();
    const gain = activeCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, activeCtx.currentTime);
    gain.gain.setValueAtTime(0.08, activeCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, activeCtx.currentTime + dur);
    osc.connect(gain);
    gain.connect(activeCtx.destination);
    osc.start();
    osc.stop(activeCtx.currentTime + dur + 0.02);
  });
}

/* --------------------- MENARA WARNA 3D SFX -------------------------------- */

export type MenaraWarnaSfx = 'place' | 'remove' | 'check' | 'success' | 'tap';

export function playMenaraSfx(type: MenaraWarnaSfx, muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  runWhenAudioReady(ctx, (activeCtx) => {
    const now = activeCtx.currentTime;
    const playNote = (
      freq: number,
      offset: number,
      duration: number,
      wave: OscillatorType,
      peak: number
    ) => {
      const osc = activeCtx.createOscillator();
      const gain = activeCtx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      osc.connect(gain);
      gain.connect(activeCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.02);
    };

    switch (type) {
      case 'tap':
        playNote(500, 0, 0.07, 'sine', 0.06);
        break;
      case 'place':
        playNote(587.33, 0, 0.08, 'triangle', 0.085);
        playNote(783.99, 0.03, 0.09, 'triangle', 0.065);
        break;
      case 'remove':
        playNote(340, 0, 0.09, 'triangle', 0.07);
        break;
      case 'check':
        playNote(300, 0, 0.12, 'sawtooth', 0.045);
        playNote(240, 0.08, 0.16, 'sawtooth', 0.04);
        break;
      case 'success':
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          playNote(freq, i * 0.09, 0.28, 'triangle', 0.11);
        });
        break;
    }
  });
}

/* ------------------- PLAY MENU FUTURISTIC INTRO AUDIO --------------------- */

/**
 * Memainkan audio futuristik singkat (~1,4 detik) bergaya konsol game modern
 * saat pengguna memasuki menu Play menggunakan Web Audio API tanpa file eksternal.
 * Mengembalikan Promise<boolean> yang bernilai true jika audio berhasil diputar.
 */
export async function playFuturisticPlayIntro(muted: boolean): Promise<boolean> {
  if (muted) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;

  if (isAudioCtxPaused(ctx)) {
    try {
      // Pada iOS Safari di luar user-gesture, ctx.resume() bisa menggantung tanpa pernah selesai.
      // Batasi tunggu 180ms agar listener sentuhan pertama selalu segera dipasang.
      await Promise.race([
        ctx.resume(),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 180);
        }),
      ]);
    } catch {
      return false;
    }
  }
  if (ctx.state !== 'running') return false;

  const now = ctx.currentTime + 0.02;

  // Master bus with smooth envelope so layers stay crisp & balanced
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(0.55, now + 0.05);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
  master.connect(ctx.destination);

  // Soft stereo-style echo feedback bus
  const delay = ctx.createDelay(0.5);
  delay.delayTime.setValueAtTime(0.14, now);
  const delayFb = ctx.createGain();
  delayFb.gain.setValueAtTime(0.28, now);
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.setValueAtTime(2400, now);
  const delayMix = ctx.createGain();
  delayMix.gain.setValueAtTime(0.22, now);
  delay.connect(delayFilter);
  delayFilter.connect(delayFb);
  delayFb.connect(delay);
  delayFilter.connect(delayMix);
  delayMix.connect(master);

  // 1. Sub-bass power-on swell (sci-fi boot feel)
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  const subFilter = ctx.createBiquadFilter();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(62, now);
  sub.frequency.exponentialRampToValueAtTime(118, now + 0.55);
  sub.frequency.exponentialRampToValueAtTime(82, now + 1.15);
  subFilter.type = 'lowpass';
  subFilter.frequency.setValueAtTime(260, now);
  subGain.gain.setValueAtTime(0.0001, now);
  subGain.gain.linearRampToValueAtTime(0.26, now + 0.14);
  subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
  sub.connect(subFilter);
  subFilter.connect(subGain);
  subGain.connect(master);
  sub.start(now);
  sub.stop(now + 1.25);

  // 2. Resonant futuristic portal sweep
  const sweepFilter = ctx.createBiquadFilter();
  sweepFilter.type = 'lowpass';
  sweepFilter.Q.setValueAtTime(5.5, now);
  sweepFilter.frequency.setValueAtTime(220, now);
  sweepFilter.frequency.exponentialRampToValueAtTime(2600, now + 0.42);
  sweepFilter.frequency.exponentialRampToValueAtTime(520, now + 1.1);

  const sweepGain = ctx.createGain();
  sweepGain.gain.setValueAtTime(0.0001, now);
  sweepGain.gain.linearRampToValueAtTime(0.11, now + 0.12);
  sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

  sweepFilter.connect(sweepGain);
  sweepGain.connect(master);
  sweepGain.connect(delay);

  [110, 164.81].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx === 0 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + 0.65);
    osc.detune.setValueAtTime(idx === 0 ? -7 : 7, now);
    osc.connect(sweepFilter);
    osc.start(now);
    osc.stop(now + 1.1);
  });

  // 3. Crystalline sci-fi arpeggio (C5 - G5 - B5 - D6 - E6)
  const arpNotes = [
    { freq: 523.25, t: 0.08, dur: 0.42 },
    { freq: 783.99, t: 0.19, dur: 0.45 },
    { freq: 987.77, t: 0.30, dur: 0.5 },
    { freq: 1174.66, t: 0.41, dur: 0.55 },
    { freq: 1318.51, t: 0.52, dur: 0.72 },
  ];

  for (const n of arpNotes) {
    const start = now + n.t;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.105, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(n.freq * 1.4, start);
    f.Q.setValueAtTime(1.2, start);

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.setValueAtTime(n.freq, start);

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(n.freq * 2, start);
    oscB.detune.setValueAtTime(5, start);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.28, start);

    oscA.connect(f);
    oscB.connect(overtoneGain);
    overtoneGain.connect(f);
    f.connect(g);
    g.connect(master);
    g.connect(delay);

    oscA.start(start);
    oscB.start(start);
    oscA.stop(start + n.dur + 0.04);
    oscB.stop(start + n.dur + 0.04);
  }

  // 4. Crisp high harmonic tail chime
  const chimeStart = now + 0.62;
  const chimeOsc = ctx.createOscillator();
  const chimeGain = ctx.createGain();
  chimeOsc.type = 'sine';
  chimeOsc.frequency.setValueAtTime(1567.98, chimeStart);
  chimeGain.gain.setValueAtTime(0.0001, chimeStart);
  chimeGain.gain.linearRampToValueAtTime(0.065, chimeStart + 0.018);
  chimeGain.gain.exponentialRampToValueAtTime(0.0001, chimeStart + 0.85);
  chimeOsc.connect(chimeGain);
  chimeGain.connect(master);
  chimeGain.connect(delay);
  chimeOsc.start(chimeStart);
  chimeOsc.stop(chimeStart + 0.9);

  return true;
}

/* --------------------- KUBOMISI 3D SFX ------------------------------------ */

export type KuboMisiSfx = 'move' | 'switch' | 'portal' | 'fall' | 'win' | 'wrong' | 'rescue';

export function playKuboMisiSfx(type: KuboMisiSfx, muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  runWhenAudioReady(ctx, (activeCtx) => {
    const now = activeCtx.currentTime;
    const playNote = (
      freq: number,
      offset: number,
      duration: number,
      wave: OscillatorType,
      peak: number
    ) => {
      const osc = activeCtx.createOscillator();
      const gain = activeCtx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      osc.connect(gain);
      gain.connect(activeCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.025);
    };

    switch (type) {
      case 'move':
        playNote(523.25, 0, 0.09, 'triangle', 0.075); // C5
        break;
      case 'switch':
        playNote(659.25, 0, 0.12, 'triangle', 0.075); // E5
        playNote(783.99, 0.04, 0.15, 'triangle', 0.065); // G5
        break;
      case 'portal':
        playNote(440.0, 0, 0.16, 'sine', 0.07); // A4
        playNote(659.25, 0.04, 0.18, 'sine', 0.065); // E5
        playNote(880.0, 0.09, 0.24, 'sine', 0.07); // A5
        break;
      case 'fall':
        playNote(329.63, 0, 0.16, 'sawtooth', 0.04); // E4
        playNote(261.63, 0.08, 0.18, 'sawtooth', 0.036); // C4
        playNote(196.0, 0.17, 0.26, 'sawtooth', 0.034); // G3
        break;
      case 'win':
        playNote(523.25, 0, 0.18, 'triangle', 0.075); // C5
        playNote(659.25, 0.09, 0.18, 'triangle', 0.075); // E5
        playNote(783.99, 0.18, 0.2, 'triangle', 0.08); // G5
        playNote(1046.5, 0.27, 0.34, 'triangle', 0.09); // C6
        break;
      case 'wrong':
        playNote(233.08, 0, 0.14, 'sawtooth', 0.045); // Bb3
        playNote(220.0, 0.09, 0.2, 'sawtooth', 0.04); // A3
        break;
      case 'rescue':
        playNote(698.46, 0, 0.16, 'triangle', 0.075); // F5
        playNote(880.0, 0.08, 0.18, 'triangle', 0.075); // A5
        playNote(1046.5, 0.16, 0.28, 'triangle', 0.085); // C6
        break;
    }
  });
}



