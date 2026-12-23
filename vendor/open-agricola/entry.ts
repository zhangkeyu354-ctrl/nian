// 「再来一局」网站使用的入口：只导出服务器需要的部分。规则源码在 shared/，来自 Open Agricola（Apache-2.0）。
import { ALL_CARD_IMPLS } from './shared/cards/register-all'

export const REGISTERED_CARDS = Object.keys(ALL_CARD_IMPLS).length
export { GameCore } from './shared/session/session-core'
export { serializeSessionSnapshot, rehydrateState } from './shared/session/serialization'
export { buildSyncPayload } from './shared/session/sync-payload'
export { createInitialState } from './shared/session/state-bootstrap'
export { draftSeatProgress } from './shared/projections/draft-progress'
