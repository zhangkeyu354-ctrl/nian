import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { face, sp, type Slot } from "../../../../packages/woodland/src/data.ts";
import { isShrub, type Dweller, type Tree } from "../../../../packages/woodland/src/engine.ts";
import { pic, SPOT } from "./art.tsx";

export interface Target { tree: number; slot: Slot }
const SLOTS: Slot[] = ["top", "left", "right", "bottom"];
export const treeName = (t: Tree) => { return t.sapling ? "树苗" : sp(face(t.card, 0).sp).name; };
function Lives({ d, i, n }: { d: Dweller; i: number; n: number }) { const f = face(d.card, d.half); return <span className="wl-lives" data-lives={d.card} data-sp={f.sp} style={{ "--i": i, "--n": n } as CSSProperties}><img src={pic(f.sp)} alt={sp(f.sp).name} draggable={false}/></span>; }

/** 一棵树和住在它四面的动植物。open 是现在能放的位置。 */
export function TreeView({ t, at, open, ghost, onSlot, onTree, picked }: { t: Tree; at: number; open?: Set<Slot>; ghost?: { card: number; half: number } | null; onSlot?: (slot: Slot) => void; onTree?: () => void; picked?: Slot }) {
  const id = t.sapling ? null : face(t.card, 0).sp, who = SLOTS.flatMap(s => t.slots[s].map(d => sp(face(d.card, d.half).sp).name));
  return <div className="wl-tree" data-tree={at} data-shrub={isShrub(t) || undefined} data-sp={id ?? "sapling"} data-open={open?.size ? true : undefined}>
    <button type="button" className="wl-trunk" data-sapling={t.sapling || undefined} aria-label={`${treeName(t)}，住着${who.length ? who.join("、") : "还没有住户"}`} onClick={() => { const at = SLOTS.find(s => open?.has(s)); if (at) onSlot?.(at); else onTree?.(); }}><img src={pic(id ?? "sapling")} alt="" draggable={false}/></button>
    {SLOTS.map(slot => { const here = t.slots[slot], can = open?.has(slot), show = here.slice(-4); return <div key={slot} className="wl-slot" data-slot={slot} data-can={can || undefined}>
      {show.map((d, i) => <Lives key={d.card} d={d} i={i} n={show.length}/>)}{here.length > 2 && <i className="wl-many">×{here.length}</i>}
      {can && <button type="button" className="wl-spot" data-at={`${at}:${slot}`} aria-pressed={picked === slot} aria-label={`放在${treeName(t)}的${SPOT[slot]}`} onClick={() => onSlot?.(slot)}>{picked === slot && ghost ? <img src={pic(face(ghost.card, ghost.half).sp)} alt="" draggable={false}/> : <><span>{SPOT[slot]}</span><u aria-hidden="true">＋</u></>}</button>}
    </div>; })}
  </div>;
}

/** 一片森林：先试着一屏放下，放不下再左右滑。 */
export function Forest({ trees, owner, open, target, ghost, onSlot, onTree, onBlank, fresh, empty }: { trees: Tree[]; owner: number; open?: Target[]; target?: Target | null; ghost?: { card: number; half: number } | null; onSlot?: (t: Target) => void; onTree?: (i: number) => void; /** 点在没有树的地方 */ onBlank?: () => void; /** 正要种的那棵，先画个影子，还没真的种下 */ fresh?: { card: number; sapling: boolean } | null; empty: string }) {
  const box = useRef<HTMLDivElement>(null), [fit, setFit] = useState({ w: 120, rows: 1, scroll: false }), n = trees.length + (fresh ? 1 : 0);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return; const measure = () => {
      const W = el.clientWidth - 12, H = el.clientHeight - 4; if (W < 50 || H < 50) return; let best = { w: 0, rows: 1, scroll: false };
      for (let rows = 1; rows <= 4; rows++) { const w = Math.min(W > 1000 ? 330 : 230, H / rows / 1.3, W / Math.max(1, Math.ceil(n / rows))); if (w > best.w + .5) best = { w, rows, scroll: false }; }
      if (best.w < 50) { const rows = Math.max(1, Math.floor(H / (1.3 * 88))); best = { w: Math.min(110, H / rows / 1.3), rows, scroll: true }; }
      setFit(f => Math.abs(f.w - best.w) < .5 && f.rows === best.rows && f.scroll === best.scroll ? f : best);
    }; measure(); const o = new ResizeObserver(measure); o.observe(el); return () => o.disconnect();
  }, [n]);
  useEffect(() => { const el = box.current; if (el && fit.scroll) el.scrollTo({ left: el.scrollWidth, behavior: "smooth" }); }, [n, owner, fit.scroll]);
  const cols = Math.max(1, Math.ceil(n / fit.rows));
  return <div className="wl-forest" ref={box} data-owner={owner} data-scroll={fit.scroll || undefined} data-small={fit.w < 78 || undefined} onClick={e => { if (!(e.target as HTMLElement).closest("button")) onBlank?.(); }} style={{ "--t": fit.w + "px" } as CSSProperties}>
    {n ? <div className="wl-grove" style={{ gridTemplateColumns: `repeat(${cols}, var(--t))` }}>{trees.map((t, i) => <TreeView key={i} t={t} at={i} open={open && new Set(open.filter(o => o.tree === i).map(o => o.slot))} picked={target?.tree === i ? target.slot : undefined} ghost={ghost} onSlot={slot => onSlot?.({ tree: i, slot })} onTree={() => onTree?.(i)}/>)}{fresh && <div className="wl-tree" key="fresh" data-ghost=""><span className="wl-trunk"><img src={pic(fresh.sapling ? "sapling" : face(fresh.card, 0).sp)} alt="" draggable={false}/></span><b>种这里</b></div>}</div> : <p className="wl-bare">{empty}</p>}
  </div>;
}
