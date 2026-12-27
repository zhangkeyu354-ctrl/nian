import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  advance,
  actors,
  problem,
  setup,
  viewFor,
  type State,
} from "../packages/not-a-hat/src/engine.ts";
import { bot, observe, type Memory } from "../packages/not-a-hat/src/bot.ts";
import { cards } from "../packages/not-a-hat/src/data.ts";
import { judge, majority, norm } from "../packages/not-a-hat/src/judge.ts";
import {
  DEFAULT,
  choices,
  type Settings,
} from "../packages/not-a-hat/src/protocol.ts";
for (const deck of ["base", "pop", "incognito"]) {
  const rows = JSON.parse(
    readFileSync("docs/mz/资料包/data/" + deck + ".json", "utf8"),
  ).cards;
  const actual = cards.filter((c) => c.edition === deck);
  assert.equal(actual.length, 110);
  actual.forEach((c, i) => {
    assert.equal(c.direction, rows[i].direction);
    assert.equal(c.color, rows[i].back_color);
    assert(!c.name || c.aliases.length >= 3);
  });
}
assert.equal(new Set(cards.map((c) => c.file)).size, 330);
assert.equal(norm("一把 鋼筆！"), "钢笔");
assert.equal(judge(0, "一把牙刷", [], [], "fixed", false, false), true);
assert.equal(judge(0, "牙膏", [], [], "fixed", false, false), false);
assert.equal(judge(0, "牙刷", [], [], "fixed", true, false), null);
assert.equal(judge(0, "牙刷", [], [], "fixed", false, true), false);
assert.equal(
  judge(220, "甲", ["甲"], ["甲"], "mustRename", false, false),
  false,
);
assert.equal(
  judge(220, "乙", ["甲"], ["甲", "乙"], "fixed", false, false),
  false,
);
assert.equal(
  judge(220, "乙", ["甲"], ["甲", "乙"], "optionalRename", false, false),
  null,
);
// 只和这一局牌库里的牌比：基础版里没有磁带，得由人判断；混合版里有，就是说错了
assert.equal(judge(0, "磁带", [], [], "fixed", false, false), null);
assert.equal(judge(0, "磁带", [], [], "fixed", false, false, "mixed"), false);
assert.equal(majority([-1, 1]), true);
assert.equal(majority([]), true);
let runs = 0,
  invalid = 0,
  steps = 0,
  seed = 22,
  counter = 0;
const rand = () => (seed = Math.imul(seed, 48271) >>> 0) / 4294967296;
const id = () => String(++counter);
function play(r: Settings, n: number, audit: boolean) {
  let s = setup(r, n, ++seed, id),
    m: Memory = [];
  const count = s.shop.length + n * s.rules.holding;
  for (let j = 0; j < 15000; j++) {
    steps++;
    const v = viewFor(s);
    if (audit) {
      const all = [
        ...s.shop,
        ...s.hands.flat(),
        ...s.pen.flat(),
        ...(s.fly ? [s.fly] : []),
      ];
      assert.equal(new Set(all.map((x) => x.card)).size, count);
      assert.equal(all.length, count);
      for (const x of [...v.hands.flat(), ...v.pen.flat(), v.top, v.fly])
        if (x) {
          assert.deepEqual(
            Object.keys(x),
            x.file
              ? ["id", "file", "name"]
              : ["id", "edition", "direction", "color"],
          );
        }
      const json = JSON.stringify(v);
      for (const c of [...s.shop.slice(0, -1), ...all.filter((x) => !x.up)])
        assert(!json.includes(cards[c.card].file));
    }
    if (s.over) {
      runs++;
      return;
    }
    m = observe(m, v, rand);
    const seat = actors(s)[0];
    const prior = s.fly;
    s = advance(
      s,
      seat ?? -1,
      seat === undefined ? null : bot(v, seat, m[seat], rand, s.used),
      id,
    );
    if (prior?.up && s.fly && !s.fly.up) assert.notEqual(s.fly.id, prior.id);
  }
  throw Error("未结束 " + JSON.stringify(r));
}
for (const edition of choices.edition)
  for (const n of [2, 3, 4, 5, 6, 7, 8])
    for (const holding of choices.holding) {
      if (n === 2 && holding !== 2) continue;
      for (const color of choices.color)
        for (const any of choices.any)
          for (const nameMode of choices.nameMode) {
            if (
              edition === "incognito"
                ? !any
                : nameMode !== "fixed" || (edition === "base" && any)
            )
              continue;
            for (const series of choices.series)
              for (const speech of choices.speech)
                for (const limit of choices.limit) {
                  const r = {
                    ...DEFAULT,
                    edition,
                    holding,
                    color,
                    any,
                    nameMode,
                    series,
                    speech,
                    limit,
                  };
                  if (problem(r, n)) {
                    invalid++;
                    continue;
                  }
                  for (let j = 0; j < Number(process.argv[2] ?? 100); j++)
                    play(r, n, j === 0 && !series && !speech && limit);
                }
          }
    }
console.log({ runs, invalid, steps });
