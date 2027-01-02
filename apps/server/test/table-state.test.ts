import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { tableState } from "../src/table-state.ts";
import { createTableWatch, type TableSeen } from "../src/table-watch.ts";

const root = join(import.meta.dirname, "../../..");
const hall = readFileSync(join(root, "apps/web/src/GameHall.tsx"), "utf8");
const ids = [...hall.matchAll(/^\s*\{ ?id: "([a-z-]+)"/gm)].map((m) => (m[1] === "crime-scene" ? "cs" : m[1]));

/** 每款游戏整局打完时的样子。新游戏在这里加一行 */
const END: Record<string, object> = {
  ds: {game:{phase:"lost"}},
  camel: { state: { done: true } },
  rose: { state: { phase: "终局" } },
  dbd: { state: { phase: "KILLER", winner: "killer" } }, rt: { file: { state: { over: true } } },
  ba: { file: { phase: "RESULT", round: { phase: "RESULT" } } },
  tp: { file: { game: { phase: "RESULT" } } }, fa: { file: { game: { phase: "RESULT" } } }, di: { file: { game: { phase: "RESULT" } } },
  cs: { file: { state: { phase: "result" } } }, dm: { file: { state: { phase: "GAME_OVER" } } },
  bf: { state: { phase: "won" } }, az: { file: { state: { phase: "ended" } } }, hm: { file: { state: { phase: "ended" } } },
  ...Object.fromEntries("ca pkm ek cr uc we".split(" ").map((g) => [g, { phase: "finished" }])),
  tt: { phase: "over" },
  gc: { phase: "over" }, wl: { phase: "over" },
 bb: { phase: "over" }, tg: { phase: "over" }, gd: { phase: "over" }, mb: { phase: "over" }, ed: { phase: "over" }, sky: { phase: "over" }, ct: { phase: "over" }, mt: { phase: "over" }, dy: { phase: "over" }, fn: { phase: "over" }, mz: { phase: "over" }, moa: { phase: "over" }, wft: { phase: "over" }, mq: { phase: "over" }, bw: { phase: "over" }, fc: { phase: "over" }, hg: { phase: "over" }, clever: { state: { phase: "end" } },
  ...Object.fromEntries("avalon quest ll itb".split(" ").map((g) => [g, { file: { state: { phase: "finished" } } }])),
  ...Object.fromEntries("ma cn rr ta xb wt scout ab aw ag gh mi lv ld pq".split(" ").map((g) => [g, { file: { state: { phase: "over" } } }])),
  ...Object.fromEntries("rk ss du tc sp dd ps sk nn hd fl fv nd jx tw dc sc md hw ww kb nm lt wm cb gm sd cz un lc".split(" ").map((g) => [g, { file: { state: { phase: "FINISHED" } } }])),
};

describe("认得每款游戏打完没有", () => {
  for (const id of ids) it(id, () => {
    expect(END[id], `${id} 没登记打完时的样子，每日统计会数不到它`).toBeTruthy();
    expect(tableState(id, END[id])).toBe("over");
  });
  it("没开局、正在打、中途取消", () => {
    expect(tableState("un", undefined)).toBe("wait");
    expect(tableState("cr", { phase: "lobby", file: { state: null } })).toBe("wait");
    expect(tableState("cn", { file: { stage: "lobby", round: 0 }, state: null })).toBe("wait");
    expect(tableState("un", { file: {}, state: { phase: "PLAY" } })).toBe("play");
    expect(tableState("tp", { file: { game: { phase: "VERDICT_RESULT" } } })).toBe("play");
    expect(tableState("ll", { file: { state: { phase: "round-end", winner: 1 } } })).toBe("play");
    expect(tableState("rt", { file: { state: { over: false } } })).toBe("play");
    expect(tableState("we", { phase: "finished", file: { state: { phase: "finished", outcome: { reason: "abort" } } } })).toBe("wait");
  });
});

describe("数打完几局", () => {
  const run = () => {
    const out: string[] = [], tick = createTableWatch((game, solo) => out.push(game + (solo ? "单" : "")));
    return { out, see: (...t: Array<[string, TableSeen["state"], number]>) => tick(t.map(([room, state, people]) => ({ room, state, people, game: room.slice(0, 2) }))) };
  };
  it("同一个房间连打两局记两局，停在结算画面不重复记", () => {
    const { out, see } = run();
    for (const s of ["wait", "play", "over", "over", "play", "over"] as const) see(["un:A", s, 3]);
    expect(out).toEqual(["un", "un"]);
  });
  it("一个人玩的也记，另外标出；有人中途走剩一个的不算一个人玩", () => {
    const { out, see } = run();
    see(["un:A", "play", 1], ["gm:B", "play", 2]); see(["un:A", "over", 1], ["gm:B", "over", 1]);
    expect(out).toEqual(["un单", "gm"]);
  });
  it("重启后已经打完的不再记，没打完就散的不记", () => {
    const { out, see } = run();
    see(["un:A", "over", 2], ["gm:B", "play", 2]); see(["un:A", "over", 2]); see(["gm:B", "over", 2]);
    expect(out).toEqual([]);
  });
});
