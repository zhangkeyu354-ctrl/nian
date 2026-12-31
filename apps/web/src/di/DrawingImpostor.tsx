import { hasRoomInvitation, invitedRoomCode } from "../room-entry-intent.ts";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DiDialog } from "./Dialog.tsx";
import {
  INK_COLORS, INK_WIDTHS, type InkAction,
} from "../../../../packages/drawing-impostor/src/ink.ts";
import { legalSize, maxImpostors, type MatchView } from "../../../../packages/drawing-impostor/src/rules.ts";
import type { Chat, ReplayRound, RoomSettings, RoomSnapshot } from "../../../../packages/shared/src/di-protocol.ts";
import { diInvitation, isDILanOrigin, isDILoopbackPage } from "../../../../packages/shared/src/di-invite.ts";
import { SeatReclaimDialog } from "../SeatReclaimDialog.tsx";
import { getNickname, setNickname } from "../nickname.ts";
import { Avatar, Icon, Mascot, Medal } from "./Art.tsx";
import { diId, getLocal, setLocal, useDiRoom } from "./net.ts";
import { EmptyOps, Paper, StillPaper } from "./Paper.tsx";
import { diSound } from "./sound.ts";
import { Discussion, NightWaiting, useTallyReading } from "./Judging.tsx";
import "./di.css";
import "./atelier.css";
import "./mobile-paper.css";

const names = { ROLE: "秘密题卡", DRAW: "作画", VOTE: "讨论并投票", DAY: "公布白天票", NIGHT: "夜幕降临", DAWN: "夜间结果", RESULT: "结算" };
const roleName = (role: "crew" | "impostor" | null) => role === "impostor" ? "内鬼" : role === "crew" ? "船员" : "观众";
type Connection = ReturnType<typeof useDiRoom>;
type Actor = MatchView["actors"][number];
const timeCode = (seconds: number) => String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
function Clock({ serverNow, observedAt, since, until, testId = true }: {
  serverNow: number; observedAt: number; since: number; until: number | null; testId?: boolean;
}) {
  const [left, setLeft] = useState(0), [percent, setPercent] = useState(100);
  useLayoutEffect(() => {
    const tick = () => {
      const estimated = serverNow + Math.max(0, performance.now() - observedAt);
      const remain = until === null ? 0 : Math.max(0, until - estimated);
      setLeft(Math.ceil(remain / 1000));
      setPercent(until === null ? 100 : 100 * remain / Math.max(1, until - since));
    };
    tick();
    const t = window.setInterval(tick, 130);
    return () => window.clearInterval(t);
  }, [serverNow, observedAt, since, until]);
  return until !== null && <div className={"di-clock" + (left <= 10 ? " urgent" : "")} aria-label={"剩余 " + left + " 秒"}>
    <strong data-testid={testId ? "di-clock" : undefined}>{timeCode(left)}</strong><i aria-hidden="true"><b style={{ width: percent + "%" }}/></i>
  </div>;
}
function RulesCard({ close }: { close: () => void }) {
  return <DiDialog label="怎么玩" close={close}><div className="di-overlay" onClick={close}>
    <section className="di-dialog di-rules" onClick={e => e.stopPropagation()}>
      <div className="di-section-top"><div><span className="di-eyebrow">CLASSIC · 经典模式</span><h2>画里有鬼，怎么玩？</h2></div><button onClick={close}><Icon name="close"/>关闭</button></div>
      <ol>
        <li><strong>一起画。</strong> 船员看完整题；内鬼一开始就知道题目主题和几个汉字，作画过程中还会陆续多露字，要边看别人怎么画边猜。每个人都在自己的纸上动笔。</li>
        <li><strong>谁在装懂？</strong> 讨论时点画放大；「选为嫌疑人」才会预选。可以确认投出、改预选或跳过。到点会计入仍预选的一票。</li>
        <li><strong>夜里少一人。</strong> 白天同票或最高只有 1 票，不淘汰；夜里内鬼共同选择一个目标。其他人只收到结果。</li>
        <li><strong>开画册。</strong> 船员抓完内鬼则赢，内鬼达到存活半数则赢。退出舞台后可以观战；局后参赛者可以对照每一笔。</li>
      </ol>
      <p>网页版测试规则 · 3–12 位真人。离线会保留座位，时钟不暂停。游戏文字分为本桌和观众。房间语音或微信语音不会自动隔开，出局后不要给活人提示。</p>
      <button className="di-primary" onClick={close}><Icon name="check"/>回游戏</button>
    </section>
  </div></DiDialog>;
}
function Hint({ view, hidden }: { view: MatchView; hidden: boolean }) {
  if (hidden) return <strong className="di-hidden-hint">题目已隐藏</strong>;
  if (view.prompt) return <strong className="di-full-prompt" data-testid="di-prompt">{view.prompt}</strong>;
  if (!view.role && view.spectator) return <strong className="di-hidden-hint">正在观看这一桌</strong>;
  return <div className="di-hint-tiles" data-testid="di-masked-hint" aria-label={(view.theme ? "主题" + view.theme + "，" : "") + view.clue.map(x => x ?? "未知").join("、")}>
    {view.theme && <em className="di-hint-theme">{view.theme}</em>}
    {view.clue.map((g, i) => <span className={g ? "known" : ""} key={i}>{g ?? "＿"}</span>)}
  </div>;
}
function HelpText({ mode }: { mode: "lobby" | "ready" | "watch" }) {
  return <small>{mode === "ready" ? "所有在线朋友都准备好，房主才可以开局。" : mode === "watch" ? "看其他人的画不会投票，随时可以切回自己。" : "同桌的朋友各用一个浏览器打开邀请，不需要安装。"}</small>;
}
type Draft = { word: string; posting: boolean };
type ChatInput = Draft & { edit: (word: string) => void; send: () => void };
const emptyDraft: Draft = { word: "", posting: false };
const chatChannel = (view: MatchView) => view.phase === "RESULT" ? "lobby" : view.spectator ? "audience" : "table";
const chatLabels = { lobby: "房间聊天", audience: "观众聊天", table: "本桌聊天" } as const;

/** Drafts survive a closed drawer and brief tally transitions, but never move between seat, match or channel. */
function useChatInput(room: Connection, view: MatchView): ChatInput {
  const snapshot = room.snapshot!;
  const owner = JSON.stringify([snapshot.code, snapshot.me, view.match]);
  const channel: Chat["channel"] = chatChannel(view);
  const activeOwner = useRef(owner); activeOwner.current = owner;
  const [drafts, setDrafts] = useState<{ owner: string; lanes: Partial<Record<Chat["channel"], Draft>> }>({ owner, lanes: {} });
  const pending = useRef(new Set<string>());
  const entry = (drafts.owner === owner ? drafts.lanes[channel] : undefined) ?? emptyDraft;
  const key = owner + ":" + channel;
  function update(change: (prior: Draft) => Draft) {
    setDrafts(prev => {
      if (activeOwner.current !== owner) return prev;
      const lanes = prev.owner === owner ? prev.lanes : {};
      return { owner, lanes: { ...lanes, [channel]: change(lanes[channel] ?? emptyDraft) } };
    });
  }
  async function send() {
    const word = entry.word;
    if (!snapshot.me || !room.connected || !word.trim() || pending.current.has(key)) return;
    pending.current.add(key);
    update(prev => ({ ...prev, posting:true }));
    let delivered = false;
    try { delivered = await room.act({ type:"CHAT", text:word, channel }); }
    finally {
      pending.current.delete(key);
      update(prev => ({ word: delivered && word === prev.word ? "" : prev.word, posting:false }));
    }
  }
  return { ...entry, edit: word => update(prev => ({ ...prev, word })), send: () => void send() };
}

function ChatBox({ room, view, input, close, float = false }: { room: Connection; view: MatchView; input: ChatInput; close: () => void; float?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), composing = useRef(false), snap = room.snapshot!;
  const channel = chatLabels[chatChannel(view)];
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [snap.chat.length, channel]);
  return <aside className="di-chat" aria-label={channel}>
    <div className="di-section-top"><div><span className="di-eyebrow"><Icon name="chat" size={13}/> 分组对话</span><h3>{channel}</h3></div>
      <div className="di-chat-header-action">
        {float && view && <Clock serverNow={snap.serverNow} observedAt={room.observedAt} since={view.since} until={view.until} testId={false}/>}
        <button onClick={close}><Icon name="close" size={15}/>关闭</button>
      </div>
    </div>
    {view?.spectator && <p>观众发言不会传给还在作画的人。</p>}
    <div className="di-chat-messages" ref={ref} role="log">
      {!snap.chat.length && <p className="di-empty-text">这里还没人说话。</p>}
      {snap.chat.map(m => <p key={m.id}><b>{m.name}</b><span>{m.text}</span></p>)}
    </div>
    {snap.me ? <form className="di-chat-form" onSubmit={e => { e.preventDefault(); if (!composing.current) input.send(); }}>
      <input data-di-autofocus={float || undefined} aria-label="聊天消息" placeholder="说点什么…" value={input.word} maxLength={160}
        onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
        onKeyDown={e => { if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229 || composing.current)) e.preventDefault(); }}
        onChange={e => input.edit(e.target.value)}/>
      <button className="di-primary" disabled={!input.word.trim() || !room.connected || input.posting}>{input.posting ? "发送中" : "发送"}</button>
    </form> : <p>游客可看画，不能加入这场对话。</p>}
  </aside>;
}
function usePhoneChat() {
  const query = "(max-width: 740px)";
  const [phone, setPhone] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query), update = () => setPhone(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return phone;
}
function ChatDrawer({ room, view, input, close, returnTo }: { room: Connection; view: MatchView; input: ChatInput; close: () => void; returnTo: HTMLElement | null }) {
  const shell = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const vv = window.visualViewport, root = document.documentElement;
    const prior = root.style.overflow;
    root.style.overflow = "hidden";
    const update = () => {
      const node = shell.current;
      if (!node) return;
      node.style.setProperty("--di-vv-left", (vv?.offsetLeft ?? 0) + "px");
      node.style.setProperty("--di-vv-top", (vv?.offsetTop ?? 0) + "px");
      node.style.setProperty("--di-vv-width", (vv?.width ?? window.innerWidth) + "px");
      node.style.setProperty("--di-vv-height", (vv?.height ?? window.innerHeight) + "px");
    };
    update();
    window.addEventListener("resize", update);
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    return () => {
      root.style.overflow = prior;
      window.removeEventListener("resize", update);
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
    };
  }, []);
  return <DiDialog label="游戏聊天" close={close} returnTo={returnTo}>
    <div ref={shell} className="di-app di-float-chat" onPointerDown={e=>e.stopPropagation()}>
      <div aria-hidden="true" className="di-chat-scrim" onClick={close}/>
      <div className="di-chat-sheet">
        <span className="di-chat-grip" aria-hidden="true"/>
        <ChatBox room={room} view={view} input={input} close={close} float/>
      </div>
    </div>
  </DiDialog>;
}

function Entry({ room, rules }: { room: Connection; rules: () => void }) {
  const [name, setName] = useState(getNickname() || getLocal("di-name") || ""), [code, setCode] = useState(invitedRoomCode), [openRoom, setOpenRoom] = useState(false);
  const validName = name.trim().length > 0 && Array.from(name.trim()).length <= 14;
  return <main className="di-home">
    <header className="di-home-nav"><a href="/"><Icon name="back"/>大厅</a><span className={"di-connection-chip" + (room.connected ? " online" : "")} data-testid="di-connection">{room.connected ? "已连接" : "正在连接"}</span><button onClick={rules}><Icon name="rules"/>怎么玩</button></header>
    <section className="di-hero">
      <div className="di-intro">
        <span className="di-eyebrow di-tag">画画派对 · 3–12 人</span>
        <h1>画里<span>有鬼</span></h1>
        <p className="di-hook">有人画得可像了。<br/>可他根本没看到题。</p>
        <p className="di-blurb">一起画，偷偷看，再把画摊开。猜猜你桌上是谁在装懂？</p>
      </div>
      <div className="di-hero-art"><div className="di-roll">派对 / 01</div><Mascot/><span className="di-caption-stamp">画得越像，越可疑</span></div>
    </section>
    <div className="di-home-control">
      <form className="di-join-panel" onSubmit={e => {
        e.preventDefault(); if (!validName || hasRoomInvitation()) return; setNickname(name.trim()); setLocal("di-name", name.trim()); void room.create(name.trim(), { publicRoom: openRoom });
      }}>
        <label htmlFor="di-nickname">你的昵称</label><input id="di-nickname" value={name} onChange={e => setName(e.target.value)} onInput={e => setName(e.currentTarget.value)} maxLength={14} placeholder="给自己起个名字" required/>
        {!hasRoomInvitation() && <><label className="di-toggle"><input type="checkbox" checked={openRoom} onChange={e => setOpenRoom(e.target.checked)}/>公开招募房间</label>
        <button className="di-primary" disabled={!room.connected || !validName || room.entering}><Icon name="pen"/>创建画室<Icon name="arrow"/></button></>}
      </form>
      <form className="di-join-panel" onSubmit={e => { e.preventDefault(); if (validName) { setNickname(name.trim()); setLocal("di-name", name.trim()); } room.enter(code); }}>
        <label htmlFor="di-room-code">有朋友的房号？</label><input id="di-room-code" className="di-code-field" value={code} onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} placeholder="输入 6 位房号" autoCapitalize="characters" autoComplete="off" maxLength={6}/>
        <HelpText mode="lobby"/>
        <button className="di-secondary" disabled={!room.connected || code.length !== 6 || room.entering}><Icon name="arrow"/>进入画室</button>
      </form>
    </div>
    <section className="di-open-list">
      <div className="di-section-top"><div><span className="di-eyebrow">随便串个门</span><h2>公开画室</h2></div><button onClick={() => void room.refreshPublic()} disabled={!room.connected}>刷新房间</button></div>
      {!room.publicRooms.length && <p className="di-empty-text">现在没有公开房间。可以约朋友开一间自己的。</p>}
      {room.publicRooms.map(r => <button className="di-public-row" onClick={() => { if (validName) setLocal("di-name", name.trim()); room.enter(r.code); }} key={r.code}>
        <span><strong>{r.code}</strong><small>{r.online} 人在线 · {r.occupied}/{r.capacity} 已入座</small></span><b>{r.phase === "playing" ? "观战" : r.phase === "finished" ? "看一眼" : "加入"} <Icon name="arrow" size={17}/></b>
      </button>)}
    </section>
  </main>;
}
async function copyText(value: string) {
  if (navigator.clipboard?.writeText) try { await navigator.clipboard.writeText(value); return true; } catch { /* permission */ }
  return false;
}
function InviteFriend({ code }: { code: string }) {
  const site = new URL(location.href), local = isDILoopbackPage(site);
  const [origins, setOrigins] = useState<string[] | null>(null);
  const [choice, setChoice] = useState(0), [copied, setCopied] = useState<"code" | "invite" | "manual" | null>(null);
  useEffect(() => {
    if (!local) return;
    const controller = new AbortController();
    void fetch("/api/di/lan-invite", {signal:controller.signal, cache:"no-store"})
      .then(async res => res.ok ? await res.json() : {})
      .then(data => { if (!controller.signal.aborted) setOrigins(Array.isArray(data.origins) ? data.origins.filter(isDILanOrigin).slice(0, 8) : []); })
      .catch(() => { if (!controller.signal.aborted) setOrigins([]); });
    return () => controller.abort();
  }, [local]);
  const link = diInvitation(site, code, origins?.[choice]);
  const checking = local && origins === null;
  return <>
    <div className="di-actions">
      <button onClick={async () => setCopied(await copyText(code) ? "code" : null)}><Icon name="copy"/>复制房号</button>
      <button type="button" disabled={!link} aria-describedby={!link ? "di-invite-note" : undefined}
        onClick={async () => { if (link) setCopied(await copyText(link) ? "invite" : "manual"); }}><Icon name="arrow"/>邀请朋友</button>
    </div>
    {local && origins && origins.length > 1 && <label className="di-invite-origin" htmlFor="di-invite-origin">电脑有多个局域网地址，选同一 Wi-Fi 的网络
      <select id="di-invite-origin" value={choice} onChange={e => { setChoice(+e.target.value); setCopied(null); }}>
        {origins.map((origin,i) => <option key={origin} value={i}>{new URL(origin).host}</option>)}
      </select>
    </label>}
    {local && <p id="di-invite-note" className="di-copy-result">{checking ? "正在找可用的局域网地址…" : link ? "把链接发给同一 Wi-Fi 上的朋友。" : "未找到可分享的局域网地址。请用启动窗口显示的局域网入口和上方房号；不要转发 localhost。"}</p>}
    {copied === "manual" && link ? <div className="di-copy-result"><p>浏览器未自动复制。可长按或选中下面的链接复制。</p>
      <input className="di-copy-link" aria-label="邀请链接" readOnly value={link} onFocus={e => e.currentTarget.select()}/></div> :
      copied && <output className="di-copy-result" role="status">{copied === "invite" ? "邀请已复制" : "已复制房号"}</output>}
  </>;
}
function Lobby({ room, rules, onExit }: { room: Connection; rules: () => void; onExit: () => void }) {
  const s = room.snapshot!, me = s.seats.find(p => p.id === s.me), host = me?.id === s.hostId;
  const [name, setName] = useState(getNickname() || getLocal("di-name") || "");
  const [edit, setEdit] = useState("");
  const [waitingAck, setWaitingAck] = useState(false);
  const [profile, setProfile] = useState<{ name: string; style: number } | null>(null);
  const [kick, setKick] = useState<{ id: string; name: string } | null>(null);
  const pending = useRef(false);
  const online = s.seats.filter(p => p.online).length;
  const waiting = s.seats.filter(p => p.online && p.id !== s.hostId && !p.ready);
  const legal = legalSize(online, s.settings.impostors);
  const why = !legal ? online < 3 ? "至少还差 " + (3 - online) + " 人才能开始。" :
      "当前 " + online + " 人最多可选 " + maxImpostors(online) + " 名内鬼。" :
    waiting.length ? "在等 " + waiting.map(x => x.name).join("、") + " 准备。" : "人都到齐了，可以开画。";
  const update = (patch: Partial<RoomSettings>) => void room.act({ type: "SETTINGS", settings: patch });
  return <main className="di-lobby">
    <header className="di-home-nav">
      {!s.party && <button onClick={onExit}><Icon name="back"/>离开画室</button>}
      <span className="di-eyebrow">画里有鬼 · 经典</span>
      <button onClick={rules}><Icon name="rules"/>怎么玩</button>
    </header>
    <h1><Icon name="pen" size={30}/>你的画室</h1>
    <div className="di-lobby-grid">
      <div className="di-wait-column">
        <section className="di-room-members">
          <div className="di-section-top"><h2>谁来了？</h2><b>{online} / {s.settings.capacity} 人在线</b></div>
          <div className="di-seat-grid" data-size={s.seats.length}>
            {s.seats.map(p => <div key={p.id} className={"di-seat" + (p.online ? "" : " offline") + (p.ready ? " ready" : "")}>
              <Avatar style={p.style} size={38}/>{p.id===s.hostId && <span className="di-seat-crown" aria-hidden="true"><Icon name="crown" size={15}/></span>}<span><strong>{p.name}</strong><small>{p.id === s.hostId ? "房主" : p.online ? p.ready ? "已就绪" : "准备中" : "暂离"}</small></span>
              {host && !s.party && p.id !== s.me && <button className="di-seat-remove" aria-label={"移出 " + p.name} onClick={() => setKick(p)}><Icon name="close" size={15}/></button>}
            </div>)}
            {s.seats.length < s.settings.capacity && <div className="di-seat unclaimed"><span className="di-empty-seat">+</span><span><strong>等朋友</strong><small>分享给他们</small></span></div>}
          </div>
        </section>
        <section className="di-invite">
          <div className="di-section-top"><span className="di-eyebrow">画室号码</span><span className="di-badge">{s.party ? "房间专桌" : s.settings.publicRoom ? "公开" : "私人"}</span></div>
          <strong data-testid="di-code">{s.code}</strong>
          {s.party ? <p>邀请朋友先加入上方房间，游戏会自动为他们安排座位。</p> : <InviteFriend code={s.code}/>}
        </section>
        {me && !s.party && <div className="di-lobby-tools"><button onClick={() => setProfile({ name: me.name, style: me.style })}><Icon name="pen" size={16}/>编辑名字和头像</button></div>}
        {!s.me && !s.party && <form className="di-claim" onSubmit={e => { e.preventDefault(); setNickname(name.trim()); setLocal("di-name", name.trim()); void room.claim(name.trim()); }}>
          <label htmlFor="di-join-name">入座昵称</label><input id="di-join-name" value={name} onChange={e => setName(e.target.value)} onInput={e => setName(e.currentTarget.value)} maxLength={14} required placeholder="你的昵称"/>
          <button className="di-primary" disabled={room.reclaiming || !room.connected || !name.trim()}>{room.reclaiming ? "等房主确认" : "加入本桌"}</button>
        </form>}
      </div>
      <section className="di-settings">
        <div className="di-section-top"><div><span className="di-eyebrow">经典模式</span><h2>房间规则</h2></div><Icon name="rules" size={23}/></div>
        <p>一起画，找出不知道完整题目的人。</p>
        <div className="di-form-grid">
          <label>最多人数<select aria-label="最多人数" value={s.settings.capacity} disabled={!host} onChange={e => {
            const capacity = +e.target.value; update({ capacity, impostors: Math.min(s.settings.impostors, maxImpostors(capacity)) });
          }}>{Array.from({ length: 10 }, (_, i) => i + 3).filter(n => n >= s.seats.length).map(n => <option key={n} value={n}>{n} 人</option>)}</select></label>
          <label>内鬼人数<select aria-label="内鬼人数" value={s.settings.impostors} disabled={!host} onChange={e => update({ impostors: +e.target.value })}>
            {Array.from({ length: maxImpostors(s.settings.capacity) }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n} 名</option>)}</select></label>
          <label>画画时间<select aria-label="画画时间" value={s.settings.draw} disabled={!host} onChange={e => update({ draw: +e.target.value })}>{[30, 45, 60, 75, 90, 120, 150].map(n => <option key={n} value={n}>{n} 秒</option>)}</select></label>
          <label>讨论与投票<select aria-label="讨论与投票" value={s.settings.vote} disabled={!host} onChange={e => update({ vote: +e.target.value })}>{[20, 30, 45, 60, 90].map(n => <option key={n} value={n}>{n} 秒</option>)}</select></label>
          <label>夜间时间<select aria-label="夜间时间" value={s.settings.night} disabled={!host} onChange={e => update({ night: +e.target.value })}>{[8, 10, 15, 20, 30, 45].map(n => <option key={n} value={n}>{n} 秒</option>)}</select></label>
          <label>亮明身份<select aria-label="亮明身份" value={s.settings.reveal} disabled={!host} onChange={e => update({ reveal: e.target.value as RoomSettings["reveal"] })}><option value="end">整局结束才揭晓</option><option value="immediate">淘汰时揭晓</option></select></label>
          <label>题从哪来<select aria-label="题从哪来" value={s.settings.prompts} disabled={!host} onChange={e => update({ prompts: e.target.value as RoomSettings["prompts"] })}><option value="pack">从题库抽取</option><option value="friends">朋友出题优先</option></select></label>
          {s.promptPacks.length > 0 && <label>主题题包<select aria-label="主题题包" value={s.settings.pack ?? ""} disabled={!host} onChange={e => update({ pack: e.target.value })}><option value="">全部混合 · {s.promptPacks.reduce((n,p)=>n+p.size,0)} 题</option>{s.promptPacks.map(p => <option key={p.name} value={p.name}>{p.name} · {p.size}</option>)}</select></label>}
          {!s.party && <label>房间可见性<select aria-label="房间可见性" value={s.settings.publicRoom ? "yes" : "no"} disabled={!host} onChange={e => update({ publicRoom: e.target.value === "yes" })}><option value="no">私人</option><option value="yes">公开</option></select></label>}
        </div>
        {s.testPack && <p className="di-test-label">测试题库：当前为联机验证用原创题，最终题库另行审核。</p>}
        {s.settings.prompts === "friends" && s.me && <form className="di-prompt-form" onSubmit={async e => { e.preventDefault(); if (await room.act({ type: "PROMPT", text: edit })) setEdit(""); }}>
          <label htmlFor="di-author">{me?.suppliedPrompt ? "已密交本局题目 · 可以换一题" : "写一道自己的题（4–12 个汉字）"}</label>
          <div><input id="di-author" placeholder="例如：猫咪吃西瓜" value={edit} onChange={e => setEdit(e.target.value)} maxLength={12}/><button disabled={!edit.trim()}>密交题目</button></div>
          {me?.suppliedPrompt && <button type="button" onClick={() => void room.act({ type: "PROMPT", text: "" })}>撤回我写的题</button>}
        </form>}
        <div className="di-lobby-footer">
          <small role="status">{why}</small>
          {me && (host ? <button className="di-primary" disabled={!room.connected || !legal || !!waiting.length || waitingAck}
            onClick={async () => { if (pending.current) return; pending.current = true; setWaitingAck(true); try { await room.act({ type: "START" }); } finally { pending.current = false; setWaitingAck(false); } }}><Icon name="arrow"/>{waitingAck ? "正在发牌…" : "开始游戏"}</button> :
            <button className={me.ready ? "di-secondary" : "di-primary"} disabled={!room.connected || waitingAck} onClick={async () => { setWaitingAck(true); try { await room.act({ type: "READY", ready: !me.ready }); } finally { setWaitingAck(false); } }}><Icon name={me.ready ? "undo" : "check"}/>{waitingAck ? "正在确认…" : me.ready ? "取消准备" : "我准备好了"}</button>)}
        </div>
      </section>
    </div>
    {profile && <DiDialog label="编辑名字和头像" close={() => setProfile(null)}><div className="di-overlay" onClick={() => setProfile(null)}><form className="di-dialog di-profile" onClick={e => e.stopPropagation()} onSubmit={async e => {
      e.preventDefault();
      if (await room.act({ type: "PROFILE", ...profile })) { setNickname(profile.name); setLocal("di-name", profile.name); setProfile(null); }
    }}>
      <div className="di-section-top"><h2>做一张名牌</h2><button type="button" onClick={() => setProfile(null)}><Icon name="close"/>关闭</button></div>
      <label>昵称<input value={profile.name} onChange={e => setProfile({ ...profile, name: e.target.value })} maxLength={16} required/></label>
      <div className="di-profile-palette">{Array.from({ length: 12 }, (_, i) => <button type="button" className={profile.style === i ? "chosen" : ""} key={i} aria-label={"头像 " + (i + 1)} aria-pressed={profile.style === i} onClick={() => setProfile({ ...profile, style: i })}><Avatar style={i}/></button>)}</div>
      <button className="di-primary" disabled={!profile.name.trim()}>确认名牌</button>
    </form></div></DiDialog>}
    {kick && <DiDialog label="移出玩家" alert close={() => setKick(null)}><div className="di-overlay" onClick={() => setKick(null)}><section className="di-dialog di-small-dialog" onClick={e => e.stopPropagation()}>
      <h2>移出「{kick.name}」？</h2><p>他会离开这间画室，位子空出来。</p>
      <div className="di-actions"><button onClick={() => setKick(null)}>不移出</button><button className="di-danger" onClick={async () => { if (await room.act({ type: "KICK", seat: kick.id })) setKick(null); }}>确认移出</button></div>
    </section></div></DiDialog>}
  </main>;
}
function GalleryCard({ actor, self, ops, peek, setVote, picked = false, disabled = false, count, friend = false }: {
  actor: Actor; self?: boolean; ops?: InkAction[]; peek?: React.MouseEventHandler<HTMLButtonElement>; setVote?: () => void; picked?: boolean; disabled?: boolean; count?: number; friend?: boolean;
}) {
  return <article className={"di-gallery-card" + (picked ? " picked" : "") + (actor.out ? " eliminated" : "")}>
    <header><Avatar style={actor.style} size={29}/><strong>{actor.name}{self && <small>（你）</small>}</strong>
      {friend && <span className="di-mate">同伴</span>}
      {actor.role && <span className={"di-role " + actor.role}>{roleName(actor.role)}</span>}
      {peek && <span className="di-paper-lens" aria-hidden="true"><Icon name="zoom" size={15}/></span>}
    </header>
    {peek ? <button type="button" className="di-zoom-paper" aria-label={"放大 " + actor.name + " 的画"} onClick={peek}>
      <StillPaper ops={ops} label={actor.name + " 的画纸"}/>
    </button> : <StillPaper ops={ops} label={actor.name + " 的画纸"}/>}
    {actor.out && <span className="di-out-stamp">{actor.out.method === "vote" ? "已被投出" : "夜间出局"}</span>}
    {setVote && <button className="di-card-select" aria-label={"选择 " + actor.name + " 为嫌疑人"} aria-pressed={picked} disabled={disabled} onClick={setVote}>
      <Icon name={picked ? "check" : "vote"} size={16}/>{picked ? "已预选" : "选为嫌疑人"}
    </button>}
    {typeof count === "number" && <b className="di-vote-dot">{count} 票</b>}
  </article>;
}
function Toolbox({ pen, setPen, color, setColor, width, setWidth, blocked, undo, wipe }: {
  pen: "brush" | "eraser" | "fill"; setPen: (p: "brush" | "eraser" | "fill") => void; color: string; setColor: (c: string) => void;
  width: number; setWidth: (n: number) => void; blocked: boolean; undo: () => void; wipe: React.MouseEventHandler<HTMLButtonElement>;
}) {
  const touchUndo = useRef<{ id: number; x: number; y: number } | null>(null);
  const undoClock = useRef(0), fallbackUsed = useRef(-1000);
  useEffect(() => () => window.clearTimeout(undoClock.current), []);
  const clearUndoClock = () => { window.clearTimeout(undoClock.current); undoClock.current = 0; };
  function undoClick(e: React.MouseEvent<HTMLButtonElement>) {
    clearUndoClock();
    // The same touch's delayed compatibility click must not undo a second stroke.
    if (e.detail > 0 && fallbackUsed.current > performance.now() - 470) return;
    undo();
  }
  function undoTouchEnd(e: React.PointerEvent<HTMLButtonElement>) {
    const start = touchUndo.current;
    touchUndo.current = null;
    if (blocked || e.pointerType !== "touch" || !start || start.id !== e.pointerId ||
      Math.hypot(e.clientX-start.x,e.clientY-start.y) > 12) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    clearUndoClock();
    // Some touch hosts drop the compatibility click after a canvas gesture. Let the usual
    // click win first, otherwise commit exactly one stationary, in-bounds touch release.
    undoClock.current = window.setTimeout(() => {
      undoClock.current = 0;
      fallbackUsed.current = performance.now();
      undo();
    }, 85);
  }
  return <div className="di-toolbox" aria-label="画具">
    <div className="di-tool-line">
      <div className="di-pen-group">
        {([["brush", "pen", "画笔"], ["eraser", "eraser", "橡皮"], ["fill", "fill", "填色"]] as const).map(([p, icon, name]) =>
          <button key={p} className={pen === p ? "chosen" : ""} aria-pressed={pen === p} title={name} aria-label={name} onClick={() => setPen(p)}><Icon name={icon} size={18}/><span>{name}</span><kbd aria-hidden="true">{p==="brush"?"P":p==="eraser"?"E":"F"}</kbd></button>)}
      </div>
      <div className="di-width-group" aria-label="笔粗" style={{"--di-tip":pen==="eraser"?"#877990":color} as React.CSSProperties}>{INK_WIDTHS.map((w, i) => <button key={w} className={width === w ? "chosen" : ""} aria-pressed={width === w} aria-label={["细笔", "中笔", "粗笔"][i]} onClick={() => setWidth(w)}><i style={{ width: 5 + i * 4, height: 5 + i * 4 }}/></button>)}</div>
      <button onClick={undoClick} disabled={blocked} aria-label="撤销上一笔"
        onPointerDown={e=>{if(e.pointerType==="touch") { fallbackUsed.current=-1000; touchUndo.current={id:e.pointerId,x:e.clientX,y:e.clientY}; }}} onPointerUp={undoTouchEnd}
        onPointerCancel={()=>{touchUndo.current=null;clearUndoClock();}}><Icon name="undo"/><span>撤销</span></button>
      <button onClick={wipe} disabled={blocked} className="di-wipe" aria-label="清空画纸"><Icon name="clear"/><span>清空</span></button>
    </div>
    <div className="di-swatches" aria-label="颜色">
      {INK_COLORS.map((c, i) => <button key={c} className={c === color ? "active" : ""} style={{ "--ink": c } as React.CSSProperties}
        aria-label={["墨黑", "奶白", "莓果红", "焦橙", "蜡黄", "叶绿", "湖绿", "靛蓝", "薰衣草", "栗棕", "粉红"][i]}
        aria-pressed={c === color} onClick={() => setColor(c)}>{c === color && <Icon name="check" size={15}/>}</button>)}
      <label className="di-mix" title="调色"><input type="color" aria-label="自定义颜色" value={color} onChange={e => setColor(e.target.value)}/><span>＋</span></label>
    </div>
  </div>;
}
function Table({ room, sound, toggleSound, rules, exit }: { room: Connection; sound: boolean; toggleSound: () => void; rules: () => void; exit: () => void }) {
  const s = room.snapshot!, v = s.view!, me = v.actors.find(a => a.id === s.me);
  const playable = !!me && !v.spectator;
  const reading = useTallyReading({ view:v, serverNow:s.serverNow, observedAt:room.observedAt, connected:room.connected, sound });
  const tallyStillReading = v.phase === "DAY" && !reading.resolved;
  const awaitingOwnVerdict = !!s.me && tallyStillReading && v.day?.seat === s.me;
  const displayAlive = v.alive + (tallyStillReading && v.day?.seat ? 1 : 0);
  // The server already moved this seat into the spectator ACL. Only the visible reveal waits for the stamp.
  const headingView = awaitingOwnVerdict
    ? { ...v, spectator:false, prompt:v.role === "impostor" ? null : v.prompt }
    : v;

  const [watch, setWatch] = useState<string|null>(null), [zoom, setZoom] = useState<string|null>(null);
  const [allDrawings, setAllDrawings] = useState(false);
  const atlasAnchor = useRef<HTMLButtonElement>(null), zoomAnchor = useRef<HTMLButtonElement>(null), wipeAnchor = useRef<HTMLButtonElement>(null);
  const lastLook = useRef<string|null>(null);
  const [chat, setChat] = useState(false), [conceal, setConceal] = useState(false), [wipe, setWipe] = useState(false);
  const phoneChat = usePhoneChat(), table = useRef<HTMLElement>(null), talk = useRef<HTMLButtonElement>(null);
  const closeChat = () => { setChat(false); if (!phoneChat) talk.current?.focus({ preventScroll: true }); };
  const [pen, setPen] = useState<"brush"|"eraser"|"fill">("brush"), [color, setColor] = useState(INK_COLORS[0]!), [width, setWidth] = useState<number>(INK_WIDTHS[1]);
  const [replayOpen, setReplayOpen] = useState(false);
  const [sendingVote, setSendingVote] = useState(false), votePending = useRef(false);
  const lastPhase = useRef(v.phase);
  const useWatch = v.actors.find(a => a.id === watch);
  const focus = v.actors.find(a => a.id === zoom);
  const edit = playable && v.phase === "DRAW" && !useWatch;
  const phaseDark = ["NIGHT", "RESULT", "ROLE"].includes(v.phase) && !replayOpen;
  const tablePaper = (id?: string | null) => id ? room.book[id]?.ops ?? EmptyOps : EmptyOps;
  const votes = v.selected;
  const ghost = playable && v.role === "impostor";
  const nightTargets = v.actors.filter(a => !a.out && a.id !== s.me && !v.team.includes(a.id));
  const isAlly = (id: string) => ghost && v.team.includes(id);
  useLayoutEffect(() => {
    const frame = table.current?.closest<HTMLElement>(".party-game-frame");
    // Keep the scroll position through the vote -> tally transition, which is the same evidence table.
    if (lastPhase.current === "VOTE" && v.phase === "DAY") return;
    if (frame) frame.scrollTop = 0;
    else window.scrollTo(0, 0);
  }, [v.scope, replayOpen]);
  useLayoutEffect(() => {
    const main = table.current, frame = main?.closest<HTMLElement>(".party-game-frame");
    if (!main || !frame) return;
    const measure = () => main.style.setProperty("--di-frame-height", frame.clientHeight + "px");
    const disclosure = frame.closest(".party-shell")?.querySelector<HTMLDetailsElement>(".di-party-quick-rules details");
    if (disclosure) disclosure.open = false;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [s.party]);
  const pick = async (id: string | null, lock: boolean) => {
    if (votePending.current) return;
    votePending.current = true; setSendingVote(true);
    diSound(sound, "tap");
    try { if (await room.act({ type: "SELECT", target: id, lock }) && lock) diSound(sound, "vote"); }
    finally { votePending.current = false; setSendingVote(false); }
  };
  function tool(p: typeof pen) { diSound(sound, "tap"); setPen(p); }
  function mixed(c: string) { diSound(sound, "tap"); setColor(c); if (pen === "eraser") setPen("brush"); }
  const modalOpen = () => !!document.querySelector("dialog[open], .di-app [aria-modal=true], .party-voice-sheet[aria-modal=true]");
  const undo = () => {
    if (modalOpen()) return;
    diSound(sound, "tap"); room.submitInk({ type: "undo", id: diId() });
  };
  useEffect(() => {
    if (!(lastPhase.current === "VOTE" && v.phase === "DAY")) setZoom(null);
    setWatch(null); setWipe(false); setAllDrawings(false);
  }, [v.match, v.round, v.phase]);
  useEffect(() => { lastLook.current = null; }, [v.match, v.round]);
  useEffect(() => {
    if (lastPhase.current !== v.phase) {
      if (v.phase === "NIGHT") diSound(sound, "night");
      if (v.phase === "DAWN") diSound(sound, "dawn");
      if (v.phase === "RESULT") diSound(sound, "win");
    }
    lastPhase.current = v.phase;
  }, [v.phase, sound]);
  useEffect(() => { setReplayOpen(false); }, [v.match]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || modalOpen() ||
        (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable],.di-chat"))) return;
      if (e.key === "Escape") { setWatch(null); return; }
      if (!edit || !room.connected) return;
      const key = e.key.toLowerCase();
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (key === "p") tool("brush");
        if (key === "e") tool("eraser");
        if (key === "f") tool("fill");
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && key === "z") { e.preventDefault(); undo(); }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [edit, room.connected, sound, v.scope]);
  const selectWatch = (actor: Actor) => {
    diSound(sound, "tap");
    if (actor.id !== s.me) lastLook.current = actor.id;
    setWatch(actor.id === s.me ? null : actor.id);
  };
  const zoomDrawing = (id: string, trigger?: HTMLButtonElement) => {
    zoomAnchor.current = trigger ?? null;
    if (id !== s.me) lastLook.current = id;
    diSound(sound, "tap"); setZoom(id);
  };
  const stageName = useWatch ? useWatch.name + " 的画" : me && playable ? "我的画纸" : "现场画纸";
  const stage = !useWatch && !playable ? v.actors.find(x => !x.out) ?? me : useWatch;
  const chatInput = useChatInput(room,v);
  const chatPanel = chat && !tallyStillReading && !phoneChat && <ChatBox room={room} view={v} input={chatInput} close={closeChat}/>;
  const chatLayer = chat && !tallyStillReading && phoneChat && <ChatDrawer room={room} view={v} input={chatInput} close={closeChat} returnTo={talk.current}/>;
  const [avatarPage, setAvatarPage] = useState(0);
  const swipeAvatars = useRef<{x:number,y:number} | null>(null);
  const suppressAvatarTap = useRef(0);
  const [fitPaper, setFitPaper] = useState(false);
  const [paperPan, setPaperPan] = useState(50);
  const pageTotal = Math.max(1, Math.ceil(v.actors.length / 5));
  const page = Math.min(avatarPage, pageTotal - 1);
  const pageActors = v.actors.slice(page * 5, (page + 1) * 5);
  const remaining = Math.max(0, v.actors.length - (page + 1) * 5);
  const movePage = (next:number) => setAvatarPage(Math.max(0, Math.min(next, pageTotal - 1)));
  const returnPaper = () => {
    setWatch(null);
    const own = v.actors.findIndex(a => a.id === s.me);
    if (own >= 0) movePage(Math.floor(own/5));
  };
  const avatarStrip = v.phase === "DRAW" && <div className="di-player-rail" role="group" aria-label="切换在看的画"
    onKeyDown={e => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); movePage(page + (e.key==="ArrowRight"?1:-1)); } }}>
    <div className="di-mobile-avatars"
      onTouchStart={e => {suppressAvatarTap.current = 0; swipeAvatars.current = e.touches.length === 1 ? {x:e.touches[0]!.clientX,y:e.touches[0]!.clientY}:null}}
      onTouchCancel={() => {swipeAvatars.current = null}}
      onTouchEnd={e => {
        const from = swipeAvatars.current, touch = e.changedTouches[0];
        swipeAvatars.current = null;
        if (!from || !touch) return;
        const dx = touch.clientX-from.x;
        if (Math.abs(dx)>32 && Math.abs(dx)>Math.abs(touch.clientY-from.y)*1.3) {
          suppressAvatarTap.current = Date.now()+350;
          movePage(page + (dx<0?1:-1));
        } else if (Math.abs(dx)<11 && Math.abs(touch.clientY-from.y)<11) {
          // Do not depend on a compatibility click after a touch swipe.
          // Only accept touch-up within the same avatar; keep click for mouse/keyboard.
          const start = e.target instanceof Element ? e.target.closest("button[data-testid]") : null;
          const end = document.elementFromPoint(touch.clientX,touch.clientY)?.closest("button[data-testid]");
          const picked = start && start === end && pageActors.find(a => start.getAttribute("data-testid") === "di-watch-"+a.id);
          if (picked) {
            suppressAvatarTap.current = Date.now()+350;
            selectWatch(picked);
          }
        }
      }}>
    {pageActors.map(a => <button key={a.id} className={((useWatch?.id ?? me?.id) === a.id ? "active " : "") + (isAlly(a.id) ? "ally" : "")}
      data-testid={"di-watch-" + a.id} aria-label={a.id === s.me ? "切回我的画板" : "查看 " + a.name + " 的画"}
      aria-description={isAlly(a.id) ? "内鬼同伴" : undefined} aria-pressed={(useWatch?.id ?? me?.id) === a.id} onClick={e => { if (e.detail===0 || Date.now()>=suppressAvatarTap.current) selectWatch(a); }}>
      <Avatar style={a.style} size={39}/><span>{a.id === s.me ? "自己" : a.name}</span>
      {a.out ? <i className="di-rail-out" aria-label="已出局"/> : tablePaper(a.id).length > 0 && <i className="di-rail-drew" aria-label="已落笔"/>}
      {isAlly(a.id) && <small className="di-avatar-ally" aria-hidden="true">同伴</small>}
    </button>)}
    </div>
    {pageTotal>1 && <div className="di-player-pages">
      <button type="button" onClick={() => movePage(page-1)} disabled={page===0} aria-label="上一页头像">‹</button>
      <span aria-live="polite">{page*5+1}–{page*5+pageActors.length} / {v.actors.length} 人</span>
      <button type="button" onClick={() => movePage(page+1)} disabled={remaining===0} aria-label={remaining ? "下一页头像，还有 "+ remaining +" 人" : "下一页头像"}>{remaining ? "还有 "+remaining+" 人 ›" : "末页"}</button>
    </div>}
  </div>;
  const exitText = s.party ? "回房间请用上方的按钮。" : "你的座位仍可从这个房号返回，时钟不会暂停。";
  return <main ref={table} className={"di-table" + (phaseDark ? " dark" : "") + (replayOpen ? " di-archive-review" : "")} data-phase={v.phase.toLowerCase()}>
    {!replayOpen && <div className="di-header-dock"><header className="di-top">
      <div className="di-top-prompt"><small>{headingView.role && !headingView.spectator ? "你的秘密题卡 · " + roleName(headingView.role) : "观战 · " + s.code}</small><Hint view={headingView} hidden={conceal}/></div>
      <div className="di-top-main"><span className="di-phase-tag"><Icon name={v.phase === "DRAW" ? "pen" : v.phase === "NIGHT" ? "moon" : "vote"} size={17}/>{names[v.phase]}</span><Clock serverNow={s.serverNow} observedAt={room.observedAt} since={v.since} until={v.until}/></div>
      <div className="di-top-other"><span className="di-round-tag">第 {v.round} 轮<span> · {displayAlive} 人在场</span></span>
        <button ref={talk} className={chat ? "active" : ""} aria-haspopup={phoneChat ? "dialog" : undefined} aria-expanded={chat && !tallyStillReading} disabled={tallyStillReading} onClick={() => setChat(c => !c)}><Icon name="chat" size={17}/><span>聊天</span></button>
        <details className="di-menu"><summary><Icon name="more" size={17}/>菜单</summary>
          <div><button onClick={rules}><Icon name="rules"/>玩法说明</button><button onClick={() => setConceal(h => !h)}><Icon name="eye"/>{conceal ? "显示题目" : "隐藏题目"}</button>
            <button onClick={toggleSound}><Icon name={sound ? "sound" : "mute"}/>{sound ? "关掉音效" : "打开音效"}</button>
            {!s.party && <button onClick={exit}><Icon name="back"/>离开画室</button>}
          </div>
        </details>
      </div>
    </header>{avatarStrip}</div>}
    {v.phase === "ROLE" && <section className={"di-scene di-role-scene " + (ghost ? "ghost" : "")}>
      <span className="di-eyebrow">这张卡只有你能看见</span>
      <Mascot kind={ghost ? "night" : "brush"}/>
      <h1 data-testid="di-role">{roleName(v.role)}</h1>
      <div className="di-private-prompt"><Hint view={v} hidden={conceal}/></div>
      {ghost && v.team.length > 0 && <ul className="di-role-team" aria-label="你的内鬼同伴">
        {v.actors.filter(a=>isAlly(a.id)).map(a=><li key={a.id}><Avatar style={a.style} size={28}/><b>{a.name}</b><span>同伴</span></li>)}
      </ul>}
      <p>{ghost ? "先看旁边别人画了什么，再装作你也知道。" : playable ? "画出题目，又别把所有线索送给内鬼。" : "你可以看到画作，但这一轮不参与投票。"}</p>
      {playable && <button className="di-primary" disabled={v.approved || !room.connected} onClick={() => void room.act({ type: "ACK_PHASE" })}><Icon name="check"/>{v.approved ? "已看完，等其他人" : "我知道了"}</button>}
    </section>}
    {v.phase === "DRAW" && <div className={"di-drawing-layout" + (chat && !phoneChat ? " chat-open" : "")}>
      <section className="di-main-board">
        <div className="di-stage-caption"><div>
          <h2>{useWatch && <Avatar style={useWatch.style} size={24}/>}{stageName}{useWatch && isAlly(useWatch.id) && <span className="di-mate di-stage-ally" aria-label="内鬼同伴">同伴</span>}</h2>
        </div>
          {useWatch && me ? <span className="di-watch-actions"><button onClick={e => zoomDrawing(useWatch.id,e.currentTarget)} aria-label="查看放大画纸"><Icon name="zoom"/></button><button onClick={returnPaper}><Icon name="back"/>回我的画板</button></span> :
            playable ? <span className={"di-live" + (room.connected && !room.optimism.length ? "" : " syncing")}><i/>{!room.connected ? "未连线" : room.inkStatus ? "画纸已满" : room.optimism.length ? "同步中" : "实时画室"}</span> : <span className="di-badge">观战中</span>}
        </div>
        {playable && !useWatch && <div className="di-paper-nav">
          <button type="button" aria-pressed={fitPaper} onClick={() => setFitPaper(f => !f)}>{fitPaper ? "放大画纸" : "查看全图"}</button>
          {!fitPaper && <label><span>左右移纸</span><input aria-label="左右移纸" type="range" min={0} max={100} value={paperPan}
            onChange={e => setPaperPan(+e.target.value)}/></label>}
        </div>}
        <div className={"di-own-frame" + (playable && !useWatch && !fitPaper ? " di-expanded-paper" : "")}
          style={{"--di-pan":paperPan / 100} as React.CSSProperties}>
          <div className="di-paper-viewport">
          <div className="di-board-mat">
            {edit && room.connected && !tablePaper(s.me).length && !room.optimism.length && <span aria-hidden="true" className="di-start-sketch"><Icon name="pen" size={30}/>在这里画</span>}
            {stage ? <StillPaper ops={tablePaper(stage.id)} label={stage.name + " 的实时画纸"}/> :
              <Paper key={v.match + ":" + v.round} ops={tablePaper(s.me)} local={room.optimism}
                label="我的画纸" editable={edit} blocked={!room.connected || !!room.inkStatus} pen={pen} color={color} width={width} submit={room.submitInk}/>}
          </div>
          </div>
          {v.actors.find(a => a.id === (stage?.id ?? s.me))?.out && <span className="di-own-stamp">已出局 · 观战中</span>}
        </div>
        {playable && !useWatch ? <Toolbox pen={pen} setPen={tool} color={color} setColor={mixed} width={width} setWidth={setWidth}
          blocked={!room.connected || !!room.inkStatus || (!tablePaper(s.me).length && !room.optimism.length)} undo={undo} wipe={e => { wipeAnchor.current=e.currentTarget; setWipe(true); }}/> :
          <div className="di-read-only-bar"><Icon name="eye" size={16}/>{useWatch ? "这里只看，不会改动对方的画，也不会替你投票。" : "观战只看画。房间语音或微信语音不分组，出局后不要给活人提示。"}</div>}
        {playable && v.role === "crew" && !conceal && <div className="di-clue-note"><Icon name="eye" size={15}/>内鬼已看到：{v.theme ? "【" + v.theme + "】" : ""}{v.clue.map(g => g ?? "＿").join(" ")}</div>}
        {playable && !useWatch && <div className="di-rail-help"><Icon name="eye" size={17}/>点上方头像，看看朋友的画</div>}
      </section>
      <section className="di-watching" aria-label="朋友的实时画作">
        <div className="di-section-top"><div><h2>朋友的画 <span className="di-friend-number">{v.actors.filter(a => a.id!==s.me).length}</span></h2></div>
          <button className="di-all-trigger" type="button" onClick={e=>{ atlasAnchor.current=e.currentTarget; setAllDrawings(true); }}><Icon name="grid" size={16}/>全部画作</button>
        </div>
        <p>点一幅画，放大看看。</p>
        <div className={"di-gallery-di" + (v.actors.length >= 8 ? " roomy" : "")} data-count={v.actors.filter(a=>a.id!==s.me).length}>
          {v.actors.filter(a => a.id !== s.me).map(a => <GalleryCard key={a.id} actor={a} ops={tablePaper(a.id)}
            friend={isAlly(a.id)} peek={e => zoomDrawing(a.id,e.currentTarget)} picked={a.id === zoom}/>)}
        </div>
      </section>
      {chatPanel}
    </div>}
    {(v.phase === "VOTE" || v.phase === "DAY" || v.phase === "DAWN") &&
      <div className={"di-voting-layout"+(chatPanel?" chat-open":"")}>
        <Discussion key={v.match+":"+v.round} view={v} self={s.me} book={tablePaper}
          reading={reading} connected={room.connected} sendingVote={sendingVote}
          sound={sound} lastLook={lastLook.current} onZoom={zoomDrawing} onPick={(id, lock)=>void pick(id,lock)}
          onContinue={()=>void room.act({ type: "ACK_PHASE" })}/>
        {chatPanel}
      </div>}
    {v.phase === "NIGHT" && (ghost ? <section className="di-scene di-night-scene">
      <Mascot kind="night"/><span className="di-eyebrow">回合 {v.round} · 内鬼密议</span><h1>在暗处作决定</h1>
      <p id="di-night-ballot-hint" role="status" data-testid="di-night-ballot-hint">{votes?.locked
        ? votes.target ? "已锁定当前选择。" : "已锁定跳过。"
        : "只预选、不确认，到时也会计入夜间投票。"}</p>
      <div className="di-night-options" aria-label="夜间目标">
        {nightTargets.map(a => <button key={a.id} aria-label={"夜间选择 " + a.name} aria-pressed={a.id === votes?.target} className={a.id === votes?.target ? "chosen" : ""}
          disabled={votes?.locked || !room.connected || sendingVote} onClick={() => pick(a.id, false)}><Avatar size={37} style={a.style}/><strong>{a.name}</strong></button>)}
      </div>
      <div className="di-actions"><button disabled={votes?.locked || !room.connected || sendingVote} onClick={() => pick(null, true)}>今晚跳过</button><button className="di-primary" aria-describedby="di-night-ballot-hint" disabled={!votes?.target || votes.locked || !room.connected || sendingVote} onClick={() => pick(votes?.target ?? null, true)}><Icon name="moon"/>{sendingVote ? "确认中…" : votes?.locked ? "已锁定" : "确认目标"}</button></div>
    </section> : <NightWaiting view={v}/>)}
    {v.phase === "RESULT" && (replayOpen ? <Replay room={room} onClose={() => setReplayOpen(false)} sound={sound}/> :
      <section className="di-scene di-finale">
        <span className="di-eyebrow">对局揭晓 · {v.round} 轮</span><h1 data-testid="di-winner">{v.winner === "crew" ? "船员获胜" : v.winner === "impostor" ? "内鬼获胜" : "本桌平局"}</h1>
        <Mascot kind="award"/>
        <p>{v.winner === "crew" ? "最后一名内鬼被大家找到了。" : v.winner === "impostor" ? "内鬼已经占了在场人数的一半。" : "本桌未能再淘汰玩家，结束这一局。"}</p>
        <div className="di-actions di-finale-actions">
          {me && <button className="di-primary" onClick={() => { setChat(false); setReplayOpen(true); }}><Icon name="paper"/>翻开整局画册</button>}
          {!s.party && s.hostId === s.me && <button onClick={() => void room.act({ type: "REMATCH" })}><Icon name="undo"/>原房号再来一局</button>}
          {!s.party && <button onClick={exit}><Icon name="back"/>离开画室</button>}
        </div>
        <div className="di-final-avatars">{v.actors.map(a => <article key={a.id} data-role={a.role} data-self={a.id===s.me}><Avatar style={a.style} size={43}/><strong>{a.name}</strong><span className={"di-role " + (a.role ?? "")}>{roleName(a.role ?? null)}</span></article>)}</div>
        {s.awards && Object.values(s.awards).some(Boolean) && <section className="di-awards"><h2>今晚的颁奖</h2>
          <div>{([["hunter", "火眼金睛", "次投中内鬼"], ["blamed", "最大嫌疑船员", "票被误认"], ["unnoticed", "悄悄混过去", "轮没人投"]] as const).map(([type, title, tail]) => {
            const a = s.awards?.[type];
            return a && <article key={type}><Medal kind={type}/><h3>{title}</h3><strong>{a.name}</strong><small>{a.value} {tail}</small></article>;
          })}</div>
        </section>}
        {s.party && <p>{exitText}</p>}
      </section>)}
    {chatPanel && !["DRAW","VOTE","DAY","DAWN"].includes(v.phase) && !replayOpen && <div className="di-chat-bottom">{chatPanel}</div>}
    {chatLayer}
    {allDrawings && <DiDialog label="全部画作" close={()=>setAllDrawings(false)} returnTo={atlasAnchor.current}>
      <div className="di-overlay" onClick={()=>setAllDrawings(false)}>
      <section className="di-dialog di-all-atlas" onClick={e=>e.stopPropagation()}>
        <div className="di-section-top"><div><span className="di-eyebrow">全桌实时画作</span><h2>大伙儿都在画什么？</h2></div><button type="button" onClick={()=>setAllDrawings(false)}><Icon name="close" size={16}/>关闭</button></div>
        <div className="di-gallery-vote">{v.actors.map(a=><GalleryCard key={a.id} actor={a} self={a.id===s.me} friend={isAlly(a.id)}
          ops={tablePaper(a.id)} peek={e=>zoomDrawing(a.id,e.currentTarget)}/>)}</div>
        <p>原画和画具留在你的桌上，关闭后就能继续作画。</p>
      </section>
    </div></DiDialog>}
    {focus && <DiDialog label={focus.name+" 的大图"} close={()=>setZoom(null)} returnTo={zoomAnchor.current}>
      <div className="di-overlay" onClick={() => setZoom(null)}>
      <section className="di-dialog di-focus" onClick={e => e.stopPropagation()}>
        <div className="di-section-top"><div className="di-person"><Avatar style={focus.style}/><h2>{focus.name} 的画</h2></div><button onClick={() => setZoom(null)}><Icon name="close"/>{allDrawings?"回全桌":"关闭"}</button></div>
        <StillPaper ops={tablePaper(focus.id)} label={focus.name + " 的大图"}/><p>{v.phase==="DRAW"?"只读预览。你自己的画和画笔没换。":"看画不是投票。关掉后再决定要不要预选。"}</p>
      </section>
    </div></DiDialog>}
    {wipe && <DiDialog label="清空画纸" alert close={()=>setWipe(false)} returnTo={wipeAnchor.current}>
      <div className="di-overlay" onClick={() => setWipe(false)}><section className="di-dialog di-small-dialog" onClick={e => e.stopPropagation()}>
      <h2>整张画纸擦干净？</h2><p>其他人也会立刻看见。清空后还可以撤销。</p>
      <div className="di-actions"><button onClick={() => setWipe(false)}>留着</button><button className="di-danger" onClick={() => { room.submitInk({ type: "clear", id: diId() }); setWipe(false); }}>清空我的画</button></div>
    </section></div></DiDialog>}
  </main>;
}
function Replay({ room, sound, onClose }: { room: Connection; sound: boolean; onClose: () => void }) {
  const m = room.snapshot!.view!, [index, setIndex] = useState(m.replays[0] ?? 1), [value, setValue] = useState<ReplayRound|null>(null);
  const [elapsed, setElapsed] = useState(0), clock = useRef(0), [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(4), [compare, setCompare] = useState(false), [selection, setSelection] = useState([m.actors[0]?.id ?? "", m.actors[1]?.id ?? ""]);
  useEffect(() => {
    let live = true;
    setValue(null); setPlaying(false);
    void room.getReplay(index).then(r => {
      if (live && r) {
        const available = m.actors.filter(a => !a.out || a.out.round >= r.round).map(a => a.id);
        setSelection(old => {
          const chosen = old.filter(id => available.includes(id));
          return [...chosen, ...available.filter(id => !chosen.includes(id))].slice(0, 2);
        });
        setValue(r); setElapsed(0); clock.current = 0; setPlaying(true);
      }
    });
    return () => { live = false; };
  }, [index, m.match]);
  useEffect(() => {
    if (!playing || !value) return;
    let last = performance.now(), raf = 0;
    const tick = (now: number) => {
      clock.current = Math.min(value.drawDuration, clock.current + Math.max(0, now - last) * rate);
      last = now; setElapsed(clock.current);
      if (clock.current < value.drawDuration) raf = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, value, rate]);
  function seek(t: number) { clock.current = t; setElapsed(t); }
  const history = m.actors.filter(a => !a.out || a.out.round >= index);
  const active = compare ? selection.map(id => history.find(a => a.id === id)).filter((a): a is Actor => !!a) : history;
  const painting = !!value && elapsed < value.drawDuration;
  const name = (id: string | null) => id ? m.actors.find(a => a.id === id)?.name ?? "玩家" : "跳过";
  return <section className={"di-replay" + (compare ? " pair-mode" : "")}>
    <div className="di-section-top">
      <div><span className="di-eyebrow">逐笔回放</span><h1>本局画册</h1></div>
      <button onClick={onClose}><Icon name="back"/>回结算</button>
    </div>
    <div className="di-replay-meta">
      <div><small data-testid="di-replay-round">第 {index} 回合 · {value?.round === index ? painting ? "作画记录" : "本轮结果" : "正在翻页"}{value?.round === index && value.author ? " · " + value.author + " 出的题" : ""}</small><h2 data-testid="di-replay-prompt">{value?.round === index ? value.prompt : "翻找画纸中…"}</h2></div>
      <label>回合 <select aria-label="回合" value={index} onChange={e => setIndex(+e.target.value)}>{m.replays.map(r => <option value={r} key={r}>第 {r} 回合</option>)}</select></label>
      <button onClick={() => { setCompare(c => !c); diSound(sound, "tap"); }} aria-pressed={compare}><Icon name="grid"/>{compare ? "看全桌" : "两幅并排"}</button>
    </div>
    {compare && <div className="di-compare">
      {selection.map((id, i) => <label key={i}>第 {i + 1} 幅<select aria-label={"第 " + (i + 1) + " 幅画"} value={id} onChange={e => setSelection(old => old.map((value, j) => j === i ? e.target.value : value))}>
        {history.map(a => <option key={a.id} value={a.id} disabled={selection[1-i] === a.id}>{a.name}</option>)}
      </select></label>)}
    </div>}
    {value?.round === index && <>
      <div className={"di-replay-gallery" + (compare ? " pair" : "")}>
        {active.map(a => <GalleryCard key={a.id} actor={{ ...a, out: null }} ops={(value.book[a.id]?.ops ?? []).filter(op => op.at <= value.inkStartedAt + elapsed)} count={!painting ? value.day?.counts?.[a.id] ?? 0 : undefined}/>)}
      </div>
      <div className="di-replay-transport">
        <button onClick={() => { if (elapsed >= value.drawDuration) seek(0); setPlaying(p => !p); }}><Icon name={playing ? "pause" : "play"}/>{playing ? "暂停" : "播放"}</button>
        <label><span className="di-sr">回放进度</span><input aria-label="回放进度" type="range" min={0} max={value.drawDuration} value={elapsed} step={50} onChange={e => seek(+e.target.value)}/></label>
        <span>{timeCode(Math.floor(elapsed / 1000))}</span>
        <select aria-label="回放速度" value={rate} onChange={e => setRate(+e.target.value)}>{[1, 2, 4, 8].map(n => <option value={n} key={n}>{n}×</option>)}</select>
        <button onClick={() => { seek(value.drawDuration); setPlaying(false); }}>看结果</button>
      </div>
      {elapsed >= value.drawDuration && <div className="di-replay-tally">
        <h3>这一轮，大家怎么投的？</h3>
        <p className="di-replay-outcome">白天：{value.day?.seat ? name(value.day.seat) + " 被投出" : "无人出局"}{value.night ? " · 夜间：" + (value.night.seat ? name(value.night.seat) + " 出局" : "无人出局") : ""}</p>
        <ul>{value.votes.map(b => <li key={b.by}>{name(b.by)} → {name(b.target)}</li>)}</ul>
        {value.nightVotes.length > 0 && <><h3>夜间选择</h3><ul>{value.nightVotes.map(b => <li key={b.by}>{name(b.by)} → {name(b.target)}</li>)}</ul></>}
      </div>}
    </>}
  </section>;
}
export function DrawingImpostor({ code, token }: { code?: string; token?: string }) {
  const room = useDiRoom({ code, token });
  const [showRules, setShowRules] = useState(false), [leave, setLeave] = useState(false);
  const [sound, setSound] = useState(getLocal("di-sound") !== "off");
  const s = room.snapshot;
  useEffect(() => { document.title = "画里有鬼 · 再来一局"; }, []);
  const rules = () => { diSound(sound, "tap"); setShowRules(true); };
  const exit = () => setLeave(true);
  return <div className={"di-app" + (code ? " di-in-party" : "")}>
    {s && <SeatReclaimDialog socket={room.socket} game="di" code={s.code}/>}
    {room.error && <div className="di-error" role="alert"><span>{room.error}</span><button onClick={room.clearError} aria-label="关闭提示"><Icon name="close" size={15}/></button></div>}
    {!room.connected && s && <span className="di-reconnecting" role="status">连接中断，已确认的画留在桌上，正在续上…</span>}
    {s?.view ? <Table room={room} rules={rules} exit={exit} sound={sound} toggleSound={() => {
      setSound(!sound); setLocal("di-sound", sound ? "off" : "on"); diSound(!sound, "tap");
    }}/> : s ? <Lobby room={room} rules={rules} onExit={exit}/> : code ? <section className="di-scene"><Mascot/><h2>正在坐回联机画室</h2></section> :
      <Entry room={room} rules={rules}/>}
    {showRules && <RulesCard close={() => setShowRules(false)}/>}
    {leave && <DiDialog label="离开画室" alert close={() => setLeave(false)}><div className="di-overlay" onClick={() => setLeave(false)}><section className="di-dialog di-small-dialog" onClick={e => e.stopPropagation()}>
      <h2>先离开画室？</h2><p>{s?.view && s.view.phase !== "RESULT" ? "对局不暂停，从原房号可以回到座位。" : "离开会让出你的座位。"}</p>
      <div className="di-actions"><button onClick={() => setLeave(false)}>继续留在这里</button><button className="di-danger" onClick={async () => { setLeave(false); if (!s?.me) room.exit(); else await room.act({ type: "LEAVE" }); }}>离开画室</button></div>
    </section></div></DiDialog>}
  </div>;
}
