// 本站新增：灌溉时的繁殖。牲口随时能换地方，所以替玩家按「生得最多」的摆法算。

import type { GameState, PlayerState } from '../contract/types'
import { computeAnimalZones } from '../domain/animal-zones'
import { waterCount } from './rules'

const ANIMALS_IN_ORDER = ['sheep', 'boar', 'cattle'] as const
type Animal = typeof ANIMALS_IN_ORDER[number]
export const waterLitters = (state: GameState, player: PlayerState): { type: Animal; offspring: number; parents: number }[] => {
  const zones = computeAnimalZones(player, state), loose = Math.min(1, zones.filter(zone => zone.zoneType === 'house').length) + zones.filter(zone => zone.zoneType === 'stable').length
  const pastures = zones.flatMap(zone => {
    const pasture = zone.zoneType === 'pasture' && player.pastures.find(entry => entry.id === zone.id)
    return pasture ? [{ room: zone.capacity, water: waterCount(player, pasture.tiles) }] : []
  })
  const types = ANIMALS_IN_ORDER.filter(type => (player.resources[type] ?? 0) > 0)
  let best = { worth: 0, born: {} as Partial<Record<Animal, number>> }
  const born = (n: number, places: typeof pastures) => {
    // 先给每片有水的牧场尽量配对，剩下的随便放
    let left = n, young = 0
    for (const { room, water } of [...places].sort((a, b) => Math.min(b.water, b.room >> 1) - Math.min(a.water, a.room >> 1))) { const pairs = Math.min(water, room >> 1, left >> 1); young += pairs; left -= pairs * 2 }
    return young
  }
  const plan: (Animal | undefined)[] = []
  const walk = (at: number): void => {
    if (at < pastures.length) { for (const type of [undefined, ...types]) { plan[at] = type; walk(at + 1) } return }
    let spare = 0, worth = 0
    const litter: Partial<Record<Animal, number>> = {}
    for (const type of types) {
      const n = player.resources[type] ?? 0, places = pastures.filter((_, i) => plan[i] === type)
      spare += Math.max(0, n - places.reduce((sum, place) => sum + place.room, 0))
      const young = born(n, places)
      if (young) { litter[type] = young; worth += young * (10 + ANIMALS_IN_ORDER.indexOf(type)) }
    }
    if (spare <= loose && worth > best.worth) best = { worth, born: litter }
  }
  walk(0)
  return types.flatMap(type => best.born[type] ? [{ type, offspring: best.born[type]!, parents: best.born[type]! * 2 }] : [])
}
