import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { KickButton } from "../KickButton.tsx";
import { useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import "./harmonies.css";
import { useHMRoom } from "./hm-net.ts";
import { Stack, Defs, LAYER } from "./tokens.tsx";
export { Stack } from "./tokens.tsx";
import {
  HM_CARDS, HM_CELLS, canPlaceToken, settleCells, scorePlayer,
  type HmView, type HmPlayer, type HmScore,
} from "../../../../packages/shared/src/hm/engine.ts";

type Room = ReturnType<typeof useHMRoom>;
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
const SEAT = ["#e0913a", "#4f86c6", "#c25a6b", "#6f9a4a"];
const COLOR_NAME = ["", "水", "山", "树干", "树叶", "田野", "建筑"];

/* ---------- 版图几何：平顶六边形 ---------- */
const R = 30, W = R * 2, H = Math.sqrt(3) * R;
const cx = (q: number) => 40 + q * W * 0.75;
const cy = (q: number, r: number) => 36 + H * (r + q / 2);
const hexPath = (x: number, y: number, s = R - 1.5) =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i; return `${(x + s * Math.cos(a)).toFixed(1)},${(y + s * Math.sin(a)).toFixed(1)}`; }).join(" ");
const BOARD_W = cx(4) + 40, BOARD_H = cy(0, 4) + 40;

function Token({ c, size = 16 }: { c: number; size?: number }) {
  return <svg width={size * 2.4} height={size * 2} viewBox={`${-size * 1.2} ${-size * 0.9} ${size * 2.4} ${size * 2}`} className="hm-token"><Defs /><Stack stack={[c]} x={0} y={0} size={size} /></svg>;
}

/* ---------- 个人版图 ---------- */
function Board({ p, side, hot, onCell, recent, compact }: { p: HmPlayer; side: string; hot?: Set<number>; onCell?: (i: number) => void; recent?: number | null; compact?: boolean }) {
  const order = HM_CELLS.map((c, i) => ({ ...c, i })).sort((a, b) => cy(a.q, a.r) - cy(b.q, b.r));
  return (
    <svg viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} className={`hm-board side-${side}${compact ? " compact" : ""}`} role="img" aria-label="个人版图">
      <Defs />
      {order.map(({ q, r, i }) => {
        const x = cx(q), y = cy(q, r), on = hot?.has(i);
        return (
          <g key={i} onClick={on && onCell ? () => onCell(i) : undefined} className={on ? "hm-cell hot" : "hm-cell"} data-cell={i}>
            <polygon points={hexPath(x, y)} fill="url(#hm-cell)" stroke="#c8b98c" strokeWidth="1.2" />
            {on && <polygon points={hexPath(x, y, R - 5)} className="hm-hot-ring" />}
          </g>
        );
      })}
      {order.map(({ q, r, i }) => p.board[i].length ? <Stack key={"s" + i} stack={p.board[i]} x={cx(q)} y={cy(q, r) + 4} drop={recent === i} /> : null)}
      {order.map(({ q, r, i }) => p.cube[i] !== null ? (
        <g key={"c" + i} transform={`translate(${cx(q)},${cy(q, r) - 3 - (p.board[i].length - 1) * LAYER * 0.55})`} className="hm-cube-in">
          <rect x={-6} y={-8} width={12} height={12} rx={2} fill={HM_CARDS[p.cube[i]!].spirit ? "#fbf3df" : "#ff9b3d"} stroke="#7a4a1a" strokeWidth="1" transform="rotate(8)" />
        </g>
      ) : null)}
    </svg>
  );
}

/* ---------- 卡牌：栖息地图示 + 分数阶梯 ---------- */
function Pattern({ id }: { id: number }) {
  const c = HM_CARDS[id], pts = c.pattern.map(([q, r, st]) => ({ x: q * 0.75 * 26, y: (r + q / 2) * 22.5, st, cube: q === 0 && r === 0 }));
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const minx = Math.min(...xs) - 16, miny = Math.min(...ys) - 24, w = Math.max(...xs) - minx + 16, h = Math.max(...ys) - miny + 16;
  return (
    <svg viewBox={`${minx} ${miny} ${w} ${h}`} className="hm-pattern"><Defs />
      {pts.sort((a, b) => a.y - b.y).map((p, i) => (
        <g key={i}>
          <polygon points={hexPath(p.x, p.y, 12.5)} fill="#efe6c8" stroke="#c9b98b" />
          <Stack stack={p.st[0] === 0 ? [3, 6] : p.st} x={p.x} y={p.y + 3} size={9} />
          {p.cube && <rect x={p.x - 4} y={p.y - 7 - (p.st.length - 1) * 3.5} width={8} height={8} rx={1.5} fill="#ff9b3d" stroke="#7a4a1a" strokeWidth=".8" />}
        </g>
      ))}
    </svg>
  );
}
const SPIRIT_TEXT: Record<string, string> = {
  "Lion Spirit": "每组田野：1–2 格 2 分，3 格以上 10 分", "Butterfly Spirit": "每组田野（含单格）5 分", "Deer Spirit": "高 2 或高 3 的树每棵 4 分",
  "Owl Spirit": "高 1、2 的树每棵 3 分，高 3 的 1 分", "Raven Spirit": "每组相连建筑（含单个）4 分", "Stork Spirit": "每组 2 个以上相连建筑 6 分",
  "Ram Spirit": "高 2 或高 3 的山每座 4 分", "Marmot Spirit": "高 1、2 的山每座 3 分，高 3 的 1 分", "Dragonfly Spirit": "每组 2 格以上相连的水 7 分", "Turtle Spirit": "每格水 2 分",
};
function Card({ id, placed = 0, onClick, active, small, hint }: { id: number; placed?: number; onClick?: () => void; active?: boolean; small?: boolean; hint?: string }) {
  const c = HM_CARDS[id];
  return (
    <button className={`hm-card${c.spirit ? " spirit" : ""}${active ? " active" : ""}${small ? " small" : ""}`} onClick={onClick} disabled={!onClick} data-card={id}>
      <span className="hm-card-name">{c.zh}</span>
      <Pattern id={id} />
      {c.spirit ? <span className="hm-card-rule">{SPIRIT_TEXT[c.en]}</span> : (
        <span className="hm-ladder">{c.points.map((v, i) => <span key={i} className={i < placed ? "got" : i === placed ? "next" : ""}>{v}</span>)}</span>
      )}
      {hint && <span className="hm-card-hint">{hint}</span>}
    </button>
  );
}

/* ---------- 规则 ---------- */
const RULES = (
  <div className="hm-rules">
    <h3>目标</h3><p>用彩色标记在自己的版图上搭建风景，再为动物营造栖息地。终局分数最高者胜。</p>
    <h3>轮到你时</h3>
    <ul><li><b>必须</b>：从中央选一格，拿走全部 3 枚标记并全部放到版图上。</li>
      <li><b>可选</b>：拿 1 张动物卡（面前最多 4 张未完成）。</li>
      <li><b>可选、次数不限</b>：版图上出现卡面图案时，把动物方块放上去（图案可旋转，树和山的高度要完全一致）。</li></ul>
    <h3>怎么叠</h3><p>山：灰叠灰，最高 3 层。树：绿叶放在 0–2 层树干上。建筑：红色放在 1 枚灰/棕/红上。水和田野不能叠。放了动物的格子不能再放。</p>
    <h3>计分</h3><ul><li>树 1/3/7 分（按高度）</li><li>山 1/3/7 分，必须和另一座山相邻</li><li>田野：每组 2 格以上 5 分</li>
      <li>建筑：周围有 3 种以上颜色 5 分</li><li>A 面河流：最长一条按长度 0/2/5/8/11/15，超过 6 格每格 +4；B 面：每个被水隔开的岛 5 分</li>
      <li>动物卡：卡上最上面一个空出来的数字</li></ul>
    <h3>结束</h3><p>需要补充时布袋不够，或有人回合结束时空格 ≤2，打完这一轮后结束。平分时放下动物多者胜。</p>
  </div>
);
function Sheet({ title, onClose, children, locked }: { title: string; onClose: () => void; children: React.ReactNode; locked?: boolean }) {
  return (
    <div className="hm-sheet-bg" onClick={onClose}>
      <div className="hm-sheet" onClick={e => e.stopPropagation()}>
        <div className="hm-sheet-head"><b>{title}</b>{!locked && <button className="hm-x" onClick={onClose} aria-label="关闭">×</button>}</div>
        <div className="hm-sheet-body">{children}</div>
      </div>
    </div>
  );
}

/* ---------- 大厅 ---------- */
function Hero() {
  return (
    <div className="hm-hero">
      <svg viewBox="0 0 220 96" className="hm-hero-art"><Defs />
        {[[30, 64, [1]], [62, 52, [2, 2, 2]], [96, 64, [3, 3, 4]], [130, 52, [5]], [162, 64, [3, 6]], [194, 52, [1]]].map(([x, y, st], i) =>
          <g key={i} style={{ animationDelay: i * 90 + "ms" }} className="hm-hero-tok"><Stack stack={st as number[]} x={x as number} y={y as number} size={15} /></g>)}
      </svg>
      <h1>自然和弦</h1><p className="hm-sub">1–4 人 · 约 30 分钟 · 搭建风景，迎来动物</p>
    </div>
  );
}
function Lobby({ room }: { room: Room }) {
  const [name, setName] = useState(storage.get("hm:name") ?? storage.get("site:nickname") ?? "");
  const [code, setCode] = useState(new URLSearchParams(location.search).get("room") ?? "");
  const [rules, setRules] = useState(false);
  const [copied, setCopied] = useState(false);
  const s = room.snapshot;
  const save = (n: string) => { setName(n); storage.set("hm:name", n); };
  const sheet = rules && <Sheet title="自然和弦 · 规则" onClose={() => setRules(false)}>{RULES}</Sheet>;
  if (!s || !s.mySeat) return (
    <div className="hm-lobby"><Hero />
      <label className="hm-field">昵称<input value={name} maxLength={12} onChange={e => save(e.target.value)} placeholder="你的名字" data-testid="hm-name" /></label>
      {s ? <button className="hm-btn main" disabled={room.pending} onClick={() => room.claim(name)}>加入房间 {s.code}</button> : (<>
        <button className="hm-btn main" disabled={room.pending} onClick={() => room.create(name)} data-testid="hm-create">创建房间</button>
        <div className="hm-join"><input value={code} maxLength={4} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
          <button className="hm-btn" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button></div></>)}
      <button className="hm-link" onClick={() => setRules(true)}>规则说明</button>
      <a className="hm-link" href="/">← 返回游戏大厅</a>
      {room.error && <p className="hm-err">{room.error}</p>}{sheet}
    </div>
  );
  const host = s.hostId === s.mySeat, me = s.players.find(p => p.id === s.mySeat)!;
  const full = s.players.length === s.count, allReady = full && s.players.every(p => p.ready);
  return (
    <div className="hm-lobby"><Hero />
      <div className="hm-code">房间号 <b>{s.code}</b>
        <button className="hm-btn sm" onClick={() => { navigator.clipboard?.writeText(location.origin + "/?game=hm&room=" + s.code).then(() => setCopied(true), () => {}); setTimeout(() => setCopied(false), 1600); }}>{copied ? "已复制" : "复制邀请链接"}</button></div>
      <div className="hm-seats">{Array.from({ length: s.count }, (_, i) => { const p = s.players[i]; return (
        <div key={i} className={`hm-seat${p ? "" : " empty"}${p?.ready ? " ready" : ""}`}>
          <span className="hm-avatar" style={{ background: p ? SEAT[i] : undefined }}>{p ? p.name.replace(/^人机/, "").slice(0, 1) : i + 1}</span>
          <span className="hm-seat-name">{p ? p.name : "等待加入…"}</span>
          {p && (p.bot ? <span className="hm-seat-state">人机{host && <button className="hm-btn sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>移除</button>}</span>
            : <span className="hm-seat-state">{i === 0 ? "房主 · " : ""}{p.ready ? "已准备" : "未准备"}{p.connected ? "" : " · 离线"}{host && i > 0 && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}</span>)}
        </div>); })}</div>
      {host && !full && <button className="hm-btn" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })}>添加人机</button>}
      {host ? (<>
        <div className="hm-row"><span>人数</span>{[1, 2, 3, 4].map(n => <button key={n} className={`hm-chip${s.count === n ? " on" : ""}`} disabled={n < s.players.length || room.pending} onClick={() => room.act({ type: "SET_SETTINGS", count: n })}>{n === 1 ? "单人" : n + " 人"}</button>)}</div>
        <div className="hm-row"><span>版图</span>{(["A", "B"] as const).map(x => <button key={x} className={`hm-chip${s.side === x ? " on" : ""}`} onClick={() => room.act({ type: "SET_SETTINGS", side: x })}>{x === "A" ? "A 面 · 河流" : "B 面 · 岛屿"}</button>)}</div>
        <div className="hm-row"><span>自然之灵</span>{[false, true].map(x => <button key={String(x)} className={`hm-chip${s.spirits === x ? " on" : ""}`} onClick={() => room.act({ type: "SET_SETTINGS", spirits: x })}>{x ? "开启" : "关闭"}</button>)}</div>
      </>) : <p className="hm-sub">{s.count === 1 ? "单人" : s.count + " 人局"} · {s.side} 面 · 自然之灵{s.spirits ? "开启" : "关闭"}</p>}
      <button className={`hm-btn ${me.ready ? "" : "main"}`} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
      {host && <button className="hm-btn main" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始游戏" : full ? "等待所有人准备" : "等待玩家加入"}</button>}
      <button className="hm-link" onClick={() => setRules(true)}>规则说明</button>
      <button className="hm-link" onClick={() => room.act({ type: "LEAVE" })}>离开房间</button>
      {room.error && <p className="hm-err">{room.error}</p>}{sheet}
    </div>
  );
}

/* ---------- 牌桌 ---------- */
type Sel = { kind: "token"; hand: number } | { kind: "card"; id: number } | null;
function Table({ room, v, party }: { room: Room; v: HmView; party: boolean }) {
  const s = room.snapshot!, meId = s.mySeat;
  const names = Object.fromEntries(s.players.map(p => [p.id, p.name]));
  const meIdx = v.players.findIndex(p => p.seatId === meId), me = v.players[meIdx];
  const active = v.players[v.active], myTurn = !!me && active?.seatId === meId && v.phase === "playing";
  const [sel, setSel] = useState<Sel>(null);
  const [look, setLook] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
  const [recent, setRecent] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(true);
  const needSpirit = myTurn && v.config.spirits && me.spiritId === null && me.spiritOffer.length === 2;
  useEffect(() => { if (!myTurn) setSel(null); }, [myTurn]);
  useEffect(() => { if (sel?.kind === "token" && sel.hand >= v.turn.hand.length) setSel(v.turn.hand.length ? { kind: "token", hand: 0 } : null); }, [v.turn.hand.length]);
  const hot = useMemo(() => {
    if (!myTurn || !sel) return new Set<number>();
    if (sel.kind === "token") return new Set(HM_CELLS.map((_, i) => i).filter(i => canPlaceToken(me, v.turn.hand[sel.hand], i)));
    return new Set(settleCells(me, sel.id));
  }, [myTurn, sel, v, me]);
  const cardHot = (id: number) => myTurn && settleCells(me, id).length > 0;
  const act = async (a: Parameters<Room["act"]>[0]) => room.act(a);
  const onCell = async (i: number) => {
    if (!sel) return;
    if (sel.kind === "token") { setRecent(i); if (await act({ type: "place", hand: sel.hand, cell: i })) setSel(v.turn.hand.length > 1 ? { kind: "token", hand: 0 } : null); setTimeout(() => setRecent(null), 500); }
    else if (await act({ type: "settle", card: sel.id, cell: i })) setSel(null);
  };
  const preview = me ? scorePlayer(me, v.config.side) : null;
  const viewed = look ? v.players.find(p => p.seatId === look) : null;
  const solo = v.players.length === 1;
  const canEnd = myTurn && v.turn.group !== null && v.turn.hand.length === 0;
  const status = v.phase === "ended" ? "对局结束" : needSpirit ? "选一张自然之灵" : myTurn
    ? (v.turn.group === null ? "选中央一格，拿走 3 枚标记" : v.turn.hand.length ? "点手上的标记，再点亮起的格子" : "可以放动物，或结束回合")
    : `等待 ${names[active.seatId] ?? ""}…`;
  return (
    <div className="hm-table">
      <header className="hm-top">
        <div className="hm-players">{v.players.map((p, i) => (
          <button key={p.seatId} className={`hm-pl${i === v.active && v.phase === "playing" ? " turn" : ""}${p.seatId === meId ? " me" : ""}`} onClick={() => p.seatId !== meId && setLook(p.seatId)}>
            <span className="hm-avatar sm" style={{ background: SEAT[i] }}>{(names[p.seatId] ?? "?").replace(/^人机/, "").slice(0, 1)}</span>
            <span className="hm-pl-name">{names[p.seatId]}</span><span className="hm-pl-pts">{scorePlayer(p, v.config.side).total}</span>
          </button>))}</div>
        <button className="hm-icon" onClick={() => setRules(true)} aria-label="规则">?</button>
      </header>
      <div className={`hm-status${myTurn ? " mine" : ""}`} data-testid="hm-status">{status}<span className="hm-bag">袋中 {v.bagCount}</span></div>

      <section className="hm-central" aria-label="中央板">{v.central.map((g, i) => (
        <button key={i} className={`hm-group${v.turn.group === i ? " taken" : ""}`} disabled={!myTurn || v.turn.group !== null || g.length !== 3 || needSpirit} onClick={() => act({ type: "take", group: i })} data-group={i}>
          {g.map((c, k) => <Token key={k} c={c} size={13} />)}
        </button>))}</section>

      <section className="hm-display" aria-label="动物卡">{v.display.map((id, i) => id == null ? <div key={i} className="hm-card ghost" /> : (
        <Card key={id} id={id} small onClick={myTurn && !v.turn.drafted && me.held.length < 4 && !needSpirit ? () => act({ type: "draft", slot: i }) : undefined} />))}</section>

      <section className="hm-mine">
        <Board p={me} side={v.config.side} hot={hot} onCell={onCell} recent={recent} />
        {myTurn && v.turn.hand.length > 0 && (
          <div className="hm-tray" aria-label="手上的标记">{v.turn.hand.map((c, i) => (
            <button key={i} className={`hm-tray-tok${sel?.kind === "token" && sel.hand === i ? " on" : ""}`} onClick={() => setSel({ kind: "token", hand: i })} aria-label={COLOR_NAME[c]}><Token c={c} size={15} /></button>))}</div>)}
      </section>

      <section className="hm-held" aria-label="我的卡">
        {me.held.length === 0 && <p className="hm-empty">还没有动物卡。拿一张卡，按图案搭好栖息地就能放动物。</p>}
        {me.held.map(h => <Card key={h.id} id={h.id} placed={h.placed} active={sel?.kind === "card" && sel.id === h.id}
          hint={cardHot(h.id) ? "可放" : undefined} onClick={myTurn ? () => setSel(sel?.kind === "card" && sel.id === h.id ? null : { kind: "card", id: h.id }) : undefined} />)}
        {me.done.length > 0 && <div className="hm-done">已完成 {me.done.map(d => HM_CARDS[d.id].zh).join("、")}</div>}
      </section>

      {myTurn && (
        <footer className="hm-bar">
          <button className="hm-btn" disabled={!v.canUndo || room.pending} onClick={() => { setSel(null); act({ type: "undo" }); }}>撤回本回合</button>
          {solo && !v.turn.drafted && canEnd && <SoloDiscard v={v} room={room} />}
          <button className="hm-btn main" disabled={!canEnd || room.pending} onClick={() => act({ type: "end" })} data-testid="hm-end">结束回合</button>
        </footer>)}
      {preview && <div className="hm-preview">风景 {preview.landscape} · 动物 {preview.animals}{v.config.spirits ? ` · 灵 ${preview.spirit}` : ""}</div>}

      {needSpirit && (
        <Sheet title="选一张自然之灵" onClose={() => {}} locked>
          <p className="hm-sub">另一张会放回盒中。放下它的方块后，终局按卡上的规则额外计分。</p>
          <div className="hm-spirit-pick">{me.spiritOffer.map((id, k) => <Card key={id} id={id} onClick={() => act({ type: "spirit", pick: k })} />)}</div>
        </Sheet>)}
      {viewed && <Sheet title={`${names[viewed.seatId]} 的版图`} onClose={() => setLook(null)}>
        <Board p={viewed} side={v.config.side} compact />
        <div className="hm-held">{viewed.held.map(h => <Card key={h.id} id={h.id} placed={h.placed} small />)}</div></Sheet>}
      {rules && <Sheet title="自然和弦 · 规则" onClose={() => setRules(false)}>{RULES}</Sheet>}
      {v.phase === "ended" && v.results && showResult && <Results v={v} names={names} meId={meId} host={s.hostId === meId} party={party} room={room} onClose={() => setShowResult(false)} />}
    </div>
  );
}
function SoloDiscard({ v, room }: { v: HmView; room: Room }) {
  const [open, setOpen] = useState(false);
  return (<>
    <button className="hm-btn" onClick={() => setOpen(true)}>弃一张卡并结束</button>
    {open && <Sheet title="弃掉一张展示中的动物卡" onClose={() => setOpen(false)}>
      <div className="hm-display">{v.display.map((id, i) => id == null ? null : <Card key={id} id={id} small onClick={() => { setOpen(false); room.act({ type: "end", soloDiscard: i }); }} />)}</div>
    </Sheet>}
  </>);
}
const ROWS: [keyof HmScore, string][] = [["trees", "树"], ["mountains", "山"], ["fields", "田野"], ["buildings", "建筑"], ["water", "水"], ["animals", "动物"], ["spirit", "自然之灵"]];
function Results({ v, names, meId, host, party, room, onClose }: { v: HmView; names: Record<string, string>; meId: string | null; host: boolean; party: boolean; room: Room; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const rows = ROWS.filter(([k]) => k !== "spirit" || v.config.spirits);
  useEffect(() => { if (step <= rows.length) { const t = setTimeout(() => setStep(step + 1), step === 0 ? 900 : 520); return () => clearTimeout(t); } }, [step]);
  const res = v.results!, done = step > rows.length;
  const order = [...res].sort((a, b) => b.total - a.total || b.cubes - a.cubes);
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="hm-result-bg">
      <div className="hm-result" ref={ref}>
        <h2>{done ? (res.length === 1 ? `获得 ${res[0].suns} 个太阳` : v.winners.includes(meId ?? "") ? "你赢了" : `${v.winners.map(w => names[w]).join("、")} 获胜`) : "计分中…"}</h2>
        <table className="hm-score"><thead><tr><th />{order.map(r => <th key={r.seatId} className={v.winners.includes(r.seatId) && done ? "win" : ""}>{names[r.seatId]}</th>)}</tr></thead>
          <tbody>{rows.map(([k, label], i) => (
            <tr key={k} className={step > i ? "in" : ""}><td>{label}</td>{order.map(r => <td key={r.seatId}>{step > i ? r[k] as number : ""}</td>)}</tr>))}
            <tr className={`total${done ? " in" : ""}`}><td>总分</td>{order.map(r => <td key={r.seatId}>{done ? r.total : ""}</td>)}</tr></tbody></table>
        {done && res.length === 1 && <div className="hm-suns">{Array.from({ length: res[0].suns ?? 0 }, (_, i) => <span key={i} style={{ animationDelay: i * 80 + "ms" }}>☀</span>)}</div>}
        {done && <div className="hm-result-btns">
          <button className="hm-btn" onClick={onClose}>看看版图</button>
          {!party && host && <button className="hm-btn main" onClick={() => room.act({ type: "REMATCH" })}>再来一局</button>}
        </div>}
      </div>
    </div>
  );
}

export function Harmonies(credentials: { code?: string; token?: string } = {}) {
  const room = useHMRoom(credentials);
  useRoomErrorToast(room.error);
  const v = room.snapshot?.view;
  useTurnAlert(!!v && v.phase === "playing" && v.players[v.active]?.seatId === room.snapshot?.mySeat);
  return tokenRoomView(room, "hm", !!credentials.code, "hm-btn",
    <div className="hm-root">
      {room.snapshot?.kicked ? (
        <div className="hm-lobby"><h2>你已被移出本局</h2><p className="hm-sub">你的座位已由人机接替。</p>{!credentials.code && <a className="hm-btn main" href="/?game=hm">回到自然和弦大厅</a>}</div>
      ) : v && room.snapshot?.mySeat && v.players.some(p => p.seatId === room.snapshot!.mySeat) ? <Table room={room} v={v} party={!!credentials.code} /> : <Lobby room={room} />}
    </div>);
}
