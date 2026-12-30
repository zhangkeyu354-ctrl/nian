import type { News } from "../../../../packages/catan/src/engine.ts";
import type { Boat, Cargo, epView, EpId, EpNews } from "../../../../packages/catan/src/ep.ts";
import { back, bounce, cache, clamp, COLORS, ICON, inOut, lerp, out, TINT, type Kind, type Pt, type Stage } from "./stage.ts";
/** 探险家与海盗在图上的东西和演出：港湾村、船上的货、鱼群、巢穴、香料村落、海盗船。都画在 stage.ts 的那块舞台上 */
export type Trek = Omit<ReturnType<typeof epView>, "start" | "launch" | "berth" | "corsairs" | "todoBoats" | "fog" | "dens" | "todo" | "spare" | "points" | "speed" | "guard" | "quicks" | "buys" | "quick" | "cast" | "now" | "next" | "back">;
type G = CanvasRenderingContext2D; type Item = { y: number; f: () => void };
const EL = .788, TOP = .13;
export const wet = (t: string) => t === "S" || t === "I" || t === "C";
export const WARES: Record<Cargo, (c: string) => string> = { settler: c => "settler-" + c, crew: c => "crew-" + c, fish: () => "haul", spice: () => "sack" };
/** 要下哪些图 */
export function trekNames(id: EpId | string): string[] {
  const n = Number(id.slice(2)), out = ["gcoin", "gold-0", "gold-1", "fog-0", "fog-1", "council-0", "token-1"].slice(0, 6); for (const c of COLORS) out.push("harbor-" + c, "settler-" + c, "peg-" + c, ...[0, 1, 2].map(k => `ship${k}-${c}`), ...(n > 1 ? ["crew-" + c, "corsair-" + c] : []));
  if (n === 2 || n === 3 || n === 5) out.push("den", "lead-lair"); if (n >= 3) out.push("shoal-0", "shoal-1", "haul", "lead-fish"); if (n >= 4) out.push("spice-0", "spice-1", "sack", "lead-spice", "skill-swift", "skill-guard", "skill-gold"); return out;
}
/** 演出时先藏起来的船、正在动的海盗船 */
interface Mem { hide: Set<number>; corsair: Pt | null; pool: Map<number, number>; shake: Map<number, number> }
const mems = new WeakMap<Stage, Mem>(), memo = (s: Stage) => { let m = mems.get(s); if (!m) mems.set(s, m = { hide: new Set(), corsair: null, pool: new Map(), shake: new Map() }); return m; };
/** 远看时把人和船放大一点 */
const grow = (s: Stage) => 1.45 - .45 * clamp((s.cam.k - 40) / 60);
/** 船停在水道上；两条挤在一条水道就各让半个身位 */
export function moor(s: Stage, e: number, i = 0, n = 1): Pt { const land = s.T.edges[e].hs.filter(h => !wet(s.board.hexes[h].t)), m = s.edge(e), t = s.T.edges[e], a = s.vert(t.a), b = s.vert(t.b); let p = m; if (land.length === 1) { const c = s.pos[land[0]], d = Math.hypot(m.x - c.x, m.y - c.y) || 1; p = { x: m.x + (m.x - c.x) / d * .16, y: m.y + (m.y - c.y) / d * .16 }; } if (n > 1) { const k = (i - (n - 1) / 2) * .52; p = { x: p.x + (b.x - a.x) * k, y: p.y + (b.y - a.y) * k }; } return p; }
export const berthOf = (s: Stage, b: Boat, all = s.seen.ep!.boats): Pt => { const on = all.filter(x => x.e === b.e); return moor(s, b.e, on.findIndex(x => x.id === b.id), on.length); };
const flat = (g: G, c: { x: number; y: number }, r: number, ink: [number, string][]) => { const l = g.createRadialGradient(c.x, c.y / EL, 0, c.x, c.y / EL, r); for (const [o, k] of ink) l.addColorStop(o, k); g.save(); g.scale(1, EL); g.fillStyle = l; g.beginPath(); g.arc(c.x, c.y / EL, r, 0, 7); g.fill(); g.restore(); };
/** 骰子停下来的那一面，当作鱼群的点数 */
export function face(s: Stage, g: G, p: Pt, d: number, z: number, k: number) { const m = cache.get("dieb"); if (!m) return; const w = m.width / 18, h = m.height / 6, a = s.at(p.x, p.y, z), q = s.cam.k * k; g.fillStyle = "rgba(4,38,54,.35)"; g.beginPath(); g.ellipse(a.x + q * .06, a.y + q * .24, q * .34, q * .17, 0, 0, 7); g.fill(); g.drawImage(m, 17 * w, (d - 1) * h, w, h, a.x - q / 2, a.y - q / 2, q, q); }
/** 海面上的东西：浅滩、议会岛周围的水、海盗船占着的那块海 */
export function onTrek(s: Stage, g: G, now: number) {
  const t = s.seen.ep!, k = s.cam.k; if (s.piers <= 0) return; const m = memo(s);
  s.board.hexes.forEach((h, i) => { if (h.t === "X") { const c = t.side[i] ? "255,190,92" : "92,214,130"; s.hexPath(g, s.pos[i], .95); g.fillStyle = `rgba(${c},.30)`; g.fill(); return; } if (h.t !== "I" && h.t !== "C" || s.fall[i] < .4) return; const a = s.at(s.pos[i].x, s.pos[i].y, 0), hot = m.pool.get(i) ?? 0; flat(g, a, k * 1.02, h.t === "I" ? [[0, `rgba(${hot ? "255,240,170" : "138,240,222"},${.78 + .2 * hot})`], [.55, "rgba(82,206,205,.55)"], [1, "rgba(70,190,200,0)"]] : [[0, "rgba(150,235,225,.75)"], [.7, "rgba(90,205,210,.45)"], [1, "rgba(70,190,200,0)"]]); });
  if (t.corsair && !m.corsair) { const p = s.pos[t.corsair.h], b = .5 + .5 * Math.sin(now / 480); s.hexPath(g, p, .93); g.fillStyle = "rgba(26,14,34,.32)"; g.fill(); g.strokeStyle = `rgba(214,62,38,${.45 + .3 * b})`; g.lineWidth = Math.max(1.5, k * .045); g.setLineDash([k * .16, k * .10]); g.stroke(); g.setLineDash([]); }
}
/** 没揭开的地，边上一圈颜色分出鹦鹉区和大雁区 */
export function overTrek(s: Stage, g: G) { const t = s.seen.ep!; s.board.hexes.forEach((h, i) => { if (h.t !== "X" || (s.fogOut.get(i) ?? 0) > .2 || s.fall[i] < 1) return; s.hexPath(g, s.pos[i], .84); g.strokeStyle = t.side[i] ? "rgba(255,186,84,.62)" : "rgba(78,196,112,.62)"; g.lineWidth = Math.max(1.5, s.cam.k * .05); g.stroke(); }); }
const person = (s: Stage, g: G, c: Cargo, by: number, p: Pt, z: number, k: number, o: { squash?: number; alpha?: number } = {}) => { if (o.alpha !== undefined) g.globalAlpha = o.alpha; const who = c === "settler" || c === "crew"; s.put2(g, WARES[c](COLORS[by]), (who ? "person" : "ware") as Kind, p.x, p.y, z, k * (who ? 1 : 1.12), o.squash); g.globalAlpha = 1; };
/** 船和船上的货 */
export function vessel(s: Stage, g: G, b: Pick<Boat, "by" | "e" | "load" | "id">, p: Pt, now: number, o: { u?: number; z?: number; turn?: number; tilt?: number; alpha?: number } = {}) {
  const k = grow(s), rock = Math.sin(now / 760 + b.id * 1.9) * .012; s.hull(g, p, `ship${o.turn ?? s.turnOf(b.e)}-${COLORS[b.by]}`, now, b.id, { u: o.u, z: o.z, tilt: o.tilt, alpha: o.alpha, s: k }); if ((o.u ?? 1) < .7) return;
  const n = b.load.length; b.load.forEach((c, i) => person(s, g, c, b.by, { x: p.x + (i - (n - 1) / 2) * .30 * k + (n === 1 ? .10 * k : 0), y: p.y - .17 * k }, (o.z ?? 0) + .10 + rock, (n > 1 ? .62 : .74) * k, { alpha: o.alpha }));
}
/** 港湾村门口放着的货 */
const PORCH: Pt[] = [{ x: .36, y: -.20 }, { x: .02, y: -.36 }];
export const porch = (s: Stage, v: number, i: number): Pt => { const q = s.vert(v), k = grow(s); return { x: q.x + PORCH[i % 2].x * k, y: q.y + PORCH[i % 2].y * k }; };
/** 巢穴、香料村落上站人的地方 */
const ROOM: Pt[] = [{ x: -.50, y: -.30 }, { x: .50, y: -.30 }, { x: .0, y: -.56 }, { x: -.56, y: .16 }, { x: .56, y: .16 }, { x: .28, y: .46 }];
export const post = (s: Stage, h: number, i: number): Pt => ({ x: s.pos[h].x + ROOM[i % 6].x, y: s.pos[h].y + ROOM[i % 6].y });
const crowd = (men: number[]) => men.flatMap((n, p) => Array<number>(n).fill(p));
/** 一座港湾村：升级时把村庄换掉，码头从左到右接出来 */
export function harborAt(s: Stage, g: G, v: number, by: number, now: number) { const q = s.vert(v), u = s.born("q" + v, now), name = "harbor-" + COLORS[by]; if (u >= 1) { s.put2(g, name, "harbor", q.x, q.y, TOP, 1.22); return; } const w = clamp(u / .75); if (w < .5) s.put2(g, "settlement-" + COLORS[by], "settlement", q.x, q.y, TOP, 1.2, 1 - .45 * inOut(w * 2)); s.rise(g, name, "harbor", q, 1.22, inOut(clamp((w - .25) / .75))); if (u > .75) { const x = (u - .75) / .25; s.put2(g, name, "harbor", q.x, q.y, TOP, 1.22, 1 + Math.sin(x * Math.PI * 3) * .08 * (1 - x)); } }
export function trekPieces(s: Stage, list: Item[], now: number) {
  const t = s.seen.ep!, g = s.g, m = memo(s), k = grow(s); if (s.tok[s.dry[0] ?? 0] === 0) return;
  for (const b of t.boats) { if (m.hide.has(b.id)) continue; const p = berthOf(s, b), u = s.born("b" + b.id, now); if (u > 0) list.push({ y: p.y - .02, f: () => vessel(s, g, b, p, now, { u }) }); }
  for (const [v, load] of Object.entries(t.quay)) { const by = s.seen.builds.find(b => b.v === +v)?.by; if (by === undefined || s.sites.has(+v)) continue; load.forEach((c, i) => { const p = porch(s, +v, i); list.push({ y: p.y - .02, f: () => person(s, g, c, by, p, TOP, .74 * k) }); }); }
  for (const l of t.lairs) { const p = s.pos[l.h]; if (s.tok[l.h] <= 0) continue; if (l.won === null) { const u = s.born("d" + l.h, now), z = (m.shake.get(l.h) ?? 0) * Math.sin(now / 24) * .03; list.push({ y: p.y + .02, f: () => { s.put2(g, "den", "den", p.x + z, p.y + .06, TOP, 1.22 * (u < 1 ? back(u) : 1)); } }); } crowd(l.men).forEach((by, i) => { const q = post(s, l.h, i), u = s.born(`m${l.h}.${i}`, now); if (u > 0) list.push({ y: q.y - .02, f: () => person(s, g, "crew", by, q, TOP + (u < 1 ? (1 - bounce(u)) * .9 : 0), .92 * k) }); }); }
  for (const f of t.farms) { const p = s.pos[f.h]; if (s.tok[f.h] <= 0) continue; const z = Math.max(1, 34 / s.cam.k); list.push({ y: p.y - .04, f: () => { s.put2(g, "skill-" + f.skill, "badge", p.x - .10, p.y - .02, TOP, 1.35 * Math.min(1.25, z)); if (f.sacks) { const a = { x: p.x + .36, y: p.y - .02 }, b = s.at(a.x + .12, a.y - .16, TOP); s.put2(g, "sack", "ware", a.x, a.y, TOP, 1.0 * Math.min(1.3, z)); label(g, String(f.sacks), b.x, b.y, s.cam.k * .24 * Math.min(1.5, z)); } } }); f.men.forEach((n, by) => { if (!n) return; const q = post(s, f.h, by), u = s.born(`m${f.h}.${by}`, now); if (u > 0) list.push({ y: q.y - .02, f: () => person(s, g, "crew", by, q, TOP + (u < 1 ? (1 - bounce(u)) * .9 : 0), .92 * k) }); }); }
  for (const q of t.shoals) { const p = s.pos[q.h]; if (s.tok[q.h] <= 0) continue; const z = Math.max(1, 36 / s.cam.k), hot = m.pool.get(q.h) ?? 0; list.push({ y: p.y - .3, f: () => { face(s, g, { x: p.x, y: p.y + (q.fish ? .34 : .02) }, q.n, .06 + Math.sin(now / 700 + q.h) * .015, .50 * Math.min(1.35, z) * (1 + hot * .25)); if (q.fish) { const u = s.born("f" + q.h, now); if (u > 0) s.put2(g, "haul", "ware", p.x, p.y - .20, .02 + Math.sin(now / 620 + q.h) * .02 + (u < 1 ? Math.sin(u * Math.PI) * .5 : 0), 1.5 * Math.min(1.25, z) * (u < 1 ? back(clamp(u * 1.4)) : 1)); } } }); }
  const c = t.corsair, at = m.corsair ?? (c ? s.pos[c.h] : null); if (c && at) list.push({ y: at.y - .06, f: () => s.hull(g, at, c.by < 0 ? "corsair-red" : "corsair-" + COLORS[c.by], now, 3, { kind: "corsair", s: .86 + .14 * k }) });
}
export function label(g: G, t: string, x: number, y: number, size: number, ink = "#fff6dc") { g.font = `800 ${size}px "CT Title", Georgia, serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = size * .30; g.strokeStyle = "#3a2212"; g.fillStyle = ink; g.strokeText(t, x, y); g.fillText(t, x, y); }
/** 小地图上的点 */
export function trekDots(s: Stage, dot: (p: Pt, r: number, c: string) => void) { const t = s.seen.ep!; for (const b of t.boats) dot(berthOf(s, b), 2.4, TINT[b.by]); if (t.corsair) dot(s.pos[t.corsair.h], 3, "#7a1f24"); }

/** 近景里要用的模型，和谁停在哪儿 */
export const TREK3 = ["harbor", "den", "settler", "crew", "corsair", "ship-0", "ship-1", "ship-2"];
export function trek3(s: Stage): { m: string; x: number; y: number; a: number; c: string; s: number; z?: number }[] {
  const t = s.seen.ep!, out: ReturnType<typeof trek3> = [], put = (m: string, p: Pt, k: number, by = 0, z = TOP) => out.push({ m, x: p.x, y: p.y, a: 0, c: COLORS[Math.max(0, by)], s: k, z }); for (const b of t.boats) { const p = berthOf(s, b); put("ship-" + s.turnOf(b.e), p, 1.12, b.by, 0); b.load.forEach((c, i) => { if (c === "settler" || c === "crew") put(c, { x: p.x + (i - (b.load.length - 1) / 2) * .3, y: p.y - .16 }, .62, b.by, .12); }); }
  for (const l of t.lairs) { if (l.won === null) put("den", { x: s.pos[l.h].x, y: s.pos[l.h].y + .06 }, 1.22); crowd(l.men).forEach((by, i) => put("crew", post(s, l.h, i), .92, by)); } for (const f of t.farms) f.men.forEach((n, by) => { if (n) put("crew", post(s, f.h, by), .92, by); }); if (t.corsair) put("corsair", s.pos[t.corsair.h], 1, t.corsair.by, 0); return out;
}

/* ───────── 演 ───────── */
const KINDS = new Set<string>(["quay", "launch", "hire", "voyage", "wool", "shift", "land2", "embark", "cast", "haul", "council", "hunt", "corsair", "rob", "income", "conquer", "lead", "quick", "coin", "mint"]);
export type TrekNews = Extract<News, EpNews> | Extract<News, { k: "coin" | "mint" }>;
export const isTrek = (q: News) => KINDS.has(q.k);
interface Kit { seat: (p: number, r?: number) => Pt; bank: () => Pt; pass: (rs: (number | null)[], a: (r: number | null) => Pt, b: (r: number | null) => Pt, at?: number) => void; many: (a: readonly number[]) => number[]; arrive: () => void }
export function die(s: Stage, p: Pt, d: number, at: number, hold: number, dx = 0, size = 1) { s.add({ from: at, dur: 760 + hold, top: true, draw: (g, _, ms) => { const m = cache.get("dieb"); if (!m) return; const u = clamp(ms / 760), z = clamp(Math.min(s.w, s.h) * .15, 52, 92) * size, c = s.at(p.x, p.y, .95), cell = m.height / 6, w = m.width / 18, hop = Math.abs(Math.cos(u * Math.PI * 2.5)) * (1 - u) ** 1.3 * z * 1.6, fr = Math.min(17, Math.floor(u * 17.99)), a = clamp((760 + hold - ms) / 200), x = c.x + dx + (1 - out(u)) * -z * 1.8; g.globalAlpha = a; g.fillStyle = "rgba(6,22,28,.34)"; g.beginPath(); g.ellipse(x + z * .1, c.y + z * .14, z * .38, z * .2, 0, 0, 7); g.fill(); g.drawImage(m, fr * w, (d - 1) * cell, w, cell, x - z / 2, c.y - hop - z / 2, z, z); g.globalAlpha = 1; } }); s.later(at - performance.now(), () => s.cue("dice")); }
/** 一个人从一处蹦到另一处 */
function leap(s: Stage, c: Cargo, by: number, a: Pt, b: Pt, at: number, dur: number, done?: () => void, z0 = .1, z1 = TOP) { s.add({ from: at, dur, end: done, draw: (g, u) => { const e = inOut(u), p = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) }; person(s, g, c, by, p, lerp(z0, z1, e) + Math.sin(u * Math.PI) * .75, .92 * grow(s), { squash: 1 + Math.sin(u * Math.PI) * .10 }); } }); }
export function playTrek(s: Stage, q: TrekNews & { by: number }, me: number, now: number, len: number, { seat, bank, pass, many, arrive }: Kit): number {
  const t = s.seen.ep!, m = memo(s), at = (u: number, f: () => void) => s.later(len * u, f), pin = (p: Pt, h = .3) => s.at(p.x, p.y, h), purse = (p: number) => (p === me ? s.where("purse") : null) ?? seat(p), ringAt = (p: Pt, c: string, d = 0) => s.ring(p, performance.now() + d, c), focus = (p: Pt, z: number, a = .2, b = .8) => s.shoot([{ t: len * a, p, zoom: z }, { t: len * b, p, zoom: z * 1.05 }, { t: len }]), rain = (n: number, a: Pt, b: Pt, d = 0) => { for (let i = 0; i < n; i++) s.fly("gcoin", { x: a.x + (i % 3 - 1) * 9, y: a.y - i % 2 * 6 }, b, now + d + i * 90, 760, 42, () => s.cue("coin")); }, boat = (id: number) => t.boats.find(b => b.id === id)!, spot = (id: number) => { const b = boat(id); return b ? berthOf(s, b) : { x: 0, y: 0 }; };
  switch (q.k) {
    case "quay": {
      const p = s.vert(q.v); if (q.free) { s.pop.set("q" + q.v, { at: now, dur: len * .8 }); arrive(); s.cue("settle"); s.dust(p.x, p.y, ["#fff3d6", TINT[q.by]], 16, .9); return -1; }
      if (s.deep3() && s.close!.has("harbor")) { s.film3("city", { v: q.v, ...p, c: COLORS[q.by], big: "harbor" }, now, len); at(.16, () => s.cue("road")); at(.25, () => s.cue("drop")); [.31, .37, .43, .49, .55, .61].forEach(u => at(u, () => s.cue("road"))); at(.672, () => { s.cue("city"); s.cue("splash"); }); return len * .64; }
      s.pop.set("q" + q.v, { at: now + len * .1, dur: len * .7 }); arrive(); focus(p, s.near(1)); [.2, .3, .4, .5].forEach((u, i) => at(u, () => { s.cue("road"); s.spark(p, i); })); at(.72, () => { s.cue("city"); s.cloud(p, 14, 1); s.splash({ x: p.x + .3, y: p.y - .25 }, 18, .8); ringAt(p, TINT[q.by]); s.stars(p, 16); }); return -1;
    }
    case "launch": { const p = moor(s, q.e), z = s.near(q.free ? .5 : .74); s.pop.set("b" + q.b, { at: now + len * .12, dur: len * .5 }); if (q.scrap !== undefined) { const o = spot(q.scrap); s.cloud(o, 10, .8); s.splash(o, 14, .7); } arrive(); s.shoot([{ t: len * .24, p, zoom: z }, { t: len * .74, p, zoom: z * 1.07 }, { t: len }]); s.cue("road"); at(.34, () => { s.cue("splash"); s.splash(p, 26, 1); s.shake = 2; }); at(.6, () => ringAt(p, TINT[q.by])); return -1; }
    case "hire": { const p = q.v !== undefined ? porch(s, q.v, t.quay[q.v]?.length ?? 0) : spot(q.b!); const z = s.near(.62); s.shoot([{ t: len * .24, p, zoom: z }, { t: len * .80, p, zoom: z * 1.05 }, { t: len }]); s.cue("buy"); /* 镜头先推到码头，人再从手里飞下来站好 */ at(.24, () => s.fly(WARES[q.what](COLORS[q.by]), seat(q.by), pin(p, .25), performance.now(), len * .36, 104, () => { arrive(); s.cue("chip"); s.dust(p.x, p.y, ["#e9d3a2", TINT[q.by]], 14, .8); ringAt(p, TINT[q.by]); s.stars(p, 12); })); return -1; }
    case "voyage": {
      const b = boat(q.b); if (!b) { arrive(); return -1; } const ps = q.path.map((e, i) => i ? i === q.path.length - 1 ? berthOf(s, { ...b, e }, t.boats.map(x => x.id === b.id ? { ...x, e } : x)) : moor(s, e) : spot(q.b)), n = ps.length - 1, z = s.near(.5), end = ps.at(-1)!; m.hide.add(b.id); s.cue("sail"); s.shoot([{ t: 220, p: ps[0], zoom: z }, { t: len - 260, p: end, zoom: z * 1.04 }, { t: len }]); if (q.toll) rain(1, purse(q.by), pin(t.corsair ? s.pos[t.corsair.h] : ps[0], .4));
      let last = 0; s.add({ from: now + 160, dur: len - 420, draw: (g, u) => { const e = (u < .5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2) * n, i = Math.min(n - 1, Math.floor(e)), f = e - i, a = ps[i], c = ps[i + 1], p = { x: lerp(a.x, c.x, f), y: lerp(a.y, c.y, f) }; if (performance.now() - last > 70) { last = performance.now(); s.bits.push({ x: p.x - (c.x - a.x) * .3, y: p.y - (c.y - a.y) * .3, z: .01, vx: (Math.random() - .5) * .3, vy: (Math.random() - .5) * .3, vz: .3, r: .035, c: "#eafcff", at: last, life: 620, g: .8, grow: 1.6 }); } vessel(s, g, b, p, performance.now(), { turn: s.turnOf(f < .5 ? q.path[i] : q.path[i + 1]), tilt: Math.sin(u * Math.PI) * (c.x > a.x ? .06 : -.06) }); }, end: () => { m.hide.delete(b.id); arrive(); ringAt(end, TINT[q.by]); s.splash(end, 10, .6); s.cue("splash"); } }); return -1;
    }
    case "wool": { const p = spot(q.b); pass([2], r => seat(q.by, r!), bank); s.cue("sail"); s.stars(p, 14); ringAt(p, "#fff4d8"); return len * .5; }
    case "shift": { const p = s.vert(q.v); s.cue("swap"); s.dust(p.x, p.y, ["#e9d3a2", "#fff3d6"], 14, .7); at(.4, () => { arrive(); s.stars(spot(q.b), 8); }); return -1; }
    case "land2": {
      const a = spot(q.b), p = s.pos[q.h], z = s.near(q.skill ? .9 : .78), l = t.lairs.find(x => x.h === q.h), base = l ? l.men.reduce((n, x) => n + x, 0) : 0; focus(p, z, .18, .84); s.cue("hop"); let left = q.n; 
      for (let i = 0; i < q.n; i++) leap(s, "crew", q.by, a, post(s, q.h, l ? base + i : q.by), now + 220 + i * 260, 560, () => { s.cue("chip"); s.dust(post(s, q.h, l ? base + i : q.by).x, post(s, q.h, l ? base + i : q.by).y, ["#e9d3a2", "#cbb07a"], 9, .6); if (!--left) { arrive(); ringAt(post(s, q.h, l ? base + i : q.by), TINT[q.by]); if (base + q.n >= 3 && l) { s.cue("horn"); s.stars(p, 18); } } });
      if (q.skill) { at(.42, () => { s.cue("award"); s.stars(p, 22); ringAt(p, "#ffe39a"); }); if (q.sack) leap(s, "spice", q.by, { x: p.x + .36, y: p.y }, a, now + len * .5, 620, () => { s.cue("coin"); s.stars(a, 12); }, TOP, .1); } return -1;
    }
    case "embark": { const p = s.pos[q.h], b = spot(q.b); focus(p, s.near(.7)); s.cue("hop"); arrive(); for (let i = 0; i < q.n; i++) leap(s, "crew", q.by, post(s, q.h, i), b, now + 150 + i * 200, 540, () => s.cue("chip"), TOP, .1); return -1; }
    case "cast": {
      const p = q.h === null ? s.pos[(t.shoals.find(x => x.n === q.d) ?? t.shoals[0]).h] : s.pos[q.h]; s.shoot([{ t: len * .18, p, zoom: s.near(.66) }, { t: len * .84, p, zoom: s.near(.72) }, { t: len }]); die(s, p, q.d, now + 100, len * .30); if (q.h === null) { at(.55, () => { s.splash(p, 10, .5); s.cue("drop"); }); return len * .6; }
      at(.46, () => { arrive(); s.pop.set("f" + q.h, { at: performance.now(), dur: 700 }); s.cue("splash"); s.splash(p, 34, 1.3); s.add({ from: performance.now(), dur: 1200, draw: (_, u) => { m.pool.set(q.h!, Math.sin(u * Math.PI)); }, end: () => { m.pool.delete(q.h!); } }); ringAt(p, "#eafcff"); s.stars(p, 14); }); for (const u of [.54, .64, .74]) at(u, () => s.splash({ x: p.x + (Math.random() - .5) * .8, y: p.y + (Math.random() - .5) * .6 }, 10, .7)); return -1;
    }
    case "haul": { const p = s.pos[q.h], b = spot(q.b); focus({ x: (p.x + b.x) / 2, y: (p.y + b.y) / 2 }, s.near(.8)); s.cue("splash"); s.splash(p, 20, .9); leap(s, "fish", q.by, p, b, now + len * .24, len * .42, () => { arrive(); s.cue("chip"); s.splash(b, 14, .7); ringAt(b, TINT[q.by]); }, .02, .12); return -1; }
    case "council": { const b = spot(q.b), h = t.council!, p = s.pos[h]; focus({ x: p.x, y: p.y - .15 }, s.near(1), .16, .86); s.cue("sail"); for (let i = 0; i < q.n; i++) leap(s, q.what, q.by, b, { x: p.x + (i - (q.n - 1) / 2) * .3, y: p.y + .05 }, now + len * .16 + i * 240, 620, () => { s.cue("coin"); s.dust(p.x, p.y, ["#ffe39a", "#fff3d6"], 12, .8); }, .1, .3); at(.44, () => { arrive(); s.cue("award"); s.stars(p, 34); ringAt(p, TINT[q.by]); ringAt(p, "#ffe39a", 140); s.confetti([TINT[q.by], "#ffd45e", "#fff4d8"], 40); }); return -1; }
    case "hunt": { const c = t.corsair ? s.pos[t.corsair.h] : spot(q.b), b = spot(q.b), z = s.near(.78); focus(c, z, .16, .84); s.cue("horn"); for (let i = 0; i < 3; i++) s.volley(b, c, now + len * .10 + i * 160, 1, TINT[q.by]); die(s, c, q.d, now + len * .28, len * .28); at(.68, () => { if (q.ok) { s.shake = 9; s.cue("cannon"); s.cloud(c, 18, 1.2, "70,60,66"); s.splash(c, 30, 1.3); s.stars(c, 20); } else { s.cue("bad"); s.splash(c, 12, .7); } }); return len * .7; }
    case "corsair": {
      const b = s.pos[q.h], a = q.from !== null ? s.pos[q.from] : (() => { const d = Math.hypot(b.x, b.y) || 1, R = Math.max(...s.pos.map(p => Math.hypot(p.x, p.y))) + 1.6; return { x: b.x / d * R, y: b.y / d * R }; })(), z = s.near(.72); s.cue("sail"); s.shoot([{ t: len * .16, p: a, zoom: z }, { t: len * .62, p: b, zoom: z * 1.06 }, { t: len * .86, p: b, zoom: z * 1.14 }, { t: len }]); m.corsair = a;
      if (q.from === null || q.whose !== q.by) { arrive(); } s.voyage(now + len * .14, len * .50, a, b, p => { m.corsair = p; }, () => { m.corsair = null; if (q.from !== null && q.whose === q.by) arrive(); s.shake = 7; s.cloud(b, 12, 1, "60,56,78"); s.splash(b, 30, 1.3); ringAt(b, "#3a3148"); s.cue("robber"); if (q.fish) s.splash(b, 40, 1.8); }); return -1;
    }
    case "rob": if (q.gold) rain(1, purse(q.to), purse(q.by)); else pass([q.r ?? null], r => seat(q.to, r ?? undefined), r => seat(q.by, r ?? undefined)); s.cue("steal"); return len * .6;
    case "income": for (const x of q.list) rain(x.n, x.h !== undefined ? pin(s.pos[x.h], .5) : bank(), purse(x.p)); return len * .7;
    case "quick": pass([q.give], r => seat(q.by, r!), bank); rain(1, bank(), purse(q.by), 260); return len * .7;
    case "coin": rain(2, purse(q.by), bank()); pass([q.r], bank, r => seat(q.by, r!), 320); return len * .6;
    case "mint": pass(Array<number>(q.n).fill(q.give), r => seat(q.by, r!), bank); rain(1, bank(), purse(q.by), 380); return len * .7;
    case "lead": s.cue("award"); return len * .3;
    case "conquer": {
      const p = s.pos[q.h], men = crowd(t.lairs.find(l => l.h === q.h)!.men), z = s.near(.95); s.cue("horn"); if (s.deep3() && s.close!.has("den")) { s.film3("storm", { v: -1, ...p, c: COLORS[q.hero], men: men.map(by => ({ c: COLORS[by], lv: 1 })), n: q.n }, now, len); for (const u of [.24, .30, .36, .42]) at(u, () => s.cue("chip")); at(.50, () => { s.cue("cannon"); s.cue("robber"); }); at(.66, () => s.cue("city")); at(.60, arrive); return -1; }
      s.shoot([{ t: len * .10, p, zoom: z }, { t: len * .52, p, zoom: z * 1.10 }, { t: len * .86, p, zoom: z * 1.02 }, { t: len }]); [.20, .28, .36, .44].forEach((u, i) => at(u, () => { s.cue("chip"); s.shake = 4 + i; const a = post(s, q.h, i); s.dust((a.x + p.x) / 2, (a.y + p.y) / 2, ["#fff2c0", "#ffb13d", "#8a5a33"], 14, 1); s.cloud({ x: (a.x + p.x) / 2, y: (a.y + p.y) / 2 }, 5, .7, "120,100,86"); })); s.add({ from: now + len * .16, dur: len * .36, draw: (_, u) => { m.shake.set(q.h, u); }, end: () => { m.shake.delete(q.h); } });
      at(.52, () => { s.shake = 13; s.cue("robber"); s.cloud(p, 30, 1.5, "110,96,84"); s.dust(p.x, p.y, ["#5b4a3e", "#8a7a6c", "#ffcf6a"], 50, 1.9); arrive(); s.tok[q.h] = .001; s.add({ from: performance.now() + 260, dur: 520, draw: (_, u) => { s.tok[q.h] = Math.max(.01, u); }, end: () => { s.tok[q.h] = 1; s.cue("chip"); } }); }); at(.60, () => { s.stars(p, 34); ringAt(p, TINT[q.hero]); ringAt(p, "#ffe39a", 150); s.cue("award"); s.confetti([TINT[q.hero], "#ffd45e"], 40); for (const x of q.list) rain(2, pin(p, .5), purse(x.p)); }); return -1;
    }
  }
  void many; void ICON; return len * .5;
}
/** 一条动静过后，图上变成什么样 */
export function stepTrek(o: Trek, q: News, me: number, give: (p: number, a: readonly number[], k?: number, bank?: boolean) => void, one: (r: number, n?: number) => number[], cards: (p: number, n: number) => void): Trek {
  const t: Trek = { ...o, gold: [...o.gold], boats: [...o.boats], quay: { ...o.quay }, lairs: [...o.lairs], farms: [...o.farms], shoals: [...o.shoals], track: { lair: [...o.track.lair], fish: [...o.track.fish], spice: [...o.track.spice] }, lead: { ...o.lead } }, x = q as TrekNews & { by: number }, edit = (id: number, f: (b: Boat) => Partial<Boat>) => { t.boats = t.boats.map(b => b.id === id ? { ...b, ...f(b) } : b); }, take = (l: Cargo[], c: Cargo, n: number) => { const a = [...l]; for (let i = 0; i < n; i++) { const j = a.indexOf(c); if (j >= 0) a.splice(j, 1); } return a; }, men = (h: number, p: number, n: number) => { t.lairs = t.lairs.map(l => l.h === h ? { ...l, men: l.men.map((k, i) => i === p ? k + n : k) } : l); };
  switch (x.k) {
    case "quay": t.quay[x.v] = []; if (!x.free) give(x.by, [0, 0, 0, 2, 2], -1); break;
    case "launch": if (x.scrap !== undefined) t.boats = t.boats.filter(b => b.id !== x.scrap); t.boats.push({ id: x.b, by: x.by, e: x.e, load: x.free ? ["settler"] : [], mp: -1, wool: false, toll: false, tried: false }); if (!x.free) give(x.by, [1, 0, 1, 0, 0], -1); break;
    case "hire": { give(x.by, x.what === "settler" ? [1, 1, 1, 1, 0] : [0, 0, 1, 0, 1], -1); const put = (l: Cargo[]) => { let a = [...l]; while (2 - a.reduce((n, c) => n + (c === "settler" || c === "fish" ? 2 : 1), 0) < (x.what === "settler" ? 2 : 1)) a = a.slice(0, -1); return [...a, x.what]; }; if (x.v !== undefined) t.quay[x.v] = put(t.quay[x.v] ?? []); else edit(x.b!, b => ({ load: put(b.load) })); break; }
    case "voyage": edit(x.b, () => ({ e: x.path.at(-1)! })); if (x.toll) t.gold[x.by]--; break; case "wool": give(x.by, one(2), -1); break;
    case "shift": edit(x.b, () => ({ load: x.ship })); t.quay[x.v] = x.quay; break;
    case "land2": edit(x.b, b => ({ load: [...take(b.load, "crew", x.n), ...(x.sack ? ["spice" as const] : [])] })); if (x.skill) t.farms = t.farms.map(f => f.h === x.h ? { ...f, sacks: f.sacks - (x.sack ? 1 : 0), men: f.men.map((n, i) => i === x.by ? 1 : n) } : f); else men(x.h, x.by, x.n); break;
    case "embark": men(x.h, x.by, -x.n); edit(x.b, b => ({ load: [...b.load, ...Array<Cargo>(x.n).fill("crew")] })); break;
    case "cast": if (x.h !== null) t.shoals = t.shoals.map(s => s.h === x.h ? { ...s, fish: true } : s); break; case "haul": t.shoals = t.shoals.map(s => s.h === x.h ? { ...s, fish: false } : s); edit(x.b, () => ({ load: ["fish"] })); break;
    case "council": edit(x.b, b => ({ load: take(b.load, x.what, x.n) })); t.track[x.what][x.by] = x.at; break; case "lead": t.lead[x.q] = x.by; break;
    case "corsair": t.corsair = { by: x.by, h: x.h }; if (x.fish) t.shoals = t.shoals.map(s => s.h === x.h ? { ...s, fish: false } : s); break;
    case "rob": if (x.gold) { t.gold[x.to]--; t.gold[x.by]++; } else if (x.r !== undefined) { give(x.to, one(x.r), -1, false); give(x.by, one(x.r), 1, false); } else { cards(x.to, -1); cards(x.by, 1); } break;
    case "income": for (const g of x.list) t.gold[g.p] += g.n; break; case "quick": give(x.by, one(x.give), -1); t.gold[x.by]++; break; case "coin": t.gold[x.by] -= 2; give(x.by, one(x.r)); break; case "mint": give(x.by, one(x.give, x.n), -1); t.gold[x.by]++; break;
    case "conquer": t.lairs = t.lairs.map(l => l.h === x.h ? { ...l, won: 0, men: l.men.map((n, i) => i === x.hero ? n - 1 : n) } : l); for (const g of x.list) { t.gold[g.p] += 2; t.track.lair[g.p] = g.at; } break;
    default: { const y = q as News & { by: number }; if (y.k === "find") { if (y.t === "G") t.lairs.push({ h: y.h, men: t.gold.map(() => 0), won: null }); if (y.t === "N") t.farms.push({ h: y.h, skill: y.skill!, sacks: t.gold.length, men: t.gold.map(() => 0) }); if (y.t === "I") t.shoals.push({ h: y.h, n: y.n, fish: false }); if (y.r !== undefined) give(y.by, one(y.r)); if (y.gold) t.gold[y.by] += y.gold; } if (y.k === "found") t.boats = t.boats.filter(b => b.id !== y.b); }
  } void me; return t;
}
