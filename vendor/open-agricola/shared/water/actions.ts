// 本站新增：灌溉扩展的几步动作：挖水渠、放磨坊、用水果、砍树。
import type { ActionChoiceOption, ActionDefinition, ActionExecutionResult, ActionMutationContext, FarmTilePosition, GameState, PlayerState, Resource } from '../contract/types'
import { getMajorCard } from '../cards/major'
import { positionKey } from '../domain/farmyard-geometry'
import { prependDerivedLogEntries } from '../events/log-cache'
import { canDig, canDigSomewhere, canPlant, canalsLeft, emptyTiles, fillMill, freeCanalEdges, millTiles } from './rules'
import { dressSpaces } from './spaces'
import type { WaterRequest } from './types'
import type { MillId } from './mills'

const FAIL: ActionExecutionResult = { type: 'fail', errorKey: 'log.action', recoverable: true }
const OK: ActionExecutionResult = { type: 'ok' }
const base = { roundAvailable: 1, gainPerRound: {} }
const ask = (water: WaterRequest, skip = false): ActionExecutionResult => ({
  type: 'request', promptKey: 'ui.water',
  request: { kind: 'choice', options: [{ value: 'confirm', labelKey: 'ui.interactionConfirm' }, ...(skip ? [{ value: 'skip', labelKey: 'ui.interactionSkip' }] : [])] as ActionChoiceOption[], requiresExplicitChoice: true, water },
})
export const waterLog = (state: GameState, player: PlayerState, key: string, params: Record<string, unknown> = {}) =>
  prependDerivedLogEntries(state, [{ key: `log.water.${key}`, params: { ...params, player: player.name }, playerId: player.id }])
const isTile = (t: unknown): t is FarmTilePosition => !!t && typeof t === 'object' && Number.isInteger((t as FarmTilePosition).row) && Number.isInteger((t as FarmTilePosition).col)

type CanalParams = { max?: number; min?: number; free?: boolean }
const canalRoom = (state: GameState, player: PlayerState, params?: Record<string, unknown>) => {
  const { max = 1, min = 0, free = false } = (params ?? {}) as CanalParams
  const top = Math.min(max, canalsLeft(state), free ? max : player.resources.wood)
  return { max: top, min, free, open: top >= Math.max(1, min) && canDigSomewhere(state, player) }
}
export const waterCanalAction: ActionDefinition = {
  ...base, id: 'water-canal', nameKey: 'actions.water-canal.name', descriptionKey: 'actions.water-canal.description',
  canBeExecutedByPlayer: (state, player, context) => canalRoom(state, player, context?.params).open || canalRoom(state, player, context?.params).min === 0,
  execute: ({ state, player, params }) => {
    const { max, min, free, open } = canalRoom(state, player, params)
    if (!open) return min ? FAIL : OK
    return ask({ kind: 'canal', edges: freeCanalEdges(player), canals: [...player.water!.canals], min, max, free }, min === 0)
  },
  resolveChoice: ({ state, player, params }, choice, payload) => {
    const { max, min, free } = canalRoom(state, player, params), raw = (payload as { edges?: unknown } | undefined)?.edges
    if (choice === 'skip') return min ? FAIL : OK
    const edges = Array.isArray(raw) && raw.every((edge): edge is string => typeof edge === 'string') ? raw : []
    if (!edges.length || edges.length < min || edges.length > max || !canDig(player, edges)) return FAIL
    player.water!.canals.push(...edges)
    waterLog(state, player, 'canal', { count: edges.length })
    return free ? OK : { type: 'flow', flow: { type: 'leaf', actionId: 'pay', params: { cost: { wood: edges.length }, sourceActionId: 'water-irrigation' } } }
  },
}

export const waterMillAction: ActionDefinition = {
  ...base, id: 'water-mill', nameKey: 'actions.water-mill.name', descriptionKey: 'actions.water-mill.description',
  canBeExecutedByPlayer: (_state, player) => millTiles(player).length > 0,
  execute: ({ player, params }) => ask({ kind: 'mill', id: params?.id as MillId, tiles: millTiles(player) }),
  resolveChoice: ({ state, player, params }, choice, payload) => {
    const id = params?.id as MillId, tile = (payload as { tile?: unknown } | undefined)?.tile, mill = state.water?.mills.find(entry => entry.id === id)
    if (choice !== 'confirm' || !mill || mill.owner || !isTile(tile) || !millTiles(player).some(at => positionKey(at) === positionKey(tile))) return FAIL
    const at = { row: tile.row, col: tile.col }, key = positionKey(at)
    mill.owner = player.id
    player.farmTerrain = [...(player.farmTerrain ?? []), { ...at, kind: 'mill' }]
    player.water!.mills[key] = { id, goods: {} }
    fillMill(player, key)
    dressSpaces(state)
    return OK
  },
}

const canPress = (player: PlayerState) => player.improvements.some(id => getMajorCard(id)?.isCookery)
export const waterFruitAction: ActionDefinition = {
  ...base, id: 'water-orchard', nameKey: 'actions.water-orchard.name', descriptionKey: 'actions.water-orchard.description',
  canBeExecutedByPlayer: (_state, player) => (player.resources.fruit ?? 0) > 0 && (canPress(player) || emptyTiles(player).some(tile => canPlant(player, [tile]))),
  execute: ({ player }) => ask({ kind: 'fruit', tiles: emptyTiles(player), fruit: player.resources.fruit ?? 0, cider: canPress(player) }),
  resolveChoice: ({ state, player, eventSink }: ActionMutationContext, choice, payload) => {
    const raw = (payload ?? {}) as { trees?: unknown; cider?: unknown }, trees = Array.isArray(raw.trees) ? raw.trees : [], cider = raw.cider ?? 0
    if (choice !== 'confirm' || !trees.every(isTile) || typeof cider !== 'number' || !Number.isInteger(cider) || cider < 0 || cider && !canPress(player)) return FAIL
    const used = trees.length + cider
    if (!used || used > (player.resources.fruit ?? 0) || trees.length && !canPlant(player, trees)) return FAIL
    player.resources.fruit! -= used
    for (const { row, col } of trees) {
      player.farmTerrain = [...(player.farmTerrain ?? []), { row, col, kind: 'tree' }]
      player.water!.trees[positionKey({ row, col })] = 1
    }
    if (trees.length) waterLog(state, player, 'plant', { count: trees.length })
    if (cider) waterLog(state, player, 'cider', { count: cider })
    void eventSink
    return cider ? { type: 'flow', flow: { type: 'leaf', actionId: 'gain', params: { cider, sourceActionId: 'water-fruit' } } } : OK
  },
}

export const waterCutAction: ActionDefinition = {
  ...base, id: 'water-cut', nameKey: 'actions.water-cut.name', descriptionKey: 'actions.water-cut.description', anytime: true,
  canBeExecutedByPlayer: (_state, player) => Object.keys(player.water?.trees ?? {}).length > 0,
  execute: ({ player }) => ask({ kind: 'cut', trees: { ...player.water!.trees } }, true),
  resolveChoice: ({ state, player }, choice, payload) => {
    if (choice === 'skip') return OK
    const tile = (payload as { tile?: unknown } | undefined)?.tile, key = isTile(tile) ? positionKey(tile) : '', wood = player.water?.trees[key]
    if (choice !== 'confirm' || !wood) return FAIL
    delete player.water!.trees[key]
    player.farmTerrain = (player.farmTerrain ?? []).filter(entry => positionKey(entry) !== key)
    waterLog(state, player, 'cut', { count: wood })
    return { type: 'flow', flow: { type: 'leaf', actionId: 'gain', params: { wood } satisfies Partial<Resource> } }
  },
}

export const waterActionDefinitions: ActionDefinition[] = [waterCanalAction, waterMillAction, waterFruitAction, waterCutAction]
