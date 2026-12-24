/** Flip 7 复仇版牌桌：版式、灯光、飞牌和普通版同一套，多出来的是挑牌、塞牌和报复。规则和联机不在这里。 */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import "../fl/table.css";
import "./table.css";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { RollingNumber, haptic, useHapticSetting, useTurnAlert } from "../feel/index.ts";
import { Dial } from "../fl/Dial.tsx";
import { Total } from "../fl/Total.tsx";
import { Lights, type Mood } from "../fl/Lights.tsx";
import { Sparks } from "../fl/sparks.ts";
import { useScrollTop } from "../scroll-top.ts";
import { nameInitial } from "../nickname.ts";
import { flSound } from "../fl/sfx.ts";
import { boxOf, flyIn, flyTo, shake, shoot, type Box, type Shot } from "../fl/motion.ts";
import { CardBack, CardFace, NUM_COLOR } from "./cards.tsx";
import { flipMs, goneOf, isPickBeat, marksOf, movesOf, preMs, reducedMotion, twinOf, type Scene, type StageCard } from "./staged.ts";
import { ARCH, AV, Ring, Rules, STAGE, STATUS, fateOf, pts, short, sortLine, useLeft, toolOf, useWide, type Fate, type Room } from "./common.tsx";
import { FV_EMOTES, type FVSnapshot } from "../../../../packages/shared/src/fv-protocol.ts";
import { CARD_TEXT, FLIP7_BONUS, SEVEN, cardName, isMod, isNumber, isSpecial, mustHit, numValue, pickOptions, riskOf, roundPoints, wouldBust, type Beat, type Card, type Choice, type FVView, type Landed } from "../../../../packages/flip7-vengeance/src/index.ts";

const same = (a: Choice, b: Choice) => a.seat === b.seat && a.card === b.card;
const idOf = (c: Choice) => `${c.seat}:${c.card}`;
/** 点在这排牌的哪一张上（牌小，手指又粗：取离得最近的那张） */
function nearest(root: Element, x: number, y: number) {
  let best: HTMLElement | null = null, d = Infinity;
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-tid].pickable"))) { const b = el.getBoundingClientRect(), k = Math.hypot(x - b.left - b.width / 2, y - b.top - b.height / 2); if (k < d) { d = k; best = el; } }
  return best;
}
const choiceOf = (el: HTMLElement): Choice => { const [seat, card] = el.dataset.tid!.split(":"); return { seat: Number(seat), card: card as Card }; };

/* ---------- 一名对手 ---------- */
interface OppProps { v: FVView; rp?: FVSnapshot["players"][number]; i: number; give: string | null; mark: (id: string) => string; pickable: boolean; hot: boolean; turn: boolean; onClick: (e: React.MouseEvent<HTMLElement>) => void; onAfk: () => void; emo?: string }
function Opponent({ v, rp, i, give, mark, pickable, hot, turn, onClick, onAfk, emo }: OppProps) {
  const p = v.players[i], bust = p.status === "bust";
  const taken = !!rp?.bot && !rp.name.startsWith("人机") && !rp.name.startsWith("🤖"), off = !rp?.bot && !!rp && !rp.connected;
  const can = give !== null || pickable, tappable = !can && !rp?.bot && v.phase !== "FINISHED";
  return (
    <button type="button" className={`fl-opp st-${p.status}${turn ? " live" : ""}${hot ? " hot" : ""}${give !== null ? " can" : ""}${pickable ? " canpick" : ""}${tappable ? " tappable" : ""}`} disabled={!can && !tappable} onClick={can ? onClick : tappable ? onAfk : undefined} data-seat={i} data-testid={"fv-seat-" + i}>
      {emo && <span className="fl-emo">{emo}</span>}
      <span className="fl-opp-top">
        <span className="fl-av" style={{ "--c": AV[i % AV.length] } as React.CSSProperties}>{nameInitial(short(p.name))}{v.dealer === i && <i className="fl-dealer" title="庄家">庄</i>}</span>
        <span className="fl-opp-id"><b className="fl-opp-name">{short(p.name)}</b><Total scores={v.players.map((x) => x.score)} seat={i} target={v.target} format={pts} /></span>
        {taken && <em className="fl-tag-bot">托管</em>}
        {!taken && off && <em className="fl-tag-off">离线</em>}
        <span className="fl-opp-extra" data-k={p.mods.length}>{p.mods.map((c) => <CardFace key={c} card={c} size="xs" tid={`${i}:${c}`} className={mark(`${i}:${c}`)} />)}</span>
        <b className="fl-opp-pts"><RollingNumber value={p.points} format={pts} /></b>
      </span>
      <span className="fl-opp-line">
        {sortLine(p.line).map((c) => <CardFace key={c} card={c} size="xs" tid={`${i}:${c}`} className={mark(`${i}:${c}`)} />)}
        {bust && p.bustCard && <CardFace card={p.bustCard} size="xs" className="bust" tid={`${i}:bust`} />}
        {Array.from({ length: Math.max(0, SEVEN - p.line.length - (bust ? 1 : 0)) }, (_, k) => <i key={"e" + k} className="fl-hole" />)}
      </span>
      {p.status !== "active" && <span className={"fl-stamp s-" + p.status}>{STATUS[p.status]}</span>}
      {give !== null && <span className="fl-target" data-testid={"fv-target-" + i}>{give}</span>}
    </button>
  );
}

/* ---------- 台上翻开的那张牌 ---------- */
interface StageProps { c: StageCard; beat: Beat | null; phase: "pre" | "post"; from: () => Box | null; mine: boolean; onGrab: () => void; onDrop: (seat: number) => void; onHover: (seat: number | null) => void }
function StageCardView({ c, beat, phase, from, mine, onGrab, onDrop, onHover }: StageProps) {
  const ref = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const slow = beat?.t === "draw" && flipMs(beat) > 500;
  useLayoutEffect(() => {
    const el = ref.current!, a = from();
    if (!a || reducedMotion()) return;
    // 别人交过来的牌，从那个人面前飞上台
    if (beat?.t !== "draw") { flyIn(el, a, { dur: 380, arc: 30, spin: 6 }); return; }
    const d = flipMs(beat);
    flyIn(el, a, { dur: Math.min(d, 430), arc: 26, spin: -4 });
    // 面前牌多时先掀一角，停一停再翻
    inner.current!.animate(
      slow
        ? [{ transform: "rotateY(180deg)" }, { transform: "rotateY(128deg) rotateZ(-3deg)", offset: 0.38, easing: "ease-in-out" }, { transform: "rotateY(140deg) rotateZ(2deg)", offset: 0.54 }, { transform: "rotateY(118deg) rotateZ(-2deg)", offset: 0.7, easing: "cubic-bezier(.3,0,.2,1)" }, { transform: "rotateY(-8deg) scale(1.06)", offset: 0.93 }, { transform: "none" }]
        : [{ transform: "rotateY(180deg)" }, { transform: "rotateY(180deg)", offset: 0.25 }, { transform: "rotateY(-10deg) scale(1.06)", offset: 0.85 }, { transform: "none" }],
      { duration: d, fill: "backwards" },
    );
  }, []);
  useEffect(() => {
    if (c.fling) ref.current?.animate([{ transform: "none", opacity: 1 }, { transform: "translate(-46%, -34%) rotate(-32deg) scale(.96)", opacity: 1, offset: 0.35 }, { transform: "translate(-190%, 60%) rotate(-160deg) scale(.7)", opacity: 0 }], { duration: 480, easing: "cubic-bezier(.2,.7,.5,1)", fill: "forwards" });
  }, [c.fling]);
  const drag = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null);
  const seatAt = (x: number, y: number) => {
    const el = ref.current!;
    el.style.visibility = "hidden";
    const s = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-seat].can");
    el.style.visibility = "";
    return s ? Number(s.dataset.seat) : null;
  };
  const end = (e: React.PointerEvent, go: boolean) => {
    const d = drag.current, el = ref.current!;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.on) return;
    const seat = go ? seatAt(e.clientX, e.clientY) : null, was = el.style.transform;
    onHover(null);
    if (seat !== null) { onDrop(seat); setTimeout(() => { el.style.transform = ""; el.removeAttribute("data-held"); }, 1500); return; }
    el.style.transform = ""; el.removeAttribute("data-held");
    if (was && !reducedMotion()) el.animate([{ transform: was }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,1.4,.4,1)" });
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current, el = ref.current!;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) { if (Math.hypot(dx, dy) < 8) return; d.on = true; el.setAttribute("data-held", ""); flSound("grab"); onGrab(); }
    el.style.transform = `translate(${dx}px,${dy}px) scale(.82) rotate(${Math.max(-10, Math.min(10, dx / 14))}deg)`;
    onHover(seatAt(e.clientX, e.clientY));
  };
  return (
    <div ref={ref} className={"fl-stagecard" + (mine ? " mine" : "") + (phase === "pre" && beat?.t === "draw" && beat.out === "bust" ? " clash" : "")} style={{ "--flip": flipMs(beat) + "ms" } as React.CSSProperties}
      onPointerDown={mine ? (e) => { drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; e.currentTarget.setPointerCapture(e.pointerId); } : undefined}
      onPointerMove={mine ? move : undefined} onPointerUp={mine ? (e) => end(e, true) : undefined} onPointerCancel={mine ? (e) => end(e, false) : undefined}>
      <div className="flip" ref={inner}><CardFace card={c.card} size="lg" /><CardBack size="lg" className="rear" /></div>
    </div>
  );
}

/* ---------- 被撕掉、被清掉的牌，飞出桌面 ---------- */
interface Ghost { id: string; card: Card; box: Box; k: number; torn: boolean }
function GhostView({ g }: { g: Ghost }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, side = g.k % 2 ? 1 : -1;
    if (g.torn) {
      Array.from(el.children).forEach((half, k) => (half as HTMLElement).animate([{ transform: "none", opacity: 1 }, { transform: `translate(${k ? 10 : -10}%, -6%) rotate(${k ? 7 : -7}deg)`, opacity: 1, offset: 0.25 }, { transform: `translate(${k ? 90 : -90}%, 260%) rotate(${k ? 85 : -85}deg)`, opacity: 0 }], { duration: 820, easing: "cubic-bezier(.4,0,.8,.7)", fill: "forwards" }));
    } else el.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${side * 40}%, -90%) rotate(${side * 40}deg) scale(1.12)`, opacity: 1, offset: 0.35 }, { transform: `translate(${side * (150 + g.k * 34)}%, 240%) rotate(${side * 210}deg) scale(.8)`, opacity: 0 }], { duration: 900, delay: g.k * 55, easing: "cubic-bezier(.3,.3,.6,1)", fill: "both" });
  }, []);
  const face = <CardFace card={g.card} size={g.box.w < 34 ? "xs" : "md"} />;
  return <span ref={ref} className="fv-ghost" style={{ left: g.box.x, top: g.box.y, "--gw": g.box.w + "px" } as React.CSSProperties}>{g.torn ? <><i className="l">{face}</i><i className="r">{face}</i></> : face}</span>;
}

interface Note { id: number; kind: string; title: string; sub?: string; big: boolean }
const VERB = { steal: "偷走", swap: "对调", toss: "弃掉" } as const;

/* ---------- 牌桌 ---------- */
export function Table({ room, s, scene }: { room: Room; s: FVSnapshot; scene: Scene }) {
  const { v, beat, phase, card, aside } = scene;
  const me = v.me, mine = v.players[me], pd = v.pending, idle = !beat;
  const myTurn = idle && v.waiting.includes(me) && !pd, myPick = idle && pd?.seat === me;
  const root = useRef<HTMLElement>(null), statusRef = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), sparks = useRef<Sparks | null>(null);
  const { turnFlash } = useTurnAlert(myTurn || myPick, { bannerRef: statusRef, sound: false });
  const name = (i: number) => (i === me ? "你" : short(v.players[i].name));
  const left = useLeft(s.deadline, room.offset.current), wide = useWide();
  const [sheet, setSheet] = useState<Tab | null>(null);
  const [menu, setMenu] = useState(false);
  const [afk, setAfk] = useState<number | null>(null);
  const [emo, setEmo] = useState(false);
  useScrollTop("table");
  const [note, setNote] = useState<Note | null>(null);
  const [mood, setMood] = useState<{ m: Mood; t: number }>({ m: "play", t: 0 });
  const [aim, setAim] = useState<number | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const n = v.players.length, others = Array.from({ length: n - 1 }, (_, k) => (me + 1 + k) % n);

  /* ---- 轮到我挑牌、塞牌 ---- */
  const step = `${v.trail.at(-1)?.n ?? 0}${pd?.type ?? ""}`;
  const tool = myPick ? toolOf(v) : null, canHand = myPick && pd?.type === "GIVE", revenge = myPick && pd?.type === "REVENGE";
  // 自己用（在桌上挑牌），还是交给别人用
  const [mode, setMode] = useState<"use" | "hand">("use");
  const [picks, setPicks] = useState<Choice[]>([]);
  const [zoom, setZoom] = useState<number | null>(null);
  useEffect(() => { setMode("use"); setPicks([]); setZoom(null); setAim(null); }, [step]);
  const using = !!tool && mode === "use", handing = revenge || (canHand && !using);
  const opts = using ? pickOptions(v, me, tool) : [], need = tool === "swap" ? 2 : 1, ready = using && picks.length === need;
  const fate = ready ? fateOf(v, tool, picks) : [];
  const toggle = (c: Choice) => {
    if (!opts.some((o) => same(o, c))) return;
    haptic("tap"); flSound("grab");
    setPicks((list) => {
      if (list.some((x) => same(x, c))) return list.filter((x) => !same(x, c));
      const keep = list.filter((x) => need === 2 && x.seat !== c.seat);
      return [...keep.slice(-(need - 1) || keep.length), c];
    });
  };
  const tapCards = (i: number) => (e: React.MouseEvent<HTMLElement>) => {
    const el = nearest(e.currentTarget, e.clientX, e.clientY);
    if (!el) return;
    // 牌太小点不准，先放大这个人的牌
    if (el.offsetWidth < 32 && i !== me) setZoom(i); else toggle(choiceOf(el));
  };
  /** 交给这个人会怎样 */
  const giveNote = (i: number) => {
    const p = v.players[i], c = card?.card;
    if (revenge) return `扣 ${FLIP7_BONUS} 分`;
    if (!c) return "给";
    if (isMod(c)) return `${pts(p.points)} → ${pts(roundPoints({ ...p, mods: [...p.mods, c] }, v.brutal))}`;
    if (c === "one" || c === "four") return p.line.length ? `爆牌 ${Math.round(riskOf(v.unseen, p.line) * 100)}%${c === "four" ? " 起" : ""}` : "面前没牌";
    return "给" + (n > 5 && !wide ? "" : " " + short(p.name));
  };

  /* ---- 谁是现在的主角：灯亮几道、指针指多少都跟着他 ---- */
  const f4Seat = beat?.t === "draw" && beat.f4 !== undefined ? beat.seat : idle && v.four ? v.four.seat : null;
  const f4Left = beat?.t === "draw" ? beat.f4 ?? 0 : v.four?.left ?? 0;
  const focus = beat ? (beat.t === "give" ? beat.to : "seat" in beat ? beat.seat : null) : pd ? pd.seat : v.waiting[0] ?? null;
  const who = focus === null ? null : v.players[focus];
  const lit = who ? (who.status === "bust" ? 0 : Math.min(7, who.line.length)) : 0;

  /* ---- 出牌 ---- */
  const deckRef = useRef<HTMLButtonElement>(null), dropped = useRef<Box | null>(null), sent = useRef(false);
  const [lift, setLift] = useState(false);
  const locked = mustHit(mine), canHit = myTurn && !room.pending, canStay = canHit && !locked && mine.line.length + mine.mods.length > 0;
  const send = (a: Parameters<Room["act"]>[0], after?: () => void) => { if (sent.current) return; sent.current = true; haptic("tap"); void room.act(a).finally(() => { sent.current = false; after?.(); }); };
  const hit = (from?: Box | null) => {
    if (!canHit || sent.current) return;
    dropped.current = from ?? null; setLift(true); flSound("grab");
    send({ type: "HIT" }, () => setLift(false));
  };
  const stay = () => { if (canStay) send({ type: "STAY" }); };
  const hand = (i: number) => {
    if (!myPick || !pd || pd.type === "PICK") return;
    if (pd.type === "REVENGE") return send({ type: "REVENGE", target: i === me ? null : i });
    if (pd.options.includes(i)) { setAim(null); send({ type: "GIVE", target: i }); }
  };
  const confirm = () => { if (ready) send({ type: "PICK", picks }); };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.repeat || sheet || menu || afk !== null || zoom !== null || (e.target as Element)?.closest?.("input, textarea, button, a, summary")) return;
      if (e.code === "Space") { e.preventDefault(); hit(); } else if (e.code === "Enter") confirm(); else if (e.code === "KeyS" && !e.ctrlKey && !e.metaKey) stay();
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  });
  // 按住牌堆把最上面那张拖出来，松手就翻
  const pull = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null), eat = useRef(0);
  const top = () => deckRef.current!.querySelector<HTMLElement>(".d1")!;
  const pullEnd = (e: React.PointerEvent, go: boolean) => {
    const d = pull.current;
    if (!d || d.id !== e.pointerId) return;
    pull.current = null;
    if (!d.on) return;
    eat.current = Date.now() + 80;
    const el = top(), b = boxOf(el), was = el.style.transform, far = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 46;
    el.style.transform = "";
    if (go && far && canHit) return hit(b);
    if (!reducedMotion()) el.animate([{ transform: was }, { transform: "none" }], { duration: 240, easing: "cubic-bezier(.2,1.4,.4,1)" });
  };

  /* ---- 演出：每一步开始和落桌各触发一次 ---- */
  const shot = useRef<Shot>(new Map()), stageBox = useRef<Box | null>(null), done = useRef("");
  const q = (sel: string) => root.current?.querySelector<HTMLElement>(sel) ?? null;
  const seatEl = (i: number) => q(`[data-seat="${i}"]`), tidEl = (id: string) => q(`[data-tid="${id}"]`);
  const at = (el: Element | null) => boxOf(el) ?? { x: innerWidth / 2, y: innerHeight / 2, w: 80 };
  useEffect(() => { sparks.current = new Sparks(cv.current!); return () => sparks.current?.stop(); }, []);

  useLayoutEffect(() => {
    const r = root.current;
    if (!r) return;
    const before = shot.current, now = shoot(r);
    // 新落桌的牌从台上飞来；发牌直接从牌堆飞；偷来换来的牌从原主面前飞来；同一排里让位的牌滑一下
    if (beat && phase === "post" && !reducedMotion()) {
      const deck = boxOf(q("[data-deck] .d1")), moves = new Map(movesOf(beat)), dealt = beat.t === "draw" && beat.deal && !preMs(beat);
      for (const el of Array.from(r.querySelectorAll<HTMLElement>("[data-tid]"))) {
        const id = el.dataset.tid!, was = before.get(id), to = now.get(id)!, src = moves.get(id), far = was && to ? Math.hypot(was.x - to.x, was.y - to.y) : 0;
        if (src && before.get(src)) flyIn(el, before.get(src)!, { dur: 620, arc: 46, spin: 14 });
        else if (!was) { const a = dealt ? deck : stageBox.current ?? deck; if (a) flyIn(el, a, { dur: dealt ? 300 : 360, arc: 14, spin: 6 }); }
        else if (far > 2 && far < 400) flyIn(el, was, { dur: 240, arc: 0 });
      }
      const gone = goneOf(beat).flatMap((id, k): Ghost[] => { const box = before.get(id); return box ? [{ id: beat.n + id, card: id.split(":")[1] as Card, box, k, torn: beat.t === "toss" }] : []; });
      if (gone.length) setGhosts(gone);
    }
    shot.current = now;
  }, [scene]);
  useEffect(() => { if (!ghosts.length) return; const t = setTimeout(() => setGhosts([]), 1500); return () => clearTimeout(t); }, [ghosts]);

  useEffect(() => {
    const key = beat ? beat.n + phase : "idle" + step;
    if (done.current === key) return;
    done.current = key;
    if (!beat) { setMood((m) => (m.m === "play" && !v.four ? m : { m: v.four ? "flip3" : "play", t: m.t + 1 })); if (myTurn || myPick) flSound("tick"); return; }
    const fx = sparks.current!, set = (m: Mood) => setMood((x) => ({ m, t: x.t + 1 }));
    const say = (kind: string, title: string, sub: string | undefined, big: boolean) => setNote({ id: beat.n, kind, title, sub, big });
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, f: () => void) => { timers.push(setTimeout(f, ms)); };
    const pre = preMs(beat), keepBox = () => later(pre - 12, () => { stageBox.current = boxOf(q(".fl-stagecard")); });
    if (phase === "pre") {
      stageBox.current = null;
      if (beat.t === "draw") {
        const d = flipMs(beat);
        set(beat.f4 !== undefined ? "flip3" : "play");
        flSound("draw"); if (d > 500) flSound("roll");
        later(d * 0.8, () => {
          flSound("flip");
          const b = at(q(".fl-stagecard"));
          fx.burst(b.x, b.y, { n: d > 500 ? 18 : 9, colors: ["#fff3cf", isNumber(beat.card) ? NUM_COLOR[numValue(beat.card)] : "#ff5a3a"], speed: 300, g: 260, life: 420, w: b.w, h: b.w * 1.3 });
          if (isMod(beat.card)) flSound("minus"); else if (!isNumber(beat.card)) flSound("action"); else if (beat.card === "n0") flSound("zero"); else if (beat.card === "l13" && beat.out !== "bust") flSound("lucky"); else if (beat.card === "u7") flSound("laugh");
        });
        // 撞上同一个数字：台上的牌朝那张冲过去；其他牌到点再起飞
        const hitAt = twinOf(beat);
        if (hitAt) later(pre - 260, () => { const el = q(".fl-stagecard"), to = boxOf(tidEl(hitAt)); if (el && to) flyTo(el, to, { dur: 255, k: 1.25, spin: -8 }); });
        keepBox();
      } else if (beat.t === "give") {
        flSound("action");
        const el = q(".fl-stagecard"), b = at(seatEl(beat.to));
        if (el) flyTo(el, { ...b, w: Math.min(64, boxOf(el)?.w ?? 64) }, { dur: 540, spin: 10 });
        keepBox();
      } else if (isPickBeat(beat)) {
        // 行动牌扑向要动的那张，先点亮再动手
        flSound(beat.t === "steal" ? "laugh" : "action");
        const el = q(".fl-stagecard"), to = boxOf(tidEl(marksOf(beat)[0]));
        if (el && to) later(pre - 330, () => flyTo(el, { ...to, w: Math.max(to.w, 44) }, { dur: 320, spin: beat.t === "toss" ? 18 : -12 }));
      }
      return () => timers.forEach(clearTimeout);
    }

    const seat = beat.t === "give" ? beat.to : "seat" in beat ? beat.seat : null, el = seat === null ? null : seatEl(seat), b = at(el), self = seat === me;
    const rect = el?.getBoundingClientRect(), W = rect?.width ?? 100, H = rect?.height ?? 60;
    /** 一张牌落到 i 面前之后：爆牌、清场、凑满 7 张各有一套；返回有没有演 */
    const landed = (i: number, c: Card, out: Landed, wait: number) => {
      const mineToo = i === me, panel = seatEl(i);
      if (out === "bust") later(wait, () => {
        set("bust"); flSound("bust"); shake(mineToo ? q(".fl-stagewrap") : panel, mineToo ? 11 : 9, 480); if (mineToo) haptic("error");
        const x = at(tidEl(`${i}:bust`));
        fx.burst(x.x, x.y, { n: 40, colors: ["#ff5a48", "#ffb04a", "#fff3cf"], speed: 520, life: 620, g: 760, size: 6 }); fx.ring(x.x, x.y, 130, "#ff8a6a");
        say("bust", mineToo ? "爆牌！" : `${name(i)}爆牌！`, `又来一张 ${numValue(c)}`, mineToo);
      });
      if (out === "wipe") later(wait, () => {
        set("bust"); flSound("wipe"); shake(mineToo ? q(".fl-stagewrap") : panel, 9, 520); if (mineToo) haptic("error");
        const x = at(panel); fx.burst(x.x, x.y, { n: 30, colors: ["#b77be0", "#ffcf5a", "#f3e0ff"], kind: "paper", speed: 460, life: 900, g: 700, size: 6, w: W * 0.7 });
        say("wipe", "倒霉 7", `${name(i)}面前的牌全没了，只剩这张 7`, mineToo);
      });
      if (out === "flip7") later(wait, () => {
        set("flip7"); flSound("flip7"); if (mineToo) haptic("success");
        say("flip7", "FLIP 7", `${name(i)}凑满 7 张${v.brutal ? "" : `，额外 +${FLIP7_BONUS}`}`, true);
        Array.from(panel?.querySelectorAll<HTMLElement>(".fl-opp-line [data-tid], .fl-slots [data-tid]") ?? []).forEach((x, k) => {
          if (!reducedMotion()) x.animate([{ transform: "none" }, { transform: "translateY(-34%) scale(1.18)", offset: 0.4 }, { transform: "none" }], { duration: 420, delay: 360 + k * 110, easing: "ease-out" });
          later(420 + k * 110, () => { const p = at(x); fx.burst(p.x, p.y, { n: 8, colors: [ARCH[k % 7], "#fff"], speed: 300, g: 300 }); });
        });
        const bw = root.current!.getBoundingClientRect();
        for (const d of [900, 1500, 2100]) later(d, () => { for (const side of [0, 1]) fx.burst(bw.left + bw.width * side, bw.top + bw.height * 0.62, { n: 44, colors: ["#ffc93c", "#ff2c48", "#8fe05a", "#fff3cf", "#b77be0"], kind: "paper", up: side ? -2.2 : -0.94, spread: 0.9, speed: 1050, g: 640, drag: 1.5, life: 2300, size: 6 }); });
      });
      return out !== "keep";
    };
    switch (beat.t) {
      case "round": set("play"); flSound("round"); say("round", `第 ${beat.round} 轮`, `${name(beat.dealer)}坐庄 · 先到 ${v.target} 分${v.brutal ? " · 残酷模式" : ""}`, true); break;
      case "shuffle": flSound("draw"); say("round", "洗牌", "弃牌堆洗成新牌堆", false); break;
      case "end": set(beat.flip7 === null ? "play" : "win"); if (beat.flip7 === null) { flSound("end"); say("round", "本轮结束", "算分", true); } break;
      case "stay": set("play"); flSound("stay"); fx.burst(b.x, b.y - H * 0.2, { n: 14, colors: ["#ffc93c", "#fff3cf"], kind: "star", speed: 200, g: 380, size: 6, w: W * 0.7 }); if (self) haptic("success"); break;
      case "void": flSound("toss"); say("round", `【${cardName(beat.card)}】没处可用`, "直接弃掉", false); break;
      case "give": {
        const p = v.players[beat.to], by = beat.seat === beat.to ? "" : `${name(beat.seat)}给的`;
        shake(el, isMod(beat.card) ? 6 : 7, 340); if (self) haptic("turn");
        if (isMod(beat.card)) {
          flSound("minus");
          fx.burst(b.x, b.y, { n: 20, colors: ["#e4402f", "#ffb59a", "#7f1219"], kind: "paper", speed: 300, g: 720, size: 5, w: W * 0.4 });
          say("minus", `${name(beat.to)} ${cardName(beat.card)}`, `${by ? by + " · " : ""}本轮 ${pts(p.points)} 分`, self && beat.seat !== me);
        } else {
          fx.ring(b.x, b.y, W * 0.55, "#ff7a4a");
          if (beat.card === "four") set("flip3");
          flSound(beat.card === "four" ? "flip3" : "grab");
          // 轮到自己被坑时弹大字，只写牌名，免得折行
          const what = { one: "再翻一张就停牌", four: "必须连翻四张", swap: "挑两张牌对调", steal: "挑一张牌偷走", toss: "挑一张牌弃掉" }[beat.card as "one"];
          if (self) say(beat.card, cardName(beat.card), `${by ? by + "，" : ""}${what}`, true); else say(beat.card, `${name(beat.to)}：${cardName(beat.card)}`, by || what, false);
        }
        break;
      }
      case "steal": {
        flSound("steal"); shake(seatEl(beat.from), 6, 320); if (beat.from === me) haptic("error"); else if (self) haptic("success");
        if (!landed(beat.seat, beat.card, beat.out, 640)) say("steal", `${name(beat.seat)}偷走 ${cardName(beat.card)}`, `原来是${name(beat.from)}的`, beat.from === me);
        later(600, () => { const x = at(tidEl(`${beat.seat}:${beat.card}`)); fx.burst(x.x, x.y, { n: 12, colors: ["#b77be0", "#ffcb4d", "#fff"], kind: "star", speed: 230, g: 300, size: 5 }); });
        break;
      }
      case "swap": {
        flSound("swap"); if (beat.a.seat === me || beat.b.seat === me) haptic("turn");
        const x = landed(beat.b.seat, beat.a.card, beat.outA, 640), y = landed(beat.a.seat, beat.b.card, beat.outB, x ? 1100 : 640);
        if (!x && !y) say("swap", "对调", `${name(beat.a.seat)}的 ${cardName(beat.a.card)} 换 ${name(beat.b.seat)}的 ${cardName(beat.b.card)}`, beat.a.seat === me || beat.b.seat === me);
        break;
      }
      case "toss": {
        flSound("toss"); shake(seatEl(beat.from), 6, 320); if (beat.from === me && !self) haptic("error");
        const x = shot.current && at(seatEl(beat.from)); fx.burst(x.x, x.y, { n: 16, colors: ["#f6e6c8", "#ffcb4d", "#b9a582"], kind: "paper", speed: 260, g: 700, size: 4, w: W * 0.3 });
        say("toss", `${cardName(beat.card)} 被弃掉`, beat.from === beat.seat ? `${name(beat.seat)}扔了自己的牌` : `${name(beat.seat)}扔了${name(beat.from)}的牌`, beat.from === me && !self);
        break;
      }
      case "revenge":
        if (beat.to === null) { flSound("win"); say("round", `${name(beat.seat)} +${FLIP7_BONUS}`, "凑满 7 张的奖励", beat.seat === me); }
        else { flSound("laugh"); set("bust"); const x = seatEl(beat.to), c = at(x); shake(beat.to === me ? q(".fl-stagewrap") : x, 11, 520); fx.burst(c.x, c.y, { n: 40, colors: ["#ff2c48", "#ffb04a", "#7f1219"], speed: 480, life: 700, g: 700, size: 6 }); say("minus", `${name(beat.to)} −${FLIP7_BONUS}`, `${name(beat.seat)}的报复`, true); if (beat.to === me) haptic("error"); }
        break;
      case "draw": {
        const p = v.players[beat.seat];
        if (beat.out === "keep") {
          later(beat.deal ? 200 : 300, () => flSound(beat.deal ? "deal" : "land", p.line.length));
          if (!beat.deal || isSpecial(beat.card)) later(320, () => { const c = at(tidEl(`${beat.seat}:${beat.card}`)); fx.burst(c.x, c.y, { n: 6 + p.line.length * 2, colors: [ARCH[Math.min(6, Math.max(0, p.line.length - 1))], "#fff3cf"], speed: 230, g: 420, life: 460 }); });
          if (beat.card === "n0") say("zero", self ? "你拿到归零" : `${name(beat.seat)}拿到归零`, "凑不满 7 张就是 0 分，不能自己停牌", self);
          if (beat.card === "l13") say("lucky", self ? "你拿到幸运 13" : `${name(beat.seat)}拿到幸运 13`, "可以再收一张 13", self);
          if (self && !beat.deal) haptic("tap");
        } else if (beat.out !== "hold" && beat.out !== "defer") landed(beat.seat, beat.card, beat.out, 0);
      }
    }
    return () => timers.forEach(clearTimeout);
  }, [scene]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), note.kind === "flip7" ? 3300 : note.kind === "bust" || note.kind === "wipe" ? 1450 : 1150); return () => clearTimeout(t); }, [note]);

  /* ---- 一行话说清现在 ---- */
  const myRisk = riskOf(v.unseen, mine.line), risk = Math.round(myRisk * 100);
  const sum = fate.map((f) => `${name(f.seat)} ${f.text}`).join("，");
  let title = "", hint = "";
  if (revenge) { title = "你凑满 7 张了！"; hint = `自己 +${FLIP7_BONUS}，或者点一个人让他 −${FLIP7_BONUS}`; }
  else if (using) {
    const nm = (c: Choice) => `${name(c.seat)}的 ${cardName(c.card)}`;
    title = !picks.length ? { steal: "偷谁的哪张牌？", swap: "挑两个人的牌对调", toss: "弃掉桌上哪张牌？" }[tool] : tool === "swap" ? (ready ? `${nm(picks[0])} 换 ${nm(picks[1])}` : `${nm(picks[0])}，换谁的？`) : `${VERB[tool]}${nm(picks[0])}`;
    hint = ready ? sum : canHand ? "点亮着的牌；也可以把这张牌交给别人用" : pd?.type === "PICK" ? "别人交给你的，必须用掉" : "点亮着的牌";
  } else if (handing && card) { title = `【${cardName(card.card)}】给谁？`; hint = isMod(card.card) ? (v.brutal ? "点一个人或把牌拖过去，爆了牌的也行" : "点一个没爆牌的人，或把牌拖过去") : CARD_TEXT[card.card as keyof typeof CARD_TEXT] ?? ""; }
  else if (myTurn) { title = locked ? "你有归零，只能继续翻" : mine.line.length ? "再来一张，还是见好就收？" : "轮到你了"; hint = locked ? `再凑 ${SEVEN - mine.line.length} 张就是 FLIP 7` : mine.line.length ? (wide ? "点牌堆或按空格翻牌，按 S 停牌" : "点牌堆，或把牌拖出来翻") : "第一张不会爆，放心翻"; }
  else if (pd && idle) { title = pd.type === "REVENGE" ? `${name(pd.seat)}凑满 7 张` : pd.type === "PICK" ? `${name(pd.seat)}用【${cardName(pd.card)}】` : `${name(pd.seat)}翻到【${cardName(pd.card)}】`; hint = pd.type === "REVENGE" ? "正在选加分还是报复…" : pd.type === "PICK" ? "正在挑牌…" : "正在想给谁…"; }
  else if (beat?.t === "draw") { title = phase === "pre" && beat.out !== "keep" ? `${name(beat.seat)}翻牌…` : `${name(beat.seat)}翻到 ${cardName(beat.card)}`; if (beat.f4 !== undefined) hint = `翻四张，还剩 ${beat.f4} 张`; else if (beat.one) hint = "再来一张，翻完就停牌"; else if (beat.deal) hint = "发牌"; }
  else if (beat?.t === "give") title = `【${cardName(beat.card)}】给了${name(beat.to)}`;
  else if (beat && isPickBeat(beat)) title = `${name(beat.seat)}用【${cardName(beat.t)}】`;
  else if (beat?.t === "stay") title = `${name(beat.seat)}停牌，${pts(v.players[beat.seat].points)} 分`;
  else if (beat) title = beat.t === "end" ? "本轮结束" : beat.t === "revenge" ? "FLIP 7" : "发牌";
  else if (v.waiting.length) title = `轮到${name(v.waiting[0])}`;
  if (!hint && !myTurn && !myPick) hint = mine.status === "active" ? `你本轮 ${pts(mine.points)} 分，还在场` : mine.status === "bust" ? `你爆牌了，本轮 ${pts(mine.points)} 分` : mine.status === "flip7" ? `凑满 7 张，本轮 ${pts(mine.points)} 分` : `你停在 ${pts(mine.points)} 分，但还会被人动手脚`;

  const slots = Array.from({ length: SEVEN }, (_, k) => sortLine(mine.line)[k]);
  const isHost = s.mySeat === s.hostId, needVotes = (t: number) => Math.max(1, Math.floor(s.players.filter((p, i) => i !== t && !p.bot).length / 2) + 1);
  const vote = async (a: Parameters<Room["act"]>[0]) => { await room.act(a); setAfk(null); };
  const twin = phase === "pre" ? twinOf(beat) : null, marks = phase === "pre" ? marksOf(beat) : [];
  const mark = (id: string) => (id === twin ? "twin" : marks.includes(id) ? "marked" : using && opts.some((o) => idOf(o) === id) ? "pickable" + (picks.some((x) => idOf(x) === id) ? " picked" : "") : "");
  const giveable = (i: number) => (handing && (pd!.options as number[]).includes(i) ? giveNote(i) : null);
  const hotSeats = beat ? [focus, ...("p" in beat ? beat.p.map((x) => x.seat) : [])] : [];
  const dialSeat = focus !== null && v.players[focus].status === "active" ? focus : null;
  const opp = (i: number) => <Opponent key={i} v={v} rp={s.players[i]} i={i} give={giveable(i)} mark={mark} pickable={using && opts.some((o) => o.seat === i)} hot={hotSeats.includes(i) || aim === i} turn={focus === i} onClick={(e) => (using ? tapCards(i)(e) : hand(i))} onAfk={() => setAfk(i)} emo={room.emotes.filter((x) => x.seat === i).at(-1)?.emoji} />;
  // 宽屏：左右两列，人数是单数时多出来的一位坐正上方
  const m = others.length, side = Math.floor(m / 2);
  const cols = { l: others.slice(0, side).reverse(), t: others.slice(side, m - side), r: others.slice(m - side) };
  const deckN = Math.min(6, Math.ceil(v.deckCount / 18));
  const cardFrom = () => { const d = dropped.current; dropped.current = null; return beat?.t === "draw" ? d ?? boxOf(q("[data-deck] .d1")) : card ? boxOf(seatEl(card.seat)) : null; };
  const selfNote = !card ? "" : isMod(card.card) ? `本轮 ${giveNote(me)} 分` : card.card === "one" ? `${giveNote(me)}，然后停牌` : giveNote(me);

  return (
    <div className="fl-world fv">
      <Lights mood={mood.m} tick={mood.t} lit={lit} anchor=".fl-center" dir={STAGE} />
      <main ref={root} className={"fl-app fl-game" + (wide ? " wide" : "") + (myTurn || myPick ? " acting" : "") + (handing ? " choosing" : "") + (using ? " picking" : "")} data-n={m}>
        <div className="fl-stagewrap">
          <header className="fl-topbar">
            <button className="fl-tb" data-testid="fv-menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg><span>菜单</span></button>
            <div className="fl-tb-mid"><b>第 {v.round} 轮</b><span>先到 {v.target} 分</span>{v.brutal && <em className="fv-brutal">残酷</em>}</div>
            <button className="fl-tb" onClick={() => setSheet("log")}><svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></svg><span>记录</span></button>
            {menu && <div className="fl-menu-back" onClick={() => setMenu(false)} />}
            <div className="fl-tools" data-open={menu || undefined}>
              <button className="fl-tool" onClick={() => { setMenu(false); setSheet("rules"); }}>怎么玩</button>
              <button className="fl-tool" onClick={() => { setMenu(false); setSheet("odds"); }}>剩余牌</button>
              <button className="fl-tool" onClick={() => { setMenu(false); setSheet("menu"); }}>声音和震动</button>
              <a className="fl-tool" href="/">回到游戏大厅</a>
            </div>
          </header>
          {s.vote && (
            <div className="fl-afk-vote" data-testid="fv-afk-vote" role="status">
              {s.vote.target === me ? (
                <><span className="fl-afk-vote-msg">大家觉得你可能挂机了…</span><button className="fl-afk-btn pri" data-testid="fv-afk-here" disabled={room.pending} onClick={() => void vote({ type: "VOTE_NO" })}>我还在！</button></>
              ) : (
                <>
                  <span className="fl-afk-vote-msg">{short(s.players[s.vote.by]?.name ?? "")} 发起投票：让人机接替 {short(s.players[s.vote.target]?.name ?? "")}（{s.vote.yes.length}/{s.vote.need}）</span>
                  <div className="fl-afk-vote-acts">
                    {s.vote.by === me ? <button className="fl-afk-btn" data-testid="fv-afk-cancel" disabled={room.pending} onClick={() => void vote({ type: "VOTE_NO" })}>撤回</button>
                      : s.vote.yes.includes(me) ? <button className="fl-afk-btn" data-testid="fv-afk-no" disabled={room.pending} onClick={() => void vote({ type: "VOTE_NO" })}>改为不同意</button>
                      : <button className="fl-afk-btn pri" data-testid="fv-afk-yes" disabled={room.pending} onClick={() => void vote({ type: "VOTE_KICK", seat: s.vote!.target })}>同意</button>}
                  </div>
                </>
              )}
            </div>
          )}

          {wide ? (
            <>
              <section className={"fl-opps l c" + cols.l.length} aria-label="左边的玩家">{cols.l.map(opp)}</section>
              {cols.t.length > 0 && <section className="fl-opps t" aria-label="对面的玩家">{cols.t.map(opp)}</section>}
              <section className={"fl-opps r c" + cols.r.length} aria-label="右边的玩家">{cols.r.map(opp)}</section>
            </>
          ) : <section className={"fl-opps one n" + m} aria-label="其他玩家">{others.map(opp)}</section>}

          <section className="fl-center">
            <div className="fl-play">
              <button ref={deckRef} data-deck data-testid="fv-deck" className={"fl-deck" + (canHit ? " ready" : "") + (lift ? " lift" : "")} aria-label={canHit ? "翻一张牌" : "查看剩余牌"}
                onClick={() => { if (Date.now() < eat.current) return; if (canHit) hit(); else setSheet("odds"); }}
                onPointerDown={(e) => { if (canHit) { pull.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; e.currentTarget.setPointerCapture(e.pointerId); } }}
                onPointerMove={(e) => { const d = pull.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.on && Math.hypot(dx, dy) < 8) return; if (!d.on) flSound("grab"); d.on = true; top().style.transform = `translate(${dx}px,${dy}px) rotate(${Math.max(-12, Math.min(12, dx / 10))}deg)`; }}
                onPointerUp={(e) => pullEnd(e, true)} onPointerCancel={(e) => pullEnd(e, false)}>
                {Array.from({ length: deckN }, (_, k) => <CardBack key={k} size="lg" className={k === deckN - 1 ? "d1" : "dx"} style={{ "--k": deckN - 1 - k } as React.CSSProperties} />)}
                {!deckN && <span className="fl-deck-none" />}
                <small>{canHit ? "点我翻牌" : `牌堆 ${v.deckCount}`}</small>
              </button>
              <div className="fl-spot">
                {dialSeat !== null && !card ? <Dial value={riskOf(v.unseen, v.players[dialSeat].line)} safe={!v.players[dialSeat].line.length} label={dialSeat === me ? "你再翻会爆" : `${name(dialSeat)}再翻会爆`} note={v.players[dialSeat].line.length ? `已有 ${v.players[dialSeat].line.length} 张数字` : "第一张随便翻"} onOpen={() => setSheet("odds")} /> : <span className="fl-spot-ring" />}
                {card && <StageCardView key={card.key} c={card} beat={beat} phase={phase} mine={canHand} from={cardFrom} onGrab={() => setMode("hand")} onDrop={hand} onHover={setAim} />}
              </div>
            </div>
            {f4Seat !== null ? (
              <div className="fl-f3" aria-live="polite"><b>{name(f4Seat)}翻四张</b><span>{[0, 1, 2, 3].map((k) => <i key={k} className={k < 4 - f4Left ? "on" : ""} />)}</span>{aside.map((c, k) => <CardFace key={k} card={c} size="xs" />)}</div>
            ) : aside.length > 0 && <div className="fl-f3 rest"><b>接着处理</b>{aside.map((c, k) => <CardFace key={k} card={c} size="xs" />)}</div>}
          </section>

          <section ref={statusRef} className={"fl-status" + (myTurn || myPick ? " mine" : "") + (using ? " pick" : "") + (turnFlash ? " feel-turn-flash" : "")} data-testid="fv-status">
            <div><b>{title}</b>{ready ? <p className="fv-fate">{fate.map((f: Fate) => <span key={f.seat} className={f.tone}>{name(f.seat)} {f.text}</span>)}</p> : hint && <p>{hint}</p>}</div>
            {left !== null && (myTurn || myPick) && <Ring left={left} total={myPick ? 40 : 45} hurry={left <= 10} />}
          </section>

          <section className={`fl-me st-${mine.status}${handing && giveable(me) !== null ? " can" : ""}${using && opts.some((o) => o.seat === me) ? " canpick" : ""}${hotSeats.includes(me) || aim === me ? " hot" : ""}`} data-seat={me} data-testid="fv-me" onClick={using ? tapCards(me) : undefined}>
            <div className="fl-me-head">
              <span className="fl-av" style={{ "--c": AV[me % AV.length] } as React.CSSProperties}>{nameInitial(short(mine.name))}{v.dealer === me && <i className="fl-dealer">庄</i>}</span>
              <span className="fl-me-id"><b>{short(mine.name)}</b><Total scores={v.players.map((x) => x.score)} seat={me} target={v.target} format={pts} mine /></span>
              <span className="fl-me-mods" data-k={mine.mods.length}>{mine.mods.map((c) => <CardFace key={c} card={c} size="sm" tid={`${me}:${c}`} className={mark(`${me}:${c}`)} />)}</span>
              <span className="fl-me-score"><small>本轮</small><b><RollingNumber value={mine.points} format={pts} /></b></span>
            </div>
            <div className="fl-slots" aria-label="我的数字牌">
              {slots.map((c, k) => (
                <span key={c ?? "e" + k} className={"fl-slot" + (c ? " on" : "")} style={{ "--a": ARCH[k] } as React.CSSProperties}>
                  {c ? <CardFace card={c} size="md" tid={`${me}:${c}`} className={mark(`${me}:${c}`)} /> : mine.status === "bust" && mine.bustCard && k === mine.line.length ? <CardFace card={mine.bustCard} size="md" className="bust" tid={`${me}:bust`} /> : <i>{k + 1}</i>}
                </span>
              ))}
            </div>
            {mine.status !== "active" && <span className={"fl-stamp s-" + mine.status}>{STATUS[mine.status]}</span>}
          </section>

          <footer className="fl-actbar">
            {using ? (
              <div className={"fl-choice" + (canHand ? "" : " solo")}>
                {canHand && <button className="fl-stay" data-testid="fv-hand" onClick={() => { setMode("hand"); setPicks([]); }}><b>交给别人</b><small>让他来用</small></button>}
                <button className={"fl-hit" + (fate.some((f) => f.seat === me && f.tone === "bust") ? " danger" : "")} data-testid="fv-confirm" disabled={!ready || room.pending} onClick={confirm}><b>{VERB[tool]}</b><small>{ready ? (fate.some((f) => f.seat === me && f.tone === "bust") ? "你会爆牌" : "确定") : need === 2 ? `挑两个人各一张（${picks.length}/2）` : "先点一张牌"}</small></button>
              </div>
            ) : revenge ? (
              <button className="fl-target self" data-testid={"fv-target-" + me} disabled={room.pending} onClick={() => hand(me)}><b>自己 +{FLIP7_BONUS}</b><small>或者点上面的人，让他 −{FLIP7_BONUS}</small></button>
            ) : handing ? (
              tool ? <button className="fl-target self" data-testid="fv-use" onClick={() => setMode("use")}><b>还是自己用</b><small>回到桌上挑牌</small></button>
                : giveable(me) !== null ? <button className="fl-target self" data-testid={"fv-target-" + me} disabled={room.pending} onClick={() => hand(me)}><b>{card && isMod(card.card) ? "自己留下" : "给自己"}</b><small>{selfNote}</small></button>
                : <p className="fl-pickhint">点上面发亮的人</p>
            ) : myTurn ? (
              <div className="fl-choice">
                <button className="fl-stay" data-testid="fv-stay" disabled={!canStay} onClick={stay}><b>停牌</b><small>{locked ? "有归零，不能停" : canStay || room.pending ? `停在 ${pts(mine.points)} 分` : "先翻一张再说"}</small></button>
                <button className="fl-hit" data-testid="fv-hit" disabled={room.pending} onClick={() => hit()}><b>要牌</b><small>{mine.line.length ? `爆牌 ${risk}%` : "翻一张"}</small></button>
              </div>
            ) : (
              <div className="fl-idle">
                {emo ? FV_EMOTES.map((e) => <button key={e} className="fl-emobtn" onClick={() => { room.emote(e); setEmo(false); }}>{e}</button>) : <>
                  <button className="fl-chipbtn" onClick={() => setEmo(true)}>发表情</button>
                  <button className="fl-chipbtn" onClick={() => setSheet("odds")}>剩余牌</button>
                  <button className="fl-chipbtn" onClick={() => setSheet("rules")}>怎么玩</button></>}
              </div>
            )}
            {room.error && <p className="fl-error">{room.error}</p>}
          </footer>
          {room.emotes.filter((x) => x.seat === me).slice(-1).map((x) => <span key={x.at} className="fl-emo mine">{x.emoji}</span>)}
        </div>

        {ghosts.map((g) => <GhostView key={g.id} g={g} />)}
        {note && (
          <div className={`fl-fx k-${note.kind}${note.big ? " big" : ""}`} key={note.id} data-n={note.id} aria-hidden="true">
            {note.kind === "flip7" ? <div className="fl-marquee">{[..."FLIP7"].map((c, i) => <b key={i} className={c === "7" ? "seven" : ""} style={{ "--i": i } as React.CSSProperties}>{c}</b>)}</div> : <b>{note.title}</b>}
            {note.sub && <span>{note.sub}</span>}
          </div>
        )}
        <canvas ref={cv} className="fl-sparks" aria-hidden="true" />
        {zoom !== null && using && (
          <div className="fl-sheet-wrap" role="dialog" aria-label="挑牌" data-testid="fv-zoom" onClick={() => setZoom(null)}>
            <div className="fl-sheet fv-zoom" onClick={(e) => e.stopPropagation()}>
              <h3>{tool === "steal" ? "偷" : tool === "swap" ? "换" : "弃"}{name(zoom)}的哪张？</h3>
              <div>{opts.filter((o) => o.seat === zoom).sort((a, b) => numValue(a.card) - numValue(b.card)).map((o) => (
                <button key={o.card} className={picks.some((x) => same(x, o)) ? "on" : ""} onClick={() => { toggle(o); setZoom(null); }}>
                  <CardFace card={o.card} size="md" />
                  {tool === "steal" && wouldBust(mine.line, o.card) && mine.status !== "bust" && <small>会爆</small>}
                </button>
              ))}</div>
              <button className="fl-secondary" onClick={() => setZoom(null)}>再看看别人</button>
            </div>
          </div>
        )}
        {afk !== null && s.players[afk] && (
          <div className="fl-sheet-wrap fl-afk-modal" role="dialog" aria-label="挂机处理" data-testid="fv-afk-sheet" onClick={() => setAfk(null)}>
            <div className="fl-sheet fl-afk-card" onClick={(e) => e.stopPropagation()}>
              <h3>{short(s.players[afk].name)} 好像挂机了？</h3>
              <p className="fl-afk-tip">接替后，人机会替他把这局打完，他会被移出本局。</p>
              <div className="fl-afk-acts">
                {isHost ? <button className="fl-primary" data-testid="fv-afk-takeover" disabled={room.pending} onClick={() => void vote({ type: "TAKEOVER", seat: afk })}>让人机接替他</button>
                  : <button className="fl-primary" data-testid="fv-afk-vote-btn" disabled={room.pending} onClick={() => void vote({ type: "VOTE_KICK", seat: afk })}>发起投票让人机接替（需要 {needVotes(afk)} 票）</button>}
                <button className="fl-secondary" onClick={() => setAfk(null)}>取消</button>
              </div>
            </div>
          </div>
        )}
        {sheet && <Sheet v={v} tab={sheet} setTab={setSheet} code={s.code} />}
      </main>
    </div>
  );
}

/* ---------- 抽屉：剩余牌 / 记录 / 规则 / 设置 ---------- */
type Tab = "log" | "rules" | "menu" | "odds";
const TABS: Record<Tab, string> = { odds: "剩余牌", log: "记录", rules: "怎么玩", menu: "声音" };
const OTHER: Card[] = ["n0", "u7", "l13", "m2", "m4", "m6", "m8", "m10", "d2", "one", "four", "swap", "steal", "toss"];
function Sheet({ v, tab, setTab, code }: { v: FVView; tab: Tab; setTab: (t: Tab | null) => void; code: string }) {
  const [sound, setSound] = useState(soundOn());
  const [buzz, setBuzz] = useHapticSetting();
  const line = v.players[v.me].line;
  return (
    <div className="fl-sheet-wrap" onClick={() => setTab(null)}>
      <div className="fl-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="fl-tabs">
          {(Object.keys(TABS) as Tab[]).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{TABS[t]}</button>)}
          <button className="fl-close" onClick={() => setTab(null)}>关闭</button>
        </div>
        <div className="fl-sheet-body">
          {tab === "odds" && (
            <>
              <p className="fl-small">牌堆还剩 {v.deckCount} 张（弃牌堆 {v.discardCount} 张，摸完会洗回来）。红框的翻到就爆。</p>
              <div className="fl-odds">{Array.from({ length: 13 }, (_, k) => { const c = ("n" + (k + 1)) as Card, x = v.unseen[c] ?? 0; return <span key={c} className={"fl-odd" + (wouldBust(line, c) ? " danger" : "") + (x ? "" : " zero")}><b style={{ color: NUM_COLOR[k + 1] }}>{k + 1}</b><small>×{x}</small></span>; })}</div>
              <div className="fl-odds other">{OTHER.map((c) => <span key={c} className={"fl-odd" + (wouldBust(line, c) ? " danger" : "") + (v.unseen[c] ? "" : " zero")}><CardFace card={c} size="sm" /><small>{c in CARD_TEXT ? cardName(c) + " " : ""}×{v.unseen[c] ?? 0}</small></span>)}</div>
              <dl className="fv-what">{(["n0", "u7", "l13", "d2", "one", "four", "swap", "steal", "toss"] as const).map((c) => <React.Fragment key={c}><dt>{cardName(c)}</dt><dd>{CARD_TEXT[c]}</dd></React.Fragment>)}</dl>
            </>
          )}
          {tab === "log" && <ul className="fl-log">{[...v.log].reverse().map((l, k) => <li key={k} className={l.kind}>{l.text.replace(/🤖/g, "")}</li>)}</ul>}
          {tab === "rules" && <Rules open />}
          {tab === "menu" && (
            <div className="fl-menu">
              <button className="fl-secondary" onClick={() => { setSoundOn(!sound); setSound(!sound); if (!sound) feel("tap"); }}>音效：{sound ? "开" : "关"}</button>
              <button className="fl-secondary" onClick={() => setBuzz(!buzz)}>震动：{buzz ? "开" : "关"}</button>
              <p className="fl-small">房间号 {code}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
