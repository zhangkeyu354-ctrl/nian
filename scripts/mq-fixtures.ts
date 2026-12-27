/** 化妆舞会：摆好各种局面的存档，给看图和卡死检查用。其他座位是电脑，配合 MQ_QUIET_BOTS 坐着不动。 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT, SETS, type Role, type Settings } from "../packages/mascarade/src/data.ts";
import { advance, setup, viewFor, type Move, type State } from "../packages/mascarade/src/engine.ts";
type Look = { s: State | null; n: number; settings?: Partial<Settings>; };
const NAMES = ["我", "电脑·小月", "周末来玩的阿哲", "糯米团子大王", "大树", "可乐", "Alexandria", "泡芙", "汤圆", "丸子", "芝麻", "橘子"], half = () => .37;
function table(n: number, set: "A" | "B" = "A", coins?: number[], court = 3): State {
  let s = setup({ ...DEFAULT, set, limit: false }, n, half, 0); s.masks = [...SETS[n][set]]; s.roles = [...SETS[n][set]];
  s.coins = coins ?? Array.from({ length: n }, (_, i) => [7, 4, 10, 6, 12, 2, 8, 5, 9, 3, 11, 6][i]); s.court = court; s.bank = 200 - court - s.coins.reduce((a, b) => a + b, 0); s.ready.fill(true); s.phase = "act"; s.count = 9; s.step = 40;
  s.log = [{ turn: 6, who: 1, k: "swap", to: 2 }, { turn: 7, who: 2, k: "claim", role: "king" }, { turn: 7, who: 3, k: "deny", role: "king" }, { turn: 7, who: 2, k: "false", role: "king" }, { turn: 7, who: 3, k: "true", role: "king" }, { turn: 7, who: 3, k: "power", role: "king", n: 2 }, { turn: 8, who: 3, k: "look" }];
  return s;
}
const go = (s: State, ...m: (Move | null)[]) => m.reduce<State>((x, y) => advance(x, y ? viewFor(x).waiting[0] : -1, y, half), s);
const put = (s: State, role: Role, at = 0) => { const i = s.masks.indexOf(role); if (i < 0) { s.roles.push(role); s.masks[at] = role; s.roles = [...s.masks]; } else [s.masks[i], s.masks[at]] = [s.masks[at], s.masks[i]]; return s; };
/** 所有人依次表态；deny 里的人说我才是 */
function ask(s: State, role: Role, deny: number[], stop = 99): State { s = go(s, { type: "CLAIM", role }, null); for (let i = 0; s.phase === "poll" && i < stop; i++) s = go(s, { type: "SAY", deny: deny.includes(s.claim!.order[s.claim!.at]) }, null); return s; }
const turn = (s: State, i: number) => { s.turn = i; return s; };
export const LOOKS: Record<string, () => Look> = {
  候场4: () => ({ s: null, n: 4 }), 候场自选12: () => ({ s: null, n: 12, settings: { set: "custom" } }),
  记面具4: () => { const s = table(4); s.phase = "memo"; s.ready.fill(false); s.coins.fill(6); return { s, n: 4 }; }, 记面具12: () => { const s = table(12); s.phase = "memo"; s.ready.fill(false); s.coins.fill(6); return { s, n: 12 }; },
  轮到我4: () => ({ s: table(4), n: 4 }), 轮到我8: () => ({ s: table(8), n: 8 }), 轮到我12: () => ({ s: table(12), n: 12 }), 别人的回合5: () => ({ s: turn(table(5), 2), n: 5 }),
  看自己6: () => ({ s: go(table(6), { type: "LOOK" }), n: 6 }),
  问到我12: () => ({ s: ask(turn(table(12), 9), "widow", [10, 11], 2), n: 12 }), 问到我6: () => ({ s: ask(turn(table(6), 4), "judge", [5], 1), n: 6 }),
  提前想8: () => ({ s: ask(turn(table(8), 4), "sorceress", [5], 1), n: 8 }),
  亮面具12: () => ({ s: ask(put(table(12), "widow", 3), "widow", [3, 6, 9]), n: 12 }), 亮面具4: () => ({ s: ask(put(table(4), "king", 2), "king", [1, 2]), n: 4 }),
  女巫选人8: () => ({ s: ask(put(table(8), "sorceress"), "sorceress", []), n: 8 }), 弄臣选人4: () => ({ s: go(ask(put(table(4, "B"), "fool"), "fool", []), null), n: 4 }), 间谍8: () => ({ s: go(ask(put(table(8), "spy"), "spy", []), { type: "PICK", at: [3] }), n: 8 }),
  宗师问我9: () => ({ s: go(ask(turn(put(table(9, "B"), "guru", 2), 2), "guru", []), { type: "PICK", at: [0] }), n: 9 }), 公主亮人8: () => ({ s: go(ask(put(table(8), "princess"), "princess", []), null, { type: "PICK", at: [2] }), n: 8 }), 公主亮我8: () => ({ s: go(ask(turn(put(table(8), "princess", 3), 3), "princess", []), null, { type: "PICK", at: [0] }), n: 8 }),
  国王拿钱6: () => ({ s: ask(put(table(6, "B"), "king"), "king", []), n: 6 }),
  结束4: () => { const s = go(ask(put(table(4, "A", [12, 6, 9, 3]), "king"), "king", []), null); return { s, n: 4 }; }, 结束12: () => { let s = table(12); s.over = { why: "goal", winners: [4, 10, 2] }; s.coins[4] = s.coins[10] = s.coins[2] = 13; s.phase = "over"; return { s, n: 12 }; },
};
export function room(dir: string, look: Look): string {
  mkdirSync(dir, { recursive: true }); const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.random() * 32 | 0]).join("");
  const players = Array.from({ length: look.n }, (_, i) => ({ id: "p" + i, name: NAMES[i], token: `seat-token-${code}-${i}`, ...(i ? { bot: true } : {}) }));
  writeFileSync(join(dir, code + ".json"), JSON.stringify({ schema: 1, code, createdAt: Date.now(), updatedAt: Date.now(), version: 30, hostId: "p0", players, state: look.s, settings: { ...DEFAULT, ...look.settings }, match: 1, left: look.s && ["fx", "reveal", "show"].includes(look.s.phase) ? 6000 : null })); return code;
}
