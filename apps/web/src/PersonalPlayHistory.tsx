import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { formatPlayTime, readMatchHistory, summarizeMatches, type MatchRecord } from "./personal-play-history.ts";

type GameInfo = { id: string; title: string };
const STATUS: Record<MatchRecord["status"], string> = {
  active: "进行中", finished: "已完成", interrupted: "未确认结束",
};
function dateLabel(t: number) {
  return new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(t);
}
const dayKey = (t: number) => new Date(t).toLocaleDateString("zh-CN");
function dayLabel(t: number) {
  const now = new Date(), yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return dayKey(t) === dayKey(now.getTime()) ? "今天" : dayKey(t) === dayKey(yesterday.getTime()) ? "昨天" : dayKey(t);
}


export function PersonalPlayHistory({ games, cover }: { games: GameInfo[]; cover: (id: string) => ReactNode }) {
  const [records, setRecords] = useState(() => readMatchHistory());
  const [filter, setFilter] = useState("");
  const [panel, setPanel] = useState<"matches"|"games">("matches");
  const [limit, setLimit] = useState(6);
  const [showGames, setShowGames] = useState(false);
  useEffect(() => {
    const reload = () => setRecords(readMatchHistory());
    window.addEventListener("storage", reload);
    window.addEventListener("personal-history-changed", reload);
    document.addEventListener("visibilitychange", reload);
    const t = window.setInterval(reload, 15_000);
    return () => {
      window.removeEventListener("storage", reload);
      window.removeEventListener("personal-history-changed", reload);
      document.removeEventListener("visibilitychange", reload);
      window.clearInterval(t);
    };
  }, []);
  const summary = useMemo(() => summarizeMatches(records), [records]);
  const names = useMemo(() => new Map(games.map(g => [g.id, g.title])), [games]);
  const name = (id: string) => names.get(id) ?? id;
  const results = records.filter(r => !filter || filter === r.game);
  const select = (game: string) => { setFilter(game); setLimit(6); };
  return <section className="hall2-sec personal-history" aria-label="游玩档案" data-testid="personal-history">
    <div className="personal-history-heading"><h3>我的游戏档案</h3><small>仅本机可见 · 线上对局</small></div>
    <div className="personal-history-overview">
      <div className="personal-history-total"><small>累计游玩时长</small><strong>{formatPlayTime(summary.ms)}</strong></div>
      <div className="personal-history-numbers">
        <div><b>{summary.completed}</b><small>完成对局</small></div>
        <div><b>{summary.games.length}</b><small>玩过游戏</small></div>
      </div>
    </div>
    {records.length > 0 ? <>
      <div className="personal-history-tabs" role="group" aria-label="游玩档案视图">
        <button type="button" className="tap" aria-pressed={panel === "matches"} onClick={() => setPanel("matches")}>历史对局</button>
        <button type="button" className="tap" aria-pressed={panel === "games"} onClick={() => setPanel("games")}>各游戏时长</button>
      </div>
      {panel === "games" ? <div className="personal-history-group">
        <div className="personal-history-heading"><h4>各游戏游玩时长</h4><small>按时长排列</small></div>
        {(showGames ? summary.games : summary.games.slice(0, 5)).map((g, i) =>
          <button className={"personal-history-game tap" + (filter === g.game ? " selected" : "")}
            type="button" aria-pressed={filter === g.game} key={g.game} onClick={() => { select(g.game); setPanel("matches"); }}>
            <span className="personal-history-cover" aria-hidden="true">{cover(g.game)}<i className="personal-history-rank">{i+1}</i></span>
            <span className="personal-history-game-main"><b>{name(g.game)}</b><small>{g.completed} 局完成 · {g.played} 局参与</small>
              <span className="personal-history-bar"><i style={{width: (summary.games[0]?.ms ? 100*g.ms/summary.games[0].ms : 0) + "%"}} /></span>
            </span>
            <strong>{formatPlayTime(g.ms)}</strong>
          </button>)}
        {summary.games.length > 5 && <button className="personal-history-more tap" type="button" onClick={() => setShowGames(x => !x)}>{showGames ? "收起" : "查看全部 " + summary.games.length + " 款游戏"}</button>}
      </div> : <div className="personal-history-group">
        <div className="personal-history-heading"><h4>历史对局</h4><small>{results.length} 条记录</small></div>
        <label className="personal-history-select">筛选游戏
          <select value={filter} onChange={e => select(e.target.value)} aria-label="按游戏筛选历史对局">
            <option value="">全部游戏</option>{summary.games.map(g => <option key={g.game} value={g.game}>{name(g.game)}</option>)}
          </select>
        </label>
        <ol className="personal-history-matches">
          {results.slice(0,limit).map((r, i) =>
            <Fragment key={r.id}>
              {(i === 0 || dayKey(results[i-1].startedAt) !== dayKey(r.startedAt)) &&
                <li className="personal-history-day">{dayLabel(r.startedAt)}</li>}
              <li className="personal-history-match">
                <span className="personal-history-cover" aria-hidden="true">{cover(r.game)}</span>
                <div><b>{name(r.game)}</b><small><time dateTime={new Date(r.startedAt).toISOString()}>{dateLabel(r.startedAt)} 开始</time></small></div>
                <div><strong>{formatPlayTime(r.ms)}</strong><span className={"personal-history-status " + r.status}>{STATUS[r.status]}</span></div>
              </li>
            </Fragment>)}
        </ol>
        {results.length > limit && <button type="button" className="personal-history-more tap" onClick={() => setLimit(n => n + 20)}>查看更多对局（剩余 {results.length-limit} 条）</button>}
      </div>}
    </> : <div className="personal-history-empty"><span aria-hidden="true">◷</span><b>你的游玩故事，从下一局开始</b><p>完成或参加一局线上游戏后，会在这里自动留下记录。</p></div>}
    <p className="personal-history-note">记录从本功能启用后开始。同一浏览器重连不会重复记局；等待开局、断开连接及牌桌连续 10 分钟无操作不计时。时间为估算，不代表持续操作时长。独立离线/本地同屏模式不计入。换设备或清除浏览器数据不会同步，旧版统计无法补齐逐局时间。</p>
  </section>;
}
