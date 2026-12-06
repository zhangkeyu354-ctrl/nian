import { useEffect, useState } from "react";

export type HapticKind = "tap" | "success" | "error" | "turn";

const KEY = "feel:haptic";
const DBD_SETTINGS_KEY = "dbd-visual-settings";

const PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 10,
  success: [15, 35, 20],
  error: [30, 40, 30],
  turn: [18, 45, 18],
};

const listeners = new Set<(on: boolean) => void>();

export function getHapticEnabled(): boolean {
  try {
    const direct = localStorage.getItem(KEY);
    if (direct === "off") return false;
    if (direct === "on") return true;
    const raw = localStorage.getItem(DBD_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { vibration?: unknown };
      if (typeof parsed.vibration === "boolean") return parsed.vibration;
    }
  } catch {
    // localStorage 不可用时默认开启
  }
  return true;
}

export function setHapticEnabled(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
    const raw = localStorage.getItem(DBD_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      parsed.vibration = on;
      localStorage.setItem(DBD_SETTINGS_KEY, JSON.stringify(parsed));
    }
  } catch {
    // 静默忽略隐私模式/存储异常
  }
  listeners.forEach((fn) => fn(on));
}

export function useHapticSetting(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState<boolean>(() => getHapticEnabled());
  useEffect(() => {
    const sync = (next: boolean) => setOn(next);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return [on, setHapticEnabled];
}

/** 轻量震动反馈。iPhone 等不支持 navigator.vibrate 的设备静默跳过。 */
export function haptic(kind: HapticKind): void {
  if (!getHapticEnabled()) return;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(PATTERNS[kind]);
    }
  } catch {
    // iPhone / 非安全上下文静默跳过
  }
}
