import type { ArthurAction, ArthurView, Mode } from "./types.ts";
export const ARTHUR_SETTINGS = [
  "percival",
  "morgana",
  "mordred",
  "oberon",
  "lady",
  "hunter",
  "alternateFour",
] as const;
export interface ArthurSettings {
  count: number;
  percival?: boolean;
  morgana?: boolean;
  mordred?: boolean;
  oberon?: boolean;
  lady?: boolean;
  hunter?: boolean;
  alternateFour?: boolean;
}
export const events = (mode: Mode) => ({
  create: mode + ":create",
  claim: mode + ":claim",
  join: mode + ":join",
  update: mode + ":update",
  action: mode + ":action",
});
export type RoomAction =
  | ArthurAction
  | {
      type: "SET_SETTINGS";
      count?: number;
      percival?: boolean;
      morgana?: boolean;
      mordred?: boolean;
      oberon?: boolean;
      lady?: boolean;
      hunter?: boolean;
      alternateFour?: boolean;
    }
  | { type: "START" | "READY" | "LEAVE" | "REMATCH" }
  | { type: "KICK"; target: number };
export interface ArthurSnapshot {
  code: string;
  version: number;
  mySeat: number | null;
  hostId: string | null;
  settings: ArthurSettings;
  players: {
    id: string;
    name: string;
    seat: number;
    ready: boolean;
    connected: boolean;
  }[];
  view: ArthurView | null;
  nextSeq?: number;
  serverNow: number;
  deadline: number | null;
}
export interface RoomAck {
  ok: boolean;
  error?: string;
  changed?: boolean;
  code?: string;
  token?: string;
  playerId?: string;
  snapshot?: ArthurSnapshot;
}
