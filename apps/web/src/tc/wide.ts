/** 电脑大屏的排版计算：左边三列牌，右边大家的水果，按剩余空间把牌放到最大 */
import { useEffect, useState } from "react";

/** 和 tucano.css 里 .tc-table.wide 的使用条件一致（矮窗口走横屏手机那套） */
export const WIDE_QUERY = "(min-width: 900px) and (min-height: 561px)";
const RATIO = 271 / 144;
/** 右边的牌只露上面六成多（计分表和果子的脸），省下的高度用来放大。和 tucano.css 里的 aspect-ratio 一致 */
export const SIDE_RATIO = 1.2;
export const TIGHT_RATIO = 0.95;
/** 叠着的牌每张露出多少：两排计分数字到 42% 为止，留一点边 */
export const WIDE_STEP = 0.43;
export const WIDE_PAD = 8;
export const WIDE_STACK_GAP = 8;
const COL_GAP = 18;
/** 卡面原图不大，再放大就糊了 */
const MAX_COL = 210;
/** 最小的窗口、水果又最多时，右边的牌缩到这么小为止 */
const MIN_SIDE = 19;

export function useWide() {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(WIDE_QUERY).matches);
  useEffect(() => {
    const m = window.matchMedia?.(WIDE_QUERY);
    if (!m) return;
    const on = () => setWide(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

/** 三列各有几张 → 牌宽、每叠最多几张。一叠最多几张逐个试，取牌最大的；一样大时少折叠 */
export function fitColumns(lengths: number[], boxW: number, boxH: number) {
  const longest = Math.max(1, ...lengths);
  // 上面留 4，下面留给「几张」和选中时的上移
  const h = boxH - 4 - 30 - WIDE_PAD * 2;
  let best = { cw: 0, rows: longest };
  for (let rows = longest; rows >= 1; rows--) {
    const stacks = lengths.map((n) => Math.max(1, Math.ceil(n / rows)));
    const total = stacks.reduce((a, b) => a + b, 0);
    const gaps = stacks.reduce((a, b) => a + (b - 1) * WIDE_STACK_GAP + WIDE_PAD * 2, 0) + COL_GAP * (lengths.length - 1) + 12;
    const cw = Math.floor(Math.min(MAX_COL, (boxW - gaps) / total, h / (RATIO * (1 + WIDE_STEP * (rows - 1)))));
    if (cw > best.cw) best = { cw, rows };
  }
  return { cw: Math.max(48, best.cw), rows: best.rows, fits: best.cw >= 48 };
}

/** 右边：每个对手有几种水果、我有几种 → 对手和我的牌宽，保证大家的牌都不用滚动就能看全 */
export function fitSide(opps: number[], mine: number, sideW: number, boxH: number) {
  const roomy = fitSideAt(SIDE_RATIO, opps, mine, sideW, boxH);
  if (roomy.opp >= 64) return roomy;
  // 大家的水果很多、窗口又小：对手的牌只露计分表和一条果色，换数字更大
  const tight = fitSideAt(TIGHT_RATIO, opps, mine, sideW, boxH);
  return tight.opp > roomy.opp ? tight : roomy;
}

function fitSideAt(ratio: number, opps: number[], mine: number, sideW: number, boxH: number) {
  const block = (n: number, w: number, inner: number, gapX: number, gapY: number, r = SIDE_RATIO) => {
    const per = Math.max(1, Math.floor((inner + gapX) / (w + gapX)));
    const rows = Math.max(1, Math.ceil(n / per));
    return rows * w * r + (rows - 1) * gapY;
  };
  // 底部操作区最高时（用巨嘴鸟）约 98，一直给它留着，牌就不会忽大忽小
  const room = boxH - 98;
  const mineH = (w: number) => block(mine, w, sideW - 34, 10, 12) + 66;
  for (let opp = 104; opp >= MIN_SIDE; opp -= 1) {
    const oppH = opps.reduce((a, n) => a + Math.max(74, block(n, opp, sideW - 100, 8, 12, ratio) + 28) + 8, 0);
    // 对手的定好后，剩下的空间全给我自己的；平时我的至少比对手大两成，实在放不下才让步
    const least = opp > MIN_SIDE + 4 ? Math.round(opp * 1.2) : 20;
    for (let my = 130; my >= least; my--) if (oppH + mineH(my) <= room) return { opp, mine: my, ratio };
  }
  return { opp: MIN_SIDE, mine: 20, ratio };
}

/** 一次拿到好几只巨嘴鸟时，底部那排缩小，让它和按钮始终排在同一行，不把我的水果顶出去 */
export const pendingWidth = (n: number, sideW: number) => Math.max(20, Math.min(42, Math.floor((sideW - 26 - 16 - 190) / Math.max(1, n)) - 6));
