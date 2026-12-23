import React, { useEffect, useRef, useState } from "react";
export const ART = "/assets/xiabaiwang-v4/";
/** 两张录音室原图，以及灯牌、台灯、音量表、推子灯在图里的位置（占图宽高的百分比） */
const WIDE = { w: 1672, h: 941, sign: [62.6, 6.7, 14.9, 11.1], bulb: [18.3, 18], vu: [[79.9, 60.9, 3, 3.6], [83.9, 60.9, 3, 3.6]], leds: [[73.7, 86.3], [76.1, 89.2], [85.2, 84], [90.4, 83.4], [94.9, 81.9], [98.9, 79.8]] };
const TALL = { w: 900, h: 1599, sign: [63.4, 8.4, 21.6, 7.1], bulb: [21.3, 17.5], vu: [[79.6, 57, 4, 1.9], [84.6, 57, 4, 1.9]], leds: [[66, 84.8], [71, 87.3], [79.5, 85.8], [86, 83], [92, 81.6]] };
const box = ([x, y, w, h]: number[]) => ({ left: x + "%", top: y + "%", width: w + "%", height: h + "%" });
export type Air = "off" | "quiet" | "live" | "reveal";
export const airText: Record<Air, string> = { off: "待开播", quiet: "请闭眼", live: "直播中", reveal: "揭晓中" };
/** 录音室：原图铺满，灯牌、台灯、音量表和调音台跟着节目亮。 */
export function StudioScene({ air }: { air: Air }) {
  const ref = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current!, o = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    o.observe(el); return () => o.disconnect();
  }, []);
  const tall = size.h > size.w, art = tall ? TALL : WIDE, k = Math.max(size.w / art.w, size.h / art.h) || 0;
  const w = art.w * k, h = art.h * k, sharp = Math.max(size.w, size.h / 1.8) * Math.min(2, devicePixelRatio || 1) > 700;
  return (
    <div className="xb-scene" aria-hidden="true" ref={ref} data-air={air}>
      {k > 0 && (
        <div className="xb-set" style={{ width: w, height: h, left: (size.w - w) * (tall ? 0.62 : 0.5), top: (size.h - h) * 0.4 }}>
          <img src={`${ART}studio${tall ? "-portrait" : ""}-${sharp ? "high" : "low"}.webp`} alt="" decoding="async" fetchPriority="high" />
          <div className="xb-lampglow" style={{ left: art.bulb[0] + "%", top: art.bulb[1] + "%" }} />
          <div className="xb-sign" style={{ ...box(art.sign), fontSize: (art.sign[3] / 100) * h * 0.5 }}><span>{airText[air]}</span></div>
          {art.vu.map((v, i) => <div className="xb-vu" key={i} style={box(v)}><i style={{ animationDelay: `${i * -0.37}s` }} /></div>)}
          {art.leds.map(([x, y], i) => <i className="xb-led" key={i} style={{ left: x + "%", top: y + "%", animationDelay: `${i * -0.29}s` }} />)}
        </div>
      )}
    </div>
  );
}
