/** 原作的演出：念咒、揭晓、八种法术各自的效果、扣血、补石头。只用已经公开的事件，别人看不到的东西不会提前露出来。 */
import { targets, type WhatEvent, type WhatView } from "../../../../packages/abraca/src/what.ts";
import type { RoomSnapshot } from "../../../../packages/abraca/src/protocol.ts";
import { haptic } from "../feel/index.ts";
import { DIE, spikes, TINT } from "./art.tsx";
import { SPELL } from "./text.ts";
import { Rig, type Box } from "./rig.ts";
import { cue, type Cue } from "./sfx.ts";

type Snap = RoomSnapshot<WhatView, { easy: boolean; last: boolean }>;
type Cast = Extract<WhatEvent, { t: "cast" }>;
const VOICE: Record<number, Cue> = { 1: "dragon", 2: "ghost", 3: "dream", 4: "owl", 5: "bolt", 6: "snow", 7: "fire", 8: "potion" };
const FIRE = ["#e5432f", "#f9bd31", "#f2762a"], ICE = ["#ffffff", "#9dd5df", "#3a57b7"], SMOKE = ["#1d2149", "#434a86", "#fff0d2"], STARS = ["#f9bd31", "#fff0d2", "#e5432f"], LOVE = ["#e5432f", "#f48da0"];
/** 念错了炸开的那一下，和封面同一个形状 */
const BOOM = `<svg viewBox="-100 -100 200 200"><polygon points="${spikes(13, 86, .7, .3)}" fill="#f9bd31"/><polygon points="${spikes(13, 62, .72, .16)}" fill="#fff0d2"/></svg>`;
const dieHtml = (n: number) => `<svg viewBox="0 0 100 100">${DIE[n]!.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#e5432f"/>`).join("")}</svg>`;

export class WhatShow extends Rig<Snap> {
  private art(n: number) { return this.copy(`[data-spell="${n}"] .ab-spell-art`)?.outerHTML ?? ""; }
  private seat(i: number) { return this.q(`[data-seat="${i}"]`); }
  private face(i: number) { return this.box(this.seat(i)?.querySelector(".ab-wizard")); }
  private life(i: number) { return this.box(this.seat(i)?.querySelector(".ab-hearts")); }
  private plate(n: number, own: boolean) { const c = TINT[n]!; return `<div class="ab-plate" data-own="${own}" style="--c:${c[0]};--d:${c[1]}">${this.art(n)}<b>${n}</b><strong>${SPELL[n]!.name}</strong></div>`; }

  before = async (old: Snap, next: Snap, show: (s: Snap) => void) => {
    const a = old.view, b = next.view; if (!a || !b || a.round !== b.round || a.phase !== "play") return;
    const last = a.log.at(-1)?.id ?? -1; let now = structuredClone(a);
    const set = (f: (v: WhatView) => void) => { now = structuredClone(now); f(now); show({ ...old, players: next.players, view: now }); };
    for (const e of b.log.filter(x => x.id > last)) {
      if (e.t === "cast") await this.cast(e, now, next, set);
      else if (e.why === "stop") { cue("stop"); this.float(this.face(e.seat), "收手", "plain"); await this.wait(420); }
    }
    if (b.phase !== "play") await this.wait(500);
  };
  private cast = async (e: Cast, a: WhatView, next: Snap, set: (f: (v: WhatView) => void) => void) => {
    const mine = next.players[e.seat]?.id === next.mySeat, mid = this.box(".ab-stage"), from = mine ? this.box(`[data-spell="${e.n}"]`) : this.face(e.seat); if (!mid || !from) return;
    const size = Math.min(132, Math.max(92, mid.h * .96)), spot: Box = { x: mid.x, y: mid.y, w: size, h: size };
    // 1 念咒：法术牌飞到桌子中间，先吊一下胃口
    this.dim(true); cue("chant"); if (mine) haptic("tap"); this.pop(this.seat(e.seat)?.querySelector(".ab-wizard") ?? null, 1.2);
    const plate = this.put(this.plate(e.n, mine), "ab-chant", from, size);
    await this.fly(plate, from, spot, { ms: 380, arc: 46, k0: .4, k1: 1, spin: 360 });
    const rack = this.seat(e.seat)?.querySelector(".ab-rack") ?? null; cue("drum");
    void this.play(rack, [0, 1, -1, 1, -1, 1, 0].map(k => ({ transform: `rotate(${k * .5}deg) translateY(${-Math.abs(k) * 1.5}px)` })), 460, { fill: "none", easing: "linear" });
    await this.play(plate, [0, 1, -1, 1.6, -1.6, 2, 0].map(k => ({ transform: `translate(-50%,-50%) rotate(${k * 2}deg) scale(${1 + Math.abs(k) * .025})` })), 460, { easing: "linear" });
    const roll = async () => { if (e.roll) await this.roll(spot, e.roll); };
    if (!e.ok) {
      cue("miss"); haptic("error"); plate.dataset.miss = ""; this.boom(spot, size * 2.5, plate); this.soot(e.seat); this.shake(this.q(".ab-table"), 8, 380); this.bits?.burst("chip", spot.x, spot.y, { count: 26, colors: ["#1d2149", "#e5432f", "#fff0d2"], speed: 520, size: 12, life: 800 });
      this.float({ ...spot, y: spot.y - 6 }, "出包啦！", "bad", true);
      void this.play(plate, [{ transform: "translate(-50%,-50%)", opacity: 1 }, { transform: "translate(-50%,-50%) rotate(-10deg) scale(1.06)", opacity: 1, offset: .2 }, { transform: "translate(-50%,40%) rotate(24deg) scale(.6)", opacity: 0 }], 820, { easing: "ease-in" });
      await this.wait(560); await roll(); this.hurt(e, set, v => { for (const s of v.seats[e.seat]!.stones) if (!e.foul && !s.not.includes(e.n)) s.not.push(e.n); }); await this.wait(620); await this.fallen(e); this.clear(); return;
    }
    // 2 念中：石头翻过来，砸到法术牌上
    const src = this.seat(e.seat)?.querySelector<HTMLElement>(`[data-stone="${e.stone}"]`) ?? null, at = this.box(src);
    if (src && at) {
      const c = TINT[e.n]!, card = document.createElement("div"); card.className = "ab-turn"; card.innerHTML = `<span class="ab-stone" data-n="${e.n}" style="--c:${c[0]};--d:${c[1]};--l:${c[2]}"><span class="ab-stone-in">${this.art(e.n)}<b>${e.n}</b></span></span>`;
      if (src.dataset.n === "?") { const back = src.cloneNode(true) as HTMLElement; back.classList.add("back"); card.append(back); }
      card.style.setProperty("--fs", at.w + "px"); const fly = this.put(card, "ab-flystone", at, at.w); src.style.visibility = "hidden";
      if (src.dataset.n === "?") { cue("flip"); void this.play(card, [{ transform: "rotateY(180deg)" }, { transform: "rotateY(0deg)" }], 380); await this.play(fly, [{ transform: "translate(-50%,-50%) scale(1)" }, { transform: "translate(-50%,-90%) scale(1.45)" }], 380); }
      await this.fly(fly, src.dataset.n === "?" ? { ...at, y: at.y - at.h * .4 } : at, spot, { ms: 300, arc: 30, k0: src.dataset.n === "?" ? 1.45 : 1, k1: .9 }); fly.remove(); src.style.visibility = "";
    }
    cue("hit"); haptic(mine ? "success" : "tap"); this.bits?.burst("star", spot.x, spot.y, { count: 16, colors: STARS, speed: 300, size: 8, life: 620 }); this.pop(plate.firstElementChild, 1.18);
    set(v => { const s = v.seats[e.seat]!; s.stones = s.stones.filter(x => x.id !== e.stone); v.cast.push(e.n); v.chain = e.n; });
    await this.wait(260); if (e.roll) await roll();
    // 3 法术效果
    void this.play(plate, [{ transform: "translate(-50%,-50%)", opacity: 1 }, { transform: "translate(-50%,-50%) scale(.72)", opacity: 0 }], 260); cue(VOICE[e.n]!);
    await this.effect(e, a, spot); this.hurt(e, set, v => { if (e.owl) { v.vault--; v.seats[e.seat]!.secrets++; } });
    if (e.n === 4 && !e.owl) this.float(spot, "秘密石拿完了", "plain"); if ((e.n === 3 || e.n === 8) && !e.heal) this.float(this.life(e.seat), "已经满血", "plain");
    await this.wait(e.hurt.length || e.heal ? 560 : 300); await this.fallen(e); this.clear();
  };
  private clear() { this.dim(false); this.layer?.replaceChildren(); this.root()?.querySelectorAll<HTMLElement>("[data-soot]").forEach(x => { delete x.dataset.soot; }); }
  private boom(at: Box, w: number, under: HTMLElement) { const b = this.put(BOOM, "ab-boom", at, w); this.layer?.insertBefore(b, under); void this.play(b, [{ transform: "translate(-50%,-50%) scale(.15) rotate(-30deg)", opacity: 1 }, { transform: "translate(-50%,-50%) scale(1.12) rotate(4deg)", opacity: 1, offset: .22 }, { transform: "translate(-50%,-50%) scale(1)", opacity: 1, offset: .72 }, { transform: "translate(-50%,-50%) scale(1.25)", opacity: 0 }], 900); }
  /** 炸完脸上一层灰，演完再擦掉 */
  private soot(i: number) { const s = this.seat(i); if (s) s.dataset.soot = ""; }
  private hurt(e: Cast, set: (f: (v: WhatView) => void) => void, more: (v: WhatView) => void) {
    set(v => { for (const [i, d] of e.hurt) v.seats[i]!.hp -= d; v.seats[e.seat]!.hp += e.heal; more(v); });
    if (e.hurt.length) cue("hurt"); if (e.heal) cue("heal");
    for (const [i, d] of e.hurt) { const b = this.life(i); this.float(b, "−" + d, "bad"); this.shake(this.seat(i), 6); if (b) this.bits?.burst("chip", b.x, b.y, { count: 5 + d * 3, colors: LOVE, speed: 170, size: 6, life: 560 }); if (i === e.seat || this.seat(i)?.dataset.me !== undefined) haptic("error"); }
    if (e.heal) { const b = this.life(e.seat); this.float(b, "+" + e.heal, "good"); if (b) this.bits?.burst("heart", b.x, b.y, { count: 5 + e.heal * 2, colors: LOVE, speed: 90, size: 6, life: 800, width: b.w }); }
  }
  private fallen = async (e: Cast) => { for (const i of e.out) { const s = this.seat(i), b = this.face(i); if (!s || !b) continue; cue("out"); s.dataset.fall = ""; this.bits?.burst("puff", b.x, b.y, { count: 6, colors: SMOKE, speed: 130, size: 9, life: 700 }); this.float(this.box(s), "倒下了", "bad", true); await this.wait(700); } };
  private roll = async (spot: Box, n: number) => {
    const die = this.put(dieHtml(1 + Math.floor(Math.random() * 3)), "ab-die", { x: spot.x, y: spot.y }), to = { ...spot, y: spot.y + 2 }; cue("dice"); let i = 0;
    const flip = () => { i++; if (!die.isConnected) return; die.innerHTML = dieHtml(i >= 7 ? n : 1 + (n + i) % 3); if (i < 7) void this.wait(55 + i * 12).then(flip); }; flip();
    await this.play(die, [{ transform: "translate(-50%,-50%) translate(150px,60px) rotate(-420deg) scale(.7)" }, { transform: "translate(-50%,-50%) translate(60px,-46px) rotate(-200deg) scale(1.05)", offset: .35 }, { transform: "translate(-50%,-50%) translate(16px,8px) rotate(-60deg)", offset: .62 }, { transform: "translate(-50%,-50%) translate(4px,-12px) rotate(-14deg)", offset: .8 }, { transform: "translate(-50%,-50%) rotate(0)" }], 760, { easing: "linear" });
    die.innerHTML = dieHtml(n); this.pop(die.firstElementChild, 1.2); this.float({ ...to, y: to.y - 46 }, n + " 点", "gold", true); await this.wait(480); void this.play(die, [{ opacity: 1 }, { opacity: 0 }], 200).then(() => die.remove());
  };
  /** 八种法术，一种一个样子 */
  private effect = async (e: Cast, a: WhatView, c: Box) => {
    const me = this.face(e.seat) ?? c, aim = targets(a, e.seat, e.n).flatMap(i => { const b = this.face(i); return b ? [b] : []; }), root = this.root()!, W = root.clientWidth, art = this.art(e.n), d = this.bits;
    if (e.n === 1) {
      const ys = aim.map(b => b.y), y = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : c.y, big = this.put(art, "ab-beast", { x: W + 110, y }, 210); this.shake(this.q(".ab-table"), 6, 900);
      const go = this.play(big, [{ transform: "translate(-50%,-50%) scale(.9)" }, { transform: `translate(-50%,-50%) translateX(${-W * .55}px) translateY(-14px) scale(1.12)`, offset: .45 }, { transform: `translate(-50%,-50%) translateX(${-W - 260}px) scale(1)` }], 1000, { easing: "ease-in-out" });
      for (let k = 0; k < 7; k++) { await this.wait(110); for (const b of aim) d?.burst("flame", W - k * W / 6, b.y, { count: 4, colors: FIRE, speed: 130, size: 14, life: 600, height: 34 }); } await go; big.remove();
    } else if (e.n === 2) {
      await Promise.all(aim.map(async (b, k) => { const g = this.put(art, "", c, 62); await this.wait(k * 90); await this.play(g, Array.from({ length: 13 }, (_, i) => { const t = i / 12; return { transform: `translate(-50%,-50%) translate(${(b.x - c.x) * t + Math.sin(t * 9) * 16}px,${(b.y - c.y) * t}px) scale(${.6 + t * .5})`, opacity: t > .85 ? .75 : 1 }; }), 640, { easing: "ease-in-out" }); d?.burst("puff", b.x, b.y, { count: 5, colors: ["#6d4db3", "#c3b1ea"], speed: 90, size: 11 }); void this.play(g, [{ opacity: .8 }, { opacity: 0 }], 200); }));
    } else if (e.n === 3) {
      const m = this.put(art, "", c, 96); await this.fly(m, c, { ...me, y: me.y - 46 }, { ms: 460, k1: .85, arc: 20 }); d?.burst("star", me.x + 20, me.y - 30, { count: 14, colors: ["#fff0d2", "#9dd5df", "#f9bd31"], speed: 80, size: 7, life: 1000, gravity: 40, width: 120 });
      await this.play(m, [{ transform: "translate(-50%,-50%) scale(.85)" }, { transform: "translate(-50%,-50%) scale(.9) rotate(-14deg)", offset: .5 }, { transform: "translate(-50%,-40%) scale(.7)", opacity: 0 }], 620);
    } else if (e.n === 4) {
      const v = this.box(".ab-vault") ?? c, bird = this.put(art, "", c, 84); await this.fly(bird, { ...c }, { ...v, y: v.y - 26 }, { ms: 380, arc: 40, k1: .8 });
      if (e.owl) { const box = document.createElement("span"); box.className = "ab-loot"; const s = this.copy(".ab-vault .ab-stone"); if (s) { s.removeAttribute("data-stone"); box.append(s); } bird.append(box); cue("flip"); }
      const to = { ...me, x: me.x + 6, y: me.y - 10 }; await this.play(bird, Array.from({ length: 13 }, (_, i) => { const t = i / 12; return { transform: `translate(-50%,-50%) translate(${(to.x - v.x) * t}px,${(to.y - v.y + 26) * t - Math.sin(Math.PI * t) * 50}px) scale(${.8 - t * .15}) rotate(${Math.sin(t * 12) * 7}deg)`, opacity: t > .95 ? 0 : 1 }; }), 720, { easing: "ease-in-out" });
    } else if (e.n === 5) {
      const svg = `<svg width="${W}" height="${root.clientHeight}">${aim.map(b => { const n = 6, pt = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = i && i < n ? (i % 2 ? 1 : -1) * (14 + Math.random() * 12) : 0; return `${c.x + (b.x - c.x) * t + w},${c.y + (b.y - c.y) * t}`; }).join(" "); return `<polyline points="${pt}" fill="none" stroke="#1d2149" stroke-width="15" stroke-linejoin="round"/><polyline points="${pt}" fill="none" stroke="#f9bd31" stroke-width="8" stroke-linejoin="round"/>`; }).join("")}</svg>`;
      const cloud = this.put(art, "", c, 110), bolt = this.put(svg, "ab-full", { x: 0, y: 0 }); this.shake(this.q(".ab-table"), 7, 420); for (const b of aim) d?.burst("star", b.x, b.y, { count: 9, colors: ["#f9bd31", "#fff0d2"], speed: 210, size: 8 });
      await this.play(bolt, [{ opacity: 0 }, { opacity: 1, offset: .08 }, { opacity: .15, offset: .3 }, { opacity: 1, offset: .42 }, { opacity: 1, offset: .74 }, { opacity: 0 }], 620, { easing: "linear" }); void this.play(cloud, [{ opacity: 1 }, { opacity: 0 }], 200);
    } else if (e.n === 6) {
      for (const b of aim) { const row = this.box(this.root()!.querySelector(`[data-seat="${targets(a, e.seat, 6)[0]}"]`)) ?? b, dx = row.x - c.x, dy = row.y - c.y, ang = Math.atan2(dy, dx), far = Math.hypot(dx, dy);
        for (let k = 0; k < 8; k++) { d?.burst("snow", c.x, c.y, { count: 6, colors: ICE, speed: far * 2.7, angle: ang, spread: .5, size: 10, life: 620, drag: 1.4, gravity: 0, width: 40, height: 20 }); await this.wait(70); }
        const frost = this.put("", "ab-frost", row); frost.style.width = row.w + "px"; frost.style.height = row.h + "px"; void this.play(frost, [{ opacity: 0, transform: "translate(-50%,-50%) scaleX(.4)" }, { opacity: 1, transform: "translate(-50%,-50%)", offset: .3 }, { opacity: 1, transform: "translate(-50%,-50%)", offset: .7 }, { opacity: 0, transform: "translate(-50%,-50%)" }], 900); d?.burst("snow", row.x, row.y, { count: 14, colors: ICE, speed: 150, size: 9, width: row.w * .7 }); await this.wait(240); }
    } else if (e.n === 7) {
      for (const b of aim) { const ang = Math.atan2(b.y - c.y, b.x - c.x) * 180 / Math.PI, inner = `<div style="transform:rotate(${ang}deg)">${art}</div>`, f = this.put(inner, "", c, 92); void (async () => { for (let k = 0; k < 6; k++) { await this.wait(60); const p = this.box(f); if (p) d?.burst("flame", p.x, p.y, { count: 4, colors: FIRE, speed: 60, size: 11, life: 460 }); } })(); await this.fly(f, c, b, { ms: 440, arc: 34, k1: .8 }); f.remove(); d?.burst("flame", b.x, b.y, { count: 22, colors: FIRE, speed: 260, size: 15, life: 620, gravity: 40 }); this.shake(this.q(".ab-table"), 5); await this.wait(120); }
    } else {
      const b = this.life(e.seat) ?? me, p = this.put(art, "", c, 86); await this.fly(p, c, { ...b, y: Math.max(76, b.y - 58) }, { ms: 420, arc: 20, k1: .8 }); void this.play(p, [{ transform: "translate(-50%,-50%) scale(.8)" }, { transform: "translate(-50%,-50%) scale(.8) rotate(125deg)", offset: .35 }, { transform: "translate(-50%,-50%) scale(.8) rotate(125deg)", offset: .85 }, { transform: "translate(-50%,-50%) scale(.6) rotate(125deg)", opacity: 0 }], 640);
      for (let k = 0; k < 6; k++) { await this.wait(80); d?.burst("bubble", b.x + 14, b.y - 34, { count: 4, colors: ["#f48da0", "#3f9a5f"], speed: 70, angle: Math.PI / 2, spread: 1, size: 8, gravity: 130, life: 520 }); } await this.wait(120);
    }
  };
  after = async (old: Snap | null, next: Snap) => {
    const b = next.view, a = old?.view; if (!b || b.phase !== "play") return; const fresh = !a || a.round !== b.round || a.phase !== "play"; if (fresh && b.log.length) return;
    const pool = this.box(".ab-pool"), had = new Set(fresh ? [] : a.seats.flatMap(s => s.stones.map(x => x.id))), moves: Promise<void>[] = []; let k = 0;
    b.seats.forEach(s => s.stones.forEach(x => { if (had.has(x.id)) return; const el = this.q(`.ab-rack [data-stone="${x.id}"]`), to = this.box(el); if (!el || !to || !pool) return; const d = k++ * (fresh ? 38 : 90); moves.push(this.play(el, [{ transform: `translate(${pool.x - to.x}px,${pool.y - to.y}px) scale(.6) rotate(-40deg)`, opacity: 0 }, { opacity: 1, offset: .15 }, { transform: "translateY(-6px) scale(1.06)", opacity: 1, offset: .82 }, { transform: "none", opacity: 1 }], 420, { delay: d, fill: "backwards" })); }));
    if (moves.length) cue("deal"); await Promise.all(moves);
    if ((fresh || a.turn !== b.turn) && next.players[b.turn]?.id === next.mySeat) { cue("turn"); haptic("turn"); this.pop(this.q(".ab-status span"), 1.08); }
  };
}
