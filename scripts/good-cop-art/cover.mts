// 大厅封面：一张老扑克牌。上面是戴大檐帽的警察，倒过来是同一张脸、戴礼帽的头目，中间一道斜的白边写游戏名。
// 五个颜色，没有渐变和光；边缘和墨面做成手刻套印的样子。npx tsx scripts/good-cop-art/cover.mts 输出目录
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const out = process.argv[2], font = readFileSync(process.env.GC_FONT ?? "/tmp/art/f/ZCOOLQingKeHuangYou-Regular.ttf").toString("base64");
const ink = "#141d33", blue = "#3d7ea6", red = "#c63d2b", cream = "#f4e4c1", brass = "#e2a636";
const P = (fill: string, d: string, more = "") => `<path fill="${fill}" d="${d}" ${more}/>`, L = (stroke: string, w: number, d: string) => `<path fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const star = (x: number, y: number, r: number, fill: string) => P(fill, `M${Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .44 : r; return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join("L")}Z`);
/** 两个人共用的脸：光从左边来，帽檐的影子压住眉眼。原点在两眼中间 */
const face = (bad: boolean) => `
  ${P(cream, "M-60 112L-64 210L0 262L66 210L62 112Z")}${P(ink, "M-61 140C-30 176 30 182 60 128L66 210L0 262C22 226 8 196-61 162Z")}
  ${P(cream, "M-106-10C-132-22-138 10-130 34C-125 54-112 62-100 54Z")}${P(ink, "M80-14L104-10C130-22 136 10 128 34C123 54 112 62 80 56Z")}
  ${P(cream, "M-106-60H106L104 50C102 84 88 116 62 138L30 160H-28L-60 138C-88 116-102 84-104 50Z")}
  ${P(ink, "M-106-64H106L104 50C102 84 88 116 62 138L30 160H4C40 140 62 112 60 84C58 62 40 58 42 38C44 28 34 22 24 24L14 2C-6 12-20 24-34 28C-58 34-84 30-105 14Z")}
  ${P(ink, "M-106-64H-88C-92-24-94 12-97 44C-99 60-106 40-106 14Z")}
  ${P(cream, "M-78 0C-66-15-38-16-22-1C-34 11-64 13-78 0Z")}${P(cream, "M24-1C40-16 66-15 80 0C66 13 36 11 24-1Z")}
  ${P(ink, bad ? "M-48-12a11 12 0 1 0 .1 0ZM50-12a11 12 0 1 0 .1 0Z" : "M-40-12a11 12 0 1 0 .1 0ZM60-12a11 12 0 1 0 .1 0Z")}
  ${P(ink, bad ? "M-84-22L-18-4L-16-16L-80-34ZM84-22L18-4L16-16L80-34Z" : "M-82-14H-18V-24H-82ZM20-14H84V-24H20Z")}
  ${P(ink, "M14 2L26 58C28 72 10 78-8 74C-20 72-24 64-18 58C-6 62 4 60 6 48Z")}
  ${bad ? `${P(ink, "M-54 92C-20 104 26 100 60 78C58 112 30 128 0 128C-26 128-46 114-54 92Z")}${P(cream, "M-43 99C-14 108 24 104 50 91C44 108 24 116 0 117C-20 117-36 110-43 99Z")}${L(ink, 3.5, "M-22 101V116M-2 103V118M18 102V117M36 97V110")}${P(brass, "M0 104L17 103V117H0Z")}`
    : `${P(ink, "M-46 98C-28 92-14 98 0 96C16 98 28 92 46 98C30 104 16 104 0 106C-16 104-30 104-46 98Z")}${P(ink, "M-22 120C-8 126 10 126 22 119L16 130H-16Z")}`}
  ${bad ? L(red, 6, "M-84 34L-66 84M-86 54L-68 48M-80 72L-62 66") : ""}`;
/** 举在脸旁边的枪：袖口、拳头、枪身朝上 */
const fist = (cuff: string, trim: string) => `<g transform="rotate(9)">
  ${P(ink, "M-40-262H-30V-256H8V-262H18V-60L30-40L20 6H-18L-40-14Z")}${P(ink, "M14-128H58C70-128 74-118 70-108L56-66H14ZM28-116V-78H48L58-108C60-114 58-116 54-116Z", 'fill-rule="evenodd"')}${P(ink, "M10-66L128-34L114 26L6 10Z")}
  ${L(trim, 5, "M-27-240V-104")}${L(trim, 4, "M2-240V-176M-10-92H6M-10-80H6M-10-68H6M-10-56H6")}
  ${P(cuff, "M-26 112L82 96L150 420H-60Z")}${L(trim, 6, "M-26 142L88 125")}${P(cream, "M-16 40C-6 60-10 84-14 108L76 94C74 80 82 66 96 52Z")}
  ${P(cream, "M-22-12C-30 14-28 44-8 56C28 70 78 68 104 48C122 34 126 8 120-20L60-40L8-22Z")}
  ${[[42, -62, 0], [70, -56, 5], [96, -46, 10]].map(([x, y, a]) => `<g transform="translate(${x} ${y}) rotate(${a})">${P(cream, "M-14 0C-14-18 13-18 13 0V52C13 68-14 68-14 52Z")}${L(ink, 5, "M14 4V50")}</g>`).join("")}
  ${P(cream, "M4-8C2-40 14-66 28-92C36-104 52-98 48-84C40-60 30-40 30-10Z")}${L(ink, 5, "M48-82C40-60 30-40 28 0")}
  ${P(cream, "M-36-8C-36-26-12-28-8-10L4 22C10 40-10 52-22 40Z")}${L(ink, 5, "M-8-12L4 22C8 34 2 42-6 44")}
  ${P(ink, "M104 48C122 34 126 8 120-20L110-26C112 6 96 36 58 46C36 52 18 50 4 48C30 70 84 66 104 48Z")}</g>`;
const cop = `
  ${P(ink, "M-300 420C-298 300-270 236-190 212L-70 180L0 262L72 180L192 212C272 236 300 300 302 420Z")}
  ${P(cream, "M-74 176L0 262L-44 312L-104 200ZM76 176L0 262L46 312L106 200Z")}${P(red, "M-18 266H20L14 292L30 420H-28L-12 292Z")}
  ${L(blue, 7, "M-104 202L-150 246L-120 262L-60 420M106 202L152 246L122 262L62 420")}
  ${P(brass, "M-272 262L-188 222L-176 244L-262 286ZM274 262L190 222L178 244L264 286Z")}${P(brass, "M-196 310C-178 318-164 318-150 310C-146 346-158 366-173 374C-188 366-200 346-196 310Z")}${star(-173, 340, 17, ink)}
  ${face(false)}
  <g transform="rotate(-5) translate(0 -8)">${P(ink, "M-122-84C-196-116-212-168-182-190C-120-226-60-240 6-240C76-240 140-222 190-184C214-160 192-114 124-84Z")}
  ${L(blue, 5, "M-172-172C-116-206-62-218-46-219M56-219C104-213 146-196 178-170")}${L(blue, 4, "M-146-116C-134-142-116-160-94-172")}
  ${P(cream, "M-126-104C-70-122 70-122 128-104V-62C70-80-70-80-126-62Z")}${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => P(ink, `M${-118 + i * 28} -108l13 -3l4 44l-13 3Z`)).join("")}
  ${P(ink, "M-140-66C-70-88 72-88 142-66C140-28 104-8 60-22C24-32-24-32-60-22C-104-8-138-28-140-66Z")}${P(cream, "M-118-58C-92-68-60-73-30-75C-60-64-88-52-104-38C-114-44-118-50-118-58Z")}
  ${P(brass, "M4-214C20-202 36-200 50-202C54-160 38-126 4-112C-30-126-46-160-42-202C-28-200-12-202 4-214Z")}${star(4, -160, 24, ink)}</g>`;
const boss = `
  ${P(ink, "M-310 420C-306 300-280 244-214 226L-84 150L0 270L84 150L214 226C280 244 306 300 310 420Z")}
  ${P(cream, "M-66 178L0 262L-36 300L-84 196ZM66 178L0 262L36 300L84 196Z")}${P(brass, "M-18 266H20L14 290L30 420H-28L-12 290Z")}${P(ink, "M-16 316L22 300V316L-18 334ZM-20 356L26 338V354L-22 374Z")}
  ${L(red, 7, "M-84 152L-168 236L-118 262L-58 420M84 152L168 236L118 262L58 420")}
  ${face(true)}
  <g transform="rotate(6) translate(0 -6)">${P(ink, "M-124-76C-128-140-116-206-84-224C-52-240-24-212 2-214C30-214 56-238 88-222C120-204 130-140 126-76Z")}
  ${L(red, 6, "M-104-124C-103-158-94-188-78-206")}${L(red, 5, "M78-204C56-190 26-190 4-196")}
  ${P(brass, "M-126-112C-60-94 60-94 128-112V-74C60-56-60-56-126-74Z")}
  ${P(ink, "M-206-74C-150-92-60-70 0-70C60-70 150-94 208-78C196-36 120-10 0-14C-120-10-196-34-206-74Z")}${P(cream, "M-190-68C-160-74-120-68-84-64C-110-58-130-48-142-38C-168-44-184-56-190-68Z")}</g>
  ${P(cream, "M52 104L132 122L129 136L49 118Z")}${P(red, "M118 119L132 122L129 136L115 133Z")}`;
interface Spec { w: number; h: number; k: number; /** 中线斜多少、白边多宽 */ slope: number; band: number; dx: number; eye: number; size: number; /** 字与字空多开 */ gap?: number; /** 举枪的手放哪、多大 */ hx: number; hy: number; hk: number }
const art = ({ w, h, k, slope, band, dx, eye, size, gap = .04, hx, hy, hk }: Spec) => {
  const cx = w / 2, cy = h / 2, a = Math.atan(slope) * 180 / Math.PI, half = (id: string, bg: string, ray: string, who: string) => {
    const x = cx - dx, y = eye, rays = Array.from({ length: 18 }, (_, i) => { const t = i * Math.PI / 9, r = 1600, s = Math.PI / 36; return `M${x} ${y}L${x + Math.cos(t - s) * r} ${y + Math.sin(t - s) * r}L${x + Math.cos(t + s) * r} ${y + Math.sin(t + s) * r}Z`; }).join("");
    return `<g clip-path="url(#top)">${P(bg, `M0 0H${w}V${h}H0Z`)}${P(ray, rays)}<g filter="url(#cut)" transform="translate(${x} ${y}) scale(${k})">${who}</g><g filter="url(#cut)" transform="translate(${hx} ${hy}) scale(${hk})">${fist(ink, bg)}</g></g>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>
  <clipPath id="top"><path d="M0 0H${w}V${cy - slope * cx}L0 ${cy + slope * cx}Z"/></clipPath>
  <filter id="cut" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="4" xChannelSelector="R" yChannelSelector="G"/></filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 .96  0 0 0 0 .9  0 0 0 0 .76  0 0 0 -9 3.300"/></filter></defs>
  ${half("a", blue, "#4b8cb3", cop)}<g transform="rotate(180 ${cx} ${cy})">${half("b", red, "#d04b36", boss)}</g>
  <g transform="translate(${cx} ${cy}) rotate(${-a})"><g filter="url(#cut)">${P(ink, `M${-w} ${-band / 2 - 7}H${w}V${band / 2 + 7}H${-w}Z`)}${P(cream, `M${-w} ${-band / 2}H${w}V${band / 2}H${-w}Z`)}</g><text x="${size * gap / 2}" letter-spacing="${size * gap}" y="${size * .36}" font-size="${size}" text-anchor="middle" fill="${ink}" stroke="${ink}" stroke-width="${size * .035}" stroke-linejoin="round">无间风云</text></g>
  <path d="M0 0H${w}V${h}H0Z" filter="url(#grain)" opacity=".28"/></svg>`;
};
const list: [string, Spec][] = [["gc-card", { w: 720, h: 540, k: .63, slope: .27, band: 106, dx: 178, eye: 157, size: 110, hx: 462, hy: 158, hk: .52 }], ["gc-wide", { w: 1120, h: 630, k: .74, slope: .2, band: 132, dx: 330, eye: 190, size: 142, gap: .3, hx: 620, hy: 190, hk: .64 }], ["banner", { w: 1170, h: 480, k: .51, slope: .15, band: 114, dx: 285, eye: 134, size: 126, gap: .16, hx: 680, hy: 128, hk: .46 }], ["poster", { w: 900, h: 1000, k: 1.08, slope: .22, band: 160, dx: 150, eye: 284, size: 172, hx: 640, hy: 318, hk: .92 }]];
const b = await chromium.launch({ executablePath: process.env.PW_CHROME });
for (const [name, s] of list) { const p = await b.newPage({ viewport: { width: s.w, height: s.h } }); await p.setContent(`<style>@font-face{font-family:T;src:url(data:font/ttf;base64,${font})}body{margin:0}svg{display:block}text{font-family:T}</style>${art(s)}`); await p.evaluate(() => document.fonts.ready.then(() => 0)); await p.screenshot({ path: `${out}/${name}.png` }); await p.close(); }
await b.close();
