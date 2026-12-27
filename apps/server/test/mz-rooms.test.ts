import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MzRooms } from "../src/mz-rooms.ts";
import { actors, advance, setup, viewFor } from "../../../packages/not-a-hat/src/engine.ts";
import { bot, observe, type Memory } from "../../../packages/not-a-hat/src/bot.ts";
import { cards } from "../../../packages/not-a-hat/src/data.ts";
import { judge } from "../../../packages/not-a-hat/src/judge.ts";
import { DEFAULT } from "../../../packages/not-a-hat/src/protocol.ts";

const dice = (seed: number) => () => (seed = Math.imul(seed, 48271) >>> 0) / 2 ** 32;
const ids = () => { let n = 0; return () => String(++n); };

describe("似帽非帽", () => {
  it("说对说错：叫法算对，这副牌里别的牌算错，都不沾边由人判断", () => {
    const brush = cards.findIndex(c => c.name === "牙刷");
    const say = (text: string, library = "base") => judge(brush, text, [], [], "fixed", false, false, library);
    expect(say("一把 牙刷！")).toBe(true);
    expect(say("牙膏")).toBe(false);
    expect(say("磁带")).toBe(null);
    expect(say("磁带", "mixed")).toBe(false);
    expect(say("刷锅的")).toBe(null);
  });
  it("四种牌库都能由电脑打完，牌一张不多不少，扣着的牌不外泄", () => {
    for (const edition of ["base", "pop", "mixed", "incognito"] as const) for (const n of [2, 5, 8]) {
      const rand = dice(n * 7 + 3), id = ids(); let s = setup({ ...DEFAULT, edition, any: edition !== "base" }, n, n * 11, id), m: Memory = [];
      const all = () => [...s.shop, ...s.hands.flat(), ...s.pen.flat(), ...(s.fly ? [s.fly] : [])], total = all().length;
      for (let k = 0; k < 5000 && !s.over; k++) {
        const v = viewFor(s), sent = JSON.stringify(v), seat = actors(s)[0];
        expect(all().length).toBe(total);
        for (const g of [...s.shop.slice(0, -1), ...all().filter(x => !x.up)]) expect(sent.includes(cards[g.card].file)).toBe(false);
        m = observe(m, v, rand);
        s = advance(s, seat ?? -1, seat === undefined ? null : bot(v, seat, m[seat], rand, s.used), id);
      }
      expect(s.over).toBe(true);
      expect(Math.max(...s.pen.map(p => p.length))).toBe(3);
    }
  });
  it("重启后接回同一步，没轮到的人不能替别人出手", () => {
    const dir = mkdtempSync(join(tmpdir(), "mz-")), store = new MzRooms(dir), room = store.create();
    const seats = ["麦芽", "葡萄", "小河"].map(n => room.claim(n)); for (const s of seats) room.connections.set(s.playerId, 1);
    room.command(seats[0].playerId, { type: "START" }, false);
    for (const s of seats) room.command(s.playerId, { type: "READY" }, false);
    expect(room.file.state?.phase).toBe("show");
    expect(() => room.command(seats[1].playerId, { type: "SEND", text: "牙刷" }, false)).toThrow();
    expect(new MzRooms(dir).get(room.code)?.file.state).toEqual(room.file.state);
  });
});
