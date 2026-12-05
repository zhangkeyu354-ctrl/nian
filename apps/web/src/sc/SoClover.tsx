import { useEffect, useState } from "react";
import type { SCSnapshot } from "../../../../packages/shared/src/sc-protocol.ts";
import type {
  Placement,
  SCView,
} from "../../../../packages/so-clover/src/index.ts";
import { useSCRoom } from "./sc-net.ts";
import { setUiSound } from "../game-sound.ts";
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
  const [name, setName] = useState(() => saved.get("sc:name"));
  const [code, setCode] = useState(
    () => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "",
  );
  if (!s || s.mySeat === null)
    return (
      <main className="sc-app sc-start">
        <a href="/">‹ 返回大厅</a>
        <div className="sc-start-art">
          <CloverIcon />
          <h1>幸运四叶草</h1>
          <p>把四个词写在叶片上，再一起找回原来的卡牌。</p>
        </div>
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
              <button
                className="sc-primary"
                disabled={room.pending}
                onClick={() => room.create(name)}
              >
                创建房间
              </button>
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
  if (!s.view) return <Lobby room={room} s={s} />;
  return <Game room={room} s={s} v={s.view} />;
}
function CloverIcon() {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label="四叶草">
      <g fill="#3fa34d" stroke="#2b7a38" strokeWidth="2">
        <path d="M49 48C10 48 10 11 27 9c13-2 23 11 23 23C50 15 63 6 75 11c20 9 5 37-26 38Z" />
        <path d="M51 50c37-3 49 29 28 41-14 8-29-7-29-22 1 17-13 26-26 22C3 84 13 50 51 50Z" />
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
function Rules() {
  const [sound, setSound] = useState(() => saved.get("sc:sound") !== "0");
  useEffect(() => {
    setUiSound(sound);
  }, [sound]);
  return (
    <details className="sc-panel sc-rules">
      <summary>查看规则说明</summary>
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
        className="sc-secondary"
        onClick={() => {
          setSound(!sound);
          saved.set("sc:sound", sound ? "0" : "1");
        }}
      >
        声音：{sound ? "开" : "关"}
      </button>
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
              <span className="sc-avatar">{p.name[0]}</span>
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
          className="sc-secondary"
          onClick={() =>
            navigator.clipboard?.writeText(
              location.origin + "/?game=sc&room=" + s.code,
            )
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
      <Rules />
    </main>
  );
}
const edges = ["top", "right", "bottom", "left"] as const;
function WordCard({
  words,
  rotation = 0,
  mini = false,
}: {
  words: [string, string, string, string];
  rotation?: number;
  mini?: boolean;
}) {
  return (
    <div
      className={"sc-word-card" + (mini ? " mini" : "")}
      style={{ transform: `rotate(${rotation * 90}deg)` }}
    >
      {words.map((w, i) => (
        <span key={i} className={"sc-word " + edges[i]}>
          {w}
        </span>
      ))}
      <i />
    </div>
  );
}
function Leaf({
  index,
  clue,
  active,
  onClick,
}: {
  index: number;
  clue: string;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      className={"sc-leaf leaf-" + index + (active ? " active" : "")}
      onClick={onClick}
      disabled={!onClick}
    >
      <svg viewBox="0 0 160 95" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M80 90C12 59 -4 22 23 7c23-13 45 5 57 20C94 5 120 -3 143 12c29 20-8 58-63 78Z"
          fill="#3fa34d"
          stroke="#2b7a38"
          strokeWidth="2"
        />
        <path
          d="M80 85Q65 46 25 16M80 85Q101 40 139 17"
          fill="none"
          stroke="#7fd07a"
          strokeWidth="2"
          opacity=".6"
        />
      </svg>
      <span>{clue || "写提示词"}</span>
    </button>
  );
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
}) {
  const own = v.own;
  const clueText = v.phase === "CLUE" ? own?.clues : v.clues;
  return (
    <div
      className={
        "sc-board" +
        (v.phase === "REVEAL" && v.score === 6 ? " perfect" : "") +
        (v.phase === "SOLVE" && v.attempt === 2 ? " retry" : "")
      }
    >
      <div className="sc-board-glow" />
      {[0, 1, 2, 3].map((i) => (
        <Leaf
          key={i}
          index={i}
          clue={(v.phase === "CLUE" ? own?.clues : v.clues)?.[i] ?? ""}
          active={v.phase === "CLUE" && !!onLeaf}
          onClick={onLeaf ? () => onLeaf(i) : undefined}
        />
      ))}
      <div className="sc-grid">
        {[0, 1, 2, 3].map((i) => {
          const p = v.placements[i],
            candidate = p && v.candidates.find((c) => c.token === p.token),
            answer = v.answer?.[i],
            card = v.phase === "CLUE" ? own?.cards[i] : (answer ?? candidate);
          const rotation =
            v.phase === "CLUE"
              ? own?.rotations[i]
              : (answer?.rotation ?? p?.rotation);
          const locked = v.locked.includes(i) && !answer;
          return (
            <button
              className={
                "sc-slot" +
                (locked ? " locked" : "") +
                (selected !== null && !locked ? " target" : "") +
                (p?.token === recentToken ? " recent" : "")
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
                <WordCard words={card.words} rotation={rotation ?? 0} />
              ) : (
                <span className="sc-empty">{i + 1}</span>
              )}
              {locked && <span className="sc-lock">已锁定</span>}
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
      <span className="sc-side-clue left">{clueText?.[3] || "写提示词"}</span>
      <span className="sc-side-clue right">{clueText?.[1] || "写提示词"}</span>
      <span className="sc-bottom-clue">{clueText?.[2] || "写提示词"}</span>
    </div>
  );
}
function Game({ room, s, v }: { room: Room; s: SCSnapshot; v: SCView }) {
  const mine = s.mySeat!;
  const owner = mine === v.round;
  const decider = mine === (v.round + 1) % v.players.length;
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
    [draft, setDraft] = useState(""),
    [selected, setSelected] = useState<number | null>(null),
    [confirm, setConfirm] = useState(false),
    [preview, setPreview] = useState<(Placement | null)[] | null>(null);
  useEffect(() => setPreview(null), [v.moveId, v.phase, v.round]);
  useEffect(() => {
    setSelected(null);
    setConfirm(false);
  }, [v.phase, v.round, v.attempt]);
  const place = (slot: number | null, token: number) => {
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
      ? v.done[mine]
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
  const ratio = v.total / (v.players.length * 6);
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
  return (
    <main className="sc-app sc-game">
      <header className="sc-head">
        <a href="/">‹ 大厅</a>
        <strong>幸运四叶草</strong>
        <span>
          {v.total}/{v.players.length * 6} 分
        </span>
      </header>
      <div className="sc-phase">
        <b>
          {v.phase === "CLUE"
            ? `写提示词 ${v.done.filter(Boolean).length}/${v.players.length}`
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
        <section className="sc-panel sc-finish">
          <CloverIcon />
          <h1>
            {v.total} <small>/ {v.players.length * 6}</small>
          </h1>
          <p>{rating}</p>
          <p>本房间历史最高：{s.best} 分</p>
          <div>
            {v.scores.map((score, i) => (
              <div key={i}>
                {v.players[i]}的四叶草 <b>{score} 分</b>
              </div>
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
                <span className="sc-avatar">{name[0]}</span>
                <small>
                  {name}
                  {i === (v.round + 1) % v.players.length && v.phase !== "CLUE"
                    ? " · 决定者"
                    : ""}
                </small>
              </div>
            ))}
          </div>
          <BoardView
            v={shown}
            owner={owner}
            selected={selected}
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
              v.phase === "CLUE" && !v.done[mine]
                ? (i) => {
                    setLeaf(i);
                    setDraft(v.own?.clues[i] ?? "");
                  }
                : undefined
            }
            onCard={
              v.phase === "CLUE" && !v.done[mine]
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
          {v.phase === "SOLVE" && (
            <div className="sc-candidates">
              <h2>候选卡 {v.attempt === 2 ? "· 第二次机会" : ""}</h2>
              <div
                className="sc-candidate-strip"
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
                <p>点候选卡再点卡位，或拖动卡牌。点已放好的卡可旋转。</p>
              )}
            </div>
          )}
          {v.phase === "REVEAL" && (
            <section className="sc-panel sc-reveal">
              <h2>本轮 +{v.score} 分</h2>
              <p>正确摆法已显示，3 秒后进入下一轮。</p>
            </section>
          )}
          {v.phase === "CLUE" && leaf !== null && (
            <div className="sc-input-wrap">
              <label>
                第 {leaf + 1} 片叶子的提示词
                <input
                  autoFocus
                  value={draft}
                  maxLength={8}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      void room
                        .act({ type: "CLUE", leaf, text: draft })
                        .then((ok) => {
                          if (ok) setLeaf(null);
                        });
                    }
                  }}
                />
              </label>
              <button
                onClick={() => {
                  void room
                    .act({ type: "CLUE", leaf, text: draft })
                    .then((ok) => {
                      if (ok) setLeaf(null);
                    });
                }}
              >
                写入提示词
              </button>
              <button onClick={() => setLeaf(null)}>取消</button>
            </div>
          )}
          {room.error && <p className="sc-error">{room.error}</p>}
          <div className="sc-actions">
            {v.phase === "CLUE" && (
              <button
                className="sc-primary"
                disabled={
                  room.pending ||
                  (!v.done[mine] && !v.own?.clues.every(Boolean))
                }
                onClick={() => room.act({ type: "READY", done: !v.done[mine] })}
              >
                {v.done[mine] ? "撤回并修改" : "完成提示词"}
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
                {confirm && <p>确定提交？4 张卡都放好了</p>}
                <button
                  className="sc-primary"
                  disabled={room.pending || !shown.placements.every(Boolean)}
                  onClick={() => {
                    if (!confirm) setConfirm(true);
                    else {
                      setConfirm(false);
                      navigator.vibrate?.(15);
                      void room.act({ type: "SUBMIT" });
                    }
                  }}
                >
                  {confirm ? "确认提交答案" : "提交答案"}
                </button>
              </>
            )}
          </div>
        </>
      )}
      <Rules />
    </main>
  );
}
