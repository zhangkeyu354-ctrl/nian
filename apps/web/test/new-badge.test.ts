import { describe, it, expect } from "vitest";
import { isNewGame, isUpdatedGame, GAMES } from "../src/GameHall.tsx";

const t = (d: string) => Date.parse(d + "T12:00:00+09:00");
describe("「新」标签规则", () => {
  const a = { added: "2026-11-01" }, b = { added: "2026-11-05" }, c = { added: "2026-11-30" };
  it("上线 7 天内一定显示，即使之后又上了新游戏", () => {
    expect(isNewGame(b, [a, b, c], t("2026-11-11"))).toBe(true);
    expect(isNewGame(c, [a, b, c], t("2026-12-06"))).toBe(true);
  });
  it("超过 7 天、之后有更新的游戏上线，就不再显示", () => {
    expect(isNewGame(a, [a, b], t("2026-11-10"))).toBe(false);
    expect(isNewGame(b, [a, b, c], t("2026-12-01"))).toBe(false);
  });
  it("超过 7 天但之后一直没有新游戏，最近这一批继续显示", () => {
    expect(isNewGame(b, [a, b], t("2026-11-28"))).toBe(true);
    expect(isNewGame(c, [a, b, c], t("2027-01-15"))).toBe(true);
  });
  it("同一天上线的游戏一起显示（今天的三款都有「新」）", () => {
    const now = t("2026-11-30");
    for (const id of ["ww", "md", "jx"]) expect(isNewGame(GAMES.find((g) => g.id === id)!, GAMES, now)).toBe(true);
    expect(isNewGame(GAMES.find((g) => g.id === "nd")!, GAMES, now)).toBe(false);
  });
});

describe("「更新」标签规则", () => {
  it("大更新后 7 天内显示，之后消失", () => {
    const g = { updated: "2026-12-10" };
    expect(isUpdatedGame(g, [], t("2026-12-10"))).toBe(true);
    expect(isUpdatedGame(g, [], t("2026-12-16"))).toBe(true);
    expect(isUpdatedGame(g, [], t("2026-12-17"))).toBe(false);
    expect(isUpdatedGame(g, [], t("2026-12-09"))).toBe(false);
  });
  it("正在显示「新」的游戏不叠加「更新」", () => {
    const g = { added: "2026-12-08", updated: "2026-12-10" };
    expect(isUpdatedGame(g, [g], t("2026-12-11"))).toBe(false);
  });
  it("传情画意 12 月 10 日大更新后排到前面，有「更新」角标", () => {
    const tp = GAMES.find((g) => g.id === "tp")!;
    expect(isUpdatedGame(tp, GAMES, t("2026-12-11"))).toBe(true);
  });
});
