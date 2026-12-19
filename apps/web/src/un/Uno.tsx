import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import {
  COLOR_NAME, COLORS, DARK_COLORS, KIND_NAME, MAX_PLAYERS, MERCY_LIMIT, MIN_PLAYERS, cardPoints, isWild,
  type Card, type Color, type UNEvent, type UNRules, type UNView,
} from "../../../../packages/uno/src/index.ts";
import type { UNClientCommand, UNRoomSnapshot } from "../../../../packages/shared/src/un-protocol.ts";
import { setSoundOn, soundOn } from "../drawing/feel.ts";
import { toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { getNickname } from "../nickname.ts";
import { unSound } from "./sfx.ts";
import { cardArt, flipArt, type FlipColor, type FlipFace, type UNColor, type UNFace } from "./card-art.ts";
import { createContext, useContext } from "react";
import { createUNRoom, useUNRoom } from "./un-net.ts";
import "./uno.css";

type Net = ReturnType<typeof useUNRoom>;
type Body = UNClientCommand extends infer C ? (C extends unknown ? Omit<C, "version"> : never) : never;

/** 一局结束：先停在牌桌上让大家看清最后一张牌，再弹结算（用户在卡波里明确要求） */
const REVEAL_MS = 2600;

export function Uno(credentials: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search);
  const room = credentials.code ?? q.get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createUNRoom().then((r) => {
      if (r.ok) location.replace(`/?game=un&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="un-world un-center">{err || "正在创建房间…"}{err && <a className="un-btn" href="/">回大厅</a>}</div>;
  return <RoomView code={room} token={credentials.token} />;
}

function RoomView({ code, token }: { code: string; token?: string }) {
  const net = useUNRoom(code, { token });
  // 派对房顶上有语音栏：牌桌按实际剩余高度排，手牌不会被挤出屏幕
  const worldRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = worldRef.current;
      if (el) el.style.setProperty("--un-top", Math.max(0, el.getBoundingClientRect().top + window.scrollY) + "px");
    };
    fit();
    const t = setInterval(fit, 1000);
    window.addEventListener("resize", fit);
    return () => { clearInterval(t); window.removeEventListener("resize", fit); };
  }, []);
  useRoomErrorToast(net.error);
  const { snap } = net;
  if (net.error && !snap) return <div className="un-world un-center">{net.error}<a className="un-btn" href="/">回大厅</a></div>;
  if (!snap) return <div className="un-world un-center">正在进入房间…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  return (
    <TokenRoomLifecycle socket={net.socket} game="un" code={code} host={!token && host} buttonClass="un-btn un-host-btn" tokenKey={"un-seat-" + code} actionTarget=".un-top-tools, .un-lobby-head, .un-final-tools">
      <div className="un-world" data-testid="un-root" ref={worldRef}>
        {!net.connected && <div className="un-reconnect" role="status">网络断了，正在重连…</div>}
        {snap.kicked ? (
          <div className="un-kicked" data-testid="un-kicked">
            <b>你已被移出本局</b>
            <p>你太久没有操作，大家让人机接替了你的座位，这局会由人机替你打完。</p>
            {token ? (
              <p>这局结束后会自动回到派对房，语音不受影响，等一下就好。</p>
            ) : (
              <a className="un-btn un-primary" href="/?game=un">回到 UNO 大厅</a>
            )}
          </div>
        ) : !snap.mySeat ? <Join net={net} snap={snap} /> : snap.stage === "lobby" || !snap.view ? <Lobby net={net} snap={snap} party={!!token} /> : <Game key={snap.match} net={net} snap={snap} party={!!token} />}
        <div className="un-emote-pops" aria-live="polite">
          {net.emotes.map((e) => <div key={e.at + e.name} className="un-emote-pop"><b>{e.name}</b><span>{e.emoji}</span></div>)}
        </div>
      </div>
    </TokenRoomLifecycle>
  );
}

/* ---------- 牌（占位版：Codex 的复刻卡面到位后换成 /assets/un/cards/*.svg） ---------- */

const SYMBOL: Partial<Record<Card["k"], string>> = { skip: "⊘", rev: "⇄", d2: "+2", d4: "+4", w4: "+4", wr4: "+4", w6: "+6", w10: "+10", dall: "全弃", skall: "全跳", wroul: "轮盘", w: "", d1: "+1", wd2: "+2", flip: "翻", d5: "+5", wdc: "抽色" };
const label = (c: Card) => (c.k === "n" ? String(c.v) : SYMBOL[c.k] ?? "");
export const cardText = (c: Card) => (c.c ? COLOR_NAME[c.c] : "") + (c.k === "n" ? String(c.v) : KIND_NAME[c.k]);

/** 经典牌用 Codex 复刻的 SVG；无情版专属牌暂用占位画法 */
const COLOR_EN: Partial<Record<Color, UNColor>> = { r: "red", y: "yellow", g: "green", b: "blue" };
const FACE_OF: Partial<Record<Card["k"], UNFace>> = {
  skip: "skip", rev: "reverse", d2: "draw2", w: "wild", w4: "wild-draw4",
  d4: "no-mercy-colored-draw4", dall: "no-mercy-discard-color", skall: "no-mercy-skip-all",
  wr4: "no-mercy-reverse-draw4", w6: "no-mercy-draw6", w10: "no-mercy-draw10", wroul: "no-mercy-color-roulette",
};
/** Flip 模式下当前朝上的一面（null=不是 Flip），牌面按这一面取 Codex 复刻的 Flip 牌 */
const FlipSideCtx = createContext<"light" | "dark" | null>(null);
const FLIP_COLOR: Partial<Record<Color, FlipColor>> = { r: "red", y: "yellow", g: "green", b: "blue", p: "pink", t: "teal", o: "orange", u: "purple" };
const FLIP_FACE: Partial<Record<Card["k"], FlipFace>> = { d1: "draw1", rev: "reverse", skip: "skip", flip: "flip", d5: "draw5", skall: "skip-everyone", w: "wild", wd2: "wild-draw2", wdc: "wild-draw-color" };
function flipArtFor(card: Omit<Card, "id">, side: "light" | "dark"): string | null {
  const dark = card.c ? ["p", "t", "o", "u"].includes(card.c) : card.k === "wdc" || (card.k === "w" && side === "dark");
  const face = card.k === "n" ? (String(card.v) as FlipFace) : FLIP_FACE[card.k];
  if (!face) return null;
  try { return flipArt(dark ? "dark" : "light", card.c ? FLIP_COLOR[card.c]! : null, face); } catch { return null; }
}
function artFor(card: Card | Omit<Card, "id"> | null, flipSide: "light" | "dark" | null = null): string | null {
  if (!card) return cardArt(null, "back");
  if (flipSide) return flipArtFor(card, flipSide);
  if (card.k === "n") return cardArt(COLOR_EN[card.c!]!, String(card.v) as UNFace);
  const f = FACE_OF[card.k];
  if (!f) return null;
  return isWild(card.k) ? cardArt(null, f) : cardArt(COLOR_EN[card.c!]!, f);
}

function CardFace({ card, size = "md", dim, lift, onClick, tid, fresh }: { card: Card | null; size?: "sm" | "md" | "lg"; dim?: boolean; lift?: boolean; onClick?: (el: Element) => void; tid?: string; fresh?: number }) {
  const flipSide = useContext(FlipSideCtx);
  const art = artFor(card, flipSide);
  if (art) {
    const cls = "un-card art " + size + (dim ? " dim" : "") + (lift ? " lift" : "") + (onClick ? " tap" : "") + (fresh !== undefined ? " fresh" : "");
    const img = <img src={art} alt="" draggable={false} />;
    const aria = card ? cardText(card) : "牌背";
    return onClick
      ? <button type="button" className={cls} data-tid={tid} data-cid={tid ? card?.id : undefined} aria-label={aria} onClick={(e) => onClick(e.currentTarget)} style={fresh !== undefined ? { animationDelay: Math.min(fresh, 6) * 40 + "ms" } : undefined}>{img}</button>
      : <span className={cls} aria-label={aria}>{img}</span>;
  }
  if (!card) return <span className={"un-card back " + size} aria-label="牌背"><span className="un-back-oval"><b>UNO</b></span></span>;
  const wild = isWild(card.k);
  const t = label(card);
  const cls = "un-card " + size + " " + (wild ? "wild" : "c-" + card.c) + (dim ? " dim" : "") + (lift ? " lift" : "") + (onClick ? " tap" : "") + (card.k === "n" && (card.v === 6 || card.v === 9) ? " ul" : "") + ([...t].length > 2 ? " long" : "");
  const inner = (
    <>
      <span className="un-corner tl">{t || "★"}</span>
      <span className="un-oval">{wild && <i className="un-quad" aria-hidden="true" />}<b>{t}</b></span>
      <span className="un-corner br">{t || "★"}</span>
      {card.c && <i className={"un-shape s-" + card.c} aria-hidden="true" />}
    </>
  );
  return onClick
    ? <button type="button" className={cls} data-tid={tid} data-cid={tid ? card.id : undefined} aria-label={cardText(card)} onClick={(e) => onClick(e.currentTarget)}>{inner}</button>
    : <span className={cls} aria-label={cardText(card)}>{inner}</span>;
}

/* ---------- 进房 ---------- */

function Join({ net, snap }: { net: Net; snap: UNRoomSnapshot }) {
  const [name, setName] = useState(getNickname());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(false);
  return (
    <div className="un-panel un-join">
      <Logo />
      <div className="un-sheet">
        <p className="un-meta">房间 <b className="un-code">{snap.code}</b> · 已有 {snap.players.length} 人</p>
        <label className="un-field"><span>你的昵称</span>
          <input data-testid="un-name" value={name} placeholder="比如：小张" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="un-btn un-primary" data-testid="un-claim" disabled={!name.trim() || busy}
          onClick={async () => { setBusy(true); setMsg((await net.claim([...name.trim()].slice(0, 12).join(""))) ?? ""); setBusy(false); }}>
          {busy ? "加入中…" : name.trim() ? "加入房间" : "先填昵称"}
        </button>
        <button className="un-btn un-ghost" onClick={() => setRules(true)}>看看怎么玩</button>
        {snap.stage === "game" && <p className="un-note">这一场已经开始，等这场结束就能加入。</p>}
        {(net.error || msg) && <p className="un-error">{net.error || msg}</p>}
      </div>
      {rules && <RulesModal rules={snap.rules} onClose={() => setRules(false)} />}
    </div>
  );
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={"un-logo" + (small ? " small" : "")}>
      <div className="un-logo-fan" aria-hidden="true">
        <CardFace card={{ id: -1, k: "n", c: "r", v: 7 }} size="sm" />
        <CardFace card={{ id: -2, k: "w4", c: null, v: 0 }} size="sm" />
        <CardFace card={{ id: -3, k: "rev", c: "b", v: 0 }} size="sm" />
      </div>
      <h1>UNO</h1>
      <p>同色同数字就能出，先出完的人赢</p>
    </div>
  );
}

/* ---------- 房间 ---------- */

const CLASSIC_TOGGLES: { key: keyof UNRules; name: string; hint: string; from: string }[] = [
  { key: "stack", name: "叠加罚牌", hint: "+2 可以接 +2、+4 可以接 +4，接不住的人摸全部", from: "最常见房规" },
  { key: "stackMix", name: "+2 上接 +4", hint: "被 +2 时可以用万能+4 顶回去（需开叠加）", from: "常见房规" },
  { key: "challenge", name: "+4 质疑", hint: "觉得对方手里明明有当前颜色还出 +4，可以质疑", from: "官方规则" },
  { key: "sevenZero", name: "7 换手 0 传手", hint: "出 7 和任选一人换手牌；出 0 所有人按方向传手牌", from: "官方附带玩法" },
  { key: "jumpIn", name: "抢出", hint: "手里有和桌面完全一样的牌（同色同数字），不轮到你也能抢着出", from: "官方附带玩法" },
  { key: "drawUntil", name: "摸到能出为止", hint: "不能出时一直摸，直到摸到能出的牌", from: "常见房规" },
];

const FLIP_TOGGLES: typeof CLASSIC_TOGGLES = [
  { key: "stack", name: "叠加罚牌", hint: "+1 接 +1、+5 接 +5、万能+2 接万能+2，接不住的人摸全部", from: "常见房规" },
  { key: "challenge", name: "质疑", hint: "万能+2、万能抽色只能在手里没有当前颜色时出，被罚的人可以质疑", from: "官方规则" },
  { key: "jumpIn", name: "抢出", hint: "手里有和桌面完全一样的牌，不轮到你也能抢着出", from: "附带玩法" },
  { key: "drawUntil", name: "摸到能出为止", hint: "不能出时一直摸，直到摸到能出的牌", from: "常见房规" },
];

function Lobby({ net, snap, party }: { net: Net; snap: UNRoomSnapshot; party: boolean }) {
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const host = !!me?.host;
  const n = snap.players.length;
  const [msg, setMsg] = useState("");
  const [rulesOpen, setRulesOpen] = useState(false);
  const act = async (a: Parameters<Net["lobby"]>[0]) => setMsg((await net.lobby(a)) ?? "");
  const r = snap.rules;
  const need = n < MIN_PLAYERS ? `还差 ${MIN_PLAYERS - n} 人才能开始` : "";
  const humans = snap.players.filter((p) => !p.bot);
  const set = (rules: Partial<UNRules>) => void act({ type: "SET_RULES", rules });
  return (
    <div className="un-panel un-lobby" data-testid="un-lobby">
      <div className="un-lobby-head"><Logo small /></div>
      {!party && <section className="un-sec un-invite">
        <div><small>房间号</small><b className="un-code">{snap.code}</b></div>
        <button className="un-btn" onClick={() => void navigator.clipboard?.writeText(location.href).then(() => toast("邀请链接已复制，发给朋友就能加入", "success", 2200), () => toast("复制失败，请手动复制地址栏", "warn"))}>复制邀请链接</button>
      </section>}
      <section className="un-sec">
        <h4>玩家 <small>{n} / {MAX_PLAYERS} 人</small></h4>
        <ul className="un-players">
          {snap.players.map((p) => (
            <li key={p.playerId} className={p.connected || p.bot ? "" : "off"}>
              <span className="un-pname">{p.name}</span>
              {p.host && <em className="host">房主</em>}
              {p.playerId === snap.mySeat && <em className="me">我</em>}
              {p.bot && <em>人机</em>}
              {!p.connected && !p.bot && <em className="off">离线</em>}
              {p.wins > 0 && <span className="un-wins">赢 {p.wins} 场</span>}
              {host && p.bot && <button className="un-btn un-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>移除</button>}
            </li>
          ))}
        </ul>
        {host && <button className="un-btn un-dashed" data-testid="un-add-bot" disabled={n >= MAX_PLAYERS} onClick={() => act({ type: "ADD_BOT" })}>{n >= MAX_PLAYERS ? `最多 ${MAX_PLAYERS} 人` : "＋ 加一个人机"}</button>}
        {host && humans.length > 1 && <HostKickList players={humans.map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />}
      </section>
      <section className="un-sec">
        <h4>版本 {!host && <small>房主设置</small>}</h4>
        <div className="un-modes">
          {([["classic", "经典版", "108 张 · 官方规则，玩法可开关"], ["mercy", "无情版", "168 张 · +6 +10 随便叠，25 张出局"], ["flip", "Flip 翻转版", "112 张双面牌 · 打出翻转，全场翻到更狠的暗面"]] as const).map(([m, t, d]) => (
            <button key={m} className={"un-mode m-" + m + (r.mode === m ? " on" : "")} disabled={!host} aria-pressed={r.mode === m} onClick={() => set({ mode: m })}>
              <b>{t}</b><small>{d}</small>
            </button>
          ))}
        </div>
        {r.mode === "classic" && <ul className="un-toggles">
          {CLASSIC_TOGGLES.map((t) => {
            const on = !!r[t.key];
            const off = t.key === "stackMix" && !r.stack;
            return (
              <li key={t.key} className={off ? "na" : ""}>
                <button className={"un-switch" + (on && !off ? " on" : "")} disabled={!host || off} aria-pressed={on} onClick={() => set({ [t.key]: !on })}><i /></button>
                <div><b>{t.name} <small>{t.from}</small></b><p>{t.hint}</p></div>
              </li>
            );
          })}
        </ul>}
        {r.mode === "flip" && <ul className="un-toggles">
          {FLIP_TOGGLES.map((t) => {
            const on = !!r[t.key];
            return (
              <li key={t.key}>
                <button className={"un-switch" + (on ? " on" : "")} disabled={!host} aria-pressed={on} onClick={() => set({ [t.key]: !on })}><i /></button>
                <div><b>{t.name} <small>{t.from}</small></b><p>{t.hint}</p></div>
              </li>
            );
          })}
        </ul>}
        {r.mode === "mercy" && <ul className="un-toggles">
          <li><button className={"un-switch" + (r.jumpIn ? " on" : "")} disabled={!host} aria-pressed={r.jumpIn} onClick={() => set({ jumpIn: !r.jumpIn })}><i /></button>
            <div><b>抢出 <small>附带玩法</small></b><p>手里有和桌面完全一样的牌，不轮到你也能抢着出</p></div></li>
          <li className="fixed"><div><b>固定规则</b><p>罚牌可以接相同或更大的；不能出一直摸到能出；7 换手、0 传手；手牌 {MERCY_LIMIT} 张出局。</p></div></li>
        </ul>}
        <div className="un-target">
          <span>胜负</span>
          {([[0, "打一局"], [500, "累计 500 分"], [1000, "累计 1000 分"]] as const).map(([v, t]) => (
            <button key={v} className={"un-chip" + (r.target === v ? " on" : "")} disabled={!host} onClick={() => set({ target: v })}>{t}</button>
          ))}
        </div>
      </section>
      <button className="un-btn un-ghost" onClick={() => setRulesOpen(true)}>完整规则</button>
      {!party && <a className="un-btn un-ghost" href="/">回大厅</a>}
      <div className="un-foot">
        {host
          ? <button className="un-btn un-primary" data-testid="un-start" disabled={!!need} onClick={() => void act({ type: "START" })}>{need || `开始游戏 · ${n} 人`}</button>
          : <p className="un-wait">等房主开始…</p>}
        {msg && <p className="un-error">{msg}</p>}
      </div>
      {rulesOpen && <RulesModal rules={r} onClose={() => setRulesOpen(false)} />}
    </div>
  );
}

/* ---------- 游戏 ---------- */

const COLOR_CN: Record<Color, string> = { r: "红色", y: "黄色", g: "绿色", b: "蓝色", p: "粉色", t: "青色", o: "橙色", u: "紫色" };

function eventText(e: UNEvent, name: (i: number) => string): string {
  switch (e.t) {
    case "play": return `${name(e.by)}${e.jump ? " 抢出" : " 出了"}「${cardText(e.card)}」${isWild(e.card.k) ? `，指定${COLOR_CN[e.color]}` : ""}`;
    case "draw": return e.why === "turn" ? `${name(e.by)} 摸了 ${e.n} 张` : e.why === "uno" ? `${name(e.by)} 没喊 UNO，罚摸 ${e.n} 张` : e.why === "roulette" ? `${name(e.by)} 翻了 ${e.n} 张` : `${name(e.by)} 罚摸 ${e.n} 张`;
    case "pass": return `${name(e.by)} 过`;
    case "skip": return e.all ? `${name(e.by)} 跳过所有人，再出一张` : `${name(e.by)} 被跳过`;
    case "reverse": return `方向反转：${e.dir === 1 ? "顺时针" : "逆时针"}`;
    case "challenge": return `${name(e.by)} 质疑 ${name(e.target)} 的 +4：${e.ok ? "成功！" : "失败"}`;
    case "uno": return `${name(e.by)}：UNO！`;
    case "catch": return `${name(e.by)} 抓到 ${name(e.target)} 没喊 UNO`;
    case "swap": return `${name(e.by)} 和 ${name(e.target)} 换了手牌`;
    case "rotate": return `所有人把手牌传给下一位`;
    case "discardAll": return `${name(e.by)} 弃掉 ${e.n} 张${COLOR_CN[e.color]}`;
    case "out": return `${name(e.by)} 手牌满 ${MERCY_LIMIT} 张，出局`;
    case "roulette": return `${name(e.by)} 选${COLOR_CN[e.color]}，翻了 ${e.n} 张才翻到`;
    case "shuffle": return "牌堆用完，弃牌堆洗回去了";
    case "round": return `第 ${e.round} 局开始`;
    case "flip": return `${name(e.by)} 打出翻转：所有牌翻到${e.side === "dark" ? "暗面" : "亮面"}！`;
  }
}

function useEventSounds(v: UNView, me: number) {
  const last = useRef(v.log.length ? v.log[v.log.length - 1].seq : 0);
  useEffect(() => {
    const fresh = v.log.filter((e) => e.seq > last.current);
    if (!fresh.length) return;
    last.current = fresh[fresh.length - 1].seq;
    const e = fresh[fresh.length - 1];
    const has = (t: UNEvent["t"]) => fresh.some((x) => x.t === t);
    if (has("catch")) unSound("caught");
    else if (has("uno")) unSound("uno");
    else if (has("out")) unSound("penalty");
    else if (fresh.some((x) => x.t === "draw" && x.n >= 4)) unSound("penalty");
    else if (has("reverse")) unSound("reverse");
    else if (has("shuffle") || has("flip")) unSound("shuffle");
    else if (e.t === "play" && e.by === me && !isWild(e.card.k) && e.card.k !== "skip" && e.card.k !== "skall") { /* 自己出牌点下去时已经响过 */ }
    else if (e.t === "play") unSound(isWild(e.card.k) ? "wild" : e.card.k === "skip" || e.card.k === "skall" ? "skip" : "play");
    else if (e.t === "draw" && !(e.by === me && e.n === 1 && e.why === "turn")) unSound(e.n > 1 ? "drawMany" : "draw");
    if (fresh.some((x) => x.t === "catch" && x.target === me)) toast("你没喊 UNO，被抓了！罚摸 2 张", "warn", 2400);
  }, [v.log, me]);
}

/* ---------- 动效层：飞牌、功能牌特效、UNO 喊话 ---------- */

type Pt = { x: number; y: number };
type Fx =
  | { id: number; t: "fly"; from: Pt; to: Pt; card: Card | null; delay: number; mine?: boolean }
  | { id: number; t: "hammer"; at: Pt; by: boolean; victim: boolean }
  | { id: number; t: "stamp"; at: Pt; text: string; tone: "red" | "yellow" | "dark" | "white"; delay?: number }
  | { id: number; t: "ring"; at: Pt; color?: Color; big?: boolean }
  | { id: number; t: "burst"; kind: "skip" | "reverse" | "plus" | "uno" | "color" | "swap" | "out" | "catch" | "flip"; text?: string; color?: Color };
let fxSeq = 0;
const center = (el: Element | null | undefined): Pt | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

function useFx(v: UNView, me: number, refs: { pile: React.RefObject<HTMLDivElement | null>; deck: React.RefObject<HTMLButtonElement | null>; hand: React.RefObject<HTMLElement | null>; opps: React.MutableRefObject<Map<number, HTMLDivElement>>; tapFrom: React.MutableRefObject<Pt | null>; localDraw: React.MutableRefObject<boolean> }) {
  const [fx, setFx] = useState<Fx[]>([]);
  const push = (add: Fx[]) => {
    setFx((cur) => [...cur, ...add].slice(-16));
    const ids = new Set(add.map((f) => f.id));
    setTimeout(() => setFx((cur) => cur.filter((f) => !ids.has(f.id))), 1700);
  };
  const last = useRef(v.log.length ? v.log[v.log.length - 1].seq : 0);
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    const fresh = v.log.filter((e) => e.seq > last.current);
    if (!fresh.length) return;
    last.current = fresh[fresh.length - 1].seq;
    if (reduce || fresh.length > 8) return;
    const seatPt = (i: number): Pt | null => (i === me ? center(refs.hand.current) : center(refs.opps.current.get(i)));
    const add: Fx[] = [];
    for (const e of fresh) {
      if (e.t === "play") {
        const from = e.by === me ? refs.tapFrom.current ?? seatPt(me) : seatPt(e.by);
        const to = center(refs.pile.current);
        if (from && to && e.by !== me) add.push({ id: ++fxSeq, t: "fly", from, to, card: e.card, delay: 0 });
        if (e.by === me) refs.tapFrom.current = null;
        const pileAt = center(refs.pile.current);
        if (pileAt && (isWild(e.card.k) || e.card.k === "rev" || e.card.k === "flip")) add.push({ id: ++fxSeq, t: "ring", at: pileAt, color: isWild(e.card.k) ? e.color : undefined, big: e.card.k === "flip" });
        if (e.card.k === "skip") add.push({ id: ++fxSeq, t: "burst", kind: "skip" });
        else if (e.card.k === "skall") add.push({ id: ++fxSeq, t: "burst", kind: "skip", text: "全员跳过" });
        else if (e.card.k === "rev") add.push({ id: ++fxSeq, t: "burst", kind: "reverse" });
        else if (e.card.k === "dall") add.push({ id: ++fxSeq, t: "burst", kind: "color", text: "弃同色", color: e.color });
        else if (["d1", "d2", "wd2", "d4", "w4", "wr4", "d5", "w6", "w10"].includes(e.card.k)) add.push({ id: ++fxSeq, t: "burst", kind: "plus", text: "+" + ({ d1: 1, d2: 2, wd2: 2, d4: 4, w4: 4, wr4: 4, d5: 5, w6: 6, w10: 10 } as Record<string, number>)[e.card.k] });
        else if (e.card.k === "wdc") add.push({ id: ++fxSeq, t: "burst", kind: "color", text: "抽" + COLOR_NAME[e.color] + "！", color: e.color });
        else if (isWild(e.card.k)) add.push({ id: ++fxSeq, t: "burst", kind: "color", text: COLOR_NAME[e.color], color: e.color });
      } else if (e.t === "skip" && !e.all) {
        const at = seatPt(e.by);
        if (at) add.push({ id: ++fxSeq, t: "stamp", at, text: "⊘ 跳过", tone: "dark", delay: 250 });
      } else if (e.t === "draw") {
        const at = seatPt(e.by);
        if (at && e.why !== "turn" && e.why !== "uno" && e.n >= 1) add.push({ id: ++fxSeq, t: "stamp", at, text: "+" + e.n, tone: "red", delay: 300 });
        const from = center(refs.deck.current);
        const to = seatPt(e.by);
        // 自己点摸牌时第一张已经先飞了，这里只补后面的
        const skipFirst = e.by === me && e.why === "turn" && refs.localDraw.current;
        if (e.by === me) refs.localDraw.current = false;
        if (from && to) for (let k = skipFirst ? 1 : 0; k < Math.min(e.n, 5); k++) add.push({ id: ++fxSeq, t: "fly", from, to, card: null, delay: k * 70 });
      } else if (e.t === "uno") {
        add.push({ id: ++fxSeq, t: "burst", kind: "uno" });
        const at = seatPt(e.by);
        if (at) add.push({ id: ++fxSeq, t: "stamp", at, text: "UNO!", tone: "yellow" });
      }
      else if (e.t === "catch") {
        const at = seatPt(e.target);
        if (at) add.push({ id: ++fxSeq, t: "hammer", at, by: e.by === me, victim: e.target === me });
      }
      else if (e.t === "swap") add.push({ id: ++fxSeq, t: "burst", kind: "swap", text: "换手牌" });
      else if (e.t === "rotate") add.push({ id: ++fxSeq, t: "burst", kind: "swap", text: "全员传牌" });
      else if (e.t === "flip") add.push({ id: ++fxSeq, t: "burst", kind: "flip", text: e.side === "dark" ? "翻到暗面！" : "翻回亮面！" });
      else if (e.t === "out") { add.push({ id: ++fxSeq, t: "burst", kind: "out", text: "出局" }); const at = seatPt(e.by); if (at) add.push({ id: ++fxSeq, t: "stamp", at, text: "出局", tone: "dark", delay: 200 }); }
      else if (e.t === "challenge") add.push({ id: ++fxSeq, t: "burst", kind: e.ok ? "catch" : "out", text: e.ok ? "质疑成功" : "质疑失败" });
    }
    if (!add.length) return;
    setFx((cur) => [...cur, ...add].slice(-16));
    const ids = new Set(add.map((f) => f.id));
    const t = setTimeout(() => setFx((cur) => cur.filter((f) => !ids.has(f.id))), 1700);
    return () => clearTimeout(t);
  }, [v.log]);
  return { fx, push };
}

/** 锤子图标：木柄 + 铁锤头 */
function HammerIcon() {
  return (
    <svg className="un-hammer-icon" viewBox="0 0 64 64" aria-hidden="true">
      <rect x="29" y="22" width="8" height="38" rx="3" fill="#c98a4b" stroke="#1a1a1a" strokeWidth="3" />
      <rect x="31" y="24" width="2.5" height="33" rx="1.2" fill="#e8b27a" />
      <rect x="10" y="6" width="44" height="20" rx="5" fill="#9aa3ad" stroke="#1a1a1a" strokeWidth="3.5" />
      <rect x="13" y="9" width="38" height="5" rx="2.5" fill="#d9dee3" />
      <rect x="6" y="9" width="8" height="14" rx="2.5" fill="#7d8792" stroke="#1a1a1a" strokeWidth="3" />
      <rect x="50" y="9" width="8" height="14" rx="2.5" fill="#7d8792" stroke="#1a1a1a" strokeWidth="3" />
    </svg>
  );
}

function FxLayer({ fx }: { fx: Fx[] }) {
  return (
    <div className="un-fx" aria-hidden="true">
      {fx.map((f) => f.t === "stamp" ? (
        <div key={f.id} className={"un-stamp t-" + f.tone} style={{ left: f.at.x + "px", top: f.at.y + "px", animationDelay: (f.delay ?? 0) + "ms" }}><b>{f.text}</b></div>
      ) : f.t === "ring" ? (
        <div key={f.id} className={"un-ring" + (f.color ? " c-" + f.color : "") + (f.big ? " big" : "")} style={{ left: f.at.x + "px", top: f.at.y + "px" }}><i /><i /></div>
      ) : f.t === "hammer" ? (
        <div key={f.id} className={"un-hammer-fx" + (f.victim ? " victim" : "")} style={{ left: f.at.x + "px", top: f.at.y + "px" }}>
          <i className="un-hammer-ring" />
          <span className="un-hammer-swing"><HammerIcon /></span>
          <b className="un-hammer-plus">+2</b>
        </div>
      ) : f.t === "fly" ? (
        <div key={f.id} className={"un-fly" + (f.mine ? " mine" : "")} style={{ "--sx": f.from.x + "px", "--sy": f.from.y + "px", "--ex": f.to.x + "px", "--ey": f.to.y + "px", animationDelay: f.delay + "ms" } as React.CSSProperties}>
          <CardFace card={f.card} size="md" />
        </div>
      ) : (
        <div key={f.id} className={"un-burst k-" + f.kind + (f.color ? " c-" + f.color : "")}>
          {f.kind === "uno" ? <img src="/assets/un/uno-burst.svg" alt="" /> : f.kind === "skip" ? <><i className="un-burst-icon">⊘</i>{f.text && <b>{f.text}</b>}</> : f.kind === "reverse" ? <i className="un-burst-icon">⇄</i> : <b>{f.text}</b>}
        </div>
      ))}
    </div>
  );
}

function Game({ net, snap, party }: { net: Net; snap: UNRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const me = snap.seats.indexOf(snap.mySeat ?? "");
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const name = (i: number) => v.players[i]?.name ?? "?";
  const myTurn = v.turn === me && v.phase === "PLAY";
  const [busy, setBusy] = useState(false);
  const [wildFor, setWildFor] = useState<Card | null>(null);
  const [sevenFor, setSevenFor] = useState<{ card: Card; color?: Color } | null>(null);
  const [sheetReady, setSheetReady] = useState(v.phase === "PLAY" || v.phase === "ROULETTE");
  const [sound, setSound] = useState(soundOn());
  const [rulesOpen, setRulesOpen] = useState(false);
  const [afk, setAfk] = useState<number | null>(null);
  const afkTrigger = useRef<HTMLElement | null>(null);
  const afkConfirmed = useRef(false);
  const rulesButton = useRef<HTMLButtonElement>(null);
  const openAfk = (seat: number, trigger: HTMLElement) => {
    afkTrigger.current = trigger;
    afkConfirmed.current = false;
    setAfk(seat);
  };
  const seatPlayer = (i: number) => snap.players.find((x) => x.playerId === snap.seats[i]);
  const canAfk = (i: number) => v.phase !== "FINISHED" && i !== me && !!seatPlayer(i) && !seatPlayer(i)!.bot;
  const vote = snap.vote ?? null;
  useTurnAlert(myTurn, { sound: false });
  useEventSounds(v, me);
  useEffect(() => { if (myTurn) unSound("turn"); }, [myTurn]);
  const pileRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLButtonElement>(null);
  const handRef = useRef<HTMLElement>(null);
  const oppRefs = useRef(new Map<number, HTMLDivElement>());
  const tapFrom = useRef<Pt | null>(null);
  const localDraw = useRef(false);
  const { fx, push: pushFx } = useFx(v, me, { pile: pileRef, deck: deckRef, hand: handRef, opps: oppRefs, tapFrom, localDraw });
  // 出牌即时反馈：点下去牌马上飞向弃牌堆、从手里消失，不等服务器回来；失败再放回
  const [ghost, setGhost] = useState<number | null>(null);
  useEffect(() => { if (ghost !== null && !v.hand.some((c) => c.id === ghost)) setGhost(null); }, [v.hand, ghost]);
  // 被锤 / 被罚：那个人的头像闪红晃一下；反转：方向环快速转一圈
  const lastHit = [...v.log].reverse().find((e) => e.t === "catch" || (e.t === "draw" && e.why !== "turn" && e.n >= 2) || e.t === "reverse");
  const hitSeen = useRef(lastHit?.seq ?? 0);
  const [hit, setHit] = useState<{ seat: number | null; spin: boolean; key: number } | null>(null);
  useEffect(() => {
    if (!lastHit || lastHit.seq === hitSeen.current) return;
    hitSeen.current = lastHit.seq;
    const seat = lastHit.t === "catch" ? lastHit.target : lastHit.t === "draw" ? lastHit.by : null;
    setHit({ seat, spin: lastHit.t === "reverse", key: lastHit.seq });
    const t = setTimeout(() => setHit(null), 900);
    return () => clearTimeout(t);
  }, [lastHit?.seq]);
  // Flip：翻转时整桌翻一下
  const lastFlip = [...v.log].reverse().find((e) => e.t === "flip")?.seq ?? 0;
  const flipSeen = useRef(lastFlip);
  const [flipping, setFlipping] = useState(false);
  useEffect(() => {
    if (lastFlip === flipSeen.current) return;
    flipSeen.current = lastFlip;
    setFlipping(true);
    const t = setTimeout(() => setFlipping(false), 750);
    return () => clearTimeout(t);
  }, [lastFlip]);
  // 新摸到的牌做入场动画
  const seen = useRef<Set<number> | null>(null);
  const fresh = useMemo(() => {
    const prev = seen.current;
    const ids = new Set(v.hand.map((c) => c.id));
    seen.current = ids;
    return prev ? new Set([...ids].filter((id) => !prev.has(id))) : new Set<number>();
  }, [v.hand]);

  // 一局结束先停一下再弹结算
  const ended = v.phase === "ROUND_END" || v.phase === "FINISHED";
  useEffect(() => {
    if (!ended) { setSheetReady(false); return; }
    const t = setTimeout(() => { setSheetReady(true); if (v.ranking?.[0] === me || v.results[v.results.length - 1]?.winner === me) unSound("win"); }, REVEAL_MS);
    return () => clearTimeout(t);
  }, [ended, v.round]);

  const send = async (c: Body) => {
    if (busy) return;
    setBusy(true);
    const err = await net.send({ ...c, version: snap.version } as UNClientCommand);
    setBusy(false);
    if (err) toast(err, "warn", 2200);
  };
  const sevenZeroOn = v.rules.mode === "mercy" || v.rules.sevenZero;
  const myCount = v.hand.length;
  // 出牌锁：用 ref 而不是 state，快速连点时第二下能立刻看到「正在出」，不会再播飞牌动画、也不会再发一次
  const playing = useRef(false);
  const playCard = (c: Card, color?: Color, target?: number) => {
    if (playing.current || busy) return;
    playing.current = true;
    const uno = myCount === 2 && v.players[me]?.uno;
    const from = tapFrom.current, to = center(pileRef.current);
    if (from && to) pushFx([{ id: ++fxSeq, t: "fly", from, to, card: c, delay: 0, mine: true }]);
    unSound("play");
    setGhost(c.id);
    void (async () => {
      setBusy(true);
      let err: string | null = "网络不稳，请再点一次";
      try { err = await net.send({ type: "PLAY", id: c.id, color, target, uno: uno || undefined, version: snap.version } as UNClientCommand); }
      finally { setBusy(false); playing.current = false; }
      if (err) { setGhost(null); toast(err, "warn", 2200); }
    })();
  };
  const drawCard = () => {
    const from = center(deckRef.current), to = center(handRef.current);
    if (from && to && v.pending === 0 && !v.drawColor) { localDraw.current = true; pushFx([{ id: ++fxSeq, t: "fly", from, to, card: null, delay: 0 }]); unSound("draw"); }
    void send({ type: "DRAW" });
  };
  const tapCard = (c: Card, el?: Element) => {
    if (el) tapFrom.current = center(el);
    if (!v.playable.includes(c.id)) {
      if (myTurn) toast(v.pending > 0 ? `要接 +${v.pending} 只能出罚牌，不然点「摸 ${v.pending} 张」` : `要出${COLOR_CN[v.color]}，或者和桌面同数字 / 同符号`, "info", 1800);
      return;
    }
    if (isWild(c.k)) return setWildFor(c);
    if (sevenZeroOn && c.k === "n" && c.v === 7 && myCount > 1) return setSevenFor({ card: c });
    playCard(c);
  };
  const pickColor = (color: Color) => {
    const c = wildFor!;
    setWildFor(null);
    playCard(c, color);
  };

  // 手牌排序：按颜色、再按点数；万能放最后
  const hand = useMemo(() => {
    const order = (c: Card) => (c.c ? [...COLORS, ...DARK_COLORS].indexOf(c.c) % 4 : 4) * 100 + (c.k === "n" ? c.v : 20 + Object.keys(KIND_NAME).indexOf(c.k));
    return [...v.hand].filter((c) => c.id !== ghost).sort((a, b) => order(a) - order(b));
  }, [v.hand, ghost]);
  // 手牌增减时，其余的牌平滑滑到新位置（而不是瞬间跳过去）
  const handPos = useRef(new Map<number, number>());
  const handKey = hand.map((c) => c.id).join(",");
  useLayoutEffect(() => {
    const el = handRef.current;
    if (!el) return;
    const next = new Map<number, number>();
    el.querySelectorAll<HTMLElement>("[data-cid]").forEach((node) => {
      const id = Number(node.dataset.cid);
      const x = node.getBoundingClientRect().left + el.scrollLeft;
      next.set(id, x);
      const prev = handPos.current.get(id);
      if (prev !== undefined && Math.abs(prev - x) > 1 && typeof node.animate === "function") {
        node.animate([{ translate: `${prev - x}px 0` }, { translate: "0 0" }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
      }
    });
    handPos.current = next;
  }, [handKey]);

  if (ended && sheetReady) return <FlipSideCtx.Provider value={v.rules.mode === "flip" ? v.side : null}><RoundSheet net={net} snap={snap} party={party} host={host} me={me} /></FlipSideCtx.Provider>;

  const last = v.log[v.log.length - 1];
  // 按出牌顺序排对手：从我的下家开始，顺着当前方向数
  const n = v.players.length;
  const others = Array.from({ length: n - 1 }, (_, k) => (((me + (k + 1) * v.dir) % n) + n) % n);
  const nextAlive = others.find((i) => !v.players[i].out);
  const canUno = !v.players[me]?.uno && !v.players[me]?.out && (myCount === 1 || (myCount === 2 && myTurn));
  const catchable = v.unoWindow !== null && v.unoWindow !== me ? v.unoWindow : null;

  return (
    <FlipSideCtx.Provider value={v.rules.mode === "flip" ? v.side : null}>
    <div className={"un-game mode-" + v.rules.mode + " col-" + v.color + " side-" + v.side + (flipping ? " flipping" : "")} data-testid="un-game">
      <div className="un-top-wrap">
        <header className="un-top">
          <span className="un-round">{v.rules.mode === "mercy" ? "无情版" : v.rules.mode === "flip" ? `Flip · ${v.side === "dark" ? "暗面" : "亮面"}` : "经典版"}{v.rules.target ? ` · 第 ${v.round} 局` : ""}</span>
          <div className="un-top-tools">
            <button ref={rulesButton} className="un-btn un-mini" onClick={() => setRulesOpen(true)}>规则</button>
            <button className="un-btn un-mini" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); }}>{sound ? "音效开" : "音效关"}</button>
          </div>
        </header>
        {vote && (
          <div className={"un-vote" + (vote.target === me ? " me" : "")} data-testid="un-vote">
            {vote.target === me ? (
              <>
                <span>大家觉得你可能挂机了，{vote.votes}/{vote.need} 人同意让人机接替你</span>
                <button className="un-btn un-primary" disabled={busy} data-testid="un-vote-here" onClick={() => void send({ type: "VOTE_NO" })}>我还在！</button>
              </>
            ) : (
              <>
                <span>{vote.by === me ? "你" : name(vote.by)}发起投票：让人机接替 <b>{name(vote.target)}</b>（{vote.votes}/{vote.need}）</span>
                {vote.by === me ? (
                  <button className="un-btn" disabled={busy} onClick={() => void send({ type: "VOTE_NO" })}>撤回</button>
                ) : vote.mine ? (
                  <button className="un-btn" disabled={busy} onClick={() => void send({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button className="un-btn un-primary" disabled={busy} data-testid="un-vote-yes" onClick={() => void send({ type: "VOTE_KICK", seat: vote.target })}>同意</button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <section className={"un-opps n" + Math.min(others.length, 9) + (others.length >= 4 ? " compact" : "")}>
        {others.map((i, k) => {
          const p = v.players[i];
          const sp = seatPlayer(i);
          return (
            <div
              key={i}
              ref={(el) => { if (el) oppRefs.current.set(i, el); else oppRefs.current.delete(i); }}
              className={"un-opp" + (hit?.seat === i ? " hit" : "") + (v.turn === i && !ended ? " turn" : "") + (p.out ? " out" : "") + (p.count === 1 ? " last" : "") + (canAfk(i) ? " tappable" : "") + (vote?.target === i ? " voted" : "")}
              data-testid={"un-opp-" + i}
              role={canAfk(i) ? "button" : undefined}
              tabIndex={canAfk(i) ? 0 : undefined}
              aria-label={canAfk(i) ? `处理 ${p.name} 的托管` : undefined}
              onClick={canAfk(i) ? (e) => openAfk(i, e.currentTarget) : undefined}
              onKeyDown={canAfk(i) ? (e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                if (!e.repeat) openAfk(i, e.currentTarget);
              } : undefined}
            >
              <em className={"un-order" + (i === nextAlive ? " next" : "")} aria-label={"第 " + (k + 1) + " 个出牌"}>{i === nextAlive ? "下家" : k + 1}</em>
              <span className={"un-avatar a" + (i % 4)} aria-hidden="true">{[...p.name.replace(/^人机/, "") || p.name][0]}</span>
              <b className="un-oname">
                {p.name}
                {sp?.bot && !p.name.startsWith("人机") && <em className="un-tag-bot">托管</em>}
                {sp && !sp.bot && !sp.connected && <em className="un-tag-off">离线</em>}
              </b>
              <span className="un-ocount"><i className="un-mini-back" aria-hidden="true" /><b key={p.count} className="un-bump">{p.out ? "出局" : p.count}</b></span>
              {p.uno && p.count === 1 && <em className="un-uno-tag">UNO</em>}
              {v.rules.target > 0 && <small className="un-oscore">{p.total} 分</small>}
              {v.backs[i] && v.backs[i]!.length > 0 && <span className="un-backs" title="他手牌朝外的那一面">{v.backs[i]!.slice(0, 14).map((f, k) => <i key={k} className={"un-back-chip " + (f.c ? "c-" + f.c : "wild")}>{f.k === "n" ? f.v : SYMBOL[f.k] || "★"}</i>)}</span>}
              {catchable === i && <i className="un-catch-mark" aria-hidden="true">没喊UNO</i>}
            </div>
          );
        })}
      </section>

      <section className="un-table">
        <div className={"un-dir " + (v.dir === 1 ? "cw" : "ccw") + (hit?.spin ? " spin" : "")} aria-label={v.dir === 1 ? "顺时针" : "逆时针"} />
        <button ref={deckRef} className={"un-deck" + (myTurn && v.drawnId === null ? " ready" : "")} data-testid="un-draw-pile" disabled={!myTurn || v.drawnId !== null || busy} onClick={drawCard} aria-label="摸牌堆">
          <FlipSideCtx.Provider value={v.deckBack ? (v.side === "light" ? "dark" : "light") : null}><CardFace card={v.deckBack ? { id: -9, ...v.deckBack } : null} size="lg" /></FlipSideCtx.Provider>
          <small>{v.deckCount}{v.deckBack ? " · 背面" : ""}</small>
        </button>
        <div className={"un-pile c-" + v.color} ref={pileRef}>
          <i className="un-pile-glow" aria-hidden="true" />
          {v.recent.slice(-3, -1).map((c, k) => <div key={c.id} className={"un-pile-under u" + k}><CardFace card={c} size="lg" /></div>)}
          <div key={v.top.id} className={"un-pile-top" + ((([...v.log].reverse().find((e) => e.t === "play") as { by: number } | undefined)?.by === me) ? " mine" : "")}><CardFace card={v.top} size="lg" /></div>
          <span key={v.color} className={"un-color-dot c-" + v.color}>{COLOR_CN[v.color]}</span>
          {v.pending > 0 && <span key={v.pending} className="un-pending" data-testid="un-pending">+{v.pending}</span>}
        </div>
      </section>

      <p className="un-log" aria-live="polite">{last ? eventText(last, name) : ""}</p>

      <section className="un-bar">
        {v.phase === "ROULETTE" && v.roulette?.victim === me ? (
          <div className="un-prompt">{v.roulette?.why === "flip" ? "翻过来是万能牌，你来选颜色" : "颜色轮盘！选一种颜色，一直翻到这个颜色为止"} <ColorRow dark={v.side === "dark"} onPick={(c) => void send({ type: "PICK", color: c })} /></div>
        ) : v.phase === "ROULETTE" ? (
          <div className="un-prompt">等 {name(v.roulette!.victim)} 选颜色…</div>
        ) : myTurn ? (
          <div className="un-actions">
            <span key={String(v.pending) + v.drawnId + v.drawColor} className="un-yourturn">{v.drawColor ? `被抽${COLOR_CN[v.color]}` : v.pending > 0 ? `被罚 +${v.pending}` : v.drawnId !== null ? "摸到一张能出的" : "轮到你"}</span>
            {v.canChallenge && <button className="un-btn un-warn" data-testid="un-challenge" onClick={() => void send({ type: "CHALLENGE" })}>质疑{v.top.k === "w4" ? " +4" : ""}</button>}
            {v.drawnId !== null
              ? <button className="un-btn" data-testid="un-pass" onClick={() => void send({ type: "PASS" })}>留着，不出</button>
              : <button className="un-btn" data-testid="un-draw" disabled={busy} onClick={drawCard}>{v.drawColor ? `摸到${COLOR_CN[v.color]}为止` : v.pending > 0 ? `摸 ${v.pending} 张` : v.rules.drawUntil ? "摸到能出" : "摸一张"}</button>}
          </div>
        ) : (
          <div className="un-prompt">{v.players[me]?.out ? "你已出局，看大家打完" : <>等 {name(v.turn)} 出牌…{(() => { const k = others.indexOf(v.turn); const left = k < 0 ? 0 : n - 1 - k - 1; return <small className="un-eta">{left <= 0 ? "下一个就是你" : `再过 ${left} 人到你`}</small>; })()}</>}</div>
        )}
        {v.rules.mode === "mercy" && myCount >= 15 && <span className={"un-mercy-warn" + (myCount >= 21 ? " hot" : "")} title="手牌满 25 张出局">{myCount}<small>/{MERCY_LIMIT}</small></span>}
        {catchable !== null && (
          <button key={catchable} className="un-hammer" data-testid="un-catch" onClick={() => void send({ type: "CATCH", target: catchable })} aria-label={"锤 " + name(catchable) + "，罚他摸 2 张"}>
            <HammerIcon /><span><b>锤他</b><small>{name(catchable)}</small></span>
          </button>
        )}
        <button className={"un-uno-btn" + (canUno ? " ready" : "")} data-testid="un-uno" disabled={!canUno} onClick={() => void send({ type: "UNO" })}><span>UNO!</span></button>
      </section>

      <section ref={handRef} className={"un-hand" + (myTurn ? " my-turn" : "") + (hit?.seat === me ? " hit" : "")} style={{ "--n": Math.max(hand.length - 1, 1) } as React.CSSProperties} data-testid="un-hand">
        {hand.map((c, k) => {
          const ok = v.playable.includes(c.id);
          return <CardFace key={c.id} card={c} tid={"un-card-" + c.id} fresh={fresh.has(c.id) ? k : undefined} dim={myTurn && !ok} lift={ok && (myTurn || v.rules.jumpIn)} onClick={(el) => tapCard(c, el)} />;
        })}
      </section>

      <FxLayer fx={fx} />
      {wildFor && <Modal onClose={() => setWildFor(null)} title="选一种颜色">
        <ColorRow dark={v.side === "dark"} onPick={pickColor} />
      </Modal>}
      {sevenFor && <Modal onClose={() => setSevenFor(null)} title="出 7：和谁换手牌？">
        <div className="un-targets">
          {others.filter((i) => !v.players[i].out).map((i) => (
            <button key={i} className="un-btn" onClick={() => { const c = sevenFor.card; setSevenFor(null); playCard(c, undefined, i); }}>{name(i)} · {v.players[i].count} 张</button>
          ))}
        </div>
      </Modal>}
      {afk !== null && canAfk(afk) && (
        <Modal
          onClose={() => setAfk(null)}
          title={`${name(afk)} 好像挂机了？`}
          restoreFocus={() => {
            const trigger = afkTrigger.current;
            return !afkConfirmed.current && trigger?.isConnected && trigger.tabIndex >= 0
              ? trigger : rulesButton.current;
          }}
        >
          <div className="un-afk-sheet">
            <p className="un-afk-tip">
              让人机接替后，人机会替他把这局打完，他会被移出本局（下一局可以重新加入）。
              {!seatPlayer(afk)?.connected && " 他现在已经离线。"}
            </p>
            {host ? (
              <button className="un-btn un-primary" disabled={busy} data-testid="un-takeover" onClick={() => { afkConfirmed.current = true; void send({ type: "TAKEOVER", seat: afk }); setAfk(null); }}>
                让人机接替他
              </button>
            ) : vote && vote.target !== afk ? (
              <p className="un-afk-tip">已经有一个投票在进行，等它结束再发起。</p>
            ) : (
              <button
                className="un-btn un-primary"
                disabled={busy || (vote?.target === afk && vote.mine)}
                data-testid="un-vote-start"
                onClick={() => { afkConfirmed.current = true; void send({ type: "VOTE_KICK", seat: afk }); setAfk(null); }}
              >
                {vote?.target === afk ? (vote.mine ? "你已同意" : "同意投票") : "发起投票让人机接替"}（需要 {Math.max(1, Math.floor(snap.seats.filter((id, j) => { if (j === afk) return false; const x = snap.players.find((p) => p.playerId === id); return !!x && !x.bot; }).length / 2) + 1)} 票）
              </button>
            )}
          </div>
        </Modal>
      )}
      {rulesOpen && <RulesModal rules={v.rules} onClose={() => setRulesOpen(false)} />}
    </div>
    </FlipSideCtx.Provider>
  );
}

function ColorRow({ onPick, dark }: { onPick: (c: Color) => void; dark?: boolean }) {
  return (
    <div className="un-colors" data-testid="un-colors">
      {(dark ? DARK_COLORS : COLORS).map((c) => <button key={c} className={"un-color c-" + c} data-testid={"un-color-" + c} onClick={() => onPick(c)}><span>{COLOR_NAME[c]}</span></button>)}
    </div>
  );
}

const UNO_MODAL_FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]';

function Modal({ title, children, onClose, restoreFocus }: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  restoreFocus?: () => HTMLElement | null;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef(restoreFocus);
  restoreRef.current = restoreFocus;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    // Never put initial keyboard focus on a destructive takeover.
    cancelRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      // Run after React removes this dialog (and after any native focus restoration).
      queueMicrotask(() => {
        if (dialog.isConnected || document.querySelector(".un-modal[open]")) return;
        const preferred = restoreRef.current?.() ?? opener;
        if (preferred?.isConnected && preferred.tabIndex >= 0 && !preferred.matches(":disabled")) preferred.focus();
      });
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="un-modal"
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const focusable = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(UNO_MODAL_FOCUSABLE))
          .filter((el) => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length);
        const first = focusable[0], last = focusable.at(-1);
        if (!first || !last) return;
        if (e.shiftKey && (document.activeElement === first || !e.currentTarget.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !e.currentTarget.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }}
    >
      <div className="un-modal-card">
        <h3 id={titleId}>{title}</h3>
        {children}
        <button ref={cancelRef} className="un-btn un-ghost" onClick={onClose}>取消</button>
      </div>
    </dialog>
  );
}

/* ---------- 结算 ---------- */

function RoundSheet({ net, snap, party, host, me }: { net: Net; snap: UNRoomSnapshot; party: boolean; host: boolean; me: number }) {
  const v = snap.view!;
  const r = v.results[v.results.length - 1];
  const done = v.phase === "FINISHED";
  const order = done && v.ranking ? v.ranking : v.players.map((_, i) => i).sort((a, b) => (a === r.winner ? -1 : b === r.winner ? 1 : 0));
  const left = (i: number) => r.hands[i].reduce((t, c) => t + cardPoints(c, v.rules.mode), 0);
  const [readyBusy, setReadyBusy] = useState(false);
  return (
    <div className="un-panel un-final" data-testid={done ? "un-final" : "un-round-end"}>
      {r.winner === me && <div className="un-confetti" aria-hidden="true">{Array.from({ length: 36 }, (_, k) => <i key={k} style={{ left: (k * 37) % 100 + "%", background: ["#ed1c24", "#ffde00", "#00a651", "#0072bc"][k % 4], animationDuration: 2.2 + (k % 5) * 0.35 + "s", animationDelay: (k % 9) * 0.12 + "s" }} />)}</div>}
      <section className="un-final-hero">
        <div className="un-crown" aria-hidden="true">👑</div>
        <h2>{r.winner === me ? "你赢了！" : `${v.players[r.winner].name} 赢了`}</h2>
        <p>{done ? (v.rules.target ? `先到 ${v.rules.target} 分` : "第一个出完手牌") : `第 ${r.round} 局 · 赢家拿走 ${r.scores[r.winner]} 分`}</p>
      </section>
      <ol className="un-rank">
        {order.map((i, k) => (
          <li key={i} className={(i === me ? "me " : "") + (i === r.winner ? "win" : "")}>
            <span className="un-rk">{k + 1}</span>
            <b>{v.players[i].name}</b>
            <span className="un-left">
              {r.outs.includes(i) ? <em>出局</em> : r.hands[i].length ? <>{r.hands[i].slice(0, 10).map((c) => <CardFace key={c.id} card={c} size="sm" />)}{r.hands[i].length > 10 && <i>+{r.hands[i].length - 10}</i>}</> : <em>出完了</em>}
            </span>
            <span className="un-pts">{v.rules.target ? `${v.players[i].total} 分` : `剩 ${left(i)} 分`}</span>
          </li>
        ))}
      </ol>
      <div className="un-final-tools" />
      {!done
        ? <button className="un-btn un-primary" data-testid="un-next" disabled={v.players[me]?.ready || readyBusy} onClick={async () => { setReadyBusy(true); await net.send({ type: "READY", version: snap.version }); setReadyBusy(false); }}>
            {v.players[me]?.ready ? `等其他人…（${v.players.filter((p) => p.ready).length}/${v.players.length}）` : "下一局"}
          </button>
        : host
          ? <button className="un-btn un-primary" data-testid="un-again" onClick={() => void net.lobby({ type: "START" })}>再来一场</button>
          : <p className="un-wait">等房主再开一场…</p>}
      {done && !party && <a className="un-btn un-ghost" href="/">回大厅</a>}
    </div>
  );
}

/* ---------- 规则 ---------- */

function RulesModal({ rules, onClose }: { rules: UNRules; onClose: () => void }) {
  const mercy = rules.mode === "mercy";
  return (
    <div className="un-modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="un-modal-card un-rules" onClick={(e) => e.stopPropagation()}>
        <h3>{mercy ? "无情版规则" : rules.mode === "flip" ? "Flip 翻转版规则" : "经典版规则"}</h3>
        <ol>
          <li>每人 7 张。轮到你时，出一张和桌面<b>同色</b>、<b>同数字</b>或<b>同符号</b>的牌；万能牌任何时候都能出，并指定下一种颜色。</li>
          <li>{mercy || rules.drawUntil ? "不能出就一直摸，直到摸到能出的牌（可以出也可以留着）。" : "不能出就摸一张：摸到的这张能出可以马上出，否则轮到下家。"}</li>
          <li>功能牌：<b>跳过</b>下家停一轮；<b>反转</b>换方向（两人局等于跳过）；<b>+2</b>下家摸 2 张并停一轮；<b>万能+4</b>下家摸 4 张并停一轮。</li>
          {!mercy && rules.challenge && <li><b>+4 质疑</b>：万能+4 只能在手里没有当前颜色时出。被 +4 的人可以质疑：对方真违规就由对方摸 4 张；没违规质疑者摸 6 张。</li>}
          {(mercy || rules.stack) && <li><b>叠加</b>：被罚时可以用{mercy ? "相同或更大的罚牌" : "同样的罚牌"}接上，罚牌累加给下一个人，接不住的人摸全部。</li>}
          {(mercy || rules.sevenZero) && <li><b>7</b>：和任选一个人换手牌；<b>0</b>：所有人按出牌方向把手牌传给下一位。</li>}
          {rules.jumpIn && <li><b>抢出</b>：手里有和桌面完全一样的牌（同色同数字/符号），不轮到你也能抢着出，从你接着往下走。</li>}
          {mercy && <li>无情版新牌：<b>弃同色</b>把手里同色的牌全部扔掉；<b>全员跳过</b>你再出一张；<b>万能反转+4</b>先反转方向再让下家摸 4；<b>+6 / +10</b>；<b>颜色轮盘</b>下家选一种颜色，一直翻牌直到翻到这个颜色，全部收进手里。</li>}
          {rules.mode === "flip" && <li><b>双面牌</b>：每张牌都有亮面和暗面。你拿在手里看到的是自己这一面，<b>别人看得到你手牌朝外的另一面</b>（显示在每个人名字下面），摸牌堆顶上也露着另一面。</li>}
          {rules.mode === "flip" && <li><b>翻转</b>：打出后所有牌（手牌、牌堆、弃牌堆）一起翻面，之后按另一面继续。翻过来顶上是万能牌时，由出翻转的人选颜色。</li>}
          {rules.mode === "flip" && <li>亮面：<b>+1</b> 下家摸 1 张停一轮；<b>万能+2</b> 下家摸 2 张停一轮。暗面：<b>+5</b> 下家摸 5 张停一轮；<b>全员跳过</b> 你再出一张；<b>万能抽色</b> 你指定颜色，下家一直摸到这个颜色为止并停一轮。</li>}
          {mercy && <li><b>仁慈规则</b>：手牌达到 {MERCY_LIMIT} 张直接出局。只剩一个人时他赢。</li>}
          <li>剩 2 张出倒数第二张时要按 <b>UNO!</b>。没喊被别人抓到（在下家行动前），罚摸 2 张。</li>
          <li>{rules.target ? (rules.mode === "flip" ? `第一个出完的人拿走其他人手里的牌分（按当时朝上那一面：数字=面值，+1 10，+5/反转/跳过/翻转 20，全员跳过 30，万能 40，万能+2 50，万能抽色 60），先到 ${rules.target} 分赢。` : `第一个出完的人拿走其他人手里的牌分（数字=面值，功能牌 20，万能 50${mercy ? "，每淘汰一人 250" : ""}），先到 ${rules.target} 分赢。`) : "第一个出完手牌的人赢。"}</li>
        </ol>
        <button className="un-btn un-primary" onClick={onClose}>知道了</button>
      </div>
    </div>
  );
}
