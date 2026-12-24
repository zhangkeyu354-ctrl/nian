/** Flip 7 牌桌：七道灯拱门前的一张台子。规则和联机不在这里。 */
import { nameInitial } from "../nickname.ts";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./table.css";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { RollingNumber, haptic, useHapticSetting, useTurnAlert } from "../feel/index.ts";
import { CardBack, CardFace, NUM_COLOR } from "./cards.tsx";
import { ARCH, Lights, type Mood } from "./Lights.tsx";
import { Sparks } from "./sparks.ts";
import { flSound } from "./sfx.ts";
import { boxOf, flyIn, flyTo, shake, shoot, type Box, type Shot } from "./motion.ts";
import { flipMs, preMs, reducedMotion, twinOf, type Scene, type StageCard } from "./staged.ts";
import { AV, Rules, STATUS, Ring, short, sortLine, useLeft, useWide, type Room } from "./common.tsx";
import { FL_EMOTES, type FLSnapshot } from "../../../../packages/shared/src/fl-protocol.ts";
import { ACTION_TEXT, CARD_NAME, FLIP7_BONUS, SEVEN, cardName, isNumber, numValue, type Beat, type Card, type FLView } from "../../../../packages/flip7/src/index.ts";

type VP = FLView["players"][number];
const NUMS = (p: VP) => p.line.length;

/** 按公开的剩余牌数，这个人再翻一张会爆的机会 */
function riskOf(v: FLView, seat: number) {
  const p = v.players[seat];
  if (p.second || !v.deckCount) return 0;
  return p.line.reduce((a, c) => a + (v.unseen[c] ?? 0), 0) / v.deckCount;
}

/* ---------- 一名对手 ---------- */
function Opponent({ v, rp, i, can, twin, hot, turn, onPick, onAfk, emo }: { v: FLView; rp?: FLSnapshot["players"][number]; i: number; can: boolean; twin: string | null; hot: boolean; turn: boolean; onPick: () => void; onAfk: () => void; emo?: string }) {
  const p = v.players[i];
  const taken = !!rp?.bot && !rp.name.startsWith("人机") && !rp.name.startsWith("🤖");
  const off = !rp?.bot && !!rp && !rp.connected;
  const tappable = !can && !rp?.bot && v.phase !== "FINISHED";
  return (
    <button type="button" className={`fl-opp st-${p.status}${turn ? " live" : ""}${hot ? " hot" : ""}${can ? " can" : ""}${tappable ? " tappable" : ""}`} disabled={!can && !tappable} onClick={can ? onPick : tappable ? onAfk : undefined} data-seat={i} data-testid={"fl-seat-" + i}>
      {emo && <span className="fl-emo">{emo}</span>}
      <span className="fl-opp-top">
        <span className="fl-av" style={{ "--c": AV[i % AV.length] } as React.CSSProperties}>{nameInitial(short(p.name))}{v.dealer === i && <i className="fl-dealer" title="庄家">庄</i>}</span>
        <span className="fl-opp-id">
          <b className="fl-opp-name">{short(p.name)}</b>
          <small>总 <RollingNumber value={p.score} /></small>
        </span>
        {taken && <em className="fl-tag-bot">托管</em>}
        {!taken && off && <em className="fl-tag-off">离线</em>}
        <span className="fl-opp-extra">
          {p.second && <span className="fl-heart" data-tid={`${i}:second`}><CardFace card="second" size="xs" /></span>}
          {p.mods.map((c) => <CardFace key={c} card={c} size="xs" tid={`${i}:${c}`} />)}
        </span>
        <b className="fl-opp-pts"><RollingNumber value={p.status === "bust" ? 0 : p.points} /></b>
      </span>
      <span className="fl-opp-line">
        {sortLine(p.line).map((c) => <CardFace key={c} card={c} size="xs" tid={`${i}:${c}`} className={twin === `${i}:${c}` ? "twin" : ""} />)}
        {p.status === "bust" && p.bustCard && <CardFace card={p.bustCard} size="xs" className="bust" tid={`${i}:bust`} />}
        {Array.from({ length: Math.max(0, SEVEN - NUMS(p) - (p.status === "bust" ? 1 : 0)) }, (_, k) => <i key={"e" + k} className="fl-hole" />)}
      </span>
      {p.status !== "active" && <span className={"fl-stamp s-" + p.status}>{p.status === "flip7" ? "FLIP 7" : STATUS[p.status]}</span>}
      {p.status === "frozen" && <span className="fl-frost" />}
      {can && <span className="fl-target" data-testid={"fl-target-" + i}>给 {short(p.name)}</span>}
    </button>
  );
}

/* ---------- 爆牌指针 ---------- */
function Dial({ value, safe, label, note, onOpen }: { value: number; safe: boolean; label: string; note: string; onOpen: () => void }) {
  const arc = (a: number, b: number, r: number) => { const p = (x: number) => [60 + r * Math.cos(Math.PI * (1 - x)), 60 - r * Math.sin(Math.PI * (1 - x))].map((n) => n.toFixed(1)).join(" "); return `M${p(a)}A${r} ${r} 0 0 1 ${p(b)}`; };
  // 指针按爆牌机会走，六成就打到头
  const at = Math.min(1, value / 0.6);
  return (
    <button className={"fl-dial" + (safe ? " safe" : value >= 0.4 ? " high" : value >= 0.2 ? " mid" : "")} onClick={onOpen} aria-label={`${label}再翻一张，爆牌机会 ${Math.round(value * 100)}%，点开看剩余牌`}>
      <svg viewBox="0 0 120 70" aria-hidden="true">
        <path d={arc(0, 1, 48)} className="rim" />
        {Array.from({ length: 12 }, (_, i) => <path key={i} d={arc(i / 12 + 0.012, (i + 1) / 12 - 0.012, 48)} stroke={i < 4 ? "#5fd08a" : i < 8 ? "#ffc53d" : "#ff5a48"} className={"seg" + ((i + 0.5) / 12 <= at && !safe ? " on" : "")} />)}
        <g className="needle" style={{ transform: `rotate(${(safe ? 0 : at) * 180}deg)` }}><path d="M60 57 20 60 60 63Z" /><circle cx="60" cy="60" r="6.5" /></g>
      </svg>
      <b>{safe ? "不会爆" : <><RollingNumber value={Math.round(value * 100)} />%</>}</b>
      <span>{label}</span>
      <small>{note}</small>
    </button>
  );
}

/* ---------- 台上翻开的那张牌 ---------- */
function StageCardView({ c, beat, phase, from, mine, onDrop, onHover }: { c: StageCard; beat: Beat | null; phase: "pre" | "post"; from: () => Box | null; mine: boolean; onDrop: (seat: number) => void; onHover: (seat: number | null) => void }) {
  const ref = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const slow = beat?.t === "draw" && flipMs(beat) > 500;
  // 从牌堆飞上台，同时翻过来；面前牌多时先掀一角，停一停再翻
  useLayoutEffect(() => {
    const el = ref.current!, a = from();
    if (!a || reducedMotion() || beat?.t !== "draw") return;
    const d = flipMs(beat);
    flyIn(el, a, { dur: Math.min(d, 430), arc: 26, spin: -4 });
    inner.current!.animate(
      slow
        ? [{ transform: "rotateY(180deg)" }, { transform: "rotateY(128deg) rotateZ(-3deg)", offset: 0.38, easing: "ease-in-out" }, { transform: "rotateY(140deg) rotateZ(2deg)", offset: 0.54 }, { transform: "rotateY(118deg) rotateZ(-2deg)", offset: 0.7, easing: "cubic-bezier(.3,0,.2,1)" }, { transform: "rotateY(-8deg) scale(1.06)", offset: 0.93 }, { transform: "none" }]
        : [{ transform: "rotateY(180deg)" }, { transform: "rotateY(180deg)", offset: 0.25 }, { transform: "rotateY(-10deg) scale(1.06)", offset: 0.85 }, { transform: "none" }],
      { duration: d, fill: "backwards" },
    );
  }, []);
  // 被第二次机会挡下、或没人可送的牌：甩出台外
  useEffect(() => {
    if (c.fling) ref.current?.animate([{ transform: "none", opacity: 1 }, { transform: "translate(-46%, -34%) rotate(-32deg) scale(.96)", opacity: 1, offset: 0.35 }, { transform: "translate(-190%, 60%) rotate(-160deg) scale(.7)", opacity: 0 }], { duration: 720, easing: "cubic-bezier(.2,.7,.5,1)", fill: "forwards" });
  }, [c.fling]);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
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
    const seat = go ? seatAt(e.clientX, e.clientY) : null;
    onHover(null);
    const was = el.style.transform;
    if (seat !== null) { onDrop(seat); setTimeout(() => { el.style.transform = ""; el.removeAttribute("data-held"); }, 1500); return; }
    el.style.transform = ""; el.removeAttribute("data-held");
    if (was && !reducedMotion()) el.animate([{ transform: was }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,1.4,.4,1)" });
  };
  return (
    <div ref={ref} className={"fl-stagecard" + (mine ? " mine" : "") + (phase === "pre" && beat?.t === "draw" && (beat.out === "bust" || beat.out === "saved") ? " clash" : "")} style={{ "--flip": flipMs(beat) + "ms" } as React.CSSProperties}
      onPointerDown={mine ? (e) => { drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.setAttribute("data-held", ""); flSound("grab"); } : undefined}
      onPointerMove={mine ? (e) => { const d = drag.current; if (!d) return; ref.current!.style.transform = `translate(${e.clientX - d.x}px,${e.clientY - d.y}px) scale(.82) rotate(${Math.max(-10, Math.min(10, (e.clientX - d.x) / 14))}deg)`; onHover(seatAt(e.clientX, e.clientY)); } : undefined}
      onPointerUp={mine ? (e) => end(e, true) : undefined} onPointerCancel={mine ? (e) => end(e, false) : undefined}>
      <div className="flip" ref={inner}><CardFace card={c.card} size="lg" /><CardBack size="lg" className="rear" /></div>
    </div>
  );
}

/* ---------- 大字 ---------- */
interface Note { id: number; kind: string; title: string; sub?: string; big: boolean }

/* ---------- 牌桌 ---------- */
export function Table({ room, s, scene }: { room: Room; s: FLSnapshot; scene: Scene }) {
  const { v, beat, phase, card, aside } = scene;
  const me = v.me, mine = v.players[me], pd = v.pending, idle = !beat;
  const myTurn = idle && v.waiting.includes(me) && !pd;
  const choosing = idle && pd?.seat === me;
  const root = useRef<HTMLElement>(null), statusRef = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), sparks = useRef<Sparks | null>(null);
  const { turnFlash } = useTurnAlert(myTurn || choosing, { bannerRef: statusRef, sound: false });
  const name = (i: number) => (i === me ? "你" : short(v.players[i].name));
  const left = useLeft(s.deadline, room.offset.current);
  const wide = useWide();
  const [sheet, setSheet] = useState<Tab | null>(null);
  const [menu, setMenu] = useState(false);
  const [afk, setAfk] = useState<number | null>(null);
  const [emo, setEmo] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [mood, setMood] = useState<{ m: Mood; t: number }>({ m: "play", t: 0 });
  const [aim, setAim] = useState<number | null>(null);
  const n = v.players.length;
  const others = Array.from({ length: n - 1 }, (_, k) => (me + 1 + k) % n);

  /* ---- 谁是现在的主角：灯亮几道、指针指多少都跟着他 ---- */
  const f3Seat = beat?.t === "draw" && beat.f3 !== undefined ? beat.seat : idle && v.flip3 ? v.flip3.seat : null;
  const focus = beat ? (beat.t === "action" ? beat.to : "seat" in beat ? beat.seat : null) : pd ? pd.seat : v.waiting[0] ?? null;
  const who = focus === null ? null : v.players[focus];
  const lit = who ? (who.status === "bust" ? 0 : Math.min(7, who.line.length)) : 0;

  /* ---- 出牌 ---- */
  const deckRef = useRef<HTMLButtonElement>(null), dropped = useRef<Box | null>(null), sent = useRef(false);
  const [lift, setLift] = useState(false);
  const canHit = myTurn && !room.pending, canStay = canHit && mine.line.length + mine.mods.length > 0;
  const hit = (from?: Box | null) => {
    if (!canHit || sent.current) return;
    sent.current = true; dropped.current = from ?? null;
    setLift(true); flSound("grab"); haptic("tap");
    void room.act({ type: "HIT" }).finally(() => { sent.current = false; setLift(false); });
  };
  const stay = () => { if (!canStay || sent.current) return; sent.current = true; haptic("tap"); void room.act({ type: "STAY" }).finally(() => { sent.current = false; }); };
  const target = (i: number) => { if (!choosing || sent.current || !pd!.options.includes(i)) return; sent.current = true; haptic("tap"); setAim(null); void room.act({ type: "TARGET", target: i }).finally(() => { sent.current = false; }); };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.repeat || sheet || menu || afk !== null || (e.target as Element)?.closest?.("input, textarea, button, a, summary")) return;
      if (e.code === "Space") { e.preventDefault(); hit(); } else if (e.code === "KeyS" && !e.ctrlKey && !e.metaKey) stay();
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
  const seatEl = (i: number) => q(`[data-seat="${i}"]`);
  const at = (el: Element | null) => boxOf(el) ?? { x: innerWidth / 2, y: innerHeight / 2, w: 80 };
  useEffect(() => { sparks.current = new Sparks(cv.current!); return () => sparks.current?.stop(); }, []);

  useLayoutEffect(() => {
    const r = root.current;
    if (!r) return;
    const before = shot.current, now = shoot(r);
    // 新落桌的牌从台上飞来；发牌直接从牌堆飞；同一排里让位的牌滑一下
    if (beat && phase === "post" && !reducedMotion()) {
      const deck = boxOf(q("[data-deck] .d1"));
      for (const el of Array.from(r.querySelectorAll<HTMLElement>("[data-tid]"))) {
        const id = el.dataset.tid!, was = before.get(id), to = now.get(id)!;
        if (!was) {
          const a = beat.t === "draw" && beat.deal && beat.out === "keep" ? deck : stageBox.current ?? deck;
          if (a) flyIn(el, a, { dur: beat.t === "draw" && beat.deal ? 300 : 360, arc: 14, spin: 6 });
        } else if (to && Math.hypot(was.x - to.x, was.y - to.y) > 2 && Math.hypot(was.x - to.x, was.y - to.y) < 400) flyIn(el, was, { dur: 240, arc: 0 });
      }
    }
    shot.current = now;
  }, [scene]);

  useEffect(() => {
    const key = beat ? beat.n + phase : "idle";
    if (done.current === key) return;
    done.current = key;
    if (!beat) { setMood((m) => (m.m === "play" ? m : { m: v.flip3 ? "flip3" : "play", t: m.t + 1 })); if (myTurn || choosing) flSound("tick"); return; }
    const fx = sparks.current!, set = (m: Mood) => setMood((x) => ({ m, t: x.t + 1 }));
    const say = (kind: string, title: string, sub: string | undefined, big: boolean) => setNote({ id: beat.n, kind, title, sub, big });
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, f: () => void) => { timers.push(setTimeout(f, ms)); };
    if (phase === "pre") {
      stageBox.current = null;
      if (beat.t === "draw") {
        const d = flipMs(beat);
        set(beat.f3 !== undefined ? "flip3" : "play");
        flSound("draw"); if (d > 500) flSound("roll");
        later(d * 0.8, () => {
          flSound("flip");
          const b = at(q(".fl-stagecard"));
          fx.burst(b.x, b.y, { n: d > 500 ? 18 : 9, colors: ["#fff3cf", isNumber(beat.card) ? NUM_COLOR[numValue(beat.card)] : "#ffd23f"], speed: 300, g: 260, life: 420, w: b.w, h: b.w * 1.3 });
          if (beat.out === "hold" || beat.out === "defer") flSound(beat.card === "second" ? "heart" : "action");
        });
        // 撞上同一个数字：台上的牌朝那张冲过去；其他牌到点再起飞
        const hitAt = twinOf(beat);
        if (hitAt) later(preMs(beat) - 260, () => { const el = q(".fl-stagecard"), to = boxOf(q(`[data-tid="${hitAt}"]`)); if (el && to) flyTo(el, to, { dur: 255, k: 1.25, spin: -8 }); });
        later(preMs(beat) - 12, () => { stageBox.current = boxOf(q(".fl-stagecard")); });
      } else if (beat.t === "action") {
        flSound("action");
        const el = q(".fl-stagecard"), b = at(seatEl(beat.to));
        if (el) flyTo(el, { ...b, w: Math.min(70, boxOf(el)?.w ?? 70) }, { dur: 500, spin: 10 });
        later(preMs(beat) - 12, () => { stageBox.current = boxOf(q(".fl-stagecard")); });
      }
      return () => timers.forEach(clearTimeout);
    }
    const seat = "seat" in beat ? (beat.t === "action" ? beat.to : beat.seat) : null, el = seat === null ? null : seatEl(seat), b = at(el), self = seat === me;
    const wideBox = el?.getBoundingClientRect(), W = wideBox?.width ?? 100, H = wideBox?.height ?? 60;
    switch (beat.t) {
      case "round": set("play"); flSound("round"); say("round", `第 ${beat.round} 轮`, `${name(beat.dealer)}坐庄 · 先到 ${v.target} 分`, true); break;
      case "shuffle": flSound("draw"); say("round", "洗牌", "弃牌堆洗成新牌堆", false); break;
      case "end": set(beat.flip7 === null ? "play" : "win"); if (beat.flip7 === null) { flSound("end"); say("round", "本轮结束", "大家都停下了，算分", true); } break;
      case "stay": set("play"); flSound("stay"); fx.burst(b.x, b.y - H * 0.2, { n: 14, colors: ["#ffd23f", "#fff3cf"], kind: "star", speed: 200, g: 380, size: 6, w: W * 0.7 }); if (self) haptic("success"); break;
      case "action":
        if (beat.card === "freeze") {
          set("freeze"); flSound("freeze"); shake(el, 5, 300);
          fx.burst(b.x, b.y, { n: 34, colors: ["#e8f8ff", "#9fdcff", "#5fb6ee"], kind: "ice", speed: 330, size: 7, w: W * 0.8, h: H * 0.5, g: 520 });
          say("freeze", `${name(beat.to)}被冻结`, `锁定 ${v.players[beat.to].points} 分，退出本轮`, self);
        } else if (beat.card === "flip3") { set("flip3"); flSound("flip3"); shake(el, 7, 360); fx.ring(b.x, b.y, W * 0.6, "#ff6a5a"); say("flip3", `${name(beat.to)}连抽三张`, undefined, self); }
        else { flSound("heart"); fx.burst(b.x, b.y, { n: 12, colors: ["#ff8fb8", "#ffd0e2"], kind: "heart", speed: 190, g: -60, size: 7, w: W * 0.5 }); say("second", `${name(beat.to)}收下第二次机会`, `${name(beat.seat)}送的`, false); }
        if (self) haptic("turn");
        break;
      case "draw": {
        const p = v.players[beat.seat];
        if (beat.out === "keep") {
          later(beat.deal ? 200 : 300, () => { if (isNumber(beat.card)) flSound(beat.deal ? "deal" : "land", p.line.length); else flSound(beat.card === "second" ? "heart" : "mod"); });
          if (!beat.deal) later(320, () => { const c = at(q(`[data-tid="${beat.seat}:${beat.card}"]`)); fx.burst(c.x, c.y, { n: isNumber(beat.card) ? 6 + p.line.length * 2 : 10, colors: isNumber(beat.card) ? [ARCH[Math.min(6, p.line.length - 1)], "#fff3cf"] : beat.card === "second" ? ["#ff8fb8", "#ffd0e2"] : ["#ffd23f", "#ff9a4a"], kind: beat.card === "second" ? "heart" : "spark", speed: 230, g: 420, life: 460 }); });
          if (self && !beat.deal) haptic("tap");
        } else if (beat.out === "bust") {
          set("bust"); flSound("bust"); shake(self ? q(".fl-stagewrap") : el, self ? 11 : 9, 480); if (self) haptic("error");
          const c = at(q(`[data-tid="${beat.seat}:bust"]`));
          fx.burst(c.x, c.y, { n: 40, colors: ["#ff5a48", "#ffb04a", "#fff3cf"], speed: 520, life: 620, g: 760, size: 6 }); fx.ring(c.x, c.y, 130, "#ff8a6a");
          say("bust", self ? "爆牌！" : `${name(beat.seat)}爆牌！`, `又翻到一张 ${numValue(beat.card)}，本轮 0 分`, self);
        } else if (beat.out === "saved") {
          flSound("saved"); if (self) haptic("turn");
          const c = stageBox.current ?? b; fx.ring(c.x, c.y, 120, "#ff9cc4"); fx.burst(c.x, c.y, { n: 26, colors: ["#ff7fae", "#ffd0e2", "#fff"], kind: "heart", speed: 320, g: 160, size: 8, life: 900 });
          say("second", self ? "救回来了！" : `第二次机会救了${name(beat.seat)}`, `挡下重复的 ${numValue(beat.card)}，继续在场`, self);
        } else if (beat.out === "flip7") {
          set("flip7"); flSound("flip7"); if (self) haptic("success");
          say("flip7", "FLIP 7", `${name(beat.seat)}凑满 7 张，额外 +${FLIP7_BONUS}`, true);
          const cards = Array.from(root.current!.querySelectorAll<HTMLElement>(`[data-tid^="${beat.seat}:n"]`));
          cards.forEach((c, i) => {
            if (!reducedMotion()) c.animate([{ transform: "none" }, { transform: "translateY(-34%) scale(1.18)", offset: 0.4 }, { transform: "none" }], { duration: 420, delay: 360 + i * 110, easing: "ease-out" });
            later(420 + i * 110, () => { const x = at(c); fx.burst(x.x, x.y, { n: 8, colors: [ARCH[i], "#fff"], speed: 300, g: 300 }); });
          });
          const bw = root.current!.getBoundingClientRect();
          for (const d of [900, 1500, 2100]) later(d, () => { for (const side of [0, 1]) fx.burst(bw.left + bw.width * side, bw.top + bw.height * 0.62, { n: 44, colors: ["#ffd23f", "#ff5a48", "#5fe0cf", "#fff3cf", "#ff8fb8"], kind: "paper", up: side ? -2.2 : -0.94, spread: 0.9, speed: 1050, g: 640, drag: 1.5, life: 2300, size: 6 }); });
        } else if (beat.out === "drop") say("second", "没人可送", "多出来的第二次机会弃掉", false);
      }
    }
    return () => timers.forEach(clearTimeout);
  }, [scene]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), note.kind === "flip7" ? 3300 : note.kind === "bust" ? 1240 : note.kind === "round" || note.kind === "flip3" ? 1050 : 1200); return () => clearTimeout(t); }, [note]);

  /* ---- 一行话说清现在 ---- */
  const risk = Math.round(v.risk * 100);
  let title = "", hint = "";
  if (choosing) { title = `【${CARD_NAME[pd!.card]}】给谁？`; hint = pd!.card === "second" ? "你已经有一张了，送给一位在场的人" : pd!.card === "freeze" ? "点一个人或把牌拖过去：他锁定分数，退出本轮" : "点一个人或把牌拖过去：他必须连翻 3 张"; }
  else if (myTurn) { title = mine.line.length ? "再来一张，还是见好就收？" : "轮到你了"; hint = mine.second ? "你有第二次机会，放心翻" : mine.line.length ? (wide ? "点牌堆或按空格翻牌，按 S 停牌" : "点牌堆，或把牌拖出来翻") : "第一张不会爆，放心翻"; }
  else if (pd && idle) { title = `${name(pd.seat)}翻到【${CARD_NAME[pd.card]}】`; hint = "正在选给谁…"; }
  else if (beat?.t === "draw") { title = phase === "pre" && beat.out !== "keep" ? `${name(beat.seat)}翻牌…` : `${name(beat.seat)}翻到 ${cardName(beat.card)}`; if (beat.f3 !== undefined) hint = `连抽三张，还剩 ${beat.f3} 张`; else if (beat.deal) hint = "发牌"; }
  else if (beat?.t === "action") title = `【${CARD_NAME[beat.card]}】给了${name(beat.to)}`;
  else if (beat?.t === "stay") title = `${name(beat.seat)}停牌，锁定 ${v.players[beat.seat].points} 分`;
  else if (beat) title = beat.t === "end" ? "本轮结束" : "发牌";
  else if (v.waiting.length) title = `轮到${name(v.waiting[0])}`;
  if (!hint && !myTurn && !choosing) hint = mine.status === "active" ? `你本轮 ${mine.points} 分，还在场` : mine.status === "bust" ? "你爆牌了，本轮 0 分" : `你锁定了 ${mine.points} 分`;

  const slots = Array.from({ length: SEVEN }, (_, k) => sortLine(mine.line)[k]);
  const isHost = s.mySeat === s.hostId;
  const need = (t: number) => Math.max(1, Math.floor(s.players.filter((p, i) => i !== t && !p.bot).length / 2) + 1);
  const vote = async (a: Parameters<Room["act"]>[0]) => { await room.act(a); setAfk(null); };
  const twin = phase === "pre" ? twinOf(beat) : null;
  const dialSeat = focus !== null && v.players[focus].status === "active" ? focus : null;
  const opp = (i: number) => <Opponent key={i} v={v} rp={s.players[i]} i={i} can={choosing && pd!.options.includes(i)} twin={twin} hot={focus === i && !!beat || aim === i} turn={focus === i} onPick={() => target(i)} onAfk={() => setAfk(i)} emo={room.emotes.filter((x) => x.seat === i).at(-1)?.emoji} />;
  // 宽屏：左右两列，人数是单数时多出来的一位坐正上方
  const m = others.length, side = Math.floor(m / 2);
  const cols = m === 1 ? { l: [], t: others, r: [] } : { l: others.slice(0, side).reverse(), t: others.slice(side, m - side), r: others.slice(m - side) };
  const deckN = Math.min(6, Math.ceil(v.deckCount / 16));

  return (
    <div className="fl-world">
      <Lights mood={mood.m} tick={mood.t} lit={lit} anchor=".fl-center" />
      <main ref={root} className={"fl-app fl-game" + (wide ? " wide" : "") + (myTurn || choosing ? " acting" : "") + (choosing ? " choosing" : "")} data-n={m}>
        <div className="fl-stagewrap">
          <header className="fl-topbar">
            <button className="fl-tb" data-testid="fl-menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg><span>菜单</span></button>
            <div className="fl-tb-mid"><b>第 {v.round} 轮</b><span>先到 {v.target} 分</span></div>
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
            <div className="fl-afk-vote" data-testid="fl-afk-vote" role="status">
              {s.vote.target === me ? (
                <><span className="fl-afk-vote-msg">大家觉得你可能挂机了…</span><button className="fl-afk-btn pri" data-testid="fl-afk-here" disabled={room.pending} onClick={() => void vote({ type: "VOTE_NO" })}>我还在！</button></>
              ) : (
                <>
                  <span className="fl-afk-vote-msg">{short(s.players[s.vote.by]?.name ?? "")} 发起投票：让人机接替 {short(s.players[s.vote.target]?.name ?? "")}（{s.vote.yes.length}/{s.vote.need}）</span>
                  <div className="fl-afk-vote-acts">
                    {s.vote.by === me ? <button className="fl-afk-btn" data-testid="fl-afk-cancel" disabled={room.pending} onClick={() => void vote({ type: "VOTE_NO" })}>撤回</button>
                      : s.vote.yes.includes(me) ? <button className="fl-afk-btn" data-testid="fl-afk-no" disabled={room.pending} onClick={() => void vote({ type: "VOTE_NO" })}>改为不同意</button>
                      : <button className="fl-afk-btn pri" data-testid="fl-afk-yes" disabled={room.pending} onClick={() => void vote({ type: "VOTE_KICK", seat: s.vote!.target })}>同意</button>}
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
              <button ref={deckRef} data-deck data-testid="fl-deck" className={"fl-deck" + (canHit ? " ready" : "") + (lift ? " lift" : "")} aria-label={canHit ? "翻一张牌" : "查看剩余牌"}
                onClick={() => { if (Date.now() < eat.current) return; if (canHit) hit(); else setSheet("odds"); }}
                onPointerDown={(e) => { if (canHit) { pull.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; e.currentTarget.setPointerCapture(e.pointerId); } }}
                onPointerMove={(e) => { const d = pull.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.on && Math.hypot(dx, dy) < 8) return; if (!d.on) flSound("grab"); d.on = true; top().style.transform = `translate(${dx}px,${dy}px) rotate(${Math.max(-12, Math.min(12, dx / 10))}deg)`; }}
                onPointerUp={(e) => pullEnd(e, true)} onPointerCancel={(e) => pullEnd(e, false)}>
                {Array.from({ length: deckN }, (_, k) => <CardBack key={k} size="lg" className={k === deckN - 1 ? "d1" : "dx"} style={{ "--k": deckN - 1 - k } as React.CSSProperties} />)}
                {!deckN && <span className="fl-deck-none" />}
                <small>{canHit ? "点我翻牌" : `牌堆 ${v.deckCount}`}</small>
              </button>
              <div className="fl-spot">
                {dialSeat !== null && !card ? <Dial value={riskOf(v, dialSeat)} safe={v.players[dialSeat].second || !v.players[dialSeat].line.length} label={dialSeat === me ? "你再翻会爆" : `${name(dialSeat)}再翻会爆`} note={v.players[dialSeat].second ? "有第二次机会" : v.players[dialSeat].line.length ? `已有 ${v.players[dialSeat].line.length} 张不同数字` : "第一张随便翻"} onOpen={() => setSheet("odds")} /> : <span className="fl-spot-ring" />}
                {card && <StageCardView key={card.key} c={card} beat={beat} phase={phase} mine={choosing} from={() => { const d = dropped.current; dropped.current = null; return d ?? boxOf(q("[data-deck] .d1")); }} onDrop={target} onHover={setAim} />}
              </div>
            </div>
            {f3Seat !== null && (
              <div className="fl-f3" aria-live="polite"><b>{name(f3Seat)}连抽三张</b><span>{[0, 1, 2].map((k) => <i key={k} className={k < 3 - (beat?.t === "draw" ? beat.f3 ?? 0 : v.flip3?.left ?? 0) ? "on" : ""} />)}</span>{aside.map((c, k) => <CardFace key={k} card={c} size="xs" />)}</div>
            )}
          </section>

          <section ref={statusRef} className={"fl-status" + (myTurn || choosing ? " mine" : "") + (turnFlash ? " feel-turn-flash" : "")} data-testid="fl-status">
            <div><b>{title}</b>{hint && <p>{hint}</p>}</div>
            {left !== null && (myTurn || choosing) && <Ring left={left} total={choosing ? 30 : 45} hurry={left <= 10} />}
          </section>

          <section className={`fl-me st-${mine.status}${choosing && pd!.options.includes(me) ? " can" : ""}${focus === me && beat || aim === me ? " hot" : ""}`} data-seat={me} data-testid="fl-me">
            <div className="fl-me-head">
              <span className="fl-av" style={{ "--c": AV[me % AV.length] } as React.CSSProperties}>{nameInitial(short(mine.name))}{v.dealer === me && <i className="fl-dealer">庄</i>}</span>
              <span className="fl-me-id"><b>{short(mine.name)}</b><small>总分 <RollingNumber value={mine.score} /></small></span>
              <span className="fl-me-mods">
                {mine.second && <span className="fl-heart" title="第二次机会" data-tid={`${me}:second`}><CardFace card="second" size="sm" /></span>}
                {mine.mods.map((c) => <CardFace key={c} card={c} size="sm" tid={`${me}:${c}`} />)}
              </span>
              <span className="fl-me-score"><small>本轮</small><b><RollingNumber value={mine.status === "bust" ? 0 : mine.points} /></b></span>
            </div>
            <div className="fl-slots" aria-label="我的数字牌">
              {slots.map((c, k) => (
                <span key={c ?? "e" + k} className={"fl-slot" + (c ? " on" : "")} style={{ "--a": ARCH[k] } as React.CSSProperties}>
                  {c ? <CardFace card={c} size="md" tid={`${me}:${c}`} className={twin === `${me}:${c}` ? "twin" : ""} /> : mine.status === "bust" && mine.bustCard && k === mine.line.length ? <CardFace card={mine.bustCard} size="md" className="bust" tid={`${me}:bust`} /> : <i>{k + 1}</i>}
                </span>
              ))}
            </div>
            {mine.status !== "active" && <span className={"fl-stamp s-" + mine.status}>{mine.status === "flip7" ? "FLIP 7" : STATUS[mine.status]}</span>}
            {mine.status === "frozen" && <span className="fl-frost" />}
          </section>

          <footer className="fl-actbar">
            {choosing ? (
              pd!.options.includes(me) ? <button className="fl-target self" data-testid={"fl-target-" + me} disabled={room.pending} onClick={() => target(me)}><b>{pd!.card === "freeze" ? "冻结自己" : "自己连抽三张"}</b><small>{pd!.card === "freeze" ? `锁定 ${mine.points} 分，退出本轮` : `已有 ${mine.line.length} 张，爆牌 ${risk}% 起`}</small></button>
                : <p className="fl-pickhint">点上面发亮的人</p>
            ) : myTurn ? (
              <div className="fl-choice">
                <button className="fl-stay" data-testid="fl-stay" disabled={!canStay} onClick={stay}><b>停牌</b><small>{canStay || room.pending ? `锁定 ${mine.points} 分` : "先翻一张再说"}</small></button>
                <button className="fl-hit" data-testid="fl-hit" disabled={room.pending} onClick={() => hit()}><b>要牌</b><small>{mine.second ? "有第二次机会" : mine.line.length ? `爆牌 ${risk}%` : "翻一张"}</small></button>
              </div>
            ) : (
              <div className="fl-idle">
                {emo ? FL_EMOTES.map((e) => <button key={e} className="fl-emobtn" onClick={() => { room.emote(e); setEmo(false); }}>{e}</button>) : <>
                  <button className="fl-chipbtn" onClick={() => setEmo(true)}>发表情</button>
                  <button className="fl-chipbtn" onClick={() => setSheet("odds")}>剩余牌</button>
                  <button className="fl-chipbtn" onClick={() => setSheet("rules")}>怎么玩</button></>}
              </div>
            )}
            {room.error && <p className="fl-error">{room.error}</p>}
          </footer>
          {room.emotes.filter((x) => x.seat === me).slice(-1).map((x) => <span key={x.at} className="fl-emo mine">{x.emoji}</span>)}
        </div>

        {note && (
          <div className={`fl-fx k-${note.kind}${note.big ? " big" : ""}`} key={note.id} data-n={note.id} aria-hidden="true">
            {note.kind === "flip7" ? <div className="fl-marquee">{[..."FLIP7"].map((c, i) => <b key={i} className={c === "7" ? "seven" : ""} style={{ "--i": i } as React.CSSProperties}>{c}</b>)}</div> : <b>{note.title}</b>}
            {note.sub && <span>{note.sub}</span>}
          </div>
        )}
        <canvas ref={cv} className="fl-sparks" aria-hidden="true" />
        {afk !== null && s.players[afk] && (
          <div className="fl-sheet-wrap fl-afk-modal" role="dialog" aria-label="挂机处理" data-testid="fl-afk-sheet" onClick={() => setAfk(null)}>
            <div className="fl-sheet fl-afk-card" onClick={(e) => e.stopPropagation()}>
              <h3>{short(s.players[afk].name)} 好像挂机了？</h3>
              <p className="fl-afk-tip">接替后，人机会替他把这局打完，他会被移出本局。</p>
              <div className="fl-afk-acts">
                {isHost ? <button className="fl-primary" data-testid="fl-afk-takeover" disabled={room.pending} onClick={() => void vote({ type: "TAKEOVER", seat: afk })}>让人机接替他</button>
                  : <button className="fl-primary" data-testid="fl-afk-vote-btn" disabled={room.pending} onClick={() => void vote({ type: "VOTE_KICK", seat: afk })}>发起投票让人机接替（需要 {need(afk)} 票）</button>}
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
function Sheet({ v, tab, setTab, code }: { v: FLView; tab: Tab; setTab: (t: Tab | null) => void; code: string }) {
  const [sound, setSound] = useState(soundOn());
  const [buzz, setBuzz] = useHapticSetting();
  const other: Card[] = ["p2", "p4", "p6", "p8", "p10", "x2", "freeze", "flip3", "second"];
  const mine = new Set(v.players[v.me].line);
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
              <p className="fl-small">牌堆还剩 {v.deckCount} 张（弃牌堆 {v.discardCount} 张，摸完会洗回来）。红框是你已经有的数字，翻到就爆。</p>
              <div className="fl-odds">{Array.from({ length: 13 }, (_, k) => { const c = ("n" + k) as Card, x = v.unseen[c] ?? 0; return <span key={k} className={"fl-odd" + (mine.has(c) ? " danger" : "") + (x ? "" : " zero")}><b style={{ color: NUM_COLOR[k] }}>{k}</b><small>×{x}</small></span>; })}</div>
              <div className="fl-odds other">{other.map((c) => <span key={c} className={"fl-odd" + (v.unseen[c] ? "" : " zero")}><CardFace card={c} size="sm" /><small>×{v.unseen[c] ?? 0}</small></span>)}</div>
              <p className="fl-small">{(["freeze", "flip3", "second"] as const).map((c) => <React.Fragment key={c}><b>{CARD_NAME[c]}</b>：{ACTION_TEXT[c]}。<br /></React.Fragment>)}</p>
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
