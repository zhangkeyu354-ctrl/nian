import type { NDCommand, NDView } from "../../naodong-scale/src/index.ts";
export const ND_EVENTS = {
  create: "nd:create",
  join: "nd:join",
  claim: "nd:claim",
  action: "nd:action",
  update: "nd:update",
} as const;
export interface NDSettings {
  count: number;
  seconds: 0 | 60 | 120;
  scale: "open" | "normal";
  expert: boolean;
  /** 点名翻牌，和专家玩法只能选一个。旧存档没有，当作关 */
  naming?: boolean;
  firstCaptain: number;
}
type Payload<T> = T extends unknown ? Omit<T, "seat" | "seq"> : never;
export type NDAction =
  | Payload<NDCommand>
  | { type: "READY" }
  | { type: "SEEN"; ids: string[] }
  | {
      type: "SET_SETTINGS";
      count?: number;
      seconds?: 0 | 60 | 120;
      scale?: "open" | "normal";
      expert?: boolean;
      naming?: boolean;
      firstCaptain?: number;
    }
  | { type: "START"; seed?: number }
  /** 大厅换座：和目标座位的人交换位置（座位顺序决定队长轮换顺序）。 */
  | { type: "SWAP_SEAT"; target: number }
  | { type: "LEAVE" }
  | { type: "KICK"; target: number }
  | { type: "REMATCH" };
export interface NDSnapshot {
  code: string;
  version: number;
  mySeat: number | null;
  hostId: string | null;
  settings: NDSettings;
  players: {
    id: string;
    name: string;
    seat: number;
    ready: boolean;
    connected: boolean;
  }[];
  view: NDView | null;
  nextSeq?: number;
  serverNow: number;
  deadline: number | null;
  /** 点名翻牌：到这个时间还没翻，服务器替他翻 */
  flipAt?: number | null;
  expired: boolean;
  timeoutCount: number;
}
export interface NDActionRequest {
  code: string;
  token: string;
  version: number;
  seq: number;
  round?: number;
  action: NDAction;
}
export interface NDAck {
  ok: boolean;
  error?: string;
  changed?: boolean;
  snapshot?: NDSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
