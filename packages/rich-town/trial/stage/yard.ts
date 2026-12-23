// 房子周围的街景：跟着层数一级一级变好，每栋按自己的主题布置。贴身的小东西和房子画在一张图里；大件站在房子后面和两边的空地上，位置由 world.ts 找。
// 坐标同 house.ts：正面底边中点是 (0,0)，门在左、侧墙在右；侧墙在左的房子整个翻过来。线和颜色比房子淡，只当背景。
import { E, L, O, PAPER, R, S, c, dot, fill, ink, shadow, type Pt } from "./pen.ts";
import { CITY, ISLE } from "./scenery.ts";
import { BL, DECOR, GD, GR, LF, RD, WD, blue, l, lamp, lantern, leaf, pink, red, s, st, steam, stone, umbrella, wood, yel } from "./decor.ts";
const PK = "#c0698c", at = (x: number, y: number, k: number, f: () => void) => { c.save(); c.translate(x, y); c.scale(k, k); f(); c.restore(); };
/** 贴着房子的小东西，和房子画在同一张图里；第 i 项从第 i+1 级开始有。 */
type Porch = (() => void)[];
const none = () => {};

/* ---------- 日式 ---------- */
const petals = (p: Pt[]) => { for (const [x, y] of p) fill(E(x, y, 5, 3, x), "#ff9dbf"); };
const toro = (x: number, y: number, k = 1) => at(x, y, k, () => { s(R(-16, -8, 32, 10, 3), stone, GR); s(R(-6, -36, 12, 28, 2), stone, GR); s(R(-15, -44, 30, 9, 3), stone, GR); s(R(-11, -62, 22, 18, 2), yel, GD); st([0, -61], [0, -45], GD, 2.4); s(S([[-25, -60], [0, -78], [25, -60], [18, -57], [-18, -57]], true, 5), stone, GR, 3.8, 2); dot(0, -80, 4, GR); });
const slabs = (p: Pt[]) => { for (const [x, y] of p) s(E(x, y, 15, 5.6), stone, GR, 3.2); };
const wagasa = (x: number, y: number, k: number) => at(x, y, k, () => { for (const d of [-26, 26]) st([d, 0], [d, -16], WD, 5); s(R(-36, -24, 72, 10, 3), red, RD); st([-6, -16], [-6, -96], WD, 5); const u = S([[-62, -86], [-34, -108], [-6, -120], [22, -108], [50, -86], [-6, -80]], true, 6); s(u, red, RD, 4, 2); for (const q of [-44, -24, 12, 32]) l([[-6, -118], [q * 0.6 - 4, -102], [q, -84]], RD, 2.4); dot(-6, -121, 4, RD); });
const ONSEN: Porch = [() => slabs([[-42, 8], [-52, 21]]), none, () => { for (const x of [-68, 72]) lantern(x, -58, 0.72); }, none, () => petals([[-90, 24], [-20, 20], [104, 26], [-70, -8]])];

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

const PARIS: Porch = [() => pot(-88, 4), () => menu(-104, 22), () => boxes(4, -14, 58), none, roses];

const PORCH: Record<string, Porch> = { 汤屋: ONSEN, 咖啡馆: PARIS };
/** d 是侧墙在右（1）还是在左（-1） */
export function porch(name: string, lv: number, d: number) { const y = PORCH[name]; if (!y) return; c.save(); if (d < 0) c.scale(-1, 1); for (let i = 0; i < Math.min(lv, 5); i++) y[i](); c.restore(); }

/* ---------- 站在房子后面和两边空地上的大件：各是各的图，离房子有一点距离 ---------- */
const bough = (x: number, y: number, r: number) => { s(S(Array.from({ length: 9 }, (_, i): Pt => { const a = (i / 9) * 6.283, q = r * (i % 2 ? 1.04 : 0.88); return [x + Math.cos(a) * q * 1.2, y + Math.sin(a) * q * 0.86]; })), "#ffcfe0", PK, 4, 3); for (let i = 0; i < 5; i++) { const a = i * 2.4 + x, q = r * (0.25 + 0.12 * i), X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q * 0.75; for (let k = 0; k < 5; k++) dot(X + Math.cos(k * 1.257 + a) * 4.8, Y + Math.sin(k * 1.257 + a) * 4.8, 3.5, "#ff95ba"); dot(X, Y, 2.3, yel); } };
const pine = (x: number, y: number, k: number) => at(x, y, k, () => { l([[4, 2], [-8, -34], [10, -70], [0, -104]], "#6b4a34", 11); l([[4, 0], [-8, -34], [10, -70], [0, -100]], "#b98a64", 5); for (const [a, b, w] of [[-34, -52, 34], [36, -78, 34], [0, -112, 40]] as const) s(S([[a - w, b + 6], [a - w * 0.7, b - 12], [a, b - 20], [a + w * 0.7, b - 12], [a + w, b + 6], [a, b + 11]]), "#86c79a", LF, 3.8, 2); });
export const SCENERY: Record<string, () => void> = {
  sakura: () => { shadow(74, 3); l([[2, 6], [-8, -46], [10, -92], [2, -140]], "#7d5a49", 19); l([[2, 2], [-8, -46], [10, -92], [2, -136]], "#c99a7c", 11); l([[-2, -66], [-40, -112]], "#7d5a49", 10); l([[8, -82], [48, -120]], "#7d5a49", 10); bough(-56, -128, 44); bough(58, -134, 46); bough(0, -172, 54); bough(6, -122, 34); petals([[-60, 4], [-34, 12], [48, 8], [74, -2], [20, 16]]); },
  pines: () => { shadow(60, 3); pine(0, 0, 1.15); s(S([[34, 4], [38, -20], [62, -28], [84, -14], [86, 5]]), stone, GR, 3.6, 2); s(S([[-70, 6], [-64, -10], [-46, -14], [-34, 5]]), stone, GR, 3.4); },
  toros: () => { shadow(50, 3); toro(-26, -6, 1.25); toro(34, 6, 0.95); },
  hotspring: () => { s(S([[-128, -30], [-90, -62], [-20, -72], [60, -68], [122, -40], [118, -2], [50, 20], [-60, 18], [-122, 0]]), "#aee0ea", "#62a9b8", 4.4); for (const [x, y] of [[-60, -40], [10, -50], [56, -22], [-20, -12]]) l([[x, y], [x + 14, y - 5], [x + 28, y]], "#6fbccb", 3.4); for (let i = 0; i < 17; i++) { const a = (i / 17) * 6.283 + 0.2; s(E(Math.cos(a) * 124, -26 + Math.sin(a) * 46, 15 + (i % 3) * 3, 11 + (i % 2) * 3), stone, GR, 3.6, 1); }
    s(E(-34, -34, 13, 14), "#ffd9b0", WD, 3.4); s(R(-46, -56, 24, 9, 4), PAPER, WD, 3); dot(-39, -35, 2); dot(-29, -35, 2); l([[-38, -28], [-34, -26], [-30, -28]], WD, 2.4); s(E(36, -38, 16, 13), "#c99a6c", WD, 3.4); dot(29, -41, 2); dot(43, -41, 2); s(E(36, -35, 6, 4), "#8a6446", WD, 2.4); s(E(36, -54, 7, 6), "#ffb45e", WD, 2.6); for (const x of [-84, 4, 78]) at(x, -40, 1.5, () => steam(0, 0)); },
  bridge: () => { s(S([[-138, -14], [-100, -40], [0, -48], [104, -40], [140, -12], [96, 18], [-90, 20]]), "#aee0ea", "#62a9b8", 4.4); for (const [x, y, k] of [[-76, 0, 1], [70, 4, -1], [16, 8, 1]] as const) at(x, y, k, () => { s(S([[-20, 0], [-4, -8], [12, -2], [24, -9], [22, 6], [12, 2], [-4, 7]]), k > 0 ? "#ff9a7d" : PAPER, RD, 3); }); for (const x of [-112, 112]) { s(E(x, -8, 15, 6), leaf, LF, 3); dot(x + 4, -13, 5, "#ff9dbf"); }
    const arc = (h: number, o = 0) => S([[-104, -20 - o], [-54, -20 - h * 0.72 - o], [0, -20 - h - o], [54, -20 - h * 0.72 - o], [104, -20 - o]], false, 9); const deck = [...arc(52), ...[...arc(34)].reverse()]; s(L(...(deck as Pt[]).filter((_, i) => i % 3 === 0)), "#f08f7f", RD, 4); for (const x of [-92, -46, 0, 46, 92]) { const y = -20 - 52 * (1 - (x / 104) ** 2) ; s(R(x - 4.5, y - 32, 9, 34, 2), "#f08f7f", RD, 3.4); dot(x, y - 34, 5, yel); } ink(arc(52, 26), 9, RD); ink(arc(52, 26), 4.4, "#f08f7f"); },
  koi: () => { shadow(30, 3); st([0, 2], [0, -226], WD, 7); dot(0, -230, 7, yel); [["#6f7fb8", 1.15], ["#ff8a78", 1], ["#6fc0c9", 0.82]].forEach(([col, k], i) => at(6, -204 + i * 48, k as number, () => { s(S([[0, -15], [44, -20], [86, -12], [124, -24], [112, -2], [126, 18], [84, 12], [42, 17], [0, 14]]), col as string, "#5a5a78", 3.8, 2); s(E(20, -5, 8, 8), PAPER, "#5a5a78", 2.8); dot(21, -5, 3.4); for (const x of [46, 64, 82]) l([[x, -11], [x + 7, 0], [x, 10]], PAPER, 3.4); })); },
  gate: () => { shadow(104, 3); const F = "#f5806e", I = "#b14f44"; for (const x of [-78, 78]) { s(L([x - 11, 2], [x - 8, -166], [x + 8, -166], [x + 11, 2]), F, I, 4.4, 2); s(R(x - 17, -10, 34, 15, 3), "#6b6577", "#4b4658", 3.6); } s(R(-98, -140, 196, 16, 2), F, I, 4.2); s(R(-13, -172, 26, 36, 3), "#ffe08a", GD, 3.6); s(S([[-134, -206], [-66, -190], [0, -186], [66, -190], [134, -206], [126, -180], [64, -168], [0, -165], [-64, -168], [-126, -180]], true, 6), F, I, 4.8, 3); l([[-130, -207], [-66, -193], [0, -189], [66, -193], [130, -207]], "#6b6577", 6); l([[-70, -122], [-35, -104], [0, -99], [35, -104], [70, -122]], "#e8c983", 9); for (const x of [-36, 0, 36]) s(L([x - 5, -100], [x + 6, -96], [x - 1, -88], [x + 8, -80], [x - 6, -74], [x - 1, -86], [x - 8, -92]), PAPER, GR, 2.4); },
  tea: () => { shadow(64, 3); wagasa(0, 4, 1.35); dot(24, -34, 5, "#9ccf7a"); dot(34, -34, 5, pink); },
  pagoda: () => { shadow(96, 4); s(R(-84, -16, 168, 20, 3), stone, GR, 4, 2); let y = -16; for (let i = 0; i < 5; i++) { const w = 62 - i * 8, h = 40 - i * 2; s(R(-w, y - h, w * 2, h, 2), i % 2 ? "#ffe9df" : PAPER, "#8a4a42", 4); for (const x of i < 3 ? [-0.55, 0, 0.55] : [-0.4, 0.4]) s(R(x * w - 8, y - h + 11, 16, h - 15, 2), i || x ? yel : "#f08f7f", "#8a4a42", 3); y -= h; const e = w + 34; s(S([[-e - 6, y - 9], [-e * 0.6, y + 4], [0, y + 7], [e * 0.6, y + 4], [e + 6, y - 9], [w * 0.8, y - 21], [-w * 0.8, y - 21]], true, 6), "#f07564", "#a8483e", 4.4, 3); for (const d of [-1, 1]) dot(d * (e - 1), y + 3, 4.6, yel); y -= 19; } st([0, y], [0, y - 44], GD, 6); for (const q of [10, 20, 30]) s(E(0, y - q, 12 - q * 0.2, 3.6), yel, GD, 2.8); dot(0, y - 47, 6, yel); },

  plane: () => { shadow(60, 3); plane(-26, 2, 1.12); plane(48, 12, 0.86); },
  terrace: () => { shadow(110, 3); at(-58, 0, 1.15, () => cafeSet(0, 0)); at(62, 14, 1.15, () => cafeSet(0, 0)); },
  beds: () => { shadow(94, 2); for (let i = 0; i < 11; i++) { const x = -82 + i * 16.4, y = -34 - (i % 3) * 9; l([[x, -16], [x, y]], LF, 3.4); for (let k = 0; k < 5; k++) dot(x + Math.cos(k * 1.257) * 6, y + Math.sin(k * 1.257) * 6, 5, ["#ff8fae", "#ffd05e", "#c3a8f5"][i % 3]); dot(x, y, 3, PAPER); } s(S([[-98, -24], [-60, -30], [0, -26], [60, -30], [98, -24], [92, 4], [-92, 4]], true, 6), leaf, LF, 4, 3); },
  lamps: () => { shadow(110, 2); for (const x of [-92, 92]) basketLamp(x, 134); bulbs([[-92, -164], [92, -164]], 24, 9); },
  fountain: () => { shadow(116, 4); s(S([[-116, -34], [116, -34], [102, 6], [-102, 6]], true, 6), stone, GR, 4.4, 3); s(E(0, -36, 116, 26), blue, GR, 4.4); s(S([[-14, -34], [-9, -92], [9, -92], [14, -34]], true, 5), stone, GR, 4); s(S([[-58, -102], [58, -102], [32, -78], [-32, -78]], true, 6), stone, GR, 4, 2); s(E(0, -103, 58, 12), blue, GR, 3.8); s(S([[-8, -102], [-6, -134], [6, -134], [8, -102]], true, 5), stone, GR, 3.6); for (const d of [-1, 1]) { l([[0, -140], [d * 22, -166], [d * 42, -108]], "#6fb4dc", 5); l([[d * 52, -100], [d * 74, -94], [d * 82, -42]], "#6fb4dc", 5); l([[d * 34, -94], [d * 44, -76], [d * 46, -40]], "#6fb4dc", 4); } l([[0, -136], [0, -176]], "#6fb4dc", 5); },
  kiosk: () => { shadow(62, 3); const G = "#8fc9b0", I = "#3f7a66"; s(R(-48, -112, 96, 112, 4), G, I, 4.4, 3); s(R(-38, -86, 76, 42, 3), "#fff1c9", I, 3.6); for (const [x, q] of [[-26, red], [-5, blue], [16, yel]] as const) s(R(x, -78, 17, 26, 1), q, I, 2.8); s(R(-38, -36, 76, 28, 3), "#b5ddc9", I, 3.2); s(S([[-66, -108], [-44, -134], [44, -134], [66, -108], [44, -100], [0, -103], [-44, -100]], true, 6), G, I, 4.4, 2); s(S([[-26, -134], [-16, -158], [0, -168], [16, -158], [26, -134]]), G, I, 4.2); dot(0, -173, 6, yel); },
  carousel: () => { shadow(124, 4); s(S([[-112, -20], [112, -20], [104, 6], [-104, 6]], true, 5), "#ffd9a8", GD, 4.4, 2); s(R(-24, -122, 48, 102, 2), "#fff1c9", GD, 3.8); for (const [x, y, q] of [[-74, -56, "#ffffff"], [0, -46, pink], [74, -58, blue]] as const) { st([x, -122], [x, -22], GD, 4.6); s(S([[x - 26, y + 6], [x - 22, y - 12], [x + 6, y - 11], [x + 14, y - 30], [x + 30, y - 22], [x + 20, y - 12], [x + 20, y + 6], [x + 8, y + 9], [x - 14, y + 9]]), q === "#ffffff" ? PAPER : q, "#9a7363", 3.8); for (const d of [-14, 12]) st([x + d, y + 8], [x + d + 7, y + 24], "#9a7363", 4.6); dot(x + 19, y - 21, 2.4); s(R(x - 12, y - 17, 17, 8, 3), red, RD, 2.8); }
    const top = S([[-132, -120], [0, -196], [132, -120], [66, -110], [0, -108], [-66, -110]], true, 7); s(top, "#ffb7a9", RD, 4.6); for (const [a, b] of [[-92, -46], [0, 46], [92, 132]] as const) { const q = S([[0, -194], [a, -113], [(a + b) / 2, -109], [b, -114]], true, 6); fill(q, PAPER); l([[0, -194], [a, -113]], RD, 3); l([[0, -194], [b, -114]], RD, 3); } ink(top, 4.6, RD); for (let i = 0; i < 9; i++) dot(-112 + i * 28, -112, 6, yel); st([0, -196], [0, -222], GD, 4.6); s(L([0, -222], [32, -212], [0, -202]), red, RD, 3); },
  eiffel: () => { shadow(88, 4); at(0, 0, 1.75, () => tower(0, 0, 1)); for (const [x, q] of [[-92, "#ff8fae"], [92, "#ffd05e"]] as const) { s(E(x, -14, 24, 17), leaf, LF, 3.8, 2); for (const d of [-10, 2, 12]) dot(x + d, -20 + (d % 4) * 2, 5, q); } },
};
/** 全部大件：先找街景专用的，再找地图装饰里现成的 */
export const PIECE = (k: string) => SCENERY[k] ?? CITY[k] ?? ISLE[k] ?? DECOR[k];
export type Ground = "petal" | "brick" | "sand" | "lawn" | "plank" | "tile" | "ice" | "neon" | "gold";
/** 地面：底色、线色 */
export const GROUND: Record<Ground, [string, string]> = { petal: ["#fbe7ea", "#e6a9bb"], brick: ["#f8ecd6", "#dcc39c"], sand: ["#fbeec4", "#dfc78d"], lawn: ["#d9f0c0", "#a3cd8c"], plank: ["#f3dfc4", "#cfa87c"], tile: ["#e2f1f6", "#9cc6d6"], ice: ["#eaf7fd", "#a5cfe4"], neon: ["#ebe4fb", "#b3a1de"], gold: ["#fdf0c4", "#e0bd62"] };
export interface Scene { ground: Ground; /** 每一级添哪几样：[名字, 放大多少]。第一样是这一级的主角，一定要摆出来；后面的有空地才摆 */ add: [string, number][][] }
/* 店名 地面 一级|二级|三级|四级|五级；*后面是放大多少，不写就是 1.25 */
const TABLE = `
汤屋 petal sakura*1.3 toros|hotspring*1.15 pines*1.1|koi*1.3 bridge*1.1|gate*1.05 sakura*1.2 tea*1.1|pagoda*1.3 sakura*1.1 toros
咖啡馆 brick terrace*1.1 plane*1.3|beds lamps|fountain kiosk|carousel*1.35 plane*1.4 beds*1.1|eiffel*1.15 lamps terrace*1.1
豆浆铺 brick millstone|bigtree|well lanterns|moongate|pavilion*1.4
包子铺 brick rickshaw|steamers|bigtree|arch|drumtower*1.3
杂货铺 plank crates|gumball|veg|rickshaw|opera*1.3
鱼档 tile fishrack|dinghy|fishstall|crane|bigfish*1.5
肉铺 lawn smoker|cow|hay|veg|windmill*1.35
花店 petal tulips|topiary|flowerarch|fountain|greenhouse*1.35
码头 plank anchor|crates|crane|beacon*1.3|ferry*1.35
冰室 ice snowman|icecubes|penguins|truck|igloo*1.45
海鲜档 tile seatable|buoy|fishstall|lobster|pirate*1.25
旅社 brick luggage|signpost|bus|globe|train*1.6
网吧 neon monitors|pads|arcade|dish|robot*1.55
快餐店 tile fries|seatable|slide|carousel*1.2|burger*1.55
烧烤摊 brick campfire|skewers|smoker|tables|nightgate*1.35
糖水铺 petal lanterns|seatable|candy|boba|ferris*1.8
大排档 brick tables|lanterns|chili|hotpot|arch*1.7
台球厅 lawn pool8|bench|flagrow|trophy|dome*1.3
歌厅 neon spot|stars|piano|theater*1.15|disco*1.4
电玩城 neon arcade|claw|pads|robot|rocketride*1.5
书店 brick books|bench|bigtree|clocktower*1.15|bookgate*1.4
文具店 tile pencils|globe|scissors|easels|rocketpencil*1.5
琴行 petal topiary|lamps|fountain|swans|piano*1.45
茶馆 lawn bamboo|teahill|jars|moongate|teapot*1.5
当铺 gold vase|abacus|lion|ding|vault*1.45
戏院 brick lanterns|lion|rickshaw|arch*1.4|opera*1.4
民宿 lawn mailbox|campfire|pines|spring|cabin*1.35
酒坊 plank jars|well|vines|mill*1.4|moongate*1.3
服装店 petal dresses|scissors|lamps|fountain|runway*1.35
甜品店 petal cone|candy|gumball|cake|ginger*1.45
影楼 petal filmcam|tulips|flowerarch|carousel*1.2|heart*1.45
火锅店 brick chili|tables|lanterns|arch*1.4|hotpot*1.55
面馆 plank field|steamers|bamboo|pavilion|noodle*1.5
烤鸭店 gold lanterns|ducks|smoker|lion|palace*1.3
游艇会 plank buoy|helm|swans|yacht*1.3|marina*1.35
画廊 lawn easels|topiary|fountain|sculpture|museum*1.3
餐厅 brick dinner|vines|lamps|chef|eiffel
写字楼 tile topiary|bus|fountain|heli|towers*1.2
会展厅 tile flagrow|topiary|sculpture|globe|dome*1.4
电视台 neon spot|filmcam|monitors|dish|tvtower*1.2
银楼 gold gold|lamps|lion|vault|goldhill*1.5
证券行 gold flagrow|gold|clocktower|screen|bull*1.9
摩天楼 tile topiary|bench|sculpture|heli|towers*1.4
冷饮摊 sand parasol|cone|snowman|palms|truck*1.4
泳具店 sand swim|lounge|volley|resortpool|slidepool*1.4
沙雕馆 sand castle|shells|crab|sphinx|bigsand*1.45
椰子铺 sand coconuts|hammock|palms|tikibar|tiki*1.5
草编店 plank weave|hay|strawman|torches|hut*1.7
果园 lawn orchard|crates|picnic|windmill|juicer*1.5
贝壳店 petal shells|crab|parasol|coral|pearl*1.45
浮潜屋 tile swim|weeds|buoy|divers|reef*1.5
玻璃船 tile buoy|shells|coral|whale|glassboat*1.4
灯塔 plank anchor|dinghy|ropes|beacon*1.4|whale*1.8
望海楼 lawn bench|topiary|lamps|pavilion|scope*1.5
海图店 plank chest|globe|helm|compass|pirate*1.3
海龟馆 sand turtle|weeds|coral|palms|bigturtle*1.5
水母馆 neon tank|weeds|pearl|reef|jellies*1.55
海豚湾 tile lounge|volley|buoy|whale|dolphins*1.4
剧场 neon stars|spot|lamps|fountain|theater*1.35
影城 neon spot|clapper|truck|filmcam|drivein*1.35
蜡像馆 gold topiary|lamps|sculpture|carousel*1.2|wax*1.5
海景楼 tile lounge|parasol|palms|resortpool|resort*1.3
树屋 lawn hammock|campfire|shroom|torches|treehouse*1.4
水上屋 plank torches|hibiscus|dinghy|bridge|overwater*1.35
潜水店 tile gear|buoy|tank|divers|submarine*1.4
沉船馆 sand chest|anchor|weeds|palms|wreck*1.4
气瓶站 tile gear|crates|buoy|gastanks|gaugetower*1.45
香水店 petal beds|lavender|flowerarch|greenhouse|perfume*1.55
表行 gold lamps|topiary|hourglass|fountain|clocktower*1.35
皮具店 brick luggage|gifts|cow|bigshoe|handbags*1.6
游艇码头 plank buoy|anchor|palms|yacht*1.3|marina*1.4
帆船会 tile ropes|flagrow|buoy|trophy|regatta*1.4
海事楼 plank anchor|signpost|crane|compass|helm*1.6
鱼摊 tile net|fishrack|dinghy|fishstall|bigfish*1.5
冰厂 ice snowman|icecubes|pines|penguins|igloo*1.45
晒场 sand net|hay|crab|fishrack|squids*1.5
浪板店 sand boards|palms|volley|surfgate|bigwave*1.35
沙滩吧 sand lounge|parasol|torches|disco|tikibar*1.45
花衬衫 petal hammock|hibiscus|palms|tiki|shirts*1.55
小卖部 lawn mailbox|crates|bigtree|slide|gumball*1.6
茶摊 lawn bench|bamboo|jars|teahill|teapot*1.5
渔家乐 plank fishrack|hut|dinghy|pavilion|fisherman*1.4
面包房 brick hay|field|picnic|oven|windmill*1.4
理发店 tile bench|pinwheel|beds|scissors|barber*1.55
照相馆 petal easels|beds|flowerarch|heart|filmcam*1.65
修车铺 brick tires|bike|signpost|bus|carlift*1.4
船票亭 plank luggage|signpost|buoy|globe|ferry*1.35
缆车站 lawn signpost|pines|tent2|cabin|cableway*1.4`;
export const SCENE: Record<string, Scene> = Object.fromEntries(TABLE.trim().split("\n").map((r) => { const [name, ground, ...q] = r.split(" "), add = q.join(" ").split("|").map((v) => v.split(" ").map((k): [string, number] => { const [a, b] = k.split("*"); return [a, b ? +b : 1.25]; })); /* 没另外写的，最后两级把前两级的再添一份，越往后越热闹 */ if (add[3].length < 2) add[3].push([add[0][0][0], 1.1]); if (add[4].length < 2) add[4].push([add[1][0][0], 1.1]); return [name, { ground: ground as Ground, add }]; }));
