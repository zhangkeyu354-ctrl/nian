import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { EQUIPS, SIDES, type CardView, type EquipId, type Ev, type Kind, type PlayerView, type PromoId, type Side, type View } from "../../../../packages/good-cop/src/engine.ts";
import type { GcSnapshot } from "../../../../packages/good-cop/src/protocol.ts";
import { beat } from "../../../../packages/good-cop/src/show.ts";
import { short } from "./art.tsx";
import { calm } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { spoken, tell } from "./words.ts";

/** 桌子中间弹出来的大牌或大字 */
export interface Pop { id: number; kind: "gear" | "cover" | "promo" | "id" | "row" | "word" | "end"; card?: string; title: string; text?: string; row?: [number, Kind][]; side?: Side | null; good?: boolean }
export interface Bubble { id: number; seat: number; text: string }
type Card = CardView; type P = PlayerView;

/** 把一件事记到画面用的局面上；演完会换成服务器发来的正式局面。 */
export function patch(v: View, e: Ev, next: View) {
  const p = v.players[e.p] as P | undefined, to = next.players[e.p] as P | undefined, me = v.me, at = e.at as number, list = e.cards as EquipId[] | undefined; if (!p || !to) return;
  const lose = (q: P, id?: EquipId) => { q.held = Math.max(0, q.held - 1); if (q.hand && id) { const i = q.hand.indexOf(id); if (i >= 0) q.hand = q.hand.filter((_, j) => j !== i); } }, know = (seat: number, i: number, c: Card): Card => { const { mine: _m, seen: _s, ...rest } = c, now = next.players[seat].cards[i]; return seat === me ? { ...rest, mine: true, k: rest.k ?? now.k } : { ...rest, ...(rest.k && !rest.up ? { seen: true as const } : {}) }; };
  switch (e.t) {
    case "turn": v.actor = v.doer = e.p; v.step = "act"; v.action = null; v.dir = next.dir; break; case "borrow": v.doer = e.q as number; break;
    case "act": v.step = "react"; v.action = { k: e.k as "inv", by: e.p, ...(e.q !== undefined ? { seat: e.q as number, at } : {}), ...(e.promo ? { promo: e.promo as PromoId } : {}), ...(e.gun !== undefined ? { gun: e.gun as number } : {}), ...(e.to !== undefined ? { targets: [e.to as number] } : {}) }; break;
    case "fizzle": case "rethink": v.action = null; break; case "redirect": if (v.action) v.action.targets = [e.to as number]; break;
    case "up": p.cards[at] = { ...p.cards[at], up: true, k: e.k as Kind }; break; case "down": p.cards[at] = { ...p.cards[at], up: false, ...(e.p === me ? {} : { seen: true }) }; break;
    case "mix": p.cards = p.cards.map((c, i) => c.up ? c : e.p === me ? to.cards[i].up ? c : to.cards[i] : { up: false, k: null }); break;
    case "swap": { const [a, i] = e.a as [number, number], [b, j] = e.b as [number, number], x = v.players[a].cards[i], y = v.players[b].cards[j]; v.players[a].cards[i] = know(a, i, y); v.players[b].cards[j] = know(b, j, x); break; }
    case "swap3": { const a = e.a as number, b = e.b as number, x = v.players[a].cards, y = v.players[b].cards; v.players[a].cards = y.map((c, i) => know(a, i, c)); v.players[b].cards = x.map((c, i) => know(b, i, c)); break; }
    case "draw": p.held += e.c as number; v.deck = Math.max(0, v.deck - (e.c as number)); if (p.hand && list) p.hand = [...p.hand, ...list]; break; case "reshuffle": v.deck = v.discard.length; v.discard = []; break;
    case "gift": { const q = v.players[e.q as number]; lose(p, e.card as EquipId); q.held++; if (q.hand && e.card) q.hand = [...q.hand, e.card as EquipId]; break; } case "toss": lose(p, e.card as EquipId); v.discard = [...v.discard, e.card as EquipId]; break;
    case "use": lose(p, e.card as EquipId); if (!EQUIPS[e.card as EquipId].stays) v.discard = [...v.discard, e.card as EquipId]; break; case "worn": p.table = [...p.table, e.card as EquipId]; break; case "taint": p.cards[at] = { ...p.cards[at], taint: true }; break;
    case "gun": if (typeof e.from === "number") { v.players[e.from].gun = false; v.players[e.from].aim = null; } else v.guns--; p.gun = true; p.aim = e.p; break; case "drop": if (p.gun) { p.gun = false; p.aim = null; v.guns++; } break; case "aim": p.aim = e.to as number; break;
    case "shot": case "bite": v.action = null; break; case "wound": p.cards[at] = { ...p.cards[at], wound: true }; break; case "heal": { const { wound: _w, ...c } = p.cards[at]; p.cards[at] = c; break; }
    case "out": p.out = true; if (p.gun) { p.gun = false; p.aim = null; v.guns++; } p.cover = null; break; case "zombie": p.zombie = true; if (p.gun) { p.gun = false; v.guns++; } p.aim = e.p; break; case "revive": p.out = false; p.zombie = false; if (!p.gun) p.aim = null; break;
    case "cover": if (p.cover) p.cover = { ...p.cover, at }; break; case "blown": p.cover = null; break; case "smoke": v.dir = e.dir as 1; break; case "coffee": v.next = [...v.next, e.p]; break; case "medal": p.medals += e.c as number; break;
    case "peek": if (e.k && e.p === me) { const q = v.players[e.q as number].cards[at]; v.players[e.q as number].cards[at] = { ...q, k: e.k as Kind, ...(q.up ? {} : { seen: true }) }; } break; case "flash": (e.ks as [number, Kind][]).forEach(([i, k]) => { if (e.p !== me) p.cards[i] = { ...p.cards[i], k, seen: true }; }); break;
    case "end": v.players.forEach((q, i) => { q.cards = next.players[i].cards.map(c => ({ ...c, up: true })); q.side = next.players[i].side; }); break;
  }
}
type R = { x: number; y: number; w: number; h: number };
class Rig {
  readonly layer: HTMLElement; private ox: number; private oy: number;
  constructor(readonly root: HTMLElement, readonly k: number) { this.layer = root.querySelector<HTMLElement>(".gc-layer")!; const r = this.layer.getBoundingClientRect(); this.ox = r.left; this.oy = r.top; }
  $(q: string) { return this.root.querySelector<HTMLElement>(q); }
  at(q: string): R | null { const r = this.$(q)?.getBoundingClientRect(); return r?.width ? { x: r.left - this.ox + r.width / 2, y: r.top - this.oy + r.height / 2, w: r.width, h: r.height } : null; }
  bust(i: number) { return this.at(`[data-bust="${i}"]`); }
  card(i: number, at: number) { return this.at(`[data-card="${i}:${at}"]`) ?? this.bust(i); }
  put(cls: string, r: R, w: number, h: number, html = "") { const n = document.createElement("span"); n.className = cls; n.innerHTML = html; Object.assign(n.style, { left: r.x - w / 2 + "px", top: r.y - h / 2 + "px", width: w + "px", height: h + "px" }); this.layer.append(n); return n; }
  run(n: Element | null | undefined, frames: Keyframe[], ms: number, o: { delay?: number; ease?: string; keep?: boolean; done?: () => void } = {}) { if (!n) return; const a = n.animate(frames, { duration: ms * this.k, delay: (o.delay ?? 0) * this.k, easing: o.ease ?? "cubic-bezier(.25,.8,.35,1)", fill: o.keep ? "none" : "both" }); a.onfinish = () => { o.done?.(); if (!o.keep) n.remove(); }; a.oncancel = () => { if (!o.keep) n.remove(); }; }
  /** 一张牌背从这里飞到那里 */
  fly(a: R | null, b: R | null, o: { delay?: number; ms?: number; cls?: string; html?: string; spin?: number; land?: () => void; w?: number; h?: number } = {}) {
    if (!a || !b) return; const w = o.w ?? 30, h = o.h ?? 42, n = this.put(o.cls ?? "gc-fly", a, w, h, o.html ?? '<img src="/assets/gc/badge.webp" alt="">'), dx = b.x - a.x, dy = b.y - a.y, lift = Math.min(46, 14 + Math.hypot(dx, dy) * .12), s = o.spin ?? 200;
    const f = Array.from({ length: 13 }, (_, i) => { const t = i / 12, e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2; return { transform: `translate(${dx * e}px,${dy * e - Math.sin(Math.PI * e) * lift}px) rotate(${s * (1 - e)}deg) scale(${1 + Math.sin(Math.PI * e) * .22})`, opacity: t < .06 ? .2 : 1 }; }); this.run(n, f, o.ms ?? 420, { delay: o.delay, ease: "linear", done: o.land });
  }
  shake(n: Element | null | undefined, hard = 6) { this.run(n, [0, -hard, hard, -hard * .7, hard * .5, 0].map(x => ({ transform: `translateX(${x}px)` })), 380, { keep: true }); }
  bump(n: Element | null | undefined) { this.run(n, [{ transform: "none" }, { transform: "scale(1.14)", offset: .4 }, { transform: "none" }], 340, { keep: true }); }
  word(r: R | null, text: string, tone: string) { if (!r) return; const n = this.put("gc-word", r, 120, 28); n.textContent = text; n.dataset.tone = tone; this.run(n, [{ transform: "scale(.4)", opacity: 0 }, { transform: "scale(1.15)", opacity: 1, offset: .16 }, { transform: "none", opacity: 1, offset: .75 }, { transform: "translateY(-16px)", opacity: 0 }], 1100); }
  /** 纸屑、碎木片：硬边的小块，抛出去再落下 */
  bits(r: R | null, colors: string[], count: number, power = 60) { if (!r) return; for (let i = 0; i < count; i++) { const n = this.put("gc-bit", r, 5 + Math.random() * 5, 4 + Math.random() * 4), a = Math.random() * 6.28, d = power * (.4 + Math.random() * .8), x = Math.cos(a) * d, y = Math.sin(a) * d; n.style.background = colors[i % colors.length]; this.run(n, [{ transform: "none", opacity: 1 }, { transform: `translate(${x}px,${y - 14}px) rotate(${Math.random() * 400}deg)`, opacity: 1, offset: .55 }, { transform: `translate(${x * 1.15}px,${y + 26}px) rotate(${Math.random() * 700}deg)`, opacity: 0 }], 620 + Math.random() * 300, { ease: "cubic-bezier(.15,.7,.5,1)" }); } }
}
/** 演一件事。局面已经换好，这里只补动作和声音。 */
function perform(S: Rig, e: Ev, v: View, was: Map<string, R | null>) {
  const deck = S.at(".gc-deck"), pile = S.at(".gc-pile"), seat = (i: number) => S.$(`[data-seat="${i}"]`), at = e.at as number;
  switch (e.t) {
    case "deal": { let k = 0; for (let r = 0; r < 3; r++) for (let i = 0; i < v.n; i++) { const q = (e.p + i) % v.n, d = k++ * (1700 / (3 * v.n)); S.fly(deck, S.card(q, r), { delay: d, ms: 380 }); if (k % 2) cue("deal", d * S.k); } S.root.querySelectorAll(".gc-play .gc-id").forEach(n => S.run(n, [{ opacity: 0 }, { opacity: 0, offset: .98 }, { opacity: 1 }], 2000, { keep: true })); break; }
    case "turn": S.bump(S.$(`[data-bust="${e.p}"]`)); cue(e.p === v.me ? "mine" : "turn"); break;
    case "act": S.run(S.$(`[data-bust="${e.p}"]`), [{ transform: "none" }, { transform: "translateY(-7px) scale(1.06)", offset: .35 }, { transform: "none" }], 420, { keep: true }); if (e.k === "shoot" || e.k === "bite") { cue(e.k === "shoot" ? "cock" : "groan"); const g = S.$(`[data-gun="${e.gun ?? e.p}"] img`); S.run(g, [{ transform: "none" }, { transform: "scale(1.45)", offset: .3 }, { transform: "scale(1.3) rotate(-3deg)", offset: .6 }, { transform: "none" }], 1200, { keep: true }); S.shake(seat(e.to as number), 3); } else cue("tap"); break;
    case "use": case "promoted": cue("slide"); if (e.t === "use") S.fly(S.bust(e.p), pile, { ms: 480, delay: 1100, cls: "gc-fly gear" }); break; case "skill": cue("slide"); S.bump(S.$(`[data-bust="${e.p}"]`)); break;
    case "up": cue("flip"); S.run(S.$(`[data-card="${e.p}:${at}"]`), [{ transform: "none" }, { transform: "translateY(-9px) scale(1.18)", offset: .4 }, { transform: "none" }], 520, { keep: true }); if (e.k === "agent" || e.k === "kingpin") { cue("sting", 160); S.bits(S.card(e.p, at), e.k === "agent" ? ["#2f62ad", "#e8c26a", "#f6eedb"] : ["#a92c28", "#1f1d22", "#f6eedb"], 14, 46); } break;
    case "down": cue("flip"); break; case "mix": cue("shuffle"); S.root.querySelectorAll(`[data-seat="${e.p}"] .gc-id, .gc-mine .gc-id[data-card^="${e.p}:"]`).forEach((n, i) => S.run(n, [{ transform: "none" }, { transform: `translate(${(1 - i) * 24}px,-6px) rotate(${(1 - i) * 8}deg)`, offset: .3 }, { transform: `translate(${(i - 1) * 14}px,2px)`, offset: .65 }, { transform: "none" }], 640, { keep: true })); break;
    case "swap": { const [a, i] = e.a as [number, number], [b, j] = e.b as [number, number]; cue("slide"); S.fly(S.card(a, i), S.card(b, j), { ms: 760, spin: 180 }); S.fly(S.card(b, j), S.card(a, i), { ms: 760, spin: -180 }); break; }
    case "swap3": { cue("slide"); for (const i of [0, 1, 2]) { S.fly(S.card(e.a as number, i), S.card(e.b as number, i), { ms: 800, delay: i * 90, spin: 180 }); S.fly(S.card(e.b as number, i), S.card(e.a as number, i), { ms: 800, delay: i * 90, spin: -180 }); } break; }
    case "draw": { const to = e.p === v.me ? S.at(".gc-hand") ?? S.bust(e.p) : S.bust(e.p); for (let i = 0; i < (e.c as number); i++) S.fly(deck, to, { delay: i * 120, cls: "gc-fly gear", land: () => cue("deal") }); break; }
    case "gift": S.fly(S.bust(e.p), S.bust(e.q as number), { ms: 480, cls: "gc-fly gear" }); cue("slide"); break; case "toss": S.fly(S.bust(e.p), pile, { ms: 380, cls: "gc-fly gear" }); cue("deal"); break; case "reshuffle": cue("shuffle"); S.fly(pile, deck, { cls: "gc-fly gear" }); break;
    case "gun": S.fly(typeof e.from === "number" ? was.get("b" + e.from) ?? null : S.at(".gc-guns") ?? deck, S.bust(e.p), { ms: 460, cls: "gc-flygun", html: '<img src="/assets/gc/gun.webp" alt="">', w: 54, h: 34, spin: -160, land: () => cue("rack") }); break; case "drop": S.fly(S.bust(e.p), S.at(".gc-guns") ?? deck, { ms: 400, cls: "gc-flygun", html: '<img src="/assets/gc/gun.webp" alt="">', w: 54, h: 34, spin: 120 }); cue("drop"); break;
    case "aim": cue("aim"); if (e.to === v.me && e.p !== v.me) S.shake(S.$(`[data-bust="${v.me}"]`), 4); break;
    case "shot": { const list = e.to as number[], from = S.at(`[data-gun="${e.p}"]`) ?? was.get("g" + e.p) ?? S.bust(e.p); cue("shot"); S.run(S.$(".gc-play"), [0, -4, 5, -3, 2, 0].map((x, i) => ({ transform: `translate(${x}px,${i % 2 ? 2 : -1}px)` })), 300, { keep: true });
      for (const t of list) { const to = S.bust(t); if (!from || !to) continue; const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), f = S.put("gc-flash", { ...from, x: from.x + Math.cos(ang) * 26, y: from.y + Math.sin(ang) * 26 }, 46, 46, '<svg viewBox="0 0 46 46"><path d="M23 1l4 13 11-8-7 12 14 5-14 5 7 12-11-8-4 13-4-13-11 8 7-12L1 23l14-5L8 6l11 8z" fill="#f2b33d"/><path d="M23 11l2.500 7 7-3-4 6 7 2-7 2 4 6-7-3-2.500 7-2.500-7-7 3 4-6-7-2 7-2-4-6 7 3z" fill="#fff4d6"/></svg>'); S.run(f, [{ transform: `rotate(${ang}rad) scale(.3)` }, { transform: `rotate(${ang}rad) scale(1.25)`, offset: .3 }, { transform: `rotate(${ang}rad) scale(.9)`, opacity: 0 }], 230);
        const b = S.put("gc-bullet", from, 16, 5); S.run(b, [{ transform: `translate(${Math.cos(ang) * 20}px,${Math.sin(ang) * 20}px) rotate(${ang}rad)` }, { transform: `translate(${dx}px,${dy}px) rotate(${ang}rad)` }], Math.max(120, len * .7), { delay: 60, ease: "linear", done: () => { if (e.void) { cue("clang"); S.word(to, "挡住了", "good"); } else { S.shake(seat(t), 9); S.bits(to, ["#f6eedb", "#d9c69a", "#8b3b2e"], 10, 44); } } }); } break; }
    case "bite": { for (const t of e.to as number[]) { const a = S.bust(e.p), b = S.bust(t); cue("bite"); if (!a || !b) continue; S.run(S.$(`[data-bust="${e.p}"]`), [{ transform: "none" }, { transform: `translate(${(b.x - a.x) * .6}px,${(b.y - a.y) * .6}px) scale(1.15)`, offset: .45 }, { transform: "none" }], 700, { keep: true }); setTimeout(() => S.shake(seat(t), 8), 300 * S.k); } break; }
    case "hit": S.word(S.bust(e.p), e.how === "bite" ? "被咬" : e.res === "zombie" ? "缩回去" : "中枪", "bad"); break; case "wound": cue("wound"); break; case "heal": cue("good"); S.word(S.bust(e.p), "治好了", "good"); break;
    case "out": cue("fall"); break; case "zombie": cue("groan"); S.bits(S.bust(e.p), ["#8fae58", "#6c8a3e", "#c3d48f"], 22, 56); break; case "revive": cue("good"); S.word(S.bust(e.p), "回来了", "good"); S.bump(S.$(`[data-bust="${e.p}"]`)); break;
    case "peek": { cue("peek"); const to = S.card(e.q as number, at), a = S.bust(e.p); if (!to || !a) break; const n = S.put("gc-lens", to, 58, 58, '<img src="/assets/gc/i-lens.webp" alt="">'), dx = a.x - to.x, dy = a.y - to.y; S.run(n, [{ transform: `translate(${dx}px,${dy}px) scale(.4)`, opacity: 0 }, { transform: "translate(5px,5px) scale(1.1)", opacity: 1, offset: .35 }, { transform: "translate(-5px,2px)", opacity: 1, offset: .6 }, { transform: "translate(6px,6px)", opacity: 1, offset: .82 }, { transform: "scale(.7)", opacity: 0 }], 1050); break; }
    case "hand": case "flash": cue("peek"); break; case "worn": case "taint": cue("stamp"); break; case "cover": cue("slide"); break; case "blown": cue("sting"); S.word(S.bust(e.p), "暴露了", "bad"); break; case "named": cue("sting"); break;
    case "coffee": S.word(S.bust(e.p), "马上轮到", "good"); break; case "smoke": cue("smoke"); S.run(S.$(".gc-dir"), [{ transform: "none" }, { transform: "rotate(360deg)" }], 760, { keep: true }); break; case "redirect": S.word(S.bust(e.to as number), "挡枪", "bad"); cue("clang"); break; case "fizzle": S.word(S.bust(e.p), "做不成了", "bad"); cue("bad"); break;
    case "medal": cue("coin"); S.fly(deck, S.bust(e.p), { cls: "gc-flymedal", html: '<img src="/assets/gc/i-medal.webp" alt="">', w: 44, h: 44, ms: 620 }); break; case "end": cue("end"); break;
  }
}
export function popOf(e: Ev, v: View, name: (i: number) => string): Omit<Pop, "id"> | null {
  const who = name(e.p);
  switch (e.t) {
    case "use": return { kind: "gear", card: e.card as string, title: `${who}用了` }; case "skill": return { kind: "cover", card: e.id as string, title: `${who}的卧底本事` }; case "promoted": return { kind: "promo", card: e.id as string, title: `${who}晋升了` }; case "blown": return { kind: "cover", card: e.id as string, title: `${who}的卧底身份暴露` };
    case "act": return e.promo ? { kind: "promo", card: e.promo as string, title: `${who}用晋升牌` } : null; case "peek": return e.k ? { kind: "id", card: e.k as string, title: `${name(e.q as number)}的第 ${at1(e)} 张`, text: "只有你看到" } : null;
    case "hand": return e.cards ? { kind: "gear", card: (e.cards as string[])[0], title: `${name(e.q as number)}手里的装备`, text: "只有你看到" } : null; case "flash": return { kind: "row", row: e.ks as [number, Kind][], title: `${who}的底细`, text: "大家都看到了" }; case "named": return { kind: "id", card: e.k as string, title: `${who}拿着` };
    case "smoke": return { kind: "word", title: "方向反过来" }; case "end": { const mine = v.me >= 0 && (e.winners as number[]).includes(v.me); return { kind: "end", side: e.side as Side | null, title: e.why === "both" ? `${who}一个人赢` : `${SIDES[e.side as Side]}赢了`, text: v.me < 0 ? undefined : mine ? "你赢了" : "你输了", good: mine }; }
    default: return null;
  }
}
const at1 = (e: Ev) => (e.at as number) + 1;
const sleep = (ms: number, slot: { skip?: () => void }) => new Promise<void>(r => { const t = setTimeout(r, ms); slot.skip = () => { clearTimeout(t); r(); }; });

export function useStaged(net: GcSnapshot | null, root: RefObject<HTMLElement | null>) {
  const [shown, setShown] = useState<GcSnapshot | null>(null), [note, setNote] = useState(""), [pop, setPop] = useState<Pop | null>(null), [bubbles, setBubbles] = useState<Bubble[]>([]), [playing, setPlaying] = useState(false);
  const R = useRef({ latest: null as GcSnapshot | null, shown: null as GcSnapshot | null, seq: -1, match: -1, said: -1, busy: false, dead: false, slot: {} as { skip?: () => void }, id: 0 }).current;
  useEffect(() => { R.dead = false; return () => { R.dead = true; R.slot.skip?.(); }; }, []);
  useEffect(() => {
    if (!net) { R.latest = R.shown = null; R.seq = R.match = R.said = -1; setShown(null); return; } R.latest = net; const v = net.view, name = (i: number) => i === v?.me ? "你" : short(net.players[i]?.name ?? "");
    // 说话马上冒出来，不排队
    if (v) { if (R.said < 0 || R.match !== net.match) R.said = R.match === -1 ? v.seq : 0; for (const e of v.events) if (e.t === "say" && e.n > R.said) { R.said = e.n; const b = { id: e.n, seat: e.p, text: spoken(e, n => n === v.me ? "你" : name(n)) }; if (!document.hidden) { cue("say"); setBubbles(l => [...l.filter(x => x.seat !== b.seat), b]); setTimeout(() => setBubbles(l => l.filter(x => x.id !== b.id)), 5200); } } }
    const jump = () => { R.shown = R.latest; R.seq = R.latest!.view?.seq ?? -1; R.match = R.latest!.match; setShown(R.latest); };
    const fresh = v && R.shown && R.match !== net.match && v.events[0]?.t === "deal";
    if (!R.busy && (!v || !R.shown || R.match !== net.match && !fresh)) { jump(); return; }
    if (R.busy) return;
    if (fresh) { R.seq = 0; R.match = net.match; setNote(""); setPop(null); R.shown = { ...net, view: { ...structuredClone(v), step: "arrange" } }; setShown(R.shown); }
    void (async () => {
      R.busy = true; setPlaying(true);
      try {
        for (;;) {
          const L = R.latest, view = L?.view; if (!L || !view || R.dead || L.match !== R.match) break; const left = view.events.filter(e => e.n > R.seq && e.t !== "say"); if (!left.length) break;
          const total = left.reduce((a, e) => a + beat(e), 0); if (document.hidden || total > 24_000 || left[0].n > R.seq + 60) break;
          const e = left[0], k = (total > 11_000 ? .5 : 1) * ((globalThis as { __gcPace?: number }).__gcPace ?? 1), name = (i: number) => i === view.me ? "你" : short(L.players[i]?.name ?? ""), cur = R.shown?.view; if (!cur) break; R.seq = e.n;
          const was = new Map<string, { x: number; y: number; w: number; h: number } | null>(), el = root.current, S = el && !calm() ? new Rig(el, k) : null; if (S && ["gun", "shot"].includes(e.t)) { if (typeof e.from === "number") was.set("b" + e.from, S.at(`[data-gun="${e.from}"]`) ?? S.bust(e.from)); was.set("g" + e.p, S.at(`[data-gun="${e.p}"]`)); }
          const next = structuredClone(cur); patch(next, e, view); R.shown = { ...L, view: next }; const p = popOf(e, view, name), text = tell(e, name);
          flushSync(() => { setShown(R.shown); if (text) setNote(text); setPop(p ? { ...p, id: ++R.id } : null); });
          if (S) try { perform(S, e, next, was); } catch { /* 动画缺一段不影响牌局 */ } const ms = beat(e) * k; if (ms) await sleep(ms, R.slot);
        }
      } finally { R.busy = false; if (!R.dead) { setPop(null); setPlaying(false); if (R.latest) jump(); } }
    })();
  }, [net]);
  return { snap: shown, note, pop, bubbles, playing, skip: () => R.slot.skip?.() };
}
