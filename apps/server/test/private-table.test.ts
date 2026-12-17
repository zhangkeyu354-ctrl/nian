import { expect, describe, it } from "vitest";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { io as client } from "socket.io-client";
import {
  PrivateTable,
  privateTableParty,
  type TableRules,
  type TableData,
} from "../src/private-table.ts";

type Private = { secret: string };
const limits = { min: 2, max: 5 };
// A fixture only: replace a text field, advance a pointer, or mark completion.
// No deck, playable rules or application routes.
const rules: TableRules<Private> = {
  deal: (n) => ({
    privateZones: Array.from({ length: n }, (_, i) => ({
      secret: "private-" + i,
    })),
    turn: 0,
    ranking: null,
  }),
  apply(state, i, input) {
    if (input === "finish")
      return {
        ...state,
        ranking: state.privateZones.map((_, j) => j),
        turn: null,
      };
    if (input === "bad") return { ...state, ranking: [0, 0], turn: null };
    if (input !== "step") throw Error("无效输入");
    state.privateZones[i].secret += "*";
    return { ...state, turn: (i + 1) % state.privateZones.length };
  },
};
function table(n = 2) {
  let saved: TableData<Private> | undefined;
  const r = new PrivateTable("ABCD", false, limits, rules, (d) => {
    saved = d;
  });
  const members = Array.from({ length: n }, (_, i) => r.claim("用户" + i));
  const off = members.map((m) => r.connect(m.token));
  const send = (i: number, type: string, input?: unknown) =>
    r.dispatch(members[i].token, r.version, { type, input });
  return { r, members, off, send, save: () => saved! };
}
describe("isolated private table contract", () => {
  it.each([2, 3, 4, 5])(
    "%i seats: only a seated client gets a private zone",
    (n) => {
      const { r, members, send } = table(n);
      send(0, "START");
      for (const [i, m] of members.entries()) {
        const v = r.view(m.token);
        expect(v.privateZone?.secret).toBe("private-" + i);
        for (const [j, other] of members.entries()) {
          expect(JSON.stringify(v)).not.toContain(other.token);
          if (i !== j) expect(JSON.stringify(v)).not.toContain("private-" + j);
        }
        v.privateZone!.secret = "mutated";
        expect(r.view(m.token).privateZone?.secret).toBe("private-" + i);
      }
      expect(r.view().privateZone).toBeNull();
      expect(r.view("unknown").privateZone).toBeNull();
      expect(() => r.claim("迟到")).toThrow();
    },
  );
  it("rejects short/full, duplicate and empty names; rejects guest start", () => {
    const { r, send } = table(1);
    expect(() => send(0, "START")).toThrow();
    expect(() => r.claim(" 用户0 ")).toThrow();
    expect(() => r.claim(" ")).toThrow();
    expect(() => table(5).r.claim("六")).toThrow();
    expect(() => table().send(1, "START")).toThrow();
  });
  it("a delayed disconnect cannot evict another tab; reconnect keeps the turn", () => {
    const { r, members, off, send } = table();
    send(0, "START");
    const off2 = r.connect(members[0].token);
    off[0]();
    off[0]();
    expect(r.view().waitingForReconnect).toBe(false);
    off2();
    expect(r.view().waitingForReconnect).toBe(true);
    expect(() => send(0, "ACT", "step")).toThrow();
    r.connect(members[0].token);
    expect(r.view().turn).toBe(0);
    expect(r.view(members[0].token).privateZone?.secret).toBe("private-0");
  });
  it("a server restart resets connectivity, not seats or private state", () => {
    const { members, send, save } = table();
    send(0, "START");
    send(0, "ACT", "step");
    const r = new PrivateTable("ABCD", false, limits, rules, () => {}, save());
    expect(r.view().seats.every((s) => !s.online)).toBe(true);
    expect(r.view().waitingForReconnect).toBe(true);
    expect(r.view(members[0].token).privateZone?.secret).toBe("private-0*");
    expect(r.view(members[1].token).me).toBe(1);
    r.connect(members[1].token);
    expect(r.view().waitingForReconnect).toBe(false);
    expect(
      () => new PrivateTable("ABCE", false, limits, rules, () => {}, save()),
    ).toThrow();
  });
  it("rejects stale, unauthorized and out-of-turn actions without mutation", () => {
    const { r, members, send } = table();
    send(0, "START");
    const v = r.version;
    expect(() => send(1, "ACT", "step")).toThrow();
    expect(() =>
      r.dispatch("unknown", v, { type: "ACT", input: "step" }),
    ).toThrow();
    expect(() => send(0, "ACT", "bad")).toThrow();
    expect(r.version).toBe(v);
    send(0, "ACT", "step");
    expect(() =>
      r.dispatch(members[0].token, v, { type: "ACT", input: "step" }),
    ).toThrow();
    expect(r.version).toBe(v + 1);
    expect(r.view().turn).toBe(1);
  });
  it("host transfer, settlement, rematch: reset secrets, retain seat IDs", () => {
    const { r, members, send } = table();
    r.dispatch(members[0].token, r.version, {
      type: "TRANSFER",
      playerId: members[1].playerId,
    });
    expect(() => send(0, "START")).toThrow();
    send(1, "START");
    send(0, "ACT", "finish");
    expect(r.view().ranking).toEqual([0, 1]);
    expect(() => send(0, "REMATCH")).toThrow();
    send(1, "REMATCH");
    expect(r.view(members[1].token).privateZone).toBeNull();
    expect(r.view().hostId).toBe(members[1].playerId);
    send(1, "START");
    expect(r.view().match).toBe(2);
  });
  it("failed persistence does not consume a version or a private action", () => {
    const { save, send, members } = table();
    send(0, "START");
    const r = new PrivateTable(
      "ABCD",
      false,
      limits,
      rules,
      () => {
        throw Error("disk");
      },
      save(),
    );
    r.connect(members[0].token);
    const old = r.view(members[0].token);
    expect(() =>
      r.dispatch(members[0].token, r.version, { type: "ACT", input: "step" }),
    ).toThrow("disk");
    expect(r.view(members[0].token)).toEqual(old);
  });
  it("party host sync, short lobby join, no late private seats, rollback and cleanup", () => {
    const rooms = new Map<string, PrivateTable<Private>>();
    const make = () => {
      const r = new PrivateTable("ABCD", true, limits, rules, () => {});
      rooms.set(r.code, r);
      return r;
    };
    const ad = privateTableParty(
      "fixture",
      limits,
      rooms,
      make,
      (r) => {
        rooms.delete(r.code);
      },
      () => {},
    );
    expect(() =>
      ad.start([{ name: "A" }, { name: "A" }], { addBots: 0 }),
    ).toThrow();
    expect(rooms.size).toBe(0);
    const { code, seats } = ad.start([{ name: "A" }], {
      short: true,
      addBots: 0,
    });
    const guest = ad.join!(code, "B")!;
    const r = rooms.get(code)!;
    r.connect(seats[0].token);
    r.connect(guest.token);
    ad.syncHostSeat!(code, guest.playerId);
    expect(r.view().hostId).toBe(guest.playerId);
    r.dispatch(guest.token, r.version, { type: "START" });
    expect(ad.join!(code, "C")).toBeNull();
    expect(ad.result(code)).toBeNull();
    r.dispatch(seats[0].token, r.version, { type: "ACT", input: "finish" });
    expect(ad.result(code)).toEqual({ finished: true, ranking: [0, 1] });
    expect(() =>
      r.dispatch(guest.token, r.version, { type: "REMATCH" }),
    ).toThrow();
    const seat = { game: "fixture", code, ...guest };
    ad.preparePartyKick!(seat, true).rollback();
    expect(rooms.size).toBe(1);
    ad.preparePartyKick!(seat, true).commit();
    expect(rooms.size).toBe(0);
  });
  it("over real local Socket.IO: reconnect to private view, bystander stays public", async () => {
    const http = createServer();
    const io = new Server(http);
    const { r, members, send, off } = table();
    send(0, "START");
    off.forEach((fn) => fn());
    io.on("connection", (socket) => {
      const token = socket.handshake.auth.token;
      if (r.seat(token) >= 0) socket.on("disconnect", r.connect(token));
      socket.on("view", (ack) => ack(r.view(token)));
    });
    await new Promise<void>((resolve) =>
      http.listen(0, "127.0.0.1", () => resolve()),
    );
    const address = http.address();
    if (!address || typeof address === "string") throw Error("address");
    const request = async (token: string) => {
      const c = client("http://127.0.0.1:" + address.port, {
        auth: { token },
        transports: ["websocket"],
        forceNew: true,
        reconnection: false,
      });
      try {
        return await c.timeout(3000).emitWithAck("view");
      } finally {
        c.disconnect();
      }
    };
    try {
      expect((await request(members[0].token)).privateZone.secret).toBe(
        "private-0",
      );
      expect((await request("visitor")).privateZone).toBeNull();
      expect((await request(members[1].token)).privateZone.secret).toBe(
        "private-1",
      );
      expect((await request(members[0].token)).me).toBe(0);
    } finally {
      await io.close();
    }
  });
});
