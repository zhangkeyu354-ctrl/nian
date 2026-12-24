import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { AgTable } from "../../../packages/agricola/src/table.ts";
import { herdTiles } from "../src/ag/Farm.tsx";
import { lacks, shortFood, whyNot } from "../src/ag/why.ts";
import { loadWords, metaOf } from "../src/ag/words.ts";

beforeAll(async () => {
  const old = globalThis.fetch, text = readFileSync(new URL("../../../packages/agricola/data/text.zh.json", import.meta.url), "utf8");
  globalThis.fetch = (async () => new Response(text)) as typeof fetch; try { await loadWords(); } finally { globalThis.fetch = old; }
});

describe("农场主的提醒", () => {
  it("引擎说能去的格子不会写去不了的原因", () => {
    let open = 0, told = 0; const wrong = new Set<string>(), mute = new Map<string, number>();
    for (const [seed, family] of [[1, true], [2, true], [3, false], [4, false]] as const) {
      const t = AgTable.start(seed, { playerCount: 2, playerNames: ["甲", "乙"] }, family);
      for (let n = 0; n < 900 && !t.over; n++) {
        const seat = t.waiting()[0], v = t.view(seat), me = v.players[seat];
        if (v.interaction.stateId === "idle" && v.phase !== "draft") for (const s of v.spaces) {
          const why = whyNot(s.id, v, me); if (v.open.includes(s.id)) { open++; if (why) wrong.add(s.id); } else if (!s.takenBy.length) { if (why) { told++; expect(why).not.toMatch(/undefined|NaN|resources\./); } else mute.set(s.id, (mute.get(s.id) ?? 0) + 1); }
        }
        if (v.interaction.stateId === "idle") for (const id of v.majors) if (v.playable.includes(id)) expect([id, lacks(metaOf(id), me)]).toEqual([id, null]);
        t.auto(seat, true);
      }
    }
    // 这几格有两样事可做，能做另一样时也算能去；网页只在去不了时才写原因
    expect([...wrong].filter(id => !["farmland", "cultivation", "grain-utilization", "major-improvement"].includes(id))).toEqual([]);
    expect([...mute.values()].reduce((a, b) => a + b, 0)).toBeLessThan(told / 5);
    expect(open).toBeGreaterThan(500); expect(told).toBeGreaterThan(100);
  }, 60_000);
  it("食物不够时，手上和田里的粮食算在一起看能不能顶", () => {
    const v = AgTable.start(1, { playerCount: 2, playerNames: ["甲", "乙"] }, true).view(0), p = structuredClone(v.players[0]); p.resources.food = 1;
    expect(shortFood(p)).toEqual({ lack: 3, cover: false }); p.resources.grain = 3; expect(shortFood(p)).toEqual({ lack: 3, cover: true });
  });
});
describe("农场主：随时挪牲口", () => {
  it("轮到自己、还没派人时能挪，挪完还是自己走；没牲口时不出现", () => {
    let moved = 0, kept = 0;
    for (let seed = 1; seed <= 8 && moved < 3; seed++) {
      const t = AgTable.start(seed, { playerCount: 2, playerNames: ["甲", "乙"] }, true);
      for (let n = 0; n < 900 && !t.over && moved < 3; n++) {
        const seat = t.waiting()[0], i = t.core.getState().interaction, p = t.core.state.players[seat], herd = p.resources.sheep + p.resources.boar + p.resources.cattle, has = i.anytimeActions?.some(a => a.id === "reorganize") ?? false;
        if (i.stateId === "wait") expect(has).toBe(false); else expect(has).toBe(herd > 0);
        if (i.stateId === "idle" && herd > 0 && herdTiles(t.view(seat).players[seat]).length) {
          const u = AgTable.load(structuredClone(t.save())), asked = u.act(seat, { t: "anytime", id: "reorganize" }); expect(asked.interaction.request?.kind).toBe("animal-reorg");
          const zones = asked.interaction.request!.zones!, from = zones.findIndex(z => z.animalCount === 1 && !z.animalCounts), to = zones.findIndex(z => !z.animalCount && z.zoneType !== "card" && z.capacity > 0);
          const next = zones.map((z, k) => k === to && from >= 0 ? { ...z, animalType: zones[from].animalType, animalCount: 1 } : k === from && to >= 0 ? { ...z, animalType: null, animalCount: 0 } : z);
          const before = u.core.state.players[seat].resources; const total = before.sheep + before.boar + before.cattle, r = u.act(seat, { t: "choice", value: "confirm", payload: { zones: next } });
          expect(r.interaction.stateId).toBe("idle"); expect(u.waiting()).toEqual([seat]); const after = u.core.state.players[seat].resources; expect(after.sheep + after.boar + after.cattle).toBe(total); kept++; if (from >= 0 && to >= 0) moved++;
        }
        t.auto(seat, true);
      }
    }
    expect(moved).toBeGreaterThan(0); expect(kept).toBeGreaterThan(0);
  }, 60_000);
});
