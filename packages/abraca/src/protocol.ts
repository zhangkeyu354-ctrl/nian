/** 两款出包魔法师共用的房间协议；事件名前面加游戏代号（ab 原作、aw 续作）。 */
export const CLOCKS = [0, 30, 60, 90] as const;
export type Base = { /** 每一步想多久（秒），0 = 不限时 */ clock: number; /** 首轮先手，null = 随机 */ starterId: string | null };
export type RoomAction<M, O> =
  | M
  | { type: "START" | "RESTART" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<O & Base> }
  | { type: "KICK" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface RoomPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean }
/** until 用服务器的钟；now 是发快照那一刻，前端用它对时 */
export interface RoomWait { kind: "turn" | "offline" | "review"; seat: number; until: number }
export interface RoomSnapshot<V, O> { code: string; version: number; mySeat: string | null; match: number; settings: O & Base; players: RoomPlayer[]; view: V | null; wait: RoomWait | null; now: number }
