import type { Move, News, Opts, View } from "./engine.ts";
export const CT_EVENTS = { create: "ct:create", join: "ct:join", claim: "ct:claim", act: "ct:act", update: "ct:update" } as const;
export type Pace = "slow" | "normal" | "fast";
export const MIN = 2, MAX = 6;
/** 点一下就能说的话 */
export const PHRASES = ["有人要换木头吗？", "来点砖吧", "别动我的地！", "强盗快走开", "这价太黑了", "成交！", "好险！", "再来一局？"] as const;
export type Settings = Opts & { pace: Pace };
export type CtAction = Move | { type: "START" | "LOBBY" | "ADD_BOT" } | { type: "SETTINGS"; settings: Partial<Settings> } | { type: "SAY"; n: number } | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface CtPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface Line { id: number; seat: number; n: number }
export interface CtSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; players: CtPlayer[]; view: View | null; chat: Line[];
  wait: { seconds: number; total: number; offline: number[] } | null;
  /** 打完多久了（毫秒）。刷新回来的人直接看结果，不重演 */
  since: number | null;
}
/** 每条动静演多久（毫秒）。前后端用同一张表：前端照着演，后端照着等 */
export function spanOf(q: News): number {
  switch (q.k) {
    case "open": return 3900; case "place": return 3000; case "turn": return 650; case "roll": return q.ev === undefined ? 1900 : q.ev === "ship" ? 3200 : 2500; case "gain": { const n = q.list.reduce((k, x) => k + x.n, 0); return n ? 1400 + n * 80 : 250; }
    case "road": return q.free ? 850 : 1150; case "settle": return q.free ? 1700 : 3600; case "city": return 5600; case "buy": return 760; case "dev": return q.card === "plenty" ? 2700 : q.card === "mono" ? 2300 + 60 * (q.take?.reduce((a, b) => a + b, 0) ?? 0) : 2000;
    case "discard": return 760; case "robber": return 2800; case "steal": return 850; case "bank": return 1150; case "trade": return 1100; case "offer": return 150; case "longest": return q.n ? 2900 : 200; case "army": return 1700; case "win": return 4600;
    // 航海家
    case "ship": return q.free ? 1100 : 1900; case "sail": return 2000; case "reveal": return 2700; case "pick": return 900; case "pirate": return 2700; case "isle": case "chip": return 1700; case "port": return 950; case "cloth": return 1250 + 110 * q.list.length; case "lift": return 850;
    case "fleet": return 1100 + Math.min(560, 2200 / q.path.length) * q.path.length + 850 * q.hits.length; case "war": return 1700; case "raid": return 5200 + 300 * q.lost.length + (q.war > q.d && !q.left ? 900 : 0); case "wonder": return 2800; case "level": return q.n === 4 ? 5200 : 4000;
    // 城市与骑士
    case "draw": return 1200; case "siege": return 7800; case "sack": return 5600; case "improve": return 1900; case "metro": return 6600; case "wall": return 1900; case "recruit": return 2300; case "activate": return 1100; case "promote": return 2500; case "march": return q.hit === null ? 1700 : 4200; case "flee": return 1200; case "chase": return 1300; case "toss": return 650;
    case "prog": return q.card === "invent" ? 3000 : q.take ? 2200 + 60 * q.take.reduce((a, b) => a + b, 0) : 2100; case "gift": case "give": case "swap": case "spied": return 1000; case "half": return 850; case "betray": return 1500; case "defect": return 1700;
    // 商人与蛮族
    case "event": return q.fresh ? 4200 : q.card === "day" ? 2000 : 3000; case "boon": case "pass": return 900; case "quake": return 1700; case "mend": return 1500; case "strong": return 2400; case "token": return 700; case "force": return 1500; case "repay": return 1000; case "sell": return 700; case "mate": return q.v === undefined ? 1000 : 1700;
    case "fish": return 1300 + 380 * q.list.length; case "feast": return 1100; case "boot": return 1500; case "coins": return 700; case "bridge": return 4600; case "coin": case "mint": return 900; case "bid": return 800; case "vote": return 1700; case "wagon": return 2400;
    case "land": return 1100 + 1500 * q.list.length + (q.fall === undefined ? 0 : 3600); case "levy": return q.none ? 1700 : q.moves ? 2100 : q.e === undefined && q.h === undefined ? 1900 : 2400; case "ride": return 700 + 330 * q.path.length; case "expel": return 7000; case "foe": return 1500; case "refit": return 2700; case "swift": return 1500; case "drive": return 700 + 520 * (q.path.length - 1); case "feed": return 900; case "beat": return 2300; case "deliver": return q.good === null ? 1500 : 5200;
    // 探险家与海盗
    case "quay": return q.free ? 1700 : 4600; case "launch": return q.free ? 1100 : 2000; case "hire": return 2000; case "voyage": return 700 + 300 * (q.path.length - 1); case "wool": return 700; case "find": return 2900; case "shift": return 800; case "land2": return q.skill ? 3000 : 900 + 260 * q.n; case "embark": return 900 + 200 * q.n;
    case "found": return 3400; case "cast": return q.h === null ? 1900 : 2600; case "haul": return 1500; case "council": return 3000; case "hunt": return q.ok ? 2700 : 2100; case "corsair": return 2600; case "rob": return 900; case "income": return 700; case "conquer": return 6800; case "lead": return 2600; case "quick": return 900;
  }
}
