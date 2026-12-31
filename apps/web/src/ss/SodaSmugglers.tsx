import { hasRoomInvitation } from "../room-entry-intent.ts";
/** 汽水走私犯的入口、候场和菜单。牌桌在 Table.tsx，联机在 ss-net.ts，画面说明见 docs/soda-smugglers/画面.md。 */
import { useScrollTop } from "../scroll-top.ts";
import { useEffect, useState } from "react";
import { getNickname, setNickname } from "../nickname.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { KickButton } from "../KickButton.tsx";
import { setSoundOn, soundOn } from "../drawing/feel.ts";
import { toast, useHapticSetting, useRoomErrorToast } from "../feel/index.ts";
import type { EventId } from "../../../../packages/soda-smugglers/src/index.ts";
import type { SSAction, SSSnapshot } from "../../../../packages/shared/src/ss-protocol.ts";
import { Critter } from "./Critter.tsx";
import { A, Case, Hall, Sheet } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { useSSRoom } from "./ss-net.ts";
import { Table, type Net } from "./Table.tsx";
import { eventCopy } from "./ui-model.ts";
import "../fonts/zcool-kuaile.css";
import "./ss.css";

export function SodaSmugglers(credentials: { code?: string; token?: string } = {}) {
  const net = useSSRoom(credentials), s = net.snapshot, party = !!credentials.code;
  const [menu, setMenu] = useState(false), [rules, setRules] = useState(false);
  useRoomErrorToast(net.error);
  const seated = !!s?.mySeat, playing = seated && !!s?.view;
  useScrollTop(playing ? (s!.view!.phase === "FINISHED" ? "final" : "table") : "front");
  return tokenRoomView(net, "ss", party, "ss-second", (
    <main className={`ss-world ${playing ? "is-table" : ""}`} data-testid="ss-world">
      {playing ? <Table key={`${s!.code}:${s!.view!.firstGuard}:${s!.view!.totalRounds}`} net={net} s={s!} latest={s!.view!} party={party} onMenu={() => { cue("tap"); setMenu(true); }} />
        : <><Hall />
          <header className="ss-top"><a className="ss-brand" href="/" aria-label="返回桌游大厅"><img src={`${A}logo.webp`} alt="Soda Smugglers" /></a><span className="ss-round" /><button type="button" className="ss-menu-btn" data-testid="ss-menu" aria-label="菜单" onClick={() => setMenu(true)}><i /><i /><i /></button></header>
          {!s ? <Entry net={net} /> : seated ? <Lobby net={net} s={s} party={party} onRules={() => setRules(true)} /> : <Claim net={net} s={s} />}
        </>}
      {!net.online && <div className="ss-offline" role="status" data-testid="ss-disconnect">重连中…</div>}
      <Menu open={menu} close={() => setMenu(false)} code={party ? "" : s?.code ?? ""} onRules={() => { setMenu(false); setRules(true); }} onLeave={() => { if (s && seated && !s.view) void net.act({ type: "LEAVE" }); location.href = "/"; }} party={party} />
      {rules && <Rules onClose={() => setRules(false)} />}
    </main>
  ), ".ss-room-actions");
}

function NameField({ name, setName }: { name: string; setName: (n: string) => void }) {
  return <label>你的昵称<input data-testid="ss-name" value={name} maxLength={12} placeholder="输入昵称" onChange={(e) => { setName(e.target.value); setNickname(e.target.value); }} /></label>;
}
function Gang() {
  return <div className="ss-gang" aria-hidden="true"><Critter seat={1} mood="sweat" /><Critter seat={0} mood="smug" /><Critter seat={2} guard /><span><Case open bottles={3} /></span></div>;
}
function Entry({ net }: { net: Net }) {
  const [name, setName] = useState(getNickname), [room, setRoom] = useState(new URLSearchParams(location.search).get("room") ?? ""), blocked = net.pending || !net.online;
  return <section className="ss-front"><Gang /><div className="ss-paper">
    <h1>汽水走私犯</h1><p>3–8 人。装好箱子，骗过警长，带汽水过关。</p>
    <NameField name={name} setName={setName} />
    {!hasRoomInvitation() && <button type="button" className="ss-primary" data-testid="ss-create" disabled={blocked} onClick={() => { cue("tap"); void net.create(name); }}>创建房间</button>}
    <div className="ss-join"><input data-testid="ss-code" aria-label="房间号" value={room} maxLength={4} placeholder="输入房间号" onChange={(e) => setRoom(e.target.value.toUpperCase())} /><button type="button" className="ss-second" data-testid="ss-join" disabled={blocked || !room.trim()} onClick={() => void net.join(room, name)}>加入</button></div>
    {net.error && <p className="ss-err" role="alert">{net.error}</p>}
  </div></section>;
}
function Claim({ net, s }: { net: Net; s: SSSnapshot }) {
  const [name, setName] = useState(getNickname);
  return <section className="ss-front"><Gang /><div className="ss-paper">
    <h1>加入 {s.code}</h1><p>{s.players.length ? `${s.players.map((p) => p.name).join("、")}在等你` : "房间还空着"}</p>
    <NameField name={name} setName={setName} />
    <button type="button" className="ss-primary" data-testid="ss-claim" disabled={net.pending || !net.online} onClick={() => { cue("tap"); void net.claim(name); }}>入座</button>
    {net.error && <p className="ss-err" role="alert">{net.error}</p>}
  </div></section>;
}

function Chips<T extends number>({ label, value, list, id, disabled, onPick }: { label: string; value: T; list: readonly (readonly [T, string])[]; id: string; disabled: (v: T) => boolean; onPick: (v: T) => void }) {
  return <div className="ss-chips" role="group" aria-label={label}><span>{label}</span><div>{list.map(([k, t]) => <button type="button" key={k} data-testid={`${id}-${k}`} aria-pressed={k === value} disabled={disabled(k)} onClick={() => { cue("tap"); onPick(k); }}>{t}</button>)}</div></div>;
}
function Lobby({ net, s, party, onRules }: { net: Net; s: SSSnapshot; party: boolean; onRules: () => void }) {
  const host = s.mySeat === s.hostId, me = s.players.find((p) => p.id === s.mySeat), blocked = net.pending || !net.online, lock = blocked || !host;
  const full = s.players.length === s.count, others = full && s.players.every((p) => p.id === s.mySeat || p.ready);
  const send = (a: SSAction) => { cue("tap"); return net.act(a); }, set = (o: object) => void send({ type: "SET_SETTINGS", ...o } as SSAction);
  const copy = () => void (navigator.clipboard?.writeText(`${location.origin}/?game=ss&room=${s.code}`) ?? Promise.reject()).then(() => toast("已复制邀请链接", "success"), () => net.setError("复制失败，请复制地址栏链接"));
  return <section className="ss-lobby">
    {!party && <button type="button" className="ss-code" data-testid="ss-copy" onClick={copy}><small>房间号</small><b data-testid="ss-room">{s.code}</b><span>点这里复制邀请链接</span></button>}
    <ol className="ss-seats" data-testid="ss-seatstrip">{Array.from({ length: s.count }, (_, i) => { const p = s.players[i];
      return <li key={i} className={`${p ? "" : "is-empty"} ${p?.ready ? "is-ready" : ""}`}>{p ? <Critter seat={i} guard={s.firstGuard === i} mood={p.ready ? "smug" : "calm"} /> : <i className="ss-hole">?</i>}
        <b className="ss-name">{p ? p.name : "等人加入"}</b><span>{!p ? "" : !p.connected ? "离线" : p.ready ? "准备好了" : "没准备"}</span>
        {host && p && i > 0 && <KickButton name={p.name} onKick={() => void send({ type: "KICK", seat: i })} />}</li>; })}</ol>
    <div className="ss-paper ss-set">
      <Chips label="人数" id="ss-count" value={s.count} list={[3, 4, 5, 6, 7, 8].map((n) => [n, `${n}`] as const)} disabled={(n) => lock || n < s.players.length} onPick={(count) => set({ count })} />
      <Chips label="每步限时" id="ss-seconds" value={s.seconds} list={[[0, "不限"], [60, "60 秒"], [120, "120 秒"]] as const} disabled={() => lock} onPick={(seconds) => set({ seconds })} />
      <Chips label="随机事件" id="ss-events" value={Number(s.events)} list={[[0, "不要"], [1, "每轮一张"]]} disabled={() => lock} onPick={(n) => set({ events: !!n })} />
      <label className="ss-first">第一位警长<select data-testid="ss-first-guard" value={s.firstGuard} disabled={lock} onChange={(e) => { if (e.target.value === "random") void send({ type: "RANDOM_GUARD" }); else set({ firstGuard: Number(e.target.value) }); }}><option value="random">开局随机</option>{Array.from({ length: s.count }, (_, i) => <option key={i} value={i}>{s.players[i]?.name ?? `${i + 1} 号位`}</option>)}</select></label>
    </div>
    <div className="ss-lobby-end">
      <button type="button" className="ss-second" data-testid="ss-first-rules" onClick={onRules}>怎么玩</button>
      {me?.ready && <button type="button" className="ss-second" data-testid="ss-unready" disabled={blocked} onClick={() => void send({ type: "READY" })}>取消准备</button>}
      <button type="button" className="ss-primary" data-testid={host && me?.ready ? "ss-start" : "ss-ready"} disabled={blocked || (!!me?.ready && !(host && others))}
        onClick={async () => { if (host && me?.ready) void send({ type: "START" }); else if (await send({ type: "READY" }) && host && others) void net.act({ type: "START" }); }}>
        {net.pending ? "正在确认…" : !me?.ready ? (host && others ? "准备并开始" : "准备好了") : host && others ? "开始" : !full ? `还差 ${s.count - s.players.length} 人` : others ? "等房主开始" : "等大家准备"}</button>
    </div>
  </section>;
}

function Menu({ open, close, code, onRules, onLeave, party }: { open: boolean; close: () => void; code: string; onRules: () => void; onLeave: () => void; party: boolean }) {
  const [sound, setSound] = useState(soundOn), [shake, setShake] = useHapticSetting();
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, [open]);
  // 一直挂着，「暂离」「解散房间」要放进来
  return <div className="ss-modal" hidden={!open} role="dialog" aria-modal="true" aria-label="菜单" onClick={close}><div className="ss-sheet ss-menu" onClick={(e) => e.stopPropagation()}>
    <header><h2>菜单{code && <small>房间 {code}</small>}</h2><button type="button" className="ss-x" aria-label="关闭菜单" onClick={close}>✕</button></header>
    <button type="button" className="ss-second" data-testid="ss-rules" onClick={onRules}>游戏规则</button>
    <button type="button" className="ss-second" data-testid="ss-sound" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); if (!sound) cue("coin", 3); }}>音效：{sound ? "开" : "关"}</button>
    <button type="button" className="ss-second" data-testid="ss-vibration" aria-pressed={shake} onClick={() => setShake(!shake)}>震动：{shake ? "开" : "关"}</button>
    <div className="ss-room-actions" />
    {!party && <button type="button" className="ss-second" data-testid="ss-leave" onClick={onLeave}>回大厅</button>}
  </div></div>;
}

function Rules({ onClose }: { onClose: () => void }) {
  return <Sheet title="怎么玩" onClose={onClose} className="ss-rules">
    <p>每轮一人当警长，其他人是旅客。每人都当过警长后，瓶盖最多的人赢，同分一起赢。3、4 人局每人当两次。</p>
    <ol>
      <li><Case open bottles={2} /><div><b>装箱</b>旅客从 5 张牌里挑 2 张装进箱子，再挑 1 张当贿赂。两箱合计 2 瓶起就算走私。</div></li>
      <li><img src={`${A}action-bribe.webp`} alt="" /><div><b>收贿赂</b>贿赂全部亮出来。警长收谁的，谁就付瓶盖，直接过关。</div></li>
      <li><img src={`${A}action-inspect.webp`} alt="" /><div><b>开一箱</b>警长打开一位旅客的一只箱子，全桌都看得到。</div></li>
      <li><img src={`${A}action-arrest.webp`} alt="" /><div><b>抓人</b>打开两只箱子。真走私，汽水换成的瓶盖归警长；抓错了，警长赔 2 瓶盖，旅客照样过关。</div></li>
      <li><img src={`${A}cap-1.webp`} alt="" /><div><b>过关</b>没被抓的人，带几瓶就领几个瓶盖。</div></li>
    </ol>
    <p>人越多，警长能用的次数越多。嘴上怎么说都行，随便骗。瓶盖不够付时，有多少付多少，不欠账。</p>
    <h3>随机事件（房主可以打开）</h3>
    <ul>{(Object.keys(eventCopy) as EventId[]).map((id) => <li key={id}><img src={`${A}event-${id}.webp`} alt="" /><div><b>{eventCopy[id].title}</b>{eventCopy[id].text}</div></li>)}</ul>
  </Sheet>;
}
