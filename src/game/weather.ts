// Weather that rolls across the kingdom (clear, cloudy, rain, thunderstorms; snow on the cold
// heights, dust in the dry south) and the temperature Wren feels in each land.
import * as THREE from 'three';

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm';
export type Precip = 'none' | 'rain' | 'snow' | 'dust';

/** How the weather reads in a place (rain turns to snow up high, to dust in the desert). */
export function precipFor(kind: WeatherKind, biome: string, h: number): Precip {
  if (kind === 'clear' || kind === 'cloudy') return biome === 'desert' && kind === 'cloudy' ? 'dust' : 'none';
  if (biome === 'snow' || biome === 'peak' || h > 40) return 'snow';
  if (biome === 'desert' || biome === 'canyon') return 'dust';
  return 'rain';
}

/** -2 freezing, -1 cold, 0 comfortable, 1 hot, 2 scorching. */
export function temperatureAt(biome: string, h: number, time: 'day' | 'sunset' | 'starlight', precip: Precip): number {
  let t = 0;
  if (biome === 'snow') t = -2;
  else if (biome === 'peak' || h > 46) t = -1;
  if (h > 62) t -= 1;
  if (biome === 'desert') t = time === 'starlight' ? -1 : 2;
  else if (biome === 'canyon') t = time === 'day' ? 1 : 0;
  if (time === 'starlight' && biome === 'highland') t -= 1;
  if (precip === 'snow') t -= 1;
  if (precip === 'rain' && t > 0) t -= 1;
  return Math.max(-2, Math.min(2, t));
}

const KINDS: Array<[WeatherKind, number, number]> = [
  // kind, weight, minutes it tends to last
  ['clear', 0.42, 3.5],
  ['cloudy', 0.24, 2.5],
  ['rain', 0.22, 2.5],
  ['storm', 0.12, 2],
];

export class Weather {
  kind: WeatherKind = 'clear';
  private timer = 150;
  /** Smoothed 0..1 values the renderer and gameplay read */
  overcast = 0;
  wet = 0;
  storm = 0;
  private forced = false;

  update(dt: number): void {
    this.timer -= dt;
    if (this.timer <= 0 && !this.forced) this.roll();
    const wantOver = this.kind === 'clear' ? 0 : this.kind === 'cloudy' ? 0.45 : this.kind === 'rain' ? 0.75 : 1;
    const wantWet = this.kind === 'rain' ? 0.85 : this.kind === 'storm' ? 1 : 0;
    const k = Math.min(1, dt * 0.25);
    this.overcast += (wantOver - this.overcast) * k;
    // rain starts a bit after the clouds come in and things stay wet for a while after
    this.wet += (wantWet - this.wet) * Math.min(1, dt * (wantWet > this.wet ? 0.18 : 0.06));
    this.storm += ((this.kind === 'storm' ? 1 : 0) - this.storm) * k;
  }

  private roll(): void {
    const r = Math.random();
    let acc = 0;
    for (const [kind, w, minutes] of KINDS) {
      acc += w;
      if (r < acc) {
        // never jump straight from clear to a storm
        this.kind = kind === 'storm' && this.kind === 'clear' ? 'rain' : kind;
        this.timer = minutes * 60 * (0.7 + Math.random() * 0.6);
        return;
      }
    }
  }

  /** For tests / debugging: hold one kind of weather. */
  force(kind: WeatherKind | null): void {
    this.forced = !!kind;
    if (kind) this.kind = kind;
  }
}

/* ---------------- Falling rain / snow / blowing dust around the camera ---------------- */
const COUNT = 2600;
const BOX = 34;
const HEIGHT = 22;

export class PrecipFx {
  readonly mesh: THREE.LineSegments;
  private uniforms = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uAmount: { value: 0 },
    uMode: { value: 0 }, // 0 rain, 1 snow, 2 dust
    uColor: { value: new THREE.Color('#c8d8ea') },
  };

  constructor() {
    const pos = new Float32Array(COUNT * 2 * 3);
    const seed = new Float32Array(COUNT * 2 * 4);
    for (let i = 0; i < COUNT; i++) {
      const sx = Math.random(), sy = Math.random(), sz = Math.random(), r = Math.random();
      for (let e = 0; e < 2; e++) {
        const k = (i * 2 + e);
        pos.set([0, e, 0], k * 3);
        seed.set([sx, sy, sz, r], k * 4);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec4 seed;
        uniform float uTime, uAmount, uMode;
        uniform vec3 uCenter;
        varying float vA;
        void main() {
          float B = ${BOX.toFixed(1)}, H = ${HEIGHT.toFixed(1)};
          float speed = uMode < 0.5 ? 17.0 : uMode < 1.5 ? 1.6 : 0.6;
          vec3 p;
          p.x = mod(seed.x * B - uCenter.x, B);
          p.z = mod(seed.z * B - uCenter.z, B);
          p.x = uCenter.x + p.x - B * 0.5;
          p.z = uCenter.z + p.z - B * 0.5;
          p.y = uCenter.y - 6.0 + mod(seed.y * H - uTime * speed * (0.8 + seed.w * 0.4) - uCenter.y, H);
          if (uMode > 0.5) {
            float t = uTime * (uMode < 1.5 ? 0.9 : 2.6) + seed.w * 30.0;
            p.x += sin(t + seed.y * 9.0) * (uMode < 1.5 ? 0.6 : 3.0) + (uMode > 1.5 ? mod(uTime * 6.0 + seed.x * 40.0, 40.0) - 20.0 : 0.0);
            p.z += cos(t * 0.8 + seed.x * 7.0) * 0.6;
          }
          // streak length: rain is a slanted line, snow/dust a tiny dash
          float len = uMode < 0.5 ? 0.75 : 0.06;
          p += vec3(0.12, 1.0, 0.05) * position.y * len;
          vA = step(seed.w, uAmount) * (uMode < 0.5 ? 0.55 : 0.9) * (0.4 + 0.6 * position.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vA;
        void main() {
          if (vA < 0.01) discard;
          gl_FragColor = vec4(uColor, vA);
        }`,
    });
    this.mesh = new THREE.LineSegments(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  update(dt: number, cam: THREE.Vector3, precip: Precip, amount: number): void {
    this.uniforms.uTime.value += dt;
    this.uniforms.uCenter.value.copy(cam);
    this.uniforms.uAmount.value = amount;
    this.uniforms.uMode.value = precip === 'rain' ? 0 : precip === 'snow' ? 1 : 2;
    this.uniforms.uColor.value.set(precip === 'rain' ? '#c8d8ea' : precip === 'snow' ? '#ffffff' : '#d8b880');
    this.mesh.visible = precip !== 'none' && amount > 0.02;
  }
}
