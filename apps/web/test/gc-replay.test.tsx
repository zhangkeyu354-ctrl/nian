import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { apply, MODULE_IDS, PROMO, setup, viewFor, waiting, type Module, type PromoId, type State } from "../../../packages/good-cop/src/engine.ts";
import { moves } from "../../../packages/good-cop/src/bot.ts";
import type { GcSnapshot } from "../../../packages/good-cop/src/protocol.ts";
import { patch, popOf } from "../src/gc/stage.ts";
import { Table } from "../src/gc/Table.tsx";
import { tell } from "../src/gc/words.ts";

// 玩家反馈 #4521：晋升牌一用，全桌的网页都报错。演出时画的是「补出来的局面」，不是服务器发的，所以要一步一步照着演、照着画。
const rng = (a: number) => (n: number) => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n); };
const names = ["甲", "乙", "丙", "丁", "戊"], name = (i: number) => names[i];
const snapOf = (view: GcSnapshot["view"]): GcSnapshot => ({ code: "TEST", version: 1, mySeat: "p0", match: 1, settings: { module: view!.opts.module, smuggler: true, firstPromo: true, pace: "normal", starterId: null }, players: names.map((n, i) => ({ id: "p" + i, name: n, online: true, host: !i })), view, wait: null, hold: false });
const draw = (view: GcSnapshot["view"], me: number, playing: boolean) => renderToString(createElement(Table, { snap: snapOf(view), me, go: async () => true, busy: false, note: "", pop: null, bubbles: [], playing, skip: () => {} }));
/** 每人的网页都照 stage.ts 的办法演一遍 */
function watch(s: State, change: () => void, used: Set<string>) {
  const before = names.map((_, me) => structuredClone(viewFor(s, me))), seq = s.seq; change();
  before.forEach((cur, me) => { const next = structuredClone(viewFor(s, me)); for (const e of next.events.filter(x => x.n > seq && x.t !== "say")) { if (e.promo) used.add(e.promo as string); patch(cur, e, next); tell(e, name); popOf(e, next, name); if (e.t === "act") expect(cur.action).toMatchObject({ k: e.k, by: e.p }); draw(cur, me, true); draw(cur, me, false); } draw(next, me, false); });
}

describe("演出途中的每一个画面都画得出来", () => {
  beforeAll(() => { vi.stubGlobal("innerWidth", 390); vi.stubGlobal("innerHeight", 844); vi.spyOn(console, "error").mockImplementation(() => {}); });
  it("每一张能发动的晋升牌，五个人的网页都不报错", () => {
    const used = new Set<string>(), all = Object.keys(PROMO) as PromoId[];
    for (const id of all) {
      const s = setup(5, { module: "promoted", smuggler: false, firstPromo: false }, rng(9), 0); names.forEach((_, i) => apply(s, i, { type: "READY" }, rng(1)));
      s.players[0].promos = [id]; s.players.forEach((p, i) => { p.hand = i ? [] : ["Coffee"]; p.gun = i === 1 || i === 2 || i === 0 && id !== "Negotiator" ? { aim: i === 0 ? 1 : 0, hot: -1 } : null; if (i > 1) p.cards.forEach(c => { c.up = true; }); });
      if (id === "Coroner" || id === "Paramedic") Object.assign(s.players[4], { out: true, gun: null });
      if (id === "CrimeSceneAnalyst" || id === "Warden") s.players[3].hand = ["Taser"];
      const m = moves(viewFor(s, 0), rng(3)).find(x => x.type === "ACT" && x.a === "promo"); expect(m, id).toBeTruthy(); watch(s, () => apply(s, 0, m!, rng(2)), used);
      const r = rng(4); for (let k = 0; k < 12 && s.step !== "over"; k++) { const w = waiting(s)[0], l = moves(viewFor(s, w), r); if (!l.length) break; watch(s, () => apply(s, w, l[r(l.length)], r), used); }
    }
    expect([...all].filter(id => !used.has(id))).toEqual([]);
  });
  it.each(MODULE_IDS as Module[])("%s：随便乱走两局，从头演到尾", module => {
    for (let g = 0; g < 2; g++) { const r = rng(g * 77 + 5), s = setup(5, { module, smuggler: true, firstPromo: true }, r, 0), used = new Set<string>(); for (let k = 0; k < 260 && s.step !== "over"; k++) { const w = waiting(s)[0], l = moves(viewFor(s, w), r); if (!l.length) throw new Error("没有能走的"); watch(s, () => apply(s, w, l[r(l.length)], r), used); } }
  });
});
