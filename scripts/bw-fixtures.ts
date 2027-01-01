/** 百万美金：摆好各种局面的存档，给看图和卡死检查用。其他座位是电脑，配合 BW_QUIET_BOTS 坐着不动。 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT, TARGETS, type Edition, type Role, type Settings } from "../packages/millions/src/data.ts";
import { actors, advance, setup, nameable, type Move, type State } from "../packages/millions/src/engine.ts";
type Look = { s: State | null; n: number; settings?: Partial<Settings>; left?: number | null };
const NAMES = ["我", "电脑·小月", "周末来玩的阿哲", "糯米团子大王", "大树", "可乐", "Alexandria", "泡芙", "汤圆"], low = () => .31;
const PICKS: Record<number, Role[][]> = { 3: [["acrobat", "brute"], ["driver", "tech"], ["driver", "mentalist"]], 4: [["driver"], ["acrobat"], ["driver"], ["brute"]], 6: [["mentalist"], ["acrobat"], ["driver"], ["brute"], ["mentalist"], ["tech"]], 9: [["driver"], ["acrobat"], ["driver"], ["brute"], ["mentalist"], ["tech"], ["brain"], ["tech"], ["acrobat"]] };
const OLD: Record<number, Role[][]> = { 5: [["brute"], ["crook"], ["driver"], ["snitch"], ["driver"]], 8: [["brute"], ["crook"], ["driver"], ["snitch"], ["mastermind"], ["driver"], ["brute"], ["crook"]] };
const go = (s: State, p: number, m: Move | null) => advance(s, m ? p : -1, m, low), skip = (s: State) => go(s, -1, null);
function start(e: Edition, n: number, id: string, round = 1): State { const s = setup({ ...DEFAULT, edition: e, talk: 0 }, n, low, 1 % n); s.deck = [...s.deck.filter(x => x !== id).slice(0, round), id, ...s.deck.filter(x => x !== id).slice(round)].slice(0, e === "old" ? 8 : 5); s.round = round; s.cash = Array.from({ length: n }, (_, i) => e === "old" ? 5 + i * 3 % 11 : 12 + i * 7 % 23); s.pool = e === "new" ? TARGETS.new.find(t => t.id === id)!.face : 0; s.before = [...s.cash]; return s; }
function talk(e: Edition, n: number, id: string): State { let s = skip(start(e, n, id)); (e === "old" ? OLD : PICKS)[n].forEach((roles, p) => { s = go(s, p, { type: "CHOOSE", roles }); }); s = skip(s); while (s.phase === "say") { const p = actors(s)[0]; for (const i of s.slots.flatMap((x, j) => x.who === p ? [j] : [])) if (s.phase === "say" && actors(s)[0] === p) s = go(s, p, { type: "SAY", slot: i, role: s.slots[i].role }); } return s; }
/** 谈到一半：有人开价、有人出价、有人退出、有人说话 */
function busy(s: State): State { const mine = s.slots.findIndex(x => x.who === 0), two = s.slots.findIndex(x => x.who === 2), last = s.slots.length - 1; s = go(s, 1, { type: "BID", slot: mine, n: 3 }); s = go(s, 2, { type: "ASK", slot: two, n: 9 }); s = go(s, 1, { type: "BID", slot: two, n: 2 }); if (s.n > 4) s = go(s, s.slots[last].who, { type: "QUIT", slot: last }); s = go(s, 1, { type: "READY", on: true }); return go(s, 2, { type: "WORD", word: 1 }); }
const until = (s: State, ok: (s: State) => boolean, name?: Role) => { for (let i = 0; i < 60 && !ok(s); i++) s = s.phase === "name" && name ? go(s, actors(s)[0], { type: "NAME", role: nameable(s).includes(name) ? name : nameable(s)[0] }) : skip(s); return s; };
const call = (r: Role) => (s: State) => s.phase === "call" && s.call?.role === r;
export const LOOKS: Record<string, () => Look> = {
  候场4: () => ({ s: null, n: 4 }), 候场旧版8: () => ({ s: null, n: 8, settings: { edition: "old", fresh: true } }),
  片头6: () => ({ s: start("new", 6, "crown"), n: 6, left: 60_000 }), 挑身份3: () => ({ s: skip(start("new", 3, "violin")), n: 3 }), 挑身份9: () => ({ s: skip(start("new", 9, "watch")), n: 9 }), 挑身份旧4: () => ({ s: skip(start("old", 4, "rural")), n: 4 }),
  报身份6: () => { let s = skip(start("new", 6, "egg")); PICKS[6].forEach((roles, p) => { s = go(s, p, { type: "CHOOSE", roles }); }); s = skip(s); s.saying = 5; s.slots.forEach(x => { if (x.who) x.said = x.role; }); return { s, n: 6 }; },
  // 几个人一起出钱；没人出钱但有两个人和我说同一个身份
  合伙9: () => { const s = busy(talk("new", 9, "stardust")); s.slots[0].bids = s.slots[0].bids.map((_, p) => [2, 3, 8].includes(p) ? p : 0); return { s, n: 9 }; },
  撞名4: () => { const s = talk("new", 4, "car"); for (const i of [1, 2, 3]) s.slots[i].said = s.slots[0].role; return { s, n: 4 }; },
  谈判3: () => ({ s: busy(talk("new", 3, "violin")), n: 3 }), 谈判4: () => ({ s: busy(talk("new", 4, "car")), n: 4 }), 谈判9: () => ({ s: busy(talk("new", 9, "stardust")), n: 9 }), 谈判旧8: () => { const s = busy(talk("old", 8, "vegas")); s.threats[0] = 2; return { s, n: 8 }; },
  表决6: () => { const s = talk("new", 6, "venice"); return { s: go(s, s.leader, { type: "VOTE" }), n: 6 }; },
  点名旧5: () => { const s = until(talk("old", 5, "royal"), x => x.phase === "name"); s.slots[3].who = 0; s.slots[0].who = 3; return { s, n: 5 }; }, 偷钱6: () => { const s = talk("new", 6, "mint"); s.slots[4].fate = "quit"; return { s: until(s, x => x.phase === "steal", "driver"), n: 6 }; },
  撞了9: () => ({ s: until(talk("new", 9, "bullion"), call("driver")), n: 9, left: 60_000 }), 杂技师4: () => ({ s: until(talk("new", 4, "standard"), call("acrobat")), n: 4, left: 60_000 }), 没人旧8: () => { const s = talk("old", 8, "knox"); s.slots[4].fate = "quit"; return { s: until(s, call("mastermind"), "crook"), n: 8, left: 60_000 }; },
  分赃6: () => { const s = talk("new", 6, "egg"); s.slots[4].fate = "quit"; return { s: until(s, x => x.phase === "split", "acrobat"), n: 6, left: 60_000 }; }, 结果9: () => ({ s: until(talk("new", 9, "stardust"), x => x.phase === "tally"), n: 9 }), 结果旧5: () => ({ s: until(talk("old", 5, "city"), x => x.phase === "tally", "crook"), n: 5 }),
  收工4: () => { let s = talk("new", 4, "car"); s.cash[1] = 60; s = until(s, x => x.phase === "tally"); return { s: skip(s), n: 4 }; }, 收工旧8: () => { let s = talk("old", 8, "knox"); s.round = 7; s.cash = [30, 30, 30, 4, 5, 6, 7, 8]; s = until(s, x => x.phase === "tally", "mastermind"); s.over!.winners = [0, 1, 2]; return { s: skip(s), n: 8 }; },
};
/** 每种亮身份的演出：直接摆一个假的“正在亮身份” */
const act = (e: Edition, role: Role, kind: "act" | "clash" | "named", slots: number[], more: object = {}) => (): Look => { const n = e === "new" ? 6 : 5, s = until(talk(e, n, e === "new" ? "crown" : "royal"), x => x.phase === "call", "acrobat"), c = { role, slots, kind, cash: kind === "act" && role !== "snitch" ? [{ from: "pool" as const, to: s.slots[slots[0]].who, n: role === "acrobat" ? 5 : role === "driver" ? 4 : 2 }] : [], ...more }; for (const i of slots) { s.slots[i].role = role; s.slots[i].fate = kind === "act" ? "in" : kind === "clash" ? "clash" : "named"; } s.call = c as State["call"]; return { s, n, left: 60_000 }; };
export const SHOWS: Record<string, () => Look> = {
  出场跑车: () => ({ s: start("new", 5, "car"), n: 5, left: 60_000 }), 出场皇冠: () => ({ s: start("new", 5, "crown"), n: 5, left: 60_000 }), 出场金库: () => ({ s: start("new", 5, "bullion"), n: 5, left: 60_000 }), 出场赌场: () => ({ s: start("new", 5, "venice"), n: 5, left: 60_000 }), 出场银行: () => ({ s: start("old", 5, "first"), n: 5, left: 60_000 }),
  司机: act("new", "driver", "act", [2]), 杂技师: act("new", "acrobat", "act", [1]), 打手: act("new", "brute", "act", [3]), 精神师: act("new", "mentalist", "act", [4], { at: 3 }), 技师: act("new", "tech", "act", [5], { named: "driver" }), 军师: act("new", "brain", "act", [2]),
  告密者: act("old", "snitch", "act", [3], { named: "crook" }), 骗子: act("old", "crook", "act", [1]), 策划: act("old", "mastermind", "act", [2]), 撞两个: act("new", "driver", "clash", [0, 2]), 撞三个: act("new", "brute", "clash", [1, 2, 3]), 点名: act("new", "acrobat", "named", [1]),
  谈完: () => { const s = until(talk("new", 6, "egg"), x => x.phase === "close"); return { s, n: 6, left: 60_000 }; }, 分赃: () => { const s = talk("new", 6, "egg"); s.slots[4].fate = "quit"; return { s: until(s, x => x.phase === "split", "acrobat"), n: 6, left: 60_000 }; },
};
export function room(dir: string, look: Look): string {
  mkdirSync(dir, { recursive: true }); const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.random() * 32 | 0]).join("");
  const players = Array.from({ length: look.n }, (_, i) => ({ id: "p" + i, name: NAMES[i], token: `seat-token-${code}-${i}`, ...(i ? { bot: true } : {}) }));
  writeFileSync(join(dir, code + ".json"), JSON.stringify({ schema: 1, code, createdAt: Date.now(), updatedAt: Date.now(), version: 30, hostId: "p0", players, state: look.s, settings: { ...DEFAULT, ...(look.s?.rules ?? {}), ...look.settings }, match: 1, left: look.left ?? (look.s && ["talk", "choose", "say", "name", "steal", "vote"].includes(look.s.phase) ? 84_000 : null), kept: null })); return code;
}
