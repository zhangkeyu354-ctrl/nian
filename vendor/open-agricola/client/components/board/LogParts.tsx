// 本站改写：原文件带悬停卡面，这里只留可点的牌名，由页面打开大图。
import type { Locale } from '../../../shared/i18n'
import type { CardRef } from './card-reference'
export function LogPlayerName({ name, color }: { name: string; color?: string }) {
  return color ? <b className="ag-who" data-color={color}>{name}</b> : name
}
export const LogCardLink = ({ cardRef, children }: { locale: Locale; cardRef: CardRef; children: string }) =>
  <button type="button" className="ag-ref" data-card={cardRef.id}>{children}</button>
