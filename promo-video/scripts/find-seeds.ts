import { readFileSync } from "node:fs";
import { createGame, reduce } from "../../packages/game-engine/src/index.ts";
import { createUN, reduceUN, viewForUN, DEFAULT_RULES as UN_DEFAULT } from "../../packages/uno/src/index.ts";
import { createCB, powerOf, DEFAULT_RULES as CB_DEFAULT } from "../../packages/cabo/src/index.ts";
import { createWM, BASE_WORDS } from "../../packages/word-mahjong/src/index.ts";

// 1. Inspect DBD 4111.replay.json for exciting moments (dice roll + killer move/hit or survivor unhook)
const replay4111 = JSON.parse(readFileSync("docs/phase1/games/4111.replay.json", "utf8"));
let dbdState = createGame(replay4111.options);
const dbdMoments: Array<{ idx: number; cmd: unknown; phase: string; newEvents: string[] }> = [];
for (let i = 0; i < replay4111.commands.length; i++) {
  const prevLen = dbdState.events.length;
  const cmd = replay4111.commands[i];
  dbdState = reduce(dbdState, cmd);
  const evs = dbdState.events.slice(prevLen).map((e: any) => e.type + (e.actorId ? `:${e.actorId}` : ""));
  if (evs.some((t) => /DICE|ROLL|CHECK|ATTACK|INJUR|HOOK|UNHOOK|MOVE/.test(t))) {
    dbdMoments.push({ idx: i, cmd, phase: dbdState.phase, newEvents: evs });
  }
}
console.log("=== DBD 4111 exciting windows (sample) ===");
for (let i = 0; i < dbdMoments.length; i++) {
  const m = dbdMoments[i];
  if (m.newEvents.some((t) => /UNHOOK|HOOK|INJUR|ATTACK/.test(t))) {
    const window = replay4111.commands.slice(Math.max(0, m.idx - 3), m.idx + 2);
    console.log(`idx=${m.idx} phase=${m.phase} events=${m.newEvents.join(",")} window=`, JSON.stringify(window));
  }
}

// 2. Find UNO seed (3 players, start=0, classic stack+stackMix):
// We want within quick turns: a player has <=3 cards OR right from start P0 plays card, P1 plays +4 (w4), P2 stacks +4 (w4)!
// Even better: what if P0 has 2 playable cards + w4, or let's simulate fast greedy play to find a seed where within 12 steps:
// step A: normal play, step B: w4 (+4), step C: stacked w4 (+8!), and within 2 more steps someone plays down to 1 card with UNO!
console.log("\n=== Searching UNO seed ===");
const unRules = { ...UN_DEFAULT, mode: "classic" as const, stack: true, stackMix: true, challenge: false };
let foundUN: any = null;
for (let seed = 1; seed <= 30000; seed++) {
  let s = createUN(["阿猫", "小熊", "橙子"], { seed, start: 0, rules: unRules });
  const history: Array<{ step: number; turn: number; cmd: any; handLenBefore: number; pendingAfter: number }> = [];
  let stackedW4Step = -1;
  let unoStep = -1;
  for (let step = 0; step < 30 && s.phase === "PLAY"; step++) {
    const turn = s.turn;
    const v = viewForUN(s, turn);
    const hand = v.hand;
    const playable = hand.filter((c) => v.playable.includes(c.id));
    let cmd: any;
    if (playable.length > 0) {
      // Prefer w4 if pending > 0, or if step >= 4 and someone else also has a w4!
      const w4 = playable.find((c) => c.k === "w4");
      const nextSeat = (turn + s.dir + 3) % 3;
      const nextHasW4 = s.players[nextSeat].hand.some((c) => c.k === "w4");
      const pick =
        s.pending > 0 && w4
          ? w4
          : step >= 3 && w4 && nextHasW4 && stackedW4Step < 0
            ? w4
            : playable.find((c) => c.k !== "w4" && c.k !== "w") ?? playable[0];
      const color = pick.k === "w" || pick.k === "w4" ? "r" : undefined;
      if (hand.length === 2) {
        s = reduceUN(s, { type: "UNO", actor: turn });
        history.push({ step, turn, cmd: { type: "UNO", actor: turn }, handLenBefore: 2, pendingAfter: s.pending });
        unoStep = history.length - 1;
      }
      cmd = { type: "PLAY", actor: turn, id: pick.id, ...(color ? { color } : {}), ...(hand.length === 2 ? { uno: true } : {}) };
    } else {
      cmd = { type: "DRAW", actor: turn };
    }
    const lenBefore = hand.length;
    s = reduceUN(s, cmd);
    if (s.drawnId !== null && s.phase === "PLAY" && s.turn === turn) {
      s = reduceUN(s, { type: "PASS", actor: turn });
      history.push({ step, turn, cmd, handLenBefore: lenBefore, pendingAfter: s.pending });
      history.push({ step, turn, cmd: { type: "PASS", actor: turn }, handLenBefore: s.players[turn].hand.length, pendingAfter: s.pending });
      continue;
    }
    history.push({ step, turn, cmd, handLenBefore: lenBefore, pendingAfter: s.pending });
    if (s.pending >= 8 && stackedW4Step < 0) stackedW4Step = history.length - 1;
    if (stackedW4Step >= 0 && unoStep >= 0 && Math.abs(unoStep - stackedW4Step) <= 4) {
      foundUN = { seed, stackedW4Step, unoStep, total: history.length, history };
      break;
    }
  }
  if (foundUN) break;
}
console.log("Found UNO:", JSON.stringify(foundUN, null, 2));

// 3. Find Cabo seed (3 players, start=0):
// Deck top card for P0 is peek (7 or 8), next deck card for P1 is swap (11 or 12)!
console.log("\n=== Searching Cabo seed ===");
for (let seed = 1; seed <= 5000; seed++) {
  const s = createCB(["阿猫", "小熊", "橙子"], { seed, start: 0, rules: { ...CB_DEFAULT, target: 50 } });
  // deck.pop() draws from the END of s.deck! Let's check both ends just in case
  const top1 = s.deck[s.deck.length - 1];
  const top2 = s.deck[s.deck.length - 2];
  if (top1 && top2 && powerOf(top1.v) === "peek" && powerOf(top2.v) === "swap") {
    console.log(`Found Cabo seed=${seed}: top1=${top1.v}(peek), top2=${top2.v}(swap), first2=${s.deck[0]?.v},${s.deck[1]?.v}`);
    break;
  }
}

// 4. Find Word Mahjong seed (4 players, start=0, specials=false, deck=3):
// P0's 14 tiles can form 7 real 2-char words from BASE_WORDS!
console.log("\n=== Searching Word Mahjong seed ===");
const wordSet = new Set(BASE_WORDS.map((w: any) => (typeof w === "string" ? w : w[0])));
function find7Pairs(chars: string[]): string[] | null {
  if (chars.length === 0) return [];
  const first = chars[0];
  for (let i = 1; i < chars.length; i++) {
    const second = chars[i];
    const w1 = first + second;
    const w2 = second + first;
    const match = wordSet.has(w1) ? w1 : wordSet.has(w2) ? w2 : null;
    if (match) {
      const rest = chars.filter((_, idx) => idx !== 0 && idx !== i);
      const sub = find7Pairs(rest);
      if (sub) return [match, ...sub];
    }
  }
  return null;
}
for (let seed = 1; seed <= 20000; seed++) {
  const s = createWM(["阿猫", "小熊", "橙子", "松果"], {
    seed,
    dealer: 0,
    rules: { pool: "spoken", chi: "next", specials: false, modes: ["sentence", "pairs", "words32"], packs: [], deck: 3 },
  });
  const chars = s.players[0].hand.map((t) => t.ch);
  if (chars.length === 14) {
    const pairs = find7Pairs(chars);
    if (pairs) {
      console.log(`Found WM seed=${seed}: 7 real words = ${pairs.join(" · ")} (raw=${chars.join("")})`);
      break;
    }
  }
}

