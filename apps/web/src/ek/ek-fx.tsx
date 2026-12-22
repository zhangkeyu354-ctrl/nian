import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { EkView } from "./ek-net.ts";
import { cardArt, title } from "./ek-visual.tsx";
import { BombCat } from "./EkRoom.tsx";
import { cue, fuse, wake, type Cue } from "./ek-sound.ts";
import { Particles } from "../ll/particles.ts";

// 对局演出：只看公开信息（弃牌堆顶、张数、事件、出局名单）和自己的手牌，比较前后两版牌桌得出要演什么。
// 牌桌本身立刻就是最新状态，演出只是盖在上面的一层，不拖慢否决这类抢时间的操作。

/** 自己刚打出的牌从哪儿起飞（拖牌松手处或手牌原位），由牌桌在提交时记下。 */
export const takeoff: { box: DOMRect | null } = { box: null };
const calm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const ATTACKS = new Set(["pressure", "targeted", "targeted3", "deadAttack", "personal"]);
const SHUFFLES = new Set(["mix", "shuffleNow", "garbage"]);
const SKIPS = new Set(["advance", "super", "wipe"]);
const PEEKS = new Set(["scan", "scan5", "arrange", "arrange5", "now3", "share3", "reveal3"]);
const DEFUSED = /化解/;
const FIRE = ["#fff1cb", "#ffd14d", "#ff9a2e", "#f0502c"];

type Box = { x: number; y: number; w: number };
type Banner = { id: number; tone: "danger" | "safe" | "attack" | "nope"; text: string; sub?: string };
/** 两版手牌之间多出来的牌，返回它们在新手牌里的位置。 */
export function gained(before: string[], after: string[]) {
  const left = new Map<string, number>();
  for (const c of before) left.set(c, (left.get(c) ?? 0) + 1);
  return after.flatMap((c, i) => {
    const n = left.get(c) ?? 0;
    if (n) { left.set(c, n - 1); return []; }
    return [i];
  });
}

let seq = 0;
export function EkFx({ v }: { v: EkView }) {
  const prev = useRef<EkView | null>(null), layer = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const dust = useRef<Particles | null>(null), timers = useRef(new Set<number>());
  const [banner, setBanner] = useState<Banner | null>(null);
  const later = (ms: number, f: () => void) => {
    const t = window.setTimeout(() => { timers.current.delete(t); f(); }, ms); timers.current.add(t);
  };
  useEffect(() => {
    if (canvas.current) dust.current = new Particles(canvas.current);
    addEventListener("pointerdown", wake, { once: true });
    return () => { timers.current.forEach(clearTimeout); timers.current.clear(); dust.current?.stop(); fuse(false); removeEventListener("pointerdown", wake); };
  }, []);

  const spot = (selector: string): Box | null => {
    const e = document.querySelector(".ek-room " + selector), base = layer.current?.getBoundingClientRect();
    if (!e || !base) return null;
    const r = e.getBoundingClientRect();
    return r.width ? { x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top, w: r.width } : null;
  };
  const deck = () => spot(".ek-deck-stack"), pile = () => spot(".ek-discard-stack, .ek-empty-discard");
  const seat = (i: number | null | undefined, at?: number): Box | null =>
    i == null ? null : i === v.me
      ? (at === undefined ? null : spot(`[data-hand="${at}"]`)) ?? spot(".ek-hand-rail") ?? spot(".ek-viewer")
      : spot(`[data-seat="${i}"] .ek-avatar-wrap`);
  const burst = (...a: Parameters<Particles["burst"]>) => { if (!calm()) dust.current?.burst(...a); };
  const ring = (...a: Parameters<Particles["ring"]>) => { if (!calm()) dust.current?.ring(...a); };

  /** 一张牌从甲飞到乙：走弧线、翻面、落地。 */
  function fly(card: string, from: Box | null, to: Box | null, o: { ms?: number; delay?: number; flip?: boolean; show?: boolean; spin?: number; width?: number; land?: () => void } = {}) {
    const box = layer.current;
    if (!box || !from || !to || calm() || document.hidden) { o.land?.(); return; }
    const wrap = document.createElement("div"), inner = document.createElement("div");
    wrap.className = "ek-flyer"; inner.className = "ek-flyer-card"; wrap.append(inner);
    for (const [name, side] of o.flip ? [["back", "back"], [card, "front"]] : [[card, "front"]]) {
      const i = document.createElement("img"); i.src = cardArt(name) || cardArt("back"); i.alt = ""; i.dataset.side = o.flip ? side : "only"; inner.append(i);
    }
    const w = o.width ?? pile()?.w ?? 80, a = Math.min(w, from.w) / w, b = Math.min(w * 1.2, to.w) / w, ms = o.ms ?? 460, spin = o.spin ?? 6;
    wrap.style.width = w + "px"; box.append(wrap);
    const at = (p: { x: number; y: number }, s: number, r: number) => `translate(${p.x - w / 2}px,${p.y - w * .7}px) scale(${s}) rotate(${r}deg)`;
    const mid = o.show
      ? { x: box.clientWidth / 2, y: Math.min(from.y, to.y) * .35 + Math.max(from.y, to.y) * .65 - w * .6 }
      : { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - Math.min(70, Math.abs(from.x - to.x) * .3 + 24) };
    const big = o.show ? 1.7 : Math.max(a, b) * 1.12;
    const frames: Keyframe[] = o.show
      ? [{ transform: at(from, a, -4), easing: "cubic-bezier(.2,.8,.3,1)" }, { transform: at(mid, big, 0), offset: .34 }, { transform: at(mid, big * 1.03, 0), offset: .74, easing: "cubic-bezier(.6,0,.7,.4)" }, { transform: at(to, b, 0) }]
      : [{ transform: at(from, a, -spin), easing: "cubic-bezier(.3,.7,.5,1)" }, { transform: at(mid, big, spin * .4), offset: .5, easing: "cubic-bezier(.5,0,.7,.5)" }, { transform: at(to, b, spin * .8) }];
    if (o.flip) inner.animate([{ transform: "rotateY(180deg)" }, { transform: "rotateY(0)" }], { duration: ms * .32, delay: o.delay ?? 0, fill: "both", easing: "ease-out" });
    const flight = wrap.animate(frames, { duration: ms, delay: o.delay ?? 0, fill: "both" });
    const done = () => { wrap.remove(); o.land?.(); };
    flight.finished.then(done, () => wrap.remove());
  }
  const pulse = (selector: string, frames: Keyframe[], ms: number, delay = 0) => {
    if (!calm()) document.querySelectorAll(".ek-room " + selector).forEach(e => e.animate(frames, { duration: ms, delay, easing: "ease-out" }));
  };
  const light = (kind: "lamp" | "alarm", peak: number, ms: number, delay = 0) =>
    pulse(".ek-scene-" + kind, [{}, { opacity: peak, offset: .12 }, {}], ms, delay);
  const shake = (px: number, ms: number) => pulse(".ek-play-layout",
    Array.from({ length: 11 }, (_, i) => ({ transform: i === 10 ? "none" : `translate(${(i % 2 ? 1 : -1) * px * (1 - i / 10)}px,${((i * 7) % 5 - 2) * px * .22 * (1 - i / 10)}px)` })), ms);
  const say = (b: Omit<Banner, "id">, ms = 1300, delay = 0) => later(delay, () => {
    const id = ++seq; setBanner({ ...b, id }); later(ms, () => setBanner(x => x?.id === id ? null : x));
  });
  const buzz = (p: number | number[]) => { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(p); } catch { /* 不支持震动 */ } };
  const boom = (at: Box, size: number) => {
    burst("ember", at.x, at.y, { count: 34 * size, colors: FIRE, speed: 420 * size, size: 13 * size, life: 900 });
    burst("spark", at.x, at.y, { count: 26 * size, colors: ["#fff6de", "#ffd14d"], speed: 760 * size, size: 9, life: 620 });
    burst("smoke", at.x, at.y, { count: 14 * size, colors: ["#2b2f38", "#54463f"], speed: 130 * size, size: 34 * size, life: 1700 });
    ring(at.x, at.y, 190 * size, "#ffd9a0", 620); ring(at.x, at.y, 120 * size, "#ff7a3a", 460);
  };

  // 一直烧到拆掉或炸掉为止
  const lit = v.phase === "playing" && v.info?.prompt === "danger";
  useEffect(() => { fuse(lit); return () => fuse(false); }, [lit]);

  useLayoutEffect(() => {
    const p = prev.current; prev.current = v;
    const origin = takeoff.box;
    if (!p || p.match !== v.match || !p.info || !v.info || p.version === v.version) return;
    if (document.hidden) return;
    const d = v.info, o = p.info, base = layer.current?.getBoundingClientRect();
    const name = (i: number | null | undefined) => i == null ? "" : i === v.me ? "你" : v.seats[i]?.name ?? "";
    const actor = d.reply && !o.reply ? d.reply.actor : o.actionSeat ?? p.turn;
    const mine = origin && base ? { x: origin.left + origin.width / 2 - base.left, y: origin.top + origin.height / 2 - base.top, w: origin.width } : null;
    const from = (i: number | null | undefined) => i === v.me && mine ? mine : seat(i);
    const wasHand = p.privateZone?.cards ?? [], nowHand = v.privateZone?.cards ?? [];
    let sound: Cue | null = null;
    const first = (k: Cue) => { sound ??= k; };

    const lost = d.removed.filter(s => !o.removed.includes(s));
    const defused = o.prompt === "danger" && d.prompt !== "danger" && !lost.length && DEFUSED.test(d.event);
    const vetoed = !!d.reply && !!o.reply && d.reply.actor === o.reply.actor && d.reply.lastActor !== o.reply.lastActor;
    const played = !vetoed && !defused && ((!!d.reply && !o.reply) || (!!d.discard && d.discard !== o.discard && !lost.length && o.prompt !== "response"));
    const center = pile();

    if (lost.length) {
      first("boom"); takeoff.box = null;
      for (const s of lost) {
        const bomb = spot(".ek-piles") ?? center, at = seat(s) ?? bomb;
        if (bomb) boom(bomb, s === v.me ? 1.5 : 1.15);
        if (at && at !== bomb) later(160, () => boom(at, .6));
        say({ tone: "danger", text: s === v.me ? "你被炸出局了" : name(s) + " 被炸出局", sub: v.phase === "playing" ? `还剩 ${v.seats.length - d.removed.length} 人` : undefined }, 1700, 180);
      }
      pulse(".ek-fx-flash", [{ opacity: .95 }, { opacity: 0 }], 620);
      light("alarm", 1, 1600); shake(lost.includes(v.me) ? 15 : 10, 640); buzz([60, 40, 160]);
    }
    if (defused) {
      first("defuse"); takeoff.box = null;
      const at = spot(".ek-piles");
      if (at) {
        ring(at.x, at.y, 170, "#a9f0c4", 700);
        burst("spark", at.x, at.y, { count: 22, colors: ["#c9ffdc", "#fff6de"], speed: 420, size: 7, life: 700 });
        burst("smoke", at.x, at.y - 60, { count: 8, colors: ["#d9e6de"], speed: 60, size: 20, life: 1300, angle: -Math.PI / 2, spread: 1 });
      }
      light("lamp", 1, 1500);
      say({ tone: "safe", text: o.actionSeat === v.me ? "你拆掉了炸弹猫！" : name(o.actionSeat) + " 拆掉了炸弹猫", sub: d.prompt === "recover" ? "正在把它偷偷塞回牌堆" : undefined }, 1500);
    }
    if (d.prompt === "danger" && o.prompt !== "danger") {
      layer.current?.querySelectorAll(".ek-flyer").forEach(e => e.remove()); // 还在飞的牌收掉，别挡住炸弹猫
      first("alarm"); light("alarm", 1, 1300); shake(5, 420); buzz(d.actionSeat === v.me ? [40, 50, 40, 50, 90] : 40);
      const at = deck(); if (at) burst("spark", at.x, at.y, { count: 20, colors: FIRE, speed: 380, size: 8, life: 600 });
    }
    if (vetoed) {
      first("nope"); takeoff.box = null;
      fly("block", from(d.reply!.lastActor), center, { ms: 300, spin: 14, land: () => {
        const at = pile(); if (!at) return;
        ring(at.x, at.y, 150, "#ff8f7c", 520); burst("paper", at.x, at.y, { count: 14, colors: ["#e4a0a6", "#fff1cb", "#ca3d29"], speed: 340, size: 9, life: 800 }); shake(6, 300);
      } });
      say({ tone: "nope", text: d.reply!.blocked ? "否决！" : "反否决！", sub: `${name(d.reply!.lastActor)}${d.reply!.blocked ? "拦下了" : "让它重新生效："}「${title(d.reply!.kind)}」` }, 1250, 200);
      light("alarm", .55, 700); buzz(30);
    }
    if (played) {
      const kind = d.reply?.kind ?? d.discard!, at = from(actor), target = d.reply?.target, copies = kind === "pair" ? 2 : kind === "trio" ? 3 : 1;
      takeoff.box = null; first("slam");
      for (let i = 0; i < copies; i++) fly(d.discard ?? kind, at, center, { ms: 430, delay: i * 90, spin: 8 + i * 5, land: i ? undefined : () => { const c = pile(); if (c) { ring(c.x, c.y, 84, "#ffe3a1", 380); burst("smoke", c.x, c.y + c.w * .5, { count: 4, colors: ["#e9d6ae"], speed: 70, size: 12, life: 500, width: c.w }); } } });
      later(330, () => {
        const c = pile(), t = seat(target ?? (ATTACKS.has(kind) ? d.actionSeat : null));
        if (ATTACKS.has(kind) && c) { cue("attack"); light("alarm", .5, 700); if (t && target !== actor) for (let i = 0; i < 9; i++) later(i * 16, () => burst("spark", c.x + (t.x - c.x) * i / 8, c.y + (t.y - c.y) * i / 8, { count: 3, colors: FIRE, speed: 90, size: 8, life: 420 })); }
        else if (SHUFFLES.has(kind)) riffle();
        else if (PEEKS.has(kind)) peek();
        else if (SKIPS.has(kind)) { cue("skip"); if (c) ring(c.x, c.y, 120, "#a9f0c4", 520); }
        else if (kind === "reverse") { cue("reverse"); if (c) { ring(c.x, c.y, 150, "#9fd8e8", 620); ring(c.x, c.y, 90, "#fff1cb", 620); } }
        else if (t && c) burst("spark", t.x, t.y, { count: 8, colors: ["#ffd14d", "#fff1cb"], speed: 160, size: 6, life: 460 });
      });
    }
    // 抽牌、偷牌、交牌：看谁的张数变了
    const diff = v.seats.map((_, i) => (d.counts[i] ?? 0) - (o.counts[i] ?? 0));
    const taker = diff.findIndex(n => n > 0), giver = diff.findIndex((n, i) => n < 0 && i !== taker);
    if (taker >= 0 && !lost.length && !defused && d.prompt !== "danger") {
      const fresh = taker === v.me ? gained(wasHand, nowHand) : [], i = fresh.at(-1), known = i !== undefined && nowHand[i] !== "hidden";
      const start = d.remaining < o.remaining ? deck() : giver >= 0 ? seat(giver) : null;
      if (start) {
        first(d.remaining < o.remaining ? "slide" : "steal");
        const el = known ? document.querySelector<HTMLElement>(`.ek-room [data-hand="${i}"]`) : null;
        if (el && !calm()) { el.style.visibility = "hidden"; later(1500, () => { el.style.visibility = ""; }); }
        fly(known ? nowHand[i!]! : "back", start, seat(taker, i), known
          ? { ms: 1150, flip: true, show: true, width: Math.max(64, start.w), land: () => { if (el) { el.style.visibility = ""; el.animate?.([{ transform: "translateY(-8px)" }, { transform: "none" }], { duration: 220, easing: "ease-out" }); } cue("drop"); } }
          : { ms: 480, spin: 10 });
      }
    }
    if (o.prompt === "recover" && d.prompt !== "recover" && d.remaining > o.remaining) {
      first("tuck"); fly("back", from(o.actionSeat), deck(), { ms: 520, spin: 12, land: () => { const at = deck(); if (at) ring(at.x, at.y, 90, "#ffd14d", 420); } });
      say({ tone: "attack", text: "炸弹猫又回到牌堆里了", sub: o.actionSeat === v.me ? "只有你知道它在哪" : `只有${name(o.actionSeat)}知道它在哪` }, 1500);
    }
    if (o.prompt === "response" && d.prompt !== "response" && o.reply && !o.reply.blocked && !lost.length && SHUFFLES.has(o.reply.kind)) later(120, riffle);
    if (v.phase === "finished" && p.phase === "playing") {
      const won = v.ranking?.[0] === v.me; later(lost.length ? 700 : 0, () => cue(won ? "win" : "end"));
    } else if (d.actionSeat === v.me && !d.prompt && (o.actionSeat !== v.me || o.prompt === "response") && o.actionSeat !== d.actionSeat) later(sound ? 520 : 0, () => cue("turn"));
    if (sound) cue(sound);
  }, [v]);

  function riffle() {
    const at = deck(), box = layer.current; if (!at || !box || calm()) return; cue("shuffle");
    for (let i = 0; i < 8; i++) {
      const e = document.createElement("img"); e.src = cardArt("back"); e.className = "ek-flyer"; e.style.width = at.w + "px"; box.append(e);
      const side = i % 2 ? 1 : -1, x = at.x - at.w / 2, y = at.y - at.w * .7;
      e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x + side * at.w * (.75 + i * .04)}px,${y - 14 + i * 5}px) rotate(${side * (14 + i * 3)}deg)`, offset: .4 }, { transform: `translate(${x}px,${y}px)` }],
        { duration: 620, delay: i * 38, easing: "cubic-bezier(.4,0,.2,1)", fill: "both" }).finished.then(() => e.remove(), () => e.remove());
    }
  }
  function peek() {
    const at = deck(), box = layer.current; if (!at || !box || calm()) return; cue("peek"); light("lamp", 1, 1100);
    for (let i = 0; i < 3; i++) {
      const e = document.createElement("img"); e.src = cardArt("back"); e.className = "ek-flyer"; e.style.width = at.w + "px"; box.append(e);
      const x = at.x - at.w / 2, y = at.y - at.w * .7, to = `translate(${x + (i - 1) * at.w * .62}px,${y - at.w * .5 + Math.abs(i - 1) * 8}px) rotate(${(i - 1) * 13}deg)`;
      e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: to, offset: .28 }, { transform: to, offset: .7 }, { transform: `translate(${x}px,${y}px)` }], { duration: 1050, delay: i * 45, easing: "cubic-bezier(.3,.8,.3,1)", fill: "both" }).finished.then(() => e.remove(), () => e.remove());
    }
    burst("ember", at.x, at.y - at.w * .7, { count: 12, colors: ["#bfe9ff", "#fff6de"], speed: 90, size: 7, life: 1000, width: at.w * 1.6 });
  }
  return (
    <div className="ek-fx" aria-hidden="true" ref={layer}>
      <div className="ek-fx-flash" />
      <canvas ref={canvas} />
      {banner && <b key={banner.id} className="ek-fx-banner" data-tone={banner.tone}><span>{banner.text}</span>{banner.sub && <small>{banner.sub}</small>}</b>}
      {v.phase === "finished" && (
        <div className="ek-fx-confetti" data-mine={v.ranking?.[0] === v.me || undefined}>
          {Array.from({ length: 36 }, (_, i) => <i key={i} style={{ "--k": i, "--a": i % 5, "--b": i % 7 } as React.CSSProperties} />)}
        </div>
      )}
    </div>
  );
}

/** 服务器的公开记录不带人名，这里补上是谁做的。 */
export function eventLine(before: EkView | null, v: EkView) {
  const d = v.info!, name = (i: number | null | undefined) => i == null ? "有人" : i === v.me ? "你" : v.seats[i]?.name ?? "有人";
  const o = before?.match === v.match ? before.info : null, who = name(o?.actionSeat);
  if (d.reply) return `${name(d.reply.actor)}打出「${title(d.reply.kind)}」${d.reply.target != null ? `，对象是${name(d.reply.target)}` : ""}${d.reply.blocked ? "，被否决了" : ""}`;
  if (!o) return d.event;
  const out = d.removed.find(s => !o.removed.includes(s));
  if (out !== undefined) return `${name(out)}被炸出局`;
  if (d.event === "抽了一张暗牌") return `${who}摸了一张牌`;
  if (d.event === "抽中了炸弹猫") return `${name(d.actionSeat)}摸到了炸弹猫`;
  if (/^炸弹猫已化解/.test(d.event)) return `${who}拆掉了炸弹猫`;
  if (d.event === "炸弹猫已放回牌堆") return `${who}把炸弹猫塞回了牌堆`;
  if (d.event === "已交出一张暗牌") return `${who}交出了一张牌`;
  if (d.event === "已重排牌顶") return `${who}重新排了牌堆顶`;
  if (d.event === "已从弃牌中取回一张牌") return `${who}从弃牌堆拿回一张牌`;
  if (o.reply && d.event === "效果已结算") return `${name(o.reply.actor)}的「${title(o.reply.kind)}」生效了`;
  if (o.reply && d.event === "效果已否决") return `${name(o.reply.actor)}的「${title(o.reply.kind)}」被否决了`;
  return d.event;
}

/** 有人摸到炸弹猫：炸弹猫蹲在桌子中间，引线一直烧到拆掉或炸掉。 */
export function EkBombStage({ v }: { v: EkView }) {
  const d = v.info!, seat = d.actionSeat, mine = seat === v.me;
  if (d.prompt !== "danger") return null;
  return (
    <div className="ek-bomb-stage" role="status" data-mine={mine || undefined}>
      <BombCat lit />
      <strong>{mine ? "你摸到了炸弹猫！" : `${v.seats[seat ?? -1]?.name ?? "有人"} 摸到了炸弹猫`}</strong>
    </div>
  );
}
