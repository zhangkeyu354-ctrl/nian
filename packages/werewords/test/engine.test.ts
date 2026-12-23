import { describe, expect, it } from "vitest";
import { abortWe, applyWe, buildDeck, cleanSettings, drawMayor, elders, inherits, maskOf, neighbours, parseCustom, secretFor, startWe, targets, tickWe, wolfCount, type WeState } from "../src/engine.ts";
import { dayMs, WE_DEFAULTS, WE_MAX, WE_TABLE, type WeAction, type WeRole, type WeSettings } from "../src/protocol.ts";
import { chooseCustom, chooseWords, WE_ALL, WE_WORDS } from "../src/words.ts";
import { initials } from "../src/pinyin.ts";

function rngOf(seed: number) { let x = seed >>> 0 || 1; return (n: number) => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return Math.floor((x / 2 ** 32) * n); }; }
const ids = (n: number) => Array.from({ length: n }, (_, i) => "p" + i);
/** 指定身份开一局；p0 是村长 */
function table(roles: WeRole[], settings: Partial<WeSettings> = {}, word = "冰箱") {
  const seats = ids(roles.length);
  const s = startWe(seats, { ...WE_DEFAULTS, ...settings }, 1, "p0", () => [word, "苹果", "雨伞", "月亮"], 0, rngOf(1));
  s.roles = Object.fromEntries(seats.map((id, i) => [id, roles[i]]));
  return s;
}
const go = (s: WeState, id: string, a: Record<string, unknown>, now = 1000) => applyWe(s, id, { match: s.match, ...a } as WeAction, now, rngOf(9));
function toDay(s: WeState) {
  go(s, "p0", { type: "PICK_WORD", index: 0 });
  const thing = s.seats.find((id) => s.roles[id] === "thing");
  if (thing) go(s, thing, { type: "TAP", side: "left" });
  for (const id of s.seats) go(s, id, { type: "READY" });
  expect(s.phase).toBe("day");
}
const guess = (s: WeState, by: string) => go(s, "p0", { type: "ANSWER_VOICE", player: by, token: "correct" });
const runOut = (s: WeState) => { tickWe(s, s.deadline!, rngOf(3)); expect(s.phase).toBe("vote"); };

describe("身份牌", () => {
  it("狼人数量按人数：3–6 一只、7–11 两只、12 三只", () => {
    expect([3, 4, 6, 7, 11, 12].map(wolfCount)).toEqual([1, 1, 1, 2, 2, 3]);
  });
  it("每个人数的经典局都配得出来，张数正好", () => {
    for (let n = 3; n <= 12; n++) {
      const { deck, problem } = buildDeck(n, WE_DEFAULTS);
      expect(problem).toBeNull();
      expect(deck).toHaveLength(n);
      expect(deck.filter((r) => r === "seer")).toHaveLength(1);
    }
  });
  it("配不出来会说明原因", () => {
    const all = { ...WE_DEFAULTS, fortune: true, minion: true, beholder: true, apprentice: true, mason: true, thing: true };
    expect(buildDeck(6, all).problem).toMatch(/放不下/);
    expect(buildDeck(5, { ...WE_DEFAULTS, mason: true }).problem).toMatch(/石匠/);
    expect(buildDeck(4, { ...WE_DEFAULTS, minion: true }).problem).toMatch(/爪牙/);
    expect(buildDeck(12, all).problem).toBeNull();
    expect(() => cleanSettings({ ...WE_DEFAULTS, seer: false })).toThrow(/至少/);
    expect(() => cleanSettings({ ...WE_DEFAULTS, day: 7 })).toThrow();
  });
});

describe("村长", () => {
  it("村长牌留在桌上时，由上任村长的左手边接任", () => {
    const seats = ids(4), last = () => 4;
    expect(drawMayor(seats, WE_DEFAULTS, "p1", seats, last)).toBe("p2");
    expect(drawMayor(seats, WE_DEFAULTS, "p3", seats, last)).toBe("p0");
  });
  it("轮流当：一直往左手边传", () => {
    let m = "p2"; const seen = [];
    for (let i = 0; i < 4; i++) { m = drawMayor(ids(4), { ...WE_DEFAULTS, mayor: "rotate" }, m, ids(4), rngOf(i + 1)); seen.push(m); }
    expect(seen).toEqual(["p3", "p0", "p1", "p2"]);
  });
  it("上任已经离开也能选出人", () => {
    expect(ids(4)).toContain(drawMayor(ids(4), { ...WE_DEFAULTS, mayor: "rotate" }, "gone", ids(4), rngOf(2)));
  });
});

describe("夜里各自看到什么", () => {
  const all: WeRole[] = ["villager", "werewolf", "seer", "fortune", "minion", "beholder", "apprentice", "mason", "mason", "thing", "werewolf"];
  it("词和身份只给该知道的人", () => {
    const s = table(all, { fortune: true });
    toDay(s);
    const see = (i: number) => secretFor(s, "p" + i)!;
    expect(all.map((_, i) => see(i).word)).toEqual(["冰箱", "冰箱", "冰箱", null, null, null, null, null, null, null, "冰箱"]);
    expect(see(3).hint).toEqual(["B", "X"]);
    expect(see(1).wolves).toEqual(["p10"]);
    expect(see(4).wolves).toEqual(["p1", "p10"]);
    expect(see(5).known!.map((k) => k.role)).toEqual(["seer", "fortune", "apprentice"]);
    expect(see(7).masons).toEqual(["p8"]);
    expect(see(9).tapped).toBe("p10");
    expect(see(10).tappedBy).toEqual([{ id: "p9", side: "right" }]);
    for (const i of [0, 2, 3, 6]) { expect(see(i).wolves).toBeNull(); expect(see(i).known).toBeNull(); }
    expect(secretFor(s, "nobody")).toBeNull();
  });
  it("天黑选词时，词只有村长看得到", () => {
    const s = table(["villager", "werewolf", "seer", "thing"]);
    go(s, "p0", { type: "PICK_WORD", index: 1 });
    expect(s.phase).toBe("word");
    expect(["p0", "p1", "p2"].map((id) => secretFor(s, id)!.word)).toEqual(["苹果", null, null]);
  });
  it("学徒只在村长是先知 / 算命师时接替", () => {
    const a = table(["seer", "werewolf", "apprentice", "villager"]); toDay(a);
    expect(secretFor(a, "p2")).toMatchObject({ word: "冰箱", inherits: "seer" });
    expect(targets(a)).toEqual(["p2"]);
    const b = table(["fortune", "werewolf", "apprentice", "seer"]); toDay(b);
    expect(secretFor(b, "p2")).toMatchObject({ word: null, hint: ["B", "X"], inherits: "fortune" });
    expect(targets(b).sort()).toEqual(["p2", "p3"]);
    const c = table(["villager", "werewolf", "apprentice", "seer"]); toDay(c);
    expect(inherits(c)).toBeNull();
    expect(secretFor(c, "p2")).toMatchObject({ word: null, hint: null });
    expect(targets(c)).toEqual(["p3"]);
  });
  it("夜行怪没拍，时间到自动拍一边；左手边是下一位", () => {
    const s = table(["villager", "werewolf", "seer", "thing"]);
    expect(neighbours(s, "p3")).toEqual({ left: "p0", right: "p2" });
    expect(tickWe(s, 29_999, rngOf(1))).toBe(false);
    tickWe(s, 30_000, rngOf(1));
    expect(s.phase).toBe("night"); expect(s.word).not.toBe(""); expect(["p0", "p2"]).toContain(s.taps[0].target);
  });
});

describe("白天提问", () => {
  const fresh = () => { const s = table(["villager", "werewolf", "seer", "villager"]); toDay(s); return s; };
  it("一问一答，是和不是共用 36 枚，用完立刻天黑投票", () => {
    const s = fresh();
    for (let i = 0; i < 36; i++) {
      expect(s.phase).toBe("day");
      go(s, "p3", { type: "ASK", text: "第" + i + "问" });
      go(s, "p0", { type: "ANSWER", line: s.lines.at(-1)!.n, token: i % 2 ? "yes" : "no" });
    }
    expect(s.stock.yesno).toBe(0); expect(s.phase).toBe("vote"); expect(s.endedBy).toBe("tokens");
  });
  it("「可能」用完不会结束白天，也不会变成负数", () => {
    const s = fresh();
    for (let i = 0; i < 10; i++) go(s, "p0", { type: "ANSWER_VOICE", player: "p3", token: "maybe" });
    const before = s.lines.length;
    expect(() => go(s, "p0", { type: "ANSWER_VOICE", player: "p3", token: "maybe" })).toThrow(/用完/);
    expect(s.lines).toHaveLength(before); expect(s.stock.maybe).toBe(0); expect(s.phase).toBe("day");
  });
  it("点错可以改，标记数量跟着退回", () => {
    const s = fresh();
    go(s, "p1", { type: "ASK", text: "能吃吗" });
    const n = s.lines[0].n;
    go(s, "p0", { type: "ANSWER", line: n, token: "yes" }); go(s, "p0", { type: "ANSWER", line: n, token: "yes" });
    expect(s.stock.yesno).toBe(35);
    go(s, "p0", { type: "ANSWER", line: n, token: "no" }); expect(s.stock.yesno).toBe(35);
    go(s, "p0", { type: "ANSWER", line: n, token: "maybe" });
    expect(s.stock).toMatchObject({ yesno: 36, maybe: 9 }); expect(s.lines[0].changed).toBe(true);
  });
  it("同时只能有一个没回答的问题，可以撤回", () => {
    const s = fresh();
    go(s, "p1", { type: "ASK", text: "是动物吗" });
    expect(() => go(s, "p1", { type: "ASK", text: "是植物吗" })).toThrow(/还没回答/);
    go(s, "p1", { type: "UNASK" }); go(s, "p1", { type: "ASK", text: "是植物吗" });
    expect(s.lines.map((l) => l.text)).toEqual(["是植物吗"]);
  });
  it("村长不能提问、说话；别人不能回答", () => {
    const s = fresh();
    expect(() => go(s, "p0", { type: "ASK", text: "啊" })).toThrow();
    expect(() => go(s, "p0", { type: "SAY", text: "啊" })).toThrow(/标记/);
    expect(() => go(s, "p1", { type: "ANSWER_VOICE", player: "p2", token: "yes" })).toThrow(/村长/);
    expect(() => go(s, "p0", { type: "ANSWER_VOICE", player: "p0", token: "yes" })).toThrow();
    expect(() => go(s, "p0", { type: "ANSWER_VOICE", player: "p1", token: "bad" })).toThrow();
    expect(() => applyWe(s, "p1", { type: "SAY", text: "旧", match: 0 } as WeAction, 0, rngOf(1))).toThrow(/更新/);
  });
  it("开口问的可以事后补记：空着的谁都能记，记好的只有提问人和记的人能改", () => {
    const s = fresh(), note = (id: string, line: number, text: string) => go(s, id, { type: "NOTE", line, text });
    go(s, "p0", { type: "ANSWER_VOICE", player: "p1", token: "no" });
    const line = s.lines[0], stock = { ...s.stock };
    expect(() => note("p0", line.n, "能吃吗")).toThrow(/村长/);
    expect(() => note("p2", line.n, "  ")).toThrow(/问了什么/);
    expect(() => note("p2", 999, "能吃吗")).toThrow(/没有/);
    note("p2", line.n, " 能吃吗 "); expect(line).toMatchObject({ by: "p1", text: "能吃吗", noted: "p2", answer: "no" });
    expect(() => note("p3", line.n, "乱写")).toThrow(/已经有人/);
    note("p2", line.n, "能直接吃吗"); note("p1", line.n, "能生吃吗");
    expect(line).toMatchObject({ text: "能生吃吗", noted: "p1" }); expect(() => note("p2", line.n, "乱写")).toThrow(/已经有人/);
    go(s, "p0", { type: "ANSWER", line: line.n, token: "yes" }); expect(line).toMatchObject({ text: "能生吃吗", answer: "yes" });
    expect(s.stock).toEqual(stock); expect(s.lines).toHaveLength(1);
    go(s, "p1", { type: "ASK", text: "是动物吗" }); expect(() => note("p2", s.lines[1].n, "乱写")).toThrow(/打字/);
    runOut(s); expect(() => note("p1", line.n, "晚了")).toThrow(/白天/);
  });
  it("差远了和很接近各一次", () => {
    const s = fresh();
    go(s, "p0", { type: "FAR" }); expect(() => go(s, "p0", { type: "FAR" })).toThrow();
    go(s, "p0", { type: "ANSWER_VOICE", player: "p1", token: "close" });
    expect(() => go(s, "p0", { type: "ANSWER_VOICE", player: "p2", token: "close" })).toThrow();
    expect(s.stock.yesno).toBe(36);
  });
});

describe("猜中以后", () => {
  it("狼人指中先知，狼人赢；没指中或超时，村民赢", () => {
    for (const [target, winner] of [["p2", "wolves"], ["p3", "village"], [null, "village"]] as const) {
      const s = table(["villager", "werewolf", "seer", "villager"]); toDay(s); guess(s, "p3");
      expect(s.phase).toBe("hunt");
      if (target) go(s, "p1", { type: "HUNT", target }); else tickWe(s, s.deadline!, rngOf(1));
      expect(s.outcome).toMatchObject({ winner });
    }
  });
  it("两只狼各指一人，一个指中就够；爪牙不能指", () => {
    const s = table(["villager", "werewolf", "seer", "werewolf", "minion", "fortune", "villager"]); toDay(s); guess(s, "p6");
    expect(() => go(s, "p4", { type: "HUNT", target: "p2" })).toThrow();
    expect(() => go(s, "p1", { type: "HUNT", target: "p3" })).toThrow();
    go(s, "p1", { type: "HUNT", target: "p6" }); expect(s.phase).toBe("hunt");
    expect(() => go(s, "p1", { type: "HUNT", target: "p2" })).toThrow();
    go(s, "p3", { type: "HUNT", target: "p5" });
    expect(s.outcome).toMatchObject({ winner: "wolves", reason: "found" });
  });
  it("学徒接替后，指中当村长的先知不算", () => {
    const s = table(["seer", "werewolf", "apprentice", "villager"]); toDay(s); guess(s, "p3");
    go(s, "p1", { type: "HUNT", target: "p0" }); expect(s.outcome!.winner).toBe("village");
  });
  it("狼人当村长也能指认", () => {
    const s = table(["werewolf", "villager", "seer", "villager"]); toDay(s); guess(s, "p1");
    go(s, "p0", { type: "HUNT", target: "p2" }); expect(s.outcome!.winner).toBe("wolves");
  });
});

describe("没猜中投票", () => {
  const vote = (s: WeState, picks: string[]) => picks.forEach((t, i) => t && go(s, "p" + i, { type: "VOTE", target: "p" + t }));
  const roles: WeRole[] = ["villager", "werewolf", "seer", "villager", "minion"];
  const start = () => { const s = table(roles); toDay(s); runOut(s); return s; };
  it("最高票里有狼人或爪牙，村民赢；否则狼人赢", () => {
    let s = start(); vote(s, ["1", "2", "1", "1", "2"]); expect(s.outcome).toMatchObject({ winner: "village", reason: "caught", shown: ["p1"] });
    s = start(); vote(s, ["4", "4", "4", "1", "0"]); expect(s.outcome).toMatchObject({ winner: "village", shown: ["p4"] });
    s = start(); vote(s, ["3", "3", "3", "1", "3"]); expect(s.outcome).toMatchObject({ winner: "wolves", reason: "wrong" });
  });
  it("最高票并列都翻开，有一个是狼就算抓到", () => {
    const s = start(); vote(s, ["1", "3", "1", "2", "3"]);
    expect(s.outcome).toMatchObject({ winner: "village", shown: ["p1", "p3"] });
  });
  it("每人正好一票，狼人赢；没人投票也是狼人赢", () => {
    let s = start(); vote(s, ["1", "2", "3", "4", "0"]); expect(s.outcome).toMatchObject({ winner: "wolves", reason: "circle" });
    s = start(); tickWe(s, s.deadline!, rngOf(1)); expect(s.outcome).toMatchObject({ winner: "wolves", reason: "novote" });
  });
  it("不能投自己，投了不能改；有人没投，时间到照样开票", () => {
    const s = start();
    expect(() => go(s, "p1", { type: "VOTE", target: "p1" })).toThrow();
    go(s, "p2", { type: "VOTE", target: "p1" }); expect(() => go(s, "p2", { type: "VOTE", target: "p3" })).toThrow();
    tickWe(s, s.deadline!, rngOf(1)); expect(s.outcome!.winner).toBe("village");
  });
  it("时间刚到就猜中：没人投票前村长可以补判", () => {
    const s = start(), at = s.lateUntil! - 1;
    expect(() => go(s, "p1", { type: "LATE_CORRECT", player: "p2" }, at)).toThrow();
    const late = structuredClone(s); expect(() => go(late, "p0", { type: "LATE_CORRECT", player: "p3" }, at + 1)).toThrow(/时间/);
    const voted = structuredClone(s); go(voted, "p1", { type: "VOTE", target: "p2" }); expect(() => go(voted, "p0", { type: "LATE_CORRECT", player: "p3" }, at)).toThrow();
    go(s, "p0", { type: "LATE_CORRECT", player: "p3" }, at); expect(s).toMatchObject({ phase: "hunt", guesser: "p3" });
  });
  it("房主可以作废一局，没有输赢", () => {
    const s = start(); abortWe(s); expect(s.outcome).toMatchObject({ winner: null, reason: "abort" }); expect(() => abortWe(s)).toThrow();
  });
});

describe("分身怪", () => {
  const night = (roles: WeRole[], target: string, more?: (s: WeState) => void) => {
    const s = table(roles, { doppel: true }), d = s.seats.find((id) => s.roles[id] === "doppel")!;
    go(s, d, { type: "COPY", target });
    go(s, "p0", { type: "PICK_WORD", index: 0 });
    more?.(s); expect(s.phase).toBe("night");
    return s;
  };
  const dawn = (s: WeState) => { s.seats.forEach((id) => go(s, id, { type: "READY" })); return s; };
  it("没偷看之前天不会亮，同伴名单也先不给", () => {
    const s = table(["villager", "werewolf", "seer", "doppel", "villager"], { doppel: true });
    go(s, "p0", { type: "PICK_WORD", index: 0 }); expect(s.phase).toBe("word");
    expect(secretFor(s, "p1")).toMatchObject({ wolves: null, pending: true }); expect(secretFor(s, "p2")!.pending).toBe(false);
    expect(() => go(s, "p1", { type: "COPY", target: "p2" })).toThrow(/分身怪/); expect(() => go(s, "p3", { type: "COPY", target: "p3" })).toThrow();
    go(s, "p3", { type: "COPY", target: "p1" }); expect(s.phase).toBe("night");
    expect(() => go(s, "p3", { type: "COPY", target: "p2" })).toThrow();
    expect(secretFor(s, "p1")).toMatchObject({ wolves: ["p3"], pending: false });
  });
  it("变成狼人：知道词、互相认识、能指认，被投出去算抓到狼", () => {
    const roles: WeRole[] = ["villager", "werewolf", "seer", "doppel", "villager"];
    let s = dawn(night(roles, "p1"));
    expect(secretFor(s, "p3")).toMatchObject({ role: "doppel", copied: { id: "p1", role: "werewolf" }, word: "冰箱", wolves: ["p1"] });
    guess(s, "p4"); go(s, "p1", { type: "HUNT", target: "p4" }); expect(s.phase).toBe("hunt");
    expect(() => go(s, "p1", { type: "HUNT", target: "p3" })).toThrow();
    go(s, "p3", { type: "HUNT", target: "p2" }); expect(s.outcome).toMatchObject({ winner: "wolves", winners: ["p1", "p3"] });
    expect(s.outcome!.roles[3]).toEqual({ id: "p3", role: "werewolf", doppel: true });
    s = dawn(night(roles, "p1")); runOut(s); for (const id of ["p0", "p2", "p4"]) go(s, id, { type: "VOTE", target: "p3" }); tickWe(s, s.deadline!, rngOf(1));
    expect(s.outcome).toMatchObject({ winner: "village", reason: "caught" });
  });
  it("变成先知、算命师：拿到同样的线索，也会被狼人找", () => {
    let s = dawn(night(["villager", "werewolf", "seer", "doppel", "villager"], "p2"));
    expect(secretFor(s, "p3")!.word).toBe("冰箱"); expect(targets(s)).toEqual(["p2", "p3"]);
    s = dawn(night(["villager", "werewolf", "fortune", "doppel"], "p2"));
    expect(secretFor(s, "p3")).toMatchObject({ word: null, hint: ["B", "X"] }); expect(targets(s)).toEqual(["p2", "p3"]);
  });
  it("变成学徒：村长是先知时才接替", () => {
    let s = dawn(night(["seer", "werewolf", "apprentice", "doppel"], "p2"));
    expect(secretFor(s, "p3")).toMatchObject({ word: "冰箱", inherits: "seer" }); expect(targets(s)).toEqual(["p2", "p3"]);
    s = dawn(night(["villager", "werewolf", "apprentice", "doppel", "seer"], "p2"));
    expect(secretFor(s, "p3")!.word).toBeNull(); expect(targets(s)).toEqual(["p4"]);
  });
  it("变成爪牙、魔眼、石匠：和原来那位互相认得", () => {
    const roles: WeRole[] = ["villager", "werewolf", "seer", "doppel", "minion", "beholder", "mason", "mason", "villager"];
    let s = night(roles, "p4"); expect(secretFor(s, "p3")).toMatchObject({ wolves: ["p1"], pals: ["p4"], word: null }); expect(secretFor(s, "p4")!.pals).toEqual(["p3"]);
    s = night(roles, "p5"); expect(secretFor(s, "p3")).toMatchObject({ known: [{ id: "p2", role: "seer" }], pals: ["p5"] });
    s = night(roles, "p6"); expect(secretFor(s, "p7")!.masons).toEqual(["p3", "p6"]); expect(secretFor(s, "p3")!.masons).toEqual(["p6", "p7"]);
  });
  it("变成夜行怪：自己也要拍一下邻居，两个人都拍完才天亮", () => {
    const s = table(["villager", "werewolf", "seer", "doppel", "thing"], { doppel: true, thing: true });
    go(s, "p0", { type: "PICK_WORD", index: 0 }); go(s, "p3", { type: "COPY", target: "p4" }); go(s, "p4", { type: "TAP", side: "left" }); expect(s.phase).toBe("word");
    expect(secretFor(s, "p3")!.neighbours).toEqual({ left: "p4", right: "p2" });
    go(s, "p3", { type: "TAP", side: "right" }); expect(s.phase).toBe("night"); expect(secretFor(s, "p2")!.tappedBy).toEqual([{ id: "p3", side: "left" }]);
  });
  it("分身怪当村长：先偷看再选词；变成先知时学徒接替他", () => {
    const s = table(["doppel", "werewolf", "seer", "apprentice"], { doppel: true });
    expect(() => go(s, "p0", { type: "PICK_WORD", index: 0 })).toThrow(/偷看/);
    go(s, "p0", { type: "COPY", target: "p2" }); go(s, "p0", { type: "PICK_WORD", index: 0 }); dawn(s);
    expect(inherits(s)).toBe("seer"); expect(targets(s)).toEqual(["p2", "p3"]);
  });
  it("时间到没偷看，随机看一个人", () => {
    const s = table(["villager", "werewolf", "seer", "doppel"], { doppel: true });
    tickWe(s, s.deadline!, rngOf(2)); expect(s.phase).toBe("night"); expect(s.copy!.target).not.toBe("p3");
  });
});

describe("极速局", () => {
  it("时间减半；狼人挑的字每次出现都公开，没挑完不能睡", () => {
    const s = table(["villager", "werewolf", "seer", "werewolf"], { speed: true }, "天天 向上");
    go(s, "p0", { type: "PICK_WORD", index: 0 }); expect(secretFor(s, "p1")!.mustClue).toBe(true); expect(secretFor(s, "p2")!.mustClue).toBe(false);
    expect(() => go(s, "p1", { type: "READY" })).toThrow(/挑一个字/); expect(() => go(s, "p2", { type: "CLUE", index: 0 })).toThrow(); expect(() => go(s, "p1", { type: "CLUE", index: 2 })).toThrow();
    go(s, "p1", { type: "CLUE", index: 1 }); expect(() => go(s, "p3", { type: "CLUE", index: 0 })).toThrow(/同伴/); expect(secretFor(s, "p3")!.mustClue).toBe(false);
    s.seats.forEach((id) => go(s, id, { type: "READY" }));
    expect(maskOf(s)).toEqual(["天", "天", " ", null, null]); expect(s.deadline! - 1000 - 3000).toBe(dayMs(s.settings)); expect(dayMs(s.settings)).toBe(120_000);
  });
  it("没人挑就随机公开一个字；词都在三个字以上", () => {
    const s = table(["villager", "werewolf", "seer"], { speed: true }); tickWe(s, 30_000, rngOf(1)); tickWe(s, s.deadline!, rngOf(1));
    expect(maskOf(s)!.filter(Boolean)).toHaveLength(1);
    for (let level = 0; level < 4; level++) for (let i = 1; i < 60; i++) expect(chooseWords(level, "seer", [], rngOf(i), 3).every((w) => Array.from(w).length >= 3)).toBe(true);
    for (const g of WE_ALL) expect(g.filter((w) => Array.from(w).length >= 3).length).toBeGreaterThan(120);
  });
});

describe("双人局", () => {
  /** p0 村长 */
  const two = (a: WeRole, b: WeRole, extra: WeRole) => { const s = table([a, b]); s.extra = extra; toDay(s); return s; };
  it("固定三张牌，发两张、扣一张", () => {
    const { deck } = buildDeck(2, { ...WE_DEFAULTS, minion: true, doppel: true }); expect([...deck].sort()).toEqual(["seer", "villager", "werewolf"]);
    expect(buildDeck(2, { ...WE_DEFAULTS, seer: false, fortune: true }).deck).toContain("fortune");
    const s = startWe(["a", "b"], WE_DEFAULTS, 1, "a", () => ["冰箱"], 0, rngOf(4)); expect([s.roles.a, s.roles.b, s.extra].sort()).toEqual(["seer", "villager", "werewolf"]);
  });
  it("猜中：狼人指对先知在哪里就赢，指错对方赢；狼人牌在桌上两人都赢", () => {
    let s = two("werewolf", "seer", "villager"); guess(s, "p1"); go(s, "p0", { type: "HUNT", target: "p1" }); expect(s.outcome!.winners).toEqual(["p0"]);
    s = two("werewolf", "villager", "seer"); guess(s, "p1"); go(s, "p0", { type: "HUNT", target: WE_TABLE }); expect(s.outcome!.winners).toEqual(["p0"]);
    s = two("werewolf", "villager", "seer"); guess(s, "p1"); go(s, "p0", { type: "HUNT", target: "p1" }); expect(s.outcome!.winners).toEqual(["p1"]);
    s = two("villager", "seer", "werewolf"); guess(s, "p1"); expect(s.phase).toBe("finished"); expect(s.outcome).toMatchObject({ reason: "free", winners: ["p0", "p1"] });
  });
  it("没猜中：指对狼人的赢，狼人没被指到就赢", () => {
    const end = (s: WeState, a: string, b: string) => { runOut(s); go(s, "p0", { type: "VOTE", target: a }); go(s, "p1", { type: "VOTE", target: b }); return s.outcome!.winners; };
    expect(end(two("villager", "werewolf", "seer"), "p1", "p0")).toEqual(["p0"]);
    expect(end(two("villager", "werewolf", "seer"), WE_TABLE, "p0")).toEqual(["p1"]);
    expect(end(two("villager", "seer", "werewolf"), WE_TABLE, WE_TABLE)).toEqual(["p0", "p1"]);
    expect(end(two("villager", "seer", "werewolf"), WE_TABLE, "p0")).toEqual(["p0"]);
    expect(end(two("villager", "seer", "werewolf"), "p1", "p0")).toEqual([]);
    const s = two("villager", "seer", "werewolf"); runOut(s); tickWe(s, s.deadline!, rngOf(1)); expect(s.outcome!.winners).toEqual([]);
  });
  it("三人以上不能指桌上的牌", () => {
    const s = table(["villager", "werewolf", "seer"]); toDay(s); runOut(s); expect(() => go(s, "p0", { type: "VOTE", target: WE_TABLE })).toThrow();
  });
});

describe("德文版双人局", () => {
  const german = (role: WeRole) => {
    const s = startWe(["p0", "p1"], { ...WE_DEFAULTS, duo: "de" }, 1, "p0", () => ["冰箱"], 0, rngOf(3));
    s.roles.p1 = role; s.extra = role === "werewolf" ? "villager" : "werewolf"; toDay(s); return s;
  };
  it("村长一定是好人，提问的人和桌上各一张", () => {
    for (let i = 1; i < 30; i++) { const s = startWe(["a", "b"], { ...WE_DEFAULTS, duo: "de" }, 1, "b", () => ["冰箱"], 0, rngOf(i)); expect(s.roles.b).toBe("villager"); expect([s.roles.a, s.extra].sort()).toEqual(["villager", "werewolf"]); }
    expect(secretFor(german("werewolf"), "p1")!.word).toBe("冰箱"); expect(secretFor(german("villager"), "p1")!.word).toBeNull();
  });
  it("猜中：村民两人都赢，狼人说出来就输", () => {
    let s = german("villager"); guess(s, "p1"); expect(s.outcome).toMatchObject({ reason: "free", winners: ["p0", "p1"] });
    s = german("werewolf"); guess(s, "p1"); expect(s.outcome).toMatchObject({ reason: "slip", winners: ["p0"] });
  });
  it("没猜中：村长判断对方身份，对了好人赢，错了狼人赢", () => {
    const judge = (role: WeRole, target: string) => { const s = german(role); runOut(s); expect(() => go(s, "p1", { type: "VOTE", target: "p0" })).toThrow(/村长/); go(s, "p0", { type: "VOTE", target }); return s.outcome!.winners; };
    expect(judge("werewolf", "p1")).toEqual(["p0"]); expect(judge("werewolf", WE_TABLE)).toEqual(["p1"]);
    expect(judge("villager", WE_TABLE)).toEqual(["p0", "p1"]); expect(judge("villager", "p1")).toEqual([]);
    const s = german("werewolf"); runOut(s); tickWe(s, s.deadline!, rngOf(1)); expect(s.outcome!.winners).toEqual(["p1"]);
  });
});

describe("民间身份", () => {
  const votes = (s: WeState, t: string) => { runOut(s); s.seats.forEach((id) => go(s, id, { type: "VOTE", target: id === t ? "p0" : t })); return s.outcome!; };
  it("小丑：没猜中时被投出去，只有他赢；猜中或没被投就输", () => {
    const roles: WeRole[] = ["villager", "werewolf", "seer", "jester"];
    let s = table(roles); toDay(s); expect(votes(s, "p3")).toMatchObject({ winner: "jester", winners: ["p3"] });
    s = table(roles); toDay(s); expect(votes(s, "p1").winners).toEqual(["p0", "p2"]);
    s = table(roles); toDay(s); guess(s, "p2"); go(s, "p1", { type: "HUNT", target: "p3" }); expect(s.outcome!.winners).toEqual(["p0", "p2"]);
  });
  it("长老：知道词、全村认得，狼人找他没用", () => {
    const s = table(["villager", "werewolf", "seer", "elder"]); toDay(s);
    expect(secretFor(s, "p3")!.word).toBe("冰箱"); expect(elders(s)).toEqual(["p3"]); expect(targets(s)).toEqual(["p2"]);
  });
  it("变异者：没猜中算好人，猜中就变狼人，一起指认、一起赢", () => {
    const roles: WeRole[] = ["villager", "werewolf", "seer", "mutant", "villager"];
    let s = table(roles); toDay(s); expect(secretFor(s, "p3")!.word).toBeNull(); expect(secretFor(s, "p1")!.wolves).toEqual([]);
    expect(votes(s, "p3")).toMatchObject({ winner: "wolves", winners: ["p1"] });
    s = table(roles); toDay(s); guess(s, "p4"); go(s, "p1", { type: "HUNT", target: "p0" }); expect(s.phase).toBe("hunt"); go(s, "p3", { type: "HUNT", target: "p2" });
    expect(s.outcome).toMatchObject({ winner: "wolves", winners: ["p1", "p3"] }); expect(s.outcome!.roles[3]).toEqual({ id: "p3", role: "werewolf", mutant: true });
  });
  it("低语者：只问一次没事；多问、很接近、自己猜中，个人输但好人照样赢", () => {
    const play = (tokens: string[], last = "p4") => { const s = table(["villager", "werewolf", "seer", "whisperer", "villager"]); toDay(s); for (const token of tokens) go(s, "p0", { type: "ANSWER_VOICE", player: "p3", token }); guess(s, last); go(s, "p1", { type: "HUNT", target: "p0" }); return s.outcome!.winners; };
    expect(play(["yes"])).toContain("p3"); for (const w of [play(["yes", "no"]), play(["close"]), play([], "p3")]) expect(w).toEqual(["p0", "p2", "p4"]);
  });
  it("分身怪也能变成这几种", () => {
    const s = table(["villager", "werewolf", "seer", "doppel", "jester"], { doppel: true }); go(s, "p3", { type: "COPY", target: "p4" }); go(s, "p0", { type: "PICK_WORD", index: 0 }); s.seats.forEach((id) => go(s, id, { type: "READY" }));
    expect(votes(s, "p3")).toMatchObject({ winner: "jester", winners: ["p3"] });
  });
});

describe("13–20 人", () => {
  it("村民牌只有 8 张，人多要加身份；20 人正好用完全部 20 张暗身份", () => {
    expect(buildDeck(13, WE_DEFAULTS).problem).toMatch(/再加 1 张/);
    const all = { ...WE_DEFAULTS, fortune: true, minion: true, beholder: true, apprentice: true, mason: true, thing: true, doppel: true };
    const { deck, problem } = buildDeck(20, all); expect(problem).toBeNull(); expect(deck).toHaveLength(20); expect(deck.filter((r) => r === "villager")).toHaveLength(8);
    expect(buildDeck(20, { ...all, thing: false }).problem).toMatch(/再加/);
  });
});

describe("随机整局", () => {
  it("2–20 人、各种身份组合都能打到结算，不会卡住", () => {
    let done = 0; const ends = new Set<string>();
    for (let seed = 1; seed <= 260; seed++) {
      const rng = rngOf(seed * 7919), n = 2 + rng(WE_MAX - 1);
      const st = { ...WE_DEFAULTS, day: 120, fortune: !!rng(2), minion: !!rng(2), beholder: !!rng(2), apprentice: !!rng(2), mason: !!rng(2), thing: !!rng(2), doppel: !!rng(2), speed: !!rng(2), jester: !rng(4), elder: !rng(4), mutant: !rng(4), whisperer: !rng(4), duo: rng(2) ? "en" as const : "de" as const };
      if (buildDeck(n, st).problem) continue;
      const seats = ids(n), s = startWe(seats, st, seed, seats[rng(n)], (r) => chooseWords(rng(4), r, [], rng, st.speed ? 3 : 1), 0, rng);
      let now = 0;
      for (let i = 0; i < 600 && s.phase !== "finished"; i++) {
        now += rng(1500);
        tickWe(s, now, rng);
        const who = seats[rng(n)], other = seats[rng(n)];
        const tries: Record<string, unknown>[] = [
          { type: "PICK_WORD", index: rng(4) }, { type: "TAP", side: rng(2) ? "left" : "right" }, { type: "COPY", target: other }, { type: "CLUE", index: rng(4) }, { type: "READY" }, { type: "ASK", text: "问" }, { type: "SAY", text: "说" },
          { type: "ANSWER_VOICE", player: other, token: ["yes", "no", "maybe", "close", rng(12) ? "yes" : "correct"][rng(5)] }, { type: "HUNT", target: rng(3) ? other : WE_TABLE }, { type: "VOTE", target: rng(3) ? other : WE_TABLE },
        ];
        for (const a of tries) { const copy = JSON.stringify(s); try { applyWe(s, who, { match: seed, ...a } as WeAction, now, rng); } catch { if (JSON.stringify(s) !== copy) throw new Error(`被拒绝的操作改动了牌局：${JSON.stringify(a)}`); } }
        expect(Math.min(...Object.values(s.stock))).toBeGreaterThanOrEqual(0);
      }
      while (s.phase !== "finished") tickWe(s, s.deadline!, rng);
      expect(s.outcome!.roles).toHaveLength(n); ends.add(s.outcome!.reason); done++;
    }
    expect(done).toBeGreaterThan(50); expect(ends.size).toBeGreaterThanOrEqual(4);
  }, 60_000);
});

describe("词库", () => {
  it("没有重复、没有超长，每档都够用", () => {
    const all = WE_ALL.flat(); expect(new Set(all).size).toBe(all.length);
    for (const level of WE_ALL) expect(level.length).toBeGreaterThan(200);
    expect(all.filter((w) => Array.from(w).length > 10)).toEqual([]);
    expect(WE_WORDS).toHaveLength(4);
  });
  it("每个词都能给出首字母", () => {
    expect(WE_ALL.flat().filter((w) => initials(w).includes("?"))).toEqual([]);
    expect(initials("银行")).toEqual(["Y", "H"]); expect(initials("KTV")).toEqual(["K", "T", "V"]); expect(initials("T恤")).toEqual(["T", "X"]);
  });
  it("候选四个不重复，避开用过的；先知村长不会更难，狼人村长不会更容易", () => {
    const level = (w: string) => WE_ALL.findIndex((g) => g.includes(w));
    for (let i = 1; i < 200; i++) {
      const rng = rngOf(i), used = WE_ALL[1].slice(0, 100);
      const v = chooseWords(1, "villager", used, rng); expect(new Set(v).size).toBe(4); expect(v.every((w) => level(w) === 1 && !used.includes(w))).toBe(true);
      expect(chooseWords(1, "seer", [], rng).every((w) => level(w) <= 1)).toBe(true);
      expect(chooseWords(1, "minion", [], rng).every((w) => level(w) >= 1)).toBe(true);
      expect(chooseWords(3, "werewolf", [], rng).every((w) => level(w) === 3)).toBe(true);
    }
    expect(new Set(chooseWords(0, "villager", WE_ALL[0], rngOf(4))).size).toBe(4);
  });
  it("自己写的词：换行或逗号分开，去重，太长会说明", () => {
    const words = parseCustom("火锅\n奶茶，火锅、 小 明 \n\nKTV;月亮"); expect(words).toEqual(["火锅", "奶茶", "小 明", "KTV", "月亮"]);
    expect(() => parseCustom("一二三四五六七八九十一二三")).toThrow(/太长/); expect(() => parseCustom("！！！")).toThrow(/不是词/);
    expect(new Set(chooseCustom(words, ["火锅"], rngOf(5))).size).toBe(4);
  });
});
