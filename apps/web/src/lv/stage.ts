import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { ACTIONS, CASINOS, GRAY, PUNCH, prizeText, sorted, TILES, type Die, type Fxe, type State, type TileId } from "../../../../packages/las-vegas/src/engine.ts";
import type { LvSnapshot } from "../../../../packages/las-vegas/src/protocol.ts";
import { beat } from "../../../../packages/las-vegas/src/show.ts";
import { billHtml, chipHtml, pipsHtml } from "./art.tsx";
import { calm, landing } from "./num.tsx";
import { BILLS, Particles } from "./particles.ts";
import { cue } from "./sfx.ts";

export interface Banner { id: number; kind: "big" | "tile" | "card"; title: string; text?: string; dice?: [number, number]; win?: boolean; card?: number; piles?: [number[], number[]]; fists?: number }
type Spot = { left: number; top: number; width: number; height: number };
const spot = (n: Element | null | undefined): Spot | null => { const r = n?.getBoundingClientRect(); return r && r.width ? { left: r.left, top: r.top, width: r.width, height: r.height } : null; };
const mid = (r: Spot) => [r.left + r.width / 2, r.top + r.height / 2] as const;
const box = (r: Spot, w: number, h: number): Spot => { const [x, y] = mid(r); return { left: x - w / 2, top: y - h / 2, width: w, height: h }; };
/** 飞在半空的一张钞票。 */
const note = (v: number) => { const n = make("lv-bill", billHtml(v)); n.dataset.v = String(v); return n; };
const make = (cls: string, html = "") => { const n = document.createElement("span"); n.className = cls; n.innerHTML = html; return n; };

/** 把一件事记到画面用的局面上。只求画面对得上，演完会换成服务器发来的正式局面。 */
function patch(v: State, e: Fxe, next: State, me: number) {
  const ids = (Array.isArray(e.ids) ? e.ids : []) as number[], p = v.players[e.p], b = v.board, at = e.at as number;
  const grab = (id: number): Die | null => {
    for (const l of [...v.players.map(q => q.dice), ...v.casinos.map(c => c.dice), b.bar, b.double]) { const i = l.findIndex(d => d.id === id); if (i >= 0) return l.splice(i, 1)[0]; }
    const i = b.nice.findIndex(d => d?.id === id); if (i >= 0) { const d = b.nice[i]; b.nice[i] = null; return d; } if (b.gold?.id === id) { const d = b.gold; b.gold = null; return d; } return null;
  };
  const into = (list: number[], to: number) => list.forEach(id => { const d = grab(id); if (d) { if (to < 6) d.f = to + 1; v.casinos[to].dice.push(d); } }), home = (list: number[]) => list.forEach(id => { const d = grab(id); if (d && d.o >= 0) { delete d.f; v.players[d.o].dice.push(d); } });
  const earn = (who: number, n: number) => { const q = v.players[who]; if (!q) return; if (q.hid === undefined) q.notes.push(n); else q.hid++; q.won += n; }, rep = () => { let r = v.report.find(x => x.at === at); if (!r) v.report.push(r = { at, wins: [], ties: [], left: [] }); return r; };
  switch (e.t) {
    case "turn": v.actor = e.p; v.phase = "turn"; v.players.forEach(q => q.dice.forEach(d => { delete d.f; })); break;
    case "roll": v.actor = e.p; p.dice = structuredClone(next.players[e.p].dice); v.phase = "place"; break;
    case "place": into(ids, at); break; case "move": into(ids, e.to as number); break; case "back": case "kick": home(ids); break;
    case "extra": ids.forEach(id => v.casinos[e.to as number].dice.push({ id, o: e.p, f: (e.to as number) + 1, black: true })); break;
    case "gray": ids.forEach(id => v.casinos[e.to as number].dice.push({ id, o: GRAY, f: (e.to as number) + 1 })); break; case "ungray": ids.forEach(grab); break;
    case "double": ids.forEach(id => { const d = grab(id); if (d) b.double.push(d); }); break;
    case "seat": { const d = grab(ids[0]), i = e.slot as number, old = b.nice[i]; if (d) b.nice[i] = d; if (old) { if (b.sign.at === i) home([old.id]); else v.casinos[i].dice.push(old); } break; }
    case "gold": { const d = grab(ids[0]), old = b.gold; if (d) b.gold = d; if (old && old.o >= 0) { delete old.f; v.players[old.o].dice.push(old); } break; }
    case "bar": ids.forEach(id => { const d = grab(id); if (d) b.bar.push(d); }); home(e.back as number[]); break;
    case "prize": if (e.chips) p.chips += e.chips as number; if (e.cash) earn(e.p, e.cash as number); break;
    case "win": { const l = v.casinos[at].notes, i = l.indexOf(e.v as number); if (i >= 0) l.splice(i, 1); rep().wins.push({ o: e.p, v: e.v as number, w: 0 }); if (e.p >= 0) earn(e.p, e.v as number); break; }
    case "tied": rep().ties = e.who as number[]; break; case "nobody": rep().left = v.casinos[at].notes; v.casinos[at].notes = []; break;
    case "rainbow": { const l = v.casinos[at].notes, i = l.indexOf(0); if (i >= 0) l[i] = e.v as number; v.casinos[at].notes = sorted(l); break; } case "added": v.casinos[at].notes = sorted([...v.casinos[at].notes, e.v as number]); break;
    case "sign": b.sign = { at, pos: (b.sign.pos + 1) % 6 }; break; case "five": b.five = e.p; break; case "power": b.power = e.off ? null : e.p; break;
    case "pass": if (!e.free) p.chips--; break; case "card": p.card = null; break; case "hit": p.hit = true; p.mark++; break; case "fine": p.won -= e.n as number; if (e.p !== me) break; p.notes = [...next.players[me].notes]; break;
    case "black": if (e.why === "A2") b.pot = e.win ? 0 : Math.min(5, b.pot + 1); break; case "payday": v.actor = -1; v.phase = "turn"; break;
  }
}
/** 操作台上那句旁白。 */
function tell(e: Fxe, name: (i: number) => string): string | null {
  const who = e.p >= 0 ? name(e.p) : "", n = Array.isArray(e.ids) ? e.ids.length : 0, at = CASINOS[(e.at ?? e.to ?? e.from) as number] ?? "";
  switch (e.t) {
    case "turn": return `轮到${who}`; case "roll": return `${who}${e.again ? "重掷" : "掷骰子"}`; case "place": return `${who}放 ${n} 颗到${at}`; case "move": return `${who}往${at}多放 ${n} 颗`; case "back": return `${who}从${at}收回 ${n} 颗`; case "kick": return `${who}在${at}踢走一颗`;
    case "gray": return `${who}放 ${n} 颗灰骰到${at}`; case "ungray": return `${who}搬走${at}的灰骰`; case "double": return `${who}挪 ${n} 颗去加注`; case "seat": return `${who}占了 ${(e.slot as number) + 1} 点座位`; case "gold": return `${who}占住金座`; case "bar": return n ? `${n} 颗骰子被关进酒吧` : null;
    case "prize": return e.cash || e.chips ? `${who}得 ${prizeText({ cash: e.cash as number, chips: e.chips as number })}` : null; case "sign": return `${who}把禁止牌挂到${at}`; case "power": return e.off ? `${who}的包场牌收回了` : `${who}拿到包场牌`; case "five": return `${who}先到五颗`; case "pass": return `${who}这回合不放`; case "second": return `${who}还要再放一家`;
    case "payday": return "骰子都放完了，开奖"; case "tied": return `${at}有人打平`; case "win": return e.p < 0 ? `${at}的 ${e.v} 万被没收` : `${who}在${at}赢 ${e.v} 万`; case "nobody": return `${at}剩下的没人拿`; case "rainbow": return `彩虹钞翻出 ${e.v} 万`; case "added": return `${at}添了 ${e.v} 万`; case "hit": return `${who}赢到目标钞票`; case "lucky": return `${at}的平手算${who}赢`; case "fine": return `${who}交 ${e.n} 万`; case "bust": return "没猜中，奖金没了"; case "hide": return `${who}藏好了`; case "split": return `${who}分好了两堆`; case "neutral": return "中立骰先占几家"; case "mark": return e.now ? `${at}提前开奖` : `${who}盯上了${at}`; case "swapped": return `${who}换了一张钞票`;
    default: return null;
  }
}
/** 有些事要在牌桌中间亮一块牌子。 */
function sign(e: Fxe, next: LvSnapshot, name: (i: number) => string): Omit<Banner, "id"> | null {
  const who = e.p >= 0 ? name(e.p) : "";
  switch (e.t) {
    case "round": return { kind: "big", title: `第 ${e.r} 轮`, text: e.r === next.view!.rounds ? "最后一轮" : `一共 ${next.view!.rounds} 轮` }; case "payday": return { kind: "big", title: "开奖", text: "从 1 点赌场开始发钱" };
    case "black": { const t = TILES[e.why as TileId], d = e.dice as [number, number], sum = d[0] + d[1]; return { kind: "tile", title: t.name, dice: d, win: e.win as boolean | undefined, text: e.why === "A2" ? e.win ? `${who}中了` : `${who}没中，彩池涨了` : e.why === "B2" ? e.win === undefined ? `${who}先掷出 ${sum}` : e.win ? `${sum}，猜对了` : `${sum}，没猜中` : e.why === "B1" ? `${who}能多放这两颗` : `${who}挑一个点数领奖` }; }
    case "guess": return { kind: "tile", title: `藏了 ${e.n} 个`, fists: e.n as number, win: !e.hit, text: e.hit ? `${who}猜中了，${name(e.by as number)}没有奖` : `${who}猜 ${e.g} 个，没中。${name(e.by as number)}得 ${prizeText(PUNCH[e.n as number])}` };
    case "card": return { kind: "card", title: ACTIONS[e.id as number].name, card: e.id as number, text: `${who}打出行动牌` }; case "opened": return { kind: "tile", title: "黑盒", piles: [e.got as number[], e.other as number[]], text: `${who}挑了左边这堆` }; case "five": return { kind: "tile", title: "先到五颗", text: `${who}开奖时多拿 10 万` };
    default: return null;
  }
}

class Rig {
  readonly layer: HTMLElement; private off: Spot;
  constructor(readonly root: HTMLElement, readonly k: number, readonly bits: Particles) { this.layer = root.querySelector<HTMLElement>(".lv-layer")!; this.off = spot(this.layer) ?? { left: 0, top: 0, width: 0, height: 0 }; }
  $(q: string) { return this.root.querySelector<HTMLElement>(q); }
  seat(p: number, goal?: "chips" | "cash") { return spot(goal && this.$(`[data-seat="${p}"] [data-goal="${goal}"]`)) ?? spot(this.$(`[data-seat="${p}"]`)); }
  casino(at: number) { return this.$(`[data-casino="${at}"]`); }
  tile(id: string) { return this.$(`[data-tile="${id}"]`); }
  dice() { const m = new Map<string, { r: Spot; n: HTMLElement }>(); this.root.querySelectorAll<HTMLElement>(".lv-play [data-die]").forEach(n => { const r = spot(n); if (r && !n.dataset.die!.startsWith("-")) m.set(n.dataset.die!, { r, n: n.cloneNode(true) as HTMLElement }); }); return m; }
  fly(n: HTMLElement, from: Spot, to: Spot, o: { delay?: number; ms?: number; arc?: number; spin?: number; land?: () => void } = {}) {
    n.classList.add("lv-ghost"); Object.assign(n.style, { left: from.left - this.off.left + "px", top: from.top - this.off.top + "px", width: from.width + "px", height: from.height + "px" }); this.layer.append(n);
    const [ax, ay] = mid(from), [bx, by] = mid(to), dx = bx - ax, dy = by - ay, size = Math.max(.3, Math.min(2.4, to.width / from.width)), lift = o.arc ?? Math.min(70, 22 + Math.hypot(dx, dy) * .14), frames: Keyframe[] = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14, e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2; frames.push({ transform: `translate(${dx * e}px,${dy * e - Math.sin(Math.PI * e) * lift}px) rotate(${(o.spin ?? 0) * (1 - e)}deg) scale(${1 + (size - 1) * e + Math.sin(Math.PI * e) * .22})` }); }
    const run = n.animate(frames, { duration: (o.ms ?? 420) * this.k, delay: (o.delay ?? 0) * this.k, fill: "both" }); run.onfinish = () => { o.land?.(); n.remove(); }; run.oncancel = () => n.remove();
  }
  hide(n: Element | null | undefined, ms: number) { n?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms * this.k }); }
  pop(n: Element | null | undefined, delay = 0, how: Keyframe[] = [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: "scale(1.16)", offset: .6 }, { opacity: 1, transform: "none" }], ms = 280) { n?.animate(how, { duration: ms * this.k, delay: delay * this.k, fill: "backwards", easing: "cubic-bezier(.3,.8,.4,1)" }); }
  thump(n: Element | null | undefined, delay = 0) { n?.animate([{ transform: "none" }, { transform: "translateY(3px) scale(1.012,.985)", offset: .35 }, { transform: "none" }], { duration: 240 * this.k, delay: delay * this.k }); }
  shake(n: Element | null | undefined) { n?.animate([0, -5, 5, -4, 3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 380 * this.k }); }
  float(r: Spot | null, text: string, tone: "good" | "bad") {
    if (!r) return; const n = make("lv-float"); n.textContent = text; n.dataset.tone = tone; this.layer.append(n); const w = n.offsetWidth, x = Math.max(4, Math.min(this.off.width - w - 4, r.left - this.off.left + r.width / 2 - w / 2)); let y = r.top - this.off.top + r.height + 6; if (y > this.off.height - 40) y = r.top - this.off.top - 34;
    Object.assign(n.style, { left: x + "px", top: y + "px" }); const a = n.animate([{ transform: "translateY(10px) scale(.6)", opacity: 0 }, { transform: "translateY(-2px) scale(1.1)", opacity: 1, offset: .15 }, { transform: "none", opacity: 1, offset: .76 }, { transform: "translateY(-10px)", opacity: 0 }], { duration: 1150 * this.k, fill: "both", easing: "ease-out" }); a.onfinish = a.oncancel = () => n.remove();
  }
}
const TURN = ["", "rotateY(180deg)", "rotateY(90deg)", "rotateY(-90deg)", "rotateX(90deg)", "rotateX(-90deg)"];
/** 滚的时候拼成一颗六面的方块，停稳就拆掉。 */
function tumble(n: HTMLElement, top: number, ms: number, delay: number, i: number) {
  const size = n.offsetWidth; if (!size) return; const [right, up] = [1, 2, 3].filter(f => f !== top && f !== 7 - top);
  const cube = make("lv-spin");
  cube.innerHTML = [top, 7 - top, right, 7 - right, up, 7 - up].map((f, j) => `<span data-side="${j}" style="transform:${TURN[j]} translateZ(${size / 2 - .5}px)">${pipsHtml(f, "var(--p)")}</span>`).join(""); n.append(cube); n.dataset.spin = "";
  const x = (i % 2 ? 1 : -1) * (2 + i % 2) * 360 + 40, y = (i % 3 ? -1 : 1) * 720 - 50, at = (a: number, b: number, z = 0) => `translateZ(${-size / 2}px) rotateX(${a}deg) rotateY(${b}deg) rotateZ(${z}deg)`;
  const a = cube.animate([{ transform: at(x, y, 60) }, { transform: at(x * .42, y * .42, 26), offset: .45 }, { transform: at(x * .12, y * .12, 9), offset: .74 }, { transform: at(0, 0, -4), offset: .92 }, { transform: at(0, 0) }], { duration: ms, delay, fill: "backwards" }); a.onfinish = a.oncancel = () => { cube.remove(); delete n.dataset.spin; };
}
function toss(S: Rig, die: HTMLElement, from: Spot | null, again: boolean, i: number) {
  const to = spot(die); if (!to) return; const k = S.k, ms = again ? 680 : 760, delay = i * 28, [tx, ty] = mid(to), [sx, sy] = from ? mid(from) : [tx, ty - 90], dx = again ? 0 : sx - tx, dy = again ? 0 : sy - ty, side = (i % 2 ? 1 : -1) * (6 + Math.random() * 14);
  die.animate(again ? [{ transform: "none" }, { transform: `translate(${side}px,-54px) scale(1.15)`, offset: .3, easing: "ease-in" }, { transform: `translate(${side * .5}px,3px) scale(1,.94)`, offset: .62, easing: "ease-out" }, { transform: `translate(${side * .3}px,-13px)`, offset: .77, easing: "ease-in" }, { transform: "none" }] : [{ transform: `translate(${dx}px,${dy}px) scale(.3)`, opacity: 0 }, { opacity: 1, offset: .06 }, { transform: `translate(${dx * .45}px,${dy * .45 - 34}px) scale(1.2)`, offset: .3, easing: "ease-in" }, { transform: `translate(${dx * .12 + side}px,4px) scale(1,.94)`, offset: .6, easing: "ease-out" }, { transform: `translate(${side * .5}px,-16px)`, offset: .76, easing: "ease-in" }, { transform: `translate(${side * .15}px,2px)`, offset: .9 }, { transform: "none", opacity: 1 }], { duration: ms * k, delay: delay * k, fill: "backwards" });
  tumble(die, Number(die.dataset.f), ms * k, delay * k, i); if (i === 0) cue("dice", ms * .6 * k);
}

/** 演一件事：先记下东西原来在哪，换上新画面，再让它们从原处过去。 */
function perform(S: Rig, e: Fxe, show: () => void) {
  const k = S.k, before = S.dice(), at = e.at as number, bill = e.t === "win" || e.t === "nobody" ? spot(S.$(`[data-casino="${at}"] .lv-bill[data-live][data-v="${e.v}"]`)) : null, place = (n: Element | null) => spot(n) ?? S.seat(Math.max(0, e.p)) ?? { left: 0, top: 0, width: 1, height: 1 };
  if (e.t === "win" && e.p >= 0) landing[e.p + ":cash"] = 420 * k; if (e.t === "prize") { landing[e.p + ":cash"] = landing[e.p + ":chips"] = 420 * k; } if (e.t === "pass") landing[e.p + ":chips"] = 0;
  show();
  const ids = new Set(((Array.isArray(e.ids) ? e.ids : []) as number[]).map(String)); for (const x of (Array.isArray(e.back) ? e.back : []) as number[]) ids.add(String(x)); if (typeof e.out === "number") ids.add(String(e.out));
  // 换了地方的骰子飞过去，挤开的滑过去
  if (e.t !== "roll" && e.t !== "round" && e.t !== "turn") {
    let i = 0; const now = new Map<string, HTMLElement>(); S.root.querySelectorAll<HTMLElement>(".lv-play [data-die]").forEach(n => now.set(n.dataset.die!, n));
    for (const id of ids) { const old = before.get(id), n = now.get(id), to = spot(n); if (!old && !n) continue; const o = Number((n ?? old!.n).dataset.o), a = old?.r ?? S.seat(e.p >= 0 ? e.p : o) ?? to!, b = to ?? S.seat(o) ?? a, ghost = (n ?? old!.n).cloneNode(true) as HTMLElement, w = Math.max(12, old?.r.width ?? 18), d = i * 55, j = i; if (n) S.hide(n, d + 400); S.fly(ghost, box(a, w, w), b, { delay: d, ms: 400, spin: i % 2 ? 200 : -200, land: () => { cue("land", 0, j); } }); i++; }
    for (const [id, n] of now) { const old = before.get(id), to = spot(n); if (ids.has(id) || !old || !to) continue; const dx = old.r.left - to.left, dy = old.r.top - to.top; if (Math.abs(dx) + Math.abs(dy) > 2 && Math.hypot(dx, dy) < 260) n.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 280 * k, easing: "ease-out" }); }
    if (ids.size && e.t === "place") S.thump(S.casino(at), 400);
  }
  switch (e.t) {
    case "round": S.root.querySelectorAll<HTMLElement>(".lv-casino").forEach((n, i) => { S.pop(n, i * 55, [{ opacity: 0, transform: "translateY(26px)" }, { opacity: 1, transform: "translateY(-3px)", offset: .7 }, { opacity: 1, transform: "none" }], 340); n.querySelectorAll(".lv-slotted").forEach((x, j) => { S.pop(x, 420 + i * 90 + j * 60, [{ opacity: 0, transform: "translateY(-40px) rotate(-16deg)" }, { opacity: 1, transform: "none" }], 260); }); cue("card", (440 + i * 90) * k); }); break;
    case "neutral": S.root.querySelectorAll('.lv-strip [data-o="-1"]').forEach((n, i) => { S.pop(n, i * 60); cue("land", i * 60 * k, i); }); break;
    case "roll": { cue("throw"); const from = S.seat(e.p); S.root.querySelectorAll<HTMLElement>(".lv-tray [data-die]").forEach((n, i) => toss(S, n, from, !!e.again, i)); break; }
    case "win": { const to = e.p >= 0 ? S.seat(e.p, "cash") : null, from = bill ?? place(S.casino(at)), g = note(e.v as number); cue("bill", 0, e.rank as number); const slots = S.root.querySelectorAll(`[data-casino="${at}"] [data-gone]`); S.hide(slots[slots.length - 1], 180);
      if (to) S.fly(g, from, box(to, 26, 16), { ms: 520, spin: -14, land: () => { cue("drop"); S.float(S.seat(e.p), `+${e.v} 万`, "good"); const [x, y] = mid(to); S.bits.burst("bill", x, y, { count: (e.v as number) >= 7 ? 12 : 6, colors: BILLS, speed: 150, angle: 1.57, spread: 2.4, size: 6, life: 700 }); } }); else { g.style.opacity = ".7"; S.fly(g, from, { ...from, top: from.top - 40, width: from.width * .3 }, { ms: 420 }); } break; }
    case "prize": { const from = spot(S.tile(String(e.why))) ?? place(null), to = S.seat(e.p, e.cash ? "cash" : "chips"); if (!to || !e.cash && !e.chips) break; const n = e.cash ? 1 : e.chips as number; for (let i = 0; i < n; i++) { const g = e.cash ? note(e.cash as number) : make("lv-coin", chipHtml); S.fly(g, e.cash ? box(from, 40, 24) : box(from, 20, 20), e.cash ? box(to, 26, 16) : box(to, 13, 13), { ms: 460, delay: i * 80, spin: 90, land: i === n - 1 ? () => { cue(e.cash ? "drop" : "chip"); S.float(S.seat(e.p), "+" + prizeText({ cash: e.cash as number, chips: e.chips as number }), "good"); } : undefined }); } if (e.cash) cue("bill"); break; }
    case "tied": (e.who as number[]).forEach(o => S.shake(S.$(`[data-casino="${at}"] .lv-group[data-o="${o}"]`))); cue("tie"); break;
    case "tile": { const n = S.tile(String(e.id)); n?.animate([{ transform: "none" }, { transform: "scale(1.08)", offset: .4 }, { transform: "none" }], { duration: 400 * k }); cue("slot"); break; }
    case "black": cue("throw"); cue(e.win === false ? "tie" : "win", 780 * k); break; case "guess": cue(e.hit ? "tie" : "win", 260 * k); break; case "opened": cue("card"); cue("win", 500 * k); break;
    case "sign": S.pop(S.$(`[data-casino="${at}"] .lv-barrier`), 0, [{ opacity: 0, transform: "scale(2.2) rotate(-20deg)" }, { opacity: 1, transform: "scale(.94)", offset: .6 }, { opacity: 1, transform: "none" }], 320); cue("stamp", 180 * k); break;
    case "bar": if (ids.size) cue("stamp", 380 * k); break; case "kick": cue("stamp"); break; case "payday": cue("bell"); break; case "card": cue("card"); cue("stamp", 200 * k); break; case "power": case "five": case "lucky": cue("win"); break;
    case "bust": cue("lose"); break; case "fine": S.float(S.seat(e.p), `−${e.n} 万`, "bad"); cue("lose"); break; case "hit": S.float(S.seat(e.p), "目标达成", "good"); cue("win"); break;
    case "rainbow": case "added": S.root.querySelectorAll(`[data-casino="${at}"] .lv-bill[data-v="${e.v}"]`).forEach((n, i) => { if (!i) S.pop(n, 0, [{ transform: "rotateY(90deg)" }, { transform: "scale(1.2)", offset: .6 }, { transform: "none" }], 380); }); cue("bill"); break;
    case "pass": case "hide": case "split": cue("tap"); break;
  }
}

/** 验收脚本把动画调快用，平时是 1。 */
const pace = () => (globalThis as { __lvPace?: number }).__lvPace ?? 1;
/** 牌桌的导演：服务器一次发来的几件事，一件一件演，演完换上正式局面。 */
export function useStaged(live: LvSnapshot | null, root: RefObject<HTMLElement | null>) {
  const [snap, setSnap] = useState(live), [banner, setBanner] = useState<Banner | null>(null), [note, setNote] = useState(""), [playing, setPlaying] = useState(false), fast = useRef(false);
  const cur = useRef(live), queue = useRef<LvSnapshot[]>([]), running = useRef(false), alive = useRef(true), bits = useRef<Particles | null>(null), id = useRef(1), turn = useRef(""), nap = useRef<() => void>(() => {});
  const key = (s: LvSnapshot | null) => s ? s.match + ":" + s.version : "", rest = (ms: number) => new Promise<void>(r => { const t = setTimeout(r, ms); nap.current = () => { clearTimeout(t); r(); }; });
  const put = (s: LvSnapshot) => { cur.current = s; flushSync(() => { setSnap(s); setNote(""); setBanner(null); setPlaying(false); }); };
  const play = async (el: HTMLElement, old: LvSnapshot, next: LvSnapshot) => {
    const events = next.view!.events, me = next.players.findIndex(p => p.id === next.mySeat), name = (i: number) => i === me ? "你" : next.players[i]?.name.replace(/^电脑·/, "") ?? ""; let v = structuredClone(old.view ?? next.view!); v.ask = null; if (v.phase === "ask") v.phase = "turn";
    bits.current ??= new Particles(el.querySelector<HTMLCanvasElement>(".lv-bits")!);
    for (const e of events) {
      const ms = beat(e); if (e.t === "round") { v = structuredClone(next.view!); v.phase = "turn"; v.ask = null; } if (!alive.current || document.hidden) return;
      const late = queue.current.length, k = (fast.current ? .3 : late > 2 ? .45 : late ? .75 : 1) * pace(), show = () => { if (e.t !== "round") patch(v, e, next.view!, me); v = { ...v }; const b = sign(e, next, name), line = tell(e, name); flushSync(() => { setPlaying(true); setSnap({ ...next, view: v }); if (line) setNote(line); if (b) setBanner({ ...b, id: id.current++ }); else if (ms) setBanner(null); }); };
      try { perform(new Rig(el, k, bits.current), e, show); } catch (error) { console.warn("演出跳过", error); return; }
      if (ms) await rest(ms * k);
    }
  };
  const run = async () => {
    if (running.current) return; running.current = true;
    while (queue.current.length && alive.current) {
      const el = root.current, old = cur.current; if (document.hidden || calm() || queue.current.length > 8) queue.current.splice(0, queue.current.length - 1);
      const next = queue.current.shift()!, events = next.view?.events ?? [], fresh = !!next.view && !!old && old.code === next.code && key(old) !== key(next) && (!!old.view && old.match === next.match || events[0]?.t === "round");
      if (el && fresh && events.length && !document.hidden && !calm()) await play(el, old!.match === next.match ? old! : { ...next }, next); else if (fresh && events.some(e => e.t === "roll")) cue("dice");
      if (!queue.current.length) fast.current = false; put(next);
      const s = next.view, me = next.players.findIndex(p => p.id === next.mySeat), mine = s && s.actor === me && s.phase === "turn" ? `${next.match}:${s.round}:${next.version}` : ""; if (mine && turn.current !== mine) cue("turn"); turn.current = mine;
    }
    running.current = false;
  };
  useEffect(() => {
    if (!live) { queue.current = []; cur.current = null; setSnap(null); return; } const same = queue.current.findIndex(x => key(x) === key(live)); if (same >= 0) queue.current[same] = live; else queue.current.push(live); queueMicrotask(() => void run());
  }, [live]);
  useEffect(() => { alive.current = true; const wake = () => { if (document.hidden) nap.current(); }; document.addEventListener("visibilitychange", wake); return () => { alive.current = false; nap.current(); bits.current?.stop(); document.removeEventListener("visibilitychange", wake); }; }, []);
  return { snap, banner, note, playing, behind: key(live) !== key(snap) || playing, hurry: () => { fast.current = true; nap.current(); } };
}
