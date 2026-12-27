import { cards } from "./data.ts";
const from =
  "蘋貓魚傘鍋鏡燈鋼筆風龜鐘飯麵鑰湯禮隻鳥發頭紙氣車壺絲錘雙紅針電雞髮機帶樂聲夾櫃郵話門籃膠書臉錄黃綠螢幕蠟燭遊戲體麥克搖滾畫彈鐵險錶繩褲襪靴環膚齒鳥兒飛單筒爐盤計鴨鴿圍條餅乾貝鍵鞦韆飛機單燙發錄攝臺幣葉萬燈風過場鈴車鉛蓋塊掛凳淨燒衝墊聽後鹽樂圓";
const to =
  "苹猫鱼伞锅镜灯钢笔风龟钟饭面钥汤礼只鸟发头纸气车壶丝锤双红针电鸡发机带乐声夹柜邮话门篮胶书脸录黄绿荧幕蜡烛游戏体麦克摇滚画弹铁险表绳裤袜靴环肤齿鸟儿飞单筒炉盘计鸭鸽围条饼干贝键秋千飞机单烫发录摄台币叶万灯风过场铃车铅盖块挂凳净烧冲垫听后盐乐圆";
const map = new Map([...from].map((v, i) => [v, to[i]]));
export const norm = (s: string) =>
  Array.from(
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s\p{P}\p{Cf}]/gu, "")
      .replace(
        /^一[个個把只隻张張条條顶頂颗顆件枚双雙支根块塊本台副盏棵辆輛盒卷架对對串管瓶杯]/u,
        "",
      ),
    (x) => map.get(x) ?? x,
  ).join("");
const words = cards.map(
  (c) => new Set([c.name, ...c.aliases].filter(Boolean).map(norm)),
);
const named = (editions: string[]) =>
  new Set(words.flatMap((a, i) => (editions.includes(cards[i].edition) ? [...a] : [])));
// 只和这一局牌库里的别的牌比：基础版没有“相机”，说了相机就该由人判断
const known: Record<string, Set<string>> = {
  base: named(["base"]),
  pop: named(["pop"]),
  mixed: named(["base", "pop"]),
};
export function judge(
  index: number,
  claim: string,
  history: string[],
  used: string[],
  mode: string,
  spoken: boolean,
  timeout: boolean,
  library: string = cards[index].edition,
) {
  if (timeout) return false;
  if (spoken) return null;
  const word = norm(claim);
  if (cards[index].edition !== "incognito")
    return words[index].has(word) ? true : known[library].has(word) ? false : null;
  if (mode === "mustRename" && history.includes(word)) return false;
  if (mode !== "fixed") return null;
  return history[0] === word ? true : used.includes(word) ? false : null;
}
export const majority = (votes: number[]) =>
  votes.filter((v) => v === 1).length >= votes.filter((v) => v === -1).length;
