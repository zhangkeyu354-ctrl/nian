import type { HWCommand, HWView, HWMode, HWVariant } from "../../hua-wu-yu/src/index.ts";
export const HW_EVENTS = {
  create: "hw:create",
  join: "hw:join",
  claim: "hw:claim",
  action: "hw:action",
  update: "hw:update",
} as const;
export interface HWSettings {
  count: number;
  mode: HWMode;
  /** 终局分数：20 / 30 / 40 */
  target: number;
  /** 玩法：经典 / 双票 / 派对 / 组队（旧存档没有这一项，当作经典） */
  variant?: HWVariant;
}
type Payload<T> = T extends unknown ? Omit<T, "seat" | "seq"> : never;
export type HWAction =
  | Payload<HWCommand>
  | { type: "READY" }
  | { type: "SEEN"; ids: string[] }
  | { type: "SET_SETTINGS"; count: number; mode: HWMode; target: number; variant?: HWVariant }
  | { type: "START"; seed?: number }
  | { type: "SWAP_SEAT"; target: number }
  | { type: "LEAVE" }
  | { type: "KICK"; target: number }
  | { type: "REMATCH" };
export interface HWSnapshot {
  code: string;
  version: number;
  mySeat: number | null;
  hostId: string | null;
  settings: HWSettings;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean }[];
  view: HWView | null;
  nextSeq?: number;
  serverNow: number;
  deadline: number | null;
}
export interface HWAck {
  ok: boolean;
  error?: string;
  changed?: boolean;
  snapshot?: HWSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
