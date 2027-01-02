import * as THREE from "three";

export interface Burst { at: THREE.Vector3; n: number; color: string | string[]; speed?: number; up?: number; life?: number; size?: number; grav?: number; drag?: number; spread?: number; flat?: boolean; /** star 会闪，glow 软光，dust 是不发光的烟 */ kind?: "star" | "glow" | "dust"; aim?: THREE.Vector3 }
/** 一池粒子：一次画完，不逐个建物体 */
class Pool {
  readonly o: THREE.Points; private p: Float32Array; private c: Float32Array; private s: Float32Array; private v: Float32Array; private k: Float32Array; private i = 0; live = 0;
  constructor(readonly max: number, tex: THREE.Texture, add: boolean, scale: { value: number }) {
    const g = new THREE.BufferGeometry(); this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.s = new Float32Array(max); this.v = new Float32Array(max * 3); this.k = new Float32Array(max * 6);
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); g.setAttribute("tint", new THREE.BufferAttribute(this.c, 4)); g.setAttribute("size", new THREE.BufferAttribute(this.s, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { t: { value: tex }, h: scale }, vertexShader: "attribute vec4 tint;attribute float size;varying vec4 k;uniform float h;void main(){k=tint;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=size*h/-p.z;}", fragmentShader: "varying vec4 k;uniform sampler2D t;void main(){vec4 q=texture2D(t,gl_PointCoord);gl_FragColor=vec4(k.rgb,k.a*q.a);if(gl_FragColor.a<.004)discard;\n#include <colorspace_fragment>\n}" });
    this.o = new THREE.Points(g, m); this.o.frustumCulled = false; this.o.renderOrder = 6; this.o.visible = false;
  }
  add(b: Burst, n: number) {
    const cs = (Array.isArray(b.color) ? b.color : [b.color]).map(x => new THREE.Color(x)), R = Math.random;
    for (let q = 0; q < n; q++) {
      const i = this.i = (this.i + 1) % this.max, a = R() * 6.283, e = b.flat ? 0 : Math.acos(1 - R()), sp = (b.speed ?? 2) * (.45 + R() * .75), c = cs[q % cs.length], r = (b.spread ?? .1) * Math.sqrt(R());
      this.p.set([b.at.x + Math.cos(a) * r, b.at.y + (b.flat ? 0 : (R() - .3) * r), b.at.z + Math.sin(a) * r], i * 3);
      const d = b.aim ? [b.aim.x + (R() - .5) * sp, b.aim.y + (R() - .5) * sp, b.aim.z + (R() - .5) * sp] : [Math.cos(a) * Math.sin(b.flat ? 1.57 : e) * sp, (b.flat ? .1 : Math.cos(e)) * sp + (b.up ?? 0), Math.sin(a) * Math.sin(b.flat ? 1.57 : e) * sp]; this.v.set(d, i * 3);
      const life = (b.life ?? .7) * (.6 + R() * .6); this.k.set([life, life, b.grav ?? 4, b.drag ?? 1.5, (b.size ?? .16) * (.6 + R() * .8), b.kind === "dust" ? 1 : 0], i * 6); this.c.set([c.r, c.g, c.b, 1], i * 4);
    }
    this.o.visible = true; this.live = Math.max(this.live, 1);
  }
  step(dt: number) {
    if (!this.live) return; let live = 0;
    for (let i = 0; i < this.max; i++) {
      const q = i * 6, j = i * 3; if (this.k[q] <= 0) { this.s[i] = 0; continue; } live++; const t = this.k[q] -= dt, f = Math.max(0, t / this.k[q + 1]), d = Math.exp(-this.k[q + 3] * dt);
      this.v[j] *= d; this.v[j + 2] *= d; this.v[j + 1] = this.v[j + 1] * d - this.k[q + 2] * dt; this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt;
      const dust = this.k[q + 5]; this.s[i] = this.k[q + 4] * (dust ? 1.6 - f * .9 : Math.min(1, f * 2.2) * Math.min(1, .15 + (1 - f) * 5)); this.c[i * 4 + 3] = dust ? f * .55 : Math.min(1, f * 1.8);
    }
    this.live = live; this.o.visible = live > 0; for (const a of ["position", "tint", "size"]) this.o.geometry.attributes[a].needsUpdate = true;
  }
}
export class Sparks {
  readonly group = new THREE.Group(); readonly scale = { value: 800 }; /** 省电时少放一些 */ rate = 1; private pools: Record<"star" | "glow" | "dust", Pool>;
  constructor(star: THREE.Texture, glow: THREE.Texture, puff: THREE.Texture) { this.pools = { star: new Pool(420, star, true, this.scale), glow: new Pool(420, glow, true, this.scale), dust: new Pool(220, puff, false, this.scale) }; for (const p of Object.values(this.pools)) this.group.add(p.o); }
  burst(b: Burst) { this.pools[b.kind ?? "star"].add(b, Math.max(1, Math.round(b.n * this.rate))); }
  get busy() { return Object.values(this.pools).some(p => p.live); }
  step(dt: number) { for (const p of Object.values(this.pools)) p.step(Math.min(dt, .05)); }
}

export type Ease = (t: number) => number;
export const ease = { line: (t: number) => t, out: (t: number) => 1 - (1 - t) ** 3, in: (t: number) => t ** 3, both: (t: number) => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, back: (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, soft: (t: number) => t * t * (3 - 2 * t), spring: (t: number) => t >= 1 ? 1 : 1 - Math.exp(-6.5 * t) * Math.cos(t * 15) };
/** 所有动作走同一只表：能整体加快，也能一下子演完 */
export class Clock {
  private list: { t: number; ms: number; f: (k: number) => void; e: Ease; done: () => void }[] = []; rate = 1; skip = false; now = 0;
  tw(ms: number, f: (k: number) => void, e: Ease = ease.soft): Promise<void> { if (this.skip) { f(1); return Promise.resolve(); } f(e(0)); return new Promise(done => this.list.push({ t: 0, ms, f, e, done })); }
  wait(ms: number) { return this.tw(ms, () => {}); }
  step(ms: number) { this.now += ms; if (!this.list.length) return; const old = this.list; this.list = []; const keep: typeof old = []; for (const q of old) { q.t += ms * this.rate; const k = this.skip ? 1 : Math.min(1, q.t / q.ms); q.f(k === 1 ? 1 : q.e(k)); if (k < 1) keep.push(q); else q.done(); } this.list = [...keep, ...this.list]; }
  flush() { this.skip = true; this.step(0); this.skip = false; }
  get busy() { return this.list.length > 0; }
}
