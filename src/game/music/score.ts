/**
 * Dawnbell's score: original themes for each part of the world.
 *
 * Notation: melody lines are "NOTE/beats" tokens ("r" = rest, "|" = bar line, for
 * reading only). Chords are one symbol per bar ("Am7 D7" splits a bar). 6/8 cues
 * count in eighth notes (bpb 6). Everything here was written for this game.
 */
import type { InstId } from './instruments';
import { midi as M } from './theory';

interface PartBase {
  inst: InstId;
  vel: number;
  /** Only play in these bars of the section (negative = from the end) */
  only?: number[];
  /** Combat intensity window (0..1) this part plays in */
  minI?: number;
  maxI?: number;
}
export type Part = PartBase &
  (
    | { k: 'pad'; lo: number; hi: number; n: number; rh?: Array<[number, number]> }
    | { k: 'bass'; lo: number; rh: Array<[number, number, 'r' | 'R' | '5' | '8' | '3', number?]> }
    | { k: 'arp'; lo: number; step: number; shape: number[]; dur?: number }
    | { k: 'line'; notes: string; oct?: number }
    | { k: 'counter'; of: string; lo: number; hi: number; step: number }
    | { k: 'hit'; pat: string; step: number; pitch?: 'r' | '5'; lo?: number }
    | { k: 'roll'; beat: number; len: number; lo?: number }
    | { k: 'swell' }
  );

export interface Section {
  bars: number;
  chords: string[];
  parts: Part[];
  /** Dynamic shape across the section (multiplier at first and last bar) */
  dyn?: [number, number];
}

export interface Cue {
  id: CueId;
  bpm: number;
  bpb: number;
  gain: number;
  sections: Record<string, Section>;
  form: string[];
  /** Silence (seconds) between plays, so exploration music breathes */
  rest?: [number, number];
  /** Loop back to this form index forever (combat) */
  loopTo?: number;
}

export type CueId = 'meadow' | 'town' | 'night' | 'fen' | 'coast' | 'peaks' | 'desert' | 'deep' | 'hearth' | 'combat' | 'boss';

/* ------------------------------------------------------------ shared bits */

const harpRoll = (lo: number, vel = 0.32, step = 0.5): Part => ({ k: 'arp', inst: 'harp', lo, step, shape: [0, 2, 3, 4, 6, 7, 6, 4], vel });

/* =================================================================== MEADOW
 * "Dawnbell" — the main theme. D major, pastoral, grows from flute to full orchestra. */
const meadowA = ['D', 'G/D', 'Bm', 'G', 'Em7', 'A', 'Gmaj7', 'Asus4 A'];
const dawnA = 'A4/1.5 D5/.5 E5/1 F#5/1 | G5/1.5 F#5/.5 E5/1 D5/1 | F#5/1.5 E5/.5 D5/1 B4/1 | D5/3 r/1 | E5/1.5 F#5/.5 G5/1 B5/1 | A5/2 E5/1 C#5/1 | F#5/1.5 G5/.5 B5/1 A5/1 | A5/3 r/1';
const meadowB = ['Bm', 'F#m/A', 'G', 'D/F#', 'Em', 'Bm/D', 'C', 'A'];
const dawnB = 'D5/1.5 F#5/.5 B5/2 | A5/1 F#5/1 E5/1 C#5/1 | D5/1.5 E5/.5 G5/1 B5/1 | A5/3 r/1 | G5/1.5 F#5/.5 E5/1 B4/1 | D5/1.5 E5/.5 F#5/2 | G5/1 E5/1 C6/1.5 B5/.5 | A5/4';

const meadow: Cue = {
  id: 'meadow',
  bpm: 76,
  bpb: 4,
  gain: 1.0,
  rest: [22, 45],
  form: ['intro', 'A1', 'A2', 'B', 'A3', 'tag'],
  sections: {
    intro: {
      bars: 4,
      chords: ['Dadd9', 'Gmaj7/D', 'Dadd9', 'Asus4'],
      dyn: [0.7, 1],
      parts: [
        { k: 'pad', inst: 'str', lo: M('A3'), hi: M('F#5'), n: 4, vel: 0.4 },
        { k: 'bass', inst: 'str', lo: M('D2'), rh: [[0, 4, 'r']], vel: 0.42 },
        harpRoll(M('D3'), 0.3),
        { k: 'line', inst: 'celesta', notes: 'r/4 | r/4 | A5/1.5 D6/.5 E6/2 | F#6/3 r/1', vel: 0.45 },
      ],
    },
    A1: {
      bars: 8,
      chords: meadowA,
      parts: [
        { k: 'line', inst: 'flute', notes: dawnA, vel: 0.72 },
        { k: 'pad', inst: 'str', lo: M('A3'), hi: M('D5'), n: 3, vel: 0.3 },
        { k: 'bass', inst: 'pizz', lo: M('D2'), rh: [[0, 1.5, 'r'], [2, 1.5, '5']], vel: 0.5 },
        { k: 'bass', inst: 'str', lo: M('D2'), rh: [[0, 4, 'r']], vel: 0.28 },
        harpRoll(M('D3'), 0.28),
      ],
    },
    A2: {
      bars: 8,
      chords: meadowA,
      parts: [
        { k: 'line', inst: 'reed', notes: dawnA, vel: 0.66 },
        { k: 'counter', inst: 'str', of: dawnA, lo: M('E3'), hi: M('A4'), step: 2, vel: 0.48 },
        { k: 'pad', inst: 'horn', lo: M('D3'), hi: M('E4'), n: 3, vel: 0.26 },
        { k: 'bass', inst: 'str', lo: M('D2'), rh: [[0, 4, 'r']], vel: 0.36 },
        harpRoll(M('D3'), 0.3),
        { k: 'arp', inst: 'celesta', lo: M('D6'), step: 2, shape: [0, 2], vel: 0.16 },
      ],
    },
    B: {
      bars: 8,
      chords: meadowB,
      dyn: [0.9, 1.1],
      parts: [
        { k: 'line', inst: 'horn', notes: dawnB, oct: -1, vel: 0.74 },
        { k: 'line', inst: 'str', notes: dawnB, vel: 0.46 },
        { k: 'pad', inst: 'str', lo: M('D3'), hi: M('B4'), n: 4, vel: 0.32 },
        { k: 'bass', inst: 'str', lo: M('B1'), rh: [[0, 2, 'r'], [2, 2, 'r']], vel: 0.4 },
        { k: 'hit', inst: 'timp', pat: 'X---', step: 1, pitch: 'r', lo: M('D2'), vel: 0.45, only: [0, 4] },
        harpRoll(M('B2'), 0.3),
        { k: 'swell', inst: 'swell', vel: 0.7, only: [-1] },
      ],
    },
    A3: {
      bars: 8,
      chords: meadowA,
      parts: [
        { k: 'line', inst: 'str', notes: dawnA, vel: 0.86 },
        { k: 'line', inst: 'hornf', notes: dawnA, oct: -1, vel: 0.52 },
        { k: 'line', inst: 'flute', notes: dawnA, oct: 1, vel: 0.36 },
        { k: 'pad', inst: 'choir', lo: M('G3'), hi: M('C5'), n: 4, vel: 0.32 },
        { k: 'pad', inst: 'str', lo: M('A2'), hi: M('D4'), n: 3, vel: 0.36 },
        { k: 'bass', inst: 'lowbrass', lo: M('D2'), rh: [[0, 4, 'r']], vel: 0.42 },
        { k: 'bass', inst: 'str', lo: M('D2'), rh: [[0, 2, 'r'], [2, 2, '5']], vel: 0.42 },
        { k: 'hit', inst: 'timp', pat: 'X-x-', step: 1, pitch: 'r', lo: M('D2'), vel: 0.5 },
        { k: 'hit', inst: 'crash', pat: 'X', step: 4, vel: 0.6, only: [0] },
        harpRoll(M('D3'), 0.3),
      ],
    },
    tag: {
      bars: 4,
      chords: ['G', 'D/F#', 'Em7', 'Dadd9'],
      dyn: [1, 0.6],
      parts: [
        { k: 'line', inst: 'flute', notes: 'A4/1.5 D5/.5 E5/2 | F#5/4 | E5/2 B4/2 | D5/4', vel: 0.6 },
        { k: 'pad', inst: 'str', lo: M('A3'), hi: M('D5'), n: 4, vel: 0.34 },
        { k: 'bass', inst: 'str', lo: M('D2'), rh: [[0, 4, 'r']], vel: 0.34 },
        harpRoll(M('D3'), 0.26, 1),
      ],
    },
  },
};

/* ===================================================================== TOWN
 * "Market Day" — G major jig in 6/8 (counted in eighths). */
const townA = ['G', 'C/G', 'G', 'D', 'Em', 'C', 'Am7 D7', 'G'];
const tuneA = 'D5/2 B4/1 G4/2 B4/1 | C5/2 E5/1 G5/2 E5/1 | D5/3 B4/2 D5/1 | A4/2 F#4/1 A4/2 D5/1 | E5/2 F#5/1 G5/2 E5/1 | C5/2 D5/1 E5/2 C5/1 | A4/2 C5/1 D5/2 F#5/1 | G5/4 r/2';
const townB = ['Em', 'Bm', 'C', 'G/B', 'Am', 'Em/G', 'F', 'D7'];
const tuneB = 'B4/3 E5/2 F#5/1 | D5/3 F#5/2 D5/1 | E5/2 D5/1 C5/2 E5/1 | D5/4 B4/2 | C5/2 E5/1 A5/2 G5/1 | G5/2 E5/1 B4/3 | A4/2 C5/1 F5/2 E5/1 | D5/3 C5/2 A4/1';
const townPizz: Part = { k: 'bass', inst: 'pizz', lo: M('E2'), rh: [[0, 2, 'r'], [3, 2, '5']], vel: 0.55 };
const townHarp: Part = { k: 'arp', inst: 'harp', lo: M('G3'), step: 1, shape: [0, 2, 4, 2, 4, 2], vel: 0.28 };
const townDrum: Part = { k: 'hit', inst: 'frame', pat: 'X-xx-x', step: 1, vel: 0.42 };

const town: Cue = {
  id: 'town',
  bpm: 200,
  bpb: 6,
  gain: 0.95,
  rest: [14, 28],
  form: ['intro', 'A1', 'A2', 'B', 'A3'],
  sections: {
    intro: { bars: 2, chords: ['G', 'D/F#'], parts: [townPizz, townHarp, { ...townDrum, vel: 0.3 }] },
    A1: {
      bars: 8,
      chords: townA,
      parts: [
        { k: 'line', inst: 'reed', notes: tuneA, vel: 0.7 },
        { k: 'pad', inst: 'str', lo: M('B3'), hi: M('E5'), n: 3, vel: 0.24 },
        townPizz,
        townHarp,
        townDrum,
      ],
    },
    A2: {
      bars: 8,
      chords: townA,
      parts: [
        { k: 'line', inst: 'str', notes: tuneA, vel: 0.62 },
        { k: 'line', inst: 'glock', notes: tuneA, oct: 1, vel: 0.26 },
        { k: 'counter', inst: 'reed', of: tuneA, lo: M('E4'), hi: M('G5'), step: 3, vel: 0.42 },
        townPizz,
        townHarp,
        townDrum,
      ],
    },
    B: {
      bars: 8,
      chords: townB,
      parts: [
        { k: 'line', inst: 'flute', notes: tuneB, vel: 0.62 },
        { k: 'pad', inst: 'horn', lo: M('D3'), hi: M('D4'), n: 3, vel: 0.26 },
        { k: 'pad', inst: 'str', lo: M('B3'), hi: M('E5'), n: 3, vel: 0.24 },
        townPizz,
        townHarp,
        { ...townDrum, vel: 0.34 },
      ],
    },
    A3: {
      bars: 8,
      chords: townA,
      dyn: [1.05, 0.9],
      parts: [
        { k: 'line', inst: 'str', notes: tuneA, vel: 0.68 },
        { k: 'line', inst: 'reed', notes: tuneA, vel: 0.5 },
        { k: 'counter', inst: 'horn', of: tuneA, lo: M('D3'), hi: M('E4'), step: 3, vel: 0.42 },
        { k: 'line', inst: 'glock', notes: tuneA, oct: 1, vel: 0.2 },
        townPizz,
        townHarp,
        townDrum,
        { k: 'hit', inst: 'snare', pat: '---x-x', step: 1, vel: 0.2 },
      ],
    },
  },
};

/* ==================================================================== NIGHT
 * "Sera's Lullaby" — the hidden princess's motif, A minor, celesta and strings. */
const nightA = ['Amadd9', 'Fmaj7', 'C/G', 'G', 'Am', 'Fmaj7', 'Dm7', 'Esus4 E'];
const seraA = 'E5/1 C6/2 B5/1 | A5/2 G5/1 E5/1 | G5/1.5 A5/.5 C6/1 E5/1 | D5/4 | E5/1 C6/2 B5/1 | A5/1 C6/1 E6/2 | D6/1.5 C6/.5 A5/1 F5/1 | A5/2 G#5/2';
const nightB = ['F', 'G', 'Em7', 'Am', 'Dm7', 'G', 'Cmaj7', 'E7sus4 E7'];
const seraB = 'A3/2 C4/1 F4/1 | G4/2 D4/2 | E4/1 G4/1 B4/1 D5/1 | C5/4 | A4/1.5 F4/.5 D4/2 | B3/1 D4/1 G4/2 | E4/1 G4/1 B4/2 | A4/2 G#4/2';
const nightHarp: Part = { k: 'arp', inst: 'harp', lo: M('A2'), step: 1, shape: [0, 2, 4, 5], vel: 0.26 };
const nightPad: Part = { k: 'pad', inst: 'str', lo: M('E3'), hi: M('G4'), n: 3, vel: 0.26 };
const nightBass: Part = { k: 'bass', inst: 'str', lo: M('A1'), rh: [[0, 4, 'r']], vel: 0.26 };

const night: Cue = {
  id: 'night',
  bpm: 58,
  bpb: 4,
  gain: 1.0,
  rest: [26, 50],
  form: ['intro', 'A1', 'A2', 'B', 'A3'],
  sections: {
    intro: { bars: 2, chords: ['Amadd9', 'Fmaj7'], parts: [nightHarp, nightPad] },
    A1: { bars: 8, chords: nightA, parts: [{ k: 'line', inst: 'celesta', notes: seraA, vel: 0.56 }, nightHarp, nightPad, nightBass] },
    A2: {
      bars: 8,
      chords: nightA,
      parts: [
        { k: 'line', inst: 'str', notes: seraA, vel: 0.5 },
        { k: 'counter', inst: 'flute', of: seraA, lo: M('C5'), hi: M('E6'), step: 2, vel: 0.34 },
        nightHarp,
        nightPad,
        nightBass,
      ],
    },
    B: {
      bars: 8,
      chords: nightB,
      parts: [
        { k: 'line', inst: 'str', notes: seraB, vel: 0.58 },
        { k: 'pad', inst: 'choir', lo: M('G3'), hi: M('A4'), n: 3, vel: 0.22 },
        { k: 'arp', inst: 'celesta', lo: M('C6'), step: 2, shape: [2, 4], vel: 0.18 },
        nightHarp,
        nightBass,
      ],
    },
    A3: {
      bars: 8,
      chords: nightA,
      dyn: [1, 0.7],
      parts: [
        { k: 'line', inst: 'flute', notes: seraA, vel: 0.55 },
        { k: 'line', inst: 'celesta', notes: seraA, oct: 1, vel: 0.26 },
        { k: 'pad', inst: 'choir', lo: M('E3'), hi: M('G4'), n: 3, vel: 0.2 },
        nightHarp,
        nightPad,
        nightBass,
      ],
    },
  },
};

/* ====================================================================== FEN
 * "The Gloaming" — E Phrygian, a low oboe over a pedal, wordless choir. */
const fenA = ['Em', 'F/E', 'Em', 'Am/E', 'Em', 'F/E', 'G', 'F'];
const fenTune = 'E4/2 F4/1 G4/1 | A4/3 G4/1 | F4/1 E4/1 D4/1 E4/1 | C5/4 | B4/2 C5/1 B4/1 | A4/2 F4/2 | G4/1 B4/1 D5/2 | C5/2 A4/2';
const fenB = ['Am', 'Em', 'Dm', 'Em', 'C', 'F', 'Em', 'Em'];
const fenChoir = 'E5/4 | E5/2 G5/2 | F5/4 | E5/4 | E5/2 G5/2 | A5/4 | G5/2 F5/2 | E5/4';
const fenPulse: Part = { k: 'hit', inst: 'spicc', pat: 'o-o-o-o-o-o-o-o-', step: 0.25, pitch: 'r', lo: M('E2'), vel: 0.5 };
const fenBass: Part = { k: 'bass', inst: 'str', lo: M('E1'), rh: [[0, 4, 'r']], vel: 0.36 };

const fen: Cue = {
  id: 'fen',
  bpm: 50,
  bpb: 4,
  gain: 1.55,
  rest: [24, 45],
  form: ['A1', 'B', 'A2'],
  sections: {
    A1: {
      bars: 8,
      chords: fenA,
      parts: [
        { k: 'line', inst: 'reed', notes: fenTune, vel: 0.56 },
        { k: 'pad', inst: 'str', lo: M('B2'), hi: M('D4'), n: 3, vel: 0.28 },
        fenBass,
        { k: 'arp', inst: 'harp', lo: M('E3'), step: 1, shape: [0, 3, 1, 4], vel: 0.24 },
        { k: 'hit', inst: 'timp', pat: 'X', step: 4, pitch: 'r', lo: M('D2'), vel: 0.34, only: [0, 4] },
      ],
    },
    B: {
      bars: 8,
      chords: fenB,
      parts: [
        { k: 'line', inst: 'choir', notes: fenChoir, vel: 0.46 },
        { k: 'pad', inst: 'lowbrass', lo: M('E2'), hi: M('G3'), n: 3, vel: 0.22 },
        { k: 'arp', inst: 'celesta', lo: M('C6'), step: 1.5, shape: [4, 7, 5], vel: 0.16 },
        fenBass,
        fenPulse,
      ],
    },
    A2: {
      bars: 8,
      chords: fenA,
      dyn: [1, 0.75],
      parts: [
        { k: 'line', inst: 'str', notes: fenTune, vel: 0.46 },
        { k: 'line', inst: 'flute', notes: fenTune, oct: 1, vel: 0.28 },
        { k: 'pad', inst: 'choir', lo: M('G3'), hi: M('G4'), n: 3, vel: 0.24 },
        fenBass,
        fenPulse,
        { k: 'hit', inst: 'timp', pat: 'X', step: 4, pitch: 'r', lo: M('D2'), vel: 0.34, only: [0, 4] },
      ],
    },
  },
};

/* ==================================================================== COAST
 * "Saltmarrow" — F Lydian in 6/8, sweeping horns over rolling strings. */
const coastA = ['F', 'G/F', 'F', 'C/E', 'Dm', 'Bb', 'Gm7', 'C'];
const seaA = 'C5/3 F5/2 G5/1 | A5/3 B5/2 A5/1 | G5/2 F5/1 C5/3 | E5/6 | F5/3 A5/2 D6/1 | C6/3 Bb5/2 F5/1 | D5/2 F5/1 Bb5/2 A5/1 | G5/6';
const coastB = ['Bb', 'C', 'Am', 'Dm', 'Gm', 'C/E', 'F/A', 'Bb C'];
const seaB = 'D5/3 F5/3 | E5/3 G5/3 | A5/2 G5/1 E5/3 | F5/6 | G5/2 Bb5/1 D6/3 | C6/2 Bb5/1 G5/3 | A5/2 C6/1 F6/3 | D6/3 E6/3';
const seaRoll: Part = { k: 'arp', inst: 'spicc', lo: M('F3'), step: 1, shape: [0, 2, 4, 5, 4, 2], vel: 0.36 };
const seaBass: Part = { k: 'bass', inst: 'str', lo: M('F1'), rh: [[0, 3, 'r'], [3, 3, '5']], vel: 0.42 };
const seaHarp: Part = { k: 'arp', inst: 'harp', lo: M('C4'), step: 0.5, shape: [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3], vel: 0.22 };

const coast: Cue = {
  id: 'coast',
  bpm: 216,
  bpb: 6,
  gain: 0.76,
  rest: [18, 35],
  form: ['A1', 'B', 'A2', 'tag'],
  sections: {
    A1: { bars: 8, chords: coastA, parts: [{ k: 'line', inst: 'horn', notes: seaA, oct: -1, vel: 0.72 }, seaRoll, seaBass, seaHarp, { k: 'pad', inst: 'str', lo: M('A3'), hi: M('C5'), n: 3, vel: 0.22 }] },
    B: {
      bars: 8,
      chords: coastB,
      parts: [
        { k: 'line', inst: 'str', notes: seaB, vel: 0.7 },
        { k: 'counter', inst: 'reed', of: seaB, lo: M('G4'), hi: M('A5'), step: 3, vel: 0.36 },
        { k: 'pad', inst: 'horn', lo: M('F3'), hi: M('F4'), n: 3, vel: 0.32 },
        { k: 'hit', inst: 'timp', pat: 'X-----', step: 1, pitch: 'r', lo: M('D2'), vel: 0.42 },
        seaRoll,
        seaBass,
        seaHarp,
        { k: 'swell', inst: 'swell', vel: 0.7, only: [-1] },
      ],
    },
    A2: {
      bars: 8,
      chords: coastA,
      parts: [
        { k: 'line', inst: 'str', notes: seaA, vel: 0.82 },
        { k: 'line', inst: 'hornf', notes: seaA, oct: -1, vel: 0.56 },
        { k: 'pad', inst: 'choir', lo: M('A3'), hi: M('C5'), n: 4, vel: 0.28 },
        { k: 'bass', inst: 'lowbrass', lo: M('F1'), rh: [[0, 6, 'r']], vel: 0.38 },
        { k: 'hit', inst: 'timp', pat: 'X--x--', step: 1, pitch: 'r', lo: M('D2'), vel: 0.46 },
        { k: 'hit', inst: 'crash', pat: 'X', step: 6, vel: 0.55, only: [0] },
        seaRoll,
        seaBass,
        seaHarp,
      ],
    },
    tag: {
      bars: 4,
      chords: ['F', 'Bb/F', 'F', 'F'],
      dyn: [0.9, 0.55],
      parts: [
        { k: 'line', inst: 'horn', notes: 'C4/3 F4/3 | D4/3 C4/3 | A3/6 | F3/6', vel: 0.6 },
        { k: 'pad', inst: 'str', lo: M('A3'), hi: M('C5'), n: 3, vel: 0.3 },
        seaBass,
        { ...seaHarp, vel: 0.18 },
      ],
    },
  },
};

/* ==================================================================== PEAKS
 * "Frostrise" — B minor, high and airy, open fifths and celesta frost. */
const peaksA = ['Bmadd9', 'Gmaj7', 'D', 'A/C#', 'Bm', 'Em7', 'Gmaj7', 'F#sus4 F#'];
const frostA = 'F#5/2 C#6/1 D6/1 | B5/4 | A5/1.5 F#5/.5 E5/1 D5/1 | C#5/2 E5/2 | F#5/2 C#6/1 D6/1 | E6/2 B5/2 | D6/1 C#6/1 B5/1 F#5/1 | B5/2 A#5/2';
const peaksB = ['G', 'D/F#', 'Em', 'Bm', 'G', 'A', 'Bm', 'F#'];
const frostB = 'B4/2 D5/2 | A5/4 | G5/2 F#5/1 E5/1 | D5/4 | B4/2 D5/1 G5/1 | E5/2 C#5/2 | D5/1 F#5/1 B5/2 | A#5/4';
const frostSparkle: Part = { k: 'arp', inst: 'celesta', lo: M('D6'), step: 1, shape: [0, 2, 1, 3], vel: 0.22 };
const frostPad: Part = { k: 'pad', inst: 'str', lo: M('F#3'), hi: M('B4'), n: 4, vel: 0.3 };
const frostBass: Part = { k: 'bass', inst: 'str', lo: M('B1'), rh: [[0, 4, 'r']], vel: 0.32 };

const peaks: Cue = {
  id: 'peaks',
  bpm: 60,
  bpb: 4,
  gain: 1.3,
  rest: [24, 45],
  form: ['A1', 'B', 'A2'],
  sections: {
    A1: { bars: 8, chords: peaksA, parts: [{ k: 'line', inst: 'flute', notes: frostA, vel: 0.6 }, frostSparkle, frostPad, frostBass] },
    B: {
      bars: 8,
      chords: peaksB,
      parts: [
        { k: 'line', inst: 'str', notes: frostB, vel: 0.56 },
        { k: 'pad', inst: 'horn', lo: M('D3'), hi: M('D4'), n: 3, vel: 0.26 },
        { k: 'arp', inst: 'harp', lo: M('B3'), step: 0.5, shape: [0, 1, 2, 3, 4, 3, 2, 1], vel: 0.22 },
        { k: 'hit', inst: 'timp', pat: 'X', step: 4, pitch: 'r', lo: M('D2'), vel: 0.32, only: [0, 4] },
        frostBass,
      ],
    },
    A2: {
      bars: 8,
      chords: peaksA,
      dyn: [1.05, 0.75],
      parts: [
        { k: 'line', inst: 'str', notes: frostA, vel: 0.64 },
        { k: 'line', inst: 'choir', notes: frostA, oct: -1, vel: 0.28 },
        { k: 'counter', inst: 'reed', of: frostA, lo: M('B3'), hi: M('D5'), step: 2, vel: 0.34 },
        frostSparkle,
        frostPad,
        frostBass,
      ],
    },
  },
};

/* =================================================================== DESERT
 * "Sunscorch" — D Phrygian dominant, an oboe over pizzicato and frame drums. */
const desertA = ['D', 'Eb', 'D', 'Cm', 'D', 'Eb', 'Gm', 'D'];
const sandA = 'A4/1 Bb4/.5 A4/.5 F#4/1 G4/1 | A4/1.5 G4/.5 F#4/1 Eb4/1 | D4/2 F#4/1 A4/1 | C5/1.5 Bb4/.5 G4/2 | A4/1 D5/1 C5/.5 Bb4/.5 A4/1 | Bb4/1 G4/1 Eb4/2 | G4/1 Bb4/1 D5/1 C5/1 | A4/1 F#4/1 D4/2';
const desertB = ['Gm', 'D', 'Cm', 'D', 'Bb', 'Eb', 'Cm', 'D'];
const sandB = 'D5/2 Bb4/2 | A4/2 F#4/2 | G4/1 C5/1 Eb5/2 | D5/4 | F5/2 D5/1 Bb4/1 | G5/2 Eb5/2 | Eb5/1 D5/1 C5/1 Bb4/1 | A4/4';
const sandPizz: Part = {
  k: 'bass',
  inst: 'pizz',
  lo: M('D2'),
  rh: [[0, 0.5, 'r', 1], [0.5, 0.5, '5', 0.6], [1, 0.5, '8', 0.8], [1.5, 0.5, '5', 0.6], [2, 0.5, 'r', 0.9], [2.5, 0.5, '5', 0.6], [3, 0.5, '8', 0.8], [3.5, 0.5, '5', 0.6]],
  vel: 0.48,
};
const sandDrum: Part = { k: 'hit', inst: 'frame', pat: 'X--x--x-X-x-x---', step: 0.25, vel: 0.48 };

const desert: Cue = {
  id: 'desert',
  bpm: 92,
  bpb: 4,
  gain: 1.0,
  rest: [18, 32],
  form: ['intro', 'A1', 'B', 'A2'],
  sections: {
    intro: { bars: 2, chords: ['D', 'Eb'], parts: [sandPizz, sandDrum] },
    A1: {
      bars: 8,
      chords: desertA,
      parts: [
        { k: 'line', inst: 'reed', notes: sandA, vel: 0.7 },
        { k: 'pad', inst: 'str', lo: M('D3'), hi: M('E4'), n: 3, vel: 0.22 },
        { k: 'bass', inst: 'str', lo: M('D1'), rh: [[0, 4, 'r']], vel: 0.3 },
        sandPizz,
        sandDrum,
      ],
    },
    B: {
      bars: 8,
      chords: desertB,
      parts: [
        { k: 'line', inst: 'str', notes: sandB, vel: 0.64 },
        { k: 'counter', inst: 'horn', of: sandB, lo: M('D3'), hi: M('D4'), step: 2, vel: 0.4 },
        { k: 'hit', inst: 'taiko', pat: 'X---------X-----', step: 0.25, vel: 0.55 },
        { k: 'pad', inst: 'str', lo: M('D3'), hi: M('E4'), n: 3, vel: 0.22 },
        sandPizz,
        sandDrum,
      ],
    },
    A2: {
      bars: 8,
      chords: desertA,
      parts: [
        { k: 'line', inst: 'str', notes: sandA, vel: 0.66 },
        { k: 'line', inst: 'reed', notes: sandA, oct: 1, vel: 0.46 },
        { k: 'pad', inst: 'hornf', lo: M('D3'), hi: M('D4'), n: 3, vel: 0.3, rh: [[0, 1], [2.5, 1.5]] },
        { k: 'hit', inst: 'taiko', pat: 'X-------X--x----', step: 0.25, vel: 0.58 },
        { k: 'hit', inst: 'crash', pat: 'X', step: 4, vel: 0.45, only: [0] },
        { k: 'bass', inst: 'str', lo: M('D1'), rh: [[0, 4, 'r']], vel: 0.34 },
        sandPizz,
        sandDrum,
      ],
    },
  },
};

/* ===================================================================== DEEP
 * "Under Stone" — caves, dungeons and the Ashen Wilds. C minor, low brass. */
const deepA = ['Cm', 'Ab', 'Cm', 'G/B', 'Cm', 'Db', 'Ab', 'G'];
const stoneA = 'C3/2 Eb3/1 G3/1 | Ab3/3 G3/1 | F3/1 Eb3/1 D3/1 C3/1 | B2/4 | C3/2 G3/2 | Ab3/2 F3/2 | Eb3/1 C3/1 Ab2/2 | G2/4';
const deepB = ['Fm', 'Cm', 'Db', 'G', 'Ab', 'Fm', 'Dbmaj7', 'G7'];
const stoneB = 'C5/4 | Eb5/4 | F5/4 | D5/4 | Eb5/2 C5/2 | Ab4/4 | F5/2 C5/2 | B4/4';
const deepPulse: Part = { k: 'hit', inst: 'spicc', pat: 'X-x-x-x-', step: 0.5, pitch: 'r', lo: M('C2'), vel: 0.42 };
const deepPad: Part = { k: 'pad', inst: 'str', lo: M('G2'), hi: M('Bb3'), n: 3, vel: 0.28 };

const deep: Cue = {
  id: 'deep',
  bpm: 66,
  bpb: 4,
  gain: 1.07,
  rest: [20, 40],
  form: ['A1', 'B', 'A2'],
  sections: {
    A1: {
      bars: 8,
      chords: deepA,
      parts: [
        { k: 'line', inst: 'lowbrass', notes: stoneA, vel: 0.6 },
        deepPulse,
        deepPad,
        { k: 'hit', inst: 'timp', pat: 'X', step: 4, pitch: 'r', lo: M('C2'), vel: 0.4, only: [0, 4] },
      ],
    },
    B: {
      bars: 8,
      chords: deepB,
      parts: [
        { k: 'line', inst: 'choir', notes: stoneB, vel: 0.42 },
        { k: 'arp', inst: 'celesta', lo: M('C6'), step: 2, shape: [3, 4], vel: 0.16 },
        { k: 'hit', inst: 'taiko', pat: 'X-------', step: 0.5, vel: 0.5, only: [0, 4] },
        deepPulse,
        deepPad,
      ],
    },
    A2: {
      bars: 8,
      chords: deepA,
      dyn: [1.05, 0.8],
      parts: [
        { k: 'line', inst: 'lowbrass', notes: stoneA, vel: 0.62 },
        { k: 'line', inst: 'horn', notes: stoneA, oct: 1, vel: 0.44 },
        { k: 'pad', inst: 'choir', lo: M('G3'), hi: M('G4'), n: 3, vel: 0.24 },
        { k: 'hit', inst: 'taiko', pat: 'X-----x-', step: 0.5, vel: 0.5 },
        { k: 'hit', inst: 'timp', pat: 'X', step: 4, pitch: 'r', lo: M('C2'), vel: 0.4 },
        deepPulse,
        deepPad,
      ],
    },
  },
};

/* =================================================================== HEARTH
 * "By the Fire" — indoors: inns, homes, the chapel. F major, intimate. */
const hearthA = ['F', 'Dm7', 'Bb', 'C', 'F/A', 'Gm7', 'Bb C', 'F'];
const fireA = 'C5/1 A4/.5 C5/.5 F5/2 | E5/1 D5/1 A4/2 | Bb4/1 D5/1 F5/1 D5/1 | C5/3 r/1 | A4/1 C5/1 F5/1 A5/1 | G5/1.5 F5/.5 D5/2 | D5/1 F5/1 E5/1 G5/1 | F5/3 r/1';
const hearthB = ['Bb', 'F/A', 'Gm', 'C', 'Dm', 'Am', 'Bb', 'C7'];
const fireB = 'D5/2 F5/2 | C5/2 A4/2 | Bb4/1 D5/1 G5/2 | E5/4 | F5/1 A5/1 D5/2 | C5/2 E5/2 | D5/1 Bb4/1 F4/2 | G4/2 Bb4/2';
const fireHarp: Part = { k: 'arp', inst: 'harp', lo: M('F3'), step: 0.5, shape: [0, 2, 4, 2, 1, 3, 4, 3], vel: 0.3 };
const firePizz: Part = { k: 'bass', inst: 'pizz', lo: M('E2'), rh: [[0, 1, 'r'], [2, 1, '5']], vel: 0.42 };

const hearth: Cue = {
  id: 'hearth',
  bpm: 84,
  bpb: 4,
  gain: 1.0,
  rest: [20, 40],
  form: ['A1', 'B', 'A2'],
  sections: {
    A1: { bars: 8, chords: hearthA, parts: [{ k: 'line', inst: 'reed', notes: fireA, vel: 0.56 }, fireHarp, firePizz] },
    B: {
      bars: 8,
      chords: hearthB,
      parts: [{ k: 'line', inst: 'flute', notes: fireB, vel: 0.5 }, fireHarp, firePizz, { k: 'pad', inst: 'str', lo: M('F3'), hi: M('A4'), n: 3, vel: 0.2 }],
    },
    A2: {
      bars: 8,
      chords: hearthA,
      dyn: [1, 0.75],
      parts: [
        { k: 'line', inst: 'str', notes: fireA, vel: 0.46 },
        { k: 'counter', inst: 'reed', of: fireA, lo: M('G4'), hi: M('G5'), step: 2, vel: 0.34 },
        fireHarp,
        firePizz,
      ],
    },
  },
};

/* =================================================================== COMBAT
 * "Steel at Dawn" — D minor, 3+3+2 string ostinato, horns, taiko. Layers by intensity. */
const battleA = ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Gm', 'A'];
const fightA = 'D4/1.5 A4/.5 A4/1 G4/.5 F4/.5 | E4/1 F4/1 D4/2 | D4/1.5 Bb4/.5 Bb4/1 A4/.5 G4/.5 | G4/1 A4/1 C5/2 | D5/1.5 A4/.5 A4/1 F4/1 | G4/1 A4/1 D4/2 | Bb4/1.5 A4/.5 G4/1 D5/1 | C#5/2 E5/2';
const battleB = ['Bb', 'F', 'Gm', 'Dm', 'Bb', 'C', 'A', 'A'];
const fightB = 'F5/2 D5/2 | C5/2 A4/2 | Bb4/1 D5/1 G5/2 | F5/4 | F5/1 G5/1 A5/1 Bb5/1 | C6/2 G5/2 | A5/2 E5/2 | C#6/4';
const ostinato332: Part = {
  k: 'bass',
  inst: 'spicc',
  lo: M('D2'),
  rh: [[0, 0.5, 'r', 1], [0.5, 0.5, 'r', 0.55], [1, 0.5, '8', 0.7], [1.5, 0.5, 'r', 0.9], [2, 0.5, 'r', 0.55], [2.5, 0.5, '8', 0.7], [3, 0.5, 'r', 0.95], [3.5, 0.5, '5', 0.65]],
  vel: 0.62,
};
const combatPerc: Part[] = [
  { k: 'hit', inst: 'taiko', pat: 'X--x--X-X--x-x--', step: 0.25, vel: 0.72, minI: 0.3 },
  { k: 'hit', inst: 'timp', pat: 'X---x---X---x-xx', step: 0.25, pitch: 'r', lo: M('D2'), vel: 0.52 },
  { k: 'hit', inst: 'snare', pat: '--x---x---x---xx', step: 0.25, vel: 0.36, minI: 0.65 },
  { k: 'arp', inst: 'spicc', lo: M('D4'), step: 0.25, shape: [0, 1, 2, 1], vel: 0.26, minI: 0.5 },
];

const combat: Cue = {
  id: 'combat',
  bpm: 138,
  bpb: 4,
  gain: 0.67,
  form: ['intro', 'A', 'B', 'A2', 'B'],
  loopTo: 1,
  sections: {
    intro: {
      bars: 2,
      chords: ['Dm', 'Dm'],
      parts: [
        ostinato332,
        { k: 'roll', inst: 'timp', beat: 4, len: 4, lo: M('D2'), vel: 0.6, only: [-1] },
        { k: 'hit', inst: 'taiko', pat: 'X', step: 4, vel: 0.8, only: [0] },
        { k: 'pad', inst: 'str', lo: M('D3'), hi: M('F4'), n: 3, vel: 0.3 },
        { k: 'swell', inst: 'swell', vel: 0.6, only: [-1] },
      ],
    },
    A: {
      bars: 8,
      chords: battleA,
      parts: [
        { k: 'line', inst: 'hornf', notes: fightA, vel: 0.74, minI: 0.25 },
        { k: 'line', inst: 'str', notes: fightA, oct: 1, vel: 0.5, maxI: 0.25 },
        { k: 'line', inst: 'lowbrass', notes: fightA, oct: -1, vel: 0.48, minI: 0.6 },
        { k: 'pad', inst: 'str', lo: M('D3'), hi: M('A4'), n: 4, vel: 0.34 },
        { k: 'pad', inst: 'choir', lo: M('A3'), hi: M('D5'), n: 3, vel: 0.32, minI: 0.75 },
        { k: 'hit', inst: 'crash', pat: 'X', step: 4, vel: 0.55, only: [0] },
        ostinato332,
        ...combatPerc,
      ],
    },
    A2: {
      bars: 8,
      chords: battleA,
      parts: [
        { k: 'line', inst: 'str', notes: fightA, oct: 1, vel: 0.62 },
        { k: 'line', inst: 'hornf', notes: fightA, vel: 0.62, minI: 0.25 },
        { k: 'line', inst: 'lowbrass', notes: fightA, oct: -1, vel: 0.46, minI: 0.55 },
        { k: 'pad', inst: 'choir', lo: M('A3'), hi: M('D5'), n: 3, vel: 0.3, minI: 0.7 },
        { k: 'pad', inst: 'str', lo: M('D3'), hi: M('A4'), n: 3, vel: 0.3 },
        ostinato332,
        ...combatPerc,
      ],
    },
    B: {
      bars: 8,
      chords: battleB,
      parts: [
        { k: 'line', inst: 'str', notes: fightB, vel: 0.74 },
        { k: 'counter', inst: 'hornf', of: fightB, lo: M('F3'), hi: M('E4'), step: 2, vel: 0.5, minI: 0.3 },
        { k: 'line', inst: 'choir', notes: fightB, oct: -1, vel: 0.32, minI: 0.65 },
        { k: 'pad', inst: 'str', lo: M('D3'), hi: M('A4'), n: 3, vel: 0.3 },
        { k: 'bass', inst: 'lowbrass', lo: M('D2'), rh: [[0, 2, 'r'], [2, 2, 'r']], vel: 0.4, minI: 0.45 },
        { k: 'hit', inst: 'crash', pat: 'X', step: 4, vel: 0.5, only: [0] },
        { k: 'swell', inst: 'swell', vel: 0.55, only: [-1] },
        ostinato332,
        ...combatPerc,
      ],
    },
  },
};

/* ===================================================================== BOSS
 * "The Iron Oath" — E minor, low brass and chanting choir, Neapolitan F in the B section. */
const bossA = ['Em', 'Em', 'C', 'B', 'Em', 'Em', 'Am', 'B7'];
const oathA = 'E3/2 G3/1 F#3/1 | E3/2 B2/2 | C3/1.5 E3/.5 G3/1 B3/1 | B3/2 F#3/2 | E4/2 G4/1 F#4/1 | E4/1 D4/1 B3/2 | C4/1 E4/1 A4/1 G4/1 | F#4/2 D#4/2';
const bossB = ['C', 'G', 'Am', 'Em', 'F', 'C', 'B', 'B'];
const oathB = 'E5/4 | D5/4 | C5/4 | B4/4 | A4/2 C5/2 | E5/2 G5/2 | F#5/4 | D#5/4';
const bossOst: Part = {
  k: 'bass',
  inst: 'spicc',
  lo: M('E2'),
  rh: [[0, 0.5, 'r', 1], [0.5, 0.5, 'r', 0.6], [1, 0.5, 'r', 0.75], [1.5, 0.5, '8', 0.6], [2, 0.5, 'r', 0.9], [2.5, 0.5, 'r', 0.6], [3, 0.5, '5', 0.8], [3.5, 0.5, '8', 0.65]],
  vel: 0.6,
};
const bossPerc: Part[] = [
  { k: 'hit', inst: 'taiko', pat: 'X-X---X-X-X-X---', step: 0.25, vel: 0.8 },
  { k: 'hit', inst: 'timp', pat: 'X-------X---x---', step: 0.25, pitch: 'r', lo: M('D2'), vel: 0.56 },
  { k: 'hit', inst: 'snare', pat: '----X-------X-xx', step: 0.25, vel: 0.36, minI: 0.55 },
  { k: 'arp', inst: 'spicc', lo: M('E4'), step: 0.25, shape: [0, 1, 0, 2], vel: 0.24, minI: 0.4 },
];

const boss: Cue = {
  id: 'boss',
  bpm: 120,
  bpb: 4,
  gain: 0.7,
  form: ['intro', 'A', 'B', 'A', 'B'],
  loopTo: 1,
  sections: {
    intro: {
      bars: 2,
      chords: ['Em', 'Em'],
      parts: [
        { k: 'hit', inst: 'taiko', pat: 'X---X---', step: 0.5, vel: 0.8 },
        { k: 'roll', inst: 'timp', beat: 4, len: 4, lo: M('D2'), vel: 0.65, only: [-1] },
        { k: 'pad', inst: 'lowbrass', lo: M('E2'), hi: M('B3'), n: 3, vel: 0.4 },
        { k: 'swell', inst: 'swell', vel: 0.7, only: [-1] },
      ],
    },
    A: {
      bars: 8,
      chords: bossA,
      parts: [
        { k: 'line', inst: 'lowbrass', notes: oathA, vel: 0.78 },
        { k: 'line', inst: 'hornf', notes: oathA, oct: 1, vel: 0.56, minI: 0.45 },
        { k: 'pad', inst: 'choir', lo: M('E3'), hi: M('G4'), n: 3, vel: 0.4 },
        { k: 'pad', inst: 'str', lo: M('B2'), hi: M('E4'), n: 3, vel: 0.3 },
        { k: 'hit', inst: 'crash', pat: 'X', step: 4, vel: 0.6, only: [0] },
        bossOst,
        ...bossPerc,
      ],
    },
    B: {
      bars: 8,
      chords: bossB,
      parts: [
        { k: 'line', inst: 'choir', notes: oathB, vel: 0.62 },
        { k: 'line', inst: 'str', notes: oathB, vel: 0.6 },
        { k: 'counter', inst: 'hornf', of: oathB, lo: M('E3'), hi: M('E4'), step: 2, vel: 0.48 },
        { k: 'bass', inst: 'lowbrass', lo: M('E1'), rh: [[0, 4, 'r']], vel: 0.5 },
        { k: 'hit', inst: 'crash', pat: 'X', step: 4, vel: 0.55, only: [0, 4] },
        { k: 'swell', inst: 'swell', vel: 0.55, only: [-1] },
        bossOst,
        ...bossPerc,
      ],
    },
  },
};

export const CUES: Record<CueId, Cue> = { meadow, town, night, fen, coast, peaks, desert, deep, hearth, combat, boss };

/** Instruments a cue uses (so they can be rendered before it plays) */
export function cueInstruments(c: Cue): InstId[] {
  const s = new Set<InstId>();
  for (const sec of Object.values(c.sections)) for (const p of sec.parts) s.add(p.inst);
  return [...s];
}
