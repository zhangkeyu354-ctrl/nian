/**
 * 吹牛酒馆的四位酒客（Codex 绘制的复古绘本插画，素材在 public/assets/lt/，原稿在 art-originals/liars-tavern/game/）。
 * 0 红头巾姑娘 / 1 大胡子 / 2 红发瘦子 / 3 秃顶胖子；
 * 六种表情：idle 平常 / think 思考 / smug 得意 / shock 被拆穿 / dead 中毒 / win 赢了。
 */

export type Mood = "idle" | "think" | "smug" | "shock" | "dead" | "win";
export const PATRONS = [
  { id: "scarf", name: "红头巾" },
  { id: "beard", name: "大胡子" },
  { id: "ginger", name: "红毛" },
  { id: "baldy", name: "秃顶胖子" },
] as const;

/** 一位酒客的半身像（Codex 绘制，每人 6 种表情） */
export function Patron({ who, mood = "idle", size = 72 }: { who: number; mood?: Mood; size?: number }) {
  const k = ((who % 4) + 4) % 4;
  return <img src={`/assets/lt/patron-${k}-${mood}.webp`} alt="" width={size} height={Math.round(size * 1.11)} className={"lt-patron m-" + mood} draggable={false} />;
}
