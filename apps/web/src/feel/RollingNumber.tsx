import React, { useEffect, useRef, useState } from "react";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (document.documentElement.dataset.motion === "off") return true;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export interface RollingNumberProps {
  value: number;
  /** 滚动时长（毫秒），默认 480ms（范围 400–600ms） */
  duration?: number;
  className?: string;
  format?: (n: number) => string;
  prefix?: string;
  suffix?: string;
}

/** 分数/筹码数字滚动：400–600ms 从旧值滚到新值，加分短暂变绿放大，扣分变红，tabular-nums。 */
export function RollingNumber({
  value,
  duration = 480,
  className = "",
  format,
  prefix = "",
  suffix = "",
}: RollingNumberProps) {
  const [display, setDisplay] = useState(value);
  const [deltaDir, setDeltaDir] = useState<"up" | "down" | null>(null);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    if (from === to) return;
    prevRef.current = to;
    const dir = to > from ? "up" : "down";
    setDeltaDir(dir);

    const clearDirTimer = setTimeout(() => setDeltaDir(null), Math.max(520, duration + 80));

    if (prefersReducedMotion()) {
      setDisplay(to);
      return () => clearTimeout(clearDirTimer);
    }

    let raf = 0;
    const start = performance.now();
    const isInt = Number.isInteger(from) && Number.isInteger(to);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (to - from) * eased;
      setDisplay(isInt ? Math.round(next) : Math.round(next * 10) / 10);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(to);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(clearDirTimer);
    };
  }, [value, duration]);

  const text = format ? format(display) : String(display);
  const dirClass = deltaDir === "up" ? " feel-num-up" : deltaDir === "down" ? " feel-num-down" : "";
  return (
    <span className={`feel-num${dirClass}${className ? ` ${className}` : ""}`}>
      {prefix}
      {text}
      {suffix}
    </span>
  );
}
