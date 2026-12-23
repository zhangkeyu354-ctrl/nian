import { useEffect, useRef, useState, type ButtonHTMLAttributes } from "react";
import { rejectFeedback } from "../feel/index.ts";
import { cue } from "./sfx.ts";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 屋子原地蹦一下 */
export function hop(el: Element | null | undefined, delay = 0) {
  if (el && !still()) el.animate([{ transform: "none" }, { transform: "translateY(-9px) scale(1.04,.98)", offset: 0.4 }, { transform: "scale(1.05,.93)", offset: 0.75 }, { transform: "none" }], { duration: 340, delay, easing: "ease-out" });
}
/** 能点的屋子挨个蹦一下，告诉人该点哪儿 */
const nudge = () => document.querySelectorAll(".we-village [data-can] .we-house-art").forEach((el, i) => hop(el, i * 45));
export function deny(why: string, el?: HTMLElement | null) { cue("deny"); rejectFeedback(why, el); }

/** 牌桌上的按钮。点不了时不变成死按钮：抖一下，说清为什么；送出后先保持按下，等服务器回话 */
export function Btn({ off, houses, wait, onTap, type = "button", ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "disabled"> & { off?: string | false | null; houses?: boolean; wait?: boolean; onTap?: () => unknown }) {
  const [sending, setSending] = useState(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  return <button {...rest} type={type} aria-disabled={off ? true : undefined} data-wait={sending || wait || undefined} onClick={(e) => {
    if (off) { e.preventDefault(); deny(off, e.currentTarget); if (houses) nudge(); return; }
    if (sending || wait) { e.preventDefault(); return; }
    const r = onTap?.();
    if (r instanceof Promise) { setSending(true); void r.finally(() => { if (alive.current) setSending(false); }); }
  }} />;
}
