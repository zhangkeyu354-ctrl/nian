import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { GAMES } from "./GameHall.tsx";
import { usePartyVoice } from "./voice/usePartyVoice.ts";
import "./party.css";
declare const __HALL_COVER_V__: Record<string, string>;

interface Member { id: string; name: string; online: boolean; points: number }
interface GameInfo { game: string; min: number; max: number; bots: boolean }
interface Snapshot { code: string; hostId: string; status: { type: "LOBBY" } | { type: "IN_GAME"; game: string; code: string }; publicRoom: boolean; description: string; mode: "voice" | "text"; members: Member[]; games: GameInfo[]; chat: { id: string; memberId: string; text: string; at: number }[] }
interface Enter { game: string; code: string; token: string; playerId: string }
interface PartyAck { ok: boolean; error?: string; code?: string; token?: string; memberId?: string; snapshot?: Snapshot; enter?: Enter | null }

const nameFor = (game: string) => GAMES.find(g => g.id === (game === "cs" ? "crime-scene" : game))?.title ?? game;
function PartyCover({ game, wide = false }: { game: string; wide?: boolean }) {
  const g = GAMES.find(item => item.id === (game === "cs" ? "crime-scene" : game));
  const [failed, setFailed] = useState(false);
  const id = g?.id ?? game;
  const versions = typeof __HALL_COVER_V__ === "object" ? __HALL_COVER_V__ : undefined;
  const key = `${id}-${wide ? "wide" : "card"}`;
  return <span className="party-cover" style={{ background: g?.bg ?? "#312b27" }}>
    {failed ? g?.art : <img src={`/assets/hall/${key}.webp${versions?.[key] ? `?v=${versions[key]}` : ""}`} alt="" loading={wide ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)} />}
  </span>;
}
function PartyGame({ partyCode, entry, children }: { partyCode: string; entry: Enter; children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const params = new URLSearchParams({ party: partyCode, room: entry.code });
    if (entry.game === "dbd") params.set("online", "1"); else params.set("game", entry.game === "cs" ? "crime-scene" : entry.game);
    history.replaceState(null, "", "/?" + params.toString());
    setReady(true);
  }, [partyCode, entry.game, entry.code, entry.token]);
  return ready ? <>{children}</> : <p>正在进入游戏…</p>;
}

export function PartyShell({ renderGame }: { renderGame: (game: string, credentials: { code: string; token: string }) => React.ReactNode }) {
  const socket = useMemo(() => io({ transports: ["websocket", "polling"] }), []);
  const joining = useRef(false);
  const initialCode = new URLSearchParams(location.search).get("party")?.toUpperCase() ?? "";
  const [code, setCode] = useState(initialCode === "NEW" ? "" : initialCode);
  const joinedCode = useRef(initialCode === "NEW" ? "" : initialCode);
  const entryTimer = useRef<number | null>(null);
  const starting = useRef(false);
  const [startPending, setStartPending] = useState(false);
  const [partyConnected, setPartyConnected] = useState(socket.connected);
  const [token, setToken] = useState(""); const [memberId, setMemberId] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null), [entry, setEntry] = useState<Enter | null>(null);
  const [error, setError] = useState(""), [name, setName] = useState(() => localStorage.getItem("party-name") ?? "");
  const [message, setMessage] = useState(""), [spectating, setSpectating] = useState("");
  const [voiceOpen, setVoiceOpen] = useState(false), [volumes, setVolumes] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string | null>(null), [addBots, setAddBots] = useState(false);
  const [connectionEpoch, setConnectionEpoch] = useState(0);
  const [emote, setEmote] = useState("");
  const [peopleOpen, setPeopleOpen] = useState(false), [copied, setCopied] = useState(false), [showAllGames, setShowAllGames] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState({ publicRoom: false, description: "", mode: "voice" as "voice" | "text" });
  const [toast, setToast] = useState(""), [launch, setLaunch] = useState<{ game: string; step: number } | null>(null);
  const previous = useRef<Snapshot | null>(null);
  const toastTimer = useRef<number | null>(null);
  const voice = usePartyVoice(socket, code, token, snapshot?.members ?? []);
  const me = snapshot?.members.find(m => m.id === memberId), host = snapshot?.hostId === memberId;
  useEffect(() => { if (snapshot) setSettingsDraft({ publicRoom: snapshot.publicRoom, description: snapshot.description, mode: snapshot.mode }); }, [snapshot?.code, host]);
  const onlineCount = snapshot?.members.filter(m => m.online).length ?? 0;
  const request = async (event: string, data: object) => {
    try { return await socket.timeout(8000).emitWithAck(event, data) as PartyAck; }
    catch { return { ok: false, error: "连接超时，请重试" } as PartyAck; }
  };
  useEffect(() => {
    const onConnect = async () => {
      setPartyConnected(true);
      if (joining.current) return;
      joining.current = true;
      try {
      const route = new URLSearchParams(location.search).get("party")?.toUpperCase() ?? "";
      const target = route === "NEW" ? "" : route;
      const prior = target ? localStorage.getItem("party:" + target) : null;
      const displayName = localStorage.getItem("party-name") || "玩家" + Math.floor(Math.random() * 1000);
      setName(displayName);
      const result = await request(target ? "party:join" : "party:create", target ? { code: target, token: prior, name: displayName } : { name: displayName });
      if (!result.ok || !result.code || !result.token || !result.memberId || !result.snapshot) { setError(result.error ?? "无法进入派对房"); return; }
      localStorage.setItem("party:" + result.code, result.token);
      joinedCode.current = result.code;
      previous.current = result.snapshot;
      setCode(result.code); setToken(result.token); setMemberId(result.memberId); setSnapshot(result.snapshot);
      setConnectionEpoch(n => n + 1);
      setEntry(result.enter ?? null); setSpectating(result.snapshot.status.type === "IN_GAME" && !result.enter ? "本局进行中，下一局一起玩" : ""); setError("");
      if (!result.enter) history.replaceState(null, "", "/?party=" + result.code);
      } finally { joining.current = false; }
    };
    const onUpdate = (next: Snapshot) => {
      const prev = previous.current;
      if (prev?.code === next.code) {
        const arrived = next.members.find(m => !prev.members.some(p => p.id === m.id));
        const departed = prev.members.find(m => !next.members.some(p => p.id === m.id));
        const message = arrived ? `${arrived.name} 加入派对` : departed ? `${departed.name} 离开派对` : prev.hostId !== next.hostId ? `${next.members.find(m => m.id === next.hostId)?.name ?? "朋友"} 成为房主` : prev.status.type === "IN_GAME" && next.status.type === "LOBBY" ? "回到派对房，继续选下一局" : prev.publicRoom !== next.publicRoom || prev.mode !== next.mode || prev.description !== next.description ? "房主更新了房间信息" : "";
        if (message) { setToast(message); if (toastTimer.current) clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(""), 3200); }
      }
      previous.current = next;
      setSnapshot(next); if (next.status.type === "LOBBY") { if (entryTimer.current) clearTimeout(entryTimer.current); setEntry(null); setLaunch(null); if (prev?.status.type === "IN_GAME") setSelected(null); setSpectating(""); history.replaceState(null, "", "/?party=" + next.code); }
    };
    const onLaunch = (value: { game: string }) => { setLaunch({ game: value.game, step: 3 }); for (let n = 2; n >= 1; n--) setTimeout(() => setLaunch(current => current?.game === value.game ? { game: value.game, step: n } : current), (3 - n) * 700); };
    const onEnter = (value: Enter) => { setSelected(value.game); if (entryTimer.current) clearTimeout(entryTimer.current); entryTimer.current = window.setTimeout(() => { setEntry(value); setSpectating(""); setLaunch(null); }, 2350); };
    const onSpectate = (value: { message: string }) => { setSpectating(value.message); setEntry(null); if (entryTimer.current) clearTimeout(entryTimer.current); entryTimer.current = window.setTimeout(() => setLaunch(null), 2350); };
    const onKicked = () => { voice.leave(); localStorage.removeItem("party:" + joinedCode.current); if (entryTimer.current) clearTimeout(entryTimer.current); socket.disconnect(); setError("你已被房主移出派对房"); setSnapshot(null); setEntry(null); setLaunch(null); };
    const onReplaced = () => { voice.leave(); if (entryTimer.current) clearTimeout(entryTimer.current); socket.disconnect(); setError("此派对身份已在另一处打开"); setSnapshot(null); setEntry(null); setLaunch(null); };
    const onDisconnect = () => setPartyConnected(false);
    const onEmote = (value: { memberId: string; emoji: string }) => { setEmote(value.emoji); setTimeout(() => setEmote(""), 2200); };
    socket.on("connect", onConnect); socket.on("disconnect", onDisconnect); socket.on("party:update", onUpdate); socket.on("party:launch", onLaunch); socket.on("party:enter", onEnter); socket.on("party:spectate", onSpectate); socket.on("party:kicked", onKicked); socket.on("party:replaced", onReplaced); socket.on("party:emote", onEmote);
    if (socket.connected) void onConnect();
    return () => { socket.off("connect", onConnect); socket.off("disconnect", onDisconnect); socket.off("party:update", onUpdate); socket.off("party:launch", onLaunch); socket.off("party:enter", onEnter); socket.off("party:spectate", onSpectate); socket.off("party:kicked", onKicked); socket.off("party:replaced", onReplaced); socket.off("party:emote", onEmote); if (toastTimer.current) clearTimeout(toastTimer.current); if (entryTimer.current) clearTimeout(entryTimer.current); };
  }, [socket]);
  useEffect(() => { if (memberId && token && code && connectionEpoch) { voice.leave(); if (snapshot?.mode !== "text") void voice.join(memberId); } }, [memberId, token, code, connectionEpoch, snapshot?.mode, voice.join]);
  useEffect(() => () => { voice.leave(); socket.disconnect(); }, [socket]);
  const back = async () => { const answer = await request("party:back", { code, token }); if (!answer.ok) setError(answer.error ?? "暂时不能回派对房"); };
  const captureReturn = (event: React.MouseEvent) => {
    if (!entry) return;
    const target = (event.target as HTMLElement).closest("a,button"); if (!target) return;
    const href = target instanceof HTMLAnchorElement ? target.getAttribute("href") : null;
    const label = target.textContent?.trim() ?? "";
    if (href === "/" || /^(返回|回|离开|‹|←).*(大厅|首页|游戏)|^离开$/.test(label)) {
      event.preventDefault(); event.stopPropagation(); void back();
    }
  };
  const start = async (game: GameInfo) => {
    if (starting.current) return;
    starting.current = true; setStartPending(true);
    let bots = addBots ? Math.max(0, game.min - onlineCount) : 0;
    if (game.game === "dbd") bots = onlineCount === 1 && addBots ? 4 : 0;
    try { const answer = await request("party:start", { code, token, game: game.game, addBots: bots });
      if (!answer.ok) setError(answer.error ?? "不能开始这款游戏");
      else { setSelected(game.game); setError(""); }
    } finally { starting.current = false; setStartPending(false); }
  };
  const sendChat = async () => { if (!message.trim()) return; const answer = await request("party:chat", { code, token, text: message }); if (answer.ok) setMessage(""); else setError(answer.error ?? "发送失败"); };
  const rename = async () => { const answer = await request("party:rename", { code, token, name }); if (answer.ok) localStorage.setItem("party-name", name); else setError(answer.error ?? "改名失败"); };
  const saveSettings = async () => { const answer = await request("party:settings", { code, token, ...settingsDraft }); if (answer.ok) { setSettingsOpen(false); setError(""); } else setError(answer.error ?? "保存房间信息失败"); };
  const copy = () => void navigator.clipboard.writeText(location.origin + "/?party=" + code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2400); }).catch(() => setError("请手动复制地址栏链接"));
  const leave = async () => { const answer = await request("party:leave", { code, token }); if (!answer.ok) { setError(answer.error ?? "离开失败"); return; } voice.leave(); localStorage.removeItem("party:" + code); location.assign("/"); };
  const transfer = async (id: string) => { const answer = await request("party:transfer-host", { code, token, memberId: id }); if (!answer.ok) setError(answer.error ?? "转让失败"); };
  const gameMode = snapshot?.status.type === "IN_GAME";
  const selectedInfo = snapshot?.games.find(g => g.game === selected);
  const selectedHall = GAMES.find(g => g.id === (selected === "cs" ? "crime-scene" : selected));
  return <div className="party-shell">
    <header className={"party-bar" + (gameMode ? " compact" : "")}>
      <div className="party-brand"><img src="/assets/brand/logo.svg" alt="" width="24" height="24" /><span className="party-brand-mark">再来一局</span><strong>{code || "连接中"}</strong><button onClick={copy} disabled={!code}>{copied ? "已复制" : "邀请"}</button></div>
      <button className="party-people-toggle" onClick={() => setPeopleOpen(v => !v)} aria-expanded={peopleOpen}>成员 {onlineCount}/{snapshot?.members.length ?? 0} <span aria-hidden="true">⌄</span></button>
      <div className="party-voice-short"><button onClick={() => setVoiceOpen(v => !v)} aria-label="语音控制">🎙️ {!partyConnected ? "重连中" : voice.status === "connected" ? onlineCount > 1 ? "已连上" : "语音就绪" : voice.status === "failed" ? "网络不通" : voice.status === "connecting" ? "连接中" : snapshot?.mode === "text" ? "语音可选" : "已挂断"}</button>{gameMode && entry && <button onClick={back}>回派对房</button>}</div>
      {peopleOpen && <section className="party-people" aria-label="派对成员"><div className="party-people-heading"><strong>房间成员</strong><button onClick={() => setPeopleOpen(false)} aria-label="关闭成员列表">×</button></div>{snapshot?.members.map((m, i) => <div className="party-person" key={m.id}><span className={`party-avatar${(m.id === memberId ? voice.speaking : voice.speakingMembers[m.id]) ? " speaking" : ""}`}>{m.name.slice(0, 1)}</span><div><b><span className="party-seat-number">{i + 1}号</span> {m.name}{m.id === memberId ? " · 我" : ""}</b><small>{m.id === snapshot.hostId ? "房主" : m.online ? "在线" : "离线"} · {m.points} 分{(m.id === memberId ? voice.speaking : voice.speakingMembers[m.id]) ? " · 正在说话" : ""}</small></div>{host && m.id !== memberId && <div className="party-person-actions"><button disabled={!m.online} onClick={() => void transfer(m.id)}>转让房主</button><button onClick={async () => { const result = await request("party:kick", { code, token, memberId: m.id }); if (!result.ok) setError(result.error ?? "无法移出成员"); }}>移出</button></div>}</div>)}<button className="party-leave" onClick={() => void leave()}>离开派对房</button></section>}
      {voiceOpen && <section className="party-voice" aria-label="语音控制">
        {voice.unsupported && <p>请点右上角 ··· → 在浏览器打开</p>}
        <button onClick={() => voice.status === "off" || voice.status === "failed" ? void voice.join(memberId) : voice.leave()}>{voice.status === "off" || voice.status === "failed" ? "加入语音" : "挂断语音"}</button>
        <button onClick={() => voice.setMute(!voice.muted)}>{voice.muted ? "开麦" : "闭麦"}</button>
        <button onClick={() => voice.setPtt(!voice.pushToTalk)}>{voice.pushToTalk ? "按住说话" : "自由麦"}</button>
        {voice.pushToTalk && <button onPointerDown={() => voice.hold(true)} onPointerUp={() => voice.hold(false)} onPointerCancel={() => voice.hold(false)}>按住说话</button>}
        <small>{voice.listenOnly ? "只听模式" : voice.speaking ? "你正在说话" : "麦克风已就绪"}</small>
        {snapshot?.members.filter(m => m.id !== memberId).map(m => <label key={m.id}>{m.name} 音量 <input type="range" min="0" max="150" value={volumes[m.id] ?? 100} onChange={e => { const value = Number(e.target.value); setVolumes(v => ({ ...v, [m.id]: value })); voice.volume(m.id, value / 100); }} /><button onClick={() => { setVolumes(v => ({ ...v, [m.id]: 0 })); voice.volume(m.id, 0); }}>屏蔽</button>{host && <button onClick={() => void request("party:mute", { code, token, memberId: m.id })}>静音</button>}</label>)}
      </section>}
    </header>
    {error && <p role="alert" className="party-error">{error}</p>}
    {!partyConnected && snapshot && <p className="party-reconnecting" role="status">派对连接中断，正在重连…</p>}
    {toast && <div className="party-toast" role="status" key={toast}>{toast}</div>}
    {launch && <div className="party-launch" aria-live="polite"><div className="party-launch-card"><PartyCover game={launch.game} wide /><span>大家一起进入</span><h2>{nameFor(launch.game)}</h2><b key={launch.step}>{launch.step}</b></div></div>}
    {emote && <div className="party-emote-float" aria-live="polite">{emote}</div>}
    {!snapshot ? <main className="party-loading"><h1>再来一局</h1><p>正在进入派对房…</p>{error && <a href="/">回游戏大厅</a>}</main> : gameMode ? (
      entry ? <div className="party-game" onClickCapture={captureReturn}><PartyGame key={entry.game + entry.code} partyCode={code} entry={entry}>{renderGame(entry.game, { code: entry.code, token: entry.token })}</PartyGame></div> : <main className="party-wait"><span className="party-eyebrow">派对候场 · {code}</span><PartyCover game={snapshot.status.type === "IN_GAME" ? snapshot.status.game : ""} wide /><h1>{nameFor(snapshot.status.type === "IN_GAME" ? snapshot.status.game : "")}</h1><p>{spectating || "正在进入游戏…"}</p><div className="party-wait-members">{snapshot.members.map((m, i) => <span key={m.id} className={m.online ? "" : "offline"}><b>{i + 1}</b>{m.name}{m.id === snapshot.hostId ? " ★" : ""}</span>)}</div><section className="party-wait-chat"><h2>派对聊天</h2><div>{snapshot.chat.slice(-8).map(c => <p key={c.id}><b>{snapshot.members.find(m => m.id === c.memberId)?.name ?? "朋友"}</b>：{c.text}</p>)}</div><form onSubmit={e => { e.preventDefault(); void sendChat(); }}><input value={message} onChange={e => setMessage(e.target.value)} maxLength={300} placeholder="边聊边等下一局…" /><button>发送</button></form></section><small>这局结束后会自动回到派对房</small>{host && <button onClick={back}>带大家回派对房</button>}</main>
    ) : <main className="party-lobby">
      <div className="party-intro"><div className="party-intro-top"><span className="party-eyebrow">派对房 · {code}</span><span className="party-visibility">{snapshot.publicRoom ? "公开" : "私密"} · {snapshot.mode === "voice" ? "语音房" : "文字房"}</span></div><h1>今晚玩哪个？</h1><p>{snapshot.description || `${onlineCount} 人在线 · ${host ? "选好游戏，带大家直接入座" : "等房主选游戏，先聊聊吧"}`}</p><div className="party-seat-strip" aria-label="座位与语音状态">{snapshot.members.slice(0, 10).map((m, i) => <span key={m.id} className={`party-seat-avatar${m.online ? "" : " offline"}${(m.id === memberId ? voice.speaking : voice.speakingMembers[m.id]) ? " speaking" : ""}`} title={`${i + 1} 号座位 · ${m.name}${m.id === snapshot.hostId ? " · 房主" : ""}`}><small>{i + 1}</small>{m.name.slice(0, 1)}{m.id === snapshot.hostId && <b aria-label="房主">★</b>}</span>)}</div><div className="party-invite"><span>{location.origin}/?party={code}</span><button onClick={copy}>{copied ? "已复制" : "复制邀请链接"}</button></div>{host && <button className="party-settings-toggle" onClick={() => setSettingsOpen(v => !v)} aria-expanded={settingsOpen}>房间设置 <span>⌄</span></button>}{settingsOpen && host && <form className="party-settings" onSubmit={e => { e.preventDefault(); void saveSettings(); }}><label className="party-settings-check"><input type="checkbox" checked={settingsDraft.publicRoom} onChange={e => setSettingsDraft(d => ({ ...d, publicRoom: e.target.checked }))} />在大厅公开此房间</label><label>房间类型 <select value={settingsDraft.mode} onChange={e => setSettingsDraft(d => ({ ...d, mode: e.target.value as "voice" | "text" }))}><option value="voice">语音房 · 自动连麦</option><option value="text">文字房 · 语音可选</option></select></label><label>房间简介 <input value={settingsDraft.description} maxLength={80} placeholder="例如：周五晚上的语音房" onChange={e => setSettingsDraft(d => ({ ...d, description: e.target.value }))} /></label><button type="submit">保存房间信息</button></form>}</div>
      <div className="party-name"><label htmlFor="party-my-name">我的名字</label><input id="party-my-name" value={name} onChange={e => setName(e.target.value)} maxLength={16} /><button onClick={rename}>保存</button></div>
      <div className="party-section-title"><div><h2>选一款游戏</h2></div><span>{snapshot.games.length} 款</span></div>
      <section className="party-games">{snapshot.games.filter(game => showAllGames || (onlineCount >= game.min && onlineCount <= game.max) || (game.bots && onlineCount < game.min) || onlineCount > game.max).map(game => {
        const possible = game.game === "dbd" ? onlineCount >= 3 && onlineCount <= 5 : onlineCount >= game.min && onlineCount <= game.max;
        const botsPossible = game.bots && onlineCount < game.min && (game.game !== "dbd" || onlineCount === 1);
        const over = onlineCount > game.max;
        return <button key={game.game} className={(possible ? "ready" : botsPossible ? "bots" : "limited") + (selected === game.game ? " selected" : "")} disabled={!host || (!possible && !botsPossible && !over)} onClick={() => { setSelected(game.game); setAddBots(botsPossible); }}><PartyCover game={game.game} /><span className="party-game-label"><strong>{nameFor(game.game)}</strong><small>{game.min}–{game.max} 人 <span>·</span> {possible ? "人数合适" : botsPossible ? "可加人机" : over ? `最多 ${game.max} 人，其他人观战` : `${game.min} 人起玩`}</small></span></button>;
      })}</section>
      <button className="party-show-all" onClick={() => setShowAllGames(v => !v)}>{showAllGames ? "收起不适合的游戏" : "查看全部游戏"}</button>
      {selected && host && selectedInfo && <div className="party-detail-backdrop" onClick={() => setSelected(null)}><section className="party-detail" role="dialog" aria-label={nameFor(selected)} onClick={e => e.stopPropagation()}><span className="party-grab"/><PartyCover game={selected} wide /><div className="party-detail-content"><div className="party-detail-head"><h2>{nameFor(selected)}<small>{selectedHall?.en}</small></h2><button onClick={() => setSelected(null)} aria-label="关闭游戏详情">×</button></div><p className="party-detail-meta">{selectedInfo.min}–{selectedInfo.max} 人 · {selectedHall?.tag ?? "派对游戏"}{selectedHall?.time ? ` · ${selectedHall.time}` : ""}</p><p className="party-detail-blurb">{selectedHall?.blurb}</p>{selectedInfo.bots && <label className="party-bots-option"><input type="checkbox" checked={addBots} onChange={e => setAddBots(e.target.checked)} />用人机补位</label>}<button className="party-start-button" disabled={startPending || !partyConnected} onClick={() => void start(selectedInfo)}>{startPending ? "正在集合大家…" : "带大家进入游戏"} <span>→</span></button></div></section></div>}
      <section className="party-chat"><h2>派对聊天</h2><div className="party-messages">{snapshot.chat.map(c => <p key={c.id}><b>{snapshot.members.find(m => m.id === c.memberId)?.name ?? "朋友"}</b>：{c.text}</p>)}</div><form onSubmit={e => { e.preventDefault(); void sendChat(); }}><input value={message} onChange={e => setMessage(e.target.value)} maxLength={300} placeholder="说点什么…" /><button>发送</button></form><div className="party-emotes">{["👍", "👏", "😂", "❤️", "😮", "🤔", "🎉", "🙋"].map((emoji, index) => <button key={emoji} onClick={() => void request("party:emote", { code, token, index })}>{emoji}</button>)}</div></section>
      <section className="party-scores"><h2>今晚累计</h2>{[...snapshot.members].sort((a, b) => b.points - a.points).map(m => <p key={m.id}>{m.name} <b>{m.points}</b></p>)}</section>
    </main>}
  </div>;
}
