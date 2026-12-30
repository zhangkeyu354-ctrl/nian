import { useEffect, useRef } from "react";
import { setup, waiting, apply } from "../../../../packages/catan/src/engine.ts";
import { think } from "../../../../packages/catan/src/bot.ts";
import { load, Stage } from "./stage.ts";
/** 入口和候场背后的小岛：几个电脑先住了一阵子，海在动，风车在转 */
export function Isle({ side }: { side?: boolean }) {
  const box = useRef<HTMLDivElement>(null), a = useRef<HTMLCanvasElement>(null), b = useRef<HTMLCanvasElement>(null), c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true, s: Stage | null = null, ro: ResizeObserver | null = null; const r = (n: number) => Math.floor(Math.random() * n), st = setup(4, { random: true, goal: 10 }, r); for (let i = 0; i < 400 && st.win === null && st.builds.length < 13; i++) { const p = waiting(st)[0], m = think(st, p, r); if (!m) break; try { apply(st, p, m, r); } catch { break; } }
    void load().then(() => { if (!live || !box.current) return; s = new Stage(box.current, a.current!, b.current!, c.current!); s.quiet = true; (window as unknown as { ctIsle?: Stage }).ctIsle = s; const pads = () => { if (!live || !box.current) return; const h = box.current.clientHeight, w = box.current.clientWidth, wide = w >= 900 && h >= 520; s!.resize(); s!.setPad(wide ? { t: 24, b: 24, l: Math.min(560, w * .4), r: 20 } : w >= 520 && h < 520 ? { t: 40, b: 8, l: 0, r: w * .5 } : { t: h * (side ? .06 : .2), b: h * (side ? .5 : .36), l: 0, r: 0 }); }; s.setBoard(st.board); pads(); s.fit(true); ro = new ResizeObserver(pads); ro.observe(box.current); s.setShown({ roads: {}, builds: [], robber: st.board.robber }); void s.play({ k: "open", id: 0, by: 0 }, -1, () => {}).then(() => s?.setShown({ roads: st.roads, builds: st.builds, robber: st.board.robber })); });
    return () => { live = false; ro?.disconnect(); s?.free(); };
  }, []);
  return <div className="ct-field ct-isle" ref={box} aria-hidden="true"><canvas className="ct-c" ref={a}/><canvas className="ct-c" ref={b}/><canvas className="ct-c" ref={c}/></div>;
}
