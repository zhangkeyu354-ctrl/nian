import { norm } from "./judge.ts";
import type { View, Move } from "./engine.ts";
type Mind = { hands: string[][]; held: string; seen: number };
export type Memory = Mind[];
// Only public pictures, the previously announced binding and FIFO moves enter this model.
export function observe(mem: Memory, v: View, rand: () => number) {
  if (v.phase === "memo" && v.step === 0)
    return v.hands.map(() => ({
      hands: v.hands.map((h) => h.map((c) => c.name || "")),
      held: "",
      seen: -1,
    }));
  for (const mind of mem) {
    if (mind.seen === v.step) continue;
    mind.seen = v.step;
    if (v.phase === "accept")
      mind.hands[v.to].push(rand() < 0.25 ? "" : mind.held);
    if (v.fly && mind.hands[v.from].length > v.hands[v.from].length)
      mind.held = mind.hands[v.from].shift() || "";
    if (v.phase === "show") mind.held = v.fly?.name || "";
    if (v.phase === "named") mind.held = v.claim;
  }
  return mem;
}
export function bot(
  v: View,
  i: number,
  m: Mind | undefined,
  rand: () => number,
  /** 这局取过的名字：真人撞名会被提醒换一个，电脑自己避开 */
  used: string[] = [],
): Move {
  const remembered = m?.held || "";
  const pick = (list: string[]) => list[Math.floor(rand() * list.length)];
  const invent = () => pick(["爱迟到的", "没睡醒的", "会唱歌的", "戴眼镜的", "爱吃糖的", "走丢的", "忘带伞的", "跑得快的", "不说话的", "爱打扮的", "怕黑的", "刚下班的"]) + pick(["阿姨", "同桌", "老师", "大叔", "队长", "邻居", "表哥", "店长", "司机", "教练", "班长", "奶奶", "画家", "厨师"]);
  let name = invent();
  for (let k = 0; k < 30 && used.includes(norm(name)); k++) name = invent();
  if (used.includes(norm(name))) name += v.step;
  switch (v.phase) {
    case "memo":
      return { type: "READY" };
    case "bind":
      return { type: "BIND", text: name };
    case "choose":
      return {
        type: "TARGET",
        target:
          (i + 1 + Math.floor(rand() * (v.hands.length - 1))) % v.hands.length,
      };
    case "write":
      return {
        type: "SEND",
        text:
          remembered ||
          (v.fly?.edition === "incognito"
            ? name
            : pick(v.fly?.edition === "pop" ? ["磁带", "手机", "蛋糕", "吉他", "游戏手柄", "收音机"] : ["牙刷", "梳子", "水壶", "气球", "雨伞", "苹果"])),
      };
    case "offer":
      return {
        type:
          rand() < (remembered ? (remembered === v.claim ? 0.08 : 0.75) : 0.36)
            ? "DENY"
            : "ACCEPT",
      };
    case "appeal":
      return { type: rand() < 0.5 ? "YES" : "NO" };
    case "judge":
    case "vote":
      return { type: rand() < 0.45 ? "YES" : "NO" };
    default:
      throw Error("现在不用出手");
  }
}
