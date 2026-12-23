import { useEffect, useRef, useState } from "react";
import type { Color } from "../../../../packages/uno/src/index.ts";
import tableP from "./props/table-p.webp";
import tableW from "./props/table-w.webp";
import lightP from "./props/light-p.webp";
import lightW from "./props/light-w.webp";
import coreP from "./props/core-p.webp";
import coreW from "./props/core-w.webp";
import { SCENE } from "./track.ts";

const ART = { p: { table: tableP, light: lightP, core: coreP }, w: { table: tableW, light: lightW, core: coreW } };
export interface Box { left: number; top: number; width: number; height: number }

/**
 * 三维渲染的霓虹派对桌（scripts/un-stage）：底图 + 灯光遮罩 + 灯管白芯。
 * 灯光染成当前要跟的颜色；换颜色时两层灯光交叉淡入淡出，只动透明度。
 */
export function Scene({ kind, box, color, dir, children }: { kind: "p" | "w"; box?: Box; color: Color; dir?: 1 | -1; children?: React.ReactNode }) {
  const [lamps, setLamps] = useState<[Color, Color, 0 | 1]>([color, color, 0]);
  const prev = useRef(color);
  useEffect(() => {
    if (prev.current === color) return;
    prev.current = color;
    setLamps(([a, b, on]) => (on === 0 ? [a, color, 1] : [color, b, 0]));
  }, [color]);
  const art = ART[kind], n = SCENE[kind].dots.length;
  const mask = { WebkitMaskImage: `url(${art.light})`, maskImage: `url(${art.light})` };
  return (
    <div className={"un-scene k-" + kind + (box ? "" : " cover")} style={box} aria-hidden="true">
      <img className="un-scene-table" src={art.table} alt="" draggable={false} />
      <div className="un-night" />
      <div className="un-lamps">
        <i className={"un-lamp c-" + lamps[0] + (lamps[2] === 0 ? " on" : "")} style={mask} />
        <i className={"un-lamp c-" + lamps[1] + (lamps[2] === 1 ? " on" : "")} style={mask} />
        <img className="un-core" src={art.core} alt="" draggable={false} />
      </div>
      {dir && (
        <div className={"un-track c-" + color}>
          {SCENE[kind].dots.map(([x, y], i) => {
            if (i % 2) return null;
            // 点是逆时针排的；箭头朝出牌方向，亮起的先后也顺着方向走
            const [ax, ay] = SCENE[kind].dots[(i + n - 1) % n]!, [bx, by] = SCENE[kind].dots[(i + 1) % n]!;
            const cw = (Math.atan2((ay - by) / SCENE[kind].aspect, ax - bx) * 180) / Math.PI;
            const order = dir === 1 ? (n - i) % n : i;
            return <i key={i} style={{ left: x + "%", top: y + "%", rotate: (dir === 1 ? cw : cw + 180) + "deg", animationDelay: (order / n) * 2.4 - 2.4 + "s" }} />;
          })}
        </div>
      )}
      {children}
    </div>
  );
}

const CYCLE: Color[] = ["r", "y", "g", "b"];
/** 进房、房间、结算页的背景：同一张桌子，灯光慢慢轮换四种颜色 */
export function Backdrop({ color }: { color?: Color }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (color || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => x + 1), 4200);
    return () => clearInterval(t);
  }, [color]);
  const [wide, setWide] = useState(innerWidth > innerHeight);
  useEffect(() => {
    const f = () => setWide(innerWidth > innerHeight);
    addEventListener("resize", f);
    return () => removeEventListener("resize", f);
  }, []);
  return <div className="un-backdrop"><Scene kind={wide ? "w" : "p"} color={color ?? CYCLE[i % 4]!} /></div>;
}
