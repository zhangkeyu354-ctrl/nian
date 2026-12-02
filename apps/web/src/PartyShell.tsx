import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { GAMES } from "./GameHall.tsx";
import { usePartyVoice } from "./voice/usePartyVoice.ts";
import "./party.css";

interface Member { id: string; name: string; online: boolean; points: number }
interface GameInfo { game: string; min: number; max: number; bots: boolean }
interface Snapshot { code: string; hostId: string; status: { type: "LOBBY" } | { type: "IN_GAME"; game: string; code: string }; members: Member[]; games: GameInfo[]; chat: { id: string; memberId: string; text: string; at: number }[] }
interface Enter { game: string; code: string; token: string; playerId: string }
interface PartyAck { ok: boolean; error?: string; code?: string; token?: string; memberId?: string; snapshot?: Snapshot; enter?: Enter | null }

const nameFor = (game: string) => GAMES.find(g => g.id === (game === "cs" ? "crime-scene" : game))?.title ?? game;
function gameTokenKey(game: string, code: string) {
  if (game === "dbd") return "dbd-seat-" + code;
  if (game === "cs") return "crime-scene:" + code;
  if (game === "dm") return "dm-token-" + code;
  if (game === "tp" || game === "fa") return "dp-token-" + code;
  if (game === "xb") return "xb-token:" + code;
  if (["ma", "cn", "rr", "kb", "bf", "ta", "ba"].includes(game)) return game + "-seat-" + code;
  return game + ":" + code;
}
function PartyGame({ partyCode, entry, children }: { partyCode: string; entry: Enter; children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    try { localStorage.setItem(gameTokenKey(entry.game, entry.code), entry.token); } catch { /* private mode */ }
    const params = new URLSearchParams({ party: partyCode, room: entry.code });
    if (entry.game === "dbd") params.set("online", "1"); else params.set("game", entry.game === "cs" ? "crime-scene" : entry.game);
    history.replaceState(null, "", "/?" + params.toString());
    setReady(true);
  }, [partyCode, entry.game, entry.code, entry.token]);
  return ready ? <>{children}</> : <p>正在进入游戏…</p>;
}

export function PartyShell({ renderGame }: { renderGame: (game: string) => React.ReactNode }) {
  const socket = useMemo(() => io({ transports: ["websocket", "polling"] }), []);
  const joining = useRef(false);
  const initialCode = new URLSearchParams(location.search).get("party")?.toUpperCase() ?? "";
  const [code, setCode] = useState(initialCode === "NEW" ? "" : initialCode);
  const [token, setToken] = useState(""); const [memberId, setMemberId] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null), [entry, setEntry] = useState<Enter | null>(null);
  const [error, setError] = useState(""), [name, setName] = useState(() => localStorage.getItem("party-name") ?? "");
  const [message, setMessage] = useState(""), [spectating, setSpectating] = useState("");
  const [voiceOpen, setVoiceOpen] = useState(false), [volumes, setVolumes] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string | null>(null), [addBots, setAddBots] = useState(false);
  const [connectionEpoch, setConnectionEpoch] = useState(0);
  const [emote, setEmote] = useState("");
  const voice = usePartyVoice(socket, code, token, snapshot?.members ?? []);
  const me = snapshot?.members.find(m => m.id === memberId), host = snapshot?.hostId === memberId;
  const onlineCount = snapshot?.members.filter(m => m.online).length ?? 0;
  const request = async (event: string, data: object) => {
    try { return await socket.timeout(8000).emitWithAck(event, data) as PartyAck; }
    catch { return { ok: false, error: "连接超时，请重试" } as PartyAck; }
  };
  useEffect(() => {
    const onConnect = async () => {
      if (joining.current) return;
      joining.current = true;
      try {
      const route = new URLSearchParams(location.search).get("party")?.toUpperCase() ?? "";
      const target = route === "NEW" ? "" : route;
      const prior = target ? localStorage.getItem("party:" + target) : null;
      const displayName = localStorage.getItem("party-name") || "玩家" + Math.floor(Math.random() * 1000);
      const result = await request(target ? "party:join" : "party:create", target ? { code: target, token: prior, name: displayName } : { name: displayName });
      if (!result.ok || !result.code || !result.token || !result.memberId || !result.snapshot) { setError(result.error ?? "无法进入派对房"); return; }
      localStorage.setItem("party:" + result.code, result.token);
      setCode(result.code); setToken(result.token); setMemberId(result.memberId); setSnapshot(result.snapshot);
      setConnectionEpoch(n => n + 1);
      setEntry(result.enter ?? null); setSpectating(result.snapshot.status.type === "IN_GAME" && !result.enter ? "本局人满，你在观战，下局优先" : ""); setError("");
      if (!result.enter) history.replaceState(null, "", "/?party=" + result.code);
      } finally { joining.current = false; }
    };
    const onUpdate = (next: Snapshot) => { setSnapshot(next); if (next.status.type === "LOBBY") { setEntry(null); setSpectating(""); history.replaceState(null, "", "/?party=" + next.code); } };
    const onEnter = (value: Enter) => { setSelected(value.game); setTimeout(() => { setEntry(value); setSpectating(""); }, 900); };
    const onSpectate = (value: { message: string }) => { setSpectating(value.message); setEntry(null); };
    const onKicked = () => { voice.leave(); setError("你已被房主移出派对房"); setSnapshot(null); };
    const onEmote = (value: { memberId: string; emoji: string }) => { setEmote(value.emoji); setTimeout(() => setEmote(""), 2200); };
    socket.on("connect", onConnect); socket.on("party:update", onUpdate); socket.on("party:enter", onEnter); socket.on("party:spectate", onSpectate); socket.on("party:kicked", onKicked); socket.on("party:emote", onEmote);
    if (socket.connected) void onConnect();
    return () => { socket.off("connect", onConnect); socket.off("party:update", onUpdate); socket.off("party:enter", onEnter); socket.off("party:spectate", onSpectate); socket.off("party:kicked", onKicked); socket.off("party:emote", onEmote); };
  }, [socket]);
  useEffect(() => { if (memberId && token && code && connectionEpoch) { voice.leave(); void voice.join(memberId); } }, [memberId, token, code, connectionEpoch, voice.join]);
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
    let bots = addBots ? Math.max(0, game.min - onlineCount) : 0;
    if (game.game === "dbd") bots = onlineCount === 1 && addBots ? 4 : 0;
    const answer = await request("party:start", { code, token, game: game.game, addBots: bots });
    if (!answer.ok) setError(answer.error ?? "不能开始这款游戏");
    else { setSelected(game.game); setError(""); }
  };
  const sendChat = async () => { if (!message.trim()) return; const answer = await request("party:chat", { code, token, text: message }); if (answer.ok) setMessage(""); else setError(answer.error ?? "发送失败"); };
  const rename = async () => { const answer = await request("party:rename", { code, token, name }); if (answer.ok) localStorage.setItem("party-name", name); else setError(answer.error ?? "改名失败"); };
  const copy = () => void navigator.clipboard.writeText(location.origin + "/?party=" + code).catch(() => setError("请手动复制地址栏链接"));
  const gameMode = snapshot?.status.type === "IN_GAME";
  return <div className="party-shell">
    <header className={"party-bar" + (gameMode ? " compact" : "")}>
      <div><strong>再来一局 · {code || "连接中"}</strong><button onClick={copy} disabled={!code}>复制邀请链接</button></div>
      <div className="party-members">{snapshot?.members.map(m => <span key={m.id} className={m.online ? "" : "offline"} title={`${m.name} · ${m.points} 分`}>{m.id === snapshot.hostId ? "👑" : "●"}{m.name}{host && m.id !== memberId && <button title={`移出 ${m.name}`} onClick={async () => { const result = await request("party:kick", { code, token, memberId: m.id }); if (!result.ok) setError(result.error ?? "无法移出成员"); }}>×</button>}</span>)}</div>
      <div className="party-voice-short"><button onClick={() => setVoiceOpen(v => !v)} aria-label="语音控制">🎙️ {voice.status === "connected" ? "已连上" : voice.status === "failed" ? "网络不通" : voice.status === "connecting" ? "连接中" : "已挂断"}</button>{gameMode && <button onClick={back}>回派对房</button>}</div>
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
    {emote && <div className="party-emote-float" aria-live="polite">{emote}</div>}
    {!snapshot ? <main className="party-loading"><h1>再来一局</h1><p>正在进入派对房…</p>{error && <a href="/">回游戏大厅</a>}</main> : gameMode ? (
      entry ? <div className="party-game" onClickCapture={captureReturn}><PartyGame key={entry.game + entry.code} partyCode={code} entry={entry}>{renderGame(entry.game)}</PartyGame></div> : <main className="party-wait"><h1>{nameFor(snapshot.status.type === "IN_GAME" ? snapshot.status.game : "")}</h1><p>{spectating || "正在进入游戏…"}</p><button onClick={back}>回派对房</button></main>
    ) : <main className="party-lobby">
      <h1>今晚玩哪个？</h1><p>派对房 {code} · {onlineCount} 人在线 · {host ? "你是房主，选一款游戏" : "等房主选游戏"}</p>
      <label>我的名字 <input value={name} onChange={e => setName(e.target.value)} maxLength={16} /><button onClick={rename}>保存名字</button></label>
      <section className="party-games">{snapshot.games.map(game => {
        const possible = game.game === "dbd" ? onlineCount >= 3 && onlineCount <= 5 : onlineCount >= game.min && onlineCount <= game.max;
        const botsPossible = game.bots && onlineCount < game.min && (game.game !== "dbd" || onlineCount === 1);
        const over = onlineCount > game.max;
        return <button key={game.game} className={possible ? "ready" : botsPossible ? "bots" : "limited"} disabled={!host || (!possible && !botsPossible && !over)} onClick={() => { setSelected(game.game); setAddBots(botsPossible); }}><strong>{nameFor(game.game)}</strong><small>{game.min}–{game.max} 人 · {possible ? "人数合适" : botsPossible ? "可加人机" : over ? `本局最多 ${game.max} 人，多出的人观战` : `${game.min} 人起玩`}</small></button>;
      })}</section>
      {selected && host && <div className="party-start"><strong>开始 {nameFor(selected)}？</strong>{snapshot.games.find(g => g.game === selected)?.bots && <label><input type="checkbox" checked={addBots} onChange={e => setAddBots(e.target.checked)} />用人机补位</label>}<button onClick={() => { const game = snapshot.games.find(g => g.game === selected); if (game) void start(game); }}>带大家进入游戏</button></div>}
      <section className="party-chat"><h2>派对聊天</h2><div className="party-messages">{snapshot.chat.map(c => <p key={c.id}><b>{snapshot.members.find(m => m.id === c.memberId)?.name ?? "朋友"}</b>：{c.text}</p>)}</div><form onSubmit={e => { e.preventDefault(); void sendChat(); }}><input value={message} onChange={e => setMessage(e.target.value)} maxLength={300} placeholder="说点什么…" /><button>发送</button></form><div className="party-emotes">{["👍", "👏", "😂", "❤️", "😮", "🤔", "🎉", "🙋"].map((emoji, index) => <button key={emoji} onClick={() => void request("party:emote", { code, token, index })}>{emoji}</button>)}</div></section>
      <section className="party-scores"><h2>今晚累计</h2>{[...snapshot.members].sort((a, b) => b.points - a.points).map(m => <p key={m.id}>{m.name} <b>{m.points}</b></p>)}</section>
    </main>}
  </div>;
}
