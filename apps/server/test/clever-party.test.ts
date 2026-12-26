import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { attachClever, autoStep, cleverResult } from "../src/clever.mjs";
import { cleverParty } from "../src/party-adapters/clever.ts";

type View = { host: number; seat: number; id: number; rev: number; n: number; error?: string; players: { name: string }[]; state: { who: number } | null };
const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const f of cleanup.splice(0).reverse()) await f(); });

async function boot() {
  const dir = mkdtempSync(join(tmpdir(), "clever-party-")), http = createServer(), io = new Server(http);
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }), async () => { await io.close(); });
  const store = attachClever(io, dir, 50, 86_400_000);
  await new Promise<void>(r => http.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(http.address() as { port: number }).port}/clever`;
  const sit = async (code: string, token: string) => {
    const s: Socket = connect(url, { forceNew: true, transports: ["websocket"] });
    cleanup.push(() => { s.close(); });
    let view: View | null = null;
    s.on("room", (v: View) => { view = v; });
    const ask = (op: string, extra = {}): Promise<View> => s.timeout(3000).emitWithAck("command", { op, code, token, ...extra });
    const first = await ask("resume");
    return { ask, first, latest: () => view!, s };
  };
  return { store, adapter: cleverParty(store), sit };
}
const until = async (ok: () => boolean) => { for (let i = 0; i < 100 && !ok(); i++) await new Promise(r => setTimeout(r, 20)); expect(ok()).toBe(true); };

describe("聪明绝顶接入房间", () => {
  it("候场有人离开后座位对得上，只有房主能换盘和开局", async () => {
    const { adapter, store, sit } = await boot();
    const made = adapter.start([{ name: "甲" }, { name: "乙" }], { addBots: 0, hostIndex: 0 });
    const late = adapter.join!(made.code, "丙")!;
    const [a, b, c] = await Promise.all([made.seats[0], made.seats[1], late].map(p => sit(made.code, p.token)));
    adapter.prepareWaitingLeave!({ game: "clever", code: made.code, ...made.seats[0] })!.commit();
    adapter.syncHostSeat!(made.code, late.playerId);
    await until(() => c.latest()?.seat === 1 && c.latest().host === 1);
    expect(c.latest().players.map(p => p.name)).toEqual(["乙", "丙"]);
    expect((await b.ask("board", { id: 4 })).error).toBeTruthy();
    expect((await c.ask("board", { id: 4 })).id).toBe(4);
    expect((await b.ask("start")).error).toBeTruthy();
    const begun = await c.ask("start");
    expect(begun.state).toBeTruthy(); expect(begun.n).toBe(2);
    // 开局后不能再进人，也不能移座
    expect(adapter.join!(made.code, "丁")).toBeNull();
    expect(adapter.prepareWaitingLeave!({ game: "clever", code: made.code, ...late })).toBeUndefined();
    expect(adapter.replaySettings!(made.code)).toEqual({ board: 4 });
    expect(store.rooms.get(made.code)!.players).toHaveLength(2);
    void a;
  });
  it("外层存档失败时座位退回", async () => {
    const { adapter, store } = await boot();
    const made = adapter.start([{ name: "甲" }, { name: "乙" }], { addBots: 0 });
    adapter.prepareWaitingLeave!({ game: "clever", code: made.code, ...made.seats[1] })!.rollback();
    expect(store.rooms.get(made.code)!.players.map(p => p.name)).toEqual(["甲", "乙"]);
  });
  it("外人拿房号进不来", async () => {
    const { adapter, sit } = await boot();
    const made = adapter.start([{ name: "甲" }], { addBots: 0 });
    const x = await sit(made.code, "不对的凭证");
    expect(x.first.error).toBeTruthy();
    expect((await x.ask("join", { name: "外人" })).error).toBe("请从房间进入");
  });
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8])("计分盘 %i：代走能把整局打完，名次和积分齐全", async id => {
    // @ts-expect-error 规则引擎是浏览器直接用的脚本，没有类型
    const { start } = await import("../../web/public/clever/engine.js");
    const state = start(id, 3), room = { state } as unknown as Parameters<typeof cleverResult>[0];
    expect(cleverResult(room)).toBeNull();
    for (let i = 0; i < 3000 && state.phase !== "end"; i++) autoStep(state);
    expect(state.phase).toBe("end");
    const end = cleverResult(room)!;
    expect([...end.ranking].sort()).toEqual([0, 1, 2]);
    expect(end.points[end.ranking[0]]).toBe(3);
    expect(end.points.every(p => p >= 1 && p <= 3)).toBe(true);
  });
});
