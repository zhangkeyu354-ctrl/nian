import { forwardRef, useImperativeHandle, useRef } from "react";
import { A } from "./Face.tsx";
import { calm, wave } from "./fly.ts";

export type BellHandle = { /** soft：铃锁着，只轻轻点一下 */ hit: (soft?: boolean) => void };
/** 铃本身。按下的动画直接做在元素上，不等画面重算 */
export const Bell = forwardRef<BellHandle, { size: number; air?: React.RefObject<HTMLElement | null>; at?: { x: number; y: number } }>(function Bell({ size, air, at }, ref) {
  const box = useRef<HTMLSpanElement>(null), knob = useRef<HTMLImageElement>(null), place = useRef(at); place.current = at;
  useImperativeHandle(ref, () => ({ hit(soft) {
    try {
      const k = soft ? .4 : 1; knob.current?.animate([{ transform: "none" }, { transform: `translateY(${3.6 * k}%)`, offset: .25 }, { transform: "none" }], { duration: 170 });
      if (soft || calm()) return; box.current?.animate([{ transform: "none" }, { transform: "scale(1.035,.955)", offset: .25 }, { transform: "scale(.99,1.015)", offset: .6 }, { transform: "none" }], { duration: 200, easing: "ease-out" });
      if (air?.current && place.current) wave(air.current, { x: place.current.x, y: place.current.y - size * .05 }, size * .8);
    } catch { /* 动画坏了不影响按铃 */ }
  } }), [size, air]);
  return <span className="hg-bell" ref={box} style={{ width: size, height: size }}><img src={A + "bell-body.webp"} alt="" draggable={false}/><img src={A + "bell-button.webp"} alt="" draggable={false} ref={knob}/></span>;
});
