// 本站新增：灌溉扩展的两张大改良和磨坊。食品榨机、发酵桶的费用和效果见指南第 41 页。
import type { MajorCardDisplay } from './types'
import { defineMajorCard } from '../card-source'
import type { CardSourceMetaInput } from '../card-source'
import { createSingleHarvestExchange } from '../helpers/stage-effects'
import { MILLS } from '../../water/mills'

const press = {
  id: 'Major_Water_FoodPress', name: 'Food Press', deck: 'major', number: 201, cost: { wood: 2, stone: 2 }, vp: 2, extraVp: false, desc: [],
  exchanges: [
    { from: { fruit: 1 }, to: { cider: 1 }, sourceId: 'Major_Water_FoodPress', triggers: ['anytime'] },
    { from: { vegetable: 1 }, to: { cider: 1 }, sourceId: 'Major_Water_FoodPress', triggers: ['anytime'] },
    { from: { fruit: 1 }, to: { food: 1, cider: 1 }, max: 1, triggers: ['harvest'] },
  ],
} satisfies CardSourceMetaInput
const vat = {
  id: 'Major_Water_FermentationVat', name: 'Fermentation Vat', deck: 'major', number: 202, cost: { wood: 3, stone: 1 }, vp: 3, extraVp: false, desc: [],
  exchanges: [
    { from: { fruit: 2 }, to: { cider: 3 }, sourceId: 'Major_Water_FermentationVat', triggers: ['anytime'] },
    { from: { grain: 3 }, to: { cider: 4 }, sourceId: 'Major_Water_FermentationVat', triggers: ['anytime'] },
    { from: { grain: 1 }, to: { food: 1, cider: 1 }, max: 1, triggers: ['harvest'] },
  ],
} satisfies CardSourceMetaInput

export const waterMajorSources = [
  ...[press, vat].map(meta => defineMajorCard({ meta, impl: { effect: { id: meta.id, onHarvest: createSingleHarvestExchange(meta.id) } } })),
  ...MILLS.map(mill => defineMajorCard({
    meta: { id: mill.id, name: mill.name, deck: 'major', number: 210 + mill.number, cost: mill.cost, vp: 0, extraVp: true, desc: [] },
    impl: { effect: { id: mill.id, onBuy: () => ({ type: 'leaf' as const, actionId: 'water-mill', sourceCard: mill.id, params: { id: mill.id } }) } },
  })),
]
export const waterMajorDisplays = waterMajorSources.map(source => source.meta as unknown as MajorCardDisplay & { kind: 'major' })
export const waterMajorImpls = Object.fromEntries(waterMajorSources.map(source => [source.id, source.impl]))
