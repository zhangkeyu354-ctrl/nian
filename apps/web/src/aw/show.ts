/** 续作的演出：猜身份、决斗、六种身份各自的效果、补牌。自己是谁，翻开之前画面里一直是牌背。 */
import { type WhoEvent, type WhoOptions, type WhoView } from "../../../../packages/abraca/src/who.ts";
import type { RoomSnapshot } from "../../../../packages/abraca/src/protocol.ts";
import { haptic } from "../feel/index.ts";
import { spikes } from "../ab/art.tsx";
import { Rig, type Box } from "../ab/rig.ts";
import { cue } from "../ab/sfx.ts";
import { HUE } from "./art.tsx";
import { ROLE } from "./text.ts";

type Snap = RoomSnapshot<WhoView, WhoOptions>;
type Hurt = [number, number][];
type Set = (f: (v: WhoView) => void) => void;
const SMOKE = ["#1d2149", "#fff0d2", "#6d4db3"], WAX = ["#f9bd31", "#fff0d2"], GEM = ["#e5432f", "#f48da0", "#fff0d2"], STARS = ["#f9bd31", "#fff0d2", "#e5432f"];
const BOOM = `<svg viewBox="-100 -100 200 200"><polygon points="${spikes(13, 86, .7, .3)}" fill="#f9bd31"/><polygon points="${spikes(13, 62, .72, .16)}" fill="#fff0d2"/></svg>`;
/** 三条脸从上到下的分界，和封面切在同一处 */
const CUT = [0, 41, 71, 100];

export class WhoShow extends Rig<Snap> {
  private seat(i: number) { return this.q(`[data-seat="${i}"]`); }
  private at(i: number, sel: string) { return this.box(this.seat(i)?.querySelector(sel)); }
  private art(n: number) { return this.copy(`[data-role="${n}"] .aw-art`)?.outerHTML ?? ""; }
  /** 能翻面的牌：先背后正。n 不给就只有背面 */
  private card(w: number, n?: number) {
    const box = document.createElement("div"), back = document.createElement("div"); box.className = "aw-flip"; box.style.setProperty("--w", w + "px"); back.className = "aw-flip-back"; const b = this.copy(".aw-deck .aw-card"); if (b) back.append(b); box.append(back);
    if (n) { const c = HUE[n]!, f = document.createElement("div"); f.className = "aw-flip-front"; f.innerHTML = `<span class="aw-card" style="--c:${c[0]};--d:${c[1]};--l:${c[2]}"><span class="aw-card-in">${this.art(n)}<b>${n}</b><strong>${ROLE[n]!.name}</strong></span></span>`; box.append(f); } return box;
  }
  /** 翻过来先是三条乱拼的脸，一条一条停住，停完才知道自己是谁 */
  private async spin(prop: HTMLElement, n: number) {
    const card = prop.querySelector(".aw-flip-front .aw-card-in"); if (!card) return; const box = document.createElement("div"); box.className = "aw-slices"; const other = [1, 2, 3, 4, 5, 6].filter(x => x !== n);
    for (let k = 0; k < 3; k++) { const top = CUT[k]!, h = CUT[k + 1]! - top, list = [other[k], other[(k + 2) % 5], other[(k + 3) % 5], other[(k + 1) % 5], n] as number[]; box.insertAdjacentHTML("beforeend", `<div style="top:${top}%;height:${h + .4}%"><div>${list.map(x => `<span style="--c:${HUE[x]![0]}">${this.art(x).replace("<svg ", `<svg data-top="${top}" `)}</span>`).join("")}</div></div>`); }
    box.querySelectorAll<SVGElement>("svg").forEach(s => { s.style.top = `calc(var(--w) * ${-1.2 * Number(s.dataset.top) / 100})`; }); card.append(box); await this.turn(prop); cue("drum");
    await Promise.all([...box.children].map((row, k) => this.play(row.firstElementChild, [{ transform: "translateX(0)" }, { transform: "translateX(-400%)" }], 420 + k * 190, { easing: "cubic-bezier(.2,.7,.3,1)" }).then(() => cue("tap")))); box.remove();
  }
  private boom(at: Box, w: number, under: HTMLElement, seat: number) { const b = this.put(BOOM, "ab-boom", at, w); this.layer?.insertBefore(b, under); const s = this.seat(seat); if (s) s.dataset.soot = ""; void this.play(b, [{ transform: "translate(-50%,-50%) scale(.15) rotate(-30deg)", opacity: 1 }, { transform: "translate(-50%,-50%) scale(1.12) rotate(4deg)", opacity: 1, offset: .22 }, { transform: "translate(-50%,-50%) scale(1)", opacity: 1, offset: .72 }, { transform: "translate(-50%,-50%) scale(1.25)", opacity: 0 }], 950); }
  private turn(prop: HTMLElement) { cue("flip"); return this.play(prop.firstElementChild, [{ transform: "rotateY(0) scale(1)" }, { transform: "rotateY(90deg) scale(1.14)", offset: .5 }, { transform: "rotateY(180deg) scale(1)" }], 460, { easing: "ease-in-out" }); }
  /** 把某人的牌拿到桌上：别人的本来就看得见，自己的是牌背 */
  private async bring(i: number, n: number, to: Box, w: number, open: boolean) {
    const el = this.seat(i)?.querySelector<HTMLElement>(".aw-hold .aw-card"), from = this.box(el) ?? to, p = this.put(this.card(w, n), "aw-play", from, w); if (el) el.style.visibility = "hidden"; if (open) (p.firstElementChild as HTMLElement).style.transform = "rotateY(180deg)";
    await this.fly(p, from, to, { ms: 420, arc: 34, k0: from.w / w }); return p;
  }
  before = async (old: Snap, next: Snap, show: (s: Snap) => void) => {
    const a = old.view, b = next.view; if (!a || !b || a.round !== b.round || a.phase !== "play") return;
    const last = a.log.at(-1)?.id ?? -1; let now = structuredClone(a); const set: Set = f => { now = structuredClone(now); f(now); show({ ...old, players: next.players, view: now }); }, mine = next.players.findIndex(p => p.id === next.mySeat), name = (i: number) => i === mine ? "我" : next.players[i]!.name;
    for (const e of b.log.filter(x => x.id > last)) {
      if (e.t === "guess") await this.guess(e, now, mine, name, set);
      else if (e.t === "duel") await this.duel(e, now, mine, name, set);
      else if (e.t === "dare") { cue("clash"); if (e.to === mine) haptic("turn"); const f = this.at(e.seat, ".ab-wizard"), t = this.at(e.to, ".ab-wizard"); this.float(f, "来决斗！", "bad", true); if (f && t) { const d = this.put(this.swords, "aw-swords", f, 54); await this.fly(d, f, t, { ms: 520, arc: 40, spin: 720 }); d.remove(); this.shake(this.seat(e.to), 7); } await this.wait(280); }
      else if (e.t === "refuse") { cue("stop"); this.float(this.at(e.seat, ".ab-wizard"), "不打！我来猜", "plain", true); await this.wait(700); }
    }
    if (b.phase !== "play") await this.wait(500); this.clear();
  };
  private get swords() { return `<svg viewBox="0 0 60 60"><g stroke-linecap="round"><path d="M12 12l34 34M48 12L14 46" stroke="#1d2149" stroke-width="10"/><path d="M12 12l34 34M48 12L14 46" stroke="#fff0d2" stroke-width="5"/><path d="M38 50l12-12M22 50L10 38" stroke="#e5432f" stroke-width="6"/></g></svg>`; }
  private clear() { this.dim(false); this.layer?.replaceChildren(); this.root()?.querySelectorAll<HTMLElement>(".aw-hold .aw-card").forEach(c => { c.style.visibility = ""; }); this.root()?.querySelectorAll<HTMLElement>("[data-soot]").forEach(x => { delete x.dataset.soot; }); }
  private hurt(list: Hurt, mine: number, set: Set, more?: (v: WhoView) => void) {
    set(v => { for (const [i, d] of list) v.seats[i]!.hp -= d; more?.(v); }); if (list.length) cue("hurt");
    for (const [i, d] of list) { const b = this.at(i, ".ab-hearts"); this.float(b, "−" + d, "bad"); this.shake(this.seat(i), 6); if (b) this.bits?.burst("puff", b.x, b.y - 8, { count: 3 + d * 2, colors: SMOKE, speed: 70, size: 8, life: 620, width: b.w * .7 }); if (i === mine) haptic("error"); }
  }
  private async gems(i: number, n: number, from: Box, set: Set) {
    const to = this.at(i, ".aw-gems"); if (!to) return; await Promise.all(Array.from({ length: n }, async (_, k) => { await this.wait(k * 150); const g = this.put(this.copy(".aw-gem")?.outerHTML ?? "", "aw-fly-gem", from, 40); await this.fly(g, from, to, { ms: 480, arc: 60, k1: .5, spin: 200 }); g.remove(); cue("gem"); this.bits?.burst("star", to.x, to.y, { count: 7, colors: GEM, speed: 130, size: 6 }); }));
    set(v => { v.seats[i]!.gems += n; }); this.float(to, "+" + n, "good");
  }
  private async away(p: HTMLElement, n: number, from: Box) {
    const deck = this.box(".aw-deck"), spot = n === 6 ? deck : this.box(`[data-role="${n}"]`); if (!spot) { p.remove(); return; }
    if (n === 6) { this.float({ ...from, y: from.y - 60 }, "洗回牌堆", "plain"); void this.play(p.firstElementChild, [{ transform: "rotateY(180deg)" }, { transform: "rotateY(0)" }], 320); }
    await this.fly(p, from, spot, { ms: 420, arc: 30, k1: .3, fade: true }); p.remove(); if (n === 6) { cue("deal"); this.shake(this.q(".aw-deck"), 5); }
  }
  private async fallen(out: number[], cards: WhoView, set: Set) {
    for (const i of out) { const s = this.seat(i), b = this.at(i, ".ab-wizard"); if (!s || !b) continue; cue("out"); s.dataset.fall = ""; this.bits?.burst("puff", b.x, b.y, { count: 6, colors: SMOKE, speed: 130, size: 9, life: 700 }); this.float(this.box(s), "倒下了", "bad", true); await this.wait(out.length > 2 ? 330 : 600); }
    if (out.length) set(v => { for (const i of out) { v.seats[i]!.card = null; } });
  }
  private spot() { const m = this.box(".ab-stage"); if (!m) return null; const w = Math.min(104, Math.max(74, m.h * .74)); return { x: m.x, y: m.y, w, h: w * 1.2 } as Box; }

  private guess = async (e: Extract<WhoEvent, { t: "guess" }>, a: WhoView, mine: number, name: (i: number) => string, set: Set) => {
    const c = this.spot(); if (!c) return; if (this.root()!.clientWidth < 600) c.x -= 20; this.dim(true); cue("chant"); if (e.seat === mine) haptic("tap"); this.pop(this.seat(e.seat)?.querySelector(".ab-wizard") ?? null, 1.2);
    // 1 喊出自己是谁，牌放到中间
    const root = this.root()!, bub = this.put("", "aw-claim", { x: Math.min(c.x + c.w * .5 + 82, root.clientWidth - 82), y: c.y - c.h * .18 }); bub.innerHTML = `<small>${name(e.seat).replace(/[<&]/g, "")}说</small><b>我是${ROLE[e.n]!.name}！</b>`; void this.play(bub, [{ transform: "translate(-50%,-50%) scale(.3)", opacity: 0 }, { transform: "translate(-50%,-50%) scale(1.1)", opacity: 1, offset: .7 }, { transform: "translate(-50%,-50%)", opacity: 1 }], 300);
    const p = await this.bring(e.seat, e.card, c, c.w, e.seat !== mine); if (e.seat === mine) await this.spin(p, e.card);
    else { cue("drum"); await this.play(p, [0, 1, -1, 1.6, -1.6, 2, 0].map(k => ({ transform: `translate(-50%,-50%) rotate(${k * 2}deg) scale(${1 + Math.abs(k) * .025})` })), 460, { easing: "linear" }); }
    if (!e.ok) {
      cue("miss"); haptic("error"); this.boom(c, c.w * 3.1, p, e.seat); this.shake(p, 9, 380); this.bits?.burst("chip", c.x, c.y, { count: 26, colors: ["#1d2149", "#e5432f", "#fff0d2"], speed: 520, size: 12, life: 800 }); this.float({ ...c, y: c.y + c.h * .34 }, `出包啦，是${ROLE[e.card]!.name}`, "bad", true); await this.wait(750);
      this.hurt(e.hurt, mine, set, v => { v.seats[e.seat]!.card = null; if (e.card !== 6) v.shown.push(e.card); }); await this.wait(420); await this.fallen(e.out, a, set); await this.away(p, e.card, c); this.clear(); return;
    }
    cue("hit"); haptic(e.seat === mine ? "success" : "tap"); this.bits?.burst("star", c.x, c.y, { count: 18, colors: STARS, speed: 300, size: 8, life: 640 }); this.pop(p.firstElementChild?.lastElementChild ?? null, 1.15); this.float({ ...c, y: c.y + c.h * .36 }, "猜中了！", "gold", true); await this.wait(420);
    set(v => { v.seats[e.seat]!.card = null; if (e.card !== 6) v.shown.push(e.card); }); await this.effect(e, c, mine, set); await this.fallen(e.out, a, set); await this.away(p, e.card, c); this.clear();
  };
  private effect = async (e: Extract<WhoEvent, { t: "guess" }>, c: Box, mine: number, set: Set) => {
    const targets = e.hurt.map(([i]) => i), W = this.root()!.clientWidth, face = this.at(e.seat, ".ab-wizard") ?? c, d = this.bits;
    if (e.n === 1) {
      const deck = this.box(".aw-deck") ?? c, to = { ...c, x: c.x + (c.x < W / 2 ? 0 : 0), y: c.y + 6 }, p = this.put(this.card(c.w, e.peek), "aw-play", deck, c.w); cue("dream"); await this.fly(p, deck, to, { ms: 460, arc: 40, k0: deck.w / c.w });
      if (e.peek) { await this.turn(p); this.float({ ...to, y: to.y - c.h * .62 }, "只有你看得到", "plain"); await this.wait(1100); await this.play(p.firstElementChild, [{ transform: "rotateY(180deg)" }, { transform: "rotateY(0)" }], 300); } else { await this.fly(p, to, { ...face, y: face.y + 10 }, { ms: 380, k1: .5 }); this.float(face, "偷看了一张", "plain"); await this.wait(650); }
      const cur = this.box(p) ?? to; p.style.transform = "translate(-50%,-50%)"; await this.fly(p, cur, deck, { ms: 380, k0: cur.w / c.w, k1: deck.w / c.w }); p.remove();
    } else if (e.n === 2 || e.n === 5) {
      cue(e.n === 2 ? "potion" : "ghost"); if (e.n === 5) d?.burst("chip", c.x, c.y, { count: 22, colors: ["#1d2149", "#e5432f"], speed: 280, size: 11, gravity: -60, life: 700 }); else d?.burst("bubble", c.x, c.y - 30, { count: 14, colors: ["#fff0d2", "#f2762a"], speed: 120, size: 9 }); await this.gems(e.seat, e.gem, c, set);
    } else if (e.n === 3) {
      cue("heal"); const b = this.at(e.seat, ".ab-hearts"); if (b && e.heal) { d?.burst("flame", b.x, b.y - 6, { count: 9, colors: WAX, speed: 60, size: 8, width: b.w }); this.float(b, "+1", "good"); } set(v => { v.seats[e.seat]!.hp += e.heal; }); await this.wait(260); cue("turn");
      await Promise.all(targets.map(async (i, k) => { await this.wait(k * 70); const t = this.at(i, ".ab-hearts"); if (!t) return; const bell = this.put(`<svg viewBox="0 0 60 40"><path d="M4 32h52l-4 6H8z" fill="#1d2149"/><path d="M10 32c0-28 40-28 40 0z" fill="#f9bd31"/><circle cx="30" cy="9" r="4" fill="#1d2149"/></svg>`, "", c, 50); await this.fly(bell, c, t, { ms: 400, arc: 30 }); bell.remove(); })); this.hurt(e.hurt, mine, set); await this.wait(450);
    } else if (e.n === 4) {
      cue("clash"); this.shake(this.q(".ab-table"), 7, 420); await Promise.all(targets.map(async (i, k) => { await this.wait(k * 80); const t = this.box(this.seat(i)); if (!t) return; const s = this.put(`<svg viewBox="0 0 120 40"><path d="M2 34C40 8 80 2 118 6 84 12 44 22 2 34z" fill="#fff0d2"/></svg>`, "", t, t.w * 1.05); await this.play(s, [{ transform: "translate(-50%,-50%) translate(40%,-40%) scale(.3)", opacity: 0 }, { transform: "translate(-50%,-50%) scale(1.1)", opacity: 1, offset: .5 }, { transform: "translate(-50%,-50%) translate(-20%,20%) scale(1)", opacity: 0 }], 340); s.remove(); })); this.hurt(e.hurt, mine, set); await this.wait(450);
    } else {
      cue("ghost"); cue("dragon"); const big = this.put(this.art(6), "", c, 190); void this.play(big, [{ transform: "translate(-50%,-50%) scale(.3)", opacity: .4 }, { transform: "translate(-50%,-60%) scale(1.5)", opacity: 1, offset: .4 }, { transform: "translate(-50%,-75%) scale(1.9)", opacity: 0 }], 1100); this.shake(this.q(".ab-table"), 8, 900); await this.wait(420); for (const i of targets) { const t = this.at(i, ".ab-wizard"); if (t) d?.burst("puff", t.x, t.y, { count: 6, colors: ["#fff0d2", "#c3b1ea", "#6d4db3"], speed: 140, size: 9 }); } this.hurt(e.hurt, mine, set); await this.wait(550);
    }
  };
  private duel = async (e: Extract<WhoEvent, { t: "duel" }>, a: WhoView, mine: number, name: (i: number) => string, set: Set) => {
    const c = this.spot(); if (!c) return; this.dim(true); cue("chant"); const gap = c.w * .62, L: Box = { ...c, x: c.x - gap }, R: Box = { ...c, x: c.x + gap };
    const [x, y] = await Promise.all([this.bring(e.seat, e.cards[0], L, c.w, e.seat !== mine), this.bring(e.to, e.cards[1], R, c.w, e.to !== mine)]); for (const [i, b] of [[e.seat, L], [e.to, R]] as const) { const t = this.put("", "aw-name", { x: b.x, y: b.y + c.h * .58 }); t.textContent = name(i); }
    cue("drum"); await this.wait(420); if (e.seat === mine) await this.turn(x); if (e.to === mine) await this.turn(y);
    // 撞一下，谁小谁疼
    const lose = e.hurt.map(([i]) => i), draw = lose.length === 2; void this.play(x, [{ transform: "translate(-50%,-50%)" }, { transform: "translate(-75%,-50%) rotate(-10deg)", offset: .4 }, { transform: "translate(-28%,-50%) rotate(7deg)", offset: .62 }, { transform: "translate(-50%,-50%)" }], 620, { easing: "ease-in-out" }); await this.play(y, [{ transform: "translate(-50%,-50%)" }, { transform: "translate(-25%,-50%) rotate(10deg)", offset: .4 }, { transform: "translate(-72%,-50%) rotate(-7deg)", offset: .62 }, { transform: "translate(-50%,-50%)" }], 620, { easing: "ease-in-out" });
    cue("clash"); haptic(lose.includes(mine) ? "error" : "tap"); this.bits?.burst("star", c.x, c.y, { count: 20, colors: STARS, speed: 340, size: 9 }); this.shake(this.q(".ab-table"), 5);
    for (const [i, p] of [[e.seat, x], [e.to, y]] as const) if (lose.includes(i)) p.dataset.lose = ""; const win = e.gem ?? (draw ? -1 : lose[0] === e.seat ? e.to : e.seat);
    this.float({ ...c, y: c.y - c.h * .56 }, e.gem !== null ? `${ROLE[e.gem === e.seat ? e.cards[0] : e.cards[1]]!.name}专克${ROLE[e.gem === e.seat ? e.cards[1] : e.cards[0]]!.name}！` : draw ? "一样大，都疼" : `${name(win)}赢了`, "gold", true); await this.wait(720);
    this.hurt(e.hurt, mine, set, v => { for (const i of [e.seat, e.to]) v.seats[i]!.card = null; for (const n of e.cards) if (n !== 6) v.shown.push(n); }); await this.wait(420); if (e.gem !== null) await this.gems(e.gem, 1, c, set); await this.fallen(e.out, a, set); this.layer?.querySelectorAll(".aw-name").forEach(n => n.remove()); await Promise.all([this.away(x, e.cards[0], L), this.away(y, e.cards[1], R)]); this.clear();
  };
  after = async (old: Snap | null, next: Snap) => {
    const b = next.view, a = old?.view; if (!b || b.phase !== "play") return; const fresh = !a || a.round !== b.round || a.phase !== "play"; if (fresh && b.log.length) return;
    const last = fresh ? -1 : a.log.at(-1)?.id ?? -1, list = fresh ? b.seats.map((_, i) => i) : b.log.flatMap(e => e.t === "draw" && e.id > last ? [e.seat] : []), deck = this.box(".aw-deck"); if (list.length) cue("deal");
    await Promise.all(list.map((i, k) => { const el = this.seat(i)?.querySelector(".aw-hold .aw-card"), to = this.box(el); return el && to && deck ? this.play(el, [{ transform: `translate(${deck.x - to.x}px,${deck.y - to.y}px) scale(.6) rotate(-30deg)`, opacity: 0 }, { opacity: 1, offset: .15 }, { transform: "translateY(-6px) scale(1.05)", opacity: 1, offset: .82 }, { transform: "none", opacity: 1 }], 440, { delay: k * 90, fill: "backwards" }) : undefined; }));
    const wait = (v: WhoView) => v.dare ? v.dare.to : v.turn, me = next.players.findIndex(p => p.id === next.mySeat); if (wait(b) === me && (fresh || wait(a) !== me || a.dare?.refused !== b.dare?.refused)) { cue("turn"); haptic("turn"); this.pop(this.q(".ab-status span"), 1.08); }
  };
}
