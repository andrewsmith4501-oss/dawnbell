import { Conductor } from './music/conductor';
import type { CueId } from './music/score';

export type { CueId };

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private music: Conductor | null = null;
  private musicCue: CueId | null = null;
  private musicIntensity = 0;
  private musicVolume = (() => {
    try {
      const v = parseFloat(localStorage.getItem('dawnbell-music') ?? '');
      return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.62;
    } catch {
      return 0.62;
    }
  })();
  /** ?music=<cue> pins a cue for testing */
  private readonly musicPin: CueId | null = (() => {
    try {
      return (new URLSearchParams(location.search).get('music') as CueId | null) ?? null;
    } catch {
      return null;
    }
  })();

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.music) {
      try {
        const nav = navigator as Navigator & { deviceMemory?: number };
        const lite = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 3;
        this.music = new Conductor(this.ctx, this.ctx.destination, { lite });
        this.music.setVolume(this.muted ? 0 : this.musicVolume);
      } catch {
        this.music = null;
      }
    }
  }

  /** What the score should be doing: which cue, and how fierce a fight is (0..1) */
  setMusic(cue: CueId | null, intensity = 0): void {
    this.musicCue = cue;
    this.musicIntensity = intensity;
  }

  /** The cue that is actually playing now (for tests) */
  get musicPlaying(): CueId | null {
    return this.music?.playing ?? null;
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    this.music?.setVolume(this.muted ? 0 : this.musicVolume);
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.music?.setVolume(m ? 0 : this.musicVolume);
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private getNoise(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.noiseBuf) return this.noiseBuf;
    const len = Math.floor(this.ctx.sampleRate * 0.6);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    endFreq?: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private noise(duration: number, filterFreq: number, filterType: BiquadFilterType, gainPeak: number): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const buf = this.getNoise();
    if (!buf) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainPeak, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  private rainSrc: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;

  /** Steady rain hiss (0 = off .. 1 = downpour). Cheap: one looping filtered noise source. */
  setRain(level: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const lv = this.muted ? 0 : Math.max(0, Math.min(1, level));
    if (!this.rainSrc && lv > 0.01) {
      const buf = this.getNoise();
      if (!buf) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2400;
      f.Q.value = 0.6;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.connect(f);
      f.connect(g);
      g.connect(this.ctx.destination);
      src.start();
      this.rainSrc = src;
      this.rainGain = g;
    }
    if (this.rainGain) this.rainGain.gain.setTargetAtTime(lv * 0.06, this.ctx.currentTime, 0.6);
  }

  playThunder(distance01: number): void {
    const d = Math.max(0, Math.min(1, distance01));
    this.noise(1.6 + d, 180 - d * 90, 'lowpass', 0.22 * (1 - d * 0.6));
    this.tone(48, 1.2, 'sine', 0.08 * (1 - d * 0.5), 30);
  }

  /** Drives the orchestral score; call every frame. */
  tickAmbience(dt: number, _inCombat?: boolean): void {
    if (!this.music || !this.ctx || this.ctx.state !== 'running' || this.muted || this.musicVolume === 0) return;
    this.music.setState(this.musicPin ?? this.musicCue, this.musicPin === 'combat' || this.musicPin === 'boss' ? 0.7 : this.musicIntensity);
    this.music.tick(dt);
  }

  playStep(onStone: boolean): void {
    const pitch = 1 + (Math.random() - 0.5) * 0.16;
    this.noise(0.055, (onStone ? 1800 : 750) * pitch, 'bandpass', onStone ? 0.045 : 0.03);
  }

  playJump(): void {
    this.tone(240, 0.14, 'triangle', 0.06, 460);
    this.noise(0.07, 1200, 'highpass', 0.025);
  }

  playLand(heavy: boolean): void {
    this.tone(heavy ? 110 : 150, heavy ? 0.16 : 0.09, 'sine', heavy ? 0.09 : 0.05, 55);
    this.noise(heavy ? 0.14 : 0.07, 450, 'lowpass', heavy ? 0.07 : 0.035);
  }

  playGlideOpen(): void {
    this.noise(0.24, 900, 'bandpass', 0.08);
    this.tone(330, 0.18, 'sine', 0.04, 520);
  }

  playClimbGrab(): void {
    const pitch = 1 + (Math.random() - 0.5) * 0.14;
    this.noise(0.06, 1500 * pitch, 'bandpass', 0.04);
  }

  playSwordSwing(comboStep: number, spin = false): void {
    const base = spin ? 520 : 280 + comboStep * 70;
    this.noise(spin ? 0.28 : 0.12, base * 3, 'bandpass', spin ? 0.09 : 0.06);
    this.tone(base, spin ? 0.25 : 0.1, 'triangle', 0.055, base * 0.55);
  }

  playHit(heavy = false): void {
    this.tone(heavy ? 180 : 260, heavy ? 0.16 : 0.09, 'sawtooth', heavy ? 0.09 : 0.06, 70);
    this.noise(heavy ? 0.12 : 0.06, 1600, 'bandpass', heavy ? 0.08 : 0.05);
  }

  playParry(): void {
    // Crisp metallic ring + low impact
    this.tone(1180, 0.35, 'triangle', 0.1, 1240);
    this.tone(1760, 0.28, 'sine', 0.08, 1760, 0.02);
    this.tone(160, 0.2, 'sine', 0.11, 70);
  }

  playFlurryTrigger(): void {
    this.tone(420, 0.35, 'sine', 0.08, 120);
    this.tone(880, 0.4, 'triangle', 0.06, 1320, 0.04);
  }

  playBowShoot(): void {
    this.tone(340, 0.11, 'triangle', 0.06, 190);
    this.noise(0.08, 2800, 'highpass', 0.045);
  }

  playBombThrow(): void {
    this.tone(380, 0.12, 'sine', 0.05, 520);
  }

  playExplosion(): void {
    this.tone(120, 0.45, 'sawtooth', 0.14, 32);
    this.noise(0.42, 420, 'lowpass', 0.16);
  }

  playStillstoneLock(): void {
    this.tone(520, 0.14, 'square', 0.045, 780);
    this.tone(1040, 0.22, 'sine', 0.05, 1040, 0.06);
  }

  playStillstoneHit(hits: number): void {
    const f = 440 + hits * 110;
    this.tone(f, 0.12, 'triangle', 0.07, f * 1.15);
  }

  playStillstoneLaunch(): void {
    this.tone(240, 0.32, 'sawtooth', 0.09, 920);
    this.noise(0.2, 1800, 'bandpass', 0.08);
  }

  playGale(): void {
    this.noise(0.55, 1400, 'bandpass', 0.11);
    this.tone(280, 0.45, 'sine', 0.06, 860);
    this.tone(440, 0.4, 'triangle', 0.045, 1180, 0.05);
  }

  playPickup(): void {
    this.tone(660, 0.09, 'sine', 0.06, 880);
    this.tone(990, 0.14, 'sine', 0.055, 1180, 0.06);
  }

  playCook(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.2, 'triangle', 0.065, n, i * 0.09));
  }

  playChestOpen(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, i) => this.tone(n, 0.28, 'triangle', 0.075, n * 1.005, i * 0.11));
  }

  playShrineActivate(): void {
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((n, i) => {
      this.tone(n, 0.65, 'sine', 0.075, n, i * 0.13);
      this.tone(n * 0.5, 0.7, 'triangle', 0.04, n * 0.5, i * 0.13);
    });
  }

  playHurt(): void {
    this.tone(210, 0.22, 'sawtooth', 0.1, 85);
    this.noise(0.14, 700, 'lowpass', 0.07);
  }

  playTelegraph(): void {
    this.tone(740, 0.16, 'sine', 0.045, 1120);
  }
}
