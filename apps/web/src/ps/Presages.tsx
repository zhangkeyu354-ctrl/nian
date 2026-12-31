import { hasRoomInvitation } from "../room-entry-intent.ts";
import { nameInitial } from "../nickname.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { KickButton } from "../KickButton.tsx";
import { playCue } from "../game-sound.ts";
import { RollingNumber, staggerStyle, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import "./presages.css";
import { Card, CardBack, SUIT_HEX } from "./cards.tsx";
import { usePSRoom } from "./ps-net.ts";
import { PS_EMOTES } from "../../../../packages/shared/src/ps-protocol.ts";
import { CARDS, isAbsolute, type PSView, type LogEntry } from "../../../../packages/presages/src/index.ts";

const storage = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
/** 队伍颜色：取自原版玩家提示卡（星 / 月 / 菱形三种标记） */
export const TEAM = [
  { name: "星", mark: "✦", color: "#f3c34a" },
  { name: "月", mark: "☾", color: "#7fd0f0" },
  { name: "菱", mark: "◆", color: "#e88ab8" },
];
const cn = (n: number) => `${n}「${CARDS[n].name}」`;

const RULES = (
  <div className="ps-rules">
    <h3>目标</h3>
    <p>
      大家分成小队。<b>你的小队里只要有一个人手牌只剩 1 张</b>（在回合结束时），全队就赢下这一轮。先赢 <b>2 轮</b>的小队获胜。
    </p>
    <h3>分队与发牌</h3>
    <p>开局每人先拿一张「绝对」（30–35）并亮出：4–5 人时数字最大和最小的两人一队，其余人一队；6 人时 30+35、31+34、32+33 三队。绝对牌留在手里。</p>
    <p>手牌：4 人每人 5 张；6 人每人 4 张；5 人时三人队每人 5 张、两人队每人 4 张（都含绝对）。之后每轮所有牌重新洗混再发同样张数，队伍不变。</p>
    <h3>一回合</h3>
    <p>
      从先手开始顺时针，每人出一张牌放在自己面前。带 <b>⚡</b> 的牌立刻生效（处理完才轮到下一个人），带 <b>⌛</b> 的牌等所有人都出完后<b>同时</b>生效。
    </p>
    <p>
      然后看谁赢：一般是<b>数字最大</b>的牌赢。赢的牌被弃掉（离开这一轮），被效果弃掉的牌也离开；<b>其余的牌回到主人手里</b>。赢家开始下一回合。
    </p>
    <p>回合结束时有人手牌只剩 1 张，他的小队赢下这一轮；好几个人同时剩 1 张时，剩下那张数字最大的人赢。</p>
    <h3>不能交流</h3>
    <p>这是团队游戏，但<b>禁止任何交流</b>：不能讨论怎么出、不能透露手牌。只有卡牌效果允许时才能互相看牌、换牌。</p>
    <h3>补充说明</h3>
    <ul>
      <li>卡牌效果必须执行；执行不了就当没有效果。</li>
      <li>「场上」指所有人面前的牌。17「狡黠」同时算作所有颜色。</li>
      <li>颜色：1–8 绿、9–16 黄、17 全色、18–25 红、26–35 蓝。</li>
      <li>镜子在场时最低的牌赢，即使悲伤也在场。</li>
      <li>恐惧只有赢下回合才会被弃掉；幸运不能用来弃恐惧。</li>
      <li>用幸运让自己手牌清空时，就算别人同回合剩 1 张，也是你赢。</li>
      <li>愤怒、背叛之后补出的牌不受律法限制；补出的牌带 ⚡ 照样立刻生效。</li>
      <li>嫉妒换回的牌带 ⚡ 不再生效（当作已经出过）。</li>
    </ul>
    <h3>全部 35 张牌</h3>
    <div className="ps-rules-cards">
      {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => (
        <div key={n} className="ps-rules-card">
          <Card n={n} size="sm" />
        </div>
      ))}
    </div>
    <p className="ps-small">31–35 与 30 相同，都叫「绝对」。规则依据 Spiral Éditions 官方规则书与各版牌面。</p>
  </div>
);

function Sheet({ title, onClose, children, footer }: { title: string; onClose?: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="ps-sheet-bg" onClick={onClose}>
      <div className="ps-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="ps-sheet-head">
          <b>{title}</b>
          {onClose && (
            <button type="button" className="ps-x" onClick={onClose} aria-label="关闭">
              ✕
            </button>
          )}
        </div>
        <div className="ps-sheet-body">{children}</div>
        {footer && <div className="ps-sheet-footer">{footer}</div>}
      </div>
    </div>
  );
}

function Logo({ small }: { small?: boolean }) {
  return (
    <div className={"ps-logo" + (small ? " small" : "")}>
      <span className="ps-logo-word">Présages</span>
      <span className="ps-logo-cn">奥 秘 小 队</span>
    </div>
  );
}

function Lobby({ room }: { room: ReturnType<typeof usePSRoom> }) {
  const [name, setName] = useState(storage.get("ps:name") ?? "");
  const [code, setCode] = useState(new URLSearchParams(location.search).get("room") ?? "");
  const [rules, setRules] = useState(false);
  const [copied, setCopied] = useState(false);
  const s = room.snapshot;
  const save = (n: string) => {
    setName(n);
    storage.set("ps:name", n);
  };
  const rulesSheet = rules && (
    <Sheet title="奥秘小队 · 规则" onClose={() => setRules(false)}>
      {RULES}
    </Sheet>
  );
  const hero = (
    <div className="ps-hero">
      <div className="ps-hero-fan">
        {[30, 13, 26, 4].map((n, i) => (
          <Card key={n} n={n} size="sm" className="ps-hero-card" style={{ ["--i" as string]: i }} />
        ))}
      </div>
      <Logo />
    </div>
  );
  if (!s || !s.mySeat) {
    return (
      <div className="ps-lobby">
        {hero}
        <p className="ps-sub">4–6 人 · 约 30 分钟 · 小队合作出清手牌，全程不许说话</p>
        <label className="ps-field">
          昵称
          <input value={name} maxLength={12} onChange={(e) => save(e.target.value)} placeholder="你的名字" data-testid="ps-name" />
        </label>
        {s ? (
          <button className="ps-btn main" disabled={room.pending} onClick={() => room.claim(name)} data-testid="ps-claim">
            加入房间 {s.code}
          </button>
        ) : (
          <>
            {!hasRoomInvitation() && <button className="ps-btn main" disabled={room.pending} onClick={() => room.create(name)} data-testid="ps-create">
              创建房间
            </button>}
            <div className="ps-join">
              <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" data-testid="ps-code" />
              <button className="ps-btn" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)} data-testid="ps-join">
                加入
              </button>
            </div>
          </>
        )}
        <button className="ps-link" onClick={() => setRules(true)}>
          📖 规则说明
        </button>
        <a className="ps-link" href="/">
          ← 返回游戏大厅
        </a>
        {room.error && <p className="ps-err">{room.error}</p>}
        {rulesSheet}
      </div>
    );
  }
  const host = s.hostId === s.mySeat;
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const link = location.origin + "/?game=ps&room=" + s.code;
  return (
    <div className="ps-lobby">
      {hero}
      <div className="ps-code">
        房间号 <b data-testid="ps-room-code">{s.code}</b>
        <button
          className="ps-btn sm"
          onClick={() => {
            navigator.clipboard?.writeText(link).then(() => { setCopied(true); toast("已复制邀请链接", "success"); }, () => {});
            setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? "已复制 ✓" : "复制邀请链接"}
        </button>
      </div>
      {host && (
        <div className="ps-count">
          人数
          {[4, 5, 6].map((n) => (
            <button key={n} className={"ps-chip" + (s.count === n ? " on" : "")} disabled={n < s.players.length} onClick={() => room.act({ type: "SET_SETTINGS", count: n })} data-testid={"ps-count-" + n}>
              {n} 人
            </button>
          ))}
        </div>
      )}
      <p className="ps-sub small">座位顺序就是出牌顺序（顺时针）。分队在开局时由「绝对」牌随机决定。</p>
      <div className="ps-seats">
        {Array.from({ length: s.count }, (_, i) => {
          const p = s.players[i];
          return (
            <div key={i} className={`ps-seat${p ? "" : " empty"}${p?.ready ? " ready" : ""}`}>
              <span className="ps-avatar">{p ? nameInitial(p.name.replace(/^人机/, "")) : i + 1}</span>
              <span className="ps-seat-name">{p ? p.name : "等待加入…"}</span>
              {p &&
                (p.bot ? (
                  <span className="ps-seat-state">
                    🤖 人机
                    {host && (
                      <button className="ps-btn sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>
                        移除
                      </button>
                    )}
                  </span>
                ) : (
                  <span className="ps-seat-state">
                    {i === 0 ? "房主 · " : ""}
                    {p.ready ? "已准备" : "未准备"}
                    {p.connected ? "" : " · 离线"}
                    {host && i > 0 && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}
                  </span>
                ))}
            </div>
          );
        })}
      </div>
      <div className="ps-lobby-actions">
        <button className={"ps-btn" + (me.ready ? "" : " main")} disabled={room.pending} onClick={() => room.act({ type: "READY" })} data-testid="ps-ready">
          {me.ready ? "取消准备" : "准备"}
        </button>
        {host && !full && (
          <button className="ps-btn" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })} data-testid="ps-add-bot">
            ＋ 人机
          </button>
        )}
        {host && (
          <button className="ps-btn main" disabled={room.pending || !allReady} onClick={() => room.act({ type: "START" })} data-testid="ps-start">
            开始
          </button>
        )}
      </div>
      <button className="ps-link" onClick={() => setRules(true)}>
        📖 规则说明
      </button>
      <button className="ps-link" onClick={() => room.act({ type: "LEAVE" })}>
        离开房间
      </button>
      {room.error && <p className="ps-err">{room.error}</p>}
      {rulesSheet}
    </div>
  );
}

/* ---------- 出牌选项 ---------- */
type PlayOpts = { dir?: "LOW" | "HIGH"; target?: number; mode?: "SEE" | "SHOW"; pick?: number };
function targetsOf(v: PSView, card: number): number[] {
  const others = v.names.map((_, i) => i).filter((i) => i !== v.me);
  const at = v.task?.kind === "DREAM" || v.task?.kind === "BETRAY" ? v.task.to! : v.me;
  switch (card) {
    case 21:
      return at !== v.me ? [] : others.filter((i) => !v.slots[i] && v.handCounts[i] > 0);
    case 23:
      return v.names.map((_, i) => i).filter((i) => i !== at && !!v.slots[i]);
    case 24:
      return others;
    case 28:
      return others.filter((i) => v.slots[i] && v.slots[i]!.owner === i && v.handCounts[i] > 0);
    case 29:
      return others.filter((i) => !!v.slots[i]);
    default:
      return isAbsolute(card) ? others.filter((i) => v.handCounts[i] > 0) : [];
  }
}

function PlaySheet({ v, card, onClose, onPlay, busy, error }: { v: PSView; card: number; onClose: () => void; onPlay: (o: PlayOpts) => void; busy: boolean; error: string }) {
  const d = CARDS[card];
  const targets = targetsOf(v, card);
  const rest = v.hand.filter((c) => c !== card);
  const [o, setO] = useState<PlayOpts>({});
  const who = (i: number) => (
    <button key={i} className={"ps-who" + (o.target === i ? " on" : "")} onClick={() => setO({ ...o, target: i })} data-testid={"ps-target-" + i}>
      <i style={{ background: TEAM[v.teamOf[i]].color }}>{TEAM[v.teamOf[i]].mark}</i>
      {v.names[i]}
      {v.teamOf[i] === v.teamOf[v.me] ? <small>队友</small> : null}
      {v.slots[i] && (card === 23 || card === 28 || card === 29) ? <small>面前 {cn(v.slots[i]!.card)}</small> : null}
    </button>
  );
  const pickRow = (label: string) => (
    <>
      <p className="ps-step">{label}</p>
      <div className="ps-pick-row">
        {rest.map((c) => (
          <Card key={c} n={c} size="xs" selected={o.pick === c} onClick={() => setO({ ...o, pick: c })} testid={"ps-pick-" + c} />
        ))}
      </div>
    </>
  );
  let body: React.ReactNode = null;
  let ready = true;
  if (d.timing === "now") {
    if (card === 15) {
      ready = !!o.dir;
      body = (
        <>
          <p className="ps-step">本回合之后出牌的人必须出：</p>
          <div className="ps-two">
            <button className={"ps-btn" + (o.dir === "LOW" ? " main" : "")} onClick={() => setO({ dir: "LOW" })} data-testid="ps-law-low">
              低于 15
            </button>
            <button className={"ps-btn" + (o.dir === "HIGH" ? " main" : "")} onClick={() => setO({ dir: "HIGH" })} data-testid="ps-law-high">
              高于 15
            </button>
          </div>
        </>
      );
    } else if (card === 21) {
      body = targets.length ? (
        <>
          <p className="ps-step">放到谁面前？（他必须立刻出一张牌放到你面前）</p>
          <div className="ps-whos">
            {targets.map(who)}
            <button className={"ps-who" + (o.target === undefined ? " on" : "")} onClick={() => setO({})}>
              放在自己面前（没有效果）
            </button>
          </div>
        </>
      ) : (
        <p className="ps-step">现在没有可以放的人，这张牌没有效果。</p>
      );
    } else if (!targets.length) {
      body = <p className="ps-step">现在没有可选的目标，这张牌没有效果。</p>;
    } else if (card === 24) {
      ready = o.target !== undefined && !!o.mode && (o.mode === "SEE" || o.pick !== undefined || !rest.length);
      body = (
        <>
          <div className="ps-two">
            <button className={"ps-btn" + (o.mode === "SEE" ? " main" : "")} onClick={() => setO({ ...o, mode: "SEE", pick: undefined })} data-testid="ps-secret-see">
              让他给我看一张
            </button>
            <button className={"ps-btn" + (o.mode === "SHOW" ? " main" : "")} onClick={() => setO({ ...o, mode: "SHOW" })} data-testid="ps-secret-show">
              我给他看一张
            </button>
          </div>
          <p className="ps-step">选一个人：</p>
          <div className="ps-whos">{targets.map(who)}</div>
          {o.mode === "SHOW" && rest.length > 0 && pickRow("给他看哪张：")}
        </>
      );
    } else if (isAbsolute(card)) {
      ready = o.target !== undefined && (o.pick !== undefined || !rest.length);
      body = (
        <>
          <p className="ps-step">和谁交换？（双方各选一张，暗中同时交换）</p>
          <div className="ps-whos">{targets.map(who)}</div>
          {rest.length > 0 && pickRow("你拿哪张去换：")}
        </>
      );
    } else {
      ready = o.target !== undefined;
      const q = card === 23 ? "和谁面前的牌交换位置？" : card === 28 ? "让谁收回面前的牌、改出另一张？" : "拿走谁面前的牌？（之后你从手牌出一张放到他面前）";
      body = (
        <>
          <p className="ps-step">{q}</p>
          <div className="ps-whos">{targets.map(who)}</div>
        </>
      );
    }
  }
  return (
    <Sheet title={`出 ${cn(card)}`} onClose={onClose} footer={
      <>
        {error && <p className="ps-err" role="alert">{error}</p>}
        <button className="ps-btn main wide" disabled={busy || !ready} onClick={() => onPlay(o)} data-testid="ps-confirm">
          确认出牌
        </button>
      </>
    }>
      <div className="ps-play-head">
        <Card n={card} size="md" />
      </div>
      <p className="ps-fulltext">
        <b>{d.timing === "now" ? "⚡ 立即" : "⌛ 回合结束时"}</b>　{d.text}
      </p>
      {body}
    </Sheet>
  );
}

/* ---------- 文字记录 ---------- */
function logText(e: LogEntry, names: string[]) {
  const n = (i?: number) => (i === undefined ? "" : names[i]);
  switch (e.type) {
    case "PLAY":
      return e.at !== undefined ? `${n(e.seat)} 出了 ${cn(e.card!)}，放在 ${n(e.at)} 面前` : `${n(e.seat)} 出了 ${cn(e.card!)}`;
    case "LAW":
      return `律法：之后的人必须出${e.dir === "LOW" ? "低于" : "高于"} 15 的牌`;
    case "DREAM":
      return `${n(e.seat)} 把「梦」放到 ${n(e.target)} 面前`;
    case "JEALOUSY":
      return `${n(e.seat)} 的「嫉妒」和 ${n(e.target)} 面前的牌换了位置`;
    case "SECRET_SEE":
      return `${n(e.target)} 给 ${n(e.seat)} 看了一张牌`;
    case "SECRET_SHOW":
      return `${n(e.seat)} 给 ${n(e.target)} 看了一张牌`;
    case "ANGER":
      return `${n(e.seat)} 的「愤怒」让 ${n(e.target)} 收回 ${cn(e.card!)}`;
    case "BETRAY":
      return `${n(e.seat)} 的「背叛」拿走了 ${n(e.target)} 面前的 ${cn(e.card!)}`;
    case "ABSOLUTE":
      return `${n(e.seat)} 和 ${n(e.target)} 暗中交换了一张牌`;
    case "NOEFFECT":
      return `${cn(e.card!)} 没有效果（${e.reason}）`;
    case "WIN_TURN":
      return `${cn(e.card!)} 赢下回合`;
    case "DISCARD":
      return `弃掉：${e.cards!.map(cn).join("、")}`;
    case "CHANCE":
      return `${n(e.seat)} 因「幸运」再弃掉 ${cn(e.card!)}`;
    case "PRIDE":
      return `「骄傲」：${n(e.target)} 开始下一回合`;
    case "ROUND":
      return `${n(e.seat)} 手牌只剩 ${"一"}张，${TEAM[e.team!].name}队赢下这一轮`;
    case "GAME":
      return `${TEAM[e.team!].name}队获胜！`;
  }
}

/* ---------- 牌桌 ---------- */
function Game({ room }: { room: ReturnType<typeof usePSRoom> }) {
  const [afkTarget, setAfkTarget] = useState<number | null>(null);
  const s = room.snapshot!;
  const v = s.view!;
  const [sel, setSel] = useState<number | null>(null);
  const [rules, setRules] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [flash, setFlash] = useState<PSView["lastTurn"] | null>(null);
  const lastKey = useRef("");
  const task = v.task;
  const myTeam = v.teamOf[v.me];
  const n = v.names.length;
  const order = Array.from({ length: n }, (_, i) => (v.me + i) % n);
  const host = s.hostId === s.mySeat;

  // 回合结果短暂展示
  useEffect(() => {
    const k = v.lastTurn ? `${v.round}-${v.turnNo}` : "";
    if (k && k !== lastKey.current) {
      lastKey.current = k;
      setFlash(v.lastTurn);
    }
  }, [v.lastTurn, v.turnNo, v.round]);
  // 计时器只跟 flash 绑定：中途收到新快照（表情、连线、托管等）不会清掉它
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2600);
    return () => clearTimeout(t);
  }, [flash]);
  useTurnAlert(!!task);
  useEffect(() => {
    if (task) playCue("turn", true, true);
  }, [task?.kind, v.turnNo]);
  useEffect(() => setSel(null), [v.turnNo, task?.kind]);

  const pick = (card: number) => room.act({ type: "PICK", card });
  const onCard = (c: number) => {
    if (!task || !task.legal.includes(c)) return;
    if (task.kind === "SECRET" || task.kind === "ABSOLUTE" || task.kind === "CHANCE") return setSel(c);
    setSel(c);
  };
  const play = async (o: PlayOpts) => {
    if (sel === null) return;
    const ok = await room.act({ type: "PLAY", card: sel, ...o });
    if (ok) setSel(null);
  };
  const statusText = () => {
    if (v.phase !== "PLAY") return "";
    if (task) {
      switch (task.kind) {
        case "PLAY":
          return v.law ? `轮到你出牌 · 律法：须出${v.law === "LOW" ? "低于" : "高于"} 15（有的话）` : "轮到你出牌";
        case "DREAM":
          return `「梦」：你必须立刻出一张牌放到 ${v.names[task.to!]} 面前`;
        case "ANGER":
          return "「愤怒」：你的牌被退回，必须改出另一张";
        case "BETRAY":
          return `「背叛」：从手牌出一张放到 ${v.names[task.to!]} 面前`;
        case "SECRET":
          return `「秘密」：选一张手牌给 ${v.names[task.to!]} 看`;
        case "ABSOLUTE":
          return `「绝对」：选一张手牌和 ${v.names[task.with!]} 暗中交换`;
        case "CHANCE":
          return "「幸运」被弃掉：再从手牌弃一张（不能弃恐惧）";
      }
    }
    const w = v.waiting.map((i) => v.names[i]).join("、");
    const what = v.pending ? { DREAM: "被「梦」要求出牌", ANGER: "改出另一张牌", BETRAY: "补出一张牌", SECRET: "选牌给人看", ABSOLUTE: "选牌交换", CHANCE: "因「幸运」弃牌" }[v.pending.kind] : "出牌";
    return `等待 ${w} ${what}…`;
  };
  const pickTask = task && (task.kind === "SECRET" || task.kind === "ABSOLUTE" || task.kind === "CHANCE");

  /** 对手条：除自己外按出牌顺序（从自己下一位开始） */
  const finished = v.phase === "FINISHED";
  const vote = s.vote ?? null;
  const afkPlayer = afkTarget !== null && !finished && s.players[afkTarget] && !s.players[afkTarget].bot ? s.players[afkTarget] : null;
  const voteNeedFor = (targetSeat: number) => {
    const others = s.players.filter((p, idx) => !p.bot && idx !== targetSeat).length;
    return Math.max(1, Math.floor(others / 2) + 1);
  };
  const doAfk = (a: Parameters<typeof room.act>[0]) => {
    room.act(a);
    setAfkTarget(null);
  };
  const seatBox = (i: number) => {
    const t = TEAM[v.teamOf[i]];
    const turn = v.waiting.includes(i);
    const p = s.players[i];
    const isTakenOver = !!p?.bot && !/^人机|^🤖/.test(p.name);
    const tappable = !finished && i !== v.me && !!p && !p.bot;
    return (
      <div
        key={i}
        className={`ps-pl${turn ? " turn" : ""}${v.teamOf[i] === myTeam ? " mate" : ""}${tappable ? " tappable" : ""}`}
        data-testid={"ps-seat-" + i}
        onClick={tappable ? () => setAfkTarget(i) : undefined}
      >
        <span className="ps-pl-av" style={{ ["--team" as string]: t.color }}>
          {t.mark}
          <span className="ps-pl-count">{v.handCounts[i]}</span>
        </span>
        <b className="ps-pl-name">{v.names[i]}</b>
        <span className="ps-pl-sub">
          {v.teamOf[i] === myTeam ? <small className="mate">队友</small> : null}
          {i === v.leader && v.phase === "PLAY" ? <small className="lead">先手</small> : null}
          {isTakenOver ? <small className="ps-tag-bot">托管</small> : null}
          {p && !p.connected && !p.bot ? <small className="off">离线</small> : null}
        </span>
      </div>
    );
  };
  /** 牌垫上的一格：按本回合出牌顺序（先手起顺时针） */
  const slotBox = (i: number) => {
    const slot = flash ? flash.slots[i] : v.slots[i];
    const turn = v.waiting.includes(i) && !flash;
    const winning = flash && flash.winner === i;
    const gone = flash && slot && flash.discarded.includes(slot.card) && !winning;
    const t = TEAM[v.teamOf[i]];
    return (
      <div key={"s" + i} className={"ps-slot" + (winning ? " win" : "") + (turn ? " wait" : "") + (gone ? " gone" : "")}>
        <div className="ps-slot-card">
          {slot ? <Card n={slot.card} size="tr" className={flash ? "" : "ps-drop"} /> : <span className="ps-empty">{turn ? "出牌中…" : ""}</span>}
          {winning && <span className="ps-win-badge">赢</span>}
          {gone && <span className="ps-gone-badge">弃</span>}
        </div>
        <span className="ps-slot-name">
          <i style={{ background: t.color }}>{t.mark}</i>
          {i === v.me ? "你" : v.names[i]}
          {!flash && slot && slot.owner !== i ? <small>（{v.names[slot.owner]}的牌）</small> : null}
        </span>
      </div>
    );
  };
  const trickLead = flash ? flash.leader : v.leader;
  const trickOrder = Array.from({ length: n }, (_, k) => (trickLead + k) % n);

  return (
    <div className="ps-game" data-testid="ps-table">
      <header className="ps-top">
        <Logo small />
        <div className="ps-score">
          {v.teams.map((t, k) => (
            <span key={k} className={"ps-score-team" + (k === myTeam ? " mine" : "")}>
              <i style={{ background: TEAM[k].color }}>{TEAM[k].mark}</i>
              {"●".repeat(v.wins[k])}
              {"○".repeat(2 - v.wins[k])}
            </span>
          ))}
        </div>
        <div className="ps-top-btns">
          <button className="ps-icon" onClick={() => setShowLog(true)} aria-label="记录">
            🗒
          </button>
          <button className="ps-icon" onClick={() => setRules(true)} aria-label="规则">
            📖
          </button>
        </div>
      </header>
      {vote && (
        <div className="ps-afk-vote" role="status">
          {vote.target === v.me ? (
            <>
              <span>大家觉得你可能挂机了…</span>
              <button type="button" className="ps-afk-btn-primary" onClick={() => doAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span>{s.players[vote.by]?.name ?? ""} 发起投票：让人机接替 {s.players[vote.target]?.name ?? ""}（{vote.yes.length}/{vote.need}）</span>
              <div className="ps-afk-vote-acts">
                {vote.by === v.me ? (
                  <button type="button" onClick={() => doAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : vote.yes.includes(v.me) ? (
                  <button type="button" onClick={() => doAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button type="button" className="ps-afk-btn-primary" onClick={() => doAfk({ type: "VOTE_KICK", seat: vote.target })}>同意</button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      {afkPlayer && (
        <div className="ps-afk-backdrop" onClick={() => setAfkTarget(null)}>
          <div className="ps-afk-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3>{afkPlayer.name} 好像挂机了？</h3>
            <p className="ps-afk-desc">{host ? "接替后，人机会替他打完这局。" : "发起投票并过半后，人机会替他打完这局。"}</p>
            <div className="ps-afk-actions">
              {host ? (
                <button type="button" className="ps-afk-btn-danger" onClick={() => doAfk({ type: "TAKEOVER", seat: afkPlayer.seat })}>让人机接替他</button>
              ) : (
                <button type="button" className="ps-afk-btn-danger" onClick={() => doAfk({ type: "VOTE_KICK", seat: afkPlayer.seat })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkPlayer.seat)} 票）
                </button>
              )}
              <button type="button" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      <div className="ps-round">
        第 {v.round} 轮 · 第 {v.turnNo} 回合 · 已弃 {v.spent.length} 张
      </div>
      <div className="ps-opps">{order.slice(1).map(seatBox)}</div>
      <div className={"ps-mat n" + n} data-testid="ps-mat">
        <span className="ps-mat-corner tl" />
        <span className="ps-mat-corner tr" />
        <span className="ps-mat-corner bl" />
        <span className="ps-mat-corner br" />
        {v.law && <span className="ps-law big">律法 · 之后须出{v.law === "LOW" ? "低于" : "高于"} 15</span>}
        <div className="ps-trick">{trickOrder.map(slotBox)}</div>
      </div>
      {flash && (
        <div className="ps-flash" data-testid="ps-flash">
          <b>{v.names[flash.winner]}</b> 的 {cn(flash.winCard)} 赢下回合
          {flash.discarded.length > 1 && <small>同时弃掉：{flash.discarded.filter((c) => c !== flash.winCard).map(cn).join("、")}</small>}
          {flash.next !== flash.winner && <small>「骄傲」：{v.names[flash.next]} 先手</small>}
        </div>
      )}
      {v.peeks.length > 0 && (
        <div className="ps-peeks">
          {v.peeks.map((p, k) =>
            p.to === v.me ? (
              <span key={k}>
                🔒 {v.names[p.from]} 给你看了 <b>{cn(p.card)}</b>
              </span>
            ) : (
              <span key={k}>
                🔒 你给 {v.names[p.to]} 看了 {cn(p.card)}
              </span>
            ),
          )}
        </div>
      )}
      <div className={"ps-status" + (task ? " mine feel-turn-flash" : "")} data-testid="ps-status">
        {statusText()}
      </div>
      {room.error && (sel === null || !task || pickTask) && <p className="ps-err" role="alert">{room.error}</p>}
      <div className="ps-hand" data-testid="ps-hand">
        {v.hand.map((c) => {
          const ok = !!task && task.legal.includes(c);
          return <Card key={c} n={c} size="md" selected={sel === c} dim={!!task && !ok} onClick={ok ? () => onCard(c) : undefined} testid={"ps-card-" + c} />;
        })}
      </div>
      {pickTask && (
        <div className="ps-pickbar">
          <button className={"ps-btn main wide tap" + (sel !== null && !room.pending ? " feel-can-act" : "")} disabled={sel === null || room.pending} onClick={() => sel !== null && pick(sel)} data-testid="ps-pick-confirm">
            {room.pending ? "提交中…" : sel === null ? "先选一张牌" : task!.kind === "CHANCE" ? `弃掉 ${cn(sel)}` : task!.kind === "SECRET" ? `给他看 ${cn(sel)}` : `拿 ${cn(sel)} 去换`}
          </button>
        </div>
      )}
      <div className="ps-emotes">
        <button className="ps-icon" onClick={() => setEmoteOpen(!emoteOpen)} aria-label="表情">
          😊
        </button>
        {emoteOpen &&
          PS_EMOTES.map((e) => (
            <button
              key={e}
              className="ps-icon"
              onClick={() => {
                room.emote(e);
                setEmoteOpen(false);
              }}
            >
              {e}
            </button>
          ))}
      </div>
      {room.emotes.map((e) => (
        <div key={e.at + "-" + e.seat} className="ps-emote-pop">
          {v.names[e.seat]} {e.emoji}
        </div>
      ))}
      {sel !== null && task && !pickTask && <PlaySheet v={v} card={sel} busy={room.pending} error={room.error} onClose={() => setSel(null)} onPlay={play} />}
      {v.phase === "ROUND_END" && v.roundWinner && (
        <div className="ps-over" data-testid="ps-round-end">
          <div className="ps-over-card">
            <div className="ps-over-mark" style={{ color: TEAM[v.roundWinner.team].color }}>
              {TEAM[v.roundWinner.team].mark}
            </div>
            <h2>{v.roundWinner.team === myTeam ? "你们赢下这一轮！" : `${TEAM[v.roundWinner.team].name}队赢下这一轮`}</h2>
            <p>
              {v.names[v.roundWinner.seat]} 手牌只剩一张。比分{" "}
              {v.teams.map((_, k) => `${TEAM[k].mark}${v.wins[k]}`).join(" · ")}
            </p>
            <button className="ps-btn main wide" disabled={room.pending} onClick={() => room.act({ type: "NEXT_ROUND" })} data-testid="ps-next-round">
              开始下一轮
            </button>
          </div>
        </div>
      )}
      {v.phase === "FINISHED" && v.roundWinner && (
        <div className="ps-over" data-testid="ps-finished">
          <div className={"ps-over-card end" + (v.roundWinner.team === myTeam ? " feel-win-celebrate" : "")}>
            <div className="ps-over-mark big" style={{ color: TEAM[v.roundWinner.team].color }}>
              {TEAM[v.roundWinner.team].mark}
            </div>
            <h2>{v.roundWinner.team === myTeam ? "胜利！" : "惜败"}</h2>
            <p>
              {TEAM[v.roundWinner.team].name}队率先赢下两轮：
              {v.teams[v.roundWinner.team].map((i) => v.names[i]).join("、")}
            </p>
            <div className="ps-final feel-stagger">
              {v.teams.map((t, k) => (
                <div key={k} style={staggerStyle(k)} className={"ps-final-row" + (k === v.roundWinner!.team ? " win" : "")}>
                  <i style={{ background: TEAM[k].color }}>{TEAM[k].mark}</i>
                  <span>{t.map((i) => v.names[i]).join("、")}</span>
                  <b><RollingNumber value={v.wins[k]} suffix=" 轮" /></b>
                </div>
              ))}
            </div>
            {host ? (
              <button className="ps-btn main wide" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })} data-testid="ps-rematch">
                再来一局
              </button>
            ) : (
              <p className="ps-small">等房主开始下一局…</p>
            )}
            <a className="ps-link" href="/">
              返回游戏大厅
            </a>
          </div>
        </div>
      )}
      {rules && (
        <Sheet title="奥秘小队 · 规则" onClose={() => setRules(false)}>
          {RULES}
        </Sheet>
      )}
      {showLog && (
        <Sheet title="记录" onClose={() => setShowLog(false)}>
          <ol className="ps-log">
            {[...v.log].reverse().map((e, k) => (
              <li key={k}>{logText(e, v.names)}</li>
            ))}
          </ol>
        </Sheet>
      )}
    </div>
  );
}

function TeamReveal({ v, onClose }: { v: PSView; onClose: () => void }) {
  const myTeam = v.teamOf[v.me];
  return (
    <div className="ps-over" data-testid="ps-teams">
      <div className="ps-over-card">
        <h2>分队</h2>
        <p className="ps-small">每人亮出一张「绝对」：{v.names.length === 6 ? "30+35、31+34、32+33 各一队" : "最大和最小的两人一队，其余一队"}</p>
        <div className="ps-abs">
          {v.names.map((nm, i) => (
            <div key={i} className={"ps-abs-one" + (v.teamOf[i] === myTeam ? " mate" : "")}>
              <Card n={v.absolutes[i]} size="xs" />
              <i style={{ background: TEAM[v.teamOf[i]].color }}>{TEAM[v.teamOf[i]].mark}</i>
              <span>{i === v.me ? "你" : nm}</span>
            </div>
          ))}
        </div>
        <p>
          你的队友：<b>{v.teams[myTeam].filter((i) => i !== v.me).map((i) => v.names[i]).join("、")}</b>
        </p>
        <p className="ps-small">记住：全程不能交流！只靠出牌互相读懂。</p>
        <button className="ps-btn main wide" onClick={onClose} data-testid="ps-teams-ok">
          知道了
        </button>
      </div>
    </div>
  );
}

/** 闪烁金星：位置、延迟、周期、大小（固定值，避免每次渲染跳动） */
const TWINKLES: [number, number, number, number, number][] = [
  [8, 14, 0, 4.6, 14], [82, 9, 1.4, 5.2, 12], [64, 30, 2.6, 4.2, 16], [18, 44, 3.3, 5.6, 12], [90, 52, 0.8, 4.8, 14],
  [40, 62, 2.1, 5.4, 12], [12, 78, 1.1, 4.4, 16], [74, 86, 3.8, 5, 12], [52, 18, 4.4, 6, 10],
];
export function Presages(credentials: { code?: string; token?: string } = {}) {
  const room = usePSRoom(credentials);
  useRoomErrorToast(room.error);
  const v = room.snapshot?.view ?? null;
  const [seenTeams, setSeenTeams] = useState("");
  const key = room.snapshot ? room.snapshot.code + ":" + (v ? v.absolutes.join(",") : "") : "";
  useEffect(() => {
    document.title = "奥秘小队 · 再来一局";
    document.body.classList.add("ps-body");
    return () => document.body.classList.remove("ps-body");
  }, []);
  if (room.snapshot?.kicked) {
    return (
      <div className="ps-root">
        <div className="ps-lobby ps-kicked-page">
          <div className="ps-kicked-card" data-testid="ps-kicked">
            <h2>你已被移出本局</h2>
            <p className="ps-sub">{credentials.code ? "这局结束后会自动回到房间，语音不受影响。" : "你的座位已由人机接替，本局无法再操作。"}</p>
            {!credentials.code && <a className="ps-btn main" href="/?game=ps">回到奥秘小队大厅</a>}
          </div>
        </div>
      </div>
    );
  }
  const showTeams = !!v && v.round === 1 && v.turnNo === 1 && v.slots.every((x) => !x) && seenTeams !== key && storage.get("ps:teams") !== key;
  return tokenRoomView(room, "ps", !!credentials.code, "ps-btn", (
    <div className="ps-root">
      <div className="ps-twinkles" aria-hidden="true">
        {TWINKLES.map((t, k) => (
          <i key={k} style={{ left: t[0] + "%", top: t[1] + "%", animationDelay: t[2] + "s", animationDuration: t[3] + "s", width: t[4], height: t[4] }} />
        ))}
      </div>
      {v ? <Game room={room} /> : <Lobby room={room} />}
      {showTeams && v && (
        <TeamReveal
          v={v}
          onClose={() => {
            setSeenTeams(key);
            storage.set("ps:teams", key);
          }}
        />
      )}
      {!room.online && room.snapshot && <div className="ps-offline">连接中断，正在重连…</div>}
    </div>
  ));
}
