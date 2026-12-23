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

/** show：选中以后先在这格上摆个样子看看。 */
export interface Mark { label?: string; on?: boolean; crop?: string; show?: "field" | "room" | "stable" }
interface Herd { kind: string; show: number; n: number }
const CROP = new Set(["grain", "vegetable"]);
/** 开春播种，盛夏放牧，秋收，最后一轮下雪。玩四季扩展时跟着当季走。 */
export function seasonOf(v: AgView) { return (v.season as { currentSeason?: string } | null)?.currentSeason ?? (v.round < 5 ? "spring" : v.round < 10 ? "summer" : v.round < 14 ? "autumn" : "winter"); }
/** 天色：一轮里派出去的人越多，天越晚。 */
export function dusk(v: AgView) { const all = v.players.reduce((n, p) => n + p.workers.filter(w => w.isActive).length, 0), out = v.spaces.reduce((n, s) => n + s.takenBy.length, 0); return all ? Math.min(1, out / all) : 0; }
/** 摆在格子上的立体小东西：图比格子宽四成，影子和屋顶可以伸到旁边。 */
const Prop = ({ k, ghost, smoke, barn }: { k: string; ghost?: boolean; smoke?: boolean; barn?: boolean }) => <span className="ag-prop" data-prop={k} data-ghost={ghost || undefined} data-barn={barn || undefined} style={{ backgroundImage: `url("/assets/agricola/stage/${k}.webp")` }}>{smoke && <i className="ag-smoke"/>}</span>;
/** 一家的农场，三行五列。marks 里的格子可以点；edges 里的边可以点。 */
export function Farm({ p, view, marks, onTile, edges, chosen, onEdge, zones, dig, small }: { dig?: Dig; p: PlayerState; view: AgView; marks?: Map<string, Mark>; onTile?: (k: string) => void; edges?: Set<string>; chosen?: Set<string>; onEdge?: (e: string) => void; zones?: Map<string, string>; small?: boolean }) {
  const x = p as Extra, rooms = new Set(p.roomTiles.map(key)), stables = new Set(p.stableTiles.map(key)), fields = new Map(p.fields.map(f => [key(f), f])), terrain = new Map((x.farmTerrain ?? []).map(t => [key(t), t.kind]));
  const away = view.spaces.flatMap(s => s.takenBy).filter(t => t.playerId === p.id).length, home = p.workers.filter(w => w.isActive || w.isNewborn), here = home.slice(Math.min(away, home.length));
  const built = useMemo(() => new Map(p.fenceSegments.map(f => [f.edge, f.type])), [p.fenceSegments]);
  // 一群牲口散在整块牧场里，数字挂在中间那格；屋里的宠物和单独畜栏里的画在自己那格
  const beasts = new Map<string, Herd[]>(), add = (k: string, kind: string | null | undefined, show: number, n = 0) => { if (kind && (show || n)) beasts.set(k, [...beasts.get(k) ?? [], { kind, show, n }]); };
  for (const q of p.pastures) { const mid = Math.floor((q.tiles.length - 1) / 2), each = Math.min(3, Math.ceil(q.animalCount / Math.max(1, q.tiles.length))); let left = Math.min(q.animalCount, 9); q.tiles.map((t, n) => [t, n] as const).sort((a, b) => Math.abs(a[1] - mid) - Math.abs(b[1] - mid)).forEach(([t, n]) => { const show = Math.min(left, each); left -= show; add(key(t), q.animalType, show, n === mid ? q.animalCount : 0); }); }
  for (const z of [...x.roomAnimalZones ?? [], ...x.stableAnimalZones ?? []]) if (z.farmPosition) { if (z.animalCounts) for (const [k, n] of Object.entries(z.animalCounts)) add(key(z.farmPosition), k, Math.min(2, n ?? 0), n ?? 0); else add(key(z.farmPosition), z.animalType, Math.min(2, z.animalCount), z.animalCount); }
  const inside = new Set(p.pastures.flatMap(q => q.tiles.map(key)));
  const water = p.water, canals = new Set(water?.canals);
  let person = 0; const perRoom = Math.max(1, Math.ceil(here.length / Math.max(1, p.roomTiles.length))), first = p.roomTiles[0] && key(p.roomTiles[0]);
  const spot = (e: string) => { const [d, r, c] = e.split("-"); return { "data-dir": d, style: { "--r": r, "--c": c, zIndex: +r * 2 + (d === "H" ? 2 : 3) } as CSSProperties }; };
  return <div className="ag-farm" data-small={small || undefined} data-player={p.id} data-season={seasonOf(view)} data-asking={marks?.size || edges?.size || dig ? "" : undefined} data-water={water ? "" : undefined} style={{ ...tint(x.color), "--dusk": view.over ? 0 : dusk(view) } as CSSProperties}><div className="ag-land">
    {Array.from({ length: 15 }, (_, i) => {
      const t = { row: Math.floor(i / 5), col: i % 5 }, k = key(t), room = rooms.has(k), f = fields.get(k), ground = terrain.get(k), mark = marks?.get(k), tree = water?.trees[k] ?? 0, mill = water?.mills[k], snack = water?.food[k] ?? 0, loot = Object.entries(mill?.goods ?? {}).filter(([, n]) => n), stack = f?.stacks.filter(s => s.remaining > 0) ?? [], animals = beasts.get(k) ?? [], wild = ground === "forest" || ground === "moor";
      const people = room ? here.slice(person, person += perRoom) : [];
      const what = room ? "房间" : f ? stack.length ? stack.map(s => `${say("resources." + s.kind)} ${s.remaining}`).join("，") : "空田" : tree ? `${tree} 级果树` : mill ? `${millName(mill.id)}，${millLevel(water!, k)} 级` : ground === "forest" ? "林地" : ground === "moor" ? "沼泽" : inside.has(k) ? "牧场" : stables.has(k) ? "畜栏" : "空地";
      const ghost = mark?.on && mark.show && <Prop k={mark.show === "field" ? "field" : mark.show === "stable" ? "barn-" + x.color : "house-" + p.houseType} ghost/>;
      return <button type="button" key={k} className="ag-tile" data-tile={k} data-ground={room ? "room" : f ? "field" : wild ? ground : "grass"} data-inside={inside.has(k) || undefined} data-mark={mark ? mark.on ? "on" : "ask" : undefined} disabled={!mark}
        style={{ "--r": t.row, "--c": t.col, zIndex: t.row * 2 + 3 } as CSSProperties} onClick={() => onTile?.(k)} aria-pressed={mark ? !!mark.on : undefined} aria-label={`第 ${t.row + 1} 行第 ${t.col + 1} 格，${what}${animals.filter(a => a.n).map(a => `，${a.n} ${say("resources." + a.kind)}`).join("")}${mark?.label ? "，" + mark.label : ""}`}>
        {room && <Prop k={`house-${p.houseType}${k === first ? "" : "-2"}`} smoke={k === first}/>}{f && <Prop k="field"/>}{wild && <Prop k={ground!}/>}{ghost}
        {stables.has(k) && <Prop k={"barn-" + x.color} barn/>}
        {tree > 0 && <span className="ag-tree" data-level={tree}><Prop k={"tree-" + Math.min(4, tree)}/><b>{tree}</b></span>}
        {mill && <span className="ag-mill"><Prop k="mill-tile"/>{loot.length > 0 && <span>{loot.map(([g, n]) => <span key={g}><Bit k={g} size={small ? 11 : 16}/>{n! > 1 && n}</span>)}</span>}</span>}
        {snack > 0 && <span className="ag-snack"><Bit k="food" size={small ? 11 : 16}/>{snack > 1 && snack}</span>}
        {stack.map((s, j) => <span key={j} className="ag-crop" data-crop={s.kind}>{CROP.has(s.kind) ? <Prop k={`crop-${s.kind}-${Math.min(4, s.remaining)}`}/> : <Bit k={s.kind} size={small ? 14 : 26}/>}<b>{s.remaining}</b></span>)}
        {mark?.crop && <span className="ag-crop new">{CROP.has(mark.crop) ? <Prop k={`crop-${mark.crop}-${mark.crop === "grain" ? 3 : 2}`}/> : <Bit k={mark.crop} size={26}/>}</span>}
        {animals.length > 0 && <span className="ag-herd" data-home={room || undefined}>{animals.map(a => <span key={a.kind} data-beast={a.kind}>{Array.from({ length: a.show }, (_, n) => <i key={n} className="ag-bit" data-bit={a.kind} data-flip={(n + t.col) % 2 || undefined} style={{ "--i": (n * 3 + t.col * 2 + t.row) % 7 } as CSSProperties}/>)}{a.n > 1 && <b>{a.n}</b>}</span>)}</span>}
        {people.length > 0 && <span className="ag-people" data-n={people.length}>{people.map((w, n) => <Piece key={w.id} k="farmer" color={x.color} size={small ? 15 : 26} baby={w.isNewborn} n={n}/>)}</span>}
        {(mark?.label || zones?.get(k)) && <em>{mark?.label ?? zones!.get(k)}</em>}
      </button>;
    })}
    {[...canals].map(e => <i key={"w" + e} className="ag-edge ag-canal" data-canal={e} data-state="built" {...spot(e)}><Prop k={"canal-" + e[0].toLowerCase()}/></i>)}
    {dig && [...new Set([...dig.picks, ...dig.can])].map(e => { const on = dig.picks.includes(e); return <button type="button" key={"d" + e} className="ag-edge ag-canal" data-canal={e} data-state={on ? "new" : "can"} {...spot(e)} aria-label={(on ? "拿掉" : "挖") + "这段水渠"} aria-pressed={on} onClick={() => dig.on(e)}><Prop k={"canal-" + e[0].toLowerCase()}/></button>; })}
    {[...new Set([...built.keys(), ...chosen ?? [], ...edges ?? []])].map(e => {
      const on = built.has(e), pick = chosen?.has(e), can = !on && edges?.has(e), look = <Prop k={`fence-${e[0].toLowerCase()}-${on && built.get(e) === "palisade" ? "natural" : x.color}`}/>;
      return can && onEdge ? <button type="button" key={e} className="ag-edge" data-edge={e} data-state={pick ? "new" : "can"} {...spot(e)} aria-label={(pick ? "拿掉" : "加上") + "围栏"} aria-pressed={!!pick} onClick={() => onEdge(e)}>{pick ? look : null}</button>
        : on || pick ? <i key={e} className="ag-edge" data-edge={e} data-state={on ? "built" : "new"} {...spot(e)}>{look}</i> : null;
    })}
  </div></div>;
}
