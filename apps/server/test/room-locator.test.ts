import { describe, expect, it } from "vitest";
import { locateRoom } from "../src/room-locator.ts";

const sources = {
  party: (code: string) => code === "ABCD",
  games: [
    ["dd", (code: string) => code === "DRAW" || code === "ABCD"],
    ["dbd", (code: string) => code === "DBDG"],
    ["wt", (code: string) => code === "WITCH123"],
  ] as [string, (code: string) => boolean][],
};

describe("room locator", () => {
  it("locates a party room", () => expect(locateRoom("abcd", { ...sources, games: [] }).matches).toEqual([{ kind: "party", url: "/?party=ABCD" }]));
  it("locates game rooms without guessing code length", () => {
    expect(locateRoom("draw", sources).matches).toEqual([{ kind: "game", game: "dd", url: "/?game=dd&room=DRAW" }]);
    expect(locateRoom("witch123", sources).matches[0].game).toBe("wt");
    expect(locateRoom("dbdg", sources).matches[0].url).toBe("/?room=DBDG");
  });
  it("returns every collision", () => expect(locateRoom("ABCD", sources).matches).toHaveLength(2));
  it("returns an empty list when absent or invalid", () => {
    expect(locateRoom("NONE", sources).matches).toEqual([]);
    expect(locateRoom("x!", sources).matches).toEqual([]);
  });
});
