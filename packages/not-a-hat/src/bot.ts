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
): Move {
  const remembered = m?.held || "";
  const name =
    ["阿姨", "小明", "同桌", "老师", "大叔", "队长", "邻居", "小白"][i] +
    v.step;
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
            : ["牙刷", "游戏手柄", "梳子", "水壶", "气球"][
                Math.floor(rand() * 5)
              ]),
      };
    case "offer":
      return {
        type:
          rand() < (remembered ? (remembered === v.claim ? 0.08 : 0.75) : 0.48)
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
