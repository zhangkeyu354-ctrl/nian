import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import {
  CLAIM_MS, HAND, MAX_PLAYERS, POOL_NAME, POOL_HINT, MIN_PLAYERS, MODE_NAME, PUNCT, VOTE_MS, ARRANGE_MS, handKey, renderDeclaration,
  type CharPoolId, type Declaration, type Mode, type Tile, type WMEvent, type WMView,
} from "../../../../packages/word-mahjong/src/index.ts";
import { WM_EMOTES, type WMClientCommand, type WMRoomSnapshot } from "../../../../packages/shared/src/wm-protocol.ts";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { wmSound } from "./sfx.ts";
import { RollingNumber, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { flyTo, measureTiles, reducedMotion } from "./fx.ts";
import { createWMRoom, savedName, useWMRoom } from "./wm-net.ts";
import "./wm.css";

type Net = ReturnType<typeof useWMRoom>;
type Body = WMClientCommand extends infer C ? (C extends unknown ? Omit<C, "version"> : never) : never;

export function WordMahjong(credentials: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search);
  const room = credentials.code ?? q.get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createWMRoom().then((r) => {
      if (r.ok) location.replace(`/?game=wm&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="wm-world wm-center">{err || "正在创建房间…"}{err && <a className="wm-btn" href="/">回大厅</a>}</div>;
  return <WMRoomView code={room} token={credentials.token} />;
}

function WMRoomView({ code, token }: { code: string; token?: string }) {
  const net = useWMRoom(code, { token });
  useRoomErrorToast(net.error);
  const { snap } = net;
  if (net.error && !snap) return <div className="wm-world wm-center">{net.error}<a className="wm-btn" href="/">回大厅</a></div>;
  if (!snap) return <div className="wm-world wm-center">正在进入房间…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  return (
    <TokenRoomLifecycle socket={net.socket} game="wm" code={code} host={!token && host} buttonClass="wm-btn wm-host-btn" tokenKey={"wm-seat-" + code} actionTarget=".wm-top, .wm-lobby .wm-lobby-head">
      <div className="wm-world" data-testid="wm-root">
        {!net.connected && <div className="wm-reconnect" role="status">网络断了，正在重连…</div>}
        {!snap.mySeat ? <Join net={net} snap={snap} /> : snap.stage === "lobby" || !snap.view ? <Lobby net={net} snap={snap} party={!!token} /> : <Game key={snap.match} net={net} snap={snap} party={!!token} />}
        <div className="wm-emote-pops" aria-live="polite">
          {net.emotes.map((e) => <div key={e.at + e.name} className="wm-emote-pop"><b>{e.name}</b><span>{e.emoji}</span></div>)}
        </div>
      </div>
    </TokenRoomLifecycle>
  );
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={"wm-logo" + (small ? " small" : "")}>
      <div className="wm-logo-tiles" aria-hidden="true">{"文字麻将".split("").map((c) => <span key={c} className="wm-tile sm"><b>{c}</b></span>)}</div>
      <small>拼一句话，或凑七个词</small>
    </div>
  );
}

/* ---------- 牌 ---------- */

/** 一张牌。shown：胡牌展示时白板/箭头实际代表的字；tid：动画定位用；i：逐张亮出时的顺序 */
function TileView({ t, size = "md", shown, selected, fresh, onClick, tid, i, dim }: {
  t: Tile; size?: "xs" | "sm" | "md" | "lg"; shown?: string; selected?: boolean; fresh?: boolean; onClick?: () => void; tid?: string; i?: number; dim?: boolean;
}) {
  const cls = "wm-tile " + size + (t.k === "b" ? " blank" : t.k === "a" ? " arrow" : "") + (selected ? " sel" : "") + (fresh ? " fresh" : "") + (dim ? " dim" : "") + (shown ? " shown" : "");
  const face = t.k === "c" ? <b>{t.ch}</b> : t.k === "b" ? (shown ? <b className="fill">{shown}</b> : <i className="wm-face" aria-label="白板"><i /><i /><u /><u /><s /></i>) : (shown ? <b className="fill">{shown}</b> : <i className="wm-arrow-mark" aria-label="左箭头">←</i>);
  const label = t.k === "c" ? t.ch : t.k === "b" ? "白板" : "左箭头";
  const style = i === undefined ? undefined : ({ ["--i" as string]: i } as React.CSSProperties);
  if (!onClick) return <span className={cls} data-tid={tid} style={style} title={label}>{face}{shown && t.k !== "c" && <em className="wm-tile-tag">{t.k === "b" ? "白" : "←"}</em>}</span>;
  return <button type="button" className={cls} data-tid={tid} style={style} aria-label={label} aria-pressed={selected} onClick={onClick}>{face}{fresh && <em className="wm-tile-new">新</em>}</button>;
}

const tileName = (t: Tile) => (t.k === "c" ? `「${t.ch}」` : t.k === "b" ? "白板" : "左箭头");

/* ---------- 进房 ---------- */

function Join({ net, snap }: { net: Net; snap: WMRoomSnapshot }) {
  const [name, setName] = useState(savedName());
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="wm-panel wm-join">
      <Logo />
      <div className="wm-sheet">
        <p className="wm-join-meta">房间 <b className="wm-code-big">{snap.code}</b> · 已有 {snap.players.length} 人</p>
        <label className="wm-field">
          <span>你的昵称</span>
          <input data-testid="wm-name" value={name} placeholder="比如：小张" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="wm-btn wm-primary" data-testid="wm-claim" disabled={!name.trim() || busy}
          onClick={async () => { setBusy(true); feel("submit"); setMsg((await net.claim([...name.trim()].slice(0, 12).join(""))) ?? ""); setBusy(false); }}>
          {busy ? "加入中…" : name.trim() ? "加入房间" : "先填昵称"}
        </button>
        <button className="wm-btn wm-ghost" onClick={() => setRules(true)}>看看怎么玩</button>
        {snap.stage === "game" && <p className="wm-note">这一局已经开始，等这局结束就能加入。</p>}
        {(net.error || msg) && <p className="wm-error">{net.error || msg}</p>}
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

/* ---------- 房间 ---------- */

function Lobby({ net, snap, party }: { net: Net; snap: WMRoomSnapshot; party: boolean }) {
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const host = !!me?.host;
  const n = snap.players.length;
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [rules, setRules] = useState(false);
  const need = n < MIN_PLAYERS ? `还差 ${MIN_PLAYERS - n} 人才能开始` : "";
  const act = async (a: Parameters<Net["lobby"]>[0]) => { feel("tap"); setMsg((await net.lobby(a)) ?? ""); };
  const humans = snap.players.filter((p) => !p.bot);
  return (
    <div className="wm-panel wm-lobby" data-testid="wm-lobby">
      <div className="wm-lobby-head"><Logo small /></div>
      {!party && <section className="wm-sec wm-invite">
        <div><small>房间号</small><b className="wm-code-big">{snap.code}</b></div>
        <button className="wm-btn" onClick={() => { feel("tap"); void navigator.clipboard?.writeText(location.href).then(() => { setCopied(true); toast("邀请链接已复制，发给朋友就能加入", "success", 2200); }, () => toast("复制失败，请手动复制地址栏", "warn")); }}>
          {copied ? "已复制链接" : "复制邀请链接"}
        </button>
      </section>}
      <section className="wm-sec">
        <h4>玩家 <small>{n} / {MAX_PLAYERS} 人</small></h4>
        <ul className="wm-players">
          {snap.players.map((p) => (
            <li key={p.playerId} className={p.connected || p.bot ? "" : "off"}>
              <span className="wm-name">{p.name}</span>
              {p.host && <em className="host">房主</em>}
              {p.playerId === snap.mySeat && <em className="me">我</em>}
              {p.bot && <em>人机</em>}
              {!p.connected && !p.bot && <em className="off">离线</em>}
              {p.wins > 0 && <span className="wm-wins">胡 {p.wins} 次</span>}
              {host && p.bot && <button className="wm-btn wm-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>移除</button>}
            </li>
          ))}
        </ul>
        {host && <button className="wm-btn wm-dashed" data-testid="wm-add-bot" disabled={n >= MAX_PLAYERS} onClick={() => act({ type: "ADD_BOT" })}>{n >= MAX_PLAYERS ? `最多 ${MAX_PLAYERS} 人` : "＋ 加一个人机（只会打牌，不会胡）"}</button>}
        {host && humans.length > 1 && <HostKickList players={humans.map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />}
      </section>
      <section className="wm-sec wm-pool" data-testid="wm-pool">
        <h4>字池 <small>{host ? "房主选，开局前可换" : "房主来选"}</small></h4>
        <div className="wm-pool-row">
          {(["spoken", "mixed", "written"] as CharPoolId[]).map((id) => (
            <button key={id} className={"wm-btn wm-pool-btn" + (snap.pool === id ? " on" : "")} disabled={!host} aria-pressed={snap.pool === id}
              onClick={() => { if (snap.pool !== id) void act({ type: "SET_POOL", pool: id }); }}>
              <b>{POOL_NAME[id]}</b><small>{POOL_HINT[id]}</small>
            </button>
          ))}
        </div>
      </section>
      <section className="wm-sec wm-howto">
        <h4>三句话学会</h4>
        <ol>
          <li>每人 13 张字牌，轮到你摸一张、打一张。</li>
          <li>14 张拼成<b>一句话</b>，或凑成<b>七个两字词</b>，就能喊胡。</li>
          <li>算不算数全桌审判：准了不少于驳回，就胡了。</li>
        </ol>
        <button className="wm-btn wm-ghost" onClick={() => setRules(true)}>完整规则</button>
      </section>
      {!party && <a className="wm-btn wm-ghost" href="/">回大厅</a>}
      {msg && <p className="wm-error">{msg}</p>}
      <div className="wm-dock">
        {host
          ? <button className="wm-btn wm-primary" data-testid="wm-start" disabled={!!need} onClick={() => { feel("submit"); void act({ type: "START" }); }}>{need || `开始游戏 · ${n} 人`}</button>
          : <button className="wm-btn wm-primary" disabled>{need || "等房主开始…"}</button>}
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="wm-modal" role="dialog" aria-label="文字麻将规则" onClick={onClose}>
      <div className="wm-modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>文字麻将规则</h3>
        <ul>
          <li>一副 136 张：常用汉字 132 张（同一个字最多 4 张，每局重新配），白板 2 张，左箭头 2 张。</li>
          <li>2–4 人。每人 13 张，庄家先摸。轮到你自动摸一张，然后可以胡，或打出一张。</li>
          <li><b>吃</b>：只有下家能吃上家刚打出的牌（不要求成词），吃了不摸牌，照样打一张。没有碰。</li>
          <li><b>胡</b>：别人打出的牌任何人都能拿来胡，胡比吃优先；几个人同时喊胡，离出牌人最近的下家方向优先。</li>
          <li>两种胡法：① <b>一句话</b>：14 张按顺序拼成一句话，可以拖动排序、加标点断句，标点不占牌；② <b>七小对</b>：14 张组成 7 个两字词。</li>
          <li><b>白板</b>当任意一个字，胡牌时填上。<b>左箭头</b>重复它左边的字，不能放第一位；七小对里「哈 + ←」就是「哈哈」。</li>
          <li>胡牌由其他人投票：提出的人不投，同意不少于反对就通过，20 秒没投算同意。</li>
          <li>没通过：自摸的照常打一张；胡别人的牌没通过，那张牌留在弃牌区，轮到出牌人的下家摸牌。同一手牌被否后不能原样再提。</li>
          <li>有人胡就结束这一局，房间记下每人胡了几次。牌堆摸完没人胡就流局，庄家不变；有人胡则他下局坐庄。</li>
        </ul>
        <button className="wm-btn wm-primary" onClick={onClose}>知道了</button>
      </div>
    </div>
  );
}

/* ---------- 对局 ---------- */

function useNow(now: () => number, on: boolean) {
  const [t, setT] = useState(now());
  const ref = useRef(now);
  ref.current = now;
  useEffect(() => {
    if (!on) return;
    setT(ref.current());
    const id = setInterval(() => setT(ref.current()), 250);
    return () => clearInterval(id);
  }, [on]);
  return t;
}

function Countdown({ deadline, total, now }: { deadline: number | null; total: number; now: () => number }) {
  const t = useNow(now, deadline !== null);
  if (deadline === null) return null;
  const left = Math.max(0, deadline - t);
  return (
    <span className={"wm-count" + (left < 5000 ? " urgent" : "")} aria-label={`剩 ${Math.ceil(left / 1000)} 秒`}>
      <i style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
      <b>{Math.ceil(left / 1000)}</b>
    </span>
  );
}

const who = (v: WMView, i: number) => (i === v.me ? "你" : v.players[i]?.name ?? "?");
function describe(e: WMEvent, v: WMView): string {
  switch (e.t) {
    case "DRAW": return `${who(v, e.who)}摸了一张`;
    case "DISCARD": return `${who(v, e.who)}打出${tileName(e.tile)}`;
    case "CHI": return `${who(v, e.who)}抢走了${tileName(e.tile)}`;
    case "CALL": return e.from === null ? `${who(v, e.who)}自摸喊胡！` : `${who(v, e.who)}要胡${who(v, e.from)}打的牌！`;
    case "CANCEL": return `${who(v, e.who)}想了想，还是算了`;
    case "VOTED": return `审判：准了 ${e.agree}，驳回 ${e.reject}，${e.pass ? "准了" : "驳回"}`;
    case "WIN": return `${who(v, e.who)}胡了！`;
    case "EXHAUST": return "牌摸完了，没人凑出一句人话";
  }
}

type StampKind = "hu" | "ok" | "no" | "flat";
/** 盖章式的大字提示：喊胡、投票通过/不算、流局 */
function Stamp({ text, kind, sub }: { text: string; kind: StampKind; sub?: string }) {
  return (
    <div className={"wm-stamp " + kind} role="status" aria-live="assertive">
      <div className="wm-stamp-seal"><b>{text}</b></div>
      {sub && <p>{sub}</p>}
    </div>
  );
}

function Game({ net, snap, party }: { net: Net; snap: WMRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [arrange, setArrange] = useState<null | "self">(null);
  const [log, setLog] = useState(false);
  const [order, setOrder] = useState<number[]>([]);
  const [sound, setSound] = useState(soundOn());
  const [stamp, setStamp] = useState<{ text: string; kind: StampKind; sub?: string; key: number } | null>(null);
  const [shake, setShake] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const rects = useRef(new Map<string, DOMRect>());
  const seen = useRef(v.eventNo);
  const send = async (b: Body) => {
    if (busy) return null;
    setBusy(true);
    const err = await net.send({ ...b, version: snap.version } as WMClientCommand);
    setBusy(false);
    if (err) { toast(err, "warn"); feel("lose"); setShake((k) => k + 1); }
    return err;
  };
  // 手牌本地顺序：新摸的牌排最后，玩家可以点「整理」按字排
  const handIds = v.hand.map((t) => t.id).join(",");
  useEffect(() => {
    setOrder((prev) => {
      const ids = v.hand.map((t) => t.id);
      const kept = prev.filter((id) => ids.includes(id));
      return [...kept, ...ids.filter((id) => !kept.includes(id))];
    });
    setSel(null);
  }, [handIds]);
  // 新事件：摸牌、出牌、吃牌飞牌动画，喊胡、投票结果盖章，配轻音效
  useLayoutEffect(() => {
    const el = root.current;
    const fresh = v.eventNo - seen.current;
    const list = fresh > 0 ? v.events.slice(-Math.min(fresh, v.events.length)) : [];
    seen.current = v.eventNo;
    const old = rects.current;
    const seatBox = (i: number) => el?.querySelector(`[data-seat="${i}"] .wm-backs, [data-seat="${i}"] .wm-seat-head`)?.getBoundingClientRect();
    for (const e of list) {
      if (!el) break;
      if (e.t === "DISCARD") {
        const target = el.querySelector<HTMLElement>(`.wm-discards [data-tid="${e.tile.id}"]`);
        const from = old.get(String(e.tile.id)) ?? seatBox(e.who);
        if (target && from) flyTo(from, target);
        wmSound("plop");
      } else if (e.t === "CHI") {
        const from = old.get(String(e.tile.id));
        const target = e.who === v.me ? el.querySelector<HTMLElement>(`.wm-hand [data-tid="${e.tile.id}"]`) : el.querySelector<HTMLElement>(`[data-seat="${e.who}"] .wm-backs > i:last-child`);
        if (target && from) flyTo(from, target, 460);
        wmSound("grab");
        toast(e.who === v.me ? `你把${tileName(e.tile)}抢过来了` : `${v.players[e.who].name} 把${tileName(e.tile)}抢走了`, "info", 1600);
      } else if (e.t === "DRAW") {
        if (e.who === v.me) wmSound("draw");
      } else if (e.t === "CALL") {
        setStamp({ text: "胡", kind: "hu", sub: e.from === null ? `${who(v, e.who)}：自摸！` : `${who(v, e.who)}：这张我要了！`, key: v.eventNo });
        feel("stamp", { sound: false }); wmSound("stamp");
        el.classList.remove("quake"); void el.offsetWidth; el.classList.add("quake");
      } else if (e.t === "VOTED") {
        setStamp({ text: e.pass ? "准了" : "驳回", kind: e.pass ? "ok" : "no", sub: e.pass ? `准了 ${e.agree} · 驳回 ${e.reject}` : `驳回 ${e.reject} 比 ${e.agree}，回去重新组织语言`, key: v.eventNo });
        feel(e.pass ? "win" : "lose", { sound: false }); wmSound(e.pass ? "ok" : "no");
      } else if (e.t === "CANCEL") {
        toast(`${who(v, e.who)}想了想，还是算了`, "info", 1800);
      }
    }
  });
  useLayoutEffect(() => { if (root.current) rects.current = measureTiles(root.current); });
  useEffect(() => {
    if (!stamp) return;
    const id = setTimeout(() => setStamp(null), reducedMotion() ? 900 : 1400);
    return () => clearTimeout(id);
  }, [stamp?.key]);

  const hand = order.map((id) => v.hand.find((t) => t.id === id)).filter((t): t is Tile => !!t);
  const myTurn = v.phase === "TURN" && v.turn === v.me;
  const fresh = myTurn && v.events.at(-1)?.t === "DRAW" ? v.hand.at(-1)?.id : undefined;
  const claimable = v.phase === "CLAIM" && v.last && v.last.by !== v.me && !v.myClaim;
  const isNext = v.last ? (v.last.by + 1) % v.players.length === v.me : false;
  const arranging = v.phase === "ARRANGE" && v.arrange?.who === v.me;
  const mustVote = v.phase === "VOTE" && v.vote && v.vote.who !== v.me && v.vote.myVote === null;
  useTurnAlert(!!(myTurn || claimable || arranging || mustVote), { sound: false });
  useEffect(() => { if (v.phase !== "TURN" || v.turn !== v.me) setArrange(null); }, [v.phase, v.turn, v.me]);
  const lastEvents = v.events.slice(-3).map((e) => describe(e, v));
  const blockedSelf = v.myRejected !== null && v.myRejected === handKey(v.hand.map((t) => t.id));

  if (v.phase === "FINISHED") return <Final net={net} snap={snap} party={party} />;

  let status: React.ReactNode;
  let actions: React.ReactNode = null;
  if (v.phase === "TURN") {
    if (myTurn) {
      status = <>轮到你了：打一张，或者胡</>;
      const t = sel !== null ? v.hand.find((x) => x.id === sel) : undefined;
      actions = <>
        <button className="wm-btn wm-hu-soft" data-testid="wm-hu" disabled={busy || blockedSelf} onClick={() => { feel("select"); setArrange("self"); }}>{blockedSelf ? "这手牌刚被否" : "胡牌"}</button>
        <button className="wm-btn wm-primary" data-testid="wm-discard" disabled={busy || !t} onClick={() => { if (t) { feel("submit"); void send({ type: "DISCARD", tile: t.id }); } }}>{t ? `打出${tileName(t)}` : "先选一张牌"}</button>
      </>;
    } else status = <>等 <b>{who(v, v.turn)}</b> 出牌…</>;
  } else if (v.phase === "CLAIM" && v.last) {
    const t = v.last.tile;
    if (v.last.by === v.me) status = <>你打出了{tileName(t)}，等大家表态</>;
    else if (v.myClaim) status = <>已选择「{({ PASS: "过", DRAW: "摸牌", CHI: "吃", HU: "胡" } as const)[v.myClaim]}」，等其他人…</>;
    else {
      status = <>{who(v, v.last.by)}打出 <TileView t={t} size="sm" />{isNext ? "，你是下家" : ""}</>;
      actions = <>
        <button className="wm-btn wm-hu" data-testid="wm-claim-hu" disabled={busy} onClick={() => { feel("select"); void send({ type: "CLAIM", response: "HU" }); }}>胡</button>
        {isNext && <button className="wm-btn" data-testid="wm-chi" disabled={busy} onClick={() => { feel("select"); void send({ type: "CLAIM", response: "CHI" }); }}>吃{tileName(t)}</button>}
        <button className="wm-btn wm-primary" data-testid={isNext ? "wm-draw" : "wm-pass"} disabled={busy} onClick={() => { feel("tap"); void send({ type: "CLAIM", response: isNext ? "DRAW" : "PASS" }); }}>{isNext ? "摸牌" : "过"}</button>
      </>;
    }
  } else if (v.phase === "ARRANGE" && v.arrange) {
    status = arranging ? <>你喊了胡，正在摆牌</> : <><b>{who(v, v.arrange.who)}</b> 要胡{tileName(v.arrange.tile)}，正在摆牌…</>;
  } else if (v.phase === "VOTE" && v.vote) {
    status = <><b>{who(v, v.vote.who)}</b> 喊胡了，全桌审判中</>;
  }

  const showArrange = arranging || (arrange === "self" && myTurn);
  return (
    <div className="wm-game" data-testid="wm-game" data-phase={v.phase} ref={root}>
      <header className="wm-top">
        <span className="wm-top-info">
          <span className="wm-top-code">{snap.code}</span>
          <small>第 {snap.match} 局 · <span className="wm-wall" data-testid="wm-wall">牌堆 <RollingNumber value={v.wall} /></span></small>
        </span>
        <button className="wm-btn wm-mini" aria-label={sound ? "关闭音效" : "打开音效"} onClick={() => { setSoundOn(!sound); setSound(!sound); feel("tap"); }}>{sound ? "有声" : "静音"}</button>
        <button className="wm-btn wm-mini" onClick={() => { feel("tap"); setLog(true); }}>记录</button>
      </header>
      <Table v={v} snap={snap} />
      <section className={"wm-status" + (myTurn || claimable || mustVote ? " mine" : "")} data-testid="wm-status" aria-live="polite">
        <p>{status}</p>
        {v.phase === "CLAIM" && <Countdown deadline={v.deadline} total={CLAIM_MS} now={net.now} />}
        {v.phase === "ARRANGE" && !arranging && <Countdown deadline={v.deadline} total={ARRANGE_MS} now={net.now} />}
        <small className="wm-ticker">{lastEvents.join(" · ")}</small>
      </section>
      <section className="wm-me">
        <div className="wm-actions">{actions}</div>
        <div key={shake} className={"wm-hand" + (shake ? " shake" : "") + (myTurn ? " live" : "")} data-testid="wm-hand">
          {hand.map((t) => (
            <TileView key={t.id} t={t} tid={String(t.id)} size="lg" selected={sel === t.id} fresh={fresh === t.id}
              onClick={myTurn ? () => { feel("select", { sound: false }); wmSound("pick"); setSel(sel === t.id ? null : t.id); } : undefined} />
          ))}
        </div>
        <div className="wm-hand-tools">
          <button className="wm-btn wm-mini" onClick={() => { feel("tap"); setOrder(sortTiles(hand).map((t) => t.id)); }}>整理</button>
          <span className="wm-emotes">{WM_EMOTES.map((e) => <button key={e} className="wm-emote" aria-label={"发送 " + e} onClick={() => { feel("tap"); net.emote(e); }}>{e}</button>)}</span>
        </div>
      </section>
      {showArrange && (
        <Arrange
          tiles={arranging && v.arrange ? [...hand, v.arrange.tile] : hand}
          extra={arranging && v.arrange ? v.arrange.tile.id : null}
          deadline={arranging ? v.deadline : null}
          now={net.now}
          busy={busy}
          onCancel={() => { feel("tap"); if (arranging) void send({ type: "CANCEL" }); else setArrange(null); }}
          onSubmit={async (decl) => { feel("submit"); const err = await send({ type: "DECLARE", decl }); if (!err) setArrange(null); }}
        />
      )}
      {v.phase === "VOTE" && v.vote && !stamp && <VotePanel v={v} net={net} busy={busy} send={send} />}
      {stamp && <Stamp key={stamp.key} text={stamp.text} kind={stamp.kind} sub={stamp.sub} />}
      {log && <LogModal v={v} onClose={() => setLog(false)} />}
    </div>
  );
}

const sortTiles = (tiles: Tile[]) => [...tiles].sort((a, b) => (a.k === b.k ? a.ch.localeCompare(b.ch, "zh-Hans-CN-u-co-pinyin") : a.k === "c" ? -1 : b.k === "c" ? 1 : a.k.localeCompare(b.k)));

/** 对手与弃牌区：从下家开始，自己最后 */
function Table({ v, snap }: { v: WMView; snap: WMRoomSnapshot }) {
  const n = v.players.length;
  const seats = Array.from({ length: n }, (_, k) => (v.me + 1 + k) % n);
  return (
    <section className="wm-table" data-testid="wm-table">
      {seats.map((i) => {
        const p = v.players[i];
        const rp = snap.players.find((x) => x.playerId === snap.seats[i]);
        const active = (v.phase === "TURN" && v.turn === i) || (v.phase === "ARRANGE" && v.arrange?.who === i) || (v.phase === "VOTE" && v.vote?.who === i);
        const answered = v.phase === "CLAIM" && v.claimed.includes(i);
        return (
          <div key={i} className={"wm-seat" + (i === v.me ? " me" : "") + (active ? " active" : "")} data-seat={i} data-testid={"wm-seat-" + i}>
            <div className="wm-seat-head">
              <span className="wm-name">{i === v.me ? "我" : p.name}</span>
              {v.dealer === i && <em className="dealer">庄</em>}
              {rp?.bot && <em>人机</em>}
              {rp?.auto && <em className="off">代打</em>}
              {rp && !rp.connected && !rp.bot && <em className="off">离线</em>}
              {answered && <em className="ok">已表态</em>}
              {active && <em className="turn">{v.phase === "TURN" ? "出牌中" : v.phase === "ARRANGE" ? "摆牌中" : "等投票"}</em>}
              <span className="wm-seat-meta">胡 {rp?.wins ?? 0}</span>
            </div>
            {i !== v.me && (
              <div className="wm-backs" aria-label={`${p.count} 张手牌`}>
                {Array.from({ length: p.count }, (_, k) => <i key={k} />)}
                <small>{p.count}</small>
              </div>
            )}
            <div className="wm-discards">
              {p.discards.length ? p.discards.map((t) => <span key={t.id} className="wm-tilt" style={{ ["--tilt" as string]: `${((t.id * 37) % 9) - 4}deg` } as React.CSSProperties}><TileView t={t} tid={String(t.id)} size="xs" fresh={v.last?.tile.id === t.id} /></span>) : <small className="wm-empty">还没打牌</small>}
            </div>
          </div>
        );
      })}
      <Centre v={v} />
    </section>
  );
}

/** 桌子中间：歪歪扭扭的牌堆，加上刚打出的那张牌 */
function Centre({ v }: { v: WMView }) {
  const stacks = Math.ceil(v.wall / 2);
  const last = v.last && (v.phase === "CLAIM" || v.phase === "ARRANGE") ? v.last : null;
  return (
    <div className="wm-centre" aria-hidden="true">
      <div className="wm-pile">
        {Array.from({ length: stacks }, (_, k) => <i key={k} style={{ ["--j" as string]: `${((k * 53) % 7) - 3}deg`, ["--y" as string]: `${((k * 29) % 5) - 2}px` } as React.CSSProperties} />)}
        <small>牌堆还剩 {v.wall} 张</small>
      </div>
      <div className={"wm-spot" + (last ? " on" : "")} key={last?.tile.id ?? "none"}>
        {last ? <>
          <TileView t={last.tile} size="lg" />
          <small>{who(v, last.by)}打的{v.phase === "CLAIM" ? "，谁要？" : ""}</small>
        </> : <small className="wm-empty">{v.phase === "TURN" ? `${who(v, v.turn)}在想打哪张…` : ""}</small>}
      </div>
    </div>
  );
}

/* ---------- 摆牌（胡牌） ---------- */

function Arrange({ tiles, extra, deadline, now, busy, onCancel, onSubmit }: {
  tiles: Tile[]; extra: number | null; deadline: number | null; now: () => number; busy: boolean;
  onCancel: () => void; onSubmit: (d: Declaration) => void;
}) {
  const [mode, setMode] = useState<Mode>("sentence");
  const [order, setOrder] = useState<number[]>(() => tiles.map((t) => t.id));
  const [punct, setPunct] = useState<string[]>(() => Array(HAND + 1).fill(""));
  const [fills, setFills] = useState<Record<string, string>>({});
  const [pick, setPick] = useState<number | null>(null);
  const [gap, setGap] = useState<number | null>(null);
  const drag = useRef<{ id: number; moved: boolean } | null>(null);
  const byId = useMemo(() => new Map(tiles.map((t) => [t.id, t])), [tiles]);
  const decl: Declaration = { mode, order, fills: Object.fromEntries(Object.entries(fills).map(([k, s]) => [k, [...s.trim()][0] ?? ""])), punct: mode === "sentence" ? punct : [] };
  let preview: { chars: string[]; text: string } | null = null;
  let problem = "";
  try { preview = renderDeclaration(decl, tiles); } catch (e) { problem = e instanceof Error ? e.message : "还不能胡"; }
  const move = (id: number, to: number) => setOrder((o) => {
    const from = o.indexOf(id);
    if (from < 0 || from === to) return o;
    const next = o.filter((x) => x !== id);
    next.splice(to, 0, id);
    return next;
  });
  const tap = (id: number) => {
    if (drag.current?.moved) return;
    feel("select");
    if (pick === null) { setPick(id); return; }
    if (pick !== id) move(pick, order.indexOf(id));
    setPick(null);
  };
  const onDown = (id: number) => (e: React.PointerEvent) => { drag.current = { id, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-slot]") as HTMLElement | null;
    if (!el) return;
    const to = Number(el.dataset.slot);
    if (to !== order.indexOf(d.id)) { if (!d.moved) feel("tap"); d.moved = true; setPick(null); move(d.id, to); }
  };
  const onUp = () => { setTimeout(() => { drag.current = null; }, 0); };
  const blanks = order.map((id) => byId.get(id)!).filter((t) => t.k === "b");
  const slot = (id: number, i: number) => {
    const t = byId.get(id)!;
    return (
      <span key={id} className={"wm-slot" + (pick === id ? " picked" : "") + (id === extra ? " extra" : "") + (drag.current?.id === id ? " dragging" : "")} data-slot={i}
        onPointerDown={onDown(id)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onClick={() => tap(id)}>
        <TileView t={t} size="md" shown={t.k === "c" ? undefined : preview?.chars[i] ?? (t.k === "b" ? (fills[id] ? [...fills[id].trim()][0] : undefined) : undefined)} />
      </span>
    );
  };
  return (
    <div className="wm-modal wm-arrange-wrap" role="dialog" aria-label="摆牌胡牌">
      <div className="wm-modal-card wm-arrange" data-testid="wm-arrange">
        <div className="wm-arrange-head">
          <h3>摆好你的 14 张牌</h3>
          {deadline !== null && <Countdown deadline={deadline} total={ARRANGE_MS} now={now} />}
        </div>
        <div className="wm-seg" role="tablist">
          {(["sentence", "pairs"] as Mode[]).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} className={"wm-btn" + (mode === m ? " on" : "")} data-testid={"wm-mode-" + m} onClick={() => { feel("tap"); setMode(m); setGap(null); }}>{MODE_NAME[m]}</button>
          ))}
        </div>
        <p className="wm-hint">{mode === "sentence" ? "按住牌拖动排序，或先点一张、再点要放的位置。点牌之间的小点加标点。" : "每两张一个词，共 7 个词。拖动或点选换位置。"}</p>
        {mode === "sentence" ? (
          <div className="wm-line" data-testid="wm-line">
            {order.map((id, i) => (
              <span key={id} className="wm-cell">
                {slot(id, i)}
                <button type="button" className={"wm-gap" + (punct[i] ? " has" : "") + (gap === i ? " on" : "")} aria-label="加标点" onClick={() => { feel("tap"); setGap(gap === i ? null : i); }}>{punct[i] || "·"}</button>
              </span>
            ))}
          </div>
        ) : (
          <div className="wm-pairs" data-testid="wm-pairs">
            {Array.from({ length: 7 }, (_, w) => (
              <span key={w} className={"wm-pair" + (preview ? " ok" : "")}>{slot(order[2 * w], 2 * w)}{slot(order[2 * w + 1], 2 * w + 1)}</span>
            ))}
          </div>
        )}
        {mode === "sentence" && gap !== null && (
          <div className="wm-punct" data-testid="wm-punct">
            {PUNCT.map((p) => <button key={p} className={"wm-btn wm-mini" + (punct[gap] === p ? " on" : "")} onClick={() => { feel("select"); setPunct((a) => a.map((x, k) => (k === gap ? p : x))); setGap(null); }}>{p}</button>)}
            <button className="wm-btn wm-mini" onClick={() => { feel("tap"); setPunct((a) => a.map((x, k) => (k === gap ? "" : x))); setGap(null); }}>不要</button>
          </div>
        )}
        {blanks.length > 0 && (
          <div className="wm-fills">
            {blanks.map((t, k) => (
              <label key={t.id} className="wm-field inline">
                <span>白板{blanks.length > 1 ? k + 1 : ""} 当作</span>
                <input data-testid={"wm-fill-" + k} value={fills[t.id] ?? ""} placeholder="一个字" onChange={(e) => setFills((f) => ({ ...f, [t.id]: e.target.value }))} />
              </label>
            ))}
          </div>
        )}
        <div className={"wm-preview" + (preview ? " ok" : "")} data-testid="wm-preview">
          {preview ? <><small>大家会看到</small><b>{preview.text}</b></> : <small className="wm-error">{problem}</small>}
        </div>
        <div className="wm-arrange-btns">
          <button className="wm-btn wm-ghost" disabled={busy} onClick={onCancel}>{extra !== null ? "不胡了" : "返回"}</button>
          <button className="wm-btn wm-primary" data-testid="wm-declare" disabled={busy || !preview} onClick={() => onSubmit(decl)}>交给全桌审判</button>
        </div>
      </div>
    </div>
  );
}

/** 胡牌内容：一句话按字排，七小对按词排；reveal 时逐张翻开 */
function Shown({ tiles, chars, decl, reveal = false, size = "sm" }: { tiles: Tile[]; chars: string[]; decl: Declaration; reveal?: boolean; size?: "sm" | "md" }) {
  if (decl.mode === "pairs") {
    return (
      <div className={"wm-pairs shown" + (reveal ? " reveal" : "")}>
        {Array.from({ length: 7 }, (_, w) => (
          <span key={w} className="wm-pair">
            <TileView t={tiles[2 * w]} size={size} i={2 * w} shown={tiles[2 * w].k === "c" ? undefined : chars[2 * w]} />
            <TileView t={tiles[2 * w + 1]} size={size} i={2 * w + 1} shown={tiles[2 * w + 1].k === "c" ? undefined : chars[2 * w + 1]} />
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className={"wm-line shown" + (reveal ? " reveal" : "")}>
      {tiles.map((t, i) => (
        <span key={t.id} className="wm-cell">
          <TileView t={t} size={size} i={i} shown={t.k === "c" ? undefined : chars[i]} />
          {decl.punct[i] && <span className="wm-p" style={{ ["--i" as string]: i } as React.CSSProperties}>{decl.punct[i]}</span>}
        </span>
      ))}
    </div>
  );
}

/** 一句话 / 七个词逐字亮出来 */
function RevealText({ chars, decl }: { chars: string[]; decl: Declaration }) {
  const parts: { c: string; i: number; sep?: boolean }[] = [];
  chars.forEach((c, i) => {
    parts.push({ c, i });
    if (decl.mode === "sentence" && decl.punct[i]) parts.push({ c: decl.punct[i], i, sep: true });
    if (decl.mode === "pairs" && i % 2 === 1 && i < 13) parts.push({ c: " ", i, sep: true });
  });
  const label = parts.map((p) => p.c).join("");
  if (decl.mode === "pairs") {
    // 七小对：两个字一组，不让一个词被拆到两行
    return (
      <p className="wm-reveal-text pairs" data-testid="wm-vote-text" aria-label={label}>
        {Array.from({ length: Math.ceil(chars.length / 2) }, (_, w) => (
          <b key={w} className="wm-word">
            {chars.slice(w * 2, w * 2 + 2).map((c, k) => <span key={k} style={{ ["--i" as string]: w * 2 + k } as React.CSSProperties}>{c}</span>)}
          </b>
        ))}
      </p>
    );
  }
  return (
    <p className="wm-reveal-text" data-testid="wm-vote-text" aria-label={label}>
      {parts.map((p, k) => <span key={k} className={p.c === " " ? "sep gap" : p.sep ? "sep" : ""} style={{ ["--i" as string]: p.i } as React.CSSProperties}>{p.c}</span>)}
    </p>
  );
}

function VotePanel({ v, net, busy, send }: { v: WMView; net: Net; busy: boolean; send: (b: Body) => Promise<string | null> }) {
  const vote = v.vote!;
  const mine = vote.who === v.me;
  const voters = v.players.map((_, i) => i).filter((i) => i !== vote.who);
  return (
    <div className="wm-modal wm-vote-wrap" role="dialog" aria-label="胡牌投票">
      <div className="wm-modal-card wm-vote" data-testid="wm-vote">
        <div className="wm-arrange-head">
          <h3>全桌审判 · {mine ? "你" : v.players[vote.who].name}的{MODE_NAME[vote.decl.mode]}</h3>
          <Countdown deadline={v.deadline} total={VOTE_MS} now={net.now} />
        </div>
        <RevealText chars={vote.chars} decl={vote.decl} />
        <Shown tiles={vote.tiles} chars={vote.chars} decl={vote.decl} reveal />
        <div className="wm-voters" aria-label="投票进度">
          {voters.map((i) => <span key={i} className={vote.voted.includes(i) ? "done" : ""}>{i === v.me ? "我" : v.players[i].name}<em>{vote.voted.includes(i) ? "已判" : "琢磨中"}</em></span>)}
        </div>
        <p className="wm-hint">{vote.from === null ? "自摸" : `抢的是${who(v, vote.from)}打出的牌`} · 准了不少于驳回就算胡，不吭声算准了</p>
        {mine ? (
          <p className="wm-note">等候发落…</p>
        ) : vote.myVote !== null ? (
          <p className="wm-note">你判了「{vote.myVote ? "准了" : "驳回"}」，等其他人…</p>
        ) : (
          <div className="wm-arrange-btns">
            <button className="wm-btn wm-no" data-testid="wm-vote-no" disabled={busy} onClick={() => { feel("lose"); void send({ type: "VOTE", agree: false }); }}>驳回！</button>
            <button className="wm-btn wm-primary" data-testid="wm-vote-yes" disabled={busy} onClick={() => { feel("submit"); void send({ type: "VOTE", agree: true }); }}>准了！</button>
          </div>
        )}
      </div>
    </div>
  );
}

function LogModal({ v, onClose }: { v: WMView; onClose: () => void }) {
  return (
    <div className="wm-modal" role="dialog" aria-label="出牌记录" onClick={onClose}>
      <div className="wm-modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>最近记录</h3>
        <ol className="wm-log">{[...v.events].reverse().map((e, k) => <li key={k}>{describe(e, v)}</li>)}</ol>
        <button className="wm-btn wm-primary" onClick={onClose}>关闭</button>
      </div>
    </div>
  );
}

function Confetti() {
  return (
    <div className="wm-confetti" aria-hidden="true">
      {Array.from({ length: 24 }, (_, i) => <i key={i} style={{ ["--x" as string]: `${(i * 41) % 100}%`, ["--d" as string]: `${(i % 8) * 0.12}s`, ["--r" as string]: `${(i * 67) % 360}deg`, ["--c" as string]: ["#ff9b52", "#8fd3b6", "#e0574a", "#ffd36b"][i % 4] } as React.CSSProperties} />)}
    </div>
  );
}

/** 结算：先亮出胡牌那一手（逐张翻开、逐字亮出），再给出全桌最后一手和累计胡牌次数 */
function Final({ net, snap, party }: { net: Net; snap: WMRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const r = v.result!;
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const won = r.kind === "win" && r.who === v.me;
  const revealMs = reducedMotion() ? 0 : r.kind === "win" ? 14 * 90 + 900 : 700;
  const [done, setDone] = useState(revealMs === 0);
  useEffect(() => {
    feel("stamp", { sound: false }); wmSound(r.kind === "win" ? "stamp" : "flat");
    if (!revealMs) return;
    const id = setTimeout(() => { setDone(true); feel(r.kind === "win" ? "win" : "lose", { sound: false }); if (r.kind === "win") wmSound("ok"); }, revealMs);
    return () => clearTimeout(id);
  }, []);
  const chars = r.decl ? renderSafe(r.decl, r.tiles) : [];
  const ranked = snap.seats.map((id, i) => ({ i, p: snap.players.find((x) => x.playerId === id) })).sort((a, b) => (b.p?.wins ?? 0) - (a.p?.wins ?? 0));
  const others = v.hands ? v.hands.map((h, i) => ({ h, i })).filter(({ i }) => !(r.kind === "win" && r.who === i)) : [];
  return (
    <div className={"wm-panel wm-final" + (won ? " won" : "") + (done ? " done" : "")} data-testid="wm-final">
      {r.kind === "win" && done && <Confetti />}
      {r.kind === "win" && r.who !== null && r.decl ? (
        <section className="wm-final-hero">
          <div className="wm-seal" aria-hidden="true"><b>胡</b></div>
          <p className="wm-result">{won ? "你胡了！" : `${v.players[r.who].name} 胡了`}</p>
          <p className="wm-hint">{MODE_NAME[r.decl.mode]} · {r.from === null ? "自摸" : `胡的是${who(v, r.from)}打出的牌`}</p>
          <figure className="wm-share" data-testid="wm-final-text">
            <div className="wm-share-head"><span>作文 · 《第 {snap.match} 局》</span><span>作者：<b>{v.players[r.who].name}</b></span></div>
            <em className="wm-grade" aria-hidden="true">优</em>
            <RevealText chars={chars} decl={r.decl} />
            <figcaption>批语：全桌审判通过 · 文字麻将</figcaption>
          </figure>
          {done && <button className="wm-btn wm-mini wm-copy" onClick={() => { feel("tap"); void navigator.clipboard?.writeText(`「${r.text}」—— ${v.players[r.who!].name} 在文字麻将胡的`).then(() => toast("复制好了，去群里显摆吧", "success", 1800), () => toast("复制失败，截图也行", "warn")); }}>复制这句</button>}
        </section>
      ) : (
        <section className="wm-final-hero flat">
          <div className="wm-seal flat" aria-hidden="true"><b>流</b></div>
          <p className="wm-result">流局</p>
          <p className="wm-hint">136 张牌摸完了，全桌没凑出一句人话。庄家不变，再来。</p>
        </section>
      )}
      {done && (
        <div className="wm-final-rest">
          {others.length > 0 && (
            <section className="wm-sec">
              <h4>大家的最后一手</h4>
              {others.map(({ h, i }) => (
                <div key={i} className="wm-last-hand">
                  <span className="wm-name">{i === v.me ? "我" : v.players[i].name}</span>
                  <div>{sortTiles(h).map((t) => <TileView key={t.id} t={t} size="xs" />)}</div>
                </div>
              ))}
            </section>
          )}
          <section className="wm-sec">
            <h4>本房间胡牌次数 <small>共 {snap.match} 局{snap.exhausts ? `，流局 ${snap.exhausts}` : ""}</small></h4>
            <ul className="wm-players">
              {ranked.map(({ i, p }) => (
                <li key={i} className={r.kind === "win" && r.who === i ? "win" : ""}>
                  <span className="wm-name">{i === v.me ? "我" : v.players[i].name}</span>
                  {p?.host && <em className="host">房主</em>}
                  <span className="wm-wins">胡 <RollingNumber value={p?.wins ?? 0} /> 次</span>
                </li>
              ))}
            </ul>
          </section>
          {!party && <a className="wm-btn wm-ghost" href="/">回大厅</a>}
        </div>
      )}
      <div className="wm-dock">
        {me?.host
          ? <button className="wm-btn wm-primary" data-testid="wm-again" disabled={!done} onClick={() => { feel("submit"); void net.lobby({ type: "START" }); }}>再来一局{r.kind === "win" && r.who !== null ? `（${v.players[r.who].name}坐庄）` : ""}</button>
          : <button className="wm-btn wm-primary" disabled>等房主开下一局…</button>}
      </div>
    </div>
  );
}

const renderSafe = (decl: Declaration, tiles: Tile[]) => {
  try { return renderDeclaration(decl, tiles).chars; } catch { return tiles.map((t) => t.ch); }
};
