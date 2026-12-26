import { describe, expect, it } from "vitest";
import { adjudicate, medianRtt, race } from "../src/fair.ts";
import { reaction } from "../src/bot.ts";
import { DECKS } from "../src/data.ts";

const now = { board: 2, sentAt: 1000, valid: true }, before = { board: 1, sentAt: 300, valid: true }, REVEAL = 105;
/** 真实反应 react、来回延迟 rtt 的人，铃什么时候到 */
const press = (seat: number, react: number, rtt: number, extra = {}) => ({ seat, board: 2, react, rtt, arrived: 1000 + REVEAL + rtt + react, ...extra });

describe("抢铃公平", () => {
  it("来回延迟取最近五次的中位数，最多算 350", () => { expect(medianRtt([1, 2, 600, 400, 500, 3])).toBe(350); expect(medianRtt([20, 40])).toBe(30); expect(medianRtt([])).toBe(0); });
  it("网慢 220 毫秒但真的快 50 毫秒的人赢，而且等得到他", () => {
    const a = adjudicate(press(0, 500, 40), now)!, b = adjudicate(press(1, 450, 260), now)!, online = new Map([[0, 40], [1, 260]]);
    expect(race(a, [], online).deadline).toBeGreaterThan(b.arrived); expect(race(a, [b], online).winner.seat).toBe(1); expect(race(a, [], new Map([[0, 40]])).deadline).toBe(a.arrived);
  });
  it("乱报反应时间最多占 120 毫秒便宜", () => {
    for (const react of [0, -1, NaN, Infinity]) expect(adjudicate(press(0, 500, 40, { react, arrived: 1645 }), now)!.fair).toBe(605);
    expect(adjudicate(press(0, 500, 40, { react: 1, arrived: 1645 }), now)!.fair).toBe(485);
  });
  it.each([-100, -50, 0, 40, 59, 70, 100])("铃在新牌露脸前后 %i 毫秒按下", at => {
    // at 小于 0 时屏幕上还是旧牌，手机报的是旧编号
    const old = at < 0, p = { seat: 0, rtt: 200, arrived: 1000 + REVEAL + 200 + at, board: old ? 1 : 2, react: old ? 700 + at : Math.max(1, at) }, r = adjudicate(p, { ...now, valid: false }, before);
    expect(r?.board).toBe(1); expect(r?.valid).toBe(true);
  });
  it("看清新牌以后才按的，按新牌算；太晚的旧铃不理", () => {
    expect(adjudicate(press(0, 151, 200), { ...now, valid: false }, before)).toMatchObject({ board: 2, valid: false });
    expect(adjudicate({ seat: 0, rtt: 200, board: 1, react: 900, arrived: 1000 + 200 + 170 }, now, before)).toBeUndefined();
    expect(adjudicate({ seat: 0, rtt: 200, board: 1, react: 900, arrived: 1100 }, now)).toBeUndefined();
  });
  it("算在上一个局面的铃优先", () => { const a = adjudicate(press(0, 300, 40), now, before)!, b = adjudicate({ seat: 1, board: 1, react: 790, rtt: 300, arrived: 1390 }, now, before)!; expect(race(a, [b], new Map([[0, 40], [1, 300]])).winner.seat).toBe(1); });
  it("电脑的快慢、看漏和乱按都在说好的范围里", () => {
    let k = 1; const random = () => { k = k * 16807 % 2147483647; return k / 2147483647; }, five = DECKS.classic.find(c => c.kind === "count" && c.n === 5)!, two = DECKS.classic.find(c => c.kind === "count" && c.n === 2)!;
    const hits = Array.from({ length: 4000 }, () => reaction("classic", [five, null], "normal", random)), slips = Array.from({ length: 4000 }, () => reaction("classic", [two, null], "slow", random)).filter(x => x !== null).length;
    const real = hits.filter(x => x !== null); expect(real.length / 4000).toBeCloseTo(.93, 1); expect(Math.min(...real)).toBeGreaterThanOrEqual(750); expect(Math.max(...real)).toBeLessThanOrEqual(1350); expect(slips / 4000).toBeLessThan(.03);
  });
});
