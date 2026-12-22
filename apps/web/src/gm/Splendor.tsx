import { SplendorInvite } from "./Invite.tsx";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { HostKickList } from "../KickButton.tsx";
import {
  COLORS, COLOR_NAME, HAND_LIMIT, LEVEL_NAME, MAX_PLAYERS, MIN_PLAYERS, RESERVE_LIMIT, TOKENS, WIN_POINTS, GOLD,
  FORTS_PER_PLAYER, POSTS, card, gemsFor, noble, payment, shortBy, total,
  type Color, type Fort, type GMEvent, type GMView, type Gems, type Token, type ViewPlayer,
} from "../../../../packages/splendor/src/index.ts";
import { GM_EMOTES, type GMClientCommand, type GMRoomSnapshot } from "../../../../packages/shared/src/gm-protocol.ts";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { RollingNumber, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { createGMRoom, savedName, useGMRoom } from "./gm-net.ts";
import { gmSound } from "./sfx.ts";
import { bump, chipBox, dealIn, dropIn, fly, flyCard, gemRain, popText, snapshotBank, snapshotTable, type Shot, type TableShot } from "./fx.ts";
import { GLINT, fanfare, scene, sceneLeft, sparkle, useTurnLight } from "./stage.ts";
import "../fonts/zcool-xiaowei.css";
import "./splendor.css";

type Net = ReturnType<typeof useGMRoom>;
type Body = GMClientCommand extends infer C ? (C extends unknown ? Omit<C, "version"> : never) : never;

export function Splendor(credentials: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search);
  const room = credentials.code ?? q.get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createGMRoom().then((r) => {
      if (r.ok) location.replace(`/?game=gm&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="gm-world gm-center">{err || "正在创建房间…"}{err && <a className="gm-btn" href="/">回大厅</a>}</div>;
  return <RoomView code={room} token={credentials.token} />;
}

function RoomView({ code, token }: { code: string; token?: string }) {
  useEffect(preloadArt, []);
  const net = useGMRoom(code, { token });
  useRoomErrorToast(net.error);
  const { snap } = net;
  if (net.error && !snap) return <div className="gm-world gm-center">{net.error}<a className="gm-btn" href="/">回大厅</a></div>;
  if (!snap) return <div className="gm-world gm-center">正在进入房间…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const finished = snap.view?.phase === "FINISHED";
  return <Room net={net} snap={snap} code={code} token={token} host={host} finished={finished} />;
}

/** 游戏结束先停在牌桌上让大家看清最后一步，再出结算 */
const REVEAL_MS = 3500;
function Room({ net, snap, code, token, host, finished }: { net: Net; snap: GMRoomSnapshot; code: string; token?: string; host: boolean; finished: boolean }) {
  const [showFinal, setShowFinal] = useState(finished);
  useEffect(() => {
    if (!finished) { setShowFinal(false); return; }
    const id = setTimeout(() => setShowFinal(true), REVEAL_MS);
    return () => clearTimeout(id);
  }, [finished, snap.match]);
  return (
    <TokenRoomLifecycle socket={net.socket} game="gm" code={code} host={!token && host} buttonClass="gm-btn gm-host-btn" tokenKey={"gm-seat-" + code} actionTarget=".gm-top-tools, .gm-lobby-head, .gm-final-tools">
      <div className="gm-world" data-testid="gm-root">
        {!net.connected && <div className="gm-reconnect" role="status">网络断了，正在重连…</div>}
        {!snap.mySeat ? <Join net={net} snap={snap} />
          : snap.stage === "lobby" || !snap.view ? <Lobby net={net} snap={snap} party={!!token} />
          : finished && showFinal ? <Final net={net} snap={snap} party={!!token} />
          : <Game key={snap.match} net={net} snap={snap} party={!!token} />}
        <div className="gm-emote-pops" aria-live="polite">
          {net.emotes.map((e) => <div key={e.at + e.name} className="gm-emote-pop"><b>{e.name}</b><span>{e.emoji}</span></div>)}
        </div>
      </div>
    </TokenRoomLifecycle>
  );
}

/* ---------- 美术：宝石、发展卡、贵族（全部 SVG/CSS） ---------- */

const GEM_FILL: Record<Token, [string, string, string]> = {
  white: ["#ffffff", "#dfe6ee", "#9aa9b8"],
  blue: ["#7fb6ff", "#2563c9", "#0f2f6e"],
  green: ["#7fe3a0", "#1f9a52", "#0b4a26"],
  red: ["#ff9a8a", "#d23a2c", "#6e1209"],
  black: ["#8a7f78", "#3b3430", "#120e0c"],
  gold: ["#fff2a8", "#f2b91f", "#8a5a00"],
};
/** 一颗切面宝石 */
export function Gem({ c, size = 20 }: { c: Token; size?: number }) {
  const [hi, mid, lo] = GEM_FILL[c];
  const id = "gmg-" + c;
  if (c === "gold") {
    return (
      <svg className="gm-gem" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <defs><radialGradient id={id} cx="38%" cy="32%" r="70%"><stop offset="0" stopColor={hi} /><stop offset=".55" stopColor={mid} /><stop offset="1" stopColor={lo} /></radialGradient></defs>
        <circle cx="16" cy="16" r="14" fill={`url(#${id})`} stroke={lo} strokeWidth="1.2" />
        <path d="M16 7l2.6 5.6 6 .7-4.5 4.1 1.2 6L16 20.5 10.7 23.4l1.2-6-4.5-4.1 6-.7z" fill="#fff6c8" opacity=".85" />
      </svg>
    );
  }
  return (
    <svg className="gm-gem" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={hi} /><stop offset=".5" stopColor={mid} /><stop offset="1" stopColor={lo} /></linearGradient></defs>
      <path d="M9 3h14l7 9-14 17L2 12z" fill={`url(#${id})`} stroke={lo} strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M2 12h28M9 3l3 9 4 17M23 3l-3 9-4 17M12 12l4-9 4 9" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth=".9" strokeLinejoin="round" />
      <path d="M9 3h14l-3 9h-8z" fill="#fff" opacity=".28" />
    </svg>
  );
}
/** 圆形宝石筹码（银行、我的宝石） */
/** 美术素材（Codex 2026-12-14 交付，apps/web/public/assets/gm/） */
const ART = "/assets/gm/";
const cardArt = (id: number) => { const c = card(id); return `${ART}card-l${c.level}-${c.bonus}-${(id % 2) + 1}.webp`; };
let artLoaded = false;
/** 进房就预载全部 49 张图（共约 1.8MB），翻牌、飞牌时不闪白 */
function preloadArt() {
  if (artLoaded || typeof Image === "undefined") return;
  artLoaded = true;
  const names = [
    ...[1, 2, 3].flatMap((l) => COLORS.flatMap((c) => [1, 2].map((v) => `card-l${l}-${c}-${v}`))),
    ...Array.from({ length: 10 }, (_, i) => "noble-" + i),
    ...TOKENS.map((c) => "token-" + c),
    "back-l1", "back-l2", "back-l3",
  ];
  for (const n of names) { const im = new Image(); im.decoding = "async"; im.src = ART + n + ".webp"; }
}
function Chip({ c, n, size = "md", dim }: { c: Token; n?: number; size?: "sm" | "md" | "lg"; dim?: boolean }) {
  return (
    <span className={`gm-chip ${size} t-${c}${dim ? " dim" : ""}`} style={{ backgroundImage: `url(${ART}token-${c}.webp)` }}>
      {n !== undefined && <b>{n}</b>}
    </span>
  );
}
const COST_ORDER: Color[] = ["white", "blue", "green", "red", "black"];
/** 一张发展卡 */
/** 贸易站 5 个能力（官方扩展「璀璨之城」） */
const POST_TEXT: { name: string; text: string }[] = [
  { name: "买牌送宝石", text: "以后每买 1 张发展卡，再拿 1 个宝石（插家徽的那回合不算）。" },
  { name: "多拿一个", text: "拿 2 个同色宝石时，再拿 1 个别的颜色。" },
  { name: "黄金翻倍", text: "买牌时每个黄金抵 2 个同色宝石（手上上限仍按 1 个算）。" },
  { name: "+5 分", text: "直接得 5 分。" },
  { name: "家徽计分", text: "你插了几个家徽，就得几分。" },
];
function PostNeed({ i }: { i: number }) {
  const r = POSTS[i];
  return (
    <span className="gm-post-need">
      {COST_ORDER.filter((c) => r.need[c]).map((c) => <i key={c} className={"t-" + c}>{r.need[c]}</i>)}
      {r.noble && <i className="noble">贵</i>}
    </span>
  );
}
/** 要塞颜色跟座位走 */
const towerArt = (seat: number) => `${ART}tower-${seat % 4}.webp`;
const SEAT_TONE = ["#f2c14e", "#5ab0f0", "#ef6f7a", "#8fd67c"];
function FortBadge({ f, me }: { f: Fort; me: number }) {
  return (
    <span className={"gm-fort" + (f.seat === me ? " mine" : "")} style={{ ["--tone" as string]: SEAT_TONE[f.seat % 4] }} key={f.seat + "-" + f.n}
      aria-label={`${f.seat === me ? "你" : ""}的要塞 ${f.n} 座`}>
      {Array.from({ length: f.n }, (_, i) => <i key={i} style={{ backgroundImage: `url(${towerArt(f.seat)})` }} />)}
    </span>
  );
}
function DevCard({ id, size = "m", onClick, flash, dim, tag, can, fort, me = -1, target }: { id: number; size?: "s" | "m" | "l"; onClick?: () => void; flash?: boolean; dim?: boolean; tag?: string; can?: boolean; fort?: Fort; me?: number; target?: boolean }) {
  const c = card(id);
  const cost = COST_ORDER.filter((k) => c.cost[k]);
  const inner = (
    <>
      <span className="gm-card-top">
        <b className="gm-pts">{c.points || ""}</b>
        <Gem c={c.bonus} size={size === "l" ? 34 : size === "m" ? 22 : 15} />
      </span>
      <span className="gm-card-art" aria-hidden="true" style={{ backgroundImage: `url(${cardArt(id)})` }} />
      <span className="gm-cost">
        {cost.map((k) => <i key={k} className={"t-" + k}>{c.cost[k]}</i>)}
      </span>
      {tag && <em className="gm-card-tag">{tag}</em>}
      {fort && <FortBadge f={fort} me={me} />}
    </>
  );
  const label = `${LEVEL_NAME[c.level]}${COLOR_NAME[c.bonus]}卡${c.points ? ` ${c.points} 分` : ""}，费用 ${cost.map((k) => COLOR_NAME[k] + c.cost[k]).join("、")}`;
  const cls = `gm-card ${size} b-${c.bonus} l${c.level}${flash ? " flash" : ""}${dim ? " dim" : ""}${can ? " can" : ""}${target ? " fort-target" : ""}${fort && fort.seat !== me ? " held" : ""}${onClick ? " tap" : ""}`;
  return onClick
    ? <button type="button" className={cls} data-card={id} aria-label={label} onClick={onClick}>{inner}</button>
    : <span className={cls} data-card={id} title={label}>{inner}</span>;
}
/** 牌背（牌堆、别人盲扣的牌） */
function CardBack({ level, size = "m", count, onClick, label, deck }: { level: 1 | 2 | 3; size?: "s" | "m"; count?: number; onClick?: () => void; label?: string; deck?: boolean }) {
  const inner = (
    <>
      {count !== undefined && <b className="gm-deck-n">{count}</b>}
    </>
  );
  const cls = `gm-card back ${size} l${level}${onClick ? " tap" : ""}`;
  const style = { backgroundImage: `url(${ART}back-l${level}.webp)` };
  return onClick
    ? <button type="button" className={cls} style={style} data-deck={deck ? level : undefined} aria-label={label ?? `${LEVEL_NAME[level]}牌堆，剩 ${count} 张`} onClick={onClick}>{inner}</button>
    : <span className={cls} style={style} data-deck={deck ? level : undefined} title={label ?? `${LEVEL_NAME[level]}牌`}>{inner}</span>;
}
function NobleTile({ id, size = "m", onClick, mine, table }: { id: number; size?: "s" | "m" | "l"; onClick?: () => void; mine?: Record<Color, number>; table?: boolean }) {
  const nb = noble(id);
  const need = COST_ORDER.filter((k) => nb.need[k]);
  const inner = (
    <>
      <b className="gm-nb-pts">3</b>
      <span className="gm-nb-need">
        {need.map((k) => <i key={k} className={"t-" + k + (mine && mine[k] >= nb.need[k]! ? " ok" : "")}>{nb.need[k]}</i>)}
      </span>
    </>
  );
  const label = `贵族 3 分，需要 ${need.map((k) => COLOR_NAME[k] + "卡 " + nb.need[k] + " 张").join("、")}`;
  const cls = `gm-noble ${size}${onClick ? " tap" : ""}`;
  const style = { backgroundImage: `url(${ART}noble-${id}.webp)` };
  return onClick ? <button type="button" className={cls} style={style} aria-label={label} onClick={onClick}>{inner}</button> : <span className={cls} style={style} data-noble={table ? id : undefined} title={label}>{inner}</span>;
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={"gm-logo" + (small ? " small" : "")}>
      <div className="gm-logo-gems" aria-hidden="true">{(["red", "blue", "white", "green", "black"] as const).map((c) => <Gem key={c} c={c} size={small ? 22 : 34} />)}</div>
      <h1>璀璨宝石 <small>Splendor</small></h1>
      {!small && <p>收集宝石，买下矿场、商队与工坊，赢得贵族青睐</p>}
    </div>
  );
}

/* ---------- 进房 ---------- */

function Join({ net, snap }: { net: Net; snap: GMRoomSnapshot }) {
  const [name, setName] = useState(savedName());
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="gm-panel gm-join">
      <Logo />
      <div className="gm-sheet">
        <p className="gm-join-meta">房间 <b className="gm-code-big">{snap.code}</b> · 已有 {snap.players.length} 人</p>
        <label className="gm-field">
          <span>你的昵称</span>
          <input data-testid="gm-name" value={name} placeholder="比如：小张" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="gm-btn gm-primary" data-testid="gm-claim" disabled={!name.trim() || busy}
          onClick={async () => { setBusy(true); feel("submit"); setMsg((await net.claim([...name.trim()].slice(0, 12).join(""))) ?? ""); setBusy(false); }}>
          {busy ? "加入中…" : name.trim() ? "加入房间" : "先填昵称"}
        </button>
        <button className="gm-btn gm-ghost" onClick={() => setRules(true)}>看看怎么玩</button>
        {snap.stage === "game" && snap.view?.phase !== "FINISHED" && <p className="gm-note">这一场已经开始，等这场结束就能加入。</p>}
        {(net.error || msg) && <p className="gm-error">{net.error || msg}</p>}
      </div>
      {rules && <RulesModal players={snap.players.length} onClose={() => setRules(false)} />}
    </div>
  );
}

/* ---------- 房间 ---------- */

function Lobby({ net, snap, party }: { net: Net; snap: GMRoomSnapshot; party: boolean }) {
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const host = !!me?.host;
  const n = snap.players.length;
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const need = n < MIN_PLAYERS ? `还差 ${MIN_PLAYERS - n} 人才能开始` : "";
  const act = async (a: Parameters<Net["lobby"]>[0]) => { feel("tap"); setMsg((await net.lobby(a)) ?? ""); };
  const humans = snap.players.filter((p) => !p.bot);
  const g = gemsFor(Math.max(MIN_PLAYERS, n));
  return (
    <div className="gm-panel gm-lobby" data-testid="gm-lobby">
      <div className="gm-lobby-head"><Logo small /></div>
      {!party && <SplendorInvite code={snap.code} game="gm" />}
      <section className="gm-sec">
        <h4>玩家 <small>{n} / {MAX_PLAYERS} 人</small></h4>
        <ul className="gm-players">
          {snap.players.map((p) => (
            <li key={p.playerId} className={p.connected || p.bot ? "" : "off"}>
              <span className="gm-name">{p.name}</span>
              {p.host && <em className="host">房主</em>}
              {p.playerId === snap.mySeat && <em className="me">我</em>}
              {p.bot && <em>人机</em>}
              {!p.connected && !p.bot && <em className="off">离线</em>}
              {p.wins > 0 && <span className="gm-wins">赢 {p.wins} 场</span>}
              {host && p.bot && <button className="gm-btn gm-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>移除</button>}
            </li>
          ))}
        </ul>
        {host && <button className="gm-btn gm-dashed" data-testid="gm-add-bot" disabled={n >= MAX_PLAYERS} onClick={() => act({ type: "ADD_BOT" })}>{n >= MAX_PLAYERS ? `最多 ${MAX_PLAYERS} 人` : "＋ 加一个人机"}</button>}
        {host && humans.length > 1 && <HostKickList players={humans.map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />}
      </section>
      <section className="gm-sec gm-mode">
        <h4>玩法</h4>
        <label className={"gm-switch" + (snap.rules.forts ? " on" : "")}>
          <input type="checkbox" data-testid="gm-forts" checked={snap.rules.forts} disabled={!host}
            onChange={(e) => void act({ type: "SET_RULES", rules: { forts: e.target.checked, posts: false } })} />
          <span className="gm-switch-knob" aria-hidden="true" />
          <span><b>要塞模块</b><small>官方扩展：每人 3 座要塞，买牌后放到桌上的牌上占住它；3 座堆满一张牌就能直接征服。{host ? "" : "（房主来选）"}</small></span>
        </label>
        <label className={"gm-switch" + (snap.rules.posts ? " on" : "")}>
          <input type="checkbox" data-testid="gm-posts" checked={!!snap.rules.posts} disabled={!host}
            onChange={(e) => void act({ type: "SET_RULES", rules: { forts: false, posts: e.target.checked } })} />
          <span className="gm-switch-knob" aria-hidden="true" />
          <span><b>贸易站模块</b><small>官方扩展：买够特定颜色的牌，就在贸易站插家徽，解锁买牌送宝石、黄金翻倍、额外加分等能力。和要塞二选一。{host ? "" : "（房主来选）"}</small></span>
        </label>
      </section>
      <section className="gm-sec gm-howto">
        <h4>三句话学会</h4>
        <ol>
          <li>轮到你只做一件事：拿 3 个不同颜色的宝石、拿 2 个同色宝石、扣一张牌拿黄金，或者买一张牌。</li>
          <li>买下的牌永久抵 1 颗同色宝石，越买越便宜；牌上有分数的直接加分。</li>
          <li>某种颜色的牌攒够了，贵族会来访 +3 分。有人到 {WIN_POINTS} 分后打完这一轮，分最高的赢。</li>
        </ol>
        <p className="gm-hint">本局 {Math.max(MIN_PLAYERS, n)} 人：每色宝石 {g} 个、黄金 {GOLD} 个、贵族 {Math.max(MIN_PLAYERS, n) + 1} 位。</p>
        <button className="gm-btn gm-ghost" onClick={() => setRules(true)}>完整规则</button>
      </section>
      {!party && <a className="gm-btn gm-ghost" href="/">回大厅</a>}
      {msg && <p className="gm-error">{msg}</p>}
      <div className="gm-dock gm-lobby-dock">
        {host
          ? <button className="gm-btn gm-primary" data-testid="gm-start" disabled={!!need} onClick={() => { feel("submit"); void act({ type: "START" }); }}>{need || `开始游戏 · ${n} 人`}</button>
          : <button className="gm-btn gm-primary" disabled>{need || "等房主开始…"}</button>}
      </div>
      {rules && <RulesModal players={n} onClose={() => setRules(false)} />}
    </div>
  );
}

function RulesModal({ players, onClose }: { players: number; onClose: () => void }) {
  const n = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, players));
  return (
    <div className="gm-modal" role="dialog" aria-label="璀璨宝石规则" onClick={onClose}>
      <div className="gm-modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>璀璨宝石规则</h3>
        <p className="gm-hint">按官方规则书（基础版）。{MIN_PLAYERS}–{MAX_PLAYERS} 人。</p>
        <ul>
          <li><b>配件</b>：90 张发展卡（一级 40、二级 30、三级 20），每级翻开 4 张；贵族 = 人数 + 1 位；宝石每色 {gemsFor(2)}/{gemsFor(3)}/{gemsFor(4)} 个（2/3/4 人），黄金 {GOLD} 个。本局 {n} 人。</li>
          <li><b>轮到你，四选一</b>：
            ① 拿 3 个<b>不同颜色</b>的宝石（桌上不够 3 种颜色时，剩几种拿几种）；
            ② 拿 2 个<b>同色</b>宝石，这种颜色拿之前至少要有 4 个；
            ③ <b>扣一张牌</b>：桌上明牌或某一级牌堆顶的暗牌，放进自己的保留区，同时拿 1 个黄金（黄金没了也能扣）。最多保留 {RESERVE_LIMIT} 张；
            ④ <b>买一张牌</b>：桌上的或自己保留的，付清费用后放到面前。</li>
          <li><b>奖励</b>：每张买下的牌右上角的宝石是永久折扣，买牌时每张抵 1 个同色宝石，可以把费用抵到 0。</li>
          <li><b>黄金</b>：万能宝石，买牌时可以当任何颜色用（本网站自动先用同色宝石，不够再用黄金）。</li>
          <li><b>上限</b>：回合结束时宝石（含黄金）最多 {HAND_LIMIT} 个，多了要自己选退回。</li>
          <li><b>贵族</b>：回合结束时，某位贵族要求的各色牌你都够了，他自动来访 +3 分（只看买下的牌，不看宝石）。一回合最多来一位，同时够好几位时自己选。</li>
          <li><b>结束</b>：有人回合结束时到 {WIN_POINTS} 分，把这一轮打完（每人回合数一样），分最高的赢；同分时买的发展卡少的赢，还一样就并列。</li>
          <li><b>保留的牌</b>：桌上翻开扣下的大家都看过；从牌堆顶盲扣的只有自己知道是哪张。保留的牌只能自己买，不能弃掉。</li>
          <li><b>要塞模块</b>（房主开启时）：每人 3 座要塞。每次买牌后（补牌前）必须二选一：把一座要塞放到 / 挪到桌上一张没有对手要塞的明牌上（可以叠自己的）；或者拿掉某张牌上<b>正好 1 座</b>的对手要塞还给他。有对手要塞的牌你不能买也不能扣。自己 3 座都在同一张牌上时，做完主行动后可以付钱<b>征服</b>它（额外买下，之后再放一座要塞）。牌被买走或扣走时上面的要塞回到主人手里。</li>
          <li><b>贸易站模块</b>（房主开启时，和要塞二选一）：回合结束时（贵族之后），你买下的牌满足条件就自动在贸易站插 1 个家徽，此后一直有效：① 3 红 + 1 白：以后每买 1 张牌再拿 1 个宝石（插的那回合不算）；② 2 白：拿 2 个同色时再拿 1 个别的颜色；③ 3 蓝 + 1 黑：买牌时每个黄金抵 2 个同色；④ 5 绿 + 1 位贵族：+5 分；⑤ 3 黑：插了几个家徽就几分。加分也可能触发最后一轮。</li>
          <li>实在没有能做的行动时可以跳过（按官方赛事规则）。每回合 90 秒、退宝石和选贵族 30 秒，超时由人机替你走这一步；断线 25 秒后人机代打。</li>
        </ul>
        <button className="gm-btn gm-primary" onClick={onClose}>知道了</button>
      </div>
    </div>
  );
}

/* ---------- 对局 ---------- */

function useNow(now: () => number, on: boolean) {
  const [t, setT] = useState(now());
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setT(now()), 500);
    return () => clearInterval(id);
  }, [on]);
  return on ? t : now();
}
const nm = (v: GMView, i: number) => (i === v.me ? "你" : v.players[i].name);
const gemText = (g: Partial<Gems>) => TOKENS.filter((k) => (g[k] ?? 0) > 0).map((k) => (g[k]! > 1 ? `${g[k]}个` : "") + COLOR_NAME[k]).join("、");
function describe(e: GMEvent, v: GMView): string {
  const w = (i: number) => nm(v, i);
  switch (e.t) {
    case "take": return e.post ? `${w(e.by)}用贸易站拿了${gemText(e.gems)}` : `${w(e.by)}拿了${gemText(e.gems)}`;
    case "reserve": return e.fromDeck ? `${w(e.by)}从${LEVEL_NAME[e.level]}牌堆盲扣一张${e.gold ? "，拿了黄金" : ""}` : `${w(e.by)}扣下${LEVEL_NAME[e.level]}${e.id !== null ? COLOR_NAME[card(e.id).bonus] : ""}卡${e.gold ? "，拿了黄金" : ""}`;
    case "fort": {
      const c = card(e.id); const nmc = `${LEVEL_NAME[c.level]}${COLOR_NAME[c.bonus]}卡`;
      if (e.mode === "back") return `${nmc}上${w(e.by)}的 ${e.n} 座要塞回到手里`;
      if (e.mode === "remove") return `${w(e.by)}拔掉了${w(e.owner!)}在${nmc}上的要塞`;
      return `${w(e.by)}${e.mode === "move" ? "挪了一座要塞到" : "放了一座要塞到"}${nmc}${e.n! > 1 ? `（共 ${e.n} 座）` : ""}`;
    }
    case "buy": { const c = card(e.id); if (e.conquest) return `${w(e.by)}征服了${LEVEL_NAME[c.level]}${COLOR_NAME[c.bonus]}卡${c.points ? `，+${c.points} 分` : ""}！`; return `${w(e.by)}买下${e.fromReserve ? "保留的" : ""}${LEVEL_NAME[c.level]}${COLOR_NAME[c.bonus]}卡${c.points ? `，+${c.points} 分` : ""}`; }
    case "discard": return `${w(e.by)}退回${gemText(e.gems)}`;
    case "noble": return `贵族来拜访${w(e.by)}，+3 分`;
    case "post": return `${w(e.by)}在贸易站插上家徽：${POST_TEXT[e.i].name}`;
    case "pass": return `${w(e.by)}没有能做的行动，跳过`;
    case "last": return `${w(e.by)}达到 ${WIN_POINTS} 分！打完这一轮就结束`;
    case "end": return "游戏结束";
  }
}

type Sheet = { kind: "card"; id: number; where: "board" | "reserve"; level: 1 | 2 | 3; slot: number } | { kind: "deck"; level: 1 | 2 | 3 } | { kind: "player"; seat: number } | null;

function Game({ net, snap, party }: { net: Net; snap: GMRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const me = v.me;
  const mine = v.players[me];
  const myTurn = v.turn === me;
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<Color[]>([]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [rules, setRules] = useState(false);
  const [showPosts, setShowPosts] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [emotes, setEmotes] = useState(false);
  const [sound, setSound] = useState(soundOn());
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(null);
  const seen = useRef(v.log.at(-1)?.seq ?? 0);
  const dock = useRef<HTMLDivElement>(null);
  const now = useNow(net.now, !!snap.deadline);
  const left = snap.deadline ? Math.max(0, Math.ceil((snap.deadline - now) / 1000)) : null;

  useTurnAlert(myTurn && v.phase === "TURN", { sound: false, bannerRef: dock });
  useEffect(() => { if (myTurn && v.phase === "TURN") { gmSound("turn"); feel("turn", { sound: false }); } }, [v.turn, v.round]);
  // 回合变了就清掉选择
  useEffect(() => { setPick([]); setSheet((s) => (s?.kind === "player" ? s : null)); }, [v.turn, v.phase, snap.version]);

  // 新事件：提示与大字横幅（音效、动画在下面的 useLayoutEffect 里）
  useEffect(() => {
    const fresh = v.log.filter((e) => e.seq > seen.current);
    seen.current = v.log.at(-1)?.seq ?? seen.current;
    for (const e of fresh) {
      if (e.t === "buy" && e.conquest) setBanner({ text: e.by === me ? "征服成功！" : `${v.players[e.by].name}征服了一张牌`, key: e.seq });
      if (e.t === "last") setBanner({ text: `${e.by === me ? "你" : v.players[e.by].name}到 ${WIN_POINTS} 分了！最后一轮`, key: e.seq });
      if ("by" in e && e.by !== me && e.t !== "noble" && e.t !== "last") toast(describe(e, v), "info", 2000);
    }
  }, [v.log.at(-1)?.seq]);

  // 动画：宝石、卡牌、贵族从原来的位置飞到新位置；补上桌的新牌从牌堆翻进来
  const root = useRef<HTMLDivElement>(null);
  const shot = useRef<{ table: TableShot; bank: Map<string, Shot> } | null>(null);
  const animSeen = useRef(v.log.at(-1)?.seq ?? 0);
  // 开局入场：新开的一局（还没人行动），牌从牌堆依次翻出，贵族落下，筹码弹出
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || v.log.length || v.round !== 1) return;
    const decks = new Map([1, 2, 3].map((lv) => [lv, el.querySelector(`[data-deck="${lv}"]`)?.getBoundingClientRect()]));
    const cards = Array.from(el.querySelectorAll<HTMLElement>(".gm-market [data-card]"));
    // 从一级（最下面）开始发
    cards.reverse().forEach((node, k) => dealIn(node, decks.get(card(Number(node.dataset.card)).level), 200 + k * 85));
    Array.from(el.querySelectorAll<HTMLElement>(".gm-nobles .gm-noble")).forEach((n, k) => dropIn(n, 1250 + k * 110));
    Array.from(el.querySelectorAll<HTMLElement>(".gm-bank-gem")).forEach((n, k) => dropIn(n, 1500 + k * 70, 20));
    const ids: number[] = [];
    for (let k = 0; k < 12; k++) ids.push(window.setTimeout(() => gmSound("deal"), 220 + k * 85));
    ids.push(window.setTimeout(() => gmSound("gems", 3), 1550));
    ids.push(window.setTimeout(() => setBanner({ text: v.turn === me ? "你先手！" : `${v.players[v.turn].name} 先手`, key: -1 }), 1900));
    return () => ids.forEach(clearTimeout);
  }, []);
  // 结束：宣布赢家 + 筹码雨（之后外层切到结算页）
  useEffect(() => {
    if (v.phase !== "FINISHED") return;
    const win = v.winners.includes(me);
    const names = v.winners.map((i) => (i === me ? "你" : v.players[i].name)).join("、");
    setBanner({ text: win ? (v.winners.length > 1 ? "并列第一！" : "你赢了！") : `${names} 赢了`, key: -2 });
    const htmls = Array.from(root.current?.querySelectorAll<HTMLElement>(".gm-bank .gm-chip") ?? []).map((n) => n.outerHTML);
    const id = window.setTimeout(() => { gemRain(htmls); if (win) fanfare(); }, 500);
    gmSound(win ? "win" : "lose");
    return () => clearTimeout(id);
  }, [v.phase]);
  /** 上一次画面的数据：数字要从旧值开始跳 */
  const prevView = useRef<GMView | null>(null);
  const latestView = useRef(v);
  latestView.current = v;
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const prev = shot.current;
    const fresh = v.log.filter((e) => e.seq > animSeen.current);
    animSeen.current = v.log.at(-1)?.seq ?? animSeen.current;
    if (prev && fresh.length) animate(el, prev, fresh);
    shot.current = { table: snapshotTable(el), bank: snapshotBank(el) };
    prevView.current = v;
  });
  function animate(el: HTMLElement, prev: { table: TableShot; bank: Map<string, Shot> }, fresh: GMEvent[]) {
    const q = (sel: string) => el.querySelector<HTMLElement>(sel);
    const seatRect = (i: number) => q(`[data-seat="${i}"]`)?.getBoundingClientRect();
    const colRect = (i: number, c: Token) => q(i === me ? `[data-mycol="${c}"]` : `[data-seat="${i}"] [data-og="${c}"]`)?.getBoundingClientRect() ?? seatRect(i);
    const colChip = (i: number, c: Token) => { const r = colRect(i, c); return r && chipBox(r); };
    const bankRect = (c: Token) => q(`[data-bank="${c}"] .gm-chip`)?.getBoundingClientRect();
    const chipHtml = (c: Token) => prev.bank.get(c)?.html ?? q(`[data-bank="${c}"] .gm-chip`)?.outerHTML ?? "";
    const old = prevView.current;
    /** 某人某色宝石数字的元素（我的在底栏，别人的在对手条） */
    const gemCount = (i: number, c: Token) => (i === me ? q(`[data-mycol="${c}"] .gm-chip b`) : q(`[data-seat="${i}"] [data-og="${c}"]`));
    const bonusCount = (i: number, c: Color) => (i === me ? q(`[data-mycol="${c}"] .gm-col-card`) : q(`[data-seat="${i}"] [data-ob="${c}"]`));
    /** 数字先停在旧值，东西飞到时再 +1 并弹一下 */
    const held: [HTMLElement, () => number][] = [];
    const hold = (el: HTMLElement | null, from: number, final: number, latest: () => number) => {
      if (!el) return () => {};
      held.push([el, latest]);
      let cur = from;
      el.textContent = String(cur);
      if (from > 0) el.classList.remove("none");
      return () => { cur = Math.min(final, latest(), cur + 1); el.textContent = String(cur); el.classList.remove("none"); bump(el, 0); };
    };
    let delay = sceneLeft();
    for (const e of fresh) {
      if (e.t === "take" || e.t === "discard") {
        const list = TOKENS.flatMap((c) => Array.from({ length: e.gems[c] ?? 0 }, () => c));
        const ticks = new Map<Token, () => void>();
        if (e.t === "take" && old) for (const c of new Set(list)) ticks.set(c, hold(gemCount(e.by, c), old.players[e.by].gems[c], v.players[e.by].gems[c], () => latestView.current.players[e.by].gems[c]));
        list.forEach((c, k) => {
          const from = e.t === "take" ? prev.bank.get(c)?.rect : colChip(e.by, c);
          const to = e.t === "take" ? colChip(e.by, c) : bankRect(c);
          const tick = ticks.get(c);
          const land = () => { tick?.(); sparkle(to, GLINT[c], e.by === me ? 0.5 : 0.3); };
          if (from && to) fly(chipHtml(c), from, to, { trail: true, delay: delay + k * 90, ms: 520, scaleTo: e.by === me || e.t === "discard" ? 0.7 : 0.45, fade: e.t !== "take" || e.by !== me, onLand: land });
          else tick?.();
        });
        gmSound(e.t === "take" ? "gems" : "gem", list.length);
        if (e.by === me && e.t === "take") feel("select", { sound: false });
        delay += list.length * 90 + 120;
      } else if (e.t === "reserve") {
        const from = e.fromDeck ? prev.table.decks.get(String(e.level)) : prev.table.cards.get(String(e.id))?.rect;
        const html = e.fromDeck || e.id === null ? `<span class="gm-card back m l${e.level}" style="background-image:url(${ART}back-l${e.level}.webp)"></span>` : prev.table.cards.get(String(e.id))?.html ?? "";
        const to = (e.by === me ? q("[data-myres]")?.getBoundingClientRect() : undefined) ?? seatRect(e.by);
        if (from && to && html) fly(html, from, to, { delay, ms: 620, spin: e.by === me ? 0 : -8 });
        gmSound("card");
        if (e.gold) {
          const g = prev.bank.get("gold")?.rect;
          const gt = colRect(e.by, "gold");
          const land = old ? hold(gemCount(e.by, "gold"), old.players[e.by].gems.gold, v.players[e.by].gems.gold, () => latestView.current.players[e.by].gems.gold) : undefined;
          if (g && gt) fly(chipHtml("gold"), g, gt, { trail: true, delay: delay + 260, ms: 520, scaleTo: 0.6, onLand: () => { land?.(); sparkle(gt, GLINT.gold, 0.6); } });
          else land?.();
          setTimeout(() => gmSound("gold"), delay + 300);
        }
        delay += 380;
      } else if (e.t === "buy") {
        const src = prev.table.cards.get(String(e.id));
        const from = src?.rect ?? seatRect(e.by);
        const to = colRect(e.by, card(e.id).bonus);
        const land = old ? hold(bonusCount(e.by, card(e.id).bonus), old.players[e.by].bonus[card(e.id).bonus], v.players[e.by].bonus[card(e.id).bonus], () => latestView.current.players[e.by].bonus[card(e.id).bonus]) : undefined;
        const col = card(e.id).bonus;
        const hero = e.by === me || !!e.conquest;
        const pts = card(e.id).points;
        let span = 0;
        if (from && to && src) span = flyCard(src.html, from, to, { delay, hero, onLand: () => { land?.(); sparkle(to, [GLINT[col], "#fff3c4"], hero ? 1.3 : 0.8); } });
        else land?.();
        // 付出去的宝石飞回银行
        const paid = TOKENS.flatMap((c) => Array.from({ length: e.paid[c] ?? 0 }, () => c));
        paid.forEach((c, k) => { const a = colChip(e.by, c); const b = bankRect(c); if (a && b) fly(chipHtml(c), a, b, { delay: delay + 120 + k * 60, ms: 480, scaleTo: 1, fade: false, onLand: () => sparkle(b, GLINT[c], 0.25) }); });
        setTimeout(() => { gmSound("buy"); if (e.by === me) feel("stamp", { sound: false }); bump(q(e.by === me ? `[data-mycol="${card(e.id).bonus}"]` : `[data-seat="${e.by}"]`)); }, delay + Math.max(200, span - 60));
        if (pts && to) popText("+" + pts, to, "pts", delay + Math.max(200, span - 40));
        delay += Math.max(300, span - 180);
      } else if (e.t === "fort" && e.mode !== "back") {
        const cardNode = q(`.gm-market [data-card="${e.id}"]`);
        const at = cardNode?.getBoundingClientRect();
        const tower = (seat: number) => `<span class="gm-fort-fly" style="background-image:url(${towerArt(seat)})"></span>`;
        if (e.mode === "remove") {
          const to = seatRect(e.owner!);
          if (at && to) fly(tower(e.owner!), at, to, { delay, ms: 620, scaleTo: 0.6, arc: 80 });
          setTimeout(() => gmSound("unpick"), delay);
        } else {
          const from = e.mode === "move" ? prev.table.cards.get(String(e.from))?.rect : seatRect(e.by);
          if (at && from) fly(tower(e.by), from, at, { delay, ms: 560, scaleTo: 1, arc: 90, onLand: () => sparkle(at, SEAT_TONE[e.by % 4], 0.8) });
          setTimeout(() => { gmSound("gem"); if (cardNode) bump(cardNode); }, delay + 520);
        }
        delay += 420;
      } else if (e.t === "noble") {
        const src = prev.table.nobles.get(String(e.id));
        const to = seatRect(e.by);
        const end = src && to ? scene({
          html: src.html, from: src.rect, to, delay: delay + 150,
          title: e.by === me ? "贵族来拜访你" : `贵族拜访了${v.players[e.by].name}`, note: "+3 分",
          onShow: () => gmSound("noble"), onLand: () => popText("+3", to, "noble"),
        }) : 0;
        if (!end) gmSound("noble");
        delay = Math.max(delay + 300, end - 250);
      }
    }
    // 补上桌的新牌：从对应牌堆翻进来
    let dealt = 0;
    for (const node of Array.from(el.querySelectorAll<HTMLElement>(".gm-market [data-card]"))) {
      const id = node.dataset.card!;
      if (prev.table.cards.has(id)) continue;
      const lv = card(Number(id)).level;
      dealIn(node, el.querySelector(`[data-deck="${lv}"]`)?.getBoundingClientRect(), delay + 150 + dealt * 120);
      setTimeout(() => gmSound("deal"), delay + 180 + dealt * 120);
      dealt++;
    }
    // 保险：动画被打断或一次来了好几步，最后都把数字校正成真实值
    if (held.length) setTimeout(() => { for (const [node, latest] of held) if (node.isConnected) { const n = latest(); node.textContent = String(n); node.classList.toggle("none", n === 0 && node.tagName === "U"); } }, delay + 2000);
  }
  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), banner.key === -2 ? 3400 : 1800);
    return () => clearTimeout(id);
  }, [banner?.key]);

  useTurnLight(root, v.turn, v.phase !== "FINISHED");

  const send = async (b: Body) => {
    if (busy) return "busy";
    setBusy(true);
    const err = await net.send({ ...b, version: snap.version } as GMClientCommand);
    setBusy(false);
    if (err) { toast(err, "warn"); gmSound("deny"); feel("lose", { sound: false }); }
    return err;
  };

  /* 拿宝石：点银行里的宝石组合 */
  const colorsLeft = COLORS.filter((c) => v.bank[c] > 0);
  const want3 = Math.min(3, colorsLeft.length);
  const postTwo = (mine.posts ?? []).includes(1);
  const pickTwo = (pick.length === 2 || (pick.length === 3 && postTwo && pick[2] !== pick[0])) && pick[0] === pick[1];
  const tapBank = (c: Token) => {
    if (!myTurn || v.phase !== "TURN" || busy) return;
    if (c === "gold") { gmSound("deny"); toast("黄金不能直接拿：扣一张牌时才能拿 1 个", "info", 2200); return; }
    feel("tap", { sound: false });
    gmSound(pick.includes(c as Color) && !(pick.length === 1 && v.bank[c] >= 4) ? "unpick" : "pick");
    setSheet(null);
    setPick((cur) => {
      if (cur.length === 1 && cur[0] === c) {
        if (v.bank[c] >= 4) return [c, c];
        toast(`${COLOR_NAME[c]}只剩 ${v.bank[c]} 个，要 4 个以上才能拿两个同色`, "info", 2200);
        return [];
      }
      if (cur.length === 2 && cur[0] === cur[1]) {
        if (cur[0] === c) return [];
        // 贸易站「2 白」：两个同色之外再加 1 个别的颜色
        if (postTwo && v.bank[c] > 0) return [...cur, c as Color];
        return [c];
      }
      if (cur.length === 3 && cur[0] === cur[1] && postTwo) return cur[2] === c ? cur.slice(0, 2) : cur[0] === c ? [] : [cur[0], cur[1], c as Color];
      if (cur.includes(c)) return cur.filter((x) => x !== c);
      if (v.bank[c] <= 0) return cur;
      if (cur.length >= 3) return [...cur.slice(1), c];
      return [...cur, c];
    });
  };
  const pickOk = pickTwo || (pick.length === want3 && new Set(pick).size === pick.length && pick.length > 0);
  const pickNote = !pick.length ? "" : pickTwo ? `拿 2 个${COLOR_NAME[pick[0]]}${pick[2] ? `和 1 个${COLOR_NAME[pick[2]]}` : postTwo ? "（贸易站：还可以再点 1 个别的颜色）" : ""}` : pick.length < want3 ? `再选 ${want3 - pick.length} 种颜色（不能重复）；同一颜色点两下 = 拿 2 个同色` : `拿 ${pick.map((c) => COLOR_NAME[c]).join("、")}`;
  const afterTake = total(mine.gems) + pick.length;

  /* 买得起吗：先用宝石，不够用黄金 */
  const pay = (id: number) => {
    const p = payment(mine, id);
    return { pay: p ?? {}, short: p ? 0 : Math.max(1, shortBy({ ...mine, reserved: [] }, id)) };
  };
  const canAct = myTurn && v.phase === "TURN" && !busy;
  const forts = v.forts;
  const held = (id: number) => forts?.[id] && forts[id].seat !== me ? forts[id] : null;
  const affordable = (id: number) => pay(id).short === 0 && !held(id);
  const fortLeft = forts ? FORTS_PER_PLAYER - Object.values(forts).reduce((t, f) => t + (f.seat === me ? f.n : 0), 0) : 0;
  const fortPhase = myTurn && v.phase === "FORT";
  /** 放要塞这一步，这张牌能做什么 */
  const fortOps = (id: number) => {
    const f = forts?.[id];
    const mineOn = Object.keys(forts ?? {}).map(Number).filter((x) => forts![x].seat === me && x !== id);
    if (f && f.seat !== me) return f.n === 1 ? { remove: true, place: false, from: [] as number[] } : null;
    return { remove: false, place: fortLeft > 0, from: mineOn };
  };
  const [fortSheet, setFortSheet] = useState<number | null>(null);
  useEffect(() => { if (!fortPhase) setFortSheet(null); }, [fortPhase]);

  const others = v.players.map((_, i) => i).filter((i) => i !== me);
  const status = (() => {
    if (v.phase === "FINISHED") return "游戏结束！马上看结果…";
    if (v.phase === "DISCARD") return myTurn ? `宝石超过 ${HAND_LIMIT} 个，选 ${total(mine.gems) - HAND_LIMIT} 个退回` : `${nm(v, v.turn)}在退回多余的宝石…`;
    if (v.phase === "NOBLE") return myTurn ? "好几位贵族都想来，选一位" : `${nm(v, v.turn)}在选贵族…`;
    if (v.phase === "POST_GEM") return myTurn ? "贸易站：选 1 个宝石" : `${nm(v, v.turn)}在拿贸易站送的宝石…`;
    if (v.phase === "FORT") return myTurn ? `放要塞：点桌上一张牌${fortLeft ? `（手里还有 ${fortLeft} 座）` : "（手里没有了，可以挪一座）"}` : `${nm(v, v.turn)}在放要塞…`;
    if (v.phase === "CONQUEST") return myTurn ? "可以征服！" : `${nm(v, v.turn)}在考虑征服…`;
    if (myTurn) return pick.length ? pickNote : "轮到你：点宝石拿取，或点一张牌买下 / 扣下";
    return `等 ${v.players[v.turn].name} 行动…`;
  })();

  return (
    <div className={"gm-game gm-classic" + (myTurn ? " my-turn" : "") + (v.lastRound ? " last-round" : "") + (v.posts ? " with-posts" : "")} data-n={v.players.length} data-testid="gm-game" ref={root}>
      <div className="gm-turnlight" aria-hidden="true"><i /></div>
      <header className="gm-top">
        <div className="gm-top-title">
          <b>第 {v.round} 轮</b>
          {v.lastRound && <em className="gm-last">最后一轮</em>}
        </div>
        <div className="gm-top-tools">
          <button className="gm-btn gm-tool" onClick={() => { feel("tap"); setRules(true); }}>规则</button>
          <button className="gm-btn gm-tool" onClick={() => { feel("tap"); setShowLog(true); }}>记录</button>
          <button className="gm-btn gm-tool" onClick={() => setEmotes((x) => !x)}>表情</button>
          <button className="gm-btn gm-tool" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); }}>{sound ? "音效开" : "音效关"}</button>
          {!party && <a className="gm-btn gm-tool" href="/">大厅</a>}
        </div>
      </header>
      {emotes && <div className="gm-emote-bar">{GM_EMOTES.map((e) => <button key={e} className="gm-btn gm-emote" onClick={() => { net.emote(e); setEmotes(false); }}>{e}</button>)}</div>}

      <section className="gm-opps" aria-label="对手">
        {others.map((i) => <OppChip key={i} seat={i} p={v.players[i]} turn={v.turn === i} auto={!!snap.players.find((x) => x.playerId === snap.seats[i])?.auto} onClick={() => { feel("tap"); setSheet({ kind: "player", seat: i }); }} />)}
      </section>

      <section className="gm-nobles" aria-label="贵族">
        {v.nobles.map((id) => <NobleTile key={id} id={id} mine={mine.bonus} table />)}
        {!v.nobles.length && <span className="gm-hint">贵族都已经被请走了</span>}
      </section>

      {v.posts && (
        <section className="gm-posts" aria-label="贸易站">
          {POSTS.map((_, i) => (
            <button key={i} type="button" className={"gm-post" + ((mine.posts ?? []).includes(i) ? " mine" : "")} data-post={i} onClick={() => { feel("tap"); setShowPosts(true); }}
              aria-label={`贸易站「${POST_TEXT[i].name}」：${POST_TEXT[i].text}`}>
              <PostNeed i={i} />
              <b>{POST_TEXT[i].name}</b>
              <span className="gm-post-coats">{v.players.map((p, seat) => (p.posts ?? []).includes(i) ? <i key={seat} style={{ background: SEAT_TONE[seat % 4] }} title={p.name} /> : null)}</span>
            </button>
          ))}
        </section>
      )}

      <section className="gm-market" aria-label="发展卡">
        {[3, 2, 1].map((lv) => (
          <div key={lv} className={"gm-row l" + lv}>
            <CardBack deck level={lv as 1 | 2 | 3} count={v.deckCount[lv - 1]} onClick={v.deckCount[lv - 1] ? () => { feel("tap"); setPick([]); setSheet({ kind: "deck", level: lv as 1 | 2 | 3 }); } : undefined} />
            {v.board[lv - 1].map((id, slot) => id === null
              ? <span key={"e" + slot} className="gm-card empty m" aria-label="空位" />
              : <DevCard key={id} id={id} can={myTurn && v.phase === "TURN" && affordable(id)} fort={forts?.[id]} me={me}
                  target={fortPhase && !!fortOps(id)}
                  tag={myTurn && v.phase === "TURN" && affordable(id) ? "买得起" : undefined}
                  onClick={() => {
                    feel("tap"); setPick([]);
                    if (fortPhase) { if (fortOps(id)) setFortSheet(id); else { gmSound("deny"); toast("这张牌上有 2 座以上的对手要塞，动不了", "info", 2200); } return; }
                    setSheet({ kind: "card", id, where: "board", level: lv as 1 | 2 | 3, slot });
                  }} />)}
          </div>
        ))}
      </section>

      <section className="gm-bank" aria-label="宝石银行">
        {TOKENS.map((c) => {
          const chosen = pick.filter((x) => x === c).length;
          return (
            <button key={c} type="button" className={`gm-bank-gem t-${c}${chosen ? " on" : ""}${v.bank[c] === 0 ? " out" : ""}`} data-testid={"gm-bank-" + c} data-bank={c}
              aria-label={`${COLOR_NAME[c]}，剩 ${v.bank[c]} 个${chosen ? `，已选 ${chosen}` : ""}`} onClick={() => tapBank(c)}>
              <span className="gm-stack">
                {Array.from({ length: Math.max(0, Math.min(v.bank[c], 7) - 1) }, (_, k) => <i key={k} style={{ ["--k" as string]: k + 1, backgroundImage: `url(${ART}token-${c}.webp)` }} />)}
                <Chip c={c} size="lg" />
              </span>
              <b>{v.bank[c]}</b>
              {chosen > 0 && <em>{chosen > 1 ? "×2" : "✓"}</em>}
            </button>
          );
        })}
      </section>

      <Feed items={v.log.map((e) => ({ seq: e.seq, text: describe(e, v), mine: "by" in e && e.by === me }))} />

      <div className={"gm-dock" + (myTurn ? " mine" : "") + (canAct && pick.length ? " picking" : "")} ref={dock} data-testid="gm-dock">
        <MyArea p={mine} seat={me} forts={forts ? fortLeft : null} onReserved={(id) => { feel("tap"); setPick([]); setSheet({ kind: "card", id, where: "reserve", level: card(id).level, slot: -1 }); }} />
        <div className="gm-status" role="status" hidden={canAct && pick.length > 0}>
          <span>{status}</span>
          {left !== null && <em className={"gm-clock" + (left <= 10 ? " hurry" : "")}>{left}s</em>}
        </div>
        {canAct && pick.length > 0 && (
          <div className="gm-tray" aria-label="已选的宝石">
            {Array.from({ length: pickTwo ? (postTwo ? 3 : 2) : Math.max(want3, 1) }, (_, k) => pick[k]
              ? <button key={k + pick[k]} type="button" className="gm-slot on" aria-label={`取消${COLOR_NAME[pick[k]]}`} onClick={() => tapBank(pick[k])}><Chip c={pick[k]} size="md" /></button>
              : <span key={"e" + k} className="gm-slot" aria-hidden="true" />)}
            <small>{pickTwo ? (postTwo ? "两个同色 + 1 个别色（可不拿）" : "两个同色") : `三种不同颜色 · 已选 ${pick.length}/${want3}`}</small>
            {left !== null && <em className={"gm-clock" + (left <= 10 ? " hurry" : "")}>{left}s</em>}
          </div>
        )}
        {canAct && pick.length > 0 && (
          <div className="gm-actions">
            <button className="gm-btn gm-ghost" onClick={() => setPick([])}>重选</button>
            <button className="gm-btn gm-primary" data-testid="gm-take" disabled={!pickOk} onClick={async () => { feel("submit"); if (!(await send({ type: "TAKE", colors: pick }))) setPick([]); }}>
              {pickOk ? `拿走 ${pick.map((c) => COLOR_NAME[c]).join("、")}${afterTake > HAND_LIMIT ? `（之后要退回 ${afterTake - HAND_LIMIT} 个）` : ""}` : `还差 ${want3 - pick.length} 种颜色`}
            </button>
          </div>
        )}
        {canAct && !pick.length && noMove(v) && <div className="gm-actions"><button className="gm-btn gm-primary" onClick={() => void send({ type: "PASS" })}>没有能做的行动，跳过这一回合</button></div>}
      </div>

      {sheet?.kind === "card" && (
        <CardSheet id={sheet.id} where={sheet.where} v={v} canAct={canAct} pay={pay(sheet.id)} held={sheet.where === "board" ? held(sheet.id) : null} onClose={() => setSheet(null)}
          onBuy={async () => { feel("submit"); if (!(await send({ type: "BUY", id: sheet.id }))) setSheet(null); }}
          onReserve={async () => { feel("submit"); if (!(await send({ type: "RESERVE", level: sheet.level, slot: sheet.slot }))) setSheet(null); }} />
      )}
      {sheet?.kind === "deck" && (
        <Modal onClose={() => setSheet(null)} title={`${LEVEL_NAME[sheet.level]}牌堆`}>
          <div className="gm-sheet-card"><CardBack level={sheet.level} count={v.deckCount[sheet.level - 1]} /></div>
          <p className="gm-hint">剩 {v.deckCount[sheet.level - 1]} 张。盲扣牌堆顶一张：只有你知道是哪张{v.bank.gold ? "，同时拿 1 个黄金" : "（黄金已拿完，这次拿不到黄金）"}。</p>
          <ActionButton ok={canAct && mine.reserved.length < RESERVE_LIMIT} why={!myTurn ? "还没轮到你" : v.phase !== "TURN" ? "先处理完这一步" : mine.reserved.length >= RESERVE_LIMIT ? `最多保留 ${RESERVE_LIMIT} 张` : ""}
            onClick={async () => { feel("submit"); if (!(await send({ type: "RESERVE", level: sheet.level, slot: "deck" }))) setSheet(null); }}>
            盲扣一张{LEVEL_NAME[sheet.level]}牌{v.bank.gold ? " · +1 黄金" : ""}
          </ActionButton>
        </Modal>
      )}
      {sheet?.kind === "player" && <PlayerSheet v={v} seat={sheet.seat} onClose={() => setSheet(null)} />}
      {myTurn && v.phase === "DISCARD" && <DiscardPanel p={mine} busy={busy} onSend={(g) => void send({ type: "DISCARD", gems: g })} />}
      {fortPhase && fortSheet !== null && fortOps(fortSheet) && (() => {
        const id = fortSheet; const o = fortOps(id)!; const f = forts?.[id];
        const go = async (c: Body) => { feel("submit"); setFortSheet(null); await send(c); };
        return (
          <Modal title="放要塞" onClose={() => setFortSheet(null)}>
            <div className="gm-sheet-card"><DevCard id={id} size="l" fort={f} me={me} /></div>
            <p className="gm-hint">{o.remove ? "这张牌上正好 1 座对手的要塞，可以拔掉还给他。" : "放上要塞后，这张牌只有你能买或扣；3 座都堆在同一张上，就能在行动后直接征服它。"}</p>
            {o.remove && <ActionButton ok why="" onClick={() => void go({ type: "FORT", mode: "remove", id })}>拔掉 {v.players[f!.seat].name} 的要塞，还给他</ActionButton>}
            {o.place && <ActionButton ok why="" onClick={() => void go({ type: "FORT", mode: "place", id })}>放一座要塞{f ? `（叠成 ${f.n + 1} 座）` : ""} · 手里剩 {fortLeft - 1}</ActionButton>}
            {o.from.length > 0 && <p className="gm-hint">或者从别的牌上挪一座过来：</p>}
            {o.from.length > 0 && <div className="gm-fort-from">{o.from.map((from) => (
              <button key={from} type="button" className="gm-btn gm-ghost" onClick={() => void go({ type: "FORT", mode: "move", from, id })}>
                从{LEVEL_NAME[card(from).level]}{COLOR_NAME[card(from).bonus]}卡挪来（那里有 {forts![from].n} 座）
              </button>))}</div>}
            {!o.remove && !o.place && !o.from.length && <p className="gm-hint">这张牌现在放不了要塞，换一张。</p>}
          </Modal>
        );
      })()}
      {myTurn && v.phase === "CONQUEST" && (
        <div className="gm-modal" role="dialog" aria-label="征服">
          <div className="gm-modal-card">
            <h3>征服！</h3>
            <p className="gm-hint">你的 {FORTS_PER_PLAYER} 座要塞都在这张牌上，可以马上付钱把它买下（这一回合额外买一张），之后还能再放一座要塞。</p>
            <div className="gm-sheet-card">{v.options.map((id) => <DevCard key={id} id={id} size="l" fort={forts?.[id]} me={me} />)}</div>
            {v.options.map((id) => (
              <ActionButton key={id} ok={!busy} why="" onClick={() => { feel("submit"); void send({ type: "CONQUER", id }); }}>
                征服{total(pay(id).pay) ? `（付 ${gemText(pay(id).pay)}）` : "（不用付宝石）"}
              </ActionButton>
            ))}
            <ActionButton ghost ok={!busy} why="" onClick={() => { feel("tap"); void send({ type: "CONQUER_SKIP" }); }}>先不征服</ActionButton>
          </div>
        </div>
      )}
      {showPosts && (
        <Modal title="贸易站" onClose={() => setShowPosts(false)}>
          <p className="gm-hint">回合结束时（贵族之后），你买下的牌满足条件就自动插上家徽，从此一直有效。</p>
          <ul className="gm-post-list">
            {POSTS.map((_, i) => (
              <li key={i} className={(mine.posts ?? []).includes(i) ? "mine" : ""}>
                <PostNeed i={i} />
                <div><b>{POST_TEXT[i].name}</b><small>{POST_TEXT[i].text}</small></div>
                <span className="gm-post-coats">{v.players.map((p, seat) => (p.posts ?? []).includes(i) ? <i key={seat} style={{ background: SEAT_TONE[seat % 4] }} title={p.name} /> : null)}</span>
              </li>
            ))}
          </ul>
        </Modal>
      )}
      {myTurn && v.phase === "POST_GEM" && (
        <div className="gm-modal" role="dialog" aria-label="贸易站送的宝石">
          <div className="gm-modal-card">
            <h3>贸易站：拿 1 个宝石</h3>
            <p className="gm-hint">你买了一张牌，「买牌送宝石」给你 1 个（不能拿黄金）。</p>
            <div className="gm-post-gems">
              {COST_ORDER.filter((c) => v.bank[c] > 0).map((c) => (
                <button key={c} type="button" className="gm-btn gm-post-gem" data-testid={"gm-postgem-" + c} disabled={busy} onClick={() => { feel("submit"); void send({ type: "POST_GEM", color: c }); }}>
                  <Chip c={c} n={v.bank[c]} size="lg" /><span>{COLOR_NAME[c]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {myTurn && v.phase === "NOBLE" && (
        <div className="gm-modal" role="dialog" aria-label="选贵族">
          <div className="gm-modal-card">
            <h3>选一位来拜访的贵族</h3>
            <p className="gm-hint">一回合只能来一位，其他的之后还有机会。</p>
            <div className="gm-noble-pick">{v.options.map((id) => <NobleTile key={id} id={id} size="l" mine={mine.bonus} onClick={() => { feel("submit"); void send({ type: "NOBLE", id }); }} />)}</div>
          </div>
        </div>
      )}
      {banner && <div className={"gm-banner" + (banner.key === -2 ? " long" : "")} key={banner.key}>{banner.text}</div>}
      {rules && <RulesModal players={v.players.length} onClose={() => setRules(false)} />}
      {showLog && <Modal title="出牌记录" onClose={() => setShowLog(false)}>
        <ol className="gm-log">{[...v.log].reverse().map((e) => <li key={e.seq}>{describe(e, v)}</li>)}</ol>
        {!v.log.length && <p className="gm-hint">还没有人行动</p>}
      </Modal>}
    </div>
  );
}

function noMove(v: GMView) {
  const p = v.players[v.me];
  if (COLORS.some((c) => v.bank[c] > 0)) return false;
  if (p.reserved.length < RESERVE_LIMIT && (v.board.flat().some((x) => x !== null && !(v.forts?.[x] && v.forts[x].seat !== v.me)) || v.deckCount.some((n) => n > 0))) return false;
  const ids = [...v.board.flat().filter((x): x is number => x !== null && !(v.forts?.[x] && v.forts[x].seat !== v.me)), ...p.reserved.map((r) => r.id).filter((x): x is number => x !== null)];
  return !ids.some((id) => {
    const c = card(id);
    let gold = 0;
    for (const k of COLORS) gold += Math.max(0, (c.cost[k] ?? 0) - p.bonus[k] - p.gems[k]);
    return gold <= p.gems.gold;
  });
}

/** 电脑、平板横屏右侧的行动记录：最近的在最下面，旧的往上淡出 */
export function Feed({ items }: { items: { seq: number; text: string; mine: boolean }[] }) {
  return (
    <section className="gm-feed" aria-label="最近的行动">
      <ol>{items.slice(-14).reverse().map((e) => <li key={e.seq} className={e.mine ? "mine" : ""}>{e.text}</li>)}</ol>
    </section>
  );
}

export function ActionButton({ ok, why, onClick, children, ghost }: { ok: boolean; why: string; onClick: () => void; children: ReactNode; ghost?: boolean }) {
  return (
    <div className="gm-act">
      <button className={"gm-btn " + (ghost ? "gm-ghost" : "gm-primary")} disabled={!ok} onClick={onClick}>{children}</button>
      {!ok && why && <small className="gm-why">{why}</small>}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="gm-modal" role="dialog" aria-label={title} onClick={onClose}>
      <div className="gm-modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
        <button className="gm-btn gm-ghost" onClick={onClose}>关闭</button>
      </div>
    </div>
  );
}

function CardSheet({ id, where, v, canAct, pay, held, onClose, onBuy, onReserve }: {
  id: number; where: "board" | "reserve"; v: GMView; canAct: boolean; pay: { pay: Partial<Gems>; short: number }; held: Fort | null;
  onClose: () => void; onBuy: () => void; onReserve: () => void;
}) {
  const c = card(id);
  const me = v.players[v.me];
  const myTurn = v.turn === v.me;
  const notNow = !myTurn ? "还没轮到你" : v.phase !== "TURN" ? "先处理完这一步" : held ? `${v.players[held.seat].name}的要塞占着这张牌` : "";
  const freeBy = COST_ORDER.filter((k) => c.cost[k]).map((k) => ({ k, need: c.cost[k]!, bonus: Math.min(me.bonus[k], c.cost[k]!) }));
  return (
    <Modal title={`${LEVEL_NAME[c.level]}${COLOR_NAME[c.bonus]}卡${where === "reserve" ? "（你保留的）" : ""}`} onClose={onClose}>
      <div className="gm-sheet-card"><DevCard id={id} size="l" fort={v.forts?.[id]} me={v.me} /></div>
      {held && <p className="gm-hint gm-warn">上面有 {v.players[held.seat].name} 的要塞：只有他能买或扣这张牌。等他的要塞被拔掉才行。</p>}
      <ul className="gm-cost-table">
        {freeBy.map(({ k, need, bonus }) => (
          <li key={k}>
            <Gem c={k} size={18} />
            <span>{COLOR_NAME[k]} {need}</span>
            <small>{bonus ? `牌抵 ${bonus}` : ""}{(pay.pay[k] ?? 0) ? `${bonus ? " · " : ""}付 ${pay.pay[k]}` : ""}{need - bonus - (pay.pay[k] ?? 0) > 0 ? ` · ${pay.short === 0 ? "金补" : "缺"} ${need - bonus - (pay.pay[k] ?? 0)}` : ""}</small>
          </li>
        ))}
      </ul>
      {(pay.pay.gold ?? 0) > 0 && pay.short === 0 && <p className="gm-hint">不够的用 {pay.pay.gold} 个黄金补。</p>}
      <p className="gm-hint">买下：{c.points ? `+${c.points} 分，` : ""}以后买牌永久抵 1 个{COLOR_NAME[c.bonus]}。</p>
      <ActionButton ok={canAct && pay.short === 0} why={notNow || (pay.short ? `还差 ${pay.short} 颗宝石` : "")} onClick={onBuy}>
        买下{pay.short === 0 && total(pay.pay) ? `（付 ${gemText(pay.pay)}）` : pay.short === 0 ? "（不用付宝石）" : ""}
      </ActionButton>
      {where === "board" && (
        <ActionButton ghost ok={canAct && me.reserved.length < RESERVE_LIMIT} why={notNow || (me.reserved.length >= RESERVE_LIMIT ? `最多保留 ${RESERVE_LIMIT} 张` : "")} onClick={onReserve}>
          扣下这张{v.bank.gold ? " · +1 黄金" : "（黄金已拿完）"}
        </ActionButton>
      )}
    </Modal>
  );
}

function OppChip({ p, seat, turn, auto, onClick }: { p: ViewPlayer; seat: number; turn: boolean; auto: boolean; onClick: () => void }) {
  return (
    <button type="button" className={"gm-opp" + (turn ? " turn" : "")} data-seat={seat} onClick={onClick} aria-label={`${p.name}，${p.points} 分，点开看详情`}>
      <span className="gm-opp-head">
        <b className="gm-name">{p.name}</b>
        {turn && <em className="gm-acting">行动中</em>}
        {auto && <em className="gm-auto">代打</em>}
        <strong className="gm-score"><RollingNumber value={p.points} /></strong>
      </span>
      <span className="gm-opp-row">
        {COST_ORDER.map((c) => <i key={c} className={"gm-mini t-" + c + (p.bonus[c] || p.gems[c] ? "" : " zero")}><s data-ob={c}>{p.bonus[c]}</s><u data-og={c} className={p.gems[c] ? "" : "none"}>{p.gems[c]}</u></i>)}
        <i className={"gm-mini t-gold" + (p.gems.gold ? "" : " zero")}><s className="none" /><u data-og="gold">{p.gems.gold}</u></i>
      </span>
      <span className="gm-opp-foot">
        {p.reserved.length > 0 && <small>扣 {p.reserved.length}</small>}
        {p.nobles.length > 0 && <small>贵族 {p.nobles.length}</small>}
        <small>宝石 {total(p.gems)}</small>
      </span>
    </button>
  );
}

function MyArea({ p, seat, forts, onReserved }: { p: ViewPlayer; seat: number; forts: number | null; onReserved: (id: number) => void }) {
  return (
    <section className="gm-me" aria-label="我的" data-seat={seat}>
      <div className="gm-me-head">
        <b>你</b>
        <strong className="gm-score big"><RollingNumber value={p.points} /><small> / {WIN_POINTS}</small></strong>
        {forts !== null && <span className="gm-me-forts" title={`手里还有 ${forts} 座要塞`} style={{ ["--tone" as string]: SEAT_TONE[seat % 4] }}>{Array.from({ length: forts }, (_, i) => <i key={i} style={{ backgroundImage: `url(${towerArt(seat)})` }} />)}{!forts && <small>要塞都在桌上</small>}</span>}
        <span className="gm-me-count">宝石 {total(p.gems)}/{HAND_LIMIT}</span>
        {p.nobles.length > 0 && <span className="gm-me-nobles">{p.nobles.map((id) => <NobleTile key={id} id={id} size="s" />)}</span>}
      </div>
      <div className="gm-me-cols">
        {COST_ORDER.map((c) => (
          <span key={c} className={"gm-col t-" + c} data-mycol={c} aria-label={`${COLOR_NAME[c]}：牌 ${p.bonus[c]} 张，宝石 ${p.gems[c]} 个`}>
            <i className="gm-col-card">{p.bonus[c]}</i>
            <Chip c={c} n={p.gems[c]} size="sm" dim={!p.gems[c]} />
          </span>
        ))}
        <span className="gm-col t-gold" data-mycol="gold" aria-label={`黄金 ${p.gems.gold} 个`}>
          <i className="gm-col-card none" />
          <Chip c="gold" n={p.gems.gold} size="sm" dim={!p.gems.gold} />
        </span>
      </div>
      <div className="gm-me-piles" aria-hidden="true">
        {COST_ORDER.map((c) => {
          const ids = p.cards.filter((id) => card(id).bonus === c);
          return <span key={c} style={{ ["--n" as string]: Math.max(1, ids.length - 1) }}>{ids.map((id, k) => <i key={id} style={{ ["--i" as string]: k }}><DevCard id={id} size="s" /></i>)}</span>;
        })}
      </div>
      <div className="gm-me-reserved" data-myres="1">
        <small>保留 {p.reserved.length}/{RESERVE_LIMIT}</small>
        {p.reserved.map((r, i) => r.id !== null ? <DevCard key={r.id} id={r.id} size="s" tag={r.hidden ? "暗" : undefined} onClick={() => onReserved(r.id!)} /> : <CardBack key={"h" + i} level={r.level} size="s" />)}
      </div>
    </section>
  );
}

function PlayerSheet({ v, seat, onClose }: { v: GMView; seat: number; onClose: () => void }) {
  const p = v.players[seat];
  const byColor = COST_ORDER.map((c) => ({ c, ids: p.cards.filter((id) => card(id).bonus === c) }));
  return (
    <Modal title={`${p.name} · ${p.points} 分`} onClose={onClose}>
      <div className="gm-ps-gems">{TOKENS.map((c) => <Chip key={c} c={c} n={p.gems[c]} size="md" dim={!p.gems[c]} />)}</div>
      <p className="gm-hint">宝石 {total(p.gems)} 个 · 发展卡 {p.cards.length} 张 · 保留 {p.reserved.length} 张</p>
      <div className="gm-ps-cards">
        {byColor.map(({ c, ids }) => (
          <div key={c} className="gm-ps-col">
            <Gem c={c} size={18} />
            <b>{ids.length}</b>
            <small>{ids.reduce((t, id) => t + card(id).points, 0) ? `${ids.reduce((t, id) => t + card(id).points, 0)} 分` : ""}</small>
          </div>
        ))}
      </div>
      {p.reserved.length > 0 && <div className="gm-ps-reserved"><small>保留：</small>{p.reserved.map((r, i) => r.id !== null ? <DevCard key={i} id={r.id} size="s" /> : <CardBack key={i} level={r.level} size="s" label={`盲扣的${LEVEL_NAME[r.level]}牌`} />)}</div>}
      {p.nobles.length > 0 && <div className="gm-ps-reserved"><small>贵族：</small>{p.nobles.map((id) => <NobleTile key={id} id={id} size="s" />)}</div>}
    </Modal>
  );
}

function DiscardPanel({ p, busy, onSend }: { p: ViewPlayer; busy: boolean; onSend: (g: Partial<Gems>) => void }) {
  const over = total(p.gems) - HAND_LIMIT;
  const [back, setBack] = useState<Partial<Gems>>({});
  const n = total(back);
  return (
    <div className="gm-modal" role="dialog" aria-label="退回宝石">
      <div className="gm-modal-card">
        <h3>宝石超过 {HAND_LIMIT} 个</h3>
        <p className="gm-hint">选 {over} 个退回银行（已选 {n}/{over}）</p>
        <div className="gm-discard">
          {TOKENS.filter((k) => p.gems[k] > 0).map((k) => (
            <div key={k} className="gm-step">
              <Chip c={k} n={p.gems[k] - (back[k] ?? 0)} size="md" />
              <button className="gm-btn gm-mini" disabled={!back[k]} onClick={() => setBack((b) => ({ ...b, [k]: (b[k] ?? 0) - 1 }))}>－</button>
              <b>{back[k] ?? 0}</b>
              <button className="gm-btn gm-mini" disabled={n >= over || (back[k] ?? 0) >= p.gems[k]} onClick={() => { feel("tap"); setBack((b) => ({ ...b, [k]: (b[k] ?? 0) + 1 })); }}>＋</button>
            </div>
          ))}
        </div>
        <button className="gm-btn gm-primary" data-testid="gm-discard" disabled={n !== over || busy} onClick={() => { feel("submit"); onSend(back); }}>
          {n === over ? `退回 ${gemText(back)}` : `还要选 ${over - n} 个`}
        </button>
      </div>
    </div>
  );
}

/* ---------- 结算（整页，不是浮层） ---------- */

function Final({ net, snap, party }: { net: Net; snap: GMRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const me = v.me;
  const host = snap.players.find((p) => p.playerId === snap.mySeat)?.host;
  const ranking = v.ranking ?? v.players.map((_, i) => i);
  const win = v.winners.includes(me);
  useEffect(() => { feel(win ? "win" : "lose", { sound: false }); if (win) fanfare(); }, []);
  return (
    <div className="gm-panel gm-final" data-testid="gm-final">
      <section className={"gm-final-hero" + (win ? " win" : "")}>
        <i className="gm-final-rays" aria-hidden="true" />
        <div className="gm-final-gems" aria-hidden="true">{(["red", "blue", "white", "green", "black"] as const).map((c) => <Gem key={c} c={c} size={30} />)}</div>
        <p className="gm-result">{win ? (v.winners.length > 1 ? "并列第一！" : "你赢了！") : `${v.winners.map((i) => v.players[i].name).join("、")} 赢了`}</p>
        <p className="gm-hint">共 {v.round} 轮 · 同分比发展卡张数，少的赢</p>
      </section>
      <section className="gm-sec">
        <h4>名次</h4>
        <ol className="gm-standings" data-testid="gm-standings">
          {ranking.map((i, k) => {
            const p = v.players[i];
            return (
              <li key={i} className={v.winners.includes(i) ? "win" : ""}>
                <span className="gm-rank">{k + 1}</span>
                <span className="gm-name">{nm(v, i)}</span>
                <small>{p.cards.length} 张牌{p.nobles.length ? ` · 贵族 ${p.nobles.length}` : ""}</small>
                <b>{p.points}</b>
              </li>
            );
          })}
        </ol>
      </section>
      <section className="gm-sec gm-final-cards">
        <h4>每人的牌</h4>
        {ranking.map((i) => (
          <div key={i} className="gm-final-row">
            <span className="gm-name">{nm(v, i)}</span>
            <span className="gm-final-cols">{COST_ORDER.map((c) => <i key={c} className={"gm-mini t-" + c}><s>{v.players[i].bonus[c]}</s></i>)}</span>
            {v.players[i].nobles.map((id) => <NobleTile key={id} id={id} size="s" />)}
            <span className="gm-final-fan">{COST_ORDER.flatMap((c) => v.players[i].cards.filter((id) => card(id).bonus === c)).map((id) => <i key={id}><DevCard id={id} size="s" /></i>)}</span>
          </div>
        ))}
      </section>
      <div className="gm-final-tools">{!party && <a className="gm-btn gm-ghost" href="/">回大厅</a>}</div>
      <div className="gm-dock gm-lobby-dock">
        {host
          ? <button className="gm-btn gm-primary" data-testid="gm-again" onClick={() => { feel("submit"); void net.lobby({ type: "START" }); }}>再来一局</button>
          : <button className="gm-btn gm-primary" disabled>等房主开下一局…</button>}
      </div>
    </div>
  );
}
