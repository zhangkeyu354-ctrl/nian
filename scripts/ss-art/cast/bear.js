import { INK, MAW, TONGUE, body, brow, dots, eye, fill, furry, guardCap, is, oval, paw, shape, shock, stroke, sweat, teeth, ticks, uniform, weave } from "./parts.js";
const c = { fur: "#8d5a30", shade: "#5c361a", pale: "#dcb47c", paleShade: "#b38850" };
export default function bear(g, mood) {
  const m = is(mood), shirt = { coat: "#c8483a", dark: "#7f241f" }, den = "#4377b4", denD = "#274a7a";
  body(g, m.guard ? uniform(1.14) : { ...shirt, wide: 1.14, lapels: false, pattern: (h) => { h.globalAlpha = .55; for (let x = 0; x < 540; x += 40) stroke(h, [[x, 300], [x + 4, 420], [x, 540]], { w: 13, color: shirt.dark, taper: false }); for (let y = 330; y < 540; y += 40) stroke(h, [[-20, y], [260, y + 6], [560, y]], { w: 13, color: shirt.dark, taper: false }); h.globalAlpha = 1; for (let x = 20; x < 540; x += 40) stroke(h, [[x, 300], [x, 540]], { w: 3, color: "#f0c23c", taper: false }); }, under: (h, X) => {
    for (const s of [1, -1]) { const f = (x) => X(262 + (x - 262) * s); shape(h, [[f(150), 326, 1], [f(186), 314, 1], [f(208), 440, 1], [f(176), 446, 1]], den, { w: 6.5, inside: () => stroke(h, [[f(158), 326], [f(184), 446]], { w: 3, color: "#a9c8e6" }) }); }
    shape(h, [[X(170), 424, 1], [X(262), 432], [X(354), 424, 1], [X(372), 530, 1], [X(152), 530, 1]], den, { w: 7, inside: () => { fill(h, [[X(300), 420], [X(380), 420], [X(380), 540], [X(290), 540]], denD); stroke(h, [[X(176), 436], [X(262), 444], [X(348), 436]], { w: 3.4, color: "#a9c8e6" }); shape(h, [[X(222), 462, 1], [X(302), 462, 1], [X(300), 540, 1], [X(224), 540, 1]], den, { w: 5 }); weave(h, [X(170), 440, X(222), 530], denD, { keep: () => .5 }); } });
    for (const x of [193, 331]) { shape(h, oval(X(x), 440, 12, 12), "#e9b52f", { w: 5 }); }
  } });
  g.save(); g.translate(0, m.caught ? -8 : 0);
  const lay = m.nervous ? 14 : 0;
  for (const [x, y, r] of [[122, 132, 40], [394, 128, 46]]) shape(g, furry(oval(x + (x > 250 ? lay : -lay), y + lay, r, r), { amp: 8, step: 17 }), c.fur, { w: 8, raw: true, inside: () => { fill(g, oval(x + (x > 250 ? lay : -lay), y + 6 + lay, r * .58, r * .6), c.pale); ticks(g, [x - 16, y + 24 + lay], [x + 16, y + 24 + lay], 6, 0, -28, { w: 3.6, color: c.shade }); } });
  if (m.caught) shape(g, [[126, 316], [150, 366], [210, 390], [272, 370], [298, 310]], MAW, { w: 8, inside: () => fill(g, [[154, 380], [196, 346], [256, 354], [262, 390], [200, 410]], TONGUE) });
  const u = m.caught ? 20 : 0, head = [[132, 168], [184, 124], [262, 110], [346, 128], [402, 184], [424, 262], [398, 324], [330, 358], [246, 366 - u], [164, 350 - u], [110, 312], [94, 262], [104, 208]];
  shape(g, furry(head, { amp: 16, step: 18, from: .3, to: .62 }), c.fur, { w: 9, raw: true, inside: () => {
    fill(g, [[350, 90], [372, 200], [376, 290], [320, 370], [470, 370], [470, 150]], c.shade); weave(g, [290, 230, 390, 346], c.shade, { keep: () => .5 }); ticks(g, [320, 300], [388, 276], 7, 14, 20, { w: 4 }); ticks(g, [120, 230], [128, 196], 5, 13, 12, { w: 3.6, color: c.shade }); ticks(g, [206, 176], [244, 172], 6, 2, 26, { w: 4, color: c.shade });
  } });
  shape(g, furry([[118, 262], [156, 232], [216, 226], [270, 246], [292, 288], [270, 330 - u * .6], [210, 348 - u], [148, 334 - u], [112, 302]], { amp: 6, step: 20 }), c.pale, { w: 6.5, raw: true, inside: () => { fill(g, [[110, 320], [200, 326], [260, 300], [276, 250], [330, 260], [310, 370], [110, 370]], c.paleShade); } });
  dots(g, [[140, 288], [152, 300], [168, 290], [226, 286], [242, 296], [250, 280]], 3, "#8f6a37");
  shape(g, [[132, 240], [160, 222], [196, 224], [212, 240], [196, 264], [168, 272], [142, 260]], "#2a1812", { w: 6, inside: () => fill(g, [[148, 240], [166, 230], [186, 233], [168, 243]], "#8d7768") });
  stroke(g, [[172, 270], [172, 288], [174, 300]], { w: 6 });
  if (m.grin) teeth(g, [[122, 298, 1], [172, 306], [224, 302], [276, 276, 1], [270, 306], [226, 330], [172, 334], [136, 322]], 8);
  else if (m.nervous) stroke(g, [[126, 312], [146, 302], [166, 314], [188, 304], [210, 314], [232, 302], [256, 308]], { w: 7 });
  else if (m.stern) stroke(g, [[126, 312], [172, 304], [222, 306], [262, 318]], { w: 7 });
  else if (!m.caught) { stroke(g, [[122, 296], [148, 312], [174, 302], [212, 316], [254, 304], [272, 282]], { w: 7 }); stroke(g, [[150, 312], [108, 322], [62, 312]], { w: 8 }); stroke(g, [[148, 312], [108, 321], [66, 311]], { w: 3.6, color: "#f0cf72" }); for (const [a, b] of [[66, 311], [74, 312], [58, 306]]) ticks(g, [a, b], [a - 6, b], 2, -9, -13, { w: 5, color: "#f0cf72" }); }
  const e = { skin: c.fur, dark: c.shade, iris: "#6fa0d8", slit: false };
  eye(g, 160, 194, 17, mood, { ...e, tilt: .06 }); eye(g, 268, 192, 22, mood, { ...e, tilt: -.05 });
  brow(g, [134, 168], [180, 160], mood, INK, 11); brow(g, [242, 154], [306, 154], mood, INK, 14);
  if (m.guard) guardCap(g, 254, 138, 1.12, -.08);
  else { g.save(); g.translate(0, m.caught ? -44 : 0); g.translate(258, 124); g.rotate(m.caught ? .05 : -.07); const S = "#ecc865", D = "#b98c2c";
    shape(g, [[-86, 6, 1], [-88, -50], [-50, -88], [10, -96], [66, -82], [92, -44], [92, 6, 1]], S, { w: 8, inside: () => { fill(g, [[44, -110], [110, -80], [110, 20], [50, 20], [66, -40]], D); for (let y = -78; y < 0; y += 15) for (let x = -84 + (y % 2) * 8; x < 90; x += 22) stroke(g, [[x, y], [x + 8, y + 5], [x + 16, y]], { w: 3, color: D }); } });
    shape(g, [[-88, -26, 1], [0, -34], [92, -26, 1], [94, 4, 1], [0, -4], [-88, 4, 1]], "#c8483a", { w: 6 });
    shape(g, [[-178, 22], [-120, 0], [0, -8], [130, 0], [186, 18, 1], [164, 28, 1], [178, 40, 1], [90, 38], [-10, 36], [-100, 42, 1], [-112, 32, 1], [-126, 44, 1], [-172, 36]], S, { w: 8, inside: () => { fill(g, [[-180, 40], [-60, 24], [80, 22], [190, 30], [190, 60], [-180, 60]], D); for (let x = -160; x < 170; x += 20) stroke(g, [[x, 14], [x + 7, 18], [x + 14, 14]], { w: 3, color: D }); } });
    for (const [x, y, a, b] of [[-86, -58, -18, -14], [40, -92, 6, -20], [184, 20, 16, -8], [-124, 40, -6, 15]]) ticks(g, [x, y], [x + 5, y], 2, a, b, { w: 5, color: D });
    g.restore(); }
  if (m.nervous) sweat(g, [[366, 210, 1.3, .2], [96, 206, .9, -.2], [398, 262, .9, .3]]); if (m.caught) shock(g);
  g.restore();
  const k = { ...(m.guard ? uniform() : shirt), big: 1.18, cuff: m.guard ? "#fffdf0" : shirt.dark }; paw(g, 84, 404, false, c, k); paw(g, 434, 404, true, c, k);
}
