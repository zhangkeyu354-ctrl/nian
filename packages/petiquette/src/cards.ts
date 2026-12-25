/** 45 张肖像牌：3 种动物 × 3 顶帽子 × 5 个数字，各一张。编号 = 动物×15 + 帽子×5 + 数字−1。 */
export const ANIMALS = ["dog", "cat", "bird"] as const, HATS = ["red", "blue", "yellow"] as const;
export type Animal = (typeof ANIMALS)[number];
export type Hat = (typeof HATS)[number];
export const ANIMAL_NAME: Record<Animal, string> = { dog: "狗", cat: "猫", bird: "鸟" };
export const HAT_NAME: Record<Hat, string> = { red: "红帽", blue: "蓝帽", yellow: "黄帽" };
export const DECK = 45;
export const cardId = (animal: number, hat: number, num: number) => animal * 15 + hat * 5 + num - 1;
export const face = (id: number) => { const a = Math.floor(id / 15), h = Math.floor(id / 5) % 3; return { a, h, num: id % 5 + 1, animal: ANIMALS[a], hat: HATS[h] }; };
export const isCard = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < DECK;
export const cardName = (id: number) => { const f = face(id); return `${HAT_NAME[f.hat]}${ANIMAL_NAME[f.animal]} ${f.num}`; };
/** 从规则书里的写法（dog-red-2）换成编号，测试对照资料用 */
export const parse = (s: string) => { const [a, h, n] = s.split("-"); return cardId(ANIMALS.indexOf(a as Animal), HATS.indexOf(h as Hat), Number(n)); };
