import { hasRoomInvitation, invitedRoomCode } from "../room-entry-intent.ts";
import {FanWaiting,FanTable,FanEvolutions} from "./PkmFan.tsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import type { PkmBall, PkmCard, PkmClientAction, PkmEvolution, PkmGameView, PkmTokens } from "../../../../packages/splendor-pokemon/src/types.ts";
import { PKM_POKEDEX } from "../../../../packages/splendor-pokemon/src/pokedex.ts";
import type { PkmFinalAction, PkmRoomSnapshot } from "../../../../packages/shared/src/pkm-protocol.ts";
import { NICKNAME_MAX, getNickname } from "../nickname.ts";
import { SeatReclaimDialog } from "../SeatReclaimDialog.tsx";
import { useRoomDissolve } from "../RoomDissolve.tsx";
import type { PkmPartyLobbyControls } from "../PartyShell.tsx";
import { playCue, playSoftTurnSound } from "../game-sound.ts";
import { RuleSources } from "../rule-sources/RuleSources.tsx";
import { BallMark, Badge, BallList, FieldSketch } from "./PkmArt.tsx";
import { BallPicker, CardTile, Info, Modal, Rules } from "./pkm-pieces.tsx";
import { BALLS, BALL_NAME, COLOR, STAGE, blindDecks, captureCost, fits, marketCard, moveText, ownTarget, sameBalls, total, zeroBalls } from "./pkm-view.ts";
import { forgetPkmSeat, PKM_EMOTES, PKM_TITLE, pkmHref, seatKey, usePkmNet, type PkmNet } from "./pkm-net.ts";
import { PkxCard, PkxTable, trainerFull, trainerSrc } from "./PkxTable.tsx";
import { PKM_TRAINERS, PKM_TRAINER_NAME } from "../../../../packages/shared/src/pkm-protocol.ts";
import { cardArtSrc } from "./PkmArt.tsx";
import { confirmedBeat, type PkmBeat } from "./pkm-capture.ts";
import "./pkm.css";
import "./pkx.css";

const game = { id: "pkm", title: PKM_TITLE };
type ModalId = "more" | "rules" | "notes" | "pokedex" | "emotes" | "room-menu" | "takeover" | "take" | "discard" | "reserve" | "evolution";
type ModalState = { kind: ModalId } | { kind: "card" | "seen"; card: PkmCard } | { kind: "player"; id: string };
const btn = "pkm-btn";
const primary = "pkm-btn pkm-primary";

// Both bottom edges are expressed in layout-viewport CSS pixels. PartyShell's
// frame can end above the visual viewport; never subtract its top twice.
function useTableViewport(table: boolean, party: boolean) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!table || !node) return;
    const frame = party ? node.closest(".party-game-frame") : null;
    const vv = window.visualViewport;
    let raf = 0;
    let last = -1;
    const measure = () => {
      const bottom = Math.min(vv ? vv.offsetTop + vv.height : window.innerHeight, frame?.getBoundingClientRect().bottom ?? Infinity);
      const height = Math.max(0, Math.floor(bottom - node.getBoundingClientRect().top));
      if (height > 0 && height !== last) {
        last = height;
        node.style.setProperty("--pkm-visible-height", height + "px");
      }
    };
    const next = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    if (!party) window.scrollTo(0, 0);
    measure();
    const observer = frame && typeof ResizeObserver !== "undefined" ? new ResizeObserver(next) : null;
    if (frame) observer?.observe(frame);
    window.addEventListener("resize", next);
    vv?.addEventListener("resize", next);
    vv?.addEventListener("scroll", next);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", next);
      vv?.removeEventListener("resize", next);
      vv?.removeEventListener("scroll", next);
      node.style.removeProperty("--pkm-visible-height");
    };
  }, [table, party]);
  return ref;
}

function getSound() {
  try { return localStorage.getItem("pkm:sound") !== "off"; } catch { return true; }
}
function getDex(name: string): number[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem("pkm:dex:" + name) ?? "[]");
    return Array.isArray(stored) ? stored.filter(x => typeof x === "number" && Number.isInteger(x)) : [];
  } catch { return []; }
}
function rememberDex(name: string, current: number[]) {
  try { localStorage.setItem("pkm:dex:" + name, JSON.stringify([...new Set([...getDex(name), ...current])])); } catch {}
}
function globalInvite(code: string) {
  return new URL(pkmHref(code), location.href).href;
}
function useClock(room?: PkmRoomSnapshot | null) {
  const [clock, setClock] = useState(Date.now);
  const [delta, setDelta] = useState(0);
  const serverNow = room?.serverNow;
  const deadline = room?.deadline;
  useEffect(() => {
    if (serverNow === undefined) return;
    const now = Date.now();
    setClock(now);
    setDelta(serverNow - now);
  }, [serverNow]);
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => setClock(Date.now()), 250);
    return () => clearInterval(timer);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - clock - delta) / 1000)) : null;
}

function Entry({ net }: { net: PkmNet }) {
  const [nick, setNick] = useState(net.defaultName);
  const [code, setCode] = useState(invitedRoomCode);
  return <section className="pkm-entry" data-testid="pkm-entry">
    <article className="pkm-paper pkm-hero">
      <span className="pkm-kicker">两至四人 · 收集策略 · 韩版本体</span>
      <h2>这一次，用球捕捉。</h2>
      <p>挑选供应区的球，收集能互相打折的宝可梦。把原来的伙伴进化，抢先触发十八分的最后一轮。</p>
    </article>
    <img className="pkm-cover" src="/assets/hall/pkm-wide.webp" alt="暖色调野外与收集牌的原创封面" width={1120} height={630}/>
    <form className="pkm-paper pkm-stack" onSubmit={e => { e.preventDefault(); if (!hasRoomInvitation()) void net.create(nick); }}>
      <label className="pkm-field">你的昵称<input autoComplete="nickname" value={nick} onChange={e => setNick(e.target.value)} placeholder={"最多 " + NICKNAME_MAX + " 个字"}/></label>
      {!hasRoomInvitation() && <button type="submit" className={primary} disabled={!net.online || net.busy}>{net.busy ? "等待服务器" : "开房间"}</button>}
    </form>
    <form className="pkm-paper pkm-stack" onSubmit={e => { e.preventDefault(); void net.go(code, nick); }}>
      <label className="pkm-field">朋友的房号<input value={code} onChange={e => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" maxLength={4} placeholder="四位房号"/></label>
      <button type="submit" className={btn} disabled={!net.online || net.busy}>加入房间</button>
    </form>
  </section>;
}

function ClaimSeat({ net, room }: { net: PkmNet; room: PkmRoomSnapshot }) {
  const [nick, setNick] = useState(getNickname);
  return <section className="pkm-waiting pkm-paper pkm-stack" data-testid="pkm-claim">
    <div className="pkm-title-row"><h2>加入宝可梦牌桌</h2><b className="pkm-room-code">{room.code}</b></div>
    <p>{room.phase === "waiting" ? "没坐过这张桌子？输入昵称后入座。" : "本局已经开始。换设备时可以申请认领原座位，新玩家请等下一局。"}</p>
    <form className="pkm-stack" onSubmit={e => { e.preventDefault(); void net.claim(nick); }}>
      <label className="pkm-field">你的昵称<input autoComplete="nickname" value={nick} placeholder="和原来的昵称一致可认领"
        onChange={e => setNick(e.target.value)} /></label>
      <div className="pkm-button-row">
        <button type="submit" className={primary} disabled={net.busy || net.pendingClaim || !net.online}>用这个昵称入座</button>
        <button type="button" className={btn} disabled={net.busy || net.pendingClaim || !net.online}
          onClick={() => void net.claim(nick, true)}>申请认领原座位</button>
      </div>
    </form>
    {net.duplicateName && <p className="pkm-reason">「{net.duplicateName}」已在桌上。是本人换设备的话，点「申请认领原座位」，等原设备或同桌玩家同意。</p>}
    {net.pendingClaim && <p role="status">已发出认领请求，正在等确认。</p>}
  </section>;
}

function Waiting({ net, room, flash }: { net: PkmNet; room: PkmRoomSnapshot; flash: (s: string) => void }) {
  const [first, setFirst] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const host = room.mySeat === room.hostId;
  const me = room.players.find(p => p.id === room.mySeat);
  const ready = room.players.length >= 2 && room.players.every(p => p.ready && p.connected);
  const selected = room.players.find(p => p.id === first && !p.bot)?.id ?? "";
  const startAllowed = host && ready && !!selected && !net.busy && net.online;
  const tellWhy = !host ? "等房主确认最年轻的玩家后开局。"
    : room.players.length < 2 ? "还差一位玩家。可以邀请好友，也可以添加一名练习搭档。"
    : room.party && room.players.some(p => !p.connected) ? "有玩家还没连回座位。可以等对方回来，或在「成员」里移出离线玩家。"
    : !ready ? "等所有在座玩家连线并准备。"
    : !selected ? "选择本桌最年轻的真人作为先手。" : "大家都准备好了，可以开局。";
  async function copy() {
    try { await navigator.clipboard.writeText(globalInvite(room.code)); flash("已复制邀请链接"); }
    catch { setShowInvite(true); }
  }
  return <section className="pkm-waiting" data-testid="pkm-waiting">
    <article className="pkm-paper pkm-stack">
      <div className="pkm-title-row"><span className="pkm-kicker">准备桌 · {room.party ? "游戏子桌" : "普通房"}</span><b className="pkm-room-code">{room.code}</b></div>
      <h2>选定谁先出发</h2>
      <p>牌已摆好。两人起开局，最多四人。实体规则由最年轻的玩家先手，不必填写年龄。</p>
      {!room.party && <button type="button" className={btn} onClick={copy}>复制邀请链接</button>}
      {showInvite && <label className="pkm-field">也可手动复制<input readOnly value={globalInvite(room.code)} onFocus={e => e.target.select()}/></label>}
      <div className="pkm-seat-list">{Array.from({ length: room.count }, (_, i) => {
        const p = room.players[i];
        return <div className="pkm-seat" key={p?.id ?? "empty-" + i} data-open={!p}>
          <strong>{p?.name ?? "空座位 " + (i + 1)}</strong>
          <span className="pkm-paper-hint">{p ? [p.id === room.mySeat && "你", p.id === room.hostId && "房主", p.bot ? "人机" : p.connected ? "在线" : "暂离", p.ready ? "已准备" : "未准备"].filter(Boolean).join(" · ") : "等待入座"}</span>
          {host && p?.bot && <button type="button" className={btn} disabled={net.busy} onClick={() => void net.act({ type: "REMOVE_BOT", playerId: p.id })}>移除人机</button>}
        </div>;
      })}</div>
      {host && <div className="pkm-button-row pkm-count" aria-label="房间席位容量">
        {!room.party && [2, 3, 4].map(n => <button key={n} type="button" className={btn}
          aria-pressed={room.count === n} disabled={net.busy || n < room.players.length} onClick={() => void net.act({ type: "SET_COUNT", count: n })}>{n} 个座位</button>)}
        <button type="button" className={btn} disabled={net.busy || room.players.length >= room.count} onClick={() => void net.act({ type: "ADD_BOT" })}>添加人机</button>
      </div>}
    </article>
    <article className="pkm-paper pkm-stack pkx-trainer-pick" aria-label="选你的训练家">
      <h2>选你的训练家</h2>
      <div className="pkx-trainer-grid">{PKM_TRAINERS.map(t => {
        const owner = room.players.find(p => p.trainer === t);
        const mineT = owner?.id === room.mySeat;
        return <button type="button" key={t} className="pkx-trainer-opt" aria-pressed={mineT} data-taken={!!owner && !mineT}
          disabled={!net.online || net.busy || (!!owner && !mineT)} onClick={() => void net.act({ type: "SET_TRAINER", trainer: t })}>
          <img src={trainerFull(t)} alt=""/><b>{PKM_TRAINER_NAME[t]}</b><small>{owner ? (mineT ? "你" : owner.name) : "可选"}</small>
        </button>;
      })}</div>
      <p className="pkm-paper-hint">每人一位、不重复；不选的话按座位自动分配。</p>
    </article>
    <article className="pkm-paper pkm-stack">
      <FanWaiting net={net} room={room}/>
      {host && <label className="pkm-field">先手玩家<select value={selected} onChange={e => setFirst(e.target.value)}>
        <option value="">请选择本桌最年轻的真人</option>
        {room.players.filter(p => !p.bot).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>}
      <p className="pkm-paper-hint" role="status">{tellWhy}</p>
      <div className="pkm-button-row">
        <button type="button" className={host ? btn : primary} disabled={!net.online || net.busy} onClick={() => void net.act({ type: "READY" })}>
          {me?.ready ? "取消准备" : "我准备好了"}
        </button>
        {host && <button type="button" className={primary} disabled={!startAllowed} onClick={() => void net.act({ type: "START", firstPlayerId: selected })}>开始游戏</button>}
      </div>
    </article>
  </section>;
}

function CardDetail({ card, view, send, busy, spectator, openDex }: {
  card: PkmCard; view: PkmGameView; send: (move: PkmClientAction) => void; busy: boolean; spectator: boolean; openDex?: ReactNode;
}) {
  const quote = view.legal?.captures.find(c => c.cardId === card.id)?.payment;
  const [payment, setPayment] = useState<PkmTokens | null>(null);
  const pay = payment ?? quote;
  const me = view.players.find(p => p.id === view.turnPlayerId);
  const reserve = view.legal?.reserves.find(r => r.kind === "market" && r.cardId === card.id);
  const isReserved = view.own?.reserved.some(c => c.id === card.id);
  return <>
    <div className="pkm-modal-flow">
    <div className="pkm-card-hero"><PkxCard card={card} big/></div>
    <dl className="pkm-stats">
      <dt>等级与分数</dt><dd>{STAGE[card.stage]}，{card.points} 分</dd>
      <dt>奖励（永久折扣）</dt><dd><Badge color={card.bonus.color} count={card.bonus.amount} showLabel/></dd>
      <dt>捕捉费用（原价）</dt><dd><BallList balls={captureCost(card)} showLabel none="不用付球"/></dd>
      {card.requiresMaster && <><dt>大师球</dt><dd>除了彩球费用，还要另付一颗大师球。</dd></>}
      <dt>进化条件</dt><dd>{card.evolution
        ? <span className="pkm-detail-evo">
          回合末进化成 <b>{card.evolution.toName}</b>：需 <Badge color={card.evolution.color} count={card.evolution.amount} showLabel/> 永久折扣，不扣球
        </span>
        : "这一张不会再进化。"}</dd>
    </dl>
    {!spectator && pay && quote && me && <div className="pkm-stack">
      <p><b>实际支付：</b><BallList balls={pay} showLabel none="折扣足够，不用付球"/></p>
      {pay.master < me.balls.master && BALLS.filter(c => c !== "master" && pay[c] > 0).map(c => <button
        type="button" key={c} className={btn} disabled={busy}
        onClick={() => setPayment({ ...pay, [c]: pay[c] - 1, master: pay.master + 1 })}>用大师球替代一个{BALL_NAME[c]}</button>)}
      {payment && <button type="button" className={btn} onClick={() => setPayment(null)}>恢复默认支付</button>}
    </div>}
    {!spectator && !pay && <p className="pkm-reason">目前不能捕捉这张牌。球或折扣不够，或本回合已做了其他动作。</p>}
    {isReserved && <p className="pkm-paper-hint">这是你的私有预订，其他玩家看不到牌名。</p>}
    </div>
    <div className="pkm-modal-actionbar">
      {!spectator && pay && quote && me && <button type="button" className={primary} data-pkm-dialog-main="capture" disabled={busy}
        onClick={() => send({ type: "capture", cardId: card.id, ...(payment ? { payment } : {}) })}>
        {busy ? "正在确认" : "捕捉" + card.name}
      </button>}
      {!spectator && reserve && <button type="button" className={btn} disabled={busy} onClick={() => send({ type: "reserve", source: reserve })}>预订{card.name}</button>}
      {openDex}
    </div>
  </>;
}

function PickBalls({ view, isDiscard, busy, send, mySeat }: {
  view: PkmGameView; isDiscard: boolean; busy: boolean; send: (move: PkmClientAction) => void; mySeat: string | null;
}) {
  const [pick, setPick] = useState(zeroBalls);
  const stock = isDiscard ? view.players.find(p => p.id === mySeat)?.balls ?? zeroBalls() : view.supply;
  const target = view.legal?.discardCount ?? 0;
  const canConfirm = isDiscard ? target > 0 && total(pick) === target && fits(pick, stock)
    : !!view.legal?.takes.some(take => sameBalls(take, pick));
  const canAdd = (ball: PkmBall) => {
    const updated = { ...pick, [ball]: pick[ball] + 1 };
    return isDiscard ? total(updated) <= target && fits(updated, stock) : !!view.legal?.takes.some(take => fits(updated, take));
  };
  return <BallPicker pick={pick} stock={stock} mode={isDiscard ? "discard" : "take"} busy={busy} target={target}
    canConfirm={canConfirm} canAdd={canAdd}
    add={ball => { if (canAdd(ball)) setPick(prev => ({ ...prev, [ball]: prev[ball] + 1 })); }}
    remove={ball => setPick(prev => ({ ...prev, [ball]: Math.max(0, prev[ball] - 1) }))}
    confirm={() => send({ type: isDiscard ? "discard" : "take", balls: pick })}/>;
}

function Evolution({ view, busy, send }: { view: PkmGameView; busy: boolean; send: (move: PkmClientAction) => void }) {
  const own = view.players.find(p => p.id === view.turnPlayerId);
  const render = ({ fromId, toId }: PkmEvolution) => {
    const from = own?.captured.find(c => c.id === fromId);
    const to = ownTarget(view, toId);
    if (!from || !to) return null;
    return <button type="button" className={btn + " pkm-evolution-option"} key={fromId + ">" + toId} data-pkm-from={fromId} data-pkm-to={toId} disabled={busy}
      onClick={() => send({ type: "evolve", fromId, toId })}>
      <span className="pkm-evolution-line">
        <span className="pkx-evo-pick"><PkxCard card={from}/></span>
        <span className="pkm-evolution-arrow" aria-hidden="true">→</span>
        <span className="pkx-evo-pick"><PkxCard card={to}/></span>
      </span>
      <span className="pkm-evolution-cta">进化成{to.name}{marketCard(view,toId) ? "（场上第" + (view.market[to.stage].findIndex(c => c?.id === toId) + 1) + "张）" : "（预订）"}</span>
    </button>;
  };
  return <>
    <div className="pkm-modal-flow">
      <p>{view.fan?.legal?.evolve.length?"普通进化看永久折扣、不扣球。超级进化需实付代币和下方所示的球；两类合计限一次。":"只算已捕捉牌的永久折扣，不扣球；低阶放到板下，不再给分或折扣。"}</p>
      {view.fan&&<FanEvolutions view={view} busy={busy} send={send}/>}
      <div className="pkm-evolution-list">{view.legal?.evolutions.map(render)}</div>
    </div>
    <div className="pkm-modal-actionbar">
      <button type="button" className={btn} data-pkm-dialog-main="evolution" disabled={busy || view.phase !== "evolution" || !view.legal}
        onClick={() => send({ type: "skipEvolution" })}>不进化，结束回合</button>
    </div>
  </>;
}

function FinalReceipt({ room, action }: { room: PkmRoomSnapshot; action: PkmFinalAction }) {
  const who = room.players.find(p => p.id === action.playerId)?.name ?? "同桌";
  const reveal = action.reveal;
  const title = reveal ? (reveal.from ? who + "的" + reveal.from.name + "进化成了" + reveal.card.name : who + "捕捉了" + reveal.card.name)
    : who + ({ take: "取了球", discard: "归还了多出的球", reserve: "预订了一张牌", skipEvolution: "结束了回合，选择不进化",
        takeMega:"取得了超级进化代币",megaEvolve:"完成了超级进化",shopReserve:"预订了道具",shopBuy:"买到了道具",dexCapture:"使用图鉴完成捕捉",pass: "没有可执行的主动作", evolve: "完成了进化", capture: "完成了捕捉" } as const)[action.kind];
  return <section className="pkm-end-receipt" data-testid="pkm-final-beat" data-pkm-beat={action.kind} data-version={action.version}
    aria-label="最后一步已确认" role="status" aria-live="polite">
    <p><b>最后一步</b> · 本轮已结束</p>
    {reveal && <div className="pkm-end-scene" aria-hidden="true">
      {reveal.from ? <FieldSketch card={reveal.from}/> : <BallMark color="red"/>}
      <span>→</span><FieldSketch card={reveal.card}/>
    </div>}
    <h2>{title}</h2>
    {reveal?.from ? <p>{action.kind==="megaEvolve"?<>超级进化已完成 · 已付一枚代币，实付球：<BallList balls={reveal.paid??{}} showLabel none="无需付球"/></>:"新牌已入队，不扣球。"}</p> : reveal?.paid &&
      <p>已入队 · <BallList balls={reveal.paid} showLabel none="折扣足够，不扣球"/></p>}
    <p className="pkm-end-caption">正在显示本局排名</p>
  </section>;
}

function terminalKey(room: PkmRoomSnapshot | null | undefined): string | null {
  const final = room?.finalAction;
  return room?.phase === "finished" && final ? room.code + "/" + room.match + "/" + final.version : null;
}
function justFinished(before: PkmRoomSnapshot | null, after: PkmRoomSnapshot | null | undefined): boolean {
  return before?.phase === "playing" && after?.phase === "finished" && after.code === before.code && after.match === before.match
    && !!after.finalAction && after.finalAction.version <= after.version && after.finalAction.version > before.version;
}

function Summary({ net, room, view, openDex, partyHost }: { net: PkmNet; room: PkmRoomSnapshot; view: PkmGameView; openDex: () => void; partyHost: boolean }) {
  const host = room.party ? partyHost : room.mySeat === room.hostId;
  return <section className="pkm-final pkm-paper" data-testid="pkm-final">
    <span className="pkm-kicker">等轮已结算 · 共 {view.round} 轮</span>
    <div className="pkx-champ" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} className="pkx-confetti" style={{ "--i": i } as CSSProperties}/>)}</div>
    <h2>{view.winners.length > 1 ? "并列第一" : "本局冠军"}</h2>
    <div className="pkx-champ-row">{view.winners.map(id => {
      const p = room.players.find(x => x.id === id);
      const best = view.players.find(x => x.id === id)?.captured.toSorted((a, b) => b.points - a.points)[0];
      return <div key={id} className="pkx-champ-card">
        <img className="pkx-champ-trainer" src={trainerFull(p?.trainer ?? "ash")} alt=""/>
        <b>{p?.name ?? "玩家"}</b>
        {best && <span className="pkx-champ-mvp"><img src={cardArtSrc(best.id, best.fanArt)} alt=""/><small>王牌 · {best.name}</small></span>}
      </div>;
    })}</div>
    <ol className="pkm-ranking">{view.ranking.map(e => <li className="pkm-ranked-player" key={e.id} data-place={e.rank}>
      <b>{e.rank}</b><span><img className="pkx-avatar" src={trainerSrc(room.players.find(p => p.id === e.id)?.trainer ?? "ash")} alt=""/><b>{room.players.find(p => p.id === e.id)?.name ?? "玩家"}</b><br />
        <small>进化 {e.evolutionCount} 次 · 桌面 {e.capturedCount} 张</small></span><strong>{e.score} 分</strong>
      <span className="pkx-team" aria-label="这位训练家的队伍">{view.players.find(p => p.id === e.id)?.captured.map((c, i) =>
        <img key={c.id} src={cardArtSrc(c.id, c.fanArt)} alt={c.name} title={c.name} style={{ animationDelay: (i * 60) + "ms" }}/>)}</span>
    </li>)}</ol>
    <p className="pkm-paper-hint">{view.fan&&view.fan.mode.mega!=="off"?"通常先看二十分、五色折扣和超级形态是否集齐，再比分数与进化次数。":"同分先比进化次数，再比桌面牌数。"} 完全相同则本站并列。</p>
    <div className="pkm-button-row">
      <button type="button" className={btn} onClick={openDex}>查看本局图鉴</button>
      {host && (room.party ? <button type="button" data-pkm-party-replay="" className={primary} disabled={!net.online}>同一批人再来</button>
        : <button type="button" className={primary} disabled={net.busy || !net.online}
          onClick={() => void net.act({ type: "REMATCH" })}>再来一局</button>)}
      {!room.party && <a className={btn} href="/">回大厅</a>}
    </div>
    {!room.party && !host && <p className="pkm-paper-hint">房主可以原房号再开一局。</p>}
    {room.party && <p className="pkm-paper-hint">{host ? "也可用顶栏返回房间，换一款游戏。" : "等房主决定要不要再来一局。"}</p>}
  </section>;
}

function ClosedPkmRoom() {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  return <main className="pkm-world" data-pkm-phase="closed">
    <section className="pkm-paper pkm-waiting pkm-closed" aria-labelledby="pkm-closed-title">
      <h1 id="pkm-closed-title" ref={heading} tabIndex={-1}>房间已解散</h1>
      <p>房主已经解散本桌。</p>
      <a className={primary} href="/">回桌游大厅</a>
    </section>
  </main>;
}

function TakeoverOptions({ net, room }: { net: PkmNet; room: PkmRoomSnapshot }) {
  const vote = room.vote, canSend = net.online && !net.busy;
  const name = (id: string) => room.players.find(p => p.id === id)?.name ?? "同桌玩家";
  const hadVoted = !!room.mySeat && vote?.yes.includes(room.mySeat);
  const canCancel = !!vote && (vote.by === room.mySeat || vote.targetId === room.mySeat);
  const others = room.players.filter(p => p.id !== room.mySeat && !p.bot);
  return <>
    <p>挂机玩家的座位可以交给人机。房主可直接处理；发起投票后，除被投的人外，其他真人过半同意才生效。</p>
    {vote && <section aria-label="当前托管投票">
      <p role="status">{name(vote.by)}提议由人机接手{vote.targetId === room.mySeat ? "你的座位" : name(vote.targetId) + "的座位"}。同意 {vote.yes.length}/{vote.need}，投票限时一分钟。</p>
      <div className="pkm-button-row">
        {vote.targetId !== room.mySeat && !hadVoted && <button type="button" className={primary} disabled={!canSend}
          onClick={() => void net.act({ type: "VOTE_KICK", playerId: vote.targetId })}>同意交给人机</button>}
        {(canCancel || hadVoted) && <button type="button" className={btn} disabled={!canSend}
          onClick={() => void net.act({ type: "VOTE_NO" })}>{canCancel ? "取消这次投票" : "撤回我的同意"}</button>}
      </div>
    </section>}
    {!net.online && <p>掉线了，重连后可操作。</p>}
    {!others.length && !vote && <p>其他座位都由人机操作。</p>}
    {others.map(target => <section key={target.id} aria-label={target.name}>
      <h3>{target.name}{target.connected ? "" : " · 暂离"}</h3>
      <div className="pkm-button-row">
        {room.hostId === room.mySeat && <button type="button" className={btn + " pkm-warn"} disabled={!canSend}
          onClick={() => { if (window.confirm("把" + target.name + "的座位交给人机？他本局不能重新入座。")) void net.act({ type: "TAKEOVER", playerId: target.id }); }}>交给人机</button>}
        {!vote && <button type="button" className={btn} disabled={!canSend}
          onClick={() => void net.act({ type: "VOTE_KICK", playerId: target.id })}>发起托管投票</button>}
      </div>
    </section>)}
    {net.error && <p role="alert" className="pkm-reason">{net.error}</p>}
  </>;
}

function TakenOverPkmSeat({ room }: { room: PkmRoomSnapshot }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  return <main className="pkm-world" data-pkm-phase="taken-over">
    <section className="pkm-paper pkm-waiting" aria-labelledby="pkm-taken-over-title">
      <h1 id="pkm-taken-over-title" ref={heading} tabIndex={-1}>本局座位已交给人机</h1>
      {room.party
        ? <p>本局不能重新入座。你仍在房间里，下一局重新分座时可以继续玩。</p>
        : <><p>刷新或换设备不能回到本局。等房主重开并移除托管人机后，可以用同一个房号重新入座。</p>
          <div className="pkm-button-row">
            <a className={primary} href={pkmHref(room.code)} onClick={() => forgetPkmSeat(room.code)}>重新尝试入座</a>
            <a className={btn} href="/">回桌游大厅</a>
          </div></>}
    </section>
  </main>;
}

export function PokemonSplendor(props: Partial<{ code: string; token: string; partyHost: boolean; partyLobby: PkmPartyLobbyControls }>) {
  const credentials = props.code && props.token ? { code: props.code, token: props.token } : undefined;
  const net = usePkmNet(credentials);
  const room = net.room;
  const waitingCode = room?.party && room.mySeat && room.phase === "waiting" ? room.code : null;
  const waitingChanged = props.partyLobby?.waitingChanged;
  useLayoutEffect(() => {
    if (!waitingCode || !waitingChanged) return;
    waitingChanged(waitingCode);
    return () => waitingChanged(null);
  }, [waitingChanged, waitingCode]);
  const view = room?.view;
  const me = room?.players.find(p => p.id === room.mySeat);
  const dissolve = useRoomDissolve(net.socket, "pkm", net.code, seatKey(net.code));
  const [modal, setModal] = useState<ModalState | null>(null);
  const [sound, setSound] = useState(getSound);
  const [motion, setMotion] = useState(() => {
    try { return localStorage.getItem("pkm:motion") !== "off"; } catch { return true; }
  });
  const [selectedId, setSelectedId] = useState("");
  const [fanReq, setFanReq] = useState<{ id?: string; tab?: "mega" | "shop" | "guide"; n: number } | null>(null);
  const [beat, setBeat] = useState<PkmBeat | null>(null);
  const beatQueue = useRef<PkmBeat[]>([]);
  const previousRoom = useRef<PkmRoomSnapshot | null>(null);
  const [heldTerminal, setHeldTerminal] = useState<string | null>(null);
  const [privateAfterRecap, setPrivateAfterRecap] = useState<PkmCard | null>(null);
  const finalKey = terminalKey(room);
  // Select receipt during render, before a layout effect can commit the new room.
  // A loaded/reconnected finished room has no preceding playing snapshot and is not replayed.
  const showTerminal = !!finalKey && (heldTerminal === finalKey || justFinished(previousRoom.current, room));
  const left = useClock(dissolve.closed ? undefined : room);
  const viewport = useTableViewport(!dissolve.closed && (room?.phase === "playing" || showTerminal), !!credentials);
  const selected = view && selectedId ? ownTarget(view,selectedId) ?? null : null;
  const [flash, setFlash] = useState("");
  const [privateNotes, setPrivateNotes] = useState<string[]>([]);
  const caught = useMemo(() => new Set([...(me ? getDex(me.name) : []), ...(view?.own?.pokedex ?? [])]), [me?.name, view?.own?.pokedex]);
  const myTurn = !!view && view.turnPlayerId === room?.mySeat;
  const own = view?.own;
  useEffect(() => {
    if (view?.phase === "finished" && me && own) rememberDex(me.name, own.pokedex);
  }, [view?.phase, me?.name, own?.pokedex]);
  useEffect(() => {
    if (view?.phase === "finished" || room?.phase === "waiting") setModal(null);
  }, [room?.phase, view?.phase === "finished"]);
  useEffect(() => { setPrivateNotes([]); setSelectedId(""); setBeat(null); beatQueue.current = []; setPrivateAfterRecap(null); }, [room?.code, room?.match]);
  useLayoutEffect(() => {
    const old = previousRoom.current;
    previousRoom.current = room;
    if (room?.phase === "finished") {
      if (justFinished(old, room)) {
        setHeldTerminal(finalKey);
        setBeat(null); beatQueue.current = [];
        setFlash("");
        setModal(null);
      }
      return;
    }
    const next = confirmedBeat(old, room);
    // 进化演出播放中，后面别人的动作排队等它播完，不打断进化动画
    if (next) setBeat(cur => { if (cur?.from) { beatQueue.current.push(next); return cur; } return next; });
  }, [room, finalKey]);
  useEffect(() => {
    if (!heldTerminal) return;
    const timer = setTimeout(() => setHeldTerminal(null), 1650);
    return () => clearTimeout(timer);
  }, [heldTerminal]);
  useEffect(() => {
    if (room?.phase !== "finished" || showTerminal || !privateAfterRecap) return;
    setModal({ kind: "seen", card: privateAfterRecap });
    setPrivateAfterRecap(null);
  }, [room?.phase, showTerminal, privateAfterRecap]);
  useEffect(() => {
    if (!beat) return;
    const timer = setTimeout(() => setBeat(beatQueue.current.shift() ?? null), beat.from ? 3600 : 3000);
    return () => clearTimeout(timer);
  }, [beat]);
  useEffect(() => { if (myTurn && sound) playSoftTurnSound(); }, [myTurn, view?.turnNumber]);
  const voteStarted = room?.vote?.expiresAt;
  const voteBy = room?.vote?.by;
  const viewer = room?.mySeat;
  useEffect(() => {
    if (voteStarted !== undefined && voteBy !== viewer) setFlash("有一项挂机托管投票，可在「更多」表态。");
  }, [voteStarted, voteBy, viewer]);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(""), 2700);
    return () => clearTimeout(timer);
  }, [flash]);
  useEffect(() => {
    if (dissolve.closed && net.code) forgetPkmSeat(net.code);
  }, [dissolve.closed, net.code]);

  // Replace the entire room surface after the server confirms closure, including its native dialog.
  if (dissolve.closed) return <ClosedPkmRoom/>;
  if (room?.kicked) return <TakenOverPkmSeat room={room}/>;

  async function send(move: PkmClientAction) {
    const visible = view;
    if (!visible) return;
    const reply = await net.act({ type: "PLAY", move });
    if (!reply.ok) return;
    if (["capture", "evolve", "reserve"].includes(move.type)) setSelectedId("");
    const terminal = reply.snapshot?.phase === "finished";
    if (!terminal) setFlash(moveText(move, visible));
    if (sound) playCue(move.type === "evolve" || move.type === "capture" ? "score" : "tap", true, false);
    if (move.type === "reserve" && move.source.kind === "deck") {
      const before = new Set(visible.own?.reserved.map(c => c.id));
      const found = reply.snapshot?.view?.own?.reserved.find(c => !before.has(c.id));
      if (found) {
        setPrivateNotes(old => ["暗抽预订：" + found.name, ...old].slice(0, 12));
        if (terminal) setPrivateAfterRecap(found);
        else setModal({ kind: "seen", card: found });
        return;
      }
    }
    setModal(null);
  }
  const close = () => setModal(null);

  let overlay: ReactNode = null;
  if (modal?.kind === "more") overlay = <Modal title="更多" close={close}>
    <div className="pkm-settings">
      <button type="button" className={btn} onClick={() => setModal({ kind: "rules" })}>规则</button>
      {room?.mySeat && <>
        <button type="button" className={btn} onClick={() => setModal({ kind: "pokedex" })}>我的图鉴</button>
        <button type="button" className={btn} onClick={() => setModal({ kind: "notes" })}>牌桌笔记</button>
        <button type="button" className={btn} onClick={() => setModal({ kind: "emotes" })}>表情</button>
        {room.phase === "playing" && <button type="button" className={btn} onClick={() => setModal({ kind: "takeover" })}>
          {room.vote ? "挂机托管 · 投票中" : "挂机托管"}</button>}
      </>}
      <button type="button" className={btn} aria-pressed={sound} onClick={() => {
        setSound(!sound);
        try { localStorage.setItem("pkm:sound", sound ? "off" : "on"); } catch {}
        if (!sound) playSoftTurnSound();
      }}>音效：{sound ? "开" : "关"}</button>
      <button type="button" className={btn} aria-pressed={motion} onClick={() => {
        setMotion(!motion);
        try { localStorage.setItem("pkm:motion", motion ? "off" : "on"); } catch {}
      }}>动作效果：{motion ? "开" : "关"}</button>
      {waitingCode && props.partyLobby && <button type="button" className={btn} onClick={() => {
        close();
        props.partyLobby?.openMembers();
      }}>房间成员与退席</button>}
      {room?.mySeat && !room.party ? <button type="button" className={btn} onClick={() => setModal({ kind: "room-menu" })}>房间菜单</button>
        : !credentials && <a className={btn} href="/">回大厅</a>}
    </div>
  </Modal>;
  if (modal?.kind === "rules") overlay = <Modal title="怎么玩" close={close}>{view?.fan&&<section><h3>本局已开启同人扩展</h3><p>下方是韩版基础玩法。点顶栏「扩展」→「玩法说明」查看本局的特殊胜利条件、代币费用和道具效果。<a href="https://github.com/Ethan9123/pokemon-splendor/tree/17670cb7d2fc04e8862f9e9930e9d7a3c297441f" target="_blank" rel="noreferrer">同人版规则出处</a></p></section>}<Rules /><RuleSources game={game}/></Modal>;
  if (modal?.kind === "notes" && room) overlay = <Modal title="牌桌笔记" close={close}>
    {!!privateNotes.length && <><h3>只有我知道</h3><ul className="pkm-log-list">{privateNotes.map((note, i) => <li key={i}>{note}</li>)}</ul></>}
    <h3>大家的行动</h3><ul className="pkm-log-list">{room.notes.length ? [...room.notes].reverse().map(note =>
      <li key={note.version}><b>{note.who}</b> {note.text}</li>) : <li>刚开局，还没有操作记录。</li>}</ul>
  </Modal>;
  if (modal?.kind === "pokedex" && room) overlay = <Modal title="我的图鉴" close={close}>
    <p>已经见到 {caught.size} / {PKM_POKEDEX.length} 种。打完这局后，图鉴保存在这台设备。</p>
    <ul className="pkm-dex">{PKM_POKEDEX.map(entry => <li key={entry.dex} data-caught={caught.has(entry.dex)}>{entry.name}<small>{caught.has(entry.dex) ? "已记录" : "未记录"}</small></li>)}</ul>
  </Modal>;
  if (modal?.kind === "emotes") overlay = <Modal title="打个招呼" close={close}>
    <div className="pkm-button-row">{Object.entries(PKM_EMOTES).map(([key, label]) => <button key={key} type="button" className={btn}
      disabled={!net.online || !net.emoteReady} onClick={() => { void net.sendEmote(key as keyof typeof PKM_EMOTES); close(); }}>{label}</button>)}</div>
  </Modal>;
  if (modal?.kind === "takeover" && room?.phase === "playing" && room.mySeat) overlay =
    <Modal title="挂机托管" close={close}><TakeoverOptions net={net} room={room}/></Modal>;
  if (modal?.kind === "room-menu" && room && !room.party) overlay = <Modal title="房间菜单" close={close}>
    <p>暂离会保留座位；候场退出会把座位让给别人。</p>
    <div className="pkm-button-row">
      <a className={btn} href="/">回大厅，保留座位</a>
      {room.phase === "waiting" && <button type="button" className="pkm-btn pkm-warn" disabled={net.busy || !net.online}
        onClick={() => { if (window.confirm("离开这个房间？")) void net.act({ type: "LEAVE" }); }}>退出并让出座位</button>}
      {room.mySeat === room.hostId && <button type="button" className="pkm-btn pkm-warn" disabled={dissolve.busy || !net.online}
        onClick={dissolve.dissolve}>解散房间</button>}
    </div>
    {room.mySeat === room.hostId && room.players.filter(p => p.id !== room.mySeat && !p.bot).map(p => <button
      type="button" key={p.id} className={btn} disabled={net.busy || !net.online || !p.connected && room.phase !== "waiting"}
      onClick={() => { if (p.connected || window.confirm("移出这个离线座位？")) void net.act(p.connected ? { type: "TRANSFER_HOST", playerId: p.id } : { type: "KICK_OFFLINE", playerId: p.id }); }}>
      {p.connected ? "把房主交给" + p.name : "移出离线席位：" + p.name}
    </button>)}
    {dissolve.error && <p role="alert">{dissolve.error}</p>}
  </Modal>;

  if (modal?.kind === "player" && view && room) {
    const player = view.players.find(p => p.id === modal.id);
    if (player) overlay = <Modal title={player.id === room.mySeat ? "我的牌与球" : (room.players.find(p => p.id === player.id)?.name ?? "同桌") + "的桌面"} close={close}>
      <p><b>{player.score} 分</b> · 进化 {player.evolutionCount} 次 · 预订 {player.reservedCount} 张</p>
      <p>手里的球：<BallList balls={player.balls} showLabel/></p>
      <p>永久折扣：<BallList balls={player.bonuses} showLabel/></p>
      {player.id === room.mySeat && !!own?.reserved.length && <div className="pkm-button-row">{own.reserved.map(card =>
        <button type="button" className={btn} key={card.id} onClick={() => setModal({ kind: "card", card })}>查看预订：{card.name}</button>)}</div>}
      <h3>已捕捉</h3>
      <div className="pkm-card-grid">{player.captured.map(card => <CardTile key={card.id} card={card} stage={card.stage}
        open={shown => setModal({ kind: "card", card: shown })}/>)}</div>
      {player.captured.length === 0 && <p className="pkm-paper-hint">还没捕捉到宝可梦。</p>}
    </Modal>;
  }
  if (view && room && modal) {
    if (modal.kind === "card" || modal.kind === "seen") overlay = <Modal title={modal.kind === "seen" ? "只有你能看到的预订" : modal.card.name} close={close}>
      {modal.kind === "seen" && <strong>{modal.card.name}</strong>}
      <CardDetail key={modal.card.id} card={modal.card} view={view} spectator={modal.kind === "seen" || !myTurn || view.phase !== "action"}
        send={send} busy={net.busy || !net.online}
        openDex={modal.kind === "seen" ? <button type="button" className={primary} onClick={close}>知道了</button> : undefined}/>
    </Modal>;
    if (modal.kind === "take" || modal.kind === "discard") overlay = <Modal title={modal.kind === "take" ? "选择要取的球" : "还球到十个"} close={close}>
      <PickBalls key={modal.kind + "/" + view.turnNumber} isDiscard={modal.kind === "discard"} view={view} busy={net.busy || !net.online} mySeat={room.mySeat} send={send}/>
    </Modal>;
    if (modal.kind === "reserve") overlay = <Modal title="从牌堆预订" close={close}>
      <p>暗摸最上面的一张，只给你看；供应区还有大师球时，你也会得到一颗。</p>
      {([1, 2, 3] as const).map(stage => <button type="button" key={stage} className={btn} disabled={net.busy || !net.online || !blindDecks(view).includes(stage)}
        onClick={() => void send({ type: "reserve", source: { kind: "deck", stage } })}>预订{STAGE[stage]}堆顶（剩 {view.deckCounts[stage]} 张）</button>)}
    </Modal>;
    if (modal.kind === "evolution") overlay = <Modal title="回合末进化" close={close}><Evolution view={view} busy={net.busy || !net.online} send={send}/></Modal>;
  }
  return <main ref={viewport} className="pkm-world" data-party={!!credentials} data-pkm-motion={motion} data-pkm-phase={showTerminal ? "recap" : room?.phase ?? (net.code ? "connecting" : "entry")}>
    <div className="pkm-wrap">
      <header className="pkm-masthead">
        <div className="pkm-brand"><BallMark color="red"/><div><h1>{PKM_TITLE}</h1>
          <p className="pkm-meta">{view?.fan?"同人扩展":"韩版"} · {net.code ? "房号 " + net.code : "两至四人"}</p></div></div>
        <div className="pkm-tools">
          <button type="button" className={btn + " pkm-more"} onClick={() => setModal({ kind: "more" })}><span className="pkm-more-dots" aria-hidden="true">⋯</span>更多</button>
        </div>
      </header>
      {net.emote && <div className="pkm-emote" role="status"><b>{net.emote.name}</b>：{net.emote.label}</div>}
      {net.error && room?.phase !== "playing" && <Info error>{net.error}</Info>}
      {flash && room?.phase !== "playing" && room?.phase !== "finished" && <Info>{flash}</Info>}
      {!net.code ? <Entry net={net}/>
        : !room ? <section className="pkm-paper pkm-waiting" aria-live="polite">{net.error || "正在连接牌桌……"}
          {!credentials && <a className={btn} href={pkmHref()}>返回游戏入口</a>}</section>
        : !room.mySeat ? <ClaimSeat net={net} room={room}/>
        : room.phase === "waiting" ? <Waiting net={net} room={room} flash={setFlash}/>
        : showTerminal && room.finalAction ? <FinalReceipt room={room} action={room.finalAction}/>
        : view && room.phase === "finished" ? <Summary net={net} room={room} view={view} partyHost={!!props.partyHost} openDex={() => setModal({ kind: "pokedex" })}/>
        : view ? <PkxTable net={net} room={room} view={view} left={left} selected={selected} openMore={() => setModal({ kind: "more" })}
          select={c => { setBeat(null); setSelectedId(c?.id ?? ""); }} open={kind => setModal({ kind })}
          showPlayer={id => setModal({ kind: "player", id })} inspectCard={card => setModal({ kind: "card", card })}
          capture={cardId => void send({ type: "capture", cardId })} reserve={cardId => void send({ type: "reserve", source: { kind: "market", cardId } })}
          take={balls => void send({ type: "take", balls })}
          fan={view.fan ? { openEntry: id => setFanReq(r => ({ id, n: (r?.n ?? 0) + 1 })), openTab: t => setFanReq(r => ({ tab: t, n: (r?.n ?? 0) + 1 })) } : undefined}
          flash={flash} beat={beat} motion={motion}/>
        : <p>在等服务器送回你的牌桌。</p>}
      {!showTerminal && overlay}
      {room && view?.fan && room.phase === "playing" && !showTerminal && <FanTable view={view} net={net} room={room} control={{ req: fanReq }}/>}
      {!!net.code && !credentials && <SeatReclaimDialog socket={net.socket} game="pkm" code={net.code}/>}
    </div>
  </main>;
}
