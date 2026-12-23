// 本站新增：灌溉扩展的状态。
import type { MillGoods, MillId } from './mills'

export type WaterState = {
  /** 这一局抽到的 4 座磨坊；owner 是建了它的人 */
  mills: { id: MillId; owner: string | null }[]
}
export type WaterFarm = {
  canals: string[]
  /** 格子 → 果树几级 */
  trees: Record<string, number>
  /** 格子 → 磨坊和上面放着的东西 */
  mills: Record<string, { id: MillId; goods: MillGoods }>
  /** 田 → 播种时放上去、还没拿走的食物 */
  food: Record<string, number>
}
export type WaterRequest =
  | { kind: 'canal'; edges: string[]; canals: string[]; min: number; max: number; free: boolean }
  | { kind: 'mill'; id: MillId; tiles: { row: number; col: number }[] }
  | { kind: 'fruit'; tiles: { row: number; col: number }[]; fruit: number; cider: boolean }
  | { kind: 'cut'; trees: Record<string, number> }
