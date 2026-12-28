/**
 * 一张牌桌现在是没开局、正在打，还是打完了。每日统计用它数「完整打完几局」「今天多少人真的玩了」。
 * 各游戏的存档形状不同，但都有一个 phase；例外写在下面。
 * 新游戏如果用了别的词表示「打完」，apps/server/test/table-state.test.ts 会失败，在 OVER 或 SPECIAL 里补上。
 */
export type TableState = "wait" | "play" | "over";

const WAIT = /^(lobby|waiting|aborted)$/i;
const OVER = /^(over|finished|ended|result|game_over|won|lost)$/i;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" ? (v as Obj) : null);

/** 打完时写法不一样的游戏：黎明杀机看分出 winner，大富翁看 over，聪明绝顶的 phase 是 end */
const SPECIAL: Record<string, (game: Obj) => boolean> = { camel: (g) => g.done === true, rose: (g) => g.phase === "终局", dbd: (g) => !!g.winner, rt: (g) => !!g.over, clever: (g) => g.phase === "end" };

/** code：游戏代号，和房间名前缀一致 */
export function tableState(code: string, room: unknown): TableState {
  const r = obj(room);
  if (!r) return "wait";
  const file = obj(r.file) ?? r;
  // 卡斯卡迪亚、炸弹猫、宝可梦等的房间自己带 phase；其余看里面那局。黑A五十K 的一局叫 round，传情画意和画里有鬼叫 game
  const game = obj(r.state) ?? obj(file.state) ?? obj(file.game) ?? obj(file.round);
  const phase = [r.phase, file.phase, game?.phase].find((p) => typeof p === "string") as string | undefined;
  if (phase && WAIT.test(phase)) return "wait";
  if (phase && OVER.test(phase)) {
    // 狼人真言：房主中途取消的不算打完
    return obj(game?.outcome)?.reason === "abort" ? "wait" : "over";
  }
  if (!game) return phase ? "play" : "wait";
  return SPECIAL[code]?.(game) ? "over" : "play";
}
