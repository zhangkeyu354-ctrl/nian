import { hasRoomInvitation } from "../room-entry-intent.ts";
import { nameInitial } from "../nickname.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { KickButton } from "../KickButton.tsx";
import { playCue, playFxSound } from "../game-sound.ts";
import { useHapticSetting, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import "./tucano.css";
import { Card, BACK } from "./cards.tsx";
import { useTCRoom } from "./tc-net.ts";
import { fitColumns, fitSide, pendingWidth, useWide, WIDE_PAD, WIDE_STACK_GAP, WIDE_STEP } from "./wide.ts";
import { TC_EMOTES } from "../../../../packages/shared/src/tc-protocol.ts";
import {
  FRUITS,
  KIND_OF,
  KIND_NAMES,
  JOKER,
  FLIP,
  GIFT,
  STEAL,
  toucanHasEffect,
  type TCView,
  type LogEntry,
  type FinalScore,
} from "../../../../packages/tucano/src/index.ts";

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
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
export const SEAT_COLORS = ["#f2a33a", "#e2506d", "#4f7bd8", "#8c5bc4"];
const COL_NAMES = ["左列", "中列", "右列"];
const TOUCAN_TEXT: Record<number, { name: string; short: string; text: string }> = {
  [FLIP]: { name: "翻面", short: "把你面前所有公开水果翻成一叠暗牌", text: "把你面前所有公开的水果翻成一叠暗牌。翻面后谁都不能看（包括你自己），也不能被送走或抢走，终局照常计分。" },
  [GIFT]: { name: "赠送", short: "把你的一张公开水果送给别人", text: "从你面前公开的水果里选一张，送给一位其他玩家，对方不能拒绝。" },
  [STEAL]: { name: "抢夺", short: "拿走别人的一张公开水果", text: "从其他玩家面前公开的水果里拿走一张，对方不能拒绝。翻面的牌不能拿。" },
};

function scoreText(k: number) {
  const f = FRUITS[k];
  if (f.kind === "major") return `数量独占最多：每张 ${f.high! > 0 ? "+" : ""}${f.high}；否则每张 ${f.low! > 0 ? "+" : ""}${f.low}（并列最多也按后者）`;
  return f.points!.slice(1).map((p, i) => `${i + 1}张 ${p > 0 ? "+" : ""}${p}`).join(" · ");
}

const RULES = (
  <div className="tc-rules">
    <h3>目标</h3>
    <p>收集水果，游戏结束时分数最高的人获胜。每种水果计分方式不同，<b>印在卡牌顶部</b>：有的越多越好，有的多了反而扣分。</p>
    <h3>轮到你时</h3>
    <p>从桌上三列里选<b>一整列</b>拿走（不是只拿最上面一张），水果按种类摆在你面前，所有人都能看到。拿到巨嘴鸟要立刻使用，然后弃掉。回合结束从牌堆往每一列各补一张（从左到右）。</p>
    <h3>三种巨嘴鸟</h3>
    <ul>
      <li><b>赠送</b>：把你的一张公开水果送给一位其他玩家，对方不能拒绝。</li>
      <li><b>抢夺</b>：拿走其他玩家的一张公开水果，对方不能拒绝。</li>
      <li><b>翻面</b>：把你面前所有公开水果翻成一叠暗牌。之后谁都不能看（包括你），也不能被送走或抢走，但终局照常计分。之后拿到的水果仍然公开摆着。</li>
    </ul>
    <p>一次拿到好几张巨嘴鸟，顺序由你决定。没法执行的效果直接弃掉。巨嘴鸟只藏在牌堆的后半部分。</p>
    <h3>彩虹万能牌</h3>
    <p>游戏结束时，由持有人把它并入一种还没集满的水果，算作那种水果。</p>
    <h3>结束与计分</h3>
    <p>牌堆用完后不再补牌，继续轮流拿；只剩一列时游戏结束，这一列弃掉（每人回合数相同）。翻开所有暗牌，按每种水果卡面上的表计分。</p>
    <p className="tc-rules-small">「多数」水果（牛油果、香蕉、石榴）：数量独占最多的人每张拿高分，其他人每张拿低分；最多并列时大家都拿低分。</p>
    <h3>各种水果</h3>
    <div className="tc-rules-fruits">
      {FRUITS.map((f, k) => (
        <div key={k} className="tc-rules-fruit">
          <Card kind={k} className="xs" />
          <div>
            <b>{f.name}</b> <small>共 {f.count} 张</small>
            <p>{scoreText(k)}</p>
          </div>
        </div>
      ))}
    </div>
    <p className="tc-rules-small">规则依据 Helvetiq 官方规则书；线上起始玩家随机。</p>
  </div>
);

function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="tc-sheet-bg" onClick={onClose}>
      <div className={"tc-sheet" + (wide ? " wide" : "")} onClick={(e) => e.stopPropagation()}>
        <div className="tc-sheet-head">
          <b>{title}</b>
          <button type="button" className="tc-x" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </div>
        <div className="tc-sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className={"tc-logo" + (small ? " small" : "")}>
      <span className="tc-logo-word">TUCANO</span>
      <span className="tc-logo-cn">巨嘴鸟</span>
    </div>
  );
}

const TUTORIAL = [
  { t: "拿走一整列", d: "桌上有三列牌。轮到你时选一列，整列都拿走，摆在自己面前。拿完后每列从牌堆各补一张。", cards: [0, 9, 7] },
  { t: "看懂卡牌顶部", d: "每种水果顶部印着计分表：格子里的数字是「集到这么多张时这一组值几分」。椰子越多越亏，青柠一张就扣分，木瓜集满 4 张值 20 分。", cards: [4, 6, 9] },
  { t: "「多数」水果", d: "牛油果、香蕉、石榴的顶部是一条斜坡：谁的数量独占最多，每张拿高分；其他人每张拿低分。", cards: [1, 2, 11] },
  { t: "三种巨嘴鸟", d: "赠送：把一张水果塞给别人。抢夺：拿走别人一张水果。翻面：把自己的水果翻成暗牌保护起来（之后自己也不能看）。拿到就要马上用。", cards: [GIFT, STEAL, FLIP] },
  { t: "彩虹万能牌与结束", d: "万能牌在游戏结束时由你决定算作哪种水果。只剩一列时游戏结束，翻开所有暗牌计分，分高者胜。", cards: [JOKER] },
];

function Tutorial({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const last = i === TUTORIAL.length - 1;
  return (
    <div className="tc-over" data-testid="tc-tutorial">
      <div className="tc-over-card tc-tut">
        <div className="tc-tut-step">
          {TUTORIAL.map((_, k) => (
            <i key={k} className={k === i ? "on" : ""} />
          ))}
        </div>
        <div className="tc-tut-cards">
          {TUTORIAL[i].cards.map((k, n) => (
            <Card key={k + "-" + i} kind={k} className="md tc-pop" style={{ animationDelay: n * 90 + "ms" }} />
          ))}
        </div>
        <h2>{TUTORIAL[i].t}</h2>
        <p>{TUTORIAL[i].d}</p>
        <div className="tc-tut-nav">
          {i > 0 && (
            <button className="tc-btn" onClick={() => setI(i - 1)}>
              上一步
            </button>
          )}
          <button className="tc-btn main grow" onClick={() => (last ? onClose() : setI(i + 1))} data-testid="tc-tut-next">
            {last ? "开始玩！" : "下一步"}
          </button>
        </div>
        {!last && (
          <button className="tc-link" onClick={onClose}>
            跳过
          </button>
        )}
      </div>
    </div>
  );
}

function Lobby({ room }: { room: ReturnType<typeof useTCRoom> }) {
  const [name, setName] = useState(storage.get("tc:name") ?? "");
  const [code, setCode] = useState(new URLSearchParams(location.search).get("room") ?? "");
  const [rules, setRules] = useState(false);
  const [copied, setCopied] = useState(false);
  const s = room.snapshot;
  const save = (n: string) => {
    setName(n);
    storage.set("tc:name", n);
  };
  const rulesSheet = rules && (
    <Sheet title="巨嘴鸟 · 规则" onClose={() => setRules(false)}>
      {RULES}
    </Sheet>
  );
  if (!s || !s.mySeat) {
    return (
      <div className="tc-lobby">
        <LobbyHero />
        <p className="tc-sub">2–4 人 · 约 15 分钟 · 收集水果，小心烂果子</p>
        <label className="tc-field">
          昵称
          <input value={name} maxLength={12} onChange={(e) => save(e.target.value)} placeholder="你的名字" data-testid="tc-name" />
        </label>
        {s ? (
          <button className="tc-btn main" disabled={room.pending} onClick={() => room.claim(name)} data-testid="tc-claim">
            加入房间 {s.code}
          </button>
        ) : (
          <>
            {!hasRoomInvitation() && <button className="tc-btn main" disabled={room.pending} onClick={() => room.create(name)} data-testid="tc-create">
              创建房间
            </button>}
            <div className="tc-join">
              <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" data-testid="tc-code" />
              <button className="tc-btn" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)} data-testid="tc-join">
                加入
              </button>
            </div>
          </>
        )}
        <button className="tc-link" onClick={() => setRules(true)}>
          📖 规则说明
        </button>
        <a className="tc-link" href="/">
          ← 返回游戏大厅
        </a>
        {room.error && <p className="tc-err">{room.error}</p>}
        {rulesSheet}
      </div>
    );
  }
  const host = s.hostId === s.mySeat;
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const link = location.origin + "/?game=tc&room=" + s.code;
  return (
    <div className="tc-lobby">
      <LobbyHero />
      <div className="tc-code">
        房间号 <b data-testid="tc-room-code">{s.code}</b>
        <button
          className="tc-btn sm"
          onClick={() => {
            navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {});
            setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? "已复制 ✓" : "复制邀请链接"}
        </button>
      </div>
      <div className="tc-seats">
        {Array.from({ length: s.count }, (_, i) => {
          const p = s.players[i];
          return (
            <div key={i} className={`tc-seat${p ? "" : " empty"}${p?.ready ? " ready" : ""}`}>
              <span className="tc-avatar" style={{ background: p ? SEAT_COLORS[i] : undefined }}>
                {p ? nameInitial(p.name.replace(/^人机/, "")) : i + 1}
              </span>
              <span className="tc-seat-name">{p ? p.name : "等待加入…"}</span>
              {p &&
                (p.bot ? (
                  <span className="tc-seat-state">
                    🤖 人机
                    {host && (
                      <button className="tc-btn sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>
                        移除
                      </button>
                    )}
                  </span>
                ) : (
                  <span className="tc-seat-state">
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
      {host && !full && (
        <button className="tc-btn" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })} data-testid="tc-add-bot">
          🤖 添加人机（人不够时补位）
        </button>
      )}
      {host ? (
        <div className="tc-row">
          <span>人数</span>
          {[2, 3, 4].map((n) => (
            <button key={n} className={`tc-chip${s.count === n ? " on" : ""}`} disabled={n < s.players.length || room.pending} onClick={() => room.act({ type: "SET_SETTINGS", count: n })} data-testid={`tc-count-${n}`}>
              {n} 人
            </button>
          ))}
        </div>
      ) : (
        <p className="tc-sub">{s.count} 人局</p>
      )}
      <p className="tc-sub small">70 张牌 · 共 24 次拿牌，每人 {24 / s.count} 次</p>
      <button className={`tc-btn ${me.ready ? "" : "main"}`} disabled={room.pending} onClick={() => room.act({ type: "READY" })} data-testid="tc-ready">
        {me.ready ? "取消准备" : "准备"}
      </button>
      {host && (
        <button className="tc-btn main" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })} data-testid="tc-start">
          {allReady ? "开始游戏" : full ? "等待所有人准备" : "等待玩家加入"}
        </button>
      )}
      <button className="tc-link" onClick={() => setRules(true)}>
        📖 规则说明
      </button>
      <button className="tc-link" onClick={() => room.act({ type: "LEAVE" })}>
        离开房间
      </button>
      {room.error && <p className="tc-err">{room.error}</p>}
      {rulesSheet}
    </div>
  );
}

function LobbyHero() {
  return (
    <div className="tc-hero">
      <div className="tc-hero-fan">
        {[9, 12, 15, 0, 3].map((k, i) => (
          <Card key={k} kind={k} className="md" style={{ ["--i" as string]: i - 2 }} />
        ))}
      </div>
      <Logo />
    </div>
  );
}

/** 按种类分组：返回 [种类, 牌号[]] */
function groupUp(cards: number[]) {
  const m = new Map<number, number[]>();
  for (const c of cards) m.set(KIND_OF[c], [...(m.get(KIND_OF[c]) ?? []), c]);
  return [...m.entries()].sort((a, b) => a[0] - b[0]);
}

const groupCount = (cards: number[]) => new Set(cards.map((c) => KIND_OF[c])).size;

type Pick = { kind: "group"; seat: number; fruit: number } | { kind: "player"; seat: number };

/** 某位玩家面前的收藏：每种水果一张卡，右上角张数；暗牌堆单独一叠 */
function Collection({
  seat,
  up,
  downCount,
  size,
  selectable,
  selected,
  onPick,
}: {
  seat: number;
  up: number[];
  downCount: number;
  size: "sm" | "xs";
  selectable?: boolean;
  selected?: number | null;
  onPick?: (fruit: number) => void;
}) {
  const groups = groupUp(up);
  if (!groups.length && !downCount) return <div className="tc-empty">还没有水果</div>;
  return (
    <div className={"tc-coll " + size}>
      {groups.map(([k, ids]) => (
        <span key={k} className={"tc-group" + (selected === k ? " sel" : "") + (selectable ? " can" : "")} data-tc-zone={`${seat}-${k}`} data-testid={`tc-group-${seat}-${k}`}>
          <Card kind={k} className={size} onClick={selectable ? () => onPick?.(k) : undefined} />
          {ids.length > 1 && (
            <span className="tc-n" key={ids.length}>
              ×{ids.length}
            </span>
          )}
        </span>
      ))}
      {downCount > 0 && (
        <span className="tc-group down" data-tc-zone={`${seat}-down`} title="翻面保护的暗牌">
          <Card kind={BACK} className={size} />
          <span className="tc-n">{downCount}</span>
          <span className="tc-lock">🔒</span>
        </span>
      )}
    </div>
  );
}

function describe(e: LogEntry, names: string[], me: number) {
  const n = e.seat === me ? "你" : names[e.seat];
  const t = e.target === undefined ? "" : e.target === me ? "你" : names[e.target];
  const fruit = e.card !== undefined ? KIND_NAMES[KIND_OF[e.card]] : "";
  switch (e.type) {
    case "TAKE": {
      const cards = e.cards ?? [];
      const toucans = cards.filter((c) => KIND_OF[c] >= FLIP).length;
      return `${n}拿走了${COL_NAMES[e.column!]}的 ${cards.length} 张${toucans ? `（含 ${toucans} 只巨嘴鸟）` : ""}`;
    }
    case "GIFT":
      return `${n}把一张${fruit}送给了${t}`;
    case "STEAL":
      return `${n}抢走了${t}的一张${fruit}`;
    case "FLIP":
      return `${n}把 ${e.count} 张水果翻面保护起来`;
    case "FIZZLE":
      return `${n}的${TOUCAN_TEXT[KIND_OF[e.toucan!]].name}巨嘴鸟没有可执行的效果，弃掉`;
    case "JOKER":
      return `${n}把彩虹万能牌算作${KIND_NAMES[e.fruit!]}`;
    case "END":
      return "只剩最后一列，游戏结束！";
    default:
      return "";
  }
}

/** 动作播报：别人的动作在屏幕中间短暂展示 */
function ActionShow({ e, names, me }: { e: LogEntry; names: string[]; me: number }) {
  const hurt = e.type === "STEAL" && e.target === me;
  const gift = e.type === "GIFT" && e.target === me;
  const cards = e.type === "TAKE" ? e.cards ?? [] : e.card !== undefined ? [e.card] : e.toucan !== undefined ? [e.toucan] : [];
  const icon = e.type === "GIFT" ? "🎁" : e.type === "STEAL" ? "🎭" : e.type === "FLIP" ? "↺" : "";
  return (
    <div className={"tc-show" + (hurt ? " hurt" : "") + (gift ? " gift" : "")} data-testid="tc-show" aria-live="polite">
      {icon && <div className="tc-show-icon">{icon}</div>}
      <div className="tc-show-title">{describe(e, names, me)}</div>
      {cards.length > 0 && (
        <div className="tc-show-cards">
          {cards.slice(0, 8).map((c, i) => (
            <Card key={c} kind={KIND_OF[c]} className="sm tc-pop" style={{ animationDelay: i * 60 + "ms" }} />
          ))}
        </div>
      )}
      {hurt && <div className="tc-show-sub">你的{KIND_NAMES[KIND_OF[e.card!]]}被抢走了！</div>}
      {gift && <div className="tc-show-sub">别人把一张{KIND_NAMES[KIND_OF[e.card!]]}塞给了你</div>}
    </div>
  );
}

/** 飞牌动画：从 from 矩形飞到 to 矩形（纯装饰，不影响状态） */
function fly(kind: number, from: DOMRect, to: DOMRect, delay: number, opts: { flipTo?: boolean } = {}) {
  if (reduced()) return;
  const w = Math.min(Math.max(from.width, 30), 90);
  const el = document.createElement("span");
  el.className = "tc-card tc-fly";
  el.style.width = w + "px";
  el.style.left = from.left + from.width / 2 - w / 2 + "px";
  el.style.top = from.top + from.height / 2 - (w * 271) / 144 / 2 + "px";
  const art = document.createElement("span");
  art.className = "tc-art";
  art.style.backgroundPosition = `${(kind % 6) * 20}% ${Math.floor(kind / 6) * 50}%`;
  el.appendChild(art);
  document.body.appendChild(el);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const sc = Math.max(0.35, Math.min(1.4, to.width / w));
  const a = el.animate(
    [
      { transform: "translate(0,0) rotate(0deg) scale(1)", opacity: 0.95 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 30}px) rotate(${opts.flipTo ? 90 : -6}deg) scale(${(1 + sc) / 2 + 0.08})`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) rotate(0deg) scale(${sc})`, opacity: 0.2 },
    ],
    { duration: 560, delay, easing: "cubic-bezier(.3,.7,.3,1)", fill: "both" },
  );
  a.onfinish = () => el.remove();
  setTimeout(() => el.remove(), delay + 1200);
}

/** 记录桌面上每张牌/每个收藏区的位置，状态更新后据此播放飞牌动画 */
function useFlights(v: TCView, sound: boolean) {
  const prevRects = useRef(new Map<string, DOMRect>());
  const prevLog = useRef<string[] | null>(null);
  useLayoutEffect(() => {
    const now = new Map<string, DOMRect>();
    document.querySelectorAll<HTMLElement>("[data-tc-card]").forEach((el) => now.set("c" + el.dataset.tcCard, el.getBoundingClientRect()));
    document.querySelectorAll<HTMLElement>("[data-tc-zone]").forEach((el) => now.set("z" + el.dataset.tcZone, el.getBoundingClientRect()));
    const deck = document.querySelector<HTMLElement>("[data-tc-deck]")?.getBoundingClientRect();
    const pend = document.querySelector<HTMLElement>("[data-tc-pending]")?.getBoundingClientRect();
    const cur = v.log.map((x) => JSON.stringify(x));
    const prev = prevLog.current;
    prevLog.current = cur;
    const old = prevRects.current;
    prevRects.current = now;
    if (!prev) return;
    let overlap = Math.min(prev.length, cur.length);
    while (overlap > 0 && prev.slice(-overlap).some((x, i) => x !== cur[i])) overlap--;
    const added = v.log.slice(overlap);
    if (added.length > 8) return;
    const zone = (m: Map<string, DOMRect>, seat: number, k: number) => m.get(`z${seat}-${k}`) ?? m.get(`zp${seat}`);
    let delay = 0;
    for (const e of added) {
      if (e.type === "TAKE") {
        (e.cards ?? []).forEach((c) => {
          const from = old.get("c" + c);
          const k = KIND_OF[c];
          const to = k >= FLIP ? pend ?? zone(now, e.seat, k) : zone(now, e.seat, k);
          if (from && to) fly(k, from, to, delay);
          delay += 70;
        });
        playFxSound("reveal", sound);
        delay += 200;
      } else if (e.type === "REFILL") {
        (e.cards ?? []).forEach((c) => {
          const to = now.get("c" + c);
          if (deck && to) fly(BACK, deck, to, delay, { flipTo: true });
          delay += 110;
        });
      } else if ((e.type === "GIFT" || e.type === "STEAL") && e.card !== undefined && e.target !== undefined) {
        const k = KIND_OF[e.card];
        const [src, dst] = e.type === "GIFT" ? [e.seat, e.target] : [e.target, e.seat];
        const from = zone(old, src, k),
          to = zone(now, dst, k);
        if (from && to) fly(k, from, to, delay);
        playFxSound(e.type === "GIFT" ? "item" : "lift", sound);
        delay += 300;
      } else if (e.type === "FLIP") {
        const to = now.get(`z${e.seat}-down`) ?? now.get(`zp${e.seat}`);
        for (const [key, r] of old)
          if (key.startsWith(`z${e.seat}-`) && !key.endsWith("down") && to) {
            fly(Number(key.split("-")[1]), r, to, delay, { flipTo: true });
            delay += 50;
          }
        playFxSound("reveal", sound);
      }
    }
  });
}

/** 三列公开牌：每张都露出顶部计分表，列再长也能看清每张是什么 */
function Columns({
  v,
  canTake,
  chosen,
  onChoose,
  boxH,
  boxW,
}: {
  v: TCView;
  canTake: boolean;
  chosen: number | null;
  onChoose: (c: number) => void;
  boxH: number;
  /** 电脑大屏的中间区域宽度；手机和窄窗口不传 */
  boxW?: number;
}) {
  if (boxW !== undefined) return <WideColumns v={v} canTake={canTake} chosen={chosen} onChoose={onChoose} boxH={boxH} boxW={boxW} />;
  const longest = Math.max(1, ...v.columns.map((c) => c.length));
  // 卡宽同时受屏幕宽度和中间区域高度限制：最长一列也要完整放下
  const byW = Math.floor((Math.min(window.innerWidth, 560) - 64) / 3);
  const byH = Math.floor((boxH - 26) / ((271 / 144) * (1 + 0.22 * (longest - 1))));
  const cw = Math.max(40, Math.min(104, byW, byH));
  const ch = Math.round((cw * 271) / 144);
  // 每张往下错开多少：最多露出 43%（完整计分表），放不下时压缩，但至少露出 22%
  const step = longest > 1 ? Math.max(ch * 0.22, Math.min(ch * 0.43, (boxH - ch - 26) / (longest - 1))) : 0;
  // 一列太长、错开得不够露出两排计分数字：也折成几叠（牌会小一点，但数字都看得见）
  const width = Math.min(window.innerWidth - 16, 604);
  if (longest > 1 && step < ch * 0.42 && fitColumns(v.columns.map((c) => c.length), width, boxH).fits) return <WideColumns v={v} canTake={canTake} chosen={chosen} onChoose={onChoose} boxH={boxH} boxW={width} />;
  return (
    <div className="tc-columns" style={{ ["--cw" as string]: cw + "px" }}>
      {v.columns.map((col, i) => {
        const hot = canTake && col.length > 0;
        return (
          <button
            key={i}
            type="button"
            className={"tc-col" + (hot ? " hot" : "") + (chosen === i ? " chosen" : "") + (col.length ? "" : " empty")}
            disabled={!hot}
            onClick={() => onChoose(i)}
            style={{ height: ch + step * Math.max(0, longest - 1) + 4 }}
            data-testid={`tc-col-${i}`}
            aria-label={`${COL_NAMES[i]}：${col.map((c) => KIND_NAMES[KIND_OF[c]]).join("、") || "空"}`}
          >
            {col.map((c, j) => (
              <Card key={c} kind={KIND_OF[c]} className={"col" + (KIND_OF[c] >= FLIP ? " toucan" : "")} data-tc-card={c} style={{ top: j * step, width: cw }} />
            ))}
            {!col.length && <span className="tc-col-empty">空</span>}
            {col.length > 0 && <span className="tc-col-n">{col.length} 张</span>}
          </button>
        );
      })}
    </div>
  );
}

/** 电脑大屏的三列牌：牌按空间放到最大。一列太长时在同一个框里折成两三叠（从上到下、再从左到右），计分表始终完整露出 */
function WideColumns({ v, canTake, chosen, onChoose, boxH, boxW }: { v: TCView; canTake: boolean; chosen: number | null; onChoose: (c: number) => void; boxH: number; boxW: number }) {
  const { cw, rows } = fitColumns(v.columns.map((c) => c.length), boxW, boxH);
  const ch = Math.round((cw * 271) / 144);
  const step = Math.round(ch * WIDE_STEP);
  const used = Math.min(rows, Math.max(1, ...v.columns.map((c) => c.length)));
  return (
    <div className="tc-columns wide" style={{ ["--cw" as string]: cw + "px" }}>
      {v.columns.map((col, i) => {
        const hot = canTake && col.length > 0;
        const stacks = Math.max(1, Math.ceil(col.length / rows));
        return (
          <button
            key={i}
            type="button"
            className={"tc-col" + (hot ? " hot" : "") + (chosen === i ? " chosen" : "") + (col.length ? "" : " empty")}
            disabled={!hot}
            onClick={() => onChoose(i)}
            style={{ width: stacks * cw + (stacks - 1) * WIDE_STACK_GAP + WIDE_PAD * 2, height: ch + step * (used - 1) + WIDE_PAD * 2 }}
            data-testid={`tc-col-${i}`}
            aria-label={`${COL_NAMES[i]}：${col.map((c) => KIND_NAMES[KIND_OF[c]]).join("、") || "空"}`}
          >
            {col.map((c, j) => (
              <Card
                key={c}
                kind={KIND_OF[c]}
                className={"col" + (KIND_OF[c] >= FLIP ? " toucan" : "")}
                data-tc-card={c}
                style={{ top: WIDE_PAD + (j % rows) * step, left: WIDE_PAD + Math.floor(j / rows) * (cw + WIDE_STACK_GAP), width: cw }}
              />
            ))}
            {!col.length && <span className="tc-col-empty">空</span>}
            {col.length > 0 && <span className="tc-col-n">{col.length} 张</span>}
          </button>
        );
      })}
    </div>
  );
}

/** 终局结算：揭晓暗牌、逐种水果计分、总分累加、排名 */
function Results({ v, names, onClose, host, rematch, pending, party }: {
  v: TCView; names: string[]; onClose: () => void; host: boolean; rematch: () => void; pending: boolean; party: boolean;
}) {
  const scores = [...(v.scores ?? [])].sort((a, b) => b.total - a.total);
  const best = scores[0]?.total;
  const fast = reduced();
  const [shown, setShown] = useState(fast ? 99 : 0);
  useEffect(() => {
    if (shown >= 99) return;
    const t = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 500 : 180);
    return () => clearTimeout(t);
  }, [shown]);
  const maxLines = Math.max(...scores.map((s) => s.lines.length));
  const done = shown > maxLines + 1;
  return (
    <div className="tc-over results" data-testid="tc-results">
      <div className="tc-over-card tc-res">
        <h2>{done ? (scores.filter((s) => s.total === best).length > 1 ? "并列第一！" : `🏆 ${v.me === scores[0].seat ? "你" : names[scores[0].seat]}赢了！`) : "收获时间…"}</h2>
        <div className="tc-res-list">
          {scores.map((s, rank) => (
            <ResultRow key={s.seat} s={s} rank={rank} name={s.seat === v.me ? names[s.seat] + "（你）" : names[s.seat]} shown={shown} win={done && s.total === best} down={v.players[s.seat].downCount} />
          ))}
        </div>
        {done && (
          <div className="tc-res-actions">
            {host ? (
              <button className="tc-btn main grow" disabled={pending} onClick={party ? undefined : rematch} data-testid="tc-rematch" data-tc-party-replay={party ? "" : undefined}>
                再来一局
              </button>
            ) : (
              <p className="tc-sub">等房主开始下一局…</p>
            )}
            <button className="tc-btn" onClick={onClose}>
              看看桌面
            </button>
          </div>
        )}
        {!done && (
          <button className="tc-link" onClick={() => setShown(99)}>
            跳过动画
          </button>
        )}
      </div>
    </div>
  );
}

function ResultRow({ s, rank, name, shown, win, down }: { s: FinalScore; rank: number; name: string; shown: number; win: boolean; down: number }) {
  const lines = [...s.lines].sort((a, b) => a.fruit - b.fruit);
  const visible = lines.slice(0, Math.max(0, shown - 1));
  const running = visible.reduce((a, l) => a + l.points, 0);
  return (
    <div className={"tc-res-row" + (win ? " win" : "")} style={{ ["--seat" as string]: SEAT_COLORS[s.seat] }}>
      <div className="tc-res-head">
        <span className="tc-rank">{win ? "👑" : rank + 1}</span>
        <span className="tc-res-name">
          <b>{name}</b>
          {down > 0 && <small>{down} 张暗牌已翻开</small>}
        </span>
        <span className="tc-total" key={running}>
          {running}
          <small> 分</small>
        </span>
      </div>
      <div className="tc-res-lines">
        {visible.map((l) => (
          <span key={l.fruit} className={"tc-line" + (l.points > 0 ? " pos" : l.points < 0 ? " neg" : "")}>
            <Card kind={l.fruit} className="xs" />
            <span className="tc-line-n">×{l.count}</span>
            {s.jokerFruit === l.fruit && <span className="tc-line-j" title="含彩虹万能牌">🌈</span>}
            {l.top !== undefined && <span className="tc-line-top">{l.top ? "最多" : "非最多"}</span>}
            <b>{l.points > 0 ? "+" + l.points : l.points}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

function Table({ room, v, party }: { room: ReturnType<typeof useTCRoom>; v: TCView; party: boolean }) {
  const s = room.snapshot!;
  const names = v.players.map((p) => p.name);
  const host = s.hostId === s.mySeat;
  const n = v.players.length;
  const myTurn = v.turn === v.me && v.phase !== "FINISHED";
  const [sound, setSound] = useState(() => storage.get("tc:sound") !== "0");
  const [rules, setRules] = useState(false);
  const [menu, setMenu] = useState(false);
  const [tutorial, setTutorial] = useState(() => storage.get("tc:tutorial") !== "1");
  const [look, setLook] = useState<number | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [toucan, setToucan] = useState<number | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [showRes, setShowRes] = useState(true);
  const [queue, setQueue] = useState<{ k: string; e: LogEntry }[]>([]);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [afkTarget, setAfkTarget] = useState<number | null>(null);
  const voteNeedFor = (targetSeat: number) => {
    const humans = s.players.filter((p, idx) => idx !== targetSeat && !p.bot).length;
    return Math.max(1, Math.floor(humans / 2) + 1);
  };
  const sendAfk = async (action: Parameters<typeof room.act>[0]) => {
    await room.act(action);
    setAfkTarget(null);
  };
  const boardRef = useRef<HTMLDivElement>(null);
  const wide = useWide();
  const [boardH, setBoardH] = useState(360);
  const [boardW, setBoardW] = useState(600);
  const [sideW, setSideW] = useState(480);
  useEffect(() => {
    const el = boardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      setBoardH(e.contentRect.height);
      setBoardW(e.contentRect.width);
      setSideW(el.parentElement?.querySelector<HTMLElement>(".tc-opps")?.clientWidth ?? 480);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useFlights(v, sound);

  const lastKey = v.log.length ? JSON.stringify(v.log[v.log.length - 1]) + v.log.length : "";
  const seenLog = useRef<string[] | null>(null);
  useEffect(() => {
    const cur = v.log.map((x) => JSON.stringify(x));
    const prev = seenLog.current;
    seenLog.current = cur;
    if (!prev) return;
    let overlap = Math.min(prev.length, cur.length);
    while (overlap > 0 && prev.slice(-overlap).some((x, i) => x !== cur[i])) overlap--;
    const added = v.log.slice(overlap).filter((e) => e.type !== "REFILL" && !(e.seat === v.me && e.type !== "END") || (e.type === "STEAL" || e.type === "GIFT") && e.target === v.me);
    if (added.some((e) => e.type === "STEAL" && e.target === v.me)) playCue("failure", sound, true);
    if (added.length) setQueue((q) => [...q, ...added.map((e, i) => ({ k: Date.now() + "-" + i, e }))].slice(-5));
  }, [lastKey]);
  useEffect(() => {
    if (!queue.length) return;
    const t = setTimeout(() => setQueue((q) => q.slice(1)), queue.length > 2 ? 900 : 1500);
    return () => clearTimeout(t);
  }, [queue]);

  useEffect(() => {
    setChosen(null);
    setPick(null);
    setToucan(v.pending.length === 1 ? v.pending[0] : null);
  }, [v.turn, v.phase, v.pending.length, v.takes]);
  useEffect(() => {
    if (myTurn && v.phase === "PLAY") playCue("turn", sound, true);
  }, [myTurn && v.phase === "PLAY"]);
  useEffect(() => {
    if (v.phase === "FINISHED") {
      setShowRes(true);
      playFxSound("complete", sound);
    }
  }, [v.phase]);

  const order = Array.from({ length: n - 1 }, (_, i) => (v.me + 1 + i) % n);
  const meP = v.players[v.me];
  const toucanMode = v.phase === "TOUCAN" && myTurn;
  const tk = toucan !== null ? KIND_OF[toucan] : null;
  const effective = toucan !== null && toucanHasEffect({ players: v.players.map((p) => ({ name: p.name, up: p.up, down: [] })) }, v.me, toucan);

  const take = async (c: number) => {
    if (await room.act({ type: "TAKE", column: c })) setChosen(null);
  };
  const resolve = async () => {
    if (toucan === null) return;
    if (!effective || tk === FLIP) return room.act({ type: "TOUCAN", card: toucan });
    if (tk === GIFT && pick?.kind === "group" && pick.seat === v.me && target !== null) {
      const card = meP.up.find((c) => KIND_OF[c] === pick.fruit)!;
      return room.act({ type: "TOUCAN", card: toucan, target, pick: card });
    }
    if (tk === STEAL && pick?.kind === "group" && pick.seat !== v.me) {
      const card = v.players[pick.seat].up.find((c) => KIND_OF[c] === pick.fruit)!;
      return room.act({ type: "TOUCAN", card: toucan, target: pick.seat, pick: card });
    }
  };
  const [target, setTarget] = useState<number | null>(null);
  useEffect(() => setTarget(n === 2 ? (v.me + 1) % 2 : null), [toucan, v.takes]);

  // 提示条
  let hint = "";
  if (v.phase === "PLAY") hint = myTurn ? (chosen === null ? "轮到你：点一列，整列拿走" : `拿走${COL_NAMES[chosen]}的 ${v.columns[chosen].length} 张？`) : `${names[v.turn]} 正在挑选…`;
  else if (v.phase === "TOUCAN")
    hint = myTurn
      ? toucan === null
        ? `你拿到 ${v.pending.length} 只巨嘴鸟，先用哪一只？`
        : !effective
          ? "这只巨嘴鸟现在没有可执行的效果"
          : tk === FLIP
            ? "翻面：你面前所有公开水果会翻成暗牌"
            : tk === GIFT
              ? pick?.kind !== "group"
                ? "赠送：先点你要送出的一种水果"
                : target === null
                  ? `把${KIND_NAMES[pick.fruit]}送给谁？点上方的玩家`
                  : `把一张${KIND_NAMES[pick.fruit]}送给 ${names[target]}？`
              : pick?.kind !== "group"
                ? "抢夺：点上方任意玩家面前的一种水果"
                : `抢走 ${names[pick.seat]} 的一张${KIND_NAMES[pick.fruit]}？`
      : `${names[v.turn]} 正在使用巨嘴鸟…`;
  else if (v.phase === "JOKER") hint = v.jokerSeat === v.me ? "游戏结束：把彩虹万能牌算作哪种水果？" : `${names[v.jokerSeat!]} 正在决定彩虹万能牌算作哪种水果…`;
  else hint = "游戏结束";

  const canConfirm =
    toucanMode &&
    toucan !== null &&
    (!effective || tk === FLIP || (tk === GIFT && pick?.kind === "group" && pick.seat === v.me && target !== null) || (tk === STEAL && pick?.kind === "group" && pick.seat !== v.me));
  const oppSelectable = toucanMode && effective && tk === STEAL;
  const oppTargetable = toucanMode && effective && tk === GIFT && pick?.kind === "group" && n > 2;
  const mySelectable = toucanMode && effective && tk === GIFT;
  const progress = Math.min(24, v.takes);
  const kinds = (p: TCView["players"][number]) => groupCount(p.up) + (p.downCount ? 1 : 0);
  const side = wide ? fitSide(order.map((seat) => kinds(v.players[seat])), kinds(meP), sideW, boardH) : null;

  return (
    <div
      className={"tc-table" + (wide ? " wide" : "")}
      style={side ? { ["--ow" as string]: side.opp + "px", ["--mw" as string]: side.mine + "px", ["--or" as string]: side.ratio, ["--pw" as string]: pendingWidth(v.pending.length, sideW) + "px" } : undefined}
      data-testid="tc-table"
    >
      <header className="tc-top">
        <a className="tc-icon" href="/" aria-label="返回大厅">
          ‹
        </a>
        <Logo small />
        <span className="tc-progress" title="一共 24 次拿牌">
          <i style={{ width: (progress / 24) * 100 + "%" }} />
          <b>
            {progress}/24
          </b>
        </span>
        <button className="tc-icon" onClick={() => setRules(true)} aria-label="规则">
          ?
        </button>
        <button className="tc-icon" onClick={() => setMenu(true)} aria-label="菜单">
          ☰
        </button>
      </header>
      {s.vote && (
        <div className="tc-afk-vote" data-testid="tc-afk-vote" role="status">
          {s.vote.target === v.me ? (
            <>
              <span className="tc-afk-vote-msg">大家觉得你可能挂机了…</span>
              <button className="tc-afk-btn pri" data-testid="tc-afk-here" disabled={room.pending} onClick={() => void sendAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span className="tc-afk-vote-msg">
                {s.players[s.vote.by]?.name} 发起投票：让人机接替 {s.players[s.vote.target]?.name}（{s.vote.yes.length}/{s.vote.need}）
              </span>
              <div className="tc-afk-vote-acts">
                {s.vote.by === v.me ? (
                  <button className="tc-afk-btn" data-testid="tc-afk-cancel" disabled={room.pending} onClick={() => void sendAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : s.vote.yes.includes(v.me) ? (
                  <button className="tc-afk-btn" data-testid="tc-afk-no" disabled={room.pending} onClick={() => void sendAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button className="tc-afk-btn pri" data-testid="tc-afk-yes" disabled={room.pending} onClick={() => void sendAfk({ type: "VOTE_KICK", seat: s.vote!.target })}>同意</button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <section className="tc-opps" style={{ ["--n" as string]: n - 1 }}>
        {order.map((seat) => {
          const p = v.players[seat];
          const turn = v.turn === seat && v.phase !== "FINISHED";
          const sp = s.players[seat];
          const isTakenOver = !!sp?.bot && !sp.name.startsWith("人机") && !sp.name.startsWith("🤖");
          const isOffline = !sp?.bot && !!sp && !sp.connected;
          const tappable = !sp?.bot && v.phase !== "FINISHED" && !oppTargetable;
          return (
            <div
              key={seat}
              className={"tc-opp" + (turn ? " turn" : "") + (oppTargetable ? " target" : "") + (target === seat && oppTargetable ? " sel" : "")}
              style={{ ["--seat" as string]: SEAT_COLORS[seat] }}
              data-tc-zone={`p${seat}`}
              data-testid={`tc-opp-${seat}`}
              onClick={() => (oppTargetable ? setTarget(seat) : oppSelectable ? undefined : setLook(seat))}
            >
              <div
                className={"tc-opp-head" + (tappable ? " tappable" : "")}
                data-testid={tappable ? `tc-opp-head-${seat}` : undefined}
                onClick={tappable ? (e) => { e.stopPropagation(); setAfkTarget(seat); } : undefined}
              >
                <span className="tc-avatar sm" style={{ background: SEAT_COLORS[seat] }}>
                  {nameInitial(p.name.replace(/^人机/, ""))}
                </span>
                <b>{p.name}</b>
                {isTakenOver && <small className="tc-tag-bot">托管</small>}
                {!isTakenOver && isOffline && <small className="tc-off">离线</small>}
                {turn && <span className="tc-turn-dot">思考中</span>}
                {oppTargetable && <span className="tc-turn-dot gift">{target === seat ? "✓ 送给他" : "点这里送给他"}</span>}
              </div>
              <Collection
                seat={seat}
                up={p.up}
                downCount={p.downCount}
                size="xs"
                selectable={oppSelectable && p.up.length > 0}
                selected={pick?.kind === "group" && pick.seat === seat ? pick.fruit : null}
                onPick={(fruit) => setPick({ kind: "group", seat, fruit })}
              />
            </div>
          );
        })}
      </section>

      <section className="tc-board" ref={boardRef}>
        <div className="tc-deckbar">
          <span className="tc-deck" data-tc-deck data-testid="tc-deck">
            <Card kind={BACK} className="xs" />
            <b>{v.deck}</b>
          </span>
          <span className="tc-hint" data-testid="tc-hint">
            {hint}
          </span>
        </div>
        <Columns v={v} canTake={myTurn && v.phase === "PLAY" && !room.pending} chosen={chosen} onChoose={(c) => (chosen === c ? take(c) : setChosen(c))} boxH={boardH - 40} boxW={wide ? boardW : undefined} />
      </section>

      <section className={"tc-mine" + (myTurn ? " turn" : "") + (groupCount(meP.up) + (meP.downCount ? 1 : 0) > 7 ? " many" : "") + (mySelectable ? " picking" : "")} style={{ ["--seat" as string]: SEAT_COLORS[v.me] }} data-tc-zone={`p${v.me}`}>
        <div className="tc-mine-head">
          <span className="tc-avatar sm" style={{ background: SEAT_COLORS[v.me] }}>
            {nameInitial(meP.name)}
          </span>
          <b>我的水果</b>
          <small>
            {meP.up.length} 张公开{meP.downCount ? ` · ${meP.downCount} 张暗牌` : ""}
          </small>
          <button className="tc-emote-btn" onClick={() => setEmoteOpen((o) => !o)} aria-label="表情">
            😊
          </button>
        </div>
        <Collection
          seat={v.me}
          up={meP.up}
          downCount={meP.downCount}
          size="sm"
          selectable={mySelectable && meP.up.length > 0}
          selected={pick?.kind === "group" && pick.seat === v.me ? pick.fruit : null}
          onPick={(fruit) => setPick({ kind: "group", seat: v.me, fruit })}
        />
      </section>

      <footer className="tc-dock">
        {v.pending.length > 0 && v.phase === "TOUCAN" && (
          <div className="tc-pending" data-tc-pending data-testid="tc-pending">
            {v.pending.map((c) => (
              <span key={c} className={"tc-pend" + (toucan === c ? " sel" : "")}>
                <Card
                  kind={KIND_OF[c]}
                  className="sm"
                  onClick={toucanMode ? () => (setToucan(c), setPick(null)) : undefined}
                  data-testid={`tc-toucan-${c}`}
                />
                <small>{TOUCAN_TEXT[KIND_OF[c]].name}</small>
              </span>
            ))}
          </div>
        )}
        {v.phase === "PLAY" && myTurn && chosen !== null && (
          <button className={"tc-btn main grow tap" + (!room.pending ? " feel-can-act" : "")} disabled={room.pending} onClick={() => take(chosen)} data-testid="tc-take">
            {room.pending ? "提交中…" : `拿走${COL_NAMES[chosen]}（${v.columns[chosen].length} 张）`}
          </button>
        )}
        {toucanMode && toucan !== null && (
          <div className="tc-toucan-bar">
            <Card kind={tk!} className="xs" />
            <div className="tc-toucan-text">
              <b>{TOUCAN_TEXT[tk!].name}巨嘴鸟</b>
              <small>{effective ? TOUCAN_TEXT[tk!].short : "没有可执行的效果，弃掉"}</small>
            </div>
            <button className={"tc-btn main tap" + (canConfirm && !room.pending ? " feel-can-act" : "")} disabled={!canConfirm || room.pending} onClick={resolve} data-testid="tc-resolve">
              {room.pending ? "提交中…" : !effective ? "弃掉" : tk === FLIP ? "翻面！" : tk === GIFT ? "送出" : "抢走"}
            </button>
          </div>
        )}
        {v.phase === "FINISHED" && !showRes && (
          <button className="tc-btn main grow" onClick={() => setShowRes(true)}>
            查看结算
          </button>
        )}
        {room.error && <p className="tc-err">{room.error}</p>}
      </footer>

      {queue[0] && <ActionShow key={queue[0].k} e={queue[0].e} names={names} me={v.me} />}
      {room.emotes.map((m) => (
        <span key={m.at + "-" + m.seat} className="tc-emote-float" style={{ left: 20 + ((m.seat * 23) % 60) + "%" }}>
          {m.emoji}
          <small>{names[m.seat]}</small>
        </span>
      ))}
      {emoteOpen && (
        <div className="tc-emotes">
          {TC_EMOTES.map((e) => (
            <button
              key={e}
              onClick={() => {
                room.emote(e);
                setEmoteOpen(false);
              }}
            >
              {e}
            </button>
          ))}
        </div>
      )}
      {v.phase === "JOKER" && <JokerPick v={v} names={names} room={room} />}
      {v.phase === "FINISHED" && showRes && v.scores && (
        <Results v={v} names={names} onClose={() => setShowRes(false)} host={host} rematch={() => room.act({ type: "REMATCH" })} pending={room.pending} party={party} />
      )}
      {look !== null && (
        <Sheet title={`${names[look]} 的水果`} onClose={() => setLook(null)}>
          <Collection seat={look} up={v.players[look].up} downCount={v.players[look].downCount} size="sm" />
          {v.players[look].downCount > 0 && <p className="tc-sub small">🔒 翻面的暗牌谁都不能看，终局才翻开。</p>}
        </Sheet>
      )}
      {afkTarget !== null && s.players[afkTarget] && (
        <div className="tc-sheet-bg tc-afk-modal" role="dialog" aria-label="挂机处理" data-testid="tc-afk-sheet" onClick={() => setAfkTarget(null)}>
          <div className="tc-sheet tc-afk-card" onClick={(e) => e.stopPropagation()}>
            <h3>{s.players[afkTarget].name} 好像挂机了？</h3>
            <p className="tc-afk-tip">接替后，人机会替他把这局打完，他会被移出本局。</p>
            <div className="tc-afk-acts">
              {host ? (
                <button className="tc-btn main" data-testid="tc-afk-takeover" disabled={room.pending} onClick={() => void sendAfk({ type: "TAKEOVER", seat: afkTarget })}>让人机接替他</button>
              ) : (
                <button className="tc-btn main" data-testid="tc-afk-vote-btn" disabled={room.pending} onClick={() => void sendAfk({ type: "VOTE_KICK", seat: afkTarget })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkTarget)} 票）
                </button>
              )}
              <button className="tc-btn" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      {rules && (
        <Sheet title="巨嘴鸟 · 规则" onClose={() => setRules(false)}>
          {RULES}
        </Sheet>
      )}
      {menu && (
        <Sheet title="菜单" onClose={() => setMenu(false)}>
          <div className="tc-menu">
            <button
              className="tc-btn"
              onClick={() => {
                setSound(!sound);
                storage.set("tc:sound", sound ? "0" : "1");
              }}
            >
              音效：{sound ? "开" : "关"}
            </button>
            <button className="tc-btn" onClick={() => (setTutorial(true), setMenu(false))}>
              新手教学
            </button>
            <p className="tc-sub small">房间号 {s.code}</p>
            <a className="tc-btn" href="/">
              返回游戏大厅
            </a>
          </div>
        </Sheet>
      )}
      {tutorial && (
        <Tutorial
          onClose={() => {
            setTutorial(false);
            storage.set("tc:tutorial", "1");
          }}
        />
      )}
      {!room.online && <div className="tc-offline">连接中断，正在重连…</div>}
    </div>
  );
}

function JokerPick({ v, names, room }: { v: TCView; names: string[]; room: ReturnType<typeof useTCRoom> }) {
  const mine = v.jokerSeat === v.me;
  const p = v.players[v.jokerSeat!];
  const all = [...p.up, ...(p.down ?? [])];
  const [sel, setSel] = useState<number | null>(null);
  return (
    <div className="tc-over" data-testid="tc-joker">
      <div className="tc-over-card tc-joker">
        <Card kind={JOKER} className="md tc-pop" />
        <h2>{mine ? "彩虹万能牌算作哪种水果？" : `${names[v.jokerSeat!]} 正在选择…`}</h2>
        <p className="tc-sub small">所有暗牌已经翻开。不能并入已经集满的水果。</p>
        {mine ? (
          <>
            <div className="tc-joker-grid">
              {FRUITS.map((f, k) => {
                const have = all.filter((c) => KIND_OF[c] === k).length;
                const ok = v.jokerOptions.includes(k);
                return (
                  <button key={k} type="button" className={"tc-joker-opt" + (sel === k ? " sel" : "")} disabled={!ok} onClick={() => setSel(k)} data-testid={`tc-joker-${k}`}>
                    <Card kind={k} className="xs" />
                    <span>
                      {f.name}
                      <small>
                        {have} → {have + 1}
                        {ok ? "" : "（已集满）"}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
            <button className={"tc-btn main grow tap" + (sel !== null && !room.pending ? " feel-can-act" : "")} disabled={sel === null || room.pending} onClick={() => sel !== null && room.act({ type: "JOKER", fruit: sel })} data-testid="tc-joker-ok">
              {room.pending ? "提交中…" : sel === null ? "先选一种水果" : `算作${FRUITS[sel].name}`}
            </button>
          </>
        ) : (
          <div className="tc-wait-dots">
            <i />
            <i />
            <i />
          </div>
        )}
      </div>
    </div>
  );
}

export function Tucano(credentials: { code?: string; token?: string } = {}) {
  const room = useTCRoom(credentials);
  useRoomErrorToast(room.error);
  const v = room.snapshot?.view;
  const isMyTurn = !!v && (((v.phase === "PLAY" || v.phase === "TOUCAN") && v.turn === v.me) || (v.phase === "JOKER" && v.jokerSeat === v.me));
  useTurnAlert(isMyTurn);
  const [hapticOn, setHapticOn] = useHapticSetting();
  void hapticOn; void setHapticOn;
  return tokenRoomView(
    room,
    "tc",
    !!credentials.code,
    "tc-btn",
    <div className="tc-root">
      {room.snapshot?.kicked ? (
        <div className="tc-kicked" data-testid="tc-kicked">
          <div className="tc-kicked-card">
            <h2>你已被移出本局</h2>
            {credentials.code ? (
              <p className="tc-kicked-note">这局结束后会自动回到房间，语音不受影响。</p>
            ) : (
              <>
                <p className="tc-kicked-note">你的座位已由人机接替继续完成本局。</p>
                <a className="tc-btn main" href="/?game=tc">回到巨嘴鸟大厅</a>
              </>
            )}
          </div>
        </div>
      ) : v ? (
        <Table room={room} v={v} party={!!credentials.code} />
      ) : (
        <Lobby room={room} />
      )}
    </div>,
  );
}
