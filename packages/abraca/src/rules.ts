/** 出包魔法师原作和续作共用的房间接口：房间代码只认识这几个函数，不认识具体规则。 */
export type Rng = (max: number) => number;
export interface Rules<S, M extends { type: string }, O extends object, V> {
  game: string; title: string; min: number; max: number;
  defaults: O;
  /** 校验房主发来的开局选项；不对就抛错 */
  options(raw: Record<string, unknown>, old: O): O;
  setup(n: number, opts: O, starter: number, rng: Rng): S;
  /** 直接改传进来的状态；不合规则就抛中文错误 */
  apply(s: S, seat: number, move: M, rng: Rng): void;
  view(s: S, seat: number): V;
  /** 现在在等谁 */
  waiting(s: S): number[];
  phase(s: S): "play" | "review" | "over";
  /** 换一个数字就代表进了新一轮 */
  round(s: S): number;
  bot(s: S, seat: number, rng: Rng): M;
  /** 超时、断线时替真人走的一步：只做最稳妥的 */
  idle(s: S, seat: number, rng: Rng): M;
  /** 刚发生的事在桌上要演多久（毫秒） */
  beat(s: S): number;
  ranking(s: S): { order: number[]; winners: number[] } | null;
}
export function shuffle<T>(list: T[], rng: Rng) {
  for (let i = list.length - 1; i > 0; i--) { const j = rng(i + 1); [list[i], list[j]] = [list[j]!, list[i]!]; }
  return list;
}
export const need: (ok: unknown, message: string) => asserts ok = (ok, message) => { if (!ok) throw Error(message); };
