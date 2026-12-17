import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { haptic } from "../feel/haptic.ts";
import type { Entry } from "./catalog.ts";
import type { Guide } from "./guides.ts";
import "./rule-sources.css";

type Game = { id: string; title: string; en?: string };
type Props = { game: Game; games?: never } | { games: Game[]; game?: never };
type Library = typeof import("./catalog.ts");

const sections = { base: "采用版本", variant: "变体与扩展", house: "本站裁定" };
const labels = {
  official: "官方资料", physical: "实体资料", community: "玩家资料",
  secondary: "辅助资料", site: "本站规则", unverified: "出处待核",
};
const normalize = (s: string) => s.toLowerCase().replace(/[\s·・\-–!！:：’']/g, "");

/** 独立于游戏路由和房间：查资料不触发建房、已读或跳转。 */
export function RuleSources(props: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-haspopup="dialog" className="rules-open" data-testid={props.game ? "rules-" + props.game.id : "rules-index"}
      onClick={() => { haptic("tap"); setOpen(true); }}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14" />
      </svg>规则与出处
    </button>
    {open && createPortal(<Reader {...props} onClose={() => setOpen(false)} />, document.body)}
  </>;
}

function Reader({ game, games, onClose }: Props & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [library, setLibrary] = useState<Library | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(game);
  const [query, setQuery] = useState("");
  const [match, setMatch] = useState<Entry>();
  const fromList = useRef<HTMLButtonElement | null>(null);
  const back = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    // 初次按需加载，不把全站资料塞进大厅首屏。
    void import("./catalog.ts").then(setLibrary, () => setFailed(true));
  }, []);
  useLayoutEffect(() => {
    if (selected) back.current?.focus({ preventScroll: true });
    else fromList.current?.focus({ preventScroll: true });
  }, [selected]);

  const q = normalize(query);
  return <dialog ref={dialog} className="rules-reader" aria-labelledby={title}
    onClose={e => { if (!e.currentTarget.open) onClose(); }}
    onKeyDown={e => e.stopPropagation()}
    onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) dialog.current?.close(); }}>
    <div className="rules-paper">
      <header>
        {games && selected && <button ref={back} type="button" onClick={() => setSelected(undefined)}>‹ 目录</button>}
        <h2 id={title}>{selected && <small>规则与出处</small>}{selected?.title ?? "规则与出处"}</h2>
        <button type="button" aria-label="关闭规则与出处" onClick={() => dialog.current?.close()}>关闭</button>
      </header>
      {!library && <p className="rules-message" role="status">{failed ? "资料加载失败，请检查网络后重新打开。" : "正在加载资料…"}</p>}
      {games && library && <div className="rules-directory" hidden={!!selected}>
        <input type="search" aria-label="搜索游戏或变体" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="搜索游戏或变体" enterKeyHint="search" />
        <div className="rules-scroll">
          {games.map(g => {
            const byGame = !q || q === g.id || normalize(g.title + (g.en ?? "")).includes(q);
            const hit = byGame ? undefined : library.catalog[g.id]?.find(r => normalize(r.name).includes(q));
            if (!byGame && !hit) return null;
            return <button key={g.id} type="button" onClick={e => {
              fromList.current = e.currentTarget;
              setMatch(hit);
              setSelected(g);
            }}>
              <span>{g.title}{hit && <small>{hit.name}</small>}</span><span aria-hidden="true">›</span>
            </button>;
          })}
          <p className="rules-empty">没有找到，换个游戏名或变体名试试。</p>
        </div>
      </div>}
      {library && selected && <Book guide={library.guides[selected.id]} entries={library.catalog[selected.id]} match={match} />}
    </div>
  </dialog>;
}

function Book({ guide, entries, match }: { guide?: Guide; entries?: Entry[]; match?: Entry }) {
  const [sources, setSources] = useState(!guide || !!match);
  const target = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (sources && match) target.current?.scrollIntoView({ block: "start" });
  }, [sources, match]);
  const groups = (Object.keys(sections) as Array<keyof typeof sections>)
    .map(key => ({ key, rows: entries?.filter(e => e.section === key) ?? [] }))
    .filter(group => group.rows.length > 0);

  return <>
    {guide && <div className="rules-switch" role="group" aria-label="阅读内容">
      <button type="button" aria-pressed={!sources} onClick={() => setSources(false)}>快速上手</button>
      <button type="button" aria-pressed={sources} onClick={() => setSources(true)}>版本与出处</button>
    </div>}
    {guide && <div className="rules-scroll rules-guide" hidden={sources}>
      <h3>怎么赢</h3>
      <p>{guide.win}</p>
      <h3>怎么开局</h3>
      <ul>{guide.setup.map(line => <li key={line}>{line}</li>)}</ul>
      <h3>一轮做什么</h3>
      <ol>{guide.turn.map(line => <li key={line}>{line}</li>)}</ol>
      <h3>最容易搞错</h3>
      <ul>{guide.pitfall.map(line => <li key={line}>{line}</li>)}</ul>
    </div>}
    <div className="rules-scroll" hidden={!sources}>
      {!groups.length && <p className="rules-message" role="status">暂无核实出处。</p>}
      {groups.length > 0 && !entries?.some(row => row.sources.length) &&
        <p className="rules-message">本版采用本站规则稿，暂无可公开查阅的外部原文。</p>}
      {groups.map(({ key, rows }) => <section key={key} data-section={key}>
        <h3>{sections[key]}</h3>
        {rows.map(row => <article key={row.name} ref={row === match ? target : undefined} data-match={row === match || undefined}>
          <h4><span data-kind={row.kind}>{labels[row.kind]}</span>{row.name}</h4>
          <p>{row.note}</p>
          {row.sources.map(s => <a key={s.url + s.title + (s.locator ?? "")} href={s.url} target="_blank" rel="noopener noreferrer">
            <span>{s.title}{s.locator && <small>{s.locator}</small>}</span>
            <span aria-hidden="true">↗</span>
          </a>)}
        </article>)}
      </section>)}
    </div>
  </>;
}
