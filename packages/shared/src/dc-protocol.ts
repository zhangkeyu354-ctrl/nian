import type { DCCommand, DCView, Team } from "../../decrypto/src/index.ts";
export const DC_EVENTS = { create: "dc:create", join: "dc:join", claim: "dc:claim", action: "dc:action", update: "dc:update" } as const;
export interface DCSettings { count: number; hard?: boolean; mix?: boolean }
type Payload<T> = T extends unknown ? Omit<T, "seat" | "seq"> : never;
export type DCAction =
  | Payload<DCCommand>
  | { type: "READY" }
  | { type: "SEEN"; ids: string[] }
  | { type: "SET_SETTINGS"; count?: number; hard?: boolean; mix?: boolean }
  | { type: "TEAM"; team: Team }
  | { type: "SHUFFLE_TEAMS" }
  | { type: "START"; seed?: number }
  | { type: "LEAVE" }
  | { type: "KICK"; target: number }
  | { type: "REMATCH" };
export interface DCSnapshot {
  code: string; version: number; mySeat: number | null; hostId: string | null; settings: DCSettings;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; team: Team }[];
  view: DCView | null; nextSeq?: number; serverNow: number; deadline: number | null;
}
export interface DCAck { ok: boolean; error?: string; changed?: boolean; snapshot?: DCSnapshot; code?: string; token?: string; playerId?: string }
