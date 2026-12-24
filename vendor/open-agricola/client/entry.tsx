// 界面文字的出口：选项说明、流水和卡文。选项部分摘自 components/interaction/InteractionBar.tsx。
import type { ReactNode } from 'react'
import { t, registerLanguagePack, type Locale } from '../shared/i18n'
import type { ActionChoiceOption, GameState, PaymentResourceMap, PlayerState, Resource } from '../shared/contract/types'
import { renderDescriptionPreview, renderEffectPreview, renderResourceAwareText, hasPositiveResources } from './components/interaction/ActionDescription'
import { ResourceLine } from './components/common/ResourceLine'
import { ResourceText } from './components/common/ResourceText'
import { getCardDisplayName, translateCardText } from './components/common/cardText'
import { getGuestDispatchLabel } from './components/common/guestText'
import { getParentFatherOptionText } from './components/common/parentCardText'
import { prepareLogEntry } from './components/board/log-rendering'
import { moorSpecialActionEffectParams } from '../shared/projections/moor-special-actions'
import type { MoorSpecialActionId } from '../shared/moor/types'
import { setCardMeta, type CardMeta } from './services/card-meta'

type ResourceExchangeLabelParams = {
  resourcesPaid?: PaymentResourceMap
  resourcesGained?: Partial<Resource>
  bonusVp?: number
}

const isResourceExchangeLabelParams = (
  value: unknown,
): value is ResourceExchangeLabelParams =>
  !!value && typeof value === 'object'

const getEffectPreviewSubtitle = (
  locale: Locale,
  option: ActionChoiceOption,
): ReactNode => {
  switch (option.effectPreview?.kind) {
    case 'payment':
      return translateCardText(locale, 'actions.pay.name')
    case 'resourceExchange':
      return translateCardText(locale, 'ui.interactionResourceExchange')
    default:
      return null
  }
}

const renderOptionLabel = (
  locale: Locale,
  option: ActionChoiceOption,
  sourceCard?: string,
): ReactNode => {
  const parentLabel = getParentFatherOptionText(locale, option)
  if (parentLabel) return renderResourceAwareText(parentLabel)
  if (
    option.labelKey === 'prompt.selectPaymentOption' &&
    option.labelParams &&
    typeof option.labelParams === 'object' &&
    'resourcesPaid' in option.labelParams
  ) {
    return renderEffectPreview(locale, {
      kind: 'payment',
      resourcesPaid: option.labelParams.resourcesPaid as PaymentResourceMap,
      cardUsed: option.labelParams.cardUsed as string | undefined,
      sourceCards: Array.isArray(option.labelParams.sourceCards) ? option.labelParams.sourceCards as string[] : undefined,
    }, sourceCard)
  }
  if (
    option.labelKey === 'ui.interactionResourceExchange' &&
    isResourceExchangeLabelParams(option.labelParams)
  ) {
    return (
      <span className="interaction-resource-exchange">
        {hasPositiveResources(option.labelParams.resourcesPaid) ? (
          <ResourceLine
            locale={locale}
            mode="payment"
            resources={option.labelParams.resourcesPaid ?? {}}
            hideZero
          />
        ) : (
          <span>{t(locale, 'ui.interactionPaymentFree')}</span>
        )}
        <span className="interaction-resource-exchange-arrow" aria-hidden="true">
          <span className="res-icon res-icon-arrow" />
        </span>
        <ResourceLine
          locale={locale}
          resources={option.labelParams.resourcesGained ?? {}}
          bonusVp={option.labelParams.bonusVp ?? 0}
          hideZero
        />
      </span>
    )
  }
  if (
    option.labelKey === 'ui.interactionActionOrReplace' &&
    option.labelParams &&
    typeof option.labelParams.actionNameKey === 'string'
  ) {
    return t(locale, option.labelKey, {
      action: t(locale, option.labelParams.actionNameKey),
    })
  }
  if (
    option.labelKey === 'ui.interactionUseCard' &&
    option.labelParams &&
    typeof option.labelParams.cardNameKey === 'string'
  ) {
    return t(locale, option.labelKey, {
      card: translateCardText(locale, option.labelParams.cardNameKey),
    })
  }
  // 「从 {spaceName} 获得 {resource}」：引擎给的是内部名字，先翻成中文
  if (
    option.labelKey === 'ui.interactionTakeFromSpace' &&
    option.labelParams &&
    typeof option.labelParams.resource === 'string' &&
    typeof option.labelParams.spaceName === 'string'
  ) {
    return t(locale, option.labelKey, {
      spaceName: t(locale, option.labelParams.spaceName),
      resource: t(locale, `resources.${option.labelParams.resource}`),
    })
  }
  const label = translateCardText(
    locale,
    option.labelKey,
    option.labelParams as Record<string, string | number> | undefined,
  )
  return renderResourceAwareText(label)
}

const renderOptionContent = (
  locale: Locale,
  option: ActionChoiceOption,
  sourceCard?: string,
): ReactNode => {
  const guest = getGuestDispatchLabel(locale, option)
  if (guest) return guest
  const description = option.descriptionPreview ?? (option.effectPreview?.kind === 'rule' ? option.effectPreview.description : undefined)
  const identityInDescription = description && description.kind !== 'conditional' && description.labelKey === option.labelKey
    && (description.kind !== 'action' || description.showLabel !== false)
  const identity = option.labelRole === 'identity' && !identityInDescription ? renderOptionLabel(locale, option, sourceCard) : null
  if (option.descriptionPreview) {
    return (
      <span className="interaction-option-stack">
        {identity ? <span className="interaction-option-title">{identity}</span> : null}
        <span className="interaction-option-main">
          {renderDescriptionPreview(locale, option.descriptionPreview, getParentFatherOptionText(locale, option))}
        </span>
      </span>
    )
  }
  if (!option.effectPreview) {
    return <span>{renderOptionLabel(locale, option, sourceCard)}{option.targetCard ? <span className="interaction-option-subtitle" data-target-card={option.targetCard.cardId}>
      {t(locale, 'ui.choiceActionCard')}: {option.targetCard.actionNameKeys.map((key) => t(locale, key)).join(' / ')}
    </span> : null}</span>
  }
  const subtitle = identity ? null : getEffectPreviewSubtitle(locale, option)
  return (
    <span className="interaction-option-stack">
      {identity ? <span className="interaction-option-title">{identity}</span> : null}
      <span className="interaction-option-main">
        {renderEffectPreview(locale, option.effectPreview, sourceCard)}
      </span>
      {subtitle ? (
        <span className="interaction-option-subtitle">{subtitle}</span>
      ) : null}
    </span>
  )
}


const zh = 'zh'
export function registerText(messages: Record<string, string>, cards: Record<string, CardMeta>) {
  registerLanguagePack({ version: 1, locale: zh, messages }, 'core'); setCardMeta(cards)
}
export const say = (key: string, params?: Record<string, string | number>) => translateCardText(zh, key, params)
export const cardName = (id: string) => getCardDisplayName(zh, id)
export const Rich = ({ text }: { text: string }) => <ResourceText text={text} />
export const Goods = ({ of, pay, vp }: { of: PaymentResourceMap; pay?: boolean; vp?: number }) => <ResourceLine locale={zh} resources={of} mode={pay ? 'payment' : 'inventory'} bonusVp={vp} />
export const optionContent = (option: ActionChoiceOption, sourceCard?: string) => renderOptionContent(zh, option, sourceCard)
export const effect = (preview: NonNullable<ActionChoiceOption['descriptionPreview']>) => renderDescriptionPreview(zh, preview)
export const logParts = (entry: GameState['log'][number], names: Record<string, string>, colors: Record<string, PlayerState['color']>) => prepareLogEntry(entry, zh, names, colors).parts
export const moorEffect = (id: MoorSpecialActionId, players: number) => t(zh, `moor.specialActions.effects.${id}`, moorSpecialActionEffectParams(id, players) as Record<string, number>)
