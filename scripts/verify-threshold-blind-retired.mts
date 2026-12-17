// Synthetic isolated rooms. Validate both the wire projection and the controls;
// no client receives a card-specific hint before committing a blind attempt.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { io as connect } from "socket.io-client";
import type { Card } from "../packages/threshold/src/engine.ts";
import {
  browser,
  capture,
  inCrossRoom,
  type Save,
} from "./threshold-cross-checks.mts";
type Context = "play" | "watch";
type Fixture = Save & {
  privateZones: { cards: Card[]; blind?: boolean }[];
  internal: {
    pending: {
      type: string;
      seat?: number;
      watchers?: number[];
      cards?: Card[];
    } | null;
  };
};
function position(file: string, op: Context, first: Card) {
  const t: Fixture = JSON.parse(readFileSync(file, "utf8"));
  const d = t.internal;
  assert.equal(d.crossId, "zombie-streaking");
  const pool = [...d.pile, ...t.privateZones.flatMap((h) => h.cards)];
  const total = pool.slice().sort();
  const take = (k: Card) => {
    const i = pool.indexOf(k);
    assert(i >= 0, "missing " + k);
    return pool.splice(i, 1)[0];
  };
  d.out = [take("blind")];
  d.removed = [1];
  d.dead = { 1: take("hazard") };
  for (let i = 0; i < 4; i++)
    t.privateZones[i].cards =
      i === 1 ? [take(first), take("cat3")] : [take("cat2")];
  t.privateZones[1].blind = true;
  if (op === "watch")
    d.pending = {
      type: "recover",
      seat: 0,
      watchers: [],
      cards: [take("hazard")],
    };
  d.pile = pool;
  assert.deepEqual(
    [
      ...d.pile,
      ...d.out,
      ...Object.values(d.dead),
      ...(d.pending?.cards || []),
      ...t.privateZones.flatMap((h) => h.cards),
    ].sort(),
    total,
  );
  writeFileSync(file, JSON.stringify(t), { mode: 0o600 });
  return t;
}
async function run(party: boolean, op: Context, valid: boolean) {
  const first = valid ? (op === "play" ? "shuffleNow" : "clair") : "cat1";
  await inCrossRoom(
    party,
    "zombie-streaking",
    op + "-" + String(valid),
    (file) => position(file, op, first),
    async ({
      players,
      watch,
      code,
      fixture,
      base,
      file,
      room,
      label,
      ready,
      errors,
    }) => {
      const [a, b, c, d] = players;
      const snapshot = () => JSON.parse(readFileSync(file, "utf8")) as Fixture;
      const faceDown = async (n: number) => {
        assert.deepEqual(
          await b.locator("[data-card]").allTextContents(),
          Array(n).fill("暗牌"),
        );
        assert.equal(
          await b.locator("#shuffleNow,#feedNow,#watch,#draw,#play").count(),
          0,
        );
        assert.equal(
          await watch
            .locator("#blindAttempt,.cards,#known,#watch,#draw")
            .count(),
          0,
        );
        for (const p of [a, c, d])
          assert.equal(await p.locator("#blindAttempt").count(), 0);
      };
      await faceDown(2);
      await b.reload();
      await ready(b);
      await faceDown(2);
      const socket = connect(base, {
        forceNew: true,
        reconnection: false,
        transports: ["websocket"],
      });
      const send = (ev: string, payload: unknown) =>
        socket.timeout(5000).emitWithAck(ev, payload);
      let denied = 0;
      const join = async () => {
        const r = await send("threshold:join", {
          code,
          token: fixture.seats[1].token,
        });
        assert.equal(r.ok, true);
        return r.snapshot;
      };
      try {
        const v = await join();
        assert.equal(v.me, 1);
        assert.deepEqual(v.privateZone.cards, ["hidden", "hidden"]);
        assert(
          !/["](blindWindow|privateZones|watchers|observedDepths|pile|cards|token)["]:/.test(
            JSON.stringify(v.info),
          ),
        );
        const wrong = { op: op === "play" ? "watch" : "play" };
        const attempts = [
          { ...wrong, index: 0 },
          { ...wrong, index: 1 },
          { op, index: -1 },
          { op, index: 2 },
          { op, index: 0, target: 3 },
          { op, index: 1, target: 3 },
        ];
        const messages = [];
        for (const input of attempts) {
          const r = await send("threshold:act", {
            version: v.version,
            command: { type: "ACT", input },
          });
          assert.equal(r.ok, false);
          messages.push(r.error);
          denied++;
        }
        assert.deepEqual([...new Set(messages)], ["回合或操作无效"]);
        const current = await join();
        assert.equal(current.version, v.version);
        assert.deepEqual(current.privateZone, v.privateZone);
        assert.equal(v.privateZone.blindWindow, op);
      } finally {
        socket.close();
      }
      await b.waitForSelector("#blindAttempt");
      assert(await b.locator("#blindAttempt").isDisabled());
      await b.click('[data-card="0"]');
      assert(!(await b.locator("#blindAttempt").isDisabled()));
      await capture(b, label + "-before");
      await b.click("#blindAttempt");
      await b.waitForFunction(
        () => document.querySelectorAll("[data-card]").length === 1,
      );
      await b.reload();
      await ready(b);
      await faceDown(1);
      assert.equal(snapshot().version, fixture.version + 1);
      assert.equal(snapshot().turn, 0);
      assert.equal(snapshot().internal.out.at(-1), first);
      if (op === "play" && valid)
        for (const p of [c, d, a]) await p.click("#pass");
      if (op === "watch") {
        assert.equal(await b.locator("#blindAttempt").count(), valid ? 0 : 1);
        await a.selectOption("#depth", "2");
        await a.click("#insert");
        await c.waitForSelector("#draw");
        await b.reload();
        await ready(b);
        await faceDown(1);
        assert.equal(await b.locator("#watched").count(), valid ? 1 : 0);
        if (valid) assert.match((await b.textContent("#watched"))!, /2$/);
        for (const p of [a, c, d, watch])
          assert.equal(await p.locator("#watched").count(), 0);
      } else await a.waitForSelector("#draw");
      const result = snapshot();
      assert.equal(result.turn, op === "watch" ? 2 : 0);
      assert.equal(result.internal.pending, null);
      assert.equal(result.privateZones[1].blind, true);
      assert.deepEqual(result.privateZones[1].cards, ["cat3"]);
      await capture(b, label + "-after");
      assert.deepEqual(errors, []);
      console.log(
        JSON.stringify({
          room,
          op,
          valid,
          denied,
          spent: 1,
          remainingHidden: 1,
          restored: true,
          turn: result.turn,
          status: "PASS",
          errors,
        }),
      );
    },
  );
}
try {
  for (const op of ["play", "watch"] as const)
    for (const valid of [true, false])
      for (const party of [false, true]) await run(party, op, valid);
} finally {
  await browser.close();
}
