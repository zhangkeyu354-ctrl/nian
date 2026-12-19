import React, { useLayoutEffect, useRef, useState } from "react";
import { GAMES } from "./GameHall.tsx";
import { canSeatHumans, humanFit, matchPartyTitle, seatRange, supportsSeatFilter, type PartyPickerGame, type PartySeatFilter } from "./party-picker-model.ts";
import "./party-picker.css";

const catalog = new Map(GAMES.map(g => [g.id === "crime-scene" ? "cs" : g.id, g]));
const steps: readonly PartySeatFilter[] = ["all", "here", 2, 3, 4, "many"];
const label = (n: PartySeatFilter, here: number) => n === "all" ? "全部" : n === "here" ? `本桌 ${here} 人` : n === "many" ? "5 人+" : `${n} 人`;
const eagerCount = () => typeof window === "undefined" ? 6 : window.innerWidth >= 1600 ? 24 : window.innerWidth >= 1280 ? 15 : window.innerWidth >= 960 ? 12 : 6;

export interface PickerMemory { query: string; filter: PartySeatFilter; scroll: number }
interface Props {
  memory: PickerMemory;
  games: PartyPickerGame[];
  onlineCount: number;
  host: boolean;
  selected: string | null;
  looking: string | null;
  onSelect: (g: PartyPickerGame) => void;
  cover: (id: string, eager: boolean) => React.ReactNode;
}

export function PartyPicker({ memory, games, onlineCount, host, selected, looking, onSelect, cover }: Props) {
  const [query, updateQuery] = useState(memory.query);
  const [filter, updateFilter] = useState<PartySeatFilter>(memory.filter);
  const setQuery = (value: string) => { memory.query = value; updateQuery(value); };
  const setFilter = (value: PartySeatFilter) => { memory.filter = value; updateFilter(value); };
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const root = panel.current;
    if (!root) return;
    const scrollParent = (node: HTMLElement | null): HTMLElement | null => {
      for (let p = node?.parentElement; p && p !== document.body; p = p.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
      }
      return null;
    };
    const scroller = scrollParent(root);
    const viewport = scroller ?? window;
    if (memory.scroll) viewport.scrollTo({top: memory.scroll, behavior: "instant"});
    const remember = () => {
      if (root.isConnected && !root.closest(".party-shell.in-game")) memory.scroll = scroller ? scroller.scrollTop : window.scrollY;
    };
    viewport.addEventListener("scroll", remember, {passive:true});
    return () => viewport.removeEventListener("scroll", remember);
  }, [memory]);
  const input = useRef<HTMLInputElement>(null);
  const gameName = (id: string) => catalog.get(id) ?? { title: id };
  const fits = games.filter(g => supportsSeatFilter(g, filter, onlineCount) && matchPartyTitle(g, gameName(g.game), query));
  // "All" stays in the original order of suitability; specific headcounts must not
  // float bot/observer-only games to the top or silently enable an expansion.
  if (filter === "all") fits.sort((a,b) => humanFit(a,onlineCount).rank-humanFit(b,onlineCount).rank);
  const reset = () => { setQuery(""); setFilter("all"); };
  return <section ref={panel} className="party-picker" aria-label="房间选游戏">
    <header className="party-section-title"><h2>选一款游戏</h2><span aria-live="polite">{fits.length} 款</span></header>
    <div className="party-picker-tools">
      <label className="party-picker-search">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        <input type="search" ref={input} aria-label="搜索游戏" placeholder="搜中文名、英文名或简称" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      {query.length > 0 && <button className="party-picker-clear" type="button" onClick={() => { setQuery(""); input.current?.focus(); }}>清除搜索</button>}
    </div>
    <div className="party-picker-steps" role="group" aria-label="按真人席位筛选">
      {steps.map(n => <button key={n} type="button" aria-pressed={filter === n}
        aria-label={n === "here" ? `按当前人数筛选（本桌 ${onlineCount} 人）` : undefined}
        onClick={() => setFilter(n)}>{label(n, onlineCount)}</button>)}
    </div>
    <p className="party-picker-note">{filter === "many" ? "至少有一种 5 人及以上的玩法；各款人数见牌下。" : "按真人席位筛选，不含人机或候场玩家。"}</p>
    {!host && looking && <p className="party-looking">房主正在看：{gameName(looking).title}</p>}
    {fits.length === 0 ? <div className="party-picker-empty" role="status">
      <strong>没找到合适的游戏</strong><span>换个名字，或试试其他人数。</span><button type="button" onClick={reset}>清空筛选</button>
    </div> : <section className="party-games" aria-label="游戏列表">{fits.map((g, i) => {
      const count = filter === "here" || filter === "all" ? onlineCount : filter === "many"
        ? (canSeatHumans(g, onlineCount) && onlineCount >= 5 ? onlineCount : Math.max(5,g.min)) : filter;
      const fit = humanFit(g,count,count !== onlineCount);
      return <button key={g.game} data-game={g.game} type="button" disabled={!host}
        className={fit.kind + (selected === g.game ? " selected" : "")}
        onClick={() => onSelect(g)}>
        {cover(g.game, i < eagerCount())}
        <span className="party-game-label"><strong>{gameName(g.game).title}</strong>
          <small><span>{seatRange(g)}</span> · <span>{fit.note}</span></small>
        </span>
      </button>;
    })}</section>}
  </section>;
}
