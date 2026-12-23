import type { CSNightAssist } from "../../../../packages/shared/src/cs-protocol.ts";
import type { TokenRoomAck } from "../TokenRoomLifecycle.tsx";
import tiles from "../../../../data/crime-scene/tiles.json" with { type: "json" };

export type Role = "forensic" | "investigator" | "killer" | "accomplice" | "witness";
export type Kind = "clue" | "means";
export type Pair = { owner: number; clue: string; means: string };
export type Draft = { owner: number | null; clue: string; means: string };
export type PlayerCards = { seat: number; clues: string[]; means: string[]; excludedClues: string[] };
export type LogEntry = { type: string; at: number; detail: string; seat?: number; guess?: Pair };
export type Board = { phase: string; round: number; tiles: string[]; markers: Record<string, number>; replaced: boolean; speaker: number; speechStartedAt: number | null; speechDurationMs: number };
export type View = {
  phase: string; myRole: Role; forensicSeat: number; players: PlayerCards[];
  answer?: Pair; roles?: Role[]; evilPartnerSeat?: number; witnessCandidates?: number[];
  nightDeadline?: number; locationOptions?: string[]; badges: boolean[]; bonusAttempts: number; bonusSeat?: number | null; winner: "good" | "evil" | null;
  event?: { id: string; drawn?: string[]; exclusionNext?: number | null };
  resultReason?: "all_good_badges" | "three_rounds" | "countdown" | null;
  pendingDraw?: string; board: Board | null;
  hunt?: { deadline: number; suggestions: Record<number, number>; candidates: number[] };
  log: LogEntry[];
  records?: { round: number; tiles: string[]; markers: Record<string, number>; at: number }[];
};
export type Snapshot = {
  nightAssist?: CSNightAssist; now?: number;
  code: string; stage: "lobby" | "game"; mySeat: number; hostSeat: number;
  players: { seat: number; name: string; connected: boolean }[];
  cardsPerKind: 3 | 4 | 5; eventsEnabled: boolean; mode: "local" | "online"; forensicSeat?: number;
  chat: { seat: number; text: string; at: number }[]; paused: boolean; version: number; view: View | null;
};
export type Ack = TokenRoomAck & { ok: boolean; error?: string; code?: string; token?: string; snapshot?: Snapshot; privateMessage?: string };

export type Tile = { id: string; kind: string; title: string; options?: string[] };
export const TILE = new Map((tiles as Tile[]).map((t) => [t.id, t]));
export const ROLE: Record<Role, string> = { forensic: "鉴证专家", investigator: "调查员", killer: "凶手", accomplice: "帮凶", witness: "目击者" };
export const isEvil = (r?: Role) => r === "killer" || r === "accomplice";
export const KIND: Record<Kind, string> = { clue: "线索", means: "手段" };
export const isWrong = (e: LogEntry) => !!e.guess && e.detail === "错！";
