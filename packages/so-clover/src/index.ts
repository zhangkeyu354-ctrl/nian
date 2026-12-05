import cards from "../data/classic-cards.json" with { type: "json" };

export interface Card {
  id: string;
  words: [string, string, string, string];
}
export const CARDS = cards as Card[];
export type Phase = "CLUE" | "SOLVE" | "REVEAL" | "FINISHED";
export interface Placement {
  token: number;
  rotation: number;
}
export interface Board {
  cards: Card[];
  rotations: number[];
  clues: string[];
  done: boolean;
  skipped: boolean;
  candidates: { card: Card; token: number; rotation: number }[];
  placements: (Placement | null)[];
  locked: number[];
  attempt: 1 | 2;
  score: number;
  revealed: boolean;
}
export interface SCState {
  seed: number;
  rng: number;
  players: string[];
  distractors: 1 | 2;
  boards: Board[];
  phase: Phase;
  round: number;
  total: number;
  seq: number[];
  lastActor: number | null;
  lastToken: number | null;
  moveId: number;
}
export type SCCommand =
  | { type: "ROTATE_OWN"; seat: number; seq: number; slot: number }
  | { type: "CLUE"; seat: number; seq: number; leaf: number; text: string }
  | { type: "READY"; seat: number; seq: number; done: boolean }
  | { type: "SKIP"; seat: number; seq: number; target: number }
  | {
      type: "MOVE";
      seat: number;
      seq: number;
      token: number;
      slot: number | null;
    }
  | { type: "ROTATE"; seat: number; seq: number; token: number }
  | { type: "SUBMIT"; seat: number; seq: number }
  | { type: "NEXT"; seat: number; seq: number };
function need(x: unknown, why: string): asserts x {
  if (!x) throw Error(why);
}
function rand(s: SCState) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: SCState, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function outside(board: Board, leaf: number): [string, string] {
  need(Number.isInteger(leaf) && leaf >= 0 && leaf < 4, "叶片无效");
  const edge = (slot: number, direction: number) =>
    board.cards[slot].words[(direction - board.rotations[slot] + 4) % 4];
  return leaf === 0
    ? [edge(0, 0), edge(1, 0)]
    : leaf === 1
      ? [edge(1, 1), edge(3, 1)]
      : leaf === 2
        ? [edge(2, 2), edge(3, 2)]
        : [edge(0, 3), edge(2, 3)];
}
export function createSC(
  players: string[],
  seed: number,
  distractors: 1 | 2 = 1,
): SCState {
  need(players.length >= 3 && players.length <= 6, "人数必须为 3–6");
  need(distractors === 1 || distractors === 2, "干扰卡数量无效");
  const s: SCState = {
    seed,
    rng: seed >>> 0,
    players: [...players],
    distractors,
    boards: [],
    phase: "CLUE",
    round: 0,
    total: 0,
    seq: players.map(() => 0),
    lastActor: null,
    lastToken: null,
    moveId: 0,
  };
  const deck = shuffle(s, [...CARDS]);
  for (let i = 0; i < players.length; i++)
    s.boards.push({
      cards: deck.splice(0, 4),
      rotations: [0, 0, 0, 0],
      clues: ["", "", "", ""],
      done: false,
      skipped: false,
      candidates: [],
      placements: [null, null, null, null],
      locked: [],
      attempt: 1,
      score: 0,
      revealed: false,
    });
  return s;
}
function startSolving(s: SCState) {
  const used = new Set(s.boards.flatMap((b) => b.cards.map((c) => c.id)));
  const pool = shuffle(
    s,
    CARDS.filter((c) => !used.has(c.id)),
  );
  for (const b of s.boards) {
    if (b.skipped) continue;
    b.candidates = shuffle(s, [
      ...b.cards,
      ...pool.splice(0, s.distractors),
    ]).map((card, token) => ({
      card,
      token,
      rotation: Math.floor(rand(s) * 4),
    }));
  }
  s.phase = "SOLVE";
}
function correct(b: Board, slot: number) {
  const p = b.placements[slot];
  return (
    !!p &&
    b.candidates.find((c) => c.token === p.token)?.card.id ===
      b.cards[slot].id &&
    p.rotation === b.rotations[slot]
  );
}
function nextActive(s: SCState, seat: number) {
  for (let offset = 1; offset <= s.players.length; offset++) {
    const candidate = (seat + offset) % s.players.length;
    if (!s.boards[candidate].skipped) return candidate;
  }
  throw Error("没有可参与的玩家");
}
export function reduceSC(previous: SCState, c: SCCommand): SCState {
  const s = structuredClone(previous);
  need(
    Number.isInteger(c.seat) && c.seat >= 0 && c.seat < s.players.length,
    "座位无效",
  );
  need(c.seq === s.seq[c.seat] + 1, "命令序号不连续");
  const own = s.boards[c.seat],
    b = s.boards[s.round];
  switch (c.type) {
    case "ROTATE_OWN":
      need(s.phase === "CLUE" && !own.done, "现在不能旋转自己的卡");
      need(Number.isInteger(c.slot) && c.slot >= 0 && c.slot < 4, "卡位无效");
      own.rotations[c.slot] = (own.rotations[c.slot] + 1) % 4;
      own.clues = ["", "", "", ""];
      break;
    case "CLUE": {
      need(s.phase === "CLUE" && !own.done, "现在不能修改提示词");
      need(Number.isInteger(c.leaf) && c.leaf >= 0 && c.leaf < 4, "叶片无效");
      const word = c.text.trim();
      need(
        word.length > 0 && word.length <= 8 && !/\s/.test(word),
        "提示词必须是 1 个词，最多 8 字且不含空格",
      );
      need(
        outside(own, c.leaf).every((k) => !word.includes(k)),
        "提示词不能包含对应的关键词",
      );
      own.clues[c.leaf] = word;
      break;
    }
    case "READY":
      need(s.phase === "CLUE", "现在不能提交提示词");
      need(!own.skipped, "你已被跳过，本局可以继续旁观");
      if (c.done) need(own.clues.every(Boolean), "请写满 4 个提示词");
      own.done = c.done;
      if (s.boards.every((x) => x.done || x.skipped)) startSolving(s);
      break;
    case "SKIP":
      need(s.phase === "CLUE", "只能在写提示词阶段跳过");
      need(Number.isInteger(c.target) && c.target >= 0 && c.target < s.players.length, "座位无效");
      need(!s.boards[c.target].done && !s.boards[c.target].skipped, "该玩家已完成或已跳过");
      need(s.boards.filter((x, i) => i !== c.target && !x.skipped).length >= 2, "至少保留两名玩家推理");
      s.boards[c.target].skipped = true;
      if (s.boards.every((x) => x.done || x.skipped)) {
        need(s.boards.some((x) => !x.skipped), "不能跳过所有玩家");
        startSolving(s);
        while (s.boards[s.round].skipped) s.round++;
      }
      break;
    case "MOVE": {
      need(s.phase === "SOLVE" && c.seat !== s.round, "当前不能移动卡牌");
      need(
        b.candidates.some((x) => x.token === c.token),
        "候选卡无效",
      );
      need(
        c.slot === null ||
          (Number.isInteger(c.slot) && c.slot >= 0 && c.slot < 4),
        "卡位无效",
      );
      const from = b.placements.findIndex((p) => p?.token === c.token);
      if (from >= 0) need(!b.locked.includes(from), "这张卡已锁定");
      if (c.slot !== null) need(!b.locked.includes(c.slot), "该卡位已锁定");
      const p =
        from >= 0
          ? b.placements[from]
          : {
              token: c.token,
              rotation: b.candidates.find((x) => x.token === c.token)!.rotation,
            };
      if (from >= 0 && c.slot === null && p)
        b.candidates.find((x) => x.token === c.token)!.rotation = p.rotation;
      if (from < 0 && c.slot !== null && b.placements[c.slot]) {
        const displaced = b.placements[c.slot]!;
        b.candidates.find((x) => x.token === displaced.token)!.rotation =
          displaced.rotation;
      }
      if (from >= 0)
        b.placements[from] = c.slot === null ? null : b.placements[c.slot];
      if (c.slot !== null) b.placements[c.slot] = p;
      s.lastActor = c.seat;
      s.lastToken = c.token;
      s.moveId++;
      break;
    }
    case "ROTATE": {
      need(s.phase === "SOLVE" && c.seat !== s.round, "当前不能旋转卡牌");
      const slot = b.placements.findIndex((p) => p?.token === c.token);
      need(slot >= 0 && !b.locked.includes(slot), "请先把卡放进未锁定卡位");
      b.placements[slot]!.rotation = (b.placements[slot]!.rotation + 1) % 4;
      s.lastActor = c.seat;
      s.lastToken = c.token;
      s.moveId++;
      break;
    }
    case "SUBMIT": {
      need(
        s.phase === "SOLVE" && c.seat === nextActive(s, s.round),
        "只有决定者能提交答案",
      );
      need(b.placements.every(Boolean), "请放满 4 张卡");
      const hits = [0, 1, 2, 3].filter((i) => correct(b, i));
      if (b.attempt === 1 && hits.length < 4) {
        b.locked = hits;
        b.placements = b.placements.map((p, i) =>
          hits.includes(i) ? p : null,
        );
        b.attempt = 2;
      } else {
        b.score = b.attempt === 1 ? 6 : hits.length;
        s.total += b.score;
        s.phase = "REVEAL";
        b.revealed = true;
      }
      break;
    }
    case "NEXT":
      need(s.phase === "REVEAL", "还没到下一轮");
      {
        const next = s.boards.findIndex((x, i) => i > s.round && !x.skipped);
        if (next < 0) s.phase = "FINISHED";
        else {
        s.round = next;
        s.phase = "SOLVE";
        s.lastActor = null;
        s.lastToken = null;
        }
      }
      break;
  }
  s.seq[c.seat] = c.seq;
  return s;
}
export interface SCView {
  phase: Phase;
  round: number;
  decider: number;
  total: number;
  players: string[];
  distractors: 1 | 2;
  done: boolean[];
  skipped: boolean[];
  maxScore: number;
  own: {
    cards: { words: Card["words"] }[];
    rotations: number[];
    clues: string[];
  } | null;
  clues: string[] | null;
  candidates: { token: number; words: Card["words"]; rotation: number }[];
  placements: (Placement | null)[];
  locked: number[];
  attempt: 1 | 2;
  score: number;
  scores: number[];
  review: { clues: string[]; answer: { words: Card["words"]; rotation: number }[]; score: number; skipped: boolean }[] | null;
  answer: { words: Card["words"]; rotation: number }[] | null;
  lastActor: number | null;
  lastToken: number | null;
  moveId: number;
}
export function viewForSC(s: SCState, seat: number): SCView {
  const b = s.boards[s.round];
  return {
    phase: s.phase,
    round: s.round,
    decider: nextActive(s, s.round),
    total: s.total,
    players: s.players,
    distractors: s.distractors,
    done: s.boards.map((x) => x.done),
    skipped: s.boards.map((x) => x.skipped),
    maxScore: s.boards.filter((x) => !x.skipped).length * 6,
    own:
      s.phase === "CLUE"
        ? {
            cards: s.boards[seat].cards.map((c) => ({ words: c.words })),
            rotations: s.boards[seat].rotations,
            clues: s.boards[seat].clues,
          }
        : null,
    clues: s.phase === "CLUE" ? null : b.clues,
    candidates:
      s.phase === "CLUE"
        ? []
        : b.candidates.map((x) => ({
            token: x.token,
            words: x.card.words,
            rotation: x.rotation,
          })),
    placements: s.phase === "CLUE" ? [null, null, null, null] : b.placements,
    locked: s.phase === "CLUE" ? [] : b.locked,
    attempt: b.attempt,
    score: b.score,
    scores: s.boards.map((x) => x.score),
    review: s.phase === "FINISHED" ? s.boards.map((x) => ({
      clues: x.clues,
      answer: x.skipped ? [] : x.cards.map((card, i) => ({ words: card.words, rotation: x.rotations[i] })),
      score: x.score,
      skipped: x.skipped,
    })) : null,
    answer: b.revealed
      ? b.cards.map((card, i) => ({
          words: card.words,
          rotation: b.rotations[i],
        }))
      : null,
    lastActor: s.lastActor,
    lastToken: s.lastToken,
    moveId: s.moveId,
  };
}
