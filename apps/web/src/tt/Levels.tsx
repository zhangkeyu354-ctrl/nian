import { CHAPTERS, CLOCKS } from "../../../../packages/take-time/src/engine.ts";
import { doneCount, unlocked, type Book } from "../../../../packages/take-time/src/protocol.ts";
import { Pic } from "./bits.tsx";
import { cue } from "./sfx.ts";
import { chapterName } from "./words.ts";

/** 选关：一章一行，过了的盖上金日，没解锁的合着 */
export function Levels({ book, free, now, off, pick }: { book: Book; free: boolean; now: string; off?: boolean; pick: (id: string) => void }) {
  return <div className="tt-levels"><p className="tt-tip">解开了 {doneCount(book)} 面，一共 44 面。{free ? "现在是自由选关。" : "打过一面，不管过没过，下一面就能打。"}</p>{CHAPTERS.map(c => <section key={c.id}><header><span className="tt-thumb"><Pic n={"art-" + c.id}/></span><div><h3>{chapterName(c.id)}　{c.name}</h3><p>{c.text}</p></div></header>
    <div className="tt-four">{CLOCKS.filter(x => x.ch === c.id).map(x => { const open = unlocked(book, free, x.id), won = book.done[x.id], tried = book.tried[x.id]; return <button type="button" key={x.id} data-testid={"tt-level-" + x.id} data-won={!!won || undefined} aria-pressed={now === x.id} disabled={off || !open} onClick={() => { cue("pick"); pick(x.id); }}><b>{x.id.replace("M", "幻")}</b><small>{!open ? "未解锁" : won ? `${won.n} 人解开` : tried ? `试过 ${tried} 次` : "没打过"}</small></button>; })}</div></section>)}</div>;
}
