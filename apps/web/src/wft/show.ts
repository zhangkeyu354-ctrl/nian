import * as THREE from "three";
import { haul, isAt, on, seen, top, type Board } from "../../../../packages/wandering-towers/src/board.ts";
import type { Event, Pots, View } from "../../../../packages/wandering-towers/src/engine.ts";
import { last } from "../../../../packages/wandering-towers/src/pace.ts";
import { SPELLS, type SpellId } from "../../../../packages/wandering-towers/src/data.ts";
import { BIG, GROUND, LAYER, Stage, TALL, TINT, V } from "./scene.ts";
import { ease } from "./fx.ts";
import { cue } from "./sfx.ts";

/** 界面上跟着演出一步步变的数字 */
export interface Hud { turn: number; pots: Pots[]; home: number[]; /** 正亮在桌上的牌或法术 */ card: { id: number; seat: number; card?: number; spell?: SpellId } | null; /** 顶上一句话 */ flash: { id: number; text: string; tone: "mine" | "gold" | "bad" } | null; busy: boolean; /** 桌面已经演到哪个事件 */ seq: number }
type E<K extends Event["k"]> = Extract<Event, { k: K }>;
export const potsEl = (side: number) => document.querySelector<HTMLElement>(`[data-wft-pots="${side}"]`);

/** 把事件一件件演出来。演的时候自己留一份桌面，演完再对上服务器的。 */
export class Show {
  hud: Hud; private b: Board; private busy = false; private next: View | null = null; private seen = 0; private view: View; private idle: (() => void)[] = [];
  constructor(readonly st: Stage, v: View, readonly me: number, readonly names: () => string[], readonly tint: (seat: number) => number, readonly paint: (h: Hud) => void, readonly rate = 1) { this.view = v; this.b = structuredClone(v.board); this.seen = v.seq; this.hud = this.fresh(v); st.sync(this.b, this.tints(v)); st.dim(this.dark(v), 0); paint(this.hud); }
  private tints(v: View) { return v.board.own.map(o => this.tint(o)); }
  private fresh(v: View): Hud { return { turn: v.turn, pots: structuredClone(v.pots), home: v.pots.map((_, i) => v.board.own.reduce((a, o, w) => a + +(o === i && v.board.wiz[w] === "in"), 0)), card: null, flash: null, busy: false, seq: v.seq }; }
  private put(x: Partial<Hud>) { this.hud = { ...this.hud, ...x }; this.paint(this.hud); }
  /** 天色：离获胜最近的那个人走到了几成 */
  private dark(v: View) { const b = v.board; return Math.min(1, .12 + .95 * Math.max(...v.pots.map((p, i) => { const all = b.own.filter(o => o === i).length, pots = p.full + p.spent + p.empty + p.hagEmpty + p.hagFull; return (b.own.reduce((a, o, w) => a + +(o === i && b.wiz[w] === "in"), 0) + pots - p.empty - p.hagEmpty) / Math.max(1, all + pots); })) ** .7); }
  push(v: View) { this.next = v; if (!this.busy) void this.run(); }
  done() { return this.busy ? new Promise<void>(f => this.idle.push(f)) : Promise.resolve(); }
  /** 跳过演出 */
  skip() { this.st.clock.flush(); }
  private async run() {
    this.busy = true; this.put({ busy: true }); const st = this.st; st.mark([]); st.preview(null); st.xray(false);
    while (this.next) {
      const v = this.next; this.next = null; const list = v.ev.filter(e => e.id > this.seen), long = list.reduce((a, e) => a + last(e), 0), lost = list.length && list[0].id > this.seen + 1 || long > 14_000 || document.hidden; this.seen = v.seq; this.view = v;
      if (!lost) for (const e of list) { st.clock.rate = (this.next ? 1.6 : 1) / this.rate; try { await this.act(e); } catch (x) { console.error(x); break; } }
      this.b = structuredClone(v.board); st.sync(this.b, this.tints(v), lost ? 0 : 220); st.dim(this.dark(v)); this.put({ ...this.fresh(v), card: this.hud.card, flash: this.hud.flash, busy: true });
    }
    st.focus(); st.xray(true); st.clock.rate = 1; this.busy = false; this.put({ busy: false }); for (const f of this.idle.splice(0)) f();
  }
  private async act(e: Event) {
    switch (e.k) {
      case "turn": return this.turn(e as Event & { seat: number }); case "play": return this.play(e); case "wiz": return this.wiz(e); case "tower": return this.tower(e); case "keep": return this.keep(e); case "fill": return this.fill(e); case "cast": return this.cast(e);
      default: { const k = this.st.clock; await k.wait(Math.min(300, last(e))); }
    }
  }
  private who(seat: number) { return seat === this.me ? "你" : this.names()[seat] ?? ""; }
  private flash(text: string, tone: "mine" | "gold" | "bad") { this.put({ flash: { id: this.seen + Math.random(), text, tone } }); }

  private async turn(e: { seat: number } & Event) { this.put({ turn: e.seat }); this.st.focus(); if (e.seat === this.me) { this.flash("轮到你了", "mine"); cue("turn"); } await this.st.clock.wait(last(e)); }
  private async play(e: E<"play">) { this.put({ card: { id: e.id, seat: e.seat, card: e.card } }); cue("card"); await this.st.clock.wait(last(e)); }

  /** 一个东西踩到某格顶上：有人就踩着帽子过去 */
  private bump(s: number, skip: number[]) { const list = on(this.b, s).filter(w => !skip.includes(w)); for (const w of list) { const g = this.st.wizards.get(w); if (g) { const y = g.scale.x; void this.st.clock.tw(260, k => { const q = Math.sin(k * Math.PI); g.scale.set(y * (1 + q * .16), y * (1 - q * .34), y * (1 + q * .16)); }, ease.line); } } return list.length > 0; }
  private async wiz(e: E<"wiz">) {
    const { st, b } = this, c = st.clock, go = [e.w, ...e.with], gs = go.map(w => st.wizards.get(w)!), tint = TINT[st.tints[e.w]], to = e.path.at(-1)!, mid = st.deck(e.from).lerp(st.deck(to), .5); st.focus(mid, e.path.length > 4 ? 1.35 : 1.7);
    // 蹲一下再跳
    await c.tw(190, k => gs.forEach(g => { const q = Math.sin(k * Math.PI / 2) * .22; g.scale.set(BIG * (1 + q * .5), BIG * (1 - q), BIG * (1 + q * .5)); }), ease.out); cue("hup");
    const old = go.map(w => b.wiz[w]); let from = gs.map(g => g.position.clone());
    for (let i = 0; i < e.path.length; i++) {
      const s = e.path[i], end = i === e.path.length - 1; if (end && e.enter) { await this.home(e, gs, from, go); return; }
      const busy = !end && on(b, s).some(w => !go.includes(w)), base = s === b.keep ? st.around(s) : st.deck(s).add(V(0, busy ? .95 : 0, 0)); let goal: THREE.Vector3[];
      if (end) { for (const w of go) b.wiz[w] = { s, l: top(b, s) }; goal = go.map(w => st.stand(w)!); for (const w of on(b, s)) if (!go.includes(w)) { const g = st.wizards.get(w), a = g?.position.clone(), z = st.stand(w)!; if (g && a) void c.tw(220, k => g.position.lerpVectors(a, z, k)); } } else goal = gs.map((_, j) => base.clone().add(V(j * .35, 0, j * .1)));
      const up = .5 + Math.max(0, goal[0].y - from[0].y) * .35, dir = Math.atan2(goal[0].x - from[0].x, goal[0].z - from[0].z);
      await c.tw(250, k => gs.forEach((g, j) => { const q = Math.max(0, Math.min(1, k * 1.15 - j * .08)); g.position.lerpVectors(from[j], goal[j], q); g.position.y += Math.sin(q * Math.PI) * up; const s2 = Math.sin(q * Math.PI); g.scale.set(BIG * (1 - s2 * .1), BIG * (1 + s2 * .16), BIG * (1 - s2 * .1)); g.rotation.y += (Math.sin(dir) * .9 - g.rotation.y) * .25; g.rotation.x = .16 * Math.cos(q * Math.PI); }), ease.line);
      if (!end && this.bump(s, go)) cue("boing", 0, 1 + i * .05); else cue("hop", 0, 1 + i * .06); st.fx.burst({ at: goal[0].clone().setY(goal[0].y + .05), n: end ? 9 : 5, color: "#f3e3cf", kind: "dust", speed: 1.1, flat: true, life: .4, size: .34, grav: -.3, drag: 4 }); st.fx.burst({ at: goal[0].clone().add(V(0, .3, 0)), n: 4, color: [tint, "#fff3c4"], speed: 1.3, life: .5, size: .22, grav: 2 }); from = goal;
    }
    void old; for (const g of gs) { const ry = g.rotation.y, home = st.face(to) * .6; void c.tw(260, k => { const q = (1 - k) * Math.sin(k * 12) * .18; g.scale.set(BIG * (1 + q), BIG * (1 - q), BIG * (1 + q)); g.rotation.x = 0; g.rotation.y = ry + (home - ry) * k; }, ease.line); } await c.wait(120);
  }
  /** 进城：大门透出光，巫师翻个跟头跳进去，满天烟花 */
  private async home(e: E<"wiz">, gs: THREE.Group[], from: THREE.Vector3[], go: number[]) {
    const { st, b } = this, c = st.clock, K = st.keep, u = K.userData, door = K.position.clone().add(V(0, .42, .82)), tint = TINT[st.tints[e.w]]; st.focus(K.position.clone().add(V(0, .6, 0)), 2.25); cue("gate");
    const q = u.door as THREE.Sprite, beam = st.sprite(st.glowT, "#ffcf86", .1, .5); beam.position.copy(door).add(V(0, .1, .25)); st.world.add(beam); const pool = st.flat(st.glowT, "#ffb04a", .1, .5); pool.position.copy(K.position).add(V(0, .05, 1.3)); st.world.add(pool);
    await c.tw(330, k => { q.scale.setScalar(2.6 + k * .7); beam.scale.set(1.2 * k, 1.9 * k, 1); pool.scale.set(2.6 * k, 3.6 * k, 1); u.body.scale.set(1 + .05 * Math.sin(k * 9), 1 - .05 * Math.sin(k * 9), 1); });
    cue("leap"); const turn = gs.map(g => g.rotation.y); let n = 0;
    await c.tw(430, k => gs.forEach((g, j) => { const t = Math.min(1, k * 1.05); g.position.lerpVectors(from[j], door, t); g.position.y += Math.sin(t * Math.PI) * 1.5; g.rotation.x = t * Math.PI * 2; g.rotation.y = turn[j] * (1 - t); g.scale.setScalar(BIG * (1 - .78 * t ** 2.4)); if (k > n / 12) { n++; st.fx.burst({ at: g.position.clone().add(V(0, .4, 0)), n: 3, color: [tint, "#ffe9a8"], speed: .6, life: .6, size: .26, grav: 1.5 }); } }), ease.line);
    gs.forEach((g, j) => { g.visible = false; g.rotation.set(0, 0, 0); g.scale.setScalar(BIG); b.wiz[go[j]] = "in"; }); const home = [...this.hud.home]; for (const w of go) home[b.own[w]]++; this.put({ home }); cue("home"); st.shake(.07);
    this.flash(`${this.who(b.own[e.w])}的巫师进城了`, b.own[e.w] === this.me ? "mine" : "gold"); st.fx.burst({ at: door, n: 34, color: [tint, "#ffe9a8", "#fff"], speed: 4.2, up: 1.4, life: .9, size: .36, grav: 4.5 }); st.fx.burst({ at: door, n: 12, color: "#ffc65a", kind: "glow", speed: 2, life: .7, size: .45, grav: 0 });
    void c.tw(620, k => { const z = Math.exp(-4 * k) * Math.sin(k * 20) * .2; u.body.scale.set(1 + z, 1 - z, 1 + z); }, ease.line); void c.tw(900, k => { beam.material.opacity = .5 * (1 - k); (pool.material as THREE.MeshBasicMaterial).opacity = .5 * (1 - k); q.scale.setScalar(3.3 - .7 * k); }).then(() => st.world.remove(beam, pool));
    for (let i = 0; i < 3; i++) void this.rocket(K.position.clone().add(V((i - 1) * 1.25, 1.2, -.2)), [tint, "#ffd76a", TINT[(st.tints[e.w] + 2) % 6]][i], i * 170); await c.wait(740);
  }
  private async rocket(at: THREE.Vector3, color: string, delay: number) { const { st } = this, c = st.clock; await c.wait(delay); const p = at.clone(); let n = 0; await c.tw(260, k => { p.y = at.y + k * 1.9; if (k > n / 7) { n++; st.fx.burst({ at: p, n: 2, color: "#ffe6ad", speed: .3, life: .35, size: .16, grav: 2 }); } }, ease.out); cue("pop", 0, .9 + Math.random() * .3); st.fx.burst({ at: p, n: 30, color: [color, color, "#fff"], speed: 4.4, up: .2, life: 1, size: .24, grav: 2.2, drag: 2.6, spread: .25 }); st.fx.burst({ at: p, n: 1, color, kind: "glow", speed: 0, life: .4, size: 2, grav: 0 }); }

  /** 塔抬起来走路，可能盖住人 */
  private async tower(e: E<"tower">) {
    const { st, b } = this, c = st.clock, to = e.path.at(-1)!, gs = e.ids.map(t => st.towers.get(t)!), ride = b.wiz.flatMap((p, w) => isAt(p) && p.s === e.s && p.l > e.c && seen(b, w) ? [{ w, l: p.l }] : []), keep = b.keep === e.s, far = st.deck(e.s).lerp(st.deck(to), .5).add(V(0, .5, -.3)); st.focus(far, e.path.length > 4 ? 1.3 : 1.62);
    const rides = ride.map(r => ({ g: st.wizards.get(r.w)!, off: st.stand(r.w)!.sub(st.deck(e.s, r.l)), tier: r.l - e.c })); if (keep) rides.push({ g: st.keep, off: V(), tier: e.ids.length }); haul(b, e.s, e.c, to); for (const r of e.rev) b.wiz[r.w] = { s: e.s, l: r.l };
    const base = V().copy(gs[0].position), foot = gs[0].userData.legs as THREE.Group[], low = e.c === 0, LEG = .6; for (const g of gs) for (const q of g.userData.eyes) { q.userData.held = true; q.scale.set(1.25, 1.35, 1); } gs[0].userData.pool.visible = false; let lean = 0, sq = 1, roll = 0;
    // 整摞一起动：越往上晃得越厉害
    const pose = (p: THREE.Vector3) => { gs.forEach((g, i) => { const h = i * LAYER * sq; g.position.set(p.x + Math.sin(lean) * h * .7 + Math.sin(roll) * i * .1, p.y + h, p.z); g.userData.body.scale.set(1 + (1 - sq) * .45, TALL * sq, 1 + (1 - sq) * .45); g.userData.body.rotation.z = -lean - roll * .5; }); for (const r of rides) { const h = (r.tier * LAYER - (LAYER - .82 * TALL)) * sq; r.g.position.set(p.x + r.off.x + Math.sin(lean) * h * .7 + Math.sin(roll) * r.tier * .1, p.y + h, p.z + r.off.z); r.g.rotation.z = -lean * .8 - roll * .5; } };
    for (const r of e.rev) { let g = st.wizards.get(r.w); if (!g) { g = st.wizard(st.tints[r.w]); st.world.add(g); st.wizards.set(r.w, g); } g.visible = false; g.userData.ghost.visible = false; g.position.copy(st.stand(r.w)!); g.scale.set(BIG * 1.15, BIG * .4, BIG * 1.15); }
    cue("lift"); await c.tw(150, k => { sq = 1 - .15 * k; pose(base); }, ease.out); for (const l of foot) l.visible = true; for (const r of e.rev) st.wizards.get(r.w)!.visible = true; const at = base.clone();
    st.fx.burst({ at: base.clone().add(V(0, .1, 0)), n: 12, color: "#e9d5c0", kind: "dust", speed: 2.3, flat: true, life: .55, size: .5, grav: -.4, drag: 3.4, spread: .8 }); const pop = (g: THREE.Group, d: number) => void c.wait(d).then(() => { const y = g.position.y; st.fx.burst({ at: g.position.clone().add(V(0, .6, 0)), n: 9, color: ["#fff3c4", TINT[g.userData.tint]], speed: 1.8, life: .6, size: .26 }); cue("pop2"); void c.tw(420, k => { const j = Math.sin(Math.min(1, k * 1.25) * Math.PI); g.position.y = y + j * .5; const z = ease.spring(k); g.scale.set(BIG * (1.15 - .15 * z), BIG * (.4 + .6 * z), BIG * (1.15 - .15 * z)); }, ease.line); });
    await c.tw(270, k => { sq = .85 + .15 * k; at.y = base.y + LEG * k; pose(at); for (const l of foot) l.scale.y = Math.max(.05, k); }, ease.back); e.rev.forEach((r, i) => pop(st.wizards.get(r.w)!, 140 + i * 90));
    let from = at.clone(), dust = low ? .5 : .3; const cov = e.cov.length > 0 || e.hagCov;
    for (let i = 0; i < e.path.length; i++) {
      const s = e.path[i], end = i === e.path.length - 1, full = end ? cov : on(b, s).length > 0, goal = s === b.keep && !(keep && end) ? st.around(s).add(V(0, .9, 0)) : st.deck(s, end ? top(b, s) - e.ids.length : top(b, s)); if (s !== b.keep || keep) goal.setY((end ? GROUND + (top(b, s) - e.ids.length) * LAYER : st.height(top(b, s))) + LEG + (full ? end ? 1.15 : .8 : 0)); const arc = .12 + Math.abs(goal.y - from.y) * .18, ry = Math.atan2(goal.x - from.x, goal.z - from.z), sd = i % 2 ? 1 : -1;
      foot.forEach(l => { l.rotation.y = ry - gs[0].rotation.y; }); let hit = 0;
      await c.tw(300, k => { at.lerpVectors(from, goal, k); at.y += Math.abs(Math.sin(k * Math.PI * 2)) * .13 + Math.sin(k * Math.PI) * arc; roll = Math.sin(k * Math.PI) * .13 * sd; lean = Math.sin(k * Math.PI) * .07 * Math.sign(goal.x - from.x); pose(at); foot[0].children[0].rotation.x = Math.sin(k * Math.PI * 2) * .75; foot[1].children[0].rotation.x = -Math.sin(k * Math.PI * 2) * .5; if (k >= (hit + 1) / 2) { hit++; cue("step", 0, .92 + Math.random() * .16); if (!full) st.fx.burst({ at: at.clone().setY(at.y - LEG + .05), n: 4, color: "#e9d5c0", kind: "dust", speed: 1.2, flat: true, life: .4, size: dust, grav: -.3, drag: 4, spread: .5 }); } }, ease.line); if (!end && full) this.bump(s, []); from = goal;
    }
    roll = lean = 0; const seat = V().copy(st.spots[to]).setY(GROUND + (top(b, to) - e.ids.length) * LAYER), under = e.cov.map(w => st.wizards.get(w)).filter(g => g) as THREE.Group[];
    // 底下的人抬头一看，慌得直抖
    if (cov) { const sh = st.flat(st.glowT, "#000", 2.4, 1); (sh.material as THREE.MeshBasicMaterial).blending = THREE.NormalBlending; sh.position.copy(st.deck(to, top(b, to) - e.ids.length)).add(V(0, .04, 0)); st.world.add(sh); cue("gasp"); const x = under.map(g => g.position.x); await c.tw(330, k => { (sh.material as THREE.MeshBasicMaterial).opacity = k * .7; under.forEach((g, i) => { g.position.x = x[i] + Math.sin(k * 46 + i) * .045; g.rotation.x = -.32 * Math.min(1, k * 3); g.scale.y = BIG * (1 - .12 * k); }); at.copy(from).setY(from.y + .25 * k); pose(at); foot.forEach((l, i) => { l.children[0].rotation.x = Math.sin(k * 24 + i * 3) * .4; }); }, ease.line); st.world.remove(sh); }
    const high = at.clone(); await c.tw(cov ? 130 : 150, k => { at.lerpVectors(high, seat, k); pose(at); for (const l of foot) l.scale.y = 1 - k * .95; const gap = at.y - seat.y; if (cov && gap < BIG) under.forEach(g => { g.scale.y = Math.max(.08, gap * .9); }); }, ease.in);
    for (const l of foot) { l.visible = false; l.children[0].rotation.x = 0; } for (const g of under) { g.visible = false; g.rotation.set(0, 0, 0); g.scale.setScalar(BIG); } gs[0].userData.pool.visible = low || top(b, to) === e.ids.length; cue(cov ? "slam" : "set"); st.shake(cov ? .16 : .06);
    const p = seat.clone().add(V(0, .08, 0)); st.fx.burst({ at: p, n: cov ? 26 : 12, color: ["#f3e3cf", "#d9c2ad"], kind: "dust", speed: cov ? 3.6 : 2.2, flat: true, life: .6, size: cov ? .75 : .45, grav: -.5, drag: 3.2, spread: .9 }); if (cov) { st.fx.burst({ at: p.clone().add(V(0, .3, 0)), n: 16, color: ["#fff3c4", ...e.cov.map(w => TINT[st.tints[w]])], speed: 3.4, up: 1, life: .75, size: .32, spread: .9 }); this.ring(p, "#ffe2a6", 3.6, 380); }
    void c.tw(480, k => { sq = 1 - Math.exp(-4.2 * k) * Math.cos(k * 15) * .2; pose(seat); }, ease.line).then(() => { sq = 1; pose(seat); for (const g of gs) for (const q of g.userData.eyes) { q.userData.held = false; q.scale.set(1, 1, 1); } for (const r of rides) r.g.rotation.z = 0; }); await c.wait(cov ? 230 : 190);
  }
  ring(at: THREE.Vector3, color: string, size: number, ms: number) { const { st } = this, r = st.flat(st.ringT, color, .4); r.position.copy(at); st.world.add(r); void st.clock.tw(ms, k => { r.scale.setScalar(.4 + size * k); (r.material as THREE.MeshBasicMaterial).opacity = 1 - k; }, ease.out).then(() => st.world.remove(r)); }

  /** 药水装满：从盖住人的那座塔里冒出一团光，飞进自己的瓶子 */
  private async fill(e: E<"fill">) {
    const { st } = this, c = st.clock, tint = this.tint(e.side), color = e.hag ? "#b07cff" : TINT[tint], box = potsEl(e.side), pots = structuredClone(this.hud.pots), p = pots[e.side], slot = p.full + p.hagFull, to = box?.children[slot]?.getBoundingClientRect() ?? box?.getBoundingClientRect(), host = box?.closest(".wft-table") as HTMLElement | null;
    const at = e.s === null ? st.heart.clone().add(V(0, 1, 0)) : st.deck(e.s).add(V(0, .2, .3)); st.fx.burst({ at, n: 16, color: [color, "#fff"], kind: "glow", speed: 1.6, up: 2, life: .6, size: .42, grav: 3 }); cue("drop");
    if (to && host) { const r = host.getBoundingClientRect(), a = st.screen(at), x = to.left - r.left + to.width / 2, y = to.top - r.top + to.height / 2; await this.orb(host, a, { x, y }, color, 470); } else await c.wait(470);
    if (e.hag) { p.hagEmpty--; p.hagFull++; } else { if (e.why === "spring" && !p.empty) p.spent--; else p.empty--; p.full++; } this.put({ pots }); cue("fill"); await c.wait(last(e) - 560);
  }
  /** 一团光拖着尾巴在界面上飞 */
  private async orb(host: HTMLElement, a: { x: number; y: number }, z: { x: number; y: number }, color: string, ms: number) {
    const els = Array.from({ length: st_(this.st.tier) }, (_, i) => { const q = document.createElement("i"); q.className = "wft-orb"; q.style.setProperty("--c", color); q.style.width = q.style.height = 26 - i * 2.4 + "px"; host.append(q); return q; }), cx = (a.x + z.x) / 2 + (z.x < a.x ? 70 : -70), cy = Math.min(a.y, z.y) - 90; const at = (t: number) => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * cx + t * t * z.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * cy + t * t * z.y });
    await this.st.clock.tw(ms, k => els.forEach((q, i) => { const t = Math.max(0, k - i * .035), p = at(t); q.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`; q.style.opacity = String((1 - i / els.length) * (i && k >= 1 ? 0 : 1)); }), ease.both); for (const q of els) q.remove();
  }

  /** 一瓶药水飞到石台上空，倒过来倒光 */
  private async bottle(host: HTMLElement, a: { x: number; y: number }, to: THREE.Vector3, tint: number, dx: number) {
    const q = document.createElement("img"); q.src = `/assets/wft/p${tint}.webp`; q.className = "wft-vial"; host.append(q); await this.st.clock.tw(400, k => { const z = this.st.screen(to), x = a.x + (z.x + dx - a.x) * k, y = a.y + (z.y - a.y) * k - Math.sin(k * Math.PI) * 70; q.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${k * 500 * Math.sign(dx)}deg) scale(${.7 + k * .9})`; }, ease.out); void this.st.clock.tw(200, k => { q.style.opacity = String(1 - k); }).then(() => q.remove());
  }

  /** 城堡被四只渡鸦抬走 */
  private async keep(e: E<"keep">) {
    const { st, b } = this, c = st.clock, K = st.keep, a = K.position.clone(), z = st.deck(e.to), mid = a.clone().lerp(z, .5); b.keep = e.to; st.focus(mid, 1.45); cue("caw"); const crows = [[-.8, .5], [.8, .5], [-.7, -.6], [.7, -.6]].map(([x, y]) => ({ g: st.crow(1.25), x, y })); for (const q of crows) st.world.add(q.g); let y = 0; const ry = K.rotation.y, rz = st.face(e.to) * .6, face = Math.atan2(a.x - z.x, a.z - z.z);
    const pose = (k: number) => crows.forEach((q, i) => { q.g.position.set(K.position.x + q.x, K.position.y + 1.75 + (i % 2) * .15 + (1 - k) * 3, K.position.z + q.y + (1 - k) * (i - 1.5)); q.g.rotation.y = face; q.g.userData.flap(c.now / 42 + i); });
    await c.tw(260, pose, ease.out); cue("flap"); await c.tw(200, k => { y = k * .8; K.position.y = a.y + y; pose(1); K.rotation.z = Math.sin(k * 7) * .05; }); const path = Math.max(a.y, z.y) + 1;
    await c.tw(460, k => { K.position.lerpVectors(a, z, k); K.position.y = a.y + .8 + (z.y + .8 - a.y - .8) * k + Math.sin(k * Math.PI) * Math.max(.5, path - Math.max(a.y, z.y)); K.rotation.y = ry + (rz - ry) * k; K.rotation.z = Math.sin(k * Math.PI * 2) * .09; pose(1); }, ease.both); const h = K.position.clone();
    await c.tw(150, k => { K.position.lerpVectors(h, z, k); K.rotation.z = 0; pose(1); }, ease.in); cue("thud"); st.shake(.1); st.fx.burst({ at: z.clone().add(V(0, .08, 0)), n: 18, color: "#e9d5c0", kind: "dust", speed: 2.8, flat: true, life: .6, size: .6, grav: -.4, drag: 3.2, spread: .9 }); const bd = K.userData.body; void c.tw(480, k => { const q = Math.exp(-4 * k) * Math.cos(k * 16) * .14; bd.scale.set(1 + q, 1 - q, 1 + q); }, ease.line);
    void c.tw(700, k => crows.forEach((q, i) => { q.g.position.y += .05 + k * .09; q.g.position.x += (i % 2 ? 1 : -1) * .05 * k; q.g.userData.flap(c.now / 40 + i); q.g.scale.setScalar(1.25 * (1 - k * .9)); }), ease.line).then(() => crows.forEach(q => st.world.remove(q.g))); await c.wait(120);
  }

  /** 施法：药水飞到中间的石台，魔法阵亮起来，一道光射向目标 */
  private async cast(e: E<"cast">) {
    const { st, b } = this, c = st.clock, color = TINT[this.tint(e.seat)], host = potsEl(0)?.closest(".wft-table") as HTMLElement | null, x = e.args, aim = x.w !== undefined && isAt(b.wiz[x.w]) ? st.stand(x.w) : x.s !== undefined ? st.deck(x.s).add(V(0, .1, 0)) : null, R = st.heartR; this.put({ card: { id: e.id, seat: e.seat, spell: e.spell } }); st.focus(aim ? st.heart.clone().lerp(aim, .5) : st.heart.clone(), 1.5); cue("cast");
    const circle = st.flat(st.circleT, color, .1), core = st.flat(st.glowT, color, .1, .8); circle.position.copy(st.heart).add(V(0, .04, 0)); core.position.copy(circle.position); st.world.add(circle, core);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(1, .78, 1, 40, 1, true), new THREE.MeshBasicMaterial({ map: st.beamT, color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); cone.position.copy(circle.position); st.world.add(cone); const spin = c.now;
    void c.tw(1300, k => { const a = Math.min(1, k * 4.5), z = k > .72 ? 1 - (k - .72) / .28 : 1; circle.scale.setScalar(R * 2.1 * ease.back(a) * (1 + (1 - z) * .25)); circle.rotation.z = (c.now - spin) / 620; (circle.material as THREE.MeshBasicMaterial).opacity = z; core.scale.setScalar(R * 2.9 * a); (core.material as THREE.MeshBasicMaterial).opacity = z * .55; const h = Math.max(.01, Math.min(1, (k - .25) * 5)); cone.scale.set(R * .95, 3.6 * h, R * .95); cone.position.y = circle.position.y + 1.8 * h; cone.rotation.y = -k * 3; (cone.material as THREE.MeshBasicMaterial).opacity = k < .25 ? 0 : z * .95; }, ease.line).then(() => st.world.remove(circle, core, cone));
    const pots = structuredClone(this.hud.pots), box = potsEl(e.seat < pots.length ? e.seat : 0), heart = st.heart.clone().add(V(0, 1.1, 0));
    if (e.via === "pay" && e.pay && box && host) { const r = host.getBoundingClientRect(), p = pots[Math.min(e.seat, pots.length - 1)]; for (let i = 0; i < e.pay; i++) { const q = box.children[Math.max(0, p.full - 1 - i)]?.getBoundingClientRect() ?? box.getBoundingClientRect(); void c.wait(i * 90).then(() => this.bottle(host, { x: q.left - r.left + q.width / 2, y: q.top - r.top + q.height / 2 }, heart, this.tint(e.seat), i ? 20 : -20)).then(() => { st.fx.burst({ at: heart, n: 12, color: [color, "#fff"], speed: 2, life: .5, size: .3, grav: 1 }); cue("glass", 0, 1 + i * .12); }); } let cost = e.pay; while (cost && p.hagFull) { p.hagFull--; cost--; } while (cost && p.full) { p.full--; p.spent++; cost--; } this.put({ pots }); }
    await c.wait(560); cue("zap");
    if (aim) { const a = heart.clone(), z = aim.clone().add(V(0, .3, 0)); let n = 0; await c.tw(230, k => { const p = a.clone().lerp(z, k); p.y += Math.sin(k * Math.PI) * .9; while (n < k * 12) { n++; st.fx.burst({ at: p, n: 3, color: [color, "#fff"], speed: .5, life: .5, size: .34, grav: .5 }); } }, ease.in); this.ring(aim.clone().add(V(0, .06, 0)), color, 2.6, 520); const t = st.flat(st.circleT, color, .2); t.position.copy(aim).add(V(0, .05, 0)); st.world.add(t); void c.tw(900, k => { t.scale.setScalar(2.1 * Math.min(1, k * 5)); t.rotation.z = -k * 4; (t.material as THREE.MeshBasicMaterial).opacity = 1 - k; }, ease.line).then(() => st.world.remove(t)); st.fx.burst({ at: z, n: 14, color: [color, "#fff6cf"], speed: 1.8, up: 1, life: .7, size: .3 }); } else await c.wait(230); await c.wait(Math.max(0, last(e) - 790));
  }
  title(e: E<"cast">) { return SPELLS[e.spell].name; }
}
const st_ = (t: number) => t ? 7 : 3;
