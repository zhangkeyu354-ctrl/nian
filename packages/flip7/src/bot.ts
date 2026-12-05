import { bustChance, roundPoints, waiting, type Command, type FLState } from "./index.ts";

/**
 * 人机：
 * - 要牌/停牌：按爆牌概率和本轮已有分数权衡；有第二次机会就一直要；快到目标分时更保守。
 * - 冻结：冻住本轮分数最高、威胁最大的对手；只剩自己时冻自己。
 * - 连抽三张：丢给本轮已经很多牌、最容易爆的对手。
 * - 第二次机会：送给分数最低的人。
 */
export function botMove(s: FLState, seat: number): Command | null {
  if (s.phase === "ROUND_END") return s.ack[seat] ? null : { type: "ACK", actor: seat };
  if (s.phase !== "PLAY" || !waiting(s).includes(seat)) return null;
  const pd = s.pending;
  if (pd) {
    const others = pd.options.filter((i) => i !== seat);
    const pool = others.length ? others : pd.options;
    const by = (f: (i: number) => number) => pool.reduce((b, i) => (f(i) > f(b) ? i : b), pool[0]);
    if (pd.card === "second") return { type: "TARGET", actor: seat, target: by((i) => -s.players[i].score) };
    if (pd.card === "freeze") {
      // 自己已经分数不少又很危险时，冻自己也划算
      const me = s.players[seat];
      if (pd.options.includes(seat) && roundPoints(me) >= 25 && bustChance(s, seat) > 0.3) return { type: "TARGET", actor: seat, target: seat };
      return { type: "TARGET", actor: seat, target: by((i) => roundPoints(s.players[i]) + s.players[i].score / 10) };
    }
    // 连抽三张：挑面前数字最多的对手
    return { type: "TARGET", actor: seat, target: by((i) => s.players[i].line.length * 10 - (s.players[i].second ? 30 : 0) + roundPoints(s.players[i]) / 10) };
  }
  const me = s.players[seat];
  if (me.second || me.line.length === 0) return { type: "HIT", actor: seat };
  const risk = bustChance(s, seat);
  const pts = roundPoints(me);
  const need = s.target - me.score;
  if (pts >= need) return { type: "STAY", actor: seat };
  const leader = Math.max(...s.players.map((p, i) => (i === seat ? 0 : p.score)));
  // 落后很多就更敢赌
  const brave = leader - me.score > 60 ? 0.08 : 0;
  const limit = pts < 15 ? 0.45 : pts < 25 ? 0.32 : pts < 35 ? 0.24 : 0.17;
  return { type: risk <= limit + brave ? "HIT" : "STAY", actor: seat };
}
