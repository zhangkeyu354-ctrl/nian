import type { View, Move } from "./engine.ts";
export const MZ_EVENTS = {
  create: "mz:create",
  join: "mz:join",
  claim: "mz:claim",
  act: "mz:act",
  update: "mz:update",
  ping: "mz:ping",
  pong: "mz:pong",
} as const;
export const choices = {
  edition: ["base", "pop", "mixed", "incognito"],
  holding: [1, 2, 3],
  color: ["all", "black", "white"],
  any: [true, false],
  series: [true, false],
  nameMode: ["fixed", "optionalRename", "mustRename"],
  speech: [false, true],
  limit: [true, false],
} as const;
export type Settings = {
  -readonly [K in keyof typeof choices]: (typeof choices)[K][number];
};
export const DEFAULT: Settings = {
  edition: "base",
  holding: 1,
  color: "all",
  any: false,
  series: false,
  nameMode: "fixed",
  speech: false,
  limit: true,
};
export function settings(raw: Partial<Settings>, n: number): Settings {
  const out = { ...DEFAULT };
  for (const key of Object.keys(choices) as (keyof Settings)[]) {
    const v = raw[key] ?? DEFAULT[key];
    if (!(choices[key] as readonly unknown[]).includes(v))
      throw Error("玩法选项无效");
    Object.assign(out, { [key]: v });
  }
  if (n === 2) out.holding = 2;
  if (out.edition === "base") out.any = false;
  if (out.edition === "incognito") out.any = true;
  else out.nameMode = "fixed";
  return out;
}
export type MzAction =
  | Move
  | { type: "START" | "LOBBY" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<Settings> }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export type MzSnapshot = {
  code: string;
  version: number;
  mySeat: string | null;
  match: number;
  settings: Settings;
  players: {
    id: string;
    name: string;
    bot?: boolean;
    online: boolean;
    host: boolean;
    auto: boolean;
  }[];
  view: View | null;
  left: number | null;
  waiting: boolean;
  problem: string;
};
