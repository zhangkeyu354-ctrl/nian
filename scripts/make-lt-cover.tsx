/**
 * 吹牛酒馆大厅封面：用游戏里的四位酒客、牌、酒杯拼成酒馆场景（全部是代码画的平涂矢量，不用生图）。
 * 输出 apps/web/public/assets/hall/lt-card.webp（720×540）和 lt-wide.webp（1120×630），
 * 原稿 HTML 存 art-originals/liars-tavern/。
 * 用法：npx tsx scripts/make-lt-cover.tsx
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { Patron, type Mood } from "../apps/web/src/lt/characters.tsx";
import { CardFace, Cup } from "../apps/web/src/lt/art.tsx";
(globalThis as { React?: unknown }).React = React;

const KAI = "'KaiTi', 'STKaiti', 'Kaiti SC', serif";

function Wall({ w, h, lampX, shelf }: { w: number; h: number; lampX: number | null; shelf: boolean }) {
  const bottles: [number, number, string][] = [[0, 44, "#3f6b67"], [22, 34, "#c2452d"], [42, 50, "#d69a35"], [66, 38, "#3f6b67"], [88, 46, "#8a5631"], [110, 30, "#c2452d"]];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", inset: 0 }}>
      <rect width={w} height={h} fill="#33241d" />
      {Array.from({ length: Math.ceil(w / 46) }, (_, k) => <rect key={k} x={k * 46 + 20} y="0" width="3" height={h} fill="#2a1d17" />)}
      {/* 窗 */}
      <g transform={`translate(${w - 150} ${h * 0.1})`}>
        <rect width="112" height="130" rx="56" fill="#1f2b33" />
        <rect y="56" width="112" height="74" fill="#1f2b33" />
        <circle cx="76" cy="44" r="15" fill="#f3e6c9" opacity=".9" />
        <circle cx="82" cy="39" r="13" fill="#1f2b33" />
        {[[20, 70], [40, 96], [88, 100], [28, 30]].map(([x, y], k) => <circle key={k} cx={x} cy={y} r="1.8" fill="#f3e6c9" opacity=".7" />)}
        <rect x="54" width="5" height="130" fill="#4a3527" />
        <rect y="72" width="112" height="5" fill="#4a3527" />
        <rect x="-8" y="128" width="128" height="10" rx="2" fill="#4a3527" />
      </g>
      {/* 酒架 */}
      {shelf && <g transform={`translate(28 ${h * 0.12})`}>
        <rect y="62" width="150" height="9" fill="#5a3d2c" />
        {bottles.map(([x, bh, c], k) => <g key={k} transform={`translate(${x + 6} ${62 - bh})`}><rect x="0" y="12" width="16" height={bh - 12} rx="4" fill={c} /><rect x="5" y="0" width="6" height="14" fill={c} /><rect x="2" y={bh * 0.55} width="12" height="7" fill="#f3e6c9" opacity=".55" /></g>)}
        <rect y="128" width="150" height="9" fill="#5a3d2c" />
        {[4, 38, 72, 106].map((x, k) => <g key={k} transform={`translate(${x} 98)`}><rect width="24" height="30" rx="4" fill={k % 2 ? "#8a5631" : "#d69a35"} /><path d="M24 8h5a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-5" fill="none" stroke={k % 2 ? "#8a5631" : "#d69a35"} strokeWidth="4" /></g>)}
      </g>}
      {/* 吊灯和一圈暖光 */}
      <ellipse cx={w / 2} cy={h * 0.62} rx={w * 0.52} ry={h * 0.36} fill="#f3e6c9" opacity=".045" />
      <ellipse cx={w / 2} cy={h * 0.62} rx={w * 0.36} ry={h * 0.25} fill="#f3e6c9" opacity=".045" />
      {lampX !== null && <rect x={lampX - 1.5} y="0" width="3" height={h * 0.07 + 8} fill="#1c1410" />}
    </svg>
  );
}

function Lamp({ x, y }: { x: number; y: number }) {
  return (
    <svg width="90" height="44" viewBox="0 0 90 44" style={{ position: "absolute", left: x - 45, top: y }}>
      <path d="M8 30q37-36 74 0z" fill="#c2452d" />
      <rect x="4" y="28" width="82" height="7" rx="3" fill="#9c3320" />
      <circle cx="45" cy="38" r="6" fill="#f6d27a" />
    </svg>
  );
}

/** 桌子（从正面看的椭圆木桌）+ 桌上的牌和酒杯 */
function Table({ w, top, cx, tw }: { w: number; top: number; cx: number; tw: number }) {
  const th = tw * 0.3;
  return (
    <>
      <svg width={w} height={th + 60} viewBox={`0 0 ${w} ${th + 60}`} style={{ position: "absolute", left: 0, top }}>
        <ellipse cx={cx} cy={th / 2 + 22} rx={tw / 2} ry={th / 2} fill="#1c1410" />
        <ellipse cx={cx} cy={th / 2 + 12} rx={tw / 2} ry={th / 2} fill="#5a3d2c" />
        <ellipse cx={cx} cy={th / 2} rx={tw / 2} ry={th / 2} fill="#8a5631" />
        <ellipse cx={cx} cy={th / 2 - 2} rx={tw / 2 - 16} ry={th / 2 - 12} fill="#9b6239" />
        <ellipse cx={cx} cy={th / 2} rx={tw * 0.22} ry={th * 0.24} fill="#a86c40" />
        <path d={`M${cx - tw * 0.36} ${th * 0.38}q${tw * 0.2} -8 ${tw * 0.32} 0M${cx + tw * 0.06} ${th * 0.7}q${tw * 0.14} 6 ${tw * 0.26} -2`} stroke="#8a5631" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
    </>
  );
}

const back = (x: number, y: number, r: number, s = 1) => (
  <div key={`${x}-${y}`} className="lt-card lt-back md" style={{ position: "absolute", left: x, top: y, transform: `rotate(${r}deg) scale(${s})`, transformOrigin: "50% 100%" }} />
);

function Scene({ w, h, wide }: { w: number; h: number; wide: boolean }) {
  // 人物区：wide 版靠右，card 版居中偏下
  const sx = wide ? 430 : 20;
  const sw = wide ? w - sx - 20 : w - 40;
  const cx = sx + sw / 2;
  const tableTop = wide ? 400 : 362;
  const P = (who: number, mood: Mood, x: number, y: number, size: number, flip = false) => (
    <div style={{ position: "absolute", left: x, top: y, transform: flip ? "scaleX(-1)" : undefined }}><Patron who={who} mood={mood} size={size} /></div>
  );
  const ps = wide ? 170 : 150;
  const gap = sw / 4;
  return (
    <div className="lt-world" style={{ position: "relative", width: w, height: h, overflow: "hidden", minHeight: 0 }}>
      <Wall w={w} h={h} lampX={wide ? cx : null} shelf={!wide} />
      {wide && <Lamp x={cx} y={h * 0.07} />}
      {P(0, "smug", cx - gap * 2 + gap / 2 - ps / 2 - 6, tableTop - ps * 0.95, ps)}
      {P(1, "think", cx - gap / 2 - ps / 2, tableTop - ps * 1.07, ps)}
      {P(2, "shock", cx + gap / 2 - ps / 2, tableTop - ps * 1.07, ps)}
      {P(3, "idle", cx + gap * 2 - gap / 2 - ps / 2 + 6, tableTop - ps * 0.95, ps)}
      <Table w={w} top={tableTop - 26} cx={cx} tw={sw + 30} />
      {/* 桌上：扣着的牌、一张翻开的恶魔牌、酒杯 */}
      <div style={{ position: "absolute", left: cx - 70, top: tableTop - 28, width: 140, height: 120 }}>
        {back(18, 4, -16, 0.86)}{back(44, 0, -2, 0.86)}{back(70, 6, 13, 0.86)}
      </div>
      <div style={{ position: "absolute", left: cx + (wide ? 118 : 96), top: tableTop + 2, transform: "rotate(10deg) scale(.62)", transformOrigin: "0 0" }}><CardFace kind="apple" devil size="md" /></div>
      {[[-0.42, "full"], [-0.31, "full"], [0.3, "poison"], [0.42, "full"]].map(([f, st], k) => (
        <div key={k} style={{ position: "absolute", left: cx + (f as number) * sw - 16, top: tableTop + 22 + (k % 2) * 8 }}><Cup state={st as "full"} size={34} /></div>
      ))}
      {/* 标题 */}
      {wide ? (
        <div style={{ position: "absolute", left: 70, top: 150, display: "grid", gap: 6 }}>
          <b style={{ font: `900 118px/1.05 ${KAI}`, color: "#f3e6c9", letterSpacing: 4 }}>吹牛<br />酒馆</b>
          <span style={{ marginTop: 14, font: `700 26px/1.3 ${KAI}`, color: "#d69a35" }}>扣下牌，说是真的。<br />你信不信？</span>
        </div>
      ) : (
        <div style={{ position: "absolute", left: 0, right: 0, top: 28, textAlign: "center" }}>
          <b style={{ font: `900 96px/1 ${KAI}`, color: "#f3e6c9", letterSpacing: 6, paddingLeft: 60 }}>吹牛酒馆</b>
        </div>
      )}
    </div>
  );
}

const css = readFileSync("apps/web/src/lt/lt.css", "utf8");
mkdirSync("art-originals/liars-tavern", { recursive: true });
const b = await chromium.launch();
for (const [name, w, h, wide] of [["lt-card", 720, 540, false], ["lt-wide", 1120, 630, true]] as const) {
  const html = `<!doctype html><meta charset="utf-8"><style>${css}body{margin:0}</style><body>${renderToStaticMarkup(<Scene w={w} h={h} wide={wide} />)}</body>`;
  writeFileSync(`art-originals/liars-tavern/${name}.html`, html);
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(html);
  await p.evaluate(() => document.fonts.ready);
  const png = `art-originals/liars-tavern/${name}.png`;
  await p.screenshot({ path: png });
  execFileSync("python", ["-c", `from PIL import Image; Image.open(r"${png}").convert("RGB").save(r"apps/web/public/assets/hall/${name}.webp", "WEBP", quality=86, method=6)`]);
  console.log("写出", name);
}
await b.close();
