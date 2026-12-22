// 第二批 21 款小游戏的单机试玩实现。返回分数，越大越好；和别人直接交手的几款会把对手的分数写进 c.out。
import { pt, rect, view } from "./turn.ts";
import type { MiniId } from "../src/index.ts";
export interface Ctx { /** 对手的名字和编号 */ foes: { p: number; name: string }[]; pt: number; prize: string; out: Record<number, number> }
type Fn = (a: HTMLElement, c: Ctx) => Promise<number>;
const R = Math.random, ri = (a: number, b: number) => a + Math.floor(R() * (b - a + 1)), wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const g = () => (R() + R() + R()) / 3, shuffle = <X>(l: X[]) => l.map((x) => [R(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]), clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const W = 640, H = 600;
/** 画布小游戏的外壳：每帧调用 f，返回 true 就结束。 */
function stage(a: HTMLElement, f: (x: CanvasRenderingContext2D, dt: number, t: number) => boolean | void, on: { move?: (x: number, y: number) => void; down?: (x: number, y: number) => void; up?: (x: number, y: number) => void } = {}) {
  return new Promise<void>((ok) => {
    a.style.height = `${Math.min(view.h * (view.small ? 0.72 : 0.6), a.clientWidth * H / W)}px`; a.innerHTML = `<canvas width="${W}" height="${H}" style="height:100%;aspect-ratio:${W}/${H}"></canvas>`; const c = a.firstElementChild as HTMLCanvasElement, x = c.getContext("2d")!; let last = performance.now(); const t0 = last;
    const at = (e: PointerEvent) => { const r = rect(c), q = pt(e); return [(q.x - r.left) / r.width * W, (q.y - r.top) / r.height * H] as const; };
    a.onpointermove = (e) => on.move?.(...at(e)); a.onpointerdown = (e) => { e.preventDefault(); a.setPointerCapture?.(e.pointerId); on.move?.(...at(e)); on.down?.(...at(e)); }; a.onpointerup = (e) => on.up?.(...at(e));
    const loop = (t: number) => { if (!a.isConnected) return; const dt = Math.min(40, t - last); last = t; x.clearRect(0, 0, W, H); if (f(x, dt, t - t0)) { a.onpointermove = a.onpointerdown = a.onpointerup = null; ok(); } else requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  });
}
const disc = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number, c: string) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
const word = (x: CanvasRenderingContext2D, t: string, cx: number, cy: number, size = 34, c = "#fff") => { x.fillStyle = c; x.font = `700 ${size}px "PingFang SC","Microsoft YaHei",sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(t, cx, cy); };
/** 一组按钮，点了哪个返回它的序号。 */
const ask = (a: HTMLElement, top: string, l: string[], cols = 2, size = 18) => new Promise<number>((ok) => { a.innerHTML = `<div style="width:100%">${top ? `<div style="padding:10px 12px 0">${top}</div>` : ""}<div class="grid" style="grid-template-columns:repeat(${cols},1fr)">${l.map((x, i) => `<button data-i="${i}" style="font-size:${size}px">${x}</button>`).join("")}</div></div>`; a.onclick = (e) => { const i = (e.target as HTMLElement).closest<HTMLElement>("[data-i]")?.dataset.i; if (i !== undefined) { a.onclick = null; ok(+i); } }; });
const big = (t: string, s = "") => `<div style="padding:10px"><div class="tick" style="font-size:40px">${t}</div><div style="font-size:17px;opacity:.85">${s}</div></div>`;
const say = async (a: HTMLElement, t: string, s = "", ms = 1100) => { a.innerHTML = big(t, s); await wait(ms); };

const coins: Fn = async (a) => {
  let px = 320, n = 0, next = 0, hurt = 0; const l: { x: number; y: number; v: number; bomb: boolean }[] = [];
  await stage(a, (x, dt, t) => {
    if (t > next) { next = t + Math.max(210, 460 - t / 60); l.push({ x: ri(40, 600), y: -20, v: 0.22 + t / 60000 + R() * 0.1, bomb: R() < 0.24 }); }
    for (const o of [...l]) { o.y += o.v * dt; if (o.y > 520 && o.y < 565 && Math.abs(o.x - px) < 62) { if (o.bomb) { n = Math.max(0, n - 4); hurt = t + 260; } else n++; l.splice(l.indexOf(o), 1); } else if (o.y > 640) l.splice(l.indexOf(o), 1); }
    for (const o of l) { disc(x, o.x, o.y, 20, o.bomb ? "#111a16" : "#f0b429"); if (o.bomb) { x.fillStyle = "#ef4a38"; x.fillRect(o.x - 3, o.y - 32, 6, 14); } else word(x, "元", o.x, o.y + 1, 20, "#7a4e00"); }
    x.fillStyle = t < hurt ? "#ef4a38" : "#d8a368"; x.beginPath(); x.moveTo(px - 62, 530); x.lineTo(px + 62, 530); x.lineTo(px + 44, 580); x.lineTo(px - 44, 580); x.fill(); word(x, `${n}`, px, 556, 28, "#3a2410"); word(x, `${Math.ceil((14000 - t) / 1000)} 秒`, 590, 30, 24); return t > 14000;
  }, { move: (x) => (px = clamp(x, 50, 590)) }); return n;
};
const mole: Fn = (a) => new Promise((ok) => {
  let n = 0; a.innerHTML = `<div class="grid" style="grid-template-columns:repeat(3,1fr)">${Array.from({ length: 9 }, (_, i) => `<button data-i="${i}" style="min-height:80px;border-radius:44px;background:#3a2c1f"></button>`).join("")}</div>`; const bs = [...a.querySelectorAll<HTMLButtonElement>("button")], up: (null | { bad: boolean })[] = Array(9).fill(null);
  const paint = (i: number, hit = false) => { const m = up[i]; bs[i].innerHTML = m ? `<svg viewBox="0 0 60 50" width="62" height="52" style="pointer-events:none"><ellipse cx="30" cy="32" rx="19" ry="18" fill="#b07a45"/><circle cx="23" cy="29" r="2.6" fill="#221"/><circle cx="37" cy="29" r="2.6" fill="#221"/><ellipse cx="30" cy="36" rx="5" ry="3.4" fill="#5a3218"/>${m.bad ? '<path d="M12 20a18 15 0 0 1 36 0z" fill="#e23b2c"/>' : ""}</svg>` : hit ? '<span style="pointer-events:none">啪</span>' : ""; };
  const t0 = performance.now(); let run = true; const spawn = () => { if (!run) return; const e = up.map((m, i) => (m ? -1 : i)).filter((i) => i >= 0), i = e[ri(0, e.length - 1)], m = { bad: R() < 0.27 }; if (i !== undefined) { up[i] = m; paint(i); setTimeout(() => { if (up[i] === m) { up[i] = null; paint(i); } }, 950 - Math.min(350, (performance.now() - t0) / 40)); } setTimeout(spawn, 520 - Math.min(230, (performance.now() - t0) / 60)); }; spawn();
  a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined || !up[+i]) return; n += up[+i]!.bad ? -3 : 1; up[+i] = null; paint(+i, true); setTimeout(() => !up[+i] && paint(+i), 160); }; setTimeout(() => { run = false; a.onpointerdown = null; ok(Math.max(0, n)); }, 14000);
});
const balloon: Fn = async (a) => {
  let sum = 0; for (let k = 0; k < 3; k++) {
    const lim = 5 + Math.floor((R() + R()) * 8); let n = 0; const paint = () => { a.innerHTML = `<div style="width:100%"><div style="height:200px;display:flex;align-items:center;justify-content:center"><div style="width:${50 + n * 9}px;height:${58 + n * 10}px;border-radius:50%;background:${["#ef4a38", "#4aa3f0", "#5bc47a"][k]};display:grid;place-items:center;font-weight:700">${n}</div></div><div class="row" style="padding:0 14px"><button data-i="1" class="go" style="font-size:18px">打气</button><button data-i="2" class="alt" style="font-size:18px">收下 ${n} 分</button></div><div style="font-size:14px;margin-top:6px;opacity:.8">第 ${k + 1} 个，已收 ${sum} 分</div></div>`; };
    paint(); const got = await new Promise<number>((ok) => { a.onclick = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === "2") ok(n); if (i === "1") { if (++n >= lim) ok(-1); else paint(); } }; }); a.onclick = null; if (got < 0) await say(a, "砰！", "爆了，这个不算分", 900); else sum += got;
  } return sum;
};
const dodge: Fn = async (a) => {
  let px = 320, end = 0, next = 0; const l: { x: number; y: number; v: number; r: number; d: number }[] = [];
  await stage(a, (x, dt, t) => {
    if (t > next) { next = t + Math.max(95, 420 - t / 45); l.push({ x: R() < 0.3 ? px : ri(20, 620), y: -30, v: 0.24 + t / 45000 + R() * 0.12, r: ri(14, 27), d: (R() - 0.5) * 0.12 }); }
    for (const o of [...l]) { o.y += o.v * dt; o.x += o.d * dt; if (Math.hypot(o.x - px, o.y - 540) < o.r + 16) end = t; if (o.y > 640) l.splice(l.indexOf(o), 1); disc(x, o.x, o.y, o.r, "#a9b5ac"); disc(x, o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.25, "#d5ddd6"); }
    disc(x, px, 522, 14, "#f4c9a0"); x.fillStyle = "#ef4a38"; x.fillRect(px - 13, 536, 26, 32); word(x, `${(t / 1000).toFixed(1)}`, 320, 34, 30); return end > 0 || t > 30000 && !!(end = t);
  }, { move: (x) => (px = clamp(x, 16, 624)) }); return Math.round(end / 100) / 10;
};
const pairs: Fn = (a) => new Promise((ok) => {
  const w = shuffle([..."伞猫桥灯船鼓", ..."伞猫桥灯船鼓"]); const c = ["#e0523a", "#3c86c8", "#4a9d57", "#cf7a2a", "#7b4cc2", "#2f8f86"]; a.innerHTML = `<div class="grid" style="grid-template-columns:repeat(4,1fr)">${w.map((_, i) => `<button data-i="${i}" style="min-height:78px;font-size:28px"></button>`).join("")}</div>`; const bs = [...a.querySelectorAll<HTMLButtonElement>("button")]; let open: number[] = [], done = 0, lock = false; const s = performance.now();
  const face = (i: number, on: boolean) => { bs[i].textContent = on ? w[i] : ""; bs[i].style.background = on ? c["伞猫桥灯船鼓".indexOf(w[i])] : ""; };
  a.onpointerdown = async (e) => { const k = (e.target as HTMLElement).dataset.i; if (k === undefined || lock) return; const i = +k; if (open.includes(i) || bs[i].dataset.ok) return; face(i, true); open.push(i); if (open.length < 2) return; const [p, q] = open; open = []; if (w[p] === w[q]) { bs[p].dataset.ok = bs[q].dataset.ok = "1"; if (++done === 6) { a.onpointerdown = null; const t = performance.now() - s; await wait(300); ok(-t); } } else { lock = true; await wait(620); face(p, false); face(q, false); lock = false; } };
});
const needle: Fn = async (a) => {
  let sum = 0; for (let k = 0; k < 3; k++) { let hit = false, pos = 0; const sp = 0.0021 + k * 0.0009, ph = R() * 6; await stage(a, (x, _dt, t) => { if (!hit) pos = Math.sin(ph + t * sp); x.fillStyle = "#3b4d44"; x.fillRect(50, 270, 540, 60); x.fillStyle = "#c98a10"; x.fillRect(240, 270, 160, 60); x.fillStyle = "#5bc47a"; x.fillRect(298, 270, 44, 60); x.fillStyle = "#fff"; x.fillRect(320 + pos * 262 - 4, 250, 8, 100); word(x, `第 ${k + 1} 次`, 320, 180, 34); return hit; }, { down: () => (hit = true) }); const s = Math.round(100 * Math.max(0, 1 - Math.abs(pos) * 1.4)); sum += s; await say(a, `${s} 分`, "", 650); } return sum;
};
const gun: Fn = async (a) => {
  let n = 0; for (let k = 0; k < 14; k++) { const bad = R() < 0.55, x = ri(8, 68), y = ri(8, 45), life = 950 - k * 28; const hat = ri(0, 2); a.innerHTML = `<button data-i="1" style="position:absolute;left:${x}%;top:${y}%;width:92px;height:110px;padding:0;background:none"><svg viewBox="0 0 60 72" width="92" height="110" style="pointer-events:none"><path d="M10 72q0-26 20-26t20 26z" fill="${["#4a7fb5", "#8a5fb0", "#c2703a"][hat]}"/><circle cx="30" cy="28" r="17" fill="#f0c49a"/>${bad ? '<path d="M13 22h34v12H13z" fill="#1c1c1c"/><circle cx="23" cy="28" r="3" fill="#fff"/><circle cx="37" cy="28" r="3" fill="#fff"/>' : '<circle cx="24" cy="27" r="2.2" fill="#221"/><circle cx="36" cy="27" r="2.2" fill="#221"/><path d="M24 36q6 5 12 0" stroke="#7a3b22" stroke-width="2" fill="none"/>'}</svg></button><div style="position:absolute;right:12px;top:8px;font-size:18px">${n} 分</div>`; const shot = await new Promise<boolean>((ok) => { const t = setTimeout(() => ok(false), life); a.onpointerdown = (e) => { if ((e.target as HTMLElement).dataset.i) { clearTimeout(t); ok(true); } }; }); a.onpointerdown = null; if (shot) n += bad ? 2 : -3; a.innerHTML = shot ? `<div class="tick" style="color:${bad ? "#5bc47a" : "#ff7a68"}">${bad ? "+2" : "-3"}</div>` : ""; await wait(ri(200, 480)); } return Math.max(0, n);
};
const shade: Fn = (a) => new Promise((ok) => {
  let n = 0, diff = 22, over = false; const t0 = performance.now(); const round = () => { const h = ri(0, 359), s = 1, k = ri(0, 24), c = 5; void s; a.innerHTML = `<div class="grid" style="grid-template-columns:repeat(${c},1fr)">${Array.from({ length: 25 }, (_, i) => `<button data-i="${i}" style="min-height:48px;background:hsl(${h} 58% ${i === k ? 50 + diff : 50}%)"></button>`).join("")}</div>`; a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined || over) return; if (+i === k) { n++; diff = Math.max(3, diff * 0.86); } else n = Math.max(0, n - 1); round(); }; }; round(); setTimeout(() => { over = true; a.onpointerdown = null; ok(n); }, 18000); void t0;
});
const wire: Fn = async (a) => {
  const cs: [string, string][] = [["红", "#ef4a38"], ["黄", "#f2c230"], ["蓝", "#4aa3f0"], ["绿", "#5bc47a"], ["白", "#f5f5f5"]]; for (let n = 0; n < 20; n++) {
    const l = shuffle(cs).slice(0, 4), k = ri(0, 3), rule = n < 3 ? 0 : ri(0, 2), tip = rule === 0 ? `剪${l[k][0]}色` : rule === 1 ? `剪第 ${k + 1} 根` : `别剪${shuffle(l.filter((_, i) => i !== k)).map((x) => x[0]).join("、")}`; const ms = Math.max(1300, 4200 - n * 230);
    const good = await new Promise<boolean>((ok) => { const t = setTimeout(() => ok(false), ms); a.innerHTML = `<div style="width:100%;padding:12px"><div style="font-size:24px;font-weight:700">${tip}</div><div style="height:8px;background:#3b4d44;margin:8px 0;border-radius:4px;overflow:hidden"><i style="display:block;height:8px;background:#f0b429;animation:shrink ${ms}ms linear forwards"></i></div>${l.map((x, i) => `<button data-i="${i}" style="display:block;width:100%;background:none;min-height:46px;padding:0"><i style="display:block;height:13px;border-radius:7px;background:${x[1]};pointer-events:none"></i></button>`).join("")}</div>`; a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i !== undefined) { clearTimeout(t); ok(+i === k); } }; }); a.onpointerdown = null; if (!good) { await say(a, "轰！", `拆了 ${n} 个`, 800); return n; }
  } return 20;
};
const gone: Fn = async (a) => {
  const all = [..."伞猫桥灯船鼓钟鞋鱼花车书"]; let n = 0; for (let k = 0; k < 4; k++) { const l = shuffle(all).slice(0, 6 + k), lost = l[ri(0, l.length - 1)], cell = (x: string) => `<button style="font-size:26px;pointer-events:none;min-height:60px">${x}</button>`; const grid = (m: string[]) => `<div class="grid" style="grid-template-columns:repeat(${m.length > 6 ? 5 : 3},1fr)">${m.map(cell).join("")}</div>`; a.innerHTML = grid(l); await wait(2400 + k * 250); a.innerHTML = ""; await wait(350); a.innerHTML = grid(shuffle(l.filter((x) => x !== lost))); await wait(1900); const o = shuffle([lost, ...shuffle([...l.filter((x) => x !== lost)]).slice(0, 3)]); const s = performance.now(), i = await ask(a, "少了哪一样？", o, 4, 26); if (o[i] === lost) n += 10 - Math.min(4, (performance.now() - s) / 1000); else await say(a, "不对", `少的是${lost}`, 900); } return Math.round(n * 10) / 10;
};
const code: Fn = async (a) => {
  for (let len = 4; len < 11; len++) { const c = Array.from({ length: len }, () => ri(0, 9)).join(""); a.innerHTML = `<div class="tick" style="letter-spacing:6px;font-size:44px">${c}</div>`; await wait(900 + len * 260); let got = ""; const good = await new Promise<boolean>((ok) => { a.innerHTML = `<div style="width:100%"><div class="tick" data-o style="font-size:34px;height:52px;padding-top:6px">·</div><div class="grid" style="grid-template-columns:repeat(5,1fr);padding-top:4px">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((x) => `<button data-i="${x}" style="min-height:62px">${x}</button>`).join("")}</div></div>`; a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined) return; got += i; a.querySelector("[data-o]")!.textContent = got; if (c[got.length - 1] !== i) ok(false); else if (got.length === len) ok(true); }; }); a.onpointerdown = null; if (!good) { await say(a, "错了", c, 900); return len - 1; } } return 10;
};
const betray: Fn = (a, c) => ask(a, `${c.foes[0].name}也在选，谁都看不到对方`, ["合作", "背叛"]).then((i) => 1 - i);
const minor: Fn = (a) => { const [x, y] = shuffle([["火锅", "烧烤"], ["猫", "狗"], ["咸豆花", "甜豆花"], ["山里", "海边"], ["早起", "熬夜"]])[0]; return ask(a, "选人少的那边才赢", [x, y], 2, 24); };
const pass: Fn = async (a, c) => {
  const seats = [{ p: 0, name: "你" }, ...c.foes], held: Record<number, number> = {}; seats.forEach((q) => (held[q.p] = 0)); let i = ri(0, seats.length - 1), left = 9000 + R() * 11000, hold = 700 + R() * 1700, mine = 0, out = -1; const passOn = () => { let k = i; while (k === i) k = ri(0, seats.length - 1); i = k; hold = 500 + R() * 1900; mine = 0; };
  await stage(a, (x, dt, t) => {
    const q = seats[i]; held[q.p] += dt; left -= dt; mine += dt; if (q.p && (hold -= dt) < 0) passOn(); if (left < 0) { out = seats[i].p; return true; } seats.forEach((s, k) => { const an = k / seats.length * Math.PI * 2 + Math.PI / 2, cx = 320 + Math.cos(an) * 205, cy = 270 + Math.sin(an) * 185; disc(x, cx, cy, 44, k === i ? "#f0b429" : "#3b4d44"); word(x, s.name, cx, cy - 6, 22, k === i ? "#2a1a00" : "#fff"); word(x, `${Math.round(held[s.p] / 100)}`, cx, cy + 20, 20, k === i ? "#2a1a00" : "#c9d6cd"); });
    const b = 1 + Math.sin(t / 90) * 0.08; disc(x, 320, 270, 52 * b, "#101713"); word(x, i ? "" : "点一下", 320, 262, 24); word(x, i ? "" : "传出去", 320, 288, 24);
  }, { down: () => { if (!seats[i].p && mine > 250) passOn(); } }); await say(a, "砰！", `在${out ? seats.find((s) => s.p === out)!.name : "你"}手里炸了`, 1100); held[out] = 0; for (const f of c.foes) c.out[f.p] = Math.round(held[f.p] / 100); return Math.round(held[0] / 100);
};
const kick: Fn = async (a, c) => {
  const f = c.foes[0], D = ["左", "中", "右"]; let me = 0, he = 0; for (let k = 0; k < 6; k++) { const mine = k % 2 === 0; const i = await ask(a, `<b>${me} 比 ${he}</b><br>${mine ? `你射门，${f.name}扑救` : `${f.name}射门，你来扑`}`, D, 3, 24), j = ri(0, 2); if (mine) { if (i !== j) me++; } else if (i !== j) he++; await say(a, mine ? (i !== j ? "进了！" : "被扑出") : i !== j ? "丢球" : "扑到了！", mine ? `${f.name}扑了${D[j]}边` : `他踢了${D[j]}边`, 1000); } c.out[f.p] = he; return me;
};
const rps: Fn = async (a, c) => {
  const f = c.foes[0], N = ["石头", "剪刀", "布"]; let me = 0, he = 0; for (let k = 0; k < 9 && me < 2 && he < 2; k++) { const real = ri(0, 2), lie = R() < 0.45 ? ri(0, 2) : real; const t = await ask(a, `<b>${me} 比 ${he}</b><br>先放句话：我要出……`, [...N, "不说"], 4), foil = t < 3 && R() < 0.45 ? (t + 2) % 3 : real; const i = await ask(a, `${f.name}说：“我出${N[lie]}。”<br>你真的出什么？`, N, 3, 22), d = (foil - i + 3) % 3; if (d === 1) me++; else if (d === 2) he++; await say(a, d === 1 ? "赢" : d ? "输" : "平", `你出${N[i]}，他出${N[foil]}`, 1100); } c.out[f.p] = he; return me;
};
const sealed: Fn = (a, c) => new Promise((ok) => { let v = 0; const paint = () => { a.innerHTML = `<div style="width:100%;padding:12px"><div style="font-size:18px">抢：<b>${c.prize}</b></div><div class="tick">${v}</div><div style="font-size:14px;opacity:.8">你有 ${c.pt} 点券，没抢到不花钱</div><div class="row"><button data-i="-5">-5</button><button data-i="5">+5</button><button data-i="20">+20</button><button data-i="0" class="go">出价</button></div></div>`; a.querySelectorAll<HTMLElement>(".row button").forEach((b) => (b.style.color = b.className ? "#fff" : "#26312b")); }; paint(); a.onclick = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined) return; if (i === "0") { a.onclick = null; ok(v); } else { v = clamp(v + +i, 0, c.pt); paint(); } }; });
const chest: Fn = async (a) => {
  const l = shuffle([-1, -1, -1, 1, 2, 2, 3, 3, 4, 5, 6, 8]); const seen: Record<number, boolean> = {}; let n = 0; for (;;) { const i = await new Promise<number>((ok) => { a.innerHTML = `<div style="width:100%"><div class="grid" style="grid-template-columns:repeat(4,1fr)">${l.map((v, i) => `<button data-i="${i}" style="${seen[i] ? "background:#f0b429;color:#4a2c00" : "background:#8a5a2a"}">${seen[i] ? v : ""}</button>`).join("")}</div><div class="row" style="padding:0 12px"><button class="go" data-i="99" style="font-size:18px">收手，拿 ${n}</button></div></div>`; a.onclick = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i !== undefined && !seen[+i]) { a.onclick = null; ok(+i); } }; }); if (i === 99) return n; if (l[i] < 0) { await say(a, "砰！", "箱子里是炸弹，全没了", 1100); return 0; } seen[i] = true; n += l[i]; if (Object.keys(seen).length === 9) return n; }
};
const liar: Fn = async (a, c) => {
  const seats = [{ p: 0, name: "你" }, ...c.foes], dice: Record<number, number> = {}; seats.forEach((s) => (dice[s.p] = 3)); let at = ri(0, seats.length - 1);
  for (let r = 0; r < 3; r++) {
    const hand: Record<number, number[]> = {}; seats.forEach((s) => (hand[s.p] = Array.from({ length: dice[s.p] }, () => ri(1, 6)).sort())); const total = seats.reduce((x, s) => x + dice[s.p], 0), have = (f: number, l = seats.flatMap((s) => hand[s.p])) => l.filter((x) => x === f).length; while (!dice[seats[at].p]) at = (at + 1) % seats.length; let n = 0, f = 0, by = -1, talk = "";
    for (;;) {
      const s = seats[at], ok = (cn: number, cf: number) => cn <= total && (cn > n || (cn === n && cf > f)); let call = false;
      if (s.p === 0) {
        const head = `<div style="font-size:15px">第 ${r + 1} 轮，全场 ${total} 颗。你的骰子：<b style="font-size:22px">${hand[0].join(" ")}</b></div><div style="font-size:18px;margin-top:4px">${n ? `${talk}<br>轮到你：加码，或者开他` : "你先报，全场至少有几个几"}</div>`; const opt: [number, number][] = []; for (let k = Math.max(1, n); k <= Math.min(total, Math.max(1, n) + 2); k++) for (let q = 1; q <= 6; q++) if (ok(k, q)) opt.push([k, q]); const o = opt.sort((x, y) => have(y[1], hand[0]) - have(x[1], hand[0]) || x[0] - y[0]).slice(0, n ? 7 : 8).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        const i = await ask(a, head, [...o.map((x) => `${x[0]} 个 ${x[1]}`), ...(n ? ["开！"] : [])], 4, 16); if (i === o.length) call = true; else [n, f] = o[i];
      } else {
        await wait(150); const need = n - have(f, hand[s.p]), rest = total - dice[s.p], exp = rest / 6; if (n && (n >= total || need > exp + 0.7 + R() * 1.1)) call = true;
        else { const best = [1, 2, 3, 4, 5, 6].sort((x, y) => have(y, hand[s.p]) - have(x, hand[s.p]) + (R() - 0.5) * 0.8)[0], cand: [number, number][] = [[Math.max(n, 1), best], [n + 1, best], [n + 1, 1]]; const t = cand.find((x) => ok(...x)); if (!t) call = true; else [n, f] = t; }
      }
      if (call) { const real = have(f), lose = real >= n ? s.p : by; const nm = (p: number) => seats.find((x) => x.p === p)!.name; dice[lose]--; await say(a, `有 ${real} 个 ${f}`, `${nm(s.p)}开了${nm(by)}的“${n} 个 ${f}”，${nm(lose)}掉一颗`, 2200); at = seats.findIndex((x) => x.p === lose); break; }
      by = s.p; talk = `${s.name}报：${n} 个 ${f}`; if (s.p) { a.innerHTML = big(`${n} 个 ${f}`, `${s.name}报的`); await wait(850); } do at = (at + 1) % seats.length; while (!dice[seats[at].p]);
    }
  }
  for (const s of c.foes) c.out[s.p] = dice[s.p] + have0(s.p); return dice[0] + 0.05;
};
/** 骰子剩一样多时用来分先后的小数。 */
const have0 = (p: number) => p / 100;
const curl: Fn = async (a) => {
  const st: { x: number; y: number; vx: number; vy: number }[] = []; let best = 999; const T = [320, 130] as const;
  for (let k = 0; k < 3; k++) {
    const me = { x: 320, y: 530, vx: 0, vy: 0 }; st.push(me); let d0: [number, number] | null = null, go = false, aim: [number, number] = [320, 530], still = 0;
    await stage(a, (x, dt) => {
      for (const [r, c] of [[110, "#3c86c8"], [72, "#f5f5f5"], [36, "#ef4a38"], [10, "#f5f5f5"]] as const) disc(x, T[0], T[1], r, c); if (d0 && !go) { x.strokeStyle = "#f0b429"; x.lineWidth = 6; x.beginPath(); x.moveTo(me.x, me.y); x.lineTo(me.x + (d0[0] - aim[0]), me.y + (d0[1] - aim[1])); x.stroke(); }
      for (const o of st) { o.x += o.vx * dt; o.y += o.vy * dt; const f = Math.pow(0.9986, dt); o.vx *= f; o.vy *= f; if (Math.hypot(o.vx, o.vy) < 0.012) o.vx = o.vy = 0; if (o.x < 24 || o.x > 616) { o.vx *= -0.6; o.x = clamp(o.x, 24, 616); } }
      for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) { const p = st[i], q = st[j], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy); if (l > 0 && l < 48) { const nx = dx / l, ny = dy / l, v = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny; if (v > 0) { p.vx -= v * nx; p.vy -= v * ny; q.vx += v * nx; q.vy += v * ny; } q.x = p.x + nx * 48; q.y = p.y + ny * 48; } }
      st.forEach((o, i) => { disc(x, o.x, o.y, 24, "#c9d3cc"); disc(x, o.x, o.y, 13, i === k ? "#f0b429" : "#7f8b84"); }); word(x, go ? "" : "往后拉，松手弹出去", 320, 590, 22); if (go && st.every((o) => !o.vx && !o.vy)) still += dt; return still > 350;
    }, { down: (x, y) => { if (!go) { d0 = [x, y]; aim = [x, y]; } }, move: (x, y) => (aim = [x, y]), up: (x, y) => { if (!d0 || go) return; const dx = d0[0] - x, dy = d0[1] - y; if (Math.hypot(dx, dy) < 14) { d0 = null; return; } const s = Math.min(1, 210 / Math.hypot(dx, dy)) * 0.0047; me.vx = dx * s; me.vy = dy * s; go = true; } });
  } for (const o of st) best = Math.min(best, Math.hypot(o.x - T[0], o.y - T[1])); return -Math.round(best);
};
const tug: Fn = async (a) => {
  let rope = 0, mine = 0, flash = 0, good = false, cool = 0; await stage(a, (x, dt, t) => {
    const p = Math.sin(t * (0.0042 + t / 9e6)); rope -= dt * 0.0062 * (1 + t / 15000); cool -= dt; flash -= dt; x.fillStyle = "#3b4d44"; x.fillRect(70, 420, 500, 46); x.fillStyle = "#5bc47a"; x.fillRect(270, 420, 100, 46); x.fillStyle = flash > 0 ? (good ? "#5bc47a" : "#ef4a38") : "#fff"; x.fillRect(320 + p * 240 - 6, 408, 12, 70);
    x.strokeStyle = "#d8a368"; x.lineWidth = 12; x.beginPath(); x.moveTo(30, 210); x.lineTo(610, 210); x.stroke(); const cx = 320 - rope * 2; x.fillStyle = "#ef4a38"; x.fillRect(cx - 8, 180, 16, 60); x.fillStyle = "#ffffff55"; x.fillRect(318, 150, 4, 120); word(x, "你", 60, 150, 30); word(x, "对手", 575, 150, 30); (tug as { p?: number }).p = p; return Math.abs(rope) > 110 || t > 15000;
  }, { down: () => { if (cool > 0) return; cool = 200; good = Math.abs((tug as { p?: number }).p ?? 1) < 0.22; flash = 160; if (good) { rope += 13; mine += 13; } else rope -= 5; } }); return Math.round(rope + mine / 10);
};
export const PLAY2: Partial<Record<MiniId, Fn>> = { coins, mole, balloon, dodge, pairs, needle, gun, shade, wire, gone, code, betray, minor, pass, kick, rps, sealed, chest, liar, curl, tug };
export const bot2: Partial<Record<MiniId, () => number>> = {
  coins: () => ri(9, 26), mole: () => ri(6, 19), balloon: () => ri(5, 22), dodge: () => Math.round((7 + g() * 18) * 10) / 10, pairs: () => -(13000 + g() * 17000), needle: () => Math.round(110 + g() * 170), gun: () => ri(5, 15), shade: () => ri(6, 14), wire: () => ri(4, 12), gone: () => Math.round((10 + g() * 24) * 10) / 10, code: () => ri(4, 8),
  betray: () => +(R() < 0.55), minor: () => ri(0, 1), pass: () => 0, kick: () => ri(0, 3), rps: () => ri(0, 2), sealed: () => ri(0, 9) * 5, chest: () => (R() < 0.42 ? 0 : ri(5, 17)), liar: () => ri(1, 3), curl: () => -Math.round(8 + g() * 100), tug: () => Math.round(-60 + g() * 150),
};
export const show2: Partial<Record<MiniId, (v: number) => string>> = {
  coins: (v) => `接到 ${v} 枚`, mole: (v) => `${v} 分`, balloon: (v) => `${v} 分`, dodge: (v) => `撑了 ${v} 秒`, pairs: (v) => `${(-v / 1000).toFixed(1)} 秒`, needle: (v) => `${v} 分`, gun: (v) => `${v} 分`, shade: (v) => `找到 ${v} 块`, wire: (v) => `拆了 ${v} 个`, gone: (v) => `${v} 分`, code: (v) => `记住 ${v} 位`,
  betray: (v) => (v === 30 ? "都合作" : v === 45 ? "背叛成功" : v === 10 ? "都背叛" : "被背叛了"), minor: (v) => (v === 2 ? "少数派" : v === 1 ? "两边一样多" : "多数派"), pass: (v) => (v ? `${v} 分` : "炸了"), kick: (v) => `进 ${v} 球`, rps: (v) => `赢 ${v} 局`, sealed: (v) => `出 ${v} 点券`, chest: (v) => (v ? `${v} 分` : "被炸"), liar: (v) => `剩 ${Math.floor(v)} 颗`, curl: (v) => `离中心 ${-v}`, tug: (v) => (v > 0 ? `拉过来 ${v}` : `被拉走 ${-v}`),
};
