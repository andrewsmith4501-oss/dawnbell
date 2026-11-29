/** Small music-theory toolkit: note names, chord symbols, voice leading, countermelodies. */

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function pcOf(name: string): number {
  let p = PC[name[0]];
  for (let i = 1; i < name.length; i++) {
    if (name[i] === '#') p++;
    else if (name[i] === 'b') p--;
  }
  return ((p % 12) + 12) % 12;
}

/** "F#5" -> 78 (C4 = 60) */
export function midi(note: string): number {
  const m = /^([A-G][#b]*)(-?\d)$/.exec(note);
  if (!m) throw new Error('bad note ' + note);
  const base = PC[m[1][0]] + (m[1].length - 1) * (m[1].includes('#') ? 1 : -1);
  return base + (parseInt(m[2], 10) + 1) * 12;
}

export interface Chord {
  root: number;
  pcs: number[];
  /** Intervals above the root (for spotting the 3rd / 7th) */
  ivs: number[];
  bass: number;
}

const QUAL: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  maj9: [0, 4, 7, 11, 14],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  '7sus4': [0, 5, 7, 10],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  dim: [0, 3, 6],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '9': [0, 4, 7, 10, 14],
  m9: [0, 3, 7, 10, 14],
  '5': [0, 7],
};

const chordCache = new Map<string, Chord>();
export function chord(sym: string): Chord {
  const hit = chordCache.get(sym);
  if (hit) return hit;
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(sym);
  if (!m) throw new Error('bad chord ' + sym);
  const root = pcOf(m[1]);
  const ivs = QUAL[m[2]];
  if (!ivs) throw new Error('bad chord quality ' + sym);
  const c: Chord = { root, ivs, pcs: ivs.map((i) => (root + i) % 12), bass: m[3] ? pcOf(m[3]) : root };
  chordCache.set(sym, c);
  return c;
}

/** Chords in a bar: "Am7 D7" splits the bar evenly. */
export function barChords(entry: string, beats: number): Array<{ c: Chord; start: number; dur: number }> {
  const syms = entry.trim().split(/\s+/);
  const d = beats / syms.length;
  return syms.map((s, i) => ({ c: chord(s), start: i * d, dur: d }));
}

/** Lowest MIDI note >= lo with the given pitch class */
export function placeAbove(pc: number, lo: number): number {
  return lo + ((pc - lo) % 12 + 12) % 12;
}

/** Every chord tone between lo and hi, ascending */
export function chordTones(c: Chord, lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (c.pcs.includes(((m % 12) + 12) % 12)) out.push(m);
  return out;
}

/**
 * Voice a chord with n voices inside [lo, hi], moving as little as possible from
 * the previous voicing. Must contain the root and the 3rd (or sus tone), and any 7th.
 */
export function voiceLead(prev: number[] | null, c: Chord, lo: number, hi: number, n: number): number[] {
  const tones = chordTones(c, lo, hi);
  const must = new Set<number>([c.pcs[0], c.pcs[1 % c.pcs.length]]);
  if (c.ivs.includes(10) || c.ivs.includes(11)) must.add(c.pcs[c.ivs.findIndex((i) => i === 10 || i === 11)]);
  let best: number[] = tones.slice(0, n);
  let bestCost = Infinity;
  const pick: number[] = [];
  const rec = (start: number) => {
    if (pick.length === n) {
      for (const p of must) if (!pick.some((m) => m % 12 === p)) return;
      // Spacing: no gap wider than an octave+3rd, and no seconds at the bottom
      for (let i = 1; i < n; i++) {
        const g = pick[i] - pick[i - 1];
        if (g > 16 || g < 1) return;
        if (i === 1 && g < 3 && pick[0] < 55) return;
      }
      let cost = 0;
      if (prev && prev.length === n) for (let i = 0; i < n; i++) cost += Math.abs(pick[i] - prev[i]);
      else {
        const centre = (lo + hi) / 2;
        for (const m of pick) cost += Math.abs(m - centre) * 0.3;
      }
      // Prefer not doubling the same pitch class
      const pcs = new Set(pick.map((m) => m % 12));
      cost += (n - pcs.size) * 2.5;
      if (cost < bestCost) {
        bestCost = cost;
        best = pick.slice();
      }
      return;
    }
    for (let i = start; i < tones.length; i++) {
      pick.push(tones[i]);
      rec(i + 1);
      pick.pop();
    }
  };
  rec(0);
  return best;
}

export interface NoteEv {
  /** Start in beats from the section start */
  t: number;
  d: number;
  m: number;
}

/** "A4/1.5 D5/.5 r/1" -> note events (durations in beats) */
export function parseLine(src: string): NoteEv[] {
  const out: NoteEv[] = [];
  let t = 0;
  for (const tok of src.trim().split(/\s+/)) {
    if (tok === '|') continue;
    const [n, d] = tok.split('/');
    const dur = parseFloat(d);
    if (n !== 'r') out.push({ t, d: dur, m: midi(n) });
    t += dur;
  }
  return out;
}

export function lineLength(src: string): number {
  let t = 0;
  for (const tok of src.trim().split(/\s+/)) if (tok !== '|') t += parseFloat(tok.split('/')[1]);
  return t;
}

/**
 * A countermelody: one note every `step` beats, chord tones only, moving by small
 * steps, preferring contrary motion to the melody and avoiding its pitch class.
 */
export function counterLine(melody: NoteEv[], chordAt: (beat: number) => Chord, total: number, step: number, lo: number, hi: number): NoteEv[] {
  const out: NoteEv[] = [];
  let prev = Math.round((lo + hi) / 2);
  let prevMel = -1;
  const melAt = (b: number) => {
    let cur = -1;
    for (const e of melody) if (e.t <= b + 1e-6 && e.t + e.d > b + 1e-6) cur = e.m;
    return cur;
  };
  for (let b = 0; b < total - 1e-6; b += step) {
    const c = chordAt(b);
    const mel = melAt(b);
    const cand = chordTones(c, lo, hi);
    let best = cand[0] ?? prev;
    let bc = Infinity;
    for (const m of cand) {
      let cost = Math.abs(m - prev);
      if (cost === 0) cost = 1.5; // gentle motion beats sitting still
      if (mel >= 0) {
        if (m % 12 === mel % 12) cost += 6;
        if (m > mel - 3) cost += 8; // stay below the tune
        if (prevMel >= 0 && Math.sign(mel - prevMel) === Math.sign(m - prev) && mel !== prevMel) cost += 1.5;
      }
      if (m % 12 === c.pcs[1 % c.pcs.length]) cost -= 1; // 3rds sing
      if (cost < bc) {
        bc = cost;
        best = m;
      }
    }
    out.push({ t: b, d: step, m: best });
    prev = best;
    if (mel >= 0) prevMel = mel;
  }
  // Merge repeated notes into longer ones
  const merged: NoteEv[] = [];
  for (const e of out) {
    const last = merged[merged.length - 1];
    if (last && last.m === e.m && last.t + last.d === e.t && last.d < 4) last.d += e.d;
    else merged.push({ ...e });
  }
  return merged;
}
