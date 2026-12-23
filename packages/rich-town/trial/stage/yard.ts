// 房子周围的街景：跟着层数一级一级变好，每栋按自己的主题布置。和房子画在同一张图里，所以画面上不会多出东西要算。
// 坐标同 house.ts：正面底边中点是 (0,0)，门在左、侧墙在右；侧墙在左的房子整个翻过来。线和颜色比房子淡，只当背景。
import { E, L, O, PAPER, R, S, c, dot, fill, ink, type Pt } from "./pen.ts";
import { BL, GD, GR, LF, RD, WD, blue, l, lamp, lantern, leaf, pink, red, s, st, steam, stone, umbrella, wood, yel } from "./decor.ts";
const PK = "#c0698c", at = (x: number, y: number, k: number, f: () => void) => { c.save(); c.translate(x, y); c.scale(k, k); f(); c.restore(); };
/** 一级比一级多：back 画在房子后面，front 画在房子前面。第 i 项从第 i+1 级开始有。 */
interface Yard { back: (() => void)[]; front: (() => void)[]; /** 第 5 级才有的远景，画在最底下 */ far?: () => void }
const none = () => {};

/* ---------- 日式 ---------- */
const blossom = (x: number, y: number, k: number) => at(x, y, k, () => {
  l([[2, 4], [-3, -40], [6, -84], [0, -120]], "#7d5a49", 13); l([[2, 0], [-3, -40], [6, -84], [0, -116]], "#c99a7c", 6.5); l([[2, -62], [-26, -92]], "#7d5a49", 7); l([[4, -70], [34, -104]], "#7d5a49", 7);
  s(S([[-62, -88], [-70, -122], [-44, -142], [-34, -170], [2, -184], [36, -168], [50, -142], [70, -120], [58, -88], [26, -80], [0, -92], [-30, -78]]), "#ffd3e2", PK, 4, 4);
  for (const [a, b] of [[-46, -112], [-20, -140], [14, -158], [38, -124], [4, -114], [-32, -96], [48, -100]]) { for (let i = 0; i < 5; i++) { const q = i * 1.257 + a; dot(a + Math.cos(q) * 4.6, b + Math.sin(q) * 4.6, 3.3, "#ff9dbf"); } dot(a, b, 2.2, yel); }
});
const petals = (p: Pt[]) => { for (const [x, y] of p) fill(E(x, y, 5, 3, x), "#ff9dbf"); };
const toro = (x: number, y: number, k = 1) => at(x, y, k, () => { s(R(-16, -8, 32, 10, 3), stone, GR); s(R(-6, -36, 12, 28, 2), stone, GR); s(R(-15, -44, 30, 9, 3), stone, GR); s(R(-11, -62, 22, 18, 2), yel, GD); st([0, -61], [0, -45], GD, 2.4); s(S([[-25, -60], [0, -78], [25, -60], [18, -57], [-18, -57]], true, 5), stone, GR, 3.8, 2); dot(0, -80, 4, GR); });
const fence = (a: number, b: number, y: number, h = 44) => { for (let x = a; x <= b; x += 13) { ink(O([x, y], [x, y - h - (x % 2 ? 5 : 0)]), 8.5, LF); ink(O([x, y - 2], [x, y - h + 2]), 4.4, "#c6e8a8"); } for (const q of [0.35, 0.75]) st([a - 6, y - h * q], [b + 6, y - h * q], WD, 3.6); };
const slabs = (p: Pt[]) => { for (const [x, y] of p) s(E(x, y, 15, 5.6), stone, GR, 3.2); };
const bath = (x: number, y: number) => at(x, y, 1, () => { s(E(0, 0, 50, 17), "#bfe6ee", "#62a9b8", 3.6); l([[-22, 2], [-10, -2], [2, 2]], "#7cc3d0", 3); l([[8, 6], [18, 2], [28, 6]], "#7cc3d0", 3); for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283 + 0.3; s(E(Math.cos(a) * 51, Math.sin(a) * 17, 10, 7), stone, GR, 3); } steam(-14, -8); steam(16, -6); });
const wagasa = (x: number, y: number, k: number) => at(x, y, k, () => { for (const d of [-26, 26]) st([d, 0], [d, -16], WD, 5); s(R(-36, -24, 72, 10, 3), red, RD); st([-6, -16], [-6, -96], WD, 5); const u = S([[-62, -86], [-34, -108], [-6, -120], [22, -108], [50, -86], [-6, -80]], true, 6); s(u, red, RD, 4, 2); for (const q of [-44, -24, 12, 32]) l([[-6, -118], [q * 0.6 - 4, -102], [q, -84]], RD, 2.4); dot(-6, -121, 4, RD); });
const torii = () => { for (const x of [-118, 118]) { s(R(x - 8, -156, 16, 174, 3), red, RD, 4.2); s(R(x - 13, 8, 26, 12, 3), stone, GR); } s(R(-128, -151, 256, 9, 2), red, RD, 3.6); s(S([[-148, -184], [-70, -171], [0, -168], [70, -171], [148, -184], [142, -164], [70, -156], [0, -154], [-70, -156], [-142, -164]], true, 6), red, RD, 4.4, 2); };

const ONSEN: Yard = {
  back: [none, () => fence(-126, -80, -26), () => blossom(-104, -40, 0.92), () => blossom(128, -56, 0.8), none],
  front: [() => slabs([[-42, 8], [-52, 21]]), () => toro(-98, 12, 0.92), () => { for (const x of [-68, 72]) lantern(x, -58, 0.72); }, () => bath(56, 17), () => { c.save(); c.scale(0.91, 1); torii(); c.restore(); petals([[-90, 24], [-20, 20], [-122, -30], [104, 26], [-70, -8], [126, -18]]); }],
};

/* ---------- 法式街角 ---------- */
const pot = (x: number, y: number, k = 1, col = pink) => at(x, y, k, () => { for (const [a, b] of [[-11, -34], [0, -42], [11, -33], [-4, -28], [6, -27]]) { l([[0, -18], [a, b]], LF, 3); dot(a, b, 6, col); dot(a, b, 2.2, yel); } s(S([[-14, -20], [14, -20], [10, 2], [-10, 2]], true, 5), "#f0cdb0", RD, 3.4); });
const menu = (x: number, y: number) => { s(L([x - 17, y], [x - 12, y - 46], [x + 12, y - 46], [x + 17, y]), "#6f8f83", "#49645a", 3.6); for (const d of [-36, -27, -18]) st([x - 7, y + d], [x + 7, y + d], PAPER, 2.6); };
const chair = (x: number, y: number, d: number) => { l([[x - d * 13, y - 40], [x - d * 14, y - 20], [x - d * 12, y]], BL, 5.4); s(R(x - 13, y - 23, 26, 7, 3), blue, BL, 3); st([x + d * 9, y - 17], [x + d * 10, y], BL, 4.4); };
/** 遮阳伞下一张小圆桌 */
const cafeSet = (x: number, y: number) => { at(x, y, 1, () => umbrella(0, -80, 44, "#ffb7a9", RD)); chair(x - 34, y + 1, 1); chair(x + 34, y + 1, -1); s(E(x, y - 30, 21, 6.4), PAPER, WD, 3.4); s(R(x - 15, y - 41, 10, 9, 2), PAPER, WD, 2.6); s(R(x + 5, y - 41, 10, 9, 2), PAPER, WD, 2.6); };
/** 远处的铁塔 */
const tower = (x: number, y: number, k: number) => at(x, y, k, () => { const I = "#a08f86", F = "#ddd0c4"; s(L([-46, 0], [-26, 0], [-12, -62], [12, -62], [26, 0], [46, 0], [20, -84], [6, -214], [-6, -214], [-20, -84]), F, I, 3.8); l([[-22, -22], [-10, -42], [10, -42], [22, -22]], I, 3); for (const [v, w] of [[-62, 26], [-122, 17]] as const) s(R(-w, v - 6, w * 2, 10, 2), F, I, 3.4); for (const [a, b, u, w] of [[-84, -118, 15, 11], [-132, -168, 10, 7], [-170, -204, 7, 5]] as const) { st([-u, a], [w, b], I, 2.6); st([u, a], [-w, b], I, 2.6); } st([0, -214], [0, -238], I, 4); });
const basketLamp = (x: number, h: number) => { lamp(x, h); st([x - 24, -h + 14], [x + 24, -h + 14], GR, 4); for (const d of [-22, 22]) { for (const [a, b, q] of [[-7, 24, pink], [7, 24, yel], [0, 19, "#ff9fb0"]] as const) dot(x + d + a, -h + b, 6, q); s(S([[x + d - 13, -h + 28], [x + d + 13, -h + 28], [x + d, -h + 42]], true, 5), leaf, LF, 3); } };
const plane = (x: number, y: number, k: number) => at(x, y, k, () => { l([[0, 4], [-2, -50], [2, -110]], "#8a6446", 12); l([[0, 0], [-2, -50], [2, -108]], wood, 6); s(S([[-46, -92], [-56, -128], [-34, -164], [4, -178], [40, -160], [56, -124], [44, -92], [4, -80]]), leaf, LF, 4, 4); for (const [a, b] of [[-26, -120], [8, -146], [26, -112], [-4, -106]]) l([[a - 8, b], [a, b - 6], [a + 8, b]], LF, 3); });
const boxes = (x: number, y: number, w: number) => { for (let i = 0; i < 5; i++) dot(x + (w * (i + 0.5)) / 5, y - 8 - (i % 2) * 4, 5.4, i % 2 ? yel : "#ff9fb0"); s(R(x, y - 6, w, 10, 2), wood, WD, 3); };
const bulbs = (p: [Pt, Pt], sag: number, n: number) => { const [a, b] = p, q = (t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t)]; l([q(0), q(0.25), q(0.5), q(0.75), q(1)], GR, 2.8); for (let i = 0; i < n; i++) { const [x, y] = q((i + 0.5) / n); s(E(x, y + 8, 6, 7), yel, GD, 2.8); } };
const roses = () => { const q = S([[-72, 2], [-74, -40], [-62, -58], [-41, -64], [-20, -58], [-8, -40], [-10, 2]], false, 8); ink(q, 12, LF); ink(q, 6, leaf); for (let i = 3; i < q.length; i += 6) { dot(q[i][0], q[i][1], 6, i % 4 < 2 ? "#ff8fae" : "#ffb9cd"); dot(q[i][0], q[i][1], 2, PAPER); } };

const PARIS: Yard = {
  /* 铁塔最远，要先画，所以第 5 级的它单独放在 far */
  far: () => tower(-122, -52, 1.04),
  back: [none, none, () => basketLamp(-116, 128), () => plane(134, -50, 0.92), none],
  front: [() => pot(-88, 4), () => menu(-104, 22), () => boxes(4, -14, 58), () => cafeSet(97, 24), () => { roses(); bulbs([[-116, -158], [124, -158]], 10, 9); }],
};

const YARD: Record<string, Yard> = { 汤屋: ONSEN, 咖啡馆: PARIS };
/** d 是侧墙在右（1）还是在左（-1） */
export function yard(name: string, lv: number, d: number, front: boolean) { const y = YARD[name]; if (!y) return; c.save(); if (d < 0) c.scale(-1, 1); if (!front && lv >= 5) y.far?.(); const p = front ? y.front : y.back; for (let i = 0; i < Math.min(lv, 5); i++) p[i](); c.restore(); }
export const hasYard = (name: string) => name in YARD;
