/** Test harness: render cues offline (levels / WAV) for checking the score. */
import { Conductor } from '../src/game/music/conductor';
import type { CueId } from '../src/game/music/score';

function wav(buf: AudioBuffer): string {
  const n = buf.length;
  const ch = buf.numberOfChannels;
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true);
  out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { out.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 32767, true); o += 2; }
  const bytes = new Uint8Array(out.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function renderCue(cue: CueId, secs: number, intensity = 0.6, withWav = true, lite = false) {
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, Math.floor(sr * secs), sr);
  const t0 = performance.now();
  const c = new Conductor(ctx, ctx.destination, { worker: false, lite });
  c.tick(0.01, 0);
  c.bank.renderAll();
  const tRender = performance.now() - t0;
  c.setState(cue, intensity);
  c.force(cue, 0);
  let maxV = 0, sumV = 0, nV = 0;
  for (let t = 0; t < secs; t += 0.1) { c.tick(0.1, t); if (t > 1) { const v = c.liveVoices(t); maxV = Math.max(maxV, v); sumV += v; nV++; } }
  const t1 = performance.now();
  const buf = await ctx.startRendering();
  const tMix = performance.now() - t1;
  let pk = 0, sum = 0;
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  for (let i = 0; i < buf.length; i++) { pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); sum += L[i] * L[i]; }
  const rms = Math.sqrt(sum / buf.length);
  return { cue, maxV, avgV: sumV / nV, peak: pk, rmsDb: 20 * Math.log10(rms), tRender, tMix, wav: withWav ? wav(buf) : '' };
}

let live: { ctx: AudioContext; c: Conductor; raf: number } | null = null;
function play(cue: CueId | null, intensity: number) {
  if (!live) {
    const ctx = new AudioContext();
    const c = new Conductor(ctx, ctx.destination, {});
    let last = performance.now();
    const loop = () => { const n = performance.now(); c.tick((n - last) / 1000); last = n; live!.raf = requestAnimationFrame(loop); };
    live = { ctx, c, raf: requestAnimationFrame(loop) };
  }
  live.ctx.resume();
  live.c.force(cue);
  live.c.setState(cue, intensity);
}

(window as unknown as Record<string, unknown>).renderCue = renderCue;
(window as unknown as Record<string, unknown>).playCue = play;
document.body.dataset.ready = '1';

import { renderSample, INSTRUMENTS, type InstId } from '../src/game/music/instruments';
/** Estimate the pitch of each rendered root (autocorrelation) vs what the bank believes */
function tuning(id: InstId) {
  const sr = 32000;
  const out: string[] = [];
  for (const root of INSTRUMENTS[id].roots) {
    const { data, hz } = renderSample(id, root, sr, 3);
    const s0 = Math.floor(0.25 * sr), N = 4096;
    const seg = data.subarray(s0, s0 + N);
    let best = 0, bl = 0;
    const minL = Math.floor(sr / 2000), maxL = Math.floor(sr / 25);
    const ac = (l: number) => { let s = 0; for (let i = 0; i < N - maxL; i++) s += seg[i] * seg[i + l]; return s; };
    const vals: number[] = [];
    for (let l = minL; l <= maxL; l++) vals[l] = ac(l);
    // first strong peak
    const mx = Math.max(...vals.filter((v) => v !== undefined));
    for (let l = minL + 1; l < maxL; l++) if (vals[l] > 0.8 * mx && vals[l] >= vals[l - 1] && vals[l] >= vals[l + 1]) { best = l; break; }
    // parabolic refine
    if (best) { const a = vals[best - 1], b = vals[best], c = vals[best + 1]; bl = best + (0.5 * (a - c)) / (a - 2 * b + c); }
    const est = bl ? sr / bl : 0;
    const cents = est && hz ? 1200 * Math.log2(est / hz) : NaN;
    out.push(`${root}:${cents.toFixed(0)}c`);
  }
  return id + ' ' + out.join(' ');
}
(window as unknown as Record<string, unknown>).tuning = tuning;
