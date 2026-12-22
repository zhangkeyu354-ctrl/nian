import { SplendorInvite } from "../gm/Invite.tsx";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import {
  CF, COLORS, COLOR_NAME, HAND_LIMIT, LEVEL_NAME, RESERVE_LIMIT, ROYALS, TOKENS, WIN_COLOR, WIN_CROWNS, WIN_POINTS,
  card, cfCard, inLine, payFor, payment, shortBy, total,
  type Color, type DuelEvent, type DuelView, type EndPower, type Gem as GemT, type Gems, type Token, type ViewPlayer, type WinBy,
} from "../../../../packages/splendor-duel/src/index.ts";
import { SD_EMOTES, type SDClientCommand, type SDRoomSnapshot } from "../../../../packages/shared/src/sd-protocol.ts";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { RollingNumber, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { createSDRoom, savedName, useSDRoom } from "./sd-net.ts";
import { gmSound } from "../gm/sfx.ts";
import { bump, chipBox, dealIn, dropIn, fly, flyCard, gemRain, popText, snapshotTable, type TableShot } from "../gm/fx.ts";
import { GLINT, fanfare, scene, sceneLeft, sparkle, useTurnLight } from "../gm/stage.ts";
import { ActionButton, Feed, Gem, Modal } from "../gm/Splendor.tsx";
import "../fonts/zcool-xiaowei.css";
import "../gm/splendor.css";
import "./duel.css";

type Net = ReturnType<typeof useSDRoom>;
type Body = SDClientCommand extends infer C ? (C extends unknown ? Omit<C, "version"> : never) : never;

export function SplendorDuel(credentials: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search);
  const room = credentials.code ?? q.get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createSDRoom().then((r) => {
      if (r.ok) location.replace(`/?game=sd&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="gm-world sd-world gm-center">{err || "正在创建房间…"}{err && <a className="gm-btn" href="/">回大厅</a>}</div>;
  return <RoomView code={room} token={credentials.token} />;
}

function RoomView({ code, token }: { code: string; token?: string }) {
  useEffect(preloadArt, []);
  const net = useSDRoom(code, { token });
  useRoomErrorToast(net.error);
  const { snap } = net;
  if (net.error && !snap) return <div className="gm-world sd-world gm-center">{net.error}<a className="gm-btn" href="/">回大厅</a></div>;
  if (!snap) return <div className="gm-world sd-world gm-center">正在进入房间…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const finished = snap.view?.phase === "FINISHED";
  return <Room net={net} snap={snap} code={code} token={token} host={host} finished={finished} />;
}

const REVEAL_MS = 3500;
function Room({ net, snap, code, token, host, finished }: { net: Net; snap: SDRoomSnapshot; code: string; token?: string; host: boolean; finished: boolean }) {
  const [showFinal, setShowFinal] = useState(finished);
  useEffect(() => {
    if (!finished) { setShowFinal(false); return; }
    const id = setTimeout(() => setShowFinal(true), REVEAL_MS);
    return () => clearTimeout(id);
  }, [finished, snap.match]);
  return (
    <TokenRoomLifecycle socket={net.socket} game="sd" code={code} host={!token && host} buttonClass="gm-btn gm-host-btn" tokenKey={"sd-seat-" + code} actionTarget=".gm-top-tools, .gm-lobby-head, .gm-final-tools">
      <div className="gm-world sd-world" data-testid="sd-root">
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

/* ---------- 美术 ---------- */

const ART = "/assets/gm/";
const SD_ART = "/assets/sd/";
/** 有颜色的珠宝卡借用经典版的卡面；没颜色、百搭卡用对决专属卡面 */
const cardArt = (id: number) => {
  const c = card(id);
  if (c.bonus) return `${ART}card-l${c.level}-${c.bonus}-${(id % 2) + 1}.webp`;
  return `${SD_ART}card-l${c.level}-${c.wild ? "wild" : "plain"}.webp`;
};
let artLoaded = false;
function preloadArt() {
  if (artLoaded || typeof Image === "undefined") return;
  artLoaded = true;
  const names = [
    ...[1, 2, 3].flatMap((l) => COLORS.flatMap((c) => [1, 2].map((v) => `${ART}card-l${l}-${c}-${v}`))),
    ...COLORS.map((c) => `${ART}token-${c}`), `${ART}token-gold`, `${ART}back-l1`, `${ART}back-l2`, `${ART}back-l3`,
    ...[1, 2, 3].flatMap((l) => ["wild", "plain"].map((f) => `${SD_ART}card-l${l}-${f}`)),
    ...Array.from({ length: 12 }, (_, id) => `${SD_ART}royal-${id}`),
    ...["token-pearl", "token-glass", "scroll", "bag", "crown", "board", "cf-card", "cf-back"].map((n) => SD_ART + n),
  ];
  for (const n of names) { const im = new Image(); im.decoding = "async"; im.src = n + ".webp"; }
}
/** 筹码与飞行动画共用美术路径。 */
const tokenArt = (c: Token) => `${c === "pearl" || c === "glass" ? SD_ART : ART}token-${c}.webp`;
function Tok({ c, n, size = "md", dim }: { c: Token; n?: number; size?: "xs" | "sm" | "md" | "lg"; dim?: boolean }) {
  return (
    <span className={`gm-chip sd-tok ${size} t-${c}${dim ? " dim" : ""}`} style={{ backgroundImage: `url(${tokenArt(c)})` }}>
      {n !== undefined && <b>{n}</b>}
    </span>
  );
}
const COST_KEYS: (Color | "pearl")[] = ["white", "blue", "green", "red", "black", "pearl"];
const AB_ICON: Record<string, string> = {
  again: "↻", wild: "✦", steal: "✋", privilege: "📜", match: "＋",
  reserve: "扣", win9color: "9", win9crowns: "♛", takeKind: "全", takeCf: "赝", bag2: "袋", takeGold: "金", take3: "3",
};
const AB_TEXT: Record<string, string> = {
  again: "再来一回合", wild: "百搭：放到你已有的一种颜色下，算那种颜色", steal: "从对手那里拿 1 枚筹码（不能拿黄金）",
  privilege: "拿 1 张特权卷轴", match: "从棋盘上拿 1 枚这张牌颜色的宝石",
  reserve: "从桌上或牌堆顶扣 1 张牌（不拿黄金）", win9color: "你单一颜色 9 分就能赢", win9crowns: "你 9 个皇冠就能赢",
  takeKind: "选一种（不能选黄金），把棋盘上这一种全拿走", takeCf: "免费拿 1 张赝品商卡（桌上的或牌堆顶）",
  bag2: "从袋子里随机摸 2 枚（可能是黄金）", takeGold: "从棋盘拿 1 枚黄金（不扣牌）", take3: "从棋盘任选 3 枚（不能选黄金）",
};
/** 赝品商卡：短名 + 效果（官方规则书与 BGA 实现） */
export const CF_TEXT: { name: string; text: string }[] = [
  { name: "绿色换算", text: "买牌时最多 2 次：每付 1 枚玻璃，抵 2 个绿色费用。" },
  { name: "红色换算", text: "买牌时最多 2 次：每付 1 枚玻璃，抵 2 个红色费用。" },
  { name: "蓝色换算", text: "买牌时最多 2 次：每付 1 枚玻璃，抵 2 个蓝色费用。" },
  { name: "白色换算", text: "买牌时最多 2 次：每付 1 枚玻璃，抵 2 个白色费用。" },
  { name: "黑色换算", text: "买牌时最多 2 次：每付 1 枚玻璃，抵 2 个黑色费用。" },
  { name: "大换算", text: "买牌时 1 次：付 2 枚玻璃，任选一种颜色的费用抵 3 个。" },
  { name: "仿珍珠", text: "买牌时 1 次：付 1 枚玻璃，当 1 枚珍珠用。" },
  { name: "万能换算", text: "买牌时最多 2 次：每付 1 枚玻璃，任意颜色的费用抵 1 个。" },
  { name: "买通皇室", text: "回合结束时：付（1 + 你已有的皇室卡数）枚玻璃，拿 1 张皇室卡，桌上再补一张。每回合 1 次。" },
  { name: "加班", text: "回合结束时：付 1 枚玻璃 + 交回 1 张特权，马上再来一回合。" },
  { name: "顺手牵羊", text: "回合结束时：付 1 枚玻璃 + 交回 1 张特权，从对手那里拿 1 枚筹码（不能拿黄金）。每回合 1 次。" },
  { name: "玻璃不占位", text: "玻璃不算进 10 枚的上限。" },
  { name: "多拿一枚", text: "每回合第一次用特权时多拿 1 枚。" },
  { name: "双皇冠", text: "这张牌本身有 2 个皇冠。" },
  { name: "大保险柜", text: "最多能保留 5 张牌；扣牌时可以一次扣 2 张。" },
  { name: "多拿同色", text: "能力「拿同色」可以改成拿 2 枚同色，或者任意 1 枚。" },
  { name: "偷看牌堆", text: "回合结束时：付 2 枚玻璃，看一级牌堆顶 3 张，扣下其中 1 张，其余放到牌堆底。每回合 1 次。" },
];
const CF_COST_KEYS = ["white", "blue", "green", "red", "black", "pearl", "glass", "gold"] as const;
function CfCard({ id, size = "m", onClick, can, tag }: { id: number; size?: "m" | "l" | "s"; onClick?: () => void; can?: boolean; tag?: string }) {
  const c = cfCard(id);
  const inner = (
    <>
      <span className="sd-cf-name">{CF_TEXT[id].name}</span>
      {c.crowns > 0 && <Crown n={c.crowns} />}
      <span className="sd-cf-cost">{CF_COST_KEYS.filter((k) => c.cost[k]).map((k) => <i key={k} className={"t-" + k}>{c.cost[k]}</i>)}</span>
      {size === "l" && <span className="sd-cf-text">{CF_TEXT[id].text}</span>}
      {tag && <em className="gm-card-tag">{tag}</em>}
    </>
  );
  const cls = `sd-cf ${size}${can ? " can" : ""}${onClick ? " tap" : ""}`;
  const label = `赝品商卡「${CF_TEXT[id].name}」：${CF_TEXT[id].text}`;
  return onClick
    ? <button type="button" className={cls} data-cf={id} aria-label={label} onClick={onClick}>{inner}</button>
    : <span className={cls} data-cf={id} title={label}>{inner}</span>;
}
function Crown({ n }: { n: number }) {
  return <span className="sd-crown" aria-label={`${n} 个皇冠`}>{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>;
}
function DuelCard({ id, size = "m", onClick, can, tag, glow }: { id: number; size?: "s" | "m" | "l"; onClick?: () => void; can?: boolean; tag?: string; glow?: boolean }) {
  const c = card(id);
  const cost = COST_KEYS.filter((k) => c.cost[k]);
  const label = `${LEVEL_NAME[c.level]}${c.bonus ? COLOR_NAME[c.bonus] : c.wild ? "百搭" : "无色"}卡${c.points ? ` ${c.points} 分` : ""}${c.crowns ? ` ${c.crowns} 皇冠` : ""}，费用 ${cost.map((k) => COLOR_NAME[k] + c.cost[k]).join("、")}${c.ab.length ? "，能力：" + c.ab.map((a) => AB_TEXT[a]).join("；") : ""}`;
  const inner = (
    <>
      <span className="gm-card-art" aria-hidden="true" style={{ backgroundImage: `url(${cardArt(id)})` }} />
      <span className="gm-card-top">
        <b className="gm-pts">{c.points || ""}</b>
        {c.bonus ? <span className="sd-bonus">{Array.from({ length: c.n }, (_, i) => <Gem key={i} c={c.bonus!} size={size === "l" ? 30 : size === "m" ? 18 : 13} />)}</span>
          : c.wild ? <span className="sd-wild" aria-hidden="true" /> : null}
      </span>
      {c.crowns > 0 && <Crown n={c.crowns} />}
      {c.ab.filter((a) => a !== "wild").length > 0 && <span className="sd-ab">{c.ab.filter((a) => a !== "wild").map((a) => <i key={a}>{AB_ICON[a]}</i>)}</span>}
      <span className="gm-cost">{cost.map((k) => <i key={k} className={"t-" + k}>{c.cost[k]}</i>)}</span>
      {tag && <em className="gm-card-tag">{tag}</em>}
    </>
  );
  const cls = `gm-card sd-card ${size} b-${c.bonus ?? (c.wild ? "wild" : "none")} l${c.level}${can ? " can" : ""}${glow ? " sd-pickable" : ""}${onClick ? " tap" : ""}`;
  return onClick
    ? <button type="button" className={cls} data-card={id} aria-label={label} onClick={onClick}>{inner}</button>
    : <span className={cls} data-card={id} title={label}>{inner}</span>;
}
function CardBack({ level, size = "m", count, onClick, deck, glow }: { level: 1 | 2 | 3; size?: "s" | "m"; count?: number; onClick?: () => void; deck?: boolean; glow?: boolean }) {
  const inner = <><span className="gm-back-art" style={{ backgroundImage: `url(${ART}back-l${level}.webp)` }} />{count !== undefined && <b>{count}</b>}</>;
  const cls = `gm-card back ${size} l${level}${glow ? " sd-pickable" : ""}${onClick ? " tap" : ""}`;
  return onClick
    ? <button type="button" className={cls} data-deck={deck ? level : undefined} aria-label={`${LEVEL_NAME[level]}牌堆，剩 ${count} 张`} onClick={onClick}>{inner}</button>
    : <span className={cls} data-deck={deck ? level : undefined}>{inner}</span>;
}
function Royal({ id, size = "m", onClick }: { id: number; size?: "s" | "m" | "l"; onClick?: () => void }) {
  const r = ROYALS[id];
  const inner = (
    <>
      <span className="sd-royal-art" style={{ backgroundImage: `url(${SD_ART}royal-${id}.webp)` }} />
      <b className="gm-pts">{r.points}</b>
      {r.ab.length > 0 && <span className="sd-ab">{r.ab.map((a) => <i key={a}>{AB_ICON[a]}</i>)}</span>}
    </>
  );
  const label = `皇室卡 ${r.points} 分${r.ab.length ? "，" + r.ab.map((a) => AB_TEXT[a]).join("") : ""}`;
  return onClick
    ? <button type="button" className={`sd-royal ${size} tap`} data-noble={id} aria-label={label} onClick={onClick}>{inner}</button>
    : <span className={`sd-royal ${size}`} data-noble={id} title={label}>{inner}</span>;
}
function Scroll({ n, size = 18 }: { n?: number; size?: number }) {
  return <span className="sd-scroll" style={{ width: size, height: size }} aria-label={n !== undefined ? `特权 ${n} 张` : "特权"}>{n !== undefined && <b>{n}</b>}</span>;
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={"gm-logo" + (small ? " small" : "")}>
      <div className="gm-logo-gems" aria-hidden="true">{(["red", "blue", "white", "green", "black"] as const).map((c) => <Gem key={c} c={c} size={small ? 22 : 34} />)}</div>
      <h1>璀璨宝石·对决 <small>Splendor Duel</small></h1>
      {!small && <p>两个人的宝石对决：拿一条直线的宝石，抢特权，冲 20 分、10 皇冠或一种颜色 10 分</p>}
    </div>
  );
}

/* ---------- 进房与房间 ---------- */

function Join({ net, snap }: { net: Net; snap: SDRoomSnapshot }) {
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
          <input data-testid="sd-name" value={name} placeholder="比如：小张" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="gm-btn gm-primary" data-testid="sd-claim" disabled={!name.trim() || busy}
          onClick={async () => { setBusy(true); feel("submit"); setMsg((await net.claim([...name.trim()].slice(0, 12).join(""))) ?? ""); setBusy(false); }}>
          {busy ? "加入中…" : name.trim() ? "加入房间" : "先填昵称"}
        </button>
        <button className="gm-btn gm-ghost" onClick={() => setRules(true)}>看看怎么玩</button>
        {snap.stage === "game" && snap.view?.phase !== "FINISHED" && <p className="gm-note">这一场已经开始，等这场结束就能加入。</p>}
        {(net.error || msg) && <p className="gm-error">{net.error || msg}</p>}
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function Lobby({ net, snap, party }: { net: Net; snap: SDRoomSnapshot; party: boolean }) {
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const host = !!me?.host;
  const n = snap.players.length;
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const need = n < 2 ? "还差 1 人才能开始（可以加人机）" : "";
  const act = async (a: Parameters<Net["lobby"]>[0]) => { feel("tap"); setMsg((await net.lobby(a)) ?? ""); };
  const humans = snap.players.filter((p) => !p.bot);
  return (
    <div className="gm-panel gm-lobby" data-testid="sd-lobby">
      <div className="gm-lobby-head"><Logo small /></div>
      {!party && <SplendorInvite code={snap.code} game="sd" />}
      <section className="gm-sec">
        <h4>玩家 <small>{n} / 2 人</small></h4>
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
        {host && <button className="gm-btn gm-dashed" data-testid="sd-add-bot" disabled={n >= 2} onClick={() => act({ type: "ADD_BOT" })}>{n >= 2 ? "对决只能 2 人" : "＋ 加一个人机"}</button>}
        {host && humans.length > 1 && <HostKickList players={humans.map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />}
      </section>
      <section className="gm-sec gm-mode">
        <h4>玩法</h4>
        <label className={"gm-switch" + (snap.rules.counterfeiters ? " on" : "")}>
          <input type="checkbox" data-testid="sd-cf-toggle" checked={snap.rules.counterfeiters} disabled={!host}
            onChange={(e) => void act({ type: "SET_RULES", rules: { counterfeiters: e.target.checked } })} />
          <span className="gm-switch-knob" aria-hidden="true" />
          <span><b>赝品商扩展</b><small>官方扩展：袋子里多 4 枚玻璃，桌上 3 张赝品商卡可以买（换算费用、回合结束的小能力），皇室卡 12 张里随机 4 张。{host ? "" : "（房主来选）"}</small></span>
        </label>
      </section>
      <section className="gm-sec gm-howto">
        <h4>三句话学会</h4>
        <ol>
          <li>轮到你做一件事：从棋盘拿 1~3 枚<b>相邻、成一条直线</b>的宝石；或拿 1 枚黄金扣一张牌；或买一张牌。</li>
          <li>特权卷轴可以在行动前换任意位置的 1 枚宝石；补充棋盘、拿 3 枚同色或 2 枚珍珠都会送对手特权。</li>
          <li>先做到 {WIN_POINTS} 分、{WIN_CROWNS} 个皇冠，或一种颜色的牌 {WIN_COLOR} 分，就赢了。</li>
        </ol>
        <button className="gm-btn gm-ghost" onClick={() => setRules(true)}>完整规则</button>
      </section>
      {!party && <a className="gm-btn gm-ghost" href="/">回大厅</a>}
      {msg && <p className="gm-error">{msg}</p>}
      <div className="gm-dock gm-lobby-dock">
        {host
          ? <button className="gm-btn gm-primary" data-testid="sd-start" disabled={!!need} onClick={() => { feel("submit"); void act({ type: "START" }); }}>{need || "开始对决"}</button>
          : <button className="gm-btn gm-primary" disabled>{need || "等房主开始…"}</button>}
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="gm-modal" role="dialog" aria-label="对决规则" onClick={onClose}>
      <div className="gm-modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>璀璨宝石·对决 规则</h3>
        <p className="gm-hint">按官方规则书，2 人。</p>
        <ul>
          <li><b>配件</b>：67 张珠宝卡（一级 30、二级 24、三级 13），桌上翻开 5/4/3 张；4 张皇室卡；25 枚筹码（五色各 4、珍珠 2、黄金 3）放在 5×5 棋盘上；3 张特权卷轴，后手开局拿 1 张。</li>
          <li><b>可选行动（必选行动之前）</b>：
            ① <b>用特权</b>：每张换棋盘上任意位置 1 枚宝石或珍珠（不能换黄金）；
            ② <b>补充棋盘</b>：把袋子里的筹码按从中心向外的螺旋顺序填进空格，<b>对手拿 1 张特权</b>。补充之后这回合不能再用特权。</li>
          <li><b>必选行动，三选一</b>：
            ① 拿 1~3 枚<b>相邻、在一条直线上</b>（横、竖、斜）的宝石或珍珠，中间不能有空格，不能拿黄金；
            ② 拿 1 枚黄金，扣下桌上一张牌或某一级牌堆顶的暗牌（最多保留 {RESERVE_LIMIT} 张）；
            ③ 买一张桌上或自己保留的牌。</li>
          <li><b>送特权</b>：一次拿到 3 枚同色，或者拿到 2 枚珍珠，对手拿 1 张特权。桌上的特权没了就从对方手里拿。</li>
          <li><b>必须补充</b>：拿不了也买不了时，必须先补充棋盘再行动。</li>
          <li><b>买牌</b>：每张带颜色的牌永久抵 1 枚同色（有的牌抵 2 枚）；珍珠不能被抵；黄金可以当任何筹码用（本网站自动先用对应的宝石，不够再用黄金）。</li>
          <li><b>卡牌能力</b>：↻ 再来一回合；✦ 百搭（放到你已有的一种颜色下，算那种颜色；没有带颜色的牌时不能买）；＋ 从棋盘拿 1 枚这张牌颜色的宝石；📜 拿 1 张特权；✋ 从对手那里拿 1 枚宝石或珍珠（不能拿黄金）。</li>
          <li><b>皇室卡</b>：皇冠累计到 3 个和 6 个时，各选一张皇室卡（加分，有的带能力）。</li>
          <li><b>回合结束</b>：筹码最多 {HAND_LIMIT} 枚，多了自己选退回袋子；桌上空位补牌。</li>
          <li><b>胜利</b>：回合结束时达成任意一个就赢：总分 {WIN_POINTS} 分；{WIN_CROWNS} 个皇冠；某一种颜色的牌合计 {WIN_COLOR} 分。</li>
          <li><b>赝品商扩展</b>（房主开启时）：袋子里多 4 枚<b>玻璃</b>（和宝石一样从棋盘拿，一次拿 3 枚玻璃也送对手特权）。桌上翻开 3 张赝品商卡，买它也算你的必选行动，费用用宝石、珍珠、玻璃（黄金可以当玻璃用）。赝品商卡有的能在买牌时用玻璃抵费用，有的在回合结束时花玻璃做事（拿皇室卡、再来一回合、拿对手筹码、偷看牌堆），也有被动效果。皇室卡从 12 张里随机发 4 张，新皇室卡的能力有：扣牌、9 分/9 皇冠就赢、拿一种筹码全部、免费拿赝品商卡、从袋子摸 2 枚、拿 1 枚黄金、任拿 3 枚。</li>
          <li>每回合 90 秒、其他选择 30 秒，超时由人机替你走这一步；断线 25 秒后人机代打。</li>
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
const nm = (v: DuelView, i: number) => (i === v.me ? "你" : v.players[i].name);
const tokText = (g: Partial<Gems> | Token[]) => {
  const m: Partial<Gems> = Array.isArray(g) ? g.reduce((o, k) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {} as Partial<Gems>) : g;
  return TOKENS.filter((k) => (m[k] ?? 0) > 0).map((k) => (m[k]! > 1 ? `${m[k]}枚` : "") + COLOR_NAME[k]).join("、");
};
const cardName = (id: number) => { const c = card(id); return `${LEVEL_NAME[c.level]}${c.bonus ? COLOR_NAME[c.bonus] : c.wild ? "百搭" : ""}卡`; };
const WIN_TEXT: Record<WinBy, string> = { points: `总分 ${WIN_POINTS}`, crowns: `${WIN_CROWNS} 个皇冠`, color: `单一颜色 ${WIN_COLOR} 分` };
function describe(e: DuelEvent, v: DuelView): string {
  const w = (i: number) => nm(v, i);
  switch (e.t) {
    case "privilege": return `${w(e.by)}用 ${e.spent} 张特权拿了${tokText(e.gems)}`;
    case "refill": return `${w(e.by)}补充了棋盘（${e.cells.length} 枚）`;
    case "scroll": return `${w(e.to)}拿到 1 张特权${e.from === "opponent" ? "（从对手那里）" : ""}${e.why === "three" ? "：对手拿了 3 枚同色" : e.why === "pearls" ? "：对手拿了 2 枚珍珠" : e.why === "refill" ? "：对手补充了棋盘" : ""}`;
    case "take": return e.power ? `${w(e.by)}用皇室卡拿了${tokText(e.gems)}` : e.gems[0] === "gold" ? `${w(e.by)}拿了 1 枚黄金，要扣一张牌` : `${w(e.by)}拿了${tokText(e.gems)}`;
    case "reserve": return e.fromDeck ? `${w(e.by)}从${LEVEL_NAME[e.level]}牌堆盲扣一张` : `${w(e.by)}扣下${e.id !== null ? cardName(e.id) : "一张牌"}`;
    case "buy": { const c = card(e.id); return `${w(e.by)}买下${e.fromReserve ? "保留的" : ""}${cardName(e.id)}${c.points ? `，+${c.points} 分` : ""}${c.crowns ? `，${c.crowns} 皇冠` : ""}`; }
    case "joker": return `${w(e.by)}把百搭卡放到${COLOR_NAME[e.col]}色`;
    case "match": return `${w(e.by)}用能力拿了${tokText(e.gems)}`;
    case "steal": return `${w(e.by)}从对手那里拿走 1 枚${COLOR_NAME[e.gem]}`;
    case "royal": return `${w(e.by)}得到皇室卡，+${ROYALS[e.id].points} 分`;
    case "again": return `${w(e.by)}再来一回合`;
    case "skip": return { match: "棋盘上没有这种颜色，能力跳过", steal: "对手没有可拿的筹码，能力跳过", take: "棋盘上没有可拿的，能力跳过", reserve: "保留区满了，能力跳过", cf: "赝品商卡没了，能力跳过" }[e.what];
    case "buycf": return e.free ? `${w(e.by)}拿到赝品商卡「${CF_TEXT[e.id].name}」` : `${w(e.by)}买下赝品商卡「${CF_TEXT[e.id].name}」`;
    case "bag": return `${w(e.by)}从袋子里摸到${tokText(e.tokens)}`;
    case "power": return `${w(e.by)}用了「${CF_TEXT[e.power].name}」（付${tokText(e.paid)}）`;
    case "peek": return `${w(e.by)}偷看了${LEVEL_NAME[e.level]}牌堆顶 3 张`;
    case "discard": return `${w(e.by)}退回${tokText(e.gems)}`;
    case "pass": return `${w(e.by)}没有能做的行动，跳过`;
    case "end": return `${w(e.winner)}达成${e.by.map((b) => WIN_TEXT[b]).join("、")}，获胜！`;
  }
}

type Sheet = { kind: "card"; id: number; where: "board" | "reserve"; level: 1 | 2 | 3; slot: number } | { kind: "deck"; level: 1 | 2 | 3 } | { kind: "player"; seat: number } | { kind: "cf"; id: number; mine?: boolean } | null;

function Game({ net, snap, party }: { net: Net; snap: SDRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const me = v.me;
  const other = 1 - me;
  const mine = v.players[me];
  const myTurn = v.turn === me;
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<number[]>([]);
  /** 能一次扣 2 张时：先记下第一张 */
  const [reserveFirst, setReserveFirst] = useState<{ level: 1 | 2 | 3; slot: number | "deck" } | null>(null);
  const [priv, setPriv] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [rules, setRules] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [emotes, setEmotes] = useState(false);
  const [sound, setSound] = useState(soundOn());
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(null);
  /** 「拿黄金扣下这张」：先拿黄金，服务器进入扣牌阶段后自动扣这张 */
  const pendingReserve = useRef<{ level: 1 | 2 | 3; slot: number | "deck" } | null>(null);
  const seen = useRef(v.log.at(-1)?.seq ?? 0);
  const dock = useRef<HTMLDivElement>(null);
  const now = useNow(net.now, !!snap.deadline);
  const left = snap.deadline ? Math.max(0, Math.ceil((snap.deadline - now) / 1000)) : null;

  useTurnAlert(myTurn && v.phase === "TURN", { sound: false, bannerRef: dock });
  useEffect(() => { if (myTurn && v.phase === "TURN") { gmSound("turn"); feel("turn", { sound: false }); } }, [v.turn, v.round]);
  useEffect(() => { setSel([]); setPriv(false); setSheet((s) => (s?.kind === "player" ? s : null)); }, [v.turn, v.phase, snap.version]);
  useEffect(() => { if (v.phase !== "RESERVE") setReserveFirst(null); }, [v.phase]);

  const send = async (b: Body) => {
    if (busy) return "busy";
    setBusy(true);
    const err = await net.send({ ...b, version: snap.version } as SDClientCommand);
    setBusy(false);
    if (err) { toast(err, "warn"); gmSound("deny"); feel("lose", { sound: false }); pendingReserve.current = null; }
    return err;
  };
  // 拿完黄金进入扣牌阶段：自动扣下之前选好的那张
  useEffect(() => {
    if (!(myTurn && v.phase === "RESERVE" && pendingReserve.current)) return;
    const r = pendingReserve.current;
    pendingReserve.current = null;
    if (v.reservePicks > 1) { setReserveFirst(r); toast("这次可以扣 2 张：再点一张，或者只扣这一张", "info", 2600); return; }
    void send({ type: "RESERVE", level: r.level, slot: r.slot });
  }, [v.phase, snap.version]);

  // 新事件：提示与横幅
  useEffect(() => {
    const fresh = v.log.filter((e) => e.seq > seen.current);
    seen.current = v.log.at(-1)?.seq ?? seen.current;
    for (const e of fresh) {
      if (e.t === "again" && e.by === me) setBanner({ text: "再来一回合！", key: e.seq });
      else if (e.t === "scroll" && e.to === me) toast(describe(e, v), "success", 2200);
      if ("by" in e && e.by !== me && e.t !== "royal") toast(describe(e, v), "info", 2000);
      if (e.t === "scroll" && e.to !== me) toast(describe(e, v), "info", 2000);
    }
  }, [v.log.at(-1)?.seq]);

  /* ---- 动画 ---- */
  const root = useRef<HTMLDivElement>(null);
  type Snap = { table: TableShot; cells: Map<number, { rect: DOMRect; html: string }>; cfs: Map<string, { rect: DOMRect; html: string }>; bag?: DOMRect };
  const shot = useRef<Snap | null>(null);
  const animSeen = useRef(v.log.at(-1)?.seq ?? 0);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || v.log.length) return;
    const decks = new Map([1, 2, 3].map((lv) => [lv, el.querySelector(`[data-deck="${lv}"]`)?.getBoundingClientRect()]));
    const cards = Array.from(el.querySelectorAll<HTMLElement>(".sd-pyr [data-card]"));
    cards.reverse().forEach((node, k) => dealIn(node, decks.get(card(Number(node.dataset.card)).level), 200 + k * 70));
    Array.from(el.querySelectorAll<HTMLElement>(".sd-royals .sd-royal")).forEach((n, k) => dropIn(n, 1100 + k * 90));
    const cellsEls = Array.from(el.querySelectorAll<HTMLElement>(".sd-board [data-cell] .sd-tok"));
    cellsEls.forEach((n, k) => dropIn(n, 1300 + k * 28, 16));
    const ids: number[] = [];
    for (let k = 0; k < 12; k++) ids.push(window.setTimeout(() => gmSound("deal"), 220 + k * 70));
    ids.push(window.setTimeout(() => gmSound("gems", 3), 1350));
    ids.push(window.setTimeout(() => setBanner({ text: v.turn === me ? "你先手！" : `${v.players[v.turn].name} 先手，你拿到 1 张特权`, key: -1 }), 2050));
    return () => ids.forEach(clearTimeout);
  }, []);
  useEffect(() => {
    if (v.phase !== "FINISHED") return;
    const win = v.winner === me;
    setBanner({ text: win ? "你赢了！" : `${v.players[v.winner!].name} 赢了`, key: -2 });
    const htmls = Array.from(root.current?.querySelectorAll<HTMLElement>(".sd-board .sd-tok") ?? []).slice(0, 7).map((n) => n.outerHTML);
    const id = window.setTimeout(() => { gemRain(htmls.length ? htmls : [""]); if (win) fanfare(); }, 500);
    gmSound(win ? "win" : "lose");
    return () => clearTimeout(id);
  }, [v.phase]);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const prev = shot.current;
    const fresh = v.log.filter((e) => e.seq > animSeen.current);
    animSeen.current = v.log.at(-1)?.seq ?? animSeen.current;
    if (prev && fresh.length) animate(el, prev, fresh);
    const cells = new Map<number, { rect: DOMRect; html: string }>();
    for (const c of Array.from(el.querySelectorAll<HTMLElement>(".sd-board [data-cell]"))) {
      const t = c.querySelector<HTMLElement>(".sd-tok");
      if (t) cells.set(Number(c.dataset.cell), { rect: t.getBoundingClientRect(), html: t.outerHTML });
    }
    const cfs = new Map<string, { rect: DOMRect; html: string }>();
    for (const c of Array.from(el.querySelectorAll<HTMLElement>(".sd-cfrow [data-cf]"))) cfs.set(c.dataset.cf!, { rect: c.getBoundingClientRect(), html: c.outerHTML });
    shot.current = { table: snapshotTable(el), cells, cfs, bag: el.querySelector("[data-bag]")?.getBoundingClientRect() };
  });
  function animate(el: HTMLElement, prev: Snap, fresh: DuelEvent[]) {
    const q = (sel: string) => el.querySelector<HTMLElement>(sel);
    const rectOf = (sel: string) => q(sel)?.getBoundingClientRect();
    const seatRect = (i: number) => rectOf(`[data-seat="${i}"]`);
    const gemSlot = (i: number, g: Token) => q(i === me ? `[data-mygem="${g}"]` : `[data-seat="${i}"] [data-og="${g}"]`);
    const gemRect = (i: number, g: Token) => { const r = gemSlot(i, g)?.getBoundingClientRect() ?? seatRect(i); return r && chipBox(r); };
    const bagRect = () => rectOf("[data-bag]") ?? prev.bag;
    const tokHtml = (g: Token) => `<span class="gm-chip sd-tok md t-${g}" style="background-image:url(${tokenArt(g)})"></span>`;
    /** 筹码落袋：格子弹一下，溅出同色碎光 */
    const land = (i: number, g: Token, at: DOMRect) => { bump(gemSlot(i, g)); sparkle(at, GLINT[g], i === me ? 0.5 : 0.3); };
    let delay = sceneLeft();
    for (const e of fresh) {
      if (e.t === "take" || e.t === "privilege") {
        e.cells.forEach((cell, k) => {
          const src = prev.cells.get(cell);
          const g = e.gems[k];
          const to = gemRect(e.by, g);
          if (src && to) fly(src.html, src.rect, to, { trail: true, delay: delay + k * 90, ms: 520, scaleTo: 0.6, onLand: () => land(e.by, g, to) });
        });
        gmSound(e.cells.length > 1 ? "gems" : e.gems[0] === "gold" ? "gold" : "gem", e.cells.length);
        if (e.by === me) feel("select", { sound: false });
        delay += 260 + e.cells.length * 90;
      } else if (e.t === "match") {
        e.cells.forEach((cell, k) => {
          const src = prev.cells.get(cell);
          const g = e.gems[k];
          const to = gemRect(e.by, g);
          if (src && to) fly(src.html, src.rect, to, { trail: true, delay: delay + k * 90, ms: 560, scaleTo: 0.6, arc: 60, onLand: () => land(e.by, g, to) });
        });
        setTimeout(() => gmSound("gem"), delay);
        delay += 420;
      } else if (e.t === "bag") {
        const bag = bagRect();
        e.tokens.forEach((g, k) => { const to = gemRect(e.by, g); if (bag && to) fly(tokHtml(g), bag, to, { trail: true, delay: delay + k * 120, ms: 600, scaleTo: 0.8, arc: 70, onLand: () => land(e.by, g, to) }); });
        setTimeout(() => gmSound("gems", 2), delay);
        delay += 450;
      } else if (e.t === "power") {
        const bag = bagRect();
        const list = TOKENS.flatMap((x) => Array.from({ length: e.paid[x] ?? 0 }, () => x));
        list.forEach((x, k) => { const a2 = gemRect(e.by, x); if (a2 && bag) fly(tokHtml(x), a2, bag, { delay: delay + k * 70, ms: 460, scaleTo: 0.6 }); });
        setTimeout(() => gmSound("pick"), delay);
        delay += 300;
      } else if (e.t === "buycf") {
        const src = prev.cfs.get(String(e.id));
        const node = el.querySelector<HTMLElement>(`[data-cf="${e.id}"]`);
        const from = src?.rect ?? rectOf("[data-cfdeck]");
        const to = rectOf(e.by === me ? "[data-mycf]" : `[data-seat="${e.by}"]`);
        if (from && to) fly(src?.html ?? node?.outerHTML ?? "", from, to, { delay, ms: 640, scaleTo: 0.5, spin: 4 });
        const bag = bagRect();
        const paid = TOKENS.flatMap((x) => Array.from({ length: e.paid[x] ?? 0 }, () => x));
        paid.forEach((x, k) => { const a2 = gemRect(e.by, x); if (a2 && bag) fly(tokHtml(x), a2, bag, { delay: delay + 120 + k * 55, ms: 480, scaleTo: 0.6 }); });
        setTimeout(() => gmSound("buy"), delay + 500);
        delay += 520;
      } else if (e.t === "steal") {
        const from = gemRect(1 - e.by, e.gem);
        const to = gemRect(e.by, e.gem);
        if (from && to) fly(tokHtml(e.gem), from, to, { trail: true, delay, ms: 640, scaleTo: 1, arc: 90, onLand: () => land(e.by, e.gem, to) });
        setTimeout(() => gmSound("unpick"), delay);
        delay += 480;
      } else if (e.t === "refill") {
        const bag = bagRect();
        e.cells.forEach((cell, k) => {
          const node = q(`.sd-board [data-cell="${cell}"] .sd-tok`);
          const to = node?.getBoundingClientRect();
          if (bag && to && node) {
            node.style.opacity = "0";
            fly(node.outerHTML.replace('style="opacity: 0;"', ""), bag, to, { delay: delay + k * 45, ms: 420, scaleTo: 1, arc: 30, onLand: () => { node.style.opacity = ""; } });
          }
        });
        for (let k = 0; k < Math.min(6, e.cells.length); k++) setTimeout(() => gmSound("gem"), delay + k * 90);
        delay += 300 + e.cells.length * 45;
      } else if (e.t === "scroll") {
        const from = e.from === "opponent" ? rectOf(`[data-seat="${1 - e.to}"] [data-scrolls]`) : rectOf("[data-supply]");
        const to = rectOf(e.to === me ? "[data-myscrolls]" : `[data-seat="${e.to}"] [data-scrolls]`);
        if (from && to) fly(`<span class="sd-scroll" style="width:22px;height:22px"></span>`, from, to, { trail: true, delay, ms: 620, scaleTo: 1, arc: 70, spin: 12, onLand: () => sparkle(to, "#f3d692", 0.7) });
        setTimeout(() => gmSound("pick"), delay);
        delay += 380;
      } else if (e.t === "reserve") {
        const src = e.id !== null && !e.fromDeck ? prev.table.cards.get(String(e.id)) : undefined;
        const from = src?.rect ?? prev.table.decks.get(String(e.level));
        const to = rectOf(e.by === me ? "[data-myres]" : `[data-seat="${e.by}"]`);
        if (from && to) fly(src?.html ?? `<span class="gm-card back m l${e.level}"><span class="gm-back-art" style="background-image:url(${ART}back-l${e.level}.webp)"></span></span>`, from, to, { delay, ms: 620, scaleTo: 0.4, arc: 50 });
        setTimeout(() => gmSound("card"), delay);
        delay += 460;
      } else if (e.t === "buy") {
        const src = prev.table.cards.get(String(e.id));
        const c = card(e.id);
        const to = (c.bonus && e.by === me ? rectOf(`[data-mycol="${c.bonus}"]`) : undefined) ?? seatRect(e.by);
        let span = 0;
        if (src && to) span = flyCard(src.html, src.rect, to, { delay, hero: e.by === me, onLand: () => sparkle(to, [c.bonus ? GLINT[c.bonus] : GLINT.gold, "#fff3c4"], e.by === me ? 1.3 : 0.8) });
        const paid = TOKENS.flatMap((t) => Array.from({ length: e.paid[t] ?? 0 }, () => t));
        const bag = bagRect();
        paid.forEach((t, k) => { const a = gemRect(e.by, t); if (a && bag) fly(tokHtml(t), a, bag, { delay: delay + 120 + k * 55, ms: 480, scaleTo: 0.6 }); });
        setTimeout(() => { gmSound("buy"); if (e.by === me) feel("stamp", { sound: false }); bump(c.bonus && e.by === me ? q(`[data-mycol="${c.bonus}"]`) : q(`[data-seat="${e.by}"]`)); }, delay + Math.max(200, span - 60));
        if (to && c.points) popText("+" + c.points, to, "pts", delay + Math.max(200, span - 40));
        if (to && c.crowns) popText("♛".repeat(c.crowns), to, "noble", delay + Math.max(360, span + 140));
        delay += Math.max(300, span - 180);
      } else if (e.t === "discard") {
        const bag = bagRect();
        const list = TOKENS.flatMap((t) => Array.from({ length: e.gems[t] ?? 0 }, () => t));
        list.forEach((t, k) => { const a = gemRect(e.by, t); if (a && bag) fly(tokHtml(t), a, bag, { delay: delay + k * 70, ms: 460, scaleTo: 0.6 }); });
        gmSound("gem", list.length);
        delay += 200 + list.length * 70;
      } else if (e.t === "royal") {
        const node = prev.table.nobles.get(String(e.id));
        const from = node?.rect;
        const to = seatRect(e.by);
        const pts = ROYALS[e.id].points;
        const end = from && to && node ? scene({
          html: node.html, from, to, delay: delay + 150,
          title: e.by === me ? "皇室卡归你" : `${v.players[e.by].name}得到皇室卡`, note: `+${pts} 分`,
          onShow: () => gmSound("noble"), onLand: () => popText("+" + pts, to, "noble"),
        }) : 0;
        if (!end) gmSound("noble");
        delay = Math.max(delay + 300, end - 250);
      } else if (e.t === "joker") {
        const to = e.by === me ? rectOf(`[data-mycol="${e.col}"]`) : seatRect(e.by);
        if (to) popText("✦" + COLOR_NAME[e.col], to, "pts", delay);
        setTimeout(() => { gmSound("pick"); bump(e.by === me ? q(`[data-mycol="${e.col}"]`) : q(`[data-seat="${e.by}"]`)); }, delay);
        delay += 300;
      }
    }
    // 补上桌的新牌：从对应牌堆翻进来
    let dealt = 0;
    for (const node of Array.from(el.querySelectorAll<HTMLElement>(".sd-pyr [data-card]"))) {
      const id = node.dataset.card!;
      if (prev.table.cards.has(id)) continue;
      dealIn(node, el.querySelector(`[data-deck="${card(Number(id)).level}"]`)?.getBoundingClientRect(), delay + 150 + dealt * 120);
      setTimeout(() => gmSound("deal"), delay + 180 + dealt * 120);
      dealt++;
    }
  }
  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), banner.key === -2 ? 3400 : 1800);
    return () => clearTimeout(id);
  }, [banner?.key]);

  useTurnLight(root, v.turn, v.phase !== "FINISHED");

  /* ---- 规则辅助（只用于提示，服务器还会再查一遍） ---- */
  const canAct = myTurn && v.phase === "TURN" && !busy;
  const pay = (id: number) => {
    const c = card(id);
    const noColor = c.wild && !mine.cards.some((o) => o.col);
    const p = noColor ? null : payment(mine, id);
    return { pay: p ?? {}, short: p ? 0 : Math.max(1, shortBy(mine, c.cost)), noColor };
  };
  const cfAffordable = (id: number) => !!payFor(mine, cfCard(id).cost);
  const affordable = (id: number) => { const p = pay(id); return p.short === 0 && !p.noColor; };
  const goldCells = v.board.map((t, i) => (t === "gold" ? i : -1)).filter((i) => i >= 0);
  const canReserveNow = canAct && mine.reserved.length < mine.reserveLimit && goldCells.length > 0 && !v.mustRefill;
  const reservePhase = myTurn && v.phase === "RESERVE";
  const matchColor = myTurn && v.phase === "MATCH" && v.pending !== null ? card(v.pending).bonus : null;
  const matchPlus = !!matchColor && mine.cf.includes(CF.MATCH);
  const boardMode = myTurn && v.phase === "TAKE_BOARD" ? v.takeMode : null;
  /** 能力拿筹码（同色、皇室卡）：在棋盘上选，再确认 */
  const picking = !busy && (matchPlus || boardMode === "three" || boardMode === "kind");
  const privOk = canAct && !v.refilled && mine.privileges > 0 && v.board.some((t) => t && t !== "gold");
  const selTokens = sel.map((i) => v.board[i]!).filter(Boolean);
  const selGold = sel.length === 1 && v.board[sel[0]] === "gold";
  const pickOk = matchPlus ? (sel.length === 1 && !selGold) || (sel.length === 2 && selTokens.every((x) => x === matchColor))
    : boardMode === "three" ? sel.length >= 1 && sel.length <= 3 && !selTokens.includes("gold")
    : boardMode === "kind" ? sel.length > 0 : false;
  const selOk = priv ? sel.length > 0 && sel.length <= v.privilegeMax : selGold || (sel.length > 0 && sel.length <= 3 && inLine(sel));
  const giveAway = !priv && !selGold && (selTokens.filter((t) => t === "pearl").length >= 2 || [...COLORS, "glass"].some((c) => selTokens.filter((t) => t === c).length >= 3));
  const afterTake = mine.handCount + sel.length - (mine.cf.includes(CF.GLASS_FREE) ? selTokens.filter((x) => x === "glass").length : 0);
  const cellHint = (t: Token | null) => !!t && t !== "gold" && (
    (matchColor && (t === matchColor || matchPlus)) || boardMode === "three" || boardMode === "kind"
  ) || (boardMode === "gold" && t === "gold");

  const tapCell = (i: number) => {
    const t = v.board[i];
    if (!t) return;
    if (matchColor && !matchPlus) {
      if (t !== matchColor) { gmSound("deny"); toast(`要拿${COLOR_NAME[matchColor]}色的`, "info", 1800); return; }
      feel("submit");
      void send({ type: "MATCH", cells: [i] });
      return;
    }
    if (boardMode === "gold") {
      if (t !== "gold") { gmSound("deny"); toast("点一枚黄金", "info", 1600); return; }
      feel("submit");
      void send({ type: "TAKE_BOARD", cells: [i] });
      return;
    }
    if (picking) {
      if (t === "gold") { gmSound("deny"); toast("不能拿黄金", "info", 1600); return; }
      feel("tap", { sound: false });
      gmSound("pick");
      if (boardMode === "kind") { setSel(v.board.map((x, j) => (x === t ? j : -1)).filter((j) => j >= 0)); return; }
      setSel((cur) => {
        if (cur.includes(i)) return cur.filter((x) => x !== i);
        if (matchPlus) {
          const next = [...cur, i];
          if (next.length === 2 && next.every((j) => v.board[j] === matchColor)) return next;
          return [i];
        }
        return cur.length >= 3 ? [...cur.slice(1), i] : [...cur, i];
      });
      return;
    }
    if (!canAct) { if (myTurn && v.phase !== "TURN") toast("先处理完这一步", "info", 1500); return; }
    if (v.mustRefill) { gmSound("deny"); toast("现在拿不了也买不了，要先补充棋盘", "info", 2200); return; }
    setSheet(null);
    feel("tap", { sound: false });
    if (t === "gold") {
      if (priv) { gmSound("deny"); toast("特权不能拿黄金", "info", 1800); return; }
      if (mine.reserved.length >= mine.reserveLimit) { gmSound("deny"); toast(`已经保留 ${mine.reserveLimit} 张，不能再拿黄金`, "info", 2200); return; }
      gmSound("pick");
      setSel((cur) => (cur.length === 1 && cur[0] === i ? [] : [i]));
      return;
    }
    setSel((cur) => {
      if (cur.includes(i)) { gmSound("unpick"); return cur.filter((x) => x !== i); }
      gmSound("pick");
      const base = cur.filter((x) => v.board[x] !== "gold");
      if (priv) return base.length >= v.privilegeMax ? [...base.slice(1), i] : [...base, i];
      const next = [...base, i];
      if (next.length > 3 || !inLine(next)) return [i];
      return next;
    });
  };

  const status = (() => {
    if (v.phase === "FINISHED") return "对决结束！马上看结果…";
    if (!myTurn) {
      const who = v.players[v.turn].name;
      const m: Partial<Record<typeof v.phase, string>> = { RESERVE: "在选要扣的牌…", JOKER: "在放百搭卡…", MATCH: "在用能力拿宝石…", TAKE_BOARD: "在用皇室卡拿筹码…", STEAL: "在挑要拿走你的筹码…", ROYAL: "在选皇室卡…", TAKE_CF: "在拿赝品商卡…", ENDPOWER: "在考虑赝品商能力…", PEEK_DECK: "在看牌堆…", PEEK_CARD: "在看牌堆…", DISCARD: "在退回多余的筹码…" };
      return `${who}${m[v.phase] ?? "正在行动…"}`;
    }
    if (v.phase === "RESERVE") return reserveFirst ? "再点一张扣下，或者只扣刚才那张" : v.reservePicks > 1 ? "扣牌：点桌上的牌或牌堆（这次可以扣 2 张）" : "扣牌：点一张桌上的牌或牌堆扣下";
    if (v.phase === "MATCH") return matchPlus ? `能力：拿 1~2 枚${COLOR_NAME[matchColor!]}，或者任意 1 枚` : `能力：点棋盘上 1 枚${COLOR_NAME[matchColor!]}色宝石拿走`;
    if (v.phase === "TAKE_BOARD") return boardMode === "gold" ? "皇室卡：点棋盘上 1 枚黄金拿走" : boardMode === "three" ? "皇室卡：任选 1~3 枚（不能选黄金）" : "皇室卡：点一种，棋盘上这一种全拿走";
    if (v.phase === "DISCARD") return `筹码超过 ${HAND_LIMIT} 枚，选 ${mine.handCount - HAND_LIMIT} 枚退回袋子`;
    if (v.mustRefill) return "拿不了也买不了：先补充棋盘（对手 +1 特权）";
    if (v.stuck) return "没有能做的行动";
    if (priv) return sel.length ? `用特权拿走选中的 ${sel.length} 枚` : `用特权：点棋盘上任意 ${v.privilegeMax} 枚以内（不能选黄金）`;
    if (sel.length) return selGold ? "拿这枚黄金，然后扣一张牌" : selOk ? `拿走 ${tokText(selTokens)}` : "要相邻、在一条直线上";
    return v.again ? "再来一回合：拿一条直线的宝石，或点牌买 / 扣" : "轮到你：拿一条直线的宝石，或点牌买 / 扣";
  })();

  /** 扣牌阶段选了一张：能扣 2 张时先记下，否则直接扣 */
  const reserveIn = async (pick: { level: 1 | 2 | 3; slot: number | "deck" }) => {
    if (reserveFirst) {
      const f = reserveFirst;
      if (f.level === pick.level && f.slot === pick.slot && f.slot !== "deck") { setReserveFirst(null); return send({ type: "RESERVE", level: f.level, slot: f.slot }); }
      setReserveFirst(null);
      return send({ type: "RESERVE", level: f.level, slot: f.slot, also: pick });
    }
    if (v.reservePicks > 1) { setReserveFirst(pick); setSheet(null); toast("再点一张，或者点「只扣刚才那一张」", "info", 2200); return "wait"; }
    return send({ type: "RESERVE", level: pick.level, slot: pick.slot });
  };

  const pyrRow = (lv: 1 | 2 | 3) => (
    <div key={lv} className={"sd-row l" + lv}>
      <CardBack deck level={lv} count={v.deckCount[lv - 1]} glow={reservePhase && v.deckCount[lv - 1] > 0}
        onClick={v.deckCount[lv - 1] ? () => { feel("tap"); setSel([]); setSheet({ kind: "deck", level: lv }); } : undefined} />
      {v.pyramid[lv - 1].map((id, slot) => id === null
        ? <span key={"e" + slot} className="gm-card empty m" aria-label="空位" />
        : <DuelCard key={id} id={id} can={canAct && affordable(id)} glow={reservePhase}
            tag={canAct && affordable(id) ? "买得起" : undefined}
            onClick={() => { feel("tap"); setSel([]); setSheet({ kind: "card", id, where: "board", level: lv, slot }); }} />)}
      {lv === 3 && (
        <div className="sd-royals" aria-label="皇室卡">
          {v.royals.map((id) => <Royal key={id} id={id} size="s" />)}
          {!v.royals.length && <small>皇室卡<br />已拿完</small>}
        </div>
      )}
    </div>
  );

  return (
    <div className={"gm-game sd-game" + (myTurn ? " my-turn" : "") + (v.cf ? " cf" : "")} data-testid="sd-game" ref={root}>
      <div className="gm-turnlight" aria-hidden="true"><i /></div>
      <header className="gm-top">
        <div className="gm-top-title">
          <b>第 {v.round} 轮</b>
          {v.again && <em className="gm-last">再来一回合</em>}
        </div>
        <div className="gm-top-tools">
          <button className="gm-btn gm-tool" onClick={() => { feel("tap"); setRules(true); }}>规则</button>
          <button className="gm-btn gm-tool" onClick={() => { feel("tap"); setShowLog(true); }}>记录</button>
          <button className="gm-btn gm-tool" onClick={() => setEmotes((x) => !x)}>表情</button>
          <button className="gm-btn gm-tool" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); }}>{sound ? "音效开" : "音效关"}</button>
          {!party && <a className="gm-btn gm-tool" href="/">大厅</a>}
        </div>
      </header>
      {emotes && <div className="gm-emote-bar">{SD_EMOTES.map((e) => <button key={e} className="gm-btn gm-emote" onClick={() => { net.emote(e); setEmotes(false); }}>{e}</button>)}</div>}

      <OppBar p={v.players[other]} seat={other} cf={v.cf} turn={v.turn === other} auto={!!snap.players.find((x) => x.playerId === snap.seats[other])?.auto}
        onClick={() => { feel("tap"); setSheet({ kind: "player", seat: other }); }} />

      <div className="sd-mid">
      <section className="sd-table" aria-label="桌面">
        <div className="sd-pyr">{([3, 2, 1] as const).map(pyrRow)}</div>
        {v.cf && (
          <div className="sd-cfrow" aria-label="赝品商卡">
            <span className="sd-cfdeck" data-cfdeck="1" aria-label={`赝品商牌堆剩 ${v.cfDeck} 张`}><b>赝品商</b><small>{v.cfDeck}</small></span>
            {v.cfRow.map((id, i) => id === null
              ? <span key={"e" + i} className="sd-cf m empty" />
              : <CfCard key={id} id={id} can={canAct && cfAffordable(id)} tag={canAct && cfAffordable(id) ? "买得起" : undefined}
                  onClick={() => { feel("tap"); setSel([]); setSheet({ kind: "cf", id }); }} />)}
          </div>
        )}
      </section>

      <section className="sd-boardwrap" aria-label="宝石棋盘">
        <div className={"sd-board" + (priv ? " priv" : "")}>
          {v.board.map((t, i) => {
            const on = sel.includes(i);
            const hint = cellHint(t);
            return (
              <button key={i} type="button" className={"sd-cell" + (on ? " on" : "") + (hint ? " hint" : "") + (t ? "" : " empty")} data-cell={i}
                data-testid={"sd-cell-" + i} aria-label={t ? `${COLOR_NAME[t]}（第 ${Math.floor(i / 5) + 1} 行第 ${(i % 5) + 1} 列）${on ? "，已选" : ""}` : "空格"}
                disabled={!t} onClick={() => tapCell(i)}>
                {t && <Tok c={t} size="md" />}
              </button>
            );
          })}
        </div>
        <div className="sd-side">
          <div className="sd-bag" data-bag="1" aria-label={`袋子里 ${v.bag} 枚`}><span className="sd-bag-ico" /><b>{v.bag}</b></div>
          <div className="sd-supply" data-supply="1" aria-label={`桌上特权 ${v.supply} 张`}>{Array.from({ length: v.supply }, (_, i) => <Scroll key={i} size={20} />)}{!v.supply && <small>特权<br />已发完</small>}</div>
          <button className={"gm-btn sd-side-btn" + (v.mustRefill && myTurn ? " gm-primary" : "")} data-testid="sd-refill"
            disabled={!canAct || !v.canRefill} onClick={() => { feel("submit"); setSel([]); setPriv(false); void send({ type: "REFILL" }); }}>
            补充<small>对手+1特权</small>
          </button>
        </div>
      </section>
      </div>

      <Feed items={v.log.map((e) => ({ seq: e.seq, text: describe(e, v), mine: "by" in e && e.by === me }))} />

      <div className={"gm-dock" + (myTurn ? " mine" : "") + (picking || (canAct && (sel.length > 0 || priv)) ? " picking" : "")} ref={dock} data-testid="sd-dock">
        <MyArea p={mine} seat={me} cf={v.cf} onCfList={() => { feel("tap"); setSheet({ kind: "player", seat: me }); }} onReserved={(id) => { feel("tap"); setSel([]); setSheet({ kind: "card", id, where: "reserve", level: card(id).level, slot: -1 }); }} />
        <div className="gm-status" role="status">
          <span>{status}</span>
          {canAct && privOk && !priv && !sel.length && (
            <button type="button" className="gm-btn sd-priv-btn" data-testid="sd-priv" onClick={() => { feel("tap"); setSel([]); setPriv(true); }}>
              <Scroll size={16} />特权×{mine.privileges}
            </button>
          )}
          {left !== null && <em className={"gm-clock" + (left <= 10 ? " hurry" : "")}>{left}s</em>}
        </div>
        {picking ? (
          <div className="gm-actions">
            <button className="gm-btn gm-ghost" onClick={() => setSel([])}>重选</button>
            <button className="gm-btn gm-primary" data-testid="sd-pick" disabled={!pickOk}
              onClick={async () => { feel("submit"); if (!(await send(matchColor ? { type: "MATCH", cells: sel } : { type: "TAKE_BOARD", cells: sel }))) setSel([]); }}>
              {pickOk ? `拿走 ${tokText(selTokens)}` : "先在棋盘上选"}
            </button>
          </div>
        ) : reservePhase && reserveFirst ? (
          <div className="gm-actions">
            <button className="gm-btn gm-primary" data-testid="sd-reserve-one" disabled={busy}
              onClick={() => { const f = reserveFirst; setReserveFirst(null); void send({ type: "RESERVE", level: f.level, slot: f.slot }); }}>只扣刚才那一张</button>
          </div>
        ) : canAct && (sel.length > 0 || priv) ? (
          <div className="gm-actions">
            <button className="gm-btn gm-ghost" onClick={() => { setSel([]); setPriv(false); }}>{priv ? "不用了" : "重选"}</button>
            <button className="gm-btn gm-primary" data-testid="sd-take" disabled={!selOk}
              onClick={async () => {
                feel("submit");
                const err = await send(priv ? { type: "PRIVILEGE", cells: sel } : { type: "TAKE", cells: sel });
                if (!err) { setSel([]); setPriv(false); }
              }}>
              {priv ? (sel.length ? `用特权拿走 ${sel.length} 枚${sel.length > mine.privileges ? "（多 1 枚来自赝品商）" : ""}` : "先点宝石")
                : selGold ? "拿黄金，去扣牌"
                : selOk ? `拿走${afterTake > HAND_LIMIT ? `（之后退 ${afterTake - HAND_LIMIT} 枚）` : ""}${giveAway ? " · 对手+1特权" : ""}` : "不在一条直线上"}
            </button>
          </div>
        ) : canAct && v.stuck ? (
          <div className="gm-actions"><button className="gm-btn gm-primary" onClick={() => void send({ type: "PASS" })}>没有能做的行动，跳过这一回合</button></div>
        ) : null}
      </div>

      {sheet?.kind === "card" && (
        <CardSheet id={sheet.id} where={sheet.where} v={v} canAct={canAct} reservePhase={reservePhase} canReserveNow={canReserveNow} pay={pay(sheet.id)} onClose={() => setSheet(null)}
          onBuy={async () => { feel("submit"); if (!(await send({ type: "BUY", id: sheet.id }))) setSheet(null); }}
          onReserve={async () => {
            feel("submit");
            if (reservePhase) { const err = await reserveIn({ level: sheet.level, slot: sheet.slot }); if (!err || err === "wait") setSheet(null); return; }
            pendingReserve.current = { level: sheet.level, slot: sheet.slot };
            const gold = sel.length === 1 && v.board[sel[0]] === "gold" ? sel[0] : goldCells[0];
            if (!(await send({ type: "TAKE", cells: [gold] }))) setSheet(null);
          }} />
      )}
      {sheet?.kind === "deck" && (
        <Modal onClose={() => setSheet(null)} title={`${LEVEL_NAME[sheet.level]}牌堆`}>
          <div className="gm-sheet-card"><CardBack level={sheet.level} count={v.deckCount[sheet.level - 1]} /></div>
          <p className="gm-hint">剩 {v.deckCount[sheet.level - 1]} 张。盲扣牌堆顶一张：只有你知道是哪张。{reservePhase ? "" : "要先从棋盘拿 1 枚黄金。"}</p>
          <ActionButton ok={reservePhase || canReserveNow} why={!myTurn ? "还没轮到你" : mine.reserved.length >= mine.reserveLimit ? `最多保留 ${mine.reserveLimit} 张` : !goldCells.length && !reservePhase ? "棋盘上没有黄金了" : v.phase !== "TURN" && !reservePhase ? "先处理完这一步" : v.mustRefill ? "先补充棋盘" : ""}
            onClick={async () => {
              feel("submit");
              if (reservePhase) { const err = await reserveIn({ level: sheet.level, slot: "deck" }); if (!err || err === "wait") setSheet(null); return; }
              pendingReserve.current = { level: sheet.level, slot: "deck" };
              const gold = sel.length === 1 && v.board[sel[0]] === "gold" ? sel[0] : goldCells[0];
              if (!(await send({ type: "TAKE", cells: [gold] }))) setSheet(null);
            }}>
            {reservePhase ? `盲扣一张${LEVEL_NAME[sheet.level]}牌` : `拿 1 枚黄金，盲扣一张${LEVEL_NAME[sheet.level]}牌`}
          </ActionButton>
        </Modal>
      )}
      {sheet?.kind === "player" && <PlayerSheet v={v} seat={sheet.seat} onClose={() => setSheet(null)} onCf={(id) => setSheet({ kind: "cf", id, mine: true })} />}
      {sheet?.kind === "cf" && (() => {
        const id = sheet.id;
        const c = cfCard(id);
        const p = payFor(mine, c.cost);
        const onTable = v.cfRow.includes(id);
        return (
          <Modal title={`赝品商卡「${CF_TEXT[id].name}」`} onClose={() => setSheet(null)}>
            <div className="gm-sheet-card"><CfCard id={id} size="l" /></div>
            {onTable && <p className="gm-hint">费用：{tokText(c.cost as Partial<Gems>)}（五色可以被你的牌抵扣；黄金可以当任何筹码，包括玻璃）。</p>}
            {onTable && (
              <ActionButton ok={canAct && !v.mustRefill && !!p} why={!myTurn ? "还没轮到你" : v.phase !== "TURN" ? "先处理完这一步" : v.mustRefill ? "先补充棋盘" : !p ? `还差 ${shortBy(mine, c.cost)} 枚` : ""}
                onClick={async () => { feel("submit"); if (!(await send({ type: "BUY_CF", id }))) setSheet(null); }}>
                买下{p ? (total(p) ? `（付 ${tokText(p)}）` : "（不用付）") : ""}
              </ActionButton>
            )}
          </Modal>
        );
      })()}
      {myTurn && v.phase === "TAKE_CF" && (
        <div className="gm-modal" role="dialog" aria-label="拿赝品商卡">
          <div className="gm-modal-card">
            <h3>免费拿 1 张赝品商卡</h3>
            <p className="gm-hint">桌上的任选一张，或者直接拿牌堆顶那张（拿之前看不到）。</p>
            <div className="sd-cf-pick">
              {v.cfRow.filter((x): x is number => x !== null).map((id) => (
                <button key={id} type="button" className="sd-cf-opt" data-testid={"sd-takecf-" + id} disabled={busy} onClick={() => { feel("submit"); void send({ type: "TAKE_CF", id }); }}>
                  <CfCard id={id} size="l" />
                </button>
              ))}
              {v.cfDeck > 0 && <button type="button" className="gm-btn gm-ghost" data-testid="sd-takecf-deck" disabled={busy} onClick={() => { feel("submit"); void send({ type: "TAKE_CF", id: "deck" }); }}>拿牌堆顶那张（剩 {v.cfDeck} 张）</button>}
            </div>
          </div>
        </div>
      )}
      {myTurn && v.phase === "ENDPOWER" && (
        <div className="gm-modal" role="dialog" aria-label="回合结束能力">
          <div className="gm-modal-card">
            <h3>回合结束：用赝品商能力吗？</h3>
            <p className="gm-hint">你有玻璃 {mine.gems.glass} 枚、黄金 {mine.gems.gold} 枚、特权 {mine.privileges} 张（玻璃不够可以用黄金）。</p>
            {v.endPowers.map((pw: EndPower) => (
              <ActionButton key={pw} ok={!busy} why="" onClick={() => { feel("submit"); void send({ type: "ENDPOWER", power: pw }); }}>
                {CF_TEXT[pw].name}：{pw === CF.ROYAL ? `付 ${1 + mine.royals.length} 枚玻璃拿皇室卡` : pw === CF.AGAIN ? "付 1 玻璃 + 1 特权，再来一回合" : pw === CF.STEAL ? "付 1 玻璃 + 1 特权，拿对手 1 枚" : "付 2 枚玻璃，偷看牌堆扣 1 张"}
              </ActionButton>
            ))}
            <ActionButton ghost ok={!busy} why="" onClick={() => { feel("tap"); void send({ type: "END_PASS" }); }}>不用，结束回合</ActionButton>
          </div>
        </div>
      )}
      {myTurn && v.phase === "PEEK_DECK" && (
        <div className="gm-modal" role="dialog" aria-label="选牌堆">
          <div className="gm-modal-card">
            <h3>偷看哪个牌堆？</h3>
            <p className="gm-hint">看顶上 3 张，扣下其中 1 张（对手看不到），另外 2 张放到牌堆底。</p>
            <div className="sd-peek-decks">
              {([1, 2, 3] as const).map((lv) => (
                <button key={lv} type="button" className="sd-peek-deck" data-testid={"sd-peekdeck-" + lv} disabled={busy || !v.deckCount[lv - 1]} onClick={() => { feel("submit"); void send({ type: "PEEK_DECK", level: lv }); }}>
                  <CardBack level={lv} count={v.deckCount[lv - 1]} /><small>{LEVEL_NAME[lv]}</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {myTurn && v.phase === "PEEK_CARD" && v.peek && (
        <div className="gm-modal" role="dialog" aria-label="选一张扣下">
          <div className="gm-modal-card">
            <h3>选一张扣下</h3>
            <p className="gm-hint">只有你看得到。另外几张会放到{LEVEL_NAME[v.peek.level]}牌堆底。</p>
            <div className="sd-peek-cards">
              {v.peek.ids.map((id) => <DuelCard key={id} id={id} size="m" onClick={() => { feel("submit"); void send({ type: "PEEK_CARD", id }); }} />)}
            </div>
          </div>
        </div>
      )}
      {myTurn && v.phase === "DISCARD" && <DiscardPanel p={mine} busy={busy} onSend={(g) => void send({ type: "DISCARD", gems: g })} />}
      {myTurn && v.phase === "JOKER" && v.pending !== null && (
        <div className="gm-modal" role="dialog" aria-label="放百搭卡">
          <div className="gm-modal-card">
            <h3>百搭卡放到哪种颜色？</h3>
            <p className="gm-hint">放下后它就算那种颜色：以后买牌抵 1 枚，分数算进那一列（单色 {WIN_COLOR} 分可以直接赢）。</p>
            <div className="gm-sheet-card"><DuelCard id={v.pending} size="l" /></div>
            <div className="sd-joker-cols">
              {COLORS.filter((c) => mine.cards.some((o) => o.col === c)).map((c) => (
                <button key={c} type="button" className={"gm-btn sd-joker t-" + c} data-testid={"sd-joker-" + c} disabled={busy}
                  onClick={() => { feel("submit"); void send({ type: "JOKER", col: c }); }}>
                  <Gem c={c} size={22} /><span>{COLOR_NAME[c]}</span><small>{mine.bonus[c]} 张 · {mine.colorPoints[c]} 分</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {myTurn && v.phase === "STEAL" && (
        <div className="gm-modal" role="dialog" aria-label="拿对手的宝石">
          <div className="gm-modal-card">
            <h3>从{v.players[other].name}那里拿 1 枚</h3>
            <p className="gm-hint">宝石、珍珠{v.cf ? "、玻璃" : ""}都行，不能拿黄金。</p>
            <div className="sd-steal">
              {([...COLORS, "pearl", "glass"] as GemT[]).filter((g) => v.players[other].gems[g] > 0).map((g) => (
                <button key={g} type="button" className="gm-btn sd-steal-btn" data-testid={"sd-steal-" + g} disabled={busy} onClick={() => { feel("submit"); void send({ type: "STEAL", gem: g }); }}>
                  <Tok c={g} n={v.players[other].gems[g]} size="lg" /><span>{COLOR_NAME[g]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {myTurn && v.phase === "ROYAL" && (
        <div className="gm-modal" role="dialog" aria-label="选皇室卡">
          <div className="gm-modal-card">
            <h3>选一张皇室卡</h3>
            <p className="gm-hint">皇室卡加分，有的还带能力（选了马上生效）。</p>
            <div className="sd-royal-pick">
              {v.royals.map((id) => (
                <button key={id} type="button" className="sd-royal-opt" data-testid={"sd-royal-" + id} disabled={busy} onClick={() => { feel("submit"); void send({ type: "ROYAL", id }); }}>
                  <Royal id={id} size="l" />
                  <small>+{ROYALS[id].points} 分{ROYALS[id].ab.length ? " · " + ROYALS[id].ab.map((a) => AB_TEXT[a]).join("") : ""}</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {banner && <div className={"gm-banner" + (banner.key === -2 ? " long" : "")} key={banner.key}>{banner.text}</div>}
      {rules && <RulesModal onClose={() => setRules(false)} />}
      {showLog && <Modal title="出牌记录" onClose={() => setShowLog(false)}>
        <ol className="gm-log">{[...v.log].reverse().map((e) => <li key={e.seq}>{describe(e, v)}</li>)}</ol>
        {!v.log.length && <p className="gm-hint">还没有人行动</p>}
      </Modal>}
    </div>
  );
}

function CardSheet({ id, where, v, canAct, reservePhase, canReserveNow, pay, onClose, onBuy, onReserve }: {
  id: number; where: "board" | "reserve"; v: DuelView; canAct: boolean; reservePhase: boolean; canReserveNow: boolean;
  pay: { pay: Partial<Gems>; short: number; noColor: boolean }; onClose: () => void; onBuy: () => void; onReserve: () => void;
}) {
  const c = card(id);
  const me = v.players[v.me];
  const myTurn = v.turn === v.me;
  const notNow = !myTurn ? "还没轮到你" : v.phase !== "TURN" ? "先处理完这一步" : v.mustRefill ? "先补充棋盘" : "";
  const rows = COST_KEYS.filter((k) => c.cost[k]).map((k) => ({ k, need: c.cost[k]!, bonus: k === "pearl" ? 0 : Math.min(me.bonus[k], c.cost[k]!) }));
  const conv = (pay.pay.glass ?? 0) > 0;
  return (
    <Modal title={`${cardName(id)}${where === "reserve" ? "（你保留的）" : ""}`} onClose={onClose}>
      <div className="gm-sheet-card"><DuelCard id={id} size="l" /></div>
      {c.ab.length > 0 && <ul className="sd-ab-list">{c.ab.map((a) => <li key={a}><b>{AB_ICON[a]}</b>{AB_TEXT[a]}</li>)}</ul>}
      {!reservePhase && <ul className="gm-cost-table">
        {rows.map(({ k, need, bonus }) => (
          <li key={k}>
            <Tok c={k} size="xs" />
            <span>{COLOR_NAME[k]} {need}</span>
            <small>{bonus ? `牌抵 ${bonus}` : ""}{(pay.pay[k] ?? 0) ? `${bonus ? " · " : ""}付 ${pay.pay[k]}` : ""}{need - bonus - (pay.pay[k] ?? 0) > 0 ? ` · ${pay.short === 0 ? (conv ? "玻璃/金补" : "金补") : "缺"} ${need - bonus - (pay.pay[k] ?? 0)}` : ""}</small>
          </li>
        ))}
      </ul>}
      {!reservePhase && <p className="gm-hint">买下：{c.points ? `+${c.points} 分，` : ""}{c.crowns ? `${c.crowns} 个皇冠，` : ""}{c.bonus ? `以后买牌永久抵 ${c.n} 枚${COLOR_NAME[c.bonus]}` : c.wild ? "放到你已有的一种颜色下" : "没有颜色，不抵宝石"}。</p>}
      {!reservePhase && (
        <ActionButton ok={canAct && !v.mustRefill && pay.short === 0 && !pay.noColor} why={notNow || (pay.noColor ? "百搭卡要先有一张带颜色的牌" : pay.short ? `还差 ${pay.short} 枚` : "")} onClick={onBuy}>
          买下{pay.short === 0 && total(pay.pay) ? `（付 ${tokText(pay.pay)}）` : pay.short === 0 ? "（不用付）" : ""}
        </ActionButton>
      )}
      {where === "board" && (
        <ActionButton ghost={!reservePhase} ok={reservePhase || canReserveNow}
          why={notNow || (me.reserved.length >= me.reserveLimit ? `最多保留 ${me.reserveLimit} 张` : !v.board.includes("gold") ? "棋盘上没有黄金，扣不了" : "")} onClick={onReserve}>
          {reservePhase ? "扣下这张" : "拿 1 枚黄金，扣下这张"}
        </ActionButton>
      )}
    </Modal>
  );
}

function OppBar({ p, seat, turn, auto, cf, onClick }: { p: ViewPlayer; seat: number; turn: boolean; auto: boolean; cf: boolean; onClick: () => void }) {
  const best = Math.max(...COLORS.map((c) => p.colorPoints[c]));
  return (
    <button type="button" className={"gm-opp sd-opp" + (turn ? " turn" : "")} data-seat={seat} onClick={onClick} aria-label={`${p.name}，${p.points} 分，${p.crowns} 皇冠，点开看详情`}>
      <span className="gm-opp-head">
        <b className="gm-name">{p.name}</b>
        {turn && <em className="gm-acting">行动中</em>}
        {auto && <em className="gm-auto">代打</em>}
        <span className="sd-stats">
          <strong className="gm-score"><RollingNumber value={p.points} /><small>分</small></strong>
          <span className="sd-crowns-n">♛<RollingNumber value={p.crowns} /></span>
          <span className="sd-best">单色<RollingNumber value={best} /></span>
          <span data-scrolls="1"><Scroll n={p.privileges} size={16} /></span>
        </span>
      </span>
      <span className="gm-opp-row">
        {COLORS.map((c) => <i key={c} className={"gm-mini t-" + c + (p.bonus[c] || p.gems[c] ? "" : " zero")}><s data-ob={c}>{p.bonus[c]}</s><u data-og={c} className={p.gems[c] ? "" : "none"}>{p.gems[c]}</u></i>)}
        <i className={"gm-mini t-pearl" + (p.gems.pearl ? "" : " zero")}><s className="none" /><u data-og="pearl">{p.gems.pearl}</u></i>
        {cf && <i className={"gm-mini t-glass" + (p.gems.glass ? "" : " zero")}><s className="none" /><u data-og="glass">{p.gems.glass}</u></i>}
        <i className={"gm-mini t-gold" + (p.gems.gold ? "" : " zero")}><s className="none" /><u data-og="gold">{p.gems.gold}</u></i>
        <small className="sd-opp-meta">{p.handCount}枚{p.reserved.length ? ` · 扣${p.reserved.length}` : ""}{p.royals.length ? ` · 皇室${p.royals.length}` : ""}{p.cf.length ? ` · 赝${p.cf.length}` : ""}</small>
      </span>
    </button>
  );
}

function MyArea({ p, seat, cf, onReserved, onCfList }: { p: ViewPlayer; seat: number; cf: boolean; onReserved: (id: number) => void; onCfList: () => void }) {
  return (
    <section className="gm-me sd-me" aria-label="我的" data-seat={seat}>
      <div className="gm-me-head">
        <b>你</b>
        <strong className="gm-score big"><RollingNumber value={p.points} /><small> / {p.goals.points}</small></strong>
        <span className="sd-crowns-n" title={`皇冠 ${p.crowns} / ${p.goals.crowns}`}>♛<RollingNumber value={p.crowns} /><small>/{p.goals.crowns}</small></span>
        <span data-myscrolls="1"><Scroll n={p.privileges} size={18} /></span>
        <span className="gm-me-count">{p.handCount}/{HAND_LIMIT}</span>
        {p.royals.length > 0 && <span className="gm-me-nobles">{p.royals.map((id) => <Royal key={id} id={id} size="s" />)}</span>}
      </div>
      <div className={"gm-me-cols sd-me-cols" + (cf ? " cf" : "")}>
        {COLORS.map((c) => (
          <span key={c} className={"gm-col t-" + c + (p.colorPoints[c] >= 6 ? " hot" : "")} data-mycol={c} aria-label={`${COLOR_NAME[c]}：抵 ${p.bonus[c]}，${p.colorPoints[c]} 分，宝石 ${p.gems[c]} 枚`}>
            <i className="gm-col-card">{p.bonus[c]}</i>
            <span data-mygem={c}><Tok c={c} n={p.gems[c]} size="sm" dim={!p.gems[c]} /></span>
            {p.colorPoints[c] > 0 && <em className="sd-colpts">{p.colorPoints[c]}分</em>}
          </span>
        ))}
        <span className="gm-col t-pearl" aria-label={`珍珠 ${p.gems.pearl} 枚`}>
          <i className="gm-col-card none" />
          <span data-mygem="pearl"><Tok c="pearl" n={p.gems.pearl} size="sm" dim={!p.gems.pearl} /></span>
        </span>
        {cf && <span className="gm-col t-glass" aria-label={`玻璃 ${p.gems.glass} 枚`}>
          <i className="gm-col-card none" />
          <span data-mygem="glass"><Tok c="glass" n={p.gems.glass} size="sm" dim={!p.gems.glass} /></span>
        </span>}
        <span className="gm-col t-gold" aria-label={`黄金 ${p.gems.gold} 枚`}>
          <i className="gm-col-card none" />
          <span data-mygem="gold"><Tok c="gold" n={p.gems.gold} size="sm" dim={!p.gems.gold} /></span>
        </span>
      </div>
      <div className="gm-me-piles" aria-hidden="true">
        {COLORS.map((c) => {
          const own = p.cards.filter((o) => o.col === c);
          return <span key={c} style={{ ["--n" as string]: Math.max(1, own.length - 1) }}>{own.map((o, k) => <i key={o.id} style={{ ["--i" as string]: k }}><DuelCard id={o.id} size="s" /></i>)}</span>;
        })}
      </div>
      <div className="gm-me-reserved" data-myres="1">
        <small>保留 {p.reserved.length}/{p.reserveLimit}</small>
        {p.reserved.map((r, i) => r.id !== null ? <DuelCard key={r.id} id={r.id} size="s" tag={r.hidden ? "暗" : undefined} onClick={() => onReserved(r.id!)} /> : <CardBack key={"h" + i} level={r.level} size="s" />)}
        {cf && <button type="button" className="gm-btn sd-mycf" data-mycf="1" onClick={onCfList} aria-label={`我的赝品商卡 ${p.cf.length} 张，点开看`}>赝品商<b>{p.cf.length}</b></button>}
      </div>
    </section>
  );
}

function PlayerSheet({ v, seat, onClose, onCf }: { v: DuelView; seat: number; onClose: () => void; onCf: (id: number) => void }) {
  const p = v.players[seat];
  return (
    <Modal title={`${p.name} · ${p.points} 分 · ${p.crowns} 皇冠`} onClose={onClose}>
      <div className="gm-ps-gems">{TOKENS.filter((c) => v.cf || c !== "glass").map((c) => <Tok key={c} c={c} n={p.gems[c]} size="md" dim={!p.gems[c]} />)}</div>
      <p className="gm-hint">筹码 {total(p.gems)} 枚 · 珠宝卡 {p.cards.length} 张 · 保留 {p.reserved.length} 张 · 特权 {p.privileges} 张</p>
      <div className="gm-ps-cards">
        {COLORS.map((c) => (
          <div key={c} className="gm-ps-col">
            <Gem c={c} size={18} />
            <b>{p.bonus[c]}</b>
            <small>{p.colorPoints[c] ? `${p.colorPoints[c]} 分` : ""}</small>
          </div>
        ))}
      </div>
      {p.reserved.length > 0 && <div className="gm-ps-reserved"><small>保留：</small>{p.reserved.map((r, i) => r.id !== null ? <DuelCard key={i} id={r.id} size="s" /> : <CardBack key={i} level={r.level} size="s" />)}</div>}
      {p.royals.length > 0 && <div className="gm-ps-reserved"><small>皇室：</small>{p.royals.map((id) => <Royal key={id} id={id} size="s" />)}</div>}
      {p.cf.length > 0 && <div className="gm-ps-reserved sd-ps-cf"><small>赝品商：</small>{p.cf.map((id) => <CfCard key={id} id={id} size="s" onClick={() => onCf(id)} />)}</div>}
      <p className="gm-hint">获胜目标：{p.goals.points} 分 / {p.goals.crowns} 皇冠 / 单色 {p.goals.color} 分</p>
    </Modal>
  );
}

function DiscardPanel({ p, busy, onSend }: { p: ViewPlayer; busy: boolean; onSend: (g: Partial<Gems>) => void }) {
  const over = p.handCount - HAND_LIMIT;
  const glassFree = p.cf.includes(CF.GLASS_FREE);
  const [back, setBack] = useState<Partial<Gems>>({});
  const n = total(back);
  return (
    <div className="gm-modal" role="dialog" aria-label="退回筹码">
      <div className="gm-modal-card">
        <h3>筹码超过 {HAND_LIMIT} 枚</h3>
        <p className="gm-hint">选 {over} 枚放回袋子（已选 {n}/{over}）</p>
        <div className="gm-discard">
          {TOKENS.filter((k) => p.gems[k] > 0 && !(glassFree && k === "glass")).map((k) => (
            <div key={k} className="gm-step">
              <Tok c={k} n={p.gems[k] - (back[k] ?? 0)} size="md" />
              <button className="gm-btn gm-mini" disabled={!back[k]} onClick={() => setBack((b) => ({ ...b, [k]: (b[k] ?? 0) - 1 }))}>－</button>
              <b>{back[k] ?? 0}</b>
              <button className="gm-btn gm-mini" disabled={n >= over || (back[k] ?? 0) >= p.gems[k]} onClick={() => { feel("tap"); setBack((b) => ({ ...b, [k]: (b[k] ?? 0) + 1 })); }}>＋</button>
            </div>
          ))}
        </div>
        <button className="gm-btn gm-primary" data-testid="sd-discard" disabled={n !== over || busy} onClick={() => { feel("submit"); onSend(back); }}>
          {n === over ? `退回 ${tokText(back)}` : `还要选 ${over - n} 枚`}
        </button>
      </div>
    </div>
  );
}

/* ---------- 结算 ---------- */

function Final({ net, snap, party }: { net: Net; snap: SDRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const me = v.me;
  const host = snap.players.find((p) => p.playerId === snap.mySeat)?.host;
  const win = v.winner === me;
  const order = v.winner === null ? [0, 1] : [v.winner, 1 - v.winner];
  useEffect(() => { feel(win ? "win" : "lose", { sound: false }); if (win) fanfare(); }, []);
  return (
    <div className="gm-panel gm-final" data-testid="sd-final">
      <section className={"gm-final-hero" + (win ? " win" : "")}>
        <i className="gm-final-rays" aria-hidden="true" />
        <div className="gm-final-gems" aria-hidden="true">{(["red", "blue", "white", "green", "black"] as const).map((c) => <Gem key={c} c={c} size={30} />)}</div>
        <p className="gm-result">{win ? "你赢了！" : `${v.players[v.winner!].name} 赢了`}</p>
        <p className="gm-hint">{v.winBy.map((b) => WIN_TEXT[b]).join("、")} · 共 {v.round} 轮</p>
      </section>
      <section className="gm-sec">
        <h4>对比</h4>
        <ol className="gm-standings" data-testid="sd-standings">
          {order.map((i, k) => {
            const p = v.players[i];
            const best = COLORS.reduce((b, c) => (p.colorPoints[c] > p.colorPoints[b] ? c : b), COLORS[0]);
            return (
              <li key={i} className={i === v.winner ? "win" : ""}>
                <span className="gm-rank">{k + 1}</span>
                <span className="gm-name">{nm(v, i)}</span>
                <small>♛{p.crowns} · {COLOR_NAME[best]}色 {p.colorPoints[best]} 分 · {p.cards.length} 张牌</small>
                <b>{p.points}</b>
              </li>
            );
          })}
        </ol>
      </section>
      <section className="gm-sec gm-final-cards">
        <h4>每人的牌</h4>
        {order.map((i) => (
          <div key={i} className="gm-final-row">
            <span className="gm-name">{nm(v, i)}</span>
            <span className="gm-final-cols">{COLORS.map((c) => <i key={c} className={"gm-mini t-" + c}><s>{v.players[i].bonus[c]}</s></i>)}</span>
            {v.players[i].royals.map((id) => <Royal key={id} id={id} size="s" />)}
            <span className="gm-final-fan">{v.players[i].cards.map((o) => <i key={o.id}><DuelCard id={o.id} size="s" /></i>)}</span>
          </div>
        ))}
      </section>
      <div className="gm-final-tools">{!party && <a className="gm-btn gm-ghost" href="/">回大厅</a>}</div>
      <div className="gm-dock gm-lobby-dock">
        {host
          ? <button className="gm-btn gm-primary" data-testid="sd-again" onClick={() => { feel("submit"); void net.lobby({ type: "START" }); }}>再来一局</button>
          : <button className="gm-btn gm-primary" disabled>等房主开下一局…</button>}
      </div>
    </div>
  );
}

