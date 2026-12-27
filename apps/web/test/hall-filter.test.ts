import { describe, expect, it } from "vitest";
import { CATEGORIES, GAMES, filterGames, SOLO_GAMES, NATIVE_SOLO_GAMES, BOT_SOLO_GAMES, groupSoloGames, soloKind } from "../src/GameHall.tsx";

describe("大厅筛选", () => {
  it("按人数：只留能容纳这么多人的游戏", () => {
    const four = filterGames(GAMES, 4, "");
    expect(four.length).toBeGreaterThan(0);
    expect(four.every((g) => g.min <= 4 && 4 <= g.max)).toBe(true);
    expect(four.some((g) => g.id === "ba")).toBe(true);
    expect(filterGames(GAMES, 2, "").some((g) => g.id === "ba")).toBe(false);
  });
  it("8+ 表示最多能到 8 人及以上", () => {
    const big = filterGames(GAMES, 8, "");
    expect(big.every((g) => g.max >= 8)).toBe(true);
    expect(big.some((g) => g.id === "cn")).toBe(true);
  });
  it("搜索中文名、英文名（不分大小写和空格）、类型", () => {
    expect(filterGames(GAMES, null, "牛头").map((g) => g.id)).toEqual(["nm"]);
    expect(filterGames(GAMES, null, "skull king").map((g) => g.id)).toEqual(["sk"]);
    expect(filterGames(GAMES, null, "FLIP7").map((g) => g.id)).toEqual(["fv", "fl"]);
    expect(filterGames(GAMES, null, "隐藏身份").length).toBeGreaterThan(2);
  });
  it("人数和搜索同时生效；没结果时返回空", () => {
    expect(filterGames(GAMES, 2, "犯罪现场")).toEqual([]);
    expect(filterGames(GAMES, null, "").length).toBe(GAMES.length);
  });
  it("每款游戏至少在一个分类里，分类里没有不存在的游戏", () => {
    const ids = new Set(GAMES.map((g) => g.id));
    for (const c of CATEGORIES) for (const id of c.games) expect(ids.has(id), `${c.label} 里的 ${id}`).toBe(true);
    for (const g of GAMES) expect(CATEGORIES.some((c) => c.games.includes(g.id)), `${g.title} 没有分类`).toBe(true);
  });
  it("按分类筛选，可以和人数一起用", () => {
    expect(filterGames(GAMES, null, "", "draw").map((g) => g.id).sort()).toEqual(["dd", "di", "dm", "fa", "hw", "tp", "tw"]);
    expect(filterGames(GAMES, 12, "Drawing Impostor", "draw").map((g) => g.id)).toEqual(["di"]);
    expect(filterGames(GAMES, 2, "画里有鬼", "draw")).toEqual([]);
    const duo2 = filterGames(GAMES, 2, "", "duo");
    expect(duo2.length).toBeGreaterThan(0);
    expect(duo2.every((g) => g.min <= 2)).toBe(true);
    expect(filterGames(GAMES, 2, "", "role").some((g) => g.id === "wt")).toBe(false);
  });
  it("1 人档区分专用单人和人机补位，既不重叠也不漏掉已支持的玩法", () => {
    const groups = groupSoloGames(filterGames(GAMES, 1, ""));
    const native = groups.native.map(g => g.id), bots = groups.bots.map(g => g.id);
    expect(native.slice().sort()).toEqual(NATIVE_SOLO_GAMES.slice().sort());
    expect(bots.slice().sort()).toEqual(BOT_SOLO_GAMES.slice().sort());
    expect(native.slice().sort()).toEqual(GAMES.filter(g => g.min === 1).map(g => g.id).sort());
    expect(groups.bots.every(g => g.min > 1)).toBe(true);
    expect(new Set([...native, ...bots]).size).toBe(SOLO_GAMES.length);
    expect(soloKind("nm")).toBe("native");
    expect(soloKind("rose")).toBe("bots");
    expect(soloKind("tp")).toBeNull();
    expect(soloKind("avalon")).toBeNull();
    expect(soloKind("dc")).toBeNull();
    expect(groupSoloGames(filterGames(GAMES, 1, "自然和弦")).bots).toEqual([]);
    expect(groupSoloGames(filterGames(GAMES, 1, "卡波")).native).toEqual([]);
    expect(groupSoloGames(filterGames(GAMES, 1, "", "draw")).native).toEqual([]);
    expect(filterGames(GAMES, 2, "").some(g => g.id === "rose")).toBe(false);
  });
  it("1 人档只列出一个人能开的游戏", () => {
    const solo = filterGames(GAMES, 1, "").map((g) => g.id);
    expect(solo).toContain("nm");
    expect(solo).toContain("dbd");
    expect(solo).not.toContain("dc");
    expect(solo).not.toContain("tp");
    expect(SOLO_GAMES.every((id) => GAMES.some((g) => g.id === id))).toBe(true);
  });
});
