import { createServer } from "node:http";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { it, expect } from "vitest";
import {
  PrivateTable,
  type TableRules,
  type TableData,
} from "../src/private-table.ts";
import {
  createWorkshop,
  type Workshop,
} from "../../../packages/threshold/src/workshop.ts";

// Test harness only. A trusted local event names the last participant;
// commands cannot buy eligibility, impersonate a different seat, or
// choose the catalogue. The existing room commits atomically and versions it.
const fixture = createWorkshop([
  {
    needs: [],
    items: [
      { id: "blue-clay", effect: "badge" },
      { id: "amber-glass", effect: "badge" },
      { id: "indigo-ink", effect: "badge" },
    ],
  },
]);
type Private = { offer: ReturnType<typeof fixture.own> };
const rules: TableRules<Private> = {
  deal(n, options) {
    if (options !== undefined) throw Error("不接受外部配置");
    const recipient = n - 1;
    return {
      privateZones: Array.from({ length: n }, () => ({ offer: null })),
      turn: recipient,
      ranking: null,
      internal: fixture.grant(fixture.begin(n), recipient),
    };
  },
  publicInfo: (s) => fixture.visible(s.internal as Workshop),
  ownInfo: (s, i) => ({ offer: fixture.own(s.internal as Workshop, i) }),
  apply(s, actor, input) {
    const w = fixture.submit(s.internal as Workshop, actor, input);
    return { ...s, internal: w, turn: w.prompt?.seat ?? 0 };
  },
};

function lab(party: boolean, n = 3) {
  let saved: TableData<Private>;
  let fail = false;
  const make = (previous?: TableData<Private>) =>
    new PrivateTable(
      "WRK3",
      party,
      { min: 2, max: 5 },
      rules,
      (snapshot) => {
        if (fail) throw Error("写入失败");
        saved = snapshot;
      },
      previous,
    );
  let room = make();
  const members = Array.from({ length: n }, (_, i) => room.claim("席" + i));
  const sync = () => members.map(({ token }) => room.connect(token));
  const send = (seat: number, input: unknown, v = room.version) =>
    room.dispatch(members[seat].token, v, { type: "ACT", input });
  const view = (seat: number) => room.view(members[seat].token);
  const start = () =>
    room.dispatch(members[0].token, room.version, { type: "START" });
  const restart = () => {
    room = make(JSON.parse(JSON.stringify(saved)));
  };
  return {
    members,
    sync,
    view,
    send,
    restart,
    start,
    table: () => room,
    saved: () => saved,
    fail: (v: boolean) => {
      fail = v;
    },
  };
}

for (const mode of [false, true]) {
  const label = mode ? "party" : "ordinary";
  it.each([2, 3, 4, 5])(
    label +
      " %i: host transfer does not reassign another person's pending offer",
    (n) => {
      const l = lab(mode, n);
      const winner = n - 1;
      const off = l.sync();
      expect(() =>
        l.table().dispatch(l.members[0].token, l.table().version, {
          type: "START",
          options: { owner: 0, history: [0] },
        }),
      ).toThrow();
      l.start();
      expect(l.view(0).privateZone?.offer).toBeNull();
      expect(l.view(winner).privateZone?.offer).toEqual({ available: 1 });
      expect(() => l.send(0, { slot: 0 })).toThrow();
      expect(() => l.send(winner, { slot: 0, owner: 0 })).toThrow();
      l.send(winner, { slot: 0 });
      const before = l.view(winner).privateZone;
      expect(before?.offer?.choices?.[1].id).toBe("amber-glass");
      for (const observer of [
        l.table().view(),
        l.table().view("invalid"),
        l.view(0),
      ])
        expect(JSON.stringify(observer)).not.toMatch(
          /clay|glass|ink|doors|revision|history/,
        );
      const host = n === 2 ? winner : 1;
      if (mode) l.table().syncPartyHost(l.members[host].playerId);
      else
        l.table().dispatch(l.members[0].token, l.table().version, {
          type: "TRANSFER",
          playerId: l.members[host].playerId,
        });
      expect(l.view(host).hostId).toBe(l.members[host].playerId);
      expect(l.view(winner).privateZone).toEqual(before);
      if (host !== winner)
        expect(() => l.send(host, { choice: 0, to: 0 })).toThrow();
      const v = l.table().version;
      off[winner]();
      expect(l.table().view().waitingForReconnect).toBe(true);
      expect(() => l.send(winner, { choice: 1, to: 0 })).toThrow();
      l.restart();
      expect(l.table().view().waitingForReconnect).toBe(true);
      const close = l.sync();
      l.table().connect(l.members[winner].token);
      close[winner]();
      expect(l.table().view().waitingForReconnect).toBe(false);
      expect(l.view(winner).privateZone).toEqual(before);
      expect(() => l.send(winner, { slot: 0 })).toThrow();
      expect(() => l.send(winner, { choice: 1, to: 0 }, v - 1)).toThrow();
      expect(() => l.send(winner, { choice: 1, to: n })).toThrow();
      expect(l.table().version).toBe(v);
      const copy = structuredClone(l.saved());
      l.fail(true);
      expect(() => l.send(winner, { choice: 1, to: 0 })).toThrow("写入失败");
      l.fail(false);
      expect(l.saved()).toEqual(copy);
      expect(l.table().version).toBe(v);
      l.send(winner, { choice: 1, to: 0 });
      expect(l.table().version).toBe(v + 1);
      expect(() => l.send(winner, { choice: 2, to: 0 }, v)).toThrow();
      expect(() => l.send(0, { choice: 2, to: 0 })).toThrow();
      l.restart();
      l.sync();
      expect(l.table().view().info).toEqual({
        completed: 1,
        waiting: null,
        badges: [{ id: "amber-glass", seat: 0 }],
      });
      expect(l.view(winner).privateZone?.offer).toBeNull();
      expect(fixture.discarded(l.saved().internal as Workshop)).toEqual([
        "blue-clay",
        "indigo-ink",
      ]);
      expect(JSON.stringify(l.table().view())).not.toMatch(
        /clay|ink|doors|revision|history/,
      );
      expect(l.table().version).toBe(v + 1);
    },
  );
}

it("real local sockets: simultaneous submissions, observer privacy and reconnect on another socket", async () => {
  const l = lab(false, 2);
  const http = createServer();
  const io = new Server(http);
  io.on("connection", (socket) => {
    const token = socket.handshake.auth.token;
    if (l.table().seat(token) >= 0)
      socket.on("disconnect", l.table().connect(token));
    socket.on("get", (ack) => ack(l.table().view(token)));
    socket.on(
      "act",
      (v: number, input: unknown, ack: (ok: boolean) => void) => {
        try {
          l.table().dispatch(token, v, { type: "ACT", input });
          ack(true);
        } catch {
          ack(false);
        }
      },
    );
  });
  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    http.listen(0, "127.0.0.1", () => resolve());
  });
  const address = http.address();
  if (!address || typeof address === "string") throw Error("端口分配失败");
  const all: Socket[] = [];
  const open = async (token: string) => {
    const socket = client("http://127.0.0.1:" + address.port, {
      auth: { token },
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
    });
    all.push(socket);
    const get = () => socket.timeout(3000).emitWithAck("get");
    const act = (v: number, input: unknown) =>
      socket.timeout(3000).emitWithAck("act", v, input);
    await get();
    return { get, act, close: () => socket.disconnect() };
  };
  try {
    const [host, recipient, observer] = await Promise.all([
      open(l.members[0].token),
      open(l.members[1].token),
      open("unseated"),
    ]);
    l.start();
    const initial = l.table().version;
    expect(await host.act(initial, { slot: 0 })).toBe(false);
    expect(await observer.act(initial, { slot: 0 })).toBe(false);
    expect(await recipient.act(initial, { slot: 0 })).toBe(true);
    const pending = (await recipient.get()).privateZone;
    expect(pending.offer.choices).toHaveLength(3);
    expect(JSON.stringify(await observer.get())).not.toMatch(
      /clay|glass|ink|doors|revision|history/,
    );
    recipient.close();
    const [first, second] = await Promise.all([
      open(l.members[1].token),
      open(l.members[1].token),
    ]);
    expect((await first.get()).privateZone).toEqual(pending);
    const v = l.table().version;
    const responses = await Promise.all([
      first.act(v, { choice: 0, to: 0 }),
      second.act(v, { choice: 2, to: 1 }),
    ]);
    expect(responses.filter(Boolean)).toHaveLength(1);
    expect(l.table().version).toBe(v + 1);
    const selected = responses[0] ? "blue-clay" : "indigo-ink";
    for (const socket of [first, second, host, observer]) {
      const received = await socket.get();
      expect(received.info.badges).toEqual([
        { id: selected, seat: responses[0] ? 0 : 1 },
      ]);
      expect(JSON.stringify(received)).not.toMatch(
        /amber-glass|revision|history/,
      );
      expect(received.privateZone?.offer ?? null).toBeNull();
    }
    expect(fixture.discarded(l.saved().internal as Workshop)).toHaveLength(2);
  } finally {
    for (const socket of all) socket.disconnect();
    await io.close();
  }
});
