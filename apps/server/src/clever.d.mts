import type { Server } from "socket.io";
import type { PartyGameSeat } from "./party.ts";

export interface CleverRoom {
  code: string;
  id: number;
  n: number;
  rev: number;
  party?: boolean;
  hostId?: string;
  players: { id: string; name: string; token: string }[];
  state: { phase: string; who: number; n: number; round: number } | null;
}
export interface CleverStore {
  rooms: Map<string, CleverRoom>;
  createParty(names: string[], hostIndex?: number, id?: number): { code: string; seats: { token: string; playerId: string }[] };
  joinParty(code: string, name: string): { token: string; playerId: string } | null;
  setPartyHost(code: string, id: string | null): void;
  leaveParty(seat: PartyGameSeat): { commit(): void; rollback(): void } | undefined;
}
export function cleverResult(room: CleverRoom | undefined): { ranking: number[]; points: number[] } | null;
export function autoStep(state: unknown): void;
/** owned：这个房号是否正被某个房间使用（空闲清理时跳过） */
export function attachClever(io: Server, dir: string, maxRooms: number, idleMs: number, owned?: (code: string) => boolean): CleverStore;
