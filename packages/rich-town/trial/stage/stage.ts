// 立体舞台：镜头、棋子动作、各种效果。只管演，不碰规则；规则状态由外面传进来。
import * as T from "three";
import { CARD, GOD, STREETS, TILES, mapOf, type Ev, type State, type TileId } from "../../src/index.ts";
import { FACE, Kit, OWNER, PROPS, bigHouse, chainShop, co, cy, die, house, mat, person, sp, spirit, to, vert, type Person } from "./models.ts";
import { pt, rect, view } from "../turn.ts";
import { U, buildWorld, type World } from "./world.ts";
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (k: number) => k * k * (3 - 2 * k), out = (k: number) => 1 - (1 - k) ** 3, back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** 镜头永远朝这个方向，只平移、不转身，看着才稳。 */
const AZ = 0.62;
interface Shot { at: T.Vector3 | (() => T.Vector3); az: number | (() => number); el: number; dist: number; k?: number }
interface View { at: T.Vector3; az: number; el: number; dist: number; p?: number; map?: boolean }
interface Pawn extends Person { tile: TileId; ry: number; tag: HTMLElement; shade: T.Mesh; pet?: T.Object3D; petKey: string; moving: boolean; gone: boolean }
export const SUPPORT = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2")); } catch { return false; } })();

export class Stage {
  r: T.WebGLRenderer; scene = new T.Scene(); cam = new T.PerspectiveCamera(45, 1, 0.5, 420); world: World | null = null; mapId = -1; speed = 1; time = 0;
  pawns: Pawn[] = []; sun = new T.DirectionalLight("#fff1d6", 2.5); private shadowAt = V(999); private shadowR = 0;
  private dyn = new T.Group(); private houses: Record<TileId, { key: string; g: T.Group; tall: number; dip: number }> = {}; private marks: Record<TileId, { key: string; g: T.Group }> = {}; private roadKey = ""; private roadG = new T.Group();
  private tw: { t: number; d: number; f: (k: number) => void; ok: () => void }[] = []; private geos: Record<string, T.BufferGeometry> = {};
  private shot: Shot = { at: V(), az: 0, el: 0.9, dist: 40 }; private c = { at: V(), az: 0, el: 0.9, dist: 40 }; user: View | null = null; private lead = V(); private pad = { t: 0, b: 0, r: 0 }; private padNow = { t: 0, b: 0, r: 0 };
  private bits: T.InstancedMesh; private bit: { p: T.Vector3; v: T.Vector3; life: number; max: number; s: number; g: number }[] = []; private bitI = 0; private dice: T.Mesh[] = []; private hint = new T.Group(); private hints: { t: TileId; at: T.Vector3 }[] = [];
  private frames = 0; private slow = 0; private dpr = Math.min(2, devicePixelRatio || 1); private last = 0; frozen = false; w = 1; h = 1;
  onTap: (t: TileId | null, p: number) => void = () => {}; onView: () => void = () => {};
  constructor(public host: HTMLElement, public tags: HTMLElement, public names: string[]) {
    this.r = new T.WebGLRenderer({ antialias: this.dpr < 2.5, powerPreference: "high-performance" }); this.r.setPixelRatio(this.dpr); this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFSoftShadowMap; this.r.shadowMap.autoUpdate = false; host.append(this.r.domElement);
    this.scene.background = new T.Color("#9fdcf2"); this.scene.fog = new T.Fog("#a9def0", 60, 190); this.scene.add(new T.HemisphereLight("#f2f8ff", "#d6d3ae", 1.95), this.sun, this.sun.target, this.dyn, this.roadG, this.hint);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    this.bits = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), 320); this.bits.frustumCulled = false; const z = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 320; i++) { this.bits.setMatrixAt(i, z); this.bits.setColorAt(i, new T.Color("#fff")); this.bit.push({ p: V(), v: V(), life: 0, max: 1, s: 0, g: 0 }); } this.scene.add(this.bits);
    const dg = die().geo(); for (let i = 0; i < 3; i++) { const m = new T.Mesh(dg, vert); m.visible = false; this.dice.push(m); this.scene.add(m); }
    this.input(); this.resize(); const loop = (t: number) => { requestAnimationFrame(loop); if (this.frozen) { this.last = t; return; } const dt = Math.min(0.25, (t - this.last) / 1000 || 0.016); this.last = t; this.tick(dt); this.render(); this.adapt(dt); }; requestAnimationFrame(loop);
  }
  /* ---------- 时间 ---------- */
  tween(ms: number, f: (k: number) => void = () => {}) { return new Promise<void>((ok) => this.tw.push({ t: 0, d: Math.max(1, ms * this.speed) / 1000, f, ok })); }
  sleep(ms: number) { return this.tween(ms); }
  /** 手机吃力就先降清晰度，再关影子。 */
  private adapt(dt: number) { this.frames++; this.slow += dt; if (this.frames < 50) return; const a = this.slow / this.frames; this.frames = this.slow = 0; if (a > 0.034 && a < 0.2) { if (this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.35); this.r.setPixelRatio(this.dpr); this.resize(); } else if (a > 0.045 && this.sun.castShadow) this.sun.castShadow = false; } }
  resize() { const b = rect(this.host); this.w = Math.max(1, b.width); this.h = Math.max(1, b.height); this.r.setSize(this.w, this.h); this.cam.aspect = this.w / this.h; }
  /** 界面挡住了多少，镜头中心就让开多少。 */
  inset(t: number, b: number, r: number) { this.pad = { t, b, r }; }
  private fov() { const a = (this.w - this.padNow.r) / Math.max(1, this.h - this.padNow.t - this.padNow.b), full = this.w / this.h; void a; return full < 1 ? 58 : view.small ? 36 : 38; }

  /* ---------- 开局 ---------- */
  load(s: State) {
    if (this.mapId !== s.map) { if (this.world) this.scene.remove(this.world.group); this.world = buildWorld(s.map); this.scene.add(this.world.group); this.mapId = s.map; }
    this.dyn.clear(); this.houses = {}; this.marks = {}; this.roadKey = ""; this.hint.clear(); this.tw.forEach((x) => x.ok()); this.tw = []; this.tags.innerHTML = ""; this.user = null; this.dice.forEach((d) => (d.visible = false));
    this.pawns = s.players.map((P, i) => { const q = person(i); q.g.traverse((o) => { if (o instanceof T.Mesh) o.castShadow = false; }); q.g.scale.setScalar(1.12); const shade = new T.Mesh(new T.CircleGeometry(0.5, 20), new T.MeshBasicMaterial({ color: "#1c2a20", transparent: true, opacity: 0.32, depthWrite: false })); shade.rotation.x = -Math.PI / 2; this.dyn.add(q.g, shade); const tag = document.createElement("div"); tag.className = "tag3"; tag.style.setProperty("--c", OWNER[i]); this.tags.append(tag); return { ...q, tile: P.pos, ry: 0, tag, shade, petKey: "", moving: false, gone: !!P.out }; });
    this.sync(s); this.arrange(true); const p = s.cur; this.follow(p); this.c.at.copy(this.pawns[p].g.position); this.lead.copy(this.c.at); this.c.az = AZ; this.shadowR = 0;
  }
  node(t: TileId) { return this.world!.node[t]; }
  private lotAt(t: TileId) { const l = this.world!.lot[t]; return l ? l.c : this.node(t).p; }
  private base(t: TileId) { return TILES[t].price ? 0.1 : 0.28; }
  /** 同一格站几个人就散开一点。 */
  private slot(p: number, t: TileId) { const same = this.pawns.map((q, i) => (q.tile === t && !q.gone ? i : -1)).filter((i) => i >= 0), n = same.length, k = same.indexOf(p), o = this.node(t), v = o.p.clone(); v.y = this.base(t); if (n > 1) { const a = (k / n) * Math.PI * 2 + 0.6, r = n < 4 ? 0.62 : 0.85; v.x += Math.cos(a) * r; v.z += Math.sin(a) * r; } return v; }
  private arrange(now = false) { this.pawns.forEach((q, i) => { q.g.visible = q.shade.visible = !q.gone; if (q.moving || q.gone) return; const v = this.slot(i, q.tile), d = this.node(q.tile).d; q.ry = Math.atan2(d.x, d.z); if (now) { q.g.position.copy(v); q.g.rotation.y = q.ry; } else if (q.g.position.distanceTo(v) > 0.02) { const a = q.g.position.clone(); void this.tween(220, (k) => { if (!q.moving) q.g.position.lerpVectors(a, v, ease(k)); }); } }); }

  /* ---------- 把状态摆到台上 ---------- */
  sync(s: State, only?: TileId) {
    const M = mapOf(s); for (const t of only ? [only] : M.tiles) { if (TILES[t].price) this.syncLot(s, t); this.syncMark(s, t); }
    const rk = JSON.stringify([s.closed && [s.closed.at, s.closed.to], s.cut && [s.cut.at, s.cut.to]]); if (!only && rk !== this.roadKey) { this.roadKey = rk; this.roadG.clear(); if (s.closed) { const a = this.node(s.closed.at).p, b = this.node(s.closed.to).p, m = new T.Mesh(this.geo("stop", () => PROPS.stop()), vert); m.position.copy(a).lerp(b, 0.5); m.rotation.y = Math.atan2(a.x - b.x, a.z - b.z); this.roadG.add(m); } if (s.cut) { const a = this.node(s.cut.at).p, b = this.node(s.cut.to).p, n = Math.round(a.distanceTo(b) / 0.8), k = new Kit(); for (let i = 1; i < n; i++) k.add(new T.BoxGeometry(1.5, 0.12, 0.5), i % 2 ? "#c98a4b" : "#b97a3c", a.x + ((b.x - a.x) * i) / n, 0.16, a.z + ((b.z - a.z) * i) / n, { ry: Math.atan2(b.x - a.x, b.z - a.z) }); this.roadG.add(k.mesh()); } }
    if (only) return; s.players.forEach((P, i) => { const q = this.pawns[i]; if (!q) return; q.gone = !!P.out; const key = P.god ? `g${P.god.id}` : P.pet ? `p${P.pet.id}` : ""; if (key !== q.petKey) { q.petKey = key; if (q.pet) this.dyn.remove(q.pet); q.pet = undefined; if (key) { const m = new T.Mesh(this.geo(key, () => (P.god ? spirit(GOD[P.god.id].good ? "good" : "bad") : spirit("pet", P.pet!.id))), vert); m.scale.setScalar(P.god ? 0.55 : 0.85); q.pet = m; this.dyn.add(m); } } if (!q.moving && q.tile !== P.pos) q.tile = P.pos; }); this.arrange(); this.shadowR = 0;
  }
  private geo(k: string, f: () => Kit) { return (this.geos[k] ??= f().geo()); }
  private syncLot(s: State, t: TileId) {
    const q = s.props[t], L = this.world!.lot[t], S = TILES[t].street, key = q ? [q.owner, q.type ?? "", q.lv, q.mort ? 1 : 0, q.guest ? q.guest.p : "", s.seal[S] ? 1 : 0, s.raise[S] ? 1 : 0].join() : "", old = this.houses[t]; if ((old?.key ?? "") === key) return;
    this.world!.pads[t].material = mat(q ? OWNER[q.owner] : "#d8c391"); if (old) this.dyn.remove(old.g); if (!q) { delete this.houses[t]; this.shadowR = 0; return; }
    const g = new T.Group(); g.position.set(L.c.x, 0.16, L.c.z); g.rotation.y = L.ry; const c = OWNER[q.owner], seed = +t.replace(/\D/g, "") || 0; let tall = 0;
    if (q.type || q.lv) { const gk = `h${q.type ?? ""}${q.lv}${q.owner}${seed % 5}`; let sg = this.signs[gk]; if (!sg || !this.geos[gk]) { const b = q.type === "chain" ? chainShop(c) : q.type ? bigHouse(q.type, q.lv, c) : house(q.lv, c, seed); this.geos[gk] = b.k.geo(); this.geos[gk].computeBoundingBox(); sg = this.signs[gk] = b.sign; } const m = new T.Mesh(this.geos[gk], vert); m.castShadow = m.receiveShadow = true; m.position.z = q.type && q.type !== "chain" ? -0.3 : -0.42; g.add(m); tall = this.geos[gk].boundingBox!.max.y;
      const w = q.type && q.type !== "chain" ? 2 : 1.75, h = w * 0.33, pg = new T.PlaneGeometry(w, h), uv = pg.attributes.uv, [u0, v0, u1, v1] = this.world!.signUV(q.type && q.type !== "chain" ? `big:${q.type}` : t, true); uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0); const b = new T.Mesh(new T.BoxGeometry(w + 0.14, h + 0.14, 0.1), mat(c)), n = new T.Mesh(pg, this.world!.signMat); b.position.set(0, sg[0], m.position.z + sg[1]); n.position.set(0, sg[0], m.position.z + sg[1] + 0.06); g.add(b, n); }
    else { const m = new T.Mesh(this.geo("fl" + q.owner, () => new Kit().add(cy(0.05, 0.07, 1.7, 6), "#fff", 0, 0.85, 0).add(sp(0.1, 8, 6), "#f6c43a", 0, 1.74, 0).add(new T.BoxGeometry(0.85, 0.5, 0.05), c, 0.46, 1.4, 0)), vert); m.castShadow = true; m.position.set(-0.3, 0, -0.5); g.add(m); }
    if (q.mort || s.seal[S]) { const m = new T.Mesh(this.geo("stop", () => PROPS.stop()), vert); m.position.set(L.big ? 1.4 : 1.05, 0, 0.8); g.add(m); } else if (s.raise[S]) { const m = new T.Mesh(this.geo("up", () => new Kit().add(co(0.3, 0.5, 4), "#ff5a3a", 0, 1.5, 0).add(cy(0.12, 0.12, 0.5, 6), "#ff5a3a", 0, 1.05, 0)), vert); m.position.set(L.big ? 1.4 : 1.05, 0, 0.8); g.add(m); }
    this.dyn.add(g); this.houses[t] = { key, g, tall, dip: 0 }; if (old) void this.tween(520, (k) => { g.scale.set(1, Math.max(0.05, back(k)), 1); this.shadowR = 0; });
  }
  /** 走过之后，这一格上被捡走、撞掉的东西马上消失。 */
  touch(s: State, t: TileId) { this.syncMark(s, t); }
  /** 开始页：慢慢绕着岛转。 */
  title(map: number) { if (this.mapId !== map) { if (this.world) this.scene.remove(this.world.group); this.world = buildWorld(map); this.scene.add(this.world.group); this.mapId = map; this.dyn.clear(); this.houses = {}; this.marks = {}; this.pawns = []; this.tags.innerHTML = ""; this.roadG.clear(); this.roadKey = ""; } this.user = null; this.unmark(); const w = this.world!; this.go({ at: V(w.center.x, 0, w.center.z), az: () => this.time * 0.07, el: 0.6, dist: 52, k: 1.5 }); this.shadowR = 0; }
  private signs: Record<string, [number, number]> = {};
  private syncMark(s: State, t: TileId) {
    const key = s.blocks[t] ?? (s.gods[t] ? "god:" + s.gods[t] : s.npcs[t] ? "npc:" + s.npcs[t] : s.pets[t] ? "pet:" + s.pets[t] : s.chests.includes(t) ? "chest" : s.coins[t] ? "coin" : ""), full = key + (s.dest === t ? "|dest" : ""), old = this.marks[t]; if ((old?.key ?? "") === full) return; if (old) { this.dyn.remove(old.g); delete this.marks[t]; } if (!full) return;
    const g = new T.Group(), n = this.node(t); g.position.copy(n.p); g.position.y = this.base(t); g.rotation.y = Math.atan2(-n.d.x, -n.d.z); if (key) { const [a, b] = key.split(":"), m = new T.Mesh(this.geo("m" + key, () => (a === "god" ? spirit(GOD[b as keyof typeof GOD].good ? "good" : "bad") : a === "npc" ? spirit("npc") : a === "pet" ? spirit("pet", b) : PROPS[a]())), vert); m.name = a === "coin" ? "coin" : a === "god" || a === "pet" ? "bob" : ""; if (a === "coin") m.position.y = 0.6; g.add(m); }
    if (s.dest === t) { const f = new T.Mesh(this.geo("flag", () => PROPS.flag()), vert); f.position.set(-1, 0, 0); const col = new T.Mesh(new T.CylinderGeometry(1.05, 1.05, 16, 24, 1, true), this.beamMat("#ffd84a", 0.26)); col.position.y = 8; col.name = "beam"; g.add(f, col); } this.dyn.add(g); this.marks[t] = { key: full, g };
  }
  private beamMat(c: string, o: number) { return new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { c: { value: new T.Color(c) }, o: { value: o } }, vertexShader: "varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform vec3 c;uniform float o;varying float y;void main(){gl_FragColor=vec4(c,o*(1.-y)*(1.-y)*1.6);}" }); }

  /* ---------- 镜头 ---------- */
  private go(x: Shot) { this.shot = x; }
  /** 跟着这个人。人在画面中间一小块里动的时候镜头不动。 */
  follow(p: number, dist = 17, el = 0.74) { const q = this.pawns[p]; if (!q) return; this.go({ at: () => q.g.position.clone().setY(1.1), az: AZ, el, dist, k: 4.6 }); }
  /** 看这个人：还是同一个方向，只近一点点。 */
  face(p: number, _side = 0, _dist = 0) { this.follow(p, 15.5); }
  /** 看一块地。 */
  look(t: TileId, dist = 16) { const L = this.world!.lot[t], n = this.node(t); this.go({ at: L ? V((L.c.x + n.p.x) / 2, 1.2, (L.c.z + n.p.z) / 2) : V(n.p.x, 0.8, n.p.z), az: AZ, el: 0.74, dist: Math.max(16, dist), k: 3.2 }); }
  private fit(pts: T.Vector3[], el = 1.08): View { const b = new T.Box3().setFromPoints(pts), c = b.getCenter(V()), z = b.getSize(V()), land = this.w - this.pad.r > (this.h - this.pad.t - this.pad.b) * 1.1, az = land && z.z > z.x * 1.15 ? Math.PI / 2 : 0, [w, h] = az ? [z.z, z.x] : [z.x, z.z], tv = Math.tan((this.fov() * Math.PI) / 360), vh = Math.max(0.3, (this.h - this.pad.t - this.pad.b) / this.h), vw = ((this.w - this.pad.r) / this.h) * 1; return { at: V(c.x + (az ? b.max.x - b.min.x : 0) * 0.04, 0, c.z + (az ? 0 : b.max.z - b.min.z) * 0.03), az, el, dist: Math.max(18, (h * 0.5 * Math.sin(el) + 5) / (tv * vh) + h * (az ? 0.5 : 0.36), (w / 2 + 5) / (tv * vw) + h * 0.3) }; }
  /** 全图，可以拖动、放大。 */
  overview() { const w = this.world!; this.user = { ...this.fit(Object.values(w.node).map((n) => n.p)), map: true }; this.onView(); }
  watch(p: number) { const q = this.pawns[p]; this.user = { at: q.g.position.clone(), az: AZ, el: 0.74, dist: 16, p }; this.onView(); }
  visit(t: TileId) { const n = this.node(t); this.user = { at: n.p.clone(), az: AZ, el: 0.74, dist: 18 }; this.onView(); }
  release() { if (this.user) { this.user = null; this.onView(); } }

  /* ---------- 手指和鼠标 ---------- */
  private input() {
    const el = this.r.domElement, on = new Map<number, { x: number; y: number }>(); let moved = 0, gap = 0, twist = 0, rot = false; el.style.touchAction = "none"; el.oncontextmenu = (e) => e.preventDefault();
    const grab = () => (this.user ??= { at: this.c.at.clone(), az: this.c.az, el: this.c.el, dist: this.c.dist });
    const two = () => { const [a, b] = [...on.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x) }; };
    el.addEventListener("pointerdown", (e) => { try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件没有指针 */ } on.set(e.pointerId, pt(e)); if (on.size === 1) { moved = 0; rot = e.button === 2 || e.shiftKey; } else if (on.size === 2) { const t = two(); gap = t.d; twist = t.a; moved = 99; } });
    el.addEventListener("pointermove", (e) => { const o = on.get(e.pointerId); if (!o) return; const n = pt(e), dx = n.x - o.x, dy = n.y - o.y; o.x = n.x; o.y = n.y; moved += Math.abs(dx) + Math.abs(dy); if (moved < 9) return; const first = !this.user, u = grab(); if (first) this.onView(); if (u.p !== undefined && !rot) { u.at = this.pawns[u.p].g.position.clone(); delete u.p; this.onView(); }
      if (on.size >= 2) { const t = two(); u.dist = T.MathUtils.clamp((u.dist * gap) / Math.max(20, t.d), 7, 150); gap = t.d; twist = t.a; } else if (rot ) { u.az -= dx * 0.008; u.el = T.MathUtils.clamp(u.el + dy * 0.005, 0.22, 1.45); } else { const k = (2 * u.dist * Math.tan((this.fov() * Math.PI) / 360)) / this.h, c = Math.cos(u.az), s = Math.sin(u.az), y = (dy * k) / Math.max(0.45, Math.sin(u.el)); u.at.x -= dx * k * c + y * s; u.at.z -= -dx * k * s + y * c; const b = this.world!; u.at.x = T.MathUtils.clamp(u.at.x, b.center.x - b.size[0] / 2 - 8, b.center.x + b.size[0] / 2 + 8); u.at.z = T.MathUtils.clamp(u.at.z, b.center.z - b.size[1] / 2 - 8, b.center.z + b.size[1] / 2 + 8); } });
    const up = (e: PointerEvent) => { const had = on.delete(e.pointerId); if (had && e.type === "pointerup" && moved < 9 && !on.size) { const n = pt(e); this.tap(n.x, n.y); } }; el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", (e) => { e.preventDefault(); const first = !this.user, u = grab(); if (first) this.onView(); u.dist = T.MathUtils.clamp(u.dist * Math.exp(e.deltaY * 0.0012), 7, 150); }, { passive: false });
  }
  private px(v: T.Vector3) { const q = v.clone().project(this.cam); return q.z > 1 || q.z < -1 ? null : { x: ((q.x + 1) / 2) * this.w, y: ((1 - q.y) / 2) * this.h }; }
  private tap(cx: number, cy: number) { const b = rect(this.host), x = cx - b.left, y = cy - b.top; let best = 46, tile: TileId | null = null, who = -1; const at = (v: T.Vector3, f: () => void) => { const q = this.px(v); if (!q) return; const d = Math.hypot(q.x - x, q.y - y); if (d < best) { best = d; f(); } };
    if (this.hints.length) { best = 60; for (const h of this.hints) at(h.at, () => (tile = h.t)); } else { for (const t in this.world!.node) { at(this.node(t).p, () => (tile = t)); const L = this.world!.lot[t]; if (L) { at(V(L.c.x, 0.3, L.c.z), () => (tile = t)); const h = this.houses[t]; if (h) at(V(L.c.x, h.tall * 0.6, L.c.z), () => (tile = t)); } } best = Math.min(best, 30); this.pawns.forEach((q, i) => !q.gone && at(q.g.position.clone().setY(q.g.position.y + 1.4), () => { who = i; tile = null; })); } if (tile || who >= 0) this.onTap(tile, who); }
  /** 在这些格子上插箭头，等人点。颜色按顺序。 */
  mark(l: TileId[], near = false, cols = ["#ffb51f"]) { this.hint.clear(); this.hints = l.map((t, i) => { const L = this.world!.lot[t], v = near || !L ? this.node(t).p.clone() : L.c.clone(), c = cols[i % cols.length], h = near || !L ? 0 : this.houses[t]?.tall ?? 0, m = new T.Mesh(this.geo("ar" + c, () => new Kit().add(co(0.62, 1.1, 4), c, 0, 0, 0, { rx: Math.PI }).add(cy(0.26, 0.26, 0.7, 8), c, 0, 0.85, 0)), mat("#fff")); m.material = vert; m.position.set(v.x, h + 2.1, v.z); m.userData.y = h + 2.1; m.name = "arrow"; const r = new T.Mesh(this.geo("ri" + c, () => new Kit().add(to(1.35, 0.14, 6, 28), c, 0, 0, 0, { rx: Math.PI / 2 })), vert); r.position.set(v.x, 0.4, v.z); this.hint.add(m, r); return { t, at: V(v.x, near ? 1 : 0.5 + h * 0.5, v.z) }; }); if (l.length && !near) { this.user = { ...this.fit(this.hints.map((h) => h.at), 1), map: true }; this.onView(); } }
  unmark() { if (!this.hints.length) return; this.hint.clear(); this.hints = []; }
  /** 路口：镜头抬高，两个方向各立一支箭头。 */
  fork(p: number, l: TileId[]) { this.follow(p, 20, 0.82); this.mark(l, true, ["#e0452f", "#1f8a6c", "#2f7fe0"]); }

  /* ---------- 每帧 ---------- */
  tick(dt: number) {
    this.time += dt; const w = this.world; if (!w) return; for (const x of [...this.tw]) { x.t += dt; const k = Math.min(1, x.t / x.d); x.f(k); if (k >= 1) { this.tw.splice(this.tw.indexOf(x), 1); x.ok(); } }
    const T0 = this.time; w.spin.forEach((o) => (o.rotation.z = T0 * 0.35)); w.float.forEach((o, i) => { o.position.y = o.userData.y + Math.sin(T0 * 0.9 + i * 2) * (o.userData.y > 0 ? 0.6 : 0.1); }); w.sea.offset.set(T0 * 0.006, Math.sin(T0 * 0.2) * 0.01);
    for (const t in this.marks) for (const m of this.marks[t].g.children) { if (m.name === "coin") { m.rotation.y = T0 * 2.4; m.position.y = 0.62 + Math.sin(T0 * 3) * 0.07; } else if (m.name === "bob") m.position.y = 0.25 + Math.sin(T0 * 2.2) * 0.12; } for (const m of this.hint.children) if (m.name === "arrow") { m.position.y = m.userData.y + Math.abs(Math.sin(T0 * 4)) * 0.6; m.rotation.y = T0 * 2; }
    this.pawns.forEach((q, i) => { if (q.gone) return; q.g.rotation.y += ang(q.ry - q.g.rotation.y) * Math.min(1, dt * 14); const p = q.g.position; q.shade.position.set(p.x, this.base(q.tile) + 0.02, p.z); const lift = Math.max(0, p.y - this.base(q.tile)); q.shade.scale.setScalar(Math.max(0.2, 1 - lift * 0.18)); if (!q.moving) { const b = Math.sin(T0 * 2.6 + i * 1.3); q.body.scale.y = 1 + b * 0.018; q.legs.forEach((l) => (l.rotation.x *= 0.8)); q.arms.forEach((a, j) => (a.rotation.x = b * 0.08 * (j ? 1 : -1))); q.head.rotation.z = Math.sin(T0 * 1.3 + i) * 0.04; } if (q.pet) { const god = q.petKey[0] === "g", g = V(p.x - Math.sin(q.ry - 0.9) * 1.05, p.y + (god ? 1.7 + Math.sin(T0 * 2) * 0.14 : 0.05 + Math.abs(Math.sin(T0 * (q.moving ? 12 : 3))) * 0.16), p.z - Math.cos(q.ry - 0.9) * 1.05); q.pet.position.lerp(g, Math.min(1, dt * 9)); q.pet.rotation.y = q.g.rotation.y; } });
    const m = new T.Matrix4(), e = new T.Euler(), qn = new T.Quaternion(); let any = false; this.bit.forEach((b, i) => { if (b.life <= 0 && b.s === 0) return; any = true; b.life -= dt; if (b.life <= 0) b.s = 0; b.v.y -= b.g * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < 0.1 && b.g > 0) { b.p.y = 0.1; b.v.multiplyScalar(0.4); } const s = b.s * Math.min(1, (b.life / b.max) * 2.5); this.bits.setMatrixAt(i, m.compose(b.p, qn.setFromEuler(e.set(b.life * 7, b.life * 5 + i, 0)), V(Math.max(0, s), Math.max(0, s), Math.max(0, s)))); }); if (any) this.bits.instanceMatrix.needsUpdate = true;
    this.camera(dt); this.labels();
  }
  private camera(dt: number) {
    const g = this.user, S = this.shot, at = g ? (g.p !== undefined ? this.pawns[g.p].g.position.clone().setY(1.3) : g.at) : typeof S.at === "function" ? S.at() : S.at, az = g ? g.az : typeof S.az === "function" ? S.az() : S.az, el = g ? g.el : S.el, dist = g ? g.dist : S.dist; const k = 1 - Math.exp(-dt * (g ? 9 : (S.k ?? 4) / Math.sqrt(this.speed))); { /* 目标只挪了一小步就不追，免得一格一格地顿 */ this.lead.lerp(at, 1 - Math.exp(-dt * 14)); this.c.at.lerp(this.lead, k); } this.c.az += ang(az - this.c.az) * (g ? k : k * 0.75); this.c.el += (el - this.c.el) * k; this.c.dist += (dist - this.c.dist) * k;
    const P = this.padNow, z = 1 - Math.exp(-dt * 7); P.t += (this.pad.t - P.t) * z; P.b += (this.pad.b - P.b) * z; P.r += (this.pad.r - P.r) * z; const c = this.c; this.cam.fov = this.fov(); this.cam.position.set(c.at.x + c.dist * Math.cos(c.el) * Math.sin(c.az), c.at.y + c.dist * Math.sin(c.el), c.at.z + c.dist * Math.cos(c.el) * Math.cos(c.az)); this.cam.lookAt(c.at); this.cam.setViewOffset(this.w, this.h, P.r / 2, (P.b - P.t) / 2, this.w, this.h); this.cam.updateMatrixWorld();
    const f = this.scene.fog as T.Fog; f.near = 45 + c.dist * 1.2; f.far = 170 + c.dist * 2;
    /* 挡住镜头的楼先蹲下去 */
    const cp = this.cam.position, dx = c.at.x - cp.x, dz = c.at.z - cp.z, L2 = dx * dx + dz * dz; for (const t in this.houses) { const h = this.houses[t]; if (h.tall < 1.5) continue; const o = h.g.position, u = ((o.x - cp.x) * dx + (o.z - cp.z) * dz) / L2; let hide = 0; if (u > -0.12 && u < 0.9 && c.dist < 26) { const d = Math.hypot(cp.x + dx * u - o.x, cp.z + dz * u - o.z), y = cp.y + (c.at.y - cp.y) * u; if (d < 2.5 && h.tall + 0.5 > y) hide = 1; } const n = h.dip + (hide - h.dip) * Math.min(1, dt * 9); if (Math.abs(n - h.dip) > 0.001) { h.dip = n; h.g.scale.y = 1 - n * 0.86; } }
    const r = c.dist > 45 ? 62 : 24; if (this.sun.castShadow && (this.shadowAt.distanceTo(c.at) > r * 0.3 || this.shadowR !== r)) { this.shadowAt.copy(c.at); this.shadowR = r; this.sun.target.position.copy(c.at); this.sun.position.set(c.at.x - 24, 44, c.at.z + 20); const q = this.sun.shadow.camera; q.left = q.bottom = -r; q.right = q.top = r; q.near = 5; q.far = 130; q.updateProjectionMatrix(); this.r.shadowMap.needsUpdate = true; }
  }
  info: (p: number) => { sub: string; on: boolean } = () => ({ sub: "", on: false }); bubbles: Record<number, { t: string; end: number; mood: string }> = {};
  private labels() { const far = this.c.dist > 30; this.pawns.forEach((q, i) => { const p = q.gone ? null : this.px(V(q.g.position.x, q.g.position.y + (q.g.scale.y / 1.12) * 2.85, q.g.position.z)); if (!p || p.x < -60 || p.x > this.w + 60 || p.y < 0 || p.y > this.h) { q.tag.style.display = "none"; return; } const n = this.info(i), crowd = !n.on && this.pawns.filter((o) => o.tile === q.tile && !o.gone).length > 4; if (crowd) { q.tag.style.display = "none"; return; } const b = this.bubbles[i], say = b && b.end > this.time ? b : null, html = `${say ? `<i class="say ${say.mood}">${say.t}</i>` : ""}<b>${this.names[i]}</b>${n.sub ? `<em>${n.sub}</em>` : ""}`; if (q.tag.dataset.h !== html) { q.tag.dataset.h = html; q.tag.innerHTML = html; } q.tag.className = `tag3${far ? " far" : ""}${n.on ? " on" : ""}`; q.tag.style.display = ""; q.tag.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; }); }
  say(p: number, t: string, mood: string) { this.bubbles[p] = { t, mood, end: this.time + 2.4 }; }
  render() { this.r.render(this.scene, this.cam); }

  /* ---------- 小效果 ---------- */
  burst(at: T.Vector3, cols: string[], n = 26, v = 5, g = 11, s = 0.2, life = 1) { const c = new T.Color(); for (let i = 0; i < n; i++) { const j = this.bitI++ % 320, b = this.bit[j], a = Math.random() * 6.28, r = Math.random(); b.p.copy(at); b.v.set(Math.cos(a) * r * v * 0.7, v * (0.45 + Math.random() * 0.75), Math.sin(a) * r * v * 0.7); b.life = b.max = life * (0.6 + Math.random() * 0.6) * Math.max(0.5, this.speed); b.s = s * (0.6 + Math.random() * 0.8); b.g = g; this.bits.setColorAt(j, c.set(cols[i % cols.length])); } if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true; }
  /** 头顶飘字。 */
  float(at: T.Vector3 | number, t: string, good = true) { const v = typeof at === "number" ? this.pawns[at].g.position.clone().setY(this.pawns[at].g.position.y + 2.2) : at.clone(), d = document.createElement("div"); d.className = `fly ${good ? "good" : "bad"}`; d.textContent = t; this.tags.append(d); void this.tween(1250, (k) => { const p = this.px(V(v.x, v.y + out(k) * 1.5, v.z)); d.style.display = p ? "" : "none"; if (p) d.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%) scale(${k < 0.18 ? back(k / 0.18) : 1})`; d.style.opacity = String(k > 0.75 ? (1 - k) * 4 : 1); }).then(() => d.remove()); }
  private beam(p: T.Vector3, c: string, ms = 900) { const m = new T.Mesh(new T.CylinderGeometry(1.1, 1.1, 12, 24, 1, true), this.beamMat(c, 0.42)); m.position.set(p.x, 6, p.z); this.scene.add(m); const u = (m.material as T.ShaderMaterial).uniforms.o; void this.tween(ms, (k) => { u.value = Math.sin(k * Math.PI) * 0.42; m.scale.set(1.2 - k * 0.5, 1, 1.2 - k * 0.5); }).then(() => { this.scene.remove(m); m.geometry.dispose(); }); }
  private wave(p: T.Vector3, c: string, r = 3.4) { const m = new T.Mesh(new T.RingGeometry(0.8, 1, 36), new T.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, side: T.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.34, p.z); this.scene.add(m); void this.tween(520, (k) => { m.scale.setScalar(0.4 + out(k) * r); (m.material as T.MeshBasicMaterial).opacity = 1 - k; }).then(() => this.scene.remove(m)); }
  private thing(k: string, f: () => Kit) { const m = new T.Mesh(this.geo("t" + k, f), vert); this.scene.add(m); return m; }
  /** 金币一枚接一枚飞过去。 */
  private async coins(a: T.Vector3, b: T.Vector3, n: number) { const l: Promise<void>[] = []; for (let i = 0; i < n; i++) { const m = this.thing("coin", () => PROPS.coin()); m.visible = false; const o = V((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8); l.push(this.tween(560 + i * 75, (k) => { const s = (i * 75) / (560 + i * 75), q = Math.max(0, (k - s) / (1 - s)); m.visible = q > 0; m.position.lerpVectors(a, b, ease(q)).addScaledVector(o, Math.sin(q * 3.14)); m.position.y += Math.sin(q * Math.PI) * 2.6; m.rotation.y = q * 9; }).then(() => { this.scene.remove(m); })); } await Promise.all(l); }
  private boom(p: T.Vector3) { this.burst(V(p.x, 0.8, p.z), ["#ff7a2a", "#ffd23e", "#ff4a2a", "#5a5a66", "#3a3a44"], 60, 8, 10, 0.34, 1.1); this.wave(p, "#ffb04a", 5); }
  private hop(q: Pawn, a: T.Vector3, b: T.Vector3, ms: number, h: number) { return this.tween(ms, (k) => { q.g.position.lerpVectors(a, b, k); q.g.position.y = a.y + (b.y - a.y) * k + Math.sin(k * Math.PI) * h; const s = Math.sin(k * Math.PI * 2) * 0.95; q.legs[0].rotation.x = s; q.legs[1].rotation.x = -s; q.arms[0].rotation.x = -s; q.arms[1].rotation.x = s; q.body.scale.y = k > 0.85 ? 1 - (1 - (1 - k) / 0.15) * 0.1 : 1 + Math.sin(k * Math.PI) * 0.05; }); }
  private cheer(p: number, n = 2) { const q = this.pawns[p]; const y = this.base(q.tile); return this.tween(330 * n, (k) => { const z = Math.abs(Math.sin(k * Math.PI * n)); if (q.moving) return; q.g.position.y = y + z * 0.8; q.arms.forEach((a) => (a.rotation.x = -2.7 * Math.min(1, z * 2 + 0.3) * (k < 0.95 ? 1 : 0))); }); }
  private slump(p: number) { const q = this.pawns[p]; return this.tween(800, (k) => { const z = Math.sin(k * Math.PI); q.head.rotation.x = z * 0.5; q.body.rotation.z = Math.sin(k * 26) * 0.07 * z; }).then(() => { q.head.rotation.x = q.body.rotation.z = 0; }); }

  /* ---------- 走路、骰子 ---------- */
  async step(p: number, t: TileId) { const q = this.pawns[p], a = q.g.position.clone(); q.moving = true; q.tile = t; const n = this.node(t).p, b = V(n.x, this.base(t), n.z); q.ry = Math.atan2(b.x - a.x, b.z - a.z); this.follow(p); await this.hop(q, a, b, 270, 0.34); this.burst(V(b.x, 0.15, b.z), ["#f2e6c8", "#ffffff"], 4, 1.6, 6, 0.12, 0.4); }
  settle(p: number) { const q = this.pawns[p]; if (!q) return; q.moving = false; this.arrange(); }
  async roll(p: number, dice: number[]) {
    const q = this.pawns[p]; this.follow(p); await this.sleep(260); const n = dice.length, dir = V(Math.sin(q.ry), 0, Math.cos(q.ry)), side = V(dir.z, 0, -dir.x), o = q.g.position.clone().addScaledVector(dir, 0.6);
    const seedR = dice.map(() => [6 + Math.random() * 5, 7 + Math.random() * 5]); void this.tween(520, (k) => { q.arms.forEach((a) => (a.rotation.x = -2.9 * Math.sin(k * Math.PI))); q.g.position.y = this.base(q.tile) + Math.sin(k * Math.PI) * 0.5; });
    const end = new T.Quaternion(), tum = new T.Quaternion(), eu = new T.Euler(); this.dice.forEach((d, i) => (d.visible = i < n)); await this.tween(820, (k) => { const face = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(this.cam.position, V(o.x, 3.4, o.z), V(0, 1, 0))); dice.forEach((v, i) => { const d = this.dice[i], s = n > 2 ? 0.86 : 1; d.position.copy(o).addScaledVector(side, -(i - (n - 1) / 2) * 1.32 * s); d.position.y = 3.65 + Math.sin(Math.min(1, k * 1.15) * Math.PI) * 1.5 - (1 - Math.min(1, k * 4)) * 1.6; d.scale.setScalar(s * Math.min(1, k * 5)); end.copy(face).multiply(FACE[Math.min(6, Math.max(1, v))]); const w = (1 - out(k)); tum.setFromEuler(eu.set(w * seedR[i][0], w * seedR[i][1], 0)); d.quaternion.copy(end).multiply(tum); }); });
    this.burst(V(o.x, 3.4, o.z), ["#fff", "#ffd84a"], 14, 3.5, 6, 0.14, 0.6); await this.sleep(430); void this.tween(200, (k) => this.dice.forEach((d) => d.scale.setScalar(Math.max(0.001, 1 - k)))).then(() => this.dice.forEach((d) => (d.visible = false)));
  }
  /** 换位、传送、送医院。 */
  async jump(p: number, t: TileId, how: string) {
    const q = this.pawns[p]; if (!q) return; const a = q.g.position.clone(); q.moving = true; this.face(p, 0.6, 9); await this.sleep(300); let car: T.Mesh | null = null;
    if (how === "ufo") { car = this.thing("ufo", () => PROPS.ufo()); const m = car; await this.tween(420, (k) => m.position.set(a.x, 13 - out(k) * 8, a.z)); this.beam(a, "#7af0e0", 700); } else this.beam(a, how === "bad" ? "#ff8a7a" : "#8fd8ff", 700);
    await this.tween(480, (k) => { q.g.position.y = a.y + ease(k) * 4.4; q.ry += 0.35; q.g.rotation.y = q.ry; q.g.scale.setScalar(1.12 * (1 - ease(k) * 0.75)); }); q.tile = t; const n = this.node(t).p, b = V(n.x, this.base(t), n.z); q.g.position.set(b.x, b.y + 5, b.z); const d = this.node(t).d; q.ry = Math.atan2(d.x, d.z); q.g.rotation.y = q.ry; this.follow(p); if (car) this.scene.remove(car); await this.sleep(560);
    await this.tween(420, (k) => { q.g.scale.setScalar(1.12 * (0.25 + 0.75 * Math.min(1, k * 2))); q.g.position.y = b.y + 5 * (1 - k * k); }); q.g.scale.setScalar(1.12); this.wave(b, "#ffffff"); this.burst(b, ["#f2e6c8", "#fff"], 16, 3, 8, 0.18, 0.6); this.settle(p); await this.sleep(200);
  }
  private aura(p: number, good: boolean) { const v = this.pawns[p].g.position; this.beam(v, good ? "#ffe27a" : "#8a5ad0", 1000); this.burst(V(v.x, 1.2, v.z), good ? ["#ffe27a", "#fff", "#ffb84a"] : ["#6a4a9a", "#3a2d55", "#a88ad0"], 26, 4, good ? 3 : 7, 0.17, 1); return good ? this.cheer(p) : this.slump(p); }

  /* ---------- 按事件演出 ---------- */
  /** 每种事件怎么拍、放什么效果。money 是用来飘字的金额。 */
  async cue(x: Ev, s: State): Promise<void> {
    const p = x.p, q = p !== undefined ? this.pawns[p] : undefined, t = x.tile as TileId | undefined, n = x.n as number | undefined, money = (v: number) => Math.round(v).toLocaleString("en-US");
    switch (x.k) {
      case "buy": this.look(t!); await this.sleep(420); this.syncLot(s, t!); { const c = this.lotAt(t!); this.burst(V(c.x, 1, c.z), [OWNER[p!], "#fff", "#ffd84a"], 46, 7, 9, 0.22, 1.2); this.wave(c, OWNER[p!], 3); } if (n) this.float(V(this.lotAt(t!).x, 2.6, this.lotAt(t!).z), `-${money(n)}`, false); await this.sleep(620); return;
      case "build": { this.look(t!); await this.sleep(460); const c = this.lotAt(t!), h = this.thing("hammer", () => PROPS.hammer()); h.position.set(c.x, 2.6, c.z); await this.tween(480, (k) => { h.rotation.z = Math.abs(Math.sin(k * Math.PI * 3)) * 1.3 - 0.4; h.position.y = 3.4 - Math.abs(Math.sin(k * Math.PI * 3)) * 0.8; if (Math.random() < 0.35) this.burst(V(c.x, 0.6, c.z), ["#e9dcc0", "#fff"], 3, 3, 8, 0.2, 0.5); }); this.scene.remove(h); this.syncLot(s, t!); this.burst(V(c.x, 1.2, c.z), ["#ffd84a", "#fff", OWNER[p!]], 36, 6, 8, 0.2, 1.1); await this.sleep(760); return; }
      case "wreck": { this.look(t!); await this.sleep(480); const c = this.lotAt(t!); this.boom(c); this.syncLot(s, t!); await this.sleep(700); return; }
      case "boom": { const v = q!.g.position; this.boom(v); void this.slump(p!); await this.sleep(700); return; }
      case "rent": case "toll": { const c = this.lotAt(t ?? q!.tile), o = x.to as number; this.look(t ?? q!.tile, 11); await this.sleep(380); this.float(p!, `-${money(n!)}`, false); void this.slump(p!); await this.coins(q!.g.position.clone().setY(1.6), V(c.x, 1.2, c.z), Math.min(10, 3 + Math.floor(n! / 300))); this.float(V(c.x, 3, c.z), `${this.names[o]} +${money(n!)}`); await this.sleep(420); return; }
      case "wage": this.face(p!, 0.5, 9); this.float(p!, `+${money(n!)}`); this.burst(q!.g.position.clone().setY(2.4), ["#ffd84a", "#f6b52a", "#fff0a8"], 46, 7, 12, 0.22, 1.2); await this.cheer(p!, 3); return;
      case "coin": this.float(p!, `+${n} 点券`); this.burst(q!.g.position.clone().setY(1), ["#ffd84a", "#fff0a8"], 14, 4, 9, 0.16, 0.7); return;
      case "reach": this.face(p!, 0.4, 9); for (let i = 0; i < 3; i++) { this.burst(q!.g.position.clone().setY(3), ["#ff5a7a", "#ffd84a", "#5ad0ff", "#7ae08a", "#c79aff"], 44, 7, 7, 0.2, 1.3); await this.cheer(p!, 1); } return;
      case "dest": this.look(t!, 15); await this.sleep(500); this.sync(s, t); this.wave(this.node(t!).p, "#ffd84a", 4); await this.sleep(800); return;
      case "god": case "pet": { const good = x.k === "pet" || GOD[x.god as keyof typeof GOD]?.good !== false; this.face(p!, 0.5); await this.sleep(260); await this.aura(p!, good); return; }
      case "npc": this.face(p!, 0.6); await this.slump(p!); return;
      case "task": case "bounty": this.face(p!, 0.5); this.burst(q!.g.position.clone().setY(2.2), ["#ffd84a", "#fff", "#7ae08a"], 30, 5, 8, 0.18, 1); if (n) this.float(p!, `+${money(n)}`); await this.cheer(p!); return;
      case "fate": case "chance": this.face(p!, 0.5); await this.sleep(700); return;
      case "broke": this.face(p!, 0.4); await this.slump(p!); return;
      case "out": this.face(p!, 0.4); await this.slump(p!); this.beam(q!.g.position, "#8a8a9a", 900); await this.tween(700, (k) => { q!.g.position.y = this.base(q!.tile) + k * 5; q!.g.scale.setScalar(1.12 * (1 - k * 0.9)); }); q!.gone = true; q!.g.visible = q!.shade.visible = false; return;
      case "shield": { this.face(p!, 0.5); const m = new T.Mesh(new T.SphereGeometry(1.7, 24, 16), new T.MeshBasicMaterial({ color: "#7ad8ff", transparent: true, opacity: 0.4, depthWrite: false })), v = q!.g.position; m.position.set(v.x, 1.3, v.z); this.scene.add(m); await this.tween(750, (k) => { m.scale.setScalar(back(Math.min(1, k * 2.4))); (m.material as T.MeshBasicMaterial).opacity = 0.45 * (1 - k); }); this.scene.remove(m); return; }
      case "bomb": this.face(p!, 0.5); this.float(p!, "炸弹", false); await this.slump(p!); return;
      case "jump": { const h = /外星/.test(x.text ?? "") ? "ufo" : /医院|监狱/.test(x.text ?? "") ? "bad" : "good"; await this.jump(p!, t!, h); return; }
      case "news": case "policy": { const w = this.world!; this.go({ at: V(w.center.x, 0, w.center.z), az: AZ, el: 0.8, dist: 46, k: 1.8 }); await this.sleep(1300); return; }
      case "magic": if (p !== undefined) { this.face(p, 0.5); this.aura(p, true); await this.sleep(700); } if (x.to !== undefined) { this.face(x.to as number, 0.5); await this.sleep(500); await this.aura(x.to as number, false); } return;
      case "use": await this.card(x, s); return;
      case "mort": case "sell": case "auction": case "offer": if (t) { this.look(t); await this.sleep(480); this.syncLot(s, t); await this.sleep(320); } return;
      case "turn": this.follow(p!); await this.sleep(420); return;
    }
  }
  private async card(x: Ev, s: State) {
    const c = x.card as keyof typeof CARD, C = CARD[c], p = x.p, o = x.to as number | undefined, t = x.tile as TileId | undefined; const pop = document.createElement("div"); pop.className = "cardpop"; pop.innerHTML = `<small>${p === undefined ? "有人匿名用了" : `${this.names[p]}用了`}</small><b>${C.name}</b><span>${C.text}</span>`; this.tags.append(pop); if (p !== undefined) { this.face(p, 0.45); void this.cheer(p, 1); } await this.sleep(1150); pop.classList.add("bye"); void this.sleep(260).then(() => pop.remove());
    if (c === "missile" && t) { this.look(t, 14); await this.sleep(520); const m = this.thing("rocket", () => PROPS.rocket()), v = this.node(t).p; m.rotation.x = Math.PI; await this.tween(520, (k) => { m.position.set(v.x, 16 * (1 - k * k) + 0.6, v.z); if (Math.random() < 0.6) this.burst(m.position, ["#ffb04a", "#ccc"], 2, 1, 0, 0.24, 0.5); }); this.scene.remove(m); this.boom(v); for (const h of Object.keys(this.houses)) if (this.node(h).p.distanceTo(v) < U * 1.6) this.syncLot(s, h); await this.sleep(650); return; }
    if (c === "monster" && t) { this.look(t, 14); await this.sleep(480); const v = this.lotAt(t), m = this.thing("monster", () => new Kit().add(sp(1.2, 16, 12), "#5fb84d", 0, 1.3, 0, { sy: 1.1 }).add(sp(0.85, 16, 12), "#6cc85a", 0, 2.8, 0.1).add(cy(0.35, 0.45, 0.6, 10), "#4a9a3c", -0.6, 0.3, 0.2).add(cy(0.35, 0.45, 0.6, 10), "#4a9a3c", 0.6, 0.3, 0.2).add(sp(0.2, 8, 6), "#fff", -0.32, 3.05, 0.75).add(sp(0.2, 8, 6), "#fff", 0.32, 3.05, 0.75).add(sp(0.1, 6, 5), "#222", -0.32, 3.05, 0.92).add(sp(0.1, 6, 5), "#222", 0.32, 3.05, 0.92).add(co(0.25, 0.5, 6), "#ffd23e", 0, 3.75, 0)); m.rotation.y = this.world!.lot[t]?.ry ?? 0; for (let i = 0; i < 2; i++) { await this.tween(420, (k) => m.position.set(v.x, 6 * (1 - k * k) * (i ? 0.6 : 1.6), v.z)); this.boom(v); if (i) this.syncLot(s, t); } await this.sleep(260); await this.tween(320, (k) => m.scale.setScalar(Math.max(0.01, 1 - k))); this.scene.remove(m); m.scale.setScalar(1); return; }
    if (x.street !== undefined) { const l = STREETS[x.street as number].tiles; this.look(l[Math.floor(l.length / 2)], 17); await this.sleep(560); const good = c === "angel" || c === "raise"; l.forEach((h) => { const v = this.lotAt(h); this.syncLot(s, h); if (c === "devil") this.boom(v); else { this.beam(v, good ? "#ffe27a" : "#ff7a6a", 1000); this.burst(V(v.x, 1.6, v.z), good ? ["#ffe27a", "#fff"] : ["#ff7a6a", "#5a4a6a"], 14, 4, 6, 0.18, 0.9); } }); await this.sleep(850); return; }
    if (t) { this.look(t); await this.sleep(480); this.sync(s, t); const v = TILES[t].price && s.props[t] ? this.lotAt(t) : this.node(t).p; if (c === "wreck") this.boom(v); else { this.wave(v, "#ffd84a"); this.burst(V(v.x, 1, v.z), ["#ffd84a", "#fff"], 22, 5, 9, 0.18, 0.9); } await this.sleep(560); return; }
    if (o !== undefined && o !== p) { this.face(o, 0.5); await this.sleep(460); await this.aura(o, !C.hostile); } else if (p !== undefined) { await this.aura(p, true); }
  }
}
/** 每个人的头像，用同一套模型拍一张。 */
export function portraits(n: number): string[] { const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(144, 144); const sc = new T.Scene(), l = new T.DirectionalLight("#fff3dc", 2.2); l.position.set(-2, 4, 5); sc.add(new T.HemisphereLight("#ffffff", "#d8c8b0", 2), l); const c = new T.PerspectiveCamera(24, 1, 0.1, 30); c.position.set(0.7, 2.05, 4.6); c.lookAt(0, 1.68, 0); const o = Array.from({ length: n }, (_, i) => { const q = person(i); sc.add(q.g); r.render(sc, c); const u = r.domElement.toDataURL("image/png"); sc.remove(q.g); return u; }); r.dispose(); r.forceContextLoss(); return o; }
