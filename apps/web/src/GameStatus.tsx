import { useEffect, useRef } from "react";
import type { GameState } from "../../../packages/shared/src/types.ts";
import { actorName, cardNames } from "../../../packages/game-engine/src/index.ts";
import { checkNames } from "./labels.ts";
import { actorColor } from "./playerColors.ts";

/** 让所有人随时知道"现在是什么阶段、谁在做什么"（2026-10-21） */
const short = (id: string) => actorName(id).split("·")[0];

export function phaseTitle(s: GameState): string {
  if (s.winner) return s.winner === "survivor" ? "逃生者获胜" : "杀手获胜";
  if (s.phase === "SETUP") return "出发前：掷出生骰";
  const at = `第 ${s.round} 轮`;
  if (s.phase === "PLANNING") return at + " · 选牌";
  if (s.phase === "BONUS_OFFER") return at + " · 杀手加时";
  if (s.phase === "ACTING" && s.turn)
    return `${at} · ${s.turn.actorId === s.killerId ? "杀手" : "逃生者"}行动${s.turn.bonus ? "（奖励）" : ""}`;
  return at;
}

/** 一句大白话：此刻谁在做什么。最多十几个字，手机上也放得下 */
export function nowDoing(s: GameState): string {
  if (s.winner) return "";
  if (s.window) return `${short(s.window.actors[s.window.index])}在想要不要用技能`;
  const c = s.choice;
  if (c) {
    const who = short(c.actorId);
    const map: Record<string, string> = {
      SPAWN_ROLL: "掷出生骰",
      ROLL_DICE: `掷骰：${checkNames[String(c.checkKind)] ?? "检定"}`,
      KEEP: "选留哪颗骰子",
      REVEAL: "翻开一个道具",
      KEEP_ITEM: "选留哪件物品",
      BONUS_CARD: "选奖励行动的牌",
      OPTIONAL_MOVE: "决定要不要再走",
      CARRY: "扛起了人，选路线",
      CARRY_REROUTE: c.stepwise ? `扛着人，还能走 ${c.budget} 步` : "被拦下，重新选路",
      PHANTASM: "触发了鬼灵陷阱",
      PHANTASM_TARGET: "重新选目标",
      MAP_REVEAL: "用地图翻道具",
      REPLAN: "换一张移动牌",
      DOCTOR_SHOCK: "被电火花击中",
    };
    return `${who} ${map[c.kind] ?? "在做选择"}`;
  }
  if (s.phase === "PLANNING") {
    const need = [...s.survivors, s.killerId].filter((id) => !s.actors[id].hookId);
    return `${need.filter((id) => s.plans[id]?.length).length}/${need.length} 人选好了`;
  }
  if (s.phase === "BONUS_OFFER") return "杀手决定要不要多走一次";
  const t = s.turn;
  if (s.phase === "ACTING" && t) {
    const who = short(t.actorId), card = t.card ? cardNames[t.card]?.split("（")[0] : "";
    if (t.stage === "MOVE") return `${who} 出了「${card}」`;
    if (t.stage === "INTERACT" && !t.interactionSpent) return `${who} 选一件事做`;
    if (t.stage === "SELECT_BONUS") return `${who} 选奖励行动的牌`;
    return `${who} 行动结束`;
  }
  return "";
}

/** 行动顺序条：计划阶段显示谁已选好；行动阶段显示顺序、已完成、当前、未到 */
export function OrderStrip({ state: s }: { state: GameState }) {
  let items: Array<{ id: string; label: string; status: "done" | "now" | "todo" | "out" }> = [];
  if (s.phase === "PLANNING") {
    items = [...s.survivors, s.killerId].map((id) => ({
      id,
      label: id === s.killerId ? "杀手" : short(id),
      status: s.actors[id].hookId ? "out" : s.plans[id]?.length ? "done" : "todo",
    }));
  } else if (s.phase === "SETUP" && s.choice?.kind === "SPAWN_ROLL") {
    const order = s.choice.order as string[], at = s.choice.index as number;
    items = order.map((id, i) => ({ id, label: id === s.killerId ? "杀手" : short(id), status: i < at ? "done" : i === at ? "now" : "todo" }));
  } else if (s.turnOrder?.length && (s.phase === "ACTING" || s.phase === "BONUS_OFFER")) {
    let k = 0;
    items = s.turnOrder.map((id, i) => {
      const killerN = id === s.killerId ? ++k : 0;
      return {
        id,
        label: id === s.killerId ? `杀手${killerN}` : short(id),
        status: s.actors[id].hookId
          ? "out"
          : i < s.cursor || s.phase === "BONUS_OFFER"
            ? "done"
            : i === s.cursor
              ? "now"
              : "todo",
      };
    });
  }
  const ref = useRef<HTMLOListElement>(null);
  const nowIndex = items.findIndex((x) => x.status === "now");
  useEffect(() => {
    const el = ref.current?.children[nowIndex] as HTMLElement | undefined;
    el?.scrollIntoView?.({ inline: "center", block: "nearest" });
  }, [nowIndex, s.round]);
  if (!items.length) return null;
  return (
    <ol ref={ref} className="order-strip" data-testid="order-strip" aria-label="行动顺序">
      {items.map((x, i) => (
        <li key={i} className={"os-" + x.status} style={{ ["--c" as string]: actorColor(s, x.id) }}>
          <img src={`/assets/mobile/standee/portrait_${x.id}.webp`} alt="" />
          <span>{x.label}</span>
          {s.phase === "PLANNING" && x.status === "done"
            ? Array.from({ length: s.plans[x.id]?.length ?? 1 }, (_, k) => (
                <img key={k} className="os-card-back" src="/assets/cards/movement_back.webp" alt="已选好" />
              ))
            : null}
        </li>
      ))}
    </ol>
  );
}
