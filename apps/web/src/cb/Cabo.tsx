import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import {
  KAMIKAZE_SCORE, MAX_PLAYERS, MIN_PLAYERS, POWER_HINT, POWER_NAME, SNAP_MS, handSize, lookCount, powerOf, effectiveRules,
  type CBEvent, type CBRules, type CBView, type Pos, type Power, type RoundResult, type ViewSlot,
} from "../../../../packages/cabo/src/index.ts";
import type { CBClientCommand, CBRoomSnapshot } from "../../../../packages/shared/src/cb-protocol.ts";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { RollingNumber, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { cbSound } from "./sfx.ts";
import { animateTable, bindDrag, fitTable, ghostCard, letGo, reducedMotion, snapshotTable, type DropRules, type TableShot } from "./fx.ts";
import { CallWave, Crab, Island, Leaves, Pool, type Mood } from "./Island.tsx";
import { Splash } from "./splash.ts";
import { createCBRoom, savedName, useCBRoom } from "./cb-net.ts";
import "./cb.css";
import "./island.css";

type Net = ReturnType<typeof useCBRoom>;
type Body = CBClientCommand extends infer C ? (C extends unknown ? Omit<C, "version"> : never) : never;

export function Cabo(credentials: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search);
  const room = credentials.code ?? q.get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createCBRoom().then((r) => {
      if (r.ok) location.replace(`/?game=cb&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="cb-world cb-center">{err || "正在创建房间…"}{err && <a className="cb-btn" href="/">回大厅</a>}</div>;
  return <RoomView code={room} token={credentials.token} />;
}

function RoomView({ code, token }: { code: string; token?: string }) {
  useEffect(preloadArt, []);
  const net = useCBRoom(code, { token });
  useRoomErrorToast(net.error);
  const { snap } = net;
  if (net.error && !snap) return <div className="cb-world cb-center">{net.error}<a className="cb-btn" href="/">回大厅</a></div>;
  if (!snap) return <div className="cb-world cb-center">正在进入房间…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const inGame = !snap.kicked && !!snap.mySeat && snap.stage !== "lobby" && !!snap.view;
  return (
    <TokenRoomLifecycle socket={net.socket} game="cb" code={code} host={!token && host} buttonClass="cb-btn cb-host-btn" tokenKey={"cb-seat-" + code} actionTarget=".cb-top-tools, .cb-lobby-head, .cb-final-tools">
      <div className="cb-world" data-testid="cb-root">
        {!inGame && <Island mood="night" />}
        {!net.connected && <div className="cb-reconnect" role="status">网络断了，正在重连…</div>}
        {snap.kicked ? <KickedView party={!!token} /> : !snap.mySeat ? <Join net={net} snap={snap} /> : snap.stage === "lobby" || !snap.view ? <Lobby net={net} snap={snap} party={!!token} /> : <Game key={snap.match} net={net} snap={snap} party={!!token} />}
        <div className="cb-emote-pops" aria-live="polite">
          {net.emotes.map((e) => <div key={e.at + e.name} className="cb-emote-pop"><b>{e.name}</b><span>{e.emoji}</span></div>)}
        </div>
      </div>
    </TokenRoomLifecycle>
  );
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={"cb-logo" + (small ? " small" : "")}>
      <h1><img src="/assets/cb/island/logo.webp" alt="卡波" /></h1>
      <div className="cb-logo-cards" aria-hidden="true">
        {[12, 5, 0, 9, null].map((n, i) => <CardView key={i} v={n} size="sm" up />)}
      </div>
      <p>记住手里的牌，把点数压到最低</p>
    </div>
  );
}

/* ---------- 牌 ---------- */

const PowerIcon = ({ p }: { p: Power }) =>
  p === "peek" ? (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7S5 17 2 12z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" /><circle cx="12" cy="12" r="3.4" fill="currentColor" /></svg>
  ) : p === "spy" ? (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M14.5 14.5l6 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  );

const CB_ART = "/assets/cb/";
/** 一局结束的亮牌：等最后一步演完 → 一家一家翻开（喊 Cabo 的人最后）→ 宣布喊没喊中 → 弹结算 */
const SHOW_WAIT = 1100, SHOW_VERDICT = 500, SHOW_HOLD = 2000;
const showStep = (cards: number) => Math.max(110, Math.min(260, 3000 / Math.max(1, cards)));
/** 换牌失败、拍错的牌亮给全桌看多久 */
const FLASH_MS = 2200;
/** 预先载入 15 张牌图，翻牌时不闪白 */
let artLoaded = false;
function preloadArt() {
  if (artLoaded || typeof Image === "undefined") return;
  artLoaded = true;
  for (const n of ["back", ...Array.from({ length: 14 }, (_, i) => "face-" + i)]) { const im = new Image(); im.src = CB_ART + n + ".webp"; }
}

/** 一张牌。v=null 表示看不到点数（牌背） */
function CardView({ v, up, size = "md", sel, hl, mine, onClick, onDeny, label, tid, tag, drag, drop, i, eye }: {
  v: number | null; up?: boolean; size?: "xs" | "sm" | "md" | "lg"; sel?: boolean; hl?: string; mine?: boolean;
  onClick?: () => void; onDeny?: (el: HTMLElement) => void; label?: string; tid?: string; tag?: string;
  /** 能拖、能接住拖来的牌（见 fx.ts 的 bindDrag） */
  drag?: string; drop?: string; i?: number; eye?: boolean;
}) {
  const face = v !== null;
  const p = face ? powerOf(v) : null;
  // 有美术图的尺寸用原创牌图（public/assets/cb/），最小的结算缩略牌仍用文字版，保证看得清
  const art = size !== "xs";
  const cls = "cb-card " + size + (art ? " art" : "") + (face ? " face v" + v + (p ? " pw-" + p : "") : " back") + (up ? " up" : "") + (sel ? " sel" : "") + (hl ? " hl hl-" + hl : "") + (mine ? " mine" : "") + (onClick ? " tap" : "");
  const inner = art ? <span className="cb-art" aria-hidden="true" style={{ backgroundImage: `url(${CB_ART}${face ? "face-" + v : "back"}.webp)` }} /> : face ? (
    <>
      <span className="cb-corner">{v}</span>
      <span className="cb-corner br">{v}</span>
      <b className="cb-num"><i aria-hidden="true" />{v}</b>
      {p && <span className="cb-pw"><PowerIcon p={p} /><i>{POWER_NAME[p]}</i></span>}
      {v === 0 && <span className="cb-pw zero"><i>最小</i></span>}
      {v === 13 && <span className="cb-pw top"><i>最大</i></span>}
    </>
  ) : <span className="cb-back-mark" aria-hidden="true" />;
  const extra = { "data-tid": tid, "data-v": face ? v : undefined, "data-drag": drag, "data-drop": drop, "data-i": i };
  const marks = <>{tag && <em className="cb-tag">{tag}</em>}{eye && <em className="cb-eye"><PowerIcon p="peek" /></em>}</>;
  const aria = label ?? (face ? `${v} 点` : "背面朝上的牌");
  return onClick
    ? <button type="button" className={cls} {...extra} aria-label={aria} aria-pressed={sel} onClick={onClick}>{inner}{marks}</button>
    : <span className={cls} {...extra} title={aria} onClick={onDeny ? (e) => onDeny(e.currentTarget) : undefined}>{inner}{marks}</span>;
}

function KickedView({ party }: { party: boolean }) {
  return (
    <div className="cb-panel cb-kicked" data-testid="cb-kicked">
      <div className="cb-sheet">
        <h2>你已被移出本局</h2>
        {party
          ? <p className="cb-kicked-note">这局结束后会自动回到房间，语音不受影响。</p>
          : <><p className="cb-kicked-note">你的座位已由人机接替继续完成本局。</p><a className="cb-btn cb-primary" href="/?game=cb">回到卡波大厅</a></>}
      </div>
    </div>
  );
}

/* ---------- 进房 ---------- */

function Join({ net, snap }: { net: Net; snap: CBRoomSnapshot }) {
  const [name, setName] = useState(savedName());
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="cb-panel cb-join">
      <Logo />
      <div className="cb-sheet">
        <p className="cb-join-meta">房间 <b className="cb-code-big">{snap.code}</b> · 已有 {snap.players.length} 人</p>
        <label className="cb-field">
          <span>你的昵称</span>
          <input data-testid="cb-name" value={name} placeholder="比如：小张" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="cb-btn cb-primary" data-testid="cb-claim" disabled={!name.trim() || busy}
          onClick={async () => { setBusy(true); feel("submit"); setMsg((await net.claim([...name.trim()].slice(0, 12).join(""))) ?? ""); setBusy(false); }}>
          {busy ? "加入中…" : name.trim() ? "加入房间" : "先填昵称"}
        </button>
        <button className="cb-btn cb-ghost" onClick={() => setRules(true)}>看看怎么玩</button>
        {snap.stage === "game" && snap.view?.phase !== "FINISHED" && <p className="cb-note">这一场已经开始，等这场结束就能加入。</p>}
        {(msg || net.error) && <p className="cb-error">{msg || net.error}</p>}
      </div>
      {rules && <RulesModal rules={snap.rules} players={snap.players.length} onClose={() => setRules(false)} />}
    </div>
  );
}

/* ---------- 房间 ---------- */

const RULE_ITEMS: { key: "expert" | "snap" | "swapAny" | "six" | "tieLoses" | "lockCaller" | "snapOthers" | "snapTwo"; name: string; hint: string; from: string }[] = [
  { key: "snap", name: "抢拍", hint: "有牌进弃牌堆，谁有同点数的牌都能抢着拍上去；拍错罚一张", from: "民间玩法" },
  { key: "swapAny", name: "两个对手互换", hint: "11、12 可以换桌上任意两个人的牌（3 人以上）", from: "官方可选" },
  { key: "six", name: "两人 6 张", hint: "两人局每人 6 张、开局看 3 张", from: "官方可选" },
  { key: "snapOthers", name: "拍别人的牌", hint: "记得别人哪张牌和弃牌同点，也能替他拍掉，拍对后挑自己一张扣着塞给他", from: "民间玩法" },
  { key: "snapTwo", name: "拍错罚 2 张", hint: "抢拍拍错时罚摸两张（默认罚一张）", from: "民间玩法" },
  { key: "lockCaller", name: "喊停锁牌", hint: "喊了 Cabo 的人，他的牌别人不能再换走、也不能替他拍", from: "Cambio 规则" },
  { key: "tieLoses", name: "平局算喊的人输", hint: "喊的人和别人同分也要罚分（官方是平局算喊的人赢）", from: "Cambio 规则" },
];

function Lobby({ net, snap, party }: { net: Net; snap: CBRoomSnapshot; party: boolean }) {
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
    <div className="cb-panel cb-lobby" data-testid="cb-lobby">
      <div className="cb-lobby-head"><Logo small /></div>
      {!party && <section className="cb-sec cb-invite">
        <div><small>房间号</small><b className="cb-code-big">{snap.code}</b></div>
        <button className="cb-btn" onClick={() => { feel("tap"); void navigator.clipboard?.writeText(location.href).then(() => { setCopied(true); toast("邀请链接已复制，发给朋友就能加入", "success", 2200); }, () => toast("复制失败，请手动复制地址栏", "warn")); }}>
          {copied ? "已复制链接" : "复制邀请链接"}
        </button>
      </section>}
      <section className="cb-sec">
        <h4>玩家 <small>{n} / {MAX_PLAYERS} 人</small></h4>
        <ul className="cb-players">
          {snap.players.map((p) => (
            <li key={p.playerId} className={p.connected || p.bot ? "" : "off"}>
              <span className="cb-name">{p.name}</span>
              {p.host && <em className="host">房主</em>}
              {p.playerId === snap.mySeat && <em className="me">我</em>}
              {p.bot && <em>人机</em>}
              {!p.connected && !p.bot && <em className="off">离线</em>}
              {p.wins > 0 && <span className="cb-wins">赢 {p.wins} 场</span>}
              {host && p.bot && <button className="cb-btn cb-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>移除</button>}
            </li>
          ))}
        </ul>
        {host && <button className="cb-btn cb-dashed" data-testid="cb-add-bot" disabled={n >= MAX_PLAYERS} onClick={() => act({ type: "ADD_BOT" })}>{n >= MAX_PLAYERS ? `最多 ${MAX_PLAYERS} 人` : "＋ 加一个人机"}</button>}
        {host && humans.length > 1 && <HostKickList players={humans.map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />}
      </section>
      <Settings snap={snap} host={host} act={act} />
      <section className="cb-sec cb-howto">
        <h4>三句话学会</h4>
        <ol>
          <li>每人 {handSize(effectiveRules(snap.rules, n))} 张牌扣着放，开局只能偷看 {lookCount(effectiveRules(snap.rules, n))} 张，之后全靠记。</li>
          <li>轮到你：摸一张换掉手里的大牌，或者拿弃牌堆顶那张。7–12 摸到直接弃掉能发动技能。</li>
          <li>觉得自己点数最小就喊 <b>Cabo</b>，其他人各再走一回合后翻牌，点数越小越好。</li>
        </ol>
        <button className="cb-btn cb-ghost" onClick={() => setRules(true)}>完整规则</button>
      </section>
      {!party && <a className="cb-btn cb-ghost" href="/">回大厅</a>}
      {msg && <p className="cb-error">{msg}</p>}
      <div className="cb-dock">
        {host
          ? <button className="cb-btn cb-primary" data-testid="cb-start" disabled={!!need} onClick={() => { feel("submit"); void act({ type: "START" }); }}>{need || `开始游戏 · ${n} 人`}</button>
          : <button className="cb-btn cb-primary" disabled>{need || "等房主开始…"}</button>}
      </div>
      {rules && <RulesModal rules={snap.rules} players={n} onClose={() => setRules(false)} />}
    </div>
  );
}

function Settings({ snap, host, act }: { snap: CBRoomSnapshot; host: boolean; act: (a: Parameters<Net["lobby"]>[0]) => Promise<void> }) {
  const r = snap.rules;
  const n = snap.players.length;
  const set = (patch: Partial<CBRules>) => act({ type: "SET_RULES", rules: patch });
  const off = (k: string) => (k === "swapAny" && n <= 2 ? "两人局用不上" : k === "six" && n !== 2 ? "只在两人局生效" : (k === "snapOthers" || k === "snapTwo") && !r.snap ? "要先打开「抢拍」才生效" : "");
  return (
    <section className="cb-sec cb-settings" data-testid="cb-settings">
      <h4>房间设置 <small>{host ? "房主设置，开局前可改" : "房主来定"}</small></h4>
      <div className="cb-seg" role="group" aria-label="版本">
        <span className="cb-set-label">版本</span>
        <button className={"cb-btn cb-chip" + (r.expert ? " on" : "")} disabled={!host} aria-pressed={r.expert} data-testid="cb-mode-memory" onClick={() => set({ expert: true })}>记忆版</button>
        <button className={"cb-btn cb-chip" + (!r.expert ? " on" : "")} disabled={!host} aria-pressed={!r.expert} data-testid="cb-mode-open" onClick={() => set({ expert: false })}>明牌简单版</button>
      </div>
      <div className="cb-seg" role="group" aria-label="怎么算结束">
        <span className="cb-set-label">结束</span>
        {([100, 50] as const).map((t) => (
          <button key={t} className={"cb-btn cb-chip" + (!r.rounds && r.target === t ? " on" : "")} disabled={!host} aria-pressed={!r.rounds && r.target === t} data-testid={"cb-target-" + t} onClick={() => set({ target: t, rounds: 0 })}>
            {t === 100 ? "打到 100" : "打到 50"}
          </button>
        ))}
        <button className={"cb-btn cb-chip" + (r.rounds ? " on" : "")} disabled={!host} aria-pressed={!!r.rounds} data-testid="cb-rounds-4" onClick={() => set({ rounds: 4 })}>固定 4 局</button>
      </div>
      <div className="cb-seg" role="group" aria-label="喊错罚多少分">
        <span className="cb-set-label">喊错</span>
        {([5, 10, 20, 25] as const).map((x) => (
          <button key={x} className={"cb-btn cb-chip" + (r.penalty === x ? " on" : "")} disabled={!host} aria-pressed={r.penalty === x} data-testid={"cb-penalty-" + x} onClick={() => set({ penalty: x })}>
            +{x}{x === 10 ? "（官方）" : ""}
          </button>
        ))}
      </div>
      <div className="cb-switches">
        {RULE_ITEMS.map((it) => {
          const on = r[it.key];
          const note = off(it.key);
          return (
            <button key={it.key} className={"cb-switch" + (on ? " on" : "") + (note && on ? " idle" : "")} disabled={!host} aria-pressed={on} data-testid={"cb-set-" + it.key} onClick={() => set({ [it.key]: !on })}>
              <span className="cb-knob" aria-hidden="true" />
              <span className="cb-switch-text"><b>{it.name}<small>{it.from}</small></b><small>{note && on ? note : it.hint}</small></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const endText = (r: CBRules) => (r.rounds ? `固定 ${r.rounds} 局` : `打到 ${r.target} 分`);

function RulesModal({ rules, players, onClose }: { rules: CBRules; players: number; onClose: () => void }) {
  const r = effectiveRules(rules, Math.max(MIN_PLAYERS, players));
  return (
    <div className="cb-modal" role="dialog" aria-label="卡波规则" onClick={onClose}>
      <div className="cb-modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>卡波规则</h3>
        <p className="cb-hint">按官方第二版；本房间：{r.expert ? "记忆版" : "明牌简单版"} · {endText(r)} · 喊错 +{r.penalty}{r.snap ? " · 抢拍" : ""}{r.snapOthers ? " · 拍别人的牌" : ""}{r.snapTwo ? " · 拍错罚 2 张" : ""}{r.swapAny ? " · 两个对手互换" : ""}{r.six ? " · 两人 6 张" : ""}{r.lockCaller ? " · 喊停锁牌" : ""}{r.tieLoses ? " · 平局喊的人输" : ""}</p>
        <ul>
          <li><b>牌</b>：52 张，点数 0–13。0 和 13 各 2 张，1–12 各 4 张。{MIN_PLAYERS}–{MAX_PLAYERS} 人。</li>
          <li><b>开局</b>：每人 {handSize(r)} 张扣着排成一行，自己偷看其中 {lookCount(r)} 张，之后不能再看。牌的位置不能动。</li>
          <li><b>轮到你，三选一</b>：① 摸牌堆一张，换掉自己一张（换下来的亮出放进弃牌堆），或者直接弃掉；② 拿弃牌堆顶那张换掉自己一张{r.expert ? "（拿来的牌也扣着放，大家只能靠记）" : "（拿来的牌明着放，大家都看得见）"}；③ 喊 Cabo。</li>
          <li><b>一次换多张</b>：可以拿一张新牌同时换掉自己几张同点数的牌。点数全相同就都弃掉，手里牌变少；不全相同就{r.expert ? "亮给大家看一眼再扣回原位" : "翻开放回原位"}，新牌放到最右边；试了 3 张以上还要罚摸一张扣着放。</li>
          <li><b>技能</b>（只有从牌堆摸到、直接弃掉时才能用，可以不用）：7、8 {POWER_HINT.peek}；9、10 {POWER_HINT.spy}；11、12 {r.swapAny ? "换桌上任意两个人各一张牌，都不看" : "拿自己一张和别人一张互换，都不看"}。</li>
          <li><b>喊 Cabo</b>：代替这一回合。其他人各再走一回合，然后全部翻开。牌堆摸完也立刻结束这一局。</li>
          <li><b>计分</b>：每人记手里点数之和。喊的人最低{r.tieLoses ? "（必须严格最低，平局算输）" : "（平局也算）"}记 0 分，不是最低要加 {r.penalty} 分。{r.lockCaller ? "喊了之后他的牌锁住，别人不能换走。" : ""}</li>
          <li><b>神风</b>：一局结束时手里正好是两张 12 和两张 13，自己记 0，其他人各记 {KAMIKAZE_SCORE} 分。</li>
          <li><b>整场</b>：分数累加，{r.rounds ? `固定打 ${r.rounds} 局，打完总分最低的人赢。` : `${r.target === 100 ? "正好 100 分降到 50（每人一次），" : ""}有人超过 ${r.target} 分结束，总分最低的人赢。`}下一局由本局分最低的人先手。</li>
          {r.snap && <li><b>抢拍</b>：有牌进了弃牌堆，任何人都可以把自己一张同点数的牌拍上去，只算最快的那个，拍掉的牌不用补。拍错要{r.expert ? "亮一下再扣回去" : "翻开放回"}，再罚摸{r.snapTwo ? "两" : "一"}张扣着放。{r.snapOthers ? "记得别人哪张牌和它同点，也可以替他拍掉：先点他那张，再点自己一张补给他（扣着放）；拍错就是他那张翻开，你自己罚牌。" : ""}拍牌时间约 {SNAP_MS / 1000} 秒，期间下一位先等等。</li>}
          <li>手里一张牌都没有时，轮到你会自动喊 Cabo。</li>
        </ul>
        <button className="cb-btn cb-primary" onClick={onClose}>知道了</button>
      </div>
    </div>
  );
}

/* ---------- 对局 ---------- */

function useNow(now: () => number, on: boolean) {
  const [t, setT] = useState(now());
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setT(now()), 200);
    return () => clearInterval(id);
  }, [on]);
  return on ? t : now();
}

const nm = (v: CBView, i: number, me: number) => (i === me ? "你" : v.players[i].name);
const ord = (i: number) => `第 ${i + 1} 张`;

function describe(e: CBEvent, v: CBView, me: number): string {
  const w = (i: number) => nm(v, i, me);
  switch (e.t) {
    case "round": return `第 ${e.round} 局开始，${w(e.by)}先手`;
    case "draw": return e.from === "deck" ? `${w(e.by)}摸了一张牌` : `${w(e.by)}拿走了弃牌堆的 ${e.v}`;
    case "replace":
      if (!e.ok) return `${w(e.by)}想一次换掉 ${e.idx.length} 张，可点数不一样（${e.out.join("、")}），翻开放回去了${e.penalty ? "，还罚了一张" : ""}`;
      return e.idx.length > 1 ? `${w(e.by)}一次换掉 ${e.idx.length} 张 ${e.out[0]}！` : `${w(e.by)}换掉${ord(e.idx[0])}，弃出 ${e.out[0]}`;
    case "discard": return `${w(e.by)}弃掉 ${e.v}${e.power ? `，发动${POWER_NAME[e.power]}` : ""}`;
    case "peek": return `${w(e.by)}偷看了自己的${ord(e.at.idx)}`;
    case "spy": return `${w(e.by)}偷看了${w(e.at.owner)}的${ord(e.at.idx)}`;
    case "swap": {
      const o = (i: number) => (i === e.by && i !== me ? "自己" : w(i));
      return `${w(e.by)}把${o(e.a.owner)}的${ord(e.a.idx)}和${o(e.b.owner)}的${ord(e.b.idx)}换了`;
    }
    case "skip": return `${w(e.by)}没用技能`;
    case "call": return e.auto ? `${w(e.by)}手里没牌了，自动喊 Cabo` : `${w(e.by)}喊了 Cabo！其他人各再走一回合`;
    case "snap": {
      const pen = `罚摸${(e.penalties ?? (e.penalty ? 1 : 0)) === 2 ? "两" : "一"}张`;
      if (e.owner !== undefined && e.owner !== e.by) return e.ok ? `${w(e.by)}替${w(e.owner)}拍掉一张 ${e.v}，塞给他一张牌` : `${w(e.by)}拍${w(e.owner)}的牌拍错了（${e.v}），${pen}`;
      return e.ok ? `${w(e.by)}抢拍成功，拍掉一张 ${e.v}` : `${w(e.by)}拍错了（${e.v}），${pen}`;
    }
  }
}

/** 某个事件牵涉到的牌位置 */
function touched(e: CBEvent | undefined): { pos: Pos[]; kind: string } {
  if (!e) return { pos: [], kind: "" };
  if (e.t === "replace") return { pos: e.ok ? [{ owner: e.by, idx: e.idx[0] }] : e.idx.map((idx) => ({ owner: e.by, idx })), kind: e.ok ? "in" : "bad" };
  if (e.t === "peek" || e.t === "spy") return { pos: [e.at], kind: "look" };
  if (e.t === "swap") return { pos: [e.a, e.b], kind: "swap" };
  if (e.t === "snap" && !e.ok) return { pos: [{ owner: e.by, idx: e.idx }], kind: "bad" };
  return { pos: [], kind: "" };
}

type Pick = { mode: "replace" | "look" | "peek" | "spy" | "swap" | "snap" | null; max: number };

function Game({ net, snap, party }: { net: Net; snap: CBRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const me = snap.seats.indexOf(snap.mySeat ?? "");
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<Pos[]>([]);
  const [rules, setRules] = useState(false);
  const [sound, setSound] = useState(soundOn());
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [afkTarget, setAfkTarget] = useState<number | null>(null);
  const [afkBusy, setAfkBusy] = useState(false);
  const seen = useRef(v.log.at(-1)?.seq ?? 0);
  const [menu, setMenu] = useState(false);
  const [call, setCall] = useState<{ who: string; key: number } | null>(null);
  useEffect(() => { if (!call) return; const id = setTimeout(() => setCall(null), reducedMotion() ? 1500 : 2500); return () => clearTimeout(id); }, [call?.key]);
  // 换牌失败、拍错：点数亮给全桌看一眼再扣回去
  const [flash, setFlash] = useState<Record<number, number>>({});
  const showAll = (owner: number, idx: number[], vals: number[]) => {
    const ids: Record<number, number> = {};
    idx.forEach((i, k) => { const c = v.players[owner].row[i]; if (c) ids[c.id] = vals[k]; });
    setTimeout(() => { cbSound("miss"); setFlash(ids); }, 250);
    setTimeout(() => setFlash({}), 250 + FLASH_MS);
  };
  const root = useRef<HTMLDivElement>(null);
  const table = useRef<TableShot | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const splash = useRef<Splash | null>(null);
  useEffect(() => {
    const p = canvas.current ? new Splash(canvas.current) : null;
    splash.current = p;
    return () => { p?.stop(); splash.current = null; };
  }, []);
  // 牌的位置/点数变了：发牌、摸牌飞入、弃牌飞出、换位、翻面都在这里播
  const lastSeq = useRef(v.log.at(-1)?.seq ?? 0);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const before = table.current;
    const news = v.log.filter((e) => e.seq > lastSeq.current);
    if (news.length) letGo(el);
    lastSeq.current = v.log.at(-1)?.seq ?? lastSeq.current;
    const refit = fitTable(el, (v.rules.snap ? 44 : 0) + (snap.vote ? 58 : 0));
    animateTable(el, before, refit, {
      deal: (_, delay) => setTimeout(() => cbSound("deal"), delay),
      land: ({ zone, x, y, w }) => {
        if (zone === "discard") { cbSound("splash"); splash.current?.ring(x, y, w * 0.8); splash.current?.ring(x, y, w * 1.05, "#bfeee6", 110); splash.current?.burst(x, y, { n: 12, colors: ["#e9fbff", "#8fe0d6", "#ffffff"], speed: 240, width: w, size: 5 }); }
        else if (zone.startsWith("seat")) { cbSound("place"); if (zone === el.dataset.me) splash.current?.burst(x, y + w * 0.7, { n: 9, colors: ["#ffe2a3", "#f7cd86"], kind: "sand", speed: 130, spread: 2.6, width: w, size: 5, life: 460 }); }
      },
    });
    const shot = snapshotTable(el);
    // 一次弃掉好几张：压在下面的那几张也看得见飞过去
    for (const e of news) if (e.t === "replace" && e.ok && e.idx.length > 1 && before) {
      const from = [...before.cards.values()].filter((c) => c.zone === "seat-" + e.by), to = [...shot.cards.values()].find((c) => c.zone === "discard");
      if (to) e.idx.slice(0, -1).forEach((i, k) => { if (from[i]) ghostCard(el, e.out[k], from[i].box, to.box, k * 90); });
    }
    table.current = shot;
  });
  // 屏幕转向、窗口拉伸：重新铺满
  const [, setVp] = useState(0);
  useEffect(() => {
    const on = () => setVp((x) => x + 1);
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  const now = useNow(net.now, !!(v.snap && !v.snap.done));
  const [pend, setPend] = useState<string | null>(null);
  const send = async (b: Body) => {
    if (busy) return "上一步还没走完，稍等一下";
    setBusy(true);
    setPend(b.type);
    const err = await net.send({ ...b, version: snap.version } as CBClientCommand);
    setBusy(false);
    setPend(null);
    if (err) { toast(err, "warn"); cbSound("miss"); }
    return err;
  };
  // 回合/阶段变了就清掉选择
  useEffect(() => setSel([]), [v.phase, v.turn, v.round, v.log.at(-1)?.seq, v.players[me]?.looked]);

  // 新事件：音效、提示
  useEffect(() => {
    const fresh = v.log.filter((e) => e.seq > seen.current);
    seen.current = v.log.at(-1)?.seq ?? seen.current;
    const el = root.current;
    const at = (sel: string) => { const b = el?.querySelector(sel)?.getBoundingClientRect(); return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width } : null; };
    for (const e of fresh) {
      if (e.t === "draw") cbSound("draw");
      else if (e.t === "replace" && !e.ok) showAll(e.by, e.idx, e.out);
      else if (e.t === "discard" && e.power) {
        const color = { peek: "#ffd766", spy: "#8be3d2", swap: "#ff9d80" }[e.power];
        setTimeout(() => { const p = at(".cb-pile.out .cb-card"); cbSound("power"); if (p) splash.current?.burst(p.x, p.y, { n: 16, colors: [color, "#fffaf0"], kind: "spark", speed: 260, g: 120, size: 7, life: 760 }); }, 420);
      } else if (e.t === "swap") cbSound("swap");
      else if (e.t === "peek" || e.t === "spy") { if (e.by === me) cbSound("flip"); }
      else if (e.t === "snap") {
        cbSound(e.ok ? "snap" : "miss");
        if (e.ok) { const p = at(".cb-pile.out .cb-card"); if (p) { splash.current?.ring(p.x, p.y, p.w * 1.4, "#ffd766"); splash.current?.burst(p.x, p.y, { n: 22, colors: ["#ffd766", "#ff8a5c", "#fffaf0"], kind: "spark", speed: 340, g: 200, size: 8 }); } }
        else showAll(e.owner ?? e.by, [e.idx], [e.v]);
      } else if (e.t === "call") {
        cbSound("call");
        // 喊 Cabo 时整桌晃一下（用户要求保留），等浪打到桌上再晃
        setTimeout(() => { const el = root.current; if (!el) return; el.classList.remove("cb-quake"); void el.offsetWidth; el.classList.add("cb-quake"); setTimeout(() => el.classList.remove("cb-quake"), 420); }, 620);
        setTimeout(() => cbSound("wave"), 260);
        setTimeout(() => splash.current?.burst(innerWidth / 2, innerHeight * 0.4, { n: 60, colors: ["#ffffff", "#cfeffb", "#8fc6f0"], speed: 520, spread: 2.6, width: innerWidth * 0.9, size: 8, life: 1100 }), 620);
        setCall({ who: e.by === me ? "你" : v.players[e.by].name, key: e.seq });
      }
      if (e.t === "replace" && !e.ok && e.by === me) toast(v.rules.expert ? `点数不一样，大家看了一眼又扣回去了${e.idx.length >= 3 ? "，还罚了一张" : ""}` : `点数不一样，翻开放回了${e.idx.length >= 3 ? "，还罚了一张" : ""}`, "warn", 2200);
      if (e.t === "snap" && e.by === me) { if (e.ok) { feel("win", { sound: false }); setBanner({ text: "拍中了！", key: e.seq }); } else toast(`拍错了，罚摸${e.penalties === 2 ? "两" : "一"}张`, "warn", 1800); }
      if (e.t === "snap" && e.ok && e.owner === me && e.by !== me) toast(`${v.players[e.by].name}替你拍掉了第 ${e.idx + 1} 张，塞给你一张不知道的牌`, "warn", 2400);
      if (e.t === "swap" && (e.a.owner === me || e.b.owner === me) && e.by !== me) toast(`${v.players[e.by].name}换走了你的${ord(e.a.owner === me ? e.a.idx : e.b.idx)}！`, "warn", 2200);
      if (e.t === "spy" && e.at.owner === me && e.by !== me) toast(`${v.players[e.by].name}偷看了你的${ord(e.at.idx)}`, "info", 1800);
    }
  }, [v.log.at(-1)?.seq]);
  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), 1600);
    return () => clearTimeout(id);
  }, [banner?.key]);

  const myTurn = v.turn === me && (v.phase === "TURN" || v.phase === "DRAWN" || v.phase === "POWER" || v.phase === "REVEAL");
  const mine = v.players[me];
  const looking = v.phase === "LOOK" && mine && !mine.ready;
  const snapOpen = !!(v.rules.snap && v.snap && !v.snap.done && v.phase === "TURN");
  const [aim, setAim] = useState<Pos | null>(null);
  useEffect(() => { if (!snapOpen) setAim(null); }, [snapOpen, v.snap?.at]);
  const gateLeft = snapOpen ? Math.max(0, v.snap!.at + SNAP_MS - now) : 0;
  const finishedRound = v.phase === "ROUND_END" || v.phase === "FINISHED";
  // 一局结束先在桌上一家家翻牌，喊 Cabo 的人留到最后，再弹结算（刷新进来的直接看结算）
  const [shown, setShown] = useState(finishedRound ? 99 : 0);
  const [verdict, setVerdict] = useState(finishedRound);
  const [sheetReady, setSheetReady] = useState(finishedRound);
  const caller = v.caller;
  const showOrder: string[] = [];
  if (finishedRound) {
    const n = v.players.length, first = caller ?? v.start;
    for (let k = 1; k <= n; k++) { const o = (first + k) % n; v.players[o].row.forEach((_, i) => showOrder.push(o + "-" + i)); }
  }
  const isShown = (o: number, i: number) => !finishedRound || showOrder.indexOf(o + "-" + i) < shown;
  useEffect(() => {
    if (!finishedRound) { setSheetReady(false); setVerdict(false); setShown(0); return; }
    if (sheetReady) return;
    const res = v.results.at(-1), total = showOrder.length, step = showStep(total), ids: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, f: () => void) => ids.push(setTimeout(f, ms));
    later(300, () => cbSound("sun"));
    for (let k = 1; k <= total; k++) later(SHOW_WAIT + k * step, () => { setShown(k); cbSound("flip"); });
    const end = SHOW_WAIT + total * step + SHOW_VERDICT;
    later(end, () => {
      setVerdict(true);
      if (!res) return;
      const best = Math.min(...res.scores), who = res.kamikaze ?? (caller !== null ? caller : res.scores.indexOf(best));
      const good = res.kamikaze !== null || caller === null || res.scores[caller] === 0;
      cbSound(good ? "win" : "lose");
      const b = root.current?.querySelector(who === me ? ".cb-me" : `.cb-opp[data-seat="${who}"]`)?.getBoundingClientRect();
      if (b && good) for (const d of [0, 260]) later(d, () => splash.current?.burst(b.left + b.width / 2, b.top + b.height * 0.5, { n: 34, colors: ["#ffd766", "#ff8a5c", "#8be3d2", "#fffaf0"], kind: d ? "leaf" : "spark", speed: 420, g: 420, size: 8, width: b.width * 0.7, life: 1300 }));
      if (b && !good) splash.current?.burst(b.left + b.width / 2, b.top, { n: 40, colors: ["#ffffff", "#9fd2f2", "#5aa3dc"], speed: 340, spread: 2.4, width: b.width, size: 8, life: 1000 });
    });
    later(end + SHOW_HOLD, () => setSheetReady(true));
    return () => ids.forEach(clearTimeout);
  }, [v.phase, v.round]);
  const sumOf = (o: number) => v.players[o].row.reduce((t, x, i) => t + (isShown(o, i) ? x.v ?? 0 : 0), 0);
  const sumOn = (o: number) => finishedRound && v.players[o].row.length > 0 && isShown(o, 0);
  /** 亮牌演完之前先显示上一局的总分，不提前剧透 */
  const totalOf = (o: number) => (finishedRound && !verdict ? v.results.at(-2)?.totals[o] ?? 0 : v.players[o].total);
  const mark = (o: number) => {
    const res = v.results.at(-1);
    if (!finishedRound || !verdict || !res) return null;
    const t = res.kamikaze === o ? "神风！" : res.kamikaze !== null ? `+${KAMIKAZE_SCORE}` : res.caller === o ? (res.scores[o] === 0 ? "喊中了！记 0" : `喊早了 +${v.rules.penalty}`) : "";
    return t ? <em className={"cb-verdict" + (res.scores[o] === 0 ? " ok" : " bad")}>{t}</em> : null;
  };
  const dock = useRef<HTMLDivElement>(null);
  useTurnAlert(!!((myTurn && v.phase === "TURN") || (looking && !mine.looked)), { sound: false, bannerRef: dock });
  useEffect(() => { if (v.phase === "TURN" && v.turn === me) cbSound("tick"); }, [v.phase, v.turn]);

  // 现在点牌是在做什么
  const pick: Pick = (() => {
    if (looking && !mine.looked) return { mode: "look", max: lookCount(v.rules) };
    if (v.turn === me && v.phase === "DRAWN") return { mode: "replace", max: 99 };
    if (v.turn === me && v.phase === "POWER") return { mode: v.power === "peek" ? "peek" : v.power === "spy" ? "spy" : "swap", max: v.power === "swap" ? 2 : 1 };
    if (snapOpen) return { mode: "snap", max: 1 };
    return { mode: null, max: 0 };
  })();
  const locked = (o: number) => v.rules.lockCaller && v.caller === o && o !== me;
  const canPick = (p: Pos) => {
    switch (pick.mode) {
      case "snap": return p.owner === me || (v.rules.snapOthers && !locked(p.owner) && mine.row.length > 0);
      case "look": case "replace": case "peek": return p.owner === me;
      case "spy": return p.owner !== me;
      case "swap": {
        // 标准规则：只能自己↔别人；两对手互换开关打开后，任意两个不同玩家都行
        if (locked(p.owner)) return false;
        const other = sel.find((x) => x.owner !== p.owner);
        if (!other) return true;
        return v.rules.swapAny || other.owner === me || p.owner === me;
      }
      default: return false;
    }
  };
  const tap = (p: Pos) => {
    if (busy || !pick.mode) return;
    if (pick.mode === "snap") {
      
      // 拍别人的牌：先点他那张，再点自己一张补给他
      if (p.owner !== me) { setAim((cur) => (cur && cur.owner === p.owner && cur.idx === p.idx ? null : p)); return; }
      if (aim) { const t = aim; setAim(null); void send({ type: "SNAP", owner: t.owner, idx: t.idx, give: p.idx }); return; }
      void send({ type: "SNAP", idx: p.idx });
      return;
    }
    if (pick.mode === "peek") { void send({ type: "PEEK", idx: p.idx }); return; }
    if (pick.mode === "spy") { void send({ type: "SPY", owner: p.owner, idx: p.idx }); return; }
    
    cbSound("pick");
    setSel((cur) => {
      const has = cur.some((x) => x.owner === p.owner && x.idx === p.idx);
      if (has) return cur.filter((x) => !(x.owner === p.owner && x.idx === p.idx));
      if (pick.mode === "swap") {
        // 同一个人的牌只能选一张：换成新点的这张
        const rest = cur.filter((x) => x.owner !== p.owner);
        return [...rest, p].slice(-2);
      }
      if (cur.length >= pick.max) return [...cur.slice(1), p];
      return [...cur, p];
    });
  };
  const turnName = v.players[v.turn]?.name ?? "";
  const isSel = (p: Pos) => sel.some((x) => x.owner === p.owner && x.idx === p.idx) || (!!aim && aim.owner === p.owner && aim.idx === p.idx);
  // 点了现在不能点的牌：轻轻抖一下，告诉他现在该干嘛
  const denyAt = useRef(0);
  const deny = (p: Pos) => (el: HTMLElement) => {
    if (finishedRound) return;
    const t = Date.now();
    if (t - denyAt.current < 1500) return;
    denyAt.current = t;
    let msg = "";
    if (v.phase === "LOOK") msg = mine.looked ? "看过了，点「记住了」继续" : "只能看自己的牌";
    else if (pick.mode === "spy") msg = "侦察要点别人的牌";
    else if (pick.mode === "peek" || pick.mode === "replace" || pick.mode === "look") msg = "这一步只能点自己的牌";
    else if (pick.mode === "swap") msg = v.rules.swapAny ? "要选两个不同玩家的牌" : "要一张自己的、一张别人的";
    else if (v.turn === me && v.phase === "TURN") msg = gateLeft > 0 ? "等抢拍结束再摸牌" : "先摸牌或拿弃牌";
    else if (p.owner === me) msg = v.rules.snap ? `还没轮到你，有人弃牌时才能抢拍` : `还没轮到你，现在是${turnName}`;
    else msg = `现在是${turnName}的回合`;
    toast(msg, "info", 1400);
  };
  const last = v.log.at(-1);
  const hit = touched(last);
  const hlOf = (p: Pos) => (hit.pos.some((x) => x.owner === p.owner && x.idx === p.idx) ? hit.kind : undefined);

  // 这几行要放在下面提前返回结算页之前，不然进结算页时 React 会报钩子数量不对
  const rulesNow = useRef<DropRules>(null!);
  const playing = !(v.phase === "FINISHED" && sheetReady);
  useEffect(() => (playing && root.current ? bindDrag(root.current, () => rulesNow.current) : undefined), [playing]);
  if (v.phase === "FINISHED" && v.results.length && sheetReady) return <Final net={net} snap={snap} party={party} me={me} />;

  // 显示某张牌：能看到的点数
  const valueAt = (owner: number, idx: number, s: ViewSlot): number | null => {
    if (s.v !== null) return finishedRound && !s.up ? s.v : isShown(owner, idx) ? s.v : null;
    if (flash[s.id] !== undefined) return flash[s.id];
    if (owner === me) {
      const pk = v.peek.find((x) => x.idx === idx);
      if (pk) return pk.v;
    }
    if (v.reveal && v.reveal.at.owner === owner && v.reveal.at.idx === idx) return v.reveal.v;
    return null;
  };
  const tagAt = (owner: number, idx: number, s: ViewSlot) => {
    if (s.v !== null && s.up && !finishedRound) return "明";
    if (flash[s.id] !== undefined) return "亮一下";
    if (owner === me && v.peek.some((x) => x.idx === idx)) return "记住";
    if (v.reveal && v.reveal.at.owner === owner && v.reveal.at.idx === idx) return "只有你看得到";
    return undefined;
  };

  // 状态与按钮
  let status: React.ReactNode = null;
  let actions: React.ReactNode = null;
  const drawnV = v.drawn?.v ?? null;
  if (v.phase === "LOOK") {
    if (!mine.looked) {
      status = <>先偷看自己 <b>{lookCount(v.rules)}</b> 张牌，记住它们</>;
      actions = <button className="cb-btn cb-primary" data-testid="cb-look" disabled={sel.length !== lookCount(v.rules) || busy} onClick={() => { cbSound("flip"); void send({ type: "LOOK", idx: sel.map((x) => x.idx) }); }}>{sel.length === lookCount(v.rules) ? `看这 ${sel.length} 张` : `点自己 ${lookCount(v.rules)} 张牌（已选 ${sel.length}）`}</button>;
    } else if (!mine.ready) {
      status = <>记好了吗？点「记住了」后就看不到了</>;
      actions = <button className="cb-btn cb-primary" data-testid="cb-ready" disabled={busy} onClick={() => send({ type: "READY" })}>记住了</button>;
    } else {
      const wait = v.players.filter((p) => !p.ready).map((p) => p.name);
      status = <>等{wait.join("、")}看牌…</>;
    }
  } else if (v.phase === "TURN") {
    const lastRound = v.caller !== null ? <span className="cb-last">最后一圈</span> : null;
    if (v.turn === me) {
      status = gateLeft > 0 ? <>大家正在抢拍… <b>{Math.ceil(gateLeft / 1000)}</b></> : <>{lastRound}轮到你：摸牌、拿弃牌，或者喊 Cabo</>;
      const top = v.discard.at(-1);
      actions = (
        <div className="cb-dock-row three">
          <button className="cb-btn cb-primary" data-testid="cb-draw" disabled={busy || gateLeft > 0} onClick={() => send({ type: "DRAW" })}>摸牌</button>
          <button className="cb-btn" data-testid="cb-take" disabled={busy || gateLeft > 0 || top === undefined || !mine.row.length} onClick={() => send({ type: "TAKE" })}>拿弃牌{top !== undefined ? ` ${top}` : ""}</button>
          <button className="cb-btn cb-call" data-testid="cb-call" disabled={busy || gateLeft > 0 || v.caller !== null} onClick={() => send({ type: "CALL" })}>喊 Cabo</button>
        </div>
      );
    } else {
      status = <>{lastRound}轮到 <b>{turnName}</b>{snapOpen ? "，大家可以抢拍" : ""}</>;
    }
  } else if (v.phase === "DRAWN") {
    if (v.turn === me) {
      const fromDeck = v.drawn?.from === "deck";
      const p = drawnV !== null ? powerOf(drawnV) : null;
      const vals = sel.map((x) => valueAt(me, x.idx, mine.row[x.idx]));
      status = fromDeck ? <>摸到 <b>{drawnV}</b>：点或拖到要换的牌，同点数可多选</> : <>拿了 <b>{drawnV}</b>：点自己的牌换掉，同点数可多选</>;
      actions = (
        <div className="cb-dock-row">
          {fromDeck && <button className="cb-btn" data-testid="cb-discard" disabled={busy} onClick={() => send({ type: "DISCARD" })}>{p ? `弃掉并${POWER_NAME[p]}` : "弃掉"}</button>}
          <button className="cb-btn cb-primary" data-testid="cb-replace" disabled={busy || !sel.length} onClick={() => send({ type: "REPLACE", idx: sel.map((x) => x.idx) })}>
            {!sel.length ? "先点要换掉的牌" : sel.length === 1 ? "换掉这张" : `一次换掉 ${sel.length} 张${vals.some((x) => x === null) ? "（赌一把）" : ""}`}
          </button>
        </div>
      );
    } else status = <><b>{turnName}</b>{v.drawn?.from === "deck" ? "摸了一张牌，在想…" : `拿了弃牌 ${drawnV}，在想换哪张…`}</>;
  } else if (v.phase === "POWER") {
    if (v.turn === me) {
      const pw = v.power!;
      const swapReady = sel.length === 2 && sel[0].owner !== sel[1].owner && (v.rules.swapAny || sel.some((x) => x.owner === me));
      status = pw === "peek" ? <>偷看：点自己一张牌</> : pw === "spy" ? <>侦察：点别人一张牌</> : <>交换：{v.rules.swapAny ? "点两个不同玩家的各一张牌" : "点自己一张和别人一张"}，都不会翻开</>;
      actions = (
        <div className="cb-dock-row">
          <button className="cb-btn" data-testid="cb-skip" disabled={busy} onClick={() => send({ type: "SKIP" })}>不用了</button>
          {pw === "swap" && <button className="cb-btn cb-primary" data-testid="cb-swap" disabled={busy || !swapReady} onClick={() => send({ type: "SWAP", a: sel[0], b: sel[1] })}>{swapReady ? "交换" : `已选 ${sel.length}/2`}</button>}
        </div>
      );
    } else status = <><b>{turnName}</b>正在{POWER_NAME[v.power!]}…</>;
  } else if (v.phase === "REVEAL") {
    if (v.turn === me && v.reveal) {
      status = <>{v.reveal.at.owner === me ? "你的" : `${v.players[v.reveal.at.owner].name}的`}{ord(v.reveal.at.idx)}是 <b>{v.reveal.v}</b>，记住它</>;
      actions = <button className="cb-btn cb-primary" data-testid="cb-done" disabled={busy} onClick={() => send({ type: "DONE" })}>看好了</button>;
    } else status = <><b>{turnName}</b>正在偷看…</>;
  } else if (v.phase === "ROUND_END") {
    status = verdict ? <>看清大家的牌，马上结算…</> : <>第 {v.round} 局结束，天亮了，亮牌！</>;
  }

  const canDraw = v.turn === me && v.phase === "TURN" && gateLeft <= 0 && !busy;
  const order = v.players.map((_, i) => i).filter((i) => i !== me);
  // 从自己下家开始排对手
  order.sort((a, b) => ((a - me + v.players.length) % v.players.length) - ((b - me + v.players.length) % v.players.length));
  const result = v.results.at(-1);
  const isHost = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const vote = snap.vote;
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

  const idxOf = (x: string) => { const [, o, i] = x.split(":"); return { owner: +o, idx: +i }; };
  rulesNow.current = {
    targets: (src) => {
      if (busy) return [];
      const own = mine.row.map((_, i) => `card:${me}:${i}`);
      if (src === "drawn") return v.phase === "DRAWN" && v.turn === me ? [...own, ...(v.drawn?.from === "deck" ? ["out"] : [])] : [];
      const p = idxOf(src);
      if (pick.mode === "replace") return p.owner === me ? ["drawn", "out"] : [];
      if (pick.mode === "swap") return canPick(p) ? v.players.flatMap((x, o) => (o === p.owner || locked(o) || !(v.rules.swapAny || o === me || p.owner === me) ? [] : x.row.map((_, i) => `card:${o}:${i}`))) : [];
      if (pick.mode === "snap") return p.owner === me && !aim ? ["out"] : [];
      return [];
    },
    start: () => cbSound("draw"),
    hover: () => cbSound("pick"),
    drop: (src, to) => {
      if (src === "drawn") {
        if (to === "out") return send({ type: "DISCARD" });
        const i = idxOf(to).idx, many = sel.map((x) => x.idx);
        return send({ type: "REPLACE", idx: many.includes(i) ? many : [i] });
      }
      const p = idxOf(src);
      if (pick.mode === "swap") return send({ type: "SWAP", a: p, b: idxOf(to) });
      if (pick.mode === "snap") return send({ type: "SNAP", idx: p.idx });
      const many = sel.map((x) => x.idx);
      return send({ type: "REPLACE", idx: many.includes(p.idx) ? many : [p.idx] });
    },
  };
  const canDrag = (p: Pos) => !busy && !!pick.mode && (pick.mode === "replace" ? p.owner === me : pick.mode === "swap" ? canPick(p) : pick.mode === "snap" ? p.owner === me && !aim : false);
  const mood: Mood = finishedRound ? "dawn" : v.caller !== null ? "last" : "night";
  const lit = finishedRound ? (caller !== null && shown >= showOrder.length ? caller : null) : v.phase === "LOOK" ? null : v.turn;
  const litAt = lit === null ? undefined : lit === me ? ".cb-me .cb-row" : `.cb-opp[data-seat="${lit}"]`;
  const spot = v.phase === "REVEAL" && last && (last.t === "peek" || last.t === "spy") ? last.at : null;
  const order1 = order.indexOf(v.turn);
  const crabLook = v.turn === me ? 90 : order.length <= 1 ? -90 : -160 + (140 * order1) / (order.length - 1);

  return (<>
    <Island mood={mood} target={litAt} shore=".cb-me" spin={call?.key ?? 0} />
    <div className={"cb-game n" + v.players.length + (finishedRound ? " over" : "") + (pick.mode ? " pick-" + (pick.mode === "spy" ? "other" : pick.mode === "swap" || (pick.mode === "snap" && v.rules.snapOthers) ? "any" : "own") : "")} ref={root} data-testid="cb-game" data-round={v.round} data-seats={v.players.length} data-me={"seat-" + me} data-deal={v.phase === "LOOK" && !mine.looked ? "1" : undefined}>
      <div className="cb-top-wrap">
        <header className="cb-top">
          <div className="cb-top-info"><b>第 {v.round} 局</b><small>{v.rules.expert ? "" : "明牌 · "}{v.rules.rounds ? `共 ${v.rules.rounds} 局` : `打到 ${v.rules.target} 分`}{v.rules.snap ? " · 抢拍" : ""}</small></div>
          <button className="cb-btn cb-mini cb-menu" aria-expanded={menu} data-testid="cb-menu" onClick={() => setMenu((x) => !x)}>{menu ? "收起" : "菜单"}</button>
          <div className={"cb-top-tools" + (menu ? " open" : "")} onClick={() => setMenu(false)}>
            <button className="cb-btn cb-mini" onClick={() => setShowLog(true)}>记录</button>
            <button className="cb-btn cb-mini" onClick={() => setRules(true)}>规则</button>
            <button className="cb-btn cb-mini" aria-pressed={sound} onClick={() => { const on = !sound; setSound(on); setSoundOn(on); }}>{sound ? "音效开" : "音效关"}</button>
          </div>
        </header>
        {vote && (
          <div className="cb-vote" data-testid="cb-vote" role="status">
            {vote.target === me ? (
              <>
                <span className="cb-vote-msg">大家觉得你可能挂机了…</span>
                <button className="cb-btn cb-mini cb-primary" data-testid="cb-vote-here" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>我还在！</button>
              </>
            ) : (
              <>
                <span className="cb-vote-msg">
                  {v.players[vote.by]?.name} 发起投票：让人机接替 {v.players[vote.target]?.name}（{vote.yes.length}/{vote.need}）
                </span>
                <div className="cb-vote-acts">
                  {vote.by === me ? (
                    <button className="cb-btn cb-mini" data-testid="cb-vote-cancel" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>撤回</button>
                  ) : vote.yes.includes(me) ? (
                    <button className="cb-btn cb-mini" data-testid="cb-vote-no" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>改为不同意</button>
                  ) : (
                    <button className="cb-btn cb-mini cb-primary" data-testid="cb-vote-yes" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_KICK", seat: vote.target })}>同意</button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <section className={"cb-opps k" + order.length}>
        {order.map((i) => {
          const p = v.players[i];
          const rp = snap.players.find((x) => x.playerId === snap.seats[i]);
          const auto = rp?.auto;
          const isTakenOver = !!rp?.bot && !rp.name.startsWith("人机") && !rp.name.startsWith("🤖");
          const isOffline = !rp?.bot && rp && !rp.connected;
          const tappable = !rp?.bot && v.phase !== "FINISHED";
          return (
            <div key={i} className={"cb-opp" + (v.turn === i && !finishedRound && v.phase !== "LOOK" ? " turn" : "") + (v.caller === i ? " called" : "")} data-seat={i} data-zone={"seat-" + i}>
              <div className={"cb-opp-head" + (tappable ? " tappable" : "")} data-testid={tappable ? `cb-opp-head-${i}` : undefined} onClick={tappable ? () => setAfkTarget(i) : undefined}>
                <span className="cb-name">{p.name}</span>
                {v.caller === i && <em className="cb-badge call">{v.rules.lockCaller ? "Cabo · 锁" : "Cabo"}</em>}
                {isTakenOver && <em className="cb-badge cb-tag-bot">托管</em>}
                {!isTakenOver && isOffline && <em className="cb-badge cb-tag-off">离线</em>}
                {!isTakenOver && !isOffline && auto && <em className="cb-badge">代打</em>}
                {v.phase === "LOOK" && p.ready && <em className="cb-badge ok">看好了</em>}
                {sumOn(i) && <em className="cb-badge cb-sum">牌面 {sumOf(i)}</em>}<span className="cb-score"><RollingNumber value={totalOf(i)} /> 分</span>
              </div>
              <div className="cb-row small">
                {p.row.map((s, idx) => {
                  const pos = { owner: i, idx };
                  const can = canPick(pos) && (pick.mode === "spy" || pick.mode === "swap" || pick.mode === "snap");
                  return <CardView key={s.id} tid={v.round + "-" + s.id} v={valueAt(i, idx, s)} up={s.up} size="sm" sel={isSel(pos)} hl={hlOf(pos)} onClick={can ? () => tap(pos) : undefined} onDeny={can ? undefined : deny(pos)} label={`${p.name}的${ord(idx)}`} tag={tagAt(i, idx, s)} i={idx} eye={(v.phase === "LOOK" && p.openingLook?.includes(idx)) || (!!spot && spot.owner === i && spot.idx === idx && v.turn !== me)} drag={canDrag(pos) ? `card:${i}:${idx}` : undefined} drop={`card:${i}:${idx}`} />;
                })}
                {!p.row.length && <span className="cb-empty">没牌了</span>}
              </div>
              {mark(i)}
            </div>
          );
        })}
      </section>

      <section className="cb-table">
        <Pool mood={mood} />
        <Crab look={crabLook} act={call ? "hide" : verdict ? "cheer" : myTurn ? "wave" : "idle"} />
        <div className="cb-pile" data-zone="deck">
          <span className={"cb-deck" + (pend === "DRAW" ? " lifting" : "") + (v.deck < 10 ? " low" : "")} data-deck="1"><CardView v={null} size="md" label={`牌堆还有 ${v.deck} 张`} onClick={canDraw ? () => { void send({ type: "DRAW" }); } : undefined} /></span>
          <small>{canDraw ? "点我摸牌" : `牌堆 ${v.deck}`}</small>
        </div>
        <div className={"cb-drawn" + (v.drawn ? " on" : "")} data-zone="drawn" data-drop="drawn">
          {v.drawn ? <CardView key={v.drawn.id} tid={v.round + "-" + v.drawn.id} v={drawnV} size="lg" mine={v.turn === me} label={drawnV === null ? `${turnName}摸到的牌` : `${drawnV} 点`} drag={v.turn === me && !busy ? "drawn" : undefined} /> : <span className="cb-drawn-hole" aria-hidden="true" />}
          <small>{v.drawn ? (v.turn === me ? "拖到要换的牌上" : `${turnName}手上`) : ""}</small>
        </div>
        <div className="cb-pile out" data-zone="discard">
          <span className="cb-out" data-drop="out">
            {v.discard.length > 1 && <CardView key="under" v={v.discard.at(-2)!} up size="md" label="压在下面的弃牌" />}
            {v.discard.length ? <CardView key={"top" + (v.topId ?? "")} tid={v.topId !== null ? v.round + "-" + v.topId : undefined} v={v.discard.at(-1)!} up size="md" label={`弃牌堆顶 ${v.discard.at(-1)}`} onClick={canDraw && mine.row.length ? () => { void send({ type: "TAKE" }); } : undefined} /> : <span className="cb-card md hole" />}
          </span>
          <small>{canDraw && mine.row.length && v.discard.length ? `点我拿 ${v.discard.at(-1)}` : "弃牌堆"}</small>
        </div>
      </section>

      <div className="cb-mid">
      <div className="cb-feed" aria-live="polite">
        {v.log.slice(-2).map((e, k, arr) => <p key={e.seq} className={k === arr.length - 1 ? "now" : "old"}>{describe(e, v, me)}</p>)}
      </div>
      {snapOpen && (
        <div className="cb-snapbar" data-testid="cb-snapbar">
          {aim ? <><b>拍{v.players[aim.owner].name}的牌</b>：再点自己一张补给他</> : <><b>抢拍！</b>手里有 <b>{v.snap!.v}</b> 就点它，或拖到弃牌堆拍上去{v.rules.snapOthers ? "，别人的也能拍" : ""}</>}
          <i style={{ ["--left" as string]: `${(gateLeft / SNAP_MS) * 100}%` }} />
        </div>
      )}
      </div>

      <section className={"cb-me" + (myTurn && !finishedRound ? " turn" : "") + (pick.mode ? " picking" : "")} data-seat={me} data-zone={"seat-" + me}>
        <div className="cb-me-head">
          <span className="cb-name">你 · {mine.name}</span>
          {v.caller === me && <em className="cb-badge call">Cabo</em>}
          {sumOn(me) && <em className="cb-badge cb-sum">牌面 {sumOf(me)}</em>}<span className="cb-score"><RollingNumber value={totalOf(me)} /> 分</span>
        </div>
        {mark(me)}
        <div className={"cb-row mine c" + mine.row.length}>
          {mine.row.map((s, idx) => {
            const pos = { owner: me, idx };
            const can = !!pick.mode && canPick(pos);
            return <CardView key={s.id} tid={v.round + "-" + s.id} v={valueAt(me, idx, s)} up={s.up} size="lg" sel={isSel(pos)} hl={hlOf(pos)} onClick={can ? () => tap(pos) : undefined} onDeny={can ? undefined : deny(pos)} label={`你的${ord(idx)}`} tag={tagAt(me, idx, s)} i={idx} eye={!!spot && spot.owner === me && spot.idx === idx && v.turn !== me} drag={canDrag(pos) ? `card:${me}:${idx}` : undefined} drop={`card:${me}:${idx}`} />;
          })}
          {!mine.row.length && <span className="cb-empty">你没牌了，0 分稳了</span>}
        </div>
      </section>

      <Leaves mood={mood} />
      <div className={"cb-dock" + (myTurn || (looking && !mine.looked) || snapOpen ? " act" : "")} ref={dock}>
        <p className="cb-status" data-testid="cb-status">{status}</p>
        {actions}
      </div>

      <canvas className="cb-splash" ref={canvas} aria-hidden="true" />
      {call && <CallWave key={call.key} who={call.who} />}
      {banner && <div className="cb-banner" key={banner.key} role="status"><b>{banner.text}</b></div>}
      {v.phase === "ROUND_END" && result && sheetReady && <RoundSheet net={net} snap={snap} v={v} r={result} me={me} busy={busy} send={send} />}
      {rules && <RulesModal rules={v.rules} players={v.players.length} onClose={() => setRules(false)} />}
      {afkTarget !== null && v.players[afkTarget] && (
        <div className="cb-modal cb-afk-modal" role="dialog" aria-label="挂机处理" data-testid="cb-afk-sheet" onClick={() => setAfkTarget(null)}>
          <div className="cb-modal-card cb-afk-card" onClick={(e) => e.stopPropagation()}>
            <h3>{v.players[afkTarget].name} 好像挂机了？</h3>
            <p className="cb-afk-tip">接替后，人机会替他把这局打完，他会被移出本局。</p>
            <div className="cb-afk-acts">
              {isHost ? (
                <button className="cb-btn cb-primary" data-testid="cb-afk-takeover" disabled={afkBusy} onClick={() => sendAfk({ type: "TAKEOVER", seat: afkTarget })}>让人机接替他</button>
              ) : (
                <button className="cb-btn cb-primary" data-testid="cb-afk-vote" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_KICK", seat: afkTarget })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkTarget)} 票）
                </button>
              )}
              <button className="cb-btn" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      {showLog && (
        <div className="cb-modal" role="dialog" aria-label="本局记录" onClick={() => setShowLog(false)}>
          <div className="cb-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>最近发生的事</h3>
            <ol className="cb-log">{v.log.slice(-20).reverse().map((e) => <li key={e.seq}>{describe(e, v, me)}</li>)}</ol>
            <button className="cb-btn cb-primary" onClick={() => setShowLog(false)}>关闭</button>
          </div>
        </div>
      )}
    </div>
  </>);
}

/** 一局的计分说明 */
function scoreNote(r: RoundResult, i: number) {
  if (r.kamikaze === i) return "神风！0 分";
  if (r.kamikaze !== null) return `被神风 +${KAMIKAZE_SCORE}`;
  if (r.caller === i) return r.scores[i] === 0 ? "喊 Cabo 成功，记 0" : `喊错了 +${r.scores[i] - r.sums[i]}`;
  return "";
}

function HandLine({ r, i }: { r: RoundResult; i: number }) {
  return <div className="cb-row tiny">{r.hands[i].map((v, k) => <CardView key={k} v={v} up size="sm" />)}{!r.hands[i].length && <span className="cb-empty">没牌</span>}</div>;
}

function RoundSheet({ snap, v, r, me, busy, send }: { net: Net; snap: CBRoomSnapshot; v: CBView; r: RoundResult; me: number; busy: boolean; send: (b: Body) => Promise<string | null> }) {
  const order = v.players.map((_, i) => i).sort((a, b) => r.scores[a] - r.scores[b] || a - b);
  const wait = v.players.filter((p) => !p.ready).map((p) => p.name);
  useEffect(() => { cbSound("count"); }, []);
  return (
    <div className="cb-modal cb-round" role="dialog" aria-label="本局结算" data-testid="cb-round">
      <div className="cb-modal-card">
        <h3>第 {r.round} 局结算 <small>{r.endedBy === "deck" ? "牌堆摸完了" : `${nm(v, r.caller!, me)}喊的 Cabo`}</small></h3>
        <ul className="cb-results">
          {order.map((i, k) => (
            <li key={i} className={(k === 0 ? "best " : "") + (i === me ? "me" : "")} style={{ ["--i" as string]: k }}>
              <div className="cb-res-head">
                <span className="cb-name">{nm(v, i, me)}</span>
                <small>牌面 {r.sums[i]}</small>
                {scoreNote(r, i) && <em className={"cb-badge" + (r.scores[i] === 0 ? " ok" : " bad")}>{scoreNote(r, i)}</em>}
                <b className="cb-res-score">+{r.scores[i]}</b>
              </div>
              <HandLine r={r} i={i} />
              <p className="cb-res-total">总分 {r.totals[i]}{r.resets.includes(i) ? "（正好 100，降到 50！）" : ""}</p>
            </li>
          ))}
        </ul>
        {v.players[me].ready
          ? <button className="cb-btn cb-primary" disabled>等{wait.join("、")}…</button>
          : <button className="cb-btn cb-primary" data-testid="cb-next" disabled={busy} onClick={() => send({ type: "READY" })}>继续下一局</button>}
      </div>
    </div>
  );
}

function Final({ net, snap, party, me }: { net: Net; snap: CBRoomSnapshot; party: boolean; me: number }) {
  const v = snap.view!;
  const r = v.results.at(-1)!;
  const ranking = v.ranking ?? v.players.map((_, i) => i);
  const host = snap.players.find((p) => p.playerId === snap.mySeat)?.host;
  const best = v.players[ranking[0]].total;
  // 总分平局比最后一局得分（规则 2.7），和名次排序保持一致
  const winners = ranking.filter((i) => v.players[i].total === best && r.scores[i] === r.scores[ranking[0]]);
  const [showLast, setShowLast] = useState(true);
  const [releasing, setReleasing] = useState(false);
  const handledBots = !party && host ? snap.players.filter((p) => p.bot) : [];
  async function release(playerId: string) {
    setReleasing(true);
    try {
      const err = await net.lobby({ type: "REMOVE_BOT", playerId });
      if (err) toast(err, "warn");
    } finally { setReleasing(false); }
  }
  useEffect(() => { cbSound(winners.includes(me) ? "win" : "flip"); feel(winners.includes(me) ? "win" : "lose", { sound: false }); }, []);
  return (
    <><Island mood="dawn" />
    <div className="cb-panel cb-final" data-testid="cb-final">
      <section className="cb-final-hero">
        <div className="cb-fan" aria-hidden="true">{(r.hands[ranking[0]].length ? r.hands[ranking[0]] : [0]).slice(0, 6).map((x, k, all) => <span key={k} style={{ ["--a" as string]: k - (all.length - 1) / 2, ["--i" as string]: k }}><CardView v={x} up size="md" /></span>)}</div>
        <p className="cb-result">{winners.includes(me) ? "你赢了！" : `${winners.map((i) => v.players[i].name).join("、")} 赢了`}</p>
        <p className="cb-hint">{v.rules.rounds ? `打满 ${v.rules.rounds} 局，整场结束` : `${v.players.map((p, i) => (p.total > v.rules.target ? nm(v, i, me) : "")).filter(Boolean).join("、")}超过 ${v.rules.target} 分，整场结束 · 共 ${r.round} 局`}</p>
      </section>
      <section className="cb-sec">
        <h4>总分 <small>越少越好</small></h4>
        <ol className="cb-standings" data-testid="cb-standings">
          {ranking.map((i, k) => (
            <li key={i} className={winners.includes(i) ? "win" : ""} style={{ ["--i" as string]: k, ["--w" as string]: `${Math.max(4, Math.min(100, (v.players[i].total / Math.max(1, ...v.players.map((x) => x.total))) * 100))}%` }}>
              <span className="cb-rank">{k + 1}</span>
              <span className="cb-name">{nm(v, i, me)}</span>
              <small>本局 +{r.scores[i]}</small>
              <b>{v.players[i].total}</b>
            </li>
          ))}
        </ol>
      </section>
      <section className="cb-sec">
        <button className="cb-sec-toggle" onClick={() => setShowLast((x) => !x)}><h4>最后一局的牌 <small>{r.endedBy === "deck" ? "牌堆摸完" : `${nm(v, r.caller!, me)}喊的 Cabo`}</small></h4><span>{showLast ? "收起" : "展开"}</span></button>
        {showLast && v.players.map((_, i) => (
          <div key={i} className="cb-last-hand">
            <span className="cb-name">{nm(v, i, me)}</span>
            <HandLine r={r} i={i} />
            <small>{r.sums[i]}{scoreNote(r, i) ? " · " + scoreNote(r, i) : ""}</small>
          </div>
        ))}
      </section>
      {!party && <a className="cb-btn cb-ghost" href="/">回大厅</a>}
      {handledBots.length > 0 && <section className="cb-sec" aria-label="调整下一场座位">
        <h4>调整下一场座位</h4>
        <p className="cb-hint">释放座位会回到本房等待区，房号不变。</p>
        {handledBots.map((p) => <button type="button" className="cb-btn cb-mini" key={p.playerId}
          data-testid="cb-release-bot" disabled={releasing} onClick={() => void release(p.playerId)}>释放 {p.name} 的座位</button>)}
      </section>}
      <div className="cb-final-tools" />
      <div className="cb-dock">
        {host
          ? <div className="cb-dock-row">{!party && <button className="cb-btn cb-primary" data-testid="cb-reopen" disabled={releasing || !net.connected} onClick={async () => { setReleasing(true); try { const err = await net.lobby({ type: "REOPEN", match: snap.match }); if (err) toast(err, "warn"); } finally { setReleasing(false); } }}>回房间改设置</button>}<button className={"cb-btn" + (party ? " cb-primary" : "")} data-testid="cb-again" disabled={releasing || !net.connected} onClick={async () => { setReleasing(true); feel("submit"); try { const err = await net.lobby({ type: "START" }); if (err) toast(err, "warn"); } finally { setReleasing(false); } }}>{party ? "再来一场" : "沿用设置再来"}</button></div>
          : <button className="cb-btn cb-primary" disabled>等房主开下一场…</button>}
      </div>
    </div></>
  );
}
