import { distance, groups, key, neighbor, neighbors } from "../../../../packages/shared/src/ca/hex.ts";
import { ANIMALS, HABITATS, type Animal, type CaView, type Cell, type Letter, type Point, type Score } from "../../../../packages/shared/src/ca/types.ts";

type GradeSource = "wildlife" | "corridors" | "majorities" | "nature";
const labels: Record<GradeSource, string> = {
  wildlife: "动物",
  corridors: "地形连片",
  majorities: "多数奖励",
  nature: "自然标记",
};
const sourceKeys = Object.keys(labels) as GradeSource[];
const maximum = (xs: number[]) => Math.max(0, ...xs);

export function parts(score: Score): Record<GradeSource, number> {
  // These are subtotals of official result fields, not a second scoring implementation.
  return {
    wildlife: ANIMALS.reduce((n, a) => n + score.wildlife[a], 0),
    corridors: HABITATS.reduce((n, h) => n + score.corridors[h], 0),
    majorities: HABITATS.reduce((n, h) => n + score.majorities[h], 0),
    nature: score.nature,
  };
}

export function standings(view: CaView) {
  const winners = new Set(view.winners);
  const scores = [...(view.results ?? [])].sort((a, b) =>
    b.total - a.total || Number(winners.has(b.seatId)) - Number(winners.has(a.seatId)));
  return scores.map(score => {
    const winner = winners.has(score.seatId);
    const rank = 1 + scores.filter(s => s.total > score.total ||
      (s.total === score.total && winners.has(s.seatId) && !winner)).length;
    return {
      score, winner, rank,
      tied: scores.some(s => s.seatId !== score.seatId && s.total === score.total && winners.has(s.seatId) === winner),
    };
  });
}

export function strongest(score: Score) {
  const values = parts(score);
  const points = maximum(sourceKeys.map(k => values[k]));
  const keys = sourceKeys.filter(k => values[k] === points);
  return { keys, points, label: keys.map(k => labels[k]).join("、") };
}

export function marginDetail(winner: Score, others: Score[]) {
  const next = others[0];
  if (!next || winner.total <= next.total || others.some((s, i) => i > 0 && s.total === next.total)) return "";
  const first = parts(winner);
  const second = parts(next);
  const gap = maximum(sourceKeys.map(k => first[k] - second[k]));
  const keys = sourceKeys.filter(k => first[k] - second[k] === gap);
  return gap > 0 && keys.length === 1 ? labels[keys[0]] + "比第二名多 " + gap + " 分。" : "";
}

function describeGroups(sizes: number[]) {
  const countBySize = new Map<number, number>();
  for (const n of sizes) countBySize.set(n, (countBySize.get(n) ?? 0) + 1);
  return [...countBySize].sort(([a], [b]) => b - a).map(([n, times]) =>
    n === 1 ? times + " 只独居" : times + " 群各 " + n + " 只").join("、");
}

function elkObservation(cells: Cell[], letter: Letter, at: Map<string, Cell>) {
  const has = (p: Point) => at.get(key(p))?.animal === "elk";
  if (letter === "A") {
    let longest = 1;
    for (const c of cells) for (const d of [0, 1, 2]) {
      let p = neighbor(c, d);
      let n = 1;
      while (has(p)) {
        n++;
        p = neighbor(p, d);
      }
      longest = Math.max(longest, n);
    }
    return "最长的一条直线上有 " + longest + " 只";
  }
  if (letter === "B") {
    let shape = 1;
    for (const c of cells) for (let d = 0; d < 6; d++) {
      const a = neighbor(c, d);
      const b = neighbor(c, (d + 1) % 6);
      if (has(a)) {
        shape = Math.max(shape, 2);
        if (has(b)) shape = Math.max(shape, has(neighbor(a, (d + 1) % 6)) ? 4 : 3);
      }
    }
    return ["", "没有形成相邻组", "有相邻的两只，但没有紧密三角形", "能围成紧密三角形，还没有四格菱形", "地图上有四格小菱形"][shape];
  }
  if (letter === "C") return "相连的分布是：" + describeGroups(groups(cells).map(g => g.length));
  const centers = cells.flatMap(c => neighbors(c));
  const mostInRing = maximum(centers.map(c => neighbors(c).filter(has).length));
  return "同一圈里最多有 " + mostInRing + " 只";
}

function salmonObservation(cells: Cell[], letter: Letter, at: Map<string, Cell>) {
  const valid = cells.filter(c => neighbors(c).filter(p => at.get(key(p))?.animal === "salmon").length <= 2);
  const discarded = cells.length - valid.length;
  const runLengths = groups(valid).map(g => g.length);
  const prefix = discarded ? discarded + " 只在分岔处不入群；" : "";
  if (!runLengths.length) return prefix + "没有留下合格鱼群";
  if (letter === "C" || letter === "D") {
    const qualified = runLengths.filter(n => n >= 3);
    return prefix + (qualified.length
      ? "达到 3 只的鱼群：" + describeGroups(qualified)
      : "没有任何一群达到 3 只");
  }
  return prefix + "合法鱼群：" + describeGroups(runLengths);
}

function hawkObservation(cells: Cell[], letter: Letter, at: Map<string, Cell>) {
  const isolated = cells.filter(c => neighbors(c).every(p => at.get(key(p))?.animal !== "hawk"));
  if (letter === "A") return isolated.length ? isolated.length + " 只不挨其他鵟鹰" : "每只都挨着别的鵟鹰";
  let links = 0;
  let pairsWithWildlife = 0;
  const canSee = new Set<Cell>();
  for (const [i, from] of cells.entries()) for (const to of cells.slice(i + 1)) {
    const dq = to.q - from.q;
    const dr = to.r - from.r;
    const n = distance(from, to);
    if (n < 2 || (dq !== 0 && dr !== 0 && dq + dr !== 0)) continue;
    let blocked = false;
    let wildlife = false;
    for (let step = 1; step < n; step++) {
      const between = at.get(key({ q: from.q + step * dq / n, r: from.r + step * dr / n }))?.animal;
      if (between === "hawk") { blocked = true; break; }
      if (between) wildlife = true;
    }
    if (blocked) continue;
    links++;
    if (wildlife) pairsWithWildlife++;
    canSee.add(from);
    canSee.add(to);
  }
  if (letter === "B") {
    const n = isolated.filter(c => canSee.has(c)).length;
    return n ? n + " 只既独居又能看见别的鵟鹰" : "没有同时独居、又能看见另一只鵟鹰的个体";
  }
  if (letter === "C") return links ? "有 " + links + " 条无遮挡的直线视野" : "没有形成直线相望";
  return pairsWithWildlife ? pairsWithWildlife + " 对可选搭档之间有其他动物" : "没有视野中夹着其他动物的搭档";
}

function foxObservation(cells: Cell[], letter: Letter, at: Map<string, Cell>) {
  function near(pair: Cell[]) {
    const positions = new Set(pair.flatMap(c => neighbors(c).map(key)));
    for (const c of pair) positions.delete(key(c));
    return [...positions].flatMap(p => {
      const animal = at.get(p)?.animal;
      return animal ? [animal] : [];
    });
  }
  const counts = (list: Animal[], animal: Animal) => list.filter(a => a === animal).length;
  const pairs = (list: Animal[]) => ANIMALS.filter(a => a !== "fox" && counts(list, a) >= 2).length;
  if (letter === "A") {
    const n = maximum(cells.map(c => new Set(near([c])).size));
    return n ? "单只赤狐身边最多有 " + n + " 种动物" : "没有赤狐挨着其他动物";
  }
  if (letter === "B") {
    const n = maximum(cells.map(c => pairs(near([c]))));
    return n ? "单只赤狐身边最多有 " + n + " 种邻居成双" : "没有赤狐身旁出现两只同种的其他动物";
  }
  if (letter === "C") {
    const n = maximum(cells.map(c => {
      const list = near([c]);
      return maximum(ANIMALS.filter(a => a !== "fox").map(a => counts(list, a)));
    }));
    return n ? "单只赤狐身边最多找到 " + n + " 只同一种其他动物" : "附近没有其他种类的动物";
  }
  const adjacent = cells.flatMap((c, i) => cells.slice(i + 1).filter(x => distance(c, x) === 1).map(x => [c, x]));
  const n = maximum(adjacent.map(p => pairs(near(p))));
  if (!adjacent.length) return "没有两只赤狐相邻";
  if (!n) return "有相邻的赤狐，但它们周围没有其他动物成双";
  return "相邻搭档周围最多有 " + n + " 种邻居成双";
}

export function observeWildlife(board: Cell[], species: Animal, letter: Letter, mode: CaView["mode"]) {
  const cells = board.filter(c => c.animal === species);
  if (!cells.length) return { count: 0, clue: "这座保护地没有这种动物。" };
  const at = new Map(board.map(c => [key(c), c]));
  let fact: string;
  if (mode === "family") {
    fact = describeGroups(groups(cells).map(g => g.length));
  } else if (species === "bear") {
    const sizes = groups(cells).map(g => g.length);
    const goals = { A: [2], B: [3], C: [1, 2, 3], D: [2, 3, 4] }[letter];
    const valid = sizes.filter(n => goals.includes(n)).length;
    fact = describeGroups(sizes) + "；" + (valid ? valid + " 群符合这张卡" : "没有熊群符合这张卡");
  } else if (species === "elk") fact = elkObservation(cells, letter, at);
  else if (species === "salmon") fact = salmonObservation(cells, letter, at);
  else if (species === "hawk") fact = hawkObservation(cells, letter, at);
  else fact = foxObservation(cells, letter, at);
  return { count: cells.length, clue: fact + "。" };
}
