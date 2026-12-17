// Only the local preview. Each run starts with a real deal. The offline
// synthetic save redistributes the same multiset; no server hooks or RNG seed.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import type { Card } from "../packages/threshold/src/engine.ts";
import {
  browser,
  capture,
  inCrossRoom,
  type Save,
} from "./threshold-cross-checks.mts";
type Fixture = Save & {
  privateZones: { cards: Card[]; blind?: boolean }[];
  internal: { pending: { seat?: number; cards?: Card[] } | null };
};
function stock(t: Fixture) {
  const d = t.internal;
  return [
    ...d.pile,
    ...d.out,
    ...Object.values(d.dead),
    ...t.privateZones.flatMap((h) => h.cards),
    ...(d.pending?.cards || []),
  ].sort();
}
async function run(
  party: boolean,
  blind: boolean,
  spare: boolean,
  keep: boolean,
) {
  let total: Card[] = [];
  function arrange(file: string) {
    const t: Fixture = JSON.parse(readFileSync(file, "utf8"));
    const d = t.internal;
    assert.equal(d.crossId, "zombie-streaking");
    assert.equal(d.pending, null);
    const pool = [...d.pile, ...t.privateZones.flatMap((h) => h.cards)];
    total = pool.slice().sort();
    const take = (k: Card) => {
      const n = pool.indexOf(k);
      assert(n >= 0, "fixture missing " + k);
      return pool.splice(n, 1)[0];
    };
    d.removed = [0];
    d.dead = { 0: take("hazard") };
    t.turn = 1;
    d.out = [take("grave"), ...(blind ? [take("blind")] : [])];
    t.privateZones[0].cards = [
      take("hazard"),
      take("cat1"),
      ...(spare ? [take("zombie")] : []),
      ...(keep ? [take("hold")] : []),
    ];
    t.privateZones[0].blind = blind;
    t.privateZones[1].cards = [take("zombie")];
    t.privateZones[2].cards = [take("cat2")];
    t.privateZones[3].cards = [take("cat3")];
    d.pile = [take("hazard"), ...pool];
    assert.deepEqual(stock(t), total);
    writeFileSync(file, JSON.stringify(t), { mode: 0o600 });
    return t;
  }
  await inCrossRoom(
    party,
    "zombie-streaking",
    ["return", +blind, +spare, +keep].join("-"),
    arrange,
    async ({ players, watch, file, room, label, ready, fixture, errors }) => {
      const [a, b, c, d] = players;
      const snap = (): Fixture => JSON.parse(readFileSync(file, "utf8"));
      const expected = fixture.privateZones[0].cards.filter(
        (k) => keep || k !== "hazard",
      );
      const check = async (remaining: number) => {
        const t = snap();
        assert.equal(t.version, fixture.version + 5 - remaining);
        assert.deepEqual(
          t.internal.dead,
          keep ? {} : { 0: "hazard" },
          "status before both secret returns",
        );
        assert.deepEqual(t.internal.removed, keep ? [] : [0]);
        assert.deepEqual(t.privateZones[0].cards, expected);
        assert.deepEqual(stock(t), total);
        if (remaining) {
          assert.equal(t.internal.pending?.type, "recover");
          assert.equal(t.internal.pending?.seat, 1);
          assert.deepEqual(
            t.internal.pending?.cards,
            Array(remaining).fill("hazard"),
          );
        } else assert.equal(t.internal.pending, null);
        for (const p of [a, b, c, d, watch]) {
          await p.waitForFunction(
            ({ removed, size }) => {
              const line =
                document.querySelector("#table li")?.textContent || "";
              return (
                line.includes(size + " 张") && line.includes("出局") === removed
              );
            },
            { removed: !keep, size: expected.length },
          );
          assert.equal(await p.locator("#protect,#revive,#watched").count(), 0);
          if (p !== b)
            assert.equal(await p.locator("#depth,#insert").count(), 0);
        }
        if (blind)
          assert.deepEqual(
            await a.locator("[data-card]").allTextContents(),
            expected.map(() => "暗牌"),
          );
        assert.equal(
          await watch.locator(".cards,#known,#blindAttempt,#draw").count(),
          0,
        );
      };
      await b.click("#draw");
      await b.click("#protect");
      await b.selectOption("#reviveTarget", "0");
      await b.click("#revive");
      await b.waitForSelector("#insert");
      await check(2);
      await capture(a, label + "-status");
      await b.selectOption("#depth", "1");
      await b.click("#insert");
      await b.waitForFunction(() =>
        document
          .querySelector("#table")
          ?.textContent?.includes("还需暗放回一张"),
      );
      await a.reload();
      await ready(a);
      await b.reload();
      await ready(b);
      await Promise.all([...players, watch].map(ready));
      assert.match(
        (await a.locator("#table li").nth(0).textContent())!,
        /（你）/,
      );
      assert.match(
        (await b.locator("#table li").nth(1).textContent())!,
        /（你）/,
      );
      await check(1);
      await b.selectOption("#depth", "2");
      await b.click("#insert");
      await c.waitForSelector("#draw");
      await check(0);
      assert.equal(snap().turn, 2);
      assert.deepEqual(snap().internal.pile.slice(1, 3), ["hazard", "hazard"]);
      await capture(c, label + "-next");
      assert.deepEqual(errors, []);
      console.log(
        JSON.stringify({
          room,
          blind,
          spare,
          keep,
          reEliminated: !keep,
          resumed: 2,
          returned: 2,
          conserved: true,
          turn: 2,
          status: "PASS",
          errors,
        }),
      );
    },
  );
}
try {
  for (const party of [false, true])
    for (const blind of [false, true])
      for (const spare of [true, false])
        for (const keep of [false, true]) await run(party, blind, spare, keep);
} finally {
  await browser.close();
}
