import { describe, it, expect } from "vitest";
import { isNewGame, GAMES } from "../src/GameHall.tsx";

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
