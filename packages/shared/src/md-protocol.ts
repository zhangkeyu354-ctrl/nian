import type { MDCommand, MDView, MDMode } from "../../miao-dian/src/index.ts";
export const MD_EVENTS = {
  create: "md:create",
  join: "md:join",
  claim: "md:claim",
  action: "md:action",
  update: "md:update",
} as const;
export interface MDSettings {
  count: number;
  mode: MDMode;
}
type Payload<T> = T extends unknown ? Omit<T, "seat" | "seq"> : never;
export type MDAction =
  | Payload<MDCommand>
  | { type: "READY" }
  | { type: "SEEN"; ids: string[] }
  | { type: "SET_SETTINGS"; count: number; mode: MDMode }
  | { type: "START"; seed?: number }
  | { type: "SWAP_SEAT"; target: number }
  | { type: "LEAVE" }
  | { type: "KICK"; target: number }
  | { type: "REMATCH" };
export interface MDSnapshot {
  code: string;
  version: number;
  mySeat: number | null;
  hostId: string | null;
  settings: MDSettings;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean }[];
  view: MDView | null;
  nextSeq?: number;
  serverNow: number;
  deadline: number | null;
  voteDeadline: number | null;
}
export interface MDAck {
  ok: boolean;
  error?: string;
  changed?: boolean;
  snapshot?: MDSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
