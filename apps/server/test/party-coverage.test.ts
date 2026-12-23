/**
 * 守门测试：大厅里的每一款游戏都必须能在派对房里玩。
 * 新加游戏时如果这里失败，说明还没接派对房，需要：
 *   1. apps/server/src/party-adapters/<代号>.ts 写接入层（参考 lobby.ts / versioned.ts / wt.ts），
 *   2. 在 apps/server/src/main.ts 的 attachParty([...]) 列表里加上，
 *   3. 在 apps/web/src/main.tsx 的 renderPartyGame 里加 case。
 * 不要为了让测试通过把游戏加进 NOT_IN_PARTY；只有用户明确同意不进派对的游戏才能放进去。
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const NOT_IN_PARTY: string[] = [];
const ALIAS: Record<string, string> = { "crime-scene": "cs" };
const DRAWING_MODES = ["tp", "fa"]; // 传情画意、纽约伪画家共用 drawing.ts

const hallIds = [...read("apps/web/src/GameHall.tsx").matchAll(/^\s*\{ ?id: "([a-z-]+)"/gm)].map((m) => ALIAS[m[1]] ?? m[1]);
const serverGames = new Set([
  ...readdirSync(join(root, "apps/server/src/party-adapters")).flatMap((f) => [...read("apps/server/src/party-adapters/" + f).matchAll(/game: "([a-z]+)"/g)].map((m) => m[1])),
  ...DRAWING_MODES,
]);
const mainTs = read("apps/server/src/main.ts");
const clientCases = new Set([...read("apps/web/src/main.tsx").matchAll(/case "([a-z]+)":/g)].map((m) => m[1]));

describe("房间覆盖全部游戏", () => {
  it("大厅能读到游戏列表", () => expect(hallIds.length).toBeGreaterThan(20));
  for (const id of hallIds.filter((g) => !NOT_IN_PARTY.includes(g))) {
    it(`${id} 有服务器接入层`, () => expect(serverGames.has(id), `${id} 缺 apps/server/src/party-adapters 接入层`).toBe(true));
    it(`${id} 在网页里能渲染`, () => expect(clientCases.has(id), `${id} 缺 renderPartyGame 的 case`).toBe(true));
  }
  it("每个接入层都注册进了 attachParty", () => {
    const block = mainTs.slice(mainTs.indexOf("attachParty(io"));
    const imported = [...mainTs.matchAll(/import \{ (\w+Party) \} from "\.\/party-adapters\//g)].map((m) => m[1]);
    for (const fn of imported) expect(block.includes(fn + "("), `${fn} 没有加进 attachParty 列表`).toBe(true);
  });
  it("每款游戏都登记进了 allStores（平滑更新防丢局）", () => {
    const start = mainTs.indexOf("function allStores()");
    const end = mainTs.indexOf("}", start);
    const block = mainTs.slice(start, end);
    const registered = new Set([...block.matchAll(/\b([a-z]+)\s*:/g)].map((m) => m[1]));
    for (const id of hallIds) {
      const key = DRAWING_MODES.includes(id) ? "dp" : id;
      expect(registered.has(key), `${id}（store 键 ${key}）未登记进 apps/server/src/main.ts 的 allStores()`).toBe(true);
    }
  });
});
