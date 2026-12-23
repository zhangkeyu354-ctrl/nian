import { useMemo, type CSSProperties } from "react";
import type { PlayerState, Tile, Zone } from "../../../../packages/agricola/engine/index.mjs";
import type { AgView } from "../../../../packages/agricola/src/protocol.ts";
import { Bit, Piece, tint } from "./parts.tsx";
import { millLevel } from "../../../../packages/agricola/src/water.ts";
import { millName } from "./water.ts";
import { say } from "./words.ts";

export const key = (t: Tile) => t.row + "-" + t.col;
export const tileOf = (k: string): Tile => ({ row: +k[0], col: +k[2] });
/** 灌溉：能挖的边、已经点了的边。 */
export interface Dig { can: string[]; picks: string[]; on: (e: string) => void }
const around = ({ row, col }: Tile) => [`H-${row}-${col}`, `H-${row + 1}-${col}`, `V-${row}-${col}`, `V-${row}-${col + 1}`];
/** 圈住这些格子要围哪些边：相邻两格之间的边不用围。 */
export function ring(tiles: Iterable<string>) { const n = new Map<string, number>(); for (const k of tiles) for (const e of around(tileOf(k))) n.set(e, (n.get(e) ?? 0) + 1); return [...n].filter(([, c]) => c === 1).map(([e]) => e); }
type Extra = PlayerState & { color: string; farmTerrain?: (Tile & { kind: string; covered?: unknown })[]; roomAnimalZones?: Zone[]; stableAnimalZones?: Zone[]; farmyardSpaceStates?: (Tile & { goods?: Record<string, number>; resources?: Record<string, number> })[] };

export interface Mark { label?: string; on?: boolean; crop?: string }
/** 一家的农场，三行五列。marks 里的格子可以点；edges 里的边可以点。 */
export function Farm({ p, view, marks, onTile, edges, chosen, onEdge, zones, dig, small }: { dig?: Dig; p: PlayerState; view: AgView; marks?: Map<string, Mark>; onTile?: (k: string) => void; edges?: Set<string>; chosen?: Set<string>; onEdge?: (e: string) => void; zones?: Map<string, string>; small?: boolean }) {
  const x = p as Extra, rooms = new Set(p.roomTiles.map(key)), stables = new Set(p.stableTiles.map(key)), fields = new Map(p.fields.map(f => [key(f), f])), terrain = new Map((x.farmTerrain ?? []).map(t => [key(t), t.kind]));
  const away = view.spaces.flatMap(s => s.takenBy).filter(t => t.playerId === p.id).length, home = p.workers.filter(w => w.isActive || w.isNewborn), here = home.slice(Math.min(away, home.length));
  const built = useMemo(() => new Map(p.fenceSegments.map(f => [f.edge, f.type])), [p.fenceSegments]);
  // 牲口画在牧场中间那格；屋里的宠物和单独畜栏里的画在自己那格
  const beasts = new Map<string, { kind: string; n: number }[]>(), add = (k: string, kind: string | null | undefined, n: number) => { if (kind && n) beasts.set(k, [...beasts.get(k) ?? [], { kind, n }]); };
  for (const q of p.pastures) { const mid = q.tiles[Math.floor((q.tiles.length - 1) / 2)]; if (mid) add(key(mid), q.animalType, q.animalCount); }
  for (const z of [...x.roomAnimalZones ?? [], ...x.stableAnimalZones ?? []]) if (z.farmPosition) { if (z.animalCounts) for (const [k, n] of Object.entries(z.animalCounts)) add(key(z.farmPosition), k, n ?? 0); else add(key(z.farmPosition), z.animalType, z.animalCount); }
  const inside = new Set(p.pastures.flatMap(q => q.tiles.map(key)));
  const water = p.water, canals = new Set(water?.canals);
  let person = 0; const perRoom = Math.max(1, Math.ceil(here.length / Math.max(1, p.roomTiles.length)));
  return <div className="ag-farm" data-small={small || undefined} data-player={p.id} data-asking={marks?.size || edges?.size || dig ? "" : undefined} data-water={water ? "" : undefined} style={tint(x.color)}>
    {Array.from({ length: 15 }, (_, i) => {
      const t = { row: Math.floor(i / 5), col: i % 5 }, k = key(t), room = rooms.has(k), f = fields.get(k), ground = terrain.get(k), mark = marks?.get(k), tree = water?.trees[k] ?? 0, mill = water?.mills[k], snack = water?.food[k] ?? 0, loot = Object.entries(mill?.goods ?? {}).filter(([, n]) => n), stack = f?.stacks.filter(s => s.remaining > 0) ?? [], animals = beasts.get(k) ?? [];
      const people = room ? here.slice(person, person += perRoom) : [];
      const what = room ? "房间" : f ? stack.length ? stack.map(s => `${say("resources." + s.kind)} ${s.remaining}`).join("，") : "空田" : tree ? `${tree} 级果树` : mill ? `${millName(mill.id)}，${millLevel(water!, k)} 级` : ground === "forest" ? "林地" : ground === "moor" ? "沼泽" : inside.has(k) ? "牧场" : stables.has(k) ? "畜栏" : "空地";
      return <button type="button" key={k} className="ag-tile" data-tile={k} data-ground={room ? "room" : f ? "field" : ground && ["forest", "moor"].includes(ground) ? ground : "grass"} data-inside={inside.has(k) || undefined} data-house={room ? p.houseType : undefined} data-mark={mark ? mark.on ? "on" : "ask" : undefined} disabled={!mark}
        style={{ "--n": (i * 5 + 3) % 7, "--stuff": (i * 7 + 2) % 16 } as CSSProperties} onClick={() => onTile?.(k)} aria-pressed={mark ? !!mark.on : undefined} aria-label={`第 ${t.row + 1} 行第 ${t.col + 1} 格，${what}${animals.map(a => `，${a.n} ${say("resources." + a.kind)}`).join("")}${mark?.label ? "，" + mark.label : ""}`}>
        {stables.has(k) && <Piece k="stable" color={x.color} size={small ? 14 : 24}/>}
        {tree > 0 && <span className="ag-tree" data-level={tree}><Bit k={tree === 4 ? "tree-fruit" : "tree"} size={small ? 26 : 50}/><b>{tree}</b></span>}
        {mill && <span className="ag-mill"><Bit k="mill" size={small ? 26 : 46}/>{loot.length > 0 && <span>{loot.map(([g, n]) => <span key={g}><Bit k={g} size={small ? 11 : 16}/>{n! > 1 && n}</span>)}</span>}</span>}
        {snack > 0 && <span className="ag-snack"><Bit k="food" size={small ? 11 : 16}/>{snack > 1 && snack}</span>}
        {stack.map((s, j) => <span key={j} className="ag-crop"><Bit k={s.kind} size={small ? 14 : 26}/><b>{s.remaining}</b></span>)}
        {mark?.crop && <span className="ag-crop new"><Bit k={mark.crop} size={26}/></span>}
        {animals.length > 0 && <span className="ag-herd">{animals.map(a => <span key={a.kind} data-beast={a.kind}><Bit k={a.kind} size={small ? 16 : 28}/>{a.n > 1 && <b>{a.n}</b>}</span>)}</span>}
        {people.length > 0 && <span className="ag-people">{people.map(w => <Piece key={w.id} k="farmer" color={x.color} size={small ? 13 : 21} baby={w.isNewborn}/>)}</span>}
        {(mark?.label || zones?.get(k)) && <em>{mark?.label ?? zones!.get(k)}</em>}
      </button>;
    })}
    {water && <i className="ag-river" aria-hidden="true"/>}
    {[...canals].map(e => { const [d, r, c] = e.split("-"); return <i key={"w" + e} className="ag-edge ag-canal" data-canal={e} data-dir={d} data-state="built" style={{ "--r": r, "--c": c } as CSSProperties}/>; })}
    {dig && [...new Set([...dig.picks, ...dig.can])].map(e => { const [d, r, c] = e.split("-"), on = dig.picks.includes(e); return <button type="button" key={"d" + e} className="ag-edge ag-canal" data-canal={e} data-dir={d} data-state={on ? "new" : "can"} style={{ "--r": r, "--c": c } as CSSProperties} aria-label={(on ? "拿掉" : "挖") + "这段水渠"} aria-pressed={on} onClick={() => dig.on(e)}/>; })}
    {[...new Set([...built.keys(), ...chosen ?? [], ...edges ?? []])].map(e => {
      const [d, r, c] = e.split("-"), on = built.has(e), pick = chosen?.has(e), can = !on && edges?.has(e);
      return can && onEdge ? <button type="button" key={e} className="ag-edge" data-edge={e} data-dir={d} data-state={pick ? "new" : "can"} style={{ "--r": r, "--c": c } as CSSProperties} aria-label={(pick ? "拿掉" : "加上") + "围栏"} aria-pressed={!!pick} onClick={() => onEdge(e)}/>
        : on || pick ? <i key={e} className="ag-edge" data-edge={e} data-dir={d} data-state={on ? "built" : "new"} data-type={built.get(e)} style={{ "--r": r, "--c": c } as CSSProperties}/> : null;
    })}
  </div>;
}
