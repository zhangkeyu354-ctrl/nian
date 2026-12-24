import { TURNS } from "./hex.ts";
import { MAPS, SAMPLES } from "./maps.ts";
import { WORDS } from "./words.ts";
import type { Mode } from "./engine.ts";

type Rand = (n: number) => number;
/** 抽一张最近没玩过的地形，随机转个方向，再另外抽三个起始词，背不出答案。 */
export function deal(mode: Mode, usedMaps: readonly string[], usedWords: readonly string[], rand: Rand) {
  const pool: readonly string[] = [...MAPS[mode], ...SAMPLES[mode]], fresh = pool.map((_, i) => i).filter(i => !usedMaps.includes(mode + i)), list = fresh.length ? fresh : pool.map((_, i) => i);
  const pick = list[rand(list.length)], turn = TURNS[rand(TURNS.length)], map = turn.map(i => pool[pick][i]).join("");
  let left = WORDS.filter(w => !usedWords.includes(w)); if (left.length < 60) left = [...WORDS];
  const words: string[] = [];
  while (words.length < 3) { const w = left[rand(left.length)]; if (!words.some(x => Array.from(x).some(c => w.includes(c)))) words.push(w); }
  return { map, words, mapId: mode + pick };
}
