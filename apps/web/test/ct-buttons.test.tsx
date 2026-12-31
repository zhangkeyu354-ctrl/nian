import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { answer, think } from "../../../packages/catan/src/bot.ts";
import { apply, setup, viewFor, waiting, type Move, type State } from "../../../packages/catan/src/engine.ts";
import type { CtSnapshot, Settings } from "../../../packages/catan/src/protocol.ts";
import { CK_MAPS, least, MAP_IDS, most, type MapId } from "../../../packages/catan/src/sea.ts";
import { Table } from "../src/ct/Table.tsx";

// 蛮族来袭上线前查出过：规则允许买发展牌，电脑一直在买，真人的按钮却永远是灰的。电脑能走的每一步，真人的页面上都得点得到
const dice = (x: number) => { let h = x * 2654435761 >>> 0 || 1; return (n: number) => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h % n; }; };
const snapOf = (s: State, me: number): CtSnapshot => ({ code: "TEST", version: 1, mySeat: "p" + me, match: 1, settings: s.opts as unknown as Settings, players: s.players.map((_, i) => ({ id: "p" + i, name: "客人" + i, online: true, bot: false })) as unknown as CtSnapshot["players"], view: structuredClone(viewFor(s, me)), chat: [], wait: null, since: null });
const draw = (s: State, me: number) => renderToString(createElement(Table, { snap: snapOf(s, me), me, go: async () => true, busy: false, host: me === 0, party: false, back: () => {}, menu: () => {} }));
/** 页面上点得动的按钮 */
const live = (html: string) => new Set([...html.matchAll(/<button\b([^>]*)>/g)].filter(m => !/\sdisabled=/.test(m[1])).flatMap(m => /data-testid="([^"]+)"/.exec(m[1])?.[1] ?? []));
/** 走这一步，要先点哪个按钮。没写的是要在岛上点位置、或者在别的步骤里才出现的 */
const door = (s: State, m: Move): string | null => {
  if (s.phase === "roll") return m.type === "ROLL" ? "ct-roll" : null;
  if (m.type === "END") return "ct-end"; if (m.type === "BEAT") return "ct-beat"; if (m.type === "FEED") return "ct-feed"; if (m.type === "CAST") return "ct-cast"; if (s.phase !== "main" || s.free) return null;
  switch (m.type) { case "BUY": return "ct-dev"; case "ROAD": return "ct-road"; case "SHIP": return "ct-ship"; case "SETTLE": return "ct-settle"; case "CITY": return s.ep ? "ct-harbor" : "ct-city"; case "SAIL": return "ct-sail"; case "LAUNCH": return "ct-launch"; case "HIRE": return "ct-" + m.what; case "BRIDGE": return "ct-bridge"; case "MEND": return "ct-mend"; case "REFIT": return "ct-refit"; case "WALL": return "ct-wall"; case "RECRUIT": case "PROMOTE": case "ACTIVATE": case "MARCH": case "CHASE": return "ct-knight"; case "IMPROVE": return "ct-city3"; case "CARD": return "ct-progs"; case "BANK": case "OFFER": return "ct-trade"; case "CLAIM": case "LEVEL": return "ct-wonders"; case "KNIGHT": case "ROADS": case "PLENTY": case "MONO": case "SWIFT": return "ct-cards"; case "COIN": case "MINT": case "QUICK": return "ct-gold"; case "FISH": case "BOOT": return "ct-fishy"; case "SPEND": return "ct-mark"; case "HARBOR": return "ct-progs"; default: return null; }
};
const play = (map: MapId, ck: boolean, n: number, seed: number) => {
  const r = dice(seed), s = setup(n, { random: true, goal: 12, ...(map === "base" ? {} : { map }), ...(ck ? { ck } : {}) } as State["opts"], r), bad: string[] = [], met = new Set<string>(), seen = new Map<string, number>();
  for (let k = 0; k < 6000 && s.phase !== "over"; k++) {
    if (s.offer) { for (let p = 0; p < n; p++) if (s.offer && p !== s.offer.by && s.offer.ans[p] === null) apply(s, p, answer(s, p)!, r); }
    const p = waiting(s)[0], m = think(s, p, r)!, key = `${s.phase}/${m.type}`, times = seen.get(key) ?? 0;
    // 同一种步骤画头几次就够，后面隔一阵再抽一次
    if (s.seq > 4 && (times < 4 || times % 25 === 0)) { /* 头几步页面还在演开场，不算 */ const id = door(s, m), html = draw(s, p); if (id) { met.add(m.type); if (!live(html).has(id)) bad.push(`${key} 点不到 ${id}`); } }
    seen.set(key, times + 1); apply(s, p, m, r);
  }
  return { bad: [...new Set(bad)], met, seen };
};
describe("电脑能走的每一步，真人页面上都点得到，而且哪一步都画得出来", () => {
  beforeAll(() => { vi.stubGlobal("innerWidth", 390); vi.stubGlobal("innerHeight", 844); vi.spyOn(console, "error").mockImplementation(() => {}); });
  for (const map of MAP_IDS) it(map, { timeout: 60_000 }, () => { for (const n of [least(map), 3, most(map)]) { const g = play(map, false, n, 7 + n); if (process.env.CT_SHOW) console.log("见过", [...g.seen.keys()].join(" ")); expect(g.bad).toEqual([]); if (map === "TB4") expect(g.met.has("BUY")).toBe(true); } });
  it("手里没资源、只有金币，也能打开交易", () => { const s = setup(3, { random: true, goal: 12, map: "TB4" }, dice(5)), r = dice(6); while (s.phase !== "main") { const p = waiting(s)[0]; apply(s, p, think(s, p, r)!, r); } const p = s.turn; s.players[p].res = [0, 0, 0, 0, 0]; s.tb!.gold[p] = 3; expect(live(draw(s, p)).has("ct-trade")).toBe(true); });
  for (const map of ["base", ...CK_MAPS] as MapId[]) it("城市与骑士 " + map, { timeout: 60_000 }, () => { const g = play(map, true, 4, 11); if (process.env.CT_SHOW) console.log("见过", [...g.seen.keys()].join(" ")); expect(g.bad).toEqual([]); });
});
