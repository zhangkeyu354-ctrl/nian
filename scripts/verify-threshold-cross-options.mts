// Exercise the existing private option list through the two local entry points.
// The supplementary off-pile privilege is never counted in the draw stock.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import type { Card } from "../packages/threshold/src/engine.ts";
import {
  browser,
  capture,
  inCrossRoom,
  type Save,
} from "./threshold-cross-checks.mts";
const actions = ["reverse", "arrange", "bottom"] as const;
const profile = "good-imploding";
function stock(s: Save) {
  return [
    ...s.internal.pile,
    ...s.internal.out,
    ...s.privateZones.flatMap((z) => z.cards.filter((k) => k !== "god")),
  ].sort();
}
function arrange(file: string) {
  const s: Save = JSON.parse(readFileSync(file, "utf8"));
  const d = s.internal;
  assert.equal(d.crossId, profile);
  const pool = [...d.pile, ...s.privateZones.flatMap((h) => h.cards)];
  const original = pool.slice().sort();
  const take = (k: Card) => {
    const index = pool.indexOf(k);
    assert(index >= 0, "missing " + k);
    return pool.splice(index, 1)[0];
  };
  d.out = [take("armageddon")];
  s.privateZones[0].cards = ["god", take("cat1")];
  s.privateZones[1].cards = [take("block")];
  s.privateZones[2].cards = [take("cat3")];
  s.privateZones[3].cards = [take("cat4")];
  const end = take("cat4");
  d.pile = [take("cat1"), take("cat3"), take("cat2"), ...pool, end];
  assert.deepEqual(stock(s), original);
  writeFileSync(file, JSON.stringify(s), { mode: 0o600 });
  return s;
}
async function run(
  party: boolean,
  action: (typeof actions)[number],
  blocked: boolean,
) {
  await inCrossRoom(
    party,
    profile,
    "choices-" + action + "-" + (blocked ? "blocked" : "apply"),
    arrange,
    async ({ room, label, fixture, players, watch, errors, file, ready }) => {
      const [a, b, c, d] = players;
      const read = () => JSON.parse(readFileSync(file, "utf8")) as Save;
      const privateOnly = async () => {
        for (const other of [b, c, d, watch])
          assert.equal(
            await other.locator("#asCard,#order,#arrange").count(),
            0,
          );
        for (const other of [b, c, d])
          assert.equal(await other.textContent("#known"), "");
        assert.equal(await watch.locator("#known,.cards").count(), 0);
      };
      const options = async () => {
        await a.click('[data-card="0"]');
        await a.waitForSelector("#asCard");
        const list = await a
          .locator("#asCard option")
          .evaluateAll((nodes) =>
            nodes.map((n) => (n as HTMLOptionElement).value),
          );
        for (const k of actions)
          assert(list.includes(k), "missing choice " + k);
        for (const k of [
          "god",
          "devil",
          "implodeUp",
          "implodeDown",
          "block",
          "hazard",
          "bark",
          "tower",
          "hold",
          "potluck",
          "garbage",
          "now3",
        ])
          assert(!list.includes(k));
        assert.equal(new Set(list).size, list.length);
        await privateOnly();
        return list;
      };
      const before = await options();
      await a.reload();
      await ready(a);
      assert.deepEqual(await options(), before);
      await a.selectOption("#asCard", action);
      await capture(a, label + "-owner");
      await a.click("#play");
      await b.waitForSelector("#pass");
      // The response prompt in the second browser is not an acknowledgement
      // in the first. Wait for the owner's hand count to update as well.
      await a.waitForFunction(
        () =>
          document.querySelectorAll("[data-card]").length === 1 &&
          !document.querySelector("#draw"),
      );
      assert.equal(await a.locator("#asCard").count(), 0);
      if (blocked) {
        await b.click('[data-card="0"]');
        await b.click("#block");
      }
      for (const p of blocked ? [c, d, a] : [b, c, d]) {
        await p.click("#pass");
        await p.waitForSelector("#pass", { state: "detached" });
      }
      if (action === "arrange" && !blocked) {
        await a.waitForSelector("#arrange");
        await privateOnly();
        const known = await a.textContent("#known");
        assert.match(known!, /仅你可见牌顶/);
        await a.reload();
        await ready(a);
        await a.waitForSelector("#arrange");
        assert.equal(await a.textContent("#known"), known);
        await privateOnly();
        await capture(a, label + "-sort");
        await a.fill("#order", "3,2,1");
        await a.click("#arrange");
      }
      const next = blocked
        ? 0
        : action === "bottom"
          ? 1
          : action === "reverse"
            ? 3
            : 0;
      await players[next].waitForSelector("#draw");
      await privateOnly();
      for (const p of players)
        assert.equal(await p.locator("#asCard").count(), 0);
      const t = read();
      assert.equal(t.turn, next);
      assert.equal(t.internal.pending, null);
      assert.deepEqual(stock(t), stock(fixture));
      assert(!t.privateZones.some((z) => z.cards.includes("god")));
      assert.deepEqual(
        t.internal.out,
        blocked ? ["armageddon", "block"] : ["armageddon"],
      );
      assert.deepEqual(
        t.privateZones[0].cards,
        !blocked && action === "bottom" ? ["cat1", "cat4"] : ["cat1"],
      );
      assert.deepEqual(
        t.internal.pile.slice(0, 3),
        !blocked && action === "arrange"
          ? ["cat2", "cat3", "cat1"]
          : ["cat1", "cat3", "cat2"],
      );
      assert.equal(
        t.internal.direction,
        !blocked && action === "reverse" ? -1 : 1,
      );
      await capture(players[next], label + "-end");
      assert.deepEqual(errors, []);
      console.log(
        JSON.stringify({
          room,
          profile,
          action,
          blocked,
          shown: before.length,
          restored: true,
          privateOnly: true,
          conserved: true,
          turn: next,
          status: "PASS",
          errors,
        }),
      );
    },
  );
}
try {
  for (const action of actions)
    for (const blocked of [false, true])
      for (const party of [false, true]) await run(party, action, blocked);
} finally {
  await browser.close();
}
