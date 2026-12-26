// 演出：全部用版画的办法做（网点、楔形速度线、碎纸片、套色条带），不用发光和渐变。
// 只看“上一个局面”和“现在的局面”差在哪，不碰规则。所有图层都不接点击，不会挡操作。
import { icon } from "./ink.js";

const INK = "#141d38",
  PAPER = "#fdeecb",
  RED = "#c93413",
  GOLD = "#f7a90f";
const rnd = (a, b) => a + Math.random() * (b - a);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mid = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
};

/* 粒子画布：有东西才跑，跑完就停 */
let canvas, pen, bits = [], running = false, clock = 0;
function tick(now) {
  const dt = Math.min(40, now - clock) / 1000;
  clock = now;
  pen.clearRect(0, 0, innerWidth, innerHeight);
  bits = bits.filter((b) => (b.age += dt) < b.ttl);
  for (const b of bits) {
    if (b.age < 0) continue;
    const t = b.age / b.ttl;
    pen.save();
    pen.fillStyle = b.color;
    if (b.kind === "ring") {
      // 一圈网点往外扩，越扩越细
      const r = b.size * (1 - (1 - t) ** 3),
        n = b.n;
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < n; i++) {
          const a = ((i + k / 2) / n) * 6.283,
            q = b.dot * (1 - t) * (k ? 0.6 : 1),
            d = r - k * b.dot * 2.4;
          if (d <= 0) continue;
          pen.beginPath();
          pen.arc(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, q, 0, 6.283);
          pen.fill();
        }
    } else if (b.kind === "ray") {
      // 楔形线从中心射出，尾巴追上头
      const e = 1 - (1 - t) ** 3,
        head = b.from + b.size * e,
        tail = b.from + b.size * t * t;
      pen.translate(b.x, b.y);
      pen.rotate(b.r);
      pen.beginPath();
      pen.moveTo(tail, 0);
      pen.lineTo(head, -b.dot * (1 - t));
      pen.lineTo(head, b.dot * (1 - t));
      pen.fill();
    } else {
      b.vy += b.g * dt;
      b.vx *= 1 - b.drag * dt;
      b.vy *= 1 - b.drag * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;
      pen.translate(b.x, b.y);
      pen.rotate(b.r);
      if (b.kind === "chip") {
        pen.scale(1, Math.cos(b.age * b.vr * 1.3)); // 纸片翻面
        const s = b.size * (t > 0.75 ? (1 - t) * 4 : 1);
        pen.fillRect(-s / 2, -s * 0.35, s, s * 0.7);
      } else {
        pen.beginPath();
        pen.arc(0, 0, b.size * (b.kind === "puff" ? 0.5 + t : 1) * (1 - t), 0, 6.283);
        pen.fill();
      }
    }
    pen.restore();
  }
  if (bits.length) requestAnimationFrame(tick);
  else running = false;
}
function add(list) {
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.className = "fx-ink";
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);
    pen = canvas.getContext("2d");
  }
  const scale = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(innerWidth * scale) || canvas.height !== Math.round(innerHeight * scale)) {
    canvas.width = Math.round(innerWidth * scale);
    canvas.height = Math.round(innerHeight * scale);
  }
  pen.setTransform(scale, 0, 0, scale, 0, 0);
  for (const b of list)
    bits.push({ vx: 0, vy: 0, g: 0, drag: 0, r: 0, vr: 0, dot: 3, n: 22, from: 0, ttl: 0.6, color: PAPER, ...b, age: -(b.delay || 0) });
  if (bits.length > 420) bits.splice(0, bits.length - 420);
  if (!running) {
    running = true;
    clock = performance.now();
    requestAnimationFrame(tick);
  }
}
const chips = (x, y, colors, n, force = 260) =>
  add(
    Array.from({ length: n }, (_, i) => {
      const a = rnd(-2.9, -0.25),
        v = rnd(0.35, 1) * force;
      return { kind: "chip", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 760, drag: 1.2, r: rnd(0, 6), vr: rnd(-9, 9), size: rnd(6, 12), ttl: rnd(0.7, 1.25), color: colors[i % colors.length] };
    }),
  );
const puff = (x, y, w, color = PAPER, n = 9) =>
  add(
    Array.from({ length: n }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return { kind: "puff", x: x + side * w * rnd(0.1, 0.4), y, vx: side * rnd(20, 120), vy: rnd(-46, -4), drag: 3, size: rnd(3, 8), ttl: rnd(0.3, 0.55), color };
    }),
  );
const ring = (x, y, size, color, dot = 3.4) =>
  add([{ kind: "ring", x, y, size, dot, n: Math.round(14 + size / 7), color, ttl: 0.55 }]);
const rays = (x, y, size, colors, n = 14, from = 14) =>
  add(
    Array.from({ length: n }, (_, i) => ({ kind: "ray", x, y, r: (i / n) * 6.283 + rnd(-0.1, 0.1), size: size * rnd(0.65, 1.1), from, dot: rnd(3, 7), ttl: rnd(0.35, 0.55), color: colors[i % colors.length] })),
  );
function shake(el, power = 5, ms = 260) {
  el?.animate(
    [0, 1, -0.8, 0.55, -0.3, 0].map((k) => ({ translate: `${k * power}px ${-k * power * 0.7}px` })),
    { duration: ms, easing: "linear" },
  );
}
const pulse = (el, to = 1.28) =>
  el?.animate([{ scale: 1 }, { scale: to, offset: 0.3 }, { scale: 0.94, offset: 0.65 }, { scale: 1 }], { duration: 380, easing: "ease-out" });

/* 声音：短、干，像木版和车站 */
let speaker = () => null;
export const useAudio = (get) => (speaker = get);
function tone(freq, at, len, gain = 0.05, type = "triangle", slide = 1) {
  const c = speaker();
  if (!c) return;
  const t = c.currentTime + at,
    o = c.createOscillator(),
    v = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  v.gain.setValueAtTime(0.0001, t);
  v.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  v.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(v).connect(c.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}
function noise(at, len, freq, gain, q = 0.9) {
  const c = speaker();
  if (!c) return;
  const t = c.currentTime + at,
    src = c.createBufferSource(),
    buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate),
    ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length) ** 2;
  const f = c.createBiquadFilter(),
    v = c.createGain();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  v.gain.value = gain;
  src.buffer = buf;
  src.connect(f).connect(v).connect(c.destination);
  src.start(t);
}
const SCALE = [392, 440, 523, 587, 659, 784, 880, 1047, 1175, 1319];
const sfx = {
  land: (at) => (noise(at, 0.07, rnd(500, 1100), 0.5), tone(rnd(120, 170), at, 0.09, 0.09, "sine", 0.6)),
  stamp: () => (tone(150, 0, 0.13, 0.2, "sine", 0.45), noise(0, 0.05, 1700, 0.35)),
  plate: (at) => (tone(1480, at, 0.4, 0.028, "sine"), tone(2217, at, 0.28, 0.016, "sine")),
  prize: (n, at = 0) => (tone(SCALE[Math.min(n, 9)], at, 0.24, 0.07), tone(SCALE[Math.min(n, 9)] * 1.5, at + 0.055, 0.22, 0.04)),
  fox: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.075, 0.3, 0.06)),
  // 老式汽笛：两个音叠着
  whistle: () => [[740, 0], [932, 0], [740, 0.3], [932, 0.3]].forEach(([f, at], i) => tone(f, at, i < 2 ? 0.2 : 0.55, 0.03, "sawtooth", 0.985)),
  finish: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.5, 0.06)),
};

/* 掷骰：速度线扫过，骰子一颗颗砸下来扬尘 */
export function roll(felt) {
  const box = felt.getBoundingClientRect();
  add(
    Array.from({ length: 16 }, (_, i) => ({ kind: "ray", x: box.left - 30, y: box.top - 40, r: 0.12 + (i / 16) * 1.25 + rnd(-0.03, 0.03), from: 40, size: Math.hypot(box.width, box.height) * rnd(0.6, 1), dot: rnd(3, 9), ttl: rnd(0.32, 0.5), color: i % 4 ? PAPER : GOLD })),
  );
  noise(0, 0.28, 900, 0.16, 0.6);
  felt.querySelectorAll(".dice .die").forEach((el, i) => {
    const at = 270 + i * 55;
    setTimeout(() => {
      if (!el.isConnected) return;
      const p = mid(el);
      puff(p.x, p.y + p.h * 0.36, p.w);
      if (i % 3 === 0) shake(felt, 3.5, 160);
    }, at);
    sfx.land(at / 1000);
  });
}
/** 骰子飞到位：进车窗亮一圈，进银盘整个盘子晃 */
export function arrive(tray, slot) {
  if (tray)
    setTimeout(() => {
      if (!tray.isConnected) return;
      const p = mid(tray);
      tray.animate([{ rotate: "0deg" }, { rotate: "7deg" }, { rotate: "-5deg" }, { rotate: "2.5deg" }, { rotate: "0deg" }], { duration: 420 });
      ring(p.x, p.y, p.w * 0.72, PAPER, 3);
      sfx.plate(0);
    }, 400);
  if (slot)
    setTimeout(() => {
      if (!slot.isConnected) return;
      const p = mid(slot);
      pulse(slot, 1.2);
      ring(p.x, p.y, p.w * 0.95, GOLD, 2.6);
    }, 330);
}

/** 小牌子沿弧线飞过去，后面拖一串墨点 */
function fly(node, from, to, color, ms = 520) {
  return new Promise((done) => {
    node.classList.add("fx-token");
    document.body.append(node);
    const top = { x: (from.x + to.x) / 2 + (to.y - from.y) * 0.16, y: Math.min(from.y, to.y) - 40 - Math.abs(to.x - from.x) * 0.12 };
    const t0 = performance.now();
    let last = 0;
    (function step(now) {
      const t = Math.min(1, Math.max(0, now - t0) / ms),
        e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      const x = (1 - e) ** 2 * from.x + 2 * e * (1 - e) * top.x + e * e * to.x,
        y = (1 - e) ** 2 * from.y + 2 * e * (1 - e) * top.y + e * e * to.y;
      node.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${1 + Math.sin(t * 3.14) * 0.75}) rotate(${Math.sin(t * 3.14) * -14}deg)`;
      if (now - last > 26) {
        last = now;
        add([{ kind: "dot", x: x + rnd(-4, 4), y: y + rnd(-4, 4), vy: 20, size: rnd(3, 6), ttl: 0.42, color: Math.random() < 0.3 ? PAPER : color }]);
      }
      if (t < 1) requestAnimationFrame(step);
      else {
        node.remove();
        done();
      }
    })(t0);
  });
}
function count(el, from, to, ms = 520) {
  const node = el?.firstChild;
  if (!node || node.nodeType !== 3) return;
  const t0 = performance.now();
  node.nodeValue = from;
  (function step(now) {
    const t = Math.min(1, Math.max(0, now - t0) / ms);
    node.nodeValue = Math.round(from + (to - from) * (1 - (1 - t) ** 3));
    if (t < 1 && el.isConnected) requestAnimationFrame(step);
  })(t0);
}
function strip(cls, html, ms) {
  document.querySelectorAll("." + cls).forEach((el) => el.remove());
  const el = document.createElement("div");
  el.className = "fx " + cls;
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = html;
  document.body.append(el);
  setTimeout(() => el.remove(), ms);
  return el;
}
/** 连锁招牌：越长越大，第三下起带放射线 */
function chain(n) {
  // 立在掷骰区里：这时没有骰子可选，不挡刚落笔的格和得分
  const felt = document.querySelector(".felt");
  if (!felt) return;
  const box = felt.getBoundingClientRect(),
    x = box.left + box.width * (box.width > box.height ? 0.31 : 0.5),
    y = box.top + box.height * 0.5;
  const el = strip("combo", `<b>连锁</b><strong>${n}</strong>`, 1050);
  el.style.left = x + "px";
  el.style.top = y + "px";
  el.style.setProperty("--grow", Math.min(1.7, 0.85 + n * 0.14));
  rays(x, y, 90 + n * 26, n > 2 ? [RED, GOLD, INK] : [INK, RED], 10 + n * 3, 40);
  if (n > 2) shake(document.querySelector(".table"), Math.min(9, 2 + n * 1.4), 300);
}
/** 狐狸特写：斜条横切全屏 */
function foxCut(n) {
  strip("cutin", `<div class="cut-edge"><div class="cut-art"></div></div><p>狐狸上车${n > 1 ? "<b>×" + n + "</b>" : ""}</p>`, 1350);
  sfx.fox();
  add(
    Array.from({ length: 18 }, (_, i) => ({ kind: "ray", x: innerWidth + 40, y: innerHeight * rnd(0.3, 0.62), r: 3.14 + rnd(-0.1, 0.02), from: 0, size: innerWidth * rnd(0.6, 1.2), dot: rnd(2, 6), ttl: rnd(0.4, 0.7), delay: rnd(0, 0.3), color: i % 3 ? PAPER : RED })),
  );
}
/** 换轮：整列火车开过去，带轮数 */
export function depart(text) {
  const el = strip("depart", `<p>${text}</p><div class="train-run">${icon("car", "car")}${icon("car", "car")}${icon("loco", "engine")}</div><i class="rails"></i>`, 1750);
  sfx.whistle();
  const engine = el.querySelector(".engine");
  let left = 15;
  const smoke = setInterval(() => {
    if (!left-- || !engine.isConnected) return clearInterval(smoke);
    const r = engine.getBoundingClientRect();
    if (r.left > innerWidth) return clearInterval(smoke);
    add([{ kind: "puff", x: r.left + r.width * 0.75, y: r.top + 2, vx: -70, vy: rnd(-50, -20), drag: 1.4, size: rnd(12, 20), ttl: rnd(0.6, 0.9), color: "#fff8e4" }]);
  }, 70);
}
/** 换人：上一位这一笔拿了多少分也写在牌子上 */
export function turn(text, delta, foxes) {
  const got = [delta && `${delta > 0 ? "+" : "−"}${Math.abs(delta)} 分`, foxes > 0 && "狐狸 +" + foxes].filter(Boolean).join("，");
  const el = strip("turn", `<p>${got ? `<small>上一位 ${got}</small>` : ""}<span></span></p>`, 1150);
  el.querySelector("span").textContent = text;
}

/** 一次落笔的全部演出。gains 是这一笔带出来的奖励，lines 是刚补齐的行列。 */
export async function mark({ cells, color, delta, before, after, gains, lines, combo }) {
  if (!cells.length) return;
  const at = mid(cells[0]);
  sfx.stamp();
  cells.forEach((el, i) => {
    const p = mid(el);
    setTimeout(() => chips(p.x, p.y, [color, color, PAPER, INK], Math.max(5, Math.round((delta > 9 ? 26 : 13) / cells.length)), delta > 9 ? 380 : 260), i * 60);
  });
  ring(at.x, at.y, 46 + Math.min(60, Math.abs(delta) * 3), INK);
  shake(cells[0].closest("section"), 3, 180);
  const total = document.querySelector(".score strong");
  if (delta) {
    if (total?.firstChild) total.firstChild.nodeValue = before;
    const tag = document.createElement("i");
    tag.className = "gain" + (delta < 0 ? " loss" : "");
    tag.textContent = (delta > 0 ? "+" : "−") + Math.abs(delta);
    tag.style.fontSize = Math.min(92, 46 + Math.abs(delta) * 1.6) + "px";
    document.body.append(tag);
    const w = tag.offsetWidth / 2,
      x = Math.max(w + 8, Math.min(innerWidth - w - 8, at.x)),
      y = Math.max(70, at.y - 34),
      end = total ? mid(total) : { x, y: 0 };
    const pose = (x, y, s, r) => `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${r}deg) scale(${s})`;
    tag.animate(
      [
        { transform: pose(x, y + 24, 0.3, -20), opacity: 0 },
        { transform: pose(x, y, 1.25, -8), opacity: 1, offset: 0.16 },
        { transform: pose(x, y, 1, -8), offset: 0.26 },
        { transform: pose(x, y - 4, 1, -7), offset: 0.6, easing: "cubic-bezier(.6,0,.9,.5)" },
        { transform: pose(end.x, end.y, 0.4, 4), opacity: 1 },
      ],
      { duration: 1000, fill: "forwards" },
    ).onfinish = () => {
      tag.remove();
      if (!total?.isConnected) return;
      count(total, before, after, Math.min(700, 200 + Math.abs(delta) * 25));
      pulse(total);
      ring(end.x, end.y, 52, GOLD, 3);
    };
  }
  // 补齐的行列：一格接一格亮过去
  for (const line of lines)
    line.forEach((el, i) =>
      el.animate(
        [{ scale: 1 }, { scale: 1.14, background: "#ffd23f", offset: 0.4 }, { scale: 1 }],
        { duration: 360, delay: 90 + i * 60, easing: "ease-out" },
      ),
    );
  if (combo > 1) setTimeout(() => chain(combo), 160);
  const foxes = gains.filter((g) => g.fox).length;
  if (foxes) setTimeout(() => foxCut(foxes), 420);
  await wait(lines.length ? 430 : 260);
  gains.forEach((g, i) =>
    setTimeout(async () => {
      if (!g.from?.isConnected || !g.to?.isConnected) return;
      const node = document.createElement("div");
      node.innerHTML = g.html;
      sfx.prize(combo + i);
      const token = node.firstChild;
      if (!token) return;
      const to = mid(g.to);
      to.y = Math.max(60, Math.min(innerHeight - 40, to.y));
      await fly(token, mid(g.from), to, g.color);
      if (!g.to.isConnected) return;
      pulse(g.to, g.area ? 1.035 : 1.45);
      ring(to.x, to.y, g.area ? 110 : 40, g.area ? PAPER : GOLD);
      if (g.area) rays(to.x, to.y, 120, [PAPER, g.color, INK], 12, 20);
    }, i * 170),
  );
}

/** 终点站：从最后一名往上亮，五区逐块翻出来，总分滚上去，最后给赢家盖章 */
export function finale(article, solo) {
  const rows = [...article.querySelectorAll(".result")].reverse();
  const step = rows.length > 2 ? 620 : 800;
  sfx.whistle();
  rows.forEach((row, i) => {
    const start = 450 + i * step,
      best = solo || row.classList.contains("won");
    row.animate([{ opacity: 0, transform: "translateY(26px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: start - 120, fill: "backwards", easing: "ease-out" });
    [...row.querySelectorAll(".values span")].forEach((el, k) => {
      el.animate([{ transform: "rotateX(90deg)" }, { transform: "rotateX(-14deg)", offset: 0.7 }, { transform: "none" }], { duration: 280, delay: start + k * 85, fill: "backwards", easing: "ease-out" });
      sfx.prize(k, (start + k * 85) / 1000);
    });
    const total = row.querySelector(".totalLine strong"),
      value = parseInt(total.textContent, 10);
    total.firstChild.nodeValue = "0";
    setTimeout(() => {
      if (!total.isConnected) return;
      count(total, 0, value, 520);
      if (!best) return;
      setTimeout(() => {
        if (!total.isConnected) return;
        const p = mid(total);
        pulse(total, 1.5);
        shake(article, 7, 320);
        rays(p.x, p.y, 210, [RED, GOLD, INK], 24, 50);
        chips(p.x, p.y, [RED, GOLD, "#1450b4", "#0f7a5c", "#7a4596"], 60, 560);
        for (const k of [0, 1])
          chips(innerWidth * (k ? 0.92 : 0.08), innerHeight * 0.7, [GOLD, RED, "#1450b4", "#0f7a5c", PAPER], 34, 900);
        sfx.finish();
      }, 520);
    }, start + 330);
  });
}
