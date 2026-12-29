// 牌面插画：一套平涂的小人和道具，每张牌用几行摆出一个场面。画幅 200×150，左上角是原点。
// 颜色只有这几种：底色三档（a 深、b 中、c 浅，跟着牌的种类变），奶白 w、墨 k、黄油 y、番茄 r、天青 t。
export const INK = "#1f2430", CREAM = "#fbf2dc", BUTTER = "#f6c02f", TOMATO = "#e2492f", TEAL = "#3f9aa3", SKIN = "#fbf2dc";
export const TONE = { action: { a: "#164a80", b: "#2a74b8", c: "#5fa3d8" }, trap: { a: "#8f1f1c", b: "#cf3a2c", c: "#ec7560" }, counter: { a: "#17573a", b: "#2f8f5b", c: "#74bd86" } } as const;
export type Kind = keyof typeof TONE;
type Pt = [number, number];
type Pose = { l?: Pt; r?: Pt; ll?: Pt; rl?: Pt; bl?: number; br?: number; eyes?: "dot" | "wide" | "shut" | "mad" | "x" | "side" | "happy"; look?: number; mouth?: "smile" | "open" | "flat" | "sad" | "teeth" | "o" | "smirk" | "none"; shirt?: string; tilt?: number; hat?: string; flip?: boolean; back?: string; front?: string; head?: string; brow?: number; hands?: string };
const n = (v: number) => Math.round(v * 10) / 10;
export const g = (x: number, y: number, s: number, body: string, rot = 0, flip = false) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${rot}) scale(${flip ? -s : s} ${s})">${body}</g>`;
export const el = (x: number, y: number, rx: number, ry: number, f: string, more = "") => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${f}" ${more}/>`;
export const pa = (d: string, f: string, more = "") => `<path d="${d}" fill="${f}" ${more}/>`;
export const li = (d: string, c: string, w: number, more = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
export const re = (x: number, y: number, w: number, h: number, r: number, f: string, more = "") => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${f}" ${more}/>`;
/** 五官，画在以 (0,0) 为中心、半径约 20 的头上 */
export function face(eyes: Pose["eyes"] = "dot", mouth: Pose["mouth"] = "smile", look = 0, brow = 0, c = INK) {
  const e = [-7.5, 7.5].map((x, i) => {
    const X = x + look * 4;
    if (eyes === "wide") return el(X, -1, 5.4, 6, "#fff") + el(X + look * 2, -1, 2.3, 2.7, c);
    if (eyes === "shut") return li(`M${X - 4} 0q4 3.6 8 0`, c, 2.2);
    if (eyes === "happy") return li(`M${X - 4} 1.4q4 -5.6 8 0`, c, 2.4);
    if (eyes === "x") return li(`M${X - 3.2} -4l6.4 6.4m0 -6.4l-6.4 6.4`, c, 2.4);
    if (eyes === "side") return el(X, -1, 5, 5.2, "#fff") + el(X + (look >= 0 ? 2.4 : -2.4), -.4, 2.3, 2.6, c) + pa(`M${X - 5.4} -1.6a5.4 5.6 0 0 1 10.8 0z`, "var(--lid)");
    if (eyes === "mad") return el(X, 0, 2.5, 3, c) + li(i ? `M${X - 5} -4.2l8.6 -3.6` : `M${X - 3.6} -7.8l8.6 3.6`, c, 2.4);
    return el(X, -1, 2.6, 3.4, c);
  }).join("");
  const b = brow ? li(`M${-12 + look * 4} ${-9 - brow}q4 -3 8 0M${4 + look * 4} ${-9 - brow}q4 -3 8 0`, c, 2) : "", X = look * 4.5;
  const m = { smile: li(`M${X - 5} 7q5 5 10 0`, c, 2.2), smirk: li(`M${X - 4} 9q6 1.4 9 -3`, c, 2.2), flat: li(`M${X - 4.5} 8.6h9`, c, 2.2), sad: li(`M${X - 5} 10.4q5 -5 10 0`, c, 2.2), o: el(X, 9.4, 3.2, 4, c), none: "",
    open: pa(`M${X - 7} 5.4h14q-.6 9.4 -7 9.4t-7 -9.4z`, c) + pa(`M${X - 3.8} 12.6q3.8 -3.8 7.6 0q-1.6 2.2 -3.8 2.2t-3.8 -2.2z`, TOMATO), teeth: re(X - 8, 5, 16, 7.4, 3, c) + re(X - 6.6, 6.3, 13.2, 4.8, 1.6, "#fff") + li(`M${X - 2.2} 6.4v4.6M${X + 2.2} 6.4v4.6`, c, .9) }[mouth];
  return e + b + m;
}
const limb = (x: number, y: number, to: Pt, bend: number, c: string, w: number) => { const mx = (x + to[0]) / 2, my = (y + to[1]) / 2, dx = to[0] - x, dy = to[1] - y, l = Math.hypot(dx, dy) || 1; return li(`M${n(x)} ${n(y)}Q${n(mx - dy / l * bend)} ${n(my + dx / l * bend)} ${n(to[0])} ${n(to[1])}`, c, w); };
/** 小人：站在 (x, y)，s=1 时高约 86。l/r 是左右手的位置，ll/rl 是左右脚，都相对脚底中点 */
export function man(x: number, y: number, s: number, o: Pose = {}) {
  const sh = o.shirt ?? INK, L = o.l ?? [-19, -18], R = o.r ?? [19, -18], A = o.ll ?? [-7, 0], B = o.rl ?? [7, 0], skin = SKIN;
  return g(x, y, s, `<g>${o.back ?? ""}${limb(-6, -18, A, 0, sh, 9)}${limb(6, -18, B, 0, sh, 9)}${el(A[0] - 2, A[1] + 1.4, 7, 3.6, skin)}${el(B[0] + 2, B[1] + 1.4, 7, 3.6, skin)}`
    + `<g transform="rotate(${o.tilt ?? 0} 0 -16)">${limb(-10, -37, L, o.bl ?? 5, skin, 7)}${limb(10, -37, R, o.br ?? -5, skin, 7)}${pa("M-12 -16Q-15.500 -36 -8 -43H8Q15.500 -36 12 -16Q0 -11.500 -12 -16Z", sh)}`
    + `<g transform="translate(0 -61)">${el(0, 0, 22, 19.5, skin)}${o.head ?? ""}${face(o.eyes, o.mouth, o.look, o.brow)}${o.hat ?? ""}</g>${el(L[0], L[1], 5, 5, skin)}${el(R[0], R[1], 5, 5, skin)}${o.front ?? ""}</g></g>`, 0, o.flip);
}
/** 松饼。q 是顶上的颜色 */
export function muffin(x: number, y: number, s: number, o: { top?: string; cup?: string; face?: [Pose["eyes"], Pose["mouth"]]; rot?: number; ink?: string } = {}) {
  const t = o.top ?? BUTTER, c = o.cup ?? CREAM;
  return g(x, y, s, pa("M-21 -24H21L15.500 0H-15.500Z", c) + li("M-12 -20L-9 -3M-4 -20L-3 -3M4 -20L3 -3M12 -20L9 -3", o.ink ?? "#0003", 1.8) + pa("M-28 -24Q-36 -34 -26 -42Q-24 -56 -8 -57Q2 -64 13 -56Q27 -54 27 -41Q36 -33 28 -24Q14 -18 0 -21Q-14 -18 -28 -24Z", t) + pa("M-21 -43Q-18 -52 -7 -52Q-13 -47 -16 -40Z", "#fff6", "") + (o.face ? g(0, -37, .72, face(...o.face)) : el(-6, -44, 2.6, 2, "#0003") + el(8, -47, 2.6, 2, "#0003") + el(13, -35, 2.6, 2, "#0003") + el(-14, -33, 2.6, 2, "#0003") + el(0, -33, 2.6, 2, "#0003")), o.rot);
}
export const burst = (x: number, y: number, r: number, k: number, f: string, a = 0, inner = .72) => pa("M" + Array.from({ length: k * 2 }, (_, i) => { const q = a + Math.PI * i / k, R = i % 2 ? r * inner : r; return `${n(x + Math.cos(q) * R)} ${n(y + Math.sin(q) * R)}`; }).join("L") + "Z", f);
export const rays = (x: number, y: number, k: number, f: string, a = 0) => pa(Array.from({ length: k }, (_, i) => { const q = a + 2 * Math.PI * i / k, w = Math.PI / k / 1.05; return `M${x} ${y}L${n(x + Math.cos(q - w / 2) * 300)} ${n(y + Math.sin(q - w / 2) * 300)}L${n(x + Math.cos(q + w / 2) * 300)} ${n(y + Math.sin(q + w / 2) * 300)}Z`; }).join(""), f);
export const ground = (y: number, f: string) => pa(`M0 ${y}Q100 ${y - 9} 200 ${y}V150H0Z`, f);
export const shade = (x: number, y: number, w: number) => el(x, y, w, w * .2, "#0002");
export const cookie = (x: number, y: number, r: number, rot = 0) => g(x, y, r / 10, el(0, 0, 10, 10, "#d99a4a") + el(-.6, -.8, 8.4, 8.2, "#e8b264") + [[-4, -3], [3, -5], [4, 3], [-2, 4], [0, -.5], [-6, 2]].map(([a, b]) => el(a, b, 1.5, 1.3, "#5a2f1c")).join(""), rot);
const pine = (x: number, y: number, s: number, rot: number) => g(x, y, s, pa("M0 -21Q-13 -40 -15 -35Q-9 -29 -8 -22M0 -21Q13 -40 15 -35Q9 -29 8 -22M0 -20Q-5 -46 0 -48Q5 -46 0 -20", "#2f8f5b") + pa("M-6 -20L-13 -30L-3 -26L0 -42L3 -26L13 -30L6 -20Z", "#2f8f5b") + el(0, 0, 15, 21, BUTTER) + li("M-11 -13L12 9M-14 -3L6 18M-4 -20L14 -2M11 -13L-12 9M14 -3L-6 18M4 -20L-14 -2", "#c8871a", 1.6), rot);
const cards = (x: number, y: number, s: number, k: number, spread = 14, f = CREAM) => g(x, y, s, Array.from({ length: k }, (_, i) => g(0, 0, 1, re(-8, -30, 16, 24, 2.6, i % 2 ? "#f0e2bd" : f) + re(-5, -27, 10, 10, 1.6, [TOMATO, "#2a74b8", "#2f8f5b"][i % 3]), (i - (k - 1) / 2) * spread)).join(""));
const knife = (x: number, y: number, s: number, rot: number) => g(x, y, s, pa("M0 -3H30Q38 -2 40 5Q20 6 0 5Z", "#e8eef0") + pa("M0 3H39Q20 6 0 5Z", "#a9b8bd") + re(-15, -3.5, 16, 9, 3, INK) + el(-10, 1, 1.2, 1.2, CREAM) + el(-4, 1, 1.2, 1.2, CREAM), rot);
type Tone = { a: string; b: string; c: string };
export const SCENE: Record<string, (t: Tone) => string> = {
  // 有饼干：抱着罐子蹦，饼干乱飞
  "BASE-015": t => rays(100, 78, 14, t.c + "55") + ground(128, t.a) + shade(100, 134, 40) + man(100, 121, 1.12, { l: [-34, -70], r: [34, -72], ll: [-14, -4], rl: [15, -2], bl: -6, br: 6, eyes: "happy", mouth: "open", shirt: BUTTER }) + cookie(62, 38, 13) + cookie(138, 34, 14, 40) + cookie(30, 66, 11, 20) + cookie(172, 72, 12, 70) + cookie(24, 116, 9) + cookie(178, 112, 10, 30) + cookie(100, 14, 8, 50),
  // 去死吧土豆：小人举枪式手指对着土豆
  "BASE-008": t => ground(124, t.a) + burst(136, 78, 52, 13, t.c, .1, .8) + shade(140, 128, 32) + g(140, 88, 1, pa("M-30 6Q-36 -30 -8 -38Q24 -46 32 -14Q40 26 10 36Q-24 42 -30 6Z", "#c98a45") + pa("M-22 0Q-26 -24 -8 -31Q-18 -16 -14 4Z", "#fff3") + el(-18, 18, 2.6, 2, "#8a5524") + el(20, -20, 2.6, 2, "#8a5524") + el(16, 22, 2.6, 2, "#8a5524") + g(-2, -4, 1.05, face("wide", "o", -.7, 3))) + man(44, 128, 1.05, { r: [34, -44], br: -2, l: [-14, -22], eyes: "mad", mouth: "flat", look: .7, shirt: TOMATO, tilt: 4 }) + li("M88 74l12 -2M87 84l13 3M90 64l9 -7", CREAM, 3),
  // 天降菠萝
  "BASE-070": t => pa("M0 -70H200V60Q100 84 0 60Z", t.c + "66") + ground(132, t.a) + li("M52 6v22M96 -4v14M150 4v26M178 40v18M22 36v20", CREAM, 3, 'opacity=".55"') + pine(52, 66, 1.05, 14) + pine(150, 70, 1.2, -16) + pine(98, 34, .85, 178) + pine(180, 104, .7, 30) + pine(18, 104, .75, -28) + shade(100, 138, 34) + man(100, 134, .92, { l: [-20, -82], r: [20, -82], bl: -14, br: 14, eyes: "wide", mouth: "teeth", look: 0, brow: 3, shirt: TOMATO }),
  // 拿好：把一只炸弹塞过去，换走一把牌
  "BASE-021": t => ground(126, t.a) + pa("M100 -70H200V150H100Z", t.c + "44") + shade(52, 132, 28) + shade(150, 132, 28) + man(52, 128, 1.05, { r: [40, -40], l: [-16, -24], br: -2, eyes: "happy", mouth: "smile", look: .5, shirt: BUTTER }) + man(150, 128, 1.05, { l: [-38, -52], bl: -2, r: [18, -22], eyes: "wide", mouth: "o", look: -.7, brow: 3, shirt: TOMATO }) + g(98, 82, 1, el(0, 0, 15, 15, INK) + el(-5, -6, 4, 2.6, "#fff5", 'transform="rotate(-35 -5 -6)"') + re(-4, -19, 8, 6, 1.5, "#4a5468") + li("M0 -19Q3 -30 12 -28", "#d8b06a", 2.6) + burst(14, -29, 8, 7, BUTTER, .2, .5)) + cards(112, 74, .8, 3, 22),
  // 我爱火车
  "BASE-011": t => ground(116, t.a) + li("M0 132H200", CREAM, 3) + li(Array.from({ length: 9 }, (_, i) => `M${8 + i * 23} 127v11`).join(""), "#c98a45", 5) + g(112, 128, 1, re(-14, -62, 96, 48, 6, TOMATO) + re(18, -84, 64, 30, 5, INK) + re(26, -77, 18, 17, 3, BUTTER) + re(52, -77, 18, 17, 3, BUTTER) + pa("M-14 -14L-34 -4H-8Z", BUTTER) + re(-6, -86, 14, 26, 2, INK) + re(-9, -90, 20, 7, 2, BUTTER) + re(-14, -34, 96, 7, 0, CREAM) + [4, 34, 64].map(x => el(x, -10, 13, 13, INK) + el(x, -10, 7.500, 7.500, CREAM) + el(x, -10, 2.500, 2.500, INK)).join("") + el(-15, -48, 6, 8, BUTTER)) + el(104, 24, 11, 9, CREAM) + el(124, 14, 14, 11, CREAM) + el(150, 8, 17, 12, CREAM) + man(40, 118, 1, { l: [-22, -74], r: [24, -72], bl: -8, br: 8, eyes: "happy", mouth: "open", shirt: BUTTER, tilt: -12, ll: [-20, -10], rl: [12, -14] }) + li("M72 58l10 -6M74 72h12M70 86l12 5", CREAM, 3),
  // 吸爆松饼
  "BASE-120": t => rays(100, 88, 16, t.c + "66", .1) + ground(134, t.a) + shade(100, 138, 58) + muffin(100, 138, 2.02, { top: BUTTER, cup: TOMATO, face: ["happy", "open"] }) + man(26, 134, .62, { l: [-22, -76], r: [22, -78], bl: -6, br: 6, eyes: "happy", mouth: "open", shirt: TOMATO }) + man(174, 134, .62, { l: [-22, -78], r: [22, -76], bl: -6, br: 6, eyes: "happy", mouth: "open", shirt: INK }) + [[40, 26, 12], [164, 20, -20], [22, 60, 40], [182, 58, 15], [70, 14, -30], [132, 10, 30]].map(([x, y, r], i) => g(x, y, 1, re(-4, -2, 8, 4, 1, [TOMATO, CREAM, BUTTER][i % 3]), r)).join(""),
  // 蛇胳膊：两条胳膊绕满画面
  "BASE-098": t => ground(130, t.a) + shade(100, 136, 32) + li("M88 92C40 110 4 84 26 58S78 66 66 34S20 26 18 12", CREAM, 9) + li("M112 92C160 112 198 88 174 62S122 66 136 36S178 30 184 14", CREAM, 9) + g(18, 10, 1, el(0, 0, 10, 8, CREAM) + el(-4, -2, 1.6, 2, INK) + el(4, -2, 1.6, 2, INK) + li("M0 7v6l-3 4M0 13l3 4", TOMATO, 2)) + g(184, 12, 1, el(0, 0, 10, 8, CREAM) + el(-4, -2, 1.6, 2, INK) + el(4, -2, 1.6, 2, INK) + li("M0 7v6l-3 4M0 13l3 4", TOMATO, 2)) + man(100, 132, 1.12, { l: [-12, -34], r: [12, -34], eyes: "wide", mouth: "teeth", shirt: BUTTER }),
  // 别碰：台面上一颗大按钮和伸过来的手
  "BASE-024": t => rays(100, 96, 12, t.c + "44") + pa("M0 112H200V150H0Z", t.a) + el(100, 114, 56, 13, INK) + pa("M44 100V114A56 13 0 0 0 156 114V100Z", INK) + el(100, 100, 56, 13, "#39415a") + pa("M62 84V98A38 9 0 0 0 138 98V84Z", "#c8901a") + el(100, 84, 38, 10, BUTTER) + el(92, 81, 20, 3.6, "#fff6") + li("M196 6Q176 16 158 38", INK, 22) + li("M160 36L146 48", CREAM, 15) + li("M146 48L124 66", CREAM, 8) + li("M150 54Q146 62 138 60", CREAM, 7) + li("M116 62l-8 -7M110 72l-11 -2", CREAM, 3) + man(34, 112, .74, { l: [-22, -70], r: [24, -70], bl: -6, br: 6, eyes: "wide", mouth: "open", look: .5, brow: 3, shirt: BUTTER }),
  // 峰回路转：两手空空，头顶一大把牌砸下来
  "BASE-116": t => pa("M100 4C150 4 172 40 146 62S86 60 92 40S136 30 130 48", "none", `stroke="${t.c}" stroke-width="10" stroke-linecap="round"`) + ground(130, t.a) + shade(100, 136, 34) + cards(100, 58, 1.35, 7, 17) + man(100, 132, 1.02, { l: [-30, -60], r: [30, -60], bl: -5, br: 5, eyes: "wide", mouth: "open", brow: 4, shirt: INK }),
  // 你好呀：从墙后探出来
  "BASE-003": t => pa("M0 -70H200V150H0Z", t.b) + pa("M200 -70V150H92L121 -70Z", t.c + "66") + ground(134, t.a) + man(122, 146, 1.35, { r: [34, -78], br: 8, l: [-18, -26], eyes: "side", look: -.6, mouth: "teeth", shirt: BUTTER, tilt: -14 }) + pa("M0 -70H72V150H0Z", t.a) + li("M0 30H72M0 60H72M0 90H72M0 120H72M0 0H72M0 -30H72M18 -60V-30M54 -60V-30M18 -30V0M54 -30V0M36 0V30M18 30V60M54 30V60M36 60V90M18 90V120M54 90V120M36 120V150", t.b, 2.4) + li("M178 34l9 -8M184 46l12 -2M168 26l3 -11", CREAM, 3),
  // 带刀的狗
  "BASE-052": t => ground(124, t.a) + burst(100, 70, 78, 15, t.c + "77", .1, .84) + shade(100, 132, 44) + g(100, 130, 1.12, li("M42 -40Q60 -56 54 -70", CREAM, 8) + re(-22, -54, 66, 32, 16, CREAM) + [-14, 0, 24, 36].map(x => re(x - 5, -30, 10, 31, 4.6, CREAM)).join("") + el(30, -44, 13, 10, "#d99a4a") + pa("M-52 -84Q-56 -106 -40 -102L-32 -90H-14L-6 -102Q10 -106 4 -82Q8 -52 -22 -50Q-54 -52 -52 -84Z", CREAM) + pa("M-52 -84Q-58 -108 -40 -102L-34 -92Q-44 -86 -44 -72Q-52 -74 -52 -84Z", "#d99a4a") + el(-34, -78, 3, 3.8, INK) + el(-12, -78, 3, 3.8, INK) + el(-23, -68, 5, 3.6, INK) + li("M-23 -65V-61", INK, 2) + re(-34, -47, 26, 6, 3, TOMATO) + el(-20, -39, 4, 4, BUTTER) ) + knife(80, 66, 1.15, 200) + li("M20 52l-11 -5M18 66H6M22 80l-11 6", CREAM, 3),
  // 今天不行：一只大手挡住
  "BASE-013": t => pa("M0 -70H86V150H0Z", t.a) + ground(132, t.a) + g(70, 78, 1.18, re(-16, -14, 32, 42, 12, CREAM) + [-12.500, -4.200, 4.200, 12.500].map((x, i) => re(x - 3.700, [-37, -44, -43, -34][i], 7.4, 36, 3.7, CREAM)).join("") + li("M-14 12Q-30 6 -31 -8", CREAM, 8.5) + re(-15, 28, 30, 40, 2, INK) + li("M-8 4Q2 -2 11 5", "#e3cfa4", 2) + li("M-8.300 -10V-2M0 -10V-2M8.300 -10V-2", "#e3cfa4", 1.6)) + man(154, 134, 1.05, { l: [-24, -56], r: [24, -58], eyes: "x", mouth: "o", tilt: 16, shirt: TOMATO, ll: [-14, -4], rl: [10, 2] }) + burst(118, 66, 17, 9, BUTTER, .3, .55) + li("M122 24l6 -10M106 28l-2 -12M138 34l11 -5", CREAM, 3),
  // 邪恶蝴蝶
  "BASE-118": t => el(100, 66, 92, 84, t.a) + el(152, 26, 17, 17, BUTTER) + el(159, 21, 14, 14, t.a) + [false, true].map(f => g(100, 78, 1, pa("M4 -4Q22 -62 64 -52Q86 -44 70 -12Q56 6 6 6Z", TOMATO) + pa("M4 4Q46 2 58 22Q60 46 38 48Q16 44 4 12Z", "#a92c22") + el(52, -32, 11, 11, INK) + el(54, -34, 4, 4, BUTTER) + el(38, 28, 7, 7, INK) + pa("M14 -8Q26 -30 34 -40Q32 -20 14 -4Z", "#a92c22"), 0, f)).join("") + re(93, 56, 14, 64, 7, INK) + el(100, 52, 19, 17, INK) + li("M92 38Q84 20 74 22M108 38Q116 20 126 22", INK, 3) + el(74, 22, 3, 3, INK) + el(126, 22, 3, 3, INK) + g(100, 53, .84, pa("M-15 -7L-3 -1Q-6 6 -12 3ZM15 -7L3 -1Q6 6 12 3Z", BUTTER) + li("M-9 9Q0 17 9 9", CREAM, 2.4) + pa("M-5 11.500l2 4 2 -3.200zM3 12.300l2 3.200 1.500 -4z", CREAM)),
  // 没有松饼：打翻的空盘子
  "BASE-045": t => ground(116, t.a) + shade(74, 134, 42) + el(74, 128, 44, 11, CREAM) + el(74, 126, 32, 7, "#e6d8b2") + [[62, 124], [80, 127], [90, 123], [70, 129], [108, 134], [122, 128]].map(([x, y]) => el(x, y, 2.4, 1.8, "#c98a45")).join("") + pa("M58 121l3 -13h20l4 13q-13 5 -27 0z", TOMATO) + li("M65 111l1 9M72 111v10M79 111l1 9", "#8f1f1c", 1.6) + man(148, 134, 1.12, { l: [-26, -80], r: [26, -80], bl: -14, br: 14, eyes: "shut", mouth: "open", shirt: BUTTER, front: el(-9, -50, 2.6, 4, "#7cc4e0") + el(10, -48, 2.6, 4, "#7cc4e0") }) + g(66, 44, 1, pa("M-34 -20Q-34 -32 -20 -32H24Q38 -32 38 -18V4Q38 16 24 16H20L30 30L6 16H-20Q-34 16 -34 4Z", CREAM) + g(2, 10, .52, muffin(0, 0, 1, { top: "#d9b98a", cup: "#cbb99a" })) + li("M-20 -24L24 10", TOMATO, 5)),
};
export const sceneOf = (id: string, kind: Kind) => (SCENE[id] ?? (() => ""))(TONE[kind]);
