import { describe, expect, it } from "vitest";
import {
  ltRanking, CUPS, HAND, REVEAL_MS, botMove, createLT, fullDeck, isTruth, reduceLT, viewForLT,
  type Card, type Command, type LTState,
} from "../src/index.ts";

type Body = Record<string, unknown> & { type: string };
function run(s: LTState, actor: number | "server", body: Body, now = 1000): LTState {
  const seq = (s.seq[String(actor)] ?? 0) + 1;
  return reduceLT(s, { ...body, actor, seq, now } as unknown as Command);
}
const c = (id: number, kind: Card["kind"]): Card => ({ id, kind });
/** 指定点单、手牌、先手和毒酒位置 */
function setup(n: number, hands: Card[][], opts: { order?: LTState["order"]; turn?: number; poison?: number[]; devil?: number } = {}): LTState {
  const s = createLT(Array.from({ length: n }, (_, i) => "P" + i), { seed: 7, seconds: 30, now: 0, mode: opts.devil !== undefined ? "devil" : "classic" });
  s.devilId = opts.devil ?? null;
  for (const h of hands) for (const x of h) if (x.id === opts.devil) x.devil = true;
  s.order = opts.order ?? "bread";
  s.turn = opts.turn ?? 0;
  hands.forEach((h, i) => (s.players[i].hand = h));
  s.players.forEach((p, i) => { p.cups = Array(CUPS).fill(false); p.cups[opts.poison?.[i] ?? 5] = true; });
  return s;
}
function playOut(s: LTState, limit = 3000): LTState {
  let now = 1000;
  for (let k = 0; k < limit && s.phase !== "FINISHED"; k++) {
    now += 10;
    if (s.phase === "REVEAL") { now = s.deadline!; s = run(s, "server", { type: "TIMEOUT" }, now); continue; }
    const m = botMove(s);
    s = run(s, s.turn, m, now);
  }
  return s;
}

describe("骗子酒馆 规则引擎", () => {
  it("牌堆 20 张：三种各 6 张，老鼠 2 张", () => {
    const d = fullDeck();
    expect(d).toHaveLength(20);
    for (const k of ["bread", "cheese", "apple"] as const) expect(d.filter((x) => x.kind === k)).toHaveLength(6);
    expect(d.filter((x) => x.kind === "rat")).toHaveLength(2);
    expect(isTruth(c(0, "rat"), "apple")).toBe(true);
  });

  it("开局：2–8 人，每人 5 张，6 杯里恰好 1 杯毒", () => {
    expect(() => createLT(["a"], { seed: 1 })).toThrow();
    expect(() => createLT(Array.from({ length: 9 }, (_, i) => "P" + i), { seed: 1 })).toThrow();
    for (const n of [2, 3, 4, 5, 8]) {
      const s = createLT(Array.from({ length: n }, (_, i) => "P" + i), { seed: n });
      expect(s.players.every((p) => p.hand.length === HAND)).toBe(true);
      expect(s.players.every((p) => p.cups.filter(Boolean).length === 1)).toBe(true);
      const ids = s.players.flatMap((p) => p.hand.map((x) => x.id));
      expect(new Set(ids).size).toBe(n * HAND);
    }
  });

  it("每轮第一手不能揭穿；一次只能出 1–3 张；不能替别人出", () => {
    let s = setup(3, [[c(0, "bread"), c(1, "apple"), c(2, "cheese"), c(3, "rat")], [c(4, "bread")], [c(5, "apple")]]);
    expect(() => run(s, 0, { type: "CALL" })).toThrow("第一手");
    expect(() => run(s, 0, { type: "PLAY", cards: [] })).toThrow();
    expect(() => run(s, 0, { type: "PLAY", cards: [0, 1, 2, 3] })).toThrow();
    expect(() => run(s, 1, { type: "PLAY", cards: [4] })).toThrow("还没轮到你");
    expect(() => run(s, 0, { type: "PLAY", cards: [4] })).toThrow("没有这张");
    s = run(s, 0, { type: "PLAY", cards: [0, 3] });
    expect(s.turn).toBe(1);
    expect(s.pile).toEqual([{ who: 0, cards: [c(0, "bread"), c(3, "rat")] }]);
  });

  it("揭穿到真话（含老鼠）：揭穿的人喝", () => {
    let s = setup(3, [[c(0, "bread"), c(3, "rat"), c(9, "apple")], [c(4, "apple")], [c(5, "apple")]], { poison: [5, 0, 5] });
    s = run(s, 0, { type: "PLAY", cards: [0, 3] });
    s = run(s, 1, { type: "CALL" });
    expect(s.phase).toBe("REVEAL");
    expect(s.reveal).toMatchObject({ caller: 1, accused: 0, lie: false, devil: false, drinks: [{ who: 1, cup: 0, poison: true }] });
    expect(s.players[1].out).toBe(true);
    expect(s.outOrder).toEqual([1]);
  });

  it("揭穿到假话：上家喝；没毒就活着，杯数加一，整场不重洗", () => {
    let s = setup(2, [[c(0, "apple"), c(1, "bread")], [c(4, "bread"), c(6, "cheese")]]);
    s = run(s, 0, { type: "PLAY", cards: [0, 1] });
    s = run(s, 1, { type: "CALL" });
    expect(s.reveal).toMatchObject({ lie: true, drinks: [{ who: 0, poison: false, cup: 0 }] });
    expect(s.players[0].drunk).toBe(1);
    expect(() => run(s, 1, { type: "PLAY", cards: [4] })).toThrow("亮牌");
    expect(() => run(s, "server", { type: "TIMEOUT" }, 1000 + REVEAL_MS - 1)).toThrow();
    const cups = s.players[0].cups.join();
    s = run(s, "server", { type: "TIMEOUT" }, 1000 + REVEAL_MS);
    expect(s.phase).toBe("PLAY");
    expect(s.round).toBe(2);
    expect(s.players[0].cups.join()).toBe(cups);
    expect(s.players[0].drunk).toBe(1);
    // 抓到说谎的人先手
    expect(s.turn).toBe(0);
    expect(s.players.every((p) => p.hand.length === HAND)).toBe(true);
  });

  it("没抓到说谎：揭穿的人的下家先手", () => {
    let s = setup(3, [[c(0, "bread"), c(9, "apple")], [c(4, "apple")], [c(5, "apple")]]);
    s = run(s, 0, { type: "PLAY", cards: [0] });
    s = run(s, 1, { type: "CALL" });
    s = run(s, "server", { type: "TIMEOUT" }, 1000 + REVEAL_MS);
    expect(s.turn).toBe(2);
  });

  it("没牌的人被跳过；只剩一人有牌时他只能揭穿", () => {
    let s = setup(3, [[c(0, "bread"), c(1, "apple")], [c(4, "apple")], [c(5, "apple"), c(6, "cheese")]]);
    s = run(s, 0, { type: "PLAY", cards: [0] });
    s = run(s, 1, { type: "PLAY", cards: [4] }); // 1 号出完
    s = run(s, 2, { type: "PLAY", cards: [5, 6] }); // 2 号出完
    expect(s.turn).toBe(0);
    const v = viewForLT(s, 0);
    expect(v.mustCall).toBe(true);
    expect(() => run(s, 0, { type: "PLAY", cards: [1] })).toThrow("只能揭穿");
    s = run(s, 0, { type: "CALL" });
    expect(s.reveal).toMatchObject({ accused: 2, lie: true, drinks: [{ who: 2 }], forced: true });
  });

  it("出局的人不再发牌也不轮到；剩一人获胜", () => {
    let s = setup(3, [[c(0, "apple")], [c(4, "apple")], [c(5, "apple")]], { poison: [0, 5, 5] });
    s = run(s, 0, { type: "PLAY", cards: [0] });
    s = run(s, 1, { type: "CALL" });
    expect(s.players[0].out).toBe(true);
    s = run(s, "server", { type: "TIMEOUT" }, 1000 + REVEAL_MS);
    // 说谎的 0 号出局了，顺延到 1 号先手
    expect(s.turn).toBe(1);
    expect(s.players[0].hand).toHaveLength(0);
    expect(s.players[1].hand).toHaveLength(HAND);
    s.players[2].cups = [true, false, false, false, false, false];
    s.players[1].hand = [c(1, s.order === "apple" ? "bread" : "apple")];
    s = run(s, 1, { type: "PLAY", cards: [1] });
    expect(s.turn).toBe(2);
    s.players[1].cups = [true, false, false, false, false, false];
    s = run(s, 2, { type: "CALL" });
    expect(s.reveal).toMatchObject({ lie: true, drinks: [{ who: 1, poison: true }] });
    s = run(s, "server", { type: "TIMEOUT" }, 1000 + REVEAL_MS);
    expect(s.phase).toBe("FINISHED");
    expect(s.winner).toBe(2);
    expect(s.outOrder).toEqual([0, 1]);
  });

  it("超时：替当前玩家出牌；只剩自己有牌时替他揭穿", () => {
    let s = setup(2, [[c(0, "bread"), c(1, "apple")], [c(4, "apple")]]);
    s.deadline = 2000;
    expect(() => run(s, "server", { type: "TIMEOUT" }, 1999)).toThrow();
    s = run(s, "server", { type: "TIMEOUT" }, 2000);
    expect(s.pile).toHaveLength(1);
    expect(s.events[0]).toMatchObject({ t: "PLAY", who: 0, auto: true });
    s = run(s, 1, { type: "PLAY", cards: [4] });
    expect(s.turn).toBe(0);
    s = run(s, "server", { type: "TIMEOUT" }, s.deadline!);
    expect(s.phase).toBe("REVEAL");
    expect(s.reveal?.forced).toBe(true);
  });

  it("画面隐私：看不到别人的手牌、桌上的牌和毒酒位置", () => {
    let s = createLT(["a", "b", "c"], { seed: 3, now: 0 });
    const t = s.turn;
    s = run(s, t, { type: "PLAY", cards: [s.players[t].hand[0].id] });
    const other = (t + 1) % 3;
    const v = viewForLT(s, other);
    const json = JSON.stringify(v);
    expect(v.hand).toEqual(s.players[other].hand);
    expect(v.pile).toEqual([{ who: t, n: 1 }]);
    expect(json).not.toContain("cups");
    for (const id of s.players[t].hand.map((x) => x.id)) expect(v.hand.some((x) => x.id === id)).toBe(false);
    expect(v.players.every((p) => p.poisonAt === null)).toBe(true);
    expect(JSON.stringify(v.events)).not.toContain("kind");
  });

  it("命令序号重复会被拒绝", () => {
    const s = setup(2, [[c(0, "bread")], [c(4, "apple")]]);
    const ok = reduceLT(s, { type: "PLAY", actor: 0, seq: 1, now: 1, cards: [0] });
    expect(() => reduceLT(ok, { type: "CALL", actor: 1, seq: 0, now: 2 })).toThrow("顺序");
  });

  it("恶魔牌：只能单独出；翻开时除了出牌的人，揭穿者和手里有牌的人都喝", () => {
    const hands = [[c(0, "bread"), c(1, "apple")], [c(4, "apple"), c(9, "cheese")], [c(5, "apple")], [c(6, "cheese"), c(7, "apple")]];
    let s = setup(4, hands, { devil: 0, poison: [5, 0, 5, 5] });
    expect(() => run(s, 0, { type: "PLAY", cards: [0, 1] })).toThrow("单独");
    s = run(s, 0, { type: "PLAY", cards: [0] });
    s = run(s, 1, { type: "PLAY", cards: [4, 9] });
    s = run(s, 2, { type: "PLAY", cards: [5] }); // 2 号出完
    s = run(s, 3, { type: "PLAY", cards: [6] });
    // 0 号的恶魔牌早被压在下面，只能揭穿上家（3 号）：普通揭穿
    s = run(s, 0, { type: "CALL" });
    expect(s.reveal).toMatchObject({ devil: false, lie: true, drinks: [{ who: 3 }] });

    let d = setup(4, [[c(0, "bread"), c(1, "apple")], [c(4, "apple"), c(9, "cheese")], [c(5, "apple")], [c(6, "cheese")]], { devil: 0, turn: 3, poison: [5, 0, 5, 5] });
    d = run(d, 3, { type: "PLAY", cards: [6] }); // 3 号出完
    d = run(d, 0, { type: "PLAY", cards: [0] }); // 恶魔牌
    d = run(d, 1, { type: "CALL" });
    // 喝：揭穿者 1 号、手里还有牌的 2 号；出牌的 0 号和没牌的 3 号不喝
    expect(d.reveal).toMatchObject({ devil: true, lie: false, caller: 1, accused: 0 });
    expect(d.reveal!.drinks.map((x) => x.who)).toEqual([1, 2]);
    expect(d.players[1].out).toBe(true);
    expect(d.players[2].drunk).toBe(1);
    expect(d.players[0].drunk).toBe(0);
    expect(d.players[3].drunk).toBe(0);
  });

  it("恶魔牌：剩 2 人时不生效；经典模式没有恶魔牌", () => {
    const two = createLT(["a", "b"], { seed: 5, mode: "devil" });
    expect(two.devilId).toBeNull();
    const three = createLT(["a", "b", "c"], { seed: 5, mode: "devil" });
    expect(three.devilId).not.toBeNull();
    expect(fullDeck(three.comp).find((x) => x.id === three.devilId)!.kind).toBe(three.order);
    const holder = three.players.find((p) => p.hand.some((x) => x.id === three.devilId));
    if (holder) expect(holder.hand.find((x) => x.id === three.devilId)!.devil).toBe(true);
    const v = viewForLT(three, 0);
    expect(v.devilActive).toBe(true);
    expect(createLT(["a", "b", "c"], { seed: 5 }).devilId).toBeNull();
  });

  it("按人数组牌：每人 5 张、正好发完、A/K/Q 张数相同、id 不重复", () => {
    for (let n = 2; n <= 8; n++) {
      const s = createLT(Array.from({ length: n }, (_, i) => "P" + i), { seed: 3, mode: n >= 3 ? "devil" : "classic" });
      const ids = s.players.flatMap((p) => p.hand.map((c) => c.id));
      expect(ids).toHaveLength(5 * n);
      expect(new Set(ids).size).toBe(5 * n);
      expect(s.comp!.each * 3 + s.comp!.rats).toBe(5 * n);
      expect(viewForLT(s, 0).comp).toEqual(s.comp);
      if (n >= 3) expect(s.players.flatMap((p) => p.hand).filter((c) => c.devil)).toHaveLength(1);
    }
    expect(createLT(["a", "b", "c", "d", "e"], { seed: 3 }).comp).toEqual({ each: 7, rats: 4 });
    expect(() => createLT(Array.from({ length: 9 }, (_, i) => "P" + i), { seed: 1 })).toThrow("8");
  });

  it("人机能把 2～8 人局打完（经典和恶魔牌），所有不变量成立", () => {
    for (let seed = 1; seed <= 140; seed++) {
      const n = 2 + (seed % 7);
      const mode = seed % 2 ? "devil" : "classic";
      const s = playOut(createLT(Array.from({ length: n }, (_, i) => "P" + i), { seed, now: 0, mode }));
      expect(s.phase).toBe("FINISHED");
      expect(s.winner).not.toBeNull();
      expect(s.outOrder).toHaveLength(n - 1);
      expect(new Set(s.outOrder).size).toBe(n - 1);
      expect(s.players.filter((p) => !p.out)).toHaveLength(1);
      for (const p of s.players) expect(p.drunk).toBeLessThanOrEqual(CUPS);
      for (const i of s.outOrder) expect(s.players[i].cups[s.players[i].drunk - 1]).toBe(true);
    }
  });
});

describe("叫骰",()=>{
  it("暗骰只给本人，开骰公开总数，禁止降叫和跨模式操作",()=>{
    const s=createLT(["a","b","c"],{mode:"dice",seed:2});
    const t=run(s,s.turn,{type:"BID",count:3,face:4});
    const view=viewForLT(t,1);
    expect(view.dice).toEqual(t.dice![1]);
    expect(viewForLT(t,-1).dice).toEqual([]);
    expect(view.reveal).toBeNull();
    expect(view.hand).toEqual([]);
    for(const [count,face] of [[2,6],[3,4],[16,1],[4,7],[4.5,1]]) expect(()=>run(t,t.turn,{type:"BID",count,face})).toThrow();
    expect(()=>run(t,t.turn,{type:"PLAY",cards:[0]})).toThrow();
    const r=run(t,t.turn,{type:"CALL"});
    const hits=t.dice!.flat().filter(d=>d===4).length;
    expect(r.reveal?.hits).toBe(hits);
    expect(r.reveal?.lie).toBe(hits<3);
    expect(viewForLT(r,0).reveal?.rolls).toEqual(s.dice);
  });
  it("两到八人超时代打能结算",()=>{
    for(let n=2;n<=8;n++) {
      let s=createLT(Array.from({length:n},(_,i)=>String(i)),{mode:"dice",seed:n,seconds:30});
      for(let i=0;i<1500 && s.phase!=="FINISHED";i++) s=run(s,"server",{type:"TIMEOUT"},s.deadline!);
      expect(s.phase).toEqual("FINISHED");
      expect(s.outOrder).toHaveLength(n-1);
    }
  });
});

it("同一轮出局的酒客并列，较早出局的名次顺延", () => {
  expect(ltRanking({winner: 0, outOrder: [1, 2, 3], outRound: {1: 2, 2: 3, 3: 3}}))
    .toEqual([{seat:0,rank:1},{seat:3,rank:2},{seat:2,rank:2},{seat:1,rank:4}]);
});
