// 舞台：镜头、棋子动作、各种效果。只管演，不碰规则；规则状态由外面传进来。
// 画面全是手绘的纸片：地面是带颜色的面片，人、房子、树是立着的贴图，按远近一张盖一张。
import * as T from "three";
import { CARD, GOD, STREETS, TILES, mapOf, type Ev, type State, type TileId } from "../../src/index.ts";
import { ART, drawChar, head, ring, tall, wear, worn, type Pose } from "./art.ts";
import { cardFace } from "../cardart.ts";
import { snd } from "../sound.ts";
import { GLOOM, JOY, type Look, type Move } from "./acting.ts";
import { arrow, bit, die, gloom, light, shine } from "./fx.ts";
import { big, board, chainShop, claim, shop, tallOf } from "./house.ts";
import { E, INK, L, OWNER, PAPER, S, seed, use, wob, type Path, type Pt } from "./pen.ts";
import { Card, Flat, K, KH, cut, drop, dropAll, fade } from "./paper.ts";
import { pt, rect, view } from "../turn.ts";
import { U, buildWorld, pad, type Bit, type World } from "./world.ts";
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), ease = (k: number) => k * k * (3 - 2 * k), out = (k: number) => 1 - (1 - k) ** 3, back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** 镜头：看着哪儿、俯角、多远。方向永远不变，只平移。 */
interface Shot { at: T.Vector3 | (() => T.Vector3); el: number; dist: number; k?: number; /** 开始页自己平移，不听视角的 */ free?: boolean }
/** 视角：低、中、高都跟着人，一档比一档远；3 是全图，一直停在整张地图。 */
export type Level = 0 | 1 | 2 | 3;
interface View { at: T.Vector3; el: number; dist: number; p?: number; map?: boolean }
interface Pawn { p: T.Vector3; card: Card; ring: Card; who: number; tile: TileId; pose: Pose | ""; until: number; sq: number; size: number; /** 正在演的动作，只管画成什么样，不改人站在哪 */ look: Look | null; show?: object; tag: HTMLElement; pet?: Card; petKey: string; moving: boolean; gone: boolean }
interface House { key: string; card?: Card; badge?: Card; pad: T.Mesh; tall: number; w: number; dim: number; cutKey: string; yard: Bit[] }
export const SUPPORT = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2")); } catch { return false; } })();
const EL = 0.67, FAR = 19, TILT = [EL, 0.78, 0.86], AWAY = [FAR, 30, 45], KC = K * 1.02, TOPMOST = 9000;
const BRIGHT = ["#ff5b4a", "#ffc52e", "#3f8efc", "#3fb96b", "#ff86b8"];

export class Stage {
  r: T.WebGLRenderer; scene = new T.Scene(); cam = new T.PerspectiveCamera(36, 1, 0.5, 420); world: World | null = null; mapId = -1; speed = 1; time = 0;
  pawns: Pawn[] = []; private dyn = new T.Group(); private houses: Record<TileId, House> = {}; private marks: Record<TileId, { key: string; l: Card[] }> = {}; private roadKey = ""; /** 走在外面的恶人，脚下的圈是保他的人的颜色 */ private crooks: Record<string, { card: Card; ring: Card; tile: TileId }> = {}; private roadG = new T.Group();
  private tw: { t: number; d: number; f: (k: number) => void; ok: () => void }[] = [];
  private shot: Shot = { at: V(), el: EL, dist: 40 }; private c = { at: V(), el: EL, dist: 40 }; user: View | null = null; private lead = V(); private pad = { t: 0, b: 0, r: 0, l: 0 }; private padNow = { t: 0, b: 0, r: 0, l: 0 };
  private bits: { m: Card; v: T.Vector3; life: number; max: number; g: number; s: number }[] = []; private bitI = 0; private dice: Card[] = []; private hint = new T.Group(); private hints: { t: TileId; at: T.Vector3 }[] = [];
  private frames = 0; private slow = 0; private dpr = Math.min(2.5, devicePixelRatio || 1); private last = 0; frozen = false; w = 1; h = 1;
  /** 玩家选的视角 */ level: Level = 0; private whole = { key: "", v: null as View | null };
  onTap: (t: TileId | null, p: number) => void = () => {}; onView: () => void = () => {};
  constructor(public host: HTMLElement, public tags: HTMLElement, public names: string[]) {
    this.r = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); this.r.outputColorSpace = T.LinearSRGBColorSpace; this.r.setPixelRatio(this.dpr); host.append(this.r.domElement); this.scene.background = new T.Color("#eef8fd"); this.scene.add(this.dyn, this.roadG, this.hint);
    const b0 = cut("bit0#fff", bit(0, PAPER)); for (let i = 0; i < 110; i++) { const m = new Card(b0); m.visible = false; m.renderOrder = TOPMOST - 1; this.scene.add(m); this.bits.push({ m, v: V(), life: 0, max: 1, g: 0, s: 1 }); }
    for (let i = 0; i < 3; i++) { const d = new Card(cut("die1", die(1)), K * 1.1); d.solo(); d.visible = false; d.renderOrder = TOPMOST + i; this.scene.add(d); this.dice.push(d); }
    this.input(); this.resize(); const loop = (t: number) => { requestAnimationFrame(loop); if (this.frozen) { this.last = t; return; } const dt = Math.min(0.25, (t - this.last) / 1000 || 0.016); this.last = t; this.tick(dt); this.render(); this.adapt(dt); }; requestAnimationFrame(loop);
  }
  /* ---------- 时间 ---------- */
  tween(ms: number, f: (k: number) => void = () => {}) { return new Promise<void>((ok) => this.tw.push({ t: 0, d: Math.max(1, ms * this.speed) / 1000, f, ok })); }
  sleep(ms: number) { return this.tween(ms); }
  /** 手机吃力就降一点清晰度。 */
  private adapt(dt: number) { this.frames++; this.slow += dt; if (this.frames < 50) return; const a = this.slow / this.frames; this.frames = this.slow = 0; if (a > 0.034 && a < 0.2 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.35); this.r.setPixelRatio(this.dpr); this.resize(); } }
  resize() { const b = rect(this.host); this.w = Math.max(1, b.width); this.h = Math.max(1, b.height); this.r.setSize(this.w, this.h); this.cam.aspect = this.w / this.h; }
  /** 界面挡住了多少，镜头中心就让开多少。 */
  inset(t: number, b: number, r: number, l = 0) { this.pad = { t, b, r, l }; }
  private fov() { return this.w < this.h ? 58 : view.small ? 34 : 36; }

  /* ---------- 开局 ---------- */
  private setWorld(map: number) { if (this.mapId === map) return false; if (this.world) this.scene.remove(this.world.group); this.world = buildWorld(map); this.scene.add(this.world.group); this.mapId = map; return true; }
  private wipe() { for (const t in this.houses) this.clearLot(t); for (const c of [...this.dyn.children]) (c as Card).free ? (c as Card).free() : this.dyn.remove(c); this.houses = {}; dropAll("yard:"); this.marks = {}; this.crooks = {}; this.pawns = []; this.roadKey = ""; this.roadG.clear(); this.hint.clear(); this.hints = []; this.tags.innerHTML = ""; }
  load(s: State) {
    wear(s.looks);
    this.setWorld(s.map); this.tw.forEach((x) => x.ok()); this.tw = []; this.wipe(); this.user = null; this.dice.forEach((d) => (d.visible = false));
    this.pawns = s.players.map((P, i) => { const card = new Card(this.body(i, "a"), KC), r = new Card(cut("ring" + i, () => ring(i)), KC); this.dyn.add(r, card); const tag = document.createElement("div"); tag.className = "tag3"; tag.style.setProperty("--c", OWNER[i]); this.tags.append(tag); return { p: V(), card, ring: r, who: i, tile: P.pos, pose: "", until: 0, sq: 1, size: 1, look: null, tag, petKey: "", moving: false, gone: !!P.out }; });
    this.sync(s); this.arrange(true); const p = s.cur; this.follow(p); this.c.at.copy(this.level === 3 ? this.all().at : this.pawns[p].p); this.lead.copy(this.c.at);
  }
  private body(i: number, pose: Pose) { return cut(`c${worn(i)}:${pose}`, () => drawChar(i, pose)); }
  node(t: TileId) { return this.world!.node[t]; }
  private lotAt(t: TileId) { const l = this.world!.lot[t]; return l ? l.c : this.node(t).p; }
  /** 同一格站几个人就散开一点。 */
  private slot(p: number, t: TileId) {
    const v = this.node(t).p.clone(), l = this.pawns.map((q, i) => (q.tile === t && !q.gone ? i : -1)).filter((i) => i >= 0), n = l.length; if (n < 2) return v; if (n === 2) { v.x += l[0] === p ? -0.72 : 0.72; v.z += l[0] === p ? -0.12 : 0.12; return v; }
    /* 轮到谁，谁站到最前面；其他人错开站，脸都露得出来 */ const on = l.findIndex((i) => this.info(i).on); if (on > 0) l.unshift(...l.splice(on, 1)); const k = l.indexOf(p), at: [number, number][] = n === 3 ? [[0, 0.5], [-1.2, -0.3], [1.2, -0.3]] : n === 4 ? [[-0.55, 0.45], [1.7, 0.35], [-1.65, -0.35], [0.6, -0.4]] : [[0, 0.85], [-1.35, 0.7], [1.35, 0.7], [-0.7, 0], [0.7, 0], [-2, -0.1], [2, -0.1], [0, -0.75]]; v.x += at[k][0]; v.z += at[k][1]; return v;
  }
  private arrange(now = false) { this.pawns.forEach((q, i) => { if (q.moving || q.gone) return; const v = this.slot(i, q.tile); if (now) q.p.copy(v); else if (q.p.distanceTo(v) > 0.02) { const a = q.p.clone(); void this.tween(220, (k) => { if (!q.moving) q.p.lerpVectors(a, v, ease(k)); }); } }); }
  private act(p: number, pose: Pose, sec: number) { const q = this.pawns[p]; q.pose = pose; q.until = this.time + sec * Math.max(0.5, this.speed); }

  /* ---------- 把状态摆到台上 ---------- */
  sync(s: State, only?: TileId) {
    const M = mapOf(s); for (const t of only ? [only] : M.tiles) { if (TILES[t].price) this.syncLot(s, t); this.syncMark(s, t); } if (only) return;
    const rk = JSON.stringify([s.closed && [s.closed.at, s.closed.to], s.cut && [s.cut.at, s.cut.to]]); if (rk !== this.roadKey) { this.roadKey = rk; this.roadG.clear(); if (s.closed) { const a = this.node(s.closed.at).p, b = this.node(s.closed.to).p, m = this.art("stop"); m.at((a.x + b.x) / 2, 0, (a.z + b.z) / 2); this.roadG.add(m); } if (s.cut) this.roadG.add(this.lane(this.node(s.cut.at).p, this.node(s.cut.to).p)); }
    s.players.forEach((P, i) => { const q = this.pawns[i]; if (!q) return; q.gone = !!P.out; const key = P.god ? `g${P.god.id}` : P.pet ? `p${P.pet.id}` : ""; if (key !== q.petKey) { q.petKey = key; q.pet?.free(); q.pet = undefined; if (key) { q.pet = this.art(P.god ? looks(P.god.id) : P.pet!.id, P.god ? (P.god.id.endsWith("2") ? 0.76 : 0.6) : 0.78); q.pet.position.copy(q.p); this.dyn.add(q.pet); } } if (!q.moving && q.tile !== P.pos) q.tile = P.pos; }); this.arrange(); this.syncCrooks(s);
  }
  /** 临时开通的近道：细一点的虚线路。 */
  private lane(a: T.Vector3, b: T.Vector3) { seed(9); const f = new Flat(), d = V(b.x - a.x, 0, b.z - a.z), l = d.length(); d.normalize(); const n: Pt = [-d.z, d.x], q = (t: number, w: number): Pt => [(a.x + d.x * t + n[0] * w) / K, (a.z + d.z * t + n[1] * w) / K], p = wob(L(q(1.35, -0.7), q(l - 1.35, -0.7), q(l - 1.35, 0.7), q(1.35, 0.7)), 2); f.fill(p, PAPER).dash(p, 7, INK, 26, 15); for (let t = 2.2; t < l - 1.8; t += 1.6) f.ink(S([q(t, -0.25), q(t + 0.35, 0), q(t, 0.25)], false, 6), 6, "#d3cbbb"); return f.mesh(12); }
  private art(k: string, s = 1) { return new Card(cut("art:" + k, ART[k]), K * s); }
  private clearLot(t: TileId) { const h = this.houses[t]; if (!h) return; h.card?.free(); h.badge?.free(); h.yard.forEach((b) => b.free()); this.dyn.remove(h.pad); h.pad.geometry.dispose(); if (h.cutKey[0] === "h") drop(h.cutKey); delete this.houses[t]; }
  private syncLot(s: State, t: TileId) {
    const q = s.props[t], l = this.world!.lot[t], street = TILES[t].street, name = TILES[t].name, key = q ? [q.owner, q.type ?? "", q.lv, q.mort ? 1 : 0, s.seal[street] ? 1 : 0, s.raise[street] ? 1 : 0].join() : "-", old = this.houses[t]; if (old?.key === key) return; const grow = old && old.key.split(",").slice(0, 3).join() !== key.split(",").slice(0, 3).join(); this.clearLot(t);
    const n = +t.replace(/\D/g, "") || 0, g = pad(l, q ? q.owner : -1, n); this.dyn.add(g); let ck: string, draw: () => void, tall = 0; if (!q) { ck = "b:" + t; draw = () => board(name, TILES[t].price); } else if (q.type === "chain") { ck = `h:${t}:chain:${q.owner}`; draw = () => chainShop(name, q.owner); tall = 230; } else if (q.type) { ck = `h:${t}:${q.type}:${q.lv}:${q.owner}`; draw = () => big(q.type!, q.lv, q.owner); tall = q.type === "park" ? 150 : 180 + q.lv * 50; } else if (q.lv) { ck = `h:${t}:${q.lv}:${q.owner}`; draw = () => shop(name, q.lv, q.owner); tall = tallOf(q.lv); } else { ck = `h:${t}:0:${q.owner}`; draw = () => claim(q.owner, name); }
    const m = new Card(cut(ck, draw), KH); m.at(l.c.x - (tall ? 0.12 : 0), 0, l.c.z + (tall ? l.h * 0.6 : 0.3)); this.dyn.add(m); const h: House = { key, card: m, pad: g, tall: tall * KH, w: l.w, dim: 1, cutKey: ck, yard: q && !q.type ? this.world!.scene(t, q.lv) : [] }; for (const b of h.yard) this.dyn.add(b.o);
    if (q && (q.mort || s.seal[street] || s.raise[street])) { const b = this.art(q.mort || s.seal[street] ? "stop" : "up", 0.95); b.at(l.c.x + l.w * 0.78, 0, l.c.z + l.h * 0.95); this.dyn.add(b); h.badge = b; }
    this.houses[t] = h; if (grow) void this.tween(480, (k) => { const v = Math.max(0.06, back(k)); m.size(2 - Math.min(1.5, v) * 1 > 1.3 ? 1.3 : 2 - Math.min(1.5, v), v); }).then(() => m.size(1, 1));
  }
  private syncCrooks(s: State) {
    for (const id in this.crooks) if (!s.crooks.some((c) => c.id === id)) { const c = this.crooks[id]; c.card.free(); c.ring.free(); delete this.crooks[id]; }
    for (const c of s.crooks) { const o = (this.crooks[c.id] ??= (() => { const card = this.art(c.id, 0.9), g = new Card(cut("ring" + c.by, () => ring(c.by)), KC * 0.85); this.dyn.add(g, card); return { card, ring: g, tile: c.pos }; })()); o.tile = c.pos; this.putCrook(o, this.spotOf(c.pos)); }
  }
  /** 恶人站在格子靠后一点，不挡住玩家。 */
  private spotOf(t: TileId) { const n = this.node(t).p; return V(n.x + 0.75, 0, n.z - 0.5); }
  private putCrook(o: { card: Card; ring: Card }, v: T.Vector3) { o.card.at(v.x, 0, v.z); o.card.position.y = v.y; o.ring.at(v.x, 0, v.z - 0.02); }
  /** 走过之后，这一格上被捡走、撞掉的东西马上消失。 */
  touch(s: State, t: TileId) { this.syncMark(s, t); }
  /** 开始页：慢慢平移着看地图。 */
  title(map: number) { if (this.setWorld(map)) { this.wipe(); } this.user = null; this.unmark(); const w = this.world!; this.go({ at: () => V(w.center.x + Math.sin(this.time * 0.08) * w.size[0] * 0.28, 0, w.center.z - 2), el: 0.74, dist: 40, k: 1.5, free: true }); }
  private syncMark(s: State, t: TileId) {
    const key: string = s.blocks[t] ?? s.gods[t] ?? s.npcs[t] ?? s.pets[t] ?? (s.chests.includes(t) ? "chest" : s.gifts.includes(t) ? "gift" : s.coins[t] ? "coin" : ""), full = key + (s.dest === t ? "|dest" : ""), old = this.marks[t]; if ((old?.key ?? "") === full) return; old?.l.forEach((m) => m.free()); delete this.marks[t]; if (!full) return;
    const n = this.node(t).p, l: Card[] = []; if (key) { const m = this.art(looks(key), key === "coin" ? 0.95 : key === "chest" ? 1.15 : s.gods[t]?.endsWith("2") ? 0.98 : s.gods[t] || s.npcs[t] ? 0.8 : 0.95); m.at(n.x, 0, n.z + 0.15); m.name = key === "coin" ? "coin" : s.gods[t] || s.pets[t] === "ghost" ? "bob" : ""; l.push(m); } if (s.dest === t) { const f = this.art("flag", 1.15); f.at(n.x - 1.15, 0, n.z - 0.55); l.push(f); } l.forEach((m) => this.dyn.add(m)); this.marks[t] = { key: full, l };
  }

  /* ---------- 镜头 ---------- */
  private go(x: Shot) { this.shot = x; }
  /** 跟着这个人。 */
  follow(p: number, dist = FAR, el = EL) { const q = this.pawns[p]; if (!q) return; this.go({ at: () => V(q.p.x, 1.1, q.p.z), el, dist, k: 4.6 }); }
  /** 看这个人：还是同一个方向，只近一点点。 */
  face(p: number) { this.follow(p, FAR * 0.9); }
  /** 看一块地。 */
  look(t: TileId, dist = FAR) { const l = this.world!.lot[t], n = this.node(t).p; this.go({ at: l ? V((l.c.x + n.x) / 2, 1.2, (l.c.z + n.z) / 2) : V(n.x, 0.8, n.z), el: EL, dist: Math.max(FAR * 0.9, dist), k: 3.2 }); }
  /** 找一个刚好装得下这些点的位置。 */
  private fit(pts: T.Vector3[], el = 0.92): View {
    const b = new T.Box3().setFromPoints(pts), x = (b.min.x + b.max.x) / 2, th = Math.tan((this.fov() * Math.PI) / 360), s = Math.sin(el), c = Math.cos(el), hx = th * ((this.w - this.pad.r - this.pad.l) / this.h), hy = th * Math.max(0.3, (this.h - this.pad.t - this.pad.b) / this.h); let z = (b.min.z + b.max.z) / 2, dist = 60;
    const box = (d: number) => { let l = 0, lo = 9, hi = -9; for (const p of pts) for (const y of [-0.4, 3.4]) { const dz = p.z - z + (y ? 0 : 0), dep = d - dz * c - y * s, X = Math.abs(p.x - x) + 3.4, Y = -dz * s + y * c - (y < 0 ? 1.4 : 0); l = Math.max(l, X / dep); lo = Math.min(lo, Y / dep); hi = Math.max(hi, Y / dep); } return [l, lo, hi]; };
    let a = FAR, e = 160; for (let i = 0; i < 26; i++) { dist = (a + e) / 2; for (let j = 0; j < 4; j++) { const [, lo, hi] = box(dist); z -= (((lo + hi) / 2) * dist) / s; } const [l, lo, hi] = box(dist); if (l <= hx && (hi - lo) / 2 <= hy) e = dist; else a = dist; } return { at: V(x, 0, z), el, dist: e };
  }
  /** 全图，可以拖动、放大。 */
  overview() { this.user = { ...this.fit(Object.values(this.world!.node).map((n) => n.p)), map: true }; this.onView(); }
  /** 全图停的位置。窗口和让开的边没变就不重算，镜头才一动不动。 */
  private all(): View { const P = this.pad, key = [this.mapId, this.w, this.h, P.t, P.b, P.r, P.l].join(); if (this.whole.key !== key) this.whole = { key, v: this.fit(Object.values(this.world!.node).map((n) => n.p)) }; return this.whole.v!; }
  /** 换视角：手动拖开的也收回来。 */
  setLevel(l: Level) { this.level = l; this.user = null; this.onView(); }
  /** 点头像、点目的地时凑近看，按选的远近；全图里按低的看。 */
  private near() { const l = this.level % 3; return { el: TILT[l], dist: AWAY[l] }; }
  watch(p: number) { this.user = { at: this.pawns[p].p.clone(), ...this.near(), p }; this.onView(); }
  visit(t: TileId) { this.user = { at: this.node(t).p.clone(), ...this.near() }; this.onView(); }
  release() { if (this.user) { this.user = null; this.onView(); } }

  /* ---------- 手指和鼠标 ---------- */
  private input() {
    const el = this.r.domElement, on = new Map<number, { x: number; y: number }>(); let moved = 0, gap = 0; el.style.touchAction = "none"; el.oncontextmenu = (e) => e.preventDefault();
    const grab = () => (this.user ??= { at: this.c.at.clone(), el: this.c.el, dist: this.c.dist }), two = () => { const [a, b] = [...on.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    /* 拉得越远俯得越多，拉近了回到平时的角度 */
    const zoom = (u: View, d: number) => { u.dist = T.MathUtils.clamp(d, 9, 110); u.el = EL + (0.92 - EL) * T.MathUtils.clamp((u.dist - FAR) / 30, 0, 1); };
    el.addEventListener("pointerdown", (e) => { try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件没有指针 */ } on.set(e.pointerId, pt(e)); if (on.size === 1) moved = 0; else if (on.size === 2) { gap = two(); moved = 99; } });
    el.addEventListener("pointermove", (e) => { const o = on.get(e.pointerId); if (!o) return; const n = pt(e), dx = n.x - o.x, dy = n.y - o.y; o.x = n.x; o.y = n.y; moved += Math.abs(dx) + Math.abs(dy); if (moved < 9) return; const first = !this.user, u = grab(); if (first) this.onView(); if (u.p !== undefined) { u.at = this.pawns[u.p].p.clone(); delete u.p; this.onView(); }
      if (on.size >= 2) { const t = two(); zoom(u, (u.dist * gap) / Math.max(20, t)); gap = t; } else { const k = (2 * u.dist * Math.tan((this.fov() * Math.PI) / 360)) / this.h, b = this.world!; u.at.x = T.MathUtils.clamp(u.at.x - dx * k, b.center.x - b.size[0] / 2 - 6, b.center.x + b.size[0] / 2 + 6); u.at.z = T.MathUtils.clamp(u.at.z - (dy * k) / Math.sin(u.el), b.center.z - b.size[1] / 2 - 5, b.center.z + b.size[1] / 2 + 5); } });
    const up = (e: PointerEvent) => { const had = on.delete(e.pointerId); if (had && e.type === "pointerup" && moved < 9 && !on.size) { const n = pt(e); this.tap(n.x, n.y); } }; el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", (e) => { e.preventDefault(); const first = !this.user, u = grab(); if (first) this.onView(); zoom(u, u.dist * Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  }
  private px(v: T.Vector3) { const q = v.clone().project(this.cam); return q.z > 1 || q.z < -1 ? null : { x: ((q.x + 1) / 2) * this.w, y: ((1 - q.y) / 2) * this.h }; }
  private tap(cx: number, cy: number) { const b = rect(this.host), x = cx - b.left, y = cy - b.top; let best = 46, tile: TileId | null = null, who = -1; const at = (v: T.Vector3, f: () => void) => { const q = this.px(v); if (!q) return; const d = Math.hypot(q.x - x, q.y - y); if (d < best) { best = d; f(); } };
    if (this.hints.length) { best = 60; for (const h of this.hints) at(h.at, () => (tile = h.t)); } else { for (const t in this.world!.node) { at(this.node(t).p, () => (tile = t)); const L = this.world!.lot[t]; if (L) { at(V(L.c.x, 0.3, L.c.z), () => (tile = t)); const h = this.houses[t]; if (h?.tall) at(V(L.c.x, h.tall * 0.5, L.c.z), () => (tile = t)); } } best = Math.min(best, 30); this.pawns.forEach((q, i) => !q.gone && at(V(q.p.x, q.p.y + 1.4, q.p.z), () => { who = i; tile = null; })); } if (tile || who >= 0) this.onTap(tile, who); }
  /** 在这些格子上插箭头，等人点。颜色按顺序。 */
  mark(l: TileId[], near = false, cols = ["#ffc52e"]) { this.hint.clear(); this.hints = l.map((t, i) => { const L = this.world!.lot[t], v = near || !L ? this.node(t).p : L.c, c = cols[i % cols.length], h = near || !L ? 0 : this.houses[t]?.tall ?? 0, y = h ? h + 0.1 : near || !L ? 0.5 : 1.7, m = new Card(cut("ar" + c, arrow(c)), K * 1.05); m.at(v.x, y, v.z); m.renderOrder = TOPMOST - 200 + i; m.userData.y = y; m.name = "arrow"; const f = new Flat(); seed(i + 3); const e = E(0, 0, near || !L ? 84 : 142, near || !L ? 62 : 124); f.ink(e, 13, INK, { taper: 0 }).ink(e, 7, c, { taper: 0, wob: 0 }); const r = f.mesh(30); r.position.set(v.x, 0, v.z); this.hint.add(m, r); return { t, at: V(v.x, near ? 1 : 0.5 + h * 0.5, v.z) }; }); /* 全图本来就看得到所有格子，大屏不用动；手机上格子太小点不准，还是凑近 */ if (l.length && !near && (this.level < 3 || view.small)) { this.user = { ...this.fit(this.hints.map((h) => h.at)), map: true }; this.onView(); } }
  unmark() { if (!this.hints.length) return; this.hint.clear(); this.hints = []; }
  /** 路口：镜头退一点，两个方向各立一支箭头。 */
  fork(p: number, l: TileId[]) { this.follow(p, FAR * 1.12, 0.72); this.mark(l, true, ["#ff5b4a", "#3fb96b", "#3f8efc"]); }

  /* ---------- 每帧 ---------- */
  tick(dt: number) {
    this.time += dt; const w = this.world; if (!w) return; for (const x of [...this.tw]) { x.t += dt; const k = Math.min(1, x.t / x.d); x.f(k); if (k >= 1) { this.tw.splice(this.tw.indexOf(x), 1); x.ok(); } }
    const t0 = this.time, G = this.bulk(); w.drift.forEach((m, i) => { m.position.x += dt * (0.12 + i * 0.02); if (m.position.x > w.center.x + w.size[0] / 2 + 26) m.position.x -= w.size[0] + 52; });
    for (const t in this.marks) for (const m of this.marks[t].l) { if (m.name === "coin") { m.size(Math.max(0.12, Math.abs(Math.cos(t0 * 2.2))), 1); m.position.y = 0.12 + Math.sin(t0 * 3) * 0.08; } else if (m.name === "bob") m.position.y = 0.16 + Math.sin(t0 * 2.2) * 0.12; } for (const m of this.hint.children) if (m.name === "arrow") m.position.y = m.userData.y + Math.abs(Math.sin(t0 * 4)) * 0.55;
    this.pawns.forEach((q, i) => {
      q.card.visible = q.ring.visible = !q.gone; if (q.pet) q.pet.visible = !q.gone; if (q.gone) return; const idle: Pose = Math.floor(t0 * 2.2 + i * 0.7) % 2 ? "b" : "a", want = q.pose && q.until > t0 ? q.pose : idle, c = this.body(i, want); if (q.card.cut !== c) q.card.face(c); if (q.look && !q.moving) this.strike(q.card, i, q.look, q.p, q.size * G); else { if (q.look) { q.look = null; q.card.solo().rotation = 0; } q.card.size(q.size * (2 - q.sq) * G, q.size * q.sq * G); } q.card.at(q.p.x + (q.look?.dx ?? 0), q.p.y + (q.look?.y ?? 0), q.p.z, 1);
      const lift = Math.max(0.35, 1 - q.p.y * 0.14) * G; q.ring.size(lift, lift).at(q.p.x, 0, q.p.z, -6); if (q.pet) { const god = q.petKey[0] === "g", side = -1.02; q.pet.position.lerp(V(q.p.x + side, q.p.y + (god ? 1.35 + Math.sin(t0 * 2 + i) * 0.12 : Math.abs(Math.sin(t0 * (q.moving ? 11 : 3) + i)) * (q.moving ? 0.25 : 0.05)), q.p.z - 0.12), Math.min(1, dt * 9)); q.pet.renderOrder = q.card.renderOrder - 2; } });
    for (const b of this.bits) { if (b.life <= 0) continue; b.life -= dt; if (b.life <= 0) { b.m.visible = false; continue; } b.v.y -= b.g * dt; b.m.position.addScaledVector(b.v, dt); if (b.m.position.y < 0.05 && b.g > 0) { b.m.position.y = 0.05; b.v.multiplyScalar(0.35); } const s = b.s * Math.min(1, (b.life / b.max) * 3); b.m.size(s * Math.max(0.25, Math.abs(Math.cos(b.life * 9))), s); }
    this.camera(dt); this.hide(dt); this.labels();
  }
  /** 镜头远的时候人放大一点，不然找不到谁在哪。 */
  private bulk() { return T.MathUtils.clamp(this.c.dist / 34, 1, 2); }
  /** 镜头远的时候，骰子放大多少才看得清。 */
  private zoomed() { return Math.max(1, (this.c.dist / 24) ** 0.85); }
  /** 演出要看的地方，按玩家选的视角换远近。 */
  private aimed(): Shot { const S = this.shot; return S.free || !this.level ? S : this.level === 3 ? { ...this.all(), k: 4 } : { ...S, el: Math.max(TILT[this.level], S.el), dist: Math.max(AWAY[this.level], S.dist) }; }
  private camera(dt: number) {
    const g = this.user, S = this.aimed(), at = g ? (g.p !== undefined ? V(this.pawns[g.p].p.x, 1.1, this.pawns[g.p].p.z) : g.at) : typeof S.at === "function" ? S.at() : S.at, el = g ? g.el : S.el, dist = g ? g.dist : S.dist, k = 1 - Math.exp(-dt * (g ? 9 : (S.k ?? 4) / Math.sqrt(this.speed))); /* 先把目标磨平，免得一格一格地顿 */ this.lead.lerp(at, 1 - Math.exp(-dt * 14)); this.c.at.lerp(this.lead, k); this.c.el += (el - this.c.el) * k; this.c.dist += (dist - this.c.dist) * k;
    const P = this.padNow, z = 1 - Math.exp(-dt * 7); P.t += (this.pad.t - P.t) * z; P.b += (this.pad.b - P.b) * z; P.r += (this.pad.r - P.r) * z; P.l += (this.pad.l - P.l) * z; const c = this.c; this.cam.fov = this.fov(); this.cam.position.set(c.at.x, c.at.y + c.dist * Math.sin(c.el), c.at.z + c.dist * Math.cos(c.el)); this.cam.lookAt(c.at); this.cam.setViewOffset(this.w, this.h, (P.r - P.l) / 2, (P.b - P.t) / 2, this.w, this.h); this.cam.updateMatrixWorld();
  }
  /** 挡住正在走的人的房子变淡。 */
  /** 房子挡住人就变淡：轮到的人淡得多，旁边的人淡一点；看全图时只管轮到的人，免得一片都淡。 */
  private hide(dt: number) { const slope = 1 / Math.tan(this.c.el), hot = this.pawns.filter((q, i) => !q.gone && (q.moving || this.info(i).on || this.user?.p === i)), who = this.c.dist > 30 ? hot : this.pawns.filter((q) => !q.gone); for (const t in this.houses) { const h = this.houses[t]; if (!h.card) continue; const o = h.card.position; let want = 1; if (h.tall) for (const q of who) if (o.z > q.p.z + 0.2 && Math.abs(o.x - q.p.x) < h.w + (hot.includes(q) ? 0.4 : -0.1) && o.z - h.tall * slope < q.p.z + 0.3) want = Math.min(want, hot.includes(q) ? 0.3 : 0.5); if (Math.abs(want - h.dim) < 0.005) continue; h.dim += (want - h.dim) * Math.min(1, dt * 9); if (Math.abs(want - h.dim) < 0.01) h.dim = want; fade(h.card.solo(), h.dim); } }
  info: (p: number) => { sub: string; on: boolean } = () => ({ sub: "", on: false }); bubbles: Record<number, { t: string; end: number; mood: string }> = {};
  private labels() { const far = this.c.dist > 30, G = this.bulk(); this.pawns.forEach((q, i) => { const p = q.gone ? null : this.px(V(q.p.x, q.p.y + q.size * G * (tall(i) * KC + 0.4), q.p.z)); if (!p || p.x < -60 || p.x > this.w + 60 || p.y < 0 || p.y > this.h) { q.tag.style.display = "none"; return; } const n = this.info(i), crowd = !n.on && this.pawns.filter((o) => o.tile === q.tile && !o.gone).length > 4; if (crowd) { q.tag.style.display = "none"; return; } const b = this.bubbles[i], say = b && b.end > this.time ? b : null, html = `${say ? `<i class="say ${say.mood}">${say.t}</i>` : ""}<b>${this.names[i]}</b>${n.sub ? `<em>${n.sub}</em>` : ""}`; if (q.tag.dataset.h !== html) { q.tag.dataset.h = html; q.tag.innerHTML = html; } q.tag.className = `tag3${far ? " far" : ""}${n.on ? " on" : ""}`; q.tag.style.display = ""; q.tag.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; }); }
  say(p: number, t: string, mood: string) { this.bubbles[p] = { t, mood, end: this.time + 2.4 }; }
  render() { this.r.render(this.scene, this.cam); }

  /* ---------- 小效果 ---------- */
  burst(at: T.Vector3, cols: string[], n = 14, v = 5, g = 11, life = 1) { for (let i = 0; i < n; i++) { const b = this.bits[this.bitI++ % this.bits.length], a = Math.random() * 6.28, r = Math.random(), k = i % 3, col = cols[i % cols.length]; b.m.face(cut(`bit${k}${col}`, bit(k, col))); b.m.position.copy(at); b.m.visible = true; b.v.set(Math.cos(a) * r * v * 0.75, v * (0.5 + Math.random() * 0.7), Math.sin(a) * r * v * 0.5); b.life = b.max = life * (0.6 + Math.random() * 0.6) * Math.max(0.5, this.speed); b.g = g; b.s = 0.9 + Math.random() * 0.6; } }
  /** 头顶飘字。 */
  float(at: T.Vector3 | number, t: string, good = true) { const v = typeof at === "number" ? V(this.pawns[at].p.x, this.pawns[at].p.y + 2.2, this.pawns[at].p.z) : at.clone(), d = document.createElement("div"); d.className = `fly ${good ? "good" : "bad"}`; d.textContent = t; this.tags.append(d); void this.tween(1250, (k) => { const p = this.px(V(v.x, v.y + out(k) * 1.5, v.z)); d.style.display = p ? "" : "none"; if (p) d.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%) scale(${k < 0.18 ? back(k / 0.18) : 1})`; d.style.opacity = String(k > 0.75 ? (1 - k) * 4 : 1); }).then(() => d.remove()); }
  /** 临时拿出来演一下的纸片，画在最上面。 */
  private prop(key: string, draw: () => void, s = 1) { const m = new Card(cut(key, draw), K * s); m.solo(); m.renderOrder = TOPMOST - 50; this.scene.add(m); return m; }
  private wave(p: T.Vector3, col: string, r = 3.2) { const f = new Flat(); seed(4); f.ink(E(0, 0, 80, 80), 16, INK, { taper: 0 }).ink(E(0, 0, 80, 80), 9, col, { taper: 0, wob: 0 }); const m = f.mesh(40); m.position.set(p.x, 0, p.z); this.scene.add(m); void this.tween(460, (k) => m.scale.setScalar(0.3 + out(k) * r * 0.8)).then(() => { this.scene.remove(m); m.geometry.dispose(); }); }
  private puffs(p: T.Vector3, n = 5, r = 1.2) { for (let i = 0; i < n; i++) { const m = this.prop("art:puff", ART.puff, 0.9), a = (i / n) * 6.28 + Math.random(); void this.tween(420 + i * 30, (k) => { m.position.set(p.x + Math.cos(a) * r * out(k), p.y + 0.25 + k * 0.7, p.z + Math.sin(a) * r * 0.6 * out(k)); m.size(0.5 + out(k) * 0.7, 0.5 + out(k) * 0.7); fade(m.solo(), k > 0.6 ? (1 - k) * 2.5 : 1); }).then(() => m.free()); } }
  /** 金币一枚接一枚飞过去。 */
  private async coins(a: T.Vector3, b: T.Vector3, n: number) { const l: Promise<void>[] = []; for (let i = 0; i < n; i++) { const m = this.prop("art:money", ART.money, 1.1); m.visible = false; const o = V((Math.random() - 0.5) * 0.9, 0, (Math.random() - 0.5) * 0.6); snd("coin", i, (0.45 + i * 0.075) * this.speed); l.push(this.tween(560 + i * 75, (k) => { const s = (i * 75) / (560 + i * 75), q = Math.max(0, (k - s) / (1 - s)); m.visible = q > 0; m.position.lerpVectors(a, b, ease(q)).addScaledVector(o, Math.sin(q * 3.14)); m.position.y += Math.sin(q * Math.PI) * 2.4; m.size(Math.max(0.15, Math.abs(Math.cos(q * 8))), 1); }).then(() => m.free())); } await Promise.all(l); }
  private boom(p: T.Vector3) { snd("boom"); const m = this.prop("art:boom", ART.boom, 1.25); m.position.set(p.x, 1.3, p.z); m.renderOrder = TOPMOST; void this.tween(780, (k) => { const s = k < 0.25 ? back(k / 0.25) : 1 + Math.sin(k * 40) * 0.02; m.size(Math.max(0.05, s), Math.max(0.05, s)); fade(m.solo(), k > 0.78 ? (1 - k) * 4.5 : 1); }).then(() => m.free()); this.puffs(p, 7, 2.4); this.burst(V(p.x, 0.8, p.z), ["#ff9440", "#ffc52e", "#5d6275"], 22, 8, 12, 1.1); }
  private hop(q: Pawn, a: T.Vector3, b: T.Vector3, ms: number, h: number) { q.pose = q.pose === "l" ? "r" : "l"; q.until = this.time + 9; return this.tween(ms, (k) => { q.p.lerpVectors(a, b, k); q.p.y = Math.sin(k * Math.PI) * h; q.sq = k > 0.85 ? 1 - Math.sin(((k - 0.85) / 0.15) * Math.PI) * 0.09 : 1 + Math.sin(k * Math.PI) * 0.04; }); }
  private cheer(p: number, n = 2) { const q = this.pawns[p]; this.act(p, "up", 0.33 * n); return this.tween(330 * n, (k) => { if (q.moving) return; const z = Math.abs(Math.sin(k * Math.PI * n)); q.p.y = z * 0.75; q.sq = 1 + (z - 0.4) * 0.1; if (k >= 1) { q.p.y = 0; q.sq = 1; } }); }
  private slump(p: number) { const q = this.pawns[p]; this.act(p, "sad", 1); return this.tween(800, (k) => { q.sq = 1 - Math.sin(k * Math.PI) * 0.12; }).then(() => { q.sq = 1; }); }

  /** 按动作表把一张人物纸片摆成那个样子。 */
  private strike(c: Card, i: number, l: Look, at: T.Vector3, size = 1) { const sq = l.sq ?? 1; if (l.pose) { const b = this.body(i, l.pose); if (c.cut !== b) c.face(b); } c.solo().rotation = l.rot ?? 0; c.size(size * (2 - sq) * (l.wide ?? 1), size * sq); c.position.set(at.x + (l.dx ?? 0), at.y + (l.y ?? 0), at.z); }
  private spice(m: Move, at: T.Vector3) { if (m.cols) this.burst(V(at.x, 1.7, at.z), m.cols, 16, 6, 9, 1); if (m.smoke) this.puffs(at, 6, 1.3); }
  /** 演这个人自己的拿手动作：高兴或者倒霉。 */
  perform(p: number, joy: boolean) {
    const q = this.pawns[p], m = (joy ? JOY : GLOOM)[worn(p)]; if (!q || q.gone) return Promise.resolve(); let done = false; this.act(p, joy ? "up" : "sad", m.ms / 1000); const mine = {}; q.show = mine;
    return this.tween(m.ms, (k) => { if (q.show !== mine || q.moving) return; q.look = k < 1 ? { pose: joy ? "up" : "sad", ...m.f(k) } : null; if (k >= 1) q.card.solo().rotation = 0; if (!done && m.at !== undefined && k >= m.at) { done = true; this.spice(m, q.p); } });
  }
  /** 房东亲自冒出来收钱：在自己的地旁边演完就走。line 是他说的话。 */
  hostLine = "";
  private async collect(o: number, at: T.Vector3) {
    const m = JOY[worn(o)], v = V(at.x - 2.1, 0, at.z + 1), c = new Card(this.body(o, "up"), KC); c.solo(); c.renderOrder = TOPMOST - 60; this.scene.add(c); const d = document.createElement("div"); d.className = "tag3 on"; d.innerHTML = `${this.hostLine ? `<i class="say good">${this.hostLine}</i>` : ""}<b>${this.names[o]}</b>`; this.hostLine = ""; this.tags.append(d);
    let done = false; const pin = () => { const p = this.px(V(v.x, tall(o) * KC + 0.5, v.z)); d.style.display = p ? "" : "none"; if (p) d.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; };
    this.puffs(v, 4, 1); await this.tween(200, (k) => { this.strike(c, o, { pose: "up" }, v, Math.max(0.05, back(k))); pin(); }); await this.tween(m.ms, (k) => { this.strike(c, o, { pose: "up", ...m.f(k) }, v); pin(); if (!done && m.at !== undefined && k >= m.at) { done = true; this.spice(m, v); } }); await this.tween(420, pin); d.remove(); this.puffs(v, 4, 1); await this.tween(150, (k) => this.strike(c, o, { pose: "up" }, v, Math.max(0.05, 1 - k))); c.free();
  }

  /* ---------- 走路、骰子 ---------- */
  async step(p: number, t: TileId) { const q = this.pawns[p], a = q.p.clone(); q.moving = true; q.tile = t; const n = this.node(t).p; this.follow(p); snd("step", (this.steps = p === this.stepper ? this.steps + 1 : 0), 0.2 * this.speed); this.stepper = p; await this.hop(q, a, V(n.x, 0, n.z), 270, 0.42); }
  private steps = 0; private stepper = -1;
  settle(p: number) { const q = this.pawns[p]; if (!q) return; this.stepper = -1; q.moving = false; q.pose = ""; q.sq = 1; q.p.y = 0; this.arrange(); }
  async roll(p: number, dice: number[]) {
    const q = this.pawns[p]; this.follow(p); await this.sleep(260); const n = dice.length, o = q.p.clone(), spin = dice.map(() => (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 5)); this.act(p, "up", 0.55); void this.tween(520, (k) => { if (!q.moving) q.p.y = k < 1 ? Math.sin(k * Math.PI) * 0.45 : 0; });
    snd("roll"); this.dice.forEach((d, i) => (d.visible = i < n)); let shown = -1; const far = this.zoomed(); await this.tween(820, (k) => { const e = 1 - out(k), step = Math.floor(k * 9); dice.forEach((v, i) => { const d = this.dice[i]; if (step !== shown) d.face(cut(`die${k > 0.82 ? v : 1 + ((step * 2 + i * 3 + v) % 6)}`, die(k > 0.82 ? v : 1 + ((step * 2 + i * 3 + v) % 6)))); d.solo().rotation = e * spin[i] + (i - (n - 1) / 2) * -0.08; const land = Math.abs(Math.sin(Math.min(1, k * 1.1) * Math.PI * 1.5)) * (1 - k) * 2.2, s = Math.min(1, k * 5); d.size(s * far, s * far); d.position.set(o.x + (i - (n - 1) / 2) * 1.42 * far * (0.4 + 0.6 * out(k)), 3.9 + land * far, o.z); }); shown = step; }); dice.forEach((v, i) => this.dice[i].face(cut("die" + v, die(v))));
    snd("die", n); this.burst(V(o.x, 4, o.z), ["#ffc52e", PAPER], 10, 4, 8, 0.6); await this.tween(430, (k) => this.dice.forEach((d) => { const s = 1 + Math.sin(Math.min(1, k * 2.4) * Math.PI) * 0.16; d.size(s * far, s * far); })); void this.tween(200, (k) => this.dice.forEach((d) => d.size(Math.max(0.01, 1 - k) * far, Math.max(0.01, 1 - k) * far))).then(() => this.dice.forEach((d) => (d.visible = false)));
  }
  /** 换位、传送、送医院。 */
  async jump(p: number, t: TileId, how: string) {
    const q = this.pawns[p]; if (!q) return; const a = q.p.clone(); q.moving = true; this.face(p); this.act(p, how === "good" ? "up" : "sad", 9); await this.sleep(300); let car: Card | null = null, ray: Card | null = null;
    snd(how === "ufo" ? "ufo" : "up"); if (how === "ufo") { const m = (car = this.prop("art:ufo", ART.ufo, 1.5)); await this.tween(420, (k) => m.position.set(a.x, 13 - out(k) * 8.2, a.z)); const l = (ray = this.prop("light", light, 1.2)); l.position.set(a.x, 0, a.z + 0.05); l.renderOrder = q.card.renderOrder - 1; await this.sleep(200); } else this.puffs(a, 6, 1.4);
    await this.tween(480, (k) => { q.p.y = ease(k) * 4.4; q.size = 1 - ease(k) * 0.72; q.sq = 1 + Math.sin(k * 24) * 0.07; }); ray?.free(); if (car) { const m = car; void this.tween(360, (k) => m.position.set(a.x + k * k * 9, 4.8 + k * k * 9, a.z)).then(() => m.free()); }
    q.tile = t; const n = this.node(t).p; q.p.set(n.x, 5, n.z); this.follow(p); await this.sleep(620); snd("fall"); await this.tween(420, (k) => { q.size = 0.28 + 0.72 * Math.min(1, k * 2); q.p.y = 5 * (1 - k * k); q.sq = 1; }); q.size = 1; snd("land"); this.puffs(q.p, 6, 1.5); await this.tween(160, (k) => (q.sq = 1 - Math.sin(k * Math.PI) * 0.2)); this.settle(p); await this.sleep(160);
  }
  private aura(p: number, good: boolean) { snd(good ? "good" : "bad"); const q = this.pawns[p], v = q.p, m = this.prop(good ? "shine" : "gloom", good ? shine : gloom, good ? 1 : 1.15); void this.tween(1000, (k) => { const s = Math.max(0.05, back(Math.min(1, k * 3.5))); if (good) { m.position.set(v.x, v.y + 1.4, v.z); m.solo().rotation = k * 0.7; m.renderOrder = q.card.renderOrder - 3; } else m.position.set(v.x + Math.sin(k * 9) * 0.06, v.y + tall(p) * KC + 0.75, v.z); m.size(s, s); fade(m.solo(), k > 0.75 ? (1 - k) * 4 : 1); }).then(() => m.free()); if (good) this.burst(V(v.x, 1.6, v.z), ["#ffc52e", PAPER], 12, 4.5, 6, 0.9); return good ? this.cheer(p) : this.slump(p); }

  /* ---------- 按事件演出 ---------- */
  /** 每种事件怎么拍、放什么效果。n 是用来飘字的金额。 */
  async cue(x: Ev, s: State): Promise<void> {
    const p = x.p, q = p !== undefined ? this.pawns[p] : undefined, t = x.tile as TileId | undefined, n = x.n as number | undefined, money = (v: number) => Math.round(v).toLocaleString("en-US"), top = () => V(q!.p.x, 2.2, q!.p.z);
    switch (x.k) {
      case "buy": this.look(t!); await this.sleep(420); this.syncLot(s, t!); snd("buy"); { const c = this.lotAt(t!); this.wave(c, OWNER[p!], 3); this.burst(V(c.x, 1, c.z), [OWNER[p!], PAPER, "#ffc52e"], 18, 7, 10, 1.2); if (n) this.float(V(c.x, 2.8, c.z), `-${money(n)}`, false); } void this.cheer(p!, 1); await this.sleep(620); return;
      case "build": { this.look(t!); await this.sleep(460); const c = this.lotAt(t!), h = this.prop("art:hammer", ART.hammer, 1.15); let hits = 0; await this.tween(560, (k) => { const w = Math.abs(Math.sin(k * Math.PI * 3)); h.solo().rotation = w * 1.1 - 0.9; h.position.set(c.x + 0.7, 1.3 + w * 0.4, c.z + 0.6); if (Math.floor(k * 3) > hits) { snd("hammer", hits); hits++; this.puffs(V(c.x, 0.3, c.z + 0.4), 3, 1.2); } }); h.free(); snd("built"); this.syncLot(s, t!); this.burst(V(c.x, 1.4, c.z), ["#ffc52e", PAPER, OWNER[p!]], 16, 6, 9, 1.1); await this.sleep(760); return; }
      case "wreck": { this.look(t!); await this.sleep(480); this.boom(this.lotAt(t!)); this.syncLot(s, t!); await this.sleep(700); return; }
      case "boom": this.boom(q!.p); void this.perform(p!, false); await this.sleep(1000); return;
      case "rent": case "toll": { const c = this.lotAt(t ?? q!.tile), o = x.to as number; this.look(t ?? q!.tile); await this.sleep(380); this.float(p!, `-${money(n!)}`, false); void this.perform(p!, false); const host = this.collect(o, c); await this.coins(V(q!.p.x, 1.6, q!.p.z), V(c.x, 1.2, c.z), Math.min(10, 3 + Math.floor(n! / 300))); this.float(V(c.x + 0.6, 3, c.z), `+${money(n!)}`); await host; return; }
      case "firm": { const v = this.node(q!.tile).p; this.look(q!.tile); await this.sleep(380); if (n) { this.float(p!, `-${money(n)}`, false); await this.coins(V(q!.p.x, 1.6, q!.p.z), V(v.x + 1.6, 1, v.z), Math.min(10, 3 + Math.floor(n / 300))); } await this.slump(p!); return; }
      case "wage": this.face(p!); snd("gain"); this.float(p!, `+${money(n!)}`); this.burst(top(), ["#ffc52e", "#ffe39a"], 20, 7, 12, 1.2); await this.cheer(p!, 3); return;
      case "coin": snd("coin", n);this.float(p!, `+${n} 点券`); this.burst(V(q!.p.x, 1, q!.p.z), ["#ffc52e", "#ffe39a"], 7, 4, 9, 0.7); return;
      case "reach": this.face(p!); snd("reach"); { const show = this.perform(p!, true); for (let i = 0; i < 3; i++) { this.burst(V(q!.p.x, 3, q!.p.z), BRIGHT, 20, 7, 8, 1.3); await this.sleep(330); } await show; } return;
      case "dest": this.look(t!); await this.sleep(500); snd("turn"); this.sync(s, t); this.wave(this.node(t!).p, "#ffc52e", 4); await this.sleep(800); return;
      case "god": case "pet": { const good = x.k === "pet" || GOD[x.god as keyof typeof GOD]?.good !== false; this.face(p!); await this.sleep(260); await this.aura(p!, good); return; }
      case "npc": this.face(p!); snd("bad"); await this.slump(p!); return;
      case "task": case "bounty": this.face(p!); snd("gain"); this.burst(top(), ["#ffc52e", PAPER, "#3fb96b"], 14, 5, 8, 1); if (n) this.float(p!, `+${money(n)}`); await this.cheer(p!); return;
      case "chest": this.face(p!); snd("reach"); this.float(p!, `+${n} 点券`); this.burst(top(), ["#ffc52e", "#ffe39a", PAPER], 26, 8, 12, 1.3); await this.cheer(p!, 3); return;
      case "hire": { snd("card"); this.look(t!); this.syncCrooks(s); await this.sleep(420); const c = this.crooks[x.id as string]; if (c) { const v = this.spotOf(c.tile); this.puffs(v, 5, 1.4); await this.tween(520, (k) => { v.y = Math.abs(Math.sin(k * Math.PI * 2)) * 0.8; this.putCrook(c, v); }); } return; }
      case "prowl": { const c = this.crooks[x.id as string], path = x.path as TileId[]; if (!c || !path.length) return; this.look(path[Math.floor(path.length / 2)]); await this.sleep(260); for (const h of path) { const a = this.spotOf(c.tile), b = this.spotOf(h), v = V(); c.tile = h; await this.tween(170, (k) => { v.lerpVectors(a, b, k); v.y = Math.sin(k * Math.PI) * 0.42; this.putCrook(c, v); }); this.touch(s, h); } return; }
      case "loot": { snd("whoosh", 0, 0.3); const c = this.crooks[x.id as string], o = x.to as number; if (!c) return; const v = this.spotOf(c.tile); this.look(c.tile); await this.sleep(300); this.burst(V(v.x, 1.8, v.z), ["#ffc52e", PAPER], 12, 5, 8, 0.9); if (n) this.float(V(v.x, 3, v.z), `+${money(n)}`); if (o !== p && !this.pawns[o]?.moving) this.act(o, "sad", 1.2); await this.sleep(620); return; }
      case "bye": { const c = this.crooks[x.id as string]; if (c) { this.puffs(this.spotOf(c.tile), 6, 1.5); c.card.visible = c.ring.visible = false; } await this.sleep(300); return; }
      case "fate": case "chance": this.face(p!); snd("card"); await this.sleep(700); return;
      case "broke": this.face(p!); snd("loss"); await this.perform(p!, false); return;
      case "out": this.face(p!); snd("broke"); await this.perform(p!, false); this.act(p!, "sad", 2); this.puffs(q!.p, 6, 1.4); await this.tween(700, (k) => { q!.p.y = k * 5; q!.size = Math.max(0.02, 1 - k); }); q!.gone = true; q!.size = 1; q!.p.y = 0; return;
      case "shield": { this.face(p!); snd("shield"); const m = this.prop("art:shield", ART.shield, 1.05); await this.tween(800, (k) => { const z = Math.max(0.05, back(Math.min(1, k * 2.6))); m.position.set(q!.p.x, 0, q!.p.z); m.size(z, z); fade(m.solo(), k > 0.7 ? (1 - k) * 3.3 : 1); }); m.free(); return; }
      case "bomb": this.face(p!); snd("alarm"); this.float(p!, "炸弹", false); { const m = this.prop("art:bomb", ART.bomb, 1.1); void this.tween(800, (k) => { m.position.set(q!.p.x + 1, 2.4 * (1 - Math.min(1, k * 2) ** 2), q!.p.z + 0.1); }).then(() => m.free()); } await this.slump(p!); return;
      case "jump": { const h = /外星/.test(x.text ?? "") ? "ufo" : /医院|监狱/.test(x.text ?? "") ? "bad" : "good"; await this.jump(p!, t!, h); return; }
      case "news": case "policy": { snd("news"); const v = this.fit(Object.values(this.world!.node).map((n) => n.p)); this.go({ at: v.at, el: 0.8, dist: v.dist * 0.8, k: 1.8 }); await this.sleep(1300); return; }
      case "magic": if (p !== undefined) { this.face(p); void this.aura(p, true); await this.sleep(700); } if (x.to !== undefined) { this.face(x.to as number); await this.sleep(500); await this.aura(x.to as number, false); } return;
      case "use": await this.card(x, s); return;
      case "mort": case "sell": case "auction": case "offer": snd("pay"); if (t) { this.look(t); await this.sleep(480); this.syncLot(s, t); await this.sleep(320); } return;
      case "over": { const w = (x.rank as number[])[0]; this.face(w); await this.sleep(400); for (let i = 0; i < 2; i++) { this.burst(V(this.pawns[w].p.x, 3, this.pawns[w].p.z), BRIGHT, 24, 8, 8, 1.4); await this.perform(w, true); } return; }
      case "turn": this.follow(p!); await this.sleep(420); return;
    }
  }
  private async card(x: Ev, s: State) {
    const c = x.card as keyof typeof CARD, C = CARD[c], p = x.p, o = x.to as number | undefined, t = x.tile as TileId | undefined; const pop = document.createElement("div"); pop.className = "cardpop"; pop.innerHTML = `<img src="${cardFace(c)}" alt=""><small>${p === undefined ? "有人匿名用了" : `${this.names[p]}用了`}</small><span>${C.text}</span>`; this.tags.append(pop); snd("card"); if (p !== undefined) { this.face(p); void this.cheer(p, 1); } await this.sleep(1150); pop.classList.add("bye"); void this.sleep(260).then(() => pop.remove());
    if (c === "missile" && t) { this.look(t); await this.sleep(520); const m = (snd("fall"), this.prop("art:rocket", ART.rocket, 1.3)), v = this.node(t).p; await this.tween(520, (k) => { m.position.set(v.x, 15 * (1 - k * k) + 0.2, v.z); }); m.free(); this.boom(v); for (const h of Object.keys(this.houses)) if (this.node(h).p.distanceTo(v) < U * 1.6) this.syncLot(s, h); await this.sleep(650); return; }
    if (c === "monster" && t) { this.look(t); await this.sleep(480); const v = this.lotAt(t), m = this.prop("art:monster", ART.monster, 1.35); for (let i = 0; i < 2; i++) { await this.tween(420, (k) => m.position.set(v.x, 6 * (1 - k * k) * (i ? 0.6 : 1.6), v.z + 0.9)); this.boom(v); m.renderOrder = TOPMOST + 5; if (i) this.syncLot(s, t); await this.tween(120, (k) => m.size(1 + Math.sin(k * 3.14) * 0.12, 1 - Math.sin(k * 3.14) * 0.16)); } await this.sleep(460); await this.tween(320, (k) => { m.position.y = k * k * 9; }); m.free(); return; }
    if (x.street !== undefined) { const l = STREETS[x.street as number].tiles; this.look(l[Math.floor(l.length / 2)]); await this.sleep(560); const good = c === "angel" || c === "raise"; l.forEach((h) => { const v = this.lotAt(h); this.syncLot(s, h); if (c === "devil") this.boom(v); else { snd(good ? "good" : "bad"); this.wave(v, good ? "#ffc52e" : "#ff5b4a", 2.8); this.burst(V(v.x, 1.6, v.z), good ? ["#ffc52e", PAPER] : ["#ff5b4a", "#5d6275"], 9, 5, 7, 0.9); } }); await this.sleep(850); return; }
    if (t) { this.look(t); await this.sleep(480); this.sync(s, t); const v = TILES[t].price && s.props[t] ? this.lotAt(t) : this.node(t).p; if (c === "wreck") this.boom(v); else { snd("built"); this.wave(v, "#ffc52e"); this.puffs(v, 4, 1.4); this.burst(V(v.x, 1, v.z), ["#ffc52e", PAPER], 10, 5, 9, 0.9); } await this.sleep(560); return; }
    if (c === "doll") { /* 扫掉的东西当场消失，冒一团烟 */ const l = Object.keys(this.marks).filter((h) => { const old = this.marks[h]; this.syncMark(s, h); return this.marks[h] !== old; }); if (l.length) { this.look(l[0]); await this.sleep(420); snd("good"); for (const h of l) this.puffs(this.node(h).p, 5, 1.4); await this.sleep(560); return; } }
    if (o !== undefined && o !== p) { this.face(o); await this.sleep(460); await this.aura(o, !C.hostile); } else if (p !== undefined) await this.aura(p, true);
  }
}
/** 大小神仙用同一个样子，大的画大一点。 */
const looks = (k: string) => (/^(cai|fu|qiong|shuai)2$/.test(k) ? k.slice(0, -1) : k);
/** 每个人的头像。 */
export function portraits(n: number): string[] { const e = document.createElement("canvas"); e.width = e.height = 160; const x = e.getContext("2d")!; return Array.from({ length: n }, (_, i) => { x.clearRect(0, 0, 160, 160); const old = use(x); seed(i + 21); head(i, 80, 80, 78); if (old) use(old); return e.toDataURL("image/png"); }); }
export type { Path };
