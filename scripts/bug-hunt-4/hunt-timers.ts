import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DCRoom, DC_SAND_MS, DC_NEXT_MS } from "../../apps/server/src/dc-rooms.ts";
import { encryptorOf, type Team } from "../../packages/decrypto/src/index.ts";
import { JXRoom } from "../../apps/server/src/jx-rooms.ts";
import { MDRoom } from "../../apps/server/src/md-rooms.ts";
import { NDRoom } from "../../apps/server/src/nd-rooms.ts";
import { TWRoom } from "../../apps/server/src/tw-rooms.ts";
import { WWRoom } from "../../apps/server/src/ww-rooms.ts";
import { SCRoom } from "../../apps/server/src/sc-rooms.ts";
import { SSRoom } from "../../apps/server/src/ss-rooms.ts";
import { FLRoom } from "../../apps/server/src/fl-rooms.ts";
import { HDRoom } from "../../apps/server/src/hd-rooms.ts";
import { NNRoom } from "../../apps/server/src/nn-rooms.ts";
import { DMRoom } from "../../apps/server/src/dm-rooms.ts";

interface TimerBug {
  game: string;
  severity: "P0" | "P1" | "P2";
  detail: string;
}

const bugs: TimerBug[] = [];
const passed: string[] = [];

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

// Generic helper to run a 3-game stalling simulation on any token-style room with tick(now)
function runStallSim(
  game: string,
  createRoom: (dir: string, clock: () => number) => any,
  count: number,
  setupLobby: (room: any, ps: any[], seq: number[], act: (i: number, c: object) => void) => void,
  playStep: (room: any, i: number, st: any, act: (i: number, c: object) => void, r: () => number) => void,
  opts: { isFinished?: (st: any) => boolean; getRound?: (st: any) => number; afterStart?: (room: any, ps: any[], act: (i: number, c: object) => void) => void } = {},
) {
  let now = 1_000_000;
  const r = rng(20261207);
  const dir = mkdtempSync(join(tmpdir(), `bh4-${game}-`));
  const room = createRoom(dir, () => now);
  const ps = [room.claim("房主")];
  const seq = [0];
  const act = (i: number, c: object) => {
    try {
      room.action(ps[i].token, ++seq[i], c);
    } catch {
      seq[i]--;
    }
  };
  try {
    setupLobby(room, ps, seq, act);
  } catch (e: any) {
    bugs.push({ game, severity: "P0", detail: `setupLobby 异常: ${e?.message ?? e}` });
    return;
  }

  const isFin = opts.isFinished ?? ((st: any) => st?.phase === "FINISHED" || st?.phase === "OVER" || st?.phase === "over");
  const getRound = opts.getRound ?? ((st: any) => st?.round ?? 1);

  for (let g = 0; g < 3; g++) {
    for (let i = 0; i < ps.length; i++) act(i, { type: "READY" });
    act(0, { type: "START", seed: 100 + g });
    if (!room.file.state) {
      bugs.push({ game, severity: "P0", detail: `第 ${g + 1} 局 START 后 state 仍为空` });
      return;
    }
    opts.afterStart?.(room, ps, act);

    // Check stale deadline right after START
    const initDl = room.file.deadline ?? room.file.state?.deadline ?? null;
    if (initDl !== null && initDl <= now) {
      bugs.push({ game, severity: "P0", detail: `第 ${g + 1} 局刚开局就残留过期 deadline=${initDl} <= now=${now}` });
    }

    const roundsSeen = new Set<number>();
    let prevPhase = "";
    let samePhaseTicks = 0;
    let instantSkipCount = 0;

    for (let sec = 0; sec < 3600; sec++) {
      const st = room.file.state;
      if (!st || isFin(st)) break;
      const rd = getRound(st);
      roundsSeen.add(rd);
      const curKey = `${rd}:${st.phase}`;
      if (curKey !== prevPhase) {
        prevPhase = curKey;
        samePhaseTicks = 0;
      } else {
        samePhaseTicks++;
      }

      // Mix of stalling, last-second acting, and full timeout (95% stall chance so timeouts ACTUALLY fire!)
      for (let i = 0; i < ps.length; i++) {
        if (r() < 0.96) continue;
        playStep(room, i, room.file.state, act, r);
      }

      const beforeKey = `${getRound(room.file.state)}:${room.file.state?.phase}`;
      const beforeDl = room.file.deadline ?? null;
      now += 1000;
      let fired = false;
      try {
        fired = Boolean(room.tick(now));
      } catch (e: any) {
        bugs.push({ game, severity: "P0", detail: `第 ${g + 1} 局 ${beforeKey} tick() 抛错: ${e?.message ?? e}` });
        return;
      }
      if (fired) {
        if (beforeDl !== null && now < beforeDl) {
          bugs.push({ game, severity: "P1", detail: `第 ${g + 1} 局 ${beforeKey} 未到 deadline(${beforeDl}) 就提前触发超时(now=${now})` });
        }
        const afterKey = `${getRound(room.file.state)}:${room.file.state?.phase}`;
        if (samePhaseTicks === 0 && afterKey !== beforeKey) {
          instantSkipCount++;
          bugs.push({
            game,
            severity: "P0",
            detail: `第 ${g + 1} 局 ${beforeKey} 刚进入 1 秒内就被立刻超时跳过至 ${afterKey}（疑似残留过期 deadline=${beforeDl}）`,
          });
          if (instantSkipCount >= 3) break;
        }
      }
    }

    const endSt = room.file.state;
    if (!isFin(endSt)) {
      bugs.push({
        game,
        severity: "P0",
        detail: `第 ${g + 1} 局在 3600 秒拖延模拟后仍未结束（卡死在 round=${getRound(endSt)} phase=${endSt?.phase} deadline=${room.file.deadline ?? null}）`,
      });
      return;
    }

    // Check consecutive rounds (no skipped rounds)
    const sorted = [...roundsSeen].sort((a, b) => a - b);
    for (let k = 1; k < sorted.length; k++) {
      if (sorted[k] - sorted[k - 1] > 1) {
        bugs.push({
          game,
          severity: "P0",
          detail: `第 ${g + 1} 局发生跳轮：轮次序列=${JSON.stringify(sorted)}`,
        });
      }
    }

    // Rematch
    if (g < 2) {
      act(0, { type: "REMATCH" });
      if (room.file.deadline !== null && room.file.deadline !== undefined) {
        bugs.push({ game, severity: "P1", detail: `第 ${g + 1} 局 REMATCH 后未清除 deadline=${room.file.deadline}` });
      }
    }
  }
  passed.push(game);
}

// 1. dc (Decrypto)
runStallSim(
  "dc",
  (dir, clock) => DCRoom.create("DCAA", dir, { clock, allowFixedSeed: true }),
  4,
  (room, ps, seq, act) => {
    act(0, { type: "SET_SETTINGS", count: 4 });
    for (let i = 1; i < 4; i++) { ps.push(room.claim(`玩家${i}`)); seq.push(0); }
  },
  (room, i, st, act, r) => {
    const t = room.file.players[i].team as Team;
    if (st.phase === "CLUE" && encryptorOf(st, t) === i && !st.clues[t]) act(i, { type: "CLUE", clues: ["甲", "乙", "丙"] });
    else if (st.phase === "GUESS") {
      const kind = encryptorOf(st, t) === i ? "intercept" : r() < 0.5 ? "decode" : "intercept";
      if (!st.done[t][kind]) act(i, { type: "GUESS", kind, guess: [1, 2, 3] });
    } else if (st.phase === "RESULT" && !st.nextReady.includes(i)) act(i, { type: "NEXT_ROUND" });
    else if (st.phase === "TIEBREAK" && !st.tiebreak[t]) act(i, { type: "TIEBREAK", words: ["a", "b", "c", "d"] });
  },
);

// 2. jx (JinxO)
runStallSim(
  "jx",
  (dir, clock) => JXRoom.create("JXAA", dir, { clock, allowFixedSeed: true }),
  4,
  (room, ps, seq, act) => {
    act(0, { type: "SET_SETTINGS", count: 4 });
    for (let i = 1; i < 4; i++) { ps.push(room.claim(`玩家${i}`)); seq.push(0); }
  },
  (_room, i, st, act) => {
    if (st.phase === "CHOOSE" && st.chooser === i) act(i, { type: "CHOOSE", index: 0 });
    else if (st.phase === "WRITE" && !st.submitted?.[i]) act(i, { type: "SUBMIT", words: Array.from({ length: 9 }, (_, k) => `词${k}`) });
    else if (st.phase === "MATCH") {
      if (st.call?.awaitConfirm && st.call.caller !== i) act(i, { type: "CONFIRM_CALL" });
      else if (st.turn === i && !st.call) act(i, { type: "CALL", cell: 0 });
    } else if (st.phase === "VOTE" && !st.votes?.[i]) act(i, { type: "VOTE", ok: true });
    else if (st.phase === "ROUND_END" && !st.nextReady?.includes(i)) act(i, { type: "NEXT_ROUND" });
  },
);

// 3. md (MiaoDian)
runStallSim(
  "md",
  (dir, clock) => MDRoom.create("MDAA", dir, { clock, allowFixedSeed: true }),
  3,
  (room, ps, seq, act) => {
    act(0, { type: "SET_SETTINGS", count: 3, mode: "text" });
    for (let i = 1; i < 3; i++) { ps.push(room.claim(`玩家${i}`)); seq.push(0); }
  },
  (_room, i, st, act) => {
    if (st.phase === "PICK" && st.guesser === i) act(i, { type: "PICK", index: 0 });
    else if (st.phase === "CLUE" && st.guesser !== i && !st.clues?.[i]) act(i, { type: "CLUE", text: "提示词" });
    else if (st.phase === "GUESS" && st.guesser === i) act(i, { type: "GUESS", text: "猜词" });
    else if (st.phase === "JUDGE" && st.guesser !== i) act(i, { type: "JUDGE", ok: true });
    else if (st.phase === "REVEAL" && !st.nextReady?.includes(i)) act(i, { type: "NEXT_ROUND" });
  },
);

// 4. nd (Naodong)
runStallSim(
  "nd",
  (dir, clock) => NDRoom.create("NDAA", dir, { clock, allowFixedSeed: true }),
  4,
  (room, ps, seq, act) => {
    act(0, { type: "SET_SETTINGS", count: 4, timed: true });
    for (let i = 1; i < 4; i++) { ps.push(room.claim(`玩家${i}`)); seq.push(0); }
  },
  (_room, i, st, act) => {
    if (st.phase === "TOPIC" && st.captain === i) act(i, { type: "PICK_TOPIC", index: 0 });
    else if (st.phase === "ANSWER" && st.captain !== i && !st.answers?.[i]) act(i, { type: "ANSWER", text: "回答" });
    else if (st.phase === "ORDER" && st.captain === i) {
      const others = [0, 1, 2, 3].filter((s) => s !== i);
      act(i, { type: "REVEAL", seat: others[st.revealed?.length ?? 0] ?? others[0] });
    } else if (st.phase === "ROUND_END" && !st.nextReady?.includes(i)) act(i, { type: "NEXT_ROUND" });
  },
);

// 5. tw (Twins)
runStallSim(
  "tw",
  (dir, clock) => TWRoom.create("TWAA", dir, { clock, allowFixedSeed: true }),
  3,
  (room, ps, seq, act) => {
    act(0, { type: "SET_SETTINGS", count: 3 });
    for (let i = 1; i < 3; i++) { ps.push(room.claim(`玩家${i}`)); seq.push(0); }
  },
  (_room, i, st, act) => {
    if (st.phase === "PAIR" && !st.submitted?.[i]) {
      act(i, { type: "SUBMIT", pairs: [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]], odd: 10 });
    } else if (st.phase === "REVEAL" && !st.nextReady?.includes(i)) act(i, { type: "NEXT_ROUND" });
  },
  {
    afterStart: (room, ps) => {
      // Mark all images ready so timer starts
      for (const p of ps) {
        try { room.imagesReady?.(p.token); } catch {}
      }
    },
  },
);

// 6. ww (Wits & Wagers)
runStallSim(
  "ww",
  (dir, clock) => WWRoom.create("WWAA", dir, { clock, allowFixedSeed: true }),
  3,
  (room, ps, seq, act) => {
    act(0, { type: "SET_SETTINGS", count: 3 });
    for (let i = 1; i < 3; i++) { ps.push(room.claim(`玩家${i}`)); seq.push(0); }
  },
  (_room, i, st, act) => {
    if (st.phase === "ANSWER" && st.answers?.[i] === null) act(i, { type: "ANSWER", value: 10 + i });
    else if (st.phase === "BET" && !st.betLocked?.[i]) act(i, { type: "BET", bets: [{ slot: 0, extra: 0 }] });
    else if (st.phase === "REVEAL" && !st.nextReady?.includes(i)) act(i, { type: "NEXT_ROUND" });
  },
);

// 7. fl (Flip 7)
runStallSim(
  "fl",
  (dir) => FLRoom.create("FLAA", dir, { allowFixedSeed: true }),
  2,
  (room, ps, seq, act) => {
    act(0, { type: "SET_COUNT", count: 2 });
    ps.push(room.claim("玩家1")); seq.push(0);
  },
  (_room, i, st, act) => {
    if (st.phase === "ROUND_END" && !st.ack?.[i]) act(i, { type: "ACK" });
    else if (st.pending && st.pending.seat === i && st.pending.options?.length) act(i, { type: "TARGET", target: st.pending.options[0] });
    else if (st.phase === "PLAY" && !st.pending && st.turn === i) act(i, (st.players[i]?.line?.length ?? 0) >= 3 ? { type: "STAY" } : { type: "HIT" });
  },
);

// 8. hd (Criminal Dance)
runStallSim(
  "hd",
  (dir) => HDRoom.create("HDAA", dir, { allowFixedSeed: true }),
  3,
  (room, ps, seq, act) => {
    act(0, { type: "SET_COUNT", count: 3 });
    for (let i = 1; i < 3; i++) { ps.push(room.claim(`玩家${i}`)); seq.push(0); }
  },
  (_room, i, st, act) => {
    if (st.phase === "ROUND_END" && !st.ack?.[i]) act(i, { type: "ACK" });
    else if (st.pending?.type === "TARGET" && st.pending.seat === i) act(i, { type: "TARGET", target: (i + 1) % 3 });
    else if (st.pending && st.players?.[i]?.hand?.length) act(i, { type: "PICK", card: st.players[i].hand[0] });
    else if (st.phase === "PLAY" && st.turn === i && st.players?.[i]?.hand?.length) act(i, { type: "PLAY", card: st.players[i].hand[0] });
  },
);

// 9. sc (So Clover)
runStallSim(
  "sc",
  (dir, clock) => SCRoom.create("SCAA", dir, { clock, allowFixedSeed: true }),
  3,
  (room, ps, seq, act) => {
    act(0, { type: "SET_SETTINGS", count: 3 });
    for (let i = 1; i < 3; i++) { ps.push(room.claim(`玩家${i}`)); seq.push(0); }
  },
  (_room, i, st, act) => {
    if (st.phase === "CLUE" && !st.clueDone?.[i]) act(i, { type: "SUBMIT_CLUES", clues: ["春", "夏", "秋", "冬"] });
    else if (st.phase === "SOLVE" && st.decider === i) act(i, { type: "CONFIRM_SOLVE" });
    else if (st.phase === "REVEAL" && !st.nextReady?.includes(i)) act(i, { type: "NEXT" });
  },
);

// 10. ss (Soda Smugglers)
runStallSim(
  "ss",
  (dir) => SSRoom.create("SSAA", dir, { allowFixedSeed: true }),
  3,
  (room, ps, seq, act) => {
    act(0, { type: "SET_SETTINGS", count: 3 });
    for (let i = 1; i < 3; i++) { ps.push(room.claim(`玩家${i}`)); seq.push(0); }
  },
  (_room, i, st, act) => {
    if (st.phase === "PACK" && i !== st.officer && !st.packed?.[i]) act(i, { type: "PACK", sodas: 1, bribe: 0 });
    else if (st.phase === "BRIBE" && i === st.officer) act(i, { type: "INSPECT", seat: (i + 1) % 3, inspect: false });
    else if (st.phase === "ROUND_END" && !st.nextReady?.includes(i)) act(i, { type: "NEXT_ROUND" });
  },
);

console.log("=== TIMER & STALLING BUG HUNT RESULTS ===");
console.log("Simulated games:", passed);
console.log("Bugs found:", bugs.length);
console.log(JSON.stringify(bugs, null, 2));
