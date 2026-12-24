import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { statsGameName } from "../src/game-names.ts";

const hall = readFileSync(join(import.meta.dirname, "../../web/src/GameHall.tsx"), "utf8");
const games = [...hall.matchAll(/^\s*\{ ?id: "([a-z-]+)".*?\btitle: ?"([^"]+)"/gm)].map((m) => ({ id: m[1], title: m[2] }));
const PREFIX: Record<string, string> = { "crime-scene": "cs", tp: "dp", fa: "dp" };

describe("每日统计认得全部游戏", () => {
  it("大厅能读到游戏列表", () => expect(games.length).toBe([...hall.matchAll(/^\s*\{ ?id: "/gm)].length));
  for (const { id, title } of games) {
    it(`${title} 会记进开局数，名字和大厅一致`, () => {
      const room = id === "dbd" ? "ABC234" : `${PREFIX[id] ?? id}:ABC234`;
      expect(statsGameName(room, () => id)).toBe(title);
    });
  }
  it("房间大厅和语音不算开局", () => {
    expect(statsGameName("party:1234", () => undefined)).toBeNull();
    expect(statsGameName("voice:1234:2", () => undefined)).toBeNull();
    expect(statsGameName("party-public-watch", () => undefined)).toBeNull();
  });
});
