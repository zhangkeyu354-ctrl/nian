import { useEffect, useRef, useState } from "react";
import { appReady, cachedSnapshot, download, loadFiles, missingIn, sizeOf, type Files } from "./downloads.ts";
import { OFFLINE_GAMES, type OfflineGame } from "./games.ts";
import { lastTable } from "./saves.ts";
import "./offline.css";

const mb = (n: number) => (n < 1e6 ? "不到 1" : Math.round(n / 1e6)) + " MB";
const isPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const fromHomeScreen = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export function OfflineHall() {
  const [files, setFiles] = useState<Files | null>(null);
  const [left, setLeft] = useState<Record<string, number>>({});
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [part, setPart] = useState(0);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState<OfflineGame | null>(null);
  const [fresh, setFresh] = useState<ServiceWorker | null>(null);
  const lock = useRef(false);

  const check = async (f: Files) => {
    const snap = await cachedSnapshot();
    const next: Record<string, number> = { hall: sizeOf(missingIn(f.hall, snap)) };
    for (const g of OFFLINE_GAMES) next[g.id] = sizeOf(missingIn(f.games[g.id] ?? [], snap));
    // 好几款共用同一批音效，合计时只算一次
    const all = new Map([...f.hall, ...Object.values(f.games).flat()].map(x => [x[0], x]));
    next.all = sizeOf(missingIn([...all.values()], snap));
    setLeft(next);
  };
  useEffect(() => {
    void loadFiles().then(async f => { await check(f); setFiles(f); }).catch(() => setNote("清单没读出来，请连上网再打开一次。"));
    void navigator.storage?.persist?.();
    let tries = 0;
    const timer = setInterval(async () => { if (await appReady()) { setReady(true); clearInterval(timer); } else if (++tries === 90) setNote("网页程序还没存好，请保持联网，关掉重开一次。"); }, 700);
    void navigator.serviceWorker?.getRegistration("/offline/").then(reg => {
      if (!reg) return;
      const look = () => { if (reg.waiting && reg.active) setFresh(reg.waiting); };
      look(); reg.addEventListener("updatefound", () => reg.installing?.addEventListener("statechange", look));
    });
    return () => clearInterval(timer);
  }, []);

  const get = async (which: string, list: Files["hall"]) => {
    if (!files || lock.current) return;
    lock.current = true; setBusy(which); setPart(0); setNote("");
    const total = sizeOf(list) || 1;
    // 下载时不让屏幕自己熄掉，熄了 iPhone 会停下载
    const awake = await (navigator as { wakeLock?: { request(k: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen").catch(() => null);
    try { await download(list, n => setPart(n / total)); } catch (e) { setNote(navigator.onLine === false ? "现在没有网，连上再点一次就能接着下。" : e instanceof Error ? e.message : "下载没成功，请再点一次。"); }
    await check(files).catch(() => {});
    void awake?.release().catch(() => {});
    lock.current = false; setBusy(null);
  };
  const unique = (ids: string[]) => { const m = new Map<string, Files["hall"][number]>(); for (const f of [...(files?.hall ?? []), ...ids.flatMap(i => files?.games[i] ?? [])]) m.set(f[0], f); return [...m.values()]; };
  const everything = unique(OFFLINE_GAMES.map(g => g.id));
  const lacking = files ? OFFLINE_GAMES.filter(g => left[g.id] > 0) : [];
  const done = !!files && ready && !lacking.length && !left.hall;
  const go = (g: OfflineGame, code?: string) => { location.href = `/offline/?game=${g.id}${code ? "&room=" + code : ""}`; };
  const tap = (g: OfflineGame) => { if (left[g.id] > 0 || lastTable(g.id)) setOpen(g); else go(g); };
  const install = isPhone && !fromHomeScreen();
  const last = open && lastTable(open.id);

  return <main className="off-hall">
    <header><h1>离线版</h1><p>没有网也能玩，对手都是电脑</p></header>
    <section className={"off-state" + (done ? " ok" : "")} aria-live="polite">
      {install ? <>
        <h2>先添加到主屏幕</h2>
        <ol><li>点 Safari 的「分享」按钮</li><li>选「添加到主屏幕」</li><li>从桌面图标打开，再下载游戏</li></ol>
        <p>要从桌面图标打开后再下载。在 Safari 里下载的，桌面图标可能用不了。</p>
      </> : done ? <>
        <h2>都存好了，可以断网玩</h2>
        <p>起飞前开一下飞行模式，从桌面图标重新打开试试。</p>
      </> : <>
        <h2>{busy ? "正在下载，请别锁屏" : ready || !files ? "上飞机前先下载" : "正在把网页存进手机"}</h2>
        {busy ? <div className="off-bar" role="progressbar" aria-valuenow={Math.round(part * 100)}><i style={{ transform: `scaleX(${part})` }} /><b>{Math.floor(part * 100)}%</b></div>
          : lacking.length || left.hall ? <button type="button" disabled={!files} onClick={() => void get("all", everything)}>下载全部游戏（{mb(left.all ?? 0)}）</button> : null}
        {!busy && <p>{files ? "不想全下，就点下面的游戏单独下载。" : "正在读取清单…"}</p>}
      </>}
      {note && <p className="off-note" role="alert">{note}</p>}
    </section>
    {fresh && <button type="button" className="off-fresh" onClick={() => { navigator.serviceWorker.addEventListener("controllerchange", () => location.reload()); fresh.postMessage("update"); }}>有新版本，点这里更新</button>}
    <ul className="off-grid">{OFFLINE_GAMES.map(g => <li key={g.id}><button type="button" data-game={g.id} onClick={() => tap(g)}>
      <span className="off-cover"><img src={`/assets/hall/${g.id}-card.webp`} alt="" loading="lazy" />{files && left[g.id] > 0 && <em>未下载</em>}{lastTable(g.id) && !(left[g.id] > 0) && <em className="on">有一桌没打完</em>}</span>
      <b>{g.title}</b><small>{g.people}{g.time && "，" + g.time}</small>
    </button></li>)}</ul>
    <footer><a href="/">回联机大厅（要有网）</a></footer>
    {open && <div className="off-sheet" onClick={() => !busy && setOpen(null)}><section role="dialog" aria-modal="true" aria-label={open.title} onClick={e => e.stopPropagation()}>
      <h2>{open.title}</h2><p>{open.line}</p>
      {left[open.id] > 0 ? busy ? <div className="off-bar"><i style={{ transform: `scaleX(${part})` }} /><b>{Math.floor(part * 100)}%</b></div> : <>
        <button type="button" className="main" onClick={() => void get(open.id, unique([open.id]))}>下载这款（{mb(left[open.id])}）</button>
        <button type="button" onClick={() => go(open)}>不下载，现在联网玩</button></>
        : <>{last && <button type="button" className="main" onClick={() => go(open, last)}>接着上次那桌</button>}
          <button type="button" className={last ? "" : "main"} onClick={() => go(open)}>新开一桌</button></>}
      <button type="button" className="quiet" disabled={!!busy} onClick={() => setOpen(null)}>关闭</button>
    </section></div>}
  </main>;
}
