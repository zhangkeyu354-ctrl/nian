/**
 * 官方单人模式的 40 张指令卡。数据来自网上转录，seen 的几张对过原图或官方规则书里的图，其余没有原图可对。
 * guests：依次拿的客人，B/R/Y/G 是颜色，? 不限；后面跟 1 或 2 表示不住店，改去下一座或再下一座舞厅。
 * die：要拿的点数，空 = 问号（骰子最多的那种），color = 分数最高的名人对应的彩色骰子。
 * acts：e2 皇帝前进 2 格，gA 推进目标 A，g? 推进进度最少的目标，s 翻一张员工，d1/d2 再送一名舞者；@2 普通和困难才做，@3 只有困难才做。
 * hand：平手时的次序，R 手指向右 = 从左到右，L 手指向左 = 从右到左。
 */
export interface SoloCard { id: number; guests: string; die: number[] | "color"; acts: string; hand: "L" | "R"; seen?: true }
export const SOLO_CARDS: SoloCard[] = [
  { id: 193, guests: "B", die: [1], acts: "g?@3", hand: "R", seen: true },
  { id: 194, guests: "R", die: [2], acts: "e1 gB", hand: "L", seen: true },
  { id: 195, guests: "?", die: [3], acts: "gC", hand: "R", seen: true },
  { id: 196, guests: "Y", die: [4], acts: "e2 gA@2", hand: "L" },
  { id: 197, guests: "G", die: [5], acts: "e3", hand: "R" },
  { id: 198, guests: "R", die: [6], acts: "s gB@3", hand: "L" },
  { id: 199, guests: "B", die: [], acts: "e2 gC", hand: "R" },
  { id: 200, guests: "?", die: [], acts: "gA", hand: "L" },
  { id: 201, guests: "Y", die: [], acts: "e1 s", hand: "R" },
  { id: 202, guests: "R", die: [], acts: "e3 g?@2", hand: "L" },
  { id: 203, guests: "G?", die: [], acts: "gA", hand: "R" },
  { id: 204, guests: "G", die: [], acts: "gB", hand: "L" },
  { id: 205, guests: "B", die: [], acts: "e2 s@2", hand: "R" },
  { id: 206, guests: "Y", die: [], acts: "s e2@2", hand: "L", seen: true },
  { id: 207, guests: "R?", die: [1, 2], acts: "e2 s@3", hand: "R", seen: true },
  { id: 208, guests: "?", die: [3, 4], acts: "e1 gC@3", hand: "L" },
  { id: 209, guests: "G", die: [5, 6], acts: "e1 gA", hand: "R" },
  { id: 210, guests: "B", die: [2, 3], acts: "e4", hand: "L", seen: true },
  { id: 211, guests: "?", die: [4, 5], acts: "gB e2", hand: "R" },
  { id: 212, guests: "Y?", die: [1, 6], acts: "gC", hand: "L" },
  { id: 213, guests: "B", die: [1], acts: "g?@3", hand: "R", seen: true },
  { id: 214, guests: "R2", die: [2], acts: "e1 gB", hand: "L" },
  { id: 215, guests: "?", die: [3], acts: "d1 gC", hand: "R" },
  { id: 216, guests: "Y1", die: [4], acts: "e2 gA@2", hand: "L", seen: true },
  { id: 217, guests: "G", die: [5], acts: "e3 d2@2", hand: "R", seen: true },
  { id: 218, guests: "R", die: [6], acts: "s gB@3", hand: "L", seen: true },
  { id: 219, guests: "B", die: [], acts: "e2 gC", hand: "R" },
  { id: 220, guests: "?", die: [], acts: "d1 gA", hand: "L" },
  { id: 221, guests: "Y", die: [], acts: "e1 s", hand: "R" },
  { id: 222, guests: "R", die: [], acts: "e3 g?@2", hand: "L" },
  { id: 223, guests: "G?", die: [], acts: "d2 gA", hand: "R" },
  { id: 224, guests: "G", die: [], acts: "gB", hand: "L" },
  { id: 225, guests: "B1", die: [], acts: "e2 s@2", hand: "R" },
  { id: 226, guests: "Y", die: [], acts: "s e2@2", hand: "L" },
  { id: 227, guests: "R?", die: [1, 2], acts: "e2 s@3", hand: "R" },
  { id: 228, guests: "?1", die: [3, 4], acts: "d1 gC@3", hand: "L" },
  { id: 229, guests: "G", die: [5, 6], acts: "e1 gA", hand: "R" },
  { id: 230, guests: "B", die: "color", acts: "e4 d1@3", hand: "L" },
  { id: 231, guests: "?", die: "color", acts: "gB e2", hand: "R" },
  { id: 232, guests: "Y?1", die: "color", acts: "gC", hand: "L" },
];
export const LEOPOLD = SOLO_CARDS.filter(c => c.id <= 212).map(c => c.id), ELISABETH = SOLO_CARDS.filter(c => c.id > 212).map(c => c.id);
export const soloCard = (id: number) => SOLO_CARDS.find(c => c.id === id)!;

export type SoloHotelId = "couture" | "stars" | "sushi" | "toll";
/** 开「各家酒店」时，对手专用的四家酒店。 */
export const SOLO_HOTELS: { id: SoloHotelId; name: string; en: string; text: string }[] = [
  { id: "couture", name: "高定酒店", en: "Hautel Couture", text: "对手开局就有 3 位 5 到 7 分的贵客坐着，房间也留好了。每种骰子上放着 1 份餐饮，你拿那里的骰子时，要把它端给对手的客人。点单上齐，对手立刻得分并让客人入住。" },
  { id: "stars", name: "九星客栈", en: "Nine Stars Inn", text: "对手每推进一次目标，就得 1 颗星，最多 9 颗。你每住满一层或一列，就摘掉它 1 颗。皇帝来访后，它有 1 到 3 颗得 5 分，4 到 6 颗得 10 分，7 颗以上得 15 分。" },
  { id: "sushi", name: "寿司度假村", en: "Sushi Resort", text: "对手酒店里有 6 间房带齿轮。住进去后，齿轮跑到队伍最左边的客人身上。你接这位客人要多付 1 克朗，对手接走他，或他排到最右边，对手得 8 分。" },
  { id: "toll", name: "收费桥酒店", en: "Toll Bridge Hotel", text: "对手每拿 1 颗骰子，就在那个点数留 1 个收费牌。你用有收费牌的点数要多付 1 克朗，对手按牌数得分，然后拿走 1 个。你身无分文又到处都要收费时，扣 5 分，这回合免费。" },
];
export const soloHotel = (id: string) => SOLO_HOTELS.find(h => h.id === id)!;
export const SOLO_LEVEL = ["", "容易", "普通", "困难"];
