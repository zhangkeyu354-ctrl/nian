/** 红笔划掉的牌，只存在自己手机上：按房间和这一局的发牌时间分开，刷新还在，新一局清空。 */
import { useEffect, useState } from "react";
export function preference(key: string, value?: string) {
  try { if (value !== undefined) localStorage.setItem(`crime-scene:${key}`, value); return localStorage.getItem(`crime-scene:${key}`); } catch { return null; }
}
export const noteId = (seat: number, kind: string, card: string) => JSON.stringify([seat, kind, card]);
export function useEvidenceNotes(room: string, deal: number | undefined) {
  const key = `crime-scene:notes:${room}`;
  const [cards, setCards] = useState<string[]>([]);
  useEffect(() => {
    let old: string[] = [];
    try { const saved = JSON.parse(sessionStorage.getItem(key) ?? "null"); if (saved?.deal === deal && Array.isArray(saved.cards)) old = saved.cards; } catch { /* 记不住也能用 */ }
    setCards(old);
  }, [key, deal]);
  const save = (next: string[]) => { setCards(next); try { sessionStorage.setItem(key, JSON.stringify({ deal, cards: next })); } catch { /* 同上 */ } };
  return { cards, toggle: (id: string) => save(cards.includes(id) ? cards.filter((c) => c !== id) : [...cards, id]), reset: () => save([]) };
}
