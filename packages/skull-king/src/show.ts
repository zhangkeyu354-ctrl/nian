import { CARDS, type Played, type SKState, type SKView, type TrickResult } from "./index.ts";

/** 演出时长（毫秒）。网页照这个演，服务器照这个让人机等一等；改演出时两边一起变。 */
export function playMs(p: Played): number {
  const c = CARDS[p.id];
  if (c.kind === "king") return 1500;
  if (c.kind === "kraken" || c.kind === "whale") return 1300;
  if (c.kind === "pirate" || c.kind === "mermaid" || (c.kind === "tigress" && p.as === "pirate")) return 950;
  return 560;
}
/** 骷髅王被抓、骷髅王抓海盗：插一段特写 */
export const cutIn = (r: TrickResult) => !r.destroyed && r.bonus.some((b) => b.label.includes("骷髅王"));
export function trickMs(r: TrickResult): number {
  if (r.destroyed) return r.winner === null ? 2700 : 3900;
  if (cutIn(r)) return 3900;
  return r.bonus.length ? 2500 : 1900;
}
export const REVEAL_MS = 2700;
export const DEAL_MS = 900;

/** 人机下一步之前要等多久，好让大家看完上一步的演出 */
export function botPause(s: SKState): number {
  if (s.phase === "BID") return s.players.some((p) => p.bid !== null) ? 700 : DEAL_MS + 500;
  if (s.phase === "SHOT") return s.players.some((p) => p.shot !== null) ? 700 : REVEAL_MS + 300;
  const last = s.tricks.at(-1), ghost = s.ghost ? 800 : 0;
  if (s.trick.length) return playMs(s.trick.at(-1)!) + 500 + (s.trick.length === 1 && !s.tricks.length ? 0 : ghost / 2);
  if (last) return playMs(last.cards.at(-1)!) + trickMs(last) + 350 + ghost / 2;
  return REVEAL_MS + 300;
}

/** 本轮到现在为止打出的每一张牌，按先后排好 */
export const playsOf = (v: Pick<SKView, "tricks" | "trick">): Played[] => [...v.tricks.flatMap((t) => t.cards), ...v.trick];
