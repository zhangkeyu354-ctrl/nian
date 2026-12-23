import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { setSoundOn, soundOn } from "../drawing/feel.ts";
import { toast, useTurnAlert } from "../feel/index.ts";
import {
  callState, canPlay, CAT_NAME, cardName, laneOf, needUps, tableTotal, upsIn, whyNot, wineTotal,
  type Card, type Cat, type LCEvent,
} from "../../../../packages/la-cuenta/src/index.ts";
import { LC_EMOTES, type LCClientCommand, type LCRoomSnapshot } from "../../../../packages/shared/src/lc-protocol.ts";
import { BillScene } from "./BillScene.tsx";
import { CardFace, euro, signed, Strip } from "./cards.tsx";
import { Bust, facesOf, SHOPS, shopOf, type Mood } from "./Faces.tsx";
import * as fx from "./fx.ts";
import type { Net } from "./LaCuenta.tsx";
import { billLines, eventText } from "./model.ts";
import { Results } from "./Results.tsx";
import { EFFECT, Guide, GUIDE_STEPS, RulesSheet } from "./Rules.tsx";
import { lcSound } from "./sfx.ts";
import { Sheet } from "./Sheet.tsx";

type Body = LCClientCommand extends infer C ? (C extends unknown ? Omit<C, "version"> : never) : never;
type Box = { left: number; top: number; width: number; height: number };
interface Flight { key: number; card: Card; x: number; from: Box; to: Box; id: number; flip: boolean }
interface Moment { key: number; card: Card; x: number; title: string; sub: string; kind: Card["k"]; seat: number }
interface Float { key: number; text: string; off: boolean; from: Box; to: Box }
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const boxOf = (el: Element | null | undefined): Box | null => { if (!el) return null; const { left, top, width, height } = el.getBoundingClientRect(); return width ? { left, top, width, height } : null; };
const LANES = [...CAT_NAME, "红酒"] as const;
const ORDER: Card["k"][] = ["dish", "wine", "burnt", "upgrade", "reverse", "wc", "coffee", "cake", "half", "split", "tip"];

/** 数字滚到新的值，不是一下子跳过去 */
export function useRoll(value: number, delay = 0, ms = 420): number {
  const [shown, setShown] = useState(value);
  const cur = useRef(value);
  useEffect(() => {
    const from = cur.current;
    if (from === value) return;
    if (reduced()) { cur.current = value; setShown(value); return; }
    let raf = 0;
    const t0 = performance.now() + delay;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      cur.current = Math.round(from + (value - from) * (1 - (1 - k) ** 3));
      setShown(cur.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}
export function Money({ value, delay }: { value: number; delay?: number }) { return <>{useRoll(value, delay)}</>; }

function Total({ value }: { value: number }) { return <>{euro(useRoll(value, FLY + 260))}</>; }

/** 出牌飞多久；落桌的声音和特效都按它对齐 */
const FLY = 440;
const ease = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
/** 牌先抬起来、沿弧线飞、最后往下一拍。别人的牌飞出来是背面，半路翻开 */
function FlyCard({ f, onDone }: { f: Flight; onDone: (f: Flight) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { from, to, flip } = f, el = ref.current!;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const s0 = Math.max(0.35, Math.min(1.1, from.width / to.width)), tilt = Math.max(-16, Math.min(16, -dx / 11)) || 5;
    const frames = Array.from({ length: 19 }, (_, i) => {
      const k = i / 18, e = ease(k), lift = Math.sin(k * Math.PI);
      const s = s0 + (1 - s0) * e + lift * 0.2, turn = flip ? 180 * (1 - Math.min(1, k / 0.72)) : lift * -14;
      return { transform: `perspective(900px) translate(${dx * (1 - e)}px,${dy * (1 - e) - lift * 34}px) rotate(${tilt * lift}deg) rotateY(${turn}deg) scale(${s})` };
    });
    const a = el.animate(frames, { duration: FLY, fill: "both" });
    el.querySelector(".lc-fly-shadow")?.animate([{ opacity: 0.2, transform: "translateY(4px)" }, { opacity: 0.55, transform: "translateY(26px) scale(.94)", offset: 0.55 }, { opacity: 0.3, transform: "translateY(3px)" }], { duration: FLY, fill: "both" });
    let done = false;
    const end = () => { if (!done) { done = true; onDone(f); } };
    a.onfinish = end;
    // 切到后台时动画会停，别让牌一直藏着
    const t = setTimeout(end, FLY + 340);
    return () => { clearTimeout(t); a.cancel(); };
  }, []);
  return <div ref={ref} className="lc-fly" style={f.to}><i className="lc-fly-shadow" /><CardFace card={f.card} x={f.x} />{f.flip && <i className="lc-fly-back" />}</div>;
}

/** 「+40」从那摞菜飞进账单，账单收到才开始涨 */
const FLOAT = 420;
function FloatSum({ f, onDone }: { f: Float; onDone: (key: number) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const { from, to } = f, dx = to.left + to.width * 0.68 - from.left - from.width / 2, dy = to.top + to.height * 0.45 - from.top - from.height * 0.35;
    const a = ref.current!.animate([
      { transform: "translate(-50%,-50%) scale(.3)", opacity: 0 },
      { transform: "translate(-50%,calc(-50% - 10px)) scale(1.25)", opacity: 1, offset: 0.32, easing: "cubic-bezier(.5,0,.8,.5)" },
      { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.75)`, opacity: 0.9 },
    ], { duration: FLOAT, fill: "both" });
    const end = () => onDone(f.key), t = setTimeout(end, FLOAT + 300);
    a.onfinish = end;
    return () => { clearTimeout(t); a.cancel(); };
  }, []);
  return <span ref={ref} className={"lc-float" + (f.off ? " off" : "")} aria-hidden="true" style={{ left: f.from.left + f.from.width / 2, top: f.from.top + f.from.height * 0.35 }}>{f.text}</span>;
}

/** 特殊牌打出来的那一下：全场都能看清是什么、有什么用 */
function momentOf(e: Extract<LCEvent, { t: "play" }>, who: string): Omit<Moment, "key"> | null {
  const c = e.card, base = { card: c, x: e.x, kind: c.k, seat: e.seat };
  if (c.k === "dish") return e.x > 1 ? { ...base, kind: "upgrade", title: `${cardName(c)}升级了`, sub: `这道菜变成 ${e.amount}` } : null;
  if (c.k === "wine") return null;
  if (c.k === "burnt") return { ...base, title: `${CAT_NAME[e.cat!]}烧焦了`, sub: `这顿不能再点${CAT_NAME[e.cat!]}${e.amount ? `，账单 ${signed(e.amount)}` : ""}` };
  const text = {
    reverse: ["反方向出牌", "这顿都按新方向来"], wc: [`${who}去厕所了`, `下次轮到之前，谁也不能找${who}付钱`],
    coffee: ["上咖啡了", "接下来只能出咖啡或上厕所"], cake: [`${who}今天过生日`, "这顿可以不出牌，也不用付钱"],
  }[c.k as "wc"];
  return text ? { ...base, title: text[0], sub: text[1] } : null;
}
const SOUND: Partial<Record<Card["k"], Parameters<typeof lcSound>[0]>> = { burnt: "burn", upgrade: "lid", reverse: "slide", wc: "door", coffee: "coffee", cake: "candle" };

export function Table({ net, snap, party, host }: { net: Net; snap: LCRoomSnapshot; party: boolean; host: boolean }) {
  const v = snap.view!, n = v.players.length;
  const me = snap.seats.indexOf(snap.mySeat ?? "");
  const name = useCallback((i: number) => (i === me ? "你" : v.players[i]?.name ?? "？"), [me, snap.match]);
  const mine = v.players[me];
  const myTurn = v.phase === "TURN" && v.turn === me;
  const faces = facesOf(snap);
  const order = Array.from({ length: n }, (_, k) => (me + k) % n);
  const root = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [ups, setUps] = useState(0);
  const [cat, setCat] = useState<Cat | null>(null);
  const [armed, setArmed] = useState(false);
  const [drop, setDrop] = useState<Set<number>>(new Set());
  const [sorting, setSorting] = useState(false);
  const [panel, setPanel] = useState<"rules" | "log" | "menu" | "emote" | null>(null);
  const [afk, setAfk] = useState<number | null>(null);
  const [sound, setSound] = useState(soundOn());
  const [guide, setGuide] = useState(() => { try { return localStorage.getItem("lc-guide") ? -1 : 0; } catch { return -1; } });
  const endGuide = () => { setGuide(-1); try { localStorage.setItem("lc-guide", "1"); } catch { /* 隐私模式：下次再提示 */ } };

  // 等人页可能滚到了下面，牌桌从头显示
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);

  /* ---- 演出：读公开记录里的新事件 ---- */
  const [flights, setFlights] = useState<Flight[]>([]);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [landed, setLanded] = useState<number | null>(null);
  const [moment, setMoment] = useState<Moment | null>(null);
  const [floats, setFloats] = useState<Float[]>([]);
  const [react, setReact] = useState<{ seat: number; mood: Mood; key: number } | null>(null);
  const blind = useRef(v.total === null);
  blind.current = v.total === null;
  const seen = useRef(v.log.at(-1)?.seq ?? 0);
  const mountSeq = useRef(seen.current);
  const tapBox = useRef<{ id: number; box: Box } | null>(null);
  const later = useRef(new Set<ReturnType<typeof setTimeout>>());
  const after = (ms: number, f: () => void) => { const t = setTimeout(() => { later.current.delete(t); f(); }, ms); later.current.add(t); };
  useEffect(() => () => later.current.forEach(clearTimeout), []);
  const dirNow = useRef(v.dir);
  dirNow.current = v.dir;
  const phase = useRef(v.phase);
  phase.current = v.phase;
  const queue = useRef<Moment[]>([]);
  const nextMoment = useCallback(() => { setMoment(queue.current.shift() ?? null); }, []);
  const lastSeq = v.log.at(-1)?.seq ?? 0;
  useLayoutEffect(() => {
    const fresh = v.log.filter((e) => e.seq > seen.current);
    if (!fresh.length) return;
    seen.current = lastSeq;
    // 断线回来一次补很多步：直接显示结果，不逐个重演
    if (fresh.filter((e) => e.t === "play").length > 3) return;
    const still = reduced();
    for (const e of fresh) {
      if (e.t !== "play") continue;
      const lane = e.cat ?? (e.card.k === "wine" ? 3 : null);
      const to = lane === null ? null : boxOf(root.current?.querySelector(`[data-lane="${lane}"] .lc-top-card`));
      const from = e.seat === me && tapBox.current?.id === e.card.id ? tapBox.current.box : boxOf(root.current?.querySelector(e.seat === me ? ".lc-hand" : `[data-seat="${e.seat}"] .lc-av`));
      if (to && from && !still) {
        setHidden((h) => new Set(h).add(e.card.id));
        setFlights((f) => [...f, { key: e.seq, id: e.card.id, card: e.card, x: e.x, from, to, flip: e.seat !== me }]);
      }
      const m = momentOf(e, name(e.seat));
      const wait = to && !still ? FLY - 30 : 0;
      if (!still) after(wait, () => playFx(e, to));
      if (e.amount && !blind.current && !still) after(wait + 20, () => {
        const a = to ?? boxOf(root.current?.querySelector(`[data-seat="${e.seat}"] .lc-av`)), b = boxOf(root.current?.querySelector(".lc-slip"));
        if (a && b && phase.current === "TURN") setFloats((l) => [...l, { key: e.seq, text: (e.amount > 0 ? "+" : "") + signed(e.amount), off: e.amount < 0, from: a, to: b }]);
      });
      if (e.card.k !== "dish" && e.card.k !== "wine" || e.x > 1) after(wait, () => setReact({ seat: e.seat, mood: "happy", key: e.seq }));
      if (!m) after(wait, () => lcSound(e.card.k === "wine" ? "pour" : "plate"));
      else after(wait, () => {
        const item = { ...m, key: e.seq };
        lcSound(SOUND[m.kind] ?? "slide");
        // 烧焦了：先让火苗在那一摞上窜完，再出横幅，不然横幅正好盖住火
        after(m.kind === "burnt" && !still ? 760 : 0, () => {
          if (phase.current !== "TURN") return;
          setMoment((cur) => { if (cur) { queue.current.push(item); return cur; } return item; });
        });
      });
      if (e.seat === me) tapBox.current = null;
    }
  }, [lastSeq]);
  /** 牌落桌那一下的粒子特效 */
  const playFx = (e: Extract<LCEvent, { t: "play" }>, to: Box | null) => {
    const seat = boxOf(root.current?.querySelector(`[data-seat="${e.seat}"] .lc-av`)), k = e.card.k;
    if (to) fx.land(to, ["121,171,72", "233,140,40", "92,116,224", "150,18,48"][e.cat ?? 3]);
    if (k === "wine" && to) fx.splash(to);
    else if (k === "burnt" && to) fx.fire(to);
    else if (k === "reverse") { const row = boxOf(root.current?.querySelector(".lc-people")); if (row) fx.comet(row, dirNow.current); }
    else if (k === "wc" && seat) fx.puff(seat, 14);
    else if (k === "cake" && seat) fx.confetti(seat, 26, 0.7);
    if (e.x > 1 && to) fx.sparkle(to, 26);
    if (k === "burnt" || e.x > 1 || e.amount >= 80) root.current?.querySelector(".lc-lanes")?.animate([{ transform: "none" }, { transform: "translateY(5px)" }, { transform: "translateY(-3px) rotate(.25deg)" }, { transform: "translateY(1.5px) rotate(-.15deg)" }, { transform: "none" }], { duration: 300, easing: "ease-out" });
  };
  useEffect(() => { if (!react) return; const t = setTimeout(() => setReact(null), 1700); return () => clearTimeout(t); }, [react]);
  useEffect(() => {
    if (!moment) return;
    const t = setTimeout(() => {
      const b = boxOf(root.current?.querySelector(".lc-moment-card"));
      if (!b) return;
      if (moment.kind === "coffee") fx.steam(b, 480);
      else if (moment.kind === "cake") fx.confetti(b, 46);
      else if (moment.kind === "upgrade") fx.sparkle(b, 26);
    }, moment.kind === "upgrade" ? 460 : 240);
    return () => clearTimeout(t);
  }, [moment]);
  // 开始结账就收起还没播完的横幅，别压在小票上
  useEffect(() => { if (v.phase !== "TURN") { queue.current = []; setMoment(null); } }, [v.phase]);
  useEffect(() => { if (!moment) return; const t = setTimeout(nextMoment, 1400); return () => clearTimeout(t); }, [moment]);
  const landedDone = (f: Flight) => {
    setFlights((l) => l.filter((x) => x.key !== f.key));
    setHidden((h) => { const s = new Set(h); s.delete(f.id); return s; });
    setLanded(f.id);
  };

  /* ---- 轮次、选牌 ---- */
  useTurnAlert(myTurn, { sound: false });
  useEffect(() => { if (myTurn) lcSound("turn"); }, [myTurn]);
  const hand = useMemo(() => [...v.hand].sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k) || (a.c ?? 0) - (b.c ?? 0) || (a.p ?? 0) - (b.p ?? 0)), [v.hand]);
  const old = useRef<Set<number> | null>(null);
  const dealt = useMemo(() => {
    const now = new Set(v.hand.map((c) => c.id)), prev = old.current;
    old.current = now;
    return prev ? new Set([...now].filter((id) => !prev.has(id))) : now;
  }, [v.hand.map((c) => c.id).join()]);
  // 手牌少了一张，其余的滑过去补位；新牌从桌子中间发过来
  const spots = useRef(new Map<string, { x: number; y: number; w: number }>());
  useLayoutEffect(() => {
    const box = root.current?.querySelector<HTMLElement>(".lc-hand");
    if (!box) return;
    const next = new Map<string, { x: number; y: number; w: number }>(), base = box.getBoundingClientRect(), table = boxOf(root.current?.querySelector(".lc-lanes"));
    const cards = [...box.querySelectorAll<HTMLElement>(".lc-card")], at = cards.map((el) => ({ x: el.offsetLeft - box.offsetLeft, y: el.offsetTop - box.offsetTop, w: el.offsetWidth }));
    let fresh = 0;
    cards.forEach((el, i) => {
      const id = el.dataset.card!, p = at[i], was = spots.current.get(id);
      next.set(id, p);
      if (!was) {
        if (table && !reduced()) {
          const dx = table.left + table.width / 2 - base.left - p.x - p.w / 2, dy = table.top + table.height / 2 - base.top - p.y - el.offsetHeight / 2;
          const at = Array.from({ length: 21 }, (_, j) => { const k = j / 20; return { k, e: 1 - (1 - k) ** 3 }; }), time = { duration: 560, delay: fresh++ * 55, fill: "backwards" as const };
          // 还在半空的牌不挡手指
          el.style.pointerEvents = "none";
          const fly = el.animate(at.map(({ k, e }) => ({ opacity: Math.min(1, k * 9), transform: `perspective(700px) translate(${dx * (1 - e)}px,${dy * (1 - e) - Math.sin(k * Math.PI) * 16}px) rotate(${-24 * (1 - e)}deg) rotateY(${180 * (1 - Math.min(1, e * 1.08))}deg) scale(${0.6 + 0.4 * e + Math.sin(k * Math.PI) * 0.08})` })), time);
          // 按动画自己的进度放开：手机卡一下时，牌还没到位就不能先接管点击
          const free = () => { if (fly.playState === "running" && Number(fly.currentTime ?? 0) < time.delay + 420) setTimeout(free, 50); else el.style.pointerEvents = ""; };
          setTimeout(free, time.delay + 420);
          el.animate(at.map(({ e }) => ({ opacity: e * 1.08 < 0.5 ? 1 : 0 })), { ...time, pseudoElement: "::before" });
        }
      } else if (!reduced() && (Math.abs(was.x - p.x) > 1 || Math.abs(was.y - p.y) > 1)) {
        el.animate([{ transform: `translate(${was.x - p.x + (was.w - p.w) / 2}px,${was.y - p.y}px) scale(${was.w / p.w})` }, { transform: "none" }], { duration: 380, delay: 60, fill: "backwards", easing: "cubic-bezier(.22,1,.36,1)" });
      }
    });
    spots.current = next;
  }, [hand.map((c) => c.id).join()]);
  // 轮到谁，金框就滑到谁那里
  const [mark, setMark] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const put = () => { const el = root.current?.querySelector<HTMLElement>(`[data-seat="${v.turn}"]`); if (el) setMark((m) => (m && m.x === el.offsetLeft && m.w === el.offsetWidth ? m : { x: el.offsetLeft, w: el.offsetWidth })); };
    put();
    window.addEventListener("resize", put);
    return () => window.removeEventListener("resize", put);
  }, [v.turn, n]);
  useEffect(() => { if (sel !== null && !v.hand.some((c) => c.id === sel)) { setSel(null); setUps(0); setCat(null); } }, [v.hand]);
  const cleaning = v.phase === "CLEANUP" && v.bill?.payer === me && v.bill.reward;
  useEffect(() => { if (v.phase !== "CLEANUP") { setSorting(false); setDrop(new Set()); } if (v.phase !== "TURN") { setSel(null); setUps(0); } }, [v.phase]);
  const total = v.total ?? null;
  useEffect(() => { setArmed(false); }, [total, v.table.count, v.phase]);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3500); return () => clearTimeout(t); }, [armed]);

  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const cardEl = (id: number) => root.current?.querySelector<HTMLElement>(`[data-card="${id}"]`);
  const send = useCallback(async (c: Body) => {
    if (locked.current) return false;
    locked.current = true; setBusy(true);
    let err: string | null = "网络不稳，请再点一次";
    try { err = await net.send({ ...c, version: snap.version } as LCClientCommand); } finally { locked.current = false; setBusy(false); }
    if (err) { toast(err, "warn", 2200); lcSound("nope"); }
    return !err;
  }, [net, snap.version]);

  const card = sel === null ? null : v.hand.find((c) => c.id === sel) ?? null;
  const upCards = upsIn(v.hand);
  const reason = card ? whyNot(v.table, card, upCards) : "";
  /** 原价不够、翻倍才够的菜，自动配上最少的升级牌；ups 是玩家自己点的张数 */
  const need = card && !reason ? needUps(v.table, card) : 0, lift = Math.max(ups, need);
  const canUp = !!card && !reason && upCards > 0 && (card.k === "dish" || (card.k === "burnt" && card.p !== 0));
  const openCats = ([0, 1, 2] as Cat[]).filter((i) => !v.table.locked[i]);
  const pickedCat = card?.k === "burnt" ? cat ?? (openCats.length === 1 ? openCats[0] : null) : null;
  const target = !card || reason ? null : card.k === "dish" ? card.c! : card.k === "wine" ? 3 : card.k === "burnt" ? pickedCat : null;
  const how = callState(v, me, v.hand);
  const raw = v.total === null ? null : tableTotal(v.table);
  const add = !card || reason ? 0 : card.k === "wine" ? wineTotal(v.table.bottles + 1) - wineTotal(v.table.bottles) : card.k === "cake" ? 40 : (card.p ?? 0) * 2 ** lift;
  const ready = myTurn && !!card && !reason && !(card.k === "burnt" && pickedCat === null) && !busy;

  /** 出不了的牌摇摇头 */
  const shake = (id: number) => {
    lcSound("nope");
    if (!reduced()) cardEl(id)?.animate([0, -7, 6, -4, 2, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 320, easing: "ease-out" });
  };
  const choose = (c: Card) => {
    // 刚拖完手指抬起来也会算一次点击，不理它
    if (performance.now() - swallow.current < 350) return;
    if (cleaning && sorting) { lcSound("pick"); return setDrop((d) => { const s = new Set(d); if (!s.delete(c.id)) s.add(c.id); return s; }); }
    // 已经选好菜再点升级牌，就是给它加升级
    if (c.k === "upgrade" && canUp && myTurn) return addUp();
    if (sel !== c.id && v.phase === "TURN" && whyNot(v.table, c, upCards)) shake(c.id); else lcSound("pick");
    setSel((s) => (s === c.id ? null : c.id)); setUps(0); setCat(null); setArmed(false);
  };
  const addUp = () => { lcSound("pick"); setUps(lift < upCards ? lift + 1 : 0); };
  const playCard = (c: Card, u: number, k: Cat | null) => {
    const box = boxOf(cardEl(c.id));
    if (box) tapBox.current = { id: c.id, box };
    lcSound("whoosh");
    return send({ type: "PLAY", id: c.id, ...(u ? { ups: u } : {}), ...(c.k === "burnt" ? { cat: k! } : {}) });
  };
  const playNow = () => { if (ready && card) void playCard(card, lift, pickedCat); };

  /* ---- 拖牌上桌：手指按住牌往上拖，松手就出 ---- */
  const drag = useRef<{ card: Card; el: HTMLElement; x: number; y: number; top: number; left: number; on: boolean; over: boolean; cat: Cat | null; ups: number } | null>(null);
  const swallow = useRef(-1000);
  const [dragging, setDragging] = useState<"" | "drag" | "over">("");
  const settleDrag = () => {
    const d = drag.current;
    drag.current = null; setDragging("");
    if (d?.on) { d.el.style.transition = ""; d.el.style.transform = ""; d.el.classList.remove("held"); }
  };
  const dragDown = (c: Card, e: React.PointerEvent<HTMLElement>) => {
    if (e.button || !e.isPrimary || locked.current || v.phase !== "TURN") return;
    drag.current = { card: c, el: e.currentTarget, x: e.clientX, y: e.clientY, top: root.current!.querySelector(".lc-hand")!.getBoundingClientRect().top, left: root.current!.querySelector(".lc-tray")!.getBoundingClientRect().left, on: false, over: false, cat: null, ups: sel === c.id ? ups : 0 };
  };
  const dragMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.hypot(dx, dy) < 9) return;
      d.on = true;
      d.el.setPointerCapture(e.pointerId);
      d.el.classList.add("held");
      d.el.style.transition = "none";
      if (sel !== d.card.id) { setSel(d.card.id); setUps(0); }
      setCat(null); setArmed(false); setDragging("drag"); lcSound("pick");
    }
    d.el.style.transform = `translate(${dx}px,${dy - 14}px) rotate(${Math.max(-10, Math.min(10, dx / 14))}deg) scale(1.14)`;
    const over = e.clientY < d.top - 14 || e.clientX < d.left - 6; // 横屏时桌子在左边
    if (over !== d.over) { d.over = over; setDragging(over ? "over" : "drag"); }
    if (d.card.k === "burnt") {
      const l = over ? [...root.current!.querySelectorAll<HTMLElement>(".lc-lane")].findIndex((el) => { const r = el.getBoundingClientRect(); return e.clientX >= r.left - 4 && e.clientX <= r.right + 4; }) : -1;
      const k = l >= 0 && l < 3 && !v.table.locked[l] ? (l as Cat) : null;
      if (k !== d.cat) { d.cat = k; setCat(k); }
    }
  };
  const dragUp = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d?.on || e.type === "pointercancel") return settleDrag();
    swallow.current = performance.now();
    const why = whyNot(v.table, d.card, upCards), k = d.card.k === "burnt" ? d.cat ?? (openCats.length === 1 ? openCats[0] : null) : null;
    if (!d.over) return settleDrag();
    if (!myTurn || why || (d.card.k === "burnt" && k === null)) {
      settleDrag();
      if (!myTurn) toast("还没轮到你，先替你选好了", "warn", 1500);
      else if (!why) toast("拖到要停售的那一类上", "warn", 1800);
      return shake(d.card.id);
    }
    // 牌留在松手的地方，等服务器点头再从这里飞过去；没成就弹回手里
    setDragging("");
    drag.current = null;
    void playCard(d.card, Math.max(d.ups, needUps(v.table, d.card)), k).then((ok) => { if (!ok) { d.el.style.transition = ""; d.el.style.transform = ""; } d.el.classList.remove("held"); });
  };
  useEffect(() => { if (drag.current && !v.hand.some((c) => c.id === drag.current!.card.id)) settleDrag(); }, [v.hand]);
  const callNow = () => {
    if (how === "no" || busy) return;
    if (!armed) { lcSound("pick"); return setArmed(true); }
    setArmed(false);
    void send({ type: "CALL", ...(total === null ? {} : { seen: total }) });
  };
  const tapLane = (l: number) => {
    if (card?.k === "burnt" && !reason && l < 3 && !v.table.locked[l]) { if (pickedCat === l && cat !== null) playNow(); else { lcSound("pick"); setCat(l as Cat); } }
    else if (target === l) playNow();
  };

  // 桌上的牌刚够人数（或轮到自己、能主动买）：提醒一声
  const could = useRef(how);
  useEffect(() => {
    if (how === "grab" && could.current === "no") { lcSound("ready"); const b = boxOf(root.current?.querySelector('[data-testid="lc-call"]')); if (b) fx.sparkle({ ...b, left: b.left + b.width / 4, width: b.width / 2 }, 12); }
    could.current = how;
  }, [how]);
  /** 账单越贵越烫 */
  const heat = raw === null ? 0 : raw >= 320 ? 3 : raw >= 200 ? 2 : raw >= 110 ? 1 : 0;
  const moodOf = (i: number): Mood => {
    const p = v.players[i];
    return p.money <= 0 ? "broke" : react?.seat === i ? react.mood : p.birthday || p.wc ? "happy" : heat === 3 && v.turn === i ? "shock" : p.money <= 300 || (heat > 0 && v.turn === i) ? "worry" : "calm";
  };

  /* ---- 倒计时 ---- */
  const [now, setNow] = useState(net.now());
  useEffect(() => { const t = setInterval(() => setNow(net.now()), 500); return () => clearInterval(t); }, []);
  const left = snap.deadline ? Math.max(0, Math.ceil((snap.deadline.at - now) / 1000)) : null;

  const hint = card
    ? reason ? <span className="lc-bad">{reason}</span>
      : card.k === "dish" ? <><b>{cardName(card)}</b> {need ? `原价 ${card.p} 不够，配${need > 1 ? ` ${need} 张` : ""}升级算 ${card.p! * 2 ** lift}` : `${CAT_NAME[card.c!]} ${card.p! * 2 ** lift}`}</>
      : card.k === "burnt" ? <><b>烧焦了</b> {pickedCat === null ? "点上面选一类菜停售" : `${CAT_NAME[pickedCat]}停售，账单 ${signed(card.p! * 2 ** lift)}`}</>
      : <><b>{cardName(card)}</b> {EFFECT[card.k]}</>
    : myTurn ? mine?.birthday ? <><b>你是寿星</b>，想出就出，也可以跳过</> : how === "forced" ? <><b>没有能出的牌</b>，这顿你请</> : <><b>轮到你</b>，点一张牌，或直接拖上桌</>
    : v.phase === "TURN" ? mine?.birthday ? <>你是寿星，看他们点</> : <>等{name(v.turn)}出牌</> : "";
  const hurry = left !== null && left <= 20 && myTurn && v.phase === "TURN";

  const bubble = (i: number) => net.emotes.filter((e) => e.name === v.players[i].name && v.players.findIndex((p) => p.name === e.name) === i).at(-1);
  const seatPlayer = (i: number) => snap.players.find((p) => p.playerId === snap.seats[i]);
  const lines = useMemo(() => billLines(v.table.placed, v.table.bottles), [v.table]);
  const lastPlay = [...v.log].reverse().find((e) => e.t !== "round" && e.t !== "redeal" && e.seq > (v.log.findLast((x) => x.t === "round")?.seq ?? 0));
  const scene = v.phase !== "TURN" && !(cleaning && sorting);
  const [showResult, setShowResult] = useState(v.phase === "FINISHED");
  if (v.phase === "FINISHED" && showResult) return <Results net={net} snap={snap} me={me} faces={faces} party={party} host={host} />;

  return (
    <div className={"lc-game" + (dragging ? " dragging " + dragging : "") + (myTurn ? " my-turn" : "") + (v.table.coffee ? " coffee" : "") + (v.hand.length > 6 ? " two" : "")} data-testid="lc-game" ref={root}>
      <header className="lc-bar">
        <span className="lc-shop"><b>{SHOPS[shopOf(v.round)].name}</b><small>第 {v.round} 家店</small></span>
        <span className="lc-tools">
          <button type="button" className="lc-btn lc-mini" data-testid="lc-emote" aria-expanded={panel === "emote"} onClick={() => setPanel(panel === "emote" ? null : "emote")}>表情</button>
          <button type="button" className="lc-btn lc-mini" onClick={() => setPanel("log")}>记录</button>
          <button type="button" className="lc-btn lc-mini" data-testid="lc-menu" aria-expanded={panel === "menu"} onClick={() => setPanel(panel === "menu" ? null : "menu")}>更多</button>
        </span>
        <div className={"lc-pop" + (panel === "emote" ? " open" : "")}><div className="lc-emote-row">{LC_EMOTES.map((e) => <button type="button" key={e} aria-label={"发表情 " + e} onClick={() => { net.emote(e); setPanel(null); }}>{e}</button>)}</div></div>
        <div className={"lc-pop" + (panel === "menu" ? " open" : "")}>
          <button type="button" className="lc-btn" onClick={() => setPanel("rules")}>规则</button>
          <button type="button" className="lc-btn" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); }}>{sound ? "音效开着" : "音效关着"}</button>
          <span className="lc-room-tools" />
        </div>
      </header>

      <section className="lc-people" data-n={n} aria-label="玩家">
        {mark && <i className={"lc-turn" + (v.phase === "TURN" ? " on" : "") + (myTurn ? " mine" : "")} aria-hidden="true" style={{ width: mark.w, transform: `translateX(${mark.x}px)` }} />}
        {order.map((i) => {
          const p = v.players[i], sp = seatPlayer(i), human = !!sp && !sp.bot;
          const away = human && !sp.connected;
          return (
            <button type="button" key={i} data-seat={i} data-testid={"lc-seat-" + i} disabled={i === me || !human}
              className={"lc-p" + (v.phase === "TURN" && v.turn === i ? " on" : "") + (p.wc ? " wc" : "") + (p.birthday ? " bday" : "") + (p.money <= 300 ? " low" : "") + (i === me ? " me" : "") + (snap.vote?.target === i ? " voted" : "")}
              aria-label={`${p.name}，还有 ${p.money}，${p.count} 张牌${p.wc ? "，在厕所" : ""}${p.birthday ? "，寿星" : ""}${away ? "，离线" : ""}`} onClick={() => setAfk(i)}>
              <i className="lc-av" aria-hidden="true"><Bust who={faces[i]} mood={moodOf(i)} /><em className="lc-door">厕所</em>
                {p.birthday && <svg className="lc-hat" viewBox="0 0 40 30"><path d="M8 28 20 3l12 25q-12 4-24 0z" fill="#ff8fae" stroke="#2b1510" strokeWidth="2.2" /><path d="M13 18l12-4M10 25l19-6" stroke="#fff3d8" strokeWidth="3" /><circle cx="20" cy="4" r="4" fill="#ffcf57" stroke="#2b1510" strokeWidth="1.6" /></svg>}
                <b className="lc-count">{p.count}</b></i>
              {bubble(i) && <span className="lc-bubble" key={bubble(i)!.at} aria-hidden="true">{bubble(i)!.emoji}</span>}
              <span className="lc-money"><Money value={p.money} delay={300} /></span>
              <span className="lc-who">{away ? "离线" : i === me ? "我" : p.name}</span>
            </button>
          );
        })}
      </section>

      {snap.vote && <VoteBar snap={snap} me={me} name={name} busy={busy} send={send} />}

      <section className="lc-bill" aria-live="polite">
        <Dir v={v} />
        <div className={"lc-slip h" + heat} ><span>这桌已点</span>{v.total === null ? <b className="blind">？</b> : <b data-testid="lc-total" key={raw}><Total value={raw!} /></b>}</div>
        <Dir v={v} />
        <ol className="lc-lines">{lines.map((l, i) => <li key={i}><span>{l.name}</span><span>{signed(l.amount)}</span></li>)}</ol>
      </section>

      <section className="lc-lanes" aria-label="桌上的菜">
        {LANES.map((title, l) => {
          const pile = v.table.placed.filter((p) => laneOf(p) === l), top = pile.at(-1);
          const under = pile.slice(0, -1), shown = under.slice(-3), lock = l < 3 && v.table.locked[l];
          const pick = card?.k === "burnt" && !reason && l < 3 && !lock;
          return (
            <button type="button" key={l} data-lane={l} data-testid={"lc-lane-" + l} disabled={!(target === l || pick)} onClick={() => tapLane(l)}
              className={`lc-lane t-${["veg", "meat", "fish", "wine"][l]}` + (target === l ? " target" : "") + (pick ? " pick" : "") + (lock ? " locked" : "")}>
              <span className="lc-need">{l === 3 ? (v.table.bottles ? <><b>{v.table.bottles}</b> 瓶 {wineTotal(v.table.bottles)}</> : title) : lock ? <>{title} 停售</> : v.table.top[l] ? <>{title} <b>≥{v.table.top[l]}</b></> : title}</span>
              <span className="lc-pile">
                {under.length > shown.length && <small className="lc-more">下面还有 {under.length - shown.length} 道</small>}
                {shown.map((p) => <Strip key={p.card.id} p={p} lane={l} />)}
                {top ? <CardFace key={top.card.id} card={top.card} x={top.x} className={"lc-top-card" + (hidden.has(top.card.id) ? " waiting" : "") + (landed === top.card.id ? " landed" : "")} />
                  : <span className="lc-top-card lc-empty"><img src={`/assets/lc/${["v5", "m3", "f2", "wine"][l]}.webp`} alt="" draggable={false} />{l === 3 ? "随时能上" : "还没点"}</span>}
              </span>
              {lock && !hidden.has(top?.card.id ?? -1) && <span className="lc-closed" style={{ "--under": shown.length + (under.length > shown.length ? 1 : 0) } as React.CSSProperties}>停售</span>}
            </button>
          );
        })}
      </section>

      {v.phase === "TURN" && <p className="lc-last" aria-hidden="true" key={"last" + lastSeq}>{lastPlay ? eventText(lastPlay, name) : ""}</p>}
      <div className="lc-tray">
      <p className={"lc-hint" + (hurry ? " hurry" : "")} role="status"><span>{cleaning && sorting ? <>点掉<b>不想要的牌</b>，再补满到 {v.players[me].limit + (v.players[me].limit < 10 ? 1 : 0)} 张</> : hint}</span>{hurry && <em>{left} 秒</em>}</p>
      {canUp && myTurn && <button type="button" className={"lc-up" + (lift ? " on" : "")} data-testid="lc-up" onClick={addUp}>
        {lift ? `已升级，${card!.k === "dish" ? "价格" : "折扣"} ×${2 ** lift}` : `加一张升级，${card!.k === "dish" ? "价格" : "折扣"} ×2`}</button>}

      <section className="lc-hand" style={{ "--cols": v.hand.length > 6 ? Math.ceil(v.hand.length / 2) : Math.max(5, v.hand.length) } as React.CSSProperties} data-testid="lc-hand" aria-label="我的手牌">
        {hand.map((c) => <CardFace key={c.id} card={c} data-card={c.id} data-testid={"lc-card-" + c.id} aria-pressed={sel === c.id}
          className={(cleaning && sorting ? (drop.has(c.id) ? "out" : "") : (sel === c.id ? "sel " : "") + (lift && c.k === "upgrade" ? "with " : "") + (canPlay(v.table, c, upCards) || v.phase !== "TURN" ? "" : "no")) + (dealt.has(c.id) ? " deal" : "")} onClick={() => choose(c)}
          onPointerDown={(e: React.PointerEvent<HTMLElement>) => dragDown(c, e)} onPointerMove={dragMove} onPointerUp={dragUp} onPointerCancel={dragUp} />)}
      </section>

      <footer className="lc-act">
        {cleaning && sorting ? (
          <button type="button" className="lc-btn gold big" data-testid="lc-cleanup" disabled={busy} onClick={() => void send({ type: "CLEANUP", drop: [...drop] })}>{drop.size ? `扔掉 ${drop.size} 张，去下一家` : "都留着，去下一家"}</button>
        ) : <>
          {myTurn && mine?.birthday ? <button type="button" className="lc-btn big" data-testid="lc-pass" disabled={busy} onClick={() => void send({ type: "PASS" })}>跳过<small>这次不出牌</small></button>
          : <button type="button" className={"lc-btn big pay" + (armed ? " armed" : "") + (how === "forced" ? " must" : how === "grab" ? " can" : "")} style={{ "--p": Math.min(1, v.table.count / n) } as React.CSSProperties} data-testid="lc-call" disabled={how === "no" || busy} onClick={callNow}>
            {how !== "no" ? <>{armed ? "确认买单" : how === "forced" ? "只能买单" : "我买单"}<small>{total === null ? "价格喊了才知道" : `付 €${total}`}</small></>
              : mine?.wc ? <>在厕所<small>不能买单</small></> : mine?.birthday ? <>寿星<small>不用买单</small></> : v.rules.ownTurn && !myTurn ? <>买单<small>轮到你才能买</small></> : <>买单<small>还差 {Math.max(0, n - v.table.count)} 张牌</small></>}
          </button>}
          <button type="button" className={"lc-btn big gold" + (ready ? " ready" : "")} data-testid="lc-play" disabled={!ready} onClick={playNow}>
            {!myTurn ? "还没轮到你" : !card ? how === "forced" ? "没有能出的牌" : "先选一张牌" : reason ? "这张出不了" : card.k === "burnt" && pickedCat === null ? "先选哪类停售"
              : <>{card.k === "dish" || card.k === "wine" ? "上菜" : "打出"}{raw !== null && <small>{add ? `账单 ${signed(raw)} → ${signed(raw + add)}` : "账单不变"}</small>}</>}
          </button>
        </>}
      </footer>
      </div>

      {flights.map((f) => <FlyCard key={f.key} f={f} onDone={landedDone} />)}
      {floats.map((f) => <FloatSum key={f.key} f={f} onDone={(k) => setFloats((l) => l.filter((x) => x.key !== k))} />)}
      {moment && <div className={"lc-moment m-" + moment.kind} key={"moment" + moment.key} aria-hidden="true"><div className="lc-moment-card"><i className="lc-rays" /><CardFace card={moment.card} x={moment.x} />{moment.kind === "upgrade" && <svg className="lc-cloche" viewBox="0 0 120 80"><path d="M8 66Q10 14 60 14t52 52z" fill="#d9dce0" stroke="#4a2a1c" strokeWidth="2.500" /><path d="M20 56q4-28 30-33" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" /><circle cx="60" cy="9" r="6" fill="#ffcf57" stroke="#4a2a1c" strokeWidth="2.500" /></svg>}</div><p><b>{moment.title}</b><span>{moment.sub}</span></p><Bust who={faces[moment.seat]} mood="happy" className="lc-moment-who" /></div>}
      {scene && v.bill && <BillScene v={v} me={me} faces={faces} name={name} deadline={snap.deadline} now={now} busy={busy} send={send} instant={!v.log.some((e) => e.t === "call" && e.seq > mountSeq.current)}
        onSort={() => setSorting(true)} onResult={() => setShowResult(true)} />}
      {v.phase === "TURN" && !v.table.count && <RoundCard key={"shop" + v.round} v={v} name={name} skip={!v.log.some((e) => e.t === "round" && e.round === v.round && e.seq > mountSeq.current)} />}

      {panel === "rules" && <RulesSheet ownTurn={v.rules.ownTurn} onClose={() => setPanel(null)} />}
      {panel === "log" && <Sheet title="刚才发生了什么" onClose={() => setPanel(null)}><ol className="lc-log">{[...v.log].reverse().map((e) => <li key={e.seq} className={e.t}>{eventText(e, name)}</li>)}</ol></Sheet>}
      {guide >= 0 && <Guide ownTurn={v.rules.ownTurn} step={guide} onSkip={endGuide} onNext={() => (guide + 1 < GUIDE_STEPS ? setGuide(guide + 1) : endGuide())} />}
      {afk !== null && !seatPlayer(afk)?.bot && <AfkSheet seat={afk} snap={snap} me={me} host={host} busy={busy} name={name} send={send} onClose={() => setAfk(null)} />}
    </div>
  );
}

/** 出牌方向：桌沿两边的箭头 */
function Dir({ v }: { v: LCRoomSnapshot["view"] & object }) {
  return <span className={"lc-dir" + (v.dir < 0 ? " back" : "")} key={v.round + "/" + v.dir} role="img" aria-label={v.dir > 0 ? "从左往右出牌" : "从右往左出牌"}><i /><i /><i /></span>;
}
function RoundCard({ v, name, skip }: { v: LCRoomSnapshot["view"] & object; name: (i: number) => string; skip: boolean }) {
  const start = v.log.find((e): e is Extract<LCEvent, { t: "round" }> => e.t === "round" && e.round === v.round);
  const redeal = v.log.some((e) => e.t === "redeal" && start && e.seq > start.seq);
  if (skip || !start) return null;
  return <>
    <i className="lc-curtain" aria-hidden="true" />
    <div className="lc-round-card" aria-hidden="true"><div className="lc-sign"><small>第 {v.round} 家店</small><b>{SHOPS[shopOf(v.round)].name}</b><span>{name(start.seat)}先点{redeal ? "，刚换了一手牌" : ""}</span></div></div>
  </>;
}

type Send = (c: Body) => Promise<boolean>;
export type { Body, Send };
function VoteBar({ snap, me, name, busy, send }: { snap: LCRoomSnapshot; me: number; name: (i: number) => string; busy: boolean; send: Send }) {
  const t = snap.vote!;
  return (
    <div className="lc-vote" data-testid="lc-vote">
      {t.target === me ? <><span>有人觉得你走开了，{t.votes}/{t.need} 人同意让人机接替</span><button type="button" className="lc-btn gold" data-testid="lc-vote-here" disabled={busy} onClick={() => void send({ type: "VOTE_NO" })}>我还在</button></>
        : <><span>让人机接替 {name(t.target)}？已有 {t.votes}/{t.need} 票</span>{t.mine ? <button type="button" className="lc-btn" disabled={busy} onClick={() => void send({ type: "VOTE_NO" })}>{t.by === me ? "撤回" : "改主意"}</button>
          : <button type="button" className="lc-btn gold" data-testid="lc-vote-yes" disabled={busy} onClick={() => void send({ type: "VOTE_KICK", seat: t.target })}>同意</button>}</>}
    </div>
  );
}
function AfkSheet({ seat, snap, me, host, busy, name, send, onClose }: { seat: number; snap: LCRoomSnapshot; me: number; host: boolean; busy: boolean; name: (i: number) => string; send: Send; onClose: () => void }) {
  const humans = snap.seats.filter((id, i) => i !== seat && !snap.players.find((p) => p.playerId === id)?.bot).length;
  const other = snap.vote && snap.vote.target !== seat;
  const go = (c: Body) => { void send(c); onClose(); };
  void me;
  return (
    <Sheet title={`${name(seat)}走开了？`} onClose={onClose}>
      <p>让人机接替后，人机会替他打完这一场，他下一场可以再加入。断线的人 25 秒后本来就有人机代打，回来还是他自己的。</p>
      {host ? <button type="button" className="lc-btn gold" data-testid="lc-takeover" disabled={busy} onClick={() => go({ type: "TAKEOVER", seat })}>让人机接替他</button>
        : other ? <p>已经有一个投票在进行，等它结束再发起。</p>
        : <button type="button" className="lc-btn gold" data-testid="lc-vote-start" disabled={busy || !!snap.vote?.mine} onClick={() => go({ type: "VOTE_KICK", seat })}>发起投票，需要 {Math.max(1, Math.floor(humans / 2) + 1)} 票</button>}
    </Sheet>
  );
}
