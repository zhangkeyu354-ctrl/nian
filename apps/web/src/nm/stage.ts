/**
 * 牛头王的出牌演出：服务器一次把整墩结果（翻牌、逐张放牌、收排、标记移动）发过来，
 * 这里按事件顺序一步步重演。演出只影响显示：演完就以服务器最新视图为准，规则判断全部在引擎里。
 * 时长写在 packages/shared/src/nm-show.ts，服务器按同一份数推迟倒计时和人机。
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BUFFALO, sumHeads, type NMEvent, type NMView, type Play, type Row } from "../../../../packages/six-nimmt/src/index.ts";
import { NM_SHOW, nmPace } from "../../../../packages/shared/src/nm-show.ts";
import { Particles } from "../un/particles.ts";
import { cue, thump } from "./sfx.ts";

export type Disp = {
  rows: Row[];
  marks: NMView["marks"];
  /** 还没放下的牌 */
  queue: Play[];
  /** 这一批的全部牌（放下后原位留空，别的牌不挪动） */
  cells: Play[];
  /** 已经翻开几张 */
  open: number;
  heads: number[];
  teamHeads: number;
  pileCount: number;
  /** 刚落进第 6 格的牌 */
  sixth: { row: number; card: number } | null;
  /** 正在被公牛冲的排 */
  rush: number | null;
  /** 正在飞、先藏起来的牌 */
  hidden: number | null;
};

const reduced = () =>
  document.documentElement.dataset.motion === "off" || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
const find = (s: string) => document.querySelector<HTMLElement>(s);
type Box = { x: number; y: number; w: number; h: number };
/** 元素位置，相对演出层 */
function boxOf(el: Element | null): Box | null {
  const fx = find(".nm-fx"), r = el?.getBoundingClientRect();
  if (!fx || !r || !r.width) return null;
  const o = fx.getBoundingClientRect();
  return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
}
const mid = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** 把元素复制一份放进演出层；返回外层（走直线）和内层（起伏、旋转） */
function clone(el: Element, size: Box) {
  const outer = document.createElement("div"), inner = document.createElement("div");
  outer.className = "nm-fly";
  const c = el.cloneNode(true) as HTMLElement;
  c.style.setProperty("--w", size.w + "px");
  c.removeAttribute("data-testid");
  inner.append(c);
  outer.append(inner);
  Object.assign(outer.style, { width: size.w + "px", height: size.h + "px" });
  find(".nm-fx")?.append(outer);
  return { outer, inner };
}
const at = (from: Box, base: Box, k = 1) => `translate(${from.x + from.w / 2 - base.w / 2}px,${from.y + from.h / 2 - base.h / 2}px) scale(${(from.w / base.w) * k})`;

/** 出牌：手里那张翻成牌背，飞到自己头像上 */
export function tossToSeat(el: Element | null, to: Element | null, from?: DOMRect | null) {
  if (reduced() || !el || !to) return;
  const a = from ? (() => { const o = find(".nm-fx")!.getBoundingClientRect(); return { x: from.left - o.left, y: from.top - o.top, w: from.width, h: from.height }; })() : boxOf(el), b = boxOf(to);
  if (!a || !b) return;
  const { outer, inner } = clone(el, a);
  const back = document.createElement("span");
  back.className = "nm-back nm-fly-back";
  inner.append(back);
  cue("fly");
  inner.animate([{ transform: "perspective(700px) rotateY(0) scale(1)" }, { transform: "perspective(700px) translateY(-26px) rotateY(180deg) scale(1.08)", offset: 0.55 }, { transform: "perspective(700px) rotateY(180deg) scale(1)" }], { duration: 460, easing: "cubic-bezier(.3,.1,.3,1)", fill: "both" });
  const end = { x: b.x + b.w * 0.25, y: b.y, w: b.w * 0.5, h: b.h };
  outer.animate([{ transform: at(a, a) }, { transform: at(end, a), opacity: 1, offset: 0.9 }, { transform: at(end, a), opacity: 0 }], { duration: 460, easing: "cubic-bezier(.45,0,.35,1)", fill: "both" }).finished.then(() => {
    outer.remove();
    to.animate([{ transform: "scale(1)" }, { transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 260 });
  }, () => outer.remove());
}

const canvases = new WeakMap<HTMLCanvasElement, Particles>();
class Stopped extends Error {}

/** 一次演出：skip 后所有等待立刻结束，动画清掉 */
class Show {
  dead = false;
  private wake = new Set<() => void>();
  private live = new Set<Animation>();
  private bits: Particles | null;
  constructor(private k: number, private set: (d: Disp) => Promise<void>, private me: number) {
    const cv = find(".nm-bits") as HTMLCanvasElement | null;
    this.bits = cv ? (canvases.get(cv) ?? null) : null;
    if (cv && !this.bits) canvases.set(cv, (this.bits = new Particles(cv)));
  }
  stop() {
    this.dead = true;
    this.wake.forEach((f) => f());
    this.live.forEach((a) => a.cancel());
    this.bits?.stop();
    find(".nm-fx")?.querySelectorAll(".nm-fly, .nm-bull, .nm-stamp, .nm-float").forEach((e) => e.remove());
    find(".nm-dim")?.classList.remove("on");
  }
  private ms(x: number) { return x * this.k; }
  private async wait(x: number) {
    if (!this.dead) await new Promise<void>((ok) => {
      const f = () => { clearTimeout(t); this.wake.delete(f); ok(); };
      const t = window.setTimeout(f, this.ms(x));
      this.wake.add(f);
    });
    if (this.dead) throw new Stopped();
  }
  private async show(d: Disp) { await this.set(d); if (this.dead) throw new Stopped(); }
  private play(el: Element, frames: Keyframe[], ms: number, o: KeyframeAnimationOptions = {}) {
    const a = el.animate(frames, { duration: this.ms(ms), fill: "both", easing: "ease-out", ...o });
    this.live.add(a);
    a.finished.catch(() => {}).then(() => this.live.delete(a));
    return a;
  }
  /** 灯光移到某处；别处压暗 */
  private light(b: Box | null, hot = false) {
    const el = find(".nm-dim");
    if (!el || !b) return;
    const { x, y } = mid(b);
    el.classList.add("on");
    el.classList.toggle("hot", hot);
    el.style.transform = `translate(${x}px,${y}px)`;
  }
  /** 照着 like 的样子，从 from 飞到 to */
  private async fly(like: Element, from: Box, to: Box, ms: number, tilt = 5) {
    const { outer, inner } = clone(like, to);
    const lift = Math.min(70, 20 + Math.hypot(to.x - from.x, to.y - from.y) * 0.14);
    this.play(outer, [{ transform: at(from, to) }, { transform: at(to, to) }], ms, { easing: "cubic-bezier(.35,.05,.25,1)" });
    this.play(inner, [{ transform: "none" }, { transform: `translateY(${-lift}px) scale(1.16) rotate(${-tilt}deg)`, offset: 0.5 }, { transform: "none" }], ms, { easing: "ease-in-out" });
    try { await this.wait(ms); } finally { outer.remove(); }
  }
  /** 落桌：压一下、起一圈尘 */
  private land(el: Element | null, heavy = false) {
    const b = boxOf(el);
    if (!el || !b) return;
    cue(heavy ? "gate" : "land");
    this.play(el, [{ transform: "scale(1.09,.9)" }, { transform: "scale(.97,1.04)" }, { transform: "none" }], 210, { fill: "none" });
    const { x, y } = mid(b);
    this.bits?.burst("smoke", x, y + b.h * 0.42, { count: heavy ? 12 : 6, colors: ["#e8d3a4", "#cdb684"], speed: heavy ? 150 : 90, size: heavy ? 12 : 8, life: 460, width: b.w, spread: Math.PI });
    if (heavy) this.bits?.ring(x, y, b.w * 0.95, "#ff6a4a", 480);
  }
  /** 桌上的牌子：谁收了多少 */
  private stamp(row: Box, html: string, mine: boolean) {
    const s = document.createElement("div");
    s.className = "nm-stamp" + (mine ? " mine" : "");
    s.append(...html.split("|").map((t, i) => Object.assign(document.createElement(i ? "b" : "span"), { textContent: t })));
    const { x, y } = mid(row);
    Object.assign(s.style, { left: x + "px", top: y + "px" });
    find(".nm-fx")?.append(s);
    this.play(s, [
      { opacity: 0, transform: "translate(-50%,-50%) scale(1.9) rotate(-7deg)" }, { opacity: 1, transform: "translate(-50%,-50%) scale(.95) rotate(-3deg)", offset: 0.16 },
      { opacity: 1, transform: "translate(-50%,-50%) scale(1) rotate(-3deg)", offset: 0.24 }, { opacity: 1, transform: "translate(-50%,-50%) scale(1) rotate(-3deg)", offset: 0.84 }, { opacity: 0, transform: "translate(-50%,-80%) scale(1) rotate(-3deg)" },
    ], 1150).finished.then(() => s.remove(), () => s.remove());
  }

  /** 公牛从左边冲过这一排，把牌一张张顶飞，落到收牌人那里 */
  private async charge(d: Disp, e: Extract<NMEvent, { t: "TAKE" }>, v: NMView, name: (who: number) => string) {
    const line = find(`[data-testid="nm-row-${e.row}"]`), lane = boxOf(line), fx = find(".nm-fx");
    const target = v.coop ? find(e.who === BUFFALO ? "[data-buffalo]" : "[data-team]") : find(`[data-seat="${e.who}"] .nm-ava`);
    const goal = boxOf(target);
    const mine = e.who === this.me || (!!v.coop && e.who !== BUFFALO);
    const gone = e.cards.map((c) => find(`[data-testid="nm-row-${e.row}"] [data-card="${c}"]`)).filter((x): x is HTMLElement => !!x);
    const heads = sumHeads(e.cards);
    d.rush = e.row;
    await this.show(d);
    if (lane && fx) {
      this.light(lane, true);
      cue("charge");
      const H = Math.min(lane.h * 1.75, 210), W = H / 0.72, bull = document.createElement("div");
      bull.className = "nm-bull";
      Object.assign(bull.style, { width: W + "px", height: H + "px", top: lane.y + lane.h * 0.96 - H * 0.93 + "px" });
      bull.style.setProperty("--bw", W + "px");
      fx.append(bull);
      const x0 = Math.min(-W, lane.x - W * 1.4), x1 = lane.x + lane.w - W * 0.25, run = 980;
      this.play(bull, [{ transform: `translateX(${x0}px)`, opacity: 1 }, { transform: `translateX(${x1}px)`, opacity: 1, offset: 0.86 }, { transform: `translateX(${x1 + W * 0.7}px)`, opacity: 0 }], run, { easing: "linear" }).finished.then(() => bull.remove(), () => bull.remove());
      const speed = (x1 - x0) / (run * 0.86);
      const nose = (x: number) => Math.max(0, (x - x0 - W * 0.86) / speed);
      const rider = d.sixth?.row === e.row ? find(".nm-sixth") : null;
      if (rider) { // 第 6 张跳起来让公牛过去
        const b = boxOf(rider)!;
        this.play(rider, [{ transform: "none" }, { transform: "translateY(-46%) rotate(7deg) scale(1.08)", offset: 0.45 }, { transform: "none" }], 420, { delay: this.ms(Math.max(0, nose(b.x) - 110)), fill: "none" });
      }
      const hits = gone.map((el) => ({ el, b: boxOf(el)! })).filter((x) => x.b);
      let i = 0;
      for (const { el, b } of hits) {
        const when = nose(b.x + b.w * 0.3), k = i++;
        void this.wait(when).then(() => {
          el.style.visibility = "hidden";
          cue("sweep");
          const m = mid(b);
          this.bits?.burst("smoke", m.x, b.y + b.h, { count: 5, colors: ["#d9c08c", "#b99a63"], speed: 130, size: 11, life: 560, width: b.w });
          this.bits?.burst("confetti", m.x, m.y, { count: 5, colors: ["#f3c458", "#d99a2e", "#ffe6a0"], speed: 260, size: 5, life: 620 });
          const { outer, inner } = clone(el, b), end = goal ?? b;
          const up = { ...b, x: b.x + 26 + k * 6, y: b.y - lane.h * (0.75 + (k % 3) * 0.28) }, small = { x: end.x + end.w / 2 - b.w * 0.17, y: end.y + end.h / 2 - b.h * 0.17, w: b.w * 0.34, h: b.h * 0.34 };
          this.play(inner, [{ transform: "none" }, { transform: `rotate(${k % 2 ? 200 : -190}deg)`, offset: 0.45 }, { transform: `rotate(${k % 2 ? 372 : -368}deg)` }], 860);
          this.play(outer, [{ transform: at(b, b), easing: "cubic-bezier(.15,.7,.5,1)" }, { transform: at(up, b, 1.12), offset: 0.42, easing: "cubic-bezier(.55,0,.75,.6)" }, { transform: at(small, b), opacity: 1, offset: 0.97 }, { transform: at(small, b), opacity: 0 }], 860).finished.then(() => outer.remove(), () => outer.remove());
        }).catch(() => {});
      }
      await this.wait(430);
      this.stamp(lane, `${v.coop ? (e.who === BUFFALO ? "水牛" : "全队") : e.who === this.me ? "你" : name(e.who)}收走|${heads} 牛头`, mine);
      if (mine) { thump([30, 40, 60]); find(".nm-game")?.classList.add("shake"); setTimeout(() => find(".nm-game")?.classList.remove("shake"), 460); }
      await this.wait(NM_SHOW.charge - 430 - 260);
      if (target && goal) {
        cue("count");
        this.play(target, [{ transform: "scale(1)" }, { transform: "scale(1.24) rotate(-5deg)" }, { transform: "scale(1)" }], 340, { fill: "none" });
        const f = document.createElement("b");
        f.className = "nm-float";
        f.append(document.createElement("i"), "+" + heads);
        Object.assign(f.style, { left: goal.x + goal.w / 2 + "px", top: Math.max(goal.y, 34) + "px" });
        fx.append(f);
        setTimeout(() => f.remove(), 1250);
      }
    }
    const r = d.rows[e.row];
    if (r) { r.cards = r.cards.filter((c) => !e.cards.includes(c)); delete r.take7; }
    if (v.coop) { if (e.who === BUFFALO) d.pileCount += e.cards.length; else d.teamHeads += heads; }
    else if (d.heads[e.who] !== undefined) d.heads[e.who] += heads;
    d.rush = null;
    await this.show(d);
    await this.wait(260);
    this.light(lane);
  }

  async run(d: Disp, evs: NMEvent[], v: NMView, name: (who: number) => string) {
    for (const [i, e] of evs.entries()) {
      if (e.t === "REVEAL") {
        d.queue = structuredClone(e.plays);
        d.cells = structuredClone(e.plays);
        d.open = 0;
        await this.show(d);
        // 每个人扣着的牌从座位飞上来
        e.plays.forEach((p, k) => {
          const el = find(`[data-q="${p.card}"] .nm-flipcard`), from = boxOf(p.who === BUFFALO ? find("[data-buffalo]") : find(`[data-seat="${p.who}"] .nm-ava`)), to = boxOf(el);
          if (!el || !from || !to) return;
          this.play(el, [{ transform: `translate(${mid(from).x - mid(to).x}px,${mid(from).y - mid(to).y}px) scale(${Math.min(1, from.w / to.w) * 0.6}) rotate(-14deg)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: "none", opacity: 1 }], 400, { delay: this.ms(k * 30), easing: "cubic-bezier(.25,.8,.3,1.05)", fill: "backwards" });
        });
        cue("fly");
        await this.wait(440 + e.plays.length * 30);
        for (let k = 1; k <= e.plays.length; k++) {
          d.open = k;
          await this.show(d);
          cue("flip", k - 1);
          await this.wait(NM_SHOW.revealEach - 30);
        }
        await this.wait(NM_SHOW.reveal - 440);
      } else if (e.t === "PLACE") {
        const six = d.sixth?.card === e.card;
        const src = six ? find(".nm-sixth .nm-card") : find(`[data-q="${e.card}"] .nm-card`) ?? find(`.nm-rows [data-card="${e.card}"]`);
        const from = boxOf(src), like = src?.cloneNode(true) as Element | undefined;
        if (!six) {
          const lane = boxOf(find(`[data-testid="nm-row-${e.row}"]`));
          this.light(lane);
          cue("lift");
          if (src) this.play(src, [{ transform: "none" }, { transform: "translateY(-10px) scale(1.08)" }], 110);
          await this.wait(110);
        }
        d.queue = d.queue.filter((p) => p.card !== e.card);
        if (six) d.sixth = null;
        d.rows.forEach((r) => { r.cards = r.cards.filter((c) => c !== e.card); });
        d.rows[e.row]?.cards.splice(Math.min(e.index, d.rows[e.row]!.cards.length), 0, e.card);
        d.hidden = e.card;
        await this.show(d);
        const el = find(`.nm-rows [data-card="${e.card}"]`), to = boxOf(el);
        if (from && to && like) { cue("fly"); await this.fly(like, from, to, 360); }
        d.hidden = null;
        await this.show(d);
        this.land(find(`.nm-rows [data-card="${e.card}"]`)?.parentElement ?? null);
        await this.wait(NM_SHOW.place - 470);
      } else if (e.t === "TAKE") {
        const place = e.why === "full" ? evs.slice(i + 1).find((x) => x.t === "PLACE" && x.row === e.row && x.who === e.who) : undefined;
        if (place?.t === "PLACE") {
          // 先落进第 6 格，再出事
          const src = find(`[data-q="${place.card}"] .nm-card`), from = boxOf(src), like = src?.cloneNode(true) as Element | undefined;
          this.light(boxOf(find(`[data-testid="nm-row-${e.row}"]`)));
          d.queue = d.queue.filter((p) => p.card !== place.card);
          d.sixth = { row: e.row, card: place.card };
          d.hidden = place.card;
          await this.show(d);
          const to = boxOf(find(".nm-sixth"));
          if (from && to && like) { cue("fly"); await this.fly(like, from, to, 400); }
          d.hidden = null;
          await this.show(d);
          this.land(find(".nm-sixth"), true);
          await this.wait(NM_SHOW.sixth - 400);
        }
        await this.charge(d, e, v, name);
      } else if (e.t === "MARK") {
        const old = find(`[data-mark="${e.kind}"]`), from = boxOf(old), like = old?.cloneNode(true) as Element | undefined;
        const last = d.rows[e.row]?.cards.at(-1) ?? 0;
        if (e.kind === "oddeven" && d.marks.oddeven) d.marks.oddeven = { row: e.row, even: last % 2 === 0 };
        if (e.kind === "mountain" && d.marks.mountain) d.marks.mountain = { ...d.marks.mountain, row: e.row };
        if (e.kind === "cow" && d.marks.cow) d.marks.cow = { row: e.row };
        await this.show(d);
        const el = find(`[data-mark="${e.kind}"]`), to = boxOf(el);
        cue("mark");
        if (el && from && to && like) {
          el.style.visibility = "hidden";
          try { await this.fly(like, from, to, 340, 12); } finally { el.style.visibility = ""; }
          await this.wait(NM_SHOW.mark - 340);
        } else await this.wait(NM_SHOW.mark);
      } else if (e.t === "SPECIAL") {
        cue("mark");
        await this.wait(NM_SHOW.special);
      }
    }
    find(".nm-dim")?.classList.remove("on");
    await this.wait(NM_SHOW.tail);
  }
}

function start(p: NMView): Disp {
  const q = structuredClone([...(p.pending ? [p.pending] : []), ...p.queue]);
  return {
    rows: structuredClone(p.rows), marks: structuredClone(p.marks), queue: q, cells: structuredClone(q), open: q.length,
    heads: p.players.map((x) => x.heads), teamHeads: p.coop?.teamHeads ?? 0, pileCount: p.coop?.pileCount ?? 0,
    sixth: null, rush: null, hidden: null,
  };
}
const STAGED = new Set(["REVEAL", "PLACE", "TAKE", "MARK", "SPECIAL"]);
/** 落后超过这么多批就直接看结果 */
const MAX_LAG = 3;

/**
 * 返回演出中的显示状态（null 表示直接显示服务器视图）。几批事件排队依次演，后来的更新不打断正在演的。
 * from 是这批演出开始前的视图。skip() 立即跳到最新结果。
 */
export function useStage(v: NMView, match: number, onStart: (e: NMEvent[]) => void) {
  const [disp, setDisp] = useState<Disp | null>(null);
  const [from, setFrom] = useState<NMView | null>(null);
  const prev = useRef<{ v: NMView; match: number } | null>(null);
  const jobs = useRef<{ from: NMView; v: NMView }[]>([]);
  const show = useRef<Show | null>(null);
  const painted = useRef<(() => void) | null>(null);
  const began = useRef(onStart);
  began.current = onStart;
  useLayoutEffect(() => { const f = painted.current; painted.current = null; f?.(); }, [disp]);

  const end = () => { show.current?.stop(); show.current = null; jobs.current = []; painted.current?.(); painted.current = null; setDisp(null); setFrom(null); };
  const loop = async () => {
    while (jobs.current.length) {
      const job = jobs.current[0]!, n = job.v.players.length;
      const s = new Show(nmPace(n) * (jobs.current.length > 1 ? 0.6 : 1), (d) => new Promise<void>((ok) => {
        if (s.dead) return ok();
        painted.current = ok;
        setDisp({ ...d, rows: d.rows.map((r) => ({ ...r, cards: [...r.cards] })), queue: [...d.queue], heads: [...d.heads], marks: { ...d.marks } });
      }), job.v.me);
      show.current = s;
      const evs = job.v.events.filter((e) => STAGED.has(e.t));
      setFrom(job.from);
      began.current(evs);
      try { await s.run(start(job.from), evs, job.v, (w) => job.v.players[w]?.name ?? ""); }
      catch (e) { if (!(e instanceof Stopped)) console.warn("牛头王演出中断", e); }
      if (s.dead) return;
      s.dead = true; // 尾巴（飘字、飞进头像的牌）让它自己放完
      jobs.current.shift();
    }
    show.current = null;
    setDisp(null);
    setFrom(null);
  };

  // 用 layout effect：新视图画上屏之前就换成演出画面，不会先闪一下结果
  useLayoutEffect(() => {
    const p = prev.current;
    prev.current = { v, match };
    if (!p || (p.v.eventNo === v.eventNo && p.match === match)) return;
    if (p.match !== match || v.eventNo !== p.v.eventNo + 1 || reduced() || document.visibilityState !== "visible") { end(); return; }
    if (!v.events.some((e) => STAGED.has(e.t))) return;
    jobs.current.push({ from: p.v, v });
    if (jobs.current.length > MAX_LAG) { end(); return; }
    if (!show.current) { setDisp(start(p.v)); setFrom(p.v); void loop(); }
  }, [v.eventNo, match]);
  useEffect(() => () => { show.current?.stop(); show.current = null; jobs.current = []; }, []);
  return { disp, from, skip: end };
}
