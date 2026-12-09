import type { TWCommand, TWView } from "../../twins/src/index.ts";
export const TW_EVENTS = { create: "tw:create", join: "tw:join", claim: "tw:claim", action: "tw:action", update: "tw:update" } as const;
export interface TWSettings { count: number }
type Payload<T> = T extends unknown ? Omit<T, "seat" | "seq"> : never;
export type TWAction =
  | Payload<TWCommand>
  | { type: "READY" }
  | { type: "ADD_BOT" }
  | { type: "SEEN"; ids: string[] }
  | { type: "IMAGES_READY" }
  | { type: "SET_SETTINGS"; count: number }
  | { type: "START"; seed?: number }
  | { type: "SWAP_SEAT"; target: number }
  | { type: "LEAVE" }
  | { type: "KICK"; target: number }
  | { type: "REMATCH" };
export interface TWSnapshot {
  code: string; version: number; mySeat: number | null; hostId: string | null; settings: TWSettings;
  players: { id: string; name: string; seat: number; ready: boolean; bot?: boolean; connected: boolean }[];
  view: TWView | null; nextSeq?: number; serverNow: number; deadline: number | null; waitingImages?: boolean;
}
export interface TWAck { ok: boolean; error?: string; changed?: boolean; snapshot?: TWSnapshot; code?: string; token?: string; playerId?: string }
