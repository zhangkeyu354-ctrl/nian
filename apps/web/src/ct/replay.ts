import { useEffect, useRef, useState, type RefObject } from "react";
import { ANG, topo, type Board } from "../../../../packages/catan/src/board.ts";
import { COST, type Build, type Five, type News, type View } from "../../../../packages/catan/src/engine.ts";
import { isLand, WONDER } from "../../../../packages/catan/src/sea.ts";
import type { Res } from "../../../../packages/catan/src/board.ts";
import { stepFolk, type Folk } from "./folk.ts";
import { stepTrek, type Trek } from "./voyage.ts";
import type { Keep, Stage, Voy } from "./stage.ts";
/** 画面上现在摆着的样子。服务器一次给最终结果，这里按动静一条条演过去，数字跟着变。 */
export interface Voy2 extends Voy { bonus: number[]; cloth: number[]; level: number[] }
export interface Shown { board: Board; sea?: Voy2; ck?: Keep; tb?: Folk; ep?: Trek; /** 医药：下一座城市便宜一点 */ cheap?: boolean; /** 刚被赶走、还没落脚的骑士 */ loose?: { by: number; lv: 1 | 2 | 3; on: boolean }; roads: Record<number, number>; builds: Build[]; robber: number; longest: number | null; army: number | null; knights: number[]; cards: number[]; dev: number[]; res: Five | null; bank: Five; deck: number; turn: number; pair: number | null }
export const settle = (v: View): Shown => ({ board: v.board, ...(v.sv ? { sea: { ships: v.sv.ships, war: v.sv.war, pirate: v.sv.pirate, chips: v.sv.chips, stock: v.sv.stock, lairs: v.sv.lairs, bonus: v.sv.bonus, cloth: v.sv.cloth, level: v.sv.level } } : {}), ...(v.ck ? { ck: { knights: v.ck.knights, walls: v.ck.walls, metro: v.ck.metro, merchant: v.ck.merchant, level: v.ck.level, barb: v.ck.barb, raids: v.ck.raids, cards: v.ck.cards, medal: v.ck.medal, vp: v.ck.vp } } : {}), ...(v.tb ? { tb: v.tb } : {}), ...(v.ep ? { ep: v.ep } : {}), roads: v.roads, builds: v.builds, robber: v.board.robber, longest: v.longest, army: v.army, knights: v.seats.map(s => s.knights), cards: v.seats.map(s => s.cards), dev: v.seats.map(s => s.dev), res: v.res, bank: v.bank, deck: v.deck, turn: v.turn, pair: v.pair });
const one = (r: Res, n = 1) => { const a = [0, 0, 0, 0, 0, 0, 0, 0]; a[r] = n; return a; };
/** towns、forts 是图上不变的位置：布匹村落、海盗堡垒 */
export function reduce(s: Shown, q: News, me: number, towns: number[] = [], forts: number[] = []): Shown {
  const n: Shown = { ...s, cards: [...s.cards], dev: [...s.dev], knights: [...s.knights], bank: [...s.bank] as Five, res: s.res && [...s.res] as Five };
  const give = (p: number, a: readonly number[], k = 1, bank = true) => a.forEach((x, r) => { n.cards[p] += x * k; if (n.res && p === me) n.res[r] += x * k; if (bank) n.bank[r] -= x * k; });
  const w = n.sea = s.sea && { ...s.sea, ships: { ...s.sea.ships }, war: [...s.sea.war], chips: { ...s.sea.chips }, stock: [...s.sea.stock], lairs: [...s.sea.lairs], bonus: [...s.sea.bonus], cloth: [...s.sea.cloth], level: [...s.sea.level] };
  if (w) switch (q.k) {
    case "place": w.ships = { ...q.ships }; break; case "ship": w.ships[q.e] = q.by; if (!q.free) give(q.by, COST.ship, -1); break; case "sail": delete w.ships[q.from]; w.ships[q.e] = q.by; w.war = w.war.map(e => e === q.from ? q.e : e); break;
    case "reveal": n.board = { ...s.board, hexes: s.board.hexes.map((h, i) => i === q.h ? { ...h, t: q.t, n: q.n } : h) }; if (q.r !== undefined) { const a = one(q.r); give(q.by, a); } break; case "pick": give(q.by, q.cs); break; case "pirate": w.pirate = q.h; break;
    case "fleet": w.pirate = q.path.at(-1)!; for (const h of q.hits) if (h.cs) give(h.p, h.cs, -1); break; case "isle": w.bonus[q.by] += q.n; break; case "chip": delete w.chips[q.e]; if (q.what === "vp") w.bonus[q.by]++; if (q.what === "dev") n.dev[q.by]++; break;
    case "port": { const t = topo(s.board.hexes), h = t.edges[q.e].hs.find(x => isLand(s.board.hexes[x].t))!; if (!s.board.ports.some(p => p.e === q.e)) n.board = { ...s.board, ports: [...s.board.ports, { e: q.e, t: q.t, d: ANG[t.he[h].indexOf(q.e)] }] }; break; }
    case "cloth": for (const x of q.list) { w.cloth[x.p] += x.n; const i = towns.indexOf(x.v); if (i >= 0) w.stock[i] = Math.max(0, w.stock[i] - x.n); } break; case "lift": w.cloth[q.to]--; w.cloth[q.by]++; break; case "war": w.war.push(q.e); break; case "level": w.level[q.by] = q.n; give(q.by, WONDER[q.w].cost, -1); break;
    case "raid": for (const e of q.lost) delete w.ships[e]; w.war = w.war.filter(e => !q.lost.includes(e)); w.lairs[q.by] = q.left; if (!q.left && q.war > q.d) n.builds = [...s.builds, { v: forts[q.by], by: q.by, city: false }]; if (w.lairs.every(x => !x)) w.pirate = null; break;
  }
  const c = n.ck = s.ck && { ...s.ck, knights: [...s.ck.knights], walls: [...s.ck.walls], metro: [...s.ck.metro], level: s.ck.level.map(x => [...x]), cards: [...s.ck.cards], medal: [...s.ck.medal], vp: s.ck.vp.map(x => [...x]) };
  if (c) { delete n.cheap; const edit = (v: number, x: Partial<Keep["knights"][number]>) => { c.knights = c.knights.map(k => k.v === v ? { ...k, ...x } : k); }, off = (v: number) => { const k = c.knights.find(k => k.v === v); if (k) n.loose = { by: k.by, lv: k.lv, on: k.on }; c.knights = c.knights.filter(k => k.v !== v); }, pass = (a: number, b: number, r: Res, k = 1) => { give(a, one(r, k), -1, false); give(b, one(r, k), 1, false); };
    switch (q.k) {
      case "roll": if (q.barb !== undefined) c.barb = q.barb; break; case "draw": if (q.open && q.card) c.vp[q.p].push(q.card); else c.cards[q.p]++; break; case "toss": c.cards[q.p] -= q.n; break;
      case "siege": c.barb = 0; c.raids++; if (q.medal !== null) c.medal[q.medal]++; c.knights = c.knights.map(k => ({ ...k, on: false })); if (q.first) n.robber = q.robber; break;
      case "sack": n.builds = s.builds.map(b => b.v === q.v ? { ...b, city: false } : b); c.walls = c.walls.filter(v => v !== q.v); break;
      case "improve": c.level[q.by][q.t] = q.n; give(q.by, one((5 + q.t) as Res, q.n - (q.crane ? 1 : 0)), -1); break; case "metro": c.metro[q.t] = { p: q.by, v: q.v }; break;
      case "wall": c.walls.push(q.v); if (!q.free) give(q.by, COST.wall, -1); break; case "recruit": c.knights.push({ v: q.v, by: q.by, lv: 1, on: false }); give(q.by, COST.recruit, -1); break; case "activate": edit(q.v, { on: true }); give(q.by, COST.activate, -1); break; case "promote": edit(q.v, { lv: q.lv as 1 }); if (!q.free) give(q.by, COST.recruit, -1); break;
      case "march": if (q.hit !== null) off(q.to); edit(q.v, { v: q.to, on: false }); break; case "flee": if (q.to !== null) c.knights.push({ v: q.to, by: q.p, lv: q.lv as 1, on: s.loose?.on ?? false }); delete n.loose; break; case "chase": edit(q.v, { on: false }); break;
      case "betray": off(q.v); break; case "defect": c.knights.push({ v: q.v, by: q.by, lv: q.lv as 1, on: q.on }); delete n.loose; break; case "gift": give(q.p, one(q.r)); break; case "half": give(q.p, q.cs, -1); break;
      case "give": if (q.cs) { give(q.p, q.cs, -1, false); give(q.to, q.cs, 1, false); } else { n.cards[q.p] -= q.n; n.cards[q.to] += q.n; } break; case "swap": if (q.get !== null) { pass(q.by, q.p, q.r); pass(q.p, q.by, q.get); } break; case "spied": if (q.got) { c.cards[q.p]--; c.cards[q.by]++; } break;
      case "prog": c.cards[q.by]--; if (q.take) q.take.forEach((k, p) => { if (k) pass(p, q.by, q.r!, k); }); else if (q.n && q.r !== undefined) give(q.by, one(q.r, q.n)); if (q.card === "medicine") n.cheap = true; if (q.card === "warlord") for (const v of q.vs ?? []) edit(v, { on: true }); if (q.card === "intrigue" && q.vs) off(q.vs[0]); if (q.card === "merchant") c.merchant = { h: q.h!, by: q.by };
        if (q.card === "invent") { const [a, b] = q.hs!; n.board = { ...n.board, hexes: n.board.hexes.map((h, i) => i === a ? { ...h, n: n.board.hexes[b].n } : i === b ? { ...h, n: n.board.hexes[a].n } : h) }; } if (q.card === "diplomat") { if (n.sea?.ships[q.e!] !== undefined) delete n.sea.ships[q.e!]; else { n.roads = { ...s.roads }; delete n.roads[q.e!]; } } break;
    } }
  if (s.ep) { n.ep = stepTrek(s.ep, q, me, give, (r, k) => one(r as Res, k), (p, k) => { n.cards[p] += k; }); if (q.k === "quay") n.builds = q.free ? [...s.builds, { v: q.v, by: q.by, city: true }] : s.builds.map(b => b.v === q.v ? { ...b, city: true } : b); if (q.k === "found") n.builds = [...s.builds, { v: q.v, by: q.by, city: false }]; if (q.k === "find" || q.k === "conquer") n.board = { ...s.board, hexes: s.board.hexes.map((h, i) => i === q.h ? { ...h, ...(q.k === "find" ? { t: q.t } : {}), n: q.k === "find" && q.t === "I" ? 0 : q.n } : h) }; }
  if (s.tb) { n.tb = stepFolk(s.tb, q, s.board, give, (r, k) => one(r as Res, k)); const road = (e: number, p: number) => { n.roads = { ...s.roads, [e]: p }; };
    switch (q.k) { case "bridge": road(q.e, q.by); break; case "mate": if (q.e !== undefined) road(q.e, q.q); else n.builds = [...s.builds, { v: q.v!, by: q.q, city: false }]; break; case "force": n.cards[q.p] -= q.n; n.cards[q.by] += q.n; break; case "sell": n.knights[q.by]--; break; case "swift": n.dev[q.by]--; break; case "pass": if (q.r === undefined) { n.cards[q.p]--; n.cards[q.to]++; } break; case "repay": if (!q.cs) { n.cards[q.by] -= 2; n.cards[q.to] += 2; } break; } }
  switch (q.k) {
    case "turn": if (q.pair) n.pair = q.by; else { n.turn = q.by; n.pair = null; } break;
    case "gain": for (const x of q.list) { give(x.p, one(x.r, x.n)); } break;
    case "place": n.builds = q.builds; n.roads = q.roads; break;
    case "road": n.roads = { ...s.roads, [q.e]: q.by }; if (!q.free) give(q.by, COST.road, -1); break;
    case "settle": n.builds = [...s.builds, { v: q.v, by: q.by, city: !!q.city }]; if (!q.free) give(q.by, COST.settle, -1); break;
    case "city": n.builds = s.builds.map(b => b.v === q.v ? { ...b, city: true } : b); give(q.by, s.cheap ? [0, 0, 0, 1, 2] : COST.city, -1); break;
    case "buy": give(q.by, COST.dev, -1); if (s.tb?.id !== "TB4") n.dev[q.by]++; n.deck--; break;
    case "dev": { n.dev[q.by]--; if (q.card === "knight") n.knights[q.by]++; if (q.card === "plenty") { const a = [0, 0, 0, 0, 0]; for (const r of q.r!) a[r]++; give(q.by, a); } if (q.card === "mono") q.take!.forEach((k, p) => { const a = [0, 0, 0, 0, 0]; a[q.r![0]] = k; give(p, a, -1, false); give(q.by, a, 1, false); }); break; }
    case "discard": give(q.by, q.cs, -1); break; case "robber": n.robber = q.h; break;
    case "steal": if (q.r !== undefined) { const a = one(q.r); give(q.to, a, -1, false); give(q.by, a, 1, false); } else { n.cards[q.to]--; n.cards[q.by]++; } break;
    case "bank": give(q.by, q.give, -1); give(q.by, q.get); break; case "trade": give(q.by, q.give, -1, false); give(q.to, q.give, 1, false); give(q.to, q.get, -1, false); give(q.by, q.get, 1, false); break;
    case "longest": n.longest = q.n ? q.by : null; break; case "army": n.army = q.by; break;
  }
  return n;
}
export function useReplay(v: View, stage: RefObject<Stage | null>, ready: boolean) {
  // 开局那一刻进来的人看落岛；半路进来的直接看现在
  const fresh = v.seq <= (v.news.some(x => x.k === "place") ? 4 : 2), blank = (): Shown => { const s = settle(v), laid = v.news.flatMap(x => x.k === "port" ? [x.e] : []); return { ...s, roads: {}, builds: [], ...(s.sea ? { sea: { ...s.sea, ships: {} }, board: { ...s.board, ports: s.board.ports.filter(p => !laid.includes(p.e)) } } : {}) }; }, [at, setAt] = useState<Shown>(() => fresh ? blank() : settle(v)), [q, setQ] = useState<News | null>(null), [done, setDone] = useState(!fresh), last = useRef(fresh ? 0 : v.seq), newest = useRef(v), running = useRef(false), alive = useRef(true); newest.current = v;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!ready || running.current) return; if (last.current >= v.seq) { setAt(settle(v)); return; } running.current = true; setDone(false);
    void (async () => {
      while (alive.current && last.current < newest.current.seq) {
        const now = newest.current, list = now.news.filter(x => x.id > last.current); if (!list.length || list[0].id !== last.current + 1 || list.length > 34 || document.hidden) { last.current = now.seq; setAt(settle(now)); stage.current?.setShown(settle(now)); break; }
        const x = list[0], put = () => setAt(s => { const n = reduce(s, x, now.me, now.sv?.sea.towns.map(t => t.v), now.sv?.sea.forts); stage.current?.setShown(n); return n; }); last.current = x.id; if (stage.current) stage.current.follow = !!list[1] && (["reveal", "isle", "chip", "war", "fleet"].includes(list[1].k) || x.k === "settle" && (list[1].k === "road" || list[1].k === "ship") && !!list[1].free) && list[1].by === x.by; if (stage.current) stage.current.last1 = list[1]?.k === "win" && list[1].by === x.by; setQ(x); let hit = false; await ((window as { ctFast?: boolean }).ctFast /* 验收脚本用：不演，直接到结果 */ ? new Promise<void>(ok => setTimeout(ok, x.k === "dev" || x.k === "longest" || x.k === "army" ? 500 : 15)) : stage.current?.play(x, now.me, () => { if (!hit) { hit = true; put(); } }) ?? Promise.resolve()); if (!hit) put();
      }
      running.current = false; if (!alive.current) return; setQ(null); setAt(settle(newest.current)); setDone(true);
    })();
  }, [v.seq, v, ready]);
  return { at, q, done };
}
