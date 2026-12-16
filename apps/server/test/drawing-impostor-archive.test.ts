import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DIRoom, defaultSettings } from "../src/di-rooms.ts";
import { loadPromptDeck } from "../src/di-deck.ts";
import { customPrompt, living, matchView, putBallot, roundOf, scopeOf, startMatch, type Match } from "../../../packages/drawing-impostor/src/rules.ts";

const directory = (prefix: string) => mkdtempSync(join(tmpdir(), prefix));
const pack = loadPromptDeck();
const actors = Array.from({ length: 12 }, (_, n) => ({ id: "player" + n, name: "画手" + n, style: n, token: "seat" + n, ready: true }));
const id = "ce12b00d-0000-0000-0000-000000000000";
describe("画里有鬼多轮绘画", () => {
  for (const seconds of [60, 150]) it("12 人按正常节奏画 " + seconds + " 秒、夜间推进、重启并回放每轮", () => {
    const folder = directory("di-round-archive-");
    try {
      const rules = { ...defaultSettings, impostors: 3, draw: seconds };
      let m = startMatch(actors, rules, pack.prompts, 24, id, Date.now());
      let r = new DIRoom({ format: 1, code: "ABCD25", version: 0, updatedAt: m.since, hostId: actors[0]!.id,
        party: false, players: actors, prompts: {}, rules, game: m, books: {}, recent: [] }, folder, pack);
      const expected: { count: number; ink: number; example: string }[] = [];
      const count = seconds / 2.5;
      while (m.phase !== "RESULT") {
        if (m.phase === "DRAW") {
          const round = roundOf(m).index, live = living(m);
          for (let j = 0; j < count * 18; j++) {
            const block = Math.floor(j / 18), part = j % 18;
            for (const seat of live) {
              const stroke = "trace-example-" + block;
              const points = Array.from({ length: 4 }, (_, i) => [100 + part * 30 + i * 7, (110 + block * 11 + i * 4) % 970]);
              r.ink(actors.find(a => a.id === seat)!, scopeOf(m), { type: "stroke", id: stroke + ":" + part,
                stroke, pen: "brush", points, part, color: "#292138", width: 9, done: part === 17 }, m.since + block * 2500 + part * 68);
            }
            if (round === 3 && j === 7) {
              r.flushInk();
              const f = JSON.parse(readFileSync(r.path, "utf8"));
              r = new DIRoom(f, folder, pack);
              r.restoreInk();
              m = r.file.game as Match;
              expect(r.currentBook[live[0]!]?.ops.length).toBe(8);
            }
          }
          expect(Object.keys(r.file.books)).toEqual([String(round)]);
          expected.push({ count: live.length, ink: count * 18, example: live[0]! });
          expect(() => r.ink(actors.find(a => a.id === live[0])!, scopeOf(m), { id: "notarrived", type: "undo" }, m.until!)).toThrow(/收笔/);
          r.step(m.until!);
          expect(Object.keys(r.file.books)).toHaveLength(0);
          expect(r.currentBook[live[0]!]?.ops.length).toBe(count * 18);
          expect(readdirSync(join(folder, "ABCD25.books")).filter(n=>n.endsWith(".json.gz"))).toHaveLength(round);
          continue;
        }
        if (m.phase === "NIGHT") {
          const live = living(m), victim = live.find(k=>m.actors[k]!.role==="crew")!;
          for (const k of live.filter(k=>m.actors[k]!.role==="impostor")) putBallot(m,k,victim,true,m.since+150);
        }
        r.step(m.until!);
      }
      expect(expected).toHaveLength(6);
      const again = new DIRoom(JSON.parse(readFileSync(r.path, "utf8")), folder, pack);
      for (const [i, e] of expected.entries()) {
        const replay = again.replay(actors[0]!, i+1);
        expect(Object.keys(replay.book)).toHaveLength(e.count);
        expect(replay.book[e.example]?.ops).toHaveLength(e.ink);
        expect(replay.book[e.example]?.ops.at(-1)).toMatchObject({ done: true });
      }
      again.action(actors[0]!, null, { type: "REMATCH" }, Date.now());
      expect(readdirSync(folder).filter(n=>n.endsWith(".books"))).toHaveLength(0);
    } finally { rmSync(folder, { recursive: true, force: true }); }
  }, 30_000);
  it("4–12字朋友题三档严格递增且末档留有两字，内鬼作者仍不抽出", () => {
    const uncategorized="螃蟹蝴蝶蝙蝠蜗牛考拉猕猴";
    for (let n=4;n<=12;n++) {
      for(const example of [uncategorized, "在里推抱骑踩穿钻坐吃捧摇"]) {
        const p=customPrompt(example.slice(0,n),"other");
        const [a,b,c]=p.reveals;
        expect(a!.length).toBeLessThan(b!.length);
        expect(b!.length).toBeLessThan(c!.length);
        expect(c!.length).toBeLessThanOrEqual(n-2);
        expect(a!.every(x=>b!.includes(x))&&b!.every(x=>c!.includes(x))).toBe(true);
      }
    }
    const m=startMatch(actors.slice(0,3),{...defaultSettings,prompts:"friends"},[...pack.prompts,customPrompt("恐龙滑雪",actors[0]!.id)],9,id,Date.now());
    const ghost=living(m).find(k=>m.actors[k]!.role==="impostor")!;
    expect(matchView(m,ghost,m.since).prompt).toBeNull();
    expect(roundOf(m).prompt.author).not.toBe(ghost);
  });
});
