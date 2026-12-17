import { expect, test } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { io as connect } from "socket.io-client";
import { startThresholdPreview } from "../src/threshold-preview.ts";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import {
  createResponseLab,
  createThreshold,
  neutralFixture,
  selectedEditionRules,
  type Card,
} from "../../../packages/threshold/src/engine.ts";

const lab = createResponseLab();
type X = ReturnType<typeof lab.deal>;
type H = X["privateZones"][number];
type Detail = {
  out: Card[];
  pile: Card[];
  removed: number[];
  sidelined: Card[];
  pending: null | { type: string; order: number[]; waived: number };
  sealTrial?: number;
  interruptions?: unknown;
};
const data = (x: X) => x.internal as Detail;
const play = { op: "play", index: 0 };
const pass = { op: "pass" };
const block = { op: "block", index: 0 };
const seal = { op: "seal", index: 0 };
const info = (x: X) => lab.publicInfo!(x);
function game(hands: Card[][], top: Card[] = ["mix", "pressure", "hazard"]) {
  const x = lab.deal(hands.length);
  hands.forEach((cards, i) => {
    x.privateZones[i].cards = cards.slice();
  });
  data(x).pile = top.slice();
  return x;
}
function denied(x: X, seat: number, input: unknown = seal) {
  const before = structuredClone(x);
  expect(lab.canAct!(x, seat, input)).toBe(false);
  expect(() => lab.apply(x, seat, input)).toThrow();
  expect(x).toEqual(before);
}
function stock(x: X) {
  const d = data(x);
  return [
    ...x.privateZones.flatMap((h) => h.cards),
    ...d.pile,
    ...d.sidelined,
    ...d.out,
  ].sort();
}

test("internal lab only: stock is unchanged and no public start or move opts in", () => {
  const regular = selectedEditionRules();
  for (const n of [2, 3, 4, 5]) {
    expect(stock(lab.deal(n))).toEqual(
      stock(createThreshold({ ...neutralFixture, original: true }).deal(n)),
    );
    expect(lab.deal(n, { starter: n - 1 }).turn).toBe(n - 1);
    expect(() => lab.deal(n, { starter: n })).toThrow();
    expect(() => lab.deal(n, { starter: 1, edition: "relay" })).toThrow();
    expect(() => regular.deal(n, { edition: "fixture" })).toThrow();
    expect(() => regular.deal(n, { edition: "sealTrial" })).toThrow();
    expect(() => regular.deal(n, { edition: "relay", sealTrial: 1 })).toThrow();
    expect(() => lab.deal(n, { edition: "relay" })).toThrow();
  }
  for (const edition of ["relay", "journal", "original"]) {
    const x = regular.deal(3, { edition });
    x.privateZones[0].cards = ["pressure"];
    x.privateZones[1].cards = ["plain"];
    const y = regular.apply(x, 0, play);
    expect(() => regular.apply(y, 1, seal)).toThrow();
    denied(y, 1);
  }
});

test.each([2, 3, 4, 5])(
  "%i seats: last in queue may immediately close another action without gaining the turn",
  (n) => {
    const hands: Card[][] = Array.from({ length: n }, () => ["plain", "block"]);
    hands[0] = ["pressure", "plain"];
    const game0 = game(hands),
      x = lab.apply(game0, 0, play);
    const saved = structuredClone(x);
    expect(info(x)).toMatchObject({ prompt: "response", actionSeat: 1 });
    denied(x, 0);
    expect(lab.canAct!(x, n - 1, seal)).toBe(true);
    const y = lab.apply(x, n - 1, seal);
    expect(info(y)).toMatchObject({ prompt: null, credits: 1, actionSeat: 0 });
    expect(y.turn).toBe(0);
    expect(data(y).out).toEqual(["pressure", "plain"]);
    expect(y.privateZones[n - 1].cards).toEqual(["block"]);
    expect(stock(y)).toEqual(stock(game0));
    expect(x).toEqual(saved);
    for (let i = 0; i < n; i++) {
      denied(y, i);
      expect(() =>
        lab.apply(y, i, {
          op: "block",
          index: i === 0 ? 0 : y.privateZones[i].cards.indexOf("block"),
        }),
      ).toThrow();
    }
  },
);

test("the latest author is protected, not the first one; one ordinary reply and a seal reinstate the original effect once", () => {
  const x = game([
    ["pressure", "plain"],
    ["block", "plain"],
    ["block", "plain"],
  ]);
  const y = lab.apply(lab.apply(x, 0, play), 1, block);
  denied(y, 1);
  expect(info(y)).toMatchObject({ prompt: "response", actionSeat: 2 });
  const z = lab.apply(JSON.parse(JSON.stringify(y)), 0, seal);
  expect(info(z)).toMatchObject({ prompt: null, actionSeat: 1, credits: 2 });
  expect(data(z).out).toEqual(["pressure", "block", "plain"]);
  expect(stock(z)).toEqual(stock(x));
  expect(() => lab.apply(z, 2, block)).toThrow();
  expect(() => lab.apply(z, 1, block)).toThrow();
});

test("two ordinary replies plus a seal keep the original hidden effect canceled", () => {
  const x = game([
    ["scan", "plain"],
    ["block", "plain"],
    ["block", "plain"],
  ]);
  let y = lab.apply(x, 0, play);
  y = lab.apply(y, 2, block);
  y = lab.apply(y, 1, block);
  denied(y, 1);
  const z = lab.apply(y, 2, seal);
  expect(info(z)).toMatchObject({ prompt: null, actionSeat: 0 });
  expect(data(z).out).toEqual(["scan", "block", "block", "plain"]);
  expect(z.privateZones.every((h) => h.known.length === 0)).toBe(true);
  expect(stock(z)).toEqual(stock(x));
});

test("resolved arrangement opens only the original actor's private choice; its execution cannot be interrupted", () => {
  const x = game([["arrange", "plain"], ["block", "plain"], ["plain"]]);
  let y = lab.apply(lab.apply(x, 0, play), 1, block);
  y = lab.apply(y, 2, seal);
  expect(info(y)).toMatchObject({ prompt: "arrange", actionSeat: 0 });
  expect(y.privateZones[0].known).toEqual(data(y).pile);
  expect(y.privateZones.slice(1).every((h) => !h.known.length)).toBe(true);
  denied(y, 1);
  expect(JSON.stringify(info(y))).not.toMatch(/pile|known|sealTrial/);
});

test("no retrospective response to a finished action, forced danger, rescue or secret placement", () => {
  let x = game(
    [["scan", "recover"], ["plain"], ["plain"]],
    ["hazard", "mix", "scan"],
  );
  denied(x, 2);
  x = lab.apply(lab.apply(lab.apply(x, 0, play), 1, pass), 2, pass);
  expect(x.privateZones[0].known).toHaveLength(3);
  denied(x, 1);
  x = lab.apply(x, 0, { op: "draw" });
  expect(info(x)).toMatchObject({ prompt: "danger" });
  denied(x, 1);
  x = lab.apply(x, 0, { op: "protect", index: 0 });
  expect(info(x)).toMatchObject({ prompt: "recover" });
  denied(x, 2);
});

test("a partially passed chain remains open, but no right survives the final pass", () => {
  let x = game([["pressure"], ["plain"], ["plain"]]);
  x = lab.apply(lab.apply(x, 0, play), 1, pass);
  expect(info(x)).toMatchObject({ prompt: "response", actionSeat: 2 });
  expect(info(lab.apply(x, 1, seal))).toMatchObject({
    prompt: null,
    actionSeat: 0,
  });
  x = lab.apply(x, 2, pass);
  denied(x, 1);
  denied(x, 2);
});

test("bad input, unavailable tickets, invalid seats, finished or interrupted games and corrupted queues fail closed", () => {
  const x = lab.apply(
    game([["pressure", "plain"], ["plain", "block"], ["plain"]]),
    0,
    play,
  );
  for (const index of [NaN, Infinity, -1, 0.5, 1, 2, "0", null, false, [], {}])
    denied(x, 1, { op: "seal", index });
  for (const input of [
    { ...seal, target: 1 },
    { ...seal, seat: 2 },
    { ...seal, as: "block" },
    { ...seal, force: true },
    { op: "seal" },
  ])
    denied(x, 1, input);
  for (const seat of [-1, 3, NaN, 0.5]) denied(x, seat);
  for (const change of [
    (z: X) => {
      z.privateZones[1].blind = true;
    },
    (z: X) => {
      z.ranking = [0, 1, 2];
    },
    (z: X) => {
      data(z).interruptions = { seats: [1] };
    },
    (z: X) => {
      data(z).removed = [1];
    },
    (z: X) => {
      delete data(z).sealTrial;
    },
    (z: X) => {
      data(z).pending!.order = [1, 1];
    },
    (z: X) => {
      data(z).pending!.order = [1, 4];
    },
    (z: X) => {
      data(z).pending!.waived = 2;
    },
  ]) {
    const z = structuredClone(x);
    change(z);
    denied(z, 1);
  }
});

for (const party of [false, true])
  test(
    (party ? "party" : "ordinary") +
      ": persisted state, simultaneous replies, auth and fail-before-commit",
    () => {
      let saved: TableData<H>,
        fail = false;
      const make = (initial?: TableData<H>) =>
        new PrivateTable(
          "PSL2",
          party,
          { min: 2, max: 5 },
          lab,
          (snapshot) => {
            if (fail) throw new Error("disk busy");
            saved = snapshot;
          },
          initial,
        );
      let room = make();
      const tokens = [0, 1, 2].map((i) => room.claim("座" + i).token);
      const join = () => tokens.forEach((token) => room.connect(token));
      const act = (seat: number, input: unknown, v = room.version) =>
        room.dispatch(tokens[seat], v, { type: "ACT", input });
      join();
      room.dispatch(tokens[0], room.version, { type: "START" });
      saved!.privateZones[0].cards = ["scan", "plain"];
      saved!.privateZones[1].cards = ["plain", "block"];
      saved!.privateZones[2].cards = ["plain", "block"];
      room = make(saved!);
      join();
      act(0, play);
      const v = room.version;
      expect(() => act(0, seal)).toThrow();
      expect(() =>
        room.dispatch("", v, { type: "ACT", input: seal }),
      ).toThrow();
      const old = room;
      room = make(JSON.parse(JSON.stringify(saved!)));
      join();
      for (const token of [...tokens, undefined]) {
        const view = room.view(token);
        expect(view).toEqual(old.view(token));
        expect(JSON.stringify(view)).not.toMatch(
          /"(sealTrial|order|waived|token|internal|pile|privateZones)":/,
        );
        if (!token) expect(view.privateZone).toBeNull();
      }
      const before = structuredClone(saved!);
      fail = true;
      expect(() => act(2, seal)).toThrow("disk busy");
      expect(room.version).toBe(v);
      expect(saved!).toEqual(before);
      expect(room.view(tokens[2]).privateZone?.cards).toEqual([
        "plain",
        "block",
      ]);
      fail = false;
      act(2, seal);
      expect(() => act(2, seal, v)).toThrow();
      expect(() => act(1, { op: "block", index: 1 }, v)).toThrow();
      expect(() => act(1, { op: "block", index: 1 })).toThrow();
      expect(room.version).toBe(v + 1);
      expect(room.view().info).toMatchObject({ prompt: null, actionSeat: 0 });
      expect(room.view(tokens[0]).privateZone?.known).toEqual([]);
      expect(room.view(tokens[2]).privateZone?.cards).toEqual(["block"]);
      expect(data(saved!).out).toEqual(["scan", "plain"]);
    },
  );

test("latest author is public but seal eligibility is private and re-derived after each reply", () => {
  const start = game([
    ["scan", "plain"],
    ["block", "plain"],
    ["mix", "plain"],
  ]);
  const x = lab.apply(start, 0, play);
  const check = (r: X, expected: (number | undefined)[], latest?: number) => {
    const publicPart = lab.publicInfo!(r);
    expect(JSON.stringify(publicPart)).not.toMatch(
      /sealIndex|sealTrial|privateZones|token|waived|order/,
    );
    if (latest !== undefined)
      expect(publicPart).toMatchObject({ reply: { latest } });
    for (const [seat, v] of expected.entries())
      expect(lab.ownInfo!(r, seat).sealIndex).toBe(v);
    for (const h of r.privateZones) expect(h.sealIndex).toBeUndefined();
  };
  check(start, [undefined, undefined, undefined]);
  check(x, [undefined, 1, 1], 0);
  const y = lab.apply(x, 1, block);
  check(y, [0, undefined, 1], 1);
  check(lab.apply(y, 0, seal), [undefined, undefined, undefined]);
});

test.each([false, true])(
  "cross-loading a foreign trial is rejected without changing the existing file; source trial=%s",
  async (fromTrial) => {
    const dir = mkdtempSync(join(tmpdir(), "local-resp-boundary-"));
    try {
      expect(() =>
        startThresholdPreview(
          dir,
          {
            ticket: "plain",
            exhibits: [{ needs: [], items: [{ id: "A", effect: "badge" }] }],
          },
          "seal",
        ),
      ).toThrow();
      const code = "RXE4",
        path = join(dir, code + ".json");
      const table = new PrivateTable(
        code,
        false,
        { min: 2, max: 5 },
        fromTrial ? lab : selectedEditionRules(),
        (next) => {
          writeFileSync(path, JSON.stringify(next), { mode: 0o600 });
        },
      );
      const first = table.claim("甲"),
        other = table.claim("乙");
      table.connect(first.token);
      table.connect(other.token);
      table.dispatch(first.token, table.version, {
        type: "START",
        options: fromTrial
          ? { starter: 1 }
          : { edition: "journal", starter: 1 },
      });
      const saved = readFileSync(path, "utf8");
      for (const trial of [!fromTrial, fromTrial]) {
        const instance = startThresholdPreview(
          dir,
          undefined,
          trial ? "seal" : undefined,
        );
        await new Promise<void>((ok) =>
          instance.http.listen(0, "127.0.0.1", ok),
        );
        const address = instance.http.address();
        if (!address || typeof address === "string")
          throw Error("服务器未就绪");
        const base = "http://127.0.0.1:" + address.port;
        const client = connect(base, {
          forceNew: true,
          transports: ["websocket"],
          reconnection: false,
        });
        try {
          const html = await (await fetch(base + "/?trial=seal")).text();
          expect(html.includes('data-private-trial="seal"')).toBe(trial);
          const reply = await client
            .timeout(3000)
            .emitWithAck("threshold:join", { code, token: first.token });
          expect(reply.ok).toBe(trial === fromTrial);
          if (reply.ok) {
            expect(reply.snapshot.me).toBe(0);
            expect(reply.snapshot.turn).toBe(1);
            expect(reply.snapshot.info.edition).toBe(
              trial ? "fixture" : "journal",
            );
          } else expect(reply.snapshot).toBeUndefined();
        } finally {
          client.close();
          await instance.io.close();
        }
        expect(readFileSync(path, "utf8")).toBe(saved);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
