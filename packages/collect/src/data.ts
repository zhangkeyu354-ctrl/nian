/** 小动物大眼萌（Collect!）的牌：十种动物各 8 张，每局用其中八种，一共 64 张。
 *  规则按 CMON 英文规则书 V1.2 和扩展 Sharp & Shimmer V2，出处和裁定见 docs/collect/规则.md。 */
export const COPIES = 8, TOTAL = 64, MIN = 2, MAX = 5;
export const [CROC, PARROT, CRAB, LION, MONKEY, HERMIT, OCTO, CHAM, PEACOCK, MANTIS] = Array.from({ length: 10 }, (_, i) => i);
export interface Animal { id: string; name: string; /** 这张牌能干什么，一句话 */ power: string; /** 牌面角上的短词 */ tag: string; /** 什么时候起作用 */ when: "打出时" | "一直有效" | "必须做" }
export const ANIMALS: readonly Animal[] = [
  { id: "crocodile", name: "鳄鱼", tag: "叼走", when: "打出时", power: "从任何人的牌列里叼走一张别的牌，塞到一摞牌的最底下。" },
  { id: "parrot", name: "鹦鹉", tag: "猜牌", when: "打出时", power: "先说一种动物，再翻一摞的顶牌。猜中就打出这张，它的本事也能用。猜错就放回任意一摞的顶上。" },
  { id: "crab", name: "螃蟹", tag: "挪位", when: "打出时", power: "把任何人牌列里的一张牌，挪到同一列的别的位置。" },
  { id: "lion", name: "狮子", tag: "七种", when: "一直有效", power: "自己的牌列里有狮子，又凑齐七种动物，就赢下这一轮。不用挨着。" },
  { id: "monkey", name: "猴子", tag: "换位", when: "打出时", power: "让这只猴子和任何牌列里的另一张牌换位置。" },
  { id: "hermit", name: "寄居蟹", tag: "再来", when: "打出时", power: "自己的牌列里有螃蟹，就能再来一回合。寄居蟹自己不算螃蟹。" },
  { id: "octopus", name: "章鱼", tag: "三对", when: "一直有效", power: "自己的牌列里有章鱼，又有三对挨着的、三对各不相同的动物，就赢下这一轮。" },
  { id: "chameleon", name: "变色龙", tag: "百搭", when: "一直有效", power: "可以当成任何一种动物，但学不会别人的本事。一列里出现两只，两只都要塞到一摞牌的最底下。" },
  { id: "peacock", name: "孔雀", tag: "顶替", when: "打出时", power: "把任何牌列里的一张牌塞到一摞的最底下，再翻这一摞的顶牌，顶替它原来的位置。" },
  { id: "mantis", name: "螳螂", tag: "百搭", when: "必须做", power: "可以当成任何一种动物。打出后必须从自己的牌列里拿掉一张，塞到一摞牌的最底下。两只螳螂可以同时在场。" },
];
export const kindOf = (card: number) => Math.floor(card / COPIES);
export const nameOf = (kind: number) => ANIMALS[kind].name;
export interface Opts { /** 孔雀替掉鳄鱼 */ peacock: boolean; /** 螳螂替掉变色龙 */ mantis: boolean; /** 四个人两两一队，对家是队友 */ team: boolean }
export const BASE_OPTS: Opts = { peacock: false, mantis: false, team: false };
/** 这局用哪八种 */
export const poolOf = (o: Pick<Opts, "peacock" | "mantis">) => [o.peacock ? PEACOCK : CROC, PARROT, CRAB, LION, MONKEY, HERMIT, OCTO, o.mantis ? MANTIS : CHAM];
export const isWild = (kind: number) => kind === CHAM || kind === MANTIS;
/** 半冠几枚、整冠几枚；自己攒到两枚半冠，或者拿到整冠，就赢下全场 */
export const HALVES = 3, GOAL = 2;
export const mateOf = (seat: number) => (seat + 2) % 4;
