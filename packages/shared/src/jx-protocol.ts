import type { JXCommand, JXTopicMode, JXView } from "../../jinxo/src/index.ts";
export const JX_EVENTS = {
  create: "jx:create",
  join: "jx:join",
  claim: "jx:claim",
  action: "jx:action",
  update: "jx:update",
} as const;
export interface JXSettings {
  count: number;
  /** 题目：标准、混合、进阶；旧房间没有这项，按标准 */
  topics?: JXTopicMode;
  topicBallot?: boolean;
}
type Payload<T> = T extends unknown ? Omit<T, "seat" | "seq"> : never;
export type JXAction =
  | Payload<JXCommand>
  | { type: "READY" }
  | { type: "SEEN"; ids: string[] }
  | { type: "SET_SETTINGS"; count: number; topics?: JXTopicMode; topicBallot?: boolean }
  | { type: "START"; seed?: number }
  | { type: "SWAP_SEAT"; target: number }
  | { type: "LEAVE" }
  | { type: "KICK"; target: number }
  | { type: "REMATCH" };
export interface JXSnapshot {
  code: string;
  version: number;
  mySeat: number | null;
  hostId: string | null;
  settings: JXSettings;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean }[];
  view: JXView | null;
  nextSeq?: number;
  serverNow: number;
  deadline: number | null;
}
export interface JXAck {
  ok: boolean;
  error?: string;
  changed?: boolean;
  snapshot?: JXSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
