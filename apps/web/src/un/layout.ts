import type { Box } from "./Scene.tsx";
import { SCENE } from "./track.ts";

/** 对手坐在哪几边：[左, 上, 右]，从我的左手边起顺时针 */
const SIDES: Record<"p" | "w", Record<number, [number, number, number]>> = {
  p: { 1: [0, 1, 0], 2: [0, 2, 0], 3: [1, 1, 1], 4: [1, 2, 1], 5: [1, 3, 1], 6: [2, 2, 2], 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3] },
  w: { 1: [0, 1, 0], 2: [0, 2, 0], 3: [1, 1, 1], 4: [1, 2, 1], 5: [1, 3, 1], 6: [1, 4, 1], 7: [2, 3, 2], 8: [2, 4, 2], 9: [2, 5, 2] },
};
export interface Slot { x: number; y: number; r: number }
export interface TableLayout {
  kind: "p" | "w";
  scene: Box;
  /** 牌堆中心 */
  cx: number; cy: number;
  seats: { x: number; y: number }[];
  seatW: number;
  size: "big" | "mid" | "mini";
  /** 桌上的牌宽、手牌宽 */
  pileW: number; cardW: number;
  hand: Slot[];
  handH: number;
  /** 操作栏顶边 */
  barY: number;
  barH: number;
}

const spread = (n: number, a: number, b: number) => Array.from({ length: n }, (_, i) => (n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1)));

/** 手牌：能一行放下就排成扇形；放不下分两三行，每张左上角的数字一直露着 */
export function handSlots(n: number, W: number, cardW: number): { slots: Slot[]; height: number } {
  const avail = Math.min(W - 20, 1040), min = Math.max(24, cardW * 0.4);
  const cap = Math.max(1, Math.floor((avail - cardW) / min) + 1);
  const rows = n > cap * 2 ? 3 : n > cap ? 2 : 1;
  const per = Math.ceil(n / rows), slots: Slot[] = [];
  const rowGap = cardW * 0.6;
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / per), inRow = Math.min(per, n - row * per), k = i - row * per, mid = (inRow - 1) / 2;
    const step = inRow > 1 ? Math.min(cardW * (rows === 1 ? 0.86 : 0.7), (avail - cardW) / (inRow - 1)) : 0;
    const t = inRow > 1 ? (k - mid) / Math.max(mid, 3) : 0;
    slots.push({
      x: W / 2 + (k - mid) * step - cardW / 2,
      y: row * rowGap + (rows === 1 ? t * t * cardW * 0.16 : 0),
      r: rows === 1 ? t * 5.5 : 0,
    });
  }
  return { slots, height: cardW * 1.5 + (rows - 1) * rowGap + (rows === 1 ? cardW * 0.12 : 0) };
}

/** 整张牌桌的排布：只由屏幕大小、对手人数、手牌张数决定 */
export function layoutTable(W: number, H: number, opps: number, cards: number, top: number, flip: boolean, safe = 0): TableLayout {
  const kind = W / H > 0.95 ? "w" : "p";
  const short = H < 500;
  const cardW = short ? 50 : kind === "w" ? Math.max(76, Math.min(104, H * 0.125)) : Math.max(56, Math.min(74, Math.min(W * 0.172, H * 0.088)));
  const { slots, height } = handSlots(cards, W, cardW);
  const handH = Math.max(height, cardW * 1.5) + (short ? 4 : 14) + safe;
  const barH = short ? 48 : 62;
  const barY = H - handH - barH - (short ? 8 : 14);
  const size = short ? "mini" : kind === "w" ? (H < 700 && opps > 5 ? "mid" : "big") : opps >= 6 || H < 700 ? "mid" : "big";
  let seatW = size === "mini" ? 146 : size === "mid" ? 84 : kind === "w" ? 112 : 88;
  const seatH = (size === "mini" ? 44 : size === "mid" ? 74 : 94) + (flip && size !== "mini" ? 16 : 0);
  const y0 = top + 6, y1 = barY - (short ? 18 : 30);
  const [l, t, r] = SIDES[kind][opps] ?? [0, opps, 0];
  const cy = Math.max((y0 + (t ? seatH * 0.86 : 0) + y1) / 2, y0 + seatH);
  const s = SCENE[kind], c = s.center / 100;
  const sh = Math.max(cy / c, (H - cy) / (1 - c), W / s.aspect), sw = sh * s.aspect;
  const ring = Math.min((sw * s.half) / 100, W / 2);
  // 两侧的人坐在灯圈边上，屏幕窄时贴着屏幕边
  const sideX = Math.min(W / 2 - seatW / 2 - 4, ring + seatW * 0.2);
  const topY = y0 + seatH / 2;
  const sideTop = t ? topY + seatH * (kind === "w" ? 0.95 : 1.02) : topY, sideBottom = y1 - seatH / 2 + 8;
  const side = (n: number) => (n === 1 ? [Math.min(sideBottom, Math.max(sideTop, cy - seatH * 0.15))] : spread(n, Math.min(sideTop, sideBottom - (n - 1) * seatH), sideBottom));
  const topHalf = Math.min(W / 2 - seatW / 2 - 6, (t - 1) * seatW * (kind === "w" ? 0.72 : 0.56), kind === "w" ? ring * 0.92 : W);
  // 矮屏名牌横着排，人多时收窄一点，免得压到下一位的头像
  if (size === "mini" && t > 1) seatW = Math.min(seatW, Math.floor((2 * topHalf) / (t - 1)) - 6);
  const seats = [
    ...side(l).reverse().map((y) => ({ x: W / 2 - sideX, y })),
    ...spread(t, W / 2 - topHalf, W / 2 + topHalf).map((x) => ({ x, y: topY })),
    ...side(r).map((y) => ({ x: W / 2 + sideX, y })),
  ];
  const room = y1 - (y0 + (t ? seatH : 0));
  const inner = l ? 2 * (sideX - seatW / 2) - 12 : W - 40;
  const pileW = Math.max(46, Math.min(kind === "w" ? 128 : 98, room * 0.4, inner / 2.35));
  return {
    kind, scene: { left: W / 2 - sw / 2, top: cy - c * sh, width: sw, height: sh },
    cx: W / 2, cy, seats, seatW, size, pileW, cardW, hand: slots, handH, barY, barH,
  };
}
