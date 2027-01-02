import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPE, type ReactNode } from "react";
import { aims, canMod, home, mate, mayCast, mine, purse, replies, routes, sideOf, steps, trip, type Args, type Go, type Mod, type Move, type View } from "../../../../packages/wandering-towers/src/engine.ts";
import { alone, isDice, spell, typeOf, type SpellId } from "../../../../packages/wandering-towers/src/data.ts";
import { on, seen, top, towTrip, wizTrip, type Board } from "../../../../packages/wandering-towers/src/board.ts";
import { spotKey, Stage, TINT, type Spot, type Tier } from "./scene.ts";
import { Show, type Hud } from "./show.ts";
import { A, Card, cardName, Cost, Die, SpellCard } from "./cards.tsx";
import { PHRASES, type Line } from "../../../../packages/wandering-towers/src/protocol.ts";
import { Over } from "./Over.tsx";
import { FlatBoard } from "./FlatBoard.tsx";
import { cue } from "./sfx.ts";

export interface TableProps { view: View; me: number; names: string[]; tints: number[]; /** 送出一步，成了返回 true */ act: (m: Move) => Promise<boolean>; rate?: number; tier?: Tier; preferFlat?: boolean; /** 这一步还剩多久（毫秒），演出还要多久 */ wait?: { left: number; total: number; hold: number } | null; chat?: Line[]; off?: boolean[]; /** 结算页最下面那排按钮 */ again?: ReactNode; /** 镜头少动 */ still?: boolean; onIdle?: () => void; expose?: (s: Stage, show: Show) => void; menu?: () => void }
type Sel = { k: "card"; card: number; mod?: Mod } | { k: "spell"; id: SpellId; plume?: boolean } | { k: "push" } | { k: "book"; plume?: boolean } | { k: "dump" } | { k: "plume" } | { k: "walk" } | null;
type Extra = { go?: Go; also?: Go; rider?: number; bird?: boolean };
const goSpot = (g: Go): Spot => g.kind === "w" ? { k: "w", w: g.w } : { k: "t", s: g.s, c: g.c };
const toGo = (a: Spot): Go | null => a.k === "w" ? { kind: "w", w: a.w } : a.k === "t" ? { kind: "t", s: a.s, c: a.c } : null;
const WALK: Partial<Record<SpellId, number>> = { stepWizard: 1, backWizard: -1, sprintWizard: 6, stepTower: 2, backTower: -2, sprintTower: 6 };
/** 放法术还差选什么：巫师、塔、格子、另一格、方向、步数、对谁 */
function need(id: SpellId, list: Args[], a: Args): { k: "done" } | { k: "spots"; list: [Spot, Args][] } | { k: "btn"; list: [string, Args][]; of: "dir" | "n" | "seat" } | { k: "none" } {
  if (!list.length) return { k: "none" }; const f = list[0];
  if (id === "swapTops") { if (a.s === undefined) return { k: "spots", list: [...new Set(list.flatMap(x => [x.s!, x.z!]))].map(s => [{ k: "s", s }, { s }]) }; if (a.z === undefined) return { k: "spots", list: [...new Set(list.flatMap(x => x.s === a.s ? [x.z!] : x.z === a.s ? [x.s!] : []))].map(z => [{ k: "s", s: z }, { ...a, z }]) }; return { k: "done" }; }
  const left = list.filter(x => (a.w === undefined || x.w === a.w) && (a.s === undefined || x.s === a.s && x.c === a.c));
  if (f.w !== undefined && a.w === undefined) return { k: "spots", list: [...new Set(list.map(x => x.w!))].map(w => [{ k: "w", w }, { w }]) };
  if (f.s !== undefined && a.s === undefined) return { k: "spots", list: list.map(x => [x.c === undefined ? { k: "s", s: x.s! } : { k: "t", s: x.s!, c: x.c }, { ...a, s: x.s!, ...(x.c === undefined ? {} : { c: x.c }) }]) };
  for (const of of ["dir", "n", "seat"] as const) if (f[of] !== undefined && a[of] === undefined) return { k: "btn", of, list: left.map(x => ["", { ...a, [of]: x[of] }]) };
  return { k: "done" };
}

/** 剩下多少秒。演出还没完时先不数 */
function Clock({ wait, k }: { wait: { left: number; total: number; hold: number }; k: string }) {
  const end = useRef(0), [left, set] = useState(wait.left); useEffect(() => { end.current = performance.now() + wait.left; let was = 99; const t = setInterval(() => { const q = Math.max(0, end.current - performance.now()); set(q); const n = Math.ceil(q / 1000); if (n <= 5 && n > 0 && n !== was) cue("tick"); was = n; }, 200); return () => clearInterval(t); }, [k, wait.left]);
  const q = Math.min(1, left / wait.total), n = Math.ceil(Math.min(left, wait.total) / 1000); return <span className="wft-time" data-hot={n <= 10 || undefined} aria-label={`还有 ${n} 秒`}><i style={{ transform: `scaleX(${q})` }}/><em>{n}</em></span>;
}
export function Table({ view: v, me: seat, names, tints, act, rate = 1, tier = 2, preferFlat = false, wait, chat, off: away, again, still = false, onIdle, expose, menu }: TableProps) {
  // 旁观的人按第一个座位看桌面，但是什么都不能点
  const me = Math.max(0, seat), watch = seat < 0;
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), st = useRef<Stage | null>(null), show = useRef<Show | null>(null), [ready, setReady] = useState(false), [animatedHud, setHud] = useState<Hud | null>(null), [flat, setFlat] = useState(preferFlat), [sel, setSel] = useState<Sel>(null), [ex, setEx] = useState<Extra>({}), [args, setArgs] = useState<Args>({}), [busy, setBusy] = useState(false), [near, setNear] = useState(false), ctx = useRef({ names, tints }); ctx.current = { names, tints };
  const tintOf = (seat: number) => tints[alone(v.mode) ? 0 : seat] ?? seat;

  const previousPref = useRef(preferFlat), flatReason = useRef<string | undefined>(preferFlat ? "preference" : undefined);
  useEffect(() => {
    if (previousPref.current === preferFlat) return;
    previousPref.current = preferFlat; flatReason.current = preferFlat ? "preference" : undefined;
    if (!preferFlat) { setReady(false); setHud(null); }
    setNear(false); setFlat(preferFlat);
  }, [preferFlat]);

  // ———— 立体桌面 ————
  useEffect(() => {
    if (flat) return;
    const canvas = cv.current!;
    let active = true, scene: Stage | null = null, needsResize: (() => void) | null = null;
    const fallback = (reason: string) => { if (active) { active = false; flatReason.current = reason; st.current = show.current = null; setNear(false); setFlat(true); } };
    const lost = (event: Event) => { event.preventDefault(); fallback("context-lost"); };
    const deadline = window.setTimeout(() => fallback("timeout"), 10000), abort = new AbortController();
    canvas.addEventListener("webglcontextlost", lost);
    void (async () => {
      let phase = "webgl-init";
      try {
        const s = scene = new Stage(canvas);
        // 某些驱动会给 WebGL2 context，却无法链接场景着色器；Three 此时不抛异常。
        s.renderer.debug.onShaderError = () => fallback("shader");
        try { s.lite = localStorage.getItem("wft-lite") === "1"; } catch { /* 无痕模式 */ }
        s.tier = s.lite ? 0 : tier; s.own = watch ? -1 : tintOf(me); s.still = still;
        s.renderer.shadowMap.enabled = s.tier > 0; s.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
        phase = "assets"; await s.load(abort.signal);
        if (!active) return;
        phase = "scene-init"; st.current = s;
        const size = () => {
          if (!active || !box.current) return;
          const r = box.current.getBoundingClientRect(), big = r.width > r.height;
          const pad = big ? r.height < 480 ? { top: 34, bottom: 112 } : { top: 62, bottom: 180 } : { top: 66, bottom: 234 };
          const q = Math.max(1, r.width - (big ? 250 : 0)) / Math.max(1, r.height - pad.top - pad.bottom);
          if (!s.spots.length) s.place(v.board.n, q);
          s.size(Math.max(1, r.width), Math.max(1, r.height), pad);
        };
        size();
        const sh = show.current = new Show(s, v, me, () => ctx.current.names, x => ctx.current.tints[x] ?? x,
          h => { if (active) setHud(h); }, rate);
        s.run(() => fallback("draw")); expose?.(s, sh); setReady(true); clearTimeout(deadline);
        needsResize = size; addEventListener("resize", size);
      } catch { fallback(phase); }
    })();
    return () => {
      active = false; clearTimeout(deadline); canvas.removeEventListener("webglcontextlost", lost);
      if (needsResize) removeEventListener("resize", needsResize);
      abort.abort(); scene?.stop(); st.current = show.current = null;
    };
  }, [flat]);
  useEffect(() => {
    if (flat) { onIdle?.(); return; }
    if (ready && show.current) { show.current.push(v); void show.current.done().then(() => onIdle?.()); }
  }, [v, ready, flat]);
  // 平面桌面直接采用服务器给当前座位的公开视图，不等三维动画，不另存一套游戏状态。
  const hud: Hud | null = flat ? { turn: v.turn, plumes: v.plumes, end: v.step === "over", done: v.step === "over",
    pots: v.pots, home: v.pots.map((_, i) => home(v.board, i)), card: null, flash: null, busy: false, seq: v.seq } : animatedHud;
  const quiet = (flat || ready) && !!hud && !hud.busy && hud.seq === v.seq, mineNow = quiet && !watch && v.turn === me && (v.step === "turn" || v.step === "dice" || v.step === "nudge"), asked = quiet && !watch && v.step === "ask" && !!v.ask?.who.includes(me) && !v.ask.said.includes(me);
  useEffect(() => { setSel(null); setEx({}); setArgs({}); }, [v.seq]);
  useEffect(() => { const s = st.current; if (s) { s.still = still; if (still) s.focus(); } }, [still, ready]);
  useEffect(() => { if (asked) { cue("ask"); navigator.vibrate?.(30); } }, [asked]);

  // ———— 现在能点什么 ————
  const b = v.board, dice = v.step === "dice" && v.cur ? v.cur.card : null, card = dice ?? (sel?.k === "card" ? sel.card : null), mod = sel?.k === "card" ? sel.mod ?? null : null, ask = asked ? v.ask : null, menu_ = useMemo(() => ask && ["window", "again", "free"].includes(ask.kind) ? replies(v, me) : [], [v, asked]), need_ = sel?.k === "spell" ? need(sel.id, ask ? menu_.find(x => x.id === sel.id)?.args ?? [] : aims(v, me, sel.id), args) : null;
  const birdOn = card !== null && v.board.raven !== null && typeOf(card).rolls > 0, webN = ex.go && "web" in ex.go ? ex.go.web : undefined;
  const needRoll = card !== null && dice === null && isDice(card);
  const walks = useMemo(() => mineNow && card !== null && !needRoll ? routes(v, me, card, mod) : [], [v, card, mod, mineNow, needRoll]);
  const spots: [Spot, () => void][] = useMemo(() => {
    if (!mineNow && !asked) return [];
    if (need_?.k === "spots") return need_.list.map(([s, a]) => [s, () => setArgs(a)]);
    if (need_) { const a = args; return a.w !== undefined ? [[{ k: "w", w: a.w }, () => {}]] : a.s !== undefined ? [[a.c === undefined ? { k: "s", s: a.s } : { k: "t", s: a.s, c: a.c }, () => {}]] : []; }
    if (ask?.kind === "guess") return b.towers.flatMap((l, s) => l.map((_, c) => [{ k: "t", s, c }, () => setEx({ go: { kind: "t", s, c } })] as [Spot, () => void]));
    if (sel?.k === "walk") return b.wiz.flatMap((_, w) => [1, 2, 3, 4, 5, 6].some(n => wizTrip(b, w, n)) ? [[{ k: "w", w }, () => setArgs({ w })] as [Spot, () => void]] : []);
    if (v.step === "nudge") return b.towers.flatMap((l, s) => l.flatMap((_, c) => towTrip(b, s, c, 1) ? [[{ k: "t", s, c }, () => setEx({ go: { kind: "t", s, c } })] as [Spot, () => void]] : []));
    if (mod === "carry" && ex.go?.kind === "w") { const g = ex.go, p = seen(b, g.w); if (p) return on(b, p.s).filter(w => w !== g.w && mine(v, me, w)).map(w => [{ k: "w", w }, () => setEx({ go: g, rider: w })]); }
    if (mod === "both" && ex.go) { const g = ex.go; return [...walks.filter(x => x.kind !== g.kind).map(x => [goSpot(x), () => setEx({ go: g, also: x })] as [Spot, () => void])]; }
    const got = new Set<string>(); return walks.flatMap(g => { const k = spotKey(goSpot(g)); if (got.has(k)) return []; got.add(k); const { web: _, ...bare } = g; return [[goSpot(g), () => setEx({ go: mod === "precise" ? bare : g })] as [Spot, () => void]]; });
  }, [v, sel, ex, args, mineNow, asked, walks]);
  const picked: Spot | null = ex.also ? goSpot(ex.also) : ex.rider !== undefined ? { k: "w", w: ex.rider } : ex.go && mod !== "carry" && mod !== "both" ? goSpot(ex.go) : need_?.k === "done" || need_?.k === "btn" || sel?.k === "walk" ? args.w !== undefined ? { k: "w", w: args.w } : args.s !== undefined ? args.c === undefined ? { k: "s", s: args.s } : { k: "t", s: args.s, c: args.c } : null : null;
  const plan = useMemo(() => {
    if (ask?.kind === "guess" || mod === "precise" && !webN) return null; if (sel?.k === "walk") { if (args.w === undefined || !args.n) return null; const go = { kind: "w" as const, w: args.w }, r = wizTrip(b, args.w, args.n); return r ? { go, r, n: args.n } : null; } const go = ex.go ?? (need_ && sel?.k === "spell" ? args.w !== undefined ? { kind: "w" as const, w: args.w } : args.s !== undefined && args.c !== undefined ? { kind: "t" as const, s: args.s, c: args.c } : null : null); if (!go) return null;
    const n = v.step === "nudge" ? 1 : sel?.k === "spell" ? sel.id === "control" ? args.n ?? 0 : WALK[sel.id] ?? 0 : card === null ? 0 : steps(v, card, mod)[go.kind]; if (!n) return null; const r = trip(b, go, n, mod); return r ? { go, r, n } : null;
  }, [ex, args, sel, v, asked]);
  useEffect(() => {
    const s = st.current; if (!s || !quiet) return; /* 自动测试用：现在能点的地方在屏幕哪里 */ Object.assign(cv.current!, { spots: () => spots.map(x => s.screen(s.spotAt(x[0]))) }); s.mark(spots.map(x => x[0]), picked); s.preview(plan ? plan.r.path : null, TINT[tintOf(me)], !!plan?.r.enter);
    if (near) return; if (plan) s.fit([...plan.r.path.flatMap(x => s.column(x)), ...s.column(plan.go.kind === "w" ? seen(b, plan.go.w)!.s : plan.go.s)], 1.5); else if (spots.length && sel) s.fit(spots.flatMap(x => { const q = s.spotAt(x[0]); return [q.clone().setX(q.x - .9), q.clone().setX(q.x + .9), q.clone().setY(q.y + 1.45), q.clone().setY(.3).setZ(q.z + .6)]; }), 1.45); else if (spots.length) s.focus(); else if (v.step !== "over") s.relax();
  }, [spots, picked && spotKey(picked), plan, quiet]);

  // ———— 手指：点、拖、两指拉近 ————
  const ptr = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0), gap = useRef(0), at = (e: RPE) => { const r = cv.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: RPE) => { ptr.current.set(e.pointerId, at(e)); moved.current = ptr.current.size > 1 ? 99 : 0; gap.current = 0; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: RPE) => { const m = ptr.current, p = m.get(e.pointerId), s = st.current; if (!p || !s) return; const q = at(e); moved.current += Math.abs(q.x - p.x) + Math.abs(q.y - p.y); m.set(e.pointerId, q); if (m.size === 2) { const [a, z] = [...m.values()], d = Math.hypot(a.x - z.x, a.y - z.y); if (gap.current) { s.zoom(d / gap.current, (a.x + z.x) / 2, (a.y + z.y) / 2); setNear(s.zoomed); } gap.current = d; } else if (moved.current > 8) s.pan(q.x - p.x, q.y - p.y); };
  const upp = (e: RPE) => { const p = ptr.current.get(e.pointerId), s = st.current; ptr.current.delete(e.pointerId); if (!p || !s || moved.current > 12) return; if (hud?.busy) { show.current?.skip(); return; } const h = s.hit(p.x, p.y); if (!h) return; const f = spots.find(x => spotKey(x[0]) === spotKey(h)); if (f) { cue("tap"); f[1](); } };
  const [said, setSaid] = useState<Line[]>([]), heard = useRef(chat?.at(-1)?.id ?? 0);
  useEffect(() => { const list = (chat ?? []).filter(x => x.id > heard.current); if (!list.length) return; heard.current = list.at(-1)!.id; cue("tap"); setSaid(o => [...o.filter(x => !list.some(y => y.seat === x.seat)), ...list]); const t = setTimeout(() => setSaid(o => o.filter(x => !list.includes(x))), 3600); return () => clearTimeout(t); }, [chat?.at(-1)?.id]);
  const send = async (m: Move) => { setBusy(true); cue("tap"); await act(m); setBusy(false); };
  const choose = (x: Sel) => { cue("tap"); setSel(x); setEx({}); setArgs({}); };

  // ———— 提示和按钮 ————
  const side = sideOf(v, me), money = purse(v, me), who = (i: number) => i === me ? "你" : names[i]; let line = "", sub = ""; const btn: { t: string; go: () => void; main?: boolean; id?: string; on?: boolean }[] = [];
  const effect = (p: NonNullable<typeof plan>, bd: Board = b) => { if (p.go.kind === "w") return p.r.enter ? "走进乌鸦堡" : on(bd, p.r.to).length ? "和别人站在一起" : top(bd, p.r.to) ? "站上塔顶" : "落到地面"; const c = on(bd, p.r.to).length, pot = v.pots[side]; return c ? `盖住 ${c} 个巫师${pot.empty ? "，装满 1 瓶药水" : "，药水已经全满了"}` : "没盖住人"; };
  if (v.step === "over") line = "这局结束了"; else if (!quiet) line = ""; else if (ask && sel?.k !== "spell") {
    const spells = (free: boolean) => { for (const x of menu_) btn.push({ t: spell(x.id).name + (free ? "" : `，${spell(x.id).cost} 瓶`), go: () => choose({ k: "spell", id: x.id }) }); };
    if (ask.kind === "window" || ask.kind === "again") { const again = ask.kind === "again"; line = again ? "要不要再放一次" : ask.at === "before" ? `${who(v.turn)}要走了，要插手吗` : "走完了，要插手吗"; sub = again ? "" : "大家同时决定，离出牌的人近的先放"; spells(false); btn.push({ t: again ? "不放了" : "不插手", main: true, id: "pass", go: () => void send({ type: "PASS" }) }); if (!again) btn.push({ t: "这回合都不插手", go: () => void send({ type: "PASS", all: true }) }); }
    else if (ask.kind === "ward") { line = "女巫盯上你了"; const p = v.pots[side]; sub = p.full + p.hagFull ? "不挡就倒掉 1 瓶药水" : "不挡就要多装 1 个空瓶"; btn.push({ t: "用 1 根羽毛挡住", main: true, id: "ward", go: () => void send({ type: "WARD", yes: true }) }, { t: "不挡", go: () => void send({ type: "WARD", yes: false }) }); }
    else if (ask.kind === "free") { line = "魔法塔送你一个法术"; sub = "不用药水，选一个放"; spells(true); btn.push({ t: "不放", go: () => void send({ type: "PASS" }) }); }
    else if (ask.kind === "precise") { line = "撞上蛛网了"; sub = "不管它，就照原来的步数再走一次。用 2 瓶施精准着陆，能改成走 1 到 3 步"; for (const n of [1, 2, 3]) btn.push({ t: `再走 ${n} 步`, go: () => void send({ type: "PICK", n }) }); btn.push({ t: "照原步数走", main: true, go: () => void send({ type: "PASS" }) }); }
    else if (ask.kind === "trade") { line = `${who(v.turn)}给你这张：${cardName(ask.card!)}`; sub = "点一张手牌还给搭档，或者把它退回去"; btn.push({ t: "退回去", go: () => void send({ type: "GIVE", card: ask.card! }) }); if (sel?.k === "card") btn.push({ t: "换这张", main: true, go: () => void send({ type: "GIVE", card: sel.card }) }); }
    else { line = "女巫被压在哪一层"; sub = "点一层塔。猜错了这回合就结束"; const g = ex.go; if (g?.kind === "t") btn.push({ t: "就猜这一层", main: true, id: "guess", go: () => void send({ type: "GUESS", s: g.s, c: g.c }) }); }
  } else if (v.step === "ask" && !(ask && sel?.k === "spell")) line = v.ask!.kind === "trade" ? "等搭档换牌" : v.ask!.kind === "ward" ? "等大家挡女巫" : `等${v.ask!.who.filter(i => !v.ask!.said.includes(i)).map(who).join("、")}决定`;
  else if (!mineNow && !(sel?.k === "spell" && ask)) line = `等${who(v.turn)}出牌`;
  else if (v.step === "nudge") { line = ex.go ? "把它往前推 1 步" : "整手换掉了，还能推一座塔 1 步"; if (plan) { sub = effect(plan); btn.push({ t: "推 1 步", main: true, go: () => void send({ type: "NUDGE", go: { s: (ex.go as { s: number }).s, c: (ex.go as { c: number }).c } }) }); } btn.push({ t: "不推", go: () => void send({ type: "NUDGE", go: null }) }); }
  else if (sel?.k === "spell") {
    const s = spell(sel.id), q = need_!, how = ask?.kind === "free" ? "施法，不用药水" : sel.plume ? "施法，用 2 根羽毛" : `施法，用 ${s.cost} 瓶`; line = s.name; sub = s.text;
    if (q.k === "none") sub = "现在放不出效果"; else if (q.k === "btn") for (const [, a] of q.list) btn.push({ t: q.of === "dir" ? a.dir === 1 ? "往前挪" : "往后挪" : q.of === "n" ? `走 ${a.n} 步` : names[a.seat!], go: () => setArgs(a) });
    else if (q.k === "done") { if (plan) sub = effect(plan); const a = sel.id === "swapTops" ? { s: Math.min(args.s!, args.z!), z: Math.max(args.s!, args.z!) } : args; btn.push({ t: how, main: true, id: "cast", go: () => void send({ type: "CAST", spell: sel.id, args: a, ...(sel.plume ? { plume: true } : {}) }) }); } btn.push({ t: "算了", go: () => choose(null) });
  } else if (sel?.k === "dump") { line = "把整手牌换掉"; sub = "这回合不能再出牌。换 3 张新牌，还能推一座塔 1 步"; btn.push({ t: "换掉", main: true, id: "dump-yes", go: () => void send({ type: "DUMP" }) }, { t: "算了", go: () => choose(null) });
  } else if (sel?.k === "plume") { line = "用羽毛"; sub = "每回合一次"; const n = v.plumes[side]; btn.push({ t: "1 根，多出 1 张牌", go: () => void send({ type: "PLUME", what: "card" }) }); if (n > 1) btn.push({ t: "2 根，施一个法术", go: () => choose({ k: "book", plume: true }) }); if (n > 2) btn.push({ t: "3 根，让巫师走 1 到 6 步", go: () => choose({ k: "walk" }) }); btn.push({ t: "算了", go: () => choose(null) });
  } else if (sel?.k === "walk") { line = "用 3 根羽毛"; sub = args.w === undefined ? "点一个巫师" : plan ? effect(plan) : "走几步"; if (args.w !== undefined) { for (const n of [1, 2, 3, 4, 5, 6]) if (wizTrip(b, args.w, n)) btn.push({ t: String(n), on: args.n === n, go: () => setArgs({ w: args.w!, n }) }); if (plan) btn.push({ t: `走 ${args.n} 步`, main: true, go: () => void send({ type: "PLUME", what: "walk", w: args.w!, n: args.n! }) }); } btn.push({ t: "算了", go: () => choose(null) });
  } else if (card !== null) {
    const T = typeOf(card), n = steps(v, card, mod); line = dice !== null ? `掷出 ${v.cur!.roll} 点` : cardName(card);
    if (needRoll) { sub = "先掷骰子，再选谁走"; if (canMod(v, me, "dice")) btn.push({ t: "多掷一次，用 1 瓶", go: () => void send({ type: "PLAY", card, mod: "dice" }) }); btn.push({ t: "掷骰子", main: true, id: "roll", go: () => void send({ type: "PLAY", card }) }); }
    else if (plan && (mod !== "carry" || ex.rider !== undefined) && (mod !== "both" || ex.also)) { sub = effect(plan); const m = { go: ex.go!, ...(ex.also ? { also: ex.also } : {}), ...(ex.rider !== undefined ? { rider: ex.rider } : {}), ...(mod ? { mod } : {}), ...(birdOn && ex.bird ? { bird: true } : {}) }; if (birdOn) btn.push({ t: ex.bird ? "渡鸦先飞" : "渡鸦后飞", go: () => setEx({ ...ex, bird: !ex.bird }) }); if (mod === "precise") for (const n of [1, 2, 3]) { const g = walks.find(x => spotKey(goSpot(x)) === spotKey(goSpot(ex.go!)) && x.web === n); if (g) btn.push({ t: `网上再走 ${n}`, on: webN === n, go: () => setEx({ ...ex, go: g }) }); } btn.push({ t: plan.r.enter ? "进城" : `走 ${plan.r.path.length} 步`, main: true, id: "go", go: () => void send(dice !== null ? { type: "GO", ...m } : { type: "PLAY", card, ...m }) }); }
    else if (mod === "precise" && ex.go) { sub = "撞上蛛网以后再走几步"; for (const n of [1, 2, 3]) { const g = walks.find(x => spotKey(goSpot(x)) === spotKey(goSpot(ex.go!)) && x.web === n); if (g) btn.push({ t: `再走 ${n} 步`, go: () => setEx({ go: g }) }); } }
    else sub = !walks.length ? "现在谁都走不了" : mod === "carry" && ex.go ? "再点要一起走的巫师" : mod === "both" && ex.go ? "再点另一样" : n.t && n.w ? `点塔走 ${n.t} 步，或点自己的巫师走 ${n.w} 步` : n.t ? `点一座塔，让它走 ${n.t} 步` : `点自己的巫师，走 ${n.w} 步`;
    if (dice !== null && v.cur!.left > 0) btn.push({ t: `再掷一次，还有 ${v.cur!.left} 次`, go: () => void send({ type: "REROLL" }) }); if (!walks.length && !needRoll) btn.push({ t: "弃掉这张", go: () => void send(dice !== null ? { type: "FOLD" } : { type: "FOLD", card }) }); else if (dice === null && v.opts.fold && v.played && !alone(v.mode) && !ex.go) btn.push({ t: "弃掉不走", go: () => void send({ type: "FOLD", card }) }); void T; if (dice !== null && canMod(v, me, "dice")) btn.push({ t: "用 1 瓶再掷", go: () => void send({ type: "REROLL", pay: true }) }); if (dice === null && !ex.go && !needRoll && canMod(v, me, "dice") && T.rolls === 0) btn.push({ t: "改成掷骰子，用 1 瓶", go: () => void send({ type: "PLAY", card, mod: "dice" }) }); if (dice === null && !ex.go && mate(v, me) !== null && !v.swapped) btn.push({ t: "拿它和搭档换", go: () => void send({ type: "OFFER", card }) });
  } else { const can = mayCast(v, me) && v.spells.some(id => !spell(id).mod && money >= spell(id).cost && aims(v, me, id).length); line = v.acts ? v.played ? "再出 1 张牌" : alone(v.mode) ? "出 1 张牌" : "出 2 张牌" : "牌出完了"; sub = v.acts ? can ? "点手牌，或者先施个法术" : "点一张手牌" : can ? "还能施一个法术" : ""; if (!v.plumed && v.plumes[side] > 0) btn.push({ t: "用羽毛", go: () => choose({ k: "plume" }) }); if (v.acts === 2 && !v.played && !alone(v.mode)) btn.push({ t: "整手换掉", id: "dump", go: () => choose({ k: "dump" }) }); if (!v.acts || !v.hand.length) btn.push({ t: "结束回合", main: true, id: "end", go: () => void send({ type: "END" }) }); }
  const mods: Mod[] = mineNow && sel?.k === "card" && !ex.go ? (["carry", "trade", "double", "both", "precise"] as Mod[]).filter(m => canMod(v, me, m) && routes(v, me, sel.card, m).length) : [];
  const rivals = names.map((_, i) => i).filter(i => watch || i !== me), few = v.spells.length <= 2, book = mineNow || !v.spells.length ? v.spells : v.spells, h = hud, flash = h?.flash, shownCard = h?.card;
  const pots = (i: number) => { const p = h?.pots[i] ?? v.pots[i]; if (!p) return <span className="wft-held">{alone(v.mode) && v.opts.coopHand === "open" ? "大家共用手牌" : `手牌 ${v.held[i] ?? 0} 张`}</span>; const c = tintOf(i), list = [...Array(p.hagFull).fill("ph"), ...Array(p.full).fill("p" + c), ...Array(p.empty).fill("pe"), ...Array(p.hagEmpty).fill("phe"), ...Array(p.spent).fill("used")] as string[]; return <span className="wft-pots" data-wft-pots={i}>{list.map((x, k) => <i key={k} data-full={x[0] === "p" && !x.includes("e") || undefined} data-used={x === "used" || undefined} style={{ "--c": TINT[c] } as CSSProperties}><img src={`${A}pe.webp`} alt="" draggable={false}/>{x !== "pe" && x !== "used" && <img className="liq" src={`${A}${x}.webp`} alt="" draggable={false}/>}</i>)}</span>; };
  const inn = (i: number) => { const all = b.own.filter(o => o === i).length, n = h?.home[i] ?? home(b, i); return <span className="wft-in" data-many={all > 6 || undefined} aria-label={`进城 ${n} / ${all}`}>{Array.from({ length: all }, (_, k) => <svg key={k} viewBox="0 0 14 16" data-on={k < n || undefined} style={{ "--c": TINT[tintOf(i)] } as CSSProperties}><path d="M1 13.6Q7 11 13 13.6 12.4 15.6 7 15.6T1 13.6ZM3.2 11.6Q5 7 5.6 1.2L8.6 .4 7.9 3Q9 8 10.8 11.6 7 10.4 3.2 11.6Z"/></svg>)}</span>; };
  const quill = (i: number) => { const n = h?.plumes[i] ?? 0; return v.board.raven !== null && n > 0 ? <span className="wft-plumes" aria-label={`${n} 根羽毛`}>{Array.from({ length: n }, (_, k) => <i key={k}/>)}</span> : null; };
  const talk = (i: number) => { const x = said.find(y => y.seat === i); return x ? <q key={x.id}>{PHRASES[x.n]}</q> : null; }, tick = wait && v.step !== "over" ? <Clock wait={wait} k={`${v.seq}.${v.step}`}/> : null, nowSeats = v.step === "ask" ? v.ask!.who.filter(i => !v.ask!.said.includes(i)) : [v.turn], solo = alone(v.mode);
  return <div className="wft-table" ref={box} data-night={hud ? undefined : ""} data-render={flat ? "flat" : ready ? "3d" : "loading"} data-flat-reason={flat ? flatReason.current : undefined} data-ready={flat || ready || undefined} data-step={v.step} data-seq={v.seq} data-mine={mineNow || undefined} data-busy={hud?.busy || undefined} data-end={hud?.end || undefined}>
    <canvas key={flat ? "flat" : "3d"} ref={cv} className="wft-cv" onPointerDown={down} onPointerMove={move} onPointerUp={upp} onPointerCancel={e => ptr.current.delete(e.pointerId)} onWheel={e => { const s = st.current; if (s) { const r = cv.current!.getBoundingClientRect(); s.zoom(e.deltaY < 0 ? 1.15 : .87, e.clientX - r.left, e.clientY - r.top); setNear(s.zoomed); } }}/>
    <div className="wft-vig" aria-hidden="true"/>
    {flat ? <FlatBoard board={b} names={names} tintOf={tintOf} spots={spots} picked={picked} landing={plan?.r.to ?? null}/>
      : !ready && <div className="wft-board-loading" role="status"><b>正在铺设立体棋盘…</b><small>不用等，也可以直接用平面棋盘出牌。</small>
        <button type="button" className="wft-btn" onClick={() => { flatReason.current = "manual"; setFlat(true); }}>使用平面棋盘</button></div>}
    <div className="wft-top" data-many={rivals.length > 3 || undefined} style={{ "--n": rivals.length } as CSSProperties}>{rivals.map(i => <div className="wft-pl" key={i} data-wft-seat={i} data-off={away?.[i] || undefined} data-now={h?.turn === i || undefined} style={{ "--c": TINT[tintOf(i)] } as CSSProperties}><img className="w" src={`${A}i-w${tintOf(i)}.webp`} alt=""/><b>{names[i]}{!watch && mate(v, me) === i && <small>搭档</small>}</b>{!solo && inn(i)}{pots(i)}{quill(i)}{talk(i)}{!h?.busy && !(nowSeats.includes(me) && !watch) && nowSeats.includes(i) && tick}</div>)}</div>
    {shownCard && <div className="wft-shown" key={shownCard.id} data-mine={shownCard.seat === me || undefined} style={{ "--c": TINT[tintOf(shownCard.seat)] } as CSSProperties}>{shownCard.card !== undefined ? <Card card={shownCard.card} tint={tintOf(shownCard.seat)}/> : <SpellCard id={shownCard.spell!} tint={tintOf(shownCard.seat)}/>}<span>{who(shownCard.seat)}</span></div>}
    {flash && <div className="wft-flash" key={flash.id} data-tone={flash.tone} data-big={flash.big || undefined}><span>{flash.text}</span></div>}
    {solo || v.left < 12 ? <div className="wft-left">牌堆<b>{v.left}</b></div> : null}<div className="wft-side">{ready && !flat && <button type="button" className="wft-eye" aria-pressed={near} onClick={() => { const s = st.current; if (!s) return; cue("tap"); if (near) { s.far(); setNear(false); } else { const w = b.wiz.findIndex((p, i) => b.own[i] === side && p !== "in" && !!seen(b, i)); s.near(w >= 0 ? s.stand(w)! : s.deck(b.keep), 1.7); setNear(true); } }}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.5 10.5h6"/>{!near && <path d="M10.5 7.5v6"/>}</svg>{near ? "全景" : "凑近"}</button>}{menu && <button type="button" className="wft-eye" onClick={menu}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>菜单</button>}</div>
    <div className="wft-low">
      {line && v.step !== "over" && <div className="wft-say" role="status"><div><b>{line}</b>{sub && <small>{sub}</small>}{(mineNow || asked) && tick}</div>{(btn.length > 0 || mods.length > 0) && <p>{mods.map(m => <button type="button" key={m} className="wft-btn mod" disabled={busy} aria-pressed={mod === m} onClick={() => { cue("tap"); setEx({}); setSel({ k: "card", card: card!, ...(mod === m ? {} : { mod: m }) }); }}>{spell(m).name}<Cost n={spell(m).cost} tint={tintOf(me)}/></button>)}{btn.map(x => <button type="button" key={x.t} className={"wft-btn" + (x.main ? " main" : "")} data-testid={x.id ? "wft-" + x.id : undefined} aria-pressed={x.on} disabled={busy} onClick={x.go}>{x.t}</button>)}</p>}</div>}
      <div className="wft-tray" hidden={watch}><div className="wft-hand" role="group" aria-label="手牌">{v.hand.map(c => <button type="button" key={c} data-testid="wft-card" aria-label={cardName(c)} aria-pressed={sel?.k === "card" && sel.card === c} disabled={!(mineNow && v.step === "turn" && v.acts || ask?.kind === "trade") || busy} onClick={() => choose(sel?.k === "card" && sel.card === c ? null : { k: "card", card: c })}><Card card={c} tint={tintOf(me)}/></button>)}{dice !== null && <span className="wft-die-on"><Die n={v.cur!.roll ?? undefined}/></span>}</div>
        {book.length > 0 && <div className="wft-book" data-few={few || undefined}>{few ? book.map(id => { const ok = mineNow && mayCast(v, me) && money >= spell(id).cost && aims(v, me, id).length > 0; return <button type="button" key={id} data-testid={"wft-spell-" + id} aria-pressed={sel?.k === "spell" && sel.id === id} data-ok={ok || undefined} disabled={!ok || busy} onClick={() => choose(sel?.k === "spell" && sel.id === id ? null : { k: "spell", id })}><SpellCard id={id} tint={tintOf(me)}/></button>; }) : <button type="button" className="wft-tome" onClick={() => choose({ k: "book" })}>法术书<small>{book.length} 个</small></button>}</div>}</div>
      {!watch && <div className="wft-me" data-wft-seat={me} data-now={h?.turn === me || undefined} style={{ "--c": TINT[tintOf(me)] } as CSSProperties}><img className="w" src={`${A}i-w${tintOf(me)}.webp`} alt=""/><b>{names[me]}</b>{inn(side)}{pots(side)}{quill(side)}{talk(me)}</div>}
    </div>
    {v.step === "over" && h?.done && <Over view={v} me={seat} names={names} tintOf={tintOf} again={again}/>}
    {sel?.k === "book" && <div className="wft-mask" onClick={e => { if (e.target === e.currentTarget) choose(null); }}><div className="wft-sheet" role="dialog" aria-label="法术书"><header><h2>{sel.plume ? "用 2 根羽毛，选一个法术" : "法术书"}</h2><button type="button" className="wft-btn" onClick={() => choose(null)}>关闭</button></header><div className="wft-grid">{v.spells.map(id => { const ok = mineNow && (sel.plume || mayCast(v, me) && money >= spell(id).cost) && !spell(id).mod && aims(v, me, id).length > 0; return <button type="button" key={id} data-ok={ok || undefined} disabled={!ok} onClick={() => choose({ k: "spell", id, ...(sel.plume ? { plume: true } : {}) })}><SpellCard id={id} tint={tintOf(me)} big/></button>; })}</div></div></div>}
  </div>;
}
