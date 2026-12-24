import { MAW, TONGUE, UNIFORM, body, brow, eye, fill, furry, guardCap, paw, shape, shirtTie, stroke, sweat, teeth, ticks, weave, dots, star, INK } from "./parts.js";
const c = { fur: "#e0742c", shade: "#a94a17", pale: "#f8ecc9", paleShade: "#d9bf86" };
export default function fox(g, mood) {
  const guard = mood.startsWith("guard"), up = mood === "caught" ? -10 : 0, grin = mood === "smug" || mood === "guard-smug";
  const suit = guard ? UNIFORM : { coat: "#2b8a80", dark: "#175c58" };
  // 远耳朵
  const ear = (p, inner, a) => { shape(g, furry(p, { amp: 5, step: 22 }), c.fur, { w: 7, raw: true, inside: () => { fill(g, inner, "#4a2413"); ticks(g, a[0], a[1], 6, a[2], a[3], { w: 4, color: c.pale }); } }); };
  g.save(); g.translate(0, up);
  const lay = mood === "sweat" ? 26 : 0;
  ear([[176, 130, 1], [150 - lay, 60 + lay], [146 - lay * 1.6, 8 + lay * 2, 1], [204, 52], [244, 104, 1]], [[176, 120], [160 - lay, 50 + lay], [152 - lay, 20 + lay * 2], [196, 62], [216, 112]], [[186, 118], [214, 104], -6, -34]);
  g.restore();
  body(g, { ...suit, wide: .9, under: guard ? shirtTie("#1b2446", "#2f4f9e") : shirtTie("#8cc63f", "#5d8f22"), buttons: guard ? [[206, 452], [318, 452], [214, 496], [310, 496]] : null, trim: guard ? (h, X) => star(h, X(118), 420, 20) : (h) => {
    // 长围巾
    shape(h, [[170, 306], [250, 336], [348, 300], [366, 330], [300, 372], [226, 374], [166, 340]], "#c8323f", { w: 7, inside: () => { fill(h, [[260, 380], [280, 340], [372, 300], [380, 360]], "#8c1b2c"); ticks(h, [186, 322], [330, 330], 9, 5, 26, { w: 3.2, color: "#8c1b2c" }); } });
    shape(h, [[288, 356], [338, 346], [368, 430], [382, 496, 1], [332, 506, 1], [312, 430]], "#c8323f", { w: 7, inside: () => { for (const q of [396, 426, 456]) stroke(h, [[290, q + 8], [336, q], [390, q - 8]], { w: 9, color: "#f3d79a", taper: false }); fill(h, [[346, 340], [390, 340], [400, 510], [362, 510]], "#8c1b2c80"); } });
    ticks(h, [336, 502], [380, 494], 6, 3, 18, { w: 4 });
  } });
  g.save(); g.translate(0, up);
  // 头
  const jaw = mood === "caught" ? 34 : 0;
  if (jaw) shape(g, [[150, 286], [176, 330], [214, 350], [262, 336], [290, 290]], MAW, { w: 7, inside: () => fill(g, [[176, 340], [206, 318], [252, 326], [250, 356], [200, 364]], TONGUE) });
  const head = [[176, 128], [256, 104], [336, 126], [378, 182], [404, 256], [372, 288], [322, 312], [262, 322 - jaw * .4], [196, 312 - jaw * .5], [140, 292 - jaw * .3], [100, 270], [96, 248], [130, 232], [156, 206], [158, 166]];
  shape(g, furry(head, { amp: 15, step: 17, from: .24, to: .5 }), c.fur, { w: 8, raw: true, inside: () => {
    fill(g, [[330, 90], [352, 190], [350, 250], [420, 330], [460, 200]], c.shade);
    // 白脸颊和下巴
    const pale = [[92, 262], [150, 256], [206, 262], [236, 238], [282, 226], [322, 232], [372, 262], [420, 300], [330, 350], [100, 350]];
    fill(g, furry(pale, { amp: 13, step: 15, from: .1, to: .62 }), c.pale, true);
    fill(g, [[230, 306], [300, 292], [352, 262], [420, 300], [330, 350], [200, 350]], c.paleShade);
    ticks(g, [300, 262], [366, 268], 7, 16, 17, { w: 3.4 });
    ticks(g, [290, 122], [350, 150], 7, 12, 16, { w: 3.6, color: c.shade }); weave(g, [300, 130, 370, 230], c.shade, { keep: () => .42 });
    // 鼻梁
    ticks(g, [186, 206], [206, 236], 7, 17, -4, { w: 3, color: c.shade }); ticks(g, [212, 150], [236, 150], 5, -2, 20, { w: 3.4, color: c.shade });
    stroke(g, [[196, 192], [186, 214], [158, 236], [128, 244]], { w: 4 });
  } });
  // 胡子点和鼻头
  dots(g, [[160, 268], [178, 274], [170, 282], [194, 268], [200, 281], [214, 272]], 2.8, "#a98a4e");
  shape(g, [[88, 244], [106, 234], [128, 238], [132, 252], [116, 266], [94, 264]], "#2f1a12", { w: 5, inside: () => { g.fillStyle = "#8d7768"; g.beginPath(); g.ellipse(106, 244, 9, 4, -.2, 0, 7); g.fill(); } });
  if (grin) teeth(g, [[124, 284, 1], [170, 290], [226, 284], [286, 256, 1], [280, 282], [232, 308], [172, 312], [138, 302]], 9);
  else if (mood === "sweat") { teeth(g, [[142, 290], [186, 286], [234, 292], [262, 284], [258, 300], [226, 306], [186, 302], [150, 304]], 8, { mid: .5 }); }
  else if (jaw) { stroke(g, [[122, 274], [160, 288], [220, 292], [290, 272]], { w: 7 }); for (const x of [156, 240]) shape(g, [[x, 288, 1], [x + 16, 290, 1], [x + 7, 310, 1]], "#fffdf0", { w: 4 }); }
  else if (mood === "guard") { stroke(g, [[122, 274], [160, 284], [214, 288], [262, 296]], { w: 6.5 }); stroke(g, [[258, 286], [270, 298], [266, 310]], { w: 5 }); }
  else { stroke(g, [[122, 272], [150, 292], [206, 298], [256, 282], [282, 258]], { w: 6.5 }); stroke(g, [[274, 252], [288, 256], [292, 268]], { w: 5 }); shape(g, [[196, 296, 1], [210, 296, 1], [204, 310, 1]], "#fffdf0", { w: 3.6 }); }
  const e = { skin: c.fur, dark: c.shade };
  eye(g, 176, 196, 19, mood, { ...e, tilt: .1 }); eye(g, 258, 192, 27, mood, { ...e, tilt: -.06 });
  brow(g, [152, 168], [196, 164], mood, INK, 9); brow(g, [226, 156], [296, 150], mood, INK, 12);
  // 近耳朵和帽子
  ear([[292, 116, 1], [306, 60 + lay], [340 + lay * 2, 2 + lay * 2, 1], [372 + lay, 66 + lay], [376, 150, 1]], [[312, 116], [320 + lay, 60 + lay], [340 + lay * 1.6, 24 + lay * 2], [360 + lay * .6, 80 + lay], [362, 140]], [[318, 122], [358, 138], 5, -44]);
  const hop = mood === "caught" ? -34 : 0;
  if (guard) guardCap(g, 246, 128, .86, -.08);
  else { g.save(); g.translate(0, hop); g.rotate(hop ? -.07 : 0);
    shape(g, [[150, 142], [136, 104], [176, 62], [248, 46], [318, 64], [338, 104], [312, 128], [236, 126], [180, 138]], "#c8323f", { w: 8, inside: () => { fill(g, [[270, 30], [350, 60], [360, 140], [240, 140], [306, 104]], "#8c1b2c"); weave(g, [230, 60, 320, 124], "#8c1b2c", { keep: (x) => (x - 220) / 110 }); ticks(g, [160, 100], [214, 66], 6, 9, 15, { w: 3.4, color: "#8c1b2c" }); } });
    shape(g, [[154, 146, 1], [168, 126], [240, 112], [312, 116], [326, 134, 1], [240, 134]], "#8c1b2c", { w: 6 }); stroke(g, [[246, 48], [252, 34], [264, 26]], { w: 9 }); g.restore(); }
  // 单片眼镜
  if (!guard && mood !== "caught") { g.lineWidth = 6; g.strokeStyle = "#d9a21f"; g.beginPath(); g.ellipse(258, 194, 41, 39, 0, 0, 7); g.stroke(); stroke(g, Array.from({ length: 22 }, (_, i) => [258 + Math.cos(i * .3) * 45, 194 + Math.sin(i * .3) * 43]), { w: 3.4, taper: false }); stroke(g, [[300, 212], [322, 270], [318, 340]], { w: 4, color: "#d9a21f" }); g.fillStyle = "#ffffff4a"; g.beginPath(); g.moveTo(232, 172); g.lineTo(246, 162); g.lineTo(290, 212); g.lineTo(278, 224); g.fill(); }
  if (mood === "sweat") sweat(g, [[352, 196, 1.15, .2], [386, 232, .8, .3], [128, 190, .8, -.2]]);
  if (mood === "caught") for (const [a, b, d, e2] of [[70, 170, -26, -12], [64, 210, -30, 2], [420, 160, 26, -14], [428, 200, 30, 0]]) stroke(g, [[a, b], [a + d / 2, b + e2 / 2], [a + d, b + e2]], { w: 8 });
  g.restore();
  paw(g, 104, 398, false, c, suit); paw(g, 408, 398, true, c, suit);
}
