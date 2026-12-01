import React, { useEffect, useMemo, useRef, useState } from "react";
import { KickButton } from "../KickButton.tsx";
import { playCue, playFxSound } from "../game-sound.ts";
import "./spots.css";
import { useSPRoom } from "./sp-net.ts";
import { SP_EMOTES } from "../../../../packages/shared/src/sp-protocol.ts";
import {
  dog, trick, TRICKS, BEGINNER, checkPlace, CAN_DISCARD, openSlots, pawsOf, yardTotal, isComplete, scoredCount, incompleteDogs, BUST_OVER,
  type SPView, type Target, type Source, type TrickId, type LogEntry, type PlayerState, type Step,
} from "../../../../packages/spots/src/index.ts";
import ART from "./art.json" with { type: "json" };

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
export const SEAT_COLORS = ["#e8623c", "#3d8fd8", "#8b5cc8", "#3ea35a"];
/** 仅测试用：?sptest_seed= 固定种子（生产服务器会拒绝）。建房后网址会变，所以在载入时就读出来 */
const TEST_SEED = typeof location !== "undefined" ? Number(new URLSearchParams(location.search).get("sptest_seed")) || 0 : 0;
const hasArt = (k: string) => (ART as Record<string, boolean>)[k] === true;
const artUrl = (k: string) => `/assets/spots/${k}.webp`;

/* ---------- 骰子：白底、黑色「斑点」点数（不规则圆斑，像狗身上的花纹） ---------- */
const PIPS: Record<number, [number, number, number][]> = {
  1: [[50, 50, 15]],
  2: [[30, 30, 11], [70, 70, 12]],
  3: [[27, 27, 10], [51, 52, 11], [74, 74, 10]],
  4: [[29, 29, 10], [71, 29, 10], [29, 71, 10], [71, 71, 10]],
  5: [[27, 27, 9], [73, 27, 9], [50, 50, 10], [27, 73, 9], [73, 73, 9]],
  6: [[29, 24, 8.5], [71, 24, 8.5], [29, 50, 8.5], [71, 50, 8.5], [29, 76, 8.5], [71, 76, 8.5]],
};
/** 每个斑点用 6 个控制点画成不规则的圆，种子固定，所以同一点数永远长一样 */
function blob(cx: number, cy: number, r: number, seed: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + seed;
    const k = 0.82 + 0.3 * Math.abs(Math.sin(seed * 7.3 + i * 2.1));
    pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]);
  }
  let d = "";
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i], p2 = pts[(i + 1) % pts.length];
    const m1 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], m2 = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
    d += (i ? "" : `M${m1[0].toFixed(1)},${m1[1].toFixed(1)}`) + `Q${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${m2[0].toFixed(1)},${m2[1].toFixed(1)}`;
  }
  return d + "Z";
}
export function Die({ v, ghost, className, style, onClick, testid }: { v: number; ghost?: boolean; className?: string; style?: React.CSSProperties; onClick?: () => void; testid?: string }) {
  return (
    <span className={"sp-die" + (ghost ? " ghost" : "") + (className ? " " + className : "")} style={style} onClick={onClick} data-testid={testid} role={onClick ? "button" : undefined} aria-label={`${v} 点`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <rect x="3" y="3" width="94" height="94" rx="22" className="sp-die-body" />
        {PIPS[v].map(([x, y, r], i) => (
          <path key={i} d={blob(x, y, r, v * 1.7 + i * 0.9)} className="sp-pip" />
        ))}
      </svg>
    </span>
  );
}
const Bone = ({ n, className }: { n?: number; className?: string }) => (
  <span className={"sp-bone" + (className ? " " + className : "")}>
    <svg viewBox="0 0 40 20" aria-hidden="true">
      <path d="M8 4a4 4 0 0 1 7 1h10a4 4 0 1 1 7 4 4 4 0 1 1-7 4H15a4 4 0 1 1-7-4 4 4 0 0 1 0-5z" />
    </svg>
    {n !== undefined && <b>{n}</b>}
  </span>
);
const Paw = () => (
  <svg className="sp-paw" viewBox="0 0 24 24" aria-hidden="true">
    <ellipse cx="12" cy="16" rx="5.2" ry="4.4" />
    <ellipse cx="5.2" cy="10" rx="2.3" ry="2.9" />
    <ellipse cx="9.4" cy="5.6" rx="2.3" ry="2.9" />
    <ellipse cx="14.6" cy="5.6" rx="2.3" ry="2.9" />
    <ellipse cx="18.8" cy="10" rx="2.3" ry="2.9" />
  </svg>
);
/** 原版狗卡是灰底黑白斑点狗；没有插画时用一只简笔斑点狗占位 */
const DOG_TINTS = ["#b7b7bb", "#b2b3b8", "#b9b8b6", "#b4b6b9"];
function DogSketch({ seed }: { seed: number }) {
  const spots = Array.from({ length: 7 }, (_, i) => {
    const a = Math.sin(seed * 9.1 + i * 3.7), b = Math.cos(seed * 4.3 + i * 2.9);
    return [50 + a * 20, 56 + b * 9, 3 + Math.abs(Math.sin(seed + i)) * 3.2];
  });
  return (
    <svg className="sp-dog-sketch" viewBox="0 0 100 75" aria-hidden="true">
      <path d="M22 62c-2-10 1-20 8-25 8-6 26-7 38-5 6 1 10-4 12-9 2-6 7-9 12-7 4 2 4 7 2 10-2 4-1 8 0 12 1 6-2 11-7 13l-1 11h-6l-1-9c-8 2-20 2-29 0l-2 9h-6l-1-9c-4-1-8-1-11 1l-1 8h-6z" fill="#fff" stroke="#1f1a17" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M86 19c3-4 9-4 10 0 1 5-2 9-5 10" fill="#1f1a17" />
      <circle cx="88" cy="25" r="1.3" fill="#1f1a17" />
      <path d="M22 44c-6-4-9-10-8-15" fill="none" stroke="#1f1a17" strokeWidth="1.8" strokeLinecap="round" />
      {spots.map(([x, y, r], i) => (
        <ellipse key={i} cx={x} cy={y} rx={r} ry={r * 0.82} fill="#1f1a17" />
      ))}
    </svg>
  );
}

/* ---------- 狗卡 ---------- */
function DogCard({
  d, size = "md", hl, sel, onSlot, testid,
}: {
  d: { card: number; dice: (number | null)[]; scored: boolean };
  size?: "md" | "sm" | "xs";
  /** 高亮可以放的格子 */
  hl?: Set<number>;
  /** 本次放置中已经指派过来的骰子：格子 → 点数 */
  sel?: Map<number, number>;
  onSlot?: (slot: number) => void;
  testid?: string;
}) {
  const c = dog(d.card);
  const art = hasArt("dog-" + c.id);
  const done = !d.scored && d.dice.every((x, i) => x !== null || sel?.has(i));
  return (
    <div className={`sp-dog ${size}${d.scored ? " scored" : ""}${done ? " done" : ""}`} data-testid={testid}>
      <div className="sp-dog-art" style={{ background: DOG_TINTS[c.id % DOG_TINTS.length] }}>
        {art ? <img src={artUrl("dog-" + c.id)} alt="" loading="lazy" /> : <DogSketch seed={c.id} />}
        {c.paws > 0 && (
          <span className="sp-dog-paws">
            {Array.from({ length: c.paws }, (_, i) => (
              <Paw key={i} />
            ))}
          </span>
        )}
        {d.scored && <span className="sp-dog-badge">✓</span>}
      </div>
      <div className="sp-dog-name">
        {c.zh}
        <small>{c.name}</small>
      </div>
      {!d.scored && (
        <div className="sp-slots">
          {c.slots.map((v, i) => {
            const filled = d.dice[i];
            const pend = sel?.get(i);
            const can = hl?.has(i);
            return (
              <span
                key={i}
                className={`sp-slot${filled ? " full" : ""}${pend ? " pend" : ""}${can ? " can" : ""}`}
                onClick={can || pend ? () => onSlot?.(i) : undefined}
                data-testid={testid ? `${testid}-slot-${i}` : undefined}
              >
                {filled ? <Die v={filled} /> : pend ? <Die v={pend} className="sp-drop" /> : <Die v={v} ghost />}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- 把戏板 ---------- */
function TrickTile({ id, up, treats, onClick, active, testid }: { id: TrickId; up: boolean; treats: number; onClick?: () => void; active?: boolean; testid?: string }) {
  const t = trick(id);
  return (
    <button type="button" className={`sp-trick c-${t.color}${up ? "" : " down"}${active ? " active" : ""}`} onClick={onClick} data-testid={testid} disabled={!onClick}>
      <span className="sp-trick-name">{t.zh}</span>
      <span className="sp-trick-en">{t.en}</span>
      {up && <span className="sp-trick-text">{t.text.filter((x) => x !== "THEN").join(" ")}</span>}
      {treats > 0 && (
        <span className="sp-trick-treats">
          {Array.from({ length: treats }, (_, i) => (
            <Bone key={i} />
          ))}
        </span>
      )}
    </button>
  );
}
function TrickText({ id }: { id: TrickId }) {
  const t = trick(id);
  return (
    <div className="sp-trick-full">
      {t.text.map((x, i) => (x === "THEN" ? <span key={i} className="sp-then">然后 ↓</span> : <p key={i}>{x}</p>))}
    </div>
  );
}

/* ---------- 院子 ---------- */
function Yard({ yard, mine, pending = [], hl, onTap, pick, testid }: { yard: number[]; mine?: boolean; pending?: number[]; hl?: boolean; onTap?: () => void; pick?: (i: number) => void; testid?: string }) {
  const total = yardTotal({ yard } as PlayerState) + pending.reduce((a, b) => a + b, 0);
  const danger = total > BUST_OVER;
  return (
    <div className={`sp-yard${mine ? " mine" : ""}${hl ? " can" : ""}${danger ? " danger" : ""}`} onClick={onTap} data-testid={testid}>
      <div className="sp-yard-grass">
        <span>院子</span>
        <span className={"sp-meter" + (danger ? " over" : total >= 6 ? " warn" : "")}>
          <b>{total}</b>/7
        </span>
      </div>
      <div className="sp-yard-dirt">
        {yard.map((v, i) => (
          <Die key={"y" + i} v={v} className={"sm" + (pick ? " pickable" : "")} onClick={pick ? () => pick(i) : undefined} />
        ))}
        {pending.map((v, i) => (
          <Die key={"p" + i} v={v} className="sm sp-drop pend" />
        ))}
        {!yard.length && !pending.length && <span className="sp-yard-empty">{hl ? "点这里埋下" : "还没埋骰子"}</span>}
      </div>
      <div className="sp-yard-bar">
        <i style={{ width: Math.min(100, (total / 8) * 100) + "%" }} />
      </div>
    </div>
  );
}

/* ---------- 规则 ---------- */
const RULES = (
  <div className="sp-rules">
    <h3>目标</h3>
    <p>先让 <b>6 只狗</b> 完成（翻成蓝色那面）的人获胜。每张狗卡上有几个斑点格子，用点数相同的骰子把格子全部填满，这只狗就完成了。</p>
    <h3>轮到你时，二选一</h3>
    <p><b>① 做一个把戏</b>：选一块正面朝上的把戏板，照上面的步骤做（多半是掷骰子）。把戏板上如果放着骨头，一起拿走。做完把它翻成背面。</p>
    <p><b>② 给狗计分</b>：把所有已经填满的狗一起翻面，弃掉上面的骰子，抽同样张数的新狗。主动计分时必须一次计完所有填满的狗。</p>
    <h3>放骰子与埋骰子</h3>
    <ul>
      <li>掷出的每颗骰子都要处理：放进自己狗卡上点数相同的空格，或者<b>埋进院子</b>。放不下的只能埋；放得下也可以选择埋。</li>
      <li>放置之前，可以花 <b>1 个骨头</b> 把这次掷出的骰子<b>全部重掷</b>（不能只挑几颗，除非是「追踪」），能花几次都行。</li>
      <li><b>院子总点数超过 7 就爆院</b>：院子和所有未完成狗卡上的骰子全部弃掉，回合立刻结束。已经完成的狗永远安全。</li>
      <li>做把戏途中如果把所有狗都填满了（且没爆），立刻自动计分、补抽新狗，然后接着做完这个把戏。</li>
    </ul>
    <h3>把戏板翻回</h3>
    <p>做完把戏后，如果只剩 1 块正面朝上，就在它上面放 1 个骨头，其余全部翻回正面。下一个选它的人拿走骨头。</p>
    <h3>其他</h3>
    <ul>
      <li>每人最多 6 张狗卡（含已完成的）。</li>
      <li>🐾 爪印：只算你<b>还没完成</b>的狗卡上的爪印，有些把戏会因此变强。</li>
      <li>每局用 6 块把戏：必有「嚎叫」「打滚」，再各色一块。新手推荐：嚎叫、散步、奔跑、打滚、捡球、讨食。</li>
      <li>单人模式：对手是假想玩家 Aila。她每回合掷 1 颗骰对应 1–6 号把戏板：正面就翻成背面并拿走上面的骨头；已经是背面就直接完成牌堆顶 1 只狗。她攒到 2 个骨头就换 1 只狗。谁先 6 只谁赢。</li>
    </ul>
    <h3>全部 22 块把戏</h3>
    <div className="sp-rules-tricks">
      {TRICKS.map((t) => (
        <div key={t.id} className={`sp-rules-trick c-${t.color}`}>
          <b>
            {t.zh} <small>{t.en}</small>
          </b>
          <TrickText id={t.id} />
        </div>
      ))}
    </div>
    <p className="sp-small">规则依据 CMYK 官方规则书与 Board Game Arena 官方授权数字版。开局每人 1 个骨头，并掷 1 颗骰埋进院子（官方数字版做法）。</p>
  </div>
);

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="sp-sheet-bg" onClick={onClose}>
      <div className="sp-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sp-sheet-head">
          <b>{title}</b>
          <button type="button" className="sp-x" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </div>
        <div className="sp-sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className={"sp-logo" + (small ? " small" : "")}>
      <span className="sp-logo-cn">狗运当骰</span>
      <span className="sp-logo-en">
        SP
        <Die v={2} className="inline" />
        TS
      </span>
    </div>
  );
}

const TUTORIAL = [
  { t: "填满狗狗身上的斑点", d: "每张狗卡上有几个斑点格子。掷出点数一样的骰子就能放进去，全部填满这只狗就完成了。先完成 6 只狗的人赢！", art: "dog" },
  { t: "放不下就埋进院子", d: "每颗骰子都要处理：放进狗卡，或者埋进院子。院子总点数超过 7 就「爆院」——院子和没完成的狗身上的骰子全部清空！", art: "yard" },
  { t: "选一个把戏", d: "轮到你时选一块把戏板照着做：有的掷几颗骰，有的能一直掷下去，有的拿骨头。用过的板子翻成背面，只剩一块时会全部翻回来。", art: "tricks" },
  { t: "骨头 = 重掷", d: "放骰子之前，花 1 个骨头可以把这一把全部重掷。填满的狗要记得「计分」，计过分的狗再也不会被爆院清掉。", art: "bone" },
];
function Tutorial({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const last = i === TUTORIAL.length - 1;
  const s = TUTORIAL[i];
  return (
    <div className="sp-over" data-testid="sp-tutorial">
      <div className="sp-over-card sp-tut">
        <div className="sp-tut-step">
          {TUTORIAL.map((_, k) => (
            <i key={k} className={k === i ? "on" : ""} />
          ))}
        </div>
        <div className="sp-tut-art" key={i}>
          {s.art === "dog" && <DogCard d={{ card: 7, dice: [1, null, 3], scored: false }} hl={new Set([1])} />}
          {s.art === "yard" && <Yard yard={[5, 2]} pending={[3]} />}
          {s.art === "tricks" && (
            <div className="sp-tut-tricks">
              {(["walk", "run", "fetch"] as TrickId[]).map((id) => (
                <TrickTile key={id} id={id} up treats={0} />
              ))}
            </div>
          )}
          {s.art === "bone" && (
            <div className="sp-tut-bone">
              <Bone n={1} className="big" />
              <span>→</span>
              {[4, 6, 1].map((v, k) => (
                <Die key={k} v={v} className="sp-roll" style={{ animationDelay: k * 80 + "ms" }} />
              ))}
            </div>
          )}
        </div>
        <h2>{s.t}</h2>
        <p>{s.d}</p>
        <div className="sp-tut-nav">
          {i > 0 && (
            <button className="sp-btn" onClick={() => setI(i - 1)}>
              上一步
            </button>
          )}
          <button className="sp-btn main grow" onClick={() => (last ? onClose() : setI(i + 1))} data-testid="sp-tut-next">
            {last ? "开始玩！" : "下一步"}
          </button>
        </div>
        {!last && (
          <button className="sp-link" onClick={onClose}>
            跳过
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- 大厅 ---------- */
function LobbyHero() {
  return (
    <div className="sp-hero">
      <div className="sp-hero-dice">
        {[3, 6, 1, 5, 2].map((v, i) => (
          <Die key={i} v={v} style={{ ["--i" as string]: i - 2 }} />
        ))}
      </div>
      <Logo />
    </div>
  );
}
function Lobby({ room }: { room: ReturnType<typeof useSPRoom> }) {
  const [name, setName] = useState(storage.get("sp:name") ?? "");
  const [code, setCode] = useState(new URLSearchParams(location.search).get("room") ?? "");
  const [rules, setRules] = useState(false);
  const [copied, setCopied] = useState(false);
  const s = room.snapshot;
  const save = (n: string) => {
    setName(n);
    storage.set("sp:name", n);
  };
  const rulesSheet = rules && (
    <Sheet title="狗运当骰 · 规则" onClose={() => setRules(false)}>
      {RULES}
    </Sheet>
  );
  if (!s || !s.mySeat) {
    return (
      <div className="sp-lobby">
        <LobbyHero />
        <p className="sp-sub">1–4 人 · 约 20 分钟 · 掷骰子填满狗狗的斑点</p>
        <label className="sp-field">
          昵称
          <input value={name} maxLength={12} onChange={(e) => save(e.target.value)} placeholder="你的名字" data-testid="sp-name" />
        </label>
        {s ? (
          <button className="sp-btn main" disabled={room.pending} onClick={() => room.claim(name)} data-testid="sp-claim">
            加入房间 {s.code}
          </button>
        ) : (
          <>
            <button className="sp-btn main" disabled={room.pending} onClick={() => room.create(name)} data-testid="sp-create">
              创建房间
            </button>
            <div className="sp-join">
              <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" data-testid="sp-code" />
              <button className="sp-btn" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)} data-testid="sp-join">
                加入
              </button>
            </div>
          </>
        )}
        <button className="sp-link" onClick={() => setRules(true)}>
          📖 规则说明
        </button>
        <a className="sp-link" href="/">
          ← 返回游戏大厅
        </a>
        {room.error && <p className="sp-err">{room.error}</p>}
        {rulesSheet}
      </div>
    );
  }
  const host = s.hostId === s.mySeat;
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const link = location.origin + "/?game=sp&room=" + s.code;
  return (
    <div className="sp-lobby">
      <LobbyHero />
      <div className="sp-code">
        房间号 <b data-testid="sp-room-code">{s.code}</b>
        <button
          className="sp-btn sm"
          onClick={() => {
            navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {});
            setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? "已复制 ✓" : "复制邀请链接"}
        </button>
      </div>
      <div className="sp-seats">
        {Array.from({ length: s.count }, (_, i) => {
          const p = s.players[i];
          return (
            <div key={i} className={`sp-seat${p ? "" : " empty"}${p?.ready ? " ready" : ""}`}>
              <span className="sp-avatar" style={{ background: p ? SEAT_COLORS[i] : undefined }}>
                {p ? p.name.replace(/^人机/, "").slice(0, 1) : i + 1}
              </span>
              <span className="sp-seat-name">{p ? p.name : "等待加入…"}</span>
              {p &&
                (p.bot ? (
                  <span className="sp-seat-state">
                    🤖 人机
                    {host && (
                      <button className="sp-btn sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>
                        移除
                      </button>
                    )}
                  </span>
                ) : (
                  <span className="sp-seat-state">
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
      {host && !full && s.count > 1 && (
        <button className="sp-btn" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })} data-testid="sp-add-bot">
          🤖 添加人机（人不够时补位）
        </button>
      )}
      {host ? (
        <>
          <div className="sp-row">
            <span>人数</span>
            {[1, 2, 3, 4].map((n) => (
              <button key={n} className={`sp-chip${s.count === n ? " on" : ""}`} disabled={n < s.players.length || room.pending} onClick={() => room.act({ type: "SET_SETTINGS", count: n })} data-testid={`sp-count-${n}`}>
                {n === 1 ? "单人" : n + " 人"}
              </button>
            ))}
          </div>
          <div className="sp-row">
            <span>把戏</span>
            <button className={`sp-chip${s.tricks === "beginner" ? " on" : ""}`} disabled={room.pending} onClick={() => room.act({ type: "SET_SETTINGS", tricks: "beginner" })}>
              新手推荐
            </button>
            <button className={`sp-chip${s.tricks === "random" ? " on" : ""}`} disabled={room.pending} onClick={() => room.act({ type: "SET_SETTINGS", tricks: "random" })} data-testid="sp-tricks-random">
              随机组合
            </button>
          </div>
        </>
      ) : (
        <p className="sp-sub">
          {s.count === 1 ? "单人模式" : s.count + " 人局"} · {s.tricks === "beginner" ? "新手推荐把戏" : "随机把戏"}
        </p>
      )}
      <p className="sp-sub small">
        {s.count === 1 ? "单人：对手是假想玩家 Aila，先完成 6 只狗的一方获胜" : s.tricks === "beginner" ? "嚎叫 · 散步 · 奔跑 · 打滚 · 捡球 · 讨食" : "嚎叫、打滚 + 绿蓝黄紫各随机一块"}
      </p>
      <button className={`sp-btn ${me.ready ? "" : "main"}`} disabled={room.pending} onClick={() => room.act({ type: "READY" })} data-testid="sp-ready">
        {me.ready ? "取消准备" : "准备"}
      </button>
      {host && (
        <button className="sp-btn main" disabled={!allReady || room.pending} onClick={() => { const seed = TEST_SEED; room.act(seed ? { type: "START", seed } : { type: "START" }); }} data-testid="sp-start">
          {allReady ? "开始游戏" : full ? "等待所有人准备" : "等待玩家加入"}
        </button>
      )}
      <button className="sp-link" onClick={() => setRules(true)}>
        📖 规则说明
      </button>
      <button className="sp-link" onClick={() => room.act({ type: "LEAVE" })}>
        离开房间
      </button>
      {room.error && <p className="sp-err">{room.error}</p>}
      {rulesSheet}
    </div>
  );
}

/* ---------- 播报 ---------- */
function describe(e: LogEntry, names: string[], me: number) {
  const n = e.seat === -1 ? "Aila" : e.seat === me ? "你" : names[e.seat];
  switch (e.type) {
    case "TRICK":
      return `${n}做了「${trick(e.trick!).zh}」` + (e.n ? `，拿走板上 ${e.n} 个骨头` : "");
    case "BUST":
      return `${n}爆院了！弃掉 ${e.dice?.length ?? 0} 颗骰子`;
    case "SCORE":
      return `${n}完成了 ${e.cards!.length} 只狗：${e.cards!.map((c) => dog(c).zh).join("、")}`;
    case "TREATS":
      return `${n}拿到 ${e.n} 个骨头`;
    case "DRAW":
      return `${n}抽到新狗：${e.cards!.map((c) => dog(c).zh).join("、")}`;
    case "RESET":
      return e.tile! >= 0 ? `把戏板全部翻回，剩下那块放上 1 个骨头` : "把戏板全部翻回";
    case "DIG":
      return `${n}刨了 ${e.n} 次坑`;
    case "TROT":
      return `${n}挪动了一颗骰子`;
    case "AILA":
      return e.text === "flip" ? `Aila 掷出 ${e.dice![0]}，翻掉 ${e.tile! + 1} 号把戏${e.n ? `，拿 ${e.n} 个骨头` : ""}` : e.text === "score" ? `Aila 掷出 ${e.dice![0]}，${e.tile! + 1} 号已是背面——完成 1 只狗` : "Aila 用 2 个骨头完成 1 只狗";
    case "WIN":
      return `${n}完成了第 6 只狗！`;
    default:
      return "";
  }
}

/* ---------- 做把戏前的选项 ---------- */
function TrickSetup({ v, me, tile, onCancel, onGo }: { v: SPView; me: number; tile: number; onCancel: () => void; onGo: (extra: Record<string, unknown>) => void }) {
  const id = v.tricks[tile].id;
  const p = v.players[me];
  const paws = pawsOf(p);
  const [guard, setGuard] = useState(0);
  const [bolt, setBolt] = useState(Math.max(3, Math.min(12, 3 + paws)));
  const [dig, setDig] = useState<{ seat: number; idx: number; delta: 1 | -1 }[]>([]);
  const [from, setFrom] = useState<{ dog: number; slot: number } | null>(null);
  const [to, setTo] = useState<{ dog: number; slot: number } | null>(null);
  const [src, setSrc] = useState<Source | null>(null);
  const [ret, setRet] = useState(0);
  const has = p.yard.length > 0 || p.dogs.some((d) => !d.scored && d.dice.some((x) => x !== null));
  let ready = true, body: React.ReactNode = null;
  if (id === "guard") {
    ready = guard > 0;
    body = (
      <>
        <p className="sp-hint">先说一个数字：掷出比它大的骰子会被弃掉。</p>
        <div className="sp-nums">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button key={n} className={"sp-num" + (guard === n ? " on" : "")} onClick={() => setGuard(n)} data-testid={`sp-guard-${n}`}>
              <Die v={n} />
            </button>
          ))}
        </div>
      </>
    );
  } else if (id === "bolt") {
    body = (
      <>
        <p className="sp-hint">拿出几颗骰子？一次掷 1 颗。剩下没掷的不超过你的 🐾（现在 {paws} 个）时可以提前停下。</p>
        <div className="sp-nums wrap">
          {[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
            <button key={n} className={"sp-chip" + (bolt === n ? " on" : "")} onClick={() => setBolt(n)}>
              {n}
            </button>
          ))}
        </div>
      </>
    );
  } else if (id === "dig") {
    const used = dig.length;
    const val = (seat: number, idx: number) => v.players[seat].yard[idx] + dig.filter((m) => m.seat === seat && m.idx === idx).reduce((a, m) => a + m.delta, 0);
    body = (
      <>
        <p className="sp-hint">你有 {paws} 个🐾：每个可以把任意玩家院子里一颗骰子 +1 或 −1（1 再减就弃掉）。还剩 {paws - used} 次。</p>
        {v.players.map((q, seat) =>
          q.yard.length ? (
            <div key={seat} className="sp-dig-row">
              <span className="sp-dig-name">{seat === me ? "你" : q.name}</span>
              {q.yard.map((_, idx) => {
                const x = val(seat, idx);
                return (
                  <span key={idx} className="sp-dig-die">
                    <button className="sp-mini" disabled={used >= paws || x <= 0} onClick={() => setDig([...dig, { seat, idx, delta: -1 }])}>
                      −
                    </button>
                    {x > 0 ? <Die v={x} className="sm" /> : <span className="sp-gone">弃</span>}
                    <button className="sp-mini" disabled={used >= paws || x >= 6 || x <= 0} onClick={() => setDig([...dig, { seat, idx, delta: 1 }])}>
                      +
                    </button>
                  </span>
                );
              })}
            </div>
          ) : null,
        )}
        {!v.players.some((q) => q.yard.length) && <p className="sp-hint">大家院子里都没有骰子，直接掷 2 颗。</p>}
        {used > 0 && (
          <button className="sp-link" onClick={() => setDig([])}>
            重来
          </button>
        )}
      </>
    );
  } else if (id === "trot") {
    body = (
      <>
        <p className="sp-hint">可以把狗卡上的 1 颗骰挪到另一个空格（点数跟着格子变）。{from ? "再点一个空格。" : "先点一颗要挪的骰子，也可以不挪。"}</p>
        <div className="sp-mini-dogs">
          {p.dogs.map((d, di) =>
            d.scored ? null : (
              <div key={di} className="sp-mini-dog">
                <b>{dog(d.card).zh}</b>
                <div className="sp-slots">
                  {dog(d.card).slots.map((sv, si) => {
                    const isFrom = from?.dog === di && from.slot === si;
                    const isTo = to?.dog === di && to.slot === si;
                    const full = d.dice[si] !== null;
                    const can = from ? !full : full;
                    return (
                      <span key={si} className={"sp-slot" + (full ? " full" : "") + (can ? " can" : "") + (isFrom || isTo ? " pend" : "")} onClick={can ? () => (from ? setTo({ dog: di, slot: si }) : setFrom({ dog: di, slot: si })) : undefined}>
                        {full && !isFrom ? <Die v={d.dice[si]!} /> : <Die v={sv} ghost={!isTo} />}
                      </span>
                    );
                  })}
                </div>
              </div>
            ),
          )}
        </div>
        {from && (
          <button className="sp-link" onClick={() => (setFrom(null), setTo(null))}>
            不挪了
          </button>
        )}
      </>
    );
    ready = !from || !!to;
  } else if (id === "retrieve") {
    const top = v.top;
    ready = !!top && ret > 0;
    body = top ? (
      <>
        <p className="sp-hint">牌堆顶的狗是「{dog(top).zh}」。拿 1 颗骰设成它身上的任一点数，然后放置或埋下，再掷 2 颗。</p>
        <div className="sp-retrieve">
          <DogCard d={{ card: top, dice: dog(top).slots.map(() => null), scored: false }} size="sm" />
          <div className="sp-nums">
            {[...new Set(dog(top).slots)].map((n) => (
              <button key={n} className={"sp-num" + (ret === n ? " on" : "")} onClick={() => setRet(n)}>
                <Die v={n} />
                {openSlots(p, n).length > 0 && <small>能放</small>}
              </button>
            ))}
          </div>
        </div>
      </>
    ) : (
      <p className="sp-hint">牌堆空了，不能叼回来。</p>
    );
  } else if (id === "dogpile") {
    ready = !has || !!src;
    body = <DogpilePick p={p} src={src} setSrc={setSrc} />;
  }
  const go = () => {
    const extra: Record<string, unknown> = {};
    if (id === "guard") extra.guard = guard;
    if (id === "bolt") extra.bolt = bolt;
    if (id === "dig") extra.dig = dig;
    if (id === "trot") extra.trot = from && to ? { from, to } : null;
    if (id === "retrieve") extra.retrieve = ret;
    if (id === "dogpile") extra.dogpile = src;
    onGo(extra);
  };
  return (
    <Sheet title={`做把戏：${trick(id).zh}`} onClose={onCancel}>
      <div className={`sp-setup c-${trick(id).color}`}>
        <TrickText id={id} />
        {v.tricks[tile].treats > 0 && (
          <p className="sp-hint">
            板上有 <Bone n={v.tricks[tile].treats} />，选它就一起拿走。
          </p>
        )}
        {body}
        <div className="sp-setup-go">
          <button className="sp-btn" onClick={onCancel}>
            换一个
          </button>
          <button className="sp-btn main grow" disabled={!ready} onClick={go} data-testid="sp-trick-go">
            就做这个！
          </button>
        </div>
      </div>
    </Sheet>
  );
}
function DogpilePick({ p, src, setSrc }: { p: PlayerState; src: Source | null; setSrc: (s: Source) => void }) {
  const has = p.yard.length > 0 || p.dogs.some((d) => !d.scored && d.dice.some((x) => x !== null));
  if (!has) return <p className="sp-hint">你没有埋着的骰子，也没有放在狗身上的骰子，只掷 2 颗新骰。</p>;
  return (
    <>
      <p className="sp-hint">选 1 颗你埋着的、或者狗卡上的骰子，和 2 颗新骰一起掷（院子里的骰子拿出来会让院子变轻）。</p>
      <div className="sp-pick-src">
        {p.yard.map((x, i) => (
          <span key={"y" + i} className={"sp-src" + (src && "yard" in src && src.yard === i ? " on" : "")} onClick={() => setSrc({ yard: i })} data-testid={`sp-src-yard-${i}`}>
            <Die v={x} className="sm" />
            <small>院子</small>
          </span>
        ))}
        {p.dogs.map((d, di) =>
          d.scored
            ? null
            : d.dice.map((x, si) =>
                x === null ? null : (
                  <span key={di + ":" + si} className={"sp-src" + (src && "dog" in src && src.dog === di && src.slot === si ? " on" : "")} onClick={() => setSrc({ dog: di, slot: si })}>
                    <Die v={x} className="sm" />
                    <small>{dog(d.card).zh}</small>
                  </span>
                ),
              ),
        )}
      </div>
    </>
  );
}

/* ---------- 放骰子 ---------- */
type PlaceStep = Extract<Step, { kind: "PLACE" }>;
function usePlacement(st: PlaceStep | null, key: string) {
  const [targets, setTargets] = useState<(Target | null)[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    setTargets(st ? st.dice.map(() => null) : []);
    setSel(st && st.dice.length ? 0 : null);
  }, [key]);
  return { targets, setTargets, sel, setSel };
}

function Game({ room }: { room: ReturnType<typeof useSPRoom> }) {
  const s = room.snapshot!;
  const v = s.view!;
  const me = s.players.findIndex((p) => p.id === s.mySeat);
  const names = s.players.map((p) => p.name);
  const myTurn = v.turn === me && v.phase !== "FINISHED";
  const p = v.players[me];
  const st = v.step;
  const place = myTurn && st?.kind === "PLACE" ? st : null;
  const pkey = `${v.rollId}:${st?.kind === "PLACE" ? st.dice.join(",") : ""}`;
  const { targets, setTargets, sel, setSel } = usePlacement(place, pkey);
  const [setup, setSetup] = useState<number | null>(null);
  const [peek, setPeek] = useState<number | null>(null);
  const [rules, setRules] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [trackPick, setTrackPick] = useState<number[] | null>(null);
  const [dpSrc, setDpSrc] = useState<Source | null>(null);
  const [tut, setTut] = useState(() => storage.get("sp:tut") !== "1");
  const [sound, setSound] = useState(() => storage.get("sp:sound") !== "0");
  const [toast, setToast] = useState<{ text: string; kind: string; id: number } | null>(null);
  const [shake, setShake] = useState(0);

  // 声音、播报
  const lastLog = useRef(v.log.length ? JSON.stringify(v.log.at(-1)) : "");
  const lastRoll = useRef(v.rollId);
  useEffect(() => {
    if (v.rollId !== lastRoll.current) {
      lastRoll.current = v.rollId;
      playFxSound("dice", sound);
    }
    const tail = v.log.at(-1);
    const sig = tail ? JSON.stringify(tail) : "";
    if (sig === lastLog.current) return;
    // 找到上次之后新增的条目
    const idx = v.log.findIndex((e) => JSON.stringify(e) === lastLog.current);
    const fresh = idx >= 0 ? v.log.slice(idx + 1) : v.log.slice(-3);
    lastLog.current = sig;
    for (const e of fresh) {
      if (e.type === "BUST") {
        playCue("failure", sound, e.seat === me);
        if (e.seat === me) setShake((x) => x + 1);
      }
      if (e.type === "SCORE") playFxSound(e.seat === me ? "complete" : "success", sound);
      if (e.type === "WIN") playFxSound("great_success", sound);
    }
    const show = [...fresh].reverse().find((e) => ["BUST", "SCORE", "TRICK", "AILA", "RESET", "WIN"].includes(e.type) && (e.seat !== me || e.type === "BUST" || e.type === "SCORE" || e.type === "RESET"));
    if (show) setToast({ text: describe(show, names, me), kind: show.type === "BUST" ? "bad" : show.type === "SCORE" || show.type === "WIN" ? "good" : "", id: Date.now() });
  }, [v.log, v.rollId]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  const wasMine = useRef(myTurn);
  useEffect(() => {
    if (myTurn && !wasMine.current) playCue("turn", sound, true);
    wasMine.current = myTurn;
  }, [myTurn]);
  useEffect(() => setTrackPick(null), [pkey]);

  const act = (a: Parameters<typeof room.act>[0]) => room.act(a);

  // 放置的辅助计算
  const assignedSlots = useMemo(() => {
    const m = new Map<number, Map<number, number>>();
    if (!place) return m;
    targets.forEach((t, i) => {
      if (t && t !== "yard" && t !== "discard") {
        if (!m.has(t.dog)) m.set(t.dog, new Map());
        m.get(t.dog)!.set(t.slot, place.dice[i]);
      }
    });
    return m;
  }, [targets, place]);
  const hlFor = (di: number) => {
    if (!place || sel === null || targets[sel]) return undefined;
    const val = place.dice[sel];
    const set = new Set<number>();
    openSlots(p, val).forEach((t) => {
      if (t.dog === di && !assignedSlots.get(di)?.has(t.slot)) set.add(t.slot);
    });
    return set;
  };
  const pendingYard = place ? place.dice.filter((_, i) => targets[i] === "yard") : [];
  const nextFree = (t: (Target | null)[]) => {
    const j = t.findIndex((x) => x === null);
    return j >= 0 ? j : null;
  };
  const assign = (t: Target) => {
    if (sel === null || !place) return;
    const nt = [...targets];
    nt[sel] = t;
    setTargets(nt);
    setSel(nextFree(nt));
  };
  const onSlot = (di: number, slot: number) => {
    // 点已指派的格子 = 取回那颗骰子
    const back = targets.findIndex((t) => t && t !== "yard" && t !== "discard" && t.dog === di && t.slot === slot);
    if (back >= 0) {
      const nt = [...targets];
      nt[back] = null;
      setTargets(nt);
      setSel(back);
      return;
    }
    assign({ dog: di, slot });
  };
  const allSet = place ? targets.length === place.dice.length && targets.every((t) => t !== null) : false;
  let placeErr = "";
  if (place && allSet) {
    try {
      checkPlace(p, place, targets as Target[]);
    } catch (e) {
      placeErr = e instanceof Error ? e.message : "放法不对";
    }
  }
  const willBust = place ? yardTotal(p) + pendingYard.reduce((a, b) => a + b, 0) > BUST_OVER : false;
  const canDiscard = place ? CAN_DISCARD.includes(place.trick) : false;
  /** 一键摆放：尽量放上狗卡，剩下的按把戏规则埋掉或弃掉 */
  const autoPlace = () => {
    if (!place) return;
    const nt = [...targets];
    const taken = new Set<string>();
    nt.forEach((t) => t && t !== "yard" && t !== "discard" && taken.add(t.dog + ":" + t.slot));
    nt.forEach((t, i) => {
      if (t) return;
      const o = openSlots(p, place.dice[i]).find((x) => !taken.has(x.dog + ":" + x.slot));
      if (o && place.trick !== "hunt" && place.trick !== "search" && !(place.trick === "guard" && place.dice[i] > place.guard!)) {
        nt[i] = o;
        taken.add(o.dog + ":" + o.slot);
      }
    });
    setTargets(nt);
    setSel(nextFree(nt));
  };
  const restTo = (t: "yard" | "discard") => {
    if (!place) return;
    const nt = targets.map((x) => x ?? t);
    setTargets(nt);
    setSel(null);
  };

  const complete = p.dogs.filter((d) => !d.scored && isComplete(d)).length;
  const order = v.players.map((_, i) => (me + i) % v.players.length);
  const cur = v.turn;
  const finished = v.phase === "FINISHED";

  /* 顶部提示 */
  let banner = "";
  if (finished) banner = v.winner === me ? "你赢了！" : v.winner === -1 ? "Aila 赢了" : `${names[v.winner!]} 赢了`;
  else if (!myTurn) banner = `${names[cur]} 的回合` + (st ? `：${trick(st.trick).zh}` : "");
  else if (!st) banner = complete ? "做一个把戏，或者给填满的狗计分" : "选一块把戏板";
  else if (st.kind === "PLACE") banner = `${trick(st.trick).zh}：给每颗骰子选去处`;
  else banner = `${trick(st.trick).zh}：要继续吗？`;

  return (
    <div className={"sp-app" + (myTurn ? " my-turn" : "")} data-testid="sp-game">
      <header className="sp-top">
        <a className="sp-home" href="/" aria-label="返回大厅">
          ‹
        </a>
        <Logo small />
        <div className={"sp-banner" + (myTurn ? " me" : "")} data-testid="sp-banner">
          {banner}
        </div>
        <button className="sp-icon" onClick={() => setLogOpen(true)} aria-label="记录">
          📜
        </button>
        <button className="sp-icon" onClick={() => setRules(true)} aria-label="规则">
          ？
        </button>
        <button
          className="sp-icon"
          onClick={() => {
            setSound(!sound);
            storage.set("sp:sound", sound ? "0" : "1");
          }}
          aria-label="声音"
        >
          {sound ? "🔊" : "🔇"}
        </button>
      </header>

      {/* 其他玩家 */}
      <div className="sp-others">
        {v.aila && (
          <div className={"sp-opp" + (finished && v.winner === -1 ? " win" : "")}>
            <span className="sp-avatar" style={{ background: "#555" }}>
              A
            </span>
            <span className="sp-opp-name">Aila</span>
            <span className="sp-opp-dogs">
              {Array.from({ length: 6 }, (_, i) => (
                <i key={i} className={i < v.aila!.scored.length ? "on" : ""} />
              ))}
            </span>
            <Bone n={v.aila.treats} />
          </div>
        )}
        {order.slice(1).map((seat) => {
          const q = v.players[seat];
          return (
            <button key={seat} className={"sp-opp" + (seat === cur && !finished ? " turn" : "") + (finished && v.winner === seat ? " win" : "")} onClick={() => setPeek(seat)} data-testid={`sp-opp-${seat}`}>
              <span className="sp-avatar" style={{ background: SEAT_COLORS[seat] }}>
                {q.name.replace(/^人机/, "").slice(0, 1)}
              </span>
              <span className="sp-opp-name">
                {q.name}
                {s.players[seat]?.connected === false && !s.players[seat]?.bot ? " · 离线" : ""}
              </span>
              <span className="sp-opp-dogs">
                {Array.from({ length: 6 }, (_, i) => (
                  <i key={i} className={i < scoredCount(q) ? "on" : ""} />
                ))}
              </span>
              <Bone n={q.treats} />
              <span className={"sp-opp-yard" + (yardTotal(q) >= 6 ? " warn" : "")}>院{yardTotal(q)}</span>
              {room.emotes.filter((e) => e.seat === seat).slice(-1).map((e) => (
                <span key={e.at} className="sp-emote">
                  {e.emoji}
                </span>
              ))}
            </button>
          );
        })}
      </div>

      {/* 把戏板 */}
      <div className="sp-tricks" data-testid="sp-tricks">
        {v.tricks.map((t, i) => (
          <TrickTile
            key={i}
            id={t.id}
            up={t.up}
            treats={t.treats}
            active={v.used === i}
            testid={`sp-trick-${t.id}`}
            onClick={myTurn && !st && t.up ? () => setSetup(i) : undefined}
          />
        ))}
        <div className="sp-deck" title="牌堆">
          {v.top ? <DogCard d={{ card: v.top, dice: dog(v.top).slots.map(() => null), scored: false }} size="xs" /> : <span>空</span>}
          <small>牌堆 {v.deckCount}</small>
        </div>
      </div>

      {/* 骰子盘 / 继续 */}
      {myTurn && st?.kind === "PLACE" && place && (
        <div className="sp-tray" data-testid="sp-tray">
          <div className="sp-tray-dice">
            {place.dice.map((x, i) => {
              const t = targets[i];
              const used = t !== null && t !== undefined;
              const picked = trackPick?.includes(i);
              return (
                <Die
                  key={i + ":" + pkey}
                  v={x}
                  className={"sp-roll" + (sel === i ? " sel" : "") + (used ? " used" : "") + (t === "discard" ? " discard" : "") + (picked ? " picked" : "")}
                  style={{ animationDelay: i * 45 + "ms" }}
                  testid={`sp-die-${i}`}
                  onClick={() => {
                    if (trackPick) {
                      setTrackPick(picked ? trackPick.filter((k) => k !== i) : [...trackPick, i]);
                      return;
                    }
                    if (used) {
                      const nt = [...targets];
                      nt[i] = null;
                      setTargets(nt);
                    }
                    setSel(i);
                  }}
                />
              );
            })}
          </div>
          {trackPick ? (
            <div className="sp-tray-acts">
              <span className="sp-hint">点选要重掷的骰子</span>
              <button className="sp-btn" onClick={() => setTrackPick(null)}>
                取消
              </button>
              <button className="sp-btn main" disabled={!trackPick.length || room.pending} onClick={() => act({ type: "REROLL", pick: trackPick })}>
                <Bone /> 重掷 {trackPick.length} 颗
              </button>
            </div>
          ) : (
            <>
              <div className="sp-tray-acts">
                {sel !== null && !targets[sel] && (
                  <>
                    <button className="sp-btn sm dirt" onClick={() => assign("yard")} data-testid="sp-to-yard">
                      埋进院子
                    </button>
                    {canDiscard && (
                      <button className="sp-btn sm ghost" onClick={() => assign("discard")} data-testid="sp-to-discard">
                        弃掉
                      </button>
                    )}
                  </>
                )}
                {targets.some((t) => t === null) && (
                  <>
                    <button className="sp-btn sm" onClick={autoPlace} data-testid="sp-auto">
                      自动放上狗卡
                    </button>
                    <button className="sp-btn sm" onClick={() => restTo(canDiscard ? "discard" : "yard")} data-testid="sp-rest">
                      剩下的{canDiscard ? "弃掉" : "全埋"}
                    </button>
                  </>
                )}
                {targets.some((t) => t !== null) && (
                  <button
                    className="sp-link"
                    onClick={() => {
                      setTargets(place.dice.map(() => null));
                      setSel(0);
                    }}
                  >
                    重来
                  </button>
                )}
              </div>
              <div className="sp-tray-main">
                {!place.fixed && (
                  <button
                    className="sp-btn"
                    disabled={p.treats < 1 || targets.some((t) => t !== null) || room.pending}
                    onClick={() => (place.trick === "track" ? setTrackPick([]) : act({ type: "REROLL" }))}
                    data-testid="sp-reroll"
                  >
                    <Bone /> 重掷{place.trick === "track" ? "…" : ""}
                  </button>
                )}
                <button
                  className={"sp-btn grow " + (willBust ? "danger" : "main")}
                  disabled={!allSet || !!placeErr || room.pending}
                  onClick={() => act({ type: "PLACE", targets: targets as Target[] })}
                  data-testid="sp-confirm"
                >
                  {!allSet ? `还有 ${targets.filter((t) => t === null).length} 颗没安排` : placeErr ? "放法不对" : willBust ? "确认（会爆院！）" : "确认"}
                </button>
              </div>
              {placeErr && <p className="sp-err small">{placeErr}</p>}
              {place.trick === "fetch" && <p className="sp-hint small">捡球：选一个点数，把这个点数的骰子全部放下或埋下，其余弃掉。</p>}
              {place.trick === "hunt" && <p className="sp-hint small">打猎：正好留 2 颗，其余弃掉。</p>}
              {place.trick === "search" && <p className="sp-hint small">寻宝：留下一组总和正好为 8 的骰子（凑不出就全部弃掉）。</p>}
              {place.trick === "guard" && <p className="sp-hint small">看门：比 {place.guard} 大的骰子要弃掉。</p>}
              {place.trick === "scavenge" && <p className="sp-hint small">翻垃圾：小于院子总点数（{yardTotal(p)}）的骰子可以弃掉。</p>}
            </>
          )}
        </div>
      )}
      {myTurn && st?.kind === "CHOICE" && (
        <div className="sp-tray choice" data-testid="sp-choice">
          {st.cont.k === "dogpile" && <DogpilePick p={p} src={dpSrc} setSrc={setDpSrc} />}
          <div className="sp-tray-main">
            <button className="sp-btn" onClick={() => act({ type: "STOP" })} disabled={room.pending} data-testid="sp-stop">
              结束回合
            </button>
            <button
              className="sp-btn main grow"
              disabled={room.pending || (st.cont.k === "dogpile" && !dpSrc && (p.yard.length > 0 || p.dogs.some((d) => !d.scored && d.dice.some((x) => x !== null))))}
              onClick={() => {
                act(st.cont.k === "dogpile" ? { type: "CONTINUE", dogpile: dpSrc } : { type: "CONTINUE" });
                setDpSrc(null);
              }}
              data-testid="sp-continue"
            >
              {st.cont.k === "bolt" ? `继续掷（还剩 ${st.cont.left} 颗）` : st.cont.k === "dogpile" ? "再叠一次" : `再掷 ${st.roll} 颗`}
            </button>
          </div>
          <p className="sp-hint small">院子现在 {yardTotal(p)} 点，超过 7 就爆院。</p>
        </div>
      )}
      {myTurn && !st && complete > 0 && (
        <div className="sp-tray choice">
          <button className="sp-btn main grow score" onClick={() => act({ type: "SCORE" })} disabled={room.pending} data-testid="sp-score">
            🐶 给 {complete} 只填满的狗计分（结束回合）
          </button>
          <p className="sp-hint small">或者点上面的把戏板继续冒险——做把戏途中把所有狗都填满会自动计分。</p>
        </div>
      )}

      {/* 我的区域 */}
      <section className={"sp-mine" + (shake ? " shake" : "")} key={"m" + shake}>
        <div className="sp-mine-head">
          <span className="sp-avatar" style={{ background: SEAT_COLORS[me] }}>
            {p.name.slice(0, 1)}
          </span>
          <b>{p.name}</b>
          <span className="sp-stat">
            <Bone n={p.treats} />
          </span>
          <span className="sp-stat paws">
            <Paw /> {pawsOf(p)}
          </span>
          <span className="sp-stat">
            完成 <b>{scoredCount(p)}</b>/6
          </span>
          <span className="sp-emotes">
            {SP_EMOTES.map((e) => (
              <button key={e} onClick={() => room.emote(e)} aria-label={"表情 " + e}>
                {e}
              </button>
            ))}
          </span>
        </div>
        <div className="sp-mydogs">
          {p.dogs.map((d, di) =>
            d.scored ? null : (
              <DogCard key={d.card} d={d} hl={hlFor(di)} sel={assignedSlots.get(di)} onSlot={(slot) => onSlot(di, slot)} testid={`sp-dog-${di}`} />
            ),
          )}
        </div>
        {scoredCount(p) > 0 && (
          <div className="sp-scored-row">
            <span>已完成</span>
            {p.dogs.map((d) => (d.scored ? <DogCard key={d.card} d={d} size="xs" /> : null))}
          </div>
        )}
        <Yard yard={p.yard} mine pending={pendingYard} hl={!!place && sel !== null && !targets[sel]} onTap={place && sel !== null && !targets[sel] ? () => assign("yard") : undefined} testid="sp-yard" />
      </section>

      {toast && (
        <div key={toast.id} className={"sp-toast " + toast.kind} data-testid="sp-toast">
          {toast.text}
        </div>
      )}
      {room.error && (
        <div className="sp-err-bar" onClick={() => room.setError("")}>
          {room.error}
        </div>
      )}

      {setup !== null && myTurn && !st && (
        <TrickSetup
          v={v}
          me={me}
          tile={setup}
          onCancel={() => setSetup(null)}
          onGo={(extra) => {
            act({ type: "TRICK", tile: setup, ...extra } as any);
            setSetup(null);
          }}
        />
      )}
      {peek !== null && (
        <Sheet title={`${v.players[peek].name} 的狗群`} onClose={() => setPeek(null)}>
          <div className="sp-peek">
            <div className="sp-mydogs">
              {v.players[peek].dogs.map((d) => (d.scored ? null : <DogCard key={d.card} d={d} size="sm" />))}
            </div>
            {scoredCount(v.players[peek]) > 0 && (
              <div className="sp-scored-row">
                <span>已完成</span>
                {v.players[peek].dogs.map((d) => (d.scored ? <DogCard key={d.card} d={d} size="xs" /> : null))}
              </div>
            )}
            <Yard yard={v.players[peek].yard} />
            <p className="sp-hint">
              骨头 {v.players[peek].treats} · 🐾 {pawsOf(v.players[peek])} · 未完成 {incompleteDogs(v.players[peek])} 只
            </p>
          </div>
        </Sheet>
      )}
      {rules && (
        <Sheet title="狗运当骰 · 规则" onClose={() => setRules(false)}>
          {RULES}
        </Sheet>
      )}
      {logOpen && (
        <Sheet title="对局记录" onClose={() => setLogOpen(false)}>
          <ol className="sp-log">
            {[...v.log].reverse().map((e, i) => {
              const t = describe(e, names, me);
              return t ? <li key={i}>{t}</li> : null;
            })}
          </ol>
        </Sheet>
      )}
      {tut && !finished && (
        <Tutorial
          onClose={() => {
            setTut(false);
            storage.set("sp:tut", "1");
          }}
        />
      )}
      {finished && <Finish v={v} me={me} names={names} host={s.hostId === s.mySeat} onAgain={() => act({ type: "REMATCH" })} />}
    </div>
  );
}

function Finish({ v, me, names, host, onAgain }: { v: SPView; me: number; names: string[]; host: boolean; onAgain: () => void }) {
  const [open, setOpen] = useState(true);
  if (!open)
    return (
      <button className="sp-btn main sp-finish-reopen" onClick={() => setOpen(true)}>
        查看结果
      </button>
    );
  const win = v.winner === me;
  const rows = v.players.map((p, i) => ({ name: names[i], seat: i, dogs: p.dogs.filter((d) => d.scored).map((d) => d.card), n: scoredCount(p) }));
  if (v.aila) rows.push({ name: "Aila", seat: -1, dogs: v.aila.scored, n: v.aila.scored.length });
  rows.sort((a, b) => (b.seat === v.winner ? 1 : 0) - (a.seat === v.winner ? 1 : 0) || b.n - a.n);
  return (
    <div className="sp-over" data-testid="sp-finish">
      <div className={"sp-over-card sp-finish" + (win ? " win" : "")}>
        {win && (
          <div className="sp-confetti" aria-hidden="true">
            {Array.from({ length: 24 }, (_, i) => (
              <i key={i} style={{ ["--k" as string]: i }} />
            ))}
          </div>
        )}
        <div className="sp-finish-dice">
          {[6, 6, 6].map((x, i) => (
            <Die key={i} v={x} className="sp-roll" style={{ animationDelay: i * 120 + "ms" }} />
          ))}
        </div>
        <h2>{win ? "狗运亨通！你赢了" : v.winner === -1 ? "Aila 抢先完成了 6 只狗" : `${names[v.winner!]} 完成了 6 只狗`}</h2>
        <div className="sp-finish-rows">
          {rows.map((r) => (
            <div key={r.seat} className={"sp-finish-row" + (r.seat === v.winner ? " top" : "")}>
              <span className="sp-avatar" style={{ background: r.seat < 0 ? "#555" : SEAT_COLORS[r.seat] }}>
                {r.name.replace(/^人机/, "").slice(0, 1)}
              </span>
              <b>{r.name}</b>
              <span className="sp-finish-n">{r.n} / 6</span>
              <span className="sp-finish-dogs">
                {r.dogs.map((c) => (
                  <span key={c} className="sp-finish-dog" title={dog(c).zh} style={{ background: DOG_TINTS[c % DOG_TINTS.length] }}>
                    {hasArt("dog-" + c) ? <img src={artUrl("dog-" + c)} alt="" /> : <DogSketch seed={c} />}
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
        <div className="sp-tut-nav">
          <button className="sp-btn" onClick={() => setOpen(false)}>
            看看牌桌
          </button>
          {host ? (
            <button className="sp-btn main grow" onClick={onAgain} data-testid="sp-again">
              再来一局
            </button>
          ) : (
            <span className="sp-hint">等房主开下一局…</span>
          )}
        </div>
        <a className="sp-link" href="/">
          返回游戏大厅
        </a>
      </div>
    </div>
  );
}

export function Spots() {
  const room = useSPRoom();
  const s = room.snapshot;
  useEffect(() => {
    document.title = "狗运当骰 · 再来一局";
  }, []);
  if (s?.view && s.mySeat) return <Game room={room} />;
  return (
    <div className="sp-app lobby">
      {!room.online && <div className="sp-offline">正在连接服务器…</div>}
      <Lobby room={room} />
    </div>
  );
}
export { BEGINNER };
