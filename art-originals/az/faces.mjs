// 五款花砖的表面图案（自绘）。输出每块砖的底色图与浮雕图（SVG），交给 render.py 建模打光。
// 坐标：1 = 方砖边长，图幅 2×2，原点在砖心。用法：node faces.mjs <输出目录>
import { mkdirSync, writeFileSync } from "node:fs";
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const rot = (n, p, from = 0) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${from + 360 * i / n})">${p}</g>`).join("");
const at = (x, y, p, s = 1, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${p}</g>`;
/** 图案单位：1 砖 = 100；bump 里黑=凹、白=平 */
const save = (id, body, art, bump = "") => {
  const wrap = (bg, inner, px) => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="-100 -100 200 200"><rect x="-100" y="-100" width="200" height="200" fill="${bg}"/>${inner}</svg>`;
  // 素面砖：凹刻处同色加深一点；浮雕图略模糊，刻痕才有圆润的坡
  const dark = "#" + [1, 3, 5].map(i => Math.round(parseInt(body.slice(i, i + 2), 16) * .72).toString(16).padStart(2, "0")).join("");
  writeFileSync(`${out}/${id}.svg`, wrap(body, art || bump.replace(/#[0-9a-f]{3,6}/g, dark), 1536));
  writeFileSync(`${out}/${id}.b.svg`, wrap("#fff", `<filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${art ? .5 : 1}"/></filter><g filter="url(#f)">` + (bump || art.replace(/(fill|stroke)="#[0-9a-f]{3,6}"/g, '$1="#c4c4c4"')) + "</g>", 1536));
};
const sq = (r, c, rx = 5) => `<rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" rx="${rx}" fill="${c}"/>`;
const line = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/* ———— 基础版方砖 ———— */
save("base0", "#0f57b8", "", line("M0-23 23 0 0 23-23 0Z", 5, "#555") + `<path d="M0-9 9 0 0 9-9 0Z" fill="#666"/>`);
const curl = line("M5-7C17-7 25-17 20-25 15-31 6-26 11-19M20-25C27-25 34-31 36-39M25-16C32-15 37-19 40-25M15-27C14-34 17-39 23-41", 5.4, "#c22a12") + line("M30-30 39-39", 5.4, "#c22a12");
save("base1", "#f7ae0c", rot(4, curl) + `<g fill="#c22a12">${rot(4, '<path d="M0-6C-7-15-6-24 0-35 6-24 7-15 0-6Z"/><path d="M0-38 4-43 0-47-4-43Z"/>')}</g>`);
save("base2", "#d21f16", "", `<g fill="#666">${rot(4, '<path d="M0-5C-11-13-10-24 0-33 10-24 11-13 0-5Z"/>')}${rot(4, '<path d="M0-27 4-32 0-37-4-32Z"/>', 45)}</g>`);
const flor = rot(8, '<path d="M0-6 3.4-13 0-20-3.4-13Z" fill="#36c3cf"/>') + `<circle r="4" fill="#36c3cf"/><circle r="22.5" fill="none" stroke="#36c3cf" stroke-width="2.6" stroke-dasharray="10 4.14"/>`;
save("base3", "#0b1117", at(-25, -25, flor, .92) + at(25, -25, flor, .92) + at(-25, 25, flor, .92) + at(25, 25, flor, .92) + `<g fill="#36c3cf">${rot(4, '<path d="M0-3 4.5-9 0-15-4.5-9ZM0-38 5-44 0-49-5-44Z"/>')}</g>`);
const star8 = rot(8, '<path d="M0-3-11-22 0-42Z" fill="#1a9cc6"/><path d="M0-3 11-22 0-42Z" fill="#58c7e2"/>');
save("base4", "#16a2cb", sq(46, "#f4f9f7", 6) + star8 + rot(4, '<path d="M-43-43H-27L-43-27Z" fill="#3bb4d6"/>'), sq(46, "#eee", 6) + star8.replace(/#1a9cc6|#58c7e2/g, "#c0c0c0"));
const five = ["#0f57b8", "#f7ae0c", "#d21f16", "#18a5cc", "#0b1117"];
save("base5", "#f2ead8", rot(1, five.map((c, i) => `<g transform="rotate(${72 * i})"><path d="M0-7C-15-19-12-33 0-42 12-33 15-19 0-7Z" fill="${c}"/></g>`).join("")) + rot(5, '<path d="M0-26 4-33 0-40-4-33Z" fill="#c9952f"/>', 36) + `<circle r="6.5" fill="#c9952f"/><rect x="-45" y="-45" width="90" height="90" rx="7" fill="none" stroke="#c9952f" stroke-width="2.6"/>`);
const one = (c) => `<path d="M-11-17C-5-18-1-21 1-25H7V17C7 20 9 21 13 21V25H-12V21C-6 21-4 20-4 17V-13C-6-12-9-11-11-11Z" fill="${c}"/>`;
const oct = (r, w, c) => `<path d="M${-r * .55} ${-r}H${r * .55}Q${r * .6} ${-r * .6} ${r} ${-r * .55}V${r * .55}Q${r * .6} ${r * .6} ${r * .55} ${r}H${-r * .55}Q${-r * .6} ${r * .6} ${-r} ${r * .55}V${-r * .55}Q${-r * .6} ${-r * .6} ${-r * .55} ${-r}Z" fill="none" stroke="${c}" stroke-width="${w}"/>`;
save("base6", "#f3efe4", one("#173f78") + oct(42, 3.6, "#173f78") + oct(35.5, 1.6, "#173f78") + rot(4, '<path d="M-39-34-34-39-39-44-44-39Z" fill="#173f78"/>'));

/* ———— 夏日行宫：60° 菱形，长轴横放（render.py 再转向） ———— */
const rh = (s, w, c) => `<path d="M${-86.6 * s} 0 0 ${-50 * s} ${86.6 * s} 0 0 ${50 * s}Z" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
save("pav0", "#a8148d", "", rh(.62, 5, "#555") + rh(.3, 5, "#555"));
save("pav1", "#86bf1a", rh(.66, 4.6, "#2f7413") + `<path d="M-24 0 0-13.9 24 0 0 13.9Z" fill="#2f7413"/>` + at(-37, 0, '<path d="M-6 0 0-4 6 0 0 4Z" fill="#2f7413"/>') + at(37, 0, '<path d="M-6 0 0-4 6 0 0 4Z" fill="#2f7413"/>'));
save("pav2", "#f0650a", rot(8, '<path d="M0-24 5-12 0-9-5-12Z" fill="#8d3b06"/>') + `<circle r="8.5" fill="#8d3b06"/><circle r="3.6" fill="#f0650a"/>` + [-1, 1].map(s => at(38 * s, 0, rot(4, '<path d="M0-10 3-3 0 0-3-3Z" fill="#8d3b06"/>'))).join(""));
save("pav3", "#f7cf14", "", rot(6, line("M0 0V-25", 5, "#555") + line("M-6-17 0-12 6-17", 4, "#666")) + `<circle cx="-46" r="4.5" fill="#555"/><circle cx="46" r="4.5" fill="#555"/>`);
save("pav4", "#1a7fdc", rot(12, '<path d="M-4-20H4L2.4-28H-2.4Z" fill="#0b3f8f"/>') + `<circle r="17.5" fill="none" stroke="#0b3f8f" stroke-width="5.5"/><path d="M0-7 7 0 0 7-7 0Z" fill="#0b3f8f"/>` + [-1, 1].map(s => at(45 * s, 0, '<circle r="5" fill="none" stroke="#0b3f8f" stroke-width="3.4"/>')).join(""));
save("pav5", "#d8230f", "", line("M-44 0H44M0-22V22", 5, "#555") + rot(4, line("M9-9 17-17", 5, "#666")));

/* ———— 双人对决：圆砖 ———— */
const ring = (r, w, c) => `<circle r="${r}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
save("duel0", "#2546a8", ring(40, 2.6, "#e8eef9") + `<g fill="#e8eef9">${rot(4, '<path d="M0-4C-9-13-8-23 0-34 8-23 9-13 0-4Z"/>')}${rot(4, '<path d="M0-13C-4-20-3-26 0-31 3-26 4-20 0-13Z"/><circle cy="-35" r="2.6"/>', 45)}</g>`);
save("duel1", "#f2a90e", ring(40, 3, "#a44a06") + rot(6, '<path d="M0-6C-11-14-13-25-8-33 -3-35 3-35 8-33 13-25 11-14 0-6Z" fill="#b9560a"/><path d="M0-14C-5-19-6-25-4-29H4C6-25 5-19 0-14Z" fill="#f2a90e"/>'));
save("duel2", "#c4101c", "", ring(37, 4.5, "#666") + ring(25, 4.5, "#666"));
save("duel3", "#33363b", ring(41, 2.4, "#cdbf8c") + `<g fill="#d8cb98"><circle r="4.4"/>${rot(8, '<circle cy="-13" r="3.4"/>')}${rot(12, '<circle cy="-24" r="3.6"/>', 15)}${rot(20, '<circle cy="-34" r="2.6"/>')}</g>`);
save("duel4", "#2cb7d3", "", rot(4, line("M0-10V-34M-24-24-14-14", 4.8, "#555")) + `<circle r="6" fill="#555"/>`);
save("duel6", "#efe6d2", ring(41, 2.6, "#c08a28") + rot(8, '<path d="M0-3-6.5-17 0-35Z" fill="#c08a28"/><path d="M0-3 6.5-17 0-35Z" fill="#e4bc62"/>') + `<circle r="4" fill="#fff"/>`);
save("duel7", "#f4f0e6", ring(41, 3, "#173f78") + ring(35.5, 1.4, "#173f78") + at(0, 0, one("#173f78"), .92));

/* ———— 彩绘玻璃：render.py 做透明压花，这里只给颜色 ———— */
[["#ff5a0a"], ["#e0116e"], ["#0a93b8"], ["#ffd60a"], ["#f3f6f4"], ["#ffffff"]].forEach(([c], i) => save("sin" + i, c, ""));

/* ———— 女王花园：六角砖，尖顶，对边距 100 ———— */
const W = "#fffaf0";
const PAT = [
  `<g fill="${W}"><path d="M-3.6 34C-2 24-2.6 17-6 12L-15 7-13 4-5 7-3-2H3L5 7 13 2 15 5 7 13C4 18 3 25 4.6 34Z"/><path d="M0-34C9-36 16-31 17-25 25-25 30-18 28-11 33-5 29 5 21 5 14 9 8 5 6 3 2 0-3 0-6 3-9 8-19 9-23 4-31 4-34-5-29-11-31-19-25-26-17-25-15-32-8-36 0-34Z"/></g><g fill="none" stroke="BODY" stroke-width="2.6" stroke-linecap="round"><path d="M-17-12Q-11-19-5-13M5-17Q11-24 18-16M-2-3Q3-9 9-4M-19-1Q-15-5-11-2"/></g>`,
  `<path fill="${W}" transform="rotate(-8)" d="M-13-14C-9-18-4-18-1-14 5-13 9-8 10-2L24-26C27-31 35-36 41-37 39-33 40-31 39-28 38-26 38-24 37-21 36-19 35-17 34-14 33-12 31-9 29-6 26-3 22 2 17 6L26 14C25 17 22 16 20 15 21 18 19 20 16 18 16 21 13 22 11 20L6 11C0 13-5 11-8 8-9 14-15 22-22 25-28 28-35 30-41 30-38 27-39 26-38 23-37 21-36 20-34 17-33 15-31 13-29 10-27 8-24 5-20 1-17-1-14-3-11-6L-20-9C-18-11-15-12-13-14Z"/>`,
  rot(3, `<g transform="translate(0 -23) rotate(0)" fill="${W}"><path d="M-1-2C-6-15-16-15-17-9-17-4-12-1-9-1-13 2-12 9-7 9-3 8-1 3-1-2ZM1-2C6-15 16-15 17-9 17-4 12-1 9-1 13 2 12 9 7 9 3 8 1 3 1-2Z"/><path d="M-1.4-6H1.4L1 11H-1Z"/><path d="M-.6-6C-2-11-5-13-6-14M.6-6C2-11 5-13 6-14" fill="none" stroke="${W}" stroke-width="1.7" stroke-linecap="round"/></g>`),
  `<g fill="${W}">${rot(4, '<path d="M0-9C-7-11-13-16-12-23-17-25-16-30-11-32-8-31-5-33 0-40 5-33 8-31 11-32 16-30 17-25 12-23 13-16 7-11 0-9Z"/><path d="M0-9Z"/>', 45)}${rot(4, '<path d="M0-12C-4-18-4-23 0-29 4-23 4-18 0-12Z"/>')}</g><g fill="none" stroke="BODY" stroke-width="2.2" stroke-linecap="round">${rot(4, '<path d="M0-13V-28M0-20-5-25M0-20 5-25"/>', 45)}</g><circle r="5.5" fill="none" stroke="${W}" stroke-width="3"/>`,
  `<g fill="${W}"><path d="M-3 34C-1 18-3-6 2-36 12-24 12-8 5 6 3 16 3 26 3 34Z"/><path d="M-3 22C-8 6-18-4-32-10-30 6-20 18-3 26ZM4 16C8 2 18-8 33-14 32 2 22 14 4 21Z"/><path d="M-4 33C-12 24-20 21-30 21-24 30-14 34-4 35ZM5 33C13 25 20 22 30 22 24 31 14 34 5 35Z"/><path d="M-6 0C-11-8-13-16-12-25-5-20-2-12-3-3Z"/></g>`,
  rot(6, `<path fill="${W}" d="M0-14C-1.5-17-1.5-18-1.5-19-7-20-9-26-8-31-11-33-12-35-12-37-8-37-6-36-4-34-3-37-1.5-39 0-40 1.5-39 3-37 4-34 6-36 8-37 12-37 12-35 11-33 8-31 9-26 7-20 1.5-19 1.5-18 1.5-17 0-14Z"/>`),
];
export const GREEN = ["#0c6b3c", "#4b1f86", "#0f9fd3", "#4bb52a", "#b58ad4", "#f3ab10"];
GREEN.forEach((c, i) => PAT.forEach((p, j) => save(`gar${i * 6 + j}`, c, p.replaceAll("BODY", c), "x".replace("x", " "))));
save("gar36", "#f4f0e6", oct(38, 3, "#173f78") + oct(32, 1.4, "#173f78") + at(0, 0, one("#173f78"), .92));
// 百搭：六色花瓣
save("gar37", "#f4f0e6", oct(38, 2.4, "#c98d3a") + GREEN.map((c, i) => `<g transform="rotate(${60 * i})"><path d="M0-7C-10-13-11-24 0-33 11-24 10-13 0-7Z" fill="${c}"/></g>`).join("") + `<circle r="5" fill="#c98d3a"/>`);

/* ———— 工厂盘（直径 1，边缘上釉） ———— */
const scroll = c => line("M-9-37C-8-44 3-45 4-38 4-34-2-33-3-37M4-38C5-34 9-33 11-36", 2.3, c);
const plate = (id, rim, base, ink, mid) => save(id, rim, `<circle r="46.5" fill="${base}"/>` + ring(45.4, .9, ink) + rot(14, scroll(ink)) + ring(30.5, 1.1, ink) + mid, `<circle r="46.5" fill="#eee"/><circle r="30.5" fill="#d8d8d8"/>`);
const soft = c => rot(12, `<path d="M0-4C-4-12-4-20 0-27 4-20 4-12 0-4Z" fill="${c}"/>`);
plate("plt0", "#a65f24", "#f6f1e6", "#1c4a86", soft("#d5e0ea"));
plate("plt1", "#c08d1e", "#fdf3d6", "#9a4a16", soft("#f1dcae"));
plate("plt2", "#1d7f9c", "#fbf3e2", "#d0641c", rot(12, `<path d="M0-27 5-16 0-5-5-16Z" fill="#f3d9b4"/>`));
plate("plt3", "#8d8f99", "#f8f7f8", "#8b3a86", rot(8, `<path d="M0-4C-8-10-8-22 0-27 8-22 8-10 0-4Z" fill="#e7dcea"/>`));
// 双人对决的小工厂：日面、月面
save("plt4", "#c9982e", `<circle r="46" fill="#f4e6bf"/>` + rot(24, '<path d="M-2.4-34 0-44 2.4-34Z" fill="#cf9b2c"/>') + ring(32.5, 1.2, "#cf9b2c") + rot(12, '<path d="M0-6 3.4-18 0-29-3.4-18Z" fill="#ecd293"/>'), `<circle r="46" fill="#eee"/><circle r="32.5" fill="#d8d8d8"/>`);
save("plt5", "#16264f", `<circle r="46" fill="#27448c"/>` + ring(40, 1, "#9db4e6") + rot(12, '<path d="M0-41 1-37.5 4-36.5 1-35.5 0-32-1-35.5-4-36.5-1-37.5Z" fill="#dfe7fa"/>') + `<path d="M9-25A26 26 0 1 0 9 25 21 21 0 1 1 9-25Z" fill="#3c5fb2"/>`, `<circle r="46" fill="#eee"/><circle r="32" fill="#d8d8d8"/>`);

/* ———— 女王花园的地块：草地、喷泉、长椅、雕像、亭子 ———— */
const hx = (r, c, extra = "") => `<path d="${[0, 1, 2, 3, 4, 5].map(i => { const a = (60 * i - 90) * Math.PI / 180, R = r * 1.1547; return (i ? "L" : "M") + (Math.cos(a) * R).toFixed(2) + " " + (Math.sin(a) * R).toFixed(2); }).join("")}Z" fill="${c}" ${extra}/>`;
const cell = (g, art) => hx(47, "#f7ecd2") + hx(41.5, "#fffdf4") + hx(39.5, g) + art;
const sprig = '<path d="M0 12C-1 4 0-2 1-8M0 6C-5 5-8 1-9-4-4-4-1 0 0 6ZM0 3C5 2 8-2 9-7 4-7 1-3 0 3Z" fill="#8fc552" stroke="#8fc552" stroke-width="1.6" stroke-linecap="round"/>';
const blade = [[-20, -12, 1, -8], [14, -18, .8, 14], [-2, 8, 1.15, 4], [22, 14, .85, -12], [-23, 20, .8, 12]].map(([x, y, s, r]) => at(x, y, sprig, s, r)).join("");
save("gce0", "#e2cfa6", cell("#a9d66e", blade));
save("gce1", "#e2cfa6", cell("#4d9c70", `<g fill="none" stroke="#dff3f6" stroke-width="3" stroke-linecap="round"><path d="M0-14C-3-30-16-28-17-15M0-14C3-30 16-28 17-15M0-14V-29"/></g><path d="M-5-13H5L7 10H-7Z" fill="#eadfc8"/><path d="M-21-14H21C19-4 10-1 0-1S-19-4-21-14Z" fill="#f7efdd"/><ellipse cy="-14" rx="19" ry="4.5" fill="#6cc4de"/><path d="M-29 10H29C27 23 14 27 0 27S-27 23-29 10Z" fill="#f7efdd"/><ellipse cy="10" rx="27" ry="6.5" fill="#6cc4de"/>`));
save("gce2", "#e2cfa6", cell("#c9e3a4", `<g fill="none" stroke="#8c5a2e" stroke-width="4" stroke-linecap="round"><path d="M-22 7V23M22 7V23M-22 7V-15M22 7V-15"/></g><g fill="#c98d4c"><rect x="-28" y="4" width="56" height="7" rx="2"/><rect x="-26" y="-6" width="52" height="5.5" rx="2"/><rect x="-26" y="-14" width="52" height="5.5" rx="2"/></g><g fill="#5f9a3c"><circle cx="-24" cy="-25" r="6"/><circle cx="-15" cy="-28" r="7"/><circle cx="-5" cy="-26" r="6"/></g><g fill="#e2718a"><circle cx="-20" cy="-27" r="2.4"/><circle cx="-10" cy="-29" r="2.4"/></g>`));
save("gce3", "#e2cfa6", cell("#8cc08a", `<g fill="#fbf7ec"><path d="M-17 33H17V27H-17ZM-13 27H13V15H-13Z"/><path d="M-11 15C-9 8-8 2-9-3-10-9-7-13-2-14L-2-17C-6-20-6-29 0-29S6-20 2-17L2-14C7-13 10-9 9-3 8 2 9 8 11 15Z"/><path d="M-9-10C-16-6-17 1-11 5L-6 2C-9-1-9-4-6-6ZM9-10C16-6 17 1 11 5L6 2C9-1 9-4 6-6Z"/></g><g fill="none" stroke="#c9bd9f" stroke-width="1.8" stroke-linecap="round"><path d="M-4 13C-4 6-3 2-5-3M1 13C2 6 1 2 3-3M6 13C6 9 5 7 6 4M-9 20H9"/></g>`));
save("gce4", "#e2cfa6", cell("#4d9c70", `<path d="M-23-7C-20-22-8-24 0-32 8-24 20-22 23-7Z" fill="#dfe9ee"/><path d="M-9-7C-8-18-3-22 0-31 3-22 8-18 9-7Z" fill="#b9ccd6"/><circle cy="-33" r="2.6" fill="#e8c25a"/><g fill="#fbf6ea"><rect x="-22" y="-7" width="44" height="4"/><rect x="-20" y="-3" width="4.6" height="24"/><rect x="-7" y="-3" width="4" height="24"/><rect x="3" y="-3" width="4" height="24"/><rect x="15.4" y="-3" width="4.6" height="24"/><rect x="-26" y="21" width="52" height="5"/><rect x="-29" y="26" width="58" height="4"/></g>`));

/* ———— 桌面：深蓝釉面砖 ———— */
const az = (a, b) => rot(4, `<path d="M0-6C-9-17-9-28 0-40 9-28 9-17 0-6Z" fill="${a}"/>`) + rot(4, `<path d="M0-6C-5-14-5-20 0-26 5-20 5-14 0-6Z" fill="${b}"/>`, 45) + rot(4, `<path d="M-50-50H-30Q-32-32-50-30Z" fill="${a}"/><path d="M-26-50Q-26-26-50-26" fill="none" stroke="${b}" stroke-width="2.4"/>`) + ring(43.5, 2, b);
save("tab0", "#0d3157", az("#14436f", "#184b7a"), az("#d6d6d6", "#dedede"));
