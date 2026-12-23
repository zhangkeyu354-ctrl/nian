import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import type { AgSnapshot, LogLine } from "../../../../packages/agricola/src/protocol.ts";
import { haptic } from "../feel/index.ts";
import { HARVESTS } from "./Board.tsx";
import { calm, hand, landing } from "./num.tsx";
import { CONFETTI, Particles } from "./particles.ts";
import { COLORS, wood } from "./parts.tsx";
import { cue, type Cue } from "./sfx.ts";
import { cardName, metaOf, spaceName } from "./words.ts";

export interface Banner { id: number; kind: "round" | "harvest" | "card" | "baby" | "last"; title: string; text: string; card?: string; space?: string; color?: string }
type Spot = { left: number; top: number; width: number; height: number };
const at = (n: Element | null | undefined): Spot | null => { const r = n?.getBoundingClientRect(); return r && r.width ? { left: r.left, top: r.top, width: r.width, height: r.height } : null; };
const mid = (r: Spot) => [r.left + r.width / 2, r.top + r.height / 2] as const;
const SOUND: Record<string, Cue> = { wood: "wood", clay: "wood", reed: "grain", stone: "wood", grain: "grain", vegetable: "grain", food: "food", sheep: "animal", boar: "animal", cattle: "animal", horse: "animal", fuel: "wood", fruit: "grain", cider: "food" };

class Rig {
  readonly layer: HTMLElement; private off: Spot;
  constructor(readonly root: HTMLElement, readonly k: number, readonly bits: Particles) { this.layer = root.querySelector<HTMLElement>(".ag-layer")!; this.off = at(this.layer) ?? { left: 0, top: 0, width: 0, height: 0 }; }
  one(sel: string) { return this.root.querySelector<HTMLElement>(sel); }
  bit(k: string) { const n = document.createElement("i"); n.className = "ag-bit"; n.dataset.bit = k; return n; }
  man(color: string, baby = false) { const n = document.createElement("i"); n.className = "ag-piece"; n.dataset.piece = "farmer"; n.style.backgroundImage = wood("farmer", color); if (baby) n.dataset.baby = ""; return n; }
  put(n: HTMLElement, r: Spot) { n.classList.add("ag-ghost"); Object.assign(n.style, { left: r.left - this.off.left + "px", top: r.top - this.off.top + "px", width: r.width + "px", height: r.height + "px" }); this.layer.append(n); return n; }
  /** 沿弧线飞过去。 */
  fly(n: HTMLElement, from: Spot, to: Spot, o: { delay?: number; ms?: number; land?: () => void } = {}) {
    this.put(n, from); const [ax, ay] = mid(from), [bx, by] = mid(to), dx = bx - ax, dy = by - ay, size = Math.min(1.5, Math.max(.7, to.height / from.height)), lift = Math.min(80, 22 + Math.hypot(dx, dy) * .15), frames: Keyframe[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12, e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2; frames.push({ transform: `translate(${dx * e}px,${dy * e - Math.sin(Math.PI * e) * lift}px) scale(${1 + (size - 1) * e + Math.sin(Math.PI * e) * .16})` }); }
    n.style.visibility = "hidden"; this.later(o.delay ?? 0, () => { n.style.visibility = ""; });
    const run = n.animate(frames, { duration: (o.ms ?? 430) * this.k, delay: (o.delay ?? 0) * this.k, fill: "both" }); run.onfinish = () => { o.land?.(); n.remove(); }; run.oncancel = () => n.remove();
  }
  pop(n: Element | null | undefined, delay: number, how: Keyframe[] = [{ opacity: 0, transform: "translateY(-14px) scale(.7)" }, { opacity: 1, transform: "translateY(0) scale(1.1,.9)", offset: .6 }, { opacity: 1, transform: "none" }], ms = 280) { n?.animate(how, { duration: ms * this.k, delay: delay * this.k, fill: "backwards", easing: "cubic-bezier(.3,.8,.4,1)" }); }
  squash(n: Element | null | undefined, delay = 0) { n?.animate([{ transform: "none" }, { transform: "scale(1.05,.92)", offset: .3 }, { transform: "scale(.98,1.04)", offset: .65 }, { transform: "none" }], { duration: 250, delay: delay * this.k }); }
  float(r: Spot | null, text: string, tone: string, delay: number) {
    if (!r) return; const n = document.createElement("span"); n.className = "ag-float"; n.dataset.tone = tone; n.textContent = text; this.layer.append(n);
    const x = Math.max(4, Math.min(this.off.width - n.offsetWidth - 4, r.left - this.off.left + r.width / 2 - n.offsetWidth / 2)); Object.assign(n.style, { left: x + "px", top: Math.max(4, r.top - this.off.top + r.height + 3) + "px" });
    const a = n.animate([{ transform: "translateY(8px) scale(.7)", opacity: 0 }, { transform: "translateY(-2px) scale(1.06)", opacity: 1, offset: .16 }, { transform: "none", opacity: 1, offset: .78 }, { transform: "translateY(-10px)", opacity: 0 }], { duration: 1200, delay: delay * this.k, fill: "both" }); a.onfinish = a.oncancel = () => n.remove();
  }
  later(ms: number, f: () => void) { setTimeout(() => { if (this.root.isConnected) f(); }, ms * this.k); }
}
const fresh = (old: AgSnapshot, next: AgSnapshot): LogLine[] => { const last = old.view!.log[0]?.n ?? 0; return next.view!.log.filter(l => l.n > last).reverse(); };

/** 比较前后两个局面，把发生的事演出来。返回要占多久。 */
function perform(root: HTMLElement, old: AgSnapshot, next: AgSnapshot, k: number, bits: Particles, say: (b: Omit<Banner, "id">, delay: number, ms: number) => void, show: () => void): number {
  const a = old.view!, b = next.view!, S = new Rig(root, k, bits), lines = fresh(old, next), mySeat = next.players.findIndex(p => p.id === next.mySeat), whole = lines.length < 60;
  const chip = (id: string) => S.one(`[data-seat="${id}"]`), home = (id: string) => S.one(`.ag-farm[data-player="${id}"]`), placed = b.spaces.flatMap(s => { const was = a.spaces.find(x => x.id === s.id)?.takenBy.length ?? 0; return b.round === a.round || !was ? s.takenBy.slice(b.round === a.round ? was : 0).map(t => ({ space: s.id, who: t.playerId })) : []; });
  // 换画面之前记下人从哪里出发、货堆在哪里
  const start = new Map(placed.map(p => [p.who, at(home(p.who)?.querySelector(".ag-people .ag-piece:last-child")) ?? at(chip(p.who)?.querySelector(".ag-piece")) ?? at(chip(p.who))]));
  const heap = new Map(a.spaces.map(s => [s.id, at(S.one(`[data-space="${s.id}"] .ag-space-goods`))]));
  for (const x of Object.keys(landing)) delete landing[x];
  const gains = b.players.map((p, i) => Object.entries(p.resources).flatMap(([g, n]) => { const d = n - (a.players[i]?.resources[g as "food"] ?? 0); return d ? [[g, d] as const] : []; }));
  let clock = placed.length ? 380 : 0; b.players.forEach((p, i) => gains[i].forEach(([g, d]) => { if (d > 0 && placed.some(x => x.who === p.id)) landing[p.id + ":" + g] = (clock + 380) * k; }));
  const held = hand.at; if (held && placed.length) { hand.at = null; const mine = placed.find(p => p.who === b.players[mySeat]?.id); if (mine) start.set(mine.who, held); }
  show(); if (held) hand.off?.(); if (!root.querySelector(".ag-play")) return 0;
  for (const p of placed) {
    const spot = S.one(`[data-space="${p.space}"]`), men = spot?.querySelectorAll(".ag-space-people .ag-piece"), to = men?.[men.length - 1], color = b.players.find(x => x.id === p.who)!.color, from = start.get(p.who), end = at(to);
    if (from && end) { S.pop(to, 400, [{ opacity: 0 }, { opacity: 1 }], 1); S.fly(S.man(color), from, end, { ms: held && p.who === b.players[mySeat]?.id ? 190 : 420, land: () => { cue("place"); S.squash(spot); } }); } else cue("place");
  }
  const moved = new Set<string>(); let reaped = 0;
  b.players.forEach((p, i) => {
    const from = placed.find(x => x.who === p.id), src = from ? heap.get(from.space) ?? at(S.one(`[data-space="${from.space}"]`)) : null, mine = i === mySeat, up = gains[i].filter(([, d]) => d > 0), was = a.players[i]; let j = 0;
    for (const [g, d] of up) for (let n = 0; n < Math.min(d, 6); n++, j++) {
      const to = at(S.one(`.ag-stock[data-player="${p.id}"] [data-res="${g}"] .ag-bit`)) ?? at(chip(p.id)), wait = clock + j * 45; if (!to) continue;
      if (src) { const [x, y] = mid(src); S.fly(S.bit(g), { left: x - 12 + (n % 3 - 1) * 12, top: y - 12, width: 24, height: 24 }, to, { delay: wait, land: () => cue(SOUND[g] ?? "pick", 0, HERD.has(g) ? KIND_OF[g] : j) }); } else if (!n) cue(SOUND[g] ?? "pick", wait * k, HERD.has(g) ? KIND_OF[g] : j);
    }
    if (up.length && !mine) S.float(at(chip(p.id)), up.slice(0, 3).map(([g, d]) => `+${d} ${NAME[g] ?? ""}`).join(" "), "get", clock);
    const beg = gains[i].find(([g, d]) => g === "begging" && d > 0); if (beg) { S.float(at(chip(p.id)), `拿 ${beg[1]} 张乞讨牌`, "bad", clock); if (mine) { cue("bad", clock * k); haptic("error"); } }
    // 农场上新添的东西
    const farm = home(p.id), tile = (t: { row: number; col: number }) => farm?.querySelector(`[data-tile="${t.row}-${t.col}"]`), pos = (x: { row: number; col: number }) => x.row + "-" + x.col, news = <T extends { row: number; col: number }>(x: T[], y: T[]) => { const had = new Set(y.map(pos)); return x.filter(t => !had.has(pos(t))); };
    const dust = (n: Element | null | undefined, colors: string[], delay: number) => S.later(delay, () => { const r = at(n); if (r) bits.burst("dust", ...mid(r), { count: 12, colors, speed: 90, width: r.width * .7, size: 6, life: 520 }); });
    if (!was) return; const plow = news(p.fields, was.fields), rooms = news(p.roomTiles, was.roomTiles), barns = news(p.stableTiles, was.stableTiles), fences = p.fenceSegments.filter(f => !was.fenceSegments.some(o => o.edge === f.edge));
    for (const t of plow) { S.pop(tile(t), clock, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0)" }], 420); dust(tile(t), ["#6b4429", "#8a5a37"], clock + 160); } if (plow.length) cue("plow", clock * k);
    for (const t of rooms) { S.pop(tile(t), clock); dust(tile(t), ["#c9a36a", "#e8d6ae"], clock + 150); } for (const t of barns) S.pop(tile(t)?.querySelector(".ag-piece"), clock); if (rooms.length || barns.length || p.houseType !== was.houseType) { cue("build", clock * k); moved.add(p.id); }
    if (p.houseType !== was.houseType) p.roomTiles.forEach((t, n) => { S.pop(tile(t), clock + n * 90); dust(tile(t), ["#c9a36a", "#b5b0a4"], clock + n * 90); });
    fences.forEach((f, n) => { S.pop(farm?.querySelector(`[data-edge="${f.edge}"]`), clock + n * 45); if (n < 8) cue("fence", (clock + n * 45) * k, n); });
    for (const f of p.fields) { const o = was.fields.find(x => pos(x) === pos(f)), n = f.stacks.reduce((s, x) => s + x.remaining, 0), m = o?.stacks.reduce((s, x) => s + x.remaining, 0) ?? 0; if (n > m) { S.pop(tile(f)?.querySelector(".ag-crop"), clock); cue("grain", clock * k); } else if (n < m) { const kind = o!.stacks[0]?.kind, home = at(tile(f)), to = at(S.one(`.ag-stock[data-player="${p.id}"] [data-res="${kind}"] .ag-bit`)) ?? at(chip(p.id)); S.squash(tile(f), clock); if (kind && home && to) { const go = clock + reaped++ * 130; landing[p.id + ":" + kind] = (go + 500) * k; dust(tile(f), kind === "grain" ? ["#e8b83a", "#cf9a2a"] : ["#5f8f33", "#e2781f"], go); S.fly(S.bit(kind), { left: home.left + home.width / 2 - 15, top: home.top + home.height / 2 - 15, width: 30, height: 30 }, to, { delay: go, ms: 560, land: () => cue("grain") }); } } }
    if (p.water && was.water) {
      const old = was.water, now = p.water, spot = (k: string) => farm?.querySelector(`[data-tile="${k}"]`);
      now.canals.filter(e => !old.canals.includes(e)).forEach((e, n) => { const at = clock + n * 110; S.pop(farm?.querySelector(`i[data-canal="${e}"]`), at, [{ opacity: 0, clipPath: "inset(0 50%)" }, { opacity: 1, clipPath: "inset(0)" }], 360); cue("water", at * k, n); });
      for (const [x, n] of Object.entries(now.trees)) if (n > (old.trees[x] ?? 0)) { S.pop(spot(x)?.querySelector(".ag-tree"), clock, [{ transform: `scale(${old.trees[x] ? .72 : .1})` }, { transform: "scale(1.14)", offset: .6 }, { transform: "none" }], 420); cue("grain", clock * k); }
      for (const x of Object.keys(old.trees)) if (!now.trees[x]) { dust(spot(x), ["#3f7d24", "#8a5a37"], clock); cue("wood", clock * k); }
      for (const [x, m] of Object.entries(now.mills)) { const had = old.mills[x]; if (!had) { S.pop(spot(x)?.querySelector(".ag-mill"), clock); dust(spot(x), ["#c9a36a", "#7db7d8"], clock + 150); cue("build", clock * k); } else if (Object.keys(m.goods).length && !Object.keys(had.goods).length) { S.pop(spot(x)?.querySelector(".ag-mill > span"), clock + 200); if (mine) cue("coin", (clock + 200) * k); } }
    }
    // 生崽：小家伙从牲口堆里蹦出来
    if (lines.some(l => l.key.startsWith("log.harvestBreed")) || lines.some(l => l.key === "log.harvestPhaseBreed")) for (const [g, d] of up) if (HERD.has(g) && !from) farm?.querySelectorAll(`[data-beast="${g}"]`).forEach((n, m) => { const go = clock + 200 + m * 60; S.pop(n, go, [{ transform: "none" }, { transform: "translateY(-16%) scale(1.12)", offset: .4 }, { transform: "scale(1.06,.9)", offset: .75 }, { transform: "none" }], 460); if (!m) { S.float(at(n), `生了 ${d} 只`, "get", go); cue("animal", go * k, KIND_OF[g]); } });
    const kids = (x: typeof p) => x.workers.filter(w => w.isActive || w.isNewborn).length; if (kids(p) > kids(was)) { cue("baby", clock * k); const who = mine ? "你家" : p.name + "家"; say({ kind: "baby", title: who + "添了一口人", text: `现在 ${kids(p)} 口人`, color: COLORS[p.color] }, clock, 1300); }
  });
  let hold = placed.length ? clock + 260 : 200; if (gains.some(g => g.length)) hold += 240;
  // 打出的牌：别人打的翻给大家看，自己打的只响一声
  b.players.forEach((p, i) => { const was = a.players[i]; if (!was) return; const all = (x: typeof p) => [...x.occupationPlayed, ...x.minorPlayed, ...x.improvements], had = new Set(all(was)), got = all(p).filter(c => !had.has(c) && metaOf(c)); got.forEach((c, n) => { cue("card", (clock + n * 200) * k); if (i !== mySeat) { say({ kind: "card", title: `${p.name}${metaOf(c)?.type === "major" ? "建了" : "打出"}${cardName(c)}`, text: "", card: c, color: COLORS[p.color] }, clock + n * 1500, 1450); hold = Math.max(hold, clock + (n + 1) * 1500); } }); });
  if (b.round !== a.round && whole) {
    const card = b.spaces.find(s => !a.spaces.some(x => x.id === s.id)), tile = card && S.one(`[data-space="${card.id}"]`);
    tile?.scrollIntoView({ block: "nearest" }); S.pop(tile, 250, [{ transform: "rotateY(90deg)" }, { transform: "rotateY(-12deg)", offset: .7 }, { transform: "none" }], 460);
    cue("round", 60 * k); say({ kind: b.round === 14 ? "last" : "round", title: b.round === 14 ? "最后一轮" : `第 ${b.round} 轮`, text: card ? `新行动：${spaceName(card.id)}${HARVESTS.includes(b.round) ? "。这一轮结束要收获" : ""}` : "", space: card?.id }, 0, 1300); hold = Math.max(hold, 1300);
  } else if (lines.some(l => l.key === "log.harvestPhaseReap" || l.key === "log.harvest")) { cue("harvest"); say({ kind: "harvest", title: "收获", text: "收庄稼，喂饱一家人，牲口生崽" }, 0, 1400); hold = Math.max(hold, 1400); const f = at(S.one(".ag-farm")); if (f) bits.burst("petal", ...mid(f), { count: 26, colors: ["#e3b23c", "#cf9a2a", "#f0d27a"], width: f.width, speed: 150, size: 7, life: 1200 }); }
  return hold;
}
const HERD = new Set(["sheep", "boar", "cattle", "horse"]), KIND_OF: Record<string, number> = { sheep: 0, boar: 1, cattle: 2, horse: 3 };
const NAME: Record<string, string> = { wood: "木材", clay: "黏土", reed: "芦苇", stone: "石料", food: "食物", grain: "谷物", vegetable: "蔬菜", sheep: "羊", boar: "野猪", cattle: "牛", horse: "马", fuel: "燃料", fruit: "水果", cider: "苹果酒" };

/** 服务器一次可能推来好几步。这里排好队，一步演完再换下一步；落后多了自动加快。 */
export function useStaged(live: AgSnapshot | null, root: RefObject<HTMLElement | null>) {
  const [snap, setSnap] = useState(live), [banner, setBanner] = useState<Banner | null>(null);
  const cur = useRef(live), queue = useRef<AgSnapshot[]>([]), running = useRef(false), alive = useRef(true), bits = useRef<Particles | null>(null), id = useRef(1), turn = useRef(""), nap = useRef<() => void>(() => {});
  const key = (s: AgSnapshot | null) => s ? s.match + ":" + s.version : "";
  const put = (s: AgSnapshot) => { cur.current = s; flushSync(() => setSnap(s)); };
  const run = async () => {
    if (running.current) return; running.current = true;
    while (queue.current.length && alive.current) {
      const el = root.current, old = cur.current; if (document.hidden || calm() || queue.current.length > 8) queue.current.splice(0, queue.current.length - 1);
      const next = queue.current.shift()!, ok = !!old?.view && !!next.view && old.code === next.code && old.match === next.match && key(old) !== key(next) && !next.view.over;
      if (!el || !ok || document.hidden || calm()) { put(next); if (next.view?.over && old?.view && !old.view.over) { bits.current ??= el ? new Particles(el.querySelector<HTMLCanvasElement>(".ag-bits")!) : null; if (!calm()) addEventListener("ag-told", () => { for (const x of [.2, .5, .8]) bits.current?.burst("paper", innerWidth * x, innerHeight * .2, { count: 34, colors: CONFETTI, speed: 260, life: 2200 }); }, { once: true }); } }
      else {
        const late = queue.current.length, k = late > 2 ? .35 : late ? .65 : 1; bits.current ??= new Particles(el.querySelector<HTMLCanvasElement>(".ag-bits")!); let wait = 0;
        const say = (b: Omit<Banner, "id">, delay: number, ms: number) => { const one = { ...b, id: id.current++ }; setTimeout(() => { if (!alive.current) return; setBanner(one); setTimeout(() => setBanner(x => x?.id === one.id ? null : x), ms * k); }, delay * k); };
        try { wait = perform(el, old!, next, k, bits.current, say, () => put(next)); } catch (error) { console.warn("演出跳过", error); put(next); }
        // 还是我自己的回合就不拦手
        const me = next.players.findIndex(p => p.id === next.mySeat), own = old!.view!.waiting.includes(me) && next.view!.waiting.includes(me) && old!.view!.round === next.view!.round;
        if (wait && !own) await new Promise<void>(r => { nap.current = r; setTimeout(r, wait * k); });
      }
      const s = next.view, me = next.players.findIndex(p => p.id === next.mySeat), mine = s && !s.over && s.waiting.includes(me) ? `${next.match}:${s.round}:${s.phase}` : "";
      if (mine && !turn.current) { cue("turn"); haptic("turn"); } turn.current = mine;
    }
    running.current = false;
  };
  useEffect(() => {
    if (!live) { queue.current = []; cur.current = null; setSnap(null); return; } const same = queue.current.findIndex(x => key(x) === key(live));
    if (same >= 0) queue.current[same] = live; else queue.current.push(live); queueMicrotask(() => void run());
  }, [live]);
  useEffect(() => { alive.current = true; const wake = () => { if (document.hidden) nap.current(); }; document.addEventListener("visibilitychange", wake); return () => { alive.current = false; nap.current(); bits.current?.stop(); document.removeEventListener("visibilitychange", wake); }; }, []);
  return { snap, banner, behind: key(live) !== key(snap) };
}
