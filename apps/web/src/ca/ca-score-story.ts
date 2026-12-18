import { DIRECTIONS, distance, edge, groups, key, neighbor, neighbors } from "../../../../packages/shared/src/ca/hex.ts";
import { ANIMALS, HABITATS, type Animal, type CaView, type Cell, type Letter, type Point, type Score } from "../../../../packages/shared/src/ca/types.ts";

import { corridorGroups } from "../../../../packages/shared/src/ca/landmark-scoring.ts";
import type { LandmarkScore } from "../../../../packages/shared/src/ca/landmark-types.ts";

type GradeSource = "wildlife" | "corridors" | "majorities" | "nature" | "landmarks";
const labels: Record<GradeSource, string> = {
  wildlife: "动物",
  corridors: "地形连片",
  majorities: "多数奖励",
  nature: "自然标记",
  landmarks: "地标奖励",
};
const sourceKeys = Object.keys(labels) as GradeSource[];
const maximum = (xs: number[]) => Math.max(0, ...xs);

export function corridorCredit(score: Score) {
  return HABITATS.reduce((n, h) => n + (score.corridorBonuses?.[h] ?? 0), 0);
}

export function parts(score: Score): Record<GradeSource, number> {
  // These are subtotals of official result fields, not a second scoring implementation.
  return {
    wildlife: ANIMALS.reduce((n, a) => n + score.wildlife[a], 0),
    corridors: HABITATS.reduce((n, h) => n + score.corridors[h], 0) + corridorCredit(score),
    majorities: HABITATS.reduce((n, h) => n + score.majorities[h], 0),
    nature: score.nature,
    // Entries with I/J bonuses carry zero direct points. The virtual corridor credits are already above.
    landmarks: score.landmarks?.reduce((n, entry) => n + entry.points, 0) ?? 0,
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
  const participating = sourceKeys.filter(k => k !== "landmarks" || score.landmarks !== undefined);
  const points = maximum(participating.map(k => values[k]));
  const keys = participating.filter(k => values[k] === points);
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

function wildlifeAround(cells: Cell[], at: ReadonlyMap<string, Cell>): Cell[] {
  const inside = new Set(cells.map(key));
  return [...new Set(cells.flatMap(c => neighbors(c).map(key)))].flatMap(k => {
    const c = at.get(k);
    return c?.animal && !inside.has(k) ? [c] : [];
  });
}

/** Read the actual visible geometry without recomputing scores or guessing which candidate pattern was chosen. */
function observeExtension(cells: Cell[], species: Animal, letter: "E" | "F" | "G", at: ReadonlyMap<string, Cell>) {
  const animalGroups = () => groups(cells);
  if (species === "bear") {
    if (letter === "E") {
      const count = cells.filter(c => {
        const adjacent = neighbors(c).map(p => at.get(key(p)));
        return adjacent.every(x => x?.animal !== "bear") && adjacent.some(x => !x);
      }).length;
      return "独居且挨着未铺地的灰熊有 " + count + " 只";
    }
    if (letter === "F") {
      const count = animalGroups().filter(g =>
        g.length >= 3 && new Set(wildlifeAround(g, at).map(c => c.animal)).size === 4).length;
      return count ? count + " 群灰熊的周围集齐了另外四种动物" : "没有三只以上的熊群集齐另外四种邻居";
    }
    const pairs = animalGroups().filter(g => g.length === 2 && g.some(c => c.tile.edges.includes("forest"))).length;
    return "两只单独成群、至少一只住在森林地块上的灰熊有 " + pairs + " 对";
  }
  if (species === "elk") {
    if (letter === "G") {
      const onPrairie = cells.filter(c => c.tile.edges.includes("prairie")).length;
      return onPrairie ? onPrairie + " 只马鹿住在带草原的地块上，可以作为阵形的一员" : "没有马鹿住在带草原的地块上";
    }
    if (letter === "F") {
      const triangles = cells.some(c => DIRECTIONS.some((_, d) =>
        at.get(key(neighbor(c, d)))?.animal === "elk" && at.get(key(neighbor(c, (d + 1) % 6)))?.animal === "elk"));
      return triangles ? "图上有紧邻三角，实际计分还要扣周围的动物" : "没有马鹿围成紧邻三角";
    }
    const bent = animalGroups().filter(g => {
      if (g.length !== 3) return false;
      const middle = g.find(c => g.filter(x => distance(c, x) === 1).length === 2);
      if (!middle) return false;
      const [a, b] = g.filter(c => c !== middle);
      return distance(a, b) === 2 && (a.q + b.q !== 2 * middle.q || a.r + b.r !== 2 * middle.r);
    }).length;
    return bent ? bent + " 群三只马鹿弯成半圈" : "没有恰好三只相连并弯成半圈的鹿群";
  }
  if (species === "salmon") {
    const runs = groups(cells.filter(c => neighbors(c).filter(p => at.get(key(p))?.animal === "salmon").length <= 2));
    if (!runs.length) return "分岔后没有留下合格鱼群";
    if (letter === "E") return "盘面最长鱼群有 " + maximum(runs.map(g => g.length)) + " 只；这张卡还要核对锯齿形";
    if (letter === "F") {
      const bears = new Set(runs.flatMap(r => wildlifeAround(r, at).filter(c => c.animal === "bear")));
      return bears.size ? bears.size + " 只灰熊挨着鱼群；若同一只挨着两条鱼群，两条可以分别计入" : "没有灰熊挨着合格鱼群";
    }
    const riverFish = runs.flat().filter(c => c.tile.edges.includes("river")).length;
    return "合格鱼群里有 " + riverFish + " 只鲑鱼在带河流的地块上";
  }
  if (species === "hawk") {
    function ray(from: Cell, to: Cell) {
      const dq = to.q - from.q, dr = to.r - from.r, n = distance(from, to);
      if (n < 2 || (dq !== 0 && dr !== 0 && dq + dr !== 0)) return null;
      const between: Cell[] = [];
      for (let step = 1; step < n; step++) {
        const x = at.get(key({ q: from.q + step * dq / n, r: from.r + step * dr / n }));
        if (x?.animal === "hawk" || (letter === "F" && x?.animal === "fox")) return null;
        if (x) between.push(x);
      }
      return between;
    }
    if (letter === "F") {
      const foxes = [...at.values()].filter(c => c.animal === "fox");
      const n = cells.filter(c => foxes.some(f => ray(c, f) !== null)).length;
      return n ? n + " 只鹰能隔着至少一格直线看到赤狐" : "没有鹰能隔着至少一格直线看到赤狐";
    }
    const lines: [Cell, Cell][] = [];
    for (const [i, c] of cells.entries()) for (const other of cells.slice(i + 1)) {
      const between = ray(c, other);
      if (between && (letter === "E" || new Set(between.flatMap(x => x.tile.edges)).size >= 3)) lines.push([c, other]);
    }
    if (letter === "E") {
      const counts = new Map<Cell, number>();
      for (const pair of lines) for (const c of pair) counts.set(c, (counts.get(c) ?? 0) + 1);
      const pairs = lines.filter(pair => pair.every(c => counts.get(c) === 1)).length;
      return pairs ? pairs + " 对鵟鹰互相看见，且两端都没有别的可见搭档" : "没有形成双方都只看见彼此的一对鹰";
    }
    return lines.length ? lines.length + " 对候选鹰的视线经过至少三种地形；最后配对时每只只用一次"
      : "没有一对鹰隔着至少三种地形直线相望";
  }
  if (letter === "E") {
    const near = cells.map(c => wildlifeAround([c], at).length);
    const six = near.filter(n => n === 6).length, four = near.filter(n => n === 4 || n === 5).length;
    return six || four ? [six ? six + " 只赤狐被六只动物围住" : "", four ? four + " 只周围有四到五只动物" : ""].filter(Boolean).join("；")
      : "没有赤狐周围住了四只或更多动物";
  }
  if (letter === "F") {
    const n = cells.filter(c => new Set(wildlifeAround([c], at).map(x => x.animal)).size === 2).length;
    return n ? n + " 只赤狐周围恰好有两种动物（邻狐也算）" : "没有赤狐的邻居恰好是两种动物";
  }
  const count = maximum(cells.map(c => new Set(DIRECTIONS.flatMap((_, d) => {
    const n = at.get(key(neighbor(c, d)));
    return n ? [edge(n, (d + 3) % 6)] : [];
  })).size));
  return count ? "最丰富的一处有 " + count + " 种地形贴着赤狐所在格的边" : "没有地形贴着赤狐所在格的边";
}

export function describeLandmark(
  board: Cell[] | undefined, entry: LandmarkScore, landName: string, animalName: (animal: Animal) => string,
) {
  const card = board?.find(c => c.landmark?.id === entry.cardId)?.landmark;
  const title = card?.title ?? landName + "地标";
  const bonus = entry.corridorBonus?.points;
  if (!card || !board) return {
    title,
    detail: bonus !== undefined
      ? (bonus > 0 ? "这项加成只进入栖息地，不在地图上增添地块。" : "这张地标卡没有带来额外连片分。")
      : "这里显示的是服务器结算的地标奖励。",
  };
  const rule = card.rule;
  const h = entry.habitat;
  function patches() { return corridorGroups(board!, h); }
  if (rule.kind === "wildlife") {
    const counts = rule.animals.map(a => ({ a, n: board.filter(c => c.animal === a && c.tile.edges.includes(h)).length }));
    const qualified = counts.filter(a => a.n > 0);
    const animals = rule.animals.map(animalName).join("、");
    return { title, detail: qualified.length
      ? qualified.map(({ a, n }) => n + " 只" + animalName(a)).join("、") + "在带" + landName + "的地块上，每只计 " + rule.points + " 分。"
      : "没有" + animals + "住在带" + landName + "的地块上。" };
  }
  if (rule.kind === "diversity-largest") {
    const all = patches();
    const largest = maximum(all.map(g => g.length));
    const options = all.filter(g => g.length === largest).map(g => new Set(g.flatMap(c => c.animal ? [c.animal] : [])));
    const best = [...options].sort((a, b) => b.size - a.size)[0];
    return { title, detail: (options.length > 1 ? "在并列最大连片中看动物种类较多的一片：" : "实际最大连片中：") +
      (best?.size ? [...best].map(animalName).join("、") + "，同种只计一次。" : "没有动物。") };
  }
  if (rule.kind === "keystone-pairs") {
    const occupied = board.filter(c => c.tile.keystone && c.tile.edges.includes(h) && (c.animal || c.landmark)).length;
    return { title, detail: occupied + " 块带" + landName + "的原生板已被动物或地标占用，凑成 " + Math.floor(occupied / 2) + " 对，每对 " + rule.points + " 分。" };
  }
  if (rule.kind === "corridors") {
    const count = patches().filter(g => g.length >= rule.minimum).length;
    return { title, detail: "有 " + count + " 片" + (rule.minimum > 1 ? "至少两块地相连的" : "") + landName + "，每片计 " + rule.points + " 分。" };
  }
  if (rule.kind === "join-corridors") return { title, detail: (bonus ?? 0) > 0
    ? "第二大的连片有 " + bonus + " 块，只把它的分加到最大连片，计算多数时也用合计值；两片地在地图上仍然分开。"
    : "没有第二片同类连片，这张卡没有加分。" };
  if (rule.kind === "increase-corridor") return { title, detail:
    "给最大连片加 " + (bonus ?? rule.bonus) + " 分，也用来比较多数；地图没有因此增加地块。" };
  if (rule.kind === "limited-corridors") return { title, detail:
    landName + "分为 " + patches().length + " 片。用 " + rule.total + " 减去片数，最低 0 分。" };
  return { title, detail: "建成这座地标就得 " + rule.points + " 分，不另设条件。" };
}

export function observeWildlife(board: Cell[], species: Animal, letter: Letter, mode: CaView["mode"]) {
  const cells = board.filter(c => c.animal === species);
  if (!cells.length) return { count: 0, clue: "这座保护地没有这种动物。" };
  const at = new Map(board.map(c => [key(c), c]));
  let fact: string;
  if (mode !== "standard") {
    const sizes = groups(cells).map(g => g.length);
    fact = describeGroups(sizes) + (mode === "intermediate" && sizes.includes(1) ? "；中级玩法的落单动物不计分" : "");
  } else if (letter === "E" || letter === "F" || letter === "G") {
    fact = observeExtension(cells, species, letter, at);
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
