import { describe, expect, it } from "vitest";
import { best, cardOf, catOf, CATS, core, five, handText, kickersOf, muscle, score, type Card } from "../src/poker.ts";
const card = (t: string): Card => t === "J-" ? 54 : cardOf("23456789TJQKA".indexOf(t[0]) + 2, "shdc".indexOf(t[1])), H = (t: string) => t.split(" ").map(card);
const is = (t: string, cat: number, ...k: number[]) => { const x = score(H(t)); expect([catOf(x), ...kickersOf(x)], t).toEqual([cat, ...k]); };
describe("牌型", () => {
  it("资料包的 16 组判型", () => {
    is("As 2d 3c 4s 5h 9h Kh", 5, 5); is("As 2d 3c 4s 5h 6h Kh", 5, 6); is("Qs Kd Ac 2s 3h 9h 7c", 1, 14, 13, 12, 9, 7); is("Ah 3h 8h Jh 6h 2c 7s", 6, 14, 11, 8, 6, 3); is("As Ks Qs Js Ts 2h 3c", 10);
    is("Kh Kd Kc Ah Ad As 2s", 7, 14, 13); is("5s 5h 2c 2d Ac Kh Jd", 3, 5, 2, 14); is("8s 8h 8c 9d Ac Kh 3d", 4, 8, 14, 13); is("Th Td Ts Tc 2h 8s 9c", 8, 10, 9); is("7s 8c 9c Th J- 2c 3s", 5, 11);
    is("2h 5h 8h Ah J- 4c 7d", 1, 14, 11, 8, 7, 5); is("7h 8h 9h Th J- 2c 3s", 5, 11); is("Js Jh Jd Jc J- 2s 2c", 8, 11, 11); is("Js Jh Jd Jc J- Ah 2c", 8, 11, 14); is("2s 2c 2d Ah Ac Qh Kh Th", 7, 2, 14);
    expect(score(H("As Ks Qs Js Ts 6h 7h"))).toBe(score(H("As Ks Qs Js Ts 4c 3d")));
  });
  it("圈出凑成牌型的那几张：对子只圈两张，高牌不圈", () => {
    const lit = (t: string) => { const k = score(H(t)); return core(five(H(t), k), k).map(c => H(t).indexOf(c)).sort().map(i => t.split(" ")[i]).join(" "); };
    expect(lit("Qs Kd Ac 2s 3h 9h 7c")).toBe(""); expect(lit("8s 8h Ac Kh 3d 5c 2s")).toBe("8s 8h"); expect(lit("5s 5h 2c 2d Ac Kh Jd")).toBe("5s 5h 2c 2d"); expect(lit("8s 8h 8c 9d Ac Kh 3d")).toBe("8s 8h 8c"); expect(lit("Th Td Ts Tc 2h 8s 9c")).toBe("Th Td Ts Tc"); expect(lit("Kh Kd Kc Ah Ad 3s 2s").split(" ")).toHaveLength(5); expect(lit("Ah 3h 8h Jh 6h 2c 7s")).toBe("Ah 3h 8h Jh 6h");
  });
  it("打手压过同牌型，压不过更大的牌型", () => { const [two, ace, pairs] = ["2s 2c 3d 5s 7h 9s Jd", "As Ac 3d 5s 7h 9s Jd", "2s 2c 3d 3s 7h 9s Jd"].map(x => score(H(x))); expect(muscle(two)).toBeGreaterThan(ace); expect(muscle(two)).toBeLessThan(pairs); expect(catOf(muscle(two))).toBe(2); expect(kickersOf(muscle(two))).toEqual(kickersOf(two)); });
  it("随机牌：直接算的和逐个五张比出来的一样，圈出来的五张也对", () => {
    let x = 9; const rng = (n: number) => { x = (x * 1103515245 + 12345) & 0x7fffffff; return (x >> 8) % n; };
    for (let t = 0; t < 3000; t++) { const n = 7 + t % 2, h = new Set<number>(); while (h.size < n) h.add(rng(t % 3 ? 52 : 28)); const c = [...h]; let top = 0; for (let m = 0; m < 1 << n; m++) { const p = c.filter((_, i) => m >> i & 1); if (p.length === 5) top = Math.max(top, score(p)); } const k = score(c); expect(k).toBe(top); const f = five(c, k); expect(f).toHaveLength(5); expect(score(f)).toBe(k); }
  });
  it("五张牌的十档数目和数学上一样", { timeout: 60_000 }, () => {
    // 按花色对称只枚举一部分太绕，直接全数一遍
    const n = Array(11).fill(0); for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let c = b + 1; c < 50; c++) for (let d = c + 1; d < 51; d++) for (let e = d + 1; e < 52; e++) n[catOf(score([a, b, c, d, e]))]++;
    expect(n.slice(1)).toEqual([1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 36, 4]);
  });
  it("奥马哈必须正好两张手牌；叠在一起的牌只能用一张", () => {
    const st = (t: string) => H(t).map(c => [c]); expect(catOf(best(H("Ah 2c 3d 4s"), st("5h 6h 7h 8h Ks"), true).key)).not.toBe(6); expect(catOf(best(H("Ah 2c 3d 4s"), st("5h 6h 7h 8h Ks")).key)).toBe(6);
    expect(catOf(best(H("Ts 3c"), [H("Th Td"), ...st("2h 8s 7c Kd")]).key)).toBe(2); expect(catOf(best(H("Ts 3c"), [H("Th Td 3h"), ...st("2h 8s 7c Kd")]).key)).toBe(2);
  });
  it("说法", () => { expect(handText(score(H("5s 5h 2c 2d Ac")))).toBe("两对 5 和 2"); expect(handText(score(H("Kh Kd Kc Ah Ad")))).toBe("葫芦 K 带 A"); expect(handText(score(H("2h 9c")))).toBe("高牌 9"); expect(CATS).toHaveLength(11); });
});
