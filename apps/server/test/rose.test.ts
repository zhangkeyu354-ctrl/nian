import { it, expect } from "vitest";
import { Server } from "socket.io";
import { io, type Socket } from "socket.io-client";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { attachRose } from "../src/rose.ts";
import type { View } from "../../../packages/rose/game.ts";
it("五人同时确认、拒绝越权和重放、重连保密、完整对局", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rose-")),
    server = new Server();
  attachRose(server, dir, 20);
  server.listen(0);
  const url =
    "http://127.0.0.1:" + (server.httpServer.address() as AddressInfo).port;
  const sockets: Socket[] = [],
    views: { game: View; v: number }[] = [];
  function open(i: number) {
    const s = io(url, { forceNew: true, transports: ["websocket"] });
    sockets[i] = s;
    s.on("rose:view", (v) => (views[i] = v));
  }
  const request = (i: number, type: string, data: object = {}) =>
    sockets[i]
      .timeout(3000)
      .emitWithAck("rose", { type, name: "玩家" + i, ...data });
  const wait = async (v: number) => {
    for (let k = 0; k < 100; k++) {
      if (views.length === 5 && views.every((q) => q?.v === v)) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw Error("版本未同步 " + v);
  };
  try {
    open(0);
    const { code } = await request(0, "create");
    let token = "";
    for (let i = 1; i < 5; i++) {
      open(i);
      token = (await request(i, "join", { code })).token;
    }
    await wait(5);
    expect((await request(1, "start", { v: 5 })).error).toBeTruthy();
    await request(0, "start", { v: 5 });
    await wait(6);
    const mine = views[4].game;
    sockets[4].disconnect();
    open(4);
    await request(4, "join", { code, token });
    expect(views[4].game.own).toEqual(mine.own);
    expect(new Set(views.map((v) => v.game.own.crystal)).size).toBe(5);
    let v = 6;
    for (let k = 0; k < 90; k++) {
      const current = views[0].game;
      if (current.phase === "终局") break;
      for (const [i, q] of views.entries()) {
        expect(q.game.me).toBe(i);
        expect(
          q.game.players.every(
            (p) => p.role === -1 && !("hand" in p) && !("peek" in p),
          ),
        ).toBe(true);
        expect(JSON.stringify(q)).not.toMatch(/"token"|"played"|"seed"/);
      }
      const actors = views.flatMap((q, i) =>
        q.game.options.length ? [i] : [],
      );
      expect(actors.length).toBeGreaterThan(0);
      const denied = views.findIndex((q) => !q.game.options.length);
      if (denied >= 0)
        expect((await request(denied, "move", { v, x: 0 })).error).toBeTruthy();
      const actions = actors.map((i) => ({ i, x: views[i].game.options[0] }));
      const responses = await Promise.all(
        actions.map(({ i, x }) => request(i, "move", { v, x })),
      );
      expect(responses.every((r) => !r.error)).toBe(true);
      expect(
        (await request(actions[0].i, "move", { v, x: actions[0].x })).error,
      ).toBeTruthy();
      v += actors.length;
      await wait(v);
    }
    expect(views[0].game.phase).toBe("终局");
  } finally {
    sockets.forEach((s) => s.disconnect());
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
it("派对等待时按凭证认座，离线只托管一步，座位不会交给其他人", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rose-party-")),
    ioServer = new Server();
  const store = attachRose(ioServer, dir, 10);
  ioServer.listen(0);
  const url =
    "http://127.0.0.1:" + (ioServer.httpServer.address() as AddressInfo).port;
  const connect = () => io(url, { forceNew: true, transports: ["websocket"] });
  const host = connect(),
    guest = connect(),
    stranger = connect();
  try {
    const { code, seats } = store.party.start(
      [{ name: "主持" }, { name: "同桌" }],
      { short: true, addBots: 3 },
    );
    expect(store.has(code)).toBe(true);
    const ask = (s: Socket, type: string, extra: object = {}) =>
      s.timeout(3000).emitWithAck("rose", { type, code, ...extra });
    expect((await ask(stranger, "join", { name: "旁观" })).error).toBeTruthy();
    await ask(host, "join", seats[0]);
    await ask(guest, "join", seats[1]);
    const changed = new Promise<any>((resolve) =>
      guest.once("rose:view", resolve),
    );
    await ask(host, "start", { v: 1 });
    const first = await changed;
    expect(first.game.phase).toBe("夜幕");
    expect(store.party.join!(code, "后来者")).toBeNull();
    expect(
      (await ask(guest, "assist", { v: first.v, x: 0 })).error,
    ).toBeTruthy();
    const transfer = new Promise<any>((resolve) =>
      guest.on("rose:view", (v) => {
        if (v.assistant === 1) resolve(v);
      }),
    );
    host.disconnect();
    const next = await transfer;
    expect(next.host).toBe(0);
    expect(next.game.players[0].role).toBe(-1);
    expect(
      (await ask(guest, "assist", { v: next.v, x: 0 })).error,
    ).toBeUndefined();
    const back = new Promise<any>((resolve) =>
      stranger.once("rose:view", resolve),
    );
    await ask(stranger, "join", seats[0]);
    const original = await back;
    expect(original.game.me).toBe(0);
    expect(original.game.options).toEqual([]);
    expect(original.assistant).toBe(0);
    expect(store.party.result(code)).toBeNull();
  } finally {
    host.disconnect();
    guest.disconnect();
    stranger.disconnect();
    await ioServer.close();
    rmSync(dir, { force: true, recursive: true });
  }
});
