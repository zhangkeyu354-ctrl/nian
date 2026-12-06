import { useEffect, useRef, useState } from "react";
import type React from "react";
import { haptic } from "./haptic.ts";
import { playSoftTurnSound } from "../game-sound.ts";

const TURN_PREFIX = "● 轮到你了";
let savedTitle: string | null = null;
let titleActive = false;

function setTabTurnTitle(active: boolean) {
  if (typeof document === "undefined") return;
  if (active) {
    if (!titleActive) {
      savedTitle = document.title.replace(/^● 轮到你了\s*[·\-]\s*/, "");
      titleActive = true;
    }
    const base = savedTitle || document.title;
    document.title = base ? `${TURN_PREFIX} · ${base}` : TURN_PREFIX;
  } else if (titleActive) {
    if (savedTitle !== null) document.title = savedTitle;
    titleActive = false;
    savedTitle = null;
  }
}

export function flashTurnBanner(el: HTMLElement | null | undefined): void {
  if (!el) return;
  el.classList.remove("feel-turn-flash");
  void el.offsetWidth;
  el.classList.add("feel-turn-flash");
  window.setTimeout(() => {
    el.classList.remove("feel-turn-flash");
  }, 280);
}

export function triggerTurnAlert(
  bannerEl?: HTMLElement | null,
  opts?: { sound?: boolean },
): void {
  haptic("turn");
  if (opts?.sound !== false) playSoftTurnSound();
  if (bannerEl) flashTurnBanner(bannerEl);
  if (typeof document !== "undefined" && document.hidden) {
    setTabTurnTitle(true);
  }
}

/**
 * 轮到你提醒：
 * - 当 isMyTurn 从 false 变为 true 时：顶部提示条闪一下（200ms 主色描边）+ haptic("turn") + 轻提示音
 * - 页面不在前台（document.hidden）时标签页标题改为「● 轮到你了」，回到前台或回合结束自动恢复
 */
export function useTurnAlert(
  isMyTurn: boolean,
  opts?: {
    bannerRef?: React.RefObject<HTMLElement | null>;
    sound?: boolean;
  },
): { turnFlash: boolean } {
  const prev = useRef(false);
  const [turnFlash, setTurnFlash] = useState(false);

  useEffect(() => {
    let flashTimer: ReturnType<typeof setTimeout> | null = null;
    if (isMyTurn && !prev.current) {
      triggerTurnAlert(opts?.bannerRef?.current, { sound: opts?.sound });
      setTurnFlash(true);
      flashTimer = setTimeout(() => setTurnFlash(false), 260);
    }
    prev.current = isMyTurn;
    if (!isMyTurn) {
      setTabTurnTitle(false);
    } else if (typeof document !== "undefined" && document.hidden) {
      setTabTurnTitle(true);
    }
    return () => {
      if (flashTimer) clearTimeout(flashTimer);
    };
  }, [isMyTurn, opts?.bannerRef, opts?.sound]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => {
      if (document.hidden) {
        if (prev.current) setTabTurnTitle(true);
      } else {
        setTabTurnTitle(false);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      setTabTurnTitle(false);
    };
  }, []);

  return { turnFlash };
}
