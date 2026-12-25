import { calm } from "./parts.tsx";
/** 空气里的东西：平时飘几片叶子，下雪以后变成雪；放下牌时溅起一把叶子。整桌只用一张画布。 */
interface Bit { x: number; y: number; vx: number; vy: number; a: number; va: number; r: number; c: string; life: number; age: number; snow?: boolean }
let add: ((b: Bit) => void) | null = null;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export function burst(x: number, y: number, colors: string[], n: number, power = 1) { if (!add) return; for (let i = 0; i < n; i++) { const a = rnd(-Math.PI, 0), v = rnd(60, 190) * power; add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: rnd(0, 6), va: rnd(-7, 7), r: rnd(3, 6.5), c: colors[i % colors.length], life: rnd(.7, 1.4), age: 0 }); } }
export function startAir(canvas: HTMLCanvasElement, winter: () => number) {
  if (calm()) return () => {}; const g = canvas.getContext("2d")!; let w = 0, h = 0, raf = 0, last = 0, bits: Bit[] = [], next = 0; add = b => { if (bits.length < 260) bits.push(b); };
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * d; canvas.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); }; size(); const watch = new ResizeObserver(size); watch.observe(canvas);
  const colors = [["#e6c85a", "#b9cc68", "#8fb45c"], ["#e8963a", "#d0682a", "#dccb52"]];
  const step = (t: number) => {
    raf = requestAnimationFrame(step); if (document.hidden) { last = t; return; } const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; next -= dt; const cold = winter();
    if (next <= 0) { if (cold) { bits.push({ x: rnd(-20, w + 20), y: -8, vx: rnd(-10, 14), vy: rnd(26, 58), a: 0, va: 0, r: rnd(1.2, 3.2), c: "#fff", life: 30, age: 0, snow: true }); next = cold >= 2 ? .06 : .16; } else { bits.push({ x: rnd(0, w), y: -10, vx: rnd(8, 26), vy: rnd(18, 34), a: rnd(0, 6), va: rnd(-1.5, 1.5), r: rnd(3.5, 6), c: colors[Math.random() < .5 ? 0 : 1][Math.floor(rnd(0, 3))], life: 30, age: 0 }); next = rnd(1.4, 3); } if (bits.length > 260) bits.shift(); }
    g.clearRect(0, 0, w, h);
    bits = bits.filter(b => { b.age += dt; if (b.age > b.life || b.y > h + 12 || b.x > w + 40) return false; const slow = b.life < 5; if (slow) { b.vy += 230 * dt; b.vx *= 1 - 1.6 * dt; b.vy *= 1 - 1.2 * dt; } b.x += (b.vx + Math.sin(b.age * 1.7 + b.r * 9) * (b.snow ? 9 : 14)) * dt; b.y += b.vy * dt; b.a += b.va * dt; g.globalAlpha = slow ? Math.min(1, (b.life - b.age) * 3) : b.snow ? .9 : .8; g.fillStyle = b.c; g.beginPath(); if (b.snow) g.arc(b.x, b.y, b.r, 0, 6.3); else { const c = Math.cos(b.a), s = Math.sin(b.a), l = b.r * 1.5, q = b.r * .7 * (.45 + .55 * Math.abs(Math.cos(b.a * 1.7))); g.moveTo(b.x - c * l, b.y - s * l); g.quadraticCurveTo(b.x - s * q, b.y + c * q, b.x + c * l, b.y + s * l); g.quadraticCurveTo(b.x + s * q, b.y - c * q, b.x - c * l, b.y - s * l); } g.fill(); return true; }); g.globalAlpha = 1;
  };
  raf = requestAnimationFrame(step); return () => { cancelAnimationFrame(raf); watch.disconnect(); add = null; };
}
