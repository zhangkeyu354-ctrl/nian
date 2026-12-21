import { expect, it } from "vitest";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { attachArthur } from "../src/arthur-rooms.ts";
import { avalonRules, questRules } from "../src/arthur-engines.ts";
import type {
  RoomAck,
  ArthurSnapshot,
  RoomAction,
} from "../../../packages/shared/src/arthur/protocol.ts";
import { events } from "../../../packages/shared/src/arthur/protocol.ts";
import type { Mode } from "../../../packages/shared/src/arthur/types.ts";
it.each(["avalon", "quest"] as const)(
  "%s: independent socket seats, reconnect, anonymous missions, full settlement and rematch",
  async (mode: Mode) => {
    const dir = mkdtempSync(join(tmpdir(), "arthur-multi-")),
      http = createServer(),
      io = new Server(http),
      sockets: Socket[] = [];
    const E = events(mode);
    const store =
      mode === "quest"
        ? attachArthur(questRules, io, dir, { idleMs: 1e7, maxRooms: 5 })
        : attachArthur(avalonRules, io, dir, { idleMs: 1e7, maxRooms: 5 });
    const make = async () => {
      const s = client(url, {
        transports: ["websocket"],
        forceNew: true,
        reconnection: false,
      });
      sockets.push(s);
      await new Promise<void>((resolve) => s.once("connect", () => resolve()));
      return s;
    };
    const request = async (s: Socket, e: string, data: unknown) =>
      (await s.timeout(4000).emitWithAck(e, data)) as RoomAck;
    const ok = (a: RoomAck) => {
      expect(a.error).toBeUndefined();
      expect(a.ok).toBe(true);
      return a;
    };
    http.listen(0, "127.0.0.1");
    await once(http, "listening");
    const url = "http://127.0.0.1:" + (http.address() as { port: number }).port;
    try {
      const n = mode === "avalon" ? 5 : 4;
      const ss = await Promise.all(Array.from({ length: n }, make)),
        tk: string[] = [];
      const code = ok(await request(ss[0], E.create, {})).code!;
      for (let i = 0; i < n; i++) {
        const ack = ok(await request(ss[i], E.claim, { code, name: "席" + i }));
        tk.push(ack.token!);
        expect(ack.snapshot?.mySeat).toBe(i);
      }
      const snap = async (i: number) =>
        ok(await request(ss[i], E.join, { code, token: tk[i] })).snapshot!;
      const act = async (
        i: number,
        a: RoomAction,
        current?: ArthurSnapshot,
      ) => {
        const s = current ?? (await snap(i));
        return ok(
          await request(ss[i], E.action, {
            code,
            token: tk[i],
            version: s.version,
            seq: s.nextSeq,
            action: a,
          }),
        ).snapshot!;
      };
      await act(0, {
        type: "SET_SETTINGS",
        ...(mode === "quest" ? { alternateFour: true } : { percival: true }),
      });
      for (let i = 0; i < n; i++) await act(i, { type: "READY" });
      let now = await act(0, { type: "START" });
      expect(now.view?.phase).toBe("team");
      const privateBefore = (await snap(1)).view!.private;
      ss[1].disconnect();
      ss[1] = await make();
      const returned = await snap(1);
      expect(returned.mySeat).toBe(1);
      expect(returned.view!.private).toEqual(privateBefore);
      const observer = await make();
      const observe = ok(await request(observer, E.join, { code })).snapshot!;
      expect(observe.view).toBeNull();
      expect(observe.nextSeq).toBeUndefined();
      let clicks = 0;
      while (now.view!.phase !== "finished" && clicks++ < 50) {
        const v = now.view!;
        if (v.phase === "team") {
          const team = v.players.map((_, i) => i).slice(0, v.size);
          now = await act(v.leader, {
            type: "PROPOSE",
            team,
            ...(mode === "quest" ? { magic: team[0] } : {}),
          });
        } else if (v.phase === "vote") {
          const snapshots = await Promise.all(ss.map((_, i) => snap(i)));
          await Promise.all(
            ss.map((_, i) =>
              act(i, { type: "VOTE", approve: true }, snapshots[i]),
            ),
          );
          now = await snap(0);
        } else if (v.phase === "voteResult" || v.phase === "missionResult") {
          for (let i = 0; i < n; i++) now = await act(i, { type: "NEXT" });
        } else if (v.phase === "mission") {
          for (const i of v.team)
            now = await act(i, { type: "MISSION", fail: false });
          const views = await Promise.all(ss.map((_, i) => snap(i)));
          for (const s of views) {
            expect(s.view!.missions).toEqual(now.view!.missions);
            expect(Object.keys(s.view!.missions.at(-1)!).sort()).toEqual(
              ["mission", "team", "fails", "success", "required"].sort(),
            );
            expect(s.view!.roles).toBeUndefined();
          }
        } else if (v.phase === "handoff") {
          const who = v.leader,
            vv = (await snap(who)).view!;
          now = await act(who, {
            type: "HANDOFF",
            leader: vv.eligible[0],
            ...(vv.quest!.amuletDue ? { amulet: vv.eligible[1] } : {}),
          });
        } else if (v.phase === "amulet") {
          now = await act(v.quest!.actor!, { type: "NEXT" });
        } else if (v.phase === "assassinate") {
          const all = await Promise.all(ss.map((_, i) => snap(i)));
          const seat = all.findIndex((s) => s.view!.private.role === "刺客");
          now = await act(seat, {
            type: "ASSASSINATE",
            target: all[seat].view!.eligible[0],
          });
        } else throw Error("意外阶段:" + v.phase);
      }
      expect(now.view!.phase).toBe("finished");
      expect(now.view!.missions.every((m) => m.success)).toBe(true);
      const final = await Promise.all(ss.map((_, i) => snap(i)));
      for (const s of final) {
        expect(s.view!.winner).toBe(now.view!.winner);
        expect(s.view!.roles).toHaveLength(n);
      }
      const persisted = JSON.parse(
        readFileSync(join(dir, code + ".json"), "utf8"),
      );
      expect(persisted.state.phase).toBe("finished");
      const rematch = await act(0, { type: "REMATCH" });
      expect(rematch.view).toBeNull();
      expect(rematch.players.map((p) => p.name)).toEqual(
        now.players.map((p) => p.name),
      );
      expect(rematch.settings).toEqual(now.settings);
      expect(rematch.players.every((p) => !p.ready)).toBe(true);
    } finally {
      sockets.forEach((s) => s.disconnect());
      store.close();
      await io.close();
      rmSync(dir, { recursive: true, force: true });
    }
  },
  20000,
);
