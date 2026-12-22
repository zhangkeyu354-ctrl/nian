/** 五款花砖的统一入口：房间、人机、测试都只认这里。 */
import type { AzEdition, AzEvent, AzLevel, AzResult } from "./common.ts";
import { applyBase, botBase, createBase, legalBase, normalizeBase, viewBase, waitingBase, type BaseAction, type BaseConfig, type BaseState } from "./base.ts";
import { applyPavilion, botPavilion, createPavilion, legalPavilion, normalizePavilion, viewPavilion, waitingPavilion, type PavAction, type PavConfig, type PavState } from "./pavilion.ts";
import { applySintra, botSintra, createSintra, legalSintra, normalizeSintra, viewSintra, waitingSintra, type SinAction, type SinConfig, type SinState } from "./sintra.ts";
import { applyDuel, botDuel, createDuel, legalDuel, normalizeDuel, viewDuel, waitingDuel, type DuelAction, type DuelConfig, type DuelState } from "./duel.ts";
import { applyGarden, botGarden, createGarden, legalGarden, normalizeGarden, viewGarden, waitingGarden, type GardenAction, type GardenConfig, type GardenState } from "./garden.ts";
export type { AzEdition, AzEvent, AzLevel, AzResult } from "./common.ts";

export type AzState = BaseState | PavState | SinState | DuelState | GardenState;
export type AzMove = BaseAction | PavAction | SinAction | DuelAction | GardenAction;
export type AzConfig = BaseConfig | PavConfig | SinConfig | DuelConfig | GardenConfig;
export interface AzSettings { edition: AzEdition; config: AzConfig }

export const AZ_EDITIONS: { id: AzEdition; name: string; min: number; max: number; time: string; line: string }[] = [
  { id: "base", name: "花砖物语", min: 2, max: 4, time: "30–45 分钟", line: "从工厂拿同色砖，填满一行，贴上宫殿的墙。" },
  { id: "pavilion", name: "夏日行宫", min: 2, max: 4, time: "30–45 分钟", line: "菱形砖拼成六瓣星，每轮有一种颜色能当百搭。" },
  { id: "duel", name: "双人对决", min: 2, max: 2, time: "30–45 分钟", line: "只限两人。先铺穹顶板，再把日月工厂的圆砖放上去。" },
  { id: "sintra", name: "彩绘玻璃", min: 2, max: 4, time: "30–45 分钟", line: "工匠沿着窗子往右走，一格一格装满彩色玻璃。" },
  { id: "garden", name: "女王花园", min: 2, max: 4, time: "45–60 分钟", line: "六角砖按颜色或图案连成片，围住喷泉和亭子。" },
];
export const editionOf = (id: unknown) => AZ_EDITIONS.find(e => e.id === id);

interface Kit { config(raw: unknown): any; create(ids: string[], raw: unknown, seed: number): any; apply(s: any, seat: number, a: any): void; waiting(s: any): number[]; legal(s: any, seat: number): any[]; bot(s: any, seat: number, level: AzLevel): any; view(s: any, seat: number): any }
const KITS: Record<AzEdition, Kit> = {
  base: { config: normalizeBase, create: createBase, apply: applyBase, waiting: waitingBase, legal: legalBase, bot: botBase, view: viewBase },
  pavilion: { config: normalizePavilion, create: createPavilion, apply: applyPavilion, waiting: waitingPavilion, legal: legalPavilion, bot: botPavilion, view: viewPavilion },
  sintra: { config: normalizeSintra, create: createSintra, apply: applySintra, waiting: waitingSintra, legal: legalSintra, bot: botSintra, view: viewSintra },
  duel: { config: normalizeDuel, create: createDuel, apply: applyDuel, waiting: waitingDuel, legal: legalDuel, bot: botDuel, view: viewDuel },
  garden: { config: normalizeGarden, create: createGarden, apply: applyGarden, waiting: waitingGarden, legal: legalGarden, bot: botGarden, view: viewGarden },
};
/** 传入什么都能得到一份合法设置；认不出的版本按基础版处理 */
export function azSettings(raw?: unknown): AzSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<AzSettings>, edition = editionOf(r.edition)?.id ?? "base";
  return { edition, config: KITS[edition].config(r.config) };
}
export const azMax = (raw?: unknown) => editionOf(azSettings(raw).edition)!.max;
export const createAz = (ids: string[], settings: AzSettings, seed: number): AzState => KITS[settings.edition].create(ids, settings.config, seed);
/** 在副本上执行，出错时原局面不变 */
export function applyAz(s: AzState, seat: number, a: AzMove): AzState { const t = structuredClone(s); KITS[s.edition].apply(t, seat, a); return t; }
export const waitingAz = (s: AzState): number[] => KITS[s.edition].waiting(s);
export const legalAz = (s: AzState, seat: number): AzMove[] => KITS[s.edition].legal(s, seat);
/** 人机只读一份副本，不会动到真正的局面（连随机数也不会） */
export const botAz = (s: AzState, seat: number, level: AzLevel): AzMove => KITS[s.edition].bot(structuredClone(s), seat, level);
export const viewAz = (s: AzState, seat: number) => KITS[s.edition].view(s, seat);
/** 新出现的事件在牌桌上大约要演多久（毫秒）：人机和限时都等演完再走 */
export function paceOf(events: AzEvent[]): number {
  const lays = new Map<unknown, number>(), slow: Record<string, number> = { deal: 1500, floor: 450, window: 800, score: 1300, special: 500, crash: 600, surround: 500, card: 500, placing: 500 };
  let ms = 1050;
  for (const e of events) { if (e.k === "lay") lays.set(e.seat, (lays.get(e.seat) ?? 0) + 1); ms += slow[e.k] ?? 0; }
  return Math.min(8000, ms + 620 * Math.max(0, ...lays.values()));
}
