// 本站改写：原文件从网址读取整份卡牌清单，这里改成由页面把清单交进来。
import type { CardExchange } from '../../shared/contract/cards'
export type CardMeta = {
  authored?: true; id: string; name: string; deck: string; number: number
  type?: 'occupation' | 'minor' | 'major' | 'playerAction'; playerActionCardType?: 'minor' | 'occupation'
  category?: string; desc?: string[]; rules?: string[]; cost?: Record<string, number>; altCosts?: Record<string, number>[]
  exchanges?: CardExchange[]; players?: string; prerequisite?: unknown; vp?: number; isCookery?: boolean; isBaking?: boolean
  passing?: boolean; returnCards?: string[]; removesPaidCard?: boolean; alsoCountsAs?: string[]; enablesPalisades?: boolean
  locales?: Record<string, { name: string; desc: string[]; rules?: string[]; prerequisite?: string }>
}
let cards: Record<string, CardMeta> = {}
export const setCardMeta = (next: Record<string, CardMeta>) => { cards = next }
export const getCardMeta = (id: string): CardMeta | undefined => cards[id]
