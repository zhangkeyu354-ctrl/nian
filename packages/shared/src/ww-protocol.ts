import type { WWCommand, WWView } from "../../wits-wagers/src/index.ts";
export const WW_EVENTS = {
  create: "ww:create",
  join: "ww:join",
  claim: "ww:claim",
  action: "ww:action",
  update: "ww:update",
} as const;
export interface WWSettings {
  count: number;
}
type Payload<T> = T extends unknown ? Omit<T, "seat" | "seq"> : never;
export type WWAction =
  | Payload<WWCommand>
  | { type: "READY" }
  | { type: "ADD_BOT" }
  | { type: "SEEN"; ids: string[] }
  | { type: "SET_SETTINGS"; count: number }
  | { type: "START"; seed?: number }
  | { type: "SWAP_SEAT"; target: number }
  | { type: "LEAVE" }
  | { type: "KICK"; target: number }
  | { type: "REMATCH" }
  | { type: "TAKEOVER"; seat: number }
  | { type: "VOTE_KICK"; seat: number }
  | { type: "VOTE_NO" };
export interface WWAfkVote { target: number; by: number; yes: number[]; need: number; expiresAt: number }
export interface WWSnapshot {
  code: string;
  version: number;
  mySeat: number | null;
  hostId: string | null;
  settings: WWSettings;
  players: { id: string; name: string; seat: number; ready: boolean; bot?: boolean; connected: boolean }[];
  view: WWView | null;
  nextSeq?: number;
  serverNow: number;
  deadline: number | null;
  vote?: WWAfkVote | null;
  kicked?: boolean;
}
export interface WWAck {
  ok: boolean;
  error?: string;
  changed?: boolean;
  snapshot?: WWSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
