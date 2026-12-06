import React, { useEffect, useRef, useState } from "react";
import { haptic } from "./haptic.ts";

let lastPressedEl: HTMLElement | null = null;
if (typeof document !== "undefined") {
  document.addEventListener(
    "pointerdown",
    (e) => {
      const target = (e.target as HTMLElement | null)?.closest?.(
        'button, [role="button"], a',
      ) as HTMLElement | null;
      if (target) lastPressedEl = target;
    },
    true,
  );
}

export type ToastKind = "info" | "success" | "error" | "warn";

interface ToastItem {
  id: number;
  text: string;
  kind: ToastKind;
  leaving: boolean;
}

let seq = 0;
let current: ToastItem | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;
let removeTimer: ReturnType<typeof setTimeout> | null = null;
const subscribers = new Set<(item: ToastItem | null) => void>();

function notify() {
  subscribers.forEach((fn) => fn(current));
}

function clearTimers() {
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
  if (removeTimer) {
    clearTimeout(removeTimer);
    removeTimer = null;
  }
}

export function dismissToast(): void {
  clearTimers();
  if (!current) return;
  current = null;
  notify();
}

/** 顶部滑下轻提示，2 秒后自动消失，同时最多 1 条。 */
export function toast(
  text: string,
  kind: ToastKind = "info",
  durationMs = 2000,
): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  clearTimers();
  const id = ++seq;
  current = { id, text: trimmed, kind, leaving: false };
  notify();
  hideTimer = setTimeout(() => {
    if (current?.id !== id) return;
    current = { ...current, leaving: true };
    notify();
    removeTimer = setTimeout(() => {
      if (current?.id !== id) return;
      current = null;
      notify();
    }, 190);
  }, Math.max(600, durationMs));
}

/** 被拒绝元素左右抖 3 次（共 300ms）+ 红色描边 */
export function shakeElement(el: HTMLElement | null | undefined): void {
  if (!el) return;
  el.classList.remove("feel-shake");
  // 强制重排以允许连续触发抖动
  void el.offsetWidth;
  el.classList.add("feel-shake");
  window.setTimeout(() => {
    el.classList.remove("feel-shake");
  }, 320);
}

/** 操作被拒绝统一反馈：轻提示 + 错误震动 + 可选元素左右抖动 */
export function rejectFeedback(
  reason: string,
  el?: HTMLElement | null,
): void {
  toast(reason, "error");
  haptic("error");
  const target = el ?? (lastPressedEl && document.contains(lastPressedEl) ? lastPressedEl : null);
  if (target) shakeElement(target);
}

/** 监听房间/接口错误，自动触发轻提示 + 错误震动 + 最近点击元素抖动 */
export function useRoomErrorToast(
  error: string | null | undefined,
  anchorRef?: React.RefObject<HTMLElement | null>,
): void {
  const prev = useRef<string | null | undefined>(null);
  useEffect(() => {
    const msg = error?.trim();
    if (msg && msg !== prev.current) {
      rejectFeedback(msg, anchorRef?.current);
    }
    prev.current = msg || null;
  }, [error, anchorRef]);
}

export function FeelToastHost(): React.ReactElement | null {
  const [item, setItem] = useState<ToastItem | null>(current);
  useEffect(() => {
    subscribers.add(setItem);
    setItem(current);
    return () => {
      subscribers.delete(setItem);
    };
  }, []);
  if (!item) return null;
  return (
    <div
      className="feel-toast-wrap"
      role="status"
      aria-live={item.kind === "error" ? "assertive" : "polite"}
      data-testid="feel-toast"
    >
      <div
        key={item.id}
        className={`feel-toast kind-${item.kind}${item.leaving ? " leaving" : ""}`}
      >
        {item.text}
      </div>
    </div>
  );
}
