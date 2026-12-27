import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { MARoom, MARoomStore } from "../src/ma-rooms.ts";

/** 固定大厅开局后存档的种子与座位 ID，走服务器恢复路径，便于精确复现。 */
function start(room: MARoom, hostToken: string, seed: number) {
  room.lobby(hostToken, { type: "START" });
  const players = room.file.players.map((p, i) => ({ ...p, playerId: `p${i}` }));
  return new MARoom({ ...room.file, players, hostId: players[0].playerId, seed });
}

function seededRandom(seed: number) {
  let rng = seed;
  return () => ((rng = (Math.imul(1664525, rng) + 1013904223) | 0) >>> 0) / 4294967296;
}

const random = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
const first = <T,>(xs: T[]): T => xs[0];

function playStep(room: MARoom, hostToken: string, hostId: string, pick: typeof random) {
  const s = room.state!;
  if (room.botStep()) return;
  const v = room.file.commands.length;
  if (s.phase === "draft") room.apply(hostToken, v, { type: "DRAFT", racer: pick(s.draft!.pool) });
  else if (s.phase === "choose") {
    const me = s.players.find((p) => p.id === hostId)!;
    room.apply(hostToken, v, { type: "CHOOSE", racer: pick(me.hand.filter((r) => !me.used.includes(r))) });
  } else if (s.pending?.player === hostId) room.apply(hostToken, v, { type: "ANSWER", value: pick(s.pending.options).value });
  else throw new Error("卡住了：" + JSON.stringify(s.pending ?? s.phase));
}

/** 房主与人机都按固定种子的随机序列选合法选项，直到打完整局。 */
function playOut(room: MARoom, hostToken: string, hostId: string, seed: number) {
  const mock = vi.spyOn(Math, "random").mockImplementation(seededRandom(seed));
  try {
    for (let i = 0; i < 20000; i++) {
      if (room.state!.phase === "over") return i;
      playStep(room, hostToken, hostId, random);
    }
    const s = room.state!;
    throw new Error(`步数过多：seed=${seed} race=${s.race?.index} pending=${JSON.stringify(s.pending)}`);
  } finally { mock.mockRestore(); }
}

describe("魔法运动员人机", () => {
  it("房主可以加人机，人机标记为在线，名字不能被冒领", () => {
    const room = new MARoomStore(mkdtempSync(join(tmpdir(), "ma-bot-"))).create();
    const host = room.claim("甲");
    room.lobby(host, { type: "ADD_BOT" });
    room.lobby(host, { type: "ADD_BOT" });
    const snap = room.snapshot(null);
    expect(snap.players.map((p) => p.name)).toEqual(["甲", "人机1", "人机2"]);
    expect(snap.players[1]).toMatchObject({ bot: true, connected: true });
    expect(() => room.claim("人机1")).toThrow("NAME_TAKEN");
  });

  for (const [deal, secondWind, bots, seed] of [
    ["draft", false, 1, 11],
    ["random", true, 3, 37],
    ["draft", true, 7, 73],
  ] as const) {
    it(`真人 + ${bots} 个人机能打完整局（${deal}${secondWind ? "，开新角色" : ""}）`, () => {
      const dir = mkdtempSync(join(tmpdir(), "ma-bot-"));
      const store = new MARoomStore(dir);
      let room = store.create();
      const host = room.claim("甲");
      for (let i = 0; i < bots; i++) room.lobby(host, { type: "ADD_BOT" });
      room.lobby(host, { type: "SET_DEAL", deal });
      room.lobby(host, { type: "SET_SECOND_WIND", enabled: secondWind });
      room = start(room, host, seed);
      playOut(room, host, room.idByToken(host)!, seed);
      expect(room.state!.phase).toBe("over");
      // 人机的命令也写进存档，重启后能原样重放
      store.save(room);
      expect(new MARoomStore(dir).rooms.get(room.code)!.state).toEqual(room.state);
    }, 20000);
  }
});

describe("只用新角色", () => {
  for (const [deal, seed] of [["draft", 59], ["random", 215], ["random", 1078]] as const) {
    it(`勾选后选秀池/手牌全是新角色，并能打完整局（${deal} seed=${seed}）`, () => {
      let room = new MARoomStore(mkdtempSync(join(tmpdir(), "ma-swonly-"))).create();
      const host = room.claim("甲");
      for (let i = 0; i < 3; i++) room.lobby(host, { type: "ADD_BOT" });
      room.lobby(host, { type: "SET_DEAL", deal });
      room.lobby(host, { type: "SET_SECOND_WIND", enabled: true, only: true });
      expect(room.snapshot(null)).toMatchObject({ secondWind: true, secondWindOnly: true });
      room = start(room, host, seed);
      const s = room.state!;
      const seen = [...(s.draft?.pool ?? []), ...s.players.flatMap((p) => p.hand), ...s.deck];
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.every((r) => r.startsWith("sw_"))).toBe(true);
      playOut(room, host, room.idByToken(host)!, seed);
      expect(room.state!.phase).toBe("over");
    });
  }
  it("作弊豹只选1点会反复走回箭头，合法改选高点后仍能完成整局", () => {
    let room = new MARoomStore(mkdtempSync(join(tmpdir(), "ma-swloop-"))).create();
    const host = room.claim("甲");
    for (let i = 0; i < 3; i++) room.lobby(host, { type: "ADD_BOT" });
    room.lobby(host, { type: "SET_DEAL", deal: "random" });
    room.lobby(host, { type: "SET_SECOND_WIND", enabled: true, only: true });
    room = start(room, host, 215);
    const id = room.idByToken(host)!;
    const countArrow = () => room.state!.log.filter((l) =>
      l.fx?.kind === "move" && l.fx.from === 16 && l.fx.to === 13 &&
      l.fx.racers.includes("sw_cheatah")).length;
    const mock = vi.spyOn(Math, "random").mockImplementation(seededRandom(215));
    try {
      // 原 CI 用例的旧策略：房主总选第一项，作弊豹永远只设1点。
      for (let i = 0; i < 500 && countArrow() < 2; i++) {
        playStep(room, host, id, first);
      }
      expect(countArrow()).toBeGreaterThanOrEqual(2);
      const locked = room.state!;
      expect(locked.race!.index).toBe(1);
      expect(locked.race!.tokens.filter((t) => !t.out && t.place === null).map((t) => t.racer)).toEqual(["sw_cheatah"]);
      // 不强制结束或更改规则：玩家真正拥有可逃出的合法选项。
      expect(locked.log.some((l) => l.fx?.kind === "stalled")).toBe(false);
      for (let i = 0; i < 500 && room.state!.phase === "race" && room.state!.race?.index === 1; i++) {
        const s = room.state!;
        if (s.pending?.player === id && s.pending.kind === "cheatah_set") {
          expect(s.pending.options.some((o) => o.value === "6")).toBe(true);
          room.apply(host, room.version, { type: "ANSWER", value: "6" });
        } else playStep(room, host, id, first);
      }
      expect(room.state!.phase).toBe("choose");
      expect(room.state!.log.filter((l) => l.fx?.kind === "podium")).toHaveLength(2);
      expect(room.state!.log.some((l) => l.fx?.kind === "finish" && l.fx.racer === "sw_cheatah")).toBe(true);
    } finally { mock.mockRestore(); }
    playOut(room, host, id, 215);
    expect(room.state!.phase).toBe("over");
    expect(room.state!.log.filter((l) => l.fx?.kind === "podium")).toHaveLength(4);
  });
  it("关闭新角色时「只用新角色」也一起关掉", () => {
    const room = new MARoomStore(mkdtempSync(join(tmpdir(), "ma-swonly-"))).create();
    const host = room.claim("甲");
    room.lobby(host, { type: "SET_SECOND_WIND", enabled: true, only: true });
    room.lobby(host, { type: "SET_SECOND_WIND", enabled: false });
    expect(room.snapshot(null).secondWindOnly).toBe(false);
  });
});
