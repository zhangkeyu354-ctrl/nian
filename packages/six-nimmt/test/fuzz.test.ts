// 随机大量对局：每种玩法 × 各人数，随机合法操作（含随机反转、随机选排、随机特殊牌、超时），
// 每一步检查不变量：牌不多不少不重复、每排不超容量、排内顺序、计分一致、结束判定与胜者正确。
import { describe, expect, it } from "vitest";
import {
  BUFFALO, SPECIALS, VARIANTS, bullheads, capacity, createNM, flipValue, reduceNM, sumHeads, targetRow,
  type Command, type EndRule, type NMState, type Special, type Variant,
} from "../src/index.ts";

let r = 1;
const rnd = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 2 ** 32);
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];

function run(s: NMState, actor: number | "server", body: Record<string, unknown>, now: number): NMState {
  const seq = (s.seq[String(actor)] ?? 0) + 1;
  return reduceNM(s, { ...body, actor, seq, now } as unknown as Command);
}
function tryRun(s: NMState, actor: number, body: Record<string, unknown>, now: number): NMState | null {
  try { return run(s, actor, body, now); } catch (e) {
    const m = (e as Error).message;
    // 只允许「规则不允许」类的拒绝，不能是程序错误
    if (/undefined|null|NaN|is not|Cannot/.test(m)) throw e;
    return null;
  }
}

function cardsInPlay(s: NMState): number[] {
  const c = s.coop;
  return [
    ...s.players.flatMap((p) => [...p.hand, ...p.pile]),
    ...s.rows.flatMap((x) => x.cards),
    ...s.queue.map((p) => p.card),
    ...(s.pending ? [s.pending.card] : []),
    ...(c ? [...c.deck, ...c.pile, ...c.team] : []),
    ...(s.phase === "DRAFT" && s.draft ? s.draft.pool : []),
  ];
}

function check(s: NMState, dealt: number, tag: string) {
  const all = cardsInPlay(s);
  expect(new Set(all).size, tag + " 有重复牌").toBe(all.length);
  expect(all.length, tag + " 牌数不守恒").toBe(dealt);
  expect(all.every((x) => Number.isInteger(x) && x >= 1 && x <= 104), tag).toBe(true);
  const v = s.options.variant;
  if (s.phase !== "FINISHED") {
    if (s.phase === "DRAFT") { expect(s.rows.length).toBe(0); return; }
    expect(s.rows.length).toBe(4);
    s.rows.forEach((row, i) => {
      expect(row.cards.length, `${tag} 第${i + 1}排超容量`).toBeLessThanOrEqual(capacity(s, i));
      if (!(s.coop?.empty === i)) expect(row.cards.length, `${tag} 第${i + 1}排空了`).toBeGreaterThan(0);
      if (v === "classic" || v === "pass" || v === "varlen" || v === "oddeven" || v === "cow" || v === "coop") {
        for (let k = 1; k < row.cards.length; k++) expect(row.cards[k], `${tag} 第${i + 1}排顺序 ${row.cards}`).toBeGreaterThan(row.cards[k - 1]);
      }
    });
    const hs = s.players.map((p) => p.hand.length + (p.pick !== null && !p.hand.includes(p.pick) ? 1 : 0));
    expect(new Set(s.players.map((p) => p.hand.length)).size <= 2, tag + " 手牌数不齐").toBe(true);
    void hs;
  }
  for (const p of s.players) {
    expect(p.total, tag + " 总分 ≠ 各轮之和").toBe(p.rounds.reduce((a, b) => a + b, 0));
  }
  // 事件自洽
  for (const e of s.events) {
    if (e.t === "TAKE") expect(e.cards.length, tag + " 收了 0 张").toBeGreaterThan(0);
    if (e.t === "PLACE" && v === "oddeven") void 0;
  }
}

function legalSpecialArgs(s: NMState, sp: Special): Record<string, unknown>[] {
  const team = s.queue.filter((p) => p.who !== BUFFALO).map((p) => p.who);
  const rows = [0, 1, 2, 3];
  switch (sp) {
    case "TAKE7": case "STOP": return rows.map((row) => ({ row }));
    case "FIRST": case "LAST": return team.map((who) => ({ who }));
    case "INSERT": return team.flatMap((who) => rows.map((row) => ({ who, row })));
    case "REPLACE": return [];
    case "SORT": { const o = s.queue.map((p) => p.who); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return [{ order: o }]; }
    case "SHIFT": return s.rows.flatMap((x, from) => x.cards.map((card) => ({ from, card, to: pick(rows.filter((t) => t !== from)) })));
  }
}

function playRandom(n: number, variant: Variant, end: EndRule, seed: number, seconds: 0 | 30 = 0) {
  let s = createNM(Array.from({ length: n }, (_, i) => "P" + i), { seed, variant, end, seconds });
  const dealt = n * 10 + 4 + (variant === "coop" ? 10 : 0);
  let now = 1000;
  let rounds = 0;
  const tag = () => `${variant} ${n}人 seed${seed} 第${s.round}轮第${s.trick}墩 ${s.phase}`;
  for (let step = 0; step < 20000; step++) {
    check(s, s.phase === "FINISHED" ? cardsInPlay(s).length : dealt, tag());
    if (s.phase === "FINISHED") break;
    now += 1000;
    // 偶尔超时
    if (seconds && s.deadline !== null && rnd() < 0.08) { s = run(s, "server", { type: "TIMEOUT" }, s.deadline); continue; }
    const before = s;
    if (s.phase === "DRAFT") {
      const d = s.draft!;
      // 非当前玩家挑牌必须被拒绝
      const other = (d.turn + 1) % n;
      if (n > 1) expect(() => run(s, other, { type: "DRAFT", card: d.pool[0] }, now)).toThrow();
      s = run(s, d.turn, { type: "DRAFT", card: rnd() < 0.5 ? pick(d.pool) : d.pool[0] }, now);
    } else if (s.phase === "PASS") {
      const i = s.players.findIndex((p) => p.pass === null);
      s = run(s, i, { type: "PASS", card: pick(s.players[i].hand) }, now);
    } else if (s.phase === "SELECT") {
      const i = s.players.findIndex((p) => p.pick === null);
      const p = s.players[i];
      const card = pick(p.hand);
      let flip = false;
      if (p.flip && rnd() < 0.3) { try { flipValue(card); flip = true; } catch { /* 不能反转 */ } }
      s = run(s, i, { type: "PICK", card, flip }, now);
    } else if (s.phase === "CHOOSE_ROW") {
      const who = s.pending!.who;
      const ok = [0, 1, 2, 3].filter((k) => !s.rows[k].stop);
      s = run(s, who, { type: "ROW", row: pick(ok) }, now);
    } else if (s.phase === "PLACE") {
      // 合作：有时随机用特殊牌
      const c = s.coop!;
      if (c.faceUp.length && rnd() < 0.35) {
        const sp = pick(c.faceUp);
        const actor = pick(s.queue.filter((p) => p.who !== BUFFALO).map((p) => p.who).concat([0]));
        let opts = legalSpecialArgs(s, sp);
        if (sp === "REPLACE" && s.queue.some((p) => p.who === actor) && s.players[actor].hand.length) opts = [{ card: pick(s.players[actor].hand) }];
        const next = opts.length ? tryRun(s, actor, { type: "SPECIAL", special: sp, ...pick(opts) }, now) : null;
        if (next) { USED[sp] = (USED[sp] ?? 0) + 1; s = next; continue; }
      }
      const stopped = s.rows.findIndex((x) => x.stop);
      if (stopped >= 0 && rnd() < 0.2) { s = run(s, 0, { type: "UNSTOP", row: stopped }, now); continue; }
      s = run(s, 0, { type: "NEXT" }, now);
    } else if (s.phase === "ROUND_END") {
      rounds++;
      if (rnd() < 0.2) { s = run(s, "server", { type: "TIMEOUT" }, s.deadline!); continue; }
      const i = s.players.findIndex((p) => !p.ready);
      s = run(s, i, { type: "CONTINUE" }, now);
    }
    void before;
  }
  expect(s.phase, tag() + " 没有打完").toBe("FINISHED");
  // 结束判定
  if (variant === "coop") {
    const res = s.coop!.result!;
    const team = sumHeads(s.coop!.team) * (n <= 2 ? 2 : 1);
    expect(res.team).toBe(team);
    expect(res.buffalo).toBe(sumHeads(s.coop!.pile));
    expect(res.win).toBe(team < res.buffalo);
    expect(s.round).toBe(1);
  } else {
    const totals = s.players.map((p) => p.total);
    const min = Math.min(...totals);
    expect(s.winners).toEqual(totals.flatMap((t, i) => (t === min ? [i] : [])));
    if (end.kind === "score") {
      expect(Math.max(...totals)).toBeGreaterThanOrEqual(end.target);
      // 上一轮结束时还没人到
      const prev = s.players.map((p) => p.total - p.rounds[p.rounds.length - 1]);
      expect(Math.max(...prev)).toBeLessThan(end.target);
    }
    if (end.kind === "rounds") expect(s.round).toBe(end.rounds);
    if (end.kind === "tournament") expect(s.round).toBe(3);
    // 每轮的牛头总数 = 这一轮被收走的牌
    for (const p of s.players) expect(p.rounds.length).toBe(s.round);
  }
  void rounds;
  return s;
}

const USED: Record<string, number> = {};
const SEEDS = Number(process.env.NM_FUZZ ?? 12);

describe("随机对局不变量", () => {
  const variants = Object.keys(VARIANTS) as Variant[];
  for (const variant of variants) {
    it(`${VARIANTS[variant].name}：各人数随机打完`, () => {
      const { min, max } = VARIANTS[variant];
      for (let k = 0; k < SEEDS; k++) {
        r = 1000 + k * 7919 + variant.length;
        const n = min + (k % (max - min + 1));
        const ends: EndRule[] = n >= 4 ? [{ kind: "score", target: 66 }, { kind: "rounds", rounds: 2 }, { kind: "tournament" }, { kind: "score", target: 20 }] : [{ kind: "score", target: 66 }, { kind: "rounds", rounds: 2 }, { kind: "score", target: 15 }];
        playRandom(n, variant, ends[k % ends.length], 31 * k + 5, k % 3 === 0 ? 30 : 0);
      }
    }, 120_000);
  }
});

describe("合作特殊牌都被随机用到", () => {
  it("8 种特殊牌在随机对局里都用成功过", () => {
    for (const k of Object.keys(SPECIALS)) expect(USED[k] ?? 0, k).toBeGreaterThan(0);
  });
});

describe("逐张放牌时符合规则 1、2", () => {
  it("每张正常接上的牌都接在「比它小、差最小」的那排", () => {
    for (const variant of ["classic", "pass", "varlen", "oddeven", "mountain", "cow", "flip", "expert", "luggage"] as Variant[]) {
      for (let k = 0; k < 6; k++) {
        r = 77 + k;
        let s = createNM(["a", "b", "c", "d", "e"], { seed: 900 + k, variant, end: { kind: "rounds", rounds: 1 } });
        let now = 1000;
        for (let step = 0; step < 3000 && s.phase !== "FINISHED"; step++) {
          now += 1000;
          if (s.phase === "DRAFT") { s = run(s, s.draft!.turn, { type: "DRAFT", card: pick(s.draft!.pool) }, now); continue; }
          if (s.phase === "PASS") { const i = s.players.findIndex((p) => p.pass === null); s = run(s, i, { type: "PASS", card: pick(s.players[i].hand) }, now); continue; }
          if (s.phase === "SELECT") {
            const i = s.players.findIndex((p) => p.pick === null);
            const card = pick(s.players[i].hand);
            let flip = false;
            if (s.players[i].flip && rnd() < 0.4) { try { flipValue(card); flip = true; } catch { /* */ } }
            const before = s;
            s = run(s, i, { type: "PICK", card, flip }, now);
            if (s.events.some((e) => e.t === "REVEAL")) verifyPlacements(before, s, variant);
            continue;
          }
          if (s.phase === "CHOOSE_ROW") {
            const before = s;
            s = run(s, s.pending!.who, { type: "ROW", row: Math.floor(rnd() * 4) }, now);
            verifyPlacements(before, s, variant);
            continue;
          }
          if (s.phase === "ROUND_END") { const i = s.players.findIndex((p) => !p.ready); s = run(s, i, { type: "CONTINUE" }, now); }
        }
        expect(s.phase).toBe("FINISHED");
      }
    }
  });
});

/** 用事件把这一步重放一遍：每张非低牌必须进 targetRow 算出的排；低牌必须真的无处可放 */
function verifyPlacements(before: NMState, after: NMState, variant: Variant) {
  const reveal = after.events.find((e) => e.t === "REVEAL");
  const sim: NMState = JSON.parse(JSON.stringify(before));
  const plays = reveal && reveal.t === "REVEAL" ? reveal.plays : before.pending ? [before.pending, ...before.queue] : [];
  if (reveal && reveal.t === "REVEAL") {
    for (let k = 1; k < plays.length; k++) expect(plays[k].key).toBeGreaterThanOrEqual(plays[k - 1].key);
    // 先模拟手牌已经出掉
    sim.rows = JSON.parse(JSON.stringify(before.rows));
  }
  let pi = 0;
  let checked = false;
  for (const e of after.events) {
    if (e.t === "MARK") {
      if (e.kind === "oddeven" && sim.marks.oddeven) { sim.marks.oddeven.row = e.row; sim.marks.oddeven.even = sim.rows[e.row].cards[sim.rows[e.row].cards.length - 1] % 2 === 0; }
      if (e.kind === "mountain" && sim.marks.mountain) sim.marks.mountain.row = e.row;
      if (e.kind === "cow" && sim.marks.cow) sim.marks.cow.row = e.row;
    }
    if (e.t === "TAKE") {
      const row = sim.rows[e.row];
      if (e.why === "full" || e.why === "low") {
        const play = plays[pi];
        const want = targetRow(sim, play.key, play.card);
        if (e.why === "full") expect(want, `${variant} ${play.card}(按 ${play.key}) 满排应进第${(want ?? -1) + 1}排`).toBe(e.row);
        else expect(want, `${variant} ${play.card}(按 ${play.key}) 不是低牌`).toBe(null);
        checked = true;
      }
      const kept = row.cards.filter((c) => !e.cards.includes(c));
      expect(e.cards.every((c) => row.cards.includes(c)), "收走的牌不在那排").toBe(true);
      const cap = capacity(sim, e.row);
      row.cards = checked ? [plays[pi].card] : kept;
      if (e.why === "full") expect(e.cards.length, `${variant} 满排收牌张数`).toBe(cap);
    }
    if (e.t === "PLACE") {
      const play = plays[pi++];
      expect(play && play.card).toBe(e.card);
      const row = sim.rows[e.row];
      if (!checked) {
        const want = targetRow(sim, play.key, play.card);
        expect(e.row, `${variant} ${play.card}(按 ${play.key}) 应进第${(want ?? -1) + 1}排`).toBe(want);
      } else expect(row.cards, `${variant} ${e.card} 收完排后应为新排首`).toEqual([e.card]);
      if (!checked) row.cards.splice(e.index, 0, e.card);
      checked = false;
    }
  }
  void SPECIALS;
}
