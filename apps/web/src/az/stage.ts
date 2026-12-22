/** 牌桌演出：把服务器事件一件件演出来。每款只要说明「这件事之后画面变成什么、哪些砖从哪飞到哪」。 */
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { applyAz, type AzEvent, type AzMove, type AzState } from "../../../../packages/shared/src/az/index.ts";
import type { AzView } from "../../../../packages/shared/src/az-protocol.ts";
import { clack, cue } from "./sfx.ts";
import { playFx, type Fx } from "./fx.ts";
import { spriteStyle, type Sprite } from "./Tile.tsx";

export interface Move { tile: Sprite; from: string; to: string; delay?: number; ms?: number; quiet?: boolean }
export interface Step<V> {
  view: V; moves?: Move[];
  /** 演完以后：哪些砖扫一道釉光，飘什么字，用什么声音，停多久 */
  shine?: string[]; gain?: { at: string; text: string; bad?: boolean }[]; sound?: Parameters<typeof cue>[0]; wait?: number; deal?: boolean; toast?: string;
  /** 完成了什么：一件件接着演 */
  fx?: Fx[];
}
export type Script<V> = (view: V, e: AzEvent, next: V, seat: number) => Step<V> | null;
interface Spot { x: number; y: number; s: number }
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const find = (root: HTMLElement | null, key: string) => root?.querySelector<HTMLElement>(`[data-k="${key}"]`) ?? null;
function spotOf(el: HTMLElement | null): Spot | null {
  if (!el) return null;
  // 对手的信息条不是砖：飞到它的小板上，缩成小小一块
  if (el.classList.contains("az-op")) { const r = (el.firstElementChild ?? el).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, s: Math.max(15, Math.min(30, r.width * .3)) }; }
  const t = el.classList.contains("az-t") ? el : el.querySelector<HTMLElement>(".az-t") ?? el, r = t.getBoundingClientRect();
  return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, s: Math.min(110, t.offsetWidth || r.width) } : null;
}
/** 一块砖沿弧线飞过去：先抬起来，落下时加速，着地轻轻一压。影子在空中拉开，落地合拢，才有分量。 */
export function flyTile(tile: Sprite, a: Spot, b: Spot, delay: number, ms: number, land: () => void): Promise<void> {
  const d = document.createElement("i"); d.className = `az-t az-fly az-s-${tile.s}`; d.setAttribute("aria-hidden", "true");
  const st = spriteStyle(tile) as Record<string, string>; for (const k in st) d.style.setProperty(k, st[k]);
  d.style.fontSize = a.s + "px"; d.style.left = a.x - a.s / 2 + "px"; d.style.top = a.y - a.s / 2 + "px";
  document.body.append(d);
  const x = b.x - a.x, y = b.y - a.y, k = b.s / a.s, far = Math.hypot(x, y), up = Math.min(54, 16 + far * .12), mid = Math.max(1, k) * 1.14, tilt = Math.max(-9, Math.min(9, x / 22));
  const run = d.animate([
    { transform: "none", easing: "cubic-bezier(.2,.8,.4,1)" },
    { transform: `translate(${x * .06}px,${y * .06 - 11}px) scale(${1.1})`, offset: .16, easing: "cubic-bezier(.45,.05,.55,.95)" },
    { transform: `translate(${x * .72}px,${y * .72 - up}px) scale(${mid}) rotate(${tilt}deg)`, offset: .70, easing: "cubic-bezier(.6,.05,.95,.6)" },
    { transform: `translate(${x}px,${y}px) scale(${k * .965})`, offset: .93, easing: "ease-out" },
    { transform: `translate(${x}px,${y}px) scale(${k})` },
  ], { duration: ms, delay, fill: "both" });
  try { d.animate([{ transform: "none", opacity: 1 }, { transform: "translate(.10em,.30em) scale(.94)", opacity: .55, offset: .5 }, { transform: "translate(.10em,.34em) scale(.94)", opacity: .5, offset: .72 }, { transform: "none", opacity: 1, offset: .93 }, { transform: "none", opacity: 1 }], { duration: ms, delay, fill: "both", pseudoElement: "::before" }); } catch { /* 老浏览器没有伪元素动画，影子不动也行 */ }
  const hit = setTimeout(land, delay + ms * .93);
  return run.finished.then(() => { d.remove(); }, () => { clearTimeout(hit); land(); d.remove(); });
}
export function floatText(el: HTMLElement | null, text: string, bad = false) {
  const p = spotOf(el); if (!p) return;
  const d = document.createElement("b"); d.className = "az-gain" + (bad ? " bad" : ""); d.textContent = text; d.style.left = Math.max(38, Math.min(innerWidth - 38, p.x)) + "px"; d.style.top = Math.max(52, p.y) + "px"; document.body.append(d);
  d.animate([{ opacity: 0, transform: "translate(-50%,-10%) scale(.6)" }, { opacity: 1, transform: "translate(-50%,-70%) scale(1.06)", offset: .2 }, { opacity: 1, transform: "translate(-50%,-80%)", offset: .72 }, { opacity: 0, transform: "translate(-50%,-140%)" }], { duration: 1150, easing: "ease-out" }).finished.finally(() => d.remove());
}

/** 自己走的这一步先在本机算出来马上演，不等服务器；牵涉抽砖翻牌的部分仍等服务器 */
const SURE = new Set(["take", "lay", "place", "pick", "tile", "exp", "blank", "back", "chip", "plate"]);
export function foresee(view: AzView, seat: number, move: AzMove): AzEvent | null {
  const v = view as any, many = (n: number) => Array(n).fill(9);
  const state = { ...v, events: [], seed: 1, bag: many(36), lid: many(36), stacks: Array(4).fill([]).map(() => many(9)), supply: v.supply ?? many(20), deck: many(18), chipPile: many(20) } as AzState;
  let after: AzState;
  try { after = applyAz(state, seat, move); } catch (e) { if (e instanceof TypeError) return null; throw e; }
  const e = after.events.find(x => x.n === view.eventNo + 1);
  return e && SURE.has(e.k) && !(e.k === "plate" && (v.drawn || v.step === "init")) ? e : null;
}

export function useStage<V extends AzView>(latest: V, seat: number, script: Script<V>, root: React.RefObject<HTMLElement | null>, say: (text: string) => void) {
  const fresh = latest.events.at(-1)?.k === "deal";
  const [shown, setShown] = useState(latest), [busy, setBusy] = useState(false), [dealing, setDealing] = useState(fresh && !calm());
  const cur = useRef(latest), goal = useRef(latest), running = useRef(false), alive = useRef(true), extra = useRef<AzEvent[]>([]);
  const show = (v: V) => { cur.current = v; flushSync(() => setShown(v)); };
  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true; setBusy(true); await Promise.resolve();
    for (;;) {
      const g = goal.current, at = cur.current.eventNo;
      const list = [...g.events, ...extra.current].filter((e, i, all) => e.n > at && all.findIndex(x => x.n === e.n) === i).sort((a, b) => a.n - b.n); extra.current = [];
      if (!list.length) { if (g.eventNo >= at && cur.current !== g) show(g); break; }
      const deals = list.findIndex(e => e.k === "deal"), late = document.hidden || calm() || list[0].n !== at + 1 || (deals >= 0 && list.slice(deals + 1).some(e => e.k === "take"));
      if (late && g.eventNo >= at) { show(g); continue; }
      for (const e of list) {
        let step: Step<V> | null = null;
        try { step = script(cur.current, e, g, seat); } catch (err) { console.warn("花砖演出跳过一步", e.k, err); }
        if (!step) { cur.current = { ...cur.current, eventNo: e.n }; continue; }
        await play({ ...step, view: { ...step.view, eventNo: e.n } }, e.seat === seat || e.seat === undefined);
        if (!alive.current) return;
      }
    }
    running.current = false; setBusy(false);
  }, [seat, script]);
  async function play(step: Step<V>, mine: boolean) {
    const el = root.current, from = (step.moves ?? []).map(m => spotOf(find(el, m.from)));
    if (step.deal) { setDealing(true); cue("deal"); setTimeout(() => alive.current && setDealing(false), 1700); }
    show(step.view);
    if (step.toast) say(step.toast);
    const jobs: Promise<void>[] = [];
    (step.moves ?? []).forEach((m, i) => {
      const dest = find(root.current, m.to), to = spotOf(dest), a = from[i];
      if (!a || !to) return;
      const solid = dest!.querySelector<HTMLElement>(".az-t") ?? (dest!.classList.contains("az-t") ? dest! : null);
      if (solid) solid.style.visibility = "hidden";
      const ms = m.ms ?? Math.min(560, 340 + Math.hypot(to.x - a.x, to.y - a.y) * .32);
      jobs.push(flyTile(m.tile, a, to, m.delay ?? 0, ms, () => {
        if (!m.quiet) clack(mine ? .85 : .42);
        if (solid) solid.style.visibility = "";
      }));
    });
    await Promise.all(jobs);
    const r = root.current;
    step.shine?.forEach((k, i) => { const t = find(r, k), q = t?.classList.contains("az-t") ? t : t?.querySelector<HTMLElement>(".az-t"); if (q) { q.classList.remove("shine"); q.style.setProperty("--d", i * 70 + "ms"); void q.offsetWidth; q.classList.add("shine"); setTimeout(() => q.classList.remove("shine"), 1100 + i * 70); } });
    step.gain?.forEach(g => floatText(find(r, g.at), g.text, g.bad));
    if (step.sound && (mine || step.sound === "big")) cue(step.sound);
    if (step.fx?.length && !calm()) { await pause(200); for (const f of step.fx) await pause(playFx(r, f)); }
    else if (step.wait) await pause(mine ? step.wait : step.wait * .55);
  }
  useEffect(() => { goal.current = latest; void run(); }, [latest, run]);
  useEffect(() => { alive.current = true; const t = dealing ? setTimeout(() => setDealing(false), 1700) : undefined; return () => { alive.current = false; clearTimeout(t); running.current = false; }; }, []);
  /** 先演自己这一步；服务器不认时退回服务器的局面 */
  const mine = (e: AzEvent) => { extra.current.push(e); void run(); };
  const undo = () => { extra.current = []; cur.current = goal.current; setShown(goal.current); };
  return { v: shown, busy: busy || dealing, dealing, mine, undo };
}
