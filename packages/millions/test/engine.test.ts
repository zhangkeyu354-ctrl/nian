import { describe, expect, it } from "vitest";
import { DEFAULT, EDITION, TARGETS, crew, hands, problem, settings, type Role, type Settings } from "../src/data.ts";
import { actors, advance, setup, viewFor, type Move, type State } from "../src/engine.ts";
import { botMove, newMind, observe, remember } from "../src/bot.ts";

function seeded(seed: number) { let s = seed; return () => { s = s * 48271 % 2147483647; return s / 2147483647; }; }
const low = () => 0;
/** 摆一轮：指定目标、每人选什么，停在谈判 */
function table(e: "old" | "new", n: number, id: string, picks: Role[][], rules: Partial<Settings> = {}, cash?: number[]) {
  let s = setup({ ...DEFAULT, edition: e, ...rules }, n, seeded(7), 0);
  const was = TARGETS[e].find(t => t.id === s.deck[0])!.face; s.deck = [id, ...s.deck.filter(x => x !== id)]; if (e === "new") s.pool += TARGETS.new.find(t => t.id === id)!.face - was; if (cash) s.cash = [...cash];
  s = advance(s, -1, null, low); picks.forEach((roles, p) => { s = advance(s, p, { type: "CHOOSE", roles }, seeded(3)); }); s = advance(s, -1, null, low);
  while (s.phase === "say") s = advance(s, actors(s)[0], { type: "SAID" }, low); return s;
}
const go = (s: State, p: number, m: Move) => advance(s, p, m, low), skip = (s: State) => advance(s, -1, null, low);
/** 一路走到分完赃；点名、偷钱按给的来 */
function run(s: State, o: { name?: Role; steal?: number } = {}) { if (s.phase === "talk") s = skip(s); while (s.phase !== "tally") s = s.phase === "name" && o.name ? go(s, actors(s)[0], { type: "NAME", role: o.name }) : s.phase === "steal" && o.steal !== undefined ? go(s, actors(s)[0], { type: "STEAL", slot: o.steal }) : skip(s); return s; }
const word = (r: Role) => [r];

describe("数据", () => {
  it("两版各 10 张，人数配置照资料", () => {
    expect(TARGETS.old.map(t => [t.face, t.ante])).toEqual([[8, 1], [8, 1], [8, 1], [8, 1], [9, 1], [9, 1], [9, 1], [10, 2], [10, 2], [12, 2]]); expect(TARGETS.new.map(t => t.face)).toEqual([10, 13, 13, 13, 15, 15, 17, 17, 17, 17]);
    expect([3, 4, 5, 6, 7, 8].map(n => crew("old", n).length)).toEqual([5, 3, 4, 4, 5, 5]); expect([3, 4, 5, 6, 7, 8, 9].map(n => crew("new", n).length)).toEqual([5, 3, 4, 5, 6, 6, 6]);
    expect(problem({ ...DEFAULT, edition: "old" }, 9)).toContain("最多 8"); expect(problem(DEFAULT, 9)).toBe(""); expect(() => settings({ talk: 7 as never })).toThrow(); expect(hands(3)).toBe(2);
  });
});
describe("旧版", () => {
  const old = (n: number, id: string, picks: Role[], rules = {}, cash?: number[]) => table("old", n, id, picks.map(word), rules, cash);
  it("A01 三个人选两个，六份押金五张朝上一张朝下", () => { const s = table("old", 3, "royal", [["brute", "driver"], ["crook", "snitch"], ["driver", "mastermind"]]); expect(s.slots.length).toBe(6); expect(s.line.length).toBe(5); expect(s.dark).toBeTruthy(); expect(s.cash).toEqual([1, 1, 1]); });
  it("A02 四个人没有告密者", () => { let s = setup({ ...DEFAULT, edition: "old" }, 4, low, 0); s = skip(s); expect(() => go(s, 0, { type: "CHOOSE", roles: ["snitch"] })).toThrow(); });
  it("A03 三个司机全出局，押金归公", () => { const s = run(old(4, "first", ["driver", "driver", "driver", "crook"])); expect(s.cash).toEqual([4, 4, 4, 13]); expect(s.slots.map(x => x.fate)).toEqual(["clash", "clash", "clash", "in"]); });
  it("A04 两个打手都退回 2M，没有威吓卡", () => { const s = run(old(4, "royal", ["brute", "brute", "driver", "crook"])); expect(s.cash.slice(0, 2)).toEqual([5, 5]); expect(s.threats).toEqual([0, 0, 0, 0]); });
  it("A05 打手被告密者点名，最后才亮，退押金没有威吓卡", () => { let s = old(5, "first", ["brute", "snitch", "driver", "crook", "driver"]); s.line = ["snitch", "brute", "driver", "crook"]; s.dark = "driver"; s = skip(s); s = skip(s); expect(s.phase).toBe("name"); s = go(s, 1, { type: "NAME", role: "brute" }); const seen: Role[] = []; while (s.phase === "call") { seen.push(s.call!.role); s = skip(s); } expect(seen.at(-1)).toBe("brute"); s = run(s); expect(s.cash[0]).toBe(5); expect(s.threats[0]).toBe(0); expect(s.slots[0].fate).toBe("named"); });
  it("A06 唯一打手拿威吓卡，下一轮才能用", () => {
    let s = old(4, "first", ["brute", "driver", "driver", "crook"]); expect(() => go(s, 0, { type: "PEEK", slot: 1 })).toThrow(); s = run(s); expect(s.threats[0]).toBe(1); expect(s.stock).toBe(7); for (let p = 0; p < 4; p++) s = go(s, p, { type: "NEXT" });
    s = skip(s); s.cash = [5, 5, 5, 5]; (["brute", "driver", "driver", "crook"] as Role[]).forEach((r, p) => { s = go(s, p, { type: "CHOOSE", roles: [r] }); }); s = skip(s); s = go(s, 0, { type: "PEEK", slot: 3 }); expect(s.threats[0]).toBe(0);
    expect(viewFor(s, 0).slots[3].role).toBe("crook"); expect(viewFor(s, 1).slots[3].role).toBe(null); expect(viewFor(s, -1).slots.every(x => x.role === null)).toBe(true);
  });
  it("A07 只剩告密者，罚 3M", () => { let s = old(5, "first", ["snitch", "brute", "brute", "driver", "driver"]); s = run(s, { name: "driver" }); expect(s.cash).toEqual([2, 5, 5, 4, 4]); expect(s.split!.kind).toBe("solo"); });
  it("A08 两个告密者都出局，不能点名", () => { let s = skip(old(5, "first", ["snitch", "snitch", "brute", "driver", "crook"])); s = skip(s); expect(s.phase).toBe("call"); expect(s.call!.kind).toBe("clash"); });
  it("A09 策划加两种身份：10 除 3，每份 3 余 1", () => { const s = run(old(7, "county", ["mastermind", "driver", "brute", "crook", "crook", "snitch", "snitch"])); expect([s.split!.loot, s.split!.each, s.split!.rest]).toEqual([10, 3, 1]); expect(s.cash.slice(0, 3)).toEqual([7, 10, 7]); });
  it("A10 角色奖励只给他自己", () => { const s = run(old(4, "first", ["brute", "driver", "crook", "crook"])); expect(s.split!.each).toBe(4); expect(s.cash).toEqual([9, 10, 4, 4]); });
  it("A11 三人局，自己的骗子拿自己的打手，钱不变", () => { const s = run(table("old", 3, "knox", [["brute", "crook"], ["driver", "snitch"], ["driver", "snitch"]])); expect(s.cash).toEqual([17, 1, 1]); });
  it("A12 先付钱，再退回押金，退出后不能说话", () => { let s = old(4, "royal", ["driver", "driver", "brute", "crook"]); expect(s.cash[1]).toBe(3); s = go(s, 0, { type: "BID", slot: 1, n: 2 }); s = go(s, 1, { type: "TAKE", slot: 1, n: 2 }); expect(s.cash.slice(0, 2)).toEqual([1, 7]); expect(s.slots[1].fate).toBe("quit"); expect(() => go(s, 1, { type: "WORD", word: 0 })).toThrow("不能再说话"); expect(viewFor(s, 0).slots[1].role).toBe(null); });
  it("A13 财富并列最高，共赢", () => { let s = old(4, "first", ["driver", "driver", "brute", "crook"]); s.round = 7; s.cash = [30, 30, 0, 0]; s = run(s); expect(s.over!.winners).toEqual([0, 1]); });
  it("分到钱并到 20M 才收局；没分到的不算", () => { let s = old(4, "first", ["driver", "driver", "brute", "crook"]); s.cash = [25, 4, 14, 14]; s = run(s); expect(s.cash).toEqual([25, 4, 18, 21]); expect(s.over).toMatchObject({ winners: [3], why: "goal" }); });
  it("A14 连着不能用同一个身份", () => { let s = run(old(4, "first", ["brute", "driver", "driver", "crook"], { fresh: true })); for (let p = 0; p < 4; p++) s = go(s, p, { type: "NEXT" }); s = skip(s); expect(() => go(s, 0, { type: "CHOOSE", roles: ["brute"] })).toThrow(); expect(viewFor(s, 1).used![0]).toEqual(["brute"]); expect(s.leader).toBe(1); });
  it("入场金不够：补差额，或全额代付", () => { const a = old(4, "royal", ["brute", "driver", "driver", "crook"], {}, [1, 5, 5, 5]); expect([a.cash[0], a.slots[0].ante]).toEqual([0, 2]); const b = old(4, "royal", ["brute", "driver", "driver", "crook"], { cover: "full" }, [1, 5, 5, 5]); expect([b.cash[0], b.slots[0].ante]).toEqual([1, 2]); });
});
describe("新版", () => {
  const fresh = (n: number, id: string, picks: Role[], rules = {}, cash?: number[]) => table("new", n, id, picks.map(word), rules, cash);
  it("B01 四个人两票就结束，一票不够；退出的人也能投", () => { let s = fresh(4, "violin", ["acrobat", "brute", "driver", "driver"]); s = go(s, 3, { type: "QUIT", slot: 3 }); s = go(s, 0, { type: "VOTE" }); expect(s.phase).toBe("vote"); const no = [1, 2, 3].reduce((x, p) => go(x, p, { type: "BALLOT", yes: false }), s); expect(no.phase).toBe("talk"); expect(go(s, 3, { type: "BALLOT", yes: true }).phase).toBe("close"); expect(() => go(no, 1, { type: "VOTE" })).toThrow("只有领队"); });
  it("B02 三个人要两票，按人算", () => { let s = table("new", 3, "violin", [["acrobat", "brute"], ["driver", "tech"], ["driver", "mentalist"]]); s = go(s, 0, { type: "VOTE" }); expect(s.phase).toBe("vote"); expect(go(s, 2, { type: "BALLOT", yes: true }).phase).toBe("close"); });
  it("B03 三人局只退一个身份，拿回 2M", () => { let s = table("new", 3, "violin", [["acrobat", "brute"], ["driver", "tech"], ["driver", "mentalist"]]); expect(s.pool).toBe(22); s = go(s, 1, { type: "QUIT", slot: 2 }); expect(s.cash).toEqual([6, 8, 6]); expect(s.pool).toBe(20); expect(s.slots[3].fate).toBe("in"); });
  it("B05 杂技师撞了，不先拿 5M", () => { const s = run(fresh(4, "car", ["acrobat", "acrobat", "brute", "driver"])); expect(s.cash[0]).toBe(8); expect(s.slots[0].fate).toBe("clash"); });
  it("B06 两个打手各拿 2M 再出局", () => { const s = run(fresh(4, "car", ["brute", "brute", "acrobat", "driver"])); expect(s.cash.slice(0, 2)).toEqual([10, 10]); });
  it("B07 打手被技师点掉，照样拿 2M", () => { const s = run(fresh(6, "car", ["tech", "brute", "driver", "driver", "acrobat", "mentalist"]), { name: "brute", steal: 4 }); expect(s.cash[1]).toBe(10); expect(s.slots[1].fate).toBe("named"); });
  it("B08 精神师只偷一个人；B09 没有人能偷就算了", () => { let s = skip(fresh(5, "car", ["mentalist", "brute", "acrobat", "driver", "driver"])); while (s.phase !== "steal") s = skip(s); expect(viewFor(s, 0).marks).toEqual([1, 2]); expect(() => go(s, 0, { type: "STEAL", slot: 3 })).toThrow(); const c = s.cash[2]; s = go(s, 0, { type: "STEAL", slot: 2 }); expect(s.cash[2]).toBe(c - 2); const t = run(fresh(5, "car", ["mentalist", "brute", "brute", "driver", "driver"])); expect(t.cash[0]).toBe(8 + t.split!.each); });
  it("B10 军师加的是面值，不是现有赃款", () => { let s = skip(fresh(7, "violin", ["brain", "brute", "acrobat", "driver", "driver", "tech", "tech"])); while (s.call?.role !== "mentalist") s = skip(s); const was = s.pool; s = skip(s); expect(s.pool - was).toBe(10); });
  it("B11 四份在场，司机从赃款拿 4M", () => { let s = skip(table("new", 3, "bullion", [["driver", "acrobat"], ["brute", "mentalist"], ["tech", "driver"]])); s = s.phase === "close" ? s : s; while (s.phase !== "name") s = skip(s); s.slots[5].fate = "quit"; s = go(s, 2, { type: "NAME", role: "acrobat" }); while (s.call?.role !== "driver") s = s.phase === "steal" ? go(s, 1, { type: "STEAL", slot: 2 }) : skip(s); expect(s.call!.cash).toEqual([{ from: "pool", to: 0, n: 4 }]); });
  it("B12 只剩技师，罚 5M，赃款作废", () => { const s = run(fresh(6, "crown", ["tech", "brute", "brute", "driver", "driver", "acrobat"]), { name: "acrobat" }); expect(s.cash[0]).toBe(3); expect(s.pool).toBe(0); expect(s.split!.kind).toBe("solo"); });
  it("B13 两个奖励都加进赃款，不归个人", () => { const s = run(fresh(5, "violin", ["driver", "mentalist", "brute", "acrobat", "acrobat"]), { steal: 2 }); expect(s.split!.bonus.map(b => b.n)).toEqual([3, 3]); });
  it("B14 11M 两人分，每人 6M；B16 四人例算 19/16/8/8", () => { const s = run(fresh(4, "violin", ["acrobat", "brute", "driver", "driver"])); expect([s.split!.loot, s.split!.each, s.split!.rest]).toEqual([11, 6, 1]); expect(s.cash).toEqual([19, 16, 8, 8]); expect(s.pool).toBe(0); });
  it("B15 打完五轮比钱，同分从领队数；B17 最穷的当领队", () => {
    const end = (near: "self" | "next") => { let s = fresh(4, "violin", ["acrobat", "acrobat", "driver", "driver"], { near }); s.round = 4; s.cash = [5, 20, 3, 20]; s.leader = 3; return run(s).over!.winners; }; expect(end("self")).toEqual([3]); expect(end("next")).toEqual([1]);
    let s = fresh(4, "violin", ["acrobat", "brute", "driver", "driver"]); s.cash[2] = 9; s = run(s); expect(s.next).toBe(3); let t = fresh(4, "violin", ["acrobat", "brute", "driver", "driver"]); t = run(t); expect(t.next).toBe(2);
  });
  it("50M 就结束，只有一个赢家", () => { let s = fresh(4, "violin", ["acrobat", "brute", "driver", "driver"]); s.cash = [60, 70, 51, 0]; s = run(s); expect(s.over).toEqual({ winners: [1], why: "goal" }); });
  it("没人留下：归银行，或留到下一轮", () => { for (const [empty, n] of [["bank", 0], ["carry", 10]] as const) { let s = fresh(4, "violin", ["acrobat", "brute", "driver", "driver"], { empty }); for (let p = 0; p < 4; p++) s = go(s, p, { type: "QUIT", slot: p }); expect(s.phase).toBe("close"); s = run(s); expect(s.cash).toEqual([10, 10, 10, 10]); expect(s.pool).toBe(n); } });
  it("付不起入场费：有多少付多少，或银行补足", () => { const a = fresh(4, "violin", ["acrobat", "brute", "driver", "driver"], {}, [1, 10, 10, 10]); expect([a.pool, a.slots[0].ante]).toEqual([17, 1]); expect(fresh(4, "violin", ["acrobat", "brute", "driver", "driver"], { broke: "bank" }, [1, 10, 10, 10]).pool).toBe(18); });
});
describe("谈判", () => {
  const s0 = () => table("new", 4, "violin", [["acrobat"], ["driver"], ["driver"], ["brute"]]);
  it("几个人一起凑够开价就成交，钱不会算两遍", () => { let s = s0(); s = go(s, 2, { type: "ASK", slot: 2, n: 4 }); s = go(s, 1, { type: "BID", slot: 2, n: 3 }); expect(s.slots[2].fate).toBe("in"); s = go(s, 0, { type: "BID", slot: 2, n: 2 }); expect(s.slots[2].fate).toBe("quit"); expect(s.cash).toEqual([6, 5, 15, 8]); expect(() => go(s, 2, { type: "TAKE", slot: 2, n: 5 })).toThrow(); });
  it("出价变了要重新确认；答应的总数不能超过身上的钱", () => { let s = s0(); s = go(s, 1, { type: "BID", slot: 2, n: 5 }); expect(() => go(s, 1, { type: "BID", slot: 0, n: 4 })).toThrow("你只有 8M"); expect(() => go(s, 2, { type: "TAKE", slot: 2, n: 3 })).toThrow("出价刚变了"); });
  it("付掉钱以后，别处答应的价跟着缩", () => { let s = s0(); s = go(s, 1, { type: "BID", slot: 2, n: 4 }); s = go(s, 1, { type: "BID", slot: 0, n: 4 }); s = go(s, 2, { type: "TAKE", slot: 2, n: 4 }); expect(s.slots[0].bids[1]).toBe(4); expect(s.cash[1]).toBe(4); });
  it("都说谈完了就亮牌", () => { let s = s0(); for (const p of [0, 1, 2, 3]) s = go(s, p, { type: "READY", on: true }); expect(s.phase).toBe("close"); });
});
/** 整局电脑打：每一步检查钱不会变负、看不到不该看的 */
export function play(rules: Settings, n: number, seed: number) {
  const rand = seeded(seed * 7919 + n); let s = setup(rules, n, rand, seed % n), minds = Array.from({ length: n }, () => newMind()), count = 0; const info = { steps: 0, deals: 0, quits: 0, clash: 0, solo: 0, nobody: 0, late: 0 };
  while (s.phase !== "over") {
    if (++count > 6000) throw Error("打不完 " + s.phase); const was = s, order = actors(s).sort(() => rand() - .5); let moved = false;
    for (const p of order) { const v = viewFor(s, p); minds[p] = observe(minds[p], v, rand); const m = botMove(v, p, minds[p], rand); if (!m) continue; s = advance(s, p, m, rand); minds[p] = remember(minds[p], m, v); moved = true; break; }
    if (!moved) { if (s.phase === "talk") info.late++; s = advance(s, -1, null, rand); }
    if (s.cash.some(c => c < 0 || !Number.isInteger(c)) || s.pool < 0) throw Error("钱不对");
    if (count % 6 === 0) for (let p = -1; p < n; p++) for (const [i, x] of viewFor(s, p).slots.entries()) if (x.role && !s.slots[i].open && s.slots[i].who !== p && !s.peeks.some(k => k.by === p && k.slot === i)) throw Error("看到了不该看的");
    if (s.phase === "split" && was.phase !== "split") { if (s.split!.kind === "solo") info.solo++; if (s.split!.kind === "nobody") info.nobody++; info.clash += s.slots.filter(x => x.fate === "clash").length; }
    const e = s.news.at(-1); if (e && s.seq > was.seq) { if (e.k === "deal") info.deals++; if (e.k === "quit") info.quits++; }
  }
  info.steps = count; return { s, info };
}
describe("整局", () => {
  for (const e of ["old", "new"] as const) it(`${EDITION[e].label}：每种人数各打 12 局`, () => {
    for (let n = EDITION[e].min; n <= EDITION[e].max; n++) { const all = { rounds: 0, deals: 0, quits: 0, clash: 0, late: 0, goal: 0 }; for (let k = 0; k < 12; k++) { const { s, info } = play({ ...DEFAULT, edition: e, fresh: k % 3 === 2, self: k % 4 === 3, empty: k % 2 ? "carry" : "bank", votes: k % 2 ? "stay" : "all", threats: k % 2 ? "reuse" : "stop", poorest: k % 2 ? "random" : "clock" }, n, k + 1); expect(s.over!.winners.length).toBeGreaterThan(0); all.rounds += s.round + 1; all.deals += info.deals; all.quits += info.quits; all.clash += info.clash; all.late += info.late; all.goal += Number(s.over!.why === "goal"); } if (process.env.BW_STATS) console.log(e, n, JSON.stringify(all)); }
  });
});
