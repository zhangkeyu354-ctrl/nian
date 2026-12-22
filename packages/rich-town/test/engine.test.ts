import { describe, expect, it } from "vitest";
import { ALL_IDS, PROPS, STREETS, TILES } from "../src/map.ts";
import { CARDS, CHANCES, FATES, NEWS } from "../src/content.ts";
import { RULES, apply, create, income, leader, owned, rentOf, worth, type State } from "../src/engine.ts";
import { botAct } from "../src/bot.ts";

const next = (s: State) => { const d = s.pend!; if (d.k === "mini") return s.players.findIndex((_, i) => (d.who.includes(i) ? !(i in d.got) : !(i in d.bets))); if (d.k === "auction") return s.players.findIndex((_, i) => !(i in d.got)); return d.p; };
/** 清掉路上的东西，免得随机投放干扰。 */
const clean = (s: State) => { s.gods = {}; s.blocks = {}; s.chests = []; s.coins = {}; s.dest = "31"; for (const P of s.players) P.cards = []; };

describe("地图", () => {
  it("70 格都走得通，特殊格不挨着，三种走法都路过百货", () => {
    expect(ALL_IDS).toHaveLength(70); expect(PROPS).toHaveLength(47);
    for (const t of ALL_IDS) for (const n of TILES[t].next) { expect(TILES[n]).toBeTruthy(); expect(TILES[t].price > 0 || TILES[n].price > 0, `${t}→${n}`).toBe(true); }
    for (const pickSide of [[0, 0], [1, 0], [0, 1]]) { let t = "0"; const seen: string[] = []; do { const nx = TILES[t].next; t = nx[t === "5" ? pickSide[0] : t === "11" ? pickSide[1] : 0]; seen.push(t); } while (t !== "0"); expect(seen.some((x) => TILES[x].kind === "shop")).toBe(true); expect([52, 42, 30]).toContain(seen.length); }
  });
  it("内容数量和计划一致", () => { expect([CARDS.length, FATES.length, NEWS.length, CHANCES.length]).toEqual([24, 24, 16, 12]); });
});

describe("规则", () => {
  it("同街租金加在一起收，单次不超过上限", () => {
    const s = create(4, 1); s.props = {}; const S = STREETS[13]; s.props[S.tiles[0]] = { owner: 0, lv: 0 }; const one = rentOf(s, S.tiles[0]);
    s.props[S.tiles[1]] = { owner: 0, lv: 0 }; expect(rentOf(s, S.tiles[0])).toBe(one * 2); s.props[S.tiles[2]] = { owner: 1, lv: 0 }; expect(rentOf(s, S.tiles[0])).toBe(one * 2);
    for (const t of S.tiles) s.props[t] = { owner: 0, lv: 5 }; expect(rentOf(s, S.tiles[0])).toBe(RULES.rentCap);
  });
  it("每回合只能加盖一次，衰神附身不能加盖", () => {
    const s = create(4, 2), p = s.cur, t = owned(s, p)[0]; expect(apply(s, p, { a: "build", tile: t })).toBeNull(); expect(apply(s, p, { a: "build", tile: t })).toBeTruthy(); s.built = false; s.players[p].god = { id: "shuai", left: 3 }; expect(apply(s, p, { a: "build", tile: t })).toBeTruthy();
  });
  it("坏神仙碰到人就传过去", () => {
    const s = create(4, 3), p = s.cur, q = (p + 1) % 4; clean(s); s.players[q].pos = "1"; s.players[p].god = { id: "qiong", left: 3 }; s.players[p].cards = ["remote"];
    expect(apply(s, p, { a: "card", card: "remote", n: 2 })).toBeNull(); expect(s.players[q].god?.id).toBe("qiong"); expect(s.players[p].god).toBeNull();
  });
  it("护身符挡下一次攻击", () => { const s = create(4, 4), p = s.cur, q = (p + 1) % 4; clean(s); s.players[p].cards = ["frame", "frame"]; s.players[q].cards = ["shield"]; apply(s, p, { a: "card", card: "frame", to: q }); expect(s.players[q].stuck).toBe(0); apply(s, p, { a: "card", card: "frame", to: q }); expect(s.players[q].stuck).toBe(1); });
  it("走近路营业额打折", () => { const s = create(4, 5); const a = income(s, 0); s.players[0].via = "small"; expect(income(s, 0)).toBeLessThan(a); });
  it("别人不能替你操作，非法操作不改状态", () => { const s = create(4, 6), p = s.cur, b = JSON.stringify(s.players); expect(apply(s, (p + 1) % 4, { a: "roll", dice: 2 })).toBeTruthy(); expect(apply(s, p, { a: "roll", dice: 9 })).toBeTruthy(); expect(apply(s, p, { a: "stock", co: 0, n: 1000 })).toBeTruthy(); expect(JSON.stringify(s.players)).toBe(b); });
});

describe("整局", () => {
  it("2 到 8 人都能打完，不出现负数，单笔租金不超上限", () => {
    for (let n = 2; n <= 8; n++) for (let seed = 1; seed <= 12; seed++) {
      const s = create(n, seed); let g = 0;
      while (!s.over) { expect(++g).toBeLessThan(20000); const p = next(s), a = botAct(s, p); const e = apply(s, p, a); if (e) throw new Error(`${s.pend?.k} ${JSON.stringify(a)} ${e}`); for (const x of s.ev) if (x.k === "rent") expect(x.n as number).toBeLessThanOrEqual(RULES.rentCap); for (const P of s.players) if (P.cash < 0 || P.dep < 0 || P.pt < 0 || P.stocks.some((k) => k < 0)) throw new Error(JSON.stringify(P)); }
      expect(s.round).toBe(s.rounds); expect(worth(s, leader(s)[0])).toBeGreaterThan(0);
    }
  });
  it("状态能存成文字再接着玩，结果一样", () => { const a = create(4, 9); const b: State = JSON.parse(JSON.stringify(a)); const x = { a: "roll", dice: 2 }; apply(a, a.cur, x); apply(b, b.cur, x); expect(JSON.stringify(a)).toBe(JSON.stringify(b)); });
});
