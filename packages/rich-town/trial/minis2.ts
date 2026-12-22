// 第二批 21 款小游戏的单机试玩实现。返回分数，越大越好；和别人直接交手的几款会把对手的分数写进 c.out。
import { pt, rect, view } from "./turn.ts";
import { BLU, BOX, E, GRN, INK, L, O, PAPER, RED, SKY, YEL, ink, pen, pic, sh, shout, spr, tone, word } from "./doodle.ts";
import { snd } from "./sound.ts";
import { mindScores, type MiniId } from "../src/index.ts";
export interface Ctx { /** 对手的名字和编号 */ foes: { p: number; name: string }[]; pt: number; prize: string; /** 奖品的卡面 */ card: string; out: Record<number, number> }
type Fn = (a: HTMLElement, c: Ctx) => Promise<number>;
const R = Math.random, ri = (a: number, b: number) => a + Math.floor(R() * (b - a + 1)), wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const g = () => (R() + R() + R()) / 3, shuffle = <X>(l: X[]) => l.map((x) => [R(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]), clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const W = 640, H = 600;
/** 画布小游戏的外壳：每帧调用 f，返回 true 就结束。 */
export function stage(a: HTMLElement, f: (x: CanvasRenderingContext2D, dt: number, t: number) => boolean | void, on: { move?: (x: number, y: number) => void; down?: (x: number, y: number) => void; up?: (x: number, y: number) => void } = {}, /** 只露出从 top 开始、高 h 的一段，横屏手机上才不会只占中间一小块 */ top = 0, h = H) {
  return new Promise<void>((ok) => {
    a.style.height = `${Math.min(view.h * (view.small ? 0.72 : 0.6), a.clientWidth * h / W)}px`; a.innerHTML = `<canvas width="${W * 2}" height="${h * 2}" style="height:100%;aspect-ratio:${W}/${h}"></canvas>`; const c = a.firstElementChild as HTMLCanvasElement, x = c.getContext("2d")!; x.scale(2, 2); x.translate(0, -top); let last = performance.now(); const t0 = last;
    const at = (e: PointerEvent) => { const r = rect(c), q = pt(e); return [(q.x - r.left) / r.width * W, top + (q.y - r.top) / r.height * h] as const; };
    a.onpointermove = (e) => on.move?.(...at(e)); a.onpointerdown = (e) => { e.preventDefault(); a.setPointerCapture?.(e.pointerId); on.move?.(...at(e)); on.down?.(...at(e)); }; a.onpointerup = a.onpointercancel = (e) => on.up?.(...at(e));
    const loop = (t: number) => { if (!a.isConnected) return; const dt = Math.min(40, t - last); last = t; x.clearRect(0, top, W, h); if (f(x, dt, t - t0)) { a.onpointermove = a.onpointerdown = a.onpointerup = a.onpointercancel = null; ok(); } else requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  });
}
const NOF = { s: 0 as const }, face = (p: number, h = 52) => pic(`head:${p}`, h, "margin:0 5px");
export const ground = (x: CanvasRenderingContext2D, y: number) => pen(x, 9, () => ink(O([4, y], [636, y]), 6));
/** 一组按钮，点了哪个返回它的序号。 */
const ask = (a: HTMLElement, top: string, l: string[], cols = 2, size = 18) => new Promise<number>((ok) => { a.innerHTML = `<div style="width:100%">${top ? `<div style="padding:10px 12px 0">${top}</div>` : ""}<div class="grid" style="grid-template-columns:repeat(${cols},1fr)">${l.map((x, i) => `<button data-i="${i}" style="font-size:${size}px">${x}</button>`).join("")}</div></div>`; a.onclick = (e) => { const i = (e.target as HTMLElement).closest<HTMLElement>("[data-i]")?.dataset.i; if (i !== undefined) { a.onclick = null; snd("tap"); ok(+i); } }; });
const big = (t: string, s = "") => `<div style="padding:10px">${shout(t, /轰|砰|错|不对|丢|扑出|输/.test(t) ? "#ff8072" : YEL, 46)}<div style="font-size:18px;margin-top:4px">${s}</div></div>`;
const say = async (a: HTMLElement, t: string, s = "", ms = 1100) => { snd(/轰|砰/.test(t) ? "boom" : /错|不对|丢|扑出|^输|背叛/.test(t) ? "no" : /平|个/.test(t) ? "pop" : "yes"); a.innerHTML = big(t, s); await wait(ms); };

const coins: Fn = async (a) => {
  let px = 320, n = 0, next = 0, hurt = 0; const l: { x: number; y: number; v: number; bomb: boolean }[] = [];
  await stage(a, (x, dt, t) => {
    if (t > next) { next = t + Math.max(210, 460 - t / 60); l.push({ x: ri(40, 600), y: 150, v: 0.19 + t / 70000 + R() * 0.09, bomb: R() < 0.24 }); }
    for (const o of [...l]) { o.y += o.v * dt; if (o.y > 520 && o.y < 565 && Math.abs(o.x - px) < 62) { if (o.bomb) { n = Math.max(0, n - 4); hurt = t + 260; snd("boom"); } else { n++; snd("coin", n); } l.splice(l.indexOf(o), 1); } else if (o.y > 640) l.splice(l.indexOf(o), 1); }
    ground(x, 584); for (const o of l) spr(x, o.bomb ? "bomb" : "coin", o.x, o.y + (o.bomb ? 32 : 27), o.bomb ? 0.82 : 0.9);
    spr(x, "basket", px, 582, 0.98, t < hurt ? Math.sin(t / 18) * 0.12 : 0); if (t < hurt) spr(x, "boom", px, 560, 0.8); word(x, `${n}`, px, 554, 30, "#fff", INK); word(x, `${Math.ceil((14000 - t) / 1000)} 秒`, 584, 208, 28, INK, "#f4faea"); return t > 14000;
  }, { move: (x) => (px = clamp(x, 50, 590)) }, 180, 420); return n;
};
const mole: Fn = (a) => new Promise((ok) => {
  let n = 0; a.innerHTML = `<div class="grid" style="grid-template-columns:repeat(3,1fr)">${Array.from({ length: 9 }, (_, i) => `<button data-i="${i}" style="border-image:none;min-height:84px;padding:0;display:flex;align-items:flex-end;justify-content:center">${pic("m0", -0.86)}</button>`).join("")}</div>`; const bs = [...a.querySelectorAll<HTMLButtonElement>("button")], up: (null | { bad: boolean })[] = Array(9).fill(null);
  const paint = (i: number, hit = false) => { const m = up[i]; bs[i].innerHTML = pic(m ? (m.bad ? "m2" : "m1") : hit ? "m3" : "m0", -0.86); };
  const t0 = performance.now(); let run = true; const spawn = () => { if (!run) return; const e = up.map((m, i) => (m ? -1 : i)).filter((i) => i >= 0), i = e[ri(0, e.length - 1)], m = { bad: R() < 0.27 }; if (i !== undefined) { up[i] = m; paint(i); setTimeout(() => { if (up[i] === m) { up[i] = null; paint(i); } }, 950 - Math.min(350, (performance.now() - t0) / 40)); } setTimeout(spawn, 520 - Math.min(230, (performance.now() - t0) / 60)); }; spawn();
  a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined || !up[+i]) return; snd(up[+i]!.bad ? "no" : "hammer"); n += up[+i]!.bad ? -3 : 1; up[+i] = null; paint(+i, true); setTimeout(() => !up[+i] && paint(+i), 160); }; setTimeout(() => { run = false; a.onpointerdown = null; ok(Math.max(0, n)); }, 14000);
});
const balloon: Fn = async (a) => {
  let sum = 0; for (let k = 0; k < 3; k++) {
    const lim = 5 + Math.floor((R() + R()) * 8); let n = 0; const paint = () => { a.innerHTML = `<div style="width:100%"><div style="height:206px;display:flex;align-items:flex-end;justify-content:center"><div style="position:relative">${pic(`balloon:${[RED, BLU, GRN][k]}`, Math.min(200, 78 + n * 8))}<div style="position:absolute;left:0;right:0;top:38%;transform:translateY(-50%)">${shout(`${n}`, "#fff", 30 + n)}</div></div></div><div class="row" style="padding:0 14px"><button data-i="1" class="go" style="font-size:18px">打气</button><button data-i="2" class="alt" style="font-size:18px">收下 ${n} 分</button></div><div style="font-size:15px;margin-top:4px;color:#6f6776">第 ${k + 1} 个，已收 ${sum} 分</div></div>`; };
    paint(); const got = await new Promise<number>((ok) => { a.onclick = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === "2") ok(n); if (i === "1") { if (++n >= lim) ok(-1); else { snd("pop"); paint(); } } }; }); a.onclick = null; if (got < 0) await say(a, "砰！", "爆了，这个不算分", 900); else sum += got;
  } return sum;
};
const dodge: Fn = async (a) => {
  let px = 320, end = 0, next = 0, was = 320, walk = 0; const l: { x: number; y: number; v: number; r: number; d: number }[] = [];
  await stage(a, (x, dt, t) => {
    if (t > next) { next = t + Math.max(95, 420 - t / 45); l.push({ x: R() < 0.3 ? px : ri(20, 620), y: 145, v: 0.19 + t / 60000 + R() * 0.1, r: ri(14, 27), d: (R() - 0.5) * 0.12 }); }
    for (const o of [...l]) { o.y += o.v * dt; o.x += o.d * dt; if (Math.hypot(o.x - px, o.y - 540) < o.r + 20) { end = t; snd("boom"); } if (o.y > 640) l.splice(l.indexOf(o), 1); }
    ground(x, 574); if (Math.abs(px - was) > 0.6) walk = t + 140; was = px; spr(x, `char:0:${t < walk ? (Math.floor(t / 110) % 2 ? "l" : "r") : "a"}`, px, 574, 0.8); for (const o of l) spr(x, "rock", o.x, o.y + o.r * 0.78, o.r / 42); word(x, `${(t / 1000).toFixed(1)}`, 590, 212, 34, INK, "#f4faea"); return end > 0 || t > 30000 && !!(end = t);
  }, { move: (x) => (px = clamp(x, 16, 624)) }, 180, 420); return Math.round(end / 100) / 10;
};
const pairs: Fn = (a) => new Promise((ok) => {
  const w = shuffle([..."伞猫桥灯船鼓", ..."伞猫桥灯船鼓"]); a.innerHTML = `<div class="grid" style="grid-template-columns:repeat(4,1fr)">${w.map((_, i) => `<button data-i="${i}" class="alt" style="min-height:82px;font-size:30px">?</button>`).join("")}</div>`; const bs = [...a.querySelectorAll<HTMLButtonElement>("button")]; let open: number[] = [], done = 0, lock = false; const s = performance.now();
  const face = (i: number, on: boolean) => { bs[i].innerHTML = on ? pic(w[i], 58) : "?"; tone(bs[i], on ? PAPER : ""); };
  a.onpointerdown = async (e) => { const k = (e.target as HTMLElement).dataset.i; if (k === undefined || lock) return; const i = +k; if (open.includes(i) || bs[i].dataset.ok) return; face(i, true); snd("card"); open.push(i); if (open.length < 2) return; const [p, q] = open; open = []; if (w[p] === w[q]) { bs[p].dataset.ok = bs[q].dataset.ok = "1"; snd("yes", 0, 0.12); if (++done === 6) { a.onpointerdown = null; const t = performance.now() - s; await wait(300); ok(-t); } } else { lock = true; await wait(620); face(p, false); face(q, false); lock = false; } };
});
const needle: Fn = async (a) => {
  let sum = 0; for (let k = 0; k < 3; k++) { let hit = false, pos = 0; const sp = 0.0026 + k * 0.0011, ph = R() * 6; await stage(a, (x, _dt, t) => { if (!hit) pos = Math.sin(ph + t * sp); pen(x, 5, () => { sh(BOX(50, 270, 540, 60, 12), PAPER, 6); sh(BOX(240, 270, 160, 60), YEL, 4.6, NOF); sh(BOX(298, 270, 44, 60), GRN, 4.6, NOF); }); { const X = 320 + pos * 262; pen(x, 6, () => sh(L([X, 262], [X - 22, 222], [X - 8, 222], [X - 8, 186], [X + 8, 186], [X + 8, 222], [X + 22, 222]), RED, 5, NOF)); pen(x, 7, () => ink(O([X, 262], [X, 338]), 6)); } word(x, `第 ${k + 1} 次`, 320, 140, 40); return hit; }, { down: () => { hit = true; snd("stop"); } }, 90, 290); const s = Math.round(100 * Math.max(0, 1 - Math.abs(pos) * 1.4)); sum += s; await say(a, `${s} 分`, "", 650); } return sum;
};
/** 每人碰到的都是九个坏人、六个平民，不靠运气；后面会两个人一起冒出来。 */
const gun: Fn = async (a) => {
  let n = 0; const waves = shuffle([1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0]), mix = new Set(shuffle(waves.map((w, i) => (w && i > 2 ? i : -1)).filter((i) => i >= 0)).slice(0, 3)); for (let k = 0; k < waves.length; k++) {
    const life = 1050 - k * 30, bad = !!waves[k], slot = shuffle([5, 28, 51, 74]), who = [bad, ...(mix.has(k) ? [false] : [])]; a.innerHTML = `${who.map((b, i) => `<button data-i="${+b}" style="position:absolute;left:${slot[i]}%;top:23%;height:124px;padding:0;border-image:none">${pic(b ? "thief" : `char:${[0, 2, 5][ri(0, 2)]}:a`, 116)}</button>`).join("")}<div style="position:absolute;right:12px;top:8px;font-size:18px">${n} 分</div>`;
    const s = performance.now(), hit = await new Promise<string>((ok) => { const t = setTimeout(() => ok(""), life); a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i) { clearTimeout(t); ok(i); } }; }); a.onpointerdown = null; const f = (performance.now() - s) / life, got = hit === "1" ? (f < 0.45 ? 3 : f < 0.7 ? 2 : 1) : hit === "0" ? -3 : bad ? -1 : 0; n += got; if (got) snd(got > 0 ? "stop" : "no"); a.innerHTML = got ? `<div>${shout(got > 0 ? `+${got}` : `${got}`, got > 0 ? GRN : RED)}<div>${got === -1 ? "他先开枪了" : got === -3 ? "那是平民" : ""}</div></div>` : ""; await wait(got < 0 ? 520 : ri(260, 480));
  } return Math.max(0, n);
};
const shade: Fn = (a) => new Promise((ok) => {
  let n = 0, diff = 22, over = false; const t0 = performance.now(); const round = () => { const h = ri(0, 359), s = 1, k = ri(0, 24), c = 5; void s; a.innerHTML = `<div class="grid" style="grid-template-columns:repeat(${c},1fr)">${Array.from({ length: 25 }, (_, i) => `<button data-i="${i}" class="flat" style="min-height:48px;background:hsl(${h} 58% ${i === k ? 50 + diff : 50}%)"></button>`).join("")}</div>`; a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined || over) return; snd(+i === k ? "yes" : "no"); if (+i === k) { n++; diff = Math.max(3, diff * 0.86); } else n = Math.max(0, n - 1); round(); }; }; round(); setTimeout(() => { over = true; a.onpointerdown = null; ok(n); }, 18000); void t0;
});
const wire: Fn = async (a) => {
  const cs: [string, string][] = [["红", RED], ["黄", YEL], ["蓝", BLU], ["绿", GRN], ["白", PAPER]]; for (let n = 0; n < 25; n++) {
    const l = shuffle(cs).slice(0, 4), k = ri(0, 3), rule = n < 2 ? 0 : n < 5 ? ri(0, 2) : ri(0, 3), tip = rule === 3 ? (k < 3 ? `剪${l[k + 1][0]}色上面那根` : `剪${l[k - 1][0]}色下面那根`) : rule === 0 ? `剪${l[k][0]}色` : rule === 1 ? `剪第 ${k + 1} 根` : `别剪${shuffle(l.filter((_, i) => i !== k)).map((x) => x[0]).join("、")}`; const ms = Math.max(1200, 3700 - n * 210);
    const good = await new Promise<boolean>((ok) => { const t = setTimeout(() => ok(false), ms); a.innerHTML = `<div style="width:100%;padding:12px"><div style="font-size:27px">${tip}</div><div style="height:16px;border:3px solid var(--ink);margin:6px 0 8px;border-radius:var(--wob);overflow:hidden;background:var(--paper)"><i style="display:block;height:100%;background:#ffc52e;animation:shrink ${ms}ms linear forwards"></i></div>${l.map((x, i) => `<button data-i="${i}" style="display:block;width:100%;border-image:none;min-height:48px;padding:0">${pic(`wire:${x[1]}:${i}`, 36, "width:100%")}</button>`).join("")}</div>`; a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i !== undefined) { clearTimeout(t); snd("tick"); ok(+i === k); } }; }); a.onpointerdown = null; if (!good) { await say(a, "轰！", `拆了 ${n} 个`, 800); return n; }
  } return 25;
};
const gone: Fn = async (a) => {
  const all = [..."伞猫桥灯船鼓钟鞋鱼花车书"]; let n = 0; for (let k = 0; k < 3; k++) {
    const l = shuffle(all).slice(0, 6 + k), lost = l[ri(0, l.length - 1)], grid = (m: string[]) => `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px 16px;padding:8px 40px">${m.map((x) => pic(x, 60)).join("")}</div>`; a.innerHTML = `<div style="width:100%">记住它们${grid(l)}</div>`; await wait(2300 + k * 350); a.innerHTML = ""; await wait(300);
    const s = performance.now(), o = shuffle([lost, ...shuffle(all.filter((x) => !l.includes(x))).slice(0, 3)]), i = await ask(a, `${grid(shuffle(l.filter((x) => x !== lost)))}刚才还有哪一样？`, o.map((y) => pic(y, 52)), o.length, 26); if (o[i] === lost) { const p = Math.round(10 - Math.min(6, (performance.now() - s) / 1000)); n += p; await say(a, `+${p}`, "", 500); } else await say(a, "不对", `少的是${pic(lost, 60, "margin-left:8px")}`, 1000);
  } return n;
};
const code: Fn = async (a) => {
  for (let len = 4; len < 11; len++) { const c = Array.from({ length: len }, () => ri(0, 9)).join(""); a.innerHTML = `<div class="tick" style="letter-spacing:6px;font-size:44px">${c}</div>`; await wait(900 + len * 260); let got = ""; const good = await new Promise<boolean>((ok) => { a.innerHTML = `<div style="width:100%"><div class="tick" data-o style="font-size:34px;height:52px;padding-top:6px">·</div><div class="grid" style="grid-template-columns:repeat(5,1fr);padding-top:4px">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((x) => `<button data-i="${x}" style="min-height:62px;font-size:30px">${x}</button>`).join("")}</div></div>`; a.onpointerdown = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined) return; got += i; snd("tick"); a.querySelector("[data-o]")!.textContent = got; if (c[got.length - 1] !== i) ok(false); else if (got.length === len) ok(true); }; }); a.onpointerdown = null; if (!good) { await say(a, "错了", c, 900); return len - 1; } } return 10;
};
/** 四轮，对手各有脾气：有样学样、老好人、老狐狸、最后一轮翻脸。 */
const betray: Fn = async (a, c) => {
  const f = c.foes[0], kind = ri(0, 3), log: [number, number][] = []; let me = 0, he = 0; for (let k = 0; k < 4; k++) {
    const last = log.at(-1), copy = last ? last[0] : +(R() < 0.8), foe = kind === 0 ? copy : kind === 1 ? +(R() < 0.85) : kind === 2 ? +(R() < 0.3) : k === 3 ? 0 : copy, mark = (w: 0 | 1) => log.map((q) => `<span style="color:${q[w] ? "#2f9e5b" : RED}">${q[w] ? "合作" : "背叛"}</span>`).join("　") || "还没选";
    const i = 1 - await ask(a, `<div style="font-size:19px">第 ${k + 1} 轮，共 4 轮</div><div style="display:flex;justify-content:center;gap:34px;margin-top:4px"><div>${face(0)}<b>${me}</b><div style="font-size:16px">${mark(0)}</div></div><div>${face(f.p)}<b>${he}</b><div style="font-size:16px">${mark(1)}</div></div></div>`, [`${pic("item:ally", 58, "margin-top:7px")}<br>合作`, `${pic("item:blame", 58, "margin-top:7px")}<br>背叛`], 2, 22), p = mindScores("betray", { 0: i, 1: foe }); log.push([i, foe]); me += p[0]; he += p[1];
    await say(a, i && foe ? "都合作" : !i && !foe ? "都背叛" : i ? "你被背叛了" : "你背叛了他", `你 +${p[0]}　${f.name} +${p[1]}`, 1100);
  } c.out[f.p] = he; return me;
};
const MINOR: Record<string, string> = { 火锅: "top:hotpot", 烧烤: "top:skewer", 猫: "猫", 狗: "狗", 咸豆花: "top:soy", 甜豆花: "top:sweet", 山里: "top:tree", 海边: "top:wave", 早起: "太阳", 熬夜: "top:moon" };
const minor: Fn = async (a, c) => {
  const seats = [0, ...c.foes.map((f) => f.p)], sum: Record<number, number> = {}; seats.forEach((p) => (sum[p] = 0)); for (const [k, q] of shuffle([["火锅", "烧烤"], ["猫", "狗"], ["咸豆花", "甜豆花"], ["山里", "海边"], ["早起", "熬夜"]]).slice(0, 3).entries()) {
    const pick: Record<number, number> = { 0: await ask(a, `<div style="font-size:18px">第 ${k + 1} 轮，共 3 轮。你有 ${sum[0]} 分</div>选人少的那边才得分`, q.map((t) => `${pic(MINOR[t], 78, "margin-top:7px")}<br>${t}`), 2, 26) }; c.foes.forEach((f) => (pick[f.p] = ri(0, 1))); const got = mindScores("minor", pick); seats.forEach((p) => (sum[p] += got[p]));
    a.innerHTML = `<div style="width:100%"><div style="display:flex">${q.map((t, i) => { const l = seats.filter((p) => pick[p] === i); return `<div style="flex:1;padding:0 8px${i ? ";border-left:3px solid var(--ink)" : ""}"><div style="font-size:26px">${pic(MINOR[t], 44)} ${t}</div><div style="min-height:104px">${l.map((p) => face(p, 46)).join("")}</div>${l.length ? `每人 +${got[l[0]]}` : "没人选"}</div>`; }).join("")}</div></div>`; await wait(1900);
  } for (const f of c.foes) c.out[f.p] = sum[f.p]; return sum[0];
};
const pass: Fn = async (a, c) => {
  const seats = [{ p: 0, name: "你" }, ...c.foes], held: Record<number, number> = {}; seats.forEach((q) => (held[q.p] = 0)); let i = ri(0, seats.length - 1), left = 9000 + R() * 11000, hold = 700 + R() * 1700, mine = 0, out = -1; /* 人少围成一圈，人多排成上下两排，名字才不会被挡住 */ const low = Math.floor(seats.length / 2), spot = (k: number) => { if (seats.length < 6) { const an = k / seats.length * Math.PI * 2 + Math.PI / 2; return [320 + Math.cos(an) * 250, 270 + Math.sin(an) * 135]; } const n = k < low ? low : seats.length - low, j = k < low ? k : k - low; return [n === 3 ? 90 + j * 230 : [75, 215, 425, 565][j], k < low ? 412 : 124]; }; const passOn = () => { let k = i; while (k === i) k = ri(0, seats.length - 1); i = k; hold = 500 + R() * 1900; mine = 0; snd("whoosh"); };
  await stage(a, (x, dt, t) => {
    const q = seats[i]; held[q.p] += dt; left -= dt; mine += dt; if (q.p && (hold -= dt) < 0) passOn(); if (left < 0) { out = seats[i].p; return true; } seats.forEach((s, k) => { const [cx, cy] = spot(k); if (k === i) pen(x, 20 + k, () => sh(E(cx, cy, 62, 62), YEL, 5, NOF)); spr(x, `head:${s.p}`, cx, cy + 46 * 1.05, 1.05); word(x, k === i && !s.p ? `点一下传出去 ${Math.round(held[0] / 100)}` : `${s.name} ${Math.round(held[s.p] / 100)}`, cx, cy + 78, 28, INK, PAPER); });
    const b = 1 + Math.sin(t / 90) * 0.08; spr(x, "bomb", 316, 278 + 54 * b, 1.1 * b);
  }, { down: () => { if (!seats[i].p && mine > 250) passOn(); } }, 60, 450); await say(a, "砰！", `在${out ? seats.find((s) => s.p === out)!.name : "你"}手里炸了`, 1100); held[out] = 0; for (const f of c.foes) c.out[f.p] = Math.round(held[f.p] / 100); return Math.round(held[0] / 100);
};
/** 对手有一个常去的方向，扑救时也会照你上次踢的方向猜。平手最多加赛两轮。 */
/** 球门、守门的人、球；x 都是离左边百分之几。 */
const net = (who: string, x: number, ball: number, low = 0) => `<div style="position:relative;width:max-content;margin:2px auto ${low}px">${pic("goal", 128)}<div style="position:absolute;bottom:0;left:${x}%;transform:translateX(-50%)">${pic(who, 92)}</div><div style="position:absolute;bottom:${-low}px;left:${ball}%;transform:translateX(-50%)">${pic("ball", 38)}</div></div>`;
const kick: Fn = async (a, c) => {
  const f = c.foes[0], D = ["左", "中", "右"], fav = ri(0, 2); let me = 0, he = 0, was = -1; for (let k = 0; k < 10; k++) {
    if (k >= 6 && k % 2 === 0 && me !== he) break; const mine = k % 2 === 0; const i = await ask(a, `${face(0)}<span style="font-size:32px">${me} 比 ${he}</span>${face(f.p)}<br>${k >= 6 ? "加赛，" : ""}${mine ? `你射门，${f.name}扑救` : `${f.name}射门，你来扑`}${net(`char:${mine ? f.p : 0}`, 50, 50, 12)}`, D, 3, 24), j = mine ? (was >= 0 && R() < 0.4 ? was : ri(0, 2)) : R() < 0.45 ? fav : ri(0, 2); if (mine) { was = i; if (i !== j) me++; } else if (i !== j) he++;
    await say(a, mine ? (i !== j ? "进了！" : "被扑出") : i !== j ? "丢球" : "扑到了！", `${net(`char:${mine ? f.p : 0}:up`, [22, 50, 78][mine ? j : i], [13, 60, 88][mine ? i : j])}${mine ? `${f.name}扑了${D[j]}边` : `他踢了${D[j]}边`}`, 1000);
    const left = 3 - Math.ceil((k + 1) / 2), hisLeft = 3 - Math.floor((k + 1) / 2); if (k < 6 && (me > he + hisLeft || he > me + left)) break;
  } c.out[f.p] = he; return me;
};
/** 有的人老实，有的人爱骗人，一场里不会变，看他前面说话算不算数。 */
const rps: Fn = async (a, c) => {
  const f = c.foes[0], N = ["石头", "剪刀", "布"], B = N.map((t) => `${pic(t, 50, "margin-top:7px")}<br>${t}`), liar = R() < 0.5 ? 0.15 : 0.75; let me = 0, he = 0, real1 = 0, fake = 0; for (let k = 0; k < 9 && me < 2 && he < 2; k++) {
    const t = await ask(a, `${face(0)}<span style="font-size:30px">${me} 比 ${he}</span>${face(f.p)}<br>先放句话：我要出……`, [...B, "不说"], 4), foil = t < 3 && R() < 0.4 ? (t + 2) % 3 : ri(0, 2), lie = R() < liar ? (foil + ri(1, 2)) % 3 : foil;
    const i = await ask(a, `${face(f.p)}${f.name}说：“我出${N[lie]}。”<br><span style="font-size:16px">${k ? `他前面说了 ${real1} 次真话、${fake} 次假话。` : ""}你真的出什么？</span>`, B, 3, 22), d = (foil - i + 3) % 3; if (lie === foil) real1++; else fake++; if (d === 1) me++; else if (d === 2) he++; await say(a, d === 1 ? "赢" : d ? "输" : "平", `${face(0)}${pic(N[i], 64)}　${pic(N[foil], 64)}${face(f.p)}<br>${lie === foil ? "他说的是真话" : "他骗你的"}`, 1200);
  } c.out[f.p] = he; return me;
};
const sealed: Fn = (a, c) => new Promise((ok) => { let v = 0; const paint = () => { a.innerHTML = `<div style="width:100%;padding:12px"><div style="display:flex;align-items:center;justify-content:center;gap:18px"><img src="${c.card}" alt="" style="height:128px"><div style="max-width:210px;font-size:16px">${c.prize}<div class="tick">${v}</div></div></div><div style="font-size:15px;color:#4d4757">你有 ${c.pt} 点券，没抢到不花钱</div><div class="row"><button data-i="-5">-5</button><button data-i="5">+5</button><button data-i="20">+20</button><button data-i="0" class="go">出价</button></div></div>`; }; paint(); a.onclick = (e) => { const i = (e.target as HTMLElement).dataset.i; if (i === undefined) return; if (i === "0") { a.onclick = null; ok(v); } else { v = clamp(v + +i, 0, c.pt); paint(); } }; });
/** 同一堆箱子轮流开。电脑算一下再开一个划不划算，每人胆子大小不同。 */
const chest: Fn = async (a, c) => {
  const seats = [{ p: 0, name: "你" }, ...c.foes].map((s) => ({ ...s, n: 0, st: 0, nerve: 0.6 + R() * 0.9 })), many = seats.length > 4, l = shuffle(many ? [-1, -1, -1, -1, -1, 1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6, 8] : [-1, -1, -1, 1, 2, 2, 3, 3, 4, 5, 6, 8]), seen: Record<number, boolean> = {}; let at = ri(0, seats.length - 1);
  const shut = () => l.map((_, i) => i).filter((i) => !seen[i]); const paint = (tip: string) => { const s = seats[at]; a.innerHTML = `<div style="width:100%"><div style="display:flex;justify-content:center;gap:4px;padding-top:4px">${seats.map((q, i) => `<div style="min-width:50px;padding:1px 3px;border-radius:12px;background:${i === at ? YEL : "none"};opacity:${q.st ? 0.5 : 1};font-size:15px;line-height:1.2">${pic(`head:${q.p}`, 32)}<br>${q.st === 1 ? "炸了" : q.st === 2 ? `收 ${q.n}` : q.n}</div>`).join("")}</div><div class="grid" style="grid-template-columns:repeat(${many ? 6 : 4},1fr);padding:5px 12px;gap:5px">${l.map((v, i) => `<button data-i="${i}" style="min-height:50px;padding:0;font-size:26px${seen[i] ? "" : ";border-image:none"}">${seen[i] ? (v < 0 ? pic("bomb", 38) : v) : pic("chest", 46)}</button>`).join("")}</div><div style="min-height:48px;font-size:18px">${s.p || !s.n ? tip : `<button class="go" data-i="99" style="font-size:18px;min-height:44px;padding:0 24px">收手，拿 ${s.n} 分</button>`}</div></div>`; };
  while (seats.some((s) => !s.st) && shut().some((i) => l[i] > 0)) {
    const s = seats[at]; if (s.st) { at = (at + 1) % seats.length; continue; } let i: number;
    if (!s.p) { paint("轮到你，挑一个箱子开"); i = await new Promise<number>((ok) => { a.onclick = (e) => { const k = (e.target as HTMLElement).dataset.i; if (k !== undefined && !seen[+k]) { a.onclick = null; ok(+k); } }; }); }
    else { paint(`轮到${s.name}`); await wait(many ? 420 : 620); const o = shut(), risk = o.filter((k) => l[k] < 0).length / o.length, top = Math.max(0, ...seats.filter((q) => q !== s).map((q) => q.n)), alone = seats.every((q) => q === s || q.st); i = s.n && ((alone && s.n > top) || risk * s.n > (1 - risk) * 3.6 * s.nerve) ? 99 : o[ri(0, o.length - 1)]; }
    if (i === 99) { s.st = 2; paint(`${s.name}收手了`); await wait(500); } else { seen[i] = true; if (l[i] < 0) { s.st = 1; s.n = 0; await say(a, "砰！", `${face(s.p)}${s.name}开到炸弹，清零出局`, 1000); } else { s.n += l[i]; snd("coin", l[i]); paint(""); await wait(s.p ? 380 : 260); } } at = (at + 1) % seats.length;
  } for (const s of seats) if (s.p) c.out[s.p] = s.n; return seats[0].n;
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
      by = s.p; talk = `${s.name}报：${n} 个 ${f}`; if (s.p) { a.innerHTML = big(`${n} 个 ${f}`, `${pic(`die:${f}`, 58)}<br>${face(s.p)}${s.name}报的`); await wait(seats.length > 4 ? 560 : 850); } do at = (at + 1) % seats.length; while (!dice[seats[at].p]);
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
      for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) { const p = st[i], q = st[j], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy); if (l > 0 && l < 48) { const nx = dx / l, ny = dy / l, v = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny; if (v > 0) { snd("stop"); p.vx -= v * nx; p.vy -= v * ny; q.vx += v * nx; q.vy += v * ny; } q.x = p.x + nx * 48; q.y = p.y + ny * 48; } }
      st.forEach((o, i) => { spr(x, i === k ? "stoneMe" : "stone", o.x, o.y, 1, 0, 40, 40, 40); }); word(x, go ? "" : "往后拉，松手弹出去", 320, 584, 27); if (go && st.every((o) => !o.vx && !o.vy)) still += dt; return still > 350;
    }, { down: (x, y) => { if (!go) { d0 = [x, y]; aim = [x, y]; } }, move: (x, y) => (aim = [x, y]), up: (x, y) => { if (!d0 || go) return; const dx = d0[0] - x, dy = d0[1] - y; if (Math.hypot(dx, dy) < 14) { d0 = null; return; } const s = Math.min(1, 210 / Math.hypot(dx, dy)) * 0.0047; me.vx = dx * s; me.vy = dy * s; go = true; snd("whoosh"); } });
  } for (const o of st) best = Math.min(best, Math.hypot(o.x - T[0], o.y - T[1])); return -Math.round(best);
};
const tug: Fn = async (a, c) => {
  const pull = 0.0052 + R() * 0.0038; let rope = 0, flash = 0, good = false, cool = 0; await stage(a, (x, dt, t) => {
    const p = Math.sin(t * (0.0042 + t / 9e6)); rope -= dt * pull * (1 + t / 15000); cool -= dt; flash -= dt; pen(x, 5, () => { sh(BOX(70, 420, 500, 46, 11), PAPER, 6); sh(BOX(270, 420, 100, 46), GRN, 4.6, NOF); }); { const X = 320 + p * 240; pen(x, 6, () => sh(L([X, 414], [X - 20, 378], [X + 20, 378]), flash > 0 ? (good ? GRN : RED) : YEL, 5, NOF)); pen(x, 7, () => ink(O([X, 412], [X, 474]), 7)); }
    const cx = 320 - rope * 2, sway = Math.sin(t / 160) * 0.05, step = Math.floor(t / 260) % 2 ? "l" : "r"; ground(x, 300); pen(x, 8, () => { ink(O([84, 226], [556, 226]), 15); ink(O([84, 226], [556, 226]), 8, "#e0ab78"); }); pen(x, 11, () => ink(O([320, 170], [320, 296]), 3, "#b9bcc9")); spr(x, "flag", cx, 238, 1.1, sway, 40, 50, 50); spr(x, `char:0:${step}`, 66, 300, 1.15, -0.12 + sway); spr(x, `char:${c.foes[0].p}:${step}`, 574, 300, 1.15, 0.12 + sway); word(x, "你", 66, 130, 32); word(x, c.foes[0].name, 574, 130, 32); (tug as { p?: number }).p = p; return Math.abs(rope) > 110 || t > 15000;
  }, { down: () => { if (cool > 0) return; cool = 200; good = Math.abs((tug as { p?: number }).p ?? 1) < 0.22; flash = 160; snd(good ? "hammer" : "no"); if (good) rope += 13; else rope -= 5; } }, 100, 400); const r = Math.round(clamp(rope, -110, 110)); c.out[c.foes[0].p] = -r; return r;
};
export const PLAY2: Partial<Record<MiniId, Fn>> = { coins, mole, balloon, dodge, pairs, needle, gun, shade, wire, gone, code, betray, minor, pass, kick, rps, sealed, chest, liar, curl, tug };
export const bot2: Partial<Record<MiniId, () => number>> = {
  coins: () => ri(9, 26), mole: () => ri(8, 21), balloon: () => [0, 1, 2].reduce((n) => { const want = ri(5, 13); return n + (want < 5 + Math.floor((R() + R()) * 8) ? want : 0); }, 0), dodge: () => Math.round((7 + g() * 18) * 10) / 10, pairs: () => -(13000 + g() * 17000), needle: () => Math.round(110 + g() * 170), gun: () => ri(7, 21), shade: () => ri(7, 16), wire: () => ri(5, 15), gone: () => [0, 1, 2].reduce((n) => n + (R() < 0.78 ? ri(5, 9) : 0), 0), code: () => ri(4, 8),
  betray: () => ri(10, 30), minor: () => ri(0, 5), pass: () => 0, kick: () => ri(0, 3), rps: () => ri(0, 2), sealed: () => ri(0, 9) * 5, chest: () => (R() < 0.42 ? 0 : ri(5, 17)), liar: () => ri(1, 3), curl: () => -Math.round(8 + g() * 100), tug: () => ri(-90, 90),
};
export const show2: Partial<Record<MiniId, (v: number) => string>> = {
  coins: (v) => `接到 ${v} 枚`, mole: (v) => `${v} 分`, balloon: (v) => `${v} 分`, dodge: (v) => `撑了 ${v} 秒`, pairs: (v) => `${(-v / 1000).toFixed(1)} 秒`, needle: (v) => `${v} 分`, gun: (v) => `${v} 分`, shade: (v) => `找到 ${v} 块`, wire: (v) => `拆了 ${v} 个`, gone: (v) => `${v} 分`, code: (v) => `记住 ${v} 位`,
  betray: (v) => `${v} 分`, minor: (v) => `${v} 分`, pass: (v) => (v ? `${v} 分` : "炸了"), kick: (v) => `进 ${v} 球`, rps: (v) => `赢 ${v} 局`, sealed: (v) => `出 ${v} 点券`, chest: (v) => (v ? `${v} 分` : "被炸"), liar: (v) => `剩 ${Math.floor(v)} 颗`, curl: (v) => `离中心 ${-v}`, tug: (v) => (v > 0 ? `拉过来 ${v}` : v ? `被拉走 ${-v}` : "没动"),
};
