/** Flip 7 各个页面共用的小东西 */
import { useEffect, useState } from "react";
import { ACTION_TEXT, FLIP7_BONUS, numValue, type Card, type Status } from "../../../../packages/flip7/src/index.ts";
import type { useFLRoom } from "./fl-net.ts";

export type Room = ReturnType<typeof useFLRoom>;
export const short = (n: string) => n.replace(/^🤖/, "");
export const AV = ["#e0604f", "#2f86c8", "#3c9a52", "#8d4cb0", "#e0a12c", "#1f9aa0", "#c23a6b", "#4f5fc4", "#b0702a", "#6b8a2a"];
export const STATUS: Record<Status, string> = { active: "在场", stayed: "停牌", frozen: "冻结", bust: "爆牌", flip7: "FLIP 7" };
export const sortLine = (l: Card[]) => [...l].sort((a, b) => numValue(a) - numValue(b));

/** 够宽就用三栏牌桌（电脑、横放的平板和手机） */
const WIDE = "(min-width: 700px) and (min-aspect-ratio: 11/10)";
export function useWide() {
  const [w, set] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => { const m = matchMedia(WIDE), on = () => set(m.matches); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, []);
  return w;
}
export function Rules({ open }: { open?: boolean }) {
  return (
    <details className="fl-panel fl-rules" open={open}>
      <summary>怎么玩</summary>
      <ol>
        <li>轮到你时选：<b>要牌</b>（翻一张）或<b>停牌</b>（锁定本轮分数，本轮不再翻）。</li>
        <li>翻到<b>和自己面前重复的数字</b>就爆牌，本轮 0 分。翻得越多分越高，也越容易爆。</li>
        <li>凑满 <b>7 张不同数字</b> = FLIP 7：本轮立刻结束，你额外 +{FLIP7_BONUS} 分。</li>
        <li><b>加分牌</b>：+2 到 +10 直接加分；<b>×2</b> 让数字总和翻倍（加分牌不翻倍）。它们不算进 7 张。</li>
        <li><b>冻结</b>：{ACTION_TEXT.freeze}。<b>连抽三张</b>：{ACTION_TEXT.flip3}，中途爆牌或 FLIP 7 就停。<b>第二次机会</b>：{ACTION_TEXT.second}；一次只能拿一张，多的要送给别人。</li>
        <li>所有人都停牌 / 冻结 / 爆牌，或有人 FLIP 7，本轮结束，各自把分加到总分。<b>有人到 200 分</b>，总分最高的人获胜（并列就加赛一轮）。</li>
      </ol>
      <p className="fl-small">牌堆 94 张：数字 12 有 12 张、11 有 11 张……1 有 1 张、0 有 1 张；加分牌 6 张；冻结、连抽三张、第二次机会各 3 张。牌堆不会每轮重洗。</p>
    </details>
  );
}

export function useLeft(deadline: number | null, offset: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  return deadline ? Math.max(0, Math.ceil((deadline - now - offset) / 1000)) : null;
}
export function Ring({ left, total, hurry }: { left: number; total: number; hurry: boolean }) {
  const C = 2 * Math.PI * 15;
  const f = Math.max(0, Math.min(1, left / total));
  return (
    <span className={"fl-timer" + (hurry ? " hurry" : "")} aria-label={`剩 ${left} 秒`}>
      <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" className="bg" /><circle cx="18" cy="18" r="15" className="fg" strokeDasharray={C} strokeDashoffset={C * (1 - f)} /></svg>
      <b>{left}</b>
    </span>
  );
}
