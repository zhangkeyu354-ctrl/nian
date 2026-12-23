// Random legal play across every release edition. Checks that each game ends,
// that a ranking covers every seat once, that views never throw, and that an
// offline seat whose clock runs out always has a legal default move (no stall).
import { expect, test } from "vitest";
import { ekRules } from "../src/ek-rooms.ts";
import { ekDefaultMove, type TableInfo } from "../src/ek-assist.ts";
import { releaseEditions, releaseRecipesForSeats } from "../../../packages/threshold/src/site-release.ts";
import { siteEditions, allowsShort, allowsDoubleRisk } from "../../../packages/threshold/src/site-editions.ts";

const rules = ekRules();
type Pos = ReturnType<typeof rules.deal>;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return (n: number) => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s % n;
  };
}

function candidates(r: (n: number) => number, n: number, hand: number, depthMax: number) {
  const idx = () => r(Math.max(hand, 1));
  const tgt = () => r(n);
  const pick = (k: number) => Array.from({ length: k }, idx);
  const ops: Record<string, unknown>[] = [
    { op: "play", index: idx() }, { op: "play", index: idx(), target: tgt() },
    { op: "combo", indices: pick(2), target: tgt() },
    { op: "combo", indices: pick(3), target: tgt(), requested: "recover" },
    { op: "draw" }, { op: "pass" }, { op: "block", index: idx() }, { op: "allow" },
    { op: "protect", index: idx() }, { op: "forfeit" }, { op: "insert", depth: r(depthMax + 1) },
    { op: "give", index: idx() }, { op: "arrange", order: [0, 1, 2].slice(0, 1 + r(3)) },
    { op: "assign", swap: r(2) === 1 }, { op: "choose", swap: r(2) === 1 },
    { op: "keep" }, { op: "top" }, { op: "revive", target: tgt() },
    { op: "contribute", index: idx() }, { op: "skipReturn" }, { op: "next" },
    { op: "take" }, { op: "pay" }, { op: "shed" }, { op: "watch", index: idx() },
  ];
  return ops;
}

function info(x: Pos, viewer: number) {
  return rules.publicInfo!(x, viewer) as TableInfo;
}

function play(edition: string, n: number, seed: number, extra: Record<string, unknown>) {
  const r = rng(seed);
  let x = rules.deal(n, { edition, starter: r(n), ...extra });
  const stalls: string[] = [];
  for (let step = 0; step < 4000; step++) {
    if (x.ranking !== null) return { x, steps: step, stalls };
    for (let v = -1; v < n; v++) {
      expect(() => rules.publicInfo!(x, v)).not.toThrow();
      if (v >= 0) rules.ownInfo?.(x, v);
    }
    const pub = info(x, -1);
    const seat = rules.waitingSeat!(x);
    // Offline check: the waiting seat's timeout default must be a legal move.
    if (seat !== undefined) {
      const own = info(x, seat);
      const hand = (rules.ownInfo ? rules.ownInfo(x, seat) : x.privateZones[seat]) as never;
      const move = ekDefaultMove(own, hand, "timeout", (k) => r(k));
      const ok = move !== null && (rules.canAct?.(x, seat, move) ?? true) && (() => {
        try { rules.apply(x, seat, move); return true; } catch { return false; }
      })();
      if (!ok) stalls.push(`${pub.prompt}:${JSON.stringify(move)}`);
    }
    // Random actor: usually the waiting seat, sometimes anyone (response windows).
    const actors = seat !== undefined && r(4) > 0 ? [seat] : Array.from({ length: n }, (_, i) => i);
    let moved = false;
    for (let attempt = 0; attempt < 60 && !moved; attempt++) {
      const a = actors[r(actors.length)];
      const handLen = (x.privateZones[a] as { cards?: unknown[] })?.cards?.length ?? 0;
      const ops = candidates(r, n, handLen, pub.remaining ?? 0);
      const move = attempt > 40 && seat !== undefined
        ? ekDefaultMove(info(x, seat), (rules.ownInfo ? rules.ownInfo(x, seat) : x.privateZones[seat]) as never, "timeout", (k) => r(k))
        : ops[r(ops.length)];
      const who = attempt > 40 && seat !== undefined ? seat : a;
      if (!move || !(rules.canAct?.(x, who, move) ?? true)) continue;
      try {
        x = rules.apply(x, who, move);
        moved = true;
      } catch (e) {
        // Rule refusals are Chinese messages; anything else is a crash.
        const msg = (e as Error).message ?? "";
        if (!/[\u4e00-\u9fff]/.test(msg)) throw new Error(`${edition} n=${n} seed=${seed} crash on ${JSON.stringify(move)}: ${msg}`);
      }
    }
    if (!moved) return { x, steps: step, stalls, stuck: `${pub.prompt} seat=${seat}` };
  }
  return { x, steps: 4000, stalls, stuck: "too long" };
}

const configs: { edition: string; n: number; extra: Record<string, unknown> }[] = [];
for (const edition of releaseEditions) {
  const { min, max } = siteEditions[edition];
  for (const n of [...new Set([min, Math.min(max, 3), max])]) {
    if (edition === "recipe") {
      for (const recipe of releaseRecipesForSeats(n)) configs.push({ edition, n, extra: { recipe } });
      continue;
    }
    configs.push({ edition, n, extra: {} });
    if (allowsShort(edition, n)) configs.push({ edition, n, extra: { short: true } });
    if (allowsDoubleRisk(edition, n)) configs.push({ edition, n, extra: { dualRisk: true } });
  }
}

const GAMES = Number(process.env.EK_FUZZ_GAMES ?? 8);
test.each(configs)("$edition n=$n $extra: random games end, rank everyone, never stall", ({ edition, n, extra }) => {
  const problems: string[] = [];
  for (let g = 0; g < GAMES; g++) {
    const seed = 7919 * (g + 1) + n;
    const out = play(edition, n, seed, extra);
    if (out.stuck) problems.push(`seed ${seed}: stuck ${out.stuck}`);
    else {
      const ranking = out.x.ranking as number[];
      if ([...ranking].sort().join() !== Array.from({ length: n }, (_, i) => i).join())
        problems.push(`seed ${seed}: bad ranking ${JSON.stringify(ranking)}`);
    }
    for (const s of new Set(out.stalls)) problems.push(`seed ${seed}: timeout stall ${s}`);
    if (problems.length > 5) break;
  }
  expect(problems).toEqual([]);
}, 600_000);

test("bots that play cards still finish a base game, and the public odds match the pile", () => {
  for (const [edition, n] of [["original", 4], ["original", 2], ["duel", 2], ["party120", 6], ["nsfwRules", 3], ["partySlapReverse", 5], ["partySlapNoReverse", 6], ["party122Attack", 4]] as const) {
    // 发牌用的是真随机，双人局可能一两步就炸完，所以出牌次数按整组 12 局合计
    let plays = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const r = rng(seed * 7919);
      let x = rules.deal(n, { edition, starter: r(n) }), refused = 0, step = 0;
      while (x.ranking === null && step++ < 2500) {
        const seat = rules.waitingSeat!(x)!, pub = info(x, seat), hand = rules.ownInfo!(x, seat) as never;
        const pile = (x.internal as { pile: string[] }).pile;
        if (pub.prompt === null || pub.prompt === "response")
          expect(pile.filter(c => c === "hazard").length, edition).toBe(n - pub.removed.length - 1);
        const move = ekDefaultMove(pub, hand, "bot", r)!;
        if (move.op === "play" || move.op === "combo") plays++;
        try { x = rules.apply(x, seat, move); }
        catch { refused++; x = rules.apply(x, seat, ekDefaultMove(pub, hand, "timeout", r)!); }
      }
      expect(x.ranking, `${edition} ${n} ${seed}`).not.toBeNull();
      expect(refused, `${edition} ${n} ${seed}`).toBe(0);
    }
    expect(plays, `${edition} ${n}`).toBeGreaterThan(0);
  }
}, 60_000);
