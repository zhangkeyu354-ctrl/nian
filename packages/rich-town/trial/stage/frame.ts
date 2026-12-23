// 界面上的框（按钮、面板、头像条）也用同一支笔画：开局画几张小图，交给网页当边框拉伸。
import { INK, OWNER, PAPER, R, YEL, ink, fill, seed, use, wob, dark } from "./pen.ts";
const N = 96, K = 3;
/** 一张框：颜色、线宽、圆角、下面露出来的厚边。 */
function frame(i: number, col: string, o: { w?: number; r?: number; drop?: number; dropCol?: string; line?: string } = {}) {
  const e = document.createElement("canvas"); e.width = e.height = N * K; const x = e.getContext("2d")!, w = o.w ?? 5, d = o.drop ?? 5, r = o.r ?? 20; x.scale(K, K); const old = use(x); seed(i * 13 + 5);
  const p = wob(R(w, w, N - w * 2, N - w * 2 - d, r), 1.5, 0.05, i * 7), q = p.map(([a, b]) => [a + d * 0.35, b + d]) as typeof p; q.close = true; if (d) { fill(q, o.dropCol ?? INK); ink(q, w * 0.9, o.dropCol && o.dropCol !== INK ? INK : INK); } fill(p, col); ink(p, w, o.line ?? INK); if (old) use(old); return `url(${e.toDataURL("image/png")})`;
}
export function frames() {
  const s = document.documentElement.style, set = (n: string, v: string) => s.setProperty("--f-" + n, v);
  set("paper", frame(1, PAPER)); set("go", frame(2, YEL)); set("alt", frame(3, "#ffe7a6")); set("down", frame(4, "#f3e6c4", { drop: 1 })); set("off", frame(5, "#efeae0", { line: "#aaa39a", dropCol: "#c9c2b6", drop: 3 })); set("box", frame(6, PAPER, { w: 4.4, r: 17, drop: 4 })); set("it", frame(7, "#fff7e2", { w: 2.6, r: 14, drop: 0, line: "#5b5563" })); set("cur", frame(8, "#ffe7a6", { w: 3.6, r: 14, drop: 0 })); set("card", frame(9, PAPER, { drop: 7, dropCol: YEL }));
  OWNER.forEach((c, i) => { set("p" + i, frame(20 + i, PAPER, { r: 17, w: 4.6 })); set("on" + i, frame(30 + i, "#fff0c0", { r: 17, w: 4.6, drop: 8, dropCol: c })); set("see" + i, frame(40 + i, "#fff", { r: 17, w: 6, drop: 8, dropCol: dark(c, 0.9) })); });
}
const tones = new Map<string, string>();
/** 任意颜色的按钮框。 */
export const frameOf = (col: string) => { let v = tones.get(col); if (!v) { const n = "--f-t" + tones.size; document.documentElement.style.setProperty(n, frame(60 + tones.size, col)); tones.set(col, (v = `var(${n})`)); } return v; };
