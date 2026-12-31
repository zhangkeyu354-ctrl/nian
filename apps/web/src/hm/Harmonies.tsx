import { hasRoomInvitation } from "../room-entry-intent.ts";
import { nameInitial } from "../nickname.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import React, { useState } from "react";
import { SOLO_SUN_STEPS } from "../../../../packages/shared/src/hm/engine.ts";
import { KickButton } from "../KickButton.tsx";
import { useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import "./harmonies.css";
import { ExpansionRules } from "./HmExpansion.tsx";
import { BoardPicker, ModulePicker, SpiritPicker, type ExpansionSettings } from "./HmRoomSettings.tsx";
import { useHMRoom } from "./hm-net.ts";
import { AnimalBadge } from "./animals.tsx";
import { Stack, Defs } from "./tokens.tsx";
import { Table, Results, Sheet, SEAT } from "./HmTable.tsx";
export { Stack } from "./tokens.tsx";

type Room = ReturnType<typeof useHMRoom>;
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
/* ---------- 规则 ---------- */
export function Rules({ config, solo }: { config?: ExpansionSettings; solo?: boolean }) { return (
  <div className="hm-rules">
    <h3>目标</h3><p>用彩色标记在自己的版图上搭建风景，再为动物营造栖息地。{solo ? "结算时按得分和本局设置获得太阳，挑战自己的最高纪录。" : "多人局终局分数最高者胜。"}</p>
    {solo !== false && <section aria-label="单人玩法">
      <h3>单人怎么玩</h3>
      <p>中央只摆 3 组木片，展示区只翻开 3 张牌。每回合仍须拿一组。回合结束时，剩下两组共 6 枚木片移出游戏，不放回布袋；再从袋里补满三组。</p>
      <p>如果这回合没从展示区拿牌，可以点「换一张卡再结束」，弃掉一张展示牌，从牌堆翻一张补上，然后结束回合。也可以直接结束，不换牌。</p>
      <h3>太阳怎么算</h3>
      <p>总分每达到一档，就得 1 个太阳（累计）：{SOLO_SUN_STEPS.slice(0, 4).join("、")} 分；{SOLO_SUN_STEPS.slice(4).join("、")} 分。</p>
      <ul>
        <li>使用 A 面：另加 1 个太阳。</li>
        <li>不使用自然之灵：另加 2 个太阳。选了狮子灵、蝴蝶灵、渡鸦灵、白鹳灵或蜻蜓灵，另加 1 个；其余自然之灵不加，霸王龙也不加。</li>
      </ul>
      {(config?.spirits || config?.trex || !config) && <p>开启自然之灵时，第一次行动前先从两张里选一张。自然之灵可在之后任一回合按卡图请到版图上，放下才计入这张牌的分数；太阳加成看选的是哪张灵，不要求先把它放下。</p>}
    </section>}
    <h3>轮到你时</h3>
    <ul><li><b>必须</b>：从中央选一格，拿走全部 3 枚标记并全部放到版图上。</li>
      <li><b>可选</b>：拿 1 张动物卡（面前最多 4 张未完成）。</li>
      <li><b>可选、次数不限</b>：版图上出现卡面图案时，把动物放上去（图案可旋转，树和山的高度要完全一致）。</li></ul>
    <h3>怎么叠</h3><p>山：灰叠灰，最高 3 层。树：绿叶放在 0–2 层树干上。建筑：红色放在 1 枚灰/棕/红上。水和田野不能叠。放了动物的格子不能再叠木片。</p>
    <h3>计分</h3><ul>{config?.side !== "D" && <li>树 1/3/7 分（按高度）</li>}<li>山 1/3/7 分，必须和另一座山相邻</li>{config?.side !== "D" && <li>田野：每组 2 格以上 5 分</li>}
      {config?.side !== "C" && <li>建筑：周围有 3 种以上颜色 5 分</li>}<li>A 面河流：最长一条按长度 0/2/5/8/11/15，超过 6 格每格 +4；B 面：每个被水隔开的岛 5 分</li>
      <li>动物卡：卡上最上面一个空出来的数字</li></ul>
    <h3>结束</h3><p>{solo
      ? "回合结束时，如果版图只剩 2 个或更少空格，或布袋不够补满三组木片，就结算得分和太阳。"
      : "需要补充时布袋不够，或有人回合结束时空格 ≤2，打完这一轮后结束。多人局平分时放下动物多者胜。"}</p>
    <ExpansionRules config={config} />
  </div>
); }
/* ---------- 大厅 ---------- */
function Hero() {
  return (
    <div className="hm-hero">
      <div className="hm-collage" aria-hidden="true">{[13,19,32].map(id => <img key={id} src={`/assets/hm/cards/${id}.webp`} alt=""/>)}</div>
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
  const sheet = rules && <Sheet title="自然和弦 · 规则" onClose={() => setRules(false)}><Rules config={s ?? undefined} solo={s ? s.count === 1 : undefined} /></Sheet>;
  if (!s || !s.mySeat) return (
    <div className="hm-lobby"><Hero />
      <label className="hm-field">昵称<input value={name} maxLength={12} onChange={e => save(e.target.value)} placeholder="你的名字" data-testid="hm-name" /></label>
      {s ? <button className="hm-btn main" disabled={room.pending} onClick={() => room.claim(name)}>加入房间 {s.code}</button> : (<>
        {!hasRoomInvitation() && <button className="hm-btn main" disabled={room.pending} onClick={() => room.create(name)} data-testid="hm-create">创建房间</button>}
        <div className="hm-join"><input value={code} maxLength={4} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
          <button className="hm-btn" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button></div></>)}
      <button className="hm-link" onClick={() => setRules(true)}>规则说明</button>
      <a className="hm-link" href="/">← 返回游戏大厅</a>
      {room.error && <p className="hm-err">{room.error}</p>}
      <div className="hm-parade" aria-hidden="true">{[13, 9, 22, 17, 27, 11].map(id => <AnimalBadge key={id} id={id} />)}</div>{sheet}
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
          <span className="hm-avatar" style={{ background: p ? SEAT[i] : undefined }}>{p ? nameInitial(p.name.replace(/^人机小?/, "")) : i + 1}</span>
          <span className="hm-seat-name">{p ? p.name : "等待加入…"}</span>
          {p && (p.bot ? <span className="hm-seat-state">人机{host && <button className="hm-btn sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>移除</button>}</span>
            : <span className="hm-seat-state">{i === 0 ? "房主 · " : ""}{p.ready ? "已准备" : "未准备"}{p.connected ? "" : " · 离线"}{host && i > 0 && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}</span>)}
        </div>); })}</div>
      {host && !full && <button className="hm-btn" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })}>添加人机</button>}
      {host ? (<>
        <div className="hm-row"><span>人数</span>{[1, 2, 3, 4].map(n => <button key={n} className={`hm-chip${s.count === n ? " on" : ""}`} disabled={n < s.players.length || room.pending} onClick={() => room.act({ type: "SET_SETTINGS", count: n })}>{n === 1 ? "单人" : n + " 人"}</button>)}</div>
        <BoardPicker config={s} locked={room.pending} onSide={side => room.act({ type: "SET_SETTINGS", side })} />
        <SpiritPicker config={s} locked={room.pending} onChange={spirits => room.act({ type: "SET_SETTINGS", spirits })} />
      </>) : <p className="hm-sub">{s.count === 1 ? "单人" : s.count + " 人局"} · {s.side} 面 · 自然之灵{s.spirits || s.trex ? "开启" : "关闭"}</p>}
      <ModulePicker config={s} host={host} pending={room.pending} onChange={(key, value) => room.act({type:"SET_SETTINGS", [key]:value})} />
      <button className={`hm-btn ${me.ready ? "" : "main"}`} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
      {host && <button className="hm-btn main" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始游戏" : full ? "等待所有人准备" : "等待玩家加入"}</button>}
      <button className="hm-link" onClick={() => setRules(true)}>规则说明</button>
      <button className="hm-link" onClick={() => room.act({ type: "LEAVE" })}>离开房间</button>
      {room.error && <p className="hm-err">{room.error}</p>}{sheet}
    </div>
  );
}


function Game({ room, party }: { room: Room; party: boolean }) {
  const s = room.snapshot!, v = s.view!;
  const [rules, setRules] = useState(false);
  const [board, setBoard] = useState(false);
  const names = Object.fromEntries(s.players.map(p => [p.id, p.name]));
  const ended = v.phase === "ended" && v.results;
  return (<>
    {ended && !board ? <Results v={v} names={names} meId={s.mySeat} host={s.hostId === s.mySeat} party={party} room={room} onBoard={() => setBoard(true)} />
      : <Table room={room} v={v} party={party} onRules={() => setRules(true)} onResults={() => setBoard(false)} />}
    {rules && <Sheet title="自然和弦 · 规则" onClose={() => setRules(false)}><Rules config={v.config} solo={v.players.length === 1} /></Sheet>}
  </>);
}

export function Harmonies(credentials: { code?: string; token?: string } = {}) {
  const room = useHMRoom(credentials);
  useRoomErrorToast(room.error);
  const v = room.snapshot?.view;
  useTurnAlert(!!v && v.phase === "playing" && v.players[v.active]?.seatId === room.snapshot?.mySeat && v.players.length > 1);
  const seated = !!v && !!room.snapshot?.mySeat && v.players.some(p => p.seatId === room.snapshot!.mySeat);
  return tokenRoomView(room, "hm", !!credentials.code, "hm-btn",
    <div className="hm-root">
      {room.snapshot?.kicked ? (
        <div className="hm-lobby"><h2>你已被移出本局</h2><p className="hm-sub">你的座位已由人机接替。</p>{!credentials.code && <a className="hm-btn main" href="/?game=hm">回到自然和弦大厅</a>}</div>
      ) : seated ? <Game room={room} party={!!credentials.code} /> : <Lobby room={room} />}
    </div>, seated ? ".hm-room-actions" : undefined);
}
