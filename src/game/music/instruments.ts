/**
 * Orchestral instrument samples, synthesised in the browser (no downloads).
 *
 * Each instrument is rendered once, at a handful of root pitches, into small mono
 * AudioBuffers. Notes are then played by repitching the nearest root. Sustained
 * instruments (strings, winds, brass, choir) get a seamless crossfaded loop so a
 * note can be held for any length. Rendering is split into small jobs so it never
 * stalls a frame.
 */

export type InstId =
  | 'str'
  | 'spicc'
  | 'pizz'
  | 'harp'
  | 'flute'
  | 'reed'
  | 'horn'
  | 'hornf'
  | 'lowbrass'
  | 'choir'
  | 'celesta'
  | 'glock'
  | 'timp'
  | 'taiko'
  | 'frame'
  | 'snare'
  | 'crash'
  | 'swell';

export interface Sample {
  buf: AudioBuffer;
  /** Pitch the sample was rendered at (Hz), 0 = unpitched */
  hz: number;
  loop?: [number, number];
}

export interface InstDef {
  /** Root pitches (MIDI) to render; one entry = unpitched */
  roots: number[];
  /** Rendered length in seconds */
  len: number;
  /** Seamless loop region (seconds) for sustained instruments */
  loop?: [number, number];
  /** Default playback attack / release in seconds */
  attack: number;
  release: number;
  /** Loudness trim */
  gain: number;
  /** Mixer bus */
  bus: BusId;
  render: (hz: number, sr: number, out: Float32Array, rnd: () => number) => void;
}

export type BusId = 'strHi' | 'strLo' | 'ww' | 'brass' | 'choir' | 'harp' | 'perc';

const TAU = Math.PI * 2;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/* ------------------------------------------------------------------ helpers */

const TABLE = 2048;
/** One band-limited cycle from harmonic amplitudes (amps[0] = fundamental) */
function table(amps: number[], phases?: number[]): Float32Array {
  const t = new Float32Array(TABLE + 1);
  for (let h = 0; h < amps.length; h++) {
    const a = amps[h];
    if (Math.abs(a) < 1e-5) continue;
    const ph = phases ? phases[h] : 0;
    const k = (h + 1) * TAU / TABLE;
    for (let i = 0; i < TABLE; i++) t[i] += a * Math.sin(k * i + ph);
  }
  t[TABLE] = t[0];
  return t;
}

/** Harmonic amplitudes from a spectral-envelope function, band-limited to `maxHz` */
function spectrum(hz: number, maxHz: number, fn: (n: number, f: number) => number): number[] {
  const n = Math.max(1, Math.min(80, Math.floor(maxHz / hz)));
  const out: number[] = [];
  for (let i = 1; i <= n; i++) out.push(fn(i, i * hz));
  return out;
}

const peak = (f: number, c: number, w: number) => Math.exp(-((f - c) * (f - c)) / (2 * w * w));
/** Resonance magnitude of a formant at centre c with bandwidth bw */
const formant = (f: number, c: number, bw: number) => 1 / Math.sqrt(1 + Math.pow((f - c) / (bw * 0.5), 2));

interface VoiceOpts {
  hz: number;
  detuneCents: number;
  vibRate: number;
  vibDepth: number; // ratio
  vibDelay: number; // s
  ampWobble: number;
  gain: number;
  phase: number;
}

/** Add one wavetable voice into `out` (with vibrato and a slight amplitude drift) */
function addVoice(out: Float32Array, sr: number, tab: Float32Array, o: VoiceOpts, rnd: () => number, tab2?: Float32Array, morph?: (t: number) => number): void {
  const base = o.hz * Math.pow(2, o.detuneCents / 1200);
  let ph = o.phase * TABLE;
  let lfo = rnd() * TAU;
  let wob = rnd() * TAU;
  const lfoInc = (TAU * o.vibRate) / sr;
  const wobInc = (TAU * (0.4 + rnd() * 0.5)) / sr;
  const n = out.length;
  let inc = (base * TABLE) / sr;
  let vibAmt = 0;
  let amp = 1;
  let mix = 0;
  for (let i = 0; i < n; i++) {
    if ((i & 31) === 0) {
      const t = i / sr;
      vibAmt = o.vibDepth * Math.min(1, Math.max(0, (t - o.vibDelay) / 0.6));
      inc = ((base * (1 + vibAmt * Math.sin(lfo))) * TABLE) / sr;
      amp = o.gain * (1 + o.ampWobble * Math.sin(wob));
      if (morph) mix = morph(t);
    }
    lfo += lfoInc;
    wob += wobInc;
    ph += inc;
    if (ph >= TABLE) ph -= TABLE;
    const ip = ph | 0;
    const fr = ph - ip;
    let s = tab[ip] + (tab[ip + 1] - tab[ip]) * fr;
    if (tab2) {
      const s2 = tab2[ip] + (tab2[ip + 1] - tab2[ip]) * fr;
      s += (s2 - s) * mix;
    }
    out[i] += s * amp;
  }
}

/** Band-passed breath / bow noise layer */
function addNoise(out: Float32Array, sr: number, rnd: () => number, centre: number, q: number, level: number, env?: (t: number) => number): void {
  // RBJ band-pass
  const w0 = (TAU * Math.min(centre, sr * 0.45)) / sr;
  const alpha = Math.sin(w0) / (2 * q);
  const b0 = alpha, b2 = -alpha;
  const a0 = 1 + alpha, a1 = -2 * Math.cos(w0), a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  let e = 1;
  for (let i = 0; i < out.length; i++) {
    if (env && (i & 63) === 0) e = env(i / sr);
    const x = rnd() * 2 - 1;
    const y = (b0 * x + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[i] += y * level * e;
  }
}

function onePoleLP(out: Float32Array, sr: number, cutoff: number): void {
  const a = Math.exp((-TAU * cutoff) / sr);
  let y = 0;
  for (let i = 0; i < out.length; i++) {
    y = out[i] * (1 - a) + y * a;
    out[i] = y;
  }
}

function fadeIn(out: Float32Array, sr: number, secs: number, curve = 1): void {
  const n = Math.min(out.length, Math.floor(secs * sr));
  for (let i = 0; i < n; i++) out[i] *= Math.pow(i / n, curve);
}

/** Ensemble of detuned wavetable voices */
function ensemble(out: Float32Array, sr: number, hz: number, tab: Float32Array, rnd: () => number, voices: number, spread: number, vibRate: number, vibDepth: number, vibDelay: number, tab2?: Float32Array, morph?: (t: number) => number): void {
  for (let v = 0; v < voices; v++) {
    const d = voices === 1 ? 0 : (v / (voices - 1) - 0.5) * 2 * spread + (rnd() - 0.5) * spread * 0.3;
    addVoice(out, sr, tab, {
      hz,
      detuneCents: d,
      vibRate: vibRate * (0.85 + rnd() * 0.3),
      vibDepth: vibDepth * (0.7 + rnd() * 0.6),
      vibDelay: vibDelay * (0.6 + rnd() * 0.8),
      ampWobble: 0.08,
      gain: 1 / Math.sqrt(voices),
      phase: rnd(),
    }, rnd, tab2, morph);
  }
}

/** Karplus-Strong plucked string. Returns the exact rendered pitch. */
function pluck(out: Float32Array, sr: number, hz: number, rnd: () => number, decay: number, bright: number, pos: number): number {
  const N = Math.max(2, Math.round(sr / hz - 0.5));
  const line = new Float32Array(N);
  // Excitation: noise shaped by pluck position (comb), brightness low-pass
  let lp = 0;
  for (let i = 0; i < N; i++) {
    const tri = 1 - Math.abs((i / N) * 2 - 1);
    const x = (rnd() * 2 - 1) * (1 - bright) + (tri * 2 - 1) * bright;
    lp = lp + (x - lp) * (0.25 + bright * 0.6);
    line[i] = lp;
  }
  let mean = 0;
  for (let i = 0; i < N; i++) mean += line[i];
  mean /= N;
  for (let i = 0; i < N; i++) line[i] -= mean;
  const p = Math.max(1, Math.floor(N * pos));
  for (let i = N - 1; i >= p; i--) line[i] -= line[i - p] * 0.6;
  // Loss per period from the requested decay time (seconds to -60 dB)
  const loss = Math.pow(0.001, 1 / (decay * hz));
  let idx = 0;
  let prev = 0;
  for (let i = 0; i < out.length; i++) {
    const cur = line[idx];
    const nxt = (cur + prev) * 0.5 * loss;
    prev = cur;
    line[idx] = nxt;
    out[i] = cur;
    idx++;
    if (idx >= N) idx = 0;
  }
  return sr / (N + 0.5);
}

/** Decaying sine partials (bells, mallets, drums) */
function partials(out: Float32Array, sr: number, hz: number, list: Array<[number, number, number]>, drop = 0, dropT = 0.05): void {
  for (const [ratio, amp, decay] of list) {
    const f0 = hz * ratio;
    if (f0 > sr * 0.45) continue;
    let ph = 0;
    const k = Math.log(1000) / decay;
    for (let i = 0; i < out.length; i++) {
      const t = i / sr;
      const f = f0 * (1 + drop * Math.exp(-t / dropT));
      ph += (TAU * f) / sr;
      out[i] += Math.sin(ph) * amp * Math.exp(-k * t);
    }
  }
}

function noiseBurst(out: Float32Array, sr: number, rnd: () => number, centre: number, q: number, level: number, decay: number, start = 0): void {
  addNoise(out, sr, rnd, centre, q, level, (t) => (t < start ? 0 : Math.exp((-6.9 * (t - start)) / decay)));
}

/* --------------------------------------------------------------- instruments */

const ROOTS = (lo: number, hi: number, step: number) => {
  const r: number[] = [];
  for (let m = lo; m <= hi; m += step) r.push(m);
  return r;
};

export const INSTRUMENTS: Record<InstId, InstDef> = {
  /** Sustained string section (legato) */
  str: {
    roots: ROOTS(31, 91, 6),
    len: 2.8,
    loop: [0.9, 2.7],
    attack: 0.22,
    release: 0.55,
    gain: 0.42,
    bus: 'strHi',
    render(hz, sr, out, rnd) {
      const maxHz = Math.min(sr * 0.45, 11000);
      const tab = table(spectrum(hz, maxHz, (n, f) => (1 / Math.pow(n, 0.95)) * (0.45 + 0.9 * peak(f, 520, 260) + 0.55 * peak(f, 1250, 500) + 0.45 * peak(f, 2900, 900)) / (1 + Math.pow(f / 5200, 2))));
      ensemble(out, sr, hz, tab, rnd, 7, 13, 5.3, 0.0042, 0.35);
      addNoise(out, sr, rnd, 2600 + hz, 0.8, 0.035);
      fadeIn(out, sr, 0.08);
    },
  },
  /** Short bowed strokes for ostinatos */
  spicc: {
    roots: ROOTS(31, 91, 6),
    len: 0.7,
    attack: 0.004,
    release: 0.12,
    gain: 0.5,
    bus: 'strLo',
    render(hz, sr, out, rnd) {
      const maxHz = Math.min(sr * 0.45, 11000);
      const tab = table(spectrum(hz, maxHz, (n, f) => (1 / n) * (0.5 + 0.8 * peak(f, 600, 300) + 0.6 * peak(f, 2600, 900)) / (1 + Math.pow(f / 6000, 2))));
      ensemble(out, sr, hz, tab, rnd, 5, 10, 5, 0.002, 0.5);
      addNoise(out, sr, rnd, 3000, 0.7, 0.12, (t) => Math.exp(-t / 0.03));
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        out[i] *= Math.min(1, t / 0.008) * Math.exp(-t / 0.16);
      }
    },
  },
  pizz: {
    roots: ROOTS(28, 88, 6),
    len: 1.5,
    attack: 0.002,
    release: 0.25,
    gain: 0.7,
    bus: 'strLo',
    render(hz, sr, out, rnd) {
      const real = pluck(out, sr, hz, rnd, 0.35 + 40 / hz, 0.35, 0.18);
      onePoleLP(out, sr, Math.min(5000, hz * 8));
      (out as unknown as { hz?: number }).hz = real;
    },
  },
  harp: {
    roots: ROOTS(31, 97, 6),
    len: 3.4,
    attack: 0.001,
    release: 0.6,
    gain: 0.62,
    bus: 'harp',
    render(hz, sr, out, rnd) {
      const real = pluck(out, sr, hz, rnd, 1.2 + 200 / hz, 0.75, 0.32);
      onePoleLP(out, sr, Math.min(9000, hz * 14));
      (out as unknown as { hz?: number }).hz = real;
    },
  },
  flute: {
    roots: ROOTS(59, 98, 6),
    len: 2.4,
    loop: [0.8, 2.3],
    attack: 0.09,
    release: 0.3,
    gain: 0.46,
    bus: 'ww',
    render(hz, sr, out, rnd) {
      const tab = table([1, 0.32, 0.12, 0.06, 0.025, 0.012]);
      addVoice(out, sr, tab, { hz, detuneCents: 0, vibRate: 5.1, vibDepth: 0.006, vibDelay: 0.35, ampWobble: 0.06, gain: 1, phase: 0 }, rnd);
      addNoise(out, sr, rnd, hz * 2.1, 1.2, 0.09);
      addNoise(out, sr, rnd, hz * 3, 2, 0.25, (t) => Math.exp(-t / 0.04)); // chiff
      fadeIn(out, sr, 0.04);
    },
  },
  /** Oboe / clarinet blend */
  reed: {
    roots: ROOTS(52, 92, 6),
    len: 2.4,
    loop: [0.8, 2.3],
    attack: 0.06,
    release: 0.25,
    gain: 0.34,
    bus: 'ww',
    render(hz, sr, out, rnd) {
      const maxHz = Math.min(sr * 0.45, 9000);
      const tab = table(spectrum(hz, maxHz, (n, f) => (n % 2 === 1 ? 1 : 0.55) * (0.25 + formant(f, 1150, 700) + 0.5 * formant(f, 2900, 900)) / Math.pow(n, 0.7) / (1 + Math.pow(f / 4200, 3))));
      addVoice(out, sr, tab, { hz, detuneCents: 0, vibRate: 5.4, vibDepth: 0.004, vibDelay: 0.3, ampWobble: 0.05, gain: 0.8, phase: 0 }, rnd);
      addVoice(out, sr, tab, { hz, detuneCents: 6, vibRate: 5.0, vibDepth: 0.004, vibDelay: 0.4, ampWobble: 0.05, gain: 0.45, phase: 0.3 }, rnd);
      addNoise(out, sr, rnd, 2200, 1.0, 0.02);
      fadeIn(out, sr, 0.03);
    },
  },
  /** French horns, mellow */
  horn: {
    roots: ROOTS(38, 80, 6),
    len: 2.6,
    loop: [0.9, 2.5],
    attack: 0.08,
    release: 0.4,
    gain: 0.4,
    bus: 'brass',
    render(hz, sr, out, rnd) {
      const maxHz = Math.min(sr * 0.45, 6000);
      const dark = table(spectrum(hz, maxHz, (n, f) => Math.pow(n, -1.6) * (0.4 + peak(f, 450, 300)) / (1 + Math.pow(f / 1300, 3))));
      const bright = table(spectrum(hz, maxHz, (n, f) => Math.pow(n, -1.05) * (0.5 + peak(f, 700, 400)) / (1 + Math.pow(f / 2300, 3))));
      ensemble(out, sr, hz, dark, rnd, 4, 7, 4.6, 0.0025, 0.5, bright, (t) => (t < 0.12 ? t / 0.12 : Math.max(0.45, 1 - (t - 0.12) * 1.8)));
      addNoise(out, sr, rnd, hz * 3, 1.5, 0.03, (t) => Math.exp(-t / 0.05));
      fadeIn(out, sr, 0.03);
    },
  },
  /** Horns + trumpets, bold */
  hornf: {
    roots: ROOTS(41, 86, 6),
    len: 2.4,
    loop: [0.8, 2.3],
    attack: 0.03,
    release: 0.35,
    gain: 0.36,
    bus: 'brass',
    render(hz, sr, out, rnd) {
      const maxHz = Math.min(sr * 0.45, 9000);
      const mid = table(spectrum(hz, maxHz, (n, f) => Math.pow(n, -0.9) * (0.5 + 0.8 * peak(f, 1100, 500)) / (1 + Math.pow(f / 3200, 3))));
      const blare = table(spectrum(hz, maxHz, (n, f) => Math.pow(n, -0.6) * (0.5 + peak(f, 1400, 700)) / (1 + Math.pow(f / 4800, 3))));
      ensemble(out, sr, hz, mid, rnd, 4, 8, 4.8, 0.002, 0.5, blare, (t) => (t < 0.06 ? t / 0.06 : Math.max(0.35, 1 - (t - 0.06) * 2)));
      addNoise(out, sr, rnd, hz * 4, 1.5, 0.05, (t) => Math.exp(-t / 0.04));
      fadeIn(out, sr, 0.015);
    },
  },
  /** Trombones and tuba */
  lowbrass: {
    roots: ROOTS(28, 64, 6),
    len: 2.4,
    loop: [0.8, 2.3],
    attack: 0.05,
    release: 0.35,
    gain: 0.5,
    bus: 'brass',
    render(hz, sr, out, rnd) {
      const maxHz = Math.min(sr * 0.45, 5000);
      const dark = table(spectrum(hz, maxHz, (n, f) => Math.pow(n, -1.2) * (0.5 + peak(f, 380, 250)) / (1 + Math.pow(f / 1100, 3))));
      const bright = table(spectrum(hz, maxHz, (n, f) => Math.pow(n, -0.8) * (0.5 + peak(f, 600, 350)) / (1 + Math.pow(f / 2200, 3))));
      ensemble(out, sr, hz, dark, rnd, 3, 6, 4.4, 0.0015, 0.6, bright, (t) => (t < 0.1 ? t / 0.1 : Math.max(0.3, 1 - (t - 0.1) * 1.5)));
      fadeIn(out, sr, 0.02);
    },
  },
  /** Mixed choir singing "ah" */
  choir: {
    roots: ROOTS(43, 85, 6),
    len: 3.0,
    loop: [1.0, 2.9],
    attack: 0.35,
    release: 0.8,
    gain: 0.4,
    bus: 'choir',
    render(hz, sr, out, rnd) {
      const maxHz = Math.min(sr * 0.45, 8000);
      const hi = hz > 300 ? 1.12 : 1; // brighter formants for upper voices
      const tab = table(spectrum(hz, maxHz, (n, f) => Math.pow(n, -0.9) * (0.08 + formant(f, 760 * hi, 130) + 0.55 * formant(f, 1180 * hi, 150) + 0.35 * formant(f, 2650 * hi, 220) + 0.18 * formant(f, 3300 * hi, 280))));
      ensemble(out, sr, hz, tab, rnd, 8, 16, 5.0, 0.007, 0.25);
      addNoise(out, sr, rnd, 900 * hi, 1.5, 0.02);
      addNoise(out, sr, rnd, 2600 * hi, 2, 0.015);
      fadeIn(out, sr, 0.15);
    },
  },
  celesta: {
    roots: ROOTS(60, 102, 6),
    len: 2.6,
    attack: 0.001,
    release: 0.6,
    gain: 0.5,
    bus: 'harp',
    render(hz, sr, out, rnd) {
      partials(out, sr, hz, [[1, 1, 2.4], [2, 0.28, 0.9], [3.01, 0.1, 0.5], [4.16, 0.12, 0.3], [6.3, 0.04, 0.15]]);
      noiseBurst(out, sr, rnd, hz * 4, 2, 0.15, 0.012);
      fadeIn(out, sr, 0.002);
    },
  },
  glock: {
    roots: ROOTS(72, 108, 6),
    len: 2.6,
    attack: 0.001,
    release: 0.6,
    gain: 0.32,
    bus: 'harp',
    render(hz, sr, out, rnd) {
      partials(out, sr, hz, [[1, 1, 2.5], [2.76, 0.4, 1.0], [5.4, 0.2, 0.5], [8.93, 0.1, 0.25]]);
      noiseBurst(out, sr, rnd, hz * 3, 3, 0.2, 0.006);
      fadeIn(out, sr, 0.001);
    },
  },
  timp: {
    roots: [38, 45, 52],
    len: 2.6,
    attack: 0.001,
    release: 0.5,
    gain: 0.95,
    bus: 'perc',
    render(hz, sr, out, rnd) {
      partials(out, sr, hz, [[1, 1, 2.2], [1.5, 0.55, 1.4], [1.98, 0.35, 1.0], [2.44, 0.2, 0.6], [2.94, 0.12, 0.4], [0.5, 0.25, 0.5]], 0.05, 0.08);
      noiseBurst(out, sr, rnd, 300, 0.8, 0.35, 0.07);
      noiseBurst(out, sr, rnd, 1800, 1.2, 0.08, 0.02);
      fadeIn(out, sr, 0.0015);
    },
  },
  taiko: {
    roots: [36],
    len: 1.8,
    attack: 0.001,
    release: 0.4,
    gain: 1.0,
    bus: 'perc',
    render(hz, sr, out, rnd) {
      partials(out, sr, 52, [[1, 1, 1.1], [1.6, 0.4, 0.5], [2.3, 0.2, 0.3]], 0.9, 0.04);
      noiseBurst(out, sr, rnd, 220, 0.7, 0.7, 0.18);
      noiseBurst(out, sr, rnd, 1200, 1, 0.12, 0.03);
      fadeIn(out, sr, 0.001);
    },
  },
  frame: {
    roots: [60],
    len: 0.6,
    attack: 0.001,
    release: 0.1,
    gain: 0.55,
    bus: 'perc',
    render(hz, sr, out, rnd) {
      partials(out, sr, 130, [[1, 1, 0.35], [1.7, 0.4, 0.2]], 0.3, 0.02);
      noiseBurst(out, sr, rnd, 900, 0.9, 0.5, 0.09);
      noiseBurst(out, sr, rnd, 4200, 1.2, 0.25, 0.03);
      fadeIn(out, sr, 0.001);
    },
  },
  snare: {
    roots: [60],
    len: 0.6,
    attack: 0.001,
    release: 0.1,
    gain: 0.32,
    bus: 'perc',
    render(hz, sr, out, rnd) {
      partials(out, sr, 190, [[1, 1, 0.12], [1.5, 0.5, 0.08]], 0.2, 0.01);
      noiseBurst(out, sr, rnd, 3200, 0.6, 1.2, 0.22);
      noiseBurst(out, sr, rnd, 7000, 0.9, 0.5, 0.15);
      fadeIn(out, sr, 0.001);
    },
  },
  crash: {
    roots: [60],
    len: 3.2,
    attack: 0.001,
    release: 0.8,
    gain: 0.26,
    bus: 'perc',
    render(hz, sr, out, rnd) {
      addNoise(out, sr, rnd, 6500, 0.5, 1, (t) => Math.exp(-t / 0.7));
      addNoise(out, sr, rnd, 3200, 1.2, 0.5, (t) => Math.exp(-t / 0.35));
      partials(out, sr, 420, [[1, 0.12, 1.5], [2.37, 0.1, 1.2], [3.61, 0.08, 1.0], [5.13, 0.06, 0.8]]);
      fadeIn(out, sr, 0.002);
    },
  },
  /** Suspended-cymbal roll swelling to a peak at 2.4 s */
  swell: {
    roots: [60],
    len: 3.2,
    attack: 0.01,
    release: 0.7,
    gain: 0.2,
    bus: 'perc',
    render(hz, sr, out, rnd) {
      const pk = 2.4;
      const env = (t: number) => (t < pk ? Math.pow(t / pk, 2.6) : Math.exp(-(t - pk) / 0.25));
      addNoise(out, sr, rnd, 5200, 0.6, 1, env);
      addNoise(out, sr, rnd, 9000, 0.9, 0.5, env);
    },
  },
};

export const SWELL_PEAK = 2.4;

/* ------------------------------------------------------------------- bank */

/** Pure render of one sample (used on the main thread or in a worker) */
export function renderSample(id: InstId, root: number, sr: number, seed: number): { data: Float32Array; hz: number } {
  const def = INSTRUMENTS[id];
  const n = Math.floor(def.len * sr);
  const data = new Float32Array(n);
  const hz = def.roots.length === 1 ? 0 : mtof(root);
  def.render(hz || mtof(root), sr, data, rng(seed));
  const real = (data as unknown as { hz?: number }).hz;
  // Block DC and sub-rumble (plucks and drums can leave an offset)
  {
    const a = Math.exp((-2 * Math.PI * 28) / sr);
    let x1 = 0, y1 = 0;
    for (let i = 0; i < n; i++) {
      const x = data[i];
      const y = a * (y1 + x - x1);
      x1 = x;
      y1 = y;
      data[i] = y;
    }
  }
  // Seamless loop: crossfade the tail into the material before the loop start
  if (def.loop) {
    const a = Math.floor(def.loop[0] * sr);
    const b = Math.floor(def.loop[1] * sr);
    const x = Math.floor(Math.min(0.35, def.loop[0] * 0.8) * sr);
    for (let i = 0; i < x; i++) {
      const w = i / x;
      data[b - x + i] = data[b - x + i] * Math.cos(w * Math.PI * 0.5) + data[a - x + i] * Math.sin(w * Math.PI * 0.5);
    }
  }
  // Normalise by the RMS of the body so every root sits at the same loudness
  const s0 = Math.floor(Math.min(0.1, def.len * 0.1) * sr);
  const s1 = Math.min(n, s0 + Math.floor(0.6 * sr));
  let sum = 0;
  let pk = 0;
  for (let i = s0; i < s1; i++) sum += data[i] * data[i];
  for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(data[i]));
  const rms = Math.sqrt(sum / Math.max(1, s1 - s0)) || 1e-4;
  const g = Math.min(0.25 / rms, 0.95 / (pk || 1));
  for (let i = 0; i < n; i++) data[i] *= g;
  return { data, hz: hz ? real ?? hz : 0 };
}

export interface RenderJob {
  id: InstId;
  root: number;
  sr: number;
  seed: number;
}

export class SampleBank {
  readonly sr: number;
  private samples = new Map<InstId, Sample[]>();
  private queue: RenderJob[] = [];
  private seed = 7;
  private worker: Worker | null = null;
  private inFlight = 0;

  constructor(private ctx: BaseAudioContext, useWorker = true) {
    this.sr = Math.min(32000, ctx.sampleRate);
    if (useWorker && typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./renderWorker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e: MessageEvent<{ id: InstId; root: number; data: Float32Array; hz: number }>) => {
          this.inFlight--;
          this.add(e.data.id, e.data.data, e.data.hz);
        };
        this.worker.onerror = () => {
          // Fall back to rendering on the main thread
          this.worker = null;
          this.inFlight = 0;
        };
      } catch {
        this.worker = null;
      }
    }
  }

  has(id: InstId): boolean {
    const l = this.samples.get(id);
    return !!l && l.length === INSTRUMENTS[id].roots.length;
  }

  /** Queue instruments for rendering (earlier calls first, duplicates ignored) */
  want(ids: InstId[], front = false): void {
    const jobs: RenderJob[] = [];
    if (front) {
      // Pull already-queued jobs for these instruments to the front
      const set = new Set(ids);
      const mine = this.queue.filter((j) => set.has(j.id));
      if (mine.length) {
        this.queue = this.queue.filter((j) => !set.has(j.id));
        jobs.push(...mine);
      }
    }
    for (const id of ids) {
      if (this.samples.has(id)) continue;
      this.samples.set(id, []);
      // Render from the middle of the range outwards so the most used notes come first
      const roots = INSTRUMENTS[id].roots.slice();
      const mid = roots[Math.floor(roots.length / 2)];
      roots.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
      for (const r of roots) jobs.push({ id, root: r, sr: this.sr, seed: this.seed++ * 7919 + r });
    }
    if (front) this.queue.unshift(...jobs);
    else this.queue.push(...jobs);
  }

  pending(): number {
    return this.queue.length + this.inFlight;
  }

  /** Render queued samples (in the worker, or on this thread within `budgetMs`). */
  work(budgetMs: number): void {
    if (this.worker) {
      while (this.queue.length && this.inFlight < 3) {
        this.worker.postMessage(this.queue.shift()!);
        this.inFlight++;
      }
      return;
    }
    const t0 = performance.now();
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const j = this.queue.shift()!;
      const r = renderSample(j.id, j.root, j.sr, j.seed);
      this.add(j.id, r.data, r.hz);
    }
  }

  renderAll(): void {
    while (this.queue.length) {
      const j = this.queue.shift()!;
      const r = renderSample(j.id, j.root, j.sr, j.seed);
      this.add(j.id, r.data, r.hz);
    }
  }

  private add(id: InstId, data: Float32Array, hz: number): void {
    const buf = this.ctx.createBuffer(1, data.length, this.sr);
    buf.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    const list = this.samples.get(id) ?? [];
    this.samples.set(id, list);
    list.push({ buf, hz, loop: INSTRUMENTS[id].loop });
    list.sort((p, q) => p.hz - q.hz);
  }

  /** Nearest rendered sample for a pitch (null if none ready yet) */
  pick(id: InstId, hz: number): Sample | null {
    const list = this.samples.get(id);
    if (!list || !list.length) return null;
    if (list.length === 1 || !hz || !list[0].hz) return list[0];
    let best = list[0];
    let bd = Infinity;
    for (const s of list) {
      const d = Math.abs(Math.log(hz / s.hz));
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    // Refuse to stretch more than ~7 semitones (until a closer root is rendered)
    return bd < 0.42 ? best : null;
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
  }
}

export { mtof };
