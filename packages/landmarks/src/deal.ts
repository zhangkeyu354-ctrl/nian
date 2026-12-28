import { TURNS } from "./hex.ts";
import { MAPS, SAMPLES } from "./maps.ts";
import { WORDS } from "./words.ts";
import { usesDoubleAmulets, type AmuletMode, type Mode } from "./engine.ts";

type Rand = (n: number) => number;
/** 自定义变体只把原地图的一处空地变成第二枚护身符，其他地形和原图完全不动。 */
export function addIslandAmulet(map: string, rand: Rand): string {
  const cells = Array.from(map), free = cells.flatMap((c, i) => c === "." ? [i] : []);
  if (cells.filter(c => c === "a").length !== 1 || !free.length) throw Error("双护身符变体的地图有误");
  const second = free[rand(free.length)];
  if (second === undefined) throw Error("双护身符变体的地图有误");
  cells[second] = "a";
  return cells.join("");
}
/** 抽一张最近没玩过的地形，随机转个方向，再另外抽三个起始词，背不出答案。 */
export function deal(mode: Mode, usedMaps: readonly string[], usedWords: readonly string[], rand: Rand, amuletMode: AmuletMode = "official") {
  const pool: readonly string[] = [...MAPS[mode], ...SAMPLES[mode]], fresh = pool.map((_, i) => i).filter(i => !usedMaps.includes(mode + i)), list = fresh.length ? fresh : pool.map((_, i) => i);
  const pick = list[rand(list.length)], turn = TURNS[rand(TURNS.length)], map = turn.map(i => pool[pick][i]).join("");
  let left = WORDS.filter(w => !usedWords.includes(w)); if (left.length < 60) left = [...WORDS];
  const words: string[] = [];
  while (words.length < 3) { const w = left[rand(left.length)]; if (!words.some(x => Array.from(x).some(c => w.includes(c)))) words.push(w); }
  return { map: usesDoubleAmulets({ mode, amuletMode }) ? addIslandAmulet(map, rand) : map, words, mapId: mode + pick };
}
