import { beforeEach, expect, it, vi } from "vitest";
import { favoriteGame, readPlays, recordPlay } from "../src/play-log.ts";

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
});
it("同一局只记一次，并更新最近玩过", () => {
  expect(recordPlay("un", "A")).toBe(true);
  expect(recordPlay("un", "A")).toBe(false);
  recordPlay("un", "B"); recordPlay("cs", "A");
  expect(readPlays()).toMatchObject({ total: 3, games: { un: 2, "crime-scene": 1 } });
  expect(favoriteGame(readPlays())).toBe("un");
  expect(JSON.parse(localStorage.getItem("hall:recent")!)).toEqual(["crime-scene", "un"]);
});
it("坏数据当作没有记录", () => {
  localStorage.setItem("hall:plays", "{oops");
  expect(readPlays().total).toBe(0);
});
