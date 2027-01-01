import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RichRoom } from "../src/rt-rooms.ts";
import { apply, MINIS, botAct, botMini, cleanAction, diff, isTable, patch, viewFor, waiting, leader, seatAt, teamOf, teamSeats, autoTable, tableWaits, type State } from "../../../packages/rich-town/src/index.ts";

const dirs: string[] = [];
afterEach(() => { vi.useRealTimers(); for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });
function table(humans: number, bots: number, settings = {}) {
  vi.useFakeTimers(); vi.setSystemTime(1_000_000); const dir = mkdtempSync(join(tmpdir(), "rt-")); dirs.push(dir);
  const room = RichRoom.create("QRST", dir), seats = Array.from({ length: humans }, (_, i) => room.claim("玩家" + i)), P = seats.map((s) => room.me(s.token)!); room.save = () => {};
  P.forEach((p) => room.connections.set(p.id, 1)); room.addBots(bots); const seq = P.map(() => 0), act = (i: number, a: any) => room.action(P[i]!, ++seq[i]!, room.file.gameEpoch, a);
  P.forEach((_, i) => i && act(i, { type: "READY_LOBBY" })); act(0, { type: "SET", settings: { len: "short", ...settings } });
  // 每个人的网页只靠改动拼出自己的画面
  const views: State[] = []; let bytes = 0; room.onStep = (a, b) => P.forEach((_, i) => { const d = diff(viewFor(a, i), viewFor(b, i)), wire = d && JSON.parse(JSON.stringify(d)); bytes += JSON.stringify(d ?? 0).length; views[i] = patch(views[i]!, wire); });
  act(0, { type: "START" }); P.forEach((_, i) => (views[i] = room.full(i)!.view)); return { room, P, views, act, bytes: () => bytes };
}
const go = (ms: number) => vi.setSystemTime(Date.now() + ms);
/** 把局面推到底。play 决定真人怎么玩。 */
function run(t: ReturnType<typeof table>, play: (i: number) => void, max = 60_000) {
  let same = 0, was = -1; for (let k = 0; k < max && !t.room.file.state!.over; k++) { t.P.forEach((p, i) => { if (t.room.connections.has(p.id)) { t.room.caught(p, t.room.file.rev); play(i); } }); go(250); t.room.tick(); if (t.room.file.rev === was) same++; else same = 0; was = t.room.file.rev; if (same > 1200) throw Error("卡住：" + JSON.stringify(t.room.file.state!.pend)); }
  return t.room.file.state!;
}
function human(t: ReturnType<typeof table>) {
  return (i: number) => {
    const { room, P } = t, s = room.file.state!, d = s.pend; if (!d || s.over || !waiting(s).includes(i)) return; const tb = room.file.table;
    try {
      if (d.k === "mini" && d.who.includes(i)) { if (isTable(d.game)) { if (tb && (tb.g === "pass" || tb.g === "tug" ? Math.random() < 0.3 : tableWaits(tb).includes(i))) room.mini(P[i]!, autoTable(tb, i)); } else if (Math.random() < 0.03) room.mini(P[i]!, d.game === "sealed" ? 0 : botMini[d.game]()); }
      else room.play(P[i]!, room.file.rev, d.k === "mini" ? { a: "bet", bet: d.who[0] } : cleanAction(botAct(s, i)));
    } catch (e) { if (!/马上开始|太快|不在你手里|已经交过|等一下|比完/.test((e as Error).message)) throw e; }
  };
}
describe("大富翁联机房间", () => {
  it("两个真人两个电脑打完短局，每个人的画面和服务器一致", () => {
    const t = table(2, 2), s = run(t, human(t)); expect(s.over).toBe(true); t.views.forEach((v, i) => expect(v).toEqual(viewFor(s, i)));
    expect(t.bytes() / 2 / t.room.file.rev).toBeLessThan(1500);
  }, 60_000);
  it("八个人、第二张地图、角色技能、两人一队", () => { const t = table(3, 5, { map: 1, roles: true, team: true }), s = run(t, human(t)); expect(s.over).toBe(true); }, 90_000);
  it("一个人掉线、一个人一直不动，也能打完", () => { const t = table(3, 0), play = human(t); t.room.connections.delete(t.P[1]!.id); t.room.offline(t.P[1]!.id); const s = run(t, (i) => i === 0 && play(i)); expect(s.over).toBe(true); expect(t.room.snap().players[2]!.away).toBe(true); }, 90_000);
  it("电脑代走时说明原因；掉线的人回来知道替他走了几回合；全桌断线后先回来的人不会害别人被代走", () => {
    const set = () => { const t = table(2, 0), f = t.room.file, said: any[] = [], send = t.room.onStep; t.room.onStep = (a, b, ev, q) => { said.push(...ev.filter((x) => x.k === "auto")); send(a, b, ev, q); }; const p = f.state!.cur; f.state!.pend = { k: "act", p }; const pass = (ms: number) => { for (let i = 0; i < ms; i += 250) { go(250); t.P.forEach((x) => t.room.connections.has(x.id) && t.room.caught(x, f.rev)); t.room.tick(); } }; return { t, f, said, p, pass, who: t.P[p]! }; };
    const a = set(); a.pass(80_000); expect(a.said).toEqual([]); a.pass(12_000); expect(a.said).toMatchObject([{ p: a.p, text: "90 秒没动，电脑替他走这回合" }]); expect(a.t.room.snap().players[a.p]).toMatchObject({ away: true });
    const b = set(); b.t.room.connections.delete(b.who.id); b.t.room.offline(b.who.id); b.pass(20_000); expect(b.said).toEqual([]); b.pass(8000); expect(b.said[0].text).toContain("掉线了"); expect(b.t.room.snap().players[b.p]!.missed).toBe(1); b.t.room.connections.set(b.who.id, 1); b.t.room.caught(b.who, b.f.rev, true); expect(b.t.room.snap().players[b.p]!.missed).toBeUndefined();
    const c = set(); for (const x of c.t.P) { c.t.room.connections.delete(x.id); c.t.room.offline(x.id); } c.pass(60_000); expect(c.said).toEqual([]); const other = c.t.P[1 - c.p]!; c.t.room.connections.set(other.id, 1); c.pass(20_000); expect(c.said).toEqual([]);
  }, 30_000);
  it("没人在线就停住，回来接着玩", () => { const t = table(1, 1); t.room.connections.clear(); t.room.offline(t.P[0]!.id); const r = t.room.file.rev; for (let i = 0; i < 400; i++) { go(250); t.room.tick(); } expect(t.room.file.rev).toBe(r); }, 30_000);
  it("看不到别人的道具、秘密任务和随机种子", () => { const t = table(2, 0), v = t.room.full(0)!.view; expect(v.seed).toBe(0); expect(v.players[1]!.goal).toBe(""); expect(new Set(v.players[1]!.cards)).toEqual(new Set(["remote"])); expect(v.players[0]!.goal).not.toBe(""); expect(t.room.full(-1)!.view.players[0]!.goal).toBe(""); });
  it("坏数据进不来，不是自己的回合不能走", () => {
    const t = table(2, 0), s = t.room.file.state!, me = s.cur, bad = (x: unknown, i = me) => expect(() => t.room.play(t.P[i]!, t.room.file.rev, x)).toThrow();
    for (const x of [null, [], { a: "roll", dice: 7 }, { a: "roll", dice: "1" }, { a: "roll", dice: NaN }, { a: "stock", co: 0, n: 1.5 }, { a: "stock", co: "__proto__", n: 1 }, { a: "card", card: "constructor" }, { a: "sell", tile: "0" }]) bad(x); bad({ a: "roll", dice: 1 }, 1 - me);
    const before = JSON.stringify(s.players); expect(JSON.stringify(t.room.file.state!.players)).toBe(before);
  });
  it("交不可能的小游戏成绩会按最差算", () => {
    const t = table(2, 0), f = t.room.file; f.state!.pend = { k: "mini", p: -1, game: "coins", who: [0, 1], seed: 1, got: {}, bets: {}, all: true }; t.P.forEach((p) => t.room.caught(p, f.rev)); t.room.tick(); go(500); t.room.mini(t.P[0]!, 9999);
    expect((f.state!.pend as any).got[0]).toBe(0); expect(() => t.room.mini(t.P[0]!, 5)).toThrow("已经交过"); go(20_000); t.room.mini(t.P[1]!, 12); expect(f.state!.pend?.k).not.toBe("mini");
  });
  it("有人画面慢、或者之前被代走过，先打完的人成绩照样算数", () => {
    const set = () => { const t = table(3, 0), f = t.room.file; f.state!.pend = { k: "mini", p: -1, game: "mole", who: [0, 1, 2], seed: 1, got: {}, bets: {}, all: true }; (t.room as any).stepAt = (t.room as any).bornAt = Date.now(); (t.room as any).readyAt = 0; (t.room as any).acks.clear(); return { ...t, f }; };
    const pass = (t: ReturnType<typeof set>, ms: number) => { for (let i = 0; i < ms; i += 250) { go(250); t.room.tick(); } };
    const a = set(); a.room.caught(a.P[0]!, a.f.rev); a.room.caught(a.P[1]!, a.f.rev); pass(a, 5000); a.room.caught(a.P[2]!, a.f.rev); pass(a, 9750); a.room.mini(a.P[0]!, 20); expect((a.f.state!.pend as any).got[0]).toBe(20);
    const b = set(); b.P.forEach((p) => b.room.caught(p, b.f.rev)); (b.room as any).sleepy.add(b.P[0]!.id); pass(b, 9500); b.room.caught(b.P[0]!, b.f.rev, true); pass(b, 14_500); b.room.mini(b.P[0]!, 20); expect((b.f.state!.pend as any).got[0]).toBe(20);
  });
  it("六个人极限躲避：有人画面慢、有人中途说话，每个人撑了几秒就记几秒", () => {
    for (const slow of [0, 5000, 12_000]) {
      const t = table(6, 0), f = t.room.file, r = t.room as any; f.state!.pend = { k: "mini", p: -1, game: "dodge", who: [0, 1, 2, 3, 4, 5], seed: 1, got: {}, bets: {}, all: true }; r.stepAt = r.bornAt = Date.now(); r.readyAt = 0; r.acks.clear(); let end: any = null; t.room.onStep = (_a, _b, ev) => { end ??= ev.find((x) => x.k === "mini") ?? null; };
      const v = [8.4, 12.3, 9.1, 10.6, 11.2, 13], sent = new Set<number>(); for (let at = 100; at < 60_000 && !end; at += 100) { go(100); t.P.forEach((p, i) => (i < 5 || at >= slow) && t.room.caught(p, f.rev)); t.room.tick(); if (at === 6000) t.room.play(t.P[2]!, f.rev, { a: "say", text: "快点快点" }); v.forEach((x, i) => { if (!sent.has(i) && at >= 1500 + x * 1000 + (i === 5 ? slow : 0)) { sent.add(i); t.room.mini(t.P[i]!, x); } }); }
      expect(Object.values(end.scores)).toEqual(v); expect(end.rank[0]).toBe(5);
    }
  }, 60_000);
  it("每款自己比成绩的小游戏：真打出来的好成绩和差成绩都原样记下，名次也对", () => {
    // [成绩, 真人最快要花多少毫秒]；第三个人的画面慢 9 秒
    const real: Record<string, [number, number][]> = {
      color: [[-230, 6000], [-900, 9000]], draw: [[-190, 1300], [-9999, 300]], clock: [[-30, 5000], [-4000, 1100]], odd: [[-2500, 2500], [-39000, 5000]], order: [[-5200, 5200], [-40540, 5500]], count: [[-0.05, 7000], [-7.2, 12000]],
      lights: [[9, 30000], [3, 2600]], stack: [[30, 20000], [2, 1200]], stopgo: [[110, 14000], [0, 14000]], coins: [[38, 14000], [0, 14000]], mole: [[34, 14000], [20, 14000]], balloon: [[45, 9000], [0, 4000]], dodge: [[30, 30000], [1.2, 1200]],
      pairs: [[-9000, 9000], [-70000, 70000]], needle: [[300, 3200], [0, 3000]], gun: [[27, 9000], [0, 9000]], shade: [[30, 18000], [0, 18000]], wire: [[25, 16000], [0, 900]], gone: [[30, 10000], [0, 11000]], curl: [[0, 6000], [-400, 5000]],
    };
    for (const m of MINIS) {
      if (isTable(m.id) || m.mind) continue; expect(real[m.id], m.name).toBeTruthy();
      const t = table(3, 0), f = t.room.file, r = t.room as any; f.state!.pend = { k: "mini", p: -1, game: m.id, who: [0, 1, 2], seed: 1, got: {}, bets: {}, all: true }; r.stepAt = r.bornAt = Date.now(); r.readyAt = 0; r.acks.clear();
      let end: any = null; t.room.onStep = (_a, _b, ev) => { end ??= ev.find((x) => x.k === "mini") ?? null; };
      const due = [[0, ...real[m.id]![0]!], [1, ...real[m.id]![1]!]].sort((a, b) => a[2]! - b[2]!); let at = 0; const to = (ms: number) => { while (at < ms) { go(250); at += 250; t.room.caught(t.P[0]!, f.rev); t.room.caught(t.P[1]!, f.rev); if (at >= 9000) t.room.caught(t.P[2]!, f.rev); t.room.tick(); } };
      for (const [i, v, ms] of due) { to(ms! + 750); t.room.mini(t.P[i!]!, v); if (f.state!.pend?.k === "mini") expect((f.state!.pend as any).got[i!], m.name).toBe(v); }
      to(at + 9500); if (f.state!.pend?.k === "mini") t.room.mini(t.P[2]!, real[m.id]![1]![0]); expect(end, m.name).toBeTruthy(); expect(end.scores[0], m.name).toBe(real[m.id]![0]![0]); expect(end.scores[1], m.name).toBe(real[m.id]![1]![0]); expect(end.rank[0], m.name).toBe(0); expect(end.prize[1], m.name).toBe(end.prize[2]); expect(end.prize[0]).toBeGreaterThan(end.prize[1]);
    }
  }, 60_000);
  it("一起选的小游戏：选好以后掉线，不会被改掉", () => {
    const t = table(3, 0), f = t.room.file; f.state!.pend = { k: "mini", p: -1, game: "unique", who: [0, 1, 2], seed: 1, got: {}, bets: {}, all: true }; let end: any = null; t.room.onStep = (_a, _b, ev) => { end ??= ev.find((x) => x.k === "mini") ?? null; };
    t.P.forEach((p) => t.room.caught(p, f.rev)); t.room.tick(); t.room.mini(t.P[0]!, 7); t.room.connections.delete(t.P[0]!.id); t.room.offline(t.P[0]!.id); for (let i = 0; i < 80; i++) { go(250); t.room.tick(); } t.room.mini(t.P[1]!, 8); t.room.mini(t.P[2]!, 8); expect(end.scores).toEqual({ 0: 93, 1: 0, 2: 0 });
  });
  it("自己选队友：选了的在一起，没选的补位，满了进不去", () => {
    const t = table(4, 2, { team: true }), f = t.room.file; f.state = null; t.act(0, { type: "TEAM", team: 1 }); t.act(1, { type: "TEAM", team: 1 }); const no = (i: number, a: object, why: string) => expect(() => t.room.action(t.room.file.players[i]!, t.room.file.seq[t.P[i]!.id]! + 1, t.room.file.gameEpoch, a as never)).toThrow(why);
    const bots = f.players.filter((p) => p.bot).map((p) => p.id); t.act(0, { type: "TEAM", team: 2, target: bots[0] }); t.act(0, { type: "TEAM", team: 2, target: bots[1] }); t.act(3, { type: "TEAM", team: 2 }); expect(t.room.snap().players.map((p) => p.team)).toEqual([1, 1, undefined, 2, undefined, 2]);
    no(2, { type: "TEAM", team: 1 }, "满了"); no(2, { type: "TEAM", team: 3 }, "没有这一队"); no(2, { type: "TEAM", team: 0, target: f.players[4]!.id }, "只能给自己"); no(0, { type: "TEAM", team: 0, target: f.players[2]!.id }, "只能给自己");
    expect(teamSeats([1, 1, undefined, 2, undefined, 2])).toEqual([1, 1, 0, 2, 0, 2]); expect(teamSeats([undefined, undefined, undefined, undefined])).toEqual([0, 1, 0, 1]); expect(teamSeats([3, 0, 0, 0])).toEqual([1, 0, 0, 1]);
  });
  it("按选好的队开局：座位不变，两队轮着走，打得完，队友名次挨着", () => {
    const t = table(4, 0), f = t.room.file; f.state = null; t.act(0, { type: "SET", settings: { team: true } }); t.act(0, { type: "TEAM", team: 1 }); t.act(1, { type: "TEAM", team: 1 }); const ids = f.players.map((p) => p.id); t.act(0, { type: "START" }); const s = f.state! as State; expect(f.players.map((p) => p.id)).toEqual(ids);
    expect([0, 1, 2, 3].map((p) => teamOf(s, p))).toEqual([1, 1, 0, 0]); expect([0, 1, 2, 3].map((k) => teamOf(s, seatAt(s, k)))).toEqual([0, 1, 0, 1]); t.P.forEach((_, i) => (t.views[i] = t.room.full(i)!.view)); expect(run(t, human(t)).over).toBe(true); const r = leader(f.state! as State); expect(teamOf(s, r[0]!)).toBe(teamOf(s, r[1]!));
  }, 60_000);
  it("每款小游戏在联机房间里都能比完", () => {
    for (const m of MINIS) { const t = table(2, m.all ? 1 : 0), f = t.room.file, who = m.all ? [0, 1, 2] : [0, 1]; f.state!.pend = { k: "mini", p: -1, game: m.id, who, seed: 7, got: {}, bets: {}, all: m.all, ...(m.id === "sealed" ? { prize: "car" as const } : {}) }; const play = human(t);
      let n = 0; while (f.state!.pend?.k === "mini" && n++ < 1500) { t.P.forEach((p, i) => { t.room.caught(p, f.rev); play(i); }); go(250); t.room.tick(); } expect(n, m.name).toBeLessThan(1500); }
  }, 60_000);
  it("自己选人物：一人一个，能取消，开局用上；初始资金只能选给出的几档", () => {
    const t = table(3, 1), P = (i: number) => t.room.file.players[i]!, go = (i: number, a: object) => t.room.action(P(i), t.room.file.seq[P(i).id]! + 1, t.room.file.gameEpoch, a as any), no = (i: number, a: object, why: string) => expect(() => go(i, a)).toThrow(why); t.room.file.state = null;
    go(0, { type: "LOOK", look: 5 }); no(1, { type: "LOOK", look: 5 }, "已经被别人选了"); no(1, { type: "LOOK", look: 12 }, "没有这个人物"); no(1, { type: "LOOK", look: "1" }, "没有这个人物"); go(0, { type: "LOOK", look: 2 }); go(1, { type: "LOOK", look: 5 }); go(2, { type: "LOOK", look: 7 }); go(2, { type: "LOOK", look: null });
    expect(t.room.snap().players.map((p) => p.look)).toEqual([2, 5, undefined, undefined]); no(0, { type: "SET", settings: { cash: 12345 } }, "设置无效"); no(1, { type: "SET", settings: { cash: 20000 } }, "只有房主"); go(0, { type: "SET", settings: { cash: 20000, roles: true, exact: true } });
    go(0, { type: "START" }); const s = t.room.file.state!; expect(s.looks!.slice(0, 2)).toEqual([2, 5]); expect(new Set(s.looks).size).toBe(4); expect(s.players.every((P) => P.cash === 20000)).toBe(true); expect(s.mode.exact).toBe(true); no(0, { type: "LOOK", look: 1 }, "已经开始");
  });
});

it("抢先达标的金额同步到客人和对局，不能低于或等于开局资产", () => {
  const { room, P, views } = table(2, 0, { end: "goal", cash: 10000, target: 34567 });
  expect(room.snap(P[1]!.token).settings.target).toBe(34567);
  expect(views[1]!.mode.target).toBe(34567);
  for (const target of [10000, -1, 10001.5, "30000", Number.MAX_SAFE_INTEGER + 1])
    expect(() => table(2, 0, { end: "goal", cash: 10000, target })).toThrow(/达标金额/);
  expect(() => table(4, 0, { end: "goal", team: true, cash: 10000, target: 20000 })).toThrow(/达标金额/);
});

it("随身载具商店默认关闭，房主开启后同步客人和游戏", () => {
  expect(table(2,0).views[0]!.mode.garage).toBe(false);
  const { room, P, views } = table(2,0,{garage:true});
  expect(room.snap(P[1]!.token).settings.garage).toBe(true);
  expect(views[1]!.mode.garage).toBe(true);
  expect(()=>table(2,0,{garage:"yes"})).toThrow(/设置无效/);
});

it("自定义 200 轮覆盖短局预设，客人同步，第 200 轮结束才按总资产结算", () => {
  const {room, P, views}=table(2,0,{end:"round",rounds:200});
  expect(room.snap(P[1]!.token).settings.rounds).toBe(200);
  expect(views[1]!.rounds).toBe(200);
  const s=room.file.state!;
  // 两人都跳过时，一条命令可以推进多轮，按引擎事件计数。
  const rounds=new Set<number>([1]);
  for (let step=0;!s.over && step<30000;step++){
    expect(s.round).toBeLessThan(200);
    const p=waiting(s)[0]!;
    expect(apply(s,p,botAct(s,p))).toBeNull();
    for(const e of s.ev) if(e.k==="round")rounds.add(Number(e.n));
  }
  expect(rounds.size).toBe(200);
  expect(s.round).toBe(200);
  expect(s.over).toBe(true);
  expect(s.ev.find(e=>e.k==="over")?.rank).toEqual(leader(s));
});
it("轮数校验、预设与其他胜利模式互不干扰", () => {
  for(const rounds of [0,-1,1.5,"200",1000])
    expect(()=>table(2,0,{rounds})).toThrow(/轮数/);
  for(const rounds of [1,999])expect(table(2,0,{rounds}).views[0]!.rounds).toBe(rounds);
  for(const end of ["goal","knock"])expect(table(2,0,{end,rounds:200,len:"normal"}).views[0]!.rounds).toBe(65);
});

describe("大富翁最终战报（#6105）",()=>{
 for(const end of ["round","goal","knock"])for(const team of [false,true])it(end+" / "+(team?"组队":"个人")+"：只向终局的本桌玩家提供可重复读取的最终记录",()=>{
  const t=table(2,team?2:0,{end,team,rounds:1});
  const token=t.P[0].token, f=t.room.file;
  expect(t.room.snap(token).settlement).toBeUndefined();
  const state=f.state!;
  // Table-flow is covered by live-play tests above. Here pin the boundary and test each UI ruleset.
  state.over=true;state.players[1].cash+=23;state.players[1].stat.rent=77;
  state.goals=[1];state.awards=[{p:1,name:"收租达人",text:"本局称号"}];
  const result=t.room.snap(token).settlement!;
  expect(result.mode).toBe({round:"比总资产",goal:"抢先达标",knock:"破产出局"}[end]);expect(result.team).toBe(team);
  expect(result.rows.map(p=>p.seat)).toEqual(leader(state));
  expect(result.rows.find(p=>p.seat===1)).toMatchObject({name:"玩家1",rent:77,done:true,awards:["收租达人"]});
  expect(t.room.snap().settlement).toBeUndefined();expect(t.room.snap("invalid").settlement).toBeUndefined();
  expect(t.room.snap(t.P[1].token).settlement).toEqual(result);expect(t.room.snap(token).settlement?.id).toBe(result.id);
  expect(JSON.stringify(result)).not.toContain(token);
  t.act(0,{type:"REMATCH"});expect(t.room.snap(token).settlement).toBeUndefined();expect(result.rows).toHaveLength(team?4:2);
  // Miss the result, return only after the host reset and process was restarted.
  const restored=new RichRoom(structuredClone(f),t.room.dir);
  expect(restored.snap(t.P[1].token,true)).toMatchObject({settlementSeat:1,settlement:{id:result.id}});
  expect(restored.snap(undefined,true).settlement).toBeUndefined();
  const newSeat=restored.claim("后来的人");expect(restored.snap(newSeat.token,true).settlement).toBeUndefined();
 });
});
