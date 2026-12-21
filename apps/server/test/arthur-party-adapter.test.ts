import { afterEach, describe, expect, it, vi } from "vitest";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ArthurAction } from "../../../packages/shared/src/arthur/types.ts";
import type { RoomAction } from "../../../packages/shared/src/arthur/protocol.ts";
import { ArthurRoom, type ArthurRules } from "../src/arthur-rooms.ts";
import { avalonRules, questRules } from "../src/arthur-engines.ts";
import { avalonParty, questParty } from "../src/party-adapters/arthur.ts";
import type { PartyAdapter } from "../src/party.ts";

const temps: string[] = [];
afterEach(() => {
  while (temps.length) rmSync(temps.pop()!, { recursive: true, force: true });
});
const names = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ name: "玩家" + (i + 1) }));

function verify<S extends { phase: string }>(
  rules: ArthurRules<S>,
  make: (
    store: {
      rooms: Map<string, ArthurRoom<S>>;
      broadcast: (r: ArthurRoom<S>) => void;
    },
    dir: string,
  ) => PartyAdapter,
) {
  function setup(n = rules.min, hostIndex = 0) {
    const directory = mkdtempSync(join(tmpdir(), "arthur-party-"));
    temps.push(directory);
    const store = {
      rooms: new Map<string, ArthurRoom<S>>(),
      broadcast: vi.fn(),
    };
    const adapter = make(store, directory);
    const out = adapter.start(names(n), { short: true, addBots: 0, hostIndex });
    const room = store.rooms.get(out.code)!;
    const entry = (i: number) => ({
      ...out.seats[i],
      game: rules.mode,
      code: out.code,
    });
    const act = (i: number, action: RoomAction) =>
      room.action(
        out.seats[i].token,
        room.snapshot(out.seats[i].token).nextSeq!,
        action,
      );
    const start = () => {
      out.seats.forEach((_, i) => act(i, { type: "READY" }));
      act(hostIndex, { type: "START" });
    };
    return { adapter, out, room, store, entry, act, start, directory };
  }
  describe(rules.mode + " 房间子桌", () => {
    it("短桌先候场，不默认准备；从父房顺序补座，达到设置人数才开局", () => {
      const { adapter, store, out, room } = setup(1);
      expect(room.file.state).toBeNull();
      expect(room.file.settings.count).toBe(rules.min);
      expect(room.file.players[0].ready).toBe(false);
      for (let n = 1; n < rules.min; n++)
        out.seats.push(adapter.join!(out.code, "后进" + n)!);
      expect(adapter.join!(out.code, "旁观玩家")).toBeNull();
      expect(room.file.players.map((p) => p.id)).toEqual(
        out.seats.map((s) => s.playerId),
      );
      expect(store.broadcast).toHaveBeenCalledTimes(rules.min - 1);
      expect(adapter.bots).toBe(false);
    });
    it("错误开桌不留下存档；普通子桌、错误游戏不能被此适配器操作", () => {
      const { adapter, directory, store, room, out, entry } = setup();
      for (const args of [
        [[], { short: true, addBots: 0 }],
        [names(11), { addBots: 0 }],
        [names(2), { addBots: 0 }],
        [names(rules.min), { addBots: 1 }],
        [[{ name: "好" }, { name: " " }], { short: true, addBots: 0 }],
      ] as const)
        expect(() => adapter.start([...args[0]], args[1])).toThrow();
      expect([...store.rooms.keys()]).toEqual([out.code]);
      expect(readdirSync(directory)).toEqual([out.code + ".json"]);
      const ordinary = ArthurRoom.create("ABCD", directory, rules);
      ordinary.claim("普通房主");
      store.rooms.set("ABCD", ordinary);
      expect(adapter.join!("ABCD", "不会占位")).toBeNull();
      expect(() =>
        adapter.preparePartyKick!({ ...entry(0), game: "其他" }, false),
      ).toThrow("座位");
      expect(() =>
        adapter.prepareWaitingLeave!({ ...entry(0), token: entry(1).token }),
      ).toThrow("座位");
      expect(room.file.players.length).toBe(rules.min);
    });
    it("候场房主随父房转交、存档恢复；没有入座的父房主不让满桌卡死", () => {
      const { adapter, out, room, directory } = setup(rules.min, 2),
        oldHost = out.seats[2],
        newHost = out.seats[1];
      expect(room.file.hostId).toBe(oldHost.playerId);
      adapter.syncHostSeat!(out.code, newHost.playerId);
      expect(room.file.hostId).toBe(newHost.playerId);
      expect(() =>
        room.action(oldHost.token, 1, { type: "SET_SETTINGS", count: 8 }),
      ).toThrow("房主");
      room.action(newHost.token, 1, { type: "SET_SETTINGS", count: 8 });
      const reloaded = new ArthurRoom(
        JSON.parse(readFileSync(join(directory, out.code + ".json"), "utf8")),
        directory,
        rules,
      );
      expect(reloaded.file.hostId).toBe(newHost.playerId);
      expect(
        make(
          { rooms: new Map([[out.code, reloaded]]), broadcast: () => {} },
          directory,
        ).join!(out.code, "新队友"),
      ).not.toBeNull();
      const waitingParent = setup(10, -1);
      expect(waitingParent.room.file.hostId).toBe(
        waitingParent.out.seats[0].playerId,
      );
      waitingParent.adapter.syncHostSeat!(waitingParent.out.code, null);
      expect(waitingParent.room.file.hostId).toBe(
        waitingParent.out.seats[0].playerId,
      );
    });
    it("候场退出可在父房写入失败时回滚；提交后撤销座位、保留其他人的顺序和凭证", () => {
      const { adapter, out, room, entry, directory } = setup();
      const before = structuredClone(room.file),
        seat = entry(1);
      const g = adapter.prepareWaitingLeave!(seat)!;
      g.rollback();
      expect(room.file.players).toEqual(before.players);
      expect(
        JSON.parse(readFileSync(join(directory, out.code + ".json"), "utf8"))
          .players,
      ).toEqual(before.players);
      room.connections.set(seat.playerId, 2);
      adapter.preparePartyKick!(seat, false).commit();
      expect(room.connections.has(seat.playerId)).toBe(false);
      expect(room.snapshot(seat.token).mySeat).toBeNull();
      expect(room.file.players.map((p) => p.id)).toEqual(
        before.players.filter((p) => p.id !== seat.playerId).map((p) => p.id),
      );
      const one = setup(1),
        leaving = one.adapter.preparePartyKick!(one.entry(0), false);
      expect(leaving.returnToLobby).toBe(true);
      leaving.rollback();
      expect(one.store.rooms.has(one.out.code)).toBe(true);
      one.adapter.prepareWaitingLeave!(one.entry(0))!.commit();
      expect(one.store.rooms.has(one.out.code)).toBe(false);
      expect(existsSync(join(one.directory, one.out.code + ".json"))).toBe(
        false,
      );
    });
    it("局中不插座、不移走秘密行动席；同一批人的完整三任务、结算、续局和退出", () => {
      const { adapter, out, room, entry, directory, store, start, act } =
        setup();
      act(
        0,
        rules.mode === "avalon"
          ? { type: "SET_SETTINGS", percival: true }
          : { type: "SET_SETTINGS", alternateFour: true },
      );
      start();
      expect(adapter.join!(out.code, "局中加入者")).toBeNull();
      expect(adapter.result(out.code)).toBeNull();
      expect(() => adapter.preparePartyKick!(entry(1), false)).toThrow(
        "不能移除",
      );
      expect(() => adapter.prepareWaitingLeave!(entry(1))).toThrow("暂离");
      const ids = out.seats.map((_, i) => i);
      for (let t = 0; t < 100; t++) {
        const state = room.file.state!,
          v = rules.view(state, 0),
          leader = v.leader;
        const doIt = (i: number, a: ArthurAction) => act(i, a);
        if (v.phase === "finished") break;
        if (v.phase === "team") {
          const team = ids.slice(0, v.size);
          doIt(leader, {
            type: "PROPOSE",
            team,
            ...(rules.mode === "quest" ? { magic: team[0] } : {}),
          });
        } else if (v.phase === "vote") {
          for (const i of ids) doIt(i, { type: "VOTE", approve: true });
        } else if (v.phase === "voteResult" || v.phase === "missionResult") {
          for (const i of ids) doIt(i, { type: "NEXT" });
        } else if (v.phase === "mission") {
          for (const i of v.team) doIt(i, { type: "MISSION", fail: false });
        } else if (v.phase === "handoff") {
          const [next, h] = rules.view(state, leader).eligible;
          doIt(leader, {
            type: "HANDOFF",
            leader: next,
            ...(v.quest!.amuletDue ? { amulet: h } : {}),
          });
        } else if (v.phase === "amulet") {
          const i = v.quest!.amuletHolder!;
          doIt(i, { type: "NEXT" });
        } else if (v.phase === "assassinate") {
          const a = ids.find(
            (i) => rules.view(state, i).private.role === "刺客",
          )!;
          const target = ids.find(
            (i) => rules.view(state, i).private.role === "梅林",
          )!;
          doIt(a, { type: "ASSASSINATE", target });
        } else throw Error("未处理阶段：" + v.phase);
      }
      const state = room.file.state!;
      expect(state.phase).toBe("finished");
      expect(rules.view(state, 0).missions.length).toBe(3);
      const points = ids.map((i) => {
        const v = rules.view(state, i);
        return v.private.side === v.winner ? ids.length : 0;
      });
      expect(adapter.result(out.code)).toEqual({
        finished: true,
        ranking: [...ids].sort((a, b) => points[b] - points[a] || a - b),
        points,
      });
      expect(() => adapter.preparePartyKick!(entry(1), false)).toThrow();
      const again = adapter.start(names(rules.min), {
        short: true,
        addBots: 0,
        settings: adapter.replaySettings!(out.code),
      });
      const second = store.rooms.get(again.code)!;
      expect(again.code).not.toBe(out.code);
      expect(second.file.settings).toEqual(room.file.settings);
      expect(second.file.state).toBeNull();
      expect(second.me(entry(0).token)).toBeUndefined();
      const closed = adapter.preparePartyKick!(entry(1), true);
      expect(closed.returnToLobby).toBe(true);
      closed.commit();
      expect(store.rooms.has(out.code)).toBe(false);
      expect(existsSync(join(directory, out.code + ".json"))).toBe(false);
    });
  });
}
verify(avalonRules, avalonParty);
verify(questRules, questParty);

import { createServer } from "node:http";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { attachParty } from "../src/party.ts";
import { attachArthur } from "../src/arthur-rooms.ts";
import {
  events,
  type ArthurSnapshot,
} from "../../../packages/shared/src/arthur/protocol.ts";

const variants = [
  { mode: "text", game: "avalon", count: 5 },
  { mode: "voice", game: "avalon", count: 5 },
  { mode: "text", game: "quest", count: 4 },
  { mode: "voice", game: "quest", count: 4 },
] as const;
it.each(variants)(
  "$mode 房 $game：实际独立连接各自操作三任务、结算、回座和续局（非麦克风测试）",
  async ({ mode, game, count }) => {
    const dir = mkdtempSync(join(tmpdir(), "arthur-live-"));
    temps.push(dir);
    const http = createServer(),
      io = new Server(http),
      clients: Socket[] = [];
    const opts = { maxRooms: 12, idleMs: 60000 };
    const av = attachArthur(avalonRules, io, join(dir, "avalon"), opts),
      qu = attachArthur(questRules, io, join(dir, "quest"), opts);
    attachParty(io, join(dir, "party"), [
      avalonParty(av, join(dir, "avalon")),
      questParty(qu, join(dir, "quest")),
    ]);
    const e = events(game);
    try {
      await new Promise<void>((done, fail) => {
        http.once("error", fail);
        http.listen(0, "127.0.0.1", done);
      });
      const url =
        "http://127.0.0.1:" + (http.address() as { port: number }).port;
      const make = async () => {
        const s = connect(url, {
          transports: ["websocket"],
          reconnection: false,
        });
        clients.push(s);
        await new Promise<void>((done, fail) => {
          s.once("connect", done);
          s.once("connect_error", fail);
        });
        return s;
      };
      const emit = (s: Socket, ev: string, data: object) =>
        s.timeout(3000).emitWithAck(ev, data);
      const people: {
        s: Socket;
        name: string;
        auth: { code: string; token: string };
        id: string;
        entry?: { code: string; token: string; playerId: string };
      }[] = [];
      let code = "";
      for (let i = 0; i < count; i++) {
        const s = await make(),
          name = "席位" + (i + 1);
        const ack = await emit(
          s,
          i ? "party:join" : "party:create",
          i ? { code, name } : { mode, name },
        );
        expect(ack.ok, ack.error).toBe(true);
        code = ack.code;
        expect(ack.snapshot.mode).toBe(mode);
        people.push({
          s,
          name,
          auth: { code, token: ack.token },
          id: ack.memberId,
        });
        if (i === 0) {
          const launch = await emit(s, "party:start", {
            ...people[0].auth,
            game,
          });
          expect(launch.ok, launch.error).toBe(true);
        }
      }
      const ids = people.map((_, i) => i);
      for (const p of people) {
        const a = await emit(p.s, "party:sync", p.auth);
        expect(a.enter.game).toBe(game);
        p.entry = a.enter;
      }
      const first = people[0].entry!.code;
      expect(people.every((p) => p.entry!.code === first)).toBe(true);
      // Exercise a parent+child reconnect over a genuinely new transport, keeping the same seat and settings.
      const reconnect = async (i: number) => {
        const p = people[i];
        p.s.disconnect();
        p.s = await make();
        const ack = await emit(p.s, "party:join", { ...p.auth, name: p.name });
        expect(ack.enter.playerId).toBe(p.entry!.playerId);
      };
      const read = async (i: number): Promise<ArthurSnapshot> => {
        const p = people[i];
        const a = await emit(p.s, e.join, {
          code: p.entry!.code,
          token: p.entry!.token,
        });
        expect(a.ok, a.error).toBe(true);
        return a.snapshot;
      };
      const act = async (i: number, action: RoomAction) => {
        const p = people[i],
          snap = await read(i);
        const a = await emit(p.s, e.action, {
          code: p.entry!.code,
          token: p.entry!.token,
          version: snap.version,
          seq: snap.nextSeq,
          action,
        });
        expect(a.ok, a.error).toBe(true);
        return a.snapshot;
      };
      // The parent owner moves to seat 2; stable child seats, even though people now joined out of order.
      expect(
        (
          await emit(people[0].s, "party:transfer-host", {
            ...people[0].auth,
            memberId: people[1].id,
          })
        ).ok,
      ).toBe(true);
      expect((await read(0)).hostId).toBe(people[1].entry!.playerId);
      await act(
        1,
        game === "avalon"
          ? { type: "SET_SETTINGS", percival: true }
          : { type: "SET_SETTINGS", alternateFour: true },
      );
      for (const i of ids) await act(i, { type: "READY" });
      await act(1, { type: "START" });
      await reconnect(0);
      const initial = await read(0);
      expect(initial.mySeat).toBe(0);
      expect(initial.view!.roles).toBeUndefined();
      expect(initial.view!.mode).toBe(game);
      for (let t = 0; t < 30; t++) {
        const v = (await read(0)).view!;
        if (v.phase === "finished") break;
        if (v.phase === "team") {
          const team = ids.slice(0, v.size);
          await act(v.leader, {
            type: "PROPOSE",
            team,
            ...(game === "quest" ? { magic: team[0] } : {}),
          });
        } else if (v.phase === "vote") {
          for (const i of ids) await act(i, { type: "VOTE", approve: true });
        } else if (v.phase === "voteResult" || v.phase === "missionResult") {
          for (const i of ids) await act(i, { type: "NEXT" });
        } else if (v.phase === "mission") {
          for (const i of v.team)
            await act(i, { type: "MISSION", fail: false });
        } else if (v.phase === "handoff") {
          const x = (await read(v.leader)).view!;
          await act(v.leader, { type: "HANDOFF", leader: x.eligible[0] });
        } else if (v.phase === "assassinate") {
          const views = await Promise.all(ids.map(read));
          const a = views.findIndex((x) => x.view!.private.role === "刺客"),
            target = views.findIndex((x) => x.view!.private.role === "梅林");
          await act(a, { type: "ASSASSINATE", target });
        } else throw Error("未处理阶段：" + v.phase);
      }
      const finals = await Promise.all(ids.map(read));
      expect(
        finals.every(
          (x) =>
            x.view!.phase === "finished" &&
            x.view!.missions.length === 3 &&
            x.view!.winner === finals[0].view!.winner,
        ),
      ).toBe(true);
      expect((await emit(people[1].s, "party:again", people[1].auth)).ok).toBe(
        true,
      );
      const next = await Promise.all(
        people.map((p) => emit(p.s, "party:sync", p.auth)),
      );
      expect(
        next.every(
          (x) =>
            x.enter.code === next[0].enter.code && x.snapshot.mode === mode,
        ),
      ).toBe(true);
      expect(next[0].enter.code).not.toBe(first);
      const p = people[0];
      p.entry = next[0].enter;
      const fresh = await read(0);
      expect(fresh.view).toBeNull();
      expect(fresh.settings).toEqual(initial.settings);
    } finally {
      for (const c of clients) c.disconnect();
      av.close();
      qu.close();
      await io.close();
    }
  },
  20000,
);
