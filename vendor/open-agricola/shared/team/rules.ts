// 本站新增：两人一队（官方附录 Team Play，Daniel Winterhalter 的变体）。对坐的两人是一队。
import type { GameState, PlayerState } from '../contract/types'

export const teamMarketId = 'team-market'

/** 队友；没开组队时没有。 */
export const partnerOf = (state: GameState, player: PlayerState): PlayerState | undefined => {
  if (!state.enableTeamPlay || state.players.length !== 4) return undefined
  const index = state.players.findIndex(p => p.id === player.id)
  return index < 0 ? undefined : state.players[(index + 2) % 4]
}
