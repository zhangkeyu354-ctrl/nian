// 小游戏用的手绘小图。画一次存起来反复用：spr() 贴到画布上，pic() 做成网页里的图片，tone() 给按钮换颜色。
import { ART, drawChar, head, worn, type Pose } from "./stage/art.ts";
import type { CardId } from "../src/index.ts";
import { PICS } from "./cardart.ts";
import { die } from "./stage/fx.ts";
import { frameOf } from "./stage/frame.ts";
import { TOP } from "./stage/house.ts";
import { BLU, BRN, E, FONT, GRN, GRY, INK, L, O, ORG, PAPER, PNK, PUR, R, RED, S, SKIN, SKY, TEA, YEL, c, dot, fill, ink, ln, mv, seed, sh, text, use, wob, line, type Pt } from "./stage/pen.ts";
type X = CanvasRenderingContext2D;
/** 自己是哪个人物；联机时按座位来。 */
export const self = { p: 0 };
/** 小游戏用的随机数。联机时大家用同一个种子，题目才公平。 */
export const dice = { f: Math.random as () => number };
export const seeded = (n: number) => { let a = n >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const F = { s: 0 as const }, sm = (p: Pt[], col: string, w = 5) => sh(S(p), col, w, F), po = (p: Pt[], col: string, w = 5) => sh(L(...p), col, w, F);
const HORSE = ["#ffc52e", "#ff9440", "#5d6275", "#c98a55", "#fffcf3"];
const art: Record<string, () => void> = {
  伞: () => { ink(O([0, -86], [0, -8]), 6); ln([[0, -8], [6, 2], [16, -2], [16, -12]], 6); sm([[-54, -46], [-36, -80], [0, -94], [36, -80], [54, -46], [36, -54], [18, -46], [0, -54], [-18, -46], [-36, -54]], RED); for (const d of [-1, 1]) ln([[0, -92], [d * 16, -72], [d * 18, -48]], 3.4); },
  猫: () => { c.save(); c.scale(0.74, 0.74); ART.cat(); c.restore(); },
  狗: () => { c.save(); c.scale(0.8, 0.8); ART.dog(); c.restore(); }, 太阳: () => { for (let i = 0; i < 12; i++) { const a = i * 0.5236; ink(O([Math.cos(a) * 42, -50 + Math.sin(a) * 42], [Math.cos(a) * 54, -50 + Math.sin(a) * 54]), 5, "#e89b12"); } sh(E(0, -50, 33, 33), YEL, 5.4, { n: 3 }); for (const d of [-1, 1]) dot(d * 11, -54, 4); ln([[-10, -40], [0, -34], [10, -40]], 4); },
  桥: () => { sm([[-60, -26], [-34, -50], [0, -60], [34, -50], [60, -26], [60, 0], [36, 0], [26, -20], [0, -30], [-26, -20], [-36, 0], [-60, 0]], BRN); ln([[-58, -46], [-30, -70], [0, -78], [30, -70], [58, -46]], 5); for (const [x, y] of [[-40, -46], [0, -60], [40, -46]]) ink(O([x, y], [x, y - 18]), 4.6); },
  灯: () => { ink(O([0, -96], [0, -78]), 5); sm([[-34, -76], [34, -76], [46, -46], [34, -16], [-34, -16], [-46, -46]], RED); for (const x of [-16, 0, 16]) ln([[x, -76], [x * 1.5, -46], [x, -16]], 3.2); po([[-22, -84], [22, -84], [22, -74], [-22, -74]], YEL); for (const x of [-8, 0, 8]) ink(O([x, -14], [x, 2]), 3.6, "#d9920e"); },
  船: () => { ink(O([0, -30], [0, -94]), 5.4); po([[6, -90], [46, -38], [6, -38]], SKY); po([[-6, -80], [-36, -38], [-6, -38]], PAPER); sm([[-56, -30], [56, -30], [38, 0], [-38, 0]], BRN); },
  鼓: () => { sh(E(0, -14, 44, 14), RED, 5, F); fill(R(-44, -56, 88, 42), RED); ink(O([-44, -56], [-44, -14]), 5); ink(O([44, -56], [44, -14]), 5); for (let i = 0; i < 4; i++) ink(O([-42 + i * 21, -46], [-31 + i * 21, -8], [-21 + i * 21, -46]), 3.2, YEL); sh(E(0, -58, 44, 15), PAPER, 5, F); ink(O([-50, -96], [-10, -62]), 6, "#8a5a2a"); ink(O([52, -92], [14, -60]), 6, "#8a5a2a"); },
  钟: () => TOP.clock(), 鱼: () => TOP.fish(), 花: () => TOP.flower(), 书: () => TOP.book(),
  鞋: () => { sm([[-46, -56], [-14, -56], [-6, -36], [30, -28], [52, -12], [50, -2], [-48, -2]], BLU); sh(R(-50, -8, 104, 11, 5), PAPER, 4.4, F); for (let i = 0; i < 3; i++) ink(O([-8 + i * 12, -42 + i * 5], [0 + i * 12, -30 + i * 5]), 4, PAPER); },
  车: () => { sm([[-30, -46], [-18, -72], [22, -72], [36, -46]], SKY); ink(O([2, -72], [2, -46]), 4); sh(R(-56, -48, 112, 34, 11), YEL, 5, F); for (const x of [-30, 30]) { sh(E(x, -10, 15, 15), "#5d6275", 5, F); dot(x, -10, 5, PAPER); } },
  coin: () => { c.translate(0, -30); ART.money(); }, bomb: () => ART.bomb(), chest: () => { c.translate(0, -6); ART.chest(); }, boom: () => { c.save(); c.translate(0, -50); c.scale(0.72, 0.72); ART.boom(); c.restore(); }, rock: () => { sh(S([[-44, 0], [-40, -40], [-14, -66], [22, -62], [44, -34], [42, 0]]), "#c9c7d3", 5.6, { n: 4 }); ln([[-10, -46], [2, -36], [-4, -22]], 3.6); },
  thief: () => { c.save(); c.scale(0.62, 0.62); ART.thief(); c.restore(); },
  basket: () => { sh(L([-62, -48], [62, -48], [46, 0], [-46, 0]), BRN, 6, { n: 4 }); for (const y of [-32, -16]) ink(O([-54, y], [54, y]), 3, "#8a5a2a"); sh(R(-68, -58, 136, 14, 6), "#e0ab78", 5, F); },
  mole: () => { sm([[-40, 0], [-42, -50], [-22, -84], [22, -84], [42, -50], [40, 0]], BRN); for (const d of [-1, 1]) { dot(d * 14, -56, 5); ink(O([d * 24, -40], [d * 40, -44]), 3); ink(O([d * 24, -36], [d * 40, -34]), 3); } sh(E(0, -44, 10, 7), PNK, 4, F); ln([[-8, -32], [0, -28], [8, -32]], 3.6); po([[-6, -30], [6, -30], [5, -20], [-5, -20]], PAPER, 3); },
  helmet: () => { art.mole(); sh(S([[-46, -62], [-36, -92], [0, -106], [36, -92], [46, -62], [0, -68]]), RED, 5.4, { n: 3 }); fill(R(-6, -100, 12, 32, 4), YEL); },
  m0: () => { art.hole(); art.lip(); }, m1: () => { art.hole(); c.save(); c.translate(0, 2); art.mole(); c.restore(); art.lip(); }, m2: () => { art.hole(); c.save(); c.translate(0, 2); art.helmet(); c.restore(); art.lip(); }, m3: () => { art.hole(); art.lip(); text("啪", 0, -46, 40, YEL, { out: INK, ow: 9 }); },
  hole: () => { sh(E(0, -14, 58, 20), "#5b4a3d", 5.4, F); }, lip: () => { fill(S([[-62, -12], [-40, 4], [0, 9], [40, 4], [62, -12], [60, 16], [-60, 16]]), "#cbe8b8"); ln([[-60, -12], [-38, 4], [0, 9], [38, 4], [60, -12]], 5); },
  bulb: () => bulb("#efeae0"), bulbOn: () => { bulb(YEL); for (let i = 0; i < 7; i++) { const a = -2.9 + i * 0.44; ink(O([Math.cos(a) * 44, -58 + Math.sin(a) * 44], [Math.cos(a) * 58, -58 + Math.sin(a) * 58]), 5, "#e89b12"); } },
  watch: () => { for (const d of [-0.6, 0, 0.6]) ink(O([Math.sin(d) * 100, -100 - Math.cos(d) * 100], [Math.sin(d) * 118, -100 - Math.cos(d) * 118]), d ? 11 : 17); sh(E(0, -98, 100, 98), RED, 7, { n: 5 }); sh(E(0, -98, 80, 78), PAPER, 5, F); for (let i = 0; i < 12; i++) { const a = i * 0.5236; ink(O([Math.cos(a) * 68, -98 + Math.sin(a) * 67], [Math.cos(a) * 75, -98 + Math.sin(a) * 73]), i % 3 ? 3 : 6); } },
  石头: () => art.rock(), 剪刀: () => { for (const d of [-1, 1]) { sm([[d * 4, -40], [d * -30, -92], [d * -20, -96], [d * 12, -46]], "#dfe4ee"); } for (const d of [-1, 1]) { sh(E(d * 18, -16, 14, 16, d * 0.4), RED, 5, F); fill(E(d * 18, -16, 6, 8, d * 0.4), PAPER); } dot(0, -46, 4); }, 布: () => { sm([[-42, -76], [-14, -84], [16, -74], [44, -82], [40, -40], [44, -4], [12, -10], [-16, -2], [-42, -8]], SKY); ln([[-24, -58], [0, -62], [26, -56]], 3.4, BLU); ln([[-24, -34], [2, -38], [26, -32]], 3.4, BLU); },
  bag: () => { sh(S([[-14, -66], [-50, -28], [-44, 0], [44, 0], [50, -28], [14, -66]]), "#d9a574", 6, { n: 4 }); sm([[-18, -84], [0, -76], [18, -84], [12, -64], [-12, -64]], "#d9a574"); ink(O([-16, -66], [16, -66]), 6, RED); text("元", 0, -26, 34, "#8a5a00"); },
  cave: () => { sh(S([[-150, 0], [-140, -86], [-84, -150], [0, -164], [90, -146], [140, -80], [150, 0]]), "#cfcad8", 7, { n: 6 }); fill(S([[-64, 0], [-62, -66], [-30, -104], [30, -104], [62, -66], [64, 0]]), "#4a4756"); ink(S([[-64, 0], [-62, -66], [-30, -104], [30, -104], [62, -66], [64, 0]], false), 6); for (const [x, y] of [[-104, -60], [96, -96], [104, -34]]) ln([[x - 14, y], [x, y - 8], [x + 12, y + 3]], 4); },
  goal: () => { fill(R(-150, -130, 300, 130), "#eef6fb"); for (let i = 0; i < 13; i++) line(wob(O([-144 + i * 24, -128], [-144 + i * 24, 0]), 1), "#b9c9d6", 2); for (let i = 1; i < 6; i++) line(wob(O([-148, -130 + i * 24], [148, -130 + i * 24]), 1), "#b9c9d6", 2); ink(O([-150, 0], [-150, -132], [150, -132], [150, 0]), 11); ink(O([-190, 1], [190, 1]), 5, "#7fb98b"); },
  ball: () => { sh(E(0, -24, 24, 24), PAPER, 5, F); fill(L([0, -34], [10, -26], [6, -15], [-6, -15], [-10, -26]), INK); for (const a of [-1.57, -0.3, 0.95, 2.2, 3.45]) ink(O([Math.cos(a) * 11, -24 + Math.sin(a) * 11], [Math.cos(a) * 22, -24 + Math.sin(a) * 22]), 3); },
  rings: () => { for (const [r, col] of [[110, "#8fc3ff"], [72, PAPER], [36, RED], [11, YEL]] as const) sh(E(0, 0, r, r), col, 5, r > 60 ? { n: 3 } : F); },
  stone: () => stone(GRY), stoneMe: () => stone(YEL), flag: () => { po([[-9, -34], [9, -34], [9, 34], [-9, 34]], RED); },
};
const bulb = (col: string) => { sh(S([[-14, -26], [-32, -50], [-22, -82], [0, -90], [22, -82], [32, -50], [14, -26]]), col, 5.4, { n: 3 }); ln([[-10, -34], [-8, -54], [0, -46], [8, -54], [10, -34]], 3.4, "#a88a4a"); sh(R(-14, -28, 28, 22, 4), "#b9bcc9", 4.6, F); ink(O([-13, -17], [13, -19]), 3); };
const stone = (col: string) => { sh(E(0, 0, 25, 25), "#e3e2e8", 5.4, F); sh(E(0, 0, 13, 13), col, 4, F); };
const draws = (k: string): (() => void) => {
  if (art[k]) return art[k]; const [t, a, b] = k.split(":"); switch (t) {
    case "char": return () => { c.save(); c.scale(0.5, 0.5); drawChar(+a, (b || "a") as Pose); c.restore(); };
    case "card": return () => { for (const [x, r, col] of [[-16, -0.2, "#9cc8ff"], [0, 0, "#ff9d92"], [16, 0.2, YEL]] as const) { c.save(); c.translate(x, 0); c.rotate(r); sh(R(-25, -80, 50, 72, 7), col, 5.4, F); sh(E(0, -44, 13, 15), PAPER, 4, F); c.restore(); } };
    case "item": return () => { c.translate(0, -52); PICS[a as CardId](); };
    case "top": return TOP[a]; case "head": return () => { head(+a, 0, -46, 42); ink(E(0, -46, 43, 43), 5); };
    case "die": return () => { c.translate(-8, -40); die(+a)(); };
    case "disc": return () => sh(E(0, -50, 48, 48), a, 6.4, { n: 4 }); case "sq": return () => sh(R(-46, -96, 92, 92, 10), a, 6.4, { n: 4 });
    case "balloon": return () => { ln([[0, -6], [-6, 8], [6, 18], [0, 28]], 3.4); sh(S([[0, -4], [-38, -40], [-40, -78], [0, -108], [40, -78], [38, -40]]), a, 5.4, { n: 4 }); po([[0, -6], [-8, 4], [8, 4]], a, 4); ln([[-24, -74], [-18, -86], [-8, -92]], 5, PAPER); };
    case "wire": return () => { const p = O([-300, 0], [300, 0]).map(([x], i): Pt => [x, Math.sin(x / 46 + +b) * 9 + (i % 2) * 0.5]) as ReturnType<typeof O>; ink(p, 21); line(p, a, 12); for (const d of [-1, 1]) sh(R(d * 288 - 14, -20, 28, 40, 5), "#b9bcc9", 4.6, F); };
    case "horse": return () => horse(HORSE[+a], b === "1");
    case "floor": return () => { const w = +b; sh(R(-w / 2, -35, w, 34, 4), a, 4.4, { n: 3 }); if (w > 60) for (let x = -w / 2 + 22; x < w / 2 - 12; x += 34) sh(R(x - 7, -27, 14, 15, 2), SKY, 3, F); };
  } return () => {};
};
const horse = (col: string, st: boolean) => { const k = col === PAPER ? "#b9bcc9" : "#5b3a22", l = st ? [[-34, -50], [-18, -14], [22, 16], [36, 52]] : [[-34, -20], [-20, -36], [22, 34], [34, 20]]; for (const [x, q] of l) ink(O([x, -30], [(x + q) / 2 + 2, -14], [q, 0]), 8); ln([[-46, -52], [-62, -46], [-70, -26]], 9, k); sm([[-48, -56], [0, -60], [36, -60], [52, -92], [68, -98], [92, -72], [84, -62], [66, -66], [48, -28], [0, -24], [-44, -28]], col, 5.4); for (let i = 0; i < 4; i++) ink(O([56 - i * 7, -96 + i * 11], [42 - i * 7, -94 + i * 11]), 6, k); po([[58, -94], [62, -110], [70, -96]], col, 4); dot(70, -82, 4); };
const store = new Map<string, HTMLCanvasElement>(), RES = 2;
/** 画好的一张图：半宽 w，从 -up 到 down。 */
/** 人物按长相分开存，座位换了人物也不会拿到旧图 */
const as = (k: string) => (/^(char|head):/.test(k) ? k + "@" + worn(+k.split(":")[1]) : k);
const made = (k: string, w = 130, up = 160, down = 40) => { const id = [as(k), w, up].join(); let e = store.get(id); if (!e) { e = document.createElement("canvas"); e.width = w * 2 * RES; e.height = (up + down) * RES; const x = e.getContext("2d")!, old = use(x); x.scale(RES, RES); x.translate(w, up); let h = 7; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) % 99991; seed(h + 3); draws(k)(); if (old) use(old); store.set(id, e); } return e; };
/** 在画布上贴一张，脚底中点放在 (x,y)。 */
export const spr = (x: X, k: string, px: number, py: number, s = 1, rot = 0, w = 130, up = 160, down = 40) => { const e = made(k, w, up, down); x.save(); x.translate(px, py); if (rot) x.rotate(rot); x.scale(s, s); x.drawImage(e, -w, -up, w * 2, up + down); x.restore(); };
/** 用完就扔，免得越积越多。 */
export const forget = (head: string) => { for (const k of store.keys()) if (k.startsWith(head)) store.delete(k); };
const urls = new Map<string, [string, number]>();
/** 网页里的一张图，高 h 像素（负数表示按原图的几倍）。边上的空白自动裁掉。 */
export const pic = (k: string, h: number, css = "") => {
  const id = as(k); let u = urls.get(id); if (!u) { const e = k.startsWith("wire") ? made(k, 310, 30, 30) : /^(cave|goal|watch)$/.test(k) ? made(k, 200, 230, 20) : made(k), x = e.getContext("2d")!, d = x.getImageData(0, 0, e.width, e.height).data; let a = e.width, b = e.height, r = 0, q = 0; for (let i = 0; i < e.height; i += 2) for (let j = 0; j < e.width; j += 2) if (d[(i * e.width + j) * 4 + 3]) { a = Math.min(a, j); r = Math.max(r, j); b = Math.min(b, i); q = Math.max(q, i); } const t = document.createElement("canvas"); t.width = r - a + 5; t.height = q - b + 5; t.getContext("2d")!.drawImage(e, 2 - a, 2 - b); urls.set(id, (u = [t.toDataURL("image/png"), t.height / RES])); }
  return `<img src="${u[0]}" alt="" draggable="false" style="height:${h < 0 ? Math.round(-h * u[1]) : h}px;pointer-events:none;vertical-align:middle;${css}">`;
};
/** 给一个按钮换颜色，空着就换回来。 */
export const tone = (b: HTMLElement, col = "") => { if (col) b.style.setProperty("--f", frameOf(col)); else b.style.removeProperty("--f"); };
/** 带墨边的大字。 */
export const shout = (t: string, col = "#fff", size = 54) => `<div class="tick" style="font-size:${size}px;color:${col};-webkit-text-stroke:${Math.round(size * 0.2)}px ${INK};paint-order:stroke fill">${t}</div>`;
export const word = (x: X, t: string, cx: number, cy: number, size = 34, col = INK, out = "") => { x.font = `${size}px ${FONT}`; x.textAlign = "center"; x.textBaseline = "middle"; if (out) { x.lineJoin = "round"; x.strokeStyle = out; x.lineWidth = size * 0.24; x.strokeText(t, cx, cy); } x.fillStyle = col; x.fillText(t, cx, cy); };
/** 直接在小游戏画布上动笔：同一个编号每帧都抖得一样，不会闪。 */
export const pen = (x: X, id: number, f: () => void) => { const old = use(x); seed(id + 1); f(); if (old) use(old); };
export { BLU, GRN, INK, L, O, ORG, PAPER, PNK, PUR, R as BOX, RED, SKIN, SKY, TEA, YEL, E, fill, ink, line, mv, sh };
