import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AUTO_NEXT_MS, BIRTHDAY_MS, FORCED_MS, LCRoomStore, STEP_MS, TIP_MAX_MS, TIP_MIN_MS, printMs, type LCRoom } from "../src/lc-rooms.ts";
import { laCuentaParty } from "../src/party-adapters/lc.ts";
import { whyNot, type Card } from "../../../packages/la-cuenta/src/index.ts";

const dir = () => mkdtempSync(join(tmpdir(), "lc-"));
function table(humans = 3, bots = 0) {
  const store = new LCRoomStore(dir()), r = store.create();
  const toks = Array.from({ length: humans }, (_, i) => r.claim("玩家" + i));
  for (let i = 0; i < bots; i++) r.lobby(toks[0], { type: "ADD_BOT" });
  r.lobby(toks[0], { type: "START" });
  const ids = toks.map((t) => r.idByToken(t)!);
  ids.forEach((id) => r.connections.set(id, 1));
  return { store, r, toks, ids };
}
const v = (r: LCRoom) => r.file.commands.length;
const dish = (id: number, p: number): Card => ({ id, k: "dish", c: 0, p });
/** 摆成：桌上已有三道菜（60 元），轮到 0 号 */
function ready(r: LCRoom, hands: Card[][]) {
  const s = r.state!;
  s.turn = 0; s.phase = "TURN";
  s.table.placed = [10, 20, 30].map((p, i) => ({ card: dish(900 + i, p), x: 1, by: i, ups: [], cat: 0 as const }));
  s.table.count = 3; s.table.top = [30, 0, 0]; s.table.served = [true, false, false];
  hands.forEach((h, i) => { s.players[i].hand = h; });
}
/** 走到下一次自动动作，返回等了多久 */
function auto(r: LCRoom, at: number) { const d = r.botDelay(at)!; expect(r.botTick(at + d - 40)).toBe(false); expect(r.botTick(at + d + 1)).toBe(true); return d; }

describe("买单房间", () => {
  it("版本号防重复出牌；抢买单不看版本号，只核对价格", () => {
    const { r, toks } = table();
    ready(r, [[dish(1, 40), dish(2, 50)], [dish(3, 100)], [dish(4, 100)]]);
    expect(() => r.apply(toks[0], { type: "PLAY", id: 1, version: 99 })).toThrow("LC_STALE");
    r.apply(toks[0], { type: "PLAY", id: 1, version: v(r) });
    expect(() => r.apply(toks[2], { type: "CALL", seen: 60, version: 0 })).toThrow("价格变了");
    r.apply(toks[2], { type: "CALL", seen: 100, version: 0 });
    expect(r.state!.bill!.payer).toBe(2);
    expect(() => r.apply(toks[1], { type: "CALL", seen: 100, version: 0 })).toThrow("已经有人");
  });
  it("玩家不能替服务器结束小费时间；最短、最长时间照规定", () => {
    const { r, toks } = table();
    ready(r, [[{ id: 1, k: "tip" }, dish(2, 40)], [dish(3, 100)], [dish(4, 100)]]);
    const t0 = Date.now() + 1000;
    r.apply(toks[2], { type: "CALL", seen: 60, version: v(r) }, t0);
    expect(() => r.apply(toks[1], { type: "CLOSE_TIPS", version: v(r) } as never)).toThrow("BAD_ACTION");
    expect(r.botDelay(t0)).toBe(printMs(3) + TIP_MAX_MS);
    r.apply(toks[0], { type: "TIP", version: 0 }, t0 + 200);
    expect(r.botDelay(t0)).toBe(printMs(3) + TIP_MIN_MS);
    auto(r, t0);
    expect(r.state!.players[2].money).toBe(830);
  });
  it("没人有小费牌时也要等满最短时间，外人看不出差别", () => {
    const { r, toks } = table();
    ready(r, [[dish(1, 40)], [dish(3, 100)], [dish(4, 100)]]);
    const t0 = Date.now() + 1000;
    r.apply(toks[2], { type: "CALL", seen: 60, version: 0 }, t0);
    expect(r.botDelay(t0)).toBe(printMs(3) + TIP_MIN_MS);
  });
  it("在线真人发呆：90 秒后代走；没牌可出 12 秒后自动买单", () => {
    const { r } = table();
    ready(r, [[dish(1, 40), dish(5, 50), dish(6, 60)], [dish(3, 10)], [dish(4, 100)]]);
    const t0 = Date.now() + 1000;
    r.resume(t0);
    const d = r.botDelay(t0)!;
    expect(d).toBeGreaterThan(STEP_MS.TURN - 2000);
    r.botTick(t0 + d + 1);
    r.state!.phase = "TURN"; r.state!.turn = 1; r.state!.players[1].hand = [dish(3, 10)];
    expect(r.botDelay(t0 + d + 1)).toBe(FORCED_MS);
  });
  it("寿星可以跳过；15 秒不动算跳过，不替他出牌", () => {
    const { r, toks, ids } = table();
    ready(r, [[dish(1, 40)], [dish(3, 100)], [dish(4, 100)]]);
    r.state!.players[0].birthday = true;
    const t0 = Date.now() + 1000;
    ids.forEach((id) => r.connections.set(id, 0));
    r.resume(t0);
    ids.forEach((id) => r.connections.set(id, 1));
    expect(r.botDelay(t0)).toBe(BIRTHDAY_MS);
    r.botTick(t0 + BIRTHDAY_MS + 1);
    expect([r.state!.turn, r.state!.players[0].hand.length]).toEqual([1, 1]);
    expect(() => r.apply(toks[1], { type: "PASS", version: v(r) })).toThrow("只有寿星");
  });
  it("断线 25 秒后代打，回来就还给本人；全员离开时停表", () => {
    const { r, ids } = table();
    ready(r, [[dish(1, 40), dish(5, 50)], [dish(3, 100)], [dish(4, 100)]]);
    const t0 = Date.now() + 500_000;
    r.connections.set(ids[0], 0); r.awaySince.set(ids[0], t0);
    expect(r.botDelay(t0)).toBe(25_000);
    expect(r.snapshot(ids[1], t0 + 26_000).players[0].auto).toBe(true);
    ids.forEach((id) => { r.connections.set(id, 0); r.awaySince.set(id, t0); });
    expect(r.botDelay(t0)).toBeNull();
    r.resume(t0 + 900_000);
    r.connections.set(ids[0], 1); r.awaySince.delete(ids[0]);
    expect(r.botDelay(t0 + 900_000)).toBe(STEP_MS.TURN);
  });
  it("分账超时按自己付，换牌超时全留；被迫买单自动去下一家", () => {
    const { r, toks } = table();
    // 留一瓶红酒：下一家开局一定有牌能出，不会碰巧触发整手重抽
    ready(r, [[{ id: 1, k: "half" }, { id: 2, k: "wine" }], [dish(3, 100)], [dish(4, 100)]]);
    const t0 = Date.now() + 1000;
    r.apply(toks[0], { type: "CALL", version: 0 }, t0);
    r.botTick(t0 + 60_000);
    expect(r.state!.phase).toBe("SPLIT");
    r.botTick(t0 + 60_000 + STEP_MS.SPLIT + 1);
    expect(r.state!.bill!.mode).toBe("all");
    r.botTick(t0 + 60_000 + STEP_MS.SPLIT + STEP_MS.CLEANUP + 2);
    expect(r.state!.players[0].hand.some((c) => c.id === 1)).toBe(true);
    ready(r, [[], [], []]);
    r.state!.table.count = 1; r.state!.table.placed = [];
    const t1 = t0 + 300_000;
    r.apply(toks[0], { type: "CALL", version: 0 }, t1);
    expect(r.state!.phase).toBe("CLEANUP");
    expect(r.botDelay(t1)).toBe(printMs(0) + AUTO_NEXT_MS);
  });
  it("快照只有自己的手牌", () => {
    const { r, ids } = table(3, 2);
    const text = JSON.stringify(r.snapshot(ids[1]));
    const mine = new Set(r.state!.players[1].hand.map((c) => c.id));
    r.state!.players.forEach((p) => p.hand.forEach((c) => { if (!mine.has(c.id)) expect(text).not.toContain(`{"id":${c.id},`); }));
    expect(text).not.toContain("rngState");
    expect(r.snapshot(null).view).toBeNull();
  });
  it("机器人整局打完，中途存盘重启结果一致，赢家记一场", () => {
    const { store, r, ids } = table(1, 5);
    r.connections.set(ids[0], 0); r.awaySince.set(ids[0], 0); r.connections.set("旁观", 1);
    let at = Date.now() + 100_000, n = 0;
    while (r.state!.phase !== "FINISHED") { expect(++n).toBeLessThan(3000); at += r.botDelay(at)! + 1; r.botTick(at); }
    store.save(r);
    const again = new LCRoomStore((store as unknown as { dir: string }).dir).rooms.get(r.code)!;
    expect(again.state).toEqual(r.state);
    expect(Object.keys(r.file.wins)).toHaveLength(r.state!.winners.length);
  });
  it("派对房：设置能带进去，人数不够用人机补，并列同分", () => {
    const store = new LCRoomStore(dir()), party = laCuentaParty(store);
    const g = party.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 2, settings: { short: true, blind: "x", ownTurn: true } } as never);
    const r = store.rooms.get(g.code)!;
    expect(r.state!.rules).toEqual({ short: true, blind: false, ownTurn: true });
    expect(r.state!.players).toHaveLength(4);
    expect(party.result(g.code)).toBeNull();
    Object.assign(r.state!, { phase: "FINISHED", ranking: [1, 2, 0, 3], winners: [1, 2] });
    [100, 300, 300, 0].forEach((m, i) => { r.state!.players[i].money = m; });
    expect(party.result(g.code)).toMatchObject({ points: [2, 4, 4, 1] });
    expect(whyNot(r.state!.table, { id: 1, k: "wc" })).toBe("");
  });
});
