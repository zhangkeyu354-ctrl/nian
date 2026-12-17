// Restore isolated rooms, preserving the cards in the supplied local profile.
// The off-pile privilege is not an ordinary draw and does not enter that stock.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import type { Card } from "../packages/threshold/src/engine.ts";
import {
  browser,
  capture,
  inCrossRoom,
  type Save,
} from "./threshold-cross-checks.mts";

type Action = "garbage" | "potluck";
const paths = ["last", "empty", "held", "old", "mimic"] as const;
type Mode = (typeof paths)[number];
function fixtureAt(file: string, action: Action, mode: Mode) {
  const fixture: Save = JSON.parse(readFileSync(file, "utf8"));
  const d = fixture.internal;
  const supply = [
    ...d.pile,
    ...(d.stash || []),
    ...fixture.privateZones.flatMap((h) => h.cards),
  ];
  const total = supply.slice().sort();
  const take = (c: Card) => {
    const i = supply.indexOf(c);
    assert(i >= 0, c);
    return supply.splice(i, 1)[0];
  };
  d.out = [take("armageddon")];
  const h: Card[][] = [[], [], [], []];
  if (mode === "old") {
    d.out.push(take(action));
    d.pending = {
      type: "garbage",
      order: [0, 1],
      index: 1,
      potluck: action === "potluck",
      collected: action === "garbage" ? [take("cat1")] : [],
    };
  } else if (mode === "mimic") h[0] = ["god", take("cat1")];
  else h[0] = [take(action)];
  if (mode !== "mimic") h[1] = ["god"];
  if (mode === "held") h[1].push(take("cat2"));
  if (mode === "last" || mode === "mimic") h[3] = [take("cat2")];
  fixture.privateZones.forEach((zone, i) => (zone.cards = h[i]));
  const prefix = mode === "old" && action === "potluck" ? [take("cat1")] : [];
  if (d.stash)
    d.stash = Array.from({ length: d.stash.length }, () =>
      take(supply.find((c) => !["hazard", "tower"].includes(c))!),
    );
  d.pile = [...prefix, ...supply];
  const count = (t: Save) =>
    [
      ...t.internal.out,
      ...(t.internal.stash || []),
      ...t.internal.pile,
      ...(t.internal.pending?.collected || []),
      ...t.privateZones.flatMap((z) => z.cards.filter((c) => c !== "god")),
    ].sort();
  assert.deepEqual(count(fixture), total);
  writeFileSync(file, JSON.stringify(fixture), { mode: 0o600 });
  return fixture;
}

async function run(party: boolean, action: Action, mode: Mode) {
  const id = action === "potluck" ? "good-barking" : "good-streaking";
  await inCrossRoom(
    party,
    id,
    action + "-" + mode,
    (file) => fixtureAt(file, action, mode),
    async ({ label, room, players, watch, ready, file, fixture, errors }) => {
      const [a, b, c, d] = players;
      const read = () => JSON.parse(readFileSync(file, "utf8")) as Save;
      const isReady = async () =>
        a.waitForFunction(
          () =>
            !!document.querySelector("#draw") ||
            !!document.querySelector("#error")?.textContent?.trim(),
        );
      if (mode !== "old") {
        await a.click('[data-card="0"]');
        if (mode === "mimic") {
          const values = await a
            .locator("#asCard option")
            .evaluateAll((els) =>
              els.map((o) => (o as HTMLOptionElement).value),
            );
          assert(values.includes(action));
          for (const k of [
            "god",
            "devil",
            "hazard",
            "hold",
            "bark",
            "tower",
            "block",
            "implodeUp",
            "implodeDown",
            action === "potluck" ? "garbage" : "potluck",
          ])
            assert(!values.includes(k));
          await a.selectOption("#asCard", action);
          await capture(a, label + "-choices");
        }
        await a.click("#play");
        for (const p of [b, c, d]) {
          await p.click("#pass");
          await p.waitForSelector("#pass", { state: "detached" });
        }
      } else {
        await b.reload();
        await ready(b);
        assert.equal(await b.locator("#contribute").count(), 0);
        await b.waitForSelector("#skipReturn");
        await capture(b, label + "-resume");
        await b.click("#skipReturn");
      }
      const contribute = async (i: number, j: number) => {
        const p = players[i];
        await p.waitForSelector("#contribute");
        assert(await p.locator("#contribute").isDisabled());
        if (mode === "held") {
          await p.click('[data-card="0"]');
          assert(await p.locator("#contribute").isDisabled());
          await capture(p, label + "-protected");
          await p.click('[data-card="0"]');
        }
        await p.click('[data-card="' + j + '"]');
        await p.click("#contribute");
        await p.waitForSelector("#contribute", { state: "detached" });
      };
      if (mode === "last") {
        console.log(
          JSON.stringify({
            label,
            preflight: read().internal.pending?.order ?? [],
          }),
        );
        assert.deepEqual(read().internal.pending?.order, [3]);
        assert.equal(await b.locator("#contribute,#skipReturn").count(), 0);
        await d.reload();
        await ready(d);
        await contribute(3, 0);
      }
      if (mode === "held") await contribute(1, 1);
      if (mode === "mimic") {
        await contribute(0, 0);
        await contribute(3, 0);
      }
      await isReady();
      await a.waitForSelector("#draw");
      const result = read();
      assert.equal(result.turn, 0);
      assert.equal(result.internal.pending, null);
      const extra =
        mode === "mimic"
          ? 2
          : mode === "empty" || (mode === "old" && action === "potluck")
            ? 0
            : 1;
      assert.equal(
        result.internal.pile.length,
        fixture.internal.pile.length + extra,
      );
      assert(
        ![
          ...result.internal.pile,
          ...result.internal.out,
          ...(result.internal.stash || []),
        ].includes("god"),
      );
      if (mode !== "mimic")
        assert.deepEqual(result.privateZones[1].cards, ["god"]);
      else assert(!result.privateZones.some((h) => h.cards.includes("god")));
      if (mode === "empty")
        assert.deepEqual(result.internal.pile, fixture.internal.pile);
      if (mode === "old") assert(result.internal.pile.includes("cat1"));
      if (action === "potluck" && extra)
        assert.equal(result.internal.pile[0], "cat2");
      assert.equal(
        await watch
          .locator(".cards,#draw,#skipReturn,#contribute,#asCard")
          .count(),
        0,
      );
      for (const p of players)
        assert.equal(await p.locator("#contribute,#skipReturn").count(), 0);
      await capture(a, label + "-completed");
      assert.deepEqual(errors, []);
      console.log(
        JSON.stringify({
          room,
          id,
          action,
          mode,
          delta: extra,
          turn: 0,
          status: "PASS",
          errors,
        }),
      );
    },
  );
}
try {
  for (const mode of paths)
    for (const action of ["garbage", "potluck"] as const)
      for (const party of [false, true]) await run(party, action, mode);
} finally {
  await browser.close();
}
