import { describe, expect, it } from "vitest";
import { MAPS, STREETS, TILES } from "../src/map.ts";
import { CARD, CARDS, CHANCES, FATES, FREE, LOOKS, MINIS, NEWS, PUBLIC, SALE, TOOLS } from "../src/content.ts";
import { inReach, inside, firmOf, showAt, soonText, ahead, halted, chairman, barred, place, turnOrder, targetOf, maxDice, upCost, buyCost, lottoOpen, RULES, alive, chainRent, rentFor, waiting, mindScores, apply, create as begin, income, leader, owned, rentOf, worth, type Mode, type State, asleep } from "../src/engine.ts";
import type { CardId, GodId, RoleId } from "../src/content.ts";
import { TUG, openTable, playTable, tugAt } from "../src/table.ts";
import { botAct, setRandom } from "../src/bot.ts";
import { PIECE, SCENE } from "../trial/stage/yard.ts";
import { SPOTS } from "../trial/stage/spots.ts";

/** 开局没有地，测试时先给每人四块便宜的。 */
const create = (...a: Parameters<typeof begin>) => { const s = begin(...a), l = MAPS[s.map].props.filter((t) => TILES[t].kind === "lot" && TILES[t].price <= 1800); for (let i = 0; i < s.n * 4 && l[i * 1]; i++) s.props[l[i]] = { owner: i % s.n, lv: 0 }; return s; };
const next = (s: State) => waiting(s)[0];
/** 清掉路上的东西，免得随机投放干扰。 */
const clean = (s: State) => { s.gods = {}; s.blocks = {}; s.pets = {}; s.npcs = {}; s.chests = []; s.gifts = []; s.crooks = []; s.coins = {}; s.dest = "31"; s.closed = s.cut = null; for (const P of s.players) P.cards = []; };

describe("地图", () => {
  it("两张地图都走得通，至少 40 块地，特殊格不挨着，三种走法都路过百货", () => {
    expect(MAPS.map((M) => [M.tiles.length, M.props.length])).toEqual([[78, 50], [79, 52]]);
    for (const M of MAPS) {
      for (const t of M.tiles) for (const n of TILES[t].next) expect(TILES[t].price > 0 || TILES[n].price > 0, `${t}→${n}`).toBe(true);
      const len = ["", "small", "mid"].map((v) => { let t = M.start, shop = false, n = 0; do { const nx = TILES[t].next; t = nx.find((x) => v && M.via[x] === v) ?? nx[0]; shop ||= TILES[t].kind === "shop"; n++; } while (t !== M.start); expect(shop).toBe(true); return n; }); expect(len).toEqual(M.id ? [66, 28, 40] : [58, 34, 46]);
    }
  });
  it("内容数量和站长挑的一致", () => { expect([CARDS.length, FATES.length, NEWS.length, CHANCES.length, MINIS.length]).toEqual([52, 24, 26, 12, 32]); });
});

describe("规则", () => {
  it("同街租金加在一起收，单次不超过上限", () => {
    const s = create(4, 1); s.props = {}; const S = STREETS[13]; s.props[S.tiles[0]] = { owner: 0, lv: 0 }; const one = rentOf(s, S.tiles[0]);
    s.props[S.tiles[1]] = { owner: 0, lv: 0 }; expect(rentOf(s, S.tiles[0])).toBe(one * 2); s.props[S.tiles[2]] = { owner: 1, lv: 0 }; expect(rentOf(s, S.tiles[0])).toBe(one * 2);
    for (const t of S.tiles) s.props[t] = { owner: 0, lv: 5 }; expect(rentOf(s, S.tiles[0])).toBe(RULES.rentCap);
  });
  const duo = (seed: number, mine: string[], his: string[]) => { const s = create(4, seed), p = s.cur, q = (p + 1) % 4; clean(s); s.players[p].cards = mine as never; s.players[q].cards = his as never; for (const P of s.players) P.pet = P.god = null; return { s, p, q, P: s.players[p], Q: s.players[q] }; };
  it("只有走到自己的地才能盖，一次一层，衰神附身不能盖，福神多送一层", () => {
    const g = duo(2, ["remote"], []), { s, p, P } = g; s.props = { "1": { owner: p, lv: 0 }, "4": { owner: p, lv: 0 } }; expect(apply(s, p, { a: "build", tile: "4" })).toBeTruthy(); expect(s.props["4"].lv).toBe(0);
    expect(apply(s, p, { a: "card", card: "remote", n: 1 })).toBeNull(); expect(s.pend).toMatchObject({ k: "build", p, tile: "1" }); expect(apply(s, p, { a: "build", n: 2 })).toBeTruthy(); expect(apply(s, p, { a: "build", type: "chain" })).toBeNull(); expect(s.props["1"]).toEqual({ owner: p, lv: 1 }); expect(P.cash).toBeLessThan(RULES.cash);
    for (const id of ["shuai", "shuai2"] as const) { const h = duo(2, ["remote"], []); h.s.props = { "1": { owner: h.p, lv: 0 } }; h.P.god = { id, left: 3 }; apply(h.s, h.p, { a: "card", card: "remote", n: 1 }); expect(h.s.pend?.k).not.toBe("build"); }
    const f = duo(2, ["remote"], []); f.s.props = { "1": { owner: f.p, lv: 0 } }; f.P.god = { id: "fu", left: 3 }; apply(f.s, f.p, { a: "card", card: "remote", n: 1 }); apply(f.s, f.p, { a: "build" }); expect(f.s.props["1"].lv).toBe(2);
  });
  it("第一次到只能买地，下次走到才能盖", () => {
    const { s, p, P } = duo(2, ["remote"], []); delete s.props["1"]; const c = P.cash; apply(s, p, { a: "card", card: "remote", n: 1 }); expect(s.pend).toMatchObject({ k: "buy", tile: "1" }); expect(apply(s, p, { a: "yes", build: true })).toBeTruthy(); expect(s.props["1"]).toBeUndefined(); expect(apply(s, p, { a: "yes" })).toBeNull(); expect(s.props["1"]).toMatchObject({ owner: p, lv: 0 }); expect(P.cash).toBe(c - TILES["1"].price); expect(s.pend?.k).not.toBe("build");
  });
  it("开局大家都没有地", () => { for (const n of [2, 4, 8]) expect(Object.keys(begin(n, 1).props)).toHaveLength(0); });
  it("坏神仙碰到人就传过去", () => {
    const s = create(4, 3), p = s.cur, q = (p + 1) % 4; clean(s); s.players[q].pos = "1"; s.players[p].god = { id: "qiong", left: 3 }; s.players[p].cards = ["remote"];
    expect(apply(s, p, { a: "card", card: "remote", n: 2 })).toBeNull(); expect(s.players[q].god?.id).toBe("qiong"); expect(s.players[p].god).toBeNull();
  });
  it("被人用道具时可以挡、弹、转，不出牌就生效", () => {
    let g = duo(4, ["turtle"], ["shield"]); apply(g.s, g.p, { a: "card", card: "turtle", to: g.q }); expect(g.s.pend).toMatchObject({ k: "react", p: g.q }); apply(g.s, g.q, { a: "use", use: "shield" }); expect(g.Q.turtle).toBe(0); expect(g.s.pend).toMatchObject({ k: "act", p: g.p });
    g = duo(4, ["turtle"], ["mirror"]); apply(g.s, g.p, { a: "card", card: "turtle", to: g.q }); apply(g.s, g.q, { a: "use", use: "mirror" }); expect([g.P.turtle, g.Q.turtle]).toEqual([3, 0]);
    g = duo(4, ["turtle"], ["blame"]); const c = (g.p + 2) % 4; apply(g.s, g.p, { a: "card", card: "turtle", to: g.q }); expect(apply(g.s, g.q, { a: "use", use: "blame", to: g.p })).toBeTruthy(); apply(g.s, g.q, { a: "use", use: "blame", to: c }); expect(g.s.players[c].turtle).toBe(3);
    g = duo(4, ["turtle"], ["shield"]); apply(g.s, g.p, { a: "card", card: "turtle", to: g.q }); apply(g.s, g.q, { a: "take" }); expect(g.Q.turtle).toBe(3); expect(g.Q.cards).toEqual(["shield"]);
  });
  it("匿名道具不公布是谁，猜对了要赔钱；被弹进监狱回合就结束", () => {
    let g = duo(5, ["frame"], []); apply(g.s, g.p, { a: "card", card: "frame", to: g.q }); expect(g.s.ev.find((e) => e.k === "use")!.p).toBeUndefined(); expect(g.Q.where).toBe("jail"); expect(g.s.pend).toMatchObject({ k: "guess", p: g.q }); const c = g.Q.cash; apply(g.s, g.q, { a: "guess", to: g.p }); expect(g.Q.cash).toBe(c + RULES.guess);
    g = duo(5, ["frame"], ["mirror"]); apply(g.s, g.p, { a: "card", card: "frame", to: g.q }); apply(g.s, g.q, { a: "use", use: "mirror" }); expect(g.P.where).toBe("jail"); expect(g.s.cur).not.toBe(g.p);
  });
  it("免罪卡自动抵消一次进监狱", () => { const g = duo(6, ["frame"], ["pardon"]); apply(g.s, g.p, { a: "card", card: "frame", to: g.q }); expect(g.Q.stuck).toBe(0); expect(g.Q.cards).toEqual([]); });
  it("改建卡只能用在脚下：楼变连锁店，连锁店变回一层，别人的商场变公园", () => {
    let g = duo(7, ["remodel"], []); const [a, b] = [STREETS[0].tiles[0], STREETS[5].tiles[0]], big = MAPS[0].props.find((t) => TILES[t].kind === "big")!; g.s.props = { [a]: { owner: g.p, lv: 0 }, [b]: { owner: g.p, lv: 0, type: "chain" } }; g.P.pos = a; expect(rentOf(g.s, b)).toBe(chainRent(1)); expect(apply(g.s, g.p, { a: "card", card: "remodel" })).toBeTruthy();
    g.s.props[a].lv = 3; expect(apply(g.s, g.p, { a: "card", card: "remodel" })).toBeNull(); expect(g.s.props[a]).toMatchObject({ lv: 0, type: "chain" }); expect(rentOf(g.s, b)).toBe(chainRent(2)); g.P.cards = ["remodel"]; g.s.pend = { k: "act", p: g.p }; expect(apply(g.s, g.p, { a: "card", card: "remodel" })).toBeNull(); expect(g.s.props[a]).toEqual({ owner: g.p, lv: 1 });
    g = duo(7, ["remodel"], []); g.s.props = { [big]: { owner: g.q, lv: 3, type: "mall" } }; g.P.pos = big; expect(apply(g.s, g.p, { a: "card", card: "remodel" })).toBeNull(); expect(g.s.props[big].type).toBe("park"); expect(rentOf(g.s, big)).toBe(0);
  });
  it("走路一颗骰子，机车两颗，汽车三颗，进医院就没车了", () => { const g = duo(3, ["moto", "car"], ["remote"]); expect(maxDice(g.P)).toBe(1); expect(apply(g.s, g.p, { a: "roll", dice: 2 })).toBeTruthy(); apply(g.s, g.p, { a: "card", card: "moto" }); expect(maxDice(g.P)).toBe(2); apply(g.s, g.p, { a: "card", card: "car" }); expect(maxDice(g.P)).toBe(3); g.s.blocks = { "1": "mine" }; apply(g.s, g.p, { a: "roll", dice: 1 }); expect(g.P.where).toBe("hosp"); expect(g.P.stuck).toBe(RULES.days.hosp); expect(maxDice(g.P)).toBe(1); });
  it("坐牢住院时收不了租，不能买卖，轮到自己自动跳过", () => { const { s, p, q, Q } = duo(13, ["frame"], []), t = owned(s, q)[0]; expect(rentFor(s, p, t)).toBeGreaterThan(0); apply(s, p, { a: "card", card: "frame", to: q }); expect(Q.stuck).toBe(RULES.days.frame); expect(rentFor(s, p, t)).toBe(0); expect(apply(s, q, { a: "stock", co: 0, n: 1 })).toBeTruthy(); });
  it("股份最多的人是老板，并列就没有；别人停下付的钱留到分红", () => {
    const g = duo(14, ["remote"], []), t = MAPS[0].tiles.find((t) => TILES[t].kind === "tech")!; g.P.stocks[4] = 5; g.Q.stocks[4] = 5; expect(chairman(g.s, 4)).toBe(-1); g.Q.stocks[4] = 6; expect(chairman(g.s, 4)).toBe(g.q); g.s.props = {}; g.P.pos = TILES[t].prev[0]; const c = g.P.cash; apply(g.s, g.p, { a: "card", card: "remote", n: 1 }); expect(g.P.pos).toBe(t); expect(c - g.P.cash).toBe(RULES.firm.tech); expect(g.s.profit[4]).toBe(RULES.firm.tech); expect(g.s.pend).toMatchObject({ k: "firm", co: 4 });
    expect(apply(g.s, g.p, { a: "ok", n: 2 })).toBeNull(); expect(chairman(g.s, 4)).toBe(g.p);
  });
  it("财神免租，穷神加倍，土地公直接占地", () => { const { s, p, q, P } = duo(15, ["remote"], []), t = owned(s, q)[0], r = rentFor(s, p, t), at = (id: string) => { P.god = { id: id as never, left: 5 }; return rentFor(s, p, t); }; expect([at("cai"), at("cai2"), at("qiong2")]).toEqual([r / 2, 0, r * 2]); P.god = { id: "tu", left: 5 }; s.props = { "1": { owner: q, lv: 4 } }; const c = P.cash; apply(s, p, { a: "card", card: "remote", n: 1 }); expect(s.props["1"]).toMatchObject({ owner: p, lv: 4 }); expect(P.cash).toBe(c); });
  it("拍卖卡的钱归用卡的人，自己不能出价；没人要就变无主地", () => {
    for (const bid of [true, false]) { const { s, p, q, P, Q } = duo(16, ["hammer"], []); s.props = { "1": { owner: q, lv: 2 } }; P.pos = "1"; const c = P.cash, d = Q.cash; expect(apply(s, p, { a: "card", card: "hammer" })).toBeNull(); expect(waiting(s)).not.toContain(p); for (const w of waiting(s)) apply(s, w, { a: "bid", bid: bid && w !== q ? 3000 : 0 }); expect(Q.cash).toBe(d); if (bid) { expect(P.cash).toBe(c + 3000); expect(s.props["1"].owner).not.toBe(q); } else { expect(P.cash).toBe(c); expect(s.props["1"]).toBeUndefined(); } }
  });
  it("均富卡所有人平分现金", () => { const { s, p } = duo(17, ["even"], []); s.players.forEach((P, i) => (P.cash = i * 1000)); expect(apply(s, p, { a: "card", card: "even" })).toBeNull(); expect(s.players.map((P) => P.cash)).toEqual([1500, 1500, 1500, 1500]); });
  it("月底存款多一成，有贷款的没有；乐透号码不能重复买", () => {
    const { s, p, q, P, Q } = duo(18, [], []); s.pend = { k: "lotto", p }; expect(apply(s, p, { a: "num", n: 3 })).toBeNull(); expect(P.lotto).toEqual([3]); s.cur = q; s.pend = { k: "lotto", p: q }; expect(apply(s, q, { a: "num", n: 3 })).toBeTruthy();
    const m = begin(2, 5); m.round = 9; m.idx = 1; m.cur = m.pend!.p; m.players.forEach((P, i) => { P.dep = 5000; P.loan = i ? 1000 : 0; }); let g = 0; while (m.round === 9 && ++g < 200) { const w = waiting(m)[0]; const a = botAct(m, w); expect(apply(m, w, m.pend!.k === "bank" ? { a: "ok", dep: 0, loan: 0 } : a)).toBeNull(); } expect(m.players[0].stat.interest).toBe(500); expect(m.players[1].stat.interest ?? 0).toBe(0); void Q;
  });
  it("抵押不收租，可以赎回，不会凭空变有钱", () => { const { s, p, P } = duo(8, [], []), t = owned(s, p)[0], w = worth(s, p); apply(s, p, { a: "mort", tile: t }); expect(rentOf(s, t)).toBe(0); expect(worth(s, p)).toBeLessThanOrEqual(w); expect(apply(s, p, { a: "redeem", tile: t })).toBeNull(); expect(s.props[t].mort).toBeUndefined(); expect(P.cash).toBeLessThan(RULES.cash); });
  it("别人的回合也能买卖股票、抵押，但不能替人掷骰", () => { const { s, q } = duo(9, [], []); expect(apply(s, q, { a: "stock", co: 0, n: 5 })).toBeNull(); expect(apply(s, q, { a: "mort", tile: owned(s, q)[0] })).toBeNull(); expect(apply(s, q, { a: "roll", dice: 1 })).toBeTruthy(); });
  it("玩家借钱：借完总资产不变多，到期自动还", () => { const { s, p, q, P } = duo(10, [], []), w = worth(s, p), v = worth(s, q); apply(s, p, { a: "borrow", to: q, n: 1000, rate: 0.2 }); apply(s, q, { a: "yes" }); expect([worth(s, p), worth(s, q)]).toEqual([w - 200, v + 200]); expect(apply(s, p, { a: "repay", to: q })).toBeNull(); expect(s.debts).toHaveLength(0); expect(P.cash).toBe(RULES.cash - 200); });
  it("盟友和队友互不收租", () => { const { s, p, q } = duo(11, ["ally"], []), t = owned(s, q)[0]; expect(rentFor(s, p, t)).toBeGreaterThan(0); apply(s, p, { a: "card", card: "ally", to: q }); expect(rentFor(s, p, t)).toBe(0); const m = create(4, 11, { mode: { team: true } }); expect(rentFor(m, 0, owned(m, 2)[0])).toBe(0); expect(rentFor(m, 0, owned(m, 1)[0])).toBeGreaterThan(0); });
  it("百货卖车但不会白送，研究所的东西不卖；最后一次开奖以后不卖彩票", () => { expect(SALE.find((c) => c.id === "car")!.cost).toBe(150); expect(FREE.some((c) => c.id === "car" || c.id === "moto")).toBe(false); expect(SALE.some((c) => ["build", "truck", "warp"].includes(c.id))).toBe(false); expect(TOOLS).toContain("car"); const s = begin(4, 1); for (const [r, ok] of [[0, true], [34, true], [35, false], [39, false]] as const) { s.round = r; expect(lottoOpen(s)).toBe(ok); } });
  it("小福神买地半价，大福神不要钱；飞弹和炸弹停 2 回合，乌龟卡管 3 回合", () => {
    const g = duo(21, ["missile"], []), t = MAPS[0].props[0]; g.s.props = {}; const c = TILES[t].price; g.P.god = { id: "fu", left: 3 }; expect(buyCost(g.s, t, g.p)).toBe(c / 2); g.P.god = { id: "fu2", left: 3 }; expect(buyCost(g.s, t, g.p)).toBe(0); g.P.god = null;
    g.Q.pos = "3"; for (const P of g.s.players) if (P !== g.Q) P.pos = "0"; expect(apply(g.s, g.p, { a: "card", card: "missile", tile: "3" })).toBeNull(); expect([g.Q.where, g.Q.stuck]).toEqual(["hosp", RULES.days.blast]);
    const h = duo(22, ["turtle"], []); h.s.props = {}; apply(h.s, h.p, { a: "card", card: "turtle", to: h.q }); const turns = []; let i = 0; while (turns.length < 3 && ++i < 400) { const w = waiting(h.s)[0], a = botAct(h.s, w, { cards: false }); if (h.s.pend!.k === "act" && w === h.q) { apply(h.s, w, { a: "roll", dice: 1 }); turns.push(h.s.lastDice[0]); if (h.Q.stuck) break; } else apply(h.s, w, a); } expect(turns).toEqual(turns.map(() => 1)); expect(h.Q.turtle).toBe(3 - turns.length);
  });
  it("机器娃娃清掉前方没附身的神仙，已经附身的不动，并说清楚清走了什么", () => {
    const g = duo(21, ["doll", "doll"], []), l = ahead(g.P.pos, 10, g.s), far = MAPS[0].tiles.find((t) => t !== g.P.pos && !l.includes(t))!; g.P.god = { id: "qiong", left: 3 }; g.P.bomb = 5;
    g.s.gods = { [l[1]]: "shuai", [l[2]]: "cai2", [far]: "shuai2" }; g.s.blocks = { [l[3]]: "mine" }; g.s.npcs = { [l[4]]: "thief" }; expect(apply(g.s, g.p, { a: "card", card: "doll" })).toBeNull();
    expect([g.s.gods, g.s.blocks, g.s.npcs, g.P.god, g.P.bomb]).toEqual([{ [far]: "shuai2" }, {}, {}, { id: "qiong", left: 3 }, 0]);
    const note = () => g.s.ev.filter((x) => x.k === "note").map((x) => x.text).join(); for (const w of ["小衰神", "大财神", "地雷", "扒手", "身上的炸弹"]) expect(note()).toContain(w);
    apply(g.s, g.p, { a: "card", card: "doll" }); expect(note()).toContain("没有要清的东西");
  });
  it("住院和坐牢都停 2 回合，卡面写的和规则一样", () => { expect(Object.values(RULES.days)).toEqual([2, 2, 2]); for (const c of ["mine", "bomb", "frame", "missile"] as const) expect(CARD[c].text).toContain("2 回合"); });
  it("公共事件每 5 轮一次，提前一轮预告，来的就是预告的那件", () => {
    const play = (seed: number, forceSkip = false) => {
      const s = begin(4, seed, { map: seed % 2 }), told: string[] = [];
      let soon = "", at = 0, g = 0, skippedEventRound = false;
      while (!s.over && ++g < 20000) {
        const w = next(s), before = s.round, action = botAct(s, w, {});
        // 固定复现：一次操作可以跨越两轮（所有人住院、自动跳过），
        // 不能把事件所在的轮次误当成操作结束后的 s.round。
        if (forceSkip && s.soon?.at === 23 && before === 22) {
          for (const P of s.players) { P.stuck = P === s.players[w] ? 2 : 3; P.where = "hosp"; }
        }
        expect(apply(s, w, action)).toBeNull();
        let eventRound = before + 1;
        for (const e of s.ev) {
          if (e.k === "round") eventRound = Number(e.n);
          else if (e.k === "news" && e.title === "预告") {
            expect(soon).toBe("");
            const event = NEWS.find((n) => e.text?.startsWith(`预告：下一轮结束时${n.title}，`));
            expect(event).toBeDefined();
            soon = event!.id;
            at = eventRound + 1;
            expect(showAt(at)).toBe(true);
          } else if (e.k === "news" && e.id !== undefined && e.p === undefined) {
            expect(e.id).toBe(soon);
            expect(eventRound).toBe(at);
            skippedEventRound ||= s.round > at;
            told.push(soon);
            soon = "";
          }
        }
        if (s.soon) {
          expect(s.soon).toMatchObject({ id: soon, at });
          expect(soonText(s).length).toBeGreaterThan(4);
        }
      }
      expect(s.over).toBe(true);
      expect(soon).toBe("");
      expect(told.length).toBe(Array.from({ length: s.rounds - 1 }, (_, i) => i + 1).filter(showAt).length);
      expect(new Set(told).size).toBe(told.length);
      return skippedEventRound;
    };
    let rng = 1;
    setRandom(() => ((rng = (Math.imul(1664525, rng) + 1013904223) | 0) >>> 0) / 4294967296);
    try {
      for (let seed = 1; seed <= 6; seed++) play(seed);
      rng = 1;
      expect(play(1, true)).toBe(true);
    } finally { setRandom(Math.random); }
    for (let no = 1; no <= 80; no++) if (showAt(no)) expect([no % RULES.mayorEvery, no % RULES.grand.every].includes(0)).toBe(false);
  });
  it("慈善晚会：钱给最穷的人，捐最多的得好神仙和道具；自己最穷时给倒数第二", () => {
    const g = duo(31, [], []), s = g.s; s.props = {}; s.players.forEach((P, i) => { P.cash = 5000 + i * 1000; P.cards = []; }); s.pend = { k: "gala", p: -1, got: {} };
    expect(apply(s, 3, { a: "give", n: 2100 })).toBeTruthy(); for (const [i, n] of [[1, 200], [2, 0], [3, 500], [0, 1000]]) expect(apply(s, i, { a: "give", n })).toBeNull();
    // 送来的好神仙是随机的，要是小财神，会另外收每人一笔见面礼
    const fee = 7000 - s.players[2].cash; expect(fee > 0).toBe(s.players[0].god!.id === "cai"); expect(s.players.map((P) => P.cash + fee).slice(1)).toEqual([5800 + 1700, 7000, 7500]); expect(s.players[0].god).toBeTruthy(); expect(s.players[0].cards.length).toBeGreaterThan(0);
  });
  it("街上盖楼，管这条街的公司轮末涨价，拆楼就跌；大地块看盖了什么", () => {
    for (const S of STREETS) expect(S.co >= 0 && S.co < 5).toBe(true); for (const M of MAPS) expect(new Set(M.streets.map((i) => STREETS[i].co)).size).toBe(5);
    const end = (lv: number, card: string) => { const g = duo(41, [card], []), t = STREETS[4].tiles[0]; g.s.props = { [t]: { owner: card === "build" ? g.p : g.q, lv } }; expect(apply(g.s, g.p, { a: "card", card, tile: t })).toBeNull(); return [firmOf(g.s, t), g.s.mkt!.work] as const; };
    expect(end(0, "build")).toEqual([0, [1, 0, 0, 0, 0]]); expect(end(3, "monster")).toEqual([0, [-2, 0, 0, 0, 0]]);
  });
  it("酒店按晚付钱，住几晚停几回合，住店时自己的地照样收租", () => {
    const seen = new Set<number>(); for (let k = 1; k <= 12; k++) { const { s, p, q, P } = duo(k, ["remote"], []), big = MAPS[0].props.find((t) => TILES[t].kind === "big")!, mine = MAPS[0].props[0]; s.props = { [big]: { owner: q, lv: 1, type: "hotel" }, [mine]: { owner: p, lv: 0 } }; P.pos = TILES[big].prev[0]; const one = rentOf(s, big), c = P.cash; expect(apply(s, p, { a: "card", card: "remote", n: 1 })).toBeNull(); const n = P.stuck; expect(P.where).toBe("hotel"); expect(c - P.cash).toBe(Math.min(RULES.rentCap, one * n)); expect(rentFor(s, q, mine)).toBeGreaterThan(0); seen.add(n); }
    expect([...seen].sort()).toEqual([1, 2, 3]); const { s, p, q, P } = duo(3, ["remote", "free"], []), big = MAPS[0].props.find((t) => TILES[t].kind === "big")!; s.props = { [big]: { owner: q, lv: 1, type: "hotel" } }; P.pos = TILES[big].prev[0]; apply(s, p, { a: "card", card: "remote", n: 1 }); expect(s.pend).toMatchObject({ k: "rent" }); apply(s, p, { a: "free" }); expect(P.stuck).toBe(0);
  });
  it("请神卡请来最近的神仙，好坏都算；没有神仙就不能用；查税的钱归自己", () => {
    const g = duo(61, ["invite", "invite", "tax"], []); g.s.props = {}; g.P.pos = "0"; expect(apply(g.s, g.p, { a: "card", card: "invite" })).toBeTruthy(); g.s.gods = { [TILES["0"].next[0]]: "qiong" as never, "30": "fu" as never }; const id = Object.values(g.s.gods)[0];
    expect(apply(g.s, g.p, { a: "card", card: "invite" })).toBeNull(); expect(g.P.god?.id).toBe(id); expect(Object.values(g.s.gods)).not.toContain(id);
    g.P.god = g.Q.god = null; g.Q.cash = 5000; const c = g.P.cash; expect(apply(g.s, g.p, { a: "card", card: "tax", to: g.q })).toBeNull(); expect([g.Q.cash, g.P.cash]).toEqual([4000, c + 1000]);
  });
  it("小游戏没轮完一遍不重复；拔河、合作还是背叛这种两个人的只在决斗里出现", () => {
    const all = MINIS.filter((m) => m.all).map((m) => m.id); expect(all).not.toContain("tug"); expect(all).not.toContain("betray"); let most = 0;
    for (let seed = 1; seed <= 6; seed++) { const s = begin(4, seed), seen: string[] = []; let was: unknown = null, g = 0; while (!s.over && ++g < 20000) { const d = s.pend!; if (d !== was && d.k === "mini" && d.hero === undefined) { if (seen.length < 20) expect(seen).not.toContain(d.game); expect(d.all ? all : MINIS.filter((m) => m.duel).map((m) => m.id)).toContain(d.game); seen.push(d.game); } was = d; const w = waiting(s)[0]; apply(s, w, botAct(s, w)); } most = Math.max(most, seen.length); }
    expect(most).toBeGreaterThan(8);
  });
  it("合作还是背叛得几分拿几点券，不看名次", () => {
    expect(mindScores("betray", { 0: 1, 1: 1 })).toEqual({ 0: 7, 1: 7 }); expect(mindScores("betray", { 0: 0, 1: 1 })).toEqual({ 0: 11, 1: 1 }); expect(mindScores("betray", { 0: 0, 1: 0 })).toEqual({ 0: 3, 1: 3 });
    const s = create(4, 5); s.pend = { k: "mini", p: -1, game: "betray", who: [0, 1], seed: 1, got: {}, bets: {}, all: false } as never; s.todo = [{ t: "end" }]; const a = s.players[0].pt, b = s.players[1].pt; apply(s, 0, { a: "score", score: 28 }); apply(s, 1, { a: "score", score: 28 }); for (const p of [2, 3]) if (waiting(s).includes(p)) apply(s, p, { a: "bet", bet: 0 }); expect([s.players[0].pt - a, s.players[1].pt - b]).toEqual([28, 28]);
  });
  it("空的大地块用机器工人要先选建筑", () => { const { s, p } = duo(23, ["build"], []), big = MAPS[0].props.find((t) => TILES[t].kind === "big")!; s.props = { [big]: { owner: p, lv: 0 } }; expect(apply(s, p, { a: "card", card: "build", tile: big })).toBeTruthy(); expect(apply(s, p, { a: "card", card: "build", tile: big, type: "hotel" })).toBeNull(); expect(s.props[big]).toMatchObject({ lv: 1, type: "hotel" }); });
  it("路过监狱能花点券保恶人，点券不够就不问；同一个恶人不能保两次", () => {
    for (const pt of [RULES.crook.cost - 1, RULES.crook.cost]) { const { s, p, P } = duo(24, ["remote"], []); s.props = {}; P.pt = pt; P.pos = TILES[MAPS[0].jail].prev[0]; apply(s, p, { a: "card", card: "remote", n: 1 }); if (pt < RULES.crook.cost) { expect(s.crooks).toHaveLength(0); expect(s.pend?.k).not.toBe("free"); continue; } expect(s.pend).toMatchObject({ k: "free", crooks: ["sneak", "robber"] }); expect(apply(s, p, { a: "hire", id: "spy" })).toBeTruthy(); expect(apply(s, p, { a: "hire", id: "sneak" })).toBeNull(); expect(s.crooks).toMatchObject([{ id: "sneak", by: p }]); expect(P.pt).toBeLessThan(RULES.crook.cost); }
  });
  /** 让恶人走 k 回合，返回所有事件。 */
  const walk = (g: ReturnType<typeof duo>, id: "sneak" | "robber" | "thug" | "spy", pos: string) => { g.s.props = {}; g.s.crooks = [{ id, by: g.p, pos, n: 1 }]; for (const P of g.s.players) P.pos = "0"; g.P.stuck = 0; apply(g.s, g.p, { a: "roll", dice: 1 }); let i = 0; while (g.s.cur === g.p && ++i < 20) { const w = waiting(g.s)[0]; apply(g.s, w, botAct(g.s, w, { cards: false, buy: false })); } };
  it("小偷偷走对手一半点券还捡宝箱，强盗抢存款和道具，踩到地雷就没了", () => {
    for (let k = 30; k < 34; k++) { let g = duo(k, [], []); g.s.chests = ["20", "21"]; g.s.blocks = { "19": "mine" }; for (const P of g.s.players) P.pt = 100; walk(g, "sneak", "18"); expect(g.s.chests.length).toBeLessThanOrEqual(2); expect(g.s.blocks["19"]).toBeUndefined(); expect(g.P.cards).toContain("mine"); expect(g.s.crooks).toHaveLength(1);
      g = duo(k, [], []); for (const P of g.s.players) P.dep = 1000; walk(g, "robber", TILES[MAPS[0].start].prev[0]); expect(g.Q.dep).toBe(1000 - 1000 * RULES.crook.rob); expect(g.P.dep).toBe(1000); expect(g.P.stat.crook).toBe(3 * 1000 * RULES.crook.rob);
      g = duo(k, [], []); g.s.blocks = { "19": "mine" }; walk(g, "robber", "18"); expect(g.s.crooks).toHaveLength(0); }
  });
  it("流氓让地主亏钱但保他的人拿不到，间谍拿走这块地收过的租和公司利润", () => {
    let loss = 0, spy = 0; for (let k = 40; k < 60; k++) { for (const id of ["thug", "spy"] as const) { const g = duo(k, [], []); for (const P of g.s.players) P.pos = "0"; g.s.crooks = [{ id, by: g.p, pos: "19", n: 1 }]; g.s.props = Object.fromEntries(MAPS[0].props.filter((t) => +t > 15 && +t < 30).map((t) => [t, { owner: g.q, lv: 0, fee: 500 }])); g.s.round = 1; const c = g.P.cash, d = g.Q.cash; g.P.stuck = 1; g.P.where = "trip"; g.s.pend = null; g.s.todo = [{ t: "end" }]; g.s.cur = g.p; g.s.pend = { k: "firm", p: g.p, co: 0 }; apply(g.s, g.p, { a: "ok" }); const L = g.s.ev.filter((e) => e.k === "loot"); if (!L.length) { expect(g.P.cash).toBe(c); continue; } if (id === "thug") { expect(g.P.cash).toBe(c); expect(g.Q.cash).toBeLessThan(d); loss++; } else { expect(g.P.cash).toBe(c + 500); expect(g.Q.cash).toBe(d - 500); spy++; } } } expect(loss).toBeGreaterThan(3); expect(spy).toBeGreaterThan(3);
  });
  it("在银行门口来回走领不到两次工资", () => { const { s, p, P } = duo(12, ["remote"], []), c = P.cash; P.pos = "57"; P.since = 5; apply(s, p, { a: "card", card: "remote", n: 1 }); expect(P.cash).toBe(c); });
  it("走近路营业额打折", () => { const s = create(4, 5); const a = income(s, 0); s.players[0].via = "small"; expect(income(s, 0)).toBeLessThan(a); });
  it("别人不能替你操作，非法操作不改状态", () => { const s = create(4, 6), p = s.cur, b = JSON.stringify(s.players); expect(apply(s, (p + 1) % 4, { a: "roll", dice: 1 })).toBeTruthy(); expect(apply(s, p, { a: "roll", dice: 9 })).toBeTruthy(); expect(apply(s, p, { a: "stock", co: 0, n: 1000 })).toBeTruthy(); expect(JSON.stringify(s.players)).toBe(b); });
});

describe("整局", () => {
  const play = (n: number, seed: number, opt: { map?: number; mode?: Mode }) => {
    const s = create(n, seed, opt); let g = 0;
    while (!s.over) { expect(++g).toBeLessThan(20000); const p = next(s), a = botAct(s, p), e = apply(s, p, a); if (e) throw new Error(`${s.pend?.k} ${JSON.stringify(a)} ${e}`); if (!s.mode.knock) for (const x of s.ev) if (x.k === "rent") expect(x.n as number).toBeLessThanOrEqual(RULES.rentCap); for (const P of s.players) if (P.cash < 0 || P.dep < 0 || P.pt < 0 || P.stocks.some((k) => k < 0)) throw new Error(JSON.stringify(P)); for (const q of Object.values(s.props)) if (s.players[q.owner].out || q.lv < 0 || q.lv > 5) throw new Error(JSON.stringify(q)); }
    return s;
  };
  it("2 到 8 人、两张地图都能打完，不出现负数，单笔租金不超上限", () => { for (let n = 2; n <= 8; n++) for (let seed = 1; seed <= 12; seed++) { const s = play(n, seed, { map: seed % 2 }); expect(s.round).toBe(s.rounds); expect(worth(s, leader(s)[0])).toBeGreaterThan(0); } }, 60_000);
  it("自选达标值按个人或全队总额计算，恢复自动后随初始资金变化", () => {
    for (const team of [false,true]) {
      const mode = { cash: 10000, goal: true, team, target: 34567 };
      expect(targetOf(begin(4, 2, { mode }).mode)).toBe(34567);
      expect(targetOf({ ...mode, target: null })).toBe(targetOf({ cash: 10000, team }));
    }
  });
  it("组队、抢先达标、破产出局、角色技能都能打完", () => { for (let n = 2; n <= 8; n++) for (let seed = 1; seed <= 5; seed++) { play(n, seed, { mode: { team: true, roles: true } }); play(n, seed, { map: 1, mode: { goal: true } }); const k = play(n, seed, { mode: { knock: true, roles: true } }); expect(alive(k).length === 1 || k.round === k.rounds).toBe(true); } }, 60_000);
  it("谁先走是随机的，每轮都按同一个顺序", () => { const c = [0, 0, 0, 0]; for (let i = 0; i < 2000; i++) c[create(4, i).first]++; for (const k of c) expect(Math.abs(k - 500)).toBeLessThan(100); const s = create(4, 9, { first: 2 }); expect(s.cur).toBe(2); });
  it("状态能存成文字再接着玩，结果一样", () => { const a = create(4, 9); const b: State = JSON.parse(JSON.stringify(a)); const x = { a: "roll", dice: 1 }; apply(a, a.cur, x); apply(b, b.cur, x); expect(JSON.stringify(a)).toBe(JSON.stringify(b)); });
});

describe("2026-12-26 玩家建议：生活费、梦游、新卡", () => {
  const duo = (seed: number, mine: string[], his: string[]) => { const s = create(4, seed), p = s.cur, q = (p + 1) % 4; clean(s); s.players[p].cards = mine as never; s.players[q].cards = his as never; for (const P of s.players) P.pet = P.god = null; return { s, p, q, P: s.players[p], Q: s.players[q] }; };
  /** 四个人都没有地、神仙、存款，q 手里拿着 hold。 */
  const pair = (seed: number, card: string, hold: string[] = []) => { const g = duo(seed, [card], hold); g.s.props = {}; g.s.blocks = {}; g.s.gods = {}; g.s.npcs = {}; g.s.pets = {}; for (const P of g.s.players) { P.god = P.pet = null; P.dep = 0; } return g; };
  const use = (g: ReturnType<typeof duo>, card: string, x: object = {}) => expect(apply(g.s, g.p, { a: "card", card, to: g.q, ...x })).toBeNull();
  it("破产出局不再收生活费；打满还没分出胜负就比总资产", () => {
    for (let seed = 1; seed <= 3; seed++) { const s = begin(4, seed, { mode: { knock: true } }); let g = 0; while (!s.over && ++g < 30000) expect(apply(s, next(s), botAct(s, next(s), {}))).toBeNull(); expect(s.over).toBe(true); for (const f of s.flow ?? []) expect(f?.out.living).toBeUndefined(); const l = alive(s); if (l.length > 1) { expect(s.round).toBe(s.rounds); expect(worth(s, leader(s)[0])).toBe(Math.max(...l.map((i) => worth(s, i)))); } }
  });
  it("梦游两回合，期间收不了租；老存档的 true 算一回合", () => {
    const g = pair(71, "sleep"); use(g, "sleep"); const lot = MAPS[0].props[0]; g.s.props = { [lot]: { owner: g.q, lv: 2 } }; expect(g.Q.sleep).toBe(2); expect(rentFor(g.s, g.p, lot)).toBe(0); g.Q.sleep = 0; expect(rentFor(g.s, g.p, lot)).toBeGreaterThan(0); g.s.props = {}; g.Q.sleep = 2;
    let slept = 0, n = 0; while (g.s.round < 5 && !g.s.over && ++n < 2000) { const w = next(g.s); expect(apply(g.s, w, botAct(g.s, w, { cards: false }))).toBeNull(); slept += g.s.ev.filter((e) => e.k === "skip" && e.p === g.q && String(e.text).includes("梦游")).length; } expect(slept).toBeLessThanOrEqual(2); expect(slept).toBeGreaterThan(0); expect(g.Q.sleep).toBe(0);
    g.Q.sleep = true; expect(asleep(g.Q)).toBe(true); g.Q.sleep = 3; expect(asleep(g.Q)).toBe(false);
  });
  it("同盟三轮", () => { const g = pair(72, "ally"); use(g, "ally"); expect(g.s.allies[0].left).toBe(4); });
  it("复仇卡：陷害、飞弹、梦游都让出手的人一起受罚，只用掉一张；反弹镜弹回来的不算", () => {
    let g = pair(73, "frame", ["revenge"]); use(g, "frame"); expect([g.P.where, g.Q.where]).toEqual(["jail", "jail"]); expect(g.P.stuck).toBeGreaterThan(0); expect(g.Q.cards).toEqual([]); expect(g.s.pend?.k).not.toBe("guess"); expect(g.s.cur).not.toBe(g.p);
    g = pair(74, "sleep", ["revenge"]); use(g, "sleep"); expect([g.Q.sleep, g.P.sleep]).toEqual([2, 3]); expect(g.s.cur).toBe(g.p); expect(g.s.pend?.k).toBe("act");
    g = pair(75, "missile", ["revenge"]); g.P.pos = "10"; g.Q.pos = TILES["10"].next[0]; use(g, "missile", { tile: g.Q.pos }); expect([g.P.where, g.Q.where]).toEqual(["hosp", "hosp"]);
    g = pair(76, "frame", ["mirror"]); g.P.cards.push("revenge"); use(g, "frame"); expect(apply(g.s, g.q, { a: "use", use: "mirror" })).toBeNull(); expect(g.P.where).toBe("jail"); expect(g.Q.where).toBeNull(); expect(g.P.cards).toContain("revenge");
  });
  it("复仇卡：踩到对手的地雷、背着对手的炸弹也算，自己放的不算", () => {
    for (const own of [false, true]) { const g = pair(77, "remote"); g.P.cards.push("revenge"); g.P.pos = "10"; const t = TILES["10"].next[0]; g.s.blocks = { [t]: "mine" }; g.s.laid = { [t]: own ? g.p : g.q }; use(g, "remote", { n: 1 }); expect(g.P.where).toBe("hosp"); expect(g.Q.where).toBe(own ? null : "hosp"); expect(g.P.cards.includes("revenge")).toBe(own); }
    const g = pair(78, "remote"); g.P.cards.push("revenge"); g.P.pos = "10"; g.P.bomb = 1; g.P.bombBy = g.q; use(g, "remote", { n: 1 }); expect([g.P.where, g.Q.where]).toEqual(["hosp", "hosp"]);
  });
  it("均贫卡两人平分现金，还贷卡拿走四分之一存款，没存款不能用", () => {
    let g = pair(79, "halve"); const o = g.s.players.map((P) => P.cash); g.P.cash = 1000; g.Q.cash = 6001; use(g, "halve"); expect([g.Q.cash, g.P.cash]).toEqual([3500, 3501]); g.s.players.forEach((P, i) => { if (i !== g.p && i !== g.q) expect(P.cash).toBe(o[i]); });
    g = pair(80, "skim"); expect(apply(g.s, g.p, { a: "card", card: "skim", to: g.q })).toContain("没有存款"); expect(g.P.cards).toContain("skim"); g.Q.dep = 4000; const c = g.P.cash; use(g, "skim"); expect([g.Q.dep, g.P.cash]).toEqual([3000, c + 1000]);
  });
  it("传送卡送到随机一格，下回合原地停一次；住院坐牢的人送不走", () => {
    const seen = new Set<string>(); for (let k = 81; k < 91; k++) { const g = pair(k, "toss"), was = g.Q.pos; use(g, "toss"); expect(g.Q.pos).not.toBe(was); expect(g.Q.pos).not.toBe(MAPS[0].start); expect(g.Q.stay).toBe(true); seen.add(g.Q.pos); } expect(seen.size).toBeGreaterThan(4);
    const g = pair(91, "toss"); g.Q.stuck = 2; expect(apply(g.s, g.p, { a: "card", card: "toss", to: g.q })).toContain("送不走"); expect(g.P.cards).toContain("toss");
  });
});

describe("停下才拿到", () => {
  /** 从起点后第 1 格出发走 n 步，东西放在第 at 步那格。 */
  const go = (exact: boolean, n: number, at: number, put: (s: State, t: string) => void) => { const s = create(4, 7, { mode: { exact } }), p = s.cur, P = s.players[p]; s.props = {}; s.blocks = {}; s.gods = {}; s.pets = {}; s.npcs = {}; s.coins = {}; s.chests = []; s.gifts = []; s.crooks = []; s.dest = "0"; P.god = P.pet = null; P.pos = "19"; P.cards = ["remote"]; const path: string[] = []; let t = P.pos; for (let i = 0; i < 6; i++) path.push((t = TILES[t].next[0])); put(s, path[at - 1]); const pt = P.pt, cash = P.cash; expect(apply(s, p, { a: "card", card: "remote", n })).toBeNull(); return { s, P, pt, cash, t: path[at - 1] }; };
  it("路过不算，正好停下才算；关着的时候和以前一样", () => {
    for (const [exact, n, hit] of [[true, 3, false], [true, 2, true], [false, 3, true], [undefined, 3, true]] as [boolean, number, boolean][]) {
      expect(!!go(exact, n, 2, (s, t) => { s.gods[t] = "qiong"; }).P.god).toBe(hit); expect(!!go(exact, n, 2, (s, t) => { s.pets[t] = "cat"; }).P.pet).toBe(hit);
      const c = go(exact, n, 2, (s, t) => { s.chests = [t]; }); expect(c.P.pt - c.pt >= RULES.chest).toBe(hit); expect(c.s.chests.length).toBe(hit ? 0 : 1);
      expect(go(exact, n, 2, (s, t) => { s.gifts = [t]; }).s.gifts.length).toBe(hit ? 0 : 1); expect(Object.keys(go(exact, n, 2, (s, t) => { s.npcs[t] = "thief"; }).s.npcs).length).toBe(hit ? 0 : 1);
    }
  });
  it("被外星人带走只带一次，点券路过照样捡，路障拦下也算停下", () => {
    const a = go(true, 2, 2, (s, t) => { s.npcs[t] = "alien"; }); expect(a.s.npcs).toEqual({}); expect(a.P.pos).not.toBe(a.t);
    const b = go(true, 3, 2, (s, t) => { s.coins[t] = 30; }); expect(b.P.pt - b.pt).toBeGreaterThanOrEqual(30);
    expect(go(true, 4, 2, (s, t) => { s.blocks[t] = "block"; s.gods[t] = "qiong"; }).P.god?.id).toBe("qiong");
  });
  it("整局打得完", () => { for (let n = 2; n <= 8; n += 2) for (let seed = 1; seed <= 4; seed++) { const s = create(n, seed, { map: seed % 2, mode: { exact: true, knock: seed === 4, roles: seed === 3 } }); let g = 0; while (!s.over) { expect(++g).toBeLessThan(20000); const p = next(s); expect(apply(s, p, botAct(s, p))).toBeNull(); } } });
});

describe("开局", () => {
  it("每人一样的六件小道具，没有别的；有技能也一样", () => { const s = create(4, 9, { mode: { roles: true }, roles: ["ninja", "rich", "vip", "trick"] }); for (const P of s.players) expect(P.cards).toEqual(RULES.start); });
  it("小游戏第一名够买一件普通道具，垫底不够", () => { const mid = SALE.map((c) => c.cost).sort((a, b) => a - b)[Math.floor(SALE.length / 2)], low = Math.min(...CARDS.map((c) => c.cost).filter((c) => c > 15)); expect(RULES.miniAll[1][0]).toBeGreaterThanOrEqual(mid); for (const l of [...RULES.miniAll, ...RULES.miniDuel]) expect(l.at(-1)!).toBeLessThan(low); });
});
it("股票买入价：分几次买取平均，卖出不变，卖光清掉", async () => {
  const { apply, create, paidPrice } = await import("../src/index.ts"); const s = create(3, 2, {}), P = s.players[0]; P.cash = 50000;
  s.price[1] = 100; expect(apply(s, 0, { a: "stock", co: 1, n: 10 })).toBeNull(); delete s.mkt; s.price[1] = 130; expect(apply(s, 0, { a: "stock", co: 1, n: 20 })).toBeNull(); expect(paidPrice(P, 1)).toBeCloseTo(120);
  delete s.mkt; s.price[1] = 90; expect(apply(s, 0, { a: "stock", co: 1, n: -12 })).toBeNull(); expect(paidPrice(P, 1)).toBeCloseTo(120); expect(apply(s, 0, { a: "stock", co: 1, n: -18 })).toBeNull(); expect(paidPrice(P, 1)).toBeNull(); expect(P.paid![1]).toBe(0);
});
it("大奖赛并列的人平分奖金，秘密竞价出一样多时给落后的人", async () => {
  const { apply, create, ranks } = await import("../src/index.ts"); const set = (game: string, more = {}) => { const s = create(4, 3, {}); s.pend = { k: "mini", p: -1, game, who: [0, 1, 2, 3], seed: 1, got: {}, bets: {}, all: true, ...more } as never; return s; }, end = (s: ReturnType<typeof create>, l: number[]) => { let e: any; l.forEach((score, p) => { expect(apply(s, p, { a: "score", score })).toBeNull(); e ??= s.ev.find((x) => x.k === "mini"); }); return e; };
  expect(end(set("mole", { grand: 1000 }), [20, 12, 20, 5]).cash).toEqual({ 0: 390, 2: 390, 1: 220 }); expect(end(set("mole", { grand: 1000 }), [9, 9, 9, 9]).cash).toEqual({ 0: 250, 1: 250, 2: 250, 3: 250 });
  const s = set("sealed", { prize: "car" }); s.players[0].cash += 5000; expect(ranks(s).at(-1)).not.toBe(0); const last = ranks(s).at(-1)!, e = end(s, [20, 20, 20, 20]); expect(e.rank[0]).toBe(last);
});
it("账单一分不差：每次现金变动都记下来，走势每轮一笔，别人看不到我的账单", async () => {
  const { apply, botAct, create, viewFor, waiting, worth, RULES } = await import("../src/index.ts"); const modes = [{}, { knock: true }, { team: true }, { goal: true }, { roles: true }];
  for (let g = 0; g < 20; g++) {
    const s = create(4, 100 + g, { map: g % 2, mode: modes[g % 5] }), kinds = new Set<string>(); let guard = 0;
    while (!s.over && guard++ < 20000) { const p = waiting(s)[0]; expect(apply(s, p, botAct(s, p))).toBeNull(); s.players.forEach((P, i) => { const f = s.flow?.[i]; expect(P.cash).toBe(RULES.cash + Object.values(f?.in ?? {}).reduce((a, b) => a + b, 0) - Object.values(f?.out ?? {}).reduce((a, b) => a + b, 0)); }); }
    expect(s.over).toBe(true); expect(s.wealth!.length - s.round).toBeGreaterThanOrEqual(1); expect(s.wealth!.length - s.round).toBeLessThanOrEqual(s.mode.knock ? 2 : 1); expect(s.wealth!.at(-1)).toEqual(s.players.map((_, i) => worth(s, i))); for (const f of s.flow!) if (f) { expect(Object.keys(f.log).length).toBeLessThanOrEqual(80); Object.values(f.log).forEach((r) => kinds.add(r[2])); } expect(kinds.size).toBeGreaterThan(5);
    const v = viewFor(s, 1); expect(v.flow![1]).toEqual(s.flow![1]); expect(v.flow![0]?.n ?? 0).toBe(0); expect(viewFor(s, -1).flow!.every((f) => !f?.n)).toBe(true);
  }
}, 60_000);

describe("街景", () => {
  it("每家店每一级都有新东西，位置表和配置对得上", () => {
    MAPS.forEach((m, id) => { for (const t of m.props) { const q = SCENE[TILES[t].name]; if (TILES[t].kind === "big") continue; expect(q?.add.length, TILES[t].name).toBe(5); const names = new Set(q.add.flat().map((v) => v[0])); for (const k of names) expect(PIECE(k), `${TILES[t].name} ${k}`).toBeTypeOf("function"); const at = SPOTS[id][t] ?? []; for (const [k] of at) expect(names.has(k), `${TILES[t].name} ${k} 要重跑 spots.cjs`).toBe(true); expect(new Set(at.map((v) => v[4])).size, TILES[t].name).toBe(5); } });
  });
});

describe("选人物和初始资金", () => {
  it("选了谁就是谁，没选的分剩下的，技能跟着人物走", () => {
    for (let seed = 1; seed < 30; seed++) { const s = begin(8, seed, { looks: [6, undefined, 0], mode: { roles: true } }); expect(s.looks![0]).toBe(6); expect(s.looks![2]).toBe(0); expect(new Set(s.looks).size).toBe(8); s.players.forEach((P, i) => expect(P.role).toBe(LOOKS[s.looks![i]].role)); }
    expect(new Set(LOOKS.map((l) => l.role)).size).toBe(12); expect(LOOKS).toHaveLength(12); expect(begin(3, 1, { looks: [8, 11] }).looks!.slice(0, 2)).toEqual([8, 11]); expect(begin(2, 1, { looks: [3] }).players[0].role).toBeNull(); expect(() => begin(2, 1, { looks: [3, 3] })).toThrow("重复");
  });
  it("初始资金每档都生效，抢先达标的目标跟着加", () => {
    for (const cash of RULES.cashes) { const s = begin(3, 2, { mode: { cash, goal: true } }); s.players.forEach((P) => expect(P.cash).toBe(cash)); expect(targetOf(s.mode) - cash).toBe(RULES.target - RULES.cash); }
    expect(begin(2, 1).players[0].cash).toBe(RULES.cash);
  });
  it("路障、地雷、飞弹前后 10 格都能用，再远不行，银行和自己脚下不行", () => {
    MAPS.forEach((_, map) => { for (const id of ["block", "mine", "missile"] as const) {
      const s = begin(2, 5, { map, first: 0 }); clean(s); const P = s.players[0], l = MAPS[map].props; P.pos = l[Math.floor(l.length / 2)]; s.pend = { k: "act", p: 0 }; const ok = inReach(s, 0, id), back = TILES[P.pos].prev[0], front = TILES[P.pos].next[0];
      expect(ok).toContain(back); expect(ok).toContain(front); expect(ok).not.toContain(P.pos); expect(ok).not.toContain(MAPS[map].start); expect(ok).toHaveLength(new Set(ok).size);
      const far = MAPS[map].tiles.find((t) => !ok.includes(t) && t !== P.pos && t !== MAPS[map].start)!; P.cards = [id]; expect(apply(s, 0, { a: "card", card: id, tile: far })).toContain("够得到"); expect(P.cards).toEqual([id]);
      if (id !== "missile") { expect(apply(s, 0, { a: "card", card: id, tile: back })).toBeNull(); expect(s.blocks[back]).toBe(id); expect(inReach(s, 0, id)).not.toContain(back); }
    } });
    const { s, q, Q } = (() => { const s = begin(2, 5, { first: 0 }); clean(s); return { s, q: 1, Q: s.players[1] }; })(); const at = "5"; s.players[0].pos = TILES[at].next[0]; Q.pos = TILES[at].prev[0]; s.players[0].cards = ["mine"]; s.pend = { k: "act", p: 0 }; expect(apply(s, 0, { a: "card", card: "mine", tile: at })).toBeNull(); s.cur = q; s.idx = 1; Q.cards = ["remote"]; s.pend = { k: "act", p: q }; expect(apply(s, q, { a: "card", card: "remote", n: 3 })).toBeNull(); expect(Q.where).toBe("hosp");
  });
  it("四个道具专精角色：放得更远，用了有回报", () => {
    const one = (role: RoleId, cards: CardId[], seed = 5) => { const s = begin(2, seed, { mode: { roles: true }, roles: [role, "vip"], first: 0 }); const start = [...s.players[0].cards]; clean(s); const P = s.players[0], l = MAPS[0].props; P.pos = l[Math.floor(l.length / 2)]; P.cards = [...cards]; P.god = null; s.pend = { k: "act", p: 0 }; return { s, P, start }; };
    const n = (role: RoleId, id: CardId) => inReach(one(role, []).s, 0, id).length; for (const [r, far, near] of [["cowboy", ["block"], ["mine", "missile"]], ["slugger", ["mine", "missile"], ["block"]]] as [RoleId, CardId[], CardId[]][]) { for (const c of far) expect(n(r, c)).toBeGreaterThan(n("vip", c)); for (const c of near) expect(n(r, c)).toBe(n("vip", c)); }
    let back = 0; for (let k = 0; k < 200; k++) { const { s, P } = one("cowboy", ["block"], k + 1); const t = inReach(s, 0, "block")[0]; expect(apply(s, 0, { a: "card", card: "block", tile: t })).toBeNull(); expect(s.blocks[t]).toBe("block"); if (P.cards.includes("block")) back++; } expect(back).toBeGreaterThan(70); expect(back).toBeLessThan(130);
    expect(one("star", []).start.filter((c) => c === "remote")).toHaveLength(2); expect(one("vip", []).start.filter((c) => c === "remote")).toHaveLength(1);
    for (const [r, k] of [["star", 2], ["vip", 1]] as [RoleId, number][]) { const { s, P } = one(r, ["remote"]); s.gifts = [TILES[P.pos].next[0]]; s.cut = null; expect(apply(s, 0, { a: "card", card: "remote", n: 1 })).toBeNull(); expect(P.cards).toHaveLength(k); }
    for (const [r, k] of [["tinker", 1], ["vip", 0]] as [RoleId, number][]) { const { s, P } = one(r, ["doll"]); expect(apply(s, 0, { a: "card", card: "doll" })).toBeNull(); expect(P.cards).toHaveLength(k); }
    const { s, P } = one("slugger", ["invite"]); s.gods = { [TILES[P.pos].next[0]]: "cai" }; expect(apply(s, 0, { a: "card", card: "invite" })).toBeNull(); expect(P.god!.left).toBe(RULES.god + 1); const b = one("slugger", ["invite"]); b.s.gods = { [TILES[b.P.pos].next[0]]: "qiong" }; apply(b.s, 0, { a: "card", card: "invite" }); expect(b.P.god!.left).toBe(RULES.god);
  });
  it("前八个技能照《大富翁11》的天赋生效", () => {
    const two = (a: RoleId, b: RoleId = "vip") => { const s = begin(2, 5, { mode: { roles: true }, roles: [a, b], first: 0 }); clean(s); return s; }, lot = MAPS[0].props.find((t) => TILES[t].kind === "lot")!;
    const rent = (a: RoleId, b: RoleId) => { const s = two(a, b); s.props = { [lot]: { owner: 1, lv: 2 } }; return rentFor(s, 0, lot); }, base = rent("vip", "vip"); expect(rent("vip", "rent") / base).toBeCloseTo(1.2, 1); expect(rent("old", "vip") / base).toBeCloseTo(0.8, 1);
    const call = (role: RoleId, god: GodId) => { const s = two(role); s.players[0].god = null; s.players[0].cards = ["invite"]; s.gods = { [TILES[s.players[0].pos].next[0]]: god }; s.pend = { k: "act", p: 0 }; expect(apply(s, 0, { a: "card", card: "invite" })).toBeNull(); return s.players[0]; };
    expect(call("vip", "cai").god!.left).toBe(RULES.god); expect(call("kid", "cai").god!.left).toBe(RULES.god + 3); expect(call("kid", "fu2").god!.left).toBe(RULES.god + 3); expect(call("old", "tu").god!.left).toBe(RULES.god + 3); const n = call("ninja", "mo"); expect(n.god!.left).toBe(RULES.god * 2); expect(n.cards).toContain("doll"); expect(call("wilful", "qiong2").god).toBeNull(); expect(call("wilful", "mo").god).not.toBeNull();
    const s = two("vip", "rich"); s.players[0].cards = ["tax", "send"]; s.players[0].god = { id: "mo", left: 3 }; s.pend = { k: "act", p: 0 }; expect(barred(s, 0, "tax", 1)).toBeNull(); s.players[1].god = { id: "tian", left: 3 }; expect(apply(s, 0, { a: "card", card: "tax", to: 1 })).toContain("神仙附身"); expect(s.players[0].cards).toContain("tax"); s.players[1].role = "kid"; expect(apply(s, 0, { a: "card", card: "send", to: 1 })).toContain("送不到");
    const m = two("trick"); m.pend = { k: "shop", p: 0, offer: [] }; expect(apply(m, 0, { a: "leave" })).toBeNull(); expect(m.players[0].cards).toContain("turtle");
  });
  it("名次和出手顺序分开算：开局一样多没有名次，出手每轮都一样", () => {
    const s = begin(4, 3, { first: 1 }); clean(s); for (const P of s.players) P.cash = 10000; expect([0, 1, 2, 3].map((p) => place(s, p))).toEqual([0, 0, 0, 0]); expect(turnOrder(s)).toEqual([1, 2, 3, 0]); expect(turnOrder(s)[s.idx]).toBe(s.cur);
    s.players[2].cash += 500; s.players[0].cash -= 500; expect([0, 1, 2, 3].map((p) => place(s, p))).toEqual([4, 2, 1, 2]); s.round++; expect(turnOrder(s)).toEqual([1, 2, 3, 0]); s.players[3].out = 1; expect(turnOrder(s)).toEqual([1, 2, 0]); s.fixed = undefined; expect(turnOrder(s)).toEqual([2, 0, 1]); expect(place(s, 3)).toBe(4);
    const d = begin(4, 3, { mode: { team: true } }); clean(d); for (const P of d.players) P.cash = 10000; d.players[1].cash += 900; expect([0, 1, 2, 3].map((p) => place(d, p))).toEqual([2, 1, 2, 1]);
  });
  it("拔河：网络一卡挤在一起的几下都算，连点不多算；箭头每次路过绿区至少 0.13 秒", () => {
    const t = openTable("tug", [0, 1], 0); expect([5000, 5010, 5020].map((x) => playTable(t, 0, 1, x))).toEqual([null, null, null]); expect(t.rope).toBe(TUG.good * 3); let n = 0; for (let x = 6000; x < 9000; x += 20) if (!playTable(t, 1, 0, x)) n++; expect(n).toBeLessThanOrEqual(3000 / TUG.cool + 4);
    let at = 0, least = 1e9; for (let r = 0; r < TUG.ms; r++) { if (Math.abs(tugAt(r)) < TUG.half) at++; else { if (at && r > at + 1) least = Math.min(least, at); at = 0; } } expect(least).toBeGreaterThan(130);
  });
  it("两次出手之间，别人最多走一次；每次跳过都说明原因", () => {
    let skips = 0; for (const [n, k] of [[2, 1], [4, 2], [5, 3], [8, 4]]) { const s = begin(n, k, { map: k % 2 }), turns: number[] = []; let g = 0; const see = () => { for (const x of s.ev) { if (x.k === "turn") turns.push(x.p!); if (x.k === "skip") { skips++; expect(x.text).toMatch(/^跳过这回合：.+，(在住院|在坐牢|在外面旅游|在酒店住着)，(还要跳过 \d+ 回合|下回合就能走)$|^中了梦游卡/); } } }; see();
      while (!s.over && ++g < 30000) { const p = waiting(s)[0]; expect(apply(s, p, botAct(s, p))).toBeNull(); see(); }
      const last = Array(n).fill(-1); turns.forEach((p, i) => { if (last[p] >= 0) { const l = turns.slice(last[p] + 1, i); expect(new Set(l).size).toBe(l.length); } last[p] = i; }); }
    // 人机带随机，单独一局可能正好没人被跳过，四局合起来看
    expect(skips).toBeGreaterThan(0);
  });
});
describe("股市", () => {
  const duo = (seed: number, mine: string[], his: string[]) => { const s = create(4, seed), p = s.cur, q = (p + 1) % 4; clean(s); s.players[p].cards = mine as never; s.players[q].cards = his as never; for (const P of s.players) P.pet = P.god = null; return { s, p, q, P: s.players[p], Q: s.players[q] }; };
  const turn = (s: State) => { const r = s.round; let g = 0; while (s.round === r && !s.over && ++g < 3000) { const p = waiting(s)[0]; expect(apply(s, p, botAct(s, p, { stock: 0, cards: false }))).toBeNull(); } };
  it("红卡连着三轮涨停，谁也买不进；黑卡连着三轮跌停，想卖卖不掉", () => {
    for (const up of [1, -1]) {
      const { s, p, q, P, Q } = duo(5, [up > 0 ? "red" : "black"], []); Q.stocks[1] = 20; P.stocks[1] = 5; Q.cash = P.cash = 50000; const was = s.price[1];
      expect(apply(s, p, { a: "card", card: up > 0 ? "red" : "black", co: 1 })).toBeNull();
      for (let i = 1; i <= 3; i++) {
        expect(halted(s, 1), `第 ${i} 轮`).toBe(up); expect(s.price[1]).toBeCloseTo(was * (1 + up * RULES.stock.limit) ** i, 0);
        for (const X of [P, Q]) X.stuck = 0; if (up > 0) { expect(apply(s, q, { a: "stock", co: 1, n: 1 })).toMatch("涨停"); expect(apply(s, q, { a: "stock", co: 1, n: -1 })).toBeNull(); } else { expect(apply(s, q, { a: "stock", co: 1, n: -1 })).toMatch("跌停"); expect(apply(s, q, { a: "stock", co: 1, n: 1 })).toBeNull(); }
        turn(s);
      }
      expect(s.mkt!.trend[1]).toBe(0);
    }
  });
  it("跌停时付不起钱，也不会强卖那家股票", () => { const { s, p, P } = duo(6, ["black"], []); P.stocks[1] = 40; P.cash = 0; expect(apply(s, p, { a: "card", card: "black", co: 1 })).toBeNull(); s.profit[1] = -1000; s.round = 14; turn(s); expect(P.stocks[1]).toBe(40); });
  it("公司亏了股东按股份赔，赚了按股份分", () => {
    const { s, p, q, P, Q } = duo(7, [], []); s.price.fill(100); P.stocks = [30, 0, 0, 0, 0]; Q.stocks = [10, 0, 0, 0, 0]; s.profit = [-2000, 0, 0, 0, 0]; s.round = 4; turn(s);
    const a = P.stat["-loss"], b = Q.stat["-loss"]; expect(a).toBeGreaterThan(400); expect(a / b).toBeCloseTo(3, 1); void p; void q; expect(s.profit[0]).toBe(0);
    const g = duo(7, [], []); g.P.stocks = [30, 0, 0, 0, 0]; g.Q.stocks = [10, 0, 0, 0, 0]; g.s.profit = [4000, 0, 0, 0, 0]; g.s.round = 4; turn(g.s); expect(g.P.stat.dividend / g.Q.stat.dividend).toBeCloseTo(3, 1); expect(g.P.stat["-loss"] ?? 0).toBe(0);
  });
  it("内幕消息只有老板和停在公司的人看得到，轮末真的照它入账；联机时别人那份是空的", async () => {
    const { viewFor } = await import("../src/net.ts"); const { s, p, q, P, Q } = duo(11, [], []); P.cash = Q.cash = 50000; expect(inside(s, p, 1)).toBeNull();
    expect(apply(s, p, { a: "stock", co: 1, n: 5 })).toBeNull(); const v = inside(s, p, 1)!; expect(v).toBeTypeOf("number"); expect(inside(s, p, 2)).toBeNull(); expect(inside(s, q, 1)).toBeNull(); expect(inside(s, -1, 1)).toBeNull();
    s.mkt!.heard = [[], [], [q], [], []]; expect(inside(s, q, 2)).toBeTypeOf("number");
    for (const i of [-1, 0, 1, 2, 3]) { const w = viewFor(s, i); w.mkt!.next!.forEach((x, c) => expect(x).toBe(inside(s, i, c))); expect(w.mkt!.heard!.flat().every((k) => k === i)).toBe(true); for (let c = 0; c < 5; c++) expect(inside(w, i, c)).toBe(inside(s, i, c)); }
    const had = s.profit[1]; let biz = 0; const r = s.round; let g = 0; while (s.round === r && ++g < 3000) { biz = s.mkt!.biz[1]; const w = waiting(s)[0]; expect(apply(s, w, botAct(s, w, { stock: 0, cards: false }))).toBeNull(); } expect(s.profit[1] - had - biz).toBe(v); expect(s.mkt!.heard).toBeUndefined();
  });
  it("大家净买，轮末股价多涨；净卖就多跌，一轮有上限；同一轮买了又卖不算", () => {
    const { s, p, P } = duo(12, [], []); P.cash = 50000; for (const n of [20, -5]) expect(apply(s, p, { a: "stock", co: 0, n })).toBeNull(); expect(s.mkt!.flow![0]).toBe(15);
    // 停在这一轮的最后一步，只改净买卖几股，看同一步定出的新股价
    const r = s.round; let was = s, x = { a: "" } as ReturnType<typeof botAct>, w = 0, g = 0; while (s.round === r && ++g < 3000) { was = structuredClone(s); w = waiting(s)[0]; x = botAct(s, w, { stock: 0, cards: false }); expect(apply(s, w, x)).toBeNull(); }
    const end = (n: number) => { const c = structuredClone(was); c.price[0] = 100; c.mkt = { ...c.mkt!, base: c.price.slice(), trend: [0, 0, 0, 0, 0], biz: [0, 0, 0, 0, 0], work: [0, 0, 0, 0, 0], next: [0, 0, 0, 0, 0], flow: [n, 0, 0, 0, 0] }; expect(apply(c, w, x)).toBeNull(); return c.price[0]; };
    expect(end(20) - end(0)).toBeCloseTo(4, 1); expect(end(0) - end(-20)).toBeCloseTo(4, 1); expect(end(60)).toBe(end(20)); expect(end(-60)).toBe(end(-20));
  });
  it("从别人手里抢下老板，播报并涨价，一家一轮最多涨一次", () => {
    const { s, p, q, P, Q } = duo(8, [], []); P.cash = Q.cash = 50000; P.stuck = Q.stuck = 0; apply(s, p, { a: "stock", co: 2, n: 5 }); expect(s.ev.some((x) => x.k === "boss")).toBe(false); const was = s.price[2];
    apply(s, q, { a: "stock", co: 2, n: 6 }); expect(s.ev.find((x) => x.k === "boss")).toMatchObject({ p: q, co: 2, old: p }); expect(s.price[2]).toBeCloseTo(was * 1.05, 0); const now = s.price[2];
    apply(s, p, { a: "stock", co: 2, n: 5 }); expect(s.ev.find((x) => x.k === "boss")).toMatchObject({ p }); expect(s.price[2]).toBe(now);
  });
  it("每轮报一次行情，涨跌不过停板；以前开的局接着打也不出错", () => {
    const s = begin(4, 9, {}); delete s.mkt; let n = 0, g = 0, seen = -1;
    while (!s.over && ++g < 30000) { const p = waiting(s)[0]; expect(apply(s, p, botAct(s, p))).toBeNull(); n += s.ev.filter((x) => x.k === "market").length; if (s.round !== seen && s.mkt) { seen = s.round; s.price.forEach((v, c) => expect(Math.abs(v / s.mkt!.base[c] - 1)).toBeLessThan(RULES.stock.limit + 0.002)); } }
    expect(n).toBe(s.rounds - 1);
  }, 30000);
});

describe("随身载具商店", () => {
  const shop = (garage = true) => {
    const s = begin(2, 5, { first: 0, mode: { garage } });
    clean(s);
    s.players[0].pt = 500;
    return s;
  };
  const buy = (s: State, id: string, p = 0) => apply(s, p, { a: "vehicle", id, cost: 0 });
  it("关店、冒用别人的回合、未知商品、点券不足和移动限制都不能买", () => {
    expect(buy(shop(false), "bike")).toMatch(/未开启/);
    const s = shop(), P = s.players[0];
    expect(buy(s, "bike", 1)).toMatch(/轮到/);
    expect(buy(s, "remote")).toMatch(/没有/);
    P.stay = true; expect(buy(s, "bike")).toMatch(/停留/);
    P.stay = false; P.turtle = 1; expect(buy(s, "bus")).toMatch(/龟速/);
    expect(P.pt).toBe(500);
    P.turtle = 0; P.pt = 13; expect(buy(s, "bike")).toMatch(/不足/);
    expect(P.pt).toBe(13);
  });
  it("按服务端售价装备，不能连买、降级或重复装备，下一位重置", () => {
    const s = shop(), P = s.players[0];
    expect(buy(s, "moto")).toBeNull();
    expect([P.pt, maxDice(P)]).toEqual([340, 2]);
    expect(buy(s, "car")).toMatch(/已购买/);
    expect(buy(s, "bus")).toMatch(/已购买/);
    expect(apply(s, 0, { a: "roll", dice: 2 })).toBeNull();
    for (let i=0; i<100 && s.cur===0; i++) {
      const p=next(s); expect(apply(s,p,botAct(s,p))).toBeNull();
    }
    expect(s.cur).toBe(1);
    expect(s.vehicleBought).toBe(false);
    const t = shop(); t.players[0].car=3;
    expect(buy(t, "moto")).toMatch(/已有/);
    expect(buy(t, "car")).toMatch(/已有/);
  });
  it("单程仅掷指定范围的一颗，立即出发，不叠加或替换原车", () => {
    for (const [id, faces] of Object.entries({bike:[1,2,3],bus:[4,5,6],spring:[2,4,6]})) {
      const seen = new Set<number>();
      for (let seed=1;seed<=32;seed++) {
        const s=shop(); s.seed=seed; s.players[0].car=3;
        expect(buy(s,id)).toBeNull();
        const roll=s.ev.find(e=>e.k==="roll")!;
        seen.add(Number(roll.n));
        expect(roll.dice).toEqual([roll.n]);
        expect(s.players[0].car).toBe(3);
        expect(buy(s,id)).not.toBeNull();
      }
      expect([...seen].sort()).toEqual(faces);
    }
  });
});
