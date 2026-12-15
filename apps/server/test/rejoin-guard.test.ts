import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 根治「刷新/丢凭证后被算成第二个、第三个玩家」：
 * 每款游戏的服务器房间只要允许按名字入座，就必须经过统一的换设备接回规则
 * （SeatReclaim / tokenRoomLifecycle / attachedRoomReclaim 的 request），
 * 同名不能直接再开一个座位。新游戏忘了接这套规则，这个测试会直接失败。
 * 2026-12-15 我是大老板就是漏接的那一款。
 */
const dir = join(import.meta.dirname, "../src");
// 房间逻辑写在别的文件里的：cs-rooms 的入座在 cs-sockets
const handledElsewhere: Record<string, string> = { "cs-rooms.ts": "cs-sockets.ts" };

describe("所有游戏房间都走统一的同名接回规则", () => {
  const files = readdirSync(dir).filter(name => name.endsWith("-rooms.ts"));
  it("至少找到 30 款游戏", () => expect(files.length).toBeGreaterThan(30));
  for (const name of files) {
    it(name, () => {
      const source = readFileSync(join(dir, handledElsewhere[name] ?? name), "utf8");
      expect(source, `${name} 没接统一的接回规则`).toMatch(/tokenRoomLifecycle|SeatReclaim|attachedRoomReclaim/);
      expect(source, `${name} 按名字入座时没调用 request() 检查同名`).toMatch(/\.request\(/);
    });
  }
});
