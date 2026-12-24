/** 复仇版各页共用的小东西。头像、倒计时、宽屏判断和普通版是同一份。 */
import { CARD_TEXT, FLIP7_BONUS, isPick, numValue, preview, roundPoints, signed, type Card, type Choice, type FVView, type PickCard, type Status } from "../../../../packages/flip7-vengeance/src/index.ts";
import type { useFVRoom } from "./fv-net.ts";

export { AV, Ring, short, useLeft, useWide } from "../fl/common.tsx";
export type Room = ReturnType<typeof useFVRoom>;
export const STAGE = "/assets/fv/stage/";
/** 七道门的灯色，和 scripts/flip7-stage/stage.py 里复仇版的 COL 一致 */
export const ARCH = ["#8fe05a", "#d3e04a", "#ffc93c", "#ff962e", "#ff5a2a", "#ff2c48", "#ffb0c8"];
export const STATUS: Record<Status, string> = { active: "在场", stayed: "停牌", bust: "爆牌", flip7: "FLIP 7" };
export const sortLine = (l: Card[]) => [...l].sort((a, b) => numValue(a) - numValue(b));
/** 分数：负数用真正的减号 */
export const pts = (n: number) => (n < 0 ? "−" + -n : String(n));

/** 挑了这些牌之后，每个受影响的人会怎样 */
export interface Fate { seat: number; text: string; tone: "up" | "down" | "bust" | "seven" }
export function fateOf(v: FVView, card: PickCard, picks: Choice[]): Fate[] {
  const after = preview(v.players, v.me, card, picks), who = [...new Set([...(card === "steal" ? [v.me] : []), ...picks.map((p) => p.seat)])];
  return who.map((seat) => {
    const a = v.players[seat], b = after[seat], x = roundPoints(a, v.brutal), y = roundPoints(b, v.brutal);
    if (b.status === "bust") return { seat, text: "爆牌", tone: "bust" };
    if (b.status === "flip7") return { seat, text: `凑满 7 张，${pts(y)} 分`, tone: "seven" };
    return { seat, text: `${pts(x)} → ${pts(y)} 分`, tone: y < x ? "down" : "up" };
  });
}
export const toolOf = (v: FVView) => (v.pending && v.pending.type !== "REVENGE" && isPick(v.pending.card) && (v.pending.type === "PICK" || v.pending.options.includes(v.me)) ? v.pending.card : null);

export function Rules({ open }: { open?: boolean }) {
  return (
    <details className="fl-panel fl-rules" open={open}>
      <summary>怎么玩</summary>
      <ol>
        <li>轮到你时选：<b>要牌</b>（翻一张）或<b>停牌</b>（本轮不再翻）。翻到和自己面前<b>重复的数字</b>就爆牌。</li>
        <li>凑满 <b>7 张数字牌</b> = FLIP 7：本轮立刻结束，你额外 +{FLIP7_BONUS} 分。</li>
        <li><b>停了牌也不安全</b>：只要没爆牌，别人照样能偷你、换你、塞你减分牌，也能逼你再翻。</li>
        <li>翻到<b>减分牌</b>或<b>行动牌</b>，交给任意一位没爆牌的人，也可以留给自己。拿到行动牌的人必须照做。</li>
      </ol>
      <h3>五种行动牌（各 2 张）</h3>
      <ul>
        <li><b>再来一张</b>：{CARD_TEXT.one}。</li><li><b>翻四张</b>：{CARD_TEXT.four}。翻出的减分牌和行动牌先放一边，四张翻完没爆再一张张处理。</li>
        <li><b>交换</b>：{CARD_TEXT.swap}。</li><li><b>偷牌</b>：{CARD_TEXT.steal}。</li><li><b>弃牌</b>：{CARD_TEXT.toss}。</li>
      </ul>
      <h3>三张特殊数字（各 1 张）</h3>
      <ul><li><b>归零</b>：{CARD_TEXT.n0}。</li><li><b>倒霉 7</b>：{CARD_TEXT.u7}。</li><li><b>幸运 13</b>：{CARD_TEXT.l13}。</li></ul>
      <h3>算分</h3>
      <p>数字相加；有 <b>÷2</b> 先减半，舍去小数；再减去 −2 到 −10 的减分牌，最低 0 分；FLIP 7 再 +{FLIP7_BONUS}。爆牌 0 分。有人到目标分，总分最高的人获胜，并列就加赛一轮。</p>
      <h3>残酷模式</h3>
      <p>本轮分数可以是负的；爆了牌的人也能被塞减分牌；凑满 7 张时，可以自己 +{FLIP7_BONUS}，也可以让别人 {signed(-FLIP7_BONUS)}。</p>
      <p className="fl-small">牌堆 108 张：13 有 13 张、12 有 12 张……1 有 1 张（其中一张 7 是倒霉 7，一张 13 是幸运 13），归零 1 张，减分牌 6 张，行动牌 10 张。牌堆不会每轮重洗。</p>
    </details>
  );
}
