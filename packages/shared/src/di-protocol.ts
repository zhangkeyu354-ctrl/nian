import type { Book, Ink } from "../../drawing-impostor/src/ink.ts";
import type { MatchView, Rules, Verdict, Winner } from "../../drawing-impostor/src/rules.ts";
import type { awards } from "../../drawing-impostor/src/rules.ts";
export const DI = {
  list: "di:list", create: "di:create", enter: "di:enter", claim: "di:claim",
  action: "di:action", ink: "di:ink", inkBatch: "di:ink:batch", inkEvent: "di:strokes", page: "di:page",
  update: "di:update", replay: "di:replay", left: "di:left", replaced: "di:replaced",
} as const;
export type SeatSummary = { id: string; name: string; style: number; online: boolean; ready: boolean; seat: number; suppliedPrompt: boolean };
export type Chat = { id: string; name: string; text: string; at: number; channel: "lobby" | "table" | "audience" };
export type RoomSettings = Rules & { capacity: number; publicRoom: boolean };
export type RoomSnapshot = {
  code: string; version: number; me: string | null; hostId: string; seats: SeatSummary[]; settings: RoomSettings;
  view: MatchView | null; serverNow: number; chat: Chat[]; party: boolean;
  testPack: boolean; promptPacks: { name: string; size: number }[]; awards: ReturnType<typeof awards> | null;
};
export type EnterReply = { snapshot: RoomSnapshot; book: Book; token?: string; pending?: boolean; replaced?: boolean };
export type PlayerAction =
  { type: "SETTINGS"; settings: Partial<RoomSettings> } |
  { type: "READY"; ready: boolean } |
  { type: "PROFILE"; name: string; style: number } |
  { type: "KICK"; seat: string } |
  { type: "PROMPT"; text: string } |
  { type: "START" } |
  { type: "ACK_PHASE" } |
  { type: "SELECT"; target: string | null; lock: boolean } |
  { type: "CHAT"; text: string; channel?: Chat["channel"] } |
  { type: "REMATCH" } |
  { type: "LEAVE" };
export const DI_INK_BATCH_LIMIT = 8;
export type InkBatchReply =
  { retryAfter: number; results?: never } |
  { retryAfter?: never; results: ({ id: string; ink: Ink } | { id: string; error: string })[] };
export type InkDelivery = { code: string; match: string; round: number; seat: string; ink: Ink };
export type ReplayRound = {
  round: number; prompt: string; author: string | null; inkStartedAt: number; drawDuration: number; book: Book;
  winner: Winner | null;
  day?: Verdict; night?: Verdict;
  votes: { by: string; target: string | null; at: number }[];
  nightVotes: { by: string; target: string | null; at: number }[];
};
export type PublicInfo = { code: string; online: number; occupied: number; capacity: number; impostors: number; phase: "waiting" | "playing" | "finished" };
