/**
 * 牛头王的出牌演出：服务器一次把整墩结果（翻牌、逐张放牌、收排、标记移动）发过来，
 * 界面按事件顺序一步步重演，让每张牌依次飞到桌上、被收的牌飞进玩家头像。
 * 演出只影响显示：每一步结束后都以服务器最终视图为准，规则判断全部在引擎里。
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BUFFALO, sumHeads, type NMEvent, type NMView, type Play, type Row } from "../../../../packages/six-nimmt/src/index.ts";

export type Disp = {
  rows: Row[];
  marks: NMView["marks"];
  queue: Play[];
  /** 本墩翻开的牌（演出期间显示在待放条里） */
  revealed: boolean;
  heads: number[];
  teamHeads: number;
  pileCount: number;
  /** 刚被收走的排，用来闪一下 */
  flash: number | null;
};

export type Cue = { kind: "reveal" | "place" | "take" | "mark" | "special"; e: NMEvent };

const reduced = () =>
  document.documentElement.dataset.motion === "off" || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

/** 飞行起点：牌（或标记）下次挂载时从这里飞到新位置 */
const flyFrom = new Map<string, DOMRect>();

export function markFly(key: string, el: Element | null | undefined) {
  if (el) flyFrom.set(key, el.getBoundingClientRect());
}

/** 新挂载的元素若登记过起点，就从起点飞过来 */
export function useFlyIn(key: string, ref: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const from = flyFrom.get(key);
    const el = ref.current;
    if (!from || !el) return;
    flyFrom.delete(key);
    const to = el.getBoundingClientRect();
    if (!to.width) return;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const s = from.width / to.width;
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, zIndex: 30 },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 18}px) scale(${(s + 1.12) / 2}) rotate(-4deg)`, zIndex: 30, offset: 0.55 },
        { transform: "none", zIndex: 30 },
      ],
      { duration: 380, easing: "cubic-bezier(.25,.8,.3,1)" },
    ).onfinish = () => {
      if (!key.startsWith("c")) return;
      // 落桌：轻轻一压 + 一圈尘环
      el.animate([{ transform: "scale(1.07, .93)" }, { transform: "scale(.98, 1.02)" }, { transform: "none" }], { duration: 200, easing: "ease-out" });
      const ring = document.createElement("i");
      ring.className = "nm-impact";
      el.appendChild(ring);
      setTimeout(() => ring.remove(), 520);
    };
  }, []);
}

/** 复制一组元素做替身，飞到目标处缩小消失（收牌飞进头像、出牌飞到自己座位） */
export function ghostFly(els: Element[], to: Element | null, opts: { stagger?: number; duration?: number } = {}) {
  const root = document.querySelector(".nm-world");
  if (!root || !to || reduced()) return;
  const t = to.getBoundingClientRect();
  const tx = t.left + t.width / 2, ty = t.top + t.height / 2;
  els.forEach((el, k) => {
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const g = el.cloneNode(true) as HTMLElement;
    g.classList.add("nm-ghost");
    Object.assign(g.style, { position: "fixed", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", margin: "0", zIndex: "80", pointerEvents: "none" });
    root.appendChild(g);
    const dx = tx - (r.left + r.width / 2), dy = ty - (r.top + r.height / 2);
    const a = g.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: `translate(${dx * 0.25}px, ${dy * 0.25 - 26}px) scale(1.1) rotate(${k % 2 ? 6 : -6}deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${dx}px, ${dy}px) scale(.28) rotate(${k % 2 ? 14 : -14}deg)`, opacity: 0.15 },
      ],
      { duration: opts.duration ?? 560, delay: k * (opts.stagger ?? 55), easing: "cubic-bezier(.45,0,.3,1)", fill: "both" },
    );
    a.onfinish = () => g.remove();
    a.oncancel = () => g.remove();
  });
  const end = (opts.duration ?? 560) + els.length * (opts.stagger ?? 55);
  setTimeout(() => to.animate([{ transform: "scale(1)" }, { transform: "scale(1.16)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" }), end - 120);
}

/** 在目标上方冒出一个飘字（收牛时「+5」） */
export function floatText(to: Element | null, text: string, delay = 0) {
  const root = document.querySelector(".nm-world");
  if (!root || !to || reduced()) return;
  setTimeout(() => {
    const r = to.getBoundingClientRect();
    if (!r.width) return;
    const f = document.createElement("b");
    f.className = "nm-float";
    f.innerHTML = '<i aria-hidden="true"></i>' + text;
    Object.assign(f.style, { left: r.left + r.width / 2 + "px", top: r.top + "px" });
    root.appendChild(f);
    setTimeout(() => f.remove(), 1300);
  }, delay);
}

function start(prev: NMView, v: NMView): Disp {
  return {
    rows: structuredClone(prev.rows),
    marks: structuredClone(prev.marks),
    queue: structuredClone(prev.queue),
    revealed: prev.queue.length > 0,
    heads: prev.players.map((p) => p.heads),
    teamHeads: prev.coop?.teamHeads ?? 0,
    pileCount: prev.coop?.pileCount ?? 0,
    flash: null,
  };
  void v;
}

const lastOf = (r: Row) => r.cards[r.cards.length - 1] ?? -1;

/** 一步演出：改显示状态、做飞行效果，返回这一步占多少毫秒 */
function step(d: Disp, e: NMEvent, v: NMView): number {
  switch (e.t) {
    case "REVEAL":
      d.queue = structuredClone(e.plays);
      d.revealed = true;
      return 420 + e.plays.length * 120;
    case "PLACE": {
      const key = "c" + e.card;
      const q = document.querySelector(`[data-q="${e.card}"] .nm-card`);
      const onTable = document.querySelector(`.nm-rows [data-card="${e.card}"]`);
      markFly(key, q ?? onTable);
      d.queue = d.queue.filter((p) => p.card !== e.card);
      d.rows.forEach((r) => { r.cards = r.cards.filter((c) => c !== e.card); });
      const r = d.rows[e.row];
      if (r) r.cards.splice(Math.min(e.index, r.cards.length), 0, e.card);
      return 430;
    }
    case "TAKE": {
      const els = e.cards.map((c) => document.querySelector(`[data-testid="nm-row-${e.row}"] [data-card="${c}"]`)).filter((x): x is Element => !!x);
      const target = v.coop
        ? document.querySelector(e.who === BUFFALO ? "[data-buffalo]" : "[data-team]")
        : document.querySelector(`[data-seat="${e.who}"] .nm-ava`);
      ghostFly(els, target);
      floatText(target, "+" + sumHeads(e.cards), 560 + els.length * 55);
      const r = d.rows[e.row];
      if (r) { r.cards = r.cards.filter((c) => !e.cards.includes(c)); delete r.take7; }
      const h = sumHeads(e.cards);
      if (v.coop) { if (e.who === BUFFALO) d.pileCount += e.cards.length; else d.teamHeads += h; }
      else if (d.heads[e.who] !== undefined) d.heads[e.who] += h;
      d.flash = e.row;
      return 640 + e.cards.length * 55;
    }
    case "MARK": {
      markFly("mk-" + e.kind, document.querySelector(`[data-mark="${e.kind}"]`));
      if (e.kind === "oddeven" && d.marks.oddeven) d.marks.oddeven = { row: e.row, even: lastOf(d.rows[e.row]) % 2 === 0 };
      if (e.kind === "mountain" && d.marks.mountain) d.marks.mountain = { ...d.marks.mountain, row: e.row };
      if (e.kind === "cow" && d.marks.cow) d.marks.cow = { row: e.row };
      return 380;
    }
    case "SPECIAL":
      return 520;
    default:
      return 0;
  }
}

const STAGED = new Set(["REVEAL", "PLACE", "TAKE", "MARK", "SPECIAL"]);

/**
 * 返回演出中的显示状态（null 表示直接显示服务器视图）。onCue 在每一步开始时回调（放音效、震动、提示）。
 * skip() 立即跳到结果。
 */
export function useStage(v: NMView, match: number, onCue: (c: Cue, d: Disp) => void) {
  const [disp, setDisp] = useState<Disp | null>(null);
  const prev = useRef<{ v: NMView; match: number } | null>(null);
  const timers = useRef<number[]>([]);
  const cue = useRef(onCue);
  cue.current = onCue;

  const clear = () => { timers.current.forEach((t) => clearTimeout(t)); timers.current = []; };
  const skip = () => { clear(); setDisp(null); };

  useEffect(() => {
    const p = prev.current;
    prev.current = { v, match };
    if (!p || p.v.eventNo === v.eventNo) return;
    clear();
    const evs = v.events.filter((e) => STAGED.has(e.t));
    const ok = p.match === match && v.eventNo === p.v.eventNo + 1 && evs.length > 0 && !reduced() && document.visibilityState === "visible";
    if (!ok) {
      setDisp(null);
      for (const e of v.events) if (e.t === "TAKE" || e.t === "SPECIAL") cue.current({ kind: e.t === "TAKE" ? "take" : "special", e }, start(v, v));
      return;
    }
    const d = start(p.v, v);
    setDisp({ ...d });
    let at = 60;
    for (const e of evs) {
      timers.current.push(window.setTimeout(() => {
        const kind = e.t === "REVEAL" ? "reveal" : e.t === "PLACE" ? "place" : e.t === "TAKE" ? "take" : e.t === "MARK" ? "mark" : "special";
        d.flash = null;
        cue.current({ kind, e }, d);
        step(d, e, v);
        setDisp({ ...d, rows: d.rows.map((r) => ({ ...r, cards: [...r.cards] })), queue: [...d.queue] });
      }, at));
      at += estimate(e);
    }
    timers.current.push(window.setTimeout(() => setDisp(null), at + 200));
    return undefined;
  }, [v.eventNo, match]);

  useEffect(() => clear, []);
  return { disp, skip };
}

function estimate(e: NMEvent): number {
  switch (e.t) {
    case "REVEAL": return 420 + e.plays.length * 120;
    case "PLACE": return 430;
    case "TAKE": return 640 + e.cards.length * 55;
    case "MARK": return 380;
    case "SPECIAL": return 520;
    default: return 0;
  }
}
