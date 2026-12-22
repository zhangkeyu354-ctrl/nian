/**
 * 买单的粒子特效：火、酒、蒸汽、金币、纸屑、彩带都画在一张画布上，没有粒子时画布隐藏、不占用动画帧。
 * 坐标一律用屏幕坐标（getBoundingClientRect 的那种）。手机开了「减少动态效果」时全部不画。
 */
export interface Box { left: number; top: number; width: number; height: number }
type Kind = "fire" | "smoke" | "dot" | "drop" | "paper" | "coin" | "spark" | "ring" | "glow";
interface P { k: Kind; x: number; y: number; vx: number; vy: number; g: number; drag: number; t: number; life: number; size: number; grow: number; rot: number; vr: number; color: string; a: number; sway: number; once?: boolean }
const MAX = 460;
let cv: HTMLCanvasElement | null = null, cx: CanvasRenderingContext2D | null = null;
let ps: P[] = [], raf = 0, last = 0, ox = 0, oy = 0, dpr = 1;
interface Path { t: number; dur: number; step: (k: number, f: number) => void; end?: () => void }
let paths: Path[] = [];
export const quiet = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const R = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

const sprites = new Map<string, HTMLCanvasElement>();
/** 柔边光斑先画成小图，之后只贴图，手机上才跑得动 */
function blob(color: string) {
  let s = sprites.get(color);
  if (!s) {
    s = document.createElement("canvas");
    s.width = s.height = 64;
    const c = s.getContext("2d")!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${color},1)`); g.addColorStop(0.35, `rgba(${color},.55)`); g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    sprites.set(color, s);
  }
  return s;
}
export function mountFx(el: HTMLCanvasElement | null) {
  cv = el; cx = el?.getContext("2d") ?? null;
  ps = []; paths = [];
  cancelAnimationFrame(raf); raf = 0;
}
/** 换画面时把还没放完的收掉，别飘到下一个画面上 */
export function clearFx() { ps = []; paths = []; }
function wake() {
  if (!cv || !cx || raf || document.hidden) return;
  cv.style.visibility = "visible";
  dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const r = cv.getBoundingClientRect(), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
  ox = r.left; oy = r.top;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
function add(p: Partial<P> & Pick<P, "k" | "x" | "y">) {
  if (!cv || quiet()) return;
  if (ps.length >= MAX) ps.shift();
  ps.push({ vx: 0, vy: 0, g: 0, drag: 0, t: 0, life: 0.6, size: 4, grow: 0, rot: 0, vr: 0, color: "255,255,255", a: 1, sway: 0, ...p });
  wake();
}
/** k 从 0 走到 1；f 是这一帧等于多少个 1/60 秒，喷多少粒子按它算，快屏慢屏一样多 */
function run(ms: number, step: (k: number, f: number) => void, end?: () => void, delay = 0) {
  if (!cv || quiet() || document.hidden) { end?.(); return; }
  paths.push({ t: -delay / 1000, dur: ms / 1000, step, end });
  wake();
}
function frame(now: number) {
  // raf 要留到这一帧画完再改：画的途中 add 会调 wake，提前清零就会叠出好几个循环
  const c = cx, el = cv;
  if (!c || !el) { raf = 0; return; }
  const dt = Math.min(0.08, Math.max(0, (now - last) / 1000));
  last = Math.max(last, now);
  for (const p of [...paths]) {
    p.t += dt;
    if (p.t < 0) continue;
    p.step(Math.min(1, p.t / p.dur), dt * 60);
    if (p.t >= p.dur) { paths.splice(paths.indexOf(p), 1); p.end?.(); }
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, el.width, el.height);
  let n = 0;
  for (const p of ps) {
    // 沿路径飞的金币每帧重新摆一枚，画完就丢
    if (p.once) { draw(c, p); continue; }
    p.t += dt;
    if (p.t >= p.life) continue;
    ps[n++] = p;
    if (p.t < 0) continue;
    const f = Math.exp(-p.drag * dt);
    p.vx *= f; p.vy = p.vy * f + p.g * dt;
    p.x += (p.vx + (p.sway ? Math.sin(p.t * 5 + p.rot) * p.sway : 0)) * dt; p.y += p.vy * dt;
    p.size = Math.max(0, p.size + p.grow * dt); p.rot += p.vr * dt;
    draw(c, p);
  }
  ps.length = n;
  c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
  if (ps.length || paths.length) raf = requestAnimationFrame(frame);
  else { raf = 0; el.style.visibility = "hidden"; }
}
function draw(c: CanvasRenderingContext2D, p: P) {
  const k = p.t / p.life, x = p.x - ox, y = p.y - oy;
  const fade = Math.min(1, p.t / 0.05) * (k < 0.55 ? 1 : 1 - ((k - 0.55) / 0.45) ** 2);
  c.globalAlpha = p.a * fade;
  c.globalCompositeOperation = p.k === "fire" || p.k === "glow" || p.k === "spark" ? "lighter" : "source-over";
  if (p.k === "fire") {
    const tint = k < 0.22 ? "255,214,120" : k < 0.5 ? "255,140,38" : k < 0.78 ? "226,66,18" : "120,26,12", s = p.size * (1 - k * 0.62);
    c.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
    c.drawImage(blob(tint), -s, -s * 1.5, s * 2, s * 3);
    return;
  }
  if (p.k === "smoke" || p.k === "glow") {
    c.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
    c.drawImage(blob(p.color), -p.size, -p.size, p.size * 2, p.size * 2);
    return;
  }
  const ang = p.k === "drop" ? Math.atan2(p.vy, p.vx) : p.rot, cos = Math.cos(ang) * dpr, sin = Math.sin(ang) * dpr;
  c.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr);
  c.fillStyle = `rgb(${p.color})`;
  if (p.k === "paper") {
    // 纸片翻面：压扁再展开，背面暗一点
    const flip = Math.cos(p.t * 9 + p.sway);
    if (flip < 0) c.globalAlpha *= 0.72;
    c.fillRect(-p.size / 2, -p.size * 0.32 * flip, p.size, p.size * 0.64 * flip);
  } else if (p.k === "drop") {
    const len = p.size * (1 + Math.min(1.6, Math.hypot(p.vx, p.vy) / 260));
    c.beginPath(); c.ellipse(0, 0, len, p.size * 0.72, 0, 0, 7); c.fill();
  } else if (p.k === "spark") {
    const s = p.size * (1 - k * 0.7), q = s * 0.16;
    c.beginPath(); c.moveTo(s, 0); c.quadraticCurveTo(q, q, 0, s); c.quadraticCurveTo(-q, q, -s, 0); c.quadraticCurveTo(-q, -q, 0, -s); c.quadraticCurveTo(q, -q, s, 0); c.fill();
  } else if (p.k === "ring") {
    c.lineWidth = Math.max(0.5, 5 * (1 - k)); c.strokeStyle = `rgb(${p.color})`;
    c.beginPath(); c.ellipse(0, 0, p.size, p.size * (p.sway || 1), 0, 0, 7); c.stroke();
  } else if (p.k === "coin") coin(c, p.size, p.t * 11 + p.rot);
  else { c.beginPath(); c.arc(0, 0, p.size, 0, 7); c.fill(); }
}
function coin(c: CanvasRenderingContext2D, r: number, spin: number) {
  const w = Math.max(0.12, Math.abs(Math.cos(spin)));
  c.fillStyle = "#8a5410"; c.beginPath(); c.ellipse(0, r * 0.13, r * w + 1, r + 1, 0, 0, 7); c.fill();
  c.fillStyle = "#f7b52c"; c.beginPath(); c.ellipse(0, 0, r * w, r, 0, 0, 7); c.fill();
  c.fillStyle = "#ffdf7c"; c.beginPath(); c.ellipse(-r * 0.08 * w, -r * 0.08, r * w * 0.72, r * 0.72, 0, 0, 7); c.fill();
  if (w > 0.45) { c.fillStyle = "#b06f12"; c.save(); c.scale(w, 1); c.font = `900 ${r * 1.15}px LC-Num,serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("€", 0, r * 0.06); c.restore(); }
}
const mid = (b: Box) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });

/** 盘子落桌：贴着牌底往两边扑开一圈灰，溅几点菜的颜色 */
export function land(b: Box, color: string) {
  const y = b.top + b.height - 3;
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1;
    add({ k: "smoke", x: b.left + b.width * (0.5 + s * R(0.2, 0.5)), y: y + R(-4, 3), vx: s * R(30, 110), vy: R(-26, -4), drag: 4.5, life: R(0.3, 0.55), size: R(6, 11), grow: 22, color: "255,232,210", a: 0.3 });
  }
  for (let i = 0; i < 8; i++) add({ k: "dot", x: b.left + R(0.15, 0.85) * b.width, y, vx: R(-120, 120), vy: R(-190, -70), g: 720, life: R(0.35, 0.6), size: R(1.2, 2.6), color });
}
/** 火从牌底烧上来，带火星，最后冒一阵烟 */
export function fire(b: Box, ms = 950) {
  let debt = 0;
  run(ms, (k, f) => {
    debt += (k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35) * 3.4 * f;
    const h = Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5);
    for (; debt >= 1; debt--) {
      const u = Math.random(), edge = 1 - Math.abs(u - 0.5) * 1.3;
      add({ k: "fire", x: b.left + u * b.width, y: b.top + b.height - 6 - R(0, b.height * 0.32) * h, vx: R(-14, 14), vy: -R(70, 175) * (0.55 + edge * 0.6), sway: 16, rot: R(0, 6), life: R(0.34, 0.66), size: R(11, 21) * (b.width / 80) * (0.6 + edge * 0.5), a: 0.62 });
    }
    if (Math.random() < 0.55 * f) add({ k: "glow", x: b.left + R(0, 1) * b.width, y: b.top + b.height * R(0.4, 0.95), vx: R(-46, 46), vy: R(-230, -110), sway: 40, rot: R(0, 6), life: R(0.6, 1.1), size: R(1.6, 3.4), color: "255,170,60" });
    if (k > 0.35 && Math.random() < 0.3 * f) add({ k: "smoke", x: b.left + R(0.2, 0.8) * b.width, y: b.top + b.height * R(0.1, 0.5), vx: R(-10, 10), vy: R(-70, -36), life: R(0.8, 1.3), size: R(9, 15), grow: 20, color: "38,28,26", a: 0.34 });
  });
}
/** 红酒落桌溅起来 */
export function splash(b: Box) {
  const x = b.left + b.width / 2, y = b.top + b.height * 0.62;
  for (let i = 0; i < 26; i++) { const a = R(-Math.PI * 0.94, -Math.PI * 0.06), v = R(110, 330); add({ k: "drop", x: x + R(-9, 9), y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 900, drag: 0.6, life: R(0.4, 0.75), size: R(1.6, 4.2), color: pick(["150,18,48", "186,30,62", "112,10,38"]) }); }
  add({ k: "ring", x, y: b.top + b.height * 0.8, size: 8, grow: 150, life: 0.4, sway: 0.32, color: "196,44,78", a: 0.7 });
}
/** 咖啡热气 */
export function steam(b: Box, ms = 900) {
  run(ms, (_, f) => { if (Math.random() < 0.34 * f) add({ k: "smoke", x: b.left + b.width * R(0.32, 0.68), y: b.top + b.height * 0.42, vy: R(-58, -34), sway: 20, rot: R(0, 6), life: R(0.8, 1.2), size: R(6, 10), grow: 12, color: "255,246,232", a: 0.3 }); });
}
/** 金光炸开：升级、盖好的章、轮到你 */
export function sparkle(b: Box, n = 22) {
  const { x, y } = mid(b);
  add({ k: "glow", x, y, size: b.width * 0.35, grow: b.width * 1.6, life: 0.42, color: "255,196,84", a: 0.7 });
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + R(-0.2, 0.2), v = R(90, 270); add({ k: "spark", x: x + Math.cos(a) * b.width * 0.25, y: y + Math.sin(a) * b.height * 0.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 3, g: 60, vr: R(-3, 3), rot: R(0, 1.6), life: R(0.5, 1), size: R(4, 11), color: pick(["255,220,120", "255,190,70", "255,244,200"]) }); }
}
const PARTY = ["255,201,77", "233,84,72", "121,171,72", "92,116,224", "244,140,170", "255,246,224"] as const;
export function confetti(b: Box, n = 34, power = 1) {
  const { x, y } = mid(b);
  for (let i = 0; i < n; i++) { const a = R(-Math.PI * 0.95, -Math.PI * 0.05), v = R(130, 400) * power; add({ k: "paper", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 420, drag: 1.7, rot: R(0, 6), vr: R(-8, 8), sway: R(0, 6), life: R(0.9, 1.7), size: R(5, 10), color: pick(PARTY) }); }
}
/** 获胜：两侧喷彩带，再从顶上慢慢飘落 */
export function celebrate(big: boolean) {
  const w = innerWidth, h = innerHeight;
  const side = (x: number, dir: number) => { for (let i = 0; i < (big ? 46 : 20); i++) { const a = -R(0.9, 1.35), v = R(420, 900) * Math.min(1, h / 800); add({ k: "paper", x, y: h * 0.72, vx: Math.cos(a) * v * dir, vy: Math.sin(a) * v, g: 520, drag: 1.25, rot: R(0, 6), vr: R(-9, 9), sway: R(0, 6), life: R(1.6, 2.7), size: R(6, 12), color: pick(PARTY) }); } };
  side(-6, 1); side(w + 6, -1);
  if (big) run(2200, (_, f) => { if (Math.random() < 0.5 * f) add({ k: "paper", x: R(0, w), y: -10, vy: R(60, 130), sway: R(20, 46), rot: R(0, 6), vr: R(-5, 5), life: R(2.2, 3.4), size: R(6, 11), color: pick(PARTY) }); }, undefined, 350);
}
/** 金币一枚接一枚沿弧线飞过去，每到一枚叫一次 onHit */
export function coins(from: Box, to: Box, n: number, onHit?: (last: boolean) => void) {
  const a = mid(from), b = mid(to);
  for (let i = 0; i < n; i++) {
    const sx = a.x + R(-0.3, 0.3) * from.width, sy = a.y + R(-0.2, 0.2) * from.height, ex = b.x + R(-14, 14), ey = b.y + R(-8, 8);
    const mx = (sx + ex) / 2 + R(-50, 50), my = Math.min(sy, ey) - R(50, 110), spin = R(0, 3), r = R(8, 10.5);
    run(R(430, 540), (k, f) => {
      const e = k * k * (3 - 2 * k), u = 1 - e;
      ps.push({ k: "coin", x: u * u * sx + 2 * u * e * mx + e * e * ex, y: u * u * sy + 2 * u * e * my + e * e * ey, vx: 0, vy: 0, g: 0, drag: 0, t: 0.05, life: 1, once: true, size: r * (1.15 - e * 0.25), grow: 0, rot: spin + k * 9, vr: 0, color: "", a: 1, sway: 0 });
      if (Math.random() < 0.35 * f) add({ k: "glow", x: u * u * sx + 2 * u * e * mx + e * e * ex, y: u * u * sy + 2 * u * e * my + e * e * ey, life: 0.3, size: 4, grow: -8, color: "255,204,96", a: 0.6 });
    }, () => { for (let j = 0; j < 5; j++) add({ k: "spark", x: ex, y: ey, vx: R(-110, 110), vy: R(-130, 20), drag: 3, life: R(0.25, 0.45), size: R(3, 7), color: "255,222,130" }); onHit?.(i === n - 1); }, i * 75);
  }
}
/** 换方向：一道光沿着玩家那一排扫过去 */
export function comet(b: Box, dir: number) {
  const y = b.top + b.height * 0.42;
  run(620, (k) => {
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, x = dir > 0 ? b.left + e * b.width : b.left + (1 - e) * b.width;
    add({ k: "glow", x, y, life: 0.34, size: 26, grow: -52, color: "255,196,84", a: 0.75 });
    for (let i = 0; i < 2; i++) add({ k: "spark", x, y: y + R(-15, 15), vx: -dir * R(20, 110), vy: R(-24, 24), drag: 2, life: R(0.3, 0.6), size: R(3, 8), color: "255,226,150" });
  });
}
/** 扬一小团灰：关厕所门、盖章、钱包抖空 */
export function puff(b: Box, n = 12, color = "255,236,214") {
  const { x, y } = mid(b);
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; add({ k: "smoke", x: x + Math.cos(a) * b.width * 0.4, y: y + Math.sin(a) * b.height * 0.36, vx: Math.cos(a) * R(40, 100), vy: Math.sin(a) * R(24, 70), drag: 4, life: R(0.35, 0.6), size: R(5, 10), grow: 20, color, a: 0.34 }); }
}
/** 撕账单：纸屑从裂缝里掉出来 */
export function shreds(b: Box) {
  run(420, (k) => { for (let i = 0; i < 2; i++) add({ k: "paper", x: b.left + b.width / 2 + R(-5, 5), y: b.top + k * b.height, vx: R(-90, 90), vy: R(-60, 30), g: 380, drag: 1.4, rot: R(0, 6), vr: R(-7, 7), sway: R(0, 6), life: R(0.6, 1.1), size: R(3, 7), color: "250,242,224" }); });
}
/** 钱包抖空：最后几枚硬币掉出来 */
export function spill(b: Box) {
  const { x } = mid(b), y = b.top + b.height * 0.8;
  for (let i = 0; i < 4; i++) add({ k: "coin", x: x + R(-18, 18), y, vx: R(-70, 70), vy: R(-90, -20), g: 760, t: -0.35 - i * 0.13, life: R(0.9, 1.2), size: R(6, 8), rot: R(0, 3) });
  puff(b, 10);
}
