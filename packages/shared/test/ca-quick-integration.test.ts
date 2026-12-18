import { describe, expect, it } from "vitest";
import { ANIMALS, applyAction, chooseCaAutoAction, chooseCaQuickAutoAction, createGame, publicView, type CaState } from "../src/ca/engine.ts";
import { BASE_CATALOG } from "../src/ca/ca-catalog.ts";
import { LANDMARK_EXPANSION_CATALOG } from "../src/ca/landmark-catalog.ts";
import { QUICK_MARKET_TURNS, QUICK_PAIRS } from "../src/ca/quick.ts";

function random(seed: number) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2**32); }
function inventory(s: CaState) {
  const pairs = s.quickStock!.seats.flatMap(p => [...p.pairs]);
  const n = s.expansionTiles ? 27 : 20, extra = !!s.landmarks;
  const tiles = [...s.deck, ...s.retiring.tiles, ...s.market.map(x => x.tile),
    ...pairs.map(x => x.tile), ...(s.landmarks?.setupTiles ?? []), ...s.players.flatMap(p => p.board.slice(3).map(x => x.tile))];
  expect(tiles).toHaveLength(s.players.length * 20 + 3 + (extra ? s.players.length : 0));
  expect(new Set(tiles.map(t => t.id)).size).toBe(tiles.length);
  const animals = [...s.bag, ...s.retiring.animals, ...s.market.map(x => x.animal), ...pairs.map(x => x.animal),
    ...s.players.flatMap(p => p.board.flatMap(c => c.animal ? [c.animal] : []))];
  expect(animals).toHaveLength(n * 5);
  for (const a of ANIMALS) expect(animals.filter(x => x === a)).toHaveLength(n);
}
describe("正式快速局引擎结构", () => {
  it("剧本与快速局互斥，配置继承不默默丢掉快局标记", () => {
    for (const scenarioId of ["base-7", "landmarks-11"] as const) {
      expect(() => createGame(["a","b"], { mode: "standard", scenarioId, quick: true },
        BASE_CATALOG, random(17), LANDMARK_EXPANSION_CATALOG)).toThrow(/快速局与官方剧本不能同开/);
    }
  });

  it.each([2, 6])("实际 %i 位从官方目录完整结算，市场15手+个人供应5对", n => {
    const rng = random(123123+n), ids = Array.from({ length: n }, (_, i) => "seat"+i);
    let s = createGame(ids, { mode: n===6 ? "family" : "standard", quick: true, landmarks: n===6 },
      BASE_CATALOG, rng, LANDMARK_EXPANSION_CATALOG);
    inventory(s);
    let starts = 0;
    while (s.landmarks?.setupTiles) {
      expect(publicView(s).quick).toBeUndefined();
      s=applyAction(s, s.activeSeatId!, chooseCaAutoAction(publicView(s)), rng);
      starts++;
    }
    const setup = n===6 ? 4 : 3;
    expect(starts).toBe(n===6 ? n : 0);
    let moves = 0, bonus = 0, bonusLandmark = 0;
    for (; s.phase !== "ended"; moves++) {
      expect(moves).toBeLessThan(n * 15);
      const actor = s.activeSeatId!, a=chooseCaAutoAction(publicView(s));
      expect(a.type).toBe("place");
      s = applyAction(s, actor, a, rng);
      const next = chooseCaQuickAutoAction(publicView(s), actor);
      if (next) {
        const before = { activeSeatId:s.activeSeatId, turn:s.turn, market:structuredClone(s.market),
          players:s.players.map(p=>({turns:p.turns})), tripleUsed:s.tripleUsed };
        const oldRows=s.players.find(p=>p.seatId===actor)!.board.length;
        expect(() => applyAction(s, actor, { ...next, q: 0, r: 0 }, rng)).toThrow(/空位/);
        s = applyAction(s, actor, next, rng);
        expect(s).toMatchObject(before);
        const p=s.players.find(p=>p.seatId===actor)!;
        expect(p.board).toHaveLength(oldRows+1);
        if (next.landmarkCardId) {
          expect(p.board.at(-1)?.landmark?.id).toBe(next.landmarkCardId);
          expect(p.board.at(-1)?.animal).toBeNull();
          expect(s.landmarks?.offers.some(c=>c.id===next.landmarkCardId)).toBe(false);
          bonusLandmark++;
        }
        bonus++;
      }
      inventory(s);
    }
    expect(moves).toBe(n * QUICK_MARKET_TURNS);
    expect(bonus).toBe(n * QUICK_PAIRS);
    if (n===6) expect(bonusLandmark).toBeGreaterThan(0);
    expect(s.players.every(p=>p.turns===15 && p.board.length===setup+20)).toBe(true);
    expect(s.results).toHaveLength(n);
    expect(s.results?.map(x=>x.total).every(x=>x>0)).toBe(true);
    expect(publicView(s).quick?.seats.every(p=>p.pairs.length===0&&!p.window.ticket)).toBe(true);
    expect(Object.keys(publicView(s))).not.toContain("quickStock");
    console.log(`快速局 ${n}位：市场${moves}、补放${bonus}、补放中地标${bonusLandmark}，结算完成`);
  });

  it("允许完全跳过补放仍在15手结算，且最后自己的市场之后不补齐五对", () => {
    const rng=random(64);
    const cfg={mode:"standard" as const,quick:true};
    expect(() => createGame(["a"],cfg,BASE_CATALOG,rng)).toThrow(/至少两席/);
    let s=createGame(["a","b"],cfg,BASE_CATALOG,rng);
    for(let i=0;i<30;i++){
      const actor=s.activeSeatId!;
      s=applyAction(s,actor,chooseCaAutoAction(publicView(s)),rng);
      if(s.players.find(p=>p.seatId===actor)?.turns===15)
        expect(publicView(s).quick?.seats.find(p=>p.seatId===actor)?.window.ticket).toBeNull();
    }
    expect(s.phase).toBe("ended");
    expect(s.players.map(p=>p.board.length)).toEqual([18,18]);
    expect(publicView(s).quick?.seats.map(p=>p.pairs.length)).toEqual([5,5]);
    inventory(s);
  });
});
