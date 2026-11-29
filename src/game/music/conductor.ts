/**
 * The conductor: schedules the score in real time, layers parts by combat intensity,
 * crossfades between cues on bar lines, and mixes everything through section buses
 * and a hall reverb.
 */
import { INSTRUMENTS, SWELL_PEAK, SampleBank, mtof, type BusId, type InstId } from './instruments';
import { CUES, cueInstruments, type Cue, type CueId, type Part, type Section } from './score';
import { barChords, chordTones, counterLine, parseLine, placeAbove, voiceLead, type Chord, type NoteEv } from './theory';

const BUS_PAN: Record<BusId, number> = { strHi: -0.32, strLo: 0.3, ww: 0.14, brass: -0.18, choir: 0.02, harp: -0.42, perc: 0.06 };
const BUS_VERB: Record<BusId, number> = { strHi: 0.34, strLo: 0.28, ww: 0.38, brass: 0.42, choir: 0.55, harp: 0.48, perc: 0.3 };
const URGENT = new Set<CueId>(['combat', 'boss']);

interface Player {
  cue: Cue;
  formIdx: number;
  bar: number;
  barTime: number;
  resting: boolean;
  restUntil: number;
  fading: boolean;
  dead: boolean;
  ins: Partial<Record<BusId, GainNode>>;
  level: number;
  voicings: Map<Part, number[]>;
}

export interface ConductorOpts {
  lite?: boolean;
  worker?: boolean;
}

export class Conductor {
  readonly bank: SampleBank;
  private buses = {} as Record<BusId, GainNode>;
  private out: GainNode;
  private players: Player[] = [];
  private current: Player | null = null;
  private wanted: CueId | null = null;
  private pendingCue: CueId | null = null;
  private pendingFor = 0;
  private intensity = 0;
  private intensityTarget = 0;
  private ends: number[] = [];
  private starts: number[] = [];
  /** Priority of the notes being scheduled: 2 tune/bass, 1 harmony, 0 colour/percussion */
  private prio = 1;
  private maxVoices: number;
  private lookahead: number;
  private lineCache = new Map<string, { ev: NoteEv[]; lo: number; hi: number }>();
  private counterCache = new Map<Part, Map<Section, NoteEv[]>>();
  private combatSince = -1;
  private seed = 1;
  private prefetched = false;
  volume = 0.62;

  constructor(private ctx: BaseAudioContext, dest: AudioNode, private opts: ConductorOpts = {}) {
    this.bank = new SampleBank(ctx, opts.worker !== false);
    this.maxVoices = opts.lite ? 40 : 72;
    this.lookahead = opts.lite ? 0.5 : 0.35;

    this.out = ctx.createGain();
    this.out.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 10;
    comp.ratio.value = 3;
    comp.attack.value = 0.02;
    comp.release.value = 0.3;
    const sum = ctx.createGain();
    const verb = ctx.createConvolver();
    verb.buffer = this.makeHall(opts.lite ? 1.8 : 2.4);
    const verbIn = ctx.createGain();
    verbIn.gain.value = 1;
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.9;
    verbIn.connect(verb);
    verb.connect(verbOut);
    verbOut.connect(sum);
    sum.connect(comp);
    comp.connect(this.out);
    this.out.connect(dest);

    for (const id of Object.keys(BUS_PAN) as BusId[]) {
      const g = ctx.createGain();
      const pan = ctx.createStereoPanner();
      pan.pan.value = BUS_PAN[id];
      const send = ctx.createGain();
      send.gain.value = BUS_VERB[id];
      g.connect(pan);
      pan.connect(sum);
      pan.connect(send);
      send.connect(verbIn);
      this.buses[id] = g;
    }
  }

  /** Stereo hall impulse: early reflections, then a darkening diffuse tail */
  private makeHall(len: number): AudioBuffer {
    const sr = this.ctx.sampleRate;
    const n = Math.floor(len * sr);
    const buf = this.ctx.createBuffer(2, n, sr);
    let s = 12345;
    const rnd = () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return s / 0x7fffffff;
    };
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      const pre = Math.floor(0.018 * sr);
      let lp = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / sr;
        const env = Math.pow(0.001, t / len);
        // The tail loses its highs as it decays
        const k = 0.55 - 0.45 * Math.min(1, t / len);
        lp = lp + ((rnd() * 2 - 1) - lp) * k;
        d[i] = lp * env * 0.5;
      }
      for (let r = 0; r < 9; r++) {
        const at = pre + Math.floor((0.008 + rnd() * 0.07) * sr);
        d[at] += (rnd() > 0.5 ? 1 : -1) * (0.5 - r * 0.04);
      }
    }
    return buf;
  }

  setVolume(v: number): void {
    this.volume = v;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(v, t, 0.15);
  }

  /** What should be playing now. Changes are debounced, and land on a bar line. */
  setState(cue: CueId | null, intensity: number): void {
    this.intensityTarget = Math.max(0, Math.min(1, intensity));
    if (cue !== this.pendingCue) {
      this.pendingCue = cue;
      this.pendingFor = 0;
    }
  }

  /** Start a cue at once (tests and the music room) */
  force(cue: CueId | null, now = this.ctx.currentTime): void {
    this.pendingCue = cue;
    this.pendingFor = 99;
    this.switchTo(cue, now, true);
  }

  get playing(): CueId | null {
    return this.current?.cue.id ?? null;
  }

  tick(dt: number, nowOverride?: number): void {
    const now = nowOverride ?? this.ctx.currentTime;
    if (!this.prefetched) {
      this.prefetched = true;
      // Everything, cheapest-to-hear-first: what the first cue needs is queued in front by switchTo
      this.bank.want(['str', 'harp', 'flute', 'pizz', 'horn', 'celesta', 'reed', 'timp', 'choir', 'spicc', 'hornf', 'lowbrass', 'taiko', 'frame', 'glock', 'snare', 'crash', 'swell']);
    }
    this.bank.work(this.opts.lite ? 3 : 5);

    this.intensity += (this.intensityTarget - this.intensity) * Math.min(1, dt * 1.5);

    // Debounce: urgent cues start at once, leaving combat waits, regions wait a little
    this.pendingFor += dt;
    if (this.pendingCue !== this.wanted) {
      const leavingFight = this.wanted !== null && URGENT.has(this.wanted) && !(this.pendingCue && URGENT.has(this.pendingCue));
      const hold = this.pendingCue && URGENT.has(this.pendingCue) ? 0.15 : leavingFight ? 2.5 : 3.0;
      if (this.pendingFor >= hold) this.switchTo(this.pendingCue, now, false);
    }

    // Retire faded players
    for (const p of this.players) if (p.fading && !p.dead && now > p.restUntil) this.kill(p);
    this.players = this.players.filter((p) => !p.dead);

    // Voice bookkeeping
    if (this.ends.length > 48) {
      const keep = this.ends.map((e, i) => (e > now ? i : -1)).filter((i) => i >= 0);
      this.ends = keep.map((i) => this.ends[i]);
      this.starts = keep.map((i) => this.starts[i]);
    }

    for (const p of this.players) {
      if (p.fading) continue;
      let guard = 0;
      while (guard++ < 8) {
        if (p.resting) {
          if (now + this.lookahead < p.restUntil) break;
          p.resting = false;
          p.formIdx = 0;
          p.bar = 0;
          p.barTime = Math.max(p.restUntil, now + 0.05);
          p.voicings.clear();
        }
        if (p.barTime > now + this.lookahead) break;
        if (p.barTime < now - 0.05) p.barTime = now + 0.05; // we fell behind (tab hidden etc.)
        this.scheduleBar(p, now);
      }
    }
  }

  private switchTo(cue: CueId | null, now: number, hard: boolean): void {
    const prev = this.wanted;
    this.wanted = cue;
    const old = this.current;
    const urgent = !!cue && URGENT.has(cue);
    const fromFight = !!prev && URGENT.has(prev) && !urgent;
    if (old) this.fade(old, now, hard ? 0.05 : urgent ? 0.7 : fromFight ? 2.2 : 3.5);
    this.current = null;
    if (prev && URGENT.has(prev) && !urgent && this.combatSince >= 0 && now - this.combatSince > 5) this.resolve(now + 0.1, prev === 'boss');
    if (urgent && !(prev && URGENT.has(prev))) this.combatSince = now;
    if (!urgent) this.combatSince = -1;
    if (!cue) return;
    const def = CUES[cue];
    this.bank.want(cueInstruments(def), true);
    // Put this cue's instruments at the front of the render queue
    const p: Player = {
      cue: def,
      formIdx: 0,
      bar: 0,
      barTime: now + (hard ? 0.05 : urgent ? 0.08 : fromFight ? 4.5 : old ? 2.2 : 0.6),
      resting: false,
      restUntil: 0,
      fading: false,
      dead: false,
      ins: {},
      level: 1,
      voicings: new Map(),
    };
    // Exploration cues sometimes begin after a pause, like a breath, rather than at once
    if (!urgent && !hard && old && !URGENT.has(old.cue.id)) p.barTime += 2 + Math.random() * 4;
    this.players.push(p);
    this.current = p;
  }

  private fade(p: Player, now: number, secs: number): void {
    p.fading = true;
    p.restUntil = now + secs + 1.5;
    for (const g of Object.values(p.ins)) {
      if (!g) continue;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + secs);
    }
  }

  private kill(p: Player): void {
    p.dead = true;
    for (const g of Object.values(p.ins)) g?.disconnect();
  }

  private busIn(p: Player, bus: BusId): GainNode {
    let g = p.ins[bus];
    if (!g) {
      g = this.ctx.createGain();
      g.gain.value = p.cue.gain;
      g.connect(this.buses[bus]);
      p.ins[bus] = g;
    }
    return g;
  }

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /* -------------------------------------------------------------- scheduling */

  private line(src: string) {
    let c = this.lineCache.get(src);
    if (!c) {
      const ev = parseLine(src);
      c = { ev, lo: Math.min(...ev.map((e) => e.m)), hi: Math.max(...ev.map((e) => e.m)) };
      this.lineCache.set(src, c);
    }
    return c;
  }

  private chordAtBeat(sec: Section, bpb: number, beat: number): Chord {
    const bar = Math.min(sec.bars - 1, Math.floor(beat / bpb));
    const within = beat - bar * bpb;
    const cs = barChords(sec.chords[bar], bpb);
    let c = cs[0].c;
    for (const x of cs) if (within >= x.start - 1e-6) c = x.c;
    return c;
  }

  private scheduleBar(p: Player, now: number): void {
    const cue = p.cue;
    const sec = cue.sections[cue.form[p.formIdx]];
    const spb = 60 / cue.bpm;
    const bpb = cue.bpb;
    const t0 = p.barTime;
    const bar = p.bar;
    const chords = barChords(sec.chords[bar], bpb);
    const chordAt = (b: number) => {
      let c = chords[0].c;
      for (const x of chords) if (b >= x.start - 1e-6) c = x.c;
      return c;
    };
    const dyn = sec.dyn ? sec.dyn[0] + (sec.dyn[1] - sec.dyn[0]) * (sec.bars > 1 ? bar / (sec.bars - 1) : 0) : 1;
    const I = URGENT.has(cue.id) ? this.intensity : 0;
    const iBoost = URGENT.has(cue.id) ? 0.82 + 0.3 * I : 1;

    for (const part of sec.parts) {
      if (part.minI !== undefined && I < part.minI) continue;
      if (part.maxI !== undefined && I > part.maxI) continue;
      if (part.only && !part.only.some((b) => (b < 0 ? sec.bars + b : b) === bar)) continue;
      const v = part.vel * dyn * iBoost;
      const def = INSTRUMENTS[part.inst];
      const sustained = !!def.loop;
      this.prio = part.k === 'line' || part.k === 'counter' || part.k === 'bass' ? 2 : part.k === 'pad' ? 1 : 0;
      switch (part.k) {
        case 'pad': {
          const segs = part.rh ? part.rh.map(([s, d]) => ({ start: s, dur: d, c: chordAt(s) })) : chords.map((x) => ({ start: x.start, dur: x.dur, c: x.c }));
          for (const sgm of segs) {
            const vo = voiceLead(p.voicings.get(part) ?? null, sgm.c, part.lo, part.hi, part.n);
            p.voicings.set(part, vo);
            for (const m of vo) this.note(p, part.inst, m, t0 + sgm.start * spb, sgm.dur * spb + 0.12, v * 0.8, now);
          }
          break;
        }
        case 'bass': {
          for (const [s, d, w, acc] of part.rh) {
            const c = chordAt(s);
            const pc = w === 'R' ? c.root : w === '5' ? (c.root + 7) % 12 : w === '3' ? c.pcs[1] : c.bass;
            let m = placeAbove(pc, part.lo);
            if (w === '8') m += 12;
            this.note(p, part.inst, m, t0 + s * spb, d * spb * (sustained ? 1.02 : 0.95), v * (acc ?? 1), now);
          }
          break;
        }
        case 'arp': {
          let i = 0;
          for (let b = 0; b < bpb - 1e-6; b += part.step, i++) {
            const c = chordAt(b);
            const tones = chordTones(c, part.lo, part.lo + 26);
            if (!tones.length) continue;
            const m = tones[Math.min(part.shape[i % part.shape.length], tones.length - 1)];
            const acc = Math.abs(b - Math.round(b)) < 1e-6 ? 1 : 0.78;
            const dur = part.dur ?? (sustained ? part.step : part.step * 3);
            this.note(p, part.inst, m, t0 + b * spb, dur * spb, v * acc, now);
          }
          break;
        }
        case 'line':
        case 'counter': {
          let ev: NoteEv[];
          let lo: number;
          let hi: number;
          const oct = part.k === 'line' ? (part.oct ?? 0) * 12 : 0;
          if (part.k === 'line') {
            const l = this.line(part.notes);
            ev = l.ev;
            lo = l.lo;
            hi = l.hi;
          } else {
            let bySec = this.counterCache.get(part);
            if (!bySec) this.counterCache.set(part, (bySec = new Map()));
            let cl = bySec.get(sec);
            if (!cl) {
              cl = counterLine(this.line(part.of).ev, (b) => this.chordAtBeat(sec, bpb, b), sec.bars * bpb, part.step, part.lo, part.hi);
              bySec.set(sec, cl);
            }
            ev = cl;
            lo = part.lo;
            hi = part.hi;
          }
          const b0 = bar * bpb;
          for (const e of ev) {
            if (e.t < b0 - 1e-6 || e.t >= b0 + bpb - 1e-6) continue;
            // Phrase shaping: higher notes lean a little louder
            const shape = hi > lo ? 0.86 + 0.24 * ((e.m - lo) / (hi - lo)) : 1;
            this.note(p, part.inst, e.m + oct, t0 + (e.t - b0) * spb, e.d * spb * (sustained ? 1.04 : 1), v * shape, now);
          }
          break;
        }
        case 'hit': {
          for (let i = 0; i < part.pat.length; i++) {
            const ch = part.pat[i];
            if (ch === '-') continue;
            const b = i * part.step;
            if (b >= bpb - 1e-6) break;
            const acc = ch === 'X' ? 1 : ch === 'x' ? 0.62 : 0.36;
            let m = 60;
            if (part.pitch) {
              const c = chordAt(b);
              m = placeAbove(part.pitch === 'r' ? c.bass : (c.root + 7) % 12, part.lo ?? 38);
            }
            this.note(p, part.inst, m, t0 + b * spb, part.step * spb, v * acc, now, true);
          }
          break;
        }
        case 'roll': {
          const c = chordAt(Math.max(0, part.beat - 0.01));
          const m = placeAbove(c.bass, part.lo ?? 38);
          const startB = part.beat - part.len;
          const dt = 0.065;
          const total = part.len * spb;
          for (let t = 0; t < total; t += dt) {
            const k = t / total;
            this.note(p, part.inst, m, t0 + startB * spb + t, 0.3, v * (0.18 + 0.7 * k * k), now, true);
          }
          this.note(p, part.inst, m, t0 + part.beat * spb, 1, v * 1.1, now, true);
          break;
        }
        case 'swell': {
          const peakAt = t0 + bpb * spb;
          this.note(p, 'swell', 60, peakAt - SWELL_PEAK, SWELL_PEAK + 0.5, v, now, true);
          break;
        }
      }
    }

    // Advance
    p.bar++;
    p.barTime = t0 + bpb * spb;
    if (p.bar >= sec.bars) {
      p.bar = 0;
      p.formIdx++;
      if (p.formIdx >= cue.form.length) {
        if (cue.loopTo !== undefined) p.formIdx = cue.loopTo;
        else {
          p.resting = true;
          const [a, b] = cue.rest ?? [20, 40];
          p.restUntil = p.barTime + 2.5 + a + Math.random() * (b - a);
          p.formIdx = 0;
        }
      }
    }
  }

  /** Short resolving chord when a fight ends */
  private resolve(when: number, big: boolean): void {
    const p: Player = { cue: CUES.combat, formIdx: 0, bar: 0, barTime: 0, resting: false, restUntil: when + 6, fading: true, dead: false, ins: {}, level: 1, voicings: new Map() };
    this.players.push(p);
    const ch = [50, 57, 62, 66, 69];
    ch.forEach((m, i) => this.note(p, i < 2 ? 'lowbrass' : 'horn', m, when + i * 0.03, big ? 3.2 : 2.4, big ? 0.6 : 0.48, when, false, 0.35));
    [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => this.note(p, 'harp', m, when + 0.15 + i * 0.07, 2, 0.36, when));
    this.note(p, 'timp', 38, when, 1, 0.5, when, true);
    if (big) this.note(p, 'crash', 60, when, 2, 0.45, when, true);
  }

  /* ------------------------------------------------------------------ voices */

  private note(p: Player, inst: InstId, m: number, when: number, dur: number, vel: number, now: number, perc = false, attackOverride?: number): void {
    const def = INSTRUMENTS[inst];
    const pitched = def.roots.length > 1;
    const hz = pitched ? mtof(m) : 0;
    const s = this.bank.pick(inst, hz);
    if (!s) return;
    // Voice limit: drop soft notes first when we are busy
    let live = 0;
    for (let i = 0; i < this.ends.length; i++) if (this.ends[i] > when && this.starts[i] <= when + 0.01) live++;
    if (live >= this.maxVoices + 10) return;
    if (live >= this.maxVoices && this.prio < 2) return;
    if (live >= this.maxVoices - 8 && this.prio === 0 && vel < 0.45) return;

    if (!perc) {
      when += (this.rnd() - 0.5) * 0.014;
      vel *= 0.93 + this.rnd() * 0.14;
    }
    let offset = 0;
    if (when < now) {
      offset = now - when;
      when = now;
      if (offset >= s.buf.duration && !s.loop) return;
    }
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = s.buf;
    const rate = pitched && s.hz ? hz / s.hz : 1;
    if (rate !== 1) src.playbackRate.value = rate;
    if (s.loop) {
      src.loop = true;
      src.loopStart = s.loop[0];
      src.loopEnd = s.loop[1];
    }
    const g = ctx.createGain();
    const peak = Math.pow(Math.max(0, vel), 1.5) * def.gain;
    let end: number;
    if (s.loop) {
      // Sustained: swell in (longer notes swell more), hold, release
      const a = attackOverride ?? Math.min(def.attack * (dur > 2 ? 1.8 : 1), dur * 0.45);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(peak, when + a);
      if (dur > 1.2) g.gain.setTargetAtTime(peak * 0.82, when + a, dur * 0.4);
      const off = when + Math.max(dur, a + 0.02);
      g.gain.setTargetAtTime(0, off, def.release / 3);
      end = off + def.release * 1.25;
    } else {
      g.gain.setValueAtTime(peak, when);
      const len = (s.buf.duration - offset) / rate;
      end = when + len;
      // Drums ring for at most ~1.4 s; pitched one-shots are damped after their written length
      if (perc && inst !== 'swell' && inst !== 'crash' && len > 1.4) {
        g.gain.setTargetAtTime(0, when + Math.max(0.9, dur), 0.12);
        end = when + Math.max(0.9, dur) + 0.45;
      }
      if (!perc) {
        const off = when + Math.max(0.08, dur);
        g.gain.setTargetAtTime(0, off, def.release / 3);
        end = Math.min(end, off + def.release * 1.6);
      }
    }
    let bus = def.bus;
    if (bus === 'strHi' && m < 57) bus = 'strLo';
    else if (bus === 'strLo' && m >= 64) bus = 'strHi';
    src.connect(g);
    g.connect(this.busIn(p, bus));
    src.start(when, offset);
    src.stop(end + 0.05);
    src.onended = () => g.disconnect();
    this.ends.push(end);
    this.starts.push(when);
  }

  /** Voices sounding at time t (for tests) */
  liveVoices(t = this.ctx.currentTime): number {
    let n = 0;
    for (let i = 0; i < this.ends.length; i++) if (this.ends[i] > t && this.starts[i] <= t) n++;
    return n;
  }

  dispose(): void {
    for (const p of this.players) this.kill(p);
    this.players = [];
    this.bank.dispose();
    this.out.disconnect();
  }
}
