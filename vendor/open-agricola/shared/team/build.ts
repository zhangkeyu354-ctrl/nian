// 本站新增：替队友犁田、建房、建畜栏、围栏。费用照官方附录：
// 房间每间 6 份材料加 3 芦苇，畜栏每个 3 木材，围栏每 3 段（不满 3 段也算）多付 1 木材，用队友的围栏。
import type {
  ActionExecutionContext, ActionExecutionResult, ActionMutationContext, ActionSpace, FarmTilePosition, GameState, ComplexCost, InteractionFarmSelection, PlayerState, Resource,
} from '../contract/types'
import { requireActionHookRegistry, type ActionHookRegistry } from '../actions/hooks'
import { PaymentSolver } from '../actions/payment'
import { buildInternalPayChild } from '../actions/helpers/pay-child'
import { collectLockedFarmTileKeys } from '../cards/card-effects'
import { collectFarmChoiceCostAdjustments } from '../cards/card-listeners'
import { playerBoard } from '../domain'
import { commitFarmOperation } from '../domain/farm-operations'
import { commitRoomConstruction } from '../domain/room-construction'
import { getStandingSpecialStableCount } from '../domain/stables'
import { getAvailableStableSupplyCount, getOwnOrdinaryFenceBuildLimit, getOwnOrdinaryFenceReserveCount } from '../domain/supply-tokens'
import { getNewlyEnclosedPastureTiles, getPastureTileKeys } from '../domain/farmyard-usage-core'
import { winterPlowFoodCost } from '../seasons/rules'
import { partnerOf } from './rules'

type Kind = 'plow' | 'room' | 'stable' | 'fence'
type Payload = { partner?: unknown; tile?: unknown; rooms?: unknown; stables?: unknown; edges?: unknown }
type Context = { state: GameState; player: PlayerState; space?: ActionSpace; sourceCard?: string; actionContext?: ActionExecutionContext['actionContext']; actionHooks?: ActionExecutionContext['actionHooks'] }

const costType = { plow: 'plow', room: 'construct', stable: 'stables', fence: 'fencing' } as const
const hookId = { plow: 'plow', room: 'construct', stable: 'stables', fence: 'fence' } as const
const failKey = { plow: 'log.action', room: 'log.buildRoomFail', stable: 'log.buildStableFail', fence: 'log.fencingFail' } as const
/** 牌上带特殊价钱、特殊地点的建造，只给自己用。 */
const PRIVATE = ['costOverride', 'exactCost', 'allowedTiles', 'zoneFilter', 'futureMeepleId', 'max', 'seasonalGrant', 'fencePolicy', 'costPolicy', 'sourcePolicy', 'segmentBounds', 'pastureBounds']

const isTile = (t: unknown): t is FarmTilePosition => !!t && typeof t === 'object' && typeof (t as FarmTilePosition).row === 'number' && typeof (t as FarmTilePosition).col === 'number'
const tilesOf = (list: unknown): FarmTilePosition[] => Array.isArray(list) ? list.filter(isTile).map(({ row, col }) => ({ row, col })) : []
const boardOf = (context: Context, player: PlayerState) => playerBoard(context.state, context.state.players.indexOf(player))
const surround = ({ row, col }: FarmTilePosition) => [`H-${row}-${col}`, `H-${row + 1}-${col}`, `V-${row}-${col}`, `V-${row}-${col + 1}`]
const fenceOptions = (partner: PlayerState) => ({
  skipPayment: true, allowPalisades: false,
  ordinaryFenceBuildLimit: getOwnOrdinaryFenceBuildLimit(partner), availableOrdinaryFenceTokens: getOwnOrdinaryFenceReserveCount(partner),
})

/** 价钱。两人打出的减费牌都算；别的效果（顺带多拿东西之类）不跟着走。 */
const costFor = (context: Context, partner: PlayerState, kind: Kind, count: number, edges: string[] = []): ComplexCost => {
  if (kind === 'plow') { const food = winterPlowFoodCost(context.state); return { fee: food ? { food } : {} } }
  const params = kind === 'fence' ? { newFenceEdges: edges, newPalisadeEdges: [] } : kind === 'stable' ? { stableCount: count, stableUnitCost: { wood: 3 } } : { roomCount: count }
  const { costs, trades } = context.actionHooks
    ? collectFarmChoiceCostAdjustments(requireActionHookRegistry(context.actionHooks), context.state, { ...context.player, houseType: partner.houseType }, hookId[kind], params, context.space, { sourceCard: context.sourceCard, actionContext: context.actionContext })
    : { costs: {}, trades: [] }
  const base: ComplexCost = kind === 'room' ? { unitFee: { [partner.houseType]: 6, reed: 3 }, nb: count, roomMaterial: partner.houseType, fee: costs }
    : kind === 'stable' ? { unitFee: { wood: 3 }, nb: count, fee: costs } : { fee: { wood: Math.max(0, count + Math.ceil(count / 3) + (costs.wood ?? 0)) } }
  return trades.length ? { ...base, trades } : base
}
const solve = (context: Context, kind: Kind, cost: ComplexCost) => PaymentSolver.computeOptions(context.state, context.state.players.findIndex(p => p.id === context.player.id), cost, { actionId: hookId[kind], costType: costType[kind] })
const canPay = (context: Context, kind: Kind, cost: ComplexCost) => PaymentSolver.canAffordTypedFlatCost(context.player, cost, costType[kind], context.state)
/** 给玩家看的价钱：最省的那种付法。 */
const priceOf = (context: Context, kind: Kind, cost: ComplexCost): Partial<Resource> => {
  const total = (r: Partial<Resource>) => Object.values(r).reduce((n, x) => n + (x ?? 0), 0)
  const paid = solve(context, kind, cost).map(s => s.resourcesPaid as Partial<Resource>).sort((a, b) => total(a) - total(b))[0] ?? {}
  return Object.fromEntries(Object.entries(paid).filter(([, n]) => (n ?? 0) > 0))
}

/** 队友农场上能替他弄的地方；弄不了就没有。 */
export const partnerFarm = (context: Context, kind: Kind): { playerId: string; farm: InteractionFarmSelection; prices: Partial<Resource>[] } | undefined => {
  const partner = partnerOf(context.state, context.player)
  if (!partner || PRIVATE.some(key => (context.actionContext as Record<string, unknown> | undefined)?.[key] !== undefined)) return undefined
  const board = boardOf(context, partner)
  if (kind === 'plow') {
    const farm = board.farmInteraction.selectableTiles('plow', {})
    const price = costFor(context, partner, kind, 1)
    return farm.farmType === 'plow' && farm.selectableTiles.length && canPay(context, kind, price) ? { playerId: partner.id, farm, prices: [priceOf(context, kind, price)] } : undefined
  }
  if (kind === 'fence') {
    const farm = board.farmInteraction.selectableTiles('fence', {})
    if (farm.farmType !== 'fence') return undefined
    const built = new Set(partner.fenceSegments.map(s => s.edge)), free = new Set(farm.selectableEdges)
    const possible = [0, 1, 2].flatMap(row => [0, 1, 2, 3, 4].map(col => ({ row, col }))).some(tile => {
      const edges = surround(tile).filter(edge => !built.has(edge))
      return edges.length > 0 && edges.every(edge => free.has(edge)) && canPay(context, kind, costFor(context, partner, kind, edges.length, edges))
        && board.farmyard.canBuildFence({ edges, options: fenceOptions(partner), lockedKeys: collectLockedFarmTileKeys(partner) }).ok
    })
    return possible ? { playerId: partner.id, farm, prices: [] } : undefined
  }
  const reserve = kind === 'room' ? 15 : getAvailableStableSupplyCount(context.state, partner)
  const farm = board.farmInteraction.selectableTiles(kind, { max: reserve })
  if (farm.farmType !== 'room' && farm.farmType !== 'stable') return undefined
  const prices: Partial<Resource>[] = []
  while (prices.length < Math.min(reserve, farm.selectableTiles.length)) {
    const price = costFor(context, partner, kind, prices.length + 1)
    if (!canPay(context, kind, price)) break
    prices.push(priceOf(context, kind, price))
  }
  return prices.length ? { playerId: partner.id, farm: { ...farm, maxSelections: prices.length }, prices } : undefined
}

/** 选地方的请求里顺带给出队友农场。自己这边弄不了时，只剩队友那边。 */
export const withPartner = (context: ActionExecutionContext, kind: Kind, own: ActionExecutionResult): ActionExecutionResult => {
  const partner = partnerFarm(context, kind)
  if (!partner || own.type !== 'request' || own.request.kind !== 'farm-select') return own
  return { ...own, request: { ...own.request, partner } }
}

/** 选的是队友农场时在这里办完；选自己的返回空，照原来的规则走。 */
export const buildForPartner = (ctx: ActionMutationContext, kind: Kind, payload: unknown): ActionExecutionResult | undefined => {
  const wish = payload as Payload | undefined
  if (wish?.partner !== true) return undefined
  const fail = (errorKey: string = failKey[kind]): ActionExecutionResult => ({ type: 'fail', errorKey, recoverable: true })
  const partner = partnerOf(ctx.state, ctx.player)
  if (!partner || !partnerFarm(ctx, kind)) return fail()
  const board = boardOf(ctx, partner), locked = collectLockedFarmTileKeys(partner)
  const done = (farmOperation: ReturnType<typeof commitFarmOperation>, cost: ComplexCost, extraData: Record<string, unknown>): ActionExecutionResult => ({
    type: 'ok', farmOperations: [farmOperation], extraData, resourcesPaid: priceOf(ctx, kind, cost),
    ...(Object.keys(cost.fee ?? {}).length || cost.unitFee ? { internalChildren: { beforeHostListeners: [buildInternalPayChild({ cost, costType: costType[kind], optionPrefix: `pay:${kind}`, sourceActionId: ctx.space.id })] } } : {}),
  })
  if (kind === 'plow') {
    const tile = wish.tile, cost = costFor(ctx, partner, kind, 1)
    if (!isTile(tile)) return fail('NO_SELECTION')
    const ok = board.farmyard.canPlow(tile, locked)
    if (!ok.ok) return fail(ok.error?.code)
    if (!canPay(ctx, kind, cost)) return fail()
    const op = commitFarmOperation(partner, { kind: 'plow', position: tile, preparedPlayer: JSON.parse(JSON.stringify(ok.player)) as PlayerState }, ctx.eventSink)
    ctx.eventSink?.emit<'farm.fieldPlowed'>({ type: 'farm.fieldPlowed', sourceActionId: ctx.space.id, newlyUsedTiles: op.newlyUsedTiles, fields: [{ playerId: partner.id, row: tile.row, col: tile.col }] })
    return done(op, cost, {})
  }
  if (kind === 'room') {
    const rooms = tilesOf(wish.rooms), cost = costFor(ctx, partner, kind, rooms.length)
    if (!rooms.length) return fail('NO_SELECTION')
    const ok = board.farmyard.canBuildRoom(rooms, locked)
    if (!ok.ok) return fail(ok.code ?? undefined)
    if (!canPay(ctx, kind, cost)) return fail()
    const op = commitRoomConstruction(ctx.state, partner, rooms, undefined, ctx.eventSink)
    ctx.eventSink?.emit<'farm.roomBuilt'>({ type: 'farm.roomBuilt', actorPlayerId: ctx.player.id, targetPlayerId: partner.id, newlyUsedTiles: op.newlyUsedTiles, rooms: rooms.map(tile => ({ playerId: partner.id, ...tile, type: partner.houseType })) })
    return done(op, cost, {})
  }
  if (kind === 'stable') {
    const stables = tilesOf(wish.stables), cost = costFor(ctx, partner, kind, stables.length)
    if (!stables.length) return fail('NO_SELECTION')
    if (stables.length > getAvailableStableSupplyCount(ctx.state, partner)) return fail()
    const ok = board.farmyard.canBuildStable(stables, locked)
    if (!ok.ok) return fail(ok.code ?? undefined)
    if (!canPay(ctx, kind, cost)) return fail()
    const op = commitFarmOperation(partner, { kind: 'stables', positions: stables, standingSpecialStableCount: getStandingSpecialStableCount(partner), specialStables: [] }, ctx.eventSink)
    ctx.eventSink?.emit<'farm.stableBuilt'>({ type: 'farm.stableBuilt', actorPlayerId: ctx.player.id, targetPlayerId: partner.id, newlyUsedTiles: op.newlyUsedTiles, sourceActionId: ctx.space.id, stables: stables.map(tile => ({ playerId: partner.id, ...tile, kind: 'normal' as const })) })
    return done(op, cost, {})
  }
  const built = new Set(partner.fenceSegments.map(s => s.edge))
  const edges = [...new Set(Array.isArray(wish.edges) ? wish.edges.filter((e): e is string => typeof e === 'string') : [])], fresh = edges.filter(e => !built.has(e))
  if (!fresh.length) return fail('NO_SELECTION')
  const ok = board.farmyard.canBuildFence({ edges, options: fenceOptions(partner), lockedKeys: locked })
  if (!ok.ok) return fail(ok.error?.code)
  const cost = costFor(ctx, partner, kind, ok.newFenceEdges.length, ok.newFenceEdges)
  if (!canPay(ctx, kind, cost)) return fail('NOT_ENOUGH_WOOD')
  const before = getPastureTileKeys(partner), next = JSON.parse(JSON.stringify(ok.player)) as PlayerState
  const op = commitFarmOperation(partner, { kind: 'fence', positions: ok.newPastures.flatMap(p => p.tiles ?? []), preparedPlayer: next }, ctx.eventSink)
  ctx.eventSink?.emit<'farm.fenceBuilt'>({
    type: 'farm.fenceBuilt', actorPlayerId: ctx.player.id, targetPlayerId: partner.id, newlyUsedTiles: op.newlyUsedTiles,
    newlyEnclosedPastureTiles: getNewlyEnclosedPastureTiles(partner, before), fences: partner.fenceSegments.filter(s => ok.newFenceEdges.includes(s.edge)),
    newFenceEdges: ok.newFenceEdges, newPastures: ok.newPastures,
  })
  return done(op, cost, {})
}

/** 替队友围栏的报价。 */
export const quotePartnerFence = (context: Context, requestKey: string, edges: string[]) => {
  const partner = partnerOf(context.state, context.player), built = new Set(partner?.fenceSegments.map(s => s.edge)), fresh = [...new Set(edges)].filter(e => !built.has(e))
  if (!partner || !fresh.length) return { requestKey, woodCost: 0, affordable: true, valid: false, error: 'NO_SELECTION' }
  const ok = boardOf(context, partner).farmyard.canBuildFence({ edges, options: fenceOptions(partner), lockedKeys: collectLockedFarmTileKeys(partner) })
  const cost = costFor(context, partner, 'fence', fresh.length, fresh), affordable = canPay(context, 'fence', cost)
  return { requestKey, woodCost: affordable ? priceOf(context, 'fence', cost).wood ?? 0 : cost.fee?.wood ?? 0, affordable, valid: ok.ok && affordable, error: !ok.ok ? ok.error?.code ?? 'log.fencingFail' : affordable ? null : 'NOT_ENOUGH_WOOD' }
}
