import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { Server } from "socket.io";
import * as pkmEngine from "../../../packages/splendor-pokemon/src/index.ts";
import type { PkmRoomAction } from "../../../packages/shared/src/pkm-protocol.ts";
import { what } from "../../../packages/abraca/src/what.ts";
import { AbracaRooms, OFFLINE_MS } from "../src/abraca-rooms.ts";
import { AG_BOT_MS, AG_OFFLINE_MS, AgRooms, loadAg } from "../src/ag-rooms.ts";
import { RETURN_MS } from "../src/empty-table.ts";
import { GH_OFFLINE_MS, GhRooms } from "../src/gh-rooms.ts";
import { LV_OFFLINE_MS, LvRooms } from "../src/lv-rooms.ts";
import { MI_OFFLINE_MS, MiRooms } from "../src/mi-rooms.ts";
import { attachPkm } from "../src/pkm-rooms.ts";
import { UcRooms } from "../src/uc-rooms.ts";
import { WeRooms } from "../src/we-rooms.ts";

// 全桌都掉线，再一个一个回来：后回来的人不能一露面就发现电脑替他走了。
const dirs: string[] = [];
beforeAll(async () => { await loadAg(); });
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });
const folder = () => { const d = mkdtempSync(join(tmpdir(), "empty-")); dirs.push(d); return d; };

type Room = { connections: Map<string, number>; partyHostId: string | null; file: { version: number }; command(id: string, action: never, party: boolean): void; tick(): boolean };
type Made = { room: Room; ids: string[]; tick?: () => boolean };
const games: [string, number, (clock: () => number) => Made][] = [
  ["美味水果串", MI_OFFLINE_MS, clock => { const s = new MiRooms(folder(), clock), m = s.createParty(["甲", "乙"], 0); return { room: s.get(m.code)! as unknown as Room, ids: m.seats.map(x => x.playerId) }; }],
  ["拉斯维加斯", LV_OFFLINE_MS, clock => { const s = new LvRooms(folder(), clock), m = s.createParty(["甲", "乙"], 0); return { room: s.get(m.code)! as unknown as Room, ids: m.seats.map(x => x.playerId) }; }],
  ["奥地利大饭店", GH_OFFLINE_MS, clock => { const s = new GhRooms(folder(), clock), m = s.createParty(["甲", "乙"], 0); return { room: s.get(m.code)! as unknown as Room, ids: m.seats.map(x => x.playerId) }; }],
  ["出包魔法师", OFFLINE_MS, clock => { const s = new AbracaRooms(what, folder(), clock), m = s.createParty(["甲", "乙"], 0, 0, { clock: 0 }); return { room: s.get(m.code)! as unknown as Room, ids: m.seats.map(x => x.playerId) }; }],
  ["农场主", AG_OFFLINE_MS, clock => {
    const s = new AgRooms(folder(), clock), m = s.createParty(["甲", "乙"], 0), room = s.get(m.code)!;
    return { room: room as unknown as Room, ids: m.seats.map(x => x.playerId), tick: () => room.tick(AG_BOT_MS, true) };
  }],
];

describe("全桌掉线再陆续回来", () => {
  it.each(games)("%s：先回来一个，另一个还有完整的等待时间；一直不回来才代走", (name, limit, open) => {
    let now = 1_000_000; const { room, ids, tick = () => room.tick() } = open(() => now);
    const wait = (ms: number) => { let any = false; for (const end = now + ms; now < end;) { now += 500; any = tick() || any; } return any; };
    room.partyHostId = ids[0]!; for (const id of ids) room.connections.set(id, 1);
    room.command(ids[0]!, { [name === "农场主" ? "t" : "type"]: "START" } as never, true); tick();
    // 先手是抽的，同一桌两种先后都来一遍：没轮到的人后回来不会代走，轮到的人一直不回来才代走
    const moved = ids.map(first => {
      room.connections.clear(); expect(wait(limit + 60_000)).toBe(false);
      room.connections.set(first, 1); const v = room.file.version;
      expect(wait(limit - 2000)).toBe(false); expect(room.file.version).toBe(v);
      return wait(20_000);
    });
    expect(moved).toContain(true);
  });

  it("谁是卧底：先回来的人不会触发跳过，这一步至少再留 25 秒；时间本来就够的不变", () => {
    let now = 1_000_000; const store = new UcRooms(folder(), () => now), room = store.get(store.createParty(["甲", "乙", "丙", "丁"], 0).code)!, ids = room.file.players.map(p => p.id);
    store.setPartyHost(room.code, ids[0]!); ids.forEach(id => room.connections.set(id, 1)); room.command(ids[0]!, { type: "START" }, true);
    const s = () => room.file.state!, first = s().deadline!; room.welcomeBack(); expect(s().deadline).toBe(Math.max(first, now + RETURN_MS));
    now += 90_000; room.welcomeBack(); expect(room.tick()).toBe(false); expect(s().phase).toBe("deal"); now += RETURN_MS; expect(room.tick()).toBe(true);
    s().phase = "reveal"; s().deadline = now + 100; room.welcomeBack(); expect(s().deadline).toBe(now + 100);
  });

  it("宝可梦：先回来的人不会触发代走，这一步至少再留 25 秒；时间本来就够的不变", () => {
    let now = 1_000_000; const io = new Server(createServer()), pkm = attachPkm(io, folder(), { maxRooms: 5, idleMs: 9e6, clock: () => now }, pkmEngine);
    try {
      const { room, seats } = pkm.create(false, ["甲", "乙"]), [a, b] = seats.map(x => x.playerId) as [string, string];
      room.presence(a, 1); room.presence(b, 1);
      const act = (i: number, action: PkmRoomAction) => room.act(seats[i]!.token, room.file.version, (room.file.seq[seats[i]!.playerId] ?? 0) + 1, action);
      act(0, { type: "READY" }); act(1, { type: "READY" }); act(0, { type: "START", firstPlayerId: b }); const full = room.file.deadline!;
      room.presence(a, -1); room.presence(b, -1); now += 10_000; room.presence(a, 1); expect(room.file.deadline).toBe(full);
      room.presence(a, -1); now += 120_000; expect(room.tick()).toBe(false);
      room.presence(a, 1); expect(room.tick()).toBe(false); now += RETURN_MS - 1; expect(room.tick()).toBe(false);
      now += 1; expect(room.tick()).toBe(true);
    } finally { io.close(); }
  });

  it("狼人真言：先回来的人不会触发跳过；白天还剩很久时倒计时不变", () => {
    let now = 1_000_000; const store = new WeRooms(folder(), () => now), room = store.get(store.createParty(["甲", "乙", "丙", "丁"], 0).code)!, ids = room.file.players.map(p => p.id);
    room.partyHostId = ids[0]!; ids.forEach(id => room.connections.set(id, 1)); room.command(ids[0]!, { type: "START" }, true);
    const s = () => room.file.state!, full = s().deadline!; room.welcomeBack(); expect(s().deadline).toBe(full);
    now += 90_000; room.welcomeBack(); expect(room.tick()).toBe(false); expect(s().phase).toBe("word"); now += RETURN_MS; expect(room.tick()).toBe(true); expect(s().phase).toBe("night");
  });
});
