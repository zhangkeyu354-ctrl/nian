/** 林间空地：牌桌背后的立体场景，天色跟着轮数从清晨走到夜里。图由 scripts/cascadia-clearing 渲染。 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { clearFx, mountFx } from "./ca-fx.ts";
import "./ca-clearing.css";

export type Hour = "dawn" | "day" | "dusk" | "night";
const HOURS: Hour[] = ["dawn", "day", "dusk", "night"];
export function hourAt(round: number, limit: number): Hour {
  const f = (round - 1) / Math.max(1, limit - 1);
  return f < .25 ? "dawn" : f < .6 ? "day" : f < .87 ? "dusk" : "night";
}
/** 渲染图的大小，和营火在图里的位置（clearing.py 会打印出来） */
const PLATE = { wide: { w: 1440, h: 900, fx: .1302, fy: .8375 }, tall: { w: 752, h: 1602, fx: .8913, fy: .5663 } };
const url = (kind: string, hour: Hour) => `/assets/ca/clearing/${kind}-${hour}.webp`;

export function Clearing({ hour, busy }: { hour: Hour; busy?: string }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 }), [ready, setReady] = useState<Record<string, true>>({});
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const read = () => setSize(s => s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight });
    read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, []);
  useEffect(() => { mountFx(canvas.current); return () => mountFx(null); }, []);
  useEffect(() => { clearFx(); }, [busy, size.w, size.h]);
  const kind = size.w > size.h * .92 ? "wide" : "tall", plate = PLATE[kind];
  // 只下载现在的天色；下一段天色等空闲再悄悄备好，换天时不闪
  useEffect(() => {
    if (!size.w) return;
    let live = true;
    const get = (h: Hour) => { const src = url(kind, h), im = new Image(); im.onload = () => { if (live) setReady(r => r[src] ? r : { ...r, [src]: true }); }; im.src = src; };
    get(hour);
    const next = HOURS[HOURS.indexOf(hour) + 1], id = next && setTimeout(() => get(next), 6000);
    return () => { live = false; if (id) clearTimeout(id); };
  }, [hour, kind, size.w > 0]);
  const k = Math.max(size.w / plate.w, size.h / plate.h), w = plate.w * k, h = plate.h * k;
  const left = (size.w - w) / 2, top = (size.h - h) / 2;
  return <>
    <div className="ca-clearing-hold" data-hour={hour} aria-hidden="true"><div className="ca-clearing" ref={box}>
      <div className="ca-clearing-plate" style={{ width: w, height: h, left, top, ["--fire-x" as string]: plate.fx * 100 + "%", ["--fire-y" as string]: plate.fy * 100 + "%" }}>
        {HOURS.map(x => ready[url(kind, x)] && <i key={kind + x} data-on={x === hour || undefined} style={{ backgroundImage: `url(${url(kind, x)})` }} />)}
        <b className="ca-fireglow" />
      </div>
      <span className="ca-cloud" /><span className="ca-cloud" />
      <span className="ca-rays" />
      {hour !== "day" && hour !== "dawn" && <span className="ca-fireflies">{Array.from({ length: 16 }, (_, i) =>
        <i key={i} style={{ left: (i * 37 + 9) % 97 + "%", top: (i * 53 + 14) % 92 + "%", animationDelay: -(i * 1.37) + "s", animationDuration: 6 + i % 5 * 1.3 + "s" }} />)}</span>}
      <span className="ca-vignette" />
    </div></div>
    <canvas ref={canvas} className="ca-fx" aria-hidden="true" />
  </>;
}
