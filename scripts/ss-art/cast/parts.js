/* 八个角色共用的五官、手和外套。坐标是 512×512 一格，都朝左前方看。 */
import { INK, curve, dots, fill, furry, rnd, shape, stroke, swirl, ticks, weave } from "./ink.js";
export const EYE = "#fdf9e0", IRIS = "#8cc63f", TOOTH = "#fffdf0", MAW = "#5c1626", TONGUE = "#e8808a";

/** 一只眼睛。mood 决定上下眼皮；far 是远的那只（小一点） */
export function eye(g, x, y, r, mood, { skin, dark, iris = IRIS, look = [-.32, .06], tilt = 0, slit = true, bag = true } = {}) {
  g.save(); g.translate(x, y); g.rotate(tilt);
  const wide = mood === "caught", rx = r * 1.16, ry = r * (wide ? 1.16 : .92);
  const lid = { calm: -.42, sweat: -.62, smug: -.18, caught: -2, guard: -.12, "guard-smug": -.2 }[mood], low = { calm: .72, sweat: .85, smug: .42, caught: 2, guard: .46, "guard-smug": .5 }[mood];
  const ball = [[-rx, 0, 0], [-rx * .55, -ry * .85], [rx * .25, -ry], [rx * .95, -ry * .3], [rx * .82, ry * .55], [0, ry], [-rx * .7, ry * .72]];
  if (bag) { stroke(g, [[-rx * .8, ry * 1.25], [0, ry * 1.55], [rx * .9, ry * 1.05]], { w: r * .16 }); ticks(g, [-rx * .3, ry * 1.62], [rx * .6, ry * 1.45], 4, r * .1, r * .26, { w: r * .1, color: dark }); }
  shape(g, ball, EYE, { w: r * .22, inside: () => {
    const px = look[0] * rx * (wide ? .1 : 1), py = look[1] * ry, ir = r * (wide ? .36 : .56);
    if (wide) ticks(g, [rx * .55, -ry * .3], [rx * .5, ry * .4], 3, rx * .4, 0, { w: r * .07, color: "#d86b6b" });
    g.fillStyle = iris; g.beginPath(); g.ellipse(px, py, ir, ir * 1.08, 0, 0, 7); g.fill();
    g.fillStyle = "#00000030"; g.beginPath(); g.ellipse(px, py - ir * .5, ir, ir * .55, 0, 0, 7); g.fill();
    stroke(g, Array.from({ length: 13 }, (_, i) => [px + Math.cos(i * .524) * ir, py + Math.sin(i * .524) * ir * 1.08]), { w: r * .12, taper: false });
    g.fillStyle = INK; g.beginPath(); g.ellipse(px, py, ir * (wide ? .4 : slit ? .26 : .5), ir * (slit && !wide ? .82 : .5), 0, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.ellipse(px - ir * .38, py - ir * .42, ir * .24, ir * .2, 0, 0, 7); g.fill();
    if (lid > -1.5) { const t = mood === "sweat" ? .3 : mood === "guard" ? -.05 : -.22; fill(g, [[-rx * 1.6, -ry * 1.8, 1], [rx * 1.6, -ry * 1.8, 1], [rx * 1.5, ry * (lid + t), 1], [0, ry * (lid - .1)], [-rx * 1.5, ry * (lid - t), 1]], skin); stroke(g, [[-rx * 1.3, ry * (lid - t)], [0, ry * (lid - .1)], [rx * 1.4, ry * (lid + t)]], { w: r * .26, taper: false }); ticks(g, [-rx * .5, ry * lid - r * .1], [rx * .5, ry * lid - r * .14], 4, r * .05, -r * .24, { w: r * .08, color: dark }); }
    if (low < 1.5) { fill(g, [[-rx * 1.6, ry * 1.9, 1], [rx * 1.6, ry * 1.9, 1], [rx * 1.4, ry * (low - .15), 1], [0, ry * (low + .06)], [-rx * 1.4, ry * low, 1]], skin); stroke(g, [[-rx * 1.2, ry * low], [0, ry * (low + .06)], [rx * 1.2, ry * (low - .15)]], { w: r * .13, taper: false }); }
  } });
  stroke(g, [[rx * .9, -ry * .25], [rx * 1.25, -ry * .42], [rx * 1.5, -ry * .75]], { w: r * .2 });
  g.restore();
}
/** 眉毛：一撮短毛排成的粗笔 */
export function brow(g, a, b, mood, color = INK, w = 11) {
  const up = { calm: 0, sweat: 1, smug: -.6, caught: .4, guard: -1.2, "guard-smug": -.3 }[mood], lift = { caught: -20, sweat: -9, smug: -3, calm: 0, guard: 5, "guard-smug": -4 }[mood];
  const p = [[a[0], a[1] + lift - up * 0], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + lift - 6], [b[0], b[1] + lift + up * -9]];
  if (up > 0) { p[0][1] += 7; p[2][1] -= 4; } if (up < 0) { p[0][1] += 0; }
  stroke(g, p, { w, color, rag: 1.8 });
  ticks(g, p[0], p[2], 6, 3, -9, { w: 3.4, color });
}
export function sweat(g, list) { for (const [x, y, s, a = 0] of list) { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); shape(g, [[0, -22, 1], [9, -2], [10, 10], [0, 18], [-10, 10], [-9, -2]], "#9bdcf0", { w: 4.5, inside: () => { fill(g, [[3, -8], [12, 4], [6, 20], [0, 12]], "#5fb4d8"); g.fillStyle = "#fff"; g.beginPath(); g.ellipse(-4, 6, 2.4, 4.5, .3, 0, 7); g.fill(); } }); g.restore(); } }
/** 一排牙：在嘴的形状里按上下两排画 */
export function teeth(g, mouth, n, { fang = false, mid = .5 } = {}) {
  shape(g, mouth, TOOTH, { w: 6, inside: () => {
    const xs = mouth.map((p) => p[0]), ys = mouth.map((p) => p[1]), l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
    const line = (k) => { const x = l + (r - l) * k, q = curve(mouth, true).filter((p) => Math.abs(p[0] - x) < 4).map((p) => p[1]); return q.length ? Math.min(...q) + (Math.max(...q) - Math.min(...q)) * mid : (t + b) / 2; };
    stroke(g, [.02, .25, .5, .75, .98].map((k) => [l + (r - l) * k, line(k)]), { w: 3.6 });
    for (let i = 1; i < n; i++) { const x = l + (r - l) * (i / n); stroke(g, [[x - 1, t], [x + 1.5, (t + b) / 2], [x, b]], { w: 3 }); }
    ticks(g, [r - (r - l) * .22, t], [r, t], 4, 0, b - t, { w: 3, color: "#d9cfa0" });
  } });
}
/** 搭在箱子上的手：袖口、手背、三根弯下来的手指。flip 是右手 */
export function paw(g, x, y, flip, c, { coat, dark, claw = "#f6e7b8", cuff = "#fffdf0", big = 1, web = false } = {}) {
  // 只要两只手（搭在箱子和台面上的那一层）：把前面画的都擦掉，袖子也不画
  if (g.handsOnly && !flip) { g.save(); g.resetTransform(); g.clearRect(0, 0, 9999, 9999); g.restore(); }
  g.save(); g.translate(x, y); g.scale(flip ? -big : big, big);
  if (!g.handsOnly) shape(g, [[-118, 140, 1], [-104, 62], [-66, 16], [-34, -6, 1], [2, 44, 1], [-26, 84], [-34, 140, 1]], coat, { w: 7, inside: () => { fill(g, [[-60, 150], [-46, 84], [-6, 42], [30, 50], [0, 150]], dark); ticks(g, [-92, 70], [-66, 40], 5, 16, 12, { w: 3, color: dark }); weave(g, [-120, 60, -30, 150], dark, { keep: () => .55 }); } });
  shape(g, [[-40, -14, 1], [-28, -20, 1], [16, 40, 1], [4, 52, 1]], cuff, { w: 5 });
  const skin = [[-30, -16], [-8, -36], [30, -40], [62, -26], [74, -2], [66, 20], [40, 30], [10, 38]];
  shape(g, skin, c.fur, { w: 6.5, inside: () => { fill(g, [[-10, 44], [10, 16], [44, 8], [86, 0], [80, 50]], c.shade); ticks(g, [-14, -16], [8, -24], 4, 9, 8, { w: 2.8, color: c.shade }); } });
  for (const [fx, fy, h] of [[56, 4, 34], [32, 8, 40], [8, 14, 38]]) {
    shape(g, [[fx - 14, fy - 6], [fx, fy - 15], [fx + 14, fy - 6], [fx + 14, fy + h * .55], [fx + 2, fy + h], [fx - 12, fy + h * .6]], c.fur, { w: 5.5, inside: () => { fill(g, [[fx + 4, fy - 10], [fx + 20, fy], [fx + 18, fy + h + 6], [fx + 2, fy + h + 4], [fx + 8, fy + h * .5]], c.shade); stroke(g, [[fx - 7, fy + 5], [fx, fy + 2], [fx + 7, fy + 5]], { w: 3 }); } });
    if (claw) shape(g, [[fx - 6, fy + h - 9], [fx + 3, fy + h - 12], [fx + 7, fy + h - 6], [fx - 2, fy + h + 9, 1]], claw, { w: 4 });
    else if (web) dots(g, [[fx + 1, fy + h - 4]], 7, c.shade);
  }
  g.restore();
}
/** 外套身子。wide 是肩宽倍数；under 画领口里面，lapel 画翻领上的花 */
export function body(g, { coat, dark, wide = 1, y = 0, under, lapel = coat, trim, buttons, pattern, lapels = true }) {
  const X = (x) => 262 + (x - 262) * wide, P = (p) => p.map(([x, q, c]) => [X(x), q + y, c]);
  shape(g, P([[52, 520, 1], [66, 420], [112, 352], [196, 318], [336, 314], [418, 350], [462, 424], [478, 520, 1]]), coat, { w: 8, inside: () => {
    fill(g, P([[352, 300], [336, 380], [350, 440], [330, 530], [500, 530], [500, 380], [440, 330]]), dark);
    weave(g, [X(300), 330 + y, X(480), 520], coat, { keep: (x) => .5 * Math.max(0, 1 - (x - X(330)) / 150) + .12 });
    weave(g, [X(60), 400 + y, X(230), 520], dark, { keep: (x, q) => .1 + .75 * ((q - 400) / 120) });
    ticks(g, P([[120, 366]])[0], P([[180, 336]])[0], 6, 8, 20, { w: 3.2, color: dark });
    pattern?.(g, X);
  } });
  under(g, X, y);
  const lap = (p, sg) => shape(g, P(p), lapel, { w: 7, inside: () => { stroke(g, P(p.map(([a, b]) => [a + sg * 7, b + 4])).slice(0, 4), { w: 3, color: dark }); swirl(g, X(p[2][0] + sg * 20), p[2][1] - 22 + y, 11, sg, dark, 3.6); swirl(g, X(p[3][0] + sg * 13), p[3][1] - 34 + y, 8, -sg, dark, 3.2); ticks(g, P([p[1]])[0], P([p[2]])[0], 4, sg * 13, 7, { w: 2.8, color: dark }); } });
  if (lapels) lap([[186, 316, 1], [150, 344], [128, 398, 1], [158, 404, 1], [148, 424, 1], [232, 522, 1], [246, 522, 1], [214, 400]], 1);
  if (lapels) lap([[330, 312, 1], [376, 344], [398, 402, 1], [366, 406, 1], [380, 428, 1], [286, 522, 1], [262, 522, 1], [300, 400]], -1);
  if (trim) trim(g, X, y);
  if (buttons) for (const [bx, by] of buttons) { shape(g, [[X(bx) - 9, by], [X(bx), by - 9], [X(bx) + 9, by], [X(bx), by + 9]], "#f3bd2e", { w: 4 }); dots(g, [[X(bx) - 2, by - 2]], 2.4, "#fff3b0"); }
}
export const shirtTie = (tie, stripe, shirt = "#fdfaea") => (g, X, y) => {
  shape(g, [[X(186), 312 + y, 1], [X(330), 310 + y, 1], [X(296), 440 + y], [X(262), 524, 1], [X(226), 430 + y]], shirt, { w: 6, inside: () => { ticks(g, [X(300), 330 + y], [X(280), 420 + y], 8, 26, 4, { w: 3, color: "#cfc9ab" }); } });
  shape(g, [[X(238), 356 + y, 1], [X(272), 354 + y, 1], [X(280), 390 + y], [X(288), 480 + y], [X(262), 530, 1], [X(238), 480 + y], [X(236), 390 + y]], tie, { w: 5.5, inside: () => { for (let q = 400; q < 540; q += 26) stroke(g, [[X(228), q + 14 + y], [X(262), q + y], [X(298), q - 12 + y]], { w: 5, color: stripe, taper: false }); fill(g, [[X(268), 350 + y], [X(300), 350 + y], [X(300), 540], [X(270), 540], [X(274), 440 + y]], "#00000026"); } });
  shape(g, [[X(234), 330 + y, 1], [X(276), 328 + y, 1], [X(272), 360 + y, 1], [X(240), 362 + y, 1]], tie, { w: 5 });
  shape(g, [[X(184), 308 + y, 1], [X(236), 334 + y, 1], [X(208), 376 + y, 1], [X(176), 334 + y, 1]], shirt, { w: 5.5 });
  shape(g, [[X(332), 306 + y, 1], [X(276), 332 + y, 1], [X(304), 374 + y, 1], [X(342), 332 + y, 1]], shirt, { w: 5.5 });
};
export const UNIFORM = { coat: "#2f4f9e", dark: "#1c2f66" };
export function star(g, x, y, r) { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5 + .06, q = i % 2 ? r * .46 : r; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q, 1]); } shape(g, p, "#f3bd2e", { w: 4.5, inside: () => { fill(g, [[x, y - r], [x + r * 1.2, y - r], [x + r, y + r], [x, y + r]], "#c98a12"); } }); }
/** 警长大盖帽。戴在 (x,y) 上，s 大小，a 歪多少 */
export function guardCap(g, x, y, s, a = -.12) {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
  shape(g, [[-104, -34], [-112, -72], [-60, -104], [20, -112], [98, -92], [116, -58], [100, -30], [0, -18]], UNIFORM.coat, { w: 7, inside: () => { fill(g, [[20, -130], [140, -110], [140, 0], [40, 0], [52, -60]], UNIFORM.dark); weave(g, [-20, -110, 60, -20], UNIFORM.dark, { keep: (q) => .2 + (q + 20) / 120 }); ticks(g, [-90, -58], [-50, -82], 5, 9, 16, { w: 3.2, color: UNIFORM.dark }); } });
  shape(g, [[-98, -38, 1], [0, -24], [100, -36, 1], [96, -4, 1], [0, 8], [-94, -6, 1]], "#1b2446", { w: 6, inside: () => { stroke(g, [[-96, -14], [0, 0], [98, -12]], { w: 4, color: "#f3bd2e", taper: false }); } });
  shape(g, [[-100, -8, 1], [0, 6], [60, 2, 1], [20, 26], [-60, 34], [-122, 22]], "#141a33", { w: 6, inside: () => { fill(g, [[-100, 6], [-40, 14], [-20, 20], [-90, 22]], "#4a5a94"); } });
  star(g, -30, -56, 21);
  g.restore();
}
/** 被抓时脑袋两边的惊吓线 */
export function shock(g) { for (const [a, b, d, e] of [[62, 150, -26, -16], [50, 196, -32, 0], [444, 146, 26, -16], [456, 192, 32, 0]]) stroke(g, [[a, b], [a + d / 2, b + e / 2], [a + d, b + e]], { w: 8 }); }
export const uniform = (wide = 1) => ({ ...UNIFORM, wide, under: shirtTie("#1b2446", "#2f4f9e"), buttons: [[206, 452], [318, 452], [214, 496], [310, 496]], trim: (h, X) => star(h, X(112), 424, 20) });
export const oval = (x, y, rx, ry, a = 0) => Array.from({ length: 10 }, (_, i) => { const t = i * Math.PI / 5, u = Math.cos(t) * rx, v = Math.sin(t) * ry; return [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]; });
export const is = (mood) => ({ guard: mood.startsWith("guard"), grin: mood === "smug" || mood === "guard-smug", caught: mood === "caught", nervous: mood === "sweat", stern: mood === "guard" });
export { curve, dots, fill, furry, rnd, shape, stroke, swirl, ticks, weave, INK };
