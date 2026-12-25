import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { viewFor } from "../../../packages/woodland/src/engine.ts";
import { botMove } from "../../../packages/woodland/src/bot.ts";
import { WL_LIMIT, WL_OFFLINE_MS, WlRooms } from "../src/wl-rooms.ts";
import { woodlandParty } from "../src/party-adapters/wl.ts";

const cleanup: (() => void)[] = [];
afterEach(() => { while (cleanup.length) cleanup.pop()!(); });
function table(names = ["甲", "乙"], bots = 0) {
  let now = 1_000_000; const dir = mkdtempSync(join(tmpdir(), "wl-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
  const store = new WlRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!; room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  const ids = room.file.players.map(p => p.id); room.command(ids[0], { type: "SETTINGS", settings: { starterId: ids[0] } }, true); room.command(ids[0], { type: "START" }, true);
  return { store, dir, room, ids, state: () => room.file.state!, pass: (ms: number) => { now += ms; } };
}
describe("万木成林房间", () => {
  it("到点没动就替他摸牌，不替他打牌", () => { const f = table(); f.room.tick(); f.pass(WL_LIMIT.turn * 1000 - 1000); expect(f.room.tick()).toBe(false); f.pass(9000); expect(f.room.tick()).toBe(true); expect(f.state().players[0].hand).toHaveLength(7); expect(f.state().players[0].trees).toHaveLength(0); });
  it("断线满 45 秒由电脑代打，回来就停；全桌都不在时停表", () => {
    const f = table(); f.room.connections.delete(f.ids[0]); f.room.tick(); expect(f.room.snapshot().wait).toMatchObject({ kind: "offline", seat: 0 }); f.pass(WL_OFFLINE_MS + 1000); f.room.tick(); f.pass(3000); expect(f.room.tick()).toBe(true); f.room.connections.set(f.ids[0], 1); expect(f.room.snapshot().players[0].auto).toBeUndefined();
    f.room.connections.clear(); f.room.tick(); const v = f.room.file.version; f.pass(900_000); expect(f.room.tick()).toBe(false); f.room.connections.set(f.ids[1], 1); f.room.tick(); expect(f.room.file.version).toBe(v);
  });
  it("打完一局，存档能读回，派对房拿得到名次和分数", () => {
    const f = table(["甲"], 3); for (let i = 0; f.state().step !== "over"; i++) { if (i > 5000) throw Error("打不完"); if (f.state().actor === 0) f.room.command(f.ids[0], botMove(viewFor(f.state(), 0), n => i % n), true); else { f.pass(20_000); f.room.tick(); } }
    const end = woodlandParty(f.store).result(f.room.code)!; expect(end.points).toEqual(f.state().result!.scores); expect(new WlRooms(f.dir, () => 1).get(f.room.code)!.phase).toBe("over"); expect(JSON.stringify(f.room.snapshot(f.room.file.players[0]))).not.toContain(f.room.file.players[0].token);
  });
});
