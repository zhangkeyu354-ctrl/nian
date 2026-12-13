/**
 * 卡波人机（也给断线的人代打）：只用自己「见过」的牌做决定，不偷看。
 * 策略很朴素：换掉已知的大牌、留小牌，估分够低就喊 Cabo。
 */
import { lookCount, type CBState, type Command, type DistOmit } from "./index.ts";

const UNKNOWN = 6.5;

export function botMove(s: CBState, seat: number, rand: () => number): Command | null {
  const me = s.players[seat];
  const know = new Set(s.know[seat]);
  const val = (owner: number, idx: number) => {
    const x = s.players[owner].row[idx];
    return x && (x.up || know.has(x.c.id)) ? x.c.v : null;
  };
  const mine = me.row.map((_, i) => val(seat, i));
  const unknown = mine.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  const worst = mine.reduce<number>((b, v, i) => (v !== null && (b < 0 || v > mine[b]!) ? i : b), -1);
  const est = mine.reduce<number>((t, v) => t + (v ?? UNKNOWN), 0);
  const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const act = (c: DistOmit<Command, "actor">) => ({ ...c, actor: seat }) as Command;

  if (s.phase === "LOOK") {
    if (!me.looked.length) return act({ type: "LOOK", idx: Array.from({ length: lookCount(s.rules) }, (_, i) => i) });
    if (!me.ready) return act({ type: "READY" });
    return null;
  }
  if (s.phase === "ROUND_END") return me.ready ? null : act({ type: "READY" });
  if (s.phase === "REVEAL") return s.reveal?.who === seat ? act({ type: "DONE" }) : null;
  if (s.turn !== seat) return null;

  if (s.phase === "TURN") {
    if (s.caller === null && (est <= 7 || (unknown.length === 0 && est <= 10) || (unknown.length <= 1 && est <= 9))) return act({ type: "CALL" });
    const top = s.discard[s.discard.length - 1];
    if (top && me.row.length && top.v <= 4 && ((worst >= 0 && mine[worst]! > top.v + 2) || (unknown.length && top.v <= 2))) return act({ type: "TAKE" });
    return act({ type: "DRAW" });
  }
  if (s.phase === "DRAWN" && s.drawn) {
    const v = s.drawn.c.v;
    // 自己已知有两张以上同点数、且合起来比新牌大：一次换掉（官方「一次换多张」）
    const groups = new Map<number, number[]>();
    mine.forEach((x, i) => { if (x !== null) groups.set(x, [...(groups.get(x) ?? []), i]); });
    let multi: number[] | null = null;
    for (const [x, idx] of groups) if (idx.length >= 2 && x * idx.length > v + 2 && (!multi || x * idx.length > mine[multi[0]]! * multi.length)) multi = idx;
    if (multi) return act({ type: "REPLACE", idx: multi });
    const better = worst >= 0 && mine[worst]! > v;
    if (s.drawn.from === "discard") return act({ type: "REPLACE", idx: [better || !unknown.length ? worst : unknown[0]] });
    if (better && mine[worst]! - v >= 2) return act({ type: "REPLACE", idx: [worst] });
    if (v <= 4 && unknown.length) return act({ type: "REPLACE", idx: [unknown[0]] });
    return act({ type: "DISCARD" });
  }
  if (s.phase === "POWER") {
    const others = s.players.map((_, i) => i).filter((i) => i !== seat && s.players[i].row.length);
    // 喊停锁牌：喊了 Cabo 的人的牌不能换
    const swappable = others.filter((i) => !(s.rules.lockCaller && s.caller === i));
    if (s.power === "peek" && unknown.length) return act({ type: "PEEK", idx: unknown[0] });
    if (s.power === "spy" && others.length) {
      const o = pick(others);
      const hidden = s.players[o].row.map((_, i) => i).filter((i) => val(o, i) === null);
      return act({ type: "SPY", owner: o, idx: hidden.length ? pick(hidden) : 0 });
    }
    if (s.power === "swap" && swappable.length && worst >= 0 && mine[worst]! >= 8) {
      // 优先换来已知的小牌，否则随便换一张
      let best: { owner: number; idx: number; v: number } | null = null;
      for (const o of swappable) s.players[o].row.forEach((_, i) => { const x = val(o, i); if (x !== null && x < mine[worst]! - 2 && (!best || x < best.v)) best = { owner: o, idx: i, v: x }; });
      const target = best ?? (() => { const o = pick(swappable); return { owner: o, idx: Math.floor(rand() * s.players[o].row.length) }; })();
      return act({ type: "SWAP", a: { owner: seat, idx: worst }, b: { owner: target.owner, idx: target.idx } });
    }
    return act({ type: "SKIP" });
  }
  return null;
}
