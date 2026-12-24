import { INK, MAW, TONGUE, body, dots, eye, fill, guardCap, is, oval, paw, shape, shock, stroke, sweat, teeth, ticks, uniform, weave } from "./parts.js";
const c = { fur: "#7eae35", shade: "#4c7a1e", pale: "#dbe593", paleShade: "#a9bb55" };
export default function frog(g, mood) {
  const m = is(mood), coat = { coat: "#dba02a", dark: "#a3690f" };
  body(g, m.guard ? uniform(1.1) : { ...coat, wide: 1.1, under: (h, X, y) => {
    // 花衬衫和金链子
    shape(h, [[X(180), 306, 1], [X(338), 304, 1], [X(312), 430], [X(290), 526, 1], [X(230), 526, 1], [X(212), 430]], "#1f7f86", { w: 6, inside: () => { for (const [x, q, s] of [[216, 380, 1], [292, 410, 1.1], [240, 470, 1.15], [300, 500, .9]]) { for (let i = 0; i < 5; i++) { const a = i * 1.257 + x; shape(h, oval(X(x) + Math.cos(a) * 12 * s, q + Math.sin(a) * 12 * s, 9 * s, 6.5 * s, a), "#f08a4b", { w: 3 }); } dots(h, [[X(x), q]], 5, "#fbe38a"); } fill(h, [[X(290), 300], [X(350), 300], [X(330), 530], [X(282), 530]], "#0b3f4a70"); stroke(h, [[X(262), 380], [X(260), 450], [X(262), 530]], { w: 4 }); } });
    const ch = [[X(196), 350], [X(218), 392], [X(262), 412], [X(306), 390], [X(326), 348]]; stroke(h, ch, { w: 16, taper: false }); stroke(h, ch, { w: 9, color: "#f3bd2e", taper: false });
    shape(h, oval(X(262), 428, 17, 17), "#f3bd2e", { w: 5, inside: () => fill(h, [[X(262), 410], [X(290), 410], [X(290), 450], [X(262), 450]], "#c98a12") });
  } });
  g.save(); g.translate(0, m.caught ? -8 : 0);
  const drop = m.caught ? 26 : 0;
  // 鼓起来的喉咙
  shape(g, [[130, 300], [160, 352], [230, 380], [312, 372], [376, 330], [394, 290]], c.pale, { w: 7.5, inside: () => { fill(g, [[130, 330], [230, 350], [390, 300], [390, 400], [150, 400]], c.paleShade); ticks(g, [180, 344], [330, 346], 8, 8, 20, { w: 3.2, color: "#7f8f35" }); } });
  for (const [x, y, r] of [[172, 146, 46], [326, 138, 54]]) shape(g, oval(x, y, r, r), c.fur, { w: 8, inside: () => { fill(g, [[x + r * .3, y - r * 1.2], [x + r * 1.3, y - r], [x + r * 1.3, y + r], [x, y + r], [x + r * .7, y]], c.shade); } });
  if (m.caught) shape(g, [[92, 262], [120, 330], [220, 366], [330, 344], [408, 254]], MAW, { w: 8, inside: () => { fill(g, [[140, 356], [190, 318], [280, 312], [340, 346], [230, 390]], TONGUE); } });
  shape(g, [[82, 238], [104, 194], [160, 172], [250, 160], [340, 166], [404, 190], [434, 240], [426, 286 - drop], [372, 322 - drop], [262, 338 - drop * 2], [152, 326 - drop * 1.6], [92, 288 - drop]], c.fur, { w: 8.5, inside: () => {
    fill(g, [[372, 150], [392, 220], [370, 280], [280, 330], [460, 340], [460, 160]], c.shade); weave(g, [300, 200, 400, 290], c.shade, { keep: (x) => (x - 290) / 160 });
    if (!m.caught) fill(g, [[80, 290], [160, 300], [262, 306], [372, 292], [440, 262], [440, 360], [80, 360]], c.pale);
    dots(g, [[356, 214], [382, 236], [350, 240], [118, 220], [396, 262], [250, 178], [232, 190]], 6.5, c.shade); ticks(g, [104, 208], [146, 188], 5, 10, 12, { w: 3.2, color: c.shade });
  } });
  stroke(g, [[196, 232], [204, 226], [208, 234]], { w: 6 }); stroke(g, [[158, 236], [166, 229], [171, 236]], { w: 5.5 });
  if (m.grin) teeth(g, [[90, 266, 1], [160, 286], [262, 290], [372, 272], [424, 234, 1], [408, 284], [330, 316], [230, 326], [140, 312]], 12);
  else if (m.nervous) { stroke(g, [[94, 284], [128, 270], [164, 288], [202, 274], [244, 292], [288, 276], [330, 288], [372, 270], [410, 274]], { w: 8 }); }
  else if (m.stern) { stroke(g, [[90, 292], [150, 278], [250, 280], [350, 282], [420, 296]], { w: 8 }); stroke(g, [[414, 284], [430, 296], [428, 312]], { w: 5 }); }
  else if (!m.caught) { stroke(g, [[86, 268], [140, 290], [250, 298], [360, 284], [420, 246]], { w: 8 }); stroke(g, [[410, 236], [428, 242], [434, 260]], { w: 6 }); if (!m.guard) { stroke(g, [[128, 288], [96, 304], [62, 312]], { w: 9 }); stroke(g, [[126, 288], [96, 303], [66, 311]], { w: 4, color: "#eed08a" }); } }
  const e = { skin: c.fur, dark: c.shade, iris: "#e8b52c", slit: false };
  eye(g, 164, 144, 30, mood, { ...e, tilt: .05, bag: false }); eye(g, 316, 138, 36, mood, { ...e, tilt: -.04, bag: false });
  if (m.guard) guardCap(g, 254, 112, .62, -.06);
  if (m.nervous) sweat(g, [[402, 196, 1.25, .2], [84, 200, .9, -.3], [250, 128, .8]]); if (m.caught) shock(g);
  g.restore();
  const k = { ...(m.guard ? uniform() : coat), claw: null, web: true, big: 1.08 }; paw(g, 92, 408, false, c, k); paw(g, 426, 408, true, c, k);
}
