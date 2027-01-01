import { lazy,Suspense, Fragment, useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { TapButton } from "./TapButton.tsx";
import { haptic } from "./feel/index.ts";
import { getAccount, subscribeAccount, accountHistory, accountPending } from "./account.ts";
import { readAccountMatches, formatPlayTime, readMatchHistory, summarizeMatches, type MatchRecord } from "./personal-play-history.ts";

const ReceiptArchive=lazy(()=>import("./rt/ReceiptArchive.tsx").then(m=>({default:m.ReceiptArchive})));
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
  const [account,setAccount]=useState(getAccount);const initialAccount=getAccount();
  const [records,setRecords]=useState(()=>initialAccount||accountPending()?[]:readMatchHistory());const [cloudError,setCloudError]=useState(false),[cloudLoading,setCloudLoading]=useState(!!initialAccount||accountPending());
  const [filter, setFilter] = useState("");
  const [panel, setPanel] = useState<"matches"|"games">("matches");
  const [limit, setLimit] = useState(6);
  const [showGames, setShowGames] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  useEffect(() => {
    let version=0,lastUser=getAccount()?.accountId??null;const reload=()=>{const a=getAccount(),user=a?.accountId??null;const now=++version;setAccount(a);if(user!==lastUser){setRecords([]);setCloudLoading(!!a||accountPending());lastUser=user;}if(!a){setRecords(accountPending()?[]:readMatchHistory());setCloudError(false);setCloudLoading(accountPending());return;}
    if(document.hidden)return;
    void accountHistory().then(values=>{if(now===version&&getAccount()?.accountId===user){setRecords(readAccountMatches(values));setCloudError(false);setCloudLoading(false);}}).catch(()=>{if(now===version&&getAccount()?.accountId===user){setCloudError(true);setCloudLoading(false);}});};const unsubscribe=subscribeAccount(reload);reload();
    window.addEventListener("storage", reload);
    window.addEventListener("personal-history-changed", reload);
    document.addEventListener("visibilitychange", reload);
    const t = window.setInterval(reload, 15_000);
    return () => {
      version++;unsubscribe();window.removeEventListener("storage",reload);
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
  const choosePanel = (value: "matches"|"games") => {
    if (value !== panel) { haptic("tap"); setPanel(value); }
  };
  const icon = (kind: "matches"|"games") => <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === "matches" ? <><rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/></> : <><path d="M5 19V12m7 7V5m7 14V9"/><path d="M3 20h18"/></>}
  </svg>;
  return <section className="hall2-sec personal-history" aria-label="游玩档案" data-testid="personal-history">
    <div className="personal-history-heading"><h3>我的游戏档案</h3><small>{account?"仅本人可见 · 云端同步":accountPending()?"正在连接云端":"仅本机可见 · 线上对局"}</small></div>
    <div className="personal-history-overview">
      <div className="personal-history-total"><small>累计游玩时长</small><strong>{cloudLoading||(cloudError&&!records.length)?"—":formatPlayTime(summary.ms)}</strong></div>
      <div className="personal-history-numbers">
        <div><b>{cloudLoading||(cloudError&&!records.length)?"—":summary.completed}</b><small>完成对局</small></div>
        <div><b>{cloudLoading||(cloudError&&!records.length)?"—":summary.games.length}</b><small>玩过游戏</small></div>
      </div>
    </div>
    {cloudError&&<p role="alert" className="account-error">云端档案暂时无法加载，可稍后重试。</p>}
    {cloudLoading?<p className="personal-history-note">正在加载云端档案，网络较慢时可先继续游戏。</p>:cloudError&&!records.length?<p className="personal-history-note">暂无可显示的云端数据，请稍后重试。</p>:records.length > 0 ? <>
      <div className="personal-history-tabs" role="tablist" aria-label="游玩档案视图" style={{"--history-tab": panel === "matches" ? 0 : 1} as CSSProperties}>
        <span className="personal-history-tab-indicator" aria-hidden="true" />
        {(["matches", "games"] as const).map((value,i) => <button type="button" key={value} ref={el => { tabRefs.current[i]=el; }}
          role="tab" id={"history-tab-"+value} className="tap" aria-selected={panel===value} aria-controls="history-tab-panel" tabIndex={panel===value?0:-1}
          onClick={() => choosePanel(value)} onKeyDown={e => {
            if (!["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) return;
            e.preventDefault(); const next=e.key==="Home"?0:e.key==="End"?1:1-i;
            choosePanel(next===0?"matches":"games"); tabRefs.current[next]?.focus();
          }}>{icon(value)}{value==="matches"?"历史对局":"各游戏时长"}</button>)}
      </div>
      {panel === "games" ? <div className="personal-history-group personal-history-panel" key="games" role="tabpanel" id="history-tab-panel" aria-labelledby="history-tab-games">
        <div className="personal-history-heading"><h4>各游戏游玩时长</h4><small>按时长排列</small></div>
        {(showGames ? summary.games : summary.games.slice(0, 5)).map((g, i) =>
          <TapButton className={"personal-history-game tap" + (filter === g.game ? " selected" : "")}
            aria-label={name(g.game)+"，查看历史对局"} key={g.game} onClick={() => { select(g.game); choosePanel("matches"); }}>
            <span className="personal-history-cover" aria-hidden="true">{cover(g.game)}<i className="personal-history-rank">{i+1}</i></span>
            <span className="personal-history-game-main"><b>{name(g.game)}</b><small>{g.completed} 局完成 · {g.played} 局参与</small>
              <span className="personal-history-bar"><i style={{width: (summary.games[0]?.ms ? 100*g.ms/summary.games[0].ms : 0) + "%", animationDelay: Math.min(i,5)*35+"ms"}} /></span>
            </span>
            <strong>{formatPlayTime(g.ms)}</strong>
          </TapButton>)}
        {summary.games.length > 5 && <TapButton className="personal-history-more tap" aria-expanded={showGames} onClick={() => {haptic("tap");setShowGames(x => !x);}}>{showGames ? "收起" : "查看全部 " + summary.games.length + " 款游戏"}<span aria-hidden="true" className={showGames?"history-chevron up":"history-chevron"}/></TapButton>}
      </div> : <div className="personal-history-group personal-history-panel" key="matches" role="tabpanel" id="history-tab-panel" aria-labelledby="history-tab-matches">
        <div className="personal-history-heading"><h4>历史对局</h4><small>{results.length} 条记录</small></div>
        <label className="personal-history-select">筛选游戏
          <select value={filter} onChange={e => {haptic("tap");select(e.target.value);}} aria-label="按游戏筛选历史对局">
            <option value="">全部游戏</option>{summary.games.map(g => <option key={g.game} value={g.game}>{name(g.game)}</option>)}
          </select>
        </label>
        <ol className="personal-history-matches" key={filter}>
          {results.slice(0,limit).map((r, i) =>
            <Fragment key={r.id}>
              {(i === 0 || dayKey(results[i-1].startedAt) !== dayKey(r.startedAt)) &&
                <li className="personal-history-day">{dayLabel(r.startedAt)}</li>}
              <li className="personal-history-match" style={{"--row-delay":Math.min(i,5)*25+"ms"} as CSSProperties}>
                <span className="personal-history-cover" aria-hidden="true">{cover(r.game)}</span>
                <div><b>{name(r.game)}</b><small><time dateTime={new Date(r.startedAt).toISOString()}>{dateLabel(r.startedAt)} 开始</time>{r.imported?" · 含本机旧记录":""}</small></div>
                <div><strong>{formatPlayTime(r.ms)}</strong><span className={"personal-history-status " + r.status}>{STATUS[r.status]}</span></div>
              </li>
            </Fragment>)}
        </ol>
        {results.length > limit && <TapButton className="personal-history-more tap" onClick={() => {haptic("tap");setLimit(n => n + 20);}}>查看更多对局（剩余 {results.length-limit} 条）<span aria-hidden="true" className="history-chevron"/></TapButton>}
      </div>}
    </> : <div className="personal-history-empty"><span aria-hidden="true">◷</span><b>你的游玩故事，从下一局开始</b><p>完成或参加一局线上游戏后，会在这里自动留下记录。</p></div>}
    <Suspense fallback={null}><ReceiptArchive/></Suspense>
    <p className="personal-history-note">记录从本功能启用后开始。同一浏览器重连不会重复记局；等待开局、断开连接及牌桌连续 10 分钟无操作不计时。时间为估算，不代表持续操作时长。独立离线/本地同屏模式不计入。{account?"本账号跨设备同步，主动合并的旧记录为估算；旧版统计无法补齐逐局时间。":"换设备或清除浏览器数据不会同步，旧版统计无法补齐逐局时间。"}</p>
  </section>;
}
