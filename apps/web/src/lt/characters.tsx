/**
 * 吹牛酒馆的四位酒客（Codex 绘制的复古绘本插画，素材在 public/assets/lt/，原稿在 art-originals/liars-tavern/game/）。
 * 0 猫 / 1 熊猫 / 2 猴子 / 3 老虎 / 4 狮子 / 5 公鸡 / 6 羊 / 7 熊（避开原作里的猪狗牛狐兔）；
 * 六种表情：idle 平常 / think 思考 / smug 得意 / shock 被拆穿 / dead 中毒 / win 赢了。
 */

export type Mood = "idle" | "think" | "smug" | "shock" | "dead" | "win";
export const PATRONS = [
  { id: "cat", name: "猫" }, { id: "panda", name: "熊猫" }, { id: "monkey", name: "猴子" }, { id: "tiger", name: "老虎" },
  { id: "lion", name: "狮子" }, { id: "rooster", name: "公鸡" }, { id: "sheep", name: "羊" }, { id: "bear", name: "熊" },
] as const;

/** 一位酒客的半身像（Codex 绘制，每人 6 种表情） */
export function Patron({ who, mood = "idle", size = 72 }: { who: number; mood?: Mood; size?: number }) {
  const k = ((who % 8) + 8) % 8;
  return <img src={`/assets/lt/patron-${k}-${mood}.webp`} alt="" width={size} height={Math.round(size * 1.11)} className={"lt-patron m-" + mood} draggable={false} />;
}
