import { useCallback, useRef, useState } from "react";
import { haptic } from "./haptic.ts";
import { rejectFeedback } from "./toast.tsx";

export interface SubmitResult {
  ok?: boolean;
  error?: string;
}

/**
 * 防连点提交锁：
 * - 点击后立即进入 busy（按钮可显示「提交中…」并禁用）
 * - 自动触发轻震动 haptic("tap")
 * - 服务器返回 { ok: false, error } 或抛出异常时，自动弹出 toast + haptic("error") + 目标元素抖动
 */
export function useSubmitLock() {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const lockRef = useRef(false);

  const run = useCallback(
    async <T extends SubmitResult | boolean | void>(
      key: string,
      task: () => Promise<T> | T,
      opts?: {
        el?: HTMLElement | null;
        errorText?: string;
        successHaptic?: boolean;
      },
    ): Promise<T | undefined> => {
      if (lockRef.current) return undefined;
      lockRef.current = true;
      setBusyKey(key);
      haptic("tap");
      try {
        const res = await task();
        if (res && typeof res === "object" && "ok" in res && res.ok === false) {
          rejectFeedback(res.error || opts?.errorText || "操作被拒绝", opts?.el);
        } else if (res === false) {
          rejectFeedback(opts?.errorText || "操作被拒绝", opts?.el);
        } else if (opts?.successHaptic) {
          haptic("success");
        }
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : opts?.errorText || "网络开小差，请重试";
        rejectFeedback(msg, opts?.el);
        return undefined;
      } finally {
        lockRef.current = false;
        setBusyKey(null);
      }
    },
    [],
  );

  return {
    busy: busyKey !== null,
    busyKey,
    isBusy: (key: string) => busyKey === key,
    run,
  };
}
