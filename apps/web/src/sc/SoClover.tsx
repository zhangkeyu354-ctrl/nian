import { hasRoomInvitation } from "../room-entry-intent.ts";
import { useScrollTop } from "../scroll-top.ts";
import { nameInitial } from "../nickname.ts";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { SCSnapshot } from "../../../../packages/shared/src/sc-protocol.ts";
import type {
  Placement,
  SCView,
} from "../../../../packages/so-clover/src/index.ts";
import { useSCRoom } from "./sc-net.ts";
import { SeatReclaimDialog } from "../SeatReclaimDialog.tsx";
import { setUiSound } from "../game-sound.ts";
import { haptic, RollingNumber, staggerStyle, toast, useHapticSetting, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import "./sc.css";

type Room = ReturnType<typeof useSCRoom>;
const saved = {
  get(k: string) {
    try {
      return localStorage.getItem(k) ?? "";
    } catch {
      return "";
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
export function SoClover(credentials: { code?: string; token?: string } = {}) {
  const room = useSCRoom(credentials),
    s = room.snapshot;
  useRoomErrorToast(room.error);
  useScrollTop(!s?.view ? "lobby" : s.view.phase === "FINISHED" ? "over" : "game");
  const [name, setName] = useState(() => saved.get("sc:name"));
  const [code, setCode] = useState(
    () => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "",
  );
  if (!s || s.mySeat === null)
    return (
      <main className="sc-app sc-start">
        <a href="/">‹ 返回大厅</a>
        <header className="sc-start-art">
          <img src="/assets/hall/sc-wide.webp" alt="" width={1120} height={630} fetchPriority="high" />
          <h1>幸运四叶草</h1>
          <p>写下四个提示词，一起拼回词卡。</p>
        </header>
        <section className="sc-panel">
          <label>
            你的昵称
            <input
              value={name}
              maxLength={12}
              onChange={(e) => {
                setName(e.target.value);
                saved.set("sc:name", e.target.value);
              }}
              placeholder="输入昵称"
            />
          </label>
          {s ? (
            <button
              className="sc-primary"
              disabled={room.pending}
              onClick={() => room.claim(name)}
            >
              入座 {s.code}
            </button>
          ) : (
            <>
              {!hasRoomInvitation() && <button
                className="sc-primary"
                disabled={room.pending}
                onClick={() => room.create(name)}
              >
                创建房间
              </button>}
              <div className="sc-join">
                <input
                  value={code}
                  maxLength={4}
                  placeholder="房间号"
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
                <button
                  disabled={room.pending || code.length !== 4}
                  onClick={() => room.join(code, name)}
                >
                  加入房间
                </button>
              </div>
            </>
          )}
          {room.error && <p className="sc-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    );
  // 有人换设备想接回本设备的座位时，在这里弹出确认框（和其他游戏一致）
  const reclaim = room.socketRef.current ? <SeatReclaimDialog socket={room.socketRef.current} game="sc" code={s.code} /> : null;
  if (!s.view) return <>{reclaim}<Lobby room={room} s={s} /></>;
  return <>{reclaim}<Game room={room} s={s} v={s.view} /></>;
}
function CloverIcon() {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label="四叶草">
      <g fill="#3fa34d" stroke="#2b7a38" strokeWidth="2">
        <path d="M48 48C29 46 13 35 13 23 13 10 28 7 38 16c8 7 11 20 10 32Z" />
        <path d="M52 48C54 29 65 13 77 13c13 0 16 15 7 25-7 8-20 11-32 10Z" />
        <path d="M52 52c19 2 35 13 35 25 0 13-15 16-25 7-8-7-11-20-10-32Z" />
        <path d="M48 52C46 71 35 87 23 87 10 87 7 72 16 62c7-8 20-11 32-10Z" />
      </g>
      <path
        d="M50 51q4 26 19 45"
        fill="none"
        stroke="#2b7a38"
        strokeWidth="4"
      />
    </svg>
  );
}
function Rules({ compact = false }: { compact?: boolean }) {
  const [sound, setSound] = useState(() => saved.get("sc:sound") !== "0");
  const [hapticOn, setHapticOn] = useHapticSetting();
  useEffect(() => {
    setUiSound(sound);
  }, [sound]);
  return (
    <details className={compact ? "sc-rules-compact" : "sc-panel sc-rules"}>
      <summary>{compact ? "？" : "查看规则说明"}</summary>
      <div className={compact ? "sc-rules-popover" : undefined}>
      <ol>
        <li>
          每人拿 4 张卡，旋转后在四片叶子各写一个词，提示对应的两个外侧关键词。
        </li>
        <li>
          提示词只能是一个词，不能包含对应关键词。谐音、翻译等请大家自觉避免；这是中文版本地化规则，并非官方原文。
        </li>
        <li>
          所有人完成后，每轮猜一人的四叶草。主人只能旁观，下一位玩家负责提交答案。
        </li>
        <li>
          大家合作摆放并旋转候选卡。第一次全对得 6
          分；否则正确的卡锁定，错误的退回。第二次每张正确卡得 1 分。
        </li>
        <li>所有人都猜过后，合计全队分数。</li>
      </ol>
      <button
        className="sc-secondary tap"
        onClick={() => {
          setSound(!sound);
          saved.set("sc:sound", sound ? "0" : "1");
        }}
      >
        声音：{sound ? "开" : "关"}
      </button>
      <button
        className="sc-secondary tap"
        style={{ marginLeft: 8 }}
        onClick={() => setHapticOn(!hapticOn)}
      >
        震动：{hapticOn ? "开" : "关"}
      </button>
      </div>
    </details>
  );
}
function Lobby({ room, s }: { room: Room; s: SCSnapshot }) {
  const host = s.players[s.mySeat!].id === s.hostId;
  const ready =
    s.players.length === s.settings.count && s.players.every((p) => p.ready);
  return (
    <main className="sc-app">
      <header className="sc-head">
        <a href="/">‹ 大厅</a>
        <strong>幸运四叶草</strong>
        <span>房间 {s.code}</span>
        <Rules compact />
      </header>
      <section className="sc-panel">
        <h2>等待伙伴入座</h2>
        <p>
          已有 {s.players.length}/{s.settings.count}{" "}
          人。所有人准备后，由房主开始。
        </p>
        <div className="sc-people">
          {s.players.map((p) => (
            <div key={p.id} className={p.ready ? "ready" : ""}>
              <span className="sc-avatar">{nameInitial(p.name)}</span>
              <b>{p.name}</b>
              <small>{p.ready ? "已准备" : "未准备"}</small>
              {host && p.id !== s.hostId && (
                <button
                  onClick={() => room.act({ type: "KICK", target: p.seat })}
                >
                  移出
                </button>
              )}
            </div>
          ))}
        </div>
        <button
          className="sc-secondary tap"
          onClick={() =>
            navigator.clipboard?.writeText(
              location.origin + "/?game=sc&room=" + s.code,
            ).then(() => toast("已复制邀请链接", "success"), () => {})
          }
        >
          复制邀请链接
        </button>
      </section>
      {host && (
        <section className="sc-panel">
          <h2>房间设置</h2>
          <label>
            人数{" "}
            <select
              value={s.settings.count}
              onChange={(e) =>
                room.act({
                  type: "SET_SETTINGS",
                  count: Number(e.target.value),
                })
              }
            >
              {[3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} 人
                </option>
              ))}
            </select>
          </label>
          <label>
            干扰卡{" "}
            <select
              value={s.settings.distractors}
              onChange={(e) =>
                room.act({
                  type: "SET_SETTINGS",
                  distractors: Number(e.target.value) as 1 | 2,
                })
              }
            >
              <option value={1}>1 张</option>
              <option value={2}>2 张</option>
            </select>
          </label>
        </section>
      )}
      <div className="sc-actions">
        <button
          className="sc-secondary"
          onClick={() => room.act({ type: "READY_LOBBY" })}
        >
          {s.players[s.mySeat!].ready ? "取消准备" : "我准备好了"}
        </button>
        {host && (
          <button
            className="sc-primary"
            disabled={!ready || room.pending}
            onClick={() => room.act({ type: "START" })}
          >
            {ready
              ? "开始游戏"
              : `等待全员准备 (${s.players.filter((p) => p.ready).length}/${s.settings.count})`}
          </button>
        )}
      </div>
      {room.error && <p className="sc-error">{room.error}</p>}
    </main>
  );
}
const edges = ["top", "right", "bottom", "left"] as const;
function WordCard({
  words,
  rotation = 0,
  mini = false,
  highlight = [],
  outer = [],
}: {
  words: [string, string, string, string];
  rotation?: number;
  mini?: boolean;
  highlight?: number[];
  outer?: number[];
}) {
  return (
    <div
      className={"sc-word-card" + (mini ? " mini" : "")}
      style={{ transform: `rotate(${rotation * 90}deg)` }}
    >
      {words.map((w, i) => {
        const dir = (i + rotation) % 4;
        const tone = highlight.includes(dir) ? " hot" : outer.length && !outer.includes(dir) ? " inner" : "";
        return (
          <span key={i} className={"sc-w e" + i + tone}>
            <b className={"sc-wt" + (w.length >= 4 ? " l4" : w.length === 3 ? " l3" : "")}>{w}</b>
          </span>
        );
      })}
      <i />
    </div>
  );
}
// Board drawn on a 1000×1000 square. Cards fill the centre 50%; each leaf grows
// from one card edge to the board edge and carries a white writing strip.
const BOARD_GEOMETRY = {
  side: 1000,
  cardLeft: 250,
  cardTop: 250,
  cardSize: 500,
  gap: 12,
  writing: [
    { left: 270, top: 118, width: 460, height: 118 },
    { left: 764, top: 270, width: 118, height: 460 },
    { left: 270, top: 764, width: 460, height: 118 },
    { left: 118, top: 270, width: 118, height: 460 },
  ],
} as const;
const LEAF_PATH =
  "M500 268 C318 268 196 232 200 136 C204 52 290 6 386 12 C446 16 484 44 500 74 C516 44 554 16 614 12 C710 6 796 52 800 136 C804 232 682 268 500 268Z";
function CloverBoard() {
  return <svg className="sc-board-base" viewBox="0 0 1000 1000" aria-hidden="true">
    <defs>
      <radialGradient id="sc-leaf-fill" cx="50%" cy="18%" r="85%">
        <stop offset="0" stopColor="#4fb35b" />
        <stop offset=".55" stopColor="#3fa34d" />
        <stop offset="1" stopColor="#379a45" />
      </radialGradient>
      <filter id="sc-leaf-shadow" x="-10%" y="-10%" width="120%" height="130%">
        <feDropShadow dx="0" dy="6" stdDeviation="7" floodColor="#1d4a24" floodOpacity=".28" />
      </filter>
    </defs>
    <path d="M700 700 C760 770 800 860 900 950" fill="none" stroke="#2f8a3c" strokeWidth="26" strokeLinecap="round" filter="url(#sc-leaf-shadow)" />
    <rect x="232" y="232" width="536" height="536" rx="34" fill="#2f8a3c" filter="url(#sc-leaf-shadow)" />
    {[0, 90, 180, 270].map((turn) => <g key={turn} transform={`rotate(${turn} 500 500)`}>
      <path d={LEAF_PATH} fill="url(#sc-leaf-fill)" stroke="#2a8038" strokeWidth="5" filter="url(#sc-leaf-shadow)" />
            <rect x="270" y="118" width="460" height="118" rx="30" fill="#fdfdf9" stroke="#24742f" strokeOpacity=".35" strokeWidth="4" />
          </g>)}
    <rect x="250" y="250" width="500" height="500" rx="22" fill="#cfe5c6" />
  </svg>;
}
function Leaf({
  index,
  clue,
  active,
  onClick,
  editable,
  editing,
  draft,
  onDraft,
  onCommit,
}: {
  index: number;
  clue: string;
  active: boolean;
  onClick?: () => void;
  editable: boolean;
  editing?: boolean;
  draft?: string;
  onDraft?: (value: string) => void;
  onCommit?: () => void;
}) {
  const zone = BOARD_GEOMETRY.writing[index];
  // Each strip has 42 board-width units after padding. Size for the writing
  // width even on the two rotated leaves, not the current viewport width.
  const length = Math.max(1, Array.from(editing ? draft ?? "" : clue).length);
  const clueSize = Math.max(4.4, Math.min(6.4, 40 / length));
  return (
    <div
      className={"sc-leaf leaf-" + index + (active ? " active" : "")}
      style={{ "--sc-clue-size": `${clueSize}cqw`, left: `${zone.left / 10}%`, top: `${zone.top / 10}%`, width: `${zone.width / 10}%`, height: `${zone.height / 10}%`, "--sc-writing-width": `${BOARD_GEOMETRY.writing[0].width / BOARD_GEOMETRY.writing[0].height * 100}%`, "--sc-writing-height": `${BOARD_GEOMETRY.writing[0].height / BOARD_GEOMETRY.writing[0].width * 100}%` } as CSSProperties}
    >
      {editing ? <input autoFocus maxLength={8} value={draft ?? ""} onChange={(e) => onDraft?.(e.target.value)} onCompositionStart={(e) => { e.currentTarget.dataset.ime = "1"; }} onCompositionEnd={(e) => { e.currentTarget.dataset.ime = ""; }} onFocus={(e) => e.currentTarget.scrollIntoView({ block: "center", behavior: "smooth" })} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.dataset.ime !== "1" && e.keyCode !== 229) e.currentTarget.blur(); }} onBlur={onCommit} aria-label={`第 ${index + 1} 片叶子的提示词`} />
        : <button type="button" className={clue ? "written" : "empty"} disabled={!onClick || (!editable && !clue)} onClick={onClick}
            aria-label={`第 ${index + 1} 片叶子，${editable ? "编辑提示词" : "查看完整提示词"}${clue ? `：${clue}` : ""}`}
            aria-expanded={editable || !clue ? undefined : active}
          >{clue || (editable ? <><small>✎</small><em>写提示词</em></> : "暂无提示词")}</button>}
    </div>
  );
}
function visibleClues(v: SCView) {
  return v.phase === "CLUE" ? v.own?.clues : v.clues;
}
function BoardView({
  v,
  owner,
  onLeaf,
  onCard,
  onSlot,
  onDrop,
  selected,
  recentToken,
  actorName,
  actorColor,
  activeLeaf,
  ghost,
  canWriteClues,
  editingLeaf,
  draft,
  onDraft,
  onCommit,
}: {
  v: SCView;
  owner: boolean;
  onLeaf?: (i: number) => void;
  onCard?: (i: number) => void;
  onSlot?: (i: number) => void;
  onDrop?: (slot: number, token: number) => void;
  selected: number | null;
  recentToken?: number | null;
  actorName?: string | null;
  actorColor?: string;
  activeLeaf?: number | null;
  ghost?: (Placement | null)[] | null;
  canWriteClues: boolean;
  editingLeaf?: number | null;
  draft?: string;
  onDraft?: (value: string) => void;
  onCommit?: () => void;
}) {
  const own = v.own;
  const clues = visibleClues(v);
  const outerDirections = [[0, 3], [0, 1], [2, 3], [2, 1]];
  const leafSlots = [[0, 1], [1, 3], [2, 3], [0, 2]];
  return (
    <div
      className={
        "sc-board" +
        (v.phase === "CLUE" ? " clue-board" : "") +
        (v.phase === "REVEAL" && v.score === 6 ? " perfect" : "") +
        (v.phase === "SOLVE" && v.attempt === 2 ? " retry" : "")
      }
    >
      <CloverBoard />
      {[0, 1, 2, 3].map((i) => (
        <Leaf
          key={i}
          index={i}
          clue={clues?.[i] ?? ""}
          active={activeLeaf === i}
          editable={canWriteClues}
          onClick={onLeaf ? () => onLeaf(i) : undefined}
          editing={canWriteClues && editingLeaf === i}
          draft={draft}
          onDraft={onDraft}
          onCommit={onCommit}
        />
      ))}
      <div className="sc-grid" style={{ left: `${BOARD_GEOMETRY.cardLeft / 10}%`, top: `${BOARD_GEOMETRY.cardTop / 10}%`, width: `${BOARD_GEOMETRY.cardSize / 10}%`, height: `${BOARD_GEOMETRY.cardSize / 10}%`, gap: `${BOARD_GEOMETRY.gap / BOARD_GEOMETRY.cardSize * 100}%` }}>
        {[0, 1, 2, 3].map((i) => {
          const p = v.placements[i],
            candidate = p && v.candidates.find((c) => c.token === p.token),
            answer = v.answer?.[i],
            card = v.phase === "CLUE" ? own?.cards[i] : (answer ?? candidate);
          const ghostPlacement = ghost?.[i], ghostCard = ghostPlacement && v.candidates.find((c) => c.token === ghostPlacement.token);
          const rotation =
            v.phase === "CLUE"
              ? own?.rotations[i]
              : (answer?.rotation ?? p?.rotation);
          const locked = v.locked.includes(i) || (v.phase === "REVEAL" && !!answer);
          return (
            <button
              className={
                "sc-slot" +
                (locked ? " locked" : "") +
                (selected !== null && !locked ? " target" : "") +
                (p?.token === recentToken ? " recent" : "") +
                (v.phase === "REVEAL" && v.score > 0 && card ? " scored" : "")
              }
              style={
                p?.token === recentToken && actorColor
                  ? {
                      boxShadow: `inset 0 0 0 2px ${actorColor}, 0 0 13px ${actorColor}`,
                    }
                  : undefined
              }
              key={i}
              data-slot={i}
              data-token={p?.token}
              onClick={() =>
                selected !== null && onSlot
                  ? onSlot(i)
                  : card && onCard
                    ? onCard(i)
                    : onSlot?.(i)
              }
              onDragOver={(e) => {
                if (onDrop && !locked) e.preventDefault();
              }}
              onDrop={(e) => {
                const token = Number(e.dataTransfer.getData("text/plain"));
                if (Number.isInteger(token)) onDrop?.(i, token);
              }}
              draggable={!!candidate && !locked}
              onDragStart={(e) => {
                if (p) e.dataTransfer.setData("text/plain", String(p.token));
              }}
              aria-label={locked ? `卡位 ${i + 1}，已锁定` : `卡位 ${i + 1}`}
            >
              {card ? (
                <WordCard words={card.words} rotation={rotation ?? 0} highlight={outerDirections[i].filter((direction) => activeLeaf !== null && activeLeaf !== undefined && leafSlots[activeLeaf].includes(i) && direction === activeLeaf)} outer={outerDirections[i]} />
              ) : ghostCard && ghostPlacement ? (
                <div className="sc-ghost-card"><WordCard words={ghostCard.words} rotation={ghostPlacement.rotation} /></div>
              ) : (
                <span className="sc-empty" aria-hidden="true" />
              )}
              {card && onCard && v.phase === "SOLVE" && <span className="sc-rotate-hint" aria-hidden="true">↻</span>}
              {locked && <span className="sc-lock" aria-label="已锁定">🔒</span>}
              {p?.token === recentToken && actorName && (
                <span
                  className="sc-card-actor"
                  style={{ backgroundColor: actorColor }}
                >
                  {actorName}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
function Game({ room, s, v }: { room: Room; s: SCSnapshot; v: SCView }) {
  const [now, setNow] = useState(Date.now());
  const [showPlayer, setShowPlayer] = useState<number | null>(null);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const mine = s.mySeat!;
  const owner = mine === v.round;
  const decider = mine === v.decider;
  const [recentActor, setRecentActor] = useState<string | null>(null);
  useEffect(() => {
    if (v.phase === "SOLVE" && v.moveId && v.lastActor !== null) {
      setRecentActor(v.players[v.lastActor]);
      const t = setTimeout(() => setRecentActor(null), 1000);
      return () => clearTimeout(t);
    }
    setRecentActor(null);
  }, [v.phase, v.moveId, v.lastActor, v.players]);
  const [leaf, setLeaf] = useState<number | null>(null),
    [activeLeaf, setActiveLeaf] = useState<number | null>(null),
    [ghost, setGhost] = useState<(Placement | null)[] | null>(null),
    [scoreFly, setScoreFly] = useState<number | null>(null),
    [draft, setDraft] = useState(""),
    [selected, setSelected] = useState<number | null>(null),
    [confirm, setConfirm] = useState(false),
    [preview, setPreview] = useState<(Placement | null)[] | null>(null);
  const previous = useRef({ attempt: v.attempt, round: v.round, placements: v.placements, total: v.total });
  useEffect(() => {
    const old = previous.current;
    if (v.phase === "SOLVE" && v.attempt === 2 && old.attempt === 1 && old.round === v.round) {
      setGhost(old.placements.map((p, i) => v.locked.includes(i) ? null : p));
      navigator.vibrate?.([30, 40, 30]);
      const timer = setTimeout(() => setGhost(null), 600);
      previous.current = { attempt: v.attempt, round: v.round, placements: v.placements, total: v.total };
      return () => clearTimeout(timer);
    }
    if (v.total > old.total) {
      setScoreFly(v.total - old.total);
      navigator.vibrate?.(15);
      const timer = setTimeout(() => setScoreFly(null), 900);
      previous.current = { attempt: v.attempt, round: v.round, placements: v.placements, total: v.total };
      return () => clearTimeout(timer);
    }
    previous.current = { attempt: v.attempt, round: v.round, placements: v.placements, total: v.total };
  }, [v.attempt, v.round, v.placements, v.total, v.locked, v.phase]);
  useEffect(() => setPreview(null), [v.moveId, v.phase, v.round]);
  useEffect(() => {
    setSelected(null);
    setConfirm(false);
  }, [v.phase, v.round, v.attempt]);
  const place = (slot: number | null, token: number) => {
    navigator.vibrate?.(15);
    setSelected(null);
    const next = structuredClone(v.placements);
    const from = next.findIndex((p) => p?.token === token);
    const moving =
      from >= 0
        ? next[from]
        : {
            token,
            rotation:
              v.candidates.find((c) => c.token === token)?.rotation ?? 0,
          };
    if (from >= 0) next[from] = slot === null ? null : next[slot];
    if (slot !== null) next[slot] = moving;
    setPreview(next);
    void room.act({ type: "MOVE", slot, token }).then((ok) => {
      if (!ok) setPreview(null);
    });
  };
  const shown = preview ? { ...v, placements: preview } : v;
  const canSolve = v.phase === "SOLVE" && !owner;
  const canWriteClues = v.phase === "CLUE" && !v.done[mine] && !v.skipped[mine];
  const readingClue = !canWriteClues && activeLeaf !== null ? visibleClues(v)?.[activeLeaf] : null;
  useEffect(() => { setActiveLeaf(null); setLeaf(null); }, [v.phase, v.round, canWriteClues]);
  const commitClue = () => {
    if (leaf === null || !draft.trim()) return;
    void room.act({ type: "CLUE", leaf, text: draft }).then((ok) => { if (ok) { setLeaf(null); setActiveLeaf(null); } });
  };
  useEffect(() => {
    if (!canSolve) return;
    let drag: {
      token: number;
      x: number;
      y: number;
      fromSlot: boolean;
    } | null = null;
    const start = (event: TouchEvent) => {
      const el = (event.target as Element).closest<HTMLElement>(
        ".sc-candidate[data-token], .sc-slot[data-token]",
      );
      const touch = event.touches[0];
      if (el && touch && el.dataset.token !== undefined)
        drag = {
          token: Number(el.dataset.token),
          x: touch.clientX,
          y: touch.clientY,
          fromSlot: el.classList.contains("sc-slot"),
        };
    };
    const end = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (
        !drag ||
        !touch ||
        Math.hypot(touch.clientX - drag.x, touch.clientY - drag.y) < 18
      )
        return;
      const target = document.elementFromPoint(
        touch.clientX,
        touch.clientY,
      ) as Element | null;
      const slot = target?.closest<HTMLElement>(".sc-slot[data-slot]");
      if (slot && !slot.classList.contains("locked")) {
        place(Number(slot.dataset.slot), drag.token);
        event.preventDefault();
      } else if (drag.fromSlot && target?.closest(".sc-candidate-strip")) {
        place(null, drag.token);
        event.preventDefault();
      }
      drag = null;
    };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchend", end, { passive: false });
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchend", end);
    };
  }, [canSolve, v.placements, v.candidates]);
  const instruction =
    v.phase === "CLUE"
      ? v.skipped[mine]
        ? "你已被跳过本轮，重新连接后仍可旁观队友"
        : v.done[mine]
        ? `等待 ${v.players.filter((_, i) => !v.done[i]).join("、")} 写完提示词`
        : "旋转卡牌，给四片叶子各写一个提示词"
      : v.phase === "SOLVE"
        ? owner
          ? "这是你的四叶草，请不要给任何提示"
          : decider
            ? "合作摆放卡牌，准备好后由你提交答案"
            : `合作摆放卡牌，等待 ${v.players[(v.round + 1) % v.players.length]} 提交`
        : v.phase === "REVEAL"
          ? "正确摆法已公布，下一轮即将开始"
          : "全部四叶草都完成了";
  const ratio = v.total / v.maxScore;
  const rating =
    ratio === 1
      ? "四叶草今天集体开挂了。"
      : ratio >= 0.8
        ? "这份默契，值得写进传说。"
        : ratio >= 0.6
          ? "搭档之间有点心电感应。"
          : ratio >= 0.35
            ? "猜对不少，剩下的交给运气。"
            : "提示词很有个性，队友还在努力跟上。";
  const myTurn =
    (v.phase === "CLUE" && !v.done[mine] && !v.skipped[mine]) ||
    (v.phase === "SOLVE" && decider);
  const phaseRef = useRef<HTMLDivElement>(null);
  const { turnFlash } = useTurnAlert(myTurn, { bannerRef: phaseRef });
  return (
    <main className="sc-app sc-game">
      <header className="sc-head">
        <a href="/">‹ 大厅</a>
        <strong>{v.phase === "CLUE" ? `写提示词 · 已完成 ${v.done.filter(Boolean).length}/${v.players.length} 人${v.skipped.some(Boolean) ? ` · 跳过${v.skipped.filter(Boolean).length}` : ""}` : v.phase === "FINISHED" ? "游戏结算" : `推理：${v.players[v.round]} ${v.round + 1}/${v.players.length}`}</strong>
        <span>
          <RollingNumber value={v.total} />/{v.maxScore} 分
        </span>
        <Rules compact />
        {scoreFly !== null && <strong className="sc-score-fly">+{scoreFly}</strong>}
      </header>
      <div ref={phaseRef} key={`${v.phase}-${v.round}`} className={"sc-phase feel-phase-in" + (turnFlash ? " feel-turn-flash" : "")}>
        <b>
          {v.phase === "CLUE"
            ? `已完成 ${v.done.filter(Boolean).length}/${v.players.length} 人`
            : v.phase === "FINISHED"
              ? "游戏结算"
              : `正在推理：${v.players[v.round]}的四叶草 (${v.round + 1}/${v.players.length})`}
        </b>
        <p>{instruction}</p>
      </div>
      {recentActor && (
        <span className="sc-recent-actor">{recentActor} 刚刚调整了卡牌</span>
      )}
      {v.phase === "FINISHED" ? (
        <section className="sc-panel sc-finish feel-phase-in feel-win-celebrate">
          <CloverIcon />
          <h1>
            <RollingNumber value={v.total} /> <small>/ {v.maxScore}</small>
          </h1>
          <p>{rating}</p>
          <p>本房间历史最高：{s.best} 分</p>
          <h2>每个人的四叶草回顾</h2>
          <div className="sc-reviews feel-stagger">
            {v.review?.map((review, i) => (
              <section className="sc-review" key={i} style={staggerStyle(i)}>
                <h3>{v.players[i]}的四叶草 <b>{review.skipped ? "已跳过" : `${review.score} 分`}</b></h3>
                {!review.skipped && <>
                  <div className="sc-review-clues">{review.clues.map((clue, leaf) => <span key={leaf}>叶片 {leaf + 1}：{clue}</span>)}</div>
                  <div className="sc-review-cards">{review.answer.map((card, slot) => <div key={slot}><WordCard words={card.words} rotation={card.rotation} /></div>)}</div>
                </>}
              </section>
            ))}
          </div>
          {s.players[mine].id === s.hostId && (
            <button
              className="sc-primary"
              onClick={() => room.act({ type: "REMATCH" })}
            >
              再来一局
            </button>
          )}
        </section>
      ) : (
        <>
          <div className="sc-people compact">
            {v.players.map((name, i) => (
              <div
                key={i}
                className={
                  (i === v.round && v.phase !== "CLUE" ? "live " : "") +
                  (v.done[i] ? "ready" : "")
                }
              >
                <button className="sc-avatar" onClick={() => setShowPlayer(showPlayer === i ? null : i)} aria-label={`${name}${v.done[i] ? "，已完成" : ""}${i === v.decider && v.phase !== "CLUE" ? "，决定者" : ""}`}>{nameInitial(name)}{v.done[i] && <sup>✓</sup>}{i === v.decider && v.phase !== "CLUE" && <em>★</em>}</button>
                {showPlayer === i && <small>{name}{i === v.decider && v.phase !== "CLUE" ? " · 决定者" : ""}</small>}
              </div>
            ))}
          </div>
          <BoardView
            v={shown}
            owner={owner}
            selected={selected}
            activeLeaf={activeLeaf}
            ghost={ghost}
            canWriteClues={canWriteClues}
            editingLeaf={leaf}
            draft={draft}
            onDraft={setDraft}
            onCommit={commitClue}
            recentToken={recentActor ? v.lastToken : null}
            actorName={recentActor}
            actorColor={
              v.lastActor === null
                ? undefined
                : [
                    "#e2a635",
                    "#5ca8bd",
                    "#b187c4",
                    "#e27e64",
                    "#79b45d",
                    "#d69aaf",
                  ][v.lastActor]
            }
            onLeaf={
              canWriteClues
                ? (i) => {
                    setActiveLeaf(i);
                    setLeaf(i);
                    setDraft(v.own?.clues[i] ?? "");
                  }
                : (i) => setActiveLeaf(current => current === i ? null : i)
            }
            onCard={
              v.phase === "CLUE" && !v.done[mine] && !v.skipped[mine]
                ? (i) =>
                    room.act({ type: "ROTATE_OWN", slot: i }).then(() => {})
                : canSolve
                  ? (i) => {
                      const p = shown.placements[i];
                      if (p) {
                        const next = structuredClone(shown.placements);
                        next[i]!.rotation = (next[i]!.rotation + 1) % 4;
                        setPreview(next);
                        void room
                          .act({ type: "ROTATE", token: p.token })
                          .then((ok) => {
                            if (!ok) setPreview(null);
                          });
                      }
                    }
                  : undefined
            }
            onSlot={
              canSolve && selected !== null
                ? (i) => place(i, selected)
                : undefined
            }
            onDrop={canSolve ? (i, token) => place(i, token) : undefined}
          />
          {activeLeaf !== null && readingClue && <p className="sc-pair-guide" role="status">
            <span>第 {activeLeaf + 1} 片叶子：</span><strong>{readingClue}</strong>
            {v.phase === "SOLVE" && <small>{(() => {
              const slots = [[0, 1], [1, 3], [2, 3], [0, 2]][activeLeaf];
              return slots.map((slot) => {
                const p = shown.placements[slot];
                const card = p && shown.candidates.find((candidate) => candidate.token === p.token);
                return card && p ? card.words[(activeLeaf - p.rotation + 4) % 4] : "待放卡";
              }).join(" + ");
            })()}</small>}
          </p>}
          {v.phase === "SOLVE" && (
            <div className="sc-candidates">
              <h2>候选卡 {v.attempt === 2 ? "· 第二次机会" : ""}</h2>
              <div
                className="sc-candidate-strip"
                style={{ gridTemplateColumns: `repeat(${Math.min(3, Math.max(1, shown.candidates.filter((c) => !shown.placements.some((p) => p?.token === c.token)).length))}, minmax(0, 1fr))` }}
                onDragOver={(e) => {
                  if (canSolve) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (!canSolve) return;
                  const token = Number(e.dataTransfer.getData("text/plain"));
                  if (Number.isInteger(token)) place(null, token);
                }}
              >
                {shown.candidates
                  .filter(
                    (c) => !shown.placements.some((p) => p?.token === c.token),
                  )
                  .map((c, i) => (
                    <button
                      key={c.token}
                      data-token={c.token}
                      className={
                        "sc-candidate" + (selected === c.token ? " chosen" : "")
                      }
                      style={{ animationDelay: `${i * 50}ms` }}
                      disabled={!canSolve}
                      draggable={canSolve}
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", String(c.token))
                      }
                      onClick={() => setSelected(c.token)}
                    >
                      <WordCard words={c.words} rotation={c.rotation} mini />
                      <small>候选卡 {i + 1}</small>
                    </button>
                  ))}
              </div>
              {canSolve && (
                <p>点叶片看完整提示词。点候选卡再点卡位，或拖动卡牌；点已放好的卡可旋转。</p>
              )}
            </div>
          )}
          {v.phase === "REVEAL" && (
            <section className="sc-panel sc-reveal">
              <h2>本轮 +{v.score} 分</h2>
              <p>正确摆法已显示，3 秒后进入下一轮。</p>
            </section>
          )}
          {v.phase === "CLUE" && leaf !== null && <p className="sc-input-pair">{room.error ? <span className="sc-error">{room.error}</span> : <>对应：{(() => {
            const slots = [[0, 1], [1, 3], [2, 3], [0, 2]][leaf];
            return slots.map((slot) => v.own?.cards[slot].words[(leaf - (v.own?.rotations[slot] ?? 0) + 4) % 4]).join(" + ");
          })()}</>}</p>}
          {room.error && <p className="sc-error">{room.error}</p>}
          {v.phase === "CLUE" && s.players[mine].id === s.hostId && s.players.some((player, i) => !player.connected && !v.done[i] && !v.skipped[i]) && (
            <div className="sc-skip-list">{s.players.map((player, i) => !player.connected && !v.done[i] && !v.skipped[i] && <button key={i} disabled={room.pending || !player.disconnectedAt || now - player.disconnectedAt < 60_000} onClick={() => room.act({ type: "SKIP", target: i })}>跳过{player.name}{player.disconnectedAt && now - player.disconnectedAt < 60_000 ? `（${Math.ceil((60_000 - (now - player.disconnectedAt)) / 1000)} 秒后可用）` : ""}</button>)}</div>
          )}
          <div className="sc-actions">
            {v.phase === "CLUE" && !v.skipped[mine] && (
              <button
                className={"sc-primary tap" + (!v.done[mine] && v.own?.clues.every(Boolean) && !room.pending ? " feel-can-act" : "")}
                disabled={
                  room.pending ||
                  (!v.done[mine] && !v.own?.clues.every(Boolean))
                }
                onClick={() => room.act({ type: "READY", done: !v.done[mine] })}
              >
                {room.pending ? "提交中…" : v.done[mine] ? "撤回并修改" : "完成提示词"}
              </button>
            )}
            {canSolve && selected !== null && (
              <button
                className="sc-secondary"
                onClick={() => place(null, selected)}
              >
                取消选中卡牌
              </button>
            )}
            {canSolve && decider && (
              <>
                {!shown.placements.every(Boolean) && <p>还差 {shown.placements.filter((p) => !p).length} 张卡</p>}
                {confirm && <p>确定提交？4 张卡都放好了</p>}
                <button
                  className={"sc-primary tap" + (shown.placements.every(Boolean) && !room.pending ? " feel-can-act" : "")}
                  disabled={room.pending || !shown.placements.every(Boolean)}
                  onClick={() => {
                    if (!confirm) setConfirm(true);
                    else {
                      setConfirm(false);
                      haptic("success");
                      void room.act({ type: "SUBMIT" });
                    }
                  }}
                >
                  {room.pending ? "提交中…" : confirm ? "确认提交答案" : "提交答案"}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </main>
  );
}
