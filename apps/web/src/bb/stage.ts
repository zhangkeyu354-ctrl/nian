import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { GEARS, RED, YEL, type Ev, type GearId, type Role, type Side, type Tag, type View, type WireView } from "../../../../packages/bomb-busters/src/engine.ts";
import type { BbSnapshot } from "../../../../packages/bomb-busters/src/protocol.ts";
import { beat } from "../../../../packages/bomb-busters/src/show.ts";
import { gearPic, pic, rolePic, roleName, short } from "./art.tsx";
import { calm } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { say, tell, type Name } from "./words.ts";

/** 桌子中间弹出来的大东西：开局、装备、约束、结局 */
export interface Pop { id: number; kind: "gear" | "word" | "win" | "boom"; img?: string; title: string; text?: string }
/** 正被指着的线，和报出来的数 */
export interface Focus { ids: number[]; text: string; tone: "ask" | "bad" }
type Spot = { stand: number; at: number; id: number };
type Cut = Spot & { c: WireView["c"]; v: number };

const wireIn = (v: View, id: number) => v.stands.flatMap(s => s.wires).find(w => w.id === id);
/** 线换了位置：位置照最新的，剪没剪、提示照画面上现有的 */
function moved(v: View, next: View, ids: number[]) {
  const old = new Map(v.stands.flatMap(s => s.wires).map(w => [w.id, w])); v.stands = v.stands.map((s, i) => ({ ...s, wires: next.stands[i].wires.map(w => { const o = old.get(w.id); return !o ? { ...w, cut: undefined } : ids.includes(w.id) ? { ...w, cut: o.cut, ...(w.cut && !o.cut ? { c: o.c, v: o.v } : {}) } : o; }) }));
}
/** 把一件事记到画面用的局面上；演完会换成服务器发来的正式局面。 */
function patch(v: View, e: Ev, next: View) {
  const n = e.v as number, p = v.players[e.p];
  switch (e.t) {
    case "go": v.step = "turn"; break; case "turn": v.actor = v.doer = e.p; v.need = null; v.step = next.step === "free" ? "free" : "turn"; break; case "who": case "snip": v.doer = e.t === "who" ? e.q as number : e.p; v.need = n; break;
    case "cut": for (const w of e.wires as Cut[]) { const x = wireIn(v, w.id); if (x) { x.cut = true; x.c = w.c; x.v = w.v; delete x.why; delete x.no; } } break;
    case "hint": { const w = wireIn(v, e.id as number), t = e.tag as Tag; if (w && !e.said && !w.tags.some(q => q.k === t.k && q.v === t.v)) w.tags = [...w.tags, t]; break; }
    case "aside": { const s = v.stands[e.stand as number]; s.side = [...s.side, e.tag as Side]; break; } case "tie": { const s = v.stands[e.stand as number]; s.links = [...s.links, { k: e.k as "eq", a: e.a as number, b: e.b as number }]; break; }
    case "dial": v.dial = e.left as number; break; case "valid": if (v.id !== 50 && !v.valid.includes(n)) v.valid = [...v.valid, n]; break; case "nano": if (v.nano) v.nano = { ...v.nano, pos: e.pos as number, dir: e.d as 1 }; break; case "walk": if (v.nano) v.nano = { ...v.nano, pos: e.pos as number }; break; case "turnaround": if (v.nano) v.nano = { ...v.nano, dir: e.dir as 1 }; break;
    case "open": { const i = v.gear.findIndex(g => g.id === e.id), to = next.gear.find(g => g.id === e.id); if (i >= 0) v.gear = v.gear.map((g, j) => j === i ? { ...g, open: true } : g); else if (to) v.gear = next.gear.map(g => v.gear.find(q => q.id && q.id === g.id) ?? (g.id === e.id ? { ...g, open: true, used: false } : g)); break; }
    case "newGear": v.gear = next.gear.filter(g => v.gear.some(q => q.id === g.id) || g.id === e.id).map(g => v.gear.find(q => q.id && q.id === g.id) ?? { ...g, used: false }); break;
    case "use": v.gear = v.gear.map(g => g.id === e.id ? { ...g, used: true } : g); if (e.seats) (e.seats as number[]).forEach(i => { v.players[i].used = false; }); break; case "again": v.gear = v.gear.map(g => g.id === "3-3" ? g : { ...g, used: false }); break; case "skill": if (p) p.used = true; break;
    case "top": v.top = n || null; break; case "num": v.nums = v.nums.map(c => c.v === n ? { ...c, up: false } : c); break; case "math": v.nums = v.nums.map(c => c.v === e.a || c.v === e.b ? { ...c, up: false } : c); break; case "refresh": v.nums = v.nums.map(c => ({ ...c, up: true })); break;
    case "oxy": if (e.full) { v.pool = n; break; } if (p && v.id !== 44) p.oxy = Math.max(0, p.oxy + n); else if (v.id === 44) v.pool = Math.max(0, v.pool + n); if (e.to !== undefined) v.players[e.to as number].oxy -= n; break;
    case "swap": moved(v, next, [(e.a as Spot).id, (e.b as Spot).id]); break; case "hook": moved(v, next, [(e.a as Spot).id]); break; case "grab": moved(v, next, [(e.to as Spot).id]); if (v.nano) v.nano = { ...v.nano, held: Math.max(0, v.nano.held - 1) }; break;
    case "cons": v.cons = { ...v.cons, cur: e.c as "A" }; break; case "took": case "rotate": case "freed": case "weak": v.cons = next.cons; v.players = v.players.map((q, i) => ({ ...q, cons: next.players[i].cons })); break; case "chal": v.chal = v.chal.map(c => c.id === e.id ? { ...c, done: true } : c); break;
    case "tick": if (!v.ticks.includes(e.key as string)) v.ticks = [...v.ticks, e.key as string]; break; case "cup": v.coffee = e.c as number; break; case "link": v.links = [...v.links, e.k as number]; break; case "heart": if (p) p.heart = e.stand as number; break; case "side": v.end = e.end as 0; break;
    case "card": v.players[e.p].cards = v.players[e.p].cards.filter(c => c.v !== n); v.players[e.to as number].cards = next.players[e.to as number].cards; break;
    case "win": case "boom": v.step = "over"; v.result = next.result; break;
  }
}
type R = { x: number; y: number; w: number; h: number };
class Rig {
  readonly layer: HTMLElement; readonly w: number; readonly h: number; private ox: number; private oy: number;
  constructor(readonly root: HTMLElement, readonly k: number) { this.layer = root.querySelector<HTMLElement>(".bb-layer")!; const r = this.layer.getBoundingClientRect(); this.ox = r.left; this.oy = r.top; this.w = r.width; this.h = r.height; }
  $(q: string) { return this.root.querySelector<HTMLElement>(q); }
  at(q: string): R | null { const r = this.$(q)?.getBoundingClientRect(); return r?.width ? { x: r.left - this.ox + r.width / 2, y: r.top - this.oy + r.height / 2, w: r.width, h: r.height } : null; }
  seat(i: number) { return this.at(`[data-hat="${i}"]`); }
  wire(id: number) { return this.at(`[data-wire="${id}"] .bb-body`); }
  tile(id: number) { return this.$(`[data-wire="${id}"] .bb-body`); }
  put(cls: string, r: R, w: number, h: number, html = "") { const n = document.createElement("span"); n.className = cls; n.innerHTML = html; Object.assign(n.style, { left: r.x - w / 2 + "px", top: r.y - h / 2 + "px", width: w + "px", height: h + "px" }); this.layer.append(n); return n; }
  run(n: Element | null | undefined, frames: Keyframe[], ms: number, o: { delay?: number; ease?: string; keep?: boolean; done?: () => void } = {}) { if (!n) return; const a = n.animate(frames, { duration: ms * this.k, delay: (o.delay ?? 0) * this.k, easing: o.ease ?? "cubic-bezier(.25,.8,.35,1)", fill: o.keep ? "none" : "both" }); a.onfinish = () => { o.done?.(); if (!o.keep) n.remove(); }; a.oncancel = () => { if (!o.keep) n.remove(); }; }
  /** 一张牌背从这里飞到那里 */
  fly(a: R | null, b: R | null, o: { delay?: number; ms?: number; cls?: string; html?: string; spin?: number; land?: () => void; w?: number; h?: number } = {}) {
    if (!a || !b) return; const w = o.w ?? 30, h = o.h ?? 42, n = this.put(o.cls ?? "bb-fly", a, w, h, o.html ?? '<img src="/assets/bb/w-h.webp" alt="">'), dx = b.x - a.x, dy = b.y - a.y, lift = Math.min(46, 14 + Math.hypot(dx, dy) * .12), s = o.spin ?? 200;
    const f = Array.from({ length: 13 }, (_, i) => { const t = i / 12, e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2; return { transform: `translate(${dx * e}px,${dy * e - Math.sin(Math.PI * e) * lift}px) rotate(${s * (1 - e)}deg) scale(${1 + Math.sin(Math.PI * e) * .22})`, opacity: t < .06 ? .2 : 1 }; }); this.run(n, f, o.ms ?? 420, { delay: o.delay, ease: "linear", done: o.land });
  }
  shake(n: Element | null | undefined, hard = 6) { this.run(n, [0, -hard, hard, -hard * .7, hard * .5, 0].map(x => ({ transform: `translateX(${x}px)` })), 380, { keep: true }); }
  bump(n: Element | null | undefined) { this.run(n, [{ transform: "none" }, { transform: "scale(1.14)", offset: .4 }, { transform: "none" }], 340, { keep: true }); }
  word(r: R | null, text: string, tone: string) { if (!r) return; const n = this.put("bb-word", r, 120, 28); n.textContent = text; n.dataset.tone = tone; this.run(n, [{ transform: "scale(.4)", opacity: 0 }, { transform: "scale(1.15)", opacity: 1, offset: .16 }, { transform: "none", opacity: 1, offset: .75 }, { transform: "translateY(-16px)", opacity: 0 }], 1100); }
  /** 纸屑、碎木片：硬边的小块，抛出去再落下 */
  bits(r: R | null, colors: string[], count: number, power = 60) { if (!r) return; for (let i = 0; i < count; i++) { const n = this.put("bb-bit", r, 5 + Math.random() * 5, 4 + Math.random() * 4), a = Math.random() * 6.28, d = power * (.4 + Math.random() * .8), x = Math.cos(a) * d, y = Math.sin(a) * d; n.style.background = colors[i % colors.length]; this.run(n, [{ transform: "none", opacity: 1 }, { transform: `translate(${x}px,${y - 14}px) rotate(${Math.random() * 400}deg)`, opacity: 1, offset: .55 }, { transform: `translate(${x * 1.15}px,${y + 26}px) rotate(${Math.random() * 700}deg)`, opacity: 0 }], 620 + Math.random() * 300, { ease: "cubic-bezier(.15,.7,.5,1)" }); } }
}
/** 钳子：两半绕着轴开合，尖头在 (0,0) */
const PLIERS = '<i class="l"><img src="/assets/bb/plier-l.webp" alt=""></i><i class="r"><img src="/assets/bb/plier-r.webp" alt=""></i>';
/** 剪之前的动作：钳子先伸过去。返回等多久再换成剪断的样子。 */
function before(S: Rig, e: Ev): number {
  if (e.t === "cut") {
    const list = e.wires as Cut[], many = list.length > 2, held = [...S.root.querySelectorAll<HTMLElement>(".bb-hover")]; held.forEach(h => { h.style.visibility = "hidden"; }); list.forEach((w, i) => {
      const r = S.wire(w.id); if (!r) return; const big = Math.max(34, Math.min(74, r.w * 2)), h = big * 2.3, y = r.y - r.h * .16, n = S.put("bb-pliers", { x: r.x, y: y + h * .46, w: 0, h: 0 }, big, h, PLIERS), lean = `rotate(${r.x * 2 < S.w ? -50 : 50}deg)`, up = `translate(${S.w * .18 + 20}px,${h * .7}px) rotate(24deg) ${lean}`, gap = many ? Math.min(55, 260 / list.length) * i : i * 60;
      const m = { duration: 1050 * S.k, delay: gap * S.k, fill: "both" as const }, open = .33, shut = .4; n.animate([held.length && i < 2 ? { transform: lean + " translate(5px,13px) rotate(8deg)", opacity: 1 } : { transform: up, opacity: 0 }, { transform: lean + " translate(3px,10px) rotate(5deg)", opacity: 1, offset: .24 }, { transform: lean, opacity: 1, offset: shut }, { transform: lean + " translate(0,2px)", opacity: 1, offset: .58 }, { transform: up, opacity: 0 }], m).onfinish = () => n.remove();
      for (const [q, s] of [[".l", -1], [".r", 1]] as const) n.querySelector(q)!.animate([{ transform: `rotate(${s * 4}deg)` }, { transform: `rotate(${s * 21}deg)`, offset: .2 }, { transform: `rotate(${s * 19}deg)`, offset: open }, { transform: `rotate(${s * -3}deg)`, offset: shut }, { transform: `rotate(${s * 10}deg)`, offset: .6 }, { transform: `rotate(${s * 4}deg)` }], m); cue("snip", (gap + 400) * S.k);
    }); return 410;
  }
  if (e.t === "boom") { cue("fuse"); S.run(S.$(".bb-table"), [{ filter: "none" }, { filter: "brightness(.42)", offset: .4 }, { filter: "brightness(.42)" }], 620, { keep: true, ease: "ease-out" }); S.run(S.$(".bb-dial"), Array.from({ length: 13 }, (_, i) => ({ transform: i % 2 ? "translateX(-2px) rotate(-1.5deg)" : "translateX(2px) rotate(1.5deg)" })), 620, { keep: true }); return 620; }
  if (e.t === "swap" || e.t === "hook") return 60; return 0;
}
const COPPER = ["#c97b3c", "#e8a766", "#8f4f22"], colorOf = (c: WireView["c"]) => c === "y" ? "#f0c02a" : c === "r" ? "#d23a2c" : "#2f7fd0";
const plate = (text: string, tone = "") => `<b class="bb-say" data-tone="${tone}">${text}</b>`;
/** 演一件事。局面已经换好，这里只补动作和声音。 */
function perform(S: Rig, e: Ev, v: View, was: Map<number, R | null>) {
  const at = e.at as Spot[], hat = S.seat(e.p), dial = S.at(".bb-dial"), gear = (id: unknown) => S.$(`[data-gear="${id}"]`), n = e.v as number, bumpSeat = () => S.bump(S.$(`[data-hat="${e.p}"]`));
  switch (e.t) {
    case "deal": cue("deal"); S.root.querySelectorAll(".bb-stand .bb-tile .bb-body").forEach((t, i) => S.run(t, [{ transform: "translateY(-26px) rotate(-5deg)", opacity: 0 }, { transform: "translateY(2px)", opacity: 1, offset: .7 }, { transform: "none", opacity: 1 }], 300, { delay: Math.min(i * 16, 700), keep: true })); break;
    case "go": cue("sting"); S.run(S.$(".bb-device"), [{ transform: "none" }, { transform: "scale(1.025)", offset: .3 }, { transform: "none" }], 700, { keep: true }); break;
    case "turn": bumpSeat(); cue(e.p === v.me ? "mine" : "turn"); break;
    case "try": case "point": { const text = say(e.val as number) + (e.val2 ? ` 或 ${e.val2}` : ""), ids = at.map(x => S.wire(x.id)).filter((r): r is R => !!r); cue("aim"); cue("clock", 260 * S.k); if (!ids.length) break; const to = { x: ids.reduce((a, r) => a + r.x, 0) / ids.length, y: ids[0].y - ids[0].h * .5 - 15, w: 0, h: 0 }, from = hat ?? to; to.x = Math.max(34, Math.min(S.w - 34, to.x));
      const q = S.put("bb-ask", to, 0, 0, plate(text + "？")), dx = from.x - to.x, dy = from.y - to.y; S.run(q, [{ transform: `translate(${dx}px,${dy}px) scale(.4)`, opacity: 0 }, { transform: `translate(${dx * .4}px,${dy * .4 - 18}px) scale(1)`, opacity: 1, offset: .25 }, { transform: "none", opacity: 1, offset: .48 }, { transform: "none", opacity: 1, offset: .94 }, { transform: "scale(.8)", opacity: 0 }], beat(e) + 330); break; }
    case "cut": { const list = e.wires as Cut[]; list.forEach((w, i) => { const go = () => { const r = S.wire(w.id); if (!r) return; S.bits({ ...r, y: r.y - r.h * .16 }, [...COPPER, colorOf(w.c)], list.length > 6 ? 5 : 9, 26 + r.w); S.run(S.tile(w.id), [{ transform: "none" }, { transform: "translateY(2px) scale(.94,1.05)", offset: .25 }, { transform: "translateY(-3px) scale(1.06)", offset: .55 }, { transform: "none" }], 300, { keep: true }); }; const d = (list.length > 2 ? Math.min(55, 260 / list.length) : 60) * i * S.k; if (d) setTimeout(go, d); else go(); }); cue(e.kind === "duo" ? "good" : "great", 170 * S.k); break; }
    case "miss": case "saved": { cue(e.t === "miss" ? "clack" : "spring"); for (const x of at ?? []) S.shake(S.$(`[data-wire="${x.id}"]`), 5); const r = at?.[0] && S.wire(at[0].id); if (r) S.word({ ...r, y: r.y - r.h * .5 - 12 }, e.t === "miss" ? e.said === RED ? "不全是" : "不是" : "挡住了", e.t === "miss" ? "bad" : "good"); break; }
    case "hint": { cue("stick"); const r = S.at(`[data-wire="${e.id}"] .bb-tags`) ?? S.wire(e.id as number); if (!r) break; if (e.said) { S.word({ ...r, y: r.y - 14 }, "记住了", "good"); break; } S.run(S.$(`[data-wire="${e.id}"] .bb-tags`), [{ transform: "translateY(-30px) scale(2.1) rotate(-12deg)", opacity: 0 }, { transform: "translateY(-14px) scale(1.7) rotate(-6deg)", opacity: 1, offset: .35 }, { transform: "scale(.92)", offset: .75 }, { transform: "none" }], 560, { keep: true }); break; }
    case "aside": cue("stick"); S.run(S.$(`[data-stand="${e.stand}"] .bb-side:last-child`), [{ transform: "scale(1.9)", opacity: 0 }, { transform: "scale(.95)", opacity: 1, offset: .6 }, { transform: "none" }], 460, { keep: true }); break; case "tie": cue("stick"); S.run(S.$(`[data-tie="${e.a}-${e.b}"]`), [{ transform: "translateY(-20px) scale(2)", opacity: 0 }, { transform: "none", opacity: 1 }], 440, { keep: true }); break;
    case "dial": { const d = e.d as number; cue(d < 0 ? "tick" : "rewind"); S.shake(S.$(".bb-dial"), d < 0 ? 5 : 2); if (dial) S.word({ ...dial, y: dial.y + dial.h * .1 }, d < 0 ? `走 ${-d} 格` : `退 ${d} 格`, d < 0 ? "bad" : "good"); if (d < 0 && (e.left as number) <= 1) cue("alarm", 320); break; }
    case "valid": { cue("valid"); const r = S.at(`[data-n="${n}"].bb-num`); S.bump(S.$(`[data-n="${n}"].bb-num`)); if (r) S.bits(r, ["#4f9468", "#8cc49d", "#f1ead7"], 8, 26); break; }
    case "open": case "newGear": { cue("unlock"); const g = gear(e.id); S.run(g, [{ transform: "none" }, { transform: "translateY(-8px) scale(1.24) rotate(-4deg)", offset: .35 }, { transform: "none" }], 620, { keep: true }); g?.scrollIntoView?.({ block: "nearest", inline: "center", behavior: "smooth" }); break; }
    case "use": case "skill": { cue(e.id === "11" ? "sip" : e.id === "6" ? "rewind" : "slide"); const to = S.$(`[data-gear="${e.t === "use" ? e.id : "role"}"]`); if (e.t === "use" || e.p === v.me) S.bump(to); break; }
    case "again": cue("great"); S.root.querySelectorAll(".bb-gear").forEach((g, i) => S.run(g, [{ transform: "none" }, { transform: "translateY(-7px)", offset: .4 }, { transform: "none" }], 420, { delay: i * 60, keep: true })); break;
    case "radar": { cue("sonar"); const mid = gear("8") && S.at('[data-gear="8"]') || hat || dial; if (!mid) break; for (const d of [0, 260, 520]) { const r = S.put("bb-ring", mid, 60, 60); S.run(r, [{ transform: "scale(.2)", opacity: .9 }, { transform: `scale(${S.h / 34})`, opacity: 0 }], 1100, { delay: d, ease: "linear" }); }
      (e.yes as boolean[]).forEach((y, i) => { const row = S.at(`[data-stand="${i}"] .bb-row`); if (!row) return; setTimeout(() => S.word({ ...row, x: row.x }, y ? `有 ${n}` : `没有 ${n}`, y ? "good" : "bad"), 380 * S.k); }); break; }
    case "swap": { cue("slide"); const a = e.a as Spot, b = e.b as Spot, tile = (w: WireView | undefined) => `<img src="${pic("w-" + (w?.c ?? "h"))}" alt="">`; for (const x of [a, b]) { const to = S.wire(x.id), from = was.get(x.id); if (!to || !from) continue; S.fly(from, to, { ms: 980, w: 28, h: 67, spin: x === a ? 60 : -60, html: tile(wireIn(v, x.id)), land: () => cue("drop") }); S.run(S.tile(x.id), [{ opacity: 0 }, { opacity: 0, offset: .97 }, { opacity: 1 }], 1000, { keep: true }); } break; }
    case "hook": case "grab": { const x = (e.t === "hook" ? e.a : e.to) as Spot, to = S.wire(x.id), from = e.t === "hook" ? was.get(x.id) : S.at(".bb-walker") ?? dial; cue(e.t === "hook" ? "hook" : "slide"); if (!to || !from) break; if (e.t === "hook") { const h = S.put("bb-hookfly", from, 46, 46, `<img src="${gearPic("11-11")}" alt="">`); S.run(h, [{ transform: "translateY(-60px)", opacity: 0 }, { transform: "none", opacity: 1, offset: .35 }, { transform: `translate(${to.x - from.x}px,${to.y - from.y - 26}px)`, opacity: 1, offset: .92 }, { transform: `translate(${to.x - from.x}px,${to.y - from.y - 60}px)`, opacity: 0 }], 1150, { ease: "ease-in-out" }); } S.fly(from, to, { ms: 700, delay: e.t === "hook" ? 380 : 0, w: 28, h: 67, spin: 20, html: `<img src="${pic("w-" + (wireIn(v, x.id)?.c ?? "h"))}" alt="">`, land: () => cue("drop") }); S.run(S.tile(x.id), [{ opacity: 0 }, { opacity: 0, offset: .97 }, { opacity: 1 }], e.t === "hook" ? 1080 : 700, { keep: true }); break; }
    case "coffee": case "who": case "bet": case "gift": case "card": { const q = S.seat((e.t === "bet" || e.t === "card" || e.t === "gift" ? e.to : e.q) as number); cue(e.t === "coffee" ? "sip" : "slide"); if (e.t === "coffee") S.fly(hat, q, { ms: 700, w: 40, h: 40, cls: "bb-hookfly", spin: 0, html: `<img src="${gearPic("11")}" alt="">` }); else if (hat && q && e.p !== e.to) S.fly(hat, q, { ms: 640, w: 30, h: 38, cls: "bb-flycard", spin: 90, html: `<b>${n === YEL ? "黄" : n}</b>` }); if (e.t === "bet") S.word(q, e.hit ? "猜中了" : "没猜中", e.hit ? "bad" : "good"); break; }
    case "snip": cue("mine"); bumpSeat(); break; case "nano": case "walk": case "turnaround": cue("servo"); S.run(S.$(".bb-walker img, .bb-walk [data-here] img"), [{ transform: "none" }, { transform: "translateY(-5px) rotate(-7deg)", offset: .3 }, { transform: "translateY(0) rotate(6deg)", offset: .6 }, { transform: "none" }], 620, { keep: true }); break;
    case "top": case "num": case "math": case "cons": case "took": case "laid": case "line": case "refresh": case "rotate": cue("flip"); S.bump(S.$(".bb-plate")); break; case "oxy": cue(n < 0 && !e.lost ? "hiss" : "slide"); break;
    case "chal": cue("great"); S.bump(S.$(".bb-chals [data-done]")); break; case "tick": cue("pick"); break; case "cup": cue("sip"); break; case "link": cue("unlock"); break; case "heart": cue("stick"); S.run(S.$(`[data-heart="${e.stand}"]`), [{ transform: "scale(2)", opacity: 0 }, { transform: "none", opacity: 1 }], 420, { keep: true }); break;
    case "steady": cue("spring"); break; case "skip": cue("turn"); S.word(hat, "跳过", "bad"); break; case "nothave": S.word(hat, `没有 ${n}`, "bad"); cue("bad"); break; case "accuse": cue("sting"); break; case "weak": cue(e.ok ? "great" : "bad"); break; case "dud": case "unused": case "foul": case "lost": case "mute": cue("bad"); break; case "freed": S.word(hat, "解除", "good"); cue("good"); break;
    case "boom": explode(S, at?.[0]?.id); break;
    case "win": { cue("win"); const c = dial ?? { x: S.w / 2, y: S.h / 3, w: 0, h: 0 }; S.run(S.$(".bb-dial .bb-needle"), [{ transform: "none" }, { transform: "rotate(18deg)", offset: .3 }, { transform: "rotate(-8deg)", offset: .55 }, { transform: "none" }], 900, { keep: true }); for (const d of [0, 420, 900]) setTimeout(() => rain(S, c), d * S.k); break; }
  }
}
/** 剪下来的线头像彩带一样落下来 */
function rain(S: Rig, from: R) {
  const colors = ["#2f7fd0", "#f0c02a", "#3d9a66", "#e8743a", "#f3ead6"]; for (let i = 0; i < 22; i++) { const n = S.put("bb-snippet", { ...from, x: from.x + (Math.random() - .5) * from.w }, 5 + Math.random() * 3, 14 + Math.random() * 16), x = (Math.random() - .5) * S.w * 1.15, up = -60 - Math.random() * S.h * .22, y = S.h * (.5 + Math.random() * .5), a = Math.random() * 720 - 360; n.style.setProperty("--c", colors[i % 5]); S.run(n, [{ transform: "none", opacity: 1 }, { transform: `translate(${x * .6}px,${up}px) rotate(${a * .5}deg)`, opacity: 1, offset: .28, easing: "cubic-bezier(.45,0,.9,.6)" }, { transform: `translate(${x}px,${y}px) rotate(${a * 1.6}deg)`, opacity: 1 }], 1700 + Math.random() * 900, { ease: "cubic-bezier(.1,.7,.4,1)" }); }
}
/** 爆炸：白光一闪，黏土一样的烟团涌出来，线架被震飞再落回去 */
function explode(S: Rig, id?: number) {
  cue("boom"); const src = id !== undefined && S.wire(id) || S.at(".bb-dial") || { x: S.w / 2, y: S.h * .35, w: 60, h: 60 }, c = { x: src.x * .5 + S.w * .25, y: src.y * .6 + S.h * .18, w: 0, h: 0 }, big = Math.min(S.w, S.h * .8);
  const f = S.put("bb-white", { x: S.w / 2, y: S.h / 2, w: 0, h: 0 }, S.w, S.h); S.run(f, [{ opacity: 1 }, { opacity: .85, offset: .18 }, { opacity: 0 }], 420, { ease: "ease-out" });
  S.run(S.$(".bb-table"), Array.from({ length: 16 }, (_, i) => { const a = (1 - i / 15) ** 1.6 * 15; return { transform: i === 15 ? "none" : `translate(${(i % 2 ? -1 : 1) * a}px,${(i % 3 - 1) * a * .8}px) rotate(${(i % 2 ? -1 : 1) * a * .06}deg)` }; }), 900, { keep: true, ease: "linear" });
  S.root.querySelectorAll<HTMLElement>(".bb-stand .bb-body, .bb-gear").forEach(t => { const r = t.getBoundingClientRect(), dx = r.left - c.x + (Math.random() - .5) * 60, dy = r.top - c.y, d = Math.hypot(dx, dy) || 1, p = 30 + 5200 / (d + 60); S.run(t, [{ transform: "none" }, { transform: `translate(${dx / d * p}px,${dy / d * p - 34}px) rotate(${(Math.random() - .5) * 90}deg)`, offset: .28, easing: "cubic-bezier(.5,0,.7,.4)" }, { transform: "translateY(3px) rotate(2deg)", offset: .72 }, { transform: "none" }], 1150 + Math.random() * 300, { keep: true, ease: "cubic-bezier(.1,.8,.4,1)" }); });
  const bang = S.put("bb-puff", c, big * .8, big * .8, `<img src="${pic("bang")}" alt="">`); S.run(bang, [{ transform: "scale(.1) rotate(-20deg)" }, { transform: "scale(1.25) rotate(6deg)", offset: .18 }, { transform: "scale(1.1) rotate(10deg)", opacity: 1, offset: .5 }, { transform: "scale(.6) rotate(20deg)", opacity: 0 }], 900);
  const kinds = ["puffy", "puffo", "puffo", "pufft", "puffk"]; for (let i = 0; i < 26; i++) { const a = i * 2.4 + Math.random(), ring = i < 8 ? .22 : i < 16 ? .42 : .62, k = i < 8 ? kinds[i % 3] : i < 16 ? kinds[1 + i % 3] : kinds[3 + i % 2], s = big * (.2 + Math.random() * .2), x = Math.cos(a) * big * ring * 1.2, y = Math.sin(a) * big * ring, rise = big * (.1 + Math.random() * .25), n = S.put("bb-puff", c, s, s, `<img src="${pic(k)}" alt="">`), t = Math.random() * 160 - 80;
    S.run(n, [{ transform: "scale(.1)", opacity: 1 }, { transform: `translate(${x * .85}px,${y * .85}px) scale(1.15) rotate(${t * .5}deg)`, opacity: 1, offset: .24 }, { transform: `translate(${x}px,${y - rise * .3}px) scale(1.25) rotate(${t}deg)`, opacity: 1, offset: .55 }, { transform: `translate(${x * 1.12}px,${y - rise * 1.6}px) scale(.12) rotate(${t * 1.8}deg)`, opacity: 1 }], 1750 + ring * 1500, { delay: i * 9, ease: "cubic-bezier(.1,.75,.4,1)" }); }
  S.bits(c, ["#2b2f36", "#f0a02a", "#d23a2c", "#c97b3c"], 34, big * .7); cue("debris", 600 * S.k);
}
function popOf(e: Ev, v: View, name: Name): Omit<Pop, "id"> | null {
  const who = name(e.p), one = (id: GearId) => ({ img: gearPic(id), title: GEARS[id].name });
  switch (e.t) {
    case "use": { const id = e.id as GearId; return { kind: "gear", ...one(id), text: ["Y", "3-3", "10-10"].includes(id) ? "解锁就生效" : `${who}用的` }; } case "skill": return { kind: "gear", img: rolePic(e.role as Role), title: roleName(e.role as Role), text: `${who}用的` };
    case "open": { const id = e.id as GearId; return { kind: "gear", ...one(id), text: "能用了" }; } case "newGear": return { kind: "gear", ...one(e.id as GearId), text: "多了一件" };
    case "go": return { kind: "word", title: "开始拆弹" }; case "chal": return { kind: "word", title: "挑战完成", text: tell(e, v, name) ?? "" }; case "win": return { kind: "win", title: "拆除成功" }; case "boom": return { kind: "boom", title: "炸了" }; default: return null;
  }
}
const focusOf = (e: Ev): Focus | null | undefined => e.t === "try" || e.t === "point" ? { ids: (e.at as Spot[]).map(x => x.id), text: say(e.val as number), tone: "ask" } : e.t === "miss" ? { ids: ((e.at as Spot[]) ?? []).map(x => x.id), text: "", tone: "bad" } : e.t === "saved" ? undefined : null;
const sleep = (ms: number, slot: { skip?: () => void }) => new Promise<void>(r => { const t = setTimeout(r, ms); slot.skip = () => { clearTimeout(t); r(); }; });

export function useStaged(net: BbSnapshot | null, root: RefObject<HTMLElement | null>) {
  const [shown, setShown] = useState<BbSnapshot | null>(null), [note, setNote] = useState(""), [pop, setPop] = useState<Pop | null>(null), [focus, setFocus] = useState<Focus | null>(null), [playing, setPlaying] = useState(false);
  const R = useRef({ latest: null as BbSnapshot | null, shown: null as BbSnapshot | null, seq: -1, match: -1, busy: false, dead: false, slot: {} as { skip?: () => void }, id: 0 }).current;
  useEffect(() => { R.dead = false; return () => { R.dead = true; R.slot.skip?.(); }; }, []);
  useEffect(() => {
    if (!net) { R.latest = R.shown = null; R.seq = R.match = -1; setShown(null); return; } R.latest = net; const v = net.view;
    const jump = () => { R.shown = R.latest; R.seq = R.latest!.view?.seq ?? -1; R.match = R.latest!.match; setShown(R.latest); setFocus(null); };
    const fresh = v && R.shown && R.match !== net.match && v.events[0]?.t === "deal" && v.step === "brief";
    if (!R.busy && (!v || !R.shown || R.match !== net.match && !fresh)) { jump(); return; }
    if (R.busy) { // 演着的时候，在线、表情、谁准备好了照样马上更新
      if (R.shown && R.shown.match === net.match && R.shown.view && v) { R.shown = { ...net, view: { ...R.shown.view, ready: v.ready } }; setShown(R.shown); } return; }
    if (fresh) { R.seq = 0; R.match = net.match; setNote(""); setPop(null); setFocus(null); R.shown = { ...net, view: structuredClone(v) }; setShown(R.shown); }
    void (async () => {
      R.busy = true; setPlaying(true);
      try {
        for (;;) {
          const L = R.latest, view = L?.view; if (!L || !view || R.dead || L.match !== R.match) break; const left = view.events.filter(e => e.n > R.seq); if (!left.length) break;
          const total = left.reduce((a, e) => a + beat(e), 0); if (document.hidden || total > 26_000 || left[0].n > R.seq + 60) break;
          const e = left[0], k = (total > 12_000 ? .55 : 1) * ((globalThis as { __bbPace?: number }).__bbPace ?? 1), name: Name = i => i === view.me ? "你" : short(L.players[i]?.name ?? ""), cur = R.shown?.view; if (!cur) break; R.seq = e.n;
          const el = root.current, S = el && !calm() ? new Rig(el, k) : null, was = new Map<number, R | null>(); let wait = beat(e) * k;
          if (S) { try { const ms = before(S, e) * k; if (e.t === "swap" || e.t === "hook") for (const x of [e.a, e.b] as Spot[]) was.set(x.id, S.wire(x.id)); if (ms) { await sleep(ms, R.slot); wait -= ms; } } catch { /* 动画缺一段不影响牌局 */ } if (R.dead) break; }
          const next = structuredClone(R.shown?.view ?? cur); patch(next, e, view); R.shown = { ...R.latest!, view: next }; const p = popOf(e, view, name), text = tell(e, next, name), f = focusOf(e);
          flushSync(() => { setShown(R.shown); if (text) setNote(text); setPop(p ? { ...p, id: ++R.id } : null); if (f !== undefined) setFocus(f); });
          if (S) try { perform(S, e, next, was); } catch { /* 同上 */ } if (wait > 0) await sleep(wait, R.slot);
        }
      } finally { R.busy = false; if (!R.dead) { setPop(null); setPlaying(false); if (R.latest) jump(); } }
    })();
  }, [net]);
  return { snap: shown, note, pop, focus, playing, skip: () => R.slot.skip?.() };
}
