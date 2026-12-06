import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { assetRetryUrl } from "../asset-fallback.ts";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { feel } from "../drawing/feel.ts";
import { PhaseTransition, RollingNumber, staggerStyle, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import type { TWSnapshot } from "../../../../packages/shared/src/tw-protocol.ts";
import { IMAGES, PAIRS, ROUNDS, appleOf, pairKey, type TWImage } from "../../../../packages/twins/src/index.ts";
import { useTWRoom } from "./tw-net.ts";
import "./tw.css";

type View = NonNullable<TWSnapshot["view"]>;
type Room = ReturnType<typeof useTWRoom>;
const BY_ID = new Map(IMAGES.map((x) => [x.id, x]));
const PAIR_COLORS = ["#e0533d", "#2f7de1", "#1f9d6b", "#9b55d6", "#e39a17"];
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};

export function Twins(credentials: { code?: string; token?: string } = {}) {
  const room = useTWRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  useSeenSync("tw", { code: s?.code, seated: s?.mySeat != null, inGame: !!s?.view && s.view.phase !== "FINISHED" }, s?.view?.slots ?? [], (ids) => room.act({ type: "SEEN", ids }));
  const [name, setName] = useState(() => storage.get("tw:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("tw:name", n); };
  if (!s || s.mySeat === null) {
    return tokenRoomView(room, "tw", !!credentials.code, "tw-primary", (
      <main className="tw-app tw-start">
        <a className="tw-back" href="/">‹ 大厅</a>
        <header className="tw-brand"><Logo /><small className="tw-en">TWINS</small><p>3–8 人 · 图片联想 · 默契配对</p></header>
        <FanDeco />
        <section className="tw-card tw-form">
          <label>昵称<input value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button className="tw-primary" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              <button className="tw-primary" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>
              <div className="tw-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button>
              </div>
            </>
          )}
          {room.error && <p className="tw-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    ));
  }
  return tokenRoomView(room, "tw", !!credentials.code, "tw-primary", s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />, ".tw-top, .tw-brand.small");
}

function Logo({ small }: { small?: boolean }) {
  return (
    <h1 className={"tw-logo" + (small ? " small" : "")} aria-label="双胞胎">
      <span className="tw-logo-a">双</span><span className="tw-logo-b">胞</span><span className="tw-logo-c">胎</span>
    </h1>
  );
}
function FanDeco() {
  const ids = ["tw023", "tw001", "tw053", "tw002"];
  return <div className="tw-fan" aria-hidden="true">{ids.map((id, i) => <span key={id} style={{ ["--i" as any]: i }}><Pic img={BY_ID.get(id)} /></span>)}</div>;
}

function Rules() {
  return (
    <details className="tw-card tw-rules">
      <summary>怎么玩</summary>
      <ol>
        <li>一局 {ROUNDS} 轮。每轮桌上同时亮出 <b>11 张图</b>，所有人看到的一样。</li>
        <li><b>90 秒</b>内，每人偷偷把其中 10 张两两配成 <b>5 对</b>——颜色、形状、用途、谐音、脑洞，怎么联想都行。剩下的 1 张就是<b>烂苹果</b>。</li>
        <li>点一张、再点一张就配成一对；点已配好的图可以拆开重配。配满 5 对后按「提交」锁定。</li>
        <li>揭晓时：同一对图有 <b>k 个人</b>（2 人以上）都这样配，每人得 <b>k 分</b>；只有你一个人这么配，0 分。全员都一样就每人得人数分。</li>
        <li>烂苹果<b>分数翻倍</b>：和 b 个人（2 人以上）剩下同一张，每人得 <b>2×b 分</b>。</li>
        <li>没有标准答案，配对理由不计分——揭晓时尽情吐槽为什么这样配。</li>
        <li>时间到还没配完：只算已配好的对；没配满 5 对就没有烂苹果。</li>
        <li>{ROUNDS} 轮总分最高的人获胜，同分共享胜利。</li>
      </ol>
    </details>
  );
}

function Lobby({ room, s }: { room: Room; s: TWSnapshot }) {
  const me = s.players[s.mySeat!];
  const host = s.hostId === me.id;
  const full = s.players.length === s.settings.count;
  const allReady = full && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=tw&room=" + s.code); setCopied(true); toast("已复制邀请链接", "success"); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  return (
    <main className="tw-app">
      <a className="tw-back" href="/">‹ 大厅</a>
      <header className="tw-brand small">
        <Logo small />
        <button className="tw-code" onClick={share}><span>房间号</span><b>{s.code}</b><small>{copied ? "已复制链接" : "点击复制邀请链接"}</small></button>
      </header>
      <section className="tw-card">
        <div className="tw-row-head">
          <h2>座位 {s.players.length}/{s.settings.count}</h2>
          {host && (
            <div className="tw-stepper">
              <button disabled={s.settings.count <= Math.max(3, s.players.length)} onClick={() => room.act({ type: "SET_SETTINGS", count: s.settings.count - 1 })} aria-label="减少人数">−</button>
              <span>{s.settings.count} 人</span>
              <button disabled={s.settings.count >= 8} onClick={() => room.act({ type: "SET_SETTINGS", count: s.settings.count + 1 })} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <ul className="tw-seats">
          {Array.from({ length: s.settings.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                <Avatar i={i} name={p?.name ?? ""} />
                <span className="tw-seat-name">{p ? p.name : "等待加入"}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em className="me">我</em>}</span>
                {p && <span className="tw-seat-state">{p.bot ? "人机" : p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {p?.bot && host && <button className="tw-ghost" onClick={() => room.act({ type: "KICK", target: i })}>移除</button>}
                {!p && host && <button className="tw-ghost" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })}>加人机</button>}
                {p && !p.bot && p.id !== me.id && <button className="tw-ghost" onClick={() => room.act({ type: "SWAP_SEAT", target: i })}>换座</button>}
              </li>
            );
          })}
        </ul>
        {host && <HostKickList players={s.players.filter((p) => !p.bot)} me={me.id} onKick={(id) => room.act({ type: "KICK", target: s.players.findIndex((p) => p.id === id) })} />}
      </section>
      <div className="tw-dock tw-dock-lobby">
        {room.settingNotice && <p className="tw-setting-notice" role="status">{room.settingNotice}</p>}
        <button className={me.ready ? "tw-secondary" : "tw-primary"} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="tw-primary" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : full ? "等大家准备" : "人还没齐"}</button>}
        <button className="tw-ghost" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
      {room.error && <p className="tw-error">{room.error}</p>}
      <Rules />
    </main>
  );
}

const AV = ["#f06a4f", "#3a86e8", "#21a874", "#a463e0", "#f0a21c", "#e0458f", "#16a3b5", "#7a8a2a"];
function Avatar({ i, name, lit, small }: { i: number; name: string; lit?: boolean; small?: boolean }) {
  return <span className={"tw-av" + (lit ? " lit" : "") + (small ? " sm" : "")} style={{ ["--c" as any]: AV[i % 8] }} title={name}>{[...name][0] ?? "?"}</span>;
}

export function Pic({ img, big, eager, onSettled }: { img?: TWImage; big?: boolean; eager?: boolean; onSettled?: (id: string) => void }) {
  const hasArt = !!(img as (TWImage & { art?: boolean }) | undefined)?.art;
  const baseUrl = img && hasArt ? `/assets/twins/${img.id}.webp` : "";
  const [stage, setStage] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const settledRef = useRef(false);
  useEffect(() => {
    setStage(0);
    setLoaded(false);
    settledRef.current = false;
    if (img && !hasArt) {
      settledRef.current = true;
      onSettled?.(img.id);
    }
  }, [img?.id, hasArt]);
  const settle = () => {
    if (!img || settledRef.current) return;
    settledRef.current = true;
    onSettled?.(img.id);
  };
  if (!img) return <span className="tw-pic empty" />;
  const src = stage === 0 ? baseUrl : stage === 1 ? (assetRetryUrl(baseUrl, 0) ?? `${baseUrl}?retry=1`) : stage === 2 ? `${baseUrl}?retry=2` : "";
  const showFallback = !hasArt || !src;
  return (
    <span className={"tw-pic" + (big ? " big" : "") + (!showFallback && !loaded ? " loading" : "")}>
      {showFallback ? (
        <span className="tw-emoji" role="img" aria-label={img.name}>{img.emoji}</span>
      ) : (
        <img
          ref={(el) => {
            if (el && el.complete && el.naturalWidth > 0) {
              if (!loaded) setLoaded(true);
              settle();
            }
          }}
          src={src}
          alt={img.name}
          draggable={false}
          loading={eager ? "eager" : undefined}
          fetchPriority={eager ? "high" : undefined}
          decoding="async"
          onLoad={() => { setLoaded(true); settle(); }}
          onError={() => {
            if (stage < 2) setStage((n) => n + 1);
            else { setStage(3); settle(); }
          }}
        />
      )}
    </span>
  );
}

function Countdown({ deadline, offset, grace = 0 }: { deadline: number | null; offset: number; grace?: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const left = deadline ? Math.max(0, Math.ceil((deadline - grace - (now + offset)) / 1000)) : 0;
  const warned = useRef(-1);
  useEffect(() => { if (deadline && left <= 10 && left > 0 && warned.current !== left) { warned.current = left; if (left <= 5) feel("tick"); } }, [left]);
  if (!deadline) return null;
  return (
    <span className={"tw-timer" + (left <= 10 ? " low" : "")}>
      <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" /><circle className="arc" cx="18" cy="18" r="15" style={{ strokeDasharray: `${(left / 90) * 94.2} 94.2` }} /></svg>
      <b>{left}</b>
    </span>
  );
}

const phaseTitle: Record<View["phase"], string> = { PAIRING: "配对", REVEAL: "揭晓", ROUND_END: "本轮结算", FINISHED: "终局" };

function Game({ room, s, v }: { room: Room; s: TWSnapshot; v: View }) {
  const me = s.mySeat!;
  const host = s.hostId === s.players[me]?.id;
  const topRef = useRef<HTMLElement>(null);
  const { turnFlash } = useTurnAlert(v.phase === "PAIRING" && !v.submitted[me] && !s.waitingImages, { bannerRef: topRef });
  return (
    <main className={"tw-app tw-game phase-" + v.phase.toLowerCase()}>
      <header ref={topRef} className={"tw-top" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="tw-back inline" href="/">‹</a>
        <div className="tw-round"><b>第 {v.round}/{ROUNDS} 轮</b><span>{phaseTitle[v.phase]}</span></div>
        {v.phase === "PAIRING" && <Countdown deadline={s.deadline} offset={room.offset.current} grace={1500} />}
        <div className="tw-total">总分 <b><RollingNumber value={v.totals[me]} /></b></div>
      </header>
      <ol className="tw-seatbar" style={{ ["--n" as any]: v.players.length }}>
        {v.players.map((p, i) => (
          <li key={i} className={(v.phase === "PAIRING" ? (v.submitted[i] ? "done" : "busy") : "") + (i === me ? " me" : "")}>
            <span className="tw-seat-av"><Avatar i={i} name={p.name} />{v.phase === "PAIRING" && v.submitted[i] && <i className="tw-check" />}</span>
            <span className="tw-seat-nm">{i === me ? "我" : p.name}</span>
            {v.phase !== "PAIRING" && <b className="tw-seat-pts"><RollingNumber value={v.totals[i]} /></b>}
          </li>
        ))}
      </ol>
      {room.error && <p className="tw-error" onClick={() => room.setError("")}>{room.error}</p>}
      <PhaseTransition phaseKey={`${v.round}-${v.phase}`}>
        {v.phase === "PAIRING" && <Pairing key={v.round} room={room} v={v} me={me} waitingImages={!!s.waitingImages} />}
        {v.phase === "REVEAL" && <Reveal room={room} v={v} me={me} host={host} />}
        {v.phase === "ROUND_END" && <RoundEnd room={room} v={v} me={me} s={s} />}
        {v.phase === "FINISHED" && <Final room={room} v={v} me={me} host={host} />}
      </PhaseTransition>
    </main>
  );
}

function Pairing({ room, v, me, waitingImages }: { room: Room; v: View; me: number; waitingImages: boolean }) {
  const done = v.submitted[me];
  const draft = v.myDraft;
  const [pick, setPick] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [settledIds, setSettledIds] = useState<string[]>([]);
  const sentReadyRef = useRef(false);
  const markSettled = useCallback((id: string) => {
    setSettledIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);
  const allLoaded = settledIds.length >= v.slots.length;
  useEffect(() => {
    if (!allLoaded || sentReadyRef.current) return;
    sentReadyRef.current = true;
    void room.act({ type: "IMAGES_READY" });
  }, [allLoaded, room]);
  const gridRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ cols: number; cell: number } | null>(null);
  useEffect(() => {
    const measure = () => {
      const el = gridRef.current;
      if (!el) return;
      const w = el.parentElement!.clientWidth, gap = 10;
      const h = window.innerHeight - el.getBoundingClientRect().top - 150;
      let best = { cols: 4, cell: 0 };
      for (const cols of [3, 4]) {
        const rows = Math.ceil(11 / cols);
        const cell = Math.floor(Math.min((w - (cols - 1) * gap) / cols, (h - (rows - 1) * gap) / rows, 150));
        if (cell > best.cell) best = { cols, cell };
      }
      setFit(best);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  const press = useRef<{ t: ReturnType<typeof setTimeout> | null; long: boolean }>({ t: null, long: false });
  const down = (i: number) => { press.current.long = false; press.current.t = setTimeout(() => { press.current.long = true; feel("page"); setZoom(i); }, 420); };
  const up = () => { if (press.current.t) clearTimeout(press.current.t); press.current.t = null; };
  const pairOf = useMemo(() => { const m = new Map<number, number>(); draft.forEach((p, i) => p.forEach((x) => m.set(x, i))); return m; }, [draft]);
  const apple = appleOf(draft as [number, number][]);
  // 连点很快时把操作排队发出，不会因为上一个请求还没回来就丢掉
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const send = (a: Parameters<Room["act"]>[0]) => { queue.current = queue.current.then(async () => { for (let k = 0; k < 40 && (await room.act(a)) === null; k++) await new Promise((r) => setTimeout(r, 60)); }); };
  useEffect(() => { if (pick !== null && pairOf.has(pick)) setPick(null); }, [pairOf]);
  const tap = (i: number) => {
    if (done) return;
    if (pairOf.has(i)) { feel("page"); setPick(null); send({ type: "UNPAIR", slot: i }); return; }
    if (draft.length >= PAIRS) return;
    if (pick === null) { feel("tap"); setPick(i); return; }
    if (pick === i) { setPick(null); return; }
    feel("select");
    send({ type: "PAIR", a: pick, b: i });
    setPick(null);
  };
  useEffect(() => { if (done) setPick(null); }, [done]);
  const waiting = v.players.map((_, i) => i).filter((i) => !v.submitted[i]);
  return (
    <section className="tw-stage">
      <p className={"tw-hint" + (pick !== null ? " live" : "")}>{!allLoaded ? `正在加载本轮图片 (${settledIds.length}/${v.slots.length})…` : waitingImages ? "图片已就绪，等待大家加载完成后开始计时…" : done ? `已锁定 · 等 ${waiting.length} 人` : draft.length >= PAIRS ? "剩下的那张就是烂苹果，确认后提交" : pick !== null ? "再点一张，配成一对" : draft.length ? "点已配的图可拆开 · 长按看大图" : "点两张图配成一对 · 长按看大图"}</p>
      <div ref={gridRef} className={"tw-grid" + (done ? " locked" : "")} style={fit ? { ["--cell" as any]: fit.cell + "px", width: fit.cols * fit.cell + (fit.cols - 1) * 10 + "px" } : undefined}>
        {v.slots.map((id, i) => {
          const pi = pairOf.get(i);
          const isApple = apple === i;
          return (
            <div key={id} className={"tw-slot" + (pi !== undefined ? " paired" : "") + (pick === i ? " picked" : "") + (isApple ? " apple" : "")} style={{ ["--pc" as any]: pi !== undefined ? PAIR_COLORS[pi] : undefined, ["--d" as any]: i }}>
              <button className="tw-tile" onPointerDown={() => down(i)} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} onClick={() => { if (press.current.long) { press.current.long = false; return; } tap(i); }} aria-label={`第 ${i + 1} 张 ${BY_ID.get(id)?.name ?? ""}`}>
                <Pic img={BY_ID.get(id)} eager onSettled={markSettled} />
                <span className="tw-num">{i + 1}</span>
                {pi !== undefined && <span className="tw-tag">{pi + 1}</span>}
                {isApple && <span className="tw-apple-mark">烂苹果</span>}
              </button>
            </div>
          );
        })}
      </div>
      <div className="tw-dock">
        <div className="tw-pairs">
          {Array.from({ length: PAIRS }, (_, k) => {
            const p = draft[k];
            return (
              <span key={k} className={"tw-chip" + (p ? " on" : "")} style={{ ["--pc" as any]: PAIR_COLORS[k] }}>
                {p ? <><Pic img={BY_ID.get(v.slots[p[0]])} /><Pic img={BY_ID.get(v.slots[p[1]])} /></> : <b>{k + 1}</b>}
              </span>
            );
          })}
          <span className={"tw-chip apple" + (apple !== null ? " on" : "")}>{apple !== null ? <Pic img={BY_ID.get(v.slots[apple])} /> : <AppleIcon />}</span>
        </div>
        <button className={"tw-primary tap" + (done ? " done" : draft.length >= PAIRS && !room.pending ? " feel-can-act" : "")} disabled={done || draft.length < PAIRS || room.pending} onClick={() => { feel("submit"); room.act({ type: "SUBMIT" }); }}>
          {room.pending ? "提交中…" : done ? <><i className="tw-lock" />已锁定</> : draft.length < PAIRS ? <>再配 <b>{PAIRS - draft.length}</b> 对</> : "提交配对"}
        </button>
      </div>
      {zoom !== null && (
        <div className="tw-zoom-layer" onClick={() => setZoom(null)}>
          <div className="tw-zoom-card"><Pic img={BY_ID.get(v.slots[zoom])} big /><span>{zoom + 1}</span></div>
          <small>点任意处关闭</small>
        </div>
      )}
    </section>
  );
}

function AppleIcon() {
  return <svg className="tw-apple-ico" viewBox="0 0 24 24"><path d="M12 7c-1.5-1.3-6-1.6-6.5 3.4C5 15 8 20 10 20c1 0 1.2-.5 2-.5s1 .5 2 .5c2 0 5-5 4.5-9.6C18 5.4 13.5 5.7 12 7z" /><path d="M12 7c0-2 1-3.5 3-4" fill="none" /></svg>;
}

function EntryCard({ e, v, me, big }: { e: View["entries"][number]; v: View; me: number; big?: boolean }) {
  const mine = e.seats.includes(me);
  return (
    <div className={"tw-entry" + (big ? " big" : "") + (e.kind === "apple" ? " apple" : "") + (e.points ? " hit" : " miss") + (mine ? " mine" : "")}>
      <div className="tw-entry-pics">
        {e.slots.map((sl) => <span key={sl} className="tw-entry-pic"><Pic img={BY_ID.get(v.slots[sl])} big={big} /><i>{sl + 1}</i></span>)}
        {e.kind === "apple" && <span className="tw-x2"><AppleIcon />×2</span>}
      </div>
      <div className="tw-entry-who">
        {e.seats.map((p, k) => <span key={p} style={{ ["--k" as any]: k }}><Avatar i={p} name={v.players[p].name} lit={e.points > 0} small={!big} />{big && <small>{v.players[p].name}</small>}</span>)}
      </div>
      <div className="tw-entry-score">
        {e.points ? <><b>{e.seats.length === v.players.length ? "全员" : e.seats.length + " 人"}想到一起了</b><em>每人 +{e.points}</em></> : <b>{e.kind === "apple" ? "孤独的烂苹果" : "独一份的脑洞"}</b>}
      </div>
    </div>
  );
}

function Reveal({ room, v, me, host }: { room: Room; v: View; me: number; host: boolean }) {
  const cur = v.entries[v.entries.length - 1];
  const prev = useRef(0);
  useEffect(() => {
    if (v.entries.length > prev.current && cur) feel(cur.points ? (cur.seats.includes(me) ? "win" : "stamp") : "page");
    prev.current = v.entries.length;
  }, [v.entries.length]);
  return (
    <section className="tw-stage tw-reveal">
      <div className="tw-progress">{Array.from({ length: v.entryCount }, (_, i) => <i key={i} className={i < v.entries.length ? "on" : ""} />)}</div>
      <p className="tw-hint">第 {Math.max(1, v.entries.length)} / {v.entryCount} 组 · 边看边聊为什么这样配</p>
      <div className="tw-spot">{cur ? <EntryCard key={v.entries.length} e={cur} v={v} me={me} big /> : <div className="tw-shuffle"><span /><span /><b>洗牌揭晓中…</b></div>}</div>
      {v.entries.length > 1 && (
        <div className="tw-past">{v.entries.slice(0, -1).reverse().map((e, i) => <EntryCard key={v.entries.length - 2 - i} e={e} v={v} me={me} />)}</div>
      )}
      <div className="tw-dock">
        {host ? (
          <>
            <button className="tw-secondary" disabled={room.pending} onClick={() => room.act({ type: "REVEAL_NEXT" })}>下一组</button>
            <button className="tw-primary" disabled={room.pending} onClick={() => room.act({ type: "REVEAL_ALL" })}>全部揭晓</button>
          </>
        ) : <p className="tw-auto">自动播放中 · 房主可以快进</p>}
      </div>
    </section>
  );
}

function MyPairs({ v, me, round }: { v: View; me: number; round: number }) {
  const a = v.myAnswers[round];
  const slots = v.history[round];
  if (!a) return null;
  return (
    <div className="tw-mine">
      {a.pairs.map((p, k) => <span key={k} className="tw-chip on" style={{ ["--pc" as any]: PAIR_COLORS[k] }}><Pic img={BY_ID.get(slots[p[0]])} /><Pic img={BY_ID.get(slots[p[1]])} /></span>)}
      {a.apple !== null && <span className="tw-chip apple on"><Pic img={BY_ID.get(slots[a.apple])} /></span>}
    </div>
  );
}

function RoundEnd({ room, v, me, s }: { room: Room; v: View; me: number; s: TWSnapshot }) {
  const r = v.round - 1;
  const ready = v.nextReady.includes(me);
  const order = v.players.map((_, i) => i).sort((a, b) => v.totals[b] - v.totals[a]);
  return (
    <section className="tw-stage">
      <div className="tw-card tw-board">
        <h2>第 {v.round} 轮结束</h2>
        <ol className="feel-stagger">
          {order.map((i, rank) => (
            <li key={i} style={staggerStyle(rank)} className={i === me ? "me" : ""}><span className="rank">{rank + 1}</span><Avatar i={i} name={v.players[i].name} small /><span className="nm">{v.players[i].name}</span><em>+{v.scores[r]?.[i] ?? 0}</em><b><RollingNumber value={v.totals[i]} /></b></li>
          ))}
        </ol>
      </div>
      <h3 className="tw-sub">我的配对</h3>
      <MyPairs v={v} me={me} round={r} />
      <details className="tw-card tw-all"><summary>看看大家怎么配的</summary><AllAnswers v={v} answers={v.allAnswers} slots={v.history[r]} /></details>
      <div className="tw-dock">
        <button className={ready ? "tw-secondary" : "tw-primary"} disabled={ready || room.pending} onClick={() => room.act({ type: "NEXT_ROUND" })}>{ready ? `等其他人（${v.nextReady.length}/${v.players.length}）` : "下一轮"}</button>
        <Countdown deadline={s.deadline} offset={room.offset.current} />
      </div>
    </section>
  );
}

function AllAnswers({ v, answers, slots }: { v: View; answers: View["allAnswers"]; slots: string[] }) {
  if (!answers) return null;
  return (
    <ul className="tw-allans">
      {answers.map((a, p) => (
        <li key={p}>
          <Avatar i={p} name={v.players[p].name} small /><span className="nm">{v.players[p].name}</span>
          <div className="tw-mine sm">
            {a.pairs.map((x, k) => <span key={k} className="tw-chip on" style={{ ["--pc" as any]: PAIR_COLORS[k] }}><Pic img={BY_ID.get(slots[x[0]])} /><Pic img={BY_ID.get(slots[x[1]])} /></span>)}
            {a.apple !== null && <span className="tw-chip apple on"><Pic img={BY_ID.get(slots[a.apple])} /></span>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Final({ room, v, me, host }: { room: Room; v: View; me: number; host: boolean }) {
  const best = Math.max(...v.totals);
  const order = v.players.map((_, i) => i).sort((a, b) => v.totals[b] - v.totals[a]);
  const winners = order.filter((i) => v.totals[i] === best);
  useEffect(() => { feel(winners.includes(me) ? "win" : "stamp"); }, []);
  // 默契搭档：整局共同配对（含烂苹果）最多的两人 —— 只做趣味展示，不影响分数
  const buddy = useMemo(() => {
    const all = v.finalAnswers;
    if (!all) return null;
    let bestPair: [number, number] | null = null, n = 0;
    for (let a = 0; a < v.players.length; a++) for (let b = a + 1; b < v.players.length; b++) {
      let c = 0;
      all.forEach((round) => {
        const ka = new Set(round[a].pairs.map(([x, y]) => pairKey(x, y)));
        c += round[b].pairs.filter(([x, y]) => ka.has(pairKey(x, y))).length + (round[a].apple !== null && round[a].apple === round[b].apple ? 1 : 0);
      });
      if (c > n) { n = c; bestPair = [a, b]; }
    }
    return bestPair ? { pair: bestPair, n } : null;
  }, [v.finalAnswers]);
  return (
    <section className="tw-stage tw-final">
      <div className="tw-crown feel-win-celebrate">
        <span className="tw-confetti" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ["--i" as any]: i }} />)}</span>
        <small>{winners.length > 1 ? "并列冠军" : "冠军"}</small>
        <div className="tw-winners">{winners.map((i) => <span key={i}><Avatar i={i} name={v.players[i].name} lit /><b>{v.players[i].name}</b></span>)}</div>
        <p>{best} 分</p>
      </div>
      {buddy && <div className="tw-buddy"><span>默契搭档</span><b>{v.players[buddy.pair[0]].name} × {v.players[buddy.pair[1]].name}</b><small>整局 {buddy.n} 次想到一起</small></div>}
      <div className="tw-card tw-table">
        <table>
          <thead><tr><th>玩家</th>{v.scores.map((_, r) => <th key={r}>{r + 1}</th>)}<th>总</th></tr></thead>
          <tbody className="feel-stagger">{order.map((i, rank) => <tr key={i} style={staggerStyle(rank)} className={i === me ? "me" : ""}><td><Avatar i={i} name={v.players[i].name} small />{v.players[i].name}</td>{v.scores.map((r, k) => <td key={k}>{r[i]}</td>)}<td><b><RollingNumber value={v.totals[i]} /></b></td></tr>)}</tbody>
        </table>
      </div>
      <details className="tw-card tw-all"><summary>回看最后一轮大家的配对</summary><AllAnswers v={v} answers={v.finalAnswers?.[v.finalAnswers.length - 1] ?? null} slots={v.history[v.history.length - 1]} /></details>
      <div className="tw-dock">
        {host ? <button className="tw-primary" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })}>再来一局</button> : <p className="tw-auto">等房主开新局</p>}
        <a className="tw-ghost" href="/">回大厅</a>
      </div>
    </section>
  );
}
