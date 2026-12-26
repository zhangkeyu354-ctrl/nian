import type {
  PkmAction, PkmBall, PkmCard, PkmColor, PkmGameView, PkmStage, PkmTokens,
} from "../../../../packages/splendor-pokemon/src/index.ts";

export const COLORS = ["red", "blue", "black", "pink", "yellow"] as const satisfies readonly PkmColor[];
export const BALLS = [...COLORS, "master"] as const satisfies readonly PkmBall[];
export const STAGES = [1, 2, 3, "rare", "legendary"] as const satisfies readonly PkmStage[];
export const COLOR = {
  red: "红", blue: "蓝", black: "黑", pink: "粉", yellow: "黄", master: "大师",
} satisfies Record<PkmBall, string>;
/** Printed ball names; COLOR remains the short colour label in legacy controls. */
export const BALL_NAME = {
  red: "精灵球", blue: "超级球", black: "高级球", pink: "治愈球", yellow: "先机球", master: "大师球",
} satisfies Record<PkmBall, string>;
export const STAGE = { 1: "一阶", 2: "二阶", 3: "三阶", rare: "稀有", legendary: "传说" } satisfies Record<PkmStage, string>;

export const zeroBalls = (): PkmTokens => ({ red: 0, blue: 0, black: 0, pink: 0, yellow: 0, master: 0 });
export const total = (counts: Partial<PkmTokens>) => BALLS.reduce((n, c) => n + (counts[c] ?? 0), 0);
export const ballsText = (counts: Partial<PkmTokens>) => BALLS
  .filter(c => !!counts[c]).map(c => BALL_NAME[c] + " " + counts[c]).join("、");
export const captureCost = (card: PkmCard) => ({ ...card.cost, master: card.requiresMaster ? 1 : 0 });
export const costText = (card: PkmCard) => ballsText(captureCost(card)) || "无球费用";
export const sameBalls = (a: Partial<PkmTokens>, b: Partial<PkmTokens>) => BALLS.every(c => (a[c] ?? 0) === (b[c] ?? 0));
export const fits = (pick: Partial<PkmTokens>, limit: Partial<PkmTokens>) => BALLS.every(c => (pick[c] ?? 0) <= (limit[c] ?? 0));

export function marketCard(view: PkmGameView, id: string) {
  return STAGES.flatMap(stage => view.market[stage]).find((card): card is PkmCard => card?.id === id);
}
export function ownTarget(view: PkmGameView, id: string) {
  return marketCard(view, id) ?? view.own?.reserved.find(card => card.id === id);
}
export function phaseText(view: PkmGameView, mySeat: string | null, name: string) {
  if (view.phase === "finished") return "最后一轮结束";
  if (view.turnPlayerId !== mySeat) {
    if (view.phase === "evolution") return name + "正在决定是否进化";
    if (view.phase === "discard") return name + "正在归还多余的球";
    return "轮到" + name;
  }
  if (view.phase === "discard") return "归还 " + (view.legal?.discardCount ?? 0) + " 个球";
  if (view.phase === "evolution") return "回合最后一步：选择进化或跳过";
  return "轮到你了";
}
export function moveText(move: PkmAction, view: PkmGameView) {
  switch (move.type) {
    case "take": return "已取球：" + ballsText(move.balls);
    case "reserve": return move.source.kind === "deck" ? "已从" + STAGE[move.source.stage] + "牌库预留一张" : "已预留" + (marketCard(view, move.source.cardId)?.name ?? "一张牌");
    case "capture": return "已捕捉" + (ownTarget(view, move.cardId)?.name ?? "一张牌");
    case "discard": return "已归还 " + total(move.balls) + " 个球";
    case "evolve": return "已进化为" + (ownTarget(view, move.toId)?.name ?? "目标");
    case "skipEvolution": return "已跳过进化";
    default: return "行动已完成";
  }
}

/** Presentation only. Never use these helpers to decide rule legality. */
/** 队伍里一只宝可梦离进化还差什么：差几点折扣；折扣够了就看目标牌在不在牌桌上（或自己的预订里）。 */
export function evoProgress(card: PkmCard, bonuses: Record<PkmColor, number>, view: PkmGameView): { state: "final" | "short" | "wait" | "ready"; short: number } {
  const evo = card.evolution;
  if (!evo) return { state: "final", short: 0 };
  const short = Math.max(0, evo.amount - bonuses[evo.color]);
  if (short) return { state: "short", short };
  const out = [...STAGES.flatMap(stage => view.market[stage]), ...(view.own?.reserved ?? [])].some(c => c?.dex === evo.toDex);
  return { state: out ? "ready" : "wait", short: 0 };
}
export function blindDecks(view: PkmGameView) {
  return (view.legal?.reserves ?? []).flatMap(source => source.kind === "deck" ? [source.stage] : []);
}
export function publicNotes(old: PkmGameView, next: PkmGameView, names: ReadonlyMap<string, string>) {
  const actor = old.players.find(p => p.id === old.turnPlayerId);
  const after = next.players.find(p => p.id === actor?.id);
  if (!actor || !after) return null;
  const name = names.get(actor.id) ?? "玩家";
  const beforeCards = new Set(actor.captured.map(c => c.id));
  const added = after.captured.filter(c => !beforeCards.has(c.id));
  if (added.length === 1) return name + (after.evolutionCount > actor.evolutionCount ? "进化为" : "捕捉了") + added[0]!.name;
  if (after.reservedCount > actor.reservedCount) return name + "预留了一张牌";
  if (total(after.balls) > total(actor.balls)) return name + "取了球";
  if (old.phase === "discard" && total(after.balls) < total(actor.balls)) return name + "归还了多余的球";
  if (old.phase === "evolution" && (next.round !== old.round || next.turnPlayerId !== old.turnPlayerId || next.phase === "finished")) return name + "跳过了进化";
  return null;
}
