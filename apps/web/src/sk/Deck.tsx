/** 骷髅王的幽灵船：天和海一层、甲板一层，错开慢慢摇；灯火单独一层，跟着演出明暗。图由 scripts/sk-deck 渲染。 */
import { memo, useEffect, useState } from "react";

const DIR = "/assets/skullking/deck/";
const url = (n: string) => `url(${DIR}${n}.webp)`;
/** 底图尺寸和海平线高度（渲染脚本打印的 HORIZON），天空图的海平线在 41.4% */
const PLATE = { p: { w: 900, h: 1950, hor: 0.1546 }, w: { w: 1920, h: 1200, hor: 0.0941 } } as const;
const SKY = { w: 2000, h: 1300, hor: 0.414 };

export const Deck = memo(function Deck({ w, h, dawn }: { w: number; h: number; dawn: boolean }) {
  const k = w / h > 0.82 ? "w" : "p", p = PLATE[k];
  const [day, setDay] = useState(dawn);
  useEffect(() => { if (dawn) setDay(true); }, [dawn]);
  if (!w || !h) return null;
  const z = Math.max(w / p.w, h / p.h) * 1.02, dw = p.w * z, dh = p.h * z;
  const top = Math.min(-h * 0.01, Math.max(h - dh + h * 0.01, h * 0.13 - p.hor * dh)), hor = top + p.hor * dh;
  const sh = Math.max((hor + 30) / SKY.hor, (h * (k === "p" ? 0.52 : 0.46) - hor) / (1 - SKY.hor), (w * 1.12 * SKY.h) / SKY.w), sw = (sh * SKY.w) / SKY.h;
  const deck = { left: (w - dw) / 2, top, width: dw, height: dh };
  return (
    <div className={"skt-deck" + (dawn ? " dawn" : "")} aria-hidden="true">
      <div className="skt-sky" style={{ left: (w - sw) / 2, top: hor - sh * SKY.hor, width: sw, height: sh, transformOrigin: `50% ${SKY.hor * 100}%` }}>
        <i style={{ backgroundImage: url("sky-n") }} />{day && <i className="d" style={{ backgroundImage: url("sky-d") }} />}
      </div>
      <div className="skt-flash" />
      <div className="skt-planks" style={deck}>
        <i style={{ backgroundImage: url(`deck-${k}-n`) }} />{day && <i className="d" style={{ backgroundImage: url(`deck-${k}-d`) }} />}
        <i className="glow" style={{ backgroundImage: url(`glow-${k}`) }} />
      </div>
      <div className="skt-shade" />
    </div>
  );
});

/** 每个座位一面自己的旗：颜色加图案，桌上的牌也挂同一面旗，一眼看出是谁出的 */
export const FLAG = ["#c8372d", "#2a7fb8", "#d99a1f", "#3c8f4e", "#8a4fb0", "#d2662a", "#23898c", "#b83c78", "#5d6b78"];
const S = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const MARK = [
  <><path d="M12 3.5c-4.6 0-7.5 3-7.5 7 0 2.6 1.3 4.2 3 5.2v3.3h9v-3.3c1.7-1 3-2.6 3-5.2 0-4-2.900-7-7.500-7Z" fill="currentColor" /><circle cx="9" cy="11" r="1.9" fill="var(--f)" /><circle cx="15" cy="11" r="1.900" fill="var(--f)" /><path d="M10.500 16v3M13.500 16v3" stroke="var(--f)" strokeWidth="1.300" /></>,
  <g {...S}><circle cx="12" cy="5" r="2.200" /><path d="M12 7.200V21M7 10.500h10M4 14c.5 4.500 4 7 8 7s7.500-2.500 8-7" /></g>,
  <g {...S}><path d="M5 4l13 14M19 4 6 18M4 15l5 5M20 15l-5 5" /></g>,
  <g {...S}><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="1.500" /><path d="M12 2.500v19M2.500 12h19M5.300 5.300l13.400 13.400M18.700 5.300 5.300 18.700" /></g>,
  <g {...S}><path d="M12 3v8.500a4.500 4.500 0 1 1-6.500 4M9 3h6" /></g>,
  <path d="M3 16c2-6 4-9.500 9-9.500s7 3.500 9 9.500c-6-2.600-12-2.600-18 0Zm3 2.500c4-1.300 8-1.300 12 0" fill="currentColor" stroke="currentColor" strokeWidth="1.500" />,
  <g {...S}><path d="M4 14.500 17 7l2.500 4.400-13 7.500ZM8 12.200l2.500 4.400" /><path d="M10 18l-1.500 3.500M12.500 16.500l3 5" /></g>,
  <path d="M12 2.500l2.700 6.300 6.800.6-5.200 4.500 1.600 6.700L12 17l-5.900 3.600 1.600-6.700L2.500 9.400l6.800-.6Z" fill="currentColor" />,
];
export function Flag({ seat, ghost }: { seat: number; ghost?: boolean }) {
  return (
    <span className="skt-flag" style={{ ["--f" as string]: ghost ? FLAG[8] : FLAG[seat % 8] }}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{MARK[ghost ? 0 : seat % 8]}</svg>
    </span>
  );
}
