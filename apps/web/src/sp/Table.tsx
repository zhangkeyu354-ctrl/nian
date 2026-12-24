/** 牌桌：上面是对手和把戏板，中间是狗，脚下是院子。手机竖着、横着和电脑共用一套，只换排法。 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { playCue, playFxSound } from "../game-sound.ts";
import { useTurnAlert } from "../feel/index.ts";
import { SP_EMOTES } from "../../../../packages/shared/src/sp-protocol.ts";
import { suggestPlace } from "../../../../packages/spots/src/bot.ts";
import {
  dog, trick, CAN_DISCARD, openSlots, pawsOf, yardTotal, isComplete, scoredCount, incompleteDogs, BUST_OVER,
  type LogEntry, type PlayerState, type Source, type SPView, type Target,
} from "../../../../packages/spots/src/index.ts";
import { bustOdds } from "../../../../packages/spots/src/show.ts";
import { Bone, Die, DogCard, Paw, RollDie, Seats, Tag, TrickText, TrickTile, Yard, art, dogArt, trickArt } from "./parts.tsx";
import { Fx, calm } from "./fx.ts";
import { usePlayback } from "./playback.ts";
import { isSlot, keep, mayDiscard, move, problem, slotOn, summary } from "./placing.ts";
import { describe } from "./words.ts";
import { sfx } from "./sp-sound.ts";
import { Options, initial, needs, type Opts } from "./Options.tsx";
import { RULES, Sheet, Tutorial } from "./Rules.tsx";
import { Final } from "./Final.tsx";
import type { useSPRoom } from "./sp-net.ts";

const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch {} };
const opens = (p: PlayerState, extra?: number | null) => [...p.dogs.filter((d) => !d.scored).flatMap((d) => dog(d.card).slots.filter((_, i) => d.dice[i] === null)), ...(extra ? dog(extra).slots : [])];
const has = (p: PlayerState) => p.yard.length > 0 || p.dogs.some((d) => !d.scored && d.dice.some((x) => x !== null));
const odds = (x: number) => (x <= 0 ? "这次掷不会爆院" : x < 0.01 ? "爆院的可能不到 1%" : `约 ${Math.round(x * 100)}% 会爆院`);

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [s, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => set((o) => (o.w === el.clientWidth && o.h === el.clientHeight ? o : { w: el.clientWidth, h: el.clientHeight }));
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, s] as const;
}
/** 几只狗排几列，每张多大：挑让卡片最大的排法 */
function fit(w: number, h: number, n: number) {
  const gap = 8;
  let best = { cols: 1, cw: 0, ch: 0 };
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const rows = Math.ceil(n / cols), W = (w - gap * (cols - 1)) / cols, H = (h - gap * (rows - 1)) / rows;
    const cw = Math.min(W, H * 1.3, 330), ch = Math.min(H, cw * 1.12, 340);
    if (cw * ch > best.cw * best.ch * 1.02) best = { cols, cw: Math.floor(cw), ch: Math.floor(ch) };
  }
  return best;
}

export function Table({ room }: { room: ReturnType<typeof useSPRoom> }) {
  const s = room.snapshot!, me = s.players.findIndex((p) => p.id === s.mySeat), names = s.players.map((p) => p.name);
  const [root, size] = useSize<HTMLDivElement>();
  const lay = size.w > size.h && size.h < 560 ? "side" : size.w >= 900 && size.w > size.h ? "wide" : "tall";
  const layer = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), fx = useRef<Fx | null>(null);
  useEffect(() => { fx.current = new Fx(layer.current!, canvas.current!); return () => fx.current?.stop(); }, []);
  const $ = (q: string) => root.current?.querySelector(q) ?? null;
  const $$ = (q: string) => [...(root.current?.querySelectorAll(q) ?? [])];
  const rect = (q: string) => $(q)?.getBoundingClientRect();

  const [sound, setSoundState] = useState(() => store.get("sp:sound") !== "0");
  const setSound = (b: boolean) => { setSoundState(b); store.set("sp:sound", b ? "1" : "0"); };
  const soundRef = useRef(sound); soundRef.current = sound;
  const [boom, setBoom] = useState(false);
  const boneTo = (seat: number, n: number, from?: DOMRect) => {
    const to = rect(`[data-bones="${seat}"] img`), img = document.createElement("img");
    img.src = art("icon-bone");
    if (!to || !from) return;
    const a = new DOMRect(from.x + from.width / 2 - 18, from.y + from.height / 2 - 18, 36, 36);
    for (let i = 0; i < Math.min(n, 6); i++) fx.current?.move(img, new DOMRect(a.x + (i - 2) * 9, a.y + (i % 2) * 8, 36, 36), to, { ms: 440, delay: i * 55, spin: 300 });
    setTimeout(() => sfx("grab", soundRef.current, 0.5), 380);
  };

  /* ---------- 演出：换画面之前，先让东西从原来的位置飞出去 ---------- */
  const { scene, skip } = usePlayback(s.view!, s.version, me, (e: LogEntry, now: SPView) => {
    const on = soundRef.current, mine = e.seat === me, f = fx.current;
    if (!f) return;
    const chip = `[data-opp="${e.seat}"]`;
    switch (e.type) {
      case "TRICK":
        sfx("flip", on, 0.5);
        if (e.n) boneTo(e.seat, e.n, rect(`[data-trick="${e.trick}"]`) ?? rect(".sp-stage"));
        break;
      case "ROLL": case "REROLL": {
        const n = e.pick?.length ?? e.dice!.length;
        sfx(n <= 1 ? "roll1" : "roll", on);
        if (e.type === "REROLL") { const b = rect(`[data-bones="${e.seat}"] img`), t = rect(".sp-mat") ?? rect(".sp-stage"), im = $(`[data-bones="${e.seat}"] img`); if (b && t && im) f.move(im, b, new DOMRect(t.x + t.width / 2, t.y + t.height / 2, 30, 30), { ms: 360, spin: 360, fade: true }); }
        break;
      }
      case "PLACE": {
        const ts = e.targets ?? [];
        ts.forEach((t, i) => {
          const el = $(`[data-die="${i}"]`);
          if (!el) return;
          const from = el.getBoundingClientRect();
          if (t === "discard") return f.move(el, from, new DOMRect(from.x + 6, from.y + 34, from.width * 0.7, from.height * 0.7), { ms: 300, arc: 8, spin: 60, fade: true });
          if (mine) return;
          const to = (isSlot(t) ? rect(`${chip} [data-dog="${t.dog}"]`) ?? rect(`${chip} .sp-tag`) : rect(`${chip} .sp-opp-yard`)) ?? rect(chip);
          if (to) f.move(el, from, new DOMRect(to.x + to.width / 2 - 9, to.y + to.height / 2 - 9, 18, 18), { ms: 460, delay: i * 45, spin: i % 2 ? 260 : -260 });
        });
        const bury = e.n ?? 0, put = ts.filter(isSlot).length;
        setTimeout(() => {
          if (bury) { sfx("bury", on, mine ? 0.7 : 0.4); if (mine) f.burst("dust", rect(".sp-mine .sp-yard-dirt"), 10, { speed: 70, size: 9 }); }
          if (put) sfx("place", on, mine ? 0.8 : 0.4);
        }, mine ? 0 : 420);
        break;
      }
      case "TREATS": boneTo(e.seat, e.n ?? 1, rect(".sp-mat") ?? rect(".sp-stage")); break;
      case "BUST":
        playCue("failure", on, mine);
        if (mine) {
          $$(".sp-mine .sp-die:not(.ghost)").forEach((x, i) => f.toss(x, i));
          f.burst("clod", rect(".sp-mine .sp-yard"), 54, { speed: 560, size: 10, life: 1300 });
          f.burst("dust", rect(".sp-mine .sp-yard"), 16, { speed: 160, size: 20 });
          setBoom(true); setTimeout(() => setBoom(false), calm() ? 580 : 1650); buzz([60, 40, 90]);
        } else {
          f.burst("clod", rect(chip), 20, { speed: 260, size: 6 });
          $(chip)?.animate([{ transform: "none" }, { transform: "translateX(-6px) rotate(-1.5deg)" }, { transform: "translateX(6px) rotate(1.5deg)" }, { transform: "none" }], { duration: 160, iterations: 3 });
        }
        break;
      case "SCORE": {
        playFxSound(mine ? "complete" : "success", on);
        const had = scoredCount(now.players[e.seat]);
        e.cards!.forEach((c, k) => {
          const seat = $$(`[data-seats="${e.seat}"] i`)[had + k]?.getBoundingClientRect();
          const card = mine ? $(`.sp-mine [data-card="${c}"]`) : null;
          let img = card?.querySelector(".sp-dog-art img") as HTMLElement | null | undefined, from = img?.getBoundingClientRect();
          if (!img) { const im = document.createElement("img"); im.src = dogArt(c); const r = rect(`${chip} [data-card="${c}"]`) ?? rect(chip); img = im; from = r && new DOMRect(r.x + r.width / 2 - 34, r.y + r.height / 2 - 26, 68, 52); }
          if (seat && from) f.move(img, from, seat, { ms: 820, delay: k * 140, arc: 110, land: () => f.burst("star", seat, 8, { speed: 150, size: 5, life: 600 }) });
          if (card) { card.querySelectorAll(".sp-die:not(.ghost)").forEach((x, i) => f.toss(x, i + k)); f.burst("paper", card.getBoundingClientRect(), 16, { speed: 260 }); }
        });
        if (mine) buzz(40);
        break;
      }
      case "DRAW": sfx("card", on, 0.6); break;
      case "RESET": sfx("flip", on, 0.6); setTimeout(() => sfx("flip", on, 0.5), 240); break;
      case "AILA": sfx("roll1", on, 0.6); if (e.n) boneTo(-1, e.n, rect(".sp-stage")); break;
      case "WIN": playFxSound("great_success", on); f.burst("paper", rect(".sp-stage"), 90, { speed: 420, life: 2200, size: 9 }); break;
    }
  });
  const v = scene.v, beat = scene.beat, st = v.step, p = v.players[me];
  const finished = v.phase === "FINISHED", myTurn = v.turn === me && !finished;
  const free = myTurn && !scene.busy && !room.pending;
  useLayoutEffect(() => {
    if (beat?.type !== "DRAW" || beat.seat !== me) return;
    const from = rect(".sp-next") ?? rect(".sp-stage");
    beat.cards!.forEach((c, k) => fx.current?.fly($(`.sp-mine [data-card="${c}"]`), from && new DOMRect(from.x + from.width / 2 - 45, from.y + from.height / 2 - 50, 90, 100), { ms: 520, delay: k * 90, card: true }));
  }, [scene.id]);

  /* ---------- 摆骰子 ---------- */
  const rolling = beat?.type === "ROLL" || beat?.type === "REROLL";
  const place = myTurn && st?.kind === "PLACE" ? st : null;
  const pkey = `${v.rollId}:${st?.kind === "PLACE" ? st.dice.join() + st.rerolled : ""}`;
  const hint = useMemo<Target[]>(() => (place ? suggestPlace(p, place) : []), [pkey, !!place]);
  const [mineT, setMineT] = useState<{ key: string; ts: Target[] }>({ key: "", ts: [] });
  const targets = mineT.key === pkey ? mineT.ts : hint;
  const setTargets = (ts: Target[]) => setMineT({ key: pkey, ts });
  const [sel, setSel] = useState<number | null>(null);
  const [track, setTrack] = useState<number[] | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  useEffect(() => { setSel(null); setTrack(null); setDrag(null); }, [pkey, !!place]);
  const hand = drag ?? sel;
  const onMat = (i: number) => !place || rolling || !!track || targets[i] === "discard" || targets[i] === undefined;
  const goes = (di: number) => {
    if (!place || hand === null || rolling) return undefined;
    return new Set(openSlots(p, place.dice[hand]).filter((t) => t.dog === di && !(isSlot(targets[hand]) && targets[hand].dog === di && targets[hand].slot === t.slot)).map((t) => t.slot));
  };
  const put = (i: number, t: Target | null) => {
    if (!place || !t) return;
    if (t === "discard" && !mayDiscard(p, place, i)) return;
    setTargets(move(p, place, targets, i, t)); setSel(null);
    sfx(t === "yard" ? "bury" : "place", sound, 0.45);
  };
  const tapDie = (i: number) => {
    if (!place || !free) return;
    sfx("grab", sound, 0.4);
    if (track) return setTrack(track.includes(i) ? track.filter((k) => k !== i) : [...track, i]);
    if (targets[i] === "discard") {
      if (place.trick === "guard") return room.setError(`比 ${place.guard} 大的骰子要弃掉`);
      return void (setTargets(keep(p, place, targets, i)), setSel(null));
    }
    setSel(sel === i ? null : i);
  };
  /* 拖：手指移开 6 像素才算拖，不然算点 */
  const press = useRef<{ i: number; x: number; y: number; el: HTMLElement; ghost: HTMLElement | null; id: number } | null>(null);
  const dropFrom = useRef<{ i: number; r: DOMRect } | null>(null);
  const zone = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest("[data-drop]") as HTMLElement | null)?.dataset.drop ?? "";
  const dieHandlers = (i: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!place || !free || track || e.button) return;
      press.current = { i, x: e.clientX, y: e.clientY, el: e.currentTarget, ghost: null, id: e.pointerId };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = press.current;
      if (!d || d.id !== e.pointerId || !place) return;
      if (!d.ghost) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
        if (place.trick === "guard" && targets[i] === "discard") return;
        const r = d.el.getBoundingClientRect(), g = d.el.cloneNode(true) as HTMLElement;
        g.removeAttribute("data-testid"); g.removeAttribute("data-die"); g.classList.add("sp-flyer", "sp-held");
        Object.assign(g.style, { width: r.width + "px", height: r.height + "px" });
        layer.current!.appendChild(g); d.ghost = g; setDrag(i); setSel(null); sfx("grab", sound, 0.5);
      }
      const b = layer.current!.getBoundingClientRect(), w = parseFloat(d.ghost.style.width);
      d.ghost.style.transform = `translate(${e.clientX - b.left - w / 2}px, ${e.clientY - b.top - w * 0.95}px) scale(${46 / w}) rotate(-6deg)`;
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const d = press.current;
      press.current = null;
      if (!d?.ghost || !place) return;
      const r = d.ghost.getBoundingClientRect(), z = zone(e.clientX, e.clientY);
      d.ghost.remove(); setDrag(null); dragged.current = Date.now();
      const t = z === "yard" ? "yard" : z === "mat" ? "discard" : z.startsWith("dog:") ? slotOn(p, place, targets, i, +z.slice(4)) : null;
      if (z.startsWith("dog:") && !t) room.setError(`它身上没有空着的 ${place.dice[i]} 点格子`);
      if (t) dropFrom.current = { i, r };
      put(i, t);
    },
    onPointerCancel: () => { press.current?.ghost?.remove(); press.current = null; setDrag(null); },
  });
  const dragged = useRef(0);
  const die = (i: number) => {
    const x = place!.dice[i], out = targets[i] === "discard" && !track;
    return (
      <Die key={i} v={x} data-die={i} data-testid={`sp-die-${i}`} role="button" className={"mine" + (sel === i || track?.includes(i) ? " sel" : "") + (drag === i ? " held" : "") + (out ? " out" : "")}
        onClick={(e) => { e.stopPropagation(); if (Date.now() - dragged.current > 250) tapDie(i); }} {...dieHandlers(i)} />
    );
  };
  // 换了地方的骰子飞过去
  const was = useRef<{ key: string; at: Record<number, { spot: string; r: DOMRect }> }>({ key: "", at: {} });
  useLayoutEffect(() => {
    const at: Record<number, { spot: string; r: DOMRect }> = {};
    if (place)
      place.dice.forEach((_, i) => {
        const el = $(`[data-die="${i}"]`);
        if (!el) return;
        const t = targets[i], spot = onMat(i) ? "mat" : isSlot(t) ? `${t.dog}:${t.slot}` : "yard", old = was.current.key === pkey ? was.current.at[i] : undefined;
        at[i] = { spot, r: el.getBoundingClientRect() };
        if (!old || old.spot === spot) return;
        const d = dropFrom.current?.i === i ? dropFrom.current.r : null;
        fx.current?.fly(el, d ?? old.r, d ? { ms: 130, arc: 0 } : { ms: 340, delay: old.spot === "mat" ? i * 35 : 0, spin: i % 2 ? 360 : -360 });
      });
    dropFrom.current = null;
    was.current = { key: pkey, at };
  });
  const err = place && !rolling ? problem(p, place, targets) : "";
  const pend = place && !rolling && !track ? place.dice.map((x, i) => ({ i, v: x })).filter((d) => targets[d.i] === "yard") : [];
  const willBust = !!place && yardTotal(p) + pend.reduce((a, b) => a + b.v, 0) > BUST_OVER;

  /* ---------- 选把戏 ---------- */
  const [pick, setPick] = useState<number | null>(null);
  const [opts, setOpts] = useState<Opts>(initial(p));
  const [src, setSrc] = useState<Source | null>(null);
  useEffect(() => { setPick(null); setSrc(null); }, [v.turn, st?.kind, v.used, v.rollId]);
  const choose = (i: number) => {
    sfx("grab", sound, 0.4);
    setPick(pick === i ? null : i); setOpts(initial(p)); setSrc(null);
  };
  const tile = pick !== null && !st && v.used === null ? v.tricks[pick] : null;
  const choosing = free && !st;
  const act = (a: Parameters<typeof room.act>[0]) => { if (free) void room.act(a); };
  const takeOne = free && ((choosing && tile?.id === "dogpile" && tile.up) || (st?.kind === "CHOICE" && st.cont.k === "dogpile"));
  const trotting = choosing && tile?.id === "trot" && tile.up;
  const lack = tile && choosing ? (tile.id === "dogpile" ? (has(p) && !src ? "先点一颗你院子里或狗身上的骰子" : "") : needs(tile.id, v, me, opts)) : "";
  const go = () => {
    if (!tile || lack) return;
    const id = tile.id;
    act({ type: "TRICK", tile: pick!, ...(id === "guard" ? { guard: opts.guard } : id === "bolt" ? { bolt: opts.bolt } : id === "dig" ? { dig: opts.dig } : id === "retrieve" ? { retrieve: opts.ret } : id === "trot" ? { trot: opts.from && opts.to ? { from: opts.from, to: opts.to } : null } : id === "dogpile" ? { dogpile: src } : {}) });
  };
  const pickOdds = (() => {
    if (!tile) return null;
    const y = yardTotal(p), n = { walk: 2, run: 3, trot: 2, track: 3, howl: 1, playdead: 1, sprint: incompleteDogs(p) }[tile.id as string];
    return n ? bustOdds(opens(p, tile.id === "howl" && p.dogs.length < 6 ? v.top : null), y, n) : null;
  })();
  const nextOdds = st?.kind === "CHOICE" && myTurn && st.cont.k !== "dogpile" ? bustOdds(opens(p), yardTotal(p), st.roll) : null;

  /* ---------- 界面开关 ---------- */
  const [peek, setPeek] = useState<number | null>(null);
  const [sheet, setSheet] = useState<"" | "menu" | "rules" | "log" | "emote">("");
  const [tut, setTut] = useState(() => store.get("sp:tut") !== "1");
  const status = useRef<HTMLDivElement>(null);
  // 演完才提醒，一回合只提醒一次
  const turnOn = useRef(false); turnOn.current = myTurn && (turnOn.current || !scene.busy);
  const { turnFlash } = useTurnAlert(turnOn.current, { bannerRef: status, sound });

  const complete = p.dogs.filter((d) => !d.scored && isComplete(d)).length;
  const cur = v.turn, whoName = names[cur];
  const head = finished ? (v.winner === me ? "你赢了！" : `${v.winner === -1 ? "Aila" : names[v.winner!]} 赢了`)
    : !myTurn ? (st || v.used !== null ? `${whoName} 在做「${trick(st?.trick ?? v.tricks[v.used!].id).zh}」` : `${whoName} 在选把戏`)
    : place ? "轮到你：摆好这些骰子" : st ? "轮到你：再掷，还是收手？" : v.used !== null ? `你在做「${trick(v.tricks[v.used].id).zh}」` : scene.busy ? "轮到你" : complete ? "轮到你：做把戏或领走狗" : "轮到你：选一块把戏";
  const news = useRef("");
  const line = beat ? describe(beat, names, me) : [...v.log].reverse().map((e) => (e.type === "WIN" || e.type === "TROT" ? "" : describe(e, names, me))).find(Boolean) ?? "";
  if (line) news.current = line;
  const shout = beat && (["RESET", "AILA", "WIN", "SCORE"].includes(beat.type) || (beat.type === "BUST" && beat.seat !== me)) ? describe(beat, names, me) : "";

  /* ---------- 台子：放骰子或选项 ---------- */
  const doing = st?.trick ?? (v.used !== null ? v.tricks[v.used].id : null);
  const optTile = tile && choosing && tile.up && ["guard", "bolt", "dig", "retrieve"].includes(tile.id) ? tile : null;
  const matId = doing ?? optTile?.id ?? null;
  const dice = st?.kind === "PLACE" ? st.dice : [];
  const rolled = (i: number) => rolling && (beat?.type !== "REROLL" || !beat.pick || beat.pick.includes(i));
  const mat = matId ? (
    <div className={`sp-mat c-${trick(matId).color}${place && hand !== null && mayDiscard(p, place, hand) ? " can" : ""}`} data-drop="mat" onClick={place && sel !== null && mayDiscard(p, place, sel) ? () => put(sel, "discard") : undefined}>
      <div className="sp-mat-id"><img src={trickArt(matId)} alt="" /><b>{trick(matId).zh}</b></div>
      {optTile ? <Options id={optTile.id} v={v} me={me} names={names} o={opts} set={setOpts} /> : (
        <div className={"sp-mat-dice n" + dice.length}>
          {dice.map((x, i) => (
            <span key={v.rollId + ":" + i} className="sp-print">
              {rolled(i) ? <RollDie v={x} i={i} n={dice.length} /> : onMat(i) ? (place ? die(i) : <Die v={x} data-die={i} />) : null}
            </span>
          ))}
          {!dice.length && st?.kind === "CHOICE" && <span className="sp-mat-q">{myTurn ? (st.cont.k === "dogpile" ? "点一颗自己的骰子，和 2 颗新骰一起掷" : `下一把掷 ${st.roll} 颗`) : `${whoName} 在想要不要再掷`}</span>}
        </div>
      )}
      {place && !rolling && CAN_DISCARD.includes(place.trick) && targets.includes("discard") && <span className="sp-mat-note">留在台子上的不要了，点一下可以要</span>}
    </div>
  ) : null;

  /* ---------- 最下面：现在能做什么 ---------- */
  let dock: React.ReactNode;
  if (!myTurn || finished || scene.busy) {
    dock = tile ? <div className="sp-say"><b>{trick(tile.id).zh}</b><TrickText id={tile.id} /></div> : (
      <div className="sp-say wait"><span>{scene.busy && myTurn ? news.current : finished ? "这一局结束了" : `等 ${whoName}`}</span>{!finished && <i className="sp-dots"><b /><b /><b /></i>}</div>
    );
  } else if (place) {
    dock = track ? (
      <>
        <div className="sp-say">点要重掷的骰子，花 1 根骨头</div>
        <div className="sp-row2">
          <button className="sp-btn" onClick={() => setTrack(null)}>不重掷了</button>
          <button className="sp-btn main grow" disabled={!track.length || !free} onClick={() => act({ type: "REROLL", pick: track })} data-testid="sp-track-go">{track.length ? `重掷 ${track.length} 颗` : "先点骰子"}</button>
        </div>
      </>
    ) : (
      <>
        <div className={"sp-say" + (err || willBust ? " bad" : "")}>
          {sel !== null ? `把这颗 ${place.dice[sel]} 点放到发光的地方` : err || summary(p, place, targets) || "这些都不要"}
        </div>
        <div className="sp-row2">
          {!place.fixed && <button className="sp-btn" disabled={p.treats < 1 || !free} onClick={() => (place.trick === "track" ? (setSel(null), setTrack([])) : act({ type: "REROLL" }))} data-testid="sp-reroll">{p.treats < 1 ? "没骨头，不能重掷" : place.trick === "track" ? <><Bone /> 挑几颗重掷</> : <><Bone /> 全部重掷</>}</button>}
          <button className={"sp-btn grow " + (willBust ? "danger" : "main")} disabled={!!err || !free} onClick={() => act({ type: "PLACE", targets })} data-testid="sp-confirm">{willBust ? "就这样，爆院" : "就这样放"}</button>
        </div>
      </>
    );
  } else if (st?.kind === "CHOICE") {
    const need = st.cont.k === "dogpile" && has(p) && !src;
    dock = (
      <div className="sp-stack" data-testid="sp-choice">
        <div className="sp-say">{st.cont.k === "dogpile" ? (need ? "想再叠：先点一颗自己院子里或狗身上的骰子" : "选好了，和 2 颗新骰一起掷") : `院子 ${yardTotal(p)} 点。再掷 ${st.roll} 颗，${odds(nextOdds!)}`}</div>
        <div className="sp-row2">
          <button className="sp-btn" onClick={() => act({ type: "STOP" })} disabled={!free} data-testid="sp-stop">收手</button>
          <button className="sp-btn main grow" disabled={!free || need} onClick={() => act(st.cont.k === "dogpile" ? { type: "CONTINUE", dogpile: src } : { type: "CONTINUE" })} data-testid="sp-continue">{st.cont.k === "bolt" ? `继续掷，还剩 ${st.cont.left} 颗` : st.cont.k === "dogpile" ? "再叠一次" : `再掷 ${st.roll} 颗`}</button>
        </div>
      </div>
    );
  } else if (tile) {
    dock = (
      <>
        <div className="sp-say left"><TrickText id={tile.id} />{tile.treats > 0 && <em>顺便拿走板上 {tile.treats} 根骨头</em>}{pickOdds !== null && <em>{tile.id === "howl" || tile.id === "playdead" || tile.id === "sprint" ? odds(pickOdds) : odds(pickOdds).replace(/^这次掷/, "第一把").replace(/^约/, "第一把约")}</em>}</div>
        <div className="sp-row2">
          <button className="sp-btn" onClick={() => setPick(null)}>换一块</button>
          <button className="sp-btn main grow" disabled={!tile.up || !!lack || !free} onClick={go} data-testid="sp-trick-go">{!tile.up ? "用过了，等翻回来" : lack || (tile.id === "trot" ? (opts.to ? "挪好，掷 2 颗" : "不挪，直接掷 2 颗") : `做「${trick(tile.id).zh}」`)}</button>
        </div>
      </>
    );
  } else {
    dock = (
      <>
        <div className="sp-say">{complete ? "点一块把戏接着冒险，或者现在就领走填满的狗" : "点一块把戏，看清楚再做"}</div>
        {complete > 0 && <div className="sp-row2"><button className="sp-btn score grow" onClick={() => act({ type: "SCORE" })} disabled={!free} data-testid="sp-score">领走 {complete} 只狗，结束回合</button></div>}
      </>
    );
  }

  /* ---------- 狗和院子 ---------- */
  const live = p.dogs.map((d, i) => ({ d, i })).filter((x) => !x.d.scored);
  const [box, bs] = useSize<HTMLDivElement>();
  // 领走和补狗连着演，这中间卡片别忽大忽小
  const slots = useRef(live.length);
  slots.current = scene.busy ? Math.max(slots.current, live.length) : live.length;
  const g = fit(bs.w - 1, bs.h - 1, slots.current); // 量到的宽高会四舍五入，少算 1 像素免得挤到下一排
  const pendOn = (di: number) => {
    const m = new Map<number, number>();
    if (trotting && opts.to?.dog === di) m.set(opts.to.slot, -1);
    if (place && !rolling && !track) targets.forEach((t, i) => isSlot(t) && t.dog === di && m.set(t.slot, i));
    return m;
  };
  const trotTo = (di: number) => new Set(dog(p.dogs[di].card).slots.map((_, k) => k).filter((k) => p.dogs[di].dice[k] === null && !(opts.to?.dog === di && opts.to.slot === k)));
  const order = v.players.map((_, i) => (me + i) % v.players.length).slice(1);
  const emoteOf = (seat: number) => room.emotes.filter((e) => e.seat === seat).slice(-1).map((e) => <span key={e.at} className="sp-emote">{e.emoji}</span>);

  return (
    <div className={`sp-app game ${lay}${myTurn ? " my-turn" : ""}${boom ? " boom" : ""}${hand !== null ? " holding" : ""}${matId ? " mat-on" : ""}`} data-testid="sp-game" data-busy={scene.busy ? "1" : "0"} ref={root}>
      <header className="sp-top">
        <div ref={status} className={"sp-status" + (myTurn ? " me" : "") + (turnFlash ? " feel-turn-flash" : "")} data-testid="sp-banner" onClick={scene.busy ? skip : undefined}>
          <b>{room.online ? head : "断线了，正在重新连接"}</b><span>{room.online ? news.current || "先完成 6 只狗的人赢" : "座位给你留着，连上就能接着玩"}</span>
        </div>
        <button className="sp-icon" onClick={() => setSheet("emote")}>表情</button>
        <button className="sp-icon" onClick={() => setSheet("menu")}>菜单</button>
      </header>

      <div className={"sp-others n" + (order.length + (v.aila ? 1 : 0))}>
        {v.aila && (
          <div className="sp-opp aila" data-opp={-1}>
            <img className="sp-aila" src={art("cut-aila")} alt="" />
            <span className="sp-opp-name">Aila</span><Seats cards={v.aila.scored} seat={-1} />
            <span className="sp-opp-nums"><span data-bones={-1}><Bone n={v.aila.treats} /></span></span>
          </div>
        )}
        {order.map((seat) => {
          const q = v.players[seat], y = yardTotal(q), off = s.players[seat]?.connected === false && !s.players[seat]?.bot;
          return (
            <button key={seat} className={"sp-opp" + (seat === cur && !finished ? " turn" : "")} data-opp={seat} onClick={() => setPeek(seat)} data-testid={`sp-opp-${seat}`} aria-label={`看 ${q.name} 的狗`}>
              <Tag name={q.name} seat={seat} />
              <span className="sp-opp-name"><span>{q.name}</span>{off && <em>离线</em>}</span>
              <Seats cards={q.dogs.filter((d) => d.scored).map((d) => d.card)} seat={seat} />
              <span className="sp-opp-nums"><span data-bones={seat}><Bone n={q.treats} /></span><span className={"sp-opp-yard" + (y >= 6 ? " warn" : "")}>院子 {y}</span></span>
              {lay === "wide" && (
                <span className="sp-opp-dogs">
                  {q.dogs.map((d, i) => d.scored ? null : (
                    <span key={d.card} className="sp-mini" data-dog={i} data-card={d.card}><img src={dogArt(d.card)} alt="" />{dog(d.card).slots.map((x, k) => <Die key={k} v={x} ghost={d.dice[k] === null} />)}</span>
                  ))}
                </span>
              )}
              {emoteOf(seat)}
            </button>
          );
        })}
      </div>

      <div className="sp-stage" onClick={scene.busy && !myTurn ? skip : undefined}>
        <div className="sp-tricks" data-testid="sp-tricks">
          {v.tricks.map((t, i) => <TrickTile key={t.id} id={t.id} i={i} up={t.up} treats={t.treats} active={v.used === i || pick === i} live={choosing && t.up} testid={`sp-trick-${t.id}`} onClick={!st && v.used === null ? () => choose(i) : undefined} />)}
        </div>
        {mat ?? (lay === "wide" && (
          <div className="sp-mat idle">
            {v.top ? <><div className="sp-next"><DogCard d={{ card: v.top, dice: dog(v.top).slots.map(() => null), scored: false }} /></div><p>下一只来的狗<small>牌堆还有 {v.deckCount} 只</small></p></> : <p>牌堆空了</p>}
          </div>
        ))}
        {shout && <div className={"sp-shout" + (beat!.type === "BUST" ? " bad" : "")} key={scene.id} data-testid="sp-toast">{beat!.dice?.length === 1 && beat!.type === "AILA" && <Die v={beat!.dice[0]} />}{shout}</div>}
      </div>

      <section className="sp-mine">
        <div className="sp-me">
          <Tag name={p.name} seat={me} small />
          <b className="sp-me-name">{p.name}</b>
          <span className="sp-stat" data-bones={me} title="骨头"><Bone n={p.treats} /></span>
          <span className="sp-stat" title="没完成的狗身上的爪印"><Paw /><b>{pawsOf(p)}</b></span>
          <Seats cards={p.dogs.filter((d) => d.scored).map((d) => d.card)} seat={me} />
          {emoteOf(me)}
        </div>
        <div className={"sp-dogs" + (g.ch < 116 ? " tiny" : "")} ref={box} style={{ "--cw": g.cw + "px", "--ch": g.ch + "px", paddingInline: Math.max(0, Math.floor((bs.w - g.cols * g.cw - (g.cols - 1) * 8) / 2) - 1) } as React.CSSProperties}>
          {live.map(({ d, i }) => (
            <DogCard key={d.card} d={d} i={i} hl={trotting && opts.from ? trotTo(i) : goes(i)} pend={pendOn(i)}
              picked={takeOne && src && "dog" in src && src.dog === i ? src.slot : trotting && opts.from?.dog === i ? opts.from.slot : undefined}
              onDie={takeOne ? (slot) => setSrc({ dog: i, slot }) : trotting ? (slot) => setOpts({ ...opts, from: opts.from?.dog === i && opts.from.slot === slot ? null : { dog: i, slot }, to: null }) : undefined}
              onSlot={trotting && opts.from ? (slot) => setOpts({ ...opts, to: { dog: i, slot } }) : (slot) => sel !== null && put(sel, { dog: i, slot })}
              onTap={place && sel !== null ? () => put(sel, slotOn(p, place, targets, sel, i)) : undefined}
              renderDie={(k) => (k < 0 ? <Die v={dog(d.card).slots[opts.to!.slot]} /> : die(k))} testid={`sp-dog-${i}`} />
          ))}
        </div>
      </section>
      <div className="sp-ground">
        <Yard yard={p.yard} pend={pend} can={!!place && hand !== null && targets[hand] !== "yard"} onTap={() => sel !== null && put(sel, "yard")} picked={takeOne && src && "yard" in src ? src.yard : undefined} onDie={takeOne ? (i) => setSrc({ yard: i }) : undefined} renderDie={die} testid="sp-yard" />
        <div className="sp-dock">{dock}</div>
      </div>

      <canvas className="sp-bits" ref={canvas} aria-hidden="true" />
      <div className="sp-layer" ref={layer} aria-hidden="true" />
      {boom && <div className="sp-bust" onClick={() => { setBoom(false); skip(); }}><img src={art("cut-bust")} alt="" /><b>爆院了！</b></div>}
      {room.error && <div className="sp-err-bar" onClick={() => room.setError("")}>{room.error}</div>}

      {peek !== null && (
        <Sheet title={`${v.players[peek].name} 的狗`} onClose={() => setPeek(null)}>
          <div className="sp-peek">
            <div className="sp-peek-dogs">{v.players[peek].dogs.filter((d) => !d.scored).map((d) => <DogCard key={d.card} d={d} />)}</div>
            <Yard yard={v.players[peek].yard} />
            <p>骨头 {v.players[peek].treats} 根，爪印 {pawsOf(v.players[peek])} 个，完成 {scoredCount(v.players[peek])} 只，还有 {incompleteDogs(v.players[peek])} 只没填满。</p>
            {scoredCount(v.players[peek]) > 0 && <div className="sp-peek-dogs small">{v.players[peek].dogs.filter((d) => d.scored).map((d) => <DogCard key={d.card} d={d} />)}</div>}
          </div>
        </Sheet>
      )}
      {sheet === "emote" && <Sheet title="发个表情" onClose={() => setSheet("")}><div className="sp-emotes">{SP_EMOTES.map((e) => <button key={e} onClick={() => { room.emote(e); setSheet(""); }} aria-label={"表情 " + e}>{e}</button>)}</div></Sheet>}
      {/* 菜单一直留在页面里：「暂离」「解散房间」由外层放进 .sp-room-tools */}
      <Sheet title="菜单" onClose={() => setSheet("")} off={sheet !== "menu"}>
          <div className="sp-menu">
            <button onClick={() => setSheet("rules")}>规则说明</button>
            <button onClick={() => setSheet("log")}>对局记录</button>
            <button onClick={() => setSound(!sound)}>音效：{sound ? "开着，点一下关掉" : "关着，点一下打开"}</button>
            <button onClick={() => { setSheet(""); setTut(true); }}>再看一遍教学</button>
            <div className="sp-room-tools" />
            <a href="/">返回游戏大厅</a>
          </div>
        </Sheet>
      {sheet === "rules" && <Sheet title="狗运当骰规则" onClose={() => setSheet("")}>{RULES}</Sheet>}
      {sheet === "log" && <Sheet title="对局记录" onClose={() => setSheet("")}><ol className="sp-log">{[...v.log].reverse().map((e, i) => { const t = describe(e, names, me); return t ? <li key={i}>{t}</li> : null; })}</ol></Sheet>}
      {tut && !finished && <Tutorial onClose={() => { setTut(false); store.set("sp:tut", "1"); }} />}
      {finished && !scene.busy && <Final v={v} me={me} names={names} host={s.hostId === s.mySeat} onAgain={() => void room.act({ type: "REMATCH" })} />}
    </div>
  );
}
