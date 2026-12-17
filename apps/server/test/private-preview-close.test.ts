import { test, expect, vi } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { once } from "node:events";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PartyStore } from "../src/party.ts";
import { startThresholdPreview } from "../src/threshold-preview.ts";
import { selectedEditionRules } from "../../../packages/threshold/src/engine.ts";

test("a retired local party preview cannot settle stale data into its successor's directory", async () => {
  const root = mkdtempSync(join(tmpdir(), "isolated-series-"));
  const fresh = async () => {
    const server = startThresholdPreview(root);
    await new Promise<void>((r) => server.http.listen(0, "127.0.0.1", r));
    return server;
  };
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  try {
    const base = join(root, "party"),
      store = new PartyStore(base, new Map());
    const { room } = store.create("甲");
    const second = store.member("乙");
    second.seat = 1;
    room.members.push(second);
    const code = "JKR2",
      game = "threshold",
      file = join(base, room.code + ".json");
    const seats = room.members.map(({ name }, i) => ({
      name,
      id: "local" + i,
      token: "synthetic" + i,
    }));
    room.members.forEach(
      (m, i) =>
        (m.activeSeat = {
          game,
          code,
          playerId: seats[i].id,
          token: seats[i].token,
        }),
    );
    room.status = {
      type: "IN_GAME",
      code,
      game,
      seatMemberIds: room.members.map((m) => m.id),
    };
    store.save(room);
    const rules = selectedEditionRules();
    const start = rules.deal(2, { edition: "journal" });
    const cards = (start.internal as { pile: string[] }).pile;
    cards.unshift(cards.splice(cards.indexOf("hazard"), 1)[0]);
    const exposed = rules.apply(start, 0, { op: "draw" });
    const end = rules.apply(exposed, 0, { op: "forfeit" });
    expect(end.ranking).toEqual([1, 0]);
    writeFileSync(
      join(root, code + ".json"),
      JSON.stringify({
        ...end,
        version: 4,
        match: 1,
        firstWin: "offered",
        phase: "finished",
        code,
        party: true,
        seats,
        hostId: seats[0].id,
      }),
    );
    const first = await fresh();
    await first.io.close();
    // This change represents a new process taking ownership after shutdown.
    const newer = structuredClone(room);
    newer.status = { type: "LOBBY" };
    newer.members.forEach((m) => delete m.activeSeat);
    store.save(newer);
    const expected = readFileSync(file, "utf8");
    vi.advanceTimersByTime(5100);
    // A failure must never include the serialized synthetic credentials.
    expect(readFileSync(file, "utf8") === expected).toBe(true);
    // Positive control: the same pending fixture still settles on a live instance.
    store.save(room);
    const live = await fresh();
    try {
      vi.advanceTimersByTime(5100);
      const recovered = JSON.parse(readFileSync(file, "utf8"));
      expect(recovered.status.awards).toEqual({
        [room.members[1].id]: 2,
        [room.members[0].id]: 1,
      });
    } finally {
      await live.io.close();
    }
  } finally {
    vi.useRealTimers();
    rmSync(root, { recursive: true, force: true });
  }
});

test.each(["empty", "partial"])(
  "preview shutdown drains an unused %s browser connection before resolving",
  async (kind) => {
    const root = mkdtempSync(join(tmpdir(), "isolated-preconnect-"));
    const { http, io } = startThresholdPreview(root);
    await new Promise<void>((done) => http.listen(0, "127.0.0.1", done));
    const address = http.address();
    if (!address || typeof address === "string") throw Error("local fixture");
    const accepted = once(http, "connection");
    const browser = connect(address.port, "127.0.0.1");
    let closing: Promise<void> | undefined;
    let deadline: NodeJS.Timeout | undefined;
    try {
      const [[socket]] = await Promise.all([
        accepted,
        once(browser, "connect"),
      ]);
      if (kind === "partial") {
        const bytes = once(socket, "data");
        browser.write("GET / HTTP/1.1\r\nHost: localhost\r\n");
        await bytes;
      }
      let closed = false;
      http.once("close", () => {
        closed = true;
      });
      closing = io.close();
      const drained = await Promise.race([
        closing.then(() => true),
        new Promise<boolean>((done) => {
          deadline = setTimeout(() => done(false), 1000);
        }),
      ]);
      expect(drained).toBe(true);
      expect(closed).toBe(true);
      expect(http.listening).toBe(false);
    } finally {
      clearTimeout(deadline);
      browser.destroy();
      await (closing ?? io.close());
      rmSync(root, { recursive: true, force: true });
    }
  },
);
