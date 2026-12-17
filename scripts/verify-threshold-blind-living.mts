// Test only offline synthetic states of the loopback preview. No real saves,
// impersonation of real players, or changes to the production server.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import type { Card } from "../packages/threshold/src/engine.ts";
import {
  browser,
  capture,
  inCrossRoom,
  type Save,
} from "./threshold-cross-checks.mts";
type State = Save & {
  privateZones: { cards: Card[]; blind?: boolean }[];
  internal: {
    pending: {
      recipient?: number;
      seat?: number;
      cards?: Card[];
      watchers?: number[];
    } | null;
  };
};
const modes = [
  "turn",
  "idle",
  "quick",
  "impossible",
  "watch",
  "gift",
  "normal",
  "visible",
  "empty",
  "regular",
  "retired",
  "feed",
] as const;
type Mode = (typeof modes)[number];
function stock(t: State) {
  const d = t.internal;
  return [
    ...d.pile,
    ...d.out,
    ...Object.values(d.dead),
    ...t.privateZones.flatMap((h) => h.cards),
    ...(d.pending?.cards || []),
  ].sort();
}
function fixture(file: string, mode: Mode) {
  const t: State = JSON.parse(readFileSync(file, "utf8"));
  const d = t.internal;
  assert.equal(d.crossId, "zombie-streaking");
  const pool = [...d.pile, ...t.privateZones.flatMap((h) => h.cards)];
  const original = pool.slice().sort();
  const take = (k: Card) => {
    const at = pool.indexOf(k);
    assert(at >= 0, k);
    return pool.splice(at, 1)[0];
  };
  t.turn = mode === "turn" || mode === "feed" ? 0 : 1;
  const giving = ["gift", "normal", "visible", "empty"].includes(mode);
  const dead =
    mode === "retired" ? 0 : giving || mode === "feed" ? 3 : undefined;
  if (dead !== undefined) {
    d.removed = [dead];
    d.dead = { [dead]: take("hazard") };
  }
  const blind = mode !== "visible";
  d.out = blind ? [take("blind")] : [];
  const first =
    mode === "turn"
      ? "grave"
      : mode === "quick"
        ? "shuffleNow"
        : mode === "feed" || mode === "impossible"
          ? "feed"
          : mode === "watch"
            ? "clair"
            : "cat1";
  const pairs = ["gift", "normal", "visible", "regular", "retired"].includes(
    mode,
  );
  t.privateZones[0].blind = blind;
  t.privateZones[0].cards = pairs
    ? [
        take("hazard"),
        take("hold"),
        ...(mode === "normal" ? [take("cat1")] : []),
      ]
    : mode === "empty"
      ? []
      : [take(first), take("cat2")];
  for (const i of [1, 2, 3])
    t.privateZones[i].cards =
      giving && i === 2 ? [] : [take(i === 2 ? "cat2" : "cat3")];
  if (giving || mode === "retired") {
    d.out.push(take(giving ? "feed" : "grave"));
    d.pending = {
      type: "garbage",
      order: [0],
      index: 0,
      collected: [],
      recipient: giving ? 3 : undefined,
    };
  } else if (mode === "watch") {
    d.out.push(take("zombie"));
    d.pending = {
      type: "recover",
      seat: 1,
      watchers: [],
      cards: [take("hazard")],
    };
  } else if (mode === "regular") {
    d.out.push(take("request"));
    d.pending = { type: "give", from: 0, to: 1 } as typeof d.pending;
  }
  d.pile = pool;
  assert.deepEqual(stock(t), original);
  writeFileSync(file, JSON.stringify(t), { mode: 0o600 });
  return t;
}
async function run(party: boolean, mode: Mode) {
  await inCrossRoom(
    party,
    "zombie-streaking",
    "blind-live-" + mode,
    (file) => fixture(file, mode),
    async ({ players, watch, room, ready, file, label, fixture, errors }) => {
      const [a, b, c, d] = players;
      const snap = () => JSON.parse(readFileSync(file, "utf8")) as State;
      const hidden = async () => {
        assert.equal(
          await watch
            .locator(
              ".cards,#known,#blindAttempt,#blindTarget,#contribute,#skipReturn",
            )
            .count(),
          0,
        );
        if (mode !== "visible")
          assert.deepEqual(
            await a.locator("[data-card]").allTextContents(),
            snap().privateZones[0].cards.map(() => "暗牌"),
          );
        for (const p of [b, c, d])
          assert.equal(
            await p.locator("#blindAttempt,#blindTarget").count(),
            0,
          );
      };
      await a.reload();
      await ready(a);
      await hidden();
      await capture(a, label + "-before");
      if (mode === "empty") await a.click("#skipReturn");
      else {
        const i = mode === "normal" ? 2 : 0;
        await a.click('[data-card="' + i + '"]');
        if (mode === "turn" || mode === "feed") {
          if (mode === "feed") await a.selectOption("#blindTarget", "3");
          await a.click("#play");
        } else if (["idle", "quick", "watch", "impossible"].includes(mode)) {
          assert.equal(await a.locator("#blindTarget").count(), 0);
          await a.click("#blindAttempt");
        } else if (mode === "regular") await a.click("#give");
        else {
          await a.click("#contribute");
          if (mode === "visible") {
            await a.waitForFunction(() =>
              document
                .querySelector("#error")
                ?.textContent?.includes("不能把受拆除"),
            );
            assert.equal(snap().version, fixture.version);
            await a.reload();
            await ready(a);
            await a.click('[data-card="1"]');
            await a.click("#contribute");
          }
        }
      }
      await a.waitForFunction(
        (count) =>
          !!document.querySelector("#error")?.textContent?.trim() ||
          document.querySelectorAll("[data-card]").length !== count ||
          (!document.querySelector("#skipReturn") && count === 0),
        fixture.privateZones[0].cards.length,
      );
      const error = (await a.textContent("#error"))!.trim();
      assert.equal(
        error,
        "",
        mode + ": blind action must not return a card-specific reason",
      );
      const after = snap();
      assert.equal(after.version, fixture.version + 1);
      await a.reload();
      await ready(a);
      await hidden();
      assert.deepEqual(stock(after), stock(fixture));
      if (mode === "gift" || mode === "visible") {
        assert.deepEqual(after.privateZones[3].cards, ["cat3", "hold"]);
        assert.deepEqual(after.privateZones[0].cards, []);
        assert.deepEqual(after.internal.dead, { 0: "hazard", 3: "hazard" });
        assert.equal(after.internal.pending, null);
        await b.waitForSelector("#draw");
      } else if (mode === "normal") {
        assert.deepEqual(after.privateZones[0].cards, ["hazard", "hold"]);
        assert.deepEqual(after.privateZones[3].cards, ["cat3", "cat1"]);
      } else if (mode === "regular") {
        assert.deepEqual(after.privateZones[0].cards, ["hold"]);
        assert.deepEqual(after.internal.dead, { 1: "hazard" });
      } else if (mode === "retired") {
        assert.deepEqual(after.privateZones[0].cards, ["hold"]);
        assert.equal(
          after.internal.pile.length,
          fixture.internal.pile.length + 1,
        );
      } else if (mode === "empty") {
        assert.equal(after.internal.pending, null);
        assert.deepEqual(after.privateZones[3].cards, ["cat3"]);
        await b.waitForSelector("#draw");
      } else if (mode === "watch") {
        assert.deepEqual(after.internal.pending?.watchers, [0]);
        await b.selectOption("#depth", "1");
        await b.click("#insert");
        await a.waitForSelector("#watched");
        for (const p of [b, c, d, watch])
          assert.equal(await p.locator("#watched").count(), 0);
      } else if (mode === "quick" || mode === "feed") {
        for (const p of [b, c, d]) await p.click("#pass");
        if (mode === "feed") {
          await b.waitForSelector("#contribute");
          assert.equal(snap().internal.pending?.recipient, 3);
        } else await b.waitForSelector("#draw");
      } else {
        assert.equal(after.internal.pending, null);
        assert.deepEqual(after.privateZones[0].cards, ["cat2"]);
        assert.equal(
          after.internal.out.at(-1),
          fixture.privateZones[0].cards[0],
        );
      }
      await capture(a, label + "-after");
      assert.deepEqual(errors, []);
      console.log(
        JSON.stringify({
          room,
          mode,
          versionDelta: 1,
          conserved: true,
          restored: true,
          observersExcluded: true,
          status: "PASS",
          errors,
        }),
      );
    },
  );
}
try {
  for (const mode of modes)
    for (const party of [false, true]) await run(party, mode);
} finally {
  await browser.close();
}
