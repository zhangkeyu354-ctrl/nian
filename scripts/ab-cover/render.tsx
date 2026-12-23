/** 两张大厅封面，全是矢量平涂，一张只讲一件事：
 *  ab 念错咒，黑猫把自己炸了，帽子飞上天；aw 三个人的脸横着切开，拼成一张认不出是谁的脸。
 *  npx tsx scripts/ab-cover/render.tsx <SmileySans-Oblique.ttf>（得意黑，OFL；PW_CHROME 指向本机浏览器），直接写进 public/assets/hall */
import React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "playwright";
import { CREAM, INK, spikes } from "../../apps/web/src/ab/art.tsx";
import { face, HUE } from "../../apps/web/src/aw/art.tsx";

const RED = "#e5432f", YEL = "#f9bd31", PINK = "#f48da0", TEAL = "#14817d";
const Cat = () => <g>
  <polygon points={spikes(13, 286, .7, .3)} fill={YEL}/><polygon points={spikes(13, 214, .72, .16)} fill={CREAM}/>
  {/* 毛全炸起来的黑猫 */}
  <path d="M-108 190c-6-34-4-56 2-74l-44 8 30-38-50-14 44-22-36-40 52 6-14-62 44 34 14-46 36 32 30-44 26 46 40-34 6 50 52-24-20 52 48 4-34 34 44 26-48 12 28 38-44-4c8 22 10 42 4 160h-220c-8-30-6-70 0-100z" fill={INK}/>
  <path d="M-116-24l4-92 66 50zM116-24l-4-92-66 50z" fill={INK}/><path d="M-113-30L-62-40-34-12 0-60 34-12 62-40 113-30 80 30H-80z" fill={INK}/><path d="M-102-54l2-38 28 22zM102-54l-2-38-28 22z" fill={PINK}/>
  <circle cx="-48" cy="28" r="43" fill={CREAM}/><circle cx="50" cy="28" r="43" fill={CREAM}/><circle cx="-42" cy="32" r="11" fill={INK}/><circle cx="44" cy="32" r="11" fill={INK}/>
  <path d="M-13 74h28L1 90z" fill={PINK}/><path d="M-26 108c12-16 42-16 54 0 4 26-8 42-27 42s-31-16-27-42z" fill={CREAM}/><path d="M-17 112c10-9 26-9 36 0 1 16-6 28-18 28s-19-12-18-28z" fill={RED}/>
  {/* 一只爪子还举着断掉的魔杖 */}
  <path d="M104 260c-6-60 8-112 40-124 20-6 38 4 40 24 2 22-18 40-22 100z" fill={INK}/><path d="M150 176L196 82" stroke={CREAM} strokeWidth="13"/><path d="M190 96l24-46" stroke={INK} strokeWidth="13"/><path d="M196 82l12 6-8-20 18 6" fill="none" stroke={CREAM} strokeWidth="6"/><path d="M140 146c14-6 28-2 34 10M136 160c12-5 24-1 30 10" stroke={CREAM} strokeWidth="4" fill="none" strokeLinecap="round"/>
</g>;
const Hat = () => <g><path d="M-62 10C-56-52-34-104 22-138c30-18 70-16 92 10-38 2-54 20-40 48 16 30 18 58 14 88z" fill={RED}/><path d="M-56-32c42-18 104-18 142-2l3 42H-63z" fill={CREAM}/><path d="M-142 24c26-26 80-34 152-34s126 8 152 34c-36 20-92 26-152 26s-116-6-152-26z" fill={RED}/><path d="M-142 24c36 12 92 16 152 16s116-4 152-16c-36 20-92 26-152 26s-116-6-152-26z" fill="#a9231f"/></g>;
const T = ({ t, x, y, s, c, r = 0, ls = 0 }: { t: string; x: number; y: number; s: number; c: string; r?: number; ls?: number }) => <text x={x} y={y} fontFamily="Hy" fontSize={s} fill={c} letterSpacing={ls} transform={`rotate(${r} ${x} ${y})`}>{t}</text>;
/** 切成三条的脸：每条各取一个人，左右错开，右边一直铺到画面边上 */
const Slices = ({ list }: { list: [number, number][] }) => { const cut = [-10, 41, 73, 121]; return <>{list.map(([n, dx], i) => { const y = cut[i]!, h = cut[i + 1]! - y; return <g key={i} transform={`translate(${dx} 0)`}><clipPath id={"c" + i}><rect x="-10" y={y} width="180" height={h}/></clipPath><rect x="-10" y={y} width="180" height={h + .3} fill={HUE[n]![0]}/><g clipPath={`url(#c${i})`}>{face[n]}</g></g>; })}</>; };

const art = {
  "ab-card": [720, 540, <><rect width="720" height="540" fill={PINK}/><g transform="translate(498 356) scale(.96)"><Cat/></g><g transform="translate(484 124) rotate(15) scale(.72)"><Hat/></g><T t="出包" x={28} y={180} s={168} c={INK}/><T t="魔法师" x={26} y={300} s={104} c={INK}/></>],
  "ab-wide": [1120, 630, <><rect width="1120" height="630" fill={PINK}/><g transform="translate(790 410) scale(1.17)"><Cat/></g><g transform="translate(772 146) rotate(15) scale(.84)"><Hat/></g><T t="出包" x={56} y={300} s={244} c={INK}/><T t="魔法师" x={54} y={468} s={150} c={INK}/></>],
  "aw-card": [720, 540, <><rect width="720" height="540" fill={TEAL}/><g transform="translate(290 41.2) scale(4.122)"><Slices list={[[2, 0], [3, 9], [5, -5]]}/></g><g fill={CREAM} fontFamily="Hy" fontSize="156">{[..."我是谁"].map((t, i) => <text key={t} x={48} y={184 + i * 150}>{t}</text>)}</g></>],
  "aw-wide": [1120, 630, <><rect width="1120" height="630" fill={TEAL}/><g transform="translate(622 48.1) scale(4.810)"><Slices list={[[2, 0], [3, 9], [5, -5]]}/></g><T t="我是谁" x={50} y={400} s={178} c={CREAM}/><T t="出包魔法师" x={62} y={196} s={68} c={YEL} ls={6}/></>],
} as Record<string, [number, number, React.ReactElement]>;
const font = readFileSync(process.argv[2]!).toString("base64"), browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
for (const [name, [w, h, node]] of Object.entries(art)) {
  const page = await browser.newPage({ viewport: { width: w, height: h } }); await page.setContent(`<style>@font-face{font-family:Hy;src:url(data:font/ttf;base64,${font})}body{margin:0}svg{display:block}</style>${renderToStaticMarkup(<svg viewBox={`0 0 ${w} ${h}`} width={w} height={h}>{node}</svg>)}`); await page.evaluate(() => document.fonts.ready.then(() => 0)); await page.waitForTimeout(200);
  writeFileSync(`/tmp/${name}.png`, await page.screenshot());
}
await browser.close();
