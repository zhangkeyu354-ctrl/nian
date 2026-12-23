/** 出包魔法师的大厅封面，全是矢量平涂：念错咒的猫举着自己看不见的石头，后面的人都在笑。
 *  node --import tsx scripts/ab-cover/render.tsx <ZCOOLQingKeHuangYou-Regular.ttf>（PW_CHROME 指向本机浏览器），输出 /tmp/ab-card.png、/tmp/ab-wide.png，再压成 webp */
import React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "playwright";
import { CREAM, heads, INK, SpellArt, TINT } from "../../apps/web/src/ab/art.tsx";

const font = readFileSync(process.argv[2]!).toString("base64");
const Stone = ({ n, x, y, s, r }: { n: number; x: number; y: number; s: number; r: number }) => { const [c, d] = TINT[n]!; return <g transform={`translate(${x} ${y}) rotate(${r})`}>
  <rect x={-s / 2} y={-s / 2 + s * .1} width={s} height={s * 1.08} rx={s * .22} fill={d}/><rect x={-s / 2} y={-s / 2} width={s} height={s * 1.06} rx={s * .22} fill={c}/><rect x={-s * .44} y={-s * .44} width={s * .88} height={s * .94} rx={s * .17} fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth={s * .035}/>
  <g transform={`translate(${-s * .36} ${-s * .3}) scale(${s * .0074})`}><SpellArt n={n} size={100}/></g><circle cx={-s * .4} cy={-s * .4} r={s * .22} fill={CREAM}/><text x={-s * .4} y={-s * .28} textAnchor="middle" fontFamily="Liberation Sans, Arial, DejaVu Sans" fontWeight="900" fontSize={s * .36} fill={d}>{n}</text></g>; };
/** 躲在后面笑的人：头像去掉圆底，加一件袍子 */
const Pal = ({ i, x, y, k, r = 0, robe }: { i: number; x: number; y: number; k: number; r?: number; robe: string }) => <g transform={`translate(${x} ${y}) scale(${k}) rotate(${r})`}><path d="M-44 60C-38 34-22 30 0 30s38 4 44 30l10 90H-54z" fill={robe}/><g transform="translate(-50 -58)">{heads[i]!.art}</g></g>;
const Cat = ({ x, y, k }: { x: number; y: number; k: number }) => <g transform={`translate(${x} ${y}) scale(${k})`}>
  <path d="M-92 250C-96 150-70 92 0 92s96 58 92 158z" fill="#b93b2b"/><path d="M-22 96L0 128l22-32 14 154h-72z" fill="#7f2219"/><path d="M-20 98L0 126l20-28 8 10L0 144l-28-36z" fill="#e2a52e"/>
  {/* 炸开的毛 */}<path d="M-88-24l24 8-20-46 34 22 12-20h76l12 20 34-22-20 46 24-8-16 28 20 8-20 16 14 18-24 4 2 22-24-6-10 22-20-14-10 12-10-12-20 14-10-22-24 6 2-22-24-4 14-18-20-16 20-8z" fill="#4a4660"/>
  <path d="M-70-42l6 24 16-10zM70-42l-6 24-16-10z" fill="#c78a86"/><path d="M0 12c-24 0-38 16-34 38 10 22 58 22 68 0 4-22-10-38-34-38z" fill="#f3e6cd"/>
  <circle cx="-28" cy="2" r="20" fill="#f5cf52"/><circle cx="28" cy="2" r="20" fill="#f5cf52"/><circle cx="-26" cy="4" r="7" fill={INK}/><circle cx="26" cy="4" r="7" fill={INK}/><circle cx="-24" cy="1" r="2.4" fill="#fff"/><circle cx="28" cy="1" r="2.4" fill="#fff"/>
  <path d="M-9 22h18L0 32z" fill="#c25b4c"/><path d="M-14 40c6-6 22-6 28 0 2 14-4 24-14 24s-16-10-14-24z" fill={INK}/><path d="M-8 56c4-5 12-5 16 0-2 6-5 8-8 8s-6-2-8-8z" fill="#d8453a"/>
  <path d="M-46 32l-40-6M-46 42l-40 6M46 32l40-6M46 42l40 6" stroke={INK} strokeWidth="3.6" strokeLinecap="round"/>
  <path d="M-50 24c-10 6-8 18 4 18 8 0 10-12 4-16zM42-28c6-8 22-6 22 4-4 8-18 8-22-4z" fill={INK} opacity=".45"/>
  {/* 歪掉的帽子 */}<g transform="translate(4 -40) rotate(-9)"><path d="M-46 0c6-36 16-62 34-78 14-12 34-14 48-4-16 4-22 14-14 26 10 16 18 34 22 56z" fill="#35507a"/><path d="M4 0c-2-30 2-58 32-82-26-8-46 2-56 20C-34-40-42-20-46 0z" fill="#20304f" opacity=".4"/><path d="M-48-6h94l3 15h-100z" fill="#e2a52e"/><path d="M-84 14c8-12 40-16 84-16s76 4 84 16c-14 10-46 14-84 14s-70-4-84-14z" fill="#20304f"/><path d="M-20-44l5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1z" fill="#e2a52e"/></g>
</g>;
const Smoke = ({ x, y, k, c }: { x: number; y: number; k: number; c: string }) => <path transform={`translate(${x} ${y}) scale(${k})`} d="M-60 20c-26 0-34-34-8-42 0-26 34-36 48-14 16-22 52-12 50 14 28 2 28 40 0 42z" fill={c}/>;
/** 木托和两只爪子：五颗石头正面朝着我们，猫自己只看得见背面 */
const Rack = ({ x, y, k }: { x: number; y: number; k: number }) => <g transform={`translate(${x} ${y}) scale(${k})`}>{[6, 4, 7, 2, 8].map((n, i) => <Stone key={n} n={n} x={(i - 2) * 92} y={Math.abs(i - 2) * 9 - 24} s={84} r={(i - 2) * 5}/>)}
  <path d="M-262 62c80-26 160-34 262-34s182 8 262 34l-10 40c-80-22-160-28-252-28s-172 6-252 28z" fill="#a5683a"/><path d="M-262 62c80-26 160-34 262-34s182 8 262 34l-3 11C178 50 98 42 0 42S-178 50-259 73z" fill="#c98f55"/>
  {[-1, 1].map(d => <g key={d} transform={`translate(${d * 246} 66) scale(${d} 1)`}><path d="M-34-18c18-14 46-8 48 16s-18 40-40 32c-20-6-26-34-8-48z" fill="#4a4660"/><path d="M-28 0c10 2 18 0 24-6M-26 14c10 2 18 0 24-4" stroke="#2c2940" strokeWidth="4" strokeLinecap="round" fill="none"/></g>)}</g>;
const Room = ({ w, h, floor }: { w: number; h: number; floor: number }) => <><rect width={w} height={h} fill="#e9c783"/><path d={`M0 ${floor}h${w}V${h}H0z`} fill="#7c4825"/><path d={`M0 ${floor}h${w}v12H0z`} fill="#5a321a"/></>;
const Shelf = ({ x, y, w }: { x: number; y: number; w: number }) => <g transform={`translate(${x} ${y})`}><rect width={w} height="13" fill="#a5683a"/>{Array.from({ length: Math.floor(w / 30) }, (_, i) => { const h = [54, 66, 46, 60, 50][i % 5]!; return <g key={i}><rect x={8 + i * 28} y={-h} width="23" height={h} rx="2" fill={["#b93b2b", "#35507a", "#5c8a4b", "#d9a441", "#6a5590"][(i * 2) % 5]}/><rect x={8 + i * 28} y={-h + 10} width="23" height="5" fill={CREAM} opacity=".75"/></g>; })}</g>;
const Title = ({ text, x, y, size, gap }: { text: string; x: number; y: number; size: number; gap: number }) => <g fontFamily="Hy" fontSize={size} textAnchor="middle">{[...text].map((t, i) => <text key={i} x={x + i * gap} y={y + (i % 2 ? 7 : 0)} transform={`rotate(${[-4, 3, -2, 4, -3][i % 5]} ${x + i * gap} ${y})`} fill="#fff3d3" stroke="#7f2219" strokeWidth={size * .17} strokeLinejoin="round" paintOrder="stroke">{t}</text>)}</g>;

const card = <svg viewBox="0 0 720 540" width="720" height="540"><Room w={720} h={540} floor={352}/><Shelf x={196} y={86} w={96}/><Shelf x={566} y={170} w={150}/>
  <Pal i={2} x={106} y={268} k={1.4} r={-6} robe="#443563"/><Pal i={1} x={614} y={268} k={1.4} r={6} robe="#20304f"/><Smoke x={286} y={128} k={1.1} c="#8b8494"/><Smoke x={456} y={122} k={1.1} c="#8b8494"/><Smoke x={366} y={74} k={1.45} c="#b4adb8"/>
  <Cat x={360} y={212} k={1.04}/><path d="M0 446h720v94H0z" fill="#5a321a"/><path d="M0 446h720v8H0z" fill="#a5683a"/><Rack x={360} y={352} k={1.02}/><Title text="出包魔法师" x={106} y={507} size={124} gap={127}/></svg>;
const wide = <svg viewBox="0 0 1120 630" width="1120" height="630"><Room w={1120} h={630} floor={500}/><Shelf x={470} y={176} w={150}/><Shelf x={930} y={176} w={170}/>
  <Pal i={2} x={500} y={378} k={1.5} r={-6} robe="#443563"/><Pal i={1} x={1030} y={378} k={1.5} r={7} robe="#20304f"/><Smoke x={668} y={186} k={1.6} c="#8b8494"/><Smoke x={878} y={180} k={1.5} c="#8b8494"/><Smoke x={770} y={118} k={2} c="#b4adb8"/>
  <Cat x={766} y={326} k={1.5}/><Rack x={766} y={524} k={1.2}/><Pal i={3} x={96} y={520} k={1.3} r={-5} robe="#3a6030"/><Pal i={4} x={318} y={528} k={1.35} r={5} robe="#94660d"/>
  <g transform="rotate(-3 220 210)"><Title text="出包" x={128} y={200} size={190} gap={186}/><Title text="魔法师" x={92} y={362} size={146} gap={140}/></g></svg>;
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
for (const [kind, art, w, h] of [["card", card, 720, 540], ["wide", wide, 1120, 630]] as const) {
  const page = await browser.newPage({ viewport: { width: w, height: h } }); await page.setContent(`<style>@font-face{font-family:Hy;src:url(data:font/ttf;base64,${font})}body{margin:0}svg{display:block}</style>${renderToStaticMarkup(art)}`); await page.evaluate(() => document.fonts.ready.then(() => 0)); await page.waitForTimeout(300);
  writeFileSync(`/tmp/ab-${kind}.png`, await page.screenshot());
}
await browser.close();
