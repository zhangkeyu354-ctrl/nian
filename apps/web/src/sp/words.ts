import { dog, trick, type LogEntry } from "../../../../packages/spots/src/index.ts";
/** 记录里的一行话；不值得说的返回空 */
export function describe(e: LogEntry, names: string[], me: number) {
  const n = e.seat === -1 ? "Aila" : e.seat === me ? "你" : names[e.seat];
  const dogs = () => e.cards!.map((c) => dog(c).zh).join("、");
  switch (e.type) {
    case "TRICK": return `${n}做「${trick(e.trick!).zh}」` + (e.n ? `，拿走板上 ${e.n} 根骨头` : "");
    case "REROLL": return `${n}花 1 根骨头重掷，掷出 ${e.dice!.join("、")}`;
    case "PLACE": {
      if (!e.targets) return "";
      const on = e.targets.filter((t) => typeof t === "object").length, bury = e.n ?? 0, drop = e.targets.filter((t) => t === "discard").length;
      return `${n}掷出 ${e.dice!.join("、")}：` + ([on ? `放好 ${on} 颗` : "", bury ? `埋了 ${bury} 颗` : "", drop ? `${drop} 颗不要` : ""].filter(Boolean).join("，") || "没有能放的");
    }
    case "BUST": return `${n}爆院了！丢掉 ${e.dice?.length ?? 0} 颗骰子`;
    case "SCORE": return `${n}完成 ${e.cards!.length} 只狗：${dogs()}`;
    case "TREATS": return `${n}拿到 ${e.n} 根骨头`;
    case "DRAW": return `${n}领到新狗：${dogs()}`;
    case "RESET": return e.tile! >= 0 ? "把戏板全部翻回，没用过的那块放上 1 根骨头" : "把戏板全部翻回";
    case "DIG": return `${n}刨了 ${e.n} 次坑`;
    case "TROT": return `${n}挪动了一颗骰子`;
    case "AILA": return e.text === "flip" ? `Aila 掷出 ${e.dice![0]}，用掉第 ${e.tile! + 1} 块把戏${e.n ? `，拿走 ${e.n} 根骨头` : ""}` : e.text === "score" ? `Aila 掷出 ${e.dice![0]}，第 ${e.tile! + 1} 块已经用过，她完成 1 只狗` : "Aila 用 2 根骨头换来 1 只狗";
    case "WIN": return `${n}完成了第 6 只狗！`;
    default: return "";
  }
}
