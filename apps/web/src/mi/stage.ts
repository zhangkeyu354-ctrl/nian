import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { ARTHUR_ROW, ROWS, type Face, type Fruit, type Fxe } from "../../../../packages/miams/src/engine.ts";
import { card } from "../../../../packages/miams/src/cards.ts";
import type { MiSnapshot } from "../../../../packages/miams/src/protocol.ts";
import { beat, beatMs } from "../../../../packages/miams/src/show.ts";
import { backHtml, faceHtml, type Pose } from "./art.tsx";
import { ICONS, type IconName } from "./icons.ts";
import { calm, landing } from "./num.tsx";
import { CONFETTI, JUICE, Particles } from "./particles.ts";
import { cue } from "./sfx.ts";

export interface Banner { id: number; kind: "fifty" | "card" | "arthur"; title: string; text: string; card?: number; row?: number }
type Spot = { left: number; top: number; width: number; height: number };
const mid = (r: Spot) => [r.left + r.width / 2, r.top + r.height / 2] as const;
const at = (n: Element | null | undefined): Spot | null => { const r = n?.getBoundingClientRect(); return r && r.width ? { left: r.left, top: r.top, width: r.width, height: r.height } : null; };
const dot = (r: Spot, size: number): Spot => { const [x, y] = mid(r); return { left: x - size / 2, top: y - size / 2, width: size, height: size }; };
const make = (cls: string, html = "") => { const n = document.createElement("span"); n.className = cls; n.innerHTML = html; return n; };
const icon = (k: IconName) => make("", `<svg viewBox="0 0 64 64" width="100%" height="100%">${ICONS[k]}</svg>`);

/** 一次演出要用的东西：在哪层画、快慢、粒子。 */
class Rig {
  readonly layer: HTMLElement; private off: Spot;
  constructor(readonly root: HTMLElement, readonly k: number, readonly bits: Particles) { this.layer = root.querySelector<HTMLElement>(".mi-layer")!; this.off = at(this.layer) ?? { left: 0, top: 0, width: 0, height: 0 }; }
  $(sel: string) { return this.root.querySelector<HTMLElement>(sel); }
  seat(p: number) { return this.$(`[data-seat="${p}"]`); }
  ham(p: number) { return this.$(`[data-seat="${p}"] .mi-ham`); }
  /** 仓鼠的嘴在图的中间偏下。 */
  mouth(p: number): Spot | null { const r = at(this.ham(p)); return r && { left: r.left + r.width * .4, top: r.top + r.height * .62, width: r.width * .2, height: r.height * .12 }; }
  /** 某样东西该飞到哪：自己的飞到记分纸上，别人的飞到名牌上。 */
  goal(p: number, k: string) { return this.$(`.mi-side [data-who="${p}"] [data-goal="${k}"]`) ?? this.$(`[data-seat="${p}"] [data-goal="${k}"]`) ?? this.seat(p); }
  put(n: HTMLElement, r: Spot) { n.classList.add("mi-ghost"); Object.assign(n.style, { left: r.left - this.off.left + "px", top: r.top - this.off.top + "px", width: r.width + "px", height: r.height + "px" }); this.layer.append(n); return n; }
  later(delay: number, f: () => void) { setTimeout(() => { if (this.root.isConnected) f(); }, delay * this.k); }
  fly(n: HTMLElement, from: Spot, to: Spot, o: { delay?: number; ms?: number; arc?: number; spin?: number; fit?: number; land?: () => void } = {}) {
    this.put(n, from); const [ax, ay] = mid(from), [bx, by] = mid(to), dx = bx - ax, dy = by - ay, size = o.fit ?? Math.min(1.8, to.height / from.height), lift = o.arc ?? Math.min(80, 24 + Math.hypot(dx, dy) * .16), frames: Keyframe[] = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14, e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2; frames.push({ transform: `translate(${dx * e}px,${dy * e - Math.sin(Math.PI * e) * lift}px) rotate(${(o.spin ?? 0) * (1 - e)}deg) scale(${1 + (size - 1) * e + Math.sin(Math.PI * e) * .16})` }); }
    const run = n.animate(frames, { duration: (o.ms ?? 420) * this.k, delay: (o.delay ?? 0) * this.k, fill: "both" });
    n.style.visibility = "hidden"; setTimeout(() => { n.style.visibility = ""; }, (o.delay ?? 0) * this.k);
    run.onfinish = () => { o.land?.(); n.remove(); }; run.oncancel = () => n.remove();
  }
  /** 新东西先藏着，到点再弹出来。 */
  pop(n: Element | null | undefined, delay: number, how: Keyframe[] = [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1.12)", offset: .55 }, { opacity: 1, transform: "none" }], ms = 260) { n?.animate(how, { duration: ms * this.k, delay: delay * this.k, fill: "backwards", easing: "cubic-bezier(.3,.8,.4,1)" }); }
  hop(n: Element | null | undefined, delay = 0, high = 9) { n?.animate([{ transform: "none" }, { transform: "scale(1.06,.93)", offset: .18 }, { transform: `translateY(${-high}px) scale(.97,1.05)`, offset: .5 }, { transform: "scale(1.05,.95)", offset: .82 }, { transform: "none" }], { duration: 420, delay: delay * this.k, easing: "ease-in-out" }); }
  squash(n: Element | null | undefined, delay = 0) { n?.animate([{ transform: "none" }, { transform: "scale(1.12,.86)", offset: .3 }, { transform: "scale(.96,1.06)", offset: .65 }, { transform: "none" }], { duration: 260, delay: delay * this.k }); }
  /** 换个表情，过一会儿换回来。 */
  pose(p: number, pose: Pose, delay: number, ms: number) {
    this.later(delay, () => { const n = this.ham(p); if (!n) return; n.dataset.act = pose; const id = String(Math.random()); n.dataset.actId = id; setTimeout(() => { if (n.dataset.actId === id) delete n.dataset.act; }, ms * this.k); });
  }
  float(r: Spot | null, html: string, tone: string, delay: number) {
    if (!r) return; const n = make("mi-float", html); n.dataset.tone = tone; this.layer.append(n);
    const w = n.offsetWidth, x = Math.max(4, Math.min(this.off.width - w - 4, r.left - this.off.left + r.width / 2 - w / 2)), from = performance.now() + delay * this.k, till = from + 1050; let y = Math.max(4, r.top - this.off.top - 26);
    // 前一条还没散、又压在同一处，就往上挪一行
    const near = [...this.layer.querySelectorAll<HTMLElement>(".mi-float")].filter(o => o !== n && Number(o.dataset.from) < till && Number(o.dataset.till) > from && o.offsetLeft < x + w && o.offsetLeft + o.offsetWidth > x);
    for (let hit = true, i = 0; hit && i < 4; i++) { hit = near.some(o => Math.abs(o.offsetTop - y) < 24); if (hit) y += y > 32 ? -26 : 78; }
    n.dataset.from = String(from); n.dataset.till = String(till); Object.assign(n.style, { left: x + "px", top: y + "px" });
    const a = n.animate([{ transform: "translateY(12px) scale(.6)", opacity: 0 }, { transform: "translateY(-3px) scale(1.1)", opacity: 1, offset: .16 }, { transform: "none", opacity: 1, offset: .74 }, { transform: "translateY(-12px)", opacity: 0 }], { duration: 1050, delay: delay * this.k, fill: "both", easing: "ease-out" }); a.onfinish = a.oncancel = () => n.remove();
  }
}

const SIDES: Face[] = ["orange", "watermelon", "kiwi", "strawberry", "blackberry", "cross"], TURN = ["", "rotateY(180deg)", "rotateY(90deg)", "rotateY(-90deg)", "rotateX(90deg)", "rotateX(-90deg)"];
/** 滚的时候临时拼成一颗六面的方块，停稳就拆掉，盘里平时只留朝上的那一面。 */
function roll(cube: HTMLElement, ms: number, delay: number, i: number) {
  const top = cube.dataset.face as Face, rest = SIDES.map(f => f === "cross" && cube.dataset.red !== undefined ? "wild" : f).filter(f => f !== top), half = cube.offsetWidth / 2, box = make("mi-spin"); if (!half || calm()) return;
  box.innerHTML = [top, ...rest].slice(0, 6).map((f, j) => `<span class="mi-face" data-side="${j}" style="transform:${TURN[j]} translateZ(${half}px)">${faceHtml(f)}</span>`).join(""); cube.append(box); cube.dataset.spin = "";
  const x = (i % 2 ? 1 : -1) * (2 + i % 2) * 360 + 40, y = (i % 3 ? -1 : 1) * 2 * 360 - 50, at = (a: number, b: number, z = 0) => `translateZ(${-half}px) rotateX(${a}deg) rotateY(${b}deg) rotateZ(${z}deg)`;
  const a = box.animate([{ transform: at(x, y, 60) }, { transform: at(x * .42, y * .42, 26), offset: .45 }, { transform: at(x * .12, y * .12, 9), offset: .74 }, { transform: at(0, 0, -4), offset: .92 }, { transform: at(0, 0) }], { duration: ms, delay, fill: "backwards" });
  a.onfinish = a.oncancel = () => { box.remove(); if (!cube.querySelector(".mi-spin")) delete cube.dataset.spin; };
}

/** 一颗骰子从仓鼠手里（重掷是从原地）抛起来，边滚边弹进盘里。 */
function toss(S: Rig, die: HTMLElement, from: Spot | null, again: boolean, delay: number, i: number) {
  const to = at(die), cube = die.querySelector<HTMLElement>(".mi-cube"); if (!to || !cube) return;
  const k = S.k, ms = again ? 720 : 860, [tx, ty] = mid(to), [sx, sy] = from ? mid(from) : [tx, ty - 80], dx = again ? 0 : sx - tx, dy = again ? 0 : sy - ty, side = (i % 2 ? 1 : -1) * (6 + Math.random() * 12), high = again ? 58 + Math.random() * 16 : 34, start = delay + i * 45;
  const moves: Keyframe[] = again
    ? [{ transform: "scale(1.08)", offset: 0 }, { transform: `translate(${side}px,${-high}px) scale(1.18)`, offset: .3, easing: "ease-in" }, { transform: `translate(${side * .5}px,3px) scale(1,.94)`, offset: .6, easing: "ease-out" }, { transform: `translate(${side * .3}px,-16px)`, offset: .74, easing: "ease-in" }, { transform: "translate(0,2px) scale(1.03,.96)", offset: .87 }, { transform: "translate(0,-4px)", offset: .94 }, { transform: "none" }]
    : [{ transform: `translate(${dx}px,${dy}px) scale(.35)`, offset: 0, easing: "ease-out" }, { transform: `translate(${dx * .5}px,${dy * .5 - high}px) scale(1.15)`, offset: .28, easing: "ease-in" }, { transform: `translate(${dx * .16 + side}px,4px) scale(1,.94)`, offset: .56, easing: "ease-out" }, { transform: `translate(${dx * .08 + side * .6}px,-20px)`, offset: .71, easing: "ease-in" }, { transform: `translate(${side * .3}px,3px) scale(1.03,.96)`, offset: .85 }, { transform: "translate(0,-5px)", offset: .93 }, { transform: "none" }];
  cube.animate(moves, { duration: ms * k, delay: start * k, fill: "backwards" });
  if (!again) S.pop(cube, start, [{ opacity: 0 }, { opacity: 1 }], 40);
  // 影子等骰子快落地才出现，弹起来时变小变淡
  die.animate(again ? [{ scale: 1, opacity: 1 }, { scale: .5, opacity: .4, offset: .3 }, { scale: 1, opacity: 1, offset: .6 }, { scale: .8, opacity: .8, offset: .74 }, { scale: 1, opacity: 1 }] : [{ scale: .3, opacity: 0 }, { scale: .4, opacity: 0, offset: .34 }, { scale: 1, opacity: 1, offset: .56 }, { scale: .78, opacity: .8, offset: .71 }, { scale: 1, opacity: 1 }], { duration: ms * k, delay: start * k, fill: "backwards", pseudoElement: "::before" });
  roll(cube, ms * k, start * k, i);
  for (const hit of again ? [.6, .87] : [.56, .85]) { cue("dice", (start + ms * hit) * k); if (hit < .7) S.later(start + ms * hit, () => S.bits.burst("dust", tx, to.top + to.height, { count: 4, colors: ["#fbefd5", "#7a5566"], speed: 60, width: to.width, size: 5, life: 320 })); }
}

/** 水果一个个穿上竹签，整串递到仓鼠嘴边，一口一口吃掉。 */
function kebab(S: Rig, e: Fxe, faces: Fruit[], from: (Spot | null)[], t: number) {
  const tray = at(S.$(".mi-tray")), mouth = S.mouth(e.p); if (!tray) return; const n = faces.length, f = Math.min(64, tray.width / (n + 2.2), tray.height * .62), gap = f * .86, w = gap * n + f * 1.5, box = make("mi-kebab"), stick = make("mi-stick");
  const home = { left: tray.left + (tray.width - w) / 2, top: tray.top + tray.height * .5 - f / 2, width: w, height: f }; box.append(stick); S.put(box, home); box.style.visibility = "hidden"; S.later(t, () => { box.style.visibility = ""; });
  stick.animate([{ transform: "translateX(-60%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 170 * S.k, delay: t * S.k, fill: "both", easing: "ease-out" });
  const eat = t + 330 + n * 62 + 330, items = faces.map((face, i) => {
    const x = gap * (n - 1 - i) + f * .45, src = from[i], g = make("mi-fruit", faceHtml(face)); Object.assign(g.style, { left: x + "px", width: f + "px", height: f + "px" }); box.append(g);
    const dx = src ? mid(src)[0] - (home.left + x + f / 2) : 0, dy = src ? mid(src)[1] - (home.top + f / 2) : -60, go = t + 110 + i * 62, tip = w - x - f * .4;
    // 先从骰子上跳到签尖外面，再顺着竹签滑进去
    g.animate([{ transform: `translate(${dx}px,${dy}px) scale(.55)`, opacity: 0 }, { transform: `translate(${dx}px,${dy - 16}px) scale(1.12)`, opacity: 1, offset: .22 }, { transform: `translate(${tip}px,0) scale(1.05)`, offset: .62, easing: "cubic-bezier(.3,0,.4,1)" }, { transform: "translate(-3px,0) scale(.86,1.1)", offset: .88 }, { transform: "none", opacity: 1 }], { duration: 330 * S.k, delay: go * S.k, fill: "both" });
    cue("thread", (go + 270) * S.k, i); return g;
  });
  if (!mouth) { S.later(eat + 400, () => box.remove()); return; }
  // 签子凑到嘴边，靠嘴的那头先吃
  const [mx, my] = mid(mouth), right = mx > home.left + w / 2, fit = Math.min(.72, Math.max(.42, mouth.width * 1.9 / f)), tilt = right ? -24 : 24, cx = home.left + w / 2, cy = home.top + f / 2, rad = tilt * Math.PI / 180, hold = (right ? -1 : 1) * w * fit * .42, gx = mx + hold * Math.cos(rad) - cx, gy = my + hold * Math.sin(rad) - cy + f * .1;
  box.animate([{ transform: "none" }, { transform: `translateY(-8px) scale(1.06) rotate(${tilt * .2}deg)`, offset: .3 }, { transform: `translate(${gx}px,${gy}px) scale(${fit}) rotate(${tilt}deg)` }], { duration: 330 * S.k, delay: (eat - 330) * S.k, fill: "forwards", easing: "ease-in-out" });
  S.pose(e.p, "wow", eat - 420, 430); S.pose(e.p, "chew", eat, 560 + n * 60);
  (right ? items : [...items].reverse()).forEach((g, i) => { const go = eat + i * 75; g.animate([{ scale: 1, opacity: 1 }, { scale: .1, opacity: 0 }], { duration: 90 * S.k, delay: go * S.k, fill: "forwards" }); S.later(go, () => { cue("munch"); const c = faces[items.indexOf(g)]; S.bits.burst("juice", mx, my, { count: 6, colors: JUICE[c], speed: 170, angle: -1.57, spread: 2.6, size: 7, life: 520 }); }); });
  S.later(eat + n * 75 + 40, () => { box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" }).onfinish = () => box.remove(); S.hop(S.ham(e.p), 0, 12); }); cue("yum", (eat + n * 75 + 60) * S.k);
}

/** 把一次操作里发生的事按先后排好演出来。show 换上新局面。 */
function perform(root: HTMLElement, old: MiSnapshot, next: MiSnapshot, me: number, k: number, bits: Particles, say: (b: Omit<Banner, "id">, delay: number, ms: number) => void, show: () => void) {
  const s = next.view!, was = old.view!, S = new Rig(root, k, bits), name = (p: number) => p === me ? "你" : next.players[p]?.name ?? "";
  // 换局面之前，先记下东西原来在哪
  const units = new Map<string, Spot>(); for (const n of root.querySelectorAll<HTMLElement>("[data-unit]")) { const r = at(n); if (r) units.set(n.dataset.unit!, r); }
  const market = new Map<number, Spot>(), faces = new Map<number, HTMLElement>(); for (const n of root.querySelectorAll<HTMLElement>(".mi-slot[data-id]")) { const face = n.querySelector<HTMLElement>(".mi-card"), r = at(face); if (r) { market.set(Number(n.dataset.id), r); faces.set(Number(n.dataset.id), face!.cloneNode(true) as HTMLElement); } }
  const deck = at(root.querySelector('[data-slot="5"] .mi-back')), crossDice = was.dice.filter(d => d.face === "cross").map(d => units.get("d" + d.id)).filter((r): r is Spot => !!r);
  let clock = 0; const plan = s.events.map(e => { const t = clock; clock += beat(e); return { e, t, from: e.t === "use" ? at(root.querySelector(`[data-own="${e.id}"]`)) : null }; });
  for (const x of Object.keys(landing)) delete landing[x];
  for (const { e, t } of plan) { const what = e.t === "token" ? e.k as string : e.t; if (["hearts", "stars", "token"].includes(e.t)) landing[`${e.p}:${what}`] ??= (t + (Number(e.n) > 0 ? 360 : 0)) * k; }
  show(); if (!root.querySelector(".mi-play")) { S.layer.replaceChildren(); return; } // 已经换到结算页
  let source: Spot | null = null; const origin = (p: number): Spot => source ?? S.mouth(p) ?? at(S.seat(p)) ?? { left: innerWidth / 2, top: innerHeight / 2, width: 1, height: 1 };
  plan.forEach(({ e, t, from }) => {
    const p = e.p, n = Number(e.n ?? 0), home = p === me;
    switch (e.t) {
      case "deal": {
        root.querySelectorAll<HTMLElement>(".mi-slot").forEach((c, i) => { S.pop(c, t + i * 70, [{ opacity: 0, transform: "translateY(-70px) rotate(-8deg)" }, { opacity: 1, transform: "translateY(4px) rotate(2deg)", offset: .7 }, { opacity: 1, transform: "none" }], 360); cue("card", (t + i * 70 + 200) * k); });
        s.players.forEach((_, i) => { S.pop(S.ham(i), t + 160 + i * 90, [{ transform: "translateY(70%)" }, { transform: "translateY(-8%)", offset: .7 }, { transform: "none" }], 380); }); break;
      }
      case "turn": S.hop(S.ham(p), t, 11); S.squash(S.$(`[data-seat="${p}"] .mi-plate`), t); break;
      case "roll": {
        const ids = e.dice as number[], hand = S.mouth(p); cue("throw", t * k); if (e.first) S.pose(p, "cheer", t, 480);
        ids.forEach((id, i) => { const die = S.$(`[data-die="${id}"]`); if (die) toss(S, die, hand, !e.first, t + (e.first ? 120 : 0), i); });
        if (e.first) root.querySelectorAll(".mi-die.extra").forEach((x, i) => S.pop(x, t + 760 + i * 80)); break;
      }
      case "arthur": { // 盘里真的那颗先藏着，等这颗演完
        const tray = at(S.$(".mi-tray")); if (!tray) break; const f = Math.min(64, tray.height * .56), box = S.put(make("mi-die lone"), { left: tray.left + tray.width / 2 - f / 2, top: tray.top + tray.height / 2 - f / 2, width: f, height: f }), cube = make("mi-cube", `<span class="mi-face">${faceHtml(e.face as Face)}</span>`); cube.dataset.red = ""; cube.dataset.face = e.face as string; box.append(cube); box.style.setProperty("--die", f + "px");
        S.pop(S.$('[data-die="0"]'), t + 1380, [{ opacity: 0 }, { opacity: .42 }], 60); S.pose(p, "cheer", t, 420); cue("throw", t * k); toss(S, box, S.mouth(p), false, t + 60, 0); say({ kind: "arthur", title: `${ROWS[ARTHUR_ROW[e.face as Fruit]].name}`, text: `${name(p)}掷红骰，照点数串`, row: Number(e.row) }, t + 900, 1500);
        units.set("arthur", { left: tray.left + tray.width / 2 - f / 2, top: tray.top + tray.height / 2 - f / 2, width: f, height: f }); S.later(t + 1360, () => box.remove()); break;
      }
      case "skewer": {
        let faces = e.faces as Fruit[] | undefined, src = (e.units as string[]).map(u => units.get(u) ?? units.get(u.replace(/b$/, "")) ?? null);
        if (!faces) { const got = s.events.find(x => x.t === "arthur")?.face as Face | undefined, r = Number(e.row), one = (r === 4 || !got || got === "wild" ? "strawberry" : got) as Fruit, two: Fruit = one === "orange" ? "kiwi" : "orange"; faces = r === 4 ? ["orange", "watermelon", "kiwi", "strawberry", "blackberry"] : ROWS[r].need.flatMap((c, i) => Array<Fruit>(c).fill(i ? two : one)); src = faces.map(() => units.get("arthur") ?? null); }
        kebab(S, e, faces, src, t); source = null; const cell = S.$(`.mi-side [data-who="${p}"] [data-row="${e.row}"] [data-col="${e.col}"]`), box = at(cell), done = t + 1330;
        if (cell && box) { cell.querySelector(".mi-ring path")?.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 300 * k, delay: (done - 160) * k, fill: "backwards", easing: "ease-in-out" }); S.squash(cell, done); }
        cue("circle", (done - 160) * k); if (Number(e.times) > 1) S.float(S.mouth(p), `爱心 ×${e.times}`, "star", done - 100); break;
      }
      case "hearts": case "stars": case "token": {
        const kind = e.t === "token" ? e.k as string : e.t, goal = S.goal(p, kind), to = at(goal?.querySelector("svg") ?? goal), pic = (e.t === "token" ? e.k : e.t === "hearts" ? "heart" : "star") as IconName; if (!to) break;
        const sound = e.t === "hearts" ? "heart" : e.t === "stars" ? "star" : "token", unit = e.t === "hearts" ? "心" : e.t === "stars" ? "星" : e.k === "red" ? "红骰" : "重掷";
        if (n > 0) {
          const c = Math.min(8, e.t === "hearts" ? Math.max(2, Math.ceil(n * .6)) : n), b = origin(p);
          for (let j = 0; j < c; j++) S.fly(icon(pic), { ...dot(b, 24), left: mid(b)[0] - 12 + (Math.random() - .5) * 34, top: mid(b)[1] - 12 + (Math.random() - .5) * 20 }, dot(to, 20), { delay: t + j * 42, ms: 400, spin: (Math.random() - .5) * 90, land: () => { cue(sound, 0, j); if (!j) S.squash(goal); } });
          S.float(at(goal), `+${n} ${unit}`, sound, t + 380); if (e.t === "hearts") S.later(t + 420, () => bits.burst("heart", ...mid(to), { count: Math.min(10, 3 + n), colors: ["#d93a2b", "#fbefd5"], speed: 110, angle: -1.57, spread: 2, size: 9, life: 620 }));
        } else if (n < 0) { S.fly(icon(pic), dot(to, 20), { ...dot(to, 20), top: to.top - 44, left: to.left + (Math.random() - .5) * 30 }, { delay: t, ms: 330, fit: .4 }); S.float(at(goal), `−${-n} ${unit}`, "loss", t + 40); cue("pay", t * k); }
        break;
      }
      case "cross": {
        const cell = S.$(`.mi-side [data-who="${p}"] [data-row="${e.row}"] [data-col="${e.col}"]`), box = at(cell); cue("cross", t * k);
        if (cell && box) { cell.querySelectorAll(".mi-slash path").forEach((x, i) => x.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 120 * k, delay: (t + i * 130) * k, fill: "backwards" })); S.squash(cell, t + 240); source = box; }
        else { source = null; S.float(at(S.$(`[data-seat="${p}"] .mi-plate`)), `划${ROWS[Number(e.row)].name}`, "ink", t); } break;
      }
      case "first": { const r = at(S.$(`.mi-side [data-who="${p}"] .mi-rows`)); if (r) for (let i = 0; i < 6; i++) S.squash(S.$(`.mi-side [data-who="${p}"] [data-row="${i}"] [data-col="0"]`), t + i * 60); S.float(at(S.$(`.mi-side [data-who="${p}"] .mi-first`)) ?? at(S.seat(p)), "首列标满", "star", t); cue("full", t * k); source = null; break; }
      case "fifty": say({ kind: "fifty", title: home ? "你集满 50 颗心" : `${name(p)}集满 50 颗心`, text: "打完这一轮就结束", }, t, 1900); cue("full", t * k); S.pose(p, "cheer", t, 1700); S.later(t + 120, () => { const r = at(root); if (r) for (const x of [.1, .9]) bits.burst("paper", r.left + r.width * x, r.top + r.height * .4, { count: 40, colors: CONFETTI, speed: 440, angle: x < .5 ? -1.1 : -2.04, spread: .9, size: 9, life: 1600, drag: 1.3 }); }); break;
      case "catch": case "nothing": S.pose(p, "sad", t, 1500); cue("sad", t * k); source = null; if (!home || e.t === "nothing") S.float(at(S.ham(p)), "没串成", "loss", t); break;
      case "yellow": { const c = S.$(`.mi-side [data-who="${p}"] [data-own="${e.id}"]`), r = at(c); S.hop(c, t, 12); S.float(r ?? at(S.$(`[data-seat="${p}"] .mi-plate`)), card(Number(e.id)).name, "yellow", t); cue("card", t * k); source = r; break; }
      case "give": {
        const list = s.players.map((_, i) => i).filter(i => i !== p); for (const [j, i] of list.entries()) { const to = at(S.ham(i)); if (!to) continue; for (let c = 0; c < Math.min(5, n); c++) S.fly(icon("cross"), dot(crossDice[c] ?? origin(p), 26), dot(to, 26), { delay: t + c * 60 + j * 40, ms: 380, spin: 180, land: () => { if (!c) { cue("bad"); S.squash(S.ham(i)); } } }); S.pop(S.$(`[data-seat="${i}"] .mi-todo`), t + 360); S.pose(i, "sad", t + 340, 900); } break;
      }
      case "use": {
        const c = from ?? at(S.$(`[data-seat="${p}"] .mi-plate`)); cue("use", (t + 60) * k); if (!c) break; say({ kind: "card", title: `${name(p)}用了一张粉牌`, text: card(Number(e.id)).text, card: Number(e.id) }, t, home ? 900 : 1500); source = at(S.$(".mi-tray")); S.pose(p, "cheer", t, 700); break;
      }
      case "draw": { const to = at(S.$(`.mi-side [data-who="${p}"] [data-own="${e.id}"]`)) ?? at(S.seat(p)); if (to && deck) S.fly(make("mi-back", backHtml), deck, to, { delay: t, ms: 440, fit: Math.min(1, to.height / deck.height), spin: -20, land: () => cue("card") }); S.pop(S.$(`.mi-side [data-own="${e.id}"]`), t + 420); break; }
      case "extra": { const list = [...root.querySelectorAll(".mi-die.extra")].slice(-n); list.forEach((x, i) => { S.pop(x, t + i * 90, [{ opacity: 0, transform: "translateY(-60px) scale(.7)" }, { opacity: 1, transform: "translateY(3px) scale(1.1,.9)", offset: .65 }, { opacity: 1, transform: "none" }], 340); cue("drop", (t + i * 90 + 200) * k); }); break; }
      case "sweeten": (e.dice as number[]).forEach((id, i) => { const d = S.$(`[data-die="${id}"] .mi-cube`), r = at(d); S.pop(d, t + i * 70, [{ transform: "rotateY(90deg) scale(1.2)" }, { transform: "none" }], 300); if (r) S.later(t + i * 70, () => bits.burst("dust", ...mid(r), { count: 8, colors: ["#ffc3da", "#ffffff"], speed: 90, size: 8, life: 480 })); cue("star", (t + i * 70) * k, i); }); break;
      case "buy": {
        const id = Number(e.id), slot = Number(e.slot), src = slot === 5 ? deck : market.get(id), own = S.$(`.mi-side [data-who="${p}"] [data-own="${id}"]`), to = at(own) ?? at(S.$(`[data-seat="${p}"] .mi-plate`));
        if (src && to) { const g = (slot !== 5 && faces.get(id)) || make("mi-back", backHtml); S.fly(g, src, to, { delay: t + 60, ms: 460, fit: Math.min(.8, to.height / src.height), spin: 8, land: () => { cue("card"); S.squash(own ?? S.seat(p)); } }); }
        if (own) { S.pop(own, t + 500); own.parentElement?.scrollTo({ left: 9999 }); } else S.float(at(S.$(`[data-seat="${p}"] .mi-plate`)), slot === 5 ? "盲抽 1 张" : `买了${card(id).name}`, "ink", t + 200); S.pose(p, "cheer", t + 380, 700);
        // 上面的牌往下补，新牌从牌堆滑出来
        root.querySelectorAll<HTMLElement>(".mi-slot[data-id]").forEach(x => { const face = x.querySelector(".mi-card"), now = at(face), old = market.get(Number(x.dataset.id)) ?? deck; if (now && old && Math.abs(now.left - old.left) > 2) { face!.animate([{ transform: `translate(${old.left - now.left}px,${old.top - now.top}px)` }, { transform: "none" }], { duration: 360 * k, delay: (t + 280) * k, fill: "backwards", easing: "cubic-bezier(.3,1.2,.5,1)" }); cue("card", (t + 300) * k); } }); break;
      }
    }
  });
}

/** 服务器一次可能推来好几步。这里排好队，一步演完再换下一步；落后多了自动加快。 */
export function useStaged(live: MiSnapshot | null, root: RefObject<HTMLElement | null>) {
  const [snap, setSnap] = useState(live), [banner, setBanner] = useState<Banner | null>(null);
  const cur = useRef(live), queue = useRef<MiSnapshot[]>([]), running = useRef(false), settle = useRef(0), alive = useRef(true), bits = useRef<Particles | null>(null), id = useRef(1), turn = useRef(""), nap = useRef<() => void>(() => {});
  const key = (s: MiSnapshot | null) => s ? s.match + ":" + s.version : "";
  const put = (s: MiSnapshot) => { cur.current = s; flushSync(() => setSnap(s)); flushSync(() => {}); };
  const run = async () => {
    if (running.current) return; running.current = true;
    while (queue.current.length && alive.current) {
      const el = root.current, old = cur.current;
      if (document.hidden || calm() || queue.current.length > 8) queue.current.splice(0, queue.current.length - 1);
      const next = queue.current.shift()!, events = next.view?.events ?? [], fresh = !!next.view && !!old && old.code === next.code && key(old) !== key(next) && (!!old.view || next.view.events[0]?.t === "deal");
      // 自己最后一步还在演，等演完再翻到结算页
      const rest = settle.current - performance.now(); if (el && fresh && next.view?.phase === "over" && rest > 0 && !document.hidden) await new Promise<void>(r => { nap.current = r; setTimeout(r, rest); });
      if (!el || !fresh || !events.length || document.hidden || calm()) { put(next); if (fresh) for (const e of events) if (e.t === "roll") cue("dice"); }
      else {
        const me = next.players.findIndex(p => p.id === next.mySeat), late = queue.current.length, k = late > 2 ? .4 : late ? .7 : 1;
        bits.current ??= new Particles(el.querySelector<HTMLCanvasElement>(".mi-bits")!);
        const say = (b: Omit<Banner, "id">, delay: number, ms: number) => { const one = { ...b, id: id.current++ }; setTimeout(() => { if (!alive.current) return; setBanner(one); setTimeout(() => setBanner(x => x?.id === one.id ? null : x), ms * k); }, delay * k); };
        try { perform(el, old.view ? old : next, next, me, k, bits.current, say, () => put(next)); } catch (error) { console.warn("演出跳过", error); put(next); }
        // 自己的操作不拦手，只有掷骰和串水果要等它落定；别人的要等演完
        const own = events.every(e => e.p === me), wait = own ? events.some(e => e.t === "roll") ? 620 * k : 0 : beatMs(events) * k;
        settle.current = performance.now() + beatMs(events) * k;
        if (wait) await new Promise<void>(r => { nap.current = r; setTimeout(r, wait); });
      }
      const s = next.view, me = next.players.findIndex(p => p.id === next.mySeat), mine = s && s.phase !== "over" && s.actor === me ? `${next.match}:${s.round}` : "";
      if (mine && turn.current !== mine) cue("turn"); turn.current = mine;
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
