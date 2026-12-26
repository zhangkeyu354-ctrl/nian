import assert from "node:assert/strict";
import {
  start,
  moves,
  play,
  next,
  score,
} from "../apps/web/public/clever/engine.js";
let s = start(0, 1);
s.dice = [2, 3, 6, 3, 2, 5];
let m = moves(s).find((x) => x.d === 1);
assert.equal(m.v, 8);
play(s, m);
assert.deepEqual(s.tray, [0, 4]);
for (let id = 0; id < 9; id++)
  for (let n = 1; n <= 4; n++) {
    let g = start(id, n);
    for (let i = 0; i < 600 && g.phase !== "end"; i++) {
      let list = moves(g);
      if (list.length && (g.phase !== "extra" || g.people[g.who].q.length))
        play(g, list[Math.floor(Math.random() * list.length)]);
      else next(g);
      assert.ok(Number.isFinite(score(g).total));
    }
    assert.equal(g.phase, "end", id + " " + n);
  }
// Hand-off fixtures P01, P06, P09–P12 and scoring boundaries across editions.
s = start(0, 2);
s.dice = [4, 4, 6, 1, 3, 2];
let pair = moves(s).filter((m) => m.d === 0);
assert.equal(pair.length, 2);
play(s, pair[0]);
assert.deepEqual(s.tray, [3, 4, 5]);
assert.deepEqual(s.pool, [1, 2]);
s = start(0, 1);
s.dice = [6, 1, 2, 3, 4, 5];
play(
  s,
  moves(s).find((m) => m.d === 0),
);
assert.equal(s.phase, "extra");
s.people[0].stock.extra = 2;
play(
  s,
  moves(s).find((m) => m.d === 5 && m.k === "yellow"),
);
assert.ok(!moves(s).some((m) => m.d === 5));
s = start(1, 1);
s.dice = [1, 4, 1, 4, 1, 3];
assert.equal(moves(s).filter((m) => m.d === 1).length, 2);
play(
  s,
  moves(s).find((m) => m.d === 3),
);
assert.equal(score(s).areas[3], -4);
s = start(0, 1);
s.people[0].q.push("any");
s.people[0].grid.yellow[0] = [1, 1, 0, -1];
play(
  s,
  moves(s).find((m) => m.k === "yellow" && m.r === 0),
);
assert.deepEqual(s.people[0].q, ["blue.x"]);
play(s, moves(s)[0]);
assert.deepEqual(s.people[0].q, []);
s = start(3, 1);
assert.equal(score(s).total, 0);
s.people[0].grid.green[0].splice(0, 2, 2, 12);
assert.equal(score(s).areas[3], -10);
s = start(5, 1);
s.people[0].grid.turquoise.forEach((row) => row.fill(1));
assert.equal(score(s).areas[1], 157);
s = start(7, 1);
s.people[0].grid.pink[0][0] = 1;
assert.equal(score(s).areas[4], -3);
s = start(8, 1);
s.dice = [1, 2, 5, 1, 4, 1];
s.pool = [2, 4];
s.tray = [0, 1, 3, 5];
play(
  s,
  moves(s).find((m) => m.d === 4),
);
assert.equal(s.people[0].grid.purple[0][0], 9);

// Numerical examples from volume 2, four/06. Compare directly with the game scorer.
for (const [id, k, rows, want] of [
  [
    6,
    0,
    [
      [2, 3, 5],
      [1, 1, 2, 1, 2],
      [6, 4, 6, 5],
    ],
    49,
  ],
  [7, 0, [[], [6, 1], [4, 3]], -4],
  [
    6,
    3,
    [
      [4, 2, 5, 4, 5, 5, 4],
      [6, 6, 5, 3],
    ],
    42,
  ],
  [7, 3, [[0, 6]], 14],
  [6, 4, [[1, 2, 3, 3, 4, 1, 5, 6]], 32],
  [7, 4, [[1]], -3],
  [
    4,
    0,
    [
      [1, 1, 1],
      [1, 1],
      [1, 1],
    ],
    24,
  ],
  [5, 0, [[1], [1], [1]], 9],
  [5, 3, [[0, 0, 1, 1, 0, 1, 1, 0, 1, 1]], 36],
  [0, 0, [[1], [1], [1]], 10],
]) {
  const g = start(id, 1);
  const a = Object.values(g.people[0].grid)[k];
  rows.forEach((row, r) => row.forEach((x, i) => (a[r][i] = x)));
  assert.equal(score(g).areas[k], want, "edition " + id + " color " + k);
}
for (const [id, cells, want] of [
  [
    6,
    [
      [5, 2],
      [4, 2],
      [2, 5],
      [1, 5],
    ],
    25,
  ],
  [
    7,
    [
      [1, 1],
      [1, 2],
      [1, 3],
    ],
    12,
  ],
  [
    7,
    [
      [1, 1],
      [1, 2],
      [1, 3],
      [2, 1],
      [3, 1],
    ],
    17,
  ],
  [
    7,
    [
      [1, 6],
      [2, 5],
      [3, 4],
    ],
    6,
  ],
]) {
  const g = start(id, 1);
  for (const [r, c] of cells) g.people[0].grid.blue[r - 1][c - 1] = 1;
  assert.equal(score(g).areas[1], want);
}

const opening = start(0, 2);
for (let i = 0; i < 100 && opening.round !== 4; i++) next(opening);
assert.equal(opening.round, 4);
assert.equal(opening.dice.length, 0);
for (let i = 0; i < 2; i++) {
  assert.equal(opening.who, i);
  assert.equal(opening.people[i].q[0], "any");
  play(
    opening,
    moves(opening).find((m) => m.k === "orange"),
  );
}
assert.equal(opening.who, 0);
assert.equal(opening.phase, "roll");
next(opening);
assert.equal(opening.dice.length, 6);

// 对照原版规则书补的三条（2026-12-26）
// 四代挑战灰区右下角印的是黑问号，任选颜色
s = start(7, 1);
s.people[0].grid.gray[2][17] = 1;
s.people[0].q.push("gray");
play(
  s,
  moves(s).find((m) => m.k === "gray" && m.r === 3 && m.i === 18),
);
assert.deepEqual(s.people[0].q, ["any"]);
// 四代挑战：手里有额外骰时，也能选用 3 个抛光来换
s = start(7, 1);
s.phase = "extra";
s.dice = [3, 3, 3, 3, 3, 3];
Object.assign(s.people[0].stock, { extra: 1, polish: 3 });
let swaps = moves(s);
assert.ok(swaps.some((m) => m.swap) && swaps.some((m) => !m.swap));
play(
  s,
  swaps.find((m) => m.swap),
);
assert.equal(s.people[0].stock.extra, 1);
assert.equal(s.people[0].stock.polish, 0);
s = start(6, 1);
s.phase = "extra";
s.dice = [3, 3, 3, 3, 3, 3];
s.people[0].stock.polish = 9;
assert.equal(moves(s).length, 0);
// 红狐混合：先把盘中骰改成 6，再抛光减一，等于 5
s = start(8, 1);
s.phase = "passive";
s.dice = [1, 1, 1, 1, 2, 1];
s.tray = [0, 1, 4];
s.taken = [2, 3, 5];
s.pool = [];
Object.assign(s.people[0], {
  stock: { joker: 1, polish: 1 },
  earned: { joker: 2, polish: 1 },
  jokers: [6],
});
let mixed = moves(s).find(
  (m) => m.d === 4 && m.k === "purple" && m.j === 0 && m.cost === 1,
);
assert.equal(mixed.mark, 5 + 1 + 1);
play(s, mixed);
assert.equal(s.people[0].stock.joker, 0);
assert.equal(s.people[0].stock.polish, 0);
assert.deepEqual(s.people[0].jokers, []);
assert.equal(s.dice[4], 2);

// 照第一卷规则书里的例子补的（2026-12-27）
// 二代：选银 3，刚入盘的蓝 1 划蓝行，白 2 任选行，同点的绿 3 不入盘
s = start(2, 1);
s.dice = [3, 5, 1, 3, 6, 2];
play(
  s,
  moves(s).find((m) => m.d === 0 && m.r === 2),
);
assert.deepEqual(s.tray, [2, 5]);
assert.deepEqual(s.people[0].q, ["silver.2", "silver.5"]);
assert.deepEqual(
  moves(s).map((m) => [m.r, m.i]),
  [[1, 0]],
);
play(s, moves(s)[0]);
assert.deepEqual(
  moves(s).map((m) => [m.r, m.i]),
  [
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
  ],
);
// 二代绿区：经典先左，挑战一对里先后任选，但不能越到下一对
for (const [id, spots] of [
  [2, [0]],
  [3, [0, 1]],
]) {
  s = start(id, 1);
  s.dice = [6, 6, 6, 5, 6, 6];
  assert.deepEqual(
    moves(s)
      .filter((m) => m.d === 3)
      .map((m) => m.i),
    spots,
  );
}
// 三代青区：已选槽里有黄 3，再选青 3，一共划两格
s = start(4, 1);
s.dice = [3, 3, 5, 5, 5, 5];
play(
  s,
  moves(s).find((m) => m.d === 0),
);
next(s);
s.dice[1] = 3;
play(
  s,
  moves(s).find((m) => m.d === 1),
);
play(s, moves(s)[0]);
assert.equal(s.people[0].grid.turquoise.flat().filter(Boolean).length, 2);
// 三代蓝区规则书例子：左三格，右四格到 11，共 30 分
s = start(4, 1);
s.people[0].grid.blue[0] = [0, 0, 0, 7, 5, 6, 7, 8, 9, 10, 11, 0, 0];
assert.equal(score(s).areas[2], 30);
// 三代：改点只改自己写的数，入盘仍看原点数
s = start(4, 1);
s.dice = [3, 1, 2, 3, 4, 5];
Object.assign(s.people[0], { stock: { joker: 1 }, jokers: [6] });
play(
  s,
  moves(s).find((m) => m.d === 0 && m.j === 0),
);
assert.equal(s.people[0].grid.yellow[0][5], 1);
assert.deepEqual(s.tray, [1, 2]);
