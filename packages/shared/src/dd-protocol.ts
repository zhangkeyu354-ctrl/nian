import type { DDView, Drawing, WordPack } from "../../doodle-dash/src/index.ts";
export const DD_EVENTS = {
  create: "dd:create",
  join: "dd:join",
  claim: "dd:claim",
  action: "dd:action",
  update: "dd:update",
  emote: "dd:emote",
  emoted: "dd:emoted",
} as const;
export type DDAction =
  | { type: "PICK"; number: number }
  | { type: "SAVE"; drawing: Drawing }
  | { type: "FINISH"; drawing?: Drawing }
  | { type: "ROLL" }
  | { type: "GUESS"; text: string }
  | { type: "JUDGE"; accept: boolean }
  | { type: "REPORT"; artist: number }
  | { type: "REPORT_VOTE"; accept: boolean }
  | { type: "NEXT" }
  | { type: "SWAP" }
  | { type: "SEEN"; ids: string[] }
  | { type: "SET_SETTINGS"; count?: number; family?: boolean; wordPack?: WordPack }
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; seat: number }
  | { type: "READY" }
  | { type: "START"; seed?: number }
  | { type: "LEAVE" }
  | { type: "KICK"; seat: number }
  | { type: "REMATCH" };
export interface DDSnapshot {
  code: string;
  version: number;
  mySeat: string | null;
  hostId: string | null;
  count: number;
  family: boolean;
  wordPack?: WordPack;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; bot?: boolean }[];
  view: DDView | null;
  serverNow: number;
  nextSeq?: number;
}
export interface DDAck {
  ok: boolean;
  pending?: boolean;
  replaced?: boolean;
  error?: string;
  consumed?: boolean;
  snapshot?: DDSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
export const DD_EMOTES = ["👍", "😂", "😱", "🤔", "👏", "🙈"] as const;
