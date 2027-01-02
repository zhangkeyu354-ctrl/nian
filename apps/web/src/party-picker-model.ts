// Seat bounds and bot availability come from this running server's party:sync snapshot,
// not the ordinary hall's advertised bounds. Never give spectators or bots human seats.
import { CA_LIMITS, CA_EXPANSION_MAX } from "../../../packages/shared/src/ca-protocol.ts";

export interface PartyPickerGame { game: string; min: number; max: number; bots: boolean }
export interface PartyPickerName { title: string; en?: string; aliases?: readonly string[] }
export type PartySeatFilter = "all" | "here" | 2 | 3 | 4 | "many";
type Fit = { rank: 0 | 1 | 2 | 3; note: string; kind: "ready" | "bots" | "limited" };

export function canSeatHumans(g: PartyPickerGame, n: number): boolean {
  // Kariba solo seats 2–5; teams are exactly 4, 6 or 8 (kariba/src/index.ts, copiesFor).
  return Number.isInteger(n) && n >= g.min && n <= g.max && !(g.game === "kb" && n === 7);
}
export function supportsSeatFilter(g: PartyPickerGame, f: PartySeatFilter, here: number): boolean {
  if (f === "all") return true;
  if (f !== "many") return canSeatHumans(g, f === "here" ? here : f);
  for (let n = Math.max(5, g.min); n <= g.max; n++) if (canSeatHumans(g, n)) return true;
  return false;
}
export function canFillWithBots(g: PartyPickerGame, humans: number): boolean {
  return humans > 0 && humans < g.min && g.bots && (g.game !== "dbd" || humans === 1);
}
export function seatRange(g: PartyPickerGame): string {
  if (g.game === "ca" && g.max === CA_EXPANSION_MAX) return `1–${CA_LIMITS.max} 人，扩展至 ${g.max} 人`;
  if (g.game === "kb" && g.max === 8) return "2–5、6、8 人";
  return (g.min === g.max ? String(g.min) : `${g.min}–${g.max}`) + " 人";
}
export function humanFit(g: PartyPickerGame, n: number, hypothetical = false): Fit {
  if (canSeatHumans(g, n)) {
    // Distinguish an option the host must enable from editions the adapter selects.
    // See party-adapters/{ca,rk,ll,kb,hw}.ts, and threshold/src/site-editions.ts.
    const variant = g.game === "ca" && n > CA_LIMITS.max ? "需开扩展地块"
      : g.game === "rk" && n > 4 ? "自动选扩展版"
      : g.game === "ll" && n > 6 ? "自动选多人版"
      : g.game === "hw" && n > 8 ? "自动选双票玩法"
      : g.game === "kb" && n > 5 ? "需玩组队模式"
      : g.game === "ek" && n > 5 ? "可选派对版"
      : undefined;
    return { rank: 0, kind: "ready", note: variant ?? (hypothetical ? `${n} 人可玩` : "人数合适") };
  }
  if (g.game === "kb" && n === 7) return { rank: 3, kind: "limited", note: "7 人不能同时开局" };
  if (n > g.max) return { rank: 2, kind: "limited", note: `余 ${n - g.max} 人候场` };
  if (canFillWithBots(g, n)) return { rank: 1, kind: "bots", note: "可加人机" };
  return { rank: 3, kind: "limited", note: `还差 ${Math.max(0, g.min - n)} 人` };
}
// Verified alternate names for titles without `en` in GameHall, from the site's
// rule-sources/catalog.ts and splendor-pokemon package. Others use the existing catalogue.
const names: Record<string, readonly string[]> = {
 wft:["Wandering Towers","巫师飞塔","飞塔巫师","巫师","塔","药水","魔法","记忆"],
 moa:["Modern Art","现代艺术","拍卖","竞拍","画廊","画家","暗标","当代美术馆"],
 sky:["Sky Team","天空小队","天合小队","飞机","降落","机长","两人","合作","闯关"],
 ed:["Eternal Decks","永恒卡组","永恆牌","永恒牌组","合作","闯关","エターナルデックス"],
 ct:["CATAN","Catan","Settlers of Catan","卡坦","卡坦島","卡坦岛拓荒者","拓荒","カタン","카탄"], gd:["掼牌","惯蛋","贯蛋","掼蛋","淮安跑得快","Guandan","Guan Dan","摜蛋","升级","炸弹"], mb:["Mindbug","奪心魔蟲","夺心虫","夺心蟲","魔虫","怪兽","对战","マインドバグ"], dy:["Collect!","小动物","大眼萌","大眼睛","动物","凑动物","コレクト","컬렉트"], fv:["Flip 7 With a Vengeance","复仇","翻七","翻牌七","互坑"], fc:["First Contact","第一次接触","外星人","星文","学语言","古埃及","猜词"], bw:["Millions of Dollars","百萬美金","抢银行","劫案","谈判","分赃","吹牛"], mq:["Mascarade","假面舞会","假面舞會","化妝舞會","吹牛","面具","换面具"], mz:["That's Not a Hat","这不是帽子","送礼物","记忆"], hg:["Halli Galli","心脏病","德國心臟病","抢铃","搶鈴","按铃","拍铃","水果","할리갈리","ハリガリ"], clever:["Ganz schön clever","That's Pretty Clever","快可聪明","很聪明","狐狸快车","骰子","连锁"], fn:["CuBirds","方鳥","小鸟","鸟","鸟群","罗宾","キューバード","모아보새"], mt:["Muffin Time","吸爆鬆餅","松饼时间","松饼","鬆餅","머핀타임","asdfmovie"], tg:["The Gang","紙牌幫","德州扑克","德州","扑克","梭哈","奥马哈","金库","抢银行","ザ・ギャング"], tt:["Take Time","時序謎局","时钟","钟","解谜","默契","幻影","Mirage","テイクタイム"], wl:["Forest Shuffle","Mischwald","森林洗牌","フォレストシャッフル","森林","种树","动物"], bb:["Bomb Busters","炸彈剋星","拆弹","拆炸弹","炸弹","剪线","ボムバスターズ"], pq:["Petiquette","Oink","动物礼仪","宠物礼仪","帽子","狗猫鸟","默契","ペチケット"], gc:["Good Cop Bad Cop","Good Cop","好警察坏警察","无间道","無間風雲","警察","卧底","内鬼"], ld:["Landmarks","神秘導語","地标","導語","寻宝","荒岛","猜词"], lv:["Las Vegas","Las Vegas Royale","赌城","骰子赌场","豪华版","拉斯维加斯皇家","ラスベガス"], mi:["Miams","Yums","水果串","美味果串","仓鼠","ミアムズ"], ab:["Abraca What","Abracada What","阿布拉卡达布拉","魔法师","出包"], aw:["Abraca Who","出包魔法师2","出包魔法师续作","我是谁","幽灵宅邸"], ag:["Agricola","農家樂","农家乐","農場主","农庄"], gh:["Grand Austria Hotel","奧地利大飯店","大饭店","华尔兹"], we:["Werewords","狼人猜词","狼人真言"], rt:["大富翁","Monopoly","Rich","强手棋"], ca:["Cascadia"], hm:["Harmonies"], lc:["La Cuenta","结账","AA"], az:["Azul","花砖","瓷砖物语"], ek:["Exploding Kittens"], ll:["Love Letter","情書"],
 pkm:["Pokémon Splendor","Splendor Pokémon","宝可梦版璀璨宝石","寶可夢版璀璨寶石","璀璨宝石宝可梦版"],
 scout:["SCOUT"], tp:["Telestrations","傳情畫意"], fa:["A Fake Artist Goes to New York"],
 xb:["9upper","9upper 瞎掰王"], dbd:["Dead by Daylight"], cs:["Deception","犯罪現場"],
 sd:["璀璨宝石对决版"], gm:["璀璨宝石经典版"],
};
const fold = (v: string) => v.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"");
export function matchPartyTitle(g: PartyPickerGame, name: PartyPickerName, query: string): boolean {
  const q = fold(query);
  return !query.trim() || !!q && [name.title, name.en ?? "", ...(name.aliases ?? []), ...(names[g.game] ?? []), g.game].some(v => fold(v).includes(q));
}
