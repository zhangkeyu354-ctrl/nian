import * as THREE from "three";
import { isAt, on, seen, top, type Board } from "../../../../packages/wandering-towers/src/board.ts";
import { arrowTexture, beamTexture, dieTexture, lockTexture, webTexture, circleTexture, cloudTexture, glowTexture, num, paint, puffTexture, ringTexture, skyDome, starTexture, tone, type Uni } from "./look.ts";
import { Clock, ease, Sparks } from "./fx.ts";
import { loadModels } from "./models.ts";

export const TALL = 1.2, LAYER = TALL, DECK = .82 * TALL, GROUND = .05, BIG = 1.36;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** 六色巫师的颜色，光效和界面共用 */
export const TINT = ["#e8524c", "#3f8ae8", "#ffc23d", "#4cc466", "#ab69ec", "#ff9cc4"];
type Obj = THREE.Object3D; type Group = THREE.Group;
/** 能点的东西：一座塔的一层，或者一个巫师，或者一整格 */
export type Spot = { k: "w"; w: number } | { k: "t"; s: number; c: number } | { k: "s"; s: number };
export const spotKey = (a: Spot) => a.k === "w" ? "w" + a.w : a.k === "t" ? `t${a.s}.${a.c}` : "s" + a.s;
/** 画质档：2 全开，1 少一些粒子和清晰度，0 省电（没有实时影子、云少） */
export type Tier = 0 | 1 | 2;

/** 立体牌桌。只管摆局面和给出动作用的零件，不管规则。 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(24, 1, 1, 240); readonly clock = new Clock(); readonly world = new THREE.Group();
  spots: THREE.Vector3[] = []; extent = { x: 7, z: 7 }; board!: Board; tints: number[] = [];
  towers = new Map<number, Group>(); wizards = new Map<number, Group>(); keep!: Group; hag: Group | null = null; raven: Group | null = null;
  private geo!: Record<string, THREE.BufferGeometry>; private mats: Record<string, THREE.Material> = {}; private uni: Uni = { glow: { value: 0 }, rim: { value: 0 }, rimC: { value: new THREE.Color("#9fb4ff") } }; private sky = skyDome(); private hemi = new THREE.HemisphereLight(); private sun = new THREE.DirectionalLight(); private lamp = new THREE.PointLight("#ffab4a", 0, 9, 1.6);
  private clouds: { o: THREE.Sprite; v: number; y: number; low: boolean }[] = []; private stars: THREE.Sprite[] = []; private lids: { o: Obj; at: number }[] = []; private sets = new THREE.Group(); private halos: { m: THREE.SpriteMaterial | THREE.MeshBasicMaterial; k: number; seed: number }[] = []; private raf = 0; private last = 0;
  readonly glowT = glowTexture(); readonly starT = starTexture(); readonly ringT = ringTexture(); readonly circleT = circleTexture(); readonly beamT = beamTexture(); private arrowT = arrowTexture(); readonly fx = new Sparks(this.starT, this.glowT, puffTexture());
  /** 自己是什么颜色，这色的巫师更亮 */ own = -1; night = 0; tier: Tier = 2; private slow = 0; private seenMs = 0; private count = 0; onTier?: (t: Tier) => void; /** 画面上的尺寸 */ w = 1; h = 1;
  constructor(readonly canvas: HTMLCanvasElement, readonly base = "/assets/wft/") {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: "high-performance" }); const r = this.renderer; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene.add(this.sky, this.world, this.hemi, this.sun, this.sun.target, this.fx.group); this.scene.fog = new THREE.Fog("#000", 1, 2); this.world.add(this.sets, this.lamp);
    const sun = this.sun, c = sun.shadow.camera; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); c.left = c.bottom = -12; c.right = c.top = 12; c.near = 4; c.far = 50; sun.shadow.radius = 3.5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  }
  async load(signal?: AbortSignal) {
    this.geo = await loadModels(this.base + "models.bin", signal); const tl = new THREE.TextureLoader();
    await Promise.all(Object.keys(this.geo).map(async k => { const t = await tl.loadAsync(this.base + k + ".webp"); if (signal?.aborted) { t.dispose(); return; } t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = this.mats[k] = paint(t, this.uni, /^w\d/.test(k) ? 1 : /^(t|keep|raven|wing|boot)/.test(k) ? .45 : .1); if (/^w\d/.test(k)) Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }); }));
    if (!signal?.aborted) this.sky_(0);
  }
  /** 天色往前走 */
  private sky_(t: number) {
    this.night = t; const u = (this.sky.material as THREE.ShaderMaterial).uniforms; tone.top(t, u.a.value); tone.mid(t, u.b.value); tone.low(t, u.c.value); const f = this.scene.fog as THREE.Fog; tone.fog(t, f.color);
    tone.sun(t, this.sun.color); this.sun.intensity = num("sunPower", t); this.sun.position.set(-7 + 11 * t, 12, 7 - 2 * t).multiplyScalar(1.7); tone.fill(t, this.hemi.color); tone.under(t, this.hemi.groundColor); this.hemi.intensity = num("fillPower", t); this.renderer.toneMappingExposure = num("exposure", t);
    const g = this.uni.glow.value = num("glow", t); this.uni.rim.value = num("rim", t); this.lamp.intensity = 11 * g; for (const c of this.clouds) (c.low ? tone.cloudLow : tone.cloud)(t, c.o.material.color); for (const s of this.stars) { s.visible = t > .25; s.material.opacity = Math.max(0, t - .25) * 1.3 * s.userData.o; } for (const [k, m] of Object.entries(this.mats)) (/^(isle|center|bridge)/.test(k) ? tone.land : /^w\d/.test(k) ? () => (m as THREE.MeshLambertMaterial).color.set("#fff") : tone.body)(t, (m as THREE.MeshLambertMaterial).color);
  }
  dim(to: number, ms = 2500) { const from = this.night; if (Math.abs(to - from) < .004) return; if (!ms) this.sky_(to); else void this.clock.tw(ms, k => this.sky_(from + (to - from) * k)); }
  mesh(name: string, shadow = true) { const o = new THREE.Mesh(this.geo[name], this.mats[name]); o.castShadow = shadow; o.receiveShadow = true; return o; }
  sprite(t: THREE.Texture, color: string, size: number, o = 1, add = true) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color, opacity: o, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !add })); s.scale.setScalar(size); return s; }
  /** 平躺在地上的贴片：光斑、圈、魔法阵 */
  flat(t: THREE.Texture, color: string, size: number, o = 1) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, color, opacity: o, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.rotation.x = -Math.PI / 2; m.scale.setScalar(size); m.renderOrder = 3; return m; }
  private halo(o: THREE.Sprite | THREE.Mesh, k: number) { this.halos.push({ m: o.material as THREE.SpriteMaterial, k, seed: Math.random() * 9 }); return o; }
  /** 一座塔：模型、会转的眼珠、窗里的光、平时藏着的两只脚 */
  tower(i: number) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.scale.y = TALL; body.add(this.mesh("t" + i)); const eyes: Obj[] = [];
    for (const s of [-1, 1]) {
      const a = s * .36, e = new THREE.Group(); e.position.set(Math.sin(a) * .962, .548, Math.cos(a) * .962); e.rotation.y = a;
      const ball = new THREE.Mesh(new THREE.CircleGeometry(.058, 20).scale(.92, 1.25, 1), new THREE.MeshBasicMaterial({ color: "#2b1a1d" })); ball.position.z = .006; const shine = new THREE.Mesh(new THREE.CircleGeometry(.018, 10), new THREE.MeshBasicMaterial({ color: "#fff" })); shine.position.set(.02, .032, .004); ball.add(shine); e.add(ball);
      const q = this.sprite(this.glowT, "#ffa63c", 1.15); q.position.z = .12; this.halo(q, .6); e.add(q); body.add(e); eyes.push(ball); this.lids.push({ o: ball, at: 1000 + Math.random() * 5000 });
    }
    const pool = this.flat(this.glowT, "#ff9a3c", 2.5); pool.position.set(0, .03, 1.0); pool.scale.set(2.6, 1.9, 1); this.halo(pool, .95); g.add(pool);
    const legs = [-1, 1].map(s => { const l = new THREE.Group(), m = this.mesh("boot"); m.scale.setScalar(1.75); m.position.y = -.84; const hip = new THREE.Group(); hip.add(m); l.add(hip); l.position.set(s * .4, .24, .58); l.visible = false; g.add(l); return l; });
    Object.assign(g.userData, { body, eyes, legs, pool, id: i }); return g;
  }
  /** 巫师：被前面的东西挡住时，透过去能看到一个同色的影子 */
  wizard(tint: number) {
    const g = new THREE.Group(), m = this.mesh("w" + tint); m.renderOrder = 1; g.add(m); g.scale.setScalar(BIG);
    const x = new THREE.Mesh(this.geo["w" + tint], new THREE.MeshBasicMaterial({ color: TINT[tint], transparent: true, opacity: .62, depthWrite: false, depthFunc: THREE.GreaterDepth, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, fog: false })); x.renderOrder = 2; g.add(x); if (tint === this.own) { const q = this.flat(this.glowT, TINT[tint], 1.3, .75); q.position.y = .03; g.add(q); } Object.assign(g.userData, { body: m, ghost: x, tint }); return g;
  }
  private castle() {
    const k = new THREE.Group(), b = new THREE.Group(); k.add(b); b.add(this.mesh("keep")); const q = this.sprite(this.glowT, "#ffb14a", 2.6); q.position.set(0, .5, .8); this.halo(q, .5); b.add(q); const pool = this.flat(this.glowT, "#ff9a3c", 3.4); pool.position.set(0, .03, 1.1); this.halo(pool, .5); k.add(pool);
    const top = this.sprite(this.glowT, "#ffc46a", 1.1); top.position.set(0, 1.65, .3); this.halo(top, .6); b.add(top); Object.assign(k.userData, { body: b, door: q }); return k;
  }
  /** 演出时先收起透影，免得到处是影子 */
  xray(on: boolean) { for (const g of this.wizards.values()) g.userData.ghost.visible = on; }
  /** 渡鸦，翅膀能扇。搬城堡的也是它们 */
  crow(size = 1) { const g = new THREE.Group(), b = this.mesh("raven"), w = [1, -1].map(s => { const p = new THREE.Group(), m = this.mesh("wing", false); p.add(m); p.scale.x = s; p.position.set(s * .1, .27, .02); g.add(p); return p; }); g.add(b); g.scale.setScalar(size); g.userData = { flap: (t: number) => { w[0].rotation.z = .2 + Math.sin(t) * .8; w[1].rotation.z = -w[0].rotation.z; }, fold: () => { w[0].rotation.set(0, 1.2, -.3); w[1].rotation.set(0, -1.2, .3); } }; return g; }
  /** 围成一圈的落脚点：竖屏拉高，横屏拉宽；一里一外错开，圈子更紧、塔画得更大 */
  place(n: number, aspect: number) {
    const k = Math.max(.68, Math.min(1.7, aspect)), b = k < 1 ? 1 + (1 - k) * 2.7 : 1, a = k < 1 ? 1 : 1 + (k - 1) * .75, pts: THREE.Vector3[] = [], m = 720; let len = 0; const acc = [0]; const at = (t: number) => { const c = Math.cos(t), s = Math.sin(t), p = .74; return V(-Math.sign(s) * Math.abs(s) ** p * a, 0, Math.sign(c) * Math.abs(c) ** p * b); };
    for (let i = 1; i <= m; i++) acc.push(len += at(i / m * 2 * Math.PI).distanceTo(at((i - 1) / m * 2 * Math.PI)));
    const GAP = 2.2, zig = .36, R = n * Math.sqrt(GAP ** 2 - (zig * 2) ** 2) / len;
    for (let i = 0; i < n; i++) { const want = ((i + .5) / n) * len; let j = acc.findIndex(x => x >= want); if (j < 0) j = m; const t = j / m * 2 * Math.PI, p = at(t), q = at(t + .01).sub(at(t - .01)).normalize(); pts.push(p.multiplyScalar(R).add(V(q.z, 0, -q.x).multiplyScalar(i % 2 ? zig : -zig))); }
    this.spots = pts; this.sets.clear(); const sh = new Set([0, 4, 8, 12]);
    pts.forEach((p, i) => { const o = this.mesh(sh.has(i) && n === 16 ? "isles" : "isle"); o.position.copy(p); this.sets.add(o); const q = pts[(i + 1) % n], d = q.clone().sub(p), br = this.mesh("bridge"); br.position.copy(p).add(q).multiplyScalar(.5); br.rotation.y = -Math.atan2(d.z, d.x); br.scale.set(Math.max(.3, d.length() - 1.84), 1, 1); this.sets.add(br); });
    const ex = Math.max(...pts.map(p => Math.abs(p.x))), ez = Math.max(...pts.map(p => Math.abs(p.z))); this.extent = { x: ex + 1.02, z: ez + 1.02 };
    // 中间的施法台占满空当的一多半，施法、进城的光都落在这里
    const fit = Math.min(1.25, Math.max(.8, (ex - 1.75) / 1.8)), fz = Math.min(1.85, Math.max(.8, (ez - 2) / 1.8)), mid = this.mesh("center"); mid.position.y = -.5; mid.scale.set(fit, Math.min(fit, fz), Math.min(fz, fit * 1.3)); this.sets.add(mid); this.heart = V(0, -.5 + .14, 0); this.heartR = fit * .9; const pond = this.sprite(this.starT, "#cfe2ff", .5); pond.position.set(1.16 * fit, -.42, .62 * Math.min(fz, fit * 1.3)); this.halo(pond, .9); this.sets.add(pond); const win = this.sprite(this.glowT, "#ffb04a", 1.15), yard = this.flat(this.glowT, "#ff9a3c", 1.7); win.position.set(-1.0 * fit, -.2, .88 * Math.min(fz, fit * 1.3)); yard.position.set(-.95 * fit, -.45, 1.05 * Math.min(fz, fit * 1.3)); this.halo(win, .8); this.halo(yard, .6); this.sets.add(win, yard); this.weather();
  }
  heart = V(); heartR = 1;
  private weather() {
    for (const c of [...this.clouds.map(c => c.o), ...this.stars]) this.world.remove(c); this.clouds = []; this.stars = []; const tx = [1, 2, 3, 4].map(cloudTexture), { x, z } = this.extent; let s = 5; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < (this.tier ? 42 : 18); i++) { const a = r() * 6.28, d = .15 + r() * 1.25, low = i % 3 > 0, o = this.sprite(tx[i % 4], "#fff", 7 + r() * 7, .3 + r() * .36, false); const y = -3.6 - r() * 4 - (low ? 1.6 : 0); o.position.set(Math.cos(a) * d * (x + 5), y, Math.sin(a) * d * (z + 5)); o.renderOrder = -2; this.world.add(o); this.clouds.push({ o, v: .05 + r() * .12, y, low }); }
    for (let i = 0; i < (this.tier ? 80 : 34); i++) { const o = this.sprite(this.starT, i % 5 ? "#dfe6ff" : "#ffe3a8", .14 + r() ** 3 * .6, .5); o.position.set((r() - .5) * 38, -9 - r() * 3, (r() - .5) * 48); o.renderOrder = -3; o.userData.o = .35 + r() * .6; this.world.add(o); this.stars.push(o); }
    this.sky_(this.night);
  }
  /** 一格上站几个人时各站哪里 */
  seat(k: number, n: number) { if (n === 1) return V(0, 0, .16); const q = n === 2 ? .36 : n === 3 ? .42 : .55, a = Math.PI / 2 + (n === 2 ? Math.PI / 2 : n % 2 ? 0 : Math.PI / n) + k * 2 * Math.PI / n; return V(Math.cos(a) * q, 0, Math.sin(a) * q * .92); }
  height(l: number) { return l ? GROUND + (l - 1) * LAYER + DECK : GROUND; }
  face(s: number) { const p = this.spots[s]; return -p.x / this.extent.x * .42; }
  /** 这格顶上（塔顶或地面）的位置 */
  deck(s: number, l = top(this.board, s)) { return this.spots[s].clone().setY(this.height(l)); }
  /** 取景用：这格从地面到最高那顶帽子，左右各留一点 */
  column(s: number, lift = 0) { const p = this.spots[s], y = this.height(top(this.board, s)) + (on(this.board, s).length ? 1.75 : .3) + (s === this.board.keep ? 2.1 : 0) + lift; return [V(p.x - 1, 0, p.z + .6), V(p.x + 1, 0, p.z + .6), V(p.x, y, p.z)]; }
  /** 巫师该站在哪 */
  stand(w: number, b = this.board) { const p = b.wiz[w]; if (!isAt(p)) return null; const list = b.wiz.flatMap((q, i) => isAt(q) && q.s === p.s && q.l === p.l ? [i] : []), i = list.indexOf(w); const wet = !p.l && b.springs.includes(p.s) && !b.webs.includes(p.s); if (wet) { const a = Math.PI / 2 + (i - (list.length - 1) / 2) * .62; return this.deck(p.s, 0).add(V(Math.cos(a) * .9, 0, Math.sin(a) * .9)); } return this.deck(p.s, p.l).add(this.seat(i, list.length)); }
  private turnOf(w: number) { const p = this.board.wiz[w]; return isAt(p) ? this.face(p.s) * .6 + (w % 3 - 1) * .22 : 0; }
  /** 把局面直接摆好；ms 大于 0 时挪动的东西滑过去，补上演出没顾到的差别 */
  sync(b: Board, tints: number[], ms = 0) {
    this.board = b; this.tints = tints; const put = (g: Obj, to: THREE.Vector3, ry: number) => { const at = g.position.clone(), a = g.rotation.y; if (!ms || at.distanceTo(to) < .01) { g.position.copy(to); g.rotation.set(0, ry, 0); } else void this.clock.tw(ms, k => { g.position.lerpVectors(at, to, k); g.rotation.y = a + (ry - a) * k; }, ease.out); };
    b.towers.forEach((l, s) => l.forEach((t, i) => { let g = this.towers.get(t); const to = this.spots[s].clone().setY(GROUND + i * LAYER); if (!g) { g = this.tower(t); g.position.copy(to); this.world.add(g); this.towers.set(t, g); } put(g, to, this.face(s)); this.rest(g, i); }));
    b.wiz.forEach((p, w) => { let g = this.wizards.get(w); const up = isAt(p) && !!seen(b, w); if (!up) { if (g) g.visible = false; return; } const to = this.stand(w)!; if (!g) { g = this.wizard(tints[w]); g.position.copy(to); this.world.add(g); this.wizards.set(w, g); } if (!g.visible) { g.visible = true; g.position.copy(to); } put(g, to, this.turnOf(w)); const n = b.wiz.filter((q, i) => isAt(q) && q.s === p.s && seen(b, i)).length; g.scale.setScalar(n > 4 ? BIG * .84 : BIG); });
    this.dress(b); const h = isAt(b.hag) && b.hag.l === top(b, b.hag.s) ? b.hag.s : null; if (h !== null) { if (!this.hag) { this.hag = new THREE.Group(); this.hag.add(this.mesh("hag")); this.hag.scale.setScalar(1.25); const q = this.flat(this.glowT, "#9cff5a", 1.7, .6); q.position.y = .03; this.hag.add(q); this.world.add(this.hag); this.hag.position.copy(this.nook(h, 1)); } this.hag.visible = true; put(this.hag, this.nook(h, 1), this.face(h) - .35); } else if (this.hag) this.hag.visible = false;
    if (b.raven !== null) { if (!this.raven) { this.raven = this.crow(1.7); this.world.add(this.raven); this.raven.position.copy(this.nook(b.raven, -1)); } this.raven.userData.fold(); put(this.raven, this.nook(b.raven, -1), this.face(b.raven) + .5); }
    if (!this.keep) { this.keep = this.castle(); this.keep.position.copy(this.deck(b.keep)); this.world.add(this.keep); } put(this.keep, this.deck(b.keep), this.face(b.keep) * .6); this.shade(); this.reframe();
  }
  /** 女巫、渡鸦站在格子的边上，不和巫师挤 */
  nook(s: number, side: 1 | -1) { return this.deck(s).add(V(side * .72, 0, -.36)); }
  private decor = new Map<string, Obj>(); private webT = [webTexture(false), webTexture(true)]; private lockS?: THREE.Sprite;
  /** 喷泉、蛛网和城门上的锁 */
  private dress(b: Board) {
    const want = new Map<string, () => Obj>(); for (const s of b.springs) if (!b.webs.includes(s)) want.set("f" + s, () => { const o = new THREE.Group(), m = this.mesh("spring"); m.scale.setScalar(.82); o.add(m); const q = this.sprite(this.glowT, "#7fdcff", 1.5); q.position.y = .8; this.halo(q, .5); o.add(q); return o; }); for (const s of b.webs) { const d = +b.black.includes(s); want.set(`n${s}.${d}`, () => { const m = this.flat(this.webT[d], "#fff", 2.15, .95); (m.material as THREE.MeshBasicMaterial).blending = THREE.NormalBlending; return m; }); }
    for (const [k, o] of this.decor) if (!want.has(k)) { this.world.remove(o); this.decor.delete(k); } for (const [k, f] of want) if (!this.decor.has(k)) { const o = f(), s = +k.slice(1).split(".")[0]; o.position.copy(this.spots[s]).setY(k[0] === "n" ? GROUND + .05 : GROUND); this.world.add(o); this.decor.set(k, o); }
    if (!this.lockS) { this.lockS = this.sprite(lockTexture(), "#fff", .95, 1, false); this.lockS.material.toneMapped = false; this.lockS.renderOrder = 5; } this.lockS.visible = b.shut; if (this.keep && !this.lockS.parent) { this.lockS.position.set(0, .55, 1.15); this.keep.add(this.lockS); }
  }
  web(s: number) { return [...this.decor].find(([k]) => k.startsWith(`n${s}.`))?.[1] ?? null; }
  /** 一颗骰子，n 朝上 */
  die(n: number) { const f = [1, 6, 2, 5, 3, 4].map(i => new THREE.MeshLambertMaterial({ map: dieTexture(i), emissive: "#8a7f9c", emissiveMap: null, emissiveIntensity: .35 })), m = new THREE.Mesh(new THREE.BoxGeometry(.82, .82, .82), [f[2], f[3], f[0], f[1], f[4], f[5]]); m.castShadow = true; const up: Record<number, [number, number, number]> = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [0, 0, Math.PI / 2], 5: [0, 0, -Math.PI / 2], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0] }; const g = new THREE.Group(); m.rotation.set(...up[n]); g.add(m); return g; }
  /** 塔收起脚，回到平常的样子 */
  rest(g: Group, i: number) { const u = g.userData; for (const l of u.legs) l.visible = false; u.body.scale.set(1, TALL, 1); u.body.rotation.set(0, 0, 0); u.body.position.set(0, 0, 0); u.pool.visible = i === 0; }
  private shade() { this.lamp.position.copy(this.keep.position).add(V(0, .8, 1.3)); this.renderer.shadowMap.needsUpdate = true; }

  // ———— 镜头 ————
  private base_ = { at: V(0, .7, .25), d: 30 }; private cam = { at: V(0, .7, .25), d: 30 }; private goal = { at: V(0, .7, .25), d: 30 }; private pad = { top: 0, bottom: 0 }; private jolt = 0; private user: { at: THREE.Vector3; d: number } | null = null; private up = 48 * Math.PI / 180;
  size(w: number, h: number, pad = { top: 0, bottom: 0 }, dpr = Math.min(this.tier === 2 ? 2 : this.tier ? 1.5 : 1.15, devicePixelRatio)) {
    this.w = w; this.h = h; this.pad = pad; this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.fx.scale.value = h * dpr / (2 * Math.tan(12 * Math.PI / 180)); const c = this.camera; c.aspect = w / h; c.updateProjectionMatrix();
    c.setViewOffset(w, h, 0, (pad.bottom - pad.top) / 2, w, h); this.cam = { at: this.base_.at.clone(), d: 30 }; this.base_ = this.whole(); if (!this.user) this.goal = { at: this.base_.at.clone(), d: this.base_.d }; this.cam = { at: this.goal.at.clone(), d: this.goal.d }; this.look();
  }
  /** 右上角两个按钮占掉的地方：点落进去就往下让多少 */
  private corner(q: { x: number; y: number }) { const big = this.w > this.h, [w, h] = !big ? [122, this.pad.top + 60] : this.h < 480 ? [176, 62] : [100, 150]; return q.x > this.w - w ? h : 0; }
  /** 刚好装下整圈的镜头：塔叠多高都算进去，塔顶的人和箭头不出屏 */
  private whole() {
    const big = this.w > this.h, box = { l: 4, r: this.w - 4, t: big ? 16 : this.pad.top + 8, b: this.h - this.pad.bottom }, towers = this.board?.towers, ps = this.spots.flatMap((p, s) => [V(p.x - 1, 0, p.z), V(p.x + 1, 0, p.z), V(p.x, Math.max(p.z < 0 ? 3.5 : 1.6, (towers?.[s]?.length ?? 0) * LAYER + 1.9), p.z), V(p.x, -.2, p.z + .9)]);
    let lo = 12, hi = 120, best = { at: this.base_.at.clone(), d: hi };
    for (let i = 0; i < 16; i++) {
      const d = (lo + hi) / 2, at = V(0, .7, .25), u = 2 * Math.tan(12 * Math.PI / 180) * d / this.h; let ok = false;
      for (let n = 0; n < 5; n++) { this.aim(at, d); let l = 1e9, r = -1e9, t = 1e9, b = -1e9; for (const p of ps) { const q = this.screen(p); l = Math.min(l, q.x); r = Math.max(r, q.x); t = Math.min(t, q.y - Math.max(0, this.corner(q) - box.t)); b = Math.max(b, q.y); } ok = l >= box.l && r <= box.r && t >= box.t && b <= box.b; at.x += ((l + r) / 2 - (box.l + box.r) / 2) * u * .9; if (ok && n) break; at.z += ((t + b) / 2 - (box.t + box.b) / 2) * u / Math.sin(this.up) * .9; }
      if (ok) { hi = d; best = { at, d }; } else lo = d;
    }
    this.look(); return best;
  }
  private heights = "";
  /** 塔变高变矮了，重新算全景；差一点点就不动 */
  private reframe() {
    const k = this.board.towers.map(l => l.length).join(); if (k === this.heights || !this.w) return; this.heights = k; const o = this.base_, n = this.whole(); if (Math.abs(n.d / o.d - 1) < .02 && n.at.distanceTo(o.at) < .15) return;
    const home = !this.user && this.goal.d >= o.d * .97; this.base_ = n; if (home) this.goal = { at: n.at.clone(), d: n.d };
  }
  private aim(at: THREE.Vector3, d: number) { const c = this.camera; c.position.set(0, Math.sin(this.up) * d, Math.cos(this.up) * d).add(at); c.lookAt(at); c.updateMatrixWorld(); }
  private look() { const { at, d } = this.cam, q = this.jolt; this.aim(q ? at.clone().add(V(Math.sin(this.clock.now / 17) * q, Math.cos(this.clock.now / 13) * q, 0)) : at, d); const f = this.scene.fog as THREE.Fog; f.near = this.base_.d + 1 + at.y; f.far = f.near + 25; }
  /** 镜头少动：一直用全景 */
  still = false; private wide = 0;
  /** 回到全景（玩家自己拉近过就回到那里） */
  focus() { this.wide = 0; const b = this.user ?? this.base_; this.goal = { at: b.at.clone(), d: b.d }; }
  /** 过一会儿没别的事再回全景，连着几步不来回拉 */
  relax(ms = 1100) { if (!this.wide) this.wide = this.clock.now + ms; }
  /** 凑近，直到这些点刚好都在顶栏、左栏和手牌围出来的空当里。已经看得清就不动 */
  fit(ps: THREE.Vector3[], most = 1.6, room?: { t: number; r: number; b: number }) {
    this.wide = 0; if (this.still || this.user || !ps.length) return; const big = this.w > this.h, box = big && this.h < 480 ? { l: 170, r: this.w - 24, t: 34, b: this.h - this.pad.bottom + 4 } : big ? { l: 262, r: this.w - 96, t: 74, b: this.h - this.pad.bottom + 6 } : { l: 14, r: this.w - 14, t: this.pad.top + 16, b: this.h - this.pad.bottom + 34 }; if (room) { box.t = room.t; box.r = this.w - room.r; box.b = this.h - room.b; } const cx = (box.l + box.r) / 2, cy = (box.t + box.b) / 2;
    const view = (at: THREE.Vector3, d: number) => { this.aim(at, d); let l = 1e9, r = -1e9, t = 1e9, b = -1e9, free = true; for (const p of ps) { const q = this.screen(p); l = Math.min(l, q.x); r = Math.max(r, q.x); t = Math.min(t, q.y); b = Math.max(b, q.y); free &&= q.y >= this.corner(q); } return { l, r, t, b, ok: l >= box.l && r <= box.r && t >= box.t && b <= box.b && (!!room || free) }; };
    const now = this.goal.d < this.base_.d * .97 && view(this.goal.at, this.goal.d).ok; const mid = ps.reduce((a, p) => a.add(p), V()).divideScalar(ps.length).setY(.6); let best: { at: THREE.Vector3; d: number } | null = null;
    for (let k = most; k >= 1 && !best; k -= .06) { const d = this.base_.d / k, at = mid.clone(), u = 2 * Math.tan(12 * Math.PI / 180) * d / this.h; for (let i = 0; i < 4; i++) { const q = view(at, d); at.x += ((q.l + q.r) / 2 - cx) * u; at.z += ((q.t + q.b) / 2 - cy) * u / Math.sin(this.up); } if (view(at, d).ok) best = { at, d }; }
    this.look(); if (!best) return this.focus(); if (now && best.d > this.goal.d * .72) return; this.goal = best;
  }
  /** 玩家自己拉近、拖动 */
  get zoomed() { return !!this.user; }
  zoom(k: number, px?: number, py?: number) { const u = this.user ?? { at: this.base_.at.clone(), d: this.base_.d }, d = Math.max(this.base_.d / 2.6, Math.min(this.base_.d, u.d / k)); if (px !== undefined && py !== undefined) { const g = this.ground(px, py); if (g) u.at.lerp(g, 1 - d / u.d); } this.user = d >= this.base_.d * .97 ? null : { at: u.at, d }; this.hold(); this.focus(); }
  pan(dx: number, dy: number) { if (!this.user) return; const s = 2 * Math.tan(12 * Math.PI / 180) * this.user.d / this.h; this.user.at.x -= dx * s; this.user.at.z -= dy * s / Math.sin(this.up); this.hold(); this.focus(); this.cam.at.copy(this.user.at); }
  near(p: THREE.Vector3, k: number) { this.user = { at: p.clone(), d: this.base_.d / k }; this.hold(); this.focus(); }
  far() { this.user = null; this.focus(); }
  private hold() { const u = this.user; if (u) { u.at.x = Math.max(-this.extent.x, Math.min(this.extent.x, u.at.x)); u.at.z = Math.max(-this.extent.z, Math.min(this.extent.z, u.at.z)); } }
  shake(k: number) { if (this.calm) return; this.jolt = Math.max(this.jolt, k); } calm = false;
  /** 屏幕上的点落在地面哪里 */
  ground(x: number, y: number, h = .4) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.camera); return r.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -h), V()); }
  /** 屏幕上这个位置，往里到某个深度是哪里 */
  deep(x: number, y: number, z: number) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.camera); return r.ray.intersectPlane(new THREE.Plane(V(0, 0, 1), -z), V()) ?? this.heart.clone().add(V(0, 3, 0)); }
  /** 某处在屏幕上的位置 */
  screen(p: THREE.Vector3) { const q = p.clone().project(this.camera); return { x: (q.x + 1) / 2 * this.w, y: (1 - q.y) / 2 * this.h }; }

  // ———— 选塔、选人 ————
  private marks = new THREE.Group(); private shown: { spot: Spot; o: Obj }[] = []; private ghosts = new THREE.Group(); private rims = new Map<string, THREE.MeshBasicMaterial>();
  spotAt(a: Spot) { return a.k === "w" ? this.stand(a.w)!.add(V(0, .75 * BIG, 0)) : a.k === "t" ? this.spots[a.s].clone().setY(GROUND + a.c * LAYER + .5 * LAYER) : this.deck(a.s).add(V(0, .3, 0)); }
  /** 能点的东西亮起来。pick 是已经选中的 */
  mark(list: Spot[], pick?: Spot | null) {
    this.marks.clear(); this.shown = []; if (!this.marks.parent) this.world.add(this.marks, this.ghosts); const pk = pick ? spotKey(pick) : "";
    for (const a of list) {
      const on = spotKey(a) === pk, color = on ? "#fff1a8" : "#ffc94a", dim = !!pick && !on; let o: Obj = this.marks;
      if (a.k === "t") { const t = this.board.towers[a.s][a.c], g = this.towers.get(t)!, m = new THREE.Mesh(this.geo["t" + t], this.rim_(on ? .5 : dim ? 0 : .2)); m.position.copy(g.position); m.rotation.copy(g.rotation); m.scale.y = TALL; m.renderOrder = 2; this.marks.add(m); o = m; if (!a.c || on) { const r = this.flat(this.ringT, color, 2.75, dim ? .2 : 1); r.position.copy(g.position).add(V(0, .05, 0)); this.marks.add(r); } }
      else if (a.k === "w") { const p = this.stand(a.w)!, r = this.flat(this.ringT, color, 1.15 * BIG * .8, dim ? .25 : 1); r.position.copy(p).add(V(0, .03, 0));this.marks.add(r); o = r; }
      else { const r = this.flat(this.ringT, color, 2.1, dim ? .25 : 1); r.position.copy(this.deck(a.s)).add(V(0, .03, 0)); this.marks.add(r); o = r; }
      const last = a.k !== "t" || !list.some(x => x.k === "t" && x.s === a.s && x.c > a.c); if (last && !dim) { const s = this.sprite(this.arrowT, "#fff", a.k === "w" ? .62 : .8, 1, false); s.material.depthTest = false; s.material.fog = false; s.material.toneMapped = false; s.renderOrder = 8; s.position.copy(a.k === "t" ? this.deck(a.s).add(V(0, seenAt(this.board, a.s) ? 1.95 : .75, 0)) : a.k === "w" ? this.stand(a.w)!.add(V(0, 1.16 * BIG + .3, 0)) : this.deck(a.s).add(V(0, .8, 0))); s.userData.y = s.position.y; s.userData.bob = true; this.marks.add(s); }
      this.shown.push({ spot: a, o });
    }
    this.renderer.shadowMap.needsUpdate = true;
  }
  /** 能选的塔罩一层会呼吸的金光 */
  private rim_(o: number) { const k = String(o), m = this.rims.get(k) ?? new THREE.MeshBasicMaterial({ color: "#ffb84a", transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false }); m.userData.o = o; this.rims.set(k, m); return m; }
  /** 点在屏幕上哪个候选上。挨得近时巫师优先 */
  hit(x: number, y: number): Spot | null {
    let best: Spot | null = null, far = 1; const unit = this.h / (2 * Math.tan(12 * Math.PI / 180));
    for (const { spot } of this.shown) { const p = this.spotAt(spot), q = this.screen(p), r = unit / this.camera.position.distanceTo(p), rx = Math.max(22, r * (spot.k === "w" ? .52 : 1.05)), ry = Math.max(22, r * (spot.k === "w" ? .85 : spot.k === "t" ? .62 : .8)), d = Math.hypot((x - q.x) / rx, (y - q.y) / ry) * (spot.k === "w" ? .8 : 1); if (d < far) { far = d; best = spot; } } return best;
  }
  /** 走法预告：脚印一路点过去，落点一个圈 */
  preview(path: number[] | null, color = "#ffe08a", enter = false) {
    this.ghosts.clear(); if (!path) return; if (!this.ghosts.parent) this.world.add(this.ghosts);
    path.forEach((s, i) => { const end = i === path.length - 1, p = this.deck(s).add(V(0, .05, 0)); if (s === this.board.keep && !end) p.copy(this.around(s)); if (end) { const r = this.flat(this.ringT, color, enter ? 2.9 : 2.3, 1); r.position.copy(p); (r.material as THREE.MeshBasicMaterial).depthTest = false; r.userData.spin = .8; this.ghosts.add(r); const s2 = this.flat(this.glowT, color, 2.6, .5); s2.position.copy(p); this.ghosts.add(s2); } else { const q = this.sprite(this.starT, color, .5); q.position.copy(p).add(V(0, .25, 0)); q.material.depthTest = false; q.renderOrder = 7; q.userData.bob = true; q.userData.y = q.position.y; q.userData.lag = i; this.ghosts.add(q); } });
  }
  /** 路过城堡时从外侧绕过去 */
  around(s: number) { const p = this.spots[s], out = p.clone().setY(0).normalize(); return p.clone().add(out.multiplyScalar(1.55)).setY(.5); }

  // ———— 一帧 ————
  private quality(ms: number) {
    if (ms > 250) return; this.seenMs += ms; this.count++; if (this.seenMs < 2500) return; const avg = this.seenMs / this.count; this.seenMs = this.count = 0; this.slow = avg > 34 ? this.slow + 1 : 0; if (this.slow >= 2 && this.tier) { this.slow = 0; this.setTier((this.tier - 1) as Tier); this.onTier?.(this.tier); }
  }
  setTier(t: Tier) { if (t === this.tier) return; this.tier = t; this.renderer.shadowMap.enabled = this.sun.castShadow = t > 0; this.fx.rate = [.35, .6, 1][t]; for (const m of Object.values(this.mats)) m.needsUpdate = true; if (this.spots.length) { this.weather(); this.size(this.w, this.h, this.pad); } }
  auto = true; /** 没有显卡的测试机上隔很久才画一张 */ lite = false; private drew = -1e9;
  frame(ms: number) {
    const c = this.clock, t = c.now; c.step(ms); this.fx.step(ms / 1000); if (this.auto && c.busy) this.quality(ms);
    for (const q of this.clouds) q.o.position.x += Math.sin(t / 9000 + q.y) * .0016; for (const q of this.lids) { const k = (t + q.at) % 5200; if (!q.o.userData.held) q.o.scale.y = k < 130 ? Math.max(.08, Math.abs(k - 65) / 65) : 1; }
    const g = this.uni.glow.value; for (const q of this.halos) q.m.opacity = q.k * g * (.88 + .12 * Math.sin(t / 380 + q.seed) * Math.sin(t / 170 + q.seed * 3));
    for (const o of [...this.marks.children, ...this.ghosts.children]) { const u = o.userData; if (u.bob) o.position.y = u.y + Math.sin(t / 190 + (u.lag ?? 0) * -.7) * .09; if (u.spin) { const k = 1 + Math.sin(t / 220) * .05; o.scale.setScalar(2.3 * k); } } for (const m of this.rims.values()) m.opacity = m.userData.o * (.75 + .45 * Math.sin(t / 210));
    if (this.wide && t > this.wide) this.focus(); const k = 1 - Math.exp(-ms / 260); this.cam.at.lerp(this.goal.at, k); this.cam.d += (this.goal.d - this.cam.d) * k; this.jolt *= Math.exp(-ms / 90); if (this.jolt < .004) this.jolt = 0; this.look(); if (c.busy || this.renderer.shadowMap.needsUpdate) this.shade(); this.renderer.shadowMap.autoUpdate = c.busy; if (this.lite && t - this.drew < 1200 && t > this.drew) return; this.drew = t; this.renderer.render(this.scene, this.camera);
  }
  run(onFailure?: () => void) { const go = (n: number) => { this.raf = requestAnimationFrame(go); const ms = n - this.last; // 没有动作时隔一帧画一次，省电
      if (!this.clock.busy && !this.fx.busy && ms < (this.tier ? 30 : 60)) return; this.last = n; if (document.hidden) return; try { this.frame(Math.min(ms, 100)); } catch (error) { cancelAnimationFrame(this.raf); if (onFailure) onFailure(); else throw error; } }; this.last = performance.now(); this.raf = requestAnimationFrame(go); }
  stop() { cancelAnimationFrame(this.raf); this.clock.flush(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
const seenAt = (b: Board, s: number) => b.wiz.some((_, w) => seen(b, w)?.s === s) || b.keep === s;
