import { describe, expect, it } from "vitest";
import { BASE_CATALOG } from "../src/ca/ca-catalog.ts";
import { LANDMARK_EXPANSION_CATALOG } from "../src/ca/landmark-catalog.ts";
import {
  QUICK_MARKET_TURNS, QUICK_PAIRS, dealQuickStock, planQuickPlacement, planQuickSwap,
  quickWindow, validateQuickStock, viewQuickStock, type QuickPosition, type QuickStock,
} from "../src/ca/quick.ts";
import { ANIMALS, type Animal } from "../src/ca/types.ts";

function stockFor(seats = ["a", "b", "c"]) {
  const n = seats.length;
  const deck = [...BASE_CATALOG.tiles, ...LANDMARK_EXPANSION_CATALOG.tiles].slice(0, n * 20 + 3);
  const bag = ANIMALS.flatMap(a => Array<Animal>(n >= 5 ? 27 : 20).fill(a));
  return { ...dealQuickStock(seats, deck, bag), before: { deck, bag } };
}
const pos = (activeSeatId: string | null, turns = [1, 1, 0], setupInProgress = false): QuickPosition => ({
  phase: activeSeatId ? "playing" : "ended", activeSeatId, setupInProgress,
  players: turns.map((n, i) => ({ seatId: "abc"[i], turns: n })),
});
const ticket = (stock: QuickStock, p: QuickPosition, id: string) => quickWindow(stock, p, id).ticket!;
const ids = (stock: QuickStock, seat = "a") => stock.seats.find(s => s.seatId === seat)!.pairs.map(p => p.tile.id);

describe("官方快速局 p.4 · 个人供应、市场空档及安全票据", () => {
  it.each([2, 3, 4, 5, 6])("%i 位，各五块地与每种动物各一枚；余下主牌堆与野生动物守恒", n => {
    const { stock, deck, bag, before } = stockFor(Array.from({length: n}, (_, i) => String(i)));
    expect([QUICK_MARKET_TURNS, QUICK_PAIRS]).toEqual([15, 5]);
    expect(stock.seats.every(s => s.pairs.map(p => p.animal).join() === ANIMALS.join())).toBe(true);
    expect(deck).toHaveLength(n * 15 + 3);
    const moved = stock.seats.flatMap(s => s.pairs.map(p => p.tile.id));
    expect([...deck.map(t => t.id), ...moved].sort()).toEqual(before.deck.map(t => t.id).sort());
    for (const a of ANIMALS) expect(bag.filter(x => x === a)).toHaveLength(before.bag.filter(x => x === a).length - n);
  });

  it("拒绝未证实的单人空档、已发掉四格市场的牌堆及没有整套动物的预备数据", () => {
    const { before } = stockFor(["a", "b"]);
    const copy = structuredClone(before);
    expect(() => dealQuickStock(["a"], before.deck, before.bag)).toThrow(/两至六/);
    expect(() => dealQuickStock(["a", "b"], before.deck.slice(0, -4), before.bag)).toThrow(/市场发牌前/);
    expect(() => dealQuickStock(["a", "b"], before.deck, before.bag.filter(x => x !== "elk"))).toThrow(/成套动物/);
    expect(before).toEqual(copy);
  });

  it("原生地准备、自己的第一次之前、当前市场、个人第15手之后及结算都无许可", () => {
    const { stock } = stockFor();
    expect(quickWindow(stock, pos("b", [0, 0, 0], true), "a").blocked).toBe("setup");
    expect(quickWindow(stock, pos("b", [0, 0, 0]), "a").blocked).toBe("first-market");
    expect(quickWindow(stock, pos("a", [1, 1, 1]), "a").blocked).toBe("your-market");
    expect(quickWindow(stock, pos("b", [15, 14, 14]), "a").blocked).toBe("last-market");
    expect(quickWindow(stock, pos(null, [15, 15, 15]), "a").blocked).toBe("ended");
    expect(quickWindow(stock, pos("b", [1, 0, 0]), "x").blocked).toBe("no-seat");
    expect(quickWindow(stock, pos("c", [14, 15, 14]), "a").ticket).toEqual({ afterMarket: 14, revision: 0 });
  });

  it("多人重叠空档独立：先接受 A 后 B，双方原资格都有效，不消耗当前 C 的市场回合", () => {
    const { stock } = stockFor(), p = pos("c", [1, 1, 0]), p0 = structuredClone(p);
    const a = { ticket: ticket(stock, p, "a"), pairId: ids(stock)[0] };
    const b = { ticket: ticket(stock, p, "b"), pairId: ids(stock, "b")[1] };
    const first = planQuickPlacement(stock, p, "a", a);
    const second = planQuickPlacement(first.stock, p, "b", b);
    expect(first.pair.animal).toBe("bear");
    expect(second.pair.animal).toBe("elk");
    expect(quickWindow(second.stock, p, "a").blocked).toBe("used");
    expect(quickWindow(second.stock, p, "b").blocked).toBe("used");
    expect(second.stock.seats.map(s => s.pairs.length)).toEqual([4, 4, 5]);
    expect(stock.seats.map(s => s.pairs.length)).toEqual([5, 5, 5]);
    expect(p).toEqual(p0);
  });

  it("一次支付可交换任意两个不同位置的动物；地不动、不重抽、不关闭本空档", () => {
    const { stock } = stockFor(), p = pos("b", [1, 0, 0]), [bear, , , , fox] = ids(stock);
    const t = ticket(stock, p, "a"), before = structuredClone(stock);
    const moved = planQuickSwap(stock, p, "a", 2, { ticket: t, firstPairId: bear, secondPairId: fox });
    expect(moved.nature).toBe(1);
    expect(ids(moved.stock)).toEqual(ids(stock));
    expect(viewQuickStock(moved.stock, p).seats[0].pairs.map(p => p.animal)).toEqual(["fox", "elk", "salmon", "hawk", "bear"]);
    expect(quickWindow(moved.stock, p, "a").ticket).toEqual({ afterMarket: 1, revision: 1 });
    expect(() => planQuickPlacement(moved.stock, p, "a", { ticket: t, pairId: bear })).toThrow(/已变动/);
    expect(() => planQuickSwap(moved.stock, p, "a", 2, { ticket: t, firstPairId: bear, secondPairId: fox })).toThrow(/已变动/);
    expect(stock).toEqual(before);
  });

  it("余额不足、同一格、借用别人配对或跨下一次市场的旧包均不消耗物件", () => {
    const { stock } = stockFor(), p = pos("c", [2, 2, 1]), t = ticket(stock, p, "a"), [first, second] = ids(stock);
    const old = structuredClone(stock);
    expect(() => planQuickSwap(stock, p, "a", 0, { ticket: t, firstPairId: first, secondPairId: second })).toThrow(/自然标记/);
    expect(() => planQuickSwap(stock, p, "a", 1, { ticket: t, firstPairId: first, secondPairId: first })).toThrow(/两组不同/);
    expect(() => planQuickPlacement(stock, p, "a", { ticket: t, pairId: ids(stock, "b")[0] })).toThrow(/不在你的/);
    expect(() => planQuickPlacement(stock, pos("a", [2, 2, 2]), "a", { ticket: t, pairId: first })).toThrow(/空档已结束/);
    expect(() => planQuickPlacement(stock, pos("b", [3, 2, 2]), "a", { ticket: t, pairId: first })).toThrow(/已变动/);
    expect(stock).toEqual(old);
  });

  it("空档可以放弃；五组用尽后仍有市场行动、永远不补第六组", () => {
    let { stock } = stockFor();
    for (const n of [2, 5, 7, 10, 14]) {
      const p = pos("b", [n, n - 1, n - 1]), t = ticket(stock, p, "a");
      stock = planQuickPlacement(stock, p, "a", { ticket: t, pairId: ids(stock)[0] }).stock;
    }
    expect(quickWindow(stock, pos("c", [14, 14, 13]), "a").blocked).toBe("used");
    expect(ids(stock)).toHaveLength(0);
    expect(quickWindow(stock, pos("b", [15, 14, 14]), "a").blocked).toBe("last-market");
    expect(quickWindow(stock, pos("c", [13, 13, 12]), "b").ticket).toBeTruthy();
  });

  it("序列化/回座只恢复当前许可；成功后重播旧包无效，公开投影不会暴露主袋和暗堆", () => {
    const { stock } = stockFor(), p = pos("c", [3, 3, 2]);
    const t = ticket(stock, p, "a"), input = { ticket: t, pairId: ids(stock)[1] };
    const reconnect = JSON.parse(JSON.stringify(stock)) as QuickStock;
    expect(viewQuickStock(reconnect, p)).toEqual(viewQuickStock(stock, p));
    const next = planQuickPlacement(reconnect, p, "a", input).stock;
    const restored = JSON.parse(JSON.stringify(next)) as QuickStock;
    expect(() => validateQuickStock(restored, p)).not.toThrow();
    expect(() => planQuickPlacement(restored, p, "a", input)).toThrow(/已经补放/);
    expect(Object.keys(viewQuickStock(restored, p)).sort()).toEqual(["bonusLimit", "marketLimit", "seats"]);
    const bad = structuredClone(restored);
    const p0 = bad.seats[0].pairs[0], p1 = bad.seats[0].pairs[1];
    p1.animal = p0.animal;
    expect(() => validateQuickStock(bad, p)).toThrow(/存档无效/);
  });
});
