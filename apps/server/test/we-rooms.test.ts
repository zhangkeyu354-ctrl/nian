import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { WE_DEFAULTS, type WeAction } from "../../../packages/werewords/src/protocol.ts";
import { WE_ALL } from "../../../packages/werewords/src/words.ts";
import { werewordsParty } from "../src/party-adapters/we.ts";
import { WeRooms } from "../src/we-rooms.ts";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
function open(n: number) {
  const dir = mkdtempSync(join(tmpdir(), "we-")); dirs.push(dir);
  let now = 1000;
  const store = new WeRooms(dir, () => now), room = store.create();
  const seats = Array.from({ length: n }, (_, i) => room.claim("玩家" + i));
  seats.forEach((s) => room.connections.set(s.playerId, 1));
  const act = (i: number, a: object, party = false) => room.command(seats[i].playerId, { match: room.file.match, ...a } as WeAction, party);
  const view = (i: number, party = false) => room.snapshot(room.me(seats[i].token), party);
  return { dir, store, room, seats, act, view, later: (ms: number) => { now += ms; return room.tick(); }, clock: () => now };
}

describe("狼人真言房间", () => {
  it("每一步发给每个人的数据里，都没有他不该知道的词和身份", () => {
    for (let round = 0; round < 25; round++) {
      const t = open(9);
      t.act(0, { type: "SETTINGS", settings: { ...WE_DEFAULTS, fortune: true, minion: true, beholder: true, apprentice: true, thing: true } });
      t.act(0, { type: "START" });
      const s = t.room.file.state!, all = WE_ALL.flat();
      const scan = () => t.seats.forEach((seat, i) => {
        const v = t.view(i), text = JSON.stringify(v), role = s.roles[seat.playerId], mayor = s.mayor === seat.playerId;
        expect(text).not.toContain(seat.token);
        expect(v.outcome).toBeNull(); expect(v.word).toBeNull(); expect(v.wolves).toEqual([]);
        if (!mayor) expect(v.candidates).toBeNull();
        const words = [v.secret!.word, ...(v.candidates ?? [])].filter(Boolean);
        if (!words.length) expect(all.some((w) => text.includes(`"${w}"`))).toBe(false);
        if (v.secret!.word && !mayor) expect(role === "werewolf" || role === "seer" || (role === "apprentice" && s.roles[s.mayor] === "seer")).toBe(true);
        if (!["werewolf", "minion"].includes(role)) expect(v.secret!.wolves).toBeNull();
        expect(v.lateUntil).toBeNull();
      });
      scan();
      const spectator = t.room.snapshot(undefined); expect(spectator.secret).toBeNull(); expect(spectator.candidates).toBeNull();
      expect(spectator.deck).toEqual([...spectator.deck].sort());
      t.later(30_000); expect(t.room.phase).toBe("night"); scan();
      t.later(25_000); expect(t.room.phase).toBe("day"); scan();
      t.later(243_000); expect(t.room.phase).toBe("vote");
      expect(t.view(3).word).toBe(s.word); expect(t.view(3).outcome).toBeNull();
      t.act(3, { type: "VOTE", target: t.seats[4].playerId });
      expect(t.view(5).voted).toEqual([t.seats[3].playerId]); expect(JSON.stringify({ ...t.view(5), seats: 0, players: 0, secret: 0, mayor: 0, voted: 0 })).not.toContain(t.seats[4].playerId);
      t.later(64_000); expect(t.view(1).outcome!.roles).toHaveLength(9);
    }
  });
  it("分身怪、极速局：偷看的结果和公开的字不提前漏出去", () => {
    for (let round = 0; round < 25; round++) {
      const t = open(9);
      t.act(0, { type: "SETTINGS", settings: { ...WE_DEFAULTS, thing: true, doppel: true, speed: true } }); t.act(0, { type: "START" });
      const s = t.room.file.state!, d = t.seats.findIndex((x) => s.roles[x.playerId] === "doppel"), other = (d + 1) % 9;
      const boss = t.seats.findIndex((x) => x.playerId === s.mayor);
      if (boss === d) expect(t.view(d).candidates).toBeNull();
      t.act(d, { type: "COPY", target: t.seats[other].playerId });
      t.seats.forEach((_, i) => { if (i !== d) expect(t.view(i).secret!.copied).toBeNull(); });
      expect(t.view(d).secret!.copied).toEqual({ id: t.seats[other].playerId, role: s.roles[t.seats[other].playerId] });
      expect(t.view(other).deck).toContain("doppel");
      t.later(45_000); expect(t.room.phase).toBe("night"); expect(Array.from(s.word || t.room.file.state!.word).length).toBeGreaterThanOrEqual(3);
      t.seats.forEach((_, i) => expect(t.view(i).mask).toBeNull());
      t.later(25_000); expect(t.room.phase).toBe("day"); const m = t.view(3).mask!; expect(m).toHaveLength(Array.from(t.room.file.state!.word).length); expect(m.some((c) => c === null)).toBe(true);
    }
  });
  it("双人局：桌上那张牌结算前不公开，赢家按个人算", () => {
    const t = open(2); t.act(0, { type: "START" });
    expect(t.view(0).deck).toEqual(["seer", "villager", "werewolf"]); expect(JSON.stringify(t.view(1))).not.toContain('"extra"');
    t.later(30_000); t.later(25_000); t.later(243_000); t.later(64_000);
    const o = t.view(0).outcome!; expect(o.extra).toBe(t.room.file.state!.extra); expect(t.room.winnerSeats()).toEqual(o.winners.map((id) => t.seats.findIndex((x) => x.playerId === id)));
  });
  it("自己写的词只给房主看，不够五个不能开局", () => {
    const t = open(3);
    t.act(0, { type: "SETTINGS", settings: { ...WE_DEFAULTS, custom: true } });
    t.act(0, { type: "CUSTOM", words: "火锅\n奶茶\n月亮" });
    expect(() => t.act(0, { type: "START" })).toThrow(/至少/);
    expect(t.view(0).customWords).toHaveLength(3); expect(t.view(1)).toMatchObject({ customWords: null, customCount: 3 });
    expect(() => t.act(1, { type: "CUSTOM", words: "a" })).toThrow(/房主/);
    t.act(0, { type: "CUSTOM", words: "火锅，奶茶，月亮，雨伞，冰箱" }); t.act(0, { type: "START" }); t.later(30_000);
    expect(["火锅", "奶茶", "月亮", "雨伞", "冰箱"]).toContain(t.room.file.state!.word);
  });
  it("人不够、有人掉线、不是房主都不能开局；被拒绝时房间不变", () => {
    const t = open(1); expect(() => t.act(0, { type: "START" })).toThrow(/至少 2/);
    const u = open(3); const v = u.room.file.version;
    expect(() => u.act(1, { type: "START" })).toThrow(/房主/);
    u.room.connections.delete(u.seats[2].playerId); expect(() => u.act(0, { type: "START" })).toThrow(/掉线/);
    expect(u.room.file.version).toBe(v); expect(u.room.phase).toBe("lobby");
  });
  it("重启服务器后接着玩；用过的词记得住；再来一局沿用设置", () => {
    const t = open(4);
    t.act(0, { type: "SETTINGS", settings: { ...WE_DEFAULTS, level: 3, day: 120 } }); t.act(0, { type: "START" }); t.later(30_000);
    const word = t.room.file.state!.word, again = new WeRooms(t.dir, t.clock).get(t.room.code)!;
    expect(again.file.state).toEqual(t.room.file.state); expect(again.file.used).toEqual([word]);
    t.act(0, { type: "ABORT" }); expect(t.view(2).outcome).toMatchObject({ winner: null });
    t.act(0, { type: "RESTART" }); expect(t.view(0)).toMatchObject({ phase: "lobby", settings: { level: 3, day: 120 } });
    t.act(0, { type: "START" }); expect(t.room.file.match).toBe(2); expect(t.room.file.state!.candidates).not.toContain(word);
  });
  it("派对房：2–16 人、赢家得分、作废不给分、局中不能加入", () => {
    const dir = mkdtempSync(join(tmpdir(), "we-")); dirs.push(dir);
    let now = 0; const store = new WeRooms(dir, () => now), party = werewordsParty(store);
    const names = (n: number) => Array.from({ length: n }, (_, i) => ({ name: "甲" + i }));
    expect(() => party.start(names(1), { addBots: 0 })).toThrow(); expect(() => party.start(names(17), { addBots: 0 })).toThrow(); expect(() => party.start(names(4), { addBots: 1 })).toThrow();
    const { code, seats } = party.start(names(2), { addBots: 0, short: true, hostIndex: 1 });
    expect(party.join!(code, "后来的")).not.toBeNull();
    const room = store.get(code)!; room.file.players.forEach((p) => room.connections.set(p.id, 1));
    expect(party.result(code)).toBeNull();
    room.command(seats[1].playerId, { type: "START" }, true); expect(party.join!(code, "太晚了")).toBeNull();
    for (const ms of [30_000, 25_000, 243_000, 64_000]) { now += ms; room.tick(); }
    expect(party.result(code)).toBeNull(); now += 8_000; // 等揭晓演完
    const done = party.result(code)!, wolf = room.file.players.findIndex((p) => room.file.state!.roles[p.id] === "werewolf");
    expect(done.points).toEqual([0, 1, 2].map((i) => i === wolf ? 3 : 0)); expect(done.ranking[0]).toBe(wolf);
    expect(() => room.command(seats[1].playerId, { type: "RESTART" }, true)).toThrow();
    room.file.state!.outcome!.winners = []; expect(party.result(code)!.points).toEqual([0, 0, 0]);
  });
});
