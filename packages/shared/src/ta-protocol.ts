export const TA_EVENTS = { create: "ta:create", join: "ta:join", claim: "ta:claim", lobby: "ta:lobby", command: "ta:command", afk: "ta:afk", update: "ta:update", sceneDone: "ta:scene-done" } as const;
export interface TAAfkVote { target: string; by: string; yes: string[]; need: number; expiresAt: number }
export type TAAfkAction = { type: "TAKEOVER"; target: string } | { type: "VOTE_KICK"; target: string } | { type: "VOTE_NO" };
export interface TARoomSnapshot { code: string; stage: "lobby" | "game"; hostId: string | null; mySeat: string | null; mode: "basic" | "advanced"; round: number; version: number; sceneGate?: { version: number; ready: number; total: number }; players: { playerId: string; name: string; connected: boolean; host: boolean; bot?: boolean }[]; seats: string[]; view: any; vote?: TAAfkVote | null; kicked?: boolean }
export type TALobbyAction = { type: "SET_MODE"; mode: "basic" | "advanced" } | { type: "KICK"; playerId: string } | { type: "START" } | { type: "ADD_BOT" };
export type TAClientCommand = { t: string; [k: string]: unknown };
