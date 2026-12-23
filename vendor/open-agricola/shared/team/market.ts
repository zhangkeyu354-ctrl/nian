// 本站新增：组队时的集市。队友之间换东西，动用到的每种货物付 1 个给公家，这种货物想搬几个搬几个。
import type { ActionDefinition, ActionExecutionResult, ActionFlow, ActionSpace, GameState, PlayerState, Resource } from '../contract/types'
import { partnerOf, teamMarketId } from './rules'

const GOODS = ['wood', 'clay', 'reed', 'stone', 'food', 'grain', 'vegetable', 'sheep', 'boar', 'cattle', 'horse', 'fuel'] as const
type Good = typeof GOODS[number]
type Goods = Partial<Record<Good, number>>
const none = (): Resource => ({ wood: 0, clay: 0, reed: 0, stone: 0, food: 0, grain: 0, vegetable: 0, sheep: 0, boar: 0, cattle: 0, begging: 0 })
const stock = (player: PlayerState): Goods => Object.fromEntries(GOODS.flatMap(g => (player.resources[g] ?? 0) > 0 ? [[g, player.resources[g]]] : []))

/** 哪种货物能搬：给出去要留 1 个付手续，拿过来的可以从拿到的里面付。 */
const anything = (state: GameState, player: PlayerState) => {
  const partner = partnerOf(state, player)
  return !!partner && GOODS.some(g => (player.resources[g] ?? 0) >= 2 || (partner.resources[g] ?? 0) >= 1 && (player.resources[g] ?? 0) + (partner.resources[g] ?? 0) >= 2)
}

const read = (raw: unknown, have: Goods): Goods | null => {
  const out: Goods = {}
  if (raw === undefined) return out
  if (!raw || typeof raw !== 'object') return null
  for (const [key, n] of Object.entries(raw)) {
    const good = GOODS.find(g => g === key)
    if (!good || typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > (have[good] ?? 0)) return null
    if (n) out[good] = n
  }
  return out
}

export const teamMarketAction: ActionDefinition = {
  id: teamMarketId,
  nameKey: 'actions.team-market.name',
  descriptionKey: 'actions.team-market.description',
  roundAvailable: 1,
  gainPerRound: {},
  players: [4],
  strictCanExecute: true,
  canBeExecutedByPlayer: anything,
  execute: ({ state, player }): ActionExecutionResult => {
    const partner = partnerOf(state, player)
    if (!partner) return { type: 'fail', errorKey: 'log.action', recoverable: true }
    return {
      type: 'request', promptKey: 'ui.teamMarket',
      request: { kind: 'choice', options: [{ value: 'confirm', labelKey: 'ui.interactionConfirm' }], requiresExplicitChoice: true, team: { playerId: partner.id, mine: stock(player), theirs: stock(partner) } },
    }
  },
  resolveChoice: ({ state, player }, choice, payload): ActionExecutionResult => {
    const partner = partnerOf(state, player), fail = { type: 'fail' as const, errorKey: 'log.action', recoverable: true }
    if (choice !== 'confirm' || !partner) return fail
    const wish = (payload ?? {}) as { give?: unknown; take?: unknown }, give = read(wish.give, stock(player)), take = read(wish.take, stock(partner))
    if (!give || !take) return fail
    const moved = [...new Set([...Object.keys(give), ...Object.keys(take)])] as Good[]
    if (!moved.length || moved.some(g => give[g] && take[g])) return fail
    if (moved.some(g => (player.resources[g] ?? 0) - (give[g] ?? 0) + (take[g] ?? 0) < 1)) return fail
    const children: ActionFlow[] = [{ type: 'leaf', actionId: 'pay', params: { cost: Object.fromEntries(moved.map(g => [g, 1])), sourceActionId: teamMarketId } }]
    if (Object.keys(take).length) children.unshift({ type: 'leaf', actionId: 'gain', params: { ...take, payerId: partner.id, sourceActionId: teamMarketId } })
    if (Object.keys(give).length) children.push({ type: 'leaf', actionId: 'gain', params: { ...give, payerId: player.id, recipientPlayerId: partner.id, sourceActionId: teamMarketId } })
    return { type: 'flow', flow: { type: 'seq', children } }
  },
}

export const createTeamActionSpaces = (): ActionSpace[] => [{ ...teamMarketAction, resources: none(), takenBy: [], blockedBy: [] }]
