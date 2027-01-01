import { randomUUID } from "node:crypto";

export type SiteBroadcast = { id: string; kind: "maintenance" | "message"; title?: string; text: string; until: number };

/** Requests without a kind are from the original maintenance console. */
export function readBroadcast(body: unknown, now = Date.now()): SiteBroadcast | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("格式不对");
  const { clear, kind = "maintenance", text, title, minutes = 15 } = body as Record<string, unknown>;
  if (clear === true) return null;
  if (kind !== "maintenance" && kind !== "message") throw new Error("请选择播报类型");
  if (typeof text !== "string" || !text.trim()) throw new Error("请填写通知内容");
  const value = text.trim().replace(/\r\n?/g, "\n");
  if (value.length > 200) throw new Error("通知最多 200 字");
  if (/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(value)) throw new Error("通知中含有不可显示的字符");
  if (title !== undefined && (typeof title !== "string" || title.length > 32 || /[\u0000-\u001f\u007f]/u.test(title))) throw new Error("标题限一行，最多 32 字");
  const duration = typeof minutes === "number" ? minutes : typeof minutes === "string" && /^\d{1,3}$/.test(minutes) ? Number(minutes) : NaN;
  if (!Number.isInteger(duration) || duration < 1 || duration > 180) throw new Error("显示时间须为 1 至 180 分钟的整数");
  return { id: randomUUID(), kind, ...(kind === "message" && typeof title === "string" && title.trim() ? { title: title.trim() } : {}), text: value, until: now + duration * 60_000 };
}
