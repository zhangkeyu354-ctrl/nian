import { mkdirSync, mkdtempSync, readFileSync, existsSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { markAlive, resumeSaves, shiftTimes } from "../src/resume.ts";
import { PartyStore } from "../src/party.ts";
import { RRRoom, type RRRoomFile } from "../src/rr-rooms.ts";

let root = "";
beforeEach(() => { root = mkdtempSync(join(tmpdir(), "resume-")); mkdirSync(join(root, "rooms")); mkdirSync(join(root, "party-rooms")); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("平滑更新：停机期间时间不走", () => {
  const at = 1_800_000_000_000;
  it("时间整体往后推，剩余秒数和先后不变；种子、版本号、分数不动", () => {
    const saved = { version: 12, seed: at, updatedAt: at - 5000, state: { deadline: at + 60_000, score: -3, seedB: at, list: [at + 1, 7, "x", null] } };
    expect(shiftTimes(saved, at, 20_000)).toEqual({ version: 12, seed: at, updatedAt: at + 15_000, state: { deadline: at + 80_000, score: -3, seedB: at, list: [at + 20_001, 7, "x", null] } });
  });
  it("眼疾手快的人机点击时间带小数，也一起往后推，重启后接得回", () => {
    let now = at - 60_000;
    const file: RRRoomFile = { game: "reflex-race", code: "ABCD", createdAt: "", stage: "lobby", hostId: null, players: [], target: 20, round: 0, seed: 1, startedAt: 0, lineup: [], commands: [] };
    const room = new RRRoom(file), token = room.claim("甲");
    room.lobby(token, { type: "ADD_BOT" }, now); room.lobby(token, { type: "START" }, now);
    file.seed = 7; const live = new RRRoom(file);
    for (; now < at; now += 100) { live.botTick(now); live.tick(now); }
    const taps = file.commands.filter(c => c.type === "TAP");
    expect(taps.some(c => !Number.isInteger(c.at))).toBe(true);
    const next = new RRRoom(shiftTimes(JSON.parse(JSON.stringify(file)), at, 33_000) as RRRoomFile);
    expect(next.state!.scores).toEqual(live.state!.scores);
    expect(next.state!.deadline).toBeCloseTo(live.state!.deadline + 33_000, 1);
  });
  it("启动时改好存档，只补一次；停太久就不补", () => {
    const file = join(root, "rooms", "ABCD.json"), now = Date.now();
    const deadline = () => JSON.parse(readFileSync(file, "utf8")).deadline;
    writeFileSync(file, JSON.stringify({ deadline: now + 30_000 }));
    markAlive(root, now - 10_000);
    expect(resumeSaves(root, now)).toBe(10_000);
    expect(deadline()).toBe(now + 44_000);
    expect(resumeSaves(root, now)).toBe(0);
    markAlive(root, now - 3 * 3600_000);
    expect(resumeSaves(root, now)).toBe(0);
    expect(deadline()).toBe(now + 44_000);
  });
  it("坏存档不影响启动；放了三天以上的房间文件清掉，别的文件不碰", () => {
    const old = join(root, "rooms", "OLDD.json"), bad = join(root, "rooms", "BADD.json"), other = join(root, "rooms", "notes.txt");
    for (const f of [old, bad, other]) writeFileSync(f, "{");
    const past = new Date(Date.now() - 4 * 24 * 3600_000); utimesSync(old, past, past); utimesSync(other, past, past);
    markAlive(root, Date.now() - 1000); resumeSaves(root);
    expect([old, bad, other].map(existsSync)).toEqual([false, true, true]);
  });
});

describe("重启后的房间", () => {
  it("那局没读回来就带回房间，读回来的照旧；聊天也接上", () => {
    const dir = join(root, "party-rooms"), store = new PartyStore(dir, new Map());
    const make = (code: string) => {
      const { room, member } = store.create("甲");
      member.activeSeat = { game: "fl", code, token: "t", playerId: "p" };
      room.status = { type: "IN_GAME", game: "fl", code, seatMemberIds: [member.id] };
      store.save(room); store.chats.set(room.code, [{ id: "1", memberId: member.id, text: "你好", at: 1 }]);
      return room.code;
    };
    const kept = make("GOOD"), lost = make("GONE");
    store.saveChats();
    const next = new PartyStore(dir, new Map());
    expect(next.releaseLost((_, code) => code === "GOOD")).toEqual(["fl"]);
    expect(next.get(kept).status.type).toBe("IN_GAME");
    expect(next.get(lost).status.type).toBe("LOBBY");
    expect(next.get(lost).members[0].activeSeat).toBeUndefined();
    expect(next.chats.get(kept)?.[0].text).toBe("你好");
    expect(new PartyStore(dir, new Map()).get(lost).status.type).toBe("LOBBY");
  });
});
