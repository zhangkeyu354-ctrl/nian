import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useScrollTop } from "../scroll-top.ts";
import { useRoomDissolve } from "../RoomDissolve.tsx";
import { SeatReclaimDialog } from "../SeatReclaimDialog.tsx";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { XB_EVENTS as E, type XBCommand } from "../../../../packages/shared/src/xb-protocol.ts";
import { TOPIC_THEMES } from "../../../../packages/xiabaiwang/src/topic-themes.ts";
import { XB_RULES, type Cycles } from "../../../../packages/xiabaiwang/src/rules.ts";
import { feedback, motionPolicy } from "./feel.ts";
import { setSound as configureSound, sfx } from "./sfx.ts";
import { Sparks } from "./fx.ts";
import { useXB } from "./xb-net.ts";
import { CutePoop, HostPortrait, Icon } from "./Art.tsx";
import { StudioScene, airText, type Air } from "./StudioScene.tsx";
import { Cast, speechOf, type SeatState } from "./Cast.tsx";
import { WordCard, ROLES } from "./WordCard.tsx";
import { ranking, titles, settlement, revealOrder, showTimeline } from "./ui-model.ts";
import { coalesceEffects } from "./effect-queue.ts";
import { safeGet, safeSet, claimOnce, revealAge } from "./storage.ts";
import { FirstGame } from "./FirstGame.tsx";
import { TruthRecap } from "./TruthRecap.tsx";
import { Rules } from "./Rules.tsx";
import "./xb.css";

type Mode = "POOP" | "CHALLENGE" | "GUESS" | null;
/** 打在画面中间的大字 */
interface Moment { id: number; kind: "open" | "air" | "fart" | "found" | "fooled" | "call" | "over"; title: string; sub?: string; ms: number }
const GOLD = ["#ffd45e", "#fff1b8", "#ff9d3c"], CONFETTI = ["#ffd45e", "#ff5a3c", "#3ddc97", "#9b6bff", "#fff4d6", "#4fb3ff"], MUCK = ["#8a5039", "#b87851", "#6d3b28", "#d79c70"], GAS = ["#b6c94a", "#8fae3f", "#d8dc7a"];
const POOP_MS = 3650;
const pref = (name: string, d = true) => { const v = safeGet("local", "xb-" + name); return v === null ? d : v === "on"; };
const seatEl = (id: string) => document.getElementById("xb-avatar-" + id);
const faceBox = (id: string) => seatEl(id)?.querySelector(".xb-bust")?.getBoundingClientRect();

export function Xiabaiwang(credentials: { code?: string; token?: string } = {}) {
  const code = credentials.code ?? new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "";
  const net = useXB(code, credentials.token), snap = net.snapshot, view = snap?.view, me = snap?.me ?? null;
  useRoomErrorToast(net.error);
  useSeenSync("xb", { code: snap?.code, seated: !!me, inGame: !!view && view.phase !== "over" }, [view?.question], (ids) => net.run(E.command, { command: { type: "SEEN", ids } }));

  // —— 设置 ——
  const [sound, setSoundOn] = useState(() => pref("sound")), [vibration, setVibration] = useState(() => pref("vibration")), [animations, setAnimations] = useState(() => pref("animation")), [powerSave, setPowerSave] = useState(() => pref("power-save", false));
  const [volume, setVolume] = useState(() => Math.max(0, Math.min(1, Number(safeGet("local", "xb-volume") ?? "0.7") || 0)));
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const still = !animations || motionPolicy(powerSave, reduced).powerSave;
  useEffect(() => configureSound(sound, volume), [sound, volume]);
  const buzz = useRef(vibration); buzz.current = vibration;
  const buzzFor = (cue: "turn" | "hit" | "score" | "confirm", mine = true) => feedback(cue, { sound: false, vibration: buzz.current }, mine);
  useEffect(() => {
    document.title = "瞎掰王 · 深夜胡扯电台";
    const m = matchMedia("(prefers-reduced-motion: reduce)"), fn = () => setReduced(m.matches);
    m.addEventListener("change", fn); return () => m.removeEventListener("change", fn);
  }, []);

  // —— 界面状态 ——
  const [name, setName] = useState(() => safeGet("local", "xb-name") ?? ""), [roomInput, setRoomInput] = useState(() => safeGet("session", "xb-room-input") ?? "");
  const [panel, setPanel] = useState<"menu" | "rules" | "recap" | null>(null), [tutorial, setTutorial] = useState(0), panelRef = useRef<HTMLElement | null>(null);
  const [mode, setMode] = useState<Mode>(null), [selected, setSelected] = useState(""), [armed, setArmed] = useState(false), [holding, setHolding] = useState(false);
  const [notice, setNotice] = useState(""), [slow, setSlow] = useState(false), [cooldown, setCooldown] = useState(0), [now, setNow] = useState(Date.now());
  const [stuck, setStuck] = useState<Record<string, number>>({}), [combo, setCombo] = useState<{ id: string; count: number; at: number } | null>(null);
  const [skipped, setSkipped] = useState(false), [moment, setMoment] = useState<Moment | null>(null);
  const root = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), air = useRef<HTMLDivElement>(null), sparks = useRef<Sparks | null>(null), timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const stillRef = useRef(still); stillRef.current = still;
  const later = (ms: number, fn: () => void) => { const t = setTimeout(() => { timers.current.delete(t); fn(); }, ms); timers.current.add(t); return t; };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current.clear(); };
  useEffect(() => () => { clearTimers(); sparks.current?.stop(); }, []);
  const burst = (x: number, y: number, o: Parameters<Sparks["burst"]>[2]) => {
    if (!canvas.current || stillRef.current) return;
    (sparks.current ??= new Sparks(canvas.current)).burst(x, y, o);
  };
  const burstAt = (id: string, o: Parameters<Sparks["burst"]>[2], fy = 0.5) => { const b = faceBox(id); if (b) burst(b.x + b.width / 2, b.y + b.height * fy, o); };
  const say = (m: Omit<Moment, "id">) => { if (document.visibilityState !== "hidden") setMoment({ ...m, id: Date.now() + Math.random() }); };
  useEffect(() => { if (!moment) return; const t = setTimeout(() => setMoment(null), moment.ms); return () => clearTimeout(t); }, [moment?.id]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(""), 3200); return () => clearTimeout(t); }, [notice]);
  useEffect(() => { if (!net.busy) { setSlow(false); return; } const t = setTimeout(() => setSlow(true), 3000); return () => clearTimeout(t); }, [net.busy]);

  // —— 时间与阶段 ——
  const clockOffset = useRef(0);
  useEffect(() => { if (snap?.serverNow) clockOffset.current = snap.serverNow - Date.now(); }, [snap?.serverNow]);
  const serverNow = now + clockOffset.current;
  useScrollTop(view ? view.phase === "over" ? "over" : "game" : "lobby");
  const revealed = view?.phase === "reveal", over = view?.phase === "over", talking = view?.phase === "discussion";
  const eyes = talking && (snap?.readUntil ?? 0) > serverNow;
  const last = view?.history.at(-1), order = view && revealed ? revealOrder(view) : [];
  const show = showTimeline(!revealed || skipped || still ? 12000 : revealAge(snap?.revealAt ?? 0, serverNow), Math.max(3, snap?.players.length ?? 3), !!last?.challenged);
  const live = revealed && !show.done;
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), live ? 70 : 250); return () => clearInterval(t); }, [live]);
  const stage = !code ? "home" : !snap ? "join" : !view ? "lobby" : eyes ? "deal" : revealed ? "reveal" : over ? "over" : mode === "CHALLENGE" ? "challenge" : mode === "GUESS" ? "guess" : "discussion";
  const airState: Air = eyes ? "quiet" : revealed ? "reveal" : talking ? "live" : "off";
  const label = (id: string | null | undefined) => { const full = snap?.players.find((p) => p.id === id)?.name ?? "朋友", c = [...full]; return c.length > 8 ? c.slice(0, 7).join("") + "…" : full; };
  const myRole = view?.players.find((p) => p.id === me)?.role ?? "", isGuesser = !!me && me === view?.guesser, host = !!me && me === snap?.host;
  const explaining = talking && !eyes && !!view?.explainer, myTalk = explaining && view?.explainer === me;
  const cueKey = `${code}:${snap?.gameId ?? "legacy"}:${view?.round ?? 0}`;
  useTurnAlert(talking && !eyes && (isGuesser || myTalk));
  const steps = view && revealed ? settlement(view) : [];
  const secs = talking ? Math.max(0, Math.ceil((180000 - (serverNow - (snap?.discussionAt || serverNow))) / 1000)) : 180;
  const cooling = Math.max(0, Math.ceil((cooldown - now) / 1000)), disabled = net.busy || !net.connected;

  const command = (c: XBCommand) => net.run(E.command, { command: c });
  const choose = (m: Mode, target = "") => { setMode(m); setSelected(target); setArmed(false); };

  // —— 切后台、换轮、恢复草稿 ——
  const cur = useRef({ phase: view?.phase, cueKey }); cur.current = { phase: view?.phase, cueKey };
  useEffect(() => {
    const change = () => {
      setNow(Date.now()); setStuck({}); setCombo(null); setMoment(null); clearTimers(); sparks.current?.stop(); air.current?.replaceChildren();
      if (document.visibilityState === "hidden" && cur.current.phase === "reveal") { safeSet("session", "xb-reveal-done:" + cur.current.cueKey, "1"); setSkipped(true); }
    };
    document.addEventListener("visibilitychange", change); return () => document.removeEventListener("visibilitychange", change);
  }, []);
  const restore = useRef(true);
  useEffect(() => {
    if (!view) return;
    let draft: { round?: number; mode?: Mode; selected?: string } | null = null;
    try { draft = JSON.parse(safeGet("session", "xb-draft:" + code) ?? "null"); } catch { /* 草稿坏了就当没有 */ }
    if (restore.current && draft?.round === view.round && talking) choose(draft.mode ?? null, draft.selected ?? ""); else choose(null);
    restore.current = false; setPanel(null);
    setSkipped(revealed && !!safeGet("session", "xb-reveal-done:" + cueKey));
  }, [view?.round, view?.phase, snap?.readUntil]);
  useEffect(() => { if (view && !restore.current) safeSet("session", "xb-draft:" + code, JSON.stringify({ round: view.round, mode, selected })); }, [mode, selected, view?.round, code]);

  // —— 演出：开播、开麦、点名、放屁、揭晓、收工 ——
  useEffect(() => {
    if (!eyes || !claimOnce(`xb-open:${cueKey}:${snap?.readUntil}`)) return;
    sfx(view!.round === 1 ? "jingle" : "dark");
    say({ kind: "open", title: view!.round === 1 ? "今晚开播" : `第 ${view!.round} 轮`, sub: `这轮的${ROLES.guesser}：${label(view!.guesser)}`, ms: 1700 });
  }, [eyes, snap?.readUntil]);
  useEffect(() => {
    if (!talking || eyes || !claimOnce(`xb-air:${cueKey}:${snap?.readUntil}`)) return;
    if (serverNow - (snap?.readUntil ?? 0) > 3000) return;
    sfx("mic"); say({ kind: "air", title: "开麦！", sub: myTalk ? "你先讲" : `${label(view!.explainer)}先讲`, ms: 1300 });
    if (isGuesser || myTalk) buzzFor("turn");
  }, [talking, eyes, snap?.readUntil]);
  const firstTalk = useRef<string | null>(null);
  useEffect(() => {
    if (!talking || eyes || !view?.speaker) return;
    if (firstTalk.current && firstTalk.current !== view.speaker) { sfx("beam"); if (view.speaker === me) { sfx("mic"); buzzFor("turn"); } burstAt(view.speaker, { n: 6, colors: GOLD, kind: "note", speed: 120, spread: 1.5, g: -60, size: 10, life: 1300 }, 0.3); }
    firstTalk.current = view.speaker;
  }, [view?.speaker, eyes, talking]);
  useEffect(() => {
    const call = snap?.callout;
    if (!call || !claimOnce("xb-callout:" + call.id) || serverNow - call.at >= 4000) return;
    say({ kind: "call", title: "点到你了", sub: `${ROLES.guesser}想听你再说说`, ms: 2200 }); buzzFor("turn");
  }, [snap?.callout?.id]);
  const prevMute = useRef<{ key: string; muted: string | null } | null>(null);
  useEffect(() => {
    if (!view) return;
    const before = prevMute.current; prevMute.current = { key: cueKey, muted: view.muted };
    if (!view.muted || before?.key !== cueKey || before.muted || !talking) return;
    const target = view.muted;
    sfx("fart"); say({ kind: "fart", title: "你在放屁！", sub: target === me ? "你这轮不能再说话了" : `${label(target)}这轮不能再说话`, ms: 2100 });
    buzzFor("hit", target === me);
    burstAt(target, { n: 26, colors: GAS, kind: "puff", speed: 190, size: 26, g: -50, life: 1500, drag: 2.4 }, 0.8);
    if (!stillRef.current) seatEl(target)?.querySelector(".xb-body")?.animate([{ transform: "none" }, { transform: "translateX(-9%) rotate(-7deg)" }, { transform: "translateX(8%) rotate(6deg)" }, { transform: "translateX(-5%) rotate(-3deg)" }, { transform: "none" }], { duration: 620, easing: "ease-out" });
  }, [view?.muted, cueKey]);
  // 揭晓：时间表每走一格，补上那一格的灯光、声音和碎屑
  const warm = live && show.warmup, sweep = warm ? Math.floor(revealAge(snap?.revealAt ?? 0, serverNow) / 210) : -1;
  useEffect(() => { if (warm && claimOnce("xb-drum:" + cueKey)) { sfx("dark"); later(250, () => sfx("drum")); } }, [warm]);
  useEffect(() => { if (warm) sfx("beam"); }, [sweep]);
  const opened = useRef(0);
  useEffect(() => {
    if (!revealed) { opened.current = 0; return; }
    const from = opened.current; opened.current = show.visible;
    if (!live || show.visible <= from) return;
    const id = order[show.visible - 1], truth = id === last?.truth;
    sfx("flip"); later(170, () => {
      sfx(truth ? "truth" : "bluff");
      burstAt(id, truth ? { n: 34, colors: ["#3ddc97", "#d6ffe9", "#ffd45e"], speed: 330, size: 9, life: 1100 } : { n: 12, colors: ["#9b6bff", "#d9c6ff"], speed: 190, size: 7 }, 0.75);
      if (truth && !stillRef.current) root.current?.animate([{ transform: "none" }, { transform: "translateY(5px)" }, { transform: "translateY(-3px)" }, { transform: "none" }], { duration: 260 });
    });
  }, [show.visible, revealed]);
  useEffect(() => {
    if (!live || !show.verdict || !last || !claimOnce("xb-verdict:" + cueKey)) return;
    const found = last.selected === last.truth;
    sfx(found ? "found" : "fooled");
    say({ kind: found ? "found" : "fooled", title: found ? "找对了！" : "上当了！", sub: found ? `${label(last.truth)}就是${ROLES.truth}` : `${label(last.selected)}在瞎掰，${label(last.truth)}才是${ROLES.truth}`, ms: 1900 });
    burstAt(found ? last.guesser : last.selected, { n: 46, colors: found ? GOLD : CONFETTI, kind: "strip", speed: 460, spread: 2, size: 7, life: 1700 }, 0.3);
  }, [show.verdict, live]);
  useEffect(() => {
    if (!live || show.settlementIndex < 0) return;
    const d = steps[show.settlementIndex]?.delta ?? {}, plus = Object.keys(d).filter((id) => d[id] > 0), minus = Object.keys(d).filter((id) => d[id] < 0);
    if (!claimOnce(`xb-coins:${cueKey}:${show.settlementIndex}`)) return;
    plus.forEach((id, i) => later(i * 110, () => { sfx("coin", i); burstAt(id, { n: 10, colors: GOLD, speed: 240, spread: 1.6, size: 7 }, 0.9); }));
    if (minus.length) later(plus.length * 110, () => sfx("loss"));
    if (me && d[me]) buzzFor("score");
  }, [show.settlementIndex, live]);
  useEffect(() => {
    if (!over || !claimOnce("xb-finale:" + cueKey)) return;
    later(500, () => sfx("finale"));
    for (const [ms, x] of [[600, 0.2], [900, 0.8], [1500, 0.5], [2300, 0.3], [2700, 0.7]]) later(ms, () => { const b = root.current!.getBoundingClientRect(); burst(b.x + b.width * x, b.y + b.height * 0.32, { n: 44, colors: CONFETTI, kind: "strip", speed: 480, size: 8, life: 2600, g: 330 }); });
  }, [over]);
  useEffect(() => { if (skipped) { clearTimers(); setMoment(null); } }, [skipped]);
  useEffect(() => { if (talking && !eyes && secs <= 3 && secs > 0 && claimOnce(`xb-tick:${cueKey}:${secs}`)) sfx("tick"); }, [secs]);
  const eyesLeft = eyes ? ((snap?.readUntil ?? 0) - serverNow) / 1000 : 0, eyesTick = Math.ceil(eyesLeft);
  useEffect(() => { if (eyes && eyesTick <= 3 && eyesTick > 0) sfx("tick"); }, [eyesTick]);

  // —— 扔粑粑 ——
  const poopSource = useRef<HTMLSpanElement>(null), poopArt = () => poopSource.current!.firstElementChild!.cloneNode(true);
  const throwPoop = (from: DOMRect, target: string, count: number) => {
    const to = faceBox(target);
    const land = () => {
      sfx("splat"); buzzFor("hit", target === me);
      setStuck((o) => ({ ...o, [target]: Date.now() }));
      setCombo((o) => ({ id: target, count: (o?.id === target && Date.now() - o.at < 6000 ? o.count : 0) + count, at: Date.now() }));
      burstAt(target, { n: 22, colors: MUCK, kind: "blob", speed: 330, size: 9, life: 800, g: 900 }, 0.4);
      if (!stillRef.current) seatEl(target)?.querySelector(".xb-body")?.animate([{ transform: "none" }, { transform: "scale(1.16,.74)" }, { transform: "scale(.95,1.07)" }, { transform: "none" }], { duration: 420, easing: "ease-out" });
    };
    if (stillRef.current || !to || !air.current) { land(); return; }
    const el = document.createElement("div"), r = root.current!.getBoundingClientRect(), x0 = from.x + from.width / 2 - r.x, y0 = from.y + from.height / 2 - r.y, x1 = to.x + to.width / 2 - r.x, y1 = to.y + to.height * 0.38 - r.y;
    el.className = "xb-flight"; el.append(poopArt()); air.current.append(el); sfx("throw");
    const top = Math.min(y0, y1) - 90, k = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return { transform: `translate(${(1 - t) ** 2 * x0 + 2 * t * (1 - t) * (x0 + x1) / 2 + t * t * x1}px,${(1 - t) ** 2 * y0 + 2 * t * (1 - t) * top + t * t * y1}px) rotate(${t * 560}deg) scale(${0.75 + t * 0.65})` }; });
    const a = el.animate(k, { duration: 560, easing: "cubic-bezier(.4,.1,.7,.9)" });
    a.onfinish = () => { el.remove(); if (document.visibilityState !== "hidden") land(); }; a.oncancel = () => el.remove();
  };
  useEffect(() => {
    if (!net.batches.length || !snap) return;
    const batch = coalesceEffects(net.batches); net.consumeEffects(net.batches.at(-1)!.id);
    setNotice(batch.map((e) => `${label(e.from)}扔中了${e.target === me ? "你" : label(e.target)}`).join("；"));
    for (const e of batch.slice(0, 10)) { const b = faceBox(e.from); throwPoop(b ?? new DOMRect(innerWidth / 2, innerHeight, 0, 0), e.target, e.count); }
  }, [net.batches]);
  async function toss(target: string) {
    if (disabled) return;
    if (target === me) return refuse("不能扔自己，留点面子");
    if (cooling) return refuse(`歇一下，再等 ${cooling} 秒`);
    setCooldown(Date.now() + 2000);
    if (mode === "POOP") choose(null);
    if (!(await net.run(E.poop, { target }))) setCooldown(0);
  }
  const refuse = (text: string) => { setNotice(text); sfx("no"); };
  // 从按钮上把粑粑拖到人身上松手
  const drag = useRef<{ x: number; y: number; moved: boolean; el: HTMLElement | null } | null>(null), dragged = useRef(false);
  const under = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>("[id^='xb-avatar-']") ?? null;
  const dragMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) return;
    if (!d.moved) { d.moved = true; d.el = document.createElement("div"); d.el.className = "xb-flight is-held"; d.el.append(poopArt()); air.current?.append(d.el); sfx("pick"); }
    const r = root.current!.getBoundingClientRect(); d.el!.style.transform = `translate(${e.clientX - r.x}px,${e.clientY - r.y - 26}px)`;
    const hit = under(e.clientX, e.clientY - 26); root.current!.querySelectorAll(".is-aimed").forEach((x) => x !== hit && x.classList.remove("is-aimed")); hit?.classList.add("is-aimed");
  };
  const dragEnd = (e: React.PointerEvent, cancel = false) => {
    const d = drag.current; drag.current = null; if (!d) return;
    d.el?.remove(); root.current!.querySelectorAll(".is-aimed").forEach((x) => x.classList.remove("is-aimed"));
    if (!d.moved) return;
    dragged.current = true; setTimeout(() => (dragged.current = false), 0);
    const id = cancel ? undefined : under(e.clientX, e.clientY - 26)?.id.replace("xb-avatar-", "");
    if (id) void toss(id); else if (!cancel) refuse("拖到别人身上再松手");
  };
  const poopButton = (testid: string, big = false) => (
    <button type="button" className={"xb-btn is-poop " + (big ? "is-big" : "")} data-testid={testid} disabled={disabled || cooling > 0}
      onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, moved: false, el: null }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={(e) => dragEnd(e, true)}
      onClick={() => { if (dragged.current) return; choose("POOP"); sfx("pick"); }}>
      <CutePoop />{cooling ? `${cooling} 秒` : "扔粑粑"}
    </button>
  );

  // —— 指认、质疑：点两下或按住半秒 ——
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null), holdFired = useRef(false);
  const endHold = () => { if (hold.current) clearTimeout(hold.current); hold.current = null; setHolding(false); };
  useEffect(() => endHold, []);
  async function commit() {
    if (!view || !selected || (mode !== "GUESS" && mode !== "CHALLENGE")) return;
    buzzFor("confirm"); if (await command({ type: mode, target: selected, round: view.round })) choose(null);
  }

  // —— 追光：照着正在说的人、选中的人、正在翻牌的人 ——
  const focus = !view || eyes || over ? null
    : live ? (show.warmup ? view.players[(sweep * 3 + 1) % view.players.length].id : show.verdict ? last!.truth : order[show.focus])
    : revealed ? last!.truth : selected || view.speaker || view.guesser;

  // —— 点座位 ——
  const canCrown = revealed && show.done && !snap?.myCrownVote && !!me;
  function onSeat(id: string, index: number) {
    if (!view) { sfx("pick"); void command({ type: "SWAP_SEAT", target: index }); return; }
    if (canCrown) { sfx("crown"); void command({ type: "CROWN", round: view.round, target: id }); burstAt(id, { n: 24, colors: GOLD, speed: 300, size: 9 }, 0.2); return; }
    if (!talking || eyes) return;
    if (mode === "POOP" || !isGuesser) { void toss(id); return; }
    sfx("pick"); setSelected(id); setArmed(false);
  }
  const seats: SeatState[] = (snap?.players ?? []).map((p) => {
    const vp = view?.players.find((v) => v.id === p.id), at = order.indexOf(p.id), open = at >= 0 && at < show.visible, isG = p.id === view?.guesser;
    const total = last?.delta[p.id] ?? 0, played = show.scores ? total : steps.slice(0, show.settlementIndex + 1).reduce((s, x) => s + (x.delta[p.id] ?? 0), 0);
    const told = explaining ? view!.explanationOrder.indexOf(p.id) < view!.explanationOrder.indexOf(view!.explainer!) && !isG : false;
    const speaking = talking && !eyes && view?.speaker === p.id, muted = !!view && !over && view.muted === p.id;
    const tapThrow = mode === "POOP" || !isGuesser;
    return {
      id: p.id, name: p.name, me: p.id === me, offline: !p.connected, guesser: isG, muted, speaking, told, asleep: eyes, selected: selected === p.id, accused: revealed && last?.selected === p.id,
      score: view ? (revealed ? vp!.score - total + played : vp!.score) : null,
      delta: revealed && show.settlementIndex >= 0 ? played : null, crowns: revealed ? snap?.crownCounts?.[p.id] : 0,
      card: revealed && !isG ? (open ? (vp!.role as "truth" | "bluffer") : null) : undefined,
      focus: live && focus === p.id, poop: now - (stuck[p.id] ?? 0) < POOP_MS ? stuck[p.id] : 0,
      speech: talking && !eyes ? speechOf(snap!, p.id, serverNow) : undefined,
      note: !p.connected ? "掉线" : revealed && last?.selected === p.id ? "被指认" : isG ? ROLES.guesser : muted ? (revealed ? "" : "禁言") : speaking ? (view?.explainer === p.id ? "正在讲" : "在说") : told ? "讲过了" : !view && p.id === snap!.host ? "房主" : p.id === me && !revealed ? "你" : "",
      disabled: disabled || (!view ? !me || p.id === me : revealed ? !canCrown : eyes || over || (tapThrow ? p.id === me : isG)),
      label: `${!view ? (p.id === me ? "你的座位" : "和他换座位") : canCrown ? "送皇冠给" : tapThrow ? "扔向" : "选择"} ${p.name}${tapThrow && view && p.id === me ? "，不能扔自己" : ""}`,
    };
  });

  // —— 追光落点变了就挪灯 ——
  const placeLight = () => {
    const el = root.current, b = focus ? faceBox(focus) : null; if (!el) return;
    el.dataset.lit = String(!!b); if (!b) return;
    const r = el.getBoundingClientRect(), rad = Math.max(b.width, b.height) * 0.62;
    el.style.setProperty("--bx", b.x + b.width / 2 - r.x + "px"); el.style.setProperty("--by", b.y + b.height * 0.55 - r.y + "px"); el.style.setProperty("--br", String(rad / 6));
    el.style.setProperty("--bh", String((b.y + b.height * 0.9 - r.y) / 400)); el.style.setProperty("--bw", String(rad / 100));
  };
  useLayoutEffect(placeLight, [focus, stage, snap?.players.length]);

  // —— 弹层焦点 ——
  useEffect(() => {
    if (!panel) return;
    const prev = document.activeElement as HTMLElement | null, box = panelRef.current;
    box?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanel(null);
      if (e.key !== "Tab" || !box) return;
      const items = box.querySelectorAll<HTMLElement>("button:not(:disabled),input,a,summary"), a = items[0], b = items[items.length - 1]; if (!a) return;
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
    };
    addEventListener("keydown", onKey); return () => { removeEventListener("keydown", onKey); prev?.focus(); };
  }, [panel]);
  useEffect(() => {
    const w = window as unknown as { render_game_to_text?: () => string };
    w.render_game_to_text = () => JSON.stringify({ game: "xb", stage, round: view?.round, question: view?.question, myRole, explainer: view?.explainer, speaker: view?.speaker, players: snap?.players.map((p) => ({ id: p.id, name: p.name })), selected });
    return () => { delete w.render_game_to_text; };
  }, [stage, view, snap, selected, myRole]);

  const dissolve = useRoomDissolve(net.socket, "xb", code, "xb-token:" + code);
  if (dissolve.closed) return <main className="xb-world"><div className="xb-landing"><h1>房间已解散</h1><a className="xb-btn is-hot" href="/">返回大厅</a></div></main>;
  const save = (key: string, value: boolean, set: (v: boolean) => void) => { set(value); safeSet("local", "xb-" + key, value ? "on" : "off"); };
  const toggle = (key: string, text: string, value: boolean, set: (v: boolean) => void, lock = false, testid?: string) => (
    <label className="xb-toggle"><span>{text}{lock && <small>跟随系统的「减少动态效果」</small>}</span><input type="checkbox" role="switch" data-testid={testid} checked={value} disabled={lock} onChange={(e) => save(key, e.target.checked, set)} /></label>
  );
  const btn = (testid: string, icon: string, text: React.ReactNode, onClick: () => void, cls = "", off = false) => <button type="button" className={"xb-btn " + cls} data-testid={testid} disabled={disabled || off} onClick={onClick}><Icon name={icon} />{text}</button>;

  /** 现在是什么情况、我该做什么 */
  const status = !view ? (host ? (snap && snap.players.length < XB_RULES.minPlayers ? `还差 ${XB_RULES.minPlayers - snap.players.length} 人就能开始` : "人齐了，可以开始") : `等房主 ${label(snap?.host)} 开始`)
    : eyes ? "大家同时翻词卡，看完身份等开麦"
    : live ? (show.verdict ? "算分中" : show.warmup ? `${label(view.guesser)}指认了${label(last!.selected)}` : `${label(order[show.focus])}是……`)
    : revealed ? (canCrown ? "点一个人，把「最离谱瞎掰」的皇冠送给他" : host ? "都看完了就开下一轮" : `等 ${label(snap?.host)} 开下一轮`)
    : over ? "" 
    : mode === "GUESS" ? (selected ? `指认${label(selected)}是${ROLES.truth}？定了不能改` : `谁是${ROLES.truth}？点他的头像`)
    : mode === "CHALLENGE" ? (selected ? `对${label(selected)}喊？喊错${ROLES.truth}扣 ${XB_RULES.challengeTruthPenalty} 分` : "觉得谁在瞎掰？点他的头像")
    : mode === "POOP" ? "扔谁？点他的头像"
    : isGuesser && selected ? `想对${label(selected)}做什么？`
    : view.explainer ? (myTalk ? "轮到你讲，说完点「我讲完了」" : `轮到${label(view.explainer)}讲${isGuesser ? "，听完点「下一位」" : ""}`)
    : isGuesser ? "都讲完了。点头像追问，或者直接指认" : `都讲完了，等${label(view.guesser)}追问和指认`;
  const requests = snap?.wordRequests ?? [];

  const board = !snap ? null : !view ? (
    <div className="xb-lobby">
      <div className="xb-lobby-main">
        <h1>{snap.players.length < XB_RULES.minPlayers ? "等朋友进来" : "人齐了，准备开播"}</h1>
        <p>{snap.players.length} / {XB_RULES.maxPlayers} 人。点别人的头像可以换座位，按座位顺序轮流讲。</p>
        {!credentials.code && <button type="button" className="xb-btn" data-testid="xb-invite" onClick={async () => { try { await navigator.clipboard.writeText(location.href); setNotice("邀请链接复制好了"); } catch { net.setError("暂时无法复制，请复制浏览器中的房间链接"); } }}><Icon name="link" />复制邀请链接</button>}
        {host && <HostKickList players={snap.players} me={me} onKick={(id) => void command({ type: "KICK", playerId: id })} />}
      </div>
      <div className="xb-options">
        <div className="xb-seg" role="radiogroup" aria-label="本局圈数" data-testid="xb-cycles" data-value={snap.cycles ?? XB_RULES.defaultCycles}><b>想想</b>
          {XB_RULES.cycleOptions.map((c) => <button type="button" key={c} role="radio" data-testid={"xb-cycles-" + c} aria-checked={(snap.cycles ?? XB_RULES.defaultCycles) === c} disabled={!host || disabled} onClick={() => command({ type: "SET_CYCLES", cycles: c as Cycles })}>每人当 {c} 次</button>)}
        </div>
        <div className="xb-seg" role="radiogroup" aria-label="每人发言计时" data-testid="xb-speech-setting"><b>发言</b>
          {([0, 30, 60] as const).map((s) => <button type="button" key={s} role="radio" aria-checked={(snap.speechSeconds ?? 0) === s} disabled={!host || disabled} onClick={() => command({ type: "SET_SPEECH", seconds: s })}>{s ? `${s} 秒` : "不限时"}</button>)}
        </div>
        <details className="xb-topics" data-testid="xb-topic-picker">
          <summary><b>题目</b><span>{snap.topicThemes?.length ? snap.topicThemes.join("、") : "全部随机"}</span><small>剩 {snap.topicRemaining ?? 0} 题</small></summary>
          <div>
            <button type="button" aria-pressed={!snap.topicThemes?.length} disabled={!host || disabled} onClick={() => command({ type: "SET_TOPICS", themes: [] })}>全部随机</button>
            {TOPIC_THEMES.map((t) => { const on = snap.topicThemes?.includes(t) ?? false; return <button type="button" key={t} aria-pressed={on} disabled={!host || disabled} onClick={() => command({ type: "SET_TOPICS", themes: on ? snap.topicThemes!.filter((x) => x !== t) : [...(snap.topicThemes ?? []), t] })}>{t}</button>; })}
          </div>
        </details>
        {!host && <small>只有房主能改设置</small>}
      </div>
    </div>
  ) : revealed ? (
    <div className="xb-result" data-testid="xb-reveal" data-visible={show.visible} data-scores={show.scores} data-done={show.done} data-settlement={show.settlementIndex}>
      {show.verdict ? <>
        <p className="xb-word-meta"><span>{last!.selected === last!.truth ? "找对了" : "上当了"}</span><span>第 {view.round} 轮</span></p>
        <h1>{view.question}</h1>
        <p className="xb-answer">{view.answer}<a href={view.source} target="_blank" rel="noreferrer">查出处</a></p>
        <ol className="xb-settlement" data-testid="xb-settlement">
          {show.settlementIndex >= 0 && steps.slice(0, last!.challenged ? 2 : 1).slice(0, show.settlementIndex + 1).map((s) => <li key={s.kind} data-testid={"xb-settlement-" + s.kind}><b>{s.kind === "guess" ? "指认" : "放屁"}</b>{view.players.filter((p) => s.delta[p.id]).map((p) => <span key={p.id} className={s.delta[p.id] < 0 ? "xb-negative" : ""}>{p.name} {s.delta[p.id] > 0 ? "+" : "−"}{Math.abs(s.delta[p.id])}</span>)}</li>)}
        </ol>
      </> : <>
        <p className="xb-word-meta"><span>{view.question}</span></p>
        <h1 key={show.focus} className={"xb-suspense " + (show.warmup ? "" : "is-name")}>{show.warmup ? "谁在说真话？" : label(order[show.focus])}</h1>
        <p>{show.warmup ? `${label(view.guesser)}指认了${label(last!.selected)}` : show.visible > show.focus ? (order[show.focus] === last!.truth ? "说的是真的！" : "一直在瞎掰！") : show.focus === order.length - 1 ? "最后一张……" : "是真话，还是瞎掰？"}</p>
      </>}
    </div>
  ) : (
    <WordCard view={view} role={myRole} eyes={eyes} left={eyesLeft} onFlip={() => sfx("flip")}>
      {!eyes && !view.muted && !requests.includes(me!) && <button type="button" className="xb-link" data-testid="xb-request-word" disabled={disabled} onClick={() => command({ type: "REQUEST_WORD", round: view.round })}>我认识这个词</button>}
      {!eyes && requests.includes(me!) && <span className="xb-link">已申请换词</span>}
    </WordCard>
  );

  const confirmId = mode === "GUESS" ? "xb-guess-confirm" : "xb-challenge-confirm";
  const actions = !view ? <button type="button" className="xb-btn is-hot is-big" data-testid="xb-start" disabled={disabled || !host || snap!.players.length < XB_RULES.minPlayers} onClick={() => command({ type: "START" })}><Icon name="mic" />{host ? "开始游戏" : "等房主开始"}</button>
    : eyes ? null
    : live ? btn("xb-skip", "next", "跳过，直接看结果", () => { safeSet("session", "xb-reveal-done:" + cueKey, "1"); setSkipped(true); sfx("flip"); }, "is-big")
    : revealed ? <><button type="button" className="xb-btn is-hot is-big" data-testid="xb-next" disabled={disabled || !host} onClick={() => command({ type: "NEXT", round: view.round })}>{host ? (view.round === view.totalRounds ? "看最终排名" : "下一轮") : "等房主继续"}</button>{btn("xb-recap", "swap", "回放", () => setPanel("recap"))}</>
    : over ? <><button type="button" className="xb-btn is-hot is-big" data-testid="xb-rematch" disabled={disabled || !host} onClick={() => command({ type: "REMATCH" })}>{host ? "再来一局" : "等房主再开一局"}</button>{btn("xb-recap", "swap", "回放", () => setPanel("recap"))}</>
    : mode === "GUESS" || mode === "CHALLENGE" ? <>
        <button type="button" className={`xb-btn is-hot is-big is-hold ${holding ? "is-holding" : ""}`} data-testid={confirmId} disabled={disabled || !selected}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); holdFired.current = false; setHolding(true); hold.current = setTimeout(() => { holdFired.current = true; setHolding(false); void commit(); }, 500); }}
          onPointerUp={endHold} onPointerCancel={endHold}
          onClick={() => { if (holdFired.current) { holdFired.current = false; return; } if (armed) void commit(); else { setArmed(true); sfx("pick"); } }}>
          <Icon name={mode === "GUESS" ? "aim" : "horn"} />{!selected ? "先点一个头像" : armed ? `再点确认${mode === "GUESS" ? "指认" : "开喊"}` : mode === "GUESS" ? `指认 ${label(selected)}` : `对 ${label(selected)} 喊`}
        </button>
        {btn("xb-cancel", "swap", "取消", () => choose(null))}
      </>
    : mode === "POOP" ? <><p className="xb-hint">点谁扔谁</p>{btn("xb-cancel", "swap", "取消", () => choose(null))}</>
    : isGuesser && selected ? <>
        {btn("xb-act-call", "ask", "请他再说说", () => { void command({ type: "CALL", target: selected, round: view.round }); setSelected(""); }, "", view.muted === selected)}
        {btn("xb-act-guess", "aim", "指认他", () => { setMode("GUESS"); setArmed(true); sfx("pick"); }, "is-hot")}
        {!view.muted && btn("xb-act-challenge", "horn", "你在放屁！", () => { setMode("CHALLENGE"); setArmed(true); sfx("pick"); })}
        {btn("xb-act-poop", "next", "扔粑粑", () => { void toss(selected); setSelected(""); }, "", cooling > 0)}
      </>
    : isGuesser ? <>
        {view.explainer && btn("xb-explain-next", "next", "下一位", () => command({ type: "EXPLAIN_NEXT", round: view.round }), "is-hot is-big")}
        {btn("xb-primary", "aim", view.explainer ? "指认" : `指认${ROLES.truth}`, () => { choose("GUESS"); sfx("pick"); }, view.explainer ? "" : "is-hot is-big")}
        {btn("xb-challenge", "horn", view.muted ? "喊过了" : "你在放屁！", () => { choose("CHALLENGE"); sfx("pick"); }, "", !!view.muted)}
        {poopButton("xb-poop")}
      </>
    : <>
        {myTalk && btn("xb-explain-next", "next", "我讲完了", () => command({ type: "EXPLAIN_NEXT", round: view.round }), "is-hot is-big")}
        {!view.explainer && view.muted !== me && btn("xb-speak", "mic", view.speaker === me ? "说完了" : "我要说话", () => command({ type: "SPEAK", target: view.speaker === me ? null : me!, round: view.round }), view.speaker === me ? "is-hot" : "")}
        {poopButton("xb-primary", !myTalk)}
      </>;
  const mine = me ? stuck[me] ?? 0 : 0;

  return (
    <>
      {net.socket && <SeatReclaimDialog socket={net.socket} game="xb" code={code} />}
      <main ref={root} className={"xb-world " + (still ? "xb-power-save" : "")} data-stage={stage} data-party={!!credentials.code} data-fast={warm} data-tall-gap={!!snap && snap.players.length <= 7}
        onPointerDownCapture={(e) => {
          const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return;
          if (!b.disabled) { if (!b.classList.contains("xb-seat")) sfx("tap"); return; }
          sfx("no");
          setNotice(!net.connected ? "正在重连，稍等" : net.busy ? "正在等服务器确认" : b.dataset.testid === "xb-challenge" ? "这轮已经喊过了" : b.classList.contains("xb-seat") ? (!view ? "这就是你的座位" : eyes ? "还在闭眼" : revealed ? "现在点不了" : mode === "POOP" || !isGuesser ? "不能扔自己，留点面子" : `不能选${ROLES.guesser}自己`) : cooling ? `歇一下，再等 ${cooling} 秒` : !host && (!view || revealed || over) ? "等房主操作" : "现在点不了");
        }}>
        <StudioScene air={airState} />
        <header className="xb-topbar">
          <a href="/" aria-label="返回桌游合集" className="xb-home"><Icon name="mic" /></a>
          <strong>{code || "瞎掰王"}</strong>
          <span className="xb-on-air" data-air={airState} data-testid="xb-on-air">{airText[airState]}</span>
          {view && !over && <span className="xb-round">{view.round}/{view.totalRounds}<span className="xb-wide"> 轮</span></span>}
          <i className="xb-gap" />
          {talking && !eyes && <span className="xb-clock" role="timer" data-late={secs <= 30} aria-label={`参考计时 ${secs} 秒，不会自动结束`} style={{ "--p": secs / 180 } as React.CSSProperties}>{secs ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : "自由聊"}</span>}
          <button type="button" className="xb-btn is-menu" data-testid="xb-menu" onClick={() => setPanel("menu")}><Icon name="menu" />菜单</button>
        </header>
        {!net.connected && <div className="xb-offline" role="status" data-testid="xb-offline">正在重连，已填的内容不会丢</div>}
        {!code ? (
          <div className="xb-landing">
            <div className="xb-landing-hosts" aria-hidden="true">{[6, 0, 1, 7, 8].map((i) => <HostPortrait key={i} seat={i} />)}</div>
            <h1>瞎掰王</h1>
            <p>一个冷门词，只有一个人知道真解释，其他人全靠编。</p>
            {net.error && <p className="xb-error" role="alert">{net.error}</p>}
            <button type="button" className="xb-btn is-hot is-big" data-testid="xb-create" disabled={disabled} onClick={async () => { const r = await net.run(E.create, {}); if (r?.code) location.href = "/?game=xb&room=" + r.code; }}>开个房间</button>
            <form onSubmit={(e) => { e.preventDefault(); if (/^[A-Z0-9]{6}$/.test(roomInput)) location.href = "/?game=xb&room=" + roomInput; }}>
              <input id="xb-room-input" aria-label="房间号" maxLength={6} placeholder="6 位房间号" value={roomInput} onChange={(e) => { const v = e.target.value.toUpperCase(); setRoomInput(v); safeSet("session", "xb-room-input", v); }} />
              <button className="xb-btn" disabled={!/^[A-Z0-9]{6}$/.test(roomInput)}>加入</button>
            </form>
            <small>{XB_RULES.minPlayers}–{XB_RULES.maxPlayers} 人，边开语音边玩</small>
          </div>
        ) : !snap ? (
          <div className="xb-landing">
            <div className="xb-landing-hosts" aria-hidden="true">{[3, 5, 9].map((i) => <HostPortrait key={i} seat={i} />)}</div>
            <h1>你叫什么？</h1>
            {net.error && <p className="xb-error" role="alert">{net.error}</p>}
            <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) void net.run(E.join, { code, name }); }}>
              <input id="xb-name" aria-label="你的昵称" autoComplete="nickname" maxLength={16} value={name} placeholder="最多 16 个字" onChange={(e) => { setName(e.target.value); safeSet("local", "xb-name", e.target.value); }} />
              <button className="xb-btn is-hot" data-testid="xb-join" disabled={disabled || !name.trim()}>进房间</button>
            </form>
            <small>刷新或掉线后，用这台设备回来还是你</small>
          </div>
        ) : over ? (
          <div className="xb-finale" data-testid="xb-finale">
            <p className="xb-finale-kicker">今晚的瞎掰王</p>
            <h1 data-testid="xb-winners">{view!.winners.length > 1 ? `${view!.winners.length} 人并列第一` : label(view!.winners[0])}</h1>
            <div className="xb-podium">
              {[2, 1, 3].map((rank) => { const group = view!.standings.filter((p) => p.rank === rank); return group.length ? (
                <div key={rank} className={"place-" + rank} data-n={group.length} data-testid={"xb-podium-level-" + rank}>
                  <div className="xb-podium-hosts">{group.map((g) => { const p = ranking(view!).find((x) => x.id === g.id)!; return <span key={g.id} data-rank={g.rank}><HostPortrait seat={p.seat} /><b>{p.name}</b><strong className={p.score < 0 ? "xb-negative" : ""}>{p.score} 分</strong></span>; })}</div>
                  <i>{rank}</i>
                </div>) : null; })}
            </div>
            {view!.standings.some((p) => p.rank > 3) && <ol className="xb-final-ranks" aria-label="其他玩家排名">{view!.standings.filter((p) => p.rank > 3).map((p) => <li key={p.id}><i>{p.rank}</i><b>{label(p.id)}</b><strong className={p.score < 0 ? "xb-negative" : ""}>{p.score} 分</strong></li>)}</ol>}
            <ul className="xb-titles">{titles(view!, snap.funHits ?? {}, snap.crownTotals ?? {}).map((t) => <li key={t.title}><small>{t.title}</small><b>{t.names}</b></li>)}</ul>
          </div>
        ) : <>
          <section className="xb-board" aria-label="当前游戏舞台" role={eyes ? "dialog" : undefined} data-testid={eyes ? "xb-eyes" : undefined}>{board}</section>
          <Cast seats={seats} empty={!view ? Math.max(0, XB_RULES.minPlayers - snap.players.length) : 0} still={still} onSeat={onSeat} onLayout={placeLight} />
          <div className="xb-hole" aria-hidden="true" /><div className="xb-cone" aria-hidden="true" />
        </>}
        {snap && (
          <footer className="xb-dock" data-testid="xb-dock">
            {requests.length > 0 && talking && !eyes && !view!.muted && <div className="xb-swap" role="status"><span>{requests.map(label).join("、")}认识这个词</span>{host ? <button type="button" className="xb-btn" data-testid="xb-swap-word" disabled={disabled} onClick={() => command({ type: "SWAP_TOPIC", round: view!.round })}>换一个词</button> : <span>等房主换词</span>}</div>}
            {(notice || status || slow) && <p className="xb-status" aria-live="polite" data-testid={talking ? "xb-explanation-order" : "xb-status"} data-notice={!!notice || slow} data-mine={talking && !eyes && (isGuesser || myTalk)}>{slow ? "网络有点慢……" : notice || status}</p>}
            {talking && !eyes && view!.muted && !mode && <p className="xb-muted-note" data-testid="xb-muted">{view!.muted === me ? "你这轮被禁言了，还能扔粑粑" : `${label(view!.muted)}被禁言，仍然可以指认`}</p>}
            {/* 换阶段时按钮整组重建：按住指认的手指松开时，不能点到新冒出来的「跳过」「下一轮」 */}
            {actions && <div className="xb-actions" key={`${stage}:${live}`}>{actions}{now - mine < POOP_MS && <button type="button" className="xb-btn is-shake" data-testid="xb-shake-off" onClick={() => { sfx("shake"); burstAt(me!, { n: 14, colors: MUCK, kind: "blob", speed: 380, size: 7 }, 0.3); setStuck((o) => ({ ...o, [me!]: 0 })); }}>抖掉</button>}</div>}
          </footer>
        )}
        {panel && (
          <div className="xb-overlay" onClick={(e) => { if (e.target === e.currentTarget) setPanel(null); }}>
            <section className="xb-panel" ref={panelRef} role="dialog" aria-modal="true" aria-label={panel === "rules" ? "玩法规则" : panel === "recap" ? "节目回放" : "菜单"}>
              <button type="button" className="xb-btn xb-close" aria-label="关闭面板" onClick={() => setPanel(null)}>关闭</button>
              {panel === "rules" ? <Rules /> : panel === "recap" ? <><h2>节目回放</h2><TruthRecap snap={snap!} /></> : <>
                <h2>菜单</h2>
                {toggle("sound", "音效", sound, setSoundOn)}
                <label className="xb-toggle"><span>音量</span><input data-testid="xb-volume" aria-label="音量" type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => { const v = Number(e.target.value); setVolume(v); safeSet("local", "xb-volume", String(v)); }} onPointerUp={() => sfx("coin")} /></label>
                {toggle("vibration", "震动", vibration, setVibration)}
                {toggle("animation", "动画", animations, setAnimations, reduced)}
                {toggle("power-save", "省电模式", powerSave || reduced, setPowerSave, reduced, "xb-power-save")}
                <div className="xb-menu-links">
                  <button type="button" className="xb-btn" onClick={() => setPanel("rules")}>玩法规则</button>
                  <button type="button" className="xb-btn" data-testid="xb-reopen-tutorial" onClick={() => { setPanel(null); setTutorial((v) => v + 1); }}>新手教学</button>
                  {!!view?.history.length && <button type="button" className="xb-btn" onClick={() => setPanel("recap")}>节目回放</button>}
                  {!credentials.code && host && <button type="button" className="xb-btn is-danger" disabled={dissolve.busy} onClick={dissolve.dissolve}>解散房间</button>}
                  <a className="xb-btn" href="/">回大厅</a>
                </div>
                {dissolve.error && <p role="alert">{dissolve.error}</p>}
              </>}
            </section>
          </div>
        )}
        {combo && combo.count > 1 && now - combo.at < 2600 && <aside className="xb-combo" key={combo.count} role="status">{label(combo.id)} 连中 {combo.count} 发</aside>}
        {moment && <div className="xb-moment" data-kind={moment.kind} key={moment.id} role="status" style={{ "--ms": moment.ms + "ms" } as React.CSSProperties}><b>{moment.title}</b>{moment.sub && <span>{moment.sub}</span>}</div>}
        <div className="xb-air" ref={air} aria-hidden="true" />
        <span hidden ref={poopSource}><CutePoop /></span>
        <canvas className="xb-canvas" ref={canvas} aria-hidden="true" />
        <FirstGame joined={!!me} request={tutorial} />
      </main>
    </>
  );
}
