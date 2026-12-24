/** 谁写卡、谁有数字。引擎和网页共用，单独放是为了网页不用把题库也打包进去。 */
interface Table {
  captain: number;
  players: readonly unknown[];
  options: { naming?: boolean };
}
/** 这一轮要写卡、要翻卡的座位。点名翻牌照原版：4–8 人队长也写也翻，9 人队长没有数字。 */
export function answerersND(t: Table): number[] {
  const all = t.players.map((_, i) => i);
  return t.options.naming && all.length <= 8
    ? all
    : all.filter((i) => i !== t.captain);
}
