// 本站新增：12 座磨坊。费用读自规则书插图，改动和奖励读自指南第 41–44 页。
// 市政磨坊（会面处）和公会磨坊（课程）只改小改良和职业，不发手牌时用不上，所以不放进抽选。
import type { Resource } from '../contract/types'

export type MillId = 'Major_Mill_Brine' | 'Major_Mill_Grain' | 'Major_Mill_Common' | 'Major_Mill_Pug' | 'Major_Mill_Wood' | 'Major_Mill_Fiber' | 'Major_Mill_Furrow' | 'Major_Mill_Orchard' | 'Major_Mill_Cider' | 'Major_Mill_Drainage'
export type MillExtra = 'canal' | 'grain' | 'clay' | 'boar' | 'reed' | 'vegetable' | 'fruit' | 'cider'
export type MillGoods = Partial<Record<MillExtra | 'food', number>>
type Mill = { id: MillId; number: number; name: string; space: string; cost: Partial<Resource>; extra: MillExtra }

export const MILLS: readonly Mill[] = [
  { id: 'Major_Mill_Brine', number: 1, name: 'Brine Mill', space: 'fishing', cost: { reed: 1, wood: 1 }, extra: 'canal' },
  { id: 'Major_Mill_Grain', number: 2, name: 'Grain Mill', space: 'grain-seeds', cost: { clay: 1, wood: 1 }, extra: 'grain' },
  { id: 'Major_Mill_Common', number: 3, name: 'Common Mill', space: 'day-laborer', cost: { reed: 1, wood: 1 }, extra: 'grain' },
  { id: 'Major_Mill_Pug', number: 4, name: 'Pug Mill', space: 'clay-pit', cost: { clay: 1, wood: 1 }, extra: 'clay' },
  { id: 'Major_Mill_Wood', number: 5, name: 'Wood Mill', space: 'forest', cost: { stone: 1, clay: 2 }, extra: 'boar' },
  { id: 'Major_Mill_Fiber', number: 6, name: 'Fiber Mill', space: 'reed-bank', cost: { reed: 1, clay: 1 }, extra: 'reed' },
  { id: 'Major_Mill_Furrow', number: 8, name: 'Furrow Mill', space: 'farmland', cost: { food: 2, wood: 1 }, extra: 'vegetable' },
  { id: 'Major_Mill_Orchard', number: 10, name: 'Orchard Mill', space: 'water-fruit', cost: { reed: 1, wood: 1 }, extra: 'fruit' },
  { id: 'Major_Mill_Cider', number: 11, name: 'Cider Mill', space: 'water-seeds', cost: { reed: 1, wood: 1 }, extra: 'cider' },
  { id: 'Major_Mill_Drainage', number: 12, name: 'Drainage Mill', space: 'water-irrigation', cost: { reed: 1, wood: 2 }, extra: 'canal' },
]
const byId = new Map<string, Mill>(MILLS.map(mill => [mill.id, mill]))
export const millOf = (id: string) => byId.get(id)
