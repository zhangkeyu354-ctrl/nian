import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Card, KIND } from "./parts.tsx";
import { CardSheet } from "./Table.tsx";
import { allCards, cardName, loadWords, maybe, wordsReady } from "./words.ts";

const DECK: Record<string, string> = { M: "沼泽", CWM: "旧版 世锦赛", CFL: "旧版 法兰德斯", CE: "旧版 E", CG: "旧版 G", CI: "旧版 I", CNL: "旧版 荷兰", CPI: "旧版 Pi", CWA: "旧版 WA", CZ: "旧版 捷克" };
const KINDS = ["occupation", "minor", "major"] as const, STEP = 60;
/** 全部卡牌：按种类和牌组翻，也能搜名字和效果。 */
export function CardBook() {
  const [ok, setOk] = useState(wordsReady()), [kind, setKind] = useState<typeof KINDS[number]>("occupation"), [deck, setDeck] = useState(""), [word, setWord] = useState(""), find = useDeferredValue(word.trim()), [open, setOpen] = useState<string | null>(null), [n, setN] = useState(STEP);
  useEffect(() => { if (!ok) void loadWords().then(() => setOk(true), () => {}); }, []); useEffect(() => setN(STEP), [kind, deck, find]);
  const all = useMemo(() => ok ? allCards().filter(c => (c.type === "playerAction" ? c.playerActionCardType ?? "minor" : c.type) === kind).sort((a, b) => a.deck.localeCompare(b.deck) || a.number - b.number) : [], [ok, kind]), decks = useMemo(() => [...new Set(all.map(c => c.deck))], [all]);
  const list = useMemo(() => all.filter(c => (!deck || c.deck === deck) && (!find || (cardName(c.id) + maybe(`cardFaces.${c.id}.description`)).includes(find))), [all, deck, find]);
  if (!ok) return <p className="ag-loading" role="status">正在读卡牌…</p>;
  return <div className="ag-book"><div className="ag-seg" role="group" aria-label="种类">{KINDS.map(k => <button type="button" key={k} aria-pressed={kind === k} onClick={() => { setKind(k); setDeck(""); }}>{KIND[k]}</button>)}</div>
    <div className="ag-book-find"><input value={word} placeholder="搜名字或效果" aria-label="搜名字或效果" onChange={e => setWord(e.target.value)}/>{decks.length > 1 && <select value={deck} aria-label="牌组" onChange={e => setDeck(e.target.value)}><option value="">全部牌组</option>{decks.map(d => <option key={d} value={d}>{DECK[d] ?? d + " 组"}</option>)}</select>}</div>
    <p className="ag-tip">{list.length} 张</p><div className="ag-cards">{list.slice(0, n).map(c => <Card key={c.id} id={c.id} onClick={() => setOpen(c.id)}/>)}</div>{list.length > n && <button type="button" className="ag-btn" onClick={() => setN(n + STEP)}>再看 {Math.min(STEP, list.length - n)} 张</button>}
    {open && <CardSheet id={open} close={() => setOpen(null)}/>}</div>;
}
