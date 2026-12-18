import { DIRECTIONS, distance, edge, groups, key, neighbor, neighbors } from "./hex.ts";
import { bestDisjoint } from "./scoring-packing.ts";
import { ANIMALS, type Animal, type Cell, type Point } from "./types.ts";

export type ExtraLetter = "E" | "F" | "G";
const value = (table: readonly number[], size: number) => table[Math.min(table.length - 1, size)];
const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
type Index = ReadonlyMap<string, Cell>;

function adjacentAnimals(group: Cell[], board: Index): Cell[] {
  const selected = new Set(group.map(key));
  const boundary = new Set(group.flatMap(c => neighbors(c).map(key)));
  return [...boundary].flatMap(k => {
    const c = board.get(k);
    return c?.animal && !selected.has(k) ? [c] : [];
  });
}

/** A line lies on a hex axis, has at least one gap, and excludes both endpoints. */
function sight(a: Point, b: Point): Point[] | null {
  const d = distance(a, b), q = b.q - a.q, r = b.r - a.r;
  if (d < 2 || (q !== 0 && r !== 0 && q + r !== 0)) return null;
  return Array.from({ length: d - 1 }, (_, i) => ({ q: a.q + (i + 1) * (q / d), r: a.r + (i + 1) * (r / d) }));
}

function bears(letter: ExtraLetter, cells: Cell[], board: Index) {
  if (letter === "E") return 3 * cells.filter(c => {
    const nearby = neighbors(c).map(n => board.get(key(n)));
    return nearby.every(n => n?.animal !== "bear") && nearby.some(n => n === undefined);
  }).length;
  if (letter === "F") return 12 * groups(cells).filter(g => {
    const seen = new Set(adjacentAnimals(g, board).map(c => c.animal));
    return g.length >= 3 && ANIMALS.every(a => a === "bear" || seen.has(a));
  }).length;
  return value([0, 5, 12, 20, 29], groups(cells).filter(g => g.length === 2 && g.some(c => c.tile.edges.includes("forest"))).length);
}

function bentElkTrio(group: Cell[]) {
  if (group.length !== 3) return false;
  const middle = group.find(x => group.filter(p => distance(x, p) === 1).length === 2);
  if (!middle) return false;
  const [a, b] = group.filter(c => c !== middle);
  // The illustrated three-hex half-ring bends once; it is neither a straight line nor a tight triangle.
  return distance(a, b) === 2 && (a.q + b.q !== 2 * middle.q || a.r + b.r !== 2 * middle.r);
}

function elk(letter: ExtraLetter, cells: Cell[], board: Index) {
  if (letter === "E") return value([0, 10, 21, 33], groups(cells).filter(bentElkTrio).length);
  const positions = new Map(cells.map((c, i) => [key(c), i]));
  const patterns = new Map<number, number>();
  function pattern(ps: Point[]) {
    const indices = ps.map(p => positions.get(key(p)));
    if (indices.some(i => i === undefined)) return;
    const ids = indices as number[];
    const members = ids.map(i => cells[i]);
    if (letter === "G" && !members.some(c => c.tile.edges.includes("prairie"))) return;
    const points = letter === "F"
      ? 13 - adjacentAnimals(members, board).length
      : value([0, 3, 6, 10, 14], members.length);
    patterns.set(ids.reduce((mask, i) => mask | (1 << i), 0), points);
  }
  for (const c of cells) {
    if (letter === "G") pattern([c]);
    for (let d = 0; d < 6; d++) {
      const a = neighbor(c, d), b = neighbor(c, (d + 1) % 6);
      if (letter === "G") pattern([c, a]);
      pattern([c, a, b]);
      if (letter === "G") pattern([c, a, b, neighbor(a, (d + 1) % 6)]);
    }
  }
  return bestDisjoint(cells.length, patterns);
}

function zigZag(run: Cell[]) {
  if (run.length <= 2) return true;
  const byKey = new Set(run.map(key));
  const first = run.find(c => neighbors(c).filter(p => byKey.has(key(p))).length === 1);
  if (!first) return false; // a closed three-fish ring/similar cycle is not the printed zig-zag.
  const walked = new Set([key(first)]), directions: number[] = [];
  let pos: Point = first;
  while (walked.size < run.length) {
    const d = DIRECTIONS.findIndex((_, i) => {
      const k = key(neighbor(pos, i));
      return byKey.has(k) && !walked.has(k);
    });
    if (d < 0) return false;
    pos = neighbor(pos, d);
    walked.add(key(pos));
    directions.push(d);
  }
  const turn = (directions[1] - directions[0] + 6) % 6;
  return (turn === 1 || turn === 5) && directions.every((d, i) => d === directions[i % 2]);
}

function salmon(letter: ExtraLetter, cells: Cell[], board: Index) {
  // The retail clarification evaluates neighbours before removing any of the disqualified fish.
  const valid = cells.filter(c => neighbors(c).filter(n => board.get(key(n))?.animal === "salmon").length <= 2);
  return sum(groups(valid).map(run => {
    if (letter === "E") return zigZag(run) ? value([0, 2, 5, 9, 13, 17, 21], run.length) : 0;
    if (letter === "F") return value([0, 1, 3, 7, 10, 13, 17, 22], run.length) +
      adjacentAnimals(run, board).filter(c => c.animal === "bear").length;
    return value([0, 2, 4, 7, 10, 14], run.length) + run.filter(c => c.tile.edges.includes("river")).length;
  }));
}

function hawks(letter: ExtraLetter, cells: Cell[], board: Index) {
  if (letter === "F") {
    const foxes = [...board.values()].filter(c => c.animal === "fox");
    const count = cells.filter(c => foxes.some(f => {
      const ray = sight(c, f);
      return ray !== null && ray.every(p => {
        const intervening = board.get(key(p))?.animal;
        return intervening !== "hawk" && intervening !== "fox";
      });
    })).length;
    return value([0, 2, 5, 8, 10, 16, 18, 25], count);
  }
  const links: [number, number][] = [];
  cells.forEach((from, i) => {
    for (let j = i + 1; j < cells.length; j++) {
      const ray = sight(from, cells[j]);
      if (!ray || ray.some(p => board.get(key(p))?.animal === "hawk")) continue;
      if (letter === "G" && new Set(ray.flatMap(p => board.get(key(p))?.tile.edges ?? [])).size < 3) continue;
      links.push([i, j]);
    }
  });
  if (letter === "E") {
    const degree = Array<number>(cells.length).fill(0);
    for (const [a, b] of links) { degree[a]++; degree[b]++; }
    return 7 * links.filter(([a, b]) => degree[a] === 1 && degree[b] === 1).length;
  }
  const patterns = new Map(links.map(([a, b]) => [(1 << a) | (1 << b), 1]));
  return value([0, 7, 14, 22, 30], bestDisjoint(cells.length, patterns));
}

function foxes(letter: ExtraLetter, cells: Cell[], board: Index) {
  return sum(cells.map(c => {
    if (letter === "G") {
      const touching = DIRECTIONS.flatMap((_, d) => {
        const tile = board.get(key(neighbor(c, d)));
        return tile ? [edge(tile, (d + 3) % 6)] : [];
      });
      return new Set(touching).size;
    }
    const animals = adjacentAnimals([c], board);
    if (letter === "E") return animals.length === 6 ? 4 : animals.length >= 4 ? 2 : 0;
    // Published card and designer erratum both say four, despite the old rulebook prose.
    return new Set(animals.map(x => x.animal)).size === 2 ? 4 : 0;
  }));
}

export function scoreExtraWildlife(board: Cell[], animal: Animal, letter: ExtraLetter): number {
  const byKey = new Map(board.map(c => [key(c), c]));
  const cells = board.filter(c => c.animal === animal);
  if (animal === "bear") return bears(letter, cells, byKey);
  if (animal === "elk") return elk(letter, cells, byKey);
  if (animal === "salmon") return salmon(letter, cells, byKey);
  if (animal === "hawk") return hawks(letter, cells, byKey);
  return foxes(letter, cells, byKey);
}

/** Concise original descriptions of the 15 printed E–G cards. */
export const EXTRA_WILDLIFE_TEXT: Record<Animal, Record<ExtraLetter, string>> = {
  bear: {
    E: "独居的灰熊若还挨着至少一格没铺地块的空地，每只 3 分。",
    F: "每群至少 3 只的灰熊，若整群周围四种其他动物都有，得 12 分。",
    G: "只算独立的一对灰熊，至少一只在带森林的地块上。1、2、3、4 对及以上分别得 5、12、20、29 分。",
  },
  elk: {
    E: "相连的三只马鹿须弯一次，像半圈；不能是直线和贴紧的三角。1、2、3 组及以上合计得 10、21、33 分。",
    F: "每个三格紧三角形原得 13 分。周围每只有动物的邻格减 1 分，其他马鹿也算。一只鹿只能计入一组。",
    G: "单只、邻接的一对、紧三角形、四格小菱形，分别得 3、6、10、14 分；每组至少一只在带草原的地块上。",
  },
  salmon: {
    E: "鱼群要沿两个交替的斜向排成锯齿，可旋转或镜像。1 至 6 只依次得 2、5、9、13、17、21 分，6 只以上仍是 21 分。",
    F: "每条合法鱼群有 1 至 7 只，依次得 1、3、7、10、13、17、22 分，7 只以上仍是 22 分；周围每只灰熊加 1 分，同一群不重算同只熊。",
    G: "每条合法鱼群有 1 至 5 只，依次得 2、4、7、10、14 分，5 只以上仍是 14 分；这群里每只在带河流的地块上再加 1 分。",
  },
  hawk: {
    E: "两只鹰互相直线相望且各只能看到对方，每对 7 分。",
    F: "数能隔至少一格直线看见赤狐的鹰。1 至 7 只依次得 2、5、8、10、16、18、25 分，7 只以上仍是 25 分。临近的赤狐挡住同线更远的赤狐。",
    G: "两只鹰直线相望，中间的板块至少含三种地形，才算一对。每只只配一对；1、2、3、4 对及以上合计得 7、14、22、30 分。",
  },
  fox: {
    E: "每只赤狐若被 6 只动物围住得 4 分，若有 4 或 5 只得 2 分，其余不得分。",
    F: "每只赤狐周围恰好出现两种动物得 4 分，邻居赤狐也能算一类。",
    G: "只看邻居板块与狐狸所在板块贴边的地形，每种得 1 分，自身地形不计。",
  },
};
