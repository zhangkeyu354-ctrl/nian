import { useScrollTop } from "../scroll-top.ts";
import { Die, DiceTray } from "./dice.tsx";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import {
  ltRanking, CUPS, DEVIL_MIN, HAND, KIND_NAME, MAX_PLAYERS, MIN_PLAYERS, MODES, REVEAL_MS,
  type LTEvent, type LTView, type Mode, type Order,
} from "../../../../packages/liars-tavern/src/index.ts";
import { LT_EMOTES, type LTRoomSnapshot } from "../../../../packages/shared/src/lt-protocol.ts";
import { feel, tableSound, unlockTableAudio, setTableSound } from "./table-audio.ts";
import { soundOn } from "../drawing/feel.ts";
import { toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { createLTRoom, savedName, useLTRoom } from "./lt-net.ts";
import { CardBack, CardFace, Cup, Seal } from "./art.tsx";
import { Patron, type Mood } from "./characters.tsx";
import "./lt.css";
import "./night.css";
import "./table.css";

type Net = ReturnType<typeof useLTRoom>;

export function LiarsTavern(credentials: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search);
  const room = credentials.code ?? q.get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createLTRoom().then((r) => {
      if (r.ok) location.replace(`/?game=lt&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="lt-world lt-center"><Spinner />{err || "正在开一张桌子…"}{err && <a className="lt-btn" href="/">回大厅</a>}</div>;
  return <LTRoomView code={room} token={credentials.token} />;
}

function Spinner() {
  return <span className="lt-spinner" aria-hidden="true"><Cup state="full" size={30} /></span>;
}

function LTRoomView({ code, token }: { code: string; token?: string }) {
  const net = useLTRoom(code, { token });
  useRoomErrorToast(net.error);
  const { snap } = net;
  useScrollTop(snap?.stage === "game" ? (snap.view?.phase === "FINISHED" ? "over" : "game") : "lobby");
  if (net.error && !snap) return <div className="lt-world lt-center">{net.error}<a className="lt-btn" href="/">回大厅</a></div>;
  if (!snap) return <div className="lt-world lt-center"><Spinner />正在进门…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  return (
    <TokenRoomLifecycle socket={net.socket} game="lt" code={code} host={!token && host} buttonClass="lt-btn lt-host-btn" tokenKey={"lt-seat-" + code} actionTarget=".lt-top, .lt-lobby .lt-lobby-head">
      <div className="lt-world" data-testid="lt-root" data-own-click-sound="" onPointerDownCapture={unlockTableAudio} onKeyDownCapture={unlockTableAudio}>
        {!net.connected && <div className="lt-reconnect" role="status">网络断了，正在重连…</div>}
        {snap.kicked ? <KickedView party={!!token} /> : !snap.mySeat ? <Join net={net} snap={snap} /> : snap.stage === "lobby" || !snap.view ? <Lobby net={net} snap={snap} party={!!token} /> : snap.view.me < 0 ? <p className="lt-note">已入座，等房主开下一局…</p> : <Game key={snap.match} net={net} snap={snap} party={!!token} />}
        <div className="lt-emote-pops" aria-live="polite">
          {net.emotes.filter((e) => e.emoji && (e.seat < 0 || !snap.view || snap.stage === "lobby")).map((e) => <div key={e.at + e.name} className="lt-emote-pop"><b>{e.name}</b><span>{e.emoji}</span></div>)}
        </div>
      </div>
    </TokenRoomLifecycle>
  );
}

function KickedView({ party }: { party: boolean }) {
  return (
    <div className="lt-panel lt-kicked" data-testid="lt-kicked">
      <div className="lt-sheet">
        <h2>你已被移出本局</h2>
        {party
          ? <p className="lt-kicked-note">这局结束后会自动回到房间，语音不受影响。</p>
          : <><p className="lt-kicked-note">你的座位已由人机接替继续完成本局。</p><a className="lt-btn lt-primary" href="/?game=lt">回到骗子酒馆大厅</a></>}
      </div>
    </div>
  );
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={"lt-logo" + (small ? " small" : "")}>
      <h1><img src="/assets/hall/lt-wide.webp" alt="骗子酒馆" /></h1>
    </div>
  );
}

function Join({ net, snap }: { net: Net; snap: LTRoomSnapshot }) {
  const [name, setName] = useState(savedName());
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="lt-panel lt-join lt-enter">
      <Logo />
      <div className="lt-sheet">
        <p className="lt-join-meta">桌号 <b className="lt-code-big">{snap.code}</b> · 已有 {snap.players.length} 人</p>
        <label className="lt-field">
          <span>你的昵称</span>
          <input data-testid="lt-name" value={name} maxLength={12} placeholder="比如：老张" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="lt-btn lt-primary" data-testid="lt-claim" disabled={!name.trim() || busy}
          onClick={async () => { setBusy(true); feel("submit"); setMsg((await net.claim(name.trim())) ?? ""); setBusy(false); }}>
          {busy ? "入座中…" : name.trim() ? "入座" : "先填昵称"}
        </button>
        <button className="lt-btn lt-ghost" onClick={() => setRules(true)}>看看怎么玩</button>
        {snap.stage === "game" && <p className="lt-note">这一桌已经开局。输入原来的昵称就能接回座位。</p>}
        {(net.error || msg) && <p className="lt-error">{net.error || msg}</p>}
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function Lobby({ net, snap, party }: { net: Net; snap: LTRoomSnapshot; party: boolean }) {
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const host = !!me?.host;
  const n = snap.players.length;
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const need = n < MIN_PLAYERS ? `还差 ${MIN_PLAYERS - n} 人才能开局` : n > MAX_PLAYERS ? `最多 ${MAX_PLAYERS} 人` : "";
  const act = async (a: Parameters<Net["lobby"]>[0]) => {
    feel("tap");
    setMsg((await net.lobby(a)) ?? "");
  };
  const humans = snap.players.filter((p) => !p.bot);
  return (
    <div className="lt-panel lt-lobby lt-enter" data-testid="lt-lobby">
      <div className="lt-lobby-head"><Logo small /></div>

      {!party && <section className="lt-sec lt-invite">
        <div>
          <small>桌号</small>
          <b className="lt-code-big">{snap.code}</b>
        </div>
        <button className="lt-btn" onClick={() => { feel("tap"); void navigator.clipboard?.writeText(location.href).then(() => toast("邀请链接已复制，发给朋友就能入座", "success", 2200), () => toast("复制失败，请手动复制地址栏", "warn")); }}>
          复制邀请链接
        </button>
      </section>}

      <section className="lt-sec">
        <h4>酒客 <small>{n} / {MAX_PLAYERS} 人</small></h4>
        <ul className="lt-players">
          {snap.players.map((p, i) => (
            <li key={p.playerId} className={p.connected || p.bot ? "" : "off"}>
              <span className="lt-face-chip"><Patron who={i} size={34} /></span>
              <span className="lt-name">{p.name}</span>
              {p.host && <em className="host">房主</em>}
              {p.playerId === snap.mySeat && <em className="me">我</em>}
              {p.bot && <em>人机</em>}
              {!p.connected && !p.bot && <em className="off">离线</em>}
              {host && p.bot && <button className="lt-btn lt-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>请走</button>}
            </li>
          ))}
        </ul>
        {host && (
          <button className="lt-btn lt-dashed" data-testid="lt-add-bot" disabled={n >= MAX_PLAYERS} onClick={() => act({ type: "ADD_BOT" })}>
            {n >= MAX_PLAYERS ? `一桌最多 ${MAX_PLAYERS} 人` : "＋ 拉一个人机入座"}
          </button>
        )}
        {host && humans.length > 1 && (
          <HostKickList players={humans.map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />
        )}
      </section>

      <section className="lt-sec">
        <div className="lt-row">
          <h4>模式 {!host && <small>（房主来选）</small>}</h4>
          <div className="lt-modes">
            {(Object.keys(MODES) as Mode[]).map((m) => (
              <button key={m} className={"lt-btn" + (snap.mode === m ? " on" : "")} disabled={!host} aria-pressed={snap.mode === m} data-testid={"lt-mode-" + m} onClick={() => act({ type: "SET_MODE", mode: m })}>
                {MODES[m].name}
              </button>
            ))}
          </div>
          <p className="lt-mode-blurb" data-testid="lt-mode-blurb">{MODES[snap.mode].blurb}{snap.mode === "devil" && n < DEVIL_MIN ? `（现在只有 ${n} 人，恶魔牌暂时不出现）` : ""}</p>
        </div>
      </section>

      <section className="lt-sec">
        <div className="lt-row">
          <h4>每手限时 <small>超时由人机代打</small></h4>
          <div className="lt-seg">
            {([30, 60, 0] as const).map((s) => (
              <button key={s} className={"lt-btn" + (snap.seconds === s ? " on" : "")} disabled={!host} aria-pressed={snap.seconds === s} data-testid={"lt-seconds-" + s} onClick={() => act({ type: "SET_SECONDS", seconds: s })}>
                {s ? `${s} 秒` : "不限时"}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="lt-sec lt-howto">
        <h4>三句话学会</h4>
        <ol>
          {snap.mode === "dice" ? <>
            <li>只看自己的 5 颗骰子，猜全桌同一点数的总数。</li>
            <li>上家喊两个 4 点，你可以喊两个 5 点，或三个任意点数。</li>
            <li>不信就揭穿。实数不够上家喝，够了你喝。喝到毒酒出局。</li>
          </> : <>
          <li>每轮翻一张<b>目标牌</b>（A、K或Q），每人 5 张牌。</li>
          <li>轮到你就扣下 1–3 张，说它们<b>都是目标牌</b>，真假随你；小丑什么都能装。</li>
          <li>不信上家就<b>揭穿</b>：有假牌上家喝一杯，全是真的你喝。6 杯里藏着 1 杯毒酒。</li>
          </>}
        </ol>
        <button className="lt-btn lt-ghost" onClick={() => setRules(true)}>完整规则</button>
      </section>

      {!party && <a className="lt-btn lt-ghost" href="/">回大厅</a>}
      {msg && <p className="lt-error">{msg}</p>}
      <div className="lt-dock">
        {host ? (
          <button className="lt-btn lt-primary" data-testid="lt-start" disabled={!!need} onClick={() => { feel("submit"); void act({ type: "START" }); }}>
            {need || `开局 · ${n} 人 · ${MODES[snap.mode].name}`}
          </button>
        ) : (
          <button className="lt-btn lt-primary" disabled>{need || "等房主开局…"}</button>
        )}
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="lt-modal" role="dialog" aria-label="规则" onClick={onClose}>
      <div className="lt-panel lt-sheet-modal" onClick={(e) => e.stopPropagation()}>
        <h3>怎么玩</h3>
        <div className="lt-rule-cards">
          {(["bread", "cheese", "apple", "rat"] as const).map((k) => <CardFace key={k} kind={k} size="sm" />)}
        </div>
        <ul className="lt-rules">
          <li>按桌上人数组牌，每人 5 张、正好发完，方便算牌：2 人 3/3/3+1 小丑，3 人 4/4/4+3，4 人 6/6/6+2，5 人 7/7/7+4，6 人 9/9/9+3，7 人 10/10/10+5，8 人 12/12/12+4（A/K/Q 各几张 + 小丑）。有人出局后下一轮按剩余人数重新组牌。</li>
          <li>每轮开始翻一张<b>目标牌</b>（A、K、Q三选一），还在桌上的人每人发 5 张。</li>
          <li>轮到你：扣下 1–3 张，声称都是目标牌；或者<b>揭穿上家</b>刚扣下的牌。每轮第一手不能揭穿。</li>
          <li>小丑什么都能装，永远算真话。</li>
          <li>揭穿时翻开上家那几张：只要有一张不是目标牌也不是小丑，上家喝一杯；全是真的，揭穿的人喝一杯。</li>
          <li>每人面前 6 杯酒，其中 1 杯有毒，谁也不知道是哪杯。喝过的杯子不会再满上，越往后越危险。喝到毒酒就出局。</li>
          <li>手牌出完的人这一轮先歇着。如果只剩你手里有牌，你必须揭穿上家。</li>
          <li>有人喝完酒，重新洗牌、翻目标牌、开下一轮：抓到撒谎的那人先出；没抓到，就由揭穿那人的下家先出。</li>
          <li>最后还坐在桌上的人赢。</li>
        </ul>
        <h4 className="lt-rules-sub">叫骰</h4><p>{MODES.dice.blurb}</p>
        <h4 className="lt-rules-sub">恶魔牌模式</h4>
        <div className="lt-rule-cards"><CardFace kind="bread" size="sm" devil /></div>
        <ul className="lt-rules">
          <li>桌上还有 3 人以上时，每轮目标牌里有一张带恶魔记号，它就是恶魔牌（不一定发到谁手里）。</li>
          <li>恶魔牌算真话，但只能单独扣下，不能和别的牌一起出。</li>
          <li>有人揭穿时翻出恶魔牌：出它的人不用喝，揭穿的人和其他手里还有牌的人都要各喝一杯。手牌已经出完的人逃过一劫。</li>
          <li>只剩 2 人时恶魔牌不再出现。</li>
        </ul>
        <button className="lt-btn lt-primary" onClick={onClose}>知道了</button>
      </div>
    </div>
  );
}

function useNow(now: () => number, ms = 250) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now();
}

function Timer({ deadline, total, now, urgent }: { deadline: number | null; total: number; now: () => number; urgent: boolean }) {
  const t = useNow(now);
  const left = deadline ? Math.max(0, Math.ceil((deadline - t) / 1000)) : null;
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (urgent && left !== null && left <= 5 && left > 0 && last.current !== left) {
      last.current = left;
      feel("tick");
    }
  }, [left, urgent]);
  if (left === null || !total) return <span className="lt-timer off" aria-label="不限时">不限</span>;
  const r = Math.min(1, left / total);
  return (
    <span className={"lt-timer" + (left <= 5 && urgent ? " hot" : "")} data-testid="lt-timer" style={{ ["--p" as string]: `${r * 360}deg` }} aria-label={`剩 ${left} 秒`}>
      {left}
    </span>
  );
}

const nameOf = (v: LTView, i: number, me = true) => (me && i === v.me ? "你" : v.players[i]?.name ?? "?");

function describe(e: LTEvent, v: LTView): string | null {
  switch (e.t) {
    case "BID": return nameOf(v,e.who)+" 喊 "+e.count+" 个 "+e.face+" 点";
    case "ROUND": if(v.dice) return "第 "+e.round+" 轮 · 重新摇骰"; return `第 ${e.round} 轮 · 目标牌：${KIND_NAME[e.order]} · ${nameOf(v, e.starter)}先出`;
    case "PLAY": return `${nameOf(v, e.who)}扣下 ${e.n} 张，说都是${KIND_NAME[v.order]}${e.auto ? "（超时代出）" : ""}`;
    case "CALL": if(v.dice) return nameOf(v,e.caller)+" 开骰，"+(e.lie?"上家虚报":"数量足够"); return `${nameOf(v, e.caller)}${e.forced ? "只能" : ""}揭穿${nameOf(v, e.accused)}：${e.devil ? "翻出恶魔牌，其他有牌的人都要喝" : e.cards.map((c) => KIND_NAME[c.kind]).join("、") + (e.lie ? "，有假牌" : "，全是真的")}`;
    case "DRINK": return `${nameOf(v, e.who)}喝下第 ${e.cup + 1} 杯${e.poison ? "，是毒酒，出局" : "，没毒"}`;
    case "SKIP": return null;
    case "END": return `${nameOf(v, e.winner)}笑到了最后`;
  }
}

/** 揭穿演出的节奏（毫秒，从进入亮牌算起） */
const T_CARD = 320;
const flipTime = (k:number) => 820 + T_CARD*k;
const T_VERDICT = 1900;
const T_DRINK = 3000;
const T_RESULT = 4500;

function Game({ net, snap, party }: { net: Net; snap: LTRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const me = v.me;
  const n = v.players.length;
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [target, setTarget] = useState<number>();
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [rules, setRules] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [sound, setSound] = useState(soundOn());
  const [log, setLog] = useState<string[]>([]);
  const seen = useRef(-1);
  const [flash, setFlash] = useState<{ who: number; n: number; key: number } | null>(null);

  const myTurn = v.phase === "PLAY" && v.turn === me && !v.players[me].out;
  useTurnAlert(myTurn, {sound:false});

  // 事件：记录、音效、出牌飞入
  useEffect(() => {
    if (v.eventNo === seen.current) return;
    const first = seen.current < 0;
    seen.current = v.eventNo;
    const lines = v.events.map((e) => describe(e, v)).filter((x): x is string => !!x);
    if (lines.length) setLog((l) => [...l, ...lines].slice(-80));
    if (first) return;
    for (const e of v.events) {
      if (e.t === "PLAY") { tableSound("place"); setFlash({ who: e.who, n: e.n, key: v.eventNo }); }
      if (e.t === "ROUND" && !v.dice) { tableSound("deal"); setPicked([]); }
      if (e.t === "BID" && sound) tableSound("bid");
      if (e.t === "CALL" && sound) tableSound("call");
    }
  }, [v.eventNo]);
  useEffect(() => { if (!myTurn) setPicked([]); }, [myTurn]);
  useEffect(()=>{
    if (v.phase==="PLAY" && sound && !v.bid && !v.pile.length && !v.players[me].out && (v.dice || v.round===1)) tableSound(v.dice?"roll":"deal");
  },[v.round]);
  const slam = [...net.emotes].reverse().find(e=>e.emoji==="拍桌")?.at;
  useEffect(()=>{
    if (slam && sound) tableSound("slam");
  },[slam]);
  const myPoke = pokedAt(net.emotes, me);
  useEffect(() => {
    if (!myPoke) return;
    const e = net.emotes.find((x) => x.at === myPoke && x.poke === me);
    feel("tap");
    if (e) toast(`${e.name}在催你`, "info", 1400);
  }, [myPoke]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1400);
    return () => clearTimeout(t);
  }, [flash]);

  const [afkTarget, setAfkTarget] = useState<number | null>(null);
  const [afkBusy, setAfkBusy] = useState(false);

  if (v.phase === "FINISHED") return <Final net={net} snap={snap} log={log} party={party} />;

  const send = async (body: {type:"BID";count:number;face:number} | { type: "PLAY"; cards: number[] } | { type: "CALL" }) => {
    if (busy) return;
    setBusy(true);
    const err = await net.send({ ...body, version: snap.version });
    setBusy(false);
    if (err) { toast(err, "warn"); feel("lose"); }
  };
  const last = v.pile[v.pile.length - 1];
  const prevName = v.bid ? nameOf(v,v.bid.who,false) : last ? nameOf(v, last.who, false) : "";
  const order = v.order;
  const others = Array.from({ length: n - 1 }, (_, k) => (me + 1 + k) % n);
  // 顺时针排座，近侧从右向左，自己的位置尽量靠中。
  const nearLeft = Math.floor((Math.ceil(n/2)-1)/2);
  const far = others.slice(nearLeft, nearLeft+Math.floor(n/2));
  const near = [...others.slice(0,nearLeft).reverse(),me,...others.slice(nearLeft+far.length).reverse()];
  const isHost = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const afkVote = snap.vote;
  const voteNeedFor = (targetSeat: number) => {
    let humans = 0;
    for (let i = 0; i < snap.seats.length; i++) {
      if (i === targetSeat) continue;
      const rp = snap.players.find((x) => x.playerId === snap.seats[i]);
      if (rp && !rp.bot) humans++;
    }
    return Math.max(1, Math.floor(humans / 2) + 1);
  };
  const sendAfk = async (action: { type: "TAKEOVER"; seat: number } | { type: "VOTE_KICK"; seat: number } | { type: "VOTE_NO" }) => {
    if (afkBusy) return;
    setAfkBusy(true);
    const err = await net.lobby(action);
    setAfkBusy(false);
    if (err) toast(err, "warn");
    else setAfkTarget(null);
  };
  const row = (seats:number[], side:string) => (
    <div className={"lt-bench "+side} aria-label={side==="near"?"近侧座位":"对面座位"}>
      {seats.map(i=><Seat key={i} v={v} snap={snap} i={i} flash={flash?.who===i?flash:null}
        talk={talkOf(net.emotes,i)} poked={pokedAt(net.emotes,i)}
        onPickAfk={setAfkTarget}
        onPoke={me===i || v.players[me].out || v.players[i].out ? undefined : () => {
          feel("tap"); net.poke(i);
        }}/>)}
    </div>
  );
  const pileCount = v.pile.reduce((a, p) => a + p.n, 0);
  const waiting = v.players[v.turn];
  const status = v.dice ? (v.phase==="REVEAL"?"开骰中…":v.players[me].out?"你已出局，继续观战":myTurn?v.mustCall?"已叫到上限，只能揭穿":v.bid?"轮到你，加码或揭穿上家":"轮到你，喊出全桌至少有几个某点":"等"+waiting.name+"叫骰") : v.phase === "REVEAL" ? "亮牌中…"
    : v.players[me].out ? `你已出局，看${nameOf(v, v.turn)}出手`
    : myTurn ? (v.mustCall ? `别人都没牌了，你只能揭穿${prevName}` : !v.pile.length ? "这一轮你先出：扣下 1–3 张" : `轮到你：接着扣牌，或者揭穿${prevName}`)
    : `等${waiting.name}${v.mustCall ? "揭穿" : "出手"}…`;

  return (
    <div className={"lt-game" + (myTurn ? " my-turn" : "")} data-testid="lt-game" data-phase={v.phase}>
      <header className="lt-top">
        {v.dice ? <div className="lt-order" data-testid="lt-order">叫骰 · 第 {v.round} 轮</div> : <div className="lt-order" data-testid="lt-order" aria-label={`第 ${v.round} 轮，目标牌：${KIND_NAME[order]}`}>
          <span className="lt-order-icon"><CardFace kind={order} size="sm" /></span>
          <span className="lt-order-text"><small><span>第 {v.round} 轮{v.devilActive && <> <em className="lt-devil-chip" data-testid="lt-devil-chip">有恶魔</em></>}</span><span>{v.comp.each}A {v.comp.each}K {v.comp.each}Q {v.comp.rats}小丑</span></small><b>{KIND_NAME[order]}</b></span>
        </div>}
        <Timer deadline={v.phase === "PLAY" ? v.deadline : null} total={v.phase === "PLAY" ? v.seconds : 0} now={net.now} urgent={myTurn} />
        <button className="lt-btn lt-tool" aria-label="喊话和动作" data-testid="lt-talk-open" onClick={() => { feel("tap"); setEmoteOpen(!emoteOpen); setMenu(false); }}>互动</button>
        <button className="lt-btn lt-tool" aria-label="菜单" data-testid="lt-menu" onClick={() => { feel("tap"); setMenu(!menu); setEmoteOpen(false); }}>菜单</button>
        {emoteOpen && (
          <div className="lt-pop lt-emotes" role="menu">
            <select className="lt-target" aria-label="互动对象" value={target ?? ""} onChange={e=>setTarget(e.target.value===""?undefined:Number(e.target.value))}>
              <option value="">对全桌</option>
              {others.map(i=><option key={i} value={i}>对 {v.players[i].name}</option>)}
            </select>
            {LT_EMOTES.map((e) => <button key={e} className="lt-btn lt-emo" data-testid="lt-talk" onClick={() => { feel("tap"); net.emote(e,target); setTarget(undefined); setEmoteOpen(false); }}>{e}</button>)}
            <p className="lt-emote-tip">点别人的小人可以催他</p>
          </div>
        )}
        {menu && (
          <div className="lt-pop lt-menu" role="menu">
            <button className="lt-btn" onClick={() => { setTableSound(!sound); setSound(!sound); }}>音效：{sound ? "开" : "关"}</button>
            <button className="lt-btn" onClick={() => { setRules(true); setMenu(false); }}>规则</button>
            <button className="lt-btn" data-testid="lt-log-open" onClick={() => { setLogOpen(true); setMenu(false); }}>对局记录</button>
            {!party && <a className="lt-btn lt-danger" href="/">退出到大厅</a>}
          </div>
        )}
      </header>
      {afkVote && (
        <div className="lt-afk-vote" data-testid="lt-afk-vote" role="status">
          {afkVote.target === me ? (
            <>
              <span className="lt-afk-vote-msg">大家觉得你可能挂机了…</span>
              <button className="lt-btn lt-mini lt-primary" data-testid="lt-afk-here" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span className="lt-afk-vote-msg">
                {v.players[afkVote.by]?.name} 发起投票：让人机接替 {v.players[afkVote.target]?.name}（{afkVote.yes.length}/{afkVote.need}）
              </span>
              <div className="lt-afk-vote-acts">
                {afkVote.by === me ? (
                  <button className="lt-btn lt-mini" data-testid="lt-afk-cancel" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : afkVote.yes.includes(me) ? (
                  <button className="lt-btn lt-mini" data-testid="lt-afk-no" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button className="lt-btn lt-mini lt-primary" data-testid="lt-afk-yes" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_KICK", seat: afkVote.target })}>同意</button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <section className={"lt-scene n" + others.length} aria-label="酒馆">
        {row(far,"far")}
        <div className="lt-board" aria-label="桌面">
          {v.dice ? <div className="lt-bid-table" data-testid="lt-pile">
            {v.bid ? <><span>{prevName} 喊</span><strong key={v.eventNo}>{v.bid.count} 个 <Die face={v.bid.face}/></strong></> : <b>等 {waiting.name} 起叫</b>}
            <small>全桌 {v.players.filter(p=>!p.out).length*HAND} 颗 · 1 不万能</small>
          </div> : <><div className="lt-pile" data-testid="lt-pile">
            {pileCount === 0 ? <span className="lt-pile-empty">{v.phase === "PLAY" ? "桌上还没有牌" : ""}</span> : (
              <>
                {Array.from({ length: Math.min(pileCount - (last?.n ?? 0), 6) }, (_, k) => (
                  <span key={"o" + k} className="lt-pile-card old" style={{ ["--r" as string]: `${(k * 37) % 24 - 12}deg`, ["--x" as string]: `${(k * 17) % 30 - 15}px` }}><CardBack /></span>
                ))}
                {last && Array.from({ length: last.n }, (_, k) => (
                  <span key={`${v.pile.length}-${k}`} className={"lt-pile-card new" + (flash ? " fly" : "")}
                    style={{ ["--r" as string]: `${(k - (last.n - 1) / 2) * 9}deg`, ["--x" as string]: `${(k - (last.n - 1) / 2) * 30}px`, ["--fx" as string]: `${flyFrom(others, me, last.who)[0]}px`, ["--fy" as string]: `${flyFrom(others, me, last.who)[1]}px`, animationDelay: `${k * 70}ms` }}><CardBack /></span>
                ))}
              </>
            )}
          </div>
          <p className="lt-claim" data-testid="lt-claim-line">
            {last ? <><b>{nameOf(v, last.who)}</b>扣下 <b className="num">{last.n}</b> 张，说「都是{KIND_NAME[order]}」</> : `目标牌是${KIND_NAME[order]}，等${nameOf(v, v.turn)}先出`}
          </p>
          <small className="lt-pile-total">桌上共 {pileCount} 张</small></>}
        </div>
        {row(near,"near")}
      </section>

      <p className={"lt-status" + (myTurn ? " me" : "")} data-testid="lt-status" role="status">{status}</p>

      <section className="lt-mine" aria-label="我的座位">
        <div className={"lt-hand c" + v.hand.length} data-testid="lt-hand">
          {!!v.dice?.length && <DiceTray key={v.round} dice={v.dice} sound={sound}/>}
          {v.hand.map((c, k) => {
            const on = picked.includes(c.id);
            return (
              <button key={c.id} className={"lt-hand-card" + (on ? " on" : "")} data-testid="lt-card" data-kind={c.kind} aria-pressed={on} disabled={!myTurn || v.mustCall}
                style={{ animationDelay: `${k * 60}ms` }}
                onClick={() => {
                  const devilIn = v.hand.some((x) => x.devil && picked.includes(x.id));
                  if (on) { feel("tap"); setPicked(picked.filter((x) => x !== c.id)); }
                  else if (c.devil && picked.length) { feel("select"); setPicked([c.id]); toast("恶魔牌只能单独出，已换成只扣它", "info", 2000); }
                  else if (devilIn) { feel("select"); setPicked([c.id]); toast("恶魔牌只能单独出，已换成这张", "info", 2000); }
                  else if (picked.length >= 3) { toast("一次最多扣 3 张", "warn"); feel("lose"); }
                  else { feel("select"); setPicked([...picked, c.id]); }
                }}>
                <CardFace kind={c.kind} order={order} devil={c.devil} />
              </button>
            );
          })}
          {!v.dice && !v.hand.length && !v.players[me].out && <p className="lt-note">这一轮你的牌出完了，歇一会儿</p>}
          {v.players[me].out && <p className="lt-note">你喝到毒酒出局了，接着看热闹</p>}
        </div>
      </section>

      <div className="lt-dock">
        {v.canCall && myTurn && (
          <button className="lt-btn lt-call" data-testid="lt-call" disabled={busy} onClick={() => { feel("submit"); void send({ type: "CALL" }); }}>
            揭穿{prevName}
          </button>
        )}
        {v.dice ? myTurn && !v.mustCall && <BidControls key={v.eventNo} v={v} busy={busy} bid={(count,face)=>void send({type:"BID",count,face})}/> : !v.mustCall && (
          <button className="lt-btn lt-primary" data-testid="lt-play" disabled={!myTurn || !picked.length || busy}
            onClick={() => { feel("submit"); void send({ type: "PLAY", cards: picked }); setPicked([]); }}>
            {!myTurn ? (v.phase === "REVEAL" ? "亮牌中…" : `等${waiting.name}…`) : picked.length ? `扣下 ${picked.length} 张，说是${KIND_NAME[order]}` : "选 1–3 张牌"}
          </button>
        )}
      </div>

      {v.phase === "REVEAL" && v.reveal && <RevealStage v={v} now={net.now} sound={sound} />}
      {afkTarget !== null && v.players[afkTarget] && (
        <div className="lt-modal lt-afk-modal" role="dialog" aria-label="挂机处理" data-testid="lt-afk-sheet" onClick={() => setAfkTarget(null)}>
          <div className="lt-modal-card lt-afk-card" onClick={(e) => e.stopPropagation()}>
            <h3>{v.players[afkTarget].name} 好像挂机了？</h3>
            <p className="lt-afk-tip">接替后，人机会替他把这局打完，他会被移出本局。</p>
            <div className="lt-afk-acts">
              {isHost ? (
                <button className="lt-btn lt-primary" data-testid="lt-afk-takeover" disabled={afkBusy} onClick={() => sendAfk({ type: "TAKEOVER", seat: afkTarget })}>让人机接替他</button>
              ) : (
                <button className="lt-btn lt-primary" data-testid="lt-afk-vote-btn" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_KICK", seat: afkTarget })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkTarget)} 票）
                </button>
              )}
              <button className="lt-btn" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      {rules && <RulesModal onClose={() => setRules(false)} />}
      {logOpen && <LogModal log={log} onClose={() => setLogOpen(false)} />}
    </div>
  );
}

function Cups({ p, size }: { p: LTView["players"][number]; size: number }) {
  return (
    <span className="lt-cups" aria-label={`已喝 ${p.drunk} 杯，还剩 ${CUPS - p.drunk} 杯`}>
      {Array.from({ length: CUPS }, (_, k) => (
        <Cup key={k} size={size} state={k < p.drunk ? (p.poisonAt === k ? "poison" : "empty") : "full"} />
      ))}
    </span>
  );
}

/** 这个座位此刻的表情 */
function moodOf(v: LTView, i: number): Mood {
  const p = v.players[i];
  if (p.out) return "dead";
  if (v.phase === "FINISHED") return v.winner === i ? "win" : "idle";
  const r = v.reveal;
  if (v.phase === "REVEAL" && r) {
    if (r.drinks.some((d) => d.who === i)) return "shock";
    if (i === r.accused) return r.devil || !r.lie ? "smug" : "shock";
    if (i === r.caller) return "smug";
    return "idle";
  }
  if (v.turn === i) return "think";
  const last = v.pile[v.pile.length - 1];
  if (last?.who === i) return "smug";
  return "idle";
}
type Emotes = ReturnType<typeof useLTRoom>["emotes"];
const talkOf = (list: Emotes, i: number) => [...list].reverse().find((e) => e.seat === i && e.emoji) ?? null;
const pokedAt = (list: Emotes, i: number) => [...list].reverse().find((e) => e.poke === i)?.at ?? 0;

/** 小人：会说话、被催时疯狂弹一下；能点的话就是催人按钮 */
function PatronSpot({ v, i, size, talk, poked, onPoke }: { v: LTView; i: number; size: number; talk: Emotes[number] | null; poked: number; onPoke?: () => void }) {
  const mood = moodOf(v, i);
  const body = (
    <>
      <span key={"wrap" + (talk?.at || poked || 0)} data-act={talk?.emoji} data-facing={talk?.target === undefined ? undefined : talk.target === v.me ? "me" : (talk.target-v.me+v.players.length)%v.players.length < (i-v.me+v.players.length)%v.players.length ? "left" : "right"} className={"lt-patron-wrap" + (poked ? " poked" : "")}><Patron who={i} mood={mood} size={size} /></span>
      {poked > 0 && (
        <span key={"pop" + poked} className="lt-poke-pops" aria-hidden="true">
          {[0, 1, 2].map((k) => <span key={k} className={"lt-poke-head h" + k}><Patron who={i} mood="shock" size={Math.round(size * 0.42)} /></span>)}
          <b className="lt-poke-bang">!!</b>
        </span>
      )}
      {talk && <span key={"talk" + talk.at} className="lt-bubble" data-testid="lt-bubble">{talk.target !== undefined && <small>对{nameOf(v,talk.target)} · </small>}{talk.emoji}</span>}
    </>
  );
  return onPoke
    ? <button className="lt-spot can" aria-label={`催一下${v.players[i].name}`} data-testid="lt-poke" onClick={onPoke}>{body}</button>
    : <span className="lt-spot">{body}</span>;
}

/** 出牌的牌从哪个方向飞进桌心 */
function flyFrom(others: number[], me: number, who: number): [number, number] {
  if (who === me) return [0, 190];
  const k = others.indexOf(who);
  const n = others.length;
  if (n > 3) return [Math.round((k - (n - 1) / 2) * (320 / (n - 1))), -150];
  const slots: [number, number][] = n === 1 ? [[0, -150]] : n === 2 ? [[-110, -150], [110, -150]] : [[-150, -110], [0, -160], [150, -110]];
  return slots[k] ?? [0, -150];
}

/** 桌边每位酒客面前的位置：名字、扣着的牌、一排酒杯 */
function Seat({v,snap,i,flash,talk,poked,onPoke,onPickAfk}: {
  v:LTView; snap:LTRoomSnapshot; i:number; flash:{n:number;key:number}|null;
  talk:Emotes[number]|null; poked:number; onPoke?:()=>void; onPickAfk:(seat:number)=>void;
}) {
  const p = v.players[i];
  const rp = snap.players.find((x) => x.playerId === snap.seats[i]);
  const isTakenOver = !!rp?.bot && !rp.name.startsWith("人机") && !rp.name.startsWith("🤖");
  const isOffline = !rp?.bot && rp && !rp.connected;
  const tappable = i !== v.me && !rp?.bot && v.phase !== "FINISHED";
  const turn = v.phase === "PLAY" && v.turn === i;
  const last = v.pile[v.pile.length - 1];
  return (
    <div className={"lt-seat lt-guest"+(turn?" turn":"")+(p.out?" out":"")+(last?.who===i?" last":"")}
      data-seat={i} data-self={i===v.me} data-testid="lt-seat">
      <PatronSpot v={v} i={i} size={72} talk={talk} poked={poked} onPoke={onPoke}/>
      {tappable ? (
        <button type="button" className="lt-seat-name tappable" data-testid={`lt-seat-name-${i}`} onClick={() => onPickAfk(i)}>
          {p.name}{isOffline && <em className="lt-tag-off">离线</em>}
        </button>
      ) : (
        <span className="lt-seat-name">
          {i===v.me && <em>我</em>}{p.name}
          {isTakenOver && <em className="lt-tag-bot">托管</em>}
          {!isTakenOver && isOffline && <em className="lt-tag-off">离线</em>}
        </span>
      )}
      <div className="lt-counts">
        {p.out ? <span>已出局</span> : <>
          {!v.dice && <b>{p.handCount}张</b>}
          <Cups p={p} size={10}/>
        </>}
      </div>
      {flash && <span key={flash.key} className="lt-seat-flash">扣 {flash.n}</span>}
    </div>
  );
}

function RevealStage({ v, now, sound }: { v: LTView; now: () => number; sound: boolean }) {
  const r = v.reveal!;
  const t = useNow(now, 100);
  const elapsed = v.deadline ? REVEAL_MS - (v.deadline - t) : REVEAL_MS;
  const played = useRef(new Set<string>());
  const cue = (key: string, at: number, fn: () => void) => {
    if (elapsed >= at && elapsed < at + 1500 && !played.current.has(key)) { played.current.add(key); fn(); }
  };
  const anyPoison = r.drinks.some((d) => d.poison);
  useEffect(() => {
    if (r.rolls && sound) cue("open",820,()=>tableSound("open"));
    r.cards.forEach((_, k) => cue("c" + k, flipTime(k), () => tableSound("paper")));
    cue("v", T_VERDICT, () => { feel(r.lie ? "stamp" : "page"); tableSound(r.devil ? "slam" : "bid"); });
    cue("d", T_DRINK, () => tableSound("glass"));
    cue("r", T_RESULT, () => { if (anyPoison) feel("lose"); tableSound(anyPoison?"loss":"safe"); });
  });
  const showVerdict = elapsed >= T_VERDICT;
  const showDrink = elapsed >= T_DRINK;
  const showResult = elapsed >= T_RESULT;
  const many = r.drinks.length > 1;
  const one = r.drinks[0];
  const who = (i: number) => nameOf(v, i);
  return (
    <div className="lt-reveal" role="dialog" aria-label="揭穿" data-testid="lt-reveal">
      <div className={"lt-reveal-sheet" + (showResult && anyPoison ? " dead" : "") + (r.devil && showVerdict ? " devil" : "")}>
        <p className="lt-reveal-head"><b>{who(r.caller)}</b>{r.forced ? "只能" : ""}揭穿了<b>{who(r.accused)}</b></p>
        {r.rolls && v.bid ? <div className="lt-rolls"><b>叫 {v.bid.count} 个 {v.bid.face} 点 · 实有 {r.hits} 个</b>
        {r.rolls.map((row,i)=>row.length>0 && <div key={i} className="lt-roll-row"><b>{who(i)}</b>{row.map((n,k)=><span key={k} data-hit={n===v.bid?.face}><Die face={n}/></span>)}</div>)}</div> : <><p className="lt-reveal-order">目标牌：{KIND_NAME[v.order]}</p>
        <div className="lt-reveal-cards">
          {r.cards.map((c, k) => (
            <span key={c.id} className={"lt-flip" + (elapsed >= flipTime(k) ? " up" : "")}>
              <span className="back"><CardBack /></span>
              <span className="front"><CardFace kind={c.kind} order={v.order as Order} devil={c.devil} /></span>
            </span>
          ))}
        </div></>}
        <p className={"lt-verdict" + (showVerdict ? " show" : "") + (r.devil ? " devil" : r.lie ? " lie" : " truth")} data-testid="lt-verdict">
          {!showVerdict ? "　" : r.devil ? "恶魔牌！其他人都得喝" : r.rolls ? (r.lie ? "数量不足！" : "数量足够！") : r.lie ? `${who(r.accused)}在吹牛！` : "全是真的！"}
        </p>
        {!many && one ? (
          <div className={"lt-drink" + (showDrink ? " show" : "")}>
            <span className={"lt-drinker-big" + (showDrink && !showResult ? " sip" : "")}><Patron who={one.who} mood={showResult ? (one.poison ? "dead" : "win") : "shock"} size={78} /></span>
            <span className={"lt-drink-cup" + (showDrink && !showResult ? " shake" : "") + (showResult ? " done" : "")}>
              <Cup state={showResult && one.poison ? "poison" : showResult ? "empty" : "full"} size={46} />
            </span>
            <p data-testid="lt-drink">
              {!showDrink ? "　" : !showResult ? `${who(one.who)}端起第 ${one.cup + 1} 杯……` : one.poison ? `毒酒！${who(one.who)}出局` : `没毒，${who(one.who)}活下来了（还剩 ${CUPS - one.cup - 1} 杯）`}
            </p>
            {showResult && one.poison && <img className="lt-splash" src="/assets/lt/poison-splash.webp" alt="" width={400} height={200} />}
            {showResult && one.poison && <span className="lt-seal-pop"><Seal text="毒" size={64} /></span>}
          </div>
        ) : (
          <div className={"lt-drink many" + (showDrink ? " show" : "")} data-testid="lt-drink">
            {r.drinks.length === 0 && <p>没人要喝</p>}
            {r.drinks.map((d, k) => (
              <div key={d.who} className={"lt-drinker" + (showResult && d.poison ? " dead" : "")} style={{ animationDelay: `${k * 90}ms` }}>
                <Patron who={d.who} mood={showResult ? (d.poison ? "dead" : "win") : "shock"} size={44} />
                <span className={"lt-drink-cup small" + (showDrink && !showResult ? " shake" : "") + (showResult ? " done" : "")}>
                  <Cup state={showResult && d.poison ? "poison" : showResult ? "empty" : "full"} size={30} />
                </span>
                <b>{who(d.who)}</b>
                <small>{!showResult ? `第 ${d.cup + 1} 杯…` : d.poison ? "毒酒，出局" : "没毒"}</small>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function LogModal({ log, onClose }: { log: string[]; onClose: () => void }) {
  return (
    <div className="lt-modal" role="dialog" aria-label="对局记录" onClick={onClose}>
      <div className="lt-panel lt-sheet-modal" onClick={(e) => e.stopPropagation()}>
        <h3>对局记录</h3>
        <ol className="lt-log">{log.length ? log.map((l, k) => <li key={k}>{l}</li>) : <li>还没有记录</li>}</ol>
        <button className="lt-btn lt-primary" onClick={onClose}>关闭</button>
      </div>
    </div>
  );
}

function Final({ net, snap, log, party }: { net: Net; snap: LTRoomSnapshot; log: string[]; party: boolean }) {
  const v = snap.view!;
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const [logOpen, setLogOpen] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const won = v.winner === v.me;
  const ranking = ltRanking(v);
  useEffect(() => { feel(won ? "win" : "lose"); if(won) tableSound("win"); }, []);
  return (
    <div className={"lt-panel lt-final lt-enter" + (won ? " won" : " lost")} data-testid="lt-final">
      <div className="lt-final-art" aria-hidden="true">
        <Cup state="full" size={56} />
        <Seal text={won ? "胜" : "醉"} size={60} />
      </div>
      <p className="lt-result">{won ? "你笑到了最后！" : `${v.winner !== null ? v.players[v.winner].name : "没有人"}笑到了最后`}</p>
      <ol className="lt-rank">
        {ranking.map(({seat: i, rank}) => (
          <li key={i} className={(rank === 1 ? "win " : "") + (i === v.me ? "me" : "")}>
            <span className="pos">{rank}</span>
            <span className="lt-face-chip"><Patron who={i} size={30} mood={rank > 1 ? "dead" : "win"} /></span>
            <span className="lt-name">{v.players[i].name}{i === v.me ? "（我）" : ""}</span>
            <Cups p={v.players[i]} size={12} />
          </li>
        ))}
      </ol>
      <div className={"lt-final-links" + (party ? " one" : "")}>
        <button className="lt-btn lt-ghost" onClick={() => setLogOpen(true)}>查看对局记录</button>
        {!party && <a className="lt-btn lt-ghost" href="/">回大厅</a>}
      </div>
      {!party && <div className="lt-dock">
        {me?.host ? (
          <><button className="lt-btn lt-primary" data-testid="lt-reopen" disabled={restarting || !net.connected} onClick={async () => {
            setRestarting(true);
            try { const error = await net.lobby({ type: "REOPEN", match: snap.match }); if (error) toast(error, "warn"); }
            finally { setRestarting(false); }
          }}>回房间改设置</button><button className="lt-btn" data-testid="lt-again" disabled={restarting || !net.connected} onClick={async () => {
            setRestarting(true);
            feel("submit");
            try {
              const error = await net.lobby({ type: "START" });
              if (error) toast(error, "warn");
            } finally { setRestarting(false); }
          }}>沿用设置再来</button></>
        ) : (
          <button className="lt-btn lt-primary" disabled>等房主开下一局…</button>
        )}
      </div>}
      {logOpen && <LogModal log={log} onClose={() => setLogOpen(false)} />}
    </div>
  );
}

function BidControls({v,busy,bid}:{v:LTView;busy:boolean;bid:(count:number,face:number)=>void}) {
  const max = v.players.filter(p=>!p.out).length * HAND;
  const base = v.bid?.count ?? 1;
  const min = base + Number(v.bid?.face === 6);
  const [count,setCount] = useState(min);
  const low = count === v.bid?.count ? v.bid.face+1 : 1;
  const [face,setFace] = useState(low);
  return <div className="lt-bids">
    <select aria-label="数量" value={count} onChange={e=>setCount(Number(e.target.value))}>
      {Array.from({length:max-min+1},(_,i)=><option value={min+i} key={i}>{min+i}个</option>)}
    </select>
    <select aria-label="点数" value={Math.max(face,low)} onChange={e=>setFace(Number(e.target.value))}>
      {Array.from({length:7-low},(_,i)=><option value={low+i} key={i}>{low+i}点</option>)}
    </select>
    <button className="lt-btn lt-primary" data-testid="lt-bid" disabled={busy} onClick={()=>{feel("submit");bid(count,Math.max(face,low));}}>叫骰</button>
  </div>;
}
