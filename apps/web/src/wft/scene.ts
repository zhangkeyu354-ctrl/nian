import * as THREE from "three";
import { cloudTexture, glowTexture, LOOKS, ringTexture, skyDome, starTexture, type Look } from "./look.ts";
import { loadModels } from "./models.ts";

export const TALL = 1.2, LAYER = TALL, DECK = .82 * TALL, GROUND = .05;
export interface Piece { id: number; tint: number; s: number; l: number }
export interface Layout { n: number; spaces: { t: number[] }[]; pieces: Piece[]; keep: number }
type Obj = THREE.Object3D;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** 立体牌桌。只管把局面画出来和演动作，不管规则。 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  readonly world = new THREE.Group(); spots: THREE.Vector3[] = []; towers = new Map<number, THREE.Group>(); wizards = new Map<number, THREE.Group>(); keep!: THREE.Group;
  private geo!: Record<string, THREE.BufferGeometry>; private tex: Record<string, THREE.Texture> = {}; private mats: Record<string, THREE.Material> = {};
  private clouds: { o: THREE.Sprite; v: number; y: number }[] = []; private lids: { o: Obj; at: number }[] = []; private sets = new THREE.Group(); private t0 = performance.now(); private raf = 0; look: Look;
  glowT = glowTexture(); starT = starTexture(); ringT = ringTexture(); private sun!: THREE.DirectionalLight;
  constructor(readonly canvas: HTMLCanvasElement, look: keyof typeof LOOKS, readonly base: string) {
    this.look = LOOKS[look]; const l = this.look;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.toneMapping = l.ink ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = l.exposure;
    this.scene.add(skyDome(l), this.world); this.scene.fog = new THREE.Fog(l.fog, l.near, l.far); this.world.add(this.sets);
    this.scene.add(new THREE.HemisphereLight(l.fill, l.ground, l.fillPower)); const sun = this.sun = new THREE.DirectionalLight(l.sun, l.sunPower); sun.position.set(...l.sunFrom).multiplyScalar(1.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -11; c.right = c.top = 11; c.near = 4; c.far = 46; sun.shadow.radius = 4; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; this.scene.add(sun, sun.target);
  }
  async load() {
    this.geo = await loadModels(this.base + "models.bin"); const tl = new THREE.TextureLoader();
    await Promise.all(Object.keys(this.geo).map(async k => { const t = await tl.loadAsync(this.base + k + ".webp"); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.tex[k] = t; this.mats[k] = this.look.ink ? this.toon(t) : new THREE.MeshStandardMaterial({ map: t, roughness: .78, metalness: 0, color: this.look.tint }); }));
  }
  private toon(map: THREE.Texture) { const g = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]), 3, 1); g.needsUpdate = true; g.minFilter = g.magFilter = THREE.NearestFilter; return new THREE.MeshToonMaterial({ map, gradientMap: g }); }
  private hull?: THREE.ShaderMaterial;
  mesh(name: string, shadow = true) {
    const o = new THREE.Mesh(this.geo[name], this.mats[name]); o.castShadow = shadow; o.receiveShadow = true;
    if (this.look.ink) { this.hull ??= new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { c: { value: new THREE.Color(this.look.ink) } }, vertexShader: "void main(){vec4 p=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);p.xyz+=n*.022;p.z-=.02;gl_Position=projectionMatrix*p;}", fragmentShader: "uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}" }); o.add(new THREE.Mesh(this.geo[name], this.hull)); }
    return o;
  }
  sprite(t: THREE.Texture, color: string, size: number, o = 1, add = true) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color, opacity: o, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !add })); s.scale.setScalar(size); return s; }
  /** 一座塔：模型、会转的眼珠、窗里的光 */
  tower(i: number) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.scale.y = TALL; body.add(this.mesh("t" + i)); g.userData.body = body; const eyes: Obj[] = [];
    for (const s of [-1, 1]) {
      const a = s * .36, e = new THREE.Group(); e.position.set(Math.sin(a) * .962, .548, Math.cos(a) * .962); e.rotation.y = a;
      const ball = new THREE.Mesh(new THREE.CircleGeometry(.058, 20).scale(.92, 1.25, 1), new THREE.MeshBasicMaterial({ color: "#2b1a1d" })); ball.position.z = .006; const shine = new THREE.Mesh(new THREE.CircleGeometry(.018, 10), new THREE.MeshBasicMaterial({ color: "#fff" })); shine.position.set(.02, .032, .004); ball.add(shine); e.add(ball);
      if (this.look.glow) { const q = this.sprite(this.glowT, "#ffb648", 1.0, .62 * this.look.glow); q.position.z = .08; e.add(q); } body.add(e); eyes.push(ball); this.lids.push({ o: ball, at: 1000 + Math.random() * 5000 });
    }
    g.userData.eyes = eyes; return g;
  }
  wizard(tint: number) { const g = new THREE.Group(), m = this.mesh("w" + tint); m.scale.setScalar(1.16); g.add(m); g.userData.body = m; return g; }
  /** 围成一圈的落脚点：竖屏拉高，横屏拉宽，每格间距一样 */
  place(n: number, aspect: number) {
    const k = Math.max(.72, Math.min(1.5, aspect)), b = k < 1 ? 1 + (1 - k) * 1.9 : 1, a = k < 1 ? 1 : 1 + (k - 1) * .62, pts: THREE.Vector3[] = [], m = 720; let len = 0; const acc = [0]; const at = (t: number) => { const c = Math.cos(t), s = Math.sin(t), p = .82; return V(-Math.sign(s) * Math.abs(s) ** p * a, 0, Math.sign(c) * Math.abs(c) ** p * b); };
    for (let i = 1; i <= m; i++) acc.push(len += at(i / m * 2 * Math.PI).distanceTo(at((i - 1) / m * 2 * Math.PI)));
    const R = n * 2.42 / len; for (let i = 0; i < n; i++) { const want = (i / n) * len; let j = acc.findIndex(x => x >= want); if (j < 0) j = m; pts.push(at(j / m * 2 * Math.PI).multiplyScalar(R)); }
    this.spots = pts; this.sets.clear(); const sh = new Set([0, 4, 8, 12]);
    pts.forEach((p, i) => { const o = this.mesh(sh.has(i) ? "isles" : "isle"); o.position.copy(p); this.sets.add(o); const q = pts[(i + 1) % n], d = q.clone().sub(p), br = this.mesh("bridge"); br.position.copy(p).add(q).multiplyScalar(.5); br.rotation.y = -Math.atan2(d.z, d.x); br.scale.set(d.length() - 1.96, 1, 1); this.sets.add(br); });
    const mid = this.mesh("center"); mid.position.y = -1.15; mid.scale.set(Math.min(1.1, .42 * R * a), .9, Math.min(1.35, .42 * R * b)); this.sets.add(mid); this.extent = { x: R * a + 1.15, z: R * b + 1.15 }; this.weather();
  }
  extent = { x: 7, z: 7 };
  private weather() {
    for (const c of this.clouds) this.world.remove(c.o); this.clouds = []; const l = this.look, tx = [1, 2, 3, 4].map(cloudTexture), { x, z } = this.extent; let s = 5; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = .15 + r() * 1.25, low = i % 3 > 0, o = this.sprite(tx[i % 4], low ? l.cloudLow : l.cloud, 7 + r() * 7, (.34 + r() * .4) * l.mist, false); const y = -3.2 - r() * 4 - (low ? 1.6 : 0); o.position.set(Math.cos(a) * d * (x + 5), y, Math.sin(a) * d * (z + 5)); o.renderOrder = -2; this.world.add(o); this.clouds.push({ o, v: .05 + r() * .12, y }); }
    if (l.stars) for (let i = 0; i < 90; i++) { const o = this.sprite(this.starT, i % 5 ? "#dfe6ff" : "#ffe3a8", .12 + r() ** 3 * .5, .35 + r() * .6); o.position.set((r() - .5) * 36, -9 - r() * 3, (r() - .5) * 44); o.renderOrder = -3; this.world.add(o); this.clouds.push({ o, v: 0, y: 0 }); }
  }
  /** 一格上站几个人时各站哪里 */
  seat(k: number, n: number) { if (n === 1) return V(0, 0, .12); const q = n === 2 ? .3 : n === 3 ? .38 : .5, a = Math.PI / 2 + (n === 2 ? 0 : n % 2 ? 0 : Math.PI / n) + k * 2 * Math.PI / n + (n === 2 ? Math.PI / 2 : 0); return V(Math.cos(a) * q, 0, Math.sin(a) * q * .92); }
  height(s: number, l: number) { return l ? GROUND + (l - 1) * LAYER + DECK : GROUND; }
  set(b: Layout) {
    for (const g of [...this.towers.values(), ...this.wizards.values()]) this.world.remove(g); this.towers.clear(); this.wizards.clear(); this.lids = []; if (this.keep) this.world.remove(this.keep);
    b.spaces.forEach((x, s) => x.t.forEach((t, i) => { const g = this.tower(t); g.position.copy(this.spots[s]).setY(GROUND + i * LAYER); g.rotation.y = this.face(s); this.world.add(g); this.towers.set(t, g); }));
    const by = new Map<string, Piece[]>(); for (const p of b.pieces) { const k = p.s + ":" + p.l; by.set(k, [...by.get(k) ?? [], p]); }
    for (const list of by.values()) list.forEach((p, i) => { const g = this.wizard(p.tint); g.position.copy(this.spots[p.s]).add(this.seat(i, list.length)).setY(this.height(p.s, p.l)); g.rotation.y = this.face(p.s) * .6 + (i % 3 - 1) * .25; this.world.add(g); this.wizards.set(p.id, g); });
    const k = this.keep = new THREE.Group(); k.add(this.mesh("keep")); if (this.look.glow) { const q = this.sprite(this.glowT, "#ffb14a", 2.4, .8 * this.look.glow); q.position.set(0, .45, .75); k.add(q); } k.position.copy(this.spots[b.keep]).setY(this.height(b.keep, b.spaces[b.keep].t.length)); k.rotation.y = this.face(b.keep) * .6; this.world.add(k);
  }
  private face(s: number) { const p = this.spots[s]; return -p.x / this.extent.x * .42; }
  size(w: number, h: number, pad = { top: 0, bottom: 0 }, dpr = Math.min(2, devicePixelRatio)) {
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); const c = this.camera; c.aspect = w / h; const free = h - pad.top - pad.bottom, e = this.extent, up = 46 * Math.PI / 180;
    // 找到刚好装下整圈（含叠高的塔）的距离
    c.setViewOffset(w, h, 0, (pad.bottom - pad.top) / 2, w, h); let lo = 12, hi = 90; for (let i = 0; i < 18; i++) { const d = (lo + hi) / 2, at = V(0, .7, .25); c.position.set(0, Math.sin(up) * d, Math.cos(up) * d).add(at); c.lookAt(at); c.updateMatrixWorld(); c.updateProjectionMatrix(); let ok = true; c.clearViewOffset(); for (const [x, y, z] of [[-e.x, 0, 0], [e.x, 0, 0], [-e.x * .9, 1, e.z * .5], [e.x * .9, 1, e.z * .5], [-e.x * .6, 3.1, -e.z], [e.x * .6, 3.1, -e.z], [0, -.5, e.z]]) { const p = V(x, y, z).project(c); if (Math.abs(p.x) > .985 || Math.abs(p.y) > free / h) ok = false; } if (ok) hi = d; else lo = d; }
    c.setViewOffset(w, h, 0, (pad.bottom - pad.top) / 2, w, h); c.updateProjectionMatrix(); const f = this.scene.fog as THREE.Fog; f.near = hi + 1; f.far = hi + this.look.far;
  }
  frame(now: number) { const t = now - this.t0; for (const c of this.clouds) if (c.v) c.o.position.x += Math.sin(t / 9000 + c.y) * .0016; for (const q of this.lids) { const k = (t + q.at) % 5200; q.o.scale.y = k < 130 ? Math.max(.08, Math.abs(k - 65) / 65) : 1; } this.renderer.render(this.scene, this.camera); }
  run() { const go = (n: number) => { this.raf = requestAnimationFrame(go); this.frame(n); }; this.raf = requestAnimationFrame(go); }
  stop() { cancelAnimationFrame(this.raf); this.renderer.dispose(); }
}
