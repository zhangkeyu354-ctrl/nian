import { FRUITS, type Card, type Fruit, type Mode } from "./data.ts";

/** 每个座位明牌堆最上面那张；没有就是 null */
export type Tops = readonly (Card | null)[];
export type Why =
  | { code: "five"; fruit: Fruit }
  | { code: "counts"; counts: Partial<Record<Fruit, number>> }
  | { code: "smiles"; color: number }
  | { code: "pig" | "same" | "singer" | "none" }
  | { code: "likes" | "hates"; animal: "elephant" | "monkey" }
  | { code: "match"; share: ("fruit" | "hue" | "instrument")[] };
/** ok：能不能按。seats：要点亮的是哪几个座位的牌。why：讲给玩家听的原因 */
export type Verdict = { ok: boolean; why: Why; seats: number[] };

const where = (tops: Tops, test: (c: Card) => boolean) => tops.flatMap((c, i) => (c && test(c) ? [i] : []));
const NONE: Verdict = { ok: false, why: { code: "none" }, seats: [] };

function classic(tops: Tops): Verdict {
  const counts: Partial<Record<Fruit, number>> = {};
  for (const c of tops) if (c?.kind === "count") counts[c.fruit] = (counts[c.fruit] ?? 0) + c.n;
  const fruit = FRUITS.find(f => counts[f] === 5);
  return fruit ? { ok: true, why: { code: "five", fruit }, seats: where(tops, c => c.kind === "count" && c.fruit === fruit) } : { ok: false, why: { code: "counts", counts }, seats: [] };
}
function junior(tops: Tops): Verdict {
  for (const c of tops) {
    if (c?.kind !== "clown" || !c.happy) continue;
    const seats = where(tops, x => x.kind === "clown" && x.happy && x.color === c.color);
    if (seats.length > 1) return { ok: true, why: { code: "smiles", color: c.color }, seats };
  }
  return NONE;
}
const LOATHES = { elephant: "strawberry", monkey: "lime" } as const;
/** 顺序不能换：不爱吃的一出现，别的都不算 */
function extreme(tops: Tops): Verdict {
  const animal = (a: string) => where(tops, c => c.kind === "animal" && c.animal === a), fruit = (f: Fruit) => where(tops, c => c.kind === "mix" && c.fruits.includes(f)), mixes = where(tops, c => c.kind === "mix");
  const here = (["elephant", "monkey"] as const).filter(a => animal(a).length);
  for (const a of here) if (fruit(LOATHES[a]).length) return { ok: false, why: { code: "hates", animal: a }, seats: [...animal(a), ...fruit(LOATHES[a])] };
  if (animal("pig").length) return { ok: true, why: { code: "pig" }, seats: animal("pig") };
  const key = (i: number) => [...(tops[i] as Extract<Card, { kind: "mix" }>).fruits].sort().join();
  for (const i of mixes) { const seats = mixes.filter(j => key(j) === key(i)); if (seats.length > 1) return { ok: true, why: { code: "same" }, seats }; }
  if (here.length && mixes.length) return { ok: true, why: { code: "likes", animal: here[0] }, seats: [...animal(here[0]), ...mixes] };
  return NONE;
}
function party(tops: Tops): Verdict {
  const singer = where(tops, c => c.kind === "singer"); if (singer.length) return { ok: true, why: { code: "singer" }, seats: singer };
  for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++) {
    const a = tops[i], b = tops[j]; if (a?.kind !== "band" || b?.kind !== "band") continue;
    const share = (["fruit", "hue", "instrument"] as const).filter(k => a[k] === b[k]);
    if (share.length > 1) return { ok: true, why: { code: "match", share }, seats: [i, j] };
  }
  return NONE;
}
const JUDGES: Record<Mode, (tops: Tops) => Verdict> = { classic, junior, extreme, party };
export const judge = (mode: Mode, tops: Tops) => JUDGES[mode](tops);
