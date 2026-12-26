/** 四种玩法的牌。份数的出处见 docs/halli-galli/最终方案.md 第 2、12 节。 */
export const MODES = {
  classic: { name: "经典", max: 6 },
  junior: { name: "小丑", max: 4 },
  extreme: { name: "极限", max: 6 },
  party: { name: "音乐派对", max: 4 },
} as const;
export type Mode = keyof typeof MODES;
export const MIN = 2;

export const FRUITS = ["banana", "strawberry", "lime", "plum"] as const;
export type Fruit = (typeof FRUITS)[number];
export const FRUIT_NAME: Record<Fruit, string> = { banana: "香蕉", strawberry: "草莓", lime: "青柠", plum: "李子" };
export const HUES = ["red", "yellow", "green"] as const;
export const INSTRUMENTS = ["guitar", "saxophone", "drums"] as const;
export const CLOWN_COLORS = 8;
/** 经典：每种水果画 1、2、3、4、5 个的各有几张 */
export const CLASSIC_COPIES = [5, 3, 3, 2, 1] as const;

export type Card =
  | { kind: "count"; fruit: Fruit; n: number }
  | { kind: "clown"; color: number; happy: boolean }
  | { kind: "mix"; fruits: Fruit[] }
  | { kind: "animal"; animal: "monkey" | "elephant" | "pig" }
  | { kind: "band"; fruit: Exclude<Fruit, "plum">; hue: (typeof HUES)[number]; instrument: (typeof INSTRUMENTS)[number] }
  | { kind: "singer" };

const times = <T>(n: number, make: () => T): T[] => Array.from({ length: n }, make);

function classic(): Card[] {
  return FRUITS.flatMap(fruit => CLASSIC_COPIES.flatMap((copies, i) => times(copies, () => ({ kind: "count" as const, fruit, n: i + 1 }))));
}
function junior(): Card[] {
  return times(CLOWN_COLORS, () => 0).flatMap((_, color) => times(7, () => 0).map((_, i) => ({ kind: "clown" as const, color, happy: i < 6 })));
}
/** 1 种和 2 种水果的组合各 4 张，3 种水果的组合各 6 张，另加猴 3、象 3、猪 2 */
function extreme(): Card[] {
  const sets = Array.from({ length: 14 }, (_, i) => FRUITS.filter((_, b) => (i + 1) >> b & 1));
  const animals = (["monkey", "elephant", "pig"] as const).flatMap((animal, i) => times([3, 3, 2][i], () => ({ kind: "animal" as const, animal })));
  return [...sets.flatMap(fruits => times(fruits.length === 3 ? 6 : 4, () => ({ kind: "mix" as const, fruits }))), ...animals];
}
function party(): Card[] {
  const band = (["banana", "strawberry", "lime"] as const).flatMap(fruit => HUES.flatMap(hue => INSTRUMENTS.flatMap(instrument => times(2, () => ({ kind: "band" as const, fruit, hue, instrument })))));
  return [...band, ...times(2, () => ({ kind: "singer" as const }))];
}
/** 牌的编号就是它在这里的位置 */
export const DECKS: Record<Mode, readonly Card[]> = { classic: classic(), junior: junior(), extreme: extreme(), party: party() };
