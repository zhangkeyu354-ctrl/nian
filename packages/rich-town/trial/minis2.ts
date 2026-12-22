// 第二批 21 款小游戏的单机试玩实现。返回分数，越大越好；和别人直接交手的几款会把对手的分数写进 c.out。
import { pt, rect, view } from "./turn.ts";
import { BLU, BOX, E, GRN, INK, L, O, PAPER, RED, SKY, YEL, ink, pen, pic, sh, shout, spr, tone, word } from "./doodle.ts";
import type { MiniId } from "../src/index.ts";
export interface Ctx { /** 对手的名字和编号 */ foes: { p: number; name: string }[]; pt: number; prize: string; out: Record<number, number> }
type Fn = (a: HTMLElement, c: Ctx) => Promise<number>;
const R = Math.random, ri = (a: number, b: number) => a + Math.floor(R() * (b - a + 1)), wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const g = () => (R() + R() + R()) / 3, shuffle = <X>(l: X[]) => l.map((x) => [R(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]), clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const W = 640, H = 600;
/** 画布小游戏的外壳：每帧调用 f，返回 true 就结束。 */
function stage(a: HTMLElement, f: (x: CanvasRenderingContext2D, dt: number, t: number) => boolean | void, on: { move?: (x: number, y: number) => void; down?: (x: number, y: number) => void; up?: (x: number, y: number) => void } = {}) {
  return new Promise<void>((ok) => {
    a.style.height = `${Math.min(view.h * (view.small ? 0.72 : 0.6), a.clientWidth * H / W)}px`; a.innerHTML = `<canvas width="${W * 2}" height="${H * 2}" style="height:100%;aspect-ratio:${W}/${H}"></canvas>`; const c = a.firstElementChild as HTMLCanvasElement, x = c.getContext("2d")!; x.scale(2, 2); let last = performance.now(); const t0 = last;
    const at = (e: PointerEvent) => { const r = rect(c), q = pt(e); return [(q.x - r.left) / r.width * W, (q.y - r.top) / r.height * H] as const; };
    a.onpointermove = (e) => on.move?.(...at(e)); a.onpointerdown = (e) => { e.preventDefault(); a.setPointerCapture?.(e.pointerId); on.move?.(...at(e)); on.down?.(...at(e)); }; a.onpointerup = (e) => on.up?.(...at(e));
    const loop = (t: number) => { if (!a.isConnected) return; const dt = Math.min(40, t - last); last = t; x.clearRect(0, 0, W, H); if (f(x, dt, t - t0)) { a.onpointermove = a.onpointerdown = a.onpointerup = null; ok(); } else requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  });
}
const NOF = { s: 0 as const }, face = (p: number, h = 52) => pic(`head:${p}`, h, "margin:0 5px"), ground = (x: CanvasRenderingContext2D, y: number) => pen(x, 9, () => ink(O([4, y], [636, y]), 6));
/** 一组按钮，点了哪个返回它的序号。 */
const ask = (a: HTMLElement, top: string, l: string[], cols = 2, size = 18) => new Promise<number>((ok) => { a.innerHTML = `<div style="width:100%">${top ? `<div style="padding:10px 12px 0">${top}</div>` : ""}<div class="grid" style="grid-template-columns:repeat(${cols},1fr)">${l.map((x, i) => `<button data-i="${i}" style="font-size:${size}px">${x}</button>`).join("")}</div></div>`; a.onclick = (e) => { const i = (e.target as HTMLElement).closest<HTMLElement>("[data-i]")?.dataset.i; if (i !== undefined) { a.onclick = null; ok(+i); } }; });
const big = (t: string, s = "") => `<div style="padding:10px">${shout(t, /轰|砰|错|不对|丢|扑出|输/.test(t) ? "#ff8072" : YEL, 46)}<div style="font-size:18px;margin-top:4px">${s}</div></div>`;
const say = async (a: HTMLElement, t: string, s = "", ms = 1100) => { a.innerHTML = big(t, s); await wait(ms); };

const coins: Fn = async (a) => {
  let px = 320, n = 0, next = 0, hurt = 0; const l: { x: number; y: number; v: number; bomb: boolean }[] = [];
  await stage(a, (x, dt, t) => {
    if (t > next) { next = t + Math.max(210, 460 - t / 60); l.push({ x: ri(40, 600), y: -20, v: 0.22 + t / 60000 + R() * 0.1, bomb: R() < 0.24 }); }
    for (const o of [...l]) { o.y += o.v * dt; if (o.y > 520 && o.y < 565 && Math.abs(o.x - px) < 62) { if (o.bomb) { n = Math.max(0, n - 4); hurt = t + 260; } else n++; l.splice(l.indexOf(o), 1); } else if (o.y > 640) l.splice(l.indexOf(o), 1); }
    ground(x, 584); for (const o of l) spr(x, o.bomb ? "bomb" : "coin", o.x, o.y + (o.bomb ? 32 : 27), o.bomb ? 0.82 : 0.9);
    spr(x, "basket", px, 582, 0.98, t < hurt ? Math.sin(t / 18) * 0.12 : 0); if (t < hurt) spr(x, "boom", px, 560, 0.8); word(x, `${n}`, px, 554, 30, "#fff", INK); word(x, `${Math.ceil((14000 - t) / 1000)} 秒`, 584, 30, 28); return t > 14000;
  }, { move: (x) => (px = clamp(x, 50, 590)) }); return n;
};
const mole: Fn = (a) => new Promise((ok) => {
  let n = 0; a.innerHTML = `<div class="grid" style="grid-template-columns:repeat(3,1fr)">${Array.from({ length: 9 }, (_, i) => `<button data-i="${i}" style="border-image:none;min-height:84px;padding:0;display:flex;align-items:flex-end;justify-content:center">${pic("m0", -0.86)}</button>`).join("")}</div>`; const bs = [...a.querySelectorAll<HTMLButtonElement>("button")], up: (null | { bad: boolean })[] = Array(9).fill(null);
  const paint = (i: number, hit = false) => { const m = up[i]; bs[i].innerHTML = pic(m ? (m.bad ? "m2" : "m1") : hit ? "m3" : "m0", -0.86); };
  const t0 = performance.now(); let run = true; const spawn = () => { if (!run) return; const e = up.map((m, i) => (m ? -1 : i)).filter((i) => i >= 0), i = e[ri(0, e.length - 1)], m = { bad: R() < 0.27 }; if (i !== undefined) { up[i] = m; paint(i); setTimeout(() => { if (up[i] === m) { up[i] = null; paint(i); } }, 950 - Math.min(350, (performance.now() - t0) / 40)); } setTimeout(spawn, 520 - Math.min(230, (performance.now() - t0) / 60)); }; spawn();
  a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined || !up[+i]) return; n += up[+i]!.bad ? -3 : 1; up[+i] = null; paint(+i, true); setTimeout(() => !up[+i] && paint(+i), 160); }; setTimeout(() => { run = false; a.onpointerdown = null; ok(Math.max(0, n)); }, 14000);
});
const balloon: Fn = async (a) => {
  let sum = 0; for (let k = 0; k < 3; k++) {
    const lim = 5 + Math.floor((R() + R()) * 8); let n = 0; const paint = () => { a.innerHTML = `<div style="width:100%"><div style="height:206px;display:flex;align-items:flex-end;justify-content:center"><div style="position:relative">${pic(`balloon:${[RED, BLU, GRN][k]}`, Math.min(200, 78 + n * 8))}<div style="position:absolute;left:0;right:0;top:38%;transform:translateY(-50%)">${shout(`${n}`, "#fff", 30 + n)}</div></div></div><div class="row" style="padding:0 14px"><button data-i="1" class="go" style="font-size:18px">打气</button><button data-i="2" class="alt" style="font-size:18px">收下 ${n} 分</button></div><div style="font-size:15px;margin-top:4px;color:#6f6776">第 ${k + 1} 个，已收 ${sum} 分</div></div>`; };
    paint(); const got = await new Promise<number>((ok) => { a.onclick = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === "2") ok(n); if (i === "1") { if (++n >= lim) ok(-1); else paint(); } }; }); a.onclick = null; if (got < 0) await say(a, "砰！", "爆了，这个不算分", 900); else sum += got;
  } return sum;
};
const dodge: Fn = async (a) => {
  let px = 320, end = 0, next = 0, was = 320, walk = 0; const l: { x: number; y: number; v: number; r: number; d: number }[] = [];
  await stage(a, (x, dt, t) => {
    if (t > next) { next = t + Math.max(95, 420 - t / 45); l.push({ x: R() < 0.3 ? px : ri(20, 620), y: -30, v: 0.24 + t / 45000 + R() * 0.12, r: ri(14, 27), d: (R() - 0.5) * 0.12 }); }
    for (const o of [...l]) { o.y += o.v * dt; o.x += o.d * dt; if (Math.hypot(o.x - px, o.y - 540) < o.r + 16) end = t; if (o.y > 640) l.splice(l.indexOf(o), 1); }
    ground(x, 574); if (Math.abs(px - was) > 0.6) walk = t + 140; was = px; spr(x, `char:0:${t < walk ? (Math.floor(t / 110) % 2 ? "l" : "r") : "a"}`, px, 574, 0.62); for (const o of l) spr(x, "rock", o.x, o.y + o.r * 0.78, o.r / 42); word(x, `${(t / 1000).toFixed(1)}`, 320, 34, 36); return end > 0 || t > 30000 && !!(end = t);
  }, { move: (x) => (px = clamp(x, 16, 624)) }); return Math.round(end / 100) / 10;
};
const pairs: Fn = (a) => new Promise((ok) => {
  const w = shuffle([..."伞猫桥灯船鼓", ..."伞猫桥灯船鼓"]); a.innerHTML = `<div class="grid" style="grid-template-columns:repeat(4,1fr)">${w.map((_, i) => `<button data-i="${i}" class="alt" style="min-height:82px;font-size:30px">?</button>`).join("")}</div>`; const bs = [...a.querySelectorAll<HTMLButtonElement>("button")]; let open: number[] = [], done = 0, lock = false; const s = performance.now();
  const face = (i: number, on: boolean) => { bs[i].innerHTML = on ? pic(w[i], 58) : "?"; tone(bs[i], on ? PAPER : ""); };
  a.onpointerdown = async (e) => { const k = (e.target as HTMLElement).dataset.i; if (k === undefined || lock) return; const i = +k; if (open.includes(i) || bs[i].dataset.ok) return; face(i, true); open.push(i); if (open.length < 2) return; const [p, q] = open; open = []; if (w[p] === w[q]) { bs[p].dataset.ok = bs[q].dataset.ok = "1"; if (++done === 6) { a.onpointerdown = null; const t = performance.now() - s; await wait(300); ok(-t); } } else { lock = true; await wait(620); face(p, false); face(q, false); lock = false; } };
});
const needle: Fn = async (a) => {
  let sum = 0; for (let k = 0; k < 3; k++) { let hit = false, pos = 0; const sp = 0.0021 + k * 0.0009, ph = R() * 6; await stage(a, (x, _dt, t) => { if (!hit) pos = Math.sin(ph + t * sp); pen(x, 5, () => { sh(BOX(50, 270, 540, 60, 12), PAPER, 6); sh(BOX(240, 270, 160, 60), YEL, 4.6, NOF); sh(BOX(298, 270, 44, 60), GRN, 4.6, NOF); }); { const X = 320 + pos * 262; pen(x, 6, () => sh(L([X, 262], [X - 22, 222], [X - 8, 222], [X - 8, 186], [X + 8, 186], [X + 8, 222], [X + 22, 222]), RED, 5, NOF)); pen(x, 7, () => ink(O([X, 262], [X, 338]), 6)); } word(x, `第 ${k + 1} 次`, 320, 140, 40); return hit; }, { down: () => (hit = true) }); const s = Math.round(100 * Math.max(0, 1 - Math.abs(pos) * 1.4)); sum += s; await say(a, `${s} 分`, "", 650); } return sum;
};
const gun: Fn = async (a) => {
  let n = 0; for (let k = 0; k < 14; k++) { const bad = R() < 0.55, x = ri(8, 68), y = ri(4, 45), life = 950 - k * 28; const hat = ri(0, 2); a.innerHTML = `<button data-i="1" style="position:absolute;left:${x}%;top:${y}%;height:124px;padding:0;border-image:none">${bad ? pic("thief", 116) : pic(`char:${[0, 2, 5][hat]}:a`, 116)}</button><div style="position:absolute;right:12px;top:8px;font-size:18px">${n} 分</div>`; const shot = await new Promise<boolean>((ok) => { const t = setTimeout(() => ok(false), life); a.onpointerdown = (e) => { if ((e.target as HTMLElement).dataset.i) { clearTimeout(t); ok(true); } }; }); a.onpointerdown = null; if (shot) n += bad ? 2 : -3; a.innerHTML = shot ? shout(bad ? "+2" : "-3", bad ? GRN : RED) : ""; await wait(ri(200, 480)); } return Math.max(0, n);
};
const shade: Fn = (a) => new Promise((ok) => {
  let n = 0, diff = 22, over = false; const t0 = performance.now(); const round = () => { const h = ri(0, 359), s = 1, k = ri(0, 24), c = 5; void s; a.innerHTML = `<div class="grid" style="grid-template-columns:repeat(${c},1fr)">${Array.from({ length: 25 }, (_, i) => `<button data-i="${i}" class="flat" style="min-height:48px;background:hsl(${h} 58% ${i === k ? 50 + diff : 50}%)"></button>`).join("")}</div>`; a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined || over) return; if (+i === k) { n++; diff = Math.max(3, diff * 0.86); } else n = Math.max(0, n - 1); round(); }; }; round(); setTimeout(() => { over = true; a.onpointerdown = null; ok(n); }, 18000); void t0;
});
const wire: Fn = async (a) => {
  const cs: [string, string][] = [["红", RED], ["黄", YEL], ["蓝", BLU], ["绿", GRN], ["白", PAPER]]; for (let n = 0; n < 20; n++) {
    const l = shuffle(cs).slice(0, 4), k = ri(0, 3), rule = n < 3 ? 0 : ri(0, 2), tip = rule === 0 ? `剪${l[k][0]}色` : rule === 1 ? `剪第 ${k + 1} 根` : `别剪${shuffle(l.filter((_, i) => i !== k)).map((x) => x[0]).join("、")}`; const ms = Math.max(1300, 4200 - n * 230);
    const good = await new Promise<boolean>((ok) => { const t = setTimeout(() => ok(false), ms); a.innerHTML = `<div style="width:100%;padding:12px"><div style="font-size:27px">${tip}</div><div style="height:16px;border:3px solid var(--ink);margin:6px 0 8px;border-radius:var(--wob);overflow:hidden;background:var(--paper)"><i style="display:block;height:100%;background:#ffc52e;animation:shrink ${ms}ms linear forwards"></i></div>${l.map((x, i) => `<button data-i="${i}" style="display:block;width:100%;border-image:none;min-height:48px;padding:0">${pic(`wire:${x[1]}:${i}`, 36, "width:100%")}</button>`).join("")}</div>`; a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i !== undefined) { clearTimeout(t); ok(+i === k); } }; }); a.onpointerdown = null; if (!good) { await say(a, "轰！", `拆了 ${n} 个`, 800); return n; }
  } return 20;
};
const gone: Fn = async (a) => {
  const all = [..."伞猫桥灯船鼓钟鞋鱼花车书"]; let n = 0; for (let k = 0; k < 4; k++) { const l = shuffle(all).slice(0, 6 + k), lost = l[ri(0, l.length - 1)], cell = (x: string) => `<button style="pointer-events:none;min-height:74px">${pic(x, 54)}</button>`; const grid = (m: string[]) => `<div class="grid" style="grid-template-columns:repeat(${m.length > 6 ? 5 : 3},1fr)">${m.map(cell).join("")}</div>`; a.innerHTML = grid(l); await wait(2400 + k * 250); a.innerHTML = ""; await wait(350); a.innerHTML = grid(shuffle(l.filter((x) => x !== lost))); await wait(1900); const o = shuffle([lost, ...shuffle([...l.filter((x) => x !== lost)]).slice(0, 3)]); const s = performance.now(), i = await ask(a, "少了哪一样？", o.map((y) => pic(y, 62)), 4, 26); if (o[i] === lost) n += 10 - Math.min(4, (performance.now() - s) / 1000); else await say(a, "不对", `少的是${pic(lost, 60, "margin-left:8px")}`, 900); } return Math.round(n * 10) / 10;
};
const code: Fn = async (a) => {
  for (let len = 4; len < 11; len++) { const c = Array.from({ length: len }, () => ri(0, 9)).join(""); a.innerHTML = `<div class="tick" style="letter-spacing:6px;font-size:44px">${c}</div>`; await wait(900 + len * 260); let got = ""; const good = await new Promise<boolean>((ok) => { a.innerHTML = `<div style="width:100%"><div class="tick" data-o style="font-size:34px;height:52px;padding-top:6px">·</div><div class="grid" style="grid-template-columns:repeat(5,1fr);padding-top:4px">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((x) => `<button data-i="${x}" style="min-height:62px;font-size:30px">${x}</button>`).join("")}</div></div>`; a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined) return; got += i; a.querySelector("[data-o]")!.textContent = got; if (c[got.length - 1] !== i) ok(false); else if (got.length === len) ok(true); }; }); a.onpointerdown = null; if (!good) { await say(a, "错了", c, 900); return len - 1; } } return 10;
};
const betray: Fn = (a, c) => ask(a, `${face(c.foes[0].p, 70)}<br>${c.foes[0].name}也在选，谁都看不到对方`, ["合作", "背叛"]).then((i) => 1 - i);
const minor: Fn = (a) => { const [x, y] = shuffle([["火锅", "烧烤"], ["猫", "狗"], ["咸豆花", "甜豆花"], ["山里", "海边"], ["早起", "熬夜"]])[0]; return ask(a, "选人少的那边才赢", [x, y], 2, 24); };
const pass: Fn = async (a, c) => {
  const seats = [{ p: 0, name: "你" }, ...c.foes], held: Record<number, number> = {}; seats.forEach((q) => (held[q.p] = 0)); let i = ri(0, seats.length - 1), left = 9000 + R() * 11000, hold = 700 + R() * 1700, mine = 0, out = -1; const passOn = () => { let k = i; while (k === i) k = ri(0, seats.length - 1); i = k; hold = 500 + R() * 1900; mine = 0; };
  await stage(a, (x, dt, t) => {
    const q = seats[i]; held[q.p] += dt; left -= dt; mine += dt; if (q.p && (hold -= dt) < 0) passOn(); if (left < 0) { out = seats[i].p; return true; } seats.forEach((s, k) => { const an = k / seats.length * Math.PI * 2 + Math.PI / 2, cx = 320 + Math.cos(an) * 205, cy = 270 + Math.sin(an) * 185; if (k === i) pen(x, 20 + k, () => sh(E(cx, cy, 62, 62), YEL, 5, NOF)); spr(x, `head:${s.p}`, cx, cy + 46 * 1.05, 1.05); word(x, `${s.name} ${Math.round(held[s.p] / 100)}`, cx, cy + 78, 28, INK, PAPER); });
    const b = 1 + Math.sin(t / 90) * 0.08; spr(x, "bomb", 316, 270 + 54 * b, 1.5 * b); if (!seats[i].p) word(x, "点一下传出去", 320, 360, 30, "#fff", INK);
  }, { down: () => { if (!seats[i].p && mine > 250) passOn(); } }); await say(a, "砰！", `在${out ? seats.find((s) => s.p === out)!.name : "你"}手里炸了`, 1100); held[out] = 0; for (const f of c.foes) c.out[f.p] = Math.round(held[f.p] / 100); return Math.round(held[0] / 100);
};
const kick: Fn = async (a, c) => {
  const f = c.foes[0], D = ["左", "中", "右"]; let me = 0, he = 0; for (let k = 0; k < 6; k++) { const mine = k % 2 === 0; const i = await ask(a, `${face(0)}<span style="font-size:32px">${me} 比 ${he}</span>${face(f.p)}<br>${mine ? `你射门，${f.name}扑救` : `${f.name}射门，你来扑`}`, D, 3, 24), j = ri(0, 2); if (mine) { if (i !== j) me++; } else if (i !== j) he++; await say(a, mine ? (i !== j ? "进了！" : "被扑出") : i !== j ? "丢球" : "扑到了！", `<div style="position:relative;width:max-content;margin:2px auto">${pic("goal", 128)}<div style="position:absolute;bottom:0;left:${[22, 50, 78][mine ? j : i]}%;transform:translateX(-50%)">${pic(`char:${mine ? f.p : 0}:up`, 92)}</div><div style="position:absolute;bottom:0;left:${[13, 60, 88][mine ? i : j]}%;transform:translateX(-50%)">${pic("ball", 38)}</div></div>${mine ? `${f.name}扑了${D[j]}边` : `他踢了${D[j]}边`}`, 1000); } c.out[f.p] = he; return me;
};
const rps: Fn = async (a, c) => {
  const f = c.foes[0], N = ["石头", "剪刀", "布"], B = N.map((t) => `${pic(t, 52)}<br>${t}`); let me = 0, he = 0; for (let k = 0; k < 9 && me < 2 && he < 2; k++) { const real = ri(0, 2), lie = R() < 0.45 ? ri(0, 2) : real; const t = await ask(a, `${face(0)}<span style="font-size:30px">${me} 比 ${he}</span>${face(f.p)}<br>先放句话：我要出……`, [...B, "不说"], 4), foil = t < 3 && R() < 0.45 ? (t + 2) % 3 : real; const i = await ask(a, `${face(f.p)}${f.name}说：“我出${N[lie]}。”<br>你真的出什么？`, B, 3, 22), d = (foil - i + 3) % 3; if (d === 1) me++; else if (d === 2) he++; await say(a, d === 1 ? "赢" : d ? "输" : "平", `${face(0)}${pic(N[i], 64)}　${pic(N[foil], 64)}${face(f.p)}<br>你出${N[i]}，他出${N[foil]}`, 1100); } c.out[f.p] = he; return me;
};
const sealed: Fn = (a, c) => new Promise((ok) => { let v = 0; const paint = () => { a.innerHTML = `<div style="width:100%;padding:12px"><div style="font-size:18px">抢：<b>${c.prize}</b></div><div class="tick">${v}</div><div style="font-size:15px;color:#6f6776">你有 ${c.pt} 点券，没抢到不花钱</div><div class="row"><button data-i="-5">-5</button><button data-i="5">+5</button><button data-i="20">+20</button><button data-i="0" class="go">出价</button></div></div>`; }; paint(); a.onclick = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined) return; if (i === "0") { a.onclick = null; ok(v); } else { v = clamp(v + +i, 0, c.pt); paint(); } }; });
const chest: Fn = async (a) => {
  const l = shuffle([-1, -1, -1, 1, 2, 2, 3, 3, 4, 5, 6, 8]); const seen: Record<number, boolean> = {}; let n = 0; for (;;) { const i = await new Promise<number>((ok) => { a.innerHTML = `<div style="width:100%"><div class="grid" style="grid-template-columns:repeat(4,1fr)">${l.map((v, i) => `<button data-i="${i}" style="min-height:62px;font-size:30px${seen[i] ? "" : ";border-image:none"}">${seen[i] ? v : pic("chest", 54)}</button>`).join("")}</div><div class="row" style="padding:0 12px"><button class="go" data-i="99" style="font-size:18px">收手，拿 ${n}</button></div></div>`; a.onclick = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i !== undefined && !seen[+i]) { a.onclick = null; ok(+i); } }; }); if (i === 99) return n; if (l[i] < 0) { await say(a, "砰！", "箱子里是炸弹，全没了", 1100); return 0; } seen[i] = true; n += l[i]; if (Object.keys(seen).length === 9) return n; }
};
const liar: Fn = async (a, c) => {
  const seats = [{ p: 0, name: "你" }, ...c.foes], dice: Record<number, number> = {}; seats.forEach((s) => (dice[s.p] = 3)); let at = ri(0, seats.length - 1);
  for (let r = 0; r < 3; r++) {
    const hand: Record<number, number[]> = {}; seats.forEach((s) => (hand[s.p] = Array.from({ length: dice[s.p] }, () => ri(1, 6)).sort())); const total = seats.reduce((x, s) => x + dice[s.p], 0), have = (f: number, l = seats.flatMap((s) => hand[s.p])) => l.filter((x) => x === f).length; while (!dice[seats[at].p]) at = (at + 1) % seats.length; let n = 0, f = 0, by = -1, talk = "";
    for (;;) {
      const s = seats[at], ok = (cn: number, cf: number) => cn <= total && (cn > n || (cn === n && cf > f)); let call = false;
      if (s.p === 0) {
        const head = `<div style="font-size:15px">第 ${r + 1} 轮，全场 ${total} 颗。你的骰子：${hand[0].map((x) => pic(`die:${x}`, 40, "margin:0 2px")).join("")}</div><div style="font-size:18px;margin-top:4px">${n ? `${talk}<br>轮到你：加码，或者开他` : "你先报，全场至少有几个几"}</div>`; const opt: [number, number][] = []; for (let k = Math.max(1, n); k <= Math.min(total, Math.max(1, n) + 2); k++) for (let q = 1; q <= 6; q++) if (ok(k, q)) opt.push([k, q]); const o = opt.sort((x, y) => have(y[1], hand[0]) - have(x[1], hand[0]) || x[0] - y[0]).slice(0, n ? 7 : 8).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        const i = await ask(a, head, [...o.map((x) => `${x[0]} 个 ${x[1]}`), ...(n ? ["开！"] : [])], 4, 16); if (i === o.length) call = true; else [n, f] = o[i];
      } else {
        await wait(150); const need = n - have(f, hand[s.p]), rest = total - dice[s.p], exp = rest / 6; if (n && (n >= total || need > exp + 0.7 + R() * 1.1)) call = true;
        else { const best = [1, 2, 3, 4, 5, 6].sort((x, y) => have(y, hand[s.p]) - have(x, hand[s.p]) + (R() - 0.5) * 0.8)[0], cand: [number, number][] = [[Math.max(n, 1), best], [n + 1, best], [n + 1, 1]]; const t = cand.find((x) => ok(...x)); if (!t) call = true; else [n, f] = t; }
      }
      if (call) { const real = have(f), lose = real >= n ? s.p : by; const nm = (p: number) => seats.find((x) => x.p === p)!.name; dice[lose]--; await say(a, `有 ${real} 个 ${f}`, `${pic(`die:${f}`, 58)}<br>${nm(s.p)}开了${nm(by)}的“${n} 个 ${f}”，${nm(lose)}掉一颗`, 2200); at = seats.findIndex((x) => x.p === lose); break; }
      by = s.p; talk = `${s.name}报：${n} 个 ${f}`; if (s.p) { a.innerHTML = big(`${n} 个 ${f}`, `${pic(`die:${f}`, 58)}<br>${face(s.p)}${s.name}报的`); await wait(850); } do at = (at + 1) % seats.length; while (!dice[seats[at].p]);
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
      spr(x, "rings", T[0], T[1], 1, 0, 130, 130, 130); if (d0 && !go) { const ex = me.x + (d0[0] - aim[0]), ey = me.y + (d0[1] - aim[1]); pen(x, 30, () => { ink(O([me.x, me.y], [ex, ey]), 15); ink(O([me.x, me.y], [ex, ey]), 8, YEL); }); }
      for (const o of st) { o.x += o.vx * dt; o.y += o.vy * dt; const f = Math.pow(0.9986, dt); o.vx *= f; o.vy *= f; if (Math.hypot(o.vx, o.vy) < 0.012) o.vx = o.vy = 0; if (o.x < 24 || o.x > 616) { o.vx *= -0.6; o.x = clamp(o.x, 24, 616); } }
      for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) { const p = st[i], q = st[j], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy); if (l > 0 && l < 48) { const nx = dx / l, ny = dy / l, v = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny; if (v > 0) { p.vx -= v * nx; p.vy -= v * ny; q.vx += v * nx; q.vy += v * ny; } q.x = p.x + nx * 48; q.y = p.y + ny * 48; } }
      st.forEach((o, i) => { spr(x, i === k ? "stoneMe" : "stone", o.x, o.y, 1, 0, 40, 40, 40); }); word(x, go ? "" : "往后拉，松手弹出去", 320, 584, 27); if (go && st.every((o) => !o.vx && !o.vy)) still += dt; return still > 350;
    }, { down: (x, y) => { if (!go) { d0 = [x, y]; aim = [x, y]; } }, move: (x, y) => (aim = [x, y]), up: (x, y) => { if (!d0 || go) return; const dx = d0[0] - x, dy = d0[1] - y; if (Math.hypot(dx, dy) < 14) { d0 = null; return; } const s = Math.min(1, 210 / Math.hypot(dx, dy)) * 0.0047; me.vx = dx * s; me.vy = dy * s; go = true; } });
  } for (const o of st) best = Math.min(best, Math.hypot(o.x - T[0], o.y - T[1])); return -Math.round(best);
};
const tug: Fn = async (a, c) => {
  let rope = 0, mine = 0, flash = 0, good = false, cool = 0; await stage(a, (x, dt, t) => {
    const p = Math.sin(t * (0.0042 + t / 9e6)); rope -= dt * 0.0062 * (1 + t / 15000); cool -= dt; flash -= dt; pen(x, 5, () => { sh(BOX(70, 420, 500, 46, 11), PAPER, 6); sh(BOX(270, 420, 100, 46), GRN, 4.6, NOF); }); { const X = 320 + p * 240; pen(x, 6, () => sh(L([X, 414], [X - 20, 378], [X + 20, 378]), flash > 0 ? (good ? GRN : RED) : YEL, 5, NOF)); pen(x, 7, () => ink(O([X, 412], [X, 474]), 7)); }
    const cx = 320 - rope * 2, sway = Math.sin(t / 160) * 0.05, step = Math.floor(t / 260) % 2 ? "l" : "r"; ground(x, 300); pen(x, 8, () => { ink(O([84, 226], [556, 226]), 15); ink(O([84, 226], [556, 226]), 8, "#e0ab78"); }); pen(x, 11, () => ink(O([320, 170], [320, 296]), 3, "#b9bcc9")); spr(x, "flag", cx, 238, 1.1, sway, 40, 50, 50); spr(x, `char:0:${step}`, 66, 300, 1.15, -0.12 + sway); spr(x, `char:${c.foes[0].p}:${step}`, 574, 300, 1.15, 0.12 + sway); word(x, "你", 66, 130, 32); word(x, c.foes[0].name, 574, 130, 32); (tug as { p?: number }).p = p; return Math.abs(rope) > 110 || t > 15000;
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
