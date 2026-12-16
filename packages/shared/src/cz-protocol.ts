export const CZ_MIN = 5, CZ_MAX = 6, CZ_ROUNDS = 5;
export const CZ_EMOTES = ["👏", "🤔", "👍", "😄"] as const;
export const CZ_EVENTS = {
  create:"cz:create", join:"cz:join", claim:"cz:claim", lobby:"cz:lobby",
  command:"cz:command", update:"cz:update", emote:"cz:emote", emoted:"cz:emoted",
} as const;
export type CzPair = [string,string];
export type CzPhase = "CLUES" | "GUESS" | "ROUND_END" | "FINISHED";
export type CzGuess = { letters: string[]; center: string | null };
export type CzCommand = { round: number; match:number } & (
  { type:"CLUES"; clues:CzPair } | { type:"GUESS"; guess:CzGuess } | { type:"CONTINUE" }
);
export type CzLobby = { type:"START" } | { type:"KICK"; playerId: string };
export type CzResult = {
  center: string; letters: string[]; guesses: Array<CzGuess|null>; gained: number[];
  matches: Array<{from:number; to:number; letter:string}>; centerHits: number[];
};
/** One settled round: points gained, letters this seat guessed right, times this seat's letter was guessed, center hit. */
export type CzRoundLog = { gained:number[]; made:number[]; given:number[]; center:boolean[] };
export interface CzSnapshot {
  code:string; version:number; match:number; mySeat:string|null;
  players: Array<{playerId:string; name:string; host:boolean}>;
  stage:"lobby"|"game"; serverNow:number;
  view: null | { phase:CzPhase; round:number; deadline:number|null; mine:string|null;
    locked:boolean[]; clues:Array<CzPair|null>|null;
    mineClues:CzPair|null; totals:number[]; result:CzResult|null; log?:CzRoundLog[] };
}
export const isCzHan = (v: unknown): v is string => typeof v === "string" && /^\p{Unified_Ideograph}$/u.test(v);
