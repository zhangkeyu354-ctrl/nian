import type { SCCommand, SCView } from "../../so-clover/src/index.ts";
export const SC_EVENTS = {
  create: "sc:create",
  join: "sc:join",
  claim: "sc:claim",
  action: "sc:action",
  update: "sc:update",
} as const;
type Payload<T> = T extends unknown ? Omit<T, "seat" | "seq"> : never;
export type SCAction =
  | Payload<SCCommand>
  | { type: "READY_LOBBY" }
  | { type: "SET_SETTINGS"; count?: number; distractors?: 1 | 2 }
  | { type: "START"; seed?: number }
  | { type: "LEAVE" }
  | { type: "KICK"; target: number }
  | { type: "SKIP"; target: number }
  | { type: "REMATCH" };
export interface SCSnapshot {
  code: string;
  version: number;
  mySeat: number | null;
  hostId: string | null;
  settings: { count: number; distractors: 1 | 2 };
  players: {
    id: string;
    name: string;
    seat: number;
    ready: boolean;
    connected: boolean;
    disconnectedAt: number | null;
  }[];
  view: SCView | null;
  nextSeq?: number;
  serverNow: number;
  deadline: number | null;
  best: number;
}
export interface SCAck {
  ok: boolean;
  error?: string;
  changed?: boolean;
  snapshot?: SCSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
