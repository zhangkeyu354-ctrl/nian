import { describe, expect, it, vi } from "vitest";
import { undercoverParty } from "../src/party-adapters/uc.ts";
import type { UcRooms } from "../src/uc-rooms.ts";

const members = ["小许", "小赵", "小孟", "小汪", "小陈"].map(name => ({ name }));

function setup() {
  const createParty = vi.fn((_names: string[], _hostIndex: number) => ({ code: "ABCD", seats: [] }));
  const joinParty = vi.fn((_code: string, _name: string) => ({ token: "t", playerId: "p" }));
  let roomState = { phase: "lobby", playerCount: 5, winnerSeats: () => [4, 1] };
  const get = vi.fn(() => roomState);
  const adapter = undercoverParty({ createParty, joinParty, get } as unknown as UcRooms);
  return { adapter, createParty, joinParty, finish: () => { roomState = { ...roomState, phase: "finished" }; } };
}

describe("谁是卧底派对接入", () => {
  it("等待优先队列重排序时仍由真正派对房主开局", () => {
    const { adapter, createParty } = setup();
    adapter.start(members, { addBots: 0, hostIndex: 3 });
    expect(createParty).toHaveBeenCalledWith(members.map(m => m.name), 3);
  });
  it("未达最低人数可以先开等人，但不得直接开局或加入机器人", () => {
    const { adapter, joinParty } = setup();
    expect(() => adapter.start(members.slice(0,2), { addBots: 0 })).toThrow();
    expect(() => adapter.start(members, { addBots: 1 })).toThrow();
    expect(() => adapter.start(members.slice(0,2), { addBots: 0, short: true })).not.toThrow();
    expect(adapter.join?.("ABCD", "新朋友")?.playerId).toBe("p");
    expect(joinParty).toHaveBeenCalledWith("ABCD", "新朋友");
  });
  it("结算排名和积分按座位索引，胜方并列且其他人不得分", () => {
    const { adapter, finish } = setup();
    expect(adapter.result("ABCD")).toBeNull();
    finish();
    expect(adapter.result("ABCD")).toEqual({
      finished: true, ranking: [1,4,0,2,3], points: [0,5,0,0,5],
    });
  });
});
