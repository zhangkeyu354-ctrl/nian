import { useEffect, useRef, useState, type RefObject } from "react";
import { ANG, topo, type Board } from "../../../../packages/catan/src/board.ts";
import { COST, type Build, type Five, type News, type View } from "../../../../packages/catan/src/engine.ts";
import { isLand, WONDER } from "../../../../packages/catan/src/sea.ts";
import type { Stage, Voy } from "./stage.ts";
/** 画面上现在摆着的样子。服务器一次给最终结果，这里按动静一条条演过去，数字跟着变。 */
export interface Voy2 extends Voy { bonus: number[]; cloth: number[]; level: number[] }
export interface Shown { board: Board; sea?: Voy2; roads: Record<number, number>; builds: Build[]; robber: number; longest: number | null; army: number | null; knights: number[]; cards: number[]; dev: number[]; res: Five | null; bank: Five; deck: number; turn: number; pair: number | null }
export const settle = (v: View): Shown => ({ board: v.board, ...(v.sv ? { sea: { ships: v.sv.ships, war: v.sv.war, pirate: v.sv.pirate, chips: v.sv.chips, stock: v.sv.stock, lairs: v.sv.lairs, bonus: v.sv.bonus, cloth: v.sv.cloth, level: v.sv.level } } : {}), roads: v.roads, builds: v.builds, robber: v.board.robber, longest: v.longest, army: v.army, knights: v.seats.map(s => s.knights), cards: v.seats.map(s => s.cards), dev: v.seats.map(s => s.dev), res: v.res, bank: v.bank, deck: v.deck, turn: v.turn, pair: v.pair });
/** towns、forts 是图上不变的位置：布匹村落、海盗堡垒 */
export function reduce(s: Shown, q: News, me: number, towns: number[] = [], forts: number[] = []): Shown {
  const n: Shown = { ...s, cards: [...s.cards], dev: [...s.dev], knights: [...s.knights], bank: [...s.bank] as Five, res: s.res && [...s.res] as Five };
  const give = (p: number, a: readonly number[], k = 1, bank = true) => a.forEach((x, r) => { n.cards[p] += x * k; if (n.res && p === me) n.res[r] += x * k; if (bank) n.bank[r] -= x * k; });
  const w = n.sea = s.sea && { ...s.sea, ships: { ...s.sea.ships }, war: [...s.sea.war], chips: { ...s.sea.chips }, stock: [...s.sea.stock], lairs: [...s.sea.lairs], bonus: [...s.sea.bonus], cloth: [...s.sea.cloth], level: [...s.sea.level] };
  if (w) switch (q.k) {
    case "place": w.ships = { ...q.ships }; break; case "ship": w.ships[q.e] = q.by; if (!q.free) give(q.by, COST.ship, -1); break; case "sail": delete w.ships[q.from]; w.ships[q.e] = q.by; w.war = w.war.map(e => e === q.from ? q.e : e); break;
    case "reveal": n.board = { ...s.board, hexes: s.board.hexes.map((h, i) => i === q.h ? { ...h, t: q.t, n: q.n } : h) }; if (q.r !== undefined) { const a = [0, 0, 0, 0, 0]; a[q.r] = 1; give(q.by, a); } break; case "pick": give(q.by, q.cs); break; case "pirate": w.pirate = q.h; break;
    case "fleet": w.pirate = q.path.at(-1)!; for (const h of q.hits) if (h.cs) give(h.p, h.cs, -1); break; case "isle": w.bonus[q.by] += q.n; break; case "chip": delete w.chips[q.e]; if (q.what === "vp") w.bonus[q.by]++; if (q.what === "dev") n.dev[q.by]++; break;
    case "port": { const t = topo(s.board.hexes), h = t.edges[q.e].hs.find(x => isLand(s.board.hexes[x].t))!; if (!s.board.ports.some(p => p.e === q.e)) n.board = { ...s.board, ports: [...s.board.ports, { e: q.e, t: q.t, d: ANG[t.he[h].indexOf(q.e)] }] }; break; }
    case "cloth": for (const x of q.list) { w.cloth[x.p] += x.n; const i = towns.indexOf(x.v); if (i >= 0) w.stock[i] = Math.max(0, w.stock[i] - x.n); } break; case "lift": w.cloth[q.to]--; w.cloth[q.by]++; break; case "war": w.war.push(q.e); break; case "level": w.level[q.by] = q.n; give(q.by, WONDER[q.w].cost, -1); break;
    case "raid": for (const e of q.lost) delete w.ships[e]; w.war = w.war.filter(e => !q.lost.includes(e)); w.lairs[q.by] = q.left; if (!q.left && q.war > q.d) n.builds = [...s.builds, { v: forts[q.by], by: q.by, city: false }]; if (w.lairs.every(x => !x)) w.pirate = null; break;
  }
  switch (q.k) {
    case "turn": if (q.pair) n.pair = q.by; else { n.turn = q.by; n.pair = null; } break;
    case "gain": for (const x of q.list) { const a = [0, 0, 0, 0, 0]; a[x.r] = x.n; give(x.p, a); } break;
    case "place": n.builds = q.builds; n.roads = q.roads; break;
    case "road": n.roads = { ...s.roads, [q.e]: q.by }; if (!q.free) give(q.by, COST.road, -1); break;
    case "settle": n.builds = [...s.builds, { v: q.v, by: q.by, city: false }]; if (!q.free) give(q.by, COST.settle, -1); break;
    case "city": n.builds = s.builds.map(b => b.v === q.v ? { ...b, city: true } : b); give(q.by, COST.city, -1); break;
    case "buy": give(q.by, COST.dev, -1); n.dev[q.by]++; n.deck--; break;
    case "dev": { n.dev[q.by]--; if (q.card === "knight") n.knights[q.by]++; if (q.card === "plenty") { const a = [0, 0, 0, 0, 0]; for (const r of q.r!) a[r]++; give(q.by, a); } if (q.card === "mono") q.take!.forEach((k, p) => { const a = [0, 0, 0, 0, 0]; a[q.r![0]] = k; give(p, a, -1, false); give(q.by, a, 1, false); }); break; }
    case "discard": give(q.by, q.cs, -1); break; case "robber": n.robber = q.h; break;
    case "steal": if (q.r !== undefined) { const a = [0, 0, 0, 0, 0]; a[q.r] = 1; give(q.to, a, -1, false); give(q.by, a, 1, false); } else { n.cards[q.to]--; n.cards[q.by]++; } break;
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
