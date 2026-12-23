/** 续作《我是谁》的大厅封面：幽灵宅邸门口，猫头上贴着自己看不见的身份牌，幽灵从门里探出来。用法同 render.tsx，输出 /tmp/aw-card.png、/tmp/aw-wide.png */
import React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "playwright";
import { CREAM, heads, INK } from "../../apps/web/src/ab/art.tsx";
import { HUE, RoleArt } from "../../apps/web/src/aw/art.tsx";

const font = readFileSync(process.argv[2]!).toString("base64");
/** 贴在头顶的身份牌 */
const Tag = ({ n, x, y, s, r }: { n: number; x: number; y: number; s: number; r: number }) => { const [c, d] = HUE[n]!; return <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><rect x="-50" y="-56" width="100" height="118" rx="13" fill={d}/><rect x="-50" y="-60" width="100" height="116" rx="13" fill={c}/><g transform="translate(-42 -46) scale(.84)"><RoleArt n={n} size={100}/></g><path d="M-50 36H50v7c0 8-5 13-13 13h-74c-8 0-13-5-13-13z" fill={d}/><rect x="-48" y="-58" width="96" height="112" rx="11" fill="none" stroke={CREAM} strokeWidth="4"/><circle cx="-36" cy="-46" r="17" fill={CREAM}/><text x="-36" y="-37" textAnchor="middle" fontFamily="Liberation Sans, Arial, DejaVu Sans" fontWeight="900" fontSize="26" fill={d}>{n}</text></g>; };
const Pal = ({ i, x, y, k, robe, n, r = 0 }: { i: number; x: number; y: number; k: number; robe: string; n: number; r?: number }) => <g transform={`translate(${x} ${y}) scale(${k}) rotate(${r})`}><path d="M-44 60C-38 34-22 30 0 30s38 4 44 30l10 110H-54z" fill={robe}/><g transform="translate(-50 -58)">{heads[i]!.art}</g><Tag n={n} x={0} y={-86} s={.72} r={-r * 2}/></g>;
const Window = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => <g transform={`translate(${x} ${y}) scale(${k})`}><path d="M-34 60V-10c0-46 68-46 68 0v70z" fill="#2f2449"/><path d="M-26 54V-8c0-36 52-36 52 0v62z" fill="#f0b03f"/><path d="M0-36v90M-26 12h52" stroke="#2f2449" strokeWidth="7"/><path d="M-42 60h84v10h-84z" fill="#2f2449"/></g>;
/** 门和从里面飘出来的幽灵 */
const Door = ({ x, y, k }: { x: number; y: number; k: number }) => <g transform={`translate(${x} ${y}) scale(${k})`}><path d="M-122 190V-10c0-150 244-150 244 0v200z" fill="#2f2449"/><path d="M-100 190V-6c0-122 200-122 200 0v196z" fill="#17102a"/><path d="M-100 190V-6c0-40 20-66 46-79v275zM100 190V-6c0-40-20-66-46-79v275z" fill="#8a4f2c"/><path d="M-88 20h22v60h-22zM66 20h22v60H66zM-88 98h22v72h-22zM66 98h22v72H66z" fill="#6b3a1d"/></g>;
const Ghost = ({ x, y, k, r = 0 }: { x: number; y: number; k: number; r?: number }) => <g transform={`translate(${x} ${y}) rotate(${r}) scale(${k}) translate(-50 -50)`}><RoleArt n={6} size={100}/></g>;
const Cloud = ({ x, y, k }: { x: number; y: number; k: number }) => <path transform={`translate(${x} ${y}) scale(${k})`} d="M-70 16c-22 0-24-28-4-32 4-24 38-28 48-8 14-18 44-10 44 10 28-6 40 28 14 30z" fill="#6a5890"/>;
const House = ({ w, h, floor, cx }: { w: number; h: number; floor: number; cx: number }) => <><rect width={w} height={h} fill="#564679"/><circle cx={cx + 250} cy="92" r="58" fill="#f6dfa0"/><Cloud x={cx + 300} y={122} k={1.3}/><Cloud x={cx - 330} y={92} k={1.5}/>
  <path d={`M${cx - 300} ${floor}V${floor - 250}h70v-70l40-54 40 54v44h300v-44l40-54 40 54v70h70v250z`} fill="#3f3260"/><path d={`M${cx - 244} ${floor - 316}l54-74 54 74zM${cx + 136} ${floor - 316}l54-74 54 74zM${cx - 154} ${floor - 274}l154-96 154 96z`} fill="#2b2045"/><path d={`M0 ${floor}h${w}V${h}H0z`} fill="#35234a"/><path d={`M0 ${floor}h${w}v10H0z`} fill="#2b1c3e"/></>;
const Bat = ({ x, y, k }: { x: number; y: number; k: number }) => <path transform={`translate(${x} ${y}) scale(${k})`} d="M0 0c4-8 6-8 8-2 10-14 26-14 38-4-10 0-14 4-14 12-8-4-14-2-18 6-4-4-8-6-14-6s-10 2-14 6c-4-8-10-10-18-6 0-8-4-12-14-12 12-10 28-10 38 4 2-6 4-6 8 2z" fill="#2b2045"/>;
const Title = ({ text, x, y, size, gap }: { text: string; x: number; y: number; size: number; gap: number }) => <g fontFamily="Hy" fontSize={size} textAnchor="middle">{[...text].map((t, i) => <text key={i} x={x + i * gap} y={y + (i % 2 ? 5 : 0)} transform={`rotate(${[-4, 3, -2, 4, -3][i % 5]} ${x + i * gap} ${y})`} fill="#fff3d3" stroke="#8c2436" strokeWidth={size * .17} strokeLinejoin="round" paintOrder="stroke">{t}</text>)}</g>;

const card = <svg viewBox="0 0 720 540" width="720" height="540"><House w={720} h={540} floor={352} cx={360}/><Window x={176} y={186} k={.9}/><Window x={544} y={186} k={.9}/><Door x={360} y={206} k={.92}/><Ghost x={360} y={150} k={1.75} r={-4}/><Bat x={90} y={52} k={1}/>
  <Pal i={2} x={112} y={312} k={1.3} robe="#8c2436" n={4} r={-4}/><Pal i={1} x={608} y={312} k={1.3} robe="#2c5b59" n={5} r={4}/><Pal i={0} x={360} y={334} k={1.3} robe="#94500f" n={1}/>
  <path d="M0 404h720v136H0z" fill="#2b1c3e"/><Title text="我是谁" x={336} y={510} size={114} gap={128}/><g transform="rotate(-4 150 470)"><rect x="24" y="414" width="196" height="112" rx="14" fill="#f0b03f"/><g fontFamily="Hy" fontSize="50" textAnchor="middle" letterSpacing="6" fill={INK}><text x="125" y="464">出包</text><text x="125" y="514">魔法师</text></g></g></svg>;
const wide = <svg viewBox="0 0 1120 630" width="1120" height="630"><House w={1120} h={630} floor={500} cx={770}/><Window x={580} y={316}/><Window x={960} y={316}/><Door x={770} y={332} k={1.06}/><Ghost x={770} y={256} k={2.1} r={-4}/><Bat x={470} y={66} k={1.3}/><Bat x={690} y={50} k={.9}/>
  <Pal i={2} x={548} y={480} k={1.4} robe="#8c2436" n={4} r={-4}/><Pal i={1} x={1000} y={480} k={1.4} robe="#2c5b59" n={5} r={4}/><Pal i={0} x={770} y={506} k={1.5} robe="#94500f" n={1}/><Pal i={3} x={110} y={546} k={1.2} robe="#3a6030" n={3} r={-4}/><Pal i={4} x={318} y={552} k={1.22} robe="#6b4a7d" n={2} r={4}/>
  <g transform="rotate(-3 220 200)"><rect x="44" y="50" width="340" height="62" rx="14" fill="#f0b03f"/><text x="216" y="97" textAnchor="middle" fontFamily="Hy" fontSize="46" letterSpacing="13" fill={INK}>出包魔法师</text><Title text="我是谁" x={98} y={268} size={158} gap={146}/></g></svg>;
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
for (const [kind, art, w, h] of [["card", card, 720, 540], ["wide", wide, 1120, 630]] as const) {
  const page = await browser.newPage({ viewport: { width: w, height: h } }); await page.setContent(`<style>@font-face{font-family:Hy;src:url(data:font/ttf;base64,${font})}body{margin:0}svg{display:block}</style>${renderToStaticMarkup(art)}`); await page.evaluate(() => document.fonts.ready.then(() => 0)); await page.waitForTimeout(300);
  writeFileSync(`/tmp/aw-${kind}.png`, await page.screenshot());
}
await browser.close();
