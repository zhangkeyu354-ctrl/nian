/** 卡斯卡迪亚的画布演出：落地溅起的水花、雪屑、草屑，动物的脚印和掠过的鹰影。
 *  一张盖住牌桌的画布，只有东西在动时才跑帧；坐标都是屏幕坐标，只管画面，不碰规则。 */
import type { Beast, Land } from "./ca-art.tsx";

type Kind = "drop" | "flake" | "blade" | "dust" | "ring" | "glow" | "paw" | "hoof" | "wing" | "spark";
type P = { k: Kind; x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; t: number; life: number; g: number; drag: number };
const MAX = 320;
let canvas: HTMLCanvasElement | null = null, pen: CanvasRenderingContext2D | null = null;
let parts: P[] = [], raf = 0, last = 0;
const still = () => document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function mountFx(el: HTMLCanvasElement | null) {
  cancelAnimationFrame(raf); raf = 0; parts = [];
  canvas = el; pen = el?.getContext("2d") ?? null;
}
export function clearFx() { parts = []; }

function add(p: Partial<P> & { k: Kind; x: number; y: number; s: number; c: string; life: number }, delay = 0) {
  if (!pen || still() || parts.length >= MAX) return;
  parts.push({ vx: 0, vy: 0, r: 0, vr: 0, g: 0, drag: 0, ...p, t: -delay });
  if (raf || !canvas) return;
  const d = Math.min(2, devicePixelRatio || 1), box = canvas.getBoundingClientRect();
  const w = Math.round(box.width * d), h = Math.round(box.height * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  pen.setTransform(d, 0, 0, d, -box.left * d, -box.top * d);
  last = performance.now(); raf = requestAnimationFrame(frame);
}
function spray(k: Kind, x: number, y: number, n: number, colors: string[], o: { rim?: number; speed?: number; up?: number; size?: number; life?: number; g?: number; drag?: number; delay?: number } = {}) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, 6.283), v = (o.speed ?? 120) * rnd(.35, 1), rim = o.rim ?? 0;
    add({ k, x: x + Math.cos(a) * rim * rnd(.75, 1.05), y: y + Math.sin(a) * rim * rnd(.7, 1), vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8 - (o.up ?? 0) * rnd(.5, 1),
      r: rnd(0, 6.28), vr: rnd(-7, 7), s: (o.size ?? 4) * rnd(.6, 1.35), c: colors[i % colors.length], life: (o.life ?? 700) * rnd(.7, 1.25), g: o.g ?? 0, drag: o.drag ?? 2.4 }, o.delay ?? 0);
  }
}

/** 地块落地：先一圈尘土，再按地形各溅各的 */
export function fxLand(x: number, y: number, size: number, kinds: readonly Land[]) {
  const rim = size * .46, k = Math.max(.7, Math.min(1.7, size / 80));
  add({ k: "glow", x, y, s: size * 1.15, c: "255,231,170", life: 520 });
  spray("dust", x, y, 16, ["#d9cba5", "#c4b48c", "#efe4c4"], { rim, speed: 95 * k, size: 7 * k, life: 620 });
  for (const land of new Set(kinds)) {
    if (land === "river" || land === "wetland") {
      add({ k: "ring", x, y, s: size * .62, c: "#d6f3f6", life: 760 }); add({ k: "ring", x, y, s: size * .84, c: "#a8dfe6", life: 900 }, 130);
      spray("drop", x, y, land === "river" ? 20 : 10, ["#bfeaf2", "#7cc6d8", "#f2fdff"], { rim: rim * .7, speed: 135 * k, up: 170 * k, size: 4.4 * k, g: 620, life: 640, drag: 1 });
    }
    if (land === "mountain") spray("flake", x, y, 20, ["#ffffff", "#e3eef6", "#c9d9e6"], { rim: rim * .8, speed: 85 * k, up: 95 * k, size: 4 * k, g: 95, life: 1150 });
    if (land === "forest") spray("blade", x, y, 18, ["#3f7350", "#6b9a5c", "#2c5a41"], { rim: rim * .8, speed: 110 * k, up: 125 * k, size: 7 * k, g: 230, life: 950 });
    if (land === "prairie" || land === "wetland") spray("blade", x, y, land === "prairie" ? 20 : 10, land === "prairie" ? ["#f0c85a", "#d99f35", "#ffe7a0"] : ["#b9ce67", "#8eab4b"], { rim: rim * .8, speed: 120 * k, up: 115 * k, size: 7 * k, g: 190, life: 1000 });
  }
}
/** 动物入住：每种动物有自己的动静 */
export function fxAnimal(x: number, y: number, size: number, animal: Beast, from?: { x: number; y: number }) {
  add({ k: "glow", x, y, s: size * 1.5, c: "255,222,140", life: 700 });
  add({ k: "ring", x, y, s: size * .85, c: "#fff0bd", life: 620 });
  if (animal === "salmon") {
    for (let i = 0; i < 3; i++) add({ k: "ring", x, y, s: size * (.8 + i * .34), c: "#cdeff5", life: 820 }, 90 * i);
    spray("drop", x, y, 24, ["#c9eff6", "#8dd0df", "#ffd3dd"], { rim: size * .3, speed: 150, up: 210, size: 4.6, g: 640, life: 720, drag: .9 });
  } else if (animal === "hawk") {
    add({ k: "wing", x: x - size * 4.2, y: y - size * 2.6, vx: size * 5.6, vy: size * 3.45, s: size * 1.25, c: "#17231c", life: 1500 });
    spray("blade", x, y, 9, ["#e9e2d0", "#b9a27c", "#8a6b48"], { rim: size * .3, speed: 70, up: 60, size: 8, g: 60, life: 1300 });
  } else {
    // 一串脚印从旁边走进来
    const a = from ? Math.atan2(y - from.y, x - from.x) : rnd(-.6, .6), n = 6, step = size * .34;
    for (let i = 0; i < n; i++) {
      const back = (n - i) * step + size * .3, side = (i % 2 ? 1 : -1) * size * .13;
      add({ k: animal === "elk" ? "hoof" : "paw", x: x - Math.cos(a) * back - Math.sin(a) * side, y: y - Math.sin(a) * back + Math.cos(a) * side, r: a + Math.PI / 2,
        s: size * (animal === "bear" ? .17 : .12), c: "#fff3d0", life: 1250 }, i * 75);
    }
  }
}
export function fxSparkle(x: number, y: number, n = 14, colors = ["#ffe9a8", "#fff8dc", "#c9e39a"]) {
  spray("spark", x, y, n, colors, { speed: 110, up: 40, size: 5, life: 760, g: 40 });
}
export function fxLeaves(w: number, top: number, n = 70) {
  const c = ["#e7b04a", "#d6803a", "#8fae58", "#f1d98b", "#b9552f"];
  for (let i = 0; i < n; i++) add({ k: "blade", x: rnd(0, w), y: top - rnd(10, 60), vx: rnd(-45, 45), vy: rnd(50, 120), r: rnd(0, 6), vr: rnd(-4, 4), s: rnd(8, 14), c: c[i % c.length], life: rnd(2800, 4600), g: 26, drag: .25 }, rnd(0, 1500));
}

function draw(g: CanvasRenderingContext2D, p: P, f: number) {
  g.globalAlpha = f > .6 ? (1 - f) / .4 : 1; g.fillStyle = g.strokeStyle = p.c;
  if (p.k === "glow") {
    const s = p.s * (.6 + .5 * f), q = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, s);
    q.addColorStop(0, `rgba(${p.c},${.55 * (1 - f)})`); q.addColorStop(1, `rgba(${p.c},0)`);
    g.globalAlpha = 1; g.globalCompositeOperation = "lighter"; g.fillStyle = q; g.beginPath(); g.arc(p.x, p.y, s, 0, 6.29); g.fill(); g.globalCompositeOperation = "source-over"; return;
  }
  if (p.k === "ring") {
    const e = 1 - (1 - f) ** 3; g.globalAlpha = .85 * (1 - f); g.lineWidth = 3.6 * (1 - f) + .5;
    g.beginPath(); g.ellipse(p.x, p.y, p.s * (.4 + e * .62), p.s * (.36 + e * .56), 0, 0, 6.29); g.stroke(); return;
  }
  g.save(); g.translate(p.x, p.y);
  if (p.k === "dust") { g.globalAlpha = .5 * (1 - f); g.beginPath(); g.arc(0, 0, p.s * (.6 + f * 1.1), 0, 6.29); g.fill(); }
  else if (p.k === "drop") { g.rotate(Math.atan2(p.vy, p.vx)); g.beginPath(); g.ellipse(0, 0, p.s * (.6 + Math.min(.8, Math.hypot(p.vx, p.vy) / 420)), p.s * .45, 0, 0, 6.29); g.fill(); }
  else if (p.k === "flake") { g.rotate(p.r); g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 1.047; g.moveTo(-Math.cos(a) * p.s, -Math.sin(a) * p.s); g.lineTo(Math.cos(a) * p.s, Math.sin(a) * p.s); } g.stroke(); }
  else if (p.k === "blade") { g.rotate(p.r); g.scale(1, .35 + .65 * Math.abs(Math.cos(p.t / 150 + p.s))); g.beginPath(); g.moveTo(-p.s, 0); g.quadraticCurveTo(0, -p.s * .55, p.s, 0); g.quadraticCurveTo(0, p.s * .35, -p.s, 0); g.fill(); }
  else if (p.k === "spark") { g.rotate(p.r); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * .7854, r = i % 2 ? p.s * .3 : p.s; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); }
  else if (p.k === "paw" || p.k === "hoof") {
    g.globalAlpha = .92 * Math.min(1, f * 9) * (f > .5 ? (1 - f) / .5 : 1); g.shadowColor = "#26170c"; g.shadowBlur = 4; g.rotate(p.r);
    g.beginPath();
    if (p.k === "hoof") { g.ellipse(-p.s * .42, 0, p.s * .34, p.s, .16, 0, 6.29); g.ellipse(p.s * .42, 0, p.s * .34, p.s, -.16, 0, 6.29); }
    else { g.ellipse(0, p.s * .35, p.s * .72, p.s * .58, 0, 0, 6.29); g.fill(); g.beginPath(); for (const [x, y] of [[-.78, -.32], [-.3, -.8], [.3, -.8], [.78, -.32]]) { g.moveTo(x * p.s, y * p.s); g.ellipse(x * p.s, y * p.s, p.s * .24, p.s * .32, 0, 0, 6.29); } }
    g.fill();
  } else if (p.k === "wing") {
    // 鹰影贴着地面滑过去，翅膀轻轻扇一下
    const flap = .86 + .14 * Math.cos(p.t / 170); g.globalAlpha = .34 * Math.min(1, f * 5, (1 - f) * 5); g.rotate(Math.atan2(p.vy, p.vx) + Math.PI / 2); g.scale(p.s / 40, p.s / 40);
    g.beginPath(); g.moveTo(0, -22); g.quadraticCurveTo(6, -14, 8, -8); g.quadraticCurveTo(34 * flap, -16, 58 * flap, 4); g.quadraticCurveTo(38 * flap, 2, 9, 11); g.lineTo(7, 20); g.lineTo(13, 33); g.lineTo(0, 30); g.lineTo(-13, 33); g.lineTo(-7, 20); g.lineTo(-9, 11);
    g.quadraticCurveTo(-38 * flap, 2, -58 * flap, 4); g.quadraticCurveTo(-34 * flap, -16, -8, -8); g.quadraticCurveTo(-6, -14, 0, -22); g.fill();
  }
  g.restore();
}
function frame(now: number) {
  const g = pen; raf = 0; if (!g || !canvas) return;
  const ms = Math.min(40, now - last), dt = ms / 1000; last = now;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.restore();
  parts = parts.filter(p => (p.t += ms) < p.life);
  for (const p of parts) {
    if (p.t < 0) continue;
    const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    draw(g, p, p.t / p.life);
  }
  g.globalAlpha = 1;
  if (parts.length) raf = requestAnimationFrame(frame);
}
