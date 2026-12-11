// 画物语：原创说书人猜图派对游戏的界面。规则与布局见 docs/hua-wu-yu/01-接入方案.md。
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { feel, soundOn, setSoundOn } from "../drawing/feel.ts";
import { RollingNumber, staggerStyle, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import type { HWSnapshot } from "../../../../packages/shared/src/hw-protocol.ts";
import { CARD_BY_ID, MAX_CLUE_LEN, MIN_PLAYERS, TARGETS, VARIANTS, variantAllows, partnerOf, type HWRound, type HWVariant } from "../../../../packages/hua-wu-yu/src/index.ts";
import { useHWRoom } from "./hw-net.ts";
import { getNickname, setNickname } from "../nickname.ts";
import "../fonts/zcool-xiaowei.css";
import "./hw.css";

type Room = ReturnType<typeof useHWRoom>;
type View = NonNullable<HWSnapshot["view"]>;
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
/** 玩家颜色：计分墨点、归属标签都用它 */
const INKS = ["#c0504d", "#3f6fb5", "#d69a2d", "#4f9a6a", "#8a5bb0", "#d4743f", "#3d9aa6", "#b5577f", "#7a8c3c", "#5b6fd6", "#a8743a", "#3aa384"];
const VNAME: Record<HWVariant, string> = { classic: "经典", double: "双票", party: "派对", teams: "组队" };
const VDESC: Record<HWVariant, string> = {
  classic: "说书人出一张图，大家混进一张，猜哪张是说书人的",
  double: "每人两票，可以分开投，也可以押同一张翻倍",
  party: "说书人先说线索，所有人都交图，投「最多人会选」的那张；说书人还会埋陷阱",
  teams: "两人一队共用分数，一人交图、队友投票",
};
const countText = (v: HWVariant) => { const c = VARIANTS.find((x) => x.id === v)!.counts; return c.length > 3 ? `${c[0]}–${c[c.length - 1]} 人` : c.join("、") + " 人"; };
const ink = (i: number) => INKS[i % INKS.length];

/* ---------- 卡牌 ---------- */

/** 一张卡：有插画显示插画，没有插画时显示题材文字（插画还在绘制）。 */
function Card({ id, onClick, selected, dim, tag, testid, big, fly, stamp }: { id: string; onClick?: () => void; selected?: boolean; dim?: boolean; tag?: React.ReactNode; testid?: string; big?: boolean; fly?: boolean; stamp?: string }) {
  const info = CARD_BY_ID.get(id);
  const [broken, setBroken] = useState(false);
  const art = info?.art && !broken;
  const body = (
    <>
      {art ? (
        <img src={`/assets/hua-wu-yu/cards/${id}-512.webp`} alt={info?.concept || "画物语卡牌"} loading="lazy" draggable={false} onError={() => setBroken(true)} />
      ) : (
        <span className="hw-textcard">
          <i className="hw-textcard-orn" aria-hidden="true" />
          <q>{info?.concept ?? "（未知的卡）"}</q>
          {big && <small>这张卡的插画还在绘制中，先看文字想象画面</small>}
        </span>
      )}
      {tag && <span className="hw-card-tag">{tag}</span>}
      {selected && !big && <span className="hw-pick" aria-hidden="true">✓</span>}
      {stamp && <span className="hw-stamp">{stamp}</span>}
    </>
  );
  const cls = "hw-card" + (selected ? " on" : "") + (dim ? " dim" : "") + (big ? " big" : "") + (fly ? " fly" : "");
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} data-card={id} data-testid={testid} aria-pressed={selected}>{body}</button>
  ) : (
    <div className={cls} data-card={id} data-testid={testid}>{body}</div>
  );
}

/** 卡背：深靛蓝底、金色细框和月亮纹章。翻牌、暗中交出的牌都用它。 */
function CardBack({ small }: { small?: boolean }) {
  return (
    <span className={"hw-cardback" + (small ? " small" : "")} aria-hidden="true">
      <svg viewBox="0 0 100 150" preserveAspectRatio="none">
        <rect x="7" y="7" width="86" height="136" rx="5" fill="none" stroke="#d9b46a" strokeWidth="0.8" opacity="0.8" />
        <rect x="10" y="10" width="80" height="130" rx="3.5" fill="none" stroke="#d9b46a" strokeWidth="0.35" opacity="0.6" />
        <circle cx="50" cy="75" r="17" fill="none" stroke="#d9b46a" strokeWidth="0.6" opacity="0.7" />
        <path d="M55 64a12 12 0 1 0 0 22a9.5 9.5 0 1 1 0-22z" fill="#e8c983" />
        <circle cx="41" cy="70" r="1.1" fill="#f3e1b0" /><circle cx="44" cy="82" r="0.8" fill="#f3e1b0" /><circle cx="61" cy="78" r="0.9" fill="#f3e1b0" />
        <path d="M50 20l1.4 3.6 3.6 1.4-3.6 1.4-1.4 3.6-1.4-3.6-3.6-1.4 3.6-1.4z M50 120l1.4 3.6 3.6 1.4-3.6 1.4-1.4 3.6-1.4-3.6-3.6-1.4 3.6-1.4z" fill="#d9b46a" opacity="0.8" />
      </svg>
    </span>
  );
}

/** 桌面上已经交出的牌（背面朝上），还没交的留空位。 */
function Pile({ v }: { v: View }) {
  const n = v.players.length;
  let slots: boolean[];
  if (v.variant === "party") slots = v.players.map((_, i) => !!v.submitted[i]);
  else if (v.variant === "teams") {
    const half = n / 2;
    slots = [true];
    for (let t = 0; t < half; t++) slots.push(!!v.submitted[t] || !!v.submitted[t + half]);
  } else {
    slots = [true];
    v.players.forEach((_, i) => { if (i !== v.storyteller) for (let k = 0; k < v.submitCount; k++) slots.push(!!v.submitted[i]); });
  }
  return (
    <div className="hw-pile" aria-label={`桌上已有 ${slots.filter(Boolean).length} 张牌`}>
      {slots.map((on, i) => (on ? <CardBack key={i} small /> : <span key={i} className="hw-pile-slot" />))}
    </div>
  );
}

/** 全屏看大图：左右切换，底部是这一步的主要操作。点空白或「关闭」退出。 */
function Preview({ ids, index, onIndex, onClose, action, tags }: { ids: string[]; index: number; onIndex: (i: number) => void; onClose: () => void; action?: (i: number) => { label: string; disabled?: string; run?: () => void }; tags?: (i: number) => React.ReactNode }) {
  const a = action?.(index);
  const startX = useRef<number | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
      if (e.key === "ArrowRight" && index < ids.length - 1) onIndex(index + 1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [index, ids.length]);
  return (
    <div className="hw-preview" role="dialog" aria-label="看大图" onClick={(e) => e.target === e.currentTarget && onClose()}
      onTouchStart={(e) => (startX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (startX.current === null) return;
        const dx = e.changedTouches[0].clientX - startX.current;
        startX.current = null;
        if (dx > 50 && index > 0) onIndex(index - 1);
        if (dx < -50 && index < ids.length - 1) onIndex(index + 1);
      }}>
      <div className="hw-preview-card"><Card id={ids[index]} big tag={tags?.(index)} /></div>
      <div className="hw-preview-bar">
        <button type="button" className="hw-ghost" disabled={index === 0} onClick={() => onIndex(index - 1)}>‹ 上一张</button>
        <span>{index + 1} / {ids.length}</span>
        <button type="button" className="hw-ghost" disabled={index === ids.length - 1} onClick={() => onIndex(index + 1)}>下一张 ›</button>
      </div>
      <div className="hw-preview-actions">
        {a && <button type="button" className="hw-primary" disabled={!!a.disabled || !a.run} onClick={() => { a.run?.(); onClose(); }}>{a.disabled ?? a.label}</button>}
        <button type="button" className="hw-secondary" onClick={onClose}>关闭大图</button>
      </div>
    </div>
  );
}

/* ---------- 标题、规则 ---------- */

function Logo({ small }: { small?: boolean }) {
  return (
    <div className={"hw-logo" + (small ? " small" : "")}>
      {!small && (
        <div className="hw-logo-fan" aria-hidden="true">
          {["hw-085", "hw-017", "hw-041"].map((id) => <i key={id}><img src={`/assets/hua-wu-yu/cards/${id}-512.webp`} alt="" draggable={false} /></i>)}
        </div>
      )}
      <h1>画物语</h1>
      {!small && <p>3–12 人 · 看图说一句话，猜猜哪张是说书人的</p>}
    </div>
  );
}

function VariantRules({ variant }: { variant: HWVariant }) {
  if (variant === "double")
    return <ol><li>流程和经典一样，但猜的人每人有<b>两票</b>：可以投两张不同的图求稳，也可以两票押同一张。不能投自己的图。</li><li><b>计分</b>：所有票都投中说书人的图，说书人 0 分，其他人各 4 分；一票都没投中，说书人 0 分，其他人各 2 分；否则说书人 3 分，每张投中的票 3 分（两票都中就是 6 分）。你的图每得一票，你加 1 分。</li></ol>;
  if (variant === "party")
    return <ol><li>每人 4 张图。说书人<b>先说线索、不出图</b>，然后所有人（包括说书人）各交一张最像的图。</li><li>所有人都投一票，投给你觉得<b>最多人会选</b>的那张，可以投自己的图。说书人再暗中给一张图埋<b>陷阱</b>。</li><li><b>计分</b>：投中陷阱的人 0 分；一张图只有你一个人投，0 分；其他人得「自己投的那张图的票数」。</li><li>每轮补满手牌后，所有人把手牌<b>传给下一位</b>。</li></ol>;
  if (variant === "teams")
    return <ol><li>两人一队，队友坐对面，<b>共用分数</b>，每人 4 张图。</li><li>说书人出图说线索后，说书人的队友交一张图；其他每队商量好由谁交图（谁先交就是谁），另一个人负责投票。说书人那队不投票，不能投自己队的图。</li><li><b>计分</b>（记到队伍）：全中或全不中，说书人队 0 分，其他队各 2 分；否则说书人队和投中的队各 3 分。每张图每得一票，交图那队加 1 分。</li></ol>;
  return null;
}

function RulesText({ variant = "classic" }: { variant?: HWVariant }) {
  return (
    <>
      {variant !== "classic" && <><h3 className="hw-h">本局玩法：{VNAME[variant]}</h3><VariantRules variant={variant} /><h3 className="hw-h">经典玩法</h3></>}
      <ol>
        <li>每人 6 张图卡（3 人局 7 张），只有自己看得到。大家轮流当<b>说书人</b>。</li>
        <li>说书人从手里选一张图，说<b>一句线索</b>：一个词、一句诗、一个声音都行。</li>
        <li>其他人从自己手里挑一张最像这句线索的图，暗中交出（3 人局每人交 2 张）。</li>
        <li>所有交出的图和说书人的图洗乱摊开。除说书人外每人投一票，猜哪张是说书人的；不能投自己的图。</li>
        <li><b>计分</b>：所有人都猜中，或没有一个人猜中，说书人 0 分，其他人各 2 分；否则说书人和猜中的人各 3 分。另外，你的图每骗到一票，你加 1 分。</li>
        <li>有人到达终局分数（20 / 30 / 40，房主选），或牌不够补时，看完这一轮就结束，分数最高的人获胜。</li>
      </ol>
      <p className="hw-note"><b>窍门</b>：线索太直白，大家都猜中，你一分没有；太玄，没人懂，也是 0 分。要说得「有人懂、有人不懂」。<b>打字模式</b>线索写在手机上；<b>语音模式</b>开着语音直接说，线索也可以顺手写一下。</p>
      {variant === "classic" && <p className="hw-note"><b>其他玩法</b>（房间里选）：双票 3–12 人、派对 6–12 人、组队 8/10/12 人，规则来自官方。</p>}
      <p className="hw-note">部分卡图来自开源游戏 Card Stories（Farsides，画师 Tartaruga Feliz），按 CC BY-SA 3.0 授权使用，已裁成竖版卡面。</p>
    </>
  );
}
function Rules({ variant }: { variant?: HWVariant }) {
  return (
    <details className="hw-panel hw-rules">
      <summary>怎么玩</summary>
      <RulesText variant={variant} />
    </details>
  );
}

/* ---------- 入口与大厅 ---------- */

export function HuaWuYu(credentials: { code?: string; token?: string } = {}) {
  const room = useHWRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  const sv = s?.view;
  useSeenSync("hw", { code: s?.code, seated: s?.mySeat != null, inGame: !!sv && sv.phase !== "FINISHED" }, [...(sv?.hand ?? []), ...(sv?.table ?? [])], (ids) => room.act({ type: "SEEN", ids }));
  const [name, setName] = useState(() => getNickname() || storage.get("hw:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); setNickname(n); }; // 全站统一昵称
  if (!s || s.mySeat === null) {
    return tokenRoomView(room, "hw", !!credentials.code, "hw-chip", (
      <main className="hw-app hw-entry">
        <Paper />
        <a className="hw-back" href="/">‹ 回大厅</a>
        <Logo />
        <section className="hw-panel hw-form">
          <label>昵称<input value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button className="hw-primary" disabled={room.pending} onClick={() => room.claim(name)}>坐进房间 {s.code}</button>
          ) : (
            <>
              <button className="hw-primary" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>
              <div className="hw-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button className="hw-secondary" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>{code.length === 4 ? "加入这个房间" : "填 4 位房间号"}</button>
              </div>
            </>
          )}
          {room.error && <p className="hw-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    ));
  }
  return tokenRoomView(room, "hw", !!credentials.code, "hw-chip", s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />, ".hw-top, .hw-head");
}

function Paper() {
  return <div className="hw-paper" aria-hidden="true" />;
}

function Lobby({ room, s }: { room: Room; s: HWSnapshot }) {
  const me = s.players[s.mySeat!];
  const host = s.hostId === me.id;
  const full = s.players.length === s.settings.count;
  const allReady = full && s.players.every((p) => p.ready);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=hw&room=" + s.code); toast("已复制邀请链接", "success"); } catch {}
  };
  const set = (patch: Partial<HWSnapshot["settings"]>) => room.act({ type: "SET_SETTINGS", ...s.settings, variant: s.settings.variant ?? "classic", ...patch });
  const variant: HWVariant = s.settings.variant ?? "classic";
  const counts = VARIANTS.find((x) => x.id === variant)!.counts;
  const seated = Math.max(MIN_PLAYERS, s.players.length);
  /** 换玩法时人数跟着调到这个玩法允许的、不少于已入座的最近人数 */
  const fit = (v: HWVariant) => VARIANTS.find((x) => x.id === v)!.counts.find((c) => c >= Math.max(s.players.length, s.settings.count)) ?? VARIANTS.find((x) => x.id === v)!.counts.filter((c) => c >= s.players.length).pop();
  const prevCount = [...counts].reverse().find((c) => c < s.settings.count && c >= seated);
  const nextCount = counts.find((c) => c > s.settings.count);
  return (
    <main className="hw-app hw-lobby">
      <Paper />
      <a className="hw-back" href="/">‹ 回大厅</a>
      <header className="hw-head">
        <Logo small />
        <button className="hw-code" onClick={share}><span>房间号</span><b>{s.code}</b><small>点这里复制邀请链接</small></button>
      </header>
      <section className="hw-panel">
        <h2 className="hw-h">玩法</h2>
        <div className="hw-seg two" role="radiogroup">
          {VARIANTS.map((x) => {
            const f = fit(x.id);
            return (
              <button key={x.id} role="radio" aria-checked={variant === x.id} className={variant === x.id ? "on" : ""} disabled={!host || f === undefined} onClick={() => f !== undefined && set({ variant: x.id, count: f })}>
                <b>{x.name} <small className="hw-vcount">{countText(x.id)}</small></b>
                <small>{f === undefined ? "已入座的人太多" : VDESC[x.id]}</small>
              </button>
            );
          })}
        </div>
        <h2 className="hw-h">线索怎么说</h2>
        <div className="hw-seg" role="radiogroup">
          {(["text", "voice"] as const).map((m) => (
            <button key={m} role="radio" aria-checked={s.settings.mode === m} className={s.settings.mode === m ? "on" : ""} disabled={!host} onClick={() => set({ mode: m })}>
              <b>{m === "text" ? "打字" : "语音"}</b>
              <small>{m === "text" ? "说书人把线索写在手机上" : "开着语音直接说，线索可写可不写"}</small>
            </button>
          ))}
        </div>
        <h2 className="hw-h">到多少分结束</h2>
        <div className="hw-seg three" role="radiogroup">
          {TARGETS.map((t) => (
            <button key={t} role="radio" aria-checked={s.settings.target === t} className={s.settings.target === t ? "on" : ""} disabled={!host} onClick={() => set({ target: t })}>
              <b>{t} 分</b>
              <small>{t === 20 ? "约 20 分钟" : t === 30 ? "约 30 分钟" : "约 45 分钟"}</small>
            </button>
          ))}
        </div>
        {!host && <p className="hw-hint">由房主选择</p>}
      </section>
      <section className="hw-panel">
        <div className="hw-row">
          <h2 className="hw-h">座位 {s.players.length}/{s.settings.count}</h2>
          {host && (
            <div className="hw-stepper">
              <button disabled={prevCount === undefined} onClick={() => prevCount !== undefined && set({ count: prevCount })} aria-label="减少座位">−</button>
              <span>{s.settings.count} 人</span>
              <button disabled={nextCount === undefined} onClick={() => nextCount !== undefined && set({ count: nextCount })} aria-label="增加座位">+</button>
            </div>
          )}
        </div>
        <ul className="hw-seats">
          {Array.from({ length: s.settings.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                <span className="hw-dot" style={{ background: p ? ink(i) : undefined }} />
                <span className="hw-seat-name">{p ? p.name : "等待加入"}{variant === "teams" && <em className="team">第 {(i % (s.settings.count / 2)) + 1} 队</em>}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em className="me">我</em>}</span>
                {p && <span className="hw-seat-state">{p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {p && p.id !== me.id && <button className="hw-ghost small" onClick={() => room.act({ type: "SWAP_SEAT", target: i })}>和 TA 换座</button>}
              </li>
            );
          })}
        </ul>
        {host && <HostKickList players={s.players} me={me.id} onKick={(id) => room.act({ type: "KICK", target: s.players.findIndex((p) => p.id === id) })} />}
      </section>
      <Rules variant={variant} />
      <div className="hw-dock">
        <button className={me.ready ? "hw-secondary" : "hw-primary"} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "我准备好了"}</button>
        {host && <button className="hw-primary" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "发牌开局" : full ? "等大家准备" : `还差 ${s.settings.count - s.players.length} 人`}</button>}
        <button className="hw-danger" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开房间</button>
      </div>
    </main>
  );
}

/* ---------- 对局 ---------- */

function useNow(offset: number) {
  const [now, setNow] = useState(Date.now() + offset);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() + offset), 250); return () => clearInterval(t); }, [offset]);
  return now;
}
function Countdown({ deadline, offset, ring }: { deadline: number | null; offset: number; ring?: boolean }) {
  const now = useNow(offset);
  const total = useRef<{ d: number | null; t: number }>({ d: null, t: 1 });
  if (deadline && total.current.d !== deadline) total.current = { d: deadline, t: Math.max(1, deadline - now) };
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  if (!ring) return <span className={"hw-timer" + (left <= 10 ? " low" : "")} aria-label={`剩 ${left} 秒`}>{left}s</span>;
  const frac = Math.max(0, Math.min(1, (deadline - now) / total.current.t));
  const C = 2 * Math.PI * 15;
  return (
    <span className={"hw-ring" + (left <= 10 ? " low" : "")} role="timer" aria-label={`剩 ${left} 秒`}>
      <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" className="bg" /><circle cx="18" cy="18" r="15" className="fg" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} /></svg>
      <b>{left}</b>
    </span>
  );
}

function Game({ room, s, v }: { room: Room; s: HWSnapshot; v: View }) {
  const me = s.mySeat!;
  const name = (i: number) => v.players[i]?.name ?? "";
  const isT = me === v.storyteller;
  const host = s.hostId === s.players[me]?.id;
  const offset = room.offset.current;
  const topRef = useRef<HTMLElement>(null);
  const [panel, setPanel] = useState<null | "rules" | "log">(null);
  const [sound, setSound] = useState(soundOn());
  const myTurn = (isT && v.phase === "TELL") || (v.phase === "SUBMIT" && v.canSubmit) || (v.phase === "VOTE" && v.voters.includes(me) && !v.voted[me]);
  const { turnFlash } = useTurnAlert(myTurn, { bannerRef: topRef });
  const prevLog = useRef(v.log.length);
  useEffect(() => {
    if (v.log.length > prevLog.current) {
      const l = v.log[v.log.length - 1];
      feel(l.gains[me] >= 3 ? "win" : l.gains[me] > 0 ? "stamp" : "lose");
    }
    prevLog.current = v.log.length;
  }, [v.log.length]);
  useEffect(() => { if (v.phase === "VOTE") feel("page"); }, [v.phase, v.round]);
  if (v.phase === "FINISHED") return <Final room={room} v={v} me={me} host={host} name={name} />;
  return (
    <main className={"hw-app hw-game phase-" + v.phase.toLowerCase()}>
      <header ref={topRef} className={"hw-top" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="hw-back inline" href="/">‹ 大厅</a>
        <div className="hw-status">
          <b>第 {v.round} 轮{v.variant !== "classic" && <small className="hw-vtag">{VNAME[v.variant]}</small>}</b>
          <span>{statusLine(v, me, name)}</span>
        </div>
        <Countdown deadline={s.deadline} offset={offset} ring />
        <button type="button" className="hw-chip" onClick={() => setPanel("log")}>菜单</button>
      </header>
      <Players v={v} me={me} name={name} />
      <section className="hw-main">
        <ClueBanner v={v} name={name} isT={isT} />
        <Stage room={room} v={v} me={me} isT={isT} name={name} deadline={s.deadline} offset={offset} />
      </section>
      {panel && (
        <div className="hw-sheet" role="dialog" onClick={(e) => e.target === e.currentTarget && setPanel(null)}>
          <div className="hw-sheet-body">
            <div className="hw-row">
              <div className="hw-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={panel === "log"} className={panel === "log" ? "on" : ""} onClick={() => setPanel("log")}>每轮记录</button>
                <button type="button" role="tab" aria-selected={panel === "rules"} className={panel === "rules" ? "on" : ""} onClick={() => setPanel("rules")}>怎么玩</button>
              </div>
              <button type="button" className="hw-secondary small" onClick={() => setPanel(null)}>关闭菜单</button>
            </div>
            <button type="button" className="hw-ghost small hw-sound" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); }}>{sound ? "音效：开（点一下关闭）" : "音效：关（点一下打开）"}</button>
            {panel === "rules" ? <RulesText variant={v.variant} /> : <History log={v.log} name={name} />}
          </div>
        </div>
      )}
    </main>
  );
}

/** 交图阶段还在等谁（组队按队显示） */
function submitWaiting(v: View, me: number, name: (i: number) => string) {
  const nm = (i: number) => (i === me ? "你" : name(i));
  const n = v.players.length;
  if (v.variant === "teams") {
    const half = n / 2;
    const out: string[] = [];
    const p = partnerOf(n, v.storyteller);
    if (!v.submitted[p]) out.push(nm(p));
    for (let t = 0; t < half; t++) if (t !== v.storyteller % half && !v.submitted[t] && !v.submitted[t + half]) out.push(`${nm(t)}/${nm(t + half)}`);
    return out;
  }
  return v.players.map((_, i) => i).filter((i) => (v.variant === "party" || i !== v.storyteller) && !v.submitted[i]).map(nm);
}

function statusLine(v: View, me: number, name: (i: number) => string) {
  const t = v.storyteller === me ? "你" : name(v.storyteller);
  if (v.phase === "TELL") return v.storyteller === me ? (v.variant === "party" ? "轮到你出题：先说一句线索" : "轮到你说书：选一张图，说一句线索") : v.variant === "party" ? `${t} 在想线索` : `${t} 在挑图想线索`;
  if (v.phase === "SUBMIT") return `等 ${submitWaiting(v, me, name).join("、") || "—"} 交图`;
  if (v.phase === "VOTE") return `等 ${v.voters.filter((i) => !v.voted[i]).map((i) => (i === me ? "你" : name(i))).join("、") || "—"} 投票`;
  if (v.phase === "REVEAL") return `揭晓 · ${v.ready.length}/${v.players.length} 人看完了`;
  return "";
}

/** 分数变化时在分数牌上飘出「+3」 */
function useGains(score: number[]) {
  const prev = useRef(score);
  const [gains, setGains] = useState<{ d: number; k: number }[]>([]);
  useEffect(() => {
    const g = score.map((x, i) => ({ d: x - (prev.current[i] ?? x), k: Date.now() + i }));
    prev.current = score;
    if (g.some((x) => x.d > 0)) {
      setGains(g);
      const t = setTimeout(() => setGains([]), 1800);
      return () => clearTimeout(t);
    }
  }, [score.join(",")]);
  return gains;
}

function Players({ v, me, name }: { v: View; me: number; name: (i: number) => string }) {
  const max = Math.max(v.target, ...v.score);
  const gains = useGains(v.score);
  return (
    <ol className="hw-players" aria-label="分数">
      {v.players.map((_, i) => {
        const done = v.phase === "SUBMIT" ? v.submitted[i] : v.phase === "VOTE" ? v.voted[i] : v.phase === "REVEAL" ? v.ready.includes(i) : false;
        return (
          <li key={i} className={(i === v.storyteller ? "teller " : "") + (i === me ? "me " : "") + (done ? "done" : "")} style={{ "--pc": ink(i) } as React.CSSProperties}>
            <span className="hw-pname">{i === me ? "我" : name(i)}</span>
            <b><RollingNumber value={v.score[i]} /></b>
            <span className="hw-track" aria-hidden="true"><i style={{ width: `${Math.min(100, (v.score[i] / max) * 100)}%` }} /></span>
            {i === v.storyteller && <em className="hw-tag-teller">{v.variant === "party" ? "出题" : "说书"}</em>}
            {v.partner === i && <em className="hw-tag-team">队友</em>}
            {done && (i !== v.storyteller || v.variant === "party") && <em className="hw-tag-done">✓</em>}
            {gains[i]?.d > 0 && <i key={gains[i].k} className="hw-float">+{gains[i].d}</i>}
          </li>
        );
      })}
    </ol>
  );
}

function ClueBanner({ v, name, isT }: { v: View; name: (i: number) => string; isT: boolean }) {
  if (v.phase === "TELL") return null;
  const clue = v.phase === "REVEAL" ? v.last?.clue ?? "" : v.clue;
  if (v.phase === "REVEAL" && v.last?.kind === "void") return null;
  return (
    <div className="hw-clue">
      <span>{isT ? "你的线索" : `${name(v.storyteller)} 的线索`}</span>
      <q>{clue || (v.mode === "voice" ? "（口头说的，听语音）" : "—")}</q>
    </div>
  );
}

function Stage({ room, v, me, isT, name, deadline, offset }: { room: Room; v: View; me: number; isT: boolean; name: (i: number) => string; deadline: number | null; offset: number }) {
  if (v.phase === "TELL") {
    if (isT) return v.variant === "party" ? <TellClue room={room} v={v} /> : <Tell room={room} v={v} />;
    return <HandView v={v} note={v.variant === "party" ? `${name(v.storyteller)} 正在想线索，想好后大家（包括 TA）都从手里挑一张最像的图。` : `${name(v.storyteller)} 正在挑图想线索。先看看自己的手牌，想想哪张可能用得上。`} />;
  }
  if (v.phase === "SUBMIT") {
    if (v.mySubmitted || v.canSubmit) return <Submit room={room} v={v} name={name} />;
    if (isT) return <TellerWait v={v} me={me} name={name} />;
    return <PartnerWait v={v} me={me} name={name} />;
  }
  if (v.phase === "VOTE") return <Vote room={room} v={v} me={me} isT={isT} name={name} />;
  if (v.phase === "REVEAL") return <Reveal room={room} v={v} me={me} name={name} deadline={deadline} offset={offset} />;
  return null;
}

/**
 * 牌桌上 5 张以上（6–12 人局）时按实际剩余空间算列数和牌宽：
 * 在「卡牌顶边」到「底栏、得分条」之间放下所有牌，取让牌最大的列数。3～4 张沿用 CSS 里调好的布局。
 */
function useFitGrid(n: number, on: boolean, key: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ cols: number; w: number; dots: boolean } | null>(null);
  // 用 layout effect：在浏览器画第一帧之前就排好，避免先闪一下超大的牌
  useLayoutEffect(() => {
    if (!on) return;
    const measure = () => {
      const el = ref.current;
      if (!el) return;
      const main = el.closest(".hw-main") as HTMLElement | null;
      const W = Math.min(el.parentElement!.clientWidth, 1100);
      const dock = document.querySelector(".hw-game .hw-dock") as HTMLElement | null;
      const gains = main?.querySelector(".hw-gains") as HTMLElement | null;
      // 不能用卡牌当前的顶边：内容上下居中，牌一变小顶边就往下挪。改成「主区顶边 + 其它兄弟元素高度」。
      const mainTop = main ? main.getBoundingClientRect().top : el.getBoundingClientRect().top;
      const sibs = main ? (Array.from(main.children) as HTMLElement[]).filter((c) => c !== el && c !== gains && c !== dock && !c.matches(".hw-sheet, .hw-preview")) : [];
      const used = sibs.reduce((sum, c) => sum + c.offsetHeight + 6, 0);
      const H = innerHeight - mainTop - used - (dock?.offsetHeight ?? 0) - (gains ? gains.offsetHeight + 12 : 0) - 40;
      const gap = 8;
      // 揭晓时牌下面有投票人：按票数估算占几行（不量当前高度，免得和牌宽互相牵动）。
      // 牌窄于 70px 时投票人改成小圆点。
      const slots = Array.from(el.children) as HTMLElement[];
      const maxV = Math.max(0, ...slots.map((c) => c.querySelectorAll(".hw-voters i").length));
      const reveal = slots.some((c) => c.classList.contains("hw-reveal-slot"));
      const below = (w: number, dots: boolean) => {
        if (!reveal) return 0;
        const per = Math.max(1, Math.floor((w + (dots ? 2 : 3)) / (dots ? 10 : 35)));
        return 4 + Math.max(1, Math.ceil(maxV / per)) * (dots ? 10 : 19);
      };
      let best = { cols: Math.min(n, 3), w: 0, dots: false };
      for (let c = 1; c <= n; c++) {
        const rows = Math.ceil(n / c);
        const byW = (W - (c - 1) * gap) / c;
        const byH = (b: number) => ((H - (rows - 1) * gap) / rows - b) / 1.5;
        let w = byW;
        for (let k = 0; k < 4; k++) w = Math.min(byW, byH(below(w, false)));
        let dots = false;
        if (reveal && w < 70) {
          dots = true;
          w = byW;
          for (let k = 0; k < 4; k++) w = Math.min(byW, byH(below(w, true)));
        }
        if (w > best.w) best = { cols: c, w, dots };
      }
      const w = Math.max(24, Math.floor(Math.min(best.w, (W - (best.cols - 1) * gap) / best.cols)));
      setFit((f) => (f && f.cols === best.cols && f.dots === best.dots && Math.abs(f.w - w) < 1 ? f : { cols: best.cols, w, dots: best.dots }));
    };
    measure();
    const raf = requestAnimationFrame(measure);
    const t = setTimeout(measure, 60), t2 = setTimeout(measure, 450);
    addEventListener("resize", measure);
    // 线索、提示语、底栏换内容时卡牌顶边会动，跟着重算
    const ro = new ResizeObserver(measure);
    const main = ref.current?.closest(".hw-main");
    if (main) for (const c of Array.from(main.children)) if (c !== ref.current) ro.observe(c);
    const dock = document.querySelector(".hw-game .hw-dock");
    if (dock) ro.observe(dock);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); clearTimeout(t2); removeEventListener("resize", measure); ro.disconnect(); };
  }, [n, on, key]);
  return { ref, fit: on ? fit : null };
}

function Grid({ ids, many, extra, children }: { ids: string[]; many?: boolean; extra?: number; children: (id: string, i: number) => React.ReactNode }) {
  const { ref, fit } = useFitGrid(ids.length, !!many && ids.length >= 5, ids.join());
  const style: React.CSSProperties & Record<string, string> = {};
  if (extra) style["--extra"] = extra + "px";
  if (fit) Object.assign(style, { gridTemplateColumns: `repeat(${fit.cols}, ${fit.w}px)`, maxWidth: "none", width: "auto", justifyContent: "center" });
  return <div ref={ref} className={"hw-grid n" + ids.length + (many ? " many" : "") + (fit ? " fit" + (fit.dots ? " dots" : "") : "")} style={style}>{ids.map((id, i) => children(id, i))}</div>;
}

function HandView({ v, note }: { v: View; note: string }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <p className="hw-lead">{note}</p>
      <Grid ids={v.hand}>{(id, i) => <Card key={id} id={id} onClick={() => setOpen(i)} />}</Grid>
      {open !== null && <Preview ids={v.hand} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

/** 中文输入法安全的输入框：组字时不截断、不响应回车。 */
function ImeInput({ value, onValue, onEnter, placeholder }: { value: string; onValue: (v: string) => void; onEnter: () => void; placeholder: string }) {
  const composing = useRef(false);
  return (
    <input
      value={value}
      onChange={(e) => onValue(e.target.value)}
      onCompositionStart={() => (composing.current = true)}
      onCompositionEnd={(e) => { composing.current = false; onValue(e.currentTarget.value); }}
      onKeyDown={(e) => { if (e.key === "Enter" && !composing.current && !e.nativeEvent.isComposing) onEnter(); }}
      placeholder={placeholder}
      enterKeyHint="send"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
    />
  );
}

function Tell({ room, v }: { room: Room; v: View }) {
  const [pick, setPick] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [clue, setClue] = useState("");
  const [fly, setFly] = useState(false);
  const voice = v.mode === "voice";
  const len = [...clue.trim()].length;
  const problem = !pick ? "先点一张图" : !voice && !len ? "写一句线索" : len > MAX_CLUE_LEN ? `线索最多 ${MAX_CLUE_LEN} 个字` : "";
  const send = async () => {
    if (problem || room.pending || !pick) return;
    feel("submit");
    setFly(true);
    await new Promise((res) => setTimeout(res, 320));
    if (await room.act({ type: "TELL", card: pick, clue: clue.trim() })) { setPick(null); setClue(""); }
    setFly(false);
  };
  return (
    <>
      <p className="hw-lead">{pick ? "就是这张？写下线索后发出。" : "选一张你想讲的图（点开可以看大图）"}</p>
      <Grid ids={v.hand}>{(id, i) => <Card key={id} id={id} selected={pick === id} fly={fly && pick === id} dim={!!pick && pick !== id} onClick={() => { feel("select"); if (pick === id) setOpen(i); else setPick(id); }} />}</Grid>
      {open !== null && <Preview ids={v.hand} index={open} onIndex={setOpen} onClose={() => setOpen(null)} action={(i) => ({ label: pick === v.hand[i] ? "已选这张" : "选这张来讲", run: () => setPick(v.hand[i]) })} />}
      <div className="hw-dock">
        <div className="hw-input">
          <ImeInput value={clue} onValue={setClue} onEnter={send} placeholder={voice ? "说出线索（也可以写在这里）" : "一句线索：一个词、一句诗都行"} />
          <span className={"hw-count" + (len > MAX_CLUE_LEN ? " over" : "")}>{len}/{MAX_CLUE_LEN}</span>
        </div>
        <button className={"hw-primary wide" + (!problem ? " feel-can-act" : "")} disabled={!!problem || room.pending} onClick={send}>
          {room.pending ? "发出中…" : problem || (voice && !len ? "我说完线索了，用这张图" : `用这张图说「${clue.trim()}」`)}
        </button>
      </div>
    </>
  );
}

/** 派对模式出题：先说线索，不看手牌 */
function TellClue({ room, v }: { room: Room; v: View }) {
  const [clue, setClue] = useState("");
  const voice = v.mode === "voice";
  const len = [...clue.trim()].length;
  const problem = !voice && !len ? "写一句线索" : len > MAX_CLUE_LEN ? `线索最多 ${MAX_CLUE_LEN} 个字` : "";
  const send = async () => {
    if (problem || room.pending) return;
    feel("submit");
    if (await room.act({ type: "TELL", clue: clue.trim() })) setClue("");
  };
  return (
    <>
      <div className="hw-tellerwait">
        <div className="hw-pile" aria-hidden="true">{v.hand.map((id) => <CardBack key={id} small />)}</div>
        <p className="hw-lead">派对模式：<b>先说线索，再看手牌</b>。想一句大家能联想到很多画面的话，说完再和大家一起挑图。</p>
      </div>
      <div className="hw-dock">
        <div className="hw-input">
          <ImeInput value={clue} onValue={setClue} onEnter={send} placeholder={voice ? "说出线索（也可以写在这里）" : "一句线索：一个词、一句诗都行"} />
          <span className={"hw-count" + (len > MAX_CLUE_LEN ? " over" : "")}>{len}/{MAX_CLUE_LEN}</span>
        </div>
        <button className={"hw-primary wide" + (!problem ? " feel-can-act" : "")} disabled={!!problem || room.pending} onClick={send}>
          {room.pending ? "发出中…" : problem || (voice && !len ? "我说完线索了" : `出题：「${clue.trim()}」`)}
        </button>
      </div>
    </>
  );
}

function TellerWait({ v, me, name }: { v: View; me: number; name: (i: number) => string }) {
  const left = submitWaiting(v, me, name);
  return (
    <div className="hw-tellerwait">
      {v.myStoryCard && <div className="hw-mine"><Card id={v.myStoryCard} tag="你的图" /></div>}
      <Pile v={v} />
      <p className="hw-lead">大家正在挑图混进来…{left.length ? ` 还差 ${left.join("、")}` : ""}</p>
    </div>
  );
}

/** 组队：队友交了图（或自己是说书人那队的另一人），自己这轮负责投票或旁观 */
function PartnerWait({ v, me, name }: { v: View; me: number; name: (i: number) => string }) {
  const p = v.partner ?? -1;
  const left = submitWaiting(v, me, name);
  const tellerTeam = p === v.storyteller;
  return (
    <div className="hw-tellerwait">
      <Pile v={v} />
      <p className="hw-lead">{v.submitted[p] ? `队友 ${name(p)} 交了图，这一轮由你投票。` : tellerTeam ? `队友 ${name(p)} 是说书人，你们队这轮不交图也不投票。` : "等队友交图…"}{left.length ? ` 还差 ${left.join("、")}` : ""}</p>
      <Grid ids={v.hand}>{(id) => <Card key={id} id={id} />}</Grid>
    </div>
  );
}

function Submit({ room, v, name }: { room: Room; v: View; name: (i: number) => string }) {
  const k = v.submitCount;
  const [pick, setPick] = useState<string[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [fly, setFly] = useState(false);
  if (v.mySubmitted)
    return (
      <div className="hw-tellerwait">
        <div className="hw-mine">{v.mySubmitted.map((id) => <Card key={id} id={id} tag="你交的图" />)}</div>
        <Pile v={v} />
        <p className="hw-lead">已经交了，等其他人…</p>
      </div>
    );
  const toggle = (id: string) => {
    feel("select");
    setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : k === 1 ? [id] : p.length >= k ? [...p.slice(1), id] : [...p, id]));
  };
  const ready = pick.length === k;
  return (
    <>
      <p className="hw-lead">{v.variant === "party" ? "从手里挑一张最像这句线索的图，大家会投「最多人会选」的那张。" : v.variant === "teams" && v.partner !== null && v.partner !== v.storyteller ? `和队友 ${name(v.partner)} 商量好：谁先交图谁就出牌，另一个人负责投票。` : `从手里挑${k === 1 ? "一张" : "两张"}最像这句线索的图，骗别人投你。`}</p>
      <Grid ids={v.hand}>{(id, i) => <Card key={id} id={id} selected={pick.includes(id)} fly={fly && pick.includes(id)} onClick={() => (pick.includes(id) && k === 1 ? setOpen(i) : toggle(id))} />}</Grid>
      {open !== null && <Preview ids={v.hand} index={open} onIndex={setOpen} onClose={() => setOpen(null)} action={(i) => ({ label: pick.includes(v.hand[i]) ? "已选这张" : "选这张", run: () => !pick.includes(v.hand[i]) && toggle(v.hand[i]) })} />}
      <div className="hw-dock">
        <button className={"hw-primary wide" + (ready ? " feel-can-act" : "")} disabled={!ready || room.pending} onClick={async () => { feel("submit"); setFly(true); await new Promise((res) => setTimeout(res, 320)); if (await room.act({ type: "SUBMIT", cards: pick })) setPick([]); setFly(false); }}>
          {room.pending ? "交出中…" : ready ? (k === 1 ? "暗中交出这张图" : "暗中交出这两张图") : k === 1 ? "先点一张图" : `再选 ${k - pick.length} 张`}
        </button>
      </div>
    </>
  );
}

function Vote({ room, v, me, isT, name }: { room: Room; v: View; me: number; isT: boolean; name: (i: number) => string }) {
  const [picks, setPicks] = useState<number[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const mine = new Set(v.mySlots);
  const voted = v.voted[me];
  const canVote = v.voters.includes(me) && !voted;
  const party = v.variant === "party";
  const need = v.variant === "double" || (party && isT) ? 2 : 1;
  const blocked = (i: number) => !party && mine.has(i);
  // 牌多（7 张以上）或要点两下的玩法：点牌先看大图，在大图里投票，免得小图看不清
  const zoomFirst = v.table.length >= 7 || need === 2;
  const ownLabel = v.variant === "teams" ? "你们队的" : isT ? "你的图" : "你交的";
  const myVotes = [v.myVote, v.variant === "double" ? v.myVote2 : null].filter((x): x is number => x !== null);
  const countOn = (i: number) => (voted ? myVotes : picks).filter((x) => x === i).length;
  const isTrap = (i: number) => party && isT && (voted ? v.myTrap === i : picks[1] === i);
  const tag = (i: number) => (isTrap(i) ? "陷阱" : mine.has(i) ? ownLabel : countOn(i) > 0 ? (countOn(i) > 1 ? "你投了 2 票" : "你投的") : <span className="hw-num">{i + 1}</span>);
  const pick = (i: number) => {
    feel("select");
    setPicks((p) => {
      if (need === 1) return [i];
      if (party) return p.length === 0 ? [i] : [p[0], i]; // 第一下是投票，第二下是陷阱
      return p.length < 2 ? [...p, i] : [p[1], i];
    });
  };
  const zoomLabel = (i: number) => {
    if (party && isT) return picks.length === 0 ? `投第 ${i + 1} 张` : `把陷阱埋在第 ${i + 1} 张`;
    if (need === 2) return picks.length === 0 ? `第一票投第 ${i + 1} 张` : picks.length === 1 ? (picks[0] === i ? `第二票也投第 ${i + 1} 张` : `第二票投第 ${i + 1} 张`) : `改投第 ${i + 1} 张`;
    return `选第 ${i + 1} 张`;
  };
  const lead = !canVote
    ? voted ? "投好了，等其他人…" : v.variant === "teams" ? "你们队这一轮不投票，等其他队…" : "图都摊开了。大家正在找你的那张…"
    : party
      ? isT ? (picks.length === 0 ? "先投一票：你觉得最多人会选哪张？" : "再点一张图埋陷阱：投中它的人不得分。") : "投给你觉得最多人会选的那张（可以投自己的图）。"
      : v.variant === "double" ? "你有两票：可以投两张，也可以同一张投两次。点图看大图，在大图里投。" : zoomFirst ? "哪一张是说书人的？点图看大图，在大图里投票。" : "哪一张是说书人的？点一张，再确认投票。";
  const label = () => {
    if (room.pending) return "投票中…";
    if (party && isT) return picks.length === 0 ? "先点一张投票" : picks.length === 1 ? "再点一张埋陷阱" : `投第 ${picks[0] + 1} 张，陷阱埋在第 ${picks[1] + 1} 张`;
    if (need === 2) return picks.length < 2 ? `还要点 ${2 - picks.length} 下` : picks[0] === picks[1] ? `两票都押第 ${picks[0] + 1} 张` : `投第 ${picks[0] + 1} 张和第 ${picks[1] + 1} 张`;
    if (picks.length === 0) return party ? "先点你觉得最多人会选的那张" : "先点你觉得是说书人的那张";
    return party ? `投第 ${picks[0] + 1} 张` : `投第 ${picks[0] + 1} 张：这是 ${name(v.storyteller)} 的图`;
  };
  return (
    <>
      <p className="hw-lead">{lead}{canVote && need === 2 && picks.length > 0 && <button type="button" className="hw-ghost small hw-redo" onClick={() => setPicks([])}>重选</button>}</p>
      <Grid ids={v.table} many>{(id, i) => <Card key={id} id={id} tag={tag(i)} selected={countOn(i) > 0 || isTrap(i)} stamp={voted ? (isTrap(i) ? "陷阱" : countOn(i) > 1 ? "×2" : countOn(i) ? "已投" : undefined) : undefined} dim={blocked(i)} onClick={() => { if (canVote && !blocked(i) && !zoomFirst) { if (need === 1 && picks[0] === i) setOpen(i); else pick(i); } else setOpen(i); }} />}</Grid>
      {open !== null && <Preview ids={v.table} index={open} onIndex={setOpen} onClose={() => setOpen(null)} tags={tag}
        action={canVote ? (i) => (blocked(i) ? { label: "", disabled: v.variant === "teams" ? "不能投自己队的图" : "不能投自己交的图" } : { label: zoomLabel(i), run: () => pick(i) }) : undefined} />}
      {canVote && (
        <div className="hw-dock">
          <button className={"hw-primary wide" + (picks.length === need ? " feel-can-act" : "")} disabled={picks.length !== need || room.pending} onClick={async () => { if (picks.length !== need) return; feel("stamp"); await room.act(need === 2 ? { type: "VOTE", slot: picks[0], slot2: picks[1] } : { type: "VOTE", slot: picks[0] }); }}>
            {label()}
          </button>
        </div>
      )}
    </>
  );
}

function Reveal({ room, v, me, name, deadline, offset }: { room: Room; v: View; me: number; name: (i: number) => string; deadline: number | null; offset: number }) {
  const l = v.last!;
  const [open, setOpen] = useState<number | null>(null);
  const ready = v.ready.includes(me);
  const party = l.kind === "party";
  const verdict = l.kind === "void" ? "说书人超时，这一轮作废" : party ? "看看大家想到一块儿没有" : l.kind === "all" ? (v.variant === "double" ? "所有票都投中了——太直白！" : "所有人都猜中了——太直白！") : l.kind === "none" ? "没有一个人猜中——太玄了！" : "有人懂，有人不懂——正好！";
  const storySlot = party ? -1 : l.table.findIndex((t) => t.owner === l.storyteller);
  const votersOf = (slot: number) => [...l.votes, ...(l.votes2 ?? [])].map((x, i) => (x === slot ? i % l.votes.length : -1)).filter((i) => i >= 0);
  const tag = (i: number) => {
    const t = l.table[i];
    return (
      <span className="hw-owner" style={{ "--pc": ink(t.owner) } as React.CSSProperties}>
        {i === storySlot ? "说书 · " : ""}{party && l.trap === i ? "陷阱 · " : ""}{t.owner === me ? "我" : name(t.owner)}
      </span>
    );
  };
  return (
    <>
      <div className={"hw-verdict " + l.kind}><b>{verdict}</b></div>
      {l.table.length > 0 && (
        <Grid ids={l.table.map((t) => t.card)} many extra={Math.max(0, l.gains.filter(Boolean).length - 2) * 16}>
          {(id, i) => (
            <div key={id} className={"hw-reveal-slot" + (i === storySlot ? " story" : "") + (party && l.trap === i ? " trap" : "")} style={staggerStyle(i)}>
              <div className="hw-flip"><Card id={id} tag={tag(i)} onClick={() => setOpen(i)} /><CardBack /></div>
              <div className="hw-voters">{votersOf(i).map((x) => <i key={x} style={{ background: ink(x) }} title={name(x)}>{x === me ? "我" : name(x).slice(0, 2)}</i>)}</div>
            </div>
          )}
        </Grid>
      )}
      {open !== null && <Preview ids={l.table.map((t) => t.card)} index={open} onIndex={setOpen} onClose={() => setOpen(null)} tags={(i) => <>{tag(i)}<span className="hw-preview-voters">{votersOf(i).length ? "投票：" + votersOf(i).map((x) => (x === me ? "我" : name(x))).join("、") : "没人投"}</span></>} />}
      <ul className={"hw-gains" + (l.gains.filter(Boolean).length > 6 ? " many" : "")}>
        {l.gains.map((g, i) => (g ? <li key={i} style={{ "--pc": ink(i) } as React.CSSProperties}><b>{i === me ? "我" : name(i)}</b><em>+{g}</em><small>{gainWhy(l, i, v.variant)}</small></li> : null))}
        {l.gains.every((g) => !g) && <li className="sad">这一轮谁都没得分</li>}
      </ul>
      <div className="hw-dock">
        <button className="hw-primary wide" disabled={ready || room.pending} onClick={() => { feel("tap"); room.act({ type: "NEXT" }); }}>
          {ready ? `等其他人看完（${v.ready.length}/${v.players.length}）` : v.score.some((x) => x >= v.target) ? "看完了，去总结算" : "看完了，下一轮"} <Countdown deadline={deadline} offset={offset} />
        </button>
      </div>
    </>
  );
}

function gainWhy(l: HWRound, i: number, variant: HWVariant) {
  if (l.kind === "party") {
    const v = l.votes[i];
    return v === null ? "" : `投的图得了 ${l.votes.filter((x) => x === v).length} 票`;
  }
  const storySlot = l.table.findIndex((t) => t.owner === l.storyteller);
  if (variant === "teams") return i === l.storyteller || partnerOfRound(l, i) ? "说书人队" : "队伍得分";
  const all = [...l.votes, ...(l.votes2 ?? [])];
  const fooled = all.filter((x, j) => x !== null && j % l.votes.length !== i && l.table[x].owner === i && l.table[x].owner !== l.storyteller).length;
  const hits = [l.votes[i], l.votes2?.[i] ?? null].filter((x) => x === storySlot).length;
  const parts: string[] = [];
  if (variant === "double") {
    if (i === l.storyteller) parts.push("说书正好");
    else if (l.kind === "some" && hits) parts.push(`投中 ${hits} 票 +${hits * 3}`);
    else if (l.kind !== "some") parts.push(l.kind === "all" ? "票全投中 +4" : "没人投中 +2");
    if (fooled) parts.push(`骗到 ${fooled} 票 +${fooled}`);
    return parts.join(" · ");
  }
  if (i === l.storyteller) parts.push("说书正好");
  else if (l.kind === "some" && l.votes[i] === storySlot) parts.push("猜中 +3");
  else if (l.kind !== "some") parts.push(l.kind === "all" ? "大家都猜中 +2" : "没人猜中 +2");
  if (fooled) parts.push(`骗到 ${fooled} 票 +${fooled}`);
  return parts.join(" · ");
}

const partnerOfRound = (l: HWRound, i: number) => partnerOf(l.votes.length, l.storyteller) === i;

function History({ log, name }: { log: HWRound[]; name: (i: number) => string }) {
  if (!log.length) return <p className="hw-hint">还没有打完的轮次。</p>;
  return (
    <ol className="hw-history">
      {log.map((l, i) => {
        const story = l.kind === "party" ? undefined : l.table.find((t) => t.owner === l.storyteller);
        return (
          <li key={i}>
            {story ? <Card id={story.card} /> : <span className="hw-card empty" />}
            <div>
              <b>第 {i + 1} 轮 · {name(l.storyteller)} 说书</b>
              <q>{l.kind === "void" ? "超时作废" : l.clue || "（语音线索）"}</q>
              <small>{l.kind === "void" ? "" : l.kind === "party" ? "派对轮" : l.kind === "all" ? "全员猜中" : l.kind === "none" ? "没人猜中" : `${l.votes.filter((x, j) => x !== null && l.table[x].owner === l.storyteller && j !== l.storyteller).length} 人猜中`}</small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** 派对轮得票最多的图 */
const mostVoted = (l: HWRound) => l.table.map((_, k) => l.votes.filter((x) => x === k).length).reduce((best, c, k, arr) => (c > arr[best] ? k : best), 0);

/** 结算页：这一局讲过的故事，每轮说书人的图和那句线索，左右滑着看，点图看大图。 */
function StoryStrip({ log, name, me }: { log: HWRound[]; name: (i: number) => string; me: number }) {
  const rounds = log.map((l, i) => ({ l, i, card: l.kind === "party" ? l.table[mostVoted(l)]?.card : l.table.find((t) => t.owner === l.storyteller)?.card })).filter((x) => x.l.kind !== "void" && x.card);
  const [open, setOpen] = useState<number | null>(null);
  if (!rounds.length) return null;
  const ids = rounds.map((x) => x.card!);
  return (
    <section className="hw-story">
      <h2 className="hw-h">这一局的故事</h2>
      <div className="hw-story-row">
        {rounds.map(({ l, i }, k) => (
          <figure key={i} style={staggerStyle(k)}>
            <Card id={ids[k]} onClick={() => setOpen(k)} />
            <figcaption>
              <q>{l.clue || "（语音线索）"}</q>
              第 {i + 1} 轮 · {l.storyteller === me ? "我" : name(l.storyteller)}
            </figcaption>
          </figure>
        ))}
      </div>
      {open !== null && <Preview ids={ids} index={open} onIndex={setOpen} onClose={() => setOpen(null)} tags={(k) => `第 ${rounds[k].i + 1} 轮`} />}
    </section>
  );
}

function Final({ room, v, me, host, name }: { room: Room; v: View; me: number; host: boolean; name: (i: number) => string }) {
  const order = v.players.map((_, i) => i).sort((a, b) => v.score[b] - v.score[a] || a - b);
  const top = v.score[order[0]];
  const winners = order.filter((i) => v.score[i] === top);
  const rank = (i: number) => 1 + order.filter((j) => v.score[j] > v.score[i]).length;
  const won = winners.includes(me);
  useEffect(() => { feel(won ? "win" : "lose"); }, []);
  const best = (f: (i: number) => number) => {
    const all = v.players.map((_, i) => i);
    const m = Math.max(...all.map(f));
    return m > 0 ? all.filter((i) => f(i) === m) : [];
  };
  const titles = useMemo(() => [
    { t: "知音", d: "猜中说书人次数最多", who: best((i) => v.stats[i].found) },
    { t: "迷魂画师", d: "交出的图骗到票最多", who: best((i) => v.stats[i].fooled) },
    { t: "好故事", d: "当说书人拿分最多", who: best((i) => v.stats[i].asTeller) },
    { t: "谜语人", d: "说书时全中或全不中最多", who: best((i) => v.stats[i].riddles) },
  ].filter((x) => x.who.length && x.who.length < v.players.length), [v]); // 人人并列的称号没意义，不显示
  const podium = [order[1], order[0], order[2]].filter((x) => x !== undefined);
  return (
    <main className="hw-app hw-final">
      <Paper />
      <header className="hw-top"><a className="hw-back inline" href="/">‹ 大厅</a><div className="hw-status"><b>最终结算</b><span>{v.endReason === "deck" ? "牌不够补了" : `有人到了 ${v.target} 分`} · 共 {v.log.length} 轮</span></div></header>
      <section className="hw-crown feel-win-celebrate">
        <p>{won ? "这一本故事，你讲得最好" : "本局赢家"}</p>
        <h2>{winners.map(name).join("、")}</h2>
      </section>
      <section className="hw-podium">
        {podium.map((i) => (
          <div key={i} className={"hw-pod r" + rank(i) + (i === me ? " me" : "")} style={{ "--pc": ink(i) } as React.CSSProperties}>
            <b className="hw-pod-name">{name(i)}</b>
            <span className="hw-pod-score">{v.score[i]}<small>分</small></span>
            <div className="hw-pod-step">{rank(i)}</div>
          </div>
        ))}
      </section>
      {titles.length > 0 && (
        <ul className="hw-titles">
          {titles.map((x) => <li key={x.t}><b>{x.t}</b><span>{x.who.map(name).join("、")}</span><small>{x.d}</small></li>)}
        </ul>
      )}
      <table className="hw-table">
        <thead><tr><th>玩家</th><th>说书得分</th><th>猜中</th><th>骗到票</th><th>总分</th></tr></thead>
        <tbody>
          {order.map((i, idx) => (
            <tr key={i} style={staggerStyle(idx)} className={i === me ? "me" : ""}>
              <td><span className="hw-rank">{rank(i)}</span>{name(i)}</td>
              <td>{v.stats[i].asTeller}</td>
              <td>{v.stats[i].found}</td>
              <td>{v.stats[i].fooled}</td>
              <td><b><RollingNumber value={v.score[i]} /></b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <StoryStrip log={v.log} name={name} me={me} />
      <div className="hw-dock">
        {host && <button className="hw-primary" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })}>再来一局</button>}
        <a className="hw-secondary as-btn" href="/">回大厅</a>
      </div>
      {!host && <p className="hw-hint center">等房主开下一局</p>}
    </main>
  );
}
