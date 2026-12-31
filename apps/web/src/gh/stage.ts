import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { celebrity, entrance, guest, objective, staff, type Die, type Fxe } from "../../../../packages/grand-hotel/src/engine.ts";
import type { GhSnapshot } from "../../../../packages/grand-hotel/src/protocol.ts";
import { beat, beatMs } from "../../../../packages/grand-hotel/src/show.ts";
import { haptic } from "../feel/index.ts";
import { dieMarkup, portraitTile, SEAT_COLOR } from "./art.tsx";
import { dropped } from "./drag.ts";
import { calm, landing } from "./num.tsx";
import { CONFETTI, Particles } from "./particles.ts";
import { TIME } from "./Scene.tsx";
import { cue } from "./sfx.ts";

export interface Banner { id: number; kind: "group" | "goal" | "celeb" | "key" | "ball" | "hotel" | "order" | "turn"; card?: number; level?: number; dances?: boolean; title: string; text: string; seat: number; who?: number; color?: string }
type Spot = { left: number; top: number; width: number; height: number };
const mid = (r: Spot) => [r.left + r.width / 2, r.top + r.height / 2] as const;
const at = (n: Element | null | undefined): Spot | null => { const r = n?.getBoundingClientRect(); return r && r.width ? { left: r.left, top: r.top, width: r.width, height: r.height } : null; };
const last = <T,>(x: ArrayLike<T>) => x[x.length - 1];

/** 一次演出要用的东西：在哪层画、快慢、粒子。 */
class Rig {
  readonly layer: HTMLElement; private off: Spot;
  constructor(readonly root: HTMLElement, readonly k: number, readonly bits: Particles) { this.layer = root.querySelector<HTMLElement>(".gh-layer")!; this.off = at(this.layer) ?? { left: 0, top: 0, width: 0, height: 0 }; }
  /** 某位玩家的东西现在画在哪：自己的酒店、旁边看到的那家，都没有就落在名牌上。 */
  find(p: number, sel: string) { for (const box of this.root.querySelectorAll(`[data-who="${p}"]`)) for (const n of box.querySelectorAll(sel)) if (at(n)) return n as HTMLElement; return null; }
  seat(p: number) { return this.root.querySelector<HTMLElement>(`[data-seat="${p}"]`); }
  sprite(k: string) { const n = this.root.querySelector(`[data-sprite="${k}"]`)?.firstElementChild?.cloneNode(true) as HTMLElement | undefined; const box = document.createElement("span"); if (n) { n.removeAttribute("width"); n.removeAttribute("height"); box.append(n); } return box; }
  face(kind: "guest" | "staff", id: number) {
    const box = document.createElement("span"), ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg"), image = document.createElementNS(ns, "image"), tile = portraitTile(kind, id);
    box.className = "gh-face framed"; box.dataset.kind = kind;
    svg.setAttribute("viewBox", tile.viewBox); svg.setAttribute("preserveAspectRatio", "xMidYMin slice");
    image.setAttribute("href", tile.href); image.setAttribute("width", String(tile.width)); image.setAttribute("height", String(tile.height)); image.setAttribute("preserveAspectRatio", "none");
    svg.append(image); box.append(svg); return box;
  }
  put(n: HTMLElement, r: Spot) { n.classList.add("gh-ghost"); Object.assign(n.style, { left: r.left - this.off.left + "px", top: r.top - this.off.top + "px", width: r.width + "px", height: r.height + "px" }); this.layer.append(n); return n; }
  /** 沿弧线飞过去，落地回弹。 */
  fly(n: HTMLElement, from: Spot, to: Spot, o: { delay?: number; ms?: number; arc?: number; spin?: number; keep?: boolean; fit?: number; land?: () => void } = {}) {
    this.put(n, from); const [ax, ay] = mid(from), [bx, by] = mid(to), dx = bx - ax, dy = by - ay, size = o.fit ?? Math.min(1.6, to.height / from.height), lift = o.arc ?? Math.min(90, 26 + Math.hypot(dx, dy) * .16), frames: Keyframe[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12, e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2; frames.push({ transform: `translate(${dx * e}px,${dy * e - Math.sin(Math.PI * e) * lift}px) rotate(${(o.spin ?? 0) * (1 - e)}deg) scale(${1 + (size - 1) * e + Math.sin(Math.PI * e) * .14})` }); }
    const run = n.animate(frames, { duration: (o.ms ?? 420) * this.k, delay: (o.delay ?? 0) * this.k, fill: "both" });
    n.style.visibility = "hidden"; setTimeout(() => { n.style.visibility = ""; }, (o.delay ?? 0) * this.k);
    run.onfinish = () => { o.land?.(); if (!o.keep) n.remove(); }; run.oncancel = () => n.remove();
  }
  /** 新东西先藏着，等到点了再弹出来。 */
  pop(n: Element | null | undefined, delay: number, how: Keyframe[] = [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1.12)", offset: .55 }, { opacity: 1, transform: "none" }], ms = 260) { n?.animate(how, { duration: ms * this.k, delay: delay * this.k, fill: "backwards", easing: "cubic-bezier(.3,.8,.4,1)" }); }
  squash(n: Element | null | undefined, delay = 0) { n?.animate([{ transform: "none" }, { transform: "scale(1.06,.92)", offset: .3 }, { transform: "scale(.98,1.04)", offset: .65 }, { transform: "none" }], { duration: 260, delay: delay * this.k }); }
  /** 分数、克朗这些字飘一下。 */
  float(r: Spot | null, text: string, tone: string, delay: number, below = false) {
    if (!r) return; const n = document.createElement("span"); n.className = "gh-float"; n.dataset.tone = tone; n.textContent = text; this.layer.append(n);
    const w = n.offsetWidth, x = Math.max(4, Math.min(this.off.width - w - 4, r.left - this.off.left + r.width / 2 - w / 2)), from = performance.now() + delay * this.k, till = from + 1150;
    let y = below ? r.top + r.height - this.off.top + 2 : r.top - this.off.top - 24;
    // 前一条还没散、又压在同一处，就往外挪一行，别叠在一起
    const near = [...this.layer.querySelectorAll<HTMLElement>(".gh-float")].filter(o => o !== n && Number(o.dataset.from) < till && Number(o.dataset.till) > from && o.offsetLeft < x + w && o.offsetLeft + o.offsetWidth > x);
    for (let hit = true, i = 0; hit && i < 4; i++) { hit = near.some(o => Math.abs(o.offsetTop - y) < 24); if (hit) y += below ? 26 : -26; }
    n.dataset.from = String(from); n.dataset.till = String(till); Object.assign(n.style, { left: x + "px", top: y + "px" });
    const a = n.animate([{ transform: "translateY(10px) scale(.7)", opacity: 0 }, { transform: "translateY(-3px) scale(1.08)", opacity: 1, offset: .16 }, { transform: "none", opacity: 1, offset: .75 }, { transform: "translateY(-12px)", opacity: 0 }], { duration: 1150, delay: delay * this.k, fill: "both", easing: "ease-out" }); a.onfinish = a.oncancel = () => n.remove();
  }
  later(delay: number, f: () => void) { setTimeout(() => { if (this.root.isConnected) f(); }, delay * this.k); }
}

/** 掷骰：骰子从托盘外滚进来，弹两下停住，再各自排进柜台。 */
function throwDice(S: Rig, dice: Die[], delay: number, title: string, sub: string) {
  const q = at(S.root.querySelector(".gh-queue")), c = at(S.root.querySelector(".gh-counter")); if (!c) return;
  const top = q ? Math.min(q.top, c.top) : c.top, area = { left: c.left, top, width: c.width, height: Math.max(c.top + c.height, q && q.left < c.left + c.width ? q.top + q.height : 0) - top };
  const box = document.createElement("div"); box.className = "gh-felt"; const h = document.createElement("strong"), t = document.createElement("span"); h.textContent = title; t.textContent = sub; box.append(h, t); S.put(box, area);
  const tray = box.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none", offset: .07 }, { opacity: 1, transform: "none", offset: .74 }, { opacity: 0, transform: "scale(.98)" }], { duration: 1800 * S.k, delay: delay * S.k, fill: "both" }); tray.onfinish = tray.oncancel = () => box.remove();
  const size = Math.min(46, Math.max(30, area.width / 9)), cols = Math.min(dice.length, Math.max(4, Math.floor((area.width - 24) / (size + 14)))), rows = Math.ceil(dice.length / cols), head = 54, used: Record<number, number> = {};
  const gx = (area.width - 20) / cols, gy = Math.max(size + 4, (area.height - head - 8) / rows), mix = dice.map((_, i) => i).sort(() => Math.random() - .5);
  dice.forEach((d, i) => {
    const slot = mix[i], x = area.left + 10 + gx * (slot % cols + .5) + (Math.random() - .5) * (gx - size) * .7, y = area.top + head + gy * (Math.floor(slot / cols) + .5) + (Math.random() - .5) * Math.max(0, gy - size) * .6;
    const n = document.createElement("span"); n.className = "gh-throw"; n.innerHTML = dieMarkup(d.v, d.c); S.put(n, { left: x - size / 2, top: y - size / 2, width: size, height: size });
    const spans = S.root.querySelectorAll(`[data-col="${d.v}"] .gh-stack > span`), same = used[d.v] ??= 0; used[d.v]++; const spot = spans[Math.min(same, spans.length - 1)], to = at(spot), go = delay + 1330 + i * 16, sx = area.left + area.width - size * (.6 + Math.random() * .8) - x, sy = area.top + area.height - size * (.6 + Math.random() * .5) - y, turn = (Math.random() < .5 ? -1 : 1) * (380 + Math.random() * 260), tilt = (Math.random() - .5) * 40;
    const fly = 560 + Math.random() * 180, start = delay + 130 + i * 18, dx = to ? mid(to)[0] - x : 0, dy = to ? mid(to)[1] - y : 0, fit = to ? to.width / size : 1;
    n.animate([{ transform: `translate(${sx}px,${sy}px) rotate(${turn}deg)` }, { transform: `translate(${sx * .4}px,${sy * .3 - 24}px) rotate(${turn * .5}deg)`, offset: .34 }, { transform: `translate(${sx * .2}px,6px) rotate(${turn * .22}deg)`, offset: .54 }, { transform: `translate(${sx * .08}px,-13px) rotate(${turn * .08 + tilt}deg)`, offset: .72 }, { transform: `translate(0,2px) rotate(${tilt}deg)`, offset: .88 }, { transform: `rotate(${tilt}deg)` }], { duration: fly * S.k, delay: start * S.k, fill: "both", easing: "linear" }); S.pop(n, start, [{ opacity: 0 }, { opacity: 1 }], 60);
    // 滚的时候不停换面，越来越慢，最后停在真正的点数上
    let face = 0; const flip = () => { face++; n.innerHTML = dieMarkup(face >= 7 ? d.v : 1 + Math.floor(Math.random() * 6), d.c); if (face < 7) S.later(50 + face * 13, flip); }; S.later(start, flip);
    const go2 = n.animate([{ transform: `rotate(${tilt}deg)` }, { transform: `translate(${dx * .5}px,${dy * .5 - 24}px) scale(${(1 + fit) / 2 + .1})`, offset: .5 }, { transform: `translate(${dx}px,${dy}px) scale(${fit})` }], { duration: 330 * S.k, delay: go * S.k, easing: "cubic-bezier(.4,.1,.4,1)" });
    go2.onfinish = go2.oncancel = () => n.remove(); S.pop(spot, go + 320, [{ opacity: 0 }, { opacity: 1 }], 1);
    if (i % 3 === 0) cue("clack", (go + 320) * S.k);
  });
  cue("dice", (delay + 160) * S.k);
}

/** 把一次操作里发生的事按先后排好演出来。show 换上新局面。 */
function perform(root: HTMLElement, next: GhSnapshot, me: number, k: number, bits: Particles, say: (b: Omit<Banner, "id">, delay: number, ms: number) => void, show: () => void) {
  const s = next.view!, S = new Rig(root, k, bits), name = (p: number) => p === me ? "你" : next.players[p]?.name ?? "";
  // 换局面之前，先记下东西原来在哪
  const list = [...s.events], left = list.findIndex(e => e.t === "ball"), danced = list.findIndex(e => e.t === "dance"); if (left > danced && danced >= 0) list.splice(danced, 0, ...list.splice(left, 1)); // 客人先出门，再跳舞
  let clock = 0; const plan = list.map(e => {
    const t = clock; clock += beat(e); let from: Spot | null = null;
    if (e.t === "die") from = at(last(root.querySelectorAll(`[data-col="${e.v}"] .gh-stack > span`)));
    else if (e.t === "stay") from = at(root.querySelector(`[data-slot="${e.slot}"] .gh-face`));
    else if (e.t === "gift") from = at(root.querySelector(".gh-panel"));
    else if (e.t === "guest") from = e.p === me ? dropped(1800) ?? at(root.querySelector(`[data-slot="${e.slot}"] .gh-face`)) : at(root.querySelector(`[data-slot="${e.slot}"] .gh-face`));
    else if (e.t === "checkin" || e.t === "ball") from = e.p === me && dropped(1800) || at(S.find(e.p, `[data-table="${e.table}"] .gh-face`));
    else if (e.t === "hire") from = at(root.querySelector(`.gh-staff[data-staff="${e.id}"] .gh-face`)) ?? at(S.find(e.p, "[data-res=hand]"));
    else if (e.t === "serve") from = at(S.find(e.p, "[data-res=S]"));
    return { e, t, from };
  });
  for (const x of Object.keys(landing)) delete landing[x];
  const mark = (key: string, t: number) => { landing[key] ??= t * k; };
  for (const { e, t } of plan) { if (e.t === "money" || e.t === "vp" || e.t === "emperor") mark(`${e.p}:${e.t}`, t + (Number(e.n) > 0 ? 400 : 0)); if (e.t === "items") Object.keys(e.items as object).forEach(i => mark(`${e.p}:${i}`, t + 400)); if (e.t === "draw") mark(`${e.p}:hand`, t + 380); }
  show();
  if (!root.querySelector(".gh-play")) return; // 已经换到结算页，牌桌上的演出不用再演
  let spot: Spot | null = null; const panel = () => at(root.querySelector(".gh-panel"));
  const origin = (r: Spot | null): Spot => { const b = r ?? panel() ?? { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }, [x, y] = mid(b); return { left: x - 13, top: y - 13, width: 26, height: 26 }; };
  plan.forEach(({ e, t, from }) => {
    const p = e.p, n = Number(e.n ?? 0), home = p === me, chip = p >= 0 ? S.seat(p) : null;
    switch (e.t) {
      case "roll": { const round = s.events.some(x => x.t === "round") || !s.players.some(x => x.dice.length || x.passed); throwDice(S, e.dice as Die[], t, round ? `第 ${s.round} 轮，${TIME[s.round]}` : "剩下的骰子重掷", round ? `${name(s.start)}先手` : "没拿满两颗的人接着来"); break; }
      case "die": {
        const to = last(chip?.querySelectorAll("i > svg, i > span") ?? []), b = at(to); spot = from; cue("card", t * k);
        if (from && b) { const g = document.createElement("span"); g.innerHTML = dieMarkup(Number(e.v), e.color as number | null); S.pop(to, t + 400, [{ opacity: 0 }, { opacity: 1 }], 1); S.fly(g, from, b, { delay: t, spin: 200, land: () => { S.squash(chip); cue("clack"); } }); } break;
      }
      case "guest": {
        const i = s.players[p].cafe.findIndex(x => x.id === e.id), table = S.find(p, `[data-table="${i}"]`), face = table?.querySelector(".gh-face"), to = at(face) ?? at(chip); if (!from || !to) break; cue("card", t * k);
        if (table) S.pop(table, t + 380); S.fly(S.face("guest", Number(e.id)), from, to, { delay: t, spin: 5, fit: to.height / from.height, land: () => { cue("chair"); if (home) haptic("tap"); const [x] = mid(to); bits.burst("dust", x, to.top + to.height, { count: 6, colors: ["#b99b6a"], speed: 60, width: to.width, size: 5, life: 380 }); } });
        if (!table) S.float(at(chip), "接待" + guest(Number(e.id)).name, "item", t + 380, true); spot = to; break;
      }
      case "items": {
        const list = Object.entries(e.items as Record<string, number>).flatMap(([i, c]) => Array<string>(Math.min(c, 6)).fill(i)), src = origin(spot), taken = new Map<string, number>();
        list.forEach((i, j) => {
          // 自己的先看是不是已经摆上桌或还在托盘里，都不是就进厨房
          const nth = taken.get(i) ?? 0; taken.set(i, nth + 1);
          const slots = home ? [...root.querySelectorAll<HTMLElement>(`.gh-home [data-plan] svg[data-item="${i}"], .gh-tray [data-drag="item:${i}"]`)] : [], slot = slots[nth], to = slot ?? S.find(p, `[data-res="${i}"] svg`) ?? chip, r = at(to); if (!r) return;
          if (slot) S.pop(slot, t + j * 55 + 380); S.fly(S.sprite(i), src, r, { delay: t + j * 55, ms: 400, spin: 60, land: () => { cue("plate", 0, j); if (!slot) S.squash(to?.parentElement); } });
        }); break;
      }
      case "money": case "vp": case "emperor": {
        const sel = `[data-res="${e.t}"]`, to = (e.t === "vp" ? null : S.find(p, sel)) ?? chip?.querySelector<HTMLElement>(sel) ?? chip, r = at(to); if (!r) break; const icon = e.t === "money" ? "coin" : e.t, unit = e.t === "money" ? "克朗" : "分", dot = { left: mid(r)[0] - 9, top: mid(r)[1] - 9, width: 18, height: 18 };
        if (n > 0) {
          const c = Math.min(5, e.t === "money" ? n : Math.ceil(n / 2)), src = origin(spot);
          for (let j = 0; j < c; j++) S.fly(S.sprite(icon), { ...src, left: src.left + (Math.random() - .5) * 26, top: src.top + (Math.random() - .5) * 18 }, dot, { delay: t + j * 60, ms: 390, spin: e.t === "money" ? 220 : 40, land: () => cue(e.t === "money" ? "coin" : e.t === "vp" ? "point" : "step", 0, j) });
          S.float(r, e.t === "emperor" ? `皇帝 +${n}` : `+${n} ${unit}`, icon, t + 390, r.top < 130);
        } else if (n < 0) { S.fly(S.sprite(icon), dot, { ...dot, left: dot.left + (Math.random() - .5) * 40, top: dot.top + (r.top < 130 ? 46 : -46) }, { delay: t, ms: 360, fit: .5 }); S.float(r, e.t === "emperor" ? `皇帝 −${-n}` : `−${-n} ${unit}`, "loss", t + 60, r.top < 130); cue("pay", t * k); }
        break;
      }
      case "draw": { const to = at(S.find(p, "[data-res=hand]")) ?? at(chip); if (to) for (let j = 0; j < Math.min(4, n); j++) S.fly(S.sprite("card"), origin(spot), { left: mid(to)[0] - 11, top: mid(to)[1] - 11, width: 22, height: 22 }, { delay: t + j * 70, ms: 380, spin: -30, land: () => cue("card") }); S.float(to, `抽 ${n} 张`, "item", t + 380, !!to && to.top < 130); break; }
      case "room": case "occupy": case "demolish": {
        const cell = S.find(p, `[data-cell="${e.cell}"]`), art = cell?.querySelector(".gh-room-art, .gh-room-in"), r = at(cell); if (e.t === "occupy" && s.events.some(x => x.t === "checkin" && x.p === p && x.cell === e.cell)) break;
        if (!r) { if (e.t === "room") S.float(at(chip), "准备好 1 间房", "item", t, true); break; } spot = r;
        S.pop(art, t, [{ opacity: 0, transform: "translateY(35%) scaleY(.3)" }, { opacity: 1, transform: "translateY(-6%) scaleY(1.1)", offset: .6 }, { opacity: 1, transform: "none" }], 300); cue(e.t === "occupy" ? "lock" : "door", t * k);
        S.later(t + 60, () => bits.burst("dust", mid(r)[0], r.top + r.height, { count: 7, colors: ["#cbbd97", "#b99b6a"], speed: 70, width: r.width, size: 5, life: 420 })); break;
      }
      case "checkin": {
        const cell = S.find(p, `[data-cell="${e.cell}"]`), r = at(cell); if (!from || !r) { S.float(at(chip), guest(Number(e.id)).name + "入住", "item", t, true); cue("bell", t * k); break; }
        S.pop(cell!.querySelector(".gh-room-in, .gh-room-art"), t + 470); S.fly(S.face("guest", Number(e.id)), from, r, { delay: t, ms: 480, land: () => { cue("bell"); if (home) haptic("tap"); S.squash(cell!.querySelector(".gh-room-in, .gh-room-art")); bits.burst("star", mid(r)[0], mid(r)[1], { count: 9, colors: ["#e2b044", "#fff6e2"], speed: 150, size: 7, life: 520 }); } }); spot = r; break;
      }
      case "ball": { const to = at(root.querySelector("[data-tab=halls]")); if (from && to) S.fly(S.face("guest", Number(e.id)), from, to, { delay: t, ms: 480, fit: .4 }); else S.float(at(chip), guest(Number(e.id)).name + "去舞厅", "item", t, true); break; }
      case "dance": say({ kind: "ball", title: `${name(p)}的舞者进了舞厅`, text: `${["左", "中", "右"][Number(e.hall)]}边舞厅，${e.balcony ? "阳台" : ["下排", "中排", "上排"][Number(e.row)]}`, seat: p }, t, 1500); cue("waltz", t * k); spot = null; break;
      case "hire": {
        const c = staff(Number(e.id)), to = at(root.querySelector("[data-tab=staff]")), hand = at(chip), start = from && from.height > from.width ? from : hand && { left: mid(hand)[0] - 16, top: mid(hand)[1] - 22, width: 32, height: 45 }, r = panel(); if (!start || !to || !r) break; const w = 74, stop = { left: r.left + r.width / 2 - w / 2, top: r.top - 130, width: w, height: 104 }, g = S.face("staff", c.id);
        S.fly(g, start, stop, { delay: t, ms: 300, keep: true, land: () => { cue("card"); S.later(300, () => { g.remove(); S.fly(S.face("staff", c.id), stop, home ? to : at(chip) ?? to, { ms: 320, fit: .25, land: () => { cue("bell"); S.squash(home ? root.querySelector("[data-tab=staff]") : chip); } }); }); } }); S.float({ ...stop, top: stop.top + 4 }, `${name(p)}雇了${c.name}`, "item", t + 220); spot = stop; break;
      }
      case "serve": {
        const moves = e.moves as { table: number; item: string }[]; if (home) cue("plate", t * k);
        moves.forEach((m, j) => { const table = S.find(p, `[data-table="${m.table}"]`), r = at(table); if (!r) return; if (!home && from) { const src = at(S.find(p, `[data-res="${m.item}"] svg`)) ?? from; S.fly(S.sprite(m.item), src, { left: mid(r)[0] - 9, top: mid(r)[1] - 9, width: 18, height: 18 }, { delay: t + j * 70, ms: 360, land: () => { cue("plate", 0, j); S.squash(table); } }); }
          S.later(t + (home ? 0 : 380) + j * 70, () => { if (home) S.squash(table); if ("SK".includes(m.item)) bits.burst("steam", mid(r)[0] + 8, r.top + 12, { count: 3, colors: ["#8a7355"], speed: 26, spread: .8, size: 8, life: 800, width: 26 }); }); }); break;
      }
      case "fill": { const table = S.find(p, `[data-table="${e.table}"]`), r = at(table); S.later(t, () => { S.squash(table); cue("plate"); if (r) bits.burst("steam", mid(r)[0], r.top + 14, { count: 5, colors: ["#8a7355"], speed: 26, spread: .8, size: 9, life: 800, width: 40 }); }); break; }
      case "group": {
        const cells = (e.cells as number[]).map(c => S.find(p, `[data-cell="${c}"]`)); cells.forEach((c, j) => c?.animate([{ transform: "none" }, { transform: "translateY(-7px) scale(1.12)" }, { transform: "none" }], { duration: 380, delay: (t + j * 80) * k, easing: "ease-in-out" }));
        const box = cells.map(at).find(Boolean); if (box) { spot = box; S.later(t, () => bits.burst("paper", mid(box)[0], mid(box)[1], { count: 22, colors: CONFETTI, speed: 240, size: 6, life: 1000 })); }
        say({ kind: "group", title: "整组房间住满", text: `${name(p)}拿到${{ B: "分数", R: "克朗", Y: "皇帝" }[e.color as "B"]}奖励`, seat: p, color: { B: "#3c74b8", R: "#cc4a35", Y: "#e4b92f" }[e.color as "B"] }, t, 1100); cue("group", t * k); break;
      }
      case "goal": say({ kind: "goal", title: `${name(p)}完成目标，+${n} 分`, text: objective(String(e.id)).text, seat: p }, t, 1500); cue("fanfare", t * k); S.later(t + 120, () => { const r = at(root); if (r) for (const x of [.12, .88]) bits.burst("paper", r.left + r.width * x, r.top + r.height * .5, { count: 34, colors: CONFETTI, speed: 430, angle: x < .5 ? -1.1 : -2.04, spread: .9, size: 8, life: 1500, drag: 1.3 }); }); spot = null; break;
      case "celeb": say({ kind: "celeb", title: "请来" + celebrity(String(e.id)).name, text: `${name(p)}本轮：${celebrity(String(e.id)).text}`, seat: p }, t, 1500); cue("bell", t * k); break;
      case "key": say({ kind: "key", title: "拿走万能钥匙", text: `${name(p)}下一轮先手`, seat: p }, t, 1200); cue("lock", t * k); break;
      case "entrance": say({ kind: "hotel", title: `${name(p)}接手${entrance(String(e.id)).name}`, text: entrance(String(e.id)).text, seat: p }, t, 1500); cue("stamp", t * k); break;
      case "bid": { const r = at(chip); S.float(r && { ...r, top: r.top + 26 }, `出 ${n} 克朗`, "coin", t); } cue("coin", t * k); break;
      case "order": say({ kind: "order", title: "", text: "", seat: p, card: Number(e.id), level: s.solo!.level, dances: s.opts.m1 }, t, 1250); cue("card", t * k); S.later(t + 330, () => cue("stamp")); break;
      case "stay": {
        const cell = e.cell === undefined ? null : S.find(p, `[data-cell="${e.cell}"]`), to = at(cell) ?? at(e.cell === undefined ? root.querySelector("[data-tab=halls]") : null) ?? at(chip); if (!from || !to) break; cue("card", t * k); spot = to;
        S.pop(cell?.querySelector(".gh-room-in"), t + 500, [{ opacity: 0 }, { opacity: 1 }], 60);
        S.fly(S.face("guest", Number(e.id)), from, to, { delay: t, ms: 520, spin: -6, fit: Math.max(.3, to.height / from.height), land: () => { cue(cell ? "lock" : "bell"); S.squash(cell ?? chip); bits.burst("dust", mid(to)[0], to.top + to.height, { count: 7, colors: ["#cbbd97", "#b99b6a"], speed: 70, width: to.width, size: 5, life: 420 }); } }); break;
      }
      case "mark": S.float(at(chip), `目标推进到第 ${e.step} 步`, "item", t, true); cue("step", t * k); break;
      case "star": S.float(at(chip), n > 0 ? "得 1 颗星" : `摘掉 ${-n} 颗星`, n > 0 ? "vp" : "loss", t, true); cue(n > 0 ? "point" : "stamp", t * k); break;
      case "toll": { const b = root.querySelector(`[data-col="${e.v}"] .gh-toll`); S.pop(b, t, [{ opacity: 0, transform: "translateY(-26px) rotate(-90deg)" }, { opacity: 1, transform: "translateY(3px) rotate(12deg)", offset: .7 }, { opacity: 1, transform: "none" }], 320); cue("clack", (t + 220) * k); break; }
      case "gear": { const b = root.querySelector('[data-slot="0"] .gh-geared'); S.pop(b, t, [{ opacity: 0, transform: "scale(2) rotate(-160deg)" }, { opacity: 1, transform: "none" }], 420); cue("clack", (t + 340) * k); break; }
      case "gift": { const to = at(chip); if (from && to) S.fly(S.sprite(String(e.item)), origin(from), origin(to), { delay: t, ms: 460, spin: 60, land: () => { cue("plate"); S.squash(chip); } }); S.float(to, "端给了贵客", "item", t + 420, true); break; }
      case "bidpass": S.float(at(chip), "退出", "item", t, true); break;
      case "pass": S.float(at(chip), "先过", "item", t, true); cue("card", t * k); break;
      case "use": S.float(at(chip), "用" + staff(Number(e.id)).name, "item", t, true); cue("bell", t * k); break;
      case "fire": S.float(at(chip), "辞退" + staff(Number(e.id)).name, "loss", t, true); break;
      case "recall": S.float(at(chip), "撤走 1 名舞者", "loss", t, true); break;
      case "punish": S.float(at(chip), "皇帝不满意", "loss", t, true); cue("bad", t * k); break;
    }
  });
}

/** 服务器一次可能推来好几步。这里排好队，一步演完再换下一步；落后多了自动加快。 */
export function useStaged(live: GhSnapshot | null, root: RefObject<HTMLElement | null>) {
  const [snap, setSnap] = useState(live), [banner, setBanner] = useState<Banner | null>(null);
  const cur = useRef(live), queue = useRef<GhSnapshot[]>([]), running = useRef(false), alive = useRef(true), bits = useRef<Particles | null>(null), id = useRef(1), turn = useRef(""), nap = useRef<() => void>(() => {});
  const key = (s: GhSnapshot | null) => s ? s.match + ":" + s.version : "";
  const put = (s: GhSnapshot) => { cur.current = s; flushSync(() => setSnap(s)); flushSync(() => {}); };
  const run = async () => {
    if (running.current) return; running.current = true;
    while (queue.current.length && alive.current) {
      const el = root.current, old = cur.current;
      if (document.hidden || calm() || queue.current.length > 8) queue.current.splice(0, queue.current.length - 1);
      const next = queue.current.shift()!, events = next.view?.events ?? [], fresh = !!old?.view && !!next.view && old.code === next.code && key(old) !== key(next);
      if (!el || !fresh || !events.length || document.hidden || calm()) { put(next); if (fresh) for (const e of events) if (e.t === "roll") cue("dice"); }
      else {
        const me = next.players.findIndex(p => p.id === next.mySeat), late = queue.current.length, k = late > 2 ? .35 : late ? .65 : 1;
        bits.current ??= new Particles(el.querySelector<HTMLCanvasElement>(".gh-bits")!);
        const say = (b: Omit<Banner, "id">, delay: number, ms: number) => { const one = { ...b, id: id.current++ }; setTimeout(() => { if (!alive.current) return; setBanner(one); setTimeout(() => setBanner(x => x?.id === one.id ? null : x), ms * k); }, delay * k); };
        try { perform(el, next, me, k, bits.current, say, () => put(next)); } catch (error) { console.warn("演出跳过", error); put(next); }
        // 自己的操作不拦手；别人的、掷骰和翻新一轮要等演完
        const own = events.every(e => e.p === me), wait = own ? 0 : beatMs(events) * k;
        if (wait) await new Promise<void>(r => { nap.current = r; setTimeout(r, wait); });
      }
      const s = next.view, me = next.players.findIndex(p => p.id === next.mySeat), mine = s?.phase === "turn" && s.actor === me ? `${next.match}:${s.round}:${s.players[me].dice.length}:${s.turn.die}` : "";
      if (mine && mine !== turn.current && !s!.turn.die && events[0]?.t !== "undo") {
        cue("turn"); haptic("turn");
        // 单人局只有一个对手，来回很快，不用每次都喊
        if (fresh && !s!.solo && !document.hidden) {
          const one: Banner = { id: id.current++, kind: "turn", title: turn.current ? "又轮到你了" : "轮到你了", text: `拿第 ${s!.players[me].dice.length + 1} 颗骰子`, seat: me };
          // 掷骰子的画面还没收，就等它收了再喊；等的时候已经拿了骰子，就不用喊了
          const call = () => {
            if (!alive.current || turn.current !== mine) return;
            if (el?.querySelector(".gh-felt")) { setTimeout(call, 80); return; }
            setBanner(one); setTimeout(() => setBanner(x => x?.id === one.id ? null : x), 1100);
          };
          queueMicrotask(call);
        }
      }
      turn.current = mine;
    }
    running.current = false;
  };
  useEffect(() => {
    if (!live) { queue.current = []; cur.current = null; setSnap(null); return; } const same = queue.current.findIndex(x => key(x) === key(live));
    if (same >= 0) queue.current[same] = live; else queue.current.push(live);
    const me = live.players.findIndex(p => p.id === live.mySeat), events = live.view?.events; if (events?.length && events.every(e => e.p === me)) nap.current(); // 自己动手了，前面没演完的不用等
    queueMicrotask(() => void run());
  }, [live]);
  useEffect(() => { alive.current = true; const wake = () => { if (document.hidden) nap.current(); }; document.addEventListener("visibilitychange", wake); return () => { alive.current = false; nap.current(); bits.current?.stop(); document.removeEventListener("visibilitychange", wake); }; }, []);
  return { snap, banner, behind: key(live) !== key(snap) };
}
export type Staged = ReturnType<typeof useStaged>;
export const seatTint = (i: number) => SEAT_COLOR[i];
