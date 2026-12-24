// 联机时八款直接交手的小游戏：规则和裁判在服务器（src/table.ts），这里只负责画出来、把自己的选择交上去。
import { MINOR_PAIRS, TUG, liarTotal, tugAt, type MiniId, type Note, type Table } from "../src/index.ts";
import { BOX, E, GRN, INK, L, O, ORG, PAPER, RED, YEL, ink, pen, pic, sh, spr, word } from "./doodle.ts";
import { MINOR, NOF, ask, big, face, ground, net, stage } from "./minis2.ts";
import { snd } from "./sound.ts";
export interface Seat { /** 自己的座位；旁观是 -1 */ me: number; name: (p: number) => string; get: () => Table | null; /** 最新一份是多久以前收到的 */ age: () => number; send: (x: number) => Promise<unknown>; /** 等到服务器发来新的一份 */ next: () => Promise<void>; live: () => boolean; speed: () => number }
const D = ["左", "中", "右"], N = ["石头", "剪刀", "布"];
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** 上面一排：谁几分，轮到谁就垫黄底。 */
const heads = (t: Table, c: Seat, now = -1, val: (p: number) => string = (p) => `${t.sum[p]}`, out: (p: number) => boolean = () => false) => `<div style="display:flex;justify-content:center;gap:4px;padding-top:5px">${t.seats.map((p) => `<div style="min-width:56px;max-width:96px;overflow:hidden;white-space:nowrap;padding:1px 4px;border-radius:12px;background:${p === now ? YEL : "none"};opacity:${out(p) ? 0.5 : 1};font-size:15px;line-height:1.2">${pic(`head:${p}`, 34)}<br>${c.name(p)}<br>${val(p)}</div>`).join("")}</div>`;
/** 自己在左边；旁观就按座位来。 */
const pair = (t: Table, c: Seat) => (t.seats[1] === c.me ? [t.seats[1], t.seats[0]] : t.seats);
const hold = (a: HTMLElement, top: string, sub: string) => { a.onclick = null; a.innerHTML = `<div style="width:100%">${top}<div style="padding:14px 12px 0;font-size:24px">${sub}</div></div>`; };

export async function playTable(g: MiniId, a: HTMLElement, c: Seat) {
  let seen = c.get()?.notes.length ?? 0;
  if (g === "pass" || g === "tug") { await (g === "pass" ? pass : tug)(a, c); if (!c.live()) return; } else {
    for (;;) {
      const t = c.get(); if (!t || !c.live()) return;
      if (t.notes.length > seen) { a.onclick = null; await tell(a, t, t.notes[seen++], c); continue; }
      if (t.over) break; paint(a, t, c); await c.next();
    }
  }
  const t = c.get(); if (!t || t.g === "pass" && t.notes.length <= seen) return; if (t.g === "pass") { const n = t.notes[seen]; if (n.k === "bang") { snd("boom"); a.innerHTML = big("砰！", `在${c.name(n.p)}手里炸了`); } } else hold(a, heads(t, c), "比完了");
}
/** 等人选的时候画什么。 */
function paint(a: HTMLElement, t: Table, c: Seat) {
  const mine = t.seats.includes(c.me), done = c.me in t.pick, [x, y] = pair(t, c), left = t.seats.filter((p) => !(p in t.pick)).map(c.name).join("、"), late = done ? `选好了，等${left}` : `等${left}`;
  const go = (top: string, l: string[], v: (i: number) => number, cols = 2, size = 18) => { void ask(a, top, l, cols, size).then((i) => { a.querySelectorAll("button").forEach((b, k) => { b.disabled = k !== i; }); void c.send(v(i)); }); };
  if (t.g === "betray") {
    const mark = (p: number) => t.notes.map((n) => (n.k === "round" ? `<span style="color:${n.pick[p] ? "#2f9e5b" : RED}">${n.pick[p] ? "合作" : "背叛"}</span>` : "")).join("　") || "还没选";
    const top = `<div style="font-size:19px">第 ${t.round + 1} 轮，共 4 轮</div><div style="display:flex;justify-content:center;gap:34px;margin-top:4px">${[x, y].map((p) => `<div>${face(p)}<b>${t.sum[p]}</b><div style="font-size:15px">${c.name(p)}</div><div style="font-size:16px">${mark(p)}</div></div>`).join("")}</div>`;
    if (mine && !done) go(top, [`${pic("item:ally", 58, "margin-top:7px")}<br>合作`, `${pic("item:blame", 58, "margin-top:7px")}<br>背叛`], (i) => 1 - i, 2, 22); else hold(a, `<div style="padding:10px 12px 0">${top}</div>`, late);
  } else if (t.g === "minor") {
    const q = MINOR_PAIRS[t.ask![t.round]], top = `<div style="font-size:18px">第 ${t.round + 1} 轮，共 3 轮${mine ? `。你有 ${t.sum[c.me]} 分` : ""}</div>选人少的那边才得分`;
    if (mine && !done) go(top, q.map((k) => `${pic(MINOR[k], 78, "margin-top:7px")}<br>${k}`), (i) => i, 2, 26); else hold(a, `${heads(t, c)}<div style="padding:6px 12px 0">${q.map((k) => `${pic(MINOR[k], 64)} ${k}`).join("　")}</div>`, late);
  } else if (t.g === "kick") {
    const by = t.seats[t.round % 2], to = t.seats[1 - t.round % 2], top = `${face(x)}<span style="font-size:32px">${t.sum[x]} 比 ${t.sum[y]}</span>${face(y)}<br>${t.round >= 6 ? "加赛，" : ""}${c.name(by)}射门，${c.name(to)}来扑${net(`char:${to}`, 50, 50, 5)}`;
    if (mine && !done) go(top, D, (i) => i, 3, 24); else hold(a, `<div style="padding:10px 12px 0">${top}</div>`, late);
  } else if (t.g === "rps") {
    const l = N.map((k) => `${pic(k, 50, "margin-top:7px")}<br>${k}`), score = `${face(x)}<span style="font-size:30px">${t.sum[x]} 比 ${t.sum[y]}</span>${face(y)}`, said = (p: number) => (t.say![p] === 3 ? `${c.name(p)}什么也没说` : `${c.name(p)}说：“我出${N[t.say![p]]}”`);
    let real = 0, fake = 0; for (const n of t.notes) if (n.k === "rps" && n.say[y] < 3) if (n.say[y] === n.real[y]) real++; else fake++;
    if (!t.say) { if (mine && !done) go(`${score}<br>先放句话：我要出……`, [...l, "不说"], (i) => i, 4); else hold(a, `<div style="padding:10px 12px 0">${score}</div>`, done ? late : `${left}还没放话`); }
    else if (mine && !done) go(`${face(y)}${said(y)}<br><span style="font-size:16px">${real + fake ? `前面说了 ${real} 次真话、${fake} 次假话。` : ""}你真的出什么？</span>`, l, (i) => i, 3, 22); else hold(a, `<div style="padding:10px 12px 0">${score}<br>${mine ? "" : `${said(x)}<br>${said(y)}`}</div>`, late);
  } else if (t.g === "chest") chest(a, t, c); else if (t.g === "liar") liar(a, t, c, go);
}
function chest(a: HTMLElement, t: Table, c: Seat) {
  const p = t.seats[t.at], mine = p === c.me && !t.over, many = t.box!.length > 12;
  a.innerHTML = `<div style="width:100%">${heads(t, c, t.over ? -1 : p, (q) => (t.stop![q] === 1 ? "炸了" : t.stop![q] === 2 ? `收 ${t.sum[q]}` : `${t.sum[q]}`), (q) => !!t.stop![q])}<div class="grid" style="grid-template-columns:repeat(${many ? 6 : 4},1fr);padding:4px 12px;gap:4px">${t.box!.map((v, i) => `<button data-i="${i}" style="min-height:${many ? 44 : 46}px;padding:0;font-size:26px${t.seen![i] ? "" : ";border-image:none"}">${v !== null ? (v < 0 ? pic("bomb", 36) : v) : pic("chest", 42)}</button>`).join("")}</div><div style="min-height:44px;font-size:18px">${mine ? (t.sum[p] ? `<button class="go" data-i="99" style="font-size:18px;min-height:42px;padding:0 24px">收手，拿 ${t.sum[p]} 分</button>` : "轮到你，挑一个箱子开") : `轮到${c.name(p)}`}</div></div>`;
  a.onclick = !mine ? null : (e) => { const k = (e.target as HTMLElement).closest<HTMLElement>("[data-i]")?.dataset.i; if (k !== undefined && !t.seen![+k]) { a.onclick = null; snd("tap"); void c.send(+k); } };
}
function liar(a: HTMLElement, t: Table, c: Seat, go: (top: string, l: string[], v: (i: number) => number, cols: number, size: number) => void) {
  const p = t.seats[t.at], b = t.bid!, total = liarTotal(t), my = t.hand![c.me] ?? [], have = (f: number) => my.filter((x) => x === f).length, talk = b.n ? `${c.name(b.by)}报：${b.n} 个 ${b.f}` : "";
  const head = `${heads(t, c, p, (q) => (t.dice![q] ? "●".repeat(t.dice![q]) : "没了"), (q) => !t.dice![q])}<div style="font-size:15px;margin-top:3px">第 ${t.round + 1} 轮，全场 ${total} 颗${my.length ? `。你的骰子：${my.map((x) => pic(`die:${x}`, 34, "margin:0 2px")).join("")}` : ""}</div>`;
  if (p !== c.me) { hold(a, head, `${talk ? `${talk} ${pic(`die:${b.f}`, 40)}<br>` : ""}轮到${c.name(p)}`); return; }
  const opt: [number, number][] = []; for (let n = Math.max(1, b.n); n <= Math.min(total, Math.max(1, b.n) + 2); n++) for (let f = 1; f <= 6; f++) if (n > b.n || (n === b.n && f > b.f)) opt.push([n, f]);
  const o = opt.sort((u, v) => have(v[1]) - have(u[1]) || u[0] - v[0]).slice(0, b.n ? 7 : 8).sort((u, v) => u[0] - v[0] || u[1] - v[1]); go(`${head}<div style="font-size:17px;margin-top:2px">${talk ? `${talk}。加码，或者开他` : "你先报，全场至少有几个几"}</div>`, [...o.map((u) => `${u[0]} 个 ${u[1]}`), ...(b.n ? ["开！"] : [])], (i) => (i === o.length ? 0 : o[i][0] * 10 + o[i][1]), 4, 16);
}
/** 亮出结果的那一下。 */
async function tell(a: HTMLElement, t: Table, n: Note, c: Seat) {
  const show = async (h: string, s: string, sound: Parameters<typeof snd>[0], ms = 1600) => { snd(sound); a.innerHTML = big(h, s); await wait(ms * c.speed()); }, mine = (p: number) => p === c.me;
  if (n.k === "round" && t.g === "betray") { const [x, y] = pair(t, c), i = n.pick[x], j = n.pick[y]; await show(i && j ? "都合作" : !i && !j ? "都背叛" : `${c.name(i ? y : x)}背叛了`, `${c.name(x)} +${n.got[x]}　${c.name(y)} +${n.got[y]}`, i && j ? "yes" : "no"); }
  else if (n.k === "round") { const q = MINOR_PAIRS[t.ask![t.notes.indexOf(n)]]; snd("pop"); a.innerHTML = `<div style="width:100%"><div style="display:flex">${q.map((k, i) => { const l = t.seats.filter((p) => n.pick[p] === i); return `<div style="flex:1;padding:0 8px${i ? ";border-left:3px solid var(--ink)" : ""}"><div style="font-size:26px">${pic(MINOR[k], 44)} ${k}</div><div style="min-height:104px">${l.map((p) => face(p, 46)).join("")}</div>${l.length ? `每人 +${n.got[l[0]]}` : "没人选"}</div>`; }).join("")}</div></div>`; await wait(1700 * c.speed()); }
  else if (n.k === "kick") await show(n.goal ? "进了！" : "扑到了！", `${net(`char:${n.to}:up`, [22, 50, 78][n.dive], [13, 60, 88][n.shot])}${c.name(n.by)}踢${D[n.shot]}边，${c.name(n.to)}扑${D[n.dive]}边`, n.goal !== mine(n.to) ? "yes" : "no");
  else if (n.k === "rps") { const [x, y] = pair(t, c), truth = (p: number) => (n.say[p] === 3 ? "" : `${c.name(p)}${n.say[p] === n.real[p] ? "说的是真话" : "骗人的"}`); await show(n.win < 0 ? "平" : `${c.name(n.win)}赢`, `${face(x)}${pic(N[n.real[x]], 64)}　${pic(N[n.real[y]], 64)}${face(y)}<br>${[truth(x), truth(y)].filter(Boolean).join("，")}`, n.win < 0 ? "pop" : mine(n.win) ? "yes" : "no"); }
  else if (n.k === "open") { if (n.v < 0) await show("砰！", `${face(n.p)}${c.name(n.p)}开到炸弹，清零出局`, "boom", 900); else { chest(a, t, c); snd("coin", n.v); await wait(260 * c.speed()); } }
  else if (n.k === "stop") { snd("pop"); await show("收手", `${face(n.p)}${c.name(n.p)}带走 ${n.n} 分`, "pop", 700); }
  else if (n.k === "call") await show(`有 ${n.real} 个 ${n.f}`, `${pic(`die:${n.f}`, 58)}<br>${c.name(n.p)}开了${c.name(n.by)}的“${n.n} 个 ${n.f}”，${c.name(n.lose)}掉一颗`, mine(n.lose) ? "no" : "pop", 1900);
}
/** 炸弹在谁手里由服务器说了算；点一下就传出去。 */
const pass = async (a: HTMLElement, c: Seat) => {
  let was = -1, sent = -1; const spot = (k: number, n: number) => { if (n < 6) { const an = k / n * Math.PI * 2 + Math.PI / 2; return [320 + Math.cos(an) * 250, 270 + Math.sin(an) * 135]; } const low = Math.floor(n / 2), m = k < low ? low : n - low, j = k < low ? k : k - low; return [m === 3 ? 90 + j * 230 : [75, 215, 425, 565][j], k < low ? 412 : 124]; };
  await stage(a, (x, _dt, tm) => {
    const t = c.get(); if (!t || !c.live() || t.over) return true; const p = t.seats[t.at], on = (t.since ?? 0) + c.age(); if (was !== t.no) { if (was >= 0) snd("whoosh"); was = t.no; }
    t.seats.forEach((q, k) => { const [cx, cy] = spot(k, t.seats.length), n = Math.round((t.sum[q] + (q === p ? Math.max(0, on) : 0)) / 100); if (q === p && on >= 0) pen(x, 20 + k, () => sh(E(cx, cy, 62, 62), YEL, 5, NOF)); spr(x, `head:${q}`, cx, cy + 46 * 1.05, 1.05); word(x, on >= 0 && q === p && q === c.me ? `点一下传出去 ${n}` : `${c.name(q)} ${n}`, cx, cy + 78, 28, INK, PAPER); });
    const b = 1 + Math.sin(tm / 90) * 0.08; if (on < 0) word(x, `${Math.ceil(-on / 1000)}`, 320, 270, 70, RED, PAPER); else spr(x, "bomb", 316, 278 + 54 * b, 1.1 * b);
  }, { down: () => { const t = c.get(); if (t && t.seats[t.at] === c.me && (t.since ?? 0) + c.age() > 220 && sent !== t.no) { const n = sent = t.no; /* 没传成就还能再点 */ void c.send(1).then(() => { if (c.get()?.no === n) sent = -1; }); } } }, 60, 450);
};
/** 拔河：绳子的位置听服务器的，自己点对没有当场就有反应。 */
const tug = async (a: HTMLElement, c: Seat) => {
  let rope = 0, flash = 0, good = false, cool = 0, at = 0, left = 0, best = Infinity, over = 0, hit = 0; const clock = () => performance.now();
  await stage(a, (x, dt) => {
    const t = c.get(); if (!t || !c.live() || t.over) return true; /* 每条消息在路上的时间不一样，照最快到的那条算，箭头才不会往回跳 */ const e = clock() - c.age() + (t.end ?? 0); if (!over) over = e; best = Math.min(best, e); over += (best - over) * Math.min(1, dt / 400); left = over - clock(); const [l, r] = pair(t, c), run = TUG.ms - left, to = (l === t.seats[0] ? 1 : -1) * t.rope!; rope += (to - rope) * Math.min(1, dt / 90); cool -= dt; flash -= dt; at = tugAt(run);
    if (c.me === l) { pen(x, 5, () => { sh(BOX(70, 420, 500, 46, 11), PAPER, 6); sh(BOX(320 - TUG.half * 240, 420, TUG.half * 480, 46), GRN, 4.6, NOF); }); const X = 320 + at * 240; pen(x, 6, () => sh(L([X, 414], [X - 20, 378], [X + 20, 378]), YEL, 5, NOF)); /* 按在哪就在哪留个记号，不然箭头走开了看不懂对错 */ if (flash > 0) { const Y = 320 + hit * 240; pen(x, 8, () => ink(O([Y, 424], [Y, 462]), 12, good ? "#fff" : RED)); } pen(x, 7, () => ink(O([X, 412], [X, 474]), 7)); word(x, flash > 0 ? (good ? "拉过来了！" : "没进绿区，退一点") : "箭头进绿区时点", 320, 358, 26, flash > 0 ? (good ? "#1f7a45" : RED) : INK, PAPER); }
    const cx = 320 - rope * 2, sway = Math.sin(run / 160) * 0.05, step = Math.floor(run / 260) % 2 ? "l" : "r"; ground(x, 300); pen(x, 8, () => { ink(O([84, 226], [556, 226]), 15); ink(O([84, 226], [556, 226]), 8, "#e0ab78"); }); pen(x, 11, () => ink(O([320, 170], [320, 296]), 3, "#b9bcc9")); spr(x, "flag", cx, 238, 1.1, sway, 40, 50, 50); spr(x, `char:${l}:${step}`, 66, 300, 1.15, -0.12 + sway); spr(x, `char:${r}:${step}`, 574, 300, 1.15, 0.12 + sway); word(x, c.name(l), 90, 130, 30); word(x, c.name(r), 550, 130, 30); if (run < 0) word(x, `${Math.ceil(-run / 1000)}`, 320, 130, 60, ORG, PAPER); else word(x, `${Math.max(0, Math.ceil(left / 1000))} 秒`, 320, 130, 26);
  }, { down: () => { const t = c.get(); if (!t || !t.seats.includes(c.me) || cool > 0 || left > TUG.ms || left <= 0) return; cool = 200; good = Math.abs(at) < TUG.half; hit = at; flash = 420; snd(good ? "hammer" : "no"); void c.send(good ? 1 : 0); } }, 100, 400);
};
