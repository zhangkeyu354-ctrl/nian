import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { CARDS, face, sp, type Slot, type Sp } from "../../../../packages/woodland/src/data.ts";
import { slotsOf, tally, type Ev, type View } from "../../../../packages/woodland/src/engine.ts";
import { beat, type WlSnapshot } from "../../../../packages/woodland/src/protocol.ts";
import { pic, short, SPOT } from "./art.tsx";
import { burst } from "./air.ts";
import { calm } from "./parts.tsx";
import { cue } from "./sfx.ts";

/** 画面中间弹出来的：别人放下的牌、冬天来了、结束 */
export interface Pop { id: number; kind: "played" | "winter" | "end"; card?: number; half?: number; title: string; text?: string; count?: number }
export function tell(e: Ev, name: (i: number) => string): string {
  const who = name(e.p), what = typeof e.card === "number" && CARDS[e.card]?.kind !== "winter" ? sp(face(e.card, (e.half as number) ?? 0).sp).name : "";
  switch (e.t) {
    case "start": return `${who}先走`; case "turn": return `轮到${who}`; case "draw": return e.why ? "" : e.deck ? `${who}从牌堆摸了 1 张` : `${who}从空地拿了${CARDS[e.card as number].faces.map(f => sp(f.sp).name).join("／")}`;
    case "winter": return ["", "第一场雪落下", "第二场雪落下", "第三场雪落下，冬天来了"][e.count as number]; case "place": return e.sapling ? `${who}种下一棵树苗` : e.slot ? `${who}让${what}住进${SPOT[e.slot as Slot]}` : `${who}种下一棵${what}`;
    case "fungi": return `${who}的${sp(e.sp as Sp).name}起作用，多摸 1 张`; case "bear": return `${who}的棕熊把空地 ${e.count} 张牌搬进山洞`; case "cave": return `${who}往山洞里藏了 ${e.count} 张`; case "sweep": return `空地满 10 张，一阵风全吹走`;
    case "again": return `${who}因为${sp(e.sp as Sp).name}，等下再走一回合`; case "bonus": return `颜色全对，${sp(e.sp as Sp).name}的奖励生效`; case "end": return "这片森林的一年结束了"; default: return "";
  }
}
/** 把一件事记到画面用的局面上；演完会换成服务器发来的正式局面。 */
function patch(v: View, e: Ev, next: View) {
  const p = v.players[e.p], card = e.card as number, drop = (ids: number[]) => { if (p.hand) p.hand = p.hand.filter(c => !ids.includes(c)); };
  switch (e.t) {
    case "turn": v.actor = e.p; v.step = "turn"; v.ask = null; break;
    case "draw": p.held++; if (e.deck) v.deck--; else v.clearing = v.clearing.filter(c => c !== card); if (p.hand && card !== undefined) p.hand = [...p.hand, card]; break;
    case "winter": v.winter = e.count as number; v.deck--; break;
    case "place": {
      const pay = (e.pay as number[]) ?? []; p.held -= 1 + pay.length; drop([card, ...pay]); v.clearing = [...v.clearing, ...pay];
      if (e.slot) p.trees = p.trees.map((t, i) => i === e.tree ? { ...t, slots: { ...t.slots, [e.slot as Slot]: [...t.slots[e.slot as Slot], { card, half: e.half as number, turn: v.turn }] } } : t); else p.trees = [...p.trees, { card: card ?? -1, sapling: !!e.sapling, slots: slotsOf() }]; break;
    }
    case "flip": v.clearing = [...v.clearing, card]; v.deck--; break;
    case "bear": p.cave += e.count as number; v.clearing = []; break;
    case "cave": p.cave += e.count as number; p.held -= e.count as number; if (p.hand) { const keep = next.players[e.p].hand ?? []; const go = p.hand.filter(c => !keep.includes(c)).slice(0, e.count as number); drop(go); } break;
    case "sweep": v.clearing = []; break;
    case "end": v.step = "over"; break;
  }
  const now = tally(v.players.map(q => ({ trees: q.trees, cave: Array(q.cave).fill(0) }))); v.players.forEach((q, i) => { q.score = now.scores[i]; });
}
type R = { x: number; y: number; w: number; h: number };
class Rig {
  readonly layer: HTMLElement; private ox: number; private oy: number;
  constructor(readonly root: HTMLElement, readonly k: number) { this.layer = root.querySelector<HTMLElement>(".wl-layer")!; const r = this.layer.getBoundingClientRect(); this.ox = r.left; this.oy = r.top; }
  $(q: string) { return this.root.querySelector<HTMLElement>(q); }
  rect(n: Element | null): R | null { const r = n?.getBoundingClientRect(); return r?.width ? { x: r.left - this.ox + r.width / 2, y: r.top - this.oy + r.height / 2, w: r.width, h: r.height } : null; }
  at(q: string) { return this.rect(this.$(q)); }
  run(n: Element | null | undefined, f: Keyframe[], ms: number, o: { delay?: number; ease?: string; keep?: boolean; done?: () => void } = {}) { if (!n) return; const a = n.animate(f, { duration: ms * this.k, delay: (o.delay ?? 0) * this.k, easing: o.ease ?? "cubic-bezier(.25,.8,.35,1)", fill: o.keep ? "backwards" : "both" }); a.onfinish = () => { o.done?.(); if (!o.keep) n.remove(); }; a.oncancel = () => { if (!o.keep) n.remove(); }; }
  /** 一张牌沿弧线飞过去；html 不写就是牌背 */
  fly(a: R | null, b: R | null, o: { html?: string; ms?: number; delay?: number; spin?: number; land?: () => void; fade?: boolean } = {}) {
    if (!a || !b) return; const n = document.createElement("span"); n.className = "wl-fly"; n.style.setProperty("--w", a.w + "px"); Object.assign(n.style, { left: a.x - a.w / 2 + "px", top: a.y - a.w * .7 + "px" }); n.innerHTML = o.html ?? '<span class="wl-card" data-kind="back"><i></i></span>'; this.layer.append(n);
    const dx = b.x - a.x, dy = b.y - a.y, s = b.w / a.w, lift = Math.min(70, 18 + Math.hypot(dx, dy) * .16), spin = o.spin ?? 8;
    this.run(n, Array.from({ length: 15 }, (_, i) => { const t = i / 14, e = t * t * (3 - 2 * t), up = Math.sin(Math.PI * e); return { transform: `translate(${dx * e}px,${dy * e - up * lift}px) rotate(${Math.sin(Math.PI * t * 2) * spin}deg) scale(${1 + (s - 1) * e + up * .12})`, opacity: o.fade && t > .8 ? (1 - t) * 5 : 1 }; }), o.ms ?? 420, { delay: o.delay, ease: "linear", done: o.land });
  }
  /** 新节点从旧位置滑过来 */
  from(n: HTMLElement | null, a: R | null, ms = 420, delay = 0) { const b = this.rect(n); if (!n || !a || !b) return; const dx = a.x - b.x, dy = a.y - b.y; this.run(n, [{ transform: `translate(${dx}px,${dy}px) scale(${a.w / b.w})`, zIndex: 9 }, { transform: `translate(${dx * .4}px,${dy * .4 - 34}px) scale(1.12) rotate(3deg)`, offset: .55, zIndex: 9 }, { transform: "none", zIndex: 9 }], ms, { keep: true, delay }); }
  bump(n: Element | null | undefined) { this.run(n, [{ transform: "none" }, { transform: "scale(1.16)", offset: .4 }, { transform: "none" }], 360, { keep: true }); }
  word(r: R | null, text: string, tone = "good") { if (!r) return; const n = document.createElement("span"); n.className = "wl-word"; n.dataset.tone = tone; n.textContent = text; Object.assign(n.style, { left: Math.max(62, r.x) + "px", top: (r.y < 100 ? r.y + r.h * 1.5 : r.y - r.h * .3) + "px" }); this.layer.append(n); this.run(n, [{ transform: "translate(-50%,-30%) scale(.4)", opacity: 0 }, { transform: "translate(-50%,-60%) scale(1.2)", opacity: 1, offset: .18 }, { transform: "translate(-50%,-70%) scale(1)", opacity: 1, offset: .7 }, { transform: "translate(-50%,-150%)", opacity: 0 }], 1250); }
}
const LEAVES: Record<string, string[]> = { linden: ["#dbe072", "#8ba737", "#fff3a6"], oak: ["#9bb65a", "#4b7436", "#c79146"], fir: ["#8cc4b8", "#317074"], birch: ["#f4e586", "#dccb52"], beech: ["#b7da7a", "#4d9145"], maple: ["#f8c862", "#e8963a", "#d0682a"], douglas: ["#9dbb76", "#3c6040"], chestnut: ["#93bd5e", "#fff5ea", "#f0968f"] };
/** 演一件事。局面已经换好，这里只补动作和声音。 */
function perform(S: Rig, e: Ev, v: View, was: { clearing: Map<number, R>; hand: Map<number, R>; score: number }, watching: number) {
  const deck = S.at(".wl-deck .wl-card"), chip = S.at(`[data-seat="${e.p}"]`), mine = e.p === v.me, card = e.card as number, body = S.root;
  switch (e.t) {
    case "start": body.querySelectorAll<HTMLElement>(".wl-hand [data-hand]").forEach((n, i) => { S.from(n, deck, 520, i * 130); cue("deal", i * 130 * S.k); }); v.players.forEach((_, i) => { if (i !== v.me) for (let j = 0; j < 3; j++) S.fly(deck, S.at(`[data-seat="${i}"]`), { delay: 80 * j + 60 * i, fade: true }); }); break;
    case "turn": S.bump(S.$(`[data-seat="${e.p}"]`)); cue(mine ? "mine" : "turn"); break;
    case "draw": cue("deal"); if (mine) S.from(S.$(`[data-hand="${card}"]`), e.deck ? deck : was.clearing.get(card) ?? deck, 330); else if (e.deck) S.fly(deck, chip, { ms: 330, fade: true }); else S.fly(was.clearing.get(card) ?? null, chip, { ms: 380, fade: true, html: `<img class="wl-flypic" src="${pic(CARDS[card]!.faces[0]!.sp)}" alt="">` }); break;
    case "place": {
      const pay = (e.pay as number[]) ?? [], from = mine ? null : chip; pay.forEach((c, i) => S.from(S.$(`[data-clear="${c}"]`), was.hand.get(c) ?? from, 460, i * 70));
      const here = watching === e.p, at = e.slot ? e.tree : v.players[e.p].trees.length - 1, spot = here ? S.$(e.slot ? `[data-lives="${card}"]` : `[data-tree="${at}"]`) : null, id = e.sapling ? "beech" : face(card, e.half as number).sp as string, r = S.rect(spot), start = was.hand.get(card);
      if (spot && e.slot) { const b = r!, a = start ?? chip; S.run(spot.firstElementChild, [{ transform: a ? `translate(${a.x - b.x}px,${a.y - b.y}px) scale(.8)` : "translateY(-90px)", opacity: .2 }, { transform: "translateY(-26px) scale(1.18) rotate(-5deg)", opacity: 1, offset: .55 }, { transform: "translateY(0) scale(1.12,.84)", offset: .72 }, { transform: "translateY(-5px) scale(.96,1.06)", offset: .85 }, { transform: "none" }], 700, { keep: true }); setTimeout(() => { cue("land"); if (b) burst(b.x, b.y + b.h * .35, LEAVES[face(card, e.half as number).sym]!, 12); }, 480 * S.k); S.run(S.$(`[data-tree="${e.tree}"] .wl-trunk`), [{ transform: "none" }, { transform: "rotate(1.6deg)", offset: .3 }, { transform: "rotate(-1.1deg)", offset: .6 }, { transform: "none" }], 620, { keep: true, delay: 470 }); }
      else if (spot) { S.run(spot.querySelector(".wl-trunk"), [{ transform: "scale(.12,.04)", opacity: .3 }, { transform: "scale(.72,1.1)", opacity: 1, offset: .5 }, { transform: "scale(1.08,.94)", offset: .72 }, { transform: "scale(.98,1.02)", offset: .87 }, { transform: "none" }], 740, { keep: true }); cue("grow"); setTimeout(() => { if (r) burst(r.x, r.y - r.h * .1, LEAVES[id] ?? LEAVES.beech!, 26); }, 380 * S.k); }
      else cue(e.slot ? "land" : "grow");
      const gain = v.players[e.p].score - was.score; if (gain) setTimeout(() => S.word(r ?? chip, (gain > 0 ? "+" : "") + gain, gain > 0 ? "good" : "bad"), 560 * S.k); break;
    }
    case "flip": cue("flip"); { const n = S.$(`[data-clear="${card}"]`), b = S.rect(n); if (n && b && deck) S.run(n, [{ transform: `translate(${deck.x - b.x}px,${deck.y - b.y}px) rotateY(180deg)` }, { transform: `translate(${(deck.x - b.x) * .4}px,-20px) rotateY(80deg)`, offset: .5 }, { transform: "none" }], 460, { keep: true }); } break;
    case "fungi": cue("spark"); body.querySelectorAll(`[data-owner="${e.p}"] [data-sp="${e.sp}"]`).forEach(n => { S.bump(n.firstElementChild); const r = S.rect(n); if (r) burst(r.x, r.y, ["#fff2b0", "#f7c552", "#fffbe6"], 10, .6); }); break;
    case "bear": { cue("bear"); const to = S.at(`[data-cave="${e.p}"]`) ?? chip; let i = 0; for (const [c, a] of was.clearing) S.fly(a, to, { delay: i++ * 45, ms: 520, fade: true, spin: 20, html: `<img class="wl-flypic" src="${pic(CARDS[c]!.faces[0]!.sp)}" alt="">` }); setTimeout(() => { S.bump(S.$(`[data-cave="${e.p}"]`)); S.word(to, "+" + (e.count as number)); }, 620 * S.k); break; }
    case "cave": { cue("bear"); const to = S.at(`[data-cave="${e.p}"]`) ?? chip; for (let i = 0; i < (e.count as number); i++) S.fly(mine ? S.at(".wl-hand") && { ...S.at(".wl-hand")!, w: 50 } : chip, to, { delay: i * 60, fade: true }); S.bump(S.$(`[data-cave="${e.p}"]`)); break; }
    case "sweep": { cue("wind"); let i = 0; for (const [c, a] of was.clearing) { S.fly(a, { x: a.x + 460 + i * 20, y: a.y - 130 + (i % 3) * 50, w: a.w, h: a.h }, { delay: i++ * 35, ms: 780, spin: 60, fade: true, html: `<img class="wl-flypic" src="${pic(CARDS[c]!.faces[0]!.sp)}" alt="">` }); burst(a.x, a.y, ["#e8963a", "#dccb52", "#9bb65a"], 3, 1.6); } break; }
    case "again": cue("again"); S.word(chip, "再走一回合"); break; case "bonus": cue("bonus"); S.word(chip, "颜色全对"); break; case "winter": cue(e.count === 3 ? "end" : "snow"); break; case "end": break;
  }
}
const sleep = (ms: number, slot: { skip?: () => void }) => new Promise<void>(r => { const t = setTimeout(r, ms); slot.skip = () => { clearTimeout(t); r(); }; });

export function useStaged(net: WlSnapshot | null, root: RefObject<HTMLElement | null>, watching: number) {
  const [shown, setShown] = useState<WlSnapshot | null>(null), [note, setNote] = useState(""), [pop, setPop] = useState<Pop | null>(null), [playing, setPlaying] = useState(false);
  const R = useRef({ latest: null as WlSnapshot | null, shown: null as WlSnapshot | null, seq: -1, match: -1, busy: false, dead: false, slot: {} as { skip?: () => void }, id: 0, watching }).current; R.watching = watching;
  useEffect(() => { R.dead = false; return () => { R.dead = true; R.slot.skip?.(); }; }, []);
  useEffect(() => {
    if (!net) { R.latest = R.shown = null; R.seq = R.match = -1; setShown(null); return; } R.latest = net; const v = net.view;
    const jump = () => { R.shown = R.latest; R.seq = R.latest!.view?.seq ?? -1; R.match = R.latest!.match; setShown(R.latest); };
    const fresh = v && R.shown && R.match !== net.match && v.events[0]?.t === "start" && v.seq < 6;
    if (!R.busy && (!v || !R.shown || R.match !== net.match && !fresh)) { jump(); return; }
    if (R.busy) return;
    if (fresh) { R.seq = 0; R.match = net.match; R.shown = { ...net, view: { ...structuredClone(v), step: "turn" } }; setShown(R.shown); }
    void (async () => {
      R.busy = true; setPlaying(true); await Promise.resolve(); // 还在 effect 里时 flushSync 不会真的刷新，第一件事就没有新节点可演
      try {
        for (;;) {
          const L = R.latest, view = L?.view; if (!L || !view || R.dead || L.match !== R.match) break; const left = view.events.filter(e => e.n > R.seq); if (!left.length) break;
          const total = left.reduce((a, e) => a + beat(e), 0); if (document.hidden || total > 22_000 || left[0].n > R.seq + 1 && R.seq > 0) break;
          const e = left[0], k = (total > 9000 ? .55 : 1) * ((globalThis as { __wlPace?: number }).__wlPace ?? 1), name = (i: number) => i === view.me ? "你" : short(L.players[i]?.name ?? ""), cur = R.shown?.view; if (!cur) break; R.seq = e.n;
          const el = root.current, S = el && !calm() ? new Rig(el, k) : null, was = { clearing: new Map<number, R>(), hand: new Map<number, R>(), score: cur.players[e.p].score };
          if (S) { el!.querySelectorAll<HTMLElement>("[data-clear]").forEach(n => { const r = S.rect(n); if (r) was.clearing.set(Number(n.dataset.clear), r); }); el!.querySelectorAll<HTMLElement>("[data-hand]").forEach(n => { const r = S.rect(n); if (r) was.hand.set(Number(n.dataset.hand), r); }); }
          const next = structuredClone(cur); patch(next, e, view); R.shown = { ...L, view: next }; const text = tell(e, name), who = name(e.p);
          const p: Omit<Pop, "id"> | null = e.t === "place" && e.p !== view.me && !e.sapling ? { kind: "played", card: e.card as number, half: e.half as number, title: who, text: e.slot ? `让${sp(face(e.card as number, e.half as number).sp).name}住进${SPOT[e.slot as Slot]}` : `种下${sp(face(e.card as number, 0).sp).name}` } : e.t === "winter" ? { kind: "winter", title: ["", "第一场雪", "第二场雪", "冬天来了"][e.count as number], count: e.count as number, text: ["", "再下两场雪，这一年就结束", "再翻到一场雪，马上结束", "这一局到此为止，开始算分"][e.count as number] } : null;
          flushSync(() => { setShown(R.shown); if (text) setNote(text); setPop(p ? { ...p, id: ++R.id } : null); });
          if (S) try { perform(S, e, next, was, R.watching); } catch { /* 动画缺一段不影响牌局 */ }
          const ms = beat(e) * k; if (ms) await sleep(ms, R.slot);
        }
      } finally { R.busy = false; if (!R.dead) { setPop(null); setPlaying(false); if (R.latest) jump(); } }
    })();
  }, [net]);
  return { snap: shown, note, pop, playing, skip: () => R.slot.skip?.() };
}
