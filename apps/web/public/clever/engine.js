import boards from "./data.js";
export const names = {
  yellow: "黄",
  blue: "蓝",
  green: "绿",
  orange: "橙",
  purple: "紫",
  pink: "粉",
  silver: "银",
  gray: "灰",
  turquoise: "青",
  brown: "棕",
  white: "白",
  reroll: "重掷",
  extra: "额外骰",
  return: "回收",
  polish: "抛光",
  joker: "改点",
  mixed: "任选行动",
  fox: "狐狸",
  any: "任选",
};
const range = (n) => Array.from({ length: n }, (_, i) => i),
  all = range(6),
  faces = [1, 2, 3, 4, 5, 6],
  sum = (a) => a.reduce((t, x) => t + (x || 0), 0),
  count = (a) => a.filter(Boolean).length,
  tri = (n) => (n * (n + 1)) / 2;
export const colors = (id) =>
  [
    ["yellow", "blue", "green", "orange", "purple"],
    ["silver", "yellow", "blue", "green", "pink"],
    ["yellow", "turquoise", "blue", "brown", "pink"],
    ["yellow", "blue", "gray", "green", "pink"],
  ][id >> 1] || colors(0);
const norm = (x) =>
  ({
    R: "reroll",
    N: "joker",
    E: "extra",
    F: "fox",
    A: "any",
    Br: "brown",
    B: "blue",
    Y: "yellow",
    P: "pink",
    T: "turquoise",
    "wild.x_or_6": "any",
  })[x] || String(x).replace("?", "");
export function label(x) {
  if (!x) return "";
  if (typeof x === "number") return "+" + x;
  let [k, t] = norm(x).split(".");
  return (
    (names[k] || k) +
    (t?.replace("score", "+").replace("oneOf1_", "1/").replace("x", "×") || "")
  );
}
export const player = (s) => s.people[s.who];
export function layout(id, k) {
  let z = boards[id][k],
    g = id >> 1;
  if (g === 0)
    return (
      z.cells || [
        z.threshold?.map((x) => "≥" + x) ||
          z.factor?.map((x) => "×" + x) ||
          Array(11).fill(id ? "↓" : "↑"),
      ]
    );
  if (g === 1)
    return k === "silver"
      ? z.rows.map((r) =>
          z.columns.map((x) => names[r] + (x === "wild" ? "?" : x)),
        )
      : z.grid || [
          z.factor?.map((x, i) => (i % 2 ? "−" : "") + "×" + x) ||
            z.bonusThreshold?.map((x) => (x ? "≥" + x : "·")) ||
            Array(12).fill(id === 2 ? "≤" : "≥"),
        ];
  if (g === 2)
    return (
      z.rowValues ||
      z.tintedMask?.map((r) => [...r].map((x, i) => i + 1)) ||
      (k === "blue"
        ? [
            z.leftDelta
              .toReversed()
              .concat(7, z.rightDelta)
              .map((x) => (x === 7 ? 7 : x > 0 ? "+" + x : x)),
          ]
        : [z.values || z.times.map((x) => (x ? "×" + x : "½"))])
    );
  if (g === 3)
    return (
      z.signs?.map((r) => r.map((x) => ["−", "↑", "+"][x + 1])) ||
      (k === "blue"
        ? all.map((_, r) => all.map((_, c) => "" + (r + 1) + (c + 1)))
        : k === "gray"
          ? z.rows.map((r, i) =>
              [...r].map((x, j) =>
                x === "#"
                  ? null
                  : z.regions.find((a) =>
                      a.cells.some(([u, v]) => u === i + 1 && v === j + 1),
                    ).cells.length,
              ),
            )
          : k === "green"
            ? ["↑", "↓"].map((x) => z.multipliers.map((m) => x + m))
            : [z.progressPoints])
    );
  return (
    z.grid ||
    z.rows?.map((r, i) => Array(r.length).fill(["↓", "−", "+"][i])) || [
      z.target_values ||
        z.ordered_pairs_multipliers
          ?.flat()
          .map((x, i) => (i % 2 ? "−" : "") + "×" + x) ||
        Array(12).fill("↑"),
    ]
  );
}
export function hint(id, k, r, i) {
  const z = boards[id][k],
    g = id >> 1;
  return label(
    z.rewardAt?.[i + 1] ??
      z.cell_bonuses?.[i] ??
      z.ordered_pairs_cell_reward?.flat()[i] ??
      z.bonuses_between_adjacent_slots?.[i] ??
      z.between?.[i] ??
      z.halfBonus?.[i] ??
      z.verticalBetween?.[r]?.[i] ??
      z.bonuses?.[[r + 1, i + 1]] ??
      (k === "green" && r ? z.lowerBonus?.[i] : null) ??
      (g === 2 && k === "blue"
        ? i < 6
          ? z.leftRewards[5 - i]
          : z.rightRewards[i - 7]
        : g === 4 && k === "yellow"
          ? z.rows[r].cell_bonuses[i]
          : g === 3 && k === "yellow"
            ? z.bonus[r][i]
            : z.bonus?.[i]),
  );
}
export function edges(id, k) {
  let z = boards[id][k];
  return [
    z.reward?.rows ||
      z.rowBonus ||
      z.row_rewards ||
      z.rowReward ||
      (id >> 1 === 3 && k === "blue" ? z.rows : []),
    z.reward?.cols ||
      z.colBonus ||
      z.column_rewards ||
      z.columnReward ||
      z.fullColumn ||
      z.columnPoints ||
      z.points_when_all_three_rows_fill_column ||
      (id >> 1 === 3 && k === "blue" ? z.columns : []),
  ];
}
function evaluate(id, k, a) {
  let g = id >> 1,
    z = boards[id][k],
    f = a.flat(),
    n = count(f),
    points = 0,
    rewards = {},
    [right, bottom] = edges(id, k);
  function add(key, x) {
    if (!x) return;
    if (typeof x === "number") points += x;
    else if (x.startsWith("yellow.score")) points += +x.slice(12);
    else rewards[key] = norm(x);
  }
  const line = (key, row, x, diag = false) => {
    if (g === 3 && k === "blue") {
      if (count(row) >= 2) add(key, x);
      if (!diag && count(row) >= 3) points += z.atLeastThreePerRowOrColumn;
    } else if (row.every((v) => v !== 0)) add(key, x);
  };
  right.forEach((x, r) =>
    line(
      "r" + r,
      a[r].filter((_, i) => !z.tintedMask || z.tintedMask[r][i] === "1"),
      x,
    ),
  );
  bottom.forEach((x, i) =>
    line(
      "c" + i,
      a
        .map((r) => r[i])
        .filter((_, r) => !z.tintedMask || z.tintedMask[r][i] === "1"),
      x,
    ),
  );
  line(
    "diag",
    a.map((r, i) => r[i]),
    z.reward?.mainDiagonal || z.downRight || z.diag_top_left_to_bottom_right,
    true,
  );
  line(
    "anti",
    a.map((r, i) => r[r.length - 1 - i]),
    z.reward?.antiDiagonal || z.downLeft,
    true,
  );
  if (g === 0) {
    if (k === "blue") points = z.scoresByNumberChecked[n];
    if (k === "green") points = z.scoreByCount[n];
    if (["orange", "purple"].includes(k)) points = sum(f);
    f.forEach((v, i) => v && add(i, z.rewardAt?.[i + 1]));
  }
  if (g === 1) {
    if (k === "silver") points = sum(a.map((r) => z.scoreByMarks[count(r)]));
    if (k === "yellow")
      points = z.scoreByCrosses[f.filter((v) => v === 2).length];
    if (k === "blue") points = z.scoreByCount[n];
    if (k === "pink") points = sum(f);
    f.forEach(
      (v, i) =>
        v &&
        (!z.bonusThreshold || v >= z.bonusThreshold[i]) &&
        add(i, z.bonus?.[i]),
    );
  }
  if ((g === 1 || g === 4) && k === "green")
    for (let i = 0; i < 12; i += 2)
      if (f[i] && f[i + 1]) points += f[i] - f[i + 1];
  if (g === 2) {
    if (k === "yellow") {
      points = sum(a.map((r) => 2 * tri(count(r))));
      all.forEach((i) => {
        if (a.every((r) => r[i])) points += z.extraFullColumn;
        for (let r of [0, 1])
          if (a[r][i] && a[r + 1][i]) add(r + "-" + i, z.verticalBetween[r][i]);
      });
    }
    if (k === "turquoise")
      points =
        sum(a.map((r) => tri(count(r)))) +
        sum(
          f.map((v, i) =>
            v && z.tintedMask[Math.floor(i / 6)][i % 6] === "0"
              ? z.extraPerWhiteMark
              : 0,
          ),
        );
    if (k === "blue") {
      for (let dir of [-1, 1]) {
        let side = all.map((i) => f[6 + dir * (i + 1)]);
        points += [0, 3, 6, 9, 13, 17, 22][count(side)];
        side.forEach((v, i) => {
          if (v) {
            if (v <= 4 || v >= 10) points += z.eachExtreme;
            add(dir * (i + 1), (dir < 0 ? z.leftRewards : z.rightRewards)[i]);
          }
        });
      }
    }
    if (k === "pink")
      f.forEach((v, i) => {
        if (v) {
          points += Math.abs(v) + (z.forcedFullPlusEndScore?.[i + 1] || 0);
          if (v < 0) add(i, z.halfBonus[i]);
        }
      });
  }
  if (g === 3) {
    if (k === "gray")
      for (let t of "DWL")
        if (
          z.regions
            .filter((x) => x.tone === t)
            .every((x) => x.cells.every(([r, i]) => a[r - 1][i - 1]))
        )
          add(t, "fox");
    if (k === "green")
      a[0].forEach((v, i) => {
        if (v && a[1][i]) points += (v + a[1][i]) * z.multipliers[i];
      });
    if (k === "pink")
      points =
        (z.progressPoints[n - 1] || 0) +
        sum(f.map((v) => [0, z.onePoints, 2, 0, 4, 0, 3][v]));
    a.forEach((row, r) =>
      row.forEach((v, i) => {
        if (!v) return;
        if (k === "yellow") {
          points += v * z.signs[r][i];
          add(r + "-" + i, z.bonus[r][i]);
        }
        if (k === "gray") add(r + "-" + i, z.bonuses[[r + 1, i + 1]]);
        if (k === "green" && r && !z.preprintedLower[i])
          add(i, z.lowerBonus[i]);
        if (k === "pink")
          add(i, v === 1 ? z.oneBonus : v >= 5 ? z.bonus[i] : null);
      }),
    );
  }
  if (g === 4) {
    if (k === "yellow") {
      points += sum(a[2]) - sum(a[1]);
      a.forEach((row, r) =>
        row.forEach((v, i) => v && add(r + "-" + i, z.rows[r].cell_bonuses[i])),
      );
    }
    if (k === "blue") points = tri(f.filter((v) => v === 1).length);
    if (k === "purple")
      points =
        z.points_last_slot_0_to_12[n] +
        sum(f.map((v) => Math.min(4, Math.floor(v / 5))));
    f.forEach(
      (v, i) =>
        v &&
        add(i, z.cell_bonuses?.[i] || z.ordered_pairs_cell_reward?.flat()[i]),
    );
  }
  if (z.values || z.target_values) {
    points =
      k === "brown"
        ? [0, 2, 5, 9, 14, 20, 27, 35, 44, 54, 65, 77, 90][n]
        : tri(n);
    f.forEach(
      (v, i) =>
        v &&
        f[i + 1] &&
        add(i, (z.between || z.bonuses_between_adjacent_slots)[i]),
    );
  }
  return { points, rewards };
}
export function score(s, p = player(s)) {
  let areas = colors(s.id).map((k) => evaluate(s.id, k, p.grid[k]).points),
    fox = p.fox * Math.min(...areas);
  return { areas, fox, total: sum(areas) + fox };
}
export function start(id, n) {
  let s = {
    id,
    n,
    who: 0,
    lead: 0,
    round: 1,
    max: [0, 6, 6, 5, 4][n],
    people: range(n).map(() => {
      let grid = {};
      for (let k of colors(id)) {
        grid[k] = layout(id, k).map((row) =>
          row.map((x) => (x === null ? null : x === "X" ? -1 : 0)),
        );
      }
      for (let [r, i] of boards[id].yellow.startingCircles1Based || [])
        grid.yellow[r - 1][i - 1] = 1;
      if (id >> 1 === 2) grid.blue[0][6] = 7;
      if (id >> 1 === 3)
        grid.green[1] = boards[id].green.preprintedLower.map((x) => x || 0);
      return {
        grid,
        fox: 0,
        earned: {},
        stock: {},
        jokers: [],
        q: [],
        used: [],
      };
    }),
  };
  begin(s);
  return s;
}
function award(s, x, p = player(s)) {
  if (!x) return;
  let b = boards[s.id],
    g = s.id >> 1;
  if (x === "fox") {
    p.fox++;
    return;
  }
  if (!["reroll", "return", "extra", "polish", "joker"].includes(x)) {
    p.q.push(x);
    return;
  }
  let code = { reroll: "R", extra: "E", joker: "N" }[x],
    cap =
      b.actions?.[x]?.slots ||
      b.actionCap?.[x] ||
      (g === 4 && !["reroll", "extra"].includes(x) ? 3 : 7);
  let i = p.earned[x] || 0;
  if (i >= cap) return;
  p.earned[x] = i + 1;
  p.stock[x] = (p.stock[x] || 0) + 1;
  if (x === "joker")
    p.jokers.push((b.actions?.numberJokerValues || [1, 6, "?"])[i]);
  if (i + 1 === cap) {
    let tail =
      b.actions?.[x]?.full ||
      b.endOfActionTrackRewards?.[x] ||
      b.actions?.terminal?.[code] ||
      b.actionRows?.[x]?.capRewardOnUnlock ||
      (g === 4 && x === "reroll" ? "fox" : null);
    if (tail) award(s, norm(tail), p);
  }
}
function roll(s) {
  for (let d of s.pool) s.dice[d] = 1 + Math.floor(Math.random() * 6);
}
function begin(s) {
  Object.assign(s, {
    phase: "active",
    who: s.lead,
    dice: [],
    pool: [...all],
    taken: [],
    tray: [],
    step: 0,
    slots: {},
  });
  for (let p of s.people) {
    p.used = [];
    if (!s.lead)
      award(
        s,
        [
          "reroll",
          "extra",
          ["reroll", "return", "joker", "polish", "mixed"][s.id >> 1],
          "any",
        ][s.round - 1],
        p,
      );
  }
  if (s.people.some((p) => p.q.length)) {
    s.phase = "opening";
    advanceOpening(s);
  } else roll(s);
}
function advanceOpening(s) {
  if (s.phase !== "opening") return;
  const waiting = s.people.findIndex((p) => p.q.length);
  if (waiting >= 0) {
    s.who = waiting;
    return;
  }
  s.who = s.lead;
  s.phase = "roll";
}
export function moves(s) {
  let p = player(s),
    id = s.id,
    g = id >> 1,
    b = boards[id],
    cs = colors(id),
    q = p.q[0],
    phase = s.phase;
  if (phase === "end") return [];
  if (q === "mixed")
    return ["polish", "return", "joker"]
      .filter((k) => !(p.earned[k] >= 3))
      .map((k) => ({ action: k, d: -1 }));
  let result = [],
    seen = new Set();
  function die(d, j = -1, value = 0, cost = 0, partner = 0) {
    let raw = s.dice[d],
      face = value || raw,
      from = cs[d],
      free = d < 0;
    let [kind, opt] = String(q).split(".");
    for (let k of cs) {
      if (free ? kind !== "any" && kind !== k : d !== 5 && from !== k) continue;
      if (partner && k !== "blue") continue;
      let z = b[k],
        a = p.grid[k],
        blue = k === "blue",
        pair = partner || s.dice[d === 5 ? cs.indexOf("blue") : 5];
      let values = free
        ? opt?.startsWith("oneOf")
          ? [1, +opt.at(-1)]
          : opt && +opt
            ? [+opt]
            : g === 0 && ["purple", "orange"].includes(k)
              ? [6]
              : blue
                ? range(11).map((i) => i + 2)
                : all.map((i) => i + 1)
        : [blue && g !== 3 ? face + pair : face];
      for (let v of values)
        a.forEach((row, r) => {
          let first = row.indexOf(0),
            last = row.findLastIndex(Boolean),
            prev = row[last];
          row.forEach((old, i) => {
            if (old !== 0 && !(g === 1 && k === "yellow" && old === 1)) return;
            function emit(mark = 1, more = {}) {
              let m = { d, k, r, i, v, mark, j, cost, partner, ...more };
              let key = [d, k, r, i, mark, j, cost, partner];
              if (seen.has("" + key)) return;
              seen.add("" + key);
              result.push(m);
            }
            if (g === 0) {
              if (z.cells) {
                if (free || z.cells[r][i] === v) emit();
                return;
              }
              if (i !== first) return;
              if (k === "green") {
                if (free || v >= z.threshold[i]) emit();
              } else if (k === "orange") emit(v * z.factor[i]);
              else if (
                !prev ||
                (id ? v === 6 || v < prev : prev === 6 || v > prev)
              )
                emit(v);
            }
            if (g === 1) {
              if (k === "yellow") {
                if (free || z.grid[r][i] === v) emit(old + 1);
                return;
              }
              if (k === "silver") {
                if (opt) {
                  let x = +opt;
                  if (
                    (![0, 5].includes(x) && r !== x - 1) ||
                    (z.columns[i] !== "wild" && z.columns[i] !== s.dice[x])
                  )
                    return;
                }
                if (free || z.columns[i] === "wild" || z.columns[i] === v)
                  emit();
                return;
              }
              if (k === "green") {
                if (
                  i === first ||
                  (id === 3 && first % 2 === 0 && i === first + 1)
                )
                  emit(v * z.factor[i]);
                return;
              }
              if (
                i === first &&
                (!blue || !prev || (id === 2 ? v <= prev : v >= prev))
              )
                emit(v);
            }
            if (g === 2) {
              if (k === "yellow") {
                if (
                  free ||
                  (z.rowValues[r][i] === v &&
                    (s.tray.includes(d)
                      ? z.greyColumnsByRow[r].includes(i + 1)
                      : r === (s.slots[d] ?? s.step)))
                )
                  emit();
              }
              if (
                k === "turquoise" &&
                (free ? opt === undefined || i === +opt : i === v - 1)
              )
                emit();
              if (blue && i !== 6) {
                let dir = i < 6 ? -1 : 1,
                  near = row[i - dir],
                  delta = (dir < 0 ? z.leftDelta : z.rightDelta)[
                    Math.abs(6 - i) - 1
                  ];
                if (
                  near &&
                  (v === near + delta || (v === 7 && (id === 5 || near !== 7)))
                )
                  emit(v);
              }
              if (k === "brown" && i > last && (free || v === z.values[i]))
                emit();
              if (k === "pink" && i === first) {
                if (z.times[i]) emit(v * z.times[i]);
                if (z.forcedFullPlusEndScore?.[i + 1]) emit(v);
                else emit(-Math.ceil(v / 2));
              }
            }
            if (g === 3) {
              if (blue) {
                if (
                  free ||
                  (r + 1 === (d === 5 ? pair : face) &&
                    i + 1 === (d === 5 ? face : pair))
                )
                  emit();
                return;
              }
              if (k === "gray") {
                let region = z.regions.find((t) =>
                  t.cells.some(([u, w]) => u === r + 1 && w === i + 1),
                );
                if (
                  region.cells.length <= v &&
                  (a.flat().some(Boolean)
                    ? region.cells.some(
                        ([u, w]) =>
                          a[u - 2]?.[w - 1] ||
                          a[u]?.[w - 1] ||
                          a[u - 1][w - 2] ||
                          a[u - 1][w],
                      )
                    : z.startsTouchingLeft.includes(region.id))
                )
                  emit(1, { cells: region.cells });
                return;
              }
              if (i === first && (k !== "yellow" || r || !prev || v > prev))
                emit(v);
            }
            if (g === 4) {
              if (k === "yellow" && i === first && (r || !prev || v < prev))
                emit(v);
              if (blue && (free || z.grid[r][i] === v)) emit();
              if (
                k === "green" &&
                (i === first || (first % 2 === 0 && i === first + 1))
              )
                emit(v * z.ordered_pairs_multipliers.flat()[i]);
              if (
                k === "orange" &&
                i > last &&
                (free || v === z.target_values[i])
              )
                emit();
              if (k === "purple" && i === first) {
                let total = free
                  ? (prev || 0) + 1
                  : v +
                    sum(s.tray.filter((x) => x !== d).map((x) => s.dice[x]));
                if (total > (prev || 0)) emit(total);
              }
            }
          });
        });
    }
  }
  function scan(pool) {
    for (let d of pool) {
      die(d);
      // 改点和抛光可以叠用：先用改点换成新点数，再从新点数抛光
      const bases = [[-1, s.dice[d]]];
      p.jokers.forEach((x, j) => {
        for (let v of x === "?" ? faces : [x]) {
          die(d, j, v);
          bases.push([j, v]);
        }
      });
      if (p.stock.polish) {
        let other = d === 5 ? cs.indexOf("blue") : 5;
        for (let [j, from] of bases)
          for (let x of s.tray.includes(d) ? faces : [from])
            for (let y of s.tray.includes(other) ? faces : [s.dice[other]]) {
              let cost = Math.abs(x - from) + Math.abs(y - s.dice[other]);
              if (cost && cost <= p.stock.polish)
                die(d, j, x, cost, y === s.dice[other] ? 0 : y);
            }
      }
    }
  }
  if (q) die(-1);
  else if (phase === "active") scan(s.pool);
  else if (phase === "passive") {
    scan(s.tray);
    if (!result.length) scan(s.taken);
  } else if (
    phase === "extra" &&
    (p.stock.extra || (id === 7 && p.stock.polish >= 3))
  )
    scan(all.filter((d) => !p.used.includes(d)));
  // 同一颗骰、同一格、同一种改点，只留抛光用得最少的
  const least = new Map(),
    way = (m) => [m.d, m.k, m.r, m.i, m.mark, m.j].join();
  for (const m of result)
    least.set(way(m), Math.min(m.cost, least.get(way(m)) ?? 9));
  result = result.filter((m) => m.cost === least.get(way(m)));
  if (q || phase !== "extra") return result;
  const swaps =
    id === 7
      ? result
          .filter((m) => m.cost + 3 <= p.stock.polish)
          .map((m) => ({ ...m, swap: true }))
      : [];
  return (p.stock.extra ? result : []).concat(swaps);
}
function afterPick(s, d) {
  s.step++;
  if (d >= 0) {
    s.taken.push(d);
    s.slots[d] = s.step - 1;
  }
  s.pool = s.pool.filter((x) => x !== d);
  s.tray.push(...s.pool.filter((x) => s.step === 3 || s.dice[x] < s.dice[d]));
  s.pool = s.pool.filter((x) => !s.tray.includes(x));
  s.phase =
    s.step < 3 && (s.pool.length || (player(s).stock.return && s.tray.length))
      ? "roll"
      : "extra";
}
export function play(s, m) {
  let p = player(s),
    q = p.q.shift(),
    { k, d, r, i, mark, j, cost } = m;
  if (m.action) {
    award(s, m.action);
    advanceOpening(s);
    return;
  }
  let a = p.grid[k],
    before = evaluate(s.id, k, a).rewards;
  if (!q) {
    if (j >= 0) {
      p.jokers.splice(j, 1);
      p.stock.joker--;
    }
    if (cost) p.stock.polish -= cost;
    if (k === "silver" && s.phase === "active")
      for (let x of s.pool) if (s.dice[x] < s.dice[d]) p.q.push("silver." + x);
    if (k === "turquoise")
      for (let x of s.tray.includes(d) ? s.tray : s.taken)
        if (x !== d && s.dice[x] === m.v) p.q.push("turquoise." + i);
    if (s.phase === "active") afterPick(s, d);
    else if (s.phase === "passive") s.phase = "extra";
    else {
      if (m.swap) p.stock.polish -= 3;
      else p.stock.extra--;
      p.used.push(d);
    }
  }
  a[r][i] = mark;
  if (m.cells) for (let [u, v] of m.cells) a[u - 1][v - 1] = 1;
  if (s.id >> 1 === 3 && k === "pink" && mark === 3 && i < 11) a[r][i + 1] = 3;
  let after = evaluate(s.id, k, a).rewards;
  for (let key in after) if (!(key in before)) award(s, after[key]);
  advanceOpening(s);
  if (
    s.phase === "extra" &&
    s.step < 3 &&
    !s.pool.length &&
    s.tray.length &&
    p.stock.return &&
    s.who === s.lead &&
    !s.solo &&
    !p.used.length
  )
    s.phase = "roll";
}
export function next(s, action, d) {
  let p = player(s);
  if (s.phase === "end") return;
  if (p.q.length) {
    if (!moves(s).length) {
      p.q.shift();
      advanceOpening(s);
    }
    return;
  }
  if (action === "reroll" && s.phase === "active" && p.stock.reroll) {
    p.stock.reroll--;
    roll(s);
    return;
  }
  if (
    action === "return" &&
    s.phase === "roll" &&
    p.stock.return &&
    s.tray.includes(d)
  ) {
    p.stock.return--;
    s.pool.push(...s.tray.splice(s.tray.indexOf(d), 1));
    return;
  }
  if (s.phase === "roll" && s.pool.length) {
    roll(s);
    s.phase = "active";
    return;
  }
  if (s.phase === "active") {
    afterPick(s, -1);
    return;
  }
  if (s.phase !== "extra") {
    s.phase = "extra";
    return;
  }
  if (s.n === 1 && !s.solo) {
    s.solo = true;
    s.phase = "passive";
    s.pool = [...all];
    roll(s);
    s.pool = [];
    p.used = [];
    let order = all
      .map((x) => [x, Math.random()])
      .sort((a, b) => a[1] - b[1])
      .map((x) => x[0]);
    s.tray = order.toSorted((a, b) => s.dice[a] - s.dice[b]).slice(0, 3);
    s.taken = order.filter((x) => !s.tray.includes(x));
    s.taken.forEach((x, i) => (s.slots[x] = i));
    return;
  }
  s.solo = false;
  s.who = (s.who + 1) % s.n;
  if (s.who !== s.lead) {
    s.phase = "passive";
    return;
  }
  s.lead = (s.lead + 1) % s.n;
  if (!s.lead && s.round === s.max) {
    s.phase = "end";
    return;
  }
  if (!s.lead) s.round++;
  begin(s);
}

// Keep printed gaps explicit. Challenge sheets use the corresponding base scale for comparison.
export function level(id, total) {
  const family = id >> 1;
  if (
    (family === 1 && total === 320) ||
    ([2, 3].includes(family) && [179, 450].includes(total))
  )
    return "官方分档未列";
  const limits = [
    [140, 160, 180, 200, 220, 240, 260, 281],
    [140, 160, 180, 200, 220, 240, 260, 280, 300, 321],
    [180, 210, 240, 270, 300, 330, 360, 390, 420, 451],
    [180, 210, 240, 270, 300, 330, 360, 390, 420, 451],
    boards[8].solo_tier_cutoffs_ascending,
  ][family];
  const rank = 1 + limits.filter((x) => total >= x).length;
  return (
    (id % 2 ? "经典盘参考" : "单人评级") +
    "　" +
    rank +
    " / " +
    (limits.length + 1) +
    (rank > limits.length ? "　最高档" : "　下一档 " + limits[rank - 1] + " 分")
  );
}
