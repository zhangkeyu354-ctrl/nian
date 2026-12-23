// 本站新增：不发手牌时改过的格子、副业板、灌溉的新格子，还有磨坊盖上去以后的格子。
import type { ActionDefinition, ActionFlow, ActionSpace, GameState, PlayerState, Resource } from '../contract/types'
import { deriveCanBeExecutedByFlow, initializeFlowDerivedCanBeExecutedByPlayer } from '../actions/flow'
import { getActionDefinition } from '../actions/action-definition-lookup'
import { emptyResources } from '../contract/state-constants'
import { millOf, type MillId } from './mills'

const leaf = (actionId: string, params?: Record<string, unknown>, more: Partial<Extract<ActionFlow, { type: 'leaf' }>> = {}): ActionFlow => ({ type: 'leaf', actionId, ...(params ? { params } : {}), ...more })
const seq = (...children: ActionFlow[]): ActionFlow => ({ type: 'seq', children })
const pick = (...children: ActionFlow[]): ActionFlow => ({ type: 'xor', promptKey: 'ui.interactionFlowSelect', requiresExplicitChoice: true, children })
const collect = leaf('collect')
const canal = (max: number, min: number, free: boolean) => leaf('water-canal', { max, min, free })

const define = (id: string, flow: ActionFlow, gainPerRound: Partial<Resource> = {}): ActionDefinition => initializeFlowDerivedCanBeExecutedByPlayer({
  id, nameKey: `actions.${id}.name`, descriptionKey: `actions.${id}.description`, roundAvailable: 1, gainPerRound,
  canBeExecutedByPlayer: deriveCanBeExecutedByFlow(), execute: () => ({ type: 'ok' }), flow, strictCanExecute: true,
}, id => getActionDefinition(id))

let made: { family: Map<string, ActionDefinition>; extra: ActionDefinition[]; mills: Map<MillId, ActionDefinition> } | undefined
const tables = () => made ??= {
  // 官方附录：不发手牌时，会面处改成每轮累积 1 食物
  family: new Map([['meeting-place', define('meeting-place', seq(leaf('set-first-player'), collect), { food: 1 })]]),
  extra: [
    define('side-job', { type: 'or', promptKey: 'ui.interactionFlowSelect', children: [
      leaf('stables', undefined, { choiceLabelKey: 'actions.side-job-6.option-stable', actionContext: { max: 1, exactCost: { wood: 1, max: 1 } } }),
      leaf('bake-bread', undefined, { choiceLabelKey: 'actions.side-job-6.option-bake' }),
    ] }),
    define('water-irrigation', seq(canal(3, 1, false), leaf('gain', { clay: 1 }))),
    define('water-seeds', pick(leaf('gain', { fruit: 1 }), leaf('gain', { cider: 1 }))),
    define('water-fruit', seq(leaf('water-orchard'))),
    define('water-trench', seq(leaf('gain', { food: 2 }), canal(1, 0, true))),
  ],
  mills: new Map<MillId, ActionDefinition>([
    ['Major_Mill_Brine', define('fishing', seq(collect, canal(1, 0, true)), { food: 1 })],
    ['Major_Mill_Grain', define('grain-seeds', seq(leaf('gain', { grain: 1 }), leaf('sow', undefined, { optional: true, actionContext: { cropType: 'grain' } })))],
    ['Major_Mill_Common', define('day-laborer', seq(collect), { food: 2 })],
    ['Major_Mill_Pug', define('clay-pit', seq(collect), { clay: 2 })],
    ['Major_Mill_Wood', define('forest', seq(collect, leaf('gain', { boar: 1 })), { wood: 3 })],
    ['Major_Mill_Fiber', define('reed-bank', seq(collect), { wood: 1, reed: 1 })],
    ['Major_Mill_Furrow', define('farmland', pick(leaf('plow'), seq(leaf('pay', { cost: { food: 2 }, sourceActionId: 'farmland' }), leaf('plow'), leaf('plow'))))],
    ['Major_Mill_Orchard', define('water-fruit', seq(leaf('water-orchard')))],
    ['Major_Mill_Cider', define('water-seeds', seq(leaf('gain', { fruit: 1, cider: 1 })))],
    ['Major_Mill_Drainage', define('water-irrigation', seq(canal(4, 1, false), pick(leaf('gain', { clay: 1 }), leaf('gain', { stone: 1 }), leaf('gain', { reed: 1 }))))],
  ]),
}

type Rules = Pick<GameState, 'withoutHands' | 'water'>
/** 这一局里这个格子换成了什么样；没换就没有。 */
export const dressedDefinition = (state: Rules | undefined, id: string): ActionDefinition | undefined => {
  if (!state?.withoutHands) return undefined
  const built = state.water?.mills.find(mill => mill.owner && millOf(mill.id)!.space === id)
  return built ? tables().mills.get(built.id) : tables().family.get(id) ?? tables().extra.find(space => space.id === id)
}
/** 不发手牌多出来的格子。副业板是 2–4 人的；灌溉时 5 人也要放，6 人本来就有。 */
export const createExtraSpaces = (state: Rules & { players: readonly PlayerState[] }): ActionSpace[] => {
  if (!state.withoutHands) return []
  const n = state.players.length, ids = [...(n >= 2 && n <= (state.water ? 5 : 4) ? ['side-job'] : []), ...(state.water ? ['water-irrigation', 'water-seeds', 'water-fruit', ...(n >= 5 ? ['water-trench'] : [])] : [])]
  return ids.map(id => ({ ...tables().extra.find(space => space.id === id)!, resources: { ...emptyResources }, takenBy: [], blockedBy: [] }))
}
/** 按当前局面给格子换上新规则。读档、撤销、建磨坊以后都要跑一次。 */
export const dressSpaces = (state: GameState): GameState => {
  if (!state.withoutHands) return state
  for (const space of state.actionSpaces) {
    const definition = dressedDefinition(state, space.id)
    if (!definition) continue
    // 1 人局的森林每轮只长 2 木材
    const gain = space.id === 'forest' && state.players.length === 1 ? { wood: 2 } : definition.gainPerRound
    Object.assign(space, { flow: definition.flow, gainPerRound: { ...gain }, canBeExecutedByPlayer: definition.canBeExecutedByPlayer, execute: definition.execute, strictCanExecute: definition.strictCanExecute })
    delete space.originalActionCondition
  }
  return state
}
