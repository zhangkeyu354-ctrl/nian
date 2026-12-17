// Four real clients, a spectator, and a late browser in two room types.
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
function position(file: string, direction: number) {
  const t: Save = JSON.parse(readFileSync(file, "utf8"));
  const d = t.internal;
  assert.equal(d.crossId, "zombie-barking");
  assert.equal(d.edition, "cross");
  assert.equal(t.turn, 0);
  const dead = direction === 1 ? 1 : 3;
  const keep = [
    ...d.stash,
    ...d.pile,
    ...t.privateZones.flatMap((h) => h.cards),
  ];
  const expected = [...keep].sort();
  const take = (c: Card) => {
    const i = keep.indexOf(c);
    assert(i >= 0, "missing card " + c);
    keep.splice(i, 1);
    return c;
  };
  d.removed = [dead];
  d.dead = { [dead]: take("hazard") };
  d.direction = direction;
  // This combined preset does not normally reverse. Direction -1 is an
  // explicitly synthetic regression fixture, not a hidden playable setting.
  const top: Card[] = [take("cat3"), take("dig"), take("hazard")];
  const shield = () => take("zombie");
  t.privateZones.forEach(
    (h, i) =>
      (h.cards =
        i === 0 ? [take("share3"), take("advance"), shield()] : [shield()]),
  );
  const filler = () => take(keep.find((c) => c !== "hazard" && c !== "tower")!);
  for (const h of t.privateZones)
    while (h.cards.length < 8) h.cards.push(filler());
  d.stash = Array.from({ length: 6 }, filler);
  d.pile = [...top, ...keep];
  assert.deepEqual(
    [
      ...d.stash,
      ...d.pile,
      ...Object.values(d.dead),
      ...t.privateZones.flatMap((h) => h.cards),
    ].sort(),
    expected,
  );
  writeFileSync(file, JSON.stringify(t), { mode: 0o600 });
  return t;
}
async function scenario(party: boolean, direction: number) {
  await inCrossRoom(
    party,
    "zombie-barking",
    String(direction),
    (file) => position(file, direction),
    async ({
      label,
      room,
      players,
      watch,
      fixture,
      base,
      code,
      parent,
      ready,
      errors,
    }) => {
      const [a, b, c, d] = players,
        pages = [...players, watch];
      const dead = direction === 1 ? 1 : 3;
      const secret = "炸弹猫、纸箱猫、深挖";
      await a.locator('[data-card="0"]').click();
      await a.click("#play");
      const pass = async () => {
        for (const p of [b, c, d]) await p.click("#pass");
      };
      await pass();
      await a.waitForSelector("#order");
      for (const p of [b, c, d])
        assert.equal(await p.textContent("#known"), "");
      assert.match((await a.textContent("#known"))!, /纸箱猫、深挖、炸弹猫/);
      await a.fill("#order", "3,1,2");
      await a.click("#arrange");
      await a.waitForSelector("#draw");
      const visible = async () =>
        Promise.all(
          players.map(async (p) =>
            (await p.textContent("#known"))!.includes(secret),
          ),
        );
      const dom = await visible();
      async function wire(i: number, turn: number) {
        const socket = connect(base, {
          transports: ["websocket"],
          forceNew: true,
          reconnection: false,
        });
        try {
          const send = (event: string, data: unknown) =>
            socket.timeout(5000).emitWithAck(event, data);
          if (i === -1) {
            const extra = await send("threshold:join", {
              code,
              name: "迟到访客",
            });
            assert.equal(extra.ok, false);
            const bogus = await send("threshold:join", {
              code,
              token: "unknown-seat",
            });
            assert.equal(bogus.ok, false);
            if (party && turn === 0) {
              const late = await send("party:join", {
                code: parent,
                name: "等候席",
              });
              assert(late.ok);
              assert.equal(late.enter, null);
              assert(
                !/["](privateZone|known|cards|order|pile)["]:/.test(
                  JSON.stringify(late.snapshot),
                ),
              );
            }
          }
          const result = await send("threshold:join", {
            code,
            token: fixture.seats[i]?.token,
          });
          assert(result.ok);
          const snap = result.snapshot;
          assert.equal(snap.me, i);
          assert.equal(snap.turn, turn);
          assert.equal(snap.info.actionSeat, turn);
          assert(
            !/["](privateZones|internal|pile|known|order|share|sharePolicy)["]:/.test(
              JSON.stringify(snap.info),
            ),
          );
          if (i === -1) {
            assert.equal(snap.privateZone, null);
            return false;
          }
          const order = snap.privateZone.known;
          if (order.length) assert.deepEqual(order, ["hazard", "cat3", "dig"]);
          return order.length > 0;
        } finally {
          socket.close();
        }
      }
      const users = [0, 1, 2, 3, -1];
      const seen = await Promise.all(users.map((i) => wire(i, 0)));
      console.log(
        JSON.stringify({ label, phase: "shared", seen, dom, turn: 0 }),
      );
      const check = users.map((i) => i === 0 || i === dead);
      assert.deepEqual(seen, check);
      assert.deepEqual(dom, check.slice(0, 4));
      for (const i of [dead, 2]) {
        await players[i].reload();
        await ready(players[i]);
        assert.match(
          (await players[i].locator("#table li").nth(i).textContent())!,
          /（你）/,
        );
        assert.equal(
          (await players[i].textContent("#known"))!.includes(secret),
          i === dead,
        );
      }
      await capture(players[dead], label + "-retired");
      await capture(c, label + "-waiting");
      await capture(watch, label + "-watch");
      await a.locator('[data-card="0"]').click();
      await a.click("#play");
      await pass();
      await c.waitForSelector("#draw");
      assert.equal(await players[dead].locator("#draw,#play,#pass").count(), 0);
      assert.deepEqual(await Promise.all(users.map((i) => wire(i, 2))), check);
      assert.deepEqual(await visible(), check.slice(0, 4));
      for (const p of pages)
        assert.equal((await p.textContent("#error"))?.trim(), "");
      assert.equal(
        await watch.locator(".cards,#known,#draw,#pass,#protect").count(),
        0,
      );
      assert.deepEqual(errors, []);
      console.log(
        JSON.stringify({
          room,
          direction,
          players: 4,
          restored: true,
          stockConserved: true,
          visible: check,
          retired: dead,
          turn: 2,
          status: "PASS",
          errors,
        }),
      );
    },
  );
}
try {
  for (const direction of [1, -1])
    for (const party of [false, true]) await scenario(party, direction);
} finally {
  await browser.close();
}
