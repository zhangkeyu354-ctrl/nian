import { describe, expect, it } from "vitest";
import {
  ARROWS, BLANKS, CHAR_POOL, CHAR_TILES, CLAIM_MS, DECK_SIZE, HAND, MAX_COPIES, VOTE_MS,
  BASE_WORDS, DECK_VERSION, deckSpec, huLimit, isOut, PACK_IDS, PACK_TILES, PACKS, POOLS, SKELETON, SKELETON_COPIES, buildDeck, buildDeck2, createWM, handKey, normalizeRules, reduceWM, renderDeclaration, viewForWM,
  type Command, type Declaration, type PackId, type Tile, type WMState,
} from "../src/index.ts";

type Body = Command extends infer C ? (C extends unknown ? Omit<C, "actor" | "now"> : never) : never;
let clock = 1_000;
const act = (s: WMState, actor: number | "server", body: Body, now = (clock += 10)) => reduceWM(s, { ...body, actor, now } as Command);
const timeout = (s: WMState) => act(s, "server", { type: "TIMEOUT" }, s.deadline! + 1);
const game = (n = 2, seed = 7, dealer = 0) => createWM(Array.from({ length: n }, (_, i) => "玩家" + (i + 1)), { seed, dealer });
const charTile = (s: WMState, seat: number) => s.players[seat].hand.find((t) => t.k === "c")!;
/** 把某人的牌换成指定的牌（测试用） */
const setHand = (s: WMState, seat: number, tiles: Tile[]) => { s.players[seat].hand = tiles; };
const t = (id: number, ch: string): Tile => ({ id: 1000 + id, k: "c", ch });
const decl = (tiles: Tile[], mode: Declaration["mode"] = "sentence", fills: Record<string, string> = {}): Declaration => ({ mode, order: tiles.map((x) => x.id), fills, punct: [] });

describe("配牌", () => {
  it("每局 136 张：字牌 132、白板 2、左箭头 2，同一个字最多 4 张", () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const deck = buildDeck(seed);
      expect(deck).toHaveLength(DECK_SIZE);
      expect(DECK_SIZE).toBe(136);
      expect(deck.filter((x) => x.k === "c")).toHaveLength(CHAR_TILES);
      expect(deck.filter((x) => x.k === "b")).toHaveLength(BLANKS);
      expect(deck.filter((x) => x.k === "a")).toHaveLength(ARROWS);
      const count = new Map<string, number>();
      for (const x of deck) if (x.k === "c") count.set(x.ch, (count.get(x.ch) ?? 0) + 1);
      expect(Math.max(...count.values())).toBeLessThanOrEqual(MAX_COPIES);
      expect(new Set(deck.map((x) => x.id)).size).toBe(DECK_SIZE);
      const pool = new Set(CHAR_POOL.map(([c]) => c));
      expect([...count.keys()].every((c) => pool.has(c))).toBe(true);
    }
  });
  it("字池是 1500 个常用字，种子相同配牌相同", () => {
    expect(CHAR_POOL).toHaveLength(1500);
    expect(buildDeck(5)).toEqual(buildDeck(5));
    expect(buildDeck(5)).not.toEqual(buildDeck(6));
  });
  it("按字频加权：常用字出现得更多", () => {
    let top = 0;
    let tail = 0;
    const topSet = new Set(CHAR_POOL.slice(0, 50).map(([c]) => c));
    const tailSet = new Set(CHAR_POOL.slice(-50).map(([c]) => c));
    for (let seed = 0; seed < 40; seed++) for (const x of buildDeck(seed)) { if (topSet.has(x.ch)) top++; if (tailSet.has(x.ch)) tail++; }
    expect(top).toBeGreaterThan(tail * 5);
  });
  it("每人 13 张，庄家先摸成 14 张", () => {
    const s = game(4, 3, 2);
    expect(s.players.map((p) => p.hand.length)).toEqual([HAND, HAND, HAND + 1, HAND]);
    expect(s.turn).toBe(2);
    expect(s.phase).toBe("TURN");
    expect(s.wall).toHaveLength(DECK_SIZE - 4 * HAND - 1);
  });
});

describe("第 2 版配牌（基础牌库＋主题字库）", () => {
  const combos: PackId[][] = [[], ["animal"], ["food", "net"], ["body", "game", "poem"], ["adj", "action", "people"]];
  it("张数、每字上限、骨架字都在、同种子可复现", () => {
    for (const packs of combos) for (let seed = 0; seed < 30; seed++) {
      const deck = buildDeck2(seed, packs);
      expect(deck).toHaveLength(DECK_SIZE);
      const counts = new Map<string, number>();
      for (const t of deck) if (t.k === "c") counts.set(t.ch, (counts.get(t.ch) ?? 0) + 1);
      expect([...counts.values()].reduce((a, b) => a + b, 0)).toBe(CHAR_TILES);
      expect(Math.max(...counts.values())).toBeLessThanOrEqual(MAX_COPIES);
      for (const c of SKELETON) expect(counts.get(c) ?? 0).toBeGreaterThanOrEqual(SKELETON_COPIES);
      expect(deck.filter((t) => t.k === "b")).toHaveLength(BLANKS);
      expect(deck.filter((t) => t.k === "a")).toHaveLength(ARROWS);
      expect(deck.map((t) => t.id)).toEqual(deck.map((_, i) => i));
    }
    expect(buildDeck2(5, ["animal"])).toEqual(buildDeck2(5, ["animal"]));
    expect(buildDeck2(5)).not.toEqual(buildDeck2(6));
    expect(buildDeck2(3, ["food"], false).filter((t) => t.k === "c")).toHaveLength(DECK_SIZE);
  });
  it("选了主题字库，牌里明显多了这个主题的字", () => {
    for (const id of PACK_IDS) {
      const packChars = new Set(PACKS[id].entries.flatMap((e) => [...e]));
      let without = 0, withPack = 0;
      for (let seed = 0; seed < 20; seed++) {
        without += buildDeck2(seed).filter((t) => packChars.has(t.ch)).length;
        withPack += buildDeck2(seed, [id]).filter((t) => packChars.has(t.ch)).length;
      }
      expect(withPack - without, id).toBeGreaterThanOrEqual(20 * (PACK_TILES - 4));
    }
  });
  it("第 3 版换掉了难搭配的词（蝴蝶、胳膊、朋友、颜色…）", () => {
    const all = new Set([...BASE_WORDS.map(([w]) => w), ...PACK_IDS.flatMap((id) => PACKS[id].entries)]);
    for (const w of ["蝴蝶", "胳膊", "咖啡", "尴尬", "膝盖", "朋友", "颜色", "眼睛", "进行", "公安"]) expect(all.has(w), w).toBe(false);
    for (let seed = 0; seed < 20; seed++) for (const t of buildDeck2(seed, ["animal", "body", "food"])) expect(["蝶", "胳", "膊", "啡", "尬", "膝", "睛"]).not.toContain(t.ch);
  });
  it("主题字库每个至少 20 个条目，条目 1～3 个字", () => {
    for (const id of PACK_IDS) {
      expect(PACKS[id].entries.length, id).toBeGreaterThanOrEqual(20);
      for (const e of PACKS[id].entries) expect([...e].length, e).toBeGreaterThanOrEqual(1), expect([...e].length, e).toBeLessThanOrEqual(3);
    }
  });
  it("第 4 版：连接字每副都有，旧主题「情绪」并进形容心情，旧存档主题原样保留", () => {
    for (let seed = 0; seed < 20; seed++) {
      const chars = new Set(buildDeck2(seed, ["animal"]).map((t) => t.ch));
      for (const c of "也都和吗呢吧啊把被给让就很太还又") expect(chars.has(c), c).toBe(true);
    }
    expect(normalizeRules({ packs: ["mood" as PackId] }).packs).toEqual(["adj"]);
    expect(normalizeRules({ packs: ["love", "school"] as unknown as PackId[] }).packs).toEqual(["adj", "work"]);
    expect(normalizeRules({ packs: ["mood" as PackId], deck: 3 }).packs).toEqual(["mood"]);
  });
  it("比第 1 版重复字多（种类更少）", () => {
    let v1 = 0, v2 = 0;
    for (let seed = 0; seed < 30; seed++) {
      v1 += new Set(buildDeck(seed, POOLS.spoken).map((t) => t.ch)).size;
      v2 += new Set(buildDeck2(seed).map((t) => t.ch)).size;
    }
    expect(v2).toBeLessThan(v1);
  });
  it("只有开局快照带 deck:2 才用新配牌，旧存档重放仍是第 1 版", () => {
    const names = ["甲", "乙"];
    const base = { pool: "spoken" as const, chi: "next" as const, specials: true, modes: ["sentence" as const], packs: ["animal" as const] };
    const oldGame = createWM(names, { seed: 9, dealer: 0, rules: base });
    const newGame = createWM(names, { seed: 9, dealer: 0, rules: { ...base, deck: DECK_VERSION } });
    expect(oldGame.players[0].hand[0]).toEqual(buildDeck(9, POOLS.spoken)[0]);
    expect(newGame.players[0].hand[0]).toEqual(buildDeck2(9, ["animal"])[0]);
    const v2Game = createWM(names, { seed: 9, dealer: 0, rules: { ...base, deck: 2 } });
    expect(v2Game.players[0].hand[0]).toEqual(buildDeck2(9, ["animal"], true, 2)[0]);
    expect(normalizeRules({ ...base, deck: 3 }).deck).toBe(3);
    expect(normalizeRules({ ...base, deck: 2 }).deck).toBe(2);
    expect("deck" in normalizeRules(base)).toBe(false);
    expect(normalizeRules({ packs: ["poem", "animal", "x" as PackId, "food", "body"] }).packs).toEqual(["animal", "body", "food"]);
    expect(normalizeRules({}).packs).toEqual([]);
  });
});

describe("出牌、吃、弃牌胡", () => {
  it("打出后进入回应；只有下家能吃，吃后不摸牌直接出", () => {
    let s = game(3);
    const tile = charTile(s, 0);
    s = act(s, 0, { type: "DISCARD", tile: tile.id });
    expect(s.phase).toBe("CLAIM");
    expect(() => act(s, 2, { type: "CLAIM", response: "CHI" })).toThrow("只有下家可以吃牌");
    expect(() => act(s, 0, { type: "CLAIM", response: "HU" })).toThrow("不能吃或胡自己打出的牌");
    const wall = s.wall.length;
    s = act(s, 1, { type: "CLAIM", response: "CHI" });
    expect(s.phase).toBe("CLAIM"); // 还在等 3 号表态
    s = act(s, 2, { type: "CLAIM", response: "PASS" });
    expect(s.phase).toBe("TURN");
    expect(s.turn).toBe(1);
    expect(s.players[1].hand).toHaveLength(HAND + 1);
    expect(s.players[1].hand.some((x) => x.id === tile.id)).toBe(true);
    expect(s.players[0].discards).toHaveLength(0);
    expect(s.wall).toHaveLength(wall);
  });
  it("弃牌胡优先于吃，多人喊胡时离出牌人最近的人先", () => {
    let s = game(4);
    s = act(s, 0, { type: "DISCARD", tile: charTile(s, 0).id });
    s = act(s, 1, { type: "CLAIM", response: "CHI" });
    s = act(s, 3, { type: "CLAIM", response: "HU" });
    s = act(s, 2, { type: "CLAIM", response: "HU" });
    expect(s.phase).toBe("ARRANGE");
    expect(s.arrange!.who).toBe(2);
  });
  it("没人表态时到时间默认下家摸牌", () => {
    let s = game(3);
    s = act(s, 0, { type: "DISCARD", tile: charTile(s, 0).id });
    expect(CLAIM_MS).toBe(20_000);
    expect(s.deadline).toBe(clock + CLAIM_MS);
    s = timeout(s);
    expect(s.phase).toBe("TURN");
    expect(s.turn).toBe(1);
    expect(s.players[1].hand).toHaveLength(HAND + 1);
    expect(s.players[0].discards).toHaveLength(1);
  });
  it("双人局下家选摸牌就立刻摸", () => {
    let s = game(2);
    s = act(s, 0, { type: "DISCARD", tile: charTile(s, 0).id });
    s = act(s, 1, { type: "CLAIM", response: "DRAW" });
    expect(s.phase).toBe("TURN");
    expect(s.turn).toBe(1);
  });
  it("不轮到你不能出牌", () => {
    const s = game(2);
    expect(() => act(s, 1, { type: "DISCARD", tile: s.players[1].hand[0].id })).toThrow("还没轮到你");
  });
});

describe("胡牌检查", () => {
  const words = "我们今天一起去公园玩好不好".split("");
  it("一句话：14 张，可加标点，标点不占牌", () => {
    const tiles = [...words, "呀"].map((c, i) => t(i, c));
    const d = { ...decl(tiles), punct: Array.from({ length: 14 }, (_, i) => (i === 10 ? "，" : i === 13 ? "？" : "")) };
    expect(renderDeclaration(d, tiles).text).toBe("我们今天一起去公园玩好，不好呀？");
  });
  it("左箭头不能放在第一位；放在后面重复左边的字", () => {
    const arrow: Tile = { id: 2000, k: "a", ch: "" };
    const tiles = [arrow, ...words.map((c, i) => t(i, c))];
    expect(() => renderDeclaration(decl(tiles), tiles)).toThrow("左箭头不能放在第一位");
    const ok = [...words.slice(0, 2).map((c, i) => t(i, c)), arrow, ...words.slice(2, 13).map((c, i) => t(i + 2, c))];
    expect(renderDeclaration(decl(ok), ok).chars.slice(0, 3)).toEqual(["我", "们", "们"]);
  });
  it("七小对：7 个两字词，箭头只能当第二个字（叠词）", () => {
    const arrow: Tile = { id: 2000, k: "a", ch: "" };
    const pairs = ["哈", "我们", "今天", "一起", "公园", "好玩", "明白"];
    const tiles: Tile[] = [t(0, "哈"), arrow, ...pairs.slice(1).join("").split("").map((c, i) => t(i + 1, c))];
    expect(renderDeclaration(decl(tiles, "pairs"), tiles).text).toBe("哈哈 我们 今天 一起 公园 好玩 明白");
    const bad = [tiles[2], tiles[3], arrow, ...tiles.filter((x) => ![tiles[2], tiles[3], arrow].includes(x))];
    expect(() => renderDeclaration(decl(bad, "pairs"), bad)).toThrow("词的第一个字");
  });
  it("白板要填一个汉字", () => {
    const blank: Tile = { id: 3000, k: "b", ch: "" };
    const tiles = [...words.map((c, i) => t(i, c)), blank];
    expect(() => renderDeclaration(decl(tiles), tiles)).toThrow("白板要填上一个汉字");
    expect(() => renderDeclaration(decl(tiles, "sentence", { 3000: "ab" }), tiles)).toThrow("白板");
    expect(renderDeclaration(decl(tiles, "sentence", { 3000: "呀" }), tiles).text.endsWith("呀")).toBe(true);
  });
  it("必须正好是手上的 14 张", () => {
    const tiles = [...words, "呀"].map((c, i) => t(i, c));
    expect(() => renderDeclaration(decl(tiles.slice(1)), tiles)).toThrow("14 张");
    expect(() => renderDeclaration({ ...decl(tiles), order: [...tiles.slice(1).map((x) => x.id), 9999] }, tiles)).toThrow("14 张牌");
  });
});

/** 自摸提出胡牌，进入投票 */
const selfCall = (players: number) => {
  let s = game(players);
  const tiles = s.players[0].hand;
  s = act(s, 0, { type: "DECLARE", decl: decl(tiles) });
  return s;
};

describe("投票", () => {
  it("提出者不投，同意 ≥ 反对即通过（平票算通过）", () => {
    let s = selfCall(3);
    expect(s.phase).toBe("VOTE");
    expect(s.deadline).toBe(clock + VOTE_MS);
    expect(() => act(s, 0, { type: "VOTE", agree: true })).toThrow("提出胡牌的人不投票");
    s = act(s, 1, { type: "VOTE", agree: true });
    s = act(s, 2, { type: "VOTE", agree: false });
    expect(s.phase).toBe("FINISHED");
    expect(s.result).toMatchObject({ kind: "win", who: 0, from: null });
    expect(s.events.at(-2)).toMatchObject({ t: "VOTED", agree: 1, reject: 1, pass: true });
  });
  it("反对多于同意就否决；没投的算同意", () => {
    let s = selfCall(4);
    s = act(s, 1, { type: "VOTE", agree: false });
    s = act(s, 2, { type: "VOTE", agree: false });
    s = timeout(s);
    expect(s.events.find((e) => e.t === "VOTED")).toMatchObject({ agree: 1, reject: 2, pass: false });
    let s2 = selfCall(4);
    s2 = act(s2, 1, { type: "VOTE", agree: false });
    s2 = timeout(s2);
    expect(s2.phase).toBe("FINISHED");
  });
  it("自摸被否：照常打一张，同一手牌不能原样再提", () => {
    let s = selfCall(2);
    s = act(s, 1, { type: "VOTE", agree: false });
    expect(s.phase).toBe("TURN");
    expect(s.turn).toBe(0);
    expect(s.players[0].hand).toHaveLength(HAND + 1);
    expect(() => act(s, 0, { type: "DECLARE", decl: decl(s.players[0].hand) })).toThrow("刚被否决");
    s = act(s, 0, { type: "DISCARD", tile: s.players[0].hand[0].id });
    expect(s.phase).toBe("CLAIM");
  });
  it("弃牌胡被否：那张牌留在弃牌区，出牌人的下家照常摸牌", () => {
    let s = game(3);
    const tile = charTile(s, 0);
    s = act(s, 0, { type: "DISCARD", tile: tile.id });
    s = act(s, 2, { type: "CLAIM", response: "HU" });
    s = act(s, 1, { type: "CLAIM", response: "DRAW" });
    expect(s.phase).toBe("ARRANGE");
    const tiles = [...s.players[2].hand, tile];
    s = act(s, 2, { type: "DECLARE", decl: decl(tiles) });
    s = act(s, 0, { type: "VOTE", agree: false });
    s = act(s, 1, { type: "VOTE", agree: false });
    expect(s.phase).toBe("TURN");
    expect(s.turn).toBe(1);
    expect(s.players[0].discards.map((x) => x.id)).toContain(tile.id);
    expect(s.players[2].hand).toHaveLength(HAND);
    expect(s.rejected[2]).toBe(handKey(tiles.map((x) => x.id)));
  });
  it("弃牌胡通过：那张牌进胡牌人的手里，本局结束", () => {
    let s = game(2);
    const tile = charTile(s, 0);
    s = act(s, 0, { type: "DISCARD", tile: tile.id });
    s = act(s, 1, { type: "CLAIM", response: "HU" });
    s = act(s, 1, { type: "DECLARE", decl: decl([...s.players[1].hand, tile], "pairs") });
    s = act(s, 0, { type: "VOTE", agree: true });
    expect(s.result).toMatchObject({ kind: "win", who: 1, from: 0 });
    expect(s.players[0].discards).toHaveLength(0);
    expect(s.players[1].hand).toHaveLength(HAND + 1);
    expect(() => act(s, 0, { type: "DISCARD", tile: 0 })).toThrow("已经结束");
  });
  it("喊胡后放弃：牌留在弃牌区，轮次照走", () => {
    let s = game(2);
    s = act(s, 0, { type: "DISCARD", tile: charTile(s, 0).id });
    s = act(s, 1, { type: "CLAIM", response: "HU" });
    s = act(s, 1, { type: "CANCEL" });
    expect(s.phase).toBe("TURN");
    expect(s.turn).toBe(1);
    expect(s.players[0].discards).toHaveLength(1);
  });
});

describe("流局", () => {
  it("牌堆摸完无人胡就流局", () => {
    let s = game(2, 11);
    let guard = 0;
    while (s.phase !== "FINISHED" && guard++ < 500) {
      if (s.phase === "TURN") s = act(s, s.turn, { type: "DISCARD", tile: s.players[s.turn].hand[0].id });
      else if (s.phase === "CLAIM") s = timeout(s);
    }
    expect(s.result).toMatchObject({ kind: "exhaust", who: null });
    expect(s.wall).toHaveLength(0);
    expect(s.events.at(-1)).toEqual({ t: "EXHAUST" });
  });
});

describe("隐藏信息", () => {
  it("只看得到自己的手牌，看不到牌堆", () => {
    const s = game(3);
    const v = viewForWM(s, 1);
    expect(v.hand).toEqual(s.players[1].hand);
    expect(v.players.map((p) => p.count)).toEqual([14, 13, 13]);
    expect(JSON.stringify(v)).not.toContain(JSON.stringify(s.players[0].hand[0]));
    expect("wall" in v && typeof v.wall).toBe("number");
  });
  it("结束前不公开别人的手牌，结束后公开所有人的最后一手", () => {
    let s = selfCall(2);
    expect(viewForWM(s, 1).hands).toBeNull();
    s = act(s, 1, { type: "VOTE", agree: true });
    const v = viewForWM(s, 1);
    expect(v.hands).toEqual(s.players.map((p) => p.hand));
  });
  it("投票中不公开谁投了什么", () => {
    let s = selfCall(3);
    s = act(s, 1, { type: "VOTE", agree: false });
    const v = viewForWM(s, 2);
    expect(v.vote!.voted).toEqual([1]);
    expect(v.vote!.myVote).toBeNull();
    expect(JSON.stringify(v.vote)).not.toContain("votes");
  });
});

describe("坐庄", () => {
  it("胡牌后由首胡者坐庄", async () => {
    const { nextDealer } = await import("../src/index.ts");
    let s = game(3, 7, 0);
    s = act(s, 0, { type: "DISCARD", tile: charTile(s, 0).id });
    s = act(s, 2, { type: "CLAIM", response: "HU" });
    s = act(s, 1, { type: "CLAIM", response: "DRAW" });
    const tile = s.arrange!.tile;
    s = act(s, 2, { type: "DECLARE", decl: decl([...s.players[2].hand, tile]) });
    s = timeout(s);
    expect(nextDealer(s)).toBe(2);
  });
  it("流局庄家不变", async () => {
    const { nextDealer } = await import("../src/index.ts");
    let s = game(3, 5, 1);
    expect(() => nextDealer(s)).toThrow();
    while (s.phase !== "FINISHED") s = s.phase === "TURN" ? act(s, s.turn, { type: "DISCARD", tile: s.players[s.turn].hand[0].id }) : timeout(s);
    expect(s.result!.kind).toBe("exhaust");
    expect(nextDealer(s)).toBe(1);
  });
});

describe("随机对局", () => {
  it("牌数守恒、一直能走到结束", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const n = 2 + (seed % 3);
      let s = game(n, seed, seed % n);
      let r = seed;
      const rand = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
      let steps = 0;
      while (s.phase !== "FINISHED") {
        expect(++steps).toBeLessThan(2000);
        const total = s.wall.length + s.players.reduce((a, p) => a + p.hand.length + p.discards.length, 0);
        expect(total).toBe(DECK_SIZE);
        if (s.phase === "TURN") {
          const hand = s.players[s.turn].hand;
          s = rand() < 0.03 && s.rejected[s.turn] !== handKey(hand.map((x) => x.id)) && hand.every((x) => x.k !== "b") && hand[0].k !== "a"
            ? act(s, s.turn, { type: "DECLARE", decl: decl(hand, "sentence") })
            : act(s, s.turn, { type: "DISCARD", tile: hand[Math.floor(rand() * hand.length)].id });
        } else if (s.phase === "CLAIM") {
          const next = (s.last!.by + 1) % n;
          for (let i = 0; i < n && s.phase === "CLAIM"; i++) {
            if (i === s.last!.by || s.claims[i]) continue;
            const x = rand();
            const blocked = s.rejected[i] === handKey([...s.players[i].hand, s.last!.tile].map((t) => t.id));
            const res = x < 0.03 && !blocked ? "HU" : i === next ? (x < 0.3 ? "CHI" : "DRAW") : "PASS";
            s = act(s, i, { type: "CLAIM", response: res });
          }
        } else if (s.phase === "ARRANGE") s = act(s, s.arrange!.who, { type: "CANCEL" });
        else if (s.phase === "VOTE") s = act(s, (s.vote!.who + 1) % n, { type: "VOTE", agree: rand() < 0.4 }, clock + 1), s.phase === "VOTE" && (s = timeout(s));
      }
      expect(["win", "exhaust"]).toContain(s.result!.kind);
    }
  });
});

describe("房间设置", () => {
  const g = (rules: Parameters<typeof createWM>[1]["rules"], n = 3) => createWM(Array.from({ length: n }, (_, i) => "玩家" + (i + 1)), { seed: 11, dealer: 0, rules });
  it("关掉特殊牌：136 张全是字牌", () => {
    const deck = buildDeck(3, CHAR_POOL, false);
    expect(deck).toHaveLength(DECK_SIZE);
    expect(deck.every((x) => x.k === "c")).toBe(true);
    const s = g({ specials: false });
    expect([...s.wall, ...s.players.flatMap((p) => p.hand)].every((x) => x.k === "c")).toBe(true);
  });
  it("只吃上家：非下家不能吃；谁都能吃：近的先吃，吃完轮到他出牌", () => {
    let s = g({ chi: "next" });
    s = act(s, 0, { type: "DISCARD", tile: s.players[0].hand[0].id });
    expect(() => act(s, 2, { type: "CLAIM", response: "CHI" })).toThrow("只有下家");
    let a = g({ chi: "all" });
    const tile = a.players[0].hand[0];
    a = act(a, 0, { type: "DISCARD", tile: tile.id });
    a = act(a, 2, { type: "CLAIM", response: "CHI" });
    a = act(a, 1, { type: "CLAIM", response: "DRAW" });
    expect(a.phase).toBe("TURN");
    expect(a.turn).toBe(2);
    expect(a.players[2].hand.some((x) => x.id === tile.id)).toBe(true);
    expect(a.players[0].discards).toHaveLength(0);
    // 下家也吃时下家优先
    let b = g({ chi: "all" });
    b = act(b, 0, { type: "DISCARD", tile: b.players[0].hand[0].id });
    b = act(b, 2, { type: "CLAIM", response: "CHI" });
    b = act(b, 1, { type: "CLAIM", response: "CHI" });
    expect(b.turn).toBe(1);
    // 非下家不能摸牌
    let c = g({ chi: "all" });
    c = act(c, 0, { type: "DISCARD", tile: c.players[0].hand[0].id });
    expect(() => act(c, 2, { type: "CLAIM", response: "DRAW" })).toThrow("只有下家摸牌");
  });
  it("三二胡：4 个三字词＋1 个两字词，箭头不能当词首", () => {
    const chars = "图书馆电影院动物园博物馆朋友".split("");
    const tiles = chars.map((c, i) => t(i, c));
    expect(renderDeclaration(decl(tiles, "words32"), tiles).text).toBe("图书馆 电影院 动物园 博物馆 朋友");
    const arrow: Tile = { id: 2000, k: "a", ch: "" };
    const bad = [...tiles.slice(0, 3), arrow, ...tiles.slice(4)];
    expect(() => renderDeclaration(decl(bad, "words32"), bad)).toThrow("词的第一个字");
    const ok = [...tiles.slice(0, 12), t(20, "哈"), arrow];
    expect(renderDeclaration(decl(ok, "words32"), ok).text.endsWith("哈哈")).toBe(true);
  });
  it("没开的胡法不能提", () => {
    const tiles = "图书馆电影院动物园博物馆朋友".split("").map((c, i) => t(i, c));
    expect(() => renderDeclaration(decl(tiles, "words32"), tiles, ["sentence"])).toThrow("没开三二胡");
    let s = g({ modes: ["pairs"], specials: false }, 2);
    expect(() => act(s, 0, { type: "DECLARE", decl: decl(s.players[0].hand, "sentence") })).toThrow("没开一句话");
    s = act(s, 0, { type: "DECLARE", decl: decl(s.players[0].hand, "pairs") });
    expect(s.phase).toBe("VOTE");
  });
  it("三二胡投票通过就结束本局", () => {
    let s = g({ modes: ["words32"], specials: false }, 2);
    s = act(s, 0, { type: "DECLARE", decl: decl(s.players[0].hand.filter((x) => x.k === "c").length === 14 ? s.players[0].hand : s.players[0].hand, "words32", Object.fromEntries(s.players[0].hand.filter((x) => x.k === "b").map((x) => [String(x.id), "好"]))) });
    s = act(s, 1, { type: "VOTE", agree: true });
    expect(s.phase).toBe("FINISHED");
    expect(s.result?.kind).toBe("win");
    expect(s.result?.text.split(" ").map((w) => [...w].length)).toEqual([3, 3, 3, 3, 2]);
  });
  it("旧调用不传设置：保持旧规则", () => {
    const s = game(2);
    expect(s.rules).toEqual({ pool: "written", chi: "next", specials: true, modes: ["sentence", "pairs"], packs: [], multiHu: true });
  });
});

describe("8 人版：牌库随人数扩大", () => {
  it("4 人以下规格不变，每多 1 人加 34 张，按比例加骨架字、上限、白板箭头", () => {
    expect(deckSpec(2)).toEqual({ size: 136, specials: 2, skeleton: 3, maxCopies: 4, packTiles: 16 });
    expect(deckSpec(4)).toEqual(deckSpec(2));
    expect(deckSpec(5).size).toBe(170);
    expect(deckSpec(8)).toEqual({ size: 272, specials: 4, skeleton: 6, maxCopies: 8, packTiles: 32 });
  });
  it("4 人以下配牌和改之前完全一样（旧存档重放不变）", () => {
    for (const seed of [1, 9, 77]) expect(buildDeck2(seed, ["animal"], true, 3, 4)).toEqual(buildDeck2(seed, ["animal"], true, 3));
  });
  it.each([5, 6, 7, 8])("%i 人：张数对、每字不超上限，发完牌每人还能摸约 21 轮", (n) => {
    const spec = deckSpec(n);
    for (const packs of [[], ["food", "net", "body"]] as PackId[][]) {
      const deck = buildDeck2(31 + n, packs, true, 3, n);
      expect(deck).toHaveLength(spec.size);
      expect(deck.filter((x) => x.k === "b")).toHaveLength(spec.specials);
      expect(deck.filter((x) => x.k === "a")).toHaveLength(spec.specials);
      const count = new Map<string, number>();
      for (const x of deck) if (x.k === "c") count.set(x.ch, (count.get(x.ch) ?? 0) + 1);
      expect(Math.max(...count.values())).toBeLessThanOrEqual(spec.maxCopies);
      for (const c of SKELETON) expect(count.get(c)).toBeGreaterThanOrEqual(spec.skeleton);
      expect(new Set(deck.map((x) => x.id)).size).toBe(spec.size);
    }
    const s = createWM(Array.from({ length: n }, (_, i) => "玩家" + i), { seed: 5, dealer: 0, rules: { ...normalizeRules({}), deck: 3 } });
    expect(s.players.every((p, i) => p.hand.length === (i === 0 ? HAND + 1 : HAND))).toBe(true);
    expect(Math.floor((s.wall.length + 1) / n)).toBeGreaterThanOrEqual(20);
  });
  it("9 人开不了", () => {
    expect(() => game(9)).toThrow("2–8");
  });
});

describe("算分与多人续胡", () => {
  it("可胡人数 = 人数 − 3，至少 1 个", () => {
    expect([2, 3, 4, 5, 6, 7, 8].map((n) => huLimit(n))).toEqual([1, 1, 1, 2, 3, 4, 5]);
    expect([2, 5, 8].map((n) => huLimit(n, false))).toEqual([1, 1, 1]);
    expect(normalizeRules({}).multiHu).toBe(true);
    expect(normalizeRules({ multiHu: false }).multiHu).toBe(false);
  });
  it("一句话自摸：在场每人赔 4 分", () => {
    let s = selfCall(4);
    for (const i of [1, 2, 3]) s = act(s, i, { type: "VOTE", agree: true });
    expect(s.phase).toBe("FINISHED");
    expect(s.hus).toHaveLength(1);
    expect(s.hus[0].pay).toEqual([12, -4, -4, -4]);
  });
  it("七小对点炮：只由出牌人赔 1 分", () => {
    let s = game(3);
    const tile = charTile(s, 0);
    s = act(s, 0, { type: "DISCARD", tile: tile.id });
    s = act(s, 2, { type: "CLAIM", response: "HU" });
    s = act(s, 1, { type: "CLAIM", response: "DRAW" });
    s = act(s, 2, { type: "DECLARE", decl: decl([...s.players[2].hand, tile], "pairs") });
    s = act(s, 0, { type: "VOTE", agree: true });
    s = act(s, 1, { type: "VOTE", agree: true });
    expect(s.hus[0].pay).toEqual([-1, 0, 1]);
    expect(s.hus[0].points).toBe(1);
  });
  it("5 人局：第一个胡的人离场，其余人从他下家接着打；第二个胡了才结束，已离场的人不再赔", () => {
    let s = game(5, 21, 0);
    s = act(s, 0, { type: "DECLARE", decl: decl(s.players[0].hand) });
    for (const i of [1, 2, 3, 4]) s = act(s, i, { type: "VOTE", agree: true });
    expect(s.phase).toBe("TURN");
    expect(s.hus.map((h) => h.who)).toEqual([0]);
    expect(s.hus[0].pay).toEqual([16, -4, -4, -4, -4]);
    expect(s.turn).toBe(1);
    expect(isOut(s, 0)).toBe(true);
    // 4 号出牌后轮到 1 号（跳过已离场的 0 号），0 号不能吃胡
    s = act(s, 1, { type: "DISCARD", tile: charTile(s, 1).id });
    expect(() => act(s, 0, { type: "CLAIM", response: "PASS" })).toThrow("已经胡了");
    for (const i of [3, 4]) s = act(s, i, { type: "CLAIM", response: "PASS" });
    s = act(s, 2, { type: "CLAIM", response: "DRAW" });
    for (const i of [2, 3]) s = act(s, i, { type: "DISCARD", tile: charTile(s, i).id }), (s = timeout(s));
    s = act(s, 4, { type: "DISCARD", tile: charTile(s, 4).id });
    s = timeout(s);
    expect(s.turn).toBe(1);
    // 1 号自摸一句话：只有在场的 2、3、4 号赔
    s = act(s, 1, { type: "DECLARE", decl: decl(s.players[1].hand) });
    for (const i of [0, 2, 3, 4]) s = act(s, i, { type: "VOTE", agree: true });
    expect(s.phase).toBe("FINISHED");
    expect(s.hus[1].pay).toEqual([0, 12, -4, -4, -4]);
    expect(s.result).toMatchObject({ kind: "win", who: 0 });
    expect(viewForWM(s, 2).hus).toHaveLength(2);
  });
  it("没胡满就摸完：照样结束，结果记第一个胡的人", () => {
    let s = game(5, 3, 0);
    s = act(s, 0, { type: "DECLARE", decl: decl(s.players[0].hand) });
    for (const i of [1, 2, 3, 4]) s = act(s, i, { type: "VOTE", agree: true });
    let guard = 0;
    while (s.phase !== "FINISHED" && guard++ < 2000) {
      if (s.phase === "TURN") s = act(s, s.turn, { type: "DISCARD", tile: s.players[s.turn].hand[0].id });
      else if (s.phase === "CLAIM") s = timeout(s);
    }
    expect(s.phase).toBe("FINISHED");
    expect(s.wall).toHaveLength(0);
    expect(s.result).toMatchObject({ kind: "win", who: 0 });
  });
});
