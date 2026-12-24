import { nameInitial } from "../nickname.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { KickButton } from "../KickButton.tsx";
import { playCue, playFxSound } from "../game-sound.ts";
import { RollingNumber, staggerStyle, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import "./spots.css";
import { useSPRoom } from "./sp-net.ts";
import { SP_EMOTES } from "../../../../packages/shared/src/sp-protocol.ts";
import { sfx } from "./sp-sound.ts";
import { suggestPlace } from "../../../../packages/spots/src/bot.ts";
import {
  dog, trick, TRICKS, BEGINNER, NEEDS_SETUP, checkPlace, CAN_DISCARD, openSlots, pawsOf, yardTotal, isComplete, scoredCount, incompleteDogs, BUST_OVER,
  type SPView, type Target, type Source, type TrickId, type LogEntry, type PlayerState, type Step,
} from "../../../../packages/spots/src/index.ts";
import ART from "./art.json" with { type: "json" };
import TRICK_BG from "./trick-bg.json" with { type: "json" };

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
    <span className={"sp-die" + (ghost ? " ghost" : "") + (className ? " " + className : "")} style={style} onClick={onClick} data-testid={testid} data-v={v} role={onClick ? "button" : undefined} aria-label={`${v} 点`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id="sp-die-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#f1ece3" />
          </linearGradient>
        </defs>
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
    <img src="/assets/spots/icon-bone.webp" alt="" aria-hidden="true" />
    {n !== undefined && <b>{n}</b>}
  </span>
);
const Paw = () => <img className="sp-paw" src="/assets/spots/icon-paw.webp" alt="" aria-hidden="true" />;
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
  d, size = "md", hl, sel, selSlot, onSlot, testid,
}: {
  d: { card: number; dice: (number | null)[]; scored: boolean };
  size?: "md" | "sm" | "xs";
  /** 高亮可以放的格子 */
  hl?: Set<number>;
  /** 本次放置中已经指派过来的骰子：格子 → 点数 */
  sel?: Map<number, number>;
  /** 当前选中要改去处的那颗骰子所在格 */
  selSlot?: number;
  onSlot?: (slot: number) => void;
  testid?: string;
}) {
  const c = dog(d.card);
  const art = hasArt("dog-" + c.id);
  const done = !d.scored && d.dice.every((x, i) => x !== null || sel?.has(i));
  return (
    <div style={{ ["--n" as string]: c.slots.length }} className={`sp-dog ${size}${d.scored ? " scored" : ""}${done ? " done" : ""}`} data-testid={testid}>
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
      <div className="sp-dog-name">{c.zh}</div>
      {!d.scored && (
        <div className="sp-slots">
          {c.slots.map((v, i) => {
            const filled = d.dice[i];
            const pend = sel?.get(i);
            const can = hl?.has(i);
            return (
              <span
                key={i}
                className={`sp-slot${filled ? " full" : ""}${pend ? " pend" : ""}${can ? " can" : ""}${selSlot === i ? " picked" : ""}`}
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
/** 狗画在中间的插画，裁切位置往左挪 */
const ART_X: Partial<Record<TrickId, string>> = { rollover: "62%", bolt: "78%", sprint: "82%", run: "82%", dogpile: "88%" };
function TrickTile({ id, up, treats, onClick, active, testid }: { id: TrickId; up: boolean; treats: number; onClick?: () => void; active?: boolean; testid?: string }) {
  const t = trick(id);
  return (
    <button
      type="button"
      className={`sp-trick c-${t.color}${up ? "" : " down"}${active ? " active" : ""}${onClick ? " live" : ""}${hasArt("trick-" + id) ? " art" : ""}`}
      style={hasArt("trick-" + id) ? ({ ["--art" as string]: `url(${artUrl("trick-" + id)})`, ["--artx" as string]: ART_X[id] ?? "right 0", background: (TRICK_BG as Record<string, string>)[id] } as React.CSSProperties) : undefined}
      onClick={onClick}
      data-testid={testid}
      disabled={!onClick}
    >
      <span className="sp-trick-name">{t.zh}</span>
      <span className="sp-trick-short">{up ? t.short : "已用"}</span>
      {treats > 0 && (
        <span className="sp-trick-treats">
          <Bone n={treats} />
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
          <b><RollingNumber value={total} /></b>/7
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
    <div className="sp-hero2">
      <img src="/assets/hall/sp-card.webp" alt="" />
      <div className="sp-hero2-title">
        <b>狗运当骰</b>
        <span>SPOTS · 1–4 人 · 约 20 分钟</span>
      </div>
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
        <p className="sp-sub">掷骰子填满狗狗身上的斑点，院子别超过 7 点！</p>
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
          规则说明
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
                {p ? nameInitial(p.name.replace(/^人机/, "")) : i + 1}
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
        规则说明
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
/** 掷完骰子后直接给出推荐摆法，玩家只在想改的时候点骰子 */
function usePlacement(p: PlayerState, st: PlaceStep | null, key: string) {
  const [targets, setTargets] = useState<Target[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    setTargets(st ? suggestPlace(p, st) : []);
    setSel(null);
  }, [key]);
  return { targets, setTargets, sel, setSel };
}
const isSlot = (t: Target | undefined): t is { dog: number; slot: number } => !!t && t !== "yard" && t !== "discard";

function MenuSheet({ onClose, onRules, onLog, sound, setSound, onEmote }: { onClose: () => void; onRules: () => void; onLog: () => void; sound: boolean; setSound: (b: boolean) => void; onEmote: (e: string) => void }) {
  return (
    <Sheet title="菜单" onClose={onClose}>
      <div className="sp-menu">
        <div className="sp-menu-emotes">
          {SP_EMOTES.map((e) => (
            <button key={e} onClick={() => (onEmote(e), onClose())} aria-label={"表情 " + e}>
              {e}
            </button>
          ))}
        </div>
        <button className="sp-menu-row" onClick={onRules}>
          <span>📖</span>规则说明
        </button>
        <button className="sp-menu-row" onClick={onLog}>
          <span>📜</span>对局记录
        </button>
        <button className="sp-menu-row" onClick={() => setSound(!sound)}>
          <span>{sound ? "🔊" : "🔇"}</span>
          {sound ? "音效：开" : "音效：关"}
        </button>
        <a className="sp-menu-row" href="/">
          <span>🏠</span>返回游戏大厅
        </a>
      </div>
    </Sheet>
  );
}

function Game({ room }: { room: ReturnType<typeof useSPRoom> }) {
  const s = room.snapshot!;
  const v = s.view!;
  const me = s.players.findIndex((p) => p.id === s.mySeat);
  const names = s.players.map((p) => p.name);
  const finished = v.phase === "FINISHED";
  const myTurn = v.turn === me && !finished;
  const p = v.players[me];
  const st = v.step;
  const place = myTurn && st?.kind === "PLACE" ? st : null;
  const pkey = `${v.rollId}:${st?.kind === "PLACE" ? st.dice.join(",") : ""}`;
  const { targets, setTargets, sel, setSel } = usePlacement(p, place, pkey);
  const [setup, setSetup] = useState<number | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [peek, setPeek] = useState<number | null>(null);
  const [rules, setRules] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [trackPick, setTrackPick] = useState<number[] | null>(null);
  const [dpSrc, setDpSrc] = useState<Source | null>(null);
  const [tut, setTut] = useState(() => storage.get("sp:tut") !== "1");
  const [sound, setSoundState] = useState(() => storage.get("sp:sound") !== "0");
  const setSound = (b: boolean) => {
    setSoundState(b);
    storage.set("sp:sound", b ? "1" : "0");
  };
  const [toast, setToast] = useState<{ text: string; kind: string; id: number } | null>(null);
  const [shake, setShake] = useState(0);
  const [pop, setPop] = useState(0);
  const [bustShow, setBustShow] = useState(0);
  useEffect(() => {
    if (!bustShow) return;
    const t = setTimeout(() => setBustShow(0), 1600);
    return () => clearTimeout(t);
  }, [bustShow]);
  const dockRef = useRef<HTMLDivElement>(null);
  const [dockH, setDockH] = useState(90);
  useEffect(() => {
    const el = dockRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setDockH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 声音、震动、播报
  const lastLog = useRef(v.log.length ? JSON.stringify(v.log.at(-1)) : "");
  const lastRoll = useRef(v.rollId);
  useEffect(() => {
    if (v.rollId !== lastRoll.current) {
      lastRoll.current = v.rollId;
      const n = v.step?.kind === "PLACE" ? v.step.dice.length : 2;
      sfx(n <= 1 ? "roll1" : "roll", sound);
    }
    const tail = v.log.at(-1);
    const sig = tail ? JSON.stringify(tail) : "";
    if (sig === lastLog.current) return;
    // 从后往前找：同样的放骰会产生一模一样的记录，从前往后找会把旧的爆院再放一遍
    let idx = -1;
    for (let i = v.log.length - 1; i >= 0; i--) if (JSON.stringify(v.log[i]) === lastLog.current) { idx = i; break; }
    const fresh = idx >= 0 ? v.log.slice(idx + 1) : v.log.slice(-3);
    lastLog.current = sig;
    for (const e of fresh) {
      if (e.type === "BUST" && e.seat === me) setBustShow(Date.now());
      if (e.type === "BUST") {
        playCue("failure", sound, e.seat === me);
        if (e.seat === me) {
          setShake((x) => x + 1);
          try {
            navigator.vibrate?.([60, 40, 90]);
          } catch {}
        }
      }
      if (e.type === "DRAW") sfx("card", sound, 0.6);
      if (e.type === "TRICK") sfx("flip", sound, 0.5);
      if (e.type === "PLACE") {
        if ((e.n ?? 0) > 0) sfx("bury", sound, 0.6);
        if ((e.dice?.length ?? 0) > (e.n ?? 0)) setTimeout(() => sfx("place", sound), 120);
      }
      if (e.type === "SCORE") {
        playFxSound(e.seat === me ? "complete" : "success", sound);
        if (e.seat === me) setPop((x) => x + 1);
      }
      if (e.type === "WIN") playFxSound("great_success", sound);
    }
    const show = [...fresh].reverse().find((e) => ["BUST", "SCORE", "TRICK", "AILA", "RESET", "WIN"].includes(e.type) && (e.seat !== me || e.type === "BUST" || e.type === "SCORE" || e.type === "RESET"));
    if (show) setToast({ text: describe(show, names, me), kind: show.type === "BUST" ? "bad" : show.type === "SCORE" || show.type === "WIN" ? "good" : "", id: Date.now() });
  }, [v.log, v.rollId]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);
  const wasMine = useRef(myTurn);
  useEffect(() => {
    if (myTurn && !wasMine.current) {
      playCue("turn", sound, true);
      try {
        navigator.vibrate?.(30);
      } catch {}
    }
    wasMine.current = myTurn;
  }, [myTurn]);
  useEffect(() => {
    setTrackPick(null);
    setPick(null);
  }, [pkey, st?.kind]);

  const act = (a: Parameters<typeof room.act>[0]) => room.act(a);

  // ----- 放置 -----
  const assignedSlots = useMemo(() => {
    const m = new Map<number, Map<number, number>>();
    if (!place) return m;
    targets.forEach((t, i) => {
      if (isSlot(t)) {
        if (!m.has(t.dog)) m.set(t.dog, new Map());
        m.get(t.dog)!.set(t.slot, place.dice[i]);
      }
    });
    return m;
  }, [targets, place]);
  /** 选中一颗骰子时，它能去的格子 */
  const hlFor = (di: number) => {
    if (!place || sel === null) return undefined;
    const set = new Set<number>();
    openSlots(p, place.dice[sel]).forEach((t) => {
      const owner = targets.findIndex((x, i) => i !== sel && isSlot(x) && x.dog === t.dog && x.slot === t.slot);
      if (t.dog === di && owner < 0) set.add(t.slot);
    });
    return set;
  };
  /** 确认时，每颗骰子沿弧线飞向它的格子或院子 */
  const flyDice = (ts: Target[]) => {
    try {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      ts.forEach((t, i) => {
        if (t === "discard") return;
        const from = document.querySelector(`[data-testid="sp-die-${i}"] .sp-die`) as HTMLElement | null;
        const to = (isSlot(t) ? document.querySelector(`[data-testid="sp-dog-${t.dog}-slot-${t.slot}"]`) : document.querySelector('[data-testid="sp-yard"] .sp-yard-dirt')) as HTMLElement | null;
        if (!from || !to) return;
        const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
        const clone = from.cloneNode(true) as HTMLElement;
        Object.assign(clone.style, { position: "fixed", left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px", zIndex: "80", pointerEvents: "none", margin: "0" });
        document.body.appendChild(clone);
        const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + Math.min(b.height, 60) / 2 - (a.top + a.height / 2);
        const sc = isSlot(t) ? Math.min(1, b.width / a.width) : 0.7;
        const anim = clone.animate(
          [
            { transform: "translate(0,0) rotate(0) scale(1)" },
            { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 70}px) rotate(${i % 2 ? 160 : -160}deg) scale(1.15)`, offset: 0.5 },
            { transform: `translate(${dx}px, ${dy}px) rotate(${i % 2 ? 360 : -360}deg) scale(${sc})` },
          ],
          { duration: 420 + i * 40, easing: "cubic-bezier(.3,.7,.4,1)" },
        );
        anim.onfinish = () => clone.remove();
        setTimeout(() => clone.remove(), 1200);
      });
    } catch {}
  };
  const moveSel = (t: Target) => {
    if (sel === null || !place) return;
    const nt = [...targets];
    nt[sel] = t;
    setTargets(nt);
    setSel(null);
  };
  const onSlot = (di: number, slot: number) => {
    const owner = targets.findIndex((t) => isSlot(t) && t.dog === di && t.slot === slot);
    if (sel !== null && owner < 0) return moveSel({ dog: di, slot });
    if (owner >= 0) setSel(owner === sel ? null : owner);
  };
  let placeErr = "";
  if (place && targets.length === place.dice.length) {
    try {
      checkPlace(p, place, targets);
    } catch (e) {
      placeErr = e instanceof Error ? e.message : "放法不对";
    }
  }
  const pendingYard = place ? place.dice.filter((_, i) => targets[i] === "yard") : [];
  const willBust = place ? yardTotal(p) + pendingYard.reduce((a, b) => a + b, 0) > BUST_OVER : false;
  const canDiscard = place ? CAN_DISCARD.includes(place.trick) : false;
  const placedN = targets.filter(isSlot).length;
  const destLabel = (t: Target | undefined) => (isSlot(t) ? dog(p.dogs[t.dog].card).zh : t === "yard" ? "埋" : t === "discard" ? "弃" : "");

  const complete = p.dogs.filter((d) => !d.scored && isComplete(d)).length;
  const order = v.players.map((_, i) => (me + i) % v.players.length);
  const cur = v.turn;
  const liveDogs = p.dogs.map((d, i) => ({ d, i })).filter((x) => !x.d.scored);
  const doneDogs = p.dogs.filter((d) => d.scored);

  const tapTrick = (i: number) => {
    const id = v.tricks[i].id;
    if (NEEDS_SETUP.includes(id)) setSetup(i);
    else setPick(pick === i ? null : i);
  };

  /* 顶部状态 */
  let status = "";
  if (finished) status = v.winner === me ? "你赢了！" : v.winner === -1 ? "Aila 赢了" : `${names[v.winner!]} 赢了`;
  else if (!myTurn) status = `${names[cur]} 的回合` + (st ? ` · ${trick(st.trick).zh}` : "");
  else if (!st) status = "轮到你了";
  else status = trick(st.trick).zh;

  /* 底部操作栏 */
  let dock: React.ReactNode = null;
  if (myTurn && place) {
    dock = trackPick ? (
      <>
        <div className="sp-dock-hint">点选要重掷的骰子（花 1 个骨头）</div>
        <div className="sp-dock-dice">
          {place.dice.map((x, i) => (
            <button key={i} className={"sp-ddie" + (trackPick.includes(i) ? " picked" : "")} onClick={() => setTrackPick(trackPick.includes(i) ? trackPick.filter((k) => k !== i) : [...trackPick, i])} data-testid={`sp-die-${i}`}>
              <Die v={x} />
            </button>
          ))}
        </div>
        <div className="sp-dock-row">
          <button className="sp-btn" onClick={() => setTrackPick(null)}>
            取消
          </button>
          <button className="sp-btn main grow" disabled={!trackPick.length || room.pending} onClick={() => act({ type: "REROLL", pick: trackPick })}>
            重掷 {trackPick.length} 颗
          </button>
        </div>
      </>
    ) : (
      <>
        <div className="sp-dock-hint">
          {sel !== null ? (
            <>点发光的格子，或选「埋」{canDiscard ? "/「弃」" : ""}</>
          ) : placeErr ? (
            <span className="bad">{placeErr}</span>
          ) : (
            <>
              <b>{trick(place.trick).zh}</b> · 已摆好：放 {placedN}{pendingYard.length ? ` · 埋 ${pendingYard.length}` : ""}，点骰子可改
            </>
          )}
        </div>
        <div className="sp-dock-dice" data-testid="sp-tray" style={{ ["--cols" as string]: Math.min(8, Math.max(4, place.dice.length)) }}>
          {place.dice.map((x, i) => (
            <button key={i + ":" + pkey} className={"sp-ddie sp-roll" + (sel === i ? " sel" : "") + (targets[i] === "discard" ? " gone" : "")} style={{ animationDelay: i * 40 + "ms" }} onClick={() => {
                sfx("grab", sound, 0.5);
                setSel(sel === i ? null : i);
              }} data-testid={`sp-die-${i}`}>
              <Die v={x} />
              {isSlot(targets[i]) ? (
                <span className="sp-dest-dog" title={destLabel(targets[i])}>
                  {hasArt("dog-" + p.dogs[(targets[i] as { dog: number }).dog].card) ? <img src={artUrl("dog-" + p.dogs[(targets[i] as { dog: number }).dog].card)} alt="" /> : <DogSketch seed={p.dogs[(targets[i] as { dog: number }).dog].card} />}
                </span>
              ) : (
                <small className={targets[i] === "yard" ? "yard" : "gone"}>{destLabel(targets[i])}</small>
              )}
            </button>
          ))}
        </div>
        {sel !== null ? (
          <div className="sp-dock-row">
            <button className="sp-btn dirt grow" onClick={() => moveSel("yard")} data-testid="sp-to-yard">
              埋进院子
            </button>
            {canDiscard && (
              <button className="sp-btn grow" onClick={() => moveSel("discard")} data-testid="sp-to-discard">
                弃掉
              </button>
            )}
            <button className="sp-btn" onClick={() => setSel(null)}>
              不改
            </button>
          </div>
        ) : (
          <div className="sp-dock-row">
            {!place.fixed && (
              <button className="sp-btn" disabled={p.treats < 1 || room.pending} onClick={() => (place.trick === "track" ? setTrackPick([]) : act({ type: "REROLL" }))} data-testid="sp-reroll">
                <Bone /> 重掷{place.trick === "track" ? "…" : ""}
              </button>
            )}
            <button className={"sp-btn grow " + (willBust ? "danger" : "main")} disabled={!!placeErr || room.pending} onClick={() => {
                flyDice(targets);
                act({ type: "PLACE", targets });
              }} data-testid="sp-confirm">
              {placeErr ? "放法不对" : willBust ? "确认（会爆院！）" : "确认"}
            </button>
          </div>
        )}
      </>
    );
  } else if (myTurn && st?.kind === "CHOICE") {
    const needSrc = st.cont.k === "dogpile" && (p.yard.length > 0 || p.dogs.some((d) => !d.scored && d.dice.some((x) => x !== null)));
    dock = (
      <div data-testid="sp-choice">
        {st.cont.k === "dogpile" && <DogpilePick p={p} src={dpSrc} setSrc={setDpSrc} />}
        <div className="sp-dock-hint">
          <b>{trick(st.trick).zh}</b> · 院子 {yardTotal(p)}/7 点，{yardTotal(p) >= 6 ? "很危险了" : yardTotal(p) >= 4 ? "有点悬" : "还很安全"}
        </div>
        <div className="sp-dock-row">
          <button className="sp-btn" onClick={() => act({ type: "STOP" })} disabled={room.pending} data-testid="sp-stop">
            收手
          </button>
          <button
            className="sp-btn main grow"
            disabled={room.pending || (needSrc && !dpSrc)}
            onClick={() => {
              act(st.cont.k === "dogpile" ? { type: "CONTINUE", dogpile: dpSrc } : { type: "CONTINUE" });
              setDpSrc(null);
            }}
            data-testid="sp-continue"
          >
            {st.cont.k === "bolt" ? `继续掷（还剩 ${st.cont.left} 颗）` : st.cont.k === "dogpile" ? "再叠一次" : `再掷 ${st.roll} 颗`}
          </button>
        </div>
      </div>
    );
  } else if (myTurn && !st) {
    const t = pick !== null ? v.tricks[pick] : null;
    dock = t ? (
      <>
        <div className={`sp-dock-trick c-${trick(t.id).color}`}>
          <b>{trick(t.id).zh}</b>
          <TrickText id={t.id} />
          {t.treats > 0 && (
            <span className="sp-dock-treat">
              板上 <Bone n={t.treats} /> 一起拿走
            </span>
          )}
        </div>
        <div className="sp-dock-row">
          <button className="sp-btn" onClick={() => setPick(null)}>
            换一个
          </button>
          <button
            className="sp-btn main grow"
            disabled={room.pending}
            onClick={() => {
              act({ type: "TRICK", tile: pick! });
              setPick(null);
            }}
            data-testid="sp-trick-go"
          >
            做「{trick(t.id).zh}」
          </button>
        </div>
      </>
    ) : (
      <>
        <div className="sp-dock-hint">{complete ? "继续冒险，或者现在把填满的狗收进来" : "点上面的一块把戏板"}</div>
        {complete > 0 && (
          <div className="sp-dock-row">
            <button className={"sp-btn score grow tap" + (!room.pending ? " feel-can-act" : "")} onClick={() => act({ type: "SCORE" })} disabled={room.pending} data-testid="sp-score">
              {room.pending ? "提交中…" : `完成 ${complete} 只狗（结束回合）`}
            </button>
          </div>
        )}
      </>
    );
  } else if (!finished) {
    dock = (
      <div className="sp-dock-wait">
        <span className="sp-avatar sm" style={{ background: SEAT_COLORS[cur] }}>
          {nameInitial(names[cur].replace(/^人机/, ""))}
        </span>
        {names[cur]} 正在{st ? `做「${trick(st.trick).zh}」` : "选把戏"}
        <i className="sp-dots">
          <b />
          <b />
          <b />
        </i>
      </div>
    );
  }

  const statusRef = useRef<HTMLDivElement>(null);
  const { turnFlash } = useTurnAlert(myTurn && !finished, { bannerRef: statusRef });
  return (
    <div className={"sp-app game" + (myTurn ? " my-turn" : "")} data-testid="sp-game">
      <header className="sp-top">
        <div ref={statusRef} className={"sp-status" + (myTurn ? " me" : "") + (turnFlash ? " feel-turn-flash" : "")} data-testid="sp-banner">
          {status}
        </div>
        <button className="sp-icon" onClick={() => setMenu(true)} aria-label="菜单">
          ⋯
        </button>
      </header>

      <div className="sp-others">
        {v.aila && (
          <div className={"sp-opp" + (finished && v.winner === -1 ? " win" : "")}>
            <img className="sp-avatar sp-aila" src="/assets/spots/aila.webp" alt="Aila" />
            <div className="sp-opp-main">
              <span className="sp-opp-name">Aila</span>
              <span className="sp-pips6">
                {Array.from({ length: 6 }, (_, i) => (
                  <i key={i} className={i < v.aila!.scored.length ? "on" : ""} />
                ))}
              </span>
            </div>
            <Bone n={v.aila.treats} />
          </div>
        )}
        {order.slice(1).map((seat) => {
          const q = v.players[seat];
          const y = yardTotal(q);
          return (
            <button key={seat} className={"sp-opp" + (seat === cur && !finished ? " turn" : "") + (finished && v.winner === seat ? " win" : "")} onClick={() => setPeek(seat)} data-testid={`sp-opp-${seat}`}>
              <span className="sp-avatar" style={{ background: SEAT_COLORS[seat] }}>
                {nameInitial(q.name.replace(/^人机/, ""))}
              </span>
              <div className="sp-opp-main">
                <span className="sp-opp-name">
                  {q.name}
                  {s.players[seat]?.connected === false && !s.players[seat]?.bot ? " · 离线" : ""}
                </span>
                <span className="sp-pips6">
                  {Array.from({ length: 6 }, (_, i) => (
                    <i key={i} className={i < scoredCount(q) ? "on" : ""} />
                  ))}
                </span>
              </div>
              <div className="sp-opp-side">
                <Bone n={q.treats} />
                <span className={"sp-opp-yard" + (y >= 6 ? " warn" : "")}>院 {y}</span>
              </div>
              {room.emotes
                .filter((e) => e.seat === seat)
                .slice(-1)
                .map((e) => (
                  <span key={e.at} className="sp-emote">
                    {e.emoji}
                  </span>
                ))}
            </button>
          );
        })}
      </div>

      <div className="sp-board">
        <div className="sp-tricks" data-testid="sp-tricks">
          {v.tricks.map((t, i) => (
            <TrickTile key={i} id={t.id} up={t.up} treats={t.treats} active={v.used === i || pick === i} testid={`sp-trick-${t.id}`} onClick={myTurn && !st && t.up ? () => tapTrick(i) : undefined} />
          ))}
        </div>

        <section className={"sp-mine" + (shake ? " shake" : "")} key={"m" + shake}>
          <div className="sp-mine-head">
            <span className="sp-avatar sm" style={{ background: SEAT_COLORS[me] }}>
              {nameInitial(p.name)}
            </span>
            <b className="sp-mine-name">{p.name}</b>
            <span className="sp-stat">
              <Bone n={p.treats} />
            </span>
            <span className="sp-stat">
              <Paw /> {pawsOf(p)}
            </span>
            <span className={"sp-stat done" + (pop ? " pop" : "")} key={"pop" + pop}>
              <span className="sp-pips6">
                {Array.from({ length: 6 }, (_, i) => (
                  <i key={i} className={i < scoredCount(p) ? "on" : ""} />
                ))}
              </span>
            </span>
          </div>
          <div className={"sp-mydogs n" + liveDogs.length}>
            {liveDogs.map(({ d, i }) => (
              <DogCard key={d.card} d={d} hl={hlFor(i)} sel={assignedSlots.get(i)} selSlot={sel !== null && isSlot(targets[sel]) && targets[sel].dog === i ? targets[sel].slot : undefined} onSlot={(slot) => onSlot(i, slot)} testid={`sp-dog-${i}`} />
            ))}
          </div>
          <Yard yard={p.yard} mine pending={pendingYard} hl={!!place && sel !== null && targets[sel] !== "yard"} onTap={place && sel !== null ? () => moveSel("yard") : undefined} testid="sp-yard" />
          {doneDogs.length > 0 && (
            <div className="sp-scored-row">
              <span>已完成</span>
              {doneDogs.map((d) => (
                <DogCard key={d.card} d={d} size="xs" />
              ))}
            </div>
          )}
        </section>
      </div>

      <div className={"sp-dock" + (myTurn ? " mine" : "")} ref={dockRef}>
        {dock}
      </div>

      {bustShow > 0 && (
        <div className="sp-bust" key={bustShow} onClick={() => setBustShow(0)}>
          <img src="/assets/spots/bust.webp" alt="" />
          <b>爆院了！</b>
        </div>
      )}
      {toast && v.phase !== "FINISHED" && (
        <div key={toast.id} className={"sp-toast " + toast.kind} style={{ top: "auto", bottom: dockH + 12 }} data-testid="sp-toast">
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
            <div className="sp-mydogs n3">
              {v.players[peek].dogs.map((d) => (d.scored ? null : <DogCard key={d.card} d={d} />))}
            </div>
            <Yard yard={v.players[peek].yard} />
            {scoredCount(v.players[peek]) > 0 && (
              <div className="sp-scored-row">
                <span>已完成</span>
                {v.players[peek].dogs.map((d) => (d.scored ? <DogCard key={d.card} d={d} size="xs" /> : null))}
              </div>
            )}
            <p className="sp-hint">
              骨头 {v.players[peek].treats} · 🐾 {pawsOf(v.players[peek])} · 还差 {incompleteDogs(v.players[peek])} 只没填满
            </p>
          </div>
        </Sheet>
      )}
      {menu && (
        <MenuSheet
          onClose={() => setMenu(false)}
          onRules={() => (setMenu(false), setRules(true))}
          onLog={() => (setMenu(false), setLogOpen(true))}
          sound={sound}
          setSound={setSound}
          onEmote={(e) => room.emote(e)}
        />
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
      <div className={"sp-over-card sp-finish" + (win ? " win feel-win-celebrate" : "")}>
        {win && (
          <div className="sp-confetti" aria-hidden="true">
            {Array.from({ length: 24 }, (_, i) => (
              <i key={i} style={{ ["--k" as string]: i }} />
            ))}
          </div>
        )}
        <img className="sp-finish-art" src="/assets/spots/win.webp" alt="" />
        <h2>{win ? "狗运亨通！你赢了" : v.winner === -1 ? "Aila 抢先完成了 6 只狗" : `${names[v.winner!]} 完成了 6 只狗`}</h2>
        <div className="sp-finish-rows feel-stagger">
          {rows.map((r, idx) => (
            <div key={r.seat} style={staggerStyle(idx)} className={"sp-finish-row" + (r.seat === v.winner ? " top" : "")}>
              <span className="sp-avatar" style={{ background: r.seat < 0 ? "#555" : SEAT_COLORS[r.seat] }}>
                {nameInitial(r.name.replace(/^人机/, ""))}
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

export function Spots(credentials: { code?: string; token?: string } = {}) {
  const room = useSPRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  useEffect(() => {
    document.title = "狗运当骰 · 再来一局";
  }, []);
  return tokenRoomView(room, "sp", !!credentials.code, "sp-ghost", s?.view && s.mySeat ? <Game room={room} /> : (
    <div className="sp-app lobby">
      {!room.online && <div className="sp-offline">正在连接服务器…</div>}
      <Lobby room={room} />
    </div>
  ));
}
export { BEGINNER };
