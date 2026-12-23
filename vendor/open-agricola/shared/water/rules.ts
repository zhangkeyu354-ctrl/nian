// 本站新增：灌溉扩展（Agricola Special Edition 扩展规则书第 16–25 页、指南第 41–49 页，不发手牌的玩法）。
import type { FarmTilePosition, GameState, PlayerState, Resource } from '../contract/types'
import { FARM_COLS, FARM_ROWS, getAllTilePositions, parseEdgeId, positionKey } from '../domain/farmyard-geometry'
import { getUsedFarmyardTileKeys } from '../domain/farmyard-usage-core'
import { getPlacementBlockedFarmyardSpaceKeys } from '../domain/farmyard-space-states'
import { createSeededRng, shuffleWithRng, type GameSeed } from '../utils/rng'
import { MILLS, millOf, type MillGoods } from './mills'
import type { WaterFarm, WaterState } from './types'

export const CANAL_SUPPLY = 60
export const TREE_TOP = 4

export const createWaterState = (seed: GameSeed): WaterState => ({
  mills: shuffleWithRng(MILLS.map(mill => mill.id), createSeededRng(seed, 'water-mills')).slice(0, 4).map(id => ({ id, owner: null })),
})
export const createWaterFarm = (): WaterFarm => ({ canals: [], trees: {}, mills: {}, food: {} })

const around = ({ row, col }: FarmTilePosition) => [`H-${row}-${col}`, `H-${row + 1}-${col}`, `V-${row}-${col}`, `V-${row}-${col + 1}`]
const isRiver = (edge: string) => edge.startsWith('V-') && edge.endsWith(`-${FARM_COLS}`)
const next = ({ row, col }: FarmTilePosition) => [{ row: row - 1, col }, { row: row + 1, col }, { row, col: col - 1 }, { row, col: col + 1 }]

/** 挨着几条水：每段水渠算 1，右边的河总共算 1。没开灌溉时是 0。 */
export const waterCount = (player: Pick<PlayerState, 'water'>, tiles: readonly FarmTilePosition[]): number => {
  if (!player.water) return 0
  const edges = new Set(tiles.flatMap(around))
  return player.water.canals.filter(edge => edges.has(edge)).length + ([...edges].some(isRiver) ? 1 : 0)
}
/** 这块地能不能播种。没开灌溉时都能。 */
export const canWaterField = (player: Pick<PlayerState, 'water'>, tile: FarmTilePosition) => !player.water || waterCount(player, [tile]) > 0

/** 两间房中间有没有水渠隔着。 */
export const canalBetween = (player: Pick<PlayerState, 'water'>, a: FarmTilePosition, b: FarmTilePosition): boolean => {
  const mine = new Set(around(a))
  return !!player.water && around(b).some(edge => mine.has(edge) && player.water!.canals.includes(edge))
}
/** 房子不能被水渠隔开：新房间和旁边每间房之间都不能有水渠。 */
export const roomsStayDry = (player: Pick<PlayerState, 'water' | 'roomTiles'>, rooms: readonly FarmTilePosition[]): boolean => {
  if (!player.water) return true
  const all = [...player.roomTiles, ...rooms]
  return rooms.every(room => next(room).every(side => !all.some(tile => positionKey(tile) === positionKey(side)) || !canalBetween(player, room, side)))
}

const ends = (edge: string): string[] => {
  const at = parseEdgeId(edge)
  if (!at) return []
  return at.type === 'H' ? [`${at.row}:${at.col}`, `${at.row}:${at.col + 1}`] : [`${at.row}:${at.col}`, `${at.row + 1}:${at.col}`]
}
const RIVER = Array.from({ length: FARM_ROWS + 1 }, (_, row) => `${row}:${FARM_COLS}`)
const ALL_EDGES = [...new Set(getAllTilePositions().flatMap(around))].filter(edge => !isRiver(edge))

/** 还没挖、又不穿过房子的位置。连不连得上另外算。 */
export const freeCanalEdges = (player: PlayerState): string[] => {
  if (!player.water) return []
  const rooms = new Set(player.roomTiles.map(positionKey)), dug = new Set(player.water.canals)
  const inside = new Set(player.roomTiles.flatMap(tile => next(tile).filter(side => rooms.has(positionKey(side))).flatMap(side => { const mine = new Set(around(tile)); return around(side).filter(edge => mine.has(edge)) })))
  return ALL_EDGES.filter(edge => !dug.has(edge) && !inside.has(edge))
}
/** 这几段能不能一段接一段地挖出来。 */
export const canDig = (player: PlayerState, edges: readonly string[]): boolean => {
  if (!player.water || new Set(edges).size !== edges.length) return false
  const free = new Set(freeCanalEdges(player)), wet = new Set([...RIVER, ...player.water.canals.flatMap(ends)])
  if (!edges.every(edge => free.has(edge))) return false
  let rest = [...edges]
  while (rest.length) {
    const found = rest.filter(edge => ends(edge).some(point => wet.has(point)))
    if (!found.length) return false
    for (const edge of found) for (const point of ends(edge)) wet.add(point)
    rest = rest.filter(edge => !found.includes(edge))
  }
  return true
}
export const canalsLeft = (state: GameState) => CANAL_SUPPLY - state.players.reduce((n, player) => n + (player.water?.canals.length ?? 0), 0)
export const canDigSomewhere = (state: GameState, player: PlayerState) => canalsLeft(state) > 0 && freeCanalEdges(player).some(edge => canDig(player, [edge]))

/** 空地：没有房、田、畜栏、牧场、果树、磨坊。 */
export const emptyTiles = (player: PlayerState): FarmTilePosition[] => {
  const used = getUsedFarmyardTileKeys(player), blocked = getPlacementBlockedFarmyardSpaceKeys(player)
  return getAllTilePositions().filter(tile => !used.has(positionKey(tile)) && !blocked.has(positionKey(tile)))
}
export const millTiles = (player: PlayerState) => player.water ? emptyTiles(player).filter(tile => waterCount(player, [tile]) > 0) : []

/** 第一棵种哪都行，以后每棵都要挨着已经有的树。 */
export const canPlant = (player: PlayerState, tiles: readonly FarmTilePosition[]): boolean => {
  if (!player.water) return false
  const free = new Set(emptyTiles(player).map(positionKey)), grown = new Set(Object.keys(player.water.trees))
  if (new Set(tiles.map(positionKey)).size !== tiles.length || !tiles.every(tile => free.has(positionKey(tile)))) return false
  let rest = [...tiles]
  if (!grown.size && rest.length) grown.add(positionKey(rest.shift()!))
  while (rest.length) {
    const found = rest.filter(tile => next(tile).some(side => grown.has(positionKey(side))))
    if (!found.length) return false
    for (const tile of found) grown.add(positionKey(tile))
    rest = rest.filter(tile => !found.includes(tile))
  }
  return true
}

const tileAt = (key: string): FarmTilePosition => { const [row, col] = key.split('-').map(Number); return { row: row!, col: col! } }
export const millLevel = (player: PlayerState, key: string) => Math.min(4, waterCount(player, [tileAt(key)]))
/** 把这一级和下面各级的奖励放到磨坊上；上面还有东西就不放。 */
export const fillMill = (player: PlayerState, key: string): void => {
  const mill = player.water?.mills[key]
  if (!mill || Object.keys(mill.goods).length) return
  const level = millLevel(player, key), extra = millOf(mill.id)!.extra, goods: MillGoods = {}
  const food = Math.min(level, 2) + (level >= 4 ? 1 : 0)
  if (food) goods.food = food
  if (level >= 3) goods[extra] = (goods[extra] ?? 0) + 1
  mill.goods = goods
}
/** 有人去了磨坊改过的地方：别人的磨坊得奖励。 */
export const rewardMill = (state: GameState, visitor: PlayerState, spaceId: string): void => {
  for (const { id, owner } of state.water?.mills ?? []) {
    if (!owner || owner === visitor.id || millOf(id)!.space !== spaceId) continue
    const player = state.players.find(p => p.id === owner)
    for (const [key, mill] of Object.entries(player?.water?.mills ?? {})) if (mill.id === id) fillMill(player!, key)
  }
}

/** 收获的田地阶段末尾：果树长高、结果，磨坊上的东西收下来。返回收到的东西和可以挖的水渠段数。 */
export const growAndCollect = (player: PlayerState): { gained: Partial<Resource>; canals: number } => {
  const gained: Partial<Resource> = {}
  let canals = 0
  if (!player.water) return { gained, canals }
  for (const [key, height] of Object.entries(player.water.trees)) {
    const grown = height + waterCount(player, [tileAt(key)])
    player.water.trees[key] = Math.min(TREE_TOP, grown)
    if (grown > TREE_TOP) gained.fruit = (gained.fruit ?? 0) + 1
  }
  for (const mill of Object.values(player.water.mills)) {
    for (const [good, n] of Object.entries(mill.goods) as [keyof MillGoods, number][]) {
      if (good === 'canal') canals += n
      else gained[good] = (gained[good] ?? 0) + n
    }
    mill.goods = {}
  }
  for (const [good, n] of Object.entries(gained) as [keyof Resource, number][]) player.resources[good] = (player.resources[good] ?? 0) + n
  return { gained, canals }
}

/** 收一块田时一起拿走的食物：每次 1 个，田空了就全拿。 */
export const takeFieldFood = (player: PlayerState, tile: FarmTilePosition, empty: boolean): number => {
  const key = positionKey(tile), left = player.water?.food[key] ?? 0, taken = empty ? left : Math.min(1, left)
  if (!taken) return 0
  if (left > taken) player.water!.food[key] = left - taken
  else delete player.water!.food[key]
  player.resources.food += taken
  return taken
}

const NO_DRINK = ['meeting-place', 'wish-children', 'urgent-wish-children', 'modest-wish-children-56']
/** 花 1 苹果酒，去只有 1 个人的格子。 */
export const canDrink = (state: GameState, player: PlayerState, space: { id: string; takenBy: readonly unknown[] }) =>
  !!state.water && (player.resources.cider ?? 0) >= 1 && space.takenBy.length === 1 && !NO_DRINK.includes(space.id)

const by = (n: number, steps: readonly number[]) => [-1, 1, 2, 3, 4][steps.filter(step => n >= step).length]!
/** 终局多算的四样。 */
export const scoreWater = (player: PlayerState) => {
  if (!player.water) return []
  const canals = player.water.canals.length, trees = Object.keys(player.water.trees).length, fruits = player.resources.fruit ?? 0, mills = Object.keys(player.water.mills)
  return [
    { key: 'canals' as const, quantity: canals, score: by(canals, [3, 5, 7, 9]) },
    { key: 'trees' as const, quantity: trees, score: by(trees, [1, 2, 3, 4]) },
    { key: 'fruits' as const, quantity: fruits, score: by(fruits, [1, 3, 5, 7]) },
    { key: 'mills' as const, quantity: mills.length, score: mills.reduce((n, key) => n + [0, 0, 1, 1, 2][millLevel(player, key)]!, 0) },
  ]
}
